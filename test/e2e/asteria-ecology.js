// CPU regression tests for ecological biome classification, slope rejection,
// treeline stunting, forestry species guild weighting and stand continuity.
// Run with node test/e2e/asteria-ecology.js.
import assert from 'node:assert/strict';
import {
	ECOLOGY_RECIPES, ecologicalScale, pickEcologicalSpecies, sampleHabitat, smoothNoise2D
} from '../../examples/jsm/asteria/AsteriaEcology.js';

const seed = 4242;

// 1. Smooth noise stays in [0, 1] and is continuous (no blocky discontinuities).
for ( let i = 0; i < 40; i ++ ) {

	const a = smoothNoise2D( seed, i * 0.13, i * 0.07, 17 );
	const b = smoothNoise2D( seed, i * 0.13 + 0.01, i * 0.07, 17 );
	assert( a >= 0 && a <= 1, 'Noise out of bounds' );
	assert( Math.abs( a - b ) < 0.05, 'Noise should be smooth across small steps' );

}

// 2. Slope rejection: sheer cliffs reject canopy trees while flat valley floors welcome them.
const flatTerrain = {
	heightAt: () => 24,
	biomeAt: () => 'Forest',
	riverAt: () => ( { edge: 20 } )
};
const cliffTerrain = {
	heightAt: x => 40 + x * 1.4, // slope = 1.4 (> maxSlope)
	biomeAt: () => 'Forest',
	riverAt: () => ( { edge: 180 } )
};
const flatHab = sampleHabitat( { terrain: flatTerrain, seed, x: 10, z: 10, surface: 'earth', seaLevel: 0 } );
const cliffHab = sampleHabitat( { terrain: cliffTerrain, seed, x: 10, z: 10, surface: 'earth', seaLevel: 0 } );
assert.equal( flatHab.zone, 'Riparian', 'Near-river lowland should classify as Riparian' );
assert( flatHab.canopyChance > 0.4, 'Flat riparian ground should support dense canopy' );
assert.equal( cliffHab.canopyChance, 0, 'Sheer cliff must reject canopy trees' );

// 3. Treeline stunting: subalpine trees shrink smoothly compared to sheltered lowlands.
const lowlandTerrain = { heightAt: () => 35, biomeAt: () => 'Forest', riverAt: () => ( { edge: 120 } ) };
const subalpineTerrain = { heightAt: () => 260, biomeAt: () => 'Forest', riverAt: () => ( { edge: 400 } ) };
const alpineTerrain = { heightAt: () => 340, biomeAt: () => 'Snow', riverAt: () => ( { edge: 500 } ) };

const lowHab = sampleHabitat( { terrain: lowlandTerrain, seed, x: 50, z: 50, surface: 'earth', seaLevel: 0 } );
const subHab = sampleHabitat( { terrain: subalpineTerrain, seed, x: 50, z: 50, surface: 'earth', seaLevel: 0 } );
const alpHab = sampleHabitat( { terrain: alpineTerrain, seed, x: 50, z: 50, surface: 'earth', seaLevel: 0 } );

assert.equal( subHab.zone, 'SubalpineKrummholz' );
assert.equal( alpHab.zone, 'AlpineBare' );
assert.equal( alpHab.canopyChance, 0 );
assert(
	ecologicalScale( subHab, 0.5, true ) < ecologicalScale( lowHab, 0.5, true ) * 0.72,
	'Subalpine trees should be visibly stunted compared to lowlands'
);

// 4. Probabilistic forestry guild composition shifts species dominance by habitat.
const kinds = [
	{ name: 'Climax', share: 1, niche: 0 },
	{ name: 'Riparian', share: 1, niche: 1 },
	{ name: 'Montane', share: 1, niche: 2 },
	{ name: 'Pioneer', share: 1, niche: 3 }
];

function tally( habitat ) {

	const counts = [ 0, 0, 0, 0 ];
	for ( let i = 0; i < 400; i ++ ) {

		counts[ pickEcologicalSpecies( kinds, habitat, i / 400, true ) ] ++;

	}

	return counts;

}

const ripCounts = tally( { ...flatHab, guildField: 0.5 } );
const monCounts = tally( { ...subHab, recipe: ECOLOGY_RECIPES.MontaneForest, guildField: 0.5 } );
assert( ripCounts[ 1 ] > ripCounts[ 2 ], 'Riparian habitat should favour riparian guild over montane guild' );
assert( monCounts[ 2 ] > monCounts[ 1 ], 'Montane habitat should favour montane guild over riparian guild' );

// 5. Dry & alien surfaces classify into distinct ecological zones.
const desertWash = sampleHabitat( {
	terrain: { heightAt: ( x, z ) => 10 + 0.08 * ( x * x + z * z ), biomeAt: () => 'Desert', riverAt: () => ( { edge: 15 } ) },
	seed, x: 0, z: 0, surface: 'desert', seaLevel: - 50
} );
assert.equal( desertWash.zone, 'WadiOasis' );

// 6. Planetary latitude & dryness produce distinct biomes on one world (equator -> taiga -> polar tundra).
const openLand = { heightAt: () => 45, biomeAt: () => 'Forest', riverAt: () => ( { edge: 300 } ) };
const equatorHab = sampleHabitat( {
	terrain: openLand,
	geography: { latitude: 6, longitude: 20, drynessAt: () => 0.05 },
	seed, x: 0, z: 0, surface: 'earth', seaLevel: 0, natural: true
} );
const taigaHab = sampleHabitat( {
	terrain: openLand,
	geography: { latitude: 61, longitude: 20, drynessAt: () => 0.1 },
	seed, x: 0, z: 0, surface: 'earth', seaLevel: 0, natural: true
} );
const tundraHab = sampleHabitat( {
	terrain: openLand,
	geography: { latitude: 74, longitude: 20, drynessAt: () => 0.1 },
	seed, x: 0, z: 0, surface: 'earth', seaLevel: 0, natural: true
} );
assert.equal( equatorHab.zone, 'EquatorialJungle' );
assert.equal( taigaHab.zone, 'BorealTaiga' );
assert.equal( tundraHab.zone, 'PolarTundra' );
assert( ecologicalScale( equatorHab, 0.5, true ) > ecologicalScale( tundraHab, 0.5, true ) * 2.2, 'Equatorial canopy should tower over polar tundra' );

console.log( 'Asteria ecology: habitat classification, slope rejection, treeline stunting, planetary climate zones and forestry guild composition passed.' );
