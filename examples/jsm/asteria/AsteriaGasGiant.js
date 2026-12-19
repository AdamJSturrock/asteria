// Gas giants, ice giants and their rings.
//
// A seed and a temperature decide the winds, the cloud colours and the storms.
// The colour of one point is found by walking backwards through the wind to
// where that air came from, so belts shear, curl and fold around the storms.
// This file is plain arithmetic and runs anywhere. AsteriaCloudTops repeats
// the same steps on the GPU and draws them.
const { PI, abs, asin, atan2, cos, exp, floor, hypot, imul, max, min, sign, sin, sqrt } = Math;

/** Latitude rows in the tables, and the most storms one planet can carry. */
export const LANES = 1024, STORMS = 48, WAVES = 8;

const clamp = ( x, a = 0, b = 1 ) => min( b, max( a, x ) );
const mix = ( a, b, t ) => a + ( b - a ) * t;
const smooth = ( x, a, b ) => {

	const t = clamp( ( x - a ) / ( b - a ) );
	return t * t * ( 3 - 2 * t );

};

const DEG = PI / 180;

function stream( seed ) {

	let state = seed >>> 0;
	return () => {

		state = ( state + 0x9e3779b9 ) >>> 0;
		let x = imul( state ^ ( state >>> 16 ), 0x7feb352d );
		x = imul( x ^ ( x >>> 15 ), 0x846ca68b );
		return ( ( x ^ ( x >>> 16 ) ) >>> 0 ) / 4294967296;

	};

}

// Work in linear light. Screens apply the sRGB curve at the end.
const linear = c => c <= 0.04045 ? c / 12.92 : ( ( c + 0.055 ) / 1.055 ) ** 2.4;
const rgb = hex => [ hex >> 16, hex >> 8 & 255, hex & 255 ].map( c => linear( c / 255 ) );
const blend = ( a, b, t ) => a.map( ( c, i ) => mix( c, b[ i ], t ) );
const hexOf = c => c.reduce( ( n, v ) => n << 8 | Math.round( 255 * clamp( v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055 ) ), 0 );
const luma = c => 0.2126 * c[ 0 ] + 0.7152 * c[ 1 ] + 0.0722 * c[ 2 ];

// Gradient noise on an integer lattice. The shader runs the same steps on the
// same 32-bit integers, so both halves agree on where every eddy is.
const corner = ( h, x, y, z ) => ( ( h & 1023 ) / 511.5 - 1 ) * x + ( ( h >>> 10 & 1023 ) / 511.5 - 1 ) * y + ( ( h >>> 20 & 1023 ) / 511.5 - 1 ) * z;
function hash( x, y, z, seed ) {

	let h = imul( x, 0x8da6b343 ) ^ imul( y, 0xd8163841 ) ^ imul( z, 0xcb1ab31f ) ^ seed;
	h = imul( h ^ ( h >>> 15 ), 0x2c1b3c6d );
	h = imul( h ^ ( h >>> 12 ), 0x297a2d39 );
	return ( h ^ ( h >>> 15 ) ) >>> 0;

}

export function turbulence( x, y, z, seed ) {

	const i = floor( x ), j = floor( y ), k = floor( z );
	x -= i; y -= j; z -= k;
	const u = x * x * x * ( x * ( x * 6 - 15 ) + 10 ), v = y * y * y * ( y * ( y * 6 - 15 ) + 10 ), w = z * z * z * ( z * ( z * 6 - 15 ) + 10 );
	const a = mix( corner( hash( i, j, k, seed ), x, y, z ), corner( hash( i + 1, j, k, seed ), x - 1, y, z ), u );
	const b = mix( corner( hash( i, j + 1, k, seed ), x, y - 1, z ), corner( hash( i + 1, j + 1, k, seed ), x - 1, y - 1, z ), u );
	const c = mix( corner( hash( i, j, k + 1, seed ), x, y, z - 1 ), corner( hash( i + 1, j, k + 1, seed ), x - 1, y, z - 1 ), u );
	const d = mix( corner( hash( i, j + 1, k + 1, seed ), x, y - 1, z - 1 ), corner( hash( i + 1, j + 1, k + 1, seed ), x - 1, y - 1, z - 1 ), u );
	return mix( mix( a, b, v ), mix( c, d, v ), w ) * 1.35;

}

// What each kind of giant is made to look like. Sudarsky's five classes of
// giant follow from which vapour condenses into cloud at that temperature:
// ammonia, then water, then nothing, then sodium and potassium, then rock.
const looks = {
	// Cream zones over rust and umber belts, as on Jupiter.
	jovian: { zones: [ 0xefe6d5, 0xe6d6ba, 0xdcc9ad ], belts: [ 0x9d6142, 0x7f4a34, 0xb08462 ], pole: 0x80828a, spot: 0xb8492c, streak: 0xfffaf0, deep: 0x5b6a80, haze: 0xd9c8ac, contrast: 1, swirl: 1, veil: 0.08, bands: 15 },
	// A thick amber haze hides most of the banding, as on Saturn.
	amber: { zones: [ 0xf0dfb4, 0xe7cf9b, 0xdec592 ], belts: [ 0xcda873, 0xbb935f, 0xd4b581 ], pole: 0xa9a78c, spot: 0xf3e7c9, streak: 0xfff4d9, deep: 0x94a09a, haze: 0xeacb8c, contrast: 0.62, swirl: 0.45, veil: 0.3, bands: 19 },
	// Phosphorus and sulfur compounds tint the belts plum and rose.
	rose: { zones: [ 0xe9dcd8, 0xdcc5c3, 0xcfb0b4 ], belts: [ 0x8d5a66, 0x6f4558, 0xa87f7d ], pole: 0x7c7488, spot: 0xdcb9a0, streak: 0xfdf3ee, deep: 0x5b5a7c, haze: 0xd8bcb8, contrast: 0.92, swirl: 0.85, veil: 0.12, bands: 14 },
	// Carbon soot darkens the belts.
	umber: { zones: [ 0xd9b98e, 0xc99a66, 0xe3cfae ], belts: [ 0x5a3524, 0x41281f, 0x84502f ], pole: 0x5b5049, spot: 0xe0a26a, streak: 0xf6e3c4, deep: 0x3c4552, haze: 0xb98a5c, contrast: 1.05, swirl: 1.1, veil: 0.07, bands: 13 },
	// Water clouds are white. Clear air between them is blue.
	water: { zones: [ 0xf0f2f2, 0xdfe6ea, 0xe9e4da ], belts: [ 0x6d8ba6, 0x4e6d8d, 0x92a3ab ], pole: 0x8fa3b4, spot: 0xc9a98c, streak: 0xffffff, deep: 0x32557c, haze: 0xbcd3e6, contrast: 0.95, swirl: 1.1, veil: 0.1, bands: 12 },
	// Too warm for water to condense. Clear gas scatters deep blue.
	azure: { zones: [ 0x6493c8, 0x5482b8, 0x78a8ce ], belts: [ 0x34609c, 0x2a5088, 0x4474aa ], pole: 0x3a5f98, spot: 0x8fb7d0, streak: 0xb9d8e8, deep: 0x142a55, haze: 0x6ea5e6, contrast: 0.6, swirl: 0.7, veil: 0.1, bands: 11 },
	// Sodium and potassium vapour soak up almost all visible light.
	alkali: { zones: [ 0x3c3336, 0x4a3c3a, 0x2f2a31 ], belts: [ 0x1d181c, 0x151318, 0x2a2022 ], pole: 0x1d1b25, spot: 0x6a4a3c, streak: 0x7c6459, deep: 0x100e14, haze: 0x6b4f5e, contrast: 0.85, swirl: 1, veil: 0.05, bands: 7 },
	// Clouds of molten glass and iron, lit from below.
	inferno: { zones: [ 0xa07a60, 0x8a6552, 0xb78f70 ], belts: [ 0x5c3a2e, 0x472b25, 0x74493a ], pole: 0x4d3530, spot: 0xd08a58, streak: 0xd9b491, deep: 0x2d1c1a, haze: 0xe08a52, contrast: 0.9, swirl: 1.2, veil: 0.1, bands: 6 },
	// Methane over a pale haze, nearly without features, as on Uranus.
	pale: { zones: [ 0xb4e4e6, 0xa6dde2, 0xbfe9e8 ], belts: [ 0x92d1da, 0x86c8d4, 0x9fd8dd ], pole: 0xcdefec, spot: 0x6fb2c6, streak: 0xeafcfb, deep: 0x6db6c8, haze: 0xbdeef0, contrast: 0.34, swirl: 0.16, veil: 0.34, bands: 6 },
	// More methane and a thinner haze, as on Neptune.
	blue: { zones: [ 0x7cabe2, 0x6a99d8, 0x8ebdea ], belts: [ 0x4e7fc9, 0x4270ba, 0x6190d2 ], pole: 0x4f78bd, spot: 0x2c4c99, streak: 0xeef6ff, deep: 0x2d4f9e, haze: 0x7fb4f5, contrast: 0.52, swirl: 0.5, veil: 0.12, bands: 8 },
	// Ammonia takes the edge off the blue. Between the two.
	teal: { zones: [ 0xa0d9d8, 0x8fced2, 0xb2e3dd ], belts: [ 0x6cb4c0, 0x5ea3b4, 0x82c3c6 ], pole: 0x76b3c0, spot: 0x2d6d84, streak: 0xf0fffb, deep: 0x2f6f86, haze: 0x9fe6df, contrast: 0.5, swirl: 0.42, veil: 0.18, bands: 8 },
	// A small giant under a deep photochemical haze.
	veiled: { zones: [ 0xd3cbd3, 0xc6bccb, 0xd9d2cf ], belts: [ 0xa99fb3, 0x9a93ab, 0xb9aeb6 ], pole: 0xb0a9bd, spot: 0x8d86a4, streak: 0xf4effa, deep: 0x8b86a6, haze: 0xd8cbe6, contrast: 0.42, swirl: 0.5, veil: 0.42, bands: 6 },
	// Warmer still, the haze turns to brown smog.
	smog: { zones: [ 0xc49a68, 0xb4854f, 0xd0ac7c ], belts: [ 0x8c5f38, 0x7a5030, 0x9d6f45 ], pole: 0x80603f, spot: 0x6a4126, streak: 0xe8cfa4, deep: 0x5c4030, haze: 0xd89f5c, contrast: 0.5, swirl: 0.6, veil: 0.36, bands: 7 }
};

/** Which look a planet gets. Only its air, heat, size and seed decide. */
export function lookOf( planet ) {

	const named = { Jupiter: 'jovian', Saturn: 'amber', Uranus: 'pale', Neptune: 'blue' }[ planet.name ];
	if ( named || planet.look ) return named ?? planet.look;
	const share = name => planet.air?.mix.find( g => g.name === name )?.share ?? 0;
	const { temperature, radius } = planet;
	const roll = stream( planet.seed ^ 0x51ab7e09 )();
	if ( planet.surface === 'gas' ) {

		if ( temperature > 1000 ) return 'inferno';
		if ( temperature > 680 ) return 'alkali';
		if ( temperature > 300 ) return 'azure';
		if ( temperature > 165 ) return roll < 0.72 ? 'water' : 'rose';
		// Cold giants keep the hue their address already had.
		const hue = parseInt( planet.color.slice( 1 ), 16 );
		if ( hue === 0xc9a7b5 ) return roll < 0.7 ? 'rose' : 'jovian';
		if ( hue === 0xedcf93 ) return roll < 0.66 ? 'amber' : 'jovian';
		return roll < 0.5 ? 'jovian' : roll < 0.86 ? 'umber' : 'amber';

	}

	if ( temperature > 1000 ) return 'inferno';
	if ( temperature > 720 ) return 'alkali';
	const small = radius < 3.3;
	if ( small && temperature > 380 ) return 'smog';
	if ( small && temperature > 190 ) return roll < 0.68 ? 'veiled' : 'teal';
	if ( temperature > 380 ) return 'azure';
	if ( temperature > 190 ) return roll < 0.5 ? 'water' : 'teal';
	// Methane swallows red light. The more there is, the deeper the blue.
	const methane = share( 'CH₄' ) + 0.01 * ( roll - 0.5 );
	return methane > 0.032 ? 'blue' : methane > 0.0235 ? 'teal' : 'pale';

}

const solar = planet => [ 'Jupiter', 'Saturn', 'Uranus', 'Neptune' ].includes( planet.name );

/**
 * Choose the look once and give the planet the colour it will be seen in, for
 * the lists, the charts and the point of light it shrinks to. Its sky takes
 * the same colours, so a pilot sinks into the clouds seen from orbit.
 */
export function dressGiant( planet ) {

	const name = lookOf( planet ), { zones, belts, streak, deep, haze } = looks[ name ];
	const sky = { zenith: hexOf( blend( rgb( deep ), rgb( haze ), 0.3 ) ), horizon: hexOf( blend( rgb( zones[ 0 ] ), rgb( haze ), 0.5 ) ), rim: haze };
	if ( solar( planet ) ) return { ...planet, look: name, sky };
	const mean = blend( rgb( zones[ 1 ] ), rgb( belts[ 0 ] ), 0.38 );
	// A planet as black as coal still has to show up in a list.
	const color = blend( mean, rgb( streak ), 0.35 * ( 1 - smooth( luma( mean ), 0.02, 0.2 ) ) );
	return { ...planet, look: name, sky, hue: planet.color, color: '#' + hexOf( color ).toString( 16 ).padStart( 6, '0' ) };

}

// Alternating belts and zones, narrower toward the poles. Winds blow east on
// the equatorward side of a belt and west on its poleward side.
function bandsOf( planet, look, random ) {

	const { zones, belts } = look;
	const pick = list => rgb( list[ floor( random() * random() * list.length * 0.999 ) ] );
	// Few bands are pure cream or pure rust. Most fall somewhere between.
	const belted = () => blend( pick( belts ), pick( zones ), 0.62 * random() ** 1.7 );
	const zoned = () => blend( pick( zones ), pick( belts ), 0.5 * random() ** 2.4 );
	if ( planet.name === 'Jupiter' ) {

		// South to north in degrees, with the names observers use.
		const zone = ( to, hex, act = 0.3 ) => ( { to, belt: false, color: rgb( hex ), act } );
		const belt = ( to, hex, act = 0.9 ) => ( { to, belt: true, color: rgb( hex ), act } );
		return [
			belt( - 57, 0x7f8087, 1 ), zone( - 53, 0xa39c92, 0.8 ), belt( - 47, 0x8c8078, 0.9 ), zone( - 42.5, 0xc2b3a0, 0.5 ), belt( - 37, 0xa48c77, 0.8 ),
			zone( - 32.5, 0xd6c7b0, 0.55 ), belt( - 28, 0xa98466, 0.8 ), zone( - 19.5, 0xeee5d4, 0.22 ), belt( - 14.5, 0xa8704f, 0.95 ), zone( - 12.5, 0xc6a182, 0.8 ), belt( - 7, 0x9c6347, 1.05 ),
			zone( 7, 0xeee3cd, 0.36 ), belt( 17.5, 0x93573b, 1.1 ), zone( 23, 0xe3d6bf, 0.3 ), belt( 28, 0xb58058, 0.7 ), zone( 34, 0xddceb6, 0.35 ),
			belt( 38, 0xa58f7c, 0.8 ), zone( 43, 0xc3b5a2, 0.55 ), belt( 48, 0x978a80, 0.9 ), zone( 53, 0xaba398, 0.8 ), belt( 90, 0x7d7f86, 1 )
		];

	}

	const list = [];
	const count = look.bands * ( planet.name === 'Saturn' ? 1.1 : 0.62 + 0.85 * random() );
	// The equatorial zone is the widest. Some planets have a dark equator.
	const wide = ( 5 + 9 * random() ) * ( 15 / count ) ** 0.6;
	const dark = planet.name !== 'Saturn' && random() < 0.3;
	for ( const side of [ - 1, 1 ] ) {

		let lat = side < 0 ? wide * ( 0.75 + 0.4 * random() ) : wide, belt = ! dark;
		const half = [];
		while ( lat < 90 ) {

			const size = 190 / count * ( 0.45 + 1.05 * random() ) * ( belt ? 1 : 0.82 ) * mix( 1, 0.74, lat / 90 );
			const edge = lat + size > 74 ? 90 : lat + size;
			half.push( { from: lat, to: edge, belt, color: belt ? belted() : zoned(), act: ( belt ? 0.55 + 0.6 * random() : 0.18 + 0.3 * random() ) } );
			lat = edge;
			belt = ! belt;

		}

		if ( side < 0 ) list.push( ...half.reverse().map( b => ( { ...b, to: - b.from } ) ) );
		else {

			list.push( { to: wide, belt: dark, color: dark ? belted() : rgb( zones[ 0 ] ), act: dark ? 0.7 : 0.3 } );
			list.push( ...half );

		}

	}

	return list.map( b => ( { to: b.to, belt: b.belt, color: b.color, act: b.act } ) );

}

// A storm is an ellipse of air turning as one, with its own colour. Positive
// spin runs counter-clockwise seen from above.
function stormsOf( planet, look, bands, random, name ) {

	const list = [];
	const add = ( lat, lon, a, b, turns, hex, options = {} ) => list.push( {
		lat: lat * DEG, lon: lon * DEG, a: a * DEG, b: b * DEG, spin: turns * 2 * PI, color: rgb( hex ), tint: 0.85, collar: 0.35, wake: 0, arms: 0.4, ...options
	} );
	// Anticyclones turn against the planet and are the long-lived ones.
	const anti = lat => lat > 0 ? - 1 : 1;
	if ( planet.name === 'Jupiter' ) {

		add( - 22.5, 62, 8.4, 5.3, 1.35, 0xb9502f, { tint: 0.95, collar: 0.62, wake: 1, arms: 0.55 } );
		add( - 33.5, 84, 3.1, 2.2, 1.1, 0xd9a07a, { tint: 0.8, collar: 0.6 } );
		for ( let i = 0; i < 8; i ++ ) add( - 40.6 + 0.7 * random(), 110 + 27 * i + 11 * random(), 1.9 + 0.7 * random(), 1.35 + 0.4 * random(), 1, 0xf8f4ec, { tint: 0.95, collar: - 0.15 } );
		for ( let i = 0; i < 4; i ++ ) add( 15.6 + 0.8 * random(), 20 + 84 * i + 34 * random(), 2.6 + 1.6 * random(), 0.95 + 0.25 * random(), - 0.6, 0x5c2d1f, { tint: 0.85, collar: 0 } );
		for ( let i = 0; i < 5; i ++ ) add( 41 + 1.5 * random(), 360 * random(), 1.5 + 0.7 * random(), 1.2, - 0.9, 0xf2ece2, { tint: 0.85, collar: 0 } );

	} else if ( planet.name === 'Saturn' ) {

		for ( let i = 0; i < 4; i ++ ) add( [ - 41, 38, 35, - 35 ][ i ], 360 * random(), 1.5 + random(), 0.9, anti( i % 2 ? 1 : - 1 ), 0xf6ead0, { tint: 0.5, collar: 0.1 } );

	} else if ( planet.name === 'Uranus' ) {

		add( 34, 70, 2.4, 1.5, - 0.6, 0xf2fffd, { tint: 0.4, collar: 0.2 } );

	} else if ( planet.name === 'Neptune' ) {

		add( - 20, 50, 13, 6.2, 1, 0x274a96, { tint: 0.78, collar: 0.1, arms: 0.3, bright: 1 } );
		add( - 54, 105, 4.4, 2.6, 0.9, 0x2c509c, { tint: 0.7, collar: 0.1, bright: 0.8 } );
		add( - 42, 25, 3.4, 1.4, 0.3, 0xf4fbff, { tint: 0.9, collar: 0, arms: 0.9 } );

	} else {

		const ice = [ 'pale', 'blue', 'teal', 'veiled', 'smog' ].includes( name );
		const calm = look.swirl;
		const zones = [];
		for ( let i = 1; i < bands.length; i ++ ) zones.push( { low: bands[ i - 1 ].to, high: bands[ i ].to, belt: bands[ i ].belt } );
		const lanes = zones.filter( z => abs( z.low + z.high ) < 106 && abs( z.low + z.high ) > 14 );
		const great = random() < ( ice ? 0.55 : 0.78 ) ? 1 + ( random() < 0.24 ? 1 : 0 ) : 0;
		// Great storms sit in the widest lanes and take their width.
		const roomy = lanes.slice().sort( ( p, q ) => ( q.high - q.low ) * ( q.belt ? 0.8 : 1 ) - ( p.high - p.low ) * ( p.belt ? 0.8 : 1 ) );
		for ( let i = 0; i < great && roomy.length; i ++ ) {

			const lane = roomy.splice( floor( random() * min( 4, roomy.length ) ), 1 )[ 0 ];
			const lat = ( lane.low + lane.high ) / 2, b = clamp( ( lane.high - lane.low ) * ( 0.42 + 0.2 * random() ), 2.2, 8.5 );
			const bright = ! ice && random() < 0.4;
			add( lat, 360 * random(), b * ( 1.35 + 0.9 * random() ), b, anti( lat ) * ( 1 + 0.6 * random() ), bright ? look.streak : look.spot, {
				tint: 0.6 + 0.35 * random(), collar: bright ? - 0.2 : ( ice ? 0.1 : 0.3 ) + ( ice ? 0.2 : 0.4 ) * random(), wake: ice ? 0 : 1, bright: ice ? 0.4 + 0.6 * random() : 0, arms: 0.5
			} );

		}

		const small = ice ? 1 + floor( 4 * random() * calm ) : floor( ( 5 + 11 * random() ) * calm );
		// Like-sized ovals often share one lane, a string of pearls.
		const string = lanes.length ? lanes[ floor( random() * lanes.length ) ] : null;
		for ( let i = 0; i < small && lanes.length; i ++ ) {

			const lane = random() < 0.55 ? string : lanes[ floor( random() * lanes.length ) ];
			const width = lane.high - lane.low, lat = mix( lane.low, lane.high, 0.36 + 0.28 * random() );
			const b = clamp( width * ( 0.12 + 0.2 * random() ), 0.8, 2.6 );
			const dark = lane.belt && random() < 0.5;
			const color = dark ? look.belts[ 1 ] : random() < 0.75 ? look.streak : look.spot;
			add( lat, 360 * random(), b * ( 1.2 + 0.9 * random() ), b, anti( lat ) * ( dark ? - 0.6 : 1 ), color, { tint: 0.55 + 0.35 * random(), collar: dark ? 0 : 0.2 * random(), bright: ice && random() < 0.5 ? 0.7 : 0 } );

		}

	}

	return list;

}

// A ring of cyclones around each pole, or a standing wave with straight sides.
function polesOf( planet, look, random, storms ) {

	const poles = [];
	for ( const side of [ - 1, 1 ] ) {

		const roll = random(), phase = 2 * PI * random(), count = 4 + floor( 5 * random() );
		const pole = { side, sides: 0, lat: 77 * DEG, amount: 0, phase };
		if ( planet.name === 'Saturn' ) {

			if ( side > 0 ) Object.assign( pole, { sides: 6, lat: 75.5 * DEG } );
			storms.push( { lat: side * 89.9 * DEG, lon: 0, a: 4 * DEG, b: 4 * DEG, spin: side * 2 * PI, color: rgb( 0x8b7145 ), tint: 0.7, collar: 0.15, wake: 0, arms: 0.2 } );

		} else if ( planet.name === 'Jupiter' || look.swirl > 0.8 && roll < 0.5 ) {

			const n = planet.name === 'Jupiter' ? side > 0 ? 8 : 5 : count;
			const size = min( 2.9, 17 / n ) * DEG;
			for ( let i = 0; i <= n; i ++ ) storms.push( {
				lat: side * ( i === n ? 89.9 : 82.4 ) * DEG, lon: phase + 2 * PI * i / n + 0.12 * ( random() - 0.5 ), a: size, b: size,
				spin: side * 5.4, color: blend( rgb( look.pole ), rgb( look.streak ), 0.25 ), tint: 0.35, collar: - 0.32, wake: 0, arms: 1
			} );

		} else if ( roll < 0.74 ) {

			Object.assign( pole, { sides: 5 + floor( 4 * random() ), lat: ( 70 + 8 * random() ) * DEG } );
			storms.push( { lat: side * 89.9 * DEG, lon: 0, a: 4.5 * DEG, b: 4.5 * DEG, spin: side * 7, color: rgb( look.deep ), tint: 0.5, collar: 0.2, wake: 0, arms: 0.4 } );

		}

		// The size of wave that draws straight sides instead of a star.
		if ( pole.sides ) pole.amount = 0.62 * ( PI / 2 - pole.lat ) * ( 1 / cos( PI / pole.sides ) - 1 );
		poles.push( pole );

	}

	return poles;

}

/**
 * Everything that makes one giant itself, as plain numbers: the same planet
 * always gets the same profile, and no two seeds share one.
 */
export function giantProfile( planet ) {

	const random = stream( planet.seed ^ 0x3c6ef372 );
	const name = lookOf( planet );
	const look = { ...looks[ name ] };
	// Two giants of one kind still differ in depth of colour and in weather.
	if ( ! solar( planet ) ) {

		look.contrast *= 0.5 + 0.75 * random();
		look.swirl *= 0.7 + 0.65 * random();
		look.veil *= 0.6 + 0.9 * random();
		const tint = rgb( parseInt( ( planet.hue ?? planet.color ).slice( 1 ), 16 ) ), drift = 0.22 * random();
		const other = looks[ { jovian: 'umber', umber: 'rose', rose: 'amber' }[ name ] ?? name ];
		const shift = hex => {

			const c = rgb( hex ), l = luma( c ) / max( 0.02, luma( tint ) );
			return blend( c, tint.map( v => v * l ), drift );

		};

		const turn = random() * 0.35;
		look.zones = look.zones.map( ( c, i ) => hexOf( blend( shift( c ), rgb( other.zones[ i ] ), turn ) ) );
		look.belts = look.belts.map( ( c, i ) => hexOf( blend( shift( c ), rgb( other.belts[ i ] ), turn ) ) );

	}

	const bands = bandsOf( planet, look, random );
	const storms = stormsOf( planet, look, bands, random, name );
	const poles = polesOf( planet, look, random, storms );
	storms.length = min( storms.length, STORMS );
	for ( const s of storms ) {

		const { lat, lon } = s;
		s.centre = [ cos( lat ) * cos( lon ), sin( lat ), - cos( lat ) * sin( lon ) ];
		s.east = [ - sin( lon ), 0, - cos( lon ) ];
		s.north = [ - sin( lat ) * cos( lon ), cos( lat ), sin( lat ) * sin( lon ) ];
		s.bright ??= 0;

	}

	// One jet on every edge between two bands. Speeds are in radians of drift
	// over the time the colours are traced back.
	const jets = [];
	for ( let i = 0; i < bands.length - 1; i ++ ) {

		const edge = bands[ i ].to, poleward = edge > 0 ? bands[ i + 1 ] : bands[ i ];
		const strength = ( 0.7 + 0.6 * random() ) * mix( 1, 0.45, abs( edge ) / 90 );
		jets.push( { lat: edge * DEG, speed: ( poleward.belt ? 0.95 : - 0.55 ) * strength * look.swirl ** 0.3 + ( abs( edge ) < 18 ? 0.3 : 0 ) } );

	}

	// Waves that roll up along the strongest edges, like plumes off a belt.
	const waves = jets.map( jet => ( { ...jet, score: abs( jet.speed ) * ( 1 - abs( jet.lat ) ) * ( 0.6 + 0.8 * random() ) } ) )
		.sort( ( a, b ) => b.score - a.score ).slice( 0, WAVES ).map( ( jet, i ) => {

			const count = floor( ( i < 2 ? 9 : 14 ) + 14 * random() );
			return { lat: jet.lat, width: ( i < 2 ? 0.036 : 0.026 ) * ( 0.8 + 0.5 * random() ), count, amount: ( i < 2 ? 1.25 : 0.8 ) * look.swirl * ( 0.6 + 0.7 * random() ) / count ** 2, phase: 2 * PI * random() };

		} );
	// Plumes off Jupiter's northern belt hook into the equatorial zone.
	if ( planet.name === 'Jupiter' ) Object.assign( waves[ 0 ], { lat: 7.2 * DEG, width: 0.045, count: 12, amount: 0.011 } );
	if ( planet.name === 'Saturn' ) for ( const wave of waves ) wave.amount *= 0.3;

	const tables = lanesOf( { planet, look, bands, jets, storms, poles, random } );
	const glow = smooth( planet.temperature, 600, 1180 );
	return {
		name, look, bands, jets, storms, waves, poles, ...tables,
		seed: ( planet.seed ^ 0x71c9b2d5 ) | 0, swirl: look.swirl, contrast: look.contrast, veil: look.veil,
		eddies: [ [ 4.3, 0.6 ], [ 9.7, 1.05 ], [ 21, 1.5 ], [ 44, 1.9 ] ],
		haze: rgb( look.haze ), streak: rgb( look.streak ), deep: rgb( look.deep ), glow,
		// The gaps look down on gas far hotter than the cloud tops.
		heat: emberOf( planet.temperature * 1.1 + 860 ),
		// Streaks of high white cloud, common on cold blue giants.
		cirrus: { blue: 0.75, teal: 0.5, azure: 0.4, water: 0.35, pale: 0.12 }[ name ] ?? 0.16
	};

}

// Colour of hot gas in linear light, brightest channel 1.
export function emberOf( temperature ) {

	const t = clamp( temperature, 700, 4000 ) / 1000;
	return [ 0.68, 0.55, 0.45 ].map( um => exp( - 14.388 / ( um * t ) + 14.388 / ( 0.68 * t ) ) );

}

// Tabulate the winds, the colours and the drifting lanes by latitude.
function lanesOf( { planet, look, bands, jets, storms, poles, random } ) {

	const flow = new Float32Array( LANES * 4 ), colour = new Float32Array( LANES * 4 ), other = new Float32Array( LANES * 4 );
	const salt = floor( random() * 1e6 );
	const line = ( x, k ) => turbulence( x, 0.37 + k * 7.1, 0.61, salt );
	const pole = rgb( look.pole ), deep = rgb( look.deep ), streak = rgb( look.streak );
	const cap = planet.name === 'Uranus' ? [ 44, 62 ] : planet.name === 'Saturn' ? [ 66, 80 ] : [ 50 + 8 * random(), 72 + 6 * random() ];

	// Drift is uniform from the middle of one belt to the middle of the next.
	// Nothing inside a lane can shear, so the clouds never smear with time.
	// Where two lanes meet, the belt is churning and hides the join.
	const cuts = [];
	for ( let i = 1; i < bands.length - 1; i ++ ) {

		if ( ! bands[ i ].belt ) continue;
		const low = bands[ i - 1 ].to, high = bands[ i ].to;
		let best = null;
		for ( let t = 0.2; t <= 0.81; t += 0.05 ) {

			// Never cut through a storm.
			const lat = mix( low, high, t ) * DEG;
			let room = 0.35 * min( t, 1 - t ) * ( high - low ) * DEG;
			for ( const s of storms ) room = min( room, abs( lat - s.lat ) - 1.5 * s.b );
			if ( ! best || room > best.room ) best = { lat, room };

		}

		if ( best.room > 0 ) cuts.push( { lat: best.lat, width: clamp( best.room, 0.004, 0.03 ) } );

	}

	const speedAt = lat => {

		let a = { lat: - PI / 2, speed: 0 };
		for ( const jet of jets ) {

			if ( lat < jet.lat ) return mix( a.speed, jet.speed, smooth( lat, a.lat, jet.lat ) );
			a = jet;

		}

		return mix( a.speed, 0, smooth( lat, a.lat, PI / 2 ) );

	};

	// One hemisphere can be clearer and bluer, depending on the season.
	const season = planet.name === 'Saturn' ? 0.3 : [ 'Jupiter', 'Uranus' ].includes( planet.name ) ? 0 : ( random() < 0.45 ? 0.45 : 0.1 ) * ( 2 * random() - 1 );

	let stream = 0;
	const edges = bands.map( b => b.to * DEG ), calm = planet.surface === 'neptune' ? 3.4 : 1,
		softness = bands.map( () => ( 0.006 + 0.05 * random() ** 2.2 ) * ( 1 + look.veil ) * calm );
	for ( let i = 0; i < LANES; i ++ ) {

		const lat = ( ( i + 0.5 ) / LANES - 0.5 ) * PI, deg = lat / DEG;
		stream -= speedAt( lat ) * cos( lat ) * PI / LANES;

		// Blend the bands over an edge about a degree wide.
		let color = [ 0, 0, 0 ], act = 0, belt = 0, total = 0;
		const ragged = lat + 0.006 * line( lat * 31, 0 ) + 0.003 * line( lat * 90, 1 );
		for ( let k = 0; k < bands.length; k ++ ) {

			const low = k ? edges[ k - 1 ] : - 2, high = edges[ k ] >= PI / 2 - 0.001 ? 2 : edges[ k ];
			const below = softness[ max( 0, k - 1 ) ], above = softness[ k ];
			const w = smooth( ragged, low - below, low + below ) * ( 1 - smooth( ragged, high - above, high + above ) );
			if ( ! w ) continue;
			color = color.map( ( c, j ) => c + w * bands[ k ].color[ j ] );
			act += w * bands[ k ].act;
			belt += w * ( bands[ k ].belt ? 1 : 0 );
			total += w;

		}

		color = color.map( c => c / total );
		act /= total;
		belt /= total;
		// Thin laminations inside every band.
		const fine = 0.6 * line( lat * 47, 2 ) + 0.45 * line( lat * 121, 3 ) + 0.3 * line( lat * 290, 4 );
		const dye = clamp( 0.5 + 0.9 * line( lat * 23, 5 ) + 0.5 * fine );
		const mean = blend( rgb( look.zones[ 1 ] ), rgb( look.belts[ 0 ] ), 0.45 );
		color = blend( mean, color, look.contrast );
		// Each band is itself a stack of paler and darker threads.
		const thread = clamp( 0.5 + 1.1 * line( lat * 17, 6 ) + 0.6 * fine );
		color = blend( color, belt > 0.5 ? blend( rgb( look.belts[ 2 ] ), mean, 0.5 ) : rgb( look.zones[ 2 ] ), 0.75 * smooth( thread, 0.35, 0.95 ) * look.contrast );
		color = color.map( c => max( 0.002, c * ( 1 + 0.42 * look.contrast * fine ) ) );
		// A cap inside a standing wave has a sharp edge, so its sides show.
		const wave = poles[ lat < 0 ? 0 : 1 ], rim = wave.lat / DEG;
		color = blend( color, blend( pole, deep, 0.35 ), abs( season ) * smooth( lat * sign( season ), 0.1, 1.1 ) );
		const polar = wave.sides ? smooth( abs( deg ), rim - 1.2, rim + 1.2 ) * 0.8 + 0.2 * smooth( abs( deg ), rim, 90 ) : smooth( abs( deg ), cap[ 0 ], cap[ 1 ] );
		color = blend( color, pole.map( c => c * ( 1 + 0.35 * fine ) ), 0.82 * polar );
		// A second pigment stirred into the first: rust into cream, slate into rust.
		const rust = rgb( look.belts[ 2 ] );
		let second = belt > 0.5 ? blend( rgb( look.belts[ 1 ] ), deep, 0.25 + 0.4 * dye ) : blend( rust, streak, dye );
		second = blend( color, second, mix( 0.55, 0.8, belt ) * look.contrast );
		second = blend( second, blend( pole, streak, 0.35 * dye ), 0.6 * polar );

		let lane = 0;
		for ( const cut of cuts ) lane += clamp( 0.5 + ( lat - cut.lat ) / ( 2 * cut.width ) );
		flow.set( [ stream, mix( act, 0.95, 0.7 * polar ), lane, belt ], i * 4 );
		colour.set( [ ...color, polar ], i * 4 );
		other.set( [ ...second, dye ], i * 4 );

	}

	// Radians a day each lane drifts by, from winds of a real speed in m/s.
	const gale = { gas: 120, neptune: 240 }[ planet.surface ] * ( planet.temperature > 700 ? 6 : 1 );
	const speeds = Array.from( { length: cuts.length + 1 }, ( _, i ) => {

		const low = i ? cuts[ i - 1 ].lat : - PI / 2, high = i < cuts.length ? cuts[ i ].lat : PI / 2;
		const speed = ( speedAt( mix( low, high, 0.3 ) ) + speedAt( mix( low, high, 0.7 ) ) ) * 1.6 * gale * 86400 / ( planet.radius * 6371000 );
		// A minute of exploration is a day. Keep even the fastest lane gentle.
		return speed / ( 1 + abs( speed ) / 1.4 );

	} );
	return { flow, colour, other, cuts, speeds };

}

/** Linear lookup in one of the tables above, by latitude in radians. */
export function laneAt( table, lat, out = [] ) {

	const x = clamp( ( lat / PI + 0.5 ) * LANES - 0.5, 0, LANES - 1 ), i = min( LANES - 2, floor( x ) ), f = x - i;
	for ( let c = 0; c < 4; c ++ ) out[ c ] = mix( table[ i * 4 + c ], table[ i * 4 + 4 + c ], f );
	return out;

}

// Bend the rows of latitude into the standing waves around each pole.
function polarLatitude( profile, x, y, z ) {

	const lat = asin( clamp( y, - 1, 1 ) );
	const pole = profile.poles[ y < 0 ? 0 : 1 ];
	if ( ! pole.sides ) return lat;
	const d = ( abs( lat ) - pole.lat ) / 0.14;
	return lat + sign( y ) * pole.amount * cos( pole.sides * atan2( - z, x ) + pole.phase ) * exp( - d * d );

}

const row = [];

/** The stream function. Air runs along its contours, so none is ever lost. */
export function streamAt( profile, x, y, z ) {

	const lat = polarLatitude( profile, x, y, z );
	laneAt( profile.flow, lat, row );
	let psi = row[ 0 ], act = row[ 1 ] * profile.swirl, swirl = 0;
	// A standing wave only survives where the air runs smoothly.
	const pole = profile.poles[ y < 0 ? 0 : 1 ];
	if ( pole.sides ) act *= 1 - 0.88 * smooth( abs( lat ), pole.lat - 0.2, pole.lat - 0.06 );
	for ( const s of profile.storms ) {

		const d = x * s.centre[ 0 ] + y * s.centre[ 1 ] + z * s.centre[ 2 ];
		if ( d < 0.5 ) continue;
		const u = ( x * s.east[ 0 ] + z * s.east[ 2 ] ) / s.a, v = ( x * s.north[ 0 ] + y * s.north[ 1 ] + z * s.north[ 2 ] ) / s.b;
		const r = u * u + v * v;
		if ( s.wake ) act += s.wake * 0.75 * exp( - v * v * 0.7 ) * smooth( - u, 0.7, 2 ) * smooth( u, - 11, - 4 );
		if ( r > 18 ) continue;
		const hold = exp( - r * r * 0.16 );
		laneAt( profile.flow, s.lat, row );
		psi = mix( psi, row[ 0 ], hold );
		act *= 1 - 0.93 * exp( - r * r * 0.1 );
		swirl -= s.spin * s.a * s.b * exp( - r * 0.5 );

	}

	const lon = atan2( - z, x );
	for ( const w of profile.waves ) {

		const d = ( lat - w.lat ) / w.width;
		if ( abs( d ) < 3.5 ) psi += w.amount * ( 0.3 + act ) * sin( w.count * lon + w.phase + 2.2 * turbulence( x * 2.3, y * 2.3, z * 2.3, profile.seed + 91 ) ) * exp( - d * d );

	}

	for ( let i = 0; i < profile.eddies.length; i ++ ) {

		const [ f, s ] = profile.eddies[ i ];
		psi += act * s / ( f * f ) * turbulence( x * f, y * f * 2.3, z * f, profile.seed + i );

	}

	return psi + swirl;

}

/**
 * Bake the wind into a small map of the whole globe, east and north in
 * radians, for the maps that have no GPU to draw with.
 */
export function bakeWind( profile, width = 256 ) {

	const height = width / 2, wind = new Float32Array( width * height * 2 ), e = 0.0015;
	for ( let j = 0; j < height; j ++ ) {

		const lat = ( 0.5 - ( j + 0.5 ) / height ) * PI, sy = sin( lat ), cy = cos( lat );
		for ( let i = 0; i < width; i ++ ) {

			const lon = ( ( i + 0.5 ) / width - 0.5 ) * 2 * PI, cx = cos( lon ), sx = sin( lon );
			const px = cy * cx, pz = - cy * sx;
			const at = ( de, dn ) => streamAt( profile, px - sx * de - sy * cx * dn, sy + cy * dn, pz - cx * de + sy * sx * dn );
			wind[ ( j * width + i ) * 2 ] = ( at( 0, - e ) - at( 0, e ) ) / ( 2 * e );
			wind[ ( j * width + i ) * 2 + 1 ] = ( at( e, 0 ) - at( - e, 0 ) ) / ( 2 * e );

		}

	}

	return { width, height, wind };

}

/** Walk one point back through the wind. Returns where its air came from. */
export function trace( field, p, steps = 24, span = 1 ) {

	const { width, height, wind } = field;
	let [ x, y, z ] = p;
	const dt = span / steps;
	for ( let n = 0; n < steps; n ++ ) {

		const lat = asin( clamp( y, - 1, 1 ) ), lon = atan2( - z, x );
		const u = ( lon / ( 2 * PI ) + 0.5 ) * width - 0.5 + width, v = clamp( ( 0.5 - lat / PI ) * height - 0.5, 0, height - 1.001 );
		const i = floor( u ), j = floor( v ), fx = u - i, fy = v - j;
		const a = ( j * width + i % width ) * 2, b = ( j * width + ( i + 1 ) % width ) * 2, c = a + width * 2, d = b + width * 2;
		const we = mix( mix( wind[ a ], wind[ b ], fx ), mix( wind[ c ], wind[ d ], fx ), fy ) * dt;
		const wn = mix( mix( wind[ a + 1 ], wind[ b + 1 ], fx ), mix( wind[ c + 1 ], wind[ d + 1 ], fx ), fy ) * dt;
		const s = 1 / max( 1e-4, sqrt( x * x + z * z ) ), ex = z * s, ez = - x * s;
		// East is ( z, 0, -x ) here because longitude runs toward -z.
		const nx = - y * - ez, nz = - y * ex, ny = sqrt( max( 0, 1 - y * y ) );
		x -= ex * we + nx * wn;
		y -= ny * wn;
		z -= ez * we + nz * wn;
		const l = 1 / hypot( x, y, z );
		x *= l; y *= l; z *= l;

	}

	return [ x, y, z ];

}

const one = [], two = [], lanes = [];

/**
 * The colour of the air at q, where it started, seen now at p. Linear light.
 * The fourth number is the height of the cloud top, 0 to 1.
 */
export function pigment( profile, q, p ) {

	const [ x, y, z ] = q, { seed, streak } = profile;
	const a = turbulence( x * 3.1, y * 7, z * 3.1, seed + 11 ), b = turbulence( x * 7.7, y * 21, z * 7.7, seed + 12 );
	const c = turbulence( x * 19, y * 55, z * 19, seed + 13 ), d = turbulence( x * 47, y * 120, z * 47, seed + 14 );
	const lat = polarLatitude( profile, x, y, z ) + 0.02 * a * ( 0.35 + profile.swirl ) + 0.009 * b;
	laneAt( profile.colour, lat, one );
	laneAt( profile.other, lat, two );
	laneAt( profile.flow, lat, lanes );
	const act = lanes[ 1 ], folds = 0.45 * a + 0.5 * b + 0.42 * c + 0.3 * d;
	const t = smooth( folds, - 0.25, 0.65 ) * ( 0.4 + 0.6 * act );
	let color = [ 0, 1, 2 ].map( i => mix( one[ i ], two[ i ], t ) );
	let height = 0.5 + 0.3 * folds - 0.18 * lanes[ 3 ];
	// Fresh white cloud wells up where the air churns.
	const plume = smooth( 0.8 * c + 0.3 * d - 0.2 * a, 0.3, 0.75 ) * act * profile.contrast;
	color = color.map( ( v, i ) => mix( v, streak[ i ], 0.55 * plume ) * ( 1 + profile.contrast * ( 0.2 * a + 0.16 * b + 0.16 * c + 0.14 * d ) ) );
	height += 0.35 * plume;

	for ( const s of profile.storms ) {

		const e = x * s.centre[ 0 ] + y * s.centre[ 1 ] + z * s.centre[ 2 ];
		if ( e < 0.5 ) continue;
		const u = ( x * s.east[ 0 ] + z * s.east[ 2 ] ) / s.a, v = ( x * s.north[ 0 ] + y * s.north[ 1 ] + z * s.north[ 2 ] ) / s.b;
		const r = sqrt( u * u + v * v );
		if ( r > 4 ) continue;
		const inside = 1 - smooth( r + 0.1 * b, 0.98, 1.22 ), collar = exp( - ( ( ( r - 1.42 ) / 0.22 ) ** 2 ) );
		const arms = 1 + s.arms * ( 0.5 * b + 0.7 * c + 0.4 * d );
		color = color.map( ( k, i ) => mix( k, s.color[ i ] * arms * ( 0.82 + 0.3 * smooth( r, 0, 0.8 ) ), s.tint * inside ) );
		color = color.map( ( k, i ) => s.collar > 0 ? mix( k, streak[ i ], 0.8 * s.collar * collar ) : k * ( 1 + s.collar * collar ) );
		height = mix( height, 0.8, 0.8 * inside );
		// Wind forced over a dark storm leaves white cloud on its poleward side.
		if ( s.bright ) {

			const n = ( p[ 0 ] * s.north[ 0 ] + p[ 1 ] * s.north[ 1 ] + p[ 2 ] * s.north[ 2 ] ) / s.b * sign( s.lat ), g = ( p[ 0 ] * s.east[ 0 ] + p[ 2 ] * s.east[ 2 ] ) / s.a;
			const crest = exp( - ( ( ( n - 1.22 + 0.16 * g * g ) / 0.2 ) ** 2 ) - ( g / 0.95 ) ** 2 );
			const w = clamp( s.bright * crest * ( 0.75 + 0.9 * turbulence( p[ 0 ] * 26, p[ 1 ] * 130, p[ 2 ] * 26, seed + 21 ) ) );
			color = color.map( ( k, i ) => mix( k, streak[ i ], w ) );
			height = mix( height, 1, w );

		}

	}

	// High cirrus rides above the flow, drawn out along the winds.
	const veil = 0.6 * turbulence( p[ 0 ] * 2.1, p[ 1 ] * 3.4, p[ 2 ] * 2.1, seed + 31 ) + 0.5 * turbulence( p[ 0 ] * 6, p[ 1 ] * 46, p[ 2 ] * 6, seed + 32 ) + 0.35 * turbulence( p[ 0 ] * 17, p[ 1 ] * 150, p[ 2 ] * 17, seed + 33 );
	const wisp = smooth( veil, 0.42, 0.95 ) * profile.cirrus * ( 1 - 0.8 * one[ 3 ] );
	color = color.map( ( k, i ) => mix( k, streak[ i ], wisp ) );
	return [ color[ 0 ], color[ 1 ], color[ 2 ], clamp( mix( height, 1, 0.6 * wisp ) ) ];

}

/** Inner and outer edge of the ring table in planet radii, and its length. */
export const RING_INNER = 1.06, RING_OUTER = 2.56, RING_SAMPLES = 2048;

/**
 * One table of ring material from the inside out, used by the rings, by their
 * shadow on the planet and by the gaps between. Each row holds the share of
 * light blocked straight through, the brightness of the ice, how red it is,
 * and the share of fine dust, which glows when the sun is behind it.
 */
export function ringProfile( planet ) {

	const random = stream( planet.seed ^ 0x2b7e1516 ), salt = planet.seed ^ 0x19e3 | 0;
	// Depths are relative to the densest ring.
	const sheets = [], gaps = [];
	const sheet = ( from, to, depth, rough = 0.4, bright = 0.8, warm = 0.4, dust = 0.09, soft = 0.002 ) => sheets.push( { from, to, depth, rough, bright, warm, dust, soft } );
	let full = - Math.log( 1 - 0.97 * clamp( planet.ringOpacity ?? 0.8, 0.01, 0.98 ) );
	if ( planet.name === 'Saturn' ) {

		// The D, C and B rings, the Cassini Division, then the A and F rings.
		full = 2.1;
		sheet( 1.11, 1.235, 0.006, 0.5, 0.5, 0.5, 0.6, 0.02 );
		sheet( 1.239, 1.527, 0.055, 0.75, 0.42, 0.62, 0.08 );
		sheet( 1.527, 1.66, 0.5, 0.7, 0.72, 0.72 );
		sheet( 1.66, 1.95, 1, 0.5, 0.96, 0.6 );
		sheet( 1.95, 2.027, 0.06, 0.8, 0.5, 0.4, 0.1 );
		sheet( 2.027, 2.269, 0.27, 0.22, 0.66, 0.42 );
		sheet( 2.322, 2.33, 0.05, 0.6, 0.6, 0.3, 0.8, 0.003 );
		gaps.push( [ 1.452, 0.0035 ], [ 1.5, 0.002 ], [ 1.953, 0.004 ], [ 1.99, 0.002 ], [ 2.214, 0.0028 ], [ 2.265, 0.0012 ] );

	} else if ( planet.name === 'Jupiter' ) {

		// Dust knocked off small moons. Only bright with the sun behind it.
		full = 0.02;
		sheet( 1.29, 1.71, 0.25, 0.1, 0.25, 0.8, 1, 0.12 );
		sheet( 1.72, 1.806, 1, 0.2, 0.3, 0.8, 1, 0.01 );

	} else if ( planet.name === 'Uranus' ) {

		// Narrow threads as dark as coal.
		full = 1.4;
		for ( const [ r, depth ] of [ [ 1.637, 0.3 ], [ 1.652, 0.4 ], [ 1.666, 0.3 ], [ 1.75, 0.45 ], [ 1.786, 0.4 ], [ 1.846, 0.3 ], [ 1.863, 0.5 ], [ 1.89, 0.45 ], [ 1.957, 0.05 ], [ 2.001, 1 ] ] ) sheet( r - 0.0022 * ( 0.6 + depth ), r + 0.0022 * ( 0.6 + depth ), depth, 0.2, 0.16, 0.4, 0.03, 0.0008 );
		sheet( 1.5, 2.02, 0.004, 0.6, 0.2, 0.4, 1, 0.04 );

	} else if ( planet.name === 'Neptune' ) {

		// Galle, Le Verrier, Lassell, Arago and Adams.
		full = 0.12;
		sheet( 1.652, 1.732, 0.12, 0.2, 0.2, 0.7, 0.8, 0.02 );
		sheet( 2.145, 2.151, 0.8, 0.2, 0.25, 0.7, 0.5, 0.001 );
		sheet( 2.151, 2.308, 0.06, 0.2, 0.2, 0.7, 0.8, 0.02 );
		sheet( 2.308, 2.312, 0.15, 0.2, 0.2, 0.7, 0.8, 0.001 );
		sheet( 2.538, 2.544, 1, 0.3, 0.25, 0.7, 0.6, 0.001 );

	} else {

		// Ice survives far from the star. Close in, only rock does.
		const rock = smooth( planet.temperature, 190, 320 );
		const bright = mix( 0.74 + 0.22 * random(), 0.24 + 0.16 * random(), rock ), warm = mix( 0.15 + 0.6 * random(), 0.75 + 0.25 * random(), rock );
		const style = random(), start = 1.2 + 0.3 * random(), end = 1.82 + 0.48 * random();
		if ( style < 0.2 ) {

			sheet( start, end, 0.05, 0.5, bright * 0.7, warm, 0.8, 0.05 );
			const count = 5 + floor( 7 * random() );
			for ( let i = 0; i < count; i ++ ) {

				const r = mix( start + 0.04, end - 0.04, random() ), width = 0.002 + 0.018 * random() ** 3;
				sheet( r - width, r + width, 0.35 + 0.65 * random(), 0.35, bright, warm, 0.1, 0.001 );

			}

		} else {

			// Two to five broad rings, each its own thickness, parted by gaps.
			const count = 2 + floor( 4 * random() );
			const densest = floor( random() * count );
			let r = start;
			for ( let i = 0; i < count; i ++ ) {

				const next = i === count - 1 ? end : mix( r, end, ( 0.6 + 0.8 * random() ) / ( count - i ) );
				const gap = random() < 0.65 ? 0.004 + 0.045 * random() ** 2 : 0;
				sheet( r, next - gap, i === densest ? 1 : 0.06 + 0.75 * random() ** 1.6, 0.25 + 0.5 * random(), bright * ( 0.75 + 0.25 * random() ), clamp( warm + 0.2 * ( random() - 0.5 ) ), 0.04 + 0.1 * random() );
				// A wide gap still holds a little debris.
				if ( gap > 0.015 ) sheet( next - gap, next, 0.03, 0.8, bright * 0.6, warm, 0.2 );
				r = next;

			}

			const narrow = 1 + floor( 5 * random() );
			for ( let i = 0; i < narrow; i ++ ) gaps.push( [ mix( start, end, random() ), 0.0012 + 0.004 * random() ] );
			if ( random() < 0.45 ) sheet( end + 0.03, end + 0.036 + 0.01 * random(), 0.12, 0.5, bright, warm, 0.7, 0.002 );

		}

	}

	const table = new Float32Array( RING_SAMPLES * 4 );
	for ( let i = 0; i < RING_SAMPLES; i ++ ) {

		let open = 0, bright = 0, warm = 0, dust = 0, weight = 0;
		for ( let k = 0; k < 4; k ++ ) {

			const r = mix( RING_INNER, RING_OUTER, ( i + ( k + 0.5 ) / 4 ) / RING_SAMPLES );
			// Ringlets on every scale, like grooves on a record.
			const waves = 1.1 * turbulence( r * 23, 0.5, 0.31, salt ) + 0.9 * turbulence( r * 71, 1.5, 0.31, salt ) + 0.8 * turbulence( r * 190, 2.5, 0.31, salt ) + 0.7 * turbulence( r * 480, 3.5, 0.31, salt );
			let depth = 0;
			for ( const s of sheets ) {

				const d = s.depth * exp( 1.5 * s.rough * waves ) * smooth( r, s.from - s.soft, s.from + s.soft ) * ( 1 - smooth( r, s.to - s.soft, s.to + s.soft ) );
				depth += d;
				bright += d * s.bright * clamp( 1 + 0.42 * waves * ( 0.3 + s.rough ), 0.3, 1.4 );
				warm += d * clamp( s.warm + 0.16 * waves );
				dust += d * s.dust;
				weight += d;

			}

			for ( const [ at, width ] of gaps ) depth *= smooth( abs( r - at ), width * 0.6, width );
			open += exp( - full * depth ) / 4;

		}

		const w = 1 / max( 1e-6, weight );
		table.set( [ 1 - open, clamp( bright * w ), clamp( warm * w ), clamp( dust * w ) ], i * 4 );

	}

	return table;

}
