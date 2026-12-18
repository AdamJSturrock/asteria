// CPU checks that river surveys belong to the planet. Run with
// node test/e2e/asteria-surveys.js.
import assert from 'node:assert/strict';
import { carve, finish, flatRelief, sampleGrad, sampleGrid } from '../../examples/jsm/asteria/AsteriaDrainage.js';
import { STEP, STRIDE, createLattice, createSurveys, runSurvey } from '../../examples/jsm/asteria/AsteriaSurveys.js';

const radius = 6371000, seed = 4242;
const lattice = createLattice( { radius, natural: true } );

// A cell of a face and the place it names agree both ways, past the edge of
// the face too.
for ( const [ face, u, v ] of [ [ 1, 1234.5, - 877.25 ], [ 4, - 61000, 3 ], [ 2, 70000, 70000 ] ] ) {

	const p = lattice.point( face, u, v, [ 0, 0, 0 ] ), back = lattice.onFace( face, p, {} );
	assert( Math.abs( back.u - u ) < 1e-6 && Math.abs( back.v - v ) < 1e-6, 'A cell does not name its own place' );
	assert( Math.abs( Math.hypot( ...p ) - radius ) < 1e-3, 'A cell is off the sphere' );

}

// Near an edge or a corner of the cube, faces share a place, and their
// weights still add up to one.
for ( const p of [ [ 1, 1, 0.3 ], [ 1, 1 + 0.5 / radius * 1000, 0.2 ], [ 1, 1, 1 ], [ - 1, 0.2, 0.1 ] ] ) {

	const scale = radius / Math.hypot( ...p ), count = lattice.facesAt( p.map( v => v * scale ) );
	let total = 0;
	for ( let f = 0; f < count; f ++ ) total += lattice.faces[ f ].weight;
	assert( Math.abs( total - 1 ) < 1e-9, 'Face weights add up to ' + total );

}

// Two flights over the same planet, one turned against the other, the
// second arriving from 30 km away. The land is a plain with broad basins.
function frame( turn ) {

	const lat = 0.6458, lon = 0.3665 + turn;
	const up = [ Math.cos( lat ) * Math.cos( lon ), Math.sin( lat ), Math.cos( lat ) * Math.sin( lon ) ];
	const east = [ - Math.sin( lon ), 0, Math.cos( lon ) ];
	const south = [ up[ 1 ] * east[ 2 ] - up[ 2 ] * east[ 1 ], up[ 2 ] * east[ 0 ] - up[ 0 ] * east[ 2 ], up[ 0 ] * east[ 1 ] - up[ 1 ] * east[ 0 ] ];
	return {
		toPlanet( x, z, out ) {

			const y = Math.sqrt( radius * radius - x * x - z * z );
			for ( let k = 0; k < 3; k ++ ) out[ k ] = east[ k ] * x + up[ k ] * y + south[ k ] * z;
			return out;

		},
		toFlight( p, out ) {

			out[ 0 ] = p[ 0 ] * east[ 0 ] + p[ 1 ] * east[ 1 ] + p[ 2 ] * east[ 2 ];
			out[ 1 ] = p[ 0 ] * south[ 0 ] + p[ 1 ] * south[ 1 ] + p[ 2 ] * south[ 2 ];
			return out;

		}
	};

}

const ground = p => 120 + 25 * Math.sin( ( p[ 0 ] * 0.8 - p[ 1 ] * 0.36 + p[ 2 ] * 0.48 ) / 31000 ) + 20 * Math.cos( ( p[ 0 ] * 0.6 + p[ 1 ] * 0.48 - p[ 2 ] * 0.64 ) / 27000 );
function flight( turn ) {

	const { toPlanet, toFlight } = frame( turn ), q = [ 0, 0, 0 ];
	const surveys = createSurveys( { radius, natural: true, seed, base: ( x, z ) => ground( toPlanet( x, z, q ) ), margin: () => Infinity, toPlanet, toFlight, worker: false } );
	return { surveys, toPlanet, toFlight };

}

function settle( { surveys, toFlight }, place ) {

	const at = toFlight( place, [ 0, 0 ] );
	for ( let i = 0; i < 20000; i ++ ) {

		surveys.advance( at[ 0 ], at[ 1 ], 800, 1, false );
		// The owner and the three that share its square of the lattice.
		const newest = [ ...surveys.entries.values() ].reduce( ( a, e ) => Math.max( a, e.used ), 0 );
		const near = [ ...surveys.entries.values() ].filter( entry => entry.used === newest && entry.rank < 4 );
		if ( near.length === 4 && near.every( entry => entry.applied ) ) return;

	}

	assert.fail( 'The surveys never finished' );

}

const one = flight( 0 ), two = flight( 0.9 );
const origin = one.toPlanet( 0, 0, [ 0, 0, 0 ] );
settle( one, origin );
// The second flight arrives from elsewhere, so it surveys in another order.
settle( two, one.toPlanet( 30000, 9000, [ 0, 0, 0 ] ) );
settle( two, origin );

// Survey A owns the origin. B is its neighbour on the same face.
const entries = [ ...one.surveys.entries.values() ];
const A = entries.find( entry => entry.rank === 0 ), B = entries.find( entry => entry.face === A.face && entry.i !== A.i && entry.j === A.j );
const along = Math.sign( B.i - A.i ), p = [ 0, 0, 0 ], spot = [ 0, 0 ];
let random = 7;
const next = () => ( random = random * 16807 % 2147483647 ) / 2147483647;
function place( a, b ) {

	lattice.point( A.face, A.i * STEP + a - 256, A.j * STEP + b - 256, p );
	return p;

}

// Where A and B overlap, 7 to 13 km out, they tell the same story.
const differences = [];
for ( let k = 0; k < 4000; k ++ ) {

	const a = 256 + along * ( 7000 + next() * 6000 ) / 80, b = 256 + ( next() - 0.5 ) * 200;
	const h = ground( place( a, b ) );
	differences.push( Math.abs( carve( A.survey, a, b, h ) - carve( B.survey, a - along * STEP, b, h ) ) );

}

differences.sort( ( a, b ) => a - b );
const median = differences[ differences.length >> 1 ];
assert( median < 2, 'Neighbouring surveys disagree by ' + median.toFixed( 2 ) + ' m' );

// The ground is the same for both flights, whatever their heading and
// whichever survey each finished first.
let moved = 0;
for ( let k = 0; k < 300; k ++ ) {

	const a = 256 + along * next() * STEP, b = 256 + ( next() - 0.5 ) * STEP * 0.9;
	const target = place( a, b ), h = ground( target );
	one.toFlight( target, spot );
	const first = one.surveys.shape( spot[ 0 ], spot[ 1 ], h );
	two.toFlight( target, spot );
	const second = two.surveys.shape( spot[ 0 ], spot[ 1 ], h );
	assert( Math.abs( first - second ) < 0.02, 'The ground depends on the way the ship arrived: ' + Math.abs( first - second ).toFixed( 3 ) + ' m' );
	moved = Math.max( moved, Math.abs( first - h ) );

}

assert( moved > 5, 'The surveys changed nothing' );

// Crossing the border between owners is no steeper than the land beside it.
function steepest( from, to ) {

	let largest = 0;
	for ( let line = 0; line < 30; line ++ ) {

		const b = 256 + ( line / 29 - 0.5 ) * 200;
		let last = null;
		for ( let d = from; d <= to; d += 2 ) {

			const target = place( 256 + along * d / 80, b ), h = ground( target );
			one.toFlight( target, spot );
			const worn = one.surveys.shape( spot[ 0 ], spot[ 1 ], h );
			if ( last !== null ) largest = Math.max( largest, Math.abs( worn - last ) );
			last = worn;

		}

	}

	return largest;

}

const border = steepest( STRIDE / 2 - 1200, STRIDE / 2 + 1200 ), beside = steepest( STRIDE / 2 - 4600, STRIDE / 2 - 2200 );
assert( border < Math.max( 1, beside * 1.5 ), 'A step of ' + border.toFixed( 2 ) + ' m at the border, against ' + beside.toFixed( 2 ) + ' m beside it' );

// A layered survey can also take a river that leaves inland, ready for the
// planet's trunk rivers. Put an outlet on its widest inland reach.
{

	const job = { face: A.face, i: A.i, j: A.j, radius, natural: true, seed, heights: A.heights, wide: A.wide, far: A.far, guard: null };
	const { rivers } = A.survey;
	let widest = - 1;
	for ( let k = 0; k < rivers.count; k ++ ) {

		const x = Math.round( rivers.px[ k ] ), y = Math.round( rivers.py[ k ] );
		if ( rivers.next[ k ] >= 0 && Math.min( x, y, 511 - x, 511 - y ) > 60 && ( widest < 0 || rivers.width[ k ] > rivers.width[ widest ] ) ) widest = k;

	}

	const ox = Math.round( rivers.px[ widest ] ), oy = Math.round( rivers.py[ widest ] );
	job.outlets = new Uint8Array( 512 * 512 );
	job.outlets[ oy * 512 + ox ] = 1;
	job.heights = A.heights.slice();
	job.heights[ oy * 512 + ox ] -= 3;
	const drained = finish( runSurvey( job ) ).rivers;
	let mouth = false;
	for ( let k = 0; k < drained.count; k ++ ) if ( drained.next[ k ] < 0 && Math.hypot( drained.px[ k ] - ox, drained.py[ k ] - oy ) < 1 ) mouth = true;
	assert( mouth, 'No river leaves a layered survey through its outlet' );

}

// Planet-fixed relief for flats stays bounded, smooth and varied, and
// sampleGrad agrees with finite differences of sampleGrid.
{

	let least = Infinity, most = - Infinity, jump = 0;
	for ( let j = - 20; j < 20; j ++ ) for ( let i = - 20; i < 20; i ++ ) {

		const u = i * 5, v = j * 5, h = flatRelief( u, v, seed );
		assert( Number.isFinite( h ) && h >= 0 && h <= 1, 'flatRelief out of range: ' + h );
		assert.equal( h, flatRelief( u, v, seed ), 'flatRelief is not deterministic' );
		least = Math.min( least, h );
		most = Math.max( most, h );
		jump = Math.max( jump, Math.abs( flatRelief( u + 0.05, v, seed ) - h ) );

	}

	assert( least < 0.3 && most > 0.6, 'flatRelief has no troughs or swells: ' + least.toFixed( 2 ) + '..' + most.toFixed( 2 ) );
	assert( jump < 0.1, 'flatRelief is not smooth: ' + jump.toFixed( 3 ) );

	const size = 16, vals = Float32Array.from( { length: size * size }, ( _, k ) => {

		const x = k % size, y = ( k - x ) / size;
		return 50 + 3.2 * x - 1.7 * y + 0.4 * Math.sin( x * 0.6 ) * Math.cos( y * 0.5 );

	} );
	const out = [ 0, 0, 0 ], eps = 1e-4;
	for ( const [ x, y ] of [ [ 4.25, 6.7 ], [ 8.3, 5.1 ], [ 11.8, 10.2 ] ] ) {

		sampleGrad( vals, size, x, y, out );
		assert( Math.abs( out[ 0 ] - sampleGrid( vals, size, x, y ) ) < 1e-6, 'sampleGrad value disagrees' );
		const gx = ( sampleGrid( vals, size, x + eps, y ) - sampleGrid( vals, size, x - eps, y ) ) / ( 2 * eps );
		const gy = ( sampleGrid( vals, size, x, y + eps ) - sampleGrid( vals, size, x, y - eps ) ) / ( 2 * eps );
		assert( Math.abs( out[ 1 ] - gx ) < 1e-4 && Math.abs( out[ 2 ] - gy ) < 1e-4, 'sampleGrad derivative disagrees' );

	}

	// Channels across broad basins bend instead of running in straight ranks.
	const { rivers } = A.survey;
	let bends = 0;
	for ( let k = 0; k < rivers.count; k ++ ) {

		const a = rivers.trunk[ k ], b = rivers.next[ k ];
		if ( a < 0 || b < 0 ) continue;
		const cross = Math.abs( ( rivers.px[ k ] - rivers.px[ a ] ) * ( rivers.py[ b ] - rivers.py[ k ] ) -
			( rivers.py[ k ] - rivers.py[ a ] ) * ( rivers.px[ b ] - rivers.px[ k ] ) );
		if ( cross > 0.08 ) bends ++;

	}

	assert( bends > 10, 'Rivers ran straight instead of meandering: ' + bends );

}

one.surveys.dispose();
two.surveys.dispose();
console.log( 'Asteria surveys: neighbours agree to ' + median.toFixed( 2 ) + ' m, and the ground is the same from any heading and any arrival.' );
