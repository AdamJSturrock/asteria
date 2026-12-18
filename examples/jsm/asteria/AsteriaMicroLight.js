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
	Fn, abs, attribute, cameraPosition, cos, exp, float, floor, fract, max, min, mix,
	modelWorldMatrix, mx_noise_float, normalGeometry, positionGeometry, positionWorld,
	pow, screenUV, sign, sin, smoothstep, sqrt, uniform, uv, varying, vec2, vec3, vec4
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

// Per-material structural traits driving all four layers without branching shaders.
// symmetry: 6 hexagonal/trigonal, 4 cubic/rectilinear, 2 orthorhombic, 0 amorphous/organic.
const MATERIAL_SPECS = {
	quartz: { accent: '#f6f1e6', symmetry: 6, cleavage: 0.55, specular: 0.72, translucency: 0.78, metallic: 0.05, kind: 'mineral' },
	feldspar: { accent: '#f1e3d6', symmetry: 4, cleavage: 0.94, specular: 0.52, translucency: 0.45, metallic: 0.04, kind: 'mineral' },
	olivine: { accent: '#9bb35c', symmetry: 2, cleavage: 0.42, specular: 0.84, translucency: 0.72, metallic: 0.06, kind: 'mineral' },
	'basalt-glass': { accent: '#564742', symmetry: 0, cleavage: 0.14, specular: 0.92, translucency: 0.28, metallic: 0.12, kind: 'glass' },
	hematite: { accent: '#c04b2d', symmetry: 6, cleavage: 0.68, specular: 0.76, translucency: 0.34, metallic: 0.55, kind: 'mineral' },
	calcite: { accent: '#faf7f0', symmetry: 6, cleavage: 0.92, specular: 0.62, translucency: 0.84, metallic: 0.03, kind: 'mineral' },
	halite: { accent: '#ffffff', symmetry: 4, cleavage: 1.0, specular: 0.78, translucency: 0.9, metallic: 0.02, kind: 'mineral' },
	ice: { accent: '#f0faff', symmetry: 6, cleavage: 0.76, specular: 0.88, translucency: 0.88, metallic: 0.04, kind: 'ice' },
	sulfur: { accent: '#f7e572', symmetry: 2, cleavage: 0.64, specular: 0.66, translucency: 0.62, metallic: 0.02, kind: 'mineral' },
	graphite: { accent: '#7c848e', symmetry: 6, cleavage: 0.96, specular: 0.82, translucency: 0.2, metallic: 0.72, kind: 'mineral' },
	iron: { accent: '#bcc5cf', symmetry: 4, cleavage: 0.58, specular: 0.96, translucency: 0.14, metallic: 0.94, kind: 'mineral' },
	seawater: { accent: '#8be0e8', symmetry: 0, cleavage: 0.0, specular: 0.95, translucency: 0.95, metallic: 0.02, kind: 'water' },
	leaf: { accent: '#9bc456', symmetry: 0, cleavage: 0.0, specular: 0.36, translucency: 0.82, metallic: 0.0, kind: 'leaf' }
};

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
			accentColor.copy( trueColor ).lerp( scratchB.setRGB( 0.86, 0.96, 0.58 ), 0.38 );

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
		isCubic: id === 'halite' || id === 'iron' ? 1 : 0,
		isFeldspar: id === 'feldspar' ? 1 : 0,
		isHematite: id === 'hematite' ? 1 : 0,
		isGraphite: id === 'graphite' ? 1 : 0
	};

}

// --- Shared TSL math and procedural fields -----------------------------------

// Guard pow and normalize against negative or zero inputs, which are undefined in WGSL.
const safePow = ( x, exponent ) => pow( max( x, 0.0001 ), exponent );
const safeNorm = v => v.div( v.length().max( 0.000001 ) );
const wrapCentered = ( v, period ) => v.sub( floor( v.div( period ).add( 0.5 ) ).mul( period ) );

const hash21 = p => fract( sin( p.dot( vec2( 127.1, 311.7 ) ) ).mul( 43758.5453 ) );
const hash22 = p => vec2(
	fract( sin( p.dot( vec2( 127.1, 311.7 ) ) ).mul( 43758.5453 ) ),
	fract( sin( p.dot( vec2( 269.5, 183.3 ) ) ).mul( 43758.5453 ) )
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

	const f1 = sqrt( d1 );
	const f2 = sqrt( d2 );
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
	const band = mix( float( 0.24 ), float( 0.06 ), sharpness );
	const riser = smoothstep( float( 0.5 ).sub( band ), float( 0.5 ).add( band ), frac );
	const edge = smoothstep( float( 0.0 ), band.mul( 1.6 ), abs( frac.sub( 0.5 ) ) ).oneMinus();
	return vec2( base.add( riser ).div( levels ), edge );

};

// Symmetry-aware crystal coordinate field used for growth terraces and etch pits.
const crystalField = ( p, symmetry, seedPhase ) => {

	const q = p.add( vec2( seedPhase.mul( 0.37 ), seedPhase.mul( - 0.23 ) ) );
	// Three axes at 60 degrees for hexagonal/trigonal habits.
	const a1 = abs( q.x );
	const a2 = abs( q.x.mul( 0.5 ).add( q.y.mul( 0.866025 ) ) );
	const a3 = abs( q.x.mul( 0.5 ).sub( q.y.mul( 0.866025 ) ) );
	const hex = max( a1, max( a2, a3 ) );
	// Two orthogonal axes for cubic/feldspar cleavage.
	const box = max( abs( q.x ), abs( q.y ) );
	// Elongated diamond for orthorhombic/olivine habits.
	const ortho = abs( q.x.mul( 0.72 ) ).add( abs( q.y.mul( 1.18 ) ) );

	const isHex = smoothstep( 4.5, 5.5, symmetry );
	const isBox = smoothstep( 2.8, 3.6, symmetry ).mul( isHex.oneMinus() );
	const isOrtho = smoothstep( 0.8, 1.6, symmetry ).mul( smoothstep( 2.8, 3.6, symmetry ).oneMinus() );
	const organic = fbm2( q.mul( 0.42 ), seedPhase ).mul( 0.5 ).add( 0.5 );

	const warp = fbm2( q.mul( 0.35 ), seedPhase.add( 4.2 ) ).mul( 0.28 );
	const cHex = hex.mul( 0.38 ).add( warp );
	const cBox = box.mul( 0.42 ).add( warp.mul( 0.55 ) );
	const cOrtho = ortho.mul( 0.36 ).add( warp.mul( 0.8 ) );

	return organic.mul( isHex.add( isBox ).add( isOrtho ).clamp( 0, 1 ).oneMinus() )
		.add( cHex.mul( isHex ) )
		.add( cBox.mul( isBox ) )
		.add( cOrtho.mul( isOrtho ) );

};

// Shared colour regime pipeline applied to every material across all four layers:
// macro depth of field -> per-channel wavelength drain -> SEM greyscale -> label tint.
function applyRegime( litColour, blurColour, nWorld, viewDir, semDetail, labelTint, shared ) {

	const camDist = cameraPosition.length().max( 0.001 );
	const fragDist = cameraPosition.sub( positionWorld ).length();
	const depthErr = abs( fragDist.sub( camDist ) ).div( camDist.mul( 0.36 ).max( 0.001 ) );
	const edgeDist = screenUV.sub( 0.5 ).length();
	const defocus = depthErr.add( smoothstep( 0.2, 0.66, edgeDist ).mul( 0.72 ) );
	const blur = shared.dof.mul( smoothstep( 0.14, 0.92, defocus ) ).clamp( 0, 1 );
	const vignette = blur.mul( smoothstep( 0.3, 0.78, edgeDist ) ).mul( 0.15 ).oneMinus();
	const opticalBase = mix( litColour, blurColour, blur.mul( 0.82 ) ).mul( vignette );

	// Visible channels fail red first, then green, then blue.
	const lum = opticalBase.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
	const drained = opticalBase.mul( shared.keep );
	const keepPeak = max( shared.keep.x, max( shared.keep.y, shared.keep.z ) );
	const optical = mix( vec3( lum.mul( 0.16 ) ), drained, smoothstep( 0.0, 0.3, keepPeak ) );

	// SEM look: dark background with bright secondary-electron edges and directional relief.
	const ndv = abs( nWorld.dot( viewDir ) ).clamp( 0, 1 );
	const rim = safePow( ndv.oneMinus(), 1.85 );
	const detector = nWorld.dot( vec3( - 0.54, 0.74, 0.4 ) ).mul( 0.5 ).add( 0.5 );
	const semVal = float( 0.032 )
		.add( lum.clamp( 0, 1.35 ).mul( 0.24 ) )
		.add( detector.mul( 0.22 ).mul( semDetail.mul( 0.65 ).add( 0.35 ) ) )
		.add( rim.mul( 0.82 ).mul( semDetail.mul( 0.55 ).add( 0.45 ) ) )
		.add( semDetail.mul( 0.18 ) );
	const semCol = vec3( semVal );

	const afterGrey = mix( optical, semCol, shared.grey );
	const labeled = mix( semCol, semCol.mul( labelTint ).mul( 1.5 ), 0.68 );
	return mix( afterGrey, labeled, shared.labels );

}

// Sunlit shading used by surface and grain layers, with gentle fill for low sun or night.
function sunShade( albedo, accent, nWorld, viewDir, sunDir, sunColor, specStrength, metallic, translucency ) {

	const ndl = max( nWorld.dot( sunDir ), 0.0 );
	const sunUp = smoothstep( - 0.08, 0.22, sunDir.y );
	const hemi = nWorld.y.mul( 0.5 ).add( 0.5 );
	const worklight = max( nWorld.dot( viewDir ), 0.0 ).mul( sunUp.oneMinus() ).mul( 0.24 );
	const ambient = mix( vec3( 0.14, 0.15, 0.17 ), vec3( 0.34, 0.37, 0.42 ), hemi )
		.mul( sunUp.mul( 0.65 ).add( 0.35 ) )
		.add( vec3( worklight ) );

	const direct = sunColor.mul( ndl.mul( 0.98 ).mul( sunUp.mul( 0.88 ).add( 0.12 ) ) );
	const halfVec = safeNorm( sunDir.add( viewDir ) );
	const ndh = max( nWorld.dot( halfVec ), 0.0 );
	const shininess = mix( float( 18 ), float( 92 ), specStrength );
	const specTerm = safePow( ndh, shininess ).mul( specStrength ).mul( 0.72 ).mul( sunUp.mul( 0.85 ).add( 0.15 ) );
	const specTint = mix( vec3( 1.0 ), accent, metallic.mul( 0.75 ) );

	// Soft backlit/subsurface warmth for translucent grains, ice, water and leaves.
	const wrapLight = max( nWorld.dot( sunDir ).add( 0.45 ), 0.0 ).div( 1.45 );
	const ndv = max( nWorld.dot( viewDir ), 0.0 );
	const rimTrans = safePow( ndv.oneMinus(), 2.2 ).mul( translucency ).mul( wrapLight ).mul( 0.32 );
	const sss = accent.mul( sunColor ).mul( rimTrans );

	const diffuse = albedo.mul( float( 1.0 ).sub( metallic.mul( 0.42 ) ) ).mul( direct.add( ambient ) );
	const fresnel = safePow( ndv.oneMinus(), 4.0 ).mul( specStrength ).mul( 0.28 );
	return diffuse.add( sunColor.mul( specTint ).mul( specTerm.add( fresnel ) ) ).add( sss );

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

// Gently arched tapered blade / crystal needle along +Y, facing +Z.
function bladeGeometry() {

	const segs = 6;
	const positions = [], normals = [], uvs = [], indices = [];
	for ( let i = 0; i <= segs; i ++ ) {

		const t = i / segs;
		const width = ( 1 - t * t ) * 0.28 + 0.015;
		const y = t;
		const arch = t * t * 0.42;
		const ny = - 0.38 * t, nz = 1;
		const inv = 1 / Math.hypot( ny, nz );
		for ( const side of [ - 1, 1 ] ) {

			positions.push( side * width, y, arch );
			normals.push( side * 0.18, ny * inv, nz * inv );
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
		keep: uniform( new THREE.Vector3( 1, 1, 1 ) ),
		grey: uniform( 0 ),
		labels: uniform( 0 ),
		dof: uniform( 0 ),
		flatten: uniform( 0 ),
		reveal: uniform( 0.5 ),
		trueColor: uniform( new THREE.Color( 0.8, 0.78, 0.72 ) ),
		groundColor: uniform( new THREE.Color( 0.8, 0.78, 0.72 ) ),
		accentColor: uniform( new THREE.Color( 0.95, 0.93, 0.88 ) ),
		mode: uniform( new THREE.Vector4( 0, 0, 0, 0 ) ), // leaf, water, ice, glass
		habit: uniform( new THREE.Vector4( 6, 0.55, 0.7, 0.7 ) ), // symmetry, cleavage, specular, translucency
		extras: uniform( new THREE.Vector4( 0, 0, 0, 0 ) ), // metallic, hot, salt, seedPhase
		subKind: uniform( new THREE.Vector4( 0, 0, 0, 0 ) ) // cubic, feldspar, hematite, graphite
	};

}

function applySiteUniforms( shared, profile ) {

	shared.trueColor.value.copy( profile.trueColor );
	shared.groundColor.value.copy( profile.groundColor );
	shared.accentColor.value.copy( profile.accentColor );
	shared.mode.value.set( profile.isLeaf, profile.isWater, profile.isIce, profile.isGlass );
	shared.habit.value.set( profile.spec.symmetry, profile.spec.cleavage, profile.spec.specular, profile.spec.translucency );
	shared.extras.value.set( profile.spec.metallic, profile.hot, profile.salt, profile.seedPhase );
	shared.subKind.value.set( profile.isCubic, profile.isFeldspar, profile.isHematite, profile.isGraphite );

}

function applyFrameUniforms( shared, frame, top, bottom ) {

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
	// Flatten outgoing 3D relief smoothly as the next layer below fades in, so
	// shallower meshes never protrude into or depth-clip the incoming layer.
	shared.flatten.value = THREE.MathUtils.smoothstep( bottom + FADE - s, 0, FADE * 1.15 );
	// Progress from top (0) to bottom (1) of this layer's span.
	shared.reveal.value = THREE.MathUtils.clamp( ( top - s ) / Math.max( 0.01, top - bottom ), 0, 1 );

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

	// Animated seawater ripple field shared between slab height and fragment normal.
	const waterWave = ( p, t ) => {

		const w1 = sin( p.dot( vec2( 1.9, 0.85 ) ).sub( t.mul( 2.2 ) ) ).mul( 0.45 );
		const w2 = sin( p.dot( vec2( - 1.3, 2.35 ) ).sub( t.mul( 2.8 ) ) ).mul( 0.32 );
		const w3 = sin( p.dot( vec2( 3.7, - 2.9 ) ).add( t.mul( 3.6 ) ) ).mul( 0.16 );
		const w4 = sin( p.dot( vec2( - 5.4, - 4.1 ) ).sub( t.mul( 4.9 ) ) ).mul( 0.08 );
		return w1.add( w2 ).add( w3 ).add( w4 );

	};

	// --- 1A. Continuous ground slab ---
	const slabGeo = skirtPlaneGeometry( 112, 16, 420, 4 );
	const slabMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: false, depthWrite: false } );
	{

		const p = positionGeometry.xz.add( shared.pan );
		const seedZ = shared.extras.w;
		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const isIce = shared.mode.z;
		const isGlass = shared.mode.w;

		const landBump = fbm2( p.mul( 0.16 ), seedZ ).mul( 0.14 )
			.add( fbm2( p.mul( 0.72 ), seedZ.add( 5.1 ) ).mul( 0.032 ) );
		const drift = fbm2( vec2( p.x.mul( 0.14 ), p.y.mul( 0.34 ) ), seedZ ).mul( 0.16 );
		const waveH = waterWave( p.mul( 0.65 ), shared.time ).mul( 0.075 );
		const glassPlate = voronoi2( p.mul( 0.44 ), float( 0.82 ) );
		const glassH = smoothstep( 0.0, 0.16, glassPlate.y ).mul( 0.09 ).add( fbm2( p.mul( 0.38 ), seedZ ).mul( 0.04 ) );

		const relief = mix(
			mix(
				mix( landBump, glassH, isGlass ),
				drift,
				isIce
			),
			waveH,
			isWater
		).mul( isLeaf.mul( 0.35 ).oneMinus() );

		// Dampen relief slightly far out so the horizon stays flat, and flatten as grain fades in.
		const farDamp = smoothstep( 18, 120, positionGeometry.xz.length() ).oneMinus();
		const yLocal = relief.mul( farDamp ).mul( shared.flatten.oneMinus() );
		slabMat.positionNode = vec3( positionGeometry.x, yLocal, positionGeometry.z );

		const vCoord = varying( p );
		const vRelief = varying( relief );

		// Fragment shading in wrapped slab coordinates.
		const fp = vCoord;
		const coarse = voronoi2( fp.mul( 0.72 ), float( 0.86 ) );
		const fine = voronoi2( fp.mul( 4.1 ), float( 0.88 ) );
		const micro = fbm2( fp.mul( 14.0 ), seedZ.add( 9.3 ) );

		// Blend groundColour toward material true colour as camera dives closer to grain scale.
		const revealMix = mix( float( 0.22 ), float( 0.72 ), shared.reveal );
		const bulk = mix( shared.groundColor, shared.trueColor, revealMix );

		// Mineral soil & pebble bed.
		const pebbleShade = mix( float( 0.68 ), float( 1.24 ), coarse.z )
			.mul( mix( float( 0.84 ), float( 1.14 ), fine.z ) );
		const crevice = smoothstep( 0.02, 0.16, coarse.y ).mul( smoothstep( 0.015, 0.11, fine.y ).mul( 0.45 ).add( 0.55 ) );
		const grit = micro.mul( 0.14 ).add( 1.0 );
		const mineralCol = mix( bulk.mul( 0.38 ), bulk.mul( pebbleShade ).mul( grit ), crevice );

		// Basalt-glass: smooth dark obsidian plates with glowing cracks when hot.
		const crackField = voronoi2( fp.mul( 0.44 ), float( 0.82 ) );
		const subCrack = voronoi2( fp.mul( 1.85 ), float( 0.8 ) );
		const fissure = smoothstep( 0.0, 0.09, crackField.y ).oneMinus()
			.max( smoothstep( 0.0, 0.045, subCrack.y ).oneMinus().mul( 0.65 ) );
		const pulse = sin( shared.time.mul( 1.8 ).add( crackField.z.mul( 6.28 ) ) ).mul( 0.22 ).add( 0.88 );
		const lavaGlow = vec3( 3.1, 0.52, 0.06 ).mul( fissure ).mul( shared.extras.y ).mul( pulse );
		const glassCol = mix( shared.trueColor.mul( micro.mul( 0.12 ).add( 0.92 ) ), shared.groundColor.mul( 0.25 ), fissure );

		// Ice & snowfield with sparkling crystal facets.
		const snowSpark = smoothstep( 0.91, 0.995, hash21( floor( fp.mul( 28.0 ) ) ) );
		const snowCol = mix( bulk.mul( vec3( 0.82, 0.91, 1.0 ) ), shared.accentColor, smoothstep( - 0.25, 0.35, micro ) )
			.add( vec3( 0.65, 0.78, 0.9 ).mul( snowSpark ).mul( 0.45 ) );

		// Forest floor humus and fallen leaf litter under grass blades.
		const litter = voronoi2( fp.mul( 1.35 ), float( 0.9 ) );
		const litterTint = mix( shared.groundColor.mul( 0.62 ), shared.trueColor.mul( 0.95 ), smoothstep( 0.32, 0.78, litter.z ) );
		const leafBedCol = mix( shared.groundColor.mul( 0.34 ), litterTint.mul( grit ), smoothstep( 0.03, 0.18, litter.y ) );

		// Seawater ripples, translucent teal body and lacy foam streaks.
		const t = shared.time;
		const ripA = fbm2( fp.mul( 1.6 ).add( vec2( t.mul( 0.38 ), t.mul( - 0.22 ) ) ), seedZ );
		const ripB = fbm2( fp.mul( 4.8 ).sub( vec2( t.mul( 0.55 ), t.mul( 0.41 ) ) ), seedZ.add( 2.7 ) );
		const foamNoise = fbm2( fp.mul( 2.7 ).add( vec2( ripA.mul( 0.4 ), t.mul( - 0.18 ) ) ), seedZ.add( 6.1 ) );
		const crest = smoothstep( 0.26, 0.78, waterWave( fp.mul( 0.65 ), t ).add( ripA.mul( 0.35 ) ) );
		const lace = smoothstep( 0.18, 0.56, foamNoise ).mul( smoothstep( 0.35, 0.72, ripB.mul( 0.5 ).add( 0.5 ) ) );
		const foamAmt = crest.mul( lace ).mul( shared.extras.z.mul( 0.65 ).add( 0.35 ) ).clamp( 0, 0.92 );
		const waterBody = mix( bulk.mul( 0.52 ), shared.accentColor.mul( 0.88 ), smoothstep( - 0.4, 0.65, ripA ) );
		const waterCol = mix( waterBody, vec3( 0.92, 0.97, 0.99 ), foamAmt );

		const albedo = mix(
			mix(
				mix(
					mix( mineralCol, glassCol, isGlass ),
					snowCol,
					isIce
				),
				leafBedCol,
				isLeaf
			),
			waterCol,
			isWater
		);

		// Analytic normal perturbation so sunlight sculpts every pebble, crack and moving wave.
		const eps = float( 0.04 );
		const nXLand = fbm2( fp.add( vec2( eps, 0 ) ).mul( 4.2 ), seedZ ).sub( fbm2( fp.sub( vec2( eps, 0 ) ).mul( 4.2 ), seedZ ) );
		const nZLand = fbm2( fp.add( vec2( 0, eps ) ).mul( 4.2 ), seedZ ).sub( fbm2( fp.sub( vec2( 0, eps ) ).mul( 4.2 ), seedZ ) );
		const wp = fp.mul( 0.65 );
		const nXWater = waterWave( wp.add( vec2( eps, 0 ) ), t ).sub( waterWave( wp.sub( vec2( eps, 0 ) ), t ) ).mul( 1.8 )
			.add( ripB.mul( 0.22 ) );
		const nZWater = waterWave( wp.add( vec2( 0, eps ) ), t ).sub( waterWave( wp.sub( vec2( 0, eps ) ), t ) ).mul( 1.8 )
			.sub( ripA.mul( 0.22 ) );
		const nX = mix( nXLand.mul( float( 0.9 ).add( fissure.mul( isGlass ).mul( 1.1 ) ) ), nXWater.mul( 1.4 ), isWater );
		const nZ = mix( nZLand.mul( float( 0.9 ).add( fissure.mul( isGlass ).mul( 1.1 ) ) ), nZWater.mul( 1.4 ), isWater );
		const nLocal = safeNorm( vec3( nX.negate(), float( 1.0 ), nZ.negate() ) );
		const nWorld = safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );

		const specScale = mix( shared.habit.z, float( 0.96 ), isWater ).mul( mix( float( 1 ), float( 0.25 ), foamAmt.mul( isWater ) ) );
		const lit = sunShade( albedo, shared.accentColor, nWorld, viewDir, shared.sun, shared.sunColor, specScale, shared.extras.x, shared.habit.w )
			.add( lavaGlow.mul( isGlass ) );
		const blurTarget = sunShade( bulk, shared.accentColor, vec3( 0, 1, 0 ), viewDir, shared.sun, shared.sunColor, float( 0.2 ), shared.extras.x, shared.habit.w )
			.add( lavaGlow.mul( 0.45 ).mul( isGlass ) );
		const semDetail = crevice.oneMinus().mul( 0.55 ).add( vRelief.abs().mul( 1.2 ) ).clamp( 0, 1 );

		slabMat.colorNode = applyRegime( lit, blurTarget, nWorld, viewDir, semDetail, shared.trueColor, shared );
		slabMat.opacityNode = shared.weight;

	}

	const slabMesh = new THREE.Mesh( slabGeo, slabMat );
	slabMesh.name = 'Surface slab';
	slabMesh.renderOrder = - 40;
	slabMesh.frustumCulled = false;
	slabMesh.raycast = () => {};
	group.add( slabMesh );

	// --- 1B. Multi-tier wrapped 3D pebbles, crystal shards, snow clumps, foam tufts, leaf litter ---
	const SCATTER_COUNT = 720;
	const scatterBuf = instancedFrom( new THREE.IcosahedronGeometry( 1, 2 ), SCATTER_COUNT );
	const scatterMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: true, depthWrite: true } );
	{

		const iPos = attribute( 'iPos', 'vec4' ); // x, y, z, scale
		const iShape = attribute( 'iShape', 'vec4' ); // yaw, aspectY, phase, tile
		const iCol = attribute( 'iCol', 'vec4' ); // r, g, b, angularity

		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const isIce = shared.mode.z;
		const isGlass = shared.mode.w;
		const tile = iShape.w.max( 0.5 );

		const relXZ = wrapCentered( iPos.xz.sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.78, 0.98, edgeR ).oneMinus();

		// Shape the unit icosahedron into rocks, angular crystals, 6-fold snow clumps or flat leaves.
		const p0 = positionGeometry;
		const ang = p0.z.atan( p0.x.add( 0.000001 ) );
		const hexLobe = cos( ang.mul( 6.0 ) ).mul( 0.24 ).add( 0.88 );
		const bump = mx_noise_float( p0.mul( 1.85 ).add( vec3( iShape.z.mul( 7.3 ), iShape.z.mul( 3.1 ), shared.extras.w ) ) );
		const lumpy = p0.mul( bump.mul( 0.28 ).add( 1.0 ) );
		const faceted = vec3(
			sign( p0.x ).mul( safePow( abs( p0.x ), 0.62 ) ),
			sign( p0.y ).mul( safePow( abs( p0.y ), 0.58 ) ),
			sign( p0.z ).mul( safePow( abs( p0.z ), 0.62 ) )
		).mul( 0.92 );
		let shaped = mix( lumpy, faceted, iCol.w );
		shaped = mix( shaped, vec3( p0.x.mul( hexLobe ), p0.y.mul( 0.34 ), p0.z.mul( hexLobe ) ), isIce );
		// Fallen leaves curve subtly into oval plates; water foam tufts puff up softly.
		const leafCurl = vec3( p0.x.mul( 1.25 ), p0.y.mul( 0.14 ).add( p0.x.mul( p0.x ).mul( 0.16 ) ), p0.z.mul( 0.72 ) );
		shaped = mix( shaped, leafCurl, isLeaf );
		shaped = mix( shaped, lumpy.mul( vec3( 1.35, 0.28, 1.35 ) ), isWater );
		shaped = vec3( shaped.x, shaped.y.mul( iShape.y ), shaped.z );

		const rotated = rotateYXZ( shaped, iShape.x, iShape.z.mul( 0.25 ), iShape.z.mul( - 0.18 ) );
		const sc = iPos.w.mul( tileFade );
		const waterBob = waterWave( relXZ.add( shared.pan ).mul( 0.65 ), shared.time ).mul( 0.075 ).mul( isWater );
		const yBase = iPos.y.add( waterBob );
		const yOut = rotated.y.mul( sc ).add( yBase ).mul( shared.flatten.oneMinus() );

		scatterMat.positionNode = vec3( relXZ.x.add( rotated.x.mul( sc ) ), yOut, relXZ.y.add( rotated.z.mul( sc ) ) );

		const nLocal = safeNorm( rotateYXZ( normalGeometry.div( vec3( 1, iShape.y.max( 0.15 ), 1 ) ), iShape.x, iShape.z.mul( 0.25 ), iShape.z.mul( - 0.18 ) ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz ) );
		const vLocal = varying( p0 );
		const vCol = varying( iCol.rgb );
		const vSeed = varying( iShape.z );

		const nWorld = safeNorm( vNorm );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );
		const grainTex = mx_noise_float( vLocal.mul( 7.5 ).add( vec3( vSeed.mul( 11.0 ), 0, shared.extras.w ) ) ).mul( 0.16 ).add( 1.0 );
		const revealMix = mix( float( 0.25 ), float( 0.78 ), shared.reveal );
		const baseTint = mix( shared.groundColor, shared.trueColor, revealMix );
		const albedo = mix( baseTint.mul( vCol ), vCol, float( 0.42 ) ).mul( grainTex );
		const foamBright = mix( albedo, vec3( 0.94, 0.98, 1.0 ), isWater.mul( 0.72 ) );
		const hotEdge = vec3( 2.4, 0.42, 0.05 ).mul( smoothstep( - 0.65, - 0.15, vLocal.y ).oneMinus().mul( isGlass ).mul( shared.extras.y ) );

		const lit = sunShade( foamBright, shared.accentColor, nWorld, viewDir, shared.sun, shared.sunColor, shared.habit.z, shared.extras.x, shared.habit.w )
			.add( hotEdge );
		const blurTarget = sunShade( baseTint, shared.accentColor, vec3( 0, 1, 0 ), viewDir, shared.sun, shared.sunColor, float( 0.25 ), shared.extras.x, shared.habit.w );
		const semDetail = grainTex.sub( 0.84 ).mul( 2.4 ).clamp( 0, 1 );

		scatterMat.colorNode = applyRegime( lit, blurTarget, nWorld, viewDir, semDetail, shared.trueColor, shared );
		scatterMat.opacityNode = shared.weight;

	}

	const scatterMesh = new THREE.Mesh( scatterBuf.geometry, scatterMat );
	scatterMesh.name = 'Surface pebbles and grains';
	scatterMesh.renderOrder = - 39;
	scatterMesh.frustumCulled = false;
	scatterMesh.raycast = () => {};
	group.add( scatterMesh );

	// --- 1C. Grass blades, frost needles, glassy splinters & mineral shards ---
	const BLADE_COUNT = 640;
	const bladeBuf = instancedFrom( bladeGeometry(), BLADE_COUNT );
	const bladeMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: true, depthWrite: true, side: THREE.DoubleSide } );
	{

		const iPos = attribute( 'iPos', 'vec4' ); // x, y, z, height
		const iShape = attribute( 'iShape', 'vec4' ); // yaw, lean, width, tile
		const iCol = attribute( 'iCol', 'vec4' ); // r, g, b, swayPhase

		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const tile = iShape.w.max( 0.5 );
		const relXZ = wrapCentered( iPos.xz.sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.76, 0.98, edgeR ).oneMinus();

		const sway = sin( shared.time.mul( 1.65 ).add( iCol.w.mul( 6.28 ) ).add( relXZ.x.mul( 0.4 ) ) )
			.mul( positionGeometry.y.mul( positionGeometry.y ) )
			.mul( isLeaf.mul( 0.24 ).add( isWater.mul( 0.14 ) ) );

		const localP = vec3(
			positionGeometry.x.mul( iShape.z ).add( sway ),
			positionGeometry.y.mul( iPos.w ),
			positionGeometry.z.mul( iPos.w )
		).mul( tileFade );

		const rotated = rotateYXZ( localP, iShape.x, iShape.y, float( 0 ) );
		const yOut = rotated.y.add( iPos.y ).mul( shared.flatten.oneMinus() );
		bladeMat.positionNode = vec3( relXZ.x.add( rotated.x ), yOut, relXZ.y.add( rotated.z ) );

		const nLocal = safeNorm( rotateYXZ( normalGeometry, iShape.x, iShape.y, float( 0 ) ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz ) );
		const vUv = varying( uv() );
		const vCol = varying( iCol.rgb );

		const nWorld = safeNorm( vNorm );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );
		const tipBright = mix( float( 0.58 ), float( 1.22 ), vUv.y );
		const veinStripe = sin( vUv.x.mul( 18.0 ) ).mul( 0.06 ).mul( isLeaf ).add( 1.0 );
		const albedo = vCol.mul( tipBright ).mul( veinStripe );

		const lit = sunShade( albedo, shared.accentColor, nWorld, viewDir, shared.sun, shared.sunColor, shared.habit.z.mul( 0.8 ), shared.extras.x, shared.habit.w.max( 0.55 ) );
		const blurTarget = sunShade( shared.trueColor, shared.accentColor, vec3( 0, 1, 0 ), viewDir, shared.sun, shared.sunColor, float( 0.2 ), shared.extras.x, float( 0.5 ) );
		bladeMat.colorNode = applyRegime( lit, blurTarget, nWorld, viewDir, vUv.y, shared.trueColor, shared );
		bladeMat.opacityNode = shared.weight.mul( mix( float( 1.0 ), float( 0.55 ), isWater ) );

	}

	const bladeMesh = new THREE.Mesh( bladeBuf.geometry, bladeMat );
	bladeMesh.name = 'Surface blades and needles';
	bladeMesh.renderOrder = - 39;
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
		const tiers = [
			{ count: 180, tile: 32, minS: 0.16, maxS: 0.58 },
			{ count: 240, tile: 8, minS: 0.032, maxS: 0.12 },
			{ count: 300, tile: 1, minS: 0.005, maxS: 0.022 }
		];

		let idx = 0;
		for ( const tier of tiers ) {

			for ( let k = 0; k < tier.count; k ++, idx ++ ) {

				const x = ( rand() - 0.5 ) * tier.tile;
				const z = ( rand() - 0.5 ) * tier.tile;
				const u = rand();
				let size = tier.minS + ( tier.maxS - tier.minS ) * ( u * u );
				let aspectY = 0.42 + rand() * 0.44;
				let angular = profile.spec.cleavage;

				if ( profile.isLeaf ) {

					aspectY = 0.25 + rand() * 0.25;
					size *= 0.85;
					angular = 0.1;

				} else if ( profile.isWater ) {

					aspectY = 0.22 + rand() * 0.2;
					size *= ( 0.45 + 0.65 * profile.salt );
					angular = 0.0;

				} else if ( profile.isGraphite ) {

					aspectY = 0.16 + rand() * 0.18;
					angular = 0.85;

				}

				const y = profile.isWater ? 0.005 * size : size * aspectY * ( 0.18 + 0.22 * rand() );
				pos[ idx * 4 ] = x;
				pos[ idx * 4 + 1 ] = y;
				pos[ idx * 4 + 2 ] = z;
				pos[ idx * 4 + 3 ] = size;

				shape[ idx * 4 ] = rand() * TAU;
				shape[ idx * 4 + 1 ] = aspectY;
				shape[ idx * 4 + 2 ] = rand();
				shape[ idx * 4 + 3 ] = tier.tile;

				cTmp.copy( profile.trueColor ).lerp( profile.accentColor, rand() * 0.42 );
				if ( profile.isLeaf && rand() < 0.45 ) cTmp.lerp( profile.groundColor, 0.62 );
				const shade = 0.72 + rand() * 0.52;
				col[ idx * 4 ] = cTmp.r * shade;
				col[ idx * 4 + 1 ] = cTmp.g * shade;
				col[ idx * 4 + 2 ] = cTmp.b * shade;
				col[ idx * 4 + 3 ] = angular;

			}

		}

		scatterBuf.posAttr.needsUpdate = true;
		scatterBuf.shapeAttr.needsUpdate = true;
		scatterBuf.colAttr.needsUpdate = true;
		scatterBuf.geometry.instanceCount = idx;

		// Populate blades: dense swaying grass for leaf, frost needles for ice,
		// glassy ridges for basalt-glass, sparse crystal shards for minerals.
		const bPos = bladeBuf.pos, bShape = bladeBuf.shape, bCol = bladeBuf.col;
		const activeBlades = profile.isLeaf ? BLADE_COUNT : profile.isIce ? 420 : profile.isGlass ? 220 : profile.isWater ? 140 : 180;
		for ( let i = 0; i < activeBlades; i ++ ) {

			const fineTier = i >= activeBlades * 0.55;
			const tile = fineTier ? 4 : 16;
			const x = ( rand() - 0.5 ) * tile;
			const z = ( rand() - 0.5 ) * tile;
			const baseH = fineTier ? 0.14 + rand() * 0.24 : 0.42 + rand() * 0.78;
			let h = baseH;
			let width = fineTier ? 0.045 + rand() * 0.04 : 0.12 + rand() * 0.11;
			let lean = 0.35 + rand() * 0.65;

			if ( profile.isLeaf ) {

				h = baseH * ( 0.9 + rand() * 0.55 );
				lean = 0.32 + rand() * 0.72;

			} else if ( profile.isIce ) {

				h = baseH * 0.36;
				width *= 0.45;
				lean = 0.75 + rand() * 0.65;

			} else if ( profile.isWater ) {

				h = baseH * 0.25;
				width *= 0.95;
				lean = 1.32 + rand() * 0.2;

			} else {

				// Low crystalline splinters / flaky mineral edges hugging the ground.
				h = baseH * 0.22;
				width *= 0.65;
				lean = 0.85 + rand() * 0.58;

			}

			bPos[ i * 4 ] = x;
			bPos[ i * 4 + 1 ] = - 0.01 * h;
			bPos[ i * 4 + 2 ] = z;
			bPos[ i * 4 + 3 ] = h;

			bShape[ i * 4 ] = rand() * TAU;
			bShape[ i * 4 + 1 ] = lean;
			bShape[ i * 4 + 2 ] = width;
			bShape[ i * 4 + 3 ] = tile;

			cTmp.copy( profile.isWater ? profile.accentColor : profile.trueColor )
				.lerp( profile.accentColor, rand() * 0.48 );
			if ( profile.isWater ) cTmp.lerp( scratchA.setRGB( 0.95, 0.99, 1.0 ), 0.6 );
			const shade = 0.74 + rand() * 0.46;
			bCol[ i * 4 ] = cTmp.r * shade;
			bCol[ i * 4 + 1 ] = cTmp.g * shade;
			bCol[ i * 4 + 2 ] = cTmp.b * shade;
			bCol[ i * 4 + 3 ] = rand();

		}

		bladeBuf.posAttr.needsUpdate = true;
		bladeBuf.shapeAttr.needsUpdate = true;
		bladeBuf.colAttr.needsUpdate = true;
		bladeBuf.geometry.instanceCount = activeBlades;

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

			applyFrameUniforms( shared, frame, bounds.top, bounds.bottom );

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

	// --- 2A. Substrate bed (out-of-focus sand bed, leaf epidermis, or water meniscus volume) ---
	const bedGeo = skirtPlaneGeometry( 88, 12, 180, 3.6 );
	const bedMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: false, depthWrite: false } );
	{

		const p = positionGeometry.xz.add( shared.pan );
		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const isIce = shared.mode.z;
		const seedZ = shared.extras.w;

		// Leaf sits cleanly at y = 0 with gentle vein ridges; water ripples softly; mineral beds drop below the hero grain.
		const leafVein = abs( sin( p.x.mul( 1.9 ).add( fbm2( p.mul( 0.85 ), seedZ ).mul( 1.6 ) ) ) );
		const veinRidge = smoothstep( 0.0, 0.16, leafVein ).oneMinus().mul( 0.055 );
		const waterDip = sin( p.dot( vec2( 2.4, 1.7 ) ).sub( shared.time.mul( 2.1 ) ) ).mul( 0.028 )
			.add( cos( p.dot( vec2( - 3.1, 2.8 ) ).add( shared.time.mul( 1.7 ) ) ).mul( 0.018 ) );
		const baseDrop = mix( float( - 0.24 ), float( 0.0 ), max( isLeaf, isWater ) );
		const relief = mix(
			fbm2( p.mul( 0.8 ), seedZ ).mul( 0.06 ),
			mix( veinRidge, waterDip, isWater ),
			max( isLeaf, isWater )
		);

		bedMat.positionNode = vec3( positionGeometry.x, baseDrop.add( relief ).mul( shared.flatten.oneMinus() ), positionGeometry.z );

		const vCoord = varying( p );
		const fp = vCoord;

		// Mineral background bed of packed neighbouring sand grains.
		const bedGrains = voronoi2( fp.mul( 1.45 ), float( 0.86 ) );
		const bedShade = mix( float( 0.58 ), float( 1.12 ), bedGrains.z ).mul( smoothstep( 0.02, 0.16, bedGrains.y ).mul( 0.55 ).add( 0.45 ) );
		const mineralBed = mix( shared.groundColor, shared.trueColor, float( 0.65 ) ).mul( bedShade );

		// Ice snow-bed: sparkling pale frosted sheet behind the 6-fold snow crystal.
		const iceBed = mix( shared.trueColor.mul( 0.72 ), shared.accentColor, smoothstep( - 0.3, 0.5, fbm2( fp.mul( 2.4 ), seedZ ) ) );

		// Leaf surface: waxy epidermis pavement cells, branching veins and breathing stomata pores.
		const veinWarp = fbm2( fp.mul( 0.9 ), seedZ ).mul( 1.1 );
		const midrib = smoothstep( 0.0, 0.14, abs( fp.x.add( sin( fp.y.mul( 0.7 ) ).mul( 0.18 ) ) ) ).oneMinus();
		const branchVein = smoothstep( 0.0, 0.08, abs( fract( fp.y.mul( 0.85 ).add( abs( fp.x ).mul( 0.48 ) ).add( veinWarp.mul( 0.25 ) ) ).sub( 0.5 ) ) ).oneMinus();
		const fineNet = smoothstep( 0.0, 0.09, voronoi2( fp.mul( 4.2 ).add( vec2( veinWarp.mul( 0.3 ), 0 ) ), float( 0.78 ) ).y ).oneMinus();
		const veins = max( midrib, max( branchVein.mul( 0.72 ), fineNet.mul( 0.42 ) ) );

		// Epidermal stomata pores scattered across the lamina (~40 um long).
		const stomaGrid = fp.mul( 5.8 );
		const stomaCell = floor( stomaGrid );
		const stomaLocal = fract( stomaGrid ).sub( 0.5 );
		const stomaAng = hash21( stomaCell ).mul( TAU );
		const cA = cos( stomaAng ), sA = sin( stomaAng );
		const su = stomaLocal.x.mul( cA ).sub( stomaLocal.y.mul( sA ) );
		const sv = stomaLocal.x.mul( sA ).add( stomaLocal.y.mul( cA ) );
		const stomaPresent = smoothstep( 0.42, 0.48, hash21( stomaCell.add( vec2( 17.3, 9.1 ) ) ) ).mul( veins.oneMinus() );
		const poreEllip = sqrt( su.mul( su ).mul( 14.0 ).add( sv.mul( sv ).mul( 64.0 ) ) );
		const guardEllip = sqrt( su.mul( su ).mul( 7.5 ).add( sv.mul( sv ).mul( 18.0 ) ) );
		const breath = sin( shared.time.mul( 0.75 ).add( stomaAng ) ).mul( 0.08 ).add( 0.92 );
		const poreDark = smoothstep( 0.15, 0.45, poreEllip.mul( breath ) ).oneMinus().mul( stomaPresent );
		const guardRing = smoothstep( 0.58, 0.95, guardEllip ).oneMinus().mul( smoothstep( 0.38, 0.65, poreEllip ) ).mul( stomaPresent );

		const leafTissue = shared.trueColor.mul( fbm2( fp.mul( 18.0 ), seedZ ).mul( 0.1 ).add( 0.96 ) );
		const leafWithVeins = mix( leafTissue, shared.accentColor.mul( 1.12 ), veins.mul( 0.72 ) );
		const leafWithGuard = mix( leafWithVeins, shared.accentColor.mul( 1.24 ), guardRing.mul( 0.55 ) );
		const leafCol = mix( leafWithGuard, shared.trueColor.mul( 0.16 ), poreDark.mul( 0.88 ) );

		// Seawater droplet interior depth with refracted sunlight caustics and glinting deep plankton.
		const causticA = sin( fp.x.mul( 5.2 ).add( fbm2( fp.mul( 2.1 ).add( vec2( shared.time.mul( 0.25 ), shared.time.mul( 0.17 ) ) ), seedZ ).mul( 3.2 ) ) );
		const causticB = cos( fp.y.mul( 4.7 ).sub( fbm2( fp.mul( 2.6 ).sub( vec2( shared.time.mul( 0.19 ), shared.time.mul( - 0.14 ) ) ), seedZ.add( 3.0 ) ).mul( 2.8 ) ) );
		const caustic = safePow( causticA.mul( causticB ).mul( 0.5 ).add( 0.5 ), 4.0 );
		const glintCell = hash21( floor( fp.mul( 14.0 ).add( vec2( shared.time.mul( 0.12 ), shared.time.mul( - 0.08 ) ) ) ) );
		const deepGlint = smoothstep( 0.965, 0.998, glintCell ).mul( sin( shared.time.mul( 4.0 ).add( glintCell.mul( 90.0 ) ) ).mul( 0.5 ).add( 0.5 ) );
		const waterCol = mix( shared.trueColor.mul( 0.58 ), shared.accentColor.mul( 0.88 ), caustic.mul( 0.52 ).add( 0.18 ) )
			.add( vec3( 0.85, 0.98, 1.0 ).mul( deepGlint ).mul( 0.85 ) );

		const albedo = mix(
			mix(
				mix( mineralBed, iceBed, isIce ),
				leafCol,
				isLeaf
			),
			waterCol,
			isWater
		);

		const eps = float( 0.025 );
		const gx = fbm2( fp.add( vec2( eps, 0 ) ).mul( 5.0 ), seedZ ).sub( fbm2( fp.sub( vec2( eps, 0 ) ).mul( 5.0 ), seedZ ) );
		const gz = fbm2( fp.add( vec2( 0, eps ) ).mul( 5.0 ), seedZ ).sub( fbm2( fp.sub( vec2( 0, eps ) ).mul( 5.0 ), seedZ ) );
		const bumpGain = mix( float( 0.55 ), float( 0.9 ), isLeaf ).add( veins.mul( isLeaf ).mul( 0.7 ) );
		const nLocal = safeNorm( vec3( gx.negate().mul( bumpGain ), float( 1.0 ), gz.negate().mul( bumpGain ) ) );
		const nWorld = safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );

		const lit = sunShade( albedo, shared.accentColor, nWorld, viewDir, shared.sun, shared.sunColor, shared.habit.z, shared.extras.x, shared.habit.w );
		const blurBase = mix( shared.trueColor, shared.accentColor, float( 0.25 ) );
		const blurTarget = sunShade( blurBase, shared.accentColor, vec3( 0, 1, 0 ), viewDir, shared.sun, shared.sunColor, float( 0.2 ), shared.extras.x, shared.habit.w );
		const semDetail = max( veins.mul( isLeaf ), bedGrains.y.oneMinus().mul( 0.65 ) ).clamp( 0, 1 );

		bedMat.colorNode = applyRegime( lit, blurTarget, nWorld, viewDir, semDetail, shared.trueColor, shared );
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
		const isCubic = shared.subKind.x;
		const isFeldspar = shared.subKind.y;
		const isGraphite = shared.subKind.w;
		const tile = iShape.w.max( 1.0 );

		const relXZ = wrapCentered( iPos.xz.sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.78, 0.98, edgeR ).oneMinus();

		// Sculpt unit sphere geometry into each material's iconic macro morphology.
		const p0 = positionGeometry;
		const seedOff = vec3( iShape.z.mul( 13.7 ), iShape.z.mul( 5.3 ), shared.extras.w );
		const macroNoise = mx_noise_float( p0.mul( 1.45 ).add( seedOff ) );
		const pitNoise = mx_noise_float( p0.mul( 5.2 ).add( seedOff.mul( 1.7 ) ) );

		// Quartz & rounded minerals: conchoidal curved fracture scoops + frosted pits.
		const scoopA = smoothstep( 0.42, 0.92, p0.dot( safeNorm( vec3( 0.55, 0.72, 0.42 ) ) ) );
		const scoopB = smoothstep( 0.48, 0.94, p0.dot( safeNorm( vec3( - 0.62, 0.68, - 0.38 ) ) ) );
		const conchoidal = scoopA.mul( 0.14 ).add( scoopB.mul( 0.11 ) );
		const quartzPos = p0.mul( float( 1.0 ).add( macroNoise.mul( 0.16 ) ).sub( conchoidal ).add( pitNoise.mul( 0.025 ) ) );

		// Feldspar: crisp planar cleavage steps along two perpendicular planes.
		const feldSteps = crystalSteps( p0.y.mul( 0.8 ).add( p0.x.mul( 0.25 ) ).add( 1.0 ), float( 5.0 ), float( 0.92 ) ).x;
		const feldPos = vec3(
			sign( p0.x ).mul( safePow( abs( p0.x ), 0.58 ) ),
			mix( p0.y, feldSteps.sub( 0.5 ).mul( 1.4 ), 0.55 ),
			sign( p0.z ).mul( safePow( abs( p0.z ), 0.58 ) )
		).mul( 0.94 );

		// Cubic halite & iron: superellipsoid cube with recessed hopper terraces on top.
		const cubePos = vec3(
			sign( p0.x ).mul( safePow( abs( p0.x ), 0.36 ) ),
			sign( p0.y ).mul( safePow( abs( p0.y ), 0.36 ) ),
			sign( p0.z ).mul( safePow( abs( p0.z ), 0.36 ) )
		).mul( 0.88 );
		const hopper = smoothstep( 0.65, 0.95, p0.y ).mul( max( abs( p0.x ), abs( p0.z ) ).oneMinus().max( 0 ) ).mul( 0.18 );
		const cubicFinal = vec3( cubePos.x, cubePos.y.sub( hopper ), cubePos.z );

		// Calcite: sheared translucent rhombohedron with flat cleavage planes.
		const isCalcite = smoothstep( 4.5, 5.5, shared.habit.x ).mul( smoothstep( 0.86, 0.94, shared.habit.y ) ).mul( isGraphite.oneMinus() ).mul( isIce.oneMinus() );
		const rhombPos = vec3( cubePos.x.add( cubePos.y.mul( 0.28 ) ), cubePos.y.mul( 0.86 ), cubePos.z.add( cubePos.y.mul( 0.14 ) ) );

		// Graphite: flat stacked hexagonal flake.
		const ang = p0.z.atan( p0.x.add( 0.000001 ) );
		const hexSector = abs( fract( ang.div( TAU / 6.0 ).add( 0.5 ) ).sub( 0.5 ) ).mul( TAU / 6.0 );
		const hexOutline = float( 0.866 ).div( cos( hexSector ).max( 0.45 ) ).clamp( 0.75, 1.15 );
		const graphitePos = vec3( p0.x.mul( hexOutline ), p0.y.mul( 0.24 ), p0.z.mul( hexOutline ) );

		// Ice: 6-fold dendritic snow crystal with six primary arms and 60-degree side branches.
		const rHoriz = sqrt( p0.x.mul( p0.x ).add( p0.z.mul( p0.z ) ) );
		const armAxis = smoothstep( 0.0, 0.36, hexSector ).oneMinus();
		const branchRib = sin( rHoriz.mul( 15.0 ).sub( hexSector.mul( 18.0 ) ) ).mul( 0.5 ).add( 0.5 );
		const dendrite = float( 0.52 ).add( armAxis.mul( 0.68 ) ).add( smoothstep( 0.22, 0.9, rHoriz ).mul( branchRib ).mul( 0.22 ).mul( smoothstep( 0.08, 0.52, hexSector ).oneMinus() ) );
		const snowPlate = vec3( p0.x.mul( dendrite ), p0.y.mul( 0.14 ).mul( armAxis.mul( 0.55 ).add( 0.45 ) ), p0.z.mul( dendrite ) );

		// Water droplet: smooth surface-tension meniscus dome.
		const dropletPos = vec3( p0.x.mul( 1.22 ), max( p0.y, - 0.15 ).mul( 0.46 ), p0.z.mul( 1.22 ) );

		let shaped = mix( quartzPos, feldPos, isFeldspar );
		shaped = mix( shaped, cubicFinal, isCubic );
		shaped = mix( shaped, rhombPos, isCalcite );
		shaped = mix( shaped, graphitePos, isGraphite );
		shaped = mix( shaped, snowPlate, isIce );
		shaped = mix( shaped, dropletPos, isWater );
		shaped = vec3( shaped.x, shaped.y.mul( iShape.y ), shaped.z );

		const rotated = rotateYXZ( shaped, iShape.x, float( 0 ), float( 0 ) );
		// Collapse hero shell to zero on leaf so the epidermal vein/stomata bed and 3D guard cells rule without depth clutter.
		const sc = iPos.w.mul( tileFade ).mul( isLeaf.oneMinus() );
		const yOut = rotated.y.mul( sc ).add( iPos.y ).mul( shared.flatten.oneMinus() );
		heroMat.positionNode = vec3( relXZ.x.add( rotated.x.mul( sc ) ), yOut, relXZ.y.add( rotated.z.mul( sc ) ) );

		const nRaw = safeNorm( rotateYXZ( normalGeometry.div( vec3( 1, iShape.y.max( 0.12 ), 1 ) ), iShape.x, float( 0 ), float( 0 ) ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nRaw, 0 ) ).xyz ) );
		const vSurf = varying( p0 );
		const vCol = varying( iCol.rgb );
		const vMeta = varying( vec4( iShape.z, iCol.w, rHoriz, hexSector ) );

		// Detailed procedural surface features for every material in the grain layer.
		const sp = vSurf;
		const fSeed = vMeta.x.mul( 9.7 ).add( shared.extras.w );
		const frostPits = voronoi2( sp.xz.mul( 14.0 ).add( vec2( sp.y.mul( 5.0 ), fSeed ) ), float( 0.85 ) );
		const microPit = smoothstep( 0.06, 0.24, frostPits.x );
		// Curved conchoidal fracture ripples on quartz and basalt-glass.
		const rippleDist = sp.sub( vec3( 0.45, 0.65, 0.35 ) ).length();
		const conchRipple = sin( rippleDist.mul( 42.0 ) ).mul( smoothstep( 0.25, 0.95, rippleDist ).oneMinus() );
		// Feldspar cleavage steps and polysynthetic twin bands.
		const twinBands = sin( sp.x.mul( 34.0 ).add( sp.z.mul( 11.0 ) ) ).mul( 0.5 ).add( 0.5 );
		const cleaveStep = crystalSteps( sp.x.mul( 2.4 ).add( sp.z.mul( 0.6 ) ).add( sp.y.mul( 1.8 ) ), float( 6.0 ), shared.habit.y );
		// Intersecting metallic crystalline hatch bands on iron grains.
		const ironHatch = sin( sp.x.mul( 28.0 ).add( sp.z.mul( 24.0 ) ) ).mul( sin( sp.x.mul( 22.0 ).sub( sp.z.mul( 31.0 ) ) ) ).mul( 0.5 ).add( 0.5 );
		// Gas vesicles on basalt-glass.
		const vesicles = smoothstep( 0.1, 0.24, voronoi2( sp.xz.mul( 8.5 ).add( vec2( fSeed, 0 ) ), float( 0.82 ) ).x ).oneMinus();
		// Six-fold snowflake internal ice terraces & filigree branches.
		const snowRings = sin( vMeta.z.mul( 26.0 ) ).mul( 0.5 ).add( 0.5 );
		const snowArms = smoothstep( 0.0, 0.28, vMeta.w ).oneMinus();
		const snowFiligree = snowArms.max( snowRings.mul( 0.55 ) );

		// Perturb surface normal with fine pits, conchoidal ripples, cleavage ledges and snow ridges.
		const detailX = mx_noise_float( sp.mul( 24.0 ).add( vec3( fSeed, 0, 0 ) ) ).mul( 0.26 )
			.add( conchRipple.mul( 0.22 ).mul( isFeldspar.oneMinus() ) )
			.add( cleaveStep.y.mul( 0.45 ).mul( shared.habit.y ) );
		const detailZ = mx_noise_float( sp.mul( 24.0 ).add( vec3( 0, fSeed, 4.1 ) ) ).mul( 0.26 )
			.add( snowFiligree.mul( 0.38 ).mul( isIce ) );
		const nWorld = safeNorm( vNorm.add( vec3( detailX, 0, detailZ ).mul( isWater.mul( 0.85 ).oneMinus() ) ) );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );

		// Surface albedo by material.
		const frosted = mix( shared.accentColor.mul( 1.04 ), shared.trueColor.mul( vCol ), microPit.mul( 0.72 ).add( 0.22 ) );
		let albedo = frosted.mul( conchRipple.mul( 0.07 ).add( 1.0 ) );
		albedo = mix( albedo, mix( shared.trueColor.mul( 0.82 ), shared.accentColor, twinBands.mul( 0.42 ).add( cleaveStep.y.mul( 0.32 ) ) ), isFeldspar );
		albedo = mix( albedo, mix( shared.trueColor.mul( 0.76 ), shared.accentColor, ironHatch.mul( 0.55 ) ), smoothstep( 0.8, 0.92, shared.extras.x ) );
		albedo = mix( albedo, shared.trueColor.mul( vesicles.mul( 0.45 ).oneMinus() ), isGlass );
		albedo = mix( albedo, mix( shared.trueColor.mul( vec3( 0.78, 0.92, 1.0 ) ), vec3( 0.98, 1.0, 1.0 ), snowFiligree.mul( 0.72 ) ), isIce );
		albedo = mix( albedo, shared.accentColor.mul( 0.92 ), isWater );

		// Faint lava glow inside micro-cracks on hot volcanic basalt-glass grains.
		const emberCrack = smoothstep( 0.0, 0.06, frostPits.y ).oneMinus().mul( isGlass ).mul( shared.extras.y );
		const hotGlow = vec3( 2.6, 0.45, 0.05 ).mul( emberCrack );

		const lit = sunShade( albedo, shared.accentColor, nWorld, viewDir, shared.sun, shared.sunColor, shared.habit.z, shared.extras.x, shared.habit.w )
			.add( hotGlow );
		const blurTarget = sunShade( shared.trueColor, shared.accentColor, vec3( 0, 1, 0 ), viewDir, shared.sun, shared.sunColor, float( 0.25 ), shared.extras.x, shared.habit.w );
		const semDetail = max( cleaveStep.y.mul( shared.habit.y ), max( microPit.oneMinus().mul( 0.72 ), snowFiligree.mul( isIce ) ) ).clamp( 0, 1 );

		// Water droplet meniscus is translucent in the centre so plankton glints shine through,
		// drawn after detailMesh so its glassy Fresnel dome blends smoothly over the plankton.
		const ndv = abs( nWorld.dot( viewDir ) ).clamp( 0, 1 );
		const dropletAlpha = safePow( ndv.oneMinus(), 1.6 ).mul( 0.68 ).add( 0.14 );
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

	// --- 2C. Companion grains, stomata guard cells, frost crystals, glinting water plankton ---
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
		const tile = iShape.w.max( 0.5 );

		// Plankton drift slowly through the water droplet; mineral neighbours stay put.
		const drift = vec2(
			sin( shared.time.mul( 0.45 ).add( iShape.z.mul( 6.28 ) ) ).mul( 0.12 ),
			cos( shared.time.mul( 0.38 ).add( iShape.z.mul( 4.13 ) ) ).mul( 0.12 )
		).mul( isWater );
		const relXZ = wrapCentered( iPos.xz.add( drift ).sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.76, 0.98, edgeR ).oneMinus();

		const p0 = positionGeometry;
		const ang = p0.z.atan( p0.x.add( 0.000001 ) );
		const iceStar = cos( ang.mul( 6.0 ) ).mul( 0.28 ).add( 0.85 );
		let shaped = vec3( p0.x, p0.y.mul( iShape.y ), p0.z );
		shaped = mix( shaped, vec3( p0.x.mul( iceStar ), p0.y.mul( 0.22 ), p0.z.mul( iceStar ) ), isIce );
		// Leaf stomata guard-cell lips / surface trichomes.
		shaped = mix( shaped, vec3( p0.x.mul( 1.55 ), p0.y.mul( 0.35 ), p0.z.mul( 0.72 ) ), isLeaf );
		// Plankton elongated copepod/diatom motes spinning gently in water.
		shaped = mix( shaped, vec3( p0.x.mul( 1.8 ), p0.y.mul( 0.55 ), p0.z.mul( 0.75 ) ), isWater );

		const spin = iShape.x.add( shared.time.mul( 0.65 ).mul( isWater ) );
		const rotated = rotateYXZ( shaped, spin, iShape.z.mul( 0.4 ).mul( isLeaf.oneMinus() ), float( 0 ) );
		const sc = iPos.w.mul( tileFade );
		const bobY = sin( shared.time.mul( 0.9 ).add( iShape.z.mul( 12.0 ) ) ).mul( 0.04 ).mul( isWater );
		const yOut = rotated.y.mul( sc ).add( iPos.y ).add( bobY ).mul( shared.flatten.oneMinus() );
		detailMat.positionNode = vec3( relXZ.x.add( rotated.x.mul( sc ) ), yOut, relXZ.y.add( rotated.z.mul( sc ) ) );

		const nLocal = safeNorm( rotateYXZ( normalGeometry, spin, iShape.z.mul( 0.4 ).mul( isLeaf.oneMinus() ), float( 0 ) ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz ) );
		const vCol = varying( iCol.rgb );
		const vLocal = varying( p0 );
		const vPhase = varying( iShape.z );

		const nWorld = safeNorm( vNorm );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );
		// Carve the central stomatal slit between paired guard-cell lips on leaf.
		const stomaSlit = smoothstep( 0.08, 0.32, abs( vLocal.z ) ).oneMinus()
			.mul( smoothstep( 0.35, 0.78, abs( vLocal.x ) ).oneMinus() )
			.mul( isLeaf );
		const baseCol = mix( vCol, shared.trueColor.mul( 0.14 ), stomaSlit.mul( 0.9 ) );
		// Plankton glint brightly as their translucent shells turn toward the sun.
		const glint = safePow( max( nWorld.dot( safeNorm( shared.sun.add( viewDir ) ) ), 0.0 ), 18.0 )
			.mul( sin( shared.time.mul( 2.8 ).add( vPhase.mul( 31.0 ) ) ).mul( 0.45 ).add( 0.65 ) )
			.mul( isWater ).mul( 1.8 );
		const lit = sunShade( baseCol, shared.accentColor, nWorld, viewDir, shared.sun, shared.sunColor, shared.habit.z, shared.extras.x, shared.habit.w )
			.add( vec3( 0.85, 0.98, 1.0 ).mul( glint ) );
		const blurTarget = sunShade( shared.trueColor, shared.accentColor, vec3( 0, 1, 0 ), viewDir, shared.sun, shared.sunColor, float( 0.25 ), shared.extras.x, shared.habit.w );

		detailMat.colorNode = applyRegime( lit, blurTarget, nWorld, viewDir, float( 0.6 ), shared.trueColor, shared );
		detailMat.opacityNode = shared.weight.mul( mix( float( 1.0 ), float( 0.86 ), isWater ) );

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

		// Instance 0 sits dead-centre at (0, 0) so zooming straight in lands on its face;
		// instances 1..8 form a surrounding ring inside the 8 mm tile.
		for ( let i = 0; i < HERO_COUNT; i ++ ) {

			let x = 0, z = 0;
			let radius = profile.isIce ? 0.86 : profile.isWater ? 0.92 : 0.72;
			if ( i > 0 ) {

				const angle = ( ( i - 1 ) / ( HERO_COUNT - 1 ) ) * TAU + ( rand() - 0.5 ) * 0.35;
				const dist = 2.05 + rand() * 0.95;
				x = Math.cos( angle ) * dist;
				z = Math.sin( angle ) * dist;
				radius *= 0.62 + rand() * 0.42;

			}

			const aspectY = profile.isIce ? 0.55 : profile.isWater ? 0.62 : profile.isGraphite ? 0.45 : 0.52 + rand() * 0.16;
			hPos[ i * 4 ] = x;
			hPos[ i * 4 + 1 ] = profile.isWater ? - 0.06 : - 0.12 * radius;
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

		// Populate 96 companion details: neighbouring sand grains, ice stars, leaf stomata/trichomes, or water plankton.
		const dPos = detailBuf.pos, dShape = detailBuf.shape, dCol = detailBuf.col;
		for ( let i = 0; i < DETAIL_COUNT; i ++ ) {

			const fineTier = i >= 56;
			const tile = fineTier ? 2.0 : 8.0;
			let x = ( rand() - 0.5 ) * tile;
			let z = ( rand() - 0.5 ) * tile;

			// Keep coarse mineral neighbours off the dead-centre hero grain so its face stays unobstructed.
			if ( ! profile.isLeaf && ! profile.isWater && ! fineTier && Math.hypot( x, z ) < 1.15 ) {

				const a = rand() * TAU;
				x = Math.cos( a ) * ( 1.25 + rand() * 2.2 );
				z = Math.sin( a ) * ( 1.25 + rand() * 2.2 );

			}

			let size = fineTier ? 0.02 + rand() * 0.045 : 0.12 + rand() * 0.28;
			let y = - 0.18 + rand() * 0.08;
			let aspectY = 0.45 + rand() * 0.35;

			if ( profile.isWater ) {

				size = fineTier ? 0.014 + rand() * 0.028 : 0.032 + rand() * 0.07;
				y = - 0.16 + rand() * 0.3;
				aspectY = 0.5 + rand() * 0.4;

			} else if ( profile.isLeaf ) {

				size = fineTier ? 0.016 + rand() * 0.024 : 0.035 + rand() * 0.045;
				y = 0.008;
				aspectY = 0.25 + rand() * 0.2;

			} else if ( profile.isIce ) {

				size = fineTier ? 0.03 + rand() * 0.06 : 0.12 + rand() * 0.24;
				y = - 0.14 + rand() * 0.08;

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

				// Plankton range from pale translucent silica-teal to golden-green phytoplankton.
				cTmp.setRGB( 0.55 + rand() * 0.42, 0.82 + rand() * 0.16, 0.72 + rand() * 0.26 );
				if ( rand() < 0.38 ) cTmp.lerp( scratchA.setRGB( 0.76, 0.88, 0.42 ), 0.65 );

			} else {

				cTmp.copy( profile.trueColor ).lerp( profile.accentColor, rand() * 0.55 );
				cTmp.multiplyScalar( 0.78 + rand() * 0.42 );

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

			applyFrameUniforms( shared, frame, bounds.top, bounds.bottom );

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
// Transmitted-light microscope, draining red -> green -> blue toward 380 nm.
// =============================================================================

function createMicroscopeLayer() {

	const group = new THREE.Group();
	group.name = 'Micro light microscope';
	const shared = createSharedUniforms();
	const bounds = { ...DEFAULT_STEPS.microscope };

	// Brightfield transmitted-light shading: light shines from behind the specimen,
	// darkening along grazing refractive boundaries (Becke line) and dense thickness.
	const transmittedShade = ( tint, thickness, nWorld, viewDir, edgeStrength ) => {

		const ndv = abs( nWorld.dot( viewDir ) ).clamp( 0, 1 );
		const refractEdge = safePow( ndv.oneMinus(), 1.45 );
		const lamp = vec3( 0.96, 0.98, 0.97 );
		// Beer-Lambert transmission through the thin section.
		const absorb = vec3( 1.0 ).sub( tint.clamp( 0.04, 0.98 ) ).mul( thickness.mul( 1.75 ).add( 0.12 ) );
		const transmitted = lamp.mul( exp( absorb.negate() ) );
		// Dark refractive Becke outline with a delicate bright inner phase halo.
		const halo = smoothstep( 0.18, 0.42, ndv ).mul( smoothstep( 0.42, 0.72, ndv ).oneMinus() ).mul( 0.16 ).mul( edgeStrength );
		return transmitted.mul( refractEdge.mul( edgeStrength ).mul( 0.68 ).oneMinus() ).add( vec3( halo ) );

	};

	// --- 3A. Transmitted-light microscope slide (terraces & etch pits / plant cells / seawater) ---
	const slideGeo = skirtPlaneGeometry( 96, 14, 170, 3.6 );
	const slideMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: false, depthWrite: false } );
	{

		const p = positionGeometry.xz.add( shared.pan );
		const seedZ = shared.extras.w;
		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const isGlass = shared.mode.w;

		const cField = crystalField( p.mul( 0.52 ), shared.habit.x, seedZ );
		const steps = crystalSteps( cField, float( 7.0 ), shared.habit.y );
		const yRelief = mix( steps.x.mul( 0.14 ), float( 0.0 ), max( isLeaf, isWater ) ).mul( shared.flatten.oneMinus() );
		slideMat.positionNode = vec3( positionGeometry.x, yRelief, positionGeometry.z );

		const vCoord = varying( p );
		const fp = vCoord;

		// --- Minerals: crystal growth terraces, screw-dislocation spiral & geometric etch pits ---
		const cf = crystalField( fp.mul( 0.52 ), shared.habit.x, seedZ );
		const spiralAngle = fp.y.atan( fp.x.add( 0.000001 ) ).div( TAU );
		// One full turn shifts the terrace index by exactly 1 step so the spiral has no seam.
		const spiralSteps = crystalSteps( cf.add( spiralAngle.div( 7.5 ) ), float( 7.5 ), shared.habit.y );
		const growth = crystalSteps( cf, float( 7.5 ), shared.habit.y );
		const growthEdge = mix( growth.y, spiralSteps.y, shared.habit.y );
		const fineSteps = crystalSteps( crystalField( fp.mul( 3.4 ), shared.habit.x, seedZ.add( 3.2 ) ), float( 5.0 ), shared.habit.y );

		// Geometric etch pits matching crystal symmetry (triangular/hexagonal/square).
		const pitCellP = fp.mul( 1.25 );
		const pitGrid = floor( pitCellP );
		const pitLocal = fract( pitCellP ).sub( 0.5 );
		const pitHas = smoothstep( 0.56, 0.62, hash21( pitGrid.add( vec2( 7.1, 13.7 ) ) ) );
		const pitShape = crystalField( pitLocal.mul( 2.8 ), shared.habit.x, hash21( pitGrid ).mul( 4.0 ) );
		const pitDepth = smoothstep( 0.06, 0.42, pitShape ).oneMinus().mul( pitHas );
		const pitRings = crystalSteps( pitShape, float( 4.0 ), float( 0.85 ) ).y.mul( pitDepth );

		// Basalt-glass flow schlieren and micro-vesicles under transmitted light.
		const flow = fbm2( vec2( fp.x.mul( 0.65 ), fp.y.mul( 2.1 ).add( fbm2( fp.mul( 0.5 ), seedZ ).mul( 1.4 ) ) ), seedZ );
		const schlieren = sin( flow.mul( 9.0 ) ).mul( 0.5 ).add( 0.5 );

		const terraceEdge = max( growthEdge, max( fineSteps.y.mul( 0.65 ), pitRings.mul( 0.9 ) ) );
		const mineralThick = mix(
			growth.x.mul( 0.45 ).add( 0.34 ).sub( pitDepth.mul( 0.22 ) ),
			schlieren.mul( 0.52 ).add( 0.45 ),
			isGlass
		);
		const mineralTint = mix( shared.trueColor, shared.accentColor, fineSteps.x.mul( 0.28 ).add( pitDepth.mul( 0.2 ) ) );

		// --- Leaf: brick-staggered rectangular plant cells with walls and clear central vacuole ---
		// Cell grid (4 x 2 local units = 40 x 20 um) aligned exactly with streaming chloroplasts in microBodies.
		const pCell = fp.add( vec2( 2.0, 0.42 ) );
		const row = floor( pCell.y.mul( 0.5 ) );
		const brickShift = fract( row.mul( 0.5 ) ).mul( 4.0 );
		const qx = pCell.x.add( brickShift );
		const col = floor( qx.mul( 0.25 ) );
		const centerX = col.add( 0.5 ).mul( 4.0 ).sub( brickShift );
		const centerZ = row.add( 0.5 ).mul( 2.0 );

		const waveX = sin( pCell.y.mul( 1.4 ) ).mul( 0.055 );
		const waveZ = cos( pCell.x.mul( 1.1 ) ).mul( 0.04 );
		const dx = pCell.x.sub( centerX ).add( waveX );
		const dz = pCell.y.sub( centerZ ).add( waveZ );
		const rq = vec2( abs( dx ), abs( dz ) ).sub( vec2( 1.62, 0.64 ) );
		const wallSdf = max( rq, vec2( 0, 0 ) ).length().add( min( max( rq.x, rq.y ), 0.0 ) ).sub( 0.24 );

		// Crisp cellulose cell wall + thin bright middle lamella + bright clear vacuole inside.
		const cellWall = smoothstep( - 0.05, 0.06, wallSdf );
		const lamella = smoothstep( 0.06, 0.13, wallSdf );
		const vacuole = smoothstep( - 0.36, - 0.16, wallSdf ).oneMinus();
		const tonoplast = smoothstep( 0.0, 0.05, abs( wallSdf.add( 0.24 ) ) ).oneMinus();
		const cytoGranule = fbm2( fp.mul( 9.5 ).add( vec2( shared.time.mul( 0.2 ), 0 ) ), seedZ ).mul( 0.5 ).add( 0.5 );

		const wallCol = mix( shared.trueColor.mul( 0.48 ), shared.accentColor.mul( 0.92 ), lamella );
		const cytoCol = mix( shared.trueColor.mul( 0.72 ), shared.accentColor.mul( 0.95 ), cytoGranule.mul( 0.45 ).add( 0.35 ) );
		const vacCol = mix( vec3( 0.88, 0.96, 0.87 ), shared.accentColor.mul( 0.35 ).add( vec3( 0.68 ) ), 0.45 );
		let leafSlide = mix( cytoCol, vacCol, vacuole );
		leafSlide = mix( leafSlide, shared.trueColor.mul( 0.62 ), tonoplast.mul( 0.32 ) );
		leafSlide = mix( leafSlide, wallCol, cellWall );

		// --- Seawater: brightfield luminous water column with subtle out-of-focus diffraction motes ---
		const bokehField = voronoi2( fp.mul( 0.42 ).add( vec2( shared.time.mul( 0.04 ), shared.time.mul( - 0.03 ) ) ), float( 0.88 ) );
		const bokehRing = smoothstep( 0.15, 0.22, bokehField.x ).oneMinus().mul( smoothstep( 0.05, 0.14, bokehField.x ) ).mul( 0.12 );
		const waterSlide = mix( vec3( 0.82, 0.94, 0.96 ), shared.accentColor.mul( 0.55 ).add( vec3( 0.48 ) ), 0.45 )
			.sub( vec3( bokehRing ) );

		// Normal perturbation for refractive Becke edges and SEM transition.
		const eps = float( 0.03 );
		const nx = crystalField( fp.add( vec2( eps, 0 ) ).mul( 0.52 ), shared.habit.x, seedZ )
			.sub( crystalField( fp.sub( vec2( eps, 0 ) ).mul( 0.52 ), shared.habit.x, seedZ ) );
		const nz = crystalField( fp.add( vec2( 0, eps ) ).mul( 0.52 ), shared.habit.x, seedZ )
			.sub( crystalField( fp.sub( vec2( 0, eps ) ).mul( 0.52 ), shared.habit.x, seedZ ) );
		const stepSlope = terraceEdge.mul( 2.2 ).add( 0.25 );
		const nMineral = safeNorm( vec3( nx.negate().mul( stepSlope ), float( 1.0 ), nz.negate().mul( stepSlope ) ) );
		const nLeaf = safeNorm( vec3( sign( dx ).mul( cellWall ).mul( 0.55 ), float( 1.0 ), sign( dz ).mul( cellWall ).mul( 0.55 ) ) );
		const nLocal = mix( mix( nMineral, nLeaf, isLeaf ), vec3( 0, 1, 0 ), isWater );
		const nWorld = safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );

		const mineralLit = transmittedShade( mineralTint, mineralThick, nWorld, viewDir, float( 0.85 ) )
			.mul( terraceEdge.mul( 0.42 ).oneMinus() )
			.add( shared.accentColor.mul( terraceEdge ).mul( 0.16 ) );
		const leafLit = leafSlide.mul( cellWall.mul( 0.22 ).oneMinus() );

		// Soft microscope brightfield condenser vignette.
		const fieldVig = smoothstep( 0.25, 0.82, screenUV.sub( 0.5 ).length() ).mul( 0.18 ).oneMinus();
		const lit = mix( mix( mineralLit, leafLit, isLeaf ), waterSlide, isWater ).mul( fieldVig );
		const semDetail = mix(
			mix( terraceEdge.mul( 0.92 ).add( pitDepth.mul( 0.25 ) ), cellWall.mul( 0.9 ).add( tonoplast.mul( 0.35 ) ), isLeaf ),
			bokehRing.mul( 3.0 ),
			isWater
		).clamp( 0, 1 );

		slideMat.colorNode = applyRegime( lit, lit, nWorld, viewDir, semDetail, shared.trueColor, shared );
		slideMat.opacityNode = shared.weight;

	}

	const slideMesh = new THREE.Mesh( slideGeo, slideMat );
	slideMesh.name = 'Microscope slide';
	slideMesh.renderOrder = - 20;
	slideMesh.frustumCulled = false;
	slideMesh.raycast = () => {};
	group.add( slideMesh );

	// --- 3B. Streaming chloroplasts (leaf), ornate glassy diatoms (seawater), crystal growth islands (minerals) ---
	const BODY_COUNT = 240;
	const bodyBuf = instancedFrom( new THREE.IcosahedronGeometry( 1, 2 ), BODY_COUNT );
	const bodyMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: true, depthWrite: true, side: THREE.DoubleSide } );
	{

		const iPos = attribute( 'iPos', 'vec4' ); // cx, y, cz, scale
		const iShape = attribute( 'iShape', 'vec4' ); // yaw, aspectY, phase, tile
		const iCol = attribute( 'iCol', 'vec4' ); // r, g, b, subtype (0 centric/normal, 1 pennate/hero)

		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const tile = iShape.w.max( 1.0 );

		// Chloroplasts stream smoothly around their owning cell's rounded-rectangle perimeter.
		// Hero chloroplast (subtype > 0.75) hovers gently near (0, 0) to hand off into nanoscale grana.
		const isHeroChloro = smoothstep( 0.7, 0.8, iCol.w );
		const streamAngle = iShape.z.mul( TAU ).add( shared.time.mul( mix( float( 0.24 ), float( 0.04 ), isHeroChloro ) ) );
		const cA = cos( streamAngle ), sA = sin( streamAngle );
		const orbX = sign( cA ).mul( safePow( abs( cA ), 0.56 ) ).mul( 1.42 );
		const orbZ = sign( sA ).mul( safePow( abs( sA ), 0.56 ) ).mul( 0.56 );
		const heroWobble = vec2( sin( shared.time.mul( 0.35 ) ).mul( 0.06 ), cos( shared.time.mul( 0.28 ) ).mul( 0.04 ) );
		const chloroOff = mix( vec2( orbX, orbZ ), heroWobble, isHeroChloro );

		// Diatoms drift lazily across the brightfield water column.
		const waterDrift = vec2(
			sin( shared.time.mul( 0.22 ).add( iShape.z.mul( 6.28 ) ) ).mul( 0.35 ),
			cos( shared.time.mul( 0.18 ).add( iShape.z.mul( 9.42 ) ) ).mul( 0.35 )
		);

		const worldXZ = iPos.xz.add( chloroOff.mul( isLeaf ) ).add( waterDrift.mul( isWater ) );
		const relXZ = wrapCentered( worldXZ.sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.8, 0.98, edgeR ).oneMinus();

		const p0 = positionGeometry;
		const ang = p0.z.atan( p0.x.add( 0.000001 ) );
		const r2 = sqrt( p0.x.mul( p0.x ).add( p0.z.mul( p0.z ) ) );

		// Chloroplast: plump biconvex lenticular disc.
		const chloroPos = vec3( p0.x.mul( 1.28 ), p0.y.mul( 0.42 ), p0.z.mul( 0.86 ) );
		// Centric diatom: circular pillbox frustule; pennate diatom: boat-shaped pointed lancet.
		const isPennate = smoothstep( 0.4, 0.6, iCol.w );
		const centricPos = vec3( p0.x, p0.y.mul( 0.24 ), p0.z );
		const pinch = float( 1.0 ).sub( p0.x.mul( p0.x ).mul( 0.78 ) ).max( 0.08 );
		const pennatePos = vec3( p0.x.mul( 2.15 ), p0.y.mul( 0.22 ), p0.z.mul( 0.56 ).mul( pinch ) );
		const diatomPos = mix( centricPos, pennatePos, isPennate );
		// Mineral crystal growth platelet following crystal symmetry.
		const hexShape = float( 0.866 ).div( cos( abs( fract( ang.div( TAU / 6.0 ).add( 0.5 ) ).sub( 0.5 ) ).mul( TAU / 6.0 ) ).max( 0.45 ) ).clamp( 0.78, 1.12 );
		const boxShape = vec3( sign( p0.x ).mul( safePow( abs( p0.x ), 0.42 ) ), p0.y.mul( 0.22 ), sign( p0.z ).mul( safePow( abs( p0.z ), 0.42 ) ) );
		const isHex = smoothstep( 4.5, 5.5, shared.habit.x );
		const mineralPos = mix( boxShape, vec3( p0.x.mul( hexShape ), p0.y.mul( 0.2 ), p0.z.mul( hexShape ) ), isHex );

		let shaped = mix( mineralPos, chloroPos, isLeaf );
		shaped = mix( shaped, diatomPos, isWater );
		shaped = vec3( shaped.x, shaped.y.mul( iShape.y ), shaped.z );

		// Orient chloroplasts tangent to their cell-wall streaming track; gently spin diatoms.
		const chloroYaw = mix( cA.negate().mul( 0.56 ).atan( sA.negate().mul( 1.42 ).add( 0.000001 ) ), float( 0.35 ), isHeroChloro );
		const yaw = mix( iShape.x.add( shared.time.mul( 0.14 ).mul( isWater ) ), chloroYaw, isLeaf );
		const tilt = mix( float( 0.08 ), float( 0.22 ), isWater ).mul( sin( iShape.z.mul( 19.0 ) ) );

		const rotated = rotateYXZ( shaped, yaw, tilt, float( 0 ) );
		const sc = iPos.w.mul( tileFade );
		const yOut = rotated.y.mul( sc ).add( iPos.y ).mul( shared.flatten.oneMinus() );
		bodyMat.positionNode = vec3( relXZ.x.add( rotated.x.mul( sc ) ), yOut, relXZ.y.add( rotated.z.mul( sc ) ) );

		const nLocal = safeNorm( rotateYXZ( normalGeometry.div( vec3( 1, iShape.y.max( 0.18 ), 1 ) ), yaw, tilt, float( 0 ) ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz ) );
		const vSurf = varying( p0 );
		const vCol = varying( iCol.rgb );
		const vMeta = varying( vec4( iCol.w, iShape.z, r2, ang ) );

		const nWorld = safeNorm( vNorm );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );
		const sp = vSurf;

		// Chloroplast internal grana spots (bridge visually into nanoscale stacked thylakoids).
		const granaDots = smoothstep( 0.06, 0.28, voronoi2( sp.xz.mul( 4.6 ).add( vec2( vMeta.y.mul( 7.0 ), 0 ) ), float( 0.72 ) ).x ).oneMinus();
		const chloroTint = mix( vCol.mul( 1.15 ), vCol.mul( 0.62 ), granaDots.mul( 0.55 ) );
		const chloroLit = transmittedShade( chloroTint, float( 0.78 ).add( granaDots.mul( 0.35 ) ), nWorld, viewDir, float( 0.85 ) );

		// Ornate glassy silica diatom frustule patterns (centric radial ribs + pennate striae & raphe).
		const isPen = smoothstep( 0.4, 0.6, vMeta.x );
		const radRibs = abs( sin( vMeta.w.mul( 12.0 ) ) );
		const pores = sin( vMeta.z.mul( 28.0 ) ).mul( 0.5 ).add( 0.5 ).mul( radRibs );
		const centricRim = smoothstep( 0.74, 0.94, vMeta.z );
		const centricShell = max( centricRim, pores.mul( 0.78 ) );

		const raphe = smoothstep( 0.0, 0.09, abs( sp.z ) ).oneMinus();
		const striae = sin( sp.x.mul( 44.0 ) ).mul( 0.5 ).add( 0.5 ).mul( smoothstep( 0.06, 0.22, abs( sp.z ) ) );
		const pennateRim = smoothstep( 0.65, 0.92, abs( sp.z ).add( abs( sp.x ).mul( 0.35 ) ) );
		const pennateShell = max( raphe, max( pennateRim, striae.mul( 0.75 ) ) );

		const silicaPattern = mix( centricShell, pennateShell, isPen );
		const plastidCore = smoothstep( 0.22, 0.68, vMeta.z ).oneMinus().mul( 0.65 );
		const diatomTint = mix( vec3( 0.86, 0.96, 0.98 ), vCol, plastidCore );
		const diatomLit = transmittedShade( diatomTint, float( 0.36 ).add( silicaPattern.mul( 0.44 ) ), nWorld, viewDir, float( 1.0 ) )
			.mul( silicaPattern.mul( 0.36 ).oneMinus() )
			.add( vec3( 0.22, 0.3, 0.32 ).mul( silicaPattern ).mul( 0.35 ) );

		// Mineral crystal growth island.
		const islandSteps = crystalSteps( vMeta.z.mul( 2.2 ), float( 4.0 ), shared.habit.y ).y;
		const mineralLit = transmittedShade( vCol, float( 0.52 ).add( islandSteps.mul( 0.25 ) ), nWorld, viewDir, float( 0.9 ) )
			.mul( islandSteps.mul( 0.34 ).oneMinus() );

		const lit = mix( mix( mineralLit, chloroLit, isLeaf ), diatomLit, isWater );
		const semDetail = mix(
			mix( islandSteps.mul( 0.85 ).add( 0.25 ), granaDots.mul( 0.75 ).add( 0.35 ), isLeaf ),
			silicaPattern.mul( 0.95 ).add( 0.2 ),
			isWater
		).clamp( 0, 1 );

		bodyMat.colorNode = applyRegime( lit, lit, nWorld, viewDir, semDetail, shared.trueColor, shared );
		bodyMat.opacityNode = shared.weight.mul( mix( float( 0.9 ), float( 0.84 ), isWater ) );

	}

	const bodyMesh = new THREE.Mesh( bodyBuf.geometry, bodyMat );
	bodyMesh.name = 'Microscope cells and diatoms';
	bodyMesh.renderOrder = - 19;
	bodyMesh.frustumCulled = false;
	bodyMesh.raycast = () => {};
	group.add( bodyMesh );

	// --- 3C. Bacteria rods & spheres (seawater), cytoplasmic granules (leaf), sub-micron crystal nuclei ---
	const SMALL_COUNT = 320;
	const smallBuf = instancedFrom( new THREE.IcosahedronGeometry( 1, 1 ), SMALL_COUNT );
	const smallMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: true, depthWrite: false } );
	{

		const iPos = attribute( 'iPos', 'vec4' ); // x, y, z, scale
		const iShape = attribute( 'iShape', 'vec4' ); // yaw, lengthRatio, phase, tile
		const iCol = attribute( 'iCol', 'vec4' ); // r, g, b, isRod

		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const tile = iShape.w.max( 0.25 );

		// Brownian jitter & gentle bacterial swimming in seawater; cytoplasmic flow in leaf.
		const t = shared.time;
		const ph = iShape.z.mul( TAU );
		const jitter = vec2(
			sin( t.mul( 2.9 ).add( ph ) ).mul( 0.045 ).add( cos( t.mul( 5.3 ).add( ph.mul( 2.1 ) ) ).mul( 0.018 ) ),
			cos( t.mul( 2.4 ).add( ph.mul( 1.7 ) ) ).mul( 0.045 ).add( sin( t.mul( 4.7 ).add( ph ) ).mul( 0.018 ) )
		).mul( isWater.add( isLeaf.mul( 0.55 ) ) );

		const relXZ = wrapCentered( iPos.xz.add( jitter ).sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.78, 0.98, edgeR ).oneMinus();

		const p0 = positionGeometry;
		// Stretch rods smoothly into bacterial bacilli; keep cocci as tidy spheres.
		const shaped = vec3( p0.x.mul( iShape.y ), p0.y.mul( 0.85 ), p0.z.mul( 0.85 ) );
		const wiggle = sin( t.mul( 4.2 ).add( ph ) ).mul( 0.35 ).mul( isWater ).mul( iCol.w );
		const yaw = iShape.x.add( wiggle );
		const rotated = rotateYXZ( shaped, yaw, sin( ph ).mul( 0.25 ), float( 0 ) );
		const sc = iPos.w.mul( tileFade );
		const yOut = rotated.y.mul( sc ).add( iPos.y ).mul( shared.flatten.oneMinus() );
		smallMat.positionNode = vec3( relXZ.x.add( rotated.x.mul( sc ) ), yOut, relXZ.y.add( rotated.z.mul( sc ) ) );

		const nLocal = safeNorm( rotateYXZ( normalGeometry, yaw, sin( ph ).mul( 0.25 ), float( 0 ) ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz ) );
		const vCol = varying( iCol.rgb );

		const nWorld = safeNorm( vNorm );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );
		const lit = transmittedShade( vCol, float( 0.58 ), nWorld, viewDir, float( 0.95 ) );

		smallMat.colorNode = applyRegime( lit, lit, nWorld, viewDir, float( 0.75 ), shared.trueColor, shared );
		smallMat.opacityNode = shared.weight.mul( 0.88 );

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

			// Pack chloroplasts into the exact 4 x 2 brick plant cells of the 16 x 16 tile,
			// plus a hero cluster near (0, 0) for the descent into nanoscale thylakoid grana.
			let idx = 0;
			// Hero chloroplast resting on the bottom track of cell (0, 0) at (0, 0).
			bPos[ 0 ] = 0; bPos[ 1 ] = 0.08; bPos[ 2 ] = 0; bPos[ 3 ] = 0.34;
			bShape[ 0 ] = 0.2; bShape[ 1 ] = 0.95; bShape[ 2 ] = 0.1; bShape[ 3 ] = 16.0;
			cTmp.copy( profile.trueColor ).multiplyScalar( 0.95 );
			bCol[ 0 ] = cTmp.r; bCol[ 1 ] = cTmp.g; bCol[ 2 ] = cTmp.b; bCol[ 3 ] = 1.0;
			idx ++;

			for ( let row = 0; row < 8 && idx < BODY_COUNT; row ++ ) {

				const shift = ( row & 1 ) * 2.0;
				const cz = ( row + 0.5 ) * 2.0 - 0.42;
				for ( let col = 0; col < 4 && idx < BODY_COUNT; col ++ ) {

					const cx = ( col + 0.5 ) * 4.0 - shift - 2.0;
					const perCell = 7;
					for ( let k = 0; k < perCell && idx < BODY_COUNT; k ++, idx ++ ) {

						bPos[ idx * 4 ] = cx;
						bPos[ idx * 4 + 1 ] = 0.05 + rand() * 0.08;
						bPos[ idx * 4 + 2 ] = cz;
						bPos[ idx * 4 + 3 ] = 0.22 + rand() * 0.14;

						bShape[ idx * 4 ] = rand() * TAU;
						bShape[ idx * 4 + 1 ] = 0.78 + rand() * 0.35;
						bShape[ idx * 4 + 2 ] = ( k + rand() * 0.45 ) / perCell;
						bShape[ idx * 4 + 3 ] = 16.0;

						cTmp.copy( profile.trueColor ).lerp( profile.accentColor, rand() * 0.25 );
						const s = 0.76 + rand() * 0.38;
						bCol[ idx * 4 ] = cTmp.r * s;
						bCol[ idx * 4 + 1 ] = cTmp.g * s;
						bCol[ idx * 4 + 2 ] = cTmp.b * s;
						bCol[ idx * 4 + 3 ] = 0.0;

					}

				}

			}

			bodyBuf.geometry.instanceCount = idx;

		} else if ( profile.isWater ) {

			// Centric wheel diatoms and pennate boat diatoms across coarse (16) and fine (4) tiles.
			for ( let i = 0; i < BODY_COUNT; i ++ ) {

				const fineTier = i >= 120;
				const tile = fineTier ? 4.0 : 16.0;
				const pennate = rand() < 0.54 ? 1 : 0;
				const x = i === 0 ? 0.35 : ( rand() - 0.5 ) * tile;
				const z = i === 0 ? - 0.25 : ( rand() - 0.5 ) * tile;
				const scale = fineTier ? 0.14 + rand() * 0.32 : 0.48 + rand() * 1.15;

				bPos[ i * 4 ] = x;
				bPos[ i * 4 + 1 ] = 0.04 + rand() * 0.24;
				bPos[ i * 4 + 2 ] = z;
				bPos[ i * 4 + 3 ] = scale;

				bShape[ i * 4 ] = rand() * TAU;
				bShape[ i * 4 + 1 ] = 0.8 + rand() * 0.35;
				bShape[ i * 4 + 2 ] = rand();
				bShape[ i * 4 + 3 ] = tile;

				// Golden-olive diatom chloroplasts inside glassy silica shells.
				if ( rand() < 0.65 ) cTmp.setRGB( 0.68 + rand() * 0.22, 0.66 + rand() * 0.22, 0.28 + rand() * 0.2 );
				else cTmp.setRGB( 0.32 + rand() * 0.24, 0.72 + rand() * 0.2, 0.64 + rand() * 0.22 );
				bCol[ i * 4 ] = cTmp.r;
				bCol[ i * 4 + 1 ] = cTmp.g;
				bCol[ i * 4 + 2 ] = cTmp.b;
				bCol[ i * 4 + 3 ] = pennate;

			}

			bodyBuf.geometry.instanceCount = BODY_COUNT;

		} else {

			// Stepped crystal growth islands & micro-inclusions across two tiles.
			for ( let i = 0; i < BODY_COUNT; i ++ ) {

				const fineTier = i >= 110;
				const tile = fineTier ? 4.0 : 16.0;
				const x = ( rand() - 0.5 ) * tile;
				const z = ( rand() - 0.5 ) * tile;
				const scale = fineTier ? 0.08 + rand() * 0.26 : 0.42 + rand() * 1.35;

				bPos[ i * 4 ] = x;
				bPos[ i * 4 + 1 ] = 0.02 + rand() * 0.09;
				bPos[ i * 4 + 2 ] = z;
				bPos[ i * 4 + 3 ] = scale;

				// Crystal growth islands share the lattice orientation rather than random spin.
				const orient = profile.spec.symmetry > 0 ? Math.floor( rand() * profile.spec.symmetry ) * ( TAU / profile.spec.symmetry ) : rand() * TAU;
				bShape[ i * 4 ] = orient;
				bShape[ i * 4 + 1 ] = 0.5 + rand() * 0.5;
				bShape[ i * 4 + 2 ] = rand();
				bShape[ i * 4 + 3 ] = tile;

				cTmp.copy( profile.trueColor ).lerp( profile.accentColor, rand() * 0.5 );
				const s = 0.8 + rand() * 0.35;
				bCol[ i * 4 ] = cTmp.r * s;
				bCol[ i * 4 + 1 ] = cTmp.g * s;
				bCol[ i * 4 + 2 ] = cTmp.b * s;
				bCol[ i * 4 + 3 ] = 0.0;

			}

			bodyBuf.geometry.instanceCount = BODY_COUNT;

		}

		bodyBuf.posAttr.needsUpdate = true;
		bodyBuf.shapeAttr.needsUpdate = true;
		bodyBuf.colAttr.needsUpdate = true;

		// Populate fine sub-10 um bodies: bacteria rods & spheres in seawater,
		// streaming organelles in leaf, and micro-crystallites in minerals.
		const sPos = smallBuf.pos, sShape = smallBuf.shape, sCol = smallBuf.col;
		for ( let i = 0; i < SMALL_COUNT; i ++ ) {

			const ultraFine = i >= 180;
			const tile = ultraFine ? 0.5 : 4.0;
			const x = ( rand() - 0.5 ) * tile;
			const z = ( rand() - 0.5 ) * tile;
			const isRod = profile.isWater ? ( rand() < 0.55 ? 1 : 0 ) : ( rand() < 0.28 ? 1 : 0 );
			let scale = ultraFine ? 0.012 + rand() * 0.028 : 0.045 + rand() * 0.085;
			if ( profile.isWater ) scale *= 1.1;

			sPos[ i * 4 ] = x;
			sPos[ i * 4 + 1 ] = 0.03 + rand() * 0.14;
			sPos[ i * 4 + 2 ] = z;
			sPos[ i * 4 + 3 ] = scale;

			sShape[ i * 4 ] = rand() * TAU;
			sShape[ i * 4 + 1 ] = isRod ? 2.4 + rand() * 1.4 : 0.92 + rand() * 0.24;
			sShape[ i * 4 + 2 ] = rand();
			sShape[ i * 4 + 3 ] = tile;

			if ( profile.isWater ) {

				cTmp.setRGB( 0.56 + rand() * 0.26, 0.72 + rand() * 0.2, 0.7 + rand() * 0.22 );

			} else if ( profile.isLeaf ) {

				cTmp.copy( profile.trueColor ).lerp( profile.accentColor, 0.35 + rand() * 0.4 );

			} else {

				cTmp.copy( profile.trueColor ).lerp( profile.accentColor, rand() * 0.6 );

			}

			sCol[ i * 4 ] = cTmp.r;
			sCol[ i * 4 + 1 ] = cTmp.g;
			sCol[ i * 4 + 2 ] = cTmp.b;
			sCol[ i * 4 + 3 ] = isRod;

		}

		smallBuf.posAttr.needsUpdate = true;
		smallBuf.shapeAttr.needsUpdate = true;
		smallBuf.colAttr.needsUpdate = true;
		smallBuf.geometry.instanceCount = SMALL_COUNT;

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

			applyFrameUniforms( shared, frame, bounds.top, bounds.bottom );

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
// Scanning electron microscope look: dark background, bright secondary-electron edges.
// =============================================================================

function createNanoscaleLayer() {

	const group = new THREE.Group();
	group.name = 'Micro nanoscale';
	const shared = createSharedUniforms();
	const bounds = { ...DEFAULT_STEPS.nanoscale };

	// Dedicated SEM dark-field shading so nanoscale looks like an electron micrograph
	// even at its top overlap while respecting frame.colour keep / grey / labels.
	const semShade = ( nWorld, viewDir, edgeBoost, cavity, tint ) => {

		const ndv = abs( nWorld.dot( viewDir ) ).clamp( 0, 1 );
		const rim = safePow( ndv.oneMinus(), 1.65 );
		const detector = nWorld.dot( vec3( - 0.56, 0.72, 0.4 ) ).mul( 0.5 ).add( 0.5 );
		const val = float( 0.028 )
			.add( detector.mul( 0.24 ).mul( cavity ) )
			.add( rim.mul( 0.92 ).mul( edgeBoost.mul( 0.55 ).add( 0.45 ) ) )
			.add( edgeBoost.mul( 0.34 ) );
		const semMono = vec3( val );

		// Subtle optical tail while draining out of blue light at the top of nanoscale.
		const drained = tint.mul( val.mul( 1.25 ) ).mul( shared.keep );
		const keepPeak = max( shared.keep.x, max( shared.keep.y, shared.keep.z ) );
		const optical = mix( semMono, drained, smoothstep( 0.0, 0.45, keepPeak ).mul( shared.grey.oneMinus() ) );
		const afterGrey = mix( optical, semMono, shared.grey );
		const labeled = mix( semMono, semMono.mul( tint ).mul( 1.55 ), 0.62 );
		return mix( afterGrey, labeled, shared.labels );

	};

	// --- 4A. Nanoscale substrate (atomic crystal steps / chloroplast stroma lamellae / liquid bulk) ---
	const nanoGeo = skirtPlaneGeometry( 96, 14, 170, 3.6 );
	const nanoMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: false, depthWrite: false } );
	{

		const p = positionGeometry.xz.add( shared.pan );
		const seedZ = shared.extras.w;
		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;

		const cf = crystalField( p.mul( 0.85 ), shared.habit.x, seedZ );
		const steps = crystalSteps( cf, float( 10.0 ), shared.habit.y.max( 0.45 ) );
		const yOut = mix( steps.x.mul( 0.16 ), float( 0.0 ), max( isLeaf, isWater ) ).mul( shared.flatten.oneMinus() );
		nanoMat.positionNode = vec3( positionGeometry.x, yOut, positionGeometry.z );

		const vCoord = varying( p );
		const fp = vCoord;

		// Minerals: sharp multi-scale crystal step edges + emerging atomic rows near 5 nm.
		const coarseSteps = crystalSteps( crystalField( fp.mul( 0.85 ), shared.habit.x, seedZ ), float( 10.0 ), shared.habit.y.max( 0.45 ) );
		const fineSteps = crystalSteps( crystalField( fp.mul( 4.8 ), shared.habit.x, seedZ.add( 5.4 ) ), float( 8.0 ), shared.habit.y.max( 0.55 ) );
		const rowPhase = fp.x.mul( 64.0 ).add( fp.y.mul( 37.0 ).mul( smoothstep( 4.5, 5.5, shared.habit.x ) ) );
		const atomicRows = sin( rowPhase ).mul( 0.5 ).add( 0.5 ).mul( smoothstep( 0.55, 0.98, shared.reveal ) ).mul( 0.28 );
		const mineralEdge = max( coarseSteps.y, fineSteps.y.mul( 0.78 ) ).add( atomicRows );

		// Leaf: dark chloroplast stroma floor with bright-rimmed bridging stroma lamellae membranes.
		const lamWave = sin( fp.x.mul( 1.35 ).add( fbm2( fp.mul( 0.65 ), seedZ ).mul( 1.8 ) ) );
		const lamRibbon = smoothstep( 0.02, 0.34, abs( lamWave ) ).oneMinus();
		const lamRim = smoothstep( 0.0, 0.08, abs( abs( lamWave ).sub( 0.28 ) ) ).oneMinus();
		const stromaStipple = smoothstep( 0.32, 0.82, fbm2( fp.mul( 16.0 ), seedZ.add( 2.1 ) ) ).mul( 0.22 );
		const leafEdge = max( lamRim.mul( 0.9 ), lamRibbon.mul( 0.22 ).add( stromaStipple ) );

		// Seawater: fast thermally jostling density ripples in liquid bulk.
		const t = shared.time;
		const thermA = fbm2( fp.mul( 2.6 ).add( vec2( t.mul( 0.95 ), t.mul( - 0.72 ) ) ), seedZ.add( t.mul( 0.45 ) ) );
		const thermB = voronoi2( fp.mul( 6.4 ).sub( vec2( t.mul( 0.65 ), t.mul( 0.88 ) ) ), float( 0.92 ) );
		const waterEdge = smoothstep( 0.02, 0.22, thermB.y ).oneMinus().mul( 0.55 ).add( thermA.mul( 0.5 ).add( 0.5 ).mul( 0.28 ) );

		const eps = float( 0.02 );
		const nx = crystalField( fp.add( vec2( eps, 0 ) ).mul( 0.85 ), shared.habit.x, seedZ )
			.sub( crystalField( fp.sub( vec2( eps, 0 ) ).mul( 0.85 ), shared.habit.x, seedZ ) );
		const nz = crystalField( fp.add( vec2( 0, eps ) ).mul( 0.85 ), shared.habit.x, seedZ )
			.sub( crystalField( fp.sub( vec2( 0, eps ) ).mul( 0.85 ), shared.habit.x, seedZ ) );
		const nMineral = safeNorm( vec3( nx.negate().mul( mineralEdge.mul( 4.5 ).add( 0.4 ) ), float( 1.0 ), nz.negate().mul( mineralEdge.mul( 4.5 ).add( 0.4 ) ) ) );
		const nLeaf = safeNorm( vec3( lamRim.mul( 1.2 ), float( 1.0 ), lamRibbon.mul( 0.45 ) ) );
		const nWater = safeNorm( vec3( thermA.mul( 0.85 ), float( 1.0 ), thermB.x.sub( 0.4 ).mul( 0.85 ) ) );

		const nLocal = mix( mix( nMineral, nLeaf, isLeaf ), nWater, isWater );
		const nWorld = safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );

		const edgeBoost = mix( mix( mineralEdge, leafEdge, isLeaf ), waterEdge, isWater ).clamp( 0, 1 );
		const cavity = mix( mix( coarseSteps.x.mul( 0.6 ).add( 0.35 ), lamRibbon.mul( 0.45 ).add( 0.2 ), isLeaf ), float( 0.45 ), isWater );
		const grainNoise = hash21( floor( screenUV.mul( 920.0 ) ) ).sub( 0.5 ).mul( 0.035 );

		nanoMat.colorNode = semShade( nWorld, viewDir, edgeBoost, cavity, shared.trueColor ).add( vec3( grainNoise ) ).max( 0 );
		nanoMat.opacityNode = shared.weight;

	}

	const nanoMesh = new THREE.Mesh( nanoGeo, nanoMat );
	nanoMesh.name = 'Nanoscale substrate';
	nanoMesh.renderOrder = - 10;
	nanoMesh.frustumCulled = false;
	nanoMesh.raycast = () => {};
	group.add( nanoMesh );

	// --- 4B. Thylakoid coin stacks (leaf), stepped crystal nano-terraces (minerals), jostling fluid clusters (seawater) ---
	const FEAT_COUNT = 480;
	const featBuf = instancedFrom( new THREE.SphereGeometry( 1, 16, 12 ), FEAT_COUNT );
	const featMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: true, depthWrite: true } );
	{

		const iPos = attribute( 'iPos', 'vec4' ); // x, y, z, scale
		const iShape = attribute( 'iShape', 'vec4' ); // yaw, tiltX, tiltZ, tile
		const iCol = attribute( 'iCol', 'vec4' ); // aspectY, phase, hydratedIon, tier

		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const tile = iShape.w.max( 0.5 );

		// Liquid water clusters jostle ceaselessly in 3D with multi-frequency thermal agitation.
		const t = shared.time;
		const ph = iCol.y.mul( TAU );
		const jSpeed = mix( float( 1.9 ), float( 3.4 ), iCol.w );
		const jAmp = mix( float( 0.22 ), float( 0.075 ), iCol.w ).mul( isWater );
		const jostle = vec3(
			sin( t.mul( jSpeed ).add( ph ) ).add( cos( t.mul( jSpeed.mul( 1.73 ) ).add( ph.mul( 2.3 ) ) ).mul( 0.45 ) ),
			cos( t.mul( jSpeed.mul( 1.29 ) ).add( ph.mul( 1.4 ) ) ).mul( 0.6 ),
			cos( t.mul( jSpeed.mul( 0.91 ) ).add( ph.mul( 3.1 ) ) ).add( sin( t.mul( jSpeed.mul( 1.51 ) ).sub( ph ) ).mul( 0.45 ) )
		).mul( jAmp );

		const relXZ = wrapCentered( iPos.xz.add( jostle.xz ).sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.78, 0.98, edgeR ).oneMinus();

		const p0 = positionGeometry;
		const ang = p0.z.atan( p0.x.add( 0.000001 ) );

		// Leaf: coin-like bevelled thylakoid membrane discs stacked into tilted grana columns.
		const coinY = sign( p0.y ).mul( safePow( abs( p0.y ), 0.36 ) ).mul( 0.16 );
		const thylakoidPos = vec3( p0.x, coinY, p0.z );

		// Minerals: flat-topped crystal step blocks shaped to crystal symmetry.
		const hexOutline = float( 0.866 ).div( cos( abs( fract( ang.div( TAU / 6.0 ).add( 0.5 ) ).sub( 0.5 ) ).mul( TAU / 6.0 ) ).max( 0.45 ) ).clamp( 0.78, 1.12 );
		const isHex = smoothstep( 4.5, 5.5, shared.habit.x );
		const isBox = smoothstep( 2.8, 3.6, shared.habit.x ).mul( isHex.oneMinus() );
		const boxXZ = vec2( sign( p0.x ).mul( safePow( abs( p0.x ), 0.36 ) ), sign( p0.z ).mul( safePow( abs( p0.z ), 0.36 ) ) );
		const minXZ = mix( mix( p0.xz, boxXZ, isBox ), p0.xz.mul( hexOutline ), isHex );
		const stepBlockY = sign( p0.y ).mul( safePow( abs( p0.y ), 0.32 ) ).mul( iCol.x );
		const mineralPos = vec3( minXZ.x, stepBlockY, minXZ.y );

		// Seawater: softly deforming globular thermal clusters & tighter ion hydration shells.
		const squash = sin( t.mul( 3.8 ).add( ph ) ).mul( 0.12 ).add( 1.0 );
		const waterPos = vec3( p0.x.mul( squash ), p0.y.div( squash ), p0.z.mul( squash ) );

		const shaped = mix( mix( mineralPos, thylakoidPos, isLeaf ), waterPos, isWater );
		const rotated = rotateYXZ( shaped, iShape.x, iShape.y, iShape.z );
		const sc = iPos.w.mul( tileFade );
		// Sink gently below origin as molecule fades in around s = -8.3 so 3D atoms sit unobstructed.
		const sink = shared.flatten.mul( 0.06 );
		const yOut = rotated.y.mul( sc ).add( iPos.y ).add( jostle.y ).mul( shared.flatten.oneMinus() ).sub( sink );
		featMat.positionNode = vec3( relXZ.x.add( rotated.x.mul( sc ) ), yOut, relXZ.y.add( rotated.z.mul( sc ) ) );

		const invY = mix( iCol.x.max( 0.14 ), float( 0.18 ), isLeaf );
		const nShaped = safeNorm( vec3( normalGeometry.x, normalGeometry.y.div( mix( invY, float( 1.0 ), isWater ) ), normalGeometry.z ) );
		const nLocal = safeNorm( rotateYXZ( nShaped, iShape.x, iShape.y, iShape.z ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz ) );
		const vSurf = varying( p0 );
		const vMeta = varying( vec4( iCol.y, iCol.z, iCol.w, 0 ) );

		const nWorld = safeNorm( vNorm );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );
		// Bright secondary-electron rim around the coin edge of every thylakoid and step block.
		const coinRim = smoothstep( 0.45, 0.92, sqrt( vSurf.x.mul( vSurf.x ).add( vSurf.z.mul( vSurf.z ) ) ) );
		const microBump = mx_noise_float( vSurf.mul( 9.0 ).add( vec3( vMeta.x.mul( 13.0 ), 0, shared.extras.w ) ) ).mul( 0.25 ).add( 0.5 );
		const edgeBoost = mix(
			mix( coinRim.mul( 0.72 ).add( microBump.mul( 0.25 ) ), coinRim.mul( 0.92 ).add( microBump.mul( 0.18 ) ), isLeaf ),
			vMeta.y.mul( 0.45 ).add( 0.35 ),
			isWater
		).clamp( 0, 1 );
		const labelTint = mix( shared.trueColor, shared.accentColor, vMeta.y.mul( 0.65 ) );

		featMat.colorNode = semShade( nWorld, viewDir, edgeBoost, float( 0.75 ), labelTint );
		featMat.opacityNode = shared.weight.mul( mix( float( 1.0 ), float( 0.78 ), isWater ) );

	}

	const featMesh = new THREE.Mesh( featBuf.geometry, featMat );
	featMesh.name = 'Nanoscale structures';
	featMesh.renderOrder = - 9;
	featMesh.frustumCulled = false;
	featMesh.raycast = () => {};
	group.add( featMesh );

	// --- 4C. Sub-20 nm fine detail: photosystem membrane complexes, water-cluster glints, step adatoms ---
	const FINE_COUNT = 360;
	const fineBuf = instancedFrom( new THREE.IcosahedronGeometry( 1, 1 ), FINE_COUNT );
	const fineMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: true, depthWrite: false } );
	{

		const iPos = attribute( 'iPos', 'vec4' ); // x, y, z, scale
		const iShape = attribute( 'iShape', 'vec4' ); // yaw, phase, speed, tile
		const iCol = attribute( 'iCol', 'vec4' ); // brightness, ionFlag, 0, 0

		const isWater = shared.mode.y;
		const tile = iShape.w.max( 0.25 );
		const t = shared.time;
		const ph = iShape.y.mul( TAU );
		const buzz = vec3(
			sin( t.mul( iShape.z ).add( ph ) ),
			cos( t.mul( iShape.z.mul( 1.37 ) ).add( ph.mul( 1.9 ) ) ).mul( 0.5 ),
			cos( t.mul( iShape.z.mul( 0.83 ) ).add( ph.mul( 2.7 ) ) )
		).mul( iPos.w.mul( 1.45 ) ).mul( isWater );

		const relXZ = wrapCentered( iPos.xz.add( buzz.xz ).sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.78, 0.98, edgeR ).oneMinus();

		const sc = iPos.w.mul( tileFade );
		const rotated = rotateYXZ( positionGeometry, iShape.x, float( 0 ), float( 0 ) );
		const yOut = rotated.y.mul( sc ).add( iPos.y ).add( buzz.y ).mul( shared.flatten.oneMinus() ).sub( shared.flatten.mul( 0.06 ) );
		fineMat.positionNode = vec3( relXZ.x.add( rotated.x.mul( sc ) ), yOut, relXZ.y.add( rotated.z.mul( sc ) ) );

		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( rotateYXZ( normalGeometry, iShape.x, float( 0 ), float( 0 ) ), 0 ) ).xyz ) );
		const vMeta = varying( iCol.xy );

		const nWorld = safeNorm( vNorm );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );
		const labelTint = mix( shared.trueColor, shared.accentColor, vMeta.y.mul( 0.7 ) );
		fineMat.colorNode = semShade( nWorld, viewDir, vMeta.x, float( 0.85 ), labelTint );
		fineMat.opacityNode = shared.weight.mul( mix( float( 0.9 ), float( 0.72 ), isWater ) );

	}

	const fineMesh = new THREE.Mesh( fineBuf.geometry, fineMat );
	fineMesh.name = 'Nanoscale fine detail';
	fineMesh.renderOrder = - 9;
	fineMesh.frustumCulled = false;
	fineMesh.raycast = () => {};
	group.add( fineMesh );

	function setSite( site, plan ) {

		const b = stepBounds( plan, 'nanoscale' );
		bounds.top = b.top;
		bounds.bottom = b.bottom;
		const profile = materialProfile( site, plan );
		applySiteUniforms( shared, profile );

		const rand = seeded( profile.seed ^ 0x27d4eb2d );
		const fPos = featBuf.pos, fShape = featBuf.shape, fCol = featBuf.col;

		if ( profile.isLeaf ) {

			// Tilted coin stacks of chloroplast thylakoid membranes (grana), angled so
			// the stacked coin rims stand out crisply even when viewed from straight above.
			let idx = 0;
			const stacks = 34;
			for ( let s = 0; s < stacks && idx < FEAT_COUNT; s ++ ) {

				const fineStack = s >= 24;
				const tile = fineStack ? 4.0 : 16.0;
				const coins = fineStack ? 10 : 14;
				// Place stack 0 right next to (0, 0) so its stacked coins sweep across centre frame.
				const cx = s === 0 ? 0.55 : s === 24 ? - 0.18 : ( rand() - 0.5 ) * tile;
				const cz = s === 0 ? 0.32 : s === 24 ? - 0.12 : ( rand() - 0.5 ) * tile;
				const radius = fineStack ? 0.36 + rand() * 0.24 : 1.15 + rand() * 0.85;
				const tiltX = ( 0.45 + rand() * 0.48 ) * ( rand() < 0.5 ? 1 : - 1 );
				const tiltZ = ( 0.3 + rand() * 0.4 ) * ( rand() < 0.5 ? 1 : - 1 );
				const yaw = rand() * TAU;
				// Exact rotated +Y axis from rotateYXZ so coins stack flush along their shared normal.
				const cy = Math.cos( yaw ), syaw = Math.sin( yaw );
				const cp = Math.cos( tiltX ), sp = Math.sin( tiltX );
				const cr = Math.cos( tiltZ ), sr = Math.sin( tiltZ );
				const step = radius * 0.29;
				const sx = ( - sr * cy + cr * sp * syaw ) * step;
				const sy = ( cr * cp ) * step;
				const sz = ( cr * sp * cy + sr * syaw ) * step;

				for ( let c = 0; c < coins && idx < FEAT_COUNT; c ++, idx ++ ) {

					const k = c - coins * 0.35;
					fPos[ idx * 4 ] = cx + sx * k;
					fPos[ idx * 4 + 1 ] = Math.max( 0.02, 0.08 + sy * c );
					fPos[ idx * 4 + 2 ] = cz + sz * k;
					fPos[ idx * 4 + 3 ] = radius * ( 0.94 + rand() * 0.1 );

					fShape[ idx * 4 ] = yaw;
					fShape[ idx * 4 + 1 ] = tiltX;
					fShape[ idx * 4 + 2 ] = tiltZ;
					fShape[ idx * 4 + 3 ] = tile;

					fCol[ idx * 4 ] = 0.16;
					fCol[ idx * 4 + 1 ] = rand();
					fCol[ idx * 4 + 2 ] = 0;
					fCol[ idx * 4 + 3 ] = fineStack ? 1 : 0;

				}

			}

			featBuf.geometry.instanceCount = idx;

		} else if ( profile.isWater ) {

			// Ceaselessly jostling 3D bulk of liquid water clusters + hydrated salt ions.
			for ( let i = 0; i < FEAT_COUNT; i ++ ) {

				const fineTier = i >= 220;
				const tile = fineTier ? 2.0 : 16.0;
				const x = ( rand() - 0.5 ) * tile;
				const z = ( rand() - 0.5 ) * tile;
				const y = ( rand() - 0.35 ) * ( fineTier ? 0.55 : 2.1 );
				const ion = profile.salt > 0.05 && rand() < 0.14 * profile.salt ? 1 : 0;
				const scale = ( fineTier ? 0.045 + rand() * 0.085 : 0.28 + rand() * 0.58 ) * ( ion ? 1.35 : 1.0 );

				fPos[ i * 4 ] = x;
				fPos[ i * 4 + 1 ] = y;
				fPos[ i * 4 + 2 ] = z;
				fPos[ i * 4 + 3 ] = scale;

				fShape[ i * 4 ] = rand() * TAU;
				fShape[ i * 4 + 1 ] = ( rand() - 0.5 ) * 0.6;
				fShape[ i * 4 + 2 ] = ( rand() - 0.5 ) * 0.6;
				fShape[ i * 4 + 3 ] = tile;

				fCol[ i * 4 ] = 1.0;
				fCol[ i * 4 + 1 ] = rand();
				fCol[ i * 4 + 2 ] = ion;
				fCol[ i * 4 + 3 ] = fineTier ? 1 : 0;

			}

			featBuf.geometry.instanceCount = FEAT_COUNT;

		} else {

			// Stepped nanoscale crystal terraces, growth pyramids & cleaved nanosteps.
			let idx = 0;
			const mounds = 68;
			for ( let m = 0; m < mounds && idx < FEAT_COUNT; m ++ ) {

				const fineMound = m >= 38;
				const tile = fineMound ? 2.0 : 16.0;
				const layers = fineMound ? 6 : 8;
				const cx = m === 0 ? 0.35 : m === 38 ? - 0.08 : ( rand() - 0.5 ) * tile;
				const cz = m === 0 ? 0.22 : m === 38 ? 0.06 : ( rand() - 0.5 ) * tile;
				const baseR = fineMound ? 0.16 + rand() * 0.34 : 0.72 + rand() * 1.9;
				const orient = profile.spec.symmetry > 0 ? Math.floor( rand() * profile.spec.symmetry ) * ( TAU / profile.spec.symmetry ) : rand() * TAU;

				for ( let l = 0; l < layers && idx < FEAT_COUNT; l ++, idx ++ ) {

					const shrink = 1 - ( l / layers ) * 0.78;
					const r = baseR * shrink;
					const h = baseR * ( 0.07 + 0.04 * ( 1 - profile.spec.cleavage ) );
					fPos[ idx * 4 ] = cx + ( rand() - 0.5 ) * baseR * 0.12 * l;
					fPos[ idx * 4 + 1 ] = 0.02 + l * h * 0.95;
					fPos[ idx * 4 + 2 ] = cz + ( rand() - 0.5 ) * baseR * 0.12 * l;
					fPos[ idx * 4 + 3 ] = r;

					fShape[ idx * 4 ] = orient;
					fShape[ idx * 4 + 1 ] = ( rand() - 0.5 ) * 0.06 * ( 1 - profile.spec.cleavage );
					fShape[ idx * 4 + 2 ] = ( rand() - 0.5 ) * 0.06 * ( 1 - profile.spec.cleavage );
					fShape[ idx * 4 + 3 ] = tile;

					fCol[ idx * 4 ] = 0.14 + ( 1 - profile.spec.cleavage ) * 0.14;
					fCol[ idx * 4 + 1 ] = rand();
					fCol[ idx * 4 + 2 ] = 0;
					fCol[ idx * 4 + 3 ] = fineMound ? 1 : 0;

				}

			}

			featBuf.geometry.instanceCount = idx;

		}

		featBuf.posAttr.needsUpdate = true;
		featBuf.shapeAttr.needsUpdate = true;
		featBuf.colAttr.needsUpdate = true;

		// Populate fine sub-20 nm details: photosystem complexes on leaf membranes,
		// ultra-fine jostling water clusters & ions, or crystal step-edge adatoms.
		const nPos = fineBuf.pos, nShape = fineBuf.shape, nCol = fineBuf.col;
		for ( let i = 0; i < FINE_COUNT; i ++ ) {

			const tight = i >= 180;
			const tile = tight ? 0.5 : 2.0;
			const x = ( rand() - 0.5 ) * tile;
			const z = ( rand() - 0.5 ) * tile;
			const scale = tight ? 0.008 + rand() * 0.018 : 0.025 + rand() * 0.055;
			const y = profile.isWater ? ( rand() - 0.4 ) * ( tight ? 0.22 : 0.65 ) : 0.02 + rand() * ( tight ? 0.06 : 0.18 );

			nPos[ i * 4 ] = x;
			nPos[ i * 4 + 1 ] = y;
			nPos[ i * 4 + 2 ] = z;
			nPos[ i * 4 + 3 ] = scale;

			nShape[ i * 4 ] = rand() * TAU;
			nShape[ i * 4 + 1 ] = rand();
			nShape[ i * 4 + 2 ] = 2.6 + rand() * 3.2;
			nShape[ i * 4 + 3 ] = tile;

			const ion = profile.isWater && profile.salt > 0.05 && rand() < 0.15 * profile.salt ? 1 : 0;
			nCol[ i * 4 ] = 0.45 + rand() * 0.5;
			nCol[ i * 4 + 1 ] = ion;
			nCol[ i * 4 + 2 ] = 0;
			nCol[ i * 4 + 3 ] = 0;

		}

		fineBuf.posAttr.needsUpdate = true;
		fineBuf.shapeAttr.needsUpdate = true;
		fineBuf.colAttr.needsUpdate = true;
		fineBuf.geometry.instanceCount = FINE_COUNT;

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

			applyFrameUniforms( shared, frame, bounds.top, bounds.bottom );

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
