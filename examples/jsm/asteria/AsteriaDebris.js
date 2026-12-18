// Ice and rock close to the camera, wherever it is inside a ring or a belt.
//
// From afar a ring is a painted band and a belt a haze of points. Close in,
// the camera sits among their bodies. Space is cut into cells in the ring's
// or belt's own frame, and each cell is seeded by its address, so the same
// chunks are always in the same place as you fly through them. Units are
// metres with the camera at the origin, so a boulder beside the ship and a
// planet 60,000 km away never share one depth range.
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { rockGeometry, rockMaterial } from './AsteriaBelts.js';
import { debrisCells } from './AsteriaSmallBodies.js';

export { beltSource, ringBand, ringSource } from './AsteriaSmallBodies.js';

const AU_M = 149597870700;
const clamp = ( v, a, b ) => Math.max( a, Math.min( b, v ) );

function stream( seed ) {

	let state = seed >>> 0;
	return () => {

		state = ( state + 0x9e3779b9 ) >>> 0;
		let x = Math.imul( state ^ state >>> 16, 0x7feb352d );
		x = Math.imul( x ^ x >>> 15, 0x846ca68b );
		return ( ( x ^ x >>> 16 ) >>> 0 ) / 4294967296;

	};

}

/**
 * The close-up field. Each frame, update() with the eye in AU and the source
 * it is inside, if any, then place it with nearPass() or flight().
 */
export function createDebris( { quality = 1 } = {} ) {

	const scene = new THREE.Scene();
	const root = new THREE.Group(); // eye at the origin
	const frame = new THREE.Group(); // the source's frame, at the eye's cell corner
	root.add( frame );
	scene.add( root );
	root.name = 'Debris up close';
	const camera = new THREE.PerspectiveCamera( 50, 1, 0.3, 400000 );
	const light = uniform( new THREE.Vector3( 1, 0, 0 ) ), sunlight = uniform( new THREE.Color() ), scattered = uniform( new THREE.Color() );
	const toStar = new THREE.Vector3( 1, 0, 0 );
	const dark = new THREE.Color( 0.03, 0.04, 0.055 );
	const shapes = [ 0, 1, 2, 3 ].map( i => rockGeometry( 9100 + i * 37, 2, { craters: 4, roughness: 0.38 } ) );
	const capacity = quality > 0.6 ? 3600 : 1500;
	const local = new THREE.Vector3(), inverse = new THREE.Quaternion(), matrix = new THREE.Matrix4();
	const spin = new THREE.Quaternion(), axis = new THREE.Vector3(), place = new THREE.Vector3(), size = new THREE.Vector3();
	let meshes = [], sourceKey = '', cellKey = '', active = false;
	const corner = new THREE.Vector3();

	function clearMeshes() {

		for ( const mesh of meshes ) {

			mesh.removeFromParent();
			mesh.material.dispose();
			mesh.dispose();

		}

		meshes = [];

	}

	// One instanced batch per colour and shape.
	function build( source ) {

		clearMeshes();
		source.palette.forEach( ( rgb, p ) => shapes.forEach( ( shape, s ) => {

			const mesh = new THREE.InstancedMesh( shape, rockMaterial( new THREE.Color().setRGB( ...rgb ), light, sunlight, true, scattered ), capacity );
			mesh.count = 0;
			mesh.frustumCulled = false;
			mesh.raycast = () => {};
			mesh.batch = p * shapes.length + s;
			frame.add( mesh );
			meshes.push( mesh );

		} ) );

	}

	function fill( source ) {

		const { bodies, corner: at, key } = debrisCells( source, local );
		cellKey = key;
		corner.set( at.x, at.y, at.z );
		for ( const mesh of meshes ) mesh.count = 0;
		for ( const [ pick, x, y, z, radius, seed ] of bodies ) {

			const mesh = meshes[ pick * shapes.length + seed % shapes.length ];
			if ( ! mesh || mesh.count >= capacity ) continue;
			const random = stream( seed );
			axis.set( random() - 0.5, random() - 0.5, random() - 0.5 ).normalize();
			spin.setFromAxisAngle( axis, random() * 6.283 );
			matrix.compose( place.set( x, y, z ), spin, size.setScalar( radius ) );
			mesh.setMatrixAt( mesh.count ++, matrix );

		}

		for ( const mesh of meshes ) mesh.instanceMatrix.needsUpdate = true;

	}

	return {
		scene, camera, root,
		get active() {

			return active;

		},

		/**
		 * eye: the camera in AU. source: from ringSource or beltSource, with
		 * origin (AU) and quaternion placing its frame, or null. star: the
		 * star's position in AU. shade: 0 to 1, how much of the star is
		 * unshadowed.
		 */
		update( eye, source, { star, irradiance, luminosity, shade = 1 } ) {

			if ( source ) {

				local.subVectors( eye, source.origin ).multiplyScalar( AU_M ).applyQuaternion( inverse.copy( source.quaternion ).invert() );
				if ( ! source.inside( local ) ) source = null;

			}

			active = !! source;
			root.visible = active;
			if ( ! active ) return false;
			if ( source.key !== sourceKey ) {

				sourceKey = source.key;
				cellKey = '';
				build( source );

			}

			const { cell, flat } = source;
			const key = Math.floor( local.x / cell ) + ',' + Math.floor( local.z / cell ) + ',' + ( flat ? 0 : Math.floor( local.y / cell ) );
			if ( key !== cellKey ) fill( source );
			// The cell corner, from the eye, turned into the galaxy's axes.
			frame.quaternion.copy( source.quaternion );
			frame.position.subVectors( corner, local ).applyQuaternion( source.quaternion );
			toStar.subVectors( star, eye ).normalize();
			const d = Math.max( 1e-6, star.distanceTo( eye ) );
			sunlight.value.copy( irradiance ).multiplyScalar( clamp( ( luminosity / ( d * d ) ) ** 0.16, 0.4, 2 ) * ( 0.06 + 0.94 * shade ) );
			// A ring is lit from all round by sunlight off its other chunks.
			scattered.value.copy( sunlight.value ).multiplyScalar( source.glow ?? 0 ).add( dark );
			return true;

		},

		/** Draw in its own pass, behind nothing nearer. view: the orbital camera. */
		nearPass( view ) {

			if ( root.parent !== scene ) scene.add( root );
			root.position.set( 0, 0, 0 );
			root.quaternion.identity();
			root.scale.setScalar( 1 );
			camera.quaternion.copy( view.quaternion );
			camera.fov = view.fov;
			camera.aspect = view.aspect;
			camera.zoom = view.zoom;
			camera.updateProjectionMatrix();
			light.value.copy( toStar );

		},

		/**
		 * Draw inside a flight's own scene, among the ship and the planet.
		 * at: the flight camera's position there. turn: from the galaxy's axes
		 * to the flight's. metres: flight units per metre.
		 */
		flight( target, at, turn, metres = 1 ) {

			if ( root.parent !== target ) target.add( root );
			root.position.copy( at );
			root.quaternion.copy( turn );
			root.scale.setScalar( metres );
			light.value.copy( toStar ).applyQuaternion( turn );

		},

		dispose() {

			clearMeshes();
			for ( const shape of shapes ) shape.dispose();
			root.removeFromParent();

		}

	};

}
