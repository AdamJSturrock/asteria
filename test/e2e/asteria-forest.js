// Pictures, timings and the search check of the distant forest, in Chrome.
// A GPU job: build first (npm run build), then for example
//   node test/e2e/asteria-forest.js --out shots --check --shots earth,dry,pad --modes field,tint
//
//   --shots <worlds>   pictures at each world's views, one set per mode
//   --modes <list>     field (the forest), tint (?forest=tint, the ground alone)
//   --check            block search against every-cell search at each view
//   --probe            print dryness and woodland around each world's site
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { preview } from 'vite';

const args = process.argv.slice( 2 );
const opt = ( name, fallback ) => {

	const i = args.indexOf( name );
	return i >= 0 && args[ i + 1 ] && ! args[ i + 1 ].startsWith( '--' ) ? args[ i + 1 ] : fallback;

};

const out = path.resolve( opt( '--out', 'forest-shots' ) );
fs.mkdirSync( out, { recursive: true } );

// Each world: its address, then its views as [ name, metres above ground, pitch, turn from the sun, x, z ].
const WORLDS = {
	earth: { query: '&here&time=0&planet=2&lat=48.05&lon=8.15', find: 'woods', views: [
		[ '300m', 300, - 0.2, 2.2 ], [ '1km', 1000, - 0.32, 2.2 ], [ '5km', 5000, - 0.45, 2.2 ],
		[ '30km', 30000, - 0.6, 2.2 ], [ 'horizon', 120, - 0.015, 2.2 ],
		// Either side of the height where the near woods hand over.
		[ 'climb-600m', 600, - 0.5, 2.2 ], [ 'climb-700m', 700, - 0.5, 2.2 ]
	] },
	dry: { query: '&here&time=0&planet=2&lat=13.51&lon=2.11', find: 'dry', views: [ [ '1km', 1000, - 0.32, 2.2 ], [ '5km', 5000, - 0.45, 2.2 ] ] },
	pad: { query: '&here&time=0&land=2', centre: true, views: [ [ '1km', 1000, - 0.9, 2.2 ], [ '3km', 3000, - 1.2, 2.2 ] ] }
};

const worlds = opt( '--shots', '' ).split( ',' ).filter( Boolean );
const modes = opt( '--modes', 'field' ).split( ',' ).filter( Boolean );
const check = args.includes( '--check' ), probe = args.includes( '--probe' );
const server = await preview( { preview: { host: '127.0.0.1', port: 0 } } );
const browser = await puppeteer.launch( {
	channel: process.env.CHROME_BIN ? undefined : 'chrome', executablePath: process.env.CHROME_BIN, headless: true,
	timeout: 120000, protocolTimeout: 900000, args: [ '--enable-unsafe-webgpu' ], defaultViewport: { width: 1280, height: 800 }
} );
const results = [];
let failed = false;

try {

	for ( const name of worlds ) for ( const mode of modes ) {

		const world = WORLDS[ name ];
		const page = await browser.newPage();
		const errors = [];
		page.on( 'pageerror', ( e ) => errors.push( 'PAGE ' + e.message ) );
		page.on( 'console', ( m ) => {

			if ( m.type() === 'error' ) errors.push( m.text().slice( 0, 900 ) );
			if ( m.type() === 'warn' && /forest|WGSL|shader/i.test( m.text() ) ) errors.push( 'WARN ' + m.text().slice( 0, 900 ) );

		} );
		await page.emulateMediaFeatures( [ { name: 'prefers-reduced-motion', value: 'no-preference' } ] );
		const url = server.resolvedUrls.local[ 0 ] + '?benchmark&system' + world.query + ( mode === 'tint' ? '&forest=tint' : '' );
		await page.goto( url );
		await page.waitForFunction( () => !! window.galaxy, { timeout: 180000 } );
		await page.evaluate( () => {

			const g = window.galaxy, queue = g.renderer.backend.device.queue;
			g.renderer.backend.device.addEventListener( 'uncapturederror', ( e ) => console.error( e.error.message ) );
			window.go = async ( n, dt ) => {

				for ( let i = 0; i < n; i ++ ) {

					g.renderer._nodes.nodeFrame.update();
					g.frame( dt );
					if ( i % 3 === 2 ) await queue.onSubmittedWorkDone();

				}

				await queue.onSubmittedWorkDone();

			};

		} );
		await page.evaluate( () => window.go( 90, 0.1 ) );
		await new Promise( ( r ) => setTimeout( r, 1500 ) );
		const state = () => page.evaluate( () => document.querySelector( '#flight-hud' )?.dataset.mode );
		for ( let i = 0; i < 80 && ! [ 'flight', 'landed' ].includes( await state() ); i ++ ) await page.evaluate( () => window.go( 6, 0.1 ) );
		if ( await state() === 'landed' ) {

			await page.keyboard.down( 'Space' );
			for ( let i = 0; i < 20 && await state() !== 'flight'; i ++ ) await page.evaluate( () => window.go( 4, 0.1 ) );
			await page.keyboard.up( 'Space' );

		}

		// Clear skies, so the views show the ground.
		for ( let i = 0; i < 3; i ++ ) {

			const label = await page.evaluate( () => document.getElementById( 'flight-weather' )?.textContent ?? '' );
			if ( /Clear/.test( label ) ) break;
			await page.evaluate( () => document.getElementById( 'flight-weather' )?.click() );
			await page.evaluate( () => window.go( 2, 0.05 ) );

		}

		// Rivers and the planet's trees arrive over the first seconds of flight.
		const ready = await page.evaluate( async () => {

			const s = window.galaxy.site;
			if ( ! s ) return { site: false };
			for ( let f = 0; f < 2400 && s.terrain && ! s.terrain.rivers; f ++ ) {

				s.position.set( 0, s.terrain.heightAt( 0, 0 ) + 300, 0 );
				s.velocity.set( 0, 0, 0 );
				await window.go( 1, 1 / 60 );

			}

			for ( let f = 0; f < 600 && s.forest && s.forest.species < s.forest.kinds; f ++ ) await window.go( 1, 1 / 60 );
			return { site: true, rivers: s.terrain?.rivers?.count ?? null, species: s.forest?.species ?? null, kinds: s.forest?.kinds ?? null, mode: s.forest?.mode ?? 'tint' };

		} );
		console.log( name, mode, 'ready', JSON.stringify( ready ) );

		if ( probe ) {

			const map = await page.evaluate( () => {

				const t = window.galaxy.site.terrain, rows = [];
				for ( let j = - 3; j <= 3; j ++ ) {

					let row = '';
					for ( let i = - 3; i <= 3; i ++ ) {

						const x = i * 4000, z = j * 4000, biome = t.biomeAt( x, z );
						row += ( biome[ 0 ] + Math.round( 9 * t.drynessAt( x, z ) ) ).padEnd( 4 );

					}

					rows.push( row );

				}

				return rows;

			} );
			console.log( name, 'biome and dryness (0-9) every 4 km:\n' + map.join( '\n' ) );

		}

		// Look over the most wooded ground nearby, or in a dry belt the driest
		// ground that still keeps woods along its rivers.
		const spot = ! world.find ? { x: 0, z: 0 } : await page.evaluate( ( find ) => {

			const t = window.galaxy.site.terrain;
			let best = { x: 0, z: 0, score: - 1 };
			for ( let j = - 8; j <= 8; j ++ ) for ( let i = - 8; i <= 8; i ++ ) {

				const x = i * 2500, z = j * 2500, dry = t.drynessAt( x, z );
				if ( find === 'dry' && dry < 0.3 ) continue;
				let woods = 0;
				for ( let k = 0; k < 25; k ++ ) if ( t.biomeAt( x + ( k % 5 - 2 ) * 300, z + ( Math.floor( k / 5 ) - 2 ) * 300 ) === 'Forest' ) woods ++;
				const score = woods + ( find === 'dry' ? 10 * dry : 0 );
				if ( woods > 2 && score > best.score ) best = { x, z, score, woods, dry: +dry.toFixed( 2 ) };

			}

			return best;

		}, world.find );
		console.log( name, mode, 'spot', JSON.stringify( spot ) );

		for ( const [ view, height, pitch, turn, dx = 0, dz = 0 ] of world.views ) {

			const [ x, z ] = [ spot.x + dx, spot.z + dz ];
			const info = await page.evaluate( async ( height, pitch, turn, x, z, centre ) => {

				const g = window.galaxy, s = g.site, queue = g.renderer.backend.device.queue;
				const ground = ( x, z ) => Math.max( s.terrain.heightAt( x, z ), s.sea( x, z ) );
				let [ px, pz ] = [ x, z ];
				const put = () => {

					s.position.set( px, ground( px, pz ) + height, pz );
					s.velocity.set( 0, 0, 0 );
					s.aim( Math.atan2( s.sun.x, - s.sun.z ) + turn, pitch );

				};

				put();
				await window.go( 30, 0.03 );
				// Bring the asked-for spot into the picture, above the ship.
				for ( let k = 0; centre && k < 3; k ++ ) {

					const m = g.expedition.frame.camera.matrixWorld.elements, a = 0.22;
					const d = [ 0, 1, 2 ].map( ( i ) => - m[ 8 + i ] * Math.cos( a ) + m[ 4 + i ] * Math.sin( a ) );
					const t = ( m[ 13 ] - ground( m[ 12 ], m[ 14 ] ) ) / Math.max( 0.05, - d[ 1 ] );
					px += x - ( m[ 12 ] + d[ 0 ] * t );
					pz += z - ( m[ 14 ] + d[ 2 ] * t );
					put();
					await window.go( 10, 0.03 );

				}

				put();
				await window.go( 8, 0.001 );
				const times = [];
				for ( let i = 0; i < 24; i ++ ) {

					put();
					const t = performance.now();
					g.renderer._nodes.nodeFrame.update();
					g.frame( 0.001 );
					await queue.onSubmittedWorkDone();
					times.push( performance.now() - t );

				}

				// The search's own GPU time, sampled every frame for a while.
				if ( s.forest ) {

					s.forest.field.timeEvery = 1;
					s.forest.clearTimes();
					for ( let i = 0; i < 30; i ++ ) {

						put();
						await window.go( 1, 0.001 );

					}

					// The GPU reports its times a few frames late.
					for ( let i = 0; i < 60 && ! ( s.forest.searchMs > 0 ); i ++ ) await window.go( 1, 0.001 );
					s.forest.field.timeEvery = 8;

				}
				times.sort( ( a, b ) => a - b );
				const counts = s.forest ? await s.forest.counts( g.renderer ) : null;
				const parity = window.__check && s.forest ? await s.forest.check( g.renderer ) : null;
				put();
				g.renderer._nodes.nodeFrame.update();
				g.frame( 0.001 );
				await queue.onSubmittedWorkDone();
				await new Promise( ( r ) => requestAnimationFrame( r ) );
				g.renderer._nodes.nodeFrame.update();
				g.frame( 0.001 );
				await queue.onSubmittedWorkDone();
				await new Promise( ( r ) => requestAnimationFrame( r ) );
				return {
					frameMs: +times[ times.length >> 1 ].toFixed( 2 ),
					searchMs: s.forest ? +s.forest.searchMs.toFixed( 3 ) : null,
					far: s.forest ? Math.round( s.forest.far ) : null,
					drawn: counts?.drawn, triangles: counts?.triangles, inView: counts?.inView, blocks: counts?.blocks, full: counts?.full, lists: counts?.lists.join( ',' ),
					same: parity ? parity.same : null,
					parity: parity ? parity.blocks.lists.join( ',' ) + ' | ' + parity.every.lists.join( ',' ) : null,
					altitude: document.querySelector( '#flight-hud' ).dataset.altitude
				};

			}, height, pitch, turn, x, z, !! world.centre );
			const file = path.join( out, `${ name }-${ view }-${ mode === 'tint' ? 'before' : 'after' }.png` );
			await page.evaluate( () => document.body.classList.add( 'clean' ) );
			await page.screenshot( { path: file } );
			if ( mode === 'field' && name === 'earth' ) {

				// The same view without the far trees' shadows, to judge them.
				await page.evaluate( async () => {

					const g = window.galaxy, queue = g.renderer.backend.device.queue;
					g.site.forest.field.group.traverse( ( o ) => {

						if ( o.material?.name.startsWith( 'Distant forest shadow' ) ) o.visible = false;

					} );
					for ( let i = 0; i < 2; i ++ ) {

						g.renderer._nodes.nodeFrame.update();
						g.frame( 0.001 );
						await queue.onSubmittedWorkDone();
						await new Promise( ( r ) => requestAnimationFrame( r ) );

					}

				} );
				await page.screenshot( { path: file.replace( '-after', '-after-noshadow' ) } );
				await page.evaluate( () => window.galaxy.site.forest.field.group.traverse( ( o ) => {

					if ( o.material?.name.startsWith( 'Distant forest shadow' ) ) o.visible = true;

				} ) );

			}
			const row = { world: name, view, mode, file, ...info };
			results.push( row );
			if ( row.same === false ) failed = true;
			console.log( JSON.stringify( row ) );

		}

		if ( check ) {

			await page.evaluate( () => window.__check = true );
			for ( const [ view, height, pitch, turn, dx = 0, dz = 0 ] of world.views ) {

				const [ x, z ] = [ spot.x + dx, spot.z + dz ];
				const r = await page.evaluate( async ( height, pitch, turn, x, z ) => {

					const g = window.galaxy, s = g.site;
					if ( ! s.forest ) return null;
					s.position.set( x, Math.max( s.terrain.heightAt( x, z ), s.sea( x, z ) ) + height, z );
					s.velocity.set( 0, 0, 0 );
					s.aim( Math.atan2( s.sun.x, - s.sun.z ) + turn, pitch );
					await window.go( 6, 0.001 );
					const r = await s.forest.check( g.renderer );
					return { same: r.same, blocks: r.blocks.lists.join( ',' ), every: r.every.lists.join( ',' ), inView: [ r.blocks.inView, r.every.inView ] };

				}, height, pitch, turn, x, z );
				if ( ! r ) continue;
				console.log( 'check', name, view, r.same ? 'same' : 'DIFFERENT', JSON.stringify( r ) );
				results.push( { world: name, view, check: r } );
				failed ||= ! r.same;

			}

			await page.evaluate( () => window.__check = false );

		}

		console.log( name, mode, 'errors', errors.length, [ ...new Set( errors ) ].slice( 0, 6 ).join( '\n  ' ) );
		failed ||= errors.length > 0;
		await page.close();

	}

} finally {

	fs.writeFileSync( path.join( out, 'results.json' ), JSON.stringify( results, null, 1 ) );
	await browser.close();
	await server.close();

}

process.exit( failed ? 1 : 0 );
