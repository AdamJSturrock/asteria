// CPU checks for asteroid belts and comets. Run with node test/e2e/asteria-belts.js.
import assert from 'node:assert/strict';
import { beltAnchor, beltParticles, beltSource, cometState, debrisCells, orbitPosition, ringBand, ringSource, rockAt, rockField, smallBodiesFor } from '../../examples/jsm/asteria/AsteriaSmallBodies.js';

const near = ( value, wanted, slack, label ) => assert( Math.abs( value - wanted ) <= slack, label + ': ' + value.toFixed( 3 ) + ', expected about ' + wanted );

class Point {

	constructor( x = 0, y = 0, z = 0 ) {

		this.x = x;
		this.y = y;
		this.z = z;

	}

	set( x, y, z ) {

		this.x = x;
		this.y = y;
		this.z = z;
		return this;

	}

	length() {

		return Math.hypot( this.x, this.y, this.z );

	}

	distanceTo( p ) {

		return Math.hypot( this.x - p.x, this.y - p.y, this.z - p.z );

	}

}

const year = 365.256;
const planet = ( name, orbit, mass, seed ) => ( { name, orbit, mass, seed, period: year * Math.sqrt( orbit ** 3 ) } );
const solar = [
	planet( 'Mercury', 0.387, 0.055, 11 ), planet( 'Venus', 0.723, 0.815, 12 ), planet( 'Earth', 1, 1, 13 ), planet( 'Mars', 1.524, 0.107, 14 ),
	planet( 'Jupiter', 5.203, 317.8, 2 ** 30 ), planet( 'Saturn', 9.537, 95.2, 16 ), planet( 'Uranus', 19.19, 14.5, 17 ), planet( 'Neptune', 30.07, 17.1, 18 )
];
const sun = { name: 'Sol', temperature: 5772, radius: 1, mass: 1 };
const sol = smallBodiesFor( sun, solar );
const belt = name => sol.belts.find( b => b.name === name );

// The main belt runs between Jupiter's 4:1 and 2:1 resonances, and the
// Kirkwood gaps fall where they are measured.
const main = belt( 'Main belt' );
near( main.inner, 2.06, 0.03, 'Inner edge of the main belt' );
near( main.outer, 3.28, 0.03, 'Outer edge of the main belt' );
assert.deepEqual( main.gaps.map( gap => Number( gap.a.toFixed( 2 ) ) ), [ 2.5, 2.82, 2.96 ] );
const kuiper = belt( 'Kuiper belt' );
assert( kuiper.inner > 36 && kuiper.inner < 40 && kuiper.outer > 46 && kuiper.outer < 52, 'Kuiper belt out of place' );
assert( belt( 'Jupiter trojans' ), 'Jupiter has no Trojans' );

// Stony rock fills the inner belt and carbonaceous the outer, as observed.
const family = ( b, name ) => b.families.find( f => f.name === name );
assert( family( main, 'Stony' ).share > 0.3 && family( main, 'Carbonaceous' ).share > 0.3 );
assert( family( main, 'Carbonaceous' ).surface.albedo < 0.11, 'Carbonaceous rock is too bright' );
assert( family( main, 'Stony' ).surface.albedo > 0.18 && family( main, 'Stony' ).surface.albedo < 0.3 );
assert( family( main, 'Basaltic' ).surface.albedo > family( main, 'Stony' ).surface.albedo, 'Basalt is darker than stony rock' );
const metal = family( main, 'Metallic' );
assert( metal.matter.mass.Fe > 0.7 && metal.matter.mass.Ni > 0.04, 'Metal asteroids are not nickel-iron' );
assert.equal( metal.rich[ 0 ], 'Pt', 'Platinum should lead the precious metals' );
assert( family( kuiper, 'Ultra-red' ).surface.rgb[ 0 ] > family( kuiper, 'Ultra-red' ).surface.rgb[ 2 ] * 1.3, 'Ultra-red bodies are not red' );
for ( const b of sol.belts ) near( Object.values( b.makeup ).reduce( ( a, c ) => a + c, 0 ), 1, 1e-6, b.name + ' shares add up' );

// Bodies follow Kepler: the planets' convention for circles, and Halley's
// perihelion on day 0.
const p = new Point();
orbitPosition( p, { a: 2, e: 0, inclination: 0, node: 0, perihelion: 0, phase: 0.25, period: 100 }, 10 );
const angle = 2 * Math.PI * ( 0.25 - 10 / 100 );
near( p.x, 2 * Math.cos( angle ), 1e-9, 'Circular x' );
near( p.z, 2 * Math.sin( angle ), 1e-9, 'Circular z' );
near( p.y, 0, 1e-12, 'Circular y' );
const halley = sol.comets.find( c => c.name === '1P/Halley' );
const today = { position: new Point() };
cometState( halley, 0, new Point(), today );
near( today.r, 0.586, 0.002, 'Halley at perihelion' );
orbitPosition( p, halley.orbit, halley.period / 2 );
near( p.length(), halley.Q, 0.01, 'Halley at aphelion' );
assert( today.ion > 0.1 && today.dust > 0.05 && today.sodium > 0, 'Halley has no tails at perihelion' );
const far = { position: new Point() };
cometState( halley, halley.period / 2, new Point(), far );
assert( far.glow < 0.015, 'Halley glows beyond Neptune' );
assert.equal( halley.glow.ionLight, 'COp', 'Ion tails should be blue' );
// Hale-Bopp, rich in carbon monoxide, woke far from the Sun.
const haleBopp = sol.comets.find( c => c.name.includes( 'Hale' ) );
assert( haleBopp.reach.volatile > haleBopp.reach.water, 'Carbon monoxide wakes no comet early' );

// Trojans keep pace with their giant, 60 degrees ahead or behind.
const trojans = belt( 'Jupiter trojans' );
const system = sol.system;
const cloud = beltParticles( trojans, system, 600 );
for ( let i = 0; i < 600; i ++ ) {

	assert.equal( cloud.motion[ i * 4 + 2 ], Math.fround( solar[ 4 ].period ) );
	const lead = ( ( cloud.motion[ i * 4 + 1 ] - 0.25 ) % 1 + 1 ) % 1;
	assert( Math.min( Math.abs( lead - 1 / 6 ), Math.abs( lead - 5 / 6 ) ) < 0.25, 'Trojan far from a Lagrange point' );

}

// Fewer bodies fall in a Kirkwood gap than beside it.
const rubble = beltParticles( main, system, 40000 );
let inGap = 0, beside = 0;
for ( let i = 0; i < 40000; i ++ ) {

	const a = rubble.orbit[ i * 4 ];
	if ( Math.abs( a - 2.502 ) < 0.012 ) inGap ++;
	if ( Math.abs( a - 2.4 ) < 0.012 ) beside ++;
	assert( Number.isFinite( a ) && rubble.orbit[ i * 4 + 1 ] < 1 && rubble.motion[ i * 4 + 2 ] > 0 );

}

assert( inGap < beside * 0.4, 'The 3:1 gap is not empty: ' + inGap + ' against ' + beside );

// Generated systems: deterministic, varied, and never broken.
assert.deepEqual( JSON.stringify( smallBodiesFor( { name: 'Ara 3', key: 'x9', temperature: 5100, radius: 0.9, mass: 0.9 }, solar ).belts ),
	JSON.stringify( smallBodiesFor( { name: 'Ara 3', key: 'x9', temperature: 5100, radius: 0.9, mass: 0.9 }, solar ).belts ) );
const lights = new Set(), names = new Set();
let shown = 0, awake = 0;
for ( let k = 0; k < 400; k ++ ) {

	const star = { name: 'Star ' + k, key: 'key-' + k, temperature: 2800 + 25 * k, radius: 0.2 + 0.006 * k, mass: 0.2 + 0.005 * k };
	const planets = [ planet( 'b', 0.05 + 0.002 * k, 2, k * 7 ), planet( 'c', 0.5 + 0.01 * k, 60, k * 11 ), planet( 'd', 2 + 0.03 * k, 140, k * 13 ) ];
	const { belts, comets } = smallBodiesFor( star, planets, { mass: star.mass } );
	for ( const b of belts ) {

		names.add( b.name.replace( /^[a-z] /, '' ) );
		assert( b.inner > 0 && b.outer > b.inner, b.name + ' has no width' );
		for ( const f of b.families ) assert( f.surface.rgb.every( c => c >= 0 && c < 1 ) && f.surface.albedo > 0.02 );

	}

	for ( const c of comets ) {

		lights.add( c.glow.comaLight );
		assert( c.orbit.e >= 0 && c.orbit.e < 1 && c.q > 0, c.name + ' is unbound' );
		const state = cometState( c, 0, new Point(), { position: new Point() } );
		assert( [ state.glow, state.ion, state.dust, state.sodium, state.coma ].every( Number.isFinite ) );

	}

	// The first comet passes perihelion near day 0.
	if ( comets.length ) {

		shown ++;
		if ( cometState( comets[ 0 ], 0, new Point(), { position: new Point() } ).glow > 0.015 ) awake ++;

	}

}

assert( awake > shown * 0.85, 'Only ' + awake + ' of ' + shown + ' systems open with a comet in view' );
for ( const name of [ 'Asteroid belt', 'Ice belt', 'trojans' ] ) assert( [ ...names ].some( n => n.includes( name ) ), 'No ' + name + ' in 400 systems' );
for ( const light of [ 'C2', 'CN', 'dust' ] ) assert( lights.has( light ), 'No comet glows with ' + light );

// Around a carbon-rich star the rock is carbide.
let carbide = false;
for ( let k = 0; k < 600 && ! carbide; k ++ ) {

	const { belts, chemistry } = smallBodiesFor( { name: 'C' + k, key: 'c' + k, temperature: 5500, radius: 1, mass: 1 }, solar );
	if ( chemistry.carbon > 0.95 ) carbide = belts.some( b => b.families.some( f => f.name === 'Carbide' ) );

}

assert( carbide, 'No carbide belts around carbon-rich stars' );

// Up close: rocks of the belt's own kinds, clear of the large body, drifting
// as neighbouring orbits do. Farther out means slower, so they fall behind.
const swarm = rockField( main, 400 );
assert( swarm.hero.radius >= 15 && swarm.hero.radius <= 115 );
assert( swarm.rocks.every( rock => main.families.includes( rock.family ) ), 'A rock from another belt' );
const n = 2 * Math.PI / system.period( 2.6 ), at = {};
for ( const rock of swarm.rocks ) {

	for ( const day of [ 0, 37, 4000 ] ) {

		rockAt( rock, n, day, swarm, at );
		assert( Math.abs( at.y ) <= swarm.length + 1e-6 && at.fade >= 0 && at.fade <= 1, 'Rock outside the field' );
		assert( Math.hypot( at.x, at.y, at.z ) > swarm.hero.radius * 2, 'A rock passes through the large body' );

	}

}

const outer = { ...swarm.rocks[ 0 ], delta: 1000, epicycle: 0, along: 0, bob: 0 };
rockAt( outer, n, 1, swarm, at );
near( at.y, - 1.5 * n * 1000, 1e-9, 'Shear of an outer rock' );
const lagrange = beltAnchor( trojans, system, 300, 0 );
const giantAngle = 2 * Math.PI * trojans.phase - 2 * Math.PI / trojans.giantPeriod * 300;
const anchorAngle = 2 * Math.PI * lagrange.phase - 2 * Math.PI / lagrange.period * 300;
near( Math.abs( Math.sin( anchorAngle - giantAngle ) ), Math.sin( Math.PI / 3 ), 1e-9, 'Trojan view off a Lagrange point' );
const middle = beltAnchor( main, system, 500, 1.2 );
near( ( ( 2 * Math.PI * middle.phase - 2 * Math.PI / middle.period * 500 ) % ( 2 * Math.PI ) + 2 * Math.PI ) % ( 2 * Math.PI ), 1.2, 1e-9, 'Belt view away from the eye' );
// Close to the camera, a ring is made of chunks where its paint is dense,
// and is nearly empty in its gaps, the same each time you pass.
assert( ringBand( 1.75 ).density > 0.5 && ringBand( 2.05 ).density > 0.4, 'Rings empty where they are painted' );
assert( ringBand( 1.91 ).density < 0.05 && ringBand( 2.12 ).density < 0.05, 'Chunks fill the Cassini division or Encke gap' );
assert( ringBand( 1.15 ).density === 0 && ringBand( 2.3 ).density === 0, 'Chunks outside the rings' );
const saturnRadius = 9.14 * 6371000;
const ring = ringSource( { key: 'ring', seed: 7, radius: saturnRadius, tint: [ 0.8, 0.65, 0.45 ], opacity: 0.94, temperature: 90 } );
const count = r => debrisCells( ring, { x: r * saturnRadius, y: 120, z: 0 } ).bodies.length;
assert( count( 1.75 ) > 800, 'Too few chunks in the B ring: ' + count( 1.75 ) );
assert( count( 1.91 ) < count( 1.75 ) * 0.2, 'The Cassini division is full of chunks' );
const here = { x: 1.75 * saturnRadius + 33, y: 80, z: 512 };
assert.deepEqual( debrisCells( ring, here ), debrisCells( ring, here ) );
for ( const [ , x, y, z, radius ] of debrisCells( ring, here ).bodies ) {

	assert( Math.abs( y ) <= ring.half && radius > 0 && radius <= 30, 'A chunk out of its layer' );
	assert( Math.hypot( x - ( here.x % ring.cell + ring.cell ) % ring.cell, z - ( here.z % ring.cell + ring.cell ) % ring.cell ) < ring.reach + 2 * ring.cell );

}

assert( ring.inside( { x: 1.75 * saturnRadius, y: 500, z: 0 } ) && ! ring.inside( { x: 1.75 * saturnRadius, y: 5000, z: 0 } ) && ! ring.inside( { x: 2.5 * saturnRadius, y: 0, z: 0 } ) );
const rocks = beltSource( { key: 'belt', seed: 3, inner: 2.06, outer: 3.28, thickness: 0.2, kinds: [ { rgb: [ 0.2, 0.18, 0.15 ], share: 1 } ] } );
const au = 149597870700;
assert( rocks.inside( { x: 2.6 * au, y: 0.1 * au, z: 0 } ) && ! rocks.inside( { x: 1.5 * au, y: 0, z: 0 } ) && ! rocks.inside( { x: 2.6 * au, y: au, z: 0 } ) );
assert( debrisCells( rocks, { x: 2.6 * au, y: 0, z: 0 } ).bodies.length > 200, 'An empty belt up close' );

console.log( 'Belts and comets: ok' );
