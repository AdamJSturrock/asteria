// CPU checks for the blocks of ice inside a ring. Run with node test/e2e/asteria-rings.js.
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { RING_INNER, RING_OUTER, ringProfile } from '../../examples/jsm/asteria/AsteriaGasGiant.js';
import { createRings, ringShadeAt } from '../../examples/jsm/asteria/AsteriaCloudTops.js';
import { detachRings, ringCameraFar } from '../../examples/jsm/asteria/AsteriaFlight.js';
import {
	CAP, DUST, OCTAVES, PERIOD, SHAPES, SPACING, TILE, bandFill, blockAt, blockShapes, column, fill, octave, resolved, ringExtent, tileAt, tileOf
} from '../../examples/jsm/asteria/AsteriaRingBlocks.js';

const giant = ( seed, options = {} ) => ( {
	name: 'Test ' + seed, kind: 'Gas giant', surface: 'gas', radius: 9.14, temperature: 90, color: '#dfa271', seed, rings: true, ringOpacity: 0.8, ...options
} );
const saturn = giant( 5, { name: 'Saturn' } ), metres = saturn.radius * 6371000;
const table = ringProfile( saturn );
const tile = ( k, r, angle = 1.1 ) => tileAt( k, r * metres, angle );
const blocks = ( planet, t, list = ringProfile( planet ), time = 0 ) => Array.from( { length: TILE * TILE }, ( _, cell ) => blockAt( planet.seed, t, cell, list, planet.radius * 6371000, time ) );

// The same seed gives the same blocks. Another seed gives others.
for ( const k of [ 0, 3, 6 ] ) {

	const t = tile( k, 1.8 );
	assert.deepEqual( blocks( saturn, t ), blocks( giant( 5, { name: 'Saturn' } ), t ) );
	assert.notDeepEqual( blocks( saturn, t ), blocks( giant( 6, { name: 'Saturn' } ), t ) );
	const other = giant( 77 ), wide = tileAt( k, 1.7 * other.radius * 6371000, 2 );
	assert.deepEqual( blocks( other, wide ), blocks( giant( 77 ), wide ) );

}

// Cells are fixed to the ring: every point of a tile finds that tile, and a
// tile's place does not depend on where it is looked at from.
for ( const k of [ 0, 2, 5 ] ) {

	const t = tile( k, 2.1, 4.2 ), { tile: side } = octave( k );
	for ( const [ du, dv ] of [ [ - 0.49, - 0.49 ], [ 0.49, 0.2 ], [ 0, 0.49 ], [ - 0.3, - 0.1 ] ] ) {

		const r = t.radius + du * side, angle = t.angle + dv * t.arc / t.radius;
		assert.deepEqual( tileAt( k, r, angle ), t );

	}

	assert.deepEqual( tileOf( k, t.band, t.index + t.count ), t );
	assert( Math.abs( t.arc - side ) < 1e-3 * side, 'Tiles are not square' );

}

// Gaps stay gaps: the Encke Gap and the clear lanes in the Cassini Division hold nothing.
for ( const r of [ 2.214, 1.953, 1.99, 1.452 ] ) {

	for ( let k = 0; k < OCTAVES; k ++ ) {

		const t = tile( k, r );
		assert.equal( bandFill( table, k, t.band, metres ), 0, 'A gap is filled at ' + r );
		assert( blocks( saturn, t, table ).every( b => b === null ), 'A block in the gap at ' + r );

	}

}

// Dense ringlets are thick with ice, and the empty side of the edge is empty.
assert( fill( table, 1.8 ) > 0.4 && fill( table, 2.6 ) === 0 && fill( table, 1.0 ) === 0 );
assert( blocks( saturn, tile( 2, 1.8 ), table ).filter( Boolean ).length > 0.3 * TILE * TILE );
assert( blocks( saturn, tile( 2, 2.5 ), table ).every( b => b === null ) );

// The number of blocks follows the table. Measure the share of full cells in
// narrow rings across the whole ring system, and the optical depth they cast.
{

	const k = 1, { size, cell } = octave( k );
	let error = 0, bins = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, shadow = 0, expected = 0;
	for ( let r = 1.1; r < 2.36; r += 0.0025 ) {

		let full = 0, cells = 0, chance = 0;
		for ( let n = 0; n < 6; n ++ ) {

			const t = tile( k, r, 0.37 + n * 0.9 );
			blocks( saturn, t, table ).forEach( ( b, c ) => {

				const at = ( t.radius + ( ( c & 15 ) + 0.5 - TILE / 2 ) * cell ) / metres;
				chance += fill( table, at );
				cells ++;
				if ( ! b ) return;
				full ++;
				shadow += Math.PI / 4 * b.size ** 2;

			} );
			for ( let c = 0; c < TILE; c ++ ) expected += ( 1 - DUST ) * CAP * fill( table, ( t.radius + ( c + 0.5 - TILE / 2 ) * cell ) / metres ) / OCTAVES * cell * t.arc;

		}

		const x = chance / cells, y = full / cells;
		error += Math.abs( x - y );
		bins ++;
		sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;

	}

	const correlation = ( sxy - sx * sy / bins ) / Math.sqrt( ( sxx - sx * sx / bins ) * ( syy - sy * sy / bins ) );
	assert( error / bins < 0.03, 'Blocks stray from the table by ' + ( error / bins ).toFixed( 3 ) );
	assert( correlation > 0.98, 'Blocks follow the table only ' + correlation.toFixed( 3 ) );
	// Blocks cast the share of the optical depth they stand for.
	assert( Math.abs( shadow / expected - 1 ) < 0.06, 'Blocks cast ' + ( shadow / expected ).toFixed( 3 ) + ' of their depth' );
	assert( size > 0 && SPACING > 1 );

}

// The layer thins upwards and downwards from the plane, and big blocks keep closest to it.
{

	const heights = k => {

		const out = [];
		for ( let n = 0; n < 40; n ++ ) for ( const b of blocks( saturn, tile( k, 1.8, n * 0.11 ), table ) ) if ( b ) out.push( b.y );
		return out;

	};

	for ( const k of [ 0, 3, 6 ] ) {

		const ys = heights( k ), h = octave( k ).height, share = ( a, b ) => ys.filter( y => Math.abs( y ) >= a * h && Math.abs( y ) < b * h ).length / ys.length;
		assert( share( 0, 1 ) > share( 1, 2 ) && share( 1, 2 ) > share( 2, 3 ) && share( 2, 3 ) > share( 4, 5 ) );
		// A thin core at the plane holds most of them: a dense carpet.
		assert( share( 0, 0.5 ) > 0.58, 'The carpet at the plane is thin: ' + share( 0, 0.5 ).toFixed( 3 ) );
		assert( Math.abs( ys.filter( y => y > 0 ).length / ys.length - 0.5 ) < 0.06, 'One side of the plane is fuller' );
		assert( ys.every( y => Math.abs( y ) < 6.2 * h ) );

	}

	assert( octave( 0 ).height > octave( 6 ).height );
	assert( column( - 1e6 ) < 1e-9 && column( 1e6 ) > 1 - 1e-9 && Math.abs( column( 0 ) - 0.5 ) < 1e-12 );

}

// Tumbling and drifting are slow, and seamless where the clock wraps.
{

	const t = tile( 3, 1.8 ), start = blocks( saturn, t, table, 0 ), wrapped = blocks( saturn, t, table, PERIOD ), later = blocks( saturn, t, table, 1 );
	start.forEach( ( b, i ) => {

		if ( ! b ) return assert.equal( wrapped[ i ], null );
		const w = wrapped[ i ], dot = b.turn.reduce( ( s, q, j ) => s + q * w.turn[ j ], 0 );
		assert( Math.abs( Math.abs( dot ) - 1 ) < 1e-9 && Math.abs( b.u - w.u ) < 1e-6 && Math.abs( b.y - w.y ) < 1e-6 );
		// One second later the block has hardly moved or turned.
		const l = later[ i ], turned = 2 * Math.acos( Math.min( 1, Math.abs( b.turn.reduce( ( s, q, j ) => s + q * l.turn[ j ], 0 ) ) ) );
		assert( turned < 0.12 && Math.hypot( b.u - l.u, b.v - l.v, b.y - l.y ) < 0.02 * octave( 3 ).cell );

	} );

}

// Rings of fine dust hold few blocks: Jupiter's are nearly all dust.
{

	const jupiter = giant( 9, { name: 'Jupiter', radius: 11.2 } ), list = ringProfile( jupiter );
	let most = 0;
	for ( let r = 1.25; r < 1.85; r += 0.002 ) most = Math.max( most, fill( list, r ) );
	assert( most < 0.01, 'Dust is drawn as blocks' );

}

// Each ring's own extent, which the near plane keeps clear: Saturn's run
// from the D ring to the F ring, Neptune's out to the Adams ring at 2.54 radii.
{

	const saturnRings = ringExtent( table ), neptune = ringExtent( ringProfile( giant( 8, { name: 'Neptune', radius: 3.86 } ) ) );
	assert( saturnRings.inner < 1.12 && saturnRings.outer > 2.32 && saturnRings.outer < 2.36 );
	assert( neptune.inner > 1.6 && neptune.outer > 2.53, 'The Adams ring is outside the extent: ' + neptune.outer.toFixed( 3 ) );
	assert.deepEqual( ringExtent( new Float32Array( table.length ) ), { inner: 0, outer: 0 } );

}

// The sheet hands its depth over to the blocks near the eye, and keeps it far away.
assert( Math.abs( resolved( 0, 50 ) - ( 1 - DUST ) ) < 1e-9 && resolved( 1e9, 50 ) === 0 );
for ( let d = 1; d < 1e5; d *= 1.3 ) assert( resolved( d * 1.3, 50 ) <= resolved( d, 50 ) + 1e-12 );

// Shapes: closed, sane and the same at every level of detail where they meet.
{

	const { levels, data, offsets } = blockShapes();
	assert.equal( levels.length, offsets.length );
	assert.deepEqual( blockShapes().data, data );
	assert( data.every( Number.isFinite ) );
	let last = 0;
	levels.forEach( ( level, l ) => {

		assert( level.index.every( i => i < level.count ) );
		assert( level.count > last );
		last = level.count;
		for ( let s = 0; s < SHAPES; s ++ ) {

			let sum = 0;
			for ( let i = 0; i < level.count; i ++ ) {

				const o = ( offsets[ l ] + s * level.count + i ) * 8, r = data[ o + 3 ];
				assert( r > 0.15 && r < 1, 'A shape is torn' );
				assert( Math.abs( Math.hypot( data[ o ], data[ o + 1 ], data[ o + 2 ] ) - 1 ) < 1e-5 );
				assert( data[ o + 4 ] >= 0 && data[ o + 4 ] <= 1 && data[ o + 5 ] >= 0 && data[ o + 5 ] <= 1 );
				sum += r * r;

			}

			if ( l > 1 ) assert( Math.abs( Math.sqrt( sum / level.count ) - 0.5 ) < 0.04, 'Levels of detail disagree in size' );

		}

	} );

	// The first six vertices of the icosahedron splits are the same points at every level.
	for ( let l = 2; l < levels.length; l ++ ) {

		for ( let i = 0; i < 12; i ++ ) {

			const a = ( offsets[ 1 ] + i ) * 8, b = ( offsets[ l ] + i ) * 8;
			assert( Math.abs( data[ a + 3 ] - data[ b + 3 ] ) < 1e-6 );

		}

	}

}

// Flight rings detach from the globe so hiding or recessing it below 2 km leaves them in the sky.
{

	const rocky = {
		name: 'Ringed Earth', kind: 'Earth-like world', surface: 'earth', radius: 1,
		temperature: 288, color: '#488ddd', seed: 42, rings: true, ringOpacity: 0.85
	};
	const radius = rocky.radius * 6371000;
	const bodyMesh = new THREE.Mesh( new THREE.SphereGeometry( 1, 8, 6 ), new THREE.MeshBasicNodeMaterial() );
	const rim = new THREE.Mesh( new THREE.SphereGeometry( 1, 8, 6 ), new THREE.MeshBasicNodeMaterial() );
	rim.name = 'Orbital air';
	bodyMesh.add( rim );
	const created = createRings( {
		planet: rocky,
		light: uniform( new THREE.Vector3( 0, 0.3, 0.95 ).normalize() ),
		eye: uniform( new THREE.Vector3( 0, 1, 0 ) ),
		sunlight: uniform( new THREE.Color( 0xffffff ) )
	} );
	bodyMesh.add( created.mesh );

	const bare = new THREE.Mesh( new THREE.SphereGeometry( 1, 8, 6 ), new THREE.MeshBasicNodeMaterial() );
	assert.equal( detachRings( bare, radius ), null );

	const scene = new THREE.Scene();
	const globe = bodyMesh.clone();
	globe.quaternion.setFromEuler( new THREE.Euler( 0.35, - 0.7, 0.41, 'YXZ' ) );
	globe.position.set( 0, - radius, 0 );
	globe.scale.setScalar( radius );
	const rings = detachRings( globe, radius );
	assert.ok( rings, 'Expected a detached flight rings group' );
	scene.add( globe, rings );

	assert.equal( globe.getObjectByName( 'Rings' ), undefined, 'Rings stayed attached to the flight globe' );
	assert.ok( globe.getObjectByName( 'Orbital air' ), 'Orbital air should stay on the flight globe' );
	const ringMesh = rings.getObjectByName( 'Rings' );
	assert.ok( ringMesh, 'Detached group is missing the ring mesh' );
	assert.equal( ringMesh.frustumCulled, false );
	assert( ringMesh.renderOrder > - 1000 && ringMesh.renderOrder < 0, 'Ring draws after sky and before terrain/clouds' );

	// Low flight and ground view hide and recess the globe. The ring stays visible at full radius.
	globe.visible = false;
	globe.scale.setScalar( radius - 2300 );
	scene.updateMatrixWorld( true );

	let shown = true;
	for ( let node = ringMesh; node; node = node.parent ) shown &&= node.visible;
	assert.equal( shown, true, 'Ring vanished when the flight globe hid' );

	const worldScale = new THREE.Vector3();
	const worldPosition = new THREE.Vector3();
	const worldQuaternion = new THREE.Quaternion();
	rings.getWorldScale( worldScale );
	rings.getWorldPosition( worldPosition );
	rings.getWorldQuaternion( worldQuaternion );
	assert( Math.abs( worldScale.x - radius ) < 1e-3 && Math.abs( worldScale.y - radius ) < 1e-3 && Math.abs( worldScale.z - radius ) < 1e-3, 'Ring scale recessed with globe' );
	assert( worldPosition.distanceTo( globe.position ) < 1e-6 );
	assert( Math.abs( Math.abs( worldQuaternion.dot( globe.quaternion ) ) - 1 ) < 1e-6 );

	const sample = new THREE.Vector3( RING_INNER, 0, 0 ).applyMatrix4( ringMesh.matrixWorld );
	assert( Math.abs( sample.distanceTo( globe.position ) - RING_INNER * radius ) < 1e-2 );

	created.mesh.geometry.dispose();
	created.mesh.material.dispose();

}

// Camera far plane keeps the entire ring arc inside the frustum from the ground and low flight.
{

	for ( const radius of [ 2440000, 6371000, metres ] ) {

		for ( const altitude of [ 0, 300, 1500, 2500, 100000 ] ) {

			const maxRingDistance = radius + altitude + RING_OUTER * radius;
			assert( ringCameraFar( altitude, radius ) > maxRingDistance, 'Far plane clips the far edge of the ring' );

		}

	}

}

// CPU ring shadow on the ground matches the ring profile across dense bands, gaps and edges.
{

	const light = { x: 0, y: 0.5, z: Math.sqrt( 0.75 ) };
	assert.equal( ringShadeAt( table, { x: 0, y: 0.5, z: Math.sqrt( 0.75 ) }, light ), 1 );
	assert.equal( ringShadeAt( table, { x: 0, y: - 0.01, z: 0.99995 }, light ), 1 );
	assert.equal( ringShadeAt( table, { x: 0, y: - 0.7, z: Math.sqrt( 0.51 ) }, { x: 0, y: 0.2, z: Math.sqrt( 0.96 ) } ), 1 );
	assert.equal( ringShadeAt( table, { x: 0, y: 0, z: 0 }, light ), 1 );

	const bRing = ringShadeAt( table, { x: 0, y: - 0.5, z: Math.sqrt( 0.75 ) }, light );
	const cassini = ringShadeAt( table, { x: 0, y: - 0.78683, z: 0.61717 }, light );
	const equinox = ringShadeAt( table, { x: 0, y: - 0.02, z: 1 }, { x: 0, y: 0, z: 1 } );
	assert( bRing >= 0 && bRing < 0.35, 'B-ring shadow is too weak: ' + bRing.toFixed( 3 ) );
	assert( cassini > 0.5 && cassini > bRing + 0.3, 'Cassini Division should pass more light than the B ring' );
	assert( Number.isFinite( equinox ) && equinox >= 0 && equinox <= 1 );

}

console.log( 'asteria-rings: ok' );
