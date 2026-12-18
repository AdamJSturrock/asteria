// A crowded asteroid belt round the camera, for the Stylised belt setting.
//
// Each size level is cut into cells round the camera and every cell is
// seeded by its address, as the sparse field is, so the same rocks are in
// the same place every visit. The cells are filled on the GPU each frame: a
// compute pass draws each cell's bodies from its seed, drops those out of
// view, and sorts the rest by how many pixels they cover into lists of
// specks, small rocks and full rocks, which are drawn indirectly. Behind
// them all is a haze of the belt's own dust, brightest along its plane.
//
// Units are metres with the camera at the origin. The field's frame turns
// with the belt's material, so a camera that follows the belt sees the rocks
// hold still around it.
import * as THREE from 'three/webgpu';
import {
	Continue, Fn, If, Loop, Return, atomicAdd, atomicLoad, atomicMin, atomicStore, cameraProjectionMatrix, cameraViewMatrix, float,
	instanceIndex, instancedArray, int, ivec3, mix, modelViewMatrix, mx_noise_float, normalGeometry, normalLocal, normalView, positionGeometry,
	positionView, select, smoothstep, storage, uint, uniform, uniformArray, uv, uvec3, varying, vec3, vec4, wgslFn
} from 'three/tsl';
import { addLight, rockGeometry } from './AsteriaBelts.js';
import { CLUMP_GAIN, CLUMP_PEAK, CLUMP_SCALES, CLUMP_TURN, DENSE_SPAN, HAZE_STEPS, SHARED_CELL, hazeColumn } from './AsteriaSmallBodies.js';

const AU_M = 149597870700;
const LEVELS = 9, GRID = 2 * DENSE_SPAN + 1, CELLS = GRID ** 3;
// Bodies smaller than this many pixels across their radius are specks,
// then small rocks, then mid rocks. Full rocks are larger.
const SPECK_PX = 8, SMALL_PX = 14, FULL_PX = 48, SPECK_MIN = 1.25;
const SHAPES = 4;
// Past the reach of the largest level. The haze is drawn at the far plane.
const FAR = 1.5e6;
// Stylised light. The haze scatters a little back, much forwards and some
// evenly, and stays well under the brightness of a sunlit rock face. Rock is
// paler than the true belt, softly shaded, lit from round about by the haze
// and rimmed when backlit; far rock fades into the haze.
const HAZE_BACK = 0.35, HAZE_FORWARD = 0.55, HAZE_EVEN = 0.45, HAZE_GAIN = 3.2, HAZE_TONE = 0.24;
// Inside a belt, a layer of the field's own unresolved specks lies along
// the plane in every direction, so the horizon glows all round, fading
// gently above and below it.
const LAYER = 0.75, LAYER_WIDTH = 0.42;
const WRAP = 0.3, RIM = 0.9, SKY = 1.2, FOG = 0.45;
const LIFT = 1.3, LIFT_FLOOR = 0.06, LIGHT_FLOOR = 0.7, ROCK_TONE = 0.22;

const clamp = ( v, a, b ) => Math.max( a, Math.min( b, v ) );

// The same hashes as AsteriaSmallBodies, in 32-bit unsigned arithmetic.
const cellSeed = wgslFn( `
fn cellSeed( i: u32, j: u32, k: u32, seed: u32 ) -> u32 {

	var h = ( i * 0x8da6b343u ) ^ ( j * 0xd8163841u ) ^ ( k * 0xcb1ab31fu ) ^ seed;
	h = ( h ^ ( h >> 15u ) ) * 0x2c1b3c6du;
	h = ( h ^ ( h >> 12u ) ) * 0x297a2d39u;
	return h ^ ( h >> 15u );

}
` );

const streamAt = wgslFn( `
fn streamAt( seed: u32, k: u32 ) -> f32 {

	let s = seed + ( k + 1u ) * 0x9e3779b9u;
	var x = ( s ^ ( s >> 16u ) ) * 0x7feb352du;
	x = ( x ^ ( x >> 15u ) ) * 0x846ca68bu;
	return min( f32( x ^ ( x >> 16u ) ) * 2.3283064e-10, 0.99999994 );

}
` );

// Smooth noise between hashed lattice corners. base: the lattice cell of the
// camera, wrapped to 32 bits; p: the point in lattice units from that cell.
const latticeNoise = wgslFn( `
fn latticeNoise( seed: u32, base: vec3<u32>, p: vec3<f32> ) -> f32 {

	let c = floor( p );
	let f = p - c;
	let w = f * f * ( 3.0 - 2.0 * f );
	let o = base + bitcast<vec3<u32>>( vec3<i32>( c ) );
	let a = mix( f32( cellSeed( o.x, o.y, o.z, seed ) ), f32( cellSeed( o.x + 1u, o.y, o.z, seed ) ), w.x );
	let b = mix( f32( cellSeed( o.x, o.y + 1u, o.z, seed ) ), f32( cellSeed( o.x + 1u, o.y + 1u, o.z, seed ) ), w.x );
	let c2 = mix( f32( cellSeed( o.x, o.y, o.z + 1u, seed ) ), f32( cellSeed( o.x + 1u, o.y, o.z + 1u, seed ) ), w.x );
	let d = mix( f32( cellSeed( o.x, o.y + 1u, o.z + 1u, seed ) ), f32( cellSeed( o.x + 1u, o.y + 1u, o.z + 1u, seed ) ), w.x );
	return mix( mix( a, b, w.y ), mix( c2, d, w.y ), w.z ) * 2.3283064e-10;

}
`, [ cellSeed ] );

// The same drifts and lanes as clumpDensity.
const T = CLUMP_TURN.map( v => v.toFixed( 6 ) );
const clumpDensity = wgslFn( `
fn clumpDensity( p: vec3<f32>, seed: u32, baseA: vec3<u32>, fracA: vec3<f32>, baseB: vec3<u32>, fracB: vec3<f32> ) -> f32 {

	let t = vec3<f32>( ${ T[ 0 ] } * p.x + ${ T[ 1 ] } * p.y + ${ T[ 2 ] } * p.z, ${ T[ 3 ] } * p.x + ${ T[ 4 ] } * p.y + ${ T[ 5 ] } * p.z, ${ T[ 6 ] } * p.x + ${ T[ 7 ] } * p.y + ${ T[ 8 ] } * p.z );
	let a = latticeNoise( seed, baseA, fracA + p / ${ CLUMP_SCALES[ 0 ].toFixed( 1 ) } );
	let b = latticeNoise( seed ^ 0x5bd1e995u, baseB, fracB + t / ${ CLUMP_SCALES[ 1 ].toFixed( 1 ) } );
	let s = smoothstep( 0.3, 0.74, 0.62 * a + 0.38 * b );
	return min( ${ CLUMP_PEAK.toFixed( 4 ) }, ${ CLUMP_GAIN.toFixed( 4 ) } * s * sqrt( s ) );

}
`, [ latticeNoise ] );

// The belt's material along a ray, as hazeColumn does. shape: inner, outer,
// height, 1 for Trojans. cloud: the giant's orbit and the Lagrange cloud's
// angle in the turning frame.
const hazeDensity = wgslFn( `
fn hazeDensity( p: vec3<f32>, shape: vec4<f32>, cloud: vec4<f32> ) -> f32 {

	let r = max( length( p.xz ), 1e-6 );
	let width = shape.y - shape.x;
	let up = p.y / ( shape.z * r );
	var n = exp( - 0.5 * up * up );
	if ( shape.w > 0.5 ) {

		let lead = atan2( p.z, p.x ) - cloud.y;
		let off = abs( abs( atan2( sin( lead ), cos( lead ) ) ) - 1.0471976 );
		let out = ( r - cloud.x ) / ( 0.07 * cloud.x );
		n *= exp( - 0.5 * off * off / 0.0784 ) * exp( - 0.5 * out * out );

	} else {

		n *= smoothstep( shape.x - width * 0.04, shape.x + width * 0.06, r ) * ( 1.0 - smoothstep( shape.y - width * 0.06, shape.y + width * 0.04, r ) );

	}

	return n;

}
` );

const hazeColumnGPU = wgslFn( `
fn hazeColumn( eye: vec3<f32>, dir: vec3<f32>, shape: vec4<f32>, cloud: vec4<f32> ) -> f32 {

	let reach = shape.y * 2.4;
	var sum = 0.0;
	for ( var i = 0; i < ${ HAZE_STEPS }; i ++ ) {

		let a = f32( i ) / ${ HAZE_STEPS }.0;
		let b = f32( i + 1 ) / ${ HAZE_STEPS }.0;
		let m = ( f32( i ) + 0.5 ) / ${ HAZE_STEPS }.0;
		sum += hazeDensity( eye + dir * ( reach * m * m ), shape, cloud ) * reach * ( b * b - a * a );

	}

	return sum;

}
`, [ hazeDensity ] );

// One triangle round a unit disc, indexed so it can be drawn indirectly.
function speckGeometry() {

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( [ - 1.732051, - 1, 0, 1.732051, - 1, 0, 0, 2, 0 ], 3 ) );
	geometry.setAttribute( 'uv', new THREE.Float32BufferAttribute( [ - 1.732051, - 1, 1.732051, - 1, 0, 2 ], 2 ) );
	geometry.setIndex( [ 0, 1, 2 ] );
	return geometry;

}

// A 32-bit integer as two exact 16-bit halves, since uniforms here are floats.
const split = ( v, out, at ) => {

	const u = v >>> 0;
	out[ at ] = u >>> 16;
	out[ at + 1 ] = u & 0xffff;

};

const join = ( hi, lo ) => uint( hi ).shiftLeft( uint( 16 ) ).bitOr( uint( lo ) );

// Turn v by the unit quaternion q.
const rotate = ( q, v ) => v.add( q.xyz.cross( q.xyz.cross( v ).add( v.mul( q.w ) ) ).mul( 2 ) );

/**
 * The field. Each frame, update() with the eye in AU and the stylised source
 * it is inside, if any, then nearPass() to place it for the near pass.
 * scene and camera: that pass's.
 */
export function createBeltField( { renderer, scene, camera, quality = 1 } ) {

	const root = new THREE.Group(); // eye at the origin, galaxy axes
	const frame = new THREE.Group(); // the field's turning frame
	root.name = 'Stylised belt';
	root.visible = false;
	root.add( frame );
	scene.add( root );

	// Lists, in order: specks, then each shape of small, mid and full rocks.
	const caps = [ quality > 0.6 ? 160000 : 70000 ];
	for ( const cap of quality > 0.6 ? [ 1536, 384, 24 ] : [ 640, 160, 12 ] ) for ( let s = 0; s < SHAPES; s ++ ) caps.push( cap );
	const bases = [];
	let total = 0;
	for ( const cap of caps ) {

		bases.push( total );
		total += cap;

	}

	const DRAWS = caps.length;
	// Per body: centre and radius (pixels for a speck), turn, and colour and
	// metal (the share of its pixels covered, for a speck).
	const bodies = instancedArray( total * 3, 'vec4' );
	const args = new THREE.IndirectStorageBufferAttribute( new Uint32Array( DRAWS * 5 ), 5 );
	const counts = storage( args, 'uint', DRAWS * 5 ).toAtomic();
	const lists = uniformArray( caps.map( ( cap, i ) => new THREE.Vector4( bases[ i ], cap, 0, 0 ) ) );

	// Per level: cell of the eye (four 16-bit halves of i, j; then k and the
	// seed), the eye within its cell and the cell size, then the smallest
	// radius, mean bodies per cell, share drawn and slots.
	const levelData = new Float32Array( LEVELS * 16 );
	const levels = uniformArray( Array.from( { length: LEVELS * 4 }, () => new THREE.Vector4() ) );
	// The drifts: lattice cell of the eye and the eye within it, for each scale.
	const clumpData = new Float32Array( 24 );
	const clumps = uniformArray( Array.from( { length: 6 }, () => new THREE.Vector4() ) );
	const palette = uniformArray( Array.from( { length: 8 }, () => new THREE.Vector4() ) );
	const cumulative = uniformArray( [ new THREE.Vector4( 1, 1, 1, 1 ), new THREE.Vector4( 1, 1, 1, 1 ) ] );
	const toView = uniform( new THREE.Matrix3() ); // field frame to view
	const frustum = uniform( new THREE.Vector4( 1, 1, 0.7, 0.7 ) ); // tangents of the half angles, and cosines
	const focal = uniform( 1000 ); // pixels per unit of depth
	const near = uniform( camera.near );
	const light = uniform( new THREE.Vector3( 1, 0, 0 ) ), sunlight = uniform( new THREE.Color() ), fill = uniform( new THREE.Color( 0.03, 0.04, 0.055 ) );
	const dayTurn = uniform( 0 ); // the share of the orbital day gone

	// Outside the view by more than r, for a point v in view space.
	const outside = ( v, r ) => v.z.greaterThan( r )
		.or( v.x.abs().add( v.z.mul( frustum.x ) ).mul( frustum.z ).greaterThan( r ) )
		.or( v.y.abs().add( v.z.mul( frustum.y ) ).mul( frustum.w ).greaterThan( r ) );

	// How many bodies wanted each list, before the caps, for tests.
	const demand = instancedArray( DRAWS, 'uint' );

	const reset = Fn( () => {

		If( instanceIndex.greaterThanEqual( uint( DRAWS ) ), () => {

			Return();

		} );
		atomicStore( counts.element( instanceIndex.mul( 5 ).add( 1 ) ), uint( 0 ) );

	} )().compute( DRAWS );

	const clampLists = Fn( () => {

		If( instanceIndex.greaterThanEqual( uint( DRAWS ) ), () => {

			Return();

		} );
		const count = counts.element( instanceIndex.mul( 5 ).add( 1 ) );
		demand.element( instanceIndex ).assign( atomicLoad( count ) );
		atomicMin( count, uint( lists.element( instanceIndex ).y ) );

	} )().compute( DRAWS );

	// One thread per cell of every level.
	const cull = Fn( () => {

		const t = instanceIndex;
		If( t.greaterThanEqual( uint( LEVELS * CELLS ) ), () => {

			Return();

		} );
		// The largest bodies first, so they are first into the lists.
		const level = uint( LEVELS - 1 ).sub( t.div( uint( CELLS ) ) ).toVar();
		const c = t.mod( uint( CELLS ) ).toVar();
		const p0 = levels.element( level.mul( 4 ) ), p1 = levels.element( level.mul( 4 ).add( 1 ) ), p2 = levels.element( level.mul( 4 ).add( 2 ) ), p3 = levels.element( level.mul( 4 ).add( 3 ) );
		const thin = p3.z.toVar();
		If( thin.lessThanEqual( 0 ), () => {

			Return();

		} );
		const d = ivec3( int( c.mod( uint( GRID ) ) ), int( c.div( uint( GRID ) ).mod( uint( GRID ) ) ), int( c.div( uint( GRID * GRID ) ) ) ).sub( int( DENSE_SPAN ) ).toVar();
		const frac = p2.xyz.toVar(), cell = p2.w.toVar(), smallest = p3.x.toVar(), mean = p3.y.toVar(), slots = p3.w.toVar();
		const reach = cell.mul( DENSE_SPAN ).toVar();
		// The cell's bounding sphere, from the eye.
		const centre = vec3( d ).add( 0.5 ).sub( frac ).mul( cell );
		const bound = cell.mul( 0.87 ).add( smallest.mul( 4 ) );
		If( centre.length().sub( bound ).greaterThan( reach ).or( outside( toView.mul( centre ), bound ) ), () => {

			Return();

		} );
		const seed = cellSeed( join( p0.x, p0.y ).add( uint( d.x ) ), join( p0.z, p0.w ).add( uint( d.y ) ), join( p1.x, p1.y ).add( uint( d.z ) ), join( p1.z, p1.w ) ).toVar();
		const c0 = clumps.element( 0 ), c1 = clumps.element( 1 ), c2 = clumps.element( 2 ), c3 = clumps.element( 3 ), c4 = clumps.element( 4 ), c5 = clumps.element( 5 );
		const fieldSeed = join( c1.z, c1.w ).toVar();
		const baseA = uvec3( join( c0.x, c0.y ), join( c0.z, c0.w ), join( c1.x, c1.y ) ).toVar(), baseB = uvec3( join( c3.x, c3.y ), join( c3.z, c3.w ), join( c4.x, c4.y ) ).toVar();
		// Cells much smaller than a drift share one density, and an open lane
		// leaves them empty.
		const shared = cell.lessThan( SHARED_CELL ).toVar();
		const cellDensity = float( 0 ).toVar();
		If( shared, () => {

			cellDensity.assign( clumpDensity( centre, fieldSeed, baseA, c2.xyz, baseB, c5.xyz ).mul( mean ) );
			If( cellDensity.lessThanEqual( 0 ), () => {

				Return();

			} );

		} );

		Loop( { start: uint( 0 ), end: uint( slots ), type: 'uint', condition: '<' }, ( { i } ) => {

			const k = i.mul( uint( 16 ) ).toVar();
			const r = n => streamAt( seed, k.add( uint( n ) ) );
			If( r( 4 ).greaterThanEqual( thin ), () => {

				Continue();

			} );
			const p = vec3( d ).add( vec3( r( 0 ), r( 1 ), r( 2 ) ) ).sub( frac ).mul( cell ).toVar();
			const radius = smallest.mul( float( 1 ).sub( r( 5 ).mul( 1 - 4 ** - 3 ) ).pow( - 1 / 3 ) ).toVar();
			const distance = p.length().toVar();
			const view = toView.mul( p ).toVar();
			// Beyond its level's reach, behind the eye, out of view, or so close
			// the camera would be inside it.
			If( distance.greaterThan( reach ).or( outside( view, radius ) ).or( distance.lessThan( radius.mul( 1.25 ).add( near ) ) ), () => {

				Continue();

			} );
			// Each slot holds a body with the chance that keeps the density.
			// Checked last, since the drifts cost the most to work out.
			const density = cellDensity.toVar();
			If( shared.not(), () => {

				density.assign( clumpDensity( p, fieldSeed, baseA, c2.xyz, baseB, c5.xyz ).mul( mean ) );

			} );
			If( r( 3 ).mul( slots ).greaterThanEqual( density ), () => {

				Continue();

			} );
			// Its size in pixels by distance, which holds beside the eye too.
			const px = radius.mul( focal ).div( distance ).toVar();
			const shape = uint( r( 11 ).mul( SHAPES ) ).min( uint( SHAPES - 1 ) );
			const list = select( px.lessThan( SPECK_PX ), uint( 0 ), select( px.lessThan( SMALL_PX ), uint( 1 ), select( px.lessThan( FULL_PX ), uint( 1 + SHAPES ), uint( 1 + 2 * SHAPES ) ) ).add( shape ) ).toVar();
			// A speck needs its centre in front of the near plane.
			If( list.equal( uint( 0 ) ).and( view.z.greaterThan( near.negate() ) ), () => {

				Continue();

			} );
			const u = r( 6 );
			const q0 = cumulative.element( 0 ), q1 = cumulative.element( 1 );
			const kind = uint( u.greaterThanEqual( q0.x ) ).add( uint( u.greaterThanEqual( q0.y ) ) ).add( uint( u.greaterThanEqual( q0.z ) ) ).add( uint( u.greaterThanEqual( q0.w ) ) )
				.add( uint( u.greaterThanEqual( q1.x ) ) ).add( uint( u.greaterThanEqual( q1.y ) ) ).add( uint( u.greaterThanEqual( q1.z ) ) );
			const material = palette.element( kind );
			const albedo = material.xyz.mul( r( 7 ).mul( 0.4 ).add( 0.8 ) );
			// Specks keep the light the body would send: the share of a pixel
			// it covers, fading in at the edge of its level's reach.
			const drawn = px.max( SPECK_MIN );
			const isSpeck = list.equal( uint( 0 ) );
			const dim = select( isSpeck, px.div( drawn ).pow2().mul( smoothstep( reach.mul( 0.72 ), reach, distance ).oneMinus() ), float( 1 ) );
			// A uniformly random turn (Shoemake).
			const a = r( 8 ), b = r( 9 ).mul( 2 * Math.PI ), e = r( 10 ).mul( 2 * Math.PI );
			const turn = vec4( a.oneMinus().sqrt().mul( b.sin() ), a.oneMinus().sqrt().mul( b.cos() ), a.sqrt().mul( e.sin() ), a.sqrt().mul( e.cos() ) );
			const slot = atomicAdd( counts.element( list.mul( 5 ).add( 1 ) ), uint( 1 ) );
			const at = lists.element( list );
			If( slot.lessThan( uint( at.y ) ), () => {

				const index = uint( at.x ).add( slot ).mul( 3 ).toVar();
				// A speck keeps its size in pixels and the share of them it covers;
				// a rock its radius and how much its metal glints.
				bodies.element( index ).assign( vec4( p, select( isSpeck, px, radius ) ) );
				bodies.element( index.add( 1 ) ).assign( turn );
				bodies.element( index.add( 2 ) ).assign( vec4( albedo.mul( dim ), select( isSpeck, dim, material.w ) ) );

			} );

		} );

	} )().compute( LEVELS * CELLS, [ 64 ] );

	// toReadOnly() changes the node it is called on, so the draws read
	// through a node of their own.
	const read = storage( bodies.value, 'vec4', total * 3 ).toReadOnly();

	// The light of the belt itself. Its dust and unresolved rock scatter
	// starlight, most of it forwards, so the haze is brightest towards the
	// star; and it is brightest along the belt's plane, where the view runs
	// through the most material. Each body fades towards the haze behind it
	// as it shrinks into the distance, as in aerial perspective, and is lit
	// a little from all round by the field's own glow.
	const eyeAU = uniform( new THREE.Vector3() ), shape = uniform( new THREE.Vector4() ), cloud = uniform( new THREE.Vector4() );
	const lightFrame = uniform( new THREE.Vector3( 1, 0, 0 ) ), hazeColour = uniform( new THREE.Color() ), hazeScale = uniform( 1 ), hazeLight = uniform( 0 );
	// How much material lies along the belt's radius, along its orbit and
	// out of its plane from the eye, each way, for the haze behind a body.
	const depthsOut = uniform( new THREE.Vector3( 1, 1, 1 ) ), depthsIn = uniform( new THREE.Vector3( 1, 1, 1 ) ), radial = uniform( new THREE.Vector2( 1, 0 ) );
	const phaseOf = dir => {

		const cosine = dir.dot( lightFrame ).clamp( - 1, 1 );
		const angle = cosine.negate().acos();
		const lambert = float( Math.PI ).sub( angle ).mul( angle.cos() ).add( angle.sin() ).div( Math.PI );
		return lambert.mul( HAZE_BACK ).add( cosine.max( 0 ).pow( 5 ).mul( HAZE_FORWARD ) ).add( HAZE_EVEN );

	};

	const layer = uniform( 1 ); // 1 inside the belt, 0 outside
	const hazeGain = uniform( HAZE_GAIN );
	const glowOf = ( depth, dir ) => {

		const thick = depth.add( dir.y.div( LAYER_WIDTH ).pow2().negate().exp().mul( layer.mul( LAYER ) ) );
		// Raised to 1.5, so the haze gathers along the plane without a hard edge.
		const veil = thick.negate().exp().oneMinus();
		return hazeColour.mul( sunlight ).mul( veil.mul( veil.sqrt() ) ).mul( phaseOf( dir ) ).mul( hazeLight.mul( hazeGain ) );

	};

	// The haze in a direction in the field's frame, from the depths along
	// its axes: an ellipsoid that matches the full haze along each axis.
	const hazeAt = dir => {

		const along = vec3( dir.x.mul( radial.x ).add( dir.z.mul( radial.y ) ), dir.z.mul( radial.x ).sub( dir.x.mul( radial.y ) ), dir.y );
		const depths = mix( depthsIn, depthsOut, along.sign().max( 0 ) );
		return glowOf( float( 1 ).div( along.div( depths ).length().max( 1e-4 ) ), dir );

	};

	// Light on a body from the field round it, and from behind at its rim.
	const skyGain = uniform( SKY ), fogGain = uniform( FOG );
	const skyLight = hazeColour.mul( sunlight ).mul( hazeLight.mul( skyGain ) );
	const fogOf = px => float( 1 ).sub( smoothstep( 3, 40, px ) ).mul( fogGain );

	// Specks: a soft disc each, shaded as a little sphere lit by the star.
	// They cover what is behind them by the share of a pixel they fill, so
	// dark rock shows against the haze and a speck turns into a rock smoothly.
	const speckMaterial = new THREE.MeshBasicNodeMaterial( { transparent: true, depthWrite: false } );
	speckMaterial.blending = THREE.CustomBlending;
	speckMaterial.blendSrc = speckMaterial.blendSrcAlpha = THREE.OneFactor;
	speckMaterial.blendDst = speckMaterial.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
	{

		const at = instanceIndex.mul( 3 );
		const centre = read.element( at ), colour = read.element( at.add( 2 ) );
		const middle = modelViewMatrix.mul( vec4( centre.xyz, 1 ) );
		const drawn = centre.w.max( SPECK_MIN );
		const size = drawn.mul( middle.z.negate() ).div( focal );
		speckMaterial.vertexNode = cameraProjectionMatrix.mul( vec4( middle.xy.add( positionGeometry.xy.mul( size ) ), middle.z, 1 ) );
		const energy = varying( colour.rgb ), across = varying( drawn ), cover = varying( colour.w );
		// Most specks are far, small and mostly haze.
		const behind = varying( hazeAt( centre.xyz.normalize() ).mul( colour.w ) ), fog = varying( fogOf( centre.w ) );
		speckMaterial.colorNode = Fn( () => {

			// Outside the disc the edge is zero, which costs less than discarding.
			const q = uv(), r2 = q.dot( q );
			const normal = vec3( q, r2.oneMinus().max( 0 ).sqrt() );
			const toStar = cameraViewMatrix.mul( vec4( light, 0 ) ).xyz.normalize();
			const lit = normal.dot( toStar ).add( WRAP ).div( 1 + WRAP ).max( 0 );
			// Backlit, the rim of a speck catches the light.
			const rim = normal.z.oneMinus().pow( 3 ).mul( toStar.z.negate().max( 0 ) ).mul( RIM );
			const shaded = energy.mul( sunlight.mul( lit.mul( 2.4 ).add( rim ) ).add( skyLight ).add( fill ) );
			// About a pixel of soft edge, so small specks do not shimmer.
			const edge = smoothstep( float( 1 ).sub( float( 1.6 ).div( across ) ).max( 0 ), 1, r2.sqrt() ).oneMinus();
			return vec4( mix( shaded, behind, fog ).mul( edge ), edge.mul( cover ) );

		} )();

	}

	const specks = new THREE.Mesh( speckGeometry(), speckMaterial );
	specks.geometry.setIndirect( args, 0 );
	specks.frustumCulled = false;
	specks.raycast = () => {};
	specks.renderOrder = 2;
	frame.add( specks );

	// Rocks: the belt's own shapes, turned and sized by their bodies.
	const base = uniform( 0, 'uint' ).onObjectUpdate( ( { object } ) => object.userData.base );
	function rockMaterial( octaves ) {

		const material = new THREE.MeshBasicNodeMaterial();
		const at = base.add( instanceIndex ).mul( 3 );
		const centre = read.element( at ), turn = read.element( at.add( 1 ) ), colour = read.element( at.add( 2 ) );
		// Each rock tumbles a whole number of turns a day, 1 to 12, about its
		// own axis, so the orbital clock wraps each day without a jump.
		const turns = turn.w.mul( 97.31 ).fract().mul( 12 ).floor().add( 1 );
		const half = turns.mul( dayTurn ).mul( Math.PI );
		const tumble = vec4( turn.xyz.normalize().mul( half.sin() ), half.cos() );
		const pose = vec4( tumble.w.mul( turn.xyz ).add( turn.w.mul( tumble.xyz ) ).add( tumble.xyz.cross( turn.xyz ) ), tumble.w.mul( turn.w ).sub( tumble.xyz.dot( turn.xyz ) ) );
		// Squashed and stretched its own way, so four shapes make many rocks.
		const stretch = vec3( 1, turn.w.mul( 53.7 ).fract().mul( 0.3 ).add( 0.7 ), turn.w.mul( 91.1 ).fract().mul( 0.4 ).add( 0.6 ) );
		material.positionNode = Fn( () => {

			normalLocal.assign( rotate( pose, normalGeometry.div( stretch ).normalize() ) );
			return rotate( pose, positionGeometry.mul( stretch ) ).mul( centre.w ).add( centre.xyz );

		} )();
		const albedo = varying( colour.rgb ), metal = varying( colour.w ), offset = varying( turn.xyz.mul( 17 ) );
		// Far rocks, a few pixels across, fade towards the haze behind them.
		const behind = varying( hazeAt( centre.xyz.normalize() ) ), fog = varying( fogOf( centre.w.mul( focal ).div( centre.xyz.length() ) ) );
		const toStar = cameraViewMatrix.mul( vec4( light, 0 ) ).xyz.normalize();
		// A soft terminator, as on a rough, dusty surface.
		const lit = normalView.dot( toStar ).add( WRAP ).div( 1 + WRAP ).max( 0 );
		const view = positionView.normalize();
		// Backlit, dust on a rock's rim glows.
		const rim = normalView.dot( view.negate() ).max( 0 ).oneMinus().pow( 3 ).mul( view.dot( toStar ).max( 0 ).pow( 2 ) ).mul( RIM );
		// Patches of fresher and darker ground, and fine grain, as on the
		// sparse field's rocks, placed differently on each rock.
		const ground = positionGeometry.add( offset );
		let mottle = mx_noise_float( ground.mul( 2.3 ) ).mul( 0.5 ).add( 1 );
		if ( octaves > 1 ) mottle = mottle.add( mx_noise_float( ground.mul( 9 ) ).mul( 0.16 ) ).add( mx_noise_float( ground.mul( 40 ) ).mul( 0.08 ) );
		// Metal catches the star as the rock turns.
		const halfway = toStar.sub( view ).normalize();
		const glint = normalView.dot( halfway ).max( 0 ).pow( 48 ).mul( metal ).mul( lit.greaterThan( 0 ).select( 1.6, 0 ) );
		const shaded = albedo.mul( mottle ).mul( sunlight.mul( lit.mul( 2.4 ).add( rim ) ).add( skyLight ).add( fill ) ).add( sunlight.mul( glint ) );
		material.colorNode = mix( shaded, behind, fog );
		return material;

	}

	// Small rocks are a few pixels across: one layer of mottle is enough.
	const materials = [ rockMaterial( 1 ), rockMaterial( 3 ) ];

	// Fewer faces for smaller rocks: small, mid and full.
	const bands = [
		[ 1, { craters: 3, roughness: 0.36 } ],
		[ 2, { craters: 6, roughness: 0.38 } ],
		[ 4, { craters: 12, roughness: 0.38 } ]
	];
	const shapes = [];
	const rocks = [];
	bands.forEach( ( [ detail, look ], b ) => {

		for ( let s = 0; s < SHAPES; s ++ ) {

			const source = rockGeometry( 7300 + s * 53, detail, look );
			shapes.push( source );
			const list = 1 + b * SHAPES + s;
			const geometry = new THREE.BufferGeometry();
			geometry.setAttribute( 'position', source.getAttribute( 'position' ) );
			geometry.setAttribute( 'normal', source.getAttribute( 'normal' ) );
			geometry.setIndex( source.getIndex() );
			geometry.setIndirect( args, list * 20 );
			args.array[ list * 5 ] = source.getIndex().count;
			const mesh = new THREE.Mesh( geometry, materials[ b === 0 ? 0 : 1 ] );
			mesh.userData.base = bases[ list ];
			mesh.frustumCulled = false;
			mesh.raycast = () => {};
			mesh.renderOrder = 1;
			frame.add( mesh );
			rocks.push( mesh );

		}

	} );
	args.array[ 0 ] = 3;

	// Haze: the belt's dust and unresolved rock, worked out along each
	// direction from the eye, so it is brightest along the belt's plane.
	const hazeMaterial = addLight( new THREE.MeshBasicNodeMaterial( { side: THREE.BackSide } ) );
	{

		// A sphere round the eye drawn at the far plane, so every body is in
		// front of it. Its rings of latitude follow the belt's plane, where the
		// haze changes fastest.
		const clip = cameraProjectionMatrix.mul( vec4( modelViewMatrix.mul( vec4( positionGeometry, 0 ) ).xyz, 1 ) );
		hazeMaterial.vertexNode = vec4( clip.xy, clip.w.mul( 0.9999999 ), clip.w );
		// The haze follows how much of the belt the view runs through, so it
		// gathers along the plane and the sky out of the plane stays darker.
		// Worked out per vertex: it changes slowly across the sky.
		const depth = hazeColumnGPU( eyeAU, positionGeometry.normalize(), shape, cloud ).mul( hazeScale );
		hazeMaterial.colorNode = varying( glowOf( depth, positionGeometry.normalize() ) );

	}

	const haze = new THREE.Mesh( new THREE.SphereGeometry( 1, 96, 64 ), hazeMaterial );
	haze.frustumCulled = false;
	haze.raycast = () => {};
	haze.renderOrder = 0;
	frame.add( haze );

	// Bodies in the orbital scene, such as the large rock a belt view centres
	// on and its swarm, hide the field behind them. Each gets a copy here that
	// only writes depth, sharing its shape and instances.
	const hidden = new THREE.MeshBasicNodeMaterial( { colorWrite: false } );
	const proxies = new Map();
	// Swarms of rocks hide what is behind them through a plain shape a little
	// inside each rock, which costs a fraction of the rock's own.
	const plain = new THREE.IcosahedronGeometry( 0.85, 1 );
	function proxyOf( body ) {

		let proxy = proxies.get( body );
		if ( proxy ) return proxy;
		proxy = body.isInstancedMesh ? new THREE.InstancedMesh( plain, hidden, 0 ) : new THREE.Mesh( body.geometry, hidden );
		if ( body.isInstancedMesh ) proxy.instanceMatrix = body.instanceMatrix;
		proxy.matrixAutoUpdate = false;
		proxy.frustumCulled = false;
		proxy.renderOrder = - 1;
		proxy.raycast = () => {};
		proxies.set( body, proxy );
		root.add( proxy );
		return proxy;

	}

	function dropProxies( keep = [] ) {

		for ( const [ body, proxy ] of proxies ) {

			if ( keep.includes( body ) ) continue;
			proxy.removeFromParent();
			proxies.delete( body );

		}

	}

	function placeProxies( list, eye ) {

		// Let go of bodies from a belt view or a system no longer here.
		dropProxies( list ?? [] );
		for ( const proxy of proxies.values() ) proxy.visible = false;
		for ( const body of list ?? [] ) {

			// Only the large body: a swarm's rocks are small on screen and cost
			// more to hide behind than they save.
			if ( body.isInstancedMesh ) continue;
			let shown = body.visible;
			body.traverseAncestors( parent => shown &&= parent.visible );
			if ( ! shown ) continue;
			const proxy = proxyOf( body );
			proxy.visible = true;
			if ( body.isInstancedMesh ) proxy.count = body.count;
			body.updateWorldMatrix( true, false );
			// From AU round the star to metres round the eye, subtracting before
			// the matrix reaches the GPU's single precision.
			const e = proxy.matrix.copy( body.matrixWorld ).elements;
			for ( let i = 0; i < 12; i ++ ) if ( i % 4 !== 3 ) e[ i ] *= AU_M;
			e[ 12 ] = ( e[ 12 ] - eye.x ) * AU_M;
			e[ 13 ] = ( e[ 13 ] - eye.y ) * AU_M;
			e[ 14 ] = ( e[ 14 ] - eye.z ) * AU_M;

		}

	}

	// CPU state.
	const plane = new THREE.Vector3(), local = new THREE.Vector3(), last = new THREE.Vector3(), toStar = new THREE.Vector3();
	const inverse = new THREE.Quaternion(), spin = new THREE.Quaternion(), turned = new THREE.Quaternion(), view = new THREE.Matrix4(), north = new THREE.Vector3( 0, 1, 0 );
	const size = new THREE.Vector2(), averaged = new THREE.Color(), framed = {}, axis = new THREE.Vector3();
	const presence = new Float32Array( LEVELS );
	let active = false, wasInside = false, sourceKey = '', speed = 0;
	const baseFar = camera.far;

	function setPalette( source ) {

		// Paler than the true belt, the dark kinds most, so the field reads as
		// sunlit rock; and a dark belt, such as the Trojans, is brightened as a
		// whole to a set average, keeping its kinds' colours apart.
		const lifted = source.palette.map( rgb => rgb.map( c => c * ( 1 + ( LIFT - 1 ) * tune.lift ) + LIFT_FLOOR * tune.lift ) );
		let mean = 0, from = 0;
		lifted.forEach( ( rgb, i ) => {

			mean += ( 0.2126 * rgb[ 0 ] + 0.7152 * rgb[ 1 ] + 0.0722 * rgb[ 2 ] ) * ( source.cumulative[ i ] - from );
			from = source.cumulative[ i ];

		} );
		const gain = Math.max( 1, ROCK_TONE * tune.lift / Math.max( mean, 1e-3 ) );
		averaged.setRGB( 0, 0, 0 );
		let before = 0;
		for ( let i = 0; i < 8; i ++ ) {

			const k = Math.min( i, source.palette.length - 1 ), rgb = lifted[ k ].map( c => c * gain );
			palette.array[ i ].set( rgb[ 0 ], rgb[ 1 ], rgb[ 2 ], source.metal[ k ] ?? 0 );
			const share = i < source.palette.length ? source.cumulative[ i ] - before : 0;
			before = source.cumulative[ i ] ?? 1;
			averaged.r += rgb[ 0 ] * share;
			averaged.g += rgb[ 1 ] * share;
			averaged.b += rgb[ 2 ] * share;

		}

		for ( let i = 0; i < 8; i ++ ) cumulative.array[ i >> 2 ].setComponent( i & 3, i < source.cumulative.length - 1 ? source.cumulative[ i ] : 1 );
		// Dark belts, such as the Trojans, still glow: the dust takes the
		// rock's hue at no less than this brightness.
		const tone = 0.2126 * averaged.r + 0.7152 * averaged.g + 0.0722 * averaged.b;
		hazeColour.value.copy( averaged ).multiplyScalar( Math.max( 1, HAZE_TONE / Math.max( tone, 1e-3 ) ) );

	}

	function setFar( far ) {

		if ( camera.far === far ) return;
		camera.far = far;
		camera.updateProjectionMatrix();

	}

	function hide() {

		if ( active ) {

			setFar( baseFar );
			dropProxies();

		}

		active = false;
		root.visible = false;
		return false;

	}

	// Gains for trying the look in a running page.
	const tune = { haze: 1, glow: 1, crowd: 1, sky: 1, fog: 1, lift: 1, compute: true, specks: true, rocks: true, mist: true, proxies: true };

	return {
		root, tune,
		get active() {

			return active;

		},

		hide,

		/**
		 * eye: the camera in AU. source: from denseBeltSource, with quaternion
		 * placing the belt's plane, or null. view: the orbital camera. dt:
		 * seconds since the last frame. occluders: meshes in the orbital scene
		 * (AU) that hide the field behind them, or null.
		 */
		update( eye, source, { star, irradiance, luminosity, days, view: lens, dt = 0, occluders = null } ) {

			if ( ! source ) return hide();
			plane.copy( eye ).applyQuaternion( inverse.copy( source.quaternion ).invert() );
			// Just outside a belt only its haze shows.
			const inside = source.inside( plane.x, plane.y, plane.z );
			const mist = source.haze( plane.x, plane.y, plane.z, days );
			if ( ! inside && mist <= 0 ) return hide();
			const angle = source.angle( days );
			// The eye in the turning frame, in AU and in metres.
			const { x: fx, z: fz } = source.toFrame( plane.x, plane.y, plane.z, days, framed );
			local.set( fx * AU_M, plane.y * AU_M, fz * AU_M );
			const fullness = source.profile( plane.x, plane.y, plane.z, days );
			// The frame turns the other way to angle in three.js's sense.
			spin.setFromAxisAngle( north, - angle );
			frame.quaternion.copy( source.quaternion ).multiply( spin );

			renderer.getDrawingBufferSize( size );
			const tanY = Math.tan( THREE.MathUtils.degToRad( lens.fov ) / 2 ) / lens.zoom, tanX = tanY * lens.aspect;
			focal.value = size.y / ( 2 * tanY );
			frustum.value.set( tanX, tanY, 1 / Math.sqrt( 1 + tanX * tanX ), 1 / Math.sqrt( 1 + tanY * tanY ) );
			turned.copy( lens.quaternion ).invert().multiply( frame.quaternion );
			toView.value.setFromMatrix4( view.makeRotationFromQuaternion( turned ) );

			// Rocks rushing past are a blur, so each level fades out once the
			// camera crosses its rocks faster than the eye can follow.
			const fresh = ! active || ! wasInside || source.key !== sourceKey;
			const moved = fresh || dt <= 0 ? 0 : local.distanceTo( last ) / dt;
			speed = fresh ? moved : speed + ( moved - speed ) * Math.min( 1, dt * 6 );
			last.copy( local );
			for ( let i = 0; i < LEVELS; i ++ ) {

				const level = source.levels[ i ];
				const seconds = level.radius * focal.value / 10 / Math.max( speed, 1e-6 );
				const wanted = THREE.MathUtils.smoothstep( seconds, 0.06, 0.3 );
				presence[ i ] = fresh ? wanted : presence[ i ] + ( wanted - presence[ i ] ) * Math.min( 1, dt * 4 );
				const o = i * 16, { cell } = level;
				const ci = Math.floor( local.x / cell ), cj = Math.floor( local.y / cell ), ck = Math.floor( local.z / cell );
				split( ci, levelData, o );
				split( cj, levelData, o + 2 );
				split( ck, levelData, o + 4 );
				split( level.seed, levelData, o + 6 );
				for ( let j = 0; j < 2; j ++ ) levels.array[ i * 4 + j ].fromArray( levelData, o + j * 4 );
				levels.array[ i * 4 + 2 ].set( local.x / cell - ci, local.y / cell - cj, local.z / cell - ck, cell );
				levels.array[ i * 4 + 3 ].set( level.radius, level.mean * fullness * tune.crowd, fullness > 1e-3 ? presence[ i ] : 0, level.slots );

			}

			// The drifts' lattices, the second on turned axes.
			const scaleA = CLUMP_SCALES[ 0 ], scaleB = CLUMP_SCALES[ 1 ];
			const ax = local.x / scaleA, ay = local.y / scaleA, az = local.z / scaleA;
			const bx = ( CLUMP_TURN[ 0 ] * local.x + CLUMP_TURN[ 1 ] * local.y + CLUMP_TURN[ 2 ] * local.z ) / scaleB;
			const by = ( CLUMP_TURN[ 3 ] * local.x + CLUMP_TURN[ 4 ] * local.y + CLUMP_TURN[ 5 ] * local.z ) / scaleB;
			const bz = ( CLUMP_TURN[ 6 ] * local.x + CLUMP_TURN[ 7 ] * local.y + CLUMP_TURN[ 8 ] * local.z ) / scaleB;
			split( Math.floor( ax ), clumpData, 0 );
			split( Math.floor( ay ), clumpData, 2 );
			split( Math.floor( az ), clumpData, 4 );
			split( source.seed, clumpData, 6 );
			split( Math.floor( bx ), clumpData, 12 );
			split( Math.floor( by ), clumpData, 14 );
			split( Math.floor( bz ), clumpData, 16 );
			for ( const j of [ 0, 1, 3, 4 ] ) clumps.array[ j ].fromArray( clumpData, j * 4 );
			clumps.array[ 2 ].set( ax - Math.floor( ax ), ay - Math.floor( ay ), az - Math.floor( az ), 0 );
			clumps.array[ 5 ].set( bx - Math.floor( bx ), by - Math.floor( by ), bz - Math.floor( bz ), 0 );

			setPalette( source );
			toStar.subVectors( star, eye ).normalize();
			light.value.copy( toStar );
			const d = Math.max( 1e-6, star.distanceTo( eye ) );
			// Starlight compressed like the belts' points, with a floor so the
			// far belts still read as lit rock.
			sunlight.value.copy( irradiance ).multiplyScalar( clamp( ( luminosity / ( d * d ) ) ** 0.16, LIGHT_FLOOR, 2 ) );
			near.value = camera.near;
			dayTurn.value = days - Math.floor( days );

			// The haze, worked out in the turning frame in AU.
			eyeAU.value.set( fx, plane.y, fz );
			shape.value.set( source.inner, source.outer, source.height, source.kind === 'trojan' ? 1 : 0 );
			cloud.value.set( source.giantOrbit ?? 0, 2 * Math.PI * ( source.phase ?? 0 ), 0, 0 );
			lightFrame.value.copy( toStar ).applyQuaternion( inverse.copy( frame.quaternion ).invert() );
			hazeScale.value = source.hazeScale;
			// The haze's depth along the belt's radius, orbit and pole, each way.
			const spread = Math.hypot( fx, fz ) || 1, rx = fx / spread, rz = fz / spread;
			radial.value.set( rx, rz );
			const column = ( x, y, z ) => Math.max( 1e-4, hazeColumn( source, eyeAU.value, axis.set( x, y, z ) ) * source.hazeScale );
			depthsOut.value.set( column( rx, 0, rz ), column( - rz, 0, rx ), column( 0, 1, 0 ) );
			depthsIn.value.set( column( - rx, 0, - rz ), column( rz, 0, - rx ), column( 0, - 1, 0 ) );
			hazeLight.value = mist * tune.haze;
			layer.value = inside ? 1 : 0;
			skyGain.value = SKY * tune.sky;
			hazeGain.value = HAZE_GAIN * tune.glow;
			fogGain.value = FOG * tune.fog;
			haze.visible = tune.mist;

			placeProxies( tune.proxies ? occluders : null, eye );
			specks.visible = inside && tune.specks;
			for ( const mesh of rocks ) mesh.visible = inside && tune.rocks;

			active = true;
			wasInside = inside;
			sourceKey = source.key;
			root.visible = true;
			setFar( FAR );
			if ( inside && tune.compute ) renderer.compute( [ reset, cull, clampLists ] );
			return true;

		},

		/** Place the field for its own pass, with the eye at the origin. */
		nearPass() {

			root.position.set( 0, 0, 0 );
			root.quaternion.identity();
			root.scale.setScalar( 1 );

		},

		/** How many bodies each list drew last frame, for tests. */
		async counts() {

			const array = new Uint32Array( await renderer.getArrayBufferAsync( args ) );
			const wanted = new Uint32Array( await renderer.getArrayBufferAsync( demand.value ) );
			const out = {
				specks: array[ 1 ], small: 0, mid: 0, full: 0, speed, presence: [ ...presence ].map( p => + p.toFixed( 2 ) ), wanted: [ ...wanted ], caps,
				haze: { light: hazeLight.value, scale: hazeScale.value, colour: hazeColour.value.toArray(), sunlight: sunlight.value.toArray(), eye: eyeAU.value.toArray() },
				far: camera.far, focal: focal.value, visible: root.visible
			};
			for ( let s = 0; s < SHAPES; s ++ ) {

				out.small += array[ ( 1 + s ) * 5 + 1 ];
				out.mid += array[ ( 1 + SHAPES + s ) * 5 + 1 ];
				out.full += array[ ( 1 + 2 * SHAPES + s ) * 5 + 1 ];

			}

			return out;

		},

		dispose() {

			for ( const shape of shapes ) shape.dispose();
			for ( const mesh of rocks ) mesh.geometry.dispose();
			for ( const material of materials ) material.dispose();
			specks.geometry.dispose();
			speckMaterial.dispose();
			haze.geometry.dispose();
			hazeMaterial.dispose();
			for ( const proxy of proxies.values() ) proxy.dispose?.();
			hidden.dispose();
			plain.dispose();
			bodies.value.dispose?.();
			root.removeFromParent();

		}

	};

}
