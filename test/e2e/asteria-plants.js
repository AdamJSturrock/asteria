// CPU checks for packed plants. Run with node test/e2e/asteria-plants.js.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { foliageOf, plantsOf, stonesOf, unpackPlant } from '../../examples/jsm/asteria/AsteriaPlants.js';

const root = new URL( '../../examples/models/asteria/', import.meta.url );
const index = JSON.parse( await readFile( new URL( 'plants.json', root ) ) );
const files = new Set( ( await readdir( root ) ).filter( name => name.endsWith( '.bin' ) ).map( name => name.slice( 0, - 4 ) ) );
assert.deepEqual( [ ...files ].sort(), index.map( item => item.id ).sort(), 'The index and the models disagree' );

// Every planet's list must name models that ship, and stay the same.
const used = new Set();
for ( let seed = 1; seed < 1500; seed ++ ) {

	const planet = { seed: Math.imul( seed, 2654435761 ) >>> 0, temperature: 225 + seed % 110, surface: [ 'earth', 'desert', 'ice', 'lava', 'rock' ][ seed % 5 ] };
	const { trees, herbs } = plantsOf( planet ), stones = stonesOf( planet );
	assert.deepEqual( plantsOf( planet ).trees, trees );
	assert( trees.length === 5 && new Set( trees ).size === 5 && herbs.length >= 4 && stones.length >= 2 );
	for ( const id of [ ...trees, ...herbs, ...stones ] ) {

		assert( files.has( id ), 'Missing model ' + id );
		used.add( id );

	}

}

assert.equal( used.size, files.size, 'Some models are never planted: ' + [ ...files ].filter( id => ! used.has( id ) ) );

const foliage = foliageOf( 12, 3200 );
assert.deepEqual( foliageOf( 12, 3200 ), foliage );
for ( const { id, role, height } of index ) {

	const bytes = await readFile( new URL( id + '.bin', root ) );
	const parts = unpackPlant( bytes.buffer.slice( bytes.byteOffset, bytes.byteOffset + bytes.length ), role === 'rock' ? null : foliage );
	let top = 0, triangles = 0;
	assert( parts.length === 1 || parts.length === 2 );
	for ( const { geometry, map } of parts ) {

		const { position } = geometry.attributes, ids = geometry.index.array;
		assert( Math.max( ...ids ) < position.count, id + ' points outside its vertices' );
		assert( position.array.every( Number.isFinite ) && geometry.attributes.normal.array.every( Number.isFinite ) );
		assert( map.image.data.some( ( v, i ) => i % 4 === 3 && v > 0 ), id + ' is transparent' );
		geometry.computeBoundingBox();
		top = Math.max( top, geometry.boundingBox.max.y );
		triangles += ids.length / 3;

	}

	assert( Math.abs( top - height ) < 0.02, id + ' lost its height' );
	assert( triangles > 40 && triangles < 4200, id + ' has ' + triangles + ' triangles' );

}

console.log( 'Asteria plants: ' + index.length + ' models unpack, and every planet keeps its own set.' );
