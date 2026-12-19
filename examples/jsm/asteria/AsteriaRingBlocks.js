// The inside of a ring: blocks of ice from pebbles to the size of a house.
//
// From afar AsteriaCloudTops draws a ring as one sheet. Up close the same
// table of material decides how much ice each patch holds. The ring is cut
// into cells that stay fixed to it, one grid for each octave of block size.
// A cell's seed decides whether it holds a block and what that block is like,
// so the same block is there whenever the pilot comes back.
//
// Sizes run as the inverse cube, so every octave holds the same share of the
// ring's optical depth and the same number of blocks per cell. Grains too small
// to draw keep a share of their own, left to the sheet.
//
// This file is plain arithmetic and runs anywhere. AsteriaRingField repeats
// the same steps on the GPU and draws them.
import { RING_INNER, RING_OUTER, RING_SAMPLES, turbulence } from './AsteriaGasGiant.js';

const { PI, abs, cos, exp, floor, hypot, imul, log, max, min, round, sin, sqrt } = Math;
const TAU = 2 * PI;

/** Octaves of block size, the smallest block across in metres, and cells along the side of a tile. */
export const OCTAVES = 7, SMALLEST = 0.2, TILE = 16;
/** Share of the optical depth in grains too small to draw. Past CAP a ring is opaque, so more ice adds nothing. */
export const DUST = 0.3, CAP = 2.5;
// The mean shadow of one block, per square of the smallest size in its octave.
const AREA = PI / 4 * 8 * Math.LN2 / 3;
/** Side of a cell per smallest block size. At CAP every cell holds a block. */
export const SPACING = sqrt( AREA * OCTAVES / ( ( 1 - DUST ) * CAP ) );
/** Tumbling and drifting repeat after this many seconds, so a float clock keeps its digits. */
export const PERIOD = 8192;
/** Distinct block shapes, and the scale height in metres of the layer that shades the blocks. */
export const SHAPES = 8, LAYER = 10;
/** Share of blocks in the thin core at the plane, and its height against the halo's. */
export const CORE = 0.65, THIN = 0.3;

const smooth = ( x, a, b ) => {

	const t = min( 1, max( 0, ( x - a ) / ( b - a ) ) );
	return t * t * ( 3 - 2 * t );

};

/** Sizes in metres for one octave: smallest block, cell, tile, scale height, drift. */
export function octave( k ) {

	const size = SMALLEST * 2 ** k, cell = size * SPACING;
	// Small grains are stirred higher out of the plane than big blocks.
	const height = 9 * 2 ** ( 0.3 * ( OCTAVES - 1 - k ) );
	return { size, cell, tile: cell * TILE, height, drift: 0.22 * cell, rise: 0.06 * min( cell, height ) };

}

/** A 32-bit hash. The shader runs the same steps on the same integers. */
export function hash( v ) {

	const s = ( imul( v, 747796405 ) + 2891336453 ) >>> 0;
	const w = imul( ( s >>> ( ( s >>> 28 ) + 4 ) ) ^ s, 277803737 ) >>> 0;
	return ( ( w >>> 22 ) ^ w ) >>> 0;

}

export const cellKey = ( seed, k, band, index, cell ) => hash( ( seed ^ hash( ( k ^ hash( ( band ^ hash( ( index ^ hash( cell ) ) >>> 0 ) ) >>> 0 ) ) >>> 0 ) ) >>> 0 );

/** The nth number from 0 to 1 drawn from a key, exact in 32-bit floats. */
export const random = ( key, n ) => ( hash( ( key + n ) >>> 0 ) >>> 8 ) / 16777216;

/** The ring table at a radius in planet radii: blocked share, brightness, warmth and dust. */
export function sampleRing( table, r ) {

	const x = ( r - RING_INNER ) / ( RING_OUTER - RING_INNER ) * RING_SAMPLES - 0.5;
	const i = floor( x ), f = x - i;
	const a = min( RING_SAMPLES - 1, max( 0, i ) ) * 4, b = min( RING_SAMPLES - 1, max( 0, i + 1 ) ) * 4;
	return [ 0, 1, 2, 3 ].map( c => table[ a + c ] + ( table[ b + c ] - table[ a + c ] ) * f );

}

/** Where a ring's material begins and ends, in planet radii, from its table. Both 0 if it has none. */
export function ringExtent( table ) {

	let inner = Infinity, outer = - Infinity;
	for ( let i = 0; i < RING_SAMPLES; i ++ ) {

		if ( table[ i * 4 ] <= 0.0005 ) continue;
		const r = RING_INNER + ( i + 0.5 ) / RING_SAMPLES * ( RING_OUTER - RING_INNER );
		inner = min( inner, r );
		outer = max( outer, r );

	}

	return inner < outer ? { inner, outer } : { inner: 0, outer: 0 };

}

/** Optical depth straight through, from the share of light blocked. */
export const depthOf = blocked => max( 0, - log( max( 1e-4, 1 - blocked ) ) );

// The sheet adds grooves too fine for its table once it is near: the table
// itself again, 23.7 times narrower and averaged over four samples. GROOVES
// entries, one per four of the table.
export const GROOVES = RING_SAMPLES / 4, NARROW = 23.7;
const grooved = new WeakMap();
export function grooves( table ) {

	let list = grooved.get( table );
	if ( ! list ) {

		list = Float32Array.from( { length: GROOVES }, ( _, i ) => ( table[ i * 16 ] + table[ i * 16 + 4 ] + table[ i * 16 + 8 ] + table[ i * 16 + 12 ] ) / 4 );
		grooved.set( table, list );

	}

	return list;

}

/** Optical depth at a radius in planet radii, with the grooves the sheet shows up close, and the share of fine dust. */
export function depthAt( table, r ) {

	const [ blocked, , , dust ] = sampleRing( table, r ), list = grooves( table );
	const u = ( r - RING_INNER ) / ( RING_OUTER - RING_INNER ) * NARROW, x = ( u - floor( u ) ) * GROOVES - 0.5;
	const i = floor( x ), f = x - i, a = list[ min( GROOVES - 1, max( 0, i ) ) ], b = list[ min( GROOVES - 1, max( 0, i + 1 ) ) ];
	return { depth: depthOf( blocked ) * ( 1 + 1.1 * ( a + ( b - a ) * f - 0.4 ) ), dust };

}

/** Chance that a cell at this radius, in planet radii, holds a block. Fine dust is never a block. */
export function fill( table, r ) {

	const { depth, dust } = depthAt( table, r );
	return min( depth, CAP ) / CAP * ( 1 - dust );

}

/**
 * The tile of octave k around a point in the ring plane: r in metres from the
 * centre of the planet, angle in radians. Tiles run in bands of equal width,
 * each band cut into as many tiles as fit around it.
 */
export function tileAt( k, r, angle ) {

	const { tile } = octave( k );
	const band = floor( r / tile ), radius = ( band + 0.5 ) * tile;
	const count = max( 1, floor( TAU * radius / tile ) );
	const index = ( ( floor( angle / TAU * count ) % count ) + count ) % count;
	return tileOf( k, band, index );

}

/** One tile by its band and index: centre radius and angle, tiles around, and width along the ring. */
export function tileOf( k, band, index ) {

	const { tile } = octave( k );
	const radius = ( band + 0.5 ) * tile, count = max( 1, floor( TAU * radius / tile ) );
	index = ( ( index % count ) + count ) % count;
	return { k, band, index, count, radius, angle: TAU * ( index + 0.5 ) / count, arc: TAU * radius / count };

}

/** Most a band of tiles can hold, so empty gaps are skipped. metres: planet radius in metres. */
export function bandFill( table, k, band, metres ) {

	const { cell, tile } = octave( k );
	const centre = ( band + 0.5 ) * tile, first = ( centre - ( TILE / 2 - 0.5 ) * cell ) / metres, last = ( centre + ( TILE / 2 - 0.5 ) * cell ) / metres;
	let most = max( fill( table, first ), fill( table, last ) );
	// The table is linear between samples, so its peaks lie on them.
	const step = ( RING_OUTER - RING_INNER ) / RING_SAMPLES;
	for ( let r = RING_INNER + ( floor( ( first - RING_INNER ) / step - 0.5 ) + 1.5 ) * step; r < last; r += step ) most = max( most, fill( table, r ) );
	return most;

}

/**
 * The block in one cell of a tile, or null if the cell is empty. u runs out
 * from the planet, v along the ring and y up from the plane, in metres from
 * the centre of the tile. time in seconds.
 */
export function blockAt( seed, tile, cell, table, metres, time = 0 ) {

	const { k, band, index, radius, arc } = tile;
	const o = octave( k ), key = cellKey( seed, k, band, index, cell );
	const ci = cell & 15, cj = cell >>> 4;
	const at = ( radius + ( ci + 0.5 - TILE / 2 ) * o.cell ) / metres;
	if ( random( key, 1 ) >= fill( table, at ) ) return null;
	const phase = ( time % PERIOD ) / PERIOD;
	const m = 8 + floor( 24 * random( key, 14 ) );
	const u = ( ci + random( key, 2 ) - TILE / 2 ) * o.cell + o.drift * sin( TAU * ( m * phase + random( key, 11 ) ) );
	const v = ( cj + random( key, 3 ) - TILE / 2 ) * arc / TILE + o.drift * sin( TAU * ( ( m + 5 ) * phase + random( key, 12 ) ) );
	// Most blocks lie in a thin core at the plane, the rest in a halo above and below.
	const lift = random( key, 5 ), side = lift >= 0.5 ? 1 : - 1, height = random( key, 18 ) < CORE ? THIN * o.height : o.height;
	const y = side * height * - log( 1 - 0.9975 * ( ( lift * 2 ) % 1 ) ) + o.rise * sin( TAU * ( ( m + 2 ) * phase + random( key, 13 ) ) );
	const size = o.size / sqrt( 1 - 0.75 * random( key, 4 ) );
	return { key, u, v, y, size, shape: floor( random( key, 6 ) * SHAPES ), turn: turnOf( key, size, phase ) };

}

/** A block's tumble at a phase of the period, as a quaternion x, y, z, w. */
export function turnOf( key, size, phase ) {

	const z = 2 * random( key, 7 ) - 1, around = TAU * random( key, 8 ), ring = sqrt( max( 0, 1 - z * z ) );
	// Whole turns per period keep the motion seamless where the clock wraps.
	const turns = max( 1, round( ( 0.012 + 0.05 * random( key, 10 ) ) / sqrt( max( size, 0.2 ) ) * PERIOD / TAU ) );
	const half = PI * ( random( key, 9 ) + turns * phase ), s = sin( half );
	return [ ring * cos( around ) * s, z * s, ring * sin( around ) * s, cos( half ) ];

}

/** Share of the ring's material below height y in metres, through a layer of scale height LAYER. */
export const column = y => y < 0 ? 0.5 * exp( y / LAYER ) : 1 - 0.5 * exp( - y / LAYER );

/**
 * Share of their nominal optical depth that the blocks drawn really cover:
 * some are skipped as hidden, some cleared from round the ship, and they
 * clump. The sheet keeps the rest, so a dense ring never shows stars through.
 */
export const DELIVERED = 0.7;

/**
 * Share of the ring's optical depth the blocks stand for, as seen from
 * distance d with octave k reaching out to reach * 2^k, where dust is the
 * table's share of fine dust.
 */
export function resolved( d, reach, dust = 0 ) {

	let sum = 0;
	for ( let k = 0; k < OCTAVES; k ++ ) {

		const far = reach * 2 ** k, keep = 1 - smooth( d, 0.55 * far, far );
		sum += keep * keep;

	}

	return sum * ( 1 - DUST ) * ( 1 - dust ) / OCTAVES;

}

/**
 * Smooth noise that tiles, four channels of it, for the grain of the ice: a
 * volume of size³ texels in RGBA bytes with cells lattice cells along a side.
 */
export function iceNoise( size = 64, cells = 8 ) {

	return finish( noising( size, cells ) );

}

/** iceNoise a few slices at a time: yields between them, returns the volume. */
export function* noising( size = 64, cells = 8 ) {

	const data = new Uint8Array( size ** 3 * 4 ), step = size / cells;
	const corner = ( x, y, z, c ) => ( hash( ( imul( x % cells, 73856093 ) ^ imul( y % cells, 19349663 ) ^ imul( z % cells, 83492791 ) ^ imul( c + 1, 0x5bd1e995 ) ) >>> 0 ) >>> 8 ) / 16777216;
	const ease = f => f * f * f * ( f * ( f * 6 - 15 ) + 10 );
	for ( let k = 0, o = 0; k < size; k ++ ) for ( let j = 0; j < size; j ++ ) for ( let i = 0; i < size; i ++, o += 4 ) {

		if ( i === 0 && j % 32 === 0 ) yield;
		const x = floor( i / step ), y = floor( j / step ), z = floor( k / step );
		const u = ease( i % step / step ), v = ease( j % step / step ), w = ease( k % step / step );
		for ( let c = 0; c < 4; c ++ ) {

			const at = ( a, b, d ) => corner( x + a, y + b, z + d, c );
			const lerp = ( a, b, t ) => a + ( b - a ) * t;
			const value = lerp( lerp( lerp( at( 0, 0, 0 ), at( 1, 0, 0 ), u ), lerp( at( 0, 1, 0 ), at( 1, 1, 0 ), u ), v ), lerp( lerp( at( 0, 0, 1 ), at( 1, 0, 1 ), u ), lerp( at( 0, 1, 1 ), at( 1, 1, 1 ), u ), v ), w );
			data[ o + c ] = round( 255 * value );

		}

	}

	return data;

}

// Unit spheres at rising detail: an octahedron, then an icosahedron split up to five times.
function octahedron() {

	const positions = [ 1, 0, 0, - 1, 0, 0, 0, 1, 0, 0, - 1, 0, 0, 0, 1, 0, 0, - 1 ];
	const index = [ 0, 2, 4, 0, 4, 3, 0, 3, 5, 0, 5, 2, 1, 4, 2, 1, 3, 4, 1, 5, 3, 1, 2, 5 ];
	return { positions, index };

}

function icosahedron() {

	const t = ( 1 + sqrt( 5 ) ) / 2, l = hypot( 1, t );
	const positions = [ - 1, t, 0, 1, t, 0, - 1, - t, 0, 1, - t, 0, 0, - 1, t, 0, 1, t, 0, - 1, - t, 0, 1, - t, t, 0, - 1, t, 0, 1, - t, 0, - 1, - t, 0, 1 ].map( c => c / l );
	const index = [ 0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1 ];
	return { positions, index };

}

function subdivide( { positions, index } ) {

	const p = positions.slice(), next = [], middle = new Map();
	const mid = ( a, b ) => {

		const key = a < b ? a * 65536 + b : b * 65536 + a;
		if ( middle.has( key ) ) return middle.get( key );
		const x = p[ a * 3 ] + p[ b * 3 ], y = p[ a * 3 + 1 ] + p[ b * 3 + 1 ], z = p[ a * 3 + 2 ] + p[ b * 3 + 2 ], l = hypot( x, y, z );
		p.push( x / l, y / l, z / l );
		middle.set( key, p.length / 3 - 1 );
		return p.length / 3 - 1;

	};

	for ( let i = 0; i < index.length; i += 3 ) {

		const [ a, b, c ] = [ index[ i ], index[ i + 1 ], index[ i + 2 ] ], ab = mid( a, b ), bc = mid( b, c ), ca = mid( c, a );
		next.push( a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca );

	}

	return { positions: p, index: next };

}

/** Meshes for each level of detail, coarsest first, as unit directions and triangles: up to 20,480 of them. */
export function spheres() {

	const levels = [ octahedron() ];
	let ico = icosahedron();
	levels.push( ico );
	for ( let i = 0; i < 5; i ++ ) levels.push( ico = subdivide( ico ) );
	return levels.map( ( { positions, index } ) => ( { positions: Float32Array.from( positions ), index: Uint16Array.from( index ), count: positions.length / 3 } ) );

}

// One block: an ellipsoid of lumpy frost with flat faces where it broke apart.
function carve( n ) {

	const draw = i => random( hash( 0x51ab0 + n * 977 ), i ), salt = hash( 0x7c3 + n ) | 0;
	const axes = [ 1, 0.62 + 0.3 * draw( 1 ), 0.42 + 0.3 * draw( 2 ) ];
	const unit = ( a, b ) => {

		const z = 2 * a - 1, r = sqrt( 1 - z * z ), t = TAU * b;
		return [ r * cos( t ), z, r * sin( t ) ];

	};

	// A random frame for the ellipsoid, from three unit vectors.
	const x = unit( draw( 3 ), draw( 4 ) ), side = unit( draw( 5 ), draw( 6 ) );
	const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
	const cross = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];
	const normal = a => {

		const l = hypot( ...a );
		return a.map( c => c / l );

	};

	const z = normal( cross( x, side ) ), y = cross( z, x );
	const ellipse = d => 1 / hypot( dot( d, x ) / axes[ 0 ], dot( d, y ) / axes[ 1 ], dot( d, z ) / axes[ 2 ] );
	// Large faces where the block split, then small chips knocked off its
	// edges and corners. A chip is a shallow cut close to the surface.
	const cuts = Array.from( { length: 2 + floor( 5 * draw( 7 ) ) }, ( _, c ) => {

		const towards = unit( draw( 10 + c * 3 ), draw( 11 + c * 3 ) );
		return { towards, depth: ( 0.45 + 0.37 * draw( 12 + c * 3 ) ) * ellipse( towards ) };

	} );
	// A chip sits on the rim of a face: its plane leans halfway between the
	// face and the side of the block there, and takes off the corner.
	const chips = Array.from( { length: 5 + floor( 8 * draw( 8 ) ) }, ( _, c ) => {

		const face = cuts[ c % cuts.length ].towards, depth = cuts[ c % cuts.length ].depth;
		const across = normal( cross( face, abs( face[ 1 ] ) < 0.9 ? [ 0, 1, 0 ] : [ 1, 0, 0 ] ) ), round = normal( cross( face, across ) );
		const t = TAU * draw( 60 + c * 3 ), lean = Math.acos( min( 0.98, depth / ( 1.15 * ellipse( face ) ) ) );
		const rim = [ 0, 1, 2 ].map( i => face[ i ] * cos( lean ) + ( across[ i ] * cos( t ) + round[ i ] * sin( t ) ) * sin( lean ) );
		const towards = normal( face.map( ( f, i ) => f + rim[ i ] ) );
		const edge = rim.map( c => c * depth / max( 0.05, dot( rim, face ) ) );
		return { towards, depth: ( 0.93 + 0.05 * draw( 61 + c * 3 ) ) * dot( edge, towards ) };

	} );

	function body( d ) {

		const lump = 0.15 * turbulence( d[ 0 ] * 1.4, d[ 1 ] * 1.4, d[ 2 ] * 1.4, salt ) + 0.07 * turbulence( d[ 0 ] * 3.3, d[ 1 ] * 3.3, d[ 2 ] * 3.3, salt + 1 ) +
			0.03 * turbulence( d[ 0 ] * 7.5, d[ 1 ] * 7.5, d[ 2 ] * 7.5, salt + 2 );
		return ellipse( d ) * ( 1 + lump );

	}

	function cut( d ) {

		let r = Infinity;
		for ( const { towards, depth } of cuts ) {

			const along = dot( d, towards );
			if ( along > 0.02 ) r = min( r, depth / along );

		}

		return r;

	}

	// The faces where the block split, chipped where they meet the frost.
	function split( d ) {

		let r = cut( d );
		for ( const { towards, depth } of chips ) {

			const along = dot( d, towards );
			if ( along > 0.05 ) r = min( r, depth / along );

		}

		return r;

	}

	// A barely rounded edge where two surfaces meet, so fractures stay sharp.
	const radius = d => {

		const a = body( d ), b = split( d ), k = 0.008;
		if ( b === Infinity ) return a;
		const h = max( 0, min( 1, 0.5 + 0.5 * ( b - a ) / k ) );
		return b + ( a - b ) * h - k * h * ( 1 - h );

	};

	// Fresh faces are blue ice, frost elsewhere. inner: how far a point lies
	// inside its face, so the ice can be thin and pale at the edge, deep within.
	const fracture = d => smooth( body( d ) - split( d ), - 0.003, 0.012 );
	const inner = d => smooth( body( d ) - split( d ), 0.01, 0.16 );
	return { radius, fracture, inner };

}

/**
 * Shapes for every level of detail, sampled from the same surfaces so the
 * levels agree. Each vertex of each shape holds a normal and radius, then
 * whether its frost has broken away, how hollow it lies, and how far inside
 * a broken face it is. A block is one
 * across, measured as twice its root mean square radius.
 */
export function blockShapes( levels = spheres() ) {

	return finish( shaping( levels ) );

}

// Runs a stepwise build to its end.
function finish( steps ) {

	let step = steps.next();
	while ( ! step.done ) step = steps.next();
	return step.value;

}

/** blockShapes a few hundred vertices at a time: yields between them, returns the shapes. */
export function* shaping( levels = spheres() ) {

	const shapes = Array.from( { length: SHAPES }, ( _, n ) => carve( n ) );
	const finest = levels.at( - 1 );
	const scales = [];
	for ( const { radius } of shapes ) {

		let sum = 0;
		for ( let i = 0; i < finest.count; i ++ ) {

			if ( i % 640 === 639 ) yield;
			sum += radius( [ finest.positions[ i * 3 ], finest.positions[ i * 3 + 1 ], finest.positions[ i * 3 + 2 ] ] ) ** 2;

		}

		scales.push( 0.5 / sqrt( sum / finest.count ) );

	}
	const total = levels.reduce( ( sum, level ) => sum + level.count, 0 );
	const data = new Float32Array( SHAPES * total * 8 );
	const offsets = [];
	let base = 0;
	for ( const level of levels ) {

		offsets.push( base );
		for ( let s = 0; s < SHAPES; s ++ ) {

			const { radius, fracture, inner } = shapes[ s ], scale = scales[ s ];
			for ( let i = 0; i < level.count; i ++ ) {

				if ( i % 384 === 383 ) yield;
				const d = [ level.positions[ i * 3 ], level.positions[ i * 3 + 1 ], level.positions[ i * 3 + 2 ] ];
				const r = radius( d );
				// Two directions across the surface at this point.
				const a = abs( d[ 1 ] ) < 0.9 ? [ 0, 1, 0 ] : [ 1, 0, 0 ];
				const t1 = [ a[ 1 ] * d[ 2 ] - a[ 2 ] * d[ 1 ], a[ 2 ] * d[ 0 ] - a[ 0 ] * d[ 2 ], a[ 0 ] * d[ 1 ] - a[ 1 ] * d[ 0 ] ];
				const l1 = hypot( ...t1 );
				for ( let c = 0; c < 3; c ++ ) t1[ c ] /= l1;
				const t2 = [ d[ 1 ] * t1[ 2 ] - d[ 2 ] * t1[ 1 ], d[ 2 ] * t1[ 0 ] - d[ 0 ] * t1[ 2 ], d[ 0 ] * t1[ 1 ] - d[ 1 ] * t1[ 0 ] ];
				const point = ( e1, e2 ) => {

					const q = [ 0, 1, 2 ].map( c => d[ c ] + e1 * t1[ c ] + e2 * t2[ c ] ), l = hypot( ...q );
					const rq = radius( q.map( c => c / l ) );
					return q.map( c => c / l * rq );

				};

				const e = 0.004, p1 = point( e, 0 ), m1 = point( - e, 0 ), p2 = point( 0, e ), m2 = point( 0, - e );
				const du = [ 0, 1, 2 ].map( c => p1[ c ] - m1[ c ] ), dv = [ 0, 1, 2 ].map( c => p2[ c ] - m2[ c ] );
				let n = [ du[ 1 ] * dv[ 2 ] - du[ 2 ] * dv[ 1 ], du[ 2 ] * dv[ 0 ] - du[ 0 ] * dv[ 2 ], du[ 0 ] * dv[ 1 ] - du[ 1 ] * dv[ 0 ] ];
				const ln = hypot( ...n ) || 1;
				n = n.map( c => c / ln );
				if ( n[ 0 ] * d[ 0 ] + n[ 1 ] * d[ 1 ] + n[ 2 ] * d[ 2 ] < 0 ) n = n.map( c => - c );
				// Hollows lie below the surface around them.
				let around = 0;
				for ( let j = 0; j < 6; j ++ ) {

					const q = point( 0.14 * cos( j * PI / 3 ), 0.14 * sin( j * PI / 3 ) );
					around += hypot( ...q ) / 6;

				}

				const o = ( base + s * level.count + i ) * 8;
				data.set( [ n[ 0 ], n[ 1 ], n[ 2 ], r * scale, fracture( d ), min( 1, max( 0, ( around - r ) / ( 0.05 * r ) ) ), inner( d ), 0 ], o );

			}

		}

		base += SHAPES * level.count;

	}

	return { levels, data, offsets };

}
