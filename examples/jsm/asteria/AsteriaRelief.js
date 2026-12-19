// Ranges, hills, dunes and craters between the 150 km texels of a planet's
// map and the pebbles under a boot. Pure functions of a place on the planet,
// with no Three.js dependency, so every caller and every arrival agrees.
//
// Original implementation of published ideas: gradient noise with analytic
// derivatives (Perlin 2002), ridged sums (Musgrave) and damping each band by
// the slope beneath it, which leaves valleys smooth and crests sharp.

const SIZE = 1024, MASK = SIZE - 1;

const smooth = ( v, a, b ) => {

	const t = v <= a ? 0 : v >= b ? 1 : ( v - a ) / ( b - a );
	return t * t * ( 3 - 2 * t );

};

// Period in metres, then the height of that band in mountains and on plains.
const BANDS = [
	[ 131072, 1100, 110 ], [ 65536, 1050, 140 ], [ 32768, 1000, 160 ], [ 16384, 900, 150 ], [ 8192, 700, 120 ], [ 4096, 460, 80 ],
	[ 2048, 265, 44 ], [ 1024, 145, 22 ], [ 512, 74, 10 ], [ 256, 35, 4.6 ], [ 128, 16, 2.3 ], [ 41, 5, 1.1 ], [ 11, 1, 0.34 ], [ 2.6, 0.13, 0.08 ]
];
// Longer bands fold into ridges. Shorter ones stay round.
const FOLDED = 900;

/**
 * surface: the planet's kind. low and high: heights on its map where plains
 * end and where its highest ranges stand. finest: the shortest wavelength, in
 * metres, that the map already shows. Nothing longer is added to it.
 *
 * Returns raise( x, y, z, mapped, limit, melt ). The place is in metres from
 * the planet's centre. Bands shorter than limit are left out, for callers who
 * sample too coarsely to see them. melt is 0..1, how much of the ground is
 * liquid rock. What the place is made of is left in traits.
 */
export function createRelief( { surface, seed, low, high, gravity = 1, finest = 262144 } ) {

	const wet = surface === 'earth' || surface === 'ocean';
	const icy = surface === 'ice', lava = surface === 'lava';
	const sandy = surface === 'desert' || surface === 'cloud';
	// Thick air burns up small impactors and wears down old rims.
	const cratered = surface === 'rock' ? 1 : surface === 'desert' ? 0.35 : icy ? 0.22 : 0;
	const span = Math.max( 900, high - low );

	let state = ( seed ^ 0x2b7e1516 ) >>> 0;
	const random = () => {

		state = ( Math.imul( state, 1664525 ) + 1013904223 ) >>> 0;
		return state / 4294967296;

	};

	// A shuffled table picks one of 1,024 directions for each lattice point.
	const order = new Uint16Array( SIZE );
	const gx = new Float64Array( SIZE ), gy = new Float64Array( SIZE ), gz = new Float64Array( SIZE );
	for ( let i = 0; i < SIZE; i ++ ) {

		order[ i ] = i;
		const z = random() * 2 - 1, turn = random() * Math.PI * 2, r = Math.sqrt( 1 - z * z ) * 1.5;
		gx[ i ] = r * Math.cos( turn );
		gy[ i ] = r * Math.sin( turn );
		gz[ i ] = z * 1.5;

	}

	for ( let i = SIZE - 1; i > 0; i -- ) {

		const j = Math.floor( random() * ( i + 1 ) ), t = order[ i ];
		order[ i ] = order[ j ];
		order[ j ] = t;

	}

	// Value in about -1..1. Its gradient is left in dx, dy and dz.
	let dx = 0, dy = 0, dz = 0;
	function noise( x, y, z ) {

		const i = Math.floor( x ), j = Math.floor( y ), k = Math.floor( z );
		x -= i; y -= j; z -= k;
		const a = order[ i & MASK ], b = order[ i + 1 & MASK ], k1 = k + 1;
		const aa = order[ a + j & MASK ], ab = order[ a + j + 1 & MASK ], ba = order[ b + j & MASK ], bb = order[ b + j + 1 & MASK ];
		const g0 = order[ aa + k & MASK ], g1 = order[ ba + k & MASK ], g2 = order[ ab + k & MASK ], g3 = order[ bb + k & MASK ];
		const g4 = order[ aa + k1 & MASK ], g5 = order[ ba + k1 & MASK ], g6 = order[ ab + k1 & MASK ], g7 = order[ bb + k1 & MASK ];
		const u = x * x * x * ( x * ( x * 6 - 15 ) + 10 ), v = y * y * y * ( y * ( y * 6 - 15 ) + 10 ), w = z * z * z * ( z * ( z * 6 - 15 ) + 10 );
		const x1 = x - 1, y1 = y - 1, z1 = z - 1;
		const n0 = gx[ g0 ] * x + gy[ g0 ] * y + gz[ g0 ] * z, n1 = gx[ g1 ] * x1 + gy[ g1 ] * y + gz[ g1 ] * z;
		const n2 = gx[ g2 ] * x + gy[ g2 ] * y1 + gz[ g2 ] * z, n3 = gx[ g3 ] * x1 + gy[ g3 ] * y1 + gz[ g3 ] * z;
		const n4 = gx[ g4 ] * x + gy[ g4 ] * y + gz[ g4 ] * z1, n5 = gx[ g5 ] * x1 + gy[ g5 ] * y + gz[ g5 ] * z1;
		const n6 = gx[ g6 ] * x + gy[ g6 ] * y1 + gz[ g6 ] * z1, n7 = gx[ g7 ] * x1 + gy[ g7 ] * y1 + gz[ g7 ] * z1;
		const uv = u * v, vw = v * w, wu = w * u, all = uv * w;
		const w0 = 1 - u - v - w + uv + vw + wu - all, w1 = u - uv - wu + all, w2 = v - uv - vw + all, w3 = uv - all;
		const w4 = w - vw - wu + all, w5 = wu - all, w6 = vw - all;
		const ku = n1 - n0, kv = n2 - n0, kw = n4 - n0, kuv = n0 - n1 - n2 + n3, kvw = n0 - n2 - n4 + n6, kwu = n0 - n1 - n4 + n5;
		const kall = n1 + n2 - n0 - n3 + n4 - n5 - n6 + n7;
		dx = w0 * gx[ g0 ] + w1 * gx[ g1 ] + w2 * gx[ g2 ] + w3 * gx[ g3 ] + w4 * gx[ g4 ] + w5 * gx[ g5 ] + w6 * gx[ g6 ] + all * gx[ g7 ] +
			30 * x * x * x1 * x1 * ( ku + v * kuv + w * kwu + vw * kall );
		dy = w0 * gy[ g0 ] + w1 * gy[ g1 ] + w2 * gy[ g2 ] + w3 * gy[ g3 ] + w4 * gy[ g4 ] + w5 * gy[ g5 ] + w6 * gy[ g6 ] + all * gy[ g7 ] +
			30 * y * y * y1 * y1 * ( kv + u * kuv + w * kvw + wu * kall );
		dz = w0 * gz[ g0 ] + w1 * gz[ g1 ] + w2 * gz[ g2 ] + w3 * gz[ g3 ] + w4 * gz[ g4 ] + w5 * gz[ g5 ] + w6 * gz[ g6 ] + all * gz[ g7 ] +
			30 * z * z * z1 * z1 * ( kw + u * kwu + v * kvw + uv * kall );
		return n0 + u * ku + v * kv + w * kw + uv * kuv + vw * kvw + wu * kwu + all * kall;

	}

	// Turn every band about its own axis, so no two lattices line up.
	const turns = BANDS.map( () => {

		const z = random() * 2 - 1, a = random() * Math.PI * 2, r = Math.sqrt( 1 - z * z );
		const x = r * Math.cos( a ), y = r * Math.sin( a ), b = random() * Math.PI * 2, c = Math.cos( b ), s = Math.sin( b ), t = 1 - c;
		return Float64Array.of( t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c );

	} );

	// Mountains stand taller where gravity is weak.
	const scale = Math.max( 0.75, Math.min( 1.45, gravity ** - 0.35 ) ) * ( icy ? 0.6 : lava ? 0.75 : 1 );
	const first = Math.max( 0, BANDS.findIndex( band => band[ 0 ] <= finest ) );
	// Period, both heights, then the turn scaled to that period, flat in one
	// array. This is read for every sample of every band.
	const table = new Float64Array( BANDS.length * 12 );
	BANDS.forEach( ( [ period, peak, plain ], o ) => table.set( [ period, peak, plain * scale, ...turns[ o ].map( v => v / period ) ], o * 12 ) );

	// At most one crater, or one volcano, in each cell and size. Each is moved
	// up or down to the surface and fits inside its own cell, so a place never
	// has to look at its neighbours. Airless ground has been hit at every size.
	const bowls = surface === 'rock' ? [ 24000, 11000, 5200, 2400, 1150, 540, 260 ] : cratered ? [ 24000, 5200, 1150, 260 ] : lava ? [ 42000, 7600 ] : [];
	const brim = lava ? 1 : 1.6;
	function craters( x, y, z, limit ) {

		const size = bowls.length ? Math.sqrt( x * x + y * y + z * z ) : 0;
		let h = 0;
		for ( let o = 0; o < bowls.length; o ++ ) {

			const cell = bowls[ o ];
			if ( cell * 0.2 < limit ) break;
			const m = turns[ o ];
			const px = ( m[ 0 ] * x + m[ 1 ] * y + m[ 2 ] * z ) / cell, py = ( m[ 3 ] * x + m[ 4 ] * y + m[ 5 ] * z ) / cell, pz = ( m[ 6 ] * x + m[ 7 ] * y + m[ 8 ] * z ) / cell;
			const i = Math.floor( px ), j = Math.floor( py ), k = Math.floor( pz );
			const pick = order[ order[ order[ i + o * 97 & MASK ] + j & MASK ] + k & MASK ];
			if ( pick > 900 ) continue;
			const r = 0.055 + 0.135 * ( pick / 900 ) ** 2;
			const a = i + 0.5 + gx[ pick ] * 0.09, b = j + 0.5 + gy[ pick ] * 0.09, c = k + 0.5 + gz[ pick ] * 0.09;
			const from = Math.sqrt( a * a + b * b + c * c ), here = size / cell;
			if ( Math.abs( from - here ) > 0.365 - brim * r ) continue;
			const s = here / from;
			const q = Math.sqrt( ( px - a * s ) ** 2 + ( py - b * s ) ** 2 + ( pz - c * s ) ** 2 ) / r;
			if ( q >= brim ) continue;
			const width = 2 * r * cell;
			if ( lava ) {

				// A broad shield of old flows, steeper near a collapsed summit.
				h += 0.085 * width * ( ( 1 - q ) ** 1.5 - 0.5 * smooth( 0.17 - q, 0, 0.05 ) );
				continue;

			}

			const deep = Math.min( 0.17 * width, 260 * ( width / 1000 ) ** 0.42 ) * ( 0.35 + 0.65 * ( order[ pick ] / SIZE ) ) * cratered;
			const bowl = q < 1 ? deep * ( Math.min( 1, q * q * 1.25 ) - 1 ) : 0;
			h += bowl + deep * 0.24 * ( 1 - smooth( Math.abs( q - 1 ), 0, 0.6 ) );

		}

		return h;

	}

	// Long cracks around a frozen planet, as on Europa. Each set circles its
	// own axis. Tides work them open, and slush freezes into a pair of ridges.
	function crack( x, y, z, o, spacing, width, height, bend ) {

		const m = turns[ o ];
		const s = ( m[ 0 ] * x + m[ 1 ] * y + m[ 2 ] * z + bend * spacing ) / spacing;
		const near = Math.round( s );
		const a = Math.abs( s - near ) * spacing / width;
		if ( a > 2.6 ) return 0;
		// Some cracks never opened.
		const share = order[ near + o * 211 & MASK ] / SIZE;
		return share < 0.3 ? 0 : height * share * ( Math.exp( - a * a ) - 1.35 * Math.exp( - a * a * 9 ) );

	}

	// rough: 0 on plains to 1 in the mountains. sand: share of loose cover.
	// melt: share of molten rock.
	const traits = { rough: 0, sand: 0, melt: 0 };

	function raise( x, y, z, mapped, limit = 0, melt = 0 ) {

		const sea = wet && mapped <= 0;
		// The map says where ranges may stand. Slow noise breaks up its large
		// texels, so highlands keep a few plateaus and lowlands a few hills.
		const region = noise( x / 410000 + 7.3, y / 410000, z / 410000 );
		const level = ( mapped - low ) / span + 0.45 * region;
		const rough = traits.rough = sea ? 0.12 : smooth( level, - 0.15, 0.85 );
		let sand = 0, shelf = 0;
		if ( sandy ) {

			// Sand gathers in the basins. Elsewhere the wind strips it away
			// and leaves mesas standing.
			const wind = noise( x / 74000, y / 74000 + 3.1, z / 74000 );
			sand = ( 1 - smooth( level, 0.3, 0.75 ) ) * smooth( wind, - 0.22, 0.16 );
			shelf = ( 1 - sand ) * 0.85 * ( 1 - smooth( wind, - 0.05, 0.3 ) );

		} else if ( surface === 'rock' ) shelf = 0.35 * smooth( region, 0, 0.4 );
		else if ( lava ) shelf = 0.7;

		traits.sand = sand;
		traits.melt = melt;
		let h = 0, sx = 0, sy = 0, sz = 0;
		const lift = scale * rough, calm = 1 - 0.75 * sand;
		for ( let o = first, t = first * 12; o < BANDS.length; o ++, t += 12 ) {

			const period = table[ t ];
			if ( sea && period > 9000 ) continue;
			if ( period < limit ) break;
			const m0 = table[ t + 3 ], m1 = table[ t + 4 ], m2 = table[ t + 5 ], m3 = table[ t + 6 ], m4 = table[ t + 7 ], m5 = table[ t + 8 ];
			const m6 = table[ t + 9 ], m7 = table[ t + 10 ], m8 = table[ t + 11 ];
			const v = noise( m0 * x + m1 * y + m2 * z, m3 * x + m4 * y + m5 * z, m6 * x + m7 * y + m8 * z );
			const damp = 1 / ( 1 + 0.9 * ( sx * sx + sy * sy + sz * sz ) );
			// Detail grows with height, as water smooths the valley floors.
			const big = lift === 0 ? 0 : table[ t + 1 ] * lift * ( 0.4 + 0.85 * smooth( h, - 600, 900 ) ) * damp;
			const small = table[ t + 2 ] * damp * calm;
			let slope;
			if ( period > FOLDED ) {

				// Round the crest a little, or its slope would flip at once.
				const crest = Math.sqrt( v * v + 0.0016 );
				h += big * ( 0.5 - crest * 2.2 ) + small * v;
				slope = small - big * 2.2 * v / crest;

			} else {

				slope = big + small;
				h += slope * v;

			}

			sx += slope * ( m0 * dx + m3 * dy + m6 * dz );
			sy += slope * ( m1 * dx + m4 * dy + m7 * dz );
			sz += slope * ( m2 * dx + m5 * dy + m8 * dz );
			if ( o === 8 && shelf > 0.02 ) {

				// Hard beds stand out as cliffs with a ledge above each one. On
				// lava worlds each step is the front of a flow.
				const bed = lava ? 42 : 200 + 90 * region, rise = ( mapped + h ) / bed + 0.25 * v, ledge = Math.floor( rise );
				h += shelf * ( ledge + smooth( rise - ledge, 0.36, 0.64 ) - rise ) * bed;

			}

		}

		if ( bowls.length ) h += craters( x, y, z, limit );

		if ( sand > 0.01 ) {

			// Crests run across the wind, which blows along the latitudes.
			if ( limit < 600 ) {

				const bend = noise( x / 2900, y / 5800, z / 2900 );
				const a = 1 - Math.min( 1, Math.abs( noise( x / 1250 + bend * 0.8, y / 3400, z / 1250 ) ) * 2.3 );
				h += sand * a * a * 74;
				if ( limit < 130 ) {

					const b = 1 - Math.min( 1, Math.abs( noise( x / 260, y / 560 + bend, z / 260 ) ) * 2.1 );
					h += sand * b * b * 11 * ( 1 - 0.6 * a );

				}

			}

		}

		if ( icy && limit < 2000 ) {

			const bend = noise( x / 91000, y / 91000 + 5, z / 91000 );
			h += crack( x, y, z, 0, 34000, 520, 125, bend * 1.6 ) + crack( x, y, z, 1, 21000, 300, 70, bend * - 2.1 );
			if ( limit < 300 ) h += crack( x, y, z, 2, 4300, 70, 17, bend * 5 ) + crack( x, y, z, 3, 3100, 46, 11, bend * 7 + 0.3 );

		}

		if ( melt > 0 ) h *= 1 - 0.9 * smooth( melt, 0.25, 0.75 );
		// The coast belongs to the map. Relief eases off towards it, and can
		// never lift the sea floor into the air or sink an island.
		const size = Math.abs( mapped );
		if ( size === 0 ) return 0;
		const inward = h * mapped < 0;
		return mapped + h * size / ( size + ( inward ? 1 : 0.3 ) * Math.abs( h ) );

	}

	return { noise, raise, traits };

}
