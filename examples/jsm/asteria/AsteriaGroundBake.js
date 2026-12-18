// Draws the close-up ground of a planet: soil, gravel, rock, sand, snow, ice
// and lava, each as one seamless square. No downloads and no Three.js, so it
// can run in a worker or a test.
//
// Original implementation. Building a surface out of thousands of drawn
// blades and stones, instead of filtered noise, follows SphereCraft's ground
// generator. No code was copied.

// Side of one square in metres. A power-of-two share of 4,096 m, so that
// distant coordinates can drop whole squares and still line up.
export const TILE = 3.2;

const clamp = ( v, a, b ) => v < a ? a : v > b ? b : v;
const mix = ( a, b, t ) => a + ( b - a ) * t;
const smooth = ( v, a, b ) => {

	const t = clamp( ( v - a ) / ( b - a ), 0, 1 );
	return t * t * ( 3 - 2 * t );

};

function stream( seed ) {

	let state = seed >>> 0;
	return () => {

		state = ( state + 0x9e3779b9 ) >>> 0;
		let x = Math.imul( state ^ state >>> 16, 0x7feb352d );
		x = Math.imul( x ^ x >>> 15, 0x846ca68b );
		return ( ( x ^ x >>> 16 ) >>> 0 ) / 4294967296;

	};

}

// One canvas: height in metres, colour relative to its own mean, roughness.
class Sheet {

	constructor( n, seed, rough ) {

		this.n = n;
		this.random = stream( seed );
		this.h = new Float32Array( n * n );
		this.rgb = new Float32Array( n * n * 3 ).fill( 1 );
		this.rough = new Float32Array( n * n ).fill( rough );
		// 0 to 1 where molten rock shows through, for the one kind that has any.
		this.molten = null;
		// How dark hollows get, and how much of the slope the light sees.
		this.hollow = 1;
		this.bump = 1;

	}

	// Seamless gradient noise, in about -0.8..0.8, summed over octaves.
	noise( cells, octaves = 1, gain = 0.5, fold = false ) {

		const { n, random } = this;
		const out = new Float32Array( n * n );
		let size = 1;
		for ( let o = 0; o < octaves && cells <= n / 2; o ++, cells = cells * 2 + 1, size *= gain ) {

			// Turn each lattice by a whole-number step, which keeps the tile
			// seamless and hides the rows that gradient noise leaves behind.
			const [ c, s ] = [ [ 2, 1 ], [ 1, 2 ], [ 3, 1 ], [ 1, - 3 ], [ 3, - 2 ] ][ ( cells + o ) % 5 ];
			const m = Math.max( 1, Math.round( cells / Math.hypot( c, s ) ) );
			const gx = new Float32Array( m * m ), gy = new Float32Array( m * m );
			for ( let i = 0; i < gx.length; i ++ ) {

				const a = random() * Math.PI * 2;
				gx[ i ] = Math.cos( a ) * 1.4;
				gy[ i ] = Math.sin( a ) * 1.4;

			}

			const step = m / n, shiftX = random() * m, shiftY = random() * m;
			for ( let y = 0, k = 0; y < n; y ++ ) {

				for ( let x = 0; x < n; x ++, k ++ ) {

					const u = ( c * x + s * y ) * step + shiftX, v = ( c * y - s * x ) * step + shiftY;
					const fi = Math.floor( u ), fj = Math.floor( v ), p = u - fi, q = v - fj;
					let i = fi % m, j = fj % m;
					if ( i < 0 ) i += m;
					if ( j < 0 ) j += m;
					const r = i + 1 === m ? 0 : i + 1, a = j * m, b = j + 1 === m ? 0 : a + m;
					const e = p * p * p * ( p * ( p * 6 - 15 ) + 10 ), f = q * q * q * ( q * ( q * 6 - 15 ) + 10 );
					const top = gx[ a + i ] * p + gy[ a + i ] * q, right = gx[ a + r ] * ( p - 1 ) + gy[ a + r ] * q;
					const low = gx[ b + i ] * p + gy[ b + i ] * ( q - 1 ), last = gx[ b + r ] * ( p - 1 ) + gy[ b + r ] * ( q - 1 );
					const w = mix( top + ( right - top ) * e, low + ( last - low ) * e, f );
					out[ k ] += size * ( fold ? 0.45 - Math.abs( w ) * 1.9 : w );

				}

			}

		}

		return out;

	}

	// Distance to the two nearest of cells² scattered points, in cells, and
	// which one is nearest. Warps bend the straight edges between them.
	cells( count, warpX = null, warpY = null, amount = 0 ) {

		const { n, random } = this;
		const px = Float32Array.from( { length: count * count }, random ), py = Float32Array.from( { length: count * count }, random );
		const near = new Float32Array( n * n ), edge = new Float32Array( n * n ), id = new Uint16Array( n * n );
		const dx = new Float32Array( n * n ), dy = new Float32Array( n * n );
		const step = count / n;
		for ( let y = 0, k = 0; y < n; y ++ ) {

			for ( let x = 0; x < n; x ++, k ++ ) {

				const u = ( x + 0.5 ) * step + ( warpX ? warpX[ k ] * amount : 0 ), v = ( y + 0.5 ) * step + ( warpY ? warpY[ k ] * amount : 0 );
				const i = Math.floor( u ), j = Math.floor( v );
				let a = 9, b = 9, best = 0, bx = 0, by = 0;
				for ( let q = j - 1; q <= j + 1; q ++ ) {

					const row = ( ( q % count ) + count ) % count * count;
					for ( let p = i - 1; p <= i + 1; p ++ ) {

						const m = row + ( ( p % count ) + count ) % count;
						const ex = p + px[ m ] - u, ey = q + py[ m ] - v, d = ex * ex + ey * ey;
						if ( d < a ) {

							b = a; a = d; best = m; bx = ex; by = ey;

						} else if ( d < b ) b = d;

					}

				}

				near[ k ] = Math.sqrt( a );
				edge[ k ] = Math.sqrt( b ) - near[ k ];
				id[ k ] = best;
				dx[ k ] = bx;
				dy[ k ] = by;

			}

		}

		return { near, edge, id, dx, dy };

	}

	tint( k, r, g, b ) {

		this.rgb[ k * 3 ] *= r;
		this.rgb[ k * 3 + 1 ] *= g;
		this.rgb[ k * 3 + 2 ] *= b;

	}

	/**
	 * Lay stones on the surface, largest first, each resting on what is there.
	 * radius is in metres. flat squashes them, buried sinks them, and vary
	 * sets how far one stone's colour may stray from the next.
	 */
	stones( count, small, large, { power = 3, flat = 0.6, buried = 0.3, vary = 0.3, warm = 0.1, light = 1, rough = 0.86, mask = null } = {} ) {

		const { n, random, h, rgb } = this, scale = n / TILE;
		const sizes = Float32Array.from( { length: count }, () => mix( small, large, random() ** power ) ).sort().reverse();
		for ( const radius of sizes ) {

			const cx = random() * n, cy = random() * n;
			const at = Math.floor( cy ) * n + Math.floor( cx );
			if ( mask && mask[ at ] < random() ) continue;
			const turn = random() * Math.PI, c = Math.cos( turn ), s = Math.sin( turn ), long = 0.62 + 0.38 * random();
			// A few flat faces cut off a rounded body.
			const faces = [];
			for ( let f = 0; f < 5; f ++ ) {

				const a = ( f + random() ) / 5 * Math.PI * 2, tilt = 0.3 + 0.7 * random();
				faces.push( Math.cos( a ) * tilt, Math.sin( a ) * tilt, 0.8 + 0.3 * random() );

			}

			const body = radius * flat * ( 0.75 + 0.5 * random() ), floor = h[ at ] - body * buried;
			const tone = light * ( 1 + vary * ( random() * 2 - 1 ) ), heat = warm * ( random() * 2 - 1 );
			const r = radius * scale, reach = Math.ceil( r * 1.15 );
			const x0 = Math.floor( cx ), y0 = Math.floor( cy );
			for ( let y = - reach; y <= reach; y ++ ) {

				for ( let x = - reach; x <= reach; x ++ ) {

					const ox = x0 + x + 0.5 - cx, oy = y0 + y + 0.5 - cy;
					const u = ( ox * c + oy * s ) / r, v = ( oy * c - ox * s ) / r / long;
					const d = u * u + v * v;
					if ( d > 1 ) continue;
					let top = Math.sqrt( 1 - d );
					for ( let f = 0; f < 15; f += 3 ) {

						// A smooth minimum wears the edges round.
						const face = faces[ f + 2 ] - u * faces[ f ] - v * faces[ f + 1 ], w = Math.max( 0, 0.07 - Math.abs( face - top ) ) / 0.07;
						top = Math.min( top, face ) - w * w * 0.0175;

					}

					if ( top <= 0 ) continue;
					const k = ( y0 + y + n ) % n * n + ( x0 + x + n ) % n;
					const height = floor + top * body;
					if ( h[ k ] >= height ) continue;
					h[ k ] = height;
					// Dust settles low on each stone, where it meets the ground.
					const clean = smooth( top, 0, 0.16 );
					rgb[ k * 3 ] = mix( rgb[ k * 3 ], tone * ( 1 + heat ), clean );
					rgb[ k * 3 + 1 ] = mix( rgb[ k * 3 + 1 ], tone, clean );
					rgb[ k * 3 + 2 ] = mix( rgb[ k * 3 + 2 ], tone * ( 1 - heat ), clean );
					this.rough[ k ] = rough;

				}

			}

		}

	}

	/**
	 * Draw blades, straws or twigs as tapering strokes. lean is a noise field
	 * that gives neighbours a common direction. tones holds r, g, b triples.
	 */
	strokes( count, length, width, rise, tones, { lean = null, spread = 1, curl = 0.6, mask = null, from = 0 } = {} ) {

		const { n, random, h, rgb } = this, scale = n / TILE;
		for ( let b = 0; b < count; b ++ ) {

			let x = random() * n, y = random() * n;
			const at = Math.floor( y ) * n + Math.floor( x );
			if ( mask && mask[ at ] < random() ) continue;
			let angle = ( lean ? lean[ at ] * 5 : 0 ) + random() * Math.PI * 2 * spread;
			const steps = Math.max( 3, Math.round( length * scale * ( 0.55 + 0.75 * random() ) ) );
			const bend = curl * ( random() * 2 - 1 ) / steps, wide = Math.max( 0.55, width * scale * ( 0.7 + 0.6 * random() ) );
			const t = Math.floor( random() * tones.length / 3 ) * 3, shade = 0.8 + 0.4 * random();
			const root = h[ at ], top = rise * ( 0.5 + 0.8 * random() );
			for ( let i = 0; i < steps; i ++ ) {

				const along = i / steps, half = wide * ( 1 - along * 0.75 );
				const height = root + top * ( from + ( 1 - from ) * Math.sin( along * 2.2 ) );
				const light = shade * ( 0.5 + 0.62 * along );
				const nx = - Math.sin( angle ), ny = Math.cos( angle ), reach = Math.ceil( half );
				for ( let w = - reach; w <= reach; w ++ ) {

					if ( Math.abs( w ) > half + 0.4 ) continue;
					const k = ( Math.floor( y + ny * w ) % n + n ) % n * n + ( Math.floor( x + nx * w ) % n + n ) % n;
					const z = height - Math.abs( w ) / ( half + 0.5 ) * 0.0016;
					if ( z < h[ k ] ) continue;
					h[ k ] = z;
					rgb[ k * 3 ] = tones[ t ] * light;
					rgb[ k * 3 + 1 ] = tones[ t + 1 ] * light;
					rgb[ k * 3 + 2 ] = tones[ t + 2 ] * light;

				}

				x += Math.cos( angle );
				y += Math.sin( angle );
				angle += bend;

			}

		}

	}

}

// Crumbled earth with grit in it. The base of most other recipes.
function earth( s, { depth = 0.016, grit = 2600, damp = 0.35 } = {} ) {

	const { h, rough } = s, broad = s.noise( 5, 4, 0.55 ), clods = s.noise( 34, 4, 0.6, true ), fine = s.noise( 200, 2, 0.6 );
	for ( let k = 0; k < h.length; k ++ ) {

		h[ k ] = depth * ( broad[ k ] * 1.1 + clods[ k ] * 0.5 ) + fine[ k ] * 0.0016;
		const wet = smooth( - broad[ k ], 0.05, 0.45 );
		const tone = 1 + 0.2 * clods[ k ] + 0.16 * fine[ k ] - damp * wet;
		s.tint( k, tone * 1.02, tone, tone * 0.97 );
		rough[ k ] = 0.95 - 0.12 * wet;

	}

	if ( grit ) s.stones( grit, 0.002, 0.009, { power: 2, vary: 0.35, light: 1.15 } );

}

// Blocky, fractured stone with bedding along x, so a side projection shows
// level strata on a cliff.
function bedrock( s ) {

	const { n, h, rough, random } = s;
	const wx = s.noise( 4, 4, 0.5 ), wy = s.noise( 4, 4, 0.5 ), fine = s.noise( 30, 5, 0.62 ), grain = s.noise( 150, 2, 0.6 );
	// Three generations of breaks: blocks, the slabs they split into, chips.
	const sizes = [ 4, 11, 31 ], deep = [ 0.16, 0.062, 0.02 ], bend = [ 0.34, 0.7, 1.4 ];
	const breaks = sizes.map( ( count, i ) => s.cells( count, wx, wy, bend[ i ] ) );
	const tilt = sizes.map( count => Float32Array.from( { length: count * count * 3 }, () => random() * 2 - 1 ) );
	const turns = 9, beds = Float32Array.from( { length: turns }, random );
	for ( let k = 0; k < h.length; k ++ ) {

		// Beds of uneven thickness. Harder ones stand proud.
		const v = ( Math.floor( k / n ) / n + wy[ k ] * 0.03 ) * turns, i = Math.floor( v );
		const bed = mix( beds[ ( i % turns + turns ) % turns ], beds[ ( i + 1 + turns ) % turns ], smooth( v - i, 0.42, 0.58 ) ) - 0.5;
		let height = 0.028 * bed + 0.017 * fine[ k ] + 0.0012 * grain[ k ], tone = 1 + 0.17 * bed + 0.2 * fine[ k ] + 0.14 * grain[ k ];
		for ( let g = 0; g < 3; g ++ ) {

			const { id, dx, dy, edge } = breaks[ g ], t = tilt[ g ], c = id[ k ] * 3;
			// Every piece is a flat face, turned its own way and sitting a
			// little above or below the next.
			height += deep[ g ] * ( dx[ k ] * t[ c ] + dy[ k ] * t[ c + 1 ] + 0.42 * t[ c + 2 ] );
			tone += [ 0.11, 0.1, 0.08 ][ g ] * t[ c + 2 ];
			const gap = 1 - smooth( edge[ k ], 0, [ 0.035, 0.05, 0.1 ][ g ] );
			// Only some breaks have opened.
			const open = gap * smooth( wx[ k ] * ( g & 1 ? - 1 : 1 ), - 0.25, 0.2 );
			height -= [ 0.03, 0.016, 0.004 ][ g ] * open;
			tone -= [ 0.42, 0.26, 0.1 ][ g ] * open;

		}

		h[ k ] = height;
		const rust = 0.07 * wx[ k ] + 0.06 * bed;
		s.tint( k, tone * ( 1 + rust ), tone, tone * ( 1 - rust ) );
		rough[ k ] = 0.93 + 0.06 * fine[ k ];

	}

	s.hollow = 0.8;
	s.bump = 0.8;

}

// Plates of crust drifting on something softer: baked mud or cooled lava.
function plates( s, { count, gap, dome, warp = 0.5 } ) {

	const wx = s.noise( 9, 3, 0.5 ), wy = s.noise( 9, 3, 0.5 );
	const { edge, id, near } = s.cells( count, wx, wy, warp );
	const { h } = s, tone = Float32Array.from( { length: count * count }, s.random );
	const open = new Float32Array( h.length );
	for ( let k = 0; k < h.length; k ++ ) {

		open[ k ] = 1 - smooth( edge[ k ], gap * 0.25, gap );
		h[ k ] += dome * ( 1 - open[ k ] ) * ( 0.75 + 0.5 * tone[ id[ k ] ] - 0.2 * near[ k ] );

	}

	return { open, tone, id, edge };

}

const recipes = {

	// Short turf seen from standing height.
	turf( s ) {

		earth( s, { depth: 0.02, grit: 500 } );
		const lean = s.noise( 7, 3, 0.5 ), thick = s.noise( 6, 3, 0.55 );
		for ( let k = 0; k < s.h.length; k ++ ) s.tint( k, 0.56, 0.47, 0.46 );
		const mask = thick.map( v => 0.45 + smooth( v, - 0.45, 0.1 ) * 0.55 );
		const green = [ 0.84, 0.92, 0.74, 1, 1.08, 0.88, 1.26, 1.24, 1.04, 0.74, 0.82, 0.68 ], straw = [ 1.66, 1.5, 1.24, 1.42, 1.28, 1.02 ];
		s.strokes( 46000, 0.052, 0.0024, 0.02, green, { lean, spread: 0.45, mask } );
		s.strokes( 2600, 0.075, 0.0017, 0.026, straw, { lean, spread: 0.7, mask } );
		// Clover and other broad leaves, a few to a patch.
		for ( let i = 0; i < 1500; i ++ ) leaf( s, 0.006 + 0.007 * s.random(), [ 0.82, 1, 0.78 ], 0.02, thick, 0.05 );
		s.rough.fill( 0.93 );
		// Thin blades let light through instead of shading like a wall.
		s.hollow = 0.65;
		s.bump = 0.45;

	},

	// Fallen leaves, straw and twigs over bare earth.
	litter( s ) {

		earth( s, { depth: 0.02, grit: 900 } );
		const lean = s.noise( 5, 2, 0.5 );
		for ( let k = 0; k < s.h.length; k ++ ) s.tint( k, 0.82, 0.8, 0.78 );
		const tones = [ [ 1.25, 1, 0.72 ], [ 1.5, 1.22, 0.9 ], [ 0.95, 0.78, 0.62 ], [ 1.4, 0.94, 0.62 ], [ 0.9, 1, 0.66 ] ];
		for ( let i = 0; i < 2600; i ++ ) leaf( s, 0.012 + 0.026 * s.random() ** 1.6, tones[ Math.floor( s.random() * tones.length ) ], 0.008 );
		s.strokes( 5200, 0.06, 0.0018, 0.008, [ 1.6, 1.34, 0.95, 1.25, 1.05, 0.76, 1.8, 1.6, 1.2 ], { lean, spread: 1, curl: 0.3, from: 0.6 } );
		s.strokes( 110, 0.17, 0.0045, 0.013, [ 0.62, 0.52, 0.44, 0.8, 0.68, 0.56 ], { spread: 1, curl: 0.5, from: 0.8 } );
		s.bump = 0.6;

	},

	soil( s ) {

		earth( s );
		s.stones( 220, 0.01, 0.035, { power: 3, flat: 0.5, buried: 0.5, light: 1.1 } );

	},

	// Broken stone of every size, packed tight.
	gravel( s ) {

		earth( s, { depth: 0.014, grit: 0, damp: 0.25 } );
		for ( let k = 0; k < s.h.length; k ++ ) s.tint( k, 0.72, 0.7, 0.68 );
		s.stones( 900, 0.02, 0.085, { power: 2.4, vary: 0.34, warm: 0.07, flat: 0.55, buried: 0.25 } );
		s.stones( 17000, 0.006, 0.024, { power: 1.6, vary: 0.4, warm: 0.07, buried: 0.15 } );
		s.stones( 26000, 0.003, 0.008, { power: 1.3, vary: 0.4, warm: 0.07, buried: 0 } );

	},

	rock( s ) {

		bedrock( s );

	},

	// Wind ripples in loose sand.
	sand( s ) {

		const { n, h, rough } = s, bend = s.noise( 4, 3, 0.5 ), patch = s.noise( 5, 2, 0.5 ), grain = s.noise( 256, 1 ), fine = s.noise( 64, 3, 0.6 );
		for ( let k = 0; k < h.length; k ++ ) {

			const y = Math.floor( k / n ) / n, x = k % n / n;
			const t = ( y * 25 + x * 3 + bend[ k ] * 1.5 ) % 1, f = t < 0 ? t + 1 : t;
			// A long windward slope and a short lee.
			const wave = f < 0.7 ? smooth( f, 0, 0.7 ) : 1 - smooth( f, 0.7, 1 );
			const size = 0.45 + 0.55 * smooth( patch[ k ], - 0.4, 0.3 );
			h[ k ] = 0.0105 * wave * size + 0.012 * bend[ k ] + grain[ k ] * 0.0005 + fine[ k ] * 0.0016;
			const tone = 1 + 0.1 * ( wave - 0.5 ) * size + 0.17 * grain[ k ] + 0.07 * patch[ k ];
			s.tint( k, tone * 1.01, tone, tone * ( 0.99 - 0.04 * ( 1 - wave ) * size ) );
			rough[ k ] = 0.9;

		}

		s.hollow = 0.7;

		s.stones( 340, 0.002, 0.008, { power: 2, vary: 0.45, light: 0.85 } );

	},

	// Baked mud, split into curling plates.
	clay( s ) {

		const { h, rough } = s, broad = s.noise( 5, 4, 0.55 ), fine = s.noise( 90, 3, 0.6 );
		const { open, tone, id, edge } = plates( s, { count: 15, gap: 0.16, dome: 0.016 } );
		for ( let k = 0; k < h.length; k ++ ) {

			// The rim of each plate lifts as it dries.
			h[ k ] += 0.006 * ( 1 - open[ k ] ) * ( 1 - smooth( edge[ k ], 0.1, 0.5 ) ) + 0.012 * broad[ k ] + 0.0016 * fine[ k ];
			const t = ( 1 + 0.16 * ( tone[ id[ k ] ] - 0.5 ) + 0.2 * broad[ k ] + 0.14 * fine[ k ] ) * ( 1 - 0.62 * open[ k ] );
			s.tint( k, t, t, t * ( 1 - 0.06 * open[ k ] ) );
			rough[ k ] = 0.88;

		}

		s.stones( 500, 0.002, 0.013, { power: 3, vary: 0.4, light: 0.9 } );

	},

	// Dust pitted by small impacts, with stones thrown out of larger ones.
	regolith( s ) {

		const { n, h, random } = s, broad = s.noise( 4, 5, 0.52 ), fine = s.noise( 120, 3, 0.62 );
		for ( let k = 0; k < h.length; k ++ ) h[ k ] = 0.034 * broad[ k ] + 0.0022 * fine[ k ];
		for ( let i = 0; i < 260; i ++ ) {

			const r = ( 0.008 + 0.17 * random() ** 7 ) * n / TILE, cx = random() * n, cy = random() * n, deep = r / n * TILE * ( 0.08 + 0.16 * random() );
			for ( let y = - Math.ceil( r * 1.7 ); y <= r * 1.7; y ++ ) for ( let x = - Math.ceil( r * 1.7 ); x <= r * 1.7; x ++ ) {

				const q = Math.sqrt( x * x + y * y ) / r;
				if ( q > 1.7 ) continue;
				h[ ( Math.floor( cy ) + y + 2 * n ) % n * n + ( Math.floor( cx ) + x + 2 * n ) % n ] += deep * ( q < 1 ? q * q * 1.3 - 1 : 0.3 * ( 1 - smooth( q, 1, 1.7 ) ) );

			}

		}

		for ( let k = 0; k < h.length; k ++ ) {

			const tone = 1 + 0.16 * broad[ k ] + 0.2 * fine[ k ];
			s.tint( k, tone, tone, tone );
			s.rough[ k ] = 0.96;

		}

		const patch = s.noise( 5, 3, 0.55 ).map( v => 0.15 + smooth( v, - 0.1, 0.35 ) );
		s.stones( 150, 0.015, 0.075, { power: 2.5, vary: 0.25, warm: 0.04, light: 1.1, buried: 0.4 } );
		s.stones( 14000, 0.002, 0.013, { power: 2.4, vary: 0.32, warm: 0.04, light: 1.12, mask: patch } );

	},

	// A desert floor: grit with a single layer of wind-polished stones.
	pavement( s ) {

		earth( s, { depth: 0.012, grit: 3600, damp: 0.08 } );
		const patch = s.noise( 5, 3, 0.55 ).map( v => smooth( v, - 0.35, 0.25 ) );
		s.stones( 150, 0.025, 0.08, { power: 2.4, vary: 0.3, warm: 0.07, flat: 0.5, buried: 0.35, light: 0.8, mask: patch } );
		s.stones( 15000, 0.004, 0.024, { power: 2, vary: 0.38, warm: 0.08, flat: 0.45, buried: 0.2, light: 0.84, mask: patch } );

	},

	// Wind-packed snow with low scallops.
	snow( s ) {

		const { h, rough } = s, wx = s.noise( 3, 2, 0.5 ), drift = s.noise( 6, 4, 0.48 ), crust = s.noise( 22, 3, 0.5, true ), grain = s.noise( 256, 1 );
		for ( let k = 0; k < h.length; k ++ ) {

			const ridge = smooth( crust[ k ] + wx[ k ], - 0.1, 0.5 );
			h[ k ] = 0.034 * drift[ k ] + 0.005 * ridge + 0.0007 * grain[ k ];
			const t = 1 + 0.05 * drift[ k ] + 0.05 * grain[ k ] + 0.025 * ridge;
			s.tint( k, t * ( 1 + 0.05 * drift[ k ] ), t, t * ( 1 - 0.03 * drift[ k ] ) );
			rough[ k ] = 0.72 - 0.16 * ridge + 0.12 * grain[ k ];

		}

		// Light scatters inside snow, so its hollows stay bright.
		s.hollow = 0.3;

	},

	// Clear ice, crossed by healed white cracks and cloudy with bubbles.
	ice( s ) {

		const { h, rough } = s, wx = s.noise( 5, 4, 0.5 ), wy = s.noise( 5, 4, 0.5 ), cloud = s.noise( 7, 5, 0.6 ), fine = s.noise( 60, 3, 0.6 );
		const large = s.cells( 4, wx, wy, 0.7 ), small = s.cells( 13, wx, wy, 1.1 );
		for ( let k = 0; k < h.length; k ++ ) {

			const seam = Math.exp( - ( ( large.edge[ k ] / 0.035 ) ** 2 ) ), hair = Math.exp( - ( ( small.edge[ k ] / 0.03 ) ** 2 ) ) * smooth( cloud[ k ], - 0.2, 0.3 );
			const milk = smooth( cloud[ k ], - 0.25, 0.4 ), white = clamp( seam + hair * 0.7 + milk * 0.35, 0, 1 );
			h[ k ] = 0.022 * wx[ k ] + 0.008 * seam - 0.004 * hair + 0.0014 * fine[ k ] * ( 0.3 + milk );
			s.tint( k, mix( 0.5, 1.5, white ) + 0.06 * fine[ k ], mix( 0.8, 1.24, white ) + 0.05 * fine[ k ], mix( 0.96, 1.08, white ) + 0.04 * fine[ k ] );
			rough[ k ] = clamp( 0.17 + 0.42 * white + 0.1 * fine[ k ], 0.1, 0.9 );

		}

	},

	// Ash and cinders, light enough to pit and drift.
	cinder( s ) {

		earth( s, { depth: 0.022, grit: 0, damp: 0.2 } );
		s.stones( 420, 0.015, 0.07, { power: 2.6, vary: 0.4, warm: 0.08, flat: 0.75, buried: 0.25, light: 0.9, rough: 0.92 } );
		s.stones( 24000, 0.003, 0.014, { power: 1.8, vary: 0.5, warm: 0.08, flat: 0.75, buried: 0.1, rough: 0.95 } );

	},

	// Ropes and wrinkles on a flow that froze while it still moved.
	ropes( s ) {

		const { h, rough } = s, bend = s.noise( 3, 3, 0.55 ), lobes = s.noise( 5, 2, 0.5 ), fine = s.noise( 70, 3, 0.6 );
		const { edge, id } = s.cells( 4, bend, lobes, 0.9 );
		const turn = Float32Array.from( { length: 16 }, s.random );
		for ( let k = 0; k < h.length; k ++ ) {

			const wave = Math.sin( ( bend[ k ] * 4 + lobes[ k ] * 2.4 + fine[ k ] * 0.12 + turn[ id[ k ] ] * 4 ) * 6.3 );
			const rope = 1 - ( 1 - Math.abs( wave ) ) ** 2, seam = 1 - smooth( edge[ k ], 0, 0.12 );
			const size = smooth( lobes[ k ] + 0.6 * bend[ k ], - 0.25, 0.35 );
			h[ k ] = 0.05 * lobes[ k ] + 0.018 * rope * size - 0.05 * seam + 0.002 * fine[ k ];
			const t = ( 1 + 0.24 * ( rope - 0.6 ) * size + 0.16 * fine[ k ] ) * ( 1 - 0.5 * seam );
			s.tint( k, t, t, t * 1.02 );
			// Chilled glass on top still catches the light.
			rough[ k ] = 0.62 + 0.2 * fine[ k ] + 0.2 * seam;

		}

	},

	// Crust over molten rock. Distant pixels average the open cracks, so a
	// lake glows as brightly from the air as it does underfoot.
	crust( s ) {

		const { h, rough } = s, broad = s.noise( 4, 4, 0.5 ), fine = s.noise( 46, 4, 0.6 ), rope = s.noise( 6, 2, 0.5 );
		const { open, tone, id } = plates( s, { count: 5, gap: 0.12, dome: 0.075, warp: 0.4 } );
		const minor = plates( s, { count: 13, gap: 0.09, dome: 0.014, warp: 0.6 } );
		const molten = s.molten = new Float32Array( h.length );
		for ( let k = 0; k < h.length; k ++ ) {

			const shut = 1 - open[ k ], wave = Math.abs( Math.sin( rope[ k ] * 21 + fine[ k ] * 0.9 + tone[ id[ k ] ] * 9 ) ) * smooth( broad[ k ], - 0.2, 0.3 );
			h[ k ] += shut * ( 0.022 * broad[ k ] + 0.007 * wave + 0.004 * fine[ k ] );
			const t = ( 1 + 0.5 * ( tone[ id[ k ] ] - 0.5 ) + 0.24 * fine[ k ] + 0.15 * wave ) * ( 0.35 + 0.65 * shut ) * ( 1 - 0.35 * minor.open[ k ] );
			s.tint( k, t * 1.02, t, t );
			rough[ k ] = 0.72 + 0.12 * fine[ k ];
			molten[ k ] = open[ k ] ** 1.4 * ( 0.82 + 0.5 * fine[ k ] ) + 0.4 * minor.open[ k ] ** 2 * smooth( broad[ k ], - 0.1, 0.4 );

		}

	},

	// Worn hills seen from the air: gullies, spurs and washes. Used at tens to
	// thousands of metres, where no stone or blade can be made out.
	relief( s ) {

		const { n, h } = s, wx = s.noise( 3, 4, 0.5 ), wy = s.noise( 3, 4, 0.5 );
		const height = new Float32Array( n * n ), steep = new Float32Array( n * n );
		const at = ( field, x, y ) => {

			const i = Math.floor( x ), j = Math.floor( y ), u = x - i, v = y - j;
			const a = ( ( j % n ) + n ) % n * n, b = ( ( ( j + 1 ) % n ) + n ) % n * n, c = ( ( i % n ) + n ) % n, d = ( c + 1 ) % n;
			return mix( mix( field[ a + c ], field[ a + d ], u ), mix( field[ b + c ], field[ b + d ], u ), v );

		};

		for ( let o = 0, cells = 4, size = 1; o < 6; o ++, cells *= 2, size *= 0.5 ) {

			const octave = s.noise( cells, 1 ), push = n * 0.03;
			for ( let y = 0, k = 0; y < n; y ++ ) for ( let x = 0; x < n; x ++, k ++ ) {

				const v = at( octave, x + wx[ k ] * push, y + wy[ k ] * push );
				// Streams cut where bands cross zero, and cut less on slopes.
				const cut = Math.sqrt( v * v + 0.002 ), w = 1 / ( 1 + steep[ k ] * 1.6 );
				height[ k ] += size * w * ( cut * 1.7 - 0.45 );
				steep[ k ] += size * Math.abs( v ) * 1.3;

			}

		}

		for ( let k = 0; k < h.length; k ++ ) h[ k ] = height[ k ] * 0.2;

	}

};

function leaf( s, radius, tone, rise, mask = null, above = 0 ) {

	const { n, random, h, rgb } = s, r = radius * n / TILE, cx = random() * n, cy = random() * n;
	const at = Math.floor( cy ) * n + Math.floor( cx );
	if ( mask && mask[ at ] < above ) return;
	const a = random() * Math.PI * 2, c = Math.cos( a ), d = Math.sin( a ), slim = 0.4 + 0.3 * random(), light = 0.75 + 0.5 * random();
	const tx = random() - 0.5, ty = random() - 0.5, root = h[ at ] + rise * ( 0.5 + random() );
	for ( let y = - Math.ceil( r ); y <= r; y ++ ) for ( let x = - Math.ceil( r ); x <= r; x ++ ) {

		const u = ( x * c + y * d ) / r, v = ( y * c - x * d ) / r;
		const half = slim * ( 1 - u * u ) * ( 1 + 0.35 * u );
		if ( Math.abs( v ) > half ) continue;
		const k = ( Math.floor( cy ) + y + n ) % n * n + ( Math.floor( cx ) + x + n ) % n;
		// A crease along the middle, and curled edges.
		const z = root + radius * ( 0.35 * u * tx + 0.5 * v * ty + 0.5 * Math.abs( v ) );
		if ( z < h[ k ] ) continue;
		h[ k ] = z;
		const shade = light * ( Math.abs( v ) < 0.06 ? 1.25 : 1 - 0.25 * Math.abs( v ) / slim );
		for ( let i = 0; i < 3; i ++ ) rgb[ k * 3 + i ] = tone[ i ] * shade;

	}

}

function blurred( field, n, radius ) {

	const out = Float32Array.from( field ), line = new Float32Array( n );
	for ( let pass = 0; pass < 2; pass ++ ) for ( const [ step, stride ] of [ [ 1, n ], [ n, 1 ] ] ) {

		for ( let k = 0; k < n; k ++ ) {

			const start = k * stride;
			let sum = 0;
			for ( let i = 0; i < n; i ++ ) line[ i ] = out[ start + i * step ];
			for ( let i = - radius; i <= radius; i ++ ) sum += line[ ( i + n ) % n ];
			for ( let i = 0; i < n; i ++ ) {

				out[ start + i * step ] = sum / ( 2 * radius + 1 );
				sum += line[ ( i + radius + 1 ) % n ] - line[ ( i - radius + n ) % n ];

			}

		}

	}

	return out;

}

// Linear value to an sRGB byte, through a table.
const encode = new Uint8Array( 4097 );
for ( let i = 0; i <= 4096; i ++ ) {

	const v = i / 4096;
	encode[ i ] = Math.round( 255 * ( v <= 0.0031308 ? v * 12.92 : 1.055 * v ** ( 1 / 2.4 ) - 0.055 ) );

}

const decode = v => {

	v /= 255;
	return v <= 0.04045 ? v / 12.92 : ( ( v + 0.055 ) / 1.055 ) ** 2.4;

};

// Mean colour sits at this linear value, leaving room for lighter grains.
export const MIDDLE = 0.36;

/**
 * Bake one material. Returns two RGBA layers of n x n bytes:
 * colour: colour relative to its own mean, in sRGB around MIDDLE, and height;
 * normal: slope along x and y around 0.5, roughness, and molten rock.
 * steep is the slope that one full step of those two channels stands for.
 */
export function bakeGround( kind, n, seed ) {

	const s = new Sheet( n, seed ^ Math.imul( kind.length * 31 + kind.charCodeAt( 0 ) * 7 + kind.charCodeAt( 1 ), 0x9e3779b1 ), 0.9 );
	recipes[ kind ]( s );
	const { h, rgb, rough } = s, total = n * n, pixel = TILE / n;
	const wide = blurred( h, n, Math.max( 1, Math.round( n / 64 ) ) ), tight = blurred( h, n, Math.max( 1, Math.round( n / 256 ) ) );
	const colour = new Uint8Array( total * 4 ), normal = new Uint8Array( total * 4 );

	// Cracks and the feet of stones see less of the sky.
	let spread = 0;
	for ( let k = 0; k < total; k ++ ) spread += ( h[ k ] - wide[ k ] ) ** 2;
	spread = 1 / Math.max( 1e-5, Math.sqrt( spread / total ) );
	const open = new Float32Array( total ), mean = [ 0, 0, 0 ];
	for ( let k = 0; k < total; k ++ ) {

		open[ k ] = 1 + s.hollow * ( clamp( 1 + 0.17 * spread * ( h[ k ] - wide[ k ] ) + 0.1 * spread * ( h[ k ] - tight[ k ] ), 0.3, 1.35 ) - 1 );
		for ( let i = 0; i < 3; i ++ ) mean[ i ] += rgb[ k * 3 + i ] = Math.max( 0.02, rgb[ k * 3 + i ] ) * open[ k ];

	}

	// Rounding and clipping shift the mean. Measure what is stored and correct
	// it, so that a distant pixel shows exactly the colour it was given.
	const gain = mean.map( m => MIDDLE * total / m );
	for ( let pass = 0; pass < 2; pass ++ ) {

		const stored = [ 0, 0, 0 ];
		for ( let k = 0; k < total; k ++ ) for ( let i = 0; i < 3; i ++ ) {

			const v = encode[ Math.round( 4096 * Math.min( 1, rgb[ k * 3 + i ] * gain[ i ] ) ) ];
			colour[ k * 4 + i ] = v;
			if ( pass === 0 ) stored[ i ] += decode( v );

		}

		if ( pass === 0 ) for ( let i = 0; i < 3; i ++ ) gain[ i ] *= MIDDLE * total / stored[ i ];

	}

	// Store height by rank, so any two materials interlock evenly.
	const order = new Uint32Array( 1024 );
	let low = Infinity, high = - Infinity;
	for ( let k = 0; k < total; k ++ ) {

		if ( h[ k ] < low ) low = h[ k ];
		if ( h[ k ] > high ) high = h[ k ];

	}

	const bin = 1023 / Math.max( 1e-6, high - low );
	for ( let k = 0; k < total; k ++ ) order[ Math.floor( ( h[ k ] - low ) * bin ) ] ++;
	for ( let i = 1; i < 1024; i ++ ) order[ i ] += order[ i - 1 ];

	const sx = new Float32Array( total ), sy = new Float32Array( total );
	let square = 0;
	for ( let y = 0, k = 0; y < n; y ++ ) {

		const up = ( y + n - 1 ) % n * n, down = ( y + 1 ) % n * n;
		for ( let x = 0; x < n; x ++, k ++ ) {

			const left = y * n + ( x + n - 1 ) % n, right = y * n + ( x + 1 ) % n;
			sx[ k ] = ( h[ right ] - h[ left ] ) / ( 2 * pixel );
			sy[ k ] = ( h[ down + x ] - h[ up + x ] ) / ( 2 * pixel );
			square += sx[ k ] ** 2 + sy[ k ] ** 2;

		}

	}

	// Spend all eight bits on the slopes this material really has.
	const steep = Math.min( 2.4, 3.2 * Math.sqrt( square / total / 2 ) );
	for ( let k = 0; k < total; k ++ ) {

		colour[ k * 4 + 3 ] = 255 * order[ Math.floor( ( h[ k ] - low ) * bin ) ] / total;
		normal[ k * 4 ] = Math.round( 127.5 + 127.5 * clamp( sx[ k ] / steep, - 1, 1 ) );
		normal[ k * 4 + 1 ] = Math.round( 127.5 + 127.5 * clamp( sy[ k ] / steep, - 1, 1 ) );
		normal[ k * 4 + 2 ] = 255 * clamp( rough[ k ], 0.04, 1 );
		normal[ k * 4 + 3 ] = s.molten ? 255 * clamp( s.molten[ k ], 0, 1 ) : 0;

	}

	return { colour, normal, steep: steep * s.bump };

}

export const kinds = Object.keys( recipes );

// Inside a worker, bake each requested layer and hand it straight back.
if ( typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope ) {

	self.onmessage = ( { data: { list, size, seed } } ) => {

		for ( const [ layer, kind ] of list.entries() ) {

			const { colour, normal, steep } = bakeGround( kind, size, seed );
			self.postMessage( { layer, colour, normal, steep }, [ colour.buffer, normal.buffer ] );

		}

	};

}
