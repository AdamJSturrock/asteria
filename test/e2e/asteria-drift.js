// CPU checks for galactic drift. Run with node test/e2e/asteria-drift.js.
import assert from 'node:assert/strict';
import {
	AU_PER_DAY, NORTH_CELESTIAL_POLE, NORTH_ECLIPTIC_POLE, driftRandom, driftScale, flatSpeed, galacticDirection,
	galacticVelocity, systemPlane, trailPoint, trailSamples, trailSpan
} from '../../examples/jsm/asteria/AsteriaDrift.js';
import { positionAt } from '../../examples/jsm/asteria/AsteriaOrbits.js';

const near = ( value, wanted, slack, label ) => assert( Math.abs( value - wanted ) <= slack, label + ': ' + value.toFixed( 4 ) + ', expected about ' + wanted );
const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];
const cross = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];
const degrees = ( a, b ) => Math.acos( Math.min( 1, dot( a, b ) ) ) * 180 / Math.PI;
const local = ( plane, [ x, y, z ] ) => [ 0, 1, 2 ].map( i => plane.x[ i ] * x + plane.y[ i ] * y + plane.z[ i ] * z );

function orthonormal( plane, label ) {

	for ( const axis of [ 'x', 'y', 'z' ] ) near( Math.hypot( ...plane[ axis ] ), 1, 1e-9, label + ' ' + axis + ' length' );
	near( dot( plane.x, plane.y ), 0, 1e-9, label + ' x·y' );
	near( dot( plane.y, plane.z ), 0, 1e-9, label + ' y·z' );
	const handed = cross( plane.x, plane.y );
	near( dot( handed, plane.z ), 1, 1e-9, label + ' right-handed' );

}

// The poles are 23.4° apart, and the ecliptic is tilted 60° to the disc.
const ecliptic = galacticDirection( ...NORTH_ECLIPTIC_POLE );
const celestial = galacticDirection( ...NORTH_CELESTIAL_POLE );
near( degrees( ecliptic, celestial ), 23.44, 0.02, 'obliquity of the ecliptic' );
near( degrees( ecliptic, [ 0, 0, 1 ] ), 60.19, 0.02, 'ecliptic against the galactic plane' );

// Sol: Earth's tilt about the system's +Z points its axis at the celestial pole.
const sol = systemPlane( true );
orthonormal( sol, 'Sol' );
const tilt = 23.44 * Math.PI / 180;
near( degrees( local( sol, [ - Math.sin( tilt ), Math.cos( tilt ), 0 ] ), celestial ), 0, 0.02, 'Earth axis on the celestial pole' );

// Random systems are orthonormal and face every way equally.
const random = driftRandom( 's-0-1234-0-0' );
let pole = [ 0, 0, 0 ], level = 0;
for ( let i = 0; i < 4000; i ++ ) {

	const plane = systemPlane( false, random );
	if ( i < 50 ) orthonormal( plane, 'random plane ' + i );
	pole = pole.map( ( value, k ) => value + plane.y[ k ] / 4000 );
	level += Math.abs( plane.y[ 2 ] ) / 4000;

}

assert( Math.hypot( ...pole ) < 0.05, 'random poles average out: ' + pole.map( v => v.toFixed( 3 ) ) );
near( level, 0.5, 0.03, 'mean |cos| of tilt to the disc' );

// The same key gives the same system; a different key a different one.
assert.deepEqual( systemPlane( false, driftRandom( 'a' ) ), systemPlane( false, driftRandom( 'a' ) ) );
assert.notDeepEqual( systemPlane( false, driftRandom( 'a' ) ), systemPlane( false, driftRandom( 'b' ) ) );

// The Sun moves about 250 km/s, some 52 AU a year.
const sun = galacticVelocity( { sol: true } );
near( Math.hypot( ...sun ), 248.6, 0.5, 'Sun speed km/s' );
near( Math.hypot( ...sun ) * AU_PER_DAY * 365.25, 52.4, 0.3, 'AU a year' );

// Disc stars near the Sun's radius move close to the circular speed. Bulge and
// halo stars hardly rotate and scatter far more.
const speeds = part => {

	const draw = driftRandom( part );
	const v = Array.from( { length: 3000 }, () => galacticVelocity( { radius: 54, edge: 108, part, random: draw } ) );
	const mean = [ 0, 1, 2 ].map( k => v.reduce( ( sum, item ) => sum + item[ k ], 0 ) / v.length );
	const spread = Math.sqrt( v.reduce( ( sum, item ) => sum + ( item[ 0 ] - mean[ 0 ] ) ** 2, 0 ) / v.length );
	return { mean, spread };

};

const disc = speeds( 'disc' ), bulge = speeds( 'bulge' );
near( disc.mean[ 1 ], 236, 4, 'disc rotation' );
near( disc.spread, 35, 3, 'disc spread along U' );
assert( bulge.mean[ 1 ] < 100 && bulge.spread > 90, 'bulge: slow rotation, wide spread' );
near( flatSpeed( 2e11, 2e11 ), 236, 1e-9, 'Milky Way flat speed' );
near( flatSpeed( 2e11 / 16, 2e11 ), 118, 1e-9, 'Tully-Fisher: a sixteenth of the stars, half the speed' );

// Sol's orbits, nearest first.
const orbits = [
	{ d: 0.387, period: 87.97 }, { d: 0.723, period: 224.7 }, { d: 1, period: 365.256 }, { d: 1.524, period: 686.98 },
	{ d: 5.203, period: 4332.6 }, { d: 9.537, period: 10759 }, { d: 19.19, period: 30687 }, { d: 30.07, period: 60190 }
];
const speed = Math.hypot( ...sun );
const real = driftScale( 'real', speed, orbits, 30.1 );
near( real.speed, speed * AU_PER_DAY, 1e-12, 'realistic keeps the true speed' );
near( real.wake, 120.4, 1e-9, 'wake is four system radii' );
const styled = driftScale( 'styled', speed, orbits, 30.1 );
assert( styled.speed < real.speed / 50, 'stylised slows Sol down a lot' );
const pitch = ( { d, period } ) => styled.speed * period / d;
near( Math.sqrt( pitch( orbits[ 0 ] ) * pitch( orbits[ 7 ] ) ), 1.5, 1e-9, 'stylised loop spacing' );
assert.equal( driftScale( 'off', speed, orbits, 30.1 ).span, 0, 'off draws no paths' );
// A slow star in a wide system is never sped up.
const slow = driftScale( 'styled', 0.001, orbits, 30.1 );
near( slow.speed, 0.001 * AU_PER_DAY, 1e-15, 'never faster than real' );

// Path lengths and vertex counts.
near( trailSpan( 87.97, styled.span ), 40 * 87.97, 1e-9, 'Mercury keeps forty turns' );
near( trailSpan( 60190, styled.span ), styled.span, 1e-9, 'Neptune covers the whole wake' );
assert.equal( trailSamples( 365.256, 365.256 * 2 ), 98, 'about 48 samples a turn' );
assert.equal( trailSamples( 87.97, 1e9 ), 24576, 'capped' );
assert.equal( trailSamples( 1e9, 10 ), 64, 'at least 64' );

// A path starts where positionAt puts the planet now.
const identity = { x: [ 1, 0, 0 ], y: [ 0, 1, 0 ], z: [ 0, 0, 1 ] };
const orbit = { d: 1.3, rate: 2 * Math.PI / 400, phase: 0.8 };
const now = trailPoint( [], orbit, 1234.5, 0, identity, [ 3, 1, 2 ] );
const placed = positionAt( { set( x, y, z ) { return [ x, y, z ]; } }, orbit, 1234.5, 0.8 );
for ( let i = 0; i < 3; i ++ ) near( now[ i ], placed[ i ], 1e-12, 'trail head ' + i );
// One orbit back, the planet is where it was, displaced against the motion.
const back = trailPoint( [], orbit, 1234.5, 400, identity, [ 3, 1, 2 ] );
for ( let i = 0; i < 3; i ++ ) near( back[ i ], now[ i ] - [ 3, 1, 2 ][ i ] * 400, 1e-9, 'one turn back ' + i );

console.log( 'asteria-drift: ok' );
