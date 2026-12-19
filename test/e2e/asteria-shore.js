// Pure-math and world-gating checks for wet beaches and asymmetric swash.
// Run with node --test test/e2e/asteria-shore.js.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three/webgpu';
import {
	DAMP_SAND_ROUGHNESS,
	DRY_SAND_ROUGHNESS,
	GLAZE_SAND_ROUGHNESS,
	SUBMERGED_ROUGHNESS,
	SWASH_OMEGA,
	SWASH_UPRUSH_FRACTION,
	evaluatePorosity,
	evaluateSwash,
	hasLiquidOcean,
	shoreDistanceFade,
	swashLevel,
	swashPassPhase
} from '../../examples/jsm/asteria/AsteriaShore.js';
import { createTerrain } from '../../examples/jsm/asteria/AsteriaTerrain.js';

test( 'swashLevel rises quickly in the first 30% and drains slowly over the remaining 70%', () => {

	assert.ok( Math.abs( swashLevel( 0 ) ) < 1e-9, 'Starts at zero' );
	assert.ok( Math.abs( swashLevel( SWASH_UPRUSH_FRACTION ) - 1 ) < 1e-9, 'Peaks at 0.3' );
	assert.ok( Math.abs( swashLevel( 1 - 1e-9 ) ) < 1e-6, 'Drains back to zero' );

	// Wraps periodically across cycle boundaries.
	assert.ok( Math.abs( swashLevel( 0.25 ) - swashLevel( 3.25 ) ) < 1e-9 );
	assert.ok( Math.abs( swashLevel( 0.65 ) - swashLevel( - 0.35 ) ) < 1e-9 );

	// Strictly increasing on uprush, strictly decreasing on retreat.
	let prev = swashLevel( 0 );
	for ( let i = 1; i <= 30; i ++ ) {

		const v = swashLevel( i / 100 );
		assert.ok( v > prev, `Expected increase at ${ i / 100 }` );
		prev = v;

	}

	for ( let i = 31; i <= 99; i ++ ) {

		const v = swashLevel( i / 100 );
		assert.ok( v < prev, `Expected decrease at ${ i / 100 }` );
		prev = v;

	}

	// Uprush slope near start is over 2x steeper than retreat slope near end.
	const upRate = ( swashLevel( 0.01 ) - swashLevel( 0 ) ) / 0.01;
	const downRate = ( swashLevel( 0.99 ) - swashLevel( 1 - 1e-9 ) ) / 0.01;
	assert.ok( upRate > downRate * 2.2, `Expected asymmetric uprush (${ upRate }) > 2.2x drain (${ downRate })` );

} );

test( 'swashPassPhase and evaluateSwash track sheet thickness, leading edge, retained moisture and capillary rim', () => {

	const reach = 0.85;
	// At peak elevation the sheet touches only at s = 0.3; at waterline it lingers until s = 1.0.
	assert.ok( Math.abs( swashPassPhase( reach, reach ) - SWASH_UPRUSH_FRACTION ) < 1e-9 );
	assert.ok( Math.abs( swashPassPhase( 0, reach ) - 1 ) < 1e-9 );
	assert.ok( swashPassPhase( 0.4, reach ) > SWASH_UPRUSH_FRACTION && swashPassPhase( 0.4, reach ) < 1 );

	// At peak uprush (s = 0.3), mid-beach is covered by a water sheet and fully wet.
	const peak = evaluateSwash( 0.35, reach, 0.3, SWASH_OMEGA );
	assert.ok( peak.thickness > 0.45 && peak.thickness < 0.55 );
	assert.ok( peak.moisture > 0.99 );

	// Shortly after retreat (past sPass ~ 0.81), thickness is zero but retained moisture drains gradually (stays wet).
	const draining = evaluateSwash( 0.35, reach, 0.88, SWASH_OMEGA );
	assert.equal( draining.thickness, 0 );
	assert.ok( draining.moisture > 0.4 && draining.moisture < 0.98, `Unexpected draining moisture ${ draining.moisture }` );

	// Later in the cycle at higher elevation, sand has dried further than right after retreat.
	const highFresh = evaluateSwash( 0.72, reach, 0.42, SWASH_OMEGA );
	const highLate = evaluateSwash( 0.72, reach, 0.95, SWASH_OMEGA );
	assert.ok( highFresh.moisture > highLate.moisture, 'Moisture should decay exponentially while exposed' );

	// Leading foam edge peaks right where the advancing sheet meets dry sand (th near 0) during uprush.
	const frontPhase = 0.15;
	const frontHeight = reach * swashLevel( frontPhase ) - 0.015;
	const front = evaluateSwash( frontHeight, reach, frontPhase, SWASH_OMEGA );
	assert.ok( front.edge > 0.5, `Expected strong uprush edge, got ${ front.edge }` );

	// Above max run-up reach, thickness is zero and a capillary wicking rim decays smoothly to zero.
	const rimLow = evaluateSwash( reach + 0.06, reach, 0.5, SWASH_OMEGA );
	const rimMid = evaluateSwash( reach + 0.25, reach, 0.5, SWASH_OMEGA );
	const rimFar = evaluateSwash( reach + 1.2, reach, 0.5, SWASH_OMEGA );
	assert.equal( rimLow.thickness, 0 );
	assert.ok( rimLow.wick > rimMid.wick && rimMid.wick > 0 );
	assert.equal( rimFar.wick, 0 );
	assert.equal( rimFar.moisture, 0 );

} );

test( 'evaluatePorosity drops roughness dry -> damp -> glazed film, darkens sand and flattens micro-normals', () => {

	// Dry sand stays bright, matte and unflattened.
	const dry = evaluatePorosity( { height: 2.0, wet: 0, film: 0, swashMoisture: 0, sandShare: 1, flat: 1 } );
	assert.ok( Math.abs( dry.roughness - DRY_SAND_ROUGHNESS ) < 1e-6 );
	assert.equal( dry.normalFlatten, 0 );
	assert.equal( dry.varnish, 0 );
	assert.deepEqual( dry.darken, [ 1, 1, 1 ] );

	// Capillary damp sand (no water glaze yet) darkens warmly and drops roughness to ~0.40.
	const damp = evaluatePorosity( { height: 1.0, wet: 1, film: 0, swashMoisture: 0.3, basin: 0.2, sandShare: 1, flat: 1 } );
	assert.ok( damp.roughness < 0.42 && damp.roughness > 0.34, `Expected damp roughness near 0.40, got ${ damp.roughness }` );
	assert.ok( damp.darken[ 0 ] < 0.55 && damp.darken[ 2 ] < damp.darken[ 0 ], 'Wet sand darkens with warm hue shift' );

	// Active swash glaze drops roughness to ~0.113, strongly flattens normals and produces sky-reflecting varnish.
	const glazed = evaluatePorosity( { height: 0.18, wet: 1, film: 1, swashMoisture: 1, basin: 0.8, sandShare: 1, flat: 1 } );
	assert.ok( Math.abs( glazed.roughness - GLAZE_SAND_ROUGHNESS ) < 0.01, `Expected glaze roughness near 0.113, got ${ glazed.roughness }` );
	assert.ok( glazed.normalFlatten > 0.75, `Expected strong micro-normal flattening, got ${ glazed.normalFlatten }` );
	assert.ok( glazed.varnish > 0.9, `Expected strong varnish, got ${ glazed.varnish }` );

	// Submerged seabed under ocean water relinquishes air-water glaze and returns to diffuse roughness (~0.69).
	const under = evaluatePorosity( { height: - 0.5, wet: 1, film: 0, swashMoisture: 0, sandShare: 1, flat: 1 } );
	assert.ok( Math.abs( under.roughness - SUBMERGED_ROUGHNESS ) < 0.02, `Expected submerged roughness near 0.69, got ${ under.roughness }` );
	assert.equal( under.varnish, 0 );
	assert.equal( under.normalFlatten, 0 );

	// Damp sand sits between dry and glazed roughness.
	assert.ok( dry.roughness > damp.roughness && damp.roughness > glazed.roughness );
	assert.ok( Math.abs( DAMP_SAND_ROUGHNESS - 0.40 ) < 1e-6 );

} );

test( 'shoreDistanceFade stays strong at 300 m and vanishes cleanly well before orbit', () => {

	const close = shoreDistanceFade( 25, 0.01 );
	assert.equal( close.wet, 1 );
	assert.equal( close.glaze, 1 );
	assert.equal( close.swash, 1 );

	// At 300 m altitude (oblique distance ~420 m, gentle beach elevation footprint ~0.05 m):
	const at300m = shoreDistanceFade( 420, 0.05 );
	assert.equal( at300m.wet, 1 );
	assert.equal( at300m.glaze, 1 );
	assert.equal( at300m.swash, 1 );

	// At 3 km altitude (~4.5 km oblique) and orbit (350 km): completely zero (no shimmering rings).
	const at3km = shoreDistanceFade( 4500, 0.4 );
	assert.equal( at3km.wet, 0 );
	assert.equal( at3km.glaze, 0 );
	assert.equal( at3km.swash, 0 );

	const orbit = shoreDistanceFade( 350000, 120 );
	assert.equal( orbit.wet, 0 );
	assert.equal( orbit.glaze, 0 );
	assert.equal( orbit.swash, 0 );

	// Steep sub-pixel cliffs alias-fade to zero even nearby.
	const cliffAlias = shoreDistanceFade( 300, 3.0 );
	assert.equal( cliffAlias.wet, 0 );

} );

test( 'wet beaches only activate on liquid-ocean worlds, never on dry, lava or ice worlds', () => {

	assert.equal( hasLiquidOcean( 'earth' ), true );
	assert.equal( hasLiquidOcean( 'ocean' ), true );
	for ( const surface of [ 'desert', 'rock', 'ice', 'lava', 'cloud', 'gas', 'neptune' ] ) {

		assert.equal( hasLiquidOcean( surface ), false, `${ surface } should not have liquid ocean beaches` );

	}

	// Verify createTerrain wires water/shore only on liquid-ocean worlds.
	for ( const [ surface, expectWater ] of [ [ 'ocean', true ], [ 'earth', true ], [ 'desert', false ], [ 'ice', false ], [ 'lava', false ], [ 'rock', false ] ] ) {

		const scene = new THREE.Scene();
		const terrain = createTerrain( { scene, planet: { surface, seed: 42, color: 0x808080 }, radius: 6371000, seed: 42, natural: false } );
		assert.equal( Boolean( terrain.water ), expectWater, `Unexpected water state on ${ surface }` );
		terrain.dispose();

	}

} );
