// Ecological biome classification and probabilistic forestry composition engine.
// Pure functions with zero Three.js dependency so habitat sampling, stand
// structure, slope rejection, treeline stunting and species niche weighting can
// be unit-tested directly on the CPU and shared across Earth and alien worlds.

import { hash, smoothstep } from './AsteriaCanopy.js';

function clamp( x, lo, hi ) {

	return x < lo ? lo : x > hi ? hi : x;

}

function lerp( a, b, t ) {

	return a + ( b - a ) * t;

}

// Smooth 2D value noise (quintic interpolation) for organic forest stands,
// moisture basins, and ecotones without blocky grid-cell artifacts.
export function smoothNoise2D( seed, x, z, salt ) {

	const ix = Math.floor( x ), iz = Math.floor( z );
	const fx = x - ix, fz = z - iz;
	const ux = fx * fx * fx * ( fx * ( fx * 6 - 15 ) + 10 );
	const uz = fz * fz * fz * ( fz * ( fz * 6 - 15 ) + 10 );
	const a = hash( seed, ix, iz, salt );
	const b = hash( seed, ix + 1, iz, salt );
	const c = hash( seed, ix, iz + 1, salt );
	const d = hash( seed, ix + 1, iz + 1, salt );
	return lerp( lerp( a, b, ux ), lerp( c, d, ux ), uz );

}

export function fbm2D( seed, x, z, salt ) {

	return smoothNoise2D( seed, x, z, salt ) * 0.62 +
		smoothNoise2D( seed, x * 2.07 + 17.3, z * 2.07 - 11.9, salt + 7 ) * 0.27 +
		smoothNoise2D( seed, x * 4.31 - 5.1, z * 4.31 + 23.7, salt + 13 ) * 0.11;

}

// Forestry & ecological composition recipes per zone.
// Each recipe defines:
// - canopyDensity: target fraction of candidate canopy cells occupied [0..1]
// - lowDensity: target fraction of candidate undergrowth/herb cells occupied [0..1]
// - maxSlope: steepest slope (dy/dx) trees tolerate before thinning to zero
// - sizeScale: baseline stature multiplier (stunted in coastal/subalpine zones)
// - oldGrowthChance: probability of veteran emergent trees
// - tallMix: probabilistic weights across [climax, riparian, montane, pioneer] guilds
// - lowMix: probabilistic weights across [shadeUnderstory, sunMeadow, edgeScrub] guilds
export const ECOLOGY_RECIPES = {
	Riparian: {
		canopyDensity: 0.86,
		lowDensity: 0.92,
		maxSlope: 0.58,
		sizeScale: 1.08,
		oldGrowthChance: 0.14,
		tallMix: [ 0.26, 0.54, 0.08, 0.12 ],
		lowMix: [ 0.52, 0.14, 0.34 ]
	},
	OldGrowth: {
		canopyDensity: 0.88,
		lowDensity: 0.72,
		maxSlope: 0.54,
		sizeScale: 1.16,
		oldGrowthChance: 0.22,
		tallMix: [ 0.58, 0.18, 0.16, 0.08 ],
		lowMix: [ 0.72, 0.08, 0.20 ]
	},
	MixedWoodland: {
		canopyDensity: 0.68,
		lowDensity: 0.66,
		maxSlope: 0.56,
		sizeScale: 0.98,
		oldGrowthChance: 0.09,
		tallMix: [ 0.34, 0.18, 0.24, 0.24 ],
		lowMix: [ 0.42, 0.30, 0.28 ]
	},
	SavannaMeadow: {
		canopyDensity: 0.18,
		lowDensity: 0.78,
		maxSlope: 0.50,
		sizeScale: 0.92,
		oldGrowthChance: 0.06,
		tallMix: [ 0.14, 0.12, 0.14, 0.60 ],
		lowMix: [ 0.10, 0.68, 0.22 ]
	},
	CoastalScrub: {
		canopyDensity: 0.24,
		lowDensity: 0.52,
		maxSlope: 0.46,
		sizeScale: 0.72,
		oldGrowthChance: 0.02,
		tallMix: [ 0.08, 0.18, 0.24, 0.50 ],
		lowMix: [ 0.12, 0.34, 0.54 ]
	},
	MontaneForest: {
		canopyDensity: 0.56,
		lowDensity: 0.44,
		maxSlope: 0.62,
		sizeScale: 0.84,
		oldGrowthChance: 0.07,
		tallMix: [ 0.16, 0.06, 0.64, 0.14 ],
		lowMix: [ 0.36, 0.24, 0.40 ]
	},
	SubalpineKrummholz: {
		canopyDensity: 0.22,
		lowDensity: 0.32,
		maxSlope: 0.56,
		sizeScale: 0.52,
		oldGrowthChance: 0.0,
		tallMix: [ 0.04, 0.02, 0.78, 0.16 ],
		lowMix: [ 0.18, 0.32, 0.50 ]
	},
	AlpineBare: {
		canopyDensity: 0.0,
		lowDensity: 0.06,
		maxSlope: 0.45,
		sizeScale: 0.40,
		oldGrowthChance: 0.0,
		tallMix: [ 0.1, 0.1, 0.7, 0.1 ],
		lowMix: [ 0.15, 0.25, 0.60 ]
	},
	AbyssalKelp: {
		canopyDensity: 0.58,
		lowDensity: 0.64,
		maxSlope: 0.68,
		sizeScale: 1.05,
		oldGrowthChance: 0.12,
		tallMix: [ 0.30, 0.50, 0.10, 0.10 ],
		lowMix: [ 0.50, 0.25, 0.25 ]
	},
	WadiOasis: {
		canopyDensity: 0.52,
		lowDensity: 0.62,
		maxSlope: 0.52,
		sizeScale: 0.95,
		oldGrowthChance: 0.10,
		tallMix: [ 0.22, 0.52, 0.10, 0.16 ],
		lowMix: [ 0.44, 0.24, 0.32 ]
	},
	DuneScrub: {
		canopyDensity: 0.14,
		lowDensity: 0.26,
		maxSlope: 0.42,
		sizeScale: 0.68,
		oldGrowthChance: 0.02,
		tallMix: [ 0.10, 0.08, 0.26, 0.56 ],
		lowMix: [ 0.12, 0.42, 0.46 ]
	},
	CryoShelf: {
		canopyDensity: 0.32,
		lowDensity: 0.38,
		maxSlope: 0.55,
		sizeScale: 0.82,
		oldGrowthChance: 0.08,
		tallMix: [ 0.20, 0.16, 0.52, 0.12 ],
		lowMix: [ 0.34, 0.22, 0.44 ]
	},
	ThermalVent: {
		canopyDensity: 0.42,
		lowDensity: 0.50,
		maxSlope: 0.60,
		sizeScale: 0.90,
		oldGrowthChance: 0.10,
		tallMix: [ 0.28, 0.40, 0.18, 0.14 ],
		lowMix: [ 0.46, 0.24, 0.30 ]
	},
	RegolithHollow: {
		canopyDensity: 0.22,
		lowDensity: 0.28,
		maxSlope: 0.50,
		sizeScale: 0.74,
		oldGrowthChance: 0.04,
		tallMix: [ 0.18, 0.16, 0.42, 0.24 ],
		lowMix: [ 0.26, 0.24, 0.50 ]
	}
};

// Sample topographic & micro-climatic habitat at (x, z).
// Works with any terrain object providing heightAt(x, z), biomeAt(x, z),
// and optionally riverAt(x, z).
export function sampleHabitat( { terrain, seed, x, z, surface = 'earth', seaLevel = 0, natural = false } ) {

	const y = terrain.heightAt( x, z );
	const delta = 5.5;
	const hE = terrain.heightAt( x + delta, z );
	const hW = terrain.heightAt( x - delta, z );
	const hN = terrain.heightAt( x, z + delta );
	const hS = terrain.heightAt( x, z - delta );

	const dx = ( hE - hW ) / ( 2 * delta );
	const dz = ( hN - hS ) / ( 2 * delta );
	const slope = Math.hypot( dx, dz );

	// Positive concavity = sheltered valley/hollow; negative = exposed ridge/crest.
	const laplacian = ( hE + hW + hN + hS ) * 0.25 - y;
	const shelter = clamp( 0.5 + laplacian * 0.22, 0, 1 );
	const elevation = y - seaLevel;
	const rawBiome = terrain.biomeAt ? terrain.biomeAt( x, z ) : 'Forest';
	const river = terrain.riverAt ? terrain.riverAt( x, z ) : null;
	const riverDist = river && Number.isFinite( river.edge ) ? river.edge : 999;

	// Smooth multi-scale stand & moisture fields (world-fixed, continuous).
	const stand = fbm2D( seed, x / 170, z / 170, 503 );
	const micro = fbm2D( seed, x / 54, z / 54, 521 );
	const guildField = fbm2D( seed, x / 125, z / 125, 541 );

	const treeline = natural ? 2200 : 295;
	const altFrac = clamp( elevation / treeline, 0, 1.5 );

	const riverBoost = 1 - smoothstep( 4, 72, riverDist );
	const coastProximity = 1 - smoothstep( 1, 22, elevation );
	const moisture = clamp(
		stand * 0.45 + shelter * 0.30 + riverBoost * 0.48 + ( rawBiome === 'Forest' ? 0.16 : - 0.08 ) - altFrac * 0.22,
		0, 1
	);
	const exposure = clamp(
		( 1 - shelter ) * 0.45 + smoothstep( 0.35, 0.95, altFrac ) * 0.45 + coastProximity * 0.28 + slope * 0.35,
		0, 1
	);

	let zone = 'MixedWoodland';
	const wet = surface === 'earth' || surface === 'ocean';

	if ( wet ) {

		if ( elevation < - 2.4 ) zone = 'AbyssalKelp';
		else if ( elevation <= 0.35 || rawBiome === 'River' ) zone = 'AlpineBare';
		else if ( altFrac > 1.02 || rawBiome === 'Snow' || rawBiome === 'Rock' ) zone = 'AlpineBare';
		else if ( altFrac > 0.78 ) zone = 'SubalpineKrummholz';
		else if ( altFrac > 0.52 ) zone = 'MontaneForest';
		else if ( elevation < 7.2 || rawBiome === 'Beach' ) zone = 'CoastalScrub';
		else if ( riverDist < 38 || ( moisture > 0.72 && shelter > 0.54 ) ) zone = 'Riparian';
		else if ( rawBiome === 'Forest' && moisture > 0.55 && stand > 0.48 ) zone = 'OldGrowth';
		else if ( rawBiome === 'Forest' || moisture > 0.44 ) zone = 'MixedWoodland';
		else zone = 'SavannaMeadow';

	} else if ( surface === 'desert' ) {

		zone = ( shelter > 0.56 && moisture > 0.48 ) || riverDist < 50 ? 'WadiOasis' : 'DuneScrub';

	} else if ( surface === 'ice' ) {

		zone = 'CryoShelf';

	} else if ( surface === 'lava' ) {

		zone = ( shelter > 0.52 || micro > 0.56 ) ? 'ThermalVent' : 'RegolithHollow';

	} else {

		zone = 'RegolithHollow';

	}

	const recipe = ECOLOGY_RECIPES[ zone ] || ECOLOGY_RECIPES.MixedWoodland;

	// Continuous slope & treeline attenuation so forests thin organically on
	// steep faces and fade smoothly into subalpine dwarf stands instead of hard cuts.
	const slopeFactor = 1 - smoothstep( recipe.maxSlope * 0.55, recipe.maxSlope, slope );
	const treelineFactor = wet && zone !== 'AbyssalKelp' ? ( 1 - smoothstep( 0.80, 1.04, altFrac ) ) : 1;

	// Natural forest clearings & dense groves via smooth fbm (no square artifacts).
	const clearingFactor = smoothstep( 0.20, 0.42, stand * 0.65 + micro * 0.35 );
	const canopyChance = clamp( recipe.canopyDensity * slopeFactor * treelineFactor * ( 0.32 + 0.68 * clearingFactor ), 0, 0.96 );

	// Canopy-understory coupling: edge zones (ecotones) have the richest bloom of
	// understory shrubs & wildflowers, while deep interiors favour shade flora.
	const ecotoneDelta = ( canopyChance - 0.45 ) / 0.28;
	const ecotoneBoost = 1 + 0.28 * Math.exp( - ecotoneDelta * ecotoneDelta );
	const lowSlopeFactor = 1 - smoothstep( recipe.maxSlope * 0.75, recipe.maxSlope + 0.24, slope );
	const lowChance = clamp( recipe.lowDensity * lowSlopeFactor * ecotoneBoost * ( 0.45 + 0.55 * micro ), 0, 0.98 );

	return {
		y,
		elevation,
		slope,
		shelter,
		moisture,
		exposure,
		altFrac,
		stand,
		micro,
		guildField,
		zone,
		recipe,
		canopyChance,
		lowChance
	};

}

// Probabilistic forestry species selection:
// Combines each zone's guild composition weights with smooth stand-level spatial
// clustering (so groves of dominant species emerge naturally with mixed ecotones)
// and per-species intrinsic abundance share.
export function pickEcologicalSpecies( kinds, habitat, roll, isTall ) {

	const count = kinds.length;
	if ( count <= 1 ) return 0;

	const mix = isTall ? habitat.recipe.tallMix : habitat.recipe.lowMix;
	const guildN = mix.length;
	let total = 0;
	const weights = new Float32Array( count );

	for ( let i = 0; i < count; i ++ ) {

		const share = kinds[ i ]?.share ?? 1;
		// Assign each species in the guild a stable ecological niche slot.
		const niche = kinds[ i ]?.niche ?? ( i % guildN );
		const zoneWeight = mix[ niche % guildN ];
		// Spatial stand affinity: smooth guildField creates multi-hundred-metre
		// stands where one species dominates, while allowing natural mixing.
		const targetBand = ( i + 0.5 ) / count;
		const dist = ( habitat.guildField - targetBand ) / 0.26;
		const standAffinity = 0.38 + 0.95 * Math.exp( - dist * dist );
		const w = Math.max( 0.01, share * zoneWeight * standAffinity );
		weights[ i ] = w;
		total += w;

	}

	let acc = 0;
	const target = clamp( roll, 0, 0.999999 ) * total;
	for ( let i = 0; i < count; i ++ ) {

		acc += weights[ i ];
		if ( target <= acc ) return i;

	}

	return count - 1;

}

// Realistic forestry stand-age & stature curve:
// Produces mostly mature canopy cohort, rare emergent old-growth veterans,
// younger pioneer saplings near forest edges/clearings, and wind/altitude stunting.
export function ecologicalScale( habitat, roll, isTall ) {

	const { recipe, exposure, altFrac, canopyChance } = habitat;
	const stunting = clamp( 1 - exposure * 0.24 - smoothstep( 0.65, 1.0, altFrac ) * 0.32, 0.42, 1.12 );

	if ( ! isTall ) {

		return clamp( ( 0.65 + 0.65 * roll ) * recipe.sizeScale * ( 0.72 + 0.28 * stunting ), 0.38, 1.55 );

	}

	// Sapling recruitment near open edges; veteran emergents in sheltered old growth.
	let ageCurve;
	if ( roll > 1 - recipe.oldGrowthChance ) {

		// Emergent veteran canopy tree.
		ageCurve = 1.24 + 0.26 * ( ( roll - ( 1 - recipe.oldGrowthChance ) ) / Math.max( 0.01, recipe.oldGrowthChance ) );

	} else if ( roll < 0.18 && canopyChance < 0.55 ) {

		// Young pioneer sapling establishing at a forest edge or clearing.
		ageCurve = 0.52 + 0.26 * ( roll / 0.18 );

	} else {

		// Mature stand cohort (bell-shaped around ~0.95).
		ageCurve = 0.76 + 0.42 * ( 0.5 * roll + 0.5 * roll * roll );

	}

	return clamp( ageCurve * recipe.sizeScale * stunting, 0.36, 1.65 );

}
