// Wet sand, asymmetric swash run-up, capillary wicking and porosity glaze for
// ocean shores on spherical planets.
// Adapted from gelatin-ultra-water-native, MIT, Copyright (c) 2026 Humpalumps.
import {
	attribute, cameraPosition, cos, float, fwidth, mix, normalLocal, positionWorld, select, sin,
	smoothstep, texture, transformNormalToView, vec2, vec3
} from 'three/tsl';

const HALF_PI = Math.PI * 0.5;
const TWO_PI = Math.PI * 2;

export const SWASH_UPRUSH_FRACTION = 0.3;
export const SWASH_OMEGA = 1.15;
export const SWASH_DRY_TAU = 5.0;
export const DRY_SAND_ROUGHNESS = 0.81;
export const DAMP_SAND_ROUGHNESS = 0.40;
export const GLAZE_SAND_ROUGHNESS = 0.113;
export const SUBMERGED_ROUGHNESS = 0.69;

const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const smooth = ( a, b, x ) => {

	const t = clamp01( ( x - a ) / ( b - a ) );
	return t * t * ( 3 - 2 * t );

};

const lerp = ( a, b, t ) => a + ( b - a ) * t;

// Asymmetric swash cycle: 30% rapid uprush, 70% slow drain back.
// Adapted from gelatin-ultra-water-native (src/water/waterWgsl.js:162-164).
export function swashLevel( s ) {

	const f = s - Math.floor( s );
	if ( f < SWASH_UPRUSH_FRACTION ) return Math.sin( ( f / SWASH_UPRUSH_FRACTION ) * HALF_PI );
	return Math.cos( ( ( f - SWASH_UPRUSH_FRACTION ) / ( 1 - SWASH_UPRUSH_FRACTION ) ) * HALF_PI );

}

// Cycle phase at which the retreating sheet passes elevation h on a beach of max run-up reach.
// Adapted from gelatin-ultra-water-native (src/scene/terrain.js:1120).
export function swashPassPhase( height, reach ) {

	if ( reach <= 1e-4 ) return 1;
	const ratio = clamp01( height / reach );
	return SWASH_UPRUSH_FRACTION + ( 1 - SWASH_UPRUSH_FRACTION ) * Math.acos( ratio ) / HALF_PI;

}

// Evaluate swash sheet thickness, leading foam edge, and retained moisture at height above sea level.
// Adapted from gelatin-ultra-water-native (src/scene/terrain.js:1081-1127).
export function evaluateSwash( height, reach, phase, omega = SWASH_OMEGA, aa = 0.008 ) {

	const supply = smooth( 0.01, 0.055, reach );
	if ( supply <= 0 || height < - 0.35 || height >= 2.2 * reach + 0.5 ) {

		return { thickness: 0, edge: 0, moisture: 0, wick: 0 };

	}

	if ( height > reach ) {

		const wickSpan = Math.max( 0.18, 0.55 * reach );
		const wick = ( 1 - smooth( 0, wickSpan, height - reach ) ) * supply;
		return { thickness: 0, edge: 0, moisture: 0.52 * wick, wick };

	}

	const s = phase - Math.floor( phase );
	const eta = reach * swashLevel( s );
	const th = eta - height;
	const edge = s < 0.35
		? smooth( - aa, aa, th ) * ( 1 - smooth( 0, 0.095 + aa, th ) )
		: 0.34 * smooth( 0, 0.045, th ) * ( 1 - smooth( 0.35, 0.62, s ) );
	const sPass = swashPassPhase( height, reach );
	const dry = ( s >= sPass ? s - sPass : s + 1 - sPass ) * TWO_PI / Math.max( omega, 1e-4 );
	const moisture = lerp( Math.exp( - dry / SWASH_DRY_TAU ), 1, smooth( - aa, aa, th ) );
	const retained = lerp( 0.52, moisture, smooth( 0, 0.07, reach - height ) );
	return {
		thickness: Math.max( th, 0 ) * supply,
		edge: edge * supply,
		moisture: retained * supply,
		wick: 0
	};

}

// Porosity darkening, roughness falloff, micro-normal flattening and water-film glaze.
// Adapted from gelatin-ultra-water-native (src/scene/terrain.js:1650-1688).
export function evaluatePorosity( {
	height,
	wet,
	film,
	swashMoisture,
	basin = 0.5,
	sandShare = 1,
	flat = 1,
	dryRoughness = DRY_SAND_ROUGHNESS
} ) {

	const submerged = smooth( 0.005, 0.075, - height );
	const aboveCut = smooth( - 0.06, 0.02, height );
	const fresh = smooth( 0.44, 0.92, swashMoisture + ( basin - 0.5 ) * 0.24 );
	const waterlineEdge = ( 1 - smooth( 0.03, 0.28, height ) ) * ( 0.3 + 0.7 * basin );
	const glaze = Math.max( fresh, waterlineEdge, film );

	const sandVarnish = glaze * ( 1 - submerged ) * aboveCut;
	const rockVarnish = film * 0.58 * ( 1 - submerged ) * aboveCut;
	const varnish = lerp( rockVarnish, sandVarnish, sandShare );

	const dampSandRough = lerp( dryRoughness, DAMP_SAND_ROUGHNESS - 0.08 * basin, wet );
	const sandRough = lerp( lerp( dampSandRough, GLAZE_SAND_ROUGHNESS, glaze ), SUBMERGED_ROUGHNESS, submerged );
	const rockRough = clamp01( lerp( dryRoughness, DAMP_SAND_ROUGHNESS, wet ) + 0.11 * ( 1 - flat ) - 0.16 * film );
	const roughness = lerp( rockRough, sandRough, sandShare );

	const normalFlatten = lerp( 0.35 * film, glaze * flat * 0.85, sandShare ) * ( 1 - submerged );

	// Porosity darkening: warm sand darkening (matching AsteriaRivers damp tone) vs cooler wet rock.
	const underMix = smooth( 0, 0.8, - height );
	const darkR = lerp( lerp( 0.59, 0.47, sandShare ), 0.6, underMix );
	const darkG = lerp( lerp( 0.61, 0.415, sandShare ), 0.6, underMix );
	const darkB = lerp( lerp( 0.63, 0.35, sandShare ), 0.6, underMix );
	const varnishShade = 1 - 0.28 * varnish * sandShare;
	const darken = [
		lerp( 1, darkR, wet ) * varnishShade,
		lerp( 1, darkG, wet ) * varnishShade,
		lerp( 1, darkB, wet ) * varnishShade
	];

	return { darken, roughness, normalFlatten, varnish, glaze, submerged };

}

// Distance and pixel-footprint fade so coasts read clearly at 300 m and vanish cleanly before orbit.
export function shoreDistanceFade( eyeDistance, elevationFootprint = 0 ) {

	const resolve = 1 - smooth( 0.65, 2.6, elevationFootprint );
	const wet = ( 1 - smooth( 1400, 4200, eyeDistance ) ) * resolve;
	const glaze = ( 1 - smooth( 700, 2400, eyeDistance ) ) * resolve;
	const swash = ( 1 - smooth( 480, 1400, eyeDistance ) ) * resolve;
	return { wet, glaze, swash, resolve };

}

// Only planets with liquid oceans receive wet beaches and swash.
export function hasLiquidOcean( surface ) {

	return surface === 'earth' || surface === 'ocean';

}

// Turned coordinates on the same 3-4-5 lattice as AsteriaGround.
const turned = p => vec2( p.x.mul( 0.8 ).add( p.y.mul( 0.6 ) ), p.y.mul( 0.8 ).sub( p.x.mul( 0.6 ) ) );

/**
 * Layer wet sand, capillary wicking, asymmetric swash run-up and glossy water-film
 * reflections onto the terrain material of a world with liquid oceans.
 *
 * Written as inline main-scope TSL expressions (mirroring AsteriaRivers and
 * AsteriaWater) so GroundNormal, GroundRoughness, GroundSand and GroundGrain
 * assigned during setupDiffuseColor are read in-scope by lighting nodes.
 */
export function applyShore( material, { radius, seed = 0, water, clock, ground } ) {

	const { storm, light, above, ripples } = water;
	const phaseSeed = ( ( seed >>> 0 ) % 4096 ) / 4096;

	// Signed height above the local curved sea level (metres). Never uses flat y = 0.
	const h = attribute( 'elevation', 'float' );
	const place = attribute( 'uv', 'vec2' );
	const place2 = turned( place );
	const eye = cameraPosition.sub( positionWorld );
	const eyeDist = eye.length().toVar();
	const hWidth = fwidth( h ).toVar();
	const pWidth = fwidth( place ).length();

	// Anti-aliasing and altitude fade: crisp at 0..600 m, zero well before orbit.
	const resolve = smoothstep( 0.65, 2.6, hWidth ).oneMinus().toVar();
	const wetFade = smoothstep( 1400, 4200, eyeDist ).oneMinus().mul( resolve ).toVar();
	const glazeFade = smoothstep( 700, 2400, eyeDist ).oneMinus().mul( resolve ).toVar();
	const swashFade = smoothstep( 480, 1400, eyeDist ).oneMinus().mul( resolve ).toVar();

	// Match applyDistantWater's submerged ocean mask so far water pixels are untouched.
	const depth = h.negate();
	const oceanWidth = hWidth.max( 0.015 );
	const distantOcean = smoothstep( oceanWidth.mul( - 0.5 ), oceanWidth.mul( 0.5 ), depth )
		.mul( smoothstep( 240, 350, eyeDist ) ).mul( above ).toVar();

	const up = positionWorld.add( vec3( 0, radius, 0 ) ).normalize().toVar();
	const Ng = normalLocal.normalize().toVar();
	const flat = Ng.dot( up ).clamp( 0, 1 ).toVar();

	// Seamless mipmapped shore variation from the shared ripple texture.
	const band = texture( ripples, place.mul( 0.0034 ).add( vec2( phaseSeed, phaseSeed * 0.7 ) ) ).b.sub( 0.5 ).mul( 1.9 ).add( 0.5 ).clamp( 0, 1 ).toVar();
	const ribs = texture( ripples, place2.mul( 0.0135 ).add( vec2( band.mul( 0.12 ), phaseSeed * 0.37 ) ) ).b.sub( 0.5 ).mul( 1.9 ).add( 0.5 ).clamp( 0, 1 ).toVar();
	const microNoise = texture( ripples, place.mul( 0.052 ) ).b.sub( 0.5 ).mul( 1.8 ).add( 0.5 ).clamp( 0, 1 ).toVar();

	// Swash reach scales with beach gentleness and sea state; shore-parallel tongues lead and lag.
	const slopeGain = smoothstep( 0.52, 0.90, flat ).mul( 0.72 ).add( 0.28 );
	const amp = storm.mul( 0.50 ).add( 1.0 ).mul( 1.25 ).mul( slopeGain );
	const reach = amp.mul( band.mul( 0.36 ).add( ribs.mul( 0.20 ) ).add( 0.44 ) ).toVar();
	const supply = smoothstep( 0.01, 0.055, reach ).mul( wetFade ).toVar();

	// Asymmetric swash cycle: 30% quick rush up, 70% slow drain back.
	const omega = storm.mul( 0.18 ).add( SWASH_OMEGA ).toVar();
	const phase = clock.mul( omega ).add( band.sub( 0.5 ).mul( 2.2 ) ).add( ribs.sub( 0.5 ).mul( 0.65 ) ).add( phaseSeed * TWO_PI );
	const s = phase.div( TWO_PI ).add( band.sub( 0.5 ).mul( 0.066 ) ).add( ribs.sub( 0.5 ).mul( 0.019 ) ).fract().toVar();
	const level = select(
		s.lessThan( SWASH_UPRUSH_FRACTION ),
		sin( s.div( SWASH_UPRUSH_FRACTION ).mul( HALF_PI ) ),
		cos( s.sub( SWASH_UPRUSH_FRACTION ).div( 1 - SWASH_UPRUSH_FRACTION ).mul( HALF_PI ) )
	).toVar();
	const eta = reach.mul( level );
	const th = eta.sub( h ).toVar();
	const aa = float( 0.008 ).add( hWidth.mul( 0.75 ) ).toVar();

	// Leading whitewater rim on uprush, softer fading line on early retreat.
	const upEdge = smoothstep( aa.negate(), aa, th ).mul( smoothstep( 0, aa.add( 0.095 ), th ).oneMinus() );
	const downEdge = smoothstep( 0, 0.045, th ).mul( smoothstep( 0.35, 0.62, s ).oneMinus() ).mul( 0.34 );
	const rawEdge = select( s.lessThan( 0.35 ), upEdge, downEdge ).mul( select( h.greaterThan( reach ), float( 0 ), float( 1 ) ) );
	const edge = rawEdge.mul( supply ).mul( swashFade ).mul( smoothstep( - 0.12, 0.02, h ) ).toVar();

	// Time since receding swash last passed this height drives exponential drainage.
	const sPass = float( SWASH_UPRUSH_FRACTION ).add(
		float( 1 - SWASH_UPRUSH_FRACTION ).mul( h.div( reach.max( 1e-4 ) ).clamp( 0, 1 ).acos() ).div( HALF_PI )
	);
	const dry = select( s.greaterThanEqual( sPass ), s.sub( sPass ), s.add( 1 ).sub( sPass ) ).mul( TWO_PI ).div( omega.max( 1e-4 ) );
	const inMoisture = mix( dry.negate().div( SWASH_DRY_TAU ).exp(), float( 1 ), smoothstep( aa.negate(), aa, th ) );
	const retained = mix( float( 0.52 ), inMoisture, smoothstep( 0, 0.07, reach.sub( h ) ) );
	// Capillary wicking above the swash reach: organic wavy damp band.
	const wickSpan = reach.mul( 0.55 ).max( 0.18 );
	const aboveWick = smoothstep( 0, wickSpan, h.sub( reach ) ).oneMinus().mul( 0.54 );
	const swashMoisture = select( h.greaterThan( reach ), aboveWick, retained ).mul( supply )
		.mul( smoothstep( - 0.45, - 0.15, h ) ).toVar();
	const thickness = th.max( 0 ).mul( supply ).mul( swashFade ).mul( select( h.greaterThan( reach ), float( 0 ), float( 1 ) ) ).toVar();

	// Ground properties assigned by AsteriaGround's colorNode before these expressions run.
	const sandShare = ground.sand.clamp( 0, 1 );
	const grain = ground.grain.clamp( 0, 1 );

	// Static capillary rim just above the waterline, modulated by surface grain.
	const dampHeight = h.sub( grain.sub( 0.5 ).mul( 0.10 ) );
	const wickLow = mix( float( 0.16 ), float( 0.11 ), sandShare );
	const wickHigh = mix( microNoise.mul( 0.26 ).add( 0.50 ), microNoise.mul( 0.22 ).add( 0.42 ), sandShare );
	const staticWick = smoothstep( wickLow, wickHigh, dampHeight ).oneMinus().mul( wetFade );
	const bandCap = smoothstep( 2.8, 4.2, h ).oneMinus().mul( smoothstep( - 8, - 2.5, h ) ).toVar();
	const wet = staticWick.max( swashMoisture ).mul( bandCap ).mul( wetFade ).clamp( 0, 1 );

	// Active thin swash film above the waterline.
	const film = smoothstep( 0, microNoise.mul( 0.032 ).add( 0.03 ), thickness ).mul( smoothstep( - 0.05, 0.04, h ) );
	const submerged = smoothstep( 0.005, 0.075, depth );

	// Micro-troughs retain the thin mirror glaze longest while crests drain first.
	const basin = grain.oneMinus().mul( 0.72 ).add( 0.22 ).clamp( 0, 1 );
	const fresh = smoothstep( 0.44, 0.92, swashMoisture.add( basin.sub( 0.5 ).mul( 0.24 ) ) );
	const waterlineEdge = smoothstep( 0.03, 0.28, dampHeight ).oneMinus().mul( basin.mul( 0.70 ).add( 0.30 ) );
	const glaze = fresh.max( waterlineEdge ).max( film ).mul( bandCap ).mul( glazeFade ).clamp( 0, 1 );

	const aboveCut = smoothstep( - 0.06, 0.02, h );
	const varnish = mix( film.mul( 0.58 ), glaze.mul( submerged.oneMinus() ), sandShare )
		.mul( aboveCut ).mul( glazeFade ).mul( distantOcean.oneMinus() );

	// Lacy cellular foam along the advancing swash lip.
	const laceA = texture( ripples, place.mul( 0.075 ).add( vec2( clock.mul( 0.015 ), clock.mul( - 0.011 ) ) ) ).b;
	const laceB = texture( ripples, place2.mul( 0.18 ) ).b;
	const laceField = laceA.mul( 0.6 ).add( laceB.mul( 0.4 ) );
	const rawLace = smoothstep( float( 0.70 ).sub( edge.mul( 0.38 ) ), float( 0.88 ).sub( edge.mul( 0.28 ) ), laceField );
	const lace = mix( rawLace, float( 0.38 ), smoothstep( 0.08, 0.45, pWidth ) );
	const foam = edge.mul( 1.45 ).clamp( 0, 1 ).mul( lace ).mul( 0.78 ).mul( distantOcean.oneMinus() );

	// 1. Albedo: porosity darkening + thin sheet tint + lacy foam rim.
	const underMix = smoothstep( 0, 0.8, depth );
	const darkSand = mix( vec3( 0.47, 0.415, 0.35 ), vec3( 0.6 ), underMix );
	const darkRock = mix( vec3( 0.59, 0.61, 0.63 ), vec3( 0.6 ), underMix );
	const darkening = mix( darkRock, darkSand, sandShare );
	const sheetTint = mix( vec3( 1 ), vec3( 0.88, 0.96, 0.97 ), smoothstep( 0, 0.06, thickness ).mul( film ) );
	const glazeShade = float( 1 ).sub( varnish.mul( sandShare ).mul( 0.28 ) );
	const shoreTint = mix( vec3( 1 ), darkening, wet ).mul( sheetTint ).mul( glazeShade ).mul( foam.mul( 0.72 ).oneMinus() );
	material.colorNode = material.colorNode.mul( shoreTint ).add( vec3( 0.74, 0.79, 0.78 ).mul( foam ) );

	// 2. Micro-normal flattening under the thin water film.
	const flatten = mix( film.mul( 0.35 ), glaze.mul( flat ).mul( 0.85 ), sandShare )
		.mul( submerged.oneMinus() ).mul( glazeFade );
	const flattened = mix( ground.normal, Ng, flatten ).normalize();
	material.normalNode = transformNormalToView( flattened );

	// 3. Roughness drop: ~0.81+ dry -> ~0.40 damp -> 0.113 under water glaze -> 0.69 submerged.
	const baseRough = material.roughnessNode;
	const dampSandRough = mix( baseRough, float( DAMP_SAND_ROUGHNESS ).sub( basin.mul( 0.08 ) ), wet );
	const sandRough = mix( mix( dampSandRough, float( GLAZE_SAND_ROUGHNESS ), glaze ), float( SUBMERGED_ROUGHNESS ), submerged.mul( wetFade ) );
	const rockRough = mix( baseRough, float( DAMP_SAND_ROUGHNESS ), wet ).add( flat.oneMinus().mul( 0.11 ).mul( wet ) ).sub( film.mul( 0.16 ) ).clamp( 0.14, 1 );
	const finalRough = mix( baseRough, mix( rockRough, sandRough, sandShare ), wetFade ).clamp( 0.05, 1 );
	material.roughnessNode = mix( finalRough, float( 0.56 ), foam );

	// 4. Analytic sky-reflection varnish matching AsteriaWater's sky gradient.
	const view = eye.normalize();
	const facing = flattened.dot( view ).clamp( 0, 1 );
	const reflection = flattened.mul( facing.mul( 2 ) ).sub( view );
	const reflSpec = reflection.dot( light ).clamp( 0, 1 );
	const reflElev = reflection.dot( up ).clamp( 0, 1 );
	const horizon = mix( vec3( 0.39, 0.60, 0.77 ), vec3( 1.36, 0.80, 0.43 ), reflSpec.pow( 5 ) );
	const sky = mix( mix( horizon, vec3( 0.045, 0.21, 0.46 ), reflElev.sqrt() ), vec3( 0.14, 0.19, 0.25 ), storm.mul( 0.82 ) );
	const f0 = ( ( 1.333 - 1 ) / ( 1.333 + 1 ) ) ** 2;
	const fresnel = facing.oneMinus().pow( 5 ).mul( 1 - f0 ).add( f0 );
	const sunUp = smoothstep( - 0.06, 0.21, light.dot( up ) );
	const filmTint = mix( sky, vec3( 0.26, 0.52, 0.58 ), film.mul( 0.22 ) );
	const skyGlaze = filmTint.mul( fresnel.mul( 0.86 ).add( film.mul( 0.035 ) ) ).mul( varnish ).mul( sunUp.mul( 0.94 ).add( 0.06 ) ).mul( above ).mul( foam.oneMinus() );
	const prevEmissive = material.emissiveNode ?? vec3( 0 );
	material.emissiveNode = prevEmissive.add( skyGlaze );

}
