// Volumetric 3D galactic nebulae (H-II nurseries, reflection clouds, supernova
// remnants, planetary nebulae) and close-up Class I Protostar cradles
// (flared protoplanetary disc, L1527 hourglass cavities, bipolar Herbig-Haro jets).
import { createNurseries } from './AsteriaNursery.js';
import * as THREE from 'three/webgpu';
import {
	Fn, attribute, cos, float, length, mix, normalView, positionGeometry,
	positionViewDirection, pow, sin, smoothstep, texture,
	uniform, uv, vec2, vec3
} from 'three/tsl';

const TAU = Math.PI * 2;
// Safe pow for WGSL/Metal: pow(0, y) is undefined (can produce NaN -> bloom fireflies).
const safePow = ( x, y ) => pow( x.max( 1e-4 ), y );
// Additive RGB without modifying destination alpha (orbitalScene composites with
// premultiplied alpha over the galaxy pass; writing alpha > 0 would erase or invert sky!).
const ADDITIVE_KEEP_ALPHA = {
	transparent: true,
	depthWrite: false,
	side: THREE.DoubleSide,
	blending: THREE.CustomBlending,
	blendEquation: THREE.AddEquation,
	blendSrc: THREE.OneFactor,
	blendDst: THREE.OneFactor,
	blendEquationAlpha: THREE.AddEquation,
	blendSrcAlpha: THREE.ZeroFactor,
	blendDstAlpha: THREE.OneFactor,
	fog: false
};

function mixHash( n ) {

	n = Math.imul( n ^ ( n >>> 16 ), 0x85ebca6b );
	n = Math.imul( n ^ ( n >>> 13 ), 0xc2b2ae35 );
	return ( n ^ ( n >>> 16 ) ) >>> 0;

}

function seededRandom( seed ) {

	let s = ( seed | 0 ) ^ 0x5f3759df;
	return () => {

		s = mixHash( s + 0x9e3779b9 );
		return s / 4294967296;

	};

}

// ---------------------------------------------------------------------------
// 1. 3D Volumetric Galactic Nebulae & Star-Forming Nurseries
// ---------------------------------------------------------------------------
// Archetype codes (packed into per-instance attributes):
// 0 = H-II Emission Nursery (rose-magenta H-alpha + teal O-III + newborn beacons)
// 1 = Blue Reflection Nebula (silky sapphire-cyan scattered starlight)
// 2 = Supernova Remnant (filamentary crimson + electric cyan shock shell)
// 3 = Planetary Nebula (bipolar emerald-aqua ring + warm amber core)

export function createGalacticNebulae( { scene, noiseMap, infrared, epochLight, homeFade } ) {

	const group = new THREE.Group();
	group.name = 'Galactic nebulae';
	scene.add( group );

	const uTime = uniform( 0 );
	const uVisibility = uniform( 1 );

	// 5 crossed/angled volumetric planes per nebula (visible from every angle, zero hard seams).
	function buildCloudGeometry() {

		const angles = [
			[ 0, 0, 0 ],
			[ Math.PI * 0.5, 0, 0 ],
			[ 0, Math.PI * 0.5, 0 ],
			[ Math.PI * 0.3, Math.PI * 0.38, Math.PI * 0.22 ],
			[ - Math.PI * 0.32, Math.PI * 0.64, - Math.PI * 0.18 ]
		];
		const positions = [];
		const normals = [];
		const uvs = [];
		const layers = [];
		const indices = [];
		const e = new THREE.Euler();
		const q = new THREE.Quaternion();
		const v = new THREE.Vector3();
		const n = new THREE.Vector3();

		angles.forEach( ( [ rx, ry, rz ], slice ) => {

			e.set( rx, ry, rz );
			q.setFromEuler( e );
			const base = positions.length / 3;
			const corners = [ [ - 1, - 1 ], [ 1, - 1 ], [ 1, 1 ], [ - 1, 1 ] ];
			n.set( 0, 0, 1 ).applyQuaternion( q );
			for ( const [ cx, cy ] of corners ) {

				v.set( cx, cy, 0 ).applyQuaternion( q );
				positions.push( v.x, v.y, v.z );
				normals.push( n.x, n.y, n.z );
				uvs.push( cx * 0.5 + 0.5, cy * 0.5 + 0.5 );
				layers.push( slice / angles.length );

			}

			indices.push( base, base + 1, base + 2, base, base + 2, base + 3 );

		} );

		const g = new THREE.BufferGeometry();
		g.setAttribute( 'position', new THREE.Float32BufferAttribute( positions, 3 ) );
		g.setAttribute( 'normal', new THREE.Float32BufferAttribute( normals, 3 ) );
		g.setAttribute( 'uv', new THREE.Float32BufferAttribute( uvs, 2 ) );
		g.setAttribute( 'aLayer', new THREE.Float32BufferAttribute( layers, 1 ) );
		g.setIndex( indices );
		return g;

	}

	const MAX_NEBULAE = 64;
	const geometry = buildCloudGeometry();
	const aMeta = new THREE.InstancedBufferAttribute( new Float32Array( MAX_NEBULAE * 4 ), 4 );
	const aTintA = new THREE.InstancedBufferAttribute( new Float32Array( MAX_NEBULAE * 3 ), 3 );
	const aTintB = new THREE.InstancedBufferAttribute( new Float32Array( MAX_NEBULAE * 3 ), 3 );
	geometry.setAttribute( 'aMeta', aMeta );
	geometry.setAttribute( 'aTintA', aTintA );
	geometry.setAttribute( 'aTintB', aTintB );

	const material = new THREE.MeshBasicNodeMaterial( {
		transparent: true,
		depthWrite: false,
		side: THREE.DoubleSide,
		blending: THREE.AdditiveBlending,
		fog: false
	} );
	material.forceSinglePass = true;

	const meta = attribute( 'aMeta', 'vec4' );
	const tintA = attribute( 'aTintA', 'vec3' );
	const tintB = attribute( 'aTintB', 'vec3' );
	const layer = attribute( 'aLayer', 'float' );

	material.colorNode = Fn( () => {

		const st = uv().sub( 0.5 ).mul( 2 );
		const r = length( st );
		// Smooth spherical falloff reaching strict 0 well inside quad edge.
		const edgeMask = smoothstep( 0.96, 0.22, r );

		const grazing = normalView.normalize().dot( positionViewDirection.normalize() ).abs();
		const sliceFade = smoothstep( 0.14, 0.58, grazing );

		const kind = meta.x;
		const seedOff = meta.y.mul( 13.7 ).add( layer.mul( 2.31 ) );
		const drift = vec2( sin( uTime.mul( 0.03 ).add( seedOff ) ), cos( uTime.mul( 0.025 ).add( seedOff ) ) ).mul( 0.025 );

		// Curled multi-octave filamentary clouds using Asteria's shared noiseMap.
		const p0 = st.mul( 0.48 ).add( vec2( seedOff, seedOff.mul( 0.73 ) ) ).add( drift );
		const n1 = texture( noiseMap, p0 ).r;
		const n2 = texture( noiseMap, p0.yx.mul( 2.13 ).add( vec2( n1.mul( 0.28 ), seedOff.mul( 0.41 ) ) ) ).r;
		const n3 = texture( noiseMap, p0.mul( 4.65 ).sub( vec2( n2.mul( 0.22 ), n1.mul( 0.18 ) ) ) ).r;

		const billow = smoothstep( 0.34, 0.86, n1.mul( 0.46 ).add( n2.mul( 0.34 ) ).add( n3.mul( 0.20 ) ) );
		const ridge = smoothstep( 0.11, 0.012, n2.mul( 0.58 ).add( n3.mul( 0.42 ) ).sub( 0.5 ).abs() );

		const isHII = kind.lessThan( 0.5 ).select( float( 1 ), float( 0 ) );
		const isRef = kind.greaterThanEqual( 0.5 ).and( kind.lessThan( 1.5 ) ).select( float( 1 ), float( 0 ) );
		const isSNR = kind.greaterThanEqual( 1.5 ).and( kind.lessThan( 2.5 ) ).select( float( 1 ), float( 0 ) );
		const isPN = kind.greaterThanEqual( 2.5 ).select( float( 1 ), float( 0 ) );

		const core = smoothstep( 0.76, 0.08, r );
		const shell = smoothstep( 0.94, 0.68, r ).mul( smoothstep( 0.28, 0.64, r ) );
		const pnRing = smoothstep( 0.82, 0.52, r ).mul( smoothstep( 0.20, 0.48, r ) );

		// Carve dark dust knots inside H-II nurseries for authentic Pillars-of-Creation contrast.
		const dustPocket = smoothstep( 0.18, 0.44, n1.mul( 0.6 ).add( n2.mul( 0.4 ) ) );
		const hiiDensity = billow.mul( 0.62 ).add( ridge.mul( 0.68 ) ).mul( dustPocket ).mul( core.mul( 0.55 ).add( 0.45 ) );
		const refDensity = billow.mul( 0.55 ).add( ridge.mul( 0.52 ) ).mul( smoothstep( 0.94, 0.16, r ) );
		const snrDensity = ridge.mul( 0.95 ).add( billow.mul( 0.22 ) ).mul( shell );
		const pnDensity = pnRing.mul( billow.mul( 0.45 ).add( 0.65 ) ).add( safePow( smoothstep( 0.26, 0.0, r ), 3.0 ).mul( 0.55 ) );

		const density = hiiDensity.mul( isHII )
			.add( refDensity.mul( isRef ) )
			.add( snrDensity.mul( isSNR ) )
			.add( pnDensity.mul( isPN ) );

		// Subtle warm protostellar birth glints inside H-II star nurseries.
		const glintNoise = texture( noiseMap, st.mul( 3.6 ).add( vec2( seedOff.mul( 1.7 ), layer.mul( 5.3 ) ) ) ).r;
		const pulse = sin( uTime.mul( 1.2 ).add( seedOff.mul( 6.0 ) ).add( glintNoise.mul( 12.0 ) ) ).mul( 0.4 ).add( 0.6 );
		const birthSpark = smoothstep( 0.90, 0.992, glintNoise ).mul( core ).mul( pulse ).mul( isHII ).mul( 0.95 );

		const mixFactor = smoothstep( 0.22, 0.78, core.mul( 0.5 ).add( ridge.mul( 0.5 ) ) );
		const baseCol = mix( tintA, tintB, mixFactor );

		// Infrared mode reveals glowing dusty filaments and hidden protostellar knots.
		const irCol = mix( vec3( 0.95, 0.22, 0.06 ), vec3( 1.2, 0.72, 0.26 ), core.mul( 0.65 ).add( ridge.mul( 0.35 ) ) );
		const colour = mix( baseCol, irCol, infrared );

		const glow = colour.mul( density ).add( vec3( 1.0, 0.85, 0.62 ).mul( birthSpark ) );
		return glow.mul( meta.w ).mul( edgeMask ).mul( sliceFade ).mul( meta.z ).mul( uVisibility ).mul( epochLight ).mul( homeFade );

	} )();

	const mesh = new THREE.InstancedMesh( geometry, material, MAX_NEBULAE );
	mesh.name = 'Galactic nebulae';
	mesh.count = 0;
	mesh.frustumCulled = false;
	mesh.renderOrder = 1.2;
	mesh.instanceMatrix.setUsage( THREE.DynamicDrawUsage );
	group.add( mesh );
	const nurseries = createNurseries( {
		noiseMap, random: seededRandom( 0x44c6921c ), capacity: MAX_NEBULAE,
		infrared, visibility: uVisibility.mul( epochLight ).mul( homeFade )
	} );
	group.add( nurseries.mesh );

	let specs = [];
	const matrix = new THREE.Matrix4();
	const pos = new THREE.Vector3();
	const quat = new THREE.Quaternion();
	const scale = new THREE.Vector3();
	const euler = new THREE.Euler();

	function configure( { seed, shapeType, armCount, twist, galaxyPhase, handedness, depthRatio } ) {

		const rng = seededRandom( ( seed ^ 0x2c9277b5 ) >>> 0 );
		specs = [];
		const target = shapeType === 1 ? 12 : shapeType === 2 ? 42 : 52;
		// Rich, saturated astrophysical emission & reflection palettes so they
		// retain jewel-toned H-alpha rose, [O III] teal and sapphire hues under bloom.
		const palette = [
			// 0: H-II Emission (Carina / Orion / Lagoon — deep H-alpha rose + O-III cyan)
			[ [ 0.92, 0.07, 0.28 ], [ 0.06, 0.68, 0.78 ] ],
			// 1: H-II Emission (Pillars / Eagle — crimson + amber-gold rim)
			[ [ 0.88, 0.14, 0.10 ], [ 0.94, 0.44, 0.12 ] ],
			// 2: H-II Emission (Tarantula — magenta + violet-cyan)
			[ [ 0.78, 0.08, 0.56 ], [ 0.14, 0.58, 0.96 ] ],
			// 3: Reflection Nebula (Pleiades / Iris — rich cobalt & icy sapphire)
			[ [ 0.06, 0.28, 0.95 ], [ 0.26, 0.68, 1.0 ] ],
			// 4: Supernova Remnant (Veil / Crab — crimson blast + electric turquoise)
			[ [ 0.92, 0.12, 0.14 ], [ 0.08, 0.76, 0.96 ] ],
			// 5: Planetary Nebula (Helix / Ring — emerald-aqua + warm coral)
			[ [ 0.05, 0.82, 0.58 ], [ 0.96, 0.30, 0.12 ] ]
		];

		for ( let i = 0; i < target && i < MAX_NEBULAE; i ++ ) {

			let r, theta, y;
			if ( shapeType === 0 ) {

				const arm = i % Math.max( 2, armCount );
				r = 14 + Math.pow( rng(), 0.78 ) * 76;
				const winding = Math.log( r / 14 + 1 ) * 3.7 * twist + galaxyPhase;
				const armAngle = ( arm / Math.max( 2, armCount ) ) * TAU;
				const jitter = ( rng() - 0.5 ) * ( 0.26 + 0.22 * ( r / 90 ) );
				theta = ( winding + armAngle + jitter ) * handedness;
				y = ( rng() - 0.5 ) * 2.6 * ( depthRatio || 1 );

			} else if ( shapeType === 2 ) {

				r = 6 + Math.pow( rng(), 0.65 ) * 68;
				theta = rng() * TAU;
				y = ( rng() - 0.5 ) * 16;

			} else {

				r = 8 + Math.pow( rng(), 0.7 ) * 64;
				theta = rng() * TAU;
				y = ( rng() - 0.5 ) * 28;

			}

			let kind;
			if ( shapeType === 1 ) {

				kind = rng() < 0.82 ? 3 : 2;

			} else {

				const roll = rng();
				if ( roll < 0.54 ) kind = 0;
				else if ( roll < 0.78 ) kind = 1;
				else if ( roll < 0.90 ) kind = 2;
				else kind = 3;

			}

			let pair;
			if ( kind === 0 ) pair = palette[ Math.floor( rng() * 3 ) ];
			else if ( kind === 1 ) pair = palette[ 3 ];
			else if ( kind === 2 ) pair = palette[ 4 ];
			else pair = palette[ 5 ];

			const baseScale = kind === 3 ? ( 1.4 + rng() * 1.4 )
				: kind === 2 ? ( 2.2 + rng() * 2.2 )
				: ( 3.2 + rng() * 4.4 );
			// Calibrated additive intensity: rich chromatic nebulae without washing to white.
			const intensity = kind === 0 ? ( 0.085 + rng() * 0.075 )
				: kind === 1 ? ( 0.075 + rng() * 0.065 )
				: kind === 2 ? ( 0.095 + rng() * 0.075 )
				: ( 0.13 + rng() * 0.08 );

			specs.push( {
				matrix: new THREE.Matrix4(),
				rx: Math.cos( theta ) * r,
				ry: y,
				rz: Math.sin( theta ) * r,
				r,
				sx: baseScale * ( 0.85 + rng() * 0.55 ),
				sy: baseScale * ( 0.60 + rng() * 0.40 ),
				sz: baseScale * ( 0.85 + rng() * 0.55 ),
				rotX: rng() * TAU,
				rotY: rng() * TAU,
				rotZ: rng() * TAU,
				kind,
				seedOff: rng(),
				intensity
			} );

			aMeta.setXYZW( i, kind, specs[ i ].seedOff, intensity, 1 );
			aTintA.setXYZ( i, pair[ 0 ][ 0 ], pair[ 0 ][ 1 ], pair[ 0 ][ 2 ] );
			aTintB.setXYZ( i, pair[ 1 ][ 0 ], pair[ 1 ][ 1 ], pair[ 1 ][ 2 ] );

		}

		mesh.count = specs.length;
		aMeta.needsUpdate = true;
		aTintA.needsUpdate = true;
		aTintB.needsUpdate = true;

	}

	function place( s, time, orbitAngleAt, warpAt, depthRatio ) {

		const a = orbitAngleAt ? orbitAngleAt( time, s.r ) : 0;
		const ca = Math.cos( a ), sa = Math.sin( a );
		const wx = ca * s.rx + sa * s.rz;
		const wz = ca * s.rz - sa * s.rx;
		const wy = s.ry * depthRatio + ( warpAt ? warpAt( s.rx, s.rz, s.r ) : 0 );
		pos.set( wx, wy, wz );
		euler.set( s.rotX, s.rotY + a, s.rotZ );
		quat.setFromEuler( euler );
		scale.set( s.sx, s.sy, s.sz );
		matrix.compose( pos, quat, scale );

	}

	// Number only the H II regions, in stable generation order. Derive the
	// viewing axis from the same moving ellipsoid used by the renderer.
	function nurseryView( index, { time, orbitAngleAt, warpAt, depthRatio = 1 } ) {

		const s = specs.filter( spec => spec.kind === 0 )[ index ];
		if ( ! s ) return null;
		place( s, time, orbitAngleAt, warpAt, depthRatio );
		const target = new THREE.Vector3().setFromMatrixPosition( matrix );
		const eye = new THREE.Vector3( 0, 0, 1.25 ).applyMatrix4( matrix );
		return { target, eye };

	}

	function update( { time, orbitAngleAt, warpAt, depthRatio = 1, visibility = 1, cameraPosition, quality = 1 } ) {

		uTime.value = time;
		uVisibility.value = visibility;
		mesh.visible = visibility > 0.005 && specs.length > 0;
		if ( ! mesh.visible ) {

			nurseries.mesh.visible = false;
			return;

		}
		let changed = false;

		for ( let i = 0; i < specs.length; i ++ ) {

			const s = specs[ i ];
			place( s, time, orbitAngleAt, warpAt, depthRatio );
			mesh.setMatrixAt( i, matrix );
			if ( s.kind === 0 ) {

				const volume = cameraPosition ? nurseries.include( s, matrix, cameraPosition ) : 0;
				const sheets = Math.fround( 1 - volume );
				if ( aMeta.getW( i ) !== sheets ) {

					aMeta.setW( i, sheets );
					changed = true;

				}

			}

		}

		if ( changed ) aMeta.needsUpdate = true;
		nurseries.update( cameraPosition, quality );
		mesh.instanceMatrix.needsUpdate = true;

	}

	function dispose() {

		group.removeFromParent();
		nurseries.dispose();
		mesh.dispose();
		geometry.dispose();
		material.dispose();

	}

	return { group, mesh, configure, nurseryView, update, dispose };

}

// ---------------------------------------------------------------------------
// 2. Live 3D Class I Protostar Cradle (HH 30 + L1527 IRS Hourglass + Jets)
// ---------------------------------------------------------------------------
export function createProtostarCradle( { radius, seed, noiseMap, color } ) {

	const group = new THREE.Group();
	group.name = 'Protostar cradle';
	const rng = seededRandom( ( seed ^ 0x61c88647 ) >>> 0 );
	const uTime = uniform( 0 );
	const disposables = [];

	// Tilt gently so the edge-on flared disc, hourglass cavity and bipolar jets
	// present an unmistakable HH 30 / L1527 silhouette from system overview.
	group.rotation.set( 0.16 + ( rng() - 0.5 ) * 0.18, rng() * TAU, ( rng() - 0.5 ) * 0.24 );

	const starCol = color ? color.clone() : new THREE.Color( 0xffc67a );
	const r0 = Math.max( 0.01, radius );

	// --- A. Flared Protoplanetary Accretion Disc (HH 30 illuminated upper/lower bowls) ---
	const discGeo = new THREE.RingGeometry( r0 * 1.4, r0 * 24, 96, 20 );
	discGeo.rotateX( - Math.PI / 2 );
	const dp = discGeo.attributes.position;
	const duv = discGeo.attributes.uv;
	for ( let i = 0; i < dp.count; i ++ ) {

		const x = dp.getX( i ), z = dp.getZ( i );
		const rr = Math.hypot( x, z );
		const frac = THREE.MathUtils.clamp( ( rr - r0 * 1.4 ) / ( r0 * 22.6 ), 0, 1 );
		// Gentle flared bowl profile (H/R ~ 0.12).
		const flare = Math.pow( frac, 1.5 ) * r0 * 3.1;
		dp.setY( i, flare );
		duv.setXY( i, frac, ( Math.atan2( z, x ) + Math.PI ) / TAU );

	}
	discGeo.computeVertexNormals();

	const discLowerGeo = discGeo.clone();
	const lp = discLowerGeo.attributes.position;
	for ( let i = 0; i < lp.count; i ++ ) lp.setY( i, - lp.getY( i ) );
	discLowerGeo.computeVertexNormals();

	const discMat = new THREE.MeshBasicNodeMaterial( ADDITIVE_KEEP_ALPHA );
	discMat.forceSinglePass = true;
	discMat.colorNode = Fn( () => {

		const rFrac = uv().x.clamp( 0, 1 );
		// Use seamless Cartesian disc coordinates so there is ZERO atan2 seam!
		const p = positionGeometry.xz.div( r0 * 24 );
		const ang = uTime.mul( 0.05 ).div( rFrac.add( 0.25 ) );
		const ca = cos( ang ), sa = sin( ang );
		const rotP = vec2( p.x.mul( ca ).sub( p.y.mul( sa ) ), p.x.mul( sa ).add( p.y.mul( ca ) ) );

		const n1 = texture( noiseMap, rotP.mul( 1.8 ).add( 0.5 ) ).r;
		const n2 = texture( noiseMap, rotP.mul( 4.9 ).add( n1.mul( 0.25 ) ) ).r;
		const rings = sin( rFrac.mul( 28.0 ).add( n1.mul( 2.4 ) ) ).mul( 0.22 ).add( 0.78 );

		const inner = smoothstep( 0.0, 0.09, rFrac );
		const outer = smoothstep( 1.0, 0.26, rFrac );
		const radialFade = inner.mul( outer ).mul( outer );

		// Molten amber-gold inner accretion rim -> sapphire-blue flared scattering wings (HH 30).
		const hotCore = safePow( smoothstep( 0.48, 0.0, rFrac ), 2.2 );
		const hotCol = vec3( 1.25, 0.72, 0.30 );
		const midCol = vec3( 0.85, 0.46, 0.24 );
		const wingCol = vec3( 0.16, 0.56, 1.08 );
		const col = mix( wingCol, mix( midCol, hotCol, hotCore ), smoothstep( 0.72, 0.06, rFrac ) );

		const cloud = n1.mul( 0.55 ).add( n2.mul( 0.45 ) ).mul( rings );
		return col.mul( cloud.mul( 0.78 ).add( 0.28 ) ).mul( radialFade ).mul( 0.95 );

	} )();

	const discUpper = new THREE.Mesh( discGeo, discMat );
	const discLower = new THREE.Mesh( discLowerGeo, discMat );
	discUpper.position.y = r0 * 0.55;
	discLower.position.y = - r0 * 0.55;
	group.add( discUpper, discLower );
	disposables.push( discGeo, discLowerGeo, discMat );

	// --- B. Soft Equatorial Dark Dust Midplane (replaces hard torus with feathered shadow disc) ---
	const laneGeo = new THREE.RingGeometry( r0 * 1.8, r0 * 19, 64, 8 );
	laneGeo.rotateX( - Math.PI / 2 );
	const lanePos = laneGeo.attributes.position;
	const laneUv = laneGeo.attributes.uv;
	for ( let i = 0; i < lanePos.count; i ++ ) {

		const rr = Math.hypot( lanePos.getX( i ), lanePos.getZ( i ) );
		laneUv.setXY( i, THREE.MathUtils.clamp( ( rr - r0 * 1.8 ) / ( r0 * 17.2 ), 0, 1 ), 0 );

	}
	const laneMat = new THREE.MeshBasicNodeMaterial( {
		transparent: true,
		depthWrite: false,
		side: THREE.DoubleSide,
		fog: false
	} );
	laneMat.forceSinglePass = true;
	laneMat.colorNode = vec3( 0.012, 0.008, 0.010 );
	laneMat.opacityNode = Fn( () => {

		const f = uv().x.clamp( 0, 1 );
		const feather = smoothstep( 0.0, 0.18, f ).mul( smoothstep( 1.0, 0.35, f ) );
		// Strongest when viewed edge-on (like HH 30), vanishes smoothly when viewed face-on.
		const edgeOn = float( 1 ).sub( normalView.normalize().dot( positionViewDirection.normalize() ).abs() );
		return feather.mul( smoothstep( 0.25, 0.85, edgeOn ) ).mul( 0.85 );

	} )();
	const laneMesh = new THREE.Mesh( laneGeo, laneMat );
	group.add( laneMesh );
	disposables.push( laneGeo, laneMat );

	// --- C. Twin Hourglass Outflow Cavities (JWST L1527 IRS) ---
	function buildCavityGeo( sign ) {

		const pts = [];
		const steps = 32;
		const maxH = r0 * 48;
		for ( let i = 0; i <= steps; i ++ ) {

			const t = i / steps;
			const y = sign * ( r0 * 0.8 + t * maxH );
			const rad = r0 * ( 0.85 + Math.pow( t, 0.74 ) * 22.0 );
			pts.push( new THREE.Vector2( rad, y ) );

		}

		return new THREE.LatheGeometry( pts, 64 );

	}

	const cavityUpperGeo = buildCavityGeo( 1 );
	const cavityLowerGeo = buildCavityGeo( - 1 );
	const cavityMat = new THREE.MeshBasicNodeMaterial( ADDITIVE_KEEP_ALPHA );
	cavityMat.forceSinglePass = true;
	cavityMat.colorNode = Fn( () => {

		const v = uv().y.clamp( 0, 1 );
		// Seamless 3D projection around the cavity cylinder avoids the Lathe UV seam.
		const p3 = positionGeometry.div( r0 * 24 );
		const flowY = p3.y.abs().sub( uTime.mul( 0.05 ) );
		const n1 = texture( noiseMap, vec2( p3.x.mul( 1.6 ).add( p3.z.mul( 1.2 ) ), flowY.mul( 1.4 ) ) ).r;
		const n2 = texture( noiseMap, vec2( p3.z.mul( 3.8 ).sub( p3.x.mul( 2.4 ) ).add( n1.mul( 0.25 ) ), flowY.mul( 3.2 ) ) ).r;
		const filaments = smoothstep( 0.16, 0.015, n1.mul( 0.55 ).add( n2.mul( 0.45 ) ).sub( 0.5 ).abs() );

		// Soft limb-brightened cavity walls that ALSO feather softly to 0 at extreme silhouette edges.
		const ndv = normalView.normalize().dot( positionViewDirection.normalize() ).abs();
		const wall = safePow( float( 1 ).sub( ndv ), 1.35 ).mul( smoothstep( 0.02, 0.22, ndv ) );
		const fadeTop = smoothstep( 1.0, 0.18, v );
		const fadeWaist = smoothstep( 0.0, 0.08, v );

		// L1527 palette: glowing golden waist -> cobalt/violet walls -> crimson filament shocks.
		const waistCol = vec3( 1.20, 0.84, 0.34 );
		const midCol = vec3( 0.28, 0.46, 1.05 );
		const outerFilCol = vec3( 0.96, 0.18, 0.26 );
		const baseCol = mix( waistCol, midCol, smoothstep( 0.06, 0.56, v ) );
		const col = mix( baseCol, outerFilCol, filaments.mul( smoothstep( 0.20, 0.72, v ) ) );
		const intensity = wall.mul( n1.mul( 0.42 ).add( filaments.mul( 0.82 ) ).add( 0.12 ) )
			.mul( fadeTop ).mul( fadeTop ).mul( fadeWaist );
		return col.mul( intensity ).mul( 0.65 );

	} )();

	const cavityUpper = new THREE.Mesh( cavityUpperGeo, cavityMat );
	const cavityLower = new THREE.Mesh( cavityLowerGeo, cavityMat );
	group.add( cavityUpper, cavityLower );
	disposables.push( cavityUpperGeo, cavityLowerGeo, cavityMat );

	// --- D. Collimated Bipolar Herbig-Haro Plasma Jets (HH 30) ---
	function buildJetGeo( sign ) {

		const h = r0 * 74;
		const g = new THREE.CylinderGeometry(
			sign > 0 ? r0 * 1.9 : r0 * 0.30,
			sign > 0 ? r0 * 0.30 : r0 * 1.9,
			h, 24, 32, true
		);
		g.translate( 0, sign * ( h * 0.5 + r0 * 1.0 ), 0 );
		return g;

	}

	const jetUpperGeo = buildJetGeo( 1 );
	const jetLowerGeo = buildJetGeo( - 1 );
	const jetMat = new THREE.MeshBasicNodeMaterial( ADDITIVE_KEEP_ALPHA );
	jetMat.forceSinglePass = true;
	jetMat.colorNode = Fn( () => {

		const along = positionGeometry.y.abs().div( r0 * 74 ).clamp( 0, 1 );
		const u = uv().x;
		const stream = along.mul( 6.5 ).sub( uTime.mul( 0.85 ) );
		const knot = safePow( sin( stream.mul( Math.PI ) ).mul( 0.5 ).add( 0.5 ), 4.0 );
		const fine = texture( noiseMap, vec2( u.mul( 2.0 ), along.mul( 8.0 ).sub( uTime.mul( 0.45 ) ) ) ).r;
		const coreFade = smoothstep( 0.0, 0.04, along ).mul( smoothstep( 1.0, 0.16, along ) );
		const axisFocus = safePow( normalView.normalize().dot( positionViewDirection.normalize() ).abs(), 1.5 );
		const jetCol = mix(
			vec3( 1.20, 0.68, 0.32 ),
			mix( vec3( 0.98, 0.20, 0.62 ), vec3( 0.36, 0.84, 1.25 ), knot ),
			smoothstep( 0.04, 0.34, along )
		);
		const power = coreFade.mul( axisFocus ).mul( knot.mul( 1.15 ).add( 0.32 ) ).mul( fine.mul( 0.45 ).add( 0.65 ) );
		return jetCol.mul( power ).mul( 1.15 );

	} )();

	const jetUpper = new THREE.Mesh( jetUpperGeo, jetMat );
	const jetLower = new THREE.Mesh( jetLowerGeo, jetMat );
	group.add( jetUpper, jetLower );
	disposables.push( jetUpperGeo, jetLowerGeo, jetMat );

	// --- E. Soft Natal Core Halo ---
	const haloGeo = new THREE.SphereGeometry( r0 * 4.6, 32, 24 );
	const haloMat = new THREE.MeshBasicNodeMaterial( { ...ADDITIVE_KEEP_ALPHA, side: THREE.FrontSide } );
	haloMat.forceSinglePass = true;
	haloMat.colorNode = Fn( () => {

		const ndv = normalView.normalize().dot( positionViewDirection.normalize() ).abs();
		const soft = safePow( ndv, 3.0 );
		return vec3( starCol.r, starCol.g, starCol.b ).mul( soft ).mul( 0.85 );

	} )();
	const haloMesh = new THREE.Mesh( haloGeo, haloMat );
	group.add( haloMesh );
	disposables.push( haloGeo, haloMat );

	function update( time ) {

		uTime.value = time;

	}

	function dispose() {

		group.removeFromParent();
		for ( const d of disposables ) d.dispose();

	}

	return { group, update, dispose };

}
