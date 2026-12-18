// Fly across a river survey border on two builds of Asteria, take the same
// pictures on each and time the crossing. Adapted from the capture on the
// claude/planet-surveys branch, which swapped two river modules into one
// build; this one serves two whole builds, since a survey now spans several
// modules.
//
//   npm run build   (in each checkout)
//   node docs/planet-quality/tools/river-border-capture.mjs <old dist> <new dist> <out dir> [earth,desert]
//
// Worlds and sites come from the audit (captures/audit/worlds.json). Each build
// is visited twice, in the order new, old, old, new, at 1440 x 900; pictures
// come from the first visit of each. One line is injected into each build's
// AsteriaRivers.js so the script can read the survey lattice, and one into
// AsteriaFlight.js to time terrain.update. Neither changes what they do.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { loadavg } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = fileURLToPath( new URL( '../../../', import.meta.url ) );
const puppeteer = ( await import( createRequire( root + 'package.json' ).resolve( 'puppeteer-core' ) ) ).default;
const [ , , oldDist, newDist, outDir, which = 'earth' ] = process.argv;
const out = path.resolve( outDir ) + '/';
await mkdir( out, { recursive: true } );
const started = Date.now();
const log = ( ...a ) => console.log( ( ( Date.now() - started ) / 1000 ).toFixed( 1 ).padStart( 7 ), ...a );
const results = { load: [], visits: [], errors: [] };
const save = () => writeFile( out + 'rivers.json', JSON.stringify( results, null, '\t' ) );
const worlds = JSON.parse( await readFile( root + 'docs/planet-quality/captures/audit/worlds.json', 'utf8' ) );

// The lattice and whether every wanted survey has arrived, for each build.
const expose = {
	// Surveys owned by place, in AsteriaSurveys.js.
	new: [ '\treturn { advance, shape, cellOf, dispose,', `globalThis.auditBasin = ( () => {

		const p = [ 0, 0, 0 ];
		const put = ( x, z ) => natural ? toPlanet( x, z, p ) : ( p[ 0 ] = x, p[ 1 ] = 0, p[ 2 ] = z, p );
		const near = () => {

			const list = [ ...surveys.entries.values() ], newest = Math.max( 0, ...list.map( e => e.used ) );
			return list.filter( e => e.used === newest && e.rank < 4 );

		};

		return {
			anchorAt( x, z ) {

				surveys.lattice.facesAt( put( x, z ) );
				const f = surveys.lattice.faces[ 0 ], i = Math.round( f.u / STEP ), j = Math.round( f.v / STEP );
				return { key: f.face + '/' + i + '/' + j, face: f.face, i, j };

			},
			offsets( a, x, z, gap ) {

				const o = surveys.lattice.onFace( a.face, put( x, z ), {} );
				return gap.set( ( o.u - a.i * STEP ) * SPACING, ( o.v - a.j * STEP ) * SPACING );

			},
			settled: () => near().length >= 4 && near().every( e => e.applied ),
			loaded: () => [ ...surveys.entries.values() ].filter( e => e.applied ).length
		};

	} )();
	return { advance, shape, cellOf, dispose,` ],
	// One survey at a time, centred on the lattice nearest the pilot.
	old: [ '\treturn { advance, shape, dispose,', 'globalThis.auditBasin = { anchorAt, offsets, settled: () => ! pending && !! active, loaded: () => active ? 1 : 0 };\n\treturn { advance, shape, dispose,' ]
};
const builds = { old: path.resolve( oldDist ), new: path.resolve( newDist ) };
const patched = {};
for ( const build in builds ) {

	const rivers = await readFile( builds[ build ] + '/jsm/asteria/AsteriaRivers.js', 'utf8' );
	const [ find, replace ] = expose[ build ];
	if ( ! rivers.includes( find ) ) throw Error( 'Cannot expose the ' + build + ' lattice' );
	let flight = await readFile( builds[ build ] + '/jsm/asteria/AsteriaFlight.js', 'utf8' );
	// Time the terrain's share of each frame, as the audit does.
	const call = 'terrain.update( x, z, altitude, time );';
	if ( ! flight.includes( call ) ) throw Error( 'Cannot time the ' + build + ' terrain' );
	flight = flight.replace( call, 'globalThis.auditStart = performance.now(); terrain.update( x, z, altitude, time ); globalThis.auditTime?.( \'terrain\', performance.now() - globalThis.auditStart );' );
	const html = ( await readFile( builds[ build ] + '/index.html', 'utf8' ) ).replace( 'window.galaxy = {', `window.auditHost = {
	get flight() { return systemFlight; } };
	window.galaxy = {` );
	if ( ! html.includes( 'auditHost' ) ) throw Error( 'Could not expose the ' + build + ' flight' );
	patched[ build ] = { 'AsteriaRivers.js': rivers.replace( find, replace ), 'AsteriaFlight.js': flight, 'index.html': html };

}

// Each build on a port of its own.
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.css': 'text/css' };
const servers = {};
for ( const build in builds ) {

	const dir = builds[ build ];
	const server = http.createServer( ( q, r ) => {

		const name = decodeURIComponent( new URL( q.url, 'http://x' ).pathname ).replace( /\/$/, '/index.html' );
		const base = name.split( '/' ).pop();
		if ( patched[ build ][ base ] && ( base === 'index.html' || name.includes( '/jsm/asteria/' ) ) ) {

			r.writeHead( 200, { 'content-type': types[ path.extname( base ) ] } );
			r.end( patched[ build ][ base ] );
			return;

		}

		const file = path.join( dir, name );
		if ( ! file.startsWith( dir ) || ! fs.existsSync( file ) || fs.statSync( file ).isDirectory() ) {

			r.writeHead( 404 );
			r.end();
			return;

		}

		r.writeHead( 200, { 'content-type': types[ path.extname( file ) ] || 'application/octet-stream' } );
		fs.createReadStream( file ).pipe( r );

	} );
	await new Promise( resolve => server.listen( 0, '127.0.0.1', resolve ) );
	servers[ build ] = { server, base: 'http://127.0.0.1:' + server.address().port + '/' };

}

// Runs in the page.
function helpers() {

	const g = window.galaxy, r = g.renderer, queue = r.backend.device.queue;
	const hud = document.getElementById( 'flight-hud' );
	const raf = () => new Promise( resolve => requestAnimationFrame( resolve ) );
	r.backend.device.addEventListener( 'uncapturederror', e => console.error( 'GPU ' + e.error.message.slice( 0, 400 ) ) );
	r.frameAutoUpdate = false;
	const A = window.A = { down: new Set(), hide: false };
	// Pictures leave out the ship, as the audit's do, so it hides no ground.
	const known = new WeakMap(), render = r.render;
	r.render = function ( scene, camera ) {

		if ( ! A.hide ) return render.call( this, scene, camera );
		if ( camera.near === 0.035 && camera.far === 3000 ) return;
		const hidden = [];
		for ( const child of scene.children || [] ) {

			if ( ! known.has( child ) ) known.set( child, !! child.getObjectByName?.( 'Vectored lift' ) );
			if ( known.get( child ) && child.visible ) {

				child.visible = false;
				hidden.push( child );

			}

		}

		const result = render.call( this, scene, camera );
		for ( const child of hidden ) child.visible = true;
		return result;

	};

	A.altitude = () => Number( hud.dataset.altitude || 0 );
	A.mode = () => hud.hidden ? 'explore' : hud.dataset.mode;
	A.pitch = () => Number( hud.dataset.pitch ) * 180 / Math.PI;
	A.step = dt => {

		r.updateFrame( dt );
		g.frame( dt );

	};

	A.wait = () => queue.onSubmittedWorkDone();
	A.press = keys => {

		const send = ( type, code ) => document.body.dispatchEvent( new KeyboardEvent( type, { code, key: code, bubbles: true, cancelable: true } ) );
		for ( const k of [ ...A.down ] ) if ( ! keys.includes( k ) ) {

			send( 'keyup', k );
			A.down.delete( k );

		}

		for ( const k of keys ) if ( ! A.down.has( k ) ) {

			send( 'keydown', k );
			A.down.add( k );

		}

	};

	A.run = async ( n, dt, keys = [] ) => {

		for ( let i = 0; i < n; i ++ ) {

			A.press( keys );
			A.step( dt );
			if ( i % 2 ) await A.wait();

		}

		A.press( [] );
		await A.wait();

	};

	A.to = async target => {

		const up = A.altitude() < target;
		for ( let i = 0; i < 500; i ++ ) {

			const ratio = up ? target / Math.max( 1, A.altitude() ) : A.altitude() / target;
			if ( ratio < 1.07 ) break;
			A.press( [ up ? 'Space' : 'KeyX' ] );
			A.step( ratio > 1.8 ? 0.08 : ratio > 1.25 ? 0.03 : 0.012 );
			if ( i % 2 ) await A.wait();

		}

		await A.run( 10, 0.04, [ 'KeyF' ] );

	};

	A.aim = async pitch => {

		for ( let i = 0; i < 90; i ++ ) {

			const err = pitch - A.pitch();
			if ( Math.abs( err ) < 0.5 ) break;
			A.press( [ err > 0 ? 'ArrowUp' : 'ArrowDown' ] );
			A.step( Math.min( 0.1, Math.max( 0.002, Math.abs( err ) / 94.54 ) ) );
			if ( i % 3 === 2 ) await A.wait();

		}

		A.press( [] );
		await A.run( 16, 0.04 );

	};

	// The pilot's place along the flight line, a metres up. Holding it each
	// frame keeps the view still while the surveys work.
	const flight = () => window.auditHost.flight;
	A.line = null;
	A.place = ( s, above, speed = 0 ) => {

		const { position, velocity, terrain } = flight().site, { start, dir } = A.line;
		const x = start.x + dir.x * s, z = start.z + dir.z * s;
		position.set( x, terrain.heightAt( x, z ) + above, z );
		velocity.set( dir.x * speed, 0, dir.z * speed );

	};

	A.hold = async ( s, above, { frames = 2000, dt = 0.004, until = () => window.auditBasin.settled() } = {} ) => {

		const terrain = flight().site.terrain, from = terrain.revision;
		let i = 0;
		for ( ; i < frames; i ++ ) {

			A.place( s, above );
			A.step( dt );
			if ( i % 2 ) await A.wait();
			if ( i > 20 && until() ) break;

		}

		// Let the rings finish rebuilding around the new ground.
		for ( let k = 0; k < 24; k ++ ) {

			A.place( s, above );
			A.step( dt );
			if ( k % 2 ) await A.wait();

		}

		await A.wait();
		return { frames: i, revisions: terrain.revision - from, settled: window.auditBasin.settled(), loaded: window.auditBasin.loaded() };

	};

	A.fly = async ( from, to, above, speed = 300 ) => {

		const dt = 1 / 60;
		for ( let s = from, i = 0; s < to; s += speed * dt, i ++ ) {

			A.place( s, above, speed );
			A.step( dt );
			if ( i % 2 ) await A.wait();

		}

		await A.wait();

	};

	// The first survey border along the line, and where the old build hands
	// over to the next survey: 13 km from the middle of the first.
	A.plan = () => {

		const { position } = flight().site;
		const eye = flight().frame.camera.getWorldDirection( position.clone() );
		const dir = { x: eye.x, z: eye.z }, length = Math.hypot( dir.x, dir.z );
		dir.x /= length;
		dir.z /= length;
		const start = { x: position.x, z: position.z };
		const B = window.auditBasin, gap = { set( a, b ) {

			this.x = a;
			this.y = b;
			return this;

		} };
		const home = B.anchorAt( start.x, start.z );
		let border = null, hand = null;
		for ( let s = 0; s < 40000 && ( border === null || hand === null ); s += 20 ) {

			const x = start.x + dir.x * s, z = start.z + dir.z * s;
			if ( border === null && B.anchorAt( x, z ).key !== home.key ) border = s;
			B.offsets( home, x, z, gap );
			if ( hand === null && Math.max( Math.abs( gap.x ), Math.abs( gap.y ) ) > 13000 ) hand = s;

		}

		// A spot on the ground that the old build draws from either survey,
		// depending on which side the pilot came from.
		const next = B.anchorAt( start.x + dir.x * ( hand + 4000 ), start.z + dir.z * ( hand + 4000 ) );
		let spot = null;
		for ( let s = hand - 200; s > 0 && spot === null; s -= 50 ) {

			const x = start.x + dir.x * s, z = start.z + dir.z * s;
			B.offsets( home, x, z, gap );
			const first = Math.max( Math.abs( gap.x ), Math.abs( gap.y ) );
			B.offsets( next, x, z, gap );
			const second = Math.max( Math.abs( gap.x ), Math.abs( gap.y ) );
			if ( first > 10500 && first < 12800 && second < 12500 ) spot = s;

		}

		A.line = { start, dir, border, hand, spot, home: home.key, next: next.key };
		return A.line;

	};

	const board = document.createElement( 'canvas' );
	board.width = 1440;
	board.height = 900;
	const ctx = board.getContext( '2d' );
	ctx.imageSmoothingQuality = 'high';
	A.shot = async () => {

		A.hide = true;
		r.updateFrame( 0 );
		g.frame( 0 );
		ctx.drawImage( r.domElement, 0, 0, board.width, board.height );
		A.hide = false;
		const blob = await new Promise( resolve => board.toBlob( resolve, 'image/jpeg', 0.86 ) );
		const bytes = new Uint8Array( await blob.arrayBuffer() );
		let text = '';
		for ( let i = 0; i < bytes.length; i += 32768 ) text += String.fromCharCode( ...bytes.subarray( i, i + 32768 ) );
		return { data: btoa( text ), canvas: r.domElement.width + 'x' + r.domElement.height, altitude: Math.round( A.altitude() ), mode: A.mode() };

	};

	// Fly the line at the display rate with the app's two-frame queue limit,
	// timing every frame. The ship stays in view, as the player sees it.
	A.cross = async ( from, to, above, speed = 300 ) => {

		const dt = 1 / 60, rows = [], gpu = [], jobs = [];
		window.auditParts = {};
		const terrain = flight().site.terrain;
		let pending = 0, last = 0, revision = terrain.revision;
		for ( let s = from, i = 0; s < to; ) {

			const now = await raf();
			if ( pending >= 2 ) continue;
			pending ++;
			A.place( s, above, speed );
			const t = performance.now();
			r.updateFrame( dt );
			const measure = i % 3 === 0;
			if ( measure ) g.timer.begin();
			g.frame( dt );
			const cpu = performance.now() - t;
			if ( measure ) jobs.push( g.timer.end().then( x => x && gpu.push( x.delta ) ) );
			queue.onSubmittedWorkDone().then( () => pending -- );
			const changed = terrain.revision !== revision;
			revision = terrain.revision;
			rows.push( { s: Math.round( s ), cpu, interval: last ? now - last : 0, changed } );
			last = now;
			s += speed * dt;
			i ++;

		}

		for ( let i = 0; i < 20; i ++ ) {

			await raf();
			r.backend.resolveTimestamps();

		}

		await Promise.race( [ Promise.all( jobs ), new Promise( resolve => setTimeout( resolve, 1500 ) ) ] );
		const at = ( list, p ) => list.length ? Number( list.slice().sort( ( a, b ) => a - b )[ Math.min( list.length - 1, Math.floor( p * list.length ) ) ].toFixed( 2 ) ) : null;
		const cpu = rows.map( x => x.cpu ), terrainMs = window.auditParts.terrain || [];
		return {
			frames: rows.length, metres: Math.round( to - from ),
			cpuMedian: at( cpu, 0.5 ), cpu95: at( cpu, 0.95 ), cpu99: at( cpu, 0.99 ), cpuMax: at( cpu, 1 ),
			gpuMedian: at( gpu, 0.5 ), gpu95: at( gpu, 0.95 ), gpuMax: at( gpu, 1 ),
			terrainMedian: at( terrainMs, 0.5 ), terrain95: at( terrainMs, 0.95 ), terrainMax: at( terrainMs, 1 ),
			intervalMedian: at( rows.slice( 1 ).map( x => x.interval ), 0.5 ), interval95: at( rows.slice( 1 ).map( x => x.interval ), 0.95 ),
			over16: cpu.filter( x => x > 16.7 ).length, over33: cpu.filter( x => x > 33.3 ).length,
			groundChanges: rows.filter( x => x.changed ).map( x => x.s ),
			slowest: rows.slice().sort( ( a, b ) => b.cpu - a.cpu ).slice( 0, 12 ).map( x => ( { s: x.s, cpu: Number( x.cpu.toFixed( 1 ) ), changed: x.changed } ) ),
			trace: rows.filter( ( x, i ) => i % 3 === 0 ).map( x => [ x.s, Number( x.cpu.toFixed( 1 ) ) ] )
		};

	};

}

process.on( 'unhandledRejection', error => log( 'REJECTED', String( error?.message ).slice( 0, 200 ) ) );
let browser, page, world;

async function open( build ) {

	if ( page ) await page.close().catch( () => {} );
	page = await browser.newPage();
	page.setDefaultTimeout( 120000 );
	page.on( 'pageerror', e => {

		results.errors.push( build + ': ' + e.message.slice( 0, 300 ) );
		log( 'PAGE', e.message.slice( 0, 300 ) );

	} );
	page.on( 'console', m => {

		if ( m.type() !== 'error' && m.type() !== 'warn' ) return;
		const text = m.text().slice( 0, 300 );
		if ( m.type() === 'error' ) results.errors.push( build + ': ' + text );
		log( m.type().toUpperCase(), text );

	} );
	await page.setViewport( { width: 1440, height: 900, deviceScaleFactor: 1 } );
	await page.evaluateOnNewDocument( () => {

		window.auditParts = {};
		window.auditTime = ( name, ms ) => ( window.auditParts[ name ] ??= [] ).push( ms );

	} );
	const url = '?benchmark&system&visit=0,0,200,0,0,0,0,' + world.id + ',0,0,0,0,0,0&planet=' + world.planet + '&lat=' + world.info.site.lat + '&lon=' + world.info.site.lon;
	await page.goto( servers[ build ].base + url );
	await page.waitForFunction( () => !! window.galaxy, { timeout: 120000 } );
	await page.evaluate( helpers );
	await page.evaluate( async index => {

		const A = window.A;
		for ( let i = 0; i < 260 && A.mode() !== 'flight'; i ++ ) await A.run( 2, 0.1 );
		if ( A.mode() !== 'flight' ) throw Error( 'Never reached flight: ' + A.mode() );

	}, world.planet );

}

async function shoot( name ) {

	const { data, ...meta } = await page.evaluate( () => window.A.shot() );
	await writeFile( out + world.name + '-' + name + '.jpg', Buffer.from( data, 'base64' ) );
	log( name, JSON.stringify( meta ) );
	return meta;

}

async function step( name, seconds, work ) {

	let timer;
	try {

		return await Promise.race( [ work(), new Promise( ( _, reject ) => timer = setTimeout( () => reject( Error( 'Timed out after ' + seconds + ' s' ) ), seconds * 1000 ) ) ] );

	} catch ( error ) {

		log( 'FAIL', name, error.message.slice( 0, 400 ) );
		results.errors.push( name + ': ' + error.message.slice( 0, 400 ) );

	} finally {

		clearTimeout( timer );
		await save();

	}

}

// Stand on one spot, having come from one side or the other.
async function ground( build, line, side ) {

	const away = side === 'start' ? 0 : line.hand + 4000;
	await page.evaluate( async away => {

		const A = window.A;
		await A.hold( away, 300, { frames: 4000 } );
		await A.hold( A.line.spot, 60, { frames: 4000 } );

	}, away );
	const landed = await page.evaluate( async () => {

		const A = window.A;
		const button = document.getElementById( 'touchdown' );
		if ( button.hidden ) return 'no dry ground';
		button.click();
		for ( let i = 0; i < 150 && A.mode() !== 'landed'; i ++ ) await A.run( 2, 0.1 );
		if ( A.mode() !== 'landed' ) return 'still ' + A.mode();
		document.getElementById( 'disembark' ).click();
		await A.run( 12, 0.1 );
		// Stand on the spot itself, wherever the ship came down.
		for ( let i = 0; i < 30; i ++ ) {

			A.place( A.line.spot, 1.8 );
			A.step( 0.05 );
			if ( i % 2 ) await A.wait();

		}

		await A.aim( - 4 );
		return A.mode();

	} );
	log( build, 'ground from', side, landed );
	const meta = await shoot( build + '-ground-from-' + side );
	await page.evaluate( async () => {

		const A = window.A;
		document.getElementById( 'board' )?.click();
		await A.run( 18, 0.1 );
		await A.run( 40, 0.1, [ 'Space' ] );
		await A.to( 300 );
		await A.aim( - 9 );

	} );
	return { landed, ...meta };

}

async function visit( build, pictures ) {

	const entry = { world: world.name, build, pictures, load: loadavg()[ 0 ] };
	results.visits.push( entry );
	log( '---', build, pictures ? 'with pictures' : 'timing only', 'load', entry.load.toFixed( 1 ) );
	await step( build + ' open', 400, () => open( build ) );
	await step( build + ' line', 600, async () => {

		entry.line = await page.evaluate( async () => {

			const A = window.A;
			await A.to( 300 );
			await A.aim( - 9 );
			return A.plan();

		} );
		log( build, 'line', JSON.stringify( entry.line ) );
		const t = Date.now();
		entry.arrival = await page.evaluate( () => window.A.hold( 0, 300, { frames: 9000 } ) );
		entry.arrival.seconds = Math.round( ( Date.now() - t ) / 1000 );
		log( build, 'surveys ready at the start', JSON.stringify( entry.arrival ) );

	} );
	const line = entry.line;
	if ( ! line || line.border === null || line.hand === null ) return;

	// Time a crossing of both: the first border and the old handover.
	const from = Math.min( line.border, line.hand ) - 1500, to = Math.max( line.border, line.hand ) + 4500;
	await step( build + ' crossing', 900, async () => {

		await page.evaluate( from => window.A.hold( from, 300, { frames: 4000 } ), from );
		entry.crossing = await page.evaluate( ( from, to ) => window.A.cross( from, to, 300 ), from, to );
		const { trace, ...rest } = entry.crossing;
		log( build, 'crossing', JSON.stringify( rest ) );

	} );
	if ( ! pictures ) return;

	// The same view a moment after crossing each, then once the surveys have
	// finished whatever the crossing started.
	entry.events = {};
	for ( const [ event, s ] of [ [ 'border', line.border ], [ 'handover', line.hand ] ].sort( ( a, b ) => a[ 1 ] - b[ 1 ] ) ) {

		await step( build + ' ' + event, 600, async () => {

			await page.evaluate( s => window.A.hold( s - 1500, 300, { frames: 4000 } ), s );
			await page.evaluate( s => window.A.fly( s - 1500, s + 300, 300 ), s );
			const before = await shoot( build + '-' + event + '-300m-arriving' );
			const wait = await page.evaluate( s => window.A.hold( s + 300, 300, { frames: 6000, until: () => window.auditBasin.settled() } ), s );
			const after = await shoot( build + '-' + event + '-300m-settled' );
			entry.events[ event ] = { s, before, after, wait };
			log( build, event, JSON.stringify( wait ) );

		} );

	}

	if ( line.spot === null ) return;
	entry.ground = {};
	for ( const side of [ 'start', 'beyond' ] ) {

		await step( build + ' ground ' + side, 600, async () => entry.ground[ side ] = await ground( build, line, side ) );

	}

}

try {

	browser = await puppeteer.launch( { channel: process.env.CHROME_BIN ? undefined : 'chrome', executablePath: process.env.CHROME_BIN, headless: true, protocolTimeout: 900000, timeout: 300000, args: [ '--enable-unsafe-webgpu', '--window-size=1600,1000' ] } );
	log( 'Chrome', await browser.version(), 'load', loadavg()[ 0 ].toFixed( 1 ) );
	for ( const name of which.split( ',' ) ) {

		world = { name, ...worlds[ name ] };
		for ( const [ build, pictures ] of [ [ 'new', true ], [ 'old', true ], [ 'old', false ], [ 'new', false ] ] ) await visit( build, pictures );

	}

} catch ( error ) {

	log( 'FATAL', error.stack );
	results.errors.push( error.message );

} finally {

	await save();
	log( 'done', results.errors.length, 'errors' );
	if ( browser ) await Promise.race( [ browser.close(), new Promise( resolve => setTimeout( resolve, 8000 ) ) ] );
	for ( const build in servers ) servers[ build ].server.close();
	process.exit( 0 );

}
