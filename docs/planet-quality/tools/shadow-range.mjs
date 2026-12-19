// How far shadows reach, in two builds, from the same seats, and what each frame costs.
//
//   npm run build
//   node docs/planet-quality/tools/shadow-range.mjs --before <folder holding an older dist/> --out <folder> [--rounds 3]
//
// Needs a WebGPU browser and a GPU with nothing else on it. The pages are driven as in
// capture-audit.mjs, on the audit's Earth-like world and clear site, with the ship shown.
// Both builds stay open side by side, and timing alternates between them round by round.
// A third page runs the new build with its far range cut to the plan's 350 m, for comparison.
// Pictures are 1920 x 1200 JPEGs named <build>-<seat>.jpg; numbers go to shadow-range.json.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { loadavg } from 'node:os';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import puppeteer from 'puppeteer-core';
import { preview } from 'vite';

const root = fileURLToPath( new URL( '../../../', import.meta.url ) );
const arg = ( name, value ) => {

	const i = process.argv.indexOf( '--' + name );
	return i < 0 ? value : process.argv[ i + 1 ];

};

const out = arg( 'out' ) && resolve( arg( 'out' ) ) + '/';
const older = arg( 'before' ) && resolve( arg( 'before' ) ) + '/';
const rounds = Number( arg( 'rounds', 3 ) );
if ( ! out || ! older ) throw Error( 'Pass --before <folder with dist/> and --out <folder>' );
await mkdir( out, { recursive: true } );

const started = Date.now();
const log = ( ...a ) => console.log( ( ( Date.now() - started ) / 1000 ).toFixed( 1 ).padStart( 7 ), ...a );
const results = { started: new Date().toISOString(), load: [ loadavg()[ 0 ] ], captures: {}, timing: [], strips: {}, errors: [] };
const save = () => writeFile( out + 'shadow-range.json', JSON.stringify( results, null, '\t' ) );
process.on( 'unhandledRejection', error => log( 'REJECTED', String( error?.message ).slice( 0, 200 ) ) );

const worlds = JSON.parse( await readFile( root + 'docs/planet-quality/captures/audit/worlds.json', 'utf8' ) );
const earth = worlds.earth;
const link = '?benchmark&system&visit=0,0,200,0,0,0,0,' + earth.id + ',0,0,0,0,0,0&planet=' + earth.planet + '&lat=' + earth.site.lat + '&lon=' + earth.site.lon;
results.link = link;

// The same seats in every build: altitude of the ship, pitch in degrees, and the
// sun's bearing from the nose (positive to the left). At 130 the ship's shadow
// falls ahead and to the right, inside the frame.
const seats = [
	[ '40m', 40, - 15, 130 ], [ '150m', 150, - 15, 130 ], [ '300m', 300, - 15, 130 ],
	// The audit's own 300 m seat, which hides the ship; here it is shown.
	[ 'audit-300m', 300, - 9, 100 ],
	// Ground from 190 m out, across the change from the near range to the far one.
	[ '40m-down', 40, - 35, 130 ]
];

const builds = {
	before: { folder: older },
	after: { folder: root },
	plan: { folder: root, flight: source => {

		if ( ! source.includes( 'reach = 700' ) ) throw Error( 'Cannot find the shadow reach' );
		// Full shadow to about 340 m, gone by 450 m.
		return source.replace( 'reach = 700', 'reach = 450' );

	} }
};

for ( const build of Object.values( builds ) ) {

	build.server = await preview( { root: build.folder, logLevel: 'warn', preview: { host: '127.0.0.1', port: 0 } } );
	build.base = build.server.resolvedUrls.local[ 0 ];
	build.html = ( await readFile( build.folder + 'dist/index.html', 'utf8' ) ).replace( 'window.galaxy = {', `window.auditHost = {
		scanWorlds, starObject, planetsFor, orbitalFamily, planetTexture, count,
		get flight() { return systemFlight; }, get request() { return launchRequest; }, get galaxyId() { return currentGalaxy; } };
		window.galaxy = {` );
	if ( ! build.html.includes( 'auditHost' ) ) throw Error( 'Could not expose the host functions' );
	if ( build.flight ) build.source = build.flight( await readFile( build.folder + 'dist/jsm/asteria/AsteriaFlight.js', 'utf8' ) );

}

// Runs in the page.
function helpers() {

	const g = window.galaxy, r = g.renderer, queue = r.backend.device.queue;
	const hud = document.getElementById( 'flight-hud' );
	const raf = () => new Promise( resolve => requestAnimationFrame( resolve ) );
	const deg = 180 / Math.PI;
	r.backend.device.addEventListener( 'uncapturederror', e => console.error( 'GPU ' + e.error.message.slice( 0, 400 ) ) );
	r.frameAutoUpdate = false;
	const known = new WeakMap();
	const render = r.render;
	const A = window.A = { hide: false, index: 0, down: new Set() };
	r.render = function ( scene, camera ) {

		if ( A.hide ) {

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
	A.place = () => ( { x: Number( hud.dataset.x ), z: Number( hud.dataset.z ), altitude: A.altitude() } );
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
	const ctx = board.getContext( '2d' );
	A.shot = async () => {

		r.updateFrame( 0 );
		g.frame( 0 );
		board.width = r.domElement.width;
		board.height = r.domElement.height;
		ctx.drawImage( r.domElement, 0, 0 );
		const blob = await new Promise( resolve => board.toBlob( resolve, 'image/jpeg', 0.92 ) );
		const bytes = new Uint8Array( await blob.arrayBuffer() );
		let text = '';
		for ( let i = 0; i < bytes.length; i += 32768 ) text += String.fromCharCode( ...bytes.subarray( i, i + 32768 ) );
		const { elevation, azimuth } = A.sun();
		return { data: btoa( text ), meta: {
			altitude: Math.round( A.altitude() ), pitch: Math.round( A.pitch() ), mode: A.mode(),
			draws: r.info.render.drawCalls, triangles: r.info.render.triangles,
			sunElevation: Number( elevation.toFixed( 1 ) ), sunAzimuth: Math.round( azimuth ),
			x: hud.dataset.x, z: hud.dataset.z, canvas: r.domElement.width + 'x' + r.domElement.height
		} };

	};

	// Play at the display rate with the app's own two-frame queue limit, and
	// read the GPU time of every third frame.
	A.play = async ( { frames, dt = 1 / 60, keys = [] } ) => {

		const rows = [], gpu = [], jobs = [];
		let pending = 0;
		for ( let i = 0; i < frames; ) {

			await raf();
			if ( pending >= 2 ) continue;
			i ++;
			pending ++;
			A.press( keys );
			const t = performance.now();
			r.updateFrame( dt );
			const measure = i % 3 === 0;
			if ( measure ) g.timer.begin();
			g.frame( dt );
			const cpu = performance.now() - t;
			if ( measure ) jobs.push( g.timer.end().then( x => x && gpu.push( x.delta ) ) );
			queue.onSubmittedWorkDone().then( () => pending -- );
			rows.push( cpu );

		}

		A.press( [] );
		r.updateFrame( 0 );
		for ( let i = 0; i < 20; i ++ ) {

			await raf();
			r.backend.resolveTimestamps();

		}

		await Promise.race( [ Promise.all( jobs ), new Promise( resolve => setTimeout( resolve, 1500 ) ) ] );
		const at = ( list, p ) => list.length ? Number( list.slice().sort( ( a, b ) => a - b )[ Math.min( list.length - 1, Math.floor( p * list.length ) ) ].toFixed( 2 ) ) : null;
		return { frames: rows.length, cpuMedian: at( rows, 0.5 ), cpu95: at( rows, 0.95 ), gpuMedian: at( gpu, 0.5 ), gpu95: at( gpu, 0.95 ), gpuSamples: gpu.length,
			canvas: r.domElement.width + 'x' + r.domElement.height, altitude: Math.round( A.altitude() ) };

	};

	return r.domElement.width + 'x' + r.domElement.height;

}

let browser;
async function open( name ) {

	const build = builds[ name ];
	const page = await browser.newPage();
	page.setDefaultTimeout( 180000 );
	page.on( 'pageerror', e => {

		results.errors.push( name + ': ' + e.message.slice( 0, 300 ) );
		log( name, 'PAGE', e.message.slice( 0, 300 ) );

	} );
	page.on( 'console', m => {

		if ( m.type() !== 'error' ) return;
		results.errors.push( name + ': ' + m.text().slice( 0, 300 ) );
		log( name, 'CONSOLE', m.text().slice( 0, 300 ) );

	} );
	// 1440 x 900 at twice the density is the app's 1920 x 1200 cap, as in the audit.
	await page.setViewport( { width: 1440, height: 900, deviceScaleFactor: 2 } );
	await page.emulateMediaFeatures( [ { name: 'prefers-reduced-motion', value: 'no-preference' } ] );
	await page.setRequestInterception( true );
	page.on( 'request', request => {

		if ( build.source && request.url().endsWith( '/AsteriaFlight.js' ) ) request.respond( { status: 200, contentType: 'text/javascript; charset=utf-8', body: build.source } );
		else if ( request.isNavigationRequest() && request.frame() === page.mainFrame() ) request.respond( { status: 200, contentType: 'text/html; charset=utf-8', body: build.html } );
		else request.continue();

	} );
	// The script draws every frame itself. Keeping the app's own loop out stops it
	// from resizing the canvas when frames run slow, so every build draws 1920 x 1200.
	await page.evaluateOnNewDocument( () => Object.defineProperty( document, 'hidden', { configurable: true, get: () => true } ) );
	const t = Date.now();
	await page.goto( build.base + link );
	await page.waitForFunction( () => !! window.galaxy, { timeout: 300000 } );
	const canvas = await page.evaluate( helpers );
	log( name, 'open', Date.now() - t, 'ms', canvas );
	await page.evaluate( async index => {

		const A = window.A;
		A.index = index;
		for ( let i = 0; i < 260 && A.mode() !== 'flight'; i ++ ) await A.run( 2, 0.1 );
		if ( A.mode() !== 'flight' ) throw Error( 'Never reached flight: ' + A.mode() );

	}, earth.planet );
	log( name, 'in flight' );
	build.page = page;
	return page;

}

async function limit( seconds, name, work ) {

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

// Turning can cost height, so climb and aim again until the ship is within 8%.
const at = ( page, altitude, pitch, azimuth ) => page.evaluate( async ( altitude, pitch, azimuth ) => {

	const A = window.A;
	for ( let i = 0; i < 4; i ++ ) {

		if ( altitude ) await A.to( altitude );
		await A.aim( pitch, azimuth );
		if ( ! altitude || Math.abs( A.altitude() / altitude - 1 ) < 0.08 ) return;

	}

}, altitude, pitch, azimuth );

async function shoot( name, file, extra = {} ) {

	const page = builds[ name ].page;
	const { data, meta } = await page.evaluate( () => window.A.shot() );
	const buffer = Buffer.from( data, 'base64' );
	await writeFile( out + name + '-' + file + '.jpg', buffer );
	results.captures[ name + '-' + file + '.jpg' ] = { ...meta, ...extra, kb: Math.round( buffer.length / 1024 ) };
	log( name + '-' + file + '.jpg', meta.altitude + ' m', 'pitch', meta.pitch, 'sun', meta.sunElevation, 'az', meta.sunAzimuth, meta.draws + ' draws', meta.canvas, Math.round( buffer.length / 1024 ) + ' KB' );

}

// Consecutive frames while hovering and while flying on, for shimmer and seams.
async function strip( name, tag, keys, count = 6 ) {

	const page = builds[ name ].page;
	const places = [];
	for ( let i = 0; i < count; i ++ ) {

		places.push( await page.evaluate( async keys => {

			window.A.press( keys );
			window.A.step( 1 / 60 );
			await window.A.wait();
			return window.A.place();

		}, keys ) );
		await shoot( name, tag + '-' + i );

	}

	await page.evaluate( () => window.A.press( [] ) );
	results.strips[ name + '-' + tag ] = places;

}

try {

	browser = await puppeteer.launch( { channel: process.env.CHROME_BIN ? undefined : 'chrome', executablePath: process.env.CHROME_BIN, headless: true, protocolTimeout: 600000, args: [ '--enable-unsafe-webgpu' ] } );
	results.chrome = await browser.version();
	log( 'Chrome', results.chrome, 'load', loadavg()[ 0 ].toFixed( 1 ) );
	for ( const name of [ 'before', 'after' ] ) await limit( 600, name + ' open', () => open( name ) );
	const pair = [ 'before', 'after' ].filter( name => builds[ name ].page );

	// The same seats, taking the builds in turn.
	for ( const [ i, [ seat, altitude, pitch, azimuth ] ] of seats.entries() ) {

		for ( const name of i % 2 ? pair.slice().reverse() : pair ) {

			await limit( 240, name + ' ' + seat, async () => {

				await builds[ name ].page.bringToFront();
				await at( builds[ name ].page, altitude, pitch, azimuth );
				await shoot( name, seat );

			} );

		}

	}

	// Hover at 150 m, then fly on nearly level from 165 m.
	for ( const name of pair ) {

		await limit( 300, name + ' strips', async () => {

			const page = builds[ name ].page;
			await page.bringToFront();
			await at( page, 150, - 15, 130 );
			await strip( name, 'hover', [] );
			await at( page, 165, - 4, 130 );
			await page.evaluate( () => window.A.run( 60, 1 / 60, [ 'KeyW' ] ) );
			await strip( name, 'fly', [ 'KeyW' ] );

		} );

	}

	// Frame time, alternating which build goes first: hovering at 40 m and at
	// 150 m, and flying on from 165 m.
	for ( let round = 0; round < rounds; round ++ ) {

		for ( const name of round % 2 ? pair.slice().reverse() : pair ) {

			await limit( 400, name + ' timing ' + round, async () => {

				const page = builds[ name ].page;
				await page.bringToFront();
				const row = { round, build: name, load: loadavg()[ 0 ] };
				await at( page, 40, - 15, 130 );
				row.low = await page.evaluate( () => window.A.play( { frames: 180 } ) );
				await at( page, 150, - 15, 130 );
				row.hover = await page.evaluate( () => window.A.play( { frames: 180 } ) );
				await at( page, 165, - 4, 130 );
				row.fly = await page.evaluate( () => window.A.play( { frames: 180, keys: [ 'KeyW' ] } ) );
				results.timing.push( row );
				log( name, 'round', round, JSON.stringify( row ) );

			} );

		}

	}

	// On foot among the trees: the near range up close, at the audit's ground seat.
	for ( const name of pair ) {

		await limit( 360, name + ' ground', async () => {

			const page = builds[ name ].page;
			await page.bringToFront();
			await at( page, 60, - 10 );
			const state = await page.evaluate( async () => {

				const A = window.A, button = document.getElementById( 'touchdown' );
				if ( button.hidden ) return 'no landing here';
				button.click();
				for ( let i = 0; i < 150 && A.mode() !== 'landed'; i ++ ) await A.run( 2, 0.1 );
				if ( A.mode() !== 'landed' ) return 'still ' + A.mode();
				await A.run( 8, 0.1 );
				return A.mode();

			} );
			log( name, 'landed', state );
			await at( page, 0, - 20, 130 );
			await shoot( name, 'landed' );
			await page.evaluate( async () => {

				const A = window.A;
				document.getElementById( 'disembark' ).click();
				await A.run( 12, 0.1 );
				await A.run( 30, 0.1, [ 'KeyW', 'ShiftLeft' ] );

			} );
			await at( page, 0, - 6, 100 );
			await shoot( name, 'ground' );
			await at( page, 0, - 38 );
			await shoot( name, 'ground-feet' );

		} );

	}

	for ( const name of pair ) await builds[ name ].page.close().catch( () => {} );

	// The plan's 350 m reach, at the seats where it differs.
	await limit( 900, 'plan', async () => {

		const page = await open( 'plan' );
		for ( const [ seat, altitude, pitch, azimuth ] of seats.filter( s => s[ 1 ] >= 150 ) ) {

			await at( page, altitude, pitch, azimuth );
			await shoot( 'plan', seat );

		}

		await page.close();

	} );

} catch ( error ) {

	log( 'FATAL', error.stack );
	results.errors.push( error.message );

} finally {

	results.load.push( loadavg()[ 0 ] );
	results.finished = new Date().toISOString();
	await save();
	log( 'done', Object.keys( results.captures ).length, 'captures', results.errors.length, 'errors' );
	if ( browser ) await Promise.race( [ browser.close(), new Promise( resolve => setTimeout( resolve, 8000 ) ) ] );
	for ( const build of Object.values( builds ) ) await build.server.close();
	process.exit( 0 );

}
