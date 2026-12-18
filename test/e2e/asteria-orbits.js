// CPU regression checks. Run with node test/e2e/asteria-orbits.js.
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import {
	AU_KM, MOON_MIN_ORBIT_SECONDS, REALISTIC_DAYS_PER_SECOND, SYSTEM_MAX_DAYS_PER_SECOND, SYSTEM_MIN_ORBIT_SECONDS,
	SYSTEM_ORBIT_SECONDS, advanceMoonDays, orbitalSpeedKmS, positionAt, scaleSystem, solarMoons, systemTimeRate
} from '../../examples/jsm/asteria/AsteriaOrbits.js';

function near( actual, expected, tolerance = 1e-10 ) {

	assert( Math.abs( actual - expected ) < tolerance, actual + ' differs from ' + expected );

}

const earth = { radius: 1, orbit: 1, period: 365.256, moons: solarMoons( 'Earth' ) };
const sun = { radius: 1 };
const out = new Vector3();
for ( const unitsPerKm of [ 1, 1 / AU_KM, 1 / 9460730472580.8 ] ) {

	const system = scaleSystem( sun, [ earth ], null, unitsPerKm );
	const body = system.bodies[ 0 ];
	const moon = body.moons[ 0 ];
	near( system.radius / unitsPerKm, 695700, 1e-8 );
	near( body.d / unitsPerKm, 149597870.7, 1e-6 );
	near( body.size / unitsPerKm, 6371 );
	near( moon.size * body.size / unitsPerKm, 1737.4 );
	near( moon.d * body.size / unitsPerKm, 384400, 1e-8 );
	near( ( system.outerRadius - body.d ) / unitsPerKm, 384400 + 1737.4, 1e-6 );
	near( orbitalSpeedKmS( body.orbitKm, earth.period ), 29.785, 0.001 );
	near( orbitalSpeedKmS( moon.orbitKm, moon.period ), 1.023, 0.001 );

	positionAt( out, body, earth.period / 4 );
	near( out.z / body.d, - 1 );
	positionAt( out, moon, 0, 0.73, 0.09 );
	const start = out.clone();
	positionAt( out, moon, moon.period, 0.73, 0.09 );
	near( out.distanceTo( start ), 0 );
	near( out.length(), moon.d );

}

const known = [ 'Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune' ];
assert.deepEqual( known.map( name => solarMoons( name ).length ), [ 0, 0, 1, 2, 4, 3, 2, 1 ] );
const neptune = { radius: 3.865, orbit: 30.06992, period: 60190, moons: solarMoons( 'Neptune' ) };
const triton = scaleSystem( sun, [ neptune ], null ).bodies[ 0 ].moons[ 0 ];
assert( positionAt( out, triton, triton.period / 4 ).z > 0, 'Retrograde orbit' );

const pair = { separation: 0.25, ratio: 0.75, period: 34.51 };
const planet = { radius: 2, orbit: 3, period: 1434, moons: [ { name: 'b I', radius: 600, orbitKm: 120000, period: 7 } ] };
const { bodies, binary } = scaleSystem( sun, [ planet ], pair );
near( bodies[ 0 ].moons[ 0 ].d * bodies[ 0 ].size * AU_KM, 120000, 1e-7 );
near( bodies[ 0 ].d, 3 );
near( binary.rate * pair.period, Math.PI * 2 );
const primary = new Vector3();
const secondary = new Vector3();
for ( const day of [ 0, 1, 8, 23, 200 ] ) {

	positionAt( primary, binary, day, 0.7, 0, - binary.primaryD );
	positionAt( secondary, binary, day, 0.7, 0, binary.secondaryD );
	near( primary.distanceTo( secondary ), pair.separation );
	near( primary.addScaledVector( secondary, pair.ratio ).length(), 0 );

}

// System time-lapse rate and moon anti-aliasing cap.
const solPeriods = [ 87.969, 224.701, 365.256, 686.98, 4332.59, 10755.7, 30687.2, 60190 ];
const solRate = systemTimeRate( solPeriods );
near( 87.969 / solRate, SYSTEM_ORBIT_SECONDS, 1e-9 );
near( systemTimeRate( [ ...solPeriods ].reverse() ), solRate, 1e-12 );
assert( 87.969 / solRate >= 30 && 87.969 / solRate <= 60, 'Sol inner orbit in 30-60 s' );
near( 3 / systemTimeRate( [ 3, 25 ] ), SYSTEM_ORBIT_SECONDS, 1e-9 );
const shortRate = systemTimeRate( [ 0.05 ] );
assert( 0.05 / shortRate >= SYSTEM_MIN_ORBIT_SECONDS - 1e-9, 'Ultra-short inner planet does not strobe' );
const outerRate = systemTimeRate( [ 30687.2, 60190 ] );
near( outerRate, SYSTEM_MAX_DAYS_PER_SECOND, 1e-12 );
assert( outerRate > REALISTIC_DAYS_PER_SECOND, 'Outer-giant-only system still moves' );
const binaryRate = systemTimeRate( [ 600 ], 15 );
assert( 15 / binaryRate >= SYSTEM_MIN_ORBIT_SECONDS - 1e-9, 'Close binary does not strobe' );
near( systemTimeRate( [] ), REALISTIC_DAYS_PER_SECOND, 1e-12 );

const dt = 0.5;
const solStep = solRate * dt;
near( advanceMoonDays( 10, 0, 0.3187, dt ), 10 );
near( advanceMoonDays( 10, solStep, 27.322, dt ), 10 + solStep );
const phobosNext = advanceMoonDays( 10, solStep, 0.3187, dt );
near( ( phobosNext - 10 ) / dt, 0.3187 / MOON_MIN_ORBIT_SECONDS, 1e-12 );
const ioNext = advanceMoonDays( 10, solStep, 1.769, dt );
near( ( ioNext - 10 ) / dt, 1.769 / MOON_MIN_ORBIT_SECONDS, 1e-12 );
near( advanceMoonDays( 10, solStep, 0.3187, 0 ), 10 + solStep );
