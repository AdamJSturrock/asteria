// CPU regression checks. Run with node test/e2e/asteria-photometry.js.
import assert from 'node:assert/strict';
import { Group, Mesh, MeshBasicNodeMaterial, PerspectiveCamera, Sprite, SpriteNodeMaterial, Vector3 } from 'three/webgpu';
import { AU_KM, EARTH_RADIUS_KM, SOLAR_RADIUS_KM, solarMoons } from '../../examples/jsm/asteria/AsteriaOrbits.js';
import { createPhotometry } from '../../examples/jsm/asteria/AsteriaPhotometry.js';

const group = new Group();
function sphere( x, radiusKm ) {

	const mesh = new Mesh( undefined, new MeshBasicNodeMaterial() );
	mesh.position.x = x;
	mesh.scale.setScalar( radiusKm / AU_KM );
	group.add( mesh );
	return mesh;

}

const star = { radius: 1, temperature: 5772, color: '#fff2cc' };
const sunMesh = sphere( 0, SOLAR_RADIUS_KM );
const corona = new Sprite( new SpriteNodeMaterial() );
const [ satellite ] = solarMoons( 'Earth' );
const orbit = satellite.orbitKm / AU_KM;
const moon = { mesh: sphere( 1 + orbit, satellite.radius ) };
const earth = { mesh: sphere( 1, EARTH_RADIUS_KM ), planet: { albedo: 0.3, color: '#488ddd' }, moons: [ moon ] };
const lights = createPhotometry( { group, star, sunMesh, corona, bodies: [ earth ] } );
const spots = group.children.find( child => child.geometry.hasAttribute( 'energy' ) );
const { geometry } = spots;
const positions = geometry.getAttribute( 'position' );
const energy = geometry.getAttribute( 'energy' );
const renderer = { domElement: { width: 1360, height: 780 } };
const camera = new PerspectiveCamera( 41, 1360 / 780, 1e-10, 1e7 );
const focal = 390 * camera.projectionMatrix.elements[ 5 ];
const centre = new Vector3();
const pointer = new Vector3();

function update( pixels, weight = 1 ) {

	camera.position.set( 1, 0, focal * EARTH_RADIUS_KM / AU_KM / pixels );
	camera.lookAt( earth.mesh.position );
	const exposure = lights.update( camera, renderer, weight, 1 / 60 );
	assert( exposure > 0 && exposure <= 1 );
	const count = geometry.drawRange.count;
	assert.equal( spots.visible, count > 0 );
	assert.equal( count % 6, 0 );
	const centres = new Set();
	for ( let i = 0; i < count; i ++ ) {

		assert( Number.isFinite( positions.getX( i ) ) && Number.isFinite( positions.getY( i ) ) );
		for ( let c = 0; c < 3; c ++ ) {

			const channel = energy.getComponent( i, c );
			assert( Number.isFinite( channel ) && channel > 0 );

		}

		if ( i % 6 === 0 ) centres.add( positions.getX( i ) + positions.getX( i + 2 ) );

	}

	assert.equal( centres.size, count / 6, 'Duplicate light at one projected centre' );

}

// Track Earth from a fraction of a pixel through the former one-pixel blink.
// The Sun stays outside the camera frame and the Moon sits to the right.
let previousAlpha = 0;
let previousPeak;
for ( let i = 0; i <= 2000; i ++ ) {

	const radius = 0.05 * 200 ** ( i / 2000 );
	update( radius );
	assert( lights.pick( centre ) === earth );
	assert( lights.pick( pointer.copy( moon.mesh.position ).project( camera ) ) === moon );
	const alpha = earth.mesh.material.opacityNode.value;
	let peak = 0;
	for ( let j = 0; j < geometry.drawRange.count; j += 6 ) {

		if ( positions.getX( j ) + positions.getX( j + 2 ) === 0 ) peak = energy.getZ( j );

	}

	assert( alpha >= previousAlpha && alpha - previousAlpha < 0.01 );
	assert( alpha + peak > 0.1, 'Lost the point before resolving the planet' );
	if ( previousPeak !== undefined ) assert( Math.abs( previousPeak - peak ) < 0.01 );
	if ( alpha === 1 ) assert.equal( peak, 0 );
	previousAlpha = alpha;
	previousPeak = peak;

}

assert.equal( previousAlpha, 1 );

// A hidden Moon must neither contribute a halo nor steal the click.
update( 1 );
assert.equal( geometry.drawRange.count, 12 );
moon.mesh.position.set( 1, 0, - orbit );
update( 1 );
assert.equal( geometry.drawRange.count, 6 );
assert( lights.pick( centre ) === earth );
moon.mesh.position.set( 1, 0, orbit );
update( 1 );
assert( lights.pick( centre ) === moon );
update( 1, 0 );
assert.equal( geometry.drawRange.count, 0 );
assert( lights.pick( centre ) === null );
