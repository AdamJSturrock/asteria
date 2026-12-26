// A local ray march through a star-forming region. Every nursery shares one
// small periodic field. Rotate, stretch and translate the field with its parent,
// so a fly-through and a six-face planetary sky capture see the same clouds.
import * as THREE from 'three/webgpu';
import { attribute, positionGeometry, sampler, screenCoordinate, texture, texture3D, uniform, varying, wgslFn } from 'three/tsl';
import { addPeriodicOctave } from './AsteriaNoise.js';

function nurseryNoise( random ) {

	const n = 32;
	const data = new Uint8Array( n ** 3 * 4 );
	const channel = new Float32Array( n ** 3 );
	for ( let c = 0; c < 4; c ++ ) {

		channel.fill( 0 );
		for ( const cells of [ 4, 8, 16, 32 ] ) addPeriodicOctave( channel, n, cells, ( 4 / cells ) ** 0.62, random );
		for ( let i = 0; i < channel.length; i ++ ) data[ i * 4 + c ] = THREE.MathUtils.clamp( 128 + 177 * channel[ i ], 0, 255 );

	}

	const map = new THREE.Data3DTexture( data, n, n, n );
	map.minFilter = map.magFilter = THREE.LinearFilter;
	map.wrapS = map.wrapT = map.wrapR = THREE.RepeatWrapping;
	map.needsUpdate = true;
	return map;

}

const march = wgslFn( `
fn nursery( eye: vec3f, hull: vec3f, info: vec4f, pixel: vec2f, visibility: f32, ir: f32,
	quality: f32, field: texture_3d<f32>, fieldSampler: sampler, detail: texture_2d<f32>, detailSampler: sampler ) -> vec4f {

	// Analytic chord through the unit ball. March only the segment in front
	// of the eye, including when the eye has crossed the near surface.
	let dir = normalize( hull - eye );
	let halfway = -dot( eye, dir );
	let closest = eye + dir * halfway;
	let halfChord = sqrt( max( 0.0, 1.0 - dot( closest, closest ) ) );
	let start = max( 0.0, halfway - halfChord );
	let span = halfway + halfChord - start;
	if ( span <= 0.0 ) { return vec4f( 0.0 ); }

	let seed = info.x;
	let offset = vec3f( seed * 4.81, seed * 1.37, seed * 9.7 );
	let light = vec3f( seed * 0.46 - 0.23, 0.1, -0.09 );
	let hot = mix( vec3f( 1.0, 0.004, 0.015 ), vec3f( 1.0, 0.022, 0.072 ), seed );
	let cool = mix( vec3f( 0.27, 0.17, 0.84 ), vec3f( 0.21, 0.25, 1.0 ), seed );
	// A fractional budget avoids a step change in every sample location
	// as the frame-time controller adjusts quality. Both ends fade to zero.
	let budget = 24.0 + 36.0 * quality;
	let steps = i32( ceil( budget ) );
	let ds = span / budget;
	// A fixed substep offset breaks up regular slices without temporal noise.
	let jitter = fract( 52.982 * fract( dot( pixel, vec2f( 0.06711056, 0.00583715 ) ) ) );
	var p = eye + dir * ( start + ds * ( 0.45 + 0.1 * jitter ) );
	var remaining = 1.0;
	var radiance = vec3f( 0.0 );
	for ( var i = 0; i < steps; i ++ ) {
		// A broad curl folds the long dust ribbons. The same two-dimensional
		// field as the distant sheets adds fine ripples along the folds.
		let q = p * vec3f( 0.72, 0.38, 0.49 ) + offset;
		let curl = textureSampleLevel( field, fieldSampler, q, 0 ).rgb - 0.5;
		let seam = q.xy + vec2f( 0.14, -0.064 ) * q.z + curl.gb * 0.086;
		let fibre = textureSampleLevel( detail, detailSampler, seam * 1.05, 0.8 ).r - 0.5;
		let twist = textureSampleLevel( detail, detailSampler, seam.yx * 2.45 + 0.16 * fibre, 1.3 ).r - 0.5;
		let fold = q + 0.119 * curl + ( 0.093 * fibre + 0.042 * twist );
		let ridge = textureSampleLevel( field, fieldSampler, fold.yzx * 2.27, 0 );
		let lace = textureSampleLevel( field, fieldSampler, fold.zxy * 7.91 + ridge.rgb * 0.125, 0 ).a;
		let grain = curl.r + 0.53 * ( ridge.r - 0.5 ) + 0.31 * ( lace - 0.5 ) + 0.27 * twist + 0.27 * fibre;
		let edge = 1.0 - smoothstep( 0.29, 0.96, dot( p, p ) );
		let d = length( p - light );
		// Ionised gas outlines the illuminated face of a cold dust bank.
		// In the infrared the column is more transparent and the warm
		// condensations themselves are bright.
		let front = grain - 0.21 - 0.35 * ( 1.0 - smoothstep( 0.1, 0.44, d ) );
		let dust = smoothstep( -0.016, 0.05, front );
		let rim = 1.0 - smoothstep( 0.0, 0.083, abs( front + 0.02 ) );
		let gas = smoothstep( -0.33, 0.16, grain + 0.32 * curl.g );
		let star = 0.091 / ( 0.002 + d * d );
		let warm = hot * rim * ( 0.34 + ridge.b * 9.1 ) * smoothstep( 0.02, 0.37, curl.g + fibre );
		let glow = cool * gas * ( 0.24 + 0.95 * ridge.g ) + vec3f( 1.0, 0.72, 0.96 ) * ( 0.23 + gas * lace * 1.3 ) * star;
		let visible = ( warm + glow ) * ( 1.0 - dust );
		let thermal = vec3f( 1.0, 0.15, 0.043 ) * ( 0.12 * gas + ( dust + rim ) * ridge.g * ridge.g * 1.4 )
			+ vec3f( 1.0, 0.74, 0.36 ) * star * ( 0.15 + gas * lace );
		let weight = edge * ds * min( 1.0, budget - f32( i ) );
		radiance += remaining * weight * mix( visible, thermal, ir );
		remaining *= exp( -weight * ( 11.0 * dust + 0.42 * gas ) * ( 1.0 - 0.88 * ir ) );
		if ( remaining < 0.012 ) { break; }
		p += dir * ds;
	}

	let blend = visibility * info.y;
	return vec4f( radiance * ( blend * info.z * 16.0 ), min( 1.0, blend ) * ( 1.0 - remaining ) );
}
` );

// Project the field only for resolved H II regions. All visible volumes
// share one instanced draw. The orbital scene is composited afterwards.
export function createNurseries( { random, noiseMap, capacity, infrared, visibility } ) {

	const field = nurseryNoise( random );
	const map = texture3D( field );
	const wisps = texture( noiseMap );
	const quality = uniform( 1 );
	// The small margin keeps every face outside the analytic unit ball.
	const geometry = new THREE.IcosahedronGeometry( 1.02, 6 );
	const eyes = new THREE.InstancedBufferAttribute( new Float32Array( capacity * 3 ), 3 );
	const info = new THREE.InstancedBufferAttribute( new Float32Array( capacity * 4 ), 4 );
	geometry.setAttribute( 'aEye', eyes );
	geometry.setAttribute( 'aNursery', info );
	const material = new THREE.MeshBasicNodeMaterial( {
		transparent: true, side: THREE.BackSide, depthWrite: false, fog: false,
		blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
		blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor
	} );
	material.fragmentNode = march( {
		eye: attribute( 'aEye', 'vec3' ), hull: varying( positionGeometry ), info: attribute( 'aNursery', 'vec4' ),
		pixel: screenCoordinate.xy, visibility, ir: infrared, quality, field: map, fieldSampler: sampler( map ),
		detail: wisps, detailSampler: sampler( wisps )
	} );
	const mesh = new THREE.InstancedMesh( geometry, material, capacity );
	mesh.name = 'Star-forming regions';
	mesh.frustumCulled = false;
	mesh.visible = false;
	mesh.count = 0;
	mesh.renderOrder = 1.3;
	const nearby = [];
	const centre = new THREE.Vector3();
	const inverse = new THREE.Matrix4();

	function include( spec, matrix, cameraPosition ) {

		const distance = cameraPosition.distanceTo( centre.setFromMatrixPosition( matrix ) );
		const radius = Math.max( spec.sx, spec.sy, spec.sz );
		const blend = 1 - THREE.MathUtils.smoothstep( distance / radius, 1.8, 3.6 );
		if ( blend > 0 ) {

			spec.distance = distance;
			spec.blend = blend;
			spec.matrix.copy( matrix );
			nearby.push( spec );

		}
		return blend;

	}

	function update( cameraPosition, detail ) {

		quality.value = THREE.MathUtils.clamp( detail, 0, 1 );
		mesh.count = nearby.length;
		mesh.visible = mesh.count > 0;
		if ( ! mesh.visible ) return;
		nearby.sort( ( a, b ) => b.distance - a.distance );
		for ( let i = 0; i < nearby.length; i ++ ) {

			const s = nearby[ i ];
			const eye = centre.copy( cameraPosition ).applyMatrix4( inverse.copy( s.matrix ).invert() );
			eyes.setXYZ( i, eye.x, eye.y, eye.z );
			info.setXYZW( i, s.seedOff, s.blend, s.intensity, 0 );
			mesh.setMatrixAt( i, s.matrix );

		}
		mesh.instanceMatrix.needsUpdate = true;
		eyes.needsUpdate = info.needsUpdate = true;
		nearby.length = 0;

	}

	function dispose() {

		field.dispose();
		mesh.dispose();
		geometry.dispose();
		material.dispose();

	}

	return { mesh, include, update, dispose };

}
