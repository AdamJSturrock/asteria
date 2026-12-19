// A forest with nothing stored per tree. A tree is a cell: the shaders turn the
// cell's number into its place, species, height, turn and tint, so the count
// costs no memory. The method follows the tree field lab in Songs of Stone
// (public/tree-field/treeField.mjs); the planting rule is AsteriaFlora's, so
// these are the same trees the near woods and the canopy draw.
//
// Each frame, on the GPU:
//   1. reset   clears the counters.
//   2. blocks  tests each 16 x 16 block of cells near the camera against the
//              view. A block in view picks how far to merge its trees, and
//              files its work.
//   3. trees   runs only the filed blocks (an indirect dispatch), works out
//              each tree, culls it and files its number by species and detail.
//   4. finish  writes the counts into the indirect draws.
// "Every tree" replaces 2 and 3 with one pass over every cell in reach. Both
// must file exactly the same trees; `check()` compares them.
//
// All positions are whole cells from the camera's own cell, so a tree a
// thousand kilometres from the landing site is as steady as one beside it.
//
// The host feeds it: the ground's height, the share of trees that can grow
// (cover) and the ground's colour as TSL functions of a point in metres from
// the camera's cell; each species as five levels of geometry; the camera;
// and each frame the observer, the near and far reach and the fade.

import * as THREE from 'three/webgpu';
import {
	Fn, If, Loop, uniform, uniformArray, storage, instancedArray, instanceIndex, workgroupId, localId,
	atomicAdd, atomicStore, atomicLoad, uint, int, float, vec2, vec3, vec4, uvec2, ivec2, attribute, texture, uv,
	positionGeometry, normalGeometry, varyingProperty, select, mix, max, min, ceil, clamp, log2, abs, sign, exp,
	sin, cos, dot, distance, normalize, smoothstep, floor, sqrt, transformNormalToView
} from 'three/tsl';

/** Metres between neighbouring trees: AsteriaCanopy's TREE_STEP. */
export const SPACING = 14;
/** How far a tree strays from the middle of its cell, as a share of the cell. */
export const STRAY = 0.83;
/** Trees along a block's side. */
export const BLOCK = 16;
export const LEVELS = 5;
/** Projected tree height, in pixels, at which each finer level takes over.
 *  The canopy's crown pictures last down to 8 px, so the hand-over from the
 *  canopy is picture to identical picture. */
export const LEVEL_PX = [ 300, 110, 8, 4 ];
/** Below this height on screen, trees merge 2^level a side. */
export const MERGE_PX = 2.6;
/** On-screen size, in pixels, over which far trees sink into the ground. */
export const FADE_PX = [ 0.6, 1.6 ];
/** On-screen size, in pixels, below which a tree takes on the colour of the
 *  wooded ground around it, so far woods read as the land seen from orbit. */
export const BLEND_PX = [ 1.6, 6 ];
/** Room for each level's tree numbers, per species. */
const ROOM = [ 1024, 4096, 65536, 262144, 524288 ];
const WORK_ROOM = 65536;
/** Cell numbers fit below this bit; the merge level sits above it. */
const LEVEL_SHIFT = 27;
/** The salts AsteriaFlora draws each property of a cell with. */
const SALT = { x: 1, z: 2, cover: 3, variation: 4, yaw: 5, kind: 6, open: 8, stand: 9, stands: 10, handover: 13, detail: 14 };

const hashCpu = ( seed, i, j, salt ) => {

	let h = seed ^ Math.imul( i, 0x7feb352d ) ^ Math.imul( j, 0x846ca68b ) ^ Math.imul( salt, 0x9e3779b9 );
	h = Math.imul( h ^ ( h >>> 16 ), 0x85ebca6b );
	h = Math.imul( h ^ ( h >>> 13 ), 0xc2b2ae35 );
	return ( ( h ^ ( h >>> 16 ) ) >>> 0 ) / 4294967296;

};

/**
 * AsteriaCanopy's `hash` on the GPU, for a cell given as two ints. The seed
 * and salt fold into one constant, worked out here in JavaScript.
 */
export function cellRandom( seed, i, j, salt ) {

	const key = ( ( seed ^ Math.imul( salt, 0x9e3779b9 ) ) >>> 0 );
	let h = uint( i ).mul( uint( 0x7feb352d ) ).bitXor( uint( j ).mul( uint( 0x846ca68b ) ) ).bitXor( uint( key ) );
	h = h.bitXor( h.shiftRight( uint( 16 ) ) ).mul( uint( 0x85ebca6b ) );
	h = h.bitXor( h.shiftRight( uint( 13 ) ) ).mul( uint( 0xc2b2ae35 ) );
	return float( h.bitXor( h.shiftRight( uint( 16 ) ) ) ).div( 4294967296 );

}

export { hashCpu as cellRandomCpu };

export function createForestField( {
	scene, camera, seed,
	kinds = 4, shares = null,
	reach = 60000,
	groundAt, coverAt, tintAt
} ) {

	seed = seed >>> 0;
	const LISTS = kinds * LEVELS;
	// The window of cells, centred on the camera, wide enough for the reach.
	const N = Math.ceil( 2 * reach / SPACING / BLOCK ) * BLOCK;
	if ( N * N >= 2 ** LEVEL_SHIFT ) throw Error( 'Forest reach too far for its cell numbers' );
	const W = N / BLOCK;
	const COUNTERS = { inView: LISTS, work: LISTS + 1, blocks: LISTS + 2, count: LISTS + 3 };

	const u = {
		// The window's corner and the camera's cell, in whole cells.
		origin: uniform( new THREE.Vector2(), 'ivec2' ),
		shift: uniform( new THREE.Vector2(), 'ivec2' ),
		// The blocks searched this frame: corner and side, in blocks.
		sub: uniform( new THREE.Vector2(), 'uvec2' ),
		wide: uniform( 1, 'uint' ),
		groupsX: uniform( 1, 'uint' ),
		eye: uniform( new THREE.Vector3() ),
		observer: uniform( new THREE.Vector3() ),
		planes: uniformArray( Array.from( { length: 5 }, () => new THREE.Vector4() ), 'vec4' ),
		focal: uniform( 900 ),
		minPx: uniform( MERGE_PX ),
		// Where the near woods hand over: none closer than near.x, all past near.y.
		near: uniform( new THREE.Vector2( 600, 660 ) ),
		far: uniform( 20000 ),
		fade: uniform( 1 ),
		tree: uniform( 10 ),
		tallest: uniform( 18 ),
		heights: uniformArray( Array.from( { length: kinds }, () => 0 ), 'float' ),
		// Depth bought back per metre squared of distance, so a far tree is not
		// lost in the depth buffer's coarse steps against the ground under it.
		slack: uniform( 0 ),
		// Towards the sun; the share of light left in shade; the haze.
		sun: uniform( new THREE.Vector3( 0, 1, 0 ) ),
		shade: uniform( 0.4 ),
		fog: uniform( 0 )
	};

	// ------------------------------------------------------------ the formulas

	const fromCamera = ( cell ) => vec2( ivec2( cell ).add( u.shift ) ).mul( SPACING );
	const random = ( g, salt ) => cellRandom( seed, g.x, g.y, salt );

	/** Which species a cell holds: AsteriaFlora's kindAt. Stands of one
	 *  species, with a few strangers in between. */
	const kindOf = ( g ) => {

		if ( ! shares ) return uint( clamp( floor( random( g, SALT.kind ).mul( kinds ) ), 0, kinds - 1 ) );
		const stands = g.shiftRight( uvec2( 3, 3 ) );
		const roll = select( random( g, SALT.stand ).lessThan( 0.6 ), random( stands, SALT.stands ), random( g, SALT.kind ) ).toVar();
		let kind = uint( kinds - 1 );
		for ( let k = kinds - 2; k >= 0; k -- ) kind = select( roll.lessThan( shares[ k ] ), uint( k ), kind );
		return kind;

	};

	/** Everything about one tree, from its cell. A merged tree stands for a
	 *  square of `side` cells a side, and may stand anywhere in it. */
	const treeOf = ( cell, side ) => {

		const g = ivec2( cell ).add( u.origin ).toVar();
		const r1 = random( g, SALT.x ), r2 = random( g, SALT.z );
		const roll = random( g, SALT.cover ).toVar();
		const variation = random( g, SALT.variation ).toVar();
		const stray = vec2( r1, r2 ).sub( 0.5 ).mul( SPACING * STRAY ).toVar();
		const middle = side.sub( 1 ).mul( SPACING * 0.5 );
		const at = fromCamera( cell ).add( middle ).add( stray.mul( side ) ).toVar();
		// Two cells in three hold a candidate. Open country keeps a share of
		// them, drawn on the metre the tree stands in, as the near woods do.
		const metre = g.mul( ivec2( SPACING, SPACING ) ).add( ivec2( floor( stray ) ) );
		const grows = roll.lessThanEqual( 0.67 ).and( random( metre, SALT.open ).lessThan( coverAt( at ) ) );
		const kind = kindOf( g ).toVar();
		const size = variation.mul( 0.5 ).add( 0.58 ).toVar();
		const tall = u.heights.element( kind ).mul( size ).toVar();
		const ground = groundAt( at ).sub( 0.17 ).toVar();
		const tint = vec3( variation.mul( 0.52 ).add( 0.78 ), roll.mul( 0.38 ).add( 0.77 ), variation.mul( 0.22 ).add( 0.9 ) );
		return { g, at, ground, kind, size, tall, grows, tint, turn: random( g, SALT.yaw ).mul( Math.PI * 2 ) };

	};

	/** How large a tree shows, and how much of it to draw: it sinks into the
	 *  ground's colour once it is about a pixel on screen, and hands over to
	 *  the near woods by a draw of its own as it comes within their reach. */
	const showing = ( tree, side ) => {

		const root = vec3( tree.at.x, tree.ground, tree.at.y );
		const d = distance( root.add( vec3( 0, tree.tall.mul( 0.5 ), 0 ) ), u.eye ).toVar();
		const rise = clamp( u.eye.y.sub( tree.ground ).div( d ), 0, 1 ).toVar();
		// From above, a merged tree shows its full width.
		const across = tree.tall.mul( sqrt( rise.mul( rise ).oneMinus() ).add( rise.mul( side ).mul( 0.6 ) ) );
		const px = across.mul( u.focal ).div( d );
		const sink = smoothstep( FADE_PX[ 0 ], FADE_PX[ 1 ], px ).mul( u.fade ).toVar();
		const own = smoothstep( BLEND_PX[ 0 ], BLEND_PX[ 1 ], px ).mul( sink );
		const handed = smoothstep( u.near.x, u.near.y, distance( root, u.observer ) );
		const shown = handed.greaterThan( random( tree.g, SALT.handover ) ).and( sink.greaterThan( 0 ) ).and( d.lessThan( u.far ) );
		return { d, sink, own, shown };

	};

	/** How far a block merges: 2^level trees a side become one. */
	const levelOf = ( d ) => uint( clamp( ceil( log2( max( u.minPx.mul( d ).div( u.focal.mul( u.tree ) ), 1e-4 ) ) ), 0, 4 ) );

	const inside = ( centre, radius ) => {

		let ok = null;
		for ( let i = 0; i < 5; i ++ ) {

			const plane = u.planes.element( i );
			const here = dot( plane.xyz, centre ).add( plane.w ).greaterThan( radius.negate() );
			ok = ok ? ok.and( here ) : here;

		}

		return ok;

	};

	// ----------------------------------------------------- what the GPU writes

	const counters = instancedArray( COUNTERS.count, 'uint' ).toAtomic();
	const bases = [], rooms = [];
	let room = 0;
	for ( let s = 0; s < kinds; s ++ ) for ( const r of ROOM ) {

		bases.push( room );
		rooms.push( r );
		room += r;

	}

	const ids = instancedArray( room, 'uint' );
	const idsRead = storage( ids.value, 'uint', room ).toReadOnly();
	const work = instancedArray( WORK_ROOM, 'uint' );
	const lists = uniformArray( rooms.map( ( r, i ) => new THREE.Vector4( bases[ i ], r, 0, 0 ) ), 'vec4' );
	const dispatch = new THREE.IndirectStorageBufferAttribute( new Uint32Array( [ 256, 0, 1 ] ), 1 );
	const dispatchNode = storage( dispatch, 'uint', 3 );
	const blockDispatch = new THREE.IndirectStorageBufferAttribute( new Uint32Array( [ 1, 1, 1 ] ), 1 );
	const everyDispatch = new THREE.IndirectStorageBufferAttribute( new Uint32Array( [ 1, 1, 1 ] ), 1 );

	/** Cull one tree and file its number. */
	const file = ( id, cell, level ) => {

		const side = float( uint( 1 ).shiftLeft( level ) ).toVar();
		const tree = treeOf( cell, side );
		const half = tree.tall.mul( 0.5 ).toVar();
		const centre = vec3( tree.at.x, tree.ground.add( half ), tree.at.y ).toVar();
		If( tree.grows, () => {

			const view = showing( tree, side );
			If( view.shown.and( inside( centre, half.mul( max( side, 1.15 ) ) ) ), () => {

				const px = tree.tall.mul( u.focal ).div( view.d ).mul( random( tree.g, SALT.detail ).mul( 0.3 ).add( 0.85 ) ).toVar();
				const detail = select( px.greaterThan( LEVEL_PX[ 0 ] ), uint( 0 ), select( px.greaterThan( LEVEL_PX[ 1 ] ), uint( 1 ),
					select( px.greaterThan( LEVEL_PX[ 2 ] ), uint( 2 ), select( px.greaterThan( LEVEL_PX[ 3 ] ), uint( 3 ), uint( 4 ) ) ) ) );
				const list = tree.kind.mul( uint( LEVELS ) ).add( detail ).toVar();
				const slot = atomicAdd( counters.element( list ), uint( 1 ) ).toVar();
				const span = lists.element( list ).toVar();
				If( slot.lessThan( uint( span.y ) ), () => {

					ids.element( uint( span.x ).add( slot ) ).assign( id.bitOr( level.shiftLeft( uint( LEVEL_SHIFT ) ) ) );

				} );
				atomicAdd( counters.element( uint( COUNTERS.inView ) ), uint( 1 ).shiftLeft( level.mul( uint( 2 ) ) ) );

			} );

		} );

	};

	const numberOf = ( cell ) => cell.y.mul( uint( N ) ).add( cell.x );

	const reset = Fn( () => {

		for ( let i = 0; i < COUNTERS.count; i ++ ) atomicStore( counters.element( uint( i ) ), uint( 0 ) );

	} )().compute( 1 );

	const blocksPass = Fn( () => {

		const i = workgroupId.y.mul( u.groupsX ).add( workgroupId.x ).mul( uint( 64 ) ).add( localId.x ).toVar();
		If( i.lessThan( u.wide.mul( u.wide ) ), () => {

			const block = uvec2( i.mod( u.wide ), i.div( u.wide ) ).add( u.sub ).toVar();
			const corner = fromCamera( block.mul( uint( BLOCK ) ) ).toVar();
			const c = corner.add( ( BLOCK - 1 ) * SPACING * 0.5 ).toVar();
			// The ground's span under the block, from its middle and corners.
			const g0 = groundAt( c ).toVar();
			const span = BLOCK * SPACING * 0.5;
			const lo = g0.toVar(), hi = g0.toVar();
			for ( const [ dx, dz ] of [ [ - 1, - 1 ], [ 1, - 1 ], [ - 1, 1 ], [ 1, 1 ] ] ) {

				const h = groundAt( c.add( vec2( dx * span, dz * span ) ) );
				lo.assign( min( lo, h ) );
				hi.assign( max( hi, h ) );

			}

			const d = distance( vec3( c.x, g0.add( 5 ), c.y ), u.eye ).toVar();
			const level = levelOf( d ).toVar();
			// The radius covers the block and the ground under it, with room for
			// the relief between its samples, and the crowns of merged trees,
			// which spread 2^level times wider than one tree's.
			const spread = float( uint( 1 ).shiftLeft( level ) ).mul( u.tallest.mul( 0.5 ) );
			const across = spread.add( BLOCK * SPACING * 0.75 );
			const rise = hi.sub( lo ).mul( 0.75 ).add( u.tallest.mul( 0.5 ) ).add( 12 );
			const radius = sqrt( across.mul( across ).add( rise.mul( rise ) ) ).toVar();
			const centre = vec3( c.x, lo.add( hi ).mul( 0.5 ).add( u.tallest.mul( 0.5 ) ), c.y ).toVar();
			const near = distance( centre, u.observer ).add( radius ).greaterThan( u.near.x );
			const reached = distance( centre, u.eye ).sub( radius ).lessThan( u.far );
			If( near.and( reached ).and( inside( centre, radius ) ), () => {

				atomicAdd( counters.element( uint( COUNTERS.blocks ) ), uint( 1 ) );
				const index = block.y.mul( uint( W ) ).add( block.x ).toVar();
				If( level.equal( uint( 0 ) ), () => {

					const at = atomicAdd( counters.element( uint( COUNTERS.work ) ), uint( 4 ) ).toVar();
					If( at.add( uint( 4 ) ).lessThanEqual( uint( WORK_ROOM ) ), () => {

						for ( let k = 0; k < 4; k ++ ) work.element( at.add( uint( k ) ) ).assign( index.mul( uint( 8 ) ).add( uint( k ) ) );

					} );

				} ).ElseIf( level.equal( uint( 1 ) ), () => {

					const at = atomicAdd( counters.element( uint( COUNTERS.work ) ), uint( 1 ) ).toVar();
					If( at.lessThan( uint( WORK_ROOM ) ), () => {

						work.element( at ).assign( index.mul( uint( 8 ) ).add( uint( 4 ) ) );

					} );

				} ).Else( () => {

					// Sixteen trees or fewer: not worth a second pass.
					const side = uint( BLOCK ).shiftRight( level ).toVar();
					Loop( { start: uint( 0 ), end: side.mul( side ), type: 'uint', condition: '<' }, ( { i: k } ) => {

						const cell = block.mul( uint( BLOCK ) ).add( uvec2( k.mod( side ), k.div( side ) ).shiftLeft( uvec2( level, level ) ) ).toVar();
						file( numberOf( cell ).toVar(), cell, level );

					} );

				} );

			} );

		} );

	} )().computeKernel( [ 64, 1, 1 ] );

	const aim = Fn( () => {

		const n = min( atomicLoad( counters.element( uint( COUNTERS.work ) ) ), uint( WORK_ROOM ) );
		dispatchNode.element( uint( 0 ) ).assign( uint( 256 ) );
		dispatchNode.element( uint( 1 ) ).assign( n.add( uint( 255 ) ).div( uint( 256 ) ) );
		dispatchNode.element( uint( 2 ) ).assign( uint( 1 ) );

	} )().compute( 1 );

	const treesPass = Fn( () => {

		const at = workgroupId.y.mul( uint( 256 ) ).add( workgroupId.x ).toVar();
		If( at.lessThan( min( atomicLoad( counters.element( uint( COUNTERS.work ) ) ), uint( WORK_ROOM ) ) ), () => {

			const item = work.element( at ).toVar();
			const i = item.div( uint( 8 ) ).toVar();
			const part = item.mod( uint( 8 ) ).toVar();
			const corner = uvec2( i.mod( uint( W ) ), i.div( uint( W ) ) ).mul( uint( BLOCK ) ).toVar();
			const level = select( part.equal( uint( 4 ) ), uint( 1 ), uint( 0 ) ).toVar();
			const start = select( part.equal( uint( 4 ) ), uvec2( 0, 0 ), uvec2( part.mod( uint( 2 ) ), part.div( uint( 2 ) ) ).mul( uint( 8 ) ) );
			const cell = corner.add( start ).add( localId.xy.shiftLeft( uvec2( level, level ) ) ).toVar();
			file( numberOf( cell ).toVar(), cell, level );

		} );

	} )().computeKernel( [ 8, 8, 1 ] );

	/** One thread per cell of the searched blocks, each picking its block's
	 *  merge level for itself. */
	const everyPass = Fn( () => {

		const i = workgroupId.y.mul( u.groupsX ).add( workgroupId.x ).mul( uint( 64 ) ).add( localId.x ).toVar();
		const wide = u.wide.mul( uint( BLOCK ) ).toVar();
		If( i.lessThan( wide.mul( wide ) ), () => {

			const cell = uvec2( i.mod( wide ), i.div( wide ) ).add( u.sub.mul( uint( BLOCK ) ) ).toVar();
			const block = cell.div( uint( BLOCK ) );
			const c = fromCamera( block.mul( uint( BLOCK ) ) ).add( ( BLOCK - 1 ) * SPACING * 0.5 ).toVar();
			const level = levelOf( distance( vec3( c.x, groundAt( c ).add( 5 ), c.y ), u.eye ) ).toVar();
			const rest = uint( 1 ).shiftLeft( level ).sub( uint( 1 ) );
			If( cell.x.bitAnd( rest ).bitOr( cell.y.bitAnd( rest ) ).equal( uint( 0 ) ), () => {

				file( numberOf( cell ).toVar(), cell, level );

			} );

		} );

	} )().computeKernel( [ 64, 1, 1 ] );

	// ------------------------------------------------------------ the pictures

	const args = new THREE.IndirectStorageBufferAttribute( new Uint32Array( LISTS * 2 * 5 ), 1 );
	const argsNode = storage( args, 'uint', LISTS * 2 * 5 );
	const group = new THREE.Group();
	group.name = 'Distant forest';
	scene.add( group );
	const meshes = [];
	const trianglesOf = Array.from( { length: LISTS }, () => 0 );

	/** One species' five levels, finest first. Each level is one or two parts:
	 *  { geometry, map, alphaTest, side, shadow }. A part without a map is
	 *  coloured by its vertices. Models stand on y = 0, in metres. */
	function setLadder( kind, { height, levels } ) {

		u.heights.array[ kind ] = height;
		levels.forEach( ( parts, l ) => parts.forEach( ( part, p ) => {

			const list = kind * LEVELS + l, slot = list * 2 + p;
			const geometry = new THREE.BufferGeometry();
			for ( const name of [ 'position', 'normal', 'uv', 'color' ] ) {

				if ( part.geometry.attributes[ name ] ) geometry.setAttribute( name, part.geometry.attributes[ name ] );

			}

			geometry.setIndex( part.geometry.index );
			args.array[ slot * 5 ] = geometry.index.count;
			args.needsUpdate = true;
			geometry.setIndirect( args, slot * 20 );
			trianglesOf[ list ] += geometry.index.count / 3;
			const material = createMaterial( list, l, part );
			const mesh = new THREE.Mesh( geometry, material );
			mesh.name = 'Distant forest ' + kind + '.' + l;
			mesh.frustumCulled = false;
			mesh.userData.shadow = !! part.shadow;
			// Set now, as place() does, so shaders built ahead of time match.
			mesh.castShadow = mesh.receiveShadow = mesh.userData.shadow;
			mesh.userData.level = l;
			group.add( mesh );
			meshes.push( mesh );

		} ) );

	}

	/** Same place on screen, a little nearer the eye. */
	const nearer = ( world ) => {

		const ray = world.sub( u.eye ).toVar();
		const far = ray.length().toVar();
		const pull = min( far.mul( 0.02 ), far.mul( far ).mul( u.slack ) );
		return u.eye.add( ray.mul( far.sub( pull ).div( far.max( 1e-3 ) ) ) );

	};

	/** The tree a draw's instance stands for. */
	const drawn = ( base ) => {

		const raw = idsRead.element( base.add( instanceIndex ) ).toVar();
		const level = raw.shiftRight( uint( LEVEL_SHIFT ) ).toVar();
		const id = raw.bitAnd( uint( 2 ** LEVEL_SHIFT - 1 ) ).toVar();
		const cell = uvec2( id.mod( uint( N ) ), id.div( uint( N ) ) ).toVar();
		const side = float( uint( 1 ).shiftLeft( level ) ).toVar();
		const tree = treeOf( cell, side );
		return { tree, side, view: showing( tree, side ), root: vec3( tree.at.x, tree.ground, tree.at.y ) };

	};

	function createMaterial( list, l, part ) {

		if ( part.cast ) return castMaterial( list, l );
		const material = new THREE.MeshLambertNodeMaterial( { side: part.side ?? THREE.FrontSide, alphaTest: part.alphaTest ?? 0 } );
		const base = uniform( bases[ list ], 'uint' );
		const vTint = varyingProperty( 'vec3', 'vForestTint' );
		const vGround = varyingProperty( 'vec3', 'vForestGround' );
		const vSink = varyingProperty( 'float', 'vForestSink' );
		const vNormal = varyingProperty( 'vec3', 'vForestNormal' );
		material.positionNode = Fn( () => {

			const { tree, side, view, root } = drawn( base );
			const ct = cos( tree.turn ).toVar(), st = sin( tree.turn ).toVar();
			const p = positionGeometry.mul( vec3( side, 1, side ) ).mul( tree.size ).toVar();
			const turned = vec3( p.x.mul( ct ).add( p.z.mul( st ) ), p.y, p.z.mul( ct ).sub( p.x.mul( st ) ) );
			const n = normalGeometry;
			const normal = vec3( n.x.mul( ct ).add( n.z.mul( st ) ), n.y, n.z.mul( ct ).sub( n.x.mul( st ) ) );
			// A tree sinks into a point below its root, so it never shows
			// through the slope it stands on.
			const anchor = root.sub( vec3( 0, 2, 0 ) );
			const world = anchor.add( root.add( turned ).sub( anchor ).mul( view.sink ) ).toVar();
			vTint.assign( tree.tint );
			// Wooded ground seen from afar: the land's colour, in the trees' shade.
			vGround.assign( tintAt( tree.at ).mul( 0.7 ) );
			vSink.assign( view.own );
			vNormal.assign( mix( vec3( 0, 1, 0 ), normalize( normal ), view.own ) );
			return nearer( world );

		} )();

		const albedo = part.map ? texture( part.map, uv() ) : vec4( 1 );
		const shade = part.geometry.attributes.color ? attribute( 'color', 'vec3' ) : vec3( 1 );
		material.colorNode = vec4( mix( vGround, albedo.rgb.mul( shade ).mul( vTint ), vSink ), albedo.a );
		material.normalNode = transformNormalToView( vNormal ).normalize();
		material.name = 'Distant forest level ' + l;
		return material;

	}

	/** A tree's shadow on the ground, where the shadow maps no longer reach.
	 *  Its part is a square whose corners hold the crown's radius and the
	 *  height of its middle. It darkens whatever ground lies under it, by the
	 *  share of light the sun gives there. */
	function castMaterial( list, l ) {

		const material = new THREE.MeshBasicNodeMaterial( {
			transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.MultiplyBlending, premultipliedAlpha: true
		} );
		material.fog = false;
		material.toneMapped = false;
		const base = uniform( bases[ list ], 'uint' );
		const vShade = varyingProperty( 'float', 'vForestShade' );
		const vCorner = varyingProperty( 'vec2', 'vForestCorner' );
		material.positionNode = Fn( () => {

			const { tree, side, view, root } = drawn( base );
			const corner = positionGeometry;
			const up = max( u.sun.y, 0.16 ).toVar();
			const away = normalize( vec2( u.sun.x, u.sun.z ).negate().add( vec2( 1e-4, 0 ) ) ).toVar();
			const across = vec2( away.y.negate(), away.x );
			const height = corner.y.mul( tree.size ).toVar();
			const along = min( height.mul( sqrt( up.mul( up ).oneMinus() ) ).div( up ), height.mul( 3 ) );
			const radius = abs( corner.x ).mul( tree.size ).mul( side ).toVar();
			const flat = tree.at.add( away.mul( along.add( sign( corner.x ).mul( radius ).mul( min( up.reciprocal(), 3 ) ) ) ) )
				.add( across.mul( sign( corner.z ).mul( radius ) ) ).toVar();
			const spot = vec3( flat.x, groundAt( flat ).add( 0.3 ), flat.y );
			const world = root.add( spot.sub( root ).mul( view.sink ) ).toVar();
			const d = distance( world, u.eye );
			const strength = u.shade.oneMinus().mul( view.sink ).mul( smoothstep( 600, 760, d ) ).mul( smoothstep( 0.02, 0.1, u.sun.y ) );
			const clear = exp( u.fog.mul( d ).mul( u.fog.mul( d ) ).negate() );
			vShade.assign( strength.mul( clear ) );
			vCorner.assign( vec2( sign( corner.x ), sign( corner.z ) ) );
			return nearer( world );

		} )();
		// An ellipse with a soft edge, as a round crown throws.
		const edge = smoothstep( 0.3, 1, vCorner.length() ).oneMinus();
		material.colorNode = vec4( vec3( vShade.mul( edge ).oneMinus() ), 1 );
		material.name = 'Distant forest shadow ' + l;
		return material;

	}

	const finish = Fn( () => {

		for ( let i = 0; i < LISTS; i ++ ) {

			const n = min( atomicLoad( counters.element( uint( i ) ) ), uint( rooms[ i ] ) );
			argsNode.element( uint( i * 10 + 1 ) ).assign( n );
			argsNode.element( uint( i * 10 + 6 ) ).assign( n );

		}

	} )().compute( 1 );

	// -------------------------------------------------------------- the camera

	const eye = new THREE.Vector3(), normal = new THREE.Vector3();
	const turn = new THREE.Quaternion(), size = new THREE.Vector2();
	let cull = 'blocks', searched = 0;

	/** Point the search at the camera. observer: the world point the near
	 *  woods measure their reach from. near: [start, end] of the hand-over,
	 *  or null when the near woods are hidden. far: the furthest tree. fade:
	 *  1 to draw trees, 0 to sink them all. */
	function place( renderer, { observer, near, far, fade, slack, sun = null, shade = null, fog = null } ) {

		camera.updateMatrixWorld();
		eye.setFromMatrixPosition( camera.matrixWorld );
		turn.setFromRotationMatrix( camera.matrixWorld );
		// Only crowns near the canopy's edge take part in shadows, whatever the
		// host has set since.
		for ( const mesh of meshes ) mesh.castShadow = mesh.receiveShadow = mesh.userData.shadow;
		const cx = Math.round( eye.x / SPACING ), cz = Math.round( eye.z / SPACING );
		const ox = Math.floor( ( cx - N / 2 ) / BLOCK ) * BLOCK, oz = Math.floor( ( cz - N / 2 ) / BLOCK ) * BLOCK;
		u.origin.value.set( ox, oz );
		u.shift.value.set( ox - cx, oz - cz );
		group.position.set( cx * SPACING, 0, cz * SPACING );
		group.updateMatrixWorld();
		u.eye.value.set( eye.x - cx * SPACING, eye.y, eye.z - cz * SPACING );
		u.observer.value.set( observer.x - cx * SPACING, observer.y, observer.z - cz * SPACING );
		if ( near ) u.near.value.set( near[ 0 ], near[ 1 ] );
		else u.near.value.set( - 2, - 1 );
		u.far.value = Math.min( far, reach );
		u.fade.value = fade;
		u.slack.value = slack;
		if ( sun ) u.sun.value.copy( sun );
		if ( shade !== null ) u.shade.value = shade;
		if ( fog !== null ) u.fog.value = fog;
		renderer.getDrawingBufferSize( size );
		u.focal.value = size.y / ( 2 * Math.tan( THREE.MathUtils.degToRad( camera.fov / 2 ) ) );
		// A level no tree in reach can be large enough for costs a draw for
		// nothing: past the near woods the finest levels never fill.
		const nearest = near ? near[ 0 ] - eye.distanceTo( observer ) : 0;
		const largest = nearest > 1 ? u.tallest.value * 1.15 * u.focal.value / nearest : Infinity;
		for ( const mesh of meshes ) {

			const l = mesh.userData.level;
			mesh.visible = l === LEVELS - 1 || largest > LEVEL_PX[ l ];

		}
		// The four sides of the view, and the plane behind the eye.
		const t = Math.tan( THREE.MathUtils.degToRad( camera.fov / 2 ) );
		const sides = [ [ 1, 0, - t * camera.aspect ], [ - 1, 0, - t * camera.aspect ], [ 0, 1, - t ], [ 0, - 1, - t ], [ 0, 0, - 1 ] ];
		sides.forEach( ( s, i ) => {

			normal.set( ...s ).normalize().applyQuaternion( turn );
			u.planes.array[ i ].set( normal.x, normal.y, normal.z, - normal.dot( u.eye.value ) );

		} );
		// Search only the blocks the reach can touch.
		const want = Math.min( W, 2 * Math.ceil( u.far.value / ( BLOCK * SPACING ) ) + 2 );
		const sx = THREE.MathUtils.clamp( Math.floor( ( cx - ox ) / BLOCK ) - want / 2, 0, W - want );
		const sz = THREE.MathUtils.clamp( Math.floor( ( cz - oz ) / BLOCK ) - want / 2, 0, W - want );
		u.sub.value.set( sx, sz );
		u.wide.value = want;
		if ( want !== searched ) {

			searched = want;
			setGroups( blockDispatch, Math.ceil( want * want / 64 ) );
			setGroups( everyDispatch, Math.ceil( want * want * BLOCK * BLOCK / 64 ) );

		}

	}

	function setGroups( attribute, groups ) {

		const x = Math.min( groups, 65535 );
		attribute.array.set( [ x, Math.ceil( groups / x ), 1 ] );
		attribute.needsUpdate = true;

	}

	function setDispatchWidth( attribute ) {

		u.groupsX.value = attribute.array[ 0 ];

	}

	// --------------------------------------------------------------- each frame

	const timer = { gpu: null, list: [], run: 0, frame: 0, every: 8 };

	function steps( renderer, by = cull ) {

		const list = [ () => renderer.compute( reset ) ];
		if ( by === 'every' ) list.push( () => {

			setDispatchWidth( everyDispatch );
			renderer.compute( everyPass, everyDispatch );

		} );
		else list.push( () => {

			setDispatchWidth( blockDispatch );
			renderer.compute( blocksPass, blockDispatch );

		}, () => renderer.compute( aim ), () => renderer.compute( treesPass, dispatch ) );
		list.push( () => renderer.compute( finish ) );
		return list;

	}

	/** Runs each step under its own timer and files the sum of the GPU's times
	 *  for them, once the GPU reports them. One timer over every step would also
	 *  count the GPU waiting between them. Drawing is left untimed: Apple GPUs
	 *  overlap one frame's drawing with the next, so its timestamps overstate it. */
	let warming = null, computeWarmed = false;

	function search( renderer ) {

		if ( warming ) return;
		computeWarmed = true;
		const list = steps( renderer );
		if ( ! timer.gpu && renderer.backend?.isWebGPUBackend && renderer.backend.device?.features.has( 'timestamp-query' ) ) timer.gpu = new THREE.GPUTimer( renderer );
		// Reading the GPU's clock back costs a little; sample one frame in `every`.
		if ( ! timer.gpu || timer.frame ++ % timer.every !== 0 ) {

			for ( const work of list ) work();
			return;

		}

		const run = timer.run;
		const parts = list.map( ( work ) => {

			timer.gpu.begin();
			work();
			return timer.gpu.end();

		} );
		Promise.all( parts ).then( ( times ) => {

			if ( run !== timer.run || times.some( ( t ) => ! t || ! ( t.delta > 0 ) ) ) return;
			timer.list.push( times.reduce( ( sum, t ) => sum + t.delta, 0 ) );
			if ( timer.list.length > 60 ) timer.list.shift();

		} ).catch( () => {} );

	}

	async function readCounts( renderer ) {

		const raw = new Uint32Array( await renderer.getArrayBufferAsync( counters.value ) );
		const drawn = rooms.map( ( r, i ) => Math.min( raw[ i ], r ) );
		return {
			drawn: drawn.reduce( ( a, b ) => a + b, 0 ),
			lists: Array.from( raw.slice( 0, LISTS ) ),
			triangles: drawn.reduce( ( a, n, i ) => a + n * trianglesOf[ i ], 0 ),
			full: rooms.some( ( r, i ) => raw[ i ] > r ),
			inView: raw[ COUNTERS.inView ],
			blocks: raw[ COUNTERS.blocks ],
			work: raw[ COUNTERS.work ]
		};

	}

	const middle = ( list ) => list.length ? [ ...list ].sort( ( a, b ) => a - b )[ list.length >> 1 ] : 0;

	/** Build the search's compute shaders ahead of its first frame. */
	function warm( renderer ) {

		if ( warming || computeWarmed || ! renderer?.compileComputeAsync ) return warming;
		warming = Promise.resolve( renderer.compileComputeAsync( [ reset, blocksPass, aim, treesPass, everyPass, finish ] ) )
			.finally( () => {

				warming = null;
				computeWarmed = true;

			} );
		return warming;

	}

	return {
		group, uniforms: u, cells: N, setLadder, place, search, readCounts, warm,
		get cull() {

			return cull;

		},
		set cull( value ) {

			cull = value === 'every' ? 'every' : 'blocks';

		},
		/** Time the search on one frame in this many. */
		set timeEvery( n ) {

			timer.every = Math.max( 1, n | 0 );

		},
		/** Median GPU time of the search, in ms, over the last frames. */
		get searchMs() {

			return middle( timer.list );

		},
		clearTimes() {

			timer.run ++;
			timer.list.length = 0;

		},
		/** Both ways of searching must file the same trees, from the same frame. */
		async check( renderer ) {

			const read = async ( by ) => {

				for ( const work of steps( renderer, by ) ) work();
				return readCounts( renderer );

			};

			const blocks = await read( 'blocks' );
			const every = await read( 'every' );
			for ( const work of steps( renderer ) ) work();
			return { same: blocks.lists.every( ( n, i ) => n === every.lists[ i ] ) && blocks.inView === every.inView, blocks, every };

		},
		dispose() {

			group.removeFromParent();
			for ( const mesh of meshes ) {

				mesh.geometry.dispose();
				mesh.material.dispose();

			}

			for ( const pass of [ reset, blocksPass, aim, treesPass, everyPass, finish ] ) pass.dispose();
			for ( const buffer of [ counters.value, ids.value, work.value, dispatch, blockDispatch, everyDispatch, args ] ) buffer.dispose();

		}
	};

}
