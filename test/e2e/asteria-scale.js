// CPU checks for the physical scale ladder, colour regimes, site descents,
// crystal blocks, nuclear packing and quarks. Run with node test/e2e/asteria-scale.js.
import assert from 'node:assert/strict';
import { inferPlanet } from '../../examples/jsm/asteria/AsteriaElements.js';
import {
	FADE, HIGHEST, LOWEST, PLANCK, UNIVERSE,
	atomRadius, bands, colourAt, cpk, descent, formatLength, isotope,
	landmarks, latticeBlock, materials, nucleusLayout, quarks, shells
} from '../../examples/jsm/asteria/AsteriaScale.js';

const near = ( value, wanted, slack, label ) => assert( Math.abs( value - wanted ) <= slack, label + ': ' + value + ', expected about ' + wanted );

// --- Constants ---
assert.equal( PLANCK, 1.616255e-35 );
assert.equal( UNIVERSE, 8.8e26 );
near( LOWEST, Math.log10( PLANCK ), 1e-12, 'LOWEST' );
near( HIGHEST, Math.log10( UNIVERSE ), 1e-12, 'HIGHEST' );
assert.equal( FADE, 0.6 );

// --- formatLength ---
{

	const planck = formatLength( 1.616255e-35 );
	assert.equal( planck.text, '1 Planck length' );
	assert.equal( planck.alt, null );

	const angstrom = formatLength( 1e-10 );
	assert.equal( angstrom.text, '100 pm' );
	assert.equal( angstrom.alt, '1 Å' );

	const bond = formatLength( 1.4e-10 );
	assert.equal( bond.text, '140 pm' );
	assert.equal( bond.alt, '1.4 Å' );

	const human = formatLength( 1.7 );
	assert.equal( human.text, '1.7 m' );
	assert.equal( human.alt, null );

	const earth = formatLength( 1.274e7 );
	assert.equal( earth.text, '12,700 km' );
	assert.equal( earth.alt, null );

	const galaxy = formatLength( 1e21 );
	assert.equal( galaxy.text, '106,000 light-years' );
	assert.equal( galaxy.alt, null );

	const universe = formatLength( 8.8e26 );
	assert.equal( universe.text, '93 billion light-years' );
	assert.equal( universe.alt, null );

	// SI 2022 prefixes (ronto and quecto), AU and million light-years.
	assert.equal( formatLength( 2.5e-27 ).text, '2.5 rm' );
	assert.equal( formatLength( 5e-30 ).text, '5 qm' );
	assert.equal( formatLength( 1.496e11 ).text, '1 AU' );
	assert.equal( formatLength( 2.4e22 ).text, '2.54 million light-years' );
	assert.match( formatLength( 1e-32 ).text, /Planck lengths$/ );

}

// --- landmarks and bands ---
assert( landmarks.length >= 21, 'at least 21 landmarks' );
for ( let i = 1; i < landmarks.length; i ++ ) {

	assert( landmarks[ i - 1 ].metres > landmarks[ i ].metres, 'landmarks strictly descending at ' + i );

}

const landmarkIds = new Set( landmarks.map( l => l.id ) );
for ( const id of [ 'observable-universe', 'cosmic-web', 'milky-way', 'solar-system', 'sun', 'earth', 'human', 'atom', 'nucleus', 'proton', 'smallest-measured', 'planck-length' ] ) {

	assert( landmarkIds.has( id ), 'missing landmark ' + id );

}

for ( let i = 0; i < bands.length; i ++ ) {

	assert( bands[ i ].top > bands[ i ].bottom, 'band top > bottom: ' + bands[ i ].id );
	if ( i > 0 ) assert( bands[ i ].bottom >= bands[ i - 1 ].top - 1e-9, 'bands ascending at ' + i );

}

const visBand = bands.find( b => b.id === 'visible-light' );
const unexpBand = bands.find( b => b.id === 'unexplored' );
assert( visBand, 'visible-light band present' );
near( visBand.top, Math.log10( 7.5e-7 ), 1e-9, 'visible-light top' );
near( visBand.bottom, Math.log10( 3.8e-7 ), 1e-9, 'visible-light bottom' );
assert( unexpBand, 'unexplored band present' );
assert.equal( unexpBand.top, - 19 );
assert.equal( unexpBand.bottom, - 33 );

// --- colourAt ---
{

	const world = colourAt( 0 );
	assert.equal( world.regime, 'world' );
	assert.deepEqual( world.keep, [ 1, 1, 1 ] );
	assert.equal( world.grey, 0 );
	assert.equal( world.labels, 0 );
	assert.equal( world.depthOfField, 0 );

	const macro = colourAt( - 3 );
	assert.equal( macro.regime, 'macro' );
	assert.deepEqual( macro.keep, [ 1, 1, 1 ] );
	assert( macro.depthOfField > 0.5, 'macro has shallow depth of field' );

	// Visible channels fail in order: red first, then green, then blue.
	const redStarts = colourAt( Math.log10( 2.5e-6 ) );
	assert( redStarts.keep[ 0 ] < 1 && redStarts.keep[ 1 ] === 1 && redStarts.keep[ 2 ] === 1, 'red fails first' );

	const midDrain = colourAt( - 6 ); // 1 µm
	assert.equal( midDrain.regime, 'drain' );
	assert( midDrain.keep[ 0 ] > 0 && midDrain.keep[ 0 ] < midDrain.keep[ 1 ] && midDrain.keep[ 1 ] < midDrain.keep[ 2 ] && midDrain.keep[ 2 ] < 1, 'r < g < b at 1 µm' );

	const redGone = colourAt( Math.log10( 7e-7 ) );
	assert( redGone.keep[ 0 ] === 0 && redGone.keep[ 1 ] > 0 && redGone.keep[ 2 ] > redGone.keep[ 1 ], 'red gone before green and blue' );

	const greenGone = colourAt( Math.log10( 5e-7 ) );
	assert( greenGone.keep[ 0 ] === 0 && greenGone.keep[ 1 ] === 0 && greenGone.keep[ 2 ] > 0, 'green gone before blue' );

	for ( let s = - 5.2; s >= - 6.6; s -= 0.05 ) {

		const c = colourAt( s );
		assert( c.keep[ 0 ] <= c.keep[ 1 ] + 1e-12 && c.keep[ 1 ] <= c.keep[ 2 ] + 1e-12, 'channel order at s=' + s );

	}

	// Inside the electron regime (380 nm to 20 nm): grey === 1, labels === 0.
	for ( const s of [ - 6.5, - 7.0, - 7.6 ] ) {

		const c = colourAt( s );
		assert.equal( c.regime, 'electron' );
		assert.deepEqual( c.keep, [ 0, 0, 0 ] );
		assert.equal( c.grey, 1, 'grey is 1 in electron regime at ' + s );
		assert.equal( c.labels, 0, 'labels is 0 in electron regime at ' + s );

	}

	// Labels rise below 20 nm (log10 2e-8 ≈ -7.70) and reach 1 by molecular scale.
	const at20nm = colourAt( Math.log10( 2e-8 ) );
	const at10nm = colourAt( - 8 );
	const at1nm = colourAt( - 9 );
	assert.equal( at20nm.labels, 0 );
	assert( at10nm.labels > 0 && at10nm.labels < 1, 'labels rising at 10 nm' );
	assert.equal( at1nm.labels, 1 );
	assert.equal( at1nm.grey, 0 );

	// Deep regimes carry non-empty HUD labels and fade convention colours below 1e-19 m.
	assert.equal( colourAt( - 14.5 ).regime, 'nuclear' );
	assert.equal( colourAt( - 17 ).regime, 'colour-charge' );
	assert.equal( colourAt( - 25 ).regime, 'unexplored' );
	assert.equal( colourAt( - 25 ).labels, 0 );
	assert.equal( colourAt( - 34 ).regime, 'planck' );
	for ( const s of [ 0, - 3, - 5, - 6, - 7, - 10, - 14.5, - 17, - 25, - 34 ] ) {

		assert( typeof colourAt( s ).label === 'string' && colourAt( s ).label.length > 0 );

	}

}

// --- descent ---
const EXPECTED_STEPS = [
	'surface', 'grain', 'microscope', 'nanoscale', 'molecule', 'atom',
	'electron-cloud', 'nucleus', 'nucleon', 'quark', 'unexplored', 'planck'
];

function checkPlanShape( plan, label ) {

	assert( materials[ plan.material ], label + ': valid material ' + plan.material );
	assert.equal( plan.steps.length, EXPECTED_STEPS.length, label + ': 12 steps' );
	assert.deepEqual( plan.steps.map( s => s.id ), EXPECTED_STEPS, label + ': step ids' );
	for ( let i = 0; i < plan.steps.length; i ++ ) {

		const st = plan.steps[ i ];
		assert( st.top > st.bottom, label + ' ' + st.id + ': top > bottom' );
		assert( typeof st.label === 'string' && st.label.length > 0, label + ' ' + st.id + ': label' );

	}

	const mol = plan.steps[ 4 ];
	const atom = plan.steps[ 5 ];
	assert( mol.structure && mol.formula && mol.name, label + ': molecule metadata' );
	assert.equal( mol.bottom, - 9.3, label + ': molecule bottom at -9.3' );
	assert.equal( atom.top, - 9.3, label + ': atom top at -9.3' );
	for ( let i = 5; i < plan.steps.length; i ++ ) {

		const st = plan.steps[ i ];
		assert.equal( st.Z, plan.target.Z, label + ' ' + st.id + ': Z' );
		assert.equal( st.A, plan.target.A, label + ' ' + st.id + ': A' );
		assert( st.symbol && st.name, label + ' ' + st.id + ': symbol and name' );

	}

}

{

	const earthBody = inferPlanet( { surface: 'earth', radius: 1, mass: 1, blackbody: 278.3, temperature: 288, volatiles: 0.33, seed: 1, life: true } );
	const marsBody = inferPlanet( { surface: 'desert', radius: 0.532, mass: 0.107, blackbody: 278.3 / Math.sqrt( 1.524 ), temperature: 210, volatiles: 0.2, seed: 2, life: false } );

	const earthForest = descent( { ...earthBody, surface: 'earth', biome: 'Forest', life: true, wet: true, seed: 11, x: 10, z: - 20 } );
	checkPlanShape( earthForest, 'Earth forest' );
	assert.equal( earthForest.material, 'leaf' );
	assert.equal( earthForest.target.Z, 12 );
	assert.equal( earthForest.target.A, 24 );
	assert.equal( earthForest.hot, false );

	const earthOcean = descent( { ...earthBody, surface: 'earth', biome: 'Ocean', life: true, wet: true, underwater: true, seed: 11 } );
	checkPlanShape( earthOcean, 'Earth ocean' );
	assert.equal( earthOcean.material, 'seawater' );
	assert( earthOcean.salt > 0, 'ocean is salty' );
	assert.equal( earthOcean.target.Z, 8 );
	assert.equal( earthOcean.target.A, 16 );

	const earthRiver = descent( { ...earthBody, surface: 'earth', biome: 'River', life: true, wet: true, seed: 11 } );
	checkPlanShape( earthRiver, 'Earth river' );
	assert.equal( earthRiver.material, 'seawater' );
	assert.equal( earthRiver.salt, 0 );

	const marsDesert = descent( { ...marsBody, surface: 'desert', biome: 'Desert', seed: 22 } );
	checkPlanShape( marsDesert, 'Mars desert' );
	assert.equal( marsDesert.material, 'hematite' );
	assert.equal( marsDesert.target.Z, 26 );
	assert.equal( marsDesert.target.A, 56 );

	const quartzDesert = descent( { surface: 'desert', biome: 'Desert', makeup: { Si: 0.4, O: 0.5, Fe: 0.03 }, seed: 23 } );
	checkPlanShape( quartzDesert, 'Quartz desert' );
	assert.equal( quartzDesert.material, 'quartz' );
	assert.equal( quartzDesert.target.Z, 14 );
	assert.equal( quartzDesert.target.A, 28 );

	const iceWorld = descent( { surface: 'ice', biome: 'Snow', temperature: 110, seed: 33 } );
	checkPlanShape( iceWorld, 'Ice world' );
	assert.equal( iceWorld.material, 'ice' );
	assert.equal( iceWorld.target.Z, 8 );
	assert.equal( iceWorld.target.A, 16 );
	assert.equal( iceWorld.hot, false );

	const lavaWorld = descent( { surface: 'lava', biome: 'Volcanic', temperature: 1450, seed: 44 } );
	checkPlanShape( lavaWorld, 'Lava world' );
	assert.equal( lavaWorld.material, 'basalt-glass' );
	assert.equal( lavaWorld.hot, true );
	assert.equal( lavaWorld.target.Z, 14 );
	assert.equal( lavaWorld.target.A, 28 );

	// Earth-like beaches on worlds with life give shell sand (calcite), quartz
	// sand and coastal salt crusts (halite) deterministically by site seed.
	let beachCalcite = 0, beachHalite = 0, beachQuartz = 0;
	let firstCalciteSeed = - 1;
	for ( let seed = 0; seed < 80; seed ++ ) {

		const plan = descent( { ...earthBody, surface: 'earth', biome: 'Beach', life: true, wet: true, seed } );
		checkPlanShape( plan, 'Earth beach ' + seed );
		if ( plan.material === 'calcite' ) {

			beachCalcite ++;
			if ( firstCalciteSeed < 0 ) firstCalciteSeed = seed;

		} else if ( plan.material === 'halite' ) beachHalite ++;
		else if ( plan.material === 'quartz' ) beachQuartz ++;

	}

	assert( beachCalcite > 0, 'some Earth-like beach seeds give calcite shell sand' );
	assert( beachQuartz > 0, 'some Earth-like beach seeds give quartz sand' );
	assert( beachHalite > 0, 'some salty Earth-like beach seeds give halite' );
	assert.deepEqual(
		descent( { ...earthBody, surface: 'earth', biome: 'Beach', life: true, wet: true, seed: firstCalciteSeed } ),
		descent( { ...earthBody, surface: 'earth', biome: 'Beach', life: true, wet: true, seed: firstCalciteSeed } )
	);

	// Lifeless salty beaches still form halite crusts without biogenic shell sand,
	// while freshwater beaches on living worlds never form halite.
	let lifelessCalcite = 0, lifelessHalite = 0, freshHalite = 0;
	for ( let seed = 0; seed < 80; seed ++ ) {

		const deadBeach = descent( { ...earthBody, surface: 'earth', biome: 'Beach', life: false, wet: true, seed } );
		if ( deadBeach.material === 'calcite' ) lifelessCalcite ++;
		if ( deadBeach.material === 'halite' ) lifelessHalite ++;
		const freshBeach = descent( { ...earthBody, surface: 'earth', biome: 'Beach', life: true, wet: true, salt: 0, seed } );
		if ( freshBeach.material === 'halite' ) freshHalite ++;

	}

	assert.equal( lifelessCalcite, 0, 'lifeless low-Ca beaches do not give calcite shell sand' );
	assert( lifelessHalite > 0, 'some lifeless salty beaches give halite' );
	assert.equal( freshHalite, 0, 'freshwater beaches do not give halite' );

	// Desert sites on a once-wet world (like Mars) yield halite salt pans for a
	// share of seeds while bone-dry deserts do not.
	let desertHalite = 0, desertHematite = 0, dryHalite = 0;
	let firstHaliteSeed = - 1;
	for ( let seed = 0; seed < 80; seed ++ ) {

		const wetDesert = descent( { ...marsBody, surface: 'desert', biome: 'Desert', seed } );
		checkPlanShape( wetDesert, 'Mars desert ' + seed );
		if ( wetDesert.material === 'halite' ) {

			desertHalite ++;
			if ( firstHaliteSeed < 0 ) firstHaliteSeed = seed;

		} else if ( wetDesert.material === 'hematite' ) desertHematite ++;

		const boneDry = descent( { ...marsBody, layers: { ...marsBody.layers, water: 1e-7 }, surface: 'desert', biome: 'Desert', seed } );
		if ( boneDry.material === 'halite' ) dryHalite ++;

	}

	assert( desertHalite > 0, 'some desert seeds on a once-wet world give halite salt pans' );
	assert( desertHematite > 0, 'most desert seeds on Mars still give hematite' );
	assert.equal( dryHalite, 0, 'bone-dry deserts do not give halite salt pans' );
	assert.deepEqual(
		descent( { ...marsBody, surface: 'desert', biome: 'Desert', seed: firstHaliteSeed } ),
		descent( { ...marsBody, surface: 'desert', biome: 'Desert', seed: firstHaliteSeed } )
	);

	// Determinism and graceful handling of missing fields / unknown surfaces.
	assert.deepEqual(
		descent( { ...earthBody, surface: 'earth', biome: 'Rock', seed: 77, x: 12.5, z: - 8.2 } ),
		descent( { ...earthBody, surface: 'earth', biome: 'Rock', seed: 77, x: 12.5, z: - 8.2 } )
	);
	checkPlanShape( descent( {} ), 'empty site' );
	checkPlanShape( descent( { surface: 'exotic-unknown' } ), 'unknown surface' );

}

// --- materials and latticeBlock ---
function distAt( pos, i, j ) {

	const dx = pos[ i * 3 ] - pos[ j * 3 ];
	const dy = pos[ i * 3 + 1 ] - pos[ j * 3 + 1 ];
	const dz = pos[ i * 3 + 2 ] - pos[ j * 3 + 2 ];
	return Math.hypot( dx, dy, dz );

}

function checkBondLengths( block, expected, label ) {

	const nBonds = block.bonds.length / 2;
	assert( nBonds > 0, label + ': has bonds' );
	let sum = 0;
	for ( let b = 0; b < nBonds; b ++ ) {

		const d = distAt( block.positions, block.bonds[ b * 2 ], block.bonds[ b * 2 + 1 ] );
		assert( Math.abs( d - expected ) <= expected * 0.05, label + ' bond ' + b + ': ' + d.toFixed( 3 ) + ' Å, expected ' + expected + ' Å (±5%)' );
		sum += d;

	}

	return sum / nBonds;

}

const ALLOWED_LATTICES = new Set( [ 'framework', 'rocksalt', 'ice-ih', 'bcc', 'layers', 'rings', 'amorphous', 'liquid', 'organic' ] );
assert.equal( Object.keys( materials ).length, 13 );
for ( const [ key, mat ] of Object.entries( materials ) ) {

	assert( ALLOWED_LATTICES.has( mat.lattice ), key + ': valid lattice' );
	assert.match( mat.colour, /^#[0-9a-f]{6}$/, key + ': hex colour' );
	assert( mat.atoms.length > 0, key + ': formula atoms' );

	const block = latticeBlock( key, 90, 42 );
	assert( block.positions instanceof Float32Array, key + ': positions Float32Array' );
	assert( block.numbers instanceof Uint8Array, key + ': numbers Uint8Array' );
	assert( block.bonds instanceof Uint32Array, key + ': bonds Uint32Array' );
	const n = block.numbers.length;
	assert( n > 0 && block.positions.length === n * 3, key + ': consistent length' );
	assert.equal( block.bonds.length % 2, 0, key + ': even bond array' );

	// Centred on the origin.
	let cx = 0, cy = 0, cz = 0;
	for ( let i = 0; i < n; i ++ ) {

		cx += block.positions[ i * 3 ];
		cy += block.positions[ i * 3 + 1 ];
		cz += block.positions[ i * 3 + 2 ];

	}

	assert( Math.hypot( cx / n, cy / n, cz / n ) < 1e-4, key + ': centred on origin' );

	for ( let b = 0; b < block.bonds.length; b += 2 ) {

		const i = block.bonds[ b ], j = block.bonds[ b + 1 ];
		assert( i < n && j < n && i !== j, key + ': valid bond indices' );

	}

	// Deterministic.
	const again = latticeBlock( key, 90, 42 );
	assert.deepEqual( block.positions, again.positions, key + ': deterministic positions' );
	assert.deepEqual( block.numbers, again.numbers, key + ': deterministic numbers' );
	assert.deepEqual( block.bonds, again.bonds, key + ': deterministic bonds' );

}

// Bond lengths within 5% for quartz, halite, ice and iron (plus graphite, sulfur, calcite).
checkBondLengths( latticeBlock( 'quartz', 90, 5 ), 1.61, 'quartz Si-O' );
checkBondLengths( latticeBlock( 'halite', 90, 5 ), 2.82, 'halite Na-Cl' );
checkBondLengths( latticeBlock( 'iron', 90, 5 ), 2.87 * Math.sqrt( 3 ) / 2, 'iron bcc Fe-Fe' );
checkBondLengths( latticeBlock( 'graphite', 90, 5 ), 1.42, 'graphite C-C' );
checkBondLengths( latticeBlock( 'sulfur', 80, 5 ), 2.05, 'sulfur S8 S-S' );
checkBondLengths( latticeBlock( 'calcite', 75, 5 ), 1.284, 'calcite C-O' );

// Ice Ih: O-H = 0.96 Å, O-O = 2.76 Å, hydrogens obey the Bernal-Fowler ice rules.
{

	const ice = latticeBlock( 'ice', 90, 7 );
	checkBondLengths( ice, 0.96, 'ice O-H' );
	const oIndices = [];
	const hIndices = [];
	const oBondCount = new Map();
	for ( let i = 0; i < ice.numbers.length; i ++ ) {

		if ( ice.numbers[ i ] === 8 ) {

			oIndices.push( i );
			oBondCount.set( i, 0 );

		} else if ( ice.numbers[ i ] === 1 ) {

			hIndices.push( i );

		}

	}

	assert.equal( hIndices.length, oIndices.length * 2, 'ice has 2 H per O' );
	for ( let b = 0; b < ice.bonds.length; b += 2 ) {

		const a = ice.bonds[ b ], c = ice.bonds[ b + 1 ];
		const o = ice.numbers[ a ] === 8 ? a : c;
		oBondCount.set( o, oBondCount.get( o ) + 1 );

	}

	for ( const count of oBondCount.values() ) assert.equal( count, 2, 'every ice O has 2 covalent H' );

	let ooEdges = 0;
	for ( let a = 0; a < oIndices.length; a ++ ) {

		for ( let b = a + 1; b < oIndices.length; b ++ ) {

			const oi = oIndices[ a ], oj = oIndices[ b ];
			const dOO = distAt( ice.positions, oi, oj );
			if ( dOO < 3.0 ) {

				ooEdges ++;
				assert( Math.abs( dOO - 2.76 ) <= 2.76 * 0.05, 'ice O-O distance: ' + dOO.toFixed( 3 ) );
				let onEdge = 0;
				for ( const h of hIndices ) {

					if ( distAt( ice.positions, oi, h ) + distAt( ice.positions, h, oj ) < dOO + 0.05 ) onEdge ++;

				}

				assert.equal( onEdge, 1, 'ice rule: exactly 1 H per adjacent O-O edge' );

			}

		}

	}

	assert( ooEdges > 10, 'ice has tetrahedral O-O network' );

}

// Leaf porphyrin ring: central Mg bonded to 4 N at ~2.05 Å plus surrounding waters.
{

	const leaf = latticeBlock( 'leaf', 90, 3 );
	let mgIndex = - 1;
	const nIndices = [];
	let waterO = 0;
	for ( let i = 0; i < leaf.numbers.length; i ++ ) {

		if ( leaf.numbers[ i ] === 12 ) mgIndex = i;
		else if ( leaf.numbers[ i ] === 7 ) nIndices.push( i );
		else if ( leaf.numbers[ i ] === 8 ) waterO ++;

	}

	assert( mgIndex >= 0, 'leaf has central Mg' );
	assert.equal( nIndices.length, 4, 'leaf porphyrin has 4 N' );
	assert( waterO > 0, 'leaf includes surrounding water' );
	for ( const nIdx of nIndices ) {

		near( distAt( leaf.positions, mgIndex, nIdx ), 2.05, 0.1, 'leaf Mg-N bond' );

	}

}

// Seawater: salt = 0 has no ions; salt = 1 at ~330 atoms includes Na+ and Cl-.
{

	const fresh = latticeBlock( 'seawater', 330, 9, 0 );
	assert( ! fresh.numbers.includes( 11 ) && ! fresh.numbers.includes( 17 ), 'freshwater has no salt ions' );
	checkBondLengths( fresh, 0.96, 'freshwater O-H' );

	const salty = latticeBlock( 'seawater', 330, 9, 1 );
	const na = salty.numbers.filter( z => z === 11 ).length;
	const cl = salty.numbers.filter( z => z === 17 ).length;
	assert( na >= 1 && na === cl, 'seawater has balanced Na+ and Cl- ions' );
	checkBondLengths( salty, 0.96, 'seawater O-H' );

	// The molecule view is only a few water molecules across, so one Na+ and
	// one Cl- must sit near the middle of the block for both to be seen.
	const sea = latticeBlock( 'seawater', 2000, 12345, 1 );
	const nearMiddle = Z => {

		let best = Infinity;
		for ( let i = 0; i < sea.numbers.length; i ++ ) {

			if ( sea.numbers[ i ] !== Z ) continue;
			best = Math.min( best, Math.hypot( sea.positions[ i * 3 ], sea.positions[ i * 3 + 1 ], sea.positions[ i * 3 + 2 ] ) );

		}

		return best;

	};

	assert( nearMiddle( 11 ) < 6 && nearMiddle( 17 ) < 6, 'seawater has Na+ and Cl- near the middle' );

}

// Sulfur: separate S8 crowns, never touching another ring closer than the
// S...S van der Waals contact, so each crown reads on its own.
{

	const block = latticeBlock( 'sulfur', 400, 7 );
	const n = block.numbers.length;
	assert.equal( n % 8, 0, 'sulfur is whole S8 rings' );
	let closest = Infinity;
	for ( let i = 0; i < n; i ++ ) {

		for ( let j = i + 1; j < n; j ++ ) {

			if ( Math.floor( i / 8 ) === Math.floor( j / 8 ) ) continue;
			const d = Math.hypot(
				block.positions[ i * 3 ] - block.positions[ j * 3 ],
				block.positions[ i * 3 + 1 ] - block.positions[ j * 3 + 1 ],
				block.positions[ i * 3 + 2 ] - block.positions[ j * 3 + 2 ]
			);
			closest = Math.min( closest, d );

		}

	}

	assert( closest > 3.3, 'S8 rings keep apart (closest ' + closest.toFixed( 2 ) + ' Å)' );

}

// --- isotope, atomRadius, cpk, shells ---
const ISOTOPE_SPOTS = [
	[ 1, 1 ], [ 2, 4 ], [ 6, 12 ], [ 7, 14 ], [ 8, 16 ], [ 11, 23 ],
	[ 12, 24 ], [ 13, 27 ], [ 14, 28 ], [ 16, 32 ], [ 17, 35 ], [ 20, 40 ],
	[ 26, 56 ], [ 28, 58 ], [ 43, 98 ], [ 79, 197 ], [ 82, 208 ], [ 92, 238 ]
];
for ( const [ Z, expectedA ] of ISOTOPE_SPOTS ) {

	assert.equal( isotope( Z ), expectedA, 'isotope Z=' + Z );

}

for ( let Z = 1; Z <= 118; Z ++ ) {

	const A = isotope( Z );
	assert( Number.isInteger( A ) && A >= Z, 'valid isotope for Z=' + Z );
	const r = atomRadius( Z );
	assert( r >= 20 && r <= 300, 'plausible atomRadius for Z=' + Z );
	assert.match( cpk( Z ), /^#[0-9a-f]{6}$/, 'valid CPK hex for Z=' + Z );
	const s = shells( Z );
	assert.equal( s.reduce( ( sum, e ) => sum + e, 0 ), Z, 'shells sum to Z=' + Z );
	assert( s.every( e => e > 0 ), 'non-zero shell counts for Z=' + Z );

}

assert.deepEqual( shells( 14 ), [ 2, 8, 4 ] );
assert.deepEqual( shells( 24 ), [ 2, 8, 13, 1 ] );
assert.deepEqual( shells( 29 ), [ 2, 8, 18, 1 ] );
assert.deepEqual( shells( 46 ), [ 2, 8, 18, 18 ] );
assert.deepEqual( shells( 79 ), [ 2, 8, 18, 32, 18, 1 ] );
assert.equal( cpk( 1 ), '#ffffff' );
assert.equal( cpk( 6 ), '#909090' );
assert.equal( cpk( 7 ), '#3050f8' );
assert.equal( cpk( 8 ), '#ff0d0d' );

// --- nucleusLayout ---
for ( const [ Z, A ] of [ [ 1, 1 ], [ 2, 4 ], [ 6, 12 ], [ 8, 16 ], [ 14, 28 ], [ 26, 56 ], [ 92, 238 ] ] ) {

	const layout = nucleusLayout( Z, A, 13 );
	assert( layout.positions instanceof Float32Array );
	assert( layout.protons instanceof Uint8Array );
	assert.equal( layout.positions.length, A * 3 );
	assert.equal( layout.protons.length, A );
	const pCount = layout.protons.reduce( ( s, v ) => s + v, 0 );
	assert.equal( pCount, Z, 'proton count for Z=' + Z + ' A=' + A );
	assert( layout.protons.every( v => v === 0 || v === 1 ), 'protons entries are 0 or 1' );

	// Deterministic.
	assert.deepEqual( layout, nucleusLayout( Z, A, 13 ) );

	const R = 1.2 * Math.cbrt( A );
	let sumAllR = 0, sumProtR = 0;
	let pcx = 0, pcy = 0, pcz = 0;
	for ( let i = 0; i < A; i ++ ) {

		const x = layout.positions[ i * 3 ];
		const y = layout.positions[ i * 3 + 1 ];
		const z = layout.positions[ i * 3 + 2 ];
		const r = Math.hypot( x, y, z );
		assert( r <= R + 0.15, 'nucleon within nuclear radius for A=' + A + ': ' + r.toFixed( 2 ) + ' > ' + R.toFixed( 2 ) );
		sumAllR += r;
		if ( layout.protons[ i ] ) {

			sumProtR += r;
			pcx += x;
			pcy += y;
			pcz += z;

		}

		for ( let j = i + 1; j < A; j ++ ) {

			const d = distAt( layout.positions, i, j );
			assert( d >= 1.6, 'nucleon spacing >= 1.6 fm for A=' + A + ': ' + d.toFixed( 3 ) );

		}

	}

	if ( A >= 16 ) {

		// Protons are spread through the nuclear volume rather than clumped or rim-only.
		near( sumProtR / Z, sumAllR / A, 0.4, 'proton radial spread A=' + A );
		assert( Math.hypot( pcx / Z, pcy / Z, pcz / Z ) < 1.2, 'proton centroid near origin A=' + A );

	}

}

// --- quarks ---
{

	const p = quarks( 'proton' );
	assert.equal( p.length, 3 );
	assert.deepEqual( p.map( q => q.flavour ), [ 'u', 'u', 'd' ] );
	near( p.reduce( ( s, q ) => s + q.charge, 0 ), 1, 1e-12, 'proton charge' );

	const n = quarks( 'neutron' );
	assert.equal( n.length, 3 );
	assert.deepEqual( n.map( q => q.flavour ), [ 'u', 'd', 'd' ] );
	near( n.reduce( ( s, q ) => s + q.charge, 0 ), 0, 1e-12, 'neutron charge' );

}

console.log( 'asteria-scale: ok' );
