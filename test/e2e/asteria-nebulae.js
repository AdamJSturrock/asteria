import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { createGalacticNebulae } from '../../examples/jsm/asteria/AsteriaNebulae.js';

const spiral = { seed: 37, shapeType: 0, armCount: 3, twist: 0.9, galaxyPhase: 0.17, handedness: 1, depthRatio: 1 };
const clock = { time: 7, orbitAngleAt: ( t, r ) => t / r, warpAt: ( x, z ) => 0.03 * x - 0.01 * z };

function setup( t ) {

	const scene = new THREE.Scene();
	const noiseMap = new THREE.DataTexture( new Uint8Array( 4 ), 1, 1 );
	const clouds = createGalacticNebulae( { scene, noiseMap, infrared: uniform( 0 ), epochLight: uniform( 1 ), homeFade: uniform( 1 ) } );
	const volumes = clouds.group.getObjectByName( 'Star-forming regions' );
	const sheets = clouds.mesh;
	const meta = sheets.geometry.getAttribute( 'aMeta' );
	const info = volumes.geometry.getAttribute( 'aNursery' );
	const eyes = volumes.geometry.getAttribute( 'aEye' );
	clouds.configure( spiral );
	clouds.update( clock );
	t.after( () => {

		clouds.dispose();
		assert.equal( scene.children.length, 0 );
		noiseMap.dispose();

	} );
	return { clouds, volumes, sheets, meta, info, eyes };

}

test( 'a nursery fades continuously from sheets to volume and back, leaving other families alone', t => {

	const { clouds, volumes, sheets, meta, info } = setup( t );
	assert.equal( volumes.visible, false );
	const indices = Array.from( { length: sheets.count }, ( _, i ) => i );
	const id = indices.find( i => meta.getX( i ) === 0 );
	const matrix = new THREE.Matrix4();
	sheets.getMatrixAt( id, matrix );
	const centre = new THREE.Vector3().setFromMatrixPosition( matrix );
	const radius = matrix.getMaxScaleOnAxis();
	const seed = meta.getY( id );
	for ( const distance of [ 4, 3.6, 3, 2.7, 1.8, 0, 1.8, 2.7, 3, 3.6, 4 ] ) {

		const eye = centre.clone();
		eye.x += distance * radius;
		clouds.update( { ...clock, cameraPosition: eye } );
		const weight = THREE.MathUtils.smoothstep( distance, 1.8, 3.6 );
		assert.ok( Math.abs( meta.getW( id ) - weight ) < 1e-5 );
		let blend = 0;
		for ( let j = 0; j < volumes.count; j ++ ) if ( info.getX( j ) === seed ) blend = info.getY( j );
		assert.ok( Math.abs( blend + meta.getW( id ) - 1 ) < 1e-6 );
		for ( const i of indices ) if ( meta.getX( i ) !== 0 ) assert.equal( meta.getW( i ), 1 );

	}

} );

test( 'a moving camera is transformed into every overlapping volume and the draw is back to front', t => {

	const { clouds, volumes, eyes, sheets, meta } = setup( t );
	const matrix = new THREE.Matrix4();
	const eye = new THREE.Vector3();
	let maxCount = 0;
	for ( let i = 0; i < sheets.count; i ++ ) {

		if ( meta.getX( i ) !== 0 ) continue;
		sheets.getMatrixAt( i, matrix );
		eye.setFromMatrixPosition( matrix ).addScalar( 0.31 );
		clouds.update( { ...clock, cameraPosition: eye } );
		assert.ok( volumes.visible && volumes.count > 0 );
		maxCount = Math.max( maxCount, volumes.count );
		let previous = Infinity;
		for ( let j = 0; j < volumes.count; j ++ ) {

			volumes.getMatrixAt( j, matrix );
			const camera = new THREE.Vector3().fromBufferAttribute( eyes, j ).applyMatrix4( matrix );
			assert.ok( camera.distanceTo( eye ) < 0.00001 );
			const distance = eye.distanceTo( new THREE.Vector3().setFromMatrixPosition( matrix ) );
			assert.ok( distance <= previous );
			previous = distance;

		}

	}
	assert.ok( maxCount > 1 );

} );

test( 'dust toggle, distant views and a change of galaxy cannot leave an old nursery in the sky', t => {

	const { clouds, volumes, sheets, meta } = setup( t );
	const matrix = new THREE.Matrix4();
	let id = 0;
	while ( id < sheets.count && meta.getX( id ) !== 0 ) id ++;
	sheets.getMatrixAt( id, matrix );
	const cameraPosition = new THREE.Vector3().setFromMatrixPosition( matrix );
	clouds.update( { ...clock, cameraPosition } );
	assert.equal( volumes.visible, true );
	clouds.update( { ...clock, cameraPosition, visibility: 0 } );
	assert.equal( volumes.visible, false );
	clouds.update( { ...clock, cameraPosition: new THREE.Vector3( 0, 300, 0 ) } );
	assert.equal( volumes.count, 0 );
	assert.equal( meta.getW( id ), 1 );
	clouds.configure( { ...spiral, shapeType: 1 } );
	clouds.update( { ...clock, cameraPosition } );
	assert.equal( volumes.visible, false );
	assert.equal( sheets.count, 12 );

} );

test( 'a nursery link follows the selected cloud at the requested time and ignores absent destinations', t => {

	const { clouds, sheets, meta } = setup( t );
	const view = clouds.nurseryView( 0, clock );
	const matrix = new THREE.Matrix4();
	let id = 0;
	while ( id < sheets.count && meta.getX( id ) !== 0 ) id ++;
	sheets.getMatrixAt( id, matrix );
	assert.ok( view.target.distanceTo( new THREE.Vector3().setFromMatrixPosition( matrix ) ) < 1e-5 );
	assert.ok( view.eye.distanceTo( new THREE.Vector3( 0, 0, 1.25 ).applyMatrix4( matrix ) ) < 1e-5 );
	assert.equal( clouds.nurseryView( -1, clock ), null );
	assert.equal( clouds.nurseryView( 999, clock ), null );
	clouds.configure( { ...spiral, shapeType: 1 } );
	assert.equal( clouds.nurseryView( 0, clock ), null );

} );
