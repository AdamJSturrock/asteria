// Seamless 93-billion-light-year model universe. Plain numbers and typed
// arrays, no DOM and no three.js, so Node can test it and workers can stream
// cells directly.
//
// Units throughout are comoving thousands of light-years (kly) today:
//   UNIVERSE_RADIUS = 46,500,000 kly (46.5 Gly radius, 93 Gly across)
//   CELL_SIZE       =    700,000 kly (0.7 Gly cube side)
//
// Structure (cluster nodes, filaments, walls, voids) is the geometric dual of
// a rotated, globally jittered Body-Centered Cubic (BCC) tetrahedral honeycomb
// passed through a continuous two-octave warp. Every feature is keyed strictly
// by global lattice coordinates so filaments and clusters continue without
// seams across cell faces. Within each cell, galaxies are ordered brightest
// first with an exact prefix property, paired with LightBins-style anchor and
// cell glow for unresolved light conservation.

export const UNIVERSE_RADIUS = 46500000;
export const CELL_SIZE = 700000;
export const HALF_CELL = CELL_SIZE / 2;
export const MAX_CELL_COORD = 67;
export const HOME_CELL = 0;

// Mean comoving galaxy density in galaxies per cubic billion light-years.
// Today's 350,000 kly ball holds 131,073 galaxies (~729,850 / Gly^3), giving
// ~250,339 per full 0.7 Gly cell and ~307.4 billion across the 93 Gly ball.
// Raise this single constant (~4,750,000) to scale toward the 2 trillion estimate.
export const MEAN_GALAXY_DENSITY = 729850;
export const DEFAULT_BUDGET = 4000000;
export const ANCHOR_GRID = 8;

const UNIVERSE_RADIUS_SQ = UNIVERSE_RADIUS * UNIVERSE_RADIUS; // 2.16225e15 < 2^53 (exact)
const INV_HALF_CELL = 1 / HALF_CELL;
const INV_2P32 = 1 / 4294967296;
const TWO_PI = Math.PI * 2;
const COORD_MIN = - 128;
const COORD_MAX = 127;

// Global BCC void lattice: half-step h = 64,000 kly, full step S = 128,000 kly.
// Two voids per S^3 gives 953.7 voids / Gly^3 (cosmicWeb's ball is ~973 / Gly^3).
const WEB_HALF_STEP = 64000;
const WEB_STEP = WEB_HALF_STEP * 2;
const WEB_CELL_VOL_GLY3 = ( WEB_STEP / 1e6 ) ** 3;
const VOID_JITTER = 0.38 * WEB_HALF_STEP;
const NODE_JITTER = 0.24 * WEB_HALF_STEP;
const EDGE_BASE_LEN = Math.SQRT1_2 * WEB_HALF_STEP;
const EDGE_EFF_LEN = 1.082 * EDGE_BASE_LEN;
const WALL_AREA_EFF = 14.06 * WEB_HALF_STEP * WEB_HALF_STEP;
const MAX_WARP = 14700;
const BCC_PAD = 220000;
const HOME_EXCLUSION_SQ = 700 * 700;
const HEAP_THRESHOLD = 16384;
const RANK_SCALE = 349525; // floor( 3.0 * 349525 ) = 1,048,575 = 0xfffff (20 bits)

// Exact expectations of cosmicWeb feature weights (see docs/seamless-universe.md).
const MEAN_NODE_MASS_SQ = 0.2254;
const MEAN_EDGE_STRENGTH = 0.335 * ( 2.74 / 3 );
const MEAN_WALL_OPACITY = 1 / 3;

// Linearly interpolated 4096-entry sine lookup table for fast, exact global warp.
const SIN_BITS = 12;
const SIN_SIZE = 1 << SIN_BITS;
const SIN_MASK = SIN_SIZE - 1;
const SIN_SCALE = SIN_SIZE / TWO_PI;
const SIN_LUT = new Float32Array( SIN_SIZE + 1 );
for ( let i = 0; i <= SIN_SIZE; i ++ ) SIN_LUT[ i ] = Math.sin( i * TWO_PI / SIN_SIZE );

function fastSin( x ) {

	const t = x * SIN_SCALE;
	const i0 = Math.floor( t );
	const f = t - i0;
	const idx = i0 & SIN_MASK;
	return SIN_LUT[ idx ] + f * ( SIN_LUT[ idx + 1 ] - SIN_LUT[ idx ] );

}

// Fixed non-axis-aligned orthonormal rotation separating the BCC feature
// lattice from the cubic cell faces and camera axes.
const [ R00, R01, R02, R10, R11, R12, R20, R21, R22 ] = ( () => {

	const qx = 0.37, qy = 0.49, qz = 0.29, qw = 0.73;
	const inv = 1 / Math.hypot( qx, qy, qz, qw );
	const x = qx * inv, y = qy * inv, z = qz * inv, w = qw * inv;
	return [
		1 - 2 * ( y * y + z * z ), 2 * ( x * y - w * z ), 2 * ( x * z + w * y ),
		2 * ( x * y + w * z ), 1 - 2 * ( x * x + z * z ), 2 * ( y * z - w * x ),
		2 * ( x * z - w * y ), 2 * ( y * z + w * x ), 1 - 2 * ( x * x + y * y )
	];

} )();

// Rotated AABB extent factors for transforming a world cube into BCC space.
const ABS_RT_X = Math.abs( R00 ) + Math.abs( R10 ) + Math.abs( R20 );
const ABS_RT_Y = Math.abs( R01 ) + Math.abs( R11 ) + Math.abs( R21 );
const ABS_RT_Z = Math.abs( R02 ) + Math.abs( R12 ) + Math.abs( R22 );

// --- Integer hashing ---

function hash32( x ) {

	x = Math.imul( x ^ ( x >>> 16 ), 0x7feb352d );
	x = Math.imul( x ^ ( x >>> 15 ), 0x846ca68b );
	return ( x ^ ( x >>> 16 ) ) >>> 0;

}

function hash2( a, b ) {

	let h = Math.imul( ( a | 0 ) ^ 0x9e3779b9, 0x85ebca6b );
	h = Math.imul( ( h ^ ( h >>> 15 ) ^ ( b | 0 ) ), 0x7feb352d );
	h = Math.imul( h ^ ( h >>> 15 ), 0x846ca68b );
	return ( h ^ ( h >>> 16 ) ) >>> 0;

}

function hash3( a, b, c ) {

	let h = Math.imul( ( a | 0 ) ^ 0x9e3779b9, 0x85ebca6b );
	h = Math.imul( ( h ^ ( h >>> 15 ) ^ ( b | 0 ) ), 0xc2b2ae35 );
	h = Math.imul( ( h ^ ( h >>> 13 ) ^ ( c | 0 ) ), 0x7feb352d );
	h = Math.imul( h ^ ( h >>> 15 ), 0x846ca68b );
	return ( h ^ ( h >>> 16 ) ) >>> 0;

}

function hash4( a, b, c, d ) {

	let h = Math.imul( ( a | 0 ) ^ 0x9e3779b9, 0x85ebca6b );
	h = Math.imul( ( h ^ ( h >>> 15 ) ^ ( b | 0 ) ), 0xc2b2ae35 );
	h = Math.imul( ( h ^ ( h >>> 13 ) ^ ( c | 0 ) ), 0x27d4eb2d );
	h = Math.imul( ( h ^ ( h >>> 16 ) ^ ( d | 0 ) ), 0x7feb352d );
	h = Math.imul( h ^ ( h >>> 15 ), 0x846ca68b );
	return ( h ^ ( h >>> 16 ) ) >>> 0;

}

// Sum of 4 byte uniforms minus 2: exact mean 0, strict bounds [-2, +2], std dev ~0.58.
function norm8( h ) {

	return ( ( h & 255 ) + ( ( h >>> 8 ) & 255 ) + ( ( h >>> 16 ) & 255 ) + ( h >>> 24 ) - 510 ) * ( 1 / 255 );

}

export function seedSalt( seed = '' ) {

	const name = String( seed || '' ).replace( /[\r\n]/g, '' ).slice( 0, 40 ).trim();
	const normalized = name.toLowerCase() === 'asteria' ? '' : name;
	if ( ! normalized ) return 0;
	let salt = 2166136261;
	for ( let i = 0; i < normalized.length; i ++ ) {

		salt = Math.imul( salt ^ normalized.charCodeAt( i ), 16777619 );

	}

	return ( salt || 1 ) >>> 0;

}

export function galaxyHash( cell, index, seed = '' ) {

	const salt = typeof seed === 'number' ? ( seed >>> 0 ) : seedSalt( seed );
	if ( cell === HOME_CELL && index === 0 && salt === 0 ) return 0;
	return hash3( cell, index, salt ^ 0x243f6a88 );

}

// --- Cell lattice & integer ID packing ---

function zig( n ) {

	return ( ( n << 1 ) ^ ( n >> 31 ) ) & 0xff;

}

function unzig( u ) {

	return ( u >>> 1 ) ^ - ( u & 1 );

}

/**
 * Packs signed integer cell coordinates (i, j, k) in [-128, 127] into a
 * 24-bit non-negative integer ID. Home cell (0, 0, 0) packs to 0.
 */
export function packCell( i, j, k ) {

	if ( ! Number.isInteger( i ) || ! Number.isInteger( j ) || ! Number.isInteger( k ) ||
		i < COORD_MIN || i > COORD_MAX || j < COORD_MIN || j > COORD_MAX || k < COORD_MIN || k > COORD_MAX ) {

		throw new RangeError( `Cell coordinates out of range: (${ i }, ${ j }, ${ k })` );

	}

	return ( zig( k ) << 16 ) | ( zig( j ) << 8 ) | zig( i );

}

/**
 * Unpacks a 24-bit cell ID back to signed integer coordinates [i, j, k].
 */
export function unpackCell( id, out = [ 0, 0, 0 ] ) {

	if ( ! Number.isInteger( id ) || id < 0 || id > 0xffffff ) {

		throw new RangeError( `Invalid packed cell id: ${ id }` );

	}

	out[ 0 ] = unzig( id & 0xff );
	out[ 1 ] = unzig( ( id >>> 8 ) & 0xff );
	out[ 2 ] = unzig( ( id >>> 16 ) & 0xff );
	return out;

}

/**
 * True iff the cube of cell (i, j, k) intersects the observable universe ball.
 */
export function cellExists( i, j, k ) {

	if ( ! Number.isInteger( i ) || ! Number.isInteger( j ) || ! Number.isInteger( k ) ) return false;
	const ai = Math.abs( i ), aj = Math.abs( j ), ak = Math.abs( k );
	if ( ai > MAX_CELL_COORD || aj > MAX_CELL_COORD || ak > MAX_CELL_COORD ) return false;
	const dx = ai ? ai * CELL_SIZE - HALF_CELL : 0;
	const dy = aj ? aj * CELL_SIZE - HALF_CELL : 0;
	const dz = ak ? ak * CELL_SIZE - HALF_CELL : 0;
	return dx * dx + dy * dy + dz * dz <= UNIVERSE_RADIUS_SQ;

}

export function cellIdExists( id ) {

	if ( ! Number.isInteger( id ) || id < 0 || id > 0xffffff ) return false;
	return cellExists( unzig( id & 0xff ), unzig( ( id >>> 8 ) & 0xff ), unzig( ( id >>> 16 ) & 0xff ) );

}

/**
 * True iff all 8 corners of cell (i, j, k)'s cube lie inside UNIVERSE_RADIUS.
 */
export function isInteriorCell( i, j, k ) {

	const fx = Math.abs( i ) * CELL_SIZE + HALF_CELL;
	const fy = Math.abs( j ) * CELL_SIZE + HALF_CELL;
	const fz = Math.abs( k ) * CELL_SIZE + HALF_CELL;
	return fx * fx + fy * fy + fz * fz <= UNIVERSE_RADIUS_SQ;

}

export function cellCenterKly( id, out = [ 0, 0, 0 ] ) {

	unpackCell( id, out );
	out[ 0 ] *= CELL_SIZE;
	out[ 1 ] *= CELL_SIZE;
	out[ 2 ] *= CELL_SIZE;
	return out;

}

/**
 * Maps any global point (x, y, z) in kly to its unique owning cell [i, j, k]
 * using the exact half-open interval [i*L - L/2, i*L + L/2).
 */
export function cellOfPoint( x, y, z, out = [ 0, 0, 0 ] ) {

	let i = Math.floor( ( x + HALF_CELL ) / CELL_SIZE );
	if ( x < i * CELL_SIZE - HALF_CELL ) i --;
	else if ( x >= i * CELL_SIZE + HALF_CELL ) i ++;

	let j = Math.floor( ( y + HALF_CELL ) / CELL_SIZE );
	if ( y < j * CELL_SIZE - HALF_CELL ) j --;
	else if ( y >= j * CELL_SIZE + HALF_CELL ) j ++;

	let k = Math.floor( ( z + HALF_CELL ) / CELL_SIZE );
	if ( z < k * CELL_SIZE - HALF_CELL ) k --;
	else if ( z >= k * CELL_SIZE + HALF_CELL ) k ++;

	out[ 0 ] = i;
	out[ 1 ] = j;
	out[ 2 ] = k;
	return out;

}

/**
 * Returns the packed cell ID owning (x, y, z) kly, or -1 if outside the
 * observable universe ball.
 */
export function cellIdOfPoint( x, y, z ) {

	if ( x * x + y * y + z * z > UNIVERSE_RADIUS_SQ ) return - 1;
	let i = Math.floor( ( x + HALF_CELL ) / CELL_SIZE );
	if ( x < i * CELL_SIZE - HALF_CELL ) i --;
	else if ( x >= i * CELL_SIZE + HALF_CELL ) i ++;

	let j = Math.floor( ( y + HALF_CELL ) / CELL_SIZE );
	if ( y < j * CELL_SIZE - HALF_CELL ) j --;
	else if ( y >= j * CELL_SIZE + HALF_CELL ) j ++;

	let k = Math.floor( ( z + HALF_CELL ) / CELL_SIZE );
	if ( z < k * CELL_SIZE - HALF_CELL ) k --;
	else if ( z >= k * CELL_SIZE + HALF_CELL ) k ++;

	return packCell( i, j, k );

}

// --- Cached full cell lattice ---

let latticeCache = null;

function boundaryInsideFraction( i, j, k ) {

	// 6 x 6 x 6 cell-centred samples. A sliver of a cell can hold no sample;
	// it then counts as empty rather than a guessed floor, because generateCell
	// clips galaxies to the ball and finds next to none there.
	const n = 6;
	const cx = i * CELL_SIZE, cy = j * CELL_SIZE, cz = k * CELL_SIZE;
	const step = CELL_SIZE / n;
	const base = - HALF_CELL + step / 2;
	let inside = 0;
	for ( let a = 0; a < n; a ++ ) {

		const x = cx + base + a * step;
		const x2 = x * x;
		for ( let b = 0; b < n; b ++ ) {

			const y = cy + base + b * step;
			const xy2 = x2 + y * y;
			for ( let c = 0; c < n; c ++ ) {

				const z = cz + base + c * step;
				if ( xy2 + z * z <= UNIVERSE_RADIUS_SQ ) inside ++;

			}

		}

	}

	return inside / ( n * n * n );

}

export function allCells() {

	if ( latticeCache ) return latticeCache;

	let count = 0, interiorCount = 0, centreCount = 0;
	for ( let i = - MAX_CELL_COORD; i <= MAX_CELL_COORD; i ++ ) {

		const ai = Math.abs( i );
		const dx = ai ? ai * CELL_SIZE - HALF_CELL : 0;
		const dx2 = dx * dx;
		if ( dx2 > UNIVERSE_RADIUS_SQ ) continue;
		const ix2 = ( ai * CELL_SIZE ) ** 2;
		for ( let j = - MAX_CELL_COORD; j <= MAX_CELL_COORD; j ++ ) {

			const aj = Math.abs( j );
			const dy = aj ? aj * CELL_SIZE - HALF_CELL : 0;
			const rem2 = UNIVERSE_RADIUS_SQ - dx2 - dy * dy;
			if ( rem2 < 0 ) continue;

			let kMax = Math.floor( ( Math.sqrt( rem2 ) + HALF_CELL ) / CELL_SIZE );
			while ( ( ( kMax + 1 ) * CELL_SIZE - HALF_CELL ) ** 2 <= rem2 ) kMax ++;
			while ( kMax > 0 && ( kMax * CELL_SIZE - HALF_CELL ) ** 2 > rem2 ) kMax --;
			count += 2 * kMax + 1;

			// Count cells whose centre falls inside the ball.
			const crem2 = UNIVERSE_RADIUS_SQ - ix2 - ( aj * CELL_SIZE ) ** 2;
			if ( crem2 >= 0 ) {

				let ckMax = Math.floor( Math.sqrt( crem2 ) / CELL_SIZE );
				while ( ( ( ckMax + 1 ) * CELL_SIZE ) ** 2 <= crem2 ) ckMax ++;
				while ( ckMax > 0 && ( ckMax * CELL_SIZE ) ** 2 > crem2 ) ckMax --;
				centreCount += 2 * ckMax + 1;

			}

		}

	}

	const ids = new Uint32Array( count );
	const ci = new Int8Array( count );
	const cj = new Int8Array( count );
	const ck = new Int8Array( count );
	const frac = new Float32Array( count );

	let n = 0;
	for ( let i = - MAX_CELL_COORD; i <= MAX_CELL_COORD; i ++ ) {

		const ai = Math.abs( i );
		const dx = ai ? ai * CELL_SIZE - HALF_CELL : 0;
		const dx2 = dx * dx;
		if ( dx2 > UNIVERSE_RADIUS_SQ ) continue;
		const fx2 = ( ai * CELL_SIZE + HALF_CELL ) ** 2;
		const zi = zig( i );
		for ( let j = - MAX_CELL_COORD; j <= MAX_CELL_COORD; j ++ ) {

			const aj = Math.abs( j );
			const dy = aj ? aj * CELL_SIZE - HALF_CELL : 0;
			const rem2 = UNIVERSE_RADIUS_SQ - dx2 - dy * dy;
			if ( rem2 < 0 ) continue;

			let kMax = Math.floor( ( Math.sqrt( rem2 ) + HALF_CELL ) / CELL_SIZE );
			while ( ( ( kMax + 1 ) * CELL_SIZE - HALF_CELL ) ** 2 <= rem2 ) kMax ++;
			while ( kMax > 0 && ( kMax * CELL_SIZE - HALF_CELL ) ** 2 > rem2 ) kMax --;

			const fxy2 = fx2 + ( aj * CELL_SIZE + HALF_CELL ) ** 2;
			const zj = zig( j ) << 8;

			for ( let k = - kMax; k <= kMax; k ++ ) {

				ids[ n ] = ( zig( k ) << 16 ) | zj | zi;
				ci[ n ] = i;
				cj[ n ] = j;
				ck[ n ] = k;
				const fz = Math.abs( k ) * CELL_SIZE + HALF_CELL;
				if ( fxy2 + fz * fz <= UNIVERSE_RADIUS_SQ ) {

					frac[ n ] = 1;
					interiorCount ++;

				} else {

					frac[ n ] = boundaryInsideFraction( i, j, k );

				}

				n ++;

			}

		}

	}

	latticeCache = {
		count,
		interiorCount,
		boundaryCount: count - interiorCount,
		centreCount,
		ids,
		ci,
		cj,
		ck,
		frac
	};
	return latticeCache;

}

// --- Smooth large-scale supercluster / supervoid density modulation ---
// Four non-orthogonal waves at 1.2–3.7 Gly wavelengths, zero-mean over the
// universe ball, giving realistic ±22% per-cell density variation.

function largeScaleMod( x, y, z, salt ) {

	const sx = x * 1e-6, sy = y * 1e-6, sz = z * 1e-6;
	const p0 = ( salt & 255 ) * ( TWO_PI / 256 );
	const p1 = ( ( salt >>> 8 ) & 255 ) * ( TWO_PI / 256 );
	const p2 = ( ( salt >>> 16 ) & 255 ) * ( TWO_PI / 256 );
	const p3 = ( salt >>> 24 ) * ( TWO_PI / 256 );
	const wave =
		0.08 * fastSin( 2.91 * sx + 1.73 * sy - 2.41 * sz + p0 ) +
		0.06 * fastSin( - 1.57 * sx + 2.63 * sy + 1.89 * sz + p1 ) +
		0.05 * fastSin( 1.13 * sx - 1.49 * sy + 1.67 * sz + p2 ) +
		0.03 * fastSin( 0.83 * sx + 0.97 * sy - 1.21 * sz + p3 );
	return 1 + wave;

}

// --- Giant-scale stylised "super-web" (Gly-scale strands & super-nodes) ---
// Note: stylised — the real universe is near uniform on Gly scales. This global,
// seamless web of ~3.6 Gly strands and super-nodes on a rotated, jittered BCC
// lattice gives ~3-5x density contrast between super-strands and super-voids at
// the universe view scale, normalised to exact mean 1 over the observable ball.

const SW_STEP = 4200000; // 4.2 Gly BCC step (~3.64 Gly unjittered strand length)
const INV_SW_STEP = 1 / SW_STEP;
const SW_JITTER = 0.24; // ±1.01 Gly per-axis node jitter in lattice units
const SW_EDGE_R = 0.32; // 1.344 Gly strand cutoff radius (FWHM ~1.22 Gly, sigma ~520 Mly)
const SW_EDGE_R2 = SW_EDGE_R * SW_EDGE_R;
const SW_INV_EDGE_R2 = 1 / SW_EDGE_R2;
const SW_NODE_R = 0.36; // 1.512 Gly super-node cutoff radius (sigma ~590 Mly)
const SW_NODE_R2 = SW_NODE_R * SW_NODE_R;
const SW_INV_NODE_R2 = 1 / SW_NODE_R2;
const SW_VOID_FLOOR = 0.22;
const SW_GAIN = 1.20;
const SW_SAT = 0.22;

// Second fixed non-axis-aligned orthonormal rotation separating the super-web
// from both the cubic cell lattice and the 128 Mly BCC cosmic web.
const [ SR00, SR01, SR02, SR10, SR11, SR12, SR20, SR21, SR22 ] = ( () => {

	const qx = - 0.51, qy = 0.27, qz = 0.61, qw = 0.54;
	const inv = 1 / Math.hypot( qx, qy, qz, qw );
	const x = qx * inv, y = qy * inv, z = qz * inv, w = qw * inv;
	return [
		1 - 2 * ( y * y + z * z ), 2 * ( x * y - w * z ), 2 * ( x * z + w * y ),
		2 * ( x * y + w * z ), 1 - 2 * ( x * x + z * z ), 2 * ( y * z - w * x ),
		2 * ( x * z - w * y ), 2 * ( y * z + w * x ), 1 - 2 * ( x * x + y * y )
	];

} )();

// All C(8, 4) = 70 four-corner subsets of a BCC unit cube, stored flat as 4
// corner indices per subset so every odd super-node connects to 4 hashed corners.
const SW_CORNER_SETS = new Uint8Array( 70 * 4 );
{

	let out = 0;
	for ( let mask = 0; mask < 256; mask ++ ) {

		let bits = 0;
		for ( let b = 0; b < 8; b ++ ) if ( ( mask >>> b ) & 1 ) bits ++;
		if ( bits === 4 ) {

			for ( let b = 0; b < 8; b ++ ) if ( ( mask >>> b ) & 1 ) SW_CORNER_SETS[ out ++ ] = b;

		}

	}

}

// 4-point tetrahedral quadrature inside a 700 Mly cube (exact for all linear
// and quadratic terms, keeping cellSummary() within < 0.5% of the cube integral).
const TET_OFF = HALF_CELL / Math.sqrt( 3 );
const SW_TET = ( () => {

	const pts = [
		[ TET_OFF, TET_OFF, TET_OFF ],
		[ TET_OFF, - TET_OFF, - TET_OFF ],
		[ - TET_OFF, TET_OFF, - TET_OFF ],
		[ - TET_OFF, - TET_OFF, TET_OFF ]
	];
	const coords = new Float64Array( 12 );
	let maxAbs = 0;
	for ( let i = 0; i < 4; i ++ ) {

		const [ dx, dy, dz ] = pts[ i ];
		const lx = ( SR00 * dx + SR01 * dy + SR02 * dz ) * INV_SW_STEP;
		const ly = ( SR10 * dx + SR11 * dy + SR12 * dz ) * INV_SW_STEP;
		const lz = ( SR20 * dx + SR21 * dy + SR22 * dz ) * INV_SW_STEP;
		coords[ i * 3 ] = lx;
		coords[ i * 3 + 1 ] = ly;
		coords[ i * 3 + 2 ] = lz;
		if ( Math.abs( lx ) > maxAbs ) maxAbs = Math.abs( lx );
		if ( Math.abs( ly ) > maxAbs ) maxAbs = Math.abs( ly );
		if ( Math.abs( lz ) > maxAbs ) maxAbs = Math.abs( lz );

	}

	return { coords, maxAbs };

} )();

// One constant global shift in super-web lattice space per universe seed so the
// Milky Way (HOME_CELL) lies on a real super-strand rather than a deep void.
const superWebOffsetCache = new Map();

function getSuperWebOffset( salt ) {

	let cached = superWebOffsetCache.get( salt );
	if ( cached ) return cached;

	const oh = hash4( 0, 0, 0, 0x62b4d8f3 ^ salt );
	const ox = 0.5 + ( ( oh & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
	const oy = 0.5 + ( ( ( oh >>> 10 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
	const oz = 0.5 + ( ( ( oh >>> 20 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;

	const ch = hash4( 0, 0, 0, 0x73c5e9a5 ^ salt );
	const c = SW_CORNER_SETS[ ( ch % 70 ) * 4 ];
	const eu = c & 1, ev = ( c >>> 1 ) & 1, ew = ( c >>> 2 ) & 1;
	const eh = hash4( eu, ev, ew, 0x51a3c7e1 ^ salt );
	const ex = eu + ( ( eh & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
	const ey = ev + ( ( ( eh >>> 10 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
	const ez = ew + ( ( ( eh >>> 20 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;

	cached = [ 0.5 * ( ox + ex ), 0.5 * ( oy + ey ), 0.5 * ( oz + ez ) ];
	if ( superWebOffsetCache.size > 16 ) superWebOffsetCache.clear();
	superWebOffsetCache.set( salt, cached );
	return cached;

}

function rawSuperWeb( x, y, z, salt ) {

	const off = getSuperWebOffset( salt );
	const px = ( SR00 * x + SR01 * y + SR02 * z ) * INV_SW_STEP + off[ 0 ];
	const py = ( SR10 * x + SR11 * y + SR12 * z ) * INV_SW_STEP + off[ 1 ];
	const pz = ( SR20 * x + SR21 * y + SR22 * z ) * INV_SW_STEP + off[ 2 ];

	const suMin = Math.ceil( px - 1.57 ), suMax = Math.floor( px + 0.57 );
	const svMin = Math.ceil( py - 1.57 ), svMax = Math.floor( py + 0.57 );
	const swMin = Math.ceil( pz - 1.57 ), swMax = Math.floor( pz + 0.57 );

	let W = 0;

	// 1. Odd super-nodes + 4 hashed strands per overlapping BCC unit cube.
	for ( let u = suMin; u <= suMax; u ++ ) {

		for ( let v = svMin; v <= svMax; v ++ ) {

			for ( let w = swMin; w <= swMax; w ++ ) {

				const oh = hash4( u, v, w, 0x62b4d8f3 ^ salt );
				const ox = u + 0.5 + ( ( oh & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
				const oy = v + 0.5 + ( ( ( oh >>> 10 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
				const oz = w + 0.5 + ( ( ( oh >>> 20 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;

				const qx = px - ox, qy = py - oy, qz = pz - oz;
				const od2 = qx * qx + qy * qy + qz * qz;
				if ( od2 < SW_NODE_R2 ) {

					const un = hash32( oh ^ 0x9e3779b9 ) * INV_2P32;
					const k = 1 - od2 * SW_INV_NODE_R2;
					W += ( 0.25 + 1.35 * un * un ) * k * k * k;

				}

				const ch = hash4( u, v, w, 0x73c5e9a5 ^ salt );
				const setBase = ( ch % 70 ) * 4;
				for ( let s = 0; s < 4; s ++ ) {

					const c = SW_CORNER_SETS[ setBase + s ];
					const eu = u + ( c & 1 );
					const ev = v + ( ( c >>> 1 ) & 1 );
					const ew = w + ( ( c >>> 2 ) & 1 );
					const eh = hash4( eu, ev, ew, 0x51a3c7e1 ^ salt );
					const ex = eu + ( ( eh & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
					const ey = ev + ( ( ( eh >>> 10 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
					const ez = ew + ( ( ( eh >>> 20 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;

					const dx = ex - ox, dy = ey - oy, dz = ez - oz;
					const len2 = dx * dx + dy * dy + dz * dz;
					let t = len2 > 1e-12 ? ( qx * dx + qy * dy + qz * dz ) / len2 : 0;
					if ( t < 0 ) t = 0;
					else if ( t > 1 ) t = 1;
					const rx = qx - dx * t, ry = qy - dy * t, rz = qz - dz * t;
					const d2 = rx * rx + ry * ry + rz * rz;
					if ( d2 < SW_EDGE_R2 ) {

						const k = 1 - d2 * SW_INV_EDGE_R2;
						const es = 0.65 + 0.80 * ( ( hash32( ch ^ Math.imul( s + 1, 0x85ebca6b ) ) & 0xffff ) * ( 1 / 65536 ) );
						W += es * k * k * k;

					}

				}

			}

		}

	}

	// 2. Even super-nodes within SW_NODE_R.
	const euMin = Math.ceil( px - 0.61 ), euMax = Math.floor( px + 0.61 );
	const evMin = Math.ceil( py - 0.61 ), evMax = Math.floor( py + 0.61 );
	const ewMin = Math.ceil( pz - 0.61 ), ewMax = Math.floor( pz + 0.61 );
	for ( let u = euMin; u <= euMax; u ++ ) {

		for ( let v = evMin; v <= evMax; v ++ ) {

			for ( let w = ewMin; w <= ewMax; w ++ ) {

				const eh = hash4( u, v, w, 0x51a3c7e1 ^ salt );
				const ex = u + ( ( eh & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
				const ey = v + ( ( ( eh >>> 10 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
				const ez = w + ( ( ( eh >>> 20 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
				const rx = px - ex, ry = py - ey, rz = pz - ez;
				const d2 = rx * rx + ry * ry + rz * rz;
				if ( d2 < SW_NODE_R2 ) {

					const un = hash32( eh ^ 0x9e3779b9 ) * INV_2P32;
					const k = 1 - d2 * SW_INV_NODE_R2;
					W += ( 0.25 + 1.35 * un * un ) * k * k * k;

				}

			}

		}

	}

	return SW_VOID_FLOOR + ( SW_GAIN * W ) / ( 1 + SW_SAT * W );

}

const superWebMeans = new Map();

function superWebMean( salt ) {

	let mean = superWebMeans.get( salt );
	if ( mean === undefined ) {

		// Stratified 3D grid inside the 46.5 Gly observable ball (~8,300 samples)
		// to normalise largeScaleMod * superWebMod to exact mean 1 over the ball.
		const step = 3700000;
		const nMax = Math.floor( UNIVERSE_RADIUS / step );
		let sum = 0, count = 0;
		for ( let ix = - nMax; ix <= nMax; ix ++ ) {

			const x = ix * step;
			const x2 = x * x;
			for ( let iy = - nMax; iy <= nMax; iy ++ ) {

				const y = iy * step;
				const xy2 = x2 + y * y;
				if ( xy2 > UNIVERSE_RADIUS_SQ ) continue;
				for ( let iz = - nMax; iz <= nMax; iz ++ ) {

					const z = iz * step;
					if ( xy2 + z * z > UNIVERSE_RADIUS_SQ ) continue;
					sum += largeScaleMod( x, y, z, salt ) * rawSuperWeb( x, y, z, salt );
					count ++;

				}

			}

		}

		mean = sum / count;
		if ( superWebMeans.size > 16 ) superWebMeans.clear();
		superWebMeans.set( salt, mean );

	}

	return mean;

}

function superWebMod( x, y, z, salt ) {

	return rawSuperWeb( x, y, z, salt ) / superWebMean( salt );

}

// Fast 4-point tetrahedral cube average of largeScaleMod * superWebMod over a
// 700 Mly cell, evaluating the super-web lattice once for all 4 quadrature points.
function cellDensityMod( cx, cy, cz, salt ) {

	const off = getSuperWebOffset( salt );
	const pcx = ( SR00 * cx + SR01 * cy + SR02 * cz ) * INV_SW_STEP + off[ 0 ];
	const pcy = ( SR10 * cx + SR11 * cy + SR12 * cz ) * INV_SW_STEP + off[ 1 ];
	const pcz = ( SR20 * cx + SR21 * cy + SR22 * cz ) * INV_SW_STEP + off[ 2 ];

	const tc = SW_TET.coords;
	const p0x = pcx + tc[ 0 ], p0y = pcy + tc[ 1 ], p0z = pcz + tc[ 2 ];
	const p1x = pcx + tc[ 3 ], p1y = pcy + tc[ 4 ], p1z = pcz + tc[ 5 ];
	const p2x = pcx + tc[ 6 ], p2y = pcy + tc[ 7 ], p2z = pcz + tc[ 8 ];
	const p3x = pcx + tc[ 9 ], p3y = pcy + tc[ 10 ], p3z = pcz + tc[ 11 ];

	const pad = SW_TET.maxAbs;
	const suMin = Math.ceil( pcx - 1.57 - pad ), suMax = Math.floor( pcx + 0.57 + pad );
	const svMin = Math.ceil( pcy - 1.57 - pad ), svMax = Math.floor( pcy + 0.57 + pad );
	const swMin = Math.ceil( pcz - 1.57 - pad ), swMax = Math.floor( pcz + 0.57 + pad );

	let w0 = 0, w1 = 0, w2 = 0, w3 = 0;

	for ( let u = suMin; u <= suMax; u ++ ) {

		for ( let v = svMin; v <= svMax; v ++ ) {

			for ( let w = swMin; w <= swMax; w ++ ) {

				const oh = hash4( u, v, w, 0x62b4d8f3 ^ salt );
				const ox = u + 0.5 + ( ( oh & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
				const oy = v + 0.5 + ( ( ( oh >>> 10 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
				const oz = w + 0.5 + ( ( ( oh >>> 20 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;

				const q0x = p0x - ox, q0y = p0y - oy, q0z = p0z - oz;
				const q1x = p1x - ox, q1y = p1y - oy, q1z = p1z - oz;
				const q2x = p2x - ox, q2y = p2y - oy, q2z = p2z - oz;
				const q3x = p3x - ox, q3y = p3y - oy, q3z = p3z - oz;

				const od0 = q0x * q0x + q0y * q0y + q0z * q0z;
				const od1 = q1x * q1x + q1y * q1y + q1z * q1z;
				const od2 = q2x * q2x + q2y * q2y + q2z * q2z;
				const od3 = q3x * q3x + q3y * q3y + q3z * q3z;
				if ( od0 < SW_NODE_R2 || od1 < SW_NODE_R2 || od2 < SW_NODE_R2 || od3 < SW_NODE_R2 ) {

					const un = hash32( oh ^ 0x9e3779b9 ) * INV_2P32;
					const nw = 0.25 + 1.35 * un * un;
					if ( od0 < SW_NODE_R2 ) { const k = 1 - od0 * SW_INV_NODE_R2; w0 += nw * k * k * k; }
					if ( od1 < SW_NODE_R2 ) { const k = 1 - od1 * SW_INV_NODE_R2; w1 += nw * k * k * k; }
					if ( od2 < SW_NODE_R2 ) { const k = 1 - od2 * SW_INV_NODE_R2; w2 += nw * k * k * k; }
					if ( od3 < SW_NODE_R2 ) { const k = 1 - od3 * SW_INV_NODE_R2; w3 += nw * k * k * k; }

				}

				const ch = hash4( u, v, w, 0x73c5e9a5 ^ salt );
				const setBase = ( ch % 70 ) * 4;
				for ( let s = 0; s < 4; s ++ ) {

					const c = SW_CORNER_SETS[ setBase + s ];
					const eu = u + ( c & 1 );
					const ev = v + ( ( c >>> 1 ) & 1 );
					const ew = w + ( ( c >>> 2 ) & 1 );
					const eh = hash4( eu, ev, ew, 0x51a3c7e1 ^ salt );
					const ex = eu + ( ( eh & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
					const ey = ev + ( ( ( eh >>> 10 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
					const ez = ew + ( ( ( eh >>> 20 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;

					const dx = ex - ox, dy = ey - oy, dz = ez - oz;
					const len2 = dx * dx + dy * dy + dz * dz;
					const invLen2 = len2 > 1e-12 ? 1 / len2 : 0;

					let t0 = ( q0x * dx + q0y * dy + q0z * dz ) * invLen2;
					if ( t0 < 0 ) t0 = 0; else if ( t0 > 1 ) t0 = 1;
					const r0x = q0x - dx * t0, r0y = q0y - dy * t0, r0z = q0z - dz * t0;
					const d0 = r0x * r0x + r0y * r0y + r0z * r0z;

					let t1 = ( q1x * dx + q1y * dy + q1z * dz ) * invLen2;
					if ( t1 < 0 ) t1 = 0; else if ( t1 > 1 ) t1 = 1;
					const r1x = q1x - dx * t1, r1y = q1y - dy * t1, r1z = q1z - dz * t1;
					const d1 = r1x * r1x + r1y * r1y + r1z * r1z;

					let t2 = ( q2x * dx + q2y * dy + q2z * dz ) * invLen2;
					if ( t2 < 0 ) t2 = 0; else if ( t2 > 1 ) t2 = 1;
					const r2x = q2x - dx * t2, r2y = q2y - dy * t2, r2z = q2z - dz * t2;
					const d2 = r2x * r2x + r2y * r2y + r2z * r2z;

					let t3 = ( q3x * dx + q3y * dy + q3z * dz ) * invLen2;
					if ( t3 < 0 ) t3 = 0; else if ( t3 > 1 ) t3 = 1;
					const r3x = q3x - dx * t3, r3y = q3y - dy * t3, r3z = q3z - dz * t3;
					const d3 = r3x * r3x + r3y * r3y + r3z * r3z;

					if ( d0 < SW_EDGE_R2 || d1 < SW_EDGE_R2 || d2 < SW_EDGE_R2 || d3 < SW_EDGE_R2 ) {

						const es = 0.65 + 0.80 * ( ( hash32( ch ^ Math.imul( s + 1, 0x85ebca6b ) ) & 0xffff ) * ( 1 / 65536 ) );
						if ( d0 < SW_EDGE_R2 ) { const k = 1 - d0 * SW_INV_EDGE_R2; w0 += es * k * k * k; }
						if ( d1 < SW_EDGE_R2 ) { const k = 1 - d1 * SW_INV_EDGE_R2; w1 += es * k * k * k; }
						if ( d2 < SW_EDGE_R2 ) { const k = 1 - d2 * SW_INV_EDGE_R2; w2 += es * k * k * k; }
						if ( d3 < SW_EDGE_R2 ) { const k = 1 - d3 * SW_INV_EDGE_R2; w3 += es * k * k * k; }

					}

				}

			}

		}

	}

	const euMin = Math.ceil( pcx - 0.61 - pad ), euMax = Math.floor( pcx + 0.61 + pad );
	const evMin = Math.ceil( pcy - 0.61 - pad ), evMax = Math.floor( pcy + 0.61 + pad );
	const ewMin = Math.ceil( pcz - 0.61 - pad ), ewMax = Math.floor( pcz + 0.61 + pad );
	for ( let u = euMin; u <= euMax; u ++ ) {

		for ( let v = evMin; v <= evMax; v ++ ) {

			for ( let w = ewMin; w <= ewMax; w ++ ) {

				const eh = hash4( u, v, w, 0x51a3c7e1 ^ salt );
				const ex = u + ( ( eh & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
				const ey = v + ( ( ( eh >>> 10 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
				const ez = w + ( ( ( eh >>> 20 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;

				let rx = p0x - ex, ry = p0y - ey, rz = p0z - ez;
				const d0 = rx * rx + ry * ry + rz * rz;
				rx = p1x - ex; ry = p1y - ey; rz = p1z - ez;
				const d1 = rx * rx + ry * ry + rz * rz;
				rx = p2x - ex; ry = p2y - ey; rz = p2z - ez;
				const d2 = rx * rx + ry * ry + rz * rz;
				rx = p3x - ex; ry = p3y - ey; rz = p3z - ez;
				const d3 = rx * rx + ry * ry + rz * rz;

				if ( d0 < SW_NODE_R2 || d1 < SW_NODE_R2 || d2 < SW_NODE_R2 || d3 < SW_NODE_R2 ) {

					const un = hash32( eh ^ 0x9e3779b9 ) * INV_2P32;
					const nw = 0.25 + 1.35 * un * un;
					if ( d0 < SW_NODE_R2 ) { const k = 1 - d0 * SW_INV_NODE_R2; w0 += nw * k * k * k; }
					if ( d1 < SW_NODE_R2 ) { const k = 1 - d1 * SW_INV_NODE_R2; w1 += nw * k * k * k; }
					if ( d2 < SW_NODE_R2 ) { const k = 1 - d2 * SW_INV_NODE_R2; w2 += nw * k * k * k; }
					if ( d3 < SW_NODE_R2 ) { const k = 1 - d3 * SW_INV_NODE_R2; w3 += nw * k * k * k; }

				}

			}

		}

	}

	const s0 = SW_VOID_FLOOR + ( SW_GAIN * w0 ) / ( 1 + SW_SAT * w0 );
	const s1 = SW_VOID_FLOOR + ( SW_GAIN * w1 ) / ( 1 + SW_SAT * w1 );
	const s2 = SW_VOID_FLOOR + ( SW_GAIN * w2 ) / ( 1 + SW_SAT * w2 );
	const s3 = SW_VOID_FLOOR + ( SW_GAIN * w3 ) / ( 1 + SW_SAT * w3 );

	const l0 = largeScaleMod( cx + TET_OFF, cy + TET_OFF, cz + TET_OFF, salt );
	const l1 = largeScaleMod( cx + TET_OFF, cy - TET_OFF, cz - TET_OFF, salt );
	const l2 = largeScaleMod( cx - TET_OFF, cy + TET_OFF, cz - TET_OFF, salt );
	const l3 = largeScaleMod( cx - TET_OFF, cy - TET_OFF, cz + TET_OFF, salt );

	return 0.25 * ( l0 * s0 + l1 * s1 + l2 * s2 + l3 * s3 ) / superWebMean( salt );

}

// --- Sub-cell superclusters and supervoids (150-210 Mly) ---
// Six non-orthogonal, incommensurate 3D waves exponentiated so rich
// superclusters and deep voids sit beside each other inside each cell. Every
// wave and pairwise beat averages to < 1% over a 700 Mly cube so cellSummary()
// stays tightly aligned with generateCell().totalCount while remaining smooth
// and seam-free.

const STRUCTURE_WAVES = [
	[ 0.34, 17.3, 18.9, - 16.7 ],
	[ 0.32, - 24.1, 16.3, 19.7 ],
	[ 0.30, 15.7, - 25.3, 17.9 ],
	[ 0.30, 19.3, 15.1, 26.3 ],
	[ 0.28, 29.3, 27.1, 13.9 ],
	[ 0.26, - 12.7, 28.1, 29.3 ]
];

const INV_STRUCTURE_MEAN = ( () => {

	// Exact analytical expectation of exp(sum a_m sin(k_m . x + phi_m)) = prod I_0(a_m).
	let mean = 1;
	for ( let m = 0; m < STRUCTURE_WAVES.length; m ++ ) {

		const a = STRUCTURE_WAVES[ m ][ 0 ];
		const h2 = 0.25 * a * a;
		let i0 = 1, term = 1;
		for ( let k = 1; k <= 10; k ++ ) {

			term *= h2 / ( k * k );
			i0 += term;

		}

		mean *= i0;

	}

	return 1 / mean;

} )();

const structurePhasesCache = new Map();

function structurePhases( salt ) {

	let phases = structurePhasesCache.get( salt );
	if ( ! phases ) {

		phases = new Float64Array( STRUCTURE_WAVES.length );
		for ( let m = 0; m < STRUCTURE_WAVES.length; m ++ ) {

			phases[ m ] = hash2( m, salt ^ 0x632be5ab ) * INV_2P32 * TWO_PI;

		}

		if ( structurePhasesCache.size > 16 ) structurePhasesCache.clear();
		structurePhasesCache.set( salt, phases );

	}

	return phases;

}

function rawStructure( x, y, z, salt ) {

	const sx = x * 1e-6, sy = y * 1e-6, sz = z * 1e-6;
	const p = structurePhases( salt );
	let e = 0;
	for ( let m = 0; m < STRUCTURE_WAVES.length; m ++ ) {

		const w = STRUCTURE_WAVES[ m ];
		e += w[ 0 ] * fastSin( w[ 1 ] * sx + w[ 2 ] * sy + w[ 3 ] * sz + p[ m ] );

	}

	return Math.exp( e );

}

function featureMod( x, y, z, salt ) {

	return largeScaleMod( x, y, z, salt ) * superWebMod( x, y, z, salt ) * rawStructure( x, y, z, salt ) * INV_STRUCTURE_MEAN;

}

// --- BCC Tetrahedral Honeycomb Dual (Global Cosmic Web) ---

// For each axis (0=X, 1=Y, 2=Z) and cyclic slot s in 0..3, odd-vertex offsets
// relative to (2u, 2v, 2w) for the two odd vertices O_s and O_{(s+1)%4}.
// Stored as [eu1, ev1, ew1, oa_x, oa_y, oa_z, ob_x, ob_y, ob_z] in half-step units.
const TET_VERTS = [
	// Axis 0 (X even edge: (0,0,0) -> (2,0,0))
	[ 2, 0, 0, 1, - 1, - 1, 1, 1, - 1 ],
	[ 2, 0, 0, 1, 1, - 1, 1, 1, 1 ],
	[ 2, 0, 0, 1, 1, 1, 1, - 1, 1 ],
	[ 2, 0, 0, 1, - 1, 1, 1, - 1, - 1 ],
	// Axis 1 (Y even edge: (0,0,0) -> (0,2,0))
	[ 0, 2, 0, - 1, 1, - 1, - 1, 1, 1 ],
	[ 0, 2, 0, - 1, 1, 1, 1, 1, 1 ],
	[ 0, 2, 0, 1, 1, 1, 1, 1, - 1 ],
	[ 0, 2, 0, 1, 1, - 1, - 1, 1, - 1 ],
	// Axis 2 (Z even edge: (0,0,0) -> (0,0,2))
	[ 0, 0, 2, - 1, - 1, 1, 1, - 1, 1 ],
	[ 0, 0, 2, 1, - 1, 1, 1, 1, 1 ],
	[ 0, 0, 2, 1, 1, 1, - 1, 1, 1 ],
	[ 0, 0, 2, - 1, 1, 1, - 1, - 1, 1 ]
];

// Three odd-edge square loops owned by BCC cell (u, v, w):
// each entry is 4 tuples [du, dv, dw, sub] where sub = axis * 4 + s.
const ODD_SQUARES = [
	// Odd X-edge: A0..A3
	[ [ 0, 0, 0, 5 ], [ 0, 1, 0, 8 ], [ 0, 0, 1, 7 ], [ 0, 0, 0, 10 ] ],
	// Odd Y-edge: B0..B3
	[ [ 0, 0, 0, 9 ], [ 0, 0, 1, 0 ], [ 1, 0, 0, 11 ], [ 0, 0, 0, 2 ] ],
	// Odd Z-edge: C0..C3
	[ [ 0, 0, 0, 1 ], [ 1, 0, 0, 4 ], [ 0, 1, 0, 3 ], [ 0, 0, 0, 6 ] ]
];

// Eight hexagonal walls around even vertex (2u, 2v, 2w), dual to body diagonals
// (dx, dy, dz) in {-1, +1}^3. Each entry is 6 tuples [du, dv, dw, sub].
const HEX_WALLS = ( () => {

	const list = [];
	for ( const dx of [ - 1, 1 ] ) {

		for ( const dy of [ - 1, 1 ] ) {

			for ( const dz of [ - 1, 1 ] ) {

				const ux = dx < 0 ? - 1 : 0;
				const vy = dy < 0 ? - 1 : 0;
				const wz = dz < 0 ? - 1 : 0;
				const xy = dy > 0 ? 1 : 3;
				const xz = dz > 0 ? 2 : 0;
				const yx = dx > 0 ? 2 : 0;
				const yz = dz > 0 ? 1 : 3;
				const zx = dx > 0 ? 1 : 3;
				const zy = dy > 0 ? 2 : 0;
				list.push( [
					[ ux, 0, 0, xy ],
					[ 0, vy, 0, 4 + yx ],
					[ 0, vy, 0, 4 + yz ],
					[ 0, 0, wz, 8 + zy ],
					[ 0, 0, wz, 8 + zx ],
					[ ux, 0, 0, xz ]
				] );

			}

		}

	}

	return list;

} )();

// Direct evaluation of a single void site and single node (used for webOffset).
function evalVoidRaw( p, q, r, salt, out ) {

	const h = hash4( p, q, r, 0x01010101 ^ salt );
	out[ 0 ] = p * WEB_HALF_STEP + ( ( h & 0x3ff ) * ( 2 / 1023 ) - 1 ) * VOID_JITTER;
	out[ 1 ] = q * WEB_HALF_STEP + ( ( ( h >>> 10 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * VOID_JITTER;
	out[ 2 ] = r * WEB_HALF_STEP + ( ( ( h >>> 20 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * VOID_JITTER;

}

const _v0 = [ 0, 0, 0 ], _v1 = [ 0, 0, 0 ], _v2 = [ 0, 0, 0 ], _v3 = [ 0, 0, 0 ];

function evalNodeDirect( u, v, w, sub, salt, out ) {

	const tv = TET_VERTS[ sub ];
	const p = u * 2, q = v * 2, r = w * 2;
	evalVoidRaw( p, q, r, salt, _v0 );
	evalVoidRaw( p + tv[ 0 ], q + tv[ 1 ], r + tv[ 2 ], salt, _v1 );
	evalVoidRaw( p + tv[ 3 ], q + tv[ 4 ], r + tv[ 5 ], salt, _v2 );
	evalVoidRaw( p + tv[ 6 ], q + tv[ 7 ], r + tv[ 8 ], salt, _v3 );

	const nh = hash4( u, v, w, ( 0x1000 | sub ) ^ salt );
	const bx = 0.25 * ( _v0[ 0 ] + _v1[ 0 ] + _v2[ 0 ] + _v3[ 0 ] ) + ( ( nh & 0x3ff ) * ( 2 / 1023 ) - 1 ) * NODE_JITTER;
	const by = 0.25 * ( _v0[ 1 ] + _v1[ 1 ] + _v2[ 1 ] + _v3[ 1 ] ) + ( ( ( nh >>> 10 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * NODE_JITTER;
	const bz = 0.25 * ( _v0[ 2 ] + _v1[ 2 ] + _v2[ 2 ] + _v3[ 2 ] ) + ( ( ( nh >>> 20 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * NODE_JITTER;

	out[ 0 ] = R00 * bx + R01 * by + R02 * bz;
	out[ 1 ] = R10 * bx + R11 * by + R12 * bz;
	out[ 2 ] = R20 * bx + R21 * by + R22 * bz;
	const um = hash32( nh ^ 0x517cc1b7 ) * INV_2P32;
	const u2 = um * um, u4 = u2 * u2;
	out[ 3 ] = 0.02 + 1.8 * u4 * u2 * um;
	return nh;

}

function warpGlobal( x, y, z, out ) {

	const sx = x * INV_HALF_CELL, sy = y * INV_HALF_CELL, sz = z * INV_HALF_CELL;
	out[ 0 ] = x + 11550 * fastSin( 11 * sy - 6 * sz ) + 2100 * fastSin( 30 * sz + 13 * sx );
	out[ 1 ] = y + 11200 * fastSin( 9 * sz + 5 * sx ) + 2450 * fastSin( 27 * sx - 9 * sy );
	out[ 2 ] = z + 12250 * fastSin( 8 * sx - 7 * sy ) + 2100 * fastSin( 31 * sy + 16 * sz );

}

// One constant global shift per universe seed so the Milky Way at (0, 0, 0)
// lies directly on a real curved filament (never in an empty void).
const webOffsetCache = new Map();

function getWebOffset( salt ) {

	let cached = webOffsetCache.get( salt );
	if ( cached ) return cached;

	let bestD2 = Infinity, ox = 0, oy = 0, oz = 0;
	const na = [ 0, 0, 0, 0 ], nb = [ 0, 0, 0, 0 ], wp = [ 0, 0, 0 ];

	const testEdge = ( eh, ax, ay, az, ma, bx, by, bz, mb ) => {

		const dx = bx - ax, dy = by - ay, dz = bz - az;
		const len = Math.hypot( dx, dy, dz );
		if ( len < 16000 ) return;
		const uStr = ( eh & 0xffff ) * ( 1 / 65536 );
		const strength = ( 0.09 + 0.5 * ( ma + mb ) ) * ( 0.08 + 2.5 * uStr * uStr );
		if ( strength <= 0.12 ) return;
		const t = 0.35 + 0.3 * ( ( eh >>> 16 ) * ( 1 / 65536 ) );
		warpGlobal( ax + dx * t, ay + dy * t, az + dz * t, wp );
		const d2 = wp[ 0 ] * wp[ 0 ] + wp[ 1 ] * wp[ 1 ] + wp[ 2 ] * wp[ 2 ];
		if ( d2 < bestD2 ) {

			bestD2 = d2;
			ox = wp[ 0 ];
			oy = wp[ 1 ];
			oz = wp[ 2 ];

		}

	};

	for ( let u = - 1; u <= 1; u ++ ) {

		for ( let v = - 1; v <= 1; v ++ ) {

			for ( let w = - 1; w <= 1; w ++ ) {

				for ( let axis = 0; axis < 3; axis ++ ) {

					for ( let s = 0; s < 4; s ++ ) {

						const subA = axis * 4 + s;
						const subB = axis * 4 + ( ( s + 1 ) & 3 );
						evalNodeDirect( u, v, w, subA, salt, na );
						evalNodeDirect( u, v, w, subB, salt, nb );
						const eh = hash4( u, v, w, ( 0x2000 | subA ) ^ salt );
						testEdge( eh, na[ 0 ], na[ 1 ], na[ 2 ], na[ 3 ], nb[ 0 ], nb[ 1 ], nb[ 2 ], nb[ 3 ] );

					}

				}

				for ( let sq = 0; sq < 3; sq ++ ) {

					const loop = ODD_SQUARES[ sq ];
					for ( let s = 0; s < 4; s ++ ) {

						const a = loop[ s ], b = loop[ ( s + 1 ) & 3 ];
						evalNodeDirect( u + a[ 0 ], v + a[ 1 ], w + a[ 2 ], a[ 3 ], salt, na );
						evalNodeDirect( u + b[ 0 ], v + b[ 1 ], w + b[ 2 ], b[ 3 ], salt, nb );
						const eh = hash4( u, v, w, ( 0x2100 | ( sq * 4 + s ) ) ^ salt );
						testEdge( eh, na[ 0 ], na[ 1 ], na[ 2 ], na[ 3 ], nb[ 0 ], nb[ 1 ], nb[ 2 ], nb[ 3 ] );

					}

				}

			}

		}

	}

	cached = [ ox, oy, oz ];
	if ( webOffsetCache.size > 16 ) webOffsetCache.clear();
	webOffsetCache.set( salt, cached );
	return cached;

}

// --- Reusable scratch buffers for zero-GC cell generation ---

let scratchStamp = 1;

// Lazy void & node caches for active BCC grid window.
let voidCacheCap = 16384;
let evenStamp = new Uint32Array( voidCacheCap );
let evenX = new Float64Array( voidCacheCap );
let evenY = new Float64Array( voidCacheCap );
let evenZ = new Float64Array( voidCacheCap );
let oddStamp = new Uint32Array( voidCacheCap );
let oddX = new Float64Array( voidCacheCap );
let oddY = new Float64Array( voidCacheCap );
let oddZ = new Float64Array( voidCacheCap );

let nodeCacheCap = 98304;
let nodeStamp = new Uint32Array( nodeCacheCap );
let nodeX = new Float64Array( nodeCacheCap );
let nodeY = new Float64Array( nodeCacheCap );
let nodeZ = new Float64Array( nodeCacheCap );
let nodeMass = new Float32Array( nodeCacheCap );
let nodeHash = new Uint32Array( nodeCacheCap );

function ensureLatticeScratch( voidSlots, nodeSlots ) {

	if ( voidSlots > voidCacheCap ) {

		voidCacheCap = Math.max( voidSlots, voidCacheCap * 2 );
		evenStamp = new Uint32Array( voidCacheCap );
		evenX = new Float64Array( voidCacheCap );
		evenY = new Float64Array( voidCacheCap );
		evenZ = new Float64Array( voidCacheCap );
		oddStamp = new Uint32Array( voidCacheCap );
		oddX = new Float64Array( voidCacheCap );
		oddY = new Float64Array( voidCacheCap );
		oddZ = new Float64Array( voidCacheCap );

	}

	if ( nodeSlots > nodeCacheCap ) {

		nodeCacheCap = Math.max( nodeSlots, nodeCacheCap * 2 );
		nodeStamp = new Uint32Array( nodeCacheCap );
		nodeX = new Float64Array( nodeCacheCap );
		nodeY = new Float64Array( nodeCacheCap );
		nodeZ = new Float64Array( nodeCacheCap );
		nodeMass = new Float32Array( nodeCacheCap );
		nodeHash = new Uint32Array( nodeCacheCap );

	}

}

// Feature SoA scratch buffers.
let featCap = 16384;
let fKind = new Uint8Array( featCap );
let fCount = new Int32Array( featCap );
let fHash = new Uint32Array( featCap );
let fAx = new Float64Array( featCap );
let fAy = new Float64Array( featCap );
let fAz = new Float64Array( featCap );
let fBx = new Float64Array( featCap );
let fBy = new Float64Array( featCap );
let fBz = new Float64Array( featCap );
let fCx = new Float64Array( featCap );
let fCy = new Float64Array( featCap );
let fCz = new Float64Array( featCap );
let fP0 = new Float32Array( featCap );
let fP1 = new Float32Array( featCap );
let fP2 = new Float32Array( featCap );

function growFeatCap( minCap ) {

	const next = Math.max( minCap, Math.ceil( featCap * 1.5 ) );
	const grow = ( arr, Ctor ) => {

		const copy = new Ctor( next );
		copy.set( arr );
		return copy;

	};

	fKind = grow( fKind, Uint8Array );
	fCount = grow( fCount, Int32Array );
	fHash = grow( fHash, Uint32Array );
	fAx = grow( fAx, Float64Array );
	fAy = grow( fAy, Float64Array );
	fAz = grow( fAz, Float64Array );
	fBx = grow( fBx, Float64Array );
	fBy = grow( fBy, Float64Array );
	fBz = grow( fBz, Float64Array );
	fCx = grow( fCx, Float64Array );
	fCy = grow( fCy, Float64Array );
	fCz = grow( fCz, Float64Array );
	fP0 = grow( fP0, Float32Array );
	fP1 = grow( fP1, Float32Array );
	fP2 = grow( fP2, Float32Array );
	featCap = next;

}

// Heap scratch buffers for Path 1 (partial cell generation).
let heapCap = 16384;
let heapFeat = new Int32Array( heapCap );
let heapRank = new Uint32Array( heapCap );
let featNextM = new Int32Array( heapCap );
let featCurPos = new Float32Array( heapCap * 3 );
let featCurCol = new Float32Array( heapCap * 3 );

function ensureHeapCap( n ) {

	if ( n <= heapCap ) return;
	heapCap = Math.max( n, Math.ceil( heapCap * 1.5 ) );
	heapFeat = new Int32Array( heapCap );
	heapRank = new Uint32Array( heapCap );
	featNextM = new Int32Array( heapCap );
	featCurPos = new Float32Array( heapCap * 3 );
	featCurCol = new Float32Array( heapCap * 3 );

}

// Full-cell radix sort scratch buffers for Path 2.
let galCap = 327680;
let tmpPos = new Float32Array( galCap * 3 );
let tmpCol = new Float32Array( galCap * 3 );
let tmpInvRank = new Uint32Array( galCap );
let tmpOrder1 = new Uint32Array( galCap );
let tmpOrder2 = new Uint32Array( galCap );
const radixCounts = new Uint32Array( 1024 );

function growGalCap( minCap ) {

	const next = Math.max( minCap, Math.ceil( galCap * 1.5 ) );
	const grow3 = arr => {

		const copy = new Float32Array( next * 3 );
		copy.set( arr );
		return copy;

	};

	const growU = arr => {

		const copy = new Uint32Array( next );
		copy.set( arr );
		return copy;

	};

	tmpPos = grow3( tmpPos );
	tmpCol = grow3( tmpCol );
	tmpInvRank = growU( tmpInvRank );
	tmpOrder1 = new Uint32Array( next );
	tmpOrder2 = new Uint32Array( next );
	galCap = next;

}

// 8x8x8 LightBins scratch buffers (512 bins).
const BIN_COUNT = ANCHOR_GRID * ANCHOR_GRID * ANCHOR_GRID;
const INV_BIN_SIZE = ANCHOR_GRID / CELL_SIZE;
const BIN_SIZE = CELL_SIZE / ANCHOR_GRID;
const binTotR = new Float64Array( BIN_COUNT );
const binTotG = new Float64Array( BIN_COUNT );
const binTotB = new Float64Array( BIN_COUNT );
const binDrawnR = new Float64Array( BIN_COUNT );
const binDrawnG = new Float64Array( BIN_COUNT );
const binDrawnB = new Float64Array( BIN_COUNT );
const binMx = new Float64Array( BIN_COUNT );
const binMy = new Float64Array( BIN_COUNT );
const binMz = new Float64Array( BIN_COUNT );
const binW = new Float64Array( BIN_COUNT );
const binTotCount = new Float64Array( BIN_COUNT );
const binDrawnCount = new Uint32Array( BIN_COUNT );
const binAnchorIdx = new Int32Array( BIN_COUNT );

// Collects all global cosmic web features overlapping cell (ci, cj, ck) into
// the module feature SoA in deterministic canonical order. Returns feature count F.
function collectCellFeatures( ci, cj, ck, salt, density ) {

	const [ webOx, webOy, webOz ] = getWebOffset( salt );
	const originX = ci * CELL_SIZE, originY = cj * CELL_SIZE, originZ = ck * CELL_SIZE;
	const minX = originX - HALF_CELL, maxX = originX + HALF_CELL;
	const minY = originY - HALF_CELL, maxY = originY + HALF_CELL;
	const minZ = originZ - HALF_CELL, maxZ = originZ + HALF_CELL;

	// Cell centre in unshifted world space, then rotated into BCC feature space.
	const ux = originX + webOx, uy = originY + webOy, uz = originZ + webOz;
	const bx = R00 * ux + R10 * uy + R20 * uz;
	const by = R01 * ux + R11 * uy + R21 * uz;
	const bz = R02 * ux + R12 * uy + R22 * uz;

	const padHalf = HALF_CELL + BCC_PAD;
	const extX = ABS_RT_X * padHalf;
	const extY = ABS_RT_Y * padHalf;
	const extZ = ABS_RT_Z * padHalf;

	const uMin = Math.floor( ( bx - extX ) / WEB_STEP ) - 1;
	const uMax = Math.ceil( ( bx + extX ) / WEB_STEP ) + 1;
	const vMin = Math.floor( ( by - extY ) / WEB_STEP ) - 1;
	const vMax = Math.ceil( ( by + extY ) / WEB_STEP ) + 1;
	const wMin = Math.floor( ( bz - extZ ) / WEB_STEP ) - 1;
	const wMax = Math.ceil( ( bz + extZ ) / WEB_STEP ) + 1;

	const nu = uMax - uMin + 3;
	const nv = vMax - vMin + 3;
	const nw = wMax - wMin + 3;
	const vu = nu + 1, vv = nv + 1, vw = nw + 1;
	const voidSlots = vu * vv * vw;
	const nodeSlots = nu * nv * nw * 12;
	ensureLatticeScratch( voidSlots, nodeSlots );

	scratchStamp = ( scratchStamp + 1 ) >>> 0;
	if ( scratchStamp === 0 ) {

		evenStamp.fill( 0 );
		oddStamp.fill( 0 );
		nodeStamp.fill( 0 );
		scratchStamp = 1;

	}

	const stamp = scratchStamp;
	const u0 = uMin - 1, v0 = vMin - 1, w0 = wMin - 1;
	const ou0 = uMin - 2, ov0 = vMin - 2, ow0 = wMin - 2;
	const vStrideY = vu, vStrideZ = vu * vv;
	const nStrideY = nu, nStrideZ = nu * nv;

	function getEven( eu, ev, ew ) {

		const slot = ( ew - w0 ) * vStrideZ + ( ev - v0 ) * vStrideY + ( eu - u0 );
		if ( evenStamp[ slot ] !== stamp ) {

			evenStamp[ slot ] = stamp;
			const p = eu * 2, q = ev * 2, r = ew * 2;
			const h = hash4( p, q, r, 0x01010101 ^ salt );
			evenX[ slot ] = p * WEB_HALF_STEP + ( ( h & 0x3ff ) * ( 2 / 1023 ) - 1 ) * VOID_JITTER;
			evenY[ slot ] = q * WEB_HALF_STEP + ( ( ( h >>> 10 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * VOID_JITTER;
			evenZ[ slot ] = r * WEB_HALF_STEP + ( ( ( h >>> 20 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * VOID_JITTER;

		}

		return slot;

	}

	function getOdd( ou, ov, ow ) {

		const slot = ( ow - ow0 ) * vStrideZ + ( ov - ov0 ) * vStrideY + ( ou - ou0 );
		if ( oddStamp[ slot ] !== stamp ) {

			oddStamp[ slot ] = stamp;
			const p = ou * 2 + 1, q = ov * 2 + 1, r = ow * 2 + 1;
			const h = hash4( p, q, r, 0x01010101 ^ salt );
			oddX[ slot ] = p * WEB_HALF_STEP + ( ( h & 0x3ff ) * ( 2 / 1023 ) - 1 ) * VOID_JITTER;
			oddY[ slot ] = q * WEB_HALF_STEP + ( ( ( h >>> 10 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * VOID_JITTER;
			oddZ[ slot ] = r * WEB_HALF_STEP + ( ( ( h >>> 20 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * VOID_JITTER;

		}

		return slot;

	}

	function getNode( u, v, w, sub ) {

		const slot = ( ( ( w - w0 ) * nStrideZ + ( v - v0 ) * nStrideY + ( u - u0 ) ) * 12 ) + sub;
		if ( nodeStamp[ slot ] !== stamp ) {

			nodeStamp[ slot ] = stamp;
			const tv = TET_VERTS[ sub ];
			const e0 = getEven( u, v, w );
			const e1 = getEven( u + ( tv[ 0 ] >> 1 ), v + ( tv[ 1 ] >> 1 ), w + ( tv[ 2 ] >> 1 ) );
			const o0 = getOdd( u + ( ( tv[ 3 ] - 1 ) >> 1 ), v + ( ( tv[ 4 ] - 1 ) >> 1 ), w + ( ( tv[ 5 ] - 1 ) >> 1 ) );
			const o1 = getOdd( u + ( ( tv[ 6 ] - 1 ) >> 1 ), v + ( ( tv[ 7 ] - 1 ) >> 1 ), w + ( ( tv[ 8 ] - 1 ) >> 1 ) );

			const nh = hash4( u, v, w, ( 0x1000 | sub ) ^ salt );
			const cx = 0.25 * ( evenX[ e0 ] + evenX[ e1 ] + oddX[ o0 ] + oddX[ o1 ] ) + ( ( nh & 0x3ff ) * ( 2 / 1023 ) - 1 ) * NODE_JITTER;
			const cy = 0.25 * ( evenY[ e0 ] + evenY[ e1 ] + oddY[ o0 ] + oddY[ o1 ] ) + ( ( ( nh >>> 10 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * NODE_JITTER;
			const cz = 0.25 * ( evenZ[ e0 ] + evenZ[ e1 ] + oddZ[ o0 ] + oddZ[ o1 ] ) + ( ( ( nh >>> 20 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * NODE_JITTER;

			nodeX[ slot ] = R00 * cx + R01 * cy + R02 * cz;
			nodeY[ slot ] = R10 * cx + R11 * cy + R12 * cz;
			nodeZ[ slot ] = R20 * cx + R21 * cy + R22 * cz;

			const um = hash32( nh ^ 0x517cc1b7 ) * INV_2P32;
			const u2 = um * um, u4 = u2 * u2;
			nodeMass[ slot ] = 0.02 + 1.8 * u4 * u2 * um;
			nodeHash[ slot ] = nh;

		}

		return slot;

	}

	const meanPerBcc = density * WEB_CELL_VOL_GLY3;
	const nodeRate = ( 0.19 * meanPerBcc ) / ( 12 * MEAN_NODE_MASS_SQ );
	const edgeRate = ( 0.69 * meanPerBcc ) / ( 24 * MEAN_EDGE_STRENGTH * EDGE_EFF_LEN );
	const wallRate = ( 0.12 * meanPerBcc ) / ( MEAN_WALL_OPACITY * WALL_AREA_EFF );
	const wallPad = MAX_WARP + 5600;

	let F = 0;

	function pushNode( u, v, w, sub ) {

		const s = getNode( u, v, w, sub );
		const ax = nodeX[ s ], ay = nodeY[ s ], az = nodeZ[ s ];
		const mass = nodeMass[ s ];
		const widthFactor = 0.6 + 0.54 * mass;
		const pad = MAX_WARP + 19600 * widthFactor;
		const wx = ax - webOx, wy = ay - webOy, wz = az - webOz;
		if ( wx + pad < minX || wx - pad >= maxX ||
			wy + pad < minY || wy - pad >= maxY ||
			wz + pad < minZ || wz - pad >= maxZ ) return;

		const mod = featureMod( wx, wy, wz, salt );
		const lambda = nodeRate * mass * mass * mod;
		const base = Math.floor( lambda );
		const nh = nodeHash[ s ];
		const count = base + ( hash32( nh ^ 0x3c6ef372 ) * INV_2P32 < lambda - base ? 1 : 0 );
		if ( count <= 0 ) return;

		if ( F >= featCap ) growFeatCap( F + 1 );
		fKind[ F ] = 0;
		fCount[ F ] = count;
		fHash[ F ] = nh;
		fAx[ F ] = ax;
		fAy[ F ] = ay;
		fAz[ F ] = az;
		fP0[ F ] = mass;
		fP1[ F ] = widthFactor;
		fP2[ F ] = 0;
		F ++;

	}

	function pushEdge( slotA, slotB, eh ) {

		const ax = nodeX[ slotA ], ay = nodeY[ slotA ], az = nodeZ[ slotA ];
		const bx = nodeX[ slotB ], by = nodeY[ slotB ], bz = nodeZ[ slotB ];
		const dx = bx - ax, dy = by - ay, dz = bz - az;
		const len = Math.hypot( dx, dy, dz );
		if ( len < 35 ) return;

		const h2 = hash32( eh ^ 0x9e3779b9 );
		const width = ( 0.003 + 0.008 * ( ( h2 & 0xffff ) * ( 1 / 65536 ) ) ) * HALF_CELL;
		const pad = MAX_WARP + 4.5 * width;

		const xLo = ( ax < bx ? ax : bx ) - webOx;
		const xHi = ( ax > bx ? ax : bx ) - webOx;
		if ( xHi + pad < minX || xLo - pad >= maxX ) return;
		const yLo = ( ay < by ? ay : by ) - webOy;
		const yHi = ( ay > by ? ay : by ) - webOy;
		if ( yHi + pad < minY || yLo - pad >= maxY ) return;
		const zLo = ( az < bz ? az : bz ) - webOz;
		const zHi = ( az > bz ? az : bz ) - webOz;
		if ( zHi + pad < minZ || zLo - pad >= maxZ ) return;

		const uStr = ( eh & 0xffff ) * ( 1 / 65536 );
		const strength = ( 0.09 + 0.5 * ( nodeMass[ slotA ] + nodeMass[ slotB ] ) ) * ( 0.08 + 2.5 * uStr * uStr );
		const mod = featureMod( 0.5 * ( ax + bx ) - webOx, 0.5 * ( ay + by ) - webOy, 0.5 * ( az + bz ) - webOz, salt );
		const lambda = edgeRate * len * strength * mod;
		const base = Math.floor( lambda );
		const count = base + ( hash32( eh ^ 0xbb67ae85 ) * INV_2P32 < lambda - base ? 1 : 0 );
		if ( count <= 0 ) return;

		if ( F >= featCap ) growFeatCap( F + 1 );
		fKind[ F ] = 1;
		fCount[ F ] = count;
		fHash[ F ] = eh;
		fAx[ F ] = ax;
		fAy[ F ] = ay;
		fAz[ F ] = az;
		fBx[ F ] = dx;
		fBy[ F ] = dy;
		fBz[ F ] = dz;
		fP0[ F ] = width;
		fP1[ F ] = ( h2 >>> 16 ) * ( 1 / 65536 ); // knot position along filament
		fP2[ F ] = strength;
		F ++;

	}

	const polySlots = new Int32Array( 6 );

	function pushWall( nVerts, wh ) {

		const uOp = ( wh & 0xffff ) * ( 1 / 65536 );
		const opacity = uOp * uOp;
		if ( opacity < 1e-6 ) return;

		let cx = 0, cy = 0, cz = 0;
		let xLo = Infinity, xHi = - Infinity, yLo = Infinity, yHi = - Infinity, zLo = Infinity, zHi = - Infinity;
		for ( let i = 0; i < nVerts; i ++ ) {

			const s = polySlots[ i ];
			const x = nodeX[ s ], y = nodeY[ s ], z = nodeZ[ s ];
			cx += x; cy += y; cz += z;
			if ( x < xLo ) xLo = x; if ( x > xHi ) xHi = x;
			if ( y < yLo ) yLo = y; if ( y > yHi ) yHi = y;
			if ( z < zLo ) zLo = z; if ( z > zHi ) zHi = z;

		}

		if ( xHi - webOx + wallPad < minX || xLo - webOx - wallPad >= maxX ||
			yHi - webOy + wallPad < minY || yLo - webOy - wallPad >= maxY ||
			zHi - webOz + wallPad < minZ || zLo - webOz - wallPad >= maxZ ) return;

		const invN = 1 / nVerts;
		cx *= invN; cy *= invN; cz *= invN;
		const mod = featureMod( cx - webOx, cy - webOy, cz - webOz, salt );
		const baseRate = wallRate * opacity * mod;

		for ( let i = 0; i < nVerts; i ++ ) {

			const sa = polySlots[ i ];
			const sb = polySlots[ i + 1 < nVerts ? i + 1 : 0 ];
			const ax = nodeX[ sa ] - cx, ay = nodeY[ sa ] - cy, az = nodeZ[ sa ] - cz;
			const bx = nodeX[ sb ] - cx, by = nodeY[ sb ] - cy, bz = nodeZ[ sb ] - cz;

			// Per-triangle AABB cull against cell box.
			const txLo = Math.min( cx, cx + ax, cx + bx ) - webOx;
			const txHi = Math.max( cx, cx + ax, cx + bx ) - webOx;
			if ( txHi + wallPad < minX || txLo - wallPad >= maxX ) continue;
			const tyLo = Math.min( cy, cy + ay, cy + by ) - webOy;
			const tyHi = Math.max( cy, cy + ay, cy + by ) - webOy;
			if ( tyHi + wallPad < minY || tyLo - wallPad >= maxY ) continue;
			const tzLo = Math.min( cz, cz + az, cz + bz ) - webOz;
			const tzHi = Math.max( cz, cz + az, cz + bz ) - webOz;
			if ( tzHi + wallPad < minZ || tzLo - wallPad >= maxZ ) continue;

			const crx = ay * bz - az * by;
			const cry = az * bx - ax * bz;
			const crz = ax * by - ay * bx;
			const area = 0.5 * Math.hypot( crx, cry, crz );
			const lambda = baseRate * area;
			const base = Math.floor( lambda );
			const th = hash2( wh, 0x6a09e667 + i );
			const count = base + ( hash32( th ^ 0xa54ff53a ) * INV_2P32 < lambda - base ? 1 : 0 );
			if ( count <= 0 ) continue;

			if ( F >= featCap ) growFeatCap( F + 1 );
			fKind[ F ] = 2;
			fCount[ F ] = count;
			fHash[ F ] = th;
			fAx[ F ] = cx;
			fAy[ F ] = cy;
			fAz[ F ] = cz;
			fBx[ F ] = ax;
			fBy[ F ] = ay;
			fBz[ F ] = az;
			fCx[ F ] = bx;
			fCy[ F ] = by;
			fCz[ F ] = bz;
			fP0[ F ] = 2800;
			fP1[ F ] = 0;
			fP2[ F ] = 0;
			F ++;

		}

	}

	// Enumerate BCC cells in strict canonical (u, v, w) order.
	for ( let u = uMin; u <= uMax; u ++ ) {

		const cu = ( 2 * u + 0.25 ) * WEB_HALF_STEP;
		for ( let v = vMin; v <= vMax; v ++ ) {

			const cv = ( 2 * v + 0.25 ) * WEB_HALF_STEP;
			for ( let w = wMin; w <= wMax; w ++ ) {

				const cw = ( 2 * w + 0.25 ) * WEB_HALF_STEP;
				// Reject BCC cells outside the padded world-space cell cube.
				const wx = R00 * cu + R01 * cv + R02 * cw - webOx;
				if ( Math.abs( wx - originX ) > padHalf ) continue;
				const wy = R10 * cu + R11 * cv + R12 * cw - webOy;
				if ( Math.abs( wy - originY ) > padHalf ) continue;
				const wz = R20 * cu + R21 * cv + R22 * cw - webOz;
				if ( Math.abs( wz - originZ ) > padHalf ) continue;

				// 1. 12 nodes.
				for ( let sub = 0; sub < 12; sub ++ ) pushNode( u, v, w, sub );

				// 2. 12 even-edge filaments + 3 even-edge square walls.
				for ( let axis = 0; axis < 3; axis ++ ) {

					const baseSub = axis * 4;
					for ( let s = 0; s < 4; s ++ ) {

						const slotA = getNode( u, v, w, baseSub + s );
						const slotB = getNode( u, v, w, baseSub + ( ( s + 1 ) & 3 ) );
						polySlots[ s ] = slotA;
						pushEdge( slotA, slotB, hash4( u, v, w, ( 0x2000 | ( baseSub + s ) ) ^ salt ) );

					}

					pushWall( 4, hash4( u, v, w, ( 0x3000 | axis ) ^ salt ) );

				}

				// 3. 12 odd-edge filaments + 3 odd-edge square walls.
				for ( let sq = 0; sq < 3; sq ++ ) {

					const loop = ODD_SQUARES[ sq ];
					for ( let s = 0; s < 4; s ++ ) {

						const a = loop[ s ];
						polySlots[ s ] = getNode( u + a[ 0 ], v + a[ 1 ], w + a[ 2 ], a[ 3 ] );

					}

					for ( let s = 0; s < 4; s ++ ) {

						pushEdge( polySlots[ s ], polySlots[ ( s + 1 ) & 3 ], hash4( u, v, w, ( 0x2100 | ( sq * 4 + s ) ) ^ salt ) );

					}

					pushWall( 4, hash4( u, v, w, ( 0x3100 | sq ) ^ salt ) );

				}

				// 4. 8 hexagonal walls around even vertex (2u, 2v, 2w).
				for ( let hx = 0; hx < 8; hx ++ ) {

					const hex = HEX_WALLS[ hx ];
					for ( let s = 0; s < 6; s ++ ) {

						const a = hex[ s ];
						polySlots[ s ] = getNode( u + a[ 0 ], v + a[ 1 ], w + a[ 2 ], a[ 3 ] );

					}

					pushWall( 6, hash4( u, v, w, ( 0x3200 | hx ) ^ salt ) );

				}

			}

		}

	}

	return F;

}

// Shared candidate evaluator: writes [lx, ly, lz, cr, cg, cb] to out6 and
// returns the 20-bit rank, or -1 if the candidate lies outside the cell/ball.
const _cand = new Float64Array( 6 );

function evalCandidate( f, m, originX, originY, originZ, minX, maxX, minY, maxY, minZ, maxZ, webOx, webOy, webOz, interior, isHome ) {

	const kind = fKind[ f ];
	const count = fCount[ f ];
	const fh = fHash[ f ];
	const h0 = hash2( fh, m );
	const h1 = hash32( h0 ^ 0x9e3779b9 );
	const h2 = hash32( h0 ^ 0x85ebca6b );
	const h3 = hash32( h0 ^ 0xc2b2ae35 );
	const h4 = hash32( h0 ^ 0x27d4eb2d );
	const h5 = hash32( h0 ^ 0x165667b1 );

	// Stratified strictly-decreasing quantile in (0, 1].
	const rLight = ( h0 >>> 8 ) * ( 1 / 16777216 );
	const uLight = 1 - ( m + rLight ) / count;

	let bx, by, bz, w, heat, light;
	if ( kind === 0 ) {

		bx = fAx[ f ];
		by = fAy[ f ];
		bz = fAz[ f ];
		const uW = ( h1 & 0xffff ) * ( 1 / 65536 );
		w = ( 1750 + 8050 * uW * uW ) * fP1[ f ];
		heat = Math.min( 1, 0.42 * fP0[ f ] + 0.4 * ( ( h1 >>> 16 ) * ( 1 / 65536 ) ) );
		light = 0.45 + 2.55 * uLight * uLight * uLight;

	} else if ( kind === 1 ) {

		let uAlong;
		if ( ( h1 & 0xffff ) < 9830 ) { // 9830 / 65536 ≈ 0.15

			uAlong = fP1[ f ] + norm8( hash32( h1 ^ 0x6a09e667 ) ) * 0.08;
			if ( uAlong < 0 ) uAlong = 0;
			else if ( uAlong > 1 ) uAlong = 1;

		} else {

			uAlong = ( h1 >>> 16 ) * ( 1 / 65536 );

		}

		bx = fAx[ f ] + fBx[ f ] * uAlong;
		by = fAy[ f ] + fBy[ f ] * uAlong;
		bz = fAz[ f ] + fBz[ f ] * uAlong;
		const uW = ( h2 & 0xffff ) * ( 1 / 65536 );
		w = fP0[ f ] * ( 0.45 + 1.8 * uW * uW * uW );
		const uH = ( h2 >>> 16 ) * ( 1 / 65536 );
		heat = Math.min( 0.85, uH * uH * uH * 0.58 + 0.11 * fP2[ f ] );
		const u2 = uLight * uLight;
		light = 0.24 + 1.4 * u2 * u2;

	} else {

		const su = Math.sqrt( ( h1 & 0xffff ) * ( 1 / 65536 ) );
		const sv = su * ( ( h1 >>> 16 ) * ( 1 / 65536 ) );
		const wa = su - sv;
		bx = fAx[ f ] + fBx[ f ] * wa + fCx[ f ] * sv;
		by = fAy[ f ] + fBy[ f ] * wa + fCy[ f ] * sv;
		bz = fAz[ f ] + fBz[ f ] * wa + fCz[ f ] * sv;
		w = 2800;
		heat = ( h2 & 0xffff ) * ( 0.18 / 65536 );
		light = 0.13 + 0.2 * uLight;

	}

	const sx = bx * INV_HALF_CELL, sy = by * INV_HALF_CELL, sz = bz * INV_HALF_CELL;
	const wx = bx + 11550 * fastSin( 11 * sy - 6 * sz ) + 2100 * fastSin( 30 * sz + 13 * sx );
	const wy = by + 11200 * fastSin( 9 * sz + 5 * sx ) + 2450 * fastSin( 27 * sx - 9 * sy );
	const wz = bz + 12250 * fastSin( 8 * sx - 7 * sy ) + 2100 * fastSin( 31 * sy + 16 * sz );

	const gx = wx + norm8( h3 ) * w - webOx;
	if ( gx < minX || gx >= maxX ) return - 1;
	const gy = wy + norm8( h4 ) * w - webOy;
	if ( gy < minY || gy >= maxY ) return - 1;
	const gz = wz + norm8( h5 ) * w - webOz;
	if ( gz < minZ || gz >= maxZ ) return - 1;

	if ( ! interior || isHome ) {

		const r2 = gx * gx + gy * gy + gz * gz;
		if ( ! interior && r2 > UNIVERSE_RADIUS_SQ ) return - 1;
		if ( isHome && r2 < HOME_EXCLUSION_SQ ) return - 1;

	}

	_cand[ 0 ] = gx - originX;
	_cand[ 1 ] = gy - originY;
	_cand[ 2 ] = gz - originZ;
	_cand[ 3 ] = Math.max( 0.1, light * Math.min( 1, 0.39 + 1.15 * heat ) );
	_cand[ 4 ] = Math.max( 0.1, light * ( 0.64 + 0.44 * heat - 0.39 * heat * heat * heat ) );
	_cand[ 5 ] = light * Math.min( 1, 1.4 - 1.04 * heat );

	let rank = Math.floor( light * RANK_SCALE );
	if ( rank < 0 ) rank = 0;
	else if ( rank > 0xfffff ) rank = 0xfffff;
	return rank;

}

// --- LightBins-style anchor & cell glow accumulation ---

function resetBins() {

	binTotR.fill( 0 );
	binTotG.fill( 0 );
	binTotB.fill( 0 );
	binDrawnR.fill( 0 );
	binDrawnG.fill( 0 );
	binDrawnB.fill( 0 );
	binMx.fill( 0 );
	binMy.fill( 0 );
	binMz.fill( 0 );
	binW.fill( 0 );
	binTotCount.fill( 0 );
	binDrawnCount.fill( 0 );
	binAnchorIdx.fill( - 1 );

}

function binIndexFor( lx, ly, lz ) {

	let bx = ( ( lx + HALF_CELL ) * INV_BIN_SIZE ) | 0;
	let by = ( ( ly + HALF_CELL ) * INV_BIN_SIZE ) | 0;
	let bz = ( ( lz + HALF_CELL ) * INV_BIN_SIZE ) | 0;
	if ( bx < 0 ) bx = 0; else if ( bx >= ANCHOR_GRID ) bx = ANCHOR_GRID - 1;
	if ( by < 0 ) by = 0; else if ( by >= ANCHOR_GRID ) by = ANCHOR_GRID - 1;
	if ( bz < 0 ) bz = 0; else if ( bz >= ANCHOR_GRID ) bz = ANCHOR_GRID - 1;
	return ( bz << 6 ) | ( by << 3 ) | bx;

}

function featureMeanRGB( kind, p0, p2, out ) {

	let light, heat;
	if ( kind === 0 ) {

		light = 1.0875;
		heat = Math.min( 1, 0.42 * p0 + 0.2 );

	} else if ( kind === 1 ) {

		light = 0.52;
		heat = Math.min( 0.85, 0.145 + 0.11 * p2 );

	} else {

		light = 0.23;
		heat = 0.09;

	}

	out[ 0 ] = Math.max( 0.1, light * Math.min( 1, 0.39 + 1.15 * heat ) );
	out[ 1 ] = Math.max( 0.1, light * ( 0.64 + 0.44 * heat - 0.39 * heat * heat * heat ) );
	out[ 2 ] = light * Math.min( 1, 1.4 - 1.04 * heat );

}

// Deposits feature-level analytical total light into the 8x8x8 LightBins grid.
function accumulateFeatureBins( F, originX, originY, originZ, minX, maxX, minY, maxY, minZ, maxZ, webOx, webOy, webOz, interior, isHome ) {

	const wp = [ 0, 0, 0 ], rgb = [ 0, 0, 0 ];

	const deposit = ( bx, by, bz, shareCount, r, g, b ) => {

		warpGlobal( bx, by, bz, wp );
		const gx = wp[ 0 ] - webOx;
		const gy = wp[ 1 ] - webOy;
		const gz = wp[ 2 ] - webOz;
		if ( gx < minX || gx >= maxX || gy < minY || gy >= maxY || gz < minZ || gz >= maxZ ) return;
		if ( ! interior && gx * gx + gy * gy + gz * gz > UNIVERSE_RADIUS_SQ ) return;
		const lx = gx - originX, ly = gy - originY, lz = gz - originZ;
		const bin = binIndexFor( lx, ly, lz );
		const sr = r * shareCount, sg = g * shareCount, sb = b * shareCount;
		const w = ( sr + sg + sb ) * ( 1 / 3 );
		binTotR[ bin ] += sr;
		binTotG[ bin ] += sg;
		binTotB[ bin ] += sb;
		binMx[ bin ] += lx * w;
		binMy[ bin ] += ly * w;
		binMz[ bin ] += lz * w;
		binW[ bin ] += w;
		binTotCount[ bin ] += shareCount;

	};

	if ( isHome ) {

		const bin = binIndexFor( 0, 0, 0 );
		binTotR[ bin ] += 2;
		binTotG[ bin ] += 1.6;
		binTotB[ bin ] += 1;
		binW[ bin ] += ( 2 + 1.6 + 1 ) / 3;
		binTotCount[ bin ] += 1;

	}

	for ( let f = 0; f < F; f ++ ) {

		const kind = fKind[ f ];
		const count = fCount[ f ];
		featureMeanRGB( kind, fP0[ f ], fP2[ f ], rgb );
		if ( kind === 0 ) {

			deposit( fAx[ f ], fAy[ f ], fAz[ f ], count, rgb[ 0 ], rgb[ 1 ], rgb[ 2 ] );

		} else if ( kind === 1 ) {

			// Split filament across two quarter-points so straddling filaments divide smoothly.
			const half = count * 0.5;
			deposit( fAx[ f ] + 0.25 * fBx[ f ], fAy[ f ] + 0.25 * fBy[ f ], fAz[ f ] + 0.25 * fBz[ f ], half, rgb[ 0 ], rgb[ 1 ], rgb[ 2 ] );
			deposit( fAx[ f ] + 0.75 * fBx[ f ], fAy[ f ] + 0.75 * fBy[ f ], fAz[ f ] + 0.75 * fBz[ f ], half, rgb[ 0 ], rgb[ 1 ], rgb[ 2 ] );

		} else {

			deposit(
				fAx[ f ] + ( fBx[ f ] + fCx[ f ] ) * ( 1 / 3 ),
				fAy[ f ] + ( fBy[ f ] + fCy[ f ] ) * ( 1 / 3 ),
				fAz[ f ] + ( fBz[ f ] + fCz[ f ] ) * ( 1 / 3 ),
				count, rgb[ 0 ], rgb[ 1 ], rgb[ 2 ]
			);

		}

	}

}

function finalizeBins( originX, originY, originZ, positions, colors, count, exactFull, includeAnchors ) {

	if ( exactFull ) {

		for ( let i = 0; i < count; i ++ ) {

			const k = i * 3;
			const lx = positions[ k ], ly = positions[ k + 1 ], lz = positions[ k + 2 ];
			const cr = colors[ k ], cg = colors[ k + 1 ], cb = colors[ k + 2 ];
			const bin = binIndexFor( lx, ly, lz );
			const w = ( cr + cg + cb ) * ( 1 / 3 );
			binTotR[ bin ] += cr;
			binTotG[ bin ] += cg;
			binTotB[ bin ] += cb;
			binDrawnR[ bin ] += cr;
			binDrawnG[ bin ] += cg;
			binDrawnB[ bin ] += cb;
			binMx[ bin ] += lx * w;
			binMy[ bin ] += ly * w;
			binMz[ bin ] += lz * w;
			binW[ bin ] += w;
			binTotCount[ bin ] += 1;
			binDrawnCount[ bin ] += 1;
			if ( binAnchorIdx[ bin ] === - 1 ) binAnchorIdx[ bin ] = i;

		}

	} else if ( positions && count > 0 ) {

		for ( let i = 0; i < count; i ++ ) {

			const k = i * 3;
			const lx = positions[ k ], ly = positions[ k + 1 ], lz = positions[ k + 2 ];
			const cr = colors[ k ], cg = colors[ k + 1 ], cb = colors[ k + 2 ];
			const bin = binIndexFor( lx, ly, lz );
			binDrawnR[ bin ] += cr;
			binDrawnG[ bin ] += cg;
			binDrawnB[ bin ] += cb;
			binDrawnCount[ bin ] += 1;
			if ( binAnchorIdx[ bin ] === - 1 ) binAnchorIdx[ bin ] = i;
			if ( binW[ bin ] === 0 ) {

				const w = ( cr + cg + cb ) * ( 1 / 3 );
				binMx[ bin ] += lx * w;
				binMy[ bin ] += ly * w;
				binMz[ bin ] += lz * w;
				binW[ bin ] += w;

			}

		}

	}

	let occupied = 0;
	let cellR = 0, cellG = 0, cellB = 0;
	let cellUnresR = 0, cellUnresG = 0, cellUnresB = 0;
	let cellMx = 0, cellMy = 0, cellMz = 0, cellW = 0;
	let totalCount = 0, unresolvedTotal = 0;

	for ( let b = 0; b < BIN_COUNT; b ++ ) {

		if ( binTotCount[ b ] <= 0 && binDrawnCount[ b ] === 0 ) continue;
		occupied ++;
		const tr = binTotR[ b ] > binDrawnR[ b ] ? binTotR[ b ] : binDrawnR[ b ];
		const tg = binTotG[ b ] > binDrawnG[ b ] ? binTotG[ b ] : binDrawnG[ b ];
		const tb = binTotB[ b ] > binDrawnB[ b ] ? binTotB[ b ] : binDrawnB[ b ];
		const ur = exactFull ? 0 : Math.max( 0, tr - binDrawnR[ b ] );
		const ug = exactFull ? 0 : Math.max( 0, tg - binDrawnG[ b ] );
		const ub = exactFull ? 0 : Math.max( 0, tb - binDrawnB[ b ] );
		const tc = exactFull ? binDrawnCount[ b ] : Math.max( Math.round( binTotCount[ b ] ), binDrawnCount[ b ] );
		const uc = exactFull ? 0 : Math.max( 0, tc - binDrawnCount[ b ] );

		const bw = binW[ b ];
		let px, py, pz;
		if ( bw > 0 ) {

			px = binMx[ b ] / bw;
			py = binMy[ b ] / bw;
			pz = binMz[ b ] / bw;

		} else {

			px = ( ( b & 7 ) + 0.5 ) * BIN_SIZE - HALF_CELL;
			py = ( ( ( b >>> 3 ) & 7 ) + 0.5 ) * BIN_SIZE - HALF_CELL;
			pz = ( ( b >>> 6 ) + 0.5 ) * BIN_SIZE - HALF_CELL;

		}

		const tw = ( tr + tg + tb ) * ( 1 / 3 );
		cellR += tr; cellG += tg; cellB += tb;
		cellUnresR += ur; cellUnresG += ug; cellUnresB += ub;
		cellMx += px * tw; cellMy += py * tw; cellMz += pz * tw; cellW += tw;
		totalCount += tc;
		unresolvedTotal += uc;

	}

	const clx = cellW > 0 ? cellMx / cellW : 0;
	const cly = cellW > 0 ? cellMy / cellW : 0;
	const clz = cellW > 0 ? cellMz / cellW : 0;

	const cellGlow = {
		localKly: [ clx, cly, clz ],
		worldKly: [ originX + clx, originY + cly, originZ + clz ],
		rgb: [ cellR, cellG, cellB ],
		unresolvedRgb: [ cellUnresR, cellUnresG, cellUnresB ],
		count: totalCount,
		unresolvedCount: unresolvedTotal
	};

	if ( ! includeAnchors ) return { cellGlow, anchors: null, totalCount };

	const aPos = new Float32Array( occupied * 3 );
	const aRgb = new Float32Array( occupied * 3 );
	const aUnres = new Float32Array( occupied * 3 );
	const aCounts = new Uint32Array( occupied );
	const aUnresCounts = new Uint32Array( occupied );
	const aIndices = new Int32Array( occupied );

	let out = 0;
	for ( let b = 0; b < BIN_COUNT; b ++ ) {

		if ( binTotCount[ b ] <= 0 && binDrawnCount[ b ] === 0 ) continue;
		const tr = binTotR[ b ] > binDrawnR[ b ] ? binTotR[ b ] : binDrawnR[ b ];
		const tg = binTotG[ b ] > binDrawnG[ b ] ? binTotG[ b ] : binDrawnG[ b ];
		const tb = binTotB[ b ] > binDrawnB[ b ] ? binTotB[ b ] : binDrawnB[ b ];
		const ur = exactFull ? 0 : Math.max( 0, tr - binDrawnR[ b ] );
		const ug = exactFull ? 0 : Math.max( 0, tg - binDrawnG[ b ] );
		const ub = exactFull ? 0 : Math.max( 0, tb - binDrawnB[ b ] );
		const tc = exactFull ? binDrawnCount[ b ] : Math.max( Math.round( binTotCount[ b ] ), binDrawnCount[ b ] );
		const uc = exactFull ? 0 : Math.max( 0, tc - binDrawnCount[ b ] );

		const bw = binW[ b ];
		const k = out * 3;
		if ( bw > 0 ) {

			aPos[ k ] = binMx[ b ] / bw;
			aPos[ k + 1 ] = binMy[ b ] / bw;
			aPos[ k + 2 ] = binMz[ b ] / bw;

		} else {

			aPos[ k ] = ( ( b & 7 ) + 0.5 ) * BIN_SIZE - HALF_CELL;
			aPos[ k + 1 ] = ( ( ( b >>> 3 ) & 7 ) + 0.5 ) * BIN_SIZE - HALF_CELL;
			aPos[ k + 2 ] = ( ( b >>> 6 ) + 0.5 ) * BIN_SIZE - HALF_CELL;

		}

		aRgb[ k ] = tr;
		aRgb[ k + 1 ] = tg;
		aRgb[ k + 2 ] = tb;
		aUnres[ k ] = ur;
		aUnres[ k + 1 ] = ug;
		aUnres[ k + 2 ] = ub;
		aCounts[ out ] = tc;
		aUnresCounts[ out ] = uc;
		aIndices[ out ] = binAnchorIdx[ b ];
		out ++;

	}

	const anchors = {
		grid: ANCHOR_GRID,
		count: occupied,
		positions: aPos,
		rgb: aRgb,
		unresolvedRgb: aUnres,
		counts: aCounts,
		unresolvedCounts: aUnresCounts,
		indices: aIndices
	};

	return { cellGlow, anchors, totalCount };

}

// --- Cell generation (exact prefix property across all limits) ---

/**
 * Generates galaxies inside a cell, ordered brightest first with an exact
 * prefix property: limit N is bit-for-bit identical to the first N galaxies
 * of the full cell. Returns cell-local Float32 positions, linear RGB colours,
 * and LightBins-style anchor and cell glow.
 */
export function generateCell( cell, options = {} ) {

	const coords = unpackCell( cell );
	const [ ci, cj, ck ] = coords;
	const originX = ci * CELL_SIZE, originY = cj * CELL_SIZE, originZ = ck * CELL_SIZE;
	const originKly = [ originX, originY, originZ ];

	const limit = options.limit === undefined ? Infinity : Math.max( 0, Math.floor( options.limit ) );
	const salt = typeof options.seed === 'number' ? ( options.seed >>> 0 ) : seedSalt( options.seed ?? '' );
	const density = options.density ?? MEAN_GALAXY_DENSITY;
	const wantAnchors = options.anchors !== false;
	const wantGlow = options.glow !== false;

	if ( ! cellExists( ci, cj, ck ) ) {

		return {
			cell, coords, originKly, count: 0, totalCount: 0, isFull: true,
			positions: new Float32Array( 0 ), colors: new Float32Array( 0 ),
			cellGlow: { localKly: [ 0, 0, 0 ], worldKly: [ originX, originY, originZ ], rgb: [ 0, 0, 0 ], unresolvedRgb: [ 0, 0, 0 ], count: 0, unresolvedCount: 0 },
			anchors: wantAnchors ? { grid: ANCHOR_GRID, count: 0, positions: new Float32Array( 0 ), rgb: new Float32Array( 0 ), unresolvedRgb: new Float32Array( 0 ), counts: new Uint32Array( 0 ), unresolvedCounts: new Uint32Array( 0 ), indices: new Int32Array( 0 ) } : null
		};

	}

	const interior = isInteriorCell( ci, cj, ck );
	const isHome = cell === HOME_CELL;
	const minX = originX - HALF_CELL, maxX = originX + HALF_CELL;
	const minY = originY - HALF_CELL, maxY = originY + HALF_CELL;
	const minZ = originZ - HALF_CELL, maxZ = originZ + HALF_CELL;
	const [ webOx, webOy, webOz ] = getWebOffset( salt );

	const F = collectCellFeatures( ci, cj, ck, salt, density );

	let positions, colors, outCount, exactTotal = - 1, isFull = false;

	if ( limit === 0 ) {

		positions = new Float32Array( 0 );
		colors = new Float32Array( 0 );
		outCount = 0;

	} else if ( limit <= HEAP_THRESHOLD ) {

		// Path 1: Binary max-heap merge over strictly-decreasing feature streams.
		ensureHeapCap( F );
		let heapSize = 0;

		for ( let f = 0; f < F; f ++ ) {

			const fc = fCount[ f ];
			let m = 0, rank = - 1;
			while ( m < fc ) {

				rank = evalCandidate( f, m, originX, originY, originZ, minX, maxX, minY, maxY, minZ, maxZ, webOx, webOy, webOz, interior, isHome );
				m ++;
				if ( rank >= 0 ) break;

			}

			if ( rank >= 0 ) {

				featNextM[ f ] = m;
				const k = f * 3;
				featCurPos[ k ] = _cand[ 0 ];
				featCurPos[ k + 1 ] = _cand[ 1 ];
				featCurPos[ k + 2 ] = _cand[ 2 ];
				featCurCol[ k ] = _cand[ 3 ];
				featCurCol[ k + 1 ] = _cand[ 4 ];
				featCurCol[ k + 2 ] = _cand[ 5 ];

				// Sift up into max-heap ordered by (descending rank, ascending f).
				let idx = heapSize ++;
				while ( idx > 0 ) {

					const parent = ( idx - 1 ) >>> 1;
					const pf = heapFeat[ parent ], pr = heapRank[ parent ];
					if ( rank > pr || ( rank === pr && f < pf ) ) {

						heapFeat[ idx ] = pf;
						heapRank[ idx ] = pr;
						idx = parent;

					} else {

						break;

					}

				}

				heapFeat[ idx ] = f;
				heapRank[ idx ] = rank;

			}

		}

		positions = new Float32Array( limit * 3 );
		colors = new Float32Array( limit * 3 );
		outCount = 0;

		if ( isHome ) {

			positions[ 0 ] = 0; positions[ 1 ] = 0; positions[ 2 ] = 0;
			colors[ 0 ] = 2; colors[ 1 ] = 1.6; colors[ 2 ] = 1;
			outCount = 1;

		}

		while ( outCount < limit && heapSize > 0 ) {

			const f = heapFeat[ 0 ];
			const fk = f * 3, ok = outCount * 3;
			positions[ ok ] = featCurPos[ fk ];
			positions[ ok + 1 ] = featCurPos[ fk + 1 ];
			positions[ ok + 2 ] = featCurPos[ fk + 2 ];
			colors[ ok ] = featCurCol[ fk ];
			colors[ ok + 1 ] = featCurCol[ fk + 1 ];
			colors[ ok + 2 ] = featCurCol[ fk + 2 ];
			outCount ++;

			// Advance feature f to its next inside-cell galaxy.
			const fc = fCount[ f ];
			let m = featNextM[ f ], rank = - 1;
			while ( m < fc ) {

				rank = evalCandidate( f, m, originX, originY, originZ, minX, maxX, minY, maxY, minZ, maxZ, webOx, webOy, webOz, interior, isHome );
				m ++;
				if ( rank >= 0 ) break;

			}

			let rf, rr;
			if ( rank >= 0 ) {

				featNextM[ f ] = m;
				featCurPos[ fk ] = _cand[ 0 ];
				featCurPos[ fk + 1 ] = _cand[ 1 ];
				featCurPos[ fk + 2 ] = _cand[ 2 ];
				featCurCol[ fk ] = _cand[ 3 ];
				featCurCol[ fk + 1 ] = _cand[ 4 ];
				featCurCol[ fk + 2 ] = _cand[ 5 ];
				rf = f;
				rr = rank;

			} else {

				heapSize --;
				if ( heapSize === 0 ) break;
				rf = heapFeat[ heapSize ];
				rr = heapRank[ heapSize ];

			}

			// Sift down from root.
			let idx = 0;
			while ( true ) {

				const left = ( idx << 1 ) + 1;
				if ( left >= heapSize ) break;
				let best = left;
				let bf = heapFeat[ left ], br = heapRank[ left ];
				const right = left + 1;
				if ( right < heapSize ) {

					const rtf = heapFeat[ right ], rtr = heapRank[ right ];
					if ( rtr > br || ( rtr === br && rtf < bf ) ) {

						best = right;
						bf = rtf;
						br = rtr;

					}

				}

				if ( br > rr || ( br === rr && bf < rf ) ) {

					heapFeat[ idx ] = bf;
					heapRank[ idx ] = br;
					idx = best;

				} else {

					break;

				}

			}

			heapFeat[ idx ] = rf;
			heapRank[ idx ] = rr;

		}

		if ( outCount < limit ) {

			positions = positions.slice( 0, outCount * 3 );
			colors = colors.slice( 0, outCount * 3 );
			exactTotal = outCount;
			isFull = true;

		} else if ( heapSize === 0 ) {

			exactTotal = outCount;
			isFull = true;

		}

	} else {

		// Path 2: Linear generate + 2-pass stable 10-bit LSD radix sort.
		// Generating in ascending (f, m) order means ties in rank stay sorted
		// in exact (ascending f, ascending m) order — identical to Path 1.
		let n = 0;
		for ( let f = 0; f < F; f ++ ) {

			const fc = fCount[ f ];
			if ( n + fc > galCap ) growGalCap( n + fc );
			for ( let m = 0; m < fc; m ++ ) {

				const rank = evalCandidate( f, m, originX, originY, originZ, minX, maxX, minY, maxY, minZ, maxZ, webOx, webOy, webOz, interior, isHome );
				if ( rank < 0 ) continue;
				const k = n * 3;
				tmpPos[ k ] = _cand[ 0 ];
				tmpPos[ k + 1 ] = _cand[ 1 ];
				tmpPos[ k + 2 ] = _cand[ 2 ];
				tmpCol[ k ] = _cand[ 3 ];
				tmpCol[ k + 1 ] = _cand[ 4 ];
				tmpCol[ k + 2 ] = _cand[ 5 ];
				tmpInvRank[ n ] = 0xfffff - rank;
				n ++;

			}

		}

		// Pass 1: low 10 bits of invRank.
		radixCounts.fill( 0 );
		for ( let i = 0; i < n; i ++ ) radixCounts[ tmpInvRank[ i ] & 1023 ] ++;
		let sum = 0;
		for ( let b = 0; b < 1024; b ++ ) {

			const c = radixCounts[ b ];
			radixCounts[ b ] = sum;
			sum += c;

		}

		for ( let i = 0; i < n; i ++ ) {

			const b = tmpInvRank[ i ] & 1023;
			tmpOrder1[ radixCounts[ b ] ++ ] = i;

		}

		// Pass 2: high 10 bits of invRank.
		radixCounts.fill( 0 );
		for ( let i = 0; i < n; i ++ ) radixCounts[ ( tmpInvRank[ tmpOrder1[ i ] ] >>> 10 ) & 1023 ] ++;
		sum = 0;
		for ( let b = 0; b < 1024; b ++ ) {

			const c = radixCounts[ b ];
			radixCounts[ b ] = sum;
			sum += c;

		}

		for ( let i = 0; i < n; i ++ ) {

			const idx = tmpOrder1[ i ];
			const b = ( tmpInvRank[ idx ] >>> 10 ) & 1023;
			tmpOrder2[ radixCounts[ b ] ++ ] = idx;

		}

		exactTotal = n + ( isHome ? 1 : 0 );
		outCount = Math.min( limit, exactTotal );
		isFull = outCount === exactTotal;

		positions = new Float32Array( outCount * 3 );
		colors = new Float32Array( outCount * 3 );

		let dst = 0;
		if ( isHome && outCount > 0 ) {

			positions[ 0 ] = 0; positions[ 1 ] = 0; positions[ 2 ] = 0;
			colors[ 0 ] = 2; colors[ 1 ] = 1.6; colors[ 2 ] = 1;
			dst = 1;

		}

		const take = outCount - dst;
		for ( let i = 0; i < take; i ++ ) {

			const src = tmpOrder2[ i ] * 3;
			const d = ( dst + i ) * 3;
			positions[ d ] = tmpPos[ src ];
			positions[ d + 1 ] = tmpPos[ src + 1 ];
			positions[ d + 2 ] = tmpPos[ src + 2 ];
			colors[ d ] = tmpCol[ src ];
			colors[ d + 1 ] = tmpCol[ src + 1 ];
			colors[ d + 2 ] = tmpCol[ src + 2 ];

		}

	}

	let cellGlow = null, anchors = null, totalCount = exactTotal;
	if ( wantGlow || wantAnchors ) {

		resetBins();
		if ( ! isFull ) {

			accumulateFeatureBins( F, originX, originY, originZ, minX, maxX, minY, maxY, minZ, maxZ, webOx, webOy, webOz, interior, isHome );

		}

		const binned = finalizeBins( originX, originY, originZ, positions, colors, outCount, isFull, wantAnchors );
		cellGlow = binned.cellGlow;
		anchors = binned.anchors;
		if ( exactTotal < 0 ) totalCount = binned.totalCount;

	} else if ( totalCount < 0 ) {

		const frac = interior ? 1 : boundaryInsideFraction( ci, cj, ck );
		totalCount = Math.max( outCount, Math.round( density * ( ( CELL_SIZE / 1e6 ) ** 3 ) * frac * cellDensityMod( originX, originY, originZ, salt ) ) );

	}

	return { cell, coords, originKly, count: outCount, totalCount, isFull, positions, colors, cellGlow, anchors };

}

/**
 * Fast (~1 ms) LightBins-style 8x8x8 anchor glow and cell glow for a cell
 * without generating individual galaxies.
 */
export function cellAnchors( cell, options = {} ) {

	const coords = unpackCell( cell );
	const [ ci, cj, ck ] = coords;
	const originX = ci * CELL_SIZE, originY = cj * CELL_SIZE, originZ = ck * CELL_SIZE;
	const originKly = [ originX, originY, originZ ];

	if ( ! cellExists( ci, cj, ck ) ) {

		return {
			cell, coords, originKly,
			cellGlow: { localKly: [ 0, 0, 0 ], worldKly: [ originX, originY, originZ ], rgb: [ 0, 0, 0 ], unresolvedRgb: [ 0, 0, 0 ], count: 0, unresolvedCount: 0 },
			anchors: { grid: ANCHOR_GRID, count: 0, positions: new Float32Array( 0 ), rgb: new Float32Array( 0 ), unresolvedRgb: new Float32Array( 0 ), counts: new Uint32Array( 0 ), unresolvedCounts: new Uint32Array( 0 ), indices: new Int32Array( 0 ) }
		};

	}

	const salt = typeof options.seed === 'number' ? ( options.seed >>> 0 ) : seedSalt( options.seed ?? '' );
	const density = options.density ?? MEAN_GALAXY_DENSITY;
	const interior = isInteriorCell( ci, cj, ck );
	const isHome = cell === HOME_CELL;
	const minX = originX - HALF_CELL, maxX = originX + HALF_CELL;
	const minY = originY - HALF_CELL, maxY = originY + HALF_CELL;
	const minZ = originZ - HALF_CELL, maxZ = originZ + HALF_CELL;
	const [ webOx, webOy, webOz ] = getWebOffset( salt );

	const F = collectCellFeatures( ci, cj, ck, salt, density );
	resetBins();
	accumulateFeatureBins( F, originX, originY, originZ, minX, maxX, minY, maxY, minZ, maxZ, webOx, webOy, webOz, interior, isHome );
	const { cellGlow, anchors } = finalizeBins( originX, originY, originZ, null, null, 0, false, true );
	return { cell, coords, originKly, cellGlow, anchors };

}

// Mean linear RGB per galaxy across the 19% node / 69% filament / 12% wall mix.
const MEAN_GALAXY_RGB = ( () => {

	const n = [ 0, 0, 0 ], e = [ 0, 0, 0 ], w = [ 0, 0, 0 ];
	featureMeanRGB( 0, 0.245, 0, n );
	featureMeanRGB( 1, 0, MEAN_EDGE_STRENGTH, e );
	featureMeanRGB( 2, 0, 0, w );
	return [
		0.19 * n[ 0 ] + 0.69 * e[ 0 ] + 0.12 * w[ 0 ],
		0.19 * n[ 1 ] + 0.69 * e[ 1 ] + 0.12 * w[ 1 ],
		0.19 * n[ 2 ] + 0.69 * e[ 2 ] + 0.12 * w[ 2 ]
	];

} )();

/**
 * O(1) cell-level glow summary for universe-scale rendering of all ~1.27M cells
 * without generating individual galaxies.
 */
export function cellSummary( cell, options = {} ) {

	const coords = unpackCell( cell );
	const [ ci, cj, ck ] = coords;
	const originX = ci * CELL_SIZE, originY = cj * CELL_SIZE, originZ = ck * CELL_SIZE;

	if ( ! cellExists( ci, cj, ck ) ) {

		return {
			cell, coords, position: [ originX, originY, originZ ], localCentroid: [ 0, 0, 0 ],
			rgb: [ 0, 0, 0 ], count: 0, stars: 0n, insideFraction: 0,
			anchorAddress: { cell, index: 0 }
		};

	}

	const salt = typeof options.seed === 'number' ? ( options.seed >>> 0 ) : seedSalt( options.seed ?? '' );
	const density = options.density ?? MEAN_GALAXY_DENSITY;
	const abundance = options.abundance ?? 1;
	const insideFraction = isInteriorCell( ci, cj, ck ) ? 1 : boundaryInsideFraction( ci, cj, ck );
	const mod = cellDensityMod( originX, originY, originZ, salt );
	const count = Math.round( density * ( ( CELL_SIZE / 1e6 ) ** 3 ) * insideFraction * mod );

	// Subtle per-cell centroid and warmth jitter derived from the global cell hash.
	const h = hash4( ci, cj, ck, 0x728fa8 ^ salt );
	const lx = cell === HOME_CELL ? 0 : ( ( h & 0x3ff ) * ( 2 / 1023 ) - 1 ) * ( HALF_CELL * 0.14 );
	const ly = cell === HOME_CELL ? 0 : ( ( ( h >>> 10 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * ( HALF_CELL * 0.14 );
	const lz = cell === HOME_CELL ? 0 : ( ( ( h >>> 20 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * ( HALF_CELL * 0.14 );
	const tint = 0.92 + 0.16 * ( ( h >>> 30 ) / 3 );

	const rgb = [
		count * MEAN_GALAXY_RGB[ 0 ] * tint,
		count * MEAN_GALAXY_RGB[ 1 ],
		count * MEAN_GALAXY_RGB[ 2 ] * ( 2 - tint )
	];
	const stars = BigInt( count ) * BigInt( Math.round( MEAN_STARS_PER_GALAXY * abundance ) );

	return {
		cell,
		coords,
		position: [ originX + lx, originY + ly, originZ + lz ],
		localCentroid: [ lx, ly, lz ],
		rgb,
		count,
		stars,
		insideFraction,
		anchorAddress: { cell, index: 0 }
	};

}

// --- Picking support ---

/**
 * Returns cell-local Float32 galaxy positions for CPU or GPU picking of a cell
 * at the given LOD limit. Slot k always corresponds to address { cell, index: k }.
 */
export function cellPositions( cell, limit = Infinity, options = {} ) {

	const data = generateCell( cell, { ...options, limit, anchors: false, glow: false } );
	return {
		cell: data.cell,
		coords: data.coords,
		originKly: data.originKly,
		count: data.count,
		positions: data.positions
	};

}

// --- Galaxy identity, demographics, profile & galaxyAt ---

const SURVEY_ROOTS = 'Ael Bel Cor Del El Fen Gal Hal Ilyr Jun Kel Lor Mir Nov Or Pyr Quel Ryn Sol Tal Ul Ver Wyn Xel Ys Zan Cael Eos Nyx Vel Sil Aur'.split( ' ' );
const SURVEY_ENDINGS = 'a ae an ar as eon era es ia iel in ion is ora os un'.split( ' ' );
const SURVEY_MIDDLES = 'ad al an ar av el en er eth il ir ol or os ul yn'.split( ' ' );
const SURVEY_PALETTES = {
	Spiral: [
		[ '#ffb463', '#528bff', '#e975b4' ], [ '#ffcb8a', '#68bbff', '#ff8f94' ],
		[ '#ffbe87', '#767cef', '#f595cd' ], [ '#ffdfaf', '#668ef4', '#c77eff' ]
	],
	Elliptical: [
		[ '#ffa46d', '#ffd49d', '#ffe2c1' ], [ '#ffb982', '#f4c49a', '#ffecd2' ],
		[ '#ffb970', '#ffdda7', '#fff3d8' ], [ '#ffad86', '#ffc6a0', '#ffdbba' ]
	],
	Irregular: [
		[ '#ffe7be', '#58caff', '#ff73a6' ], [ '#ffd09a', '#659aff', '#ff8cdc' ],
		[ '#ffdfa1', '#85c4ff', '#f47484' ], [ '#ffdbba', '#79adff', '#ff90ae' ]
	]
};

function surveyCode( n, width ) {

	return n.toString( 36 ).toUpperCase().padStart( width, '0' );

}

const cross3 = ( a, b ) => [
	a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ],
	a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ],
	a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ]
];
const norm3 = a => {

	const inv = 1 / Math.hypot( a[ 0 ], a[ 1 ], a[ 2 ] );
	return [ a[ 0 ] * inv, a[ 1 ] * inv, a[ 2 ] * inv ];

};

const NORTH = norm3( [ 0.24, 1, 0 ] );
const SURVEY_VIEW = norm3( [ 0.09, 0.64, 0.77 ] );
const SURVEY_RIGHT = norm3( cross3( NORTH, SURVEY_VIEW ) );
const SURVEY_UP = cross3( SURVEY_VIEW, SURVEY_RIGHT );

function discFrameFor( cell, index, h ) {

	if ( cell === HOME_CELL && index === 0 ) {

		return { x: [ 1, 0, 0 ], y: [ 0, 1, 0 ], z: [ 0, 0, 1 ] };

	}

	const angle = ( h & 255 ) * TWO_PI / 256;
	const tilt = 0.23 + ( ( h >>> 16 ) & 255 ) / 256 * 0.76;
	const ca = Math.cos( angle ), sa = Math.sin( angle );
	const x = [
		SURVEY_RIGHT[ 0 ] * ca + SURVEY_UP[ 0 ] * sa,
		SURVEY_RIGHT[ 1 ] * ca + SURVEY_UP[ 1 ] * sa,
		SURVEY_RIGHT[ 2 ] * ca + SURVEY_UP[ 2 ] * sa
	];
	const side = cross3( SURVEY_VIEW, x );
	const sTilt = Math.sqrt( 1 - tilt * tilt );
	const y = [
		SURVEY_VIEW[ 0 ] * tilt + side[ 0 ] * sTilt,
		SURVEY_VIEW[ 1 ] * tilt + side[ 1 ] * sTilt,
		SURVEY_VIEW[ 2 ] * tilt + side[ 2 ] * sTilt
	];
	const z = cross3( x, y );
	return { x, y, z };

}

// Exact analytical mean stars per galaxy matching galaxyDemographics() below.
export const MEAN_STARS_PER_GALAXY = ( () => {

	const spiralMean =
		0.035 * 50e6 * ( 39 / Math.log( 40 ) ) +
		0.002 * 1e12 * ( 1 / Math.log( 2 ) ) +
		0.963 * 2e9 * ( ( 19 / Math.log( 20 ) ) ** 2 );

	const ellipticalMean =
		0.70 * 1e6 * ( 2999 / Math.log( 3000 ) ) +
		0.294 * 3e9 * ( 299 / Math.log( 300 ) ) +
		0.0056 * 1e12 * ( 9 / Math.log( 10 ) ) +
		0.0004 * 1e13 * ( 5 / Math.log( 6 ) );

	// 64-panel Simpson's rule for integral_0^1 1e6 * 40000^(u^1.25) du.
	const N = 64;
	let sum = 1 + 40000;
	for ( let i = 1; i < N; i ++ ) {

		const u = i / N;
		sum += ( i & 1 ? 4 : 2 ) * ( 40000 ** ( u ** 1.25 ) );

	}

	const irregularMean = 1e6 * sum / ( 3 * N );
	return ( 158 * spiralMean + 60 * ellipticalMean + 38 * irregularMean ) / 256;

} )();

/**
 * Physical demographics matching physical() / demographics() in
 * examples/webgpu_lights_galaxy.html, derived strictly from hash(cell, index).
 */
export function galaxyDemographics( cell, index, options = {} ) {

	const salt = typeof options.seed === 'number' ? ( options.seed >>> 0 ) : seedSalt( options.seed ?? '' );
	const abundance = options.abundance ?? 1;

	if ( cell === HOME_CELL && index === 0 ) {

		let population = 400e9, limited = false;
		if ( abundance !== 1 ) {

			const target = population * abundance;
			const block = target <= 400e6 ? 1e6 : 400e6;
			population = Math.max( 1e6, Math.min( 100e12, Math.round( target / block ) * block ) );
			limited = target < 1e6 || target > 100e12;

		}

		const diameter = 100000, thickness = 1000;
		return {
			type: 'Spiral', diameter, thickness, population,
			density: 6 * population / ( Math.PI * diameter * diameter * thickness ),
			mass: 4e6, speed: 1, limited
		};

	}

	const h = galaxyHash( cell, index, salt );
	const typeRoll = h >>> 24;
	const type = typeRoll < 158 ? 'Spiral' : typeRoll < 218 ? 'Elliptical' : 'Irregular';
	const spiral = type === 'Spiral', elliptical = type === 'Elliptical';
	const draw = k => hash32( h ^ Math.imul( k, 0x9e3779b9 ) ) * INV_2P32;
	const roll = draw( 1 ), u = draw( 2 );
	let stars;

	if ( spiral ) {

		if ( roll < 0.035 ) stars = 50e6 * ( 40 ** u );
		else if ( roll > 0.998 ) stars = 1e12 * ( 2 ** u );
		else stars = 2e9 * ( 400 ** ( ( u + draw( 3 ) ) * 0.5 ) );

	} else if ( elliptical ) {

		if ( roll < 0.70 ) stars = 1e6 * ( 3000 ** u );
		else if ( roll < 0.994 ) stars = 3e9 * ( 300 ** u );
		else if ( roll < 0.9996 ) stars = 1e12 * ( 10 ** u );
		else stars = 1e13 * ( 6 ** u );

	} else {

		stars = 1e6 * ( 40000 ** ( u ** 1.25 ) );

	}

	const step = stars <= 400e6 ? 1e6 : 400e6;
	let population = Math.round( stars / step ) * step;
	let limited = false;
	if ( abundance !== 1 ) {

		const target = population * abundance;
		const block = target <= 400e6 ? 1e6 : 400e6;
		population = Math.max( 1e6, Math.min( 100e12, Math.round( target / block ) * block ) );
		limited = target < 1e6 || target > 100e12;

	}

	const relative = population / 400e9;
	const width = spiral ? 100000 * ( relative ** 0.34 ) : elliptical ? 106000 * ( relative ** 0.47 ) : 13000 * ( ( population / 1e9 ) ** 0.35 );
	const scatter = 10 ** ( 0.22 * ( draw( 4 ) + draw( 5 ) - 1 ) );
	const diameter = Math.max( 1000, Math.min( 1e6, Math.round( width * scatter / 100 ) * 100 ) );
	const aspect = spiral ? 0.01 + 0.04 * draw( 6 ) : elliptical ? 0.52 + 0.48 * draw( 6 ) : 0.20 + 0.45 * draw( 6 );
	const thickness = Math.max( 1000, Math.round( diameter * aspect / 100 ) * 100 );
	const density = 6 * population / ( Math.PI * diameter * diameter * thickness );

	const occupancy = Math.min( 1, 0.05 + 0.95 * ( ( Math.log10( population ) - 6 ) / 5 ) ** 2 );
	const fraction = elliptical ? 0.003 : spiral ? 0.00025 : 0.0001;
	const estimate = population * 0.5 * fraction * ( 10 ** ( draw( 8 ) + draw( 9 ) - 1 ) );
	const mass = draw( 7 ) < occupancy ? Math.round( Math.min( 1e11, estimate ) ) : 0;

	const rotation = spiral ? 1 : elliptical ? 0.12 : 0.55;
	const rate = rotation * ( 0.5 + draw( 10 ) ) * ( ( relative * ( ( 100000 / diameter ) ** 3 ) ) ** 0.22 );
	const speed = Math.max( 0.03, Math.min( 2, Math.round( rate * 100 ) / 100 ) );

	return { type, diameter, thickness, population, density, mass, speed, limited };

}

/**
 * Visual and naming profile matching galaxyProfile() in webgpu_lights_galaxy.html.
 */
export function galaxyProfile( cell, index, options = {} ) {

	const salt = typeof options.seed === 'number' ? ( options.seed >>> 0 ) : seedSalt( options.seed ?? '' );
	if ( cell === HOME_CELL && index === 0 ) {

		return {
			name: 'Milky Way', type: 'Spiral', arms: 4, twist: 1, spread: 1, speed: 1, direction: 'cw',
			core: '#ffb463', armsColor: '#528bff', knots: '#e975b4',
			bulge: 1, warp: 1, widthScale: 1, heightScale: 1, densityScale: 1,
			coreLight: 1, clumps: 0.15, dustAmount: 1, phase: 0,
			discFrame: discFrameFor( cell, index, 0 )
		};

	}

	const h = galaxyHash( cell, index, salt );
	const shape = hash32( h ^ 0x9e3779b9 );
	const motion = hash32( h ^ 0x243f6a88 );
	const cellPrefix = cell ? ' C' + surveyCode( cell, 5 ) : '';
	const name = SURVEY_ROOTS[ h & 31 ] + SURVEY_MIDDLES[ ( h >>> 5 ) & 15 ] + SURVEY_ENDINGS[ ( h >>> 9 ) & 15 ] + cellPrefix + ' G' + surveyCode( index, 4 );
	const demo = galaxyDemographics( cell, index, options );
	const { type, speed } = demo;
	const [ core, armsColor, knots ] = SURVEY_PALETTES[ type ][ ( h >>> 16 ) & 3 ];
	const direction = motion & 1 ? 'cw' : 'ccw';

	let arms, twist, spread;
	if ( type === 'Spiral' ) {

		arms = [ 2, 2, 2, 3, 3, 4, 4, 5 ][ shape & 7 ];
		twist = ( 54 + ( ( shape >>> 8 ) & 255 ) % 122 ) / 100;
		spread = ( 48 + ( shape >>> 16 ) % 76 ) / 100;

	} else if ( type === 'Elliptical' ) {

		arms = 8;
		twist = ( 40 + shape % 18 ) / 100;
		spread = ( 181 + ( shape >>> 16 ) % 20 ) / 100;

	} else {

		arms = 1 + shape % 3;
		twist = ( 40 + ( ( shape >>> 8 ) & 255 ) % 40 ) / 100;
		spread = ( 136 + ( shape >>> 16 ) % 65 ) / 100;

	}

	const coreLight = ( 74 + hash32( h ^ 34721 ) % 55 ) / 100;
	const clumps = ( ( type === 'Irregular' ? 38 : 4 ) + hash32( h ^ 1202 ) % 47 ) / 100;
	const dustAmount = ( 55 + hash32( h ^ 34561 ) % 75 ) / 100;
	const bulge = ( 70 + hash32( h ^ 2794 ) % 56 ) / 100;
	const warp = ( 45 + hash32( h ^ 8213 ) % 101 ) / 100;

	return {
		name, type, arms, twist, spread, speed, direction, core, armsColor, knots,
		bulge, warp, widthScale: 1, heightScale: 1, densityScale: 1,
		coreLight, clumps, dustAmount,
		phase: ( h % 1024 ) * TWO_PI / 1024,
		discFrame: discFrameFor( cell, index, h )
	};

}

// Small LRU cache of cell buffers for fast repeated galaxyAt() lookups.
const galaxyAtCache = new Map();

/**
 * Returns everything the page needs to display stats, render a disc preview,
 * compare objects, construct visit links, and travel to `{ cell, index }`.
 * Returns null if the cell does not exist or index is out of range.
 */
export function galaxyAt( address, options = {} ) {

	if ( ! address || ! Number.isInteger( address.cell ) || ! Number.isInteger( address.index ) || address.index < 0 ) return null;
	const { cell, index } = address;
	if ( ! cellIdExists( cell ) ) return null;

	const coords = unpackCell( cell );
	const originX = coords[ 0 ] * CELL_SIZE, originY = coords[ 1 ] * CELL_SIZE, originZ = coords[ 2 ] * CELL_SIZE;
	const salt = typeof options.seed === 'number' ? ( options.seed >>> 0 ) : seedSalt( options.seed ?? '' );
	const density = options.density ?? MEAN_GALAXY_DENSITY;

	let localKly, color;
	if ( cell === HOME_CELL && index === 0 ) {

		localKly = [ 0, 0, 0 ];
		color = [ 2, 1.6, 1 ];

	} else {

		let cellData = options.cellData && options.cellData.cell === cell && options.cellData.count > index ? options.cellData : null;
		if ( ! cellData ) {

			const key = `${ cell }|${ salt }|${ density }`;
			const cached = galaxyAtCache.get( key );
			if ( cached && ( cached.count > index || cached.isFull ) ) {

				cellData = cached;

			} else {

				cellData = generateCell( cell, { limit: index + 1, seed: salt, density, anchors: false, glow: false } );
				if ( ! galaxyAtCache.has( key ) && galaxyAtCache.size >= 4 ) galaxyAtCache.delete( galaxyAtCache.keys().next().value );
				galaxyAtCache.set( key, cellData );

			}

		}

		if ( index >= cellData.count ) return null;
		const k = index * 3;
		localKly = [ cellData.positions[ k ], cellData.positions[ k + 1 ], cellData.positions[ k + 2 ] ];
		color = [ cellData.colors[ k ], cellData.colors[ k + 1 ], cellData.colors[ k + 2 ] ];

	}

	const worldKly = [ originX + localKly[ 0 ], originY + localKly[ 1 ], originZ + localKly[ 2 ] ];
	const demo = galaxyDemographics( cell, index, { seed: salt, abundance: options.abundance ?? 1 } );
	const profile = galaxyProfile( cell, index, { seed: salt, abundance: options.abundance ?? 1 } );
	const hash = galaxyHash( cell, index, salt );

	return {
		address: { cell, index },
		coords,
		originKly: [ originX, originY, originZ ],
		localKly,
		worldKly,
		color,
		hash,
		isMilkyWay: cell === HOME_CELL && index === 0,
		...demo,
		...profile,
		key: ( cell ? 'c-' + cell + '-' : '' ) + 'g-' + index
	};

}

// --- LOD view planner ---

const PLAN_BINS = 1024;
const planFullCount = new Uint32Array( PLAN_BINS );
const planTotalCount = new Uint32Array( PLAN_BINS );
const planCapSum = new Float64Array( PLAN_BINS );

/**
 * Computes which cells draw individual galaxies (`cells: [{ cell, limit }]`)
 * and which cells are shown only as unresolved glow (`glow: Uint32Array`),
 * keeping total drawn points <= budget at every camera range while keeping
 * on-screen point density roughly constant (limit ~ 1 / d^2).
 */
export function planView( eyeKly, pixelsPerKlyAtUnitDepth, budget = DEFAULT_BUDGET, options = {} ) {

	const lattice = allCells();
	const ex = Array.isArray( eyeKly ) ? eyeKly[ 0 ] : eyeKly.x;
	const ey = Array.isArray( eyeKly ) ? eyeKly[ 1 ] : eyeKly.y;
	const ez = Array.isArray( eyeKly ) ? eyeKly[ 2 ] : eyeKly.z;

	const effBudget = Math.max( 0, Math.floor( budget ) );
	const density = options.density ?? MEAN_GALAXY_DENSITY;
	const minLimit = options.minLimit ?? 64;
	const sigmaMax = options.sigmaMax ?? 0.25;

	if ( effBudget === 0 || ! ( pixelsPerKlyAtUnitDepth > 0 ) ) {

		return {
			cells: [],
			glow: lattice.ids.slice(),
			totalPoints: 0,
			resolvedCells: 0,
			glowCells: lattice.count,
			budget: effBudget,
			densityScale: 0
		};

	}

	const effMinLimit = Math.max( 1, Math.min( minLimit, effBudget ) );
	const dSoft = 0.20 * CELL_SIZE;
	const fL = pixelsPerKlyAtUnitDepth * CELL_SIZE;
	const fL2 = fL * fL;
	const maxDist = fL * Math.sqrt( sigmaMax / effMinLimit ) - dSoft;

	const rEye = Math.hypot( ex, ey, ez );
	// Any existing cell's cube intersects UNIVERSE_RADIUS, so all points of
	// that cube lie within UNIVERSE_RADIUS + sqrt(3) * CELL_SIZE of the origin.
	const rBall = UNIVERSE_RADIUS + CELL_SIZE * 1.7321;
	const minPossibleFaceDist = Math.max( 0, rEye - rBall );

	if ( maxDist < minPossibleFaceDist ) {

		return {
			cells: [],
			glow: lattice.ids.slice(),
			totalPoints: 0,
			resolvedCells: 0,
			glowCells: lattice.count,
			budget: effBudget,
			densityScale: 0
		};

	}

	const meanCellGalaxies = density * ( ( CELL_SIZE / 1e6 ) ** 3 );
	const fullCap = Math.max( 1, Math.round( meanCellGalaxies * 1.35 ) );
	const maxDistSq = maxDist * maxDist;

	const dMin = minPossibleFaceDist + dSoft;
	const dMax = Math.min( maxDist + dSoft, rEye + rBall + dSoft );
	const uMin = dMin / Math.max( dMax, dMin );
	const uSpan = Math.max( 1e-12, 1 - uMin );
	const invUSpan = PLAN_BINS / uSpan;

	planFullCount.fill( 0 );
	planTotalCount.fill( 0 );
	planCapSum.fill( 0 );

	const { count, ids, ci, cj, ck, frac } = lattice;
	let anyCandidate = 0;

	// Pass 1: 1024-bin histogram over inverse distance to bound sigma tightly.
	for ( let n = 0; n < count; n ++ ) {

		const dx = Math.max( 0, Math.abs( ex - ci[ n ] * CELL_SIZE ) - HALF_CELL );
		const dy = Math.max( 0, Math.abs( ey - cj[ n ] * CELL_SIZE ) - HALF_CELL );
		const dz = Math.max( 0, Math.abs( ez - ck[ n ] * CELL_SIZE ) - HALF_CELL );
		const d2 = dx * dx + dy * dy + dz * dz;
		if ( d2 > maxDistSq ) continue;

		const d = Math.sqrt( d2 ) + dSoft;
		let b = Math.floor( ( dMin / d - uMin ) * invUSpan );
		if ( b < 0 ) b = 0; else if ( b >= PLAN_BINS ) b = PLAN_BINS - 1;
		planTotalCount[ b ] ++;
		const f = frac[ n ];
		if ( f === 1 ) {

			planFullCount[ b ] ++;
			planCapSum[ b ] += fullCap;

		} else {

			planCapSum[ b ] += Math.max( 1, Math.round( fullCap * f ) );

		}

		anyCandidate ++;

	}

	if ( anyCandidate === 0 ) {

		return {
			cells: [],
			glow: ids.slice(),
			totalPoints: 0,
			resolvedCells: 0,
			glowCells: count,
			budget: effBudget,
			densityScale: 0
		};

	}

	// Conservative upper bound sigmaHi: any sigma where even the exact interior
	// lower bound exceeds budget is guaranteed above the true solution.
	let lo = 0, hi = sigmaMax;
	const invDMin = 1 / dMin;
	for ( let iter = 0; iter < 28; iter ++ ) {

		const mid = 0.5 * ( lo + hi );
		let lowerSum = 0;
		for ( let b = 0; b < PLAN_BINS; b ++ ) {

			const fc = planFullCount[ b ];
			if ( fc === 0 ) continue;
			const invDLo = ( uMin + uSpan * ( b / PLAN_BINS ) ) * invDMin;
			const pts = Math.floor( mid * fL2 * invDLo * invDLo );
			if ( pts >= effMinLimit ) lowerSum += fc * ( pts < fullCap ? pts : fullCap );

		}

		if ( lowerSum > effBudget ) hi = mid;
		else lo = mid;

	}

	const sigmaHi = hi;
	const tightDist = fL * Math.sqrt( sigmaHi / effMinLimit ) * ( 1 + 1e-6 ) - dSoft;
	const tightDistSq = tightDist > 0 ? tightDist * tightDist : 0;

	// Pass 2: partition all cells into tight candidates and immediate glow cells.
	const glowBuf = new Uint32Array( count );
	let glowLen = 0;
	const candIds = [];
	const candArea = [];
	const candCap = [];
	const candDist = [];

	for ( let n = 0; n < count; n ++ ) {

		const dx = Math.max( 0, Math.abs( ex - ci[ n ] * CELL_SIZE ) - HALF_CELL );
		const dy = Math.max( 0, Math.abs( ey - cj[ n ] * CELL_SIZE ) - HALF_CELL );
		const dz = Math.max( 0, Math.abs( ez - ck[ n ] * CELL_SIZE ) - HALF_CELL );
		const d2 = dx * dx + dy * dy + dz * dz;
		if ( d2 > tightDistSq ) {

			glowBuf[ glowLen ++ ] = ids[ n ];
			continue;

		}

		const d = Math.sqrt( d2 ) + dSoft;
		const area = fL2 / ( d * d );
		if ( sigmaHi * area < effMinLimit ) {

			glowBuf[ glowLen ++ ] = ids[ n ];
			continue;

		}

		candIds.push( ids[ n ] );
		candArea.push( area );
		candCap.push( frac[ n ] === 1 ? fullCap : Math.max( 1, Math.round( fullCap * frac[ n ] ) ) );
		candDist.push( d );

	}

	const C = candIds.length;
	const evalCandSum = s => {

		let total = 0;
		for ( let i = 0; i < C; i ++ ) {

			const pts = Math.floor( s * candArea[ i ] );
			if ( pts >= effMinLimit ) total += pts < candCap[ i ] ? pts : candCap[ i ];

		}

		return total;

	};

	let sigma = sigmaHi;
	if ( evalCandSum( sigma ) > effBudget ) {

		let slo = 0, shi = sigma;
		for ( let iter = 0; iter < 30; iter ++ ) {

			const smid = 0.5 * ( slo + shi );
			if ( evalCandSum( smid ) <= effBudget ) slo = smid;
			else shi = smid;

		}

		sigma = slo;

	}

	// Emit resolved cells and route below-threshold candidates to glow.
	const resolved = [];
	let totalPoints = 0;
	for ( let i = 0; i < C; i ++ ) {

		const pts = Math.floor( sigma * candArea[ i ] );
		if ( pts < effMinLimit ) {

			glowBuf[ glowLen ++ ] = candIds[ i ];
			continue;

		}

		const limit = pts < candCap[ i ] ? pts : candCap[ i ];
		resolved.push( { cell: candIds[ i ], limit, d: candDist[ i ] } );
		totalPoints += limit;

	}

	// Sort nearest first; tie-break by cell ID for complete determinism.
	resolved.sort( ( a, b ) => a.d - b.d || a.cell - b.cell );

	// Ironclad budget guard (handles any degenerate equal-distance tie).
	while ( totalPoints > effBudget && resolved.length > 0 ) {

		const excess = totalPoints - effBudget;
		const last = resolved[ resolved.length - 1 ];
		if ( last.limit - excess >= effMinLimit ) {

			last.limit -= excess;
			totalPoints -= excess;

		} else {

			resolved.pop();
			totalPoints -= last.limit;
			glowBuf[ glowLen ++ ] = last.cell;

		}

	}

	const cells = new Array( resolved.length );
	for ( let i = 0; i < resolved.length; i ++ ) {

		cells[ i ] = { cell: resolved[ i ].cell, limit: resolved[ i ].limit };

	}

	return {
		cells,
		glow: glowBuf.slice( 0, glowLen ),
		totalPoints,
		resolvedCells: cells.length,
		glowCells: glowLen,
		budget: effBudget,
		densityScale: sigma
	};

}

// --- Census ---

/**
 * Whole-universe galaxy and star totals computed analytically without
 * generating individual galaxies.
 */
export function totals( options = {} ) {

	const lattice = allCells();
	const density = options.density ?? MEAN_GALAXY_DENSITY;
	const abundance = options.abundance ?? 1;
	const salt = typeof options.seed === 'number' ? ( options.seed >>> 0 ) : seedSalt( options.seed ?? '' );
	// superWebMod is normalised so largeScaleMod * superWebMod has exact mean 1 over the ball.
	const norm = superWebMean( salt );
	const ballMod = norm > 0 ? norm / superWebMean( salt ) : 1;
	const rGly = UNIVERSE_RADIUS / 1e6;
	const volumeGly3 = ( 4 / 3 ) * Math.PI * rGly * rGly * rGly;
	const galaxies = Math.round( volumeGly3 * density * ballMod );
	const meanGalaxiesPerCell = density * ( ( CELL_SIZE / 1e6 ) ** 3 ) * ballMod;
	const meanStarsPerGalaxy = MEAN_STARS_PER_GALAXY * abundance;
	const stars = BigInt( galaxies ) * BigInt( Math.round( meanStarsPerGalaxy ) );

	return {
		galaxies,
		stars,
		starsApprox: Number( stars ),
		cells: lattice.count,
		interiorCells: lattice.interiorCount,
		boundaryCells: lattice.boundaryCount,
		centreCells: lattice.centreCount,
		volumeGly3,
		meanGalaxiesPerCell,
		meanStarsPerGalaxy
	};

}

/**
 * Fast O(N) galaxy and star census across a set of `{ cell, limit }` entries
 * (for example, `planView().cells`).
 */
export function countDrawn( entries, options = {} ) {

	const density = options.density ?? MEAN_GALAXY_DENSITY;
	const abundance = options.abundance ?? 1;
	const salt = typeof options.seed === 'number' ? ( options.seed >>> 0 ) : seedSalt( options.seed ?? '' );
	const cellVolGly3 = ( CELL_SIZE / 1e6 ) ** 3;
	const baseMean = density * cellVolGly3;
	const starsEach = BigInt( Math.round( MEAN_STARS_PER_GALAXY * abundance ) );

	let galaxies = 0, fullGalaxies = 0, validCells = 0;
	const coords = [ 0, 0, 0 ];

	for ( let idx = 0; idx < entries.length; idx ++ ) {

		const entry = entries[ idx ];
		unpackCell( entry.cell, coords );
		const [ ci, cj, ck ] = coords;
		if ( ! cellExists( ci, cj, ck ) ) continue;
		const frac = isInteriorCell( ci, cj, ck ) ? 1 : boundaryInsideFraction( ci, cj, ck );
		const full = Math.round( baseMean * frac * cellDensityMod( ci * CELL_SIZE, cj * CELL_SIZE, ck * CELL_SIZE, salt ) );
		const lim = entry.limit === undefined ? full : Math.max( 0, Math.floor( entry.limit ) );
		const drawn = lim < full ? lim : full;
		galaxies += drawn;
		fullGalaxies += full;
		validCells ++;

	}

	return {
		cells: validCells,
		galaxies,
		fullGalaxies,
		stars: BigInt( galaxies ) * starsEach,
		fullStars: BigInt( fullGalaxies ) * starsEach
	};

}
