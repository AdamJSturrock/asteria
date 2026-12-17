// CPU regression checks for woodland placement and the distant canopy.
// Run with node test/e2e/asteria-flora.js.
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { createFlora } from '../../examples/jsm/asteria/AsteriaFlora.js';
import {
	CANOPY_BUDGET, CANOPY_FADE, CANOPY_REACH, CANOPY_RISE, NEAR_SINK,
	canopyScale, cellKey, cellOf, nearShown, prune, spiral
} from '../../examples/jsm/asteria/AsteriaCanopy.js';

const radius = 6371000, seed = 876;
const drop = ( x, z ) => {

	const d = x * x + z * z;
	return d / ( radius + Math.sqrt( radius * radius - d ) );

};

// Rolling forest and meadow, a flat just 0.2 m above the sea that is
// mislabelled as forest, then open sea east of x = 420.
function createTerrain( sea = false ) {

	const calls = { biome: 0, height: 0 };
	const elevation = ( x, z ) => sea || x > 420 ? - 4 : x > 380 ? 0.2 : 30 + 8 * Math.sin( x / 97 ) * Math.cos( z / 61 );
	return {
		calls, elevation,
		heightAt( x, z ) {

			calls.height ++;
			return elevation( x, z ) - drop( x, z );

		},
		biomeAt( x, z ) {

			calls.biome ++;
			if ( sea || x > 420 ) return 'Ocean';
			return x > 380 || Math.sin( x / 150 + z / 210 ) > - 0.3 ? 'Forest' : 'Grassland';

		},
		landingMargin: () => Infinity
	};

}

function world( { surface = 'earth', floraSeed = seed, terrain = createTerrain() } = {} ) {

	const scene = new THREE.Scene();
	const api = createFlora( { scene, planet: { surface, seed }, radius, seed: floraSeed, terrain } );
	const group = scene.getObjectByName( 'Coastal woodland' );
	const named = test => group ? group.children.filter( mesh => test( mesh.name ) ) : [];
	return {
		scene, terrain, api, group,
		canopy: named( name => name === 'Distant canopy' ),
		near: named( name => name.startsWith( 'Tree ' ) )
	};

}

function instances( mesh ) {

	const matrix = new THREE.Matrix4(), color = new THREE.Color(), list = [];
	for ( let i = 0; i < mesh.count; i ++ ) {

		mesh.getMatrixAt( i, matrix );
		mesh.getColorAt( i, color );
		const e = matrix.elements.slice();
		list.push( { e, c: color.toArray(), x: e[ 12 ], y: e[ 13 ], z: e[ 14 ] } );

	}

	return list;

}

// Update until a frame samples no terrain. Returns the frames taken.
function settle( w, x, z, altitude ) {

	let frames = 0, before;
	do {

		before = w.terrain.calls.biome;
		w.api.update( x, z, altitude, frames / 60 );
		assert( ++ frames < 64, 'Canopy never finished sampling' );

	} while ( w.terrain.calls.biome > before );

	return frames;

}

const snapshot = w => w.canopy.map( mesh => [ mesh.count, ...mesh.instanceMatrix.array.subarray( 0, mesh.count * 16 ), ...mesh.instanceColor.array.subarray( 0, mesh.count * 3 ) ] );

// --- Pure helpers -------------------------------------------------------

// Fading: the canopy is absent wherever near trees stand whole, complete
// before the smallest tree has flattened, and the pair never leaves a gap.
for ( let d = 0; d <= 700; d += 0.25 ) {

	if ( d <= NEAR_SINK[ 0 ] ) assert.equal( canopyScale( d ), 0, 'Canopy doubled a whole near tree' );
	if ( d >= CANOPY_RISE[ 1 ] && d <= CANOPY_FADE[ 0 ] ) assert.equal( canopyScale( d ), 1, 'Canopy incomplete within 600 m' );
	if ( d >= CANOPY_FADE[ 1 ] ) assert.equal( canopyScale( d ), 0 );
	for ( let size = 0.58; size <= 1.081; size += 0.05 ) {

		if ( d >= NEAR_SINK[ 1 ] ) assert.equal( nearShown( d, size ), 0 );
		if ( d < CANOPY_FADE[ 0 ] ) assert( nearShown( d, size ) + canopyScale( d ) > 0.95, `Woodland gap at ${ d } m` );

	}

}

assert( CANOPY_FADE[ 0 ] >= 600 && CANOPY_REACH >= CANOPY_FADE[ 1 ] );

// Cells come nearest first, once each, and cover the disc.
const order = spiral( 3 );
assert.deepEqual( [ order[ 0 ], order[ 1 ] ], [ 0, 0 ] );
const seen = new Set();
let last = 0;
for ( let k = 0; k < order.length; k += 2 ) {

	const d = order[ k ] ** 2 + order[ k + 1 ] ** 2;
	assert( d >= last, 'Spiral out of order' );
	last = d;
	seen.add( cellKey( order[ k ], order[ k + 1 ] ) );

}

assert.equal( seen.size, order.length / 2 );
for ( let j = - 4; j <= 4; j ++ ) for ( let i = - 4; i <= 4; i ++ ) if ( i * i + j * j <= 16 ) assert( seen.has( cellKey( i, j ) ) );

for ( const [ i, j ] of [[ 0, 0 ], [ - 1, 1 ], [ 140000, - 140000 ], [ - 8388607, 8388607 ]] ) assert.deepEqual( cellOf( cellKey( i, j ) ), [ i, j ] );

// The cache keeps only the neighbourhood once it passes its limit.
const cache = new Map();
for ( let j = - 100; j < 100; j ++ ) for ( let i = - 100; i < 100; i ++ ) cache.set( cellKey( i, j ), null );
assert.equal( prune( cache, 0, 0, 10, cache.size ), 0, 'Pruned below the limit' );
prune( cache, 30, - 20, 10, 1000 );
assert.equal( cache.size, 21 * 21 );
for ( const key of cache.keys() ) {

	const [ i, j ] = cellOf( key );
	assert( Math.abs( i - 30 ) <= 10 && Math.abs( j + 20 ) <= 10 );

}

// --- Space and open water ------------------------------------------------

for ( const surface of [ 'rock', 'ice', 'gas' ] ) {

	const barren = world( { surface } );
	assert.equal( barren.scene.children.length, 0, 'Trees on a ' + surface + ' world' );
	barren.api.update( 0, 0, 2, 0 );
	barren.api.dispose();

}

const ocean = world( { surface: 'ocean', terrain: createTerrain( true ) } );
settle( ocean, 0, 0, 20 );
assert( ocean.canopy.length === 4 && ocean.canopy.every( mesh => mesh.count === 0 && ! mesh.visible ), 'Canopy floating on the sea' );
ocean.api.dispose();

// --- Distant canopy -------------------------------------------------------

// Reference copy of the original near-tree placement, so the refactor that
// shares sites with the canopy cannot move, recolour or reorder a tree.
function referenceTrees( terrain, x, z ) {

	const random = ( i, j, salt ) => {

		let h = seed ^ Math.imul( i, 0x7feb352d ) ^ Math.imul( j, 0x846ca68b ) ^ Math.imul( salt, 0x9e3779b9 );
		h = Math.imul( h ^ ( h >>> 16 ), 0x85ebca6b );
		h = Math.imul( h ^ ( h >>> 13 ), 0xc2b2ae35 );
		return ( ( h ^ ( h >>> 16 ) ) >>> 0 ) / 4294967296;

	};

	const ground = ( px, pz, tree ) => {

		const biome = terrain.biomeAt( px, pz );
		if ( biome !== 'Forest' && biome !== 'Grassland' ) return;
		if ( tree && biome !== 'Forest' && random( Math.floor( px ), Math.floor( pz ), 8 ) > 0.23 ) return;
		const y = terrain.heightAt( px, pz );
		if ( y > - drop( px, pz ) + 0.4 ) return y;

	};

	const clearing = [[ 73, - 12, 0, 0.88 ], [ 76, 12, 2, 0.93 ]];
	const out = Array.from( { length: 8 }, () => [] );
	const matrix = new THREE.Matrix4(), scale = new THREE.Vector3(), color = new THREE.Color();
	const put = k => out[ k ].push( { e: Array.from( Float32Array.from( matrix.elements ) ), c: Array.from( Float32Array.from( color.toArray() ) ) } );
	const step = 14, reach = 232, n = Math.ceil( reach / step ), cx = Math.round( x / step ), cz = Math.round( z / step );
	for ( let j = cz - n; j <= cz + n; j ++ ) {

		for ( let i = cx - n; i <= cx + n; i ++ ) {

			const px = ( i + 0.83 * ( random( i, j, 1 ) - 0.5 ) ) * step;
			const pz = ( j + 0.83 * ( random( i, j, 2 ) - 0.5 ) ) * step;
			if ( ( px - x ) ** 2 + ( pz - z ) ** 2 > reach ** 2 ) continue;
			if ( px > 51 && px < 104 && pz > - 57 && pz < - 27 ) continue;
			if ( pz < 0 && pz > - 100 && Math.abs( px ) < 7 - pz * 0.26 ) continue;
			const cover = random( i, j, 3 );
			if ( cover > 0.67 ) continue;
			if ( clearing.some( ( [ tx, tz ] ) => ( px - tx ) ** 2 + ( pz - tz ) ** 2 < 64 ) ) continue;
			const y = ground( px, pz, true );
			if ( y === undefined ) continue;
			const variation = random( i, j, 4 );
			matrix.makeRotationY( random( i, j, 5 ) * Math.PI * 2 ).scale( scale.setScalar( 0.58 + 0.5 * variation ) );
			matrix.setPosition( px, y - 0.17, pz );
			color.setRGB( 0.78 + variation * 0.52, 0.77 + cover * 0.38, 0.9 + variation * 0.22 );
			const index = Math.floor( random( i, j, 6 ) * 4 ) * 2;
			put( index );
			put( index + 1 );

		}

	}

	for ( const [ px, pz, index, size ] of clearing ) {

		if ( ( px - x ) ** 2 + ( pz - z ) ** 2 > reach ** 2 ) continue;
		const y = ground( px, pz, false );
		if ( y === undefined ) continue;
		matrix.makeRotationY( random( px, pz, 7 ) * Math.PI * 2 ).scale( scale.setScalar( size ) );
		matrix.setPosition( px, y - 0.17, pz );
		color.setRGB( 1.1, 1, 0.96 );
		put( index );
		put( index + 1 );

	}

	return out;

}

const a = world();
assert.equal( a.canopy.length, 4 );
assert.equal( a.near.length, 8 );
for ( const [ k, mesh ] of a.canopy.entries() ) {

	assert( mesh.geometry.getAttribute( 'root' ).isInstancedBufferAttribute && mesh.material.positionNode );
	// Each proxy sits within its species' foliage and keeps its green cast.
	const leaves = a.near[ k * 2 + 1 ].geometry;
	leaves.computeBoundingBox();
	mesh.geometry.computeBoundingBox();
	const box = mesh.geometry.boundingBox, foliage = leaves.boundingBox;
	assert.equal( box.min.y, - 1 );
	assert( box.max.y > 2 && box.max.y <= foliage.max.y + 1e-6 && box.max.x <= foliage.max.x + 1e-6 && box.min.z >= foliage.min.z - 1e-6 );
	assert.equal( mesh.geometry.index.count, 18 );
	const { data, width } = mesh.material.map.image;
	for ( const [ x, y ] of [ [ 0, 0 ], [ 0.5, 0 ], [ 0, 0.5 ] ] ) {

		let green = 0, gaps = 0;
		for ( let j = y * width; j < ( y + 0.5 ) * width; j ++ ) for ( let i = x * width; i < ( x + 0.5 ) * width; i ++ ) {

			const p = ( j * width + i ) * 4;
			if ( data[ p + 3 ] === 0 ) gaps ++;
			if ( data[ p + 1 ] > data[ p ] && data[ p + 1 ] > data[ p + 2 ] ) green ++;

		}

		assert( green > 100 && gaps > 100, 'Missing foliage or transparency in canopy projection' );

	}

}

// Above the near trees, each frame samples at most the budget of new
// cells, plus the two clearing landmarks once, until the cache is full.
let frames = 0, before;
do {

	before = { ...a.terrain.calls };
	a.api.update( 0, 0, 300, frames / 60 );
	frames ++;
	assert( a.terrain.calls.biome - before.biome <= CANOPY_BUDGET + 2, 'Unbounded canopy sampling' );
	assert( a.terrain.calls.height - before.height <= CANOPY_BUDGET + 3, 'Unbounded height sampling' );

} while ( a.terrain.calls.biome > before.biome && frames < 64 );

assert( frames > 4, 'Canopy sampled in a single frame' );
assert( a.group.visible && a.near.every( mesh => ! mesh.visible ), 'Near trees drawn above 235 m' );
assert( a.canopy.every( mesh => mesh.visible ) );

// It reaches 600 m, stays off the sea and sea-level flats, and every root
// sits exactly on the terrain.
const sites = a.canopy.flatMap( mesh => {

	const roots = mesh.geometry.getAttribute( 'root' );
	return instances( mesh ).map( ( site, i ) => {

		assert.deepEqual( [ roots.getX( i ), roots.getY( i ), roots.getZ( i ) ], [ site.x, site.y, site.z ], 'Root and transform disagree' );
		return site;

	} );

} );
const ranges = sites.map( site => Math.hypot( site.x, site.z ) );
assert( Math.max( ...ranges ) >= 600 && Math.max( ...ranges ) <= CANOPY_REACH + 0.01 );
assert( ranges.filter( r => r > 600 && r < CANOPY_FADE[ 1 ] ).length > 100, 'Sparse canopy at 600 m' );
assert( sites.some( site => site.x > 300 ), 'Test forest never reached the coast' );
for ( const site of sites ) {

	assert( site.x <= 380, 'Canopy on water or a sea-level flat' );
	assert( Math.abs( site.y - ( a.terrain.elevation( site.x, site.z ) - drop( site.x, site.z ) - 0.17 ) ) < 1e-3, 'Floating or buried canopy' );

}

// Standing still samples nothing more.
const sampled = a.terrain.calls.biome;
a.api.update( 0, 0, 300, 1 );
a.api.update( 0, 0, 280, 2 );
assert.equal( a.terrain.calls.biome, sampled, 'Canopy cache missed' );

// Descend among the trees. Near trees match the original placement exactly,
// and each has a canopy crown with an identical transform and tint.
a.api.update( 0, 0, 2, 3 );
const reference = referenceTrees( createTerrain(), 0, 0 );
let near = 0;
for ( const [ k, mesh ] of a.near.entries() ) {

	assert( mesh.visible );
	const actual = instances( mesh );
	assert.equal( actual.length, reference[ k ].length, 'Near tree count changed' );
	actual.forEach( ( tree, i ) => {

		assert.deepEqual( tree.e, reference[ k ][ i ].e, 'Near tree moved' );
		assert.deepEqual( tree.c, reference[ k ][ i ].c, 'Near tree recoloured' );

	} );
	near += actual.length;

}

assert( near > 400, 'Too few near trees to test' );
for ( let s = 0; s < 4; s ++ ) {

	const crowns = new Map( instances( a.canopy[ s ] ).map( crown => [ crown.x + ',' + crown.z, crown ] ) );
	for ( const tree of instances( a.near[ s * 2 ] ) ) {

		const crown = crowns.get( tree.x + ',' + tree.z );
		assert( crown, 'Near tree without a distant crown' );
		assert.deepEqual( crown.e, tree.e );
		assert.deepEqual( crown.c, tree.c );

	}

}

for ( const [ s, x, z ] of [[ 0, 73, - 12 ], [ 1, 76, 12 ]] ) {

	assert( instances( a.canopy[ s ] ).some( crown => crown.x === x && crown.z === z ), 'Clearing landmark missing from the canopy' );

}

// Same seed, same canopy. Another seed, another forest.
const b = world();
settle( b, 0, 0, 300 );
assert.deepEqual( snapshot( b ), snapshot( a ), 'Canopy is not deterministic' );
const c = world( { floraSeed: 877 } );
settle( c, 0, 0, 300 );
assert.notDeepEqual( snapshot( c ), snapshot( a ), 'Seed ignored' );
b.api.dispose();
c.api.dispose();

// Short hops reuse the cache. A long journey evicts the start, and
// returning rebuilds an identical canopy from fresh samples.
settle( a, 0, 30, 300 );
const start = snapshot( a );
let hop = a.terrain.calls.biome;
a.api.update( 0, 40, 300, 4 );
assert.equal( a.terrain.calls.biome, hop, 'Rebuilt within 24 m' );
for ( let z = 50; z <= 3200; z += 20 ) a.api.update( 0, z, 300, 5 );
settle( a, 0, 3200, 300 );
hop = a.terrain.calls.biome;
settle( a, 0, 30, 300 );
assert( a.terrain.calls.biome > hop, 'Cache was never pruned' );
assert.deepEqual( snapshot( a ), start, 'Cache history changed the canopy' );

// The canopy's distance fade retires it before the group hides.
a.api.update( 0, 30, CANOPY_FADE[ 1 ] - 1, 6 );
assert( a.group.visible );
for ( const altitude of [ CANOPY_FADE[ 1 ], 400000 ] ) {

	a.api.update( 0, 30, altitude, 7 );
	assert.equal( a.group.visible, false, 'Woodland visible from space' );

}

// Disposal releases every canopy resource and detaches the group.
let released = 0;
for ( const mesh of a.canopy ) {

	mesh.geometry.addEventListener( 'dispose', () => released ++ );
	mesh.material.addEventListener( 'dispose', () => released ++ );
	mesh.material.map.addEventListener( 'dispose', () => released ++ );

}

a.api.dispose();
assert.equal( released, 12 );
assert.equal( a.scene.getObjectByName( 'Coastal woodland' ), undefined );

console.log( 'Asteria flora: exact near trees, 600 m canopy, bounded sampling, fading and disposal passed.' );
