// CPU regression checks. Run with node test/e2e/asteria-orbits.js.
import assert from 'node:assert/strict';
import { Vector3 } from 'three/webgpu';
import { AU_KM, solarMoons, scaleSystem, positionAt, orbitalSpeedKmS } from '../../examples/jsm/asteria/AsteriaOrbits.js';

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
