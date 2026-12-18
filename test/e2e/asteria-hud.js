// Pure maths unit tests for the flight HUD instruments.
// Run with: node --test test/e2e/asteria-hud.js
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
	altitudeTapeTicks,
	clampWaypoint,
	compassHeading,
	formatAltitude,
	formatLocalTime,
	formatScaleKm,
	formatSpeed,
	formatStatusLine,
	formatTapeValue,
	keyHintsForMode,
	mapRadiusForAltitude,
	projectPoint,
	tapeStep,
	thrustShare,
	trailAlpha,
	updateTrail,
	worldToNorthUp
} from '../../examples/jsm/asteria/AsteriaFlightHud.js';

function near( actual, expected, slack = 1e-9, label = '' ) {

	assert( Math.abs( actual - expected ) <= slack, `${ label ? label + ': ' : '' }expected ${ expected }, got ${ actual }` );

}

describe( 'Altitude tape step and ticks', () => {

	it( 'uses 100 m below 1 km and 2 * 10^(floor(log10 h) - 1) at and above 1 km', () => {

		assert.equal( tapeStep( 0 ), 100 );
		assert.equal( tapeStep( 57 ), 100 );
		assert.equal( tapeStep( 999.9 ), 100 );
		assert.equal( tapeStep( - 42 ), 100 );

		assert.equal( tapeStep( 1000 ), 200 );
		assert.equal( tapeStep( 4321 ), 200 );
		assert.equal( tapeStep( 9999 ), 200 );
		assert.equal( tapeStep( 10000 ), 2000 );
		assert.equal( tapeStep( 85000 ), 2000 );
		assert.equal( tapeStep( 450000 ), 20000 );
		assert.equal( tapeStep( 1000000 ), 200000 );
		assert.equal( tapeStep( 1e9 ), 2e8 );

	} );

	it( 'produces about 7 evenly spaced non-negative ticks with units', () => {

		const mid = altitudeTapeTicks( 500, 7 );
		assert.equal( mid.step, 100 );
		assert.equal( mid.ticks.length, 7 );
		assert.deepEqual( mid.ticks.map( t => t.value ), [ 200, 300, 400, 500, 600, 700, 800 ] );
		near( mid.ticks[ 3 ].offset, 0 );
		near( mid.ticks[ 6 ].offset, 3 );
		assert.equal( mid.ticks[ 0 ].label, '200 m' );

		const low = altitudeTapeTicks( 57, 7 );
		assert.equal( low.step, 100 );
		assert.deepEqual( low.ticks.map( t => t.value ), [ 0, 100, 200, 300, 400 ] );
		assert( low.ticks.every( t => t.value >= 0 ), 'ticks never go below zero' );
		near( low.ticks[ 0 ].offset, - 0.57, 1e-12 );
		near( low.ticks[ 1 ].offset, 0.43, 1e-12 );
		assert.equal( low.ticks[ 2 ].label, '200 m' );

		const km = altitudeTapeTicks( 1500, 7 );
		assert.equal( km.step, 200 );
		assert.deepEqual( km.ticks.map( t => t.value ), [ 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200 ] );
		assert.equal( km.ticks[ 1 ].label, '1 km' );
		assert.equal( km.ticks[ 2 ].label, '1.2 km' );

		const orbit = altitudeTapeTicks( 440000, 7 );
		assert.equal( orbit.step, 20000 );
		assert.equal( orbit.ticks.length, 7 );
		assert.equal( orbit.ticks[ 0 ].label, '380 km' );
		assert.equal( orbit.ticks[ 6 ].label, '500 km' );

		const halfStep = altitudeTapeTicks( 450000, 7 );
		assert.equal( halfStep.step, 20000 );
		assert.equal( halfStep.ticks.length, 8 );
		assert.equal( halfStep.ticks[ 0 ].label, '380 km' );
		assert.equal( halfStep.ticks[ 7 ].label, '520 km' );
		near( halfStep.ticks[ 0 ].offset, - 3.5 );
		near( halfStep.ticks[ 7 ].offset, 3.5 );

	} );

	it( 'formats altitudes and tape values with units across scales', () => {

		assert.equal( formatAltitude( 57 ), '57 m' );
		assert.equal( formatAltitude( 1450 ), '1.5 km' );
		assert.equal( formatAltitude( 450000 ), '450 km' );
		assert.match( formatAltitude( 2e11 ), / AU$/ );
		assert.match( formatAltitude( 2e16 ), / ly$/ );
		assert.match( formatTapeValue( 2e22, 2e21 ), / Mly$/ );
		assert.match( formatTapeValue( 2e25, 2e24 ), / Gly$/ );

	} );

} );

describe( 'Local solar time and status line', () => {

	it( 'formats prograde and retrograde solar times and wraps cleanly at midnight', () => {

		assert.equal( formatLocalTime( 0, 0, 1 ), '12:00 local' );
		assert.equal( formatLocalTime( 0, Math.PI, 1 ), '00:00 local' );
		assert.equal( formatLocalTime( 0, Math.PI / 2, 1 ), '06:00 local' );
		assert.equal( formatLocalTime( 0, - Math.PI / 2, 1 ), '18:00 local' );

		// 16:06 is 4.1 hours past noon.
		const angle1606 = ( 4.1 / 12 ) * Math.PI;
		assert.equal( formatLocalTime( angle1606, 0, 1 ), '16:06 local' );

		// Retrograde planet: sun rises in the west and sets in the east.
		assert.equal( formatLocalTime( 0, Math.PI / 2, - 1 ), '18:00 local' );
		assert.equal( formatLocalTime( 0, - Math.PI / 2, - 1 ), '06:00 local' );

		// Rounding 23:59:59 must wrap to 00:00 rather than 24:00.
		const almostMidnight = Math.PI - 1e-5;
		assert.equal( formatLocalTime( almostMidnight, 0, 1 ), '00:00 local' );

		// Crossing the antimeridian preserves the exact hour angle.
		assert.equal( formatLocalTime( - Math.PI * 0.75, Math.PI * 0.75, 1 ), '18:00 local' );

		assert.equal( formatLocalTime( NaN, 0, 1 ), '' );

	} );

	it( 'composes bottom-left status lines for water, ground, depth and space', () => {

		assert.equal(
			formatStatusLine( { altitude: 57, depth: 0, overWater: true, solid: true, localTime: '16:06 local' } ),
			'57 m above water · 16:06 local'
		);
		assert.equal(
			formatStatusLine( { altitude: 140, depth: 0, overWater: false, solid: true, localTime: '09:15 local' } ),
			'140 m above ground · 09:15 local'
		);
		assert.equal(
			formatStatusLine( { altitude: 0, depth: 84, overWater: true, solid: true, localTime: '12:00 local' } ),
			'84 m depth · 12:00 local'
		);
		assert.equal(
			formatStatusLine( { altitude: 12000, depth: 0, overWater: false, solid: false, localTime: '14:30 local' } ),
			'12 km above clouds · 14:30 local'
		);
		assert.equal(
			formatStatusLine( { space: true, status: 'Circular orbit', detail: 'Orbital period · 93.6 min' } ),
			'Circular orbit · Orbital period · 93.6 min'
		);

	} );

} );

describe( 'Waypoint projection and edge clamping', () => {

	it( 'keeps visible points unclamped and clamps off-screen points onto the padded edge', () => {

		const inside = clampWaypoint( { x: 420, y: 260, behind: false }, 1000, 600, 40 );
		assert.equal( inside.clamped, false );
		assert.equal( inside.behind, false );
		assert.equal( inside.x, 420 );
		assert.equal( inside.y, 260 );

		const right = clampWaypoint( { x: 1400, y: 300, behind: false }, 1000, 600, 40 );
		assert.equal( right.clamped, true );
		assert.equal( right.behind, false );
		near( right.x, 960 );
		near( right.y, 300 );
		near( right.angle, 0 );

		const topLeft = clampWaypoint( { x: - 500, y: - 300, behind: false }, 1000, 600, 50 );
		assert.equal( topLeft.clamped, true );
		assert( topLeft.x >= 50 - 1e-9 && topLeft.x <= 950 + 1e-9 );
		assert( topLeft.y >= 50 - 1e-9 && topLeft.y <= 550 + 1e-9 );
		assert( Math.abs( topLeft.x - 50 ) < 1e-6 || Math.abs( topLeft.y - 50 ) < 1e-6 );
		near( topLeft.angle, Math.atan2( - 600, - 1000 ) );

	} );

	it( 'always clamps points behind the camera and preserves side direction continuously', () => {

		const directlyBehind = clampWaypoint( { x: 500, y: 300, dirX: 0, dirY: 0, behind: true }, 1000, 600, 48 );
		assert.equal( directlyBehind.clamped, true );
		assert.equal( directlyBehind.behind, true );
		near( directlyBehind.x, 500 );
		near( directlyBehind.y, 552 );
		near( directlyBehind.angle, Math.PI / 2 );

		// Simple right-handed perspective matrix looking down -Z (fov 90 deg, aspect 16:9).
		const aspect = 16 / 9;
		const nearZ = 1, farZ = 1000;
		const vp = [
			1 / aspect, 0, 0, 0,
			0, 1, 0, 0,
			0, 0, - ( farZ + nearZ ) / ( farZ - nearZ ), - 1,
			0, 0, - 2 * farZ * nearZ / ( farZ - nearZ ), 0
		];

		const frontCentre = projectPoint( vp, { x: 0, y: 0, z: - 50 }, 1280, 720 );
		assert.equal( frontCentre.behind, false );
		near( frontCentre.x, 640 );
		near( frontCentre.y, 360 );

		// Target moving from slightly in front-right across z=0 to behind-right stays on right edge.
		const frontRight = clampWaypoint( projectPoint( vp, { x: 100, y: 0, z: - 1 }, 1280, 720 ), 1280, 720, 48 );
		const planeRight = clampWaypoint( projectPoint( vp, { x: 100, y: 0, z: 0 }, 1280, 720 ), 1280, 720, 48 );
		const backRight = clampWaypoint( projectPoint( vp, { x: 100, y: 0, z: 1 }, 1280, 720 ), 1280, 720, 48 );

		assert.equal( frontRight.behind, false );
		assert.equal( planeRight.behind, true );
		assert.equal( backRight.behind, true );
		near( frontRight.x, 1232 );
		near( planeRight.x, 1232 );
		near( backRight.x, 1232 );
		near( backRight.angle, 0 );

	} );

} );

describe( 'Minimap trail fading and navigation helpers', () => {

	it( 'fades trail alpha monotonically from 1 at 0 s to 0 at 12 s', () => {

		assert.equal( trailAlpha( 0, 12 ), 1 );
		assert.equal( trailAlpha( - 2, 12 ), 1 );
		assert.equal( trailAlpha( 12, 12 ), 0 );
		assert.equal( trailAlpha( 20, 12 ), 0 );

		let prev = 1;
		for ( let t = 1; t <= 12; t ++ ) {

			const a = trailAlpha( t, 12 );
			assert( a < prev, `alpha at ${ t } s should decrease` );
			prev = a;

		}

	} );

	it( 'prunes samples older than 12 s and resets when simulation time rewinds', () => {

		const points = [];
		for ( let t = 0; t <= 15; t ++ ) {

			updateTrail( points, { x: t * 20, z: 0, t }, 12, 2 );

		}

		assert( points.length > 0 );
		assert( points.every( p => 15 - p.t <= 12 ), 'all remaining samples are within 12 s' );
		assert.equal( points[ 0 ].t, 3 );
		assert.equal( points[ points.length - 1 ].t, 15 );

		// Rewinding simulation time starts a fresh trail.
		updateTrail( points, { x: 0, z: 0, t: 0.5 }, 12, 2 );
		assert.equal( points.length, 1 );
		assert.equal( points[ 0 ].t, 0.5 );

	} );

	it( 'rotates tangent-plane coordinates into north-up minimap space', () => {

		const atZero = worldToNorthUp( 85, - 42, 0 );
		near( atZero.east, 85 );
		near( atZero.north, 42 );

		// When north points along +X (northYaw = +pi/2), +X is north and +Z is east.
		const turned = worldToNorthUp( 100, 25, Math.PI / 2 );
		near( turned.north, 100 );
		near( turned.east, 25 );

		assert.equal( compassHeading( 0 ), '000°' );
		assert.equal( compassHeading( Math.PI / 2 ), '090°' );
		assert.equal( compassHeading( - Math.PI / 2 ), '270°' );
		assert.equal( compassHeading( 246 * Math.PI / 180 ), '246°' );

	} );

	it( 'formats speed, thrust share, minimap scale and key hints cleanly', () => {

		assert.equal( formatSpeed( 0, false ), '0 m/s' );
		assert.equal( formatSpeed( 3.2, false ), '3.2 m/s' );
		assert.equal( formatSpeed( 320, false ), '320 m/s' );
		assert.equal( formatSpeed( 7640, true ), '7.64 km/s' );
		assert.equal( formatSpeed( 0, true ), '0 km/s' );

		near( thrustShare( 160, 320 ), 0.5 );
		assert.equal( thrustShare( 500, 320 ), 1 );
		assert.equal( thrustShare( - 10, 320 ), 0 );
		assert.equal( thrustShare( 100, 0 ), 0 );

		assert.equal( mapRadiusForAltitude( 0, 'walk', 6371000 ), 600 );
		assert.equal( mapRadiusForAltitude( 50, 'flight', 6371000 ), 1500 );
		assert.equal( mapRadiusForAltitude( 200, 'flight', 6371000, 1500 ), 1500 );
		assert( mapRadiusForAltitude( 20000, 'flight', 6371000 ) > 20000 );
		assert.equal( formatScaleKm( 1500 ), '1.5 km' );
		assert.equal( formatScaleKm( 12000 ), '12 km' );

		for ( const mode of [ 'flight', 'diving', 'walk', 'landed', 'space', 'micro' ] ) {

			const hints = keyHintsForMode( mode, { canLand: true, canDive: true, canShrink: true, canCamera: true, canFreeLook: true, canNavChart: true } );
			const last = hints[ hints.length - 1 ];
			assert.equal( last.label, 'Help', `${ mode } hints should end with Help` );
			assert.equal( last.keys[ 0 ].label, '?', `${ mode } Help hint should show ?` );
			for ( const hint of hints ) {

				assert( ! hint.label.includes( '—' ), `no em dashes in ${ mode } hints` );

			}

		}

	} );

} );
