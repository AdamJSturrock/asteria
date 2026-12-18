// Light-microscope and electron-microscope layers for Asteria's shrink view:
//
//   surface     0.5  -> -2.0  (3 m to 1 cm)     ground under the ship, sunlit
//   grain       -2.0 -> -4.0  (1 cm to 100 um)  one grain, crystal, leaf or droplet
//   microscope  -4.0 -> -6.3  (100 um to 500 nm) transmitted light, then RGB drain
//   nanoscale   -6.3 -> -8.3  (500 nm to 5 nm)  SEM bright edges on dark background
//
// Every layer is procedural in TSL and built once so renderer.compileAsync compiles
// all materials ahead of time. Switching landing sites updates only uniforms and
// instance buffers, never creating a new material or node graph.
import * as THREE from 'three/webgpu';
import {
	Fn, abs, attribute, cameraPosition, cos, exp, float, floor, fract, fwidth, max, min, mix,
	modelWorldMatrix, mx_noise_float, normalGeometry, positionGeometry, positionWorld,
	pow, screenUV, sign, sin, smoothstep, sqrt, step, uniform, uv, varying, vec2, vec3, vec4, wgslFn
} from 'three/tsl';
import { FADE, materials } from './AsteriaScale.js';

const TAU = Math.PI * 2;
const PAN_WRAP = 256;

// Default bounds from the shrink contract, overridden by plan.steps when present.
const DEFAULT_STEPS = {
	surface: { top: 0.5, bottom: - 2.0, unitLog: - 0.8 },
	grain: { top: - 2.0, bottom: - 4.0, unitLog: - 3.0 },
	microscope: { top: - 4.0, bottom: - 6.3, unitLog: - 5.0 },
	nanoscale: { top: - 6.3, bottom: - 8.3, unitLog: - 7.3 }
};

// Fallback bulk colours in case a material entry is omitted.
const FALLBACK_COLORS = {
	quartz: '#dfd5c3',
	feldspar: '#d8c5b4',
	olivine: '#6f8545',
	'basalt-glass': '#2c292b',
	hematite: '#843828',
	calcite: '#ebe4d8',
	halite: '#eef2f5',
	ice: '#d8eef9',
	sulfur: '#dfc442',
	graphite: '#3a3d42',
	iron: '#7b8088',
	seawater: '#1d6c7d',
	leaf: '#4d7f36'
};

// Per-material structural and optical traits driving all four layers without branching shaders.
// symmetry: 6 hexagonal/trigonal, 4 cubic/rectilinear, 3 rhombohedral, 2 orthorhombic, 0 amorphous/organic.
// opaque: 1 for minerals imaged by reflected light in a microscope (hematite, iron, graphite, basalt-glass);
// 0 for thin sections and fluids that transmit brightfield light.
// transGain & microDepth calibrate thin-section brightness so the microscope handover matches the grain layer.
const MATERIAL_SPECS = {
	quartz: { accent: '#f6f1e6', symmetry: 6, cleavage: 0.45, specular: 0.56, translucency: 0.78, metallic: 0.04, opaque: 0, transGain: 0.56, microDepth: 1.15, kind: 'mineral' },
	feldspar: { accent: '#efe2d4', symmetry: 4, cleavage: 0.94, specular: 0.48, translucency: 0.45, metallic: 0.04, opaque: 0, transGain: 0.30, microDepth: 1.36, kind: 'mineral' },
	olivine: { accent: '#8ca052', symmetry: 2, cleavage: 0.35, specular: 0.76, translucency: 0.68, metallic: 0.05, opaque: 0, transGain: 0.74, microDepth: 1.06, kind: 'mineral' },
	'basalt-glass': { accent: '#52494a', symmetry: 0, cleavage: 0.0, specular: 0.90, translucency: 0.08, metallic: 0.12, opaque: 1, transGain: 0.45, microDepth: 1.0, kind: 'glass' },
	hematite: { accent: '#8e3826', symmetry: 6, cleavage: 0.64, specular: 0.72, translucency: 0.04, metallic: 0.58, opaque: 1, transGain: 0.45, microDepth: 1.0, kind: 'mineral' },
	calcite: { accent: '#f8f4eb', symmetry: 3, cleavage: 0.96, specular: 0.58, translucency: 0.84, metallic: 0.03, opaque: 0, transGain: 0.52, microDepth: 1.12, kind: 'mineral' },
	halite: { accent: '#f7f8fa', symmetry: 4, cleavage: 1.0, specular: 0.70, translucency: 0.90, metallic: 0.02, opaque: 0, transGain: 0.26, microDepth: 1.32, kind: 'mineral' },
	ice: { accent: '#eef8ff', symmetry: 6, cleavage: 0.76, specular: 0.82, translucency: 0.88, metallic: 0.03, opaque: 0, transGain: 0.40, microDepth: 1.18, kind: 'ice' },
	sulfur: { accent: '#f6e05c', symmetry: 2, cleavage: 0.60, specular: 0.64, translucency: 0.62, metallic: 0.02, opaque: 0, transGain: 0.31, microDepth: 1.24, kind: 'mineral' },
	graphite: { accent: '#787b82', symmetry: 6, cleavage: 0.96, specular: 0.80, translucency: 0.0, metallic: 0.74, opaque: 1, transGain: 0.45, microDepth: 1.0, kind: 'mineral' },
	iron: { accent: '#c0c2c6', symmetry: 4, cleavage: 0.48, specular: 0.88, translucency: 0.0, metallic: 0.92, opaque: 1, transGain: 0.45, microDepth: 1.0, kind: 'mineral' },
	seawater: { accent: '#78d2dc', symmetry: 0, cleavage: 0.0, specular: 0.94, translucency: 0.95, metallic: 0.02, opaque: 0, transGain: 0.54, microDepth: 1.0, kind: 'water' },
	leaf: { accent: '#a2d458', symmetry: 0, cleavage: 0.0, specular: 0.28, translucency: 0.86, metallic: 0.0, opaque: 0, transGain: 0.94, microDepth: 1.0, kind: 'leaf' }
};

// Numeric material ids dispatched uniformly inside the nanoscale WGSL relief shader
// so the GPU evaluates only the active mineral per landing site.
const NANO_MAT_ID = {
	quartz: 0,
	calcite: 1,
	halite: 2,
	feldspar: 3,
	olivine: 4,
	sulfur: 5,
	ice: 6,
	hematite: 7,
	iron: 8,
	graphite: 9,
	'basalt-glass': 10
};

// --- WGSL helpers for bespoke nanoscale SEM relief ----------------------------

const semHash21 = wgslFn( `
fn semHash21( p: vec2f ) -> f32 {
	var p3 = fract( vec3f( p.x, p.y, p.x ) * 0.1031 );
	p3 = p3 + vec3f( dot( p3, vec3f( p3.y, p3.z, p3.x ) + vec3f( 33.33 ) ) );
	return fract( ( p3.x + p3.y ) * p3.z );
}
` );

const semHash22 = wgslFn( `
fn semHash22( p: vec2f ) -> vec2f {
	var p3 = fract( vec3f( p.x, p.y, p.x ) * vec3f( 0.1031, 0.1030, 0.0973 ) );
	p3 = p3 + vec3f( dot( p3, vec3f( p3.y, p3.z, p3.x ) + vec3f( 33.33 ) ) );
	return fract( ( vec2f( p3.x, p3.x ) + vec2f( p3.y, p3.z ) ) * vec2f( p3.z, p3.y ) );
}
` );

// Smooth value noise in [-1, 1] for organic domain warping and surface texture.
const semNoise = wgslFn( `
fn semNoise( p: vec2f ) -> f32 {
	let i = floor( p );
	let f = fract( p );
	let u = f * f * ( vec2f( 3.0 ) - f * 2.0 );
	let a = semHash21( i );
	let b = semHash21( i + vec2f( 1.0, 0.0 ) );
	let c = semHash21( i + vec2f( 0.0, 1.0 ) );
	let d = semHash21( i + vec2f( 1.0, 1.0 ) );
	return mix( mix( a, b, u.x ), mix( c, d, u.x ), u.y ) * 2.0 - 1.0;
}
`, [ semHash21 ] );

const semFbm = wgslFn( `
fn semFbm( p: vec2f ) -> f32 {
	let a = semNoise( p );
	let b = semNoise( p * 2.13 + vec2f( 17.3, - 11.7 ) );
	let c = semNoise( p * 4.57 + vec2f( - 9.4, 23.1 ) );
	return a * 0.56 + b * 0.29 + c * 0.15;
}
`, [ semNoise ] );

// Two-pass exact Voronoi distance to the nearest grain bisector so thermally
// etched grain boundaries keep an even width right into 120-degree triple junctions.
// Returns vec4f( f1, edgeDist, cellId, grainAngle ).
const semVoronoi = wgslFn( `
fn semVoronoi( p: vec2f, jitter: f32 ) -> vec4f {
	let n = floor( p );
	let f = fract( p );
	var md: f32 = 8.0;
	var mr = vec2f( 0.0 );
	var bestCell = vec2f( 0.0 );
	var bestG = vec2f( 0.0 );
	for ( var j: i32 = - 1i; j <= 1i; j = j + 1i ) {
		for ( var i: i32 = - 1i; i <= 1i; i = i + 1i ) {
			let g = vec2f( f32( i ), f32( j ) );
			let cell = n + g;
			let o = ( semHash22( cell ) - vec2f( 0.5 ) ) * jitter + vec2f( 0.5 );
			let r = g + o - f;
			let d = dot( r, r );
			if ( d < md ) {
				md = d;
				mr = r;
				bestCell = cell;
				bestG = g;
			}
		}
	}
	var edgeD: f32 = 8.0;
	for ( var j: i32 = - 1i; j <= 1i; j = j + 1i ) {
		for ( var i: i32 = - 1i; i <= 1i; i = i + 1i ) {
			let g = bestG + vec2f( f32( i ), f32( j ) );
			let cell = n + g;
			let o = ( semHash22( cell ) - vec2f( 0.5 ) ) * jitter + vec2f( 0.5 );
			let r = g + o - f;
			let diff = r - mr;
			let len = length( diff );
			if ( len > 0.0001 ) {
				edgeD = min( edgeD, dot( ( mr + r ) * 0.5, diff / len ) );
			}
		}
	}
	let cid = semHash21( bestCell + vec2f( 3.7, 9.1 ) );
	let gang = semHash21( bestCell + vec2f( 19.3, 5.4 ) ) * 6.2831853;
	return vec4f( sqrt( max( md, 0.0 ) ), edgeD, cid, gang );
}
`, [ semHash21, semHash22 ] );

// Flat-tread crystal cleavage staircase: each terrace sits at a distinct random height
// and steps cleanly onto its neighbour across a bevelled riser wide enough to show
// solid lit cliff faces on the detector side and deep shadow on the opposite side.
const semSharpStep = wgslFn( `
fn semSharpStep( x: f32, riserW: f32, seedOff: f32 ) -> f32 {
	let n = floor( x );
	let f = fract( x );
	let w = clamp( riserW, 0.055, 0.36 );
	let h0 = semHash21( vec2f( n, seedOff ) );
	let h1 = semHash21( vec2f( n + 1.0, seedOff ) );
	let t = smoothstep( 1.0 - w, 1.0, f );
	return mix( h0, h1, t );
}
`, [ semHash21 ] );

const semHexDist = wgslFn( `
fn semHexDist( d: vec2f ) -> f32 {
	let ax = abs( d.x );
	let a1 = abs( d.x * 0.5 + d.y * 0.8660254 );
	let a2 = abs( d.x * 0.5 - d.y * 0.8660254 );
	return max( ax, max( a1, a2 ) );
}
` );

const semRhombDist = wgslFn( `
fn semRhombDist( d: vec2f ) -> f32 {
	return max( abs( d.x ), abs( d.x * 0.2588 + d.y * 0.9659 ) );
}
` );

// Octave visibility: a feature shows only once the instrument resolves it (above resU)
// and while it spans enough pixels not to alias into sub-pixel clutter.
const semOct = wgslFn( `
fn semOct( size: f32, resU: f32, pixel: f32 ) -> f32 {
	return smoothstep( resU * 0.4, resU * 1.1, size ) * smoothstep( pixel * 2.8, pixel * 9.5, size );
}
` );

// Stepped hexagonal sublimation pits (ice) or faceted etch pits (calcite, halite, basalt-glass).
// mode: 0 = deep 2-bench beveled hex pit, 1 = rhombic pit, 2 = cubic hopper pit/island, 3 = round vesicle pit.
const semFacetedPits = wgslFn( `
fn semFacetedPits( q: vec2f, period: f32, depth: f32, fill: f32, rot: f32, mode: i32, seedOff: f32, resU: f32, pixel: f32 ) -> vec2f {
	let vis = semOct( period * 0.45, resU, pixel );
	if ( vis <= 0.001 ) { return vec2f( 0.0 ); }
	let cR = cos( rot );
	let sR = sin( rot );
	let qr = vec2f( q.x * cR + q.y * sR, q.y * cR - q.x * sR ) / period;
	let cell = floor( qr );
	let local = fract( qr ) - vec2f( 0.5 );
	let jit = ( semHash22( cell + vec2f( seedOff, seedOff * 1.7 ) ) - vec2f( 0.5 ) ) * 0.34;
	let d = local - jit;
	let id = semHash21( cell + vec2f( 11.3 + seedOff, 29.7 ) );
	let on = smoothstep( 1.0 - fill, 1.0 - fill + 0.05, id );
	let sr = fract( id * 7.13 );
	let r0 = mix( 0.16, 0.38, sqrt( sr ) );
	var m: f32 = length( d );
	if ( mode == 0i ) {
		m = semHexDist( d );
	} else if ( mode == 1i ) {
		m = semRhombDist( d );
	} else if ( mode == 2i ) {
		m = max( abs( d.x ), abs( d.y ) );
	}
	let u = clamp( m / max( r0, 0.001 ), 0.0, 1.5 );
	var prof: f32 = 0.0;
	var cav: f32 = 0.0;
	if ( mode == 0i ) {
		// Deeply carved 2-bench hexagonal sublimation funnel with wide sloped crystal walls
		// so detector-facing hex walls shine bright while opposite walls drop into pitch shadow.
		let wallHex = clamp( max( ( pixel / period ) * 3.2, 0.24 ), 0.18, 0.34 );
		let s1 = 1.0 - smoothstep( 1.0 - wallHex, 1.0, u );
		let s2 = 1.0 - smoothstep( 0.56 - wallHex * 0.85, 0.56, u );
		let core = clamp( ( 0.56 - u ) / 0.56, 0.0, 1.0 );
		prof = - ( s1 * 0.50 + s2 * 0.36 + core * 0.14 );
		cav = clamp( s1 * 0.42 + s2 * 0.42 + core * 0.16, 0.0, 1.0 ) * on * vis;
	} else if ( mode == 1i ) {
		let skew = semRhombDist( d - vec2f( r0 * 0.22, r0 * 0.1 ) );
		let inside = 1.0 - smoothstep( r0 * 0.90, r0, m );
		prof = - clamp( ( r0 - skew ) / r0, 0.0, 1.0 ) * inside;
		cav = clamp( ( r0 - skew ) / r0, 0.0, 1.0 ) * inside * on * vis;
	} else if ( mode == 2i ) {
		// Halite alternates raised flat-topped growth blocks and stepped square hopper pits.
		let wallSq = clamp( max( ( pixel / period ) * 3.0, 0.17 ), 0.14, 0.28 );
		let isPit = select( - 1.0, 1.0, fract( id * 13.7 ) < 0.52 );
		let s1 = 1.0 - smoothstep( 1.0 - wallSq, 1.0, u );
		let s2 = 1.0 - smoothstep( 0.56 - wallSq * 0.85, 0.56, u );
		prof = isPit * ( s1 * 0.56 + s2 * 0.44 );
		cav = select( 0.0, ( s1 * 0.48 + s2 * 0.52 ), isPit < 0.0 ) * on * vis;
	} else {
		let inside = 1.0 - smoothstep( 0.90, 1.0, u );
		let bowl = sqrt( max( 0.0, 1.0 - u * u ) );
		prof = - bowl * inside;
		cav = bowl * inside * on * vis;
	}
	return vec2f( prof * depth * r0 * period * on * vis, cav );
}
`, [ semHash21, semHash22, semHexDist, semRhombDist, semOct ] );

// Olivine dislocation array: delicate dark etched dislocation / subgrain fracture lines
// beaded tightly with deeply carved pyramidal boat-shaped etch pits.
const semDislocationChain = wgslFn( `
fn semDislocationChain( q: vec2f, angle: f32, lineFreq: f32, pitFreq: f32, depth: f32, seedOff: f32, resU: f32, pixel: f32 ) -> vec2f {
	let pitSize = 0.60 / max( pitFreq, 0.1 );
	let vis = semOct( pitSize, resU, pixel );
	if ( vis <= 0.001 ) { return vec2f( 0.0 ); }
	let cA = cos( angle );
	let sA = sin( angle );
	let u = q.x * cA + q.y * sA;
	let v = q.y * cA - q.x * sA;
	let warp = semFbm( q * ( lineFreq * 0.45 ) + vec2f( seedOff, seedOff * 0.7 ) );
	let uCoord = u * lineFreq + warp * 0.52;
	let lineId = floor( uCoord + 0.5 );
	let du = fract( uCoord + 0.5 ) - 0.5;
	let lineActive = smoothstep( 0.16, 0.28, semHash21( vec2f( lineId, seedOff + 4.1 ) ) );
	// Subtle dark etched dislocation trace running along du = 0 (gentle depth so it never
	// creates bright white glowing shoulders that overpower the etch pits).
	let gw = clamp( max( pixel * lineFreq * 3.0, 0.024 ), 0.020, 0.095 );
	let crackRun = smoothstep( - 0.34, 0.16, semNoise( vec2f( v * lineFreq * 0.45, lineId * 3.1 + seedOff ) ) );
	let groove = exp( - ( du * du ) / ( gw * gw ) ) * lineActive * ( 0.35 + 0.65 * crackRun );

	// Dense strings of bold, deeply carved boat / kite pyramidal etch pits along each dislocation.
	let vCoord = v * pitFreq + semHash21( vec2f( lineId, seedOff + 11.7 ) ) * 17.0;
	let pitId = floor( vCoord );
	let dv = fract( vCoord ) - 0.5;
	let h = semHash22( vec2f( pitId, lineId + seedOff * 2.3 ) );
	let cluster = smoothstep( - 0.30, 0.22, semNoise( vec2f( vCoord * 0.18, lineId * 2.7 + seedOff ) ) );
	let pitOn = step( 0.17, h.x ) * ( 0.45 + 0.55 * cluster ) * lineActive;
	let pdu = ( du - ( h.y - 0.5 ) * 0.055 ) / max( lineFreq, 0.1 );
	let pdv = ( dv - ( fract( h.x * 5.3 ) - 0.5 ) * 0.15 ) / max( pitFreq, 0.1 );
	let pitLen = ( 0.30 + 0.22 * fract( h.x * 9.7 ) ) / max( pitFreq, 0.1 );
	let pitWid = pitLen * ( 0.54 + 0.18 * h.y );
	// Pointed boat/diamond pyramidal metric sloping steeply to the central keel.
	let nx = abs( pdu ) / max( pitWid, 0.0005 );
	let ny = abs( pdv ) / max( pitLen, 0.0005 );
	let boat = nx + ny * ny * 0.68 + ny * 0.32;
	let rimSharp = 1.0 - smoothstep( 0.90, 1.0, boat );
	let funnel = clamp( 1.0 - boat, 0.0, 1.0 );
	let pitH = - pow( max( funnel, 0.0001 ), 0.95 ) * rimSharp * depth * pitLen * 2.85 * pitOn;
	let grooveH = - groove * depth * ( 0.075 / max( lineFreq, 0.1 ) );
	let cav = clamp( funnel * rimSharp * pitOn * 0.95 + groove * 0.62, 0.0, 1.0 ) * vis;
	return vec2f( ( pitH + grooveH ) * vis, cav );
}
`, [ semHash21, semHash22, semNoise, semFbm, semOct ] );

// Etched iron Widmanstatten plates: three crystallographic families of kamacite laths
// crossing at 60/120 degrees, each lath having a clean acid-etched interior and crisp
// acid-resistant raised taenite borders. Smoothly blended across intersections so finite
// differences never produce 1-pixel jump seams. Returns vec3f( height, toneMod, cavity ).
const semWidmanPlates = wgslFn( `
fn semWidmanPlates( q: vec2f, baseAng: f32, freq: f32, amp: f32, seedOff: f32, resU: f32, pixel: f32 ) -> vec3f {
	let bandW = 1.0 / max( freq, 0.1 );
	let vis = semOct( bandW * 0.45, resU, pixel );
	if ( vis <= 0.001 ) { return vec3f( 0.0 ); }
	var sumW: f32 = 0.0001;
	var sumH: f32 = 0.0;
	var sumTone: f32 = 0.0;
	var maxIn: f32 = 0.0;
	var maxCav: f32 = 0.0;
	let edgeW = clamp( max( pixel * freq * 2.5, 0.055 ), 0.048, 0.19 );
	for ( var k: i32 = 0i; k < 3i; k = k + 1i ) {
		let a = baseAng + f32( k ) * 1.04719755;
		let ca = cos( a );
		let sa = sin( a );
		let u = ( q.x * ca + q.y * sa ) * freq;
		let v = ( q.y * ca - q.x * sa ) * freq;
		let warp = semNoise( vec2f( u * 0.14, v * 0.12 ) + vec2f( seedOff, f32( k ) * 5.3 ) ) * 0.06;
		let uw = u + warp;
		let lane = floor( uw );
		let fu = fract( uw ) - 0.5;
		// Finite lath segments so plates interlock cleanly instead of infinite stripes.
		let segLen = 0.22 + 0.14 * semHash21( vec2f( lane, f32( k ) * 7.1 + seedOff ) );
		let vSeg = v * segLen + semHash21( vec2f( lane, f32( k ) * 13.3 + seedOff ) ) * 9.0;
		let segId = floor( vSeg );
		let fv = fract( vSeg ) - 0.5;
		let h = semHash22( vec2f( lane + f32( k ) * 31.0, segId + seedOff * 3.7 ) );
		let lathOn = step( 0.38, h.x );
		let halfW = 0.17 + 0.16 * h.y;
		let halfL = 0.32 + 0.15 * fract( h.x * 7.3 );
		let dSide = abs( fu ) - halfW;
		let dEnd = abs( fv ) - halfL;
		let dist = max( dSide, dEnd * 1.35 );
		let inside = ( 1.0 - smoothstep( - edgeW, edgeW, dist ) ) * lathOn;
		if ( inside > 0.005 ) {
			let taeniteRim = exp( - ( dist * dist ) / ( edgeW * edgeW * 2.4 ) ) * lathOn;
			let lathLevel = ( h.y - 0.40 ) * 0.44 + 0.22;
			let hK = ( lathLevel * inside + taeniteRim * 0.40 ) * amp * bandW;
			let toneK = ( ( f32( k ) - 1.0 ) * 0.15 + ( h.x - 0.5 ) * 0.22 ) * inside + taeniteRim * 0.28;
			let outD = dist - edgeW * 1.45;
			let cavK = exp( - ( outD * outD ) / ( edgeW * edgeW * 2.8 ) ) * 0.50 * lathOn;
			// Smooth exponential priority weight eliminates hard discontinuity lines where laths cross.
			let prio = 0.5 + 0.9 * fract( h.x * 11.7 ) + f32( k ) * 0.35;
			let wK = inside * exp( prio * 2.8 );
			sumW = sumW + wK;
			sumH = sumH + hK * wK;
			sumTone = sumTone + toneK * wK;
			maxIn = max( maxIn, inside );
			maxCav = max( maxCav, cavK );
		}
	}
	let bestH = ( sumH / sumW ) * maxIn;
	let bestTone = ( sumTone / sumW ) * maxIn;
	return vec3f( bestH * vis, bestTone * vis, maxCav * vis );
}
`, [ semHash21, semHash22, semNoise, semOct ] );

// Smooth polynomial maximum for signed planar combinations (e.g. rhombic etch-pit walls).
const semSmax = wgslFn( `
fn semSmax( a: f32, b: f32, k: f32 ) -> f32 {
	let h = clamp( 0.5 + 0.5 * ( b - a ) / max( k, 0.0001 ), 0.0, 1.0 );
	return mix( a, b, h ) + k * h * ( 1.0 - h );
}
` );

// Zero-preserving C1-smooth maximum for non-negative height contributions.
// Returns max(a, b) whenever either input is zero so cell loop bounds never create 1-pixel hairline seams.
const semSmax0 = wgslFn( `
fn semSmax0( a: f32, b: f32, k: f32 ) -> f32 {
	let ke = min( k, min( a, b ) * 2.0 );
	if ( ke <= 0.00001 ) { return max( a, b ); }
	let h = clamp( 0.5 + 0.5 * ( b - a ) / ke, 0.0, 1.0 );
	return mix( a, b, h ) + ke * h * ( 1.0 - h );
}
` );

// Halite relief octave: 3x3 strongly jittered scatter on a rotated lattice independent of the
// cubic crystal axes, placing solid intergrown cubic salt crystals (softly rounded dissolution
// edges, distinct tilted mid-grey tops) and deeply shadowed stepped cubic dissolution pits.
// Returns vec3f( height, toneMod, cavityAO ).
const semHaliteLayer = wgslFn( `
fn semHaliteLayer( q: vec2f, period: f32, amp: f32, crysRot: f32, gridRot: f32, fill: f32, pitProb: f32, seedOff: f32, resU: f32, pixel: f32 ) -> vec3f {
	let vis = semOct( period * 0.42, resU, pixel );
	if ( vis <= 0.001 ) { return vec3f( 0.0 ); }
	let cG = cos( gridRot );
	let sG = sin( gridRot );
	let qg = vec2f( q.x * cG + q.y * sG, q.y * cG - q.x * sG ) / period;
	let cell0 = floor( qg );
	let frac0 = fract( qg );
	let cR = cos( crysRot - gridRot );
	let sR = sin( crysRot - gridRot );
	// Gentle organic dissolution micro-warp so brine-rounded salt edges feel natural rather than CAD-extruded.
	let dissWarp = vec2f(
		semNoise( q * ( 2.4 / period ) + vec2f( seedOff, 1.9 ) ),
		semNoise( q * ( 2.4 / period ) + vec2f( 7.3, seedOff + 4.1 ) )
	) * 0.022;

	var posH: f32 = 0.0;
	var pitD: f32 = 0.0;
	var toneSum: f32 = 0.0;
	var toneW: f32 = 0.0001;
	var pitToneW: f32 = 0.0;
	var cavMax: f32 = 0.0;

	let minWall = clamp( ( pixel / period ) * 2.8, 0.08, 0.34 );

	for ( var j: i32 = - 1i; j <= 1i; j = j + 1i ) {
		for ( var i: i32 = - 1i; i <= 1i; i = i + 1i ) {
			let g = vec2f( f32( i ), f32( j ) );
			let cell = cell0 + g;
			let h1 = semHash22( cell + vec2f( seedOff, seedOff * 1.73 ) );
			let h2 = semHash22( cell + vec2f( seedOff * 2.31 + 19.7, seedOff * 0.91 + 7.3 ) );
			if ( h2.x < 1.0 - fill ) { continue; }
			let center = g + vec2f( 0.5 ) + ( h1 - vec2f( 0.5 ) ) * 0.84;
			let dg = frac0 - center;
			let dc = vec2f( dg.x * cR + dg.y * sR, dg.y * cR - dg.x * sR ) + dissWarp;

			let sz = mix( 0.17, 0.46, h2.y * h2.y * 0.40 + h2.y * 0.60 );
			let asp = mix( 0.82, 1.22, fract( h2.x * 7.13 ) );
			let halfB = vec2f( sz * asp, sz / asp );
			let minHalf = min( halfB.x, halfB.y );
			// Softly rounded dissolution corners (halite dissolves fastest at sharp 90-degree corners).
			let rCorner = minHalf * mix( 0.28, 0.44, fract( h1.x * 11.3 ) );
			let qb = abs( dc ) - ( halfB - vec2f( rCorner ) );
			let sd = length( max( qb, vec2f( 0.0 ) ) ) + min( max( qb.x, qb.y ), 0.0 ) - rCorner;
			let uIn = - sd / max( minHalf, 0.001 );
			if ( uIn <= - 0.06 ) { continue; }

			let isPit = fract( h2.x * 13.7 ) < pitProb;
			let wWall = clamp( max( minWall / max( minHalf, 0.12 ), 0.30 ), 0.26, 0.48 );
			let hScale = mix( 0.76, 1.34, fract( h1.y * 5.9 ) );

			if ( isPit ) {
				// Deeply recessed stepped cubic dissolution pit with continuous inward wall slope.
				let p1 = smoothstep( - 0.02, wWall * 1.15, uIn );
				let funnel = clamp( uIn, 0.0, 1.0 );
				let dcIn = dc - ( h1 - vec2f( 0.5 ) ) * sz * 0.14;
				let halfIn = halfB * 0.55;
				let rIn = rCorner * 0.68;
				let qbIn = abs( dcIn ) - ( halfIn - vec2f( rIn ) );
				let sdIn = length( max( qbIn, vec2f( 0.0 ) ) ) + min( max( qbIn.x, qbIn.y ), 0.0 ) - rIn;
				let uIn2 = - sdIn / max( min( halfIn.x, halfIn.y ), 0.001 );
				let p2 = smoothstep( 0.0, wWall * 1.25, uIn2 );
				let depthP = ( p1 * 0.40 + p2 * 0.32 + funnel * 0.28 ) * sz * hScale;
				pitD = semSmax0( pitD, depthP, 0.07 * sz );
				let cavP = clamp( p1 * 0.48 + p2 * 0.40 + funnel * 0.32, 0.0, 1.0 );
				cavMax = max( cavMax, cavP );
				pitToneW = max( pitToneW, p1 * 0.75 + p2 * 0.25 );
			} else {
				// Solid raised cubic salt crystal with softly rounded dissolution bevel, domed/tilted
				// mid-grey top face, and optional smaller intergrown top cube.
				let b1 = smoothstep( - 0.03, wWall * 1.12, uIn );
				let dome = smoothstep( 0.0, 1.0, uIn ) * 0.28;
				let tilt = ( ( h1.x - 0.42 ) * dc.x + ( h1.y - 0.56 ) * dc.y ) * 0.48;
				let dc2 = dc - ( h2 - vec2f( 0.5 ) ) * sz * 0.26;
				let half2 = halfB * 0.54;
				let rC2 = rCorner * 0.72;
				let qb2 = abs( dc2 ) - ( half2 - vec2f( rC2 ) );
				let sd2 = length( max( qb2, vec2f( 0.0 ) ) ) + min( max( qb2.x, qb2.y ), 0.0 ) - rC2;
				let uIn2 = - sd2 / max( min( half2.x, half2.y ), 0.001 );
				let hasTop = step( 0.44, fract( h2.y * 9.7 ) );
				let b2 = smoothstep( - 0.02, wWall * 1.18, uIn2 ) * 0.42 * hasTop;
				let hC = max( b1 * ( 0.68 + dome + tilt ) + b2, 0.0 ) * sz * hScale;
				posH = semSmax0( posH, hC, 0.07 * sz );
				let footDist = ( uIn + 0.03 ) / 0.14;
				let footAO = exp( - footDist * footDist ) * 0.32 * smoothstep( 0.20, - 0.02, uIn );
				cavMax = max( cavMax, footAO );
				// Positive tone on raised crystal tops distinguishes solid salt blocks from dark pits.
				let wT = b1 * exp( hC * 4.5 );
				toneSum = toneSum + mix( 0.18, 0.62, fract( h1.x * 4.7 ) ) * wT;
				toneW = toneW + wT;
			}
		}
	}

	let hOut = ( posH * 1.04 - pitD * 0.96 ) * amp * period * vis;
	let posTone = ( toneSum / toneW ) * smoothstep( 0.015, 0.14, posH );
	let toneOut = ( posTone - pitToneW * 0.36 ) * vis;
	return vec3f( hOut, toneOut, cavMax * vis );
}
`, [ semHash22, semNoise, semOct, semSmax0 ] );

// Breaking and jogging cleavage steps: independent flat-topped crystal terraces along primary
// cleavage axis u1 where each escarpment jogs sideways along the conjugate cleavage plane u2 at
// its own staggered random intervals and tapers smoothly out (no straight lines, no grids, C2 smooth).
// skewX = 0.32 for calcite (oblique rhombohedral), 0.04 for feldspar (~88 deg orthogonal).
// Returns vec3f( height, toneMod, creviceAO ).
const semJoggedCleavage = wgslFn( `
fn semJoggedCleavage( q: vec2f, freqU: f32, freqV: f32, amp: f32, cRot: f32, skewX: f32, seedOff: f32, resU: f32, pixel: f32 ) -> vec3f {
	let stepW = 1.0 / max( freqU, 0.05 );
	let vis = semOct( stepW * 0.42, resU, pixel );
	if ( vis <= 0.001 ) { return vec3f( 0.0 ); }
	let cR = cos( cRot );
	let sR = sin( cRot );
	let qr = vec2f( q.x * cR + q.y * sR, q.y * cR - q.x * sR );
	let skewY = sqrt( max( 1.0 - skewX * skewX, 0.1 ) );
	let u1 = qr.x;
	let u2 = qr.x * skewX + qr.y * skewY;

	// Monotonic non-uniform spacing along u1 so wide cleavage flats alternate with stepped flights.
	let uScaled = u1 * freqU + 0.40 * sin( u1 * freqU * 0.63 + seedOff ) + 0.22 * sin( u1 * freqU * 1.41 + seedOff * 2.1 );
	let m0 = floor( uScaled );
	let wStep = clamp( max( pixel * freqU * 3.4, 0.20 ), 0.18, 0.34 );
	let wJog = clamp( max( pixel * freqV * 3.4, 0.18 ), 0.16, 0.34 );

	var sumH: f32 = 0.0;
	var toneAcc: f32 = 0.0;
	var crevMax: f32 = 0.0;

	// Checking m0 - 3 .. m0 + 1 covers every terrace whose support [-wStep, +1.28] can touch uScaled.
	for ( var k: i32 = - 3i; k <= 1i; k = k + 1i ) {
		let m = m0 + f32( k );
		// Independent phase along u2 per escarpment so no two cleavage cliffs ever align their jogs.
		let vPhase = semHash21( vec2f( m, seedOff + 5.7 ) ) * 23.1;
		let vCoord = u2 * freqV + vPhase + 0.30 * sin( u2 * freqV * 0.71 + m * 2.3 + seedOff );
		let vSeg = floor( vCoord );
		let vf = fract( vCoord );
		let tj = clamp( ( vf - ( 1.0 - wJog ) ) / max( wJog, 0.001 ), 0.0, 1.0 );
		let tJog = tj * tj * tj * ( tj * ( tj * 6.0 - 15.0 ) + 10.0 );

		let j0 = ( semHash21( vec2f( m * 3.1 + 1.3, vSeg + seedOff ) ) - 0.5 ) * 0.64;
		let j1 = ( semHash21( vec2f( m * 3.1 + 1.3, vSeg + 1.0 + seedOff ) ) - 0.5 ) * 0.64;
		let baseOff = ( semHash21( vec2f( m, seedOff + 11.3 ) ) - 0.5 ) * 0.36;
		let xCliff = m + 0.5 + baseOff + mix( j0, j1, tJog );

		// Step height varies smoothly along u2 and drops to zero in segments so ledges break and feather out.
		let a0 = smoothstep( 0.20, 0.88, semHash21( vec2f( m * 5.3 + 2.1, vSeg + seedOff ) ) );
		let a1 = smoothstep( 0.20, 0.88, semHash21( vec2f( m * 5.3 + 2.1, vSeg + 1.0 + seedOff ) ) );
		let stepAmp = mix( a0, a1, tJog );
		if ( stepAmp <= 0.001 ) { continue; }

		let dx = uScaled - xCliff;
		if ( dx <= - wStep || dx >= 1.28 ) { continue; }

		// Solid flat-topped cleavage plateau: C2-smooth beveled rock riser over [-wStep, 0.04]
		// (eliminating sharp white wireframe lip spikes), broad flat terrace across [0.04, 0.56],
		// then a gentle shadowed back-drop into the next shingled ledge.
		let ur = clamp( ( dx + wStep ) / max( wStep + 0.04, 0.001 ), 0.0, 1.0 );
		let rise = ur * ur * ur * ( ur * ( ur * 6.0 - 15.0 ) + 10.0 );
		let ut = clamp( ( 1.26 - dx ) / 0.70, 0.0, 1.0 );
		let tread = ut * ut * ( 3.0 - 2.0 * ut );
		let shelf = rise * tread;
		let hMag = mix( 0.60, 1.25, semHash21( vec2f( m * 7.1, seedOff + 19.7 ) ) );
		let signH = select( - 0.55, 1.0, semHash21( vec2f( m * 2.9, seedOff + 9.1 ) ) > 0.22 );
		sumH = sumH + shelf * stepAmp * hMag * signH;

		// Solid tonal lift across the elevated plateau so upper and lower cleavage slabs separate cleanly.
		let tVal = ( semHash21( vec2f( m * 4.3, vSeg + seedOff + 3.7 ) ) - 0.36 ) * 0.48;
		toneAcc = toneAcc + tVal * shelf * stepAmp * signH;

		// Soft shadowed foot tucked under the cliff riser.
		let footU = ( dx + wStep * 0.55 ) / max( wStep * 0.42, 0.01 );
		let cliffCrev = exp( - footU * footU ) * stepAmp;
		crevMax = max( crevMax, cliffCrev * 0.44 );
	}

	return vec3f( sumH * amp * stepW * vis, clamp( toneAcc, - 0.48, 0.48 ) * vis, crevMax * vis );
}
`, [ semHash21, semOct ] );

// Calcite skewed rhombic etch pits: 3x3 strongly jittered scatter on a decoupled lattice,
// carving asymmetric 4-faceted {10-14} rhombic funnels whose apex is offset toward the acute corner
// (two steep inner walls, two gentler terraced walls). Returns vec2f( heightDrop, cavityAO ).
const semCalcitePits = wgslFn( `
fn semCalcitePits( q: vec2f, period: f32, depth: f32, cRot: f32, gridRot: f32, fill: f32, seedOff: f32, resU: f32, pixel: f32 ) -> vec2f {
	let vis = semOct( period * 0.38, resU, pixel );
	if ( vis <= 0.001 ) { return vec2f( 0.0 ); }
	let cG = cos( gridRot );
	let sG = sin( gridRot );
	let qg = vec2f( q.x * cG + q.y * sG, q.y * cG - q.x * sG ) / period;
	let cell0 = floor( qg );
	let frac0 = fract( qg );
	let cR = cos( cRot - gridRot );
	let sR = sin( cRot - gridRot );

	var pitD: f32 = 0.0;
	var cavMax: f32 = 0.0;

	for ( var j: i32 = - 1i; j <= 1i; j = j + 1i ) {
		for ( var i: i32 = - 1i; i <= 1i; i = i + 1i ) {
			let g = vec2f( f32( i ), f32( j ) );
			let cell = cell0 + g;
			let h1 = semHash22( cell + vec2f( seedOff, seedOff * 1.91 ) );
			let h2 = semHash22( cell + vec2f( seedOff * 2.43 + 7.1, seedOff * 1.13 + 31.7 ) );
			// Spatial clustering modulation so etch pits group irregularly like real etched dislocations.
			let cluster = smoothstep( - 0.42, 0.35, semNoise( cell * 0.44 + vec2f( seedOff, 3.7 ) ) );
			let localFill = fill * ( 0.48 + 0.84 * cluster );
			if ( h2.x < 1.0 - localFill ) { continue; }

			let center = g + vec2f( 0.5 ) + ( h1 - vec2f( 0.5 ) ) * 0.86;
			let dg = frac0 - center;
			let dc = vec2f( dg.x * cR + dg.y * sR, dg.y * cR - dg.x * sR );

			let r = mix( 0.14, 0.42, h2.y * h2.y * 0.60 + h2.y * 0.40 );
			let rb = r * mix( 0.82, 1.18, fract( h1.x * 7.3 ) );
			let a = dc.x;
			let b = dc.x * 0.32 + dc.y * 0.9474;
			if ( abs( a ) >= r || abs( b ) >= rb ) { continue; }

			// Skewed off-center apex toward the acute corner creates two steep walls and two gentler walls.
			let ax = r * 0.32;
			let bx = rb * 0.25;
			let wPosA = ( r - a ) / max( r - ax, 0.001 );
			let wNegA = ( r + a ) / max( r + ax, 0.001 );
			let wPosB = ( rb - b ) / max( rb - bx, 0.001 );
			let wNegB = ( rb + b ) / max( rb + bx, 0.001 );
			let dA = - semSmax( - wPosA, - wNegA, 0.06 );
			let dB = - semSmax( - wPosB, - wNegB, 0.06 );
			let funnel = clamp( - semSmax( - dA, - dB, 0.06 ), 0.0, 1.0 );
			let lip = smoothstep( 0.0, 0.12, funnel );
			let innerBench = smoothstep( 0.42, 0.58, funnel ) * 0.16;
			let prof = ( funnel * 0.84 + innerBench ) * lip;
			let hP = prof * r * mix( 0.80, 1.32, fract( h1.y * 11.1 ) );
			pitD = semSmax0( pitD, hP, 0.035 * r );
			cavMax = max( cavMax, clamp( prof * 1.12, 0.0, 1.0 ) );
		}
	}

	return vec2f( - pitD * depth * period * vis, cavMax * vis );
}
`, [ semHash22, semNoise, semOct, semSmax, semSmax0 ] );

// Sulfur micro-crystalline substrate: 3x3 scattered solid sloped orthorhombic crystal bosses
// and fractured sub-pyramids supporting the 3D stacked pyramids (no straight lines, no hollow rings).
// Returns vec3f( height, toneMod, cavityAO ).
const semSulfurPads = wgslFn( `
fn semSulfurPads( q: vec2f, period: f32, amp: f32, gridRot: f32, fill: f32, seedOff: f32, resU: f32, pixel: f32 ) -> vec3f {
	let vis = semOct( period * 0.40, resU, pixel );
	if ( vis <= 0.001 ) { return vec3f( 0.0 ); }
	let cG = cos( gridRot );
	let sG = sin( gridRot );
	let qg = vec2f( q.x * cG + q.y * sG, q.y * cG - q.x * sG ) / period;
	let cell0 = floor( qg );
	let frac0 = fract( qg );

	var bestH: f32 = 0.0;
	var toneSum: f32 = 0.0;
	var toneW: f32 = 0.0001;
	var cavMax: f32 = 0.0;

	for ( var j: i32 = - 1i; j <= 1i; j = j + 1i ) {
		for ( var i: i32 = - 1i; i <= 1i; i = i + 1i ) {
			let g = vec2f( f32( i ), f32( j ) );
			let cell = cell0 + g;
			let h1 = semHash22( cell + vec2f( seedOff, seedOff * 1.53 ) );
			let h2 = semHash22( cell + vec2f( seedOff * 2.11 + 5.7, seedOff * 1.37 + 19.3 ) );
			if ( h2.x < 1.0 - fill ) { continue; }
			let center = g + vec2f( 0.5 ) + ( h1 - vec2f( 0.5 ) ) * 0.82;
			let dg = frac0 - center;
			let baseAng = select( 0.34, 1.91, fract( h2.x * 5.7 ) < 0.5 ) + ( h1.x - 0.5 ) * 0.48 - gridRot;
			let ca = cos( baseAng );
			let sa = sin( baseAng );
			let dc = vec2f( dg.x * ca + dg.y * sa, dg.y * ca - dg.x * sa );

			let r = mix( 0.22, 0.52, h2.y );
			// Asymmetric sloped faceted crystal boss (solid sloped flanks all the way to a tilted crest,
			// never a hollow concentric outline ring).
			let offApex = ( h1 - vec2f( 0.5 ) ) * r * 0.34;
			let dp = dc - offApex;
			let ux = abs( dp.x );
			let uz = abs( dp.y );
			let octD = max( max( ux / 1.24, uz / 0.84 ), ux * 0.70 + uz * 0.88 );
			let u = octD / max( r, 0.001 );
			if ( u >= 1.0 ) { continue; }

			// Smoothly truncated faceted orthorhombic boss rising steadily from base u = 1 to peak u = 0.
			let flank = clamp( 1.0 - u, 0.0, 1.0 );
			let baseSoft = smoothstep( 0.0, 0.14, flank );
			let crestCap = 1.0 - smoothstep( 0.68, 0.96, flank ) * 0.22;
			let tilt = ( ( h1.x - 0.5 ) * dp.x + ( h1.y - 0.5 ) * dp.y ) * 0.36;
			let hP = max( ( flank * crestCap + tilt * flank ) * baseSoft, 0.0 ) * r * mix( 0.72, 1.28, fract( h1.y * 7.1 ) );
			bestH = semSmax0( bestH, hP, 0.06 * r );

			let footD = ( u - 0.96 ) / 0.14;
			let foot = exp( - footD * footD ) * 0.36;
			cavMax = max( cavMax, foot );

			let wT = baseSoft * exp( hP * 6.0 );
			toneSum = toneSum + ( fract( h2.y * 9.1 ) - 0.46 ) * 0.42 * wT;
			toneW = toneW + wT;
		}
	}

	let toneOut = ( toneSum / toneW ) * smoothstep( 0.02, 0.14, bestH ) * vis;
	return vec3f( bestH * amp * period * vis, toneOut, cavMax * vis );
}
`, [ semHash22, semOct, semSmax0 ] );

// Hematite platy rosette relief: 3x3 scattered clusters of radially fanning, steeply tilted
// tabular hexagonal platelets ("iron rose") carved directly into the substrate with shadowed
// inter-petal crevices and crisp metallic detector-lit facets (no flat hex outline icons).
// Returns vec3f( height, toneMod, cavityAO ).
const semHematiteRosettes = wgslFn( `
fn semHematiteRosettes( q: vec2f, period: f32, amp: f32, gridRot: f32, seedOff: f32, resU: f32, pixel: f32 ) -> vec3f {
	let vis = semOct( period * 0.38, resU, pixel );
	if ( vis <= 0.001 ) { return vec3f( 0.0 ); }
	let cG = cos( gridRot );
	let sG = sin( gridRot );
	let qg = vec2f( q.x * cG + q.y * sG, q.y * cG - q.x * sG ) / period;
	let cell0 = floor( qg );
	let frac0 = fract( qg );

	var bestH: f32 = 0.0;
	var toneSum: f32 = 0.0;
	var toneW: f32 = 0.0001;
	var cavMax: f32 = 0.0;

	let minEdge = clamp( ( pixel / period ) * 2.4, 0.045, 0.20 );

	for ( var j: i32 = - 1i; j <= 1i; j = j + 1i ) {
		for ( var i: i32 = - 1i; i <= 1i; i = i + 1i ) {
			let g = vec2f( f32( i ), f32( j ) );
			let cell = cell0 + g;
			let h1 = semHash22( cell + vec2f( seedOff, seedOff * 1.47 ) );
			let h2 = semHash22( cell + vec2f( seedOff * 2.29 + 11.3, seedOff * 0.97 + 23.1 ) );
			let center = g + vec2f( 0.5 ) + ( h1 - vec2f( 0.5 ) ) * 0.78;
			let dg = frac0 - center;
			let dist2 = dot( dg, dg );
			if ( dist2 > 0.88 ) { continue; }

			let rosR = mix( 0.36, 0.58, h2.y );
			let baseAng = h2.x * 6.2831853;
			let coreAO = exp( - dist2 / max( rosR * rosR * 0.18, 0.005 ) ) * 0.44;
			cavMax = max( cavMax, coreAO );

			// 5 overlapping tabular hexagonal blades fanning outward around the rosette center.
			for ( var p: i32 = 0i; p < 5i; p = p + 1i ) {
				let pf = f32( p );
				let hp = semHash22( cell + vec2f( pf * 7.3 + seedOff, pf * 13.1 + 4.7 ) );
				let ang = baseAng + pf * 1.256637 + ( hp.x - 0.5 ) * 0.42;
				let ca = cos( ang );
				let sa = sin( ang );
				let spread = rosR * mix( 0.28, 0.54, hp.y );
				let dp = dg - vec2f( ca, sa ) * spread;
				let uRad = dp.x * ca + dp.y * sa;
				let vTan = dp.y * ca - dp.x * sa;
				let petR = rosR * mix( 0.56, 0.80, fract( hp.x * 5.9 ) );
				let dHex = semHexDist( vec2f( uRad * 0.88, vTan * 1.12 ) );
				let ew = clamp( max( minEdge, petR * 0.16 ), 0.04, 0.16 );
				if ( dHex >= petR + ew * 0.5 ) { continue; }

				let mask = smoothstep( petR + ew * 0.5, petR - ew, dHex );
				let tiltSlope = mix( 0.38, 0.82, fract( hp.y * 7.7 ) );
				let rollSlope = ( hp.x - 0.5 ) * 0.32;
				let baseLift = 0.26 + pf * 0.07;
				let ramp = clamp( baseLift + ( uRad / max( petR, 0.01 ) ) * tiltSlope * 0.42 + ( vTan / max( petR, 0.01 ) ) * rollSlope * 0.24, 0.08, 1.32 );
				let hPet = mask * ramp * petR * 1.15;
				bestH = semSmax0( bestH, hPet, 0.022 * petR );

				let rimD = ( dHex - petR ) / max( ew * 1.2, 0.01 );
				let underShadow = exp( - rimD * rimD ) * 0.36 * smoothstep( petR - ew, petR + ew * 0.5, dHex );
				cavMax = max( cavMax, underShadow );

				let wT = mask * exp( hPet * 9.0 );
				toneSum = toneSum + ( fract( hp.x * 11.3 ) - 0.44 ) * 0.42 * wT;
				toneW = toneW + wT;
			}
		}
	}

	let toneOut = ( toneSum / toneW ) * smoothstep( 0.02, 0.12, bestH ) * vis;
	return vec3f( bestH * amp * period * vis, toneOut, cavMax * vis );
}
`, [ semHash22, semHexDist, semOct, semSmax0 ] );

// Per-material heightfield sampler evaluated for the active uniform matId only.
// All Voronoi cell-dependent heights and patterns are smoothly masked to zero across cell
// borders so finite differences never draw artificial spiderweb seams.
// Returns vec3f( height_localUnits, etchToneMod, cavityAO ).
const semMineralSample = wgslFn( `
fn semMineralSample( q: vec2f, mid: i32, viewW: f32, resU: f32, pixel: f32, seedZ: f32 ) -> vec3f {
	let sOff = vec2f( seedZ * 0.37, seedZ * 0.71 );
	let swell = semFbm( q * 0.08 + sOff ) * 1.1;
	var h: f32 = swell;
	var tone: f32 = 0.0;
	var cav: f32 = 0.0;
	let zoomFine = smoothstep( 2.8, 0.85, viewW );

	if ( mid == 0i ) {
		// QUARTZ: sweeping silky conchoidal fracture bowls with curved concentric Wallner ribs
		// and branching curved hackle / river step lines (zero discontinuous Voronoi seams).
		let wC = semFbm( q * 0.28 + sOff );
		let wC2 = semFbm( q * 0.28 + sOff + vec2f( 4.2, 1.9 ) );
		let vC = semVoronoi( q * 0.25 + vec2f( wC, wC2 ) * 0.42, 0.88 );
		let visC = semOct( 2.4, resU, pixel );
		let scoopC = ( vC.x * vC.x ) * 0.64 * visC;
		let bowlMaskC = smoothstep( 0.02, 0.14, vC.y );
		// Prominent curved concentric Wallner rib arcs sweeping outward across each fracture bowl.
		let ribPhaseC = vC.x * 26.0 + wC * 2.9 + wC2 * 1.5;
		let ribWaveC = sin( ribPhaseC ) + 0.34 * sin( ribPhaseC * 2.0 - 0.7 );
		let visRibC = semOct( 0.26, resU, pixel );
		let ribsC = ribWaveC * 0.062 * bowlMaskC * visRibC;
		// Curved branching river / hackle step lines following the fracture sweep (bent by vC.x & FBM).
		let hackleU = ( q.x * 0.72 + q.y * 0.69 ) * 0.85 + wC * 1.25 + vC.x * 1.15;
		let stepC = semSharpStep( hackleU, max( pixel * 0.85 * 3.2, 0.09 ), 1.7 ) * 0.17 * semOct( 0.75, resU, pixel );
		let hackleM = ( q.y * 0.84 - q.x * 0.54 ) * 2.0 + wC2 * 1.15 + vC.x * 0.85;
		let stepM = semSharpStep( hackleM, max( pixel * 2.0 * 3.2, 0.095 ), 5.3 ) * 0.058 * semOct( 0.30, resU, pixel );

		// Secondary sub-conchoidal scoops, crisp fine curved Wallner arcs & micro river steps for s = -7.5.
		let wF = semFbm( q * 2.4 + sOff + vec2f( 8.3, 3.1 ) );
		let wF2 = semNoise( q * 2.8 + sOff + vec2f( 1.9, 6.4 ) );
		let vF = semVoronoi( q * 2.1 + vec2f( wF, wF2 ) * 0.36, 0.88 );
		let visF = semOct( 0.32, resU, pixel ) * ( 0.35 + 0.65 * zoomFine );
		let scoopF = ( vF.x * vF.x ) * 0.11 * visF;
		let bowlMaskF = smoothstep( 0.02, 0.14, vF.y );
		let ribPhaseF = vF.x * 28.0 + wF * 2.6;
		let visRibF = semOct( 0.036, resU, pixel ) * ( 0.25 + 0.75 * zoomFine );
		let ribsF = ( sin( ribPhaseF ) + 0.34 * sin( ribPhaseF * 2.0 - 0.6 ) ) * 0.0145 * bowlMaskF * visRibF;
		let hackleF = ( q.x * 0.82 - q.y * 0.57 ) * 10.5 + wF * 1.35 + vF.x * 1.4;
		let stepF = semSharpStep( hackleF, max( pixel * 10.5 * 3.2, 0.09 ), 9.3 ) * 0.030 * semOct( 0.08, resU, pixel ) * ( 0.28 + 0.72 * zoomFine );

		let microFrost = semFbm( q * 32.0 + sOff ) * 0.0028 * semOct( 0.022, resU, pixel );
		h = h + scoopC + ribsC + stepC + stepM + scoopF + ribsF + stepF + microFrost;
		tone = ( vC.z - 0.5 ) * 0.15 * bowlMaskC * visC + ( vF.z - 0.5 ) * 0.12 * bowlMaskF * visF;
		cav = clamp( ( 1.0 - vC.x * 0.85 ) * 0.22 * visC + ( 1.0 - vF.x * 0.85 ) * 0.18 * visF, 0.0, 0.55 );

	} else if ( mid == 6i ) {
		// ICE: smooth-walled dark thermal grain boundary grooves meeting at 120-degree triple
		// junctions + deeply carved 3D faceted hexagonal sublimation pits filling both scales.
		let w1 = vec2f( semFbm( q * 0.30 + sOff ), semFbm( q * 0.30 + sOff + vec2f( 5.7, 2.3 ) ) );
		let v1 = semVoronoi( q * 0.34 + w1 * 0.36, 0.85 );
		let visG1 = semOct( 2.1, resU, pixel );
		let gw1 = max( 0.036, pixel * 3.2 );
		let groove1 = exp( - ( v1.y * v1.y ) / ( gw1 * gw1 ) ) * visG1;
		let shD1 = v1.y - gw1 * 1.85;
		let shoulder1 = exp( - ( shD1 * shD1 ) / ( gw1 * gw1 * 2.2 ) ) * visG1;
		let gMask1 = smoothstep( gw1 * 0.40, gw1 * 1.85, v1.y );

		let w2 = vec2f( semFbm( q * 1.8 + sOff + vec2f( 3.1, 7.4 ) ), semFbm( q * 1.8 + sOff + vec2f( 9.2, 1.5 ) ) );
		let v2 = semVoronoi( q * 2.1 + w2 * 0.32, 0.85 );
		let visG2 = semOct( 0.36, resU, pixel ) * ( 0.32 + 0.68 * zoomFine );
		let gw2 = max( 0.038, pixel * 2.1 * 3.2 );
		let groove2 = exp( - ( v2.y * v2.y ) / ( gw2 * gw2 ) ) * visG2;
		let shD2 = v2.y - gw2 * 1.85;
		let shoulder2 = exp( - ( shD2 * shD2 ) / ( gw2 * gw2 * 2.2 ) ) * visG2;
		let gMask2 = smoothstep( gw2 * 0.40, gw2 * 1.85, v2.y );

		let gAng = v1.w;
		let grainShelf = ( v1.z - 0.5 ) * 0.12 * gMask1 * visG1 + ( v2.z - 0.5 ) * 0.022 * gMask2 * visG2;
		let basalStepC = semSharpStep( ( q.x * cos( gAng ) + q.y * sin( gAng ) ) * 0.95 + w1.x * 0.22, max( pixel * 0.95 * 3.0, 0.08 ), 4.3 + floor( v1.z * 11.0 ) ) * 0.052 * gMask1 * semOct( 0.75, resU, pixel );
		let basalStepF = semSharpStep( ( q.x * cos( v2.w ) + q.y * sin( v2.w ) ) * 7.2 + w2.x * 0.22, max( pixel * 7.2 * 3.0, 0.09 ), 8.7 + floor( v2.z * 13.0 ) ) * 0.012 * gMask1 * gMask2 * semOct( 0.10, resU, pixel ) * ( 0.25 + 0.75 * zoomFine );

		// Tighter groove keep-out so s = -7.5 stays packed with 3D hexagonal sublimation pits
		// right up to the crisp grooved grain boundaries.
		let pMask1 = smoothstep( gw1 * 0.72, gw1 * 1.75, v1.y );
		let pMask2 = mix( 1.0, smoothstep( gw2 * 0.70, gw2 * 1.65, v2.y ), visG2 );
		let pMask = pMask1 * pMask2;
		let pit1 = semFacetedPits( q, 0.98, 1.05, 0.62, gAng, 0i, 1.1, resU, pixel );
		let pit2 = semFacetedPits( q, 0.34, 1.02, 0.66, gAng + 0.02, 0i, 4.7, resU, pixel );
		let pit3 = semFacetedPits( q, 0.112, 1.04, 0.70, v2.w, 0i, 9.3, resU, pixel );
		let pit4 = semFacetedPits( q, 0.042, 0.96, 0.68, v2.w + 0.03, 0i, 15.1, resU, pixel );

		let grooveH = - groove1 * 0.20 + shoulder1 * 0.018 - groove2 * 0.038 + shoulder2 * 0.003;
		let finePitW = 0.34 + 0.66 * zoomFine;
		h = h + grainShelf + basalStepC + basalStepF + grooveH + ( pit1.x + pit2.x + ( pit3.x + pit4.x ) * finePitW ) * pMask;
		tone = ( v1.z - 0.5 ) * 0.16 * gMask1 * visG1 + ( v2.z - 0.5 ) * 0.10 * gMask2 * visG2;
		cav = clamp( groove1 * 0.86 + groove2 * 0.68 + max( max( pit1.y, pit2.y ), max( pit3.y, pit4.y ) * finePitW ) * pMask * 0.90, 0.0, 0.96 );

	} else if ( mid == 5i ) {
		// SULFUR: rugged orthorhombic crystalline sulfur crust of solid sloped faceted crystal
		// bosses and curved natural crystal contacts supporting the 3D stacked pyramids (no straight lines).
		let wS = vec2f( semFbm( q * 0.36 + sOff ), semFbm( q * 0.36 + sOff + vec2f( 5.3, 2.9 ) ) );
		let vC = semVoronoi( q * 0.40 + wS * 0.55, 0.88 );
		let visC = semOct( 1.8, resU, pixel );
		let gMaskC = smoothstep( 0.03, 0.18, vC.y );
		let seamAO = ( 1.0 - smoothstep( 0.0, 0.08, vC.y ) ) * 0.38 * visC;

		let sp1 = semSulfurPads( q, 1.45, 0.72, 0.72, 0.84, 2.3, resU, pixel );
		let sp2 = semSulfurPads( q, 0.48, 0.68, 1.84, 0.84, 7.9, resU, pixel );
		let sp3 = semSulfurPads( q, 0.155, 0.64, 2.63, 0.82, 14.1, resU, pixel );
		let sp4 = semSulfurPads( q, 0.054, 0.58, 0.28, 0.78, 21.7, resU, pixel );
		let fineW = 0.32 + 0.68 * zoomFine;
		let microFrost = semFbm( q * 22.0 + sOff ) * 0.0032 * semOct( 0.028, resU, pixel );

		h = h + ( vC.z - 0.5 ) * 0.14 * gMaskC * visC + sp1.x + sp2.x + sp3.x * fineW + sp4.x * zoomFine + microFrost;
		tone = ( vC.z - 0.5 ) * 0.18 * gMaskC * visC + sp1.y * 0.60 + sp2.y * 0.52 + sp3.y * 0.44 * fineW + sp4.y * 0.36 * zoomFine;
		cav = clamp( max( max( seamAO, sp1.z ), max( sp2.z, max( sp3.z * fineW, sp4.z * zoomFine ) ) ), 0.0, 0.86 );

	} else if ( mid == 4i ) {
		// OLIVINE: broad uneven fractured relief with bold deeply carved boat-shaped pyramidal
		// etch pits strung tightly along curved dislocations and subgrain fractures.
		let wC = semFbm( q * 0.34 + sOff );
		let wF = semFbm( q * 2.2 + sOff + vec2f( 6.1, 2.8 ) );
		// Gentle broad conchoidal / hackle fracture steps (wide sloped risers, never glowing cords).
		let fracC = semSharpStep( q.x * 0.55 + q.y * 0.34 + wC * 0.90, max( pixel * 0.65 * 3.4, 0.10 ), 3.1 ) * 0.20 * semOct( 1.2, resU, pixel );
		let fracF = semSharpStep( q.y * 4.2 - q.x * 2.1 + wF * 0.78, max( pixel * 4.8 * 3.4, 0.11 ), 13.7 ) * 0.028 * semOct( 0.16, resU, pixel ) * ( 0.25 + 0.75 * zoomFine );
		let conch = semFbm( q * 0.50 + sOff + vec2f( 2.2, 8.4 ) ) * 0.22 * semOct( 1.4, resU, pixel )
			+ semFbm( q * 3.4 + sOff ) * 0.028 * semOct( 0.22, resU, pixel );

		// Intersecting families of curved dislocation walls & fractures beaded with bold 3D etch pits.
		let d1 = semDislocationChain( q, 0.38, 0.48, 2.35, 1.05, 1.3, resU, pixel );
		let d2 = semDislocationChain( q, 1.54, 0.72, 3.35, 0.94, 5.7, resU, pixel );
		let d3 = semDislocationChain( q, 0.42, 3.6, 16.5, 1.02, 11.9, resU, pixel );
		let d4 = semDislocationChain( q, 1.62, 5.2, 23.0, 0.90, 17.3, resU, pixel );
		let fineW = 0.22 + 0.78 * zoomFine;

		h = h + fracC + fracF + conch + d1.x + d2.x + ( d3.x + d4.x ) * fineW;
		tone = wC * 0.09 + wF * 0.06;
		cav = clamp( max( max( d1.y, d2.y ), max( d3.y, d4.y ) * fineW ), 0.0, 0.96 );

	} else if ( mid == 3i ) {
		// FELDSPAR: hefty breaking and jogging (001)/(010) cleavage plateaus at several scales,
		// with wide cleaved treads carrying fine wavy perthite exsolution lamellae as smooth low relief.
		let b1 = semJoggedCleavage( q, 0.44, 0.32, 0.26, 0.36, 0.04, 1.7, resU, pixel );
		let b2 = semJoggedCleavage( q, 1.28, 0.88, 0.19, 0.36, 0.04, 6.3, resU, pixel );
		let b3 = semJoggedCleavage( q, 4.20, 2.90, 0.16, 0.36, 0.04, 12.9, resU, pixel );
		let b4 = semJoggedCleavage( q, 12.5, 8.80, 0.12, 0.36, 0.04, 19.4, resU, pixel );
		let fineW = 0.26 + 0.74 * zoomFine;
		let benchH = b1.x + b2.x + b3.x * fineW + b4.x * zoomFine;

		// Fine wavy perthite exsolution lamellae running obliquely across the cleavage terraces:
		// smooth undulating low-relief ridges and troughs (gentle slope, minimal curvature so
		// they read as silky topographic ripples rather than bright white lines).
		let aP: f32 = 1.56;
		let cP = cos( aP );
		let sP = sin( aP );
		let uP = q.x * cP + q.y * sP + benchH * 1.15;
		let vP = q.y * cP - q.x * sP;

		let pWarp1 = semFbm( vec2f( uP * 0.56, vP * 0.26 ) + sOff + vec2f( 3.1, 7.4 ) );
		let pWarp1b = semNoise( vec2f( uP * 1.45, vP * 0.62 ) + sOff + vec2f( 8.2, 2.5 ) );
		let phase1 = uP * 13.5 + pWarp1 * 3.6 + pWarp1b * 0.95;
		let env1 = smoothstep( - 0.36, 0.44, semNoise( vec2f( uP * 1.4 + pWarp1 * 1.0, vP * 0.42 ) + sOff ) );
		let w1 = 0.5 + 0.5 * sin( phase1 );
		let rib1 = w1 * w1 * ( 3.0 - 2.0 * w1 ) * ( 0.34 + 0.66 * env1 );
		let visLam1 = semOct( 0.16, resU, pixel );

		// Fine wavy cryptoperthite braids resolving gently across terraces at s = -7.5.
		let pWarp2 = semFbm( vec2f( uP * 2.4, vP * 1.05 ) + sOff + vec2f( 9.4, 1.8 ) );
		let phase2 = uP * 50.0 + pWarp2 * 3.2;
		let env2 = smoothstep( - 0.34, 0.42, semNoise( vec2f( uP * 5.2 + pWarp2 * 1.1, vP * 1.8 ) + sOff ) );
		let w2 = 0.5 + 0.5 * sin( phase2 );
		let rib2 = w2 * w2 * ( 3.0 - 2.0 * w2 ) * ( 0.34 + 0.66 * env2 );
		let visLam2 = semOct( 0.042, resU, pixel ) * ( 0.24 + 0.76 * zoomFine );

		let lamH = rib1 * 0.028 * visLam1 + rib2 * 0.0072 * visLam2;
		let microFrost = semFbm( q * 30.0 + sOff ) * 0.0024 * semOct( 0.022, resU, pixel );

		h = h + benchH + lamH + microFrost;
		tone = b1.y * 0.72 + b2.y * 0.54 + b3.y * 0.44 * fineW + ( rib1 - 0.42 ) * 0.24 * visLam1 + ( rib2 - 0.42 ) * 0.18 * visLam2;
		cav = clamp( max( max( b1.z, b2.z ), max( b3.z * fineW, b4.z * zoomFine ) ), 0.0, 0.74 );

	} else if ( mid == 8i ) {
		// IRON: dark acid-etched polycrystalline grains meeting at 120-degree triple junctions,
		// each grain filled with interlocking 60/120-degree Widmanstatten plates that terminate
		// cleanly at the etched grain boundaries (zero white Voronoi seam spike).
		let w1 = vec2f( semFbm( q * 0.26 + sOff ), semFbm( q * 0.26 + sOff + vec2f( 7.3, 2.9 ) ) );
		let v1 = semVoronoi( q * 0.28 + w1 * 0.44, 0.86 );
		let visG1 = semOct( 2.6, resU, pixel );
		let gw1 = max( 0.032, pixel * 2.7 );
		let gb1 = exp( - ( v1.y * v1.y ) / ( gw1 * gw1 ) ) * visG1;
		let gMask1 = smoothstep( gw1 * 0.5, gw1 * 2.2, v1.y );

		let w2 = vec2f( semFbm( q * 1.7 + sOff + vec2f( 4.1, 8.7 ) ), semFbm( q * 1.7 + sOff + vec2f( 1.3, 5.2 ) ) );
		let v2 = semVoronoi( q * 1.85 + w2 * 0.36, 0.86 );
		let visG2 = semOct( 0.42, resU, pixel ) * ( 0.22 + 0.78 * zoomFine );
		let gw2 = max( 0.036, pixel * 1.85 * 2.7 );
		let gb2 = exp( - ( v2.y * v2.y ) / ( gw2 * gw2 ) ) * visG2;
		let gMask2 = mix( 1.0, smoothstep( gw2 * 0.5, gw2 * 2.2, v2.y ), visG2 );

		let grainH = ( v1.z - 0.5 ) * 0.14 * gMask1 * visG1 + ( v2.z - 0.5 ) * 0.022 * gMask1 * gMask2 * visG2;
		// Two clean non-overlapping Widmanstatten plate octaves active per zoom level.
		let widC = semWidmanPlates( q, v1.w, 1.25, 0.24, 1.7 + floor( v1.z * 11.0 ), resU, pixel );
		let widF = semWidmanPlates( q, v1.w + 0.52, 4.8, 0.18, 9.3 + floor( v2.z * 13.0 ), resU, pixel );
		let widU = semWidmanPlates( q, v2.w, 18.0, 0.14, 17.1 + floor( v2.z * 7.0 ), resU, pixel );
		let wMid = 0.42 + 0.58 * zoomFine;
		let wUltra = smoothstep( 2.1, 0.72, viewW );
		let fineEtch = semFbm( q * 24.0 + sOff ) * 0.0020 * semOct( 0.03, resU, pixel );

		let widH = widC.x * gMask1 + ( widF.x * wMid + widU.x * wUltra ) * gMask1 * gMask2;
		let widTone = widC.y * gMask1 + ( widF.y * wMid * 0.75 + widU.y * wUltra * 0.65 ) * gMask1 * gMask2;
		let widCav = max( widC.z * gMask1, max( widF.z * wMid, widU.z * wUltra ) * gMask1 * gMask2 );

		h = h + grainH - gb1 * 0.18 - gb2 * 0.032 + widH + fineEtch;
		tone = ( v1.z - 0.5 ) * 0.24 * gMask1 * visG1 + ( v2.z - 0.5 ) * 0.14 * gMask1 * gMask2 * visG2 + widTone;
		cav = clamp( gb1 * 0.92 + gb2 * 0.72 + widCav, 0.0, 0.96 );

	} else if ( mid == 1i ) {
		// CALCITE: irregularly spaced, breaking and jogging rhombohedral cleavage plateaus with wide
		// cleaved treads punctuated by clustered asymmetric skewed rhombic etch pits at several sizes.
		let c1 = semJoggedCleavage( q, 0.46, 0.32, 0.24, 0.38, 0.32, 2.1, resU, pixel );
		let c2 = semJoggedCleavage( q, 1.38, 0.96, 0.16, 0.38, 0.32, 7.4, resU, pixel );
		let c3 = semJoggedCleavage( q, 4.60, 3.20, 0.13, 0.38, 0.32, 13.7, resU, pixel );
		let p1 = semCalcitePits( q, 1.28, 1.08, 0.38, 1.62, 0.64, 3.3, resU, pixel );
		let p2 = semCalcitePits( q, 0.44, 1.04, 0.38, 2.79, 0.68, 8.9, resU, pixel );
		let p3 = semCalcitePits( q, 0.148, 0.98, 0.38, 0.96, 0.68, 16.2, resU, pixel );
		let p4 = semCalcitePits( q, 0.052, 0.88, 0.38, 2.08, 0.64, 23.5, resU, pixel );
		let fineW = 0.28 + 0.72 * zoomFine;
		let microFrost = semFbm( q * 28.0 + sOff ) * 0.0020 * semOct( 0.024, resU, pixel );

		h = h + c1.x + c2.x + c3.x * fineW + p1.x + p2.x + p3.x * fineW + p4.x * zoomFine + microFrost;
		tone = c1.y * 0.68 + c2.y * 0.48 + c3.y * 0.36 * fineW;
		let pitCav = max( max( p1.y, p2.y ), max( p3.y * fineW, p4.y * zoomFine ) );
		let stepCav = max( max( c1.z, c2.z ), c3.z * fineW ) * 0.56;
		cav = clamp( max( pitCav, stepCav ), 0.0, 0.94 );

	} else if ( mid == 2i ) {
		// HALITE: solid intergrown cubic salt crystals and deeply recessed stepped cubic dissolution
		// pits with soft brine-rounded edges, random sizes and positions across five scales.
		let hl1 = semHaliteLayer( q, 2.25, 0.66, 0.41, 1.19, 0.88, 0.30, 1.9, resU, pixel );
		let hl2 = semHaliteLayer( q, 0.82, 0.74, 0.41, 2.35, 0.86, 0.46, 6.7, resU, pixel );
		let hl3 = semHaliteLayer( q, 0.28, 0.72, 0.41, 3.12, 0.84, 0.48, 12.3, resU, pixel );
		let hl4 = semHaliteLayer( q, 0.105, 0.68, 0.41, 0.72, 0.84, 0.48, 19.1, resU, pixel );
		let hl5 = semHaliteLayer( q, 0.042, 0.62, 0.41, 1.88, 0.80, 0.50, 27.3, resU, pixel );
		let fineW = 0.34 + 0.66 * zoomFine;
		let microFrost = semFbm( q * 28.0 + sOff ) * 0.0024 * semOct( 0.022, resU, pixel );

		h = h + hl1.x + hl2.x + hl3.x + hl4.x * fineW + hl5.x * zoomFine + microFrost;
		tone = hl1.y * 0.52 + hl2.y * 0.50 + hl3.y * 0.46 + hl4.y * 0.42 * fineW + hl5.y * 0.34 * zoomFine;
		cav = clamp( max( max( hl1.z, hl2.z ), max( hl3.z, max( hl4.z * fineW, hl5.z * zoomFine ) ) ), 0.0, 0.92 );

	} else if ( mid == 7i ) {
		// HEMATITE: dense interlocking platy iron-rose rosettes in real 3D relief at several sizes
		// supporting the protruding 3D tabular hexagonal rosettes (no flat hex outline icons).
		let hr1 = semHematiteRosettes( q, 1.85, 0.66, 0.44, 1.9, resU, pixel );
		let hr2 = semHematiteRosettes( q, 0.66, 0.62, 1.63, 7.3, resU, pixel );
		let hr3 = semHematiteRosettes( q, 0.21, 0.56, 2.71, 13.7, resU, pixel );
		let hr4 = semHematiteRosettes( q, 0.072, 0.48, 0.98, 21.1, resU, pixel );
		let fineW = 0.34 + 0.66 * zoomFine;
		let microFrost = semFbm( q * 24.0 + sOff ) * 0.0024 * semOct( 0.025, resU, pixel );

		h = h + hr1.x + hr2.x + hr3.x * fineW + hr4.x * zoomFine + microFrost;
		tone = hr1.y * 0.55 + hr2.y * 0.50 + hr3.y * 0.42 * fineW + hr4.y * 0.35 * zoomFine;
		cav = clamp( max( max( hr1.z, hr2.z ), max( hr3.z * fineW, hr4.z * zoomFine ) ), 0.0, 0.88 );

	} else if ( mid == 9i ) {
		// GRAPHITE: flat basal graphene sheets with wandering sharp step edges and soft wrinkles.
		let wC = semFbm( q * 0.35 + sOff );
		let wF = semFbm( q * 2.4 + sOff );
		let s1 = semSharpStep( q.x * 0.42 + q.y * 0.26 + wC * 1.4, max( pixel * 0.5 * 3.0, 0.07 ), 3.7 ) * 0.18 * semOct( 1.5, resU, pixel );
		let s2 = semSharpStep( q.y * 2.8 - q.x * 1.6 + wF * 1.3, max( pixel * 3.2 * 3.0, 0.08 ), 8.1 ) * 0.032 * semOct( 0.26, resU, pixel );
		let wrink = sin( q.x * 1.6 + wC * 3.5 ) * 0.030 * semOct( 1.2, resU, pixel );
		h = h + s1 + s2 + wrink;
		tone = wC * 0.08;

	} else {
		// BASALT-GLASS (10): smooth amorphous glass with round vesicles and soft Wallner ripples.
		let wC = semFbm( q * 0.3 + sOff );
		let rip = sin( q.x * 1.8 + q.y * 2.2 + wC * 4.2 ) * 0.030 * semOct( 1.5, resU, pixel );
		let p1 = semFacetedPits( q, 1.8, 0.88, 0.38, 0.0, 3i, 2.1, resU, pixel );
		let p2 = semFacetedPits( q, 0.38, 0.82, 0.40, 0.0, 3i, 7.3, resU, pixel );
		let p3 = semFacetedPits( q, 0.09, 0.76, 0.42, 0.0, 3i, 12.1, resU, pixel );
		h = h + rip + p1.x + p2.x + p3.x;
		cav = clamp( max( p1.y, max( p2.y, p3.y ) ), 0.0, 0.92 );
	}

	return vec3f( h, tone, cav );
}
`, [ semFbm, semNoise, semVoronoi, semSharpStep, semFacetedPits, semDislocationChain, semWidmanPlates, semHaliteLayer, semJoggedCleavage, semCalcitePits, semSulfurPads, semHematiteRosettes, semOct ] );

// Full lit SEM floor evaluation from 5-tap finite difference of semMineralSample.
// Uses Everhart-Thornley directional side-detector illumination: dark charcoal ground,
// solid silvery lit facets toward the detector, deep near-black shadow on back-facing walls,
// and bright secondary-electron highlights concentrated on detector-exposed convex edges.
// Returns vec3f( seLuminance, opticalShade, concaveMask ).
const semMineralSurface = wgslFn( `
fn semMineralSurface( fp: vec2f, viewDir: vec3f, matIdF: f32, viewW: f32, resU: f32, pixel: f32, seedZ: f32 ) -> vec3f {
	let mid = i32( matIdF + 0.5 );
	let eps = max( max( pixel * 1.35, resU * 0.25 ), 0.00024 );
	let c0 = semMineralSample( fp, mid, viewW, resU, pixel, seedZ );
	let hxp = semMineralSample( fp + vec2f( eps, 0.0 ), mid, viewW, resU, pixel, seedZ ).x;
	let hxm = semMineralSample( fp - vec2f( eps, 0.0 ), mid, viewW, resU, pixel, seedZ ).x;
	let hzp = semMineralSample( fp + vec2f( 0.0, eps ), mid, viewW, resU, pixel, seedZ ).x;
	let hzm = semMineralSample( fp - vec2f( 0.0, eps ), mid, viewW, resU, pixel, seedZ ).x;

	let slopeX = ( hxp - hxm ) / ( eps * 2.0 );
	let slopeZ = ( hzp - hzm ) / ( eps * 2.0 );
	let slopeLen = length( vec2f( slopeX, slopeZ ) );
	let curv = ( hxp + hxm + hzp + hzm - c0.x * 4.0 ) / max( eps, 0.0002 );
	let convex = clamp( - curv * 0.34, 0.0, 1.0 ) * smoothstep( 0.10, 0.48, slopeLen );
	let concave = clamp( curv * 0.42, 0.0, 1.0 );

	let nRaw = vec3f( - slopeX, 1.0, - slopeZ );
	let nRel = nRaw / max( length( nRaw ), 1e-6 );
	let detDir = normalize( vec3f( - 0.62, 0.58, 0.52 ) );
	let det = max( dot( nRel, detDir ), 0.0 );
	let dirSlope = smoothstep( 0.06, 0.72, slopeLen );
	let litSide = smoothstep( 0.30, 0.88, det );
	let backShadow = smoothstep( 0.08, 0.52, det );
	let ndv = clamp( abs( dot( nRel, viewDir ) ), 0.18, 1.0 );
	let grazeSE = pow( max( 1.0 - ndv, 0.0001 ), 2.3 ) * smoothstep( 0.12, 0.60, slopeLen );

	let grit = semNoise( fp * ( 28.0 / max( viewW * 0.16, 0.08 ) ) + vec2f( seedZ, 1.7 ) ) * 0.010;
	let ao = 1.0 - clamp( c0.z * 0.76 + concave * 0.22, 0.0, 0.88 );
	let baseGround = ( 0.008 + det * 0.086 + c0.y * 0.072 ) * ao * ( 0.20 + 0.80 * backShadow );
	let slopeLight = dirSlope * litSide * 0.34 * ( 0.42 + 0.58 * ao );
	let edgeExpose = 0.06 + 0.94 * smoothstep( 0.22, 0.82, det );
	let edgeGlow = ( convex * 0.46 + grazeSE * 0.32 ) * edgeExpose * ( 0.35 + 0.65 * ao );
	let seVal = clamp( baseGround + slopeLight + edgeGlow + grit, 0.006, 0.92 );

	let optShade = clamp( ( det * 0.48 + 0.64 + c0.y * 0.14 ) * ( 0.7 + 0.3 * ao ) + convex * 0.08 - concave * 0.10, 0.2, 1.45 );
	return vec3f( seVal, optShade, clamp( concave + c0.z, 0.0, 1.0 ) );
}
`, [ semMineralSample, semNoise ] );

function seeded( seed ) {

	let state = ( seed >>> 0 ) || 1;
	return () => {

		state = ( state + 0x9e3779b9 ) >>> 0;
		let x = Math.imul( state ^ state >>> 16, 0x7feb352d );
		x = Math.imul( x ^ x >>> 15, 0x846ca68b );
		return ( ( x ^ x >>> 16 ) >>> 0 ) / 4294967296;

	};

}

function wrapCpu( value ) {

	return value - Math.floor( value / PAN_WRAP ) * PAN_WRAP;

}

// Boost chroma and lift a linear RGB colour so thin-section Beer-Lambert
// transmission reads cleanly in true colour rather than dull grey.
function boostTransmittance( color, satBoost, targetPeak, floorVal ) {

	const lum = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
	const r = Math.max( floorVal, lum + ( color.r - lum ) * satBoost );
	const g = Math.max( floorVal, lum + ( color.g - lum ) * satBoost );
	const b = Math.max( floorVal, lum + ( color.b - lum ) * satBoost );
	const peak = Math.max( r, g, b, 0.001 );
	const gain = targetPeak / peak;
	color.setRGB(
		THREE.MathUtils.clamp( r * gain, floorVal, 0.96 ),
		THREE.MathUtils.clamp( g * gain, floorVal, 0.96 ),
		THREE.MathUtils.clamp( b * gain, floorVal, 0.96 )
	);
	return color;

}

const scratchA = new THREE.Color();
const scratchB = new THREE.Color();

// Read site and plan into one consistent material profile for all four layers.
function materialProfile( site, plan ) {

	const id = plan?.material && MATERIAL_SPECS[ plan.material ] ? plan.material : 'quartz';
	const spec = MATERIAL_SPECS[ id ];
	const entry = materials?.[ id ];
	const trueColor = new THREE.Color( entry?.colour ?? FALLBACK_COLORS[ id ] );
	const accentColor = new THREE.Color( spec.accent );

	if ( id === 'leaf' && site?.foliage ) {

		const lush = site.foliage.lush ?? site.foliage.meadow;
		if ( lush !== undefined ) {

			scratchA.set( lush );
			trueColor.lerp( scratchA, 0.58 );
			accentColor.copy( trueColor ).lerp( scratchB.setRGB( 0.78, 0.94, 0.42 ), 0.42 );

		}

	}

	const groundColor = new THREE.Color( site?.groundColour ?? trueColor );
	const hot = id === 'basalt-glass' && plan?.hot ? 1 : 0;
	const salt = id === 'seawater' ? ( plan?.salt ?? 1 ) : 0;
	const seed = ( site?.seed ?? 1337 ) >>> 0;
	const seedPhase = ( ( seed % 9973 ) / 9973 ) * 37.0;

	return {
		id,
		spec,
		trueColor,
		groundColor,
		accentColor,
		hot,
		salt,
		seed,
		seedPhase,
		isLeaf: id === 'leaf' ? 1 : 0,
		isWater: id === 'seawater' ? 1 : 0,
		isIce: id === 'ice' ? 1 : 0,
		isGlass: id === 'basalt-glass' ? 1 : 0,
		isQuartz: id === 'quartz' ? 1 : 0,
		isCalcite: id === 'calcite' ? 1 : 0,
		isFeldspar: id === 'feldspar' ? 1 : 0,
		isOlivine: id === 'olivine' ? 1 : 0,
		isHalite: id === 'halite' ? 1 : 0,
		isHematite: id === 'hematite' ? 1 : 0,
		isIron: id === 'iron' ? 1 : 0,
		isGraphite: id === 'graphite' ? 1 : 0,
		isSulfur: id === 'sulfur' ? 1 : 0,
		isOpaque: spec.opaque
	};

}

// --- Shared TSL math and procedural fields -----------------------------------

// Guard pow, sqrt and normalize against negative or zero inputs, which are undefined in WGSL.
const safePow = ( x, exponent ) => pow( max( x, 0.0001 ), exponent );
const safePow3 = ( v, exponent ) => vec3(
	safePow( v.x, exponent ),
	safePow( v.y, exponent ),
	safePow( v.z, exponent )
);
const safeSqrt = x => sqrt( max( x, 0.0 ) );
const safeNorm = v => v.div( v.length().max( 0.000001 ) );
const wrapCentered = ( v, period ) => v.sub( floor( v.div( period ).add( 0.5 ) ).mul( period ) );

const hash21 = p => fract( sin( p.dot( vec2( 127.1, 311.7 ) ) ).mul( 43758.5453 ) );
const hash22 = p => vec2(
	fract( sin( p.dot( vec2( 127.1, 311.7 ) ) ).mul( 43758.5453 ) ),
	fract( sin( p.dot( vec2( 269.5, 183.3 ) ) ).mul( 43758.5453 ) )
);

// Bounded cell-local delta whose jitter stays well inside [-0.18, 0.18] so circular,
// rhombic or cubic features of radius <= 0.28 never clip against square grid edges.
const cellLocal = coord => {

	const cell = floor( coord );
	const local = fract( coord ).sub( 0.5 );
	const jitter = hash22( cell ).sub( 0.5 ).mul( 0.36 );
	return { cell, delta: local.sub( jitter ), id: hash21( cell.add( vec2( 11.3, 29.7 ) ) ) };

};

// Circular pinpoint sparkle masked strictly within each cell so zooming never exposes quads.
const pinpointSparkle = ( coord, threshold ) => {

	const c = cellLocal( coord );
	const d = c.delta.length();
	const on = smoothstep( threshold, threshold.add( 0.035 ), c.id );
	return smoothstep( 0.22, 0.02, d ).mul( on );

};

// Calcite's 75 / 105 degree rhombohedral distance metric in 2D.
const rhombDist = d => max( abs( d.x ), abs( d.x.mul( 0.2588 ).add( d.y.mul( 0.9659 ) ) ) );

// Hexagonal distance metric in 2D (60 / 120 degree facets).
const hexDist = d => max(
	abs( d.x ),
	max( abs( d.x.mul( 0.5 ).add( d.y.mul( 0.866025 ) ) ), abs( d.x.mul( 0.5 ).sub( d.y.mul( 0.866025 ) ) ) )
);

const fbm2 = Fn( ( [ p, z ] ) => {

	const a = mx_noise_float( vec3( p.x, p.y, z ) );
	const b = mx_noise_float( vec3( p.x.mul( 2.13 ).add( 17.3 ), p.y.mul( 2.13 ).sub( 11.7 ), z.add( 3.1 ) ) );
	const c = mx_noise_float( vec3( p.x.mul( 4.61 ).sub( 9.4 ), p.y.mul( 4.61 ).add( 23.1 ), z.add( 7.4 ) ) );
	return a.mul( 0.55 ).add( b.mul( 0.3 ) ).add( c.mul( 0.15 ) );

} );

// Branchless 2D Voronoi returning vec3( f1, f2 - f1, cellId ).
const voronoi2 = Fn( ( [ p, jitter ] ) => {

	const n = floor( p ).toVar();
	const f = fract( p ).toVar();
	const d1 = float( 8 ).toVar();
	const d2 = float( 8 ).toVar();
	const id = float( 0 ).toVar();

	for ( let j = - 1; j <= 1; j ++ ) {

		for ( let i = - 1; i <= 1; i ++ ) {

			const g = vec2( i, j );
			const cell = n.add( g );
			const o = hash22( cell ).sub( 0.5 ).mul( jitter ).add( 0.5 );
			const r = g.add( o ).sub( f );
			const d = r.dot( r ).toVar();
			const closer = d.lessThan( d1 );
			const second = d.lessThan( d2 );
			d2.assign( closer.select( d1, second.select( d, d2 ) ) );
			id.assign( closer.select( hash21( cell ), id ) );
			d1.assign( closer.select( d, d1 ) );

		}

	}

	const f1 = safeSqrt( d1 );
	const f2 = safeSqrt( d2 );
	return vec3( f1, f2.sub( f1 ), id );

} );

// Rotate a 3D vector by roll (Z), pitch (X), then yaw (Y).
const rotateYXZ = ( v, yaw, pitch, roll ) => {

	const cr = cos( roll ), sr = sin( roll );
	const x1 = v.x.mul( cr ).sub( v.y.mul( sr ) );
	const y1 = v.x.mul( sr ).add( v.y.mul( cr ) );
	const z1 = v.z;

	const cp = cos( pitch ), sp = sin( pitch );
	const y2 = y1.mul( cp ).sub( z1.mul( sp ) );
	const z2 = y1.mul( sp ).add( z1.mul( cp ) );

	const cy = cos( yaw ), sy = sin( yaw );
	const x3 = x1.mul( cy ).add( z2.mul( sy ) );
	const z3 = z2.mul( cy ).sub( x1.mul( sy ) );
	return vec3( x3, y2, z3 );

};

// Quantize a smooth scalar field into stepped crystal terraces.
// Returns vec2( steppedHeight, crispStepEdge ).
const crystalSteps = ( field, levels, sharpness ) => {

	const scaled = field.mul( levels );
	const base = floor( scaled );
	const frac = fract( scaled );
	const band = mix( float( 0.22 ), float( 0.045 ), sharpness );
	const riser = smoothstep( float( 0.5 ).sub( band ), float( 0.5 ).add( band ), frac );
	const edge = smoothstep( float( 0.0 ), band.mul( 1.45 ), abs( frac.sub( 0.5 ) ) ).oneMinus();
	return vec2( base.add( riser ).div( levels ), edge );

};

// Shared colour regime pipeline applied to optical layers (surface, grain, microscope):
// macro depth of field -> per-channel wavelength drain -> calibrated SEM greyscale -> labels.
// flatFloor suppresses the view-angle grazing rim on flat ground/slide planes so they
// stay dark near-black in SEM mode instead of brightening toward the top of the frame.
function applyRegime( litColour, blurColour, nWorld, viewDir, semDetail, labelTint, shared, flatFloor = false ) {

	const camDist = cameraPosition.length().max( 0.001 );
	const fragDist = cameraPosition.sub( positionWorld ).length();
	const depthErr = abs( fragDist.sub( camDist ) ).div( camDist.mul( 0.65 ).max( 0.001 ) );
	const edgeDist = screenUV.sub( 0.5 ).length();
	const defocus = depthErr.add( smoothstep( 0.34, 0.78, edgeDist ).mul( 0.45 ) );
	const blur = shared.dof.mul( smoothstep( 0.26, 0.98, defocus ) ).clamp( 0, 1 );
	const vignette = blur.mul( smoothstep( 0.36, 0.82, edgeDist ) ).mul( 0.1 ).oneMinus();
	const opticalBase = mix( litColour, blurColour, blur.mul( 0.42 ) ).mul( vignette );

	// Visible channels fail red first, then green, then blue; keep = [1, 1, 1] keeps full true colour.
	const drained = opticalBase.mul( shared.keep );
	const keepPeak = max( shared.keep.x, max( shared.keep.y, shared.keep.z ) );

	// Calibrated linear-space SEM look: dark charcoal substrate, mid-grey surfaces, bright narrow rims.
	const ndv = abs( nWorld.dot( viewDir ) ).clamp( 0, 1 );
	const rim = flatFloor ? float( 0.0 ) : safePow( ndv.oneMinus(), 3.2 );
	const detDir = safeNorm( vec3( - 0.58, 0.68, 0.44 ) );
	const detector = max( nWorld.dot( detDir ), 0.0 );
	const lum = opticalBase.dot( vec3( 0.2126, 0.7152, 0.0722 ) ).clamp( 0, 1.2 );
	const semVal = flatFloor
		? float( 0.014 )
			.add( lum.mul( 0.085 ) )
			.add( semDetail.mul( 0.42 ) )
			.clamp( 0.01, 0.84 )
		: float( 0.022 )
			.add( detector.mul( 0.13 ).mul( lum.mul( 0.45 ).add( 0.55 ) ) )
			.add( rim.mul( 0.74 ) )
			.add( semDetail.mul( 0.24 ).mul( rim.mul( 0.65 ).add( 0.35 ) ) )
			.clamp( 0.01, 0.94 );
	// While light still forms the image (grey below about 0.75) what is left as colour drains is
	// a soft luminance, not an electron picture: rims and edge glow belong to the electron view only.
	// Mixing them in early drew bright wireframe outlines over every specimen near s = -5.9.
	const electron = smoothstep( 0.72, 0.98, shared.grey );
	const softGrey = lum.mul( 0.82 ).add( 0.02 );
	const semCol = vec3( mix( softGrey, semVal, electron ) );

	// Once all visible channels drain to zero, stay at full SEM brightness until label colours enter.
	const monoMix = max( shared.grey, smoothstep( 0.0, 0.14, keepPeak ).oneMinus() );
	const afterGrey = mix( drained, semCol, monoMix );
	const labeled = mix( semCol, semCol.mul( labelTint ).mul( 1.6 ), 0.65 );
	return mix( afterGrey, labeled, shared.labels );

}

// Sunlit shading for surface and grain layers. Follows the real sun elevation at the site:
// direct sunlight drops to zero after sunset, sky ambient shifts to dim bluish starlight,
// and a soft white lamp from the ship keeps the ground beneath the hull legible at night.
function sunShade( albedo, accent, nWorld, viewDir, shared, specStrength, metallic, translucency ) {

	const sunDir = shared.sun;
	const sunColor = shared.sunColor;
	const skyColor = shared.skyColor;
	const daylight = shared.lightInfo.x;
	const skylight = shared.lightInfo.y;
	const lampInt = shared.lightInfo.z;
	const lampSpread = shared.lightInfo.w;

	const ndl = max( nWorld.dot( sunDir ), 0.0 );
	const ndv = max( nWorld.dot( viewDir ), 0.0 );
	const hemi = nWorld.y.mul( 0.5 ).add( 0.5 );

	// Sky fill: dim bluish night sky/starlight (0.082 * 0x8f9dbd ~ 0.028 linear) up to daylight sky.
	const skyGain = mix( float( 0.082 ), float( 0.26 ), skylight );
	const skyAmb = mix( skyColor.mul( 0.38 ), skyColor, hemi ).mul( skyGain );

	// Soft white work-lamp from the ship above/behind the subject at night:
	// forms a gentle pool under the ship at metre scale and broadens evenly in close macro.
	const r2 = positionWorld.x.mul( positionWorld.x ).add( positionWorld.z.mul( positionWorld.z ) );
	const spot = exp( r2.mul( lampSpread ).negate() ).mul( 0.68 ).add( 0.32 );
	const lampDir = safeNorm( viewDir.add( vec3( 0, 0.65, 0 ) ) );
	const ndLamp = max( nWorld.dot( lampDir ), 0.0 );
	const lampCol = vec3( 0.94, 0.96, 1.0 );
	const lampDiffuse = lampCol.mul( ndLamp.mul( 0.85 ).add( 0.15 ) ).mul( lampInt ).mul( spot );

	// Direct sunlight: strictly zero when sun is below the horizon so reddened sunset tint
	// never leaks into night snow or grains.
	const direct = sunColor.mul( ndl.mul( 0.72 ).mul( daylight ) );

	const halfVec = safeNorm( sunDir.add( viewDir ) );
	const ndh = max( nWorld.dot( halfVec ), 0.0 );
	const shininess = mix( float( 18 ), float( 84 ), specStrength );
	const sunSpec = safePow( ndh, shininess ).mul( specStrength ).mul( 0.56 ).mul( daylight );

	const lampHalf = safeNorm( lampDir.add( viewDir ) );
	const ndhLamp = max( nWorld.dot( lampHalf ), 0.0 );
	const lampSpec = safePow( ndhLamp, shininess.mul( 0.65 ) ).mul( specStrength ).mul( 0.36 ).mul( lampInt ).mul( spot );

	const specTint = mix( vec3( 1.0 ), accent, metallic.mul( 0.72 ) );
	// Grazing sky reflection uses skyColor (never below-horizon sunColor).
	const skyFresnel = safePow( ndv.oneMinus(), 4.0 ).mul( specStrength ).mul( mix( float( 0.024 ), float( 0.18 ), skylight ) );
	// Metallic surfaces pick up ambient sky reflectance so iron and graphite stay lustrous.
	const metalEnv = skyColor.mul( accent ).mul( metallic ).mul( mix( float( 0.025 ), float( 0.14 ), skylight ) ).mul( hemi.mul( 0.6 ).add( 0.4 ) );

	// Subsurface warmth strictly from real sunlight (plus subtle soft white lamp scatter at night).
	const wrapLight = max( nWorld.dot( sunDir ).add( 0.45 ), 0.0 ).div( 1.45 );
	const rimTrans = safePow( ndv.oneMinus(), 2.2 ).mul( translucency ).mul( 0.24 );
	const sss = accent.mul( sunColor.mul( wrapLight ).mul( daylight ).add( lampCol.mul( lampInt ).mul( spot ).mul( 0.32 ) ) ).mul( rimTrans );

	const diffuse = albedo.mul( float( 1.0 ).sub( metallic.mul( 0.40 ) ) ).mul( direct.add( skyAmb ).add( lampDiffuse ) );
	return diffuse
		.add( sunColor.mul( specTint ).mul( sunSpec ) )
		.add( lampCol.mul( specTint ).mul( lampSpec ) )
		.add( skyColor.mul( specTint ).mul( skyFresnel ) )
		.add( metalEnv )
		.add( sss );

}

// --- Reusable procedural geometries ------------------------------------------

// Plane with dense central mesh grading smoothly into a wide outer skirt so
// oblique camera angles never see the edge of a slab.
function skirtPlaneGeometry( segments, innerRadius, outerRadius, power = 4 ) {

	const geometry = new THREE.PlaneGeometry( 2, 2, segments, segments );
	geometry.rotateX( - Math.PI / 2 );
	const pos = geometry.attributes.position;
	for ( let i = 0; i < pos.count; i ++ ) {

		const x = pos.getX( i ), z = pos.getZ( i );
		const r = Math.max( Math.abs( x ), Math.abs( z ) );
		const scale = innerRadius + ( outerRadius - innerRadius ) * Math.pow( r, power );
		pos.setXYZ( i, x * scale, 0, z * scale );

	}

	pos.needsUpdate = true;
	geometry.computeVertexNormals();
	return geometry;

}

// Gently arched tapered grass blade / crystal needle standing along +Y, arching toward +Z.
function bladeGeometry() {

	const segs = 6;
	const positions = [], normals = [], uvs = [], indices = [];
	for ( let i = 0; i <= segs; i ++ ) {

		const t = i / segs;
		const width = ( 1 - t * t ) * 0.24 + 0.012;
		const y = t;
		const arch = t * t * 0.32;
		const ny = 0.24 + 0.28 * t, nz = 1;
		const inv = 1 / Math.hypot( ny, nz );
		for ( const side of [ - 1, 1 ] ) {

			positions.push( side * width, y, arch );
			normals.push( side * 0.16, ny * inv, nz * inv );
			uvs.push( side < 0 ? 0 : 1, t );

		}

		if ( i < segs ) {

			const a = i * 2;
			indices.push( a, a + 1, a + 2, a + 1, a + 3, a + 2 );

		}

	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( positions, 3 ) );
	geometry.setAttribute( 'normal', new THREE.Float32BufferAttribute( normals, 3 ) );
	geometry.setAttribute( 'uv', new THREE.Float32BufferAttribute( uvs, 2 ) );
	geometry.setIndex( indices );
	return geometry;

}

// Wrap a base BufferGeometry into an InstancedBufferGeometry with reusable dynamic buffers.
function instancedFrom( base, maxCount ) {

	const geometry = new THREE.InstancedBufferGeometry();
	geometry.copy( base );
	base.dispose();

	const pos = new Float32Array( maxCount * 4 );
	const shape = new Float32Array( maxCount * 4 );
	const col = new Float32Array( maxCount * 4 );
	const posAttr = new THREE.InstancedBufferAttribute( pos, 4 ).setUsage( THREE.DynamicDrawUsage );
	const shapeAttr = new THREE.InstancedBufferAttribute( shape, 4 ).setUsage( THREE.DynamicDrawUsage );
	const colAttr = new THREE.InstancedBufferAttribute( col, 4 ).setUsage( THREE.DynamicDrawUsage );

	geometry.setAttribute( 'iPos', posAttr );
	geometry.setAttribute( 'iShape', shapeAttr );
	geometry.setAttribute( 'iCol', colAttr );
	geometry.instanceCount = maxCount;

	return { geometry, pos, shape, col, posAttr, shapeAttr, colAttr, maxCount };

}

// --- Shared per-layer uniforms -----------------------------------------------

function createSharedUniforms() {

	return {
		weight: uniform( 1 ),
		time: uniform( 0 ),
		pan: uniform( new THREE.Vector2() ),
		sun: uniform( new THREE.Vector3( 0.4, 0.85, 0.34 ).normalize() ),
		sunColor: uniform( new THREE.Color( 1, 0.97, 0.92 ) ),
		skyColor: uniform( new THREE.Color( 0xddeeff ) ),
		lightInfo: uniform( new THREE.Vector4( 1, 1, 0, 2.6 ) ), // daylight, skylight, lampIntensity, lampSpread
		keep: uniform( new THREE.Vector3( 1, 1, 1 ) ),
		grey: uniform( 0 ),
		labels: uniform( 0 ),
		dof: uniform( 0 ),
		flatten: uniform( 0 ),
		reveal: uniform( 0.5 ),
		view: uniform( new THREE.Vector2( 10, 0 ) ), // view width and instrument resolution, local units
		trueColor: uniform( new THREE.Color( 0.8, 0.78, 0.72 ) ),
		groundColor: uniform( new THREE.Color( 0.8, 0.78, 0.72 ) ),
		accentColor: uniform( new THREE.Color( 0.95, 0.93, 0.88 ) ),
		mode: uniform( new THREE.Vector4( 0, 0, 0, 0 ) ), // leaf, water, ice, glass
		habit: uniform( new THREE.Vector4( 6, 0.55, 0.7, 0.7 ) ), // symmetry, cleavage, specular, translucency
		extras: uniform( new THREE.Vector4( 0, 0, 0, 0 ) ), // metallic, hot, salt, seedPhase
		kindA: uniform( new THREE.Vector4( 0, 0, 0, 0 ) ), // quartz, calcite, feldspar, olivine
		kindB: uniform( new THREE.Vector4( 0, 0, 0, 0 ) ), // halite, hematite, iron, graphite
		kindC: uniform( new THREE.Vector4( 0, 0, 0.5, 1.15 ) ) // sulfur, opaque, transGain, microDepth
	};

}

function applySiteUniforms( shared, profile ) {

	shared.trueColor.value.copy( profile.trueColor );
	shared.groundColor.value.copy( profile.groundColor );
	shared.accentColor.value.copy( profile.accentColor );
	shared.mode.value.set( profile.isLeaf, profile.isWater, profile.isIce, profile.isGlass );
	shared.habit.value.set( profile.spec.symmetry, profile.spec.cleavage, profile.spec.specular, profile.spec.translucency );
	shared.extras.value.set( profile.spec.metallic, profile.hot, profile.salt, profile.seedPhase );
	shared.kindA.value.set( profile.isQuartz, profile.isCalcite, profile.isFeldspar, profile.isOlivine );
	shared.kindB.value.set( profile.isHalite, profile.isHematite, profile.isIron, profile.isGraphite );
	shared.kindC.value.set( profile.isSulfur, profile.isOpaque, profile.spec.transGain, profile.spec.microDepth );

}

function applyFrameUniforms( shared, frame, top, bottom, flattenLead = 0.35, unitLog = ( top + bottom ) * 0.5 ) {

	shared.weight.value = frame.weight ?? 1;
	shared.time.value = frame.time ?? 0;

	const panX = frame.pan?.x ?? 0;
	const panZ = frame.pan?.z ?? 0;
	shared.pan.value.set( wrapCpu( panX ), wrapCpu( panZ ) );

	if ( frame.sun ) shared.sun.value.copy( frame.sun ).normalize();
	if ( frame.sunColour ) shared.sunColor.value.copy( frame.sunColour );

	const c = frame.colour;
	if ( c ) {

		const k = c.keep;
		if ( k ) shared.keep.value.set( k[ 0 ], k[ 1 ], k[ 2 ] );
		shared.grey.value = c.grey ?? 0;
		shared.labels.value = c.labels ?? 0;
		shared.dof.value = c.depthOfField ?? 0;

	}

	const s = frame.s ?? ( top + bottom ) * 0.5;
	if ( frame.lighting ) {

		shared.lightInfo.value.set(
			frame.lighting.daylight ?? 1,
			frame.lighting.skylight ?? 1,
			frame.lighting.lampIntensity ?? 0,
			frame.lighting.lampSpread ?? 2.6
		);
		if ( frame.lighting.skyColor ) shared.skyColor.value.copy( frame.lighting.skyColor );

	} else {

		const elev = shared.sun.value.y;
		const daylight = THREE.MathUtils.smoothstep( elev, - 0.015, 0.08 );
		const skylight = THREE.MathUtils.smoothstep( elev, - 0.20, 0.16 );
		const depth = THREE.MathUtils.clamp( - s, 0, 4 );
		const instrument = Math.max( c?.grey ?? 0, c?.labels ?? 0, THREE.MathUtils.smoothstep( - s, 3.4, 4.1 ) );
		const lamp = ( 1 - daylight ) * ( 1 - instrument ) * ( 0.042 * Math.pow( 1.58, depth ) );
		const spread = THREE.MathUtils.lerp( 2.6, 0.32, THREE.MathUtils.smoothstep( depth, 0.4, 3.2 ) );
		shared.lightInfo.value.set( daylight, skylight, lamp, spread );
		shared.skyColor.value.setHex( 0x8f9dbd ).lerp( scratchA.setHex( 0xddeeff ), skylight );

	}

	// Compress outgoing 3D relief smoothly before the next deeper layer starts fading in
	// so shallower meshes never protrude into the camera lens or depth-occlude the handoff.
	shared.flatten.value = THREE.MathUtils.smoothstep( bottom + FADE + flattenLead - s, 0, FADE * 1.15 );
	// Progress from top (0) to bottom (1) of this layer's span.
	shared.reveal.value = THREE.MathUtils.clamp( ( top - s ) / Math.max( 0.01, top - bottom ), 0, 1 );
	// Light resolves about a quarter micron (half a wavelength); an electron microscope resolves
	// sub-nanometre steps. Using 0.15 nm once the electron view takes over keeps s = -7.5 (31.6 nm
	// wide) crisp instead of blurring the finite-difference step across dozens of pixels.
	const electron = THREE.MathUtils.smoothstep( ( c?.grey ?? 0 ) + ( c?.labels ?? 0 ), 0.55, 1.0 );
	const resolution = THREE.MathUtils.lerp( 2.5e-7, 1.5e-10, electron );
	shared.view.value.set( Math.pow( 10, s - unitLog ), resolution / Math.pow( 10, unitLog ) );

}

function stepBounds( plan, id ) {

	const fallback = DEFAULT_STEPS[ id ];
	const found = plan?.steps?.find( step => step.id === id );
	return {
		top: found?.top ?? fallback.top,
		bottom: found?.bottom ?? fallback.bottom,
		unitLog: fallback.unitLog
	};

}

// =============================================================================
// Layer 1: surface (3 m -> 1 cm, unitLog = -0.8, 1 unit = 15.8 cm)
// =============================================================================

function createSurfaceLayer() {

	const group = new THREE.Group();
	group.name = 'Micro surface';
	const shared = createSharedUniforms();
	const bounds = { ...DEFAULT_STEPS.surface };

	// Animated seawater ripple field shared across slab, foam bubbles and surface normals.
	const waterWave = ( p, t ) => {

		const w1 = sin( p.dot( vec2( 1.9, 0.85 ) ).sub( t.mul( 2.2 ) ) ).mul( 0.45 );
		const w2 = sin( p.dot( vec2( - 1.3, 2.35 ) ).sub( t.mul( 2.8 ) ) ).mul( 0.32 );
		const w3 = sin( p.dot( vec2( 3.7, - 2.9 ) ).add( t.mul( 3.6 ) ) ).mul( 0.16 );
		const w4 = sin( p.dot( vec2( - 5.4, - 4.1 ) ).sub( t.mul( 4.9 ) ) ).mul( 0.08 );
		return w1.add( w2 ).add( w3 ).add( w4 );

	};

	// Exact ground elevation shared by the slab, grounded scatter grains and blades so
	// every object sits firmly on the terrain and never floats above it.
	const surfaceRelief = ( worldXZ, localRadius ) => {

		const seedZ = shared.extras.w;
		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const isIce = shared.mode.z;
		const isGlass = shared.mode.w;
		const isHalite = shared.kindB.x;
		const isSandy = shared.kindA.x.add( shared.kindA.y ).add( shared.kindA.w ).add( shared.kindB.y ).clamp( 0, 1 );

		const landBump = fbm2( worldXZ.mul( 0.16 ), seedZ ).mul( 0.065 )
			.add( fbm2( worldXZ.mul( 0.72 ), seedZ.add( 5.1 ) ).mul( 0.015 ) );
		const windRip = sin( worldXZ.x.mul( 2.1 ).add( worldXZ.y.mul( 0.65 ) ).add( fbm2( worldXZ.mul( 0.35 ), seedZ ).mul( 2.6 ) ) )
			.mul( 0.018 ).mul( isSandy );
		const drift = fbm2( vec2( worldXZ.x.mul( 0.14 ), worldXZ.y.mul( 0.34 ) ), seedZ ).mul( 0.08 );
		const waveH = waterWave( worldXZ.mul( 0.65 ), shared.time ).mul( 0.062 );
		const polyField = voronoi2( worldXZ.mul( 0.48 ), float( 0.82 ) );
		const glassH = smoothstep( 0.0, 0.14, polyField.y ).mul( 0.055 ).add( fbm2( worldXZ.mul( 0.38 ), seedZ ).mul( 0.022 ) );
		// Salt-pan polygons raise crusty evaporite rims around shallow flat interiors.
		const saltRim = smoothstep( 0.14, 0.02, polyField.y ).mul( 0.032 ).mul( isHalite );

		const raw = mix(
			mix(
				mix( landBump.add( windRip ).add( saltRim ), glassH, isGlass ),
				drift,
				isIce
			),
			waveH,
			isWater
		).mul( isLeaf.mul( 0.45 ).oneMinus() );

		const farDamp = smoothstep( 24, 130, localRadius ).oneMinus();
		return raw.mul( farDamp ).mul( shared.flatten.oneMinus() );

	};

	// --- 1A. Continuous ground slab ---
	const slabGeo = skirtPlaneGeometry( 112, 18, 420, 4 );
	const slabMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: false, depthWrite: false } );
	{

		const p = positionGeometry.xz.add( shared.pan );
		const seedZ = shared.extras.w;
		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const isIce = shared.mode.z;
		const isGlass = shared.mode.w;
		const isQuartz = shared.kindA.x;
		const isCalcite = shared.kindA.y;
		const isFeldspar = shared.kindA.z;
		const isOlivine = shared.kindA.w;
		const isHalite = shared.kindB.x;
		const isHematite = shared.kindB.y;
		const isIron = shared.kindB.z;
		const isGraphite = shared.kindB.w;
		const isSulfur = shared.kindC.x;

		const yLocal = surfaceRelief( p, positionGeometry.xz.length() );
		slabMat.positionNode = vec3( positionGeometry.x, yLocal, positionGeometry.z );

		const vCoord = varying( p );
		const vRelief = varying( yLocal );
		const fp = vCoord;

		// Shared procedural basis fields evaluated once and combined into distinct ground types.
		const fbmCoarse = fbm2( fp.mul( 0.45 ), seedZ );
		const fbmMed = fbm2( fp.mul( 2.4 ), seedZ.add( 4.1 ) );
		const fbmFine = fbm2( fp.mul( 12.0 ), seedZ.add( 9.3 ) );
		// Two granular scales fade smoothly across s = 0 -> -2 so sand/grit never feels repeated.
		const grainMed = voronoi2( fp.mul( 4.6 ), float( 0.90 ) );
		const grainFine = voronoi2( fp.mul( 17.5 ), float( 0.92 ) );
		// Polygon network is used ONLY for halite salt-pan rims, basalt-glass quench cracks, and faint ice seams.
		const polyNet = voronoi2( fp.mul( 0.48 ), float( 0.82 ) );

		// Blend gently from site.groundColour toward material trueColour so brightness stays continuous with s = 1.
		const revealMix = shared.reveal.mul( 0.30 ).add( 0.04 );
		// A salt pan is white crust whatever ground it lies on, so halite leaves the ground colour
		// over the first half decade instead of staying red-brown on Mars or beige on a beach.
		const saltReveal = isHalite.mul( smoothstep( 0.04, 0.40, shared.reveal ) );
		const saltMix = saltReveal.mul( 0.96 );
		const bulk = mix( mix( shared.groundColor, shared.trueColor, revealMix ), shared.trueColor, saltMix );
		const gLum = shared.groundColor.dot( vec3( 0.2126, 0.7152, 0.0722 ) ).max( 0.015 );
		const tLum = shared.trueColor.dot( vec3( 0.2126, 0.7152, 0.0722 ) ).max( 0.015 );
		// Hue-matched tint carries the material's true hue at the ground's luminance (vital for sulfur on dark rock).
		const hueMatched = shared.trueColor.mul( gLum.div( tLum ).clamp( 0.2, 2.2 ) );
		const grainBlend = smoothstep( 0.15, 0.92, shared.reveal );

		// Packed rounded grain bed (quartz sand, calcite sand, olivine green sand).
		const domeMed = smoothstep( 0.62, 0.08, grainMed.x );
		const domeFine = smoothstep( 0.62, 0.08, grainFine.x );
		const sandDome = mix( domeMed, domeFine, grainBlend.mul( 0.65 ).add( 0.2 ) );
		// Tone varies smoothly, never by Voronoi cell: a flat tone per cell read as a flat-shaded
		// polygon tiling at s = -1. The cell distance (continuous) only rounds the grains.
		const sandVar = fbmMed.mul( 0.2 ).add( fbmFine.mul( 0.14 ) ).add( 1.0 )
			.mul( domeFine.mul( 0.1 ).add( 0.94 ) );
		const ripple = sin( fp.x.mul( 2.1 ).add( fp.y.mul( 0.65 ) ).add( fbmCoarse.mul( 2.6 ) ) ).mul( 0.5 ).add( 0.5 );
		const fineRipple = sin( fp.x.mul( 9.5 ).add( fp.y.mul( 3.2 ) ).add( fbmMed.mul( 2.0 ) ) ).mul( 0.5 ).add( 0.5 );

		// 1. Quartz: warm wind-rippled rounded frosted sand grains.
		const qGrainTint = mix( bulk.mul( 0.84 ), shared.accentColor.mul( 0.95 ), smoothstep( 0.55, 0.95, grainFine.z ).mul( domeFine ).mul( 0.35 ) );
		const quartzCol = qGrainTint.mul( sandVar ).mul( sandDome.mul( 0.32 ).add( 0.72 ) )
			.mul( ripple.mul( 0.16 ).add( fineRipple.mul( 0.06 ) ).add( 0.88 ) );

		// 2. Calcite: paler ivory carbonate sand with bright shell grit flecks & rhombic cleavage glints.
		const shellFleck = smoothstep( 0.82, 0.96, grainFine.z ).mul( domeFine );
		const rhombGlint = smoothstep( 0.86, 0.98, grainMed.z ).mul( smoothstep( 0.35, 0.08, grainMed.x ) );
		const calciteBase = mix( bulk.mul( vec3( 1.03, 1.02, 0.99 ) ), shared.accentColor, shared.reveal.mul( 0.36 ) );
		const calciteCol = mix(
			calciteBase.mul( sandVar ).mul( sandDome.mul( 0.28 ).add( 0.76 ) ).mul( ripple.mul( 0.12 ).add( 0.92 ) ),
			shared.accentColor.mul( 1.15 ),
			max( shellFleck.mul( 0.55 ), rhombGlint.mul( 0.45 ) )
		);

		// 3. Feldspar: angular blocky granitic grit with crisp flat clast facets (no mud cracks).
		// Granite grit: pink-white feldspar mottled with grey quartz and dark mica flecks.
		const blockyFacet = smoothstep( - 0.25, 0.3, fbmMed ).mul( 0.26 ).add( 0.84 ).mul( fbmFine.mul( 0.16 ).add( 1.0 ) )
			.mul( pinpointSparkle( fp.mul( 14.0 ), float( 0.7 ) ).mul( 0.62 ).oneMinus() );
		const twinStripe = sin( fp.x.mul( 28.0 ).add( fbmMed.mul( 6.0 ) ) ).mul( 0.5 ).add( 0.5 ).mul( domeMed );
		const feldTone = mix( bulk.mul( 0.86 ), bulk.mul( 1.12 ), twinStripe.mul( 0.28 ) );
		const feldsparCol = feldTone.mul( blockyFacet ).mul( fbmFine.mul( 0.14 ).add( 0.94 ) );

		// 4. Olivine: rich bottle-green & golden-peridot volcanic sand with tiny dark basalt specks.
		const darkSpeck = smoothstep( 0.84, 0.94, grainFine.z ).mul( domeFine );
		const olivBase = mix( hueMatched, shared.trueColor, revealMix.mul( 0.85 ).add( 0.15 ) );
		const olivGrain = mix( olivBase.mul( vec3( 0.78, 0.92, 0.68 ) ), shared.accentColor.mul( 0.92 ), grainFine.z.mul( domeFine ).mul( 0.58 ) );
		const olivineCol = mix(
			olivGrain.mul( sandDome.mul( 0.34 ).add( 0.70 ) ).mul( ripple.mul( 0.14 ).add( 0.90 ) ),
			olivBase.mul( 0.28 ),
			darkSpeck.mul( 0.75 )
		);

		// 5. Halite: classic salt-pan evaporite polygons with raised bright crusty salt pressure ridges.
		const saltRidge = smoothstep( 0.14, 0.024, polyNet.y );
		const saltSeam = smoothstep( 0.024, 0.004, polyNet.y );
		const saltSpark = pinpointSparkle( fp.mul( 24.0 ), float( 0.72 ) );
		const saltFlat = mix( bulk, shared.accentColor, saltReveal.mul( 0.28 ) )
			.mul( fbmMed.mul( 0.10 ).add( 0.99 ) ).mul( fbmFine.mul( 0.10 ).add( 0.96 ) );
		const saltCrust = mix( bulk.mul( 1.28 ), shared.accentColor.mul( 1.15 ), shared.reveal.mul( 0.45 ).add( 0.28 ) );
		const haliteCol = mix(
			mix( saltFlat, saltCrust, saltRidge.mul( 0.85 ) ),
			bulk.mul( 0.34 ),
			saltSeam.mul( 0.72 )
		).add( shared.accentColor.mul( saltSpark ).mul( 0.22 ) );

		// 6. Hematite: fine wind-rippled Martian red dust studded with tiny dark metallic spherules.
		const dustRipple = sin( fp.x.mul( 3.0 ).add( fp.y.mul( 1.3 ) ).add( fbmCoarse.mul( 3.2 ) ) ).mul( 0.5 ).add( 0.5 );
		const fineDust = fbmFine.mul( 0.14 ).add( fbmMed.mul( 0.12 ) ).add( 0.96 );
		const microSpherule = pinpointSparkle( fp.mul( 9.5 ), float( 0.74 ) ).max( pinpointSparkle( fp.mul( 22.0 ), float( 0.80 ) ) );
		const marsDust = bulk.mul( vec3( 1.08, 0.92, 0.86 ) ).mul( dustRipple.mul( 0.20 ).add( 0.86 ) ).mul( fineDust );
		const hematiteCol = mix( marsDust, vec3( 0.07, 0.072, 0.085 ), microSpherule.mul( 0.82 ) );

		// 7. Iron: impact-gardened metallic regolith with circular micro-craters and crisp metal dust glints.
		const cratA = cellLocal( fp.mul( 1.7 ) );
		const cratR = cratA.delta.length();
		const cratHas = smoothstep( 0.52, 0.58, cratA.id );
		const cratBowl = smoothstep( 0.24, 0.04, cratR ).mul( cratHas );
		const cratRim = smoothstep( 0.08, 0.0, abs( cratR.sub( 0.21 ) ) ).mul( cratHas );
		const metalFleck = pinpointSparkle( fp.mul( 28.0 ), float( 0.76 ) );
		const ironBase = bulk.mul( fbmFine.mul( 0.18 ).add( 0.96 ) ).mul( fbmMed.mul( 0.22 ).add( 0.94 ) );
		const ironCol = ironBase.mul( cratBowl.mul( 0.34 ).oneMinus() ).mul( cratRim.mul( 0.22 ).add( 1.0 ) )
			.add( shared.accentColor.mul( metalFleck ).mul( 0.24 ) );

		// 8. Graphite: bed of overlapping dark shiny platy flakes (no mud cracks, no big specular blotches).
		// Graphite powder and flakes: a soft smeared sheen with scattered small glints, not tiles.
		const flakeShade = fbmMed.mul( 0.34 ).add( 1.0 ).mul( fbmFine.mul( 0.22 ).add( 1.0 ) );
		const flakeGlint = pinpointSparkle( fp.mul( 20.0 ), float( 0.8 ) );
		const graphiteBase = mix( bulk.mul( 0.78 ), shared.trueColor, float( 0.38 ).add( shared.reveal.mul( 0.35 ) ) );
		const graphiteCol = graphiteBase.mul( flakeShade ).add( shared.accentColor.mul( flakeGlint ).mul( 0.22 ) );

		// 9. Sulfur: encrusted volcanic fumarole yellow sulfur crusts over dark rock.
		const crustPatch = smoothstep( - 0.18, 0.34, fbmMed.add( fbmFine.mul( 0.42 ) ) );
		const sulfYellow = mix( hueMatched.mul( vec3( 1.18, 1.08, 0.42 ) ), shared.trueColor, revealMix.mul( 0.85 ).add( 0.15 ) );
		const sulfRock = shared.groundColor.mul( 0.62 ).mul( fbmFine.mul( 0.16 ).add( 0.92 ) );
		const sulfSpark = pinpointSparkle( fp.mul( 22.0 ), float( 0.78 ) );
		const sulfurCol = mix( sulfRock, sulfYellow.mul( sandDome.mul( 0.22 ).add( 0.84 ) ), crustPatch.mul( 0.82 ).add( 0.18 ) )
			.add( shared.accentColor.mul( sulfSpark ).mul( 0.16 ) );

		// 10. Basalt-glass: smooth amorphous obsidian / ropy pahoehoe crust, vesicles, quench cracks, lava glow if hot.
		const subCrack = voronoi2( fp.mul( 1.85 ), float( 0.80 ) );
		const fissure = smoothstep( 0.0, 0.08, polyNet.y ).oneMinus()
			.max( smoothstep( 0.0, 0.04, subCrack.y ).oneMinus().mul( 0.65 ) );
		const flowRope = sin( fp.x.mul( 2.8 ).add( fbmCoarse.mul( 4.2 ) ) ).mul( 0.5 ).add( 0.5 );
		const vesCell = cellLocal( fp.mul( 5.4 ) );
		const vesPit = smoothstep( 0.19, 0.07, vesCell.delta.length() ).mul( smoothstep( 0.56, 0.62, vesCell.id ) );
		const pulse = sin( shared.time.mul( 1.8 ).add( polyNet.z.mul( 6.28 ) ) ).mul( 0.22 ).add( 0.88 );
		const lavaGlow = vec3( 2.8, 0.48, 0.055 ).mul( fissure ).mul( shared.extras.y ).mul( pulse );
		const glassSurf = shared.trueColor.mul( flowRope.mul( 0.20 ).add( 0.86 ) ).mul( vesPit.mul( 0.55 ).oneMinus() );
		const glassCol = mix( glassSurf, shared.groundColor.mul( 0.22 ), fissure );

		// 11. Ice: granular snowfield with wind-packed snow grains and circular pinpoint frost sparkles (zero squares).
		const snowSpark = pinpointSparkle( fp.mul( 22.0 ), float( 0.74 ) )
			.max( pinpointSparkle( fp.mul( 52.0 ), float( 0.82 ) ).mul( 0.75 ) );
		const iceSeam = smoothstep( 0.0, 0.032, polyNet.y ).oneMinus().mul( shared.reveal.oneMinus() ).mul( 0.22 );
		const snowGrain = domeFine.mul( 0.14 ).add( 0.90 );
		const snowCol = mix( bulk.mul( vec3( 0.84, 0.92, 1.0 ) ), shared.accentColor, smoothstep( - 0.25, 0.40, fbmFine ).mul( 0.55 ) )
			.mul( snowGrain )
			.mul( iceSeam.oneMinus() )
			.add( vec3( 0.75, 0.88, 1.0 ).mul( snowSpark ).mul( 0.36 ) );

		// 12. Leaf: forest floor (organic mossy humus, dappled grass-blade shadow and leaf litter).
		const humusMacro = fbm2( fp.mul( 0.32 ), seedZ.add( 1.7 ) );
		const mossPatch = smoothstep( - 0.15, 0.38, fbm2( fp.mul( 0.85 ), seedZ.add( 4.3 ) ) );
		const leafDapple = fbm2( fp.mul( 3.4 ).add( vec2( humusMacro.mul( 1.6 ), mossPatch.mul( 1.1 ) ) ), seedZ.add( 8.2 ) );
		const grassHatch = sin( fp.x.mul( 2.8 ).add( fbm2( fp.mul( 1.9 ), seedZ ).mul( 3.2 ) ) )
			.mul( cos( fp.y.mul( 3.1 ).sub( fbm2( fp.mul( 2.1 ), seedZ.add( 2.4 ) ).mul( 2.9 ) ) ) );
		const fineLoam = fbm2( fp.mul( 16.0 ), seedZ.add( 12.1 ) );
		const dryLitterPatch = smoothstep( 0.22, 0.62, leafDapple ).mul( shared.reveal.mul( 0.65 ).oneMinus() );

		const richHumus = shared.groundColor.mul( vec3( 0.56, 0.5, 0.38 ) );
		const dryLeafCol = shared.groundColor.mul( vec3( 0.88, 0.72, 0.42 ) );
		const mossCol = mix( shared.groundColor.mul( 0.96 ), shared.trueColor.mul( 1.04 ), shared.reveal.mul( 0.65 ).add( 0.28 ) );
		let leafBedCol = mix( richHumus, mossCol, mossPatch.mul( 0.78 ).add( shared.reveal.mul( 0.22 ) ) );
		leafBedCol = mix( leafBedCol, dryLeafCol, dryLitterPatch.mul( 0.48 ) );
		leafBedCol = leafBedCol.mul( grassHatch.mul( 0.16 ).add( fineLoam.mul( 0.14 ) ).add( 0.96 ) );
		// As the layer fades in over the ground scene it must show the meadow's own mean colour; the
		// humus, moss and litter come in over the next decade instead of darkening the handover.
		// site.groundColour is the biome's reference colour; the ground scene renders a sunlit meadow
		// about 3.6x, 2.2x, 1.7x brighter per channel (linear, measured on Earth's forest landing), so
		// the meadow albedo carries that ratio in daylight and the crossfade keeps its brightness and hue.
		const meadowLift = mix( vec3( 1.0 ), vec3( 3.6, 2.24, 1.7 ), shared.lightInfo.x );
		const meadow = shared.groundColor.mul( meadowLift ).min( 0.9 ).mul( leafDapple.mul( 0.14 ).add( fineLoam.mul( 0.08 ) ).add( 1.0 ) );
		leafBedCol = mix( meadow, leafBedCol, smoothstep( 0.02, 0.42, shared.reveal ) );

		// 13. Seawater: open sea surface with multi-scale gravity & capillary waves and organic lacy foam streaks.
		const t = shared.time;
		const ripA = fbm2( fp.mul( 1.6 ).add( vec2( t.mul( 0.38 ), t.mul( - 0.22 ) ) ), seedZ );
		const ripB = fbm2( fp.mul( 6.4 ).sub( vec2( t.mul( 0.55 ), t.mul( 0.41 ) ) ), seedZ.add( 2.7 ) );
		const capWave = sin( fp.dot( vec2( 9.2, - 6.8 ) ).sub( t.mul( 4.2 ) ) ).mul( 0.5 ).add( 0.5 );
		const foamNoise = fbm2( fp.mul( 2.6 ).add( vec2( ripA.mul( 0.45 ), t.mul( - 0.16 ) ) ), seedZ.add( 6.1 ) );
		const crest = smoothstep( 0.22, 0.80, waterWave( fp.mul( 0.65 ), t ).add( ripA.mul( 0.35 ) ) );
		const lace = smoothstep( 0.22, 0.58, foamNoise ).mul( smoothstep( 0.38, 0.76, ripB.mul( 0.5 ).add( 0.5 ) ) );
		const foamAmt = crest.mul( lace ).mul( shared.extras.z.mul( 0.65 ).add( 0.35 ) ).clamp( 0, 0.84 );
		const waterBody = mix( shared.trueColor.mul( 0.56 ), shared.accentColor.mul( 0.78 ), smoothstep( - 0.35, 0.68, ripA.add( capWave.mul( 0.18 ) ) ) );
		const waterCol = mix( waterBody, vec3( 0.88, 0.95, 0.98 ), foamAmt );

		const albedo = quartzCol.mul( isQuartz )
			.add( calciteCol.mul( isCalcite ) )
			.add( feldsparCol.mul( isFeldspar ) )
			.add( olivineCol.mul( isOlivine ) )
			.add( haliteCol.mul( isHalite ) )
			.add( hematiteCol.mul( isHematite ) )
			.add( ironCol.mul( isIron ) )
			.add( graphiteCol.mul( isGraphite ) )
			.add( sulfurCol.mul( isSulfur ) )
			.add( glassCol.mul( isGlass ) )
			.add( snowCol.mul( isIce ) )
			.add( leafBedCol.mul( isLeaf ) )
			.add( waterCol.mul( isWater ) );

		// Per-material micro-normal perturbation. For graphite, tilt each small flake cell
		// independently so light catches discrete shiny flakes rather than giant smooth blotches.
		const eps = float( 0.035 );
		const nXLand = fbm2( fp.add( vec2( eps, 0 ) ).mul( 4.2 ), seedZ ).sub( fbm2( fp.sub( vec2( eps, 0 ) ).mul( 4.2 ), seedZ ) );
		const nZLand = fbm2( fp.add( vec2( 0, eps ) ).mul( 4.2 ), seedZ ).sub( fbm2( fp.sub( vec2( 0, eps ) ).mul( 4.2 ), seedZ ) );
		const flakeTilt = vec2( fbmFine, fbmMed ).mul( 0.7 ).mul( isGraphite );
		const sandSlope = vec2( sin( fp.x.mul( 2.1 ).add( fp.y.mul( 0.65 ) ).add( fbmCoarse.mul( 2.6 ) ) ).mul( 0.18 ), fbmFine.mul( 0.24 ) )
			.mul( isQuartz.add( isCalcite ).add( isOlivine ).add( isHematite ).clamp( 0, 1 ) );
		const wp = fp.mul( 0.65 );
		const nXWater = waterWave( wp.add( vec2( eps, 0 ) ), t ).sub( waterWave( wp.sub( vec2( eps, 0 ) ), t ) ).mul( 1.8 )
			.add( ripB.mul( 0.28 ) );
		const nZWater = waterWave( wp.add( vec2( 0, eps ) ), t ).sub( waterWave( wp.sub( vec2( 0, eps ) ), t ) ).mul( 1.8 )
			.sub( ripA.mul( 0.28 ) );
		const landGain = float( 0.85 ).add( fissure.mul( isGlass ).mul( 1.1 ) ).add( saltRidge.mul( isHalite ).mul( 0.85 ) );
		const nX = mix( nXLand.mul( landGain ).add( flakeTilt.x ).add( sandSlope.x ), nXWater.mul( 1.4 ), isWater );
		const nZ = mix( nZLand.mul( landGain ).add( flakeTilt.y ).add( sandSlope.y ), nZWater.mul( 1.4 ), isWater );
		const nLocal = safeNorm( vec3( nX.negate(), float( 1.0 ), nZ.negate() ) );
		const nWorld = safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );

		// Damp broad specular on matte dusty/sandy surfaces while keeping crisp glints on glass, water, graphite and iron.
		const matSpec = mix( shared.habit.z, float( 0.22 ), isHematite.add( isQuartz.mul( 0.55 ) ).add( isSulfur.mul( 0.35 ) ).clamp( 0, 1 ) );
		const specScale = mix( matSpec, float( 0.96 ), isWater )
			.mul( mix( float( 1 ), float( 0.25 ), foamAmt.mul( isWater ) ) )
			.mul( mix( float( 1 ), float( 0.42 ), isGraphite ) );
		// Crystalline salt pans scatter night sky and ship work-lamp light strongly so halite
		// reads pale rather than mid-grey at night while keeping daytime exposure unchanged.
		const saltNight = shared.lightInfo.x.oneMinus().mul( saltReveal );
		const saltR2 = positionWorld.x.mul( positionWorld.x ).add( positionWorld.z.mul( positionWorld.z ) );
		const saltSpot = exp( saltR2.mul( shared.lightInfo.w ).mul( - 0.42 ) ).mul( 0.38 ).add( 0.62 );
		const saltLampDir = safeNorm( viewDir.add( vec3( 0, 0.72, 0 ) ) );
		const saltNdl = max( nWorld.dot( saltLampDir ), 0.0 ).mul( 0.48 ).add( 0.52 );
		const saltNightGlow = albedo.mul( vec3( 0.46, 0.49, 0.54 ) ).mul( saltNdl ).mul( saltSpot ).mul( saltNight );
		const lit = sunShade( albedo, shared.accentColor, nWorld, viewDir, shared, specScale, shared.extras.x, shared.habit.w )
			.add( lavaGlow.mul( isGlass ) )
			.add( saltNightGlow );
		const blurTarget = sunShade( bulk, shared.accentColor, vec3( 0, 1, 0 ), viewDir, shared, float( 0.16 ), shared.extras.x, shared.habit.w )
			.add( lavaGlow.mul( 0.45 ).mul( isGlass ) )
			.add( bulk.mul( vec3( 0.46, 0.49, 0.54 ) ).mul( saltSpot ).mul( saltNight ) );
		const semDetail = sandDome.oneMinus().mul( 0.45 ).add( vRelief.abs().mul( 1.2 ) ).clamp( 0, 1 );

		const leafDetail = max( abs( grassHatch ).mul( 0.85 ), max( dryLitterPatch, mossPatch.mul( 0.7 ) ) );
		const detailContrast = mix(
			mix(
				max(
					sandDome.mul( 0.55 ),
					max( saltRidge.mul( isHalite ), max( fissure.mul( isGlass ), snowSpark.mul( isIce ) ) )
				),
				leafDetail,
				isLeaf
			),
			foamAmt.max( crest.mul( 0.65 ) ),
			isWater
		).clamp( 0, 1 );
		const detailLead = smoothstep( 0.0, 0.2, shared.weight ).mul( 0.45 );
		const slabAlpha = mix( shared.weight, max( shared.weight, detailLead ), detailContrast );

		slabMat.colorNode = applyRegime( lit, blurTarget, nWorld, viewDir, semDetail, shared.trueColor, shared, true );
		slabMat.opacityNode = slabAlpha;

	}

	const slabMesh = new THREE.Mesh( slabGeo, slabMat );
	slabMesh.name = 'Surface slab';
	slabMesh.renderOrder = - 40;
	slabMesh.frustumCulled = false;
	slabMesh.raycast = () => {};
	group.add( slabMesh );

	// --- 1B. Grounded per-material grains, shell/rhomb fragments, spherules, flakes, snow, foam bubbles, fallen leaves ---
	const SCATTER_COUNT = 840;
	const scatterBuf = instancedFrom( new THREE.IcosahedronGeometry( 1, 2 ), SCATTER_COUNT );
	const scatterMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: true, depthWrite: true } );
	{

		const iPos = attribute( 'iPos', 'vec4' ); // x, yOffset, z, scale
		const iShape = attribute( 'iShape', 'vec4' ); // yaw, aspectY, phase, tile
		const iCol = attribute( 'iCol', 'vec4' ); // r, g, b, subtype / angularity

		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const isIce = shared.mode.z;
		const isGlass = shared.mode.w;
		const isCalcite = shared.kindA.y;
		const isFeldspar = shared.kindA.z;
		const isHalite = shared.kindB.x;
		const isHematite = shared.kindB.y;
		const isGraphite = shared.kindB.w;
		const tile = iShape.w.max( 0.5 );

		const relXZ = wrapCentered( iPos.xz.sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.78, 0.98, edgeR ).oneMinus();
		const groundY = surfaceRelief( relXZ.add( shared.pan ), relXZ.length() );

		const p0 = positionGeometry;
		const ang = p0.z.atan( p0.x.add( 0.000001 ) );
		const hexLobe = cos( ang.mul( 6.0 ) ).mul( 0.22 ).add( 0.88 );
		const hexSector = abs( fract( ang.div( TAU / 6.0 ).add( 0.5 ) ).sub( 0.5 ) ).mul( TAU / 6.0 );
		const hexPlate = float( 0.866 ).div( cos( hexSector ).max( 0.45 ) ).clamp( 0.76, 1.14 );
		const bump = mx_noise_float( p0.mul( 1.85 ).add( vec3( iShape.z.mul( 7.3 ), iShape.z.mul( 3.1 ), shared.extras.w ) ) );
		const rounded = p0.mul( bump.mul( 0.16 ).add( 1.0 ) );
		const angular = vec3(
			sign( p0.x ).mul( safePow( abs( p0.x ), 0.52 ) ),
			sign( p0.y ).mul( safePow( abs( p0.y ), 0.50 ) ),
			sign( p0.z ).mul( safePow( abs( p0.z ), 0.52 ) )
		).mul( 0.92 );
		const cubeSalt = vec3(
			sign( p0.x ).mul( safePow( abs( p0.x ), 0.36 ) ),
			sign( p0.y ).mul( safePow( abs( p0.y ), 0.36 ) ),
			sign( p0.z ).mul( safePow( abs( p0.z ), 0.36 ) )
		).mul( 0.88 );

		// Calcite pieces: 75/105 degree sheared rhombohedron OR thin arched shell fragment (iCol.w >= 0.5).
		const isShellFrag = smoothstep( 0.4, 0.6, iCol.w ).mul( isCalcite );
		const rhombPiece = vec3(
			cubeSalt.x.add( cubeSalt.y.mul( 0.28 ) ).add( cubeSalt.z.mul( 0.24 ) ),
			cubeSalt.y.mul( 0.78 ),
			cubeSalt.z.mul( 0.96 ).add( cubeSalt.y.mul( 0.14 ) )
		);
		const shellArc = p0.x.mul( p0.x ).add( p0.z.mul( p0.z ) ).mul( - 0.26 ).add( 0.24 );
		const shellPiece = vec3( p0.x.mul( 1.25 ), p0.y.mul( 0.06 ).add( shellArc ), p0.z.mul( 0.88 ) );
		const calcitePiece = mix( rhombPiece, shellPiece, isShellFrag );

		// Hematite: smooth round dark "blueberry" spherules.
		const spherule = p0.mul( bump.mul( 0.06 ).add( 1.0 ) );
		// Graphite: flat thin overlapping hexagonal/platy flakes.
		const flake = vec3( p0.x.mul( hexPlate ).mul( 1.15 ), p0.y.mul( 0.12 ), p0.z.mul( hexPlate ).mul( 1.15 ) );

		let shaped = mix( rounded, angular, iCol.w.mul( isCalcite.oneMinus() ) );
		shaped = mix( shaped, cubeSalt, isHalite );
		shaped = mix( shaped, angular.mul( vec3( 1.05, 0.85, 0.82 ) ), isFeldspar );
		shaped = mix( shaped, calcitePiece, isCalcite );
		shaped = mix( shaped, spherule, isHematite );
		shaped = mix( shaped, flake, isGraphite );
		shaped = mix( shaped, vec3( p0.x.mul( hexLobe ), p0.y.mul( 0.26 ), p0.z.mul( hexLobe ) ), isIce );

		// Fallen leaf litter: flat, pointed, paper-thin leaf blade with a gentle V-fold along the midrib.
		const leafTaper = safePow( max( float( 1.0 ).sub( p0.x.mul( p0.x ) ), 0.015 ), 0.55 )
			.mul( float( 0.88 ).sub( p0.x.mul( 0.22 ) ) );
		const leafZ = p0.z.mul( 0.76 ).mul( leafTaper );
		const leafY = p0.y.mul( 0.018 ).add( abs( leafZ ).mul( 0.05 ) ).add( p0.x.mul( p0.x ).mul( 0.018 ) );
		const leafFlat = vec3( p0.x.mul( 1.25 ), leafY, leafZ );
		shaped = mix( shaped, leafFlat, isLeaf );
		// Seawater: tiny spherical translucent sea-foam bubbles (never flat white angular ice floes).
		shaped = mix( shaped, vec3( p0.x, max( p0.y, - 0.15 ).mul( 0.72 ), p0.z ), isWater );
		shaped = vec3( shaped.x, shaped.y.mul( mix( iShape.y, float( 1.0 ), max( isLeaf, isWater ) ) ), shaped.z );

		const tiltAmp = mix( float( 0.22 ), float( 0.032 ), max( isLeaf, isGraphite ) );
		const pitch = iShape.z.sub( 0.5 ).mul( tiltAmp ).mul( isWater.oneMinus() );
		const roll = fract( iShape.z.mul( 3.7 ) ).sub( 0.5 ).mul( tiltAmp ).mul( isWater.oneMinus() );
		const rotated = rotateYXZ( shaped, iShape.x, pitch, roll );
		const sc = iPos.w.mul( tileFade );
		const sink = shared.flatten.mul( 0.008 );
		// Clamp grounded grain bottoms flush with the slab so buried undersides never draw on top
		// of the depth-free slab and make pebbles look like hovering spheres.
		const rawRelY = rotated.y.mul( sc ).add( iPos.y );
		const groundedRelY = mix( max( rawRelY, float( 0.0 ) ), rawRelY, max( isLeaf, isWater ) );
		const yOut = groundY.add( groundedRelY.mul( shared.flatten.oneMinus() ) ).sub( sink );

		scatterMat.positionNode = vec3( relXZ.x.add( rotated.x.mul( sc ) ), yOut, relXZ.y.add( rotated.z.mul( sc ) ) );

		const rockN = safeNorm( normalGeometry.div( vec3( 1, iShape.y.max( 0.16 ), 1 ) ) );
		const leafN = safeNorm( vec3( p0.x.mul( - 0.08 ), float( 1.0 ), sign( p0.z ).mul( - 0.16 ) ) );
		const nLocal = safeNorm( rotateYXZ( mix( rockN, leafN, isLeaf ), iShape.x, pitch, roll ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz ) );
		const vLocal = varying( p0 );
		const vCol = varying( iCol.rgb );
		const vMeta = varying( vec2( iShape.z, iCol.w ) );

		const nWorld = safeNorm( vNorm );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );
		const grainTex = mx_noise_float( vLocal.mul( 7.5 ).add( vec3( vMeta.x.mul( 11.0 ), 0, shared.extras.w ) ) ).mul( 0.14 ).add( 1.0 );
		const revealMix = shared.reveal.mul( 0.36 ).add( 0.06 );
		const saltReveal = isHalite.mul( smoothstep( 0.04, 0.40, shared.reveal ) );
		const baseTint = mix( mix( shared.groundColor, shared.trueColor, revealMix ), shared.trueColor, saltReveal.mul( 0.96 ) );

		// Contact AO right where each grain sits in the ground bed so every pebble/spherule reads as embedded.
		const baseAO = mix( smoothstep( - 0.35, 0.38, vLocal.y ).mul( 0.52 ).add( 0.48 ), float( 1.0 ), max( isLeaf, isWater ) );

		// Crisp midrib & pinnate lateral veins on fallen leaf litter.
		const midrib = smoothstep( 0.0, 0.075, abs( vLocal.z ) ).oneMinus().mul( isLeaf );
		const sideVeins = smoothstep( 0.76, 0.96, sin( vLocal.x.mul( 24.0 ).sub( abs( vLocal.z ).mul( 20.0 ) ) ) )
			.mul( 0.35 ).mul( isLeaf );
		const leafEdgeAO = smoothstep( 0.72, 1.0, vLocal.xz.length() ).mul( 0.22 ).mul( isLeaf ).oneMinus();
		const leafVeinTint = mix( vCol, vCol.mul( 1.28 ).add( shared.accentColor.mul( 0.16 ) ), max( midrib.mul( 0.75 ), sideVeins ) )
			.mul( leafEdgeAO );

		// Delicate concentric ribs on calcite shell fragments and twin striations on feldspar blocks.
		const shellRibs = sin( vLocal.x.mul( 28.0 ) ).mul( 0.08 ).mul( smoothstep( 0.4, 0.6, vMeta.y ).mul( isCalcite ) ).add( 1.0 );
		const feldTwin = sin( vLocal.x.mul( 26.0 ).add( vLocal.z.mul( 8.0 ) ) ).mul( 0.10 ).mul( isFeldspar ).add( 1.0 );

		// Hematite blueberries keep their dark metallic steel-grey colour directly from vCol instead of turning red,
		// and halite cubes keep their pale salt-crystal colour instead of inheriting dark rock groundColour.
		const directColorMix = float( 0.48 ).add( isHematite.mul( 0.46 ) ).add( isGraphite.mul( 0.35 ) ).add( saltReveal.mul( 0.46 ) ).clamp( 0, 0.96 );
		const rockAlbedo = mix( baseTint.mul( vCol ).mul( 1.35 ), vCol, directColorMix ).mul( grainTex ).mul( shellRibs ).mul( feldTwin ).mul( baseAO );
		const albedo = mix( rockAlbedo, leafVeinTint.mul( grainTex ), isLeaf );
		const foamBright = mix( albedo, vec3( 0.92, 0.97, 0.99 ), isWater.mul( 0.82 ) );
		const hotEdge = vec3( 2.4, 0.42, 0.05 ).mul( smoothstep( - 0.55, - 0.08, vLocal.y ).oneMinus().mul( isGlass ).mul( shared.extras.y ) );

		// Matte finish on frosted quartz/leaves/dust; metallic/glassy sheen on graphite, iron, olivine, glass and bubbles.
		const spec = mix(
			mix( shared.habit.z, float( 0.28 ), shared.kindA.x.mul( 0.55 ) ),
			float( 0.11 ),
			isLeaf
		);
		const saltNight = shared.lightInfo.x.oneMinus().mul( saltReveal );
		const saltR2 = positionWorld.x.mul( positionWorld.x ).add( positionWorld.z.mul( positionWorld.z ) );
		const saltSpot = exp( saltR2.mul( shared.lightInfo.w ).mul( - 0.42 ) ).mul( 0.38 ).add( 0.62 );
		const saltLampDir = safeNorm( viewDir.add( vec3( 0, 0.72, 0 ) ) );
		const saltNdl = max( nWorld.dot( saltLampDir ), 0.0 ).mul( 0.55 ).add( 0.45 );
		const saltCubeLift = foamBright.mul( vec3( 0.48, 0.51, 0.56 ) ).mul( saltNdl ).mul( saltSpot ).mul( saltNight );
		const lit = sunShade( foamBright, shared.accentColor, nWorld, viewDir, shared, spec, shared.extras.x, shared.habit.w )
			.add( hotEdge )
			.add( saltCubeLift );
		const blurTarget = sunShade( baseTint, shared.accentColor, vec3( 0, 1, 0 ), viewDir, shared, float( 0.16 ), shared.extras.x, shared.habit.w )
			.add( baseTint.mul( vec3( 0.48, 0.51, 0.56 ) ).mul( saltSpot ).mul( saltNight ) );
		const semDetail = grainTex.sub( 0.86 ).mul( 2.4 ).clamp( 0, 1 );

		const detailAlpha = safePow( shared.weight, 0.42 ).mul( smoothstep( 0.0, 0.02, shared.weight ) );
		// Sea-foam bubbles are translucent in the middle with a delicate bright rim.
		const ndv = abs( nWorld.dot( viewDir ) ).clamp( 0, 1 );
		const bubbleAlpha = safePow( ndv.oneMinus(), 1.8 ).mul( 0.62 ).add( 0.08 );

		scatterMat.colorNode = applyRegime( lit, blurTarget, nWorld, viewDir, semDetail, shared.trueColor, shared );
		scatterMat.opacityNode = detailAlpha.mul( mix( float( 1.0 ), bubbleAlpha, isWater ) );

	}

	const scatterMesh = new THREE.Mesh( scatterBuf.geometry, scatterMat );
	scatterMesh.name = 'Surface pebbles and grains';
	scatterMesh.renderOrder = - 39;
	scatterMesh.frustumCulled = false;
	scatterMesh.raycast = () => {};
	group.add( scatterMesh );

	// --- 1C. Standing grass tufts, frost needles, sulfur fumarole crystals & sparse shards ---
	const BLADE_COUNT = 960;
	const bladeBuf = instancedFrom( bladeGeometry(), BLADE_COUNT );
	const bladeMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: true, depthWrite: true, side: THREE.DoubleSide } );
	{

		const iPos = attribute( 'iPos', 'vec4' ); // x, yOffset, z, height
		const iShape = attribute( 'iShape', 'vec4' ); // yaw, lean, width, tile
		const iCol = attribute( 'iCol', 'vec4' ); // r, g, b, swayPhase

		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const tile = iShape.w.max( 0.5 );
		const relXZ = wrapCentered( iPos.xz.sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.78, 0.98, edgeR ).oneMinus();
		const groundY = surfaceRelief( relXZ.add( shared.pan ), relXZ.length() );

		const sway = sin( shared.time.mul( 1.65 ).add( iCol.w.mul( 6.28 ) ).add( relXZ.x.mul( 0.35 ) ) )
			.mul( positionGeometry.y.mul( positionGeometry.y ) )
			.mul( isLeaf.mul( 0.18 ).add( isWater.mul( 0.12 ) ) );

		const localP = vec3(
			positionGeometry.x.mul( iShape.z ).add( sway ),
			positionGeometry.y.mul( iPos.w ),
			positionGeometry.z.mul( iPos.w )
		).mul( tileFade );

		const rotated = rotateYXZ( localP, iShape.x, iShape.y, float( 0 ) );
		const sink = shared.flatten.mul( 0.008 );
		const yOut = groundY.add( rotated.y.add( iPos.y ).mul( shared.flatten.oneMinus() ) ).sub( sink );
		bladeMat.positionNode = vec3( relXZ.x.add( rotated.x ), yOut, relXZ.y.add( rotated.z ) );

		const nLocal = safeNorm( rotateYXZ( normalGeometry, iShape.x, iShape.y, float( 0 ) ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz ) );
		const vUv = varying( uv() );
		const vCol = varying( iCol.rgb );

		const nWorld = safeNorm( vNorm );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );
		const tipBright = mix( float( 0.44 ), float( 1.28 ), smoothstep( 0.0, 0.9, vUv.y ) );
		const veinStripe = sin( vUv.x.mul( 22.0 ) ).mul( 0.06 ).mul( isLeaf ).add( 1.0 );
		// Grass starts in the meadow's mean colour, matching the ground scene it fades in over, and turns
		// to each blade's own green over the next decade (reveal 0 is s = 0.5, 0.42 is about s = -0.5).
		const meadowIn = smoothstep( 0.02, 0.42, shared.reveal ).mul( isLeaf ).add( isLeaf.oneMinus() );
		const meadowBlade = shared.groundColor.mul( mix( vec3( 1.0 ), vec3( 3.6, 2.24, 1.7 ), shared.lightInfo.x ) ).min( 0.9 );
		const albedo = mix( meadowBlade, vCol, meadowIn ).mul( tipBright ).mul( veinStripe );

		// Thin living grass blades transmit sunlight through both sides in daylight,
		// and fall back cleanly to night sky + soft white ship lamp at night.
		const daylight = shared.lightInfo.x;
		const skylight = shared.lightInfo.y;
		const lampInt = shared.lightInfo.z;
		const skyGain = mix( float( 0.082 ), float( 0.26 ), skylight );
		const grassAmb = shared.skyColor.mul( skyGain ).add( vec3( 0.94, 0.96, 1.0 ).mul( lampInt ) );
		const twoSidedSun = abs( nWorld.dot( shared.sun ) ).mul( 0.58 ).add( 0.24 ).mul( daylight );
		const grassLit = albedo.mul( shared.sunColor.mul( twoSidedSun ).add( grassAmb ) )
			.add( shared.accentColor.mul( shared.sunColor ).mul( vUv.y.mul( 0.24 ).mul( daylight ) ) );
		const saltNightBlade = shared.lightInfo.x.oneMinus().mul( shared.kindB.x ).mul( smoothstep( 0.04, 0.40, shared.reveal ) );
		const stdLit = sunShade( albedo, shared.accentColor, nWorld, viewDir, shared, shared.habit.z.mul( 0.75 ), shared.extras.x, shared.habit.w.max( 0.55 ) )
			.add( albedo.mul( vec3( 0.46, 0.49, 0.54 ) ).mul( saltNightBlade ) );
		const lit = mix( stdLit, grassLit, isLeaf );
		const blurTarget = sunShade( shared.trueColor, shared.accentColor, vec3( 0, 1, 0 ), viewDir, shared, float( 0.16 ), shared.extras.x, float( 0.5 ) );

		const detailAlpha = safePow( shared.weight, 0.4 ).mul( smoothstep( 0.0, 0.02, shared.weight ) );

		bladeMat.colorNode = applyRegime( lit, blurTarget, nWorld, viewDir, vUv.y, shared.trueColor, shared );
		bladeMat.opacityNode = detailAlpha.mul( mix( float( 1.0 ), float( 0.55 ), isWater ) );

	}

	const bladeMesh = new THREE.Mesh( bladeBuf.geometry, bladeMat );
	bladeMesh.name = 'Surface blades and needles';
	bladeMesh.renderOrder = - 38;
	bladeMesh.frustumCulled = false;
	bladeMesh.raycast = () => {};
	group.add( bladeMesh );

	const cTmp = new THREE.Color();

	function setSite( site, plan ) {

		const b = stepBounds( plan, 'surface' );
		bounds.top = b.top;
		bounds.bottom = b.bottom;
		const profile = materialProfile( site, plan );
		applySiteUniforms( shared, profile );

		const rand = seeded( profile.seed ^ 0x41c64e6d );
		const { pos, shape, col } = scatterBuf;

		// Four nested tiles span 10 m down to 1 cm with centre keep-out on coarse tiers.
		// Sandy materials concentrate more density in the fine tiers so s = -2 shows packed grains.
		const isSand = profile.isQuartz || profile.isCalcite || profile.isOlivine;
		const tiers = profile.isWater
			? [
				{ count: 140, tile: 68, minS: 0.04, maxS: 0.11, clearR: 1.6 },
				{ count: 180, tile: 18, minS: 0.018, maxS: 0.048, clearR: 0.55 },
				{ count: 220, tile: 4.4, minS: 0.008, maxS: 0.022, clearR: 0.16 },
				{ count: 180, tile: 1.1, minS: 0.003, maxS: 0.009, clearR: 0.0 }
			]
			: isSand
				? [
					{ count: 120, tile: 84, minS: 0.14, maxS: 0.36, clearR: 2.2 },
					{ count: 180, tile: 22, minS: 0.055, maxS: 0.14, clearR: 0.72 },
					{ count: 240, tile: 4.8, minS: 0.022, maxS: 0.062, clearR: 0.20 },
					{ count: 300, tile: 1.05, minS: 0.007, maxS: 0.024, clearR: 0.0 }
				]
				: [
					{ count: 180, tile: 84, minS: 0.22, maxS: 0.58, clearR: 2.2 },
					{ count: 220, tile: 22, minS: 0.08, maxS: 0.22, clearR: 0.75 },
					{ count: 220, tile: 5.0, minS: 0.024, maxS: 0.074, clearR: 0.22 },
					{ count: 220, tile: 1.15, minS: 0.006, maxS: 0.020, clearR: 0.0 }
				];

		const gLum = Math.max( 0.015, 0.2126 * profile.groundColor.r + 0.7152 * profile.groundColor.g + 0.0722 * profile.groundColor.b );
		const tLum = Math.max( 0.015, 0.2126 * profile.trueColor.r + 0.7152 * profile.trueColor.g + 0.0722 * profile.trueColor.b );
		const sulfurGain = THREE.MathUtils.clamp( gLum / tLum, 0.35, 1.4 );

		let idx = 0;
		for ( const tier of tiers ) {

			for ( let k = 0; k < tier.count && idx < SCATTER_COUNT; k ++, idx ++ ) {

				let x = ( rand() - 0.5 ) * tier.tile;
				let z = ( rand() - 0.5 ) * tier.tile;
				if ( tier.clearR > 0 && Math.hypot( x, z ) < tier.clearR ) {

					const a = rand() * TAU;
					const r = tier.clearR + rand() * ( tier.tile * 0.42 - tier.clearR );
					x = Math.cos( a ) * r;
					z = Math.sin( a ) * r;

				}

				const u = rand();
				let size = tier.minS + ( tier.maxS - tier.minS ) * ( u * u );
				let aspectY = 0.34 + rand() * 0.30;
				let subtype = profile.spec.cleavage;

				if ( profile.isLeaf ) {

					aspectY = 1.0;
					size *= 0.82;
					subtype = 0.0;

				} else if ( profile.isWater ) {

					aspectY = 0.72;
					size *= ( 0.45 + 0.6 * profile.salt );
					subtype = 0.0;

				} else if ( profile.isQuartz ) {

					// Rounded frosted sand grains and water-worn pebbles.
					aspectY = 0.46 + rand() * 0.24;
					subtype = 0.08 + rand() * 0.12;

				} else if ( profile.isCalcite ) {

					// Mix of rhombic cleavage blocks (0) and thin pale shell fragments (1).
					const isShell = rand() < 0.46;
					subtype = isShell ? 1.0 : 0.0;
					aspectY = isShell ? 0.55 : 0.42 + rand() * 0.28;
					if ( isShell ) size *= 1.15;

				} else if ( profile.isFeldspar ) {

					aspectY = 0.42 + rand() * 0.34;
					subtype = 0.85 + rand() * 0.15;

				} else if ( profile.isOlivine ) {

					// Sub-angular green sand grains nested deeply in the sand bed (not hovering peas).
					aspectY = 0.34 + rand() * 0.22;
					subtype = 0.45 + rand() * 0.35;

				} else if ( profile.isHematite ) {

					// Small dark Martian "blueberry" hematite spherules half-embedded in fine red dust.
					size *= 0.58;
					aspectY = 0.72 + rand() * 0.18;
					subtype = 0.0;

				} else if ( profile.isIron ) {

					// Angular sintered metallic regolith fragments embedded in impact dust.
					aspectY = 0.28 + rand() * 0.28;
					subtype = 0.72 + rand() * 0.25;

				} else if ( profile.isGraphite ) {

					// Thin dark lustrous overlapping flakes lying almost flush on the ground.
					aspectY = 0.14 + rand() * 0.12;
					size *= 1.18;
					subtype = 0.85;

				} else if ( profile.isSulfur ) {

					// Botryoidal crystalline yellow sulfur crust nodules.
					aspectY = 0.32 + rand() * 0.32;
					subtype = 0.52 + rand() * 0.35;

				} else if ( profile.isHalite ) {

					aspectY = 0.42 + rand() * 0.26;
					subtype = 0.95;

				}

				// Embed solid pieces slightly beneath y = 0 so their grounded bases sit seamlessly in the bed.
				const yOffset = profile.isLeaf
					? 0.003 * size
					: profile.isWater
						? 0.003 * size
						: - size * aspectY * ( profile.isHematite ? 0.22 : 0.16 );

				pos[ idx * 4 ] = x;
				pos[ idx * 4 + 1 ] = yOffset;
				pos[ idx * 4 + 2 ] = z;
				pos[ idx * 4 + 3 ] = size;

				shape[ idx * 4 ] = rand() * TAU;
				shape[ idx * 4 + 1 ] = aspectY;
				shape[ idx * 4 + 2 ] = rand();
				shape[ idx * 4 + 3 ] = tier.tile;

				if ( profile.isLeaf ) {

					const pick = rand();
					if ( pick < 0.52 ) {

						cTmp.copy( profile.trueColor ).lerp( profile.accentColor, rand() * 0.35 );

					} else if ( pick < 0.78 ) {

						cTmp.copy( profile.groundColor ).lerp( profile.trueColor, 0.35 + rand() * 0.35 );

					} else {

						cTmp.copy( profile.groundColor ).lerp( scratchA.setRGB( 0.42, 0.24, 0.08 ), 0.55 + rand() * 0.35 );

					}

					const shade = 0.72 + rand() * 0.44;
					col[ idx * 4 ] = cTmp.r * shade;
					col[ idx * 4 + 1 ] = cTmp.g * shade;
					col[ idx * 4 + 2 ] = cTmp.b * shade;

				} else if ( profile.isHematite ) {

					// 78% dark blue-grey metallic hematite spherules, 22% dusty red-ochre grit clasts.
					if ( rand() < 0.78 ) {

						cTmp.setRGB( 0.08 + rand() * 0.04, 0.082 + rand() * 0.04, 0.095 + rand() * 0.045 );

					} else {

						cTmp.copy( profile.trueColor ).multiplyScalar( 0.65 + rand() * 0.35 );

					}

					col[ idx * 4 ] = cTmp.r;
					col[ idx * 4 + 1 ] = cTmp.g;
					col[ idx * 4 + 2 ] = cTmp.b;

				} else if ( profile.isCalcite ) {

					// Pale cream-ivory shell shards and translucent white-cream rhombs.
					cTmp.copy( profile.trueColor ).lerp( profile.accentColor, subtype > 0.5 ? 0.55 + rand() * 0.35 : rand() * 0.4 );
					if ( subtype > 0.5 && rand() < 0.3 ) cTmp.lerp( scratchA.setRGB( 0.88, 0.76, 0.68 ), 0.25 );
					const shade = 0.84 + rand() * 0.28;
					col[ idx * 4 ] = cTmp.r * shade;
					col[ idx * 4 + 1 ] = cTmp.g * shade;
					col[ idx * 4 + 2 ] = cTmp.b * shade;

				} else if ( profile.isOlivine ) {

					// Varied green sand: bottle-green, golden-olive peridot, and occasional dark basaltic grains.
					if ( rand() < 0.18 ) {

						cTmp.setRGB( 0.06, 0.065, 0.055 );

					} else {

						cTmp.copy( profile.trueColor ).lerp( profile.accentColor, rand() * 0.5 );
						cTmp.multiplyScalar( 0.62 + rand() * 0.48 );

					}

					col[ idx * 4 ] = cTmp.r;
					col[ idx * 4 + 1 ] = cTmp.g;
					col[ idx * 4 + 2 ] = cTmp.b;

				} else if ( profile.isSulfur ) {

					// True sulfur yellow crust nodules calibrated so night ground stays continuous with s = 1.
					cTmp.copy( profile.trueColor ).lerp( profile.accentColor, rand() * 0.45 );
					cTmp.multiplyScalar( sulfurGain * ( 0.82 + rand() * 0.42 ) );
					col[ idx * 4 ] = cTmp.r;
					col[ idx * 4 + 1 ] = cTmp.g;
					col[ idx * 4 + 2 ] = cTmp.b;

				} else if ( profile.isHalite ) {

					// Pale glistening white evaporite salt cubes instead of inheriting dark rock groundColour.
					cTmp.copy( profile.trueColor ).lerp( profile.accentColor, 0.35 + rand() * 0.55 );
					const shade = 0.88 + rand() * 0.20;
					col[ idx * 4 ] = cTmp.r * shade;
					col[ idx * 4 + 1 ] = cTmp.g * shade;
					col[ idx * 4 + 2 ] = cTmp.b * shade;

				} else if ( profile.isGraphite ) {

					cTmp.copy( profile.trueColor ).lerp( profile.accentColor, rand() * 0.32 );
					cTmp.multiplyScalar( 0.65 + rand() * 0.5 );
					col[ idx * 4 ] = cTmp.r;
					col[ idx * 4 + 1 ] = cTmp.g;
					col[ idx * 4 + 2 ] = cTmp.b;

				} else {

					cTmp.copy( profile.groundColor ).lerp( profile.trueColor, 0.35 + rand() * 0.35 ).lerp( profile.accentColor, rand() * 0.25 );
					const shade = 0.74 + rand() * 0.44;
					col[ idx * 4 ] = cTmp.r * shade;
					col[ idx * 4 + 1 ] = cTmp.g * shade;
					col[ idx * 4 + 2 ] = cTmp.b * shade;

				}

				col[ idx * 4 + 3 ] = subtype;

			}

		}

		scatterBuf.posAttr.needsUpdate = true;
		scatterBuf.shapeAttr.needsUpdate = true;
		scatterBuf.colAttr.needsUpdate = true;
		scatterBuf.geometry.instanceCount = idx;

		// Populate blades only where physically real: grass tufts (leaf), frost needles (ice),
		// fumarole crystal needles (sulfur), crusty salt needles (halite), sparse splinters (glass/feldspar/iron).
		// Sand, Martian dust, graphite flakes and open sea get zero sticking-up blades.
		const bPos = bladeBuf.pos, bShape = bladeBuf.shape, bCol = bladeBuf.col;
		const noBlades = profile.isWater || profile.isQuartz || profile.isCalcite || profile.isOlivine || profile.isHematite || profile.isGraphite;
		const bladeTiers = noBlades
			? []
			: profile.isLeaf
				? [
					{ count: 360, tile: 76, minH: 0.75, maxH: 1.65, minW: 0.18, maxW: 0.32, clearR: 2.2, tuft: 5 },
					{ count: 360, tile: 16, minH: 0.3, maxH: 0.8, minW: 0.07, maxW: 0.135, clearR: 0.62, tuft: 5 },
					{ count: 240, tile: 2.8, minH: 0.045, maxH: 0.12, minW: 0.022, maxW: 0.044, clearR: 0.18, tuft: 4 }
				]
				: profile.isIce
					? [
						{ count: 120, tile: 64, minH: 0.14, maxH: 0.32, minW: 0.04, maxW: 0.08, clearR: 2.0, tuft: 3 },
						{ count: 120, tile: 14, minH: 0.05, maxH: 0.14, minW: 0.018, maxW: 0.036, clearR: 0.55, tuft: 3 },
						{ count: 80, tile: 2.8, minH: 0.014, maxH: 0.042, minW: 0.008, maxW: 0.016, clearR: 0.14, tuft: 2 }
					]
					: profile.isSulfur || profile.isHalite
						? [
							{ count: 60, tile: 54, minH: 0.12, maxH: 0.28, minW: 0.05, maxW: 0.10, clearR: 2.0, tuft: 3 },
							{ count: 60, tile: 12, minH: 0.045, maxH: 0.11, minW: 0.022, maxW: 0.044, clearR: 0.55, tuft: 3 },
							{ count: 50, tile: 2.6, minH: 0.014, maxH: 0.038, minW: 0.01, maxW: 0.02, clearR: 0.14, tuft: 2 }
						]
						: [
							{ count: 30, tile: 68, minH: 0.12, maxH: 0.28, minW: 0.05, maxW: 0.10, clearR: 2.0, tuft: 1 },
							{ count: 24, tile: 16, minH: 0.05, maxH: 0.12, minW: 0.025, maxW: 0.05, clearR: 0.55, tuft: 1 },
							{ count: 16, tile: 3.2, minH: 0.015, maxH: 0.04, minW: 0.01, maxW: 0.022, clearR: 0.14, tuft: 1 }
						];

		let bIdx = 0;
		for ( const tier of bladeTiers ) {

			let tuftX = 0, tuftZ = 0;
			for ( let k = 0; k < tier.count && bIdx < BLADE_COUNT; k ++, bIdx ++ ) {

				const inTuft = k % tier.tuft;
				if ( inTuft === 0 ) {

					tuftX = ( rand() - 0.5 ) * tier.tile;
					tuftZ = ( rand() - 0.5 ) * tier.tile;
					if ( tier.clearR > 0 && Math.hypot( tuftX, tuftZ ) < tier.clearR ) {

						const a = rand() * TAU;
						const r = tier.clearR + rand() * ( tier.tile * 0.42 - tier.clearR );
						tuftX = Math.cos( a ) * r;
						tuftZ = Math.sin( a ) * r;

					}

				}

				const spread = tier.tuft > 1 ? tier.tile * 0.0085 : 0;
				const ang = ( inTuft / tier.tuft ) * TAU + ( rand() - 0.5 ) * 0.9;
				const dist = rand() * spread;
				const x = tuftX + Math.cos( ang ) * dist;
				const z = tuftZ + Math.sin( ang ) * dist;

				const h = tier.minH + rand() * ( tier.maxH - tier.minH );
				let width = tier.minW + rand() * ( tier.maxW - tier.minW );
				let lean = 0.08 + rand() * 0.28;

				if ( profile.isIce ) {

					width *= 0.48;
					lean = 0.48 + rand() * 0.62;

				} else if ( ! profile.isLeaf ) {

					width *= 0.68;
					lean = 0.68 + rand() * 0.52;

				}

				bPos[ bIdx * 4 ] = x;
				bPos[ bIdx * 4 + 1 ] = - 0.02 * h;
				bPos[ bIdx * 4 + 2 ] = z;
				bPos[ bIdx * 4 + 3 ] = h;

				bShape[ bIdx * 4 ] = tier.tuft > 1 ? ang : rand() * TAU;
				bShape[ bIdx * 4 + 1 ] = lean;
				bShape[ bIdx * 4 + 2 ] = width;
				bShape[ bIdx * 4 + 3 ] = tier.tile;

				cTmp.copy( profile.trueColor ).lerp( profile.accentColor, rand() * 0.42 );
				if ( profile.isSulfur ) cTmp.multiplyScalar( sulfurGain );
				const shade = 0.78 + rand() * 0.42;
				bCol[ bIdx * 4 ] = cTmp.r * shade;
				bCol[ bIdx * 4 + 1 ] = cTmp.g * shade;
				bCol[ bIdx * 4 + 2 ] = cTmp.b * shade;
				bCol[ bIdx * 4 + 3 ] = rand();

			}

		}

		// Keep at least one zero-scale instance visible so compileAsync warms bladeMat on every site.
		if ( bIdx === 0 ) {

			bPos[ 0 ] = 0;
			bPos[ 1 ] = - 1;
			bPos[ 2 ] = 0;
			bPos[ 3 ] = 0;
			bShape[ 0 ] = 0;
			bShape[ 1 ] = 0;
			bShape[ 2 ] = 0;
			bShape[ 3 ] = 16;
			bIdx = 1;

		}

		bladeBuf.posAttr.needsUpdate = true;
		bladeBuf.shapeAttr.needsUpdate = true;
		bladeBuf.colAttr.needsUpdate = true;
		bladeBuf.geometry.instanceCount = bIdx;

	}

	return {
		id: 'surface',
		get top() {

			return bounds.top;

		},
		get bottom() {

			return bounds.bottom;

		},
		unitLog: bounds.unitLog,
		group,
		setSite,
		update( frame ) {

			applyFrameUniforms( shared, frame, bounds.top, bounds.bottom, 0.35 );

		},
		pick() {

			return null;

		},
		dispose() {

			group.removeFromParent();
			slabGeo.dispose();
			slabMat.dispose();
			scatterBuf.geometry.dispose();
			scatterMat.dispose();
			bladeBuf.geometry.dispose();
			bladeMat.dispose();

		}
	};

}

// =============================================================================
// Layer 2: grain (1 cm -> 100 um, unitLog = -3.0, 1 unit = 1 mm)
// =============================================================================

function createGrainLayer() {

	const group = new THREE.Group();
	group.name = 'Micro grain';
	const shared = createSharedUniforms();
	const bounds = { ...DEFAULT_STEPS.grain };

	// Shared leaf-vein and water-meniscus relief so surface trichomes and dew droplets sit flush.
	const grainBedRelief = p => {

		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const seedZ = shared.extras.w;

		const leafVein = abs( sin( p.x.mul( 1.9 ).add( fbm2( p.mul( 0.85 ), seedZ ).mul( 1.5 ) ) ) );
		const veinRidge = smoothstep( 0.0, 0.14, leafVein ).oneMinus().mul( 0.035 );
		const waterDip = sin( p.dot( vec2( 2.4, 1.7 ) ).sub( shared.time.mul( 2.1 ) ) ).mul( 0.022 )
			.add( cos( p.dot( vec2( - 3.1, 2.8 ) ).add( shared.time.mul( 1.7 ) ) ).mul( 0.014 ) );
		const baseDrop = mix( float( - 0.16 ), float( 0.0 ), max( isLeaf, isWater ) );
		const relief = mix(
			fbm2( p.mul( 0.8 ), seedZ ).mul( 0.04 ),
			mix( veinRidge, waterDip, isWater ),
			max( isLeaf, isWater )
		);
		return baseDrop.add( relief ).mul( shared.flatten.oneMinus() );

	};

	// --- 2A. Substrate bed (packed neighbouring grains, leaf epidermis, or water meniscus volume) ---
	const bedGeo = skirtPlaneGeometry( 88, 12, 180, 3.6 );
	const bedMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: false, depthWrite: false } );
	{

		const p = positionGeometry.xz.add( shared.pan );
		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const isIce = shared.mode.z;
		const isGlass = shared.mode.w;
		const isCalcite = shared.kindA.y;
		const isSulfur = shared.kindC.x;
		const seedZ = shared.extras.w;

		bedMat.positionNode = vec3( positionGeometry.x, grainBedRelief( p ), positionGeometry.z );

		const vCoord = varying( p );
		const fp = vCoord;

		// Continuous blend from surface's ~0.34 at s = -2 up to ~0.66 toward microscope at s = -4.
		const revealMix = shared.reveal.mul( 0.34 ).add( 0.32 );
		const gLum = shared.groundColor.dot( vec3( 0.2126, 0.7152, 0.0722 ) ).max( 0.015 );
		const tLum = shared.trueColor.dot( vec3( 0.2126, 0.7152, 0.0722 ) ).max( 0.015 );
		const hueMatched = shared.trueColor.mul( gLum.div( tLum ).clamp( 0.25, 2.2 ) );
		const bulkBase = mix( shared.groundColor, shared.trueColor, revealMix );
		const bulkSalt = mix( bulkBase, shared.trueColor, shared.kindB.x.mul( 0.96 ) );
		const bulk = mix( bulkSalt, mix( hueMatched, shared.trueColor, revealMix.mul( 0.8 ).add( 0.2 ) ), isSulfur );

		// Packed neighbouring mineral grains (rounded domes, not polygon cracks).
		const bedGrains = voronoi2( fp.mul( 1.6 ), float( 0.88 ) );
		const bedDome = smoothstep( 0.62, 0.08, bedGrains.x );
		// Smooth tone, rounded by the continuous cell distance; a flat tone per cell read as tiles.
		const bedShade = fbm2( fp.mul( 0.9 ), seedZ.add( 2.2 ) ).mul( 0.3 ).add( 0.94 ).mul( bedDome.mul( 0.42 ).add( 0.58 ) );
		let mineralBed = bulk.mul( bedShade );
		mineralBed = mix( mineralBed, mineralBed.mul( vec3( 1.04, 1.03, 1.0 ) ), isCalcite );

		// Basalt-glass bed: smooth dark vesicular volcanic glass with hot quench cracks if lava world.
		const glassCrack = smoothstep( 0.0, 0.06, bedGrains.y ).oneMinus();
		const glassGlow = vec3( 2.6, 0.44, 0.05 ).mul( glassCrack ).mul( isGlass ).mul( shared.extras.y );
		const glassBed = shared.trueColor.mul( fbm2( fp.mul( 2.6 ), seedZ ).mul( 0.16 ).add( 0.88 ) ).mul( glassCrack.mul( 0.45 ).oneMinus() );

		// Ice snow-bed: sparkling pale frosted sheet with circular pinpoint crystal sparkles (no squares).
		const iceSpark = pinpointSparkle( fp.mul( 11.0 ), float( 0.76 ) );
		const iceBed = mix( shared.trueColor.mul( 0.78 ), shared.accentColor, smoothstep( - 0.3, 0.5, fbm2( fp.mul( 2.4 ), seedZ ) ).mul( 0.55 ) )
			.add( vec3( 0.72, 0.86, 0.98 ).mul( iceSpark ).mul( 0.3 ) );

		// Leaf epidermis: branching midrib & secondary veins, interlocking waxy pavement cells,
		// and embossed breathing stomata with paired kidney-shaped guard cells.
		const veinWarp = fbm2( fp.mul( 0.9 ), seedZ ).mul( 0.95 );
		const midrib = smoothstep( 0.0, 0.095, abs( fp.x.add( sin( fp.y.mul( 0.7 ) ).mul( 0.15 ) ) ) ).oneMinus();
		const branchVein = smoothstep( 0.0, 0.055, abs( fract( fp.y.mul( 0.85 ).add( abs( fp.x ).mul( 0.52 ) ).add( veinWarp.mul( 0.22 ) ) ).sub( 0.5 ) ) ).oneMinus();
		const fineNet = smoothstep( 0.0, 0.065, voronoi2( fp.mul( 4.2 ).add( vec2( veinWarp.mul( 0.28 ), 0 ) ), float( 0.78 ) ).y ).oneMinus();
		const veins = max( midrib, max( branchVein.mul( 0.72 ), fineNet.mul( 0.42 ) ) );

		const epWarp = vec2( sin( fp.y.mul( 18.0 ) ).mul( 0.03 ), cos( fp.x.mul( 18.0 ) ).mul( 0.03 ) );
		const pavement = voronoi2( fp.add( epWarp ).mul( 12.5 ), float( 0.76 ) );
		const pavementWall = smoothstep( 0.0, 0.09, pavement.y ).oneMinus();

		const stomaGrid = fp.mul( 6.4 );
		const stomaCell = floor( stomaGrid );
		const stomaLocal = fract( stomaGrid ).sub( 0.5 );
		const stomaAng = hash21( stomaCell ).mul( TAU );
		const cA = cos( stomaAng ), sA = sin( stomaAng );
		const su = stomaLocal.x.mul( cA ).sub( stomaLocal.y.mul( sA ) );
		const sv = stomaLocal.x.mul( sA ).add( stomaLocal.y.mul( cA ) );
		const stomaPresent = smoothstep( 0.42, 0.48, hash21( stomaCell.add( vec2( 17.3, 9.1 ) ) ) ).mul( veins.oneMinus() );
		const poreEllip = safeSqrt( su.mul( su ).mul( 16.0 ).add( sv.mul( sv ).mul( 76.0 ) ) );
		const guardEllip = safeSqrt( su.mul( su ).mul( 8.5 ).add( sv.mul( sv ).mul( 20.0 ) ) );
		const breath = sin( shared.time.mul( 0.75 ).add( stomaAng ) ).mul( 0.08 ).add( 0.92 );
		const poreDark = smoothstep( 0.14, 0.42, poreEllip.mul( breath ) ).oneMinus().mul( stomaPresent );
		const guardRing = smoothstep( 0.56, 0.94, guardEllip ).oneMinus().mul( smoothstep( 0.34, 0.62, poreEllip ) ).mul( stomaPresent );

		const leafTissue = shared.trueColor.mul( fbm2( fp.mul( 18.0 ), seedZ ).mul( 0.08 ).add( 0.96 ) )
			.mul( mix( float( 0.92 ), float( 1.08 ), pavement.z ) );
		const leafPaved = mix( leafTissue, shared.accentColor.mul( 0.92 ), pavementWall.mul( 0.24 ) );
		const leafWithVeins = mix( leafPaved, shared.accentColor.mul( 1.14 ), veins.mul( 0.72 ) );
		const leafWithGuard = mix( leafWithVeins, shared.accentColor.mul( 1.24 ), guardRing.mul( 0.62 ) );
		const leafCol = mix( leafWithGuard, shared.trueColor.mul( 0.14 ), poreDark.mul( 0.9 ) );

		// Seawater droplet interior depth: animated sunlit caustics + circular pinpoint plankton glints (zero squares).
		const causticA = sin( fp.x.mul( 5.2 ).add( fbm2( fp.mul( 2.1 ).add( vec2( shared.time.mul( 0.25 ), shared.time.mul( 0.17 ) ) ), seedZ ).mul( 3.2 ) ) );
		const causticB = cos( fp.y.mul( 4.7 ).sub( fbm2( fp.mul( 2.6 ).sub( vec2( shared.time.mul( 0.19 ), shared.time.mul( - 0.14 ) ) ), seedZ.add( 3.0 ) ).mul( 2.8 ) ) );
		const caustic = safePow( causticA.mul( causticB ).mul( 0.5 ).add( 0.5 ), 4.0 );
		const glintCoord = fp.mul( 9.0 ).add( vec2( shared.time.mul( 0.12 ), shared.time.mul( - 0.08 ) ) );
		const deepGlint = pinpointSparkle( glintCoord, float( 0.78 ) )
			.mul( sin( shared.time.mul( 3.2 ).add( hash21( floor( glintCoord ) ).mul( 40.0 ) ) ).mul( 0.4 ).add( 0.6 ) );
		const waterCol = mix( shared.trueColor.mul( 0.58 ), shared.accentColor.mul( 0.86 ), caustic.mul( 0.48 ).add( 0.20 ) )
			.add( vec3( 0.78, 0.96, 1.0 ).mul( deepGlint ).mul( 0.55 ) );

		const albedo = mix(
			mix(
				mix(
					mix( mineralBed, glassBed, isGlass ),
					iceBed,
					isIce
				),
				leafCol,
				isLeaf
			),
			waterCol,
			isWater
		);

		const eps = float( 0.025 );
		const gx = fbm2( fp.add( vec2( eps, 0 ) ).mul( 5.0 ), seedZ ).sub( fbm2( fp.sub( vec2( eps, 0 ) ).mul( 5.0 ), seedZ ) );
		const gz = fbm2( fp.add( vec2( 0, eps ) ).mul( 5.0 ), seedZ ).sub( fbm2( fp.sub( vec2( 0, eps ) ).mul( 5.0 ), seedZ ) );
		const stomaSlopeX = stomaLocal.x.mul( guardRing ).mul( 2.2 ).mul( isLeaf );
		const stomaSlopeZ = stomaLocal.y.mul( guardRing ).mul( 2.2 ).mul( isLeaf );
		const bumpGain = mix( float( 0.55 ), float( 0.72 ), isLeaf ).add( veins.mul( isLeaf ).mul( 0.65 ) );
		const nLocal = safeNorm( vec3( gx.negate().mul( bumpGain ).add( stomaSlopeX ), float( 1.0 ), gz.negate().mul( bumpGain ).add( stomaSlopeZ ) ) );
		const nWorld = safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );

		const saltGrainNight = shared.lightInfo.x.oneMinus().mul( shared.kindB.x ).mul( smoothstep( 0.92, 0.18, shared.reveal ) );
		const lit = sunShade( albedo, shared.accentColor, nWorld, viewDir, shared, shared.habit.z, shared.extras.x, shared.habit.w )
			.add( glassGlow )
			.add( albedo.mul( vec3( 0.36, 0.39, 0.44 ) ).mul( saltGrainNight ) );
		const blurBase = mix( bulk, shared.accentColor, float( 0.16 ) );
		const blurTarget = sunShade( blurBase, shared.accentColor, vec3( 0, 1, 0 ), viewDir, shared, float( 0.16 ), shared.extras.x, shared.habit.w )
			.add( glassGlow.mul( 0.4 ) )
			.add( blurBase.mul( vec3( 0.36, 0.39, 0.44 ) ).mul( saltGrainNight ) );
		const semDetail = max( veins.mul( isLeaf ), max( guardRing.mul( 0.85 ), bedDome.oneMinus().mul( 0.5 ) ) ).clamp( 0, 1 );

		bedMat.colorNode = applyRegime( lit, blurTarget, nWorld, viewDir, semDetail, shared.trueColor, shared, true );
		bedMat.opacityNode = shared.weight;

	}

	const bedMesh = new THREE.Mesh( bedGeo, bedMat );
	bedMesh.name = 'Grain substrate';
	bedMesh.renderOrder = - 30;
	bedMesh.frustumCulled = false;
	bedMesh.raycast = () => {};
	group.add( bedMesh );

	// --- 2B. Hero grain (+ 8 close neighbours in a wrapped 8 mm tile) ---
	const HERO_COUNT = 9;
	const heroBuf = instancedFrom( new THREE.IcosahedronGeometry( 1, 4 ), HERO_COUNT );
	const heroMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: true, depthWrite: true } );
	{

		const iPos = attribute( 'iPos', 'vec4' ); // x, y, z, radius
		const iShape = attribute( 'iShape', 'vec4' ); // yaw, aspectY, seedOffset, tile
		const iCol = attribute( 'iCol', 'vec4' ); // r, g, b, isHero

		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const isIce = shared.mode.z;
		const isGlass = shared.mode.w;
		const isQuartz = shared.kindA.x;
		const isCalcite = shared.kindA.y;
		const isFeldspar = shared.kindA.z;
		const isOlivine = shared.kindA.w;
		const isHalite = shared.kindB.x;
		const isHematite = shared.kindB.y;
		const isIron = shared.kindB.z;
		const isGraphite = shared.kindB.w;
		const isSulfur = shared.kindC.x;
		const tile = iShape.w.max( 1.0 );

		const relXZ = wrapCentered( iPos.xz.sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.78, 0.98, edgeR ).oneMinus();

		// Sculpt unit sphere geometry into each material's iconic macro morphology.
		const p0 = positionGeometry;
		const seedOff = vec3( iShape.z.mul( 13.7 ), iShape.z.mul( 5.3 ), shared.extras.w );
		const macroNoise = mx_noise_float( p0.mul( 1.45 ).add( seedOff ) );
		const pitNoise = mx_noise_float( p0.mul( 5.2 ).add( seedOff.mul( 1.7 ) ) );

		// Quartz & amorphous glass: curved conchoidal fracture scoops + frosted pits.
		const scoopA = smoothstep( 0.42, 0.92, p0.dot( safeNorm( vec3( 0.55, 0.72, 0.42 ) ) ) );
		const scoopB = smoothstep( 0.48, 0.94, p0.dot( safeNorm( vec3( - 0.62, 0.68, - 0.38 ) ) ) );
		const conchoidal = scoopA.mul( 0.14 ).add( scoopB.mul( 0.11 ) );
		const quartzPos = p0.mul( float( 1.0 ).add( macroNoise.mul( 0.14 ) ).sub( conchoidal ).add( pitNoise.mul( 0.025 ) ) );

		// Feldspar: crisp blocky cleavage steps along two perpendicular planes.
		const feldSteps = crystalSteps( p0.y.mul( 0.5 ).add( p0.x.mul( 0.15 ) ).add( 0.5 ), float( 5.0 ), float( 0.92 ) ).x;
		const feldPos = vec3(
			sign( p0.x ).mul( safePow( abs( p0.x ), 0.52 ) ),
			mix( p0.y, feldSteps.sub( 0.5 ).mul( 1.55 ), 0.52 ),
			sign( p0.z ).mul( safePow( abs( p0.z ), 0.52 ) )
		).mul( 0.94 );

		// Halite ONLY: superellipsoid cube with recessed hopper terraces on top (iron is NOT a cube cushion).
		const cubePos = vec3(
			sign( p0.x ).mul( safePow( abs( p0.x ), 0.34 ) ),
			sign( p0.y ).mul( safePow( abs( p0.y ), 0.34 ) ),
			sign( p0.z ).mul( safePow( abs( p0.z ), 0.34 ) )
		).mul( 0.88 );
		const hopper = smoothstep( 0.65, 0.95, p0.y ).mul( max( abs( p0.x ), abs( p0.z ) ).oneMinus().max( 0 ) ).mul( 0.2 );
		const halitePos = vec3( cubePos.x, cubePos.y.sub( hopper ), cubePos.z );

		// Calcite: strongly sheared 75/105 degree rhombohedron with sharp cleavage faces.
		const rhombPos = vec3(
			cubePos.x.add( cubePos.y.mul( 0.34 ) ).add( cubePos.z.mul( 0.26 ) ),
			cubePos.y.mul( 0.82 ),
			cubePos.z.mul( 0.96 ).add( cubePos.y.mul( 0.16 ) )
		);

		// Iron: irregular rough faceted metallic regolith lump with impact pits (no cube cushions).
		const ironPos = p0.mul( float( 0.96 ).add( macroNoise.mul( 0.22 ) ).add( pitNoise.mul( 0.055 ) ) );

		// Hematite: compact rounded metallic/specularite spherule-grain with subtle flat facet bevels.
		const hemPos = p0.mul( float( 0.95 ).add( macroNoise.mul( 0.08 ) ) );

		// Graphite: flat stacked hexagonal flake.
		const ang = p0.z.atan( p0.x.add( 0.000001 ) );
		const hexSector = abs( fract( ang.div( TAU / 6.0 ).add( 0.5 ) ).sub( 0.5 ) ).mul( TAU / 6.0 );
		const hexOutline = float( 0.866 ).div( cos( hexSector ).max( 0.45 ) ).clamp( 0.75, 1.15 );
		const graphitePos = vec3( p0.x.mul( hexOutline ), p0.y.mul( 0.20 ), p0.z.mul( hexOutline ) );

		// Ice: 6-fold dendritic snow crystal with six primary arms and 60-degree side branches.
		const rHoriz = safeSqrt( p0.x.mul( p0.x ).add( p0.z.mul( p0.z ) ) );
		const armAxis = smoothstep( 0.0, 0.34, hexSector ).oneMinus();
		const branchRib = sin( rHoriz.mul( 16.0 ).sub( hexSector.mul( 18.0 ) ) ).mul( 0.5 ).add( 0.5 );
		const dendrite = float( 0.5 ).add( armAxis.mul( 0.68 ) ).add( smoothstep( 0.22, 0.9, rHoriz ).mul( branchRib ).mul( 0.24 ).mul( smoothstep( 0.08, 0.5, hexSector ).oneMinus() ) );
		const snowPlate = vec3( p0.x.mul( dendrite ), p0.y.mul( 0.12 ).mul( armAxis.mul( 0.55 ).add( 0.45 ) ), p0.z.mul( dendrite ) );

		// Water droplet: low surface-tension meniscus dome that clears the lens cleanly.
		const dropletPos = vec3( p0.x.mul( 1.2 ), max( p0.y, - 0.12 ).mul( 0.36 ), p0.z.mul( 1.2 ) );

		let shaped = quartzPos;
		shaped = mix( shaped, feldPos, isFeldspar );
		shaped = mix( shaped, halitePos, isHalite );
		shaped = mix( shaped, rhombPos, isCalcite );
		shaped = mix( shaped, ironPos, isIron );
		shaped = mix( shaped, hemPos, isHematite );
		shaped = mix( shaped, graphitePos, isGraphite );
		shaped = mix( shaped, snowPlate, isIce );
		shaped = mix( shaped, dropletPos, isWater );
		shaped = vec3( shaped.x, shaped.y.mul( iShape.y ), shaped.z );

		const rotated = rotateYXZ( shaped, iShape.x, float( 0 ), float( 0 ) );
		// Collapse hero shell to zero on leaf so the epidermal vein/stomata bed rules cleanly.
		const sc = iPos.w.mul( tileFade ).mul( isLeaf.oneMinus() );
		const sink = shared.flatten.mul( 0.008 );
		const yOut = rotated.y.mul( sc ).add( iPos.y ).mul( shared.flatten.oneMinus() ).sub( sink );
		heroMat.positionNode = vec3( relXZ.x.add( rotated.x.mul( sc ) ), yOut, relXZ.y.add( rotated.z.mul( sc ) ) );

		const nRaw = safeNorm( rotateYXZ( normalGeometry.div( vec3( 1, iShape.y.max( 0.12 ), 1 ) ), iShape.x, float( 0 ), float( 0 ) ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nRaw, 0 ) ).xyz ) );
		const vSurf = varying( p0 );
		const vCol = varying( iCol.rgb );
		const vMeta = varying( vec4( iShape.z, iCol.w, rHoriz, hexSector ) );

		const sp = vSurf;
		const fSeed = vMeta.x.mul( 9.7 ).add( shared.extras.w );
		// Multi-scale crisp macro grain detail so s = -3 (1 mm) always reads sharply with material character.
		const frostPits = voronoi2( sp.xz.mul( 15.0 ).add( vec2( sp.y.mul( 5.0 ), fSeed ) ), float( 0.85 ) );
		const finePits = voronoi2( sp.xz.mul( 42.0 ).add( vec2( fSeed.mul( 1.7 ), sp.y.mul( 9.0 ) ) ), float( 0.88 ) );
		const microPit = smoothstep( 0.08, 0.28, frostPits.x ).mul( smoothstep( 0.06, 0.24, finePits.x ).mul( 0.45 ).add( 0.55 ) );

		// Quartz & glass conchoidal fracture ripples: gentle curved arcs from a distant origin, warped and
		// confined to patches, so they never close into a bullseye around a point on the grain.
		const rippleDist = sp.sub( vec3( 2.6, 1.4, - 1.9 ) ).length().add( mx_noise_float( sp.mul( 3.0 ).add( vec3( fSeed, 1.7, 0 ) ) ).mul( 0.12 ) );
		const ripplePatch = smoothstep( 0.0, 0.35, mx_noise_float( sp.mul( 1.6 ).add( vec3( 0, fSeed, 3.3 ) ) ) );
		const conchRipple = sin( rippleDist.mul( 40.0 ) ).mul( ripplePatch );

		// Calcite: sharp intersecting 75 / 105 degree rhombohedral cleavage lines & twin bands.
		const cAxis1 = abs( fract( sp.x.mul( 7.5 ).add( sp.y.mul( 2.4 ) ) ).sub( 0.5 ) );
		const cAxis2 = abs( fract( sp.x.mul( 1.94 ).add( sp.z.mul( 7.24 ) ).add( sp.y.mul( 1.8 ) ) ).sub( 0.5 ) );
		const calciteCleave = max( smoothstep( 0.045, 0.008, cAxis1 ), smoothstep( 0.045, 0.008, cAxis2 ) );
		const calciteTwin = smoothstep( 0.4, 0.6, sin( sp.x.mul( 22.0 ).add( sp.z.mul( 17.0 ) ) ).mul( 0.5 ).add( 0.5 ) );

		// Feldspar: crisp 90-degree cleavage steps & parallel polysynthetic albite twin stripes.
		const twinBands = sin( sp.x.mul( 38.0 ).add( sp.z.mul( 9.0 ) ) ).mul( 0.5 ).add( 0.5 );
		const feldCleave = crystalSteps( sp.x.mul( 3.2 ).add( sp.z.mul( 0.4 ) ).add( sp.y.mul( 2.2 ) ), float( 6.0 ), float( 0.92 ) );

		// Halite: crisp 90-degree cubic hopper ledges + tiny square brine inclusions.
		const halStep = crystalSteps( max( abs( sp.x ), abs( sp.z ) ).mul( 2.4 ), float( 5.0 ), float( 0.96 ) );
		const halInc = cellLocal( sp.xz.mul( 18.0 ).add( vec2( fSeed, 0 ) ) );
		const halBox = max( abs( halInc.delta.x ), abs( halInc.delta.y ) );
		const halInclusion = smoothstep( 0.17, 0.08, halBox ).mul( smoothstep( 0.52, 0.58, halInc.id ) );

		// Olivine: irregular curved micro-fractures + tiny dark chromite inclusions (bottle-green).
		// Open, wandering fractures (zero lines of a noise, cut into lengths), not a closed crack net.
		const olivCrack = smoothstep( 0.04, 0.0, abs( mx_noise_float( sp.mul( 5.5 ).add( vec3( fSeed, 0, 2.1 ) ) ) ) )
			.mul( smoothstep( - 0.05, 0.2, mx_noise_float( sp.mul( 2.2 ).add( vec3( 4.4, fSeed, 0 ) ) ) ) );
		const olivInc = pinpointSparkle( sp.xz.mul( 16.0 ).add( vec2( fSeed, 3.1 ) ), float( 0.78 ) );

		// Iron: polycrystalline etched metal grains + fine micrometeorite impact pocks (no streaky waffle).
		// Etched meteoritic iron shows a Widmanstatten pattern: kamacite plates in three directions
		// crossing at 60 degrees, edged with bright taenite. Plates come and go along each set.
		const widBand = ( dir, freq, off ) => {

			const u = sp.xz.dot( dir ).mul( freq ).add( off );
			const keep = step( 0.45, hash21( vec2( floor( u ), off.mul( 13.0 ) ) ) );
			return smoothstep( 0.07, 0.0, abs( fract( u ).sub( 0.5 ) ).sub( 0.38 ).abs() ).mul( keep );

		};
		const ironBound = max( widBand( vec2( 1, 0 ), float( 5.5 ), float( 0.3 ) ),
			max( widBand( vec2( 0.5, 0.866 ), float( 5.0 ), float( 1.7 ) ), widBand( vec2( - 0.5, 0.866 ), float( 6.0 ), float( 2.9 ) ) ) ).mul( 0.85 );
		const ironPock = pinpointSparkle( sp.xz.mul( 20.0 ).add( vec2( 2.3, fSeed ) ), float( 0.72 ) );

		// Hematite: dark metallic specularite facets with rust-red powder caught in recessed crevices.
		const hemDust = microPit.oneMinus().mul( 0.9 );

		// Graphite: stacked hexagonal basal step lines & curved cleavage wrinkles.
		const graphSteps = crystalSteps( hexDist( sp.xz.sub( vec2( 1.7, - 1.2 ) ) ).mul( 3.2 ).add( fbm2( sp.xz.mul( 3.5 ), fSeed ).mul( 0.25 ) ), float( 6.0 ), float( 0.9 ) );
		const graphWrinkle = smoothstep( 0.05, 0.008, abs( sin( sp.x.mul( 18.0 ).add( fbm2( sp.xz.mul( 4.0 ), fSeed ).mul( 3.2 ) ) ) ) );

		// Sulfur: stepped resinous orthorhombic crystal ledges & warm amber growth striations.
		const sulfSteps = crystalSteps( sp.x.mul( 2.4 ).add( sp.z.mul( 1.9 ) ), float( 5.0 ), float( 0.75 ) );

		// Basalt-glass: strictly amorphous circular gas vesicles, flow schlieren & quench cracks (glowing if hot).
		const vesC = cellLocal( sp.xz.mul( 9.5 ).add( vec2( fSeed, 1.3 ) ) );
		const vesR = vesC.delta.length();
		const vesHas = smoothstep( 0.42, 0.48, vesC.id );
		const vesBowl = smoothstep( 0.22, 0.07, vesR ).mul( vesHas );
		const vesRim = smoothstep( 0.06, 0.0, abs( vesR.sub( 0.20 ) ) ).mul( vesHas );
		const glassFlow = sin( sp.x.mul( 11.0 ).add( fbm2( sp.xz.mul( 3.2 ), fSeed ).mul( 3.8 ) ) ).mul( 0.5 ).add( 0.5 );
		const quenchCrack = smoothstep( 0.0, 0.05, frostPits.y ).oneMinus();

		// Ice: crisp 6-fold dendritic arms & frost filigree.
		const snowRings = sin( vMeta.z.mul( 26.0 ) ).mul( 0.5 ).add( 0.5 );
		const snowArms = smoothstep( 0.0, 0.28, vMeta.w ).oneMinus();
		const snowFiligree = snowArms.max( snowRings.mul( 0.55 ) );

		// Combine surface-normal detail cleanly per material (glass NEVER gets crystal steps).
		const detailNoise = mx_noise_float( sp.mul( 26.0 ).add( vec3( fSeed, 0, 0 ) ) );
		const detailNoiseZ = mx_noise_float( sp.mul( 26.0 ).add( vec3( 0, fSeed, 4.1 ) ) );
		const stepSlope = feldCleave.y.mul( isFeldspar )
			.add( calciteCleave.mul( isCalcite ) )
			.add( halStep.y.mul( isHalite ) )
			.add( graphSteps.y.mul( isGraphite ) )
			.add( sulfSteps.y.mul( isSulfur ) );
		const detailX = detailNoise.mul( 0.24 )
			.add( conchRipple.mul( 0.28 ).mul( isQuartz.add( isGlass ) ) )
			.add( stepSlope.mul( 0.52 ) )
			.add( vesRim.mul( 0.45 ).mul( isGlass ) )
			.add( ironBound.mul( 0.35 ).mul( isIron ) );
		const detailZ = detailNoiseZ.mul( 0.24 )
			.add( snowFiligree.mul( 0.38 ).mul( isIce ) )
			.add( graphWrinkle.mul( 0.42 ).mul( isGraphite ) )
			.add( olivCrack.mul( 0.35 ).mul( isOlivine ) );
		const nWorld = safeNorm( vNorm.add( vec3( detailX, 0, detailZ ).mul( isWater.mul( 0.85 ).oneMinus() ) ) );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );

		// Blend groundColour toward trueColour smoothly from s = -2 to s = -4 so brightness matches both neighbours.
		const revealMix = shared.reveal.mul( 0.34 ).add( 0.32 );
		const gLum = shared.groundColor.dot( vec3( 0.2126, 0.7152, 0.0722 ) ).max( 0.015 );
		const tLum = shared.trueColor.dot( vec3( 0.2126, 0.7152, 0.0722 ) ).max( 0.015 );
		const hueMatched = shared.trueColor.mul( gLum.div( tLum ).clamp( 0.25, 2.2 ) );
		const grainBase = mix( mix( shared.groundColor, shared.trueColor, revealMix ), shared.trueColor, isHalite.mul( 0.96 ) );

		const quartzCol = mix( shared.accentColor.mul( 0.96 ), grainBase.mul( vCol ), microPit.mul( 0.65 ).add( 0.28 ) )
			.mul( conchRipple.mul( 0.12 ).add( 1.0 ) );
		const calciteCol = mix(
			mix( grainBase.mul( 0.96 ), shared.accentColor, calciteTwin.mul( 0.26 ).add( 0.22 ) ),
			grainBase.mul( 0.55 ),
			calciteCleave.mul( 0.65 )
		);
		const feldsparCol = mix(
			mix( grainBase.mul( 0.80 ), shared.accentColor.mul( 0.96 ), twinBands.mul( 0.42 ) ),
			grainBase.mul( 0.56 ),
			feldCleave.y.mul( 0.55 )
		);
		const olivineCol = mix(
			mix( shared.trueColor.mul( 0.84 ), shared.accentColor.mul( 0.96 ), microPit.mul( 0.38 ) ),
			shared.trueColor.mul( 0.32 ),
			max( olivCrack.mul( 0.62 ), olivInc.mul( 0.75 ) )
		);
		const haliteCol = mix(
			mix( grainBase.mul( 0.90 ), shared.accentColor, halStep.x.mul( 0.34 ) ),
			grainBase.mul( 0.58 ),
			max( halStep.y.mul( 0.55 ), halInclusion.mul( 0.48 ) )
		);
		// Kamacite plates etch to slightly different greys; the taenite edging stays bright.
		const ironCol = mix(
			mix( shared.trueColor.mul( detailNoise.mul( 0.16 ).add( 0.94 ) ), shared.trueColor.mul( 1.3 ), ironBound.mul( 0.6 ) ),
			shared.trueColor.mul( 0.42 ),
			ironPock.mul( 0.55 )
		);
		// Hematite grain: dark metallic specularite crystal faces with rusty red ochre powder in pits.
		const hemSpec = vec3( 0.095, 0.085, 0.090 ).mul( microPit.mul( 0.35 ).add( 0.78 ) );
		const hematiteCol = mix( hemSpec, shared.trueColor.mul( 0.92 ), hemDust.mul( 0.78 ).add( 0.18 ) );
		const graphStepTone = sin( graphSteps.x.mul( 5.0 ) ).mul( 0.5 ).add( 0.5 );
		const graphiteCol = mix(
			shared.trueColor.mul( graphStepTone.mul( 0.36 ).add( 0.80 ) ),
			shared.accentColor.mul( 0.92 ),
			max( graphSteps.y.mul( 0.42 ), graphWrinkle.mul( 0.38 ) )
		);
		const sulfTone = mix( hueMatched, shared.trueColor, revealMix.mul( 0.82 ).add( 0.18 ) );
		const sulfStepTone = sin( sulfSteps.x.mul( 4.0 ) ).mul( 0.5 ).add( 0.5 );
		const sulfurCol = mix( sulfTone.mul( 0.86 ), shared.accentColor.mul( 0.94 ), sulfStepTone.mul( 0.38 ).add( microPit.mul( 0.16 ) ) )
			.mul( sulfSteps.y.mul( 0.28 ).oneMinus() );
		const glassCol = shared.trueColor.mul( glassFlow.mul( 0.26 ).add( 0.82 ) )
			.mul( conchRipple.mul( 0.16 ).add( 1.0 ) )
			.mul( vesBowl.mul( 0.62 ).oneMinus() )
			.add( shared.accentColor.mul( vesRim ).mul( 0.22 ) );
		const iceCol = mix( shared.trueColor.mul( vec3( 0.82, 0.93, 1.0 ) ), vec3( 0.96, 0.99, 1.0 ), snowFiligree.mul( 0.65 ) );
		const waterCol = shared.accentColor.mul( 0.88 );

		const albedo = quartzCol.mul( isQuartz )
			.add( calciteCol.mul( isCalcite ) )
			.add( feldsparCol.mul( isFeldspar ) )
			.add( olivineCol.mul( isOlivine ) )
			.add( haliteCol.mul( isHalite ) )
			.add( ironCol.mul( isIron ) )
			.add( hematiteCol.mul( isHematite ) )
			.add( graphiteCol.mul( isGraphite ) )
			.add( sulfurCol.mul( isSulfur ) )
			.add( glassCol.mul( isGlass ) )
			.add( iceCol.mul( isIce ) )
			.add( waterCol.mul( isWater ) );

		const emberCrack = quenchCrack.mul( isGlass ).mul( shared.extras.y );
		const hotGlow = vec3( 2.6, 0.45, 0.05 ).mul( emberCrack );

		// Graphite is a dull grey metal-like lustre, not a mirror: full specular put a glittering white
		// patch on the grain at s = -3.
		const heroSpec = shared.habit.z.mul( isGraphite.mul( 0.7 ).oneMinus() );
		const saltHeroNight = shared.lightInfo.x.oneMinus().mul( isHalite ).mul( smoothstep( 0.92, 0.18, shared.reveal ) );
		const saltHeroNdl = max( nWorld.dot( safeNorm( viewDir.add( vec3( 0, 0.72, 0 ) ) ) ), 0.0 ).mul( 0.55 ).add( 0.45 );
		const lit = sunShade( albedo, shared.accentColor, nWorld, viewDir, shared, heroSpec, shared.extras.x.mul( isGraphite.mul( 0.5 ).oneMinus() ), shared.habit.w )
			.add( hotGlow )
			.add( albedo.mul( vec3( 0.36, 0.39, 0.44 ) ).mul( saltHeroNdl ).mul( saltHeroNight ) );
		const blurTarget = sunShade( grainBase, shared.accentColor, vec3( 0, 1, 0 ), viewDir, shared, float( 0.18 ), shared.extras.x, shared.habit.w )
			.add( grainBase.mul( vec3( 0.36, 0.39, 0.44 ) ).mul( saltHeroNight ) );
		const semDetail = max( stepSlope, max( microPit.oneMinus().mul( 0.65 ), max( vesRim.mul( isGlass ), snowFiligree.mul( isIce ) ) ) ).clamp( 0, 1 );

		// Water droplet meniscus is translucent in the centre so plankton glints shine through.
		const ndv = abs( nWorld.dot( viewDir ) ).clamp( 0, 1 );
		const dropletAlpha = safePow( ndv.oneMinus(), 1.6 ).mul( 0.62 ).add( 0.14 );
		const matAlpha = mix( float( 1.0 ), dropletAlpha, isWater );

		heroMat.colorNode = applyRegime( lit, blurTarget, nWorld, viewDir, semDetail, shared.trueColor, shared );
		heroMat.opacityNode = shared.weight.mul( matAlpha );

	}

	const heroMesh = new THREE.Mesh( heroBuf.geometry, heroMat );
	heroMesh.name = 'Hero grain';
	heroMesh.renderOrder = - 28;
	heroMesh.frustumCulled = false;
	heroMesh.raycast = () => {};
	group.add( heroMesh );

	// --- 2C. Companion sand grains, tiny waxy leaf dew/trichomes, ice stars, glinting water plankton ---
	const DETAIL_COUNT = 96;
	const detailBuf = instancedFrom( new THREE.IcosahedronGeometry( 1, 1 ), DETAIL_COUNT );
	const detailMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: true, depthWrite: true, side: THREE.DoubleSide } );
	{

		const iPos = attribute( 'iPos', 'vec4' ); // x, y, z, scale
		const iShape = attribute( 'iShape', 'vec4' ); // yaw, aspectY, phase, tile
		const iCol = attribute( 'iCol', 'vec4' ); // r, g, b, kind

		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const isIce = shared.mode.z;
		const isCalcite = shared.kindA.y;
		const tile = iShape.w.max( 0.5 );

		const drift = vec2(
			sin( shared.time.mul( 0.45 ).add( iShape.z.mul( 6.28 ) ) ).mul( 0.12 ),
			cos( shared.time.mul( 0.38 ).add( iShape.z.mul( 4.13 ) ) ).mul( 0.12 )
		).mul( isWater );
		const relXZ = wrapCentered( iPos.xz.add( drift ).sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.76, 0.98, edgeR ).oneMinus();
		const bedY = grainBedRelief( relXZ.add( shared.pan ) );

		const p0 = positionGeometry;
		const ang = p0.z.atan( p0.x.add( 0.000001 ) );
		const iceStar = cos( ang.mul( 6.0 ) ).mul( 0.28 ).add( 0.85 );
		const rhombChip = vec3( p0.x.add( p0.z.mul( 0.26 ) ), p0.y.mul( iShape.y ), p0.z );
		let shaped = mix( vec3( p0.x, p0.y.mul( iShape.y ), p0.z ), rhombChip, isCalcite );
		shaped = mix( shaped, vec3( p0.x.mul( iceStar ), p0.y.mul( 0.22 ), p0.z.mul( iceStar ) ), isIce );
		shaped = mix( shaped, vec3( p0.x, max( p0.y, - 0.1 ).mul( 0.65 ), p0.z ), isLeaf );
		shaped = mix( shaped, vec3( p0.x.mul( 1.8 ), p0.y.mul( 0.55 ), p0.z.mul( 0.75 ) ), isWater );

		const spin = iShape.x.add( shared.time.mul( 0.65 ).mul( isWater ) );
		const rotated = rotateYXZ( shaped, spin, iShape.z.mul( 0.4 ).mul( isLeaf.oneMinus() ), float( 0 ) );
		const sc = iPos.w.mul( tileFade );
		const bobY = sin( shared.time.mul( 0.9 ).add( iShape.z.mul( 12.0 ) ) ).mul( 0.03 ).mul( isWater );
		const baseY = mix( iPos.y, bedY, isLeaf );
		const sink = shared.flatten.mul( 0.008 );
		const yOut = rotated.y.mul( sc ).add( baseY ).add( bobY ).mul( shared.flatten.oneMinus() ).sub( sink );
		detailMat.positionNode = vec3( relXZ.x.add( rotated.x.mul( sc ) ), yOut, relXZ.y.add( rotated.z.mul( sc ) ) );

		const nLocal = safeNorm( rotateYXZ( normalGeometry, spin, iShape.z.mul( 0.4 ).mul( isLeaf.oneMinus() ), float( 0 ) ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz ) );
		const vCol = varying( iCol.rgb );
		const vPhase = varying( iShape.z );

		const nWorld = safeNorm( vNorm );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );
		const glint = safePow( max( nWorld.dot( safeNorm( shared.sun.add( viewDir ) ) ), 0.0 ), 22.0 )
			.mul( sin( shared.time.mul( 2.8 ).add( vPhase.mul( 31.0 ) ) ).mul( 0.45 ).add( 0.65 ) )
			.mul( max( isWater.mul( 1.6 ), isLeaf.mul( 0.9 ) ) )
			.mul( shared.lightInfo.x.mul( 0.8 ).add( 0.2 ) );
		const spec = mix( shared.habit.z, float( 0.92 ), isLeaf );
		const lit = sunShade( vCol, shared.accentColor, nWorld, viewDir, shared, spec, shared.extras.x, shared.habit.w )
			.add( vec3( 0.85, 0.98, 1.0 ).mul( glint ) );
		const blurTarget = sunShade( shared.trueColor, shared.accentColor, vec3( 0, 1, 0 ), viewDir, shared, float( 0.18 ), shared.extras.x, shared.habit.w );

		detailMat.colorNode = applyRegime( lit, blurTarget, nWorld, viewDir, float( 0.55 ), shared.trueColor, shared );
		detailMat.opacityNode = shared.weight.mul( mix( mix( float( 1.0 ), float( 0.58 ), isLeaf ), float( 0.82 ), isWater ) );

	}

	const detailMesh = new THREE.Mesh( detailBuf.geometry, detailMat );
	detailMesh.name = 'Grain companions and plankton';
	detailMesh.renderOrder = - 29;
	detailMesh.frustumCulled = false;
	detailMesh.raycast = () => {};
	group.add( detailMesh );

	const cTmp = new THREE.Color();

	function setSite( site, plan ) {

		const b = stepBounds( plan, 'grain' );
		bounds.top = b.top;
		bounds.bottom = b.bottom;
		const profile = materialProfile( site, plan );
		applySiteUniforms( shared, profile );

		const rand = seeded( profile.seed ^ 0x6c078965 );
		const hPos = heroBuf.pos, hShape = heroBuf.shape, hCol = heroBuf.col;

		// Instance 0 sits dead-centre at (0, 0) with camera-safe low profile (top y <= 0.12)
		// so zooming from s = -2 to s = -4 lands smoothly on its face without lens clipping.
		for ( let i = 0; i < HERO_COUNT; i ++ ) {

			let x = 0, z = 0;
			let radius = profile.isIce ? 0.56 : profile.isWater ? 0.58 : 0.45;
			if ( i > 0 ) {

				const angle = ( ( i - 1 ) / ( HERO_COUNT - 1 ) ) * TAU + ( rand() - 0.5 ) * 0.35;
				const dist = 1.65 + rand() * 1.15;
				x = Math.cos( angle ) * dist;
				z = Math.sin( angle ) * dist;
				radius *= 0.65 + rand() * 0.48;

			}

			const aspectY = profile.isIce ? 0.48 : profile.isWater ? 0.52 : profile.isGraphite ? 0.38 : 0.36 + rand() * 0.1;
			hPos[ i * 4 ] = x;
			hPos[ i * 4 + 1 ] = profile.isWater ? - 0.02 : - 0.07 * radius;
			hPos[ i * 4 + 2 ] = z;
			hPos[ i * 4 + 3 ] = radius;

			hShape[ i * 4 ] = i === 0 ? 0.35 : rand() * TAU;
			hShape[ i * 4 + 1 ] = aspectY;
			hShape[ i * 4 + 2 ] = rand();
			hShape[ i * 4 + 3 ] = 8.0;

			const shade = i === 0 ? 1.0 : 0.8 + rand() * 0.34;
			hCol[ i * 4 ] = shade;
			hCol[ i * 4 + 1 ] = shade;
			hCol[ i * 4 + 2 ] = shade;
			hCol[ i * 4 + 3 ] = i === 0 ? 1 : 0;

		}

		heroBuf.posAttr.needsUpdate = true;
		heroBuf.shapeAttr.needsUpdate = true;
		heroBuf.colAttr.needsUpdate = true;
		heroBuf.geometry.instanceCount = HERO_COUNT;

		const dPos = detailBuf.pos, dShape = detailBuf.shape, dCol = detailBuf.col;
		for ( let i = 0; i < DETAIL_COUNT; i ++ ) {

			const fineTier = i >= 56;
			const tile = fineTier ? 2.4 : 8.0;
			let x = ( rand() - 0.5 ) * tile;
			let z = ( rand() - 0.5 ) * tile;

			if ( ! profile.isLeaf && ! profile.isWater && ! fineTier && Math.hypot( x, z ) < 0.85 ) {

				const a = rand() * TAU;
				x = Math.cos( a ) * ( 0.95 + rand() * 2.2 );
				z = Math.sin( a ) * ( 0.95 + rand() * 2.2 );

			}

			let size = fineTier ? 0.016 + rand() * 0.036 : 0.1 + rand() * 0.22;
			let y = - 0.12 + rand() * 0.06;
			let aspectY = 0.42 + rand() * 0.3;

			if ( profile.isWater ) {

				size = fineTier ? 0.012 + rand() * 0.022 : 0.028 + rand() * 0.058;
				y = - 0.08 + rand() * 0.14;
				aspectY = 0.48 + rand() * 0.36;

			} else if ( profile.isLeaf ) {

				size = fineTier ? 0.005 + rand() * 0.009 : 0.012 + rand() * 0.018;
				y = 0.0;
				aspectY = 0.55;

			} else if ( profile.isIce ) {

				size = fineTier ? 0.024 + rand() * 0.048 : 0.1 + rand() * 0.2;
				y = - 0.1 + rand() * 0.06;

			}

			dPos[ i * 4 ] = x;
			dPos[ i * 4 + 1 ] = y;
			dPos[ i * 4 + 2 ] = z;
			dPos[ i * 4 + 3 ] = size;

			dShape[ i * 4 ] = rand() * TAU;
			dShape[ i * 4 + 1 ] = aspectY;
			dShape[ i * 4 + 2 ] = rand();
			dShape[ i * 4 + 3 ] = tile;

			if ( profile.isWater ) {

				cTmp.setRGB( 0.55 + rand() * 0.42, 0.82 + rand() * 0.16, 0.72 + rand() * 0.26 );
				if ( rand() < 0.38 ) cTmp.lerp( scratchA.setRGB( 0.76, 0.88, 0.42 ), 0.65 );

			} else if ( profile.isLeaf ) {

				cTmp.copy( profile.accentColor ).lerp( scratchA.setRGB( 0.9, 0.98, 0.88 ), 0.52 );

			} else if ( profile.isHematite ) {

				if ( rand() < 0.55 ) cTmp.setRGB( 0.09, 0.09, 0.10 );
				else cTmp.copy( profile.trueColor ).multiplyScalar( 0.7 + rand() * 0.35 );

			} else {

				cTmp.copy( profile.groundColor ).lerp( profile.trueColor, 0.55 ).lerp( profile.accentColor, rand() * 0.35 );
				cTmp.multiplyScalar( 0.78 + rand() * 0.38 );

			}

			dCol[ i * 4 ] = cTmp.r;
			dCol[ i * 4 + 1 ] = cTmp.g;
			dCol[ i * 4 + 2 ] = cTmp.b;
			dCol[ i * 4 + 3 ] = fineTier ? 1 : 0;

		}

		detailBuf.posAttr.needsUpdate = true;
		detailBuf.shapeAttr.needsUpdate = true;
		detailBuf.colAttr.needsUpdate = true;
		detailBuf.geometry.instanceCount = DETAIL_COUNT;

	}

	return {
		id: 'grain',
		get top() {

			return bounds.top;

		},
		get bottom() {

			return bounds.bottom;

		},
		unitLog: bounds.unitLog,
		group,
		setSite,
		update( frame ) {

			applyFrameUniforms( shared, frame, bounds.top, bounds.bottom, 0.35 );

		},
		pick() {

			return null;

		},
		dispose() {

			group.removeFromParent();
			bedGeo.dispose();
			bedMat.dispose();
			heroBuf.geometry.dispose();
			heroMat.dispose();
			detailBuf.geometry.dispose();
			detailMat.dispose();

		}
	};

}

// =============================================================================
// Layer 3: microscope (100 um -> 500 nm, unitLog = -5.0, 1 unit = 10 um)
// Transmitted brightfield for thin-section/translucent materials (leaf, seawater,
// ice, quartz, calcite, halite, feldspar, olivine, sulfur); reflected-light
// metallography for opaque materials (hematite, iron, graphite, basalt-glass).
// =============================================================================

function createMicroscopeLayer() {

	const group = new THREE.Group();
	group.name = 'Micro light microscope';
	const shared = createSharedUniforms();
	const bounds = { ...DEFAULT_STEPS.microscope };

	// Calibrated Beer-Lambert brightfield transmission for translucent thin sections,
	// water and plant cells. lampGain scales condenser brightness per material so the
	// microscope matches the grain layer's mean colour instead of bleaching to white.
	const transmittedShade = ( tint, opticalDepth, nWorld, viewDir, edgeStrength, lampGain ) => {

		const ndv = abs( nWorld.dot( viewDir ) ).clamp( 0, 1 );
		const refractEdge = safePow( ndv.oneMinus(), 1.85 );
		const lamp = vec3( 0.96, 0.98, 0.97 ).mul( lampGain );
		const safeTint = vec3(
			tint.x.clamp( 0.004, 0.98 ),
			tint.y.clamp( 0.004, 0.98 ),
			tint.z.clamp( 0.004, 0.98 )
		);
		const transmitted = lamp.mul( safePow3( safeTint, opticalDepth.max( 0.12 ) ) );
		const edgeDark = refractEdge.mul( edgeStrength ).mul( 0.56 ).oneMinus();
		const phaseSheen = smoothstep( 0.22, 0.48, ndv ).mul( smoothstep( 0.48, 0.76, ndv ).oneMinus() )
			.mul( 0.08 ).mul( edgeStrength );
		return transmitted.mul( edgeDark ).add( safeTint.mul( phaseSheen ) );

	};

	// Reflected-light (incident / metallographic) microscope shading for opaque materials
	// (hematite, iron, graphite, basalt-glass): coaxial white illuminator + subtle grazing rim,
	// preserving their true dark metallic or obsidian colours instead of lighting from behind.
	const reflectedMicroShade = ( baseCol, accent, nWorld, viewDir, specStrength, metallic ) => {

		const incDir = safeNorm( vec3( 0.22, 0.94, 0.24 ) );
		const ndl = max( nWorld.dot( incDir ), 0.0 );
		const ndv = abs( nWorld.dot( viewDir ) ).clamp( 0, 1 );
		const halfVec = safeNorm( incDir.add( viewDir ) );
		const ndh = max( nWorld.dot( halfVec ), 0.0 );
		const specPow = mix( float( 16.0 ), float( 56.0 ), specStrength );
		const spec = safePow( ndh, specPow ).mul( specStrength ).mul( mix( float( 0.16 ), float( 0.30 ), metallic ) );
		const specTint = mix( vec3( 0.92, 0.93, 0.96 ), accent, metallic.mul( 0.6 ) );
		const diffuse = baseCol.mul( float( 1.0 ).sub( metallic.mul( 0.34 ) ) ).mul( ndl.mul( 0.68 ).add( 0.22 ) );
		const grazing = safePow( ndv.oneMinus(), 3.2 ).mul( specStrength ).mul( 0.12 );
		const envMetal = accent.mul( metallic ).mul( 0.045 );
		return diffuse.add( specTint.mul( spec.add( grazing ) ) ).add( envMetal );

	};

	// --- 3A. Microscope slide (multi-scale structure across s = -4, -5 and -5.9) ---
	const slideGeo = skirtPlaneGeometry( 96, 14, 170, 3.6 );
	const slideMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: false, depthWrite: false } );
	{

		const p = positionGeometry.xz.add( shared.pan );
		const seedZ = shared.extras.w;
		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const isIce = shared.mode.z;
		const isGlass = shared.mode.w;
		const isQuartz = shared.kindA.x;
		const isCalcite = shared.kindA.y;
		const isFeldspar = shared.kindA.z;
		const isOlivine = shared.kindA.w;
		const isHalite = shared.kindB.x;
		const isHematite = shared.kindB.y;
		const isIron = shared.kindB.z;
		const isGraphite = shared.kindB.w;
		const isSulfur = shared.kindC.x;
		const isOpaque = shared.kindC.y;
		const transGain = shared.kindC.z;
		const microDepth = shared.kindC.w;

		// Keep the slide strictly on y = 0 so large planet seed phases never lift it into the lens.
		slideMat.positionNode = positionGeometry;

		const vCoord = varying( p );
		const fp = vCoord;

		// Three spatial octaves ensure crisp structure at s = -4 (10 units), s = -5 (1 unit) and s = -5.9 (0.126 units).
		const vCoarse = voronoi2( fp.mul( 0.85 ), float( 0.84 ) );
		const vMed = voronoi2( fp.mul( 5.8 ), float( 0.86 ) );
		const vFine = voronoi2( fp.mul( 28.0 ), float( 0.88 ) );
		const warpMed = fbm2( fp.mul( 1.9 ), seedZ );
		const warpFine = fbm2( fp.mul( 14.0 ), seedZ.add( 3.7 ) );
		// Fade fine-octave detail in past s = -4.3 so s = -4 never aliases. Near s = -5.9 the view is
		// only about five wavelengths of light wide (resUnits / viewWidth ~ 0.20), so detail finer than
		// about half the wavelength blurs away and every remaining line widens and softens.
		const optBlur = smoothstep( 0.04, 0.20, shared.view.y.div( shared.view.x.max( 0.001 ) ) );
		const limit = max( optBlur, smoothstep( 0.62, 0.86, shared.reveal ) );
		const edgeSoft = limit.mul( 0.68 ).oneMinus();
		const fineVis = smoothstep( 0.12, 0.48, shared.reveal ).mul( limit.oneMinus() );
		const wLine = mix( float( 0.038 ), float( 0.20 ), limit );
		const wCrack = mix( float( 0.05 ), float( 0.22 ), limit );

		// Shared cell-local inclusion/vesicle probes at medium (s = -5) and fine (s = -5.9) scales.
		// Centres stay well inside each cell so no feature ever clips into a hard square.
		const incMed = cellLocal( fp.mul( 4.6 ).add( vec2( 1.7, - 0.9 ) ) );
		const incFine = cellLocal( fp.mul( 24.0 ).add( vec2( - 2.3, 1.4 ) ) );
		const incMedR = incMed.delta.length();
		const incFineR = incFine.delta.length();
		const incMedOn = smoothstep( 0.36, 0.42, incMed.id ).mul( limit.mul( 0.72 ).oneMinus() );
		const incFineOn = smoothstep( 0.32, 0.38, incFine.id ).mul( fineVis );

		// 1. Quartz: distributed planar growth terraces, conchoidal micro-fractures, spiral growth hills & fluid inclusions.
		const qTerrM = crystalSteps( fp.x.mul( 1.35 ).add( fp.y.mul( 0.78 ) ).add( warpMed.mul( 0.42 ) ), float( 4.2 ), mix( float( 0.82 ), float( 0.1 ), limit ) );
		const qTerrF = crystalSteps( fp.x.mul( 9.2 ).sub( fp.y.mul( 5.3 ) ).add( warpFine.mul( 0.35 ) ), float( 3.6 ), float( 0.82 ) );
		const qTerrTone = sin( qTerrM.x.mul( 6.5 ) ).mul( 0.5 ).add( 0.5 );
		const qCrackM = smoothstep( 0.0, wCrack, vMed.y ).oneMinus().mul( 0.72 );
		const qFluidRimM = smoothstep( 0.24, 0.16, incMedR ).mul( smoothstep( 0.08, 0.17, incMedR ) ).mul( incMedOn );
		const qBubbleM = smoothstep( 0.085, 0.03, incMed.delta.sub( vec2( 0.04, - 0.03 ) ).length() ).mul( incMedOn );
		const qFluidRimF = smoothstep( 0.24, 0.15, incFineR ).mul( smoothstep( 0.07, 0.16, incFineR ) ).mul( incFineOn );
		const qBubbleF = smoothstep( 0.08, 0.028, incFine.delta.sub( vec2( 0.035, - 0.03 ) ).length() ).mul( incFineOn );
		const qEdge = max( max( qTerrM.y.mul( 0.78 ), qCrackM ), max( qTerrF.y.mul( 0.72 ).mul( fineVis ), max( qFluidRimM, qFluidRimF.mul( 0.9 ) ) ) );
		const qDepth = microDepth.mul( qTerrTone.mul( 0.26 ).add( 0.88 ) ).add( qFluidRimM.mul( 0.55 ) ).add( qFluidRimF.mul( 0.45 ) ).sub( max( qBubbleM, qBubbleF ).mul( 0.38 ) );

		// 2. Calcite: intersecting 75 / 105 degree rhombohedral cleavage, twin lamellae & nested rhombic etch pits.
		const cR1M = abs( fract( fp.x.mul( 1.85 ).add( warpMed.mul( 0.04 ) ) ).sub( 0.5 ) );
		const cR2M = abs( fract( fp.x.mul( 0.478 ).add( fp.y.mul( 1.787 ) ).add( warpMed.mul( 0.04 ) ) ).sub( 0.5 ) );
		const cR1F = abs( fract( fp.x.mul( 11.5 ) ).sub( 0.5 ) );
		const cR2F = abs( fract( fp.x.mul( 2.976 ).add( fp.y.mul( 11.11 ) ) ).sub( 0.5 ) );
		const cCleaveM = max( smoothstep( wLine, float( 0.008 ), cR1M ), smoothstep( wLine, float( 0.008 ), cR2M ) );
		const cCleaveF = max( smoothstep( 0.044, 0.01, cR1F ), smoothstep( 0.044, 0.01, cR2F ) ).mul( fineVis );
		const cTwin = smoothstep( 0.35, 0.65, sin( fp.x.mul( 9.2 ).add( fp.y.mul( 7.0 ) ) ).mul( 0.5 ).add( 0.5 ) );
		const cPitM = rhombDist( incMed.delta );
		const cPitF = rhombDist( incFine.delta );
		const cEtchM = smoothstep( 0.22, 0.14, cPitM ).mul( smoothstep( 0.04, 0.14, cPitM ) ).mul( incMedOn );
		const cEtchF = smoothstep( 0.22, 0.13, cPitF ).mul( smoothstep( 0.04, 0.13, cPitF ) ).mul( incFineOn );
		const cEdge = max( max( cCleaveM, cCleaveF.mul( 0.85 ) ), max( cEtchM, cEtchF.mul( 0.9 ) ) );
		const cDepth = microDepth.mul( cTwin.mul( 0.24 ).add( 0.88 ) ).add( cEdge.mul( 0.58 ) );

		// 3. Feldspar: 90-degree cleavage steps, crisp parallel polysynthetic albite twinning & exsolution lamellae.
		const fTwinM = smoothstep( 0.35, 0.65, sin( fp.x.mul( 8.8 ).add( fp.y.mul( 2.1 ) ) ).mul( 0.5 ).add( 0.5 ) );
		const fTwinF = smoothstep( 0.35, 0.65, sin( fp.x.mul( 42.0 ).add( fp.y.mul( 10.0 ) ) ).mul( 0.5 ).add( 0.5 ) );
		const fTwin = mix( fTwinM, fTwinF, fineVis.mul( 0.55 ) );
		const fCleaveM = max( smoothstep( wLine, float( 0.008 ), abs( fract( fp.x.mul( 1.6 ) ).sub( 0.5 ) ) ), smoothstep( wLine, float( 0.008 ), abs( fract( fp.y.mul( 1.6 ) ).sub( 0.5 ) ) ) );
		const fCleaveF = max( smoothstep( 0.042, 0.01, abs( fract( fp.x.mul( 12.0 ) ).sub( 0.5 ) ) ), smoothstep( 0.042, 0.01, abs( fract( fp.y.mul( 12.0 ) ).sub( 0.5 ) ) ) ).mul( fineVis );
		const fExsol = smoothstep( 0.68, 0.92, sin( fp.y.mul( 26.0 ).sub( fp.x.mul( 6.0 ) ).add( warpMed.mul( 1.2 ) ) ) ).mul( fineVis );
		const fEdge = max( fCleaveM, max( fCleaveF.mul( 0.82 ), abs( fTwinM.sub( 0.5 ) ).oneMinus().mul( 0.45 ) ) );
		const fDepth = microDepth.mul( fTwin.mul( 0.42 ).add( 0.78 ) ).add( fEdge.mul( 0.52 ) ).sub( fExsol.mul( 0.14 ) );

		// 4. Olivine: bottle-green fractured crystal with irregular curved cracks & dark chromite inclusions.
		// Olivine has no cleavage, so it breaks along curved, open fractures that wander and stop,
		// not a closed polygon net: zero lines of the warp noise, cut into lengths by coarse cells.
		const oCut = smoothstep( 0.42, 0.5, vCoarse.z );
		const oCrackC = smoothstep( mix( float( 0.03 ), float( 0.16 ), limit ), 0.0, abs( warpMed ) ).mul( oCut ).mul( edgeSoft );
		const oCrackM = smoothstep( mix( float( 0.03 ), float( 0.16 ), limit ), 0.0, abs( warpMed.add( 0.22 ) ) ).mul( smoothstep( 0.52, 0.6, vMed.z ) ).mul( edgeSoft );
		const oCrackF = smoothstep( 0.035, 0.0, abs( warpFine ) ).mul( smoothstep( 0.5, 0.58, vFine.z ) ).mul( fineVis );
		const oChromM = smoothstep( 0.14, 0.06, incMedR ).mul( incMedOn );
		const oChromF = smoothstep( 0.14, 0.05, incFineR ).mul( incFineOn );
		const oEdge = max( max( oCrackC, oCrackM.mul( 0.9 ) ), max( oCrackF.mul( 0.8 ), max( oChromM, oChromF ) ) );
		const oDepth = microDepth.mul( mix( float( 0.82 ), float( 1.26 ), vMed.z ) ).add( oEdge.mul( 0.95 ) );

		// 5. Halite: orthogonal 90-degree cubic hopper steps + abundant square brine fluid inclusions with vapour bubbles.
		const hGridM = max( smoothstep( wLine, float( 0.008 ), abs( fract( fp.x.mul( 2.1 ) ).sub( 0.5 ) ) ), smoothstep( wLine, float( 0.008 ), abs( fract( fp.y.mul( 2.1 ) ).sub( 0.5 ) ) ) );
		const hGridF = max( smoothstep( 0.044, 0.01, abs( fract( fp.x.mul( 14.0 ) ).sub( 0.5 ) ) ), smoothstep( 0.044, 0.01, abs( fract( fp.y.mul( 14.0 ) ).sub( 0.5 ) ) ) ).mul( fineVis );
		const hBoxM = max( abs( incMed.delta.x ), abs( incMed.delta.y ) );
		const hBoxF = max( abs( incFine.delta.x ), abs( incFine.delta.y ) );
		const hFluidM = smoothstep( 0.22, 0.15, hBoxM ).mul( smoothstep( 0.07, 0.16, hBoxM ) ).mul( incMedOn );
		const hFluidF = smoothstep( 0.22, 0.14, hBoxF ).mul( smoothstep( 0.07, 0.15, hBoxF ) ).mul( incFineOn );
		const hEdge = max( max( hGridM, hGridF.mul( 0.85 ) ), max( hFluidM, hFluidF.mul( 0.92 ) ) );
		const hDepth = microDepth.mul( mix( float( 0.86 ), float( 1.16 ), vMed.z ) ).add( hEdge.mul( 0.62 ) ).sub( max( qBubbleM, qBubbleF ).mul( 0.32 ) );

		// 6. Ice: interlocking frost grain boundaries (120-degree triple junctions) + spherical air micro-bubbles.
		const iBoundC = smoothstep( 0.0, wCrack, vCoarse.y ).oneMinus();
		const iBoundM = smoothstep( 0.0, wCrack.mul( 1.15 ), vMed.y ).oneMinus();
		const iBoundF = smoothstep( 0.0, 0.065, vFine.y ).oneMinus().mul( fineVis );
		const iBubM = smoothstep( 0.18, 0.11, incMedR ).mul( smoothstep( 0.05, 0.12, incMedR ) ).mul( incMedOn );
		const iBubF = smoothstep( 0.18, 0.10, incFineR ).mul( smoothstep( 0.04, 0.11, incFineR ) ).mul( incFineOn );
		const iEdge = max( max( iBoundC, iBoundM.mul( 0.9 ) ), max( iBoundF.mul( 0.78 ), max( iBubM, iBubF ) ) );
		const iDepth = microDepth.mul( mix( float( 0.86 ), float( 1.18 ), vMed.z ) ).add( iEdge.mul( 0.58 ) );

		// 7. Sulfur: rich amber-yellow orthorhombic cleavage, twin bands & dark resinous inclusions.
		const sCleaveM = max( smoothstep( wLine, float( 0.008 ), abs( fract( fp.x.mul( 1.7 ).add( fp.y.mul( 0.9 ) ) ).sub( 0.5 ) ) ), smoothstep( wLine, float( 0.008 ), abs( fract( fp.y.mul( 2.3 ).sub( fp.x.mul( 0.6 ) ) ).sub( 0.5 ) ) ) );
		const sCleaveF = max( smoothstep( 0.045, 0.01, abs( fract( fp.x.mul( 12.0 ).add( fp.y.mul( 6.4 ) ) ).sub( 0.5 ) ) ), smoothstep( 0.045, 0.01, abs( fract( fp.y.mul( 16.0 ).sub( fp.x.mul( 4.2 ) ) ).sub( 0.5 ) ) ) ).mul( fineVis );
		const sTwin = smoothstep( 0.32, 0.68, sin( fp.x.mul( 7.5 ).sub( fp.y.mul( 5.5 ) ) ).mul( 0.5 ).add( 0.5 ) );
		const sEdge = max( max( sCleaveM, sCleaveF.mul( 0.85 ) ), max( oChromM, oChromF ).mul( 0.85 ) );
		const sDepth = microDepth.mul( sTwin.mul( 0.34 ).add( 0.84 ) ).add( sEdge.mul( 0.65 ) );

		// --- Combine translucent mineral thin-section depth & edge ---
		const transEdgeSharp = qEdge.mul( isQuartz )
			.add( cEdge.mul( isCalcite ) )
			.add( fEdge.mul( isFeldspar ) )
			.add( oEdge.mul( isOlivine ) )
			.add( hEdge.mul( isHalite ) )
			.add( iEdge.mul( isIce ) )
			.add( sEdge.mul( isSulfur ) ).clamp( 0, 1 );
		const transEdge = transEdgeSharp.mul( edgeSoft );
		const transDepthSharp = qDepth.mul( isQuartz )
			.add( cDepth.mul( isCalcite ) )
			.add( fDepth.mul( isFeldspar ) )
			.add( oDepth.mul( isOlivine ) )
			.add( hDepth.mul( isHalite ) )
			.add( iDepth.mul( isIce ) )
			.add( sDepth.mul( isSulfur ) );
		const transDepth = mix( transDepthSharp, microDepth.mul( 1.04 ), limit.mul( 0.62 ) );
		const transTintBase = mix( shared.trueColor, shared.accentColor, transEdge.mul( 0.14 ) );
		// Olivine fracture seams carry subtle dark iron-oxide alteration tint.
		const transTint = mix( transTintBase, vec3( 0.14, 0.11, 0.04 ), max( oCrackM, oChromM ).mul( isOlivine ).mul( 0.55 ) );

		// --- Four OPAQUE reflected-light microscope structures ---

		// 8. Basalt-glass: strictly AMORPHOUS obsidian (NO crystal terraces!) with curved conchoidal
		// fracture ribs (Wallner lines), circular vesicles, swirling flow banding & hot quench cracks.
		const gFlowM = sin( fp.x.mul( 2.8 ).add( fp.y.mul( 1.2 ) ).add( warpMed.mul( 4.6 ) ) ).mul( 0.5 ).add( 0.5 );
		const gFlowF = sin( fp.x.mul( 22.0 ).sub( fp.y.mul( 13.0 ) ).add( warpFine.mul( 3.8 ) ) ).mul( 0.5 ).add( 0.5 ).mul( fineVis );
		const gWallner = sin( fp.sub( vec2( 0.4, - 0.3 ) ).length().mul( 26.0 ).add( warpMed.mul( 2.5 ) ) ).mul( 0.5 ).add( 0.5 ).mul( fineVis.mul( 0.6 ).add( 0.4 ) ).mul( edgeSoft );
		const gVesM = smoothstep( 0.24, 0.10, incMedR ).mul( incMedOn );
		const gVesRimM = smoothstep( mix( float( 0.055 ), float( 0.18 ), limit ), 0.0, abs( incMedR.sub( 0.21 ) ) ).mul( incMedOn ).mul( edgeSoft );
		const gVesF = smoothstep( 0.22, 0.09, incFineR ).mul( incFineOn );
		const gVesRimF = smoothstep( 0.055, 0.0, abs( incFineR.sub( 0.19 ) ) ).mul( incFineOn );
		// Near the light limit, narrow glowing quench cracks spread into a wide soft out-of-focus glow.
		const gQuenchCoarse = smoothstep( 0.0, mix( float( 0.05 ), float( 0.34 ), limit ), vCoarse.y ).oneMinus().mul( limit.mul( 0.42 ).oneMinus() );
		const gQuenchMed = smoothstep( 0.0, mix( float( 0.055 ), float( 0.38 ), limit ), vMed.y ).oneMinus().mul( 0.85 ).mul( limit.mul( 0.82 ).oneMinus() );
		const gQuench = max( gQuenchCoarse, gQuenchMed )
			.max( smoothstep( 0.0, 0.06, vFine.y ).oneMinus().mul( 0.65 ).mul( fineVis ) );
		const glassBase = shared.trueColor.mul( gFlowM.mul( 0.34 ).add( gFlowF.mul( 0.18 ) ).add( gWallner.mul( 0.18 ) ).add( 0.72 ) )
			.mul( max( gVesM, gVesF ).mul( 0.72 ).oneMinus() )
			.add( shared.accentColor.mul( max( gVesRimM, gVesRimF ) ).mul( 0.45 ) );
		const glassPulse = sin( shared.time.mul( 2.1 ).add( vMed.z.mul( 6.28 ) ) ).mul( 0.18 ).add( 0.90 );
		const glassHot = vec3( 2.2, 0.40, 0.045 ).mul( gQuench ).mul( shared.extras.y ).mul( glassPulse ).mul( isGlass );
		const gEdge = max( gQuench.mul( edgeSoft ), max( max( gVesRimM, gVesRimF ), gWallner.mul( 0.45 ) ) );

		// 9. Hematite: dark steel-grey specularite crystal plates with cherry-red internal fracture glints.
		// Specular hematite is a felt of thin plates: under reflected light each plate shows its own grey
		// (bireflectance), with red internal reflections in the gaps. Two lath sets 60 degrees apart, no crack net.
		const hemR1 = vec2( fp.x.mul( 0.8 ).add( fp.y.mul( 0.6 ) ), fp.y.mul( 0.8 ).sub( fp.x.mul( 0.6 ) ) ).add( vec2( warpMed.mul( 0.25 ), 0 ) );
		const hemR2 = vec2( hemR1.x.mul( 0.5 ).sub( hemR1.y.mul( 0.866 ) ), hemR1.x.mul( 0.866 ).add( hemR1.y.mul( 0.5 ) ) );
		const hemL1 = cellLocal( hemR1.mul( vec2( 2.4, 8.5 ) ) );
		const hemL2 = cellLocal( hemR2.mul( vec2( 2.4, 8.5 ) ).add( vec2( 0.37, 0.61 ) ) );
		const hemM1 = smoothstep( 0.34, mix( float( 0.2 ), float( 0.04 ), limit ), hemL1.delta.mul( vec2( 0.9, 1.0 ) ).length() );
		const hemM2 = smoothstep( 0.34, mix( float( 0.2 ), float( 0.04 ), limit ), hemL2.delta.mul( vec2( 0.9, 1.0 ) ).length() ).mul( smoothstep( 0.35, 0.45, hemL2.id ) );
		const hemOnTop = hemM2.greaterThan( 0.5 ).select( hemL2.id, hemL1.id );
		const hemAniso = mix( float( 0.62 ), float( 1.45 ), mix( hemOnTop, float( 0.5 ), limit.mul( 0.72 ) ) ).mul( mix( float( 0.86 ), float( 1.16 ), mix( float( 0.5 ), vFine.z, fineVis ) ) );
		const hemCrack = max( hemM1, hemM2 ).oneMinus().mul( 0.75 ).mul( edgeSoft );
		const hemTwin = sin( fp.x.mul( 24.0 ).add( fp.y.mul( 14.0 ) ).add( hemOnTop.mul( 9.0 ) ) ).mul( 0.5 ).add( 0.5 ).mul( fineVis );
		const hemSteel = vec3( 0.032, 0.030, 0.034 ).mul( hemAniso ).mul( hemTwin.mul( 0.22 ).add( 0.88 ) );
		const hemRedGlint = shared.trueColor.mul( 0.30 );
		const hematiteBase = mix( hemSteel, hemRedGlint, max( hemCrack.mul( 0.78 ), max( oChromM, oChromF ).mul( 0.55 ) ) );

		// 10. Iron: neutral metallic steel-grey etched ferrite/kamacite grains, slip bands & oxide inclusions.
		// Polished iron in reflected light is a nearly even bright grey. What shows is sparse straight
		// Neumann lamellae (twin bands from shock), in a different direction per crystal, and dark inclusions.
		const feAngC = vCoarse.z.mul( TAU );
		const feLamU = fp.x.mul( cos( feAngC ) ).add( fp.y.mul( sin( feAngC ) ) ).mul( 3.2 );
		const feLamOn = step( 0.62, hash21( vec2( floor( feLamU ), vCoarse.z.mul( 91.0 ) ) ) );
		const feBound = smoothstep( mix( float( 0.05 ), float( 0.24 ), limit ), 0.0, abs( fract( feLamU ).sub( 0.5 ) ) ).mul( feLamOn ).mul( 0.7 ).mul( edgeSoft );
		const feSlip = sin( fp.x.mul( cos( feAngC ) ).add( fp.y.mul( sin( feAngC ) ) ).mul( 34.0 ) ).mul( 0.5 ).add( 0.5 ).mul( fineVis ).mul( 0.4 );
		const feTone = warpMed.mul( 0.22 ).add( 1.0 ).mul( warpFine.mul( 0.1 ).mul( limit.oneMinus() ).add( 1.0 ) );
		const feInc = max( oChromM, oChromF );
		const ironBase = shared.trueColor.mul( feTone ).mul( feSlip.mul( 0.16 ).add( 0.92 ) )
			.mul( feBound.mul( 0.68 ).oneMinus() )
			.mul( feInc.mul( 0.72 ).oneMinus() );

		// 11. Graphite: dark charcoal-steel layered basal flakes with metallic sheen & cleavage wrinkles.
		const grEdgeM = smoothstep( 0.0, wCrack.mul( 1.1 ), vMed.y ).oneMinus().mul( edgeSoft );
		const grEdgeF = smoothstep( 0.0, 0.07, vFine.y ).oneMinus().mul( fineVis );
		const grWrinkleM = smoothstep( mix( float( 0.06 ), float( 0.26 ), limit ), 0.008, abs( sin( fp.x.mul( 5.2 ).add( warpMed.mul( 3.2 ) ) ) ) ).mul( edgeSoft );
		const grWrinkleF = smoothstep( 0.06, 0.008, abs( sin( fp.y.mul( 28.0 ).sub( fp.x.mul( 11.0 ) ).add( warpFine.mul( 2.8 ) ) ) ) ).mul( fineVis );
		const grPlate = mix( float( 0.62 ), float( 1.38 ), mix( vMed.z, float( 0.5 ), limit.mul( 0.72 ) ) ).mul( mix( float( 0.86 ), float( 1.14 ), mix( float( 0.5 ), vFine.z, fineVis ) ) );
		const grEdge = max( max( grEdgeM, grEdgeF.mul( 0.85 ) ), max( grWrinkleM, grWrinkleF.mul( 0.85 ) ) );
		const graphiteBase = mix(
			shared.trueColor.mul( grPlate ),
			shared.accentColor.mul( 0.65 ),
			max( grWrinkleM.mul( 0.55 ), grWrinkleF.mul( 0.5 ) )
		).mul( max( grEdgeM, grEdgeF.mul( 0.7 ) ).mul( 0.55 ).oneMinus() );

		const opaqueBase = glassBase.mul( isGlass )
			.add( hematiteBase.mul( isHematite ) )
			.add( ironBase.mul( isIron ) )
			.add( graphiteBase.mul( isGraphite ) );
		const opaqueEdge = gEdge.mul( isGlass )
			.add( hemCrack.mul( isHematite ) )
			.add( feBound.max( feInc ).mul( isIron ) )
			.add( grEdge.mul( isGraphite ) ).clamp( 0, 1 );

		// 12. Leaf: preserved brick-staggered plant cells; wall & Becke edges blur softly near the light limit.
		const pCell = fp.add( vec2( 0.8, 0.7 ) );
		const row = floor( pCell.y );
		const brickShift = fract( row.mul( 0.5 ) ).mul( 1.6 );
		const qx = pCell.x.add( brickShift );
		const col = floor( qx.div( 1.6 ) );
		const centerX = col.add( 0.5 ).mul( 1.6 ).sub( brickShift );
		const centerZ = row.add( 0.5 );

		const waveX = sin( pCell.y.mul( 3.2 ) ).mul( 0.016 );
		const waveZ = cos( pCell.x.mul( 2.6 ) ).mul( 0.012 );
		const dx = pCell.x.sub( centerX ).add( waveX );
		const dz = pCell.y.sub( centerZ ).add( waveZ );
		const rq = vec2( abs( dx ), abs( dz ) ).sub( vec2( 0.58, 0.28 ) );
		const wallSdf = max( rq, vec2( 0, 0 ) ).length().add( min( max( rq.x, rq.y ), 0.0 ) ).sub( 0.14 );

		const wallSoft = limit.mul( 0.09 );
		const cellWall = smoothstep( float( - 0.022 ).sub( wallSoft ), float( 0.018 ).add( wallSoft ), wallSdf );
		const innerBecke = smoothstep( 0.0, float( 0.022 ).add( wallSoft ), abs( wallSdf.add( 0.008 ) ) ).oneMinus().mul( edgeSoft );
		const lamella = smoothstep( float( 0.045 ).sub( wallSoft.mul( 0.5 ) ), float( 0.08 ).add( wallSoft ), wallSdf );
		const vacuole = smoothstep( float( - 0.2 ).sub( wallSoft ), float( - 0.11 ).add( wallSoft ), wallSdf ).oneMinus();
		const tonoplast = smoothstep( 0.0, float( 0.02 ).add( wallSoft ), abs( wallSdf.add( 0.155 ) ) ).oneMinus().mul( edgeSoft );
		const cytoStream = fbm2( fp.mul( 14.0 ).add( vec2( shared.time.mul( 0.24 ), 0 ) ), seedZ ).mul( 0.5 ).add( 0.5 );
		const wallFibril = sin( fp.x.mul( 48.0 ).add( warpFine.mul( 3.0 ) ) ).mul( 0.08 ).mul( cellWall ).mul( limit.oneMinus() ).add( 1.0 );

		const greenWallBase = mix( shared.trueColor.mul( 1.25 ), shared.accentColor.mul( 0.44 ), 0.32 );
		const foliageBright = shared.accentColor.mul( 0.65 ).add( shared.trueColor.mul( 1.2 ) );
		const wallCol = mix( greenWallBase, shared.accentColor.mul( 0.92 ).add( vec3( 0.14 ) ), lamella ).mul( wallFibril );
		const cytoCol = mix(
			foliageBright.mul( 0.85 ).add( vec3( 0.12 ) ),
			foliageBright.mul( 0.9 ).add( vec3( 0.24 ) ),
			cytoStream.mul( 0.55 ).add( 0.25 )
		);
		const vacCol = mix( vec3( 0.72, 0.78, 0.72 ), foliageBright.add( vec3( 0.35 ) ), 0.55 );

		let leafSlide = mix( cytoCol, vacCol, vacuole );
		leafSlide = mix( leafSlide, greenWallBase.mul( 0.72 ), tonoplast.mul( 0.26 ) );
		leafSlide = mix( leafSlide, wallCol, cellWall );
		leafSlide = mix( leafSlide, greenWallBase.mul( 0.36 ), innerBecke.mul( 0.68 ) );

		// 13. Seawater: calibrated luminous aqua brightfield slide matching grain's brightness
		// with soft multi-scale out-of-focus plankton diffraction halos and organic water depth.
		const bokehM = cellLocal( fp.mul( 1.8 ).add( vec2( shared.time.mul( 0.04 ), shared.time.mul( - 0.03 ) ) ) );
		const bokehF = cellLocal( fp.mul( 12.0 ).sub( vec2( shared.time.mul( 0.06 ), shared.time.mul( 0.04 ) ) ) );
		const ringM = smoothstep( 0.22, 0.14, bokehM.delta.length() ).mul( smoothstep( 0.06, 0.15, bokehM.delta.length() ) ).mul( smoothstep( 0.45, 0.55, bokehM.id ) ).mul( edgeSoft );
		const ringF = smoothstep( 0.20, 0.11, bokehF.delta.length() ).mul( smoothstep( 0.04, 0.12, bokehF.delta.length() ) ).mul( smoothstep( 0.42, 0.52, bokehF.id ) ).mul( fineVis );
		const waterDepthShade = warpMed.mul( 0.08 ).add( warpFine.mul( 0.04 ).mul( limit.oneMinus() ) ).add( 0.96 );
		const waterSlide = mix( vec3( 0.15, 0.30, 0.36 ), vec3( 0.22, 0.38, 0.44 ), waterDepthShade )
			.sub( vec3( 0.05, 0.07, 0.07 ).mul( max( ringM, ringF.mul( 0.8 ) ) ) );

		// Analytic surface normal for Becke relief, incident specular & SEM edge clarity.
		const activeEdge = mix( transEdge, opaqueEdge, isOpaque );
		const gradX = fbm2( fp.add( vec2( 0.02, 0 ) ).mul( 9.0 ), seedZ ).sub( fbm2( fp.sub( vec2( 0.02, 0 ) ).mul( 9.0 ), seedZ ) );
		const gradZ = fbm2( fp.add( vec2( 0, 0.02 ) ).mul( 9.0 ), seedZ ).sub( fbm2( fp.sub( vec2( 0, 0.02 ) ).mul( 9.0 ), seedZ ) );
		const slopeGain = activeEdge.mul( 2.4 ).add( 0.32 ).mul( limit.mul( 0.82 ).oneMinus() );
		const nMineral = safeNorm( vec3( gradX.negate().mul( slopeGain ), float( 1.0 ), gradZ.negate().mul( slopeGain ) ) );
		const nLeaf = safeNorm( vec3( sign( dx ).mul( cellWall ).mul( 0.55 ).mul( edgeSoft ), float( 1.0 ), sign( dz ).mul( cellWall ).mul( 0.55 ).mul( edgeSoft ) ) );
		const nLocal = mix( mix( nMineral, nLeaf, isLeaf ), vec3( 0, 1, 0 ), isWater );
		const nWorld = safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );

		const mineralTransLit = transmittedShade( transTint, transDepth, nWorld, viewDir, float( 0.85 ).mul( edgeSoft ), transGain )
			.mul( transEdge.mul( 0.38 ).oneMinus() )
			.add( shared.accentColor.mul( transEdge ).mul( 0.06 ) );
		const mineralReflLit = reflectedMicroShade( opaqueBase, shared.accentColor, nWorld, viewDir, shared.habit.z.mul( limit.mul( 0.72 ).oneMinus() ), shared.extras.x )
			.add( glassHot );
		const mineralLit = mix( mineralTransLit, mineralReflLit, isOpaque );

		const fieldVig = smoothstep( 0.28, 0.84, screenUV.sub( 0.5 ).length() ).mul( 0.14 ).oneMinus();
		const lit = mix( mix( mineralLit, leafSlide, isLeaf ), waterSlide, isWater ).mul( fieldVig );
		const semDetail = mix(
			mix( activeEdge.mul( 0.85 ).add( warpFine.abs().mul( 0.2 ).mul( limit.oneMinus() ) ), cellWall.mul( 0.85 ).add( tonoplast.mul( 0.3 ) ), isLeaf ),
			max( ringM, ringF ).mul( 0.8 ),
			isWater
		).clamp( 0, 1 );

		slideMat.colorNode = applyRegime( lit, lit, nWorld, viewDir, semDetail, shared.trueColor, shared, true );
		slideMat.opacityNode = shared.weight;

	}

	const slideMesh = new THREE.Mesh( slideGeo, slideMat );
	slideMesh.name = 'Microscope slide';
	slideMesh.renderOrder = - 20;
	slideMesh.frustumCulled = false;
	slideMesh.raycast = () => {};
	group.add( slideMesh );

	// --- 3B. Chloroplasts & nuclei (leaf), multi-tier diatoms & plankton (seawater), inclusions/vesicles/platelets ---
	// depthWrite false + FrontSide lets diffraction-feathered outlines blend cleanly near s = -5.9 without hard depth cuts.
	const BODY_COUNT = 1024;
	const bodyBuf = instancedFrom( new THREE.IcosahedronGeometry( 1, 2 ), BODY_COUNT );
	const bodyMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: true, depthWrite: false, side: THREE.FrontSide } );
	{

		const iPos = attribute( 'iPos', 'vec4' ); // cx, y, cz, scale
		const iShape = attribute( 'iShape', 'vec4' ); // yaw, aspectY, phase, tile
		const iCol = attribute( 'iCol', 'vec4' ); // r, g, b, subtype

		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const isIce = shared.mode.z;
		const isGlass = shared.mode.w;
		const isCalcite = shared.kindA.y;
		const isHalite = shared.kindB.x;
		const isFeldspar = shared.kindA.z;
		const isOpaque = shared.kindC.y;
		const transGain = shared.kindC.z;
		const tile = iShape.w.max( 0.4 );

		const isNucleus = smoothstep( 0.5, 0.8, iCol.w );
		const streamAngle = iShape.z.mul( TAU ).add( shared.time.mul( 0.22 ) );
		const cA = cos( streamAngle ), sA = sin( streamAngle );
		const orbX = sign( cA ).mul( safePow( abs( cA ), 0.56 ) ).mul( 0.54 );
		const orbZ = sign( sA ).mul( safePow( abs( sA ), 0.56 ) ).mul( 0.28 );
		const nucWobble = vec2(
			sin( shared.time.mul( 0.32 ).add( iShape.z.mul( TAU ) ) ).mul( 0.01 ),
			cos( shared.time.mul( 0.27 ).add( iShape.z.mul( TAU ) ) ).mul( 0.008 )
		);
		const leafOff = mix( vec2( orbX, orbZ ), nucWobble, isNucleus );

		// Scale water drift with tile size so fine-tier nano-diatoms stay calmly framed at s = -5.
		const waterDrift = vec2(
			sin( shared.time.mul( 0.24 ).add( iShape.z.mul( 6.28 ) ) ).mul( tile.mul( 0.025 ) ),
			cos( shared.time.mul( 0.19 ).add( iShape.z.mul( 9.42 ) ) ).mul( tile.mul( 0.025 ) )
		);

		const worldXZ = iPos.xz.add( leafOff.mul( isLeaf ) ).add( waterDrift.mul( isWater ) );
		const relXZ = wrapCentered( worldXZ.sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.84, 0.99, edgeR ).oneMinus();

		const p0 = positionGeometry;
		const ang = p0.z.atan( p0.x.add( 0.000001 ) );
		const r2 = safeSqrt( p0.x.mul( p0.x ).add( p0.z.mul( p0.z ) ) );

		// Leaf organelles: plump lenticular chloroplast discs and rounder translucent nuclei.
		const chloroPos = vec3( p0.x.mul( 1.26 ), p0.y.mul( 0.24 ), p0.z.mul( 0.82 ) );
		const nucleusPos = vec3( p0.x.mul( 1.08 ), p0.y.mul( 0.22 ), p0.z.mul( 0.94 ) );
		const leafBodyPos = mix( chloroPos, nucleusPos, isNucleus );

		// Seawater: centric wheel diatoms (0) and pointed boat-shaped pennate diatoms (1).
		const isPennate = smoothstep( 0.4, 0.6, iCol.w );
		const centricPos = vec3( p0.x, p0.y.mul( 0.2 ), p0.z );
		const pinch = float( 1.0 ).sub( p0.x.mul( p0.x ).mul( 0.78 ) ).max( 0.08 );
		const pennatePos = vec3( p0.x.mul( 2.15 ), p0.y.mul( 0.18 ), p0.z.mul( 0.56 ).mul( pinch ) );
		const diatomPos = mix( centricPos, pennatePos, isPennate );

		// Material-specific mineral body shapes:
		// - basalt-glass & ice: spherical gas vesicles / air micro-bubbles (never hexagonal plates!)
		// - calcite: sheared 75/105 degree rhombic cleavage platelets
		// - halite & feldspar: crisp rectangular/square blocks
		// - quartz/hematite/graphite: hexagonal platelets & rounded fluid inclusions
		const hexShape = float( 0.866 ).div( cos( abs( fract( ang.div( TAU / 6.0 ).add( 0.5 ) ).sub( 0.5 ) ).mul( TAU / 6.0 ) ).max( 0.45 ) ).clamp( 0.78, 1.12 );
		const boxShape = vec3( sign( p0.x ).mul( safePow( abs( p0.x ), 0.36 ) ), p0.y.mul( 0.18 ), sign( p0.z ).mul( safePow( abs( p0.z ), 0.36 ) ) );
		const rhombShape = vec3( boxShape.x.add( boxShape.z.mul( 0.26 ) ), boxShape.y, boxShape.z.mul( 0.96 ) );
		const hexPos = vec3( p0.x.mul( hexShape ), p0.y.mul( 0.16 ), p0.z.mul( hexShape ) );
		const roundPos = vec3( p0.x, p0.y.mul( 0.42 ), p0.z );
		const isHex = smoothstep( 4.5, 5.5, shared.habit.x ).mul( isIce.oneMinus() );
		let mineralPos = mix( roundPos, hexPos, isHex );
		mineralPos = mix( mineralPos, boxShape, max( isHalite, isFeldspar ) );
		mineralPos = mix( mineralPos, rhombShape, isCalcite );
		mineralPos = mix( mineralPos, roundPos, max( isGlass, isIce ) );

		let shaped = mix( mineralPos, leafBodyPos, isLeaf );
		shaped = mix( shaped, diatomPos, isWater );
		shaped = vec3( shaped.x, shaped.y.mul( iShape.y ), shaped.z );

		const chloroYaw = mix( cA.negate().mul( 0.28 ).atan( sA.negate().mul( 0.54 ).add( 0.000001 ) ), iShape.x, isNucleus );
		const yaw = mix( iShape.x.add( shared.time.mul( 0.14 ).mul( isWater ) ), chloroYaw, isLeaf );
		const tilt = mix( float( 0.05 ), float( 0.16 ), isWater ).mul( sin( iShape.z.mul( 19.0 ) ) );

		const rotated = rotateYXZ( shaped, yaw, tilt, float( 0 ) );
		const sc = iPos.w.mul( tileFade );
		// Near the light limit, optical diffraction spreads each object's outline outward into a soft PSF skirt.
		const optBlurV = smoothstep( 0.04, 0.20, shared.view.y.div( shared.view.x.max( 0.001 ) ) );
		const limitV = max( optBlurV, smoothstep( 0.62, 0.86, shared.reveal ) );
		const psfExpand = float( 1.0 ).add( limitV.mul( shared.view.y.div( sc.max( 0.008 ) ).clamp( 0.08, 0.34 ) ) );
		const scDraw = sc.mul( psfExpand );
		const sink = shared.flatten.mul( 0.002 );
		const yOut = rotated.y.mul( sc ).add( iPos.y ).mul( shared.flatten.oneMinus() ).sub( sink );
		bodyMat.positionNode = vec3( relXZ.x.add( rotated.x.mul( scDraw ) ), yOut, relXZ.y.add( rotated.z.mul( scDraw ) ) );

		const nLocal = safeNorm( rotateYXZ( normalGeometry.div( vec3( 1, iShape.y.max( 0.18 ), 1 ) ), yaw, tilt, float( 0 ) ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz ) );
		const vSurf = varying( p0 );
		const vCol = varying( iCol.rgb );
		const vMeta = varying( vec4( iCol.w, iShape.z, r2, ang ) );
		const vScale = varying( sc );

		const optBlur = smoothstep( 0.04, 0.20, shared.view.y.div( shared.view.x.max( 0.001 ) ) );
		const limit = max( optBlur, smoothstep( 0.62, 0.86, shared.reveal ) );
		const detailKeep = limit.mul( 0.86 ).oneMinus();
		const edgeKeep = limit.mul( 0.84 ).oneMinus();

		const nSharp = safeNorm( vNorm );
		const nWorld = safeNorm( mix( nSharp, vec3( 0, 1, 0 ), limit.mul( 0.68 ) ) );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );
		const sp = vSurf;

		// Leaf: chloroplasts with grana dots + translucent nuclei with nucleolus (blurring out near s = -5.9).
		const isNucFrag = smoothstep( 0.5, 0.8, vMeta.x );
		const granaDots = smoothstep( 0.06, 0.28, voronoi2( sp.xz.mul( 4.4 ).add( vec2( vMeta.y.mul( 7.0 ), 0 ) ), float( 0.72 ) ).x ).oneMinus().mul( detailKeep );
		const chloroDepth = float( 0.76 ).add( granaDots.mul( 0.62 ) ).add( vMeta.z.mul( 0.18 ).mul( detailKeep ) );
		const chloroLit = transmittedShade( vCol, chloroDepth, nWorld, viewDir, float( 0.92 ).mul( edgeKeep ), float( 0.94 ) );

		const nucleolusDist = sp.xz.sub( vec2( 0.22, - 0.14 ) ).length();
		const nucleolus = smoothstep( 0.22, 0.34, nucleolusDist ).oneMinus().mul( detailKeep );
		const chromatin = fbm2( sp.xz.mul( 5.5 ).add( vec2( vMeta.y.mul( 11.0 ), 0 ) ), shared.extras.w ).mul( 0.5 ).add( 0.5 );
		const nucEnvelope = smoothstep( 0.76, 0.94, vMeta.z ).mul( edgeKeep );
		const nucDepth = float( 0.52 ).add( chromatin.mul( 0.28 ).mul( detailKeep ) ).add( nucleolus.mul( 0.85 ) ).add( nucEnvelope.mul( 0.45 ) );
		const nucTint = mix( vCol, shared.trueColor.mul( 0.82 ), nucleolus.mul( 0.65 ) );
		const nucleusLit = transmittedShade( nucTint, nucDepth, nWorld, viewDir, float( 0.9 ).mul( edgeKeep ), float( 0.94 ) );
		const leafBodyLit = mix( chloroLit, nucleusLit, isNucFrag );

		// Seawater: ornate glassy silica diatom frustules; fine striae and pores blur away near the light limit.
		const isPen = smoothstep( 0.4, 0.6, vMeta.x );
		const radRibs = abs( sin( vMeta.w.mul( 12.0 ) ) );
		const pores = sin( vMeta.z.mul( 28.0 ) ).mul( 0.5 ).add( 0.5 ).mul( radRibs );
		const centricRim = smoothstep( 0.72, 0.94, vMeta.z );
		const centricShell = max( centricRim, pores.mul( 0.78 ) );

		const raphe = smoothstep( 0.0, 0.09, abs( sp.z ) ).oneMinus();
		const striae = sin( sp.x.mul( 44.0 ) ).mul( 0.5 ).add( 0.5 ).mul( smoothstep( 0.06, 0.22, abs( sp.z ) ) );
		const pennateRim = smoothstep( 0.65, 0.92, abs( sp.z ).add( abs( sp.x ).mul( 0.35 ) ) );
		const pennateShell = max( raphe, max( pennateRim, striae.mul( 0.75 ) ) );

		const silicaPattern = mix( centricShell, pennateShell, isPen ).mul( detailKeep );
		const plastidCore = smoothstep( 0.22, 0.72, vMeta.z ).oneMinus().mul( 0.84 );
		const frustuleBulk = mix( vec3( 0.62, 0.84, 0.88 ), vec3( 0.22, 0.38, 0.52 ), limit.mul( 0.85 ) );
		const diatomTint = mix( frustuleBulk, vCol, plastidCore );
		const diatomLit = transmittedShade( diatomTint, float( 0.92 ).add( silicaPattern.mul( 0.62 ) ).add( limit.mul( 0.28 ) ), nWorld, viewDir, float( 1.0 ).mul( edgeKeep ), float( 0.62 ) )
			.mul( silicaPattern.mul( 0.48 ).oneMinus() );

		// Mineral inclusions, vesicles & platelets: rims soften near s = -5.9 while larger bodies keep soft-focus contrast.
		const rimRing = smoothstep( 0.72, 0.95, vMeta.z ).mul( edgeKeep );
		const innerBub = smoothstep( 0.36, 0.14, sp.xz.sub( vec2( 0.18, - 0.12 ) ).length() ).mul( smoothstep( 0.4, 0.6, vMeta.x ) ).mul( detailKeep );
		const bodyContrast = float( 1.12 ).add( limit.mul( 0.48 ) );
		const minTransLit = transmittedShade( vCol, bodyContrast.add( rimRing.mul( 0.55 ) ).sub( innerBub.mul( 0.45 ) ), nWorld, viewDir, float( 0.92 ).mul( edgeKeep ), transGain )
			.mul( rimRing.mul( 0.32 ).oneMinus() )
			.mul( mix( float( 1.0 ), float( 0.72 ), limit ) );
		const glassCoreMix = isGlass.mul( smoothstep( 0.7, 0.2, vMeta.z ) ).mul( limit.mul( 0.45 ).oneMinus() );
		const minReflLit = reflectedMicroShade( vCol.mul( mix( float( 1.0 ), float( 0.42 ), glassCoreMix ) ), shared.accentColor, nWorld, viewDir, shared.habit.z.mul( limit.mul( 0.72 ).oneMinus() ), shared.extras.x );
		const mineralLit = mix( minTransLit, minReflLit, isOpaque );

		const lit = mix( mix( mineralLit, leafBodyLit, isLeaf ), diatomLit, isWater );
		const semDetail = mix(
			mix( rimRing.mul( 0.85 ).add( 0.22 ), mix( granaDots.mul( 0.7 ).add( 0.3 ), nucEnvelope.max( nucleolus ).mul( 0.8 ), isNucFrag ), isLeaf ),
			silicaPattern.mul( 0.95 ).add( 0.2 ),
			isWater
		).clamp( 0, 1 );

		// Physical diffraction outline blur: feather opacity smoothly across the radial silhouette
		// proportional to (half-wavelength / object radius). Objects > lambda/2 remain clearly legible
		// as soft-focus shapes; objects finer than ~lambda/2 blur away into faint smudges.
		const resU = shared.view.y.max( 0.001 );
		const relBlur = resU.div( vScale.max( 0.004 ) ).clamp( 0.18, 1.40 );
		const feather = relBlur.mul( 0.55 ).clamp( 0.20, 0.92 );
		const radSoft = smoothstep( float( 1.0 ), float( 1.0 ).sub( feather ), vMeta.z );
		const ndvRaw = abs( nSharp.dot( viewDir ) ).clamp( 0, 1 );
		const ndvSoft = smoothstep( float( 0.0 ), float( 0.12 ), ndvRaw );
		const sizeResolve = smoothstep( resU.mul( 0.35 ), resU.mul( 1.10 ), vScale.mul( 2.0 ) );
		const diffSilhouette = mix( float( 1.0 ), radSoft.mul( ndvSoft ).mul( sizeResolve.mul( 0.80 ).add( 0.16 ) ), limit );

		bodyMat.colorNode = applyRegime( lit, lit, nWorld, viewDir, semDetail, shared.trueColor, shared );
		bodyMat.opacityNode = shared.weight.mul( mix( mix( float( 0.88 ), float( 0.9 ), isNucFrag.mul( isLeaf ) ), float( 0.9 ), isWater ) ).mul( diffSilhouette );

	}

	const bodyMesh = new THREE.Mesh( bodyBuf.geometry, bodyMat );
	bodyMesh.name = 'Microscope cells and diatoms';
	bodyMesh.renderOrder = - 19;
	bodyMesh.frustumCulled = false;
	bodyMesh.raycast = () => {};
	group.add( bodyMesh );

	// --- 3C. Bacteria rods & cocci (seawater at s = -4, -5 and -5.9), vesicles (leaf), sub-micron inclusions ---
	const SMALL_COUNT = 440;
	const smallBuf = instancedFrom( new THREE.IcosahedronGeometry( 1, 1 ), SMALL_COUNT );
	const smallMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: true, depthWrite: false } );
	{

		const iPos = attribute( 'iPos', 'vec4' ); // x, y, z, scale
		const iShape = attribute( 'iShape', 'vec4' ); // yaw, lengthRatio, phase, tile
		const iCol = attribute( 'iCol', 'vec4' ); // r, g, b, isRod

		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const isOpaque = shared.kindC.y;
		const transGain = shared.kindC.z;
		const tile = iShape.w.max( 0.2 );

		const t = shared.time;
		const ph = iShape.z.mul( TAU );
		const jitterAmp = tile.mul( 0.012 ).min( 0.035 );
		const jitter = vec2(
			sin( t.mul( 2.9 ).add( ph ) ).mul( jitterAmp ).add( cos( t.mul( 5.3 ).add( ph.mul( 2.1 ) ) ).mul( jitterAmp.mul( 0.4 ) ) ),
			cos( t.mul( 2.4 ).add( ph.mul( 1.7 ) ) ).mul( jitterAmp ).add( sin( t.mul( 4.7 ).add( ph ) ).mul( jitterAmp.mul( 0.4 ) ) )
		).mul( isWater.add( isLeaf.mul( 0.45 ) ) );

		const relXZ = wrapCentered( iPos.xz.add( jitter ).sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.8, 0.98, edgeR ).oneMinus();

		const p0 = positionGeometry;
		const r2Small = safeSqrt( p0.x.mul( p0.x ).add( p0.z.mul( p0.z ) ) );
		const shaped = vec3( p0.x.mul( iShape.y ), p0.y.mul( 0.72 ), p0.z.mul( 0.72 ) );
		const wiggle = sin( t.mul( 4.2 ).add( ph ) ).mul( 0.35 ).mul( isWater ).mul( iCol.w );
		const yaw = iShape.x.add( wiggle );
		const rotated = rotateYXZ( shaped, yaw, sin( ph ).mul( 0.22 ), float( 0 ) );
		const sc = iPos.w.mul( tileFade );
		const optBlurV = smoothstep( 0.04, 0.20, shared.view.y.div( shared.view.x.max( 0.001 ) ) );
		const limitV = max( optBlurV, smoothstep( 0.62, 0.86, shared.reveal ) );
		const scDraw = sc.mul( float( 1.0 ).add( limitV.mul( 0.52 ) ) );
		const sink = shared.flatten.mul( 0.002 );
		const yOut = rotated.y.mul( sc ).add( iPos.y ).mul( shared.flatten.oneMinus() ).sub( sink );
		smallMat.positionNode = vec3( relXZ.x.add( rotated.x.mul( scDraw ) ), yOut, relXZ.y.add( rotated.z.mul( scDraw ) ) );

		const nLocal = safeNorm( rotateYXZ( normalGeometry, yaw, sin( ph ).mul( 0.22 ), float( 0 ) ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz ) );
		const vCol = varying( iCol.rgb );
		const vSmallMeta = varying( vec2( sc, r2Small ) );

		const optBlur = smoothstep( 0.04, 0.20, shared.view.y.div( shared.view.x.max( 0.001 ) ) );
		const limit = max( optBlur, smoothstep( 0.62, 0.86, shared.reveal ) );
		const edgeKeep = limit.mul( 0.94 ).oneMinus();
		const nSharp = safeNorm( vNorm );
		const nWorld = safeNorm( mix( nSharp, vec3( 0, 1, 0 ), limit.mul( 0.85 ) ) );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );
		const transLit = transmittedShade( vCol, mix( float( 1.05 ), float( 1.45 ), isWater ), nWorld, viewDir, float( 1.0 ).mul( edgeKeep ), mix( transGain, float( 0.58 ), isWater ) );
		const reflLit = reflectedMicroShade( vCol, shared.accentColor, nWorld, viewDir, shared.habit.z.mul( limit.mul( 0.82 ).oneMinus() ), shared.extras.x );
		const lit = mix( transLit, reflLit, isOpaque );

		// Sub-wavelength specks (< half a wavelength of light) blur away into faint soft smudges at s = -5.9.
		const resU = shared.view.y.max( 0.001 );
		const ndvRaw = abs( nSharp.dot( viewDir ) ).clamp( 0, 1 );
		const softEdge = smoothstep( float( 1.0 ), float( 0.15 ), vSmallMeta.y ).mul( smoothstep( float( 0.0 ), float( 0.58 ), ndvRaw ) );
		const subWaveFade = smoothstep( resU.mul( 0.45 ), resU.mul( 1.9 ), vSmallMeta.x.mul( 2.0 ) ).mul( 0.68 ).add( 0.06 );
		const diffAlpha = mix( float( 1.0 ), softEdge.mul( subWaveFade ), limit );

		smallMat.colorNode = applyRegime( lit, lit, nWorld, viewDir, float( 0.82 ).mul( edgeKeep ), shared.trueColor, shared );
		smallMat.opacityNode = shared.weight.mul( mix( float( 0.92 ), float( 0.74 ), isLeaf ) ).mul( diffAlpha );

	}

	const smallMesh = new THREE.Mesh( smallBuf.geometry, smallMat );
	smallMesh.name = 'Microscope bacteria and micro-inclusions';
	smallMesh.renderOrder = - 18;
	smallMesh.frustumCulled = false;
	smallMesh.raycast = () => {};
	group.add( smallMesh );

	const cTmp = new THREE.Color();

	function setSite( site, plan ) {

		const b = stepBounds( plan, 'microscope' );
		bounds.top = b.top;
		bounds.bottom = b.bottom;
		const profile = materialProfile( site, plan );
		applySiteUniforms( shared, profile );

		const rand = seeded( profile.seed ^ 0x9e3779b9 );
		const bPos = bodyBuf.pos, bShape = bodyBuf.shape, bCol = bodyBuf.col;

		if ( profile.isLeaf ) {

			let idx = 0;
			for ( let row = - 8; row < 8 && idx < BODY_COUNT; row ++ ) {

				const shift = ( row & 1 ) ? 0.8 : 0.0;
				const cz = ( row + 0.5 ) * 1.0 - 0.7;
				for ( let col = - 5; col < 5 && idx < BODY_COUNT; col ++ ) {

					const cx = ( col + 0.5 ) * 1.6 - shift - 0.8;
					const isHeroCell = row === 0 && col === 0;
					const isNear = Math.abs( row ) <= 1 && Math.abs( col ) <= 1;

					if ( idx < BODY_COUNT ) {

						const side = isHeroCell ? - 1 : ( rand() < 0.5 ? - 1 : 1 );
						bPos[ idx * 4 ] = cx + side * 0.25;
						bPos[ idx * 4 + 1 ] = 0.012;
						bPos[ idx * 4 + 2 ] = cz + ( isHeroCell ? - 0.03 : ( rand() - 0.5 ) * 0.1 );
						bPos[ idx * 4 + 3 ] = isHeroCell ? 0.145 : 0.125 + rand() * 0.03;

						bShape[ idx * 4 ] = isHeroCell ? 0.22 : rand() * TAU;
						bShape[ idx * 4 + 1 ] = 0.85;
						bShape[ idx * 4 + 2 ] = rand();
						bShape[ idx * 4 + 3 ] = 16.0;

						cTmp.copy( profile.accentColor ).lerp( scratchA.setRGB( 0.66, 0.78, 0.4 ), 0.42 );
						bCol[ idx * 4 ] = cTmp.r;
						bCol[ idx * 4 + 1 ] = cTmp.g;
						bCol[ idx * 4 + 2 ] = cTmp.b;
						bCol[ idx * 4 + 3 ] = 1.0;
						idx ++;

					}

					const perCell = isHeroCell ? 8 : isNear ? 7 : 5;
					for ( let k = 0; k < perCell && idx < BODY_COUNT; k ++, idx ++ ) {

						bPos[ idx * 4 ] = cx;
						bPos[ idx * 4 + 1 ] = 0.015 + rand() * 0.012;
						bPos[ idx * 4 + 2 ] = cz;
						bPos[ idx * 4 + 3 ] = 0.082 + rand() * 0.034;

						bShape[ idx * 4 ] = rand() * TAU;
						bShape[ idx * 4 + 1 ] = 0.82 + rand() * 0.26;
						bShape[ idx * 4 + 2 ] = ( k + rand() * 0.35 ) / perCell;
						bShape[ idx * 4 + 3 ] = 16.0;

						cTmp.copy( profile.trueColor ).lerp( profile.accentColor, rand() * 0.18 );
						boostTransmittance( cTmp, 1.65, 0.46 + rand() * 0.14, 0.018 );
						bCol[ idx * 4 ] = cTmp.r;
						bCol[ idx * 4 + 1 ] = cTmp.g;
						bCol[ idx * 4 + 2 ] = cTmp.b;
						bCol[ idx * 4 + 3 ] = 0.0;

					}

				}

			}

			bodyBuf.geometry.instanceCount = idx;

		} else if ( profile.isWater ) {

			// Three tiers of centric & pennate diatoms + nano-plankton so s = -4, s = -5 AND s = -5.9
			// are all populated with vivid marine life, and coarse diatoms stay clear of the s = -5 centre.
			const heroMid = [
				{ x: - 0.24, z: - 0.15, s: 0.135, pen: 0, yaw: 0.4 },
				{ x: 0.25, z: - 0.08, s: 0.12, pen: 1, yaw: 0.62 },
				{ x: - 0.08, z: 0.19, s: 0.095, pen: 1, yaw: 2.35 },
				{ x: 0.14, z: - 0.24, s: 0.082, pen: 0, yaw: 1.5 },
				{ x: - 0.32, z: 0.16, s: 0.105, pen: 0, yaw: 4.1 }
			];
			const tiers = [
				{ count: 140, tile: 14.0, minS: 0.26, maxS: 0.62, clearR: 1.15, yBase: 0.014, heroes: null },
				{ count: 140, tile: 3.2, minS: 0.055, maxS: 0.135, clearR: 0.0, yBase: 0.022, heroes: heroMid },
				{ count: 140, tile: 0.95, minS: 0.016, maxS: 0.036, clearR: 0.0, yBase: 0.018, heroes: null }
			];

			let idx = 0;
			for ( const tier of tiers ) {

				for ( let k = 0; k < tier.count && idx < BODY_COUNT; k ++, idx ++ ) {

					const h = tier.heroes && k < tier.heroes.length ? tier.heroes[ k ] : null;
					let x = h ? h.x : ( rand() - 0.5 ) * tier.tile;
					let z = h ? h.z : ( rand() - 0.5 ) * tier.tile;
					if ( ! h && tier.clearR > 0 && Math.hypot( x, z ) < tier.clearR ) {

						const a = rand() * TAU;
						const r = tier.clearR + rand() * ( tier.tile * 0.44 - tier.clearR );
						x = Math.cos( a ) * r;
						z = Math.sin( a ) * r;

					}

					const scale = h ? h.s : tier.minS + rand() * ( tier.maxS - tier.minS );
					const pennate = h ? h.pen : ( rand() < 0.54 ? 1 : 0 );

					bPos[ idx * 4 ] = x;
					bPos[ idx * 4 + 1 ] = tier.yBase + rand() * 0.024;
					bPos[ idx * 4 + 2 ] = z;
					bPos[ idx * 4 + 3 ] = scale;

					bShape[ idx * 4 ] = h ? h.yaw : rand() * TAU;
					bShape[ idx * 4 + 1 ] = 0.78 + rand() * 0.28;
					bShape[ idx * 4 + 2 ] = rand();
					bShape[ idx * 4 + 3 ] = tier.tile;

					// Vivid golden-amber, emerald-teal and warm diatom plastids.
					const palette = rand();
					if ( palette < 0.55 ) cTmp.setRGB( 0.56 + rand() * 0.22, 0.42 + rand() * 0.20, 0.04 + rand() * 0.07 );
					else if ( palette < 0.85 ) cTmp.setRGB( 0.06 + rand() * 0.09, 0.54 + rand() * 0.22, 0.44 + rand() * 0.22 );
					else cTmp.setRGB( 0.34 + rand() * 0.16, 0.60 + rand() * 0.18, 0.14 + rand() * 0.12 );
					bCol[ idx * 4 ] = cTmp.r;
					bCol[ idx * 4 + 1 ] = cTmp.g;
					bCol[ idx * 4 + 2 ] = cTmp.b;
					bCol[ idx * 4 + 3 ] = pennate;

				}

			}

			bodyBuf.geometry.instanceCount = idx;

		} else {

			// Material-specific inclusions, vesicles, micro-bubbles & cleavage platelets across
			// three scale tiers with strict centre keep-out on the coarse tier so s = -5 is never blanked.
			const tiers = [
				{ count: 110, tile: 14.0, minS: 0.22, maxS: 0.52, clearR: 1.25 },
				{ count: 130, tile: 2.6, minS: 0.036, maxS: 0.095, clearR: 0.0 },
				{ count: 120, tile: 0.44, minS: 0.008, maxS: 0.022, clearR: 0.0 }
			];

			let idx = 0;
			for ( const tier of tiers ) {

				for ( let k = 0; k < tier.count && idx < BODY_COUNT; k ++, idx ++ ) {

					let x = ( rand() - 0.5 ) * tier.tile;
					let z = ( rand() - 0.5 ) * tier.tile;
					if ( tier.clearR > 0 && Math.hypot( x, z ) < tier.clearR ) {

						const a = rand() * TAU;
						const r = tier.clearR + rand() * ( tier.tile * 0.44 - tier.clearR );
						x = Math.cos( a ) * r;
						z = Math.sin( a ) * r;

					}

					const scale = tier.minS + rand() * ( tier.maxS - tier.minS );
					bPos[ idx * 4 ] = x;
					bPos[ idx * 4 + 1 ] = 0.008 + rand() * 0.016;
					bPos[ idx * 4 + 2 ] = z;
					bPos[ idx * 4 + 3 ] = scale;

					const orient = profile.spec.symmetry > 0 ? Math.floor( rand() * profile.spec.symmetry ) * ( TAU / profile.spec.symmetry ) : rand() * TAU;
					bShape[ idx * 4 ] = orient;
					bShape[ idx * 4 + 1 ] = profile.isGlass || profile.isIce ? 0.65 + rand() * 0.3 : 0.45 + rand() * 0.35;
					bShape[ idx * 4 + 2 ] = rand();
					bShape[ idx * 4 + 3 ] = tier.tile;

					if ( profile.isOpaque ) {

						// Keep true dark colours for opaque materials under reflected light.
						if ( profile.isHematite ) {

							if ( rand() < 0.72 ) cTmp.setRGB( 0.055 + rand() * 0.025, 0.052 + rand() * 0.022, 0.058 + rand() * 0.025 );
							else cTmp.copy( profile.trueColor ).multiplyScalar( 0.38 + rand() * 0.22 );

						} else if ( profile.isGlass ) {

							cTmp.copy( profile.trueColor ).multiplyScalar( 0.65 + rand() * 0.55 );

						} else {

							cTmp.copy( profile.trueColor ).lerp( profile.accentColor, rand() * 0.22 ).multiplyScalar( 0.78 + rand() * 0.42 );

						}

					} else {

						// Keep authentic thin-section tones (no over-bleaching to pastel white).
						cTmp.copy( profile.trueColor ).lerp( profile.accentColor, rand() * 0.24 );
						cTmp.multiplyScalar( 0.74 + rand() * 0.36 );

					}

					bCol[ idx * 4 ] = cTmp.r;
					bCol[ idx * 4 + 1 ] = cTmp.g;
					bCol[ idx * 4 + 2 ] = cTmp.b;
					// Flag fluid/air inclusions in quartz, halite and ice for bright inner vapour bubble.
					bCol[ idx * 4 + 3 ] = ( profile.isQuartz || profile.isHalite || profile.isIce ) && rand() < 0.65 ? 1.0 : 0.0;

				}

			}

			bodyBuf.geometry.instanceCount = idx;

		}

		bodyBuf.posAttr.needsUpdate = true;
		bodyBuf.shapeAttr.needsUpdate = true;
		bodyBuf.colAttr.needsUpdate = true;

		// Populate fine sub-10 um & sub-micron bodies across three nested tiers so s = -4, s = -5 AND
		// s = -5.9 all show abundant bacteria rods/cocci (seawater) or crisp micro-inclusions (minerals).
		const sPos = smallBuf.pos, sShape = smallBuf.shape, sCol = smallBuf.col;
		const heroBacteria = [
			{ x: - 0.036, z: - 0.018, s: 0.0068, rod: 1, len: 3.1, yaw: 0.42 },
			{ x: 0.032, z: - 0.022, s: 0.0062, rod: 1, len: 2.8, yaw: 2.15 },
			{ x: - 0.012, z: 0.024, s: 0.0056, rod: 0, len: 1.0, yaw: 0.9 },
			{ x: - 0.022, z: 0.021, s: 0.0054, rod: 0, len: 1.0, yaw: 1.3 },
			{ x: 0.028, z: 0.019, s: 0.0064, rod: 1, len: 3.4, yaw: 1.25 },
			{ x: - 0.044, z: 0.012, s: 0.0058, rod: 1, len: 2.6, yaw: 3.7 },
			{ x: 0.008, z: - 0.029, s: 0.0060, rod: 1, len: 2.9, yaw: 5.1 },
			{ x: 0.046, z: - 0.004, s: 0.0052, rod: 0, len: 1.0, yaw: 0.2 }
		];
		const smallTiers = profile.isLeaf
			? [
				{ count: 90, tile: 14.0, minS: 0.022, maxS: 0.038, heroes: null },
				{ count: 90, tile: 2.4, minS: 0.008, maxS: 0.016, heroes: null },
				{ count: 80, tile: 0.42, minS: 0.0025, maxS: 0.0055, heroes: null }
			]
			: profile.isWater
				? [
					{ count: 120, tile: 5.5, minS: 0.016, maxS: 0.032, heroes: null },
					{ count: 160, tile: 1.35, minS: 0.0085, maxS: 0.0175, heroes: null },
					{ count: 160, tile: 0.34, minS: 0.0038, maxS: 0.0078, heroes: heroBacteria }
				]
				: [
					{ count: 120, tile: 12.0, minS: 0.024, maxS: 0.048, heroes: null },
					{ count: 140, tile: 2.2, minS: 0.009, maxS: 0.018, heroes: null },
					{ count: 140, tile: 0.36, minS: 0.0032, maxS: 0.0072, heroes: null }
				];

		let sIdx = 0;
		for ( const tier of smallTiers ) {

			for ( let k = 0; k < tier.count && sIdx < SMALL_COUNT; k ++, sIdx ++ ) {

				const h = tier.heroes && k < tier.heroes.length ? tier.heroes[ k ] : null;
				const x = h ? h.x : ( rand() - 0.5 ) * tier.tile;
				const z = h ? h.z : ( rand() - 0.5 ) * tier.tile;
				const isRod = h ? h.rod : ( profile.isWater ? ( rand() < 0.62 ? 1 : 0 ) : ( rand() < 0.25 ? 1 : 0 ) );
				const scale = h ? h.s : tier.minS + rand() * ( tier.maxS - tier.minS );

				sPos[ sIdx * 4 ] = x;
				sPos[ sIdx * 4 + 1 ] = 0.012 + rand() * 0.018;
				sPos[ sIdx * 4 + 2 ] = z;
				sPos[ sIdx * 4 + 3 ] = scale;

				sShape[ sIdx * 4 ] = h ? h.yaw : rand() * TAU;
				sShape[ sIdx * 4 + 1 ] = h ? h.len : ( isRod ? 2.4 + rand() * 1.4 : 0.92 + rand() * 0.24 );
				sShape[ sIdx * 4 + 2 ] = rand();
				sShape[ sIdx * 4 + 3 ] = tier.tile;

				if ( profile.isWater ) {

					// Deep teal-indigo and olive-green marine bacteria rods and cocci with high optical
					// density so they keep crisp 2:1 contrast against the aqua slide even at s = -5.9.
					if ( rand() < 0.6 ) cTmp.setRGB( 0.04 + rand() * 0.08, 0.20 + rand() * 0.14, 0.24 + rand() * 0.16 );
					else cTmp.setRGB( 0.22 + rand() * 0.14, 0.30 + rand() * 0.14, 0.07 + rand() * 0.09 );

				} else if ( profile.isLeaf ) {

					cTmp.copy( profile.trueColor ).lerp( profile.accentColor, 0.28 + rand() * 0.35 );
					boostTransmittance( cTmp, 1.45, 0.56, 0.04 );

				} else if ( profile.isOpaque ) {

					cTmp.copy( profile.trueColor ).lerp( profile.accentColor, rand() * 0.25 ).multiplyScalar( 0.55 + rand() * 0.45 );

				} else {

					cTmp.copy( profile.trueColor ).multiplyScalar( 0.45 + rand() * 0.35 );

				}

				sCol[ sIdx * 4 ] = cTmp.r;
				sCol[ sIdx * 4 + 1 ] = cTmp.g;
				sCol[ sIdx * 4 + 2 ] = cTmp.b;
				sCol[ sIdx * 4 + 3 ] = isRod;

			}

		}

		smallBuf.posAttr.needsUpdate = true;
		smallBuf.shapeAttr.needsUpdate = true;
		smallBuf.colAttr.needsUpdate = true;
		smallBuf.geometry.instanceCount = sIdx;

	}

	return {
		id: 'microscope',
		get top() {

			return bounds.top;

		},
		get bottom() {

			return bounds.bottom;

		},
		unitLog: bounds.unitLog,
		group,
		setSite,
		update( frame ) {

			// Pass bounds.unitLog (-5.0) so shared.view carries exact view width and half-wavelength resolution.
			applyFrameUniforms( shared, frame, bounds.top, bounds.bottom, - 0.15, bounds.unitLog );

		},
		pick() {

			return null;

		},
		dispose() {

			group.removeFromParent();
			slideGeo.dispose();
			slideMat.dispose();
			bodyBuf.geometry.dispose();
			bodyMat.dispose();
			smallBuf.geometry.dispose();
			smallMat.dispose();

		}
	};

}

// =============================================================================
// Layer 4: nanoscale (500 nm -> 5 nm, unitLog = -7.3, 1 unit = 50 nm)
// Scanning electron microscope look: dark charcoal substrate, mid-grey matte
// faces, crisp bright secondary-electron edges — tailored per material with no
// generic circuit-board maze and no camera-clipping black voids.
// =============================================================================

function createNanoscaleLayer() {

	const group = new THREE.Group();
	group.name = 'Micro nanoscale';
	const shared = createSharedUniforms();
	const bounds = { ...DEFAULT_STEPS.nanoscale };

	// Calibrated linear-space SEM shading:
	// - Dark charcoal substrate for solid minerals (no empty black void at s = -7.5)
	//   and near-black stroma/fluid background for leaf and water.
	// - Mid-grey matte surfaces shaded by an oblique secondary-electron detector.
	// - Crisp bright rims where curved surfaces turn steeply away or on step edges.
	const semShade = ( nWorld, viewDir, edgeBoost, cavity, surfaceTex, tint, flatFloor = false, solidFloor = float( 0 ) ) => {

		const ndv = abs( nWorld.dot( viewDir ) ).clamp( 0, 1 );
		const rim = flatFloor ? float( 0.0 ) : safePow( ndv.oneMinus(), 3.2 );
		const detDir = safeNorm( vec3( - 0.58, 0.68, 0.44 ) );
		const detector = max( nWorld.dot( detDir ), 0.0 );

		const floorBase = mix( float( 0.006 ), float( 0.028 ), solidFloor );
		const val = flatFloor
			? floorBase
				.add( cavity.mul( mix( float( 0.095 ), float( 0.135 ), solidFloor ) ) )
				.add( detector.mul( 0.045 ).mul( solidFloor ) )
				.add( surfaceTex.mul( 0.024 ) )
				.add( edgeBoost.mul( 0.46 ) )
				.clamp( 0.005, 0.88 )
			: float( 0.018 )
				.add( detector.mul( 0.14 ).mul( cavity ) )
				.add( surfaceTex.mul( 0.028 ) )
				.add( rim.mul( 0.78 ) )
				.add( edgeBoost.mul( 0.24 ).mul( rim.mul( 0.72 ).add( 0.28 ) ) )
				.clamp( 0.006, 0.94 );
		const semMono = vec3( val );

		const drained = semMono.mul( mix( vec3( 1.0 ), tint.mul( 1.45 ).add( vec3( 0.2 ) ), 0.58 ) ).mul( shared.keep );
		const keepPeak = max( shared.keep.x, max( shared.keep.y, shared.keep.z ) );
		const monoMix = max( shared.grey, smoothstep( 0.0, 0.16, keepPeak ).oneMinus() );
		const afterGrey = mix( drained, semMono, monoMix );
		const labeled = mix( semMono, semMono.mul( tint ).mul( 1.6 ), 0.62 );
		return mix( afterGrey, labeled, shared.labels );

	};

	// Uniforms driving the nanoscale WGSL mineral surface dispatcher. setSite updates values only.
	const relief = {
		matId: uniform( 0 ),
		mean: uniform( new THREE.Color( 0.5, 0.5, 0.5 ) )
	};

	// --- 4A. Nanoscale substrate: bespoke WGSL SEM heightfield per material ---
	const nanoGeo = skirtPlaneGeometry( 96, 14, 170, 3.6 );
	const nanoMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: false, depthWrite: false } );
	{

		const p = positionGeometry.xz.add( shared.pan );
		const seedZ = shared.extras.w;
		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const isGlass = shared.mode.w;

		// Keep substrate strictly at y = 0 so large planet seed phases never push it above
		// the camera lens and expose a black backdrop void at s = -7.5.
		nanoMat.positionNode = positionGeometry;

		const vCoord = varying( p );
		const fp = vCoord;

		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );
		const viewWidth = shared.view.x;
		const resUnits = shared.view.y;
		const pixel = fwidth( fp.x ).add( fwidth( fp.y ) ).mul( 0.5 );

		// Evaluate only the active material's custom multi-scale heightfield inside WGSL.
		const surf = semMineralSurface( fp, viewDir, relief.matId, viewWidth, resUnits, pixel, seedZ );
		const seVal = surf.x;
		const lightShade = surf.y;
		const concave = surf.z;
		const semMono = vec3( seVal );

		// Still seen by light: the specimen's own colour, softly shaded, as the channels drain.
		const optical = relief.mean.mul( lightShade ).mul( shared.keep );
		const keepPeak = max( shared.keep.x, max( shared.keep.y, shared.keep.z ) );
		const monoMix = max( smoothstep( 0.7, 0.98, shared.grey ), smoothstep( 0.0, 0.16, keepPeak ).oneMinus() );
		const mineralLabeled = mix( semMono, semMono.mul( shared.trueColor ).mul( 1.6 ), 0.62 );
		const mineralCol = mix( mix( optical, semMono, monoMix ), mineralLabeled, shared.labels );

		// Sub-wavelength stroma ribbons (leaf) and thermal density ripples (water) resolve only
		// once electrons take over from visible light, keeping s = -5.9 softly diffraction-limited.
		const electronResolve = smoothstep( 0.48, 0.88, shared.grey.add( shared.labels ) );

		// 12. Leaf: preserved near-black stroma background bridged by mid-grey stroma lamellae ribbons.
		const lamWarpA = fbm2( fp.mul( 0.55 ), seedZ ).mul( 1.65 );
		const lamWaveA = sin( fp.x.mul( 1.25 ).add( fp.y.mul( 0.42 ) ).add( lamWarpA ) );
		const lamBodyA = smoothstep( 0.0, 0.26, abs( lamWaveA ) ).oneMinus();
		const lamRimA = smoothstep( 0.0, 0.048, abs( abs( lamWaveA ).sub( 0.24 ) ) ).oneMinus();

		const lamWarpB = fbm2( fp.mul( 2.8 ), seedZ.add( 6.1 ) ).mul( 1.4 );
		const lamWaveB = sin( fp.y.mul( 4.6 ).sub( fp.x.mul( 2.1 ) ).add( lamWarpB ) );
		const lamBodyB = smoothstep( 0.0, 0.22, abs( lamWaveB ) ).oneMinus();
		const lamRimB = smoothstep( 0.0, 0.042, abs( abs( lamWaveB ).sub( 0.2 ) ) ).oneMinus();

		const lamBody = max( lamBodyA.mul( 0.88 ), lamBodyB.mul( 0.62 ) ).mul( electronResolve );
		const leafEdge = max( lamRimA.mul( 0.92 ), lamRimB.mul( 0.72 ) ).mul( electronResolve );
		const stromaGrain = fbm2( fp.mul( 26.0 ), seedZ.add( 2.1 ) ).mul( 0.5 ).add( 0.5 ).mul( lamBody.mul( 0.75 ).add( 0.12 ) );

		// 13. Seawater: continuous thermal liquid density fluctuations (no rigid Voronoi foam net).
		const t = shared.time;
		const thermA = fbm2( fp.mul( 1.8 ).add( vec2( t.mul( 0.85 ), t.mul( - 0.62 ) ) ), seedZ.add( t.mul( 0.4 ) ) );
		const thermB = fbm2( fp.mul( 5.4 ).sub( vec2( t.mul( 0.72 ), t.mul( 0.94 ) ) ), seedZ.add( 3.3 ).sub( t.mul( 0.35 ) ) );
		const fluidWave = sin( fp.x.mul( 4.2 ).add( thermA.mul( 3.6 ) ) ).mul( cos( fp.y.mul( 3.8 ).sub( thermB.mul( 3.2 ) ) ) );
		const waterEdge = smoothstep( 0.58, 0.92, abs( fluidWave ) ).mul( 0.24 ).mul( electronResolve );
		const waterBody = mix( float( 0.32 ), thermA.mul( 0.35 ).add( thermB.mul( 0.25 ) ).add( 0.42 ).clamp( 0.08, 0.65 ), electronResolve );

		const nLeaf = safeNorm( vec3( leafEdge.mul( 0.9 ), float( 1.0 ), lamBody.mul( 0.35 ) ) );
		const nWater = safeNorm( vec3( thermA.mul( 0.55 ).mul( electronResolve ), float( 1.0 ), thermB.mul( 0.55 ).mul( electronResolve ) ) );
		const nLocal = mix( nLeaf, nWater, isWater );
		const nWorld = safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz );

		const edgeBoost = mix( leafEdge, waterEdge, isWater ).clamp( 0, 1 );
		const cavity = mix( lamBody, waterBody, isWater ).clamp( 0, 1 );
		const surfTex = mix( stromaGrain, thermA.mul( 0.25 ).add( 0.25 ), isWater ).clamp( 0, 1 );
		const softCol = semShade( nWorld, viewDir, edgeBoost, cavity, surfTex, shared.trueColor, true, float( 0 ) );
		// Hot basalt glass keeps a faint deep glow in its pits until the view turns fully electron.
		const hotGlassTail = vec3( 1.4, 0.26, 0.03 ).mul( concave ).mul( isGlass ).mul( shared.extras.y ).mul( shared.grey.oneMinus() );
		const shotNoise = hash21( floor( screenUV.mul( 960.0 ) ) ).sub( 0.5 ).mul( 0.012 );

		nanoMat.colorNode = mix( mineralCol, softCol, max( isLeaf, isWater ) )
			.add( hotGlassTail )
			.add( vec3( shotNoise ) ).max( 0 );
		nanoMat.opacityNode = shared.weight;

	}

	const nanoMesh = new THREE.Mesh( nanoGeo, nanoMat );
	nanoMesh.name = 'Nanoscale substrate';
	nanoMesh.renderOrder = - 10;
	nanoMesh.frustumCulled = false;
	nanoMesh.raycast = () => {};
	group.add( nanoMesh );

	// --- 4B. Material-specific 3D SEM structures ---
	// 36 radial segments divide evenly by 6 (hexagonal prisms/plates) and 4 (cubic/orthorhombic/laths)
	// so every crystal edge lands cleanly on vertex columns.
	const FEAT_COUNT = 640;
	const featBuf = instancedFrom( new THREE.SphereGeometry( 1, 36, 20 ), FEAT_COUNT );
	const featMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: true, depthWrite: true } );
	{

		const iPos = attribute( 'iPos', 'vec4' ); // x, y, z, scale
		const iShape = attribute( 'iShape', 'vec4' ); // yaw, tiltX, tiltZ, tile
		const iCol = attribute( 'iCol', 'vec4' ); // aspectY, phase, subtype/ion, tier

		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const isIce = shared.mode.z;
		const isGlass = shared.mode.w;
		const isQuartz = shared.kindA.x;
		const isCalcite = shared.kindA.y;
		const isFeldspar = shared.kindA.z;
		const isOlivine = shared.kindA.w;
		const isHalite = shared.kindB.x;
		const isHematite = shared.kindB.y;
		const isIron = shared.kindB.z;
		const isSulfur = shared.kindC.x;
		const tile = iShape.w.max( 0.5 );

		const t = shared.time;
		const ph = iCol.y.mul( TAU );
		const jSpeed = mix( float( 1.9 ), float( 3.4 ), iCol.w );
		const jAmp = mix( float( 0.14 ), float( 0.045 ), iCol.w ).mul( isWater );
		const jostle = vec3(
			sin( t.mul( jSpeed ).add( ph ) ).add( cos( t.mul( jSpeed.mul( 1.73 ) ).add( ph.mul( 2.3 ) ) ).mul( 0.45 ) ),
			cos( t.mul( jSpeed.mul( 1.29 ) ).add( ph.mul( 1.4 ) ) ).mul( 0.45 ),
			cos( t.mul( jSpeed.mul( 0.91 ) ).add( ph.mul( 3.1 ) ) ).add( sin( t.mul( jSpeed.mul( 1.51 ) ).sub( ph ) ).mul( 0.45 ) )
		).mul( jAmp );

		const relXZ = wrapCentered( iPos.xz.add( jostle.xz ).sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.8, 0.98, edgeR ).oneMinus();

		const p0 = positionGeometry;
		const ang = p0.z.atan( p0.x.add( 0.000001 ) );
		const rXZ = safeSqrt( p0.x.mul( p0.x ).add( p0.z.mul( p0.z ) ) );
		const dirXZ = p0.xz.div( rXZ.max( 0.0001 ) ).mul( smoothstep( 0.0, 0.02, rXZ ) );
		const uY = p0.y.mul( 0.5 ).add( 0.5 ).clamp( 0.0, 1.0 );

		// Leaf: bevelled coin-like thylakoid discs.
		const coinH = float( 0.18 );
		const coinExp = float( 0.34 );
		const coinY = sign( p0.y ).mul( safePow( abs( p0.y ), coinExp ) ).mul( coinH );
		const thylakoidPos = vec3( p0.x, coinY, p0.z );
		const coinN = safeNorm( vec3(
			p0.x.mul( coinH.mul( coinExp ) ),
			sign( p0.y ).mul( safePow( abs( p0.y ), float( 2.0 ).sub( coinExp ) ) ),
			p0.z.mul( coinH.mul( coinExp ) )
		) );

		// Standard crystal plates / blocks / laths (hematite, graphite, halite, calcite, feldspar).
		// Use slit-free radial L8-norm square projection so rectangular blocks stay completely smooth across x = 0 and z = 0.
		const hexSector = abs( fract( ang.div( TAU / 6.0 ).add( 0.5 ) ).sub( 0.5 ) ).mul( TAU / 6.0 );
		const hexOutline = float( 0.866025 ).div( cos( hexSector ).max( 0.45 ) ).clamp( 0.78, 1.15 );
		const uSq = p0.xz.div( rXZ.max( 0.0001 ) );
		const lpSq = safePow( safePow( abs( uSq.x ), 8.0 ).add( safePow( abs( uSq.y ), 8.0 ) ), 0.125 );
		const boxXZ = p0.xz.div( lpSq.max( 0.5 ) );
		const rhombXZ = vec2( boxXZ.x.add( boxXZ.y.mul( 0.28 ) ), boxXZ.y.mul( 0.96 ) );
		const lathXZ = vec2( boxXZ.x.mul( 1.55 ), boxXZ.y.mul( 0.68 ) );
		const widLathXZ = vec2( boxXZ.x.mul( 2.15 ), boxXZ.y.mul( 0.34 ) );
		const olivWarp = mx_noise_float( p0.mul( 2.8 ).add( vec3( iCol.y.mul( 9.3 ), 0, shared.extras.w ) ) ).mul( 0.18 ).add( 1.0 );
		const olivXZ = vec2( boxXZ.x.mul( 1.24 ), boxXZ.y.mul( 0.72 ) ).mul( olivWarp );

		const isIronPlate = isIron.mul( step( 0.5, iCol.z ) );
		let minXZ = p0.xz.mul( hexOutline );
		minXZ = mix( minXZ, boxXZ, isHalite );
		minXZ = mix( minXZ, rhombXZ, isCalcite );
		minXZ = mix( minXZ, lathXZ, isFeldspar );
		minXZ = mix( minXZ, olivXZ, isOlivine );
		minXZ = mix( minXZ, widLathXZ, isIronPlate );
		const blockH = iCol.x.max( 0.04 );
		const blockExp = float( 0.28 );
		const stepBlockY = sign( p0.y ).mul( safePow( abs( p0.y ), blockExp ) ).mul( blockH );
		const crystalPos = vec3( minXZ.x, stepBlockY, minXZ.y );
		const crystalN = safeNorm( vec3(
			p0.x.mul( blockH.mul( blockExp ) ),
			sign( p0.y ).mul( safePow( abs( p0.y ), float( 2.0 ).sub( blockExp ) ) ),
			p0.z.mul( blockH.mul( blockExp ) )
		) );

		// Quartz: euhedral 6-sided hexagonal prism tips with sharp rhombohedral pyramidal terminations
		// and fine horizontal prism growth striations.
		const qStri = sin( uY.mul( 48.0 ) ).mul( 0.025 ).mul( smoothstep( 0.60, 0.50, uY ) ).add( 1.0 );
		const qTaper = float( 1.0 ).sub( uY ).div( 0.44 ).clamp( 0.0, 1.0 );
		const qRad = mix( qStri, qTaper, smoothstep( 0.54, 0.58, uY ) );
		const qXZ = dirXZ.mul( hexOutline ).mul( qRad );
		const qPos = vec3( qXZ.x, uY.sub( 0.14 ).mul( blockH ).mul( 2.35 ), qXZ.y );
		const qFaceAng = floor( ang.div( TAU / 6.0 ).add( 0.5 ) ).mul( TAU / 6.0 );
		const qSideN = safeNorm( vec3( cos( qFaceAng ), cos( uY.mul( 48.0 ) ).mul( 0.08 ), sin( qFaceAng ) ) );
		const qTipN = safeNorm( vec3( cos( qFaceAng ).mul( 0.78 ), float( 0.62 ), sin( qFaceAng ).mul( 0.78 ) ) );
		const qN = safeNorm( mix( qSideN, qTipN, smoothstep( 0.52, 0.60, uY ) ) );

		// Sulfur: crisp flat-topped chamfered orthorhombic crystal plate (stacked in multi-instance
		// growth pyramids in setSite, matching the razor-sharp silhouette quality of leaf's grana).
		const sUx = abs( dirXZ.x );
		const sUz = abs( dirXZ.y );
		const sOctNorm = max( max( sUx.div( 1.24 ), sUz.div( 0.84 ) ), sUx.mul( 0.70 ).add( sUz.mul( 0.88 ) ) ).max( 0.25 );
		const sXZ = p0.xz.div( sOctNorm );
		const sExp = float( 0.24 );
		const sY = sign( p0.y ).mul( safePow( abs( p0.y ), sExp ) ).mul( blockH );
		const sPos = vec3( sXZ.x, sY, sXZ.y );
		const sN = safeNorm( vec3(
			p0.x.mul( blockH.mul( sExp ) ),
			sign( p0.y ).mul( safePow( abs( p0.y ), float( 2.0 ).sub( sExp ) ) ),
			p0.z.mul( blockH.mul( sExp ) )
		) );

		// Knobby iron-oxide nodules (iCol.z < 0.5) & amorphous basalt-glass domes.
		const isIronNodule = isIron.mul( isIronPlate.oneMinus() );
		const isRounded = max( isIronNodule, isGlass );
		const bumpAmp = mix( float( 0.10 ), float( 0.20 ), isIronNodule );
		const nodBump = mx_noise_float( p0.mul( 3.4 ).add( vec3( iCol.y.mul( 11.0 ), 0, shared.extras.w ) ) ).mul( bumpAmp )
			.add( mx_noise_float( p0.mul( 7.2 ).add( vec3( 0, iCol.y.mul( 17.0 ), shared.extras.w ) ) ).mul( bumpAmp.mul( 0.45 ) ) )
			.add( 1.0 );
		const roundPos = vec3( p0.x.mul( nodBump ), p0.y.mul( blockH ).mul( nodBump ), p0.z.mul( nodBump ) );
		const roundN = safeNorm( vec3( normalGeometry.x, normalGeometry.y.div( blockH.max( 0.2 ) ), normalGeometry.z ) );

		// Hematite: crisp flat-faced thin hexagonal tabular blades with faceted 6-sided rims
		// so tilted petals in an iron-rose rosette show stark side-detector face contrast.
		const hemFaceAng = floor( ang.div( TAU / 6.0 ).add( 0.5 ) ).mul( TAU / 6.0 );
		const hemRimMix = smoothstep( 0.86, 0.96, rXZ );
		const hemN = safeNorm( mix(
			vec3( float( 0.0 ), sign( p0.y ), float( 0.0 ) ),
			vec3( cos( hemFaceAng ), sign( p0.y ).mul( 0.22 ), sin( hemFaceAng ) ),
			hemRimMix
		) );

		let mineralPos = mix( crystalPos, roundPos, isRounded );
		let mineralN = safeNorm( mix( crystalN, roundN, isRounded ) );
		mineralN = safeNorm( mix( mineralN, hemN, isHematite ) );
		mineralPos = mix( mineralPos, qPos, isQuartz );
		mineralN = safeNorm( mix( mineralN, qN, isQuartz ) );
		mineralPos = mix( mineralPos, sPos, isSulfur );
		mineralN = safeNorm( mix( mineralN, sN, isSulfur ) );

		// Seawater: softly deforming tiny globular thermal hydration clusters.
		const squash = sin( t.mul( 3.8 ).add( ph ) ).mul( 0.1 ).add( 1.0 );
		const waterPos = vec3( p0.x.mul( squash ), p0.y.div( squash ), p0.z.mul( squash ) );
		const waterN = safeNorm( vec3( normalGeometry.x.div( squash ), normalGeometry.y.mul( squash ), normalGeometry.z.div( squash ) ) );

		const shaped = mix( mix( mineralPos, thylakoidPos, isLeaf ), waterPos, isWater );
		const nShaped = safeNorm( mix( mix( mineralN, coinN, isLeaf ), waterN, isWater ) );

		const rotated = rotateYXZ( shaped, iShape.x, iShape.y, iShape.z );
		// Fine-tier (tile ~2.2) mineral crystals appear only once the view zooms narrower than their tile,
		// preventing a cramped square patch of tiny crystals in the centre of the s = -6.5 view.
		const zoomFineOnly = isQuartz.add( isSulfur ).add( isFeldspar ).add( isIron ).add( isCalcite ).add( isHalite ).add( isHematite ).clamp( 0, 1 );
		const fineZoomMask = mix( float( 1.0 ), smoothstep( 3.2, 1.35, shared.view.x ), iCol.w.mul( zoomFineOnly ) );
		const sc = iPos.w.mul( tileFade ).mul( fineZoomMask );
		const sink = shared.flatten.mul( 0.05 );
		const yOut = rotated.y.mul( sc ).add( iPos.y ).add( jostle.y ).mul( shared.flatten.oneMinus() ).sub( sink );
		const worldVert = vec3( relXZ.x.add( rotated.x.mul( sc ) ), yOut, relXZ.y.add( rotated.z.mul( sc ) ) );
		featMat.positionNode = worldVert;

		const nLocal = safeNorm( rotateYXZ( nShaped, iShape.x, iShape.y, iShape.z ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz ) );
		const vSurf = varying( p0 );
		const vWorldXZ = varying( worldVert.xz.add( shared.pan ) );
		const vMeta = varying( vec4( iCol.y, iCol.z, iCol.w, isRounded ) );
		const vTierMask = varying( fineZoomMask );

		const nWorld = safeNorm( vNorm );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );

		const rDisc = safeSqrt( vSurf.x.mul( vSurf.x ).add( vSurf.z.mul( vSurf.z ) ) );
		const uFrag = vSurf.y.mul( 0.5 ).add( 0.5 ).clamp( 0.0, 1.0 );
		const angFrag = vSurf.z.atan( vSurf.x.add( 0.000001 ) );
		const hexEdgeFrag = smoothstep( 0.34, 0.50, abs( fract( angFrag.div( TAU / 6.0 ).add( 0.5 ) ).sub( 0.5 ) ) );

		// Sharp secondary-electron edge highlights tailored to quartz prisms, stepped sulfur plates,
		// and perthitic feldspar cleavage steps.
		const qEdge = max( hexEdgeFrag.mul( 0.85 ), max( smoothstep( 0.08, 0.0, abs( uFrag.sub( 0.56 ) ) ).mul( 0.95 ), smoothstep( 0.88, 1.0, uFrag ) ) );
		const sCorner = smoothstep( 0.74, 0.95, abs( vSurf.x ).add( abs( vSurf.z ) ).mul( 0.72 ) );
		const sEdge = max( smoothstep( 0.82, 0.98, rDisc ).mul( 0.94 ), sCorner.mul( 0.55 ) );

		// Perthite exsolution lamellae running seamlessly across feldspar's 3D cleavage ledge tops,
		// aligned to the exact aP = 1.44 rad angle and 7.2 frequency of the floor heightfield.
		const fpU = vWorldXZ.x.mul( 0.1304 ).add( vWorldXZ.y.mul( 0.9915 ) );
		const fpV = vWorldXZ.y.mul( 0.1304 ).sub( vWorldXZ.x.mul( 0.9915 ) );
		const fpWarp = fbm2( vec2( fpU.mul( 0.95 ), fpV.mul( 0.38 ) ), shared.extras.w );
		const fpRibbon = smoothstep( 0.18, 0.65, sin( fpU.mul( 45.2 ).add( fpWarp.mul( 8.8 ) ) ) );
		const feldLamEdge = fpRibbon.mul( smoothstep( 0.25, 0.70, vSurf.y ) ).mul( 0.52 ).mul( isFeldspar );

		const tightRim = smoothstep( 0.86, 0.99, rDisc ).mul( vMeta.w.oneMinus() );
		let minEdge = tightRim.mul( 0.80 ).add( feldLamEdge );
		minEdge = mix( minEdge, qEdge, isQuartz );
		minEdge = mix( minEdge, sEdge, isSulfur );
		minEdge = mix( minEdge, tightRim.mul( 0.88 ).max( hexEdgeFrag.mul( 0.55 ) ), isIce );

		const membraneTex = mx_noise_float( vSurf.mul( 11.0 ).add( vec3( vMeta.x.mul( 13.0 ), 0, shared.extras.w ) ) ).mul( 0.5 ).add( 0.5 );
		const stackAO = smoothstep( - 0.35, 0.25, vSurf.y ).mul( 0.55 ).add( 0.45 );
		const cavity = mix( stackAO.mul( 0.92 ), float( 0.44 ), isWater );
		const edgeBoost = mix(
			mix( minEdge, tightRim.mul( 0.92 ), isLeaf ),
			vMeta.y.mul( 0.32 ).add( 0.12 ),
			isWater
		).clamp( 0, 1 );
		const labelTint = mix( shared.trueColor, shared.accentColor, vMeta.y.mul( 0.65 ) );

		// Nanoscale 3D features (5-50 nm) are far below the light diffraction limit; they fade in only
		// as the electron beam takes over so s = -5.9 never shows crisp sub-wavelength silhouettes.
		const electronResolve = smoothstep( 0.52, 0.90, shared.grey.add( shared.labels ) );
		const defaultCol = semShade( nWorld, viewDir, edgeBoost, cavity, membraneTex, labelTint, false );

		// Hematite specularite blades: high-contrast directional side-detector shading matching
		// semMineralSurface so tilted rosette petals range from dark charcoal shadow to bright silver,
		// framed by a razor-thin secondary-electron rim along each hexagonal plate edge.
		const hemDet = max( nWorld.dot( safeNorm( vec3( - 0.62, 0.58, 0.52 ) ) ), 0.0 );
		const hemRimEdge = smoothstep( 0.93, 0.995, rDisc );
		const hemVal = float( 0.010 )
			.add( safePow( hemDet, 1.35 ).mul( 0.36 ).mul( stackAO ) )
			.add( membraneTex.mul( 0.026 ) )
			.add( hemRimEdge.mul( float( 0.16 ).add( hemDet.mul( 0.84 ) ) ).mul( 0.58 ) )
			.clamp( 0.006, 0.92 );
		const hemMono = vec3( hemVal );
		const hemDrained = hemMono.mul( mix( vec3( 1.0 ), labelTint.mul( 1.45 ).add( vec3( 0.2 ) ), 0.58 ) ).mul( shared.keep );
		const hemKeepPeak = max( shared.keep.x, max( shared.keep.y, shared.keep.z ) );
		const hemMonoMix = max( shared.grey, smoothstep( 0.0, 0.16, hemKeepPeak ).oneMinus() );
		const hemAfterGrey = mix( hemDrained, hemMono, hemMonoMix );
		const hemCol = mix( hemAfterGrey, mix( hemMono, hemMono.mul( labelTint ).mul( 1.6 ), 0.62 ), shared.labels );

		featMat.colorNode = mix( defaultCol, hemCol, isHematite );
		featMat.opacityNode = shared.weight.mul( electronResolve ).mul( vTierMask ).mul( mix( float( 1.0 ), float( 0.56 ), isWater ) );

	}

	const featMesh = new THREE.Mesh( featBuf.geometry, featMat );
	featMesh.name = 'Nanoscale structures';
	featMesh.renderOrder = - 9;
	featMesh.frustumCulled = false;
	featMesh.raycast = () => {};
	group.add( featMesh );

	// --- 4C. Fine membrane protein particles, step-edge adatoms, buzzing water hydration clusters ---
	const FINE_COUNT = 520;
	const fineBuf = instancedFrom( new THREE.IcosahedronGeometry( 1, 2 ), FINE_COUNT );
	const fineMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: true, depthWrite: true } );
	{

		const iPos = attribute( 'iPos', 'vec4' ); // x, y, z, scale
		const iShape = attribute( 'iShape', 'vec4' ); // yaw, phase, speed, tile
		const iCol = attribute( 'iCol', 'vec4' ); // edgeBoost, ionFlag, aspectY, 0

		const isWater = shared.mode.y;
		const tile = iShape.w.max( 0.25 );
		const t = shared.time;
		const ph = iShape.y.mul( TAU );
		const buzz = vec3(
			sin( t.mul( iShape.z ).add( ph ) ),
			cos( t.mul( iShape.z.mul( 1.37 ) ).add( ph.mul( 1.9 ) ) ).mul( 0.45 ),
			cos( t.mul( iShape.z.mul( 0.83 ) ).add( ph.mul( 2.7 ) ) )
		).mul( iPos.w.mul( 1.3 ) ).mul( isWater );

		const relXZ = wrapCentered( iPos.xz.add( buzz.xz ).sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.8, 0.98, edgeR ).oneMinus();

		const sc = iPos.w.mul( tileFade );
		const shaped = vec3( positionGeometry.x, positionGeometry.y.mul( iCol.z.max( 0.45 ) ), positionGeometry.z );
		const rotated = rotateYXZ( shaped, iShape.x, float( 0 ), float( 0 ) );
		const yOut = rotated.y.mul( sc ).add( iPos.y ).add( buzz.y ).mul( shared.flatten.oneMinus() ).sub( shared.flatten.mul( 0.05 ) );
		fineMat.positionNode = vec3( relXZ.x.add( rotated.x.mul( sc ) ), yOut, relXZ.y.add( rotated.z.mul( sc ) ) );

		const nLocal = safeNorm( rotateYXZ( normalGeometry.div( vec3( 1, iCol.z.max( 0.45 ), 1 ) ), iShape.x, float( 0 ), float( 0 ) ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz ) );
		const vMeta = varying( iCol.xy );

		const nWorld = safeNorm( vNorm );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );
		const labelTint = mix( shared.trueColor, shared.accentColor, vMeta.y.mul( 0.7 ) );
		const electronResolve = smoothstep( 0.52, 0.90, shared.grey.add( shared.labels ) );
		fineMat.colorNode = semShade( nWorld, viewDir, vMeta.x, float( 0.72 ), float( 0.4 ), labelTint, false );
		fineMat.opacityNode = shared.weight.mul( electronResolve ).mul( mix( float( 1.0 ), float( 0.62 ), isWater ) );

	}

	const fineMesh = new THREE.Mesh( fineBuf.geometry, fineMat );
	fineMesh.name = 'Nanoscale fine detail';
	fineMesh.renderOrder = - 8;
	fineMesh.frustumCulled = false;
	fineMesh.raycast = () => {};
	group.add( fineMesh );

	function setSite( site, plan ) {

		const b = stepBounds( plan, 'nanoscale' );
		bounds.top = b.top;
		bounds.bottom = b.bottom;
		const profile = materialProfile( site, plan );
		applySiteUniforms( shared, profile );

		relief.matId.value = NANO_MAT_ID[ profile.id ] ?? 0;
		// The mean colour the light microscope showed, so the floor fades in without a jump:
		// brightfield transmission for clear minerals, reflected light for opaque ones.
		const tc = profile.trueColor, spec = profile.spec;
		if ( profile.isOpaque ) relief.mean.value.copy( tc ).multiplyScalar( profile.isHematite ? 0.3 : 0.85 );
		else relief.mean.value.setRGB( Math.pow( tc.r, spec.microDepth ), Math.pow( tc.g, spec.microDepth ), Math.pow( tc.b, spec.microDepth ) ).multiplyScalar( 0.96 * 0.9 * spec.transGain );

		const rand = seeded( profile.seed ^ 0x27d4eb2d );
		const fPos = featBuf.pos, fShape = featBuf.shape, fCol = featBuf.col;

		const stackAnchors = [];

		if ( profile.isLeaf ) {

			// Preserved chloroplast grana (stacks of coin-like thylakoid discs) in three camera-safe tiers.
			let idx = 0;

			const coarseCount = 24;
			for ( let s = 0; s < coarseCount && idx < FEAT_COUNT; s ++ ) {

				const tile = 16.0;
				const coins = 10;
				let cx, cz;
				if ( s < 8 ) {

					const a = ( s / 8 ) * TAU + 0.32 + ( rand() - 0.5 ) * 0.2;
					const dist = 2.45 + ( s % 2 ) * 0.65 + rand() * 0.55;
					cx = Math.cos( a ) * dist;
					cz = Math.sin( a ) * dist - 0.45;

				} else {

					cx = ( rand() - 0.5 ) * tile;
					cz = ( rand() - 0.5 ) * tile;

				}

				if ( Math.hypot( cx, cz ) < 2.25 || Math.hypot( cx, cz - 0.18 ) < 2.25 ) {

					const a = rand() * TAU;
					const r = 2.4 + rand() * 4.8;
					cx = Math.cos( a ) * r;
					cz = Math.sin( a ) * r;

				}

				const radius = 0.44 + rand() * 0.28;
				const tiltX = ( 0.24 + rand() * 0.22 ) * ( rand() < 0.5 ? 1 : - 1 );
				const tiltZ = ( 0.14 + rand() * 0.18 ) * ( rand() < 0.5 ? 1 : - 1 );
				const yaw = rand() * TAU;

				const cy = Math.cos( yaw ), syaw = Math.sin( yaw );
				const cp = Math.cos( tiltX ), sp = Math.sin( tiltX );
				const cr = Math.cos( tiltZ ), sr = Math.sin( tiltZ );
				const axX = - sr * cy + cr * sp * syaw;
				const axY = cr * cp;
				const axZ = cr * sp * cy + sr * syaw;
				const step = radius * 0.24;

				for ( let c = 0; c < coins && idx < FEAT_COUNT; c ++, idx ++ ) {

					const k = c - coins * 0.35;
					const px = cx + axX * step * k;
					const py = 0.04 + axY * step * c;
					const pz = cz + axZ * step * k;
					const r = radius * ( 0.94 + rand() * 0.1 );

					fPos[ idx * 4 ] = px;
					fPos[ idx * 4 + 1 ] = py;
					fPos[ idx * 4 + 2 ] = pz;
					fPos[ idx * 4 + 3 ] = r;

					fShape[ idx * 4 ] = yaw;
					fShape[ idx * 4 + 1 ] = tiltX;
					fShape[ idx * 4 + 2 ] = tiltZ;
					fShape[ idx * 4 + 3 ] = tile;

					fCol[ idx * 4 ] = 0.18;
					fCol[ idx * 4 + 1 ] = rand();
					fCol[ idx * 4 + 2 ] = 0;
					fCol[ idx * 4 + 3 ] = 0;

					if ( c === coins - 1 ) {

						stackAnchors.push( { x: px, y: py, z: pz, r, axX, axY, axZ, tile, fine: false } );

					}

				}

			}

			const midCount = 10;
			for ( let s = 0; s < midCount && idx < FEAT_COUNT; s ++ ) {

				const tile = 16.0;
				const coins = 8;
				const a = ( s / midCount ) * TAU + 0.18 + ( rand() - 0.5 ) * 0.22;
				const dist = 1.15 + rand() * 0.72;
				let cx = Math.cos( a ) * dist;
				let cz = Math.sin( a ) * dist - 0.25;
				if ( Math.hypot( cx, cz - 0.18 ) < 1.02 ) {

					cx = Math.cos( a ) * 1.28;
					cz = Math.sin( a ) * 1.28 - 0.35;

				}

				const radius = 0.24 + rand() * 0.12;
				const tiltX = ( 0.24 + rand() * 0.22 ) * ( rand() < 0.5 ? 1 : - 1 );
				const tiltZ = ( 0.14 + rand() * 0.18 ) * ( rand() < 0.5 ? 1 : - 1 );
				const yaw = rand() * TAU;

				const cy = Math.cos( yaw ), syaw = Math.sin( yaw );
				const cp = Math.cos( tiltX ), sp = Math.sin( tiltX );
				const cr = Math.cos( tiltZ ), sr = Math.sin( tiltZ );
				const axX = - sr * cy + cr * sp * syaw;
				const axY = cr * cp;
				const axZ = cr * sp * cy + sr * syaw;
				const step = radius * 0.23;

				for ( let c = 0; c < coins && idx < FEAT_COUNT; c ++, idx ++ ) {

					const k = c - coins * 0.35;
					const px = cx + axX * step * k;
					const py = 0.025 + axY * step * c;
					const pz = cz + axZ * step * k;
					const r = radius * ( 0.94 + rand() * 0.1 );

					fPos[ idx * 4 ] = px;
					fPos[ idx * 4 + 1 ] = py;
					fPos[ idx * 4 + 2 ] = pz;
					fPos[ idx * 4 + 3 ] = r;

					fShape[ idx * 4 ] = yaw;
					fShape[ idx * 4 + 1 ] = tiltX;
					fShape[ idx * 4 + 2 ] = tiltZ;
					fShape[ idx * 4 + 3 ] = tile;

					fCol[ idx * 4 ] = 0.18;
					fCol[ idx * 4 + 1 ] = rand();
					fCol[ idx * 4 + 2 ] = 0;
					fCol[ idx * 4 + 3 ] = 0;

					if ( c === coins - 1 ) {

						stackAnchors.push( { x: px, y: py, z: pz, r, axX, axY, axZ, tile, fine: false } );

					}

				}

			}

			const heroFine = [
				{ x: - 0.21, z: - 0.19, r: 0.105, coins: 8, tx: 0.38, tz: 0.22, yaw: 0.4 },
				{ x: 0.22, z: - 0.16, r: 0.112, coins: 8, tx: 0.34, tz: - 0.24, yaw: 2.1 },
				{ x: - 0.03, z: - 0.36, r: 0.102, coins: 7, tx: 0.42, tz: 0.14, yaw: 1.1 },
				{ x: 0.18, z: 0.07, r: 0.082, coins: 6, tx: - 0.3, tz: 0.2, yaw: 3.8 },
				{ x: - 0.24, z: 0.06, r: 0.086, coins: 6, tx: 0.32, tz: - 0.18, yaw: 5.0 },
				{ x: 0.02, z: - 0.11, r: 0.064, coins: 5, tx: 0.35, tz: 0.16, yaw: 0.9 }
			];
			const fineCount = 36;
			for ( let s = 0; s < fineCount && idx < FEAT_COUNT; s ++ ) {

				const tile = 2.4;
				const preset = s < heroFine.length ? heroFine[ s ] : null;
				let cx = preset ? preset.x : ( rand() - 0.5 ) * tile;
				let cz = preset ? preset.z : ( rand() - 0.5 ) * tile;
				if ( ! preset && Math.hypot( cx, cz + 0.12 ) < 0.38 ) {

					const a = rand() * TAU;
					const r = 0.42 + rand() * 0.65;
					cx = Math.cos( a ) * r;
					cz = Math.sin( a ) * r - 0.1;

				}

				const radius = preset ? preset.r : 0.068 + rand() * 0.048;
				const coins = preset ? preset.coins : 7;
				const tiltX = preset ? preset.tx : ( 0.26 + rand() * 0.22 ) * ( rand() < 0.5 ? 1 : - 1 );
				const tiltZ = preset ? preset.tz : ( 0.14 + rand() * 0.18 ) * ( rand() < 0.5 ? 1 : - 1 );
				const yaw = preset ? preset.yaw : rand() * TAU;

				const cy = Math.cos( yaw ), syaw = Math.sin( yaw );
				const cp = Math.cos( tiltX ), sp = Math.sin( tiltX );
				const cr = Math.cos( tiltZ ), sr = Math.sin( tiltZ );
				const axX = - sr * cy + cr * sp * syaw;
				const axY = cr * cp;
				const axZ = cr * sp * cy + sr * syaw;
				const step = radius * 0.22;

				for ( let c = 0; c < coins && idx < FEAT_COUNT; c ++, idx ++ ) {

					const k = c - coins * 0.35;
					const px = cx + axX * step * k;
					const py = 0.012 + axY * step * c;
					const pz = cz + axZ * step * k;
					const r = radius * ( 0.94 + rand() * 0.1 );

					fPos[ idx * 4 ] = px;
					fPos[ idx * 4 + 1 ] = py;
					fPos[ idx * 4 + 2 ] = pz;
					fPos[ idx * 4 + 3 ] = r;

					fShape[ idx * 4 ] = yaw;
					fShape[ idx * 4 + 1 ] = tiltX;
					fShape[ idx * 4 + 2 ] = tiltZ;
					fShape[ idx * 4 + 3 ] = tile;

					fCol[ idx * 4 ] = 0.18;
					fCol[ idx * 4 + 1 ] = rand();
					fCol[ idx * 4 + 2 ] = 0;
					fCol[ idx * 4 + 3 ] = 1;

					if ( c === coins - 1 ) {

						stackAnchors.push( { x: px, y: py, z: pz, r, axX, axY, axZ, tile, fine: true, hero: s < heroFine.length } );

					}

				}

			}

			featBuf.geometry.instanceCount = idx;

		} else if ( profile.isWater ) {

			// Compact, softly translucent liquid thermal density clusters & hydrated salt ions
			// (replacing giant floating foam spheres).
			for ( let i = 0; i < FEAT_COUNT; i ++ ) {

				const fineTier = i >= 260;
				const tile = fineTier ? 1.8 : 12.0;
				let x = ( rand() - 0.5 ) * tile;
				let z = ( rand() - 0.5 ) * tile;
				if ( ! fineTier && Math.hypot( x, z ) < 1.1 ) {

					const a = rand() * TAU;
					const r = 1.15 + rand() * 4.5;
					x = Math.cos( a ) * r;
					z = Math.sin( a ) * r;

				}

				const y = fineTier ? ( rand() - 0.5 ) * 0.12 : ( rand() - 0.5 ) * 0.45;
				const ion = profile.salt > 0.05 && rand() < 0.16 * profile.salt ? 1 : 0;
				const scale = ( fineTier ? 0.012 + rand() * 0.022 : 0.075 + rand() * 0.12 ) * ( ion ? 1.35 : 1.0 );

				fPos[ i * 4 ] = x;
				fPos[ i * 4 + 1 ] = y;
				fPos[ i * 4 + 2 ] = z;
				fPos[ i * 4 + 3 ] = scale;

				fShape[ i * 4 ] = rand() * TAU;
				fShape[ i * 4 + 1 ] = ( rand() - 0.5 ) * 0.6;
				fShape[ i * 4 + 2 ] = ( rand() - 0.5 ) * 0.6;
				fShape[ i * 4 + 3 ] = tile;

				fCol[ i * 4 ] = 0.85;
				fCol[ i * 4 + 1 ] = rand();
				fCol[ i * 4 + 2 ] = ion;
				fCol[ i * 4 + 3 ] = fineTier ? 1 : 0;

			}

			featBuf.geometry.instanceCount = FEAT_COUNT;

		} else if ( profile.isHematite ) {

			// Hematite "iron rose" platy rosettes: blooming clusters of thin tabular hexagonal
			// platelets fanning radially outward and upward from shared cores at varied 3D tilts,
			// rooted firmly into the platy rosette floor at both s = -6.5 and s = -7.5.
			let idx = 0;
			const heroCoarseH = [
				{ x: - 1.95, z: - 1.05, r: 0.52 },
				{ x: 1.85, z: - 0.95, r: 0.56 },
				{ x: - 0.35, z: - 2.05, r: 0.48 },
				{ x: 2.15, z: 0.45, r: 0.46 },
				{ x: - 2.10, z: 0.52, r: 0.44 },
				{ x: 0.92, z: - 1.68, r: 0.34 }
			];
			const heroFineH = [
				{ x: - 0.21, z: - 0.16, r: 0.088 },
				{ x: 0.21, z: - 0.14, r: 0.094 },
				{ x: - 0.02, z: - 0.32, r: 0.082 },
				{ x: 0.19, z: 0.09, r: 0.070 },
				{ x: - 0.23, z: 0.08, r: 0.072 }
			];
			const rosetteTiers = [
				{ clusters: 32, petals: 8, tile: 14.0, minR: 0.34, maxR: 0.66, clearR: 1.35, fine: 0 },
				{ clusters: 22, petals: 7, tile: 9.0, minR: 0.16, maxR: 0.32, clearR: 0.68, fine: 0 },
				{ clusters: 32, petals: 7, tile: 2.2, minR: 0.044, maxR: 0.105, clearR: 0.0, fine: 1 }
			];
			for ( const tier of rosetteTiers ) {

				for ( let c = 0; c < tier.clusters && idx < FEAT_COUNT; c ++ ) {

					const presetC = ( tier.tile === 14.0 && c < heroCoarseH.length ) ? heroCoarseH[ c ] : null;
					const presetF = ( tier.fine && c < heroFineH.length ) ? heroFineH[ c ] : null;
					const preset = presetC || presetF;
					let cx = preset ? preset.x : ( rand() - 0.5 ) * tier.tile;
					let cz = preset ? preset.z : ( rand() - 0.5 ) * tier.tile;
					if ( ! preset && tier.clearR > 0 && Math.hypot( cx, cz ) < tier.clearR ) {

						const a = rand() * TAU;
						const r = tier.clearR + rand() * ( tier.tile * 0.42 - tier.clearR );
						cx = Math.cos( a ) * r;
						cz = Math.sin( a ) * r;

					} else if ( ! preset && tier.fine && Math.hypot( cx, cz + 0.08 ) < 0.34 ) {

						const a = rand() * TAU;
						const r = 0.36 + rand() * 0.64;
						cx = Math.cos( a ) * r;
						cz = Math.sin( a ) * r - 0.08;

					}

					const baseR = preset ? preset.r : tier.minR + rand() * ( tier.maxR - tier.minR );
					const baseYaw = rand() * TAU;
					for ( let p = 0; p < tier.petals && idx < FEAT_COUNT; p ++, idx ++ ) {

						// Inner petals stand steeper while outer plates overlap at shallower, varied
						// tilts, rooted beneath the substrate so clusters read as organic iron roses.
						const inner = p < 3;
						const a = baseYaw + ( p / tier.petals ) * TAU + ( rand() - 0.5 ) * 0.52;
						const spread = baseR * ( inner ? ( 0.14 + rand() * 0.24 ) : ( 0.40 + rand() * 0.44 ) );
						const r = baseR * ( inner ? ( 0.52 + rand() * 0.32 ) : ( 0.68 + rand() * 0.42 ) );
						const fanTilt = inner ? ( 0.42 + rand() * 0.34 ) : ( 0.14 + rand() * 0.30 );
						const thick = 0.036 + rand() * 0.022;

						fPos[ idx * 4 ] = cx + Math.sin( a ) * spread;
						fPos[ idx * 4 + 1 ] = r * Math.sin( fanTilt ) * 0.42 + r * thick * 0.5 + ( p % 3 ) * r * 0.025;
						fPos[ idx * 4 + 2 ] = cz + Math.cos( a ) * spread;
						fPos[ idx * 4 + 3 ] = r;

						fShape[ idx * 4 ] = a;
						fShape[ idx * 4 + 1 ] = - fanTilt;
						fShape[ idx * 4 + 2 ] = ( rand() - 0.5 ) * 0.42;
						fShape[ idx * 4 + 3 ] = tier.tile;

						fCol[ idx * 4 ] = thick; // razor-thin specularite platelet
						fCol[ idx * 4 + 1 ] = rand();
						fCol[ idx * 4 + 2 ] = 0;
						fCol[ idx * 4 + 3 ] = tier.fine;

					}

				}

			}

			featBuf.geometry.instanceCount = idx;

		} else if ( profile.isIron ) {

			// Iron: compact botryoidal iron-oxide nodule clusters seated firmly on the etched
			// Widmanstatten / triple-junction metal floor (no loose floating sticks or oversized spheres).
			let idx = 0;
			const nodTiers = [
				{ clusters: 34, per: 6, tile: 16.0, minR: 0.068, maxR: 0.165, clearR: 1.55, fine: 0 },
				{ clusters: 22, per: 5, tile: 10.0, minR: 0.034, maxR: 0.080, clearR: 0.60, fine: 0 },
				{ clusters: 36, per: 5, tile: 2.2, minR: 0.008, maxR: 0.022, clearR: 0.0, fine: 1 }
			];
			for ( const tier of nodTiers ) {

				for ( let c = 0; c < tier.clusters && idx < FEAT_COUNT; c ++ ) {

					let cx = ( rand() - 0.5 ) * tier.tile;
					let cz = ( rand() - 0.5 ) * tier.tile;
					if ( tier.fine && c < 4 ) {

						cx = c === 0 ? - 0.19 : c === 1 ? 0.21 : c === 2 ? - 0.06 : 0.12;
						cz = c === 0 ? - 0.15 : c === 1 ? - 0.10 : c === 2 ? - 0.29 : 0.09;

					} else if ( tier.clearR > 0 && Math.hypot( cx, cz ) < tier.clearR ) {

						const a = rand() * TAU;
						const r = tier.clearR + rand() * ( tier.tile * 0.42 - tier.clearR );
						cx = Math.cos( a ) * r;
						cz = Math.sin( a ) * r;

					}

					for ( let k = 0; k < tier.per && idx < FEAT_COUNT; k ++, idx ++ ) {

						const a = rand() * TAU;
						const r = tier.minR + rand() * ( tier.maxR - tier.minR );
						const off = k === 0 ? 0 : ( 0.65 + rand() * 1.25 ) * r;
						const aspect = 0.62 + rand() * 0.26;

						fPos[ idx * 4 ] = cx + Math.cos( a ) * off;
						fPos[ idx * 4 + 1 ] = r * aspect * 0.34;
						fPos[ idx * 4 + 2 ] = cz + Math.sin( a ) * off;
						fPos[ idx * 4 + 3 ] = r;

						fShape[ idx * 4 ] = rand() * TAU;
						fShape[ idx * 4 + 1 ] = ( rand() - 0.5 ) * 0.35;
						fShape[ idx * 4 + 2 ] = ( rand() - 0.5 ) * 0.35;
						fShape[ idx * 4 + 3 ] = tier.tile;

						fCol[ idx * 4 ] = aspect;
						fCol[ idx * 4 + 1 ] = rand();
						fCol[ idx * 4 + 2 ] = 0; // oxide nodule
						fCol[ idx * 4 + 3 ] = tier.fine;

					}

				}

			}

			featBuf.geometry.instanceCount = idx;

		} else if ( profile.isGlass ) {

			// Basalt-glass: strictly AMORPHOUS — low rounded glassy lobes & phase-separated silica
			// nanobeads (ZERO stacked crystal terraces).
			let idx = 0;
			const glassTiers = [
				{ count: 160, tile: 16.0, minR: 0.20, maxR: 0.55, clearR: 1.8, fine: 0 },
				{ count: 120, tile: 6.0, minR: 0.08, maxR: 0.22, clearR: 0.7, fine: 0 },
				{ count: 240, tile: 1.8, minR: 0.018, maxR: 0.058, clearR: 0.0, fine: 1 }
			];
			for ( const tier of glassTiers ) {

				for ( let k = 0; k < tier.count && idx < FEAT_COUNT; k ++, idx ++ ) {

					let x = ( rand() - 0.5 ) * tier.tile;
					let z = ( rand() - 0.5 ) * tier.tile;
					if ( tier.clearR > 0 && Math.hypot( x, z ) < tier.clearR ) {

						const a = rand() * TAU;
						const r = tier.clearR + rand() * ( tier.tile * 0.42 - tier.clearR );
						x = Math.cos( a ) * r;
						z = Math.sin( a ) * r;

					}

					const r = tier.minR + rand() * ( tier.maxR - tier.minR );
					const aspect = 0.28 + rand() * 0.42;

					fPos[ idx * 4 ] = x;
					fPos[ idx * 4 + 1 ] = r * aspect * 0.25;
					fPos[ idx * 4 + 2 ] = z;
					fPos[ idx * 4 + 3 ] = r;

					fShape[ idx * 4 ] = rand() * TAU;
					fShape[ idx * 4 + 1 ] = ( rand() - 0.5 ) * 0.25;
					fShape[ idx * 4 + 2 ] = ( rand() - 0.5 ) * 0.25;
					fShape[ idx * 4 + 3 ] = tier.tile;

					fCol[ idx * 4 ] = aspect;
					fCol[ idx * 4 + 1 ] = rand();
					fCol[ idx * 4 + 2 ] = 0;
					fCol[ idx * 4 + 3 ] = tier.fine;

				}

			}

			featBuf.geometry.instanceCount = idx;

		} else if ( profile.isGraphite ) {

			// Graphite: ultra-thin wide overlapping offset sheets (stepped layer edges, not tall bullseye mounds).
			let idx = 0;
			const sheetTiers = [
				{ count: 140, tile: 16.0, minR: 0.55, maxR: 1.35, clearR: 1.8, fine: 0 },
				{ count: 120, tile: 6.5, minR: 0.22, maxR: 0.52, clearR: 0.7, fine: 0 },
				{ count: 200, tile: 2.0, minR: 0.055, maxR: 0.16, clearR: 0.0, fine: 1 }
			];
			for ( const tier of sheetTiers ) {

				for ( let k = 0; k < tier.count && idx < FEAT_COUNT; k ++, idx ++ ) {

					let x = ( rand() - 0.5 ) * tier.tile;
					let z = ( rand() - 0.5 ) * tier.tile;
					if ( tier.clearR > 0 && Math.hypot( x, z ) < tier.clearR ) {

						const a = rand() * TAU;
						const r = tier.clearR + rand() * ( tier.tile * 0.44 - tier.clearR );
						x = Math.cos( a ) * r;
						z = Math.sin( a ) * r;

					}

					const r = tier.minR + rand() * ( tier.maxR - tier.minR );
					fPos[ idx * 4 ] = x;
					fPos[ idx * 4 + 1 ] = 0.004 + ( k % 5 ) * r * 0.04;
					fPos[ idx * 4 + 2 ] = z;
					fPos[ idx * 4 + 3 ] = r;

					fShape[ idx * 4 ] = Math.floor( rand() * 6 ) * ( TAU / 6 ) + ( rand() - 0.5 ) * 0.15;
					fShape[ idx * 4 + 1 ] = ( rand() - 0.5 ) * 0.04;
					fShape[ idx * 4 + 2 ] = ( rand() - 0.5 ) * 0.04;
					fShape[ idx * 4 + 3 ] = tier.tile;

					fCol[ idx * 4 ] = 0.045; // razor-thin sheet edge
					fCol[ idx * 4 + 1 ] = rand();
					fCol[ idx * 4 + 2 ] = 0;
					fCol[ idx * 4 + 3 ] = tier.fine;

				}

			}

			featBuf.geometry.instanceCount = idx;

		} else if ( profile.isQuartz ) {

			// Quartz: clusters of euhedral 6-sided prism tips emerging obliquely out of fractured pockets
			// at coarse (s = -6.5) and fine (s = -7.5) scales, framing the conchoidal floor relief.
			let idx = 0;
			const heroFineQ = [
				{ x: - 0.22, z: - 0.17, r: 0.036, yaw: 0.4, tx: 0.52, tz: 0.22 },
				{ x: 0.21, z: - 0.19, r: 0.040, yaw: 2.3, tx: 0.55, tz: - 0.26 },
				{ x: - 0.04, z: - 0.34, r: 0.034, yaw: 1.2, tx: 0.44, tz: 0.18 },
				{ x: 0.18, z: 0.08, r: 0.028, yaw: 4.1, tx: - 0.46, tz: 0.24 }
			];
			const qTiers = [
				{ clusters: 24, per: 4, tile: 16.0, minR: 0.17, maxR: 0.36, clearR: 1.65, fine: 0 },
				{ clusters: 18, per: 3, tile: 11.0, minR: 0.09, maxR: 0.19, clearR: 0.72, fine: 0 },
				{ clusters: 28, per: 4, tile: 2.3, minR: 0.018, maxR: 0.040, clearR: 0.0, fine: 1 }
			];
			for ( const tier of qTiers ) {

				for ( let c = 0; c < tier.clusters && idx < FEAT_COUNT; c ++ ) {

					const preset = tier.fine && c < heroFineQ.length ? heroFineQ[ c ] : null;
					let cx = preset ? preset.x : ( rand() - 0.5 ) * tier.tile;
					let cz = preset ? preset.z : ( rand() - 0.5 ) * tier.tile;
					if ( ! preset && tier.clearR > 0 && Math.hypot( cx, cz ) < tier.clearR ) {

						const a = rand() * TAU;
						const r = tier.clearR + rand() * ( tier.tile * 0.42 - tier.clearR );
						cx = Math.cos( a ) * r;
						cz = Math.sin( a ) * r;

					} else if ( ! preset && tier.fine && Math.hypot( cx, cz + 0.08 ) < 0.34 ) {

						const a = rand() * TAU;
						const r = 0.38 + rand() * 0.62;
						cx = Math.cos( a ) * r;
						cz = Math.sin( a ) * r - 0.08;

					}

					const baseYaw = preset ? preset.yaw : rand() * TAU;
					for ( let k = 0; k < tier.per && idx < FEAT_COUNT; k ++, idx ++ ) {

						const a = baseYaw + ( k / tier.per ) * TAU + ( rand() - 0.5 ) * 0.6;
						const r = ( preset && k === 0 ) ? preset.r : tier.minR + rand() * ( tier.maxR - tier.minR );
						const off = k === 0 ? 0 : ( 0.7 + rand() * 1.4 ) * r;
						const aspect = 0.85 + rand() * 0.55;
						const tx = ( preset && k === 0 ) ? preset.tx : ( 0.28 + rand() * 0.52 ) * ( rand() < 0.5 ? 1 : - 1 );
						const tz = ( preset && k === 0 ) ? preset.tz : ( 0.20 + rand() * 0.42 ) * ( rand() < 0.5 ? 1 : - 1 );

						fPos[ idx * 4 ] = cx + Math.cos( a ) * off;
						fPos[ idx * 4 + 1 ] = - r * 0.16;
						fPos[ idx * 4 + 2 ] = cz + Math.sin( a ) * off;
						fPos[ idx * 4 + 3 ] = r;

						fShape[ idx * 4 ] = a;
						fShape[ idx * 4 + 1 ] = tx;
						fShape[ idx * 4 + 2 ] = tz;
						fShape[ idx * 4 + 3 ] = tier.tile;

						fCol[ idx * 4 ] = aspect;
						fCol[ idx * 4 + 1 ] = rand();
						fCol[ idx * 4 + 2 ] = 0;
						fCol[ idx * 4 + 3 ] = tier.fine;

					}

				}

			}

			featBuf.geometry.instanceCount = idx;

		} else if ( profile.isSulfur ) {

			// Sulfur: stepped orthorhombic crystal pyramids built from stacked chamfered orthorhombic
			// plates (same crisp multi-instance stack technique that gives leaf's grana sharp SE edges).
			let idx = 0;
			const heroFineS = [
				{ x: - 0.22, z: - 0.16, r: 0.105, yaw: 0.34, tx: 0.24, tz: 0.14 },
				{ x: 0.22, z: - 0.15, r: 0.112, yaw: 1.91, tx: 0.20, tz: - 0.22 },
				{ x: - 0.03, z: - 0.34, r: 0.098, yaw: 0.34, tx: 0.26, tz: 0.12 },
				{ x: 0.17, z: 0.09, r: 0.082, yaw: 1.91, tx: - 0.20, tz: 0.18 },
				{ x: - 0.24, z: 0.07, r: 0.085, yaw: 0.34, tx: 0.18, tz: - 0.18 },
				{ x: 0.04, z: - 0.12, r: 0.056, yaw: 1.91, tx: 0.22, tz: 0.14 }
			];
			const sulfTiers = [
				{ crystals: 40, plates: 4, tile: 16.0, minR: 0.36, maxR: 0.72, clearR: 1.85, fine: 0 },
				{ crystals: 42, plates: 4, tile: 10.0, minR: 0.16, maxR: 0.36, clearR: 0.72, fine: 0 },
				{ crystals: 46, plates: 4, tile: 2.3, minR: 0.044, maxR: 0.102, clearR: 0.0, fine: 1 }
			];
			for ( const tier of sulfTiers ) {

				for ( let c = 0; c < tier.crystals && idx < FEAT_COUNT; c ++ ) {

					const preset = tier.fine && c < heroFineS.length ? heroFineS[ c ] : null;
					let cx = preset ? preset.x : ( rand() - 0.5 ) * tier.tile;
					let cz = preset ? preset.z : ( rand() - 0.5 ) * tier.tile;
					if ( ! preset && tier.clearR > 0 && Math.hypot( cx, cz ) < tier.clearR ) {

						const a = rand() * TAU;
						const r = tier.clearR + rand() * ( tier.tile * 0.42 - tier.clearR );
						cx = Math.cos( a ) * r;
						cz = Math.sin( a ) * r;

					} else if ( ! preset && tier.fine && Math.hypot( cx, cz + 0.08 ) < 0.34 ) {

						const a = rand() * TAU;
						const r = 0.36 + rand() * 0.65;
						cx = Math.cos( a ) * r;
						cz = Math.sin( a ) * r - 0.08;

					}

					const baseR = preset ? preset.r : tier.minR + rand() * ( tier.maxR - tier.minR );
					const yaw = preset ? preset.yaw : Math.floor( rand() * 4 ) * ( TAU / 4 ) + 0.34 + ( rand() - 0.5 ) * 0.12;
					const tiltX = preset ? preset.tx : ( 0.16 + rand() * 0.24 ) * ( rand() < 0.5 ? 1 : - 1 );
					const tiltZ = preset ? preset.tz : ( 0.12 + rand() * 0.20 ) * ( rand() < 0.5 ? 1 : - 1 );
					const cy = Math.cos( yaw ), syaw = Math.sin( yaw );
					const cp = Math.cos( tiltX ), sp = Math.sin( tiltX );
					const cr = Math.cos( tiltZ ), sr = Math.sin( tiltZ );
					const axX = - sr * cy + cr * sp * syaw;
					const axY = cr * cp;
					const axZ = cr * sp * cy + sr * syaw;
					const stepY = baseR * 0.20;
					const driftX = ( rand() - 0.5 ) * baseR * 0.18;
					const driftZ = ( rand() - 0.5 ) * baseR * 0.18;

					for ( let p = 0; p < tier.plates && idx < FEAT_COUNT; p ++, idx ++ ) {

						const shrink = 1.0 - p * 0.20;
						const r = baseR * shrink;
						const px = cx + axX * stepY * p + driftX * p;
						const py = 0.02 * baseR + axY * stepY * p;
						const pz = cz + axZ * stepY * p + driftZ * p;

						fPos[ idx * 4 ] = px;
						fPos[ idx * 4 + 1 ] = py;
						fPos[ idx * 4 + 2 ] = pz;
						fPos[ idx * 4 + 3 ] = r;

						fShape[ idx * 4 ] = yaw;
						fShape[ idx * 4 + 1 ] = tiltX;
						fShape[ idx * 4 + 2 ] = tiltZ;
						fShape[ idx * 4 + 3 ] = tier.tile;

						fCol[ idx * 4 ] = 0.13 + ( p === 0 ? 0.04 : 0.0 ); // crisp flat-topped orthorhombic step plate
						fCol[ idx * 4 + 1 ] = rand();
						fCol[ idx * 4 + 2 ] = 0;
						fCol[ idx * 4 + 3 ] = tier.fine;

					}

				}

			}

			featBuf.geometry.instanceCount = idx;

		} else {

			// Ice, olivine, feldspar, calcite and halite carry their full sculpted SEM relief
			// directly in the floor heightfield with unified side-detector lighting and zero
			// loose floating pillow-blocks.
			featBuf.geometry.instanceCount = 0;

		}

		featBuf.posAttr.needsUpdate = true;
		featBuf.shapeAttr.needsUpdate = true;
		featBuf.colAttr.needsUpdate = true;

		const nPos = fineBuf.pos, nShape = fineBuf.shape, nCol = fineBuf.col;
		const heroAnchors = stackAnchors.filter( a => a.hero );
		for ( let i = 0; i < FINE_COUNT; i ++ ) {

			let x, y, z, scale, tile, aspectY = 0.72;

			if ( profile.isLeaf && stackAnchors.length > 0 && i < 320 ) {

				const anchor = heroAnchors.length > 0 && i < 84
					? heroAnchors[ i % heroAnchors.length ]
					: stackAnchors[ i % stackAnchors.length ];
				const radial = Math.sqrt( rand() ) * anchor.r * 0.84;
				const theta = rand() * TAU;
				let tx = - anchor.axZ, ty = 0, tz = anchor.axX;
				const tLen = Math.hypot( tx, tz );
				if ( tLen > 1e-4 ) {

					tx /= tLen;
					tz /= tLen;

				} else {

					tx = 1;
					tz = 0;

				}

				const bx = anchor.axY * tz - anchor.axZ * ty;
				const by = anchor.axZ * tx - anchor.axX * tz;
				const bz = anchor.axX * ty - anchor.axY * tx;
				const u = Math.cos( theta ) * radial;
				const v = Math.sin( theta ) * radial;
				const lift = anchor.r * 0.18;

				x = anchor.x + tx * u + bx * v + anchor.axX * lift;
				y = Math.max( 0.008, anchor.y + ty * u + by * v + anchor.axY * lift );
				z = anchor.z + tz * u + bz * v + anchor.axZ * lift;
				scale = anchor.fine ? 0.006 + rand() * 0.009 : 0.02 + rand() * 0.032;
				tile = anchor.tile;
				aspectY = 0.65;

			} else if ( profile.isLeaf ) {

				const tight = i >= 410;
				tile = tight ? 1.4 : 8.0;
				x = ( rand() - 0.5 ) * tile;
				z = ( rand() - 0.5 ) * tile;
				scale = tight ? 0.006 + rand() * 0.01 : 0.022 + rand() * 0.036;
				y = 0.006 + scale * 0.45;
				aspectY = 0.62;

			} else if ( profile.isWater ) {

				const tight = i >= 260;
				tile = tight ? 1.1 : 5.5;
				x = ( rand() - 0.5 ) * tile;
				z = ( rand() - 0.5 ) * tile;
				scale = tight ? 0.005 + rand() * 0.009 : 0.014 + rand() * 0.024;
				y = ( rand() - 0.5 ) * ( tight ? 0.08 : 0.24 );
				aspectY = 0.92;

			} else {

				const tight = i >= 260;
				tile = tight ? 1.4 : 8.0;
				x = ( rand() - 0.5 ) * tile;
				z = ( rand() - 0.5 ) * tile;
				scale = tight ? 0.005 + rand() * 0.011 : 0.018 + rand() * 0.032;
				y = 0.004 + scale * 0.45;
				aspectY = profile.isIron ? 0.88 : 0.58;

			}

			nPos[ i * 4 ] = x;
			nPos[ i * 4 + 1 ] = y;
			nPos[ i * 4 + 2 ] = z;
			nPos[ i * 4 + 3 ] = scale;

			nShape[ i * 4 ] = rand() * TAU;
			nShape[ i * 4 + 1 ] = rand();
			nShape[ i * 4 + 2 ] = 2.6 + rand() * 3.2;
			nShape[ i * 4 + 3 ] = tile;

			const ion = profile.isWater && profile.salt > 0.05 && rand() < 0.15 * profile.salt ? 1 : 0;
			nCol[ i * 4 ] = 0.3 + rand() * 0.4;
			nCol[ i * 4 + 1 ] = ion;
			nCol[ i * 4 + 2 ] = aspectY;
			nCol[ i * 4 + 3 ] = 0;

		}

		fineBuf.posAttr.needsUpdate = true;
		fineBuf.shapeAttr.needsUpdate = true;
		fineBuf.colAttr.needsUpdate = true;
		// The same scattered beads on every mineral read as one template; the mineral floors carry
		// their own relief now, so only leaf, water and iron (oxide nodules) keep fine particles.
		fineBuf.geometry.instanceCount = ( profile.isLeaf || profile.isWater ) ? FINE_COUNT : profile.isIron ? 120 : 0;

	}

	return {
		id: 'nanoscale',
		get top() {

			return bounds.top;

		},
		get bottom() {

			return bounds.bottom;

		},
		unitLog: bounds.unitLog,
		group,
		setSite,
		update( frame ) {

			applyFrameUniforms( shared, frame, bounds.top, bounds.bottom, 0.15, bounds.unitLog );

		},
		pick() {

			return null;

		},
		dispose() {

			group.removeFromParent();
			nanoGeo.dispose();
			nanoMat.dispose();
			featBuf.geometry.dispose();
			featMat.dispose();
			fineBuf.geometry.dispose();
			fineMat.dispose();

		}
	};

}

/**
 * Create the four light- and electron-microscope zoom layers (surface, grain,
 * microscope, nanoscale) for Asteria's shrink scene.
 */
export function createLightLayers( { site, plan } = {} ) {

	const layers = [
		createSurfaceLayer(),
		createGrainLayer(),
		createMicroscopeLayer(),
		createNanoscaleLayer()
	];

	if ( site || plan ) {

		for ( const layer of layers ) layer.setSite( site, plan );

	}

	return layers;

}
