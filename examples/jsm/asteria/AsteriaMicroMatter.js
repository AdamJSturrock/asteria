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
const MAX_NEIGHBOURS = 48;
const MAX_NUCLEONS = 320;
const SPECKLE_COUNT = 1400;
const SEA_PAIR_COUNT = 40;
const QUARK_SPARK_COUNT = 44;
const PLANCK_PEARL_COUNT = 160;

const DEFAULT_SPANS = {
	molecule: { top: - 8.3, bottom: - 9.3 },
	atom: { top: - 9.3, bottom: - 11.3 },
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
	new THREE.Color().setRGB( 1.0, 0.14, 0.10 ),
	new THREE.Color().setRGB( 0.12, 1.0, 0.28 ),
	new THREE.Color().setRGB( 0.16, 0.46, 1.0 )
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

// Effective principal quantum numbers and Bohr radius (in ångström) for
// Slater's shielding rules: r_shell ≈ (n*)^2 * a0 / Z_eff.
const BOHR_ANGSTROM = 0.529177;
const SLATER_N_STAR = [ 1.0, 2.0, 3.0, 3.7, 4.0, 4.2, 4.3 ];
const MAX_ATOM_SHELLS = 5;

// Compute real occupied shell radii and angular characters from shells( Z )
// using Slater's shielding rules, anchored to atomRadius( Z ) on the outermost
// shell so the ruler and molecule handover stay true to scale. Every element
// up to Zn fits in five Slater groups (1s, 2sp, 3sp, 3d, 4sp); heavier atoms
// merge their closest inner shells in log-radius so the widest radial nodes
// and the valence shell stay intact.
function describeOrbitals( Z ) {

	const z = THREE.MathUtils.clamp( Math.round( Z || 8 ), 1, 118 );
	const counts = shells( z ) || [ 2, 6 ];
	const pm = atomRadius( z ) || 70;
	const rAtom = THREE.MathUtils.clamp( pm / 100, 0.25, 2.7 );

	// Split principal shells into Slater shielding groups: (ns, np), (nd), (nf).
	const groups = [];
	for ( let i = 0; i < counts.length; i ++ ) {

		const c = counts[ i ] || 0;
		if ( c <= 0 ) continue;
		const n = i + 1;
		const sp = Math.min( c, 8 );
		if ( sp > 0 ) {

			groups.push( {
				n,
				kind: 'sp',
				count: sp,
				pCount: Math.max( 0, sp - 2 ),
				dCount: 0,
				r: 0
			} );

		}

		const d = Math.min( Math.max( 0, c - 8 ), 10 );
		if ( d > 0 ) {

			groups.push( { n, kind: 'd', count: d, pCount: 0, dCount: d, r: 0 } );

		}

		const f = Math.max( 0, c - 18 );
		if ( f > 0 ) {

			groups.push( { n, kind: 'f', count: f, pCount: 0, dCount: 0, r: 0 } );

		}

	}

	if ( groups.length === 0 ) {

		groups.push( { n: 1, kind: 'sp', count: 1, pCount: 0, dCount: 0, r: 0 } );

	}

	// Slater's rules: compute shielding sigma, Z_eff and radius (n*)^2 a0 / Z_eff.
	for ( let gi = 0; gi < groups.length; gi ++ ) {

		const g = groups[ gi ];
		let sigma = ( g.count - 1 ) * ( g.n === 1 ? 0.30 : 0.35 );

		if ( g.kind === 'sp' ) {

			for ( let oj = 0; oj < groups.length; oj ++ ) {

				if ( oj === gi ) continue;
				const other = groups[ oj ];
				if ( other.n === g.n - 1 ) sigma += other.count * 0.85;
				else if ( other.n <= g.n - 2 ) sigma += other.count;

			}

		} else {

			// d and f electrons are shielded 1.00 by every group to their left.
			for ( let oj = 0; oj < gi; oj ++ ) sigma += groups[ oj ].count;

		}

		const zEff = Math.max( 0.5, z - sigma );
		const nStar = SLATER_N_STAR[ g.n - 1 ] ?? 4.3;
		g.r = ( nStar * nStar * BOHR_ANGSTROM ) / zEff;

	}

	groups.sort( ( a, b ) => a.r - b.r );

	// Merge closest inner pairs in log-radius for heavy atoms with > 5 groups,
	// leaving the outermost valence shell untouched.
	while ( groups.length > MAX_ATOM_SHELLS ) {

		let best = 0;
		let bestGap = Infinity;
		for ( let i = 0; i < groups.length - 2; i ++ ) {

			const gap = Math.log( Math.max( groups[ i + 1 ].r, 1e-4 ) / Math.max( groups[ i ].r, 1e-4 ) );
			if ( gap < bestGap ) {

				bestGap = gap;
				best = i;

			}

		}

		const a = groups[ best ];
		const b = groups[ best + 1 ];
		const total = a.count + b.count;
		groups.splice( best, 2, {
			n: b.n,
			kind: b.kind,
			count: total,
			pCount: Math.min( 6, a.pCount + b.pCount ),
			dCount: Math.min( 10, a.dCount + b.dCount ),
			r: Math.exp( ( a.count * Math.log( Math.max( a.r, 1e-4 ) ) + b.count * Math.log( Math.max( b.r, 1e-4 ) ) ) / total )
		} );

	}

	const nShells = groups.length;
	const outerGroup = groups[ nShells - 1 ];
	const outerHasOpenP = outerGroup.pCount > 0 && outerGroup.pCount < 6;
	// Pin the outermost shell to the empirical radius (atomRadius / 100 Å) so
	// p-orbital outer contours land right on the real radius (peak at 0.62 R)
	// and spherical s-only shells peak at 0.94 R, while keeping 1s at its exact
	// Slater radius and interpolating intermediate shells smoothly in log space.
	const rOuterTarget = outerHasOpenP ? rAtom : rAtom * 0.94;
	const scaleRatio = rOuterTarget / Math.max( outerGroup.r, 1e-4 );
	const hasOpenD = groups.some( g => g.kind === 'd' && g.dCount > 0 && g.dCount < 10 );
	const shellData = [];

	for ( let i = 0; i < MAX_ATOM_SHELLS; i ++ ) {

		if ( i >= nShells ) {

			shellData.push( { r: 0, weight: 0, pAmt: 0, dAmt: 0 } );
			continue;

		}

		const g = groups[ i ];
		const frac = nShells > 1 ? i / ( nShells - 1 ) : 1;
		const r = g.r * Math.pow( scaleRatio, frac );
		const isOuter = i === nShells - 1;

		// Only shells that are partly filled have a shape: a full shell sums
		// to a sphere (Unsöld's theorem), so closed cores stay spherical and
		// only the open valence p shell or an open d shell grows lobes.
		const openP = isOuter && g.pCount > 0 && g.pCount < 6;
		const openD = g.kind === 'd' && g.dCount > 0 && g.dCount < 10;
		const pAmt = openP ? 1 : 0;
		const dAmt = openD ? 1 : 0;

		// 1s is the brightest core; closed inner shells glow as clear radial
		// bands around dark gaps; open p/d shells lead the whole-atom view;
		// wide s-only valence shells (Na, Mg, Ca, Fe 4s) stay gentler.
		let weight = i === 0 ? 1.15 : 0.82;
		if ( openP || openD ) weight = 1.05;
		else if ( isOuter && i > 0 ) weight = hasOpenD ? 0.30 : 0.48;

		shellData.push( { r, weight, pAmt, dAmt } );

	}

	// Electrons per p orbital by Hund's rule (fill each of px, py, pz singly,
	// then pair), so carbon and silicon show two clean perpendicular dumbbells
	// (pz truly empty), nitrogen three equal ones, and oxygen/sulfur one paired
	// brighter dumbbell across the screen plus two singly occupied perpendiculars.
	const outerPCount = outerGroup.pCount || 0;
	const occ = [ 0, 0, 0 ];
	for ( let e = 0; e < Math.min( outerPCount, 6 ); e ++ ) occ[ e % 3 ] += 1;
	const occMax = Math.max( 1, occ[ 0 ] );
	const pOcc = [
		occ[ 0 ] / occMax,
		occ[ 1 ] / occMax,
		( occ[ 2 ] / occMax ) * 0.44
	];
	const hasD = shellData.some( sh => sh.dAmt > 0 );
	const frame = hasD ? 'cross' : 'p-axes';

	return { rAtom, nShells, pOcc, frame, shells: shellData };

}

// ---------------------------------------------------------------------------
// Volumetric WGSL raymarchers (compiled once, updated purely via uniforms)
// ---------------------------------------------------------------------------

// The probability density |psi|^2 of one atom, shell by shell at the real
// Slater radii. Closed shells are spherical, so they are projected exactly
// (an Abel transform of a smooth radial profile): the 1s core is a soft ball
// brightest at the nucleus and each inner shell a sphere with a gentle rim,
// never a thin Bohr ring. An open valence p shell is marched as dumbbell
// lobes and an open d shell as four-leaf clovers. Each shell fades out while
// it still fits inside the frame, so the camera diving through it never sees
// it as a coloured band across the edges: the view stays dark between the
// structures and the next shell inward takes over.
const atomVolume = wgslFn( `
fn atomVolume(
	hit: vec3f,
	eye: vec3f,
	center: vec3f,
	params: vec4f,
	s0: vec4f,
	s1: vec4f,
	s2: vec4f,
	s3: vec4f,
	s4: vec4f,
	axisA: vec3f,
	axisB: vec3f,
	occ: vec4f,
	baseCol: vec3f,
	nucCol: vec3f,
	colourState: vec4f,
	viewState: vec4f
) -> vec3f {

	let boundR = max( viewState.w, params.x );
	let tClock = params.z;
	let weight = params.w;
	if ( weight <= 0.0005 ) { return vec3f( 0.0 ); }

	let ro = eye - center;
	let dVec = ( hit - center ) - ro;
	let tBack = length( dVec );
	let rd = dVec / max( tBack, 1e-6 );
	let dEye = max( length( ro ), 1e-6 );
	let tClose = - dot( ro, rd );
	let b2 = max( 0.0, dot( ro, ro ) - tClose * tClose );

	// Orbital axes: e3 and e1 are set once per dive so the lobes face the
	// viewer, then stay fixed in space so looking around shows them in 3D.
	let e3 = normalize( axisA );
	let e1 = normalize( axisB - e3 * dot( axisB, e3 ) );
	let e2 = cross( e3, e1 );

	let grey = colourState.x;
	let labels = colourState.y;
	let bulkLuma = colourState.z;
	let speckVis = colourState.w;
	let invScale = max( viewState.x, 1e-6 );
	let nShells = max( viewState.z, 1.0 );
	let lastIdx: i32 = i32( nShells + 0.5 ) - 1i;

	// Soften raw CPK label colours slightly while keeping element hues vibrant
	// so lobes and inner shell bands glow clearly on dark space.
	let rawLuma = dot( baseCol, vec3f( 0.2126, 0.7152, 0.0722 ) );
	let rawSoft = mix( vec3f( rawLuma * 0.55 + 0.10 ), baseCol, 0.74 );
	let peakC = max( rawSoft.x, max( rawSoft.y, rawSoft.z ) );
	let softTint = rawSoft * ( 0.96 / max( peakC, 0.35 ) );
	let lobeTint = softTint;
	let midTint = mix( softTint, vec3f( 0.84, 0.92, 1.0 ), 0.38 );
	let coreTint = mix( softTint, vec3f( 0.96, 0.98, 1.0 ), 0.62 );

	var shellTable: array<vec4f, 5> = array<vec4f, 5>( s0, s1, s2, s3, s4 );
	var acc = vec3f( 0.0 );

	for ( var k: i32 = 0i; k < 5i; k = k + 1i ) {

		let sh = shellTable[ k ];
		let R = sh.x;
		if ( R <= 0.0001 ) { continue; }

		let ratio = R / dEye;
		let pAmt = sh.z;
		let dAmt = sh.w;
		let lobed = pAmt > 0.001 || dAmt > 0.001;
		let isCore = k == 0i;

		// Screen half-height spans tan(32.5 deg) ~= 0.637 * dEye. Spherical
		// shells have dark interiors and tight outer cutoffs, so fading them
		// over ratio 0.34..0.50 clears each band just before it can spill over
		// the top/bottom edges. Lobes fade as their outer contour reaches the
		// viewport height so near-camera petals never flood the view.
		let sphereFade = select( smoothstep( 0.34, 0.50, ratio ), smoothstep( 0.32, 0.48, ratio ), isCore );
		let lobeFade = select( smoothstep( 0.48, 0.72, ratio ), smoothstep( 0.54, 0.76, ratio ), pAmt > 0.001 );
		var vis = 1.0 - select( sphereFade, lobeFade, lobed );
		// Keep tiny inner cores bright and compact when viewed from afar while
		// gently tempering nested shells that shrink to a few pixels.
		let tinyAtten = select(
			mix( 0.35, 1.0, smoothstep( 0.012, 0.08, ratio ) ),
			mix( 0.65, 1.0, smoothstep( 0.008, 0.045, ratio ) ),
			isCore
		);
		vis = vis * tinyAtten;
		if ( vis < 0.002 ) { continue; }

		let beta2 = b2 / ( R * R );
		let beta = sqrt( beta2 );
		let shellFrac = select( 0.0, f32( k ) / max( nShells - 1.0, 1.0 ), nShells > 1.5 );
		let sphereTint = select( mix( midTint, softTint, shellFrac * 0.55 ), coreTint, isCore );

		if ( ! lobed ) {

			var column = 0.0;
			if ( isCore ) {

				// 1s: reads as a compact luminous core from afar, then opens into
				// the radial probability band P(r) ~ r^2 e^(-2r/a) around the dark
				// central cavity and bright nuclear speck as the camera dives in.
				let openUp = smoothstep( 0.03, 0.11, ratio );
				let db = beta - 1.0;
				let wCore = select( 0.22, 0.24, db > 0.0 );
				let ring1s = exp( - ( db * db ) / ( wCore * wCore ) ) * ( 1.0 - smoothstep( 1.20, 1.48, beta ) );
				let ball1s = exp( - beta2 / 0.45 );
				let innerGlow = 0.12 * exp( - beta2 / 0.22 ) * ( 1.0 - 0.78 * openUp );
				column = mix( ball1s, ring1s * 0.92 + innerGlow, openUp );

			} else {

				// Closed inner and s-valence shells: soft luminous radial bands
				// peaking at the Slater radius with genuine dark radial gaps inside
				// and a clean dark cutoff outside so the background stays black.
				let db = beta - 1.0;
				let wShell = select( 0.18, 0.21, db > 0.0 );
				let band = exp( - ( db * db ) / ( wShell * wShell ) );
				let innerVeil = 0.04 * ( 1.0 - smoothstep( 0.45, 1.05, beta ) ) * smoothstep( 0.15, 0.70, beta );
				let outerCut = 1.0 - smoothstep( 1.16, 1.40, beta );
				column = ( band * 0.92 + innerVeil ) * outerCut;

			}

			// Only the part of the sphere in front of the camera can be seen.
			if ( tClose < - R * 1.5 ) { column = 0.0; }
			acc = acc + sphereTint * ( column * sh.y * vis );
			continue;

		}

		let rMult = select( 1.52, 1.28, pAmt > 0.001 );
		let rOut = min( boundR * 0.98, R * rMult );
		if ( b2 >= rOut * rOut ) { continue; }
		let halfChord = sqrt( rOut * rOut - b2 );
		let t0 = max( 0.0, tClose - halfChord );
		let t1 = min( tBack, tClose + halfChord );
		if ( t1 <= t0 ) { continue; }

		let steps = 28;
		let dt = ( t1 - t0 ) / f32( steps );
		var sum = 0.0;
		for ( var j: i32 = 0i; j < steps; j = j + 1i ) {

			let t = t0 + ( f32( j ) + 0.5 ) * dt;
			let q = ro + rd * t;
			let r = max( length( q ), 1e-6 );
			let u = r / R;
			let dir = q / r;
			let ux = dot( dir, e1 );
			let uy = dot( dir, e2 );
			let uz = dot( dir, e3 );
			let ux2 = ux * ux;
			let uy2 = uy * uy;
			let uz2 = uz * uz;

			var dens = 0.0;
			if ( pAmt > 0.001 ) {

				// Valence p dumbbells: peak at 0.58 R so the visible outer tip
				// sits right on the real empirical radius R, pinching cleanly to
				// a dark node at the nucleus with cos^10 separation between axes.
				let qp = u / 0.58;
				let qq = qp * qp;
				let radial = qq * qq * qq * exp( 3.0 * ( 1.0 - qq ) );
				let tailFade = 1.0 - smoothstep( 0.95, 1.25, u );
				let ux4 = ux2 * ux2;
				let uy4 = uy2 * uy2;
				let uz4 = uz2 * uz2;
				let ang = occ.x * ux4 * ux4 * ux2 + occ.y * uy4 * uy4 * uy2 + occ.z * uz4 * uz4 * uz2;
				dens = radial * tailFade * ang * 3.8;

			} else {

				// Open 3d four-leaf clover: tight shell around the 3d Slater radius
				// with crisp nodal planes between the four diagonal petals.
				let qd = u / 0.78;
				let qq = qd * qd;
				let radial = qq * qq * qq * exp( 3.0 * ( 1.0 - qq ) );
				let tailFade = 1.0 - smoothstep( 1.18, 1.50, u );
				let cXY = 4.0 * ux2 * uy2;
				let cYZ = 4.0 * uy2 * uz2;
				let cZX = 4.0 * uz2 * ux2;
				dens = radial * tailFade * ( cXY * cXY + 0.16 * ( cYZ * cYZ + cZX * cZX ) ) * 2.4;

			}

			// Nothing glows right against the lens.
			let nearCam = smoothstep( 0.18 * dEye, 0.45 * dEye, t );
			let shimmer = 0.94 + 0.06 * sin( u * 5.0 - tClock * 0.9 + ux * 2.3 + uy * 1.7 );
			sum = sum + dens * nearCam * shimmer * dt;

		}

		acc = acc + lobeTint * ( sum / R * sh.y * vis );

	}

	// Faint bright nuclear speck at the exact centre, fading out as the
	// electron-cloud layer's matching speck fades in around s = -11.3.
	if ( speckVis > 0.0005 ) {

		let tClosest = clamp( tClose, 0.0, tBack );
		let rClose = length( ro + rd * tClosest );
		let rView = rClose / invScale;
		let pin = exp( - ( rView * rView ) / ( 0.0034 * 0.0034 ) ) * 1.45;
		let halo = exp( - ( rView * rView ) / ( 0.0140 * 0.0140 ) ) * 0.30;
		let speckTint = mix( nucCol, vec3f( 1.0, 0.96, 0.94 ), 0.68 );
		let haloTint = mix( softTint, nucCol, 0.70 );
		acc = acc + ( speckTint * pin + haloTint * halo ) * speckVis;

	}

	let compressed = acc / ( vec3f( 1.0 ) + acc * 0.5 );
	let luma = dot( compressed, vec3f( 0.2126, 0.7152, 0.0722 ) );
	let mono = vec3f( max( luma, luma * bulkLuma * 1.35 ) );
	let mixed = mix( mono, compressed, labels );
	let finalCol = mix( mixed, mono, grey * ( 1.0 - labels ) );
	return finalCol * weight;

}
` );

// Lumpy writhing gluon action-density field (lattice QCD look) plus sharp
// Y-junction colour-flux tubes joining the three valence quarks on a dark
// background.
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
	let focus = state.y;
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
	let v0 = q0 - junction;
	let v1 = q1 - junction;
	let v2 = q2 - junction;
	let w0 = ro - junction;

	// Analytical ray-to-segment distance for each arm of the Y-shaped flux tube
	// so the three colour-flux tubes read crisp and flicker-free from any angle.
	let b0 = dot( rd, v0 );
	let c0Len = dot( v0, v0 );
	let d0 = dot( rd, w0 );
	let e0 = dot( v0, w0 );
	let s0 = clamp( ( e0 - b0 * d0 ) / max( c0Len - b0 * b0, 1e-6 ), 0.0, 1.0 );
	let t0 = clamp( s0 * b0 - d0, tNear, tFar );
	let diff0 = ( ro + rd * t0 ) - ( junction + v0 * s0 );
	let dist0sq = dot( diff0, diff0 );

	let b1 = dot( rd, v1 );
	let c1Len = dot( v1, v1 );
	let e1 = dot( v1, w0 );
	let s1 = clamp( ( e1 - b1 * d0 ) / max( c1Len - b1 * b1, 1e-6 ), 0.0, 1.0 );
	let t1 = clamp( s1 * b1 - d0, tNear, tFar );
	let diff1 = ( ro + rd * t1 ) - ( junction + v1 * s1 );
	let dist1sq = dot( diff1, diff1 );

	let b2 = dot( rd, v2 );
	let c2Len = dot( v2, v2 );
	let e2 = dot( v2, w0 );
	let s2 = clamp( ( e2 - b2 * d0 ) / max( c2Len - b2 * b2, 1e-6 ), 0.0, 1.0 );
	let t2 = clamp( s2 * b2 - d0, tNear, tFar );
	let diff2 = ( ro + rd * t2 ) - ( junction + v2 * s2 );
	let dist2sq = dot( diff2, diff2 );

	let whiteKnot = vec3f( 0.92, 0.94, 0.98 );
	let rip0 = 0.84 + 0.16 * sin( s0 * 14.0 - tClock * 4.2 );
	let rip1 = 0.84 + 0.16 * sin( s1 * 14.0 - tClock * 4.2 + 2.094 );
	let rip2 = 0.84 + 0.16 * sin( s2 * 14.0 - tClock * 4.2 + 4.189 );

	let arm0 = ( exp( - dist0sq / ( 0.0115 * 0.0115 ) ) * 0.72 + exp( - dist0sq / ( 0.026 * 0.026 ) ) * 0.26 ) * rip0;
	let arm1 = ( exp( - dist1sq / ( 0.0115 * 0.0115 ) ) * 0.72 + exp( - dist1sq / ( 0.026 * 0.026 ) ) * 0.26 ) * rip1;
	let arm2 = ( exp( - dist2sq / ( 0.0115 * 0.0115 ) ) * 0.72 + exp( - dist2sq / ( 0.026 * 0.026 ) ) * 0.26 ) * rip2;

	let colArm0 = mix( whiteKnot, c0, smoothstep( 0.0, 0.52, s0 ) );
	let colArm1 = mix( whiteKnot, c1, smoothstep( 0.0, 0.52, s1 ) );
	let colArm2 = mix( whiteKnot, c2, smoothstep( 0.0, 0.52, s2 ) );

	let tubeDim = 1.0 - 0.65 * focus;
	var acc = ( colArm0 * arm0 + colArm1 * arm1 + colArm2 * arm2 ) * tubeDim;

	// Subtle glowing colour-singlet knot where the three Y-arms converge.
	let tJ = clamp( - dot( w0, rd ), tNear, tFar );
	let dj = ( ro + rd * tJ ) - junction;
	let knot = exp( - dot( dj, dj ) / ( 0.018 * 0.018 ) ) * 0.35 * tubeDim;
	acc = acc + whiteKnot * knot;

	// Volumetric domain-warped gluon action-density lumps (sparse, high-contrast
	// blobs with dark empty space between them).
	let steps = 40;
	let span = tFar - tNear;
	let dt = span / f32( steps );
	let jitter = fract( sin( dot( rd, vec3f( 27.131, 91.773, 53.419 ) ) ) * 43758.5453 );
	let lumpFade = 1.0 - 0.72 * focus;

	for ( var i: i32 = 0; i < 40; i = i + 1 ) {

		let t = tNear + ( f32( i ) + jitter ) * dt;
		let q = ro + rd * t;
		let r = length( q );
		let bag = 1.0 - smoothstep( 0.14, 0.285, r );
		if ( bag <= 0.001 ) { continue; }

		let qs = q * 19.0;
		let warp = vec3f(
			sin( qs.y * 0.95 + tClock * 1.15 ) + cos( qs.z * 0.88 - tClock * 0.85 ),
			sin( qs.z * 0.98 - tClock * 1.02 ) + cos( qs.x * 0.91 + tClock * 0.79 ),
			sin( qs.x * 0.93 + tClock * 0.91 ) + cos( qs.y * 0.86 - tClock * 1.08 )
		);
		let p1 = qs * 0.92 + warp * 0.58;
		let g1 = dot( sin( p1 ), cos( p1.yzx ) );
		let p2 = p1 * 1.65 - warp * 0.38 + vec3f( tClock * 0.55, - tClock * 0.44, tClock * 0.39 );
		let g2 = dot( sin( p2 ), cos( p2.zxy ) );
		let field = g1 * 0.72 + g2 * 0.34;

		let lp = smoothstep( 0.46, 1.22, field );
		let ln = smoothstep( 0.54, 1.26, - field );
		let lumpPos = lp * lp * bag;
		let lumpNeg = ln * ln * bag;

		// Weight gluon lump colour by proximity to the three live valence quarks.
		let dq0 = q - q0;
		let dq1 = q - q1;
		let dq2 = q - q2;
		let k0 = 1.0 / ( dot( dq0, dq0 ) + 0.009 );
		let k1 = 1.0 / ( dot( dq1, dq1 ) + 0.009 );
		let k2 = 1.0 / ( dot( dq2, dq2 ) + 0.009 );
		let localQcd = ( c0 * k0 + c1 * k1 + c2 * k2 ) / max( k0 + k1 + k2, 1e-4 );
		let antiQcd = vec3f( 1.0 ) - localQcd * 0.78;
		let tintedPos = mix( localQcd, bagTint, 0.08 );

		let col = tintedPos * ( lumpPos * 4.4 ) + antiQcd * ( lumpNeg * 2.4 );
		acc = acc + col * dt * lumpFade;

	}

	let compressed = acc / ( vec3f( 1.0 ) + acc * 0.42 );
	let luma = dot( compressed, vec3f( 0.2126, 0.7152, 0.0722 ) );
	let finalCol = mix( vec3f( luma ), compressed, labels );
	return finalCol * weight;

}
` );

// A quark as a crisp point of colour charge in its swirling polarized field on
// a dark background. By 1e-19 m, measured drops to 0: the sharp point and vivid
// colour dissolve honestly into dim near-monochrome uncertainty that hands over
// to quantum foam.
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
	let boundR = 0.35 * invScale;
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

	let dimMono = vec3f( 0.44, 0.49, 0.58 );
	let colourAmt = measured * measured * labels;
	let activeCol = mix( dimMono, qCol, colourAmt );
	let antiRaw = vec3f( 1.0 ) - qCol * 0.82;
	let antiCol = mix( dimMono * 0.88, antiRaw, colourAmt );
	let uncert = 1.0 - measured;

	let steps = 36;
	let span = tFar - tNear;
	let dt = span / f32( steps );
	let dtView = dt / invScale;
	let jitter = fract( sin( dot( rd, vec3f( 41.123, 19.781, 73.913 ) ) ) * 43758.5453 );

	var acc = vec3f( 0.0 );
	for ( var i: i32 = 0; i < 36; i = i + 1 ) {

		let t = tNear + ( f32( i ) + jitter ) * dt;
		// Work in view-width units so the point quark never falsely expands.
		let p = ( ro + rd * t ) / invScale;
		let r = length( p );
		let edge = 1.0 - smoothstep( 0.19, 0.335, r );
		if ( edge <= 0.001 ) { continue; }

		// Helical swirl of the polarized chromoelectric field around the charge.
		let swirlAngle = tClock * 0.72 + 0.34 / ( r + 0.085 );
		let ca = cos( swirlAngle );
		let sa = sin( swirlAngle );
		let ps = vec3f( p.x * ca - p.z * sa, p.y, p.x * sa + p.z * ca );

		let warp = vec3f(
			sin( ps.y * 18.0 + tClock * 1.1 ) + cos( ps.z * 16.5 - tClock * 0.9 ),
			sin( ps.z * 19.0 - tClock * 1.0 ) + cos( ps.x * 17.5 + tClock * 0.85 ),
			sin( ps.x * 17.0 + tClock * 0.95 ) + cos( ps.y * 16.0 - tClock * 1.05 )
		);
		let pw = ps * 18.5 + warp * 0.62;
		let g1 = dot( sin( pw ), cos( pw.yzx ) );
		let g2 = dot( sin( pw * 1.7 - warp * 0.38 ), cos( pw.zxy * 1.7 ) );
		let field = g1 * 0.72 + g2 * 0.32;

		// High-contrast sparse swirling filaments when measured; dark space between.
		let fPos = smoothstep( 0.44, 1.18, field );
		let fAnti = smoothstep( 0.56, 1.24, - field );
		let filPos = fPos * fPos * exp( - r * 5.2 ) * measured;
		let filAnti = fAnti * fAnti * smoothstep( 0.03, 0.11, r ) * exp( - r * 5.6 ) * measured;
		let innerCoreField = exp( - r * 14.5 ) * 0.42 * measured;

		// Past 1e-19 m: fine detail drains into dim near-monochrome uncertainty
		// ripples matching the quantum foam below.
		let pu = p * 9.5 + vec3f(
			sin( p.y * 5.0 + tClock * 0.35 ),
			cos( p.z * 5.0 - tClock * 0.30 ),
			sin( p.x * 5.0 + tClock * 0.28 )
		) * 0.45;
		let uWave = dot( sin( pu ), cos( pu.yzx ) );
		let uVeil = ( 0.26 + 0.74 * exp( - abs( uWave ) * 4.4 ) ) * exp( - r * 5.8 ) * uncert * 0.48;

		let measuredCol = activeCol * ( filPos * 2.8 + innerCoreField ) + antiCol * ( filAnti * 1.7 );
		let uncertCol = dimMono * uVeil;
		acc = acc + ( measuredCol + uncertCol ) * edge * dtView * 1.65;

	}

	// Exact ray-closest pinpoint colour charge: crisp and saturated when
	// measured, dissolving cleanly away by s = -19.
	let tClosest = clamp( - dot( ro, rd ), tNear, tFar );
	let pClose = ( ro + rd * tClosest ) / invScale;
	let rClose2 = dot( pClose, pClose );
	let pinCore = exp( - rClose2 * 16000.0 ) * 1.45 * measured;
	let pinHalo = exp( - rClose2 * 1200.0 ) * 0.72 * measured;
	acc = acc + mix( activeCol, vec3f( 1.0, 0.98, 0.96 ), 0.34 ) * pinCore + activeCol * pinHalo;

	let compressed = acc / ( vec3f( 1.0 ) + acc * 0.42 );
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
	const uCloseFade = uniform( new THREE.Vector4( 1, 1, 1, 1 ) ); // restCore, bond, halo, centre
	const uThermal = uniform( 0 );
	const uHot = uniform( 0 );
	const uLabels = uniform( 1 );
	const uGrey = uniform( 0 );
	const uBulkLuma = uniform( 0.45 );
	const uScale = uniform( 1 );
	const uOuterR = uniform( 35 );
	const uBillboard = uniform( new THREE.Matrix3() );
	const uViewForward = uniform( new THREE.Vector3( 0, 1, 0 ) );
	const uCamWorld = uniform( new THREE.Vector3( 0, 1, 0 ) );
	const uCamAxis = uniform( new THREE.Vector4( 0, - 1, 0, 1 ) ); // look dir xyz, distance to origin w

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

		// Measure depth along the camera's optical axis and projected apparent
		// screen radius. Keeping the depth clip gentle lets planar rings (S8
		// crowns, porphyrin) stay intact into the foreground, while apparent-
		// size clipping shrinks and fades large atoms (such as liquid water
		// oxygens) before they can loom over the lens and wash the frame.
		const worldPos = modelWorldMatrix.mul( vec4( centre, 1 ) ).xyz;
		const zView = worldPos.sub( uCamWorld ).dot( uCamAxis.xyz );
		const zRatio = zView.div( uCamAxis.w );
		const dzView = zView.sub( uCamAxis.w );
		const appR = aAtom.w.mul( uScale ).div( zView.max( float( 0.005 ) ).mul( float( 0.637 ) ) );
		const zNearScale = smoothstep( float( 0.36 ), float( 0.50 ), zRatio );
		const zNearFade = smoothstep( float( 0.36 ), float( 0.56 ), zRatio );
		const sizeScale = smoothstep( float( 0.24 ), float( 0.38 ), appR ).oneMinus();
		const sizeFade = smoothstep( float( 0.18 ), float( 0.34 ), appR ).oneMinus();
		const nearScale = zNearScale.mul( sizeScale );
		const nearFade = zNearFade.mul( sizeFade );
		const farFade = smoothstep( float( 0.45 ), float( 1.65 ), dzView ).oneMinus();
		const depthShade = farFade.mul( 0.78 ).add( 0.22 );

		// Fade the centred target atom earlier than its neighbours so the
		// atom layer's orbital lobes replace the solid ball cleanly by s = -9.3.
		const originDist = worldPos.length().div( uScale.max( 1e-6 ) );
		const isCentre = smoothstep( float( 0.30 ), float( 0.65 ), originDist ).oneMinus();
		const atomClose = mix( uCloseFade.x, uCloseFade.w, isCentre );
		const closeScale = smoothstep( float( 0.005 ), float( 0.04 ), atomClose );

		// Collapse clipped or faded atoms to zero radius in the vertex stage so
		// they emit no fragments and never write depth-buffer cutouts.
		const radius = aAtom.w.mul( nearScale ).mul( closeScale );
		coreMat.positionNode = centre.add( uBillboard.mul( positionGeometry ).mul( radius ) );

		const radial = vec2( worldPos.x, worldPos.z ).div( uScale.max( 1e-6 ) ).length();
		const edgeFade = smoothstep( uOuterR.mul( 0.62 ), uOuterR, radial ).oneMinus();

		const vTint = varying( aTint.rgb );
		const vShade = varying( depthShade );
		const vEdge = varying( edgeFade.mul( nearFade ).mul( farFade ).mul( atomClose ) );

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

	// Soft outer ptychography halo around every atom, depth-tested against
	// foreground atom cores so background halos never bleed through them.
	const haloGeo = instancedFrom( pointTriangle() );
	haloGeo.setAttribute( 'aAtom', atomPosAttr );
	haloGeo.setAttribute( 'aTint', atomColAttr );
	haloGeo.instanceCount = 1;

	const haloMat = additive( new THREE.MeshBasicNodeMaterial(), true );
	{

		const aAtom = attribute( 'aAtom', 'vec4' );
		const aTint = attribute( 'aTint', 'vec4' );
		const centre = aAtom.xyz.add( thermalOffset( aTint.w, uTime, uThermal ) );
		const worldPos = modelWorldMatrix.mul( vec4( centre, 1 ) ).xyz;
		const zView = worldPos.sub( uCamWorld ).dot( uCamAxis.xyz );
		const zRatio = zView.div( uCamAxis.w );
		const dzView = zView.sub( uCamAxis.w );
		const appR = aAtom.w.mul( uScale ).div( zView.max( float( 0.005 ) ).mul( float( 0.637 ) ) );
		const zNearScale = smoothstep( float( 0.42 ), float( 0.56 ), zRatio );
		const zNearFade = smoothstep( float( 0.42 ), float( 0.62 ), zRatio );
		const sizeScale = smoothstep( float( 0.20 ), float( 0.34 ), appR ).oneMinus();
		const sizeFade = smoothstep( float( 0.16 ), float( 0.30 ), appR ).oneMinus();
		const nearFade = zNearFade.mul( sizeFade );
		const farFade = smoothstep( float( 0.30 ), float( 1.20 ), dzView ).oneMinus();
		const originDist = worldPos.length().div( uScale.max( 1e-6 ) );
		const isCentre = smoothstep( float( 0.30 ), float( 0.65 ), originDist ).oneMinus();
		const haloClose = mix( uCloseFade.z, uCloseFade.w, isCentre );

		// Sit slightly behind the atom's own core billboard so the glow wraps the
		// rim cleanly instead of washing out the sphere shading or foreground atoms.
		const radius = aAtom.w.mul( 1.85 ).mul( zNearScale ).mul( sizeScale ).mul( smoothstep( float( 0.005 ), float( 0.04 ), haloClose ) );
		const haloOrigin = centre.sub( uViewForward.mul( aAtom.w.mul( 0.15 ) ) );
		haloMat.positionNode = haloOrigin.add( uBillboard.mul( positionGeometry ).mul( radius ) );

		const radial = vec2( worldPos.x, worldPos.z ).div( uScale.max( 1e-6 ) ).length();
		const edgeFade = smoothstep( uOuterR.mul( 0.62 ), uOuterR, radial ).oneMinus();

		const vTint = varying( aTint.rgb );
		const vFade = varying( edgeFade.mul( nearFade ).mul( farFade ).mul( haloClose ) );

		const r2 = uv().dot( uv() );
		const soft = exp( r2.mul( - 3.6 ) ).mul( smoothstep( 0.72, 1.0, r2 ).oneMinus() );
		const mono = vec3( uBulkLuma.max( 0.24 ) );
		const col = mix( mono, vTint, uLabels );
		haloMat.colorNode = mix( col, mono, uGrey.mul( uLabels.oneMinus() ) ).mul( soft ).mul( vFade ).mul( uWeight ).mul( 0.085 );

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

		// Clip any bond whose nearer endpoint gets close enough to flare across
		// the viewport, while keeping planar foreground rings (like S8 crowns)
		// intact; also fade bonds attached to the centred atom early with it.
		const worldA = modelWorldMatrix.mul( vec4( pA, 1 ) ).xyz;
		const worldB = modelWorldMatrix.mul( vec4( pB, 1 ) ).xyz;
		const zA = worldA.sub( uCamWorld ).dot( uCamAxis.xyz );
		const zB = worldB.sub( uCamWorld ).dot( uCamAxis.xyz );
		const zMin = zA.min( zB );
		const zMid = zA.add( zB ).mul( 0.5 );
		const zRatioMin = zMin.div( uCamAxis.w );
		const dzMid = zMid.sub( uCamAxis.w );
		const appBondW = float( 0.112 ).mul( uScale ).div( zMin.max( float( 0.005 ) ).mul( float( 0.637 ) ) );
		const appBondFade = smoothstep( float( 0.08 ), float( 0.16 ), appBondW ).oneMinus();
		const nearFade = smoothstep( float( 0.36 ), float( 0.56 ), zRatioMin ).mul( appBondFade );
		const farFade = smoothstep( float( 0.30 ), float( 1.25 ), dzMid ).oneMinus();
		const minOriginDist = worldA.length().min( worldB.length() ).div( uScale.max( 1e-6 ) );
		const isCentreBond = smoothstep( float( 0.30 ), float( 0.65 ), minOriginDist ).oneMinus();
		const bondClose = mix( uCloseFade.y, uCloseFade.w, isCentreBond );

		// Negative aBondCol.w marks ice Ih hydrogen-bond bridges, rendered slimmer
		// and softly beaded so they read distinctly from covalent O-H bonds.
		const isHBond = float( 0 ).greaterThan( aBondCol.w );
		const bondStrength = aBondCol.w.abs();
		const halfWidth = isHBond.select( float( 0.088 ), float( 0.112 ) )
			.mul( smoothstep( float( 0.36 ), float( 0.50 ), zRatioMin ) )
			.mul( smoothstep( float( 0.005 ), float( 0.04 ), bondClose ) );

		const pos = mix( pA, pB, along ).add( sideways.mul( across ).mul( halfWidth ) );
		bondMat.positionNode = pos;

		const worldPos = modelWorldMatrix.mul( vec4( pos, 1 ) ).xyz;
		const radial = vec2( worldPos.x, worldPos.z ).div( uScale.max( 1e-6 ) ).length();
		const edgeFade = smoothstep( uOuterR.mul( 0.62 ), uOuterR, radial ).oneMinus();
		const foreshorten = sideLen.clamp( 0.0, 1.0 );

		const vAlong = varying( along );
		const vAcross = varying( across );
		const vCol = varying( aBondCol.rgb );
		const vKind = varying( isHBond.select( float( 1 ), float( 0 ) ) );
		const vFade = varying( edgeFade.mul( nearFade ).mul( farFade ).mul( foreshorten ).mul( bondStrength ).mul( bondClose ) );

		const profile = exp( vAcross.mul( vAcross ).mul( - 6.0 ) );
		const endCap = smoothstep( 0.0, 0.14, vAlong ).mul( smoothstep( 0.86, 1.0, vAlong ).oneMinus() );
		const dashWave = sin( vAlong.mul( Math.PI * 3.0 ) );
		const dash = mix( float( 1 ), dashWave.mul( dashWave ).mul( 0.55 ).add( 0.45 ), vKind );
		const mono = vec3( uBulkLuma.mul( 0.55 ).add( 0.45 ) );
		const labelCol = mix( vCol, vec3( 0.92, 0.96, 1.0 ), mix( float( 0.32 ), float( 0.18 ), vKind ) );
		const col = mix( mono, labelCol, uLabels );
		bondMat.colorNode = mix( col, mono, uGrey.mul( uLabels.oneMinus() ) ).mul( profile ).mul( endCap ).mul( dash ).mul( vFade ).mul( uWeight ).mul( 0.54 );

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
			let minZ = Infinity, maxZ = - Infinity;

			for ( let i = 0; i < atomCount; i ++ ) {

				const x = srcPos[ i * 3 ] - ox;
				const y = srcPos[ i * 3 + 1 ] - oy;
				const z = srcPos[ i * 3 + 2 ] - oz;
				if ( x < minX ) minX = x;
				if ( x > maxX ) maxX = x;
				if ( z < minZ ) minZ = z;
				if ( z > maxZ ) maxZ = z;

				const Z = srcZ[ i ] || 1;
				// Use a gentle sub-linear radius curve so large cations (Ca, Na, Mg, Fe)
				// stay larger than O, C and H without visually swallowing covalent bonds.
				let radius = THREE.MathUtils.clamp( Math.pow( ( atomRadius( Z ) || 70 ) / 100, 0.72 ) * 0.35, 0.16, 0.50 );
				// Liquid water has no lattice to show its density, so ball-and-stick
				// sizes leave it looking like a gas. Compact space-filling sizes let
				// molecules touch with Cl- clearly larger than Na+, without looming
				// as oversized red spheres near the camera.
				if ( latticeKind === 'liquid' ) radius = Z === 1 ? 0.30 : Z === 8 ? 0.50 : Z === 11 ? 0.48 : Z === 17 ? 0.68 : radius;
				if ( latticeKind === 'rings' ) radius = 0.28;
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

			// Temper per-bond glow in high-coordination metallic and ionic lattices
			// (8-coord BCC iron, 6-coord rocksalt halite) so aligned rows never stack
			// additively into white flare streaks.
			const baseBondStrength =
				latticeKind === 'bcc' ? 0.52 :
				latticeKind === 'rocksalt' ? 0.58 :
				materialId === 'hematite' ? 0.68 :
				materialId === 'olivine' ? 0.74 :
				materialId === 'calcite' ? 1.05 :
				latticeKind === 'ice-ih' ? 1.00 : 0.90;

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
				bondColData[ o + 3 ] = baseBondStrength;
				bondCount ++;

			}

			// Ice Ih covalent bonds only connect O-H (0.96 Å). Add the matching
			// H···O hydrogen-bond bridges (1.80 Å) so the puckered hexagonal rings
			// read unmistakably as an ordered crystal rather than free liquid water.
			if ( latticeKind === 'ice-ih' && bondCount < MAX_BONDS ) {

				const oList = [];
				const hList = [];
				for ( let i = 0; i < atomCount; i ++ ) {

					if ( srcZ[ i ] === 8 ) oList.push( i );
					else if ( srcZ[ i ] === 1 ) hList.push( i );

				}

				for ( let hi = 0; hi < hList.length && bondCount < MAX_BONDS; hi ++ ) {

					const h = hList[ hi ];
					const ih = h * 4;
					const hx = atomPosData[ ih ];
					const hy = atomPosData[ ih + 1 ];
					const hz = atomPosData[ ih + 2 ];
					let bestO = - 1;
					let bestD2 = 2.10 * 2.10;
					for ( let oi = 0; oi < oList.length; oi ++ ) {

						const oIdx = oList[ oi ];
						const io = oIdx * 4;
						const dx = atomPosData[ io ] - hx;
						if ( dx > 2.10 || dx < - 2.10 ) continue;
						const dy = atomPosData[ io + 1 ] - hy;
						if ( dy > 2.10 || dy < - 2.10 ) continue;
						const dz = atomPosData[ io + 2 ] - hz;
						if ( dz > 2.10 || dz < - 2.10 ) continue;
						const d2 = dx * dx + dy * dy + dz * dz;
						// Exclude the covalent donor O (0.96 Å) and accept the unique H-bond acceptor (1.80 Å).
						if ( d2 > 1.50 * 1.50 && d2 < bestD2 ) {

							bestD2 = d2;
							bestO = oIdx;

						}

					}

					if ( bestO >= 0 ) {

						const io = bestO * 4;
						const o = bondCount * 4;
						bondAData[ o ] = hx;
						bondAData[ o + 1 ] = hy;
						bondAData[ o + 2 ] = hz;
						bondAData[ o + 3 ] = atomColData[ ih + 3 ];

						bondBData[ o ] = atomPosData[ io ];
						bondBData[ o + 1 ] = atomPosData[ io + 1 ];
						bondBData[ o + 2 ] = atomPosData[ io + 2 ];
						bondBData[ o + 3 ] = atomColData[ io + 3 ];

						// Pale ice-blue hydrogen-bond bridge; negative w selects the H-bond style.
						bondColData[ o ] = 0.46;
						bondColData[ o + 1 ] = 0.80;
						bondColData[ o + 2 ] = 1.0;
						bondColData[ o + 3 ] = - 0.72;
						bondCount ++;

					}

				}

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

			// Dissolve the centred billiard-ball atom and its bonds cleanly before
			// s = -9.3 so the atom layer's glowing lobes become the subject on a
			// dark ground; power-curve the surrounding lattice so gamma lift never
			// leaves bright neighbour balls competing with the orbitals at -9.3.
			const centreFade = THREE.MathUtils.smoothstep( frame.s, - 9.24, - 9.02 );
			const coreFade = Math.pow( THREE.MathUtils.smoothstep( frame.s, - 9.38, - 9.04 ), 1.6 );
			const bondFade = Math.pow( THREE.MathUtils.smoothstep( frame.s, - 9.36, - 9.02 ), 1.6 );
			const haloFade = Math.pow( THREE.MathUtils.smoothstep( frame.s, - 9.32, - 9.00 ), 1.6 );
			uCloseFade.value.set( coreFade, bondFade, haloFade, centreFade );

			cameraInLocal( frame.camera, group, scale, _tmpVec, uBillboard.value, uViewForward.value );
			if ( frame.camera ) {

				uCamWorld.value.copy( frame.camera.position );
				const camDist = Math.max( frame.camera.position.length(), 0.05 );
				_tmpVec.set( 0, 0, - 1 ).applyQuaternion( frame.camera.quaternion ).normalize();
				uCamAxis.value.set( _tmpVec.x, _tmpVec.y, _tmpVec.z, camDist );

			} else {

				uCamWorld.value.set( 0, 1, 0 );
				uCamAxis.value.set( 0, - 1, 0, 1 );

			}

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
			const nearCut = Math.hypot( ox, oy, oz ) * 0.45;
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

				// Hydrogens are skipped: one in front of its oxygen would make the
				// dive a bare 1s atom on its way to the oxygen nucleus below.
				if ( shared.lattice.numbers?.[ i ] === 1 ) continue;
				const vx = ax - ox, vy = ay - oy, vz = az - oz;
				const t = vx * dx + vy * dy + vz * dz;
				if ( t <= nearCut ) continue;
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
	const uParams = uniform( new THREE.Vector4( 0.99, 0.60, 0, 1 ) ); // meshBoundR, atomR, time, weight
	// Five per-shell uniforms (radius in Å, brightness weight, pAmt, dAmt),
	// updated in configureAtom without rebuilding the material or node graph.
	const uShell0 = uniform( new THREE.Vector4( 0.069, 0.46, 0.0, 0.0 ) );
	const uShell1 = uniform( new THREE.Vector4( 0.564, 0.25, 0.88, 0.0 ) );
	const uShell2 = uniform( new THREE.Vector4( 0.0, 0.0, 0.0, 0.0 ) );
	const uShell3 = uniform( new THREE.Vector4( 0.0, 0.0, 0.0, 0.0 ) );
	const uShell4 = uniform( new THREE.Vector4( 0.0, 0.0, 0.0, 0.0 ) );
	const uShells = [ uShell0, uShell1, uShell2, uShell3, uShell4 ];
	// Orbital frame: e3 and e1 in local space, plus electrons per p orbital.
	const uAxis = uniform( new THREE.Vector3( 0, 0, 1 ) );
	const uAxisB = uniform( new THREE.Vector3( 1, 0, 0 ) );
	const uOcc = uniform( new THREE.Vector4( 1, 0.5, 0.5, 0 ) );
	const uAtomColor = uniform( new THREE.Color( '#ff0d0d' ) );
	const uNucColor = uniform( new THREE.Color( '#b8565b' ) );
	const uColourState = uniform( new THREE.Vector4( 0, 1, 0.45, 0.8 ) ); // grey, labels, bulkLuma, speckVis
	const uViewState = uniform( new THREE.Vector4( 1, 0, 2, 0.99 ) ); // invScale, unused, nShells, boundR
	const uBillboard = uniform( new THREE.Matrix3() );
	const uCamFwd = uniform( new THREE.Vector3( 0, - 1, 0 ) );
	const uNbrFade = uniform( 0.35 );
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
			uShell0,
			uShell1,
			uShell2,
			uShell3,
			uShell4,
			uAxis,
			uAxisB,
			uOcc,
			uAtomColor,
			uNucColor,
			uColourState,
			uViewState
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

		// Fade out neighbours in front of the central atom or large enough on
		// screen to wash the view (such as nearby water/ice oxygens).
		const focus = uEye.length().max( 1e-4 );
		const zView = centre.sub( uEye ).dot( uCamFwd );
		const zRatio = zView.div( focus );
		const appR = aNbrPos.w.div( zView.max( float( 0.05 ) ).mul( float( 0.637 ) ) );
		const zNear = smoothstep( float( 0.80 ), float( 1.05 ), zRatio );
		const sizeClip = smoothstep( float( 0.18 ), float( 0.32 ), appR ).oneMinus();
		const nearClip = zNear.mul( sizeClip );

		const vCol = varying( aNbrCol.rgb );
		const vPhase = varying( aNbrCol.w );
		const vNear = varying( nearClip );

		const q = uv();
		const r2 = q.dot( q );
		const r = sqrt( r2.max( 1e-6 ) );
		const edge = smoothstep( 0.72, 1.0, r2 ).oneMinus();
		const lobe = cos( q.x.mul( 3.2 ).add( vPhase ) ).mul( cos( q.y.mul( 3.2 ).sub( vPhase ) ) ).mul( 0.14 ).add( 0.90 );
		// A soft ball brightest at the nucleus, as a whole atom's density is;
		// a bright outer ring here would read as a Bohr orbit.
		const coreCloud = exp( r2.mul( - 14.0 ) ).mul( 0.62 ).add( exp( r2.mul( - 4.0 ) ).mul( 0.26 ) );
		const cloud = coreCloud.mul( lobe ).mul( edge );

		// Desaturate neighbour clouds to match the central atom's soft glow.
		const luma = vCol.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		const softCol = mix( vec3( luma.mul( 0.72 ).add( 0.16 ) ), vCol, 0.52 );
		const mono = vec3( luma.max( 0.25 ) );
		const tinted = mix( mono, softCol, uLabels );
		nbrMat.colorNode = mix( tinted, mono, uGrey.mul( uLabels.oneMinus() ) ).mul( cloud ).mul( vNear ).mul( uNbrFade ).mul( uWeight );

	}

	const nbrMesh = new THREE.Mesh( nbrGeo, nbrMat );
	nbrMesh.frustumCulled = false;
	nbrMesh.raycast = () => {};
	nbrMesh.renderOrder = 20;
	group.add( nbrMesh );

	let currentZ = 8;
	let currentA = 16;
	let currentAtomR = 0.6;
	let currentBoundR = 0.99;
	let builtZ = - 1;
	let builtIdx = - 1;
	let builtVersion = - 1;
	let nbrCount = 0;
	let orbitalFrame = 'flower';
	let aligned = false;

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
		// Wide enough to hold the p and 3d lobe tails unclipped without wasted rays.
		currentBoundR = orb.rAtom * 1.85;
		orbitalFrame = orb.frame;
		aligned = false;
		uOcc.value.set( orb.pOcc[ 0 ], orb.pOcc[ 1 ], orb.pOcc[ 2 ], orb.frame === 'p-axes' ? 1 : 0 );
		uParams.value.x = currentBoundR;
		uParams.value.y = orb.rAtom;
		for ( let i = 0; i < MAX_ATOM_SHELLS; i ++ ) {

			const sh = orb.shells[ i ];
			uShells[ i ].value.set( sh.r, sh.weight, sh.pAmt, sh.dAmt );

		}

		uViewState.value.z = orb.nShells;
		uViewState.value.w = currentBoundR;
		uAtomColor.value.set( cpk( currentZ ) || '#a0c8ff' );

		const pFrac = currentZ / Math.max( currentZ, currentA );
		uNucColor.value.setRGB(
			PROTON_RGB[ 0 ] * pFrac + NEUTRON_RGB[ 0 ] * ( 1 - pFrac ),
			PROTON_RGB[ 1 ] * pFrac + NEUTRON_RGB[ 1 ] * ( 1 - pFrac ),
			PROTON_RGB[ 2 ] * pFrac + NEUTRON_RGB[ 2 ] * ( 1 - pFrac )
		);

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
				if ( d2 < 0.25 || d2 > 64.0 ) continue;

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
				const nR = THREE.MathUtils.clamp( 0.22 + ( ( atomRadius( nZ ) || 70 ) - 40 ) * 0.0022, 0.22, 0.48 );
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

				if ( frame.s > - 9.55 ) configureAtom( shared.atom.Z, shared.atom.A, shared.atom.index );

			}

			const scale = 10 ** ( unitLog - frame.s );
			const invScale = 10 ** ( frame.s - unitLog );
			const col = readColour( frame );
			// Hold the atom cloud quiet at s = -9 so molecules stay crisp, then
			// bring the orbital lobes up cleanly as the centre ball fades by -9.3.
			const atomEnter = 1 - THREE.MathUtils.smoothstep( frame.s, - 9.30, - 9.04 );
			const w = ( frame.weight ?? 1 ) * atomEnter;

			// Wrap pan cleanly on a wide cell so drifting visits neighbours without runaway offsets.
			const px = wrap( frame.pan?.x ?? 0, 12 );
			const pz = wrap( frame.pan?.z ?? 0, 12 );
			uCenter.value.set( - px, 0, - pz );

			// Keep the back-face bounding sphere inside the micro camera's far
			// plane (200 units) when zoomed deep inside large atoms.
			uParams.value.x = Math.min( currentBoundR, invScale * 120 );
			uParams.value.z = frame.time ?? 0;
			uParams.value.w = w;
			uWeight.value = w;
			uLabels.value = col.labels ?? 1;
			uGrey.value = col.grey ?? 0;
			uColourState.value.x = col.grey ?? 0;
			uColourState.value.y = col.labels ?? 1;
			// Crossfade this layer's nuclear speck out as the electron-cloud
			// layer's matching speck fades in over [bottom, bottom + 0.6].
			const ecIn = 1 - THREE.MathUtils.smoothstep( frame.s, layer.bottom, layer.bottom + 0.6 );
			const speckBase = 0.32 + 0.78 * ( 1 - THREE.MathUtils.smoothstep( frame.s, - 10.5, - 9.5 ) );
			uColourState.value.w = speckBase * ( 1 - ecIn );
			uViewState.value.x = invScale;
			// Bring faint neighbouring lattice clouds up only after the molecule
			// layer dissolves, then clear them before -10.1 so inner shells stay dark.
			const nbrIn = 1 - THREE.MathUtils.smoothstep( frame.s, - 9.48, - 9.20 );
			const nbrOut = THREE.MathUtils.smoothstep( frame.s, - 10.12, - 9.60 );
			uNbrFade.value = 0.34 * nbrIn * nbrOut;

			cameraInLocal( frame.camera, group, scale, uEye.value, uBillboard.value, uCamFwd.value );
			uCamFwd.value.negate();

			// Line the orbitals up with the view each time the atom comes into
			// sight, then hold them fixed in space so looking around shows
			// their depth. Columns of the billboard are the camera's right, up
			// and back axes in local space.
			if ( w <= 0.001 ) {

				aligned = false;

			} else if ( ! aligned ) {

				const m = uBillboard.value.elements;
				const rx = m[ 0 ], ry = m[ 1 ], rz = m[ 2 ];
				const ux = m[ 3 ], uy = m[ 4 ], uz = m[ 5 ];
				const bx = m[ 6 ], by = m[ 7 ], bz = m[ 8 ];
				if ( orbitalFrame === 'p-axes' ) {

					// Rotate px and py ~31 deg in the screen plane so all four
					// dumbbell petals clear the ship's nose, tilted ~20 deg out of
					// the screen so 3D depth shows clearly when looking around.
					uAxis.value.set(
						bx * 0.945 - rx * 0.24 - ux * 0.22,
						by * 0.945 - ry * 0.24 - uy * 0.22,
						bz * 0.945 - rz * 0.24 - uz * 0.22
					);
					uAxisB.value.set(
						rx * 0.82 + ux * 0.50 + bx * 0.27,
						ry * 0.82 + uy * 0.50 + by * 0.27,
						rz * 0.82 + uz * 0.50 + bz * 0.27
					);

				} else {

					// Open 3d clover facing the viewer, tipped back slightly so depth reads.
					const ct = Math.cos( 0.35 ), st = Math.sin( 0.35 ), cr = Math.cos( 0.10 ), sr = Math.sin( 0.10 );
					uAxis.value.set( bx * ct + ux * st, by * ct + uy * st, bz * ct + uz * st );
					uAxisB.value.set( rx * cr + ux * sr, ry * cr + uy * sr, rz * cr + uz * sr );

				}

				aligned = true;

			}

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
				const r = i === 0 ? currentAtomR * 1.45 : nbrPosData[ ( i - 1 ) * 4 + 3 ] * 0.72;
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
	const uSpeckFade = uniform( 1 );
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
		// Inside the atom the electrons are almost nowhere: only a breath of
		// the label colour, far too faint to flood the view with it.
		const paleCloud = mix( vec3( 0.14, 0.18, 0.28 ), uAtomColor, float( 0.18 ).add( uThin.mul( 0.17 ) ) );
		const luma = paleCloud.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		const col = mix( vec3( luma ), paleCloud, uLabels );
		const strength = uThin.mul( uThin ).mul( 0.03 ).add( 0.005 );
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
		const density = uThin.mul( uThin ).mul( 0.10 ).add( 0.03 );
		const vAlpha = varying( bell2.mul( twinkle ).mul( aSpec.w ).mul( density ) );

		const r2 = uv().dot( uv() );
		const mote = exp( r2.mul( - 4.8 ) ).mul( smoothstep( 0.7, 1.0, r2 ).oneMinus() );
		const tint = mix( vec3( 0.55, 0.70, 0.92 ), uAtomColor, float( 0.25 ).add( uThin.mul( 0.2 ) ) );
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
		speckMat.colorNode = mix( vec3( luma ), base, uLabels ).mul( edge ).mul( uWeight ).mul( uSpeckFade );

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
			// Crossfade the unresolved nuclear speck out as the 3D nucleus layer
			// resolves around s = -13.7 so it does not cast a bright disc behind it.
			uSpeckFade.value = THREE.MathUtils.smoothstep( frame.s, - 13.95, - 13.45 );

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
	const uNucHandover = uniform( new THREE.Vector3( 1, 1, 1 ) ); // sphereFade, glowFade, auraFade
	const uLabels = uniform( 1 );
	const uGrey = uniform( 0 );
	const uPan = uniform( new THREE.Vector3( 0, 0, 0 ) );
	const uBillboard = uniform( new THREE.Matrix3() );
	const uAuraCenter = uniform( new THREE.Vector3( 0, 0, 0 ) );
	const uAuraRadius = uniform( 5.0 );
	const uAuraColor = uniform( new THREE.Color( '#b8565b' ) );
	const uEye = uniform( new THREE.Vector3( 0, 2, 0 ) );
	const uCamFwd = uniform( new THREE.Vector3( 0, - 1, 0 ) );
	const uClusterClip = uniform( 1 );

	// At s = -14.3 the camera sits inside the nuclear radius, so nucleons
	// between the lens and the focal plane would loom across the whole frame.
	// Measure signed depth along the camera's forward axis so off-axis
	// foreground nucleons clip just as cleanly as on-axis ones, while leaving
	// the whole nucleus intact when viewed from outside (s >= -13.9).
	function nearCamera( centre, radius ) {

		const focus = uEye.length().max( 1e-4 );
		const zView = centre.sub( uEye ).dot( uCamFwd );
		const zRatio = zView.div( focus );

		// Fade and collapse any nucleon ahead of or right on the near focal
		// plane when close enough to loom large on screen, plus anything
		// against or behind the lens. Whole clusters viewed from outside
		// (s >= -13.7 where zView > 4.2 fm) and 1-2 nucleon drops stay whole.
		const inFront = smoothstep( float( 0.98 ), float( 1.22 ), zRatio ).oneMinus();
		const tooClose = smoothstep( radius.mul( 3.2 ), radius.mul( 5.0 ), zView ).oneMinus();
		const frontVis = inFront.mul( tooClose ).mul( uClusterClip ).oneMinus();
		const lensVis = smoothstep( radius.mul( 0.80 ), radius.mul( 1.30 ), zView );
		const vis = frontVis.mul( lensVis );
		const radScale = smoothstep( float( 0.05 ), float( 0.55 ), vis );
		return vec2( radScale, vis );

	}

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
		auraMat.colorNode = mix( vec3( luma ), uAuraColor, uLabels ).mul( glow ).mul( pulse ).mul( uWeight ).mul( uNucHandover.z ).mul( 0.09 );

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
		const near = nearCamera( centre, aNucPos.w );
		bindMat.positionNode = centre.add( uBillboard.mul( positionGeometry ).mul( aNucPos.w.mul( 1.38 ).mul( near.x ) ) );
		const vNear = varying( near.y );

		const vProton = varying( aNucMeta.x );
		const r2 = uv().dot( uv() );
		const glow = exp( r2.mul( - 3.6 ) ).mul( smoothstep( 0.74, 1.0, r2 ).oneMinus() );
		const pCol = vec3( 1.0, 0.42, 0.30 );
		const nCol = vec3( 0.48, 0.64, 0.86 );
		const col = mix( nCol, pCol, vProton );
		const luma = col.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		bindMat.colorNode = mix( vec3( luma ), col, uLabels ).mul( glow ).mul( vNear ).mul( uWeight ).mul( uNucHandover.y ).mul( 0.085 );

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
		alphaTest: 0.02,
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
		const centre = aNucPos.xyz.add( jiggle ).add( uPan );
		const near = nearCamera( centre, aNucPos.w );
		sphereMat.positionNode = centre.add( positionGeometry.mul( aNucPos.w.mul( near.x ) ) );
		const vNear = varying( near.y );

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
		const body = base.mul( facing.mul( 0.72 ).add( 0.22 ) ).mul( churn ).add( edge.mul( rim.mul( 0.62 ) ) );

		const luma = body.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		const mono = vec3( luma );
		const tinted = mix( mono, body, uLabels );
		sphereMat.colorNode = mix( tinted, mono, uGrey.mul( uLabels.oneMinus() ) );
		sphereMat.opacityNode = uWeight.mul( uNucHandover.x ).mul( vNear );

	}

	const sphereMesh = new THREE.Mesh( sphereGeo, sphereMat );
	sphereMesh.frustumCulled = false;
	sphereMesh.raycast = () => {};
	sphereMesh.renderOrder = 40;
	group.add( sphereMesh );

	let nucleonCount = 1;
	let clusterRadius = 2.0;
	let lastLayoutKey = '';
	const focusOffset = new THREE.Vector3();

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

		// Keep the drop centred on its true centre of mass at nuclear scales so
		// half the nucleus is never shifted straight into the camera lens; save
		// the nearest-to-origin nucleon so update() can glide onto it below -14.4.
		let centreIdx = 0, bestD2 = Infinity;
		for ( let i = 0; i < nucleonCount; i ++ ) {

			const x = pos[ i * 3 ], y = pos[ i * 3 + 1 ], z = pos[ i * 3 + 2 ];
			const d2 = x * x + y * y + z * z;
			if ( d2 < bestD2 ) {

				bestD2 = d2;
				centreIdx = i;

			}

		}

		focusOffset.set( pos[ centreIdx * 3 ] || 0, pos[ centreIdx * 3 + 1 ] || 0, pos[ centreIdx * 3 + 2 ] || 0 );

		const rand = seeded( ( seed ^ ( zVal * 7919 + aVal * 104729 ) ) >>> 0 );
		let meanX = 0, meanY = 0, meanZ = 0;
		let protonTotal = 0;
		for ( let i = 0; i < nucleonCount; i ++ ) {

			const x = pos[ i * 3 ] || 0;
			const y = pos[ i * 3 + 1 ] || 0;
			const z = pos[ i * 3 + 2 ] || 0;
			meanX += x;
			meanY += y;
			meanZ += z;

			const isP = protons[ i ] ? 1 : 0;
			protonTotal += isP;

			const o = i * 4;
			nucPosData[ o ] = x;
			nucPosData[ o + 1 ] = y;
			nucPosData[ o + 2 ] = z;
			nucPosData[ o + 3 ] = 0.72;

			nucMetaData[ o ] = isP;
			nucMetaData[ o + 1 ] = rand() * TAU;
			nucMetaData[ o + 2 ] = rand() * TAU;
			nucMetaData[ o + 3 ] = rand() * TAU;

		}

		clusterRadius = Math.max( 1.2, 1.2 * Math.cbrt( nucleonCount ) );
		uClusterClip.value = nucleonCount > 2 ? 1 : 0;
		uAuraCenter.value.set( meanX / nucleonCount, meanY / nucleonCount, meanZ / nucleonCount );
		uAuraRadius.value = clusterRadius * 1.35 + 0.4;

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

			// Dissolve nuclear binding glow and neighbouring spheres cleanly before
			// nucleon scale; fade the outer drop aura by -14.3 so the cluster sits
			// on a dark ground instead of a muddy pink screen wash.
			const sphereFade = THREE.MathUtils.smoothstep( frame.s, - 15.22, - 14.72 );
			const glowFade = THREE.MathUtils.smoothstep( frame.s, - 15.12, - 14.62 );
			const auraFade = THREE.MathUtils.smoothstep( frame.s, - 14.32, - 13.75 ) * glowFade;
			uNucHandover.value.set( sphereFade, glowFade, auraFade );

			const limit = clusterRadius + 1.8;
			const lockIn = 1 - THREE.MathUtils.smoothstep( frame.s, - 14.82, - 14.42 );
			const px = THREE.MathUtils.clamp( frame.pan?.x ?? 0, - limit, limit ) * ( 1 - lockIn );
			const pz = THREE.MathUtils.clamp( frame.pan?.z ?? 0, - limit, limit ) * ( 1 - lockIn );
			uPan.value.set( - focusOffset.x * lockIn - px, - focusOffset.y * lockIn, - focusOffset.z * lockIn - pz );

			cameraInLocal( frame.camera, group, scale, uEye.value, uBillboard.value, uCamFwd.value );
			uCamFwd.value.negate();

		},
		pick( frame ) {

			if ( nucleonCount <= 0 ) return null;
			const scale = 10 ** ( unitLog - frame.s );
			pickRayLocal( frame.camera, group, scale, _rayOrigin, _rayDir );

			const ox = _rayOrigin.x, oy = _rayOrigin.y, oz = _rayOrigin.z;
			const dx = _rayDir.x, dy = _rayDir.y, dz = _rayDir.z;
			const focus = Math.hypot( ox, oy, oz );
			const nearCut = nucleonCount > 2 && focus < 3.6 ? focus * 0.98 : 0;
			const px = uPan.value.x, py = uPan.value.y, pz = uPan.value.z;

			let hitIdx = - 1, hitDist = Infinity;
			let nearIdx = - 1, nearSin2 = Infinity;

			for ( let i = 0; i < nucleonCount; i ++ ) {

				const o = i * 4;
				const nx = nucPosData[ o ] + px;
				const ny = nucPosData[ o + 1 ] + py;
				const nz = nucPosData[ o + 2 ] + pz;
				const r = nucPosData[ o + 3 ];

				const vx = nx - ox, vy = ny - oy, vz = nz - oz;
				const t = vx * dx + vy * dy + vz * dz;
				if ( t <= nearCut ) continue;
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

	const unitLog = - 15.5; // 1 local unit = 0.316 fm (view width = 1.0 at s = -15.5)
	const group = new THREE.Group();
	group.name = 'Nucleon layer';

	// Keep the bounding sphere inside the camera distance (0.4415 at s = -15.5)
	// so the nucleon reads cleanly on a dark background with zero screen wash.
	const BOUND_R = 0.34;
	const uEye = uniform( new THREE.Vector3( 0, 0.5, 0 ) );
	const uCenterBound = uniform( new THREE.Vector4( 0, 0, 0, BOUND_R ) );
	const uQ0 = uniform( new THREE.Vector3( 0.15, 0.02, 0 ) );
	const uQ1 = uniform( new THREE.Vector3( - 0.08, - 0.03, 0.13 ) );
	const uQ2 = uniform( new THREE.Vector3( - 0.07, 0.01, - 0.13 ) );
	const uC0 = uniform( QCD_COLOURS[ 0 ].clone() );
	const uC1 = uniform( QCD_COLOURS[ 1 ].clone() );
	const uC2 = uniform( QCD_COLOURS[ 2 ].clone() );
	const uBagTint = uniform( new THREE.Color().setRGB( ...PROTON_RGB ) );
	const uState = uniform( new THREE.Vector4( 0, 0, 1, 1 ) ); // time, focus, labels, weight
	const uBillboard = uniform( new THREE.Matrix3() );
	const uPulsePos = uniform( new THREE.Vector4( 0, 0, 0, 0.025 ) ); // xyz, radius
	const uPulseCol = uniform( new THREE.Color( 1, 1, 1 ) );
	const uPulseStrength = uniform( 0 );

	// 1. Lumpy, writhing gluon action-density volume and Y-shaped colour-flux tubes.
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

		// Uniform inside the nucleon gluon cloud (r < 0.22 local units).
		const u = Math.cbrt( rand() ) * 0.22;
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
		const rate = 0.50 + rand() * 0.90;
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
		const sep = arc.mul( 0.026 ).mul( aDir.w );
		const centre = aBase.xyz.add( aDir.xyz.mul( sep ) ).add( uCenterBound.xyz );
		const size = arc.mul( 0.011 ).add( 0.0045 );
		seaMat.positionNode = centre.add( uBillboard.mul( positionGeometry ).mul( size ) );

		const vCol = varying( aCol.rgb );
		const vPop = varying( arc.mul( arc ).mul( arc ).mul( float( 1 ).sub( uState.y.mul( 0.8 ) ) ) );

		const r2 = uv().dot( uv() );
		const spark = exp( r2.mul( - 13.0 ) ).mul( smoothstep( 0.72, 1.0, r2 ).oneMinus() );
		const luma = vCol.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		seaMat.colorNode = mix( vec3( luma ), vCol, uState.z ).mul( spark ).mul( vPop ).mul( uState.w ).mul( 0.72 );

	}

	const seaMesh = new THREE.Mesh( seaGeo, seaMat );
	seaMesh.frustumCulled = false;
	seaMesh.raycast = () => {};
	seaMesh.renderOrder = 51;
	group.add( seaMesh );

	// 3. Three valence quarks as small, crisp bright points in live R, G, B.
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
		const core = exp( r2.mul( - 38.0 ) ).mul( 1.55 );
		const halo = exp( r2.mul( - 10.0 ) ).mul( 0.82 ).add( exp( r2.mul( - 3.4 ) ).mul( 0.16 ) );
		const glow = mix( vCol, vec3( 1.0, 0.98, 0.96 ), float( 0.36 ) ).mul( core ).add( vCol.mul( halo ) );
		const luma = glow.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		valMat.colorNode = mix( vec3( luma ), glow, uState.z ).mul( vBoost ).mul( edge ).mul( uState.w );

	}

	const valMesh = new THREE.Mesh( valGeo, valMat );
	valMesh.frustumCulled = false;
	valMesh.raycast = () => {};
	valMesh.renderOrder = 52;
	group.add( valMesh );

	// 4. Gluon exchange pulse zipping along the Y-arms as colour charges swap.
	const pulseGeo = pointTriangle();
	const pulseMat = additive( new THREE.MeshBasicNodeMaterial(), false );
	{

		pulseMat.positionNode = uPulsePos.xyz.add( uBillboard.mul( positionGeometry ).mul( uPulsePos.w ) );
		const r2 = uv().dot( uv() );
		const glow = exp( r2.mul( - 9.0 ) ).mul( smoothstep( 0.74, 1.0, r2 ).oneMinus() );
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

			// Clean handover envelopes so nucleon does not bleed onto the s = -14.3
			// nucleus view above or onto the s = -17 quark view below.
			const nucEnter = 1 - THREE.MathUtils.smoothstep( frame.s, - 14.92, - 14.38 );
			const nucExit = THREE.MathUtils.smoothstep( frame.s, - 16.92, - 16.42 );
			const w = ( frame.weight ?? 1 ) * nucEnter * nucExit;

			// Three confined valence quarks orbiting in balanced dynamical equilibrium
			// inside the viewport at s = -15.5 so all three and the Y-tube read clearly.
			const isProton = kind === 'proton';
			const speedBias = isProton ? 1.0 : 0.88;
			const a0 = t * 0.92 * speedBias + 0.32;
			const a1 = a0 + TAU / 3 + 0.14 * Math.sin( t * 0.73 );
			const a2 = a0 + 2 * TAU / 3 - 0.14 * Math.cos( t * 0.67 );
			const r0 = 0.158 + 0.016 * Math.sin( t * 1.41 );
			const r1 = 0.154 + 0.018 * Math.cos( t * 1.19 );
			const r2 = 0.162 + 0.015 * Math.sin( t * 1.63 + 1.1 );

			curPos[ 0 ].set( Math.cos( a0 ) * r0, 0.044 * Math.sin( t * 1.18 ), Math.sin( a0 ) * r0 );
			curPos[ 1 ].set( Math.cos( a1 ) * r1, 0.048 * Math.cos( t * 0.96 + 0.7 ), Math.sin( a1 ) * r1 );
			curPos[ 2 ].set( Math.cos( a2 ) * r2, - curPos[ 0 ].y - curPos[ 1 ].y, Math.sin( a2 ) * r2 );

			// Hold pure R, G, B colour charges for most of each cycle, then briskly
			// exchange a pair via a travelling gluon pulse while preserving R+G+B = white.
			const period = 2.8;
			const cycleIdx = Math.floor( t / period );
			const frac = ( t / period ) - cycleIdx;
			const pNow = permTable[ ( ( cycleIdx % 6 ) + 6 ) % 6 ];
			const swapStep = ( ( cycleIdx % 3 ) + 3 ) % 3;
			const [ sa, sb ] = swapPairs[ swapStep ];
			const swapT = THREE.MathUtils.smoothstep( frac, 0.68, 0.96 );

			for ( let i = 0; i < 3; i ++ ) curColors[ i ].copy( QCD_COLOURS[ pNow[ i ] ] );
			const colA = QCD_COLOURS[ pNow[ sa ] ];
			const colB = QCD_COLOURS[ pNow[ sb ] ];
			curColors[ sa ].copy( colA ).lerp( colB, swapT );
			curColors[ sb ].copy( colB ).lerp( colA, swapT );

			uC0.value.copy( curColors[ 0 ] );
			uC1.value.copy( curColors[ 1 ] );
			uC2.value.copy( curColors[ 2 ] );
			shared.quarkColor.copy( curColors[ 0 ] );

			// Keep the whole nucleon centred at s = -15.5, then smoothly lock quark 0
			// to the origin below s = -15.85 for the handover to the quark layer.
			const focus = 1 - THREE.MathUtils.smoothstep( frame.s, - 16.60, - 15.85 );
			const panLimit = 0.45;
			const px = THREE.MathUtils.clamp( frame.pan?.x ?? 0, - panLimit, panLimit ) * ( 1 - focus );
			const pz = THREE.MathUtils.clamp( frame.pan?.z ?? 0, - panLimit, panLimit ) * ( 1 - focus );
			const cx = - curPos[ 0 ].x * focus - px;
			const cy = - curPos[ 0 ].y * focus;
			const cz = - curPos[ 0 ].z * focus - pz;

			uCenterBound.value.set( cx, cy, cz, BOUND_R );
			uQ0.value.copy( curPos[ 0 ] );
			uQ1.value.copy( curPos[ 1 ] );
			uQ2.value.copy( curPos[ 2 ] );

			// Update the 3 compact valence quark point billboards.
			for ( let i = 0; i < 3; i ++ ) {

				const q = valence?.[ i ];
				const isUp = q ? q.flavour === 'u' : i < 2;
				const o = i * 4;
				valPosData[ o ] = curPos[ i ].x + cx;
				valPosData[ o + 1 ] = curPos[ i ].y + cy;
				valPosData[ o + 2 ] = curPos[ i ].z + cz;
				valPosData[ o + 3 ] = ( isUp ? 0.038 : 0.033 ) * ( i === 0 ? 1 - 0.45 * focus : 1 );

				valColData[ o ] = curColors[ i ].r;
				valColData[ o + 1 ] = curColors[ i ].g;
				valColData[ o + 2 ] = curColors[ i ].b;
				valColData[ o + 3 ] = isUp ? 1.0 : 0.88;

			}

			valPosAttr.needsUpdate = true;
			valColAttr.needsUpdate = true;

			// Travelling gluon pulse zipping through the Y-junction during active exchange.
			const pulseArc = Math.sin( swapT * Math.PI );
			const jx = ( curPos[ 0 ].x + curPos[ 1 ].x + curPos[ 2 ].x ) / 3;
			const jy = ( curPos[ 0 ].y + curPos[ 1 ].y + curPos[ 2 ].y ) / 3;
			const jz = ( curPos[ 0 ].z + curPos[ 1 ].z + curPos[ 2 ].z ) / 3;
			const pa = curPos[ sa ], pb = curPos[ sb ];
			let pxPulse, pyPulse, pzPulse;
			if ( swapT < 0.5 ) {

				const u = swapT * 2;
				pxPulse = THREE.MathUtils.lerp( pa.x, jx, u );
				pyPulse = THREE.MathUtils.lerp( pa.y, jy, u );
				pzPulse = THREE.MathUtils.lerp( pa.z, jz, u );

			} else {

				const u = ( swapT - 0.5 ) * 2;
				pxPulse = THREE.MathUtils.lerp( jx, pb.x, u );
				pyPulse = THREE.MathUtils.lerp( jy, pb.y, u );
				pzPulse = THREE.MathUtils.lerp( jz, pb.z, u );

			}

			uPulsePos.value.set( pxPulse + cx, pyPulse + cy, pzPulse + cz, 0.022 + 0.014 * pulseArc );
			uPulseCol.value.copy( colA ).lerp( colB, 0.5 ).multiplyScalar( 1.35 );
			uPulseStrength.value = pulseArc * pulseArc * 0.9 * ( 1 - focus * 0.75 );

			uState.value.set( t, focus, col.labels ?? 1, w );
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

	// 1. Point quark and its swirling colour-charge field on a dark background;
	// dissolves into dim near-monochrome uncertainty by s = -19.
	const volGeo = new THREE.SphereGeometry( 1, 24, 16 );
	const volMat = additive( new THREE.MeshBasicNodeMaterial( { side: THREE.BackSide } ), false );
	{

		const localPos = positionGeometry.mul( uCenterScale.w.mul( 0.35 ) ).add( uCenterScale.xyz );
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

	// 2. Virtual quark-antiquark screening pairs popping around the point quark,
	// dissolving cleanly before s = -19.
	const pairCount = Math.floor( QUARK_SPARK_COUNT / 2 );
	const sparkCount = pairCount * 2;
	const sparkBase = new Float32Array( sparkCount * 4 );
	const sparkDir = new Float32Array( sparkCount * 4 );
	const sparkMeta = new Float32Array( sparkCount * 4 );
	const rand = seeded( 0x5c3e812b );
	for ( let i = 0; i < pairCount; i ++ ) {

		const r = 0.055 + Math.pow( rand(), 0.72 ) * 0.175;
		const z = rand() * 2 - 1;
		const phi = rand() * TAU;
		const rxy = Math.sqrt( Math.max( 0, 1 - z * z ) );
		const bx = r * rxy * Math.cos( phi );
		const by = r * z;
		const bz = r * rxy * Math.sin( phi );

		const sz = rand() * 2 - 1;
		const sp = rand() * TAU;
		const sr = Math.sqrt( Math.max( 0, 1 - sz * sz ) );
		const dx = sr * Math.cos( sp ), dy = sz, dz = sr * Math.sin( sp );

		const phase = rand();
		const rate = 0.55 + rand() * 0.95;
		const size = 0.0065 + rand() * 0.0065;
		const orbit = 0.35 + rand() * 0.55;

		for ( let side = 0; side < 2; side ++ ) {

			const o = ( i * 2 + side ) * 4;
			sparkBase[ o ] = bx;
			sparkBase[ o + 1 ] = by;
			sparkBase[ o + 2 ] = bz;
			sparkBase[ o + 3 ] = phase;

			sparkDir[ o ] = dx;
			sparkDir[ o + 1 ] = dy;
			sparkDir[ o + 2 ] = dz;
			sparkDir[ o + 3 ] = side === 0 ? 1 : - 1;

			sparkMeta[ o ] = rate;
			sparkMeta[ o + 1 ] = size; // radius in view widths
			sparkMeta[ o + 2 ] = side === 0 ? 1 : 0; // colour vs complementary anti-colour
			sparkMeta[ o + 3 ] = orbit;

		}

	}

	const sparkGeo = instancedFrom( pointTriangle() );
	sparkGeo.setAttribute( 'aSparkBase', new THREE.InstancedBufferAttribute( sparkBase, 4 ) );
	sparkGeo.setAttribute( 'aSparkDir', new THREE.InstancedBufferAttribute( sparkDir, 4 ) );
	sparkGeo.setAttribute( 'aSparkMeta', new THREE.InstancedBufferAttribute( sparkMeta, 4 ) );
	sparkGeo.instanceCount = sparkCount;

	const sparkMat = additive( new THREE.MeshBasicNodeMaterial(), false );
	{

		const aBase = attribute( 'aSparkBase', 'vec4' );
		const aDir = attribute( 'aSparkDir', 'vec4' );
		const aMeta = attribute( 'aSparkMeta', 'vec4' );

		const life = fract( aBase.w.add( uState.x.mul( aMeta.x ) ) );
		const arc = sin( life.mul( Math.PI ) );
		const angle = uState.x.mul( aMeta.w );
		const c = cos( angle ), s = sin( angle );
		const posView = aBase.xyz.add( aDir.xyz.mul( arc.mul( 0.022 ).mul( aDir.w ) ) );
		const rotPos = vec3(
			posView.x.mul( c ).sub( posView.z.mul( s ) ),
			posView.y,
			posView.x.mul( s ).add( posView.z.mul( c ) )
		);
		const centre = rotPos.mul( uCenterScale.w ).add( uCenterScale.xyz );
		const size = aMeta.y.mul( arc.mul( 0.65 ).add( 0.35 ) ).mul( uCenterScale.w );
		sparkMat.positionNode = centre.add( uBillboard.mul( positionGeometry ).mul( size ) );

		const vPop = varying( arc.mul( arc ).mul( arc ) );
		const vKind = varying( aMeta.z );

		const r2 = uv().dot( uv() );
		const dotGlow = exp( r2.mul( - 13.0 ) ).mul( smoothstep( 0.72, 1.0, r2 ).oneMinus() );
		const anti = vec3( 1, 1, 1 ).sub( uQuarkColor.mul( 0.82 ) );
		const col = mix( anti, uQuarkColor, vKind );
		const luma = col.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
		const measured = uState.y;
		sparkMat.colorNode = mix( vec3( luma ), col, uState.z.mul( measured ) )
			.mul( dotGlow ).mul( vPop ).mul( measured ).mul( measured ).mul( uState.w ).mul( 0.82 );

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

			// Hold pure QCD primary colours with crisp swaps when viewing the quark directly.
			if ( frame.s < - 16.9 ) {

				const phase = ( ( t * 0.24 ) % 3 + 3 ) % 3;
				const i0 = Math.floor( phase );
				const i1 = ( i0 + 1 ) % 3;
				const blend = THREE.MathUtils.smoothstep( phase - i0, 0.74, 0.96 );
				uQuarkColor.value.copy( QCD_COLOURS[ i0 ] ).lerp( QCD_COLOURS[ i1 ], blend );

			} else {

				uQuarkColor.value.copy( shared.quarkColor );

			}

			// Past ~1e-19 m nothing has been measured: drain colour, point core and
			// virtual pairs into dim near-monochrome uncertainty by s = -19.
			const measured = THREE.MathUtils.smoothstep( frame.s, - 19.12, - 17.65 );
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
