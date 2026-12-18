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
	Fn, abs, attribute, cameraPosition, cos, float, floor, fract, max, min, mix,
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
	leaf: { accent: '#a2d458', symmetry: 0, cleavage: 0.0, specular: 0.28, translucency: 0.86, metallic: 0.0, kind: 'leaf' }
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
		isCubic: id === 'halite' || id === 'iron' ? 1 : 0,
		isFeldspar: id === 'feldspar' ? 1 : 0,
		isHematite: id === 'hematite' ? 1 : 0,
		isGraphite: id === 'graphite' ? 1 : 0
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

	const warp = fbm2( q.mul( 0.35 ), seedPhase.add( 4.2 ) ).mul( 0.24 );
	const cHex = hex.mul( 0.38 ).add( warp );
	const cBox = box.mul( 0.42 ).add( warp.mul( 0.5 ) );
	const cOrtho = ortho.mul( 0.36 ).add( warp.mul( 0.75 ) );

	return organic.mul( isHex.add( isBox ).add( isOrtho ).clamp( 0, 1 ).oneMinus() )
		.add( cHex.mul( isHex ) )
		.add( cBox.mul( isBox ) )
		.add( cOrtho.mul( isOrtho ) );

};

// Shared colour regime pipeline applied to optical layers (surface, grain, microscope):
// macro depth of field -> per-channel wavelength drain -> calibrated SEM greyscale -> labels.
// flatFloor suppresses the view-angle grazing rim on flat ground/slide planes so they
// stay dark near-black in SEM mode instead of brightening toward the top of the frame.
function applyRegime( litColour, blurColour, nWorld, viewDir, semDetail, labelTint, shared, flatFloor = false ) {

	const camDist = cameraPosition.length().max( 0.001 );
	const fragDist = cameraPosition.sub( positionWorld ).length();
	const depthErr = abs( fragDist.sub( camDist ) ).div( camDist.mul( 0.56 ).max( 0.001 ) );
	const edgeDist = screenUV.sub( 0.5 ).length();
	const defocus = depthErr.add( smoothstep( 0.28, 0.72, edgeDist ).mul( 0.55 ) );
	const blur = shared.dof.mul( smoothstep( 0.18, 0.96, defocus ) ).clamp( 0, 1 );
	const vignette = blur.mul( smoothstep( 0.34, 0.8, edgeDist ) ).mul( 0.12 ).oneMinus();
	const opticalBase = mix( litColour, blurColour, blur.mul( 0.62 ) ).mul( vignette );

	// Visible channels fail red first, then green, then blue; keep = [1, 1, 1] keeps full true colour.
	const drained = opticalBase.mul( shared.keep );
	const keepPeak = max( shared.keep.x, max( shared.keep.y, shared.keep.z ) );

	// Calibrated linear-space SEM look: near-black void, mid-grey surfaces, bright narrow rims on edges.
	const ndv = abs( nWorld.dot( viewDir ) ).clamp( 0, 1 );
	const rim = flatFloor ? float( 0.0 ) : safePow( ndv.oneMinus(), 3.2 );
	const detDir = safeNorm( vec3( - 0.58, 0.68, 0.44 ) );
	const detector = max( nWorld.dot( detDir ), 0.0 );
	const lum = opticalBase.dot( vec3( 0.2126, 0.7152, 0.0722 ) ).clamp( 0, 1.2 );
	const semVal = flatFloor
		? float( 0.007 )
			.add( lum.mul( 0.045 ) )
			.add( semDetail.mul( 0.44 ) )
			.clamp( 0.005, 0.82 )
		: float( 0.018 )
			.add( detector.mul( 0.12 ).mul( lum.mul( 0.45 ).add( 0.55 ) ) )
			.add( rim.mul( 0.76 ) )
			.add( semDetail.mul( 0.22 ).mul( rim.mul( 0.65 ).add( 0.35 ) ) )
			.clamp( 0.006, 0.94 );
	const semCol = vec3( semVal );

	// Once all visible channels drain to zero, stay at full SEM brightness until label colours enter.
	const monoMix = max( shared.grey, smoothstep( 0.0, 0.14, keepPeak ).oneMinus() );
	const afterGrey = mix( drained, semCol, monoMix );
	const labeled = mix( semCol, semCol.mul( labelTint ).mul( 1.6 ), 0.65 );
	return mix( afterGrey, labeled, shared.labels );

}

// Sunlit shading used by surface and grain layers, with gentle fill for low sun or night.
function sunShade( albedo, accent, nWorld, viewDir, sunDir, sunColor, specStrength, metallic, translucency ) {

	const ndl = max( nWorld.dot( sunDir ), 0.0 );
	const sunUp = smoothstep( - 0.08, 0.22, sunDir.y );
	const hemi = nWorld.y.mul( 0.5 ).add( 0.5 );
	const worklight = max( nWorld.dot( viewDir ), 0.0 ).mul( sunUp.oneMinus() ).mul( 0.24 );
	const ambient = mix( vec3( 0.15, 0.16, 0.18 ), vec3( 0.36, 0.39, 0.44 ), hemi )
		.mul( sunUp.mul( 0.65 ).add( 0.35 ) )
		.add( vec3( worklight ) );

	const direct = sunColor.mul( ndl.mul( 0.98 ).mul( sunUp.mul( 0.88 ).add( 0.12 ) ) );
	const halfVec = safeNorm( sunDir.add( viewDir ) );
	const ndh = max( nWorld.dot( halfVec ), 0.0 );
	const shininess = mix( float( 18 ), float( 92 ), specStrength );
	const specTerm = safePow( ndh, shininess ).mul( specStrength ).mul( 0.68 ).mul( sunUp.mul( 0.85 ).add( 0.15 ) );
	const specTint = mix( vec3( 1.0 ), accent, metallic.mul( 0.75 ) );

	// Soft backlit/subsurface warmth for translucent grains, ice, water and leaves.
	const wrapLight = max( nWorld.dot( sunDir ).add( 0.45 ), 0.0 ).div( 1.45 );
	const ndv = max( nWorld.dot( viewDir ), 0.0 );
	const rimTrans = safePow( ndv.oneMinus(), 2.2 ).mul( translucency ).mul( wrapLight ).mul( 0.3 );
	const sss = accent.mul( sunColor ).mul( rimTrans );

	const diffuse = albedo.mul( float( 1.0 ).sub( metallic.mul( 0.42 ) ) ).mul( direct.add( ambient ) );
	const fresnel = safePow( ndv.oneMinus(), 4.0 ).mul( specStrength ).mul( 0.24 );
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

function applyFrameUniforms( shared, frame, top, bottom, flattenLead = 0.35 ) {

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
	// Compress outgoing 3D relief smoothly before the next deeper layer starts fading in
	// so shallower meshes never protrude into the camera lens or depth-occlude the handoff.
	shared.flatten.value = THREE.MathUtils.smoothstep( bottom + FADE + flattenLead - s, 0, FADE * 1.15 );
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

	// Animated seawater ripple field shared across slab, foam tufts and surface normals.
	const waterWave = ( p, t ) => {

		const w1 = sin( p.dot( vec2( 1.9, 0.85 ) ).sub( t.mul( 2.2 ) ) ).mul( 0.45 );
		const w2 = sin( p.dot( vec2( - 1.3, 2.35 ) ).sub( t.mul( 2.8 ) ) ).mul( 0.32 );
		const w3 = sin( p.dot( vec2( 3.7, - 2.9 ) ).add( t.mul( 3.6 ) ) ).mul( 0.16 );
		const w4 = sin( p.dot( vec2( - 5.4, - 4.1 ) ).sub( t.mul( 4.9 ) ) ).mul( 0.08 );
		return w1.add( w2 ).add( w3 ).add( w4 );

	};

	// Exact ground elevation shared by the slab, scatter pebbles/leaves and standing grass
	// blades so every object sits firmly on the ground and never floats above it.
	const surfaceRelief = ( worldXZ, localRadius ) => {

		const seedZ = shared.extras.w;
		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const isIce = shared.mode.z;
		const isGlass = shared.mode.w;

		const landBump = fbm2( worldXZ.mul( 0.16 ), seedZ ).mul( 0.075 )
			.add( fbm2( worldXZ.mul( 0.72 ), seedZ.add( 5.1 ) ).mul( 0.018 ) );
		const drift = fbm2( vec2( worldXZ.x.mul( 0.14 ), worldXZ.y.mul( 0.34 ) ), seedZ ).mul( 0.09 );
		const waveH = waterWave( worldXZ.mul( 0.65 ), shared.time ).mul( 0.065 );
		const glassPlate = voronoi2( worldXZ.mul( 0.44 ), float( 0.82 ) );
		const glassH = smoothstep( 0.0, 0.16, glassPlate.y ).mul( 0.065 ).add( fbm2( worldXZ.mul( 0.38 ), seedZ ).mul( 0.025 ) );

		const raw = mix(
			mix(
				mix( landBump, glassH, isGlass ),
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

		const yLocal = surfaceRelief( p, positionGeometry.xz.length() );
		slabMat.positionNode = vec3( positionGeometry.x, yLocal, positionGeometry.z );

		const vCoord = varying( p );
		const vRelief = varying( yLocal );

		const fp = vCoord;
		const coarse = voronoi2( fp.mul( 0.72 ), float( 0.86 ) );
		const fine = voronoi2( fp.mul( 4.1 ), float( 0.88 ) );
		const micro = fbm2( fp.mul( 14.0 ), seedZ.add( 9.3 ) );

		// Blend groundColour toward material true colour as camera dives closer to grain scale.
		const revealMix = mix( float( 0.18 ), float( 0.74 ), shared.reveal );
		const bulk = mix( shared.groundColor, shared.trueColor, revealMix );

		// Mineral soil & pebble bed.
		const pebbleShade = mix( float( 0.66 ), float( 1.24 ), coarse.z )
			.mul( mix( float( 0.82 ), float( 1.16 ), fine.z ) );
		const crevice = smoothstep( 0.02, 0.16, coarse.y ).mul( smoothstep( 0.015, 0.11, fine.y ).mul( 0.45 ).add( 0.55 ) );
		const grit = micro.mul( 0.16 ).add( 1.0 );
		const mineralCol = mix( bulk.mul( 0.34 ), bulk.mul( pebbleShade ).mul( grit ), crevice );

		// Basalt-glass: smooth dark obsidian plates with glowing cracks when hot.
		const crackField = voronoi2( fp.mul( 0.44 ), float( 0.82 ) );
		const subCrack = voronoi2( fp.mul( 1.85 ), float( 0.8 ) );
		const fissure = smoothstep( 0.0, 0.085, crackField.y ).oneMinus()
			.max( smoothstep( 0.0, 0.042, subCrack.y ).oneMinus().mul( 0.65 ) );
		const pulse = sin( shared.time.mul( 1.8 ).add( crackField.z.mul( 6.28 ) ) ).mul( 0.22 ).add( 0.88 );
		const lavaGlow = vec3( 3.1, 0.52, 0.06 ).mul( fissure ).mul( shared.extras.y ).mul( pulse );
		const glassCol = mix( shared.trueColor.mul( micro.mul( 0.12 ).add( 0.92 ) ), shared.groundColor.mul( 0.22 ), fissure );

		// Ice & snowfield with sparkling crystal facets.
		const snowSpark = smoothstep( 0.9, 0.995, hash21( floor( fp.mul( 28.0 ) ) ) );
		const snowCol = mix( bulk.mul( vec3( 0.82, 0.91, 1.0 ) ), shared.accentColor, smoothstep( - 0.25, 0.35, micro ) )
			.add( vec3( 0.65, 0.78, 0.9 ).mul( snowSpark ).mul( 0.45 ) );

		// Forest floor: organic mossy humus, dappled grass-blade shadow grain and leaf-litter
		// patches (never polygonal tiles), blending cleanly into lush green leaf as we descend.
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

		// Analytic normal perturbation so sunlight sculpts pebbles, humus, cracks and waves.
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
		const blurTarget = sunShade( bulk, shared.accentColor, vec3( 0, 1, 0 ), viewDir, shared.sun, shared.sunColor, float( 0.18 ), shared.extras.x, shared.habit.w )
			.add( lavaGlow.mul( 0.45 ).mul( isGlass ) );
		const semDetail = crevice.oneMinus().mul( 0.55 ).add( vRelief.abs().mul( 1.2 ) ).clamp( 0, 1 );

		// At low weight (s ~ 1), let high-contrast ground texture lead gently ahead of the
		// flat fill so the surface fades in with crisp detail instead of a uniform tint wash.
		const leafDetail = max( abs( grassHatch ).mul( 0.85 ), max( dryLitterPatch, mossPatch.mul( 0.7 ) ) );
		const detailContrast = mix(
			mix( crevice.oneMinus().max( fissure.mul( isGlass ) ).max( snowSpark.mul( isIce ) ), leafDetail, isLeaf ),
			foamAmt.max( crest.mul( 0.65 ) ),
			isWater
		).clamp( 0, 1 );
		const detailLead = smoothstep( 0.0, 0.2, shared.weight ).mul( 0.6 );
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

	// --- 1B. Multi-tier grounded pebbles, crystal shards, snow clumps, foam tufts, flat leaf litter ---
	const SCATTER_COUNT = 840;
	const scatterBuf = instancedFrom( new THREE.IcosahedronGeometry( 1, 2 ), SCATTER_COUNT );
	const scatterMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: true, depthWrite: true } );
	{

		const iPos = attribute( 'iPos', 'vec4' ); // x, yOffset, z, scale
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
		const groundY = surfaceRelief( relXZ.add( shared.pan ), relXZ.length() );

		// Shape the unit icosahedron into rocks, crystals, 6-fold snow clumps or flat pointed fallen leaves.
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
		shaped = mix( shaped, vec3( p0.x.mul( hexLobe ), p0.y.mul( 0.3 ), p0.z.mul( hexLobe ) ), isIce );

		// Fallen leaf litter: flat, pointed, paper-thin leaf blade with a gentle V-fold along the midrib.
		const leafTaper = safePow( max( float( 1.0 ).sub( p0.x.mul( p0.x ) ), 0.015 ), 0.55 )
			.mul( float( 0.88 ).sub( p0.x.mul( 0.22 ) ) );
		const leafZ = p0.z.mul( 0.76 ).mul( leafTaper );
		const leafY = p0.y.mul( 0.018 ).add( abs( leafZ ).mul( 0.05 ) ).add( p0.x.mul( p0.x ).mul( 0.018 ) );
		const leafFlat = vec3( p0.x.mul( 1.25 ), leafY, leafZ );
		shaped = mix( shaped, leafFlat, isLeaf );
		shaped = mix( shaped, lumpy.mul( vec3( 1.35, 0.22, 1.35 ) ), isWater );
		shaped = vec3( shaped.x, shaped.y.mul( mix( iShape.y, float( 1.0 ), isLeaf ) ), shaped.z );

		// Fallen leaves hug the ground almost flat; pebbles tumble gently on the soil.
		const tiltAmp = mix( float( 0.24 ), float( 0.032 ), isLeaf );
		const pitch = iShape.z.sub( 0.5 ).mul( tiltAmp );
		const roll = fract( iShape.z.mul( 3.7 ) ).sub( 0.5 ).mul( tiltAmp );
		const rotated = rotateYXZ( shaped, iShape.x, pitch, roll );
		const sc = iPos.w.mul( tileFade );
		const sink = shared.flatten.mul( 0.008 );
		const yOut = groundY.add( rotated.y.mul( sc ).add( iPos.y ).mul( shared.flatten.oneMinus() ) ).sub( sink );

		scatterMat.positionNode = vec3( relXZ.x.add( rotated.x.mul( sc ) ), yOut, relXZ.y.add( rotated.z.mul( sc ) ) );

		// Fallen leaves have crisp upward-facing blade normals (with slight V-fold tilt) instead
		// of balloon-like sphere normals so they read as flat leaves rather than glossy ellipsoids.
		const rockN = safeNorm( normalGeometry.div( vec3( 1, iShape.y.max( 0.16 ), 1 ) ) );
		const leafN = safeNorm( vec3( p0.x.mul( - 0.08 ), float( 1.0 ), sign( p0.z ).mul( - 0.16 ) ) );
		const nLocal = safeNorm( rotateYXZ( mix( rockN, leafN, isLeaf ), iShape.x, pitch, roll ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz ) );
		const vLocal = varying( p0 );
		const vCol = varying( iCol.rgb );
		const vSeed = varying( iShape.z );

		const nWorld = safeNorm( vNorm );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );
		const grainTex = mx_noise_float( vLocal.mul( 7.5 ).add( vec3( vSeed.mul( 11.0 ), 0, shared.extras.w ) ) ).mul( 0.14 ).add( 1.0 );
		const revealMix = mix( float( 0.22 ), float( 0.78 ), shared.reveal );
		const baseTint = mix( shared.groundColor, shared.trueColor, revealMix );

		// Crisp midrib & pinnate lateral veins on fallen leaf litter.
		const midrib = smoothstep( 0.0, 0.075, abs( vLocal.z ) ).oneMinus().mul( isLeaf );
		const sideVeins = smoothstep( 0.76, 0.96, sin( vLocal.x.mul( 24.0 ).sub( abs( vLocal.z ).mul( 20.0 ) ) ) )
			.mul( 0.35 ).mul( isLeaf );
		const leafEdgeAO = smoothstep( 0.72, 1.0, vLocal.xz.length() ).mul( 0.22 ).mul( isLeaf ).oneMinus();
		const leafVeinTint = mix( vCol, vCol.mul( 1.28 ).add( shared.accentColor.mul( 0.16 ) ), max( midrib.mul( 0.75 ), sideVeins ) )
			.mul( leafEdgeAO );

		const rockAlbedo = mix( baseTint.mul( vCol ), vCol, float( 0.45 ) ).mul( grainTex );
		const albedo = mix( rockAlbedo, leafVeinTint.mul( grainTex ), isLeaf );
		const foamBright = mix( albedo, vec3( 0.94, 0.98, 1.0 ), isWater.mul( 0.72 ) );
		const hotEdge = vec3( 2.4, 0.42, 0.05 ).mul( smoothstep( - 0.65, - 0.15, vLocal.y ).oneMinus().mul( isGlass ).mul( shared.extras.y ) );

		// Matte waxy finish on fallen leaves (no shiny plastic highlight).
		const spec = mix( shared.habit.z, float( 0.11 ), isLeaf );
		const lit = sunShade( foamBright, shared.accentColor, nWorld, viewDir, shared.sun, shared.sunColor, spec, shared.extras.x, shared.habit.w )
			.add( hotEdge );
		const blurTarget = sunShade( baseTint, shared.accentColor, vec3( 0, 1, 0 ), viewDir, shared.sun, shared.sunColor, float( 0.18 ), shared.extras.x, shared.habit.w );
		const semDetail = grainTex.sub( 0.86 ).mul( 2.4 ).clamp( 0, 1 );

		// Rise quickly out of 0 so crisp leaf litter and pebbles are visible as soon as surface fades in (s = 1).
		const detailAlpha = safePow( shared.weight, 0.42 ).mul( smoothstep( 0.0, 0.02, shared.weight ) );

		scatterMat.colorNode = applyRegime( lit, blurTarget, nWorld, viewDir, semDetail, shared.trueColor, shared );
		scatterMat.opacityNode = detailAlpha;

	}

	const scatterMesh = new THREE.Mesh( scatterBuf.geometry, scatterMat );
	scatterMesh.name = 'Surface pebbles and grains';
	scatterMesh.renderOrder = - 39;
	scatterMesh.frustumCulled = false;
	scatterMesh.raycast = () => {};
	group.add( scatterMesh );

	// --- 1C. Standing grass tufts, frost needles, glassy splinters & mineral shards ---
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
		// Rich shaded base rooted in the humus grading into bright sunlit tips.
		const tipBright = mix( float( 0.44 ), float( 1.32 ), smoothstep( 0.0, 0.9, vUv.y ) );
		const veinStripe = sin( vUv.x.mul( 22.0 ) ).mul( 0.06 ).mul( isLeaf ).add( 1.0 );
		const albedo = vCol.mul( tipBright ).mul( veinStripe );

		// Thin living grass blades transmit sunlight through both sides instead of going dark
		// when facing away from the sun.
		const sunUp = smoothstep( - 0.08, 0.22, shared.sun.y );
		const grassAmb = vec3( 0.22, 0.28, 0.18 ).mul( sunUp.mul( 0.65 ).add( 0.35 ) );
		const twoSidedSun = abs( nWorld.dot( shared.sun ) ).mul( 0.65 ).add( 0.35 ).mul( sunUp.mul( 0.85 ).add( 0.15 ) );
		const grassLit = albedo.mul( shared.sunColor.mul( twoSidedSun ).add( grassAmb ) )
			.add( shared.accentColor.mul( shared.sunColor ).mul( vUv.y.mul( 0.28 ).mul( sunUp ) ) );
		const stdLit = sunShade( albedo, shared.accentColor, nWorld, viewDir, shared.sun, shared.sunColor, shared.habit.z.mul( 0.75 ), shared.extras.x, shared.habit.w.max( 0.55 ) );
		const lit = mix( stdLit, grassLit, isLeaf );
		const blurTarget = sunShade( shared.trueColor, shared.accentColor, vec3( 0, 1, 0 ), viewDir, shared.sun, shared.sunColor, float( 0.18 ), shared.extras.x, float( 0.5 ) );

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

		// Four nested tiles span the full 10 m view at s = 1 down to 1 cm at s = -2,
		// with a small centre keep-out on coarse tiers so large pieces never loom at s = -1.
		const tiers = [
			{ count: 200, tile: 84, minS: 0.28, maxS: 0.72, clearR: 2.2 },
			{ count: 220, tile: 22, minS: 0.10, maxS: 0.28, clearR: 0.75 },
			{ count: 220, tile: 5.0, minS: 0.028, maxS: 0.088, clearR: 0.22 },
			{ count: 200, tile: 1.2, minS: 0.006, maxS: 0.022, clearR: 0.0 }
		];

		let idx = 0;
		for ( const tier of tiers ) {

			for ( let k = 0; k < tier.count; k ++, idx ++ ) {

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
				let aspectY = 0.38 + rand() * 0.38;
				let angular = profile.spec.cleavage;

				if ( profile.isLeaf ) {

					// Flat fallen leaf litter lying directly on the forest soil.
					aspectY = 1.0;
					size *= 0.82;
					angular = 0.0;

				} else if ( profile.isWater ) {

					aspectY = 0.2 + rand() * 0.18;
					size *= ( 0.45 + 0.65 * profile.salt );
					angular = 0.0;

				} else if ( profile.isGraphite ) {

					aspectY = 0.16 + rand() * 0.18;
					angular = 0.85;

				}

				// Embed pebbles slightly into the ground; lay leaves flush on the floor.
				const yOffset = profile.isLeaf
					? 0.003 * size
					: profile.isWater
						? 0.004 * size
						: size * aspectY * ( 0.08 + 0.12 * rand() );

				pos[ idx * 4 ] = x;
				pos[ idx * 4 + 1 ] = yOffset;
				pos[ idx * 4 + 2 ] = z;
				pos[ idx * 4 + 3 ] = size;

				shape[ idx * 4 ] = rand() * TAU;
				shape[ idx * 4 + 1 ] = aspectY;
				shape[ idx * 4 + 2 ] = rand();
				shape[ idx * 4 + 3 ] = tier.tile;

				if ( profile.isLeaf ) {

					// Mix fresh fallen green leaves, olive leaves and warm russet forest litter.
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

				} else {

					cTmp.copy( profile.trueColor ).lerp( profile.accentColor, rand() * 0.42 );
					const shade = 0.72 + rand() * 0.5;
					col[ idx * 4 ] = cTmp.r * shade;
					col[ idx * 4 + 1 ] = cTmp.g * shade;
					col[ idx * 4 + 2 ] = cTmp.b * shade;

				}

				col[ idx * 4 + 3 ] = angular;

			}

		}

		scatterBuf.posAttr.needsUpdate = true;
		scatterBuf.shapeAttr.needsUpdate = true;
		scatterBuf.colAttr.needsUpdate = true;
		scatterBuf.geometry.instanceCount = idx;

		// Populate blades: clumped standing grass tufts for leaf (spanning 10 m down to 10 cm),
		// frost needles for ice, glassy ridges for basalt-glass, sparse mineral splinters.
		const bPos = bladeBuf.pos, bShape = bladeBuf.shape, bCol = bladeBuf.col;
		const bladeTiers = profile.isLeaf
			? [
				{ count: 360, tile: 76, minH: 0.75, maxH: 1.65, minW: 0.18, maxW: 0.32, clearR: 2.2, tuft: 5 },
				{ count: 360, tile: 16, minH: 0.3, maxH: 0.8, minW: 0.07, maxW: 0.135, clearR: 0.62, tuft: 5 },
				{ count: 240, tile: 2.8, minH: 0.045, maxH: 0.12, minW: 0.022, maxW: 0.044, clearR: 0.18, tuft: 4 }
			]
			: [
				{ count: profile.isIce ? 200 : 120, tile: 72, minH: 0.22, maxH: 0.52, minW: 0.08, maxW: 0.16, clearR: 2.0, tuft: 1 },
				{ count: profile.isIce ? 200 : 120, tile: 16, minH: 0.08, maxH: 0.22, minW: 0.04, maxW: 0.08, clearR: 0.55, tuft: 1 },
				{ count: profile.isIce ? 140 : 80, tile: 3.2, minH: 0.02, maxH: 0.065, minW: 0.015, maxW: 0.032, clearR: 0.14, tuft: 1 }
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

				let h = tier.minH + rand() * ( tier.maxH - tier.minH );
				let width = tier.minW + rand() * ( tier.maxW - tier.minW );
				let lean = 0.08 + rand() * 0.28;

				if ( profile.isIce ) {

					width *= 0.45;
					lean = 0.55 + rand() * 0.65;

				} else if ( profile.isWater ) {

					h *= 0.45;
					width *= 1.1;
					lean = 1.25 + rand() * 0.22;

				} else if ( ! profile.isLeaf ) {

					width *= 0.65;
					lean = 0.72 + rand() * 0.55;

				}

				// Root every blade slightly beneath the ground surface so bases never hover.
				bPos[ bIdx * 4 ] = x;
				bPos[ bIdx * 4 + 1 ] = - 0.02 * h;
				bPos[ bIdx * 4 + 2 ] = z;
				bPos[ bIdx * 4 + 3 ] = h;

				bShape[ bIdx * 4 ] = tier.tuft > 1 ? ang : rand() * TAU;
				bShape[ bIdx * 4 + 1 ] = lean;
				bShape[ bIdx * 4 + 2 ] = width;
				bShape[ bIdx * 4 + 3 ] = tier.tile;

				cTmp.copy( profile.isWater ? profile.accentColor : profile.trueColor )
					.lerp( profile.accentColor, rand() * 0.46 );
				if ( profile.isWater ) cTmp.lerp( scratchA.setRGB( 0.95, 0.99, 1.0 ), 0.6 );
				const shade = 0.78 + rand() * 0.42;
				bCol[ bIdx * 4 ] = cTmp.r * shade;
				bCol[ bIdx * 4 + 1 ] = cTmp.g * shade;
				bCol[ bIdx * 4 + 2 ] = cTmp.b * shade;
				bCol[ bIdx * 4 + 3 ] = rand();

			}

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

	// --- 2A. Substrate bed (out-of-focus sand bed, leaf epidermis, or water meniscus volume) ---
	const bedGeo = skirtPlaneGeometry( 88, 12, 180, 3.6 );
	const bedMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: false, depthWrite: false } );
	{

		const p = positionGeometry.xz.add( shared.pan );
		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const isIce = shared.mode.z;
		const seedZ = shared.extras.w;

		bedMat.positionNode = vec3( positionGeometry.x, grainBedRelief( p ), positionGeometry.z );

		const vCoord = varying( p );
		const fp = vCoord;

		// Mineral background bed of packed neighbouring sand grains.
		const bedGrains = voronoi2( fp.mul( 1.45 ), float( 0.86 ) );
		const bedShade = mix( float( 0.58 ), float( 1.12 ), bedGrains.z ).mul( smoothstep( 0.02, 0.16, bedGrains.y ).mul( 0.55 ).add( 0.45 ) );
		const mineralBed = mix( shared.groundColor, shared.trueColor, float( 0.65 ) ).mul( bedShade );

		// Ice snow-bed: sparkling pale frosted sheet behind the 6-fold snow crystal.
		const iceBed = mix( shared.trueColor.mul( 0.72 ), shared.accentColor, smoothstep( - 0.3, 0.5, fbm2( fp.mul( 2.4 ), seedZ ) ) );

		// Leaf epidermis: branching midrib & secondary veins, interlocking waxy pavement cells,
		// and embossed breathing stomata with paired kidney-shaped guard cells.
		const veinWarp = fbm2( fp.mul( 0.9 ), seedZ ).mul( 0.95 );
		const midrib = smoothstep( 0.0, 0.095, abs( fp.x.add( sin( fp.y.mul( 0.7 ) ).mul( 0.15 ) ) ) ).oneMinus();
		const branchVein = smoothstep( 0.0, 0.055, abs( fract( fp.y.mul( 0.85 ).add( abs( fp.x ).mul( 0.52 ) ).add( veinWarp.mul( 0.22 ) ) ).sub( 0.5 ) ) ).oneMinus();
		const fineNet = smoothstep( 0.0, 0.065, voronoi2( fp.mul( 4.2 ).add( vec2( veinWarp.mul( 0.28 ), 0 ) ), float( 0.78 ) ).y ).oneMinus();
		const veins = max( midrib, max( branchVein.mul( 0.72 ), fineNet.mul( 0.42 ) ) );

		// Fine epidermal pavement cell mosaic visible clearly at s = -3 (1 mm) and into s = -4.
		const epWarp = vec2( sin( fp.y.mul( 18.0 ) ).mul( 0.03 ), cos( fp.x.mul( 18.0 ) ).mul( 0.03 ) );
		const pavement = voronoi2( fp.add( epWarp ).mul( 12.5 ), float( 0.76 ) );
		const pavementWall = smoothstep( 0.0, 0.09, pavement.y ).oneMinus();

		// Epidermal stomata pores integrated right into the cuticle (~35 um long).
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

		// Emboss stomatal guard-cell lips and leaf veins directly into the epidermal normal.
		const eps = float( 0.025 );
		const gx = fbm2( fp.add( vec2( eps, 0 ) ).mul( 5.0 ), seedZ ).sub( fbm2( fp.sub( vec2( eps, 0 ) ).mul( 5.0 ), seedZ ) );
		const gz = fbm2( fp.add( vec2( 0, eps ) ).mul( 5.0 ), seedZ ).sub( fbm2( fp.sub( vec2( 0, eps ) ).mul( 5.0 ), seedZ ) );
		const stomaSlopeX = stomaLocal.x.mul( guardRing ).mul( 2.2 ).mul( isLeaf );
		const stomaSlopeZ = stomaLocal.y.mul( guardRing ).mul( 2.2 ).mul( isLeaf );
		const bumpGain = mix( float( 0.55 ), float( 0.72 ), isLeaf ).add( veins.mul( isLeaf ).mul( 0.65 ) );
		const nLocal = safeNorm( vec3( gx.negate().mul( bumpGain ).add( stomaSlopeX ), float( 1.0 ), gz.negate().mul( bumpGain ).add( stomaSlopeZ ) ) );
		const nWorld = safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );

		const lit = sunShade( albedo, shared.accentColor, nWorld, viewDir, shared.sun, shared.sunColor, shared.habit.z, shared.extras.x, shared.habit.w );
		const blurBase = mix( shared.trueColor, shared.accentColor, float( 0.22 ) );
		const blurTarget = sunShade( blurBase, shared.accentColor, vec3( 0, 1, 0 ), viewDir, shared.sun, shared.sunColor, float( 0.18 ), shared.extras.x, shared.habit.w );
		const semDetail = max( veins.mul( isLeaf ), max( guardRing.mul( 0.85 ), bedGrains.y.oneMinus().mul( 0.6 ) ) ).clamp( 0, 1 );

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
		const graphitePos = vec3( p0.x.mul( hexOutline ), p0.y.mul( 0.22 ), p0.z.mul( hexOutline ) );

		// Ice: 6-fold dendritic snow crystal with six primary arms and 60-degree side branches.
		const rHoriz = safeSqrt( p0.x.mul( p0.x ).add( p0.z.mul( p0.z ) ) );
		const armAxis = smoothstep( 0.0, 0.34, hexSector ).oneMinus();
		const branchRib = sin( rHoriz.mul( 16.0 ).sub( hexSector.mul( 18.0 ) ) ).mul( 0.5 ).add( 0.5 );
		const dendrite = float( 0.5 ).add( armAxis.mul( 0.68 ) ).add( smoothstep( 0.22, 0.9, rHoriz ).mul( branchRib ).mul( 0.24 ).mul( smoothstep( 0.08, 0.5, hexSector ).oneMinus() ) );
		const snowPlate = vec3( p0.x.mul( dendrite ), p0.y.mul( 0.12 ).mul( armAxis.mul( 0.55 ).add( 0.45 ) ), p0.z.mul( dendrite ) );

		// Water droplet: low surface-tension meniscus dome that clears the lens cleanly.
		const dropletPos = vec3( p0.x.mul( 1.2 ), max( p0.y, - 0.12 ).mul( 0.36 ), p0.z.mul( 1.2 ) );

		let shaped = mix( quartzPos, feldPos, isFeldspar );
		shaped = mix( shaped, cubicFinal, isCubic );
		shaped = mix( shaped, rhombPos, isCalcite );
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
		const frostPits = voronoi2( sp.xz.mul( 14.0 ).add( vec2( sp.y.mul( 5.0 ), fSeed ) ), float( 0.85 ) );
		const microPit = smoothstep( 0.06, 0.24, frostPits.x );
		const rippleDist = sp.sub( vec3( 0.45, 0.65, 0.35 ) ).length();
		const conchRipple = sin( rippleDist.mul( 42.0 ) ).mul( smoothstep( 0.25, 0.95, rippleDist ).oneMinus() );
		const twinBands = sin( sp.x.mul( 34.0 ).add( sp.z.mul( 11.0 ) ) ).mul( 0.5 ).add( 0.5 );
		const cleaveStep = crystalSteps( sp.x.mul( 2.4 ).add( sp.z.mul( 0.6 ) ).add( sp.y.mul( 1.8 ) ), float( 6.0 ), shared.habit.y );
		const ironHatch = sin( sp.x.mul( 28.0 ).add( sp.z.mul( 24.0 ) ) ).mul( sin( sp.x.mul( 22.0 ).sub( sp.z.mul( 31.0 ) ) ) ).mul( 0.5 ).add( 0.5 );
		const vesicles = smoothstep( 0.1, 0.24, voronoi2( sp.xz.mul( 8.5 ).add( vec2( fSeed, 0 ) ), float( 0.82 ) ).x ).oneMinus();
		const snowRings = sin( vMeta.z.mul( 26.0 ) ).mul( 0.5 ).add( 0.5 );
		const snowArms = smoothstep( 0.0, 0.28, vMeta.w ).oneMinus();
		const snowFiligree = snowArms.max( snowRings.mul( 0.55 ) );

		const detailX = mx_noise_float( sp.mul( 24.0 ).add( vec3( fSeed, 0, 0 ) ) ).mul( 0.26 )
			.add( conchRipple.mul( 0.22 ).mul( isFeldspar.oneMinus() ) )
			.add( cleaveStep.y.mul( 0.45 ).mul( shared.habit.y ) );
		const detailZ = mx_noise_float( sp.mul( 24.0 ).add( vec3( 0, fSeed, 4.1 ) ) ).mul( 0.26 )
			.add( snowFiligree.mul( 0.38 ).mul( isIce ) );
		const nWorld = safeNorm( vNorm.add( vec3( detailX, 0, detailZ ).mul( isWater.mul( 0.85 ).oneMinus() ) ) );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );

		const frosted = mix( shared.accentColor.mul( 1.04 ), shared.trueColor.mul( vCol ), microPit.mul( 0.72 ).add( 0.22 ) );
		let albedo = frosted.mul( conchRipple.mul( 0.07 ).add( 1.0 ) );
		albedo = mix( albedo, mix( shared.trueColor.mul( 0.82 ), shared.accentColor, twinBands.mul( 0.42 ).add( cleaveStep.y.mul( 0.32 ) ) ), isFeldspar );
		albedo = mix( albedo, mix( shared.trueColor.mul( 0.76 ), shared.accentColor, ironHatch.mul( 0.55 ) ), smoothstep( 0.8, 0.92, shared.extras.x ) );
		albedo = mix( albedo, shared.trueColor.mul( vesicles.mul( 0.45 ).oneMinus() ), isGlass );
		albedo = mix( albedo, mix( shared.trueColor.mul( vec3( 0.78, 0.92, 1.0 ) ), vec3( 0.98, 1.0, 1.0 ), snowFiligree.mul( 0.72 ) ), isIce );
		albedo = mix( albedo, shared.accentColor.mul( 0.92 ), isWater );

		const emberCrack = smoothstep( 0.0, 0.06, frostPits.y ).oneMinus().mul( isGlass ).mul( shared.extras.y );
		const hotGlow = vec3( 2.6, 0.45, 0.05 ).mul( emberCrack );

		const lit = sunShade( albedo, shared.accentColor, nWorld, viewDir, shared.sun, shared.sunColor, shared.habit.z, shared.extras.x, shared.habit.w )
			.add( hotGlow );
		const blurTarget = sunShade( shared.trueColor, shared.accentColor, vec3( 0, 1, 0 ), viewDir, shared.sun, shared.sunColor, float( 0.22 ), shared.extras.x, shared.habit.w );
		const semDetail = max( cleaveStep.y.mul( shared.habit.y ), max( microPit.oneMinus().mul( 0.72 ), snowFiligree.mul( isIce ) ) ).clamp( 0, 1 );

		// Water droplet meniscus is translucent in the centre so plankton glints shine through.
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
		let shaped = vec3( p0.x, p0.y.mul( iShape.y ), p0.z );
		shaped = mix( shaped, vec3( p0.x.mul( iceStar ), p0.y.mul( 0.22 ), p0.z.mul( iceStar ) ), isIce );
		// Tiny glistening dew micro-beads sitting flush on the waxy leaf cuticle (never mismatched floating stomata).
		shaped = mix( shaped, vec3( p0.x, max( p0.y, - 0.1 ).mul( 0.65 ), p0.z ), isLeaf );
		// Plankton elongated copepod/diatom motes spinning gently in water.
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
			.mul( max( isWater.mul( 1.8 ), isLeaf.mul( 0.95 ) ) );
		const spec = mix( shared.habit.z, float( 0.92 ), isLeaf );
		const lit = sunShade( vCol, shared.accentColor, nWorld, viewDir, shared.sun, shared.sunColor, spec, shared.extras.x, shared.habit.w )
			.add( vec3( 0.85, 0.98, 1.0 ).mul( glint ) );
		const blurTarget = sunShade( shared.trueColor, shared.accentColor, vec3( 0, 1, 0 ), viewDir, shared.sun, shared.sunColor, float( 0.22 ), shared.extras.x, shared.habit.w );

		detailMat.colorNode = applyRegime( lit, blurTarget, nWorld, viewDir, float( 0.55 ), shared.trueColor, shared );
		detailMat.opacityNode = shared.weight.mul( mix( mix( float( 1.0 ), float( 0.58 ), isLeaf ), float( 0.86 ), isWater ) );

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

		// Populate 96 companion details: neighbouring sand grains, ice stars, tiny leaf dew beads, or water plankton.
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

				// Subtle tiny translucent dew micro-beads sitting flush on the epidermis.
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
// Brightfield transmitted-light microscope, then red -> green -> blue drain.
// =============================================================================

function createMicroscopeLayer() {

	const group = new THREE.Group();
	group.name = 'Micro light microscope';
	const shared = createSharedUniforms();
	const bounds = { ...DEFAULT_STEPS.microscope };

	// True Beer-Lambert brightfield transmission in linear RGB:
	// T(d) = lamp * pow( transmittance, opticalDepth ). Using pow preserves full hue
	// saturation in linear colour space (whereas exp(-(1 - tint)) washes dark colours to grey).
	const transmittedShade = ( tint, opticalDepth, nWorld, viewDir, edgeStrength ) => {

		const ndv = abs( nWorld.dot( viewDir ) ).clamp( 0, 1 );
		const refractEdge = safePow( ndv.oneMinus(), 1.85 );
		const lamp = vec3( 0.94, 0.97, 0.95 );
		const safeTint = vec3(
			tint.x.clamp( 0.004, 0.98 ),
			tint.y.clamp( 0.004, 0.98 ),
			tint.z.clamp( 0.004, 0.98 )
		);
		const transmitted = lamp.mul( safePow3( safeTint, opticalDepth.max( 0.08 ) ) );
		// Crisp refractive Becke outline darkens along grazing edges while preserving specimen hue.
		const edgeDark = refractEdge.mul( edgeStrength ).mul( 0.56 ).oneMinus();
		const phaseSheen = smoothstep( 0.22, 0.48, ndv ).mul( smoothstep( 0.48, 0.76, ndv ).oneMinus() )
			.mul( 0.08 ).mul( edgeStrength );
		return transmitted.mul( edgeDark ).add( safeTint.mul( phaseSheen ) );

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
		const yRelief = mix( steps.x.mul( 0.08 ), float( 0.0 ), max( isLeaf, isWater ) ).mul( shared.flatten.oneMinus() );
		slideMat.positionNode = vec3( positionGeometry.x, yRelief, positionGeometry.z );

		const vCoord = varying( p );
		const fp = vCoord;

		// --- Minerals: crystal growth terraces, screw-dislocation spiral & geometric etch pits ---
		const cf = crystalField( fp.mul( 0.52 ), shared.habit.x, seedZ );
		const spiralAngle = fp.y.atan( fp.x.add( 0.000001 ) ).div( TAU );
		const spiralSteps = crystalSteps( cf.add( spiralAngle.div( 7.5 ) ), float( 7.5 ), shared.habit.y );
		const growth = crystalSteps( cf, float( 7.5 ), shared.habit.y );
		const growthEdge = mix( growth.y, spiralSteps.y, shared.habit.y );
		const fineSteps = crystalSteps( crystalField( fp.mul( 3.4 ), shared.habit.x, seedZ.add( 3.2 ) ), float( 5.0 ), shared.habit.y );

		const pitCellP = fp.mul( 1.25 );
		const pitGrid = floor( pitCellP );
		const pitLocal = fract( pitCellP ).sub( 0.5 );
		const pitHas = smoothstep( 0.56, 0.62, hash21( pitGrid.add( vec2( 7.1, 13.7 ) ) ) );
		const pitShape = crystalField( pitLocal.mul( 2.8 ), shared.habit.x, hash21( pitGrid ).mul( 4.0 ) );
		const pitDepth = smoothstep( 0.06, 0.42, pitShape ).oneMinus().mul( pitHas );
		const pitRings = crystalSteps( pitShape, float( 4.0 ), float( 0.85 ) ).y.mul( pitDepth );

		const flow = fbm2( vec2( fp.x.mul( 0.65 ), fp.y.mul( 2.1 ).add( fbm2( fp.mul( 0.5 ), seedZ ).mul( 1.4 ) ) ), seedZ );
		const schlieren = sin( flow.mul( 9.0 ) ).mul( 0.5 ).add( 0.5 );

		const terraceEdge = max( growthEdge, max( fineSteps.y.mul( 0.65 ), pitRings.mul( 0.9 ) ) );
		const mineralThick = mix(
			growth.x.mul( 0.55 ).add( 0.42 ).sub( pitDepth.mul( 0.2 ) ),
			schlieren.mul( 0.55 ).add( 0.45 ),
			isGlass
		);
		// Lift very dark minerals slightly so their thin-section brightfield crystal facets stay legible.
		const minLift = max( shared.trueColor, vec3( 0.08, 0.075, 0.075 ) );
		const mineralTint = mix( minLift, shared.accentColor, fineSteps.x.mul( 0.3 ).add( pitDepth.mul( 0.22 ) ) );

		// --- Leaf: brick-staggered plant cells (1.60 x 1.00 units = 16 x 10 um) ---
		// Cell (0, 0) is centred at (0.0, -0.20) so it frames the full view at s = -5 (10 um)
		// while showing a rich tissue mosaic of ~6 cells across at s = -4 (100 um).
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

		// Crisp multi-layer cellulose cell wall, thin bright middle lamella, pale-green streaming
		// cytoplasm band and luminous clear pale-green central vacuole.
		const cellWall = smoothstep( - 0.022, 0.018, wallSdf );
		const innerBecke = smoothstep( 0.0, 0.022, abs( wallSdf.add( 0.008 ) ) ).oneMinus();
		const lamella = smoothstep( 0.045, 0.08, wallSdf );
		const vacuole = smoothstep( - 0.2, - 0.11, wallSdf ).oneMinus();
		const tonoplast = smoothstep( 0.0, 0.02, abs( wallSdf.add( 0.155 ) ) ).oneMinus();
		const cytoStream = fbm2( fp.mul( 14.0 ).add( vec2( shared.time.mul( 0.24 ), 0 ) ), seedZ ).mul( 0.5 ).add( 0.5 );

		// Keep brightfield plant tissue vividly coloured (derived from site foliage colour so alien
		// plants keep their hue too) with a luminous pale-tinted central vacuole instead of grey.
		const greenWallBase = mix( shared.trueColor.mul( 1.25 ), shared.accentColor.mul( 0.44 ), 0.32 );
		const foliageBright = shared.accentColor.mul( 0.65 ).add( shared.trueColor.mul( 1.2 ) );
		const wallCol = mix( greenWallBase, shared.accentColor.mul( 0.92 ).add( vec3( 0.14 ) ), lamella );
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

		// --- Seawater: brightfield luminous pale-aqua water column with soft diffraction rings ---
		const bokehField = voronoi2( fp.mul( 0.42 ).add( vec2( shared.time.mul( 0.04 ), shared.time.mul( - 0.03 ) ) ), float( 0.88 ) );
		const bokehRing = smoothstep( 0.15, 0.22, bokehField.x ).oneMinus().mul( smoothstep( 0.05, 0.14, bokehField.x ) ).mul( 0.1 );
		const waterSlide = mix( vec3( 0.72, 0.9, 0.94 ), shared.accentColor.mul( 0.48 ).add( vec3( 0.46, 0.58, 0.6 ) ), 0.42 )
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
			.add( shared.accentColor.mul( terraceEdge ).mul( 0.14 ) );

		// Soft microscope brightfield condenser vignette.
		const fieldVig = smoothstep( 0.28, 0.84, screenUV.sub( 0.5 ).length() ).mul( 0.16 ).oneMinus();
		const lit = mix( mix( mineralLit, leafSlide, isLeaf ), waterSlide, isWater ).mul( fieldVig );
		const semDetail = mix(
			mix( terraceEdge.mul( 0.9 ).add( pitDepth.mul( 0.22 ) ), cellWall.mul( 0.85 ).add( tonoplast.mul( 0.3 ) ), isLeaf ),
			bokehRing.mul( 2.4 ),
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

	// --- 3B. Streaming chloroplasts & cell nuclei (leaf), ornate diatoms (seawater), crystal islands ---
	const BODY_COUNT = 1024;
	const bodyBuf = instancedFrom( new THREE.IcosahedronGeometry( 1, 2 ), BODY_COUNT );
	const bodyMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: true, depthWrite: true, side: THREE.DoubleSide } );
	{

		const iPos = attribute( 'iPos', 'vec4' ); // cx, y, cz, scale
		const iShape = attribute( 'iShape', 'vec4' ); // yaw, aspectY, phase, tile
		const iCol = attribute( 'iCol', 'vec4' ); // r, g, b, subtype (leaf: 0 chloro, 1 nucleus; water: 0 centric, 1 pennate)

		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const tile = iShape.w.max( 1.0 );

		// Chloroplasts stream smoothly around the inner cell perimeter around the clear vacuole;
		// the cell nucleus rests quietly near one side of the cell with a gentle breathing drift.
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

		// Diatoms drift lazily across the brightfield water column.
		const waterDrift = vec2(
			sin( shared.time.mul( 0.22 ).add( iShape.z.mul( 6.28 ) ) ).mul( 0.35 ),
			cos( shared.time.mul( 0.18 ).add( iShape.z.mul( 9.42 ) ) ).mul( 0.35 )
		);

		const worldXZ = iPos.xz.add( leafOff.mul( isLeaf ) ).add( waterDrift.mul( isWater ) );
		const relXZ = wrapCentered( worldXZ.sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.84, 0.99, edgeR ).oneMinus();

		const p0 = positionGeometry;
		const ang = p0.z.atan( p0.x.add( 0.000001 ) );
		const r2 = safeSqrt( p0.x.mul( p0.x ).add( p0.z.mul( p0.z ) ) );

		// Leaf organelles: plump lenticular chloroplast discs and slightly rounder translucent nuclei.
		const chloroPos = vec3( p0.x.mul( 1.26 ), p0.y.mul( 0.24 ), p0.z.mul( 0.82 ) );
		const nucleusPos = vec3( p0.x.mul( 1.08 ), p0.y.mul( 0.22 ), p0.z.mul( 0.94 ) );
		const leafBodyPos = mix( chloroPos, nucleusPos, isNucleus );

		// Centric diatom: circular pillbox frustule; pennate diatom: boat-shaped pointed lancet.
		const isPennate = smoothstep( 0.4, 0.6, iCol.w );
		const centricPos = vec3( p0.x, p0.y.mul( 0.2 ), p0.z );
		const pinch = float( 1.0 ).sub( p0.x.mul( p0.x ).mul( 0.78 ) ).max( 0.08 );
		const pennatePos = vec3( p0.x.mul( 2.15 ), p0.y.mul( 0.18 ), p0.z.mul( 0.56 ).mul( pinch ) );
		const diatomPos = mix( centricPos, pennatePos, isPennate );

		// Mineral crystal growth platelet following crystal symmetry.
		const hexShape = float( 0.866 ).div( cos( abs( fract( ang.div( TAU / 6.0 ).add( 0.5 ) ).sub( 0.5 ) ).mul( TAU / 6.0 ) ).max( 0.45 ) ).clamp( 0.78, 1.12 );
		const boxShape = vec3( sign( p0.x ).mul( safePow( abs( p0.x ), 0.42 ) ), p0.y.mul( 0.18 ), sign( p0.z ).mul( safePow( abs( p0.z ), 0.42 ) ) );
		const isHex = smoothstep( 4.5, 5.5, shared.habit.x );
		const mineralPos = mix( boxShape, vec3( p0.x.mul( hexShape ), p0.y.mul( 0.16 ), p0.z.mul( hexShape ) ), isHex );

		let shaped = mix( mineralPos, leafBodyPos, isLeaf );
		shaped = mix( shaped, diatomPos, isWater );
		shaped = vec3( shaped.x, shaped.y.mul( iShape.y ), shaped.z );

		// Orient chloroplasts tangent to their cell-wall streaming track; gently spin diatoms.
		const chloroYaw = mix( cA.negate().mul( 0.28 ).atan( sA.negate().mul( 0.54 ).add( 0.000001 ) ), iShape.x, isNucleus );
		const yaw = mix( iShape.x.add( shared.time.mul( 0.14 ).mul( isWater ) ), chloroYaw, isLeaf );
		const tilt = mix( float( 0.05 ), float( 0.16 ), isWater ).mul( sin( iShape.z.mul( 19.0 ) ) );

		const rotated = rotateYXZ( shaped, yaw, tilt, float( 0 ) );
		const sc = iPos.w.mul( tileFade );
		const sink = shared.flatten.mul( 0.004 );
		const yOut = rotated.y.mul( sc ).add( iPos.y ).mul( shared.flatten.oneMinus() ).sub( sink );
		bodyMat.positionNode = vec3( relXZ.x.add( rotated.x.mul( sc ) ), yOut, relXZ.y.add( rotated.z.mul( sc ) ) );

		const nLocal = safeNorm( rotateYXZ( normalGeometry.div( vec3( 1, iShape.y.max( 0.18 ), 1 ) ), yaw, tilt, float( 0 ) ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz ) );
		const vSurf = varying( p0 );
		const vCol = varying( iCol.rgb );
		const vMeta = varying( vec4( iCol.w, iShape.z, r2, ang ) );

		const nWorld = safeNorm( vNorm );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );
		const sp = vSurf;

		// Saturated chlorophyll chloroplast discs with darker internal grana stacks, plus
		// translucent plant cell nuclei showing a crisp nuclear envelope and round nucleolus.
		const isNucFrag = smoothstep( 0.5, 0.8, vMeta.x );
		const granaDots = smoothstep( 0.06, 0.28, voronoi2( sp.xz.mul( 4.4 ).add( vec2( vMeta.y.mul( 7.0 ), 0 ) ), float( 0.72 ) ).x ).oneMinus();
		const chloroDepth = float( 0.68 ).add( granaDots.mul( 0.62 ) ).add( vMeta.z.mul( 0.22 ) );
		const chloroLit = transmittedShade( vCol, chloroDepth, nWorld, viewDir, float( 0.92 ) );

		const nucleolusDist = sp.xz.sub( vec2( 0.22, - 0.14 ) ).length();
		const nucleolus = smoothstep( 0.22, 0.34, nucleolusDist ).oneMinus();
		const chromatin = fbm2( sp.xz.mul( 5.5 ).add( vec2( vMeta.y.mul( 11.0 ), 0 ) ), shared.extras.w ).mul( 0.5 ).add( 0.5 );
		const nucEnvelope = smoothstep( 0.76, 0.94, vMeta.z );
		const nucDepth = float( 0.42 ).add( chromatin.mul( 0.28 ) ).add( nucleolus.mul( 0.85 ) ).add( nucEnvelope.mul( 0.45 ) );
		const nucTint = mix( vCol, shared.trueColor.mul( 0.82 ), nucleolus.mul( 0.65 ) );
		const nucleusLit = transmittedShade( nucTint, nucDepth, nWorld, viewDir, float( 0.9 ) );
		const leafBodyLit = mix( chloroLit, nucleusLit, isNucFrag );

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
		const plastidCore = smoothstep( 0.22, 0.68, vMeta.z ).oneMinus().mul( 0.72 );
		const diatomTint = mix( vec3( 0.82, 0.95, 0.97 ), vCol, plastidCore );
		const diatomLit = transmittedShade( diatomTint, float( 0.55 ).add( silicaPattern.mul( 0.45 ) ), nWorld, viewDir, float( 1.0 ) )
			.mul( silicaPattern.mul( 0.34 ).oneMinus() );

		// Mineral crystal growth island.
		const islandSteps = crystalSteps( vMeta.z.mul( 2.2 ), float( 4.0 ), shared.habit.y ).y;
		const mineralLit = transmittedShade( vCol, float( 0.62 ).add( islandSteps.mul( 0.32 ) ), nWorld, viewDir, float( 0.9 ) )
			.mul( islandSteps.mul( 0.32 ).oneMinus() );

		const lit = mix( mix( mineralLit, leafBodyLit, isLeaf ), diatomLit, isWater );
		const semDetail = mix(
			mix( islandSteps.mul( 0.85 ).add( 0.25 ), mix( granaDots.mul( 0.7 ).add( 0.3 ), nucEnvelope.max( nucleolus ).mul( 0.8 ), isNucFrag ), isLeaf ),
			silicaPattern.mul( 0.95 ).add( 0.2 ),
			isWater
		).clamp( 0, 1 );

		bodyMat.colorNode = applyRegime( lit, lit, nWorld, viewDir, semDetail, shared.trueColor, shared );
		bodyMat.opacityNode = shared.weight.mul( mix( mix( float( 0.96 ), float( 0.9 ), isNucFrag.mul( isLeaf ) ), float( 0.88 ), isWater ) );

	}

	const bodyMesh = new THREE.Mesh( bodyBuf.geometry, bodyMat );
	bodyMesh.name = 'Microscope cells and diatoms';
	bodyMesh.renderOrder = - 19;
	bodyMesh.frustumCulled = false;
	bodyMesh.raycast = () => {};
	group.add( bodyMesh );

	// --- 3C. Bacteria rods & spheres (seawater), fine cytoplasmic vesicles (leaf), micro-crystallites ---
	const SMALL_COUNT = 300;
	const smallBuf = instancedFrom( new THREE.IcosahedronGeometry( 1, 1 ), SMALL_COUNT );
	const smallMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: true, depthWrite: false } );
	{

		const iPos = attribute( 'iPos', 'vec4' ); // x, y, z, scale
		const iShape = attribute( 'iShape', 'vec4' ); // yaw, lengthRatio, phase, tile
		const iCol = attribute( 'iCol', 'vec4' ); // r, g, b, isRod

		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;
		const tile = iShape.w.max( 0.5 );

		const t = shared.time;
		const ph = iShape.z.mul( TAU );
		const jitter = vec2(
			sin( t.mul( 2.9 ).add( ph ) ).mul( 0.045 ).add( cos( t.mul( 5.3 ).add( ph.mul( 2.1 ) ) ).mul( 0.018 ) ),
			cos( t.mul( 2.4 ).add( ph.mul( 1.7 ) ) ).mul( 0.045 ).add( sin( t.mul( 4.7 ).add( ph ) ).mul( 0.018 ) )
		).mul( isWater.add( isLeaf.mul( 0.45 ) ) );

		const relXZ = wrapCentered( iPos.xz.add( jitter ).sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.8, 0.98, edgeR ).oneMinus();

		const p0 = positionGeometry;
		const shaped = vec3( p0.x.mul( iShape.y ), p0.y.mul( 0.72 ), p0.z.mul( 0.72 ) );
		const wiggle = sin( t.mul( 4.2 ).add( ph ) ).mul( 0.35 ).mul( isWater ).mul( iCol.w );
		const yaw = iShape.x.add( wiggle );
		const rotated = rotateYXZ( shaped, yaw, sin( ph ).mul( 0.22 ), float( 0 ) );
		const sc = iPos.w.mul( tileFade );
		const sink = shared.flatten.mul( 0.004 );
		const yOut = rotated.y.mul( sc ).add( iPos.y ).mul( shared.flatten.oneMinus() ).sub( sink );
		smallMat.positionNode = vec3( relXZ.x.add( rotated.x.mul( sc ) ), yOut, relXZ.y.add( rotated.z.mul( sc ) ) );

		const nLocal = safeNorm( rotateYXZ( normalGeometry, yaw, sin( ph ).mul( 0.22 ), float( 0 ) ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz ) );
		const vCol = varying( iCol.rgb );

		const nWorld = safeNorm( vNorm );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );
		const lit = transmittedShade( vCol, float( 0.72 ), nWorld, viewDir, float( 0.95 ) );

		smallMat.colorNode = applyRegime( lit, lit, nWorld, viewDir, float( 0.7 ), shared.trueColor, shared );
		smallMat.opacityNode = shared.weight.mul( mix( float( 0.88 ), float( 0.72 ), isLeaf ) );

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

			// Populate every 1.60 x 1.00 brick plant cell inside the 16 x 16 tile with a
			// translucent nucleus plus saturated emerald-green chloroplasts streaming around
			// its clear central vacuole. Cell (0, 0) sits centred at (0.0, -0.20) for s = -5.
			let idx = 0;
			for ( let row = - 8; row < 8 && idx < BODY_COUNT; row ++ ) {

				const shift = ( row & 1 ) ? 0.8 : 0.0;
				const cz = ( row + 0.5 ) * 1.0 - 0.7;
				for ( let col = - 5; col < 5 && idx < BODY_COUNT; col ++ ) {

					const cx = ( col + 0.5 ) * 1.6 - shift - 0.8;
					const isHeroCell = row === 0 && col === 0;
					const isNear = Math.abs( row ) <= 1 && Math.abs( col ) <= 1;

					// One translucent nucleus tucked beside the central vacuole in every cell.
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
						bCol[ idx * 4 + 3 ] = 1.0; // nucleus subtype
						idx ++;

					}

					// Streaming chloroplasts orbiting the inner perimeter of the cell wall.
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

						// Vivid saturated chlorophyll transmittance colour (preserves alien foliage hues too).
						cTmp.copy( profile.trueColor ).lerp( profile.accentColor, rand() * 0.18 );
						boostTransmittance( cTmp, 1.65, 0.46 + rand() * 0.14, 0.018 );
						bCol[ idx * 4 ] = cTmp.r;
						bCol[ idx * 4 + 1 ] = cTmp.g;
						bCol[ idx * 4 + 2 ] = cTmp.b;
						bCol[ idx * 4 + 3 ] = 0.0; // chloroplast subtype

					}

				}

			}

			bodyBuf.geometry.instanceCount = idx;

		} else if ( profile.isWater ) {

			// Centric wheel diatoms and pennate boat diatoms across coarse (16) and fine (4) tiles.
			const count = 260;
			for ( let i = 0; i < count; i ++ ) {

				const fineTier = i >= 140;
				const tile = fineTier ? 4.0 : 16.0;
				const pennate = rand() < 0.54 ? 1 : 0;
				const x = i === 0 ? 0.28 : ( rand() - 0.5 ) * tile;
				const z = i === 0 ? - 0.22 : ( rand() - 0.5 ) * tile;
				const scale = fineTier ? 0.11 + rand() * 0.22 : 0.42 + rand() * 0.95;

				bPos[ i * 4 ] = x;
				bPos[ i * 4 + 1 ] = 0.018 + rand() * 0.065;
				bPos[ i * 4 + 2 ] = z;
				bPos[ i * 4 + 3 ] = scale;

				bShape[ i * 4 ] = rand() * TAU;
				bShape[ i * 4 + 1 ] = 0.8 + rand() * 0.3;
				bShape[ i * 4 + 2 ] = rand();
				bShape[ i * 4 + 3 ] = tile;

				// Vivid golden-amber and emerald-teal diatom plastids inside glassy silica frustules.
				if ( rand() < 0.65 ) cTmp.setRGB( 0.58 + rand() * 0.22, 0.44 + rand() * 0.2, 0.05 + rand() * 0.08 );
				else cTmp.setRGB( 0.08 + rand() * 0.1, 0.58 + rand() * 0.2, 0.46 + rand() * 0.22 );
				bCol[ i * 4 ] = cTmp.r;
				bCol[ i * 4 + 1 ] = cTmp.g;
				bCol[ i * 4 + 2 ] = cTmp.b;
				bCol[ i * 4 + 3 ] = pennate;

			}

			bodyBuf.geometry.instanceCount = count;

		} else {

			// Stepped crystal growth islands & micro-inclusions across two tiles.
			const count = 260;
			for ( let i = 0; i < count; i ++ ) {

				const fineTier = i >= 130;
				const tile = fineTier ? 4.0 : 16.0;
				const x = ( rand() - 0.5 ) * tile;
				const z = ( rand() - 0.5 ) * tile;
				const scale = fineTier ? 0.07 + rand() * 0.2 : 0.38 + rand() * 1.1;

				bPos[ i * 4 ] = x;
				bPos[ i * 4 + 1 ] = 0.012 + rand() * 0.032;
				bPos[ i * 4 + 2 ] = z;
				bPos[ i * 4 + 3 ] = scale;

				const orient = profile.spec.symmetry > 0 ? Math.floor( rand() * profile.spec.symmetry ) * ( TAU / profile.spec.symmetry ) : rand() * TAU;
				bShape[ i * 4 ] = orient;
				bShape[ i * 4 + 1 ] = 0.5 + rand() * 0.42;
				bShape[ i * 4 + 2 ] = rand();
				bShape[ i * 4 + 3 ] = tile;

				cTmp.copy( profile.trueColor ).lerp( profile.accentColor, rand() * 0.4 );
				boostTransmittance( cTmp, 1.25, 0.58 + rand() * 0.22, 0.06 );
				bCol[ i * 4 ] = cTmp.r;
				bCol[ i * 4 + 1 ] = cTmp.g;
				bCol[ i * 4 + 2 ] = cTmp.b;
				bCol[ i * 4 + 3 ] = 0.0;

			}

			bodyBuf.geometry.instanceCount = count;

		}

		bodyBuf.posAttr.needsUpdate = true;
		bodyBuf.shapeAttr.needsUpdate = true;
		bodyBuf.colAttr.needsUpdate = true;

		// Populate fine sub-10 um bodies spread cleanly across full-viewport tiles (never bunched
		// into a small square at centre): bacteria rods & spheres in seawater, subtle cytoplasmic
		// organelles in leaf, and micro-crystallites in minerals.
		const sPos = smallBuf.pos, sShape = smallBuf.shape, sCol = smallBuf.col;
		const smallActive = profile.isLeaf ? 140 : SMALL_COUNT;
		for ( let i = 0; i < smallActive; i ++ ) {

			const fineTier = i >= smallActive * 0.55;
			const tile = fineTier ? 2.8 : 14.0;
			const x = ( rand() - 0.5 ) * tile;
			const z = ( rand() - 0.5 ) * tile;
			const isRod = profile.isWater ? ( rand() < 0.56 ? 1 : 0 ) : ( rand() < 0.22 ? 1 : 0 );
			let scale = fineTier ? 0.012 + rand() * 0.022 : 0.032 + rand() * 0.056;
			if ( profile.isLeaf ) scale *= 0.65;
			if ( profile.isWater ) scale *= 1.1;

			sPos[ i * 4 ] = x;
			sPos[ i * 4 + 1 ] = 0.014 + rand() * 0.036;
			sPos[ i * 4 + 2 ] = z;
			sPos[ i * 4 + 3 ] = scale;

			sShape[ i * 4 ] = rand() * TAU;
			sShape[ i * 4 + 1 ] = isRod ? 2.4 + rand() * 1.4 : 0.92 + rand() * 0.24;
			sShape[ i * 4 + 2 ] = rand();
			sShape[ i * 4 + 3 ] = tile;

			if ( profile.isWater ) {

				cTmp.setRGB( 0.26 + rand() * 0.22, 0.56 + rand() * 0.24, 0.52 + rand() * 0.26 );

			} else if ( profile.isLeaf ) {

				cTmp.copy( profile.trueColor ).lerp( profile.accentColor, 0.28 + rand() * 0.35 );
				boostTransmittance( cTmp, 1.45, 0.56, 0.04 );

			} else {

				cTmp.copy( profile.trueColor ).lerp( profile.accentColor, rand() * 0.5 );
				boostTransmittance( cTmp, 1.2, 0.64, 0.08 );

			}

			sCol[ i * 4 ] = cTmp.r;
			sCol[ i * 4 + 1 ] = cTmp.g;
			sCol[ i * 4 + 2 ] = cTmp.b;
			sCol[ i * 4 + 3 ] = isRod;

		}

		smallBuf.posAttr.needsUpdate = true;
		smallBuf.shapeAttr.needsUpdate = true;
		smallBuf.colAttr.needsUpdate = true;
		smallBuf.geometry.instanceCount = smallActive;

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

			applyFrameUniforms( shared, frame, bounds.top, bounds.bottom, 0.35 );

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
// Scanning electron microscope look: near-black void, mid-grey surfaces, crisp bright rims.
// =============================================================================

function createNanoscaleLayer() {

	const group = new THREE.Group();
	group.name = 'Micro nanoscale';
	const shared = createSharedUniforms();
	const bounds = { ...DEFAULT_STEPS.nanoscale };

	// Calibrated linear-space SEM shading:
	// - Near-black background void (linear ~0.005 -> sRGB ~0.09)
	// - Mid-grey matte surfaces facing camera (linear 0.06..0.15 -> sRGB 0.28..0.42)
	// - Crisp bright white rims (linear 0.65..0.94 -> sRGB 0.82..0.97) ONLY where
	//   curved surfaces turn steeply away from the camera or on thin step/lamella edges.
	// flatFloor avoids view-grazing brightening on the flat substrate background.
	const semShade = ( nWorld, viewDir, edgeBoost, cavity, surfaceTex, tint, flatFloor = false ) => {

		const ndv = abs( nWorld.dot( viewDir ) ).clamp( 0, 1 );
		const rim = flatFloor ? float( 0.0 ) : safePow( ndv.oneMinus(), 3.2 );
		const detDir = safeNorm( vec3( - 0.58, 0.68, 0.44 ) );
		const detector = max( nWorld.dot( detDir ), 0.0 );

		const val = flatFloor
			? float( 0.005 )
				.add( cavity.mul( 0.095 ) )
				.add( surfaceTex.mul( 0.022 ) )
				.add( edgeBoost.mul( 0.56 ) )
				.clamp( 0.004, 0.88 )
			: float( 0.016 )
				.add( detector.mul( 0.135 ).mul( cavity ) )
				.add( surfaceTex.mul( 0.028 ) )
				.add( rim.mul( 0.8 ) )
				.add( edgeBoost.mul( 0.24 ).mul( rim.mul( 0.72 ).add( 0.28 ) ) )
				.clamp( 0.005, 0.95 );
		const semMono = vec3( val );

		// Subtle wavelength-drain optical tail at the top overlap (s ~ -5.9) while keeping full SEM
		// greyscale throughout the electron view (s <= -6.4) and transitioning into label tints near -8.
		const drained = semMono.mul( mix( vec3( 1.0 ), tint.mul( 1.45 ).add( vec3( 0.2 ) ), 0.58 ) ).mul( shared.keep );
		const keepPeak = max( shared.keep.x, max( shared.keep.y, shared.keep.z ) );
		const monoMix = max( shared.grey, smoothstep( 0.0, 0.16, keepPeak ).oneMinus() );
		const afterGrey = mix( drained, semMono, monoMix );
		const labeled = mix( semMono, semMono.mul( tint ).mul( 1.6 ), 0.62 );
		return mix( afterGrey, labeled, shared.labels );

	};

	// --- 4A. Nanoscale substrate (crystal nanosteps / stroma lamellae / dark liquid bulk) ---
	const nanoGeo = skirtPlaneGeometry( 96, 14, 170, 3.6 );
	const nanoMat = new THREE.MeshBasicNodeMaterial( { transparent: true, depthTest: false, depthWrite: false } );
	{

		const p = positionGeometry.xz.add( shared.pan );
		const seedZ = shared.extras.w;
		const isLeaf = shared.mode.x;
		const isWater = shared.mode.y;

		const cf = crystalField( p.mul( 0.85 ), shared.habit.x, seedZ );
		const steps = crystalSteps( cf, float( 10.0 ), shared.habit.y.max( 0.45 ) );
		const yOut = mix( steps.x.mul( 0.09 ), float( 0.0 ), max( isLeaf, isWater ) ).mul( shared.flatten.oneMinus() );
		nanoMat.positionNode = vec3( positionGeometry.x, yOut, positionGeometry.z );

		const vCoord = varying( p );
		const fp = vCoord;

		// Minerals: sharp multi-scale crystal step edges + emerging atomic rows near 5 nm.
		const coarseSteps = crystalSteps( crystalField( fp.mul( 0.85 ), shared.habit.x, seedZ ), float( 10.0 ), shared.habit.y.max( 0.5 ) );
		const fineSteps = crystalSteps( crystalField( fp.mul( 5.2 ), shared.habit.x, seedZ.add( 5.4 ) ), float( 8.0 ), shared.habit.y.max( 0.6 ) );
		const rowPhase = fp.x.mul( 64.0 ).add( fp.y.mul( 37.0 ).mul( smoothstep( 4.5, 5.5, shared.habit.x ) ) );
		const atomicRows = sin( rowPhase ).mul( 0.5 ).add( 0.5 ).mul( smoothstep( 0.55, 0.98, shared.reveal ) ).mul( 0.16 );
		const mineralEdge = max( coarseSteps.y, fineSteps.y.mul( 0.82 ) );
		const mineralBody = coarseSteps.x.mul( 0.55 ).add( fineSteps.x.mul( 0.25 ) ).add( 0.18 );
		const mineralTex = atomicRows.add( fbm2( fp.mul( 18.0 ), seedZ ).mul( 0.25 ).add( 0.25 ) );

		// Leaf: near-black stroma background bridged by crisp mid-grey stroma lamellae
		// ribbons with bright thin SEM rims at both 300 nm (s = -6.5) and 30 nm (s = -7.5).
		const lamWarpA = fbm2( fp.mul( 0.55 ), seedZ ).mul( 1.65 );
		const lamWaveA = sin( fp.x.mul( 1.25 ).add( fp.y.mul( 0.42 ) ).add( lamWarpA ) );
		const lamBodyA = smoothstep( 0.0, 0.26, abs( lamWaveA ) ).oneMinus();
		const lamRimA = smoothstep( 0.0, 0.048, abs( abs( lamWaveA ).sub( 0.24 ) ) ).oneMinus();

		const lamWarpB = fbm2( fp.mul( 2.8 ), seedZ.add( 6.1 ) ).mul( 1.4 );
		const lamWaveB = sin( fp.y.mul( 4.6 ).sub( fp.x.mul( 2.1 ) ).add( lamWarpB ) );
		const lamBodyB = smoothstep( 0.0, 0.22, abs( lamWaveB ) ).oneMinus();
		const lamRimB = smoothstep( 0.0, 0.042, abs( abs( lamWaveB ).sub( 0.2 ) ) ).oneMinus();

		const lamBody = max( lamBodyA.mul( 0.88 ), lamBodyB.mul( 0.62 ) );
		const leafEdge = max( lamRimA.mul( 0.92 ), lamRimB.mul( 0.72 ) );
		const stromaGrain = fbm2( fp.mul( 26.0 ), seedZ.add( 2.1 ) ).mul( 0.5 ).add( 0.5 ).mul( lamBody.mul( 0.75 ).add( 0.12 ) );

		// Seawater: near-black fluid void with faint rapidly jostling thermal density ridges.
		const t = shared.time;
		const thermA = fbm2( fp.mul( 2.8 ).add( vec2( t.mul( 0.95 ), t.mul( - 0.72 ) ) ), seedZ.add( t.mul( 0.45 ) ) );
		const thermB = voronoi2( fp.mul( 6.8 ).sub( vec2( t.mul( 0.65 ), t.mul( 0.88 ) ) ), float( 0.92 ) );
		const waterEdge = smoothstep( 0.0, 0.14, thermB.y ).oneMinus().mul( 0.22 );
		const waterBody = thermA.mul( 0.5 ).add( 0.5 ).mul( 0.16 );

		const eps = float( 0.02 );
		const nx = crystalField( fp.add( vec2( eps, 0 ) ).mul( 0.85 ), shared.habit.x, seedZ )
			.sub( crystalField( fp.sub( vec2( eps, 0 ) ).mul( 0.85 ), shared.habit.x, seedZ ) );
		const nz = crystalField( fp.add( vec2( 0, eps ) ).mul( 0.85 ), shared.habit.x, seedZ )
			.sub( crystalField( fp.sub( vec2( 0, eps ) ).mul( 0.85 ), shared.habit.x, seedZ ) );
		const nMineral = safeNorm( vec3( nx.negate().mul( mineralEdge.mul( 4.0 ).add( 0.35 ) ), float( 1.0 ), nz.negate().mul( mineralEdge.mul( 4.0 ).add( 0.35 ) ) ) );
		const nLeaf = safeNorm( vec3( leafEdge.mul( 0.9 ), float( 1.0 ), lamBody.mul( 0.35 ) ) );
		const nWater = safeNorm( vec3( thermA.mul( 0.65 ), float( 1.0 ), thermB.x.sub( 0.4 ).mul( 0.65 ) ) );

		const nLocal = mix( mix( nMineral, nLeaf, isLeaf ), nWater, isWater );
		const nWorld = safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );

		const edgeBoost = mix( mix( mineralEdge, leafEdge, isLeaf ), waterEdge, isWater ).clamp( 0, 1 );
		const cavity = mix( mix( mineralBody, lamBody, isLeaf ), waterBody, isWater ).clamp( 0, 1 );
		const surfTex = mix( mix( mineralTex, stromaGrain, isLeaf ), thermA.mul( 0.25 ).add( 0.25 ), isWater ).clamp( 0, 1 );
		// Subtle SEM detector shot noise.
		const shotNoise = hash21( floor( screenUV.mul( 960.0 ) ) ).sub( 0.5 ).mul( 0.012 );

		nanoMat.colorNode = semShade( nWorld, viewDir, edgeBoost, cavity, surfTex, shared.trueColor, true ).add( vec3( shotNoise ) ).max( 0 );
		nanoMat.opacityNode = shared.weight;

	}

	const nanoMesh = new THREE.Mesh( nanoGeo, nanoMat );
	nanoMesh.name = 'Nanoscale substrate';
	nanoMesh.renderOrder = - 10;
	nanoMesh.frustumCulled = false;
	nanoMesh.raycast = () => {};
	group.add( nanoMesh );

	// --- 4B. Thylakoid coin stacks (leaf), stepped crystal nano-terraces, jostling fluid clusters ---
	const FEAT_COUNT = 640;
	const featBuf = instancedFrom( new THREE.SphereGeometry( 1, 28, 16 ), FEAT_COUNT );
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
		const jAmp = mix( float( 0.18 ), float( 0.055 ), iCol.w ).mul( isWater );
		const jostle = vec3(
			sin( t.mul( jSpeed ).add( ph ) ).add( cos( t.mul( jSpeed.mul( 1.73 ) ).add( ph.mul( 2.3 ) ) ).mul( 0.45 ) ),
			cos( t.mul( jSpeed.mul( 1.29 ) ).add( ph.mul( 1.4 ) ) ).mul( 0.5 ),
			cos( t.mul( jSpeed.mul( 0.91 ) ).add( ph.mul( 3.1 ) ) ).add( sin( t.mul( jSpeed.mul( 1.51 ) ).sub( ph ) ).mul( 0.45 ) )
		).mul( jAmp );

		const relXZ = wrapCentered( iPos.xz.add( jostle.xz ).sub( shared.pan ), tile );
		const edgeR = max( abs( relXZ.x ), abs( relXZ.y ) ).div( tile.mul( 0.5 ) );
		const tileFade = smoothstep( 0.8, 0.98, edgeR ).oneMinus();

		const p0 = positionGeometry;
		const ang = p0.z.atan( p0.x.add( 0.000001 ) );

		// Leaf: bevelled coin-like thylakoid discs with flat tops and rounded SEM-catching rims.
		const coinH = float( 0.18 );
		const coinExp = float( 0.34 );
		const coinY = sign( p0.y ).mul( safePow( abs( p0.y ), coinExp ) ).mul( coinH );
		const thylakoidPos = vec3( p0.x, coinY, p0.z );
		// Exact analytical outward normal of the bevelled coin: flat along +Y on the top face
		// (mid-grey in SEM) and sweeping sharply to horizontal ONLY along the narrow coin rim.
		const coinN = safeNorm( vec3(
			p0.x.mul( coinH.mul( coinExp ) ),
			sign( p0.y ).mul( safePow( abs( p0.y ), float( 2.0 ).sub( coinExp ) ) ),
			p0.z.mul( coinH.mul( coinExp ) )
		) );

		// Minerals: flat-topped crystal step blocks shaped to crystal symmetry with crisp bevel normals.
		const hexOutline = float( 0.866 ).div( cos( abs( fract( ang.div( TAU / 6.0 ).add( 0.5 ) ).sub( 0.5 ) ).mul( TAU / 6.0 ) ).max( 0.45 ) ).clamp( 0.78, 1.12 );
		const isHex = smoothstep( 4.5, 5.5, shared.habit.x );
		const isBox = smoothstep( 2.8, 3.6, shared.habit.x ).mul( isHex.oneMinus() );
		const boxXZ = vec2( sign( p0.x ).mul( safePow( abs( p0.x ), 0.36 ) ), sign( p0.z ).mul( safePow( abs( p0.z ), 0.36 ) ) );
		const minXZ = mix( mix( p0.xz, boxXZ, isBox ), p0.xz.mul( hexOutline ), isHex );
		const blockH = iCol.x.max( 0.1 );
		const blockExp = float( 0.32 );
		const stepBlockY = sign( p0.y ).mul( safePow( abs( p0.y ), blockExp ) ).mul( blockH );
		const mineralPos = vec3( minXZ.x, stepBlockY, minXZ.y );
		const mineralN = safeNorm( vec3(
			p0.x.mul( blockH.mul( blockExp ) ),
			sign( p0.y ).mul( safePow( abs( p0.y ), float( 2.0 ).sub( blockExp ) ) ),
			p0.z.mul( blockH.mul( blockExp ) )
		) );

		// Seawater: softly deforming globular thermal clusters & hydrated salt ion shells.
		const squash = sin( t.mul( 3.8 ).add( ph ) ).mul( 0.1 ).add( 1.0 );
		const waterPos = vec3( p0.x.mul( squash ), p0.y.div( squash ), p0.z.mul( squash ) );
		const waterN = safeNorm( vec3( normalGeometry.x.div( squash ), normalGeometry.y.mul( squash ), normalGeometry.z.div( squash ) ) );

		const shaped = mix( mix( mineralPos, thylakoidPos, isLeaf ), waterPos, isWater );
		const nShaped = safeNorm( mix( mix( mineralN, coinN, isLeaf ), waterN, isWater ) );

		const rotated = rotateYXZ( shaped, iShape.x, iShape.y, iShape.z );
		const sc = iPos.w.mul( tileFade );
		const sink = shared.flatten.mul( 0.05 );
		const yOut = rotated.y.mul( sc ).add( iPos.y ).add( jostle.y ).mul( shared.flatten.oneMinus() ).sub( sink );
		featMat.positionNode = vec3( relXZ.x.add( rotated.x.mul( sc ) ), yOut, relXZ.y.add( rotated.z.mul( sc ) ) );

		const nLocal = safeNorm( rotateYXZ( nShaped, iShape.x, iShape.y, iShape.z ) );
		const vNorm = varying( safeNorm( modelWorldMatrix.mul( vec4( nLocal, 0 ) ).xyz ) );
		const vSurf = varying( p0 );
		const vMeta = varying( vec4( iCol.y, iCol.z, iCol.w, 0 ) );

		const nWorld = safeNorm( vNorm );
		const viewDir = safeNorm( cameraPosition.sub( positionWorld ) );

		// Keep the bright secondary-electron rim tight around the narrow outer coin/step perimeter
		// (r > 0.88) while keeping flat top surfaces crisp matte mid-grey with subtle membrane grain.
		const rDisc = safeSqrt( vSurf.x.mul( vSurf.x ).add( vSurf.z.mul( vSurf.z ) ) );
		const tightRim = smoothstep( 0.86, 0.99, rDisc );
		const membraneTex = mx_noise_float( vSurf.mul( 11.0 ).add( vec3( vMeta.x.mul( 13.0 ), 0, shared.extras.w ) ) ).mul( 0.5 ).add( 0.5 );
		// Subtle ambient occlusion between stacked coins makes every groove between discs crisp.
		const stackAO = smoothstep( - 0.35, 0.25, vSurf.y ).mul( 0.55 ).add( 0.45 );
		const cavity = mix( stackAO.mul( 0.9 ), float( 0.52 ), isWater );
		const edgeBoost = mix(
			mix( tightRim.mul( 0.72 ), tightRim.mul( 0.92 ), isLeaf ),
			vMeta.y.mul( 0.35 ).add( 0.15 ),
			isWater
		).clamp( 0, 1 );
		const labelTint = mix( shared.trueColor, shared.accentColor, vMeta.y.mul( 0.65 ) );

		featMat.colorNode = semShade( nWorld, viewDir, edgeBoost, cavity, membraneTex, labelTint, false );
		featMat.opacityNode = shared.weight.mul( mix( float( 1.0 ), float( 0.84 ), isWater ) );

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
		fineMat.colorNode = semShade( nWorld, viewDir, vMeta.x, float( 0.72 ), float( 0.4 ), labelTint, false );
		fineMat.opacityNode = shared.weight.mul( mix( float( 1.0 ), float( 0.78 ), isWater ) );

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

		const rand = seeded( profile.seed ^ 0x27d4eb2d );
		const fPos = featBuf.pos, fShape = featBuf.shape, fCol = featBuf.col;

		// Track top-disc anchors so leaf membrane particles can sit right on the thylakoids.
		const stackAnchors = [];

		if ( profile.isLeaf ) {

			// Three camera-safe tiers of chloroplast grana (stacks of coin-like thylakoid discs):
			// - Coarse stacks (tile 16, r >= 2.25, y <= 1.15) frame the outer s = -6.5 (316 nm) view.
			// - Medium stacks (tile 16, r in [1.05, 1.9], y <= 0.48) bridge the s = -6.5 midground.
			// - Fine stacks (tile 2.4, y <= 0.15) fill s = -7.5 (31.6 nm) well below camY = 0.22.
			let idx = 0;

			// Coarse tier: 24 stacks x 10 coins, strictly clear of the s = -7.5 centre zone.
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

				// Exact rotated basis from rotateYXZ so coins stack flush along their shared axis.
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

			// Medium midground ring: 10 stacks x 8 coins at r in [1.05, 1.95] for s = -6.5 richness.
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

			// Fine tier: 36 compact grana stacks inside tile = 2.4 framing s = -7.5 (31.6 nm).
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

			// Ceaselessly jostling 3D bulk of liquid water clusters + hydrated salt ions.
			for ( let i = 0; i < FEAT_COUNT; i ++ ) {

				const fineTier = i >= 280;
				const tile = fineTier ? 2.0 : 14.0;
				let x = ( rand() - 0.5 ) * tile;
				let z = ( rand() - 0.5 ) * tile;
				if ( ! fineTier && Math.hypot( x, z ) < 1.2 ) {

					const a = rand() * TAU;
					const r = 1.25 + rand() * 5.0;
					x = Math.cos( a ) * r;
					z = Math.sin( a ) * r;

				}

				const y = fineTier ? ( rand() - 0.55 ) * 0.18 : ( rand() - 0.45 ) * 0.85;
				const ion = profile.salt > 0.05 && rand() < 0.14 * profile.salt ? 1 : 0;
				const scale = ( fineTier ? 0.026 + rand() * 0.044 : 0.18 + rand() * 0.28 ) * ( ion ? 1.3 : 1.0 );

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

			// Stepped nanoscale crystal terraces, growth pyramids & cleaved nanosteps across
			// three camera-safe tiers (coarse outside r >= 2.2, midground ring, fine for s = -7.5).
			let idx = 0;
			const coarseMounds = 36;
			for ( let m = 0; m < coarseMounds && idx < FEAT_COUNT; m ++ ) {

				const tile = 16.0;
				const layers = 6;
				let cx, cz;
				if ( m < 8 ) {

					const a = ( m / 8 ) * TAU + 0.25 + ( rand() - 0.5 ) * 0.2;
					const dist = 2.4 + rand() * 1.1;
					cx = Math.cos( a ) * dist;
					cz = Math.sin( a ) * dist - 0.4;

				} else {

					cx = ( rand() - 0.5 ) * tile;
					cz = ( rand() - 0.5 ) * tile;

				}

				if ( Math.hypot( cx, cz ) < 2.2 || Math.hypot( cx, cz - 0.18 ) < 2.2 ) {

					const a = rand() * TAU;
					const r = 2.35 + rand() * 5.0;
					cx = Math.cos( a ) * r;
					cz = Math.sin( a ) * r;

				}

				const baseR = 0.54 + rand() * 0.85;
				const orient = profile.spec.symmetry > 0 ? Math.floor( rand() * profile.spec.symmetry ) * ( TAU / profile.spec.symmetry ) : rand() * TAU;

				for ( let l = 0; l < layers && idx < FEAT_COUNT; l ++, idx ++ ) {

					const shrink = 1 - ( l / layers ) * 0.76;
					const r = baseR * shrink;
					const h = baseR * ( 0.055 + 0.03 * ( 1 - profile.spec.cleavage ) );
					fPos[ idx * 4 ] = cx + ( rand() - 0.5 ) * baseR * 0.1 * l;
					fPos[ idx * 4 + 1 ] = 0.02 + l * h * 0.95;
					fPos[ idx * 4 + 2 ] = cz + ( rand() - 0.5 ) * baseR * 0.1 * l;
					fPos[ idx * 4 + 3 ] = r;

					fShape[ idx * 4 ] = orient;
					fShape[ idx * 4 + 1 ] = ( rand() - 0.5 ) * 0.05 * ( 1 - profile.spec.cleavage );
					fShape[ idx * 4 + 2 ] = ( rand() - 0.5 ) * 0.05 * ( 1 - profile.spec.cleavage );
					fShape[ idx * 4 + 3 ] = tile;

					fCol[ idx * 4 ] = 0.14 + ( 1 - profile.spec.cleavage ) * 0.1;
					fCol[ idx * 4 + 1 ] = rand();
					fCol[ idx * 4 + 2 ] = 0;
					fCol[ idx * 4 + 3 ] = 0;

				}

			}

			const midMounds = 12;
			for ( let m = 0; m < midMounds && idx < FEAT_COUNT; m ++ ) {

				const tile = 16.0;
				const layers = 6;
				const a = ( m / midMounds ) * TAU + 0.2 + ( rand() - 0.5 ) * 0.2;
				const dist = 1.15 + rand() * 0.7;
				const cx = Math.cos( a ) * dist;
				const cz = Math.sin( a ) * dist - 0.25;
				const baseR = 0.28 + rand() * 0.18;
				const orient = profile.spec.symmetry > 0 ? Math.floor( rand() * profile.spec.symmetry ) * ( TAU / profile.spec.symmetry ) : rand() * TAU;

				for ( let l = 0; l < layers && idx < FEAT_COUNT; l ++, idx ++ ) {

					const shrink = 1 - ( l / layers ) * 0.76;
					const r = baseR * shrink;
					const h = baseR * ( 0.06 + 0.03 * ( 1 - profile.spec.cleavage ) );
					fPos[ idx * 4 ] = cx + ( rand() - 0.5 ) * baseR * 0.1 * l;
					fPos[ idx * 4 + 1 ] = 0.015 + l * h * 0.92;
					fPos[ idx * 4 + 2 ] = cz + ( rand() - 0.5 ) * baseR * 0.1 * l;
					fPos[ idx * 4 + 3 ] = r;

					fShape[ idx * 4 ] = orient;
					fShape[ idx * 4 + 1 ] = ( rand() - 0.5 ) * 0.04 * ( 1 - profile.spec.cleavage );
					fShape[ idx * 4 + 2 ] = ( rand() - 0.5 ) * 0.04 * ( 1 - profile.spec.cleavage );
					fShape[ idx * 4 + 3 ] = tile;

					fCol[ idx * 4 ] = 0.14 + ( 1 - profile.spec.cleavage ) * 0.1;
					fCol[ idx * 4 + 1 ] = rand();
					fCol[ idx * 4 + 2 ] = 0;
					fCol[ idx * 4 + 3 ] = 0;

				}

			}

			const fineMounds = 48;
			for ( let m = 0; m < fineMounds && idx < FEAT_COUNT; m ++ ) {

				const tile = 2.4;
				const layers = 6;
				const cx = m === 0 ? - 0.18 : m === 1 ? 0.2 : m === 2 ? - 0.02 : ( rand() - 0.5 ) * tile;
				const cz = m === 0 ? - 0.16 : m === 1 ? - 0.14 : m === 2 ? - 0.34 : ( rand() - 0.5 ) * tile;
				const baseR = 0.1 + rand() * 0.14;
				const orient = profile.spec.symmetry > 0 ? Math.floor( rand() * profile.spec.symmetry ) * ( TAU / profile.spec.symmetry ) : rand() * TAU;

				for ( let l = 0; l < layers && idx < FEAT_COUNT; l ++, idx ++ ) {

					const shrink = 1 - ( l / layers ) * 0.76;
					const r = baseR * shrink;
					const h = baseR * ( 0.065 + 0.03 * ( 1 - profile.spec.cleavage ) );
					fPos[ idx * 4 ] = cx + ( rand() - 0.5 ) * baseR * 0.1 * l;
					fPos[ idx * 4 + 1 ] = 0.008 + l * h * 0.9;
					fPos[ idx * 4 + 2 ] = cz + ( rand() - 0.5 ) * baseR * 0.1 * l;
					fPos[ idx * 4 + 3 ] = r;

					fShape[ idx * 4 ] = orient;
					fShape[ idx * 4 + 1 ] = ( rand() - 0.5 ) * 0.04 * ( 1 - profile.spec.cleavage );
					fShape[ idx * 4 + 2 ] = ( rand() - 0.5 ) * 0.04 * ( 1 - profile.spec.cleavage );
					fShape[ idx * 4 + 3 ] = tile;

					fCol[ idx * 4 ] = 0.14 + ( 1 - profile.spec.cleavage ) * 0.1;
					fCol[ idx * 4 + 1 ] = rand();
					fCol[ idx * 4 + 2 ] = 0;
					fCol[ idx * 4 + 3 ] = 1;

				}

			}

			featBuf.geometry.instanceCount = idx;

		}

		featBuf.posAttr.needsUpdate = true;
		featBuf.shapeAttr.needsUpdate = true;
		featBuf.colAttr.needsUpdate = true;

		// Populate crisp fine sub-20 nm details:
		// - Leaf: photosystem & ATP-synthase membrane protein complexes studded directly onto
		//   thylakoid disc surfaces and stroma lamellae (never large floating balls near the lens).
		// - Water: rapid thermally buzzing hydration micro-clusters.
		// - Minerals: step-edge adatoms and nanocrystallites perched cleanly on terrace surfaces.
		const nPos = fineBuf.pos, nShape = fineBuf.shape, nCol = fineBuf.col;
		const heroAnchors = stackAnchors.filter( a => a.hero );
		for ( let i = 0; i < FINE_COUNT; i ++ ) {

			let x, y, z, scale, tile, aspectY = 0.72;

			if ( profile.isLeaf && stackAnchors.length > 0 && i < 320 ) {

				// Concentrate crisp membrane protein complexes on the hero fine grana discs for s = -7.5
				// and distribute the rest across every coarse, medium and fine granum stack.
				const anchor = heroAnchors.length > 0 && i < 84
					? heroAnchors[ i % heroAnchors.length ]
					: stackAnchors[ i % stackAnchors.length ];
				const radial = Math.sqrt( rand() ) * anchor.r * 0.84;
				const theta = rand() * TAU;
				// Build an orthonormal tangent pair perpendicular to the tilted disc axis.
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

				// Membrane particles studded across the stroma lamellae ribbons at s = -6.5 and s = -7.5.
				const tight = i >= 410;
				tile = tight ? 1.4 : 8.0;
				x = ( rand() - 0.5 ) * tile;
				z = ( rand() - 0.5 ) * tile;
				scale = tight ? 0.006 + rand() * 0.01 : 0.022 + rand() * 0.036;
				y = 0.006 + scale * 0.45;
				aspectY = 0.62;

			} else if ( profile.isWater ) {

				const tight = i >= 260;
				tile = tight ? 1.2 : 6.0;
				x = ( rand() - 0.5 ) * tile;
				z = ( rand() - 0.5 ) * tile;
				scale = tight ? 0.008 + rand() * 0.014 : 0.022 + rand() * 0.038;
				y = ( rand() - 0.5 ) * ( tight ? 0.1 : 0.35 );
				aspectY = 0.92;

			} else {

				const tight = i >= 260;
				tile = tight ? 1.4 : 8.0;
				x = ( rand() - 0.5 ) * tile;
				z = ( rand() - 0.5 ) * tile;
				scale = tight ? 0.006 + rand() * 0.012 : 0.02 + rand() * 0.038;
				y = 0.006 + rand() * ( tight ? 0.02 : 0.06 );
				aspectY = 0.58;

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

			applyFrameUniforms( shared, frame, bounds.top, bounds.bottom, 0.15 );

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
