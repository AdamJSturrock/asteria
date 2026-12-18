// Visual audit of one descent on several worlds, plus a frame-time baseline.
//
//   npm run build
//   node docs/planet-quality/capture-audit.mjs [--only earth,ocean] [--parts probe,base,...] [--minutes 18]
//
// Needs a WebGPU browser. GPU timings are only fair when nothing else is using the GPU.
//
// Nothing in the app is edited. The page is served from dist/ and one line is
// injected on the fly, so the script can read module-scoped functions.
// Parts: probe   choose worlds and sites (cached in captures/audit/worlds.json)
//        base    space, then 300 m up to low orbit at one spot, plus straight-down frames
//        handover, clouds, ground, timing, device, land, cruise, profile, hud, grid
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { loadavg } from 'node:os';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { preview } from 'vite';

const root = fileURLToPath( new URL( '../../', import.meta.url ) );
const out = root + 'docs/planet-quality/captures/audit/';
const arg = ( name, value ) => {

	const i = process.argv.indexOf( '--' + name );
	return i < 0 ? value : process.argv[ i + 1 ];

};

const only = arg( 'only', '' ).split( ',' ).filter( Boolean );
const parts = new Set( arg( 'parts', 'base,handover,clouds,ground,timing,device,land,cruise,hud,profile,grid' ).split( ',' ) );
const deadline = Date.now() + Number( arg( 'minutes', 18 ) ) * 60000;
await mkdir( out, { recursive: true } );
process.chdir( root );

const started = Date.now();
const log = ( ...a ) => console.log( ( ( Date.now() - started ) / 1000 ).toFixed( 1 ).padStart( 7 ), ...a );
const load = async ( name, fallback ) => existsSync( out + name ) ? JSON.parse( await readFile( out + name, 'utf8' ) ) : fallback;
const results = await load( 'audit.json', { captures: {}, timing: {}, errors: [] } );
results.errors = [];
const save = () => writeFile( out + 'audit.json', JSON.stringify( results, null, '\t' ) );

// Altitudes in metres and camera pitch in degrees. The horizon stays in frame.
const stages = [
	[ '300m', 300, - 9 ], [ '3km', 3000, - 13 ], [ '10km', 10000, - 15 ],
	[ '30km', 30000, - 18 ], [ '100km', 100000, - 22 ], [ 'orbit', 450000, - 30 ]
];

process.on( 'unhandledRejection', error => log( 'REJECTED', String( error?.message ).slice( 0, 200 ) ) );

const server = await preview( { preview: { host: '127.0.0.1', port: 0 } } );
const base = server.resolvedUrls.local[ 0 ];
let browser;

const html = ( await readFile( root + 'dist/index.html', 'utf8' ) ).replace( 'window.galaxy = {', `window.auditHost = {
	scanWorlds, starObject, planetsFor, orbitalFamily, planetTexture, count,
	get flight() { return systemFlight; }, get request() { return launchRequest; }, get galaxyId() { return currentGalaxy; } };
	window.galaxy = {` );
if ( ! html.includes( 'auditHost' ) ) throw Error( 'Could not expose the host functions' );

// Time the parts of one surface frame. The calls themselves are unchanged.
let flightSource = await readFile( root + 'dist/jsm/asteria/AsteriaFlight.js', 'utf8' );
for ( const [ name, call ] of [
	[ 'terrain', 'terrain.update( x, z, altitude, time );' ],
	[ 'water', 'water.update( x, z, altitude, time, craft.walking ? undefined : craft, sky.swell );' ],
	[ 'flora', 'flora.update( x, z, height, time );' ],
	[ 'surfaceRender', 'renderer.render( scene, camera );\n\n\t}\n\n\tfunction dispose()' ],
	[ 'launch', 'world = surfaceFrame( body, camera, distance, rig, natural );' ]
] ) {

	if ( ! flightSource.includes( call ) ) throw Error( 'Cannot time ' + name );
	const [ first, ...rest ] = call.split( ';' );
	flightSource = flightSource.replace( call, `globalThis.auditStart = performance.now(); ${ first }; globalThis.auditTime?.( '${ name }', performance.now() - globalThis.auditStart )${ rest.length ? ';' + rest.join( ';' ) : '' }` );

}

// Runs in the page.
function helpers() {

	const g = window.galaxy, r = g.renderer, queue = r.backend.device.queue;
	const hud = document.getElementById( 'flight-hud' );
	const raf = () => new Promise( resolve => requestAnimationFrame( resolve ) );
	const deg = 180 / Math.PI;
	r.backend.device.addEventListener( 'uncapturederror', e => console.error( 'GPU ' + e.error.message.slice( 0, 400 ) ) );

	// One g.frame is one renderer frame. The internal loop would otherwise only
	// advance per display refresh, and passes would be skipped between refreshes.
	r.frameAutoUpdate = false;
	const known = new WeakMap();
	const render = r.render;
	const A = window.A = { hide: true, index: 0, stats: [], down: new Set() };
	r.render = function ( scene, camera ) {

		if ( A.hide ) {

			// The detached ship and the cockpit have their own scene and lens.
			if ( camera.near === 0.035 && camera.far === 3000 ) return;
			for ( const child of scene.children || [] ) {

				if ( ! known.has( child ) ) known.set( child, !! child.getObjectByName?.( 'Vectored lift' ) );
				if ( known.get( child ) ) child.visible = false;

			}

		}

		return render.call( this, scene, camera );

	};

	A.altitude = () => Number( hud.dataset.altitude || 0 );
	A.mode = () => hud.hidden ? 'explore' : hud.dataset.mode;
	A.step = dt => {

		r.updateFrame( dt );
		const t = performance.now();
		g.frame( dt );
		const ms = performance.now() - t;
		A.stats.push( { ms, alt: A.altitude(), mode: A.mode() } );
		return ms;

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

	A.run = async ( n, dt, keys = [], until ) => {

		for ( let i = 0; i < n; i ++ ) {

			A.press( keys );
			A.step( dt );
			if ( i % 2 ) await A.wait();
			if ( until?.() ) return true;

		}

		await A.wait();
		return false;

	};

	A.sun = () => {

		const eye = g.orbitalCamera, body = g.planets[ A.index ];
		const up = eye.position.clone().sub( body.mesh.position ).normalize();
		const ahead = up.clone().set( 0, 0, - 1 ).applyQuaternion( eye.quaternion );
		const sun = g.system.lightOrigin.clone().sub( body.mesh.position ).normalize();
		const elevation = Math.asin( up.dot( sun ) ) * deg;
		ahead.addScaledVector( up, - ahead.dot( up ) );
		sun.addScaledVector( up, - sun.dot( up ) );
		const azimuth = Math.atan2( up.dot( ahead.clone().cross( sun ) ), ahead.dot( sun ) ) * deg;
		return { elevation, azimuth };

	};

	const wrap = a => a - 360 * Math.round( a / 360 );
	A.pitch = () => Number( hud.dataset.pitch ) * deg;
	A.aim = async ( pitch, azimuth ) => {

		// Turn on a level heading first, then set the pitch.
		for ( let pass = azimuth === undefined ? 1 : 0; pass < 2; pass ++ ) {

			for ( let i = 0; i < 90; i ++ ) {

				const level = pass === 0 && Math.abs( A.pitch() ) > 60;
				const err = pass === 0 && ! level ? wrap( azimuth - A.sun().azimuth ) : ( level ? - 20 : pitch ) - A.pitch();
				if ( Math.abs( err ) < 0.5 ) break;
				const yaw = pass === 0 && ! level;
				A.press( [ yaw ? err > 0 ? 'ArrowRight' : 'ArrowLeft' : err > 0 ? 'ArrowUp' : 'ArrowDown' ] );
				A.step( Math.min( 0.1, Math.max( 0.002, Math.abs( err ) / 94.54 ) ) );
				if ( i % 3 === 2 ) await A.wait();

			}

		}

		await A.run( 16, 0.04 );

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
		A.press( [] );
		return A.altitude();

	};

	const board = document.createElement( 'canvas' );
	board.width = 1440;
	board.height = 900;
	const ctx = board.getContext( '2d' );
	ctx.imageSmoothingQuality = 'high';
	A.shot = async () => {

		r.updateFrame( 0 );
		g.frame( 0 );
		ctx.drawImage( r.domElement, 0, 0, board.width, board.height );
		const draws = r.info.render.drawCalls, triangles = Math.round( r.info.render.triangles );
		let q = 0.84, blob;
		do {

			blob = await new Promise( resolve => board.toBlob( resolve, 'image/jpeg', q ) );
			q -= 0.07;

		} while ( blob.size > 248000 && q > 0.3 );
		const bytes = new Uint8Array( await blob.arrayBuffer() );
		let text = '';
		for ( let i = 0; i < bytes.length; i += 32768 ) text += String.fromCharCode( ...bytes.subarray( i, i + 32768 ) );
		const { elevation, azimuth } = A.sun();
		return { data: btoa( text ), meta: {
			altitude: Math.round( A.altitude() ), pitch: Math.round( A.pitch() ), mode: A.mode(), draws, triangles,
			sunElevation: Math.round( elevation ), sunAzimuth: Math.round( azimuth ),
			latitude: hud.dataset.latitude, longitude: hud.dataset.longitude, elevation: hud.dataset.elevation,
			canvas: r.domElement.width + 'x' + r.domElement.height
		} };

	};

	// Play at the display rate, with the same two-frame queue limit as the app.
	A.play = async ( { frames, dt = 1 / 60, keys = [], stop = 0 } ) => {

		// Time what the player pays for, ship included.
		const hidden = A.hide;
		A.hide = false;
		const rows = [], gpu = [];
		window.auditParts = {};
		let pending = 0, skipped = 0, last = 0;
		const jobs = [];
		for ( let i = 0; i < frames; ) {

			const now = await raf();
			if ( pending >= 2 ) {

				skipped ++;
				continue;

			}

			i ++;
			pending ++;
			A.press( keys );
			const t = performance.now();
			r.updateFrame( dt );
			const measure = i % 3 === 0;
			if ( measure ) g.timer.begin();
			g.frame( dt );
			const cpu = performance.now() - t;
			const alt = A.altitude();
			if ( measure ) jobs.push( g.timer.end().then( x => x && gpu.push( { alt, ms: x.delta } ) ) );
			queue.onSubmittedWorkDone().then( () => pending -- );
			rows.push( { alt, cpu, interval: last ? now - last : 0, draws: r.info.render.drawCalls, triangles: r.info.render.triangles } );
			last = now;
			if ( stop && alt < stop ) break;

		}

		A.press( [] );
		A.hide = hidden;
		r.updateFrame( 0 );
		for ( let i = 0; i < 20; i ++ ) {

			await raf();
			r.backend.resolveTimestamps();

		}

		await Promise.race( [ Promise.all( jobs ), new Promise( resolve => setTimeout( resolve, 1500 ) ) ] );
		const order = list => list.slice().sort( ( a, b ) => a - b );
		const at = ( list, p ) => list.length ? Number( order( list )[ Math.min( list.length - 1, Math.floor( p * list.length ) ) ].toFixed( 2 ) ) : null;
		const cpu = rows.map( x => x.cpu ), ms = gpu.map( x => x.ms );
		const parts = {};
		for ( const name in window.auditParts ) {

			const list = window.auditParts[ name ];
			parts[ name ] = { median: at( list, 0.5 ), p95: at( list, 0.95 ), max: at( list, 1 ) };

		}

		return {
			parts,
			frames: rows.length, skipped,
			cpuMedian: at( cpu, 0.5 ), cpu95: at( cpu, 0.95 ), cpuMax: at( cpu, 1 ),
			gpuMedian: at( ms, 0.5 ), gpu95: at( ms, 0.95 ), gpuMax: at( ms, 1 ), gpuSamples: ms.length,
			intervalMedian: at( rows.slice( 1 ).map( x => x.interval ), 0.5 ),
			draws: at( rows.map( x => x.draws ), 0.5 ), triangles: at( rows.map( x => x.triangles ), 0.5 ),
			over16: cpu.filter( x => x > 16.7 ).length, over8: cpu.filter( x => x > 8 ).length,
			slowest: rows.slice().sort( ( a, b ) => b.cpu - a.cpu ).slice( 0, 10 ).map( x => ( { alt: Math.round( x.alt ), cpu: Number( x.cpu.toFixed( 1 ) ) } ) ),
			trace: rows.filter( ( x, i ) => i % 4 === 0 ).map( x => [ Math.round( x.alt ), Number( x.cpu.toFixed( 1 ) ) ] ),
			gpuTrace: gpu.filter( ( x, i ) => i % 3 === 0 ).map( x => [ Math.round( x.alt ), Number( x.ms.toFixed( 1 ) ) ] )
		};

	};

	// Pick a spot on the coarse map with the sun 30 to 45 degrees up.
	A.site = kind => {

		const body = g.planets[ A.index ];
		const ref = body.map.userData.geography.reference;
		const { width: w, height: h, surface, mask } = ref;
		const sun = body.localLight.value;
		const at = ( lat, lon ) => {

			const px = ( ( 0.5 + lon / 360 + 2 ) % 1 ) * w - 0.5, py = Math.min( h - 1, Math.max( 0, ( 0.5 - lat / 180 ) * h - 0.5 ) );
			const i = Math.floor( px ), j = Math.floor( py ), fx = px - i, fy = py - j;
			let height = 0, cloud = 0, glow = 0;
			for ( let k = 0; k < 4; k ++ ) {

				const x = ( i + ( k & 1 ) + w ) % w, y = Math.min( h - 1, j + ( k >> 1 ) );
				const a = ( k & 1 ? fx : 1 - fx ) * ( k >> 1 ? fy : 1 - fy );
				const m = ( ( h - 1 - y ) * w + x ) * 4;
				height += a * surface[ y * w + x ];
				cloud += a * mask[ m + 2 ] / 255;
				glow += a * mask[ m + 1 ] / 255;

			}

			return { height, cloud, glow };

		};

		const overcast = kind === 'overcast';
		const wet = [ 'earth', 'ocean' ].includes( body.planet.surface );
		let best = null;
		for ( let lat = - 50; lat <= 50; lat += 0.83 ) for ( let lon = - 180; lon < 180; lon += 0.83 ) {

			const a = lat / deg, b = lon / deg;
			const up = [ Math.cos( a ) * Math.cos( b ), Math.sin( a ), - Math.cos( a ) * Math.sin( b ) ];
			const e = Math.asin( up[ 0 ] * sun.x + up[ 1 ] * sun.y + up[ 2 ] * sun.z ) * deg;
			if ( e < 30 || e > 45 ) continue;
			const here = at( lat, lon );
			let low = Infinity, high = - Infinity, cloud = 0, water = 0, glow = 0, n = 0;
			for ( const ring of [ 0.4, 1.2, 2.4, 4 ] ) for ( let k = 0; k < 8; k ++ ) {

				const s = at( lat + ring * Math.sin( k * Math.PI / 4 ), lon + ring * Math.cos( k * Math.PI / 4 ) / Math.cos( a ) );
				low = Math.min( low, s.height );
				high = Math.max( high, s.height );
				cloud += s.cloud;
				glow += s.glow;
				water += s.height < 0;
				n ++;

			}

			cloud /= n; water /= n; glow /= n;
			let score;
			if ( overcast ) score = here.cloud * 3 + cloud * 3 - Math.abs( water - 0.5 );
			else if ( wet ) score = ( here.height > 25 && here.height < 260 ? 4 : here.height > 0 ? 2 : 0 ) - 4 * here.cloud - 3 * Math.abs( water - 0.4 ) - 2 * Math.abs( cloud - 0.25 ) + Math.min( 2, high / 1500 );
			else score = ( high - low ) / 2500 + ( body.planet.surface === 'lava' ? glow * 4 : 0 );
			if ( ! best || score > best.score ) best = { score, lat: Number( lat.toFixed( 2 ) ), lon: Number( lon.toFixed( 2 ) ), height: here.height, cloud: here.cloud, around: { low, high, cloud, water, glow }, sun: e };

		}

		return best;

	};

	return { count: window.auditHost.count };

}

let page;
async function open( query, width = 1440, height = 900 ) {

	if ( page ) await page.close().catch( () => {} );
	page = await browser.newPage();
	page.setDefaultTimeout( 60000 );
	page.on( 'pageerror', e => { results.errors.push( e.message ); log( 'PAGE', e.message.slice( 0, 300 ) ); } );
	page.on( 'console', m => {

		if ( m.type() !== 'error' ) return;
		results.errors.push( m.text().slice( 0, 300 ) );
		log( 'CONSOLE', m.text().slice( 0, 300 ) );

	} );
	// The app caps its canvas at 1920x1200, which this size and ratio reach.
	await page.setViewport( { width, height, deviceScaleFactor: 2 } );
	await page.emulateMediaFeatures( [ { name: 'prefers-reduced-motion', value: 'no-preference' } ] );
	await page.setRequestInterception( true );
	page.on( 'request', request => {

		if ( request.url().endsWith( '/AsteriaFlight.js' ) ) request.respond( { status: 200, contentType: 'text/javascript; charset=utf-8', body: flightSource } );
		else if ( request.isNavigationRequest() && request.frame() === page.mainFrame() ) request.respond( { status: 200, contentType: 'text/html; charset=utf-8', body: html } );
		else request.continue();

	} );
	await page.evaluateOnNewDocument( () => {

		window.longTasks = [];
		window.auditParts = {};
		window.auditTime = ( name, ms ) => ( window.auditParts[ name ] ??= [] ).push( ms );
		new PerformanceObserver( list => {

			for ( const e of list.getEntries() ) window.longTasks.push( { start: Math.round( e.startTime ), ms: Math.round( e.duration ) } );

		} ).observe( { type: 'longtask', buffered: true } );

	} );
	const t = Date.now();
	await page.goto( base + query );
	await page.waitForFunction( () => !! window.galaxy, { timeout: 60000 } );
	await page.evaluate( helpers );
	log( 'open', query, Date.now() - t, 'ms' );
	return Date.now() - t;

}

async function limit( seconds, name, work ) {

	if ( Date.now() > deadline && name !== 'sheets' ) {

		log( 'SKIP', name, 'out of time' );
		return;

	}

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

async function shoot( world, stage, extra = {} ) {

	const { data, meta } = await page.evaluate( () => window.A.shot() );
	const file = world + '-' + stage + '.jpg';
	const buffer = Buffer.from( data, 'base64' );
	await writeFile( out + file, buffer );
	results.captures[ file ] = { ...meta, ...extra, kb: Math.round( buffer.length / 1024 ) };
	log( file, meta.altitude + ' m', 'pitch', meta.pitch, 'sun', meta.sunElevation, 'az', meta.sunAzimuth, meta.draws + ' draws', Math.round( meta.triangles / 1000 ) + 'k tris', Math.round( buffer.length / 1024 ) + ' KB' );

}

async function player( world, stage ) {

	// The normal chase view with the HUD, composited by the browser.
	await page.evaluate( async () => {

		window.A.hide = false;
		for ( let i = 0; i < 3; i ++ ) window.A.step( 0.01 );
		await window.A.wait();
		await new Promise( resolve => requestAnimationFrame( () => requestAnimationFrame( resolve ) ) );
		window.A.step( 0.001 );

	} );
	const file = world + '-hud-' + stage + '.jpg';
	await page.screenshot( { path: out + file, type: 'jpeg', quality: 78, clip: { x: 0, y: 0, width: 1440, height: 900, scale: 0.5 } } );
	await page.evaluate( () => window.A.hide = true );
	log( file );

}

const link = w => '?benchmark&system&' + ( w.sol ? 'here&time=0' : 'visit=0,0,200,0,0,0,0,' + w.id + ',0,0,0,0,0,0' );
const flightLink = ( w, site = w.site ) => link( w ) + '&planet=' + w.planet + '&lat=' + site.lat + '&lon=' + site.lon;

// Search the catalogue for single, sunlike hosts and typical sizes.
async function chooseWorlds() {

	await open( '?benchmark&time=0' );
	const found = await page.evaluate( () => {

		const h = window.auditHost, all = {};
		for ( let i = 0; i < 24000; i ++ ) {

			const id = i < 400 ? i : ( i * 618033 + 12347 ) % h.count;
			if ( ! id ) continue;
			const host = h.starObject( h.galaxyId, id, 0, 0 );
			if ( host.temperature < 5100 || host.temperature > 6700 || host.radius > 1.7 ) continue;
			const planets = h.planetsFor( host );
			if ( h.orbitalFamily( host, planets ) ) continue;
			planets.forEach( ( p, index ) => {

				if ( p.rings ) return;
				const ideal = { earth: 1, ocean: 1.05, desert: 0.95, ice: 0.9, lava: 0.95, gas: 11, rock: 0.8, cloud: 0.95, neptune: 4 }[ p.surface ];
				const airy = { earth: 0.58, ocean: 0.55, desert: 0.24, ice: 0.12, lava: 0.2 }[ p.surface ] || p.atmosphere;
				const score = Math.abs( Math.log( p.radius / ideal ) ) + Math.abs( p.atmosphere - airy ) + ( i < 400 ? 0 : 0.02 );
				( all[ p.surface ] ??= [] ).push( { score, id, planet: index, name: p.name, kind: p.kind, radius: p.radius, color: p.color, atmosphere: p.atmosphere, temperature: p.temperature, star: Math.round( host.temperature ) } );

			} );

		}

		for ( const key in all ) all[ key ] = { total: all[ key ].length, list: all[ key ].sort( ( a, b ) => a.score - b.score ).slice( 0, 6 ) };
		return all;

	} );
	for ( const key in found ) {

		log( key, found[ key ].total );
		for ( const x of found[ key ].list ) log( '   ', JSON.stringify( x ) );

	}

	results.candidates = found;
	const worlds = {};
	for ( const key of [ 'earth', 'desert', 'ice', 'lava', 'gas' ] ) if ( found[ key ] ) worlds[ key ] = { ...found[ key ].list[ 0 ], surface: key };
	worlds.ocean = { id: 17, planet: 1, surface: 'ocean' };
	worlds.sol = { sol: true, planet: 2, surface: 'earth' };
	await writeFile( out + 'worlds.json', JSON.stringify( worlds, null, '\t' ) );
	return worlds;

}

async function space( key, w ) {

	await open( link( w ) + '&planet=' + w.planet );
	const info = await page.evaluate( async index => {

		const A = window.A, g = window.galaxy;
		A.index = index;
		for ( let i = 0; i < 80 && window.auditHost.flight; i ++ ) await A.run( 2, 0.12 );
		const body = g.planets[ index ];
		for ( let i = 0; i < 100 && ! [ 'ready', 'fallback' ].includes( body.button.dataset.detail ); i ++ ) await new Promise( resolve => setTimeout( resolve, 50 ) );
		const { name, kind, radius, atmosphere, surface, temperature, color, rings } = body.planet;
		const solid = ! [ 'gas', 'neptune' ].includes( surface );
		return { name, kind, radius, atmosphere, surface, temperature, color, rings, solid, detail: body.button.dataset.detail, map: body.map.image.width,
			site: solid ? A.site() : null, overcast: [ 'earth', 'ocean' ].includes( surface ) ? A.site( 'overcast' ) : null };

	}, w.planet );
	w.info = info;
	if ( info.solid ) {

		w.site ??= info.site;
		if ( info.overcast ) w.overcast ??= info.overcast;

	}

	log( key, JSON.stringify( { ...info, site: w.site, overcast: w.overcast } ) );
	await page.evaluate( async site => {

		const A = window.A, g = window.galaxy, body = g.planets[ A.index ];
		const { camera, controls } = g;
		const direction = camera.position.clone().sub( controls.target ).normalize();
		if ( site ) {

			const a = site.lat / 57.29578, b = site.lon / 57.29578;
			direction.set( Math.cos( a ) * Math.cos( b ), Math.sin( a ), - Math.cos( a ) * Math.sin( b ) ).applyQuaternion( body.mesh.quaternion );

		}

		camera.position.copy( controls.target ).addScaledVector( direction, 3 * body.worldSize );
		camera.lookAt( controls.target );
		await A.run( 4, 0 );

	}, w.site );
	await shoot( key, 'space', { url: link( w ) + '&planet=' + w.planet } );

}

// How long the maps take. Detailed maps paint in 4 ms slices, then finish in one block.
async function mapCost( key ) {

	results.timing[ key ] ??= {};
	results.timing[ key ].maps = await page.evaluate( async () => {

		const A = window.A, body = window.galaxy.planets[ A.index ];
		const sol = window.galaxy.system.star.name === 'Sol';
		let t = performance.now();
		const small = window.auditHost.planetTexture( body.planet, A.index, sol );
		const overview = performance.now() - t;
		small.dispose();
		// A message loop measures how long each slice keeps input waiting.
		const channel = new MessageChannel();
		let last = performance.now(), longest = 0, over8 = 0, on = true;
		channel.port1.onmessage = () => {

			const now = performance.now();
			longest = Math.max( longest, now - last );
			if ( now - last > 8 ) over8 ++;
			last = now;
			if ( on ) channel.port2.postMessage( 0 );

		};

		channel.port2.postMessage( 0 );
		t = performance.now();
		const map = await window.auditHost.planetTexture( body.planet, A.index, sol, true );
		const wall = performance.now() - t;
		await new Promise( resolve => setTimeout( resolve, 20 ) );
		on = false;
		const size = map.image.width + 'x' + map.image.height;
		map.dispose();
		return { overviewMs: Math.round( overview ), detailWallMs: Math.round( wall ), longestBlockMs: Math.round( longest ), blocksOver8ms: over8, size, bodies: window.galaxy.planets.length };

	} );
	log( key, 'maps', JSON.stringify( results.timing[ key ].maps ) );

}

async function takeOff( key, w, site = w.site ) {

	const ms = await open( w.info.solid ? flightLink( w, site ) : link( w ) + '&planet=' + w.planet );
	await page.evaluate( async ( index, solid ) => {

		const A = window.A;
		A.index = index;
		if ( ! solid ) {

			for ( let i = 0; i < 80 && window.auditHost.flight; i ++ ) await A.run( 2, 0.12 );
			document.getElementById( 'pilot-planet' ).click();

		}

		for ( let i = 0; i < 220 && A.mode() !== 'flight'; i ++ ) await A.run( 2, 0.1 );
		if ( A.mode() !== 'flight' ) throw Error( 'Never reached flight: ' + A.mode() );

	}, w.planet, w.info.solid );
	results.timing[ key ] ??= {};
	const entry = await page.evaluate( () => {

		const list = window.A.stats.filter( s => s.mode !== 'explore' );
		window.A.stats = [];
		return { launchMs: Math.round( window.auditParts.launch?.[ 0 ] || 0 ), slowest: list.sort( ( a, b ) => b.ms - a.ms ).slice( 0, 8 ).map( s => ( { alt: Math.round( s.alt ), ms: Math.round( s.ms ), mode: s.mode } ) ), longTasks: window.longTasks.sort( ( a, b ) => b.ms - a.ms ).slice( 0, 8 ) };

	} );
	results.timing[ key ].entry ??= { openMs: ms, ...entry };
	log( key, 'in flight', JSON.stringify( entry ) );

}

const at = ( altitude, pitch, azimuth ) => page.evaluate( async ( altitude, pitch, azimuth ) => {

	const A = window.A;
	if ( altitude ) await A.to( altitude );
	await A.aim( pitch, azimuth );

}, altitude, pitch, azimuth );

// Work upwards from the end of the scripted approach, so every stage looks down at the same spot.
async function descent( key, w ) {

	await takeOff( key, w );
	const orbit = Math.max( 150000, 450000 * w.info.radius );
	const low = w.info.solid ? 0 : 25;
	for ( const [ stage, altitude, pitch ] of stages ) {

		await limit( 70, key + ' ' + stage, async () => {

			const target = stage === 'orbit' ? Math.min( 450000, orbit ) : altitude + low;
			await at( target, pitch, 100 );
			await shoot( key, stage, { url: w.info.solid ? flightLink( w ) : link( w ) + '&planet=' + w.planet + ' then Fly through clouds' } );
			if ( parts.has( 'timing' ) ) {

				const still = await page.evaluate( () => window.A.play( { frames: 45 } ) );
				delete still.trace;
				delete still.gpuTrace;
				( results.timing[ key ].stages ??= {} )[ stage ] = still;
				log( '   still', JSON.stringify( { cpu: still.cpuMedian, gpu: still.gpuMedian, gpu95: still.gpu95, interval: still.intervalMedian, draws: still.draws, tris: still.triangles } ) );

			}

			if ( parts.has( 'hud' ) && key === 'earth' ) await player( key, stage );
			if ( [ '300m', '10km', '100km', 'orbit' ].includes( stage ) ) {

				await at( 0, - 89.9 );
				await shoot( key, stage + '-down' );
				await at( 0, - 20 );

			}

		} );

	}

}

async function handover( key ) {

	await at( 100000, - 24, 100 );
	for ( const km of [ 90, 70, 50, 35, 25, 15 ] ) {

		await page.evaluate( altitude => window.A.to( altitude ), km * 1000 );
		await shoot( key, 'handover-' + km + 'km' );

	}

}

async function clouds( key, w ) {

	// Straight down at the clear site, then at an overcast one.
	for ( const name of [ 'site', 'overcast' ] ) {

		if ( ! w[ name ] ) continue;
		await takeOff( key, w, w[ name ] );
		const tag = name === 'site' ? 'clear' : 'overcast';
		for ( const km of [ 4.5, 30, 300 ] ) {

			await at( km * 1000, - 89.9 );
			await shoot( key, 'clouds-' + tag + '-' + km + 'km', { url: flightLink( w, w[ name ] ), mapCloud: w[ name ].cloud } );

		}

		await at( 0, - 20 );
		await at( 4500, - 12, 100 );
		await shoot( key, 'clouds-' + tag + '-deck' );

	}

}

async function timing( key ) {

	await at( 100000, - 24 );
	const fall = await page.evaluate( () => window.A.play( { frames: 420, keys: [ 'KeyX' ], stop: 320 } ) );
	fall.load = loadavg()[ 0 ];
	results.timing[ key ].descent = fall;
	log( key, 'descent', JSON.stringify( { ...fall, trace: undefined, gpuTrace: undefined } ) );
	await at( 300, 0 );
	const cruise = await page.evaluate( () => window.A.play( { frames: 240, keys: [ 'KeyW' ] } ) );
	results.timing[ key ].cruise = cruise;
	log( key, 'cruise at 300 m', JSON.stringify( { ...cruise, trace: undefined, gpuTrace: undefined } ) );

}

// Contact sheets, drawn by the browser on a plain 2D canvas.
async function sheet( file, columns, rows, width = 2400 ) {

	const images = [];
	for ( const [ label, names ] of rows ) {

		const line = [];
		for ( const name of names ) line.push( existsSync( out + name + '.jpg' ) ? ( await readFile( out + name + '.jpg' ) ).toString( 'base64' ) : null );
		images.push( { label, line } );

	}

	const data = await page.evaluate( async ( columns, images, width ) => {

		const gap = 4, head = 34, w = Math.floor( ( width - gap ) / columns.length ) - gap, h = Math.round( w * 0.625 );
		const board = document.createElement( 'canvas' );
		board.width = width;
		board.height = head + images.length * ( h + gap );
		const ctx = board.getContext( '2d' );
		ctx.fillStyle = '#10141b';
		ctx.fillRect( 0, 0, board.width, board.height );
		ctx.imageSmoothingQuality = 'high';
		ctx.fillStyle = '#dce6f2';
		ctx.font = '600 19px system-ui';
		columns.forEach( ( text, i ) => ctx.fillText( text, gap + i * ( w + gap ) + 6, 23 ) );
		for ( const [ j, { label, line } ] of images.entries() ) for ( const [ i, data ] of line.entries() ) {

			const x = gap + i * ( w + gap ), y = head + j * ( h + gap );
			if ( data ) {

				const blob = await ( await fetch( 'data:image/jpeg;base64,' + data ) ).blob();
				ctx.drawImage( await createImageBitmap( blob ), x, y, w, h );

			}

			if ( i === 0 ) {

				ctx.font = '600 20px system-ui';
				ctx.lineWidth = 5;
				ctx.strokeStyle = '#000b';
				ctx.strokeText( label, x + 9, y + h - 11 );
				ctx.fillStyle = '#fff';
				ctx.fillText( label, x + 9, y + h - 11 );

			}

		}

		return board.toDataURL( 'image/jpeg', 0.82 ).split( ',' )[ 1 ];

	}, columns, images, width );
	await writeFile( fileURLToPath( new URL( './captures/' + file, import.meta.url ) ), Buffer.from( data, 'base64' ) );
	log( file );

}

async function sheets() {

	if ( ! page || page.isClosed() ) page = await browser.newPage();
	const names = { earth: 'Earth-like', ocean: 'Ocean', desert: 'Desert', ice: 'Ice', lava: 'Lava', gas: 'Gas giant', sol: 'Earth (NASA maps)' };
	const all = Object.entries( names );
	const steps = [ 'space', 'orbit', '100km', '30km', '10km', '3km', '300m', 'ground' ];
	await sheet( 'audit-grid.jpg', [ '3 radii', 'Low orbit', '100 km', '30 km', '10 km', '3 km', '300 m', 'Ground' ],
		all.map( ( [ key, name ] ) => [ name, steps.map( s => key + '-' + ( s === 'ground' && ! existsSync( out + key + '-ground.jpg' ) ? 'sea' : s ) ) ] ) );
	await sheet( 'audit-down.jpg', [ 'Low orbit', '100 km', '10 km', '300 m' ], all.map( ( [ key, name ] ) => [ name, [ 'orbit', '100km', '10km', '300m' ].map( s => key + '-' + s + '-down' ) ] ), 1800 );
	await sheet( 'audit-handover.jpg', [ '90 km', '70 km', '50 km', '35 km', '25 km', '15 km' ],
		all.slice( 0, 5 ).map( ( [ key, name ] ) => [ name, [ 90, 70, 50, 35, 25, 15 ].map( k => key + '-handover-' + k + 'km' ) ] ) );
	await sheet( 'audit-clouds.jpg', [ '300 km, down', '30 km, down', '4.5 km, down', '4.5 km, level' ],
		[ 'clear', 'overcast' ].map( t => [ 'Map says ' + t, [ '300km', '30km', '4.5km', 'deck' ].map( s => 'earth-clouds-' + t + '-' + s ) ] ), 2000 );

}

// Device facts and the cost of reading a small buffer back while flying.
async function device() {

	const facts = await page.evaluate( async () => {

		const r = window.galaxy.renderer, gpu = r.backend.device;
		const names = [ 'maxTextureArrayLayers', 'maxStorageBufferBindingSize', 'maxBufferSize', 'maxComputeWorkgroupStorageSize', 'maxStorageBuffersPerShaderStage',
			'maxTextureDimension2D', 'maxTextureDimension3D', 'maxComputeInvocationsPerWorkgroup', 'maxStorageTexturesPerShaderStage', 'maxSampledTexturesPerShaderStage', 'maxColorAttachmentBytesPerSample' ];
		const adapter = await navigator.gpu.requestAdapter();
		const pick = limits => Object.fromEntries( names.map( n => [ n, limits[ n ] ] ) );
		const raf = () => new Promise( resolve => requestAnimationFrame( resolve ) );
		const ms = [], frames = [], jobs = [];
		let frame = 0, pending = 0;
		for ( let i = 0; ms.length < 50 && i < 600; i ++ ) {

			await raf();
			if ( pending >= 2 ) continue;
			pending ++;
			window.A.press( [ 'KeyW' ] );
			r.updateFrame( 1 / 60 );
			window.galaxy.frame( 1 / 60 );
			frame ++;
			gpu.queue.onSubmittedWorkDone().then( () => pending -- );
			if ( i % 4 === 0 ) {

				const t = performance.now(), from = frame;
				jobs.push( r.getArrayBufferAsync( window.galaxy.hierarchy.indirect ).then( () => {

					ms.push( performance.now() - t );
					frames.push( frame - from );

				} ) );

			}

		}

		window.A.press( [] );
		await Promise.race( [ Promise.all( jobs ), new Promise( resolve => setTimeout( resolve, 2000 ) ) ] );
		const order = list => list.sort( ( a, b ) => a - b );
		order( ms );
		order( frames );
		const { vendor, architecture, device, description } = adapter.info || {};
		return { userAgent: navigator.userAgent, info: { vendor, architecture, device, description },
			features: [ ...gpu.features ].sort(), adapterFeatures: [ ...adapter.features ].sort(), compatibilityMode: r.backend.compatibilityMode ?? null,
			limits: pick( gpu.limits ), adapterLimits: pick( adapter.limits ),
			readback: { samples: ms.length, bytes: window.galaxy.hierarchy.indirect.array?.byteLength, medianMs: ms[ ms.length >> 1 ], worstMs: ms.at( - 1 ), medianFrames: frames[ frames.length >> 1 ], worstFrames: frames.at( - 1 ) } };

	} );
	results.device = { chrome: await browser.version(), ...facts };
	log( 'device', JSON.stringify( results.device ) );

	// Terrain cost at set heights, hovering and then flying forwards.
	results.terrain = {};
	for ( const height of [ 30, 5000, 60000 ] ) {

		await at( height, 0 );
		for ( const [ name, keys ] of [ [ 'hover', [] ], [ 'forward', [ 'KeyW' ] ] ] ) {

			const { parts, cpuMedian, cpuMax } = await page.evaluate( keys => window.A.play( { frames: 90, keys } ), keys );
			results.terrain[ height + ' m ' + name ] = { terrain: parts.terrain, cpuMedian, cpuMax };
			log( 'terrain', height, name, JSON.stringify( results.terrain[ height + ' m ' + name ] ) );

		}

	}

}

async function walkAbout( key, stage, extra ) {

	const ok = await page.evaluate( async () => {

		const A = window.A;
		for ( let i = 0; i < 150 && A.mode() !== 'landed'; i ++ ) await A.run( 2, 0.1 );
		if ( A.mode() !== 'landed' ) return 'still ' + A.mode();
		document.getElementById( 'disembark' ).click();
		await A.run( 12, 0.1 );
		await A.run( 30, 0.1, [ 'KeyW', 'ShiftLeft' ] );
		return A.mode();

	} );
	log( key, stage, ok );
	await page.evaluate( () => window.A.hide = false );
	await at( 0, - 6, 100 );
	await shoot( key, stage, extra );
	if ( parts.has( 'timing' ) ) {

		const still = await page.evaluate( () => window.A.play( { frames: 45 } ) );
		delete still.trace;
		delete still.gpuTrace;
		( results.timing[ key ].stages ??= {} )[ stage ] = still;
		log( '   still', JSON.stringify( { cpu: still.cpuMedian, gpu: still.gpuMedian, draws: still.draws, tris: still.triangles, parts: still.parts } ) );

	}

	await at( 0, - 38 );
	await shoot( key, stage + '-feet' );
	await at( 0, - 4, - 35 );
	await shoot( key, stage + '-sunward' );

}

async function ground( key, w ) {

	await at( 60, - 10 );
	const dry = await page.evaluate( () => {

		const button = document.getElementById( 'touchdown' );
		if ( button.hidden ) return false;
		button.click();
		return true;

	} );
	if ( ! dry ) {

		await at( 30, - 5, 100 );
		await shoot( key, 'sea', { url: flightLink( w ) } );
		return;

	}

	await walkAbout( key, 'ground', { url: flightLink( w ) } );
	await liftOff();

}

// Back into the ship and up, so later parts can fly on.
async function liftOff() {

	await page.evaluate( async () => {

		const A = window.A;
		document.getElementById( 'board' ).click();
		A.hide = true;
		await A.run( 18, 0.1 );
		await A.run( 24, 0.1, [ 'Space' ] );

	} );

}

async function scripted( key, w ) {

	// The Land button: a scripted cove that ignores the relief at this address.
	const url = link( w ) + '&land=' + w.planet;
	await open( url );
	await page.evaluate( async index => {

		const A = window.A;
		A.index = index;
		for ( let i = 0; i < 160 && A.mode() !== 'landed'; i ++ ) await A.run( 2, 0.1 );

	}, w.planet );
	await walkAbout( key, 'landsite', { url } );
	await liftOff();
	await at( 300, - 12, 100 );
	await shoot( key, 'landsite-300m', { url } );

	// The same address through free flight, for comparison.
	const place = results.captures[ key + '-landsite-300m.jpg' ];
	const site = { lat: Number( place.latitude ).toFixed( 3 ), lon: Number( place.longitude ).toFixed( 3 ) };
	await takeOff( key, w, site );
	await at( 300, - 12, 100 );
	await shoot( key, 'landsite-natural-300m', { url: flightLink( w, site ) } );

}

async function cruise( key, w ) {

	// What the Low orbit button shows: the host scene's 96 x 64 sphere.
	const url = link( w ) + '&planet=' + w.planet + '&loworbit';
	await open( url );
	await page.evaluate( async index => {

		const A = window.A, body = window.galaxy.planets[ index ];
		A.index = index;
		for ( let i = 0; i < 100 && ! [ 'ready', 'fallback' ].includes( body.button.dataset.detail ); i ++ ) await new Promise( resolve => setTimeout( resolve, 50 ) );
		await A.run( 10, 0.05 );

	}, w.planet );
	await shoot( key, 'loworbit', { url } );

}

async function profile( key, w ) {

	const client = await page.createCDPSession();
	await client.send( 'Profiler.enable' );
	await client.send( 'Profiler.setSamplingInterval', { interval: 250 } );
	const read = ( { profile } ) => {

		const nodes = new Map( profile.nodes.map( n => [ n.id, { ...n, self: 0 } ] ) );
		profile.samples.forEach( ( id, i ) => nodes.get( id ).self += profile.timeDeltas[ i ] / 1000 );
		const total = {}, self = {};
		const visit = ( id, above ) => {

			const n = nodes.get( id ), name = n.callFrame.functionName || '(anonymous)';
			let sum = n.self;
			self[ name ] = ( self[ name ] || 0 ) + n.self;
			const inside = above.has( name );
			const next = new Set( above ).add( name );
			for ( const c of n.children || [] ) sum += visit( c, next );
			if ( ! inside ) total[ name ] = ( total[ name ] || 0 ) + sum;
			return sum;

		};

		visit( profile.nodes[ 0 ].id, new Set() );
		const top = o => Object.entries( o ).sort( ( a, b ) => b[ 1 ] - a[ 1 ] ).slice( 0, 34 ).map( ( [ k, v ] ) => k + ' ' + v.toFixed( 1 ) );
		return { self: top( self ), total: top( total ) };

	};

	await at( 100000, - 24 );
	await client.send( 'Profiler.start' );
	const fall = await page.evaluate( () => window.A.play( { frames: 420, keys: [ 'KeyX' ], stop: 320 } ) );
	results.profile ??= {};
	results.profile[ key + ' descent 100 km to 320 m' ] = { frames: fall.frames, ...read( await client.send( 'Profiler.stop' ) ) };
	await at( 300, - 4 );
	await client.send( 'Profiler.start' );
	const along = await page.evaluate( () => window.A.play( { frames: 240, keys: [ 'KeyW' ] } ) );
	results.profile[ key + ' cruise at 300 m' ] = { frames: along.frames, ...read( await client.send( 'Profiler.stop' ) ) };
	for ( const name in results.profile ) log( name, results.profile[ name ].frames, 'frames', results.profile[ name ].total.slice( 0, 24 ).join( ' | ' ) );

}

try {

	browser = await puppeteer.launch( { channel: process.env.CHROME_BIN ? undefined : 'chrome', executablePath: process.env.CHROME_BIN, headless: true, protocolTimeout: 300000, args: [ '--enable-unsafe-webgpu' ] } );
	log( 'Chrome', await browser.version(), 'load', loadavg()[ 0 ].toFixed( 1 ) );
	let worlds = await load( 'worlds.json', null );
	if ( ! worlds || parts.has( 'probe' ) ) worlds = await limit( 120, 'probe', chooseWorlds );
	const order = [ 'earth', 'ocean', 'desert', 'ice', 'lava', 'gas', 'sol' ].filter( k => worlds[ k ] && ( ! only.length || only.includes( k ) ) );
	for ( const key of order ) {

		const w = worlds[ key ];
		await limit( 90, key + ' space', async () => {

			await space( key, w );
			if ( parts.has( 'timing' ) ) await mapCost( key );

		} );
		if ( ! w.info ) continue;
		await writeFile( out + 'worlds.json', JSON.stringify( worlds, null, '\t' ) );
		if ( parts.has( 'base' ) ) await limit( 240, key + ' descent', () => descent( key, w ) );
		else if ( [ 'handover', 'timing', 'device', 'profile', 'ground' ].some( p => parts.has( p ) ) ) await limit( 90, key + ' take off', () => takeOff( key, w ) );
		if ( parts.has( 'handover' ) && w.info.solid && key !== 'sol' ) await limit( 90, key + ' handover', () => handover( key ) );
		if ( parts.has( 'ground' ) && w.info.solid ) await limit( 120, key + ' ground', () => ground( key, w ) );
		if ( parts.has( 'timing' ) ) await limit( 90, key + ' timing', () => timing( key ) );
		if ( parts.has( 'device' ) && key === 'earth' ) await limit( 90, 'device', device );
		if ( parts.has( 'profile' ) && key === 'earth' ) await limit( 90, key + ' profile', () => profile( key, w ) );
		if ( parts.has( 'cruise' ) && key !== 'sol' ) await limit( 60, key + ' cruise', () => cruise( key, w ) );
		if ( parts.has( 'clouds' ) && key === 'earth' ) await limit( 150, key + ' clouds', () => clouds( key, w ) );
		if ( parts.has( 'land' ) && [ 'earth', 'ocean', 'desert' ].includes( key ) ) await limit( 150, key + ' land', () => scripted( key, w ) );

	}

	if ( parts.has( 'grid' ) ) await limit( 60, 'sheets', sheets );

} catch ( error ) {

	log( 'FATAL', error.stack );
	results.errors.push( error.message );

} finally {

	await save();
	log( 'done', Object.keys( results.captures ).length, 'captures', results.errors.length, 'errors' );
	if ( browser ) await Promise.race( [ browser.close(), new Promise( resolve => setTimeout( resolve, 8000 ) ) ] );
	await server.close();
	process.exit( 0 );

}
