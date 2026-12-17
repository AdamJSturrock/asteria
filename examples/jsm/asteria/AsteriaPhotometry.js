import {
	AdditiveBlending, BufferAttribute, BufferGeometry, Color, CustomBlending, DynamicDrawUsage,
	MathUtils, Mesh, MeshBasicNodeMaterial, OneFactor, SrcAlphaFactor, Vector3, ZeroFactor
} from 'three/webgpu';
import { attribute, positionGeometry, uniform, uv, vec4 } from 'three/tsl';

const { clamp, smoothstep } = MathUtils;

// Add light without painting the sprite's rectangle into the system pass's
// coverage channel. The star field is composited behind that pass later.
function addLight( material ) {

	material.blending = CustomBlending;
	material.blendSrc = SrcAlphaFactor;
	material.blendDst = OneFactor;
	material.blendSrcAlpha = ZeroFactor;
	material.blendDstAlpha = OneFactor;

}

// A single batch of screen-space quads. The Gaussian stays wide enough to
// sample even when the geometric disc falls between all the pixel centres.
function createSpots( capacity ) {

	const geometry = new BufferGeometry();
	const positions = new BufferAttribute( new Float32Array( capacity * 18 ), 3 ).setUsage( DynamicDrawUsage );
	const colours = new BufferAttribute( new Float32Array( capacity * 18 ), 3 ).setUsage( DynamicDrawUsage );
	const corners = new BufferAttribute( new Float32Array( capacity * 12 ), 2 );
	for ( let i = 0; i < capacity; i ++ ) corners.array.set( [ - 1, - 1, 1, - 1, 1, 1, - 1, - 1, 1, 1, - 1, 1 ], i * 12 );
	geometry.setAttribute( 'position', positions );
	geometry.setAttribute( 'energy', colours );
	geometry.setAttribute( 'uv', corners );
	const material = new MeshBasicNodeMaterial( { transparent: true, depthTest: false, depthWrite: false } );
	addLight( material );
	material.vertexNode = vec4( positionGeometry.xy, 0, 1 );
	material.fragmentNode = vec4( attribute( 'energy', 'vec3' ).mul( uv().dot( uv() ).mul( - 8 ).exp() ), 1 );
	const mesh = new Mesh( geometry, material );
	mesh.frustumCulled = false;
	mesh.renderOrder = 2;
	mesh.raycast = () => {};

	function draw( start, item, peak, extent, width, height ) {

		const { screen, tint } = item;
		for ( let k = start; k < start + 6; k ++ ) {

			positions.setXY( k, screen.x + corners.getX( k ) * extent / width, screen.y + corners.getY( k ) * extent / height );
			colours.setXYZ( k, tint.r * peak, tint.g * peak, tint.b * peak );

		}

	}

	function finish( count ) {

		mesh.visible = count > 0;
		geometry.setDrawRange( 0, count );
		if ( count > 0 ) positions.needsUpdate = colours.needsUpdate = true;

	}

	return { mesh, draw, finish };

}

function source( target, mesh, tint, reflectance, corona = null ) {

	// A sphere and its rings, atmosphere or corona share the same crossfade.
	const alpha = uniform( 0 );
	mesh.material.transparent = true;
	mesh.material.opacityNode = alpha;
	for ( const child of mesh.children ) {

		const mat = child.material;
		if ( mat.blending === AdditiveBlending ) addLight( mat );
		mat.opacityNode = mat.opacityNode ? mat.opacityNode.mul( alpha ) : alpha;

	}

	if ( corona ) {

		addLight( corona.material );
		corona.material.opacityNode = alpha;

	}

	return {
		target, mesh, tint, reflectance, alpha, corona,
		ray: new Vector3(), screen: new Vector3(), distance: 0, pixels: 0, coverage: 0, visible: false
	};

}

// Test the ray to the centre before spreading light over neighbouring pixels.
// A depth test on the quad would let the wings of an eclipsed star leak through.
function transmission( item, items, focal ) {

	let factor = 1;
	for ( let i = 0; i < items.length; i ++ ) {

		const other = items[ i ];
		if ( other.distance >= item.distance || other.ray.dot( item.ray ) <= 0 ) continue;
		const chord = other.ray.distanceToSquared( item.ray );
		const separation = Math.sqrt( chord * ( 1 - 0.25 * chord ) );
		const limb = separation - other.mesh.scale.x / other.distance;
		if ( limb <= 0 ) return 0;
		factor = Math.min( factor, smoothstep( limb * focal, 0, Math.min( 1, other.pixels ) ) );

	}

	return factor;

}

/**
 * Resolve local lights into their physical meshes as their images grow.
 * The camera and all sources share an unrotated, star-centred frame in AU.
 *
 * @param {Object} system - The star, its group and the bodies in the system.
 * @return {Object} The per-frame update and picking functions.
 */
export function createPhotometry( system ) {

	const { group, star, sunMesh, corona, binary, bodies } = system;
	const primary = star.radius ** 2 * ( star.temperature / 5772 ) ** 4;
	const secondary = binary ? primary * binary.ratio ** 3.5 : 0;
	const items = [ source( star, sunMesh, system.suns?.[ 0 ].tint ?? new Color( star.color ), primary, corona ) ];
	if ( binary ) items.push( source( binary, binary.mesh, system.suns?.[ 1 ].tint ?? new Color( 0xffc68a ), secondary, binary.corona ) );
	for ( const body of bodies ) {

		const planet = body.planet;
		const tint = new Color( planet.color ).lerp( new Color( 0xffffff ), 0.52 );
		items.push( source( body, body.mesh, tint, planet.albedo ) );
		for ( const moon of body.moons ) items.push( source( moon, moon.mesh, new Color( 0xe2dfda ), 0.12 ) );

	}

	const spots = createSpots( items.length );
	group.add( spots.mesh );
	const axis = new Vector3();
	const light = new Vector3();
	const pointer = new Vector3();
	let view, width, height, exposure = 1;

	// Lambert sphere phase integral. Evaluate each star separately so the
	// two phase angles of a circumbinary system can differ.
	function incident( item, source, luminosity ) {

		light.subVectors( source.position, item.mesh.position );
		const irradiance = luminosity / Math.max( light.lengthSq(), 1e-30 );
		const cosine = clamp( - light.normalize().dot( item.ray ), - 1, 1 );
		const phase = ( Math.sqrt( 1 - cosine * cosine ) + ( Math.PI - Math.acos( cosine ) ) * cosine ) / Math.PI;
		return irradiance * Math.max( phase, 0 );

	}

	function update( camera, renderer, weight = 1, dt = 0 ) {

		view = camera;
		const canvas = renderer.domElement;
		width = canvas.clientWidth || canvas.width;
		height = canvas.clientHeight || canvas.height;
		const focal = canvas.height * camera.projectionMatrix.elements[ 5 ] * 0.5;
		camera.updateMatrixWorld();
		camera.getWorldDirection( axis );
		for ( let i = 0; i < items.length; i ++ ) {

			const item = items[ i ];
			const { mesh, ray, screen } = item;
			const radius = mesh.scale.x;
			ray.subVectors( mesh.position, camera.position );
			const depth = ray.dot( axis );
			item.distance = Math.max( ray.length(), 1e-20 );
			ray.multiplyScalar( 1 / item.distance );
			item.pixels = radius * focal / Math.max( depth, camera.near );
			screen.copy( mesh.position ).project( camera );
			// Fade radiance, never radius or orbital distance.
			item.coverage = smoothstep( item.pixels, 0.85, 3.3 );
			item.alpha.value = item.coverage * weight;
			mesh.visible = item.alpha.value > 0;
			if ( item.corona ) item.corona.visible = mesh.visible;
			item.visible = weight > 0 && depth > camera.near && depth < camera.far;

		}

		let glare = 0;
		let count = 0;
		for ( let i = 0; i < items.length; i ++ ) {

			const item = items[ i ];
			if ( ! item.visible ) continue;
			const { mesh, pixels, screen, distance, reflectance } = item;
			const edge = Math.max( ( Math.abs( screen.x ) - 1 ) * canvas.width, ( Math.abs( screen.y ) - 1 ) * canvas.height ) * 0.5;
			if ( edge > pixels + 16 ) continue;
			const through = transmission( item, items, focal );
			item.visible = through > 0;
			const inFrame = 1 - smoothstep( edge / canvas.height, - 0.1, 0.05 );
			const angle = mesh.scale.x / distance;
			let flux;
			if ( item.corona ) {

				flux = reflectance / ( distance * distance );
				glare += inFrame * through * Math.sqrt( flux ) * 5;

			} else {

				let illumination = incident( item, sunMesh, primary );
				if ( binary ) illumination += incident( item, binary.mesh, secondary );
				flux = angle * angle * reflectance * illumination;
				glare += inFrame * through * Math.sqrt( flux ) * 12;

			}

			const unresolved = through * weight * ( 1 - item.coverage );
			if ( unresolved === 0 ) continue;

			// Match the second moment of a uniform disc blurred by a pixel PSF.
			// Divide by its integral so the spread itself cannot create light.
			const variance = 0.74 + 0.25 * pixels * pixels;
			// Compress the range of fluxes relative to the Sun at 1 AU.
			// The soft toe is about 36 magnitudes below the Sun.
			const response = Math.log1p( flux * 2e14 ) * ( item.corona ? 1.4 : 0.39 * exposure );
			const peak = unresolved * response / ( 2 * Math.PI * variance );
			if ( peak < 0.00001 ) {

				item.visible = mesh.visible;
				continue;

			}

			spots.draw( count, item, peak, 8 * Math.sqrt( variance ), canvas.width, canvas.height );
			count += 6;

		}

		spots.finish( count );
		const desired = 0.18 + 0.82 / ( 1 + weight * glare );
		exposure = MathUtils.damp( exposure, desired, desired < exposure ? 6 : 2, dt );
		return exposure;

	}

	function pick( ndc, tolerance = 7 ) {

		if ( ! view ) return null;
		pointer.set( ndc.x, ndc.y, 0.5 ).unproject( view ).sub( view.position ).normalize();
		let hit = null;
		let nearest = Infinity;
		let error = tolerance;
		for ( let i = 0; i < items.length; i ++ ) {

			const item = items[ i ];
			const cosine = pointer.dot( item.ray );
			if ( cosine <= 0 ) continue;
			const chord = pointer.distanceToSquared( item.ray );
			const range = item.distance;
			const discriminant = item.mesh.scale.x ** 2 - range * range * chord * ( 1 - 0.25 * chord );
			// A transit can put a subpixel moon directly in front of a resolved
			// planet. Honour the nearer intersection even during the point fade.
			if ( ( item.mesh.visible || item.visible ) && discriminant >= 0 ) {

				const entry = range * cosine - Math.sqrt( discriminant );
				if ( entry < nearest ) {

					hit = item.target;
					nearest = entry;

				}

			} else if ( item.visible && nearest === Infinity ) {

				const delta = Math.hypot( ( item.screen.x - ndc.x ) * width, ( item.screen.y - ndc.y ) * height ) * 0.5;
				if ( delta < error ) {

					error = delta;
					hit = item.target;

				}

			}

		}

		return hit;

	}

	return { update, pick };

}
