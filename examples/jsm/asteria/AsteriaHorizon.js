import { AdditiveBlending, DoubleSide, Mesh, MeshBasicNodeMaterial, SphereGeometry } from 'three/webgpu';
import { asin, atan, float, fract, frontFacing, normalView, positionGeometry, positionViewDirection, smoothstep, uniform, vec3 } from 'three/tsl';

// A glass globe around the observer. Its outline keeps the same width in
// pixels at any range, and it adds light without hiding what is behind it.
function createShell( geometry, colour, { dashes = 0, lattice = 0 } ) {

	const strength = uniform( 0 ), pixels = uniform( 1 );
	const facing = normalView.dot( positionViewDirection ).abs();
	// Distance inside the silhouette in pixels, for a sphere this large.
	const inset = facing.pow2().mul( pixels ).mul( 0.5 );
	let edge = inset.div( - 1.1 ).exp();
	if ( dashes ) edge = edge.mul( smoothstep( 0.46, 0.54, fract( atan( normalView.y, normalView.x ).mul( dashes / ( 2 * Math.PI ) ) ) ) );
	let light = edge.add( inset.div( pixels.mul( - 0.045 ).sub( 2 ) ).exp().mul( dashes ? 0.05 : 0.2 ) );

	if ( lattice ) {

		const p = positionGeometry.normalize();
		const across = atan( p.z, p.x ).mul( lattice / ( 2 * Math.PI ) );
		const down = asin( p.y.clamp( - 1, 1 ) ).mul( lattice / ( 2 * Math.PI ) );
		const line = x => smoothstep( 0, 1.3, fract( x.sub( 0.5 ) ).sub( 0.5 ).abs().div( x.fwidth().max( 1e-5 ) ) ).oneMinus();
		const polar = smoothstep( 0.02, 0.4, p.y.abs().oneMinus() );
		light = light.add( line( across ).mul( polar ).max( line( down ) ).mul( frontFacing.select( float( 0.085 ), float( 0.035 ) ) ) );

	}

	const material = new MeshBasicNodeMaterial( { transparent: true, blending: AdditiveBlending, depthTest: false, depthWrite: false, side: DoubleSide } );
	material.colorNode = vec3( ...colour ).mul( light ).mul( strength );
	const mesh = new Mesh( geometry, material );
	mesh.frustumCulled = false;
	mesh.visible = false;
	mesh.renderOrder = 3;
	mesh.raycast = () => {};
	return { mesh, strength, pixels };

}

/**
 * Draw the Hubble radius and the cosmic event horizon around the origin.
 *
 * @param {Scene} scene - The scene shared with the galaxies.
 * @param {HTMLElement} labels - An element holding one label for each shell.
 * @return {Object} The per-frame update.
 */
export function createHorizons( scene, labels ) {

	const geometry = new SphereGeometry( 1, 128, 96 );
	const shells = [
		{ ...createShell( geometry, [ 1, 0.6, 0.26 ], { lattice: 24 } ), label: labels.children[ 0 ], side: 1 },
		{ ...createShell( geometry, [ 0.34, 0.95, 0.82 ], { dashes: 90 } ), label: labels.children[ 1 ], side: - 1 }
	];
	for ( const { mesh } of shells ) scene.add( mesh );

	// Radii share the camera's units. The camera looks at the observer from
	// outside, so both outlines are circles about the projected origin.
	function update( camera, canvas, strength, event, hubble, texts ) {

		const distance = camera.position.length();
		const focal = innerHeight * 0.5 * camera.projectionMatrix.elements[ 5 ];
		const radii = [ event, hubble ];
		// The two surfaces meet in the far future. Keep the one that matters.
		const apart = Math.min( 1, Math.max( 0, ( event / hubble - 1.015 ) / 0.03 ) );
		const centre = shells[ 0 ].mesh.position.clone().project( camera );
		let rim = 0;
		for ( let i = 0; i < shells.length; i ++ ) {

			const { mesh, label, pixels, side } = shells[ i ];
			const radius = radii[ i ];
			const shown = strength * ( i ? apart : 1 );
			shells[ i ].strength.value = shown * ( i ? 0.5 : 0.8 );
			mesh.visible = shown > 0;
			mesh.scale.setScalar( radius );
			const outline = distance > radius ? focal * radius / Math.sqrt( distance * distance - radius * radius ) : 1e5;
			pixels.value = outline * canvas.height / innerHeight;

			// Keep both labels clear of the larger outline.
			rim = Math.max( rim, outline );
			const narrow = innerWidth < 720;
			const x = ( centre.x + 1 ) * 0.5 * innerWidth + ( narrow ? 0 : side * ( rim * 0.94 + 10 ) );
			const y = ( 1 - centre.y ) * 0.5 * innerHeight - ( narrow ? side * ( rim + 16 ) : rim * 0.342 );
			const fits = shown > 0.5 && centre.z >= 0 && centre.z <= 1 && outline > 34 && x > 0 && x < innerWidth && y > 0 && y < innerHeight;
			label.style.visibility = fits ? 'visible' : 'hidden';
			if ( ! fits ) continue;
			if ( label.firstElementChild.textContent !== texts[ i ] ) label.firstElementChild.textContent = texts[ i ];
			label.style.transform = `translate(${ x.toFixed( 1 ) }px,${ y.toFixed( 1 ) }px) translate(${ narrow ? '-50%' : side < 0 ? '-100%' : '0' },-50%)`;

		}

	}

	return { update };

}
