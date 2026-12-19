// CPU checks for galactic drift. Run with node test/e2e/asteria-drift.js.
import assert from 'node:assert/strict';
import {
	AU_PER_DAY, GALAXY_SYSTEM_FLOOR, NORTH_CELESTIAL_POLE, NORTH_ECLIPTIC_POLE, SYSTEM_TIME_MODES, discTurn, driftRandom,
	driftScale, flatSpeed, galacticAxes, galacticDirection, galacticVelocity, galaxyClockWeight, systemPlane, trailPoint,
	trailSamples, trailSpan, zoomGalaxyClockWeight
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

// Scene angles grow clockwise seen from +Y; handedness -1 turns a disc
// clockwise from above, as the Milky Way is seen from its north pole. A star
// mirrors its phase in the arm pattern by the same handedness as the turn.
const sceneAngle = ( phase, radius, t, handedness ) => handedness * phase - discTurn( t, radius, handedness );
const at = ( angle, radius ) => [ radius * Math.cos( angle ), 0, radius * Math.sin( angle ) ];
for ( const handedness of [ 1, - 1 ] ) {

	const label = handedness < 0 ? 'clockwise' : 'anticlockwise';
	for ( let k = 0; k < 12; k ++ ) {

		// V points the way the disc turns, U at the centre, W = U × V.
		const radius = 6 + 8.5 * k, phase = 0.9 * k, t = 7 * k - 20;
		const p = at( sceneAngle( phase, radius, t, handedness ), radius );
		const q = at( sceneAngle( phase, radius, t + 1e-4, handedness ), radius );
		const [ u, v, w ] = galacticAxes( p[ 0 ], p[ 2 ], handedness );
		const step = [ 0, 1, 2 ].map( i => q[ i ] - p[ i ] );
		near( dot( step, v ) / Math.hypot( ...step ), 1, 1e-6, label + ' V along the rotation' );
		near( dot( u, p ) / radius, - 1, 1e-12, label + ' U at the centre' );
		near( dot( cross( u, v ), w ), 1, 1e-12, label + ' W = U × V' );
		// Looking down from galactic north, the disc turns clockwise.
		near( w[ 1 ], - handedness, 1e-12, label + ' galactic north' );
		const spin = cross( p, step )[ 1 ];
		assert( spin * w[ 1 ] < 0, label + ' turns clockwise seen from galactic north' );

		// Arms trail: their phase grows outward, so going outward along one
		// goes against the turn, at every radius and time.
		const winding = r => 3.7 * Math.log( 1 + r / 14 );
		const arm = ( r, time ) => sceneAngle( winding( r ), r, time, handedness );
		const outward = arm( radius + 1e-3, t ) - arm( radius, t );
		const forward = arm( radius, t + 1e-3 ) - arm( radius, t );
		assert( outward * forward < 0, label + ' arms trail at radius ' + radius + ', time ' + t );

	}

}

// A camera above a clockwise Milky Way sees Earth's northern side: Sol's
// ecliptic pole points up wherever Sol is on its orbit.
for ( let k = 0; k < 8; k ++ ) {

	const [ x, , z ] = at( k * Math.PI / 4, 54 );
	const axes = galacticAxes( x, z, - 1 );
	const up = [ 0, 1, 2 ].map( i => axes[ 0 ][ i ] * sol.y[ 0 ] + axes[ 1 ][ i ] * sol.y[ 1 ] + axes[ 2 ][ i ] * sol.y[ 2 ] )[ 1 ];
	near( up, Math.sin( NORTH_ECLIPTIC_POLE[ 1 ] * Math.PI / 180 ), 1e-12, 'ecliptic pole above the disc' );

}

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

// Galaxy clock floor inside a system: still outside stays at 1, Realistic goes
// to 0, and Stylised turns the Milky Way clockwise in roughly 20-40 minutes.
assert.deepEqual( SYSTEM_TIME_MODES, [ 'styled', 'real' ] );
near( galaxyClockWeight( 1, 0 ), 1, 1e-12, 'far galaxy view unchanged (real)' );
near( galaxyClockWeight( 1, 1 ), 1, 1e-12, 'far galaxy view unchanged (styled)' );
near( galaxyClockWeight( 0, 0 ), 0, 1e-12, 'inside system Realistic stops galaxy' );
near( galaxyClockWeight( 0, 1 ), GALAXY_SYSTEM_FLOOR, 1e-12, 'inside system Stylised keeps floor' );
const turnAngleAt = realSeconds => discTurn( realSeconds * GALAXY_SYSTEM_FLOOR, 54, - 1 );
assert( turnAngleAt( 60 ) < 0, 'Milky Way turns clockwise from galactic north' );
const turnMinutes = ( Math.abs( turnAngleAt( 1800 ) ) / ( 2 * Math.PI ) );
assert( turnMinutes > 0.75 && turnMinutes < 1.5, 'Milky Way full turn from t=0 takes 20-40 minutes: ' + ( 30 / turnMinutes ).toFixed( 1 ) + ' min' );
const steadyTurnSeconds = 2 * Math.PI / ( Math.abs( discTurn( 10001, 54, - 1 ) - discTurn( 10000, 54, - 1 ) ) * GALAXY_SYSTEM_FLOOR );
assert( steadyTurnSeconds >= 1200 && steadyTurnSeconds <= 2400, 'steady Milky Way full turn in 20-40 minutes: ' + ( steadyTurnSeconds / 60 ).toFixed( 1 ) + ' min' );

// Zoom-scaled galactic and cosmic-web clock: calm inside star systems and next
// to nearby stars, ramping up smoothly to full rotation at galaxy scale and
// slightly faster across the cosmic web.
near( zoomGalaxyClockWeight( 0.001, 1 ), 0, 1e-12, 'solar system scale holds stars still' );
near( zoomGalaxyClockWeight( 10, 1 ), 0, 1e-12, 'individual star close-up holds stars still' );
const cluster = zoomGalaxyClockWeight( 200, 1 );
const arm = zoomGalaxyClockWeight( 5000, 1 );
const galaxy = zoomGalaxyClockWeight( 200000, 1 );
const localGroup = zoomGalaxyClockWeight( 3e6, 1 );
const cosmicWeb = zoomGalaxyClockWeight( 5e8, 1 );
assert( cluster > 0 && cluster < 0.15, 'star cluster drifts gently: ' + cluster );
assert( arm > cluster && arm < galaxy, 'spiral arm scales smoothly between cluster and galaxy' );
near( galaxy, 1, 1e-12, 'whole-galaxy view keeps unity speed' );
assert( localGroup > galaxy && cosmicWeb > localGroup && cosmicWeb <= 2.21, 'intergalactic scale gently accelerates' );
near( zoomGalaxyClockWeight( 200000, 0 ), 0, 1e-12, 'outsideWeight=0 always stops galaxy clock' );

console.log( 'asteria-drift: ok' );
