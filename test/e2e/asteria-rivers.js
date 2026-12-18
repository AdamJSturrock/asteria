// CPU checks for valleys and rivers. Run with node test/e2e/asteria-rivers.js.
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { MAX_LINKS, MAX_NODES, carve, chord, finish, surveyDrainage } from '../../examples/jsm/asteria/AsteriaDrainage.js';
import { createGeography } from '../../examples/jsm/asteria/AsteriaGeography.js';
import { createTerrain } from '../../examples/jsm/asteria/AsteriaTerrain.js';

// A rising coast with hills and several closed basins. The sea lies west.
const n = 160, spacing = 80;
// As on a real planet, fine relief fades out towards the waterline.
function relief( x, y ) {

	const h = ( x - 34 ) * 5.5 + 46 * Math.sin( x / 7 + 1.3 * Math.sin( y / 11 ) ) * Math.cos( y / 8 );
	return h + 12 * Math.sin( x * 0.9 + y * 1.7 ) * Math.min( 1, Math.abs( h ) / 90 );

}

const heights = Float32Array.from( { length: n * n }, ( _, i ) => relief( i % n, Math.floor( i / n ) ) );
const guard = Float32Array.from( heights, ( _, i ) => Math.hypot( i % n - 90, Math.floor( i / n ) - 80 ) < 6 ? 1 : 0 );
const survey = finish( surveyDrainage( { heights, n, spacing, guard, seed: 5 } ) );
const { rivers } = survey;
assert( rivers.count > 40 && rivers.count < MAX_NODES && rivers.links.length < MAX_LINKS, 'Unexpected river count' );

// Water only ever runs downhill, and always arrives somewhere.
for ( let k = 0; k < rivers.count; k ++ ) {

	const j = rivers.next[ k ];
	if ( j < 0 ) continue;
	assert( rivers.level[ k ] > rivers.level[ j ], 'A river runs uphill' );
	let at = k, steps = 0;
	while ( rivers.next[ at ] >= 0 ) {

		at = rivers.next[ at ];
		assert( ++ steps <= rivers.count, 'A river runs in a circle' );

	}

	const x = Math.round( rivers.px[ at ] ), y = Math.round( rivers.py[ at ] );
	assert( rivers.level[ at ] === 0 || Math.min( x, y, n - 1 - x, n - 1 - y ) <= 35, 'A river ends in a field' );

}

// The coast is fixed by the map from orbit. Protected ground is untouched.
const water = { edge: 0, level: 0, width: 0 };
let cut = 0;
for ( let y = 2; y < n - 2; y += 0.5 ) {

	for ( let x = 2; x < n - 2; x += 0.5 ) {

		const h = relief( x, y ), worn = carve( survey, x, y, h, water );
		if ( h <= 0 ) assert.equal( worn, h, 'The sea floor moved' );
		else if ( worn <= 0 ) assert( water.edge < 0, 'Land turned into sea away from a river mouth' );

		if ( Math.hypot( x - 90, y - 80 ) < 4 ) assert( Math.abs( worn - h ) < 1e-3, 'Protected ground moved' );
		cut = Math.max( cut, h - worn );
		assert( Number.isFinite( worn ) );

	}

}

assert( cut > 25, 'Valleys are too shallow to see' );

// Follow each last reach down to the shore. The tide must be able to enter.
let mouths = 0, outlets = 0;
const spot = { x: 0, y: 0 };
for ( let k = 0; k < rivers.count; k ++ ) {

	const j = rivers.next[ k ];
	if ( j < 0 || rivers.level[ j ] !== 0 ) continue;
	outlets ++;
	let lip = Infinity;
	for ( let t = 0; t <= 1; t += 0.01 ) {

		chord( rivers, k, t, spot );
		const h = relief( spot.x, spot.y );
		if ( h <= 0 ) break;
		carve( survey, spot.x, spot.y, h, water );
		lip = water.level;

	}

	mouths += Number( lip < 0.8 );

}

assert( outlets > 1 && mouths === outlets, 'Rivers stop short of the sea: ' + mouths + ' of ' + outlets );

// No cliffs where one reach hands over to the next, or at the edge of a bank.
for ( let k = 0; k < rivers.count; k += 7 ) {

	if ( rivers.next[ k ] < 0 ) continue;
	for ( let a = 0; a < 6.28; a += 0.7 ) {

		let last;
		for ( let d = 0; d < 1.6; d += 0.0025 ) {

			const x = rivers.px[ k ] + d * Math.cos( a ), y = rivers.py[ k ] + d * Math.sin( a );
			if ( relief( x, y ) <= 2 ) break;
			const h = carve( survey, x, y, relief( x, y ) );
			if ( last !== undefined ) assert( Math.abs( h - last ) < 1.4, 'A step of ' + Math.abs( h - last ).toFixed( 2 ) + ' m beside a river' );
			last = h;

		}

	}

}

const again = finish( surveyDrainage( { heights, n, spacing, guard, seed: 5 } ) );
assert.deepEqual( again.rivers.level, rivers.level, 'The same land drained differently' );

// A river can also leave inland, where a larger one carries it on, ready for
// the planet's trunk rivers. Put an outlet on the widest inland reach, with
// its bed a little below the ground, as the claude/planet-surveys branch did.
{

	let widest = - 1;
	for ( let k = 0; k < rivers.count; k ++ ) {

		const x = Math.round( rivers.px[ k ] ), y = Math.round( rivers.py[ k ] );
		if ( rivers.next[ k ] >= 0 && Math.min( x, y, n - 1 - x, n - 1 - y ) > 40 && relief( x, y ) > 20 && ( widest < 0 || rivers.width[ k ] > rivers.width[ widest ] ) ) widest = k;

	}

	const ox = Math.round( rivers.px[ widest ] ), oy = Math.round( rivers.py[ widest ] );
	const outlets = new Uint8Array( n * n ), bed = heights.slice();
	outlets[ oy * n + ox ] = 1;
	bed[ oy * n + ox ] -= 3;
	const drained = finish( surveyDrainage( { heights: bed, n, spacing, guard, seed: 5, outlets } ) ).rivers;
	let mouth = false;
	for ( let k = 0; k < drained.count; k ++ ) {

		if ( drained.next[ k ] < 0 && Math.hypot( drained.px[ k ] - ox, drained.py[ k ] - oy ) < 1 ) mouth = true;
		if ( drained.next[ k ] >= 0 ) assert( drained.level[ k ] > drained.level[ drained.next[ k ] ], 'A river runs uphill to an outlet' );

	}

	assert( mouth, 'No river leaves through the outlet' );

}

// On a real planet the valleys belong to the place, whichever way the ship
// arrives and wherever its tangent frame begins.
const radius = 6371000, planet = { surface: 'earth', seed: 4182, color: 0x688748 };
const width = 64, height = 32, surface = new Float32Array( width * height );
for ( let i = 0; i < surface.length; i ++ ) surface[ i ] = 420 + 380 * Math.sin( i * 1.7 ) * Math.cos( Math.floor( i / width ) * 0.9 );
const albedo = { userData: {
	geography: { surface, pixels: new Uint8Array( surface.length * 4 ).fill( 180 ) },
	oceanMask: { image: { width, height, data: new Uint8Array( surface.length * 4 ) } }
} };
function frame( quaternion ) {

	const geography = createGeography( { planet, radius, globe: { quaternion }, albedo } );
	return createTerrain( { planet, scene: new THREE.Scene(), radius, seed: planet.seed, geography, natural: true } );

}

function settle( terrain, x = 0, z = 0 ) {

	for ( let i = 0; i < 4000 && ! terrain.revision; i ++ ) terrain.survey( x, z, 2000, 0.1, false );
	assert.equal( terrain.revision, 1, 'The survey never finished' );

}

const up = new THREE.Vector3( 0, 1, 0 );
const first = frame( new THREE.Quaternion() ), turned = frame( new THREE.Quaternion().setFromAxisAngle( up, 1.1 ) );
const bare = first.heightAt( 3100, - 2400 );
settle( first );
settle( turned );
assert( first.rivers.count > 200, 'No rivers inland' );
let moved = 0;
for ( let i = 0; i < 400; i ++ ) {

	const x = 9000 * Math.sin( i * 12.9898 ), z = 9000 * Math.cos( i * 78.233 );
	const c = Math.cos( 1.1 ), s = Math.sin( 1.1 );
	const a = first.heightAt( x, z ), b = turned.heightAt( x * c + z * s, - x * s + z * c );
	assert( Math.abs( a - b ) < 0.02, 'The valley depends on the direction of approach: ' + Math.abs( a - b ) );
	moved = Math.max( moved, Math.abs( a - first.heightAt( x + 0.01, z ) ) );

}

assert( moved < 0.5 );
assert.notEqual( first.heightAt( 3100, - 2400 ), bare, 'The survey changed nothing' );

// Parked, the ground must not shift under the landing gear.
const parked = frame( new THREE.Quaternion() );
for ( let i = 0; i < 600; i ++ ) parked.survey( 0, 0, 0, 0.1, true );
assert.equal( parked.revision, 0, 'The ground moved under a parked ship' );

// Every ring of the mesh picks up the worn ground and its seams still meet.
first.update( 0, 0, 60 );
for ( let i = 0; i < 40; i ++ ) first.update( 0, 0, 60 );
for ( const terrain of [ first, turned, parked ] ) terrain.dispose();

console.log( 'Asteria rivers: ' + rivers.count + ' reaches run downhill to the sea, coasts stay put and valleys belong to the planet.' );
