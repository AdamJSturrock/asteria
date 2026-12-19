// WebGPU 4-level Russian-doll universe LOD engine for Asteria.
//
// Runs entirely on the GPU every frame (compute expansion + 1 indirect draw
// call + on-demand GPU picker + exact atomic frustum census), matching
// AsteriaUniverseTree.js bit-for-bit on CPU for picking, stats, and URLs.
//
// Packed to <= 7 storage buffers per compute stage (under WebGPU's universal
// 8-buffer default limit) for full hardware compatibility & cache locality.

import {
	AdditiveBlending, BufferGeometry, DoubleSide, Float32BufferAttribute,
	IndirectStorageBufferAttribute, Matrix3, Matrix4, Mesh, MeshBasicNodeMaterial,
	Vector2, Vector3, Vector4
} from 'three/webgpu';
import {
	Fn, If, Loop, atomicAdd, atomicLoad, atomicMin, atomicStore,
	atan, attributeArray, cameraViewMatrix, cameraWorldMatrix, cos, float,
	floatBitsToUint, instanceIndex, mix, positionLocal, smoothstep, storage,
	storageStruct, struct, uint, uintBitsToFloat, uniform, uv, uvec4, varying, vec2, vec3, vec4, wgslFn
} from 'three/tsl';
import {
	L0_COUNT, MEAN_STARS_PER_GALAXY,
	PART_B1_NODE, PART_B2_NODE, PART_B1_FIL, PART_B2_FIL, PART_B1_WALL, PART_B2_WALL,
	buildRootLevel, nodeAt
} from './AsteriaUniverseTree.js';

const MAX_DRAW = 1048576; // 1M active frontier sprites (20-bit index for GPU picker)
const MAX_Q1 = 16384;     // Max expanding L0 domains per frame
const MAX_Q2 = 16384;     // Max expanding L1 domains per frame
const MAX_Q3 = 16384;     // Max expanding L2 clusters/filaments per frame

// --- Modular WGSL functions (one fn per wgslFn with explicit includes) ---

const uHash32 = wgslFn( `
fn uHash32( x_in: u32 ) -> u32 {
	var h = x_in;
	h = ( h ^ ( h >> 16u ) ) * 0x7feb352du;
	h = ( h ^ ( h >> 15u ) ) * 0x846ca68bu;
	return h ^ ( h >> 16u );
}
` );

const uHash2 = wgslFn( `
fn uHash2( a: u32, b: u32 ) -> u32 {
	var h = ( a ^ 0x9e3779b9u ) * 0x85ebca6bu;
	h = ( h ^ ( h >> 15u ) ^ b ) * 0x7feb352du;
	h = ( h ^ ( h >> 15u ) ) * 0x846ca68bu;
	return h ^ ( h >> 16u );
}
` );

const uHash3 = wgslFn( `
fn uHash3( a: u32, b: u32, c: u32 ) -> u32 {
	var h = ( a ^ 0x9e3779b9u ) * 0x85ebca6bu;
	h = ( h ^ ( h >> 15u ) ^ b ) * 0xc2b2ae35u;
	h = ( h ^ ( h >> 13u ) ^ c ) * 0x7feb352du;
	h = ( h ^ ( h >> 15u ) ) * 0x846ca68bu;
	return h ^ ( h >> 16u );
}
` );

const uHash4 = wgslFn( `
fn uHash4( a: u32, b: u32, c: u32, d: u32 ) -> u32 {
	var h = ( a ^ 0x9e3779b9u ) * 0x85ebca6bu;
	h = ( h ^ ( h >> 15u ) ^ b ) * 0xc2b2ae35u;
	h = ( h ^ ( h >> 13u ) ^ c ) * 0x27d4eb2du;
	h = ( h ^ ( h >> 16u ) ^ d ) * 0x7feb352du;
	h = ( h ^ ( h >> 15u ) ) * 0x846ca68bu;
	return h ^ ( h >> 16u );
}
` );

const uCumFrac64 = wgslFn( `
fn uCumFrac64( k: u32, kind: u32 ) -> f32 {
	if ( k == 0u ) { return 0.0; }
	if ( k >= 64u ) { return 1.0; }
	let b1 = select( select( ${ PART_B1_FIL }.0, ${ PART_B1_WALL }.0, kind == 2u ), ${ PART_B1_NODE }.0, kind == 0u );
	let b2 = select( select( ${ PART_B2_FIL }.0, ${ PART_B2_WALL }.0, kind == 2u ), ${ PART_B2_NODE }.0, kind == 0u );
	let t = f32( k ) * ( 1.0 / 64.0 );
	let omt = 1.0 - t;
	return t + ( b1 * ( 1.0 / 16.0 ) ) * t * omt + ( b2 * ( 1.0 / 16.0 ) ) * t * omt * omt;
}
` );

const uPartCount64 = wgslFn( `
fn uPartCount64( parentCount: u32, c: u32, kind: u32 ) -> u32 {
	if ( parentCount == 0u || c >= 64u ) { return 0u; }
	if ( parentCount <= 64u ) { return select( 0u, 1u, c < parentCount ); }
	let rem = f32( parentCount - 64u );
	let c0 = u32( floor( rem * uCumFrac64( c, kind ) ) );
	let c1 = select( u32( floor( rem * uCumFrac64( c + 1u, kind ) ) ), parentCount - 64u, c == 63u );
	return 1u + ( c1 - c0 );
}
`, [ uCumFrac64 ] );

const uUnexpanded64 = wgslFn( `
fn uUnexpanded64( parentCount: u32, activeCount: u32, kind: u32 ) -> u32 {
	if ( parentCount == 0u || activeCount >= 64u ) { return 0u; }
	if ( activeCount == 0u ) { return parentCount; }
	if ( parentCount <= 64u ) { return select( 0u, parentCount - activeCount, parentCount > activeCount ); }
	let rem = f32( parentCount - 64u );
	let resolved = activeCount + u32( floor( rem * uCumFrac64( activeCount, kind ) ) );
	return select( 0u, parentCount - resolved, parentCount > resolved );
}
`, [ uCumFrac64 ] );

const uGlobalWarp = wgslFn( `
fn uGlobalWarp( pos: vec3f, wavelength: f32, amp: f32 ) -> vec3f {
	let k = 6.28318530718 / wavelength;
	let p = pos * k;
	let wx = sin( p.y * 1.13 + p.z * 0.71 ) + 0.5 * cos( p.z * 2.17 - p.x * 0.89 );
	let wy = sin( p.z * 1.07 + p.x * 0.79 ) + 0.5 * cos( p.x * 2.11 - p.y * 0.93 );
	let wz = sin( p.x * 1.19 + p.y * 0.67 ) + 0.5 * cos( p.y * 2.23 - p.z * 0.83 );
	return vec3f( wx, wy, wz ) * ( amp * 0.6666667 );
}
` );

const uOrthoB1 = wgslFn( `
fn uOrthoB1( a: vec3f ) -> vec3f {
	let u = select( vec3f( 1.0, 0.0, 0.0 ), vec3f( 0.0, 1.0, 0.0 ), abs( a.y ) < 0.85 );
	return normalize( cross( u, a ) );
}
` );

const uWebColor = wgslFn( `
fn uWebColor( heat: f32, light: f32 ) -> vec3f {
	let h = clamp( heat, 0.0, 1.0 );
	let r = max( 0.1, light * min( 1.0, 0.39 + 1.15 * h ) );
	let g = max( 0.1, light * ( 0.64 + 0.44 * h - 0.39 * h * h * h ) );
	let b = light * min( 1.0, 1.4 - 1.04 * h );
	return vec3f( r, g, b );
}
` );

const uEvalBranch = wgslFn( `
fn uEvalBranch( pPos: vec3f, pWorldPos: vec3f, pAxis: vec3f, pRad: f32, pMeta: f32, pGalaxies: u32, c: u32, hashSeed: u32 ) -> mat4x4<f32> {
	let pKind = u32( floor( pMeta ) );
	let pHeat = fract( pMeta );
	let g = uPartCount64( pGalaxies, c, pKind );
	if ( c == 0u ) {
		return mat4x4<f32>(
			vec4f( pPos, f32( g ) ),
			vec4f( pAxis, pRad * 0.22 ),
			vec4f( f32( pKind ) + min( 0.995, pHeat + 0.04 ), f32( pKind ), 0.0, 0.0 ),
			vec4f( 0.0 )
		);
	}

	let h0 = uHash3( hashSeed, c, 0x9e3779b9u );
	let h1 = uHash3( hashSeed, c, 0x85ebca6bu );
	let h2 = uHash3( hashSeed, c, 0xc2b2ae35u );
	let h3 = uHash3( hashSeed, c, 0x27d4eb2du );
	let u0 = f32( h0 >> 8u ) * ( 1.0 / 16777216.0 );
	let u1 = f32( h1 >> 8u ) * ( 1.0 / 16777216.0 );
	let u2 = f32( h2 >> 8u ) * ( 1.0 / 16777216.0 );
	let u3 = f32( h3 >> 8u ) * ( 1.0 / 16777216.0 );
	let twoPi = 6.28318530718;
	let b1 = uOrthoB1( pAxis );
	let b2 = cross( pAxis, b1 );
	var d = vec3f( 0.0 );
	var cAxis = pAxis;
	var cKind = pKind;
	var cHeat = pHeat;

	if ( pKind == 0u ) {
		if ( c <= 19u ) {
			let ang = u0 * twoPi;
			let cp = u1 * 2.0 - 1.0;
			let sp = sqrt( max( 0.0, 1.0 - cp * cp ) );
			let dir = vec3f( sp * cos( ang ), cp, sp * sin( ang ) );
			let r = ( 0.08 + 0.48 * pow( u2, 1.4 ) ) * pRad;
			d = dir * r;
			cAxis = dir;
			cKind = select( 1u, 0u, c <= 6u );
			cHeat = min( 0.99, pHeat * ( 0.85 + 0.25 * ( 1.0 - u2 ) ) );
		} else {
			let spoke = ( c - 20u ) % 6u;
			let sh0 = uHash2( hashSeed, spoke + 101u );
			let sh1 = uHash2( hashSeed, spoke + 211u );
			let sa = ( f32( sh0 >> 8u ) * ( 1.0 / 16777216.0 ) + f32( spoke ) * ( 1.0 / 6.0 ) ) * twoPi;
			let sc = f32( sh1 >> 8u ) * ( 1.0 / 16777216.0 ) * 1.6 - 0.8;
			let ss = sqrt( max( 0.0, 1.0 - sc * sc ) );
			let sDir = vec3f( ss * cos( sa ), sc, ss * sin( sa ) );
			let sb1 = uOrthoB1( sDir );
			let sb2 = cross( sDir, sb1 );
			let along = ( 0.22 + 1.05 * u0 ) * pRad;
			let perp = ( 0.04 + 0.16 * u1 * u1 ) * pRad;
			let pang = u2 * twoPi;
			d = sDir * along + ( sb1 * cos( pang ) + sb2 * sin( pang ) ) * perp;
			cAxis = sDir;
			cKind = 1u;
			cHeat = max( 0.18, pHeat * ( 0.78 - 0.35 * u0 ) );
		}
	} else if ( pKind == 1u ) {
		if ( c <= 35u ) {
			let along = ( u0 * 2.3 - 1.15 ) * pRad;
			let perp = ( 0.04 + 0.20 * u1 * u1 ) * pRad;
			let pang = u2 * twoPi;
			d = pAxis * along + ( b1 * cos( pang ) + b2 * sin( pang ) ) * perp;
			cAxis = pAxis;
			cKind = select( 1u, 0u, c <= 5u );
			cHeat = select( max( 0.08, pHeat * ( 0.72 + 0.22 * ( 1.0 - u1 ) ) ), min( 0.96, pHeat + 0.36 ), c <= 5u );
		} else if ( c <= 55u ) {
			let branch = ( c - 36u ) % 3u;
			let bh0 = uHash2( hashSeed, branch + 307u );
			let bh1 = uHash2( hashSeed, branch + 409u );
			let bang = ( f32( bh0 >> 8u ) * ( 1.0 / 16777216.0 ) + f32( branch ) * ( 1.0 / 3.0 ) ) * twoPi;
			let rootT = ( f32( bh1 >> 8u ) * ( 1.0 / 16777216.0 ) * 1.4 - 0.7 ) * pRad;
			let bDir = normalize( pAxis * 0.55 + ( b1 * cos( bang ) + b2 * sin( bang ) ) * 0.835 );
			let bb1 = uOrthoB1( bDir );
			let bb2 = cross( bDir, bb1 );
			let along = ( 0.12 + 0.98 * u0 ) * pRad;
			let perp = ( 0.03 + 0.14 * u1 * u1 ) * pRad;
			let pang = u2 * twoPi;
			d = pAxis * rootT + bDir * along + ( bb1 * cos( pang ) + bb2 * sin( pang ) ) * perp;
			cAxis = bDir;
			cKind = 1u;
			cHeat = max( 0.12, pHeat * ( 0.72 - 0.25 * u0 ) );
		} else {
			let ang = u0 * twoPi;
			let rr = ( 0.25 + 0.85 * sqrt( u1 ) ) * pRad;
			let along = ( u2 * 2.0 - 1.0 ) * 0.85 * pRad;
			let radDir = b1 * cos( ang ) + b2 * sin( ang );
			d = pAxis * along + radDir * rr;
			cAxis = radDir;
			cKind = 2u;
			cHeat = 0.08 + 0.14 * u3;
		}
	} else {
		let strand = c % 3u;
		let sh = uHash2( hashSeed, strand + 503u );
		let sang = ( f32( sh >> 8u ) * ( 1.0 / 16777216.0 ) + f32( strand ) * ( 1.0 / 3.0 ) ) * twoPi;
		let sc = cos( sang );
		let ss = sin( sang );
		let tDir = b1 * sc + b2 * ss;
		let pDir = - b1 * ss + b2 * sc;
		let along = ( u0 * 2.2 - 1.1 ) * pRad;
		let across = ( u1 * 2.0 - 1.0 ) * 0.42 * pRad;
		let thick = ( u2 * 2.0 - 1.0 ) * 0.16 * pRad;
		d = tDir * along + pDir * across + pAxis * thick;
		cAxis = tDir;
		cKind = select( 2u, 1u, c <= 12u );
		cHeat = 0.06 + 0.18 * ( 1.0 - abs( u1 * 2.0 - 1.0 ) );
	}

	let warp = uGlobalWarp( pWorldPos + d, pRad * 3.1, pRad * 0.14 );
	let cPos = pPos + d + warp;
	let cRad = pRad * ( 0.19 + 0.06 * u3 );
	return mat4x4<f32>(
		vec4f( cPos, f32( g ) ),
		vec4f( cAxis, cRad ),
		vec4f( f32( cKind ) + clamp( cHeat, 0.02, 0.995 ), f32( pKind ), 0.0, 0.0 ),
		vec4f( 0.0 )
	);
}
`, [ uHash2, uHash3, uOrthoB1, uGlobalWarp, uPartCount64 ] );

const uEvalLeaf = wgslFn( `
fn uEvalLeaf( pPos: vec3f, pAxis: vec3f, pRad: f32, pMeta: f32, m3: u32, l0: u32, l1: u32, l2: u32, l3: u32, salt: u32 ) -> mat3x3<f32> {
	let pKind = u32( floor( pMeta ) );
	let pHeat = fract( pMeta );
	let isMW = ( l0 == 0u && l1 == 0u && l2 == 0u && l3 == 0u );
	var d = vec3f( 0.0 );
	var heat = min( 0.99, pHeat + 0.12 );
	var light = 1.55 + 1.15 * pHeat;
	if ( isMW ) {
		heat = 0.62;
		light = 2.4;
	} else if ( l3 > 0u ) {
		let hSeed = uHash4( l0, l1, l2, salt ^ 0x6a09e667u );
		let h0 = uHash3( hSeed, l3, 0x9e3779b9u );
		let h1 = uHash3( hSeed, l3, 0x85ebca6bu );
		let h2 = uHash3( hSeed, l3, 0xc2b2ae35u );
		let h3 = uHash3( hSeed, l3, 0x27d4eb2du );
		let u0 = f32( h0 >> 8u ) * ( 1.0 / 16777216.0 );
		let u1 = f32( h1 >> 8u ) * ( 1.0 / 16777216.0 );
		let u2 = f32( h2 >> 8u ) * ( 1.0 / 16777216.0 );
		let u3 = f32( h3 >> 8u ) * ( 1.0 / 16777216.0 );
		let twoPi = 6.28318530718;
		let b1 = uOrthoB1( pAxis );
		let b2 = cross( pAxis, b1 );
		if ( pKind == 0u ) {
			let ang = u0 * twoPi;
			let cp = u1 * 2.0 - 1.0;
			let sp = sqrt( max( 0.0, 1.0 - cp * cp ) );
			let r = ( 0.04 + 0.95 * pow( u2, 1.55 ) ) * pRad;
			d = b1 * ( sp * cos( ang ) * r * 0.85 ) + b2 * ( sp * sin( ang ) * r * 0.85 ) + pAxis * ( cp * r * 1.2 );
		} else if ( pKind == 1u ) {
			let along = ( u0 * 2.3 - 1.15 ) * pRad;
			let perp = ( 0.03 + 0.30 * u1 * u1 ) * pRad;
			let ang = u2 * twoPi;
			d = pAxis * along + ( b1 * cos( ang ) + b2 * sin( ang ) ) * perp;
		} else {
			let ang = u0 * twoPi;
			let rr = sqrt( u1 ) * 1.05 * pRad;
			let thick = ( u2 * 2.0 - 1.0 ) * 0.28 * pRad;
			d = ( b1 * cos( ang ) + b2 * sin( ang ) ) * rr + pAxis * thick;
		}
		if ( l0 == 0u && l1 == 0u && l2 == 0u ) {
			let dist = length( d );
			if ( dist < 900.0 ) {
				d = d * ( ( 900.0 + dist ) / max( 0.001, dist ) );
			}
		}
		let uRank = max( 0.0, 1.0 - ( f32( l3 ) + u3 ) / max( 1.0, f32( m3 ) ) );
		if ( pKind == 0u ) {
			light = 0.38 + 2.4 * uRank * uRank * uRank;
		} else if ( pKind == 1u ) {
			let u2r = uRank * uRank;
			light = 0.24 + 1.45 * u2r * u2r;
		} else {
			light = 0.14 + 0.38 * uRank * uRank;
		}
		heat = clamp( pHeat * 0.65 + 0.35 * uRank * uRank, 0.04, 0.96 );
	}
	let col = uWebColor( heat, light );
	var diamKly = 100.0;
	var popMil = 400000.0;
	if ( ! isMW ) {
		let packedSub = ( ( l1 & 63u ) << 6u ) | ( l2 & 63u );
		let gh = uHash4( l0, packedSub, l3, salt ^ 0x243f6a88u );
		let typeRoll = gh >> 24u;
		let isSpiral = typeRoll < 158u;
		let isEllip = ! isSpiral && typeRoll < 218u;
		let d1 = f32( uHash32( gh ^ 0x9e3779b9u ) ) * ( 1.0 / 4294967296.0 );
		let d2 = f32( uHash32( gh ^ ( 2u * 0x9e3779b9u ) ) ) * ( 1.0 / 4294967296.0 );
		let d3 = f32( uHash32( gh ^ ( 3u * 0x9e3779b9u ) ) ) * ( 1.0 / 4294967296.0 );
		let d4 = f32( uHash32( gh ^ ( 4u * 0x9e3779b9u ) ) ) * ( 1.0 / 4294967296.0 );
		let d5 = f32( uHash32( gh ^ ( 5u * 0x9e3779b9u ) ) ) * ( 1.0 / 4294967296.0 );
		var stars = 0.0;
		if ( isSpiral ) {
			if ( d1 < 0.035 ) { stars = 50e6 * pow( 40.0, d2 ); }
			else if ( d1 > 0.998 ) { stars = 1e12 * pow( 2.0, d2 ); }
			else { stars = 2e9 * pow( 400.0, ( d2 + d3 ) * 0.5 ); }
		} else if ( isEllip ) {
			if ( d1 < 0.70 ) { stars = 1e6 * pow( 3000.0, d2 ); }
			else if ( d1 < 0.994 ) { stars = 3e9 * pow( 300.0, d2 ); }
			else if ( d1 < 0.9996 ) { stars = 1e12 * pow( 10.0, d2 ); }
			else { stars = 1e13 * pow( 6.0, d2 ); }
		} else {
			stars = 1e6 * pow( 40000.0, pow( d2, 1.25 ) );
		}
		let rel = stars / 400e9;
		let width = select( select( 13000.0 * pow( stars / 1e9, 0.35 ), 106000.0 * pow( rel, 0.47 ), isEllip ), 100000.0 * pow( rel, 0.34 ), isSpiral );
		let scatter = pow( 10.0, 0.22 * ( d4 + d5 - 1.0 ) );
		diamKly = clamp( width * scatter, 1000.0, 1e6 ) * 0.001;
		popMil = max( 1.0, round( stars * 1e-6 ) );
	}
	return mat3x3<f32>( pPos + d, col, vec3f( diamKly, popMil, 0.0 ) );
}
`, [ uHash32, uHash3, uHash4, uOrthoB1, uWebColor ] );

const uDiscFrame = wgslFn( `
fn uDiscFrame( l0: u32, l1: u32, l2: u32, l3: u32, salt: u32 ) -> mat4x4<f32> {
	if ( l0 == 0u && l1 == 0u && l2 == 0u && l3 == 0u ) {
		return mat4x4<f32>(
			vec4f( 1.0, 0.0, 0.0, 0.01 ),
			vec4f( 0.0, 1.0, 0.0, 4.0 ),
			vec4f( 1.0, 1.0, 1.0, 0.0 ),
			vec4f( 1.0, 0.706, 0.388, 0.0 )
		);
	}
	let packedSub = ( ( l1 & 63u ) << 6u ) | ( l2 & 63u );
	let h = uHash4( l0, packedSub, l3, salt ^ 0x243f6a88u );
	let shape = uHash32( h ^ 0x9e3779b9u );
	let motion = uHash32( h ^ 0x243f6a88u );
	let typeRoll = h >> 24u;
	let isSpiral = typeRoll < 158u;
	let isEllip = ! isSpiral && typeRoll < 218u;

	let surveyView = normalize( vec3f( 0.09, 0.64, 0.77 ) );
	let north = normalize( vec3f( 0.24, 1.0, 0.0 ) );
	let surveyRight = normalize( cross( north, surveyView ) );
	let surveyUp = cross( surveyView, surveyRight );
	let angle = f32( h & 255u ) * ( 6.28318530718 / 256.0 );
	let tilt = 0.23 + f32( ( h >> 16u ) & 255u ) * ( 0.76 / 256.0 );
	let bx = surveyRight * cos( angle ) + surveyUp * sin( angle );
	let side = cross( surveyView, bx );
	let by = surveyView * tilt + side * sqrt( max( 0.0, 1.0 - tilt * tilt ) );

	let d6 = f32( uHash32( h ^ ( 6u * 0x9e3779b9u ) ) ) * ( 1.0 / 4294967296.0 );
	let dir = select( - 1.0, 1.0, ( motion & 1u ) != 0u );
	let speedSigned = dir * ( 0.35 + 0.65 * d6 );
	let phase = f32( h & 1023u ) * ( 6.28318530718 / 1024.0 );
	let pal = ( h >> 16u ) & 3u;

	var aspect = 0.03;
	var arms = 2.0;
	var twist = 1.0;
	var spread = 0.8;
	var core = vec3f( 1.0, 0.71, 0.39 );
	var kindCode = 0.0;

	if ( isSpiral ) {
		aspect = 0.01 + 0.04 * d6;
		let aIdx = shape & 7u;
		arms = select( select( select( 5.0, 4.0, aIdx < 7u ), 3.0, aIdx < 5u ), 2.0, aIdx < 3u );
		twist = ( 54.0 + f32( ( ( shape >> 8u ) & 255u ) % 122u ) ) * 0.01;
		spread = ( 48.0 + f32( ( ( shape >> 16u ) & 255u ) % 76u ) ) * 0.01;
		core = select( vec3f( 1.0, 0.78, 0.54 ), vec3f( 1.0, 0.71, 0.39 ), pal < 2u );
		kindCode = select( 1.0, 0.0, pal < 2u );
	} else if ( isEllip ) {
		aspect = 0.52 + 0.48 * d6;
		arms = 0.0;
		twist = 0.45;
		spread = 1.9;
		core = vec3f( 1.0, 0.74, 0.48 );
		kindCode = 2.0;
	} else {
		aspect = 0.20 + 0.45 * d6;
		arms = - ( 1.0 + f32( shape % 3u ) );
		twist = 0.55;
		spread = 1.6;
		core = vec3f( 1.0, 0.86, 0.66 );
		kindCode = 3.0;
	}

	return mat4x4<f32>(
		vec4f( bx, aspect ),
		vec4f( by, arms ),
		vec4f( twist, spread, speedSigned, phase ),
		vec4f( core, kindCode )
	);
}
`, [ uHash32, uHash4 ] );

const uDiscArmTint = wgslFn( `
fn uDiscArmTint( kindCode: f32 ) -> vec3f {
	if ( kindCode < 0.5 ) { return vec3f( 0.36, 0.64, 1.0 ); }
	if ( kindCode < 1.5 ) { return vec3f( 0.45, 0.56, 0.96 ); }
	if ( kindCode < 2.5 ) { return vec3f( 1.0, 0.86, 0.68 ); }
	return vec3f( 0.42, 0.74, 1.0 );
}
` );

/**
 * Full-universe 4-level Russian-doll WebGPU LOD engine.
 */
export class AsteriaUniverseLOD {

	constructor( { seed = '', uniforms, callbacks } ) {

		this.roots = buildRootLevel( { seed } );
		this.salt = this.roots.seed;
		this.originKly = [ 0, 0, 0 ];
		this.hostAddress = { l0: 0, l1: 0, l2: 0, l3: 0 };

		// Floating-origin Float64-split uniforms (sub-light-year precision across 93 Gly!).
		this.originHi = uniform( new Vector3( 0, 0, 0 ) );
		this.originLo = uniform( new Vector3( 0, 0, 0 ) );
		this.eyeRelKly = uniform( new Vector3( 0, 0, 0 ) );
		this.cameraExposure = uniform( 1.0 );
		this.splitScale = uniform( 1.0 );
		this.hostL0 = uniform( 0, 'uint' );
		this.hostL12 = uniform( 0, 'uint' );
		this.hostL3 = uniform( 0, 'uint' );

		this._projView = uniform( new Matrix4() );
		this._worldToView = uniform( new Matrix4() );
		this._margin = uniform( new Vector2( 1.08, 1.08 ) );
		this._focalKly = uniform( 1000 );
		this._worldScale = uniform( 1 );
		this._saltU = uniform( this.salt, 'uint' );

		// Pack all L0 root data into ONE interleaved vec4 buffer (stride 3 vec4s per root = 24 MB):
		//   [3*s + 0] = vec4( xHi, yHi, zHi, radiusKly )
		//   [3*s + 1] = vec4( xLo, yLo, zLo, f32(galaxyCount) )  // counts <= 3M < 2^24, 100% exact in f32!
		//   [3*s + 2] = vec4( ax, ay, az, kind + heat )
		const packedL0 = new Float32Array( L0_COUNT * 12 );
		const { posHi, posLo, axisMeta, counts } = this.roots;
		for ( let s = 0; s < L0_COUNT; s ++ ) {

			const i4 = s * 4, o12 = s * 12;
			packedL0[ o12 ] = posHi[ i4 ];
			packedL0[ o12 + 1 ] = posHi[ i4 + 1 ];
			packedL0[ o12 + 2 ] = posHi[ i4 + 2 ];
			packedL0[ o12 + 3 ] = posHi[ i4 + 3 ];
			packedL0[ o12 + 4 ] = posLo[ i4 ];
			packedL0[ o12 + 5 ] = posLo[ i4 + 1 ];
			packedL0[ o12 + 6 ] = posLo[ i4 + 2 ];
			packedL0[ o12 + 7 ] = counts[ s ];
			packedL0[ o12 + 8 ] = axisMeta[ i4 ];
			packedL0[ o12 + 9 ] = axisMeta[ i4 + 1 ];
			packedL0[ o12 + 10 ] = axisMeta[ i4 + 2 ];
			packedL0[ o12 + 11 ] = axisMeta[ i4 + 3 ];

		}

		const l0Data = attributeArray( packedL0, 'vec4' ).toReadOnly();

		// Pack all per-sprite draw records into ONE interleaved uvec4 buffer (stride 3 uvec4s per sprite = 48 MB):
		//   [3*slot + 0] = floatBitsToUint( vec4( relKly, sizeOrNegRad ) )
		//   [3*slot + 1] = floatBitsToUint( vec4( fluxRgb, f32(level) ) )
		//   [3*slot + 2] = uvec4( packed0, packed1, l3, repGalaxies )  // raw exact u32s, zero NaN/subnormal risk!
		const drawData = attributeArray( MAX_DRAW * 3, 'uvec4' );

		const drawCmd = new IndirectStorageBufferAttribute( new Uint32Array( [ 3, 0, 0, 0 ] ), 4 );
		const drawArgs = storageStruct( drawCmd, struct( {
			vertexCount: 'uint',
			instanceCount: { type: 'uint', atomic: true },
			firstVertex: 'uint',
			firstInstance: 'uint'
		}, 'UniverseDrawArgs' ) );

		// Indirect expansion queues: each entry spawns 1 workgroup of [64] threads.
		const q1Buf = attributeArray( MAX_Q1, 'uvec4' );
		const disp1 = new IndirectStorageBufferAttribute( new Uint32Array( [ 0, 1, 1, 0 ] ), 4 );
		const q1Count = storage( disp1, 'uint', 4 ).toAtomic();

		const q2Buf = attributeArray( MAX_Q2, 'uvec4' );
		const disp2 = new IndirectStorageBufferAttribute( new Uint32Array( [ 0, 1, 1, 0 ] ), 4 );
		const q2Count = storage( disp2, 'uint', 4 ).toAtomic();

		const q3Buf = attributeArray( MAX_Q3, 'uvec4' );
		const disp3 = new IndirectStorageBufferAttribute( new Uint32Array( [ 0, 1, 1, 0 ] ), 4 );
		const q3Count = storage( disp3, 'uint', 4 ).toAtomic();

		// Exact GPU frustum census atomics (6 u32s — exact up to 4 trillion galaxies!):
		const censusBuf = attributeArray( 6, 'uint' ).toAtomic();

		const resetPass = Fn( () => {

			atomicStore( drawArgs.get( 'instanceCount' ), uint( 0 ) );
			atomicStore( q1Count.element( 0 ), uint( 0 ) );
			atomicStore( q2Count.element( 0 ), uint( 0 ) );
			atomicStore( q3Count.element( 0 ), uint( 0 ) );
			for ( let i = 0; i < 6; i ++ ) atomicStore( censusBuf.element( i ), uint( 0 ) );

		} )().compute( 1 ).setName( 'UniverseLOD / Reset' );

		const { worldToDisc } = uniforms;
		const projView = this._projView;
		const worldToView = this._worldToView;
		const margin = this._margin;
		const focalKly = this._focalKly;
		const worldScale = this._worldScale;
		const originHi = this.originHi;
		const originLo = this.originLo;
		const saltU = this._saltU;
		const splitScale = this.splitScale;

		// Guaranteed zero-pop nested split thresholds:
		// L0 splits 5.5 -> 44.0 px; max L1 child radius <= 0.25*R0 -> <= 11.0 px < 11.2 px;
		// L1 splits 11.2 -> 89.6 px; max L2 child radius <= 0.25*R1 -> <= 22.4 px < 22.6 px;
		// L2 splits 22.6+ px smoothly into every individual real galaxy!
		const SPLIT0_LO = 5.5;
		const SPLIT1_LO = 11.2;
		const SPLIT2_LO = 22.6;

		const toScenePos = relKly => worldToDisc.mul( relKly ).mul( worldScale );

		const emitSprite = ( relKly, sizeOrNegRad, fluxRgb, levelU, kindU, l0, l1, l2, l3, repGalaxies, isL3, popMillions, unresGalaxies, isHost ) => {

			const scenePos = toScenePos( relKly );
			const clip = projView.mul( vec4( scenePos, 1 ) ).toVar();
			// Use exact linear positive clip.w (not collapsed f32 clip.z/clip.w) so zero points drop at Gly scales!
			const inFront = clip.w.greaterThan( 0.0 );
			const strict = inFront.and( clip.xy.abs().lessThanEqual( vec2( clip.w ) ).all() );

			If( strict, () => {

				atomicAdd( censusBuf.element( 0 ), repGalaxies.div( uint( 1000 ) ) );
				atomicAdd( censusBuf.element( 1 ), repGalaxies.mod( uint( 1000 ) ) );
				if ( isL3 ) {

					atomicAdd( censusBuf.element( 2 ), popMillions.div( uint( 1000 ) ) );
					atomicAdd( censusBuf.element( 3 ), popMillions.mod( uint( 1000 ) ) );
					If( unresGalaxies.greaterThan( uint( 0 ) ), () => {

						atomicAdd( censusBuf.element( 4 ), unresGalaxies.div( uint( 1000 ) ) );
						atomicAdd( censusBuf.element( 5 ), unresGalaxies.mod( uint( 1000 ) ) );

					} );

				} else {

					atomicAdd( censusBuf.element( 4 ), repGalaxies.div( uint( 1000 ) ) );
					atomicAdd( censusBuf.element( 5 ), repGalaxies.mod( uint( 1000 ) ) );

				}

			} );

			const inDraw = inFront.and( clip.xy.abs().lessThanEqual( margin.mul( clip.w ) ).all() );

			If( inDraw.or( isHost ), () => {

				const slot = atomicAdd( drawArgs.get( 'instanceCount' ), uint( 1 ) ).toVar();
				If( slot.lessThan( uint( MAX_DRAW ) ), () => {

					const dBase = slot.mul( uint( 3 ) );
					const packed0 = l0.bitOr( levelU.shiftLeft( uint( 20 ) ) ).bitOr( kindU.shiftLeft( uint( 22 ) ) ).bitOr( isHost.select( uint( 1 << 24 ), uint( 0 ) ) );
					const packed1 = l1.bitOr( l2.shiftLeft( uint( 8 ) ) );
					drawData.element( dBase ).assign( uvec4(
						floatBitsToUint( relKly.x ), floatBitsToUint( relKly.y ),
						floatBitsToUint( relKly.z ), floatBitsToUint( sizeOrNegRad )
					) );
					drawData.element( dBase.add( uint( 1 ) ) ).assign( uvec4(
						floatBitsToUint( fluxRgb.x ), floatBitsToUint( fluxRgb.y ),
						floatBitsToUint( fluxRgb.z ), floatBitsToUint( float( levelU ) )
					) );
					drawData.element( dBase.add( uint( 2 ) ) ).assign( uvec4( packed0, packed1, l3, repGalaxies ) );

				} );

			} );

		};

		// Pass 1: L0 Select (524,288 roots) — uses 6 storage buffers (l0Data, drawData, drawArgs, censusBuf, q1Buf, q1Count)
		const selectL0 = Fn( () => {

			const l0 = instanceIndex;
			const base = l0.mul( uint( 3 ) );
			const pHi = l0Data.element( base );
			const pLo = l0Data.element( base.add( uint( 1 ) ) );
			const aMeta = l0Data.element( base.add( uint( 2 ) ) );
			const gCount = uint( pLo.w );

			const relKly = pHi.xyz.sub( originHi ).add( pLo.xyz.sub( originLo ) ).toVar();
			const rad = pHi.w;
			const scenePos = toScenePos( relKly );
			const viewPos = worldToView.mul( vec4( scenePos, 1 ) ).xyz.toVar();
			const padScene = rad.mul( 1.9 ).mul( worldScale );
			const clip = projView.mul( vec4( scenePos, 1 ) ).toVar();
			const padClip = padScene.mul( 2.6 );

			const isHostBranch = l0.equal( this.hostL0 );
			const nearFrustum = clip.xy.abs().lessThanEqual( margin.mul( clip.w.max( 0.001 ) ).add( padClip ) ).all()
				.and( viewPos.z.lessThanEqual( padScene ) );

			If( nearFrustum.or( isHostBranch ), () => {

				const distKly = viewPos.length().div( worldScale.max( 1e-12 ) );
				const dEff = distKly.sub( rad.mul( 0.85 ) ).max( 1.0 );
				const projPx = rad.mul( focalKly ).div( dEff ).mul( splitScale );
				const area = projPx.div( SPLIT0_LO ).pow2().clamp( 1.0, 64.0 ).toVar();
				const kindU = uint( aMeta.w.floor() );
				const heat = aMeta.w.fract();

				If( area.greaterThan( 1.001 ), () => {

					const k1 = uint( area.ceil() ).min( uint( 64 ) ).toVar();
					const blend1 = smoothstep( 0.0, 1.0, area.sub( float( k1.sub( uint( 1 ) ) ) ) );
					const qSlot = atomicAdd( q1Count.element( 0 ), uint( 1 ) ).toVar();
					If( qSlot.lessThan( uint( MAX_Q1 ) ), () => {

						q1Buf.element( qSlot ).assign( uvec4( l0, k1, blend1.mul( 65535.0 ).round().toUint(), uint( 0 ) ) );

					} ).Else( () => {

						const col = uWebColor( { heat, light: float( 0.55 ).add( heat.mul( 0.95 ) ) } );
						emitSprite( relKly, rad.negate(), col.mul( float( gCount ) ), uint( 0 ), kindU, l0, uint( 0 ), uint( 0 ), uint( 0 ), gCount, false, uint( 0 ), gCount, isHostBranch.and( this.hostL12.equal( uint( 0 ) ) ).and( this.hostL3.equal( uint( 0 ) ) ) );

					} );

				} ).Else( () => {

					const col = uWebColor( { heat, light: float( 0.55 ).add( heat.mul( 0.95 ) ) } );
					emitSprite( relKly, rad.negate(), col.mul( float( gCount ) ), uint( 0 ), kindU, l0, uint( 0 ), uint( 0 ), uint( 0 ), gCount, false, uint( 0 ), gCount, isHostBranch.and( this.hostL12.equal( uint( 0 ) ) ).and( this.hostL3.equal( uint( 0 ) ) ) );

				} );

			} );

		} )().compute( L0_COUNT ).setName( 'UniverseLOD / Select L0' );

		const clampQ1 = Fn( () => {

			const n = atomicLoad( q1Count.element( 0 ) );
			If( n.greaterThan( uint( MAX_Q1 ) ), () => {

				atomicStore( q1Count.element( 0 ), uint( MAX_Q1 ) );

			} );

		} )().compute( 1 ).setName( 'UniverseLOD / Clamp Q1' );

		// Pass 2: Expand L0 -> L1 — uses 7 storage buffers (l0Data, drawData, drawArgs, censusBuf, q1Buf, q2Buf, q2Count)
		const expandL1 = Fn( () => {

			const job = q1Buf.element( instanceIndex.div( uint( 64 ) ) ).toVar();
			const l1 = instanceIndex.mod( uint( 64 ) );
			const k1 = job.y;

			If( l1.lessThan( k1 ), () => {

				const l0 = job.x;
				const blend1 = float( job.z ).mul( 1.0 / 65535.0 );
				const base = l0.mul( uint( 3 ) );
				const pHi = l0Data.element( base );
				const pLo = l0Data.element( base.add( uint( 1 ) ) );
				const aMeta = l0Data.element( base.add( uint( 2 ) ) );
				const pGalaxies = uint( pLo.w );
				const pPos = pHi.xyz.sub( originHi ).add( pLo.xyz.sub( originLo ) );
				const pWorld = pHi.xyz.add( pLo.xyz );
				const hSeed1 = uHash2( { a: l0, b: saltU.bitXor( uint( 0x517cc1b7 ) ) } );

				const res1 = uEvalBranch( {
					pPos, pWorldPos: pWorld, pAxis: aMeta.xyz, pRad: pHi.w, pMeta: aMeta.w,
					pGalaxies, c: l1, hashSeed: hSeed1
				} ).toVar();

				const pos1 = res1.element( 0 ).xyz;
				const g1 = uint( res1.element( 0 ).w );
				const rad1 = res1.element( 1 ).w;
				const meta1 = res1.element( 2 ).x;
				const pKind = uint( res1.element( 2 ).y );
				const kind1 = uint( meta1.floor() );
				const heat1 = meta1.fract();

				If( g1.greaterThan( uint( 0 ) ), () => {

					const parentFull = k1.equal( uint( 64 ) ).and( job.z.greaterThanEqual( uint( 65500 ) ) );
					const isLastFading = l1.equal( k1.sub( uint( 1 ) ) ).and( parentFull.not() );
					const isAnchor = l1.equal( uint( 0 ) );

					const unexp1 = isAnchor.and( parentFull.not() ).select(
						uUnexpanded64( { parentCount: pGalaxies, activeCount: k1, kind: pKind } ),
						uint( 0 )
					);
					const lastG1 = isAnchor.and( parentFull.not() ).select(
						uPartCount64( { parentCount: pGalaxies, c: k1.sub( uint( 1 ) ), kind: pKind } ),
						uint( 0 )
					);
					const fade1 = isLastFading.select( blend1, float( 1.0 ) );
					const repGalaxies = g1.add( unexp1 );
					const effFluxG = float( g1 ).mul( fade1 ).add( float( unexp1 ) ).add( float( lastG1 ).mul( blend1.oneMinus() ) );

					const scenePos = toScenePos( pos1 );
					const viewPos = worldToView.mul( vec4( scenePos, 1 ) ).xyz.toVar();
					const padScene = rad1.mul( 1.9 ).mul( worldScale );
					const clip = projView.mul( vec4( scenePos, 1 ) ).toVar();
					const padClip = padScene.mul( 2.6 );

					const isHostBranch = l0.equal( this.hostL0 ).and( l1.equal( this.hostL12.bitAnd( uint( 255 ) ) ) );
					const nearFrustum = clip.xy.abs().lessThanEqual( margin.mul( clip.w.max( 0.001 ) ).add( padClip ) ).all()
						.and( viewPos.z.lessThanEqual( padScene ) );

					If( nearFrustum.or( isHostBranch ), () => {

						const distKly = viewPos.length().div( worldScale.max( 1e-12 ) );
						const dEff = distKly.sub( rad1.mul( 0.85 ) ).max( 1.0 );
						const projPx = rad1.mul( focalKly ).div( dEff ).mul( splitScale );
						const area2 = projPx.div( SPLIT1_LO ).pow2().clamp( 1.0, 64.0 ).toVar();

						If( parentFull.and( area2.greaterThan( 1.001 ) ).and( g1.greaterThan( uint( 1 ) ) ), () => {

							const k2 = uint( area2.ceil() ).min( uint( 64 ) ).toVar();
							const blend2 = smoothstep( 0.0, 1.0, area2.sub( float( k2.sub( uint( 1 ) ) ) ) );
							const qSlot = atomicAdd( q2Count.element( 0 ), uint( 1 ) ).toVar();
							If( qSlot.lessThan( uint( MAX_Q2 ) ), () => {

								q2Buf.element( qSlot ).assign( uvec4( l0, l1, k2, blend2.mul( 65535.0 ).round().toUint() ) );

							} ).Else( () => {

								const col = uWebColor( { heat: heat1, light: float( 0.55 ).add( heat1.mul( 0.95 ) ) } );
								emitSprite( pos1, rad1.negate(), col.mul( effFluxG ), uint( 1 ), kind1, l0, l1, uint( 0 ), uint( 0 ), repGalaxies, false, uint( 0 ), repGalaxies, isHostBranch.and( this.hostL12.shiftRight( uint( 8 ) ).equal( uint( 0 ) ) ).and( this.hostL3.equal( uint( 0 ) ) ) );

							} );

						} ).Else( () => {

							const col = uWebColor( { heat: heat1, light: float( 0.55 ).add( heat1.mul( 0.95 ) ) } );
							emitSprite( pos1, rad1.negate(), col.mul( effFluxG ), uint( 1 ), kind1, l0, l1, uint( 0 ), uint( 0 ), repGalaxies, false, uint( 0 ), repGalaxies, isHostBranch.and( this.hostL12.shiftRight( uint( 8 ) ).equal( uint( 0 ) ) ).and( this.hostL3.equal( uint( 0 ) ) ) );

						} );

					} );

				} );

			} );

		} )().compute( disp1, [ 64 ] ).setName( 'UniverseLOD / Expand L1' );

		const clampQ2 = Fn( () => {

			const n = atomicLoad( q2Count.element( 0 ) );
			If( n.greaterThan( uint( MAX_Q2 ) ), () => {

				atomicStore( q2Count.element( 0 ), uint( MAX_Q2 ) );

			} );

		} )().compute( 1 ).setName( 'UniverseLOD / Clamp Q2' );

		// Pass 3: Expand L1 -> L2 — uses 7 storage buffers (l0Data, drawData, drawArgs, censusBuf, q2Buf, q3Buf, q3Count)
		const expandL2 = Fn( () => {

			const job = q2Buf.element( instanceIndex.div( uint( 64 ) ) ).toVar();
			const l2 = instanceIndex.mod( uint( 64 ) );
			const k2 = job.z;

			If( l2.lessThan( k2 ), () => {

				const l0 = job.x;
				const l1 = job.y;
				const blend2 = float( job.w ).mul( 1.0 / 65535.0 );
				const base = l0.mul( uint( 3 ) );
				const pHi = l0Data.element( base );
				const pLo = l0Data.element( base.add( uint( 1 ) ) );
				const aMeta = l0Data.element( base.add( uint( 2 ) ) );
				const pGalaxies = uint( pLo.w );
				const pPos = pHi.xyz.sub( originHi ).add( pLo.xyz.sub( originLo ) );
				const pWorld = pHi.xyz.add( pLo.xyz );

				const hSeed1 = uHash2( { a: l0, b: saltU.bitXor( uint( 0x517cc1b7 ) ) } );
				const res1 = uEvalBranch( {
					pPos, pWorldPos: pWorld, pAxis: aMeta.xyz, pRad: pHi.w, pMeta: aMeta.w,
					pGalaxies, c: l1, hashSeed: hSeed1
				} ).toVar();
				const pos1 = res1.element( 0 ).xyz;
				const g1 = uint( res1.element( 0 ).w );
				const axis1 = res1.element( 1 ).xyz;
				const rad1 = res1.element( 1 ).w;
				const meta1 = res1.element( 2 ).x;
				const world1 = pos1.add( originHi ).add( originLo );

				const hSeed2 = uHash3( { a: l0, b: l1, c: saltU.bitXor( uint( 0x243f6a88 ) ) } );
				const res2 = uEvalBranch( {
					pPos: pos1, pWorldPos: world1, pAxis: axis1, pRad: rad1, pMeta: meta1,
					pGalaxies: g1, c: l2, hashSeed: hSeed2
				} ).toVar();

				const pos2 = res2.element( 0 ).xyz;
				const g2 = uint( res2.element( 0 ).w );
				const rad2 = res2.element( 1 ).w;
				const meta2 = res2.element( 2 ).x;
				const pKind1 = uint( res2.element( 2 ).y );
				const kind2 = uint( meta2.floor() );
				const heat2 = meta2.fract();

				If( g2.greaterThan( uint( 0 ) ), () => {

					const parentFull = k2.equal( uint( 64 ) ).and( job.w.greaterThanEqual( uint( 65500 ) ) );
					const isLastFading = l2.equal( k2.sub( uint( 1 ) ) ).and( parentFull.not() );
					const isAnchor = l2.equal( uint( 0 ) );

					const unexp2 = isAnchor.and( parentFull.not() ).select(
						uUnexpanded64( { parentCount: g1, activeCount: k2, kind: pKind1 } ),
						uint( 0 )
					);
					const lastG2 = isAnchor.and( parentFull.not() ).select(
						uPartCount64( { parentCount: g1, c: k2.sub( uint( 1 ) ), kind: pKind1 } ),
						uint( 0 )
					);
					const fade2 = isLastFading.select( blend2, float( 1.0 ) );
					const repGalaxies = g2.add( unexp2 );
					const effFluxG = float( g2 ).mul( fade2 ).add( float( unexp2 ) ).add( float( lastG2 ).mul( blend2.oneMinus() ) );

					const scenePos = toScenePos( pos2 );
					const viewPos = worldToView.mul( vec4( scenePos, 1 ) ).xyz.toVar();
					const padScene = rad2.mul( 1.7 ).mul( worldScale );
					const clip = projView.mul( vec4( scenePos, 1 ) ).toVar();
					const padClip = padScene.mul( 2.6 );

					const packedL12 = l1.bitOr( l2.shiftLeft( uint( 8 ) ) );
					const isHostBranch = l0.equal( this.hostL0 ).and( packedL12.equal( this.hostL12 ) );
					const nearFrustum = clip.xy.abs().lessThanEqual( margin.mul( clip.w.max( 0.001 ) ).add( padClip ) ).all()
						.and( viewPos.z.lessThanEqual( padScene ) );

					If( nearFrustum.or( isHostBranch ), () => {

						const distKly = viewPos.length().div( worldScale.max( 1e-12 ) );
						const dEff = distKly.sub( rad2.mul( 0.85 ) ).max( 1.0 );
						const projPx = rad2.mul( focalKly ).div( dEff ).mul( splitScale );
						const area3 = projPx.div( SPLIT2_LO ).pow2().clamp( 1.0, float( g2 ) ).toVar();

						If( parentFull.and( area3.greaterThan( 1.001 ) ).and( g2.greaterThan( uint( 1 ) ) ), () => {

							const k3 = uint( area3.ceil() ).min( g2 ).toVar();
							const blend3 = smoothstep( 0.0, 1.0, area3.sub( float( k3.sub( uint( 1 ) ) ) ) );
							const qSlot = atomicAdd( q3Count.element( 0 ), uint( 1 ) ).toVar();
							If( qSlot.lessThan( uint( MAX_Q3 ) ), () => {

								q3Buf.element( qSlot ).assign( uvec4( l0, packedL12, k3, blend3.mul( 65535.0 ).round().toUint() ) );

							} ).Else( () => {

								const col = uWebColor( { heat: heat2, light: float( 0.55 ).add( heat2.mul( 0.95 ) ) } );
								emitSprite( pos2, rad2.negate(), col.mul( effFluxG ), uint( 2 ), kind2, l0, l1, l2, uint( 0 ), repGalaxies, false, uint( 0 ), repGalaxies, isHostBranch.and( this.hostL3.equal( uint( 0 ) ) ) );

							} );

						} ).Else( () => {

							const col = uWebColor( { heat: heat2, light: float( 0.55 ).add( heat2.mul( 0.95 ) ) } );
							emitSprite( pos2, rad2.negate(), col.mul( effFluxG ), uint( 2 ), kind2, l0, l1, l2, uint( 0 ), repGalaxies, false, uint( 0 ), repGalaxies, isHostBranch.and( this.hostL3.equal( uint( 0 ) ) ) );

						} );

					} );

				} );

			} );

		} )().compute( disp2, [ 64 ] ).setName( 'UniverseLOD / Expand L2' );

		const clampQ3 = Fn( () => {

			const n = atomicLoad( q3Count.element( 0 ) );
			If( n.greaterThan( uint( MAX_Q3 ) ), () => {

				atomicStore( q3Count.element( 0 ), uint( MAX_Q3 ) );

			} );

		} )().compute( 1 ).setName( 'UniverseLOD / Clamp Q3' );

		// Pass 4: Expand L2 -> L3 individual real galaxies — uses 5 storage buffers (l0Data, drawData, drawArgs, censusBuf, q3Buf)
		const expandL3 = Fn( () => {

			const job = q3Buf.element( instanceIndex.div( uint( 64 ) ) ).toVar();
			const lid = instanceIndex.mod( uint( 64 ) );
			const l0 = job.x;
			const l1 = job.y.bitAnd( uint( 255 ) );
			const l2 = job.y.shiftRight( uint( 8 ) );
			const k3 = job.z;
			const blend3 = float( job.w ).mul( 1.0 / 65535.0 );

			const base = l0.mul( uint( 3 ) );
			const pHi = l0Data.element( base );
			const pLo = l0Data.element( base.add( uint( 1 ) ) );
			const aMeta = l0Data.element( base.add( uint( 2 ) ) );
			const pGalaxies = uint( pLo.w );
			const pPos = pHi.xyz.sub( originHi ).add( pLo.xyz.sub( originLo ) );
			const pWorld = pHi.xyz.add( pLo.xyz );

			const hSeed1 = uHash2( { a: l0, b: saltU.bitXor( uint( 0x517cc1b7 ) ) } );
			const res1 = uEvalBranch( {
				pPos, pWorldPos: pWorld, pAxis: aMeta.xyz, pRad: pHi.w, pMeta: aMeta.w,
				pGalaxies, c: l1, hashSeed: hSeed1
			} ).toVar();
			const pos1 = res1.element( 0 ).xyz;
			const g1 = uint( res1.element( 0 ).w );
			const axis1 = res1.element( 1 ).xyz;
			const rad1 = res1.element( 1 ).w;
			const meta1 = res1.element( 2 ).x;
			const world1 = pos1.add( originHi ).add( originLo );

			const hSeed2 = uHash3( { a: l0, b: l1, c: saltU.bitXor( uint( 0x243f6a88 ) ) } );
			const res2 = uEvalBranch( {
				pPos: pos1, pWorldPos: world1, pAxis: axis1, pRad: rad1, pMeta: meta1,
				pGalaxies: g1, c: l2, hashSeed: hSeed2
			} ).toVar();
			const pos2 = res2.element( 0 ).xyz;
			const m3 = uint( res2.element( 0 ).w );
			const axis2 = res2.element( 1 ).xyz;
			const rad2 = res2.element( 1 ).w;
			const meta2 = res2.element( 2 ).x;
			const kind2 = uint( meta2.floor() );
			const heat2 = meta2.fract();

			const unexp3 = m3.greaterThan( k3 ).select( m3.sub( k3 ), uint( 0 ) );
			const isHostCluster = l0.equal( this.hostL0 ).and( job.y.equal( this.hostL12 ) );

			Loop( { start: lid, end: k3, type: 'uint', update: 64 }, ( { i: l3 } ) => {

				const leaf = uEvalLeaf( {
					pPos: pos2, pAxis: axis2, pRad: rad2, pMeta: meta2, m3, l0, l1, l2, l3, salt: saltU
				} ).toVar();
				const gPos = leaf.element( 0 );
				const gCol = leaf.element( 1 );
				const diamKly = leaf.element( 2 ).x;
				const popMil = uint( leaf.element( 2 ).y );

				const isAnchor = l3.equal( uint( 0 ) );
				const isLast = l3.equal( k3.sub( uint( 1 ) ) ).and( k3.lessThan( m3 ) );
				const fade3 = isLast.select( blend3, float( 1.0 ) );
				const repG = isAnchor.select( uint( 1 ).add( unexp3 ), uint( 1 ) );
				const unresG = isAnchor.select( unexp3, uint( 0 ) );
				const extraCol = isAnchor.and( unexp3.greaterThan( uint( 0 ) ) ).select(
					uWebColor( { heat: heat2, light: float( 0.28 ).add( heat2.mul( 0.45 ) ) } ).mul( float( unexp3 ) ),
					vec3( 0.0 )
				);
				const isHost = isHostCluster.and( l3.equal( this.hostL3 ) );

				emitSprite( gPos, diamKly, gCol.mul( fade3 ).add( extraCol ), uint( 3 ), kind2, l0, l1, l2, l3, repG, true, popMil, unresG, isHost );

			} );

		} )().compute( disp3, [ 64 ] ).setName( 'UniverseLOD / Expand L3' );

		const finalizePass = Fn( () => {

			const n = atomicLoad( drawArgs.get( 'instanceCount' ) );
			If( n.greaterThan( uint( MAX_DRAW ) ), () => {

				atomicStore( drawArgs.get( 'instanceCount' ), uint( MAX_DRAW ) );

			} );

		} )().compute( 1 ).setName( 'UniverseLOD / Finalize' );

		this._passes = [ resetPass, selectL0, clampQ1, expandL1, clampQ2, expandL2, clampQ3, expandL3, finalizePass ];
		this._drawCmd = drawCmd;
		this._censusBuf = censusBuf;
		this._drawDataRO = storage( drawData.value, 'uvec4', MAX_DRAW * 3 ).toReadOnly();

		this._buffers = [
			l0Data.value, drawData.value, drawCmd,
			q1Buf.value, disp1, q2Buf.value, disp2, q3Buf.value, disp3, censusBuf.value
		];

		this.mesh = this._buildDrawMesh( uniforms, callbacks );
		this._picker = this._buildPicker( uniforms );

	}

	_buildDrawMesh( uniforms, callbacks ) {

		const {
			worldToDisc, scaleFactor, expansion, focal, skyRange, skyFade, epochLight,
			mapExposure, galaxyBlend, hostAspect, lightLoss, discLight, discBlur,
			localExposure, time, skyTime, armCount, handedness, galaxyPhase, twist,
			spread, coreTintHost, armTintHost
		} = uniforms;
		const { lightFrom, redshiftColour, withinReach } = callbacks;

		const dBase = instanceIndex.mul( uint( 3 ) );
		const rawPos = this._drawDataRO.element( dBase );
		const rawLight = this._drawDataRO.element( dBase.add( uint( 1 ) ) );
		const dataAddr = this._drawDataRO.element( dBase.add( uint( 2 ) ) );

		const relKly = vec3( uintBitsToFloat( rawPos.x ), uintBitsToFloat( rawPos.y ), uintBitsToFloat( rawPos.z ) );
		const sizeField = uintBitsToFloat( rawPos.w );
		const fluxRgb = vec3( uintBitsToFloat( rawLight.x ), uintBitsToFloat( rawLight.y ), uintBitsToFloat( rawLight.z ) );
		const packed0 = dataAddr.x;
		const packed1 = dataAddr.y;
		const l0 = packed0.bitAnd( uint( 0xfffff ) );
		const l1 = packed1.bitAnd( uint( 255 ) );
		const l2 = packed1.shiftRight( uint( 8 ) ).bitAnd( uint( 255 ) );
		const l3 = dataAddr.z;
		const isLocal = packed0.shiftRight( uint( 24 ) ).bitAnd( uint( 1 ) ).equal( uint( 1 ) );
		const isGalaxy = sizeField.greaterThan( 0.0 );

		const centre = worldToDisc.mul( relKly ).mul( scaleFactor ).mul( expansion );
		const view = cameraViewMatrix.mul( vec4( centre, 1 ) ).xyz;
		const pixel = view.z.negate().max( 0.01 ).div( focal );

		// Physical inverse-square photometry (surface-brightness invariant across all 4 nested levels!)
		const distFromEyeKly = relKly.sub( this.eyeRelKly ).length().max( 1.0 );
		const dNorm = distFromEyeKly.mul( 1.0 / 55000.0 );
		const invSq = float( 1.0 ).div( dNorm.pow2().add( 0.0004 ) );

		// Measure light-travel dimming & redshift from the closer of observer-eye or home-host,
		// so flying 30 Gly away to inspect a distant supercluster illuminates it crisply up close
		// while preserving the 46.5 Gly observable light-cone edge from outside the universe!
		const distFromHostKly = relKly.length();
		const lightDistKly = distFromEyeKly.min( distFromHostKly );
		const transfer = lightFrom( lightDistKly );
		const reachMask = withinReach( distFromHostKly );
		// Soften extreme outer-sphere redshift darkening when framing the whole 93 Gly universe so
		// super-strands keep crisp sapphire-white & gold contrast right out to the observable rim.
		const subtleTransfer = mix( transfer, vec4( 1.0, 1.0, 1.0, 0.0 ), float( 0.45 ) );

		const apparentPx = isLocal.select( float( 108.0 ), sizeField.mul( scaleFactor ).mul( expansion ) ).div( pixel );
		const discFraction = isGalaxy.select( smoothstep( 2.4, 11.5, apparentPx ), float( 0.0 ) );

		const rawFlux = fluxRgb.mul( invSq ).mul( this.cameraExposure ).mul( mapExposure );
		const lum = rawFlux.dot( vec3( 0.299, 0.587, 0.114 ) ).max( 1e-7 );
		const compressed = lum.div( lum.mul( 0.28 ).add( 1.0 ) );
		const pointRgb = rawFlux.mul( compressed.div( lum ) );

		const basePtRadius = compressed.add( 1.0 ).log2().mul( 0.68 ).add( 1.38 ).clamp( 1.3, 3.8 );
		const blur = mix( float( 12.0 ), float( 4.5 ), smoothstep( 16000.0, 260000.0, skyRange.div( scaleFactor ) ) ).mul( discBlur );
		const galaxyRadius = apparentPx.pow2().add( blur.mul( discFraction.oneMinus() ) ).sqrt();
		const filteredPt = basePtRadius.pow2().add( 2.25 ).sqrt();
		const radiusPx = isGalaxy.select( mix( filteredPt, galaxyRadius, discFraction ), filteredPt );
		const areaComp = isGalaxy.select(
			mix( basePtRadius.div( filteredPt ).pow2(), float( 1.0 ), discFraction ),
			basePtRadius.div( filteredPt ).pow2()
		);

		const df = uDiscFrame( { l0, l1, l2, l3, salt: this._saltU } ).toVar();
		const col0 = df.element( 0 );
		const col1 = df.element( 1 );
		const col2 = df.element( 2 );
		const col3 = df.element( 3 );
		const gBasis = col0.xyz;
		const gNormal = col1.xyz;
		const gAspect = isLocal.select( hostAspect, col0.w );

		const plane = gBasis.mul( positionLocal.x ).add( gBasis.cross( gNormal ).mul( positionLocal.y ) );
		const axisV = cameraViewMatrix.mul( vec4( worldToDisc.mul( gNormal ), 0 ) ).xyz;
		const vertV = cameraViewMatrix.mul( vec4( worldToDisc.mul( plane ), 0 ) ).xyz;
		const side = axisV.z.lessThan( 0.0 ).select( - 1.0, 1.0 );
		const face = vertV.xy.sub( axisV.xy.mul( side.mul( vertV.z ).div( axisV.z.abs().add( 1.0 ) ) ) );
		const ratio = axisV.z.pow2().add( axisV.xy.dot( axisV.xy ).mul( gAspect.pow2() ) ).sqrt();
		const minor = axisV.xy.dot( face ).div( axisV.xy.dot( axisV.xy ).max( 1e-6 ) );
		const projected = face.sub( axisV.xy.mul( minor ).mul( ratio.oneMinus() ).mul( discFraction ) );
		const billboard = vec2( positionLocal.x, positionLocal.y );
		const quadDir = mix( billboard, projected, discFraction );
		const offset = cameraWorldMatrix.mul( vec4( quadDir, 0, 0 ) ).xyz;

		const localFade = isLocal.select( galaxyBlend, float( 1.0 ) );
		const visFade = skyFade.mul( epochLight ).mul( localFade ).mul( reachMask );
		const extent = radiusPx.mul( pixel ).mul( visFade.greaterThan( 0.0 ).select( 1.0, 0.0 ) );

		const mat = new MeshBasicNodeMaterial( { transparent: true, depthWrite: false, blending: AdditiveBlending } );
		mat.side = DoubleSide;
		mat.positionNode = centre.add( offset.mul( extent ) );

		const ptShifted = redshiftColour( pointRgb, subtleTransfer ).mul( visFade ).mul( areaComp ).mul( localExposure );
		const localBoost = smoothstep( 18000.0, 210000.0, view.length().div( scaleFactor ) ).oneMinus().mul( 1.6 ).add( 1.0 );
		const receivedDisc = isLocal.select( float( 1.0 ), apparentPx.div( radiusPx.max( 0.001 ) ).pow2().pow( lightLoss ).mul( discLight ) );
		const discFade = varying( visFade.mul( receivedDisc ).mul( localBoost ) );
		const vPtColor = varying( ptShifted );
		const vFrac = varying( discFraction );

		const r = uv().length();
		const r2 = uv().dot( uv() );
		const speck = r2.mul( - 8.5 ).exp().mul( 0.72 ).add( r2.mul( - 3.2 ).exp().mul( 0.14 ) );

		const disc = r.mul( - 4.2 ).exp().mul( smoothstep( 0.68, 1.0, r ).oneMinus() );
		const core = r.pow2().mul( - 135.0 ).exp();
		const gArms = varying( isLocal.select( armCount, col1.w ) );
		const gDir = varying( isLocal.select( handedness, col2.z.sign() ) );
		const gTime = varying( isLocal.select( time, skyTime.mul( col2.z.abs() ) ) );
		const gPhase = varying( isLocal.select( galaxyPhase, col2.w ) );
		const gTwist = varying( isLocal.select( twist, col2.x ) );
		const gSpread = varying( isLocal.select( spread, col2.y ) );
		const radiusInDisc = r.mul( 108.0 );
		const phase = atan( uv().y, uv().x ).mul( gDir )
			.add( gTime.mul( 0.062 ) ).add( gTime.div( gTime.abs().add( 32.0 ) ).mul( 1.6 ).mul( r.oneMinus() ) )
			.sub( gPhase )
			.sub( radiusInDisc.div( 14.0 ).add( 1.0 ).log().mul( 3.7 ).mul( gTwist ) );
		const armsWave = cos( phase.mul( gArms.abs() ) ).mul( 0.5 ).add( 0.5 ).pow( float( 4.0 ).div( gSpread ) );
		const warm = varying( redshiftColour( isLocal.select( coreTintHost, col3.xyz ).mul( 0.65 ).add( 0.35 ), transfer ).mul( localExposure ) );
		const cold = varying( redshiftColour( isLocal.select( armTintHost, uDiscArmTint( { kindCode: col3.w } ) ).mul( 0.78 ).add( 0.22 ), transfer ).mul( localExposure ) );
		const shape = gArms.greaterThan( 0.0 ).select(
			cold.mul( disc ).mul( armsWave.mul( 2.0 ).add( 0.26 ) ).add( warm.mul( core ).mul( 1.8 ) ),
			gArms.equal( 0.0 ).select( warm.mul( disc.add( core ) ), cold.mul( disc ).mul( armsWave.add( 0.6 ) ) )
		);

		mat.colorNode = mix( vPtColor.mul( speck ), discFade.mul( shape ), vFrac );

		const triangle = new BufferGeometry();
		triangle.setAttribute( 'position', new Float32BufferAttribute( [ 0, 2, 0, - 1.7320508, - 1, 0, 1.7320508, - 1, 0 ], 3 ) );
		triangle.setAttribute( 'uv', new Float32BufferAttribute( [ 0, 2, - 1.7320508, - 1, 1.7320508, - 1 ], 2 ) );
		triangle.setIndirect( this._drawCmd );

		const mesh = new Mesh( triangle, mat );
		mesh.count = MAX_DRAW;
		mesh.frustumCulled = false;
		return mesh;

	}

	_buildPicker( uniforms ) {

		const { worldToDisc, scaleFactor, expansion } = uniforms;
		const live = storage( this._drawCmd, 'uint', 4 ).toReadOnly().element( 1 );
		const projection = uniform( new Matrix4() );
		const cursor = uniform( new Vector4() );
		const winner = attributeArray( 1, 'uint' ).toAtomic().element( 0 );
		const result = attributeArray( 2, 'vec4' );
		const miss = uint( 0xffffffff );

		const reset = Fn( () => {

			atomicStore( winner, miss );

		} )().compute( 1 ).setName( 'UniverseLOD / Pick Reset' );

		const search = Fn( () => {

			If( instanceIndex.lessThan( live ), () => {

				const dBase = instanceIndex.mul( uint( 3 ) );
				const rawPos = this._drawDataRO.element( dBase );
				const rawLight = this._drawDataRO.element( dBase.add( uint( 1 ) ) );
				const relKly = vec3( uintBitsToFloat( rawPos.x ), uintBitsToFloat( rawPos.y ), uintBitsToFloat( rawPos.z ) );
				const fluxRgb = vec3( uintBitsToFloat( rawLight.x ), uintBitsToFloat( rawLight.y ), uintBitsToFloat( rawLight.z ) );
				const scenePos = worldToDisc.mul( relKly ).mul( scaleFactor ).mul( expansion );
				const clip = projection.mul( vec4( scenePos, 1 ) ).toVar();
				const visible = clip.w.greaterThan( 0.0 ).and( clip.xy.abs().lessThan( vec2( clip.w ) ).all() );

				If( visible, () => {

					const distPx = clip.xy.div( clip.w ).mul( cursor.zw ).sub( cursor.xy ).length().toVar();
					If( distPx.lessThanEqual( 18.0 ), () => {

						const distKly = relKly.sub( this.eyeRelKly ).length().max( 1.0 );
						const dNorm = distKly.mul( 1.0 / 55000.0 );
						const flux = fluxRgb.length().div( dNorm.pow2().add( 0.0004 ) ).mul( this.cameraExposure );
						const brightBonus = flux.add( 1.0 ).log2().clamp( 0.0, 6.0 ).mul( 1.1 );
						// True logarithmic depth preference (immune to near/far f32 depth collapse!)
						const depthPenalty = distKly.log2().mul( 0.25 );
						const score = distPx.add( depthPenalty ).sub( brightBonus ).clamp( 0.0, 28.0 );
						const rank = uint( score.mul( 4094.0 / 28.0 ).round() );
						atomicMin( winner, rank.shiftLeft( uint( 20 ) ).bitOr( instanceIndex ) );

					} );

				} );

			} );

		} )().compute( MAX_DRAW ).setName( 'UniverseLOD / Pick Search' );

		const resolve = Fn( () => {

			const packed = atomicLoad( winner ).toVar();
			result.element( 0 ).assign( vec4( - 1.0 ) );
			result.element( 1 ).assign( vec4( 0.0 ) );
			If( packed.notEqual( miss ), () => {

				const idx = packed.bitAnd( uint( 0xfffff ) );
				const dBase = idx.mul( uint( 3 ) );
				const rawPos = this._drawDataRO.element( dBase );
				const addr = this._drawDataRO.element( dBase.add( uint( 2 ) ) );
				const packed0 = addr.x;
				const packed1 = addr.y;
				const l0 = packed0.bitAnd( uint( 0xfffff ) );
				const level = packed0.shiftRight( uint( 20 ) ).bitAnd( uint( 3 ) );
				const l1 = packed1.bitAnd( uint( 255 ) );
				const l2 = packed1.shiftRight( uint( 8 ) ).bitAnd( uint( 255 ) );
				const l3 = addr.z;
				result.element( 0 ).assign( vec4( float( l0 ), float( l1 ), float( l2 ), float( l3 ) ) );
				result.element( 1 ).assign( vec4( uintBitsToFloat( rawPos.x ), uintBitsToFloat( rawPos.y ), uintBitsToFloat( rawPos.z ), float( level ) ) );

			} );

		} )().compute( 1 ).setName( 'UniverseLOD / Pick Resolve' );

		this._buffers.push( winner.value, result.value );
		return { projection, cursor, passes: [ reset, search, resolve ], result };

	}

	setOrigin( worldKly, hostAddress = this.hostAddress ) {

		this.originKly = [ worldKly[ 0 ], worldKly[ 1 ], worldKly[ 2 ] ];
		const xHi = Math.fround( worldKly[ 0 ] ), yHi = Math.fround( worldKly[ 1 ] ), zHi = Math.fround( worldKly[ 2 ] );
		const xLo = Math.fround( worldKly[ 0 ] - xHi ), yLo = Math.fround( worldKly[ 1 ] - yHi ), zLo = Math.fround( worldKly[ 2 ] - zHi );
		this.originHi.value.set( xHi, yHi, zHi );
		this.originLo.value.set( xLo, yLo, zLo );
		this.hostAddress = { ...hostAddress };
		this.hostL0.value = hostAddress.l0;
		this.hostL12.value = ( hostAddress.l1 & 255 ) | ( ( hostAddress.l2 & 255 ) << 8 );
		this.hostL3.value = hostAddress.l3;

	}

	update( renderer, camera, { worldToDisc, scaleFactor, expansion, height, rangeKly, quality = 1 } ) {

		camera.updateWorldMatrix( true, false );
		this._projView.value.multiplyMatrices( camera.projectionMatrix, camera.matrixWorldInverse );
		this._worldToView.value.copy( camera.matrixWorldInverse );
		this._margin.value.set( 1 + 96 / Math.max( 1, height * camera.aspect ), 1 + 96 / Math.max( 1, height ) );

		const effScale = Math.max( 1e-12, scaleFactor * Math.max( expansion, 0.001 ) );
		this._worldScale.value = effScale;
		this._focalKly.value = height * camera.projectionMatrix.elements[ 5 ] * 0.5;
		this.splitScale.value = Math.max( 0.45, Math.min( 1.25, quality ) );

		const invRot = _tmpMat3.copy( worldToDisc ).transpose();
		_tmpVec3.copy( camera.position ).applyMatrix3( invRot ).divideScalar( effScale );
		this.eyeRelKly.value.copy( _tmpVec3 );

		// Smooth physical exposure curve across all 6 orders of magnitude:
		// Whole 93 Gly universe (130 Gly) shines crisply at ~1.65; mid-range cosmic web & super-web
		// holds ~0.95-1.15; nearby cluster views hold ~0.95 so resolved 3D spiral/elliptical discs pop!
		const logRange = Math.log10( Math.max( 1000, rangeKly ) ); // 3 (1 Mly) .. 8.15 (140 Gly)
		const farLift = Math.max( 0, Math.min( 1, ( logRange - 7.3 ) / 0.85 ) ); // ramps smoothly 20 Gly -> 140 Gly
		const nearTame = Math.max( 0, Math.min( 1, ( 5.7 - logRange ) / 1.5 ) ); // gentle calm below 500 Mly
		this.cameraExposure.value = 1.05 + 0.85 * farLift - 0.30 * nearTame;

		renderer.compute( this._passes );

	}

	async pick( renderer, camera, x, y, options = {} ) {

		const { projection, cursor, passes, result } = this._picker;
		const rect = renderer.domElement.getBoundingClientRect();
		cursor.value.set( x - rect.left - rect.width / 2, y - rect.top - rect.height / 2, rect.width / 2, - rect.height / 2 );
		projection.value.multiplyMatrices( camera.projectionMatrix, camera.matrixWorldInverse );
		renderer.compute( passes );

		const data = new Float32Array( await renderer.getArrayBufferAsync( result.value ) );
		if ( data[ 0 ] < 0 ) return null;

		const l0 = Math.round( data[ 0 ] );
		const l1 = Math.round( data[ 1 ] );
		const l2 = Math.round( data[ 2 ] );
		const l3 = Math.round( data[ 3 ] );
		const level = Math.round( data[ 7 ] );
		const addr = { l0, l1, l2, l3 };
		const info = nodeAt( this.roots, addr, level, options );
		return {
			...info,
			relKly: [ data[ 4 ], data[ 5 ], data[ 6 ] ]
		};

	}

	async readCensus( renderer, abundance = 1 ) {

		const raw = new Uint32Array( await renderer.getArrayBufferAsync( this._censusBuf.value ) );
		const visibleGalaxies = BigInt( raw[ 0 ] ) * 1000n + BigInt( raw[ 1 ] );
		const l3StarMillions = BigInt( raw[ 2 ] ) * 1000n + BigInt( raw[ 3 ] );
		const unresGalaxies = BigInt( raw[ 4 ] ) * 1000n + BigInt( raw[ 5 ] );
		const meanStars = BigInt( Math.round( MEAN_STARS_PER_GALAXY * abundance ) );
		const l3Stars = BigInt( Math.round( Number( l3StarMillions ) * abundance ) ) * 1000000n;
		const visibleStars = l3Stars + unresGalaxies * meanStars;
		return {
			visibleGalaxies: Number( visibleGalaxies ),
			visibleGalaxiesBig: visibleGalaxies,
			visibleStars,
			totalGalaxies: this.roots.totalGalaxies,
			totalStars: BigInt( this.roots.totalGalaxies ) * meanStars
		};

	}

	async readSpriteCount( renderer ) {

		const raw = new Uint32Array( await renderer.getArrayBufferAsync( this._drawCmd ) );
		return raw[ 1 ];

	}

	dispose() {

		for ( const pass of this._passes ) pass.dispose();
		for ( const pass of this._picker.passes ) pass.dispose();
		for ( const buf of this._buffers ) buf.dispose();
		this.mesh.geometry.dispose();
		this.mesh.material.dispose();

	}

}

const _tmpMat3 = new Matrix3();
const _tmpVec3 = new Vector3();
