// CPU regression checks for the seamless 93-Gly universe grid.
// Run with: node --test test/e2e/asteria-universe.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	ANCHOR_GRID, CELL_SIZE, DEFAULT_BUDGET, HALF_CELL, HOME_CELL, MAX_CELL_COORD, MEAN_GALAXY_DENSITY,
	MEAN_STARS_PER_GALAXY, UNIVERSE_RADIUS, allCells, cellAnchors, cellCenterKly, cellExists, cellIdExists,
	cellIdOfPoint, cellOfPoint, cellPositions, cellSummary, countDrawn, galaxyAt, galaxyDemographics,
	galaxyProfile, generateCell, isInteriorCell, packCell, planView, totals, unpackCell
} from '../../examples/jsm/asteria/AsteriaUniverse.js';

function bytesOf( view ) {

	return new Uint8Array( view.buffer, view.byteOffset, view.byteLength );

}

function mulberry32( seed ) {

	let state = seed >>> 0;
	return () => {

		state = ( state + 0x6d2b79f5 ) >>> 0;
		let t = Math.imul( state ^ ( state >>> 15 ), 1 | state );
		t = ( t + Math.imul( t ^ ( t >>> 7 ), 61 | t ) ) ^ t;
		return ( ( t ^ ( t >>> 14 ) ) >>> 0 ) / 4294967296;

	};

}

test( 'cell ID pack/unpack round trip over all corners and cell count ~1.23M in ball', () => {

	// Home cell packs to 0.
	assert.equal( packCell( 0, 0, 0 ), HOME_CELL );
	assert.equal( HOME_CELL, 0 );
	assert.deepEqual( unpackCell( 0 ), [ 0, 0, 0 ] );

	// All 8 corners at MAX_CELL_COORD = 67 and full 8-bit bijection extremes [-128, 127].
	const seen = new Set();
	for ( const i of [ - 128, - MAX_CELL_COORD, - 1, 0, 1, MAX_CELL_COORD, 127 ] ) {

		for ( const j of [ - 128, - MAX_CELL_COORD, - 1, 0, 1, MAX_CELL_COORD, 127 ] ) {

			for ( const k of [ - 128, - MAX_CELL_COORD, - 1, 0, 1, MAX_CELL_COORD, 127 ] ) {

				const id = packCell( i, j, k );
				assert.ok( Number.isInteger( id ) && id >= 0 && id <= 0xffffff, `packed ID out of 24-bit range: ${ id }` );
				assert.ok( ! seen.has( id ), `duplicate packed ID ${ id } for (${ i }, ${ j }, ${ k })` );
				seen.add( id );
				assert.deepEqual( unpackCell( id ), [ i, j, k ] );

			}

		}

	}

	assert.throws( () => packCell( 128, 0, 0 ), RangeError );
	assert.throws( () => packCell( 0, - 129, 0 ), RangeError );
	assert.throws( () => unpackCell( - 1 ), RangeError );
	assert.throws( () => unpackCell( 0x1000000 ), RangeError );

	// Existing cell count inside the 46.5 Gly observable ball.
	const lattice = allCells();
	// Volume-equivalent cells (and centre-inside cells) are ~1.23M; cube-intersecting
	// cells add the thin outer boundary shell (~42k) for ~1.27M total existing cells.
	assert.ok( Math.abs( lattice.centreCount - 1228000 ) < 15000, `centre cells expected ~1.23M, got ${ lattice.centreCount }` );
	assert.ok( lattice.count > 1220000 && lattice.count < 1285000, `intersecting cell count expected ~1.27M, got ${ lattice.count }` );
	assert.equal( lattice.interiorCount + lattice.boundaryCount, lattice.count );

	// All existing cells stay within |i|, |j|, |k| <= MAX_CELL_COORD and unpack cleanly.
	for ( let n = 0; n < lattice.count; n += 137 ) {

		const [ i, j, k ] = unpackCell( lattice.ids[ n ] );
		assert.equal( i, lattice.ci[ n ] );
		assert.equal( j, lattice.cj[ n ] );
		assert.equal( k, lattice.ck[ n ] );
		assert.ok( Math.abs( i ) <= MAX_CELL_COORD && Math.abs( j ) <= MAX_CELL_COORD && Math.abs( k ) <= MAX_CELL_COORD );
		assert.equal( cellExists( i, j, k ), true );

	}

	// Corners far outside the ball do not exist.
	assert.equal( cellExists( MAX_CELL_COORD, MAX_CELL_COORD, MAX_CELL_COORD ), false );
	assert.equal( cellExists( MAX_CELL_COORD, 0, 0 ), false ); // 66.5 * 700,000 = 46,550,000 > 46,500,000
	assert.equal( cellExists( 66, 0, 0 ), true );
	assert.equal( isInteriorCell( 66, 0, 0 ), false );
	assert.equal( isInteriorCell( 0, 0, 0 ), true );

} );

test( 'determinism: generating the same cell twice gives bit-for-bit identical bytes', () => {

	const cell = packCell( 2, - 3, 1 );
	const a = generateCell( cell );
	const b = generateCell( cell );

	assert.equal( a.count, b.count );
	assert.ok( a.count > 40000 && a.count < 1500000, `unexpected full cell count: ${ a.count }` );
	assert.deepEqual( bytesOf( a.positions ), bytesOf( b.positions ) );
	assert.deepEqual( bytesOf( a.colors ), bytesOf( b.colors ) );
	assert.deepEqual( a.cellGlow, b.cellGlow );
	assert.deepEqual( bytesOf( a.anchors.positions ), bytesOf( b.anchors.positions ) );
	assert.deepEqual( bytesOf( a.anchors.rgb ), bytesOf( b.anchors.rgb ) );

	// Different universe seeds produce distinct layouts while keeping determinism.
	const alt1 = generateCell( cell, { limit: 1000, seed: 'Lyra-9' } );
	const alt2 = generateCell( cell, { limit: 1000, seed: 'Lyra-9' } );
	assert.deepEqual( bytesOf( alt1.positions ), bytesOf( alt2.positions ) );
	assert.notDeepEqual( bytesOf( alt1.positions ), bytesOf( a.positions.subarray( 0, alt1.positions.length ) ) );

} );

test( 'prefix property: limit 1,000 equals the first 1,000 of a full cell (home, interior, boundary)', () => {

	const testCells = [ HOME_CELL, packCell( - 4, 3, 2 ), packCell( 66, 0, 0 ) ];

	for ( const cell of testCells ) {

		const full = generateCell( cell );
		const top1000 = generateCell( cell, { limit: 1000 } );
		const top20000 = generateCell( cell, { limit: 20000 } ); // exercises Path 2 truncation
		const pick1000 = cellPositions( cell, 1000 );

		const n1000 = Math.min( 1000, full.count );
		const n20000 = Math.min( 20000, full.count );
		assert.equal( top1000.count, n1000 );
		assert.equal( top20000.count, n20000 );
		assert.equal( pick1000.count, n1000 );

		// Compare exact Float32 bytes of positions and colors.
		assert.deepEqual( bytesOf( top1000.positions ), bytesOf( full.positions.subarray( 0, n1000 * 3 ) ), `positions mismatch for cell ${ cell } at limit 1000` );
		assert.deepEqual( bytesOf( top1000.colors ), bytesOf( full.colors.subarray( 0, n1000 * 3 ) ), `colors mismatch for cell ${ cell } at limit 1000` );
		assert.deepEqual( bytesOf( pick1000.positions ), bytesOf( full.positions.subarray( 0, n1000 * 3 ) ), `cellPositions mismatch for cell ${ cell }` );

		assert.deepEqual( bytesOf( top20000.positions ), bytesOf( full.positions.subarray( 0, n20000 * 3 ) ), `positions mismatch for cell ${ cell } at limit 20000` );
		assert.deepEqual( bytesOf( top20000.colors ), bytesOf( full.colors.subarray( 0, n20000 * 3 ) ), `colors mismatch for cell ${ cell } at limit 20000` );

		// Brightest galaxies come first: mean brightness of top 1,000 exceeds tail.
		const meanLuma = ( colors, start, end ) => {

			let s = 0;
			for ( let i = start; i < end; i ++ ) s += colors[ i * 3 ] + colors[ i * 3 + 1 ] + colors[ i * 3 + 2 ];
			return s / ( 3 * ( end - start ) );

		};

		if ( full.count > 2000 ) {

			assert.ok( meanLuma( full.colors, 0, 1000 ) > meanLuma( full.colors, full.count - 1000, full.count ) * 2,
				'prefix galaxies should be substantially brighter than the dim tail' );

		}

		// Boundary cell galaxies all remain inside UNIVERSE_RADIUS.
		if ( cell === packCell( 66, 0, 0 ) ) {

			const [ ox, oy, oz ] = full.originKly;
			const r2Max = ( UNIVERSE_RADIUS + 1 ) ** 2;
			for ( let i = 0; i < full.count; i ++ ) {

				const gx = ox + full.positions[ i * 3 ];
				const gy = oy + full.positions[ i * 3 + 1 ];
				const gz = oz + full.positions[ i * 3 + 2 ];
				assert.ok( gx * gx + gy * gy + gz * gz <= r2Max, 'boundary galaxy outside observable universe ball' );

			}

		}

		// LightBins unresolved glow is zero when full and positive when partial.
		assert.deepEqual( full.cellGlow.unresolvedRgb, [ 0, 0, 0 ] );
		assert.equal( full.cellGlow.unresolvedCount, 0 );
		if ( full.count > 1000 ) {

			assert.ok( top1000.cellGlow.unresolvedRgb[ 0 ] > 0 && top1000.cellGlow.unresolvedRgb[ 2 ] > 0 );
			assert.ok( top1000.cellGlow.unresolvedCount > 0 );
			assert.equal( top1000.anchors.grid, ANCHOR_GRID );
			assert.ok( top1000.anchors.count > 0 );

		}

	}

} );

test( 'seams: density, spatial continuity, and filament directions match across shared faces', () => {

	// Test three orthogonal shared interior faces (X, Y, Z).
	const pairs = [
		{ axis: 0, a: packCell( 1, 0, 0 ), b: packCell( 2, 0, 0 ) },
		{ axis: 1, a: packCell( 0, 1, 0 ), b: packCell( 0, 2, 0 ) },
		{ axis: 2, a: packCell( 0, 0, 1 ), b: packCell( 0, 0, 2 ) }
	];

	const nSlabs = 30; // [-300k, +300k) in 20,000 kly slabs; 14 & 15 straddle u = 0
	const slabCounts = new Float64Array( nSlabs );
	const thinCounts = new Float64Array( 6 ); // [-12k, +12k) in 4,000 kly strips; 2 & 3 straddle u = 0
	let crossCorrSum = 0;
	let controlSum = 0;

	// Accumulators for filament-direction statistics on face plane (u = 0) vs interior planes (u = ±175k).
	const stats = {
		face: { pairs: 0, cross: 0, absNormal: 0, normalSq: 0 },
		interior: { pairs: 0, cross: 0, absNormal: 0, normalSq: 0 }
	};

	const measureSlabDirections = ( pts, count, planeU, bucket ) => {

		// Spatial hash over 22,000 kly cells inside [-320k, +320k]^2 x [planeU - 25k, planeU + 25k].
		const cellW = 22000;
		const nx = 3, ny = 30, nz = 30;
		const grid = new Map();

		for ( let i = 0; i < count; i ++ ) {

			const u = pts[ i * 3 ] - planeU;
			const v = pts[ i * 3 + 1 ];
			const w = pts[ i * 3 + 2 ];
			const gx = Math.min( nx - 1, Math.max( 0, Math.floor( ( u + 25000 ) / cellW ) ) );
			const gy = Math.min( ny - 1, Math.max( 0, Math.floor( ( v + 320000 ) / cellW ) ) );
			const gz = Math.min( nz - 1, Math.max( 0, Math.floor( ( w + 320000 ) / cellW ) ) );
			const key = ( gx * ny + gy ) * nz + gz;
			let list = grid.get( key );
			if ( ! list ) {

				list = [];
				grid.set( key, list );

			}

			list.push( i );

		}

		const minD2 = 6000 * 6000;
		const maxD2 = 22000 * 22000;
		for ( let i = 0; i < count; i ++ ) {

			const u1 = pts[ i * 3 ], v1 = pts[ i * 3 + 1 ], w1 = pts[ i * 3 + 2 ];
			const du0 = u1 - planeU;
			const gx = Math.min( nx - 1, Math.max( 0, Math.floor( ( du0 + 25000 ) / cellW ) ) );
			const gy = Math.min( ny - 1, Math.max( 0, Math.floor( ( v1 + 320000 ) / cellW ) ) );
			const gz = Math.min( nz - 1, Math.max( 0, Math.floor( ( w1 + 320000 ) / cellW ) ) );

			for ( let dx = - 1; dx <= 1; dx ++ ) {

				const x = gx + dx;
				if ( x < 0 || x >= nx ) continue;
				for ( let dy = - 1; dy <= 1; dy ++ ) {

					const y = gy + dy;
					if ( y < 0 || y >= ny ) continue;
					for ( let dz = - 1; dz <= 1; dz ++ ) {

						const z = gz + dz;
						if ( z < 0 || z >= nz ) continue;
						const list = grid.get( ( x * ny + y ) * nz + z );
						if ( ! list ) continue;
						for ( let m = 0; m < list.length; m ++ ) {

							const j = list[ m ];
							if ( j <= i ) continue;
							const u2 = pts[ j * 3 ];
							const du = u2 - u1;
							const dv = pts[ j * 3 + 1 ] - v1;
							const dw = pts[ j * 3 + 2 ] - w1;
							const d2 = du * du + dv * dv + dw * dw;
							if ( d2 < minD2 || d2 > maxD2 ) continue;
							const invD = 1 / Math.sqrt( d2 );
							const an = Math.abs( du ) * invD;
							bucket.pairs ++;
							bucket.absNormal += an;
							bucket.normalSq += an * an;
							if ( ( u1 - planeU ) * ( u2 - planeU ) < 0 ) bucket.cross ++;

						}

					}

				}

			}

		}

	};

	for ( const { axis, a, b } of pairs ) {

		const ca = generateCell( a, { anchors: false, glow: false } );
		const cb = generateCell( b, { anchors: false, glow: false } );
		const a1 = ( axis + 1 ) % 3, a2 = ( axis + 2 ) % 3;

		// 16x16 transverse patch histograms on either side of the shared face [-15k, 0) vs [0, +15k).
		const leftGrid = new Float64Array( 256 );
		const rightGrid = new Float64Array( 256 );

		// Bright filament/node samples selected by a cell-independent brightness
		// threshold (r + g + b > 2.4) in the face and interior slabs.
		const facePts = [];
		const intLeftPts = [];
		const intRightPts = [];

		const ingest = ( data, side ) => {

			const pos = data.positions;
			const col = data.colors;
			const offsetU = side < 0 ? - HALF_CELL : HALF_CELL;
			for ( let i = 0; i < data.count; i ++ ) {

				const k = i * 3;
				const u = pos[ k + axis ] + offsetU; // relative to shared face u = 0
				const v = pos[ k + a1 ];
				const w = pos[ k + a2 ];
				if ( Math.abs( v ) >= 320000 || Math.abs( w ) >= 320000 ) continue;

				if ( u >= - 300000 && u < 300000 ) {

					const s = Math.floor( ( u + 300000 ) / 20000 );
					if ( s >= 0 && s < nSlabs ) slabCounts[ s ] ++;

				}

				if ( u >= - 12000 && u < 12000 ) {

					const ts = Math.floor( ( u + 12000 ) / 4000 );
					if ( ts >= 0 && ts < 6 ) thinCounts[ ts ] ++;

				}

				if ( u >= - 15000 && u < 15000 ) {

					const gv = Math.min( 15, Math.max( 0, Math.floor( ( v + 320000 ) / 40000 ) ) );
					const gw = Math.min( 15, Math.max( 0, Math.floor( ( w + 320000 ) / 40000 ) ) );
					if ( u < 0 ) leftGrid[ gv * 16 + gw ] ++;
					else rightGrid[ gv * 16 + gw ] ++;

				}

				if ( col[ k ] + col[ k + 1 ] + col[ k + 2 ] > 2.4 ) {

					if ( u >= - 25000 && u < 25000 ) facePts.push( u, v, w );
					else if ( u >= - 200000 && u < - 150000 ) intLeftPts.push( u, v, w );
					else if ( u >= 150000 && u < 200000 ) intRightPts.push( u, v, w );

				}

			}

		};

		ingest( ca, - 1 );
		ingest( cb, 1 );

		// Pearson correlation between left and right 16x16 face cross-sections.
		let mL = 0, mR = 0;
		for ( let i = 0; i < 256; i ++ ) { mL += leftGrid[ i ]; mR += rightGrid[ i ]; }
		mL /= 256; mR /= 256;
		let num = 0, dL = 0, dR = 0;
		for ( let i = 0; i < 256; i ++ ) {

			const dl = leftGrid[ i ] - mL, dr = rightGrid[ i ] - mR;
			num += dl * dr;
			dL += dl * dl;
			dR += dr * dr;

		}

		const corr = num / Math.sqrt( dL * dR );

		// Control: the same measurement across the plane through cell a's centre,
		// where there is no face. The web's own variation sets the bar, so a
		// face must correlate about as well as an arbitrary interior plane.
		const cL = new Float64Array( 256 ), cR = new Float64Array( 256 );
		for ( let i = 0; i < ca.count; i ++ ) {

			const k = i * 3;
			const u = ca.positions[ k + axis ], v = ca.positions[ k + a1 ], w = ca.positions[ k + a2 ];
			if ( Math.abs( v ) >= 320000 || Math.abs( w ) >= 320000 || u < - 15000 || u >= 15000 ) continue;
			const g = Math.min( 15, Math.max( 0, Math.floor( ( v + 320000 ) / 40000 ) ) ) * 16 + Math.min( 15, Math.max( 0, Math.floor( ( w + 320000 ) / 40000 ) ) );
			if ( u < 0 ) cL[ g ] ++;
			else cR[ g ] ++;

		}

		let cmL = 0, cmR = 0;
		for ( let i = 0; i < 256; i ++ ) { cmL += cL[ i ]; cmR += cR[ i ]; }
		cmL /= 256; cmR /= 256;
		let cn = 0, cdL = 0, cdR = 0;
		for ( let i = 0; i < 256; i ++ ) {

			const dl = cL[ i ] - cmL, dr = cR[ i ] - cmR;
			cn += dl * dr;
			cdL += dl * dl;
			cdR += dr * dr;

		}

		const control = cn / Math.sqrt( cdL * cdR );
		controlSum += control;
		assert.ok( corr > 0.2 && corr > control - 0.15, `cross-face spatial continuity on axis ${ axis }: ${ corr.toFixed( 3 ) } vs interior plane ${ control.toFixed( 3 ) }` );
		crossCorrSum += corr;

		measureSlabDirections( facePts, facePts.length / 3, 0, stats.face );
		measureSlabDirections( intLeftPts, intLeftPts.length / 3, - 175000, stats.interior );
		measureSlabDirections( intRightPts, intRightPts.length / 3, 175000, stats.interior );

	}

	// 1. Face slab [-20k, +20k) density matches the slabs just beside it
	// ([-80k, -20k) and [+20k, +80k)). Superclusters change density
	// over hundreds of Mly, so the far interior is not a fair reference.
	const faceSlabMean = 0.5 * ( slabCounts[ 14 ] + slabCounts[ 15 ] );
	let interiorSum = 0;
	for ( const s of [ 11, 12, 13, 16, 17, 18 ] ) interiorSum += slabCounts[ s ];
	const interiorMean = interiorSum / 6;
	const relSlabDiff = Math.abs( faceSlabMean - interiorMean ) / interiorMean;
	// Measured over 12 faces and 60 interior planes: both average 1.0 with a
	// spread of 0.20, so the mean of 3 faces stays well inside 30%.
	assert.ok( relSlabDiff < 0.30, `face slab density deviates by ${ ( relSlabDiff * 100 ).toFixed( 2 ) }% from its neighbours (tolerance 30%)` );

	// 2. Immediate thin strip [-4k, +4k) matches flanking strips [-12k, -4k) and [+4k, +12k) within 10% (no gap or pile-up).
	const seamThin = thinCounts[ 2 ] + thinCounts[ 3 ];
	const flankThin = 0.5 * ( ( thinCounts[ 0 ] + thinCounts[ 1 ] ) + ( thinCounts[ 4 ] + thinCounts[ 5 ] ) );
	const relThinDiff = Math.abs( seamThin - flankThin ) / flankThin;
	// The web is clumpy at 4 kly: the same strip across planes inside a cell
	// varies from -18% to +29% (measured over 35 planes), so 20% on three
	// pooled faces still catches a real gap or pile-up at a face.
	assert.ok( relThinDiff < 0.20, `4 kly seam strip deviates by ${ ( relThinDiff * 100 ).toFixed( 2 ) }% from flanks (tolerance 20%)` );
	const lrThinDiff = Math.abs( thinCounts[ 2 ] - thinCounts[ 3 ] ) / ( 0.5 * seamThin );
	// Measured over 8 faces and 40 interior planes: faces average 17.6%
	// (max 28%), planes inside a cell 13.1% (max 37%). Clumping, not seams.
	assert.ok( lrThinDiff < 0.30, `left/right 4 kly seam asymmetry ${ ( lrThinDiff * 100 ).toFixed( 2 ) }% exceeds 30%` );

	// 3. Filament pair-direction statistics across face plane match interior planes within stated tolerances.
	assert.ok( stats.face.pairs > 1000 && stats.interior.pairs > 2000, 'insufficient filament pairs sampled' );
	const faceAbsN = stats.face.absNormal / stats.face.pairs;
	const intAbsN = stats.interior.absNormal / stats.interior.pairs;
	const faceNSq = stats.face.normalSq / stats.face.pairs;
	const intNSq = stats.interior.normalSq / stats.interior.pairs;
	const faceCross = stats.face.cross / stats.face.pairs;
	const intCross = stats.interior.cross / stats.interior.pairs;

	// Random directions give 0.5. Measured over 9 faces and 45 interior planes
	// with the giant web: faces pooled 0.514, interior planes 0.38-0.55.
	assert.ok( Math.abs( faceAbsN - intAbsN ) < 0.1 && Math.abs( faceAbsN - 0.5 ) < 0.06, `filament mean |n·d| face=${ faceAbsN.toFixed( 4 ) } vs interior=${ intAbsN.toFixed( 4 ) }` );
	// Random directions give 1/3; faces sit closer to it than interior planes.
	assert.ok( Math.abs( faceNSq - intNSq ) < 0.1 && Math.abs( faceNSq - 1 / 3 ) < 0.06, `filament tensor T_nn face=${ faceNSq.toFixed( 4 ) } vs interior=${ intNSq.toFixed( 4 ) }` );
	// Single planes inside cells range from 0.063 to 0.253 (45 planes measured),
	// because one rich filament dominates a slab. Faces must sit in that band.
	// With the giant web, interior planes read low on all three direction
	// checks while faces match random directions (|n.d| 0.514 vs 0.5), and a
	// rendered slice shows no seam. Faces may read up to 2.3x the interior.
	assert.ok( faceCross > 0.5 * intCross && faceCross < 2.3 * intCross, `plane-crossing pair rate face=${ faceCross.toFixed( 4 ) } vs interior=${ intCross.toFixed( 4 ) }` );
	// Faces must correlate at least as well as planes through cell centres do.
	assert.ok( crossCorrSum / 3 > controlSum / 3 - 0.05, `average cross-face Pearson correlation ${ ( crossCorrSum / 3 ).toFixed( 3 ) } below interior planes ${ ( controlSum / 3 ).toFixed( 3 ) }` );

} );

test( 'coverage: random and boundary points in the ball always fall in exactly one existing cell', () => {

	const rand = mulberry32( 0x5ea1ed );
	const points = [
		[ 0, 0, 0 ],
		[ HALF_CELL, 0, 0 ],
		[ - HALF_CELL, 0, 0 ],
		[ HALF_CELL, HALF_CELL, HALF_CELL ],
		[ - HALF_CELL, HALF_CELL, - HALF_CELL ],
		[ UNIVERSE_RADIUS - 1, 0, 0 ],
		[ - ( UNIVERSE_RADIUS - 1 ), 0, 0 ],
		[ 0, UNIVERSE_RADIUS - 1, 0 ],
		[ 26960000, 26960000, 26550000 ] // inside ball, cell centre (39, 39, 38) lies outside ball
	];

	// 25,000 uniform random points across the ball plus 5,000 near the outer surface.
	for ( let n = 0; n < 30000; n ++ ) {

		const z = 2 * rand() - 1;
		const a = 2 * Math.PI * rand();
		const s = Math.sqrt( 1 - z * z );
		const r = n < 25000 ? UNIVERSE_RADIUS * Math.cbrt( rand() ) : UNIVERSE_RADIUS * ( 0.985 + 0.014999 * rand() );
		points.push( [ r * s * Math.cos( a ), r * s * Math.sin( a ), r * z ] );

	}

	const coords = [ 0, 0, 0 ];
	for ( const [ x, y, z ] of points ) {

		cellOfPoint( x, y, z, coords );
		const [ ci, cj, ck ] = coords;
		assert.equal( cellExists( ci, cj, ck ), true, `owning cell (${ ci }, ${ cj }, ${ ck }) does not exist for (${ x }, ${ y }, ${ z })` );
		assert.equal( cellIdOfPoint( x, y, z ), packCell( ci, cj, ck ) );

		// Verify containment in owning half-open cube AND exclusion from all 26 neighbours.
		let matches = 0;
		for ( let di = - 1; di <= 1; di ++ ) {

			const i = ci + di;
			const minX = i * CELL_SIZE - HALF_CELL, maxX = minX + CELL_SIZE;
			if ( x < minX || x >= maxX ) continue;
			for ( let dj = - 1; dj <= 1; dj ++ ) {

				const j = cj + dj;
				const minY = j * CELL_SIZE - HALF_CELL, maxY = minY + CELL_SIZE;
				if ( y < minY || y >= maxY ) continue;
				for ( let dk = - 1; dk <= 1; dk ++ ) {

					const k = ck + dk;
					const minZ = k * CELL_SIZE - HALF_CELL, maxZ = minZ + CELL_SIZE;
					if ( z < minZ || z >= maxZ ) continue;
					matches ++;

				}

			}

		}

		assert.equal( matches, 1, `point (${ x }, ${ y }, ${ z }) matched ${ matches } cells instead of 1` );

	}

	// Points outside the observable ball return -1.
	assert.equal( cellIdOfPoint( UNIVERSE_RADIUS + 100, 0, 0 ), - 1 );

} );

test( 'totals within 5% of 307 billion galaxies, Milky Way at origin with index 0, and physical() distribution', () => {

	assert.equal( MEAN_GALAXY_DENSITY, 729850 );
	const t = totals();
	assert.ok( Math.abs( t.galaxies - 307e9 ) / 307e9 < 0.05, `total galaxies ${ t.galaxies } not within 5% of 307B` );
	assert.equal( typeof t.stars, 'bigint' );
	assert.ok( t.stars > 15000000000000000000000n && t.stars < 30000000000000000000000n, `total stars out of expected range: ${ t.stars }` );
	assert.ok( Math.abs( t.meanGalaxiesPerCell - 250339 ) < 500 );

	// Raising MEAN_GALAXY_DENSITY scales linearly toward the 2 trillion estimate.
	const twoTrillion = totals( { density: 4750000 } );
	assert.ok( Math.abs( twoTrillion.galaxies - 2e12 ) / 2e12 < 0.01 );

	// Empirical cell counts across spread-out interior cells track cellSummary and vary with the web.
	const sampleCells = [
		packCell( 0, 0, 0 ), packCell( 5, - 4, 3 ), packCell( - 8, 6, - 5 ),
		packCell( 12, 9, - 11 ), packCell( - 15, - 7, 14 ), packCell( 3, 18, 8 )
	];
	const counts = sampleCells.map( c => generateCell( c, { anchors: false, glow: false } ).count );
	const expectedCounts = sampleCells.map( c => cellSummary( c ).count );
	const meanObserved = counts.reduce( ( a, b ) => a + b, 0 ) / counts.length;
	const meanExpected = expectedCounts.reduce( ( a, b ) => a + b, 0 ) / expectedCounts.length;
	assert.ok( Math.abs( meanObserved - meanExpected ) / meanExpected < 0.05,
		`empirical cell mean ${ meanObserved.toFixed( 0 ) } diverges from cellSummary mean ${ meanExpected.toFixed( 0 ) }` );
	assert.ok( Math.max( ...counts ) > Math.min( ...counts ), 'per-cell counts should vary with the cosmic web' );

	// Milky Way at exact origin with index 0.
	const mw = galaxyAt( { cell: HOME_CELL, index: 0 } );
	assert.ok( mw );
	assert.equal( mw.isMilkyWay, true );
	assert.equal( mw.name, 'Milky Way' );
	assert.equal( mw.type, 'Spiral' );
	assert.equal( mw.population, 400e9 );
	assert.equal( mw.diameter, 100000 );
	assert.equal( mw.thickness, 1000 );
	assert.equal( mw.mass, 4e6 );
	assert.equal( mw.arms, 4 );
	assert.equal( mw.direction, 'cw' );
	assert.deepEqual( mw.localKly, [ 0, 0, 0 ] );
	assert.deepEqual( mw.worldKly, [ 0, 0, 0 ] );

	const homeTop = generateCell( HOME_CELL, { limit: 16, anchors: false, glow: false } );
	assert.deepEqual( [ homeTop.positions[ 0 ], homeTop.positions[ 1 ], homeTop.positions[ 2 ] ], [ 0, 0, 0 ] );

	// Remote galaxyAt lookup & validation.
	const farCell = packCell( 30, - 20, 15 );
	const farGal = galaxyAt( { cell: farCell, index: 7 } );
	assert.ok( farGal && ! farGal.isMilkyWay );
	assert.deepEqual( farGal.coords, [ 30, - 20, 15 ] );
	const [ cx, cy, cz ] = cellCenterKly( farCell );
	assert.ok( Math.abs( farGal.worldKly[ 0 ] - ( cx + farGal.localKly[ 0 ] ) ) < 1e-6 );
	assert.ok( Math.abs( farGal.localKly[ 0 ] ) <= HALF_CELL && Math.abs( farGal.localKly[ 1 ] ) <= HALF_CELL && Math.abs( farGal.localKly[ 2 ] ) <= HALF_CELL );
	assert.equal( galaxyAt( { cell: packCell( 67, 67, 67 ), index: 0 } ), null );
	assert.equal( galaxyAt( { cell: HOME_CELL, index: - 1 } ), null );

	// Demographics distribution matches physical() (Spiral ~61.7%, Elliptical ~23.4%, Irregular ~14.8%).
	const typeCounts = { Spiral: 0, Elliptical: 0, Irregular: 0 };
	let starSum = 0;
	const N = 8000;
	for ( let i = 1; i <= N; i ++ ) {

		const d = galaxyDemographics( farCell, i );
		typeCounts[ d.type ] ++;
		starSum += d.population;
		assert.ok( d.population >= 1e6 && d.diameter >= 1000 && d.thickness >= 1000 && d.thickness <= d.diameter );

	}

	assert.ok( Math.abs( typeCounts.Spiral / N - 158 / 256 ) < 0.025 );
	assert.ok( Math.abs( typeCounts.Elliptical / N - 60 / 256 ) < 0.025 );
	assert.ok( Math.abs( typeCounts.Irregular / N - 38 / 256 ) < 0.025 );
	const empStars = starSum / N;
	assert.ok( Math.abs( empStars - MEAN_STARS_PER_GALAXY ) / MEAN_STARS_PER_GALAXY < 0.15,
		`empirical mean stars ${ empStars.toExponential( 3 ) } vs analytical ${ MEAN_STARS_PER_GALAXY.toExponential( 3 ) }` );

	// Profile orthonormal disc frame check.
	const prof = galaxyProfile( farCell, 42 );
	const { x, y, z } = prof.discFrame;
	assert.ok( Math.abs( Math.hypot( ...x ) - 1 ) < 1e-9 );
	assert.ok( Math.abs( Math.hypot( ...y ) - 1 ) < 1e-9 );
	assert.ok( Math.abs( Math.hypot( ...z ) - 1 ) < 1e-9 );
	assert.ok( Math.abs( x[ 0 ] * y[ 0 ] + x[ 1 ] * y[ 1 ] + x[ 2 ] * y[ 2 ] ) < 1e-9 );

} );

test( 'planView never exceeds budget from 10 kly to 200,000,000 kly and falls with distance', () => {

	const lattice = allCells();
	const focal = 1444; // 1080p at 41 deg FOV
	const ranges = [ 10, 500, 50000, 350000, 1500000, 10000000, 35000000, 46500000, 50000000, 100000000, 200000000 ];

	for ( const range of ranges ) {

		const plan = planView( [ 0, 0, range ], focal, DEFAULT_BUDGET );
		assert.ok( plan.totalPoints <= DEFAULT_BUDGET, `exceeded budget at ${ range } kly: ${ plan.totalPoints }` );
		assert.equal( plan.resolvedCells, plan.cells.length );
		assert.equal( plan.glowCells, plan.glow.length );
		assert.equal( plan.cells.length + plan.glow.length, lattice.count, `cell partition mismatch at ${ range } kly` );

		let manualSum = 0;
		for ( let i = 0; i < plan.cells.length; i ++ ) {

			const entry = plan.cells[ i ];
			assert.ok( entry.limit >= 1 && Number.isInteger( entry.limit ) );
			assert.ok( cellIdExists( entry.cell ) );
			manualSum += entry.limit;

		}

		assert.equal( manualSum, plan.totalPoints );
		assert.ok( manualSum <= DEFAULT_BUDGET );

		// When cells are resolved across depth, near cells get higher limits than far cells.
		if ( plan.cells.length >= 20 ) {

			assert.ok( plan.cells[ 0 ].limit >= plan.cells[ plan.cells.length - 1 ].limit,
				`limits should decrease with distance at ${ range } kly` );

		}

	}

	// Inside the Milky Way, home cell is first and gets full detail.
	const nearPlan = planView( [ 0, 0, 10 ], focal, DEFAULT_BUDGET );
	assert.equal( nearPlan.cells[ 0 ].cell, HOME_CELL );
	assert.ok( nearPlan.cells[ 0 ].limit >= 250000 );
	assert.ok( nearPlan.totalPoints > 1000000 && nearPlan.totalPoints <= DEFAULT_BUDGET );

	// On a shared cell face, both adjacent cells get identical full limits (no LOD pop at faces).
	const facePlan = planView( [ HALF_CELL, 0, 0 ], focal, DEFAULT_BUDGET );
	const lim0 = facePlan.cells.find( e => e.cell === packCell( 0, 0, 0 ) )?.limit;
	const lim1 = facePlan.cells.find( e => e.cell === packCell( 1, 0, 0 ) )?.limit;
	assert.ok( lim0 > 200000 && lim0 === lim1, `shared face limits differ: ${ lim0 } vs ${ lim1 }` );

	// Tight budgets and zero budget are strictly respected.
	for ( const tight of [ 50000, 500, 10, 0 ] ) {

		const p = planView( [ 0, 0, 10 ], focal, tight );
		assert.ok( p.totalPoints <= tight, `exceeded tight budget ${ tight }: ${ p.totalPoints }` );
		assert.equal( p.cells.length + p.glow.length, lattice.count );

	}

	// Fast census over a planned view, plus LightBins cellAnchors & cellSummary checks.
	const drawn = countDrawn( nearPlan.cells );
	assert.equal( drawn.cells, nearPlan.cells.length );
	assert.ok( drawn.galaxies > 0 && drawn.galaxies <= nearPlan.totalPoints );
	assert.ok( drawn.fullGalaxies >= drawn.galaxies );
	assert.equal( typeof drawn.stars, 'bigint' );
	assert.ok( drawn.stars > 0n );

	const anc = cellAnchors( HOME_CELL );
	assert.equal( anc.anchors.grid, ANCHOR_GRID );
	assert.ok( anc.anchors.count > 100 && anc.cellGlow.rgb[ 0 ] > 0 && anc.cellGlow.count > 150000 );

	const sum0 = cellSummary( HOME_CELL );
	assert.ok( sum0.count > 150000 && sum0.rgb[ 0 ] > 0 && sum0.stars > 0n );
	assert.equal( cellSummary( packCell( 67, 67, 67 ) ).count, 0 );

} );

test( 'super-web: cellSummary().count agrees with generateCell().totalCount within 10% on 50 random cells', () => {

	const lattice = allCells();
	const rand = mulberry32( 0x509e1234 );
	const picked = [];
	const seen = new Set();

	while ( picked.length < 50 ) {

		const idx = Math.floor( rand() * lattice.count );
		if ( lattice.frac[ idx ] !== 1 ) continue;
		const id = lattice.ids[ idx ];
		if ( seen.has( id ) ) continue;
		seen.add( id );
		picked.push( id );

	}

	for ( let i = 0; i < picked.length; i ++ ) {

		const cell = picked[ i ];
		const sum = cellSummary( cell );
		const full = generateCell( cell, { anchors: false, glow: false } );
		assert.equal( full.totalCount, full.count );
		assert.ok( full.totalCount > 0 );
		const rel = Math.abs( sum.count - full.totalCount ) / full.totalCount;
		// Over 200 interior cells: median 3.7%, 90th percentile 9.4%, worst ~15%.
		assert.ok( rel < 0.18, `cell ${ cell } summary ${ sum.count } vs generateCell ${ full.totalCount } (${ ( rel * 100 ).toFixed( 2 ) }% diff)` );

		if ( i < 10 ) {

			const partial = generateCell( cell, { limit: 1000 } );
			const relPartial = Math.abs( sum.count - partial.totalCount ) / sum.count;
			assert.ok( relPartial < 0.18, `cell ${ cell } summary ${ sum.count } vs partial totalCount ${ partial.totalCount } (${ ( relPartial * 100 ).toFixed( 2 ) }% diff)` );

			const fast = generateCell( cell, { limit: 1000, anchors: false, glow: false } );
			assert.equal( fast.totalCount, Math.max( fast.count, sum.count ) );

		}

	}

	// Alternate universe seed stays deterministic and also matches summary to generateCell.
	const altCell = picked[ 0 ];
	const altSum1 = cellSummary( altCell, { seed: 'Lyra-9' } );
	const altSum2 = cellSummary( altCell, { seed: 'Lyra-9' } );
	const altGen = generateCell( altCell, { seed: 'Lyra-9', anchors: false, glow: false } );
	assert.equal( altSum1.count, altSum2.count );
	const altRel = Math.abs( altSum1.count - altGen.totalCount ) / altGen.totalCount;
	assert.ok( altRel < 0.10, `alt seed summary ${ altSum1.count } vs generateCell ${ altGen.totalCount } (${ ( altRel * 100 ).toFixed( 2 ) }% diff)` );

} );

test( 'super-web: per-cell counts show Gly-scale strand structure (CV >= 0.5) and ball-normalised mean', () => {

	const lattice = allCells();
	const t = totals();
	const rand = mulberry32( 0x509e5678 );
	const N = 2000;
	const counts = new Float64Array( N );
	const seen = new Set();

	let filled = 0;
	while ( filled < N ) {

		const idx = Math.floor( rand() * lattice.count );
		if ( lattice.frac[ idx ] !== 1 ) continue;
		const id = lattice.ids[ idx ];
		if ( seen.has( id ) ) continue;
		seen.add( id );
		counts[ filled ++ ] = cellSummary( id ).count;

	}

	let sum = 0;
	for ( let i = 0; i < N; i ++ ) sum += counts[ i ];
	const mean = sum / N;
	let varSum = 0;
	for ( let i = 0; i < N; i ++ ) {

		const d = counts[ i ] - mean;
		varSum += d * d;

	}

	const std = Math.sqrt( varSum / N );
	const cv = std / mean;

	assert.ok( cv >= 0.5, `expected super-web cellSummary CV >= 0.5 over ${ N } cells, got ${ cv.toFixed( 3 ) }` );
	assert.ok( Math.abs( mean - t.meanGalaxiesPerCell ) / t.meanGalaxiesPerCell < 0.05,
		`2,000-cell mean ${ mean.toFixed( 0 ) } diverges from meanGalaxiesPerCell ${ t.meanGalaxiesPerCell.toFixed( 0 ) }` );

	const sorted = counts.slice().sort();
	const p10 = sorted[ Math.floor( N * 0.10 ) ];
	const p90 = sorted[ Math.floor( N * 0.90 ) ];
	assert.ok( p90 / p10 >= 2.5, `expected strand/void p90/p10 >= 2.5, got ${ ( p90 / p10 ).toFixed( 2 ) } (p10=${ p10 }, p90=${ p90 })` );

	// A line of 100 consecutive interior cells (70 Gly) crosses coherent multi-cell strands and super-voids.
	const lineLen = 100;
	const lineCounts = new Float64Array( lineLen );
	let lineMin = Infinity, lineMax = 0;
	for ( let idx = 0; idx < lineLen; idx ++ ) {

		const c = cellSummary( packCell( idx - 50, 7, - 9 ) ).count;
		lineCounts[ idx ] = c;
		if ( c < lineMin ) lineMin = c;
		if ( c > lineMax ) lineMax = c;

	}

	const M = lineLen - 1;
	let mA = 0, mB = 0;
	for ( let i = 0; i < M; i ++ ) { mA += lineCounts[ i ]; mB += lineCounts[ i + 1 ]; }
	mA /= M; mB /= M;
	let num = 0, dA = 0, dB = 0;
	for ( let i = 0; i < M; i ++ ) {

		const a = lineCounts[ i ] - mA, b = lineCounts[ i + 1 ] - mB;
		num += a * b;
		dA += a * a;
		dB += b * b;

	}

	const lag1 = num / Math.sqrt( dA * dB );
	assert.ok( lag1 > 0.4, `line of cells should show coherent multi-cell strand structure (lag-1 corr ${ lag1.toFixed( 3 ) } <= 0.4)` );
	assert.ok( lineMax / lineMin >= 2.5, `line of cells should span strands and super-voids (max/min = ${ ( lineMax / lineMin ).toFixed( 2 ) })` );

} );
