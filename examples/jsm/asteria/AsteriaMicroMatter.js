// The sub-nanometre layers of Asteria's shrink descent: molecules and crystal
// lattices, one atom's quantum probability cloud, the vast emptiness inside it,
// its packed nucleus, one proton or neutron with live QCD colour charge and a
// writhing gluon field, a point-like quark that loses detail past the 1e-19 m
// measurement boundary, increasingly turbulent quantum foam, and the calm
// Planck-length floor.
//
// Every geometry, material and TSL node graph is created once when
// createMatterLayers() runs so renderer.compileAsync() warms everything while
// the ship is landed. Changing landing site or picked target only updates
// uniforms and fixed-capacity instance buffers.
import * as THREE from 'three/webgpu';
import {
	attribute, cos, exp, float, fract, max, mix, modelWorldMatrix, normalView,
	positionGeometry, positionViewDirection, pow, sin, smoothstep, sqrt, uniform,
	uv, varying, vec2, vec3, vec4, wgslFn
} from 'three/tsl';
import {
	atomRadius, colourAt, cpk, isotope, latticeBlock, materials, nucleusLayout, quarks, shells
} from './AsteriaScale.js';

const PLANCK_LOG = Math.log10( 1.616255e-35 );
const TAU = Math.PI * 2;
const MAX_ATOMS = 4096;
const MAX_BONDS = 12288;
const MAX_NEIGHBOURS = 32;
const MAX_NUCLEONS = 320;
const SPECKLE_COUNT = 1400;
const SEA_PAIR_COUNT = 48;
const QUARK_SPARK_COUNT = 24;
const PLANCK_PEARL_COUNT = 160;

const DEFAULT_SPANS = {
	molecule: { top: - 8.3, bottom: - 9.7 },
	atom: { top: - 9.7, bottom: - 11.3 },
	'electron-cloud': { top: - 11.3, bottom: - 13.7 },
	nucleus: { top: - 13.7, bottom: - 14.8 },
	nucleon: { top: - 14.8, bottom: - 16.5 },
	quark: { top: - 16.5, bottom: - 19.5 },
	unexplored: { top: - 19.5, bottom: - 33 },
	planck: { top: - 33, bottom: PLANCK_LOG }
};

// Proton warm coral-red and neutron cool steel grey-blue, matching the nuclear
// regime convention.
const PROTON_RGB = [ 0.92, 0.27, 0.21 ];
const NEUTRON_RGB = [ 0.37, 0.50, 0.68 ];

// Canonical QCD colour charges chosen so red + green + blue sums to neutral white.
const QCD_COLOURS = [
	new THREE.Color().setRGB( 1.0, 0.20, 0.16 ),
	new THREE.Color().setRGB( 0.18, 0.94, 0.34 ),
	new THREE.Color().setRGB( 0.20, 0.48, 1.0 )
];

// Shared scratch objects so update() and pick() never allocate per frame.
const _invQuat = new THREE.Quaternion();
const _relQuat = new THREE.Quaternion();
const _rotMat = new THREE.Matrix4();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _tmpColor = new THREE.Color();
const _tmpVec = new THREE.Vector3();

function seeded( seed ) {

	let state = ( seed >>> 0 ) || 1;
	return () => {

		state = ( state + 0x9e3779b9 ) >>> 0;
		let x = Math.imul( state ^ state >>> 16, 0x7feb352d );
		x = Math.imul( x ^ x >>> 15, 0x846ca68b );
		return ( ( x ^ x >>> 16 ) >>> 0 ) / 4294967296;

	};

}

function wrap( value, span ) {

	const half = span * 0.5;
	return ( ( value + half ) % span + span ) % span - half;

}

function stepBounds( plan, id ) {

	const step = plan?.steps?.find( entry => entry.id === id );
	const fallback = DEFAULT_SPANS[ id ];
	return {
		top: Number.isFinite( step?.top ) ? step.top : fallback.top,
		bottom: Number.isFinite( step?.bottom ) ? step.bottom : fallback.bottom
	};

}

function colourLuminance( hex, fallback = 0.45 ) {

	if ( ! hex ) return fallback;
	_tmpColor.set( hex );
	return 0.2126 * _tmpColor.r + 0.7152 * _tmpColor.g + 0.0722 * _tmpColor.b;

}

// Add self-luminous light without disturbing canvas alpha.
function additive( material, depthTest = false ) {

	material.transparent = true;
	material.depthWrite = false;
	material.depthTest = depthTest;
	material.fog = false;
	material.blending = THREE.CustomBlending;
	material.blendSrc = THREE.SrcAlphaFactor;
	material.blendDst = THREE.OneFactor;
	material.blendSrcAlpha = THREE.ZeroFactor;
	material.blendDstAlpha = THREE.OneFactor;
	return material;

}

// One equilateral triangle tightly enclosing the unit disc (u^2 + v^2 <= 1).
function pointTriangle() {

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( [ - 1.732051, - 1, 0, 1.732051, - 1, 0, 0, 2, 0 ], 3 ) );
	geometry.setAttribute( 'uv', new THREE.Float32BufferAttribute( [ - 1.732051, - 1, 1.732051, - 1, 0, 2 ], 2 ) );
	return geometry;

}

function instancedFrom( base ) {

	const geometry = new THREE.InstancedBufferGeometry();
	geometry.copy( base );
	base.dispose();
	return geometry;

}

// Express the micro camera and billboard axes in a layer's local space.
function cameraInLocal( camera, group, scale, outEye, outBillboard, outForward ) {

	const safeScale = Math.max( scale, 1e-12 );
	if ( camera ) {

		_invQuat.copy( group.quaternion ).invert();
		outEye.copy( camera.position ).sub( group.position ).applyQuaternion( _invQuat ).divideScalar( safeScale );
		_relQuat.copy( _invQuat ).multiply( camera.quaternion );
		_rotMat.makeRotationFromQuaternion( _relQuat );
		if ( outBillboard ) outBillboard.setFromMatrix4( _rotMat );
		if ( outForward ) outForward.set( 0, 0, 1 ).applyQuaternion( _relQuat ).normalize();

	} else {

		outEye.set( 0, 0.8 / safeScale, 0 );
		if ( outBillboard ) outBillboard.identity();
		if ( outForward ) outForward.set( 0, 1, 0 );

	}

}

// View-centre ray in a layer's local space for picking atoms and nucleons.
function pickRayLocal( camera, group, scale, outOrigin, outDir ) {

	const safeScale = Math.max( scale, 1e-12 );
	if ( camera ) {

		_invQuat.copy( group.quaternion ).invert();
		outOrigin.copy( camera.position ).sub( group.position ).applyQuaternion( _invQuat ).divideScalar( safeScale );
		outDir.set( 0, 0, - 1 ).applyQuaternion( camera.quaternion ).applyQuaternion( _invQuat ).normalize();

	} else {

		outOrigin.set( 0, 1 / safeScale, 0 );
		outDir.set( 0, - 1, 0 );

	}

}

const FALLBACK_COLOUR = { grey: 0, labels: 1 };

function readColour( frame ) {

	return frame?.colour || colourAt( frame?.s ?? - 10 ) || FALLBACK_COLOUR;

}

// GPU thermal jostling shared between atoms and their bonds so bonds stay
// pinned to moving liquid and glass atoms with zero per-frame CPU work.
function thermalOffset( phase, time, amp ) {

	const a = time.mul( 1.7 ).add( phase.mul( TAU ) );
	const b = time.mul( 2.3 ).add( phase.mul( 19.37 ) );
	const c = time.mul( 1.3 ).add( phase.mul( 37.13 ) );
	return vec3( sin( a ), cos( b ), sin( c ) ).mul( amp );

}

// Turn shells( Z ) into radial and angular subshell weights for the volumetric
// orbital raymarcher. Never rings: spherical s, dumbbell p lobes, clover d.
function describeOrbitals( Z ) {

	const counts = shells( Z ) || [ 2, 6 ];
	const nShells = Math.max( 1, counts.length );
	const outer = counts[ nShells - 1 ] || 1;
	const outerS = Math.min( outer, 2 );

	// Prefer the outermost occupied p and d subshells.
	let pCount = 0, pShell = 0;
	let dCount = 0, dShell = 0;
	for ( let i = 0; i < nShells; i ++ ) {

		const e = counts[ i ];
		const p = Math.min( Math.max( 0, e - 2 ), 6 );
		const d = Math.min( Math.max( 0, e - 8 ), 10 );
		if ( p > 0 ) {

			pCount = p;
			pShell = i + 1;

		}

		if ( d > 0 ) {

			dCount = d;
			dShell = i + 1;

		}

	}

	const rAtom = Math.max( 0.35, ( atomRadius( Z ) || 70 ) * 0.01 );
	const r1s = Math.max( 0.04, Math.min( 0.35 * rAtom, 0.53 / Math.max( 1, Math.pow( Z, 0.72 ) ) ) );
	const pAtOuter = pShell === nShells;
	const rP = pAtOuter ? 0.76 : 0.48;
	const rD = dShell >= nShells - 1 ? 0.64 : 0.42;

	// Partially filled p shells show strong directional dumbbell asymmetry;
	// filled shells still display distinct orthogonal lobe symmetry.
	const pAsym = pCount === 1 ? 0.95 : pCount === 2 ? 0.65 : pCount <= 5 ? 0.42 : 0.16;
	const wS = ( outerS / 2 ) * ( dCount > 0 ? 0.55 : pAtOuter ? 0.62 : 1.05 );
	const wP = pCount > 0 ? ( pAtOuter ? 0.65 + 0.55 * ( pCount / 6 ) : 0.32 ) : 0;
	const wD = dCount > 0 ? 0.55 + 0.75 * ( dCount / 10 ) : 0;

	return { rAtom, r1s, rP, rD, pAsym, wS, wP, wD, nShells };

}

// ---------------------------------------------------------------------------
// Volumetric WGSL raymarchers (compiled once, updated purely via uniforms)
// ---------------------------------------------------------------------------

// Analytical 3D quantum probability density |psi(r, theta, phi)|^2 for one atom.
// Renders concentric s-shell nodes, orthogonal p dumbbell lobes and 3d clovers.
const atomVolume = wgslFn( `
fn atomVolume(
	hit: vec3f,
	eye: vec3f,
	center: vec3f,
	params: vec4f,
	shellA: vec4f,
	shellB: vec4f,
	axis: vec3f,
	baseCol: vec3f,
	colourState: vec4f
) -> vec3f {

	let boundR = params.x;
	let atomR = max( params.y, 0.2 );
	let tClock = params.z;
	let weight = params.w;
	if ( weight <= 0.0005 ) { return vec3f( 0.0 ); }

	let ro = eye - center;
	let pHit = hit - center;
	let dVec = pHit - ro;
	let distToBack = length( dVec );
	let rd = dVec / max( distToBack, 1e-6 );

	let b = dot( ro, rd );
	let c = dot( ro, ro ) - boundR * boundR;
	let disc = max( 0.0, b * b - c );
	let sq = sqrt( disc );
	let tNear = max( 0.0, - b - sq );
	let tFar = min( distToBack, - b + sq );
	if ( tFar <= tNear ) { return vec3f( 0.0 ); }

	// Align orbital lobes with the atom's nearest bond axis.
	let e3 = axis / max( length( axis ), 1e-5 );
	let refVec = select( vec3f( 0.0, 1.0, 0.0 ), vec3f( 1.0, 0.0, 0.0 ), abs( e3.y ) > 0.92 );
	let e1 = normalize( cross( refVec, e3 ) );
	let e2 = cross( e3, e1 );

	let wS = shellA.x;
	let wP = shellA.y;
	let wD = shellA.z;
	let nShells = max( shellA.w, 1.0 );

	let r1s = max( shellB.x, 0.03 );
	let rP = max( shellB.y, 0.2 );
	let rD = max( shellB.z, 0.2 );
	let pAsym = shellB.w;

	let grey = colourState.x;
	let labels = colourState.y;
	let bulkLuma = colourState.z;
	let deepBoost = colourState.w;

	let steps = 28;
	let span = tFar - tNear;
	let dt = span / f32( steps );
	let jitter = fract( sin( dot( rd, vec3f( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 );

	var acc = vec3f( 0.0 );
	for ( var i: i32 = 0; i < 28; i = i + 1 ) {

		let t = tNear + ( f32( i ) + jitter ) * dt;
		let q = ro + rd * t;
		let r = length( q );
		let invR = 1.0 / max( r, 1e-5 );
		let dir = q * invR;
		let ux = dot( dir, e1 );
		let uy = dot( dir, e2 );
		let uz = dot( dir, e3 );
		let ux2 = ux * ux;
		let uy2 = uy * uy;
		let uz2 = uz * uz;

		let rn = r / atomR;
		let edge = 1.0 - smoothstep( boundR * 0.68, boundR, r );

		// Concentric spherical s-shell probability rings (quantum-microscope look).
		let wave = sin( rn * nShells * 3.14159265 );
		let rings = 0.24 + 0.76 * wave * wave;
		let dS = rings * exp( - rn * 1.95 ) * wS;

		// Sculpted 3D p-orbital dumbbells along the bonded axes.
		let rp = rn / rP;
		let pRad = rp * rp * exp( - 2.15 * rp ) * 3.0;
		let pLobe = pow( max( uz2, 0.0001 ), 1.45 ) * ( 1.0 + 0.85 * pAsym )
			+ pow( max( ux2, 0.0001 ), 1.45 ) * ( 1.0 - 0.35 * pAsym )
			+ pow( max( uy2, 0.0001 ), 1.45 ) * ( 1.0 - 0.55 * pAsym );
		let dP = pRad * pLobe * wP;

		// Four-leaf clover d orbitals plus equatorial dz^2 torus.
		let rdNorm = rn / rD;
		let dRad = rdNorm * rdNorm * rdNorm * exp( - 2.85 * rdNorm ) * 5.4;
		let clover = 4.0 * ( ux2 * uy2 + uy2 * uz2 + uz2 * ux2 );
		let dz2 = 0.25 * pow( 3.0 * uz2 - 1.0, 2.0 );
		let dD = dRad * ( clover * 0.86 + dz2 * 0.44 ) * wD;

		// Gentle living quantum phase shimmer.
		let shimmer = 0.90 + 0.10 * sin( rn * 8.5 - tClock * 1.2 + ux * 3.1 + uy * 2.4 );
		let dens = ( dS + dP + dD ) * shimmer * edge;

		let coreMix = clamp( dens * 0.26, 0.0, 0.65 );
		let shellCol = mix( baseCol, vec3f( 0.94, 0.97, 1.0 ), coreMix );
		acc = acc + shellCol * dens * ( dt / atomR ) * 0.62;

	}

	// Analytical inner 1s probability peak so zooming deep inside stays silky smooth.
	let tClosest = clamp( - dot( ro, rd ), tNear, tFar );
	let rClose = length( ro + rd * tClosest );
	let d1s = exp( - rClose / r1s ) * ( 0.48 + 0.42 * deepBoost ) * ( 1.0 - smoothstep( boundR * 0.68, boundR, rClose ) );
	acc = acc + mix( baseCol, vec3f( 0.94, 0.97, 1.0 ), 0.58 ) * d1s;

	let compressed = acc / ( vec3f( 1.0 ) + acc * 0.48 );
	let luma = dot( compressed, vec3f( 0.2126, 0.7152, 0.0722 ) );
	let mono = vec3f( max( luma, luma * bulkLuma * 1.35 ) );
	let mixed = mix( mono, compressed, labels );
	let finalCol = mix( mixed, mono, grey * ( 1.0 - labels ) );
	return finalCol * weight;

}
` );

// Lumpy writhing gluon action-density field (lattice QCD look) plus dynamic
// Y-junction colour-flux tubes joining the three valence quarks.
const nucleonVolume = wgslFn( `
fn nucleonVolume(
	hit: vec3f,
	eye: vec3f,
	centerBound: vec4f,
	q0: vec3f,
	q1: vec3f,
	q2: vec3f,
	c0: vec3f,
	c1: vec3f,
	c2: vec3f,
	bagTint: vec3f,
	state: vec4f
) -> vec3f {

	let center = centerBound.xyz;
	let boundR = centerBound.w;
	let tClock = state.x;
	let bagBlend = state.y;
	let labels = state.z;
	let weight = state.w;
	if ( weight <= 0.0005 ) { return vec3f( 0.0 ); }

	let ro = eye - center;
	let pHit = hit - center;
	let dVec = pHit - ro;
	let distToBack = length( dVec );
	let rd = dVec / max( distToBack, 1e-6 );

	let b = dot( ro, rd );
	let c = dot( ro, ro ) - boundR * boundR;
	let disc = max( 0.0, b * b - c );
	let sq = sqrt( disc );
	let tNear = max( 0.0, - b - sq );
	let tFar = min( distToBack, - b + sq );
	if ( tFar <= tNear ) { return vec3f( 0.0 ); }

	let junction = ( q0 + q1 + q2 ) * 0.3333333;
	let ab0 = q0 - junction;
	let ab1 = q1 - junction;
	let ab2 = q2 - junction;
	let invLen0 = 1.0 / max( dot( ab0, ab0 ), 1e-4 );
	let invLen1 = 1.0 / max( dot( ab1, ab1 ), 1e-4 );
	let invLen2 = 1.0 / max( dot( ab2, ab2 ), 1e-4 );

	let steps = 28;
	let span = tFar - tNear;
	let dt = span / f32( steps );
	let jitter = fract( sin( dot( rd, vec3f( 27.131, 91.773, 53.419 ) ) ) * 43758.5453 );

	var acc = vec3f( 0.0 );
	for ( var i: i32 = 0; i < 28; i = i + 1 ) {

		let t = tNear + ( f32( i ) + jitter ) * dt;
		let q = ro + rd * t;
		let r = length( q );
		let edge = 1.0 - smoothstep( boundR * 0.66, boundR, r );
		let bag = exp( - ( r * r ) / 6.8 ) * edge;

		// Writhing domain-warped topological lumps of gluon action density.
		let w1 = vec3f(
			sin( q.y * 1.45 + tClock * 1.05 ) + cos( q.z * 1.32 - tClock * 0.78 ),
			sin( q.z * 1.50 - tClock * 0.92 ) + cos( q.x * 1.38 + tClock * 0.71 ),
			sin( q.x * 1.42 + tClock * 0.84 ) + cos( q.y * 1.28 - tClock * 0.96 )
		);
		let p1 = q * 1.52 + w1 * 0.44;
		let g1 = dot( sin( p1 ), cos( p1.yzx ) );
		let p2 = p1 * 1.72 - w1 * 0.32 + vec3f( tClock * 0.48, - tClock * 0.39, tClock * 0.33 );
		let g2 = dot( sin( p2 ), cos( p2.zxy ) );
		let field = g1 * 0.68 + g2 * 0.36;

		let lumpPos = pow( max( field - 0.16, 0.0001 ), 2.2 ) * bag;
		let lumpNeg = pow( max( - field - 0.20, 0.0001 ), 2.2 ) * bag;

		// Warped Y-junction colour-flux tubes binding the three valence quarks.
		let qw = q + w1 * 0.15;
		let ap = qw - junction;
		let h0 = clamp( dot( ap, ab0 ) * invLen0, 0.0, 1.0 );
		let h1 = clamp( dot( ap, ab1 ) * invLen1, 0.0, 1.0 );
		let h2 = clamp( dot( ap, ab2 ) * invLen2, 0.0, 1.0 );
		let d0 = ap - ab0 * h0;
		let d1 = ap - ab1 * h1;
		let d2 = ap - ab2 * h2;
		let tube0 = exp( - dot( d0, d0 ) * 3.6 );
		let tube1 = exp( - dot( d1, d1 ) * 3.6 );
		let tube2 = exp( - dot( d2, d2 ) * 3.6 );

		// Blend live quark colours across the tubes and lumps so the centre sums to white.
		let dq0 = q - q0;
		let dq1 = q - q1;
		let dq2 = q - q2;
		let w0 = 1.0 / ( dot( dq0, dq0 ) + 0.55 ) + tube0 * 2.4;
		let w1c = 1.0 / ( dot( dq1, dq1 ) + 0.55 ) + tube1 * 2.4;
		let w2c = 1.0 / ( dot( dq2, dq2 ) + 0.55 ) + tube2 * 2.4;
		let localQcd = ( c0 * w0 + c1 * w1c + c2 * w2c ) / max( w0 + w1c + w2c, 1e-4 );
		let antiQcd = vec3f( 1.0 ) - localQcd * 0.62;

		// Faint outer nucleon skin matching the parent proton/neutron sphere on entry.
		let shellBand = exp( - pow( ( r - 2.55 ) * 1.45, 2.0 ) ) * bagBlend * 0.36;
		let flux = ( tube0 + tube1 + tube2 ) * 0.44 * edge;
		let col = localQcd * ( lumpPos * 0.92 + flux ) + antiQcd * ( lumpNeg * 0.48 ) + bagTint * shellBand;
		acc = acc + col * dt * 0.23;

	}

	let compressed = acc / ( vec3f( 1.0 ) + acc * 0.58 );
	let luma = dot( compressed, vec3f( 0.2126, 0.7152, 0.0722 ) );
	let finalCol = mix( vec3f( luma ), compressed, labels );
	return finalCol * weight;

}
` );

// A quark as an unresolved point of colour charge in its polarized field.
// Past ~1e-19 m, measured drops to 0: fine field detail and vivid colour
// dissolve honestly into dim monochrome uncertainty.
const quarkVolume = wgslFn( `
fn quarkVolume(
	hit: vec3f,
	eye: vec3f,
	centerScale: vec4f,
	qCol: vec3f,
	state: vec4f
) -> vec3f {

	let center = centerScale.xyz;
	let invScale = max( centerScale.w, 1e-12 );
	let boundR = 1.65 * invScale;
	let tClock = state.x;
	let measured = state.y;
	let labels = state.z;
	let weight = state.w;
	if ( weight <= 0.0005 ) { return vec3f( 0.0 ); }

	let ro = eye - center;
	let pHit = hit - center;
	let dVec = pHit - ro;
	let distToBack = length( dVec );
	let rd = dVec / max( distToBack, 1e-6 );

	let b = dot( ro, rd );
	let c = dot( ro, ro ) - boundR * boundR;
	let disc = max( 0.0, b * b - c );
	let sq = sqrt( disc );
	let tNear = max( 0.0, - b - sq );
	let tFar = min( distToBack, - b + sq );
	if ( tFar <= tNear ) { return vec3f( 0.0 ); }

	let steps = 24;
	let span = tFar - tNear;
	let dt = span / f32( steps );
	let dtView = dt / invScale;
	let jitter = fract( sin( dot( rd, vec3f( 41.123, 19.781, 73.913 ) ) ) * 43758.5453 );

	let dimMono = vec3f( 0.42, 0.46, 0.54 );
	let activeCol = mix( dimMono, qCol, measured * labels );
	let antiCol = mix( dimMono, vec3f( 1.0 ) - qCol * 0.72, measured * labels );

	var acc = vec3f( 0.0 );
	for ( var i: i32 = 0; i < 24; i = i + 1 ) {

		let t = tNear + ( f32( i ) + jitter ) * dt;
		// Work in view-width units so the point quark never falsely expands.
		let p = ( ro + rd * t ) / invScale;
		let r = length( p );
		let edge = 1.0 - smoothstep( 1.05, 1.62, r );

		// Swirling polarized colour-charge wisps that dissolve past 1e-19 m.
		let swirl = vec3f(
			sin( p.y * 4.4 + tClock * 1.15 ) + cos( p.z * 3.9 - tClock * 0.9 ),
			sin( p.z * 4.6 - tClock * 1.05 ) + cos( p.x * 4.1 + tClock * 0.85 ),
			sin( p.x * 4.2 + tClock * 0.95 ) + cos( p.y * 3.8 - tClock * 1.1 )
		);
		let pw = p * 5.2 + swirl * 0.55;
		let g = dot( sin( pw ), cos( pw.yzx ) );
		let filaments = pow( max( abs( g ) - 0.15, 0.0001 ), 2.0 ) * measured;

		// Soft featureless haze remains past the measurement limit.
		let radialField = exp( - r * mix( 2.2, 3.6, measured ) ) * ( 0.16 + 0.54 * measured );
		let halo = ( radialField + filaments * exp( - r * 2.4 ) * 0.52 ) * edge;

		let screenBand = smoothstep( 0.16, 0.62, r ) * ( 1.0 - smoothstep( 0.62, 1.35, r ) );
		let col = mix( activeCol, antiCol, screenBand * 0.35 * measured ) * halo;
		acc = acc + col * dtView * 0.45;

	}

	// Exact ray-closest point-like core so it never aliases or falsely expands,
	// softening honestly into dim haze once past ~1e-19 m.
	let tClosest = clamp( - dot( ro, rd ), tNear, tFar );
	let pClose = ( ro + rd * tClosest ) / invScale;
	let rClose2 = dot( pClose, pClose );
	let sharpness = mix( 9.0, 420.0, measured * measured );
	let corePin = exp( - rClose2 * sharpness ) * mix( 0.22, 1.85, measured );
	let coreAura = exp( - rClose2 * mix( 3.2, 28.0, measured ) ) * mix( 0.14, 0.44, measured );
	acc = acc + mix( activeCol, vec3f( 0.96, 0.97, 1.0 ), 0.65 * measured ) * corePin + activeCol * coreAura;

	let compressed = acc / ( vec3f( 1.0 ) + acc * 0.55 );
	return compressed * weight;

}
` );

// Endless quantum foam across the 13.5 unexplored decades: dim, near-monochrome
// spacetime bubbles that grow denser and more turbulent as s falls.
const unexploredVolume = wgslFn( `
fn unexploredVolume(
	ray: vec3f,
	drift: vec3f,
	state: vec4f
) -> vec3f {

	let s = state.x;
	let tClock = state.y;
	let turb = state.z;
	let weight = state.w;
	if ( weight <= 0.0005 ) { return vec3f( 0.0 ); }

	let rd = ray / max( length( ray ), 1e-6 );
	let speed = mix( 0.32, 2.35, turb );
	let warpAmt = mix( 0.22, 0.88, turb );
	let sharpness = mix( 6.6, 4.1, turb );
	let detailMix = mix( 0.18, 0.62, turb );

	// Two Shepard-style log octaves keep zooming seamless over 13.5 decades.
	let phase0 = fract( - s * 0.46 );
	let phase1 = fract( - s * 0.46 + 0.5 );
	let sin0 = sin( phase0 * 3.14159265 );
	let sin1 = sin( phase1 * 3.14159265 );
	let octW0 = sin0 * sin0;
	let octW1 = sin1 * sin1;
	let freq0 = 1.55 * pow( 3.2, 1.0 - phase0 );
	let freq1 = 1.55 * pow( 3.2, 1.0 - phase1 );

	let steps = 22;
	let jitter = fract( sin( dot( rd, vec3f( 17.31, 63.77, 91.19 ) ) ) * 43758.5453 );
	var acc = vec3f( 0.0 );

	for ( var i: i32 = 0; i < 22; i = i + 1 ) {

		let u = ( f32( i ) + jitter ) / f32( steps );
		let t = 0.14 + u * u * 3.3;
		let stepW = ( 0.08 + u * 0.26 ) * smoothstep( 0.0, 0.16, u ) * exp( - t * 0.62 );
		let basePos = rd * t + drift;

		// Octave 0
		let p0 = basePos * freq0;
		let w0 = vec3f(
			sin( p0.y * 1.25 + tClock * speed ),
			sin( p0.z * 1.25 - tClock * speed * 0.87 ),
			sin( p0.x * 1.25 + tClock * speed * 1.13 )
		);
		let pw0 = p0 + w0 * warpAmt;
		let g0a = dot( sin( pw0 ), cos( pw0.yzx ) );
		let g0b = dot( sin( pw0 * 1.85 - w0 * 0.48 + vec3f( tClock * speed * 0.42 ) ), cos( pw0.zxy * 1.85 ) );
		let f0 = g0a + g0b * detailMix;
		let wall0 = exp( - abs( f0 ) * sharpness );
		let pinch0 = pow( max( 1.0 - abs( g0a - g0b * 0.55 ), 0.0001 ), 4.5 ) * mix( 0.12, 0.58, turb );

		// Octave 1
		let p1 = basePos * freq1;
		let w1 = vec3f(
			sin( p1.y * 1.25 - tClock * speed * 0.94 ),
			sin( p1.z * 1.25 + tClock * speed * 1.06 ),
			sin( p1.x * 1.25 - tClock * speed * 0.81 )
		);
		let pw1 = p1 + w1 * warpAmt;
		let g1a = dot( sin( pw1 ), cos( pw1.yzx ) );
		let g1b = dot( sin( pw1 * 1.85 - w1 * 0.48 - vec3f( tClock * speed * 0.37 ) ), cos( pw1.zxy * 1.85 ) );
		let f1 = g1a + g1b * detailMix;
		let wall1 = exp( - abs( f1 ) * sharpness );
		let pinch1 = pow( max( 1.0 - abs( g1a - g1b * 0.55 ), 0.0001 ), 4.5 ) * mix( 0.12, 0.58, turb );

		let wall = wall0 * octW0 + wall1 * octW1;
		let pinch = pinch0 * octW0 + pinch1 * octW1;
		let mist = mix( 0.012, 0.055, turb );

		let col = vec3f( 0.48, 0.52, 0.60 ) * ( wall * 0.62 + mist )
			+ vec3f( 0.56, 0.61, 0.72 ) * pinch * 0.42;
		acc = acc + col * stepW;

	}

	let gain = mix( 0.32, 0.74, turb );
	let compressed = ( acc * gain ) / ( vec3f( 1.0 ) + acc * gain * 0.65 );
	return compressed * weight;

}
` );

// Below 1e-33 m down to the Planck length: turbulence settles into a serene,
// all-encompassing floor of smooth spacetime cells with no finer structure.
const planckVolume = wgslFn( `
fn planckVolume(
	ray: vec3f,
	drift: vec3f,
	state: vec4f
) -> vec3f {

	let s = state.x;
	let tClock = state.y;
	let calm = state.z;
	let weight = state.w;
	if ( weight <= 0.0005 ) { return vec3f( 0.0 ); }

	let rd = ray / max( length( ray ), 1e-6 );
	let slow = tClock * mix( 0.55, 0.20, calm );
	let warpAmt = mix( 0.48, 0.16, calm );

	// Cells gently expand toward the Planck floor then settle at unit cell width.
	let cellFreq = mix( 3.1, 1.95, calm );
	let steps = 24;
	let jitter = fract( sin( dot( rd, vec3f( 31.71, 83.29, 13.47 ) ) ) * 43758.5453 );
	var acc = vec3f( 0.0 );

	for ( var i: i32 = 0; i < 24; i = i + 1 ) {

		let u = ( f32( i ) + jitter ) / f32( steps );
		let t = 0.12 + u * 2.95;
		let stepW = 0.115 * smoothstep( 0.0, 0.12, u ) * exp( - t * 0.56 );
		let p = ( rd * t + drift ) * cellFreq;

		let breath = vec3f(
			sin( p.y * 0.9 + slow ),
			sin( p.z * 0.9 - slow * 0.84 ),
			sin( p.x * 0.9 + slow * 0.72 )
		);
		let pw = p + breath * warpAmt;

		// Smooth minimal-surface foam network (gyroid + Schwarz-P cell junctions).
		let gyroid = dot( sin( pw ), cos( pw.yzx ) );
		let schwarz = ( cos( pw.x ) + cos( pw.y ) + cos( pw.z ) ) * 0.3333333;
		let membrane = exp( - abs( gyroid ) * mix( 4.6, 5.4, calm ) );
		let node = pow( max( schwarz * 0.5 + 0.5, 0.0001 ), 4.2 );
		let fill = 0.09 + 0.07 * calm;

		let col = vec3f( 0.58, 0.63, 0.72 ) * ( membrane * 0.56 )
			+ vec3f( 0.78, 0.81, 0.88 ) * ( node * 0.44 )
			+ vec3f( 0.16, 0.19, 0.26 ) * fill;
		acc = acc + col * stepW;

	}

	let compressed = acc / ( vec3f( 1.0 ) + acc * 0.72 );
	return compressed * weight;

}
` );

// ---------------------------------------------------------------------------
// Layer builders
// ---------------------------------------------------------------------------

function createMoleculeLayer( shared ) {

	const unitLog = - 10; // 1 local unit = 1 angstrom
	const group = new THREE.Group();
	group.name = 'Molecule layer';

	const uTime = uniform( 0 );
	const uWeight = uniform( 0 );
	const uThermal = uniform( 0 );
	const uHot = uniform( 0 );
	const uLabels = uniform( 1 );
	const uGrey = uniform( 0 );
	const uBulkLuma = uniform( 0.45 );
	const uScale = uniform( 1 );
	const uOuterR = uniform( 35 );
	const uDepthMin = uniform( - 14 );
	const uDepthMax = uniform( 14 );
	const uBillboard = uniform( new THREE.Matrix3() );
	const uViewForward = uniform( new THREE.Vector3( 0, 1, 0 ) );
	const uCamWorld = uniform( new THREE.Vector3( 0, 1, 0 ) );

	// Fixed-capacity buffers written once per site change.
	const atomPosData = new Float32Array( MAX_ATOMS * 4 );
	const atomColData = new Float32Array( MAX_ATOMS * 4 );
	const atomPosAttr = new THREE.InstancedBufferAttribute( atomPosData, 4 ).setUsage( THREE.DynamicDrawUsage );
	const atomColAttr = new THREE.InstancedBufferAttribute( atomColData, 4 ).setUsage( THREE.DynamicDrawUsage );

	const bondAData = new Float32Array( MAX_BONDS * 4 );
	const bondBData = new Float32Array( MAX_BONDS * 4 );
	const bondColData = new Float32Array( MAX_BONDS * 4 );
	const bondAAttr = new THREE.InstancedBufferAttribute( bondAData, 4 ).setUsage( THREE.DynamicDrawUsage );
	const bondBAttr = new THREE.InstancedBufferAttribute( bondBData, 4 ).setUsage( THREE.DynamicDrawUsage );
	const bondColAttr = new THREE.InstancedBufferAttribute( bondColData, 4 ).setUsage( THREE.DynamicDrawUsage );

	// Atom core billboards: analytical round spheres with depth occlusion.
	const coreGeo = instancedFrom( pointTriangle() );
	coreGeo.setAttribute( 'aAtom', atomPosAttr );
	coreGeo.setAttribute( 'aTint', atomColAttr );
	coreGeo.instanceCount = 1;

	const coreMat = new THREE.MeshBasicNodeMaterial( {
		transparent: true,
		depthWrite: true,
		depthTest: true,
		alphaTest: 0.01,
		fog: false
	} );
	{

		const aAtom = attribute( 'aAtom', 'vec4' );
		const aTint = attribute( 'aTint', 'vec4' );
		const centre = aAtom.xyz.add( thermalOffset( aTint.w, uTime, uThermal ) );
		const radius = aAtom.w;
		coreMat.positionNode = centre.add( uBillboard.mul( positionGeometry ).mul( radius ) );

		const worldPos = modelWorldMatrix.mul( vec4( centre, 1 ) ).xyz;
		const radial = vec2( worldPos.x, worldPos.z ).div( uScale.max( 1e-6 ) ).length();
		const edgeFade = smoothstep( uOuterR.mul( 0.62 ), uOuterR, radial ).oneMinus();
		const camDist = worldPos.sub( uCamWorld ).length();
		const nearFade = smoothstep( float( 0.02 ), float( 0.14 ), camDist );
		const depthShade = smoothstep( uDepthMin, uDepthMax, centre.y ).mul( 0.58 ).add( 0.42 );

		const vTint = varying( aTint.rgb );
		const vShade = varying( depthShade );
		const vEdge = varying( edgeFade.mul( nearFade ) );

		const r2 = uv().dot( uv() );
		const nz = sqrt( max( float( 0 ), float( 1 ).sub( r2 ) ) );
		const disc = smoothstep( 0.84, 1.0, r2 ).oneMinus();
		const rim = pow( max( float( 1 ).sub( nz ), float( 0.0001 ) ), 2.2 );

		const cpkLuma = vTint.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		const semBase = uBulkLuma.mul( 0.62 ).add( cpkLuma.mul( 0.38 ) ).max( 0.22 );
		const monoCol = vec3( semBase ).mul( nz.mul( 0.52 ).add( 0.28 ).add( rim.mul( 0.78 ) ) );

		const softCore = vTint.mul( nz.mul( 0.68 ).add( 0.32 ) );
		const sheen = vec3( 0.26, 0.26, 0.28 ).mul( pow( max( nz, float( 0.0001 ) ), 3.0 ) );
		const cpkCol = softCore.add( sheen );

		const tinted = mix( monoCol, cpkCol, uLabels );
		const finalCol = mix( tinted, monoCol, uGrey.mul( uLabels.oneMinus() ) )
			.add( vec3( 0.30, 0.10, 0.02 ).mul( uHot ).mul( nz.mul( 0.5 ).add( 0.5 ) ) );

		coreMat.colorNode = finalCol.mul( vShade );
		coreMat.opacityNode = disc.mul( vEdge ).mul( uWeight );

	}

	// Soft outer ptychography halo around every atom.
	const haloGeo = instancedFrom( pointTriangle() );
	haloGeo.setAttribute( 'aAtom', atomPosAttr );
	haloGeo.setAttribute( 'aTint', atomColAttr );
	haloGeo.instanceCount = 1;

	const haloMat = additive( new THREE.MeshBasicNodeMaterial(), false );
	{

		const aAtom = attribute( 'aAtom', 'vec4' );
		const aTint = attribute( 'aTint', 'vec4' );
		const centre = aAtom.xyz.add( thermalOffset( aTint.w, uTime, uThermal ) );
		const radius = aAtom.w.mul( 2.45 );
		haloMat.positionNode = centre.add( uBillboard.mul( positionGeometry ).mul( radius ) );

		const worldPos = modelWorldMatrix.mul( vec4( centre, 1 ) ).xyz;
		const radial = vec2( worldPos.x, worldPos.z ).div( uScale.max( 1e-6 ) ).length();
		const edgeFade = smoothstep( uOuterR.mul( 0.62 ), uOuterR, radial ).oneMinus();
		const camDist = worldPos.sub( uCamWorld ).length();
		const nearFade = smoothstep( float( 0.02 ), float( 0.14 ), camDist );
		const depthShade = smoothstep( uDepthMin, uDepthMax, centre.y ).mul( 0.62 ).add( 0.38 );

		const vTint = varying( aTint.rgb );
		const vFade = varying( edgeFade.mul( nearFade ).mul( depthShade ) );

		const r2 = uv().dot( uv() );
		const soft = exp( r2.mul( - 3.3 ) ).mul( smoothstep( 0.72, 1.0, r2 ).oneMinus() );
		const mono = vec3( uBulkLuma.max( 0.24 ) );
		const col = mix( mono, vTint, uLabels );
		haloMat.colorNode = mix( col, mono, uGrey.mul( uLabels.oneMinus() ) ).mul( soft ).mul( vFade ).mul( uWeight ).mul( 0.13 );

	}

	// Bright AFM-style glowing bond filaments connecting bonded atom pairs.
	const bondGeo = instancedFrom( new THREE.PlaneGeometry( 1, 1 ) );
	bondGeo.setAttribute( 'aEndA', bondAAttr );
	bondGeo.setAttribute( 'aEndB', bondBAttr );
	bondGeo.setAttribute( 'aBondCol', bondColAttr );
	bondGeo.instanceCount = 1;

	const bondMat = additive( new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide } ), true );
	{

		const aEndA = attribute( 'aEndA', 'vec4' );
		const aEndB = attribute( 'aEndB', 'vec4' );
		const aBondCol = attribute( 'aBondCol', 'vec4' );

		const along = positionGeometry.x.add( 0.5 );
		const across = positionGeometry.y.mul( 2.0 );
		const pA = aEndA.xyz.add( thermalOffset( aEndA.w, uTime, uThermal ) );
		const pB = aEndB.xyz.add( thermalOffset( aEndB.w, uTime, uThermal ) );
		const delta = pB.sub( pA );
		const len = delta.length().max( 1e-4 );
		const tangent = delta.div( len );
		const rawSide = tangent.cross( uViewForward );
		const sideLen = rawSide.length();
		const fallback = uBillboard.mul( vec3( 1, 0, 0 ) );
		const sideways = sideLen.greaterThan( 0.002 ).select( rawSide.div( sideLen.max( 0.002 ) ), fallback );

		const pos = mix( pA, pB, along ).add( sideways.mul( across ).mul( 0.145 ) );
		bondMat.positionNode = pos;

		const worldPos = modelWorldMatrix.mul( vec4( pos, 1 ) ).xyz;
		const radial = vec2( worldPos.x, worldPos.z ).div( uScale.max( 1e-6 ) ).length();
		const edgeFade = smoothstep( uOuterR.mul( 0.62 ), uOuterR, radial ).oneMinus();
		const depthShade = smoothstep( uDepthMin, uDepthMax, pos.y ).mul( 0.68 ).add( 0.32 );
		const foreshorten = sideLen.clamp( 0.0, 1.0 );

		const vAlong = varying( along );
		const vAcross = varying( across );
		const vCol = varying( aBondCol.rgb );
		const vFade = varying( edgeFade.mul( depthShade ).mul( foreshorten ).mul( aBondCol.w ) );

		const profile = exp( vAcross.mul( vAcross ).mul( - 5.4 ) );
		const endCap = smoothstep( 0.0, 0.16, vAlong ).mul( smoothstep( 0.84, 1.0, vAlong ).oneMinus() );
		const mono = vec3( uBulkLuma.mul( 0.55 ).add( 0.45 ) );
		const labelCol = mix( vCol, vec3( 0.94, 0.97, 1.0 ), 0.56 );
		const col = mix( mono, labelCol, uLabels );
		bondMat.colorNode = mix( col, mono, uGrey.mul( uLabels.oneMinus() ) ).mul( profile ).mul( endCap ).mul( vFade ).mul( uWeight ).mul( 0.72 );

	}

	// 3x3 tiled grid of the same instanced buffers makes panning endless in XZ.
	const tiles = [];
	for ( let tz = - 1; tz <= 1; tz ++ ) {

		for ( let tx = - 1; tx <= 1; tx ++ ) {

			const tile = new THREE.Group();
			const cores = new THREE.Mesh( coreGeo, coreMat );
			const halos = new THREE.Mesh( haloGeo, haloMat );
			const bonds = new THREE.Mesh( bondGeo, bondMat );
			cores.frustumCulled = halos.frustumCulled = bonds.frustumCulled = false;
			cores.raycast = halos.raycast = bonds.raycast = () => {};
			cores.renderOrder = 10;
			halos.renderOrder = 11;
			bonds.renderOrder = 11;
			tile.add( cores, halos, bonds );
			group.add( tile );
			tiles.push( { tx, tz, tile, cores, halos, bonds } );

		}

	}

	let atomCount = 0;
	let bondCount = 0;
	let spanX = 30;
	let spanZ = 30;
	let lastBuildKey = '';
	const layer = {
		id: 'molecule',
		top: DEFAULT_SPANS.molecule.top,
		bottom: DEFAULT_SPANS.molecule.bottom,
		unitLog,
		group,
		setSite( site, plan ) {

			const bounds = stepBounds( plan, 'molecule' );
			layer.top = bounds.top;
			layer.bottom = bounds.bottom;

			const materialId = plan?.material || 'quartz';
			const seed = ( site?.seed ?? 1 ) >>> 0;
			const salt = plan?.salt ?? 1;
			const hot = Boolean( plan?.hot );
			const targetZ = plan?.target?.Z ?? 8;
			const matInfo = materials?.[ materialId ] || { colour: site?.groundColour || '#888888', lattice: 'framework' };

			uBulkLuma.value = THREE.MathUtils.clamp( colourLuminance( matInfo.colour || site?.groundColour, 0.45 ), 0.22, 0.82 );
			uHot.value = hot ? 1 : 0;

			// Thermal motion for liquid, glass and organic tissues; crystal lattices stay still.
			const latticeKind = matInfo.lattice || 'framework';
			uThermal.value = latticeKind === 'liquid' ? 0.22 :
				latticeKind === 'amorphous' ? ( hot ? 0.24 : 0.085 ) :
					latticeKind === 'organic' ? 0.11 : 0;

			const buildKey = `${ materialId }:${ seed }:${ salt }:${ targetZ }`;
			if ( buildKey === lastBuildKey && atomCount > 0 ) return;
			lastBuildKey = buildKey;

			const block = latticeBlock( materialId, 2000, seed, salt );
			const srcPos = block?.positions || new Float32Array( 3 );
			const srcZ = block?.numbers || new Uint8Array( [ targetZ ] );
			const srcBonds = block?.bonds || new Uint32Array( 0 );
			atomCount = Math.min( srcZ.length, Math.floor( srcPos.length / 3 ), MAX_ATOMS );

			// Shift the block so a target-element atom near the middle sits right at
			// the origin, lining up molecule -> atom with zero jump.
			let originIdx = 0;
			let bestTargetD2 = Infinity;
			let bestAnyD2 = Infinity;
			let anyIdx = 0;
			for ( let i = 0; i < atomCount; i ++ ) {

				const x = srcPos[ i * 3 ], y = srcPos[ i * 3 + 1 ], z = srcPos[ i * 3 + 2 ];
				const d2 = x * x + y * y + z * z;
				if ( d2 < bestAnyD2 ) {

					bestAnyD2 = d2;
					anyIdx = i;

				}

				if ( srcZ[ i ] === targetZ && d2 < bestTargetD2 ) {

					bestTargetD2 = d2;
					originIdx = i;

				}

			}

			if ( bestTargetD2 > 64 ) originIdx = anyIdx;
			const ox = atomCount > 0 ? srcPos[ originIdx * 3 ] : 0;
			const oy = atomCount > 0 ? srcPos[ originIdx * 3 + 1 ] : 0;
			const oz = atomCount > 0 ? srcPos[ originIdx * 3 + 2 ] : 0;

			const rand = seeded( seed ^ 0x3b4d2a11 );
			let minX = Infinity, maxX = - Infinity;
			let minY = Infinity, maxY = - Infinity;
			let minZ = Infinity, maxZ = - Infinity;

			for ( let i = 0; i < atomCount; i ++ ) {

				const x = srcPos[ i * 3 ] - ox;
				const y = srcPos[ i * 3 + 1 ] - oy;
				const z = srcPos[ i * 3 + 2 ] - oz;
				if ( x < minX ) minX = x;
				if ( x > maxX ) maxX = x;
				if ( y < minY ) minY = y;
				if ( y > maxY ) maxY = y;
				if ( z < minZ ) minZ = z;
				if ( z > maxZ ) maxZ = z;

				const Z = srcZ[ i ] || 1;
				const radius = THREE.MathUtils.clamp( ( atomRadius( Z ) || 70 ) * 0.0042, 0.18, 0.72 );
				const base = i * 4;
				atomPosData[ base ] = x;
				atomPosData[ base + 1 ] = y;
				atomPosData[ base + 2 ] = z;
				atomPosData[ base + 3 ] = radius;

				_tmpColor.set( cpk( Z ) || '#c0c8d8' );
				atomColData[ base ] = _tmpColor.r;
				atomColData[ base + 1 ] = _tmpColor.g;
				atomColData[ base + 2 ] = _tmpColor.b;
				atomColData[ base + 3 ] = rand();

			}

			const pad = 2.2;
			spanX = Math.max( 12, ( Number.isFinite( maxX - minX ) ? maxX - minX : 24 ) + pad );
			spanZ = Math.max( 12, ( Number.isFinite( maxZ - minZ ) ? maxZ - minZ : 24 ) + pad );
			uOuterR.value = Math.min( spanX, spanZ ) * 1.42;
			uDepthMin.value = Number.isFinite( minY ) ? minY - 2 : - 14;
			uDepthMax.value = Number.isFinite( maxY ) ? maxY + 2 : 14;

			// Copy valid short bonds, ignoring any wraparound edges across the block.
			const pairCount = Math.floor( srcBonds.length / 2 );
			bondCount = 0;
			for ( let i = 0; i < pairCount && bondCount < MAX_BONDS; i ++ ) {

				const a = srcBonds[ i * 2 ];
				const b = srcBonds[ i * 2 + 1 ];
				if ( a >= atomCount || b >= atomCount || a === b ) continue;
				const ia = a * 4, ib = b * 4;
				const dx = atomPosData[ ib ] - atomPosData[ ia ];
				const dy = atomPosData[ ib + 1 ] - atomPosData[ ia + 1 ];
				const dz = atomPosData[ ib + 2 ] - atomPosData[ ia + 2 ];
				const d2 = dx * dx + dy * dy + dz * dz;
				if ( d2 < 0.04 || d2 > 30.25 ) continue;

				const o = bondCount * 4;
				bondAData[ o ] = atomPosData[ ia ];
				bondAData[ o + 1 ] = atomPosData[ ia + 1 ];
				bondAData[ o + 2 ] = atomPosData[ ia + 2 ];
				bondAData[ o + 3 ] = atomColData[ ia + 3 ];

				bondBData[ o ] = atomPosData[ ib ];
				bondBData[ o + 1 ] = atomPosData[ ib + 1 ];
				bondBData[ o + 2 ] = atomPosData[ ib + 2 ];
				bondBData[ o + 3 ] = atomColData[ ib + 3 ];

				bondColData[ o ] = ( atomColData[ ia ] + atomColData[ ib ] ) * 0.5;
				bondColData[ o + 1 ] = ( atomColData[ ia + 1 ] + atomColData[ ib + 1 ] ) * 0.5;
				bondColData[ o + 2 ] = ( atomColData[ ia + 2 ] + atomColData[ ib + 2 ] ) * 0.5;
				bondColData[ o + 3 ] = 1;
				bondCount ++;

			}

			coreGeo.instanceCount = Math.max( 0, atomCount );
			haloGeo.instanceCount = Math.max( 0, atomCount );
			bondGeo.instanceCount = Math.max( 0, bondCount );
			atomPosAttr.needsUpdate = true;
			atomColAttr.needsUpdate = true;
			bondAAttr.needsUpdate = true;
			bondBAttr.needsUpdate = true;
			bondColAttr.needsUpdate = true;

			for ( const entry of tiles ) {

				entry.cores.visible = atomCount > 0;
				entry.halos.visible = atomCount > 0;
				entry.bonds.visible = bondCount > 0;

			}

			// Share the lattice snapshot so the atom layer can place real neighbours.
			shared.lattice.positions = atomPosData;
			shared.lattice.numbers = srcZ;
			shared.lattice.count = atomCount;
			shared.lattice.spanX = spanX;
			shared.lattice.spanZ = spanZ;
			shared.lattice.originIdx = originIdx;
			shared.lattice.version ++;
			shared.atom.index = originIdx;
			shared.atom.Z = srcZ[ originIdx ] || targetZ;
			shared.atom.A = isotope( shared.atom.Z );

		},
		update( frame ) {

			const scale = 10 ** ( unitLog - frame.s );
			const col = readColour( frame );
			uTime.value = frame.time ?? 0;
			uWeight.value = frame.weight ?? 1;
			uLabels.value = col.labels ?? 1;
			uGrey.value = col.grey ?? 0;
			uScale.value = scale;

			cameraInLocal( frame.camera, group, scale, _tmpVec, uBillboard.value, uViewForward.value );
			if ( frame.camera ) uCamWorld.value.copy( frame.camera.position );
			else uCamWorld.value.set( 0, 1, 0 );

			const px = wrap( frame.pan?.x ?? 0, spanX );
			const pz = wrap( frame.pan?.z ?? 0, spanZ );
			for ( const entry of tiles ) {

				entry.tile.position.set( entry.tx * spanX - px, 0, entry.tz * spanZ - pz );

			}

		},
		pick( frame ) {

			if ( atomCount <= 0 ) return null;
			const scale = 10 ** ( unitLog - frame.s );
			pickRayLocal( frame.camera, group, scale, _rayOrigin, _rayDir );

			const ox = _rayOrigin.x, oy = _rayOrigin.y, oz = _rayOrigin.z;
			const dx = _rayDir.x, dy = _rayDir.y, dz = _rayDir.z;
			const px = frame.pan?.x ?? 0;
			const pz = frame.pan?.z ?? 0;

			let hitIdx = - 1, hitDist = Infinity;
			let nearIdx = - 1, nearSin2 = Infinity;

			for ( let i = 0; i < atomCount; i ++ ) {

				const base = i * 4;
				const ax = wrap( atomPosData[ base ] - px, spanX );
				const ay = atomPosData[ base + 1 ];
				const az = wrap( atomPosData[ base + 2 ] - pz, spanZ );
				const r = atomPosData[ base + 3 ] * 1.15;

				const vx = ax - ox, vy = ay - oy, vz = az - oz;
				const t = vx * dx + vy * dy + vz * dz;
				if ( t <= 0 ) continue;
				const v2 = vx * vx + vy * vy + vz * vz;
				const perp2 = Math.max( 0, v2 - t * t );
				if ( perp2 <= r * r ) {

					const tHit = t - Math.sqrt( Math.max( 0, r * r - perp2 ) );
					if ( tHit > 0 && tHit < hitDist ) {

						hitDist = tHit;
						hitIdx = i;

					}

				}

				const sin2 = perp2 / Math.max( v2, 1e-12 );
				if ( sin2 < nearSin2 ) {

					nearSin2 = sin2;
					nearIdx = i;

				}

			}

			const best = hitIdx >= 0 ? hitIdx : nearIdx;
			if ( best < 0 ) return null;
			const Z = shared.lattice.numbers?.[ best ] || shared.atom.Z || 8;
			const A = isotope( Z );
			shared.atom.Z = Z;
			shared.atom.A = A;
			shared.atom.index = best;
			return { Z, A };

		},
		dispose() {

			group.removeFromParent();
			coreGeo.dispose();
			coreMat.dispose();
			haloGeo.dispose();
			haloMat.dispose();
			bondGeo.dispose();
			bondMat.dispose();

		}
	};

	return layer;

}

function createAtomLayer( shared ) {

	const unitLog = - 10; // 1 local unit = 1 angstrom
	const group = new THREE.Group();
	group.name = 'Atom layer';

	const uEye = uniform( new THREE.Vector3( 0, 2, 0 ) );
	const uCenter = uniform( new THREE.Vector3( 0, 0, 0 ) );
	const uParams = uniform( new THREE.Vector4( 2.4, 0.8, 0, 1 ) ); // boundR, atomR, time, weight
	const uShellA = uniform( new THREE.Vector4( 0.6, 0.9, 0.0, 2.0 ) );
	const uShellB = uniform( new THREE.Vector4( 0.12, 0.76, 0.64, 0.42 ) );
	const uAxis = uniform( new THREE.Vector3( 0.4, 0.8, 0.44 ).normalize() );
	const uAtomColor = uniform( new THREE.Color( '#ff0d0d' ) );
	const uColourState = uniform( new THREE.Vector4( 0, 1, 0.45, 0 ) ); // grey, labels, bulkLuma, deepBoost
	const uBillboard = uniform( new THREE.Matrix3() );
	const uNbrFade = uniform( 0.25 );
	const uWeight = uniform( 0 );
	const uLabels = uniform( 1 );
	const uGrey = uniform( 0 );

	// Central atom volumetric probability cloud.
	const volGeo = new THREE.SphereGeometry( 1, 28, 18 );
	const volMat = additive( new THREE.MeshBasicNodeMaterial( { side: THREE.BackSide } ), false );
	{

		const localPos = positionGeometry.mul( uParams.x ).add( uCenter );
		volMat.positionNode = localPos;
		volMat.colorNode = atomVolume(
			varying( localPos ),
			uEye,
			uCenter,
			uParams,
			uShellA,
			uShellB,
			uAxis,
			uAtomColor,
			uColourState
		);

	}

	const volMesh = new THREE.Mesh( volGeo, volMat );
	volMesh.frustumCulled = false;
	volMesh.raycast = () => {};
	volMesh.renderOrder = 21;
	group.add( volMesh );

	// Neighbouring lattice atoms as fainter electron clouds at their real distances.
	const nbrPosData = new Float32Array( MAX_NEIGHBOURS * 4 );
	const nbrColData = new Float32Array( MAX_NEIGHBOURS * 4 );
	const nbrZList = new Uint8Array( MAX_NEIGHBOURS );
	const nbrPosAttr = new THREE.InstancedBufferAttribute( nbrPosData, 4 ).setUsage( THREE.DynamicDrawUsage );
	const nbrColAttr = new THREE.InstancedBufferAttribute( nbrColData, 4 ).setUsage( THREE.DynamicDrawUsage );

	const nbrGeo = instancedFrom( pointTriangle() );
	nbrGeo.setAttribute( 'aNbrPos', nbrPosAttr );
	nbrGeo.setAttribute( 'aNbrCol', nbrColAttr );
	nbrGeo.instanceCount = 0;

	const nbrMat = additive( new THREE.MeshBasicNodeMaterial(), false );
	{

		const aNbrPos = attribute( 'aNbrPos', 'vec4' );
		const aNbrCol = attribute( 'aNbrCol', 'vec4' );
		const centre = aNbrPos.xyz.add( uCenter );
		nbrMat.positionNode = centre.add( uBillboard.mul( positionGeometry ).mul( aNbrPos.w ) );

		const vCol = varying( aNbrCol.rgb );
		const vPhase = varying( aNbrCol.w );

		const q = uv();
		const r2 = q.dot( q );
		const edge = smoothstep( 0.72, 1.0, r2 ).oneMinus();
		const lobe = cos( q.x.mul( 3.2 ).add( vPhase ) ).mul( cos( q.y.mul( 3.2 ).sub( vPhase ) ) ).mul( 0.16 ).add( 0.88 );
		const cloud = exp( r2.mul( - 2.6 ) ).mul( 0.56 ).add( exp( r2.mul( - 10.5 ) ).mul( 0.34 ) ).mul( lobe ).mul( edge );
		const luma = vCol.dot( vec3( 0.2126, 0.7152, 0.0722 ) ).max( 0.25 );
		const mono = vec3( luma );
		const tinted = mix( mono, vCol, uLabels );
		nbrMat.colorNode = mix( tinted, mono, uGrey.mul( uLabels.oneMinus() ) ).mul( cloud ).mul( uNbrFade ).mul( uWeight );

	}

	const nbrMesh = new THREE.Mesh( nbrGeo, nbrMat );
	nbrMesh.frustumCulled = false;
	nbrMesh.raycast = () => {};
	nbrMesh.renderOrder = 20;
	group.add( nbrMesh );

	let currentZ = 8;
	let currentA = 16;
	let currentAtomR = 0.8;
	let builtZ = - 1;
	let builtIdx = - 1;
	let builtVersion = - 1;
	let nbrCount = 0;

	// Scratch table for selecting the closest lattice neighbours without allocating.
	const candIdx = new Int32Array( MAX_NEIGHBOURS );
	const candDist = new Float32Array( MAX_NEIGHBOURS );
	const candPos = new Float32Array( MAX_NEIGHBOURS * 3 );

	function configureAtom( Z, A, atomIdx ) {

		currentZ = Z || 8;
		currentA = A || isotope( currentZ );
		builtZ = currentZ;
		builtIdx = atomIdx;
		builtVersion = shared.lattice.version;

		const orb = describeOrbitals( currentZ );
		currentAtomR = orb.rAtom;
		uParams.value.x = Math.max( 1.4, orb.rAtom * 2.75 );
		uParams.value.y = orb.rAtom;
		uShellA.value.set( orb.wS, orb.wP, orb.wD, orb.nShells );
		uShellB.value.set( orb.r1s, orb.rP, orb.rD, orb.pAsym );
		uAtomColor.value.set( cpk( currentZ ) || '#a0c8ff' );

		// Gather up to MAX_NEIGHBOURS closest real atoms from the site's lattice.
		nbrCount = 0;
		const lat = shared.lattice;
		if ( lat.count > 1 && lat.positions && lat.numbers ) {

			const ci = atomIdx >= 0 && atomIdx < lat.count ? atomIdx : lat.originIdx;
			const cx = lat.positions[ ci * 4 ];
			const cy = lat.positions[ ci * 4 + 1 ];
			const cz = lat.positions[ ci * 4 + 2 ];
			const sx = lat.spanX, sz = lat.spanZ;

			for ( let i = 0; i < lat.count; i ++ ) {

				if ( i === ci ) continue;
				const dx = wrap( lat.positions[ i * 4 ] - cx, sx );
				const dy = lat.positions[ i * 4 + 1 ] - cy;
				const dz = wrap( lat.positions[ i * 4 + 2 ] - cz, sz );
				const d2 = dx * dx + dy * dy + dz * dz;
				if ( d2 < 0.25 || d2 > 56.25 ) continue;

				if ( nbrCount < MAX_NEIGHBOURS ) {

					let k = nbrCount ++;
					while ( k > 0 && d2 < candDist[ k - 1 ] ) {

						candDist[ k ] = candDist[ k - 1 ];
						candIdx[ k ] = candIdx[ k - 1 ];
						candPos[ k * 3 ] = candPos[ ( k - 1 ) * 3 ];
						candPos[ k * 3 + 1 ] = candPos[ ( k - 1 ) * 3 + 1 ];
						candPos[ k * 3 + 2 ] = candPos[ ( k - 1 ) * 3 + 2 ];
						k --;

					}

					candDist[ k ] = d2;
					candIdx[ k ] = i;
					candPos[ k * 3 ] = dx;
					candPos[ k * 3 + 1 ] = dy;
					candPos[ k * 3 + 2 ] = dz;

				} else if ( d2 < candDist[ MAX_NEIGHBOURS - 1 ] ) {

					let k = MAX_NEIGHBOURS - 1;
					while ( k > 0 && d2 < candDist[ k - 1 ] ) {

						candDist[ k ] = candDist[ k - 1 ];
						candIdx[ k ] = candIdx[ k - 1 ];
						candPos[ k * 3 ] = candPos[ ( k - 1 ) * 3 ];
						candPos[ k * 3 + 1 ] = candPos[ ( k - 1 ) * 3 + 1 ];
						candPos[ k * 3 + 2 ] = candPos[ ( k - 1 ) * 3 + 2 ];
						k --;

					}

					candDist[ k ] = d2;
					candIdx[ k ] = i;
					candPos[ k * 3 ] = dx;
					candPos[ k * 3 + 1 ] = dy;
					candPos[ k * 3 + 2 ] = dz;

				}

			}

			for ( let k = 0; k < nbrCount; k ++ ) {

				const idx = candIdx[ k ];
				const nZ = lat.numbers[ idx ] || 8;
				const nR = Math.max( 0.65, ( atomRadius( nZ ) || 70 ) * 0.017 );
				const o = k * 4;
				nbrPosData[ o ] = candPos[ k * 3 ];
				nbrPosData[ o + 1 ] = candPos[ k * 3 + 1 ];
				nbrPosData[ o + 2 ] = candPos[ k * 3 + 2 ];
				nbrPosData[ o + 3 ] = nR;

				_tmpColor.set( cpk( nZ ) || '#a0c8ff' );
				nbrColData[ o ] = _tmpColor.r;
				nbrColData[ o + 1 ] = _tmpColor.g;
				nbrColData[ o + 2 ] = _tmpColor.b;
				nbrColData[ o + 3 ] = ( k * 1.618 ) % TAU;
				nbrZList[ k ] = nZ;

			}

			// Point the central atom's primary lobe axis toward its closest bond.
			if ( nbrCount > 0 ) {

				uAxis.value.set( candPos[ 0 ], candPos[ 1 ], candPos[ 2 ] ).normalize();

			}

		}

		nbrGeo.instanceCount = nbrCount;
		nbrMesh.visible = nbrCount > 0;
		nbrPosAttr.needsUpdate = true;
		nbrColAttr.needsUpdate = true;

	}

	const layer = {
		id: 'atom',
		top: DEFAULT_SPANS.atom.top,
		bottom: DEFAULT_SPANS.atom.bottom,
		unitLog,
		group,
		setSite( site, plan ) {

			const bounds = stepBounds( plan, 'atom' );
			layer.top = bounds.top;
			layer.bottom = bounds.bottom;

			const matInfo = materials?.[ plan?.material || 'quartz' ];
			uColourState.value.z = THREE.MathUtils.clamp( colourLuminance( matInfo?.colour || site?.groundColour, 0.45 ), 0.22, 0.82 );

			const Z = plan?.target?.Z ?? shared.atom.Z ?? 8;
			const A = plan?.target?.A ?? isotope( Z );
			const idx = Z === shared.atom.Z ? shared.atom.index : shared.lattice.originIdx;
			configureAtom( Z, A, idx );

		},
		update( frame ) {

			// Refresh if molecule.pick() updated the centred atom while hidden.
			if ( shared.atom.Z !== builtZ || shared.atom.index !== builtIdx || shared.lattice.version !== builtVersion ) {

				if ( frame.s > - 9.95 ) configureAtom( shared.atom.Z, shared.atom.A, shared.atom.index );

			}

			const scale = 10 ** ( unitLog - frame.s );
			const col = readColour( frame );
			const w = frame.weight ?? 1;

			// Wrap pan cleanly on a wide cell so drifting visits neighbours without runaway offsets.
			const px = wrap( frame.pan?.x ?? 0, 12 );
			const pz = wrap( frame.pan?.z ?? 0, 12 );
			uCenter.value.set( - px, 0, - pz );

			uParams.value.z = frame.time ?? 0;
			uParams.value.w = w;
			uWeight.value = w;
			uLabels.value = col.labels ?? 1;
			uGrey.value = col.grey ?? 0;
			uColourState.value.x = col.grey ?? 0;
			uColourState.value.y = col.labels ?? 1;
			uColourState.value.w = 1 - THREE.MathUtils.smoothstep( frame.s, - 11.4, - 10.0 );
			uNbrFade.value = 0.24 * THREE.MathUtils.smoothstep( frame.s, - 11.0, - 9.8 );

			cameraInLocal( frame.camera, group, scale, uEye.value, uBillboard.value, null );

		},
		pick( frame ) {

			const scale = 10 ** ( unitLog - frame.s );
			pickRayLocal( frame.camera, group, scale, _rayOrigin, _rayDir );

			const ox = _rayOrigin.x, oy = _rayOrigin.y, oz = _rayOrigin.z;
			const dx = _rayDir.x, dy = _rayDir.y, dz = _rayDir.z;
			const cx = uCenter.value.x, cy = uCenter.value.y, cz = uCenter.value.z;

			let bestZ = currentZ;
			let bestHit = Infinity;
			let bestSin2 = Infinity;

			// Test central atom first, then all neighbouring clouds.
			const total = 1 + nbrCount;
			for ( let i = 0; i < total; i ++ ) {

				const ax = i === 0 ? cx : cx + nbrPosData[ ( i - 1 ) * 4 ];
				const ay = i === 0 ? cy : cy + nbrPosData[ ( i - 1 ) * 4 + 1 ];
				const az = i === 0 ? cz : cz + nbrPosData[ ( i - 1 ) * 4 + 2 ];
				const r = i === 0 ? currentAtomR * 1.15 : nbrPosData[ ( i - 1 ) * 4 + 3 ] * 0.65;
				const Z = i === 0 ? currentZ : nbrZList[ i - 1 ];

				const vx = ax - ox, vy = ay - oy, vz = az - oz;
				const t = vx * dx + vy * dy + vz * dz;
				if ( t <= 0 ) continue;
				const v2 = vx * vx + vy * vy + vz * vz;
				const perp2 = Math.max( 0, v2 - t * t );
				if ( perp2 <= r * r ) {

					const tHit = t - Math.sqrt( Math.max( 0, r * r - perp2 ) );
					if ( tHit > 0 && tHit < bestHit ) {

						bestHit = tHit;
						bestZ = Z;

					}

				}

				if ( bestHit === Infinity ) {

					const sin2 = perp2 / Math.max( v2, 1e-12 );
					if ( sin2 < bestSin2 ) {

						bestSin2 = sin2;
						bestZ = Z;

					}

				}

			}

			const A = bestZ === currentZ ? currentA : isotope( bestZ );
			return { Z: bestZ, A };

		},
		dispose() {

			group.removeFromParent();
			volGeo.dispose();
			volMat.dispose();
			nbrGeo.dispose();
			nbrMat.dispose();

		}
	};

	return layer;

}

function createElectronCloudLayer( shared ) {

	const unitLog = - 12.5; // 1 local unit = 316.2 fm
	const group = new THREE.Group();
	group.name = 'Electron cloud layer';

	const uTime = uniform( 0 );
	const uWeight = uniform( 0 );
	const uScaleLog = uniform( - 12.5 );
	const uInvScale = uniform( 1 );
	const uThin = uniform( 0.5 );
	const uLabels = uniform( 1 );
	const uGrey = uniform( 0 );
	const uAtomColor = uniform( new THREE.Color( '#ff0d0d' ) );
	const uNucColor = uniform( new THREE.Color( '#c25b58' ) );
	const uNucCenter = uniform( new THREE.Vector3( 0, 0, 0 ) );
	const uNucRadii = uniform( new THREE.Vector3( 0.01, 0.03, 1.0 ) ); // realR, drawnR, glint
	const uDrift = uniform( new THREE.Vector3( 0, 0, 0 ) );
	const uBillboard = uniform( new THREE.Matrix3() );

	// 1. Vast thinning ambient cloud haze around the camera.
	const hazeGeo = new THREE.SphereGeometry( 1, 20, 14 );
	const hazeMat = additive( new THREE.MeshBasicNodeMaterial( { side: THREE.BackSide } ), false );
	{

		const vDir = varying( positionGeometry );
		const dir = vDir.normalize();
		const wisp = sin( dir.x.mul( 3.1 ).add( uTime.mul( 0.14 ) ) )
			.mul( cos( dir.y.mul( 2.7 ).sub( uTime.mul( 0.11 ) ) ) )
			.mul( sin( dir.z.mul( 3.4 ).add( uTime.mul( 0.09 ) ) ) )
			.mul( 0.35 ).add( 0.65 );
		const paleCloud = mix( vec3( 0.14, 0.18, 0.28 ), uAtomColor, float( 0.35 ).add( uThin.mul( 0.45 ) ) );
		const luma = paleCloud.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		const col = mix( vec3( luma ), paleCloud, uLabels );
		const strength = uThin.mul( uThin ).mul( 0.14 ).add( 0.008 );
		hazeMat.colorNode = col.mul( wisp ).mul( strength ).mul( uWeight );

	}

	const hazeMesh = new THREE.Mesh( hazeGeo, hazeMat );
	hazeMesh.frustumCulled = false;
	hazeMesh.raycast = () => {};
	hazeMesh.renderOrder = 30;
	group.add( hazeMesh );

	// 2. Log-zooming field of faint electron-density speckles across the void.
	const rand = seeded( 0x6b2f91e3 );
	const dirData = new Float32Array( SPECKLE_COUNT * 4 );
	const specData = new Float32Array( SPECKLE_COUNT * 4 );
	for ( let i = 0; i < SPECKLE_COUNT; i ++ ) {

		const z = rand() * 2 - 1;
		const a = rand() * TAU;
		const rxy = Math.sqrt( Math.max( 0, 1 - z * z ) );
		const o = i * 4;
		dirData[ o ] = rxy * Math.cos( a );
		dirData[ o + 1 ] = z;
		dirData[ o + 2 ] = rxy * Math.sin( a );
		dirData[ o + 3 ] = rand();

		specData[ o ] = 0.55 + rand() * 1.15;
		specData[ o + 1 ] = rand() * TAU;
		specData[ o + 2 ] = 0.6 + rand() * 1.9;
		specData[ o + 3 ] = 0.25 + rand() * 0.75;

	}

	const specGeo = instancedFrom( pointTriangle() );
	specGeo.setAttribute( 'aDir', new THREE.InstancedBufferAttribute( dirData, 4 ) );
	specGeo.setAttribute( 'aSpec', new THREE.InstancedBufferAttribute( specData, 4 ) );
	specGeo.instanceCount = SPECKLE_COUNT;

	const specMat = additive( new THREE.MeshBasicNodeMaterial(), false );
	{

		const aDir = attribute( 'aDir', 'vec4' );
		const aSpec = attribute( 'aSpec', 'vec4' );

		// Speckles stream smoothly past the camera in logarithmic scale as s falls.
		const cycle = fract( aDir.w.add( uScaleLog.mul( - 0.52 ) ) );
		const bell = sin( cycle.mul( Math.PI ) );
		const bell2 = bell.mul( bell );
		const rView = float( 0.08 ).mul( pow( float( 34.0 ), cycle ) );
		const centre = aDir.xyz.mul( rView ).add( uDrift ).mul( uInvScale );
		const size = aSpec.x.mul( cycle.mul( 0.0045 ).add( 0.0045 ) ).mul( uInvScale );

		specMat.positionNode = centre.add( uBillboard.mul( positionGeometry ).mul( size ) );

		const twinkle = sin( uTime.mul( aSpec.z ).add( aSpec.y ) ).mul( 0.35 ).add( 0.65 );
		const density = uThin.mul( uThin ).mul( 0.42 ).add( 0.045 );
		const vAlpha = varying( bell2.mul( twinkle ).mul( aSpec.w ).mul( density ) );

		const r2 = uv().dot( uv() );
		const mote = exp( r2.mul( - 4.8 ) ).mul( smoothstep( 0.7, 1.0, r2 ).oneMinus() );
		const tint = mix( vec3( 0.55, 0.70, 0.92 ), uAtomColor, float( 0.45 ).add( uThin.mul( 0.45 ) ) );
		const luma = tint.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		const col = mix( vec3( luma ), tint, uLabels );
		specMat.colorNode = mix( col, vec3( luma ), uGrey.mul( uLabels.oneMinus() ) ).mul( mote ).mul( vAlpha ).mul( uWeight );

	}

	const specMesh = new THREE.Mesh( specGeo, specMat );
	specMesh.frustumCulled = false;
	specMesh.raycast = () => {};
	specMesh.renderOrder = 30;
	group.add( specMesh );

	// 3. The nucleus: a tiny luminous speck in the vast dark that steadily grows.
	const speckGeo = pointTriangle();
	const speckMat = additive( new THREE.MeshBasicNodeMaterial(), false );
	{

		speckMat.positionNode = uNucCenter.add( uBillboard.mul( positionGeometry ).mul( uNucRadii.y ) );
		const q = uv();
		const r2 = q.dot( q );
		const edge = smoothstep( 0.78, 1.0, r2 ).oneMinus();
		const ratio = uNucRadii.x.div( uNucRadii.y.max( 1e-6 ) ).clamp( 0.03, 0.48 );
		const core = exp( r2.div( ratio.mul( ratio ).mul( 1.55 ).max( 0.001 ) ).negate() );
		const aura = exp( r2.mul( - 4.2 ) ).mul( 0.34 );
		// Delicate cross-glint while the nucleus is still an unresolved pinpoint.
		const cross = exp( q.x.abs().mul( 32.0 ).add( q.y.abs().mul( 3.2 ) ).negate() )
			.add( exp( q.y.abs().mul( 32.0 ).add( q.x.abs().mul( 3.2 ) ).negate() ) )
			.mul( uNucRadii.z ).mul( 0.28 );

		const hot = mix( uNucColor, vec3( 1.0, 0.96, 0.94 ), float( 0.65 ) );
		const base = hot.mul( core.mul( 1.35 ) ).add( uNucColor.mul( aura.add( cross ) ) );
		const luma = base.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		speckMat.colorNode = mix( vec3( luma ), base, uLabels ).mul( edge ).mul( uWeight );

	}

	const speckMesh = new THREE.Mesh( speckGeo, speckMat );
	speckMesh.frustumCulled = false;
	speckMesh.raycast = () => {};
	speckMesh.renderOrder = 31;
	group.add( speckMesh );

	let nucRadiusLocal = 0.0095;
	let driftX = 0, driftZ = 0, lastPanX = 0, lastPanZ = 0;

	function configureTarget( Z, A ) {

		const zVal = Math.max( 1, Z || 8 );
		const aVal = Math.max( zVal, A || isotope( zVal ) );
		uAtomColor.value.set( cpk( zVal ) || '#88b4ff' );

		// Match the proton/neutron mean colour of the nucleus below.
		const pFrac = zVal / aVal;
		uNucColor.value.setRGB(
			PROTON_RGB[ 0 ] * pFrac + NEUTRON_RGB[ 0 ] * ( 1 - pFrac ),
			PROTON_RGB[ 1 ] * pFrac + NEUTRON_RGB[ 1 ] * ( 1 - pFrac ),
			PROTON_RGB[ 2 ] * pFrac + NEUTRON_RGB[ 2 ] * ( 1 - pFrac )
		);
		// Real nuclear radius 1.2 fm * A^(1/3) expressed in units of 10^-12.5 m (316.228 fm).
		nucRadiusLocal = ( 1.2 * Math.cbrt( aVal ) ) / 316.227766;

	}

	const layer = {
		id: 'electron-cloud',
		top: DEFAULT_SPANS[ 'electron-cloud' ].top,
		bottom: DEFAULT_SPANS[ 'electron-cloud' ].bottom,
		unitLog,
		group,
		setSite( site, plan ) {

			const bounds = stepBounds( plan, 'electron-cloud' );
			layer.top = bounds.top;
			layer.bottom = bounds.bottom;
			driftX = driftZ = lastPanX = lastPanZ = 0;

			const Z = plan?.target?.Z ?? shared.atom.Z ?? 8;
			const A = plan?.target?.A ?? isotope( Z );
			configureTarget( Z, A );

		},
		update( frame ) {

			const scale = 10 ** ( unitLog - frame.s );
			const invScale = 10 ** ( frame.s - unitLog );
			const col = readColour( frame );

			uTime.value = frame.time ?? 0;
			uWeight.value = frame.weight ?? 1;
			uScaleLog.value = frame.s;
			uInvScale.value = invScale;
			uLabels.value = col.labels ?? 1;
			uGrey.value = col.grey ?? 0;
			uThin.value = THREE.MathUtils.smoothstep( frame.s, - 13.9, - 10.9 );

			// Convert pan increments into view-width drift so speckles move naturally across 3.6 decades.
			const px = frame.pan?.x ?? 0;
			const pz = frame.pan?.z ?? 0;
			if ( px === 0 && pz === 0 ) {

				lastPanX = 0;
				lastPanZ = 0;

			} else {

				const dvx = ( px - lastPanX ) * scale;
				const dvz = ( pz - lastPanZ ) * scale;
				lastPanX = px;
				lastPanZ = pz;
				if ( Math.abs( dvx ) < 4 && Math.abs( dvz ) < 4 ) {

					driftX = wrap( driftX - dvx * 0.25, 2.0 );
					driftZ = wrap( driftZ - dvz * 0.25, 2.0 );

				}

			}

			uDrift.value.set( driftX, 0, driftZ );

			// Keep the ambient haze sphere centred on the camera at fixed world size.
			hazeMesh.scale.setScalar( invScale * 1.6 );
			cameraInLocal( frame.camera, group, scale, _tmpVec, uBillboard.value, null );
			hazeMesh.position.copy( _tmpVec );

			// Keep the nuclear speck gently near the centre, growing to match the nucleus layer.
			const nucOffX = THREE.MathUtils.clamp( - px, - invScale * 0.35, invScale * 0.35 );
			const nucOffZ = THREE.MathUtils.clamp( - pz, - invScale * 0.35, invScale * 0.35 );
			uNucCenter.value.set( nucOffX, 0, nucOffZ );
			const drawnR = Math.max( nucRadiusLocal * 3.8, invScale * 0.028 );
			const glint = THREE.MathUtils.smoothstep( frame.s, - 13.3, - 11.7 );
			uNucRadii.value.set( nucRadiusLocal, drawnR, glint );

		},
		pick() {

			return null;

		},
		dispose() {

			group.removeFromParent();
			hazeGeo.dispose();
			hazeMat.dispose();
			specGeo.dispose();
			specMat.dispose();
			speckGeo.dispose();
			speckMat.dispose();

		}
	};

	return layer;

}

function createNucleusLayer( shared ) {

	const unitLog = - 15; // 1 local unit = 1 femtometre
	const group = new THREE.Group();
	group.name = 'Nucleus layer';

	const uTime = uniform( 0 );
	const uWeight = uniform( 0 );
	const uLabels = uniform( 1 );
	const uGrey = uniform( 0 );
	const uPan = uniform( new THREE.Vector3( 0, 0, 0 ) );
	const uBillboard = uniform( new THREE.Matrix3() );
	const uAuraCenter = uniform( new THREE.Vector3( 0, 0, 0 ) );
	const uAuraRadius = uniform( 5.0 );
	const uAuraColor = uniform( new THREE.Color( '#b8565b' ) );

	const nucPosData = new Float32Array( MAX_NUCLEONS * 4 );
	const nucMetaData = new Float32Array( MAX_NUCLEONS * 4 );
	const nucPosAttr = new THREE.InstancedBufferAttribute( nucPosData, 4 ).setUsage( THREE.DynamicDrawUsage );
	const nucMetaAttr = new THREE.InstancedBufferAttribute( nucMetaData, 4 ).setUsage( THREE.DynamicDrawUsage );

	// 1. Soft overall binding-energy aura wrapping the nuclear drop.
	const auraGeo = pointTriangle();
	const auraMat = additive( new THREE.MeshBasicNodeMaterial(), false );
	{

		auraMat.positionNode = uAuraCenter.add( uPan ).add( uBillboard.mul( positionGeometry ).mul( uAuraRadius ) );
		const r2 = uv().dot( uv() );
		const glow = exp( r2.mul( - 3.1 ) ).mul( smoothstep( 0.72, 1.0, r2 ).oneMinus() );
		const pulse = sin( uTime.mul( 1.6 ) ).mul( 0.08 ).add( 0.92 );
		const luma = uAuraColor.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		auraMat.colorNode = mix( vec3( luma ), uAuraColor, uLabels ).mul( glow ).mul( pulse ).mul( uWeight ).mul( 0.42 );

	}

	const auraMesh = new THREE.Mesh( auraGeo, auraMat );
	auraMesh.frustumCulled = false;
	auraMesh.raycast = () => {};
	auraMesh.renderOrder = 39;
	group.add( auraMesh );

	// 2. Per-nucleon short-range strong-force binding glow between touching spheres.
	const bindGeo = instancedFrom( pointTriangle() );
	bindGeo.setAttribute( 'aNucPos', nucPosAttr );
	bindGeo.setAttribute( 'aNucMeta', nucMetaAttr );
	bindGeo.instanceCount = 1;

	const bindMat = additive( new THREE.MeshBasicNodeMaterial(), false );
	{

		const aNucPos = attribute( 'aNucPos', 'vec4' );
		const aNucMeta = attribute( 'aNucMeta', 'vec4' );
		const jiggle = vec3(
			sin( uTime.mul( 2.0 ).add( aNucMeta.y ) ),
			cos( uTime.mul( 1.7 ).add( aNucMeta.z ) ),
			sin( uTime.mul( 2.3 ).add( aNucMeta.w ) )
		).mul( 0.045 );
		const centre = aNucPos.xyz.add( jiggle ).add( uPan );
		bindMat.positionNode = centre.add( uBillboard.mul( positionGeometry ).mul( aNucPos.w.mul( 1.85 ) ) );

		const vProton = varying( aNucMeta.x );
		const r2 = uv().dot( uv() );
		const glow = exp( r2.mul( - 3.6 ) ).mul( smoothstep( 0.74, 1.0, r2 ).oneMinus() );
		const pCol = vec3( 1.0, 0.42, 0.30 );
		const nCol = vec3( 0.48, 0.64, 0.86 );
		const col = mix( nCol, pCol, vProton );
		const luma = col.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		bindMat.colorNode = mix( vec3( luma ), col, uLabels ).mul( glow ).mul( uWeight ).mul( 0.14 );

	}

	const bindMesh = new THREE.Mesh( bindGeo, bindMat );
	bindMesh.frustumCulled = false;
	bindMesh.raycast = () => {};
	bindMesh.renderOrder = 39;
	group.add( bindMesh );

	// 3. Packed 3D proton and neutron spheres, slowly jiggling.
	const sphereGeo = instancedFrom( new THREE.SphereGeometry( 1, 22, 16 ) );
	sphereGeo.setAttribute( 'aNucPos', nucPosAttr );
	sphereGeo.setAttribute( 'aNucMeta', nucMetaAttr );
	sphereGeo.instanceCount = 1;

	const sphereMat = new THREE.MeshBasicNodeMaterial( {
		transparent: true,
		depthWrite: true,
		depthTest: true,
		fog: false
	} );
	{

		const aNucPos = attribute( 'aNucPos', 'vec4' );
		const aNucMeta = attribute( 'aNucMeta', 'vec4' );
		const jiggle = vec3(
			sin( uTime.mul( 2.0 ).add( aNucMeta.y ) ),
			cos( uTime.mul( 1.7 ).add( aNucMeta.z ) ),
			sin( uTime.mul( 2.3 ).add( aNucMeta.w ) )
		).mul( 0.045 );
		sphereMat.positionNode = aNucPos.xyz.add( jiggle ).add( uPan ).add( positionGeometry.mul( aNucPos.w ) );

		const vProton = varying( aNucMeta.x );
		const vPhase = varying( aNucMeta.y );
		const vLocal = varying( positionGeometry );

		const facing = normalView.dot( positionViewDirection ).abs();
		const rim = pow( max( float( 1 ).sub( facing ), float( 0.0001 ) ), 2.0 );
		// Subtle internal sub-nuclear ripple hinting at quarks churning inside.
		const churn = sin( vLocal.x.mul( 4.6 ).add( uTime.mul( 2.1 ) ).add( vPhase ) )
			.mul( cos( vLocal.y.mul( 4.6 ).sub( uTime.mul( 1.8 ) ) ) )
			.mul( 0.10 ).add( 0.94 );

		const pCore = vec3( PROTON_RGB[ 0 ], PROTON_RGB[ 1 ], PROTON_RGB[ 2 ] );
		const pRim = vec3( 1.0, 0.62, 0.42 );
		const nCore = vec3( NEUTRON_RGB[ 0 ], NEUTRON_RGB[ 1 ], NEUTRON_RGB[ 2 ] );
		const nRim = vec3( 0.72, 0.84, 0.96 );

		const base = mix( nCore, pCore, vProton );
		const edge = mix( nRim, pRim, vProton );
		const body = base.mul( facing.mul( 0.62 ).add( 0.34 ) ).mul( churn ).add( edge.mul( rim.mul( 0.68 ) ) );

		const luma = body.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		const mono = vec3( luma );
		const tinted = mix( mono, body, uLabels );
		sphereMat.colorNode = mix( tinted, mono, uGrey.mul( uLabels.oneMinus() ) );
		sphereMat.opacityNode = uWeight;

	}

	const sphereMesh = new THREE.Mesh( sphereGeo, sphereMat );
	sphereMesh.frustumCulled = false;
	sphereMesh.raycast = () => {};
	sphereMesh.renderOrder = 40;
	group.add( sphereMesh );

	let nucleonCount = 1;
	let clusterRadius = 2.0;
	let lastLayoutKey = '';

	function buildNucleus( Z, A, seed ) {

		const zVal = Math.max( 1, Z || 8 );
		const aVal = Math.max( zVal, A || isotope( zVal ) );
		const key = `${ zVal }:${ aVal }:${ seed }`;
		if ( key === lastLayoutKey ) return;
		lastLayoutKey = key;

		const layout = nucleusLayout( zVal, aVal, seed );
		const pos = layout?.positions || new Float32Array( 3 );
		const protons = layout?.protons || new Uint8Array( [ 1 ] );
		nucleonCount = Math.min( Math.max( 1, protons.length ), Math.floor( pos.length / 3 ) || 1, MAX_NUCLEONS );

		// Shift the drop slightly so its nearest-to-origin nucleon sits right at
		// (0, 0, 0) and transitions seamlessly into the nucleon layer.
		let centreIdx = 0, bestD2 = Infinity;
		for ( let i = 0; i < nucleonCount; i ++ ) {

			const x = pos[ i * 3 ], y = pos[ i * 3 + 1 ], z = pos[ i * 3 + 2 ];
			const d2 = x * x + y * y + z * z;
			if ( d2 < bestD2 ) {

				bestD2 = d2;
				centreIdx = i;

			}

		}

		const ox = pos[ centreIdx * 3 ] || 0;
		const oy = pos[ centreIdx * 3 + 1 ] || 0;
		const oz = pos[ centreIdx * 3 + 2 ] || 0;

		const rand = seeded( ( seed ^ ( zVal * 7919 + aVal * 104729 ) ) >>> 0 );
		let meanX = 0, meanY = 0, meanZ = 0;
		let protonTotal = 0;
		for ( let i = 0; i < nucleonCount; i ++ ) {

			const x = ( pos[ i * 3 ] || 0 ) - ox;
			const y = ( pos[ i * 3 + 1 ] || 0 ) - oy;
			const z = ( pos[ i * 3 + 2 ] || 0 ) - oz;
			meanX += x;
			meanY += y;
			meanZ += z;

			const isP = protons[ i ] ? 1 : 0;
			protonTotal += isP;

			const o = i * 4;
			nucPosData[ o ] = x;
			nucPosData[ o + 1 ] = y;
			nucPosData[ o + 2 ] = z;
			nucPosData[ o + 3 ] = 0.85;

			nucMetaData[ o ] = isP;
			nucMetaData[ o + 1 ] = rand() * TAU;
			nucMetaData[ o + 2 ] = rand() * TAU;
			nucMetaData[ o + 3 ] = rand() * TAU;

		}

		clusterRadius = Math.max( 1.2, 1.2 * Math.cbrt( nucleonCount ) );
		uAuraCenter.value.set( meanX / nucleonCount, meanY / nucleonCount, meanZ / nucleonCount );
		uAuraRadius.value = clusterRadius * 2.35 + 1.2;

		const pFrac = protonTotal / nucleonCount;
		uAuraColor.value.setRGB(
			PROTON_RGB[ 0 ] * pFrac + NEUTRON_RGB[ 0 ] * ( 1 - pFrac ),
			PROTON_RGB[ 1 ] * pFrac + NEUTRON_RGB[ 1 ] * ( 1 - pFrac ),
			PROTON_RGB[ 2 ] * pFrac + NEUTRON_RGB[ 2 ] * ( 1 - pFrac )
		);

		sphereGeo.instanceCount = nucleonCount;
		bindGeo.instanceCount = nucleonCount;
		nucPosAttr.needsUpdate = true;
		nucMetaAttr.needsUpdate = true;

		// Default nucleon kind matches the centred nucleon at pan = (0, 0).
		shared.nucleonKind = protons[ centreIdx ] ? 'proton' : 'neutron';

	}

	const layer = {
		id: 'nucleus',
		top: DEFAULT_SPANS.nucleus.top,
		bottom: DEFAULT_SPANS.nucleus.bottom,
		unitLog,
		group,
		setSite( site, plan ) {

			const bounds = stepBounds( plan, 'nucleus' );
			layer.top = bounds.top;
			layer.bottom = bounds.bottom;

			const Z = plan?.target?.Z ?? shared.atom.Z ?? 8;
			const A = plan?.target?.A ?? isotope( Z );
			buildNucleus( Z, A, ( site?.seed ?? 1 ) >>> 0 );

		},
		update( frame ) {

			const scale = 10 ** ( unitLog - frame.s );
			const col = readColour( frame );

			uTime.value = frame.time ?? 0;
			uWeight.value = frame.weight ?? 1;
			uLabels.value = col.labels ?? 1;
			uGrey.value = col.grey ?? 0;

			const limit = clusterRadius + 1.8;
			const px = THREE.MathUtils.clamp( frame.pan?.x ?? 0, - limit, limit );
			const pz = THREE.MathUtils.clamp( frame.pan?.z ?? 0, - limit, limit );
			uPan.value.set( - px, 0, - pz );

			cameraInLocal( frame.camera, group, scale, _tmpVec, uBillboard.value, null );

		},
		pick( frame ) {

			if ( nucleonCount <= 0 ) return null;
			const scale = 10 ** ( unitLog - frame.s );
			pickRayLocal( frame.camera, group, scale, _rayOrigin, _rayDir );

			const ox = _rayOrigin.x, oy = _rayOrigin.y, oz = _rayOrigin.z;
			const dx = _rayDir.x, dy = _rayDir.y, dz = _rayDir.z;
			const px = uPan.value.x, pz = uPan.value.z;

			let hitIdx = - 1, hitDist = Infinity;
			let nearIdx = - 1, nearSin2 = Infinity;

			for ( let i = 0; i < nucleonCount; i ++ ) {

				const o = i * 4;
				const nx = nucPosData[ o ] + px;
				const ny = nucPosData[ o + 1 ];
				const nz = nucPosData[ o + 2 ] + pz;
				const r = nucPosData[ o + 3 ];

				const vx = nx - ox, vy = ny - oy, vz = nz - oz;
				const t = vx * dx + vy * dy + vz * dz;
				if ( t <= 0 ) continue;
				const v2 = vx * vx + vy * vy + vz * vz;
				const perp2 = Math.max( 0, v2 - t * t );
				if ( perp2 <= r * r ) {

					const tHit = t - Math.sqrt( Math.max( 0, r * r - perp2 ) );
					if ( tHit > 0 && tHit < hitDist ) {

						hitDist = tHit;
						hitIdx = i;

					}

				}

				const sin2 = perp2 / Math.max( v2, 1e-12 );
				if ( sin2 < nearSin2 ) {

					nearSin2 = sin2;
					nearIdx = i;

				}

			}

			const best = hitIdx >= 0 ? hitIdx : nearIdx;
			if ( best < 0 ) return null;
			const isProton = nucMetaData[ best * 4 ] > 0.5;
			if ( frame.s > - 14.95 ) shared.nucleonKind = isProton ? 'proton' : 'neutron';
			return { Z: isProton ? 1 : 0, A: 1 };

		},
		dispose() {

			group.removeFromParent();
			auraGeo.dispose();
			auraMat.dispose();
			bindGeo.dispose();
			bindMat.dispose();
			sphereGeo.dispose();
			sphereMat.dispose();

		}
	};

	return layer;

}

function createNucleonLayer( shared ) {

	const unitLog = - 15.5; // 1 local unit = 0.316 fm (nucleon radius 0.85 fm = 2.69)
	const group = new THREE.Group();
	group.name = 'Nucleon layer';

	const BOUND_R = 4.25;
	const uEye = uniform( new THREE.Vector3( 0, 5, 0 ) );
	const uCenterBound = uniform( new THREE.Vector4( 0, 0, 0, BOUND_R ) );
	const uQ0 = uniform( new THREE.Vector3( 1.2, 0.3, 0 ) );
	const uQ1 = uniform( new THREE.Vector3( - 0.6, - 0.4, 1.0 ) );
	const uQ2 = uniform( new THREE.Vector3( - 0.6, 0.1, - 1.0 ) );
	const uC0 = uniform( QCD_COLOURS[ 0 ].clone() );
	const uC1 = uniform( QCD_COLOURS[ 1 ].clone() );
	const uC2 = uniform( QCD_COLOURS[ 2 ].clone() );
	const uBagTint = uniform( new THREE.Color().setRGB( ...PROTON_RGB ) );
	const uState = uniform( new THREE.Vector4( 0, 0, 1, 1 ) ); // time, bagBlend, labels, weight
	const uBillboard = uniform( new THREE.Matrix3() );
	const uPulsePos = uniform( new THREE.Vector4( 0, 0, 0, 0.4 ) ); // xyz, radius
	const uPulseCol = uniform( new THREE.Color( 1, 1, 1 ) );
	const uPulseStrength = uniform( 0 );

	// 1. Lumpy, writhing gluon action-density volume and colour-flux tubes.
	const volGeo = new THREE.SphereGeometry( 1, 24, 16 );
	const volMat = additive( new THREE.MeshBasicNodeMaterial( { side: THREE.BackSide } ), false );
	{

		const localPos = positionGeometry.mul( uCenterBound.w ).add( uCenterBound.xyz );
		volMat.positionNode = localPos;
		volMat.colorNode = nucleonVolume(
			varying( localPos ),
			uEye,
			uCenterBound,
			uQ0,
			uQ1,
			uQ2,
			uC0,
			uC1,
			uC2,
			uBagTint,
			uState
		);

	}

	const volMesh = new THREE.Mesh( volGeo, volMat );
	volMesh.frustumCulled = false;
	volMesh.raycast = () => {};
	volMesh.renderOrder = 50;
	group.add( volMesh );

	// 2. Flickering virtual quark-antiquark pairs boiling out of the gluon sea.
	const seaCount = SEA_PAIR_COUNT * 2;
	const seaBaseData = new Float32Array( seaCount * 4 );
	const seaDirData = new Float32Array( seaCount * 4 );
	const seaColData = new Float32Array( seaCount * 4 );
	const rand = seeded( 0x19a7c35d );
	for ( let i = 0; i < SEA_PAIR_COUNT; i ++ ) {

		// Uniform inside the nucleon bag (r < 2.25 local units).
		const u = Math.cbrt( rand() ) * 2.25;
		const z = rand() * 2 - 1;
		const phi = rand() * TAU;
		const rxy = Math.sqrt( Math.max( 0, 1 - z * z ) );
		const bx = u * rxy * Math.cos( phi );
		const by = u * z;
		const bz = u * rxy * Math.sin( phi );

		const sz = rand() * 2 - 1;
		const sp = rand() * TAU;
		const sr = Math.sqrt( Math.max( 0, 1 - sz * sz ) );
		const dx = sr * Math.cos( sp ), dy = sz, dz = sr * Math.sin( sp );

		const phase = rand();
		const rate = 0.45 + rand() * 0.85;
		const qcd = QCD_COLOURS[ i % 3 ];

		// Quark (+1) in colour charge, antiquark (-1) in complementary anti-colour.
		for ( let side = 0; side < 2; side ++ ) {

			const o = ( i * 2 + side ) * 4;
			seaBaseData[ o ] = bx;
			seaBaseData[ o + 1 ] = by;
			seaBaseData[ o + 2 ] = bz;
			seaBaseData[ o + 3 ] = phase;

			seaDirData[ o ] = dx;
			seaDirData[ o + 1 ] = dy;
			seaDirData[ o + 2 ] = dz;
			seaDirData[ o + 3 ] = side === 0 ? 1 : - 1;

			seaColData[ o ] = side === 0 ? qcd.r : 1 - qcd.r * 0.85;
			seaColData[ o + 1 ] = side === 0 ? qcd.g : 1 - qcd.g * 0.85;
			seaColData[ o + 2 ] = side === 0 ? qcd.b : 1 - qcd.b * 0.85;
			seaColData[ o + 3 ] = rate;

		}

	}

	const seaGeo = instancedFrom( pointTriangle() );
	seaGeo.setAttribute( 'aSeaBase', new THREE.InstancedBufferAttribute( seaBaseData, 4 ) );
	seaGeo.setAttribute( 'aSeaDir', new THREE.InstancedBufferAttribute( seaDirData, 4 ) );
	seaGeo.setAttribute( 'aSeaCol', new THREE.InstancedBufferAttribute( seaColData, 4 ) );
	seaGeo.instanceCount = seaCount;

	const seaMat = additive( new THREE.MeshBasicNodeMaterial(), false );
	{

		const aBase = attribute( 'aSeaBase', 'vec4' );
		const aDir = attribute( 'aSeaDir', 'vec4' );
		const aCol = attribute( 'aSeaCol', 'vec4' );

		const life = fract( aBase.w.add( uState.x.mul( aCol.w ) ) );
		const arc = sin( life.mul( Math.PI ) );
		const sep = arc.mul( 0.42 ).mul( aDir.w );
		const centre = aBase.xyz.add( aDir.xyz.mul( sep ) ).add( uCenterBound.xyz );
		const size = arc.mul( 0.14 ).add( 0.05 );
		seaMat.positionNode = centre.add( uBillboard.mul( positionGeometry ).mul( size ) );

		const vCol = varying( aCol.rgb );
		const vPop = varying( arc.mul( arc ).mul( arc ) );

		const r2 = uv().dot( uv() );
		const spark = exp( r2.mul( - 6.5 ) ).mul( smoothstep( 0.72, 1.0, r2 ).oneMinus() );
		const luma = vCol.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		seaMat.colorNode = mix( vec3( luma ), vCol, uState.z ).mul( spark ).mul( vPop ).mul( uState.w ).mul( 0.52 );

	}

	const seaMesh = new THREE.Mesh( seaGeo, seaMat );
	seaMesh.frustumCulled = false;
	seaMesh.raycast = () => {};
	seaMesh.renderOrder = 51;
	group.add( seaMesh );

	// 3. Three valence quarks with live cycling QCD colour charge.
	const valPosData = new Float32Array( 3 * 4 );
	const valColData = new Float32Array( 3 * 4 );
	const valPosAttr = new THREE.InstancedBufferAttribute( valPosData, 4 ).setUsage( THREE.DynamicDrawUsage );
	const valColAttr = new THREE.InstancedBufferAttribute( valColData, 4 ).setUsage( THREE.DynamicDrawUsage );

	const valGeo = instancedFrom( pointTriangle() );
	valGeo.setAttribute( 'aValPos', valPosAttr );
	valGeo.setAttribute( 'aValCol', valColAttr );
	valGeo.instanceCount = 3;

	const valMat = additive( new THREE.MeshBasicNodeMaterial(), false );
	{

		const aPos = attribute( 'aValPos', 'vec4' );
		const aCol = attribute( 'aValCol', 'vec4' );
		valMat.positionNode = aPos.xyz.add( uBillboard.mul( positionGeometry ).mul( aPos.w ) );

		const vCol = varying( aCol.rgb );
		const vBoost = varying( aCol.w );

		const r2 = uv().dot( uv() );
		const edge = smoothstep( 0.76, 1.0, r2 ).oneMinus();
		const core = exp( r2.mul( - 18.0 ) ).mul( 1.25 );
		const halo = exp( r2.mul( - 3.4 ) ).mul( 0.62 );
		const glow = mix( vCol, vec3( 1.0, 0.98, 0.96 ), float( 0.65 ) ).mul( core ).add( vCol.mul( halo ) );
		const luma = glow.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		valMat.colorNode = mix( vec3( luma ), glow, uState.z ).mul( vBoost ).mul( edge ).mul( uState.w );

	}

	const valMesh = new THREE.Mesh( valGeo, valMat );
	valMesh.frustumCulled = false;
	valMesh.raycast = () => {};
	valMesh.renderOrder = 52;
	group.add( valMesh );

	// 4. Gluon exchange pulse zipping between swapping quarks as colour cycles.
	const pulseGeo = pointTriangle();
	const pulseMat = additive( new THREE.MeshBasicNodeMaterial(), false );
	{

		pulseMat.positionNode = uPulsePos.xyz.add( uBillboard.mul( positionGeometry ).mul( uPulsePos.w ) );
		const r2 = uv().dot( uv() );
		const glow = exp( r2.mul( - 5.2 ) ).mul( smoothstep( 0.74, 1.0, r2 ).oneMinus() );
		const luma = uPulseCol.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		pulseMat.colorNode = mix( vec3( luma ), uPulseCol, uState.z ).mul( glow ).mul( uPulseStrength ).mul( uState.w );

	}

	const pulseMesh = new THREE.Mesh( pulseGeo, pulseMat );
	pulseMesh.frustumCulled = false;
	pulseMesh.raycast = () => {};
	pulseMesh.renderOrder = 52;
	group.add( pulseMesh );

	// Subtle per-flavour dynamics from quarks( kind ) (u = +2/3, d = -1/3).
	let kind = 'proton';
	let valence = quarks( 'proton' );
	const swapPairs = [ [ 0, 1 ], [ 1, 2 ], [ 2, 0 ] ];
	const permTable = [
		[ 0, 1, 2 ],
		[ 1, 0, 2 ],
		[ 1, 2, 0 ],
		[ 0, 2, 1 ],
		[ 2, 0, 1 ],
		[ 2, 1, 0 ]
	];
	const curColors = [ QCD_COLOURS[ 0 ].clone(), QCD_COLOURS[ 1 ].clone(), QCD_COLOURS[ 2 ].clone() ];
	const curPos = [ new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3() ];

	function applyKind( nextKind ) {

		kind = nextKind === 'neutron' ? 'neutron' : 'proton';
		valence = quarks( kind );
		const rgb = kind === 'proton' ? PROTON_RGB : NEUTRON_RGB;
		uBagTint.value.setRGB( rgb[ 0 ], rgb[ 1 ], rgb[ 2 ] );

	}

	const layer = {
		id: 'nucleon',
		top: DEFAULT_SPANS.nucleon.top,
		bottom: DEFAULT_SPANS.nucleon.bottom,
		unitLog,
		group,
		setSite( site, plan ) {

			const bounds = stepBounds( plan, 'nucleon' );
			layer.top = bounds.top;
			layer.bottom = bounds.bottom;

			// When AsteriaMicro propagates a nucleon pick, target has A === 1
			// and Z === 1 (proton) or Z === 0 (neutron).
			if ( plan?.target?.A === 1 ) {

				applyKind( plan.target.Z > 0 ? 'proton' : 'neutron' );

			} else {

				applyKind( shared.nucleonKind || 'proton' );

			}

		},
		update( frame ) {

			if ( frame.s > - 14.95 && shared.nucleonKind && shared.nucleonKind !== kind ) {

				applyKind( shared.nucleonKind );

			}

			const scale = 10 ** ( unitLog - frame.s );
			const col = readColour( frame );
			const t = frame.time ?? 0;
			const w = frame.weight ?? 1;

			// Three confined valence quarks orbiting in balanced dynamical equilibrium.
			const isProton = kind === 'proton';
			const speedBias = isProton ? 1.0 : 0.88;
			const a0 = t * 1.15 * speedBias;
			const a1 = a0 + TAU / 3 + 0.25 * Math.sin( t * 0.73 );
			const a2 = a0 + 2 * TAU / 3 - 0.22 * Math.cos( t * 0.67 );
			const r0 = 1.24 + 0.22 * Math.sin( t * 1.41 );
			const r1 = 1.18 + 0.24 * Math.cos( t * 1.19 );
			const r2 = 1.28 + 0.20 * Math.sin( t * 1.63 + 1.1 );

			curPos[ 0 ].set( Math.cos( a0 ) * r0, 0.48 * Math.sin( t * 1.32 ), Math.sin( a0 ) * r0 );
			curPos[ 1 ].set( Math.cos( a1 ) * r1, 0.52 * Math.cos( t * 1.08 + 0.7 ), Math.sin( a1 ) * r1 );
			curPos[ 2 ].set( Math.cos( a2 ) * r2, - curPos[ 0 ].y - curPos[ 1 ].y, Math.sin( a2 ) * r2 );

			// Smoothly cycle QCD colour charges as gluons swap colour between pairs,
			// preserving R + G + B = white at every instant.
			const period = 2.4;
			const cycleIdx = Math.floor( t / period );
			const frac = ( t / period ) - cycleIdx;
			const pNow = permTable[ ( ( cycleIdx % 6 ) + 6 ) % 6 ];
			const swapStep = ( ( cycleIdx % 3 ) + 3 ) % 3;
			const [ sa, sb ] = swapPairs[ swapStep ];
			const swapT = THREE.MathUtils.smoothstep( frac, 0.24, 0.76 );

			for ( let i = 0; i < 3; i ++ ) curColors[ i ].copy( QCD_COLOURS[ pNow[ i ] ] );
			const colA = QCD_COLOURS[ pNow[ sa ] ];
			const colB = QCD_COLOURS[ pNow[ sb ] ];
			curColors[ sa ].copy( colA ).lerp( colB, swapT );
			curColors[ sb ].copy( colB ).lerp( colA, swapT );

			uC0.value.copy( curColors[ 0 ] );
			uC1.value.copy( curColors[ 1 ] );
			uC2.value.copy( curColors[ 2 ] );
			shared.quarkColor.copy( curColors[ 0 ] );

			// As the camera zooms toward quark scale, smoothly lock quark 0 to the
			// origin so the transition into the quark layer is dead-centre.
			const focus = 1 - THREE.MathUtils.smoothstep( frame.s, - 16.4, - 15.45 );
			const panLimit = 3.2;
			const px = THREE.MathUtils.clamp( frame.pan?.x ?? 0, - panLimit, panLimit ) * ( 1 - focus );
			const pz = THREE.MathUtils.clamp( frame.pan?.z ?? 0, - panLimit, panLimit ) * ( 1 - focus );
			const cx = - curPos[ 0 ].x * focus - px;
			const cy = - curPos[ 0 ].y * focus;
			const cz = - curPos[ 0 ].z * focus - pz;

			uCenterBound.value.set( cx, cy, cz, BOUND_R );
			uQ0.value.copy( curPos[ 0 ] );
			uQ1.value.copy( curPos[ 1 ] );
			uQ2.value.copy( curPos[ 2 ] );

			// Update the 3 valence quark billboards.
			for ( let i = 0; i < 3; i ++ ) {

				const q = valence?.[ i ];
				const isUp = q ? q.flavour === 'u' : i < 2;
				const o = i * 4;
				valPosData[ o ] = curPos[ i ].x + cx;
				valPosData[ o + 1 ] = curPos[ i ].y + cy;
				valPosData[ o + 2 ] = curPos[ i ].z + cz;
				// Keep the target quark compact as you dive in so it meets the point quark cleanly.
				valPosData[ o + 3 ] = ( isUp ? 0.54 : 0.46 ) * ( i === 0 ? 1 - 0.52 * focus : 1 );

				valColData[ o ] = curColors[ i ].r;
				valColData[ o + 1 ] = curColors[ i ].g;
				valColData[ o + 2 ] = curColors[ i ].b;
				valColData[ o + 3 ] = isUp ? 0.88 : 0.74;

			}

			valPosAttr.needsUpdate = true;
			valColAttr.needsUpdate = true;

			// Travelling gluon pulse during active colour exchange.
			const pulseArc = Math.sin( swapT * Math.PI );
			const pa = curPos[ sa ], pb = curPos[ sb ];
			uPulsePos.value.set(
				THREE.MathUtils.lerp( pa.x, pb.x, swapT ) + cx,
				THREE.MathUtils.lerp( pa.y, pb.y, swapT ) + cy + 0.16 * pulseArc,
				THREE.MathUtils.lerp( pa.z, pb.z, swapT ) + cz,
				0.32 + 0.22 * pulseArc
			);
			uPulseCol.value.copy( colA ).lerp( colB, 0.5 ).multiplyScalar( 1.25 );
			uPulseStrength.value = pulseArc * pulseArc * 0.75 * ( 1 - focus * 0.7 );

			const bagBlend = THREE.MathUtils.smoothstep( frame.s, - 15.35, - 14.45 );
			uState.value.set( t, bagBlend, col.labels ?? 1, w );
			cameraInLocal( frame.camera, group, scale, uEye.value, uBillboard.value, null );

		},
		pick() {

			// Nucleus already selects proton vs neutron; returning null here keeps
			// AsteriaMicro from overwriting the parent atom target.
			return null;

		},
		dispose() {

			group.removeFromParent();
			volGeo.dispose();
			volMat.dispose();
			seaGeo.dispose();
			seaMat.dispose();
			valGeo.dispose();
			valMat.dispose();
			pulseGeo.dispose();
			pulseMat.dispose();

		}
	};

	applyKind( 'proton' );
	return layer;

}

function createQuarkLayer( shared ) {

	const unitLog = - 18; // 1 local unit = 1 attometre
	const group = new THREE.Group();
	group.name = 'Quark layer';

	const uEye = uniform( new THREE.Vector3( 0, 1, 0 ) );
	const uCenterScale = uniform( new THREE.Vector4( 0, 0, 0, 1 ) ); // cx, cy, cz, invScale
	const uQuarkColor = uniform( QCD_COLOURS[ 0 ].clone() );
	const uState = uniform( new THREE.Vector4( 0, 1, 1, 1 ) ); // time, measured, labels, weight
	const uBillboard = uniform( new THREE.Matrix3() );

	// 1. Point quark and its swirling colour-charge field; loses detail past 1e-19 m.
	const volGeo = new THREE.SphereGeometry( 1, 24, 16 );
	const volMat = additive( new THREE.MeshBasicNodeMaterial( { side: THREE.BackSide } ), false );
	{

		const localPos = positionGeometry.mul( uCenterScale.w.mul( 1.65 ) ).add( uCenterScale.xyz );
		volMat.positionNode = localPos;
		volMat.colorNode = quarkVolume(
			varying( localPos ),
			uEye,
			uCenterScale,
			uQuarkColor,
			uState
		);

	}

	const volMesh = new THREE.Mesh( volGeo, volMat );
	volMesh.frustumCulled = false;
	volMesh.raycast = () => {};
	volMesh.renderOrder = 60;
	group.add( volMesh );

	// 2. Polarized virtual screening dipoles that dissolve past 1e-19 m.
	const sparkBase = new Float32Array( QUARK_SPARK_COUNT * 4 );
	const sparkMeta = new Float32Array( QUARK_SPARK_COUNT * 4 );
	const rand = seeded( 0x5c3e812b );
	for ( let i = 0; i < QUARK_SPARK_COUNT; i ++ ) {

		const r = 0.14 + Math.pow( rand(), 0.7 ) * 0.72;
		const z = rand() * 2 - 1;
		const phi = rand() * TAU;
		const rxy = Math.sqrt( Math.max( 0, 1 - z * z ) );
		const o = i * 4;
		sparkBase[ o ] = r * rxy * Math.cos( phi );
		sparkBase[ o + 1 ] = r * z;
		sparkBase[ o + 2 ] = r * rxy * Math.sin( phi );
		sparkBase[ o + 3 ] = rand();

		sparkMeta[ o ] = 0.45 + rand() * 0.9; // rate
		sparkMeta[ o + 1 ] = 0.024 + rand() * 0.036; // radius in view widths
		sparkMeta[ o + 2 ] = i % 2 === 0 ? 1 : 0; // colour vs anti-colour
		sparkMeta[ o + 3 ] = 0.4 + rand() * 0.6; // orbit speed

	}

	const sparkGeo = instancedFrom( pointTriangle() );
	sparkGeo.setAttribute( 'aSparkBase', new THREE.InstancedBufferAttribute( sparkBase, 4 ) );
	sparkGeo.setAttribute( 'aSparkMeta', new THREE.InstancedBufferAttribute( sparkMeta, 4 ) );
	sparkGeo.instanceCount = QUARK_SPARK_COUNT;

	const sparkMat = additive( new THREE.MeshBasicNodeMaterial(), false );
	{

		const aBase = attribute( 'aSparkBase', 'vec4' );
		const aMeta = attribute( 'aSparkMeta', 'vec4' );

		const life = fract( aBase.w.add( uState.x.mul( aMeta.x ) ) );
		const arc = sin( life.mul( Math.PI ) );
		const angle = uState.x.mul( aMeta.w );
		const c = cos( angle ), s = sin( angle );
		const rotPos = vec3(
			aBase.x.mul( c ).sub( aBase.z.mul( s ) ),
			aBase.y,
			aBase.x.mul( s ).add( aBase.z.mul( c ) )
		);
		const centre = rotPos.mul( uCenterScale.w ).add( uCenterScale.xyz );
		const size = aMeta.y.mul( arc.mul( 0.65 ).add( 0.35 ) ).mul( uCenterScale.w );
		sparkMat.positionNode = centre.add( uBillboard.mul( positionGeometry ).mul( size ) );

		const vPop = varying( arc.mul( arc ).mul( arc ) );
		const vKind = varying( aMeta.z );

		const r2 = uv().dot( uv() );
		const dotGlow = exp( r2.mul( - 6.0 ) ).mul( smoothstep( 0.72, 1.0, r2 ).oneMinus() );
		const anti = vec3( 1, 1, 1 ).sub( uQuarkColor.mul( 0.75 ) );
		const col = mix( anti, uQuarkColor, vKind );
		const luma = col.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		const measured = uState.y;
		sparkMat.colorNode = mix( vec3( luma ), col, uState.z.mul( measured ) )
			.mul( dotGlow ).mul( vPop ).mul( measured ).mul( uState.w ).mul( 0.45 );

	}

	const sparkMesh = new THREE.Mesh( sparkGeo, sparkMat );
	sparkMesh.frustumCulled = false;
	sparkMesh.raycast = () => {};
	sparkMesh.renderOrder = 61;
	group.add( sparkMesh );

	const layer = {
		id: 'quark',
		top: DEFAULT_SPANS.quark.top,
		bottom: DEFAULT_SPANS.quark.bottom,
		unitLog,
		group,
		setSite( site, plan ) {

			const bounds = stepBounds( plan, 'quark' );
			layer.top = bounds.top;
			layer.bottom = bounds.bottom;

		},
		update( frame ) {

			const scale = 10 ** ( unitLog - frame.s );
			const invScale = 10 ** ( frame.s - unitLog );
			const col = readColour( frame );
			const t = frame.time ?? 0;

			// Gently continue colour-charge drift when viewing quark directly.
			if ( frame.s < - 16.9 ) {

				const phase = ( t * 0.28 ) % 3;
				const i0 = Math.floor( phase );
				const i1 = ( i0 + 1 ) % 3;
				uQuarkColor.value.copy( QCD_COLOURS[ i0 ] ).lerp( QCD_COLOURS[ i1 ], phase - i0 );

			} else {

				uQuarkColor.value.copy( shared.quarkColor );

			}

			// Past ~1e-19 m nothing has been measured: smoothly drain detail.
			const measured = THREE.MathUtils.smoothstep( frame.s, - 19.65, - 18.35 );
			const limit = invScale * 0.45;
			const px = THREE.MathUtils.clamp( frame.pan?.x ?? 0, - limit, limit );
			const pz = THREE.MathUtils.clamp( frame.pan?.z ?? 0, - limit, limit );

			uCenterScale.value.set( - px, 0, - pz, invScale );
			uState.value.set( t, measured, col.labels ?? 1, frame.weight ?? 1 );
			cameraInLocal( frame.camera, group, scale, uEye.value, uBillboard.value, null );

		},
		pick() {

			return null;

		},
		dispose() {

			group.removeFromParent();
			volGeo.dispose();
			volMat.dispose();
			sparkGeo.dispose();
			sparkMat.dispose();

		}
	};

	return layer;

}

function createUnexploredLayer() {

	const unitLog = - 26.25; // midpoint of -19.5 .. -33
	const group = new THREE.Group();
	group.name = 'Unexplored quantum foam';

	const uDrift = uniform( new THREE.Vector3( 0, 0, 0 ) );
	const uState = uniform( new THREE.Vector4( - 26.25, 0, 0.5, 0 ) ); // s, time, turb, weight

	const foamGeo = new THREE.SphereGeometry( 1, 24, 16 );
	const foamMat = additive( new THREE.MeshBasicNodeMaterial( { side: THREE.BackSide } ), false );
	foamMat.colorNode = unexploredVolume( varying( positionGeometry ), uDrift, uState );

	const foamMesh = new THREE.Mesh( foamGeo, foamMat );
	foamMesh.frustumCulled = false;
	foamMesh.raycast = () => {};
	foamMesh.renderOrder = 70;
	group.add( foamMesh );

	let driftX = 0, driftZ = 0, lastPanX = 0, lastPanZ = 0;

	const layer = {
		id: 'unexplored',
		top: DEFAULT_SPANS.unexplored.top,
		bottom: DEFAULT_SPANS.unexplored.bottom,
		unitLog,
		group,
		setSite( site, plan ) {

			const bounds = stepBounds( plan, 'unexplored' );
			layer.top = bounds.top;
			layer.bottom = bounds.bottom;
			driftX = driftZ = lastPanX = lastPanZ = 0;

		},
		update( frame ) {

			const scale = 10 ** ( unitLog - frame.s );
			const invScale = 10 ** ( frame.s - unitLog );

			// Cancel group.scale in JS Float64 so the GPU always renders a clean
			// unit-scale enclosing sphere across all 13.5 decades.
			foamMesh.scale.setScalar( invScale * 1.5 );
			if ( frame.camera ) {

				_invQuat.copy( group.quaternion ).invert();
				foamMesh.position.copy( frame.camera.position ).sub( group.position ).applyQuaternion( _invQuat ).multiplyScalar( invScale );

			} else {

				foamMesh.position.set( 0, 0, 0 );

			}

			// Accumulate wrapped pan deltas in view-width units so panning is endless
			// at any depth without ever sending large coordinates to the GPU.
			const px = frame.pan?.x ?? 0;
			const pz = frame.pan?.z ?? 0;
			if ( px === 0 && pz === 0 ) {

				lastPanX = 0;
				lastPanZ = 0;

			} else {

				const dvx = ( px - lastPanX ) * scale;
				const dvz = ( pz - lastPanZ ) * scale;
				lastPanX = px;
				lastPanZ = pz;
				if ( Math.abs( dvx ) < 8 && Math.abs( dvz ) < 8 ) {

					driftX = wrap( driftX + dvx * 0.45, 32 );
					driftZ = wrap( driftZ + dvz * 0.45, 32 );

				}

			}

			const span = Math.max( 1, layer.top - layer.bottom );
			const turbulence = THREE.MathUtils.clamp( ( layer.top - frame.s ) / span, 0, 1 );
			uDrift.value.set( driftX, 0, driftZ );
			uState.value.set( frame.s, frame.time ?? 0, turbulence, frame.weight ?? 1 );

		},
		pick() {

			return null;

		},
		dispose() {

			group.removeFromParent();
			foamGeo.dispose();
			foamMat.dispose();

		}
	};

	return layer;

}

function createPlanckLayer() {

	const unitLog = - 34;
	const group = new THREE.Group();
	group.name = 'Planck floor';

	const uDrift = uniform( new THREE.Vector3( 0, 0, 0 ) );
	const uState = uniform( new THREE.Vector4( - 34, 0, 0.5, 0 ) ); // s, time, calm, weight
	const uInvScale = uniform( 1 );
	const uEye = uniform( new THREE.Vector3( 0, 0, 0 ) );
	const uBillboard = uniform( new THREE.Matrix3() );

	// 1. Calm, all-encompassing Planck-scale spacetime foam floor.
	const foamGeo = new THREE.SphereGeometry( 1, 24, 16 );
	const foamMat = additive( new THREE.MeshBasicNodeMaterial( { side: THREE.BackSide } ), false );
	foamMat.colorNode = planckVolume( varying( positionGeometry ), uDrift, uState );

	const foamMesh = new THREE.Mesh( foamGeo, foamMat );
	foamMesh.frustumCulled = false;
	foamMesh.raycast = () => {};
	foamMesh.renderOrder = 80;
	group.add( foamMesh );

	// 2. Soft nodal spacetime pearls wrapped endlessly around the eye for 3D parallax.
	const pearlPos = new Float32Array( PLANCK_PEARL_COUNT * 4 );
	const pearlMeta = new Float32Array( PLANCK_PEARL_COUNT * 4 );
	const rand = seeded( 0x7a42e91f );
	for ( let i = 0; i < PLANCK_PEARL_COUNT; i ++ ) {

		const o = i * 4;
		pearlPos[ o ] = rand();
		pearlPos[ o + 1 ] = rand();
		pearlPos[ o + 2 ] = rand();
		pearlPos[ o + 3 ] = 0.018 + rand() * 0.028;

		pearlMeta[ o ] = rand() * TAU;
		pearlMeta[ o + 1 ] = 0.25 + rand() * 0.45;
		pearlMeta[ o + 2 ] = 0.45 + rand() * 0.55;
		pearlMeta[ o + 3 ] = rand();

	}

	const pearlGeo = instancedFrom( pointTriangle() );
	pearlGeo.setAttribute( 'aPearl', new THREE.InstancedBufferAttribute( pearlPos, 4 ) );
	pearlGeo.setAttribute( 'aPearlMeta', new THREE.InstancedBufferAttribute( pearlMeta, 4 ) );
	pearlGeo.instanceCount = PLANCK_PEARL_COUNT;

	const pearlMat = additive( new THREE.MeshBasicNodeMaterial(), false );
	{

		const aPearl = attribute( 'aPearl', 'vec4' );
		const aMeta = attribute( 'aPearlMeta', 'vec4' );
		const box = float( 2.8 );
		const cell = fract( aPearl.xyz.sub( uDrift.div( box ) ) ).sub( 0.5 ).mul( box );
		const dist = cell.length();
		const centre = uEye.add( cell.mul( uInvScale ) );
		const size = aPearl.w.mul( uInvScale );
		pearlMat.positionNode = centre.add( uBillboard.mul( positionGeometry ).mul( size ) );

		const breath = sin( uState.y.mul( aMeta.y ).add( aMeta.x ) ).mul( 0.28 ).add( 0.72 );
		const rangeFade = smoothstep( 0.14, 0.42, dist ).mul( smoothstep( 1.0, 1.38, dist ).oneMinus() );
		const vAlpha = varying( breath.mul( rangeFade ).mul( aMeta.z ) );

		const r2 = uv().dot( uv() );
		const glow = exp( r2.mul( - 4.4 ) ).mul( smoothstep( 0.72, 1.0, r2 ).oneMinus() );
		const tint = mix( vec3( 0.62, 0.68, 0.80 ), vec3( 0.82, 0.84, 0.90 ), aMeta.w );
		pearlMat.colorNode = varying( tint ).mul( glow ).mul( vAlpha ).mul( uState.w ).mul( 0.34 );

	}

	const pearlMesh = new THREE.Mesh( pearlGeo, pearlMat );
	pearlMesh.frustumCulled = false;
	pearlMesh.raycast = () => {};
	pearlMesh.renderOrder = 81;
	group.add( pearlMesh );

	let driftX = 0, driftZ = 0, lastPanX = 0, lastPanZ = 0;

	const layer = {
		id: 'planck',
		top: DEFAULT_SPANS.planck.top,
		bottom: DEFAULT_SPANS.planck.bottom,
		unitLog,
		group,
		setSite( site, plan ) {

			const bounds = stepBounds( plan, 'planck' );
			layer.top = bounds.top;
			layer.bottom = Math.min( bounds.bottom, PLANCK_LOG );
			driftX = driftZ = lastPanX = lastPanZ = 0;

		},
		update( frame ) {

			const scale = 10 ** ( unitLog - frame.s );
			const invScale = 10 ** ( frame.s - unitLog );

			foamMesh.scale.setScalar( invScale * 1.5 );
			cameraInLocal( frame.camera, group, scale, uEye.value, uBillboard.value, null );
			foamMesh.position.copy( uEye.value );
			uInvScale.value = invScale;

			const px = frame.pan?.x ?? 0;
			const pz = frame.pan?.z ?? 0;
			if ( px === 0 && pz === 0 ) {

				lastPanX = 0;
				lastPanZ = 0;

			} else {

				const dvx = ( px - lastPanX ) * scale;
				const dvz = ( pz - lastPanZ ) * scale;
				lastPanX = px;
				lastPanZ = pz;
				if ( Math.abs( dvx ) < 8 && Math.abs( dvz ) < 8 ) {

					driftX = wrap( driftX + dvx * 0.35, 32 );
					driftZ = wrap( driftZ + dvz * 0.35, 32 );

				}

			}

			const span = Math.max( 0.5, layer.top - PLANCK_LOG );
			const calm = THREE.MathUtils.clamp( ( layer.top - frame.s ) / span, 0, 1 );
			uDrift.value.set( driftX, 0, driftZ );
			uState.value.set( frame.s, frame.time ?? 0, calm, frame.weight ?? 1 );

		},
		pick() {

			return null;

		},
		dispose() {

			group.removeFromParent();
			foamGeo.dispose();
			foamMat.dispose();
			pearlGeo.dispose();
			pearlMat.dispose();

		}
	};

	return layer;

}

/**
 * Create the eight matter layers of the shrink descent: molecule, atom,
 * electron-cloud, nucleus, nucleon, quark, unexplored and planck.
 */
export function createMatterLayers( { site, plan } = {} ) {

	const initialZ = plan?.target?.Z ?? 8;
	const shared = {
		lattice: {
			positions: null,
			numbers: null,
			count: 0,
			spanX: 30,
			spanZ: 30,
			originIdx: 0,
			version: 0
		},
		atom: {
			Z: initialZ,
			A: plan?.target?.A ?? isotope( initialZ ),
			index: 0
		},
		nucleonKind: 'proton',
		quarkColor: QCD_COLOURS[ 0 ].clone()
	};

	const layers = [
		createMoleculeLayer( shared ),
		createAtomLayer( shared ),
		createElectronCloudLayer( shared ),
		createNucleusLayer( shared ),
		createNucleonLayer( shared ),
		createQuarkLayer( shared ),
		createUnexploredLayer(),
		createPlanckLayer()
	];

	if ( site || plan ) {

		for ( const layer of layers ) layer.setSite( site, plan );

	}

	return layers;

}
