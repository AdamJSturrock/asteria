// CPU checks for planets built from elements. Run with node test/e2e/asteria-elements.js.
import assert from 'node:assert/strict';
import { airOf, composePlanet, elementOf, elements, inferPlanet, stellarChemistry, waterShare } from '../../examples/jsm/asteria/AsteriaElements.js';

assert.equal( elements.length, 118 );
assert.equal( new Set( elements.map( e => e.symbol ) ).size, 118 );
elements.forEach( ( e, i ) => {

	assert.equal( e.number, i + 1 );
	assert( e.weight > 0 && e.density > 0, e.name + ' has no weight or density' );

} );
assert.equal( elementOf.Fe.number, 26 );
assert.equal( elementOf.Og.number, 118 );

const near = ( value, wanted, slack, label ) => assert( Math.abs( value - wanted ) <= slack, label + ': ' + value.toFixed( 3 ) + ', expected about ' + wanted );

// Feed in only the size, mass and distance of each planet. The rest has to
// come out of condensation temperatures. Bulk Earth after McDonough (2003).
const infer = ( surface, radius, mass, au, volatiles = 0.33 ) => inferPlanet( { surface, radius, mass, blackbody: 278.3 / Math.sqrt( au ), temperature: 255 / Math.sqrt( au ), volatiles, seed: 1 } );
const earth = infer( 'earth', 1, 1, 1 );
near( earth.layers.core, 0.325, 0.03, 'Core of the Earth' );
for ( const [ symbol, share, slack ] of [ [ 'Fe', 0.32, 0.03 ], [ 'O', 0.297, 0.03 ], [ 'Si', 0.161, 0.025 ], [ 'Mg', 0.154, 0.025 ], [ 'Ni', 0.018, 0.007 ], [ 'Ca', 0.017, 0.005 ], [ 'Al', 0.016, 0.005 ] ] ) {

	near( earth.makeup[ symbol ], share, slack, symbol + ' in the Earth' );

}

near( infer( 'rock', 0.383, 0.0553, 0.387, 0.05 ).layers.core, 0.7, 0.06, 'Core of Mercury' );
near( infer( 'desert', 0.532, 0.107, 1.524, 0.2 ).makeup.Fe, 0.235, 0.04, 'Iron in Mars' );
near( Object.values( earth.makeup ).reduce( ( a, b ) => a + b, 0 ), 1, 1e-6, 'Shares add up' );

// The Earth keeps nitrogen and loses hydrogen. Jupiter keeps everything.
const shareOf = ( air, name ) => air.mix.find( gas => gas.name === name )?.share ?? 0;
const jupiter = airOf( { surface: 'gas', radius: 10.97, mass: 317.8, temperature: 110, layers: {}, seed: 3 } );
assert( shareOf( jupiter, 'H₂' ) > 0.8 );
assert( shareOf( airOf( { surface: 'earth', radius: 1, mass: 1, temperature: 255, seed: 3, life: true } ), 'N₂' ) > 0.6 );
const moon = airOf( { surface: 'desert', radius: 0.27, mass: 0.0123, temperature: 270, seed: 3 } );
assert( moon.pressure < 1e-4, 'A moon-sized world kept its air' );
assert.equal( airOf( { surface: 'rock', radius: 0.4, mass: 0.05, temperature: 400, seed: 3 } ).breathable, false );

// The type of a wet world is a statement about its water.
assert( waterShare( 0.72, 280 ) > 0.012 && waterShare( 0.7, 280 ) < 0.012 && waterShare( 0.27, 280 ) < 1.5e-4 );
assert( waterShare( 0.5, 120 ) > 0.2, 'No ice beyond the snow line' );
assert( waterShare( 0.9, 900 ) < 1e-6, 'Water on a world that melts lead' );

const chemistry = { metals: 0, carbon: 0.5 };
const make = options => composePlanet( { surface: 'rock', radius: 1, blackbody: 279, temperature: 255, volatiles: 0.1, bulk: 0.5, chemistry, seed: 9, starTemperature: 5772, life: false, ...options } );
assert( make( { bulk: 0.95 } ).gravity > make( { bulk: 0.05 } ).gravity * 1.15, 'Iron adds no weight' );
assert( make( { surface: 'ocean', volatiles: 0.98 } ).gravity < make( {} ).gravity * 0.75, 'Water is as heavy as rock' );
assert( make( { radius: 1.5 } ).density > make( {} ).density * 1.2, 'A large planet is not compressed' );
assert.match( make( { chemistry: { metals: 0, carbon: 0.99 } } ).family, /Carbon/ );
assert.deepEqual( make( {} ), make( {} ) );
assert.deepEqual( stellarChemistry( 77 ), stellarChemistry( 77 ) );

// No combination may produce an impossible planet.
for ( let i = 0; i < 4000; i ++ ) {

	const u = k => ( ( Math.sin( i * 12.9898 + k * 78.233 ) * 43758.5453 ) % 1 + 1 ) % 1;
	const surface = [ 'rock', 'desert', 'ice', 'lava', 'ocean', 'earth', 'cloud' ][ i % 7 ];
	const p = composePlanet( { surface, radius: 0.35 + 1.23 * u( 1 ), blackbody: 30 + 1500 * u( 2 ) ** 2, temperature: 28 + 1400 * u( 2 ) ** 2, volatiles: u( 3 ), bulk: u( 4 ), chemistry: stellarChemistry( i ), seed: i, starTemperature: 2900 + 9000 * u( 5 ), life: surface === 'earth' } );
	assert( p.gravity > 0.05 && p.gravity < 3.2, surface + ' gravity ' + p.gravity );
	assert( p.density > 1.2 && p.density < 14, surface + ' density ' + p.density );
	near( Object.values( p.makeup ).reduce( ( a, b ) => a + b, 0 ), 1, 1e-6, 'Shares' );
	assert( p.air.mix.length > 0 && p.air.mix.every( gas => gas.share >= 0 && gas.share <= 1 ) );
	for ( const colour of Object.values( p.sky ) ) assert( Number.isInteger( colour ) && colour >= 0 && colour <= 0xffffff );

}

console.log( 'Asteria elements: the Earth, Mercury and Mars come out right, and air, water and gravity follow from what a planet is made of.' );
