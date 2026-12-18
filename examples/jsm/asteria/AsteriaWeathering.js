// What weathering looks like on the ground of a dry world: beds of rock in
// bands of colour wherever a slope cuts through them.
//
// Original implementation. Every band averages out to nothing, and each one
// fades before a pixel spans it, so distant ground keeps its mean colour.
import { attribute, cameraPosition, cos, dot, float, floor, fract, fwidth, normalLocal, positionWorld, sin, smoothstep, vec2, vec3 } from 'three/tsl';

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

// Stripes down the fall line, from cells about size metres across, each with
// its own phase. The four nearest cells blend, so the stripes follow every
// pixel's own fall line without warping, and wander instead of running in
// ranks. Averages to nothing. place is in metres, across a unit vector.
function streaks( place, across, size ) {

	const cell = floor( place.div( size ) ).toVar(), f = fract( place.div( size ) ).toVar();
	const hash = ( c, k ) => fract( sin( dot( c, vec2( 127.1 + k, 311.7 - k ) ) ).mul( 43758.5453 ) );
	let sum = float( 0 );
	for ( let n = 0; n < 4; n ++ ) {

		const c = cell.add( vec2( n & 1, n >> 1 ) );
		const w = ( n & 1 ? f.x : f.x.oneMinus() ).mul( n >> 1 ? f.y : f.y.oneMinus() );
		const offset = place.sub( c.add( vec2( hash( c, 0 ), hash( c, 9 ) ) ).mul( size ) );
		sum = sum.add( cos( dot( offset, across ).div( size ).add( hash( c, 4 ) ).mul( 6.2832 ) ).mul( w ) );

	}

	return sum;

}

/**
 * Share of snow or frost on a pixel. cover is the drifted cover the mesh
 * carries, grain the material's own speckle, already faded by distance as
 * close falls, and lean one minus the cosine of the slope. On slopes the
 * frost runs in streaks down the fall line, filling the chutes and leaving
 * the ribs between them bare. As each pattern fades with distance the edge
 * widens by as much, so a distant pixel shows the mean of the pattern it
 * stands for, not a hard line painted where its threshold falls.
 *
 * place is metres across the ground, normal the pixel's normal, east and
 * south the ground axes laid flat, pixel the metres under one pixel.
 */
// Where the cover turns to snow near the eye, and how far its edge widens
// once the patches are too fine for the rings to carry.
export const EDGE = [ 0.43, 0.49 ], FAR = 0.39;

export function frost( { cover, grain, close, lean, place, normal, east, south, pixel } ) {

	const fall = vec2( normal.dot( east ), normal.dot( south ) ).toVar();
	const across = vec2( fall.y.negate(), fall.x ).div( fall.length().max( 1e-4 ) );
	const slope = smoothstep( 0.04, 0.22, lean );
	const fine = smoothstep( 1.5, 4, pixel ).oneMinus(), broad = smoothstep( 6, 16, pixel ).oneMinus();
	const runs = streaks( place, across, 7 ).mul( fine.mul( 0.16 ) ).add( streaks( place, across, 29 ).mul( broad.mul( 0.2 ) ) ).mul( slope );
	// Near the eye the snow is there or not: its patches come from the cover,
	// which wanders with noise fixed to the planet on rings fine enough to
	// carry it. A wide partial share would let the snow and the ground under
	// it interlock by their textures, which repeat every few metres and draw
	// a regular net. Farther off, where the rings are too coarse for that
	// noise (about 600 m), the edge widens by as much as the noise spread it,
	// so the distant colour is still the average of the near patches.
	const away = positionWorld.xz.sub( cameraPosition.xz ).length();
	const spread = float( 600 ).div( away.max( 1 ) ).min( 1 ).oneMinus().mul( FAR ).add( close.oneMinus().mul( 0.05 ) )
		.add( fine.oneMinus().mul( 0.08 ).add( broad.oneMinus().mul( 0.1 ) ).mul( slope ) );
	return smoothstep( spread.negate().add( EDGE[ 0 ] ), spread.add( EDGE[ 1 ] ), cover.add( grain.mul( 0.2 ) ).add( runs ) ).mul( smoothstep( 0.2, 0.34, lean ).oneMinus() );

}
