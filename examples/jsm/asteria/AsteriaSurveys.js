// Where each river survey of a planet lies, which survey owns each place, and
// the worker that runs them. Pure arithmetic with no Three.js dependency, so
// it runs in a worker or a test.
//
// Every survey of one cube face shares that face's grid of cells, a fixed
// fraction of a degree apart, so neighbours sample the very same places. Their
// hills come from noise fixed to the planet, and their main valleys settle on
// a square twice as wide as the one they keep. Each place has one owner, and
// owners blend over a kilometre either side of their border, so the ground is
// the same whichever way the ship arrives.

import { WET, carve, finish, surveyDrainage } from './AsteriaDrainage.js';
import { drift, weather } from './AsteriaWear.js';

// One survey keeps 512 cells of 80 m. Centres are 256 cells apart, so the
// coarser grids below line up between neighbours too.
export const CELLS = 512, SPACING = 80, STEP = 256, STRIDE = STEP * SPACING;
// Wider squares for the main valleys, 512 cells of 160 m, and for the largest
// basins, 512 cells of 320 m.
export const WIDE = 512, FAR = 512;
const HALF = CELLS / 2, SHIFT = ( WIDE - HALF ) / 2, GAP = ( FAR - CELLS / 4 ) / 2;
// Owners blend over this many metres either side of their border.
const BORDER = 1000;
// A place whose owner is not ready yet takes the nearest finished survey.
const SPARE = 1e-4;

const smooth = ( v, a, b ) => {

	const t = v <= a ? 0 : v >= b ? 1 : ( v - a ) / ( b - a );
	return t * t * ( 3 - 2 * t );

};

// Gradient noise in three dimensions, in about -1..1, on a hashed lattice.
const GRADIENTS = Int8Array.of( 1, 1, 0, - 1, 1, 0, 1, - 1, 0, - 1, - 1, 0, 1, 0, 1, - 1, 0, 1, 1, 0, - 1, - 1, 0, - 1,
	0, 1, 1, 0, - 1, 1, 0, 1, - 1, 0, - 1, - 1, 1, 1, 0, - 1, 1, 0, 0, - 1, 1, 0, - 1, - 1 );

function lean( i, j, k, seed, x, y, z ) {

	let h = Math.imul( i, 374761393 ) ^ Math.imul( j, 668265263 ) ^ Math.imul( k, 1440662683 ) ^ seed;
	h = Math.imul( h ^ h >>> 13, 1274126177 );
	const g = ( ( h ^ h >>> 16 ) & 15 ) * 3;
	return GRADIENTS[ g ] * x + GRADIENTS[ g + 1 ] * y + GRADIENTS[ g + 2 ] * z;

}

export function noise3( x, y, z, seed ) {

	const i = Math.floor( x ), j = Math.floor( y ), k = Math.floor( z );
	const u = x - i, v = y - j, w = z - k;
	const a = u * u * u * ( u * ( u * 6 - 15 ) + 10 ), b = v * v * v * ( v * ( v * 6 - 15 ) + 10 ), c = w * w * w * ( w * ( w * 6 - 15 ) + 10 );
	const mix = ( p, q, t ) => p + ( q - p ) * t;
	const near = mix( mix( lean( i, j, k, seed, u, v, w ), lean( i + 1, j, k, seed, u - 1, v, w ), a ),
		mix( lean( i, j + 1, k, seed, u, v - 1, w ), lean( i + 1, j + 1, k, seed, u - 1, v - 1, w ), a ), b );
	const far = mix( mix( lean( i, j, k + 1, seed, u, v, w - 1 ), lean( i + 1, j, k + 1, seed, u - 1, v, w - 1 ), a ),
		mix( lean( i, j + 1, k + 1, seed, u, v - 1, w - 1 ), lean( i + 1, j + 1, k + 1, seed, u - 1, v - 1, w - 1 ), a ), b );
	return 1.2 * mix( near, far, c );

}

// The hills a survey starts with, at a place in metres from the planet's
// centre: four octaves from 3.7 km down to 400 m, and how hilly the country
// is, which changes every ten kilometres or so.
export function hillsAt( x, y, z, seed, out ) {

	let rough = 0;
	for ( let o = 0, scale = 3680, gain = 1; o < 4; o ++, scale /= 2.1, gain *= 0.52 ) rough += gain * noise3( x / scale, y / scale, z / scale, seed + o * 7919 );
	out[ 0 ] = rough;
	out[ 1 ] = 0.4 + 1.3 * smooth( noise3( x / 10400, y / 10400, z / 10400, seed ^ 0x2f6b ), - 0.35, 0.4 );
	return out;

}

/**
 * The grid of one planet. On a natural planet each cube face has its own grid
 * in equal steps of angle, and the lattice of survey centres sits on it. A
 * prepared landing site uses a flat grid in its own frame, which is face 6.
 */
export function createLattice( { radius, natural } ) {

	const angle = SPACING / radius;

	// Planet-fixed position, in metres, to face and cell. Cells are counted
	// from the middle of the face, and may run past its edge.
	function onFace( face, p, out ) {

		out.face = face;
		if ( face === 6 ) {

			out.u = p[ 0 ] / SPACING;
			out.v = p[ 2 ] / SPACING;
			return out;

		}

		const axis = face >> 1, sign = face & 1 ? 1 : - 1, size = sign * p[ axis ];
		out.u = Math.atan( p[ ( axis + 1 ) % 3 ] / size ) / angle;
		out.v = Math.atan( p[ ( axis + 2 ) % 3 ] / size ) / angle;
		return out;

	}

	// Cell to planet-fixed position on the sphere, in metres.
	function point( face, u, v, out ) {

		if ( face === 6 ) {

			out[ 0 ] = u * SPACING;
			out[ 1 ] = 0;
			out[ 2 ] = v * SPACING;
			return out;

		}

		const axis = face >> 1, sign = face & 1 ? 1 : - 1;
		const a = Math.tan( u * angle ), b = Math.tan( v * angle ), scale = radius / Math.sqrt( 1 + a * a + b * b );
		out[ axis ] = sign * scale;
		out[ ( axis + 1 ) % 3 ] = a * scale;
		out[ ( axis + 2 ) % 3 ] = b * scale;
		return out;

	}

	// Up to three faces share a place near a corner. Each takes a weight that
	// fades over the border band, and the weights add up to one.
	const faces = [ { face: 0, u: 0, v: 0, weight: 0 }, { face: 0, u: 0, v: 0, weight: 0 }, { face: 0, u: 0, v: 0, weight: 0 } ];
	function facesAt( p ) {

		if ( ! natural ) {

			const only = faces[ 0 ];
			only.face = 6;
			only.u = p[ 0 ] / SPACING;
			only.v = p[ 2 ] / SPACING;
			only.weight = 1;
			return 1;

		}

		let count = 0, total = 0;
		const width = BORDER / radius;
		// Most places lie well inside one face.
		const ax = Math.abs( p[ 0 ] ), ay = Math.abs( p[ 1 ] ), az = Math.abs( p[ 2 ] );
		const top = ax > ay && ax > az ? 0 : ay > az ? 1 : 2, size = [ ax, ay, az ][ top ], next = Math.max( top ? ax : 0, top !== 1 ? ay : 0, top !== 2 ? az : 0 );
		if ( size > next * ( 1 + 3 * width ) ) {

			onFace( top * 2 + ( p[ top ] > 0 ? 1 : 0 ), p, faces[ 0 ] ).weight = 1;
			return 1;

		}

		for ( let axis = 0; axis < 3; axis ++ ) {

			const size = Math.abs( p[ axis ] );
			let weight = 1;
			for ( let k = 1; k < 3 && weight > 0; k ++ ) {

				const margin = Math.atan2( size, Math.abs( p[ ( axis + k ) % 3 ] ) ) - Math.PI / 4;
				weight *= smooth( margin, - width, width );

			}

			if ( weight <= 0 ) continue;
			onFace( axis * 2 + ( p[ axis ] > 0 ? 1 : 0 ), p, faces[ count ] ).weight = weight;
			total += weight;
			count ++;

		}

		for ( let f = 0; f < count; f ++ ) faces[ f ].weight /= total;
		return count;

	}

	return { angle, onFace, point, facesAt, faces };

}

const key = ( face, i, j ) => face + '/' + i + '/' + j;

// Planet-fixed hills for both squares of one survey.
function hillsOf( lattice, { face, i, j, seed } ) {

	const p = [ 0, 0, 0 ], h = [ 0, 0 ];
	const fine = { rough: new Float32Array( CELLS * CELLS ), region: new Float32Array( CELLS * CELLS ) };
	const wide = { rough: new Float32Array( WIDE * WIDE ), region: new Float32Array( WIDE * WIDE ) };
	const far = { rough: new Float32Array( FAR * FAR ), region: new Float32Array( FAR * FAR ) };
	for ( let b = 0, k = 0; b < CELLS; b ++ ) {

		for ( let a = 0; a < CELLS; a ++, k ++ ) {

			lattice.point( face, i * STEP + a - HALF, j * STEP + b - HALF, p );
			hillsAt( p[ 0 ], p[ 1 ], p[ 2 ], seed, h );
			fine.rough[ k ] = h[ 0 ];
			fine.region[ k ] = h[ 1 ];

		}

	}

	for ( let r = 0, k = 0; r < WIDE; r ++ ) {

		for ( let c = 0; c < WIDE; c ++, k ++ ) {

			lattice.point( face, i * STEP + wideCell( c ), j * STEP + wideCell( r ), p );
			hillsAt( p[ 0 ], p[ 1 ], p[ 2 ], seed, h );
			wide.rough[ k ] = h[ 0 ];
			wide.region[ k ] = h[ 1 ];

		}

	}

	for ( let r = 0, k = 0; r < FAR; r ++ ) {

		for ( let c = 0; c < FAR; c ++, k ++ ) {

			lattice.point( face, i * STEP + farCell( c ), j * STEP + farCell( r ), p );
			hillsAt( p[ 0 ], p[ 1 ], p[ 2 ], seed, h );
			far.rough[ k ] = h[ 0 ];
			far.region[ k ] = h[ 1 ];

		}

	}

	return { fine, wide, far };

}

// Offset of a cell of the wider square from the survey's centre, in cells of
// the finer grid. Each covers two finer cells and sits between them.
const wideCell = c => 2 * ( c - SHIFT ) + 0.5 - HALF;
const farCell = c => 4 * ( c - GAP ) + 1.5 - HALF;

// The prevailing wind over a survey, along its own cells: from the east in
// the tropics, from the west in middle latitudes and from the east again near
// the poles, as on the Earth. The planet's own axis is Y.
function windOf( lattice, { face, i, j, natural } ) {

	if ( ! natural ) return [ 1, 0 ];
	const p = lattice.point( face, i * STEP, j * STEP, [ 0, 0, 0 ] ), a = lattice.point( face, i * STEP + 1, j * STEP, [ 0, 0, 0 ] ), b = lattice.point( face, i * STEP, j * STEP + 1, [ 0, 0, 0 ] );
	const size = Math.hypot( ...p ), lat = Math.asin( p[ 1 ] / size );
	// East, then north, flat on the ground.
	const east = [ - p[ 2 ], 0, p[ 0 ] ], e = Math.hypot( ...east ) || 1;
	const north = [ - p[ 0 ] * p[ 1 ], p[ 0 ] * p[ 0 ] + p[ 2 ] * p[ 2 ], - p[ 2 ] * p[ 1 ] ], m = Math.hypot( ...north ) || 1;
	const zonal = - Math.cos( 6 * lat ), meridional = - 0.3 * Math.sign( lat ) * ( 1 - smooth( Math.abs( lat ), 0.4, 0.6 ) );
	const flow = [ 0, 1, 2 ].map( k => zonal * east[ k ] / e + meridional * north[ k ] / m );
	const du = [ 0, 1, 2 ].map( k => a[ k ] - p[ k ] ), dv = [ 0, 1, 2 ].map( k => b[ k ] - p[ k ] );
	const wu = ( flow[ 0 ] * du[ 0 ] + flow[ 1 ] * du[ 1 ] + flow[ 2 ] * du[ 2 ] ) / Math.hypot( ...du );
	const wv = ( flow[ 0 ] * dv[ 0 ] + flow[ 1 ] * dv[ 1 ] + flow[ 2 ] * dv[ 2 ] ) / Math.hypot( ...dv );
	const size2 = Math.hypot( wu, wv ) || 1;
	return [ wu / size2, wv / size2 ];

}

/**
 * Run one survey. job: { face, i, j, radius, natural, seed, heights, wide,
 * far, guard, wear, outlets }, with heights for all three squares from the
 * caller, who alone knows the planet's shape. outlets, optional, marks cells
 * of the finest square where a river leaves inland, such as a trunk river the
 * planet carries on; the heights there are the river's bed.
 */
export function* runSurvey( job ) {

	const lattice = createLattice( job );
	const hills = hillsOf( lattice, job );
	yield;
	const survey = yield* surveyDrainage( {
		heights: job.heights, n: CELLS, spacing: SPACING, guard: job.guard ?? null, seed: job.seed,
		hills: hills.fine, wide: { m: WIDE, heights: job.wide, ...hills.wide }, far: { m: FAR, heights: job.far, ...hills.far },
		origin: [ job.i * STEP - HALF, job.j * STEP - HALF ], wear: job.wear ?? WET, outlets: job.outlets ?? null
	} );
	survey.wind = windOf( lattice, job );
	return survey;

}

// Every buffer a finished survey can hand over without copying, each once.
export function transfers( survey ) {

	const list = [ survey.heights, survey.surface, survey.blend, survey.rock, ...survey.keep ? [ survey.keep ] : [] ];
	for ( const value of Object.values( survey.rivers ) ) if ( ArrayBuffer.isView( value ) ) list.push( value );
	return [ ...new Set( list.map( array => array.buffer ) ) ];

}

/**
 * The surveys around the ship. base( x, z ) is the height of the untouched
 * planet at a place in the flight's frame, margin( x, z ) metres outside a
 * prepared landing site. toPlanet( x, z, out ) and toFlight( p, out ) turn a
 * place in the flight's frame into metres from the planet's centre in the
 * planet's own frame, and back. frost says whether anything can lie as snow
 * or frost on the planet, and so whether to work out where it drifts.
 */
export function createSurveys( { radius, natural, seed, base, margin, toPlanet, toFlight, wear = WET, frost = true, worker = typeof Worker !== 'undefined' } ) {

	const lattice = createLattice( { radius, natural } );
	const entries = new Map();
	// Waiting for heights, then for the worker. One of each is in hand.
	const queue = [], waiting = [];
	let pool = null, busy = null, gathering = null, inline = null, version = 0;

	if ( worker ) {

		pool = new Worker( new URL( './AsteriaSurveys.js', import.meta.url ), { type: 'module' } );
		pool.onmessage = ( { data } ) => {

			const entry = busy;
			busy = null;
			if ( entry?.key !== data.key || entries.get( entry.key ) !== entry ) return;
			entry.survey = data.survey;
			entry.state = 'ready';

		};

		pool.onerror = event => {

			// Carry on in slices of each frame rather than not at all, but say why.
			console.warn( 'Asteria surveys: worker failed', event.message );
			pool = null;
			if ( busy ) waiting.unshift( busy );
			busy = null;

		};

	}

	const p = [ 0, 0, 0 ], spot = [ 0, 0 ];
	function sample( face, u, v ) {

		lattice.point( face, u, v, p );
		if ( natural ) toFlight( p, spot );
		else {

			spot[ 0 ] = p[ 0 ];
			spot[ 1 ] = p[ 2 ];

		}

		// Round to a millimetre. The last bits of a height depend on the
		// direction of approach and must not decide where water turns.
		return Math.round( base( spot[ 0 ], spot[ 1 ] ) * 1000 ) / 1000;

	}

	// Heights for both squares of one survey, a row at a time. Neighbours
	// share cells, so copy any they have already measured.
	function* gather( entry ) {

		const { face, i, j } = entry;
		const heights = new Float32Array( CELLS * CELLS ), wide = new Float32Array( WIDE * WIDE ), far = new Float32Array( FAR * FAR );
		const guard = natural ? null : new Float32Array( CELLS * CELLS );
		const known = new Uint8Array( CELLS );
		const sources = [ ...entries.values() ].filter( other => other !== entry && other.face === face && other.far && Math.abs( other.i - i ) <= 2 && Math.abs( other.j - j ) <= 2 );
		function copy( target, size, scale, row, from ) {

			known.fill( 0 );
			for ( const other of sources ) {

				const values = from( other );
				const r = row + ( j - other.j ) * STEP / scale, shift = ( i - other.i ) * STEP / scale;
				if ( r < 0 || r >= size ) continue;
				const start = Math.max( 0, - shift ), end = Math.min( size, size - shift );
				if ( end <= start ) continue;
				target.set( values.subarray( r * size + start + shift, r * size + end + shift ), row * size + start );
				known.fill( 1, start, end );

			}

		}

		for ( let b = 0; b < CELLS; b ++ ) {

			copy( heights, CELLS, 1, b, other => other.heights );
			for ( let a = 0; a < CELLS; a ++ ) {

				const k = b * CELLS + a, u = i * STEP + a - HALF, v = j * STEP + b - HALF;
				if ( ! known[ a ] ) heights[ k ] = sample( face, u, v );
				// The outpost and its ramp reach 45 m beyond the pad.
				if ( guard ) guard[ k ] = 1 - smooth( margin( u * SPACING, v * SPACING ), 95, 330 );

			}

			yield;

		}

		for ( let r = 0; r < WIDE; r ++ ) {

			copy( wide, WIDE, 2, r, other => other.wide );
			for ( let c = 0; c < WIDE; c ++ ) if ( ! known[ c ] ) wide[ r * WIDE + c ] = sample( face, i * STEP + wideCell( c ), j * STEP + wideCell( r ) );
			yield;

		}

		for ( let r = 0; r < FAR; r ++ ) {

			copy( far, FAR, 4, r, other => other.far );
			for ( let c = 0; c < FAR; c ++ ) if ( ! known[ c ] ) far[ r * FAR + c ] = sample( face, i * STEP + farCell( c ), j * STEP + farCell( r ) );
			yield;

		}

		entry.heights = heights;
		entry.wide = wide;
		entry.far = far;
		entry.guard = guard;

	}

	function jobOf( entry ) {

		return { key: entry.key, face: entry.face, i: entry.i, j: entry.j, radius, natural, seed, heights: entry.heights, wide: entry.wide, far: entry.far, guard: entry.guard, wear };

	}

	const place = p => lattice.facesAt( p );
	function locate( x, z ) {

		if ( natural ) toPlanet( x, z, p );
		else {

			p[ 0 ] = x;
			p[ 1 ] = 0;
			p[ 2 ] = z;

		}

		return place( p );

	}

	// Survey centres around a place, nearest first: its owner and the three
	// that share its square of the lattice, on every face that meets there,
	// then the rest of the owner's neighbours, so worn ground reaches 20 to
	// 40 km in every direction.
	const around = [];
	function wanted( x, z, all = true ) {

		around.length = 0;
		const count = locate( x, z );
		for ( let f = 0; f < count; f ++ ) {

			const { face, u, v } = lattice.faces[ f ];
			const s = u / STEP, t = v / STEP, i = Math.floor( s ), j = Math.floor( t );
			for ( let n = 0; n < 4; n ++ ) {

				const a = i + ( n & 1 ), b = j + ( n >> 1 );
				around.push( { face, i: a, j: b, d: Math.hypot( a - s, b - t ) } );

			}

			if ( ! all || count > 1 ) continue;
			const oi = Math.round( s ), oj = Math.round( t );
			for ( let n = 0; n < 9; n ++ ) {

				const a = oi + n % 3 - 1, b = oj + Math.floor( n / 3 ) - 1;
				if ( around.some( near => near.i === a && near.j === b ) ) continue;
				around.push( { face, i: a, j: b, d: 2 + Math.hypot( a - s, b - t ) } );

			}

		}

		return around.sort( ( a, b ) => a.d - b.d );

	}

	function ready() {

		for ( const entry of entries.values() ) if ( entry.state === 'ready' ) return true;
		return false;

	}

	function applied() {

		for ( const entry of entries.values() ) if ( entry.applied ) return true;
		return false;

	}

	// Run survey work for a few milliseconds of each frame. Returns true when
	// the ground has changed. Parked or walking, the ground stays as it is.
	function advance( x, z, height, dt, parked ) {

		// Start prepared-site surveys immediately from orbit and natural surveys
		// from 600 km so the background Web Worker finishes valleys and rivers
		// before the pilot reaches the lower atmosphere.
		if ( natural && height > 600000 ) return false;
		version ++;
		wanted( x, z ).forEach( ( { face, i, j }, rank ) => {

			const name = key( face, i, j );
			let entry = entries.get( name );
			if ( ! entry ) {

				entry = { key: name, face, i, j, state: 'queued', survey: null, heights: null, wide: null, far: null, guard: null, applied: false, used: 0, rank: 0 };
				entries.set( name, entry );
				queue.push( entry );

			}

			entry.used = version;
			entry.rank = rank;

		} );

		// Forget queued surveys the ship has left behind, and start with the
		// nearest of the rest.
		for ( let q = queue.length - 1; q >= 0; q -- ) {

			if ( queue[ q ].used === version ) continue;
			entries.delete( queue[ q ].key );
			queue.splice( q, 1 );

		}

		queue.sort( ( a, b ) => a.rank - b.rank );

		// Never freeze active flight with a synchronous main-thread drainage run.
		// Only finish synchronously when parked/landed (or when no worker exists).
		const now = ! natural && ! applied() && ( parked || ! pool && height < 5000 );
		const maxMs = pool ? 3.5 : 14;
		const deadline = performance.now() + Math.min( maxMs, Math.max( 1.5, dt * 70 ) );
		for ( ;; ) {

			if ( pool && ! now && ! busy && waiting.length ) {

				busy = waiting.shift();
				pool.postMessage( jobOf( busy ) );

			}

			if ( inline ) {

				const step = inline.work.next();
				if ( step.done ) {

					inline.entry.survey = step.value;
					inline.entry.state = 'ready';
					inline = null;

				}

			} else if ( gathering ) {

				if ( gathering.work.next().done ) {

					const { entry } = gathering;
					gathering = null;
					entry.state = 'running';
					if ( pool && ! now ) waiting.push( entry );
					else inline = { entry, work: runSurvey( jobOf( entry ) ) };

				}

			} else if ( queue.length && waiting.length === 0 ) {

				const entry = queue.shift();
				entry.state = 'gathering';
				gathering = { entry, work: gather( entry ) };

			} else if ( now && ( waiting.length || busy && ! busy.survey ) ) {

				// Prepared landing site reached before the background worker replied:
				// finish the nearest survey inline so rivers are ready before touchdown.
				const entry = waiting.shift() || busy;
				if ( entry === busy ) busy = null;
				inline = { entry, work: runSurvey( jobOf( entry ) ) };

			} else break;

			if ( now ? ready() : performance.now() >= deadline ) break;

		}

		// Forget the farthest finished surveys once there are too many.
		let changed = false;
		const kept = [ ...entries.values() ].filter( entry => entry.state === 'ready' ).sort( ( a, b ) => b.used - a.used || a.rank - b.rank );
		for ( const entry of kept.slice( 9 ) ) {

			if ( parked && entry.applied ) continue;
			entries.delete( entry.key );
			changed ||= entry.applied;

		}

		const hold = parked && ( natural || applied() );
		for ( const entry of entries.values() ) {

			if ( entry.state !== 'ready' || entry.applied || hold ) continue;
			entry.applied = true;
			changed = true;

		}

		if ( changed ) changes ++;
		return changed;

	}

	// The four surveys at the corners of one square of the lattice, kept for
	// the next place, which is nearly always in the same square.
	const square = { face: - 1, i: 0, j: 0, version: - 1, corners: [ null, null, null, null ] };
	let changes = 0;
	function cornersOf( face, i, j ) {

		if ( square.face !== face || square.i !== i || square.j !== j || square.version !== changes ) {

			for ( let n = 0; n < 4; n ++ ) {

				const entry = entries.get( key( face, i + ( n & 1 ), j + ( n >> 1 ) ) );
				square.corners[ n ] = entry?.applied ? entry : null;

			}

			Object.assign( square, { face, i, j, version: changes } );

		}

		return square.corners;

	}

	// The worn height of a place, blended between its owners. X and Z are in
	// the flight's frame. water receives the nearest river of the main owner,
	// and in drift how much snow the place gathers (AsteriaWear.js).
	// limit is the shortest wavelength the caller can show.
	const band = BORDER / STRIDE, dry = wear !== WET;
	function shape( x, z, h, water = null, limit = 0 ) {

		if ( water ) {

			water.edge = water.valley = Infinity;
			water.drift = 0;

		}

		const count = locate( x, z );
		let sum = 0, total = 0, best = 0;
		for ( let f = 0; f < count; f ++ ) {

			const { face, u, v, weight } = lattice.faces[ f ];
			const s = u / STEP, t = v / STEP, i = Math.floor( s ), j = Math.floor( t );
			const across = smooth( s - i, 0.5 - band, 0.5 + band ), down = smooth( t - j, 0.5 - band, 0.5 + band );
			const corners = cornersOf( face, i, j );
			// Surveys that do not own the place only stand in for an owner that
			// is not ready yet. With every owner ready, they are not read at all.
			let missing = false;
			for ( let n = 0; n < 4 && ! missing; n ++ ) missing = ! corners[ n ] && ( n & 1 ? across : 1 - across ) * ( n >> 1 ? down : 1 - down ) > 0;
			for ( let n = 0; n < 4; n ++ ) {

				const a = i + ( n & 1 ), b = j + ( n >> 1 );
				const entry = corners[ n ];
				if ( ! entry ) continue;
				const cx = u - a * STEP + HALF, cy = v - b * STEP + HALF;
				const share = ( n & 1 ? across : 1 - across ) * ( n >> 1 ? down : 1 - down );
				const cover = missing ? 1 - smooth( Math.max( Math.abs( cx - HALF ), Math.abs( cy - HALF ) ), 120, 254 ) : 0;
				const w = weight * ( share + SPARE * cover );
				if ( w <= 0 ) continue;
				const main = water && w > best;
				const worn = carve( entry.survey, cx, cy, h, main ? water : null, limit );
				sum += w * ( dry ? weather( entry.survey, cx, cy, worn, limit ) : worn );
				total += w;
				if ( ! main ) continue;
				best = w;
				if ( frost ) water.drift = drift( entry.survey, cx, cy, water.valley );

			}

		}

		return total > 0 ? sum / total : h;

	}

	// The survey that paints running water: the one that owns the ship's
	// place, or the nearest finished one.
	function focus( x, z ) {

		for ( const near of wanted( x, z, false ) ) {

			const entry = entries.get( key( near.face, near.i, near.j ) );
			if ( entry?.applied ) return entry;

		}

		return null;

	}

	function dispose() {

		pool?.terminate();
		pool = null;
		entries.clear();
		queue.length = waiting.length = 0;

	}

	return { lattice, advance, shape, focus, dispose, entries };

}

// Inside a worker, run each survey it is sent and hand the result straight back.
if ( typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope ) {

	self.onmessage = ( { data } ) => {

		const survey = finish( runSurvey( data ) );
		self.postMessage( { key: data.key, survey }, transfers( survey ) );

	};

}
