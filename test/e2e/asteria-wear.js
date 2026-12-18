// CPU checks for erosion on dry worlds. Run with node test/e2e/asteria-wear.js.
import assert from 'node:assert/strict';
import { WET, carve, finish, sampleGrid, surveyDrainage } from '../../examples/jsm/asteria/AsteriaDrainage.js';
import { REPOSE, drift, wearOf, weather } from '../../examples/jsm/asteria/AsteriaWear.js';
import { transfers } from '../../examples/jsm/asteria/AsteriaSurveys.js';
import { EDGE, FAR } from '../../examples/jsm/asteria/AsteriaWeathering.js';

// Wet worlds wear exactly as they did. Lava worlds are not surveyed at all.
assert.equal( wearOf( { surface: 'earth' } ), WET );
assert.equal( wearOf( { surface: 'ocean' } ), WET );
assert.equal( wearOf( { surface: 'lava' } ), null );
const desert = wearOf( { surface: 'desert', air: { pressure: 0.01 } } );
const moon = wearOf( { surface: 'rock', air: { pressure: 1e-14 } } );
const frozen = wearOf( { surface: 'ice', air: { pressure: 1e-9 } } );
assert( desert.liquid === null && desert.flow > 0.5 && desert.deposit > 0, 'A desert should keep the valleys of old floods' );
// Airless ground was never rained on: it only slumps.
for ( const airless of [ moon, frozen ] ) assert( airless.flow === 0 && airless.slides, 'An airless world has rivers' );

// An upland with a long scarp across it and a few closed hollows.
const n = 160, spacing = 80;
function upland( x, y ) {

	const scarp = 240 / ( 1 + Math.exp( - ( y - 80 - 9 * Math.sin( x / 11 ) ) / 0.35 ) );
	return 900 + x * 1.6 + scarp + 35 * Math.sin( x / 6 + 1.3 * Math.sin( y / 9 ) ) * Math.cos( y / 7 );

}

const heights = Float32Array.from( { length: n * n }, ( _, i ) => upland( i % n, Math.floor( i / n ) ) );
const survey = wear => finish( surveyDrainage( { heights, n, spacing, seed: 77, wear } ) );
const dry = survey( desert ), still = survey( moon ), plain = survey( { ...desert, deposit: 0 } );

// Steepness between neighbouring cells, in rise over run.
function steepest( surface ) {

	let over = 0;
	for ( let y = 40; y < n - 40; y ++ ) for ( let x = 40; x < n - 40; x ++ ) {

		const k = y * n + x, dx = surface[ k + 1 ] - surface[ k - 1 ], dy = surface[ k + n ] - surface[ k - n ];
		if ( Math.hypot( dx, dy ) / ( 2 * spacing ) > 1 ) over ++;

	}

	return over;

}

// Valleys cut and fans laid down on the desert, inside the worn square.
let cut = 0, laid = 0;
for ( let y = 40; y < n - 40; y ++ ) for ( let x = 40; x < n - 40; x ++ ) {

	const k = y * n + x;
	cut = Math.max( cut, heights[ k ] - dry.surface[ k ] );
	// What settled, against the same land worn with nothing left behind.
	laid = Math.max( laid, dry.surface[ k ] - plain.surface[ k ] );

}

assert( cut > 15, 'Dry valleys are too shallow: ' + cut.toFixed( 1 ) + ' m' );
assert( laid > 2, 'Nothing settled as fans or floors: ' + laid.toFixed( 1 ) + ' m' );
// Rock steeper than 45 degrees has mostly fallen to the angle of repose.
assert( steepest( dry.surface ) < steepest( heights ) * 0.5, 'Too much steep ground survived the slides' );
assert( REPOSE > 0.6 && REPOSE < 0.65 );

// The airless world has no valleys: gentle ground away from the cliff, where
// no scree reaches, does not move.
let moved = 0, apron = 0;
for ( let y = 40; y < n - 40; y ++ ) for ( let x = 40; x < n - 40; x ++ ) {

	const k = y * n + x, dx = heights[ k + 1 ] - heights[ k - 1 ], dy = heights[ k + n ] - heights[ k - n ];
	const gentle = Math.hypot( dx, dy ) / ( 2 * spacing ) < 0.25, change = carve( still, x, y, heights[ k ] ) - heights[ k ];
	if ( gentle && Math.abs( y - 80 ) > 20 ) moved = Math.max( moved, Math.abs( change ) );
	if ( gentle && Math.abs( y - 80 ) < 12 ) apron = Math.max( apron, change );

}

assert( apron > 5, 'The cliff left no scree at its foot' );

assert( moved < 1.5, 'Gentle airless ground moved ' + moved.toFixed( 2 ) + ' m, as if rivers had cut it' );
assert.equal( still.rivers.count, 0, 'Airless ground has channels' );

// A dry bed is the floor of its valley: no banks are raised beside it, and
// no channel is cut. The ground is the same with or without the network.
const water = { edge: 0, level: 0, width: 0, valley: 0 };
const bare = { ...dry, rivers: { ...dry.rivers, starts: new Int32Array( n * n + 1 ) } };
let banks = 0;
for ( let k = 0; k < dry.rivers.count; k += 3 ) {

	const x = dry.rivers.px[ k ], y = dry.rivers.py[ k ];
	if ( x < 40 || y < 40 || x > n - 40 || y > n - 40 ) continue;
	for ( let a = 0; a < 6.28; a += 0.9 ) {

		const px = x + 0.4 * Math.cos( a ), py = y + 0.4 * Math.sin( a ), h = upland( px, py );
		banks = Math.max( banks, Math.abs( carve( dry, px, py, h, water ) - carve( bare, px, py, h ) ) );

	}

}

assert( banks < 1e-9, 'A dry channel reshaped its banks by ' + banks.toFixed( 2 ) + ' m' );
assert( water.valley < 2000, 'Dry channels should still say where they run' );

// The finest wear adds gullies, benches and hollows that average out to
// nothing, and that disappear on rings too coarse to draw them.
dry.wind = [ 0.6, 0.8 ];
let total = 0, count = 0, deepest = 0, coarse = 0;
let random = 3;
const next = () => ( random = random * 16807 % 2147483647 ) / 2147483647;
for ( let q = 0; q < 20000; q ++ ) {

	const x = 45 + next() * 70, y = 45 + next() * 70, h = upland( x, y ), worn = carve( dry, x, y, h );
	const change = weather( dry, x, y, worn, 0 ) - worn;
	total += change;
	count ++;
	deepest = Math.max( deepest, Math.abs( change ) );
	coarse = Math.max( coarse, Math.abs( weather( dry, x, y, worn, 600 ) - worn ) );

}

assert( deepest > 2, 'No gullies were cut' );
assert( Math.abs( total / count ) < 0.6, 'The finest wear moves the ground ' + ( total / count ).toFixed( 2 ) + ' m on average' );
assert( coarse < 1e-9, 'Coarse rings draw detail they cannot show' );

// Canyon benches and broad gullies also show on 3 km rings (limit = 64 m and 128 m).
let midRange = 0, farWall = 0;
for ( let q = 0; q < 4000; q ++ ) {

	const x = 45 + next() * 70, y = 72 + next() * 16, h = upland( x, y ), worn = carve( dry, x, y, h );
	midRange = Math.max( midRange, Math.abs( weather( dry, x, y, worn, 64 ) - worn ) );
	farWall = Math.max( farWall, Math.abs( weather( dry, x, y, worn, 128 ) - worn ) );

}

assert( midRange > 1, 'Canyon walls show no benches or gullies at 3 km: ' + midRange.toFixed( 2 ) + ' m' );
assert( farWall > 0.5, 'Canyon walls lose benches and gullies at limit 128 m: ' + farWall.toFixed( 2 ) + ' m' );

// A diagonal dry canyon carves a continuous trough instead of beaded pits,
// including rising tributaries where uplift exceeds single-pass incision.
for ( const [ along, lift, label ] of [ [ 3.5, desert.lift, 'trunk' ], [ 1.4, 1.8, 'rising tributary' ] ] ) {

	const m = 96;
	const diag = Float32Array.from( { length: m * m }, ( _, idx ) => {

		const x = idx % m, y = ( idx - x ) / m;
		return 800 + ( x + y ) * along + 140 * Math.hypot( x - y, 1 ) / 14;

	} );
	const canyon = finish( surveyDrainage( { heights: diag, n: m, spacing, seed: 11, wear: { ...desert, lift } } ) );
	let beadSum = 0, beadCount = 0;
	for ( let k = 34; k <= 60; k ++ ) {

		const mid = sampleGrid( canyon.surface, m, k + 0.5, k + 0.5 );
		const ends = 0.5 * ( sampleGrid( canyon.surface, m, k, k ) + sampleGrid( canyon.surface, m, k + 1, k + 1 ) );
		beadSum += mid - ends;
		beadCount ++;

	}

	assert( beadSum / beadCount < 1.5, 'Diagonal dry ' + label + ' beaded into pits: ' + ( beadSum / beadCount ).toFixed( 2 ) + ' m' );

}

// Snow blows off the windward side of a ridge and settles in its lee. A
// ridge runs north to south across the square, and the wind blows east.
const ridge = ( x, y ) => 600 + 260 * Math.exp( - ( ( ( x - 80 ) / 9 ) ** 2 ) ) - 200 * Math.exp( - ( ( ( x - 115 ) / 7 ) ** 2 ) - ( ( ( y - 80 ) / 7 ) ** 2 ) );
const hill = finish( surveyDrainage( { heights: Float32Array.from( { length: n * n }, ( _, i ) => ridge( i % n, Math.floor( i / n ) ) ), n, spacing, seed: 5, wear: moon } ) );
hill.wind = [ 1, 0 ];
const windward = drift( hill, 72, 60 ), lee = drift( hill, 88, 60 ), hollow = drift( hill, 115, 80 ), crest = drift( hill, 80, 100 );
assert( windward < - 0.2 && lee > 0.2, 'Snow should leave the windward side for the lee: ' + windward.toFixed( 2 ) + ', ' + lee.toFixed( 2 ) );
assert( hollow > 0.2 && crest < hollow, 'Snow should gather in hollows and leave crests: ' + hollow.toFixed( 2 ) + ', ' + crest.toFixed( 2 ) );
assert.equal( drift( hill, 0.5, 80 ), 0, 'Beyond the worn square nothing drifts' );

// Seen from afar, the edge of the snow widens by as much as the noise that
// breaks it into patches near the eye, so a distant pixel shows the share of
// snow that the near ground averages. Near the eye the patches come from the
// cover, which the planet's noise moves by up to a third either way, and the
// material's speckle roughens their edges a little.
const step = ( a, b, v ) => {

	const t = Math.max( 0, Math.min( 1, ( v - a ) / ( b - a ) ) );
	return t * t * ( 3 - 2 * t );

};

let worst = 0;
for ( let cover = 0; cover <= 1; cover += 0.01 ) {

	let near = 0, count = 0;
	for ( let s = - 0.3; s <= 0.3001; s += 0.01 ) for ( let g = - 0.5; g <= 0.5001; g += 0.05 ) {

		near += step( EDGE[ 0 ], EDGE[ 1 ], cover + s + 0.2 * g );
		count ++;

	}

	worst = Math.max( worst, Math.abs( near / count - step( EDGE[ 0 ] - FAR, EDGE[ 1 ] + FAR, cover ) ) );

}

assert( worst < 0.02, 'Far snow differs from the near average by ' + worst.toFixed( 3 ) );

// A worker hands every survey back without copying, airless ones included.
// Last, because handing a survey over leaves nothing behind.
for ( const done of [ still, dry ] ) structuredClone( done, { transfer: transfers( done ) } );

console.log( 'Asteria wear: dry valleys ' + cut.toFixed( 0 ) + ' m deep with ' + laid.toFixed( 0 ) + ' m of fans, airless ground only slumps, gullies average out, and snow drifts into the lee.' );
