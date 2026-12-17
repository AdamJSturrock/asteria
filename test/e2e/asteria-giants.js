// CPU checks for gas giants and rings. Run with node test/e2e/asteria-giants.js.
import assert from 'node:assert/strict';
import {
	LANES, RING_INNER, RING_OUTER, RING_SAMPLES, bakeWind, dressGiant, giantProfile, laneAt, lookOf, pigment, ringProfile, streamAt, trace
} from '../../examples/jsm/asteria/AsteriaGasGiant.js';

const giant = ( seed, options = {} ) => ( {
	name: 'Test ' + seed, kind: 'Gas giant', surface: 'gas', radius: 11, temperature: 120, color: '#dfa271', seed, rings: true, ringOpacity: 0.8, air: { mix: [ { name: 'CH₄', share: 0.004 } ] }, ...options
} );
const ice = ( seed, share, options ) => giant( seed, { kind: 'Ice giant', surface: 'neptune', radius: 4, temperature: 60, color: '#86c9dd', air: { mix: [ { name: 'CH₄', share } ] }, ...options } );

// The same planet is always the same. Another seed is another planet.
const first = giantProfile( giant( 7 ) );
assert.deepEqual( giantProfile( giant( 7 ) ), first );
assert.notDeepEqual( giantProfile( giant( 8 ) ).colour, first.colour );
assert.deepEqual( ringProfile( giant( 7 ) ), ringProfile( giant( 7 ) ) );
assert.notDeepEqual( ringProfile( giant( 7 ) ), ringProfile( giant( 8 ) ) );

// Heat and methane choose the kind of cloud.
assert.equal( lookOf( giant( 1, { temperature: 1500 } ) ), 'inferno' );
assert.equal( lookOf( giant( 1, { temperature: 950 } ) ), 'alkali' );
assert.equal( lookOf( giant( 1, { temperature: 500 } ) ), 'azure' );
assert.equal( lookOf( ice( 1, 0.042 ) ), 'blue' );
assert.equal( lookOf( ice( 1, 0.012 ) ), 'pale' );
assert( [ 'veiled', 'teal' ].includes( lookOf( ice( 1, 0.02, { radius: 2.2, temperature: 290 } ) ) ) );
for ( const [ name, look ] of [ [ 'Jupiter', 'jovian' ], [ 'Saturn', 'amber' ], [ 'Uranus', 'pale' ], [ 'Neptune', 'blue' ] ] ) assert.equal( lookOf( giant( 1, { name } ) ), look );

// A dressed planet keeps its identity and only changes its colour.
for ( let seed = 1; seed < 40; seed ++ ) {

	const plain = giant( seed * 7919, { temperature: 60 + 45 * seed } ), dressed = dressGiant( plain );
	assert.match( dressed.color, /^#[0-9a-f]{6}$/ );
	for ( const key of [ 'surface', 'radius', 'seed', 'name', 'temperature' ] ) assert.equal( dressed[ key ], plain[ key ] );
	assert.equal( lookOf( dressed ), lookOf( plain ) );
	assert.equal( dressGiant( dressed ).look, dressed.look );
	assert( Object.values( dressed.sky ).every( c => Number.isInteger( c ) && c >= 0 && c <= 0xffffff ) );

}

for ( const planet of [ giant( 7 ), giant( 991, { temperature: 220 } ), ice( 12, 0.02 ), giant( 5, { name: 'Jupiter' } ), giant( 5, { name: 'Saturn' } ) ] ) {

	const profile = giantProfile( planet );
	for ( const table of [ profile.flow, profile.colour, profile.other ] ) {

		assert.equal( table.length, LANES * 4 );
		assert( table.every( Number.isFinite ) );

	}

	// Lanes are numbered south to north. Each turns as one, so clouds never shear.
	let last = 0;
	for ( let i = 0; i < LANES; i ++ ) {

		const lane = profile.flow[ i * 4 + 2 ];
		assert( lane >= last - 1e-5 && lane <= profile.speeds.length - 1 + 1e-5 );
		last = lane;

	}

	assert.equal( Math.round( last ), profile.speeds.length - 1 );
	assert( profile.speeds.length <= 16, 'More lanes than the shader holds' );
	assert( profile.speeds.every( speed => Math.abs( speed ) < 8 ) );
	// No storm is cut in two by lanes that drift apart.
	for ( const s of profile.storms ) {

		const at = [ - 1, 0, 1 ].map( side => laneAt( profile.flow, s.lat + side * s.b )[ 2 ] );
		assert( at[ 2 ] - at[ 0 ] < 0.02, 'A storm lies across two lanes' );

	}

	// Air neither piles up nor vanishes: the wind has no divergence.
	const e = 1e-3, field = bakeWind( profile, 64 );
	assert( field.wind.every( Number.isFinite ) );
	const p = [ 0.8, 0.36, 0.48 ];
	assert.equal( streamAt( profile, ...p ), streamAt( profile, ...p ) );
	const q = trace( field, p, 12 );
	assert( Math.abs( Math.hypot( ...q ) - 1 ) < 1e-6 );
	assert( Math.hypot( q[ 0 ] - p[ 0 ], q[ 1 ] - p[ 1 ], q[ 2 ] - p[ 2 ] ) > e, 'The air stood still' );
	const colour = pigment( profile, q, p );
	assert( colour.every( c => c >= 0 && c < 2 ), 'Colour out of range' );

}

// Rings lie between the planet and its nearest moon, with gaps between them.
for ( const planet of [ giant( 3 ), giant( 4, { temperature: 400 } ), giant( 5, { name: 'Saturn' } ), giant( 6, { name: 'Jupiter', ringOpacity: 0.07 } ) ] ) {

	const table = ringProfile( planet );
	assert.equal( table.length, RING_SAMPLES * 4 );
	assert( table.every( v => v >= 0 && v <= 1 ) );
	assert( table[ 0 ] < 0.01 && table.at( - 4 ) < 0.01, 'A ring is cut off at the edge of its table' );
	assert( table.some( ( v, i ) => i % 4 === 0 && v > 0.01 ) );

}

const at = ( table, r ) => table[ 4 * Math.round( ( r - RING_INNER ) / ( RING_OUTER - RING_INNER ) * RING_SAMPLES - 0.5 ) ];
const saturn = ringProfile( giant( 5, { name: 'Saturn' } ) );
assert( at( saturn, 1.8 ) > 0.75 && at( saturn, 1.99 ) < 0.35 && at( saturn, 2.15 ) > 0.3, 'The Cassini Division is missing' );
assert( at( saturn, 2.214 ) < 0.05, 'The Encke Gap is missing' );
