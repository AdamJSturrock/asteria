// Distant canopy rules for AsteriaFlora. These are pure functions with no
// Three.js dependency, so placement, caching and fading can be tested on the CPU.
//
// Original implementation. Two ideas are adapted and no code is copied:
// - a deterministic, camera-independent cell grid whose terrain samples
//   are cached within a fixed bound (the-matrix, src/sim);
// - a silhouette proxy that stands in for detailed
//   foliage at range (ProcThreeTree, million-tree-forest impostors, MIT,
//   SamG-Coder and contributors).

// Near trees: one candidate per 14 m cell within 232 m. Their vertices
// squash into the ground between 162 m and 210 m (see AsteriaFlora).
export const TREE_STEP = 14;
export const NEAR_REACH = 232;
export const NEAR_SINK = [ 162, 210 ];

// Canopy proxies grow over the same band, ending before the smallest near
// tree has flattened, and shrink away between 600 m and 660 m.
export const CANOPY_RISE = [ 162, 184 ];
export const CANOPY_FADE = [ 600, 660 ];
// The canopy is rebuilt after 24 m of travel. Its reach covers the fade
// from any point reached since the last rebuild.
export const CANOPY_MOVE = 24;
export const CANOPY_REACH = CANOPY_FADE[ 1 ] + CANOPY_MOVE + 4;
// New cells sampled per update. The cache retains the rest.
export const CANOPY_BUDGET = 640;
// Instances per species. A full forest averages about 1,300 within the reach.
export const CANOPY_CAPACITY = 1600;
// Crowns grow from, and collapse to, a point this far below the root.
export const CANOPY_BURY = 2;
// Cached cells before cells outside the canopy's neighbourhood are dropped.
export const CACHE_LIMIT = 16384;

// Integer hash of a cell and salt. Matches the original near-tree random.
export function hash( seed, i, j, salt ) {

	let h = seed ^ Math.imul( i, 0x7feb352d ) ^ Math.imul( j, 0x846ca68b ) ^ Math.imul( salt, 0x9e3779b9 );
	h = Math.imul( h ^ ( h >>> 16 ), 0x85ebca6b );
	h = Math.imul( h ^ ( h >>> 13 ), 0xc2b2ae35 );
	return ( ( h ^ ( h >>> 16 ) ) >>> 0 ) / 4294967296;

}

export function smoothstep( low, high, x ) {

	const t = Math.min( 1, Math.max( 0, ( x - low ) / ( high - low ) ) );
	return t * t * ( 3 - 2 * t );

}

// Fraction of a near tree of the given scale still above its root at
// distance d. CPU mirror of the shader's squash.
export function nearShown( d, size ) {

	return Math.max( 0, 1 - 1.5 * smoothstep( NEAR_SINK[ 0 ], NEAR_SINK[ 1 ], d ) / size );

}

// Linear scale of a canopy proxy about its buried anchor at distance d.
// CPU mirror of the shader's growth.
export function canopyScale( d ) {

	return smoothstep( CANOPY_RISE[ 0 ], CANOPY_RISE[ 1 ], d ) * ( 1 - smoothstep( CANOPY_FADE[ 0 ], CANOPY_FADE[ 1 ], d ) );

}

// Cell offsets within a radius in cells, nearest first, as flat (i, j) pairs.
// A spent budget then leaves only the outermost cells unsampled. One extra
// cell of radius covers sites jittered out of their cell. Ties are broken by
// row, then column, so the order does not depend on sort stability.
export function spiral( radius ) {

	const n = Math.ceil( radius + 1 ), cells = [];
	for ( let j = - n; j <= n; j ++ ) {

		for ( let i = - n; i <= n; i ++ ) {

			if ( i * i + j * j <= ( radius + 1 ) ** 2 ) cells.push( [ i, j ] );

		}

	}

	cells.sort( ( a, b ) => a[ 0 ] ** 2 + a[ 1 ] ** 2 - b[ 0 ] ** 2 - b[ 1 ] ** 2 || a[ 1 ] - b[ 1 ] || a[ 0 ] - b[ 0 ] );
	return Int32Array.from( cells.flat() );

}

// Unique numeric key for any cell within 117,000 km of the origin.
const SPAN = 16777216;
export function cellKey( i, j ) {

	return i * SPAN + j;

}

export function cellOf( key ) {

	const i = Math.round( key / SPAN );
	return [ i, key - i * SPAN ];

}

// Once the cache passes its limit, drop cells more than keep cells from the
// centre on either axis. Returns the number removed.
export function prune( cache, ci, cj, keep, limit = CACHE_LIMIT ) {

	if ( cache.size <= limit ) return 0;
	let removed = 0;
	for ( const key of cache.keys() ) {

		const [ i, j ] = cellOf( key );
		if ( Math.abs( i - ci ) > keep || Math.abs( j - cj ) > keep ) {

			cache.delete( key );
			removed ++;

		}

	}

	return removed;

}

const toLinear = c => c <= 0.04045 ? c / 12.92 : ( ( c + 0.055 ) / 1.055 ) ** 2.4;

/**
 * Light a crown as one leafy mass. Leaves face every way, so shading each by
 * its own side left half of them black in full sun. Point them outwards from
 * the middle of the crown and a little upwards instead.
 */
export function crownNormals( geometry ) {

	const { position, normal } = geometry.attributes;
	const at = position.array, out = normal.array;
	geometry.computeBoundingBox();
	const { min, max } = geometry.boundingBox;
	const cx = ( min.x + max.x ) / 2, cz = ( min.z + max.z ) / 2;
	const cy = min.y + ( max.y - min.y ) * 0.35;
	for ( let i = 0; i < at.length; i += 3 ) {

		const x = at[ i ] - cx, y = at[ i + 1 ] - cy, z = at[ i + 2 ] - cz;
		const d = Math.hypot( x, y, z ) || 1;
		const ny = y / d + 0.45, n = Math.hypot( x / d, ny, z / d ) || 1;
		out[ i ] = x / d / n;
		out[ i + 1 ] = ny / n;
		out[ i + 2 ] = z / d / n;

	}

	normal.needsUpdate = true;
	return geometry;

}

// Project the existing tree once per species from two sides and above.
// A single texture and six triangles retain gaps in the leaves and the
// slender trunk. All three cards rotate and sway with the original tree.
export function crownProxy( parts ) {

	const tile = 64, width = tile * 2;
	const pixels = new Uint8Array( width * width * 4 );
	const depth = new Float32Array( width * width ).fill( - Infinity );
	const position = [], uv = [], index = [];
	const leaves = parts[ 1 ].geometry;
	leaves.computeBoundingBox();
	const lo = leaves.boundingBox.min.toArray(), hi = leaves.boundingBox.max.toArray();
	const middle = ( hi[ 1 ] + lo[ 1 ] ) / 2;
	lo[ 1 ] = - 1;

	function project( u, v, w, centre, ox, oy ) {

		const start = position.length / 3;
		for ( const [ a, b ] of [ [ 0, 0 ], [ 1, 0 ], [ 0, 1 ], [ 1, 1 ] ] ) {

			const point = [];
			point[ u ] = a ? hi[ u ] : lo[ u ];
			point[ v ] = b ? hi[ v ] : lo[ v ];
			point[ w ] = centre;
			position.push( ...point );
			uv.push( ( ox + 2 + a * ( tile - 4 ) ) / width, ( oy + 2 + b * ( tile - 4 ) ) / width );

		}

		index.push( start, start + 1, start + 2, start + 2, start + 1, start + 3 );

		for ( const { geometry, material } of parts ) {

			const attrs = geometry.attributes;
			const pos = attrs.position.array;
			const { data, width: side } = material.map.image;
			const coords = attrs.uv.array, colors = attrs.color.array, ids = geometry.index.array;
			const x = i => ox + 2 + ( pos[ 3 * i + u ] - lo[ u ] ) / ( hi[ u ] - lo[ u ] ) * ( tile - 4 );
			const y = i => oy + 2 + ( pos[ 3 * i + v ] - lo[ v ] ) / ( hi[ v ] - lo[ v ] ) * ( tile - 4 );
			for ( let t = 0; t < ids.length; t += 3 ) {

				const a = ids[ t ], b = ids[ t + 1 ], c = ids[ t + 2 ];
				const ax = x( a ), bx = x( b ), cx = x( c ), ay = y( a ), by = y( b ), cy = y( c );
				const det = ( bx - ax ) * ( cy - ay ) - ( by - ay ) * ( cx - ax );
				if ( Math.abs( det ) < 1e-6 ) continue;
				const left = Math.max( ox, Math.floor( Math.min( ax, bx, cx ) ) );
				const right = Math.min( ox + tile - 1, Math.ceil( Math.max( ax, bx, cx ) ) );
				const bottom = Math.max( oy, Math.floor( Math.min( ay, by, cy ) ) );
				const top = Math.min( oy + tile - 1, Math.ceil( Math.max( ay, by, cy ) ) );
				for ( let j = bottom; j <= top; j ++ ) for ( let i = left; i <= right; i ++ ) {

					const dx = i + 0.5 - ax, dy = j + 0.5 - ay;
					const f = ( dx * ( cy - ay ) - dy * ( cx - ax ) ) / det;
					const g = ( dy * ( bx - ax ) - dx * ( by - ay ) ) / det;
					const e = 1 - f - g;
					if ( Math.min( e, f, g ) < 0 ) continue;
					const p = i + j * width;
					const z = e * pos[ 3 * a + w ] + f * pos[ 3 * b + w ] + g * pos[ 3 * c + w ];
					if ( z <= depth[ p ] ) continue;
					const texel = k => Math.floor( side * ( e * coords[ a * 2 + k ] + f * coords[ b * 2 + k ] + g * coords[ c * 2 + k ] ) ) & ( side - 1 );
					const sample = 4 * ( texel( 0 ) + side * texel( 1 ) );
					if ( data[ sample + 3 ] < material.alphaTest * 255 ) continue;
					depth[ p ] = z;
					for ( let k = 0; k < 3; k ++ ) {

						const light = e * colors[ a * 3 + k ] + f * colors[ b * 3 + k ] + g * colors[ c * 3 + k ];
						pixels[ p * 4 + k ] = Math.min( 255, Math.round( toLinear( data[ sample + k ] / 255 ) * light * 255 ) );

					}

					pixels[ p * 4 + 3 ] = 255;

				}

			}

		}

	}

	project( 0, 1, 2, 0, 0, 0 );
	project( 2, 1, 0, 0, tile, 0 );
	project( 0, 2, 1, middle, 0, tile );
	return { position, index, uv, pixels, width };

}
