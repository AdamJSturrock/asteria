// Hierarchical 4-level "Russian-doll" universe tree for Asteria.
// Plain numbers and typed arrays — no DOM and no Three.js — so Node tests,
// Web Workers, and the WebGPU compute renderer share bit-identical math.
//
// Units throughout are comoving thousands of light-years (kly) today:
//   UNIVERSE_RADIUS = 46,500,000 kly (46.5 Gly radius, 93 Gly diameter)
//
// Four nested scales partition the entire observable universe with exact
// integer galaxy conservation and exact anchor invariance:
//   L0 (524,288 roots)   : Observable universe super-web (~400–600 Mly domains)
//   L1 (64 per L0)       : Cosmic web filaments, nodes & walls (~90–130 Mly)
//   L2 (64 per L1)       : Galaxy clusters, sub-filaments & groups (~18–28 Mly)
//   L3 (M3 per L2)       : Individual real galaxies (~0.1–12 Mly)
//
// Invariant: child 0 at every level sits at exact zero offset from its parent,
// so (l0, 0, 0, 0) === (l0, 0, 0) === (l0, 0) === (l0) in 3D space.
// (0, 0, 0, 0) is always the Milky Way at exact (0, 0, 0).

export const UNIVERSE_RADIUS = 46500000;
export const L0_COUNT = 524288;
export const M1 = 64;
export const M2 = 64;
export const MEAN_GALAXY_DENSITY = 729850; // galaxies / Gly^3 (~307.4B in 93 Gly ball)
export const HOME_ADDRESS = Object.freeze( { l0: 0, l1: 0, l2: 0, l3: 0 } );

// Concentration parameters for O(1) closed-form telescoping integer partitioning.
// F(t) = t + (b1/16) * t * (1 - t) + (b2/16) * t * (1 - t)^2, t = k / 64.
// Strictly monotonic on [0, 1], F(0) = 0, F(1) = 1.
export const PART_B1_NODE = 9;
export const PART_B2_NODE = 12;
export const PART_B1_FIL = 6;
export const PART_B2_FIL = 8;
export const PART_B1_WALL = 4;
export const PART_B2_WALL = 4;

const UNIVERSE_RADIUS_SQ = UNIVERSE_RADIUS * UNIVERSE_RADIUS;
const TWO_PI = Math.PI * 2;
const INV_2P32 = 1 / 4294967296;

// Super-web BCC lattice for L0 root skeleton (~5.2 Gly full step -> ~6,000 super-nodes,
// ~12,000 curved mega-filaments, ~6,000 wispy walls inside the 93 Gly sphere).
const SW_STEP = 5200000;
const SW_JITTER = 0.27;
const SW_WARP_AMP = 680000;

// Non-axis-aligned orthonormal rotation so no super-web lattice direction aligns
// with world or camera axes.
const [ SR00, SR01, SR02, SR10, SR11, SR12, SR20, SR21, SR22 ] = ( () => {

	const qx = - 0.52, qy = 0.31, qz = 0.61, qw = 0.51;
	const inv = 1 / Math.hypot( qx, qy, qz, qw );
	const x = qx * inv, y = qy * inv, z = qz * inv, w = qw * inv;
	return [
		1 - 2 * ( y * y + z * z ), 2 * ( x * y - w * z ), 2 * ( x * z + w * y ),
		2 * ( x * y + w * z ), 1 - 2 * ( x * x + z * z ), 2 * ( y * z - w * x ),
		2 * ( x * z - w * y ), 2 * ( y * z + w * x ), 1 - 2 * ( x * x + y * y )
	];

} )();

// All 70 4-subsets of the 8 corners of a BCC cube (matches AsteriaUniverse.js).
const SW_CORNER_SETS = new Uint8Array( 70 * 4 );
( () => {

	let out = 0;
	for ( let mask = 0; mask < 256; mask ++ ) {

		let bits = 0;
		for ( let b = 0; b < 8; b ++ ) if ( ( mask >>> b ) & 1 ) bits ++;
		if ( bits !== 4 ) continue;
		for ( let b = 0; b < 8; b ++ ) if ( ( mask >>> b ) & 1 ) SW_CORNER_SETS[ out ++ ] = b;

	}

} )();

// --- Deterministic 32-bit integer hashing (bit-identical to WGSL uint math) ---

export function hash32( x ) {

	let h = x >>> 0;
	h = Math.imul( h ^ ( h >>> 16 ), 0x7feb352d ) >>> 0;
	h = Math.imul( h ^ ( h >>> 15 ), 0x846ca68b ) >>> 0;
	return ( h ^ ( h >>> 16 ) ) >>> 0;

}

export function hash2( a, b ) {

	let h = Math.imul( ( a ^ 0x9e3779b9 ) >>> 0, 0x85ebca6b ) >>> 0;
	h = Math.imul( ( h ^ ( h >>> 15 ) ^ b ) >>> 0, 0x7feb352d ) >>> 0;
	h = Math.imul( ( h ^ ( h >>> 15 ) ) >>> 0, 0x846ca68b ) >>> 0;
	return ( h ^ ( h >>> 16 ) ) >>> 0;

}

export function hash3( a, b, c ) {

	let h = Math.imul( ( a ^ 0x9e3779b9 ) >>> 0, 0x85ebca6b ) >>> 0;
	h = Math.imul( ( h ^ ( h >>> 15 ) ^ b ) >>> 0, 0xc2b2ae35 ) >>> 0;
	h = Math.imul( ( h ^ ( h >>> 13 ) ^ c ) >>> 0, 0x7feb352d ) >>> 0;
	h = Math.imul( ( h ^ ( h >>> 15 ) ) >>> 0, 0x846ca68b ) >>> 0;
	return ( h ^ ( h >>> 16 ) ) >>> 0;

}

export function hash4( a, b, c, d ) {

	let h = Math.imul( ( a ^ 0x9e3779b9 ) >>> 0, 0x85ebca6b ) >>> 0;
	h = Math.imul( ( h ^ ( h >>> 15 ) ^ b ) >>> 0, 0xc2b2ae35 ) >>> 0;
	h = Math.imul( ( h ^ ( h >>> 13 ) ^ c ) >>> 0, 0x27d4eb2d ) >>> 0;
	h = Math.imul( ( h ^ ( h >>> 16 ) ^ d ) >>> 0, 0x7feb352d ) >>> 0;
	h = Math.imul( ( h ^ ( h >>> 15 ) ) >>> 0, 0x846ca68b ) >>> 0;
	return ( h ^ ( h >>> 16 ) ) >>> 0;

}

function rand01( h ) {

	return ( hash32( h ) >>> 8 ) * ( 1 / 16777216 );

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

// --- Exact O(1) telescoping integer partitioning across 64 children ---

export function partitionParamsForKind( kind ) {

	if ( kind === 0 ) return [ PART_B1_NODE, PART_B2_NODE ];
	if ( kind === 2 ) return [ PART_B1_WALL, PART_B2_WALL ];
	return [ PART_B1_FIL, PART_B2_FIL ];

}

// Cumulative fraction F(k) for k in [0, 64] using exact float-safe polynomial.
export function cumulativeFraction64( k, b1, b2 ) {

	if ( k <= 0 ) return 0;
	if ( k >= 64 ) return 1;
	const t = k * ( 1 / 64 );
	const omt = 1 - t;
	return t + ( b1 * ( 1 / 16 ) ) * t * omt + ( b2 * ( 1 / 16 ) ) * t * omt * omt;

}

// Exact integer galaxy count for child c in [0, 63] of a parent with parentCount galaxies.
// Sum over c = 0..63 equals parentCount identically for every parentCount >= 0.
export function partitionCount64( parentCount, c, kind ) {

	if ( parentCount <= 0 || c < 0 || c >= 64 ) return 0;
	if ( parentCount <= 64 ) return c < parentCount ? 1 : 0;
	const [ b1, b2 ] = partitionParamsForKind( kind );
	const rem = parentCount - 64;
	const c0 = Math.floor( rem * cumulativeFraction64( c, b1, b2 ) );
	const c1 = c === 63 ? rem : Math.floor( rem * cumulativeFraction64( c + 1, b1, b2 ) );
	return 1 + ( c1 - c0 );

}

// Exact integer galaxy count still represented by unexpanded children [activeCount..63].
export function unexpandedCount64( parentCount, activeCount, kind ) {

	if ( parentCount <= 0 || activeCount >= 64 ) return 0;
	if ( activeCount <= 0 ) return parentCount;
	if ( parentCount <= 64 ) return Math.max( 0, parentCount - activeCount );
	const [ b1, b2 ] = partitionParamsForKind( kind );
	const rem = parentCount - 64;
	const resolved = activeCount + Math.floor( rem * cumulativeFraction64( activeCount, b1, b2 ) );
	return Math.max( 0, parentCount - resolved );

}

// --- Continuous global 3D trigonometric warp (identical in WGSL) ---

function globalWarp( x, y, z, wavelength, amp, out ) {

	const k = TWO_PI / wavelength;
	const px = x * k, py = y * k, pz = z * k;
	const wx = Math.sin( py * 1.13 + pz * 0.71 ) + 0.5 * Math.cos( pz * 2.17 - px * 0.89 );
	const wy = Math.sin( pz * 1.07 + px * 0.79 ) + 0.5 * Math.cos( px * 2.11 - py * 0.93 );
	const wz = Math.sin( px * 1.19 + py * 0.67 ) + 0.5 * Math.cos( py * 2.23 - pz * 0.83 );
	out[ 0 ] = wx * ( amp * 0.6666667 );
	out[ 1 ] = wy * ( amp * 0.6666667 );
	out[ 2 ] = wz * ( amp * 0.6666667 );
	return out;

}

// --- Orthonormal tangent frame from a unit axis (identical in WGSL) ---

function orthoBasis( ax, ay, az, b1, b2 ) {

	let ux, uy, uz;
	if ( Math.abs( ay ) < 0.85 ) {

		ux = 0; uy = 1; uz = 0;

	} else {

		ux = 1; uy = 0; uz = 0;

	}

	// b1 = normalize(cross(u, a))
	let x = uy * az - uz * ay;
	let y = uz * ax - ux * az;
	let z = ux * ay - uy * ax;
	let inv = 1 / Math.max( 1e-6, Math.hypot( x, y, z ) );
	x *= inv; y *= inv; z *= inv;
	b1[ 0 ] = x; b1[ 1 ] = y; b1[ 2 ] = z;
	// b2 = cross(a, b1)
	b2[ 0 ] = ay * z - az * y;
	b2[ 1 ] = az * x - ax * z;
	b2[ 2 ] = ax * y - ay * x;

}

// Colour mapping matching Asteria's cosmic web palette (warm amber cores -> blue-white filaments -> cool faint walls).
export function webColorFromHeatLight( heat, light, out = [ 0, 0, 0 ] ) {

	const h = Math.max( 0, Math.min( 1, heat ) );
	const r = Math.max( 0.1, light * Math.min( 1, 0.39 + 1.15 * h ) );
	const g = Math.max( 0.1, light * ( 0.64 + 0.44 * h - 0.39 * h * h * h ) );
	const b = light * Math.min( 1, 1.4 - 1.04 * h );
	out[ 0 ] = r; out[ 1 ] = g; out[ 2 ] = b;
	return out;

}

// --- Exact analytical mean stars per galaxy (identical to AsteriaUniverse.js) ---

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

	const N = 64;
	let sum = 1 + 40000;
	for ( let i = 1; i < N; i ++ ) {

		const u = i / N;
		sum += ( i & 1 ? 4 : 2 ) * ( 40000 ** ( u ** 1.25 ) );

	}

	const irregularMean = 1e6 * sum / ( 3 * N );
	return ( 158 * spiralMean + 60 * ellipticalMean + 38 * irregularMean ) / 256;

} )();

export function totals( options = {} ) {

	const density = options.density ?? MEAN_GALAXY_DENSITY;
	const abundance = options.abundance ?? 1;
	const rGly = UNIVERSE_RADIUS / 1e6;
	const volumeGly3 = ( 4 / 3 ) * Math.PI * rGly * rGly * rGly;
	const galaxies = Math.round( volumeGly3 * density );
	const meanStarsPerGalaxy = MEAN_STARS_PER_GALAXY * abundance;
	const stars = BigInt( galaxies ) * BigInt( Math.round( meanStarsPerGalaxy ) );
	return {
		galaxies,
		stars,
		starsApprox: Number( stars ),
		roots: L0_COUNT,
		volumeGly3,
		meanStarsPerGalaxy
	};

}

// --- Level 0 Root Skeleton Builder (524,288 organic super-web domains, zero cubes) ---

const rootCache = new Map();

function swNodePos( iu, iv, iw, odd, salt, swOx, swOy, swOz, out ) {

	const h = hash4( iu, iv, iw, ( odd ? 0x517cc1b7 : 0x243f6a88 ) ^ salt );
	const jx = ( ( h & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
	const jy = ( ( ( h >>> 10 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
	const jz = ( ( ( h >>> 20 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
	const base = odd ? 0.5 : 0;
	const lx = ( iu + base + jx - swOx ) * SW_STEP;
	const ly = ( iv + base + jy - swOy ) * SW_STEP;
	const lz = ( iw + base + jz - swOz ) * SW_STEP;
	// Inverse rotate from super-web lattice space to world kly.
	out[ 0 ] = SR00 * lx + SR10 * ly + SR20 * lz;
	out[ 1 ] = SR01 * lx + SR11 * ly + SR21 * lz;
	out[ 2 ] = SR02 * lx + SR12 * ly + SR22 * lz;
	return out;

}

/**
 * Builds the 524,288 Level-0 organic super-web root domains inside the 93 Gly ball.
 * Cached per (salt, density). Deterministic, zero cubic lattice artifacts, and
 * calibrated so sum(counts) === totals().galaxies identically.
 */
export function buildRootLevel( options = {} ) {

	const salt = typeof options.seed === 'number' ? ( options.seed >>> 0 ) : seedSalt( options.seed ?? '' );
	const density = options.density ?? MEAN_GALAXY_DENSITY;
	const cacheKey = `${ salt }|${ density }`;
	const cached = rootCache.get( cacheKey );
	if ( cached ) return cached;

	const modelTotals = totals( { density } );

	// Place origin (0, 0, 0) cleanly on a real super-web filament (near midpoint of
	// an edge emerging from cell (0,0,0)'s odd node), matching AsteriaUniverse's convention.
	const oh = hash4( 0, 0, 0, 0x517cc1b7 ^ salt );
	const ox0 = 0.5 + ( ( oh & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
	const oy0 = 0.5 + ( ( ( oh >>> 10 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
	const oz0 = 0.5 + ( ( ( oh >>> 20 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
	const c0 = SW_CORNER_SETS[ ( hash4( 0, 0, 0, 0x1b873593 ^ salt ) % 70 ) * 4 ];
	const e0u = c0 & 1, e0v = ( c0 >>> 1 ) & 1, e0w = ( c0 >>> 2 ) & 1;
	const eh0 = hash4( e0u, e0v, e0w, 0x243f6a88 ^ salt );
	const ex0 = e0u + ( ( eh0 & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
	const ey0 = e0v + ( ( ( eh0 >>> 10 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
	const ez0 = e0w + ( ( ( eh0 >>> 20 ) & 0x3ff ) * ( 2 / 1023 ) - 1 ) * SW_JITTER;
	const swOx = 0.55 * ox0 + 0.45 * ex0;
	const swOy = 0.55 * oy0 + 0.45 * ey0;
	const swOz = 0.55 * oz0 + 0.45 * ez0;

	// Local tangent of the Milky Way's super-filament.
	const mwLx = ( ex0 - ox0 ), mwLy = ( ey0 - oy0 ), mwLz = ( ez0 - oz0 );
	let mwTx = SR00 * mwLx + SR10 * mwLy + SR20 * mwLz;
	let mwTy = SR01 * mwLx + SR11 * mwLy + SR21 * mwLz;
	let mwTz = SR02 * mwLx + SR12 * mwLy + SR22 * mwLz;
	const mwInv = 1 / Math.max( 1e-6, Math.hypot( mwTx, mwTy, mwTz ) );
	mwTx *= mwInv; mwTy *= mwInv; mwTz *= mwInv;

	// Step 1: Enumerate all super-web features intersecting the 46.5 Gly ball.
	// Lattice bound: R / SW_STEP ~ 8.94 -> [-10, 10] covers full rotated sphere with margin.
	const LBOUND = 10;
	const featRadiusPad = UNIVERSE_RADIUS + SW_STEP * 1.4;
	const featRadiusPadSq = featRadiusPad * featRadiusPad;

	// Flat typed feature lists for speed & zero GC pressure.
	const maxNodes = 16000;
	const nodePos = new Float32Array( maxNodes * 3 );
	const nodeMass = new Float32Array( maxNodes );
	let nodeCount = 0;

	const maxEdges = 32000;
	const edgeA = new Float32Array( maxEdges * 3 );
	const edgeB = new Float32Array( maxEdges * 3 );
	const edgeStr = new Float32Array( maxEdges );
	let edgeCount = 0;

	const maxWalls = 16000;
	const wallA = new Float32Array( maxWalls * 3 );
	const wallB = new Float32Array( maxWalls * 3 );
	const wallC = new Float32Array( maxWalls * 3 );
	const wallStr = new Float32Array( maxWalls );
	let wallCount = 0;

	const pOdd = [ 0, 0, 0 ], pEven = [ 0, 0, 0 ];
	const pC = [ [ 0, 0, 0 ], [ 0, 0, 0 ], [ 0, 0, 0 ], [ 0, 0, 0 ] ];

	for ( let iw = - LBOUND; iw <= LBOUND; iw ++ ) {

		for ( let iv = - LBOUND; iv <= LBOUND; iv ++ ) {

			for ( let iu = - LBOUND; iu <= LBOUND; iu ++ ) {

				// Even super-node
				swNodePos( iu, iv, iw, false, salt, swOx, swOy, swOz, pEven );
				const re2 = pEven[ 0 ] * pEven[ 0 ] + pEven[ 1 ] * pEven[ 1 ] + pEven[ 2 ] * pEven[ 2 ];
				if ( re2 <= featRadiusPadSq && nodeCount < maxNodes ) {

					const nh = hash4( iu, iv, iw, 0x9e3779b9 ^ salt );
					const u = ( nh >>> 8 ) * ( 1 / 16777216 );
					const k3 = nodeCount * 3;
					nodePos[ k3 ] = pEven[ 0 ]; nodePos[ k3 + 1 ] = pEven[ 1 ]; nodePos[ k3 + 2 ] = pEven[ 2 ];
					nodeMass[ nodeCount ] = 0.25 + 1.85 * ( u * u * u );
					nodeCount ++;

				}

				// Odd super-node + its 4 filament edges + 2 wispy walls
				swNodePos( iu, iv, iw, true, salt, swOx, swOy, swOz, pOdd );
				const ro2 = pOdd[ 0 ] * pOdd[ 0 ] + pOdd[ 1 ] * pOdd[ 1 ] + pOdd[ 2 ] * pOdd[ 2 ];
				if ( ro2 > featRadiusPadSq ) continue;

				const nh = hash4( iu, iv, iw, 0x7f4a7c15 ^ salt );
				const uNode = ( nh >>> 8 ) * ( 1 / 16777216 );
				const oddMass = 0.25 + 1.85 * ( uNode * uNode * uNode );
				if ( nodeCount < maxNodes ) {

					const k3 = nodeCount * 3;
					nodePos[ k3 ] = pOdd[ 0 ]; nodePos[ k3 + 1 ] = pOdd[ 1 ]; nodePos[ k3 + 2 ] = pOdd[ 2 ];
					nodeMass[ nodeCount ] = oddMass;
					nodeCount ++;

				}

				const setBase = ( hash4( iu, iv, iw, 0x1b873593 ^ salt ) % 70 ) * 4;
				for ( let e = 0; e < 4; e ++ ) {

					const c = SW_CORNER_SETS[ setBase + e ];
					const cu = iu + ( c & 1 ), cv = iv + ( ( c >>> 1 ) & 1 ), cw = iw + ( ( c >>> 2 ) & 1 );
					swNodePos( cu, cv, cw, false, salt, swOx, swOy, swOz, pC[ e ] );
					if ( edgeCount < maxEdges ) {

						const eh = hash4( iu, iv, iw, ( 0x3c6ef372 + e * 97 ) ^ salt );
						const eu = ( eh >>> 8 ) * ( 1 / 16777216 );
						const k3 = edgeCount * 3;
						edgeA[ k3 ] = pOdd[ 0 ]; edgeA[ k3 + 1 ] = pOdd[ 1 ]; edgeA[ k3 + 2 ] = pOdd[ 2 ];
						edgeB[ k3 ] = pC[ e ][ 0 ]; edgeB[ k3 + 1 ] = pC[ e ][ 1 ]; edgeB[ k3 + 2 ] = pC[ e ][ 2 ];
						edgeStr[ edgeCount ] = ( 0.28 + 0.55 * oddMass ) * ( 0.25 + 1.9 * eu * eu );
						edgeCount ++;

					}

				}

				// 2 triangular super-walls spanning (odd, c0, c1) and (odd, c2, c3)
				for ( let w = 0; w < 2; w ++ ) {

					if ( wallCount >= maxWalls ) break;
					const wh = hash4( iu, iv, iw, ( 0x6a09e667 + w * 131 ) ^ salt );
					const wu = ( wh >>> 8 ) * ( 1 / 16777216 );
					const k3 = wallCount * 3;
					const cA = pC[ w * 2 ], cB = pC[ w * 2 + 1 ];
					wallA[ k3 ] = pOdd[ 0 ]; wallA[ k3 + 1 ] = pOdd[ 1 ]; wallA[ k3 + 2 ] = pOdd[ 2 ];
					wallB[ k3 ] = cA[ 0 ]; wallB[ k3 + 1 ] = cA[ 1 ]; wallB[ k3 + 2 ] = cA[ 2 ];
					wallC[ k3 ] = cB[ 0 ]; wallC[ k3 + 1 ] = cB[ 1 ]; wallC[ k3 + 2 ] = cB[ 2 ];
					wallStr[ wallCount ] = 0.2 + 0.8 * wu * wu;
					wallCount ++;

				}

			}

		}

	}

	// Build CDFs over super-nodes, super-filaments, and super-walls for fast O(log F) sampling.
	const buildCdf = ( weights, len ) => {

		const cdf = new Float64Array( len );
		let acc = 0;
		for ( let i = 0; i < len; i ++ ) {

			acc += weights[ i ];
			cdf[ i ] = acc;

		}

		return { cdf, total: acc };

	};

	const nodeCdf = buildCdf( nodeMass, nodeCount );
	const edgeCdf = buildCdf( edgeStr, edgeCount );
	const wallCdf = buildCdf( wallStr, wallCount );

	const sampleCdf = ( cdf, len, target ) => {

		let lo = 0, hi = len - 1;
		while ( lo < hi ) {

			const mid = ( lo + hi ) >>> 1;
			if ( cdf[ mid ] < target ) lo = mid + 1;
			else hi = mid;

		}

		return lo;

	};

	// Output buffers (GPU-ready vec4 packs + exact integer counts).
	const posHi = new Float32Array( L0_COUNT * 4 );
	const posLo = new Float32Array( L0_COUNT * 4 );
	const axisMeta = new Float32Array( L0_COUNT * 4 );
	const colorCount = new Float32Array( L0_COUNT * 4 );
	const counts = new Uint32Array( L0_COUNT );
	const rawWeight = new Float32Array( L0_COUNT );

	// Target composition: ~17% super-nodes, ~68% super-filaments, ~15% super-walls.
	// Node 0 is always Milky Way's Local Super-Filament Anchor at exact (0, 0, 0).
	const warpTmp = [ 0, 0, 0 ];
	const b1 = [ 0, 0, 0 ], b2 = [ 0, 0, 0 ];
	const colTmp = [ 0, 0, 0 ];

	// Anchor L0 = 0 at exact (0, 0, 0)
	posHi[ 0 ] = 0; posHi[ 1 ] = 0; posHi[ 2 ] = 0; posHi[ 3 ] = 440000;
	posLo[ 0 ] = 0; posLo[ 1 ] = 0; posLo[ 2 ] = 0; posLo[ 3 ] = 0;
	axisMeta[ 0 ] = mwTx; axisMeta[ 1 ] = mwTy; axisMeta[ 2 ] = mwTz; axisMeta[ 3 ] = 1 + 0.48; // kind 1 (filament), heat 0.48
	rawWeight[ 0 ] = 1.15;

	let weightSum = rawWeight[ 0 ];
	const nodeLimit = Math.floor( L0_COUNT * 0.17 );
	const edgeLimit = Math.floor( L0_COUNT * 0.85 );

	for ( let s = 1; s < L0_COUNT; s ++ ) {

		const kind = s < nodeLimit ? 0 : s < edgeLimit ? 1 : 2;
		let wx = 0, wy = 0, wz = 0;
		let ax = 0, ay = 1, az = 0;
		let rad = 460000, heat = 0.4, wgt = 1.0;

		// Deterministic rejection loop to guarantee exact containment inside UNIVERSE_RADIUS
		// (perfectly smooth 93 Gly sphere silhouette, zero stepped cubes!).
		for ( let attempt = 0; attempt < 24; attempt ++ ) {

			const h0 = hash3( s, attempt, salt ^ 0x13579bdf );
			const h1 = hash3( s, attempt, salt ^ 0x2468ace0 );
			const h2 = hash3( s, attempt, salt ^ 0x9e3779b9 );
			const h3 = hash3( s, attempt, salt ^ 0x85ebca6b );
			const u0 = ( h0 >>> 8 ) * ( 1 / 16777216 );
			const u1 = ( h1 >>> 8 ) * ( 1 / 16777216 );
			const u2 = ( h2 >>> 8 ) * ( 1 / 16777216 );
			const u3 = ( h3 >>> 8 ) * ( 1 / 16777216 );

			if ( kind === 0 ) {

				const idx = sampleCdf( nodeCdf.cdf, nodeCount, u0 * nodeCdf.total );
				const k3 = idx * 3;
				const m = nodeMass[ idx ];
				const theta = u1 * TWO_PI;
				const cosPhi = u2 * 2 - 1;
				const sinPhi = Math.sqrt( Math.max( 0, 1 - cosPhi * cosPhi ) );
				const r = ( 120000 + 680000 * u3 * u3 ) * ( 0.65 + 0.35 * m );
				wx = nodePos[ k3 ] + r * sinPhi * Math.cos( theta );
				wy = nodePos[ k3 + 1 ] + r * cosPhi;
				wz = nodePos[ k3 + 2 ] + r * sinPhi * Math.sin( theta );
				ax = sinPhi * Math.cos( theta ); ay = cosPhi; az = sinPhi * Math.sin( theta );
				rad = 380000 + 180000 * ( 1 - u3 );
				heat = Math.min( 0.99, 0.52 + 0.35 * Math.min( 1, m * 0.55 ) + 0.14 * ( 1 - u3 ) );
				wgt = ( 0.95 + 1.55 * m ) * ( 1.25 - 0.55 * u3 );

			} else if ( kind === 1 ) {

				const idx = sampleCdf( edgeCdf.cdf, edgeCount, u0 * edgeCdf.total );
				const k3 = idx * 3;
				const a0 = edgeA[ k3 ], a1 = edgeA[ k3 + 1 ], a2 = edgeA[ k3 + 2 ];
				const dx = edgeB[ k3 ] - a0, dy = edgeB[ k3 + 1 ] - a1, dz = edgeB[ k3 + 2 ] - a2;
				const len = Math.max( 1, Math.hypot( dx, dy, dz ) );
				ax = dx / len; ay = dy / len; az = dz / len;
				orthoBasis( ax, ay, az, b1, b2 );
				const t = u1;
				const ang = u2 * TWO_PI;
				const str = edgeStr[ idx ];
				const spread = ( 110000 + 460000 * u3 * u3 ) * ( 0.72 + 0.25 * Math.min( 2, str ) );
				const ca = Math.cos( ang ), sa = Math.sin( ang );
				wx = a0 + dx * t + ( b1[ 0 ] * ca + b2[ 0 ] * sa ) * spread;
				wy = a1 + dy * t + ( b1[ 1 ] * ca + b2[ 1 ] * sa ) * spread;
				wz = a2 + dz * t + ( b1[ 2 ] * ca + b2[ 2 ] * sa ) * spread;
				rad = 410000 + 180000 * u3;
				const endProx = Math.abs( t - 0.5 ) * 2;
				heat = Math.min( 0.72, 0.10 + 0.24 * ( 1 - u3 ) * ( 1 - u3 ) + 0.16 * endProx + 0.08 * Math.min( 1.5, str ) );
				wgt = ( 0.55 + 0.85 * Math.min( 2.2, str ) ) * ( 1.15 - 0.45 * u3 );

			} else {

				const idx = sampleCdf( wallCdf.cdf, wallCount, u0 * wallCdf.total );
				const k3 = idx * 3;
				// Uniform barycentric sample on triangle (A, B, C)
				let r1 = Math.sqrt( u1 ), r2 = u2;
				const wa = 1 - r1, wb = r1 * ( 1 - r2 ), wc = r1 * r2;
				const a0 = wallA[ k3 ], a1 = wallA[ k3 + 1 ], a2 = wallA[ k3 + 2 ];
				const b0 = wallB[ k3 ], b1v = wallB[ k3 + 1 ], b2v = wallB[ k3 + 2 ];
				const c0v = wallC[ k3 ], c1v = wallC[ k3 + 1 ], c2v = wallC[ k3 + 2 ];
				// Wall normal
				const e1x = b0 - a0, e1y = b1v - a1, e1z = b2v - a2;
				const e2x = c0v - a0, e2y = c1v - a1, e2z = c2v - a2;
				let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
				const nInv = 1 / Math.max( 1, Math.hypot( nx, ny, nz ) );
				ax = nx * nInv; ay = ny * nInv; az = nz * nInv;
				const thick = ( u3 * 2 - 1 ) * 260000;
				wx = a0 * wa + b0 * wb + c0v * wc + ax * thick;
				wy = a1 * wa + b1v * wb + c1v * wc + ay * thick;
				wz = a2 * wa + b2v * wb + c2v * wc + az * thick;
				rad = 520000 + 210000 * Math.abs( u3 * 2 - 1 );
				heat = 0.06 + 0.20 * u1;
				wgt = 0.22 + 0.35 * wallStr[ idx ];

			}

			// Continuous global macro-warp so super-filaments sweep organically.
			globalWarp( wx, wy, wz, 11500000, SW_WARP_AMP, warpTmp );
			wx += warpTmp[ 0 ]; wy += warpTmp[ 1 ]; wz += warpTmp[ 2 ];

			const r2 = wx * wx + wy * wy + wz * wz;
			// Keep away from exact origin so L0 = 0 remains the sole Milky Way domain anchor.
			if ( r2 <= UNIVERSE_RADIUS_SQ && r2 > 180000 * 180000 ) break;
			if ( attempt === 23 ) {

				// Deterministic interior fallback if 24 draws landed outside ball.
				const r = Math.cbrt( u0 ) * ( UNIVERSE_RADIUS * 0.96 );
				const th = u1 * TWO_PI, cp = u2 * 2 - 1, sp = Math.sqrt( Math.max( 0, 1 - cp * cp ) );
				wx = r * sp * Math.cos( th ); wy = r * cp; wz = r * sp * Math.sin( th );

			}

		}

		// Split Float64 world position into (hi, lo) Float32 pairs for sub-light-year GPU precision everywhere!
		const xHi = Math.fround( wx ), yHi = Math.fround( wy ), zHi = Math.fround( wz );
		const xLo = Math.fround( wx - xHi ), yLo = Math.fround( wy - yHi ), zLo = Math.fround( wz - zHi );
		const k4 = s * 4;
		posHi[ k4 ] = xHi; posHi[ k4 + 1 ] = yHi; posHi[ k4 + 2 ] = zHi; posHi[ k4 + 3 ] = rad;
		posLo[ k4 ] = xLo; posLo[ k4 + 1 ] = yLo; posLo[ k4 + 2 ] = zLo; posLo[ k4 + 3 ] = hash2( s, salt ^ 0x517cc1b7 ) * INV_2P32;
		// Pack kind (0, 1, 2) as integer part + heat in [0, 0.999) as fractional part!
		axisMeta[ k4 ] = ax; axisMeta[ k4 + 1 ] = ay; axisMeta[ k4 + 2 ] = az; axisMeta[ k4 + 3 ] = kind + Math.min( 0.995, Math.max( 0, heat ) );
		rawWeight[ s ] = wgt;
		weightSum += wgt;

	}

	// Calibrate exact integer galaxy counts so sum(counts) === modelTotals.galaxies identically!
	const targetGalaxies = modelTotals.galaxies;
	const scale = targetGalaxies / weightSum;
	let allocated = 0;
	for ( let s = 0; s < L0_COUNT; s ++ ) {

		const c = Math.max( 64, Math.floor( rawWeight[ s ] * scale ) );
		counts[ s ] = c;
		allocated += c;

	}

	// Distribute the exact remainder deterministically across the richest nodes so sum === targetGalaxies!
	let diff = targetGalaxies - allocated;
	if ( diff !== 0 ) {

		const step = diff > 0 ? 1 : - 1;
		let rem = Math.abs( diff );
		let s = 0;
		while ( rem > 0 ) {

			if ( step > 0 || counts[ s ] > 64 ) {

				counts[ s ] += step;
				rem --;

			}

			s = ( s + 17 ) % L0_COUNT;

		}

	}

	// Fill linear RGB tint (normalized to per-galaxy mean light ~0.68 so flux = color * count is physically calibrated!)
	for ( let s = 0; s < L0_COUNT; s ++ ) {

		const k4 = s * 4;
		const heat = axisMeta[ k4 + 3 ] - Math.floor( axisMeta[ k4 + 3 ] );
		const light = 0.55 + 0.95 * heat;
		webColorFromHeatLight( heat, light, colTmp );
		colorCount[ k4 ] = colTmp[ 0 ];
		colorCount[ k4 + 1 ] = colTmp[ 1 ];
		colorCount[ k4 + 2 ] = colTmp[ 2 ];
		colorCount[ k4 + 3 ] = counts[ s ];

	}

	const result = {
		seed: salt,
		density,
		count: L0_COUNT,
		posHi,
		posLo,
		axisMeta,
		colorCount,
		counts,
		totalGalaxies: targetGalaxies,
		totalStars: modelTotals.stars
	};

	if ( rootCache.size >= 4 ) rootCache.delete( rootCache.keys().next().value );
	rootCache.set( cacheKey, result );
	return result;

}

// --- Shared Russian-Doll Child Geometry (100% bit-matched with WGSL compute shader!) ---

function evalBranchChild( px, py, pz, pax, pay, paz, pRad, pKind, pHeat, pGalaxies, childIdx, hashSeed, out ) {

	const galaxies = partitionCount64( pGalaxies, childIdx, pKind );

	if ( childIdx === 0 ) {

		// Exact anchor invariance: child 0 sits at exact parent position!
		out.x = px; out.y = py; out.z = pz;
		out.ax = pax; out.ay = pay; out.az = paz;
		out.radius = pRad * 0.22;
		out.kind = pKind;
		out.heat = Math.min( 0.995, pHeat + 0.04 );
		out.galaxies = galaxies;
		return out;

	}

	const h0 = hash3( hashSeed, childIdx, 0x9e3779b9 );
	const h1 = hash3( hashSeed, childIdx, 0x85ebca6b );
	const h2 = hash3( hashSeed, childIdx, 0xc2b2ae35 );
	const h3 = hash3( hashSeed, childIdx, 0x27d4eb2d );
	const u0 = ( h0 >>> 8 ) * ( 1 / 16777216 );
	const u1 = ( h1 >>> 8 ) * ( 1 / 16777216 );
	const u2 = ( h2 >>> 8 ) * ( 1 / 16777216 );
	const u3 = ( h3 >>> 8 ) * ( 1 / 16777216 );

	const b1 = [ 0, 0, 0 ], b2 = [ 0, 0, 0 ];
	orthoBasis( pax, pay, paz, b1, b2 );

	let dx = 0, dy = 0, dz = 0;
	let cax = pax, cay = pay, caz = paz;
	let cKind = pKind;
	let cHeat = pHeat;

	if ( pKind === 0 ) {

		// Super-node / Cluster hub: dense warm core + 6 radiating cosmic-web spokes!
		if ( childIdx <= 19 ) {

			const ang = u0 * TWO_PI;
			const cp = u1 * 2 - 1;
			const sp = Math.sqrt( Math.max( 0, 1 - cp * cp ) );
			const dirX = sp * Math.cos( ang ), dirY = cp, dirZ = sp * Math.sin( ang );
			const r = ( 0.08 + 0.48 * Math.pow( u2, 1.4 ) ) * pRad;
			dx = dirX * r; dy = dirY * r; dz = dirZ * r;
			cax = dirX; cay = dirY; caz = dirZ;
			cKind = childIdx <= 6 ? 0 : 1;
			cHeat = Math.min( 0.99, pHeat * ( 0.85 + 0.25 * ( 1 - u2 ) ) );

		} else {

			// 6 radiating filament spokes bridging outward to adjacent filaments
			const spoke = ( childIdx - 20 ) % 6;
			const sh0 = hash2( hashSeed, spoke + 101 );
			const sh1 = hash2( hashSeed, spoke + 211 );
			const sa = ( ( sh0 >>> 8 ) * ( 1 / 16777216 ) + spoke * ( 1 / 6 ) ) * TWO_PI;
			const sc = ( ( sh1 >>> 8 ) * ( 1 / 16777216 ) ) * 1.6 - 0.8;
			const ss = Math.sqrt( Math.max( 0, 1 - sc * sc ) );
			const sx = ss * Math.cos( sa ), sy = sc, sz = ss * Math.sin( sa );
			const sb1 = [ 0, 0, 0 ], sb2 = [ 0, 0, 0 ];
			orthoBasis( sx, sy, sz, sb1, sb2 );
			const along = ( 0.22 + 1.05 * u0 ) * pRad;
			const perp = ( 0.04 + 0.16 * u1 * u1 ) * pRad;
			const pang = u2 * TWO_PI;
			dx = sx * along + ( sb1[ 0 ] * Math.cos( pang ) + sb2[ 0 ] * Math.sin( pang ) ) * perp;
			dy = sy * along + ( sb1[ 1 ] * Math.cos( pang ) + sb2[ 1 ] * Math.sin( pang ) ) * perp;
			dz = sz * along + ( sb1[ 2 ] * Math.cos( pang ) + sb2[ 2 ] * Math.sin( pang ) ) * perp;
			cax = sx; cay = sy; caz = sz;
			cKind = 1;
			cHeat = Math.max( 0.18, pHeat * ( 0.78 - 0.35 * u0 ) );

		}

	} else if ( pKind === 1 ) {

		// Filament: continuous curved spine [-1.15, +1.15] R along axis + 3 branching tendrils + faint sheet wisps!
		if ( childIdx <= 35 ) {

			const along = ( u0 * 2.3 - 1.15 ) * pRad;
			const perp = ( 0.04 + 0.20 * u1 * u1 ) * pRad;
			const pang = u2 * TWO_PI;
			const ca = Math.cos( pang ), sa = Math.sin( pang );
			dx = pax * along + ( b1[ 0 ] * ca + b2[ 0 ] * sa ) * perp;
			dy = pay * along + ( b1[ 1 ] * ca + b2[ 1 ] * sa ) * perp;
			dz = paz * along + ( b1[ 2 ] * ca + b2[ 2 ] * sa ) * perp;
			cax = pax; cay = pay; caz = paz;
			cKind = childIdx <= 5 ? 0 : 1;
			cHeat = childIdx <= 5 ? Math.min( 0.96, pHeat + 0.36 ) : Math.max( 0.08, pHeat * ( 0.72 + 0.22 * ( 1 - u1 ) ) );

		} else if ( childIdx <= 55 ) {

			// 3 branching sub-filaments splitting off the spine at organic angles (35°–75°)
			const branch = ( childIdx - 36 ) % 3;
			const bh0 = hash2( hashSeed, branch + 307 );
			const bh1 = hash2( hashSeed, branch + 409 );
			const bang = ( ( bh0 >>> 8 ) * ( 1 / 16777216 ) + branch * ( 1 / 3 ) ) * TWO_PI;
			const rootT = ( ( ( bh1 >>> 8 ) * ( 1 / 16777216 ) ) * 1.4 - 0.7 ) * pRad;
			const tilt = 0.55; // ~56° off spine
			const ct = Math.cos( bang ), st = Math.sin( bang );
			let bx = pax * tilt + ( b1[ 0 ] * ct + b2[ 0 ] * st ) * 0.835;
			let by = pay * tilt + ( b1[ 1 ] * ct + b2[ 1 ] * st ) * 0.835;
			let bz = paz * tilt + ( b1[ 2 ] * ct + b2[ 2 ] * st ) * 0.835;
			const bInv = 1 / Math.max( 1e-6, Math.hypot( bx, by, bz ) );
			bx *= bInv; by *= bInv; bz *= bInv;
			const bb1 = [ 0, 0, 0 ], bb2 = [ 0, 0, 0 ];
			orthoBasis( bx, by, bz, bb1, bb2 );
			const along = ( 0.12 + 0.98 * u0 ) * pRad;
			const perp = ( 0.03 + 0.14 * u1 * u1 ) * pRad;
			const pang = u2 * TWO_PI;
			dx = pax * rootT + bx * along + ( bb1[ 0 ] * Math.cos( pang ) + bb2[ 0 ] * Math.sin( pang ) ) * perp;
			dy = pay * rootT + by * along + ( bb1[ 1 ] * Math.cos( pang ) + bb2[ 1 ] * Math.sin( pang ) ) * perp;
			dz = paz * rootT + bz * along + ( bb1[ 2 ] * Math.cos( pang ) + bb2[ 2 ] * Math.sin( pang ) ) * perp;
			cax = bx; cay = by; caz = bz;
			cKind = 1;
			cHeat = Math.max( 0.12, pHeat * ( 0.72 - 0.25 * u0 ) );

		} else {

			// Delicate wall/sheet bridges spanning between branches
			const ang = u0 * TWO_PI;
			const rr = ( 0.25 + 0.85 * Math.sqrt( u1 ) ) * pRad;
			const along = ( u2 * 2 - 1 ) * 0.85 * pRad;
			dx = pax * along + ( b1[ 0 ] * Math.cos( ang ) + b2[ 0 ] * Math.sin( ang ) ) * rr;
			dy = pay * along + ( b1[ 1 ] * Math.cos( ang ) + b2[ 1 ] * Math.sin( ang ) ) * rr;
			dz = paz * along + ( b1[ 2 ] * Math.cos( ang ) + b2[ 2 ] * Math.sin( ang ) ) * rr;
			cax = b1[ 0 ] * Math.cos( ang ) + b2[ 0 ] * Math.sin( ang );
			cay = b1[ 1 ] * Math.cos( ang ) + b2[ 1 ] * Math.sin( ang );
			caz = b1[ 2 ] * Math.cos( ang ) + b2[ 2 ] * Math.sin( ang );
			cKind = 2;
			cHeat = 0.08 + 0.14 * u3;

		}

	} else {

		// Wall / Sheet: wispy 2D lace across (B1, B2) perpendicular to normal pax
		const strand = childIdx % 3;
		const sh = hash2( hashSeed, strand + 503 );
		const sang = ( ( sh >>> 8 ) * ( 1 / 16777216 ) + strand * ( 1 / 3 ) ) * TWO_PI;
		const sc = Math.cos( sang ), ss = Math.sin( sang );
		const tx = b1[ 0 ] * sc + b2[ 0 ] * ss;
		const ty = b1[ 1 ] * sc + b2[ 1 ] * ss;
		const tz = b1[ 2 ] * sc + b2[ 2 ] * ss;
		const px2 = - b1[ 0 ] * ss + b2[ 0 ] * sc;
		const py2 = - b1[ 1 ] * ss + b2[ 1 ] * sc;
		const pz2 = - b1[ 2 ] * ss + b2[ 2 ] * sc;
		const along = ( u0 * 2.2 - 1.1 ) * pRad;
		const across = ( u1 * 2 - 1 ) * 0.42 * pRad;
		const thick = ( u2 * 2 - 1 ) * 0.16 * pRad;
		dx = tx * along + px2 * across + pax * thick;
		dy = ty * along + py2 * across + pay * thick;
		dz = tz * along + pz2 * across + paz * thick;
		cax = tx; cay = ty; caz = tz;
		cKind = childIdx <= 12 ? 1 : 2;
		cHeat = 0.06 + 0.18 * ( 1 - Math.abs( u1 * 2 - 1 ) );

	}

	// Continuous global trigonometric warp for organic curvature (zero straight sticks!).
	const warp = [ 0, 0, 0 ];
	globalWarp( px + dx, py + dy, pz + dz, pRad * 3.1, pRad * 0.14, warp );
	out.x = px + dx + warp[ 0 ];
	out.y = py + dy + warp[ 1 ];
	out.z = pz + dz + warp[ 2 ];
	out.ax = cax; out.ay = cay; out.az = caz;
	out.radius = pRad * ( 0.19 + 0.06 * u3 );
	out.kind = cKind;
	out.heat = Math.min( 0.995, Math.max( 0.02, cHeat ) );
	out.galaxies = galaxies;
	return out;

}

export function evalL0( roots, l0, out = {} ) {

	const k4 = l0 * 4;
	const x = roots.posHi[ k4 ] + roots.posLo[ k4 ];
	const y = roots.posHi[ k4 + 1 ] + roots.posLo[ k4 + 1 ];
	const z = roots.posHi[ k4 + 2 ] + roots.posLo[ k4 + 2 ];
	const radius = roots.posHi[ k4 + 3 ];
	const ax = roots.axisMeta[ k4 ], ay = roots.axisMeta[ k4 + 1 ], az = roots.axisMeta[ k4 + 2 ];
	const meta = roots.axisMeta[ k4 + 3 ];
	const kind = Math.floor( meta );
	const heat = meta - kind;
	out.x = x; out.y = y; out.z = z;
	out.ax = ax; out.ay = ay; out.az = az;
	out.radius = radius;
	out.kind = kind;
	out.heat = heat;
	out.galaxies = roots.counts[ l0 ];
	return out;

}

export function evalL1( roots, l0, l1, out = {} ) {

	const p = evalL0( roots, l0, {} );
	const hSeed = hash2( l0, roots.seed ^ 0x517cc1b7 );
	return evalBranchChild( p.x, p.y, p.z, p.ax, p.ay, p.az, p.radius, p.kind, p.heat, p.galaxies, l1, hSeed, out );

}

export function evalL2( roots, l0, l1, l2, out = {} ) {

	const p = evalL1( roots, l0, l1, {} );
	const hSeed = hash3( l0, l1, roots.seed ^ 0x243f6a88 );
	return evalBranchChild( p.x, p.y, p.z, p.ax, p.ay, p.az, p.radius, p.kind, p.heat, p.galaxies, l2, hSeed, out );

}

export function evalL3( roots, l0, l1, l2, l3, out = {} ) {

	const p = evalL2( roots, l0, l1, l2, {} );
	const m3 = p.galaxies;
	const isMW = l0 === 0 && l1 === 0 && l2 === 0 && l3 === 0;

	if ( l3 === 0 ) {

		out.x = p.x; out.y = p.y; out.z = p.z;
		out.heat = isMW ? 0.62 : Math.min( 0.99, p.heat + 0.12 );
		out.light = isMW ? 2.4 : 1.55 + 1.15 * p.heat;
		out.galaxies = 1;
		return out;

	}

	const hSeed = hash4( l0, l1, l2, roots.seed ^ 0x6a09e667 );
	const h0 = hash3( hSeed, l3, 0x9e3779b9 );
	const h1 = hash3( hSeed, l3, 0x85ebca6b );
	const h2 = hash3( hSeed, l3, 0xc2b2ae35 );
	const h3 = hash3( hSeed, l3, 0x27d4eb2d );
	const u0 = ( h0 >>> 8 ) * ( 1 / 16777216 );
	const u1 = ( h1 >>> 8 ) * ( 1 / 16777216 );
	const u2 = ( h2 >>> 8 ) * ( 1 / 16777216 );
	const u3 = ( h3 >>> 8 ) * ( 1 / 16777216 );

	const b1 = [ 0, 0, 0 ], b2 = [ 0, 0, 0 ];
	orthoBasis( p.ax, p.ay, p.az, b1, b2 );

	let dx = 0, dy = 0, dz = 0;
	const R = p.radius;

	if ( p.kind === 0 ) {

		// Cluster core: NFW-like concentrated halo slightly elongated along axis
		const ang = u0 * TWO_PI;
		const cp = u1 * 2 - 1;
		const sp = Math.sqrt( Math.max( 0, 1 - cp * cp ) );
		const r = ( 0.04 + 0.95 * Math.pow( u2, 1.55 ) ) * R;
		const lx = sp * Math.cos( ang ) * r * 0.85;
		const ly = sp * Math.sin( ang ) * r * 0.85;
		const lz = cp * r * 1.2;
		dx = b1[ 0 ] * lx + b2[ 0 ] * ly + p.ax * lz;
		dy = b1[ 1 ] * lx + b2[ 1 ] * ly + p.ay * lz;
		dz = b1[ 2 ] * lx + b2[ 2 ] * ly + p.az * lz;

	} else if ( p.kind === 1 ) {

		// Filament segment: galaxies strung along curved filament spine [-1.15, +1.15] R
		const along = ( u0 * 2.3 - 1.15 ) * R;
		const perp = ( 0.03 + 0.30 * u1 * u1 ) * R;
		const ang = u2 * TWO_PI;
		dx = p.ax * along + ( b1[ 0 ] * Math.cos( ang ) + b2[ 0 ] * Math.sin( ang ) ) * perp;
		dy = p.ay * along + ( b1[ 1 ] * Math.cos( ang ) + b2[ 1 ] * Math.sin( ang ) ) * perp;
		dz = p.az * along + ( b1[ 2 ] * Math.cos( ang ) + b2[ 2 ] * Math.sin( ang ) ) * perp;

	} else {

		// Wall / Local group sheet
		const ang = u0 * TWO_PI;
		const rr = Math.sqrt( u1 ) * 1.05 * R;
		const thick = ( u2 * 2 - 1 ) * 0.28 * R;
		dx = ( b1[ 0 ] * Math.cos( ang ) + b2[ 0 ] * Math.sin( ang ) ) * rr + p.ax * thick;
		dy = ( b1[ 1 ] * Math.cos( ang ) + b2[ 1 ] * Math.sin( ang ) ) * rr + p.ay * thick;
		dz = ( b1[ 2 ] * Math.cos( ang ) + b2[ 2 ] * Math.sin( ang ) ) * rr + p.az * thick;

	}

	// Keep Milky Way's 900 kly immediate halo clear so no neighbour intersects the disc.
	if ( l0 === 0 && l1 === 0 && l2 === 0 ) {

		const d = Math.hypot( dx, dy, dz );
		if ( d < 900 ) {

			const scale = ( 900 + d ) / Math.max( 1e-3, d );
			dx *= scale; dy *= scale; dz *= scale;

		}

	}

	// Brightest-first stratified luminosity quantile: uRank in (0, 1] strictly decreasing with l3!
	const uRank = Math.max( 0, 1 - ( l3 + u3 ) / Math.max( 1, m3 ) );
	const light = p.kind === 0
		? 0.38 + 2.4 * uRank * uRank * uRank
		: p.kind === 1
			? 0.24 + 1.45 * uRank * uRank * uRank * uRank
			: 0.14 + 0.38 * uRank * uRank;
	const heat = Math.min( 0.96, Math.max( 0.04, p.heat * 0.65 + 0.35 * uRank * uRank ) );

	out.x = p.x + dx;
	out.y = p.y + dy;
	out.z = p.z + dz;
	out.heat = heat;
	out.light = light;
	out.galaxies = 1;
	return out;

}

// --- Galaxy identity, demographics & profile (matching AsteriaUniverse.js) ---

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

	return ( n >>> 0 ).toString( 36 ).toUpperCase().padStart( width, '0' );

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

export function isMilkyWayAddress( addr ) {

	return !! addr && addr.l0 === 0 && addr.l1 === 0 && addr.l2 === 0 && addr.l3 === 0;

}

export function galaxyHash( addr, seed = 0 ) {

	const salt = typeof seed === 'number' ? ( seed >>> 0 ) : seedSalt( seed );
	if ( isMilkyWayAddress( addr ) && salt === 0 ) return 0;
	const packedSub = ( ( addr.l1 & 63 ) << 6 ) | ( addr.l2 & 63 );
	return hash4( addr.l0, packedSub, addr.l3, salt ^ 0x243f6a88 );

}

function discFrameFor( addr, h ) {

	if ( isMilkyWayAddress( addr ) ) {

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

export function galaxyDemographics( addr, options = {} ) {

	const salt = typeof options.seed === 'number' ? ( options.seed >>> 0 ) : seedSalt( options.seed ?? '' );
	const abundance = options.abundance ?? 1;

	if ( isMilkyWayAddress( addr ) ) {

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

	const h = galaxyHash( addr, salt );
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

export function galaxyProfile( addr, options = {} ) {

	const salt = typeof options.seed === 'number' ? ( options.seed >>> 0 ) : seedSalt( options.seed ?? '' );
	if ( isMilkyWayAddress( addr ) ) {

		return {
			name: 'Milky Way', type: 'Spiral', arms: 4, twist: 1, spread: 1, speed: 1, direction: 'cw',
			core: '#ffb463', armsColor: '#528bff', knots: '#e975b4',
			bulge: 1, warp: 1, widthScale: 1, heightScale: 1, densityScale: 1,
			coreLight: 1, clumps: 0.15, dustAmount: 1, phase: 0,
			discFrame: discFrameFor( addr, 0 )
		};

	}

	const h = galaxyHash( addr, salt );
	const shape = hash32( h ^ 0x9e3779b9 );
	const motion = hash32( h ^ 0x243f6a88 );
	const sectorTag = addr.l0 ? ' S' + surveyCode( addr.l0, 4 ) : '';
	const clusterIdx = ( addr.l1 << 6 ) | addr.l2;
	const clusterTag = clusterIdx ? ' C' + surveyCode( clusterIdx, 3 ) : '';
	const name = SURVEY_ROOTS[ h & 31 ] + SURVEY_MIDDLES[ ( h >>> 5 ) & 15 ] + SURVEY_ENDINGS[ ( h >>> 9 ) & 15 ] +
		sectorTag + clusterTag + ' G' + surveyCode( addr.l3, 3 );
	const demo = galaxyDemographics( addr, options );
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
		discFrame: discFrameFor( addr, h )
	};

}

export function structureName( addr, level, kind, salt = 0 ) {

	if ( level === 0 && addr.l0 === 0 ) return 'Laniakea Super-Filament';
	const h = hash4( addr.l0, addr.l1, addr.l2, ( salt ^ 0x517cc1b7 ) + level * 131 );
	const base = SURVEY_ROOTS[ h & 31 ] + SURVEY_MIDDLES[ ( h >>> 5 ) & 15 ] + SURVEY_ENDINGS[ ( h >>> 9 ) & 15 ];
	if ( level === 0 ) return base + ( kind === 0 ? ' Supercluster' : kind === 1 ? ' Mega-Filament' : ' Great Wall' );
	if ( level === 1 ) return base + ( kind === 0 ? ' Supercluster Core' : kind === 1 ? ' Cosmic Filament' : ' Web Sheet' );
	return base + ( kind === 0 ? ' Galaxy Cluster' : kind === 1 ? ' Filament Group' : ' Galaxy Group' );

}

export function nodeAt( roots, addr, level = 3, options = {} ) {

	const abundance = options.abundance ?? 1;
	const l0 = Math.max( 0, Math.min( roots.count - 1, addr.l0 | 0 ) );
	const l1 = level >= 1 ? Math.max( 0, Math.min( M1 - 1, addr.l1 | 0 ) ) : 0;
	const l2 = level >= 2 ? Math.max( 0, Math.min( M2 - 1, addr.l2 | 0 ) ) : 0;
	const l3 = level >= 3 ? Math.max( 0, addr.l3 | 0 ) : 0;
	const clean = { l0, l1, l2, l3 };

	if ( level >= 3 ) {

		const parent = evalL2( roots, l0, l1, l2 );
		const clampedL3 = Math.min( l3, Math.max( 0, parent.galaxies - 1 ) );
		clean.l3 = clampedL3;
		const leaf = evalL3( roots, l0, l1, l2, clampedL3 );
		const demo = galaxyDemographics( clean, { seed: roots.seed, abundance } );
		const profile = galaxyProfile( clean, { seed: roots.seed, abundance } );
		const color = webColorFromHeatLight( leaf.heat, leaf.light );
		return {
			level: 3,
			address: clean,
			worldKly: [ leaf.x, leaf.y, leaf.z ],
			radiusKly: demo.diameter * 0.0005,
			galaxies: 1,
			stars: BigInt( demo.population ),
			kind: parent.kind,
			color,
			hash: galaxyHash( clean, roots.seed ),
			isMilkyWay: isMilkyWayAddress( clean ),
			...demo,
			...profile,
			key: addressKey( clean )
		};

	}

	const node = level === 0 ? evalL0( roots, l0 ) : level === 1 ? evalL1( roots, l0, l1 ) : evalL2( roots, l0, l1, l2 );
	const stars = BigInt( node.galaxies ) * BigInt( Math.round( MEAN_STARS_PER_GALAXY * abundance ) );
	const anchorAddress = { l0, l1, l2, l3: 0 };
	const anchorProfile = galaxyProfile( anchorAddress, { seed: roots.seed, abundance } );
	return {
		level,
		address: anchorAddress,
		worldKly: [ node.x, node.y, node.z ],
		radiusKly: node.radius,
		galaxies: node.galaxies,
		stars,
		kind: node.kind,
		name: structureName( anchorAddress, level, node.kind, roots.seed ),
		anchorName: anchorProfile.name,
		color: webColorFromHeatLight( node.heat, 0.55 + 0.95 * node.heat )
	};

}

export function galaxyAt( roots, addr, options = {} ) {

	return nodeAt( roots, addr, 3, options );

}

export function addressKey( addr ) {

	if ( isMilkyWayAddress( addr ) ) return 'g-0';
	return `u-${ addr.l0 }-${ addr.l1 }-${ addr.l2 }-${ addr.l3 }`;

}

export function encodeAddress( addr ) {

	if ( isMilkyWayAddress( addr ) ) return '';
	return `${ addr.l0.toString( 36 ) }.${ addr.l1.toString( 36 ) }.${ addr.l2.toString( 36 ) }.${ addr.l3.toString( 36 ) }`;

}

export function decodeAddress( str ) {

	if ( ! str ) return null;
	const parts = String( str ).split( '.' );
	if ( parts.length !== 4 ) return null;
	const vals = parts.map( p => parseInt( p, 36 ) );
	if ( vals.some( v => ! Number.isInteger( v ) || v < 0 ) ) return null;
	if ( vals[ 0 ] >= L0_COUNT || vals[ 1 ] >= M1 || vals[ 2 ] >= M2 ) return null;
	return { l0: vals[ 0 ], l1: vals[ 1 ], l2: vals[ 2 ], l3: vals[ 3 ] };

}

export function sameAddress( a, b ) {

	return !! a && !! b && a.l0 === b.l0 && a.l1 === b.l1 && a.l2 === b.l2 && a.l3 === b.l3;

}

/**
 * Finds real individual galaxies near `centerKly` by descending only the L0/L1/L2
 * domains whose bounding spheres overlap the query sphere. Used for nearby charts,
 * autopilot targets, and curated preset destinations (dwarf spiral, giant spiral,
 * giant elliptical).
 */
export function queryNearbyGalaxies( roots, centerKly, radiusKly, maxCount = 64, options = {} ) {

	const cx = centerKly[ 0 ], cy = centerKly[ 1 ], cz = centerKly[ 2 ];
	const found = [];
	const l0Out = {}, l1Out = {}, l2Out = {}, l3Out = {};

	// Scan L0 roots whose expanded domain (1.6 * R0) can reach the query sphere.
	for ( let l0 = 0; l0 < roots.count; l0 ++ ) {

		const k4 = l0 * 4;
		const rx = roots.posHi[ k4 ] + roots.posLo[ k4 ] - cx;
		const ry = roots.posHi[ k4 + 1 ] + roots.posLo[ k4 + 1 ] - cy;
		const rz = roots.posHi[ k4 + 2 ] + roots.posLo[ k4 + 2 ] - cz;
		const reach0 = radiusKly + roots.posHi[ k4 + 3 ] * 1.85;
		if ( rx * rx + ry * ry + rz * rz > reach0 * reach0 ) continue;

		evalL0( roots, l0, l0Out );
		const hSeed1 = hash2( l0, roots.seed ^ 0x517cc1b7 );
		for ( let l1 = 0; l1 < M1; l1 ++ ) {

			evalBranchChild( l0Out.x, l0Out.y, l0Out.z, l0Out.ax, l0Out.ay, l0Out.az, l0Out.radius, l0Out.kind, l0Out.heat, l0Out.galaxies, l1, hSeed1, l1Out );
			if ( l1Out.galaxies <= 0 ) continue;
			const reach1 = radiusKly + l1Out.radius * 1.85;
			const dx1 = l1Out.x - cx, dy1 = l1Out.y - cy, dz1 = l1Out.z - cz;
			if ( dx1 * dx1 + dy1 * dy1 + dz1 * dz1 > reach1 * reach1 ) continue;

			const hSeed2 = hash3( l0, l1, roots.seed ^ 0x243f6a88 );
			for ( let l2 = 0; l2 < M2; l2 ++ ) {

				evalBranchChild( l1Out.x, l1Out.y, l1Out.z, l1Out.ax, l1Out.ay, l1Out.az, l1Out.radius, l1Out.kind, l1Out.heat, l1Out.galaxies, l2, hSeed2, l2Out );
				if ( l2Out.galaxies <= 0 ) continue;
				const reach2 = radiusKly + l2Out.radius * 1.65;
				const dx2 = l2Out.x - cx, dy2 = l2Out.y - cy, dz2 = l2Out.z - cz;
				if ( dx2 * dx2 + dy2 * dy2 + dz2 * dz2 > reach2 * reach2 ) continue;

				const limit3 = Math.min( l2Out.galaxies, options.maxPerCluster ?? 256 );
				for ( let l3 = 0; l3 < limit3; l3 ++ ) {

					evalL3( roots, l0, l1, l2, l3, l3Out );
					const dx = l3Out.x - cx, dy = l3Out.y - cy, dz = l3Out.z - cz;
					const d2 = dx * dx + dy * dy + dz * dz;
					if ( d2 <= radiusKly * radiusKly ) {

						found.push( {
							address: { l0, l1, l2, l3 },
							worldKly: [ l3Out.x, l3Out.y, l3Out.z ],
							distanceKly: Math.sqrt( d2 ),
							light: l3Out.light,
							heat: l3Out.heat
						} );

					}

				}

			}

		}

	}

	found.sort( ( a, b ) => a.distanceKly - b.distanceKly );
	return found.slice( 0, maxCount );

}

export function findPresetDestinations( roots, options = {} ) {

	const picks = { 'dwarf-spiral': null, 'giant-spiral': null, 'giant-elliptical': null };
	// Search inside L0=0, L1=0 (Milky Way's home cosmic-web region) for fast, nearby curated galaxies.
	for ( let l2 = 0; l2 < M2; l2 ++ ) {

		const c = evalL2( roots, 0, 0, l2 );
		for ( let l3 = 0; l3 < Math.min( c.galaxies, 128 ); l3 ++ ) {

			if ( l2 === 0 && l3 === 0 ) continue;
			const addr = { l0: 0, l1: 0, l2, l3 };
			const d = galaxyDemographics( addr, { seed: roots.seed, abundance: options.abundance ?? 1 } );
			if ( ! picks[ 'dwarf-spiral' ] && d.type === 'Spiral' && d.population <= 12e9 ) picks[ 'dwarf-spiral' ] = addr;
			if ( ! picks[ 'giant-spiral' ] && d.type === 'Spiral' && d.population >= 450e9 ) picks[ 'giant-spiral' ] = addr;
			if ( ! picks[ 'giant-elliptical' ] && d.type === 'Elliptical' && d.population >= 1e12 ) picks[ 'giant-elliptical' ] = addr;
			if ( picks[ 'dwarf-spiral' ] && picks[ 'giant-spiral' ] && picks[ 'giant-elliptical' ] ) return picks;

		}

	}

	return picks;

}
