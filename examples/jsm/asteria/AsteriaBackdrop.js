// The galaxy behind a planet, photographed once, and the frame that the
// planet, the ground and the ship share in front of it.
import * as THREE from 'three/webgpu';
import { cubeTexture, luminance, screenUV, smoothstep, texture, toneMappingExposure, uniform, vec3, vec4 } from 'three/tsl';
import { bloom } from '../tsl/display/BloomNode.js';

/**
 * Inside a planetary system the stars are so far away that moving between
 * planets shifts none of them by a pixel. Draw them into the six faces of a
 * cube, one face per frame, then look the picture up for as long as the
 * visit lasts. Redrawing them took two thirds of every frame.
 *
 * prepare( camera, size ) must set up the galaxy's own level of detail for a
 * view of that many pixels.
 */
export function createBackdrop( { renderer, scene, prepare } ) {

	// Close to the sharpness of a 1200-pixel view.
	const size = innerWidth < 800 ? 768 : 1536;
	let target = null, eye = null, face = 6, key = null;
	const brightness = uniform( 1 );
	// Columns turn a point on screen into a ray from the eye.
	const lens = uniform( new THREE.Matrix3() );
	const rotation = new THREE.Matrix4();
	const spinMatrix = new THREE.Matrix4();
	const ndc = screenUV.mul( 2 ).sub( 1 );
	const ray = lens.mul( vec3( ndc.x, ndc.y.negate(), 1 ) );
	const picture = cubeTexture( new THREE.CubeTexture(), ray );

	function begin( next ) {

		if ( ! target ) {

			target = new THREE.CubeRenderTarget( size, {
				type: THREE.HalfFloatType,
				magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: true
			} );
			eye = new THREE.CubeCamera( 0.01, 1000, target );
			eye.coordinateSystem = renderer.coordinateSystem;
			eye.updateCoordinateSystem();
			// Cube cameras flip their picture with a negative lens angle, which
			// the galaxy takes for a negative size. Roll them half a turn instead.
			for ( const view of eye.children ) {

				view.fov = 90;
				view.rotateZ( Math.PI );

			}

			picture.value = target.texture;

		}

		key = next;
		face = 0;

	}

	// Photograph one face. The live sky stays on screen until all six exist.
	function expose( camera ) {

		const lensOf = eye.children[ face ];
		eye.position.copy( camera.position );
		eye.updateMatrixWorld( true );
		lensOf.near = camera.near;
		lensOf.far = camera.far;
		lensOf.updateProjectionMatrix();
		const state = { target: renderer.getRenderTarget(), face: renderer.getActiveCubeFace(), clear: renderer.autoClear };
		renderer.autoClear = true;
		try {

			prepare( lensOf, size );
			renderer.setRenderTarget( target, face );
			renderer.render( scene, lensOf );

		} finally {

			renderer.setRenderTarget( state.target, state.face );
			renderer.autoClear = state.clear;

		}

		face ++;

	}

	return {
		picture: picture.rgb.mul( brightness ), brightness, focal: size / 2, get target() {

			return target;

		},
		/** True once the photograph matches this place and these settings. */
		update( camera, next ) {

			if ( next !== key ) begin( next );
			if ( face < 6 ) expose( camera );
			return face === 6;

		},
		aim( camera, spin = 0 ) {

			const { elements: p } = camera.projectionMatrix;
			rotation.extractRotation( camera.matrixWorld );
			if ( spin ) rotation.premultiply( spinMatrix.makeRotationY( - spin ) );
			lens.value.setFromMatrix4( rotation );
			const { elements: e } = lens.value;
			for ( let i = 0; i < 3; i ++ ) {

				e[ i ] /= p[ 0 ];
				e[ i + 3 ] /= p[ 5 ];
				e[ i + 6 ] *= - 1;

			}

		},
		invalidate() {

			key = null;
			face = 6;

		}
	};

}

/**
 * What glows in a frame. A faint star should sparkle, but a sunlit planet is
 * brighter than most stars and must stay crisp in front of them. Only what
 * truly shines does so through its own glow: suns, lava, engines, glints.
 *
 * solid is how much of the sky something covers at this pixel, and starlight
 * how far the stars themselves take part.
 */
export function shining( frame, solid, starlight = 1 ) {

	// Judge brightness as the eye is adapted, not by the raw light.
	const bright = smoothstep( 1.25, 1.6, luminance( frame.rgb ).mul( toneMappingExposure ) );
	return vec4( frame.rgb.mul( solid.oneMinus().clamp( 0, 1 ).mul( starlight ).max( bright ) ), 1 );

}

/**
 * One high dynamic range frame for the sky, the ground and the ship, with
 * smooth edges on all of them. Glow and the display curve are applied once,
 * at the end, so nothing changes look where one of them hands over.
 */
export function createStage( renderer ) {

	const target = new THREE.RenderTarget( 4, 4, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true } );
	target.texture.name = 'Flight frame';
	const size = new THREE.Vector2();
	const source = texture( target.texture );
	const starlight = uniform( 1 );
	// Everything drawn in front of the stars covers them in the alpha channel.
	const glow = bloom( shining( source, source.a, starlight ), 0.52, 0.52, 0.28 );
	const screen = new THREE.QuadMesh( new THREE.MeshBasicNodeMaterial() );
	screen.material.fragmentNode = vec4( source.rgb.add( glow.rgb ), 1 );
	screen.material.name = 'Flight frame';
	let open = false;

	return {
		// The live galaxy still brings its own glow. Set while it is drawn.
		live: false, target, glow,
		get open() {

			return open;

		},
		begin() {

			renderer.getDrawingBufferSize( size );
			if ( target.width !== size.x || target.height !== size.y ) target.setSize( size.x, size.y );
			renderer.setRenderTarget( target );
			renderer.autoClear = true;
			renderer.clear();
			open = true;

		},
		// space: 1 among the stars, 0 near the ground. A daytime sky is bright
		// all over and must not glow as a star does.
		end( space = 1 ) {

			if ( ! open ) return;
			open = false;
			glow.strength.value = this.live ? 0.2 * ( 1 - space ) : 0.2 + 0.32 * space;
			starlight.value = space;
			renderer.setRenderTarget( null );
			renderer.autoClear = true;
			screen.render( renderer );

		}
	};

}
