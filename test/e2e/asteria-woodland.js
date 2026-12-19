// CPU checks for the woodland share the terrain rings hand to the distant
// forest. Run with node test/e2e/asteria-woodland.js.
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { hash } from '../../examples/jsm/asteria/AsteriaCanopy.js';
import { cellRandomCpu, SPACING, STRAY } from '../../examples/jsm/asteria/AsteriaForestField.js';
import { createGeography } from '../../examples/jsm/asteria/AsteriaGeography.js';
import { createTerrain } from '../../examples/jsm/asteria/AsteriaTerrain.js';
import { NEAR_REACH, TREE_STEP } from '../../examples/jsm/asteria/AsteriaCanopy.js';

const radius = 6371000;
const surface = new Float32Array( 16 * 8 ).fill( 800 );
const albedo = { userData: {
	geography: { surface, pixels: new Uint8Array( surface.length * 4 ).fill( 180 ) },
	oceanMask: { image: { width: 16, height: 8, data: new Uint8Array( surface.length * 4 ) } }
} };

// The field plants the near woods' cells: same spacing, same stray, same draws.
assert.equal( SPACING, TREE_STEP );
assert.equal( STRAY, 0.83 );
for ( const [ i, j, salt ] of [ [ 0, 0, 1 ], [ - 5, 17, 3 ], [ 123456, - 98765, 13 ], [ - 1, - 1, 9 ] ] ) {

	assert.equal( cellRandomCpu( 876, i, j, salt ), hash( 876, i, j, salt ) );

}

assert( NEAR_REACH < 600, 'The field starts beyond the near trees' );

function share( terrain, x, z ) {

	const biome = terrain.biomeAt( x, z );
	if ( terrain.landingMargin( x, z ) < 15 ) return 0;
	return biome === 'Forest' ? 1 : biome === 'Grassland' ? 0.23 * ( 1 - 0.8 * terrain.drynessAt( x, z ) ) : 0;

}

for ( const natural of [ false, true ] ) {

	const planet = { surface: 'earth', seed: 876, color: 0x688748, temperature: 285 };
	const scene = new THREE.Scene();
	// A natural site on the equator; the landing valley's woods west of the pad.
	const quaternion = natural ? new THREE.Quaternion().setFromAxisAngle( new THREE.Vector3( 1, 0, 0 ), Math.PI / 2 ) : new THREE.Quaternion();
	const geography = createGeography( { planet, radius, globe: { quaternion }, albedo } );
	const terrain = createTerrain( { planet, scene, radius, seed: planet.seed, geography, natural } );
	terrain.update( 0, 0, 30000 );
	assert( terrain.rings.levels.every( ( level ) => ! level || level.samples.every( ( v, i ) => i % 14 !== 13 || v === 0 ) ), 'No woodland until the forest asks' );
	terrain.woods = true;
	const [ x0, z0 ] = natural ? [ 0, 1500 ] : [ - 600, 0 ];
	terrain.update( x0, z0, Math.max( 0, terrain.heightAt( x0, z0 ) ) + 400 );
	const { levels, cells, sample, clearance } = terrain.rings;
	assert.equal( sample, 14 );
	assert( clearance > 0 );
	const shown = levels.filter( ( level ) => level?.mesh.visible );
	assert( shown.length > 8, 'Rings to the horizon' );
	let fine = 0, agree = 0, woods = 0;
	const means = [];
	for ( const level of shown ) {

		let sum = 0, n = 0;
		for ( let j = 4; j <= cells - 4; j += 3 ) for ( let i = 4; i <= cells - 4; i += 3 ) {

			const k = j * ( cells + 1 ) + i, value = level.samples[ k * sample + 13 ];
			assert( value >= 0 && value <= 1, 'Woodland is a share' );
			sum += value;
			n ++;
			if ( level.step > 12 ) continue;
			const x = level.x + ( i - cells / 2 ) * level.step, z = level.z + ( j - cells / 2 ) * level.step;
			const want = share( terrain, x, z );
			fine ++;
			if ( Math.abs( want - value ) < 1e-6 ) agree ++;
			if ( want === 1 ) woods ++;

		}

		means.push( { step: level.step, mean: sum / n } );

	}

	// Fine rings follow the near woods' own rule, sample for sample. The
	// rings leave out relief finer than they draw, so a few samples on a
	// threshold may fall the other way.
	assert( fine > 500 && agree / fine > 0.97, `Woodland follows the near woods (${ agree } of ${ fine })` );
	assert( woods > 0, 'Some woods near the site' );
	if ( ! natural ) {

		// The pad stays clear on every ring.
		for ( const level of shown ) {

			for ( let j = 0; j <= cells; j ++ ) for ( let i = 0; i <= cells; i ++ ) {

				const x = level.x + ( i - cells / 2 ) * level.step, z = level.z + ( j - cells / 2 ) * level.step;
				if ( terrain.landingMargin( x, z ) < 15 ) assert.equal( level.samples[ ( j * ( cells + 1 ) + i ) * sample + 13 ], 0 );

			}

		}

	}

	console.log( natural ? 'natural site' : 'landing valley', `woodland matches the near woods at ${ agree } of ${ fine } fine samples; mean share by ring`,
		means.map( ( m ) => m.step + ' m ' + m.mean.toFixed( 2 ) ).join( ', ' ) );
	terrain.dispose();

}

console.log( 'Asteria woodland: the rings carry the near woods\' rule to the distant forest.' );
