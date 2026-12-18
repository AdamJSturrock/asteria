// What weathering looks like on the ground of a dry world: beds of rock in
// bands of colour wherever a slope cuts through them.
//
// Original implementation. Every band averages out to nothing, and each one
// fades before a pixel spans it, so distant ground keeps its mean colour.
import { attribute, float, fwidth, normalLocal, positionWorld, sin, smoothstep, vec3 } from 'three/tsl';

/**
 * Bands of darker and paler rock by height above the sea, on steep ground.
 * wear comes from AsteriaWear.js; its beds set how strongly the rock is
 * layered. Multiplies the material's colour in place.
 */
export function applyStrata( material, radius, wear, seed ) {

	if ( ! ( wear?.beds > 0 ) ) return;
	const height = attribute( 'elevation', 'float' );
	// Metres of height under one pixel. A band thinner than that is not drawn.
	const pixel = fwidth( height ).max( 0.001 );
	const up = positionWorld.add( vec3( 0, radius, 0 ) ).normalize();
	const lean = normalLocal.normalize().dot( up ).oneMinus();
	const phase = ( seed % 997 ) * 0.37;
	// Thick formations, then beds, then laminae, each wavering in thickness.
	const band = ( metres, gain ) => {

		const h = height.div( metres ).add( phase );
		return sin( h.mul( 6.2832 ).add( sin( h.mul( 1.37 ) ).mul( 1.9 ) ) ).mul( gain ).mul( smoothstep( 0.18, 0.5, pixel.div( metres ) ).oneMinus() );

	};

	const layers = band( 46, 0.16 ).add( band( 8.3, 0.12 ) ).add( band( 2.1, 0.07 ) );
	const steep = smoothstep( 0.12, 0.42, lean ).mul( wear.beds );
	// Darker beds run redder, as iron stains them.
	const tone = vec3( 1 ).add( vec3( 1, 1.12, 1.3 ).mul( layers ).mul( steep ) );
	material.colorNode = material.colorNode.mul( tone.max( float( 0.5 ) ) );

}
