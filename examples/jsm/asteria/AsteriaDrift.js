// How a star system moves through its galaxy, and the paths its planets
// trace while it does. Plain numbers, no three.js, so node can test it.
//
// Galactic axes at a star are (U, V, W): U points at the galactic centre, V
// along the direction of rotation and W = U × V at galactic north. A system's
// own axes are those of positionAt: planets circle the XZ plane, and +Y is the
// pole their orbits turn about.
import { AU_KM } from './AsteriaOrbits.js';

const DEG = Math.PI / 180;
const TURN = 2 * Math.PI;
const SECONDS_PER_DAY = 86400;

// Galactic longitude and latitude, in degrees, of the north ecliptic pole and
// the north celestial pole (Liu, Zhu and Zhang 2011, A&A 526, A16).
export const NORTH_ECLIPTIC_POLE = [ 96.3833, 29.8114 ];
export const NORTH_CELESTIAL_POLE = [ 122.9320, 27.1283 ];

// The Sun's velocity, km/s, in (U, V, W): the circular speed at its radius
// (Reid et al. 2019, ApJ 885, 131) plus its own motion relative to the stars
// around it (Schönrich, Binney and Dehnen 2010, MNRAS 403, 1829).
export const SOLAR_CIRCULAR_SPEED = 236;
export const SOLAR_MOTION = [ 11.1, 12.24, 7.25 ];

// How the stars of each part of a galaxy move. rotation is the share of the
// circular speed they keep, spread the random speeds along U, V and W.
const populations = {
	disc: { rotation: 1, spread: [ 35, 22, 17 ] },
	bulge: { rotation: 0.35, spread: [ 110, 105, 95 ] },
	halo: { rotation: 0.15, spread: [ 140, 105, 95 ] },
	elliptical: { rotation: 0.12, spread: [ 0.62, 0.6, 0.55 ] },
	irregular: { rotation: 0.55, spread: [ 40, 35, 30 ] }
};

export function galacticDirection( longitude, latitude ) {

	const l = longitude * DEG, b = latitude * DEG;
	return [ Math.cos( b ) * Math.cos( l ), Math.cos( b ) * Math.sin( l ), Math.sin( b ) ];

}

const cross = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];
const scale = ( a, s ) => [ a[ 0 ] * s, a[ 1 ] * s, a[ 2 ] * s ];
const normalise = a => scale( a, 1 / Math.hypot( a[ 0 ], a[ 1 ], a[ 2 ] ) );

/**
 * How far a galaxy's disc has turned at a radius, in radians, after t seconds
 * of the galaxy clock. radius is in scene units, with the rim at 108. Inner
 * orbits turn further, which winds the arms. Scene angles grow clockwise seen
 * from +Y, so handedness is 1 for a galaxy turning anticlockwise from above
 * and -1 for clockwise. Stars mirror their phase in the arm pattern by the
 * same handedness, so the arms trail either way. Matches turnAt on the GPU.
 */
export function discTurn( t, radius, handedness ) {

	return handedness * ( 0.062 * t + 1.6 * t / ( Math.abs( t ) + 32 ) * ( 1 - radius / 108 ) );

}

/**
 * Galactic axes (U, V, W) in scene axes at the point (x, z) of a disc turning
 * with the given handedness. W = U × V is galactic north, so it is +Y for a
 * clockwise galaxy, as the Milky Way is seen from its north pole.
 */
export function galacticAxes( x, z, handedness ) {

	const length = Math.hypot( x, z );
	const u = length < 1e-6 ? [ 1, 0, 0 ] : [ - x / length, 0, - z / length ];
	const v = scale( [ - u[ 2 ], 0, u[ 0 ] ], handedness );
	return [ u, v, cross( u, v ) ];

}

// A repeatable stream of numbers in [0, 1) for one catalogue key, kept apart
// from the draws that make the planets.
export function driftRandom( key ) {

	let h = 2166136261;
	for ( let i = 0; i < key.length; i ++ ) h = Math.imul( h ^ key.charCodeAt( i ), 16777619 );
	let state = ( h ^ 0x2f6b1d3a ) >>> 0;
	return () => {

		state = state + 0x6d2b79f5 >>> 0;
		let t = Math.imul( state ^ state >>> 15, 1 | state );
		t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

function gaussian( random ) {

	return Math.sqrt( - 2 * Math.log( 1 - random() ) ) * Math.cos( TURN * random() );

}

/**
 * The orientation of a system's plane, as the galactic directions of its own
 * X, Y and Z axes. Sol's is the real one: its pole is the ecliptic pole, and
 * the axes are turned so that Earth's tilt about +Z points its spin axis at
 * the celestial pole. Every other system faces a random direction.
 */
export function systemPlane( sol, random ) {

	if ( sol ) {

		const y = galacticDirection( ...NORTH_ECLIPTIC_POLE );
		const celestial = galacticDirection( ...NORTH_CELESTIAL_POLE );
		const x = normalise( scale( cross( cross( y, celestial ), y ), - 1 ) );
		return { x, y, z: cross( x, y ) };

	}

	const w = 2 * random() - 1, around = TURN * random();
	const ring = Math.sqrt( 1 - w * w );
	const y = [ ring * Math.cos( around ), ring * Math.sin( around ), w ];
	const seed = Math.abs( y[ 2 ] ) < 0.9 ? [ 0, 0, 1 ] : [ 1, 0, 0 ];
	const a = normalise( cross( seed, y ) ), b = cross( y, a );
	const turn = TURN * random();
	const x = [ 0, 1, 2 ].map( i => a[ i ] * Math.cos( turn ) + b[ i ] * Math.sin( turn ) );
	return { x, y, z: cross( x, y ) };

}

// Circular speed, km/s, of a galaxy whose stars number `population`, scaled
// from the Milky Way's by the Tully-Fisher relation (mass grows as speed⁴).
export function flatSpeed( population, milkyWay ) {

	return Math.min( 420, Math.max( 40, SOLAR_CIRCULAR_SPEED * ( population / milkyWay ) ** 0.25 ) );

}

/**
 * Velocity of a star through its galaxy, km/s, in (U, V, W).
 * radius and edge are in the same units; part is disc, bulge, halo,
 * elliptical or irregular.
 */
export function galacticVelocity( { sol = false, radius = 0, edge = 1, part = 'disc', speed = SOLAR_CIRCULAR_SPEED, random } ) {

	if ( sol ) return [ SOLAR_MOTION[ 0 ], SOLAR_CIRCULAR_SPEED + SOLAR_MOTION[ 1 ], SOLAR_MOTION[ 2 ] ];
	const population = populations[ part ] ?? populations.disc;
	// Rotation curves rise steeply through the core and then stay flat.
	const circular = speed * Math.tanh( radius / ( 0.08 * edge ) ) * population.rotation;
	const spread = part === 'elliptical' ? population.spread.map( s => s * speed ) : population.spread;
	return [ gaussian( random ) * spread[ 0 ], circular + gaussian( random ) * spread[ 1 ], gaussian( random ) * spread[ 2 ] ];

}

export const MOTION_MODES = [ 'styled', 'real', 'off' ];
export const SYSTEM_TIME_MODES = [ 'styled', 'real' ];

// Minimum galaxy clock speed inside a system in Stylised mode: at speed 1 and
// Sol's radius, one full turn of the sky takes about 31-34 minutes.
export const GALAXY_SYSTEM_FLOOR = 0.05;

export function galaxyClockWeight( outsideWeight, systemEase = 0 ) {

	const outside = Math.max( 0, Math.min( 1, outsideWeight ) );
	const floor = GALAXY_SYSTEM_FLOOR * Math.max( 0, Math.min( 1, systemEase ) );
	return floor + ( 1 - floor ) * outside;

}

function smooth( x, edge0, edge1 ) {

	const t = Math.max( 0, Math.min( 1, ( x - edge0 ) / ( edge1 - edge0 ) ) );
	return t * t * ( 3 - 2 * t );

}

// Zoom-scaled galactic and intergalactic clock weight from the camera's
// physical viewing distance in light-years:
// - <= 10 ly (star systems & individual stars): 0, keeping the night sky calm.
// - 10 ly to 150 kly (star clusters & spiral arms): ramps up smoothly so nearby
//   stars drift gracefully instead of whipping across the viewport.
// - 150 kly to 250 kly (whole galaxy): 1.0, full galactic rotation speed.
// - > 250 kly (Local Group & cosmic web): gently rises up to 2.2x so distant
//   spiral galaxies stay visibly alive across intergalactic distances.
export function zoomGalaxyClockWeight( spanLy, outsideWeight = 1 ) {

	const outside = Math.max( 0, Math.min( 1, outsideWeight ) );
	if ( outside <= 0 || ! ( spanLy > 0 ) ) return 0;
	const logLy = Math.log10( Math.max( 1e-12, spanLy ) );
	const arm = smooth( logLy, 1.0, 5.18 );
	const web = 1 + 1.2 * smooth( logLy, 5.4, 8.5 );
	return outside * arm * arm * web;

}

// AU a day for each km/s.
export const AU_PER_DAY = SECONDS_PER_DAY / AU_KM;

/**
 * How far behind the sun the paths reach and how fast it seems to move.
 * orbits are { d, period } in AU and days, nearest first. Realistic keeps
 * the true speed. Stylised slows the star until the planets' loops can be
 * read: the innermost and outermost advance on average 1.5 orbital radii
 * a turn. It never makes a star faster than it is.
 */
export function driftScale( mode, speedKmS, orbits, outerRadius ) {

	const real = speedKmS * AU_PER_DAY;
	const wake = 4 * outerRadius;
	if ( mode === 'off' || real <= 0 ) return { speed: 0, wake, span: 0 };
	let speed = real;
	if ( mode !== 'real' && orbits.length ) {

		const inner = orbits[ 0 ], outer = orbits[ orbits.length - 1 ];
		const pace = Math.sqrt( inner.period / inner.d * outer.period / outer.d );
		speed = Math.min( real, 1.5 / pace );

	}

	return { speed, wake, span: wake / speed };

}

// Each path covers the whole wake, unless that is more than `most` turns.
export function trailSpan( period, span, most = 40 ) {

	return Math.min( span, most * Math.abs( period ) );

}

// Line vertices for a path: about 48 per turn, within the given bounds.
export function trailSamples( period, span, least = 64, most = 24576 ) {

	const turns = span / Math.abs( period || Infinity );
	return Math.max( least, Math.min( most, Math.ceil( turns * 48 ) + 2 ) );

}

/**
 * Where a body on a circular orbit was `ago` days before `days`, relative to
 * where its star is now: its orbit turned into the galaxy's axes, minus the
 * distance the star has since moved. Matches positionAt for ago = 0.
 * plane is systemPlane's output in scene axes, drift the velocity in AU/day.
 */
export function trailPoint( out, { d, rate, phase }, days, ago, plane, drift ) {

	const angle = phase - rate * ( days - ago );
	const x = d * Math.cos( angle ), z = d * Math.sin( angle );
	for ( let i = 0; i < 3; i ++ ) out[ i ] = plane.x[ i ] * x + plane.z[ i ] * z - drift[ i ] * ago;
	return out;

}

