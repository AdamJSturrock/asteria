// CPU checks for Stylised belts: sizes, density, drifts and haze. Run with node test/e2e/asteria-dense-belts.js.
import assert from 'node:assert/strict';
import {
	BELT_MODES, CLUMP_PEAK, SLAB_CROWD, crowding, SLAB_DEPTH, SLAB_HALF, beltSource, clumpDensity, debrisCells, denseBeltSource, denseCell, denseLevels, denseSize,
	orbitPosition, slabPath, smallBodiesFor, streamAt
} from '../../examples/jsm/asteria/AsteriaSmallBodies.js';

const AU = 149597870700;
const year = 365.256;
const planet = ( name, orbit, mass, seed ) => ( { name, orbit, mass, seed, period: year * Math.sqrt( orbit ** 3 ) } );
const sol = smallBodiesFor( { name: 'Sol', temperature: 5772, radius: 1, mass: 1 }, [
	planet( 'Mercury', 0.387, 0.055, 11 ), planet( 'Venus', 0.723, 0.815, 12 ), planet( 'Earth', 1, 1, 13 ), planet( 'Mars', 1.524, 0.107, 14 ),
	planet( 'Jupiter', 5.203, 317.8, 2 ** 30 ), planet( 'Saturn', 9.537, 95.2, 16 ), planet( 'Uranus', 19.19, 14.5, 17 ), planet( 'Neptune', 30.07, 17.1, 18 )
] );
const belt = name => sol.belts.find( b => b.name === name );
const main = belt( 'Main belt' ), trojans = belt( 'Jupiter trojans' ), kuiper = belt( 'Kuiper belt' );
const kinds = [ { rgb: [ 0.2, 0.17, 0.13 ], share: 0.6 }, { rgb: [ 0.05, 0.05, 0.05 ], share: 0.3 }, { rgb: [ 0.3, 0.3, 0.32 ], share: 0.1 } ];
const period = year * Math.sqrt( main.inner * main.outer ) ** 1.5;
const field = denseBeltSource( { key: 'main', seed: 41, belt: main, kinds, period } );

// Stylised is the default, and Realistic keeps the sparse field.
assert.deepEqual( BELT_MODES, [ 'stylised', 'realistic' ] );
const sparse = beltSource( { key: 'belt', seed: 3, inner: main.inner, outer: main.outer, thickness: 0.2, kinds } );
const sparseCount = debrisCells( sparse, { x: 2.6 * AU, y: 0, z: 0 } ).bodies.length;
assert( sparseCount > 200 && sparseCount < 2000, 'The Realistic field changed: ' + sparseCount );

// Sizes run from pebbles to kilometre bodies, four times larger each level.
const levels = denseLevels( 41 );
assert.equal( levels.length, 9 );
assert( levels[ 0 ].radius <= 0.02 && levels.at( - 1 ).top >= 2000, 'Sizes should run from cm pebbles to km bodies' );
for ( let i = 1; i < levels.length; i ++ ) {

	assert.equal( Math.round( levels[ i ].radius / levels[ i - 1 ].radius ), 4 );
	assert.notEqual( levels[ i ].seed, levels[ i - 1 ].seed, 'Two levels share a field' );

}

// Small bodies vastly outnumber large ones, level to level and within one.
const density = level => level.mean / level.cell ** 3;
for ( let i = 1; i < levels.length; i ++ ) assert( density( levels[ i - 1 ] ) > 30 * density( levels[ i ] ), 'Level ' + i + ' is too crowded for its size' );
for ( const level of levels ) {

	assert( Math.abs( denseSize( level, 0 ) - level.radius ) < 1e-9 && Math.abs( denseSize( level, 1 - 1e-12 ) - level.top ) < 1e-6 * level.top );
	let big = 0;
	for ( let n = 0; n < 4000; n ++ ) if ( denseSize( level, streamAt( 9, n ) ) > 2 * level.radius ) big ++;
	// N( > r ) falls as r^-3: about 11% are larger than twice the smallest.
	assert( Math.abs( big / 4000 - 0.111 ) < 0.025, 'Size law off: ' + big / 4000 );

}

// Every level fills the view about equally, and together they crowd it
// without hiding the large bodies behind.
const cover = levels.reduce( ( sum, level ) => sum + level.cover, 0 );
assert( cover > 0.3 && cover < 0.8, 'Total cover ' + cover );
assert( levels.every( level => level.slots >= level.mean * crowding( CLUMP_PEAK ) * SLAB_CROWD - 1e-9 ), 'Too few slots for the densest drifts' );

// Drifts and open lanes kilometres across, averaging out to the mean.
let sum = 0, lanes = 0, drifts = 0, highest = 0, near = 0, far = 0;
const N = 40000;
for ( let n = 0; n < N; n ++ ) {

	const x = 2.6 * AU + ( streamAt( 5, n * 3 ) - 0.5 ) * 4e6, y = ( streamAt( 5, n * 3 + 1 ) - 0.5 ) * 4e6, z = ( streamAt( 5, n * 3 + 2 ) - 0.5 ) * 4e6;
	const d = clumpDensity( 41, x, y, z );
	sum += d;
	if ( d < 0.15 ) lanes ++;
	if ( d > 1.8 ) drifts ++;
	highest = Math.max( highest, d );
	near += Math.abs( d - clumpDensity( 41, x + 200, y, z ) );
	far += Math.abs( d - clumpDensity( 41, x + 40000, y, z - 30000 ) );

}

assert( Math.abs( sum / N - 1 ) < 0.04, 'Drifts should average out: ' + sum / N );
assert( lanes / N > 0.15 && lanes / N < 0.4, 'Open lanes fill ' + lanes / N );
assert( drifts / N > 0.1 && drifts / N < 0.35, 'Drifts fill ' + drifts / N );
assert( highest <= CLUMP_PEAK + 1e-9 );
assert( near < far * 0.2, 'The density should change over kilometres, not metres' );

// Each cell is the same every visit, and its bodies stay inside it.
const level = levels[ 4 ];
const ci = Math.floor( 2.61 * AU / level.cell ), ck = Math.floor( 0.37 * AU / level.cell );
assert.deepEqual( denseCell( field, level, ci, 3, ck ), denseCell( field, level, ci, 3, ck ) );
assert.notDeepEqual( denseCell( field, level, ci, 3, ck ), denseCell( field, level, ci + 1, 3, ck ) );
let count = 0, cells = 0, crowded = 0, expected = 0, picks = [ 0, 0, 0 ];
for ( let i = 0; i < 60; i ++ ) for ( let j = 0; j < 60; j ++ ) {

	// Within the thin layer round the belt's plane.
	const ii = ci + i * 7, jj = j % 20 - 10, kk = ck + i;
	const list = denseCell( field, level, ii, jj, kk );
	// Cells this small share one density, taken at their middle.
	expected += level.mean * SLAB_CROWD * crowding( clumpDensity( field.seed, ( ii + 0.5 ) * level.cell, ( jj + 0.5 ) * level.cell, ( kk + 0.5 ) * level.cell ) );
	cells ++;
	count += list.length;
	crowded = Math.max( crowded, list.length );
	for ( const [ kind, x, y, z, radius, shade, ...turn ] of list ) {

		picks[ kind ] ++;
		assert( x >= ( ci + i * 7 ) * level.cell && x < ( ci + i * 7 + 1 ) * level.cell, 'A body outside its cell' );
		assert( Math.abs( y ) < SLAB_HALF, 'A body outside the layer' );
		assert( radius >= level.radius && radius <= level.top && shade >= 0.8 && shade <= 1.2 );
		assert( Math.abs( Math.hypot( ...turn ) - 1 ) < 1e-9, 'Not a rotation' );

	}

}

// The layer is more crowded than the belt's own average, and empty beyond its faces.
assert( Math.abs( count / expected - 1 ) < 0.06, 'Bodies ' + count + ', expected ' + expected );
for ( let n = 0; n < 40; n ++ ) assert.equal( denseCell( field, level, ci + n, Math.ceil( SLAB_HALF / level.cell ) + 1 + n % 5, ck ).length, 0, 'Rock beyond the layer' );
assert( crowded > level.mean * 1.8, 'No drifts among the cells' );
// The rocks take the shares of the belt's kinds.
picks = picks.map( p => p / count );
kinds.forEach( ( kind, i ) => assert( Math.abs( picks[ i ] - kind.share ) < 0.04, 'Kind ' + i + ' share ' + picks[ i ] ) );
// Thinning for speed draws a subset of the same bodies.
const all = denseCell( field, level, ci, 0, ck ), some = denseCell( field, level, ci, 0, ck, { thin: 0.5 } );
assert( some.every( body => all.some( other => other[ 1 ] === body[ 1 ] ) ) && some.length <= all.length );

// The belt's shape: empty outside it and in the Kirkwood gaps, full in the middle.
assert.equal( field.profile( 1.9, 0, 0, 0 ), 0 );
assert( field.profile( 2.7, 0, 0, 0 ) > 0.8, 'The middle of the main belt is not full' );
assert( field.profile( main.gaps[ 0 ].a, 0, 0, 0 ) < 0.1, 'The 3:1 Kirkwood gap is full' );
assert( field.profile( 2.7, 0.52, 0, 0 ) < 0.05 && field.profile( 2.7, 0.25, 0, 0 ) > 0.3, 'The belt should thin out above its plane' );
assert( field.inside( 2.7, 0, 0 ) && ! field.inside( 2.7, 0.6, 0 ) && ! field.inside( 3.5, 0, 0 ) );
const lagrange = denseBeltSource( { key: 'trojans', seed: 2, belt: trojans, kinds, period: trojans.giantPeriod } );
const giantAngle = 2 * Math.PI * trojans.phase;
const at = angle => lagrange.profile( trojans.giantOrbit * Math.cos( angle ), 0, trojans.giantOrbit * Math.sin( angle ), 0 );
assert( at( giantAngle + Math.PI / 3 ) > 0.8 && at( giantAngle - Math.PI / 3 ) > 0.8, 'Trojans missing from L4 or L5' );
assert( at( giantAngle + Math.PI ) < 0.01 && at( giantAngle ) < 0.01, 'Trojans away from the Lagrange points' );

// The frame turns with the belt: a body on the middle orbit keeps its place.
const a = Math.sqrt( main.inner * main.outer );
const orbit = { a, e: 0, inclination: 0, node: 0, perihelion: 0, phase: 0.3, period };
const point = () => ( { set( x, y, z ) {

	Object.assign( this, { x, y, z } );
	return this;

} } );
const p1 = orbitPosition( point(), orbit, 12 ), p2 = orbitPosition( point(), orbit, 2711.5 );
const f1 = field.toFrame( p1.x, p1.y, p1.z, 12 ), f2 = field.toFrame( p2.x, p2.y, p2.z, 2711.5 );
assert( Math.hypot( f1.x - f2.x, f1.z - f2.z ) < 1e-9 * a, 'The field slides past a body that orbits with it' );

// The haze is the layer's own rock, too small to see one by one. From just
// under its top, the view across the layer is clear black space, and the
// view along it closes into a sheet that ends at a sharp horizon.
const fog = field.slabFog;
const eye = { x: a, y: 0.95 * SLAB_HALF, z: 0 };
const depth = degrees => {

	const r = degrees * Math.PI / 180;
	return slabPath( field, eye, { x: 0, y: Math.sin( r ), z: Math.cos( r ) } ) * fog;

};
assert( Math.abs( fog * 2 * SLAB_HALF - SLAB_DEPTH ) < 1e-12 );
assert( depth( 20 ) < 0.01 && depth( - 20 ) < 0.3, 'The view across the layer should be clear: ' + depth( 20 ) + ', ' + depth( - 20 ) );
assert( depth( - 1 ) > 0.8 && depth( - 0.3 ) > 2, 'The view along the layer should close into a sheet' );
assert( depth( 2 ) < 0.08, 'The horizon should be sharp, with black space just above it' );
// Rays leave the ring: straight out past its edge there is nothing.
assert.equal( slabPath( field, { x: main.outer + 0.1, y: 0, z: 0 }, { x: 1, y: 0, z: 0 } ), 0 );
// From outside, above the ring, the layer is a thin, see-through disc.
const above = { x: a, y: 0.05 * 149597870700, z: 0 };
const down = slabPath( field, above, { x: 0, y: - 1, z: 0 } ) * fog;
assert( Math.abs( down - SLAB_DEPTH ) < 1e-9, 'Looking down through the layer: ' + down );
assert.equal( field.haze( a, 0, 0, 0 ), 1 );
assert( field.haze( a, 0.7, 0, 0 ) > 0.95 && field.haze( a, 4, 0, 0 ) === 0 && field.haze( 30, 0, 0, 0 ) === 0, 'Haze outside the belt should fade with distance' );
assert.equal( lagrange.haze( trojans.giantOrbit * Math.cos( giantAngle + Math.PI ), 0, trojans.giantOrbit * Math.sin( giantAngle + Math.PI ), 0 ), 0, 'Trojan haze outside the clouds' );
const ice = denseBeltSource( { key: 'kuiper', seed: 9, belt: kuiper, kinds, period: year * 42 ** 1.5 } );
assert( ice.slab === SLAB_HALF && ice.slabFog > 0 );

console.log( 'Stylised belts: ok' );
