// GPU spectral iFFT ocean wave simulation (3 cascades + LEAN slope variance pyramid).
// Adapted from gelatin-ultra-water-native, MIT, Copyright (c) 2026 Humpalumps
// and Gelatin ocean-ifft.mjs, MIT, Copyright (c) 2026 Ian Cadle / Gelatin Contributors.
import * as THREE from 'three/webgpu';
import {
	Fn, If, cos, float, globalId, localId, sin, storage, storageTexture, uint, uniform, uvec2,
	vec2, vec4, wgslFn, workgroupArray, workgroupBarrier, workgroupId
} from 'three/tsl';

export const OCEAN_GRID_SIZE = 128;
export const OCEAN_LOG2_SIZE = 7;
export const OCEAN_MAX_MIP = OCEAN_LOG2_SIZE;
export const OCEAN_CASCADES = 3;
// Non-commensurate tile sizes span 439 m macro swells down to 5.7 cm capillary
// ripples without harmonic alignment or periodic striping.
export const CASCADE_LENGTHS = Object.freeze( [ 439, 53, 7.3 ] );
export const CASCADE_CUTS = Object.freeze( [
	( 2 * Math.PI / CASCADE_LENGTHS[ 1 ] ) * 5,
	( 2 * Math.PI / CASCADE_LENGTHS[ 2 ] ) * 5
] );
export const GRAVITY = 9.81;
export const SURFACE_TENSION = 7.4e-5;
export const LOOP_SECONDS = 300;
export const BEER_LAMBERT_ABSORPTION = Object.freeze( [ 0.45, 0.135, 0.058 ] );

// Classic JONSWAP peak frequency and Phillips-scale alpha from wind speed (m/s) and fetch (km).
export function jonswapParams( windSpeed, fetchKm ) {

	const fetch = Math.max( 0.1, fetchKm ) * 1000;
	const u = Math.max( 0.5, windSpeed );
	return {
		alpha: 0.076 * Math.pow( ( GRAVITY * fetch ) / ( u * u ), - 0.22 ),
		peakOmega: 22 * Math.pow( ( u * fetch ) / ( GRAVITY * GRAVITY ), - 0.33 )
	};

}

// Gravity-capillary dispersion relation omega(k) in rad/s.
export function dispersionOmega( k ) {

	const kk = Math.max( 0, k );
	return Math.sqrt( GRAVITY * kk + SURFACE_TENSION * kk * kk * kk );

}

// JONSWAP spectral density S(omega) matching the GPU initial-spectrum kernel.
export function jonswapSpectrum( w, scale, alpha, peakOmega, gamma = 3.3 ) {

	if ( w <= 1e-4 || scale <= 0 ) return 0;
	const sigma = w <= peakOmega ? 0.07 : 0.09;
	const diff = w - peakOmega;
	const r = Math.exp( - ( diff * diff ) / ( 2 * sigma * sigma * peakOmega * peakOmega ) );
	const iw = 1 / w;
	const q = peakOmega * iw;
	return scale * alpha * GRAVITY * GRAVITY * ( iw ** 5 ) * Math.exp( - 1.25 * ( q ** 4 ) ) * Math.pow( gamma, r );

}

// Polynomial normalisation for cosine-2s directional wave spreading.
export function directionalNormalisation( s ) {

	const s2 = s * s, s3 = s2 * s, s4 = s3 * s;
	if ( s < 5 ) return - 0.000564 * s4 + 0.00776 * s3 - 0.044 * s2 + 0.192 * s + 0.163;
	return - 4.80e-8 * s4 + 1.07e-5 * s3 - 9.53e-4 * s2 + 5.90e-2 * s + 3.93e-1;

}

export function directionalSpread( theta, w, angle, peakOmega, spreadBlend = 0.85, swell = 0.25 ) {

	const x = Math.max( w / Math.max( peakOmega, 1e-4 ), 1e-6 );
	let s = x > 1 ? 9.77 * Math.pow( x, - 2.5 ) : 6.97 * Math.pow( x, 5 );
	s += 16 * Math.tanh( Math.min( x, 20 ) ) * swell * swell;
	const t = theta - angle;
	const ct = Math.cos( t );
	const ch = Math.max( Math.abs( Math.cos( 0.5 * t ) ), 1e-7 );
	const cosine2s = directionalNormalisation( s ) * Math.pow( ch, 2 * s );
	const basic = ( 2 / Math.PI ) * ct * ct;
	return basic + ( cosine2s - basic ) * spreadBlend;

}

// 7-bit reversal for radix-2 128-point DIT iFFT (0..127 -> 0..127).
export function bitReverse7( x ) {

	let r = 0;
	for ( let b = 0; b < 7; b ++ ) r = ( r << 1 ) | ( ( x >> b ) & 1 );
	return r;

}

// Cox-Munk (1954) total ocean slope variance sigma^2 = 0.003 + 0.00512 * U_10,
// combined with LEAN sub-pixel slope variance and Kaplanyan geometric AA variance.
export function coxMunkAlpha( windSpeed, resolvedTotalVariance, leanVarianceSum, geoVariance = 0, baseRoughness = 0.018 ) {

	const targetVar = 0.003 + 0.00512 * Math.max( 0, windSpeed );
	const unresolved = Math.max( targetVar - Math.max( 0, resolvedTotalVariance ), 0 );
	const alpha2 = Math.min( 0.48, Math.max( 1e-5, baseRoughness * baseRoughness + unresolved + Math.max( 0, leanVarianceSum ) + Math.max( 0, geoVariance ) ) );
	return Math.sqrt( alpha2 );

}

// Per-channel Beer-Lambert transmittance T = exp( -sigma * opticalPath ).
export function beerLambertTransmittance( opticalPath, absorption = BEER_LAMBERT_ABSORPTION ) {

	const d = Math.max( 0, opticalPath );
	return [
		Math.exp( - absorption[ 0 ] * d ),
		Math.exp( - absorption[ 1 ] * d ),
		Math.exp( - absorption[ 2 ] * d )
	];

}

// Depth-error rejection test for screen-space Snell refraction: rejects foreground
// geometry in front of the water plane as well as large depth discontinuities.
export function refractionDepthWeight( waterViewZ, sceneViewZ, hitViewZ, thick ) {

	if ( ! Number.isFinite( hitViewZ ) || hitViewZ <= waterViewZ + 0.02 ) return 0;
	const smooth = ( a, b, x ) => {

		const t = Math.max( 0, Math.min( 1, ( x - a ) / ( b - a ) ) );
		return t * t * ( 3 - 2 * t );

	};

	const behind = smooth( 0.02, 0.14, hitViewZ - waterViewZ );
	const spread = Math.max( thick, 0.5 );
	const err = Math.abs( hitViewZ - sceneViewZ );
	const agree = 1 - smooth( 0.15 + 0.25 * spread, 0.60 + 0.85 * spread, err );
	return behind * agree;

}

const N = OCEAN_GRID_SIZE;
const HALF_N = N >> 1;
const TWO_PI = Math.PI * 2;

const oceanDispOmega = wgslFn( `
fn oceanDispOmega( k: f32 ) -> f32 {
	return sqrt( ${ GRAVITY.toFixed( 2 ) } * k + ${ SURFACE_TENSION.toExponential() } * k * k * k );
}
` );

const oceanPcg2d = wgslFn( `
fn oceanPcg2d( vIn: vec2u ) -> vec2u {
	var v = vIn * 1664525u + 1013904223u;
	v.x += v.y * 1664525u;
	v.y += v.x * 1664525u;
	v = v ^ ( v >> vec2u( 16u ) );
	v.x += v.y * 1664525u;
	v.y += v.x * 1664525u;
	v = v ^ ( v >> vec2u( 16u ) );
	return v;
}
` );

const oceanGauss = wgslFn( `
fn oceanGauss( id: vec2u, c: u32, seed: u32 ) -> vec2f {
	let h = oceanPcg2d( id + vec2u( c * 7919u, c * 104729u ) + vec2u( seed ) );
	let u1 = clamp( ( f32( h.x ) + 1.0 ) / 4294967296.0, 1e-30, 1.0 );
	let u2 = f32( h.y ) / 4294967296.0;
	let r = sqrt( max( -2.0 * log( u1 ), 0.0 ) );
	return r * vec2f( cos( ${ TWO_PI } * u2 ), sin( ${ TWO_PI } * u2 ) );
}
`, [ oceanPcg2d ] );

const oceanJonswap = wgslFn( `
fn oceanJonswap( w: f32, a: vec4f, b: vec4f ) -> f32 {
	let wp = max( b.y, 1e-4 );
	let sigma = select( 0.09, 0.07, w <= wp );
	let diff = w - wp;
	let r = exp( -( diff * diff ) / max( 2.0 * sigma * sigma * wp * wp, 1e-6 ) );
	let iw = 1.0 / max( w, 1e-4 );
	let q = wp * iw;
	let iw2 = iw * iw;
	let q2 = q * q;
	return max( a.x * b.x * ${ ( GRAVITY * GRAVITY ).toFixed( 4 ) } * ( iw2 * iw2 * iw ) * exp( -1.25 * q2 * q2 ) * pow( max( b.z, 1e-5 ), r ), 0.0 );
}
` );

const oceanDirSpread = wgslFn( `
fn oceanDirSpread( theta: f32, w: f32, a: vec4f, b: vec4f ) -> f32 {
	let x = max( w / max( b.y, 1e-4 ), 1e-6 );
	var s = select( 6.97 * pow( x, 5.0 ), 9.77 * pow( x, -2.5 ), x > 1.0 );
	s += 16.0 * tanh( min( x, 20.0 ) ) * a.w * a.w;
	let s2 = s * s;
	let s3 = s2 * s;
	let s4 = s3 * s;
	var norm = -4.80e-08 * s4 + 1.07e-05 * s3 - 9.53e-04 * s2 + 5.90e-02 * s + 3.93e-01;
	if ( s < 5.0 ) {
		norm = -0.000564 * s4 + 0.00776 * s3 - 0.044 * s2 + 0.192 * s + 0.163;
	}
	let t = theta - a.y;
	let ct = cos( t );
	let ch = max( abs( cos( 0.5 * t ) ), 1e-7 );
	let c2s = norm * pow( ch, 2.0 * s );
	return mix( ( 2.0 / ${ Math.PI } ) * ct * ct, c2s, a.z );
}
` );

const oceanEvalH0 = wgslFn( `
fn oceanEvalH0( id: vec2u, c: u32, seed: u32, specA0: vec4f, specA1: vec4f, specB0: vec4f, specB1: vec4f, lengths: vec4f, cuts: vec4f ) -> vec2f {
	var L = lengths.x;
	if ( c == 1u ) { L = lengths.y; }
	else if ( c == 2u ) { L = lengths.z; }
	let dk = ${ TWO_PI } / L;
	let k = ( vec2f( id ) - vec2f( ${ HALF_N.toFixed( 1 ) } ) ) * dk;
	let kl = length( k );
	var lo = 1e-4;
	if ( c == 1u ) { lo = cuts.x; }
	else if ( c == 2u ) { lo = cuts.y; }
	var hi = 1e4;
	if ( c == 0u ) { hi = cuts.x; }
	else if ( c == 1u ) { hi = cuts.y; }
	if ( kl < lo || kl > hi ) { return vec2f( 0.0 ); }
	let w = oceanDispOmega( kl );
	let dwdk = ( ${ GRAVITY.toFixed( 2 ) } + 3.0 * ${ SURFACE_TENSION.toExponential() } * kl * kl ) / max( 2.0 * w, 1e-4 );
	let theta = atan2( k.y, k.x );
	var S = 0.0;
	if ( specA0.x > 0.0 ) {
		let fade = select( specB0.w, cuts.z, c == 2u );
		S += oceanJonswap( w, specA0, specB0 ) * oceanDirSpread( theta, w, specA0, specB0 ) * exp( -fade * fade * kl * kl );
	}
	if ( specA1.x > 0.0 ) {
		let fade = select( specB1.w, cuts.z, c == 2u );
		S += oceanJonswap( w, specA1, specB1 ) * oceanDirSpread( theta, w, specA1, specB1 ) * exp( -fade * fade * kl * kl );
	}
	return oceanGauss( id, c, seed ) * sqrt( max( 2.0 * S * dwdk / max( kl, 1e-5 ) * dk * dk, 0.0 ) );
}
`, [ oceanDispOmega, oceanGauss, oceanJonswap, oceanDirSpread ] );

const oceanH0Pair = wgslFn( `
fn oceanH0Pair( ix: u32, iy: u32, c: u32, seed: u32, specA0: vec4f, specA1: vec4f, specB0: vec4f, specB1: vec4f, lengths: vec4f, cuts: vec4f ) -> vec4f {
	let id = vec2u( ix, iy );
	let mask = ${ N - 1 }u;
	let negId = vec2u( ( ${ N }u - ix ) & mask, ( ${ N }u - iy ) & mask );
	let a = oceanEvalH0( id, c, seed, specA0, specA1, specB0, specB1, lengths, cuts );
	let b = oceanEvalH0( negId, c, seed, specA0, specA1, specB0, specB1, lengths, cuts );
	return vec4f( a.x, a.y, b.x, -b.y );
}
`, [ oceanEvalH0 ] );

const oceanEvolveH = wgslFn( `
fn oceanEvolveH( x: u32, y: u32, c: u32, h0: vec4f, lengths: vec4f, time: f32 ) -> vec4f {
	var L = lengths.x;
	if ( c == 1u ) { L = lengths.y; }
	else if ( c == 2u ) { L = lengths.z; }
	let k = ( vec2f( f32( x ), f32( y ) ) - vec2f( ${ HALF_N.toFixed( 1 ) } ) ) * ( ${ TWO_PI } / L );
	let kl = length( k );
	let W0 = ${ TWO_PI / LOOP_SECONDS };
	let ph = ${ TWO_PI } * fract( floor( oceanDispOmega( kl ) / W0 ) * ( time / ${ LOOP_SECONDS.toFixed( 1 ) } ) );
	let e = vec2f( cos( ph ), sin( ph ) );
	let h = vec2f( h0.x * e.x - h0.y * e.y + h0.z * e.x + h0.w * e.y,
	               h0.x * e.y + h0.y * e.x + h0.w * e.x - h0.z * e.y );
	return vec4f( h.x, h.y, k.x, k.y );
}
`, [ oceanDispOmega ] );

const oceanPackA = wgslFn( `
fn oceanPackA( hk: vec4f ) -> vec4f {
	let h = hk.xy;
	let k = hk.zw;
	let kl = length( k );
	let ik = select( 0.0, 1.0 / kl, kl > 1e-6 );
	let ih = vec2f( -h.y, h.x );
	let dx = ih * ( k.x * ik );
	let dz = ih * ( k.y * ik );
	let dxdz = -h * ( k.x * k.y * ik );
	return vec4f( dx.x - dz.y, dx.y + dz.x, h.x - dxdz.y, h.y + dxdz.x );
}
` );

const oceanPackB = wgslFn( `
fn oceanPackB( hk: vec4f ) -> vec4f {
	let h = hk.xy;
	let k = hk.zw;
	let kl = length( k );
	let ik = select( 0.0, 1.0 / kl, kl > 1e-6 );
	let ih = vec2f( -h.y, h.x );
	let dydx = ih * k.x;
	let dydz = ih * k.y;
	let dxdx = -h * ( k.x * k.x * ik );
	let dzdz = -h * ( k.y * k.y * ik );
	return vec4f( dydx.x - dydz.y, dydx.y + dydz.x, dxdx.x - dzdz.y, dxdx.y + dzdz.x );
}
` );

const oceanBitRev7 = wgslFn( `
fn oceanBitRev7( x: u32 ) -> u32 {
	return reverseBits( x ) >> ${ 32 - OCEAN_LOG2_SIZE }u;
}
` );

const oceanRotatePair = wgslFn( `
fn oceanRotatePair( w: vec2f, v: vec4f ) -> vec4f {
	return vec4f(
		w.x * v.x - w.y * v.y,
		w.x * v.y + w.y * v.x,
		w.x * v.z - w.y * v.w,
		w.x * v.w + w.y * v.z
	);
}
` );

const oceanMidIndex = wgslFn( `
fn oceanMidIndex( x: u32, y: u32, c: u32 ) -> u32 {
	let tile = ( y >> 4u ) * ${ N >> 4 }u + ( x >> 4u );
	return c * ${ N * N }u + tile * 256u + ( y & 15u ) * 16u + ( x & 15u );
}
` );

const oceanAssembleDisp = wgslFn( `
fn oceanAssembleDisp( x: u32, y: u32, raw0: vec4f, raw1: vec4f, prevTurb: f32, stepParams: vec4f ) -> vec4f {
	let sgn = select( -1.0, 1.0, ( ( x + y ) & 1u ) == 0u );
	let a = raw0 * sgn;
	let b = raw1 * sgn;
	let lam = stepParams.y;
	let dxx = lam * b.z;
	let dzz = lam * b.w;
	let dxz = lam * a.w;
	let jac = ( 1.0 + dxx ) * ( 1.0 + dzz ) - dxz * dxz;
	let turb = clamp( min( jac, prevTurb + stepParams.z * stepParams.w / max( jac, 0.5 ) ), -2.0, 2.0 );
	return vec4f( lam * a.x, a.z, lam * a.y, turb );
}
` );

const oceanAssembleSlope = wgslFn( `
fn oceanAssembleSlope( x: u32, y: u32, raw1: vec4f, lam: f32 ) -> vec4f {
	let sgn = select( -1.0, 1.0, ( ( x + y ) & 1u ) == 0u );
	let b = raw1 * sgn;
	let slope = b.xy / max( vec2f( 1.0 + lam * b.z, 1.0 + lam * b.w ), vec2f( 0.2 ) );
	return vec4f( slope.x, slope.y, slope.x * slope.x, slope.y * slope.y );
}
` );

// Create a non-merged StorageTextureNode pinned to one mip level and array layer.
function slopeMipTarget( tex, level, layer ) {

	const node = storageTexture( tex ).setMipLevel( level );
	node._mergeable = false;
	return node.depth( layer );

}

export function createOceanWaves( seed = 1337 ) {

	const total = OCEAN_CASCADES * N * N;
	const h0Attr = new THREE.StorageBufferAttribute( new Float32Array( total * 4 ), 4 );
	const mid0Attr = new THREE.StorageBufferAttribute( new Float32Array( total * 4 ), 4 );
	const mid1Attr = new THREE.StorageBufferAttribute( new Float32Array( total * 4 ), 4 );
	const slope0Attr = new THREE.StorageBufferAttribute( new Float32Array( total * 4 ), 4 );
	const mip4Attr = new THREE.StorageBufferAttribute( new Float32Array( OCEAN_CASCADES * 8 * 8 * 4 ), 4 );
	const turbInit = new Float32Array( total );
	turbInit.fill( 1 );
	const turbAttr = new THREE.StorageBufferAttribute( turbInit, 1 );

	const h0Write = storage( h0Attr, 'vec4', total );
	const h0Read = storage( h0Attr, 'vec4', total ).toReadOnly();
	const mid0Write = storage( mid0Attr, 'vec4', total );
	const mid0Read = storage( mid0Attr, 'vec4', total ).toReadOnly();
	const mid1Write = storage( mid1Attr, 'vec4', total );
	const mid1Read = storage( mid1Attr, 'vec4', total ).toReadOnly();
	const slope0Write = storage( slope0Attr, 'vec4', total );
	const slope0Read = storage( slope0Attr, 'vec4', total ).toReadOnly();
	const mip4Write = storage( mip4Attr, 'vec4', OCEAN_CASCADES * 64 );
	const mip4Read = storage( mip4Attr, 'vec4', OCEAN_CASCADES * 64 ).toReadOnly();
	const turbBuf = storage( turbAttr, 'float', total );

	// Displacement texture needs only mip 0 (fits in L2 cache; cascades fade by range).
	const dispTex = new THREE.StorageArrayTexture( N, N, OCEAN_CASCADES );
	dispTex.type = THREE.HalfFloatType;
	dispTex.wrapS = dispTex.wrapT = THREE.RepeatWrapping;
	dispTex.minFilter = THREE.LinearFilter;
	dispTex.magFilter = THREE.LinearFilter;
	dispTex.generateMipmaps = false;
	dispTex.mipmapsAutoUpdate = false;
	dispTex.name = 'Ocean displacement';

	// LEAN slope texture allocates all 8 mip levels (128..1); our compute pyramid
	// fills mips 1..7 inside the same GPUComputePassEncoder with zero render passes.
	const slopeTex = new THREE.StorageArrayTexture( N, N, OCEAN_CASCADES );
	slopeTex.type = THREE.HalfFloatType;
	slopeTex.wrapS = slopeTex.wrapT = THREE.RepeatWrapping;
	slopeTex.minFilter = THREE.LinearMipmapLinearFilter;
	slopeTex.magFilter = THREE.LinearFilter;
	slopeTex.anisotropy = 4;
	slopeTex.generateMipmaps = true;
	slopeTex.mipmapsAutoUpdate = false;
	slopeTex.name = 'Ocean LEAN slopes';

	const rng = ( ( seed >>> 0 ) * 1664525 + 1013904223 ) >>> 0;
	const windAngle = ( rng / 4294967296 ) * TWO_PI;
	const swellAngle = windAngle - 1.05;
	const windSpec = jonswapParams( 9.5, 180 );
	const swellSpec = jonswapParams( 7.6, 850 );

	const uSpecA0 = uniform( new THREE.Vector4( 1.0, windAngle, 0.85, 0.25 ) );
	const uSpecA1 = uniform( new THREE.Vector4( 0.54, swellAngle, 1.0, 0.55 ) );
	const uSpecB0 = uniform( new THREE.Vector4( windSpec.alpha, windSpec.peakOmega, 3.3, 0.04 ) );
	const uSpecB1 = uniform( new THREE.Vector4( swellSpec.alpha, swellSpec.peakOmega, 3.3, 0.04 ) );
	const uLengths = uniform( new THREE.Vector4( CASCADE_LENGTHS[ 0 ], CASCADE_LENGTHS[ 1 ], CASCADE_LENGTHS[ 2 ], 0 ) );
	const uCuts = uniform( new THREE.Vector4( CASCADE_CUTS[ 0 ], CASCADE_CUTS[ 1 ], 0.045, 0 ) );
	const uSeed = uniform( ( seed >>> 0 ) || 1337, 'uint' );
	// x = time (s), y = choppiness lambda, z = dt (s), w = foam recovery rate
	const uStep = uniform( new THREE.Vector4( 0, 0.80, 0.016, 0.72 ) );

	// Compute node 1: initial JONSWAP + directional spreading h0(k) spectrum (runs once).
	const initH0 = Fn( () => {

		const ix = globalId.x;
		const iy = globalId.y;
		const c = globalId.z;
		const idx = c.mul( uint( N ) ).add( iy ).mul( uint( N ) ).add( ix );
		const pair = oceanH0Pair( {
			ix, iy, c, seed: uSeed,
			specA0: uSpecA0, specA1: uSpecA1, specB0: uSpecB0, specB1: uSpecB1,
			lengths: uLengths, cuts: uCuts
		} );
		h0Write.element( idx ).assign( pair );

	} )().compute( [ N / 8, N / 8, OCEAN_CASCADES ], [ 8, 8, 1 ] ).setName( 'Ocean h0 spectrum' );

	// Compute node 2: fused time evolution + horizontal 128-pt radix-2 shared-SRAM iFFT.
	const fftHorizontal = Fn( () => {

		const sm0 = workgroupArray( 'vec4', N );
		const sm1 = workgroupArray( 'vec4', N );
		const tid = localId.x;
		const y = workgroupId.y;
		const c = workgroupId.z;
		const rowBase = c.mul( uint( N ) ).add( y ).mul( uint( N ) ).toVar();
		const time = uStep.x;

		const x0 = tid;
		const x1 = tid.add( uint( HALF_N ) );
		const hk0 = oceanEvolveH( { x: x0, y, c, h0: h0Read.element( rowBase.add( x0 ) ), lengths: uLengths, time } ).toVar();
		const hk1 = oceanEvolveH( { x: x1, y, c, h0: h0Read.element( rowBase.add( x1 ) ), lengths: uLengths, time } ).toVar();
		const r0 = oceanBitRev7( { x: x0 } ).toVar();
		const r1 = oceanBitRev7( { x: x1 } ).toVar();
		sm0.element( r0 ).assign( oceanPackA( { hk: hk0 } ) );
		sm1.element( r0 ).assign( oceanPackB( { hk: hk0 } ) );
		sm0.element( r1 ).assign( oceanPackA( { hk: hk1 } ) );
		sm1.element( r1 ).assign( oceanPackB( { hk: hk1 } ) );

		for ( let s = 0; s < OCEAN_LOG2_SIZE; s ++ ) {

			workgroupBarrier();
			const half = 1 << s;
			const k = tid.bitAnd( uint( half - 1 ) ).toVar();
			const evenIdx = tid.shiftRight( uint( s ) ).shiftLeft( uint( s + 1 ) ).add( k ).toVar();
			const oddIdx = evenIdx.add( uint( half ) ).toVar();

			const e0 = sm0.element( evenIdx ).toVar();
			const e1 = sm1.element( evenIdx ).toVar();
			let o0, o1;
			if ( s === 0 ) {

				o0 = sm0.element( oddIdx ).toVar();
				o1 = sm1.element( oddIdx ).toVar();

			} else {

				const ang = k.toFloat().mul( Math.PI / half ).toVar();
				const tw = vec2( cos( ang ), sin( ang ) ).toVar();
				o0 = oceanRotatePair( { w: tw, v: sm0.element( oddIdx ) } ).toVar();
				o1 = oceanRotatePair( { w: tw, v: sm1.element( oddIdx ) } ).toVar();

			}

			if ( s === OCEAN_LOG2_SIZE - 1 ) {

				const idxE = oceanMidIndex( { x: evenIdx, y, c } );
				const idxO = oceanMidIndex( { x: oddIdx, y, c } );
				mid0Write.element( idxE ).assign( e0.add( o0 ) );
				mid1Write.element( idxE ).assign( e1.add( o1 ) );
				mid0Write.element( idxO ).assign( e0.sub( o0 ) );
				mid1Write.element( idxO ).assign( e1.sub( o1 ) );

			} else {

				sm0.element( evenIdx ).assign( e0.add( o0 ) );
				sm0.element( oddIdx ).assign( e0.sub( o0 ) );
				sm1.element( evenIdx ).assign( e1.add( o1 ) );
				sm1.element( oddIdx ).assign( e1.sub( o1 ) );

			}

		}

	} )().compute( [ 1, N, OCEAN_CASCADES ], [ HALF_N, 1, 1 ] ).setName( 'Ocean iFFT horizontal' );

	// Compute node 3: vertical 128-pt radix-2 shared-SRAM iFFT + displacement/Jacobian/LEAN assembly.
	const fftVertical = Fn( () => {

		const sm0 = workgroupArray( 'vec4', N );
		const sm1 = workgroupArray( 'vec4', N );
		const tid = localId.x;
		const x = workgroupId.x;
		const c = workgroupId.z;

		const y0 = tid;
		const y1 = tid.add( uint( HALF_N ) );
		const idx0 = oceanMidIndex( { x, y: y0, c } ).toVar();
		const idx1 = oceanMidIndex( { x, y: y1, c } ).toVar();
		const r0 = oceanBitRev7( { x: y0 } ).toVar();
		const r1 = oceanBitRev7( { x: y1 } ).toVar();
		sm0.element( r0 ).assign( mid0Read.element( idx0 ) );
		sm1.element( r0 ).assign( mid1Read.element( idx0 ) );
		sm0.element( r1 ).assign( mid0Read.element( idx1 ) );
		sm1.element( r1 ).assign( mid1Read.element( idx1 ) );

		for ( let s = 0; s < OCEAN_LOG2_SIZE; s ++ ) {

			workgroupBarrier();
			const half = 1 << s;
			const k = tid.bitAnd( uint( half - 1 ) ).toVar();
			const evenIdx = tid.shiftRight( uint( s ) ).shiftLeft( uint( s + 1 ) ).add( k ).toVar();
			const oddIdx = evenIdx.add( uint( half ) ).toVar();

			const e0 = sm0.element( evenIdx ).toVar();
			const e1 = sm1.element( evenIdx ).toVar();
			let o0, o1;
			if ( s === 0 ) {

				o0 = sm0.element( oddIdx ).toVar();
				o1 = sm1.element( oddIdx ).toVar();

			} else {

				const ang = k.toFloat().mul( Math.PI / half ).toVar();
				const tw = vec2( cos( ang ), sin( ang ) ).toVar();
				o0 = oceanRotatePair( { w: tw, v: sm0.element( oddIdx ) } ).toVar();
				o1 = oceanRotatePair( { w: tw, v: sm1.element( oddIdx ) } ).toVar();

			}

			if ( s === OCEAN_LOG2_SIZE - 1 ) {

				const dispStore = storageTexture( dispTex ).depth( c );
				const slopeStore = slopeMipTarget( slopeTex, 0, c );
				const colBase = c.mul( uint( N ) ).add( x ).mul( uint( N ) ).toVar();
				const layerBase = c.mul( uint( N * N ) ).toVar();

				for ( const [ py, raw0, raw1 ] of [ [ evenIdx, e0.add( o0 ), e1.add( o1 ) ], [ oddIdx, e0.sub( o0 ), e1.sub( o1 ) ] ] ) {

					const tIdx = colBase.add( py ).toVar();
					const prev = turbBuf.element( tIdx ).toVar();
					const disp = oceanAssembleDisp( { x, y: py, raw0, raw1, prevTurb: prev, stepParams: uStep } ).toVar();
					const slp = oceanAssembleSlope( { x, y: py, raw1, lam: uStep.y } ).toVar();
					turbBuf.element( tIdx ).assign( disp.w );
					dispStore.store( uvec2( x, py ), disp );
					slopeStore.store( uvec2( x, py ), slp );
					slope0Write.element( layerBase.add( py.mul( uint( N ) ) ).add( x ) ).assign( slp );

				}

			} else {

				sm0.element( evenIdx ).assign( e0.add( o0 ) );
				sm0.element( oddIdx ).assign( e0.sub( o0 ) );
				sm1.element( evenIdx ).assign( e1.add( o1 ) );
				sm1.element( oddIdx ).assign( e1.sub( o1 ) );

			}

		}

	} )().compute( [ N, 1, OCEAN_CASCADES ], [ HALF_N, 1, 1 ] ).setName( 'Ocean iFFT vertical' );

	// Compute LEAN mip pyramid pass A: downsample 128 -> 64, 32, 16, 8 in shared SRAM.
	const mipSlopeHi = Fn( () => {

		const sh0 = workgroupArray( 'vec4', 256 );
		const sh1 = workgroupArray( 'vec4', 64 );
		const sh2 = workgroupArray( 'vec4', 16 );
		const lx = localId.x;
		const ly = localId.y;
		const wx = workgroupId.x;
		const wy = workgroupId.y;
		const c = workgroupId.z;
		const base = c.mul( uint( N * N ) ).toVar();

		const x1 = wx.mul( uint( 16 ) ).add( lx ).toVar();
		const y1 = wy.mul( uint( 16 ) ).add( ly ).toVar();
		const sx = x1.shiftLeft( uint( 1 ) ).toVar();
		const sy = y1.shiftLeft( uint( 1 ) ).toVar();
		const r0 = base.add( sy.mul( uint( N ) ) ).add( sx ).toVar();
		const r1 = r0.add( uint( N ) ).toVar();
		const v1 = slope0Read.element( r0 )
			.add( slope0Read.element( r0.add( uint( 1 ) ) ) )
			.add( slope0Read.element( r1 ) )
			.add( slope0Read.element( r1.add( uint( 1 ) ) ) )
			.mul( 0.25 ).toVar();
		slopeMipTarget( slopeTex, 1, c ).store( uvec2( x1, y1 ), v1 );
		sh0.element( ly.mul( uint( 16 ) ).add( lx ) ).assign( v1 );
		workgroupBarrier();

		If( lx.lessThan( uint( 8 ) ).and( ly.lessThan( uint( 8 ) ) ), () => {

			const i0 = ly.shiftLeft( uint( 5 ) ).add( lx.shiftLeft( uint( 1 ) ) ).toVar();
			const v2 = sh0.element( i0 )
				.add( sh0.element( i0.add( uint( 1 ) ) ) )
				.add( sh0.element( i0.add( uint( 16 ) ) ) )
				.add( sh0.element( i0.add( uint( 17 ) ) ) )
				.mul( 0.25 ).toVar();
			slopeMipTarget( slopeTex, 2, c ).store( uvec2( wx.mul( uint( 8 ) ).add( lx ), wy.mul( uint( 8 ) ).add( ly ) ), v2 );
			sh1.element( ly.mul( uint( 8 ) ).add( lx ) ).assign( v2 );

		} );
		workgroupBarrier();

		If( lx.lessThan( uint( 4 ) ).and( ly.lessThan( uint( 4 ) ) ), () => {

			const i0 = ly.shiftLeft( uint( 4 ) ).add( lx.shiftLeft( uint( 1 ) ) ).toVar();
			const v3 = sh1.element( i0 )
				.add( sh1.element( i0.add( uint( 1 ) ) ) )
				.add( sh1.element( i0.add( uint( 8 ) ) ) )
				.add( sh1.element( i0.add( uint( 9 ) ) ) )
				.mul( 0.25 ).toVar();
			slopeMipTarget( slopeTex, 3, c ).store( uvec2( wx.mul( uint( 4 ) ).add( lx ), wy.mul( uint( 4 ) ).add( ly ) ), v3 );
			sh2.element( ly.mul( uint( 4 ) ).add( lx ) ).assign( v3 );

		} );
		workgroupBarrier();

		If( lx.lessThan( uint( 2 ) ).and( ly.lessThan( uint( 2 ) ) ), () => {

			const i0 = ly.shiftLeft( uint( 3 ) ).add( lx.shiftLeft( uint( 1 ) ) ).toVar();
			const v4 = sh2.element( i0 )
				.add( sh2.element( i0.add( uint( 1 ) ) ) )
				.add( sh2.element( i0.add( uint( 4 ) ) ) )
				.add( sh2.element( i0.add( uint( 5 ) ) ) )
				.mul( 0.25 ).toVar();
			const x4 = wx.mul( uint( 2 ) ).add( lx ).toVar();
			const y4 = wy.mul( uint( 2 ) ).add( ly ).toVar();
			slopeMipTarget( slopeTex, 4, c ).store( uvec2( x4, y4 ), v4 );
			mip4Write.element( c.mul( uint( 64 ) ).add( y4.mul( uint( 8 ) ) ).add( x4 ) ).assign( v4 );

		} );

	} )().compute( [ N / 32, N / 32, OCEAN_CASCADES ], [ 16, 16, 1 ] ).setName( 'Ocean LEAN mips 1..4' );

	// Compute LEAN mip pyramid pass B: downsample 8 -> 4, 2, 1 in 3 workgroups total.
	const mipSlopeLo = Fn( () => {

		const sh0 = workgroupArray( 'vec4', 16 );
		const sh1 = workgroupArray( 'vec4', 4 );
		const lx = localId.x;
		const ly = localId.y;
		const c = workgroupId.z;
		const base = c.mul( uint( 64 ) ).toVar();

		const sx = lx.shiftLeft( uint( 1 ) ).toVar();
		const sy = ly.shiftLeft( uint( 1 ) ).toVar();
		const r0 = base.add( sy.mul( uint( 8 ) ) ).add( sx ).toVar();
		const r1 = r0.add( uint( 8 ) ).toVar();
		const v5 = mip4Read.element( r0 )
			.add( mip4Read.element( r0.add( uint( 1 ) ) ) )
			.add( mip4Read.element( r1 ) )
			.add( mip4Read.element( r1.add( uint( 1 ) ) ) )
			.mul( 0.25 ).toVar();
		slopeMipTarget( slopeTex, 5, c ).store( uvec2( lx, ly ), v5 );
		sh0.element( ly.mul( uint( 4 ) ).add( lx ) ).assign( v5 );
		workgroupBarrier();

		If( lx.lessThan( uint( 2 ) ).and( ly.lessThan( uint( 2 ) ) ), () => {

			const i0 = ly.shiftLeft( uint( 3 ) ).add( lx.shiftLeft( uint( 1 ) ) ).toVar();
			const v6 = sh0.element( i0 )
				.add( sh0.element( i0.add( uint( 1 ) ) ) )
				.add( sh0.element( i0.add( uint( 4 ) ) ) )
				.add( sh0.element( i0.add( uint( 5 ) ) ) )
				.mul( 0.25 ).toVar();
			slopeMipTarget( slopeTex, 6, c ).store( uvec2( lx, ly ), v6 );
			sh1.element( ly.mul( uint( 2 ) ).add( lx ) ).assign( v6 );

		} );
		workgroupBarrier();

		If( lx.equal( uint( 0 ) ).and( ly.equal( uint( 0 ) ) ), () => {

			const v7 = sh1.element( uint( 0 ) )
				.add( sh1.element( uint( 1 ) ) )
				.add( sh1.element( uint( 2 ) ) )
				.add( sh1.element( uint( 3 ) ) )
				.mul( 0.25 );
			slopeMipTarget( slopeTex, 7, c ).store( uvec2( uint( 0 ), uint( 0 ) ), v7 );

		} );

	} )().compute( [ 1, 1, OCEAN_CASCADES ], [ 4, 4, 1 ] ).setName( 'Ocean LEAN mips 5..7' );

	const initPasses = [ initH0, fftHorizontal, fftVertical, mipSlopeHi, mipSlopeLo ];
	const stepPasses = [ fftHorizontal, fftVertical, mipSlopeHi, mipSlopeLo ];

	let initialized = false, warming = null;
	let lastTime = NaN;
	let lastStorm = NaN;

	function step( renderer, time, storm = 0, dt = 0.016 ) {

		if ( ! renderer || ! renderer.compute || warming ) return;
		const wrapped = ( ( time % LOOP_SECONDS ) + LOOP_SECONDS ) % LOOP_SECONDS;
		if ( initialized && wrapped === lastTime && storm === lastStorm ) return;
		const chop = 0.76 + 0.42 * THREE.MathUtils.clamp( storm, 0, 1 );
		const stepDt = THREE.MathUtils.clamp( dt, 0, 0.1 );
		uStep.value.set( wrapped, chop, stepDt, 0.72 );
		if ( ! initialized ) {

			renderer.compute( initPasses );
			initialized = true;

		} else {

			renderer.compute( stepPasses );

		}

		lastTime = wrapped;
		lastStorm = storm;

	}

	function warm( renderer ) {

		if ( warming || initialized || ! renderer?.compileComputeAsync ) return warming;
		warming = Promise.resolve( renderer.compileComputeAsync( initPasses ) ).finally( () => warming = null );
		return warming;

	}

	function dispose() {

		dispTex.dispose();
		slopeTex.dispose();

	}

	return {
		dispTex,
		slopeTex,
		lengths: CASCADE_LENGTHS,
		maxMip: OCEAN_MAX_MIP,
		step,
		// Build the compute shaders ahead of the first step.
		warm,
		dispose
	};

}
