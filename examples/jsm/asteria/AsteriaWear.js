// How the ground of each kind of planet has worn down. The river surveys
// read this to carve dry worlds with the same code that carves wet ones.
// Pure functions with no Three.js dependency, so a worker can use them.
//
// Running water, then wind, then gravity: a desert keeps the valleys and fans
// of old floods, and its layered rock stands in benches with screes below.
// An airless world was never rained on. Its slopes only slump, so it keeps
// its craters and gains slides and aprons, but no valleys.

import { WET, noise, sampleGrad, sampleGrid } from './AsteriaDrainage.js';

const smooth = ( v, a, b ) => {

	const t = v <= a ? 0 : v >= b ? 1 : ( v - a ) / ( b - a );
	return t * t * ( 3 - 2 * t );

};

// The angle of repose of loose broken rock is about 32 degrees.
export const REPOSE = Math.tan( 32 * Math.PI / 180 );

/**
 * The wear of one planet, or null where nothing is surveyed.
 *
 * liquid: what runs in the channels today, 'water' or null for dry beds.
 * A planet with seas of another liquid names it here and brings its own look.
 * flow: how strongly running liquid ever cut valleys, 0 to 1.
 * hills: share of the survey's own hills under the planet's relief.
 * lift: how fast the land rose while its rivers cut down, against today's
 * wet worlds. Dry worlds give the rise back, keeping only their valleys.
 * talus: steepest slope, as rise over run, where loose ground rests.
 * cliff: the same for the hardest beds, which stand as cliffs.
 * beds: 0 to 1, how strongly the rock is layered into hard and soft beds.
 * creep: how fast soil creeps downhill and rounds the crests.
 * deposit: 0 to 1, how much of what is worn away settles as fans and aprons.
 * detail: share of the planet's finer relief kept on worn ground.
 * wind: 0 to 1, how deeply the wind scours hollows into open ground.
 * limit: the shortest wavelength of the planet's own relief the survey wears,
 * and smoothing, the radius in cells over which it first smooths that relief.
 */
export function wearOf( planet ) {

	const { surface } = planet;
	if ( surface === 'earth' || surface === 'ocean' ) {

		// Today's wet worlds, exactly as they were surveyed before.
		return WET;

	}

	const pressure = planet.air?.pressure ?? 0;
	// Thin air still carried floods once. Below a thousandth of a bar the
	// ground has only ever slumped.
	const air = smooth( Math.log10( Math.max( pressure, 1e-16 ) ), - 4, - 2 );
	if ( surface === 'desert' || surface === 'cloud' ) {

		// Thick, hot air over a cloud world never let rain reach the ground.
		const rain = surface === 'cloud' ? 0.25 : 0.65 + 0.35 * air;
		return { liquid: null, flow: rain, hills: 0.08, lift: 0.88, talus: REPOSE, cliff: 1.45, beds: 0.9, creep: 0.025, deposit: 1, detail: 0.2, wind: surface === 'cloud' ? 0.35 : 1, slides: false, limit: 160, smoothing: 0 };

	}

	if ( surface === 'ice' ) {

		return { liquid: null, flow: 0.6 * air, hills: 0.1 * air, lift: 0.6, talus: 0.7, cliff: 1.8, beds: 0.45, creep: 0.03 * air, deposit: 0.7, detail: 0.25, wind: 0.35 * air, slides: air < 0.5, limit: 160, smoothing: 0 };

	}

	if ( surface === 'rock' ) {

		// The Moon and Mercury: worn by impacts and slides, never by water.
		return { liquid: null, flow: 0.7 * air, hills: 0.1 * air, lift: 0.6, talus: REPOSE, cliff: 1.4, beds: 0.25, creep: 0.04 * air, deposit: 0.8, detail: 0.3, wind: 0, slides: air < 0.5, limit: 160, smoothing: 0 };

	}

	return null;

}

function hash( i, j, seed ) {

	let h = Math.imul( i, 374761393 ) ^ Math.imul( j, 668265263 ) ^ seed;
	h = Math.imul( h ^ h >>> 13, 1274126177 );
	return ( ( h ^ h >>> 16 ) >>> 0 ) / 4294967296;

}

// Stripes running down the fall line, from cells about size metres across.
// Each cell has its own phase and the nearest cell leads, so the grooves
// wander, fork and stop instead of running in ranks. -1..1, 1 in a groove.
// Drawing gullies as stripes per cell follows the idea of Rune Skovbo
// Johansen's erosion filter (2026). This is our own code, not a port.
function grooves( u, v, ax, ay, size, seed ) {

	const i = Math.floor( u / size ), j = Math.floor( v / size );
	let sum = 0, total = 0;
	for ( let b = j - 1; b <= j + 1; b ++ ) {

		for ( let a = i - 1; a <= i + 1; a ++ ) {

			const dx = u - ( a + hash( a, b, seed ) ) * size, dy = v - ( b + hash( a, b, seed ^ 0x9e37 ) ) * size;
			const near = 1 - ( dx * dx + dy * dy ) / ( 2.25 * size * size );
			if ( near <= 0 ) continue;
			const n2 = near * near, w = n2 * n2 * n2;
			sum += w * Math.cos( 6.2832 * ( ( dx * ax + dy * ay ) / size + hash( a, b, seed ^ 0x51ed ) ) );
			total += w;

		}

	}

	return total > 0 ? sum / total : 0;

}

// A V in profile: narrow grooves between broad spurs, with no change to the
// mean height, so rings too coarse to draw them still sit at the same level.
const groove = t => Math.max( 0, t ) ** 2 - 0.123;

const grad = [ 0, 0, 0 ];

/**
 * The finest wear of a dry world, below the 80 m cells of a survey: gullies
 * down every slope, benches where the rock is layered, and hollows the wind
 * has scoured out of open ground. x and y are cells of the survey, ground the
 * height it carved there, limit the shortest wavelength the caller can show.
 */
export function weather( survey, x, y, ground, limit ) {

	const { wear, spacing, n, surface, blend, origin, seed, wind } = survey;
	// Rings too coarse to show any of it skip it all.
	if ( limit >= 180 && ! ( wear.wind > 0 && wind && limit < 500 ) ) return ground;
	const worn = sampleGrid( blend, n, x, y );
	if ( worn <= 0 ) return ground;
	// The fall line of the worn ground, in metres of height per cell.
	sampleGrad( surface, n, x, y, grad );
	const gx = grad[ 1 ], gy = grad[ 2 ];
	const fall = Math.hypot( gx, gy ), slope = fall / spacing;
	// Metres across this face of the planet, the same for every survey.
	const u = ( x + origin[ 0 ] ) * spacing, v = ( y + origin[ 1 ] ) * spacing;
	let h = ground;
	if ( wear.flow > 0 && slope > 0.08 && limit < 180 ) {

		const ax = - gy / fall, ay = gx / fall, flow = worn * Math.min( 1, 0.4 + 1.2 * wear.flow );
		// Broad canyon-wall gullies visible from 3 km down to the ground.
		if ( slope > 0.14 ) {

			const wall = smooth( slope, 0.14, 0.5 ) * flow;
			h -= wall * 16 * groove( grooves( u, v, ax, ay, 176, seed ^ 0x4f1b ) ) * ( 1 - smooth( limit, 64, 180 ) );

		}

		if ( limit < 64 ) {

			const steep = smooth( slope, 0.08, 0.45 ) * flow;
			h -= steep * 13 * groove( grooves( u, v, ax, ay, 84, seed ) ) * ( 1 - smooth( limit, 28, 64 ) );
			if ( limit < 16 ) h -= steep * 3.5 * groove( grooves( u, v, ax, ay, 25, seed ^ 0x2545 ) ) * ( 1 - smooth( limit, 7, 14 ) );

		}

	}

	if ( wear.beds > 0 && slope > 0.18 && limit < 180 ) {

		// Major canyon benches visible from 3 km, and thin beds close up,
		// leaving a level shelf above each hard stratum without shifting mean height.
		const wall = wear.beds * worn * smooth( slope, 0.18, 0.6 );
		const major = 36, r1 = h / major + 0.3 * noise( u / 210, v / 210, seed ^ 0x62a3 ), l1 = Math.floor( r1 );
		h += wall * ( l1 + smooth( r1 - l1, 0.2, 0.8 ) - r1 ) * major * 0.78 * ( 1 - smooth( limit, 64, 180 ) );
		if ( limit < 26 ) {

			const thin = 8.5, r2 = h / thin + 0.3 * noise( u / 61, v / 61, seed ^ 0x7f4a ), l2 = Math.floor( r2 );
			h += wear.beds * worn * smooth( slope, 0.24, 0.7 ) * ( l2 + smooth( r2 - l2, 0.22, 0.78 ) - r2 ) * thin * ( 1 - smooth( limit, 10, 26 ) );

		}

	}

	if ( wear.wind > 0 && wind && slope < 0.3 && limit < 500 ) {

		// Long hollows and the ridges between them lie along the wind.
		const a = u * wind[ 0 ] + v * wind[ 1 ], c = v * wind[ 0 ] - u * wind[ 1 ];
		const scour = smooth( noise( a / 1500, c / 380, seed ^ 0x3c6e ) + 0.35 * noise( a / 520, c / 140, seed ^ 0x1b87 ), 0.15, 0.75 ) - 0.116;
		h -= wear.wind * worn * ( 1 - smooth( slope, 0.06, 0.3 ) ) * 14 * scour * ( 1 - smooth( limit, 250, 500 ) );

	}

	return h;

}

/**
 * How much snow and frost a place gathers, from -1 where the wind strips it
 * to 1 where it piles up. Snow blows off the windward side and settles in the
 * lee, fills hollows and gullies, and leaves ribs and crests bare. Read from
 * the survey's 80 m cells, so the same place drifts the same at any distance.
 */
export function drift( survey, x, y, valley = undefined ) {

	const { n, spacing, surface, blend, wind, rivers } = survey;
	const worn = sampleGrid( blend, n, x, y );
	if ( worn <= 0 ) return 0;
	sampleGrad( surface, n, x, y, grad );
	const middle = grad[ 0 ], gx = grad[ 1 ], gy = grad[ 2 ];
	// Ground lower than the ring around it is a hollow; higher is a rib.
	const around = ( sampleGrid( surface, n, x + 2, y ) + sampleGrid( surface, n, x - 2, y ) +
		sampleGrid( surface, n, x, y + 2 ) + sampleGrid( surface, n, x, y - 2 ) ) * 0.25 - middle;
	const hollow = smooth( around, 0.5, 9 ) - smooth( - around, 0.5, 9 );
	// Rise over run along the wind: ground climbing into it faces it.
	const along = wind ? ( gx * wind[ 0 ] + gy * wind[ 1 ] ) / spacing : 0;
	const lee = smooth( - along, 0.02, 0.3 ) - smooth( along, 0.02, 0.3 );
	const near = valley !== undefined ? valley : rivers.count ? sampleGrid( rivers.near, n, x, y ) : 2000;
	const gully = rivers.count ? 1 - smooth( near, 15, 140 ) : 0;
	return worn * Math.max( - 1, Math.min( 1, 0.55 * lee + 0.45 * hollow + 0.3 * gully ) );

}
