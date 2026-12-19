// Where water runs on one square of a planet. Pure functions on typed arrays,
// with no Three.js dependency, so the whole survey can be tested on the CPU.
//
// Original implementation of published methods: depressions are filled by
// priority flood (Barnes et al. 2014), then valleys are cut with the implicit
// stream-power step (Braun and Willett 2013). Dry worlds add slides at the
// angle of repose (Musgrave et al. 1989) and channels that drop their load
// where they slow (after Davy and Lague 2009). Every function is a generator,
// so the caller can spread one survey over as many frames as it needs.

const clamp = ( v, a, b ) => Math.max( a, Math.min( b, v ) );
const smooth = ( v, a, b ) => {

	const t = clamp( ( v - a ) / ( b - a ), 0, 1 );
	return t * t * ( 3 - 2 * t );

};

export function finish( survey ) {

	let step;
	do step = survey.next(); while ( ! step.done );
	return step.value;

}

// Water keeps a fall of a centimetre a cell, even over a filled basin.
const FALL = 0.01;
// The eight neighbours of a cell, row by row: offsets in x and y, then the
// share of a fall that counts as slope, less along a diagonal.
const NEIGHBOURS8 = Float64Array.of( - 1, - 1, Math.SQRT1_2, 0, - 1, 1, 1, - 1, Math.SQRT1_2, - 1, 0, 1, 1, 0, 1, - 1, 1, Math.SQRT1_2, 0, 1, 1, 1, 1, Math.SQRT1_2 );
// How far, in metres of height, the order in which a level floor is reached
// may wander from the order of its filled height.
const WANDER = 0.38;
// Upstream area, in square kilometres, that keeps a channel wet all year.
export const SPRING = 0.85;
// Banks ease into the surrounding land over this many metres.
const REACH = 92;
// Room for the network on the GPU. The smallest headwaters go first.
export const MAX_NODES = 16384, MAX_LINKS = 1 << 18;

// Full width in metres. Wider than nature at the small end, so a brook is
// still legible from the air, and close to bankfull width for a large river.
export const widthOf = area => 5.2 * Math.max( area, SPRING ) ** 0.46;
export const depthOf = width => 0.5 + 0.052 * width;

// Cells leave the queue in order of filled height. Each one drains to the
// lowest neighbour already visited, so every receiver precedes its sources.
// On a grid that knows its place on the planet (grid.origin), a cell raised
// to fill a hollow or a flat drains to whichever neighbour reached it first,
// and reaches its own neighbours in an order drawn from the planet. Water
// then wanders across a level floor and forks as real channels do, instead
// of running in straight ranks from the outlet.
function* flood( grid, heights, filled, receiver, order ) {

	const { n, outlet } = grid;
	const [ ox, oy ] = grid.origin ?? [ 0, 0 ], scale = grid.scale ?? 1, wander = grid.origin ? WANDER : 0, seed = grid.seed ?? 0;
	const total = n * n;
	const done = new Uint8Array( total );
	const keys = new Float32Array( total + 1 ), heap = new Int32Array( total + 1 );
	let size = 0;

	function push( i, key ) {

		let at = ++ size;
		while ( at > 1 ) {

			const up = at >> 1;
			if ( keys[ up ] <= key ) break;
			keys[ at ] = keys[ up ];
			heap[ at ] = heap[ up ];
			at = up;

		}

		keys[ at ] = key;
		heap[ at ] = i;

	}

	function pop() {

		const top = heap[ 1 ], key = keys[ size ], last = heap[ size -- ];
		let at = 1;
		for ( let next = 2; next <= size; next = at * 2 ) {

			if ( next < size && keys[ next + 1 ] < keys[ next ] ) next ++;
			if ( keys[ next ] >= key ) break;
			keys[ at ] = keys[ next ];
			heap[ at ] = heap[ next ];
			at = next;

		}

		keys[ at ] = key;
		heap[ at ] = last;
		return top;

	}

	for ( let i = 0; i < total; i ++ ) {

		receiver[ i ] = - 1;
		if ( ! outlet[ i ] ) continue;
		filled[ i ] = heights[ i ];
		done[ i ] = 1;
		push( i, heights[ i ] );

	}

	// Neighbours in the same order as before, as offsets in each axis.
	const steps = NEIGHBOURS8, last = n - 1;
	let count = 0;
	while ( size > 0 ) {

		if ( ( count & 8191 ) === 8191 ) yield;
		const i = pop();
		// Mark popped cells separately from queued ones so a non-filled cell
		// can never point to a delayed filled neighbour still in the heap.
		done[ i ] = 2;
		order[ count ++ ] = i;
		const x = i % n, y = ( i - x ) / n, level = filled[ i ];
		const inner = x > 0 && y > 0 && x < last && y < last;
		const choose = ! outlet[ i ] && ! ( wander && level > heights[ i ] );
		let steepest = 0;
		for ( let s = 0; s < 24; s += 3 ) {

			const dx = steps[ s ], dy = steps[ s + 1 ];
			if ( ! inner ) {

				const u = x + dx, v = y + dy;
				if ( u < 0 || v < 0 || u > last || v > last ) continue;

			}

			const j = i + dy * n + dx;
			if ( done[ j ] === 0 ) {

				done[ j ] = 1;
				receiver[ j ] = i;
				const h = heights[ j ], f = h > level + FALL ? h : level + FALL;
				filled[ j ] = f;
				push( j, f > h && wander ? f + wander * flatRelief( ox + ( x + dx ) * scale, oy + ( y + dy ) * scale, seed ) : f );

			} else if ( choose && done[ j ] === 2 ) {

				const slope = ( level - filled[ j ] ) * steps[ s + 2 ];
				if ( slope > steepest ) {

					steepest = slope;
					receiver[ i ] = j;

				}

			}

		}

	}

	return count;

}

// Square kilometres draining through each cell, with any that arrive from
// beyond the grid (grid.inflow).
function accumulate( grid, receiver, order, area ) {

	area.fill( ( grid.spacing / 1000 ) ** 2 );
	if ( grid.inflow ) for ( let i = 0; i < area.length; i ++ ) area[ i ] += grid.inflow[ i ];
	for ( let k = order.length - 1; k >= 0; k -- ) {

		const i = order[ k ];
		if ( receiver[ i ] >= 0 ) area[ receiver[ i ] ] += area[ i ];

	}

}

function hash( i, j, seed ) {

	let h = Math.imul( i, 374761393 ) ^ Math.imul( j, 668265263 ) ^ seed;
	h = Math.imul( h ^ h >>> 13, 1274126177 );
	return ( ( h ^ h >>> 16 ) >>> 0 ) / 4294967296;

}

// Gradient noise, in -1..1. Water needs slopes without a preferred axis.
export function noise( x, y, seed ) {

	const i = Math.floor( x ), j = Math.floor( y );
	const u = x - i, v = y - j;
	const corner = ( a, b ) => {

		const turn = hash( i + a, j + b, seed ) * Math.PI * 2;
		return Math.cos( turn ) * ( u - a ) + Math.sin( turn ) * ( v - b );

	};

	const s = u * u * u * ( u * ( u * 6 - 15 ) + 10 ), t = v * v * v * ( v * ( v * 6 - 15 ) + 10 );
	const top = corner( 0, 0 ) * ( 1 - s ) + corner( 1, 0 ) * s;
	return 1.5 * ( top * ( 1 - t ) + ( corner( 0, 1 ) * ( 1 - s ) + corner( 1, 1 ) * s ) * t );

}

const GRADIENTS2 = Int8Array.of( 1, 1, - 1, 1, 1, - 1, - 1, - 1, 1, 0, - 1, 0, 0, 1, 0, - 1,
	2, 1, - 2, 1, 2, - 1, - 2, - 1, 1, 2, - 1, 2, 1, - 2, - 1, - 2 );
const INV_SQRT5 = 1 / Math.sqrt( 5 );

// Fast 2D gradient noise in roughly -1..1 without trig per corner.
function fastNoise( x, y, seed ) {

	const i = Math.floor( x ), j = Math.floor( y );
	const u = x - i, v = y - j;
	const s = u * u * u * ( u * ( u * 6 - 15 ) + 10 ), t = v * v * v * ( v * ( v * 6 - 15 ) + 10 );
	const dot = ( a, b, dx, dy ) => {

		let h = Math.imul( a, 374761393 ) ^ Math.imul( b, 668265263 ) ^ seed;
		h = Math.imul( h ^ h >>> 13, 1274126177 );
		const idx = ( h ^ h >>> 16 ) & 15;
		const scale = idx >= 8 ? INV_SQRT5 : idx < 4 ? Math.SQRT1_2 : 1;
		return ( GRADIENTS2[ idx * 2 ] * dx + GRADIENTS2[ idx * 2 + 1 ] * dy ) * scale;

	};

	const top = dot( i, j, u, v ) * ( 1 - s ) + dot( i + 1, j, u - 1, v ) * s;
	const low = dot( i, j + 1, u, v - 1 ) * ( 1 - s ) + dot( i + 1, j + 1, u - 1, v - 1 ) * s;
	return 1.5 * ( top * ( 1 - t ) + low * t );

}

// Tiny planet-fixed relief in 0..1 with sinuous troughs and gentle swells.
// u and v are in 80 m fine-cell units from the planet face centre, so far,
// wide, fine and neighbouring surveys all pick the same meanders across flats.
export function flatRelief( u, v, seed ) {

	const wx = fastNoise( u * 0.022, v * 0.022, seed ^ 0x4b1d ) * 12;
	const wy = fastNoise( u * 0.022, v * 0.022, seed ^ 0x6a09 ) * 12;
	const a = fastNoise( ( u + wx ) * 0.036, ( v + wy ) * 0.036, seed ^ 0x3c6e );
	const b = fastNoise( ( u + wx * 0.5 ) * 0.092, ( v + wy * 0.5 ) * 0.092, seed ^ 0x1b87 );
	const trough = Math.sqrt( a * a + 0.04 ) - 0.2;
	return clamp( ( 0.5 * trough + 0.22 * a + 0.16 * b + 0.17 ) / 0.96, 0, 1 );

}

// Add hills to coastal lowlands without chopping troughs off flat at 1 m.
const hillsFloor = ( base, delta ) => delta >= 0 ? base + delta : base > 0 ? base * base / ( base - delta ) : 0;

const rimOf = ( i, n ) => {

	const x = i % n, y = ( i - x ) / n;
	return Math.min( x, y, n - 1 - x, n - 1 - y );

};

// Running means along rows, then columns. Three passes approach a Gaussian.
function* blur( values, n, radius ) {

	const line = new Float32Array( n );
	for ( let pass = 0; pass < 3; pass ++ ) {

		for ( const [ step, stride ] of [ [ 1, n ], [ n, 1 ] ] ) {

			for ( let k = 0; k < n; k ++ ) {

				const start = k * stride;
				let sum = 0;
				for ( let i = 0; i < n; i ++ ) line[ i ] = values[ start + i * step ];
				for ( let i = - radius; i <= radius; i ++ ) sum += line[ clamp( i, 0, n - 1 ) ];
				for ( let i = 0; i < n; i ++ ) {

					values[ start + i * step ] = sum / ( 2 * radius + 1 );
					sum += line[ Math.min( n - 1, i + radius + 1 ) ] - line[ Math.max( 0, i - radius ) ];

				}

			}

			yield;

		}

	}

}

// Let rivers work on a landscape while it rises towards its first height.
// wear says how strongly they cut, and how loose ground settles after them.
function* evolve( grid, ground, rise, passes, guard, work, wear = WET, seed = 0 ) {

	const { n, spacing, outlet } = grid;
	const total = n * n;
	const { filled, area, receiver, order } = work;
	const [ ox, oy ] = grid.origin ?? [ 0, 0 ], scale = grid.scale ?? 1, meander = !! grid.origin;
	const cutBuf = wear !== WET && wear.flow > 0 ? work.cut ??= new Float32Array( total ) : null;
	const settle = wear.deposit > 0 ? work.start ??= new Float32Array( total ) : null;
	const carried = settle ? work.carried ??= new Float32Array( total ) : null;
	for ( let pass = 0; pass < passes; pass ++ ) {

		if ( wear.flow > 0 ) {

			const count = yield* flood( grid, ground, filled, receiver, order );
			accumulate( grid, receiver, order, area );
			if ( settle ) settle.set( ground );
			if ( cutBuf ) cutBuf.fill( 0 );
			yield;
			for ( let k = 0; k < count; k ++ ) {

				const i = order[ k ];
				if ( outlet[ i ] ) continue;
				// On a dry world a hollow stays a hollow, filling only with what
				// is washed into it: a playa, not a lake bed.
				const up = rise[ i ] * ( guard && guard[ i ] > 0 ? 0 : 1 );
				const fill = filled[ i ] - ground[ i ];
				const hollow = ( wear !== WET || grid.noFill ) && fill > 0.5;
				// A grid that only refines leaves hollows and the larger streams as
				// the wider squares left them. The land still rises evenly, since
				// which cells those are depends on where this square ends.
				if ( grid.largest !== undefined && ( hollow || area[ i ] > grid.largest ) ) {

					ground[ i ] += up;
					work.lifted[ i ] += up;
					continue;

				}

				if ( hollow ) continue;
				const down = receiver[ i ];
				const step = Math.abs( i - down ) === 1 || Math.abs( i - down ) === n ? spacing : spacing * Math.SQRT2;
				// Soft beds wear away faster than the hard ones above them.
				const power = 92 * wear.flow * area[ i ] ** 0.48 / step * ( wear.beds > 0 ? 1 + wear.beds * ( 0.7 - 1.3 * hardness( ground[ i ], seed, BED ) ) : 1 );
				// Silt settles in closed basins, leaving a gently undulating
				// alluvial floor rather than a dead-flat plate.
				if ( work.lifted ) work.lifted[ i ] += up;
				let swell = 0;
				if ( wear === WET && meander && ! grid.noFill && fill > 0.05 ) {

					const x = i % n, y = ( i - x ) / n;
					swell = 1.6 * smooth( fill, 0.05, 2.5 ) * flatRelief( ox + x * scale, oy + y * scale, seed );

				}

				const h = filled[ i ] + up + swell;
				const next = Math.max( ( h + power * ground[ down ] ) / ( 1 + power ), ground[ down ] + FALL, 1 );
				if ( cutBuf ) cutBuf[ i ] = Math.max( 0, h - next );
				ground[ i ] = next;

			}

			if ( cutBuf ) {

				// A diagonal D8 channel cuts pits at (x, y) and (x+dx, y+dy)
				// while leaving the two orthogonal shoulders standing like dams,
				// which B-spline sampling turns into dotted lines. Measure actual
				// incision before uplift so tributaries are opened too.
				filled.set( ground );
				for ( let k = 0; k < count; k ++ ) {

					const i = order[ k ];
					if ( outlet[ i ] ) continue;
					const cut = cutBuf[ i ];
					if ( cut <= 0.02 ) continue;
					const down = receiver[ i ];
					if ( down < 0 ) continue;
					const diff = down - i;
					if ( diff === 1 || diff === - 1 || diff === n || diff === - n ) continue;
					const dy = diff > 0 ? n : - n, dx = diff - dy;
					const a = i + dx, b = i + dy;
					const floor = 0.5 * ( ground[ i ] + ground[ down ] ), drop = cut * 0.95;
					if ( ! outlet[ a ] && ! ( guard && guard[ a ] > 0 ) && ground[ a ] > floor ) {

						filled[ a ] = Math.min( filled[ a ], Math.max( 1, floor + FALL, ground[ a ] - drop ) );

					}

					if ( ! outlet[ b ] && ! ( guard && guard[ b ] > 0 ) && ground[ b ] > floor ) {

						filled[ b ] = Math.min( filled[ b ], Math.max( 1, floor + FALL, ground[ b ] - drop ) );

					}

				}

				for ( let i = 0; i < total; i ++ ) if ( ! outlet[ i ] ) ground[ i ] = filled[ i ];

			}

			if ( settle ) {

				// What this pass wore away travels down the channel, and settles
				// wherever the slope can no longer carry it: fans where gullies
				// leave the hills, and level floors in the wider valleys.
				carried.fill( 0 );
				for ( let k = count - 1; k >= 0; k -- ) {

					const i = order[ k ];
					if ( outlet[ i ] ) continue;
					const down = receiver[ i ];
					const step = Math.abs( i - down ) === 1 || Math.abs( i - down ) === n ? spacing : spacing * Math.SQRT2;
					let load = carried[ i ] + Math.max( 0, settle[ i ] - ground[ i ] );
					if ( grid.carry !== undefined && area[ i ] > grid.carry ) {

						// A narrower square leaves the larger streams to the wider
						// ones. What its gullies carry settles as a fan where they meet
						// one, instead of travelling on to wherever this square ends.
						ground[ i ] += Math.min( load * 0.55 * wear.deposit, step * 0.06 );
						continue;

					}

					const room = 620 * Math.sqrt( area[ i ] ) * Math.max( 0, ground[ i ] - ground[ down ] ) / step;
					if ( load > room ) {

						const drop = Math.min( ( load - room ) * 0.55 * wear.deposit, step * 0.06 );
						load -= drop;
						if ( drop > 0.25 && ! ( guard && guard[ i ] > 0 ) ) {

							// Spread part of each deposit onto low neighbours so
							// gully mouths build broad alluvial fans.
							let nbs = 0;
							const h = ground[ i ] + step * 0.12;
							const c0 = i - 1, c1 = i + 1, c2 = i - n, c3 = i + n;
							const ok0 = ! outlet[ c0 ] && ! ( guard && guard[ c0 ] > 0 ) && ground[ c0 ] < h;
							const ok1 = ! outlet[ c1 ] && ! ( guard && guard[ c1 ] > 0 ) && ground[ c1 ] < h;
							const ok2 = ! outlet[ c2 ] && ! ( guard && guard[ c2 ] > 0 ) && ground[ c2 ] < h;
							const ok3 = ! outlet[ c3 ] && ! ( guard && guard[ c3 ] > 0 ) && ground[ c3 ] < h;
							nbs = ( ok0 ? 1 : 0 ) + ( ok1 ? 1 : 0 ) + ( ok2 ? 1 : 0 ) + ( ok3 ? 1 : 0 );
							if ( nbs > 0 ) {

								ground[ i ] += drop * 0.55;
								const side = drop * 0.45 / nbs;
								if ( ok0 ) ground[ c0 ] += side;
								if ( ok1 ) ground[ c1 ] += side;
								if ( ok2 ) ground[ c2 ] += side;
								if ( ok3 ) ground[ c3 ] += side;

							} else ground[ i ] += drop;

						} else ground[ i ] += drop;

					}

					carried[ down ] += load;

				}

			}

			yield;

		}

		if ( wear === WET || ! ( wear.beds > 0 || wear.deposit > 0 || wear.slides ) ) {

			// Loose slopes slide once they are steeper than about 38 degrees,
			// and creep gently below that, which rounds off the divides.
			const talus = wear.talus * spacing;
			for ( let j = 1; j < n - 1; j ++ ) {

				for ( let i = j * n + 1; i < j * n + n - 1; i ++ ) {

					if ( outlet[ i ] ) continue;
					const h = ground[ i ];
					const a = ground[ i - 1 ], b = ground[ i + 1 ], c = ground[ i - n ], d = ground[ i + n ];
					const low = Math.min( a, b, c, d );
					const creep = ( ( a + b + c + d ) / 4 - h ) * wear.creep;
					filled[ i ] = Math.max( 1, Math.min( h + creep, low + talus * 1.15 ) );

				}

			}

			for ( let i = 0; i < total; i ++ ) if ( ! outlet[ i ] ) ground[ i ] = filled[ i ];

		} else {

			// Rock that is too steep falls to the foot of its slope and piles up
			// there at the angle of repose. Distributing falls across every steep
			// neighbour builds smooth 32-degree talus aprons beneath hard benches.
			const soft = wear.talus * spacing, hard = wear.cliff * spacing;
			filled.set( ground );
			for ( let j = 1; j < n - 1; j ++ ) {

				for ( let i = j * n + 1; i < j * n + n - 1; i ++ ) {

					if ( outlet[ i ] ) continue;
					const h = ground[ i ];
					let steepest = 0;
					for ( let k = 0; k < 8; k ++ ) {

						const o = NEIGHBOURS[ k ], slope = ( h - ground[ i + o[ 1 ] * n + o[ 0 ] ] ) / o[ 2 ];
						if ( slope > steepest ) steepest = slope;

					}

					if ( steepest > soft ) {

						const limit = wear.beds > 0 ? soft + ( hard - soft ) * wear.beds * hardness( h, seed, BED ) : soft;
						let maxEx = 0, sumEx = 0;
						for ( let k = 0; k < 8; k ++ ) {

							const o = NEIGHBOURS[ k ], ex = ( h - ground[ i + o[ 1 ] * n + o[ 0 ] ] ) - limit * o[ 2 ];
							if ( ex > 0 ) {

								sumEx += ex;
								if ( ex > maxEx ) maxEx = ex;

							}

						}

						if ( maxEx > 0 ) {

							const fall = maxEx * 0.45, share = fall / sumEx;
							filled[ i ] -= fall;
							for ( let k = 0; k < 8; k ++ ) {

								const o = NEIGHBOURS[ k ], nb = i + o[ 1 ] * n + o[ 0 ];
								const ex = ( h - ground[ nb ] ) - limit * o[ 2 ];
								if ( ex > 0 && ! outlet[ nb ] ) filled[ nb ] += ex * share;

							}

						}

					}

					const mean = ( ground[ i - 1 ] + ground[ i + 1 ] + ground[ i - n ] + ground[ i + n ] ) / 4;
					filled[ i ] += ( mean - h ) * wear.creep;

				}

			}

			for ( let i = 0; i < total; i ++ ) if ( ! outlet[ i ] ) ground[ i ] = Math.max( 1, filled[ i ] );

		}

		yield;

	}

}

// The eight neighbours of a cell, with their distance in cells.
const NEIGHBOURS = [ [ - 1, 0, 1 ], [ 1, 0, 1 ], [ 0, - 1, 1 ], [ 0, 1, 1 ], [ - 1, - 1, Math.SQRT2 ], [ 1, - 1, Math.SQRT2 ], [ - 1, 1, Math.SQRT2 ], [ 1, 1, Math.SQRT2 ] ];

// How today's wet worlds wear down. AsteriaWear.js describes the others.
export const WET = Object.freeze( { liquid: 'water', flow: 1, hills: 1, lift: 1, talus: 0.78, cliff: 0.78, beds: 0, creep: 0.11, deposit: 0, detail: 0.08, wind: 0, slides: false, limit: 700, smoothing: 4 } );

// Hard and soft beds by height above the sea, about thick metres apart.
// Layers lie level, as they were laid down, and vary in thickness so no two
// benches are alike. Returns 0 for soft beds and 1 for the hardest.
export function hardness( height, seed, thick ) {

	const bed = height / thick + 0.35 * Math.sin( height / thick * 0.61 + seed );
	const i = Math.floor( bed ), f = bed - i;
	// Each bed is hard or soft, with a sharp change between them.
	const a = hash( i, 0, seed ), b = hash( i + 1, 0, seed );
	return smooth( a + ( b - a ) * smooth( f, 0.72, 0.9 ), 0.54, 0.68 );

}

/**
 * Wear valleys into a square of land and trace its rivers.
 *
 * heights: metres above the sea at the centre of each cell, row by row.
 * guard: optional 0..1 per cell. 1 keeps the ground exactly as it was.
 * hills: optional { rough, region } per cell, from noise fixed to the planet.
 * Without it the hills come from the seed and this square alone.
 * wide: optional { m, heights, rough, region } on cells twice as far apart,
 * centred on the same place and wider than this square.
 * far: optional, the same on cells four times as far apart and wider again.
 * Given both, the main valleys are cut on the widest square, where its edge
 * is too far off to matter, and only refined on the narrower ones, each fed
 * the water that arrives from beyond it. Neighbouring squares then agree.
 * origin: the planet's own index of the first cell, so that bends, crags and
 * the way water crosses a level floor belong to the place, not this square.
 * wear: how this kind of planet wears down (AsteriaWear.js). Wet by default.
 * outlets: optional 1 for each cell where a river leaves on a course of its
 * own, such as a trunk the planet carries on. Its height is the river's bed.
 * Returns the new ground for each cell and the river network.
 */
export function* surveyDrainage( { heights, n, spacing, guard = null, seed = 1, hills = null, wide = null, far = null, origin = null, wear = WET, outlets = null } ) {

	const total = n * n;
	const outlet = new Uint8Array( total );
	const base = Float32Array.from( heights, h => Math.max( 0, h ) );
	if ( wear.smoothing > 0 ) yield* blur( base, n, wear.smoothing );
	// The three squares of a survey on a planet, or one square on its own.
	const layered = !! ( wide && far );
	const [ ox, oy ] = origin ?? [ 0, 0 ];

	// The planet's own hills are kept above half a kilometre across. Finer
	// slopes start as plain noise and take their shape from running water.
	const ground = new Float32Array( total );
	const rise = new Float32Array( total );
	for ( let i = 0; i < total; i ++ ) {

		const x = i % n, y = ( i - x ) / n;
		const protect = guard ? guard[ i ] : 0;
		const edge = rimOf( i, n ) === 0;
		outlet[ i ] = heights[ i ] <= 0 || edge || outlets && outlets[ i ] ? 1 : 0;
		let rough = 0, region;
		if ( hills ) {

			rough = hills.rough[ i ];
			region = hills.region[ i ];

		} else {

			for ( let o = 0, scale = 46, gain = 1; o < 4; o ++, scale /= 2.1, gain *= 0.52 ) rough += gain * noise( x / scale, y / scale, seed + o * 7919 );
			// Plains give way to hill country every ten kilometres or so.
			region = 0.4 + 1.3 * smooth( noise( x / 130, y / 130, seed ^ 0x2f6b ), - 0.35, 0.4 );

		}

		const relief = reliefOf( base[ i ], region );
		const h = hillsFloor( base[ i ], rough * relief * wear.hills );
		// Water goes around protected ground instead of through it. The edge
		// of a layered survey starts as the ground beside it does, so water
		// leaving there finds no step down that a wider square would not.
		const kept = outlet[ i ] && ! ( layered && edge && heights[ i ] > 0 );
		ground[ i ] = kept ? heights[ i ] : Math.max( 1, h + 180 * protect );
		rise[ i ] = 0.034 * relief * ( 1 + 0.7 * rough ) * wear.lift;
		if ( ( i & 32767 ) === 32767 ) yield;

	}

	// The narrower square on every second cell. Cell k covers fine cells
	// 2 ( k - shift ) and the next.
	const half = n >> 1, m = wide ? wide.m : half, shift = ( m - half ) / 2, size = m * m;
	const coarse = { n: m, spacing: spacing * 2, outlet: new Uint8Array( size ), inflow: null, carry: layered ? CARRY : undefined };
	if ( layered ) Object.assign( coarse, { origin: [ ox + 0.5 - 2 * shift, oy + 0.5 - 2 * shift ], scale: 2, seed } );
	const low = new Float32Array( size ), lift = new Float32Array( size );
	const shield = guard ? new Float32Array( size ) : null;
	const work = size => ( { filled: new Float32Array( size ), area: new Float32Array( size ), receiver: new Int32Array( size ), order: new Int32Array( size ), lifted: new Float32Array( size ) } );

	// The widest square, on every fourth cell, cuts the main valleys.
	let settled = null, raised = null;
	if ( layered ) {

		const span = far.m, gap = ( span - ( n >> 2 ) ) / 2, flat = Float32Array.from( far.heights, h => Math.max( 0, h ) );
		yield* blur( flat, span, 1 );
		const grid = { n: span, spacing: spacing * 4, outlet: new Uint8Array( span * span ), origin: [ ox + 1.5 - 4 * gap, oy + 1.5 - 4 * gap ], scale: 4, seed, carry: CARRY * 4 };
		const land = new Float32Array( span * span ), up = new Float32Array( span * span );
		for ( let k = 0; k < span * span; k ++ ) {

			const relief = reliefOf( flat[ k ], far.region[ k ] );
			grid.outlet[ k ] = far.heights[ k ] <= 0 || rimOf( k, span ) === 0 ? 1 : 0;
			land[ k ] = far.heights[ k ] <= 0 ? far.heights[ k ] : Math.max( 1, hillsFloor( flat[ k ], far.rough[ k ] * relief * wear.hills ) );
			up[ k ] = 2.2 * 0.034 * relief * ( 1 + 0.7 * far.rough[ k ] ) * wear.lift;

		}

		const start = land.slice(), widest = work( span * span );
		yield* evolve( grid, land, up, PASSES.far, null, widest, wear, seed );
		yield* flood( grid, land, widest.filled, widest.receiver, widest.order );
		accumulate( grid, widest.receiver, widest.order, widest.area );
		for ( let k = 0; k < span * span; k ++ ) land[ k ] -= start[ k ];
		// From a cell of the narrower square to this one.
		const at = c => ( 2 * ( c - shift ) - 1 ) / 4 + gap;
		settled = k => {

			const c = k % m, r = ( k - c ) / m;
			return sampleGrid( land, span, at( c ), at( r ) );

		};

		raised = k => {

			const c = k % m, r = ( k - c ) / m;
			return sampleGrid( widest.lifted, span, at( c ), at( r ) );

		};

		coarse.inflow = arrivals( grid, widest, m, c => ( ( 4 * ( c - gap ) + 1.5 ) - 0.5 ) / 2 + shift );

	}

	if ( wide ) {

		const flat = Float32Array.from( wide.heights, h => Math.max( 0, h ) );
		yield* blur( flat, m, 2 );
		for ( let k = 0; k < size; k ++ ) {

			const relief = reliefOf( flat[ k ], wide.region[ k ] ), edge = rimOf( k, m ) === 0;
			coarse.outlet[ k ] = wide.heights[ k ] <= 0 || edge ? 1 : 0;
			low[ k ] = coarse.outlet[ k ] && ! ( layered && edge && wide.heights[ k ] > 0 ) ? wide.heights[ k ] : Math.max( 1, hillsFloor( flat[ k ], wide.rough[ k ] * relief * wear.hills ) );
			lift[ k ] = 2.2 * 0.034 * relief * ( 1 + 0.7 * wide.rough[ k ] ) * wear.lift;

		}

	}

	for ( let j = 0; j < half; j ++ ) {

		for ( let i = 0; i < half; i ++ ) {

			const k = ( j + shift ) * m + i + shift, a = 2 * ( j * n + i ), b = a + n;
			if ( shield ) shield[ k ] = Math.max( guard[ a ], guard[ a + 1 ], guard[ b ], guard[ b + 1 ] );
			if ( outlets && ( outlets[ a ] || outlets[ a + 1 ] || outlets[ b ] || outlets[ b + 1 ] ) ) coarse.outlet[ k ] = 1;
			if ( wide ) continue;
			low[ k ] = ( ground[ a ] + ground[ a + 1 ] + ground[ b ] + ground[ b + 1 ] ) / 4;
			lift[ k ] = 2.2 * rise[ a ];
			const sea = outlet[ a ] + outlet[ a + 1 ] + outlet[ b ] + outlet[ b + 1 ];
			coarse.outlet[ k ] ||= sea > 1 || rimOf( k, half ) === 0 ? 1 : 0;

		}

	}

	yield;
	const before = low.slice(), narrow = work( size );
	if ( settled ) for ( let k = 0; k < size; k ++ ) if ( wide.heights[ k ] > 0 && ! ( outlets && coarse.outlet[ k ] && rimOf( k, m ) > 0 ) ) low[ k ] = Math.max( 1, low[ k ] + settled( k ) );
	yield* evolve( coarse, low, lift, layered ? PASSES.wide : 14, shield, narrow, wear, seed );
	for ( let k = 0; k < size; k ++ ) low[ k ] -= before[ k ];
	if ( raised ) for ( let k = 0; k < size; k ++ ) narrow.lifted[ k ] += raised( k );
	const fine = work( total );
	const grid = { n, spacing, outlet, inflow: layered ? arrivals( coarse, narrow, n, c => 2 * ( c - shift ) + 0.5 ) : null };
	if ( layered ) Object.assign( grid, { origin: [ ox, oy ], scale: 1, seed, noFill: true, largest: LARGEST, carry: LARGEST } );
	for ( let i = 0; i < total; i ++ ) {

		if ( outlet[ i ] && ! ( layered && heights[ i ] > 0 && rimOf( i, n ) === 0 ) ) continue;
		const x = i % n, y = ( i - x ) / n;
		ground[ i ] = Math.max( 1, ground[ i ] + sampleGrid( low, m, ( x - 0.5 ) / 2 + shift, ( y - 0.5 ) / 2 + shift ) );

	}

	yield;
	// The finest square only refines what the wider ones settled. Filling or
	// cutting much here would tie the ground to where this square ends.
	yield* evolve( grid, ground, rise, layered ? PASSES.fine : 5, guard, fine, wear, seed );
	if ( wear !== WET ) {

		// The land rose as its rivers cut down. Take that rise away first, so
		// crests stay where the planet put them, canyons sink below the plateau,
		// and benches and 32-degree aprons then slump at their final height.
		if ( wear.flow > 0 ) for ( let i = 0; i < total; i ++ ) {

			if ( outlet[ i ] ) continue;
			const x = i % n, y = ( i - x ) / n;
			ground[ i ] = Math.max( 1, ground[ i ] - fine.lifted[ i ] - sampleGrid( narrow.lifted, m, ( x - 0.5 ) / 2 + shift, ( y - 0.5 ) / 2 + shift ) );

		}

		// Dry ground goes on slumping long after the last flood.
		yield* evolve( grid, ground, rise, 10, guard, fine, { ...wear, flow: 0, deposit: 0 }, seed );

	}

	// One more pass settles the channels on the finished ground.
	yield* flood( grid, ground, fine.filled, fine.receiver, fine.order );
	accumulate( grid, fine.receiver, fine.order, fine.area );

	// Return to the untouched planet around the rim and on protected ground.
	const blend = new Float32Array( total ), surface = new Float32Array( total );
	for ( let i = 0; i < total; i ++ ) {

		const worn = outlet[ i ] ? 0 : smooth( rimOf( i, n ), 1, 34 ) * ( 1 - ( guard ? guard[ i ] : 0 ) );
		blend[ i ] = worn;
		// A single wet square fills its hollows to the brim. The layered ones
		// were filled by their wider squares, and dry hollows stay hollow.
		surface[ i ] = heights[ i ] + ( Math.max( 1, wear === WET && ! layered ? fine.filled[ i ] : ground[ i ] ) - heights[ i ] ) * worn;

	}

	// Bare rock wherever the finished slopes are steep. Keep it on the grid
	// so crags fade in smoothly instead of starting at the edge of a cell.
	const rock = new Float32Array( total );
	for ( let j = 1; j < n - 1; j ++ ) {

		for ( let i = j * n + 1; i < j * n + n - 1; i ++ ) {

			const dx = surface[ i + 1 ] - surface[ i - 1 ], dy = surface[ i + n ] - surface[ i - n ];
			rock[ i ] = blend[ i ] * smooth( Math.sqrt( dx * dx + dy * dy ) / ( 2 * spacing ), 0.3, 0.85 );

		}

	}

	yield;
	const survey = { n, spacing, heights: Float32Array.from( heights ), surface, blend, rock, rivers: null, origin: origin ?? [ 0, 0 ], wear, seed };
	// Ground that only ever slumped has no channels at all.
	survey.rivers = wear.flow > 0 ? yield* traceRivers( survey, outlet, fine, guard, seed ) : dryLand( n );
	if ( wear !== WET ) {

		// A dry world keeps its own finer relief on every slope, ridge and
		// plateau. Only its channel beds, floored with gravel, are smooth.
		const keep = survey.keep = new Float32Array( total ), { near } = survey.rivers;
		for ( let i = 0; i < total; i ++ ) keep[ i ] = 1 - blend[ i ] * ( 1 - wear.detail ) * ( 1 - smooth( near[ i ], 20, 160 ) );

	}

	return survey;

}

// Passes on each square of a layered survey: the widest cuts the main
// valleys, the narrower ones only refine them.
const PASSES = { far: 7, wide: 4, fine: 4 };
// The finest square cuts only side valleys, of up to this many square
// kilometres. Larger streams take the course the wider squares gave them.
const LARGEST = 2;
// What the middle square's streams carry settles once they drain this many
// square kilometres. Larger ones belong to the widest square.
const CARRY = 12;

// Square kilometres that drain into a narrower grid from the part of a wider
// one beyond it, laid on the first cell inside where each stream crosses.
// to( c ) turns a cell index of the wider grid into one of the narrower.
function arrivals( grid, { receiver, area }, size, to ) {

	const { n } = grid, inflow = new Float32Array( size * size );
	const inside = ( x, y ) => x >= 1 && y >= 1 && x <= size - 2 && y <= size - 2;
	for ( let k = 0; k < n * n; k ++ ) {

		const r = receiver[ k ];
		if ( r < 0 ) continue;
		const kx = k % n, rx = r % n, ax = to( kx ), ay = to( ( k - kx ) / n ), bx = to( rx ), by = to( ( r - rx ) / n );
		if ( inside( ax, ay ) || ! inside( bx, by ) ) continue;
		const x = clamp( Math.round( bx ), 1, size - 2 ), y = clamp( Math.round( by ), 1, size - 2 );
		inflow[ y * size + x ] += area[ k ];

	}

	return inflow;

}

// Hard beds are about BED metres apart at the scale of a cell.
const BED = 96;

// Height of the hills a square starts with, from the smoothed planet below.
const reliefOf = ( base, region ) => ( 62 + 0.25 * Math.min( base, 900 ) ) * region * smooth( base, 0, 60 ) + 8;

// Quadratic B-spline. The eye reads the creases of bilinear ground as facets.
export function sampleGrid( values, n, x, y ) {

	const i = clamp( Math.round( x ), 1, n - 2 ), j = clamp( Math.round( y ), 1, n - 2 );
	const u = clamp( x - i, - 0.5, 0.5 ), v = clamp( y - j, - 0.5, 0.5 );
	const a = 0.5 * ( 0.5 - u ) ** 2, b = 0.75 - u * u, c = 0.5 * ( 0.5 + u ) ** 2;
	const k = j * n + i;
	const top = a * values[ k - n - 1 ] + b * values[ k - n ] + c * values[ k - n + 1 ];
	const mid = a * values[ k - 1 ] + b * values[ k ] + c * values[ k + 1 ];
	const low = a * values[ k + n - 1 ] + b * values[ k + n ] + c * values[ k + n + 1 ];
	return top * 0.5 * ( 0.5 - v ) ** 2 + mid * ( 0.75 - v * v ) + low * 0.5 * ( 0.5 + v ) ** 2;

}

// Value and exact derivative (per cell) of the quadratic B-spline in one 3x3 read.
export function sampleGrad( values, n, x, y, out ) {

	const i = clamp( Math.round( x ), 1, n - 2 ), j = clamp( Math.round( y ), 1, n - 2 );
	const u = clamp( x - i, - 0.5, 0.5 ), v = clamp( y - j, - 0.5, 0.5 );
	const ax = 0.5 * ( 0.5 - u ) ** 2, bx = 0.75 - u * u, cx = 0.5 * ( 0.5 + u ) ** 2;
	const dax = u - 0.5, dbx = - 2 * u, dcx = u + 0.5;
	const ay = 0.5 * ( 0.5 - v ) ** 2, by = 0.75 - v * v, cy = 0.5 * ( 0.5 + v ) ** 2;
	const day = v - 0.5, dby = - 2 * v, dcy = v + 0.5;
	const k = j * n + i;
	const r0 = k - n, r2 = k + n;
	const t0 = values[ r0 - 1 ], t1 = values[ r0 ], t2 = values[ r0 + 1 ];
	const m0 = values[ k - 1 ], m1 = values[ k ], m2 = values[ k + 1 ];
	const b0 = values[ r2 - 1 ], b1 = values[ r2 ], b2 = values[ r2 + 1 ];
	const top = ax * t0 + bx * t1 + cx * t2;
	const mid = ax * m0 + bx * m1 + cx * m2;
	const low = ax * b0 + bx * b1 + cx * b2;
	out[ 0 ] = top * ay + mid * by + low * cy;
	out[ 1 ] = ( dax * t0 + dbx * t1 + dcx * t2 ) * ay + ( dax * m0 + dbx * m1 + dcx * m2 ) * by + ( dax * b0 + dbx * b1 + dcx * b2 ) * cy;
	out[ 2 ] = top * day + mid * dby + low * dcy;
	return out;

}

// Each wet cell owns one link to the cell it drains into. Positions are in
// cells, levels in metres above the sea.
function* traceRivers( { n, spacing, heights, surface, origin: [ ox, oy ] }, outlet, { receiver, order, area }, guard, seed ) {

	const total = n * n;
	const node = new Int32Array( total ).fill( - 1 );
	const cells = [], ends = new Map();
	for ( let k = 0; k < total && cells.length < MAX_NODES - 1; k ++ ) {

		const i = order[ k ];
		if ( outlet[ i ] || area[ i ] < SPRING || rimOf( i, n ) < 34 || guard && guard[ i ] > 0.02 ) continue;
		const down = receiver[ i ];
		if ( node[ down ] < 0 ) {

			// A river ends in the sea, where it leaves the survey, or at an
			// outlet inland where a larger river carries it on. Each one has
			// a mouth of its own, even if two share a bay.
			if ( guard && guard[ down ] > 0.02 || heights[ down ] > 0 && rimOf( down, n ) >= 34 && ! outlet[ down ] ) continue;
			if ( heights[ down ] <= 0 ) ends.set( i, cells.length );
			else node[ down ] = cells.length;
			cells.push( down );

		}

		node[ i ] = cells.length;
		cells.push( i );

	}

	yield;
	const count = cells.length;
	const px = new Float32Array( count ), py = new Float32Array( count );
	const level = new Float32Array( count ), width = new Float32Array( count );
	const next = new Int32Array( count ).fill( - 1 ), trunk = new Int32Array( count ).fill( - 1 );
	for ( let k = 0; k < count; k ++ ) {

		const i = cells[ k ], x = i % n, y = ( i - x ) / n;
		const sea = heights[ i ] <= 0, end = sea || rimOf( i, n ) < 34 || outlet[ i ] === 1;
		px[ k ] = x + ( hash( x + ox, y + oy, seed ) - 0.5 ) * ( sea ? 0 : 0.78 );
		py[ k ] = y + ( hash( x + ox, y + oy, seed ^ 0x5bd1e995 ) - 0.5 ) * ( sea ? 0 : 0.78 );
		width[ k ] = widthOf( area[ i ] );
		if ( end ) continue;
		const j = next[ k ] = ends.get( i ) ?? node[ receiver[ i ] ];
		if ( trunk[ j ] < 0 || area[ i ] > area[ cells[ trunk[ j ] ] ] ) trunk[ j ] = k;

	}

	// Round off the compass directions of the grid. Every link shares its
	// two ends, so tributaries stay joined while the bends relax. Keep each
	// node seated on its valley floor rather than pulling it up a canyon wall.
	for ( let pass = 0; pass < 5; pass ++ ) {

		for ( let k = 0; k < count; k ++ ) {

			const a = trunk[ k ], b = next[ k ];
			if ( a < 0 || b < 0 ) continue;
			const nx = px[ k ] + 0.42 * ( ( px[ a ] + px[ b ] ) / 2 - px[ k ] );
			const ny = py[ k ] + 0.42 * ( ( py[ a ] + py[ b ] ) / 2 - py[ k ] );
			const floor = surface[ cells[ k ] ];
			const curH = sampleGrid( surface, n, px[ k ], py[ k ] );
			const nextH = sampleGrid( surface, n, nx, ny );
			if ( nextH <= Math.max( floor + 2.5, curH + 0.5 ) ) {

				px[ k ] = nx;
				py[ k ] = ny;

			}

		}

	}

	// Bring every mouth back to the shoreline, where the water is level with
	// the tide, instead of the middle of the first cell of open sea.
	for ( const [ i, end ] of ends ) {

		const k = node[ i ], x = px[ k ], y = py[ k ], dx = px[ end ] - x, dy = py[ end ] - y;
		let t = 0.1;
		while ( t < 1 && sampleGrid( heights, n, x + dx * t, y + dy * t ) > 0.4 ) t += 0.04;
		t = Math.min( 1, t + 0.06 );
		px[ end ] = x + dx * t;
		py[ end ] = y + dy * t;

	}

	yield;
	// Nodes were listed from the mouth upwards. Anchor each reach to the lower
	// of its smoothed point and its true drainage valley-floor cell so a bend
	// near a canyon wall can never lift upstream reaches into an aqueduct.
	for ( let k = 0; k < count; k ++ ) {

		const floor = Math.min( surface[ cells[ k ] ], sampleGrid( surface, n, px[ k ], py[ k ] ) );
		const land = floor - 0.7 - 0.6 * depthOf( width[ k ] );
		const j = next[ k ];
		level[ k ] = j < 0 ? heights[ cells[ k ] ] <= 0 ? 0 : land : Math.max( level[ j ] + 0.02, land );

	}

	// A cell lists every link whose banks can reach it.
	const starts = new Int32Array( total + 1 );
	const bounds = new Int32Array( count * 4 );
	const bend = new Float32Array( count * 2 );
	for ( let k = 0; k < count; k ++ ) {

		const j = next[ k ];
		if ( j < 0 ) continue;
		// Pull the middle of the link along the tangents at both ends.
		const a = trunk[ k ] < 0 ? k : trunk[ k ], b = next[ j ] < 0 ? j : next[ j ];
		const tangent = trunk[ j ] === k ? 1 : 0.35;
		bend[ k * 2 ] = ( px[ k ] + px[ j ] ) / 2 + ( ( px[ j ] - px[ a ] ) - ( px[ b ] - px[ k ] ) * tangent ) / 16;
		bend[ k * 2 + 1 ] = ( py[ k ] + py[ j ] ) / 2 + ( ( py[ j ] - py[ a ] ) - ( py[ b ] - py[ k ] ) * tangent ) / 16;
		const r = ( Math.max( width[ k ], width[ j ] ) / 2 + REACH ) / spacing;
		const x0 = Math.min( px[ k ], px[ j ], bend[ k * 2 ] ) - r, x1 = Math.max( px[ k ], px[ j ], bend[ k * 2 ] ) + r;
		const y0 = Math.min( py[ k ], py[ j ], bend[ k * 2 + 1 ] ) - r, y1 = Math.max( py[ k ], py[ j ], bend[ k * 2 + 1 ] ) + r;
		const box = [ Math.round( x0 ), Math.round( x1 ), Math.round( y0 ), Math.round( y1 ) ].map( v => clamp( v, 0, n - 1 ) );
		bounds.set( box, k * 4 );
		for ( let y = box[ 2 ]; y <= box[ 3 ]; y ++ ) for ( let x = box[ 0 ]; x <= box[ 1 ]; x ++ ) starts[ y * n + x + 1 ] ++;

	}

	for ( let i = 0; i < total; i ++ ) starts[ i + 1 ] += starts[ i ];
	yield;
	const links = new Int32Array( starts[ total ] ), cursor = starts.slice( 0, total );
	for ( let k = 0; k < count; k ++ ) {

		if ( next[ k ] < 0 ) continue;
		for ( let y = bounds[ k * 4 + 2 ]; y <= bounds[ k * 4 + 3 ]; y ++ ) {

			for ( let x = bounds[ k * 4 ]; x <= bounds[ k * 4 + 1 ]; x ++ ) links[ cursor[ y * n + x ] ++ ] = k;

		}

	}

	// Metres from each cell to the nearest river, up to 2 km. Green follows
	// the water this far into dry country.
	const near = new Float32Array( total ).fill( 2000 );
	for ( let k = 0; k < count; k ++ ) {

		const j = next[ k ];
		if ( j < 0 ) continue;
		const steps = Math.ceil( 2 * Math.hypot( px[ j ] - px[ k ], py[ j ] - py[ k ] ) ) + 1;
		for ( let s = 0; s <= steps; s ++ ) {

			const x = Math.round( px[ k ] + ( px[ j ] - px[ k ] ) * s / steps ), y = Math.round( py[ k ] + ( py[ j ] - py[ k ] ) * s / steps );
			if ( x >= 0 && y >= 0 && x < n && y < n ) near[ y * n + x ] = 0;

		}

	}

	yield;
	const side = spacing, corner = spacing * Math.SQRT2;
	for ( let y = 1; y < n; y ++ ) for ( let x = 1, k = y * n + 1; x < n - 1; x ++, k ++ ) {

		near[ k ] = Math.min( near[ k ], near[ k - 1 ] + side, near[ k - n ] + side, near[ k - n - 1 ] + corner, near[ k - n + 1 ] + corner );

	}

	yield;
	for ( let y = n - 2; y >= 0; y -- ) for ( let x = n - 2, k = y * n + n - 2; x >= 1; x --, k -- ) {

		near[ k ] = Math.min( near[ k ], near[ k + 1 ] + side, near[ k + n ] + side, near[ k + n + 1 ] + corner, near[ k + n - 1 ] + corner );

	}

	return { count, px, py, bend, level, width, next, trunk, starts, links, near };

}

// A river network with nothing in it.
function dryLand( n ) {

	const none = new Int32Array( 0 ), empty = new Float32Array( 0 );
	return { count: 0, px: empty, py: empty, bend: empty, level: empty, width: empty, next: none, trunk: none,
		starts: new Int32Array( n * n + 1 ), links: new Int32Array( 1 ), near: new Float32Array( n * n ).fill( 2000 ) };

}

// Points along one link, as a quadratic curve split into short chords.
export const CHORDS = 5;
export function chord( rivers, k, t, out ) {

	const { px, py, bend, next } = rivers, j = next[ k ];
	const a = ( 1 - t ) ** 2, b = 2 * t * ( 1 - t ), c = t * t;
	// Pass through the middle point, instead of only leaning towards it.
	const mx = 2 * bend[ k * 2 ] - ( px[ k ] + px[ j ] ) / 2, my = 2 * bend[ k * 2 + 1 ] - ( py[ k ] + py[ j ] ) / 2;
	out.x = a * px[ k ] + b * mx + c * px[ j ];
	out.y = a * py[ k ] + b * my + c * py[ j ];
	return out;

}

const from = { x: 0, y: 0 }, to = { x: 0, y: 0 };
const ranges = new Float64Array( CHORDS ), places = new Float64Array( CHORDS );

// Distance in metres outside the water's edge of one link, with the level
// and width at the nearest point. Negative inside the channel.
export function measure( survey, k, x, y, out ) {

	const { rivers, spacing } = survey;
	const { level, width, next } = rivers, j = next[ k ];
	let best = Infinity;
	chord( rivers, k, 0, from );
	for ( let s = 0; s < CHORDS; s ++ ) {

		chord( rivers, k, ( s + 1 ) / CHORDS, to );
		const dx = to.x - from.x, dy = to.y - from.y;
		const t = clamp( ( ( x - from.x ) * dx + ( y - from.y ) * dy ) / Math.max( 1e-9, dx * dx + dy * dy ), 0, 1 );
		const u = x - from.x - dx * t, v = y - from.y - dy * t;
		ranges[ s ] = u * u + v * v;
		places[ s ] = ( s + t ) / CHORDS;
		best = Math.min( best, ranges[ s ] );
		from.x = to.x;
		from.y = to.y;

	}

	// Inside a bend two stretches can be equally near, at quite different
	// levels on a steep river. Average them there instead of switching over.
	const floor = ( 2 / spacing ) ** 2;
	let along = 0, total = 0;
	for ( let s = 0; s < CHORDS; s ++ ) {

		const weight = ( ( best + floor ) / ( ranges[ s ] + floor ) ) ** 5;
		along += places[ s ] * weight;
		total += weight;

	}

	along /= total;
	out.width = width[ k ] + ( width[ j ] - width[ k ] ) * along;
	out.level = level[ k ] + ( level[ j ] - level[ k ] ) * along;
	out.edge = Math.sqrt( best ) * spacing - out.width / 2;
	return out;

}

const hit = { edge: 0, level: 0, width: 0 };

// Apply one survey to a height of the original planet. X and Y are in cells.
// The planet's finer relief rides on top, strongest on steep rock, so the
// two grounds share every boulder where they meet at the rim.
export function carve( survey, x, y, h, water = null, limit = 0 ) {

	const { n, spacing, heights, surface, blend, rock, rivers, origin } = survey;
	if ( water ) water.edge = water.valley = Infinity;
	if ( x < 1 || y < 1 || x > n - 2 || y > n - 2 ) return h;
	// Share one set of quadratic B-spline weights across every survey field.
	const gi = clamp( Math.round( x ), 1, n - 2 ), gj = clamp( Math.round( y ), 1, n - 2 );
	const gu = clamp( x - gi, - 0.5, 0.5 ), gv = clamp( y - gj, - 0.5, 0.5 );
	const ax = 0.5 * ( 0.5 - gu ) ** 2, bx = 0.75 - gu * gu, cx = 0.5 * ( 0.5 + gu ) ** 2;
	const ay = 0.5 * ( 0.5 - gv ) ** 2, by = 0.75 - gv * gv, cy = 0.5 * ( 0.5 + gv ) ** 2;
	const k = gj * n + gi, r0 = k - n, r2 = k + n;
	const read = v => ( ax * v[ r0 - 1 ] + bx * v[ r0 ] + cx * v[ r0 + 1 ] ) * ay +
		( ax * v[ k - 1 ] + bx * v[ k ] + cx * v[ k + 1 ] ) * by +
		( ax * v[ r2 - 1 ] + bx * v[ r2 ] + cx * v[ r2 + 1 ] ) * cy;
	if ( water && rivers.near ) water.valley = read( rivers.near );
	if ( h <= 0 ) return h;
	const cell = Math.round( y ) * n + Math.round( x );
	const worn = read( blend );
	if ( worn <= 0 ) return h;
	const detail = h - read( heights );
	let ground = read( surface ) + detail * ( survey.keep ? read( survey.keep ) : 1 - 0.92 * worn );
	const steep = read( rock );
	if ( steep > 0.004 && limit < 142 ) {

		// Broken rock on the steeper faces, with sharp crests. Rings too
		// coarse to draw an octave leave it out, as the planet's relief does.
		const u = ( x + origin[ 0 ] ) * spacing, v = ( y + origin[ 1 ] ) * spacing;
		const a = noise( u / 71, v / 71, 91 ), b = limit < 54 ? noise( u / 27 + a, v / 27, 47 ) : 0.35, c = limit < 18 ? noise( u / 9, v / 9 + b, 13 ) : 0;
		ground += steep * ( 13 * ( 0.35 - Math.abs( a ) ) + 5.5 * ( 0.35 - Math.abs( b ) ) + 1.4 * c );

	}

	ground = Math.max( Math.min( h, 1 ), ground );
	const first = rivers.starts[ cell ], last = rivers.starts[ cell + 1 ];
	if ( first === last ) return ground;
	// A dry bed is the floor of its own valley, and holds no water to find.
	// How far off it lies is already in water.valley.
	if ( survey.wear && survey.wear.liquid !== 'water' ) return ground;

	// Gently level small hollows beside a river so water does not hang in the
	// air on flat floodplains, but never extrude an artificial dike or cliff
	// wall above the surrounding valley floor.
	let lift = - Infinity;
	for ( let i = first; i < last; i ++ ) {

		const { edge, level } = measure( survey, rivers.links[ i ], x, y, hit );
		if ( edge < REACH ) {

			const capped = Math.min( level + 0.3, ground + 2.2 );
			lift = Math.max( lift, capped - 0.14 * Math.max( 0, edge - 12 ) - 18 * Math.max( 0, edge / REACH ) ** 3 );

		}

	}

	const dry = ground = Math.max( ground, lift );
	for ( let i = first; i < last; i ++ ) {

		const { edge, level, width } = measure( survey, rivers.links[ i ], x, y, hit );
		if ( edge >= REACH ) continue;
		const waterLevel = Math.min( level, dry );
		let bed;
		if ( edge < 0 ) {

			// A rounded channel, deepest along the middle.
			const across = 1 + 2 * edge / width;
			// Inland the bed sits just under the surface, where a walker can
			// wade. At the mouth it drops below the tide and the sea comes in.
			const depth = depthOf( width ) * ( 1 - across * across ) * ( 0.24 + 0.76 * ( 1 - smooth( waterLevel, 0.4, 1.8 ) ) );
			// Attenuate sub-vertex trench depth on coarse outer LOD rings so
			// narrow channels never create sawtooth vertex popping while flying.
			const resolve = limit > 0 ? 1 - smooth( limit, width * 1.4, width * 4.5 ) : 1;
			bed = waterLevel - depth * ( 0.35 + 0.65 * resolve );

		} else bed = waterLevel + 0.16 * edge / ( 1 + 0.06 * edge );
		const bankSpan = Math.max( 24 + 0.8 * width, limit * 0.85 );
		ground = Math.min( ground, bed + ( dry - bed ) * smooth( edge, 1.5, bankSpan ) );
		if ( water && edge < water.edge ) {

			water.edge = edge;
			water.level = waterLevel;
			water.width = width;

		}

	}

	return ground;

}
