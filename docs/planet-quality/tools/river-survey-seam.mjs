// Two neighbouring river surveys over the same land, 20 km apart, built as
// AsteriaRivers builds them. They should agree where they overlap, and the
// ground the ship sees, blended between owners, should have no step at the
// border between them. Surveys loaded in any order must give the same ground,
// as two flights arriving from different places would load them (after the
// check in the claude/planet-surveys branch). Runs on the CPU:
//   node docs/planet-quality/tools/river-survey-seam.mjs
// Add "sphere" to test only the real planet, where cells must line up too.
import { carve } from '../../../examples/jsm/asteria/AsteriaDrainage.js';
import { STEP, STRIDE, createSurveys } from '../../../examples/jsm/asteria/AsteriaSurveys.js';
import { wearOf } from '../../../examples/jsm/asteria/AsteriaWear.js';

// Add "desert" to wear the lands as a dry world does.
const wear = process.argv.includes( 'desert' ) ? wearOf( { surface: 'desert', air: { pressure: 0.01 } } ) : undefined;

const radius = 6371000, seed = 4242;
const lands = [
	[ 'plain at 120 m', ( x, z ) => 120 + 25 * Math.sin( x / 31000 ) + 20 * Math.cos( z / 27000 ) ],
	[ 'upland at 500 m', ( x, z ) => 500 + 160 * Math.sin( x / 31000 ) + 120 * Math.cos( z / 27000 ) ],
	[ 'coast', ( x, z ) => ( x + z ) / 60 + 160 * Math.sin( z / 19000 ) ]
];

// A flight frame whose origin lies at 37 N, 21 E of a planet-fixed frame.
const lat = 0.6458, lon = 0.3665;
const up = [ Math.cos( lat ) * Math.cos( lon ), Math.sin( lat ), Math.cos( lat ) * Math.sin( lon ) ];
const east = [ - Math.sin( lon ), 0, Math.cos( lon ) ];
const south = [ up[ 1 ] * east[ 2 ] - up[ 2 ] * east[ 1 ], up[ 2 ] * east[ 0 ] - up[ 0 ] * east[ 2 ], up[ 0 ] * east[ 1 ] - up[ 1 ] * east[ 0 ] ];
function toPlanet( x, z, out ) {

	const y = Math.sqrt( Math.max( 0, radius * radius - x * x - z * z ) );
	for ( let k = 0; k < 3; k ++ ) out[ k ] = east[ k ] * x + up[ k ] * y + south[ k ] * z;
	return out;

}

function toFlight( p, out ) {

	out[ 0 ] = p[ 0 ] * east[ 0 ] + p[ 1 ] * east[ 1 ] + p[ 2 ] * east[ 2 ];
	out[ 1 ] = p[ 0 ] * south[ 0 ] + p[ 1 ] * south[ 1 ] + p[ 2 ] * south[ 2 ];
	return out;

}

const percentile = ( list, q ) => list[ Math.min( list.length - 1, Math.floor( q * list.length ) ) ];
let random = 1;
const next = () => ( random = random * 16807 % 2147483647 ) / 2147483647;

for ( const natural of process.argv.includes( 'sphere' ) ? [ true ] : [ false, true ] ) {

	for ( const [ name, shape ] of lands ) {

		// On the sphere the same land is laid over planet-fixed metres, turned
		// so that no survey lines up with it.
		const origin = toPlanet( 0, 0, [ 0, 0, 0 ] ), q = [ 0, 0, 0 ];
		const land = natural ? ( x, z ) => {

			toPlanet( x, z, q );
			const a = q[ 0 ] - origin[ 0 ], b = q[ 1 ] - origin[ 1 ], c = q[ 2 ] - origin[ 2 ];
			return shape( a * 0.8 - b * 0.36 + c * 0.48, a * 0.6 + b * 0.48 - c * 0.64 );

		} : shape;
		const surveys = createSurveys( { radius, natural, seed, base: land, margin: () => Infinity, toPlanet, toFlight, wear, worker: false } );
		const start = performance.now();
		const near = () => [ ...surveys.entries.values() ].filter( e => e.rank < 4 );
		for ( let i = 0; i < 20000 && ( near().length < 4 || near().some( e => ! e.applied ) ); i ++ ) surveys.advance( 0, 0, 500, 1, false );
		const seconds = ( performance.now() - start ) / 1000;

		// The owner of the origin, and its neighbour along the first axis.
		const list = [ ...surveys.entries.values() ];
		const A = list.find( e => e.rank === 0 ), B = list.find( e => e.face === A.face && e.i !== A.i && e.j === A.j );
		const along = Math.sign( B.i - A.i ), p = [ 0, 0, 0 ], flight = [ 0, 0 ], place = {};
		// A place given in cells of A, as the flight sees it and in cells of B.
		function at( a, b ) {

			surveys.lattice.point( A.face, A.i * STEP + a - 256, A.j * STEP + b - 256, p );
			if ( natural ) toFlight( p, flight );
			else {

				flight[ 0 ] = p[ 0 ];
				flight[ 1 ] = p[ 2 ];

			}

			surveys.lattice.onFace( A.face, p, place );
			return { x: flight[ 0 ], z: flight[ 1 ], h: land( flight[ 0 ], flight[ 1 ] ), bx: place.u - B.i * STEP + 256, by: place.v - B.j * STEP + 256 };

		}

		// 7 to 13 km from A's centre towards B's, and 8 km either side.
		function differences( from, to ) {

			const list = [];
			for ( let k = 0; k < 40000; k ++ ) {

				const a = 256 + along * ( from + next() * ( to - from ) ) / 80, b = 256 + ( next() - 0.5 ) * 200;
				const { h, bx, by } = at( a, b );
				list.push( Math.abs( carve( A.survey, a, b, h ) - carve( B.survey, bx, by, h ) ) );

			}

			return list.sort( ( a, b ) => a - b );

		}

		const band = differences( 7000, 13000 ), border = differences( STRIDE / 2 - 1000, STRIDE / 2 + 1000 );
		// The ground the ship sees, blended between owners, crossing their
		// border in steps of a metre, against the same walk 3 km to one side.
		const roughness = ( from, to ) => {

			let largest = 0;
			for ( let line = 0; line < 60; line ++ ) {

				const b = 256 + ( line / 59 - 0.5 ) * 200;
				let last = null;
				for ( let d = from; d <= to; d ++ ) {

					const { x, z, h } = at( 256 + along * d / 80, b );
					const worn = surveys.shape( x, z, h );
					if ( last !== null ) largest = Math.max( largest, Math.abs( worn - last ) );
					last = worn;

				}

			}

			return largest;

		};

		const crossing = roughness( STRIDE / 2 - 1500, STRIDE / 2 + 1500 ), inside = roughness( STRIDE / 2 - 5500, STRIDE / 2 - 2500 );

		// The same surveys loaded in another order: a second flight arrives from
		// 30 km away, then flies to the origin. The ground must not differ.
		const other = createSurveys( { radius, natural, seed, base: land, margin: () => Infinity, toPlanet, toFlight, wear, worker: false } );
		const away = () => [ ...other.entries.values() ].filter( e => e.rank < 4 );
		for ( const [ x, z ] of [ [ 30000, 9000 ], [ 0, 0 ] ] ) {

			for ( let i = 0; i < 20000; i ++ ) {

				other.advance( x, z, 500, 1, false );
				if ( away().length === 4 && away().every( e => e.applied ) ) break;

			}

		}

		const order = [];
		for ( let k = 0; k < 4000; k ++ ) {

			const { x, z, h } = at( 256 + along * next() * STEP, 256 + ( next() - 0.5 ) * STEP * 0.9 );
			order.push( Math.abs( surveys.shape( x, z, h ) - other.shape( x, z, h ) ) );

		}

		order.sort( ( a, b ) => a - b );
		other.dispose();
		const line = ( label, list ) => label + ' median ' + percentile( list, 0.5 ).toFixed( 2 ) + ' m, 95th ' + percentile( list, 0.95 ).toFixed( 1 ) + ' m, worst ' + list.at( - 1 ).toFixed( 1 ) + ' m';
		console.log( ( natural ? 'sphere ' : 'flat   ' ) + name.padEnd( 16 ) + '| 4 surveys ' + seconds.toFixed( 1 ) + ' s | ' +
			line( 'neighbours differ 7 to 13 km out:', band ) + ' | ' + line( 'within 1 km of the border:', border ) +
			' | steepest metre of blended ground across the border ' + crossing.toFixed( 2 ) + ' m, away from it ' + inside.toFixed( 2 ) + ' m' +
			' | loaded in another order, worst ' + order.at( - 1 ).toFixed( 3 ) + ' m' );
		surveys.dispose();

	}

}
