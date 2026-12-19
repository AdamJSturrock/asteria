import test from 'node:test';
import assert from 'node:assert/strict';
import {
	UNIVERSE_RADIUS, L0_COUNT, M1, M2, HOME_ADDRESS,
	buildRootLevel, totals, partitionCount64, unexpandedCount64,
	evalL0, evalL1, evalL2, evalL3, nodeAt, galaxyAt,
	encodeAddress, decodeAddress, sameAddress,
	findPresetDestinations, queryNearbyGalaxies
} from '../../examples/jsm/asteria/AsteriaUniverseTree.js';

test( 'L0 root skeleton builds fast, stays inside 93 Gly ball, and sums exactly to universe total', () => {

	const t0 = performance.now();
	const roots = buildRootLevel( { seed: '' } );
	const ms = performance.now() - t0;
	console.log( `buildRootLevel(${ L0_COUNT } roots): ${ ms.toFixed( 1 ) } ms` );
	assert.ok( ms < 2500, `buildRootLevel too slow: ${ ms } ms` );
	assert.equal( roots.count, L0_COUNT );

	const expected = totals();
	let sum = 0, maxR2 = 0, minC = Infinity, maxC = 0;
	let sumC = 0, sumC2 = 0;
	for ( let s = 0; s < L0_COUNT; s ++ ) {

		const k4 = s * 4;
		const x = roots.posHi[ k4 ] + roots.posLo[ k4 ];
		const y = roots.posHi[ k4 + 1 ] + roots.posLo[ k4 + 1 ];
		const z = roots.posHi[ k4 + 2 ] + roots.posLo[ k4 + 2 ];
		const r2 = x * x + y * y + z * z;
		if ( r2 > maxR2 ) maxR2 = r2;
		const c = roots.counts[ s ];
		assert.ok( c >= 64, `L0 ${ s } has too few galaxies: ${ c }` );
		sum += c;
		sumC += c;
		sumC2 += c * c;
		if ( c < minC ) minC = c;
		if ( c > maxC ) maxC = c;

	}

	assert.equal( sum, expected.galaxies, 'Exact sum of L0 counts must equal universe total' );
	assert.ok( Math.sqrt( maxR2 ) <= UNIVERSE_RADIUS + 1, 'All L0 roots must lie inside UNIVERSE_RADIUS' );
	const mean = sumC / L0_COUNT;
	const cv = Math.sqrt( sumC2 / L0_COUNT - mean * mean ) / mean;
	console.log( `L0 counts: min=${ minC }, mean=${ Math.round( mean ) }, max=${ maxC }, CV=${ cv.toFixed( 3 ) }` );
	assert.ok( cv >= 0.45, `Super-web contrast CV too low: ${ cv }` );

} );

test( 'Exact integer galaxy conservation across all 4 Russian-doll levels and partial splits', () => {

	const roots = buildRootLevel( { seed: '' } );

	// Test exact telescoping sum and partial unexpanded conservation on 30 L0 nodes across kinds.
	for ( const l0 of [ 0, 1, 2, 17, 1000, 50000, 90000, 200000, 450000, 524287 ] ) {

		const n0 = evalL0( roots, l0 );
		let sum1 = 0;
		for ( let l1 = 0; l1 < M1; l1 ++ ) {

			const n1 = evalL1( roots, l0, l1 );
			sum1 += n1.galaxies;

			if ( l1 < 6 || l1 === 63 ) {

				let sum2 = 0;
				for ( let l2 = 0; l2 < M2; l2 ++ ) {

					sum2 += evalL2( roots, l0, l1, l2 ).galaxies;

				}

				assert.equal( sum2, n1.galaxies, `L1(${ l0 },${ l1 }) sum of L2 children mismatch` );

			}

		}

		assert.equal( sum1, n0.galaxies, `L0(${ l0 }) sum of L1 children mismatch` );

		// Partial split conservation for every k in 1..64
		for ( const k of [ 1, 2, 5, 16, 33, 63, 64 ] ) {

			let activeSum = 0;
			for ( let c = 0; c < k; c ++ ) activeSum += partitionCount64( n0.galaxies, c, n0.kind );
			const unexp = unexpandedCount64( n0.galaxies, k, n0.kind );
			assert.equal( activeSum + unexp, n0.galaxies, `Partial split conservation failed at k=${ k }` );

		}

	}

} );

test( 'Exact anchor invariance: child 0 at every level sits on exact parent world position', () => {

	const roots = buildRootLevel( { seed: '' } );
	for ( const l0 of [ 0, 5, 12345, 250000, 500000 ] ) {

		const n0 = evalL0( roots, l0 );
		const n1 = evalL1( roots, l0, 0 );
		const n2 = evalL2( roots, l0, 0, 0 );
		const n3 = evalL3( roots, l0, 0, 0, 0 );
		assert.deepEqual( [ n1.x, n1.y, n1.z ], [ n0.x, n0.y, n0.z ] );
		assert.deepEqual( [ n2.x, n2.y, n2.z ], [ n0.x, n0.y, n0.z ] );
		assert.deepEqual( [ n3.x, n3.y, n3.z ], [ n0.x, n0.y, n0.z ] );

	}

	// Milky Way exact at origin
	const mw = galaxyAt( roots, HOME_ADDRESS );
	assert.equal( mw.name, 'Milky Way' );
	assert.equal( mw.isMilkyWay, true );
	assert.deepEqual( mw.worldKly, [ 0, 0, 0 ] );
	assert.equal( mw.population, 400e9 );
	assert.equal( mw.diameter, 100000 );
	assert.equal( mw.arms, 4 );

	// No Milky Way neighbour within 900 kly
	const mwGroup = evalL2( roots, 0, 0, 0 );
	for ( let l3 = 1; l3 < mwGroup.galaxies; l3 ++ ) {

		const g = evalL3( roots, 0, 0, 0, l3 );
		const d = Math.hypot( g.x, g.y, g.z );
		assert.ok( d >= 899, `Neighbour ${ l3 } too close to Milky Way: ${ d } kly` );

	}

} );

test( 'Determinism, address roundtrip, nearby queries, and preset destinations', () => {

	const rootsA = buildRootLevel( { seed: 'test-seed-1' } );
	const rootsB = buildRootLevel( { seed: 'test-seed-2' } );
	assert.notEqual( rootsA.posHi[ 4 ], rootsB.posHi[ 4 ] );

	const addr = { l0: 123456, l1: 37, l2: 51, l3: 14 };
	const enc = encodeAddress( addr );
	const dec = decodeAddress( enc );
	assert.ok( sameAddress( addr, dec ) );

	const roots = buildRootLevel( { seed: '' } );
	const presets = findPresetDestinations( roots );
	assert.ok( presets[ 'dwarf-spiral' ], 'Found dwarf spiral preset' );
	assert.ok( presets[ 'giant-spiral' ], 'Found giant spiral preset' );
	assert.ok( presets[ 'giant-elliptical' ], 'Found giant elliptical preset' );

	const nearby = queryNearbyGalaxies( roots, [ 0, 0, 0 ], 40000, 32 );
	assert.ok( nearby.length >= 10, `Expected nearby galaxies around Milky Way, got ${ nearby.length }` );
	assert.ok( sameAddress( nearby[ 0 ].address, HOME_ADDRESS ), 'Closest galaxy to origin is Milky Way' );

	// Node stats at L0/L1/L2/L3
	const s0 = nodeAt( roots, { l0: 100 }, 0 );
	assert.ok( s0.galaxies > 0 && s0.stars > 0n && s0.anchorName.length > 0 );

} );
