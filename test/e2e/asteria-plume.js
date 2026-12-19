// CPU checks for the volcanic plume module. Run with node --test test/e2e/asteria-plume.js.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
	PLUME_PRESETS, columnCenter, columnRadius, createPlume, plumeBend, plumeBounds, plumeHull,
	plumeNoiseTables, plumeRiseSpeed, plumeSeed, plumeSpread, plumeStepCount,
	plumeThermalGlow, windCurve
} from '../../examples/jsm/asteria/AsteriaPlume.js';

test( 'same seed reproduces identical 3D curl and Worley tables; another seed diverges', () => {

	assert.equal( plumeSeed( 42 ), plumeSeed( 42 ) );
	assert.equal( plumeSeed( 'sotra' ), plumeSeed( 'sotra' ) );
	assert.notEqual( plumeSeed( 'sotra' ), plumeSeed( 'io' ) );
	assert.ok( plumeSeed( 0 ) >= 1 );

	const first = plumeNoiseTables( 7, 16 );
	const again = plumeNoiseTables( 7, 16 );
	const other = plumeNoiseTables( 8, 16 );

	assert.deepEqual( again.curl, first.curl );
	assert.deepEqual( again.worley, first.worley );
	assert.notDeepEqual( other.curl, first.curl );
	assert.notDeepEqual( other.worley, first.worley );

	const voxels = 16 * 16 * 16;
	assert.equal( first.curl.length, voxels * 4 );
	assert.equal( first.worley.length, voxels * 4 );

	// Every channel stays in [0, 255] and carries meaningful contrast rather than flat grey.
	for ( const table of [ first.curl, first.worley ] ) {

		for ( let c = 0; c < 4; c ++ ) {

			let lo = 255, hi = 0;
			for ( let i = c; i < table.length; i += 4 ) {

				const v = table[ i ];
				assert.ok( Number.isInteger( v ) && v >= 0 && v <= 255 );
				if ( v < lo ) lo = v;
				if ( v > hi ) hi = v;

			}

			assert.ok( hi - lo > 90, 'Noise channel lacks contrast' );

		}

	}

} );

test( 'baked curl velocity field is divergence-free across the periodic lattice', () => {

	const size = 16;
	const mask = size - 1;
	const { curl } = plumeNoiseTables( 19, size );
	const at = ( x, y, z, c ) => ( curl[ ( ( ( z & mask ) * size + ( y & mask ) ) * size + ( x & mask ) ) * 4 + c ] - 128 ) / 127;

	let divSq = 0;
	let gradSq = 0;
	for ( let z = 0; z < size; z ++ ) {

		for ( let y = 0; y < size; y ++ ) {

			for ( let x = 0; x < size; x ++ ) {

				const du = at( x + 1, y, z, 0 ) - at( x - 1, y, z, 0 );
				const dv = at( x, y + 1, z, 1 ) - at( x, y - 1, z, 1 );
				const dw = at( x, y, z + 1, 2 ) - at( x, y, z - 1, 2 );
				const div = du + dv + dw;
				divSq += div * div;
				gradSq += du * du + dv * dv + dw * dw;

			}

		}

	}

	assert.ok( gradSq > 10, 'Curl velocity field is too flat' );
	// Exact discrete curl has zero divergence; only 8-bit quantization noise remains.
	assert.ok( Math.sqrt( divSq / gradSq ) < 0.25, 'Curl velocity field has excess divergence' );

} );

test( 'column rises from the vent, widens through the trunk, spreads into an umbrella and domes to zero', () => {

	for ( const preset of [ PLUME_PRESETS.ice, PLUME_PRESETS.ash ] ) {

		const h = preset.height;
		assert.equal( columnRadius( - 1, preset ), 0 );
		assert.equal( columnRadius( h + 1, preset ), 0 );
		assert.equal( columnRadius( 0, preset ), preset.ventWidth * 0.5 );
		assert.equal( columnRadius( h, preset ), 0 );

		const r10 = columnRadius( h * 0.10, preset );
		const r40 = columnRadius( h * 0.40, preset );
		const r80 = columnRadius( h * 0.80, preset );
		const r95 = columnRadius( h * 0.95, preset );
		const r99 = columnRadius( h * 0.99, preset );

		assert.ok( r10 > preset.ventWidth * 0.5 );
		assert.ok( r40 > r10 );
		assert.ok( r80 > r40 * 2.5, 'Umbrella cap did not spread wide enough' );
		assert.ok( r95 > r99 && r99 > 0 && r95 < r80 );

		// Rising trunk and umbrella vary smoothly; the crown closes as a rounded dome at y = h.
		let prev = columnRadius( 0, preset );
		for ( let i = 1; i <= 95; i ++ ) {

			const next = columnRadius( ( i / 100 ) * h, preset );
			assert.ok( Number.isFinite( next ) && next >= 0 );
			assert.ok( Math.abs( next - prev ) < h * 0.06, 'Column profile jumped sharply' );
			prev = next;

		}

	}

	// Lower gravity allows a wider umbrella cap than Earth-like gravity at equal height and strength.
	const lowG = { height: 4200, ventWidth: 280, strength: 1.0, gravity: 1.35 };
	const highG = { height: 4200, ventWidth: 280, strength: 1.0, gravity: 9.81 };
	assert.ok( plumeSpread( lowG ) > plumeSpread( highG ) );
	assert.ok( columnRadius( 4200 * 0.78, lowG ) > columnRadius( 4200 * 0.78, highG ) );

} );

test( 'wind bends the column downwind with zero slope at the vent and yields to strength and gravity', () => {

	assert.equal( windCurve( 0 ), 0 );
	assert.equal( windCurve( 1 ), 1 );
	assert.ok( windCurve( 0.05 ) < 0.01, 'Column should emerge nearly vertical at the vent' );
	for ( let i = 1; i <= 20; i ++ ) {

		assert.ok( windCurve( i / 20 ) > windCurve( ( i - 1 ) / 20 ) );

	}

	const opts = { ...PLUME_PRESETS.ice };
	// Calm air keeps the plume strictly vertical.
	for ( const frac of [ 0, 0.25, 0.5, 0.75, 1 ] ) {

		const c = columnCenter( opts.height * frac, opts, { x: 0, z: 0 } );
		assert.equal( c.x, 0 );
		assert.equal( c.z, 0 );

	}

	// Crosswind deflects monotonically in the exact wind direction.
	const wind = { x: 12, z: - 5 };
	const base = columnCenter( 0, opts, wind );
	assert.deepEqual( base, { x: 0, y: 0, z: 0 } );

	let prevDist = 0;
	for ( let i = 1; i <= 10; i ++ ) {

		const c = columnCenter( ( i / 10 ) * opts.height, opts, wind );
		assert.ok( c.x > 0 && c.z < 0 );
		assert.ok( Math.abs( c.x / - c.z - 12 / 5 ) < 1e-9 );
		const dist = Math.hypot( c.x, c.z );
		assert.ok( dist > prevDist );
		prevDist = dist;

	}

	// Array and object wind forms agree.
	assert.deepEqual( plumeBend( opts, [ 12, - 5 ] ), plumeBend( opts, wind ) );
	assert.deepEqual( plumeBend( opts, [ 12, 0, - 5 ] ), plumeBend( opts, wind ) );

	// Stronger crosswind bends more; stronger eruption or higher gravity stiffens the column.
	const gentle = plumeBend( opts, { x: 6, z: 0 } );
	const gale = plumeBend( opts, { x: 24, z: 0 } );
	assert.ok( gale.x > gentle.x );

	const stronger = { ...opts, strength: 2.5 };
	const heavier = { ...opts, gravity: 9.81 };
	assert.ok( plumeRiseSpeed( stronger ) > plumeRiseSpeed( opts ) );
	assert.ok( plumeRiseSpeed( heavier ) > plumeRiseSpeed( opts ) );
	assert.ok( plumeBend( stronger, { x: 12, z: 0 } ).x < plumeBend( opts, { x: 12, z: 0 } ).x );
	assert.ok( plumeBend( heavier, { x: 12, z: 0 } ).x < plumeBend( opts, { x: 12, z: 0 } ).x );

} );

test( 'plumeBounds tightly encloses the bent column and shifts asymmetrically downwind', () => {

	for ( const preset of [ PLUME_PRESETS.ice, PLUME_PRESETS.ash ] ) {

		for ( const wind of [ { x: 0, z: 0 }, { x: 8, z: 0 }, { x: 24, z: - 14 } ] ) {

			const bounds = plumeBounds( preset, wind );
			assert.equal( bounds.min.y, 0 );
			assert.ok( bounds.max.y > preset.height && bounds.max.y < preset.height * 1.15 );

			for ( let i = 0; i <= 40; i ++ ) {

				const y = ( i / 40 ) * preset.height;
				const c = columnCenter( y, preset, wind );
				const r = columnRadius( y, preset );
				assert.ok( c.x - r >= bounds.min.x, 'Column clipped min.x' );
				assert.ok( c.x + r <= bounds.max.x, 'Column clipped max.x' );
				assert.ok( c.z - r >= bounds.min.z, 'Column clipped min.z' );
				assert.ok( c.z + r <= bounds.max.z, 'Column clipped max.z' );

			}

		}

	}

	const calm = plumeBounds( PLUME_PRESETS.ice, { x: 0, z: 0 } );
	assert.ok( Math.abs( calm.min.x + calm.max.x ) < 1e-6 );
	assert.ok( Math.abs( calm.min.z + calm.max.z ) < 1e-6 );
	assert.ok( calm.max.x - calm.min.x < PLUME_PRESETS.ice.height * 1.6, 'Calm bounding box is too loose' );

	const windy = plumeBounds( PLUME_PRESETS.ice, { x: 22, z: 0 } );
	assert.ok( windy.max.x > calm.max.x * 1.4 );
	assert.ok( windy.max.x > Math.abs( windy.min.x ) * 2.0, 'Windy box expanded symmetrically instead of tracking downwind' );

} );

test( 'the hull is convex, holds the column, keeps its size in any wind and faces outward', () => {

	const sides = 20;
	const counts = new Set();
	for ( const preset of [ PLUME_PRESETS.ice, PLUME_PRESETS.ash ] ) {

		for ( const wind of [ { x: 0, z: 0 }, { x: 6, z: 0 }, { x: 24, z: - 14 } ] ) {

			const { rings, positions, index } = plumeHull( preset, wind, sides );
			counts.add( positions.length + ':' + index.length );

			// Rings climb, sit on one straight axis and have a concave profile: the solid is convex.
			for ( let j = 1; j < rings.length; j ++ ) assert.ok( rings[ j ].y >= rings[ j - 1 ].y );
			const axis = rings[ rings.length - 1 ];
			for ( const ring of rings ) {

				const t = ring.y / axis.y;
				assert.ok( Math.abs( ring.x - axis.x * t ) < 1e-6 && Math.abs( ring.z - axis.z * t ) < 1e-6 );

			}

			const distinct = rings.filter( ( r, j ) => j === 0 || r.y > rings[ j - 1 ].y );
			for ( let j = 1; j < distinct.length - 1; j ++ ) {

				const a = distinct[ j - 1 ], b = distinct[ j ], c = distinct[ j + 1 ];
				const chord = a.radius + ( c.radius - a.radius ) * ( b.y - a.y ) / ( c.y - a.y );
				assert.ok( b.radius >= chord - 1e-6, 'Hull profile is not concave' );

			}

			// Every point of the column, widened by its billows, lies inside the polygon at its height.
			const radiusAt = y => {

				for ( let j = 1; j < distinct.length; j ++ ) {

					const a = distinct[ j - 1 ], b = distinct[ j ];
					if ( y <= b.y ) return a.radius + ( b.radius - a.radius ) * ( y - a.y ) / ( b.y - a.y );

				}

				return 0;

			};
			for ( let i = 0; i <= 50; i ++ ) {

				const y = ( i / 50 ) * preset.height;
				const c = columnCenter( y, preset, wind );
				const t = y / axis.y;
				const offset = Math.hypot( c.x - axis.x * t, c.z - axis.z * t );
				const inscribed = radiusAt( y ) * Math.cos( Math.PI / sides );
				assert.ok( offset + columnRadius( y, preset ) * 1.36 <= inscribed + 1e-6, 'Column pokes out of its hull' );

			}

			// The first side triangle faces away from the axis.
			const v = k => [ positions[ index[ k ] * 3 ], positions[ index[ k ] * 3 + 1 ], positions[ index[ k ] * 3 + 2 ] ];
			const [ a, b, c ] = [ v( 0 ), v( 1 ), v( 2 ) ];
			const e1 = [ b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ], b[ 2 ] - a[ 2 ] ], e2 = [ c[ 0 ] - a[ 0 ], c[ 1 ] - a[ 1 ], c[ 2 ] - a[ 2 ] ];
			const n = [ e1[ 1 ] * e2[ 2 ] - e1[ 2 ] * e2[ 1 ], e1[ 2 ] * e2[ 0 ] - e1[ 0 ] * e2[ 2 ], e1[ 0 ] * e2[ 1 ] - e1[ 1 ] * e2[ 0 ] ];
			const out = [ a[ 0 ] - rings[ 0 ].x, 0, a[ 2 ] - rings[ 0 ].z ];
			assert.ok( n[ 0 ] * out[ 0 ] + n[ 2 ] * out[ 2 ] > 0, 'Hull faces inward' );

		}

	}

	assert.equal( counts.size, 1, 'Hull vertex count changed with the wind' );

} );

test( 'step count adapts smoothly from inside the plume to 5 km and 100 km', () => {

	const h = PLUME_PRESETS.ice.height;
	const inside = plumeStepCount( 0, h );
	const near = plumeStepCount( 1500, h );
	const mid = plumeStepCount( 5000, h );
	const far = plumeStepCount( 100000, h );

	for ( const s of [ inside, near, mid, far ] ) assert.ok( Number.isInteger( s ) );
	assert.ok( inside > mid && mid > far );
	assert.ok( near >= mid && inside >= near );
	assert.ok( far >= 12 && far <= 20 );
	assert.ok( inside >= 44 && inside <= 56 );

} );

test( 'cold cryovolcanoes do not glow while hot ash vents emit warm blackbody light that cools aloft', () => {

	assert.deepEqual( plumeThermalGlow( 170, 0 ), { r: 0, g: 0, b: 0 } );
	assert.deepEqual( plumeThermalGlow( 650, 0 ), { r: 0, g: 0, b: 0 } );

	const vent = plumeThermalGlow( 1320, 0 );
	const throat = plumeThermalGlow( 1320, 0.08 );
	const upper = plumeThermalGlow( 1320, 0.30 );

	assert.ok( vent.r > vent.g && vent.g > vent.b && vent.b > 0 );
	assert.ok( vent.r > throat.r && throat.r > 0 );
	assert.deepEqual( upper, { r: 0, g: 0, b: 0 } );

} );

test( 'createPlume exposes { mesh, update, dispose } and updates bounds on wind changes without a GPU', () => {

	const opts = { ...PLUME_PRESETS.ice, seed: 11, wind: { x: 4, z: 0 } };
	const plume = createPlume( opts );

	assert.ok( plume.mesh && plume.mesh.isMesh );
	assert.equal( typeof plume.update, 'function' );
	assert.equal( typeof plume.dispose, 'function' );

	const initBounds = plumeBounds( opts );
	assert.ok( Math.abs( plume.mesh.geometry.boundingBox.max.x - initBounds.max.x ) < 1e-6 );

	const newWind = { x: 20, z: - 8 };
	plume.update( 0.016, {
		camera: { fov: 55, near: 5 },
		sunDirection: [ 0.6, 0.35, - 0.7 ],
		sunColor: 0xffe8c4,
		skyColor: 0x9e7d4a,
		haze: { color: 0xb68a4c, density: 0.000026 },
		wind: newWind,
		time: 24
	} );

	const updatedBounds = plumeBounds( opts, newWind );
	assert.ok( Math.abs( plume.mesh.geometry.boundingBox.max.x - updatedBounds.max.x ) < 1e-6 );
	assert.ok( Math.abs( plume.mesh.geometry.boundingBox.min.z - updatedBounds.min.z ) < 1e-6 );

	plume.dispose();

} );

test( 'createPlume builds both march paths, exposes its knobs and needs nothing from a page', () => {

	for ( const resolution of [ 0.4, 1 ] ) {

		const plume = createPlume( { ...PLUME_PRESETS.ash, seed: 'sotra', resolution, volume: [ 32, 40, 32 ] } );
		assert.equal( plume.look.x > 0 && plume.quality.y > 0 && plume.light.x > 0, true );
		assert.equal( typeof plume.setResolution, 'function' );
		plume.setResolution( 0.5 );

		// A plume placed far from the world's origin and turned still takes the sun in its own frame.
		plume.mesh.position.set( 6e6, - 2e5, 3e6 );
		plume.mesh.rotation.set( 0.4, 1.1, - 0.2 );
		plume.mesh.updateMatrixWorld( true );
		plume.update( 1 / 60, { sunDirection: { x: 0, y: 1, z: 0 }, time: 3, wind: [ 5, 0, 2 ] } );
		plume.dispose();

	}

	assert.equal( typeof globalThis.window, 'undefined', 'Tests must run without a browser' );

} );

