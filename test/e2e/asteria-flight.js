// Run with node test/e2e/asteria-flight.js on a WebGPU-capable machine.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { preview } from 'vite';

const server = await preview( { preview: { host: '127.0.0.1', port: 0 } } );
let browser;

try {

	const url = process.argv[ 2 ] || server.resolvedUrls.local[ 0 ];
	browser = await puppeteer.launch( { channel: process.env.CHROME_BIN ? undefined : 'chrome', executablePath: process.env.CHROME_BIN, headless: true, args: [ '--enable-unsafe-webgpu' ] } );
	const page = await browser.newPage();
	const errors = [];
	page.on( 'pageerror', error => { console.error( error.message ); errors.push( error.message ); } );
	page.on( 'console', msg => {

		if ( msg.type() === 'error' ) console.error( msg.text().slice( 0, 600 ) );
		if ( msg.type() === 'error' ) errors.push( msg.text().slice( 0, 600 ) );

	} );
	await page.emulateMediaFeatures( [ { name: 'prefers-reduced-motion', value: 'no-preference' } ] );
	// A fresh visit offers a new universe. A shared name reproduces it.
	async function offeredSeed( search = '' ) {

		await page.goto( url + search );
		await page.waitForSelector( '#initial-seed', { visible: true } );
		return page.$eval( '#initial-seed', input => input.value );

	}

	const fresh = await offeredSeed();
	assert.match( fresh, /^[0-9A-Z]+$/ );
	assert.notEqual( await offeredSeed(), fresh );
	assert.equal( await offeredSeed( '?seed=' + fresh ), fresh );
	assert.equal( await offeredSeed( '?seed=Asteria' ), 'Asteria' );

	// The same stars must stay addressable as the disc bends. Measure
	// the core independently of its surrounding arms, even on thin discs.
	await page.goto( url + '?benchmark&time=0&heightScale=0.15&warp=0&bulge=0' );
	await page.waitForFunction( () => !! window.galaxy );
	const shape = await page.evaluate( () => {

		const g = window.galaxy;
		const ids = Array.from( { length: 5000 }, ( _, i ) => i );
		const flat = ids.map( i => g.orbitPoint( i, 0 ) );
		const set = key => {

			const input = document.getElementById( 'gs-' + key );
			input.value = '1';
			input.dispatchEvent( new Event( 'input' ) );
			g.frame( 0 );

		};

		set( 'bulge' );
		let core = 0, outer = 0;
		for ( const i of ids ) {

			const p = g.orbitPoint( i, 0 );
			const r = Math.hypot( p.x, p.z );
			if ( r < 10 && Math.abs( p.y ) > 3 ) core ++;
			if ( r > 24 && p.y !== flat[ i ].y ) throw Error( 'Bulge moved the outer disc' );

		}

		set( 'warp' );
		for ( const i of ids ) {

			const p = g.orbitPoint( i, 0 );
			if ( p.x !== flat[ i ].x || p.z !== flat[ i ].z ) throw Error( 'Changed an in-plane orbit' );
			if ( Math.hypot( p.x, p.z ) > 65 && Math.abs( p.y - flat[ i ].y ) > 1 ) outer ++;

		}

		document.getElementById( 'gs-reset' ).click();
		return { core, outer, reset: ! new URLSearchParams( location.search ).has( 'warp' ) };

	} );
	assert( shape.core > 50 && shape.outer > 100 && shape.reset );

	// The navigator must track free flight in a rotated, non-home galaxy,
	// even when the pilot keeps the same scale and destination selected.
	await page.goto( url + '?seed=Adam&abundance=1.25&clouds=1.25&growth=1.25&region=7739&galaxy=56289&benchmark&time=0' );
	await page.waitForFunction( () => !! window.galaxy );
	await page.evaluate( () => {

		document.getElementById( 'pilot-space' ).click();
		window.galaxy.frame( 0 );

	} );
	await page.keyboard.press( 'n' );
	const chartAt = async ( scope, radius ) => page.evaluate( async ( scope, radius ) => {

		const g = window.galaxy;
		const panel = document.getElementById( 'flight-projection' );
		const control = panel.querySelector( '[data-scope="' + scope + '"]' );
		if ( control.getAttribute( 'aria-pressed' ) !== 'true' ) control.click();
		g.camera.position.set( radius, 0, 0 );
		// Chart refresh is throttled by wall time, independently of the simulation.
		await new Promise( resolve => setTimeout( resolve, 75 ) );
		g.frame( 0 );
		const canvas = panel.querySelector( 'canvas' );
		const pixels = canvas.getContext( '2d' ).getImageData( 0, 0, canvas.width, canvas.height ).data;
		let x = 0, y = 0, count = 0;
		for ( let i = 0; i < pixels.length; i += 4 ) {

			if ( pixels[ i ] !== 101 || pixels[ i + 1 ] !== 255 || pixels[ i + 2 ] !== 235 || pixels[ i + 3 ] !== 255 ) continue;
			x += ( i / 4 ) % canvas.width;
			y += Math.floor( i / 4 / canvas.width );
			count ++;

		}

		if ( count < 10 ) throw Error( 'Missing ship on ' + scope );
		return { mode: panel.dataset.chart, range: panel.querySelector( 'output' ).textContent, x: x / count, y: y / count };

	}, scope, radius );
	for ( const [ mode, start, end ] of [ [ 'stars', 36, 38 ], [ 'galaxies', 300, 600 ], [ 'web', 600, 50000 ] ] ) {

		const a = await chartAt( mode, start ), b = await chartAt( mode, end );
		assert.equal( b.mode, mode );
		assert.notEqual( a.range, b.range, mode + ' should report live ship range' );
		const shift = Math.hypot( a.x - b.x, a.y - b.y );
		// The chart is a small dial now, so the web ship moves under a pixel
		// (about 0.8 px here) while the star and galaxy ships do not move at all.
		assert( mode === 'web' ? shift > 0.25 : shift < 0.25, mode + ' ship projection' );

	}

	assert.equal( ( await chartAt( 'auto', 42 ) ).mode, 'stars' );
	assert.equal( ( await chartAt( 'auto', 300 ) ).mode, 'galaxies' );

	// An off-axis pick must rotate the ship at rest, then travel along
	// that bearing even when the renderer rebases into the local system.
	await page.setViewport( { width: 1100, height: 690 } );
	await page.goto( url + '?time=0&benchmark&here' );
	await page.waitForFunction( () => !! window.galaxy );
	await page.evaluate( () => {

		const g = window.galaxy;
		for ( let i = 0; i < 10; i ++ ) g.frame( i < 2 ? 0 : 0.1 );
		document.getElementById( 'pilot-space' ).click();
		for ( let i = 0; i < 3; i ++ ) g.frame( 0.04 );

	} );
	await page.mouse.click( 739, 264 );
	await page.waitForFunction( () => !! window.galaxy.system, { timeout: 5000 } );
	const path = await page.evaluate( async () => {

		const g = window.galaxy;
		const camera = g.camera;
		const origin = camera.position.clone();
		const start = camera.quaternion.clone();
		const forward = origin.clone(), vector = origin.clone();
		let last = Infinity, turning = 0, moving = 0;
		for ( let i = 0; i < 84; i ++ ) {

			g.frame( 0.1 );
			if ( i % 4 === 0 ) await g.renderer.backend.device.queue.onSubmittedWorkDone();
			const target = vector.subVectors( g.system.center.value, camera.position );
			const range = target.length();
			if ( range > last * ( 1 + 1e-8 ) ) throw Error( 'Reversed during star approach' );
			if ( ! camera.position.equals( origin ) ) {

				moving ++;
				if ( camera.getWorldDirection( forward ).dot( target.normalize() ) < 0.999999 ) throw Error( 'Off heading in transit' );

			} else if ( camera.quaternion.angleTo( start ) > 0.001 ) turning ++;
			last = range;

		}

		return { turning, moving, local: g.system.anchored, range: last / g.system.au };

	} );
	assert( path.turning >= 2 && path.moving > 10 && path.local && path.range > 0 );
	await page.keyboard.press( 'v' );
	await page.keyboard.press( 'n' );
	await page.evaluate( () => window.galaxy.frame( 0.1 ) );
	await page.waitForSelector( '#flight-projection .plot', { visible: true, timeout: 3000 } );
	await page.keyboard.press( 'n' );
	await page.mouse.click( 550, 345 );
	const stellarRange = await page.evaluate( () => {

		const g = window.galaxy;
		for ( let i = 0; i < 80; i ++ ) g.frame( 0.1 );
		return g.camera.position.length() / g.system.au;

	} );
	assert( stellarRange < path.range / 10, 'The central star should be approachable from the cockpit' );
	await page.setViewport( { width: 1080, height: 680 } );
	// Leave the clock running. Pausing time masks galaxy drift in low orbit.
	await page.goto( url + '?benchmark&here&system&planet=2&loworbit' );
	await page.waitForFunction( () => !! window.galaxy );
	const low = await page.evaluate( async () => {

		const g = window.galaxy;
		const earth = g.system.bodies[ 2 ];
		const origin = g.system.origin.clone();
		const altitude = () => 6371 * ( g.orbitalCamera.position.distanceTo( earth.mesh.position ) / earth.size - 1 );
		const initial = altitude();
		// The orbital distance alone misses precision loss in the shader. Track
		// the steepest sky-to-limb gradient in a strip above the chase camera.
		const strip = document.createElement( 'canvas' );
		const w = strip.width = 240, h = strip.height = 80;
		const ctx = strip.getContext( '2d', { willReadFrequently: true } );
		const canvas = g.renderer.domElement;
		const horizon = [];
		for ( let i = 0; i < 20; i ++ ) {

			g.frame( 0.05 );
			ctx.drawImage( canvas, ( canvas.width - w ) / 2, Math.floor( canvas.height * 0.45 ) - h / 2, w, h, 0, 0, w, h );
			const pixels = ctx.getImageData( 0, 0, w, h ).data;
			const rows = new Float32Array( h );
			for ( let j = 0; j < w * h; j ++ ) rows[ Math.floor( j / w ) ] += pixels[ j * 4 + 1 ] / w;
			let best = 0, edge = 0;
			for ( let j = 6; j < h - 6; j ++ ) {

				const gradient = rows[ j + 4 ] - rows[ j - 4 ];
				if ( gradient > best ) {

					best = gradient;
					edge = j;

				}

			}

			if ( best > 10 ) horizon.push( edge );
			if ( i % 4 === 3 ) await g.renderer.backend.device.queue.onSubmittedWorkDone();

		}

		return { initial, final: altitude(), drift: origin.distanceTo( g.system.origin ), horizon };

	} );
	assert( Math.abs( low.initial - 450 ) < 0.01 && Math.abs( low.final - 450 ) < 0.01, 'Open directly in a stable 450 km orbit' );
	assert( low.drift < 1e-9, 'The galaxy time-lapse must stop in the local system' );
	assert( low.horizon.length >= 16 && Math.max( ...low.horizon ) - Math.min( ...low.horizon ) <= 1, 'Unsteady Earth limb in pixels ' + low.horizon );
	await page.keyboard.down( 'w' );
	const entry = await page.evaluate( async () => {

		const g = window.galaxy;
		const camera = g.orbitalCamera;
		const bearing = camera.quaternion.clone();
		const fov = camera.fov;
		let swing = 0;
		for ( let i = 0; i < 36; i ++ ) {

			g.frame( 1 / 60 );
			swing = Math.max( swing, camera.quaternion.angleTo( bearing ) );
			if ( i % 4 === 3 ) await g.renderer.backend.device.queue.onSubmittedWorkDone();

		}

		return { swing, zoom: camera.fov - fov, mode: document.querySelector( '#flight-hud' ).dataset.mode };

	} );
	await page.keyboard.up( 'w' );
	assert.equal( entry.mode, 'flight' );
	assert( entry.swing < 0.01 && entry.zoom === 0, 'Forward thrust must preserve the pilot’s bearing and lens on entry' );

	// Chart controls should stay usable even when the pilot starts in orbit.
	await page.goto( url + '?benchmark&here&system&planet=2&loworbit' );
	await page.waitForFunction( () => !! window.galaxy );
	await page.waitForSelector( '#flight-projection.compact[data-chart="world"]', { visible: true, timeout: 4000 } );
	const scope = async name => {

		await page.click( '#flight-projection button[data-scope="' + name + '"]' );
		await page.evaluate( () => window.galaxy.frame( 0.05 ) );
		await page.waitForSelector( '#flight-projection[data-chart="' + name + '"]', { timeout: 3000 } );

	};

	await scope( 'local' );
	await scope( 'world' );
	await scope( 'system' );
	await page.keyboard.press( 'v' );
	await page.keyboard.press( 'i' );
	assert.equal( await page.$eval( '#flight-vision', el => el.getAttribute( 'aria-pressed' ) ), 'true' );
	await page.click( '#flight-vision' );
	assert.equal( await page.$eval( '#gs-infrared', el => el.checked ), false );
	await scope( 'stars' );
	await page.keyboard.press( 'n' );
	await page.waitForSelector( '#flight-projection .plot', { visible: true } );
	const chosenStar = await page.$eval( '#flight-projection .target b', el => el.textContent );
	assert( chosenStar && chosenStar !== 'Sol' && chosenStar !== 'Earth' );
	await page.click( '#flight-projection .plot' );
	const reachedStar = await page.evaluate( async () => {

		const g = window.galaxy;
		for ( let i = 0; i < 84; i ++ ) {

			g.frame( 0.25 );
			if ( i % 4 === 3 ) await g.renderer.backend.device.queue.onSubmittedWorkDone();

		}

		return g.system?.star.name;

	} );
	assert.equal( reachedStar, chosenStar );
	await page.waitForSelector( '#flight-projection.compact', { visible: true } );

	// A clear night on Earth. Turning beneath the clouds must drive the
	// orbital sky too, including the first frame below the old 60 km cutoff.
	await page.goto( url + '?benchmark&here&system&planet=2&lat=12&lon=175' );
	await page.waitForFunction( () => !! window.galaxy );
	const sky = await page.evaluate( async () => {

		const g = window.galaxy;
		async function step( n, dt ) {

			for ( let i = 0; i < n; i ++ ) {

				g.frame( dt );
				if ( i % 4 === 3 ) await g.renderer.backend.device.queue.onSubmittedWorkDone();

			}

		}

		await step( 88, 0.25 );
		const eye = g.orbitalCamera;
		// Hold the planet still to compare the sky before and after the climb.
		const day = document.getElementById( 'flight-day' );
		while ( ! day.textContent.includes( 'Paused' ) ) day.click();
		document.getElementById( 'flight-camera' ).click();
		await step( 15, 0.1 );
		const start = eye.quaternion.clone();
		const key = ( type, code ) => document.body.dispatchEvent( new KeyboardEvent( type, { code, bubbles: true, cancelable: true } ) );
		key( 'keydown', 'ArrowUp' );
		await step( 17, 0.05 );
		key( 'keyup', 'ArrowUp' );
		await step( 4, 0.04 );
		const up = eye.quaternion.clone();
		const fov = eye.fov;
		const earth = g.system.bodies[ 2 ];
		const height = () => 6371 * ( eye.position.distanceTo( earth.mesh.position ) / earth.size - 1 );
		const ground = height();
		const chart = document.getElementById( 'flight-projection' ).dataset.chart;
		key( 'keydown', 'Space' );
		await step( 64, 0.1 );
		key( 'keyup', 'Space' );
		await step( 12, 0.1 );
		return { ground, chart, high: height(), pitch: start.angleTo( up ), drift: up.angleTo( eye.quaternion ), zoom: eye.fov - fov };

	} );
	assert.equal( sky.chart, 'local', 'Auto should follow the ground track at low altitude' );
	assert( sky.ground < 10 && sky.high > 165, 'Climb from the surface to above the atmosphere' );
	assert( sky.pitch > 0.1 && sky.drift < 0.001 && sky.zoom === 0, 'The same orbital sky must follow the pilot below and above the atmosphere' );

	await page.goto( url + '?benchmark&intro' );
	await page.waitForFunction( () => !! window.galaxy, { timeout: 30000 } );
	const steps = await page.evaluate( async () => {

		const g = window.galaxy;
		g.frame( 9 );
		const zoom = [];
		for ( let i = 0; i < 64; i ++ ) {

			const before = g.controls.getDistance();
			g.frame( 0.25 );
			zoom.push( Math.log( before / g.controls.getDistance() ) );
			if ( i % 4 === 3 ) await g.renderer.backend.device.queue.onSubmittedWorkDone();

		}

		g.frame( 2 );
		await g.renderer.backend.device.queue.onSubmittedWorkDone();
		return zoom;

	} );
	assert( Math.min( ...steps ) > 0.1 && Math.max( ...steps ) - Math.min( ...steps ) < 1e-6, 'Uneven zoom on the way to Sol' );
	assert.equal( await page.$eval( '#system-name', el => el.textContent ), 'Sol' );
	console.log( 'Zoom per quarter second', Math.exp( Math.min( ...steps ) ), Math.exp( Math.max( ...steps ) ) );
	await page.goto( url + '?benchmark&system&here&planet=2' );
	await page.waitForFunction( () => !! window.galaxy, { timeout: 30000 } );
	let canvas = await page.evaluateHandle( () => {

		const { renderer } = window.galaxy;
		renderer.backend.device.addEventListener( 'uncapturederror', event => console.error( event.error.message ) );
		return renderer.domElement;

	} );

	async function advance( t, maxStep = 0.35 ) {

		const result = await page.evaluate( async ( canvas, seconds, step ) => {

			const g = window.galaxy;
			const count = Math.ceil( seconds / step );
			const queue = g.renderer.backend.device.queue;
			for ( let i = 0; i < count; ++ i ) {

				g.frame( seconds / count );
				if ( i % 4 === 3 ) await queue.onSubmittedWorkDone();

			}

			await queue.onSubmittedWorkDone();
			const hud = document.querySelector( '#flight-hud' );
			if ( g.renderer.domElement !== canvas || ! canvas.isConnected ) throw Error( 'Lost original canvas' );
			return { ...hud.dataset, active: ! hud.hidden, planet: document.querySelector( '#system-name' ).textContent, cockpit: hud.classList.contains( 'cockpit' ) };

		}, canvas, t, maxStep );
		assert.deepEqual( errors, [] );
		return result;

	}

	assert.equal( ( await advance( 5 ) ).planet, 'Earth' );
	assert.equal( await page.$eval( '#system-planet-2', b => b.dataset.moons ), '1' );
	await page.click( '#land-planet' );
	const arrival = await advance( 0.5, 0.1 );
	assert.equal( arrival.mode, 'flight', 'Planet descent must start directly in free flight' );
	assert( Number( arrival.altitude ) > 10000 );
	// Dive manually through orbit into the atmosphere and verify reentry heating
	// and atmospheric drag slowdown, then test reverse thrusters.
	await page.keyboard.down( 'w' );
	await page.keyboard.down( 'Shift' );
	let peakHeat = 0, upperSpeed = 0, lowerSpeed = 0;
	for ( let step = 0; step < 36; step ++ ) {

		const snap = await advance( 0.25, 0.05 );
		const alt = Number( snap.altitude ), spd = Number( snap.speed );
		peakHeat = Math.max( peakHeat, Number( snap.heat ) );
		if ( alt > 50000 && alt < 110000 && upperSpeed === 0 ) upperSpeed = spd;
		if ( alt > 4000 && alt < 18000 && lowerSpeed === 0 ) lowerSpeed = spd;
		if ( alt < 1800 ) break;

	}

	await page.keyboard.up( 'Shift' );
	await page.keyboard.up( 'w' );
	assert( peakHeat > 0.25, 'Reentry heating should ignite during atmospheric descent: ' + peakHeat );
	assert( upperSpeed > lowerSpeed * 2 && lowerSpeed > 0, 'Atmospheric drag should slow descent (' + upperSpeed + ' -> ' + lowerSpeed + ')' );
	// Engage reverse thrusters and confirm retro thrust fires and slows/reverses motion.
	await page.keyboard.down( 's' );
	const retro = await advance( 0.6, 0.05 );
	await page.keyboard.up( 's' );
	assert( Number( retro.reverse ) > 0.3, 'Reverse thrusters should fire when holding S: ' + retro.reverse );
	await page.click( '#touchdown' );
	assert.equal( ( await advance( 14 ) ).mode, 'landed' );
	// The ground turns under the real sun. A minute on foot is an hour of the
	// planet's day, and the light points at the star drawn in the sky.
	const turning = await page.evaluate( () => {

		const g = window.galaxy, { system } = g, body = system.bodies[ system.selected ];
		const days = system.days, sun = g.site.sun.clone();
		for ( let i = 0; i < 20; i ++ ) g.frame( 0.25 );
		const star = system.lightOrigin.clone().sub( body.mesh.position ).normalize().applyQuaternion( body.mesh.quaternion.clone().invert() );
		return { hours: ( system.days - days ) * 24, turned: sun.angleTo( g.site.sun ), error: star.angleTo( body.localLight.value ), rivers: g.site.terrain.rivers?.count };

	} );
	assert( Math.abs( turning.hours - 5 / 60 ) < 1e-6 && turning.turned > 0.01, 'The sun stood still on the ground' );
	assert( turning.error < 1e-6, 'Sunlight does not come from the sun' );
	assert( turning.rivers > 100, 'No rivers around the landing site' );
	await page.click( '#disembark' );
	const before = await advance( 1 );
	assert.equal( before.mode, 'walk' );
	assert.equal( await page.$eval( '#walk-jump', b => b.hidden ), false, 'Jump button should be visible in walk mode' );
	await page.click( '#walk-jump' );
	const jumped = await advance( 0.2, 0.05 );
	assert( Number( jumped.altitude ) > 0.2, 'Jump button should launch the walker off the ground' );
	await advance( 1.2, 0.1 );
	await page.keyboard.down( 'w' );
	const after = await advance( 1, 0.08 );
	await page.keyboard.up( 'w' );
	assert( Number( before.z ) - Number( after.z ) > 1 );
	await page.click( '#board' );
	await advance( 1.5 );
	await page.click( '#submerge' );
	const dive = await advance( 11, 0.1 );
	assert.equal( dive.mode, 'flight' );
	assert( Number( dive.depth ) > 100 );
	assert.equal( Number( dive.engineAngle ), 90 );
	await page.keyboard.down( 'w' );
	const swim = await advance( 2, 0.06 );
	assert( dive.z - swim.z > 175 );
	assert( Math.abs( dive.depth - swim.depth ) < 12 );
	assert.equal( Number( swim.engineAngle ), 0 );
	await page.keyboard.down( 'Shift' );
	const boost = await advance( 1.3, 0.065 );
	assert( swim.z - boost.z > 287 );
	await page.keyboard.up( 'Shift' );
	await page.keyboard.down( 'f' );
	const brake = await advance( 0.4, 0.05 );
	assert( boost.z - brake.z < 16 );
	await page.keyboard.up( 'f' );
	await page.keyboard.up( 'w' );
	await page.keyboard.press( 't' );
	assert.equal( Number( ( await advance( 1.6, 0.1 ) ).engineAngle ), 90 );
	await page.click( '#nozzles' );
	assert.equal( Number( ( await advance( 1.6, 0.1 ) ).engineAngle ), 0 );
	await page.click( '#nozzles' );
	await page.click( '#flight-camera' );
	assert( ( await advance( 1 ) ).cockpit );
	await page.keyboard.press( 'b' );
	assert.equal( Number( ( await advance( 5, 0.1 ) ).depth ), 0 );
	await page.keyboard.down( 'x' );
	await advance( 3, 0.08 );
	await page.keyboard.up( 'x' );
	assert( Number( ( await advance( 0.3 ) ).depth ) > 30 );
	await page.click( '#touchdown' );
	const pad = await advance( 11 );
	assert.equal( pad.mode, 'landed' );

	// One held key from the pad, through both render scales, and back.
	// The HUD and original canvas stay attached across each handoff.
	await page.keyboard.down( 'Space' );
	const air = await advance( 6, 0.1 );
	assert.equal( air.mode, 'flight' );
	assert.equal( air.pitch, pad.pitch, 'Manual climb turned the ship away from the pilot heading' );
	const climb = await advance( 6.6, 0.1 );
	assert.equal( climb.mode, 'space' );
	assert.equal( climb.active, true );
	assert( Math.abs( Number( climb.radialFacing ) - Math.sin( Number( pad.pitch ) ) ) < 0.001 );
	const attitude = () => page.evaluate( () => window.galaxy.camera.quaternion.toArray() );
	const heading = await attitude();
	await advance( 1, 0.1 );
	const climbing = await attitude();
	assert( heading.every( ( n, i ) => Math.abs( n - climbing[ i ] ) < 1e-8 ), 'Manual lift steered the ship in space' );
	assert.equal( await page.evaluate( () => window.galaxy.controls.enabled ), false );
	const range = () => page.evaluate( () => window.galaxy.controls.getDistance() );
	const orbit = await range();
	await advance( 44, 0.1 );
	await page.keyboard.up( 'Space' );
	assert( await range() > orbit * 1e8 );
	assert( await page.evaluate( () => document.body.classList.contains( 'universe' ) ) );
	await page.keyboard.press( 'c' );
	const far = await range();
	await page.keyboard.down( 'ArrowRight' );
	await advance( 0.65, 0.08 );
	await page.keyboard.up( 'ArrowRight' );
	assert( Math.abs( await range() - far ) < far * 1e-8 );
	await page.keyboard.press( 'c' );
	await page.keyboard.down( 'x' );
	await advance( 61, 0.1 );
	await page.keyboard.up( 'x' );
	const landed = await advance( 6 );
	assert.equal( landed.mode, 'landed' );
	assert.equal( landed.planet, 'Earth' );
	await page.click( '#takeoff' );
	const hover = await advance( 2.1, 0.075 );
	assert.equal( hover.mode, 'flight' );
	assert( Number( hover.altitude ) > 3 );
	await page.click( '#flight-camera' );
	await page.click( '#flight-more' );
	await page.click( '#flight-weather' );
	assert( ( await advance( 1 ) ).cockpit );
	await page.select( '#flight-route', '3' );
	assert.equal( ( await advance( 1 ) ).mode, 'ascent' );
	const destination = await advance( 31 );
	assert.equal( destination.planet, 'Mars' );
	assert.equal( destination.mode, 'flight' );
	assert.equal( await page.$eval( '#submerge', button => button.hidden ), true );
	// The local return keeps the pilot seated. Only the separate exit
	// action in space hands the scene back to the explorer camera.
	assert.equal( destination.cockpit, true );
	assert.equal( await page.$eval( '#flight-low-orbit', button => button.hidden ), true );
	await page.click( '#flight-more' );
	await page.click( '#orbit' );
	assert.equal( ( await advance( 1 ) ).mode, 'ascent' );
	const returned = await advance( 13, 0.1 );
	assert.equal( returned.active, true );
	assert.equal( returned.mode, 'space' );
	assert.equal( returned.planet, 'Mars' );
	assert.equal( returned.cockpit, true );
	assert.equal( await page.$eval( '#flight-status', el => el.textContent ), 'Circular orbit' );
	assert.equal( await page.$eval( '#orbit', el => el.textContent ), 'Exit flight' );
	assert.equal( await page.evaluate( () => window.galaxy.controls.enabled ), false );
	assert( Math.abs( returned.altitude - 0.532 * 450000 ) < 100 );
	await page.click( '#orbit' );
	assert.equal( ( await advance( 0.25 ) ).active, false );
	assert.equal( await page.evaluate( () => window.galaxy.controls.enabled ), true );
	await page.click( '#system-planet-4' );
	await advance( 5 );
	assert.equal( await page.$eval( '#land-planet', button => button.hidden ), true );
	await page.click( '#pilot-space' );
	assert.equal( ( await advance( 0.5 ) ).mode, 'space' );
	const beforeCruise = await range();
	await page.click( '#cruise' );
	const cruising = await advance( 1.5, 0.1 );
	assert( Number( cruising.radialFacing ) > 0.99, 'Cruise autopilot should face outward' );
	await page.click( '#cruise' );
	assert( await range() > beforeCruise * 2 );
	await page.keyboard.press( 'Escape' );
	assert.equal( ( await advance( 0.25 ) ).active, false );
	assert( await page.evaluate( () => window.galaxy.controls.enabled ) );
	// Head straight at Earth without selecting it. Adaptive speed slows near the surface.
	// Only set the start pose. The pilot and normal frame loop own the rest.
	await page.goto( url + '?here&system&time=0&benchmark' );
	await page.waitForFunction( () => !! window.galaxy );
	const newCanvas = await page.evaluateHandle( () => window.galaxy.renderer.domElement );
	await page.evaluate( () => {

		// Let the camera rebase into the star frame first.
		window.galaxy.frame( 0 );
		const { planets, camera } = window.galaxy;
		const earth = planets[ 2 ];
		camera.position.copy( earth.worldCenter );
		camera.position.y += 3.22 * earth.worldSize;
		camera.lookAt( earth.worldCenter );

	} );
	await page.click( '#pilot-space' );
	await page.keyboard.down( 'w' );
	await page.keyboard.down( 'Shift' );
	const contact = await page.evaluate( canvas => {

		const g = window.galaxy;
		for ( let i = 0; i < 5; i ++ ) g.frame( 0.1 );
		if ( g.renderer.domElement !== canvas ) throw Error( 'Lost original canvas' );

		return { ...document.querySelector( '#flight-hud' ).dataset };

	}, newCanvas );
	await page.keyboard.up( 'Shift' );
	await page.keyboard.up( 'w' );
	assert.equal( contact.terrain, 'geographic' );
	assert.equal( contact.mode, 'flight' );
	assert.equal( await page.$eval( '#flight-world', e => e.textContent ), 'Earth' );

	// A return from a walk boards automatically. Wheel zoom and the O
	// shortcut from the pad use the same flight path and retain chase view.
	await page.emulateMediaFeatures( [ { name: 'prefers-reduced-motion', value: 'reduce' } ] );
	for ( const control of [ 'walk', 'wheel', 'o' ] ) {

		await page.goto( url + '?benchmark&system&here&land=2' );
		await page.waitForFunction( () => !! window.galaxy );
		canvas = await page.evaluateHandle( () => window.galaxy.renderer.domElement );
		assert.equal( ( await advance( 1 ) ).mode, 'landed' );
		if ( control === 'walk' ) {

			await page.click( '#disembark' );
			assert.equal( ( await advance( 0.5 ) ).mode, 'walk' );
			await page.click( '#flight-more' );
			await page.click( '#orbit' );

		}

		if ( control === 'o' ) await page.keyboard.press( 'o' );
		if ( control === 'wheel' ) {

			await page.mouse.move( 540, 340 );
			await page.mouse.wheel( { deltaY: 120 } );
			await page.waitForSelector( '#flight-hud[data-mode="ascent"]', { timeout: 2000 } );

		}

		const result = await advance( 0.25 );
		assert.equal( result.mode, 'space', control );
		assert.equal( result.cockpit, false );
		assert.equal( await page.$eval( '#flight-status', el => el.textContent ), 'Circular orbit' );
		assert( Math.abs( result.altitude - 450000 ) < 10 );
		await page.keyboard.press( 'Escape' );
		assert.equal( ( await advance( 0.25 ) ).active, false );

	}

	// Exercise both atmospheric star rays and the single-star path above.
	await page.goto( url + '?benchmark&system&visit=0,0,200,0,0,0,0,90,0,0,0,0,0,0&land=0' );
	await page.waitForFunction( () => !! window.galaxy );
	const pair = await page.evaluate( async () => {

		const g = window.galaxy;
		g.renderer.backend.device.addEventListener( 'uncapturederror', event => console.error( event.error.message ) );
		for ( let i = 0; i < 8; i ++ ) g.frame( 0.25 );
		await g.renderer.backend.device.queue.onSubmittedWorkDone();
		const [ a, b ] = g.planets[ 0 ].suns;
		return a.mesh === g.system.sunMesh && b.mesh === g.system.binary.mesh &&
			a.tint.getHex() !== b.tint.getHex() && document.getElementById( 'flight-hud' ).dataset.mode === 'landed';

	} );
	assert( pair, 'The atmosphere should follow both orbital stars on Corora b' );

	// Belion c is a generated ocean world, independent of the Sol preset.
	await page.emulateMediaFeatures( [ { name: 'prefers-reduced-motion', value: 'no-preference' } ] );
	await page.goto( url + '?benchmark&system&visit=0,0,200,0,0,0,0,17,0,0,0,0,0,0&land=1' );
	await page.waitForFunction( () => !! window.galaxy );
	canvas = await page.evaluateHandle( () => {

		const { planets, renderer } = window.galaxy;
		if ( planets[ 1 ].planet.surface !== 'ocean' ) throw Error( 'Expected an ocean world' );
		renderer.backend.device.addEventListener( 'uncapturederror', event => console.error( event.error.message ) );
		return renderer.domElement;

	} );
	assert.equal( ( await advance( 26, 0.3 ) ).mode, 'landed' );
	await page.click( '#flight-more' );
	await page.click( '#flight-weather' );
	await advance( 8, 0.1 );
	assert.match( await page.$eval( '#flight-weather', button => button.textContent ), /Storm/ );
	await page.click( '#submerge' );
	assert( Number( ( await advance( 11.2, 0.1 ) ).depth ) > 100 );

	assert.deepEqual( errors, [] );
	console.log( 'Passed surface, diving, cockpit, Earth to cosmic web and back, Mars transfer, unselected entry and a storm dive on Belion c.' );

} finally {

	if ( browser ) await browser.close();
	await server.close();

}
