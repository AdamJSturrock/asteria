import * as THREE from 'three/webgpu';
import { ImprovedNoise } from '../math/ImprovedNoise.js';

// Invert the *rebased* globe orientation, including orbital spin and tilt.
// Tangent coordinates are metres on the same curved surface used for contact.
export function createGeography( { planet, radius, globe, albedo } ) {

	const inverse = globe.quaternion.clone().invert();
	const normal = new THREE.Vector3();
	const uv = new THREE.Vector2();
	const atlas = albedo.userData.geography;
	// The orbital material may gain resolution after flight starts. The
	// landing site always uses the same source field for contact and tint.
	const preview = atlas?.reference || albedo.userData.oceanMask.image;
	const relief = atlas?.elevation;
	const ground = atlas?.ground?.pixels ? atlas.ground : preview;
	const { width, height } = preview;
	const mask = preview.mask || preview.data;
	const surface = preview.surface || atlas?.surface;
	const pixels = ground.pixels || atlas?.pixels;
	const tintColor = new THREE.Color( planet.color );
	const { clamp, lerp } = THREE.MathUtils;

	function uvAt( x, z, target ) {

		normal.set( x, Math.sqrt( Math.max( 0, radius * radius - x * x - z * z ) ), z ).normalize().applyQuaternion( inverse );
		// SphereGeometry starts at -X. U grows from +Z towards +X, V towards +Y.
		const u = 0.5 - Math.atan2( normal.z, normal.x ) / ( 2 * Math.PI );
		return target.set( u - Math.floor( u ), 0.5 + Math.atan2( normal.y, Math.sqrt( normal.x * normal.x + normal.z * normal.z ) ) / Math.PI );

	}

	uvAt( 0, 0, uv );
	const latitude = ( uv.y - 0.5 ) * 180;
	const longitude = ( uv.x - 0.5 ) * 360;

	// Quantise the planet-fixed unit vector, not the camera attitude or atlas
	// resolution. A detail promotion, camera roll or seam crossing keeps the site.
	const seed = ( planet.seed ^ Math.imul( Math.round( normal.x * 48 ), 73856093 ) ^
		Math.imul( Math.round( normal.y * 48 ), 19349663 ) ^ Math.imul( Math.round( normal.z * 48 ), 83492791 ) ) >>> 0;

	// Only ocean worlds have synthetic bathymetry. Sample a seeded 3D
	// field on the sphere so a shelf survives re-entry, spin and map seams.
	const ocean = planet.surface === 'ocean' && ! relief;
	const floor = new THREE.Vector3();
	const ridges = ocean ? new ImprovedNoise() : null;
	const ox = ( planet.seed & 1023 ) / 4;
	const oy = ( planet.seed >>> 10 & 1023 ) / 4;
	const oz = ( planet.seed >>> 20 ) / 16;

	function field( scale ) {

		return ridges.noise( floor.x / scale + ox, floor.y / scale + oy, floor.z / scale + oz );

	}

	function bathymetry( depth ) {

		const { smoothstep } = THREE.MathUtils;
		const fold = field( 1760 );
		const plates = field( 18500 ) + 0.13 * field( 4800 );
		const edge = smoothstep( plates, - 0.16, 0.23 );
		const fault = Math.abs( field( 9260 ) + fold * 0.045 );
		const trench = 1 - smoothstep( fault, 0.012, 0.175 );
		const ridge = 1 - smoothstep( Math.abs( fold ), 0.03, 0.32 );
		const shelf = 222 + 154 * fold - 82 * ridge;
		const abyss = 370 + 4700 * depth / ( depth + 2800 );
		const basin = abyss * ( 1 - 0.19 * ridge ) + 2480 * trench;
		// Retain the original waterline and tidal shallows. Continental
		// shelves descend into basins crossed by ridges and fault trenches.
		return lerp( depth, lerp( shelf, basin, edge ), smoothstep( depth, 36, 510 ) );

	}

	// Both geography arrays start at the north pole. Match linear texture
	// filtering at texel centres, wrapping only in longitude.
	let a, b, c, d, fx, fy, cap;
	let lastX = NaN, lastZ = NaN, lastWidth = 0, lastHeight = 0;

	function locate( x, z, grid ) {

		const { width, height } = grid;
		if ( x !== lastX || z !== lastZ ) {

			lastX = x;
			lastZ = z;
			uvAt( x, z, uv );
			if ( ocean ) floor.copy( normal ).multiplyScalar( radius );

		} else if ( width === lastWidth && height === lastHeight ) return;
		lastWidth = width;
		lastHeight = height;
		// All meridians meet at one point. Blend the outer half texel
		// into a single value instead of pinching a whole row to a cliff.
		cap = 1 - THREE.MathUtils.smoothstep( Math.min( uv.y, 1 - uv.y ) * height, 0, 0.5 );
		const px = uv.x * width - 0.5;
		const py = clamp( ( 1 - uv.y ) * height - 0.5, 0, height - 1 );
		const i = Math.floor( px ), j = Math.floor( py );
		const left = i < 0 ? width - 1 : i, right = left + 1 === width ? 0 : left + 1;
		const row = j * width, next = Math.min( j + 1, height - 1 ) * width;
		a = row + left;
		b = row + right;
		c = next + left;
		d = next + right;
		fx = px - i;
		fy = py - j;

	}

	function interpolate( tl, tr, bl, br ) {

		return lerp( lerp( tl, tr, fx ), lerp( bl, br, fx ), fy );

	}

	// The packed mask is a DataTexture, stored south row first.
	function maskOffset( i ) {

		return ( ( height - 1 - Math.floor( i / width ) ) * width + i % width ) * 4;

	}

	function elevation( i ) {

		if ( surface ) return surface[ i ];
		const m = maskOffset( i );
		return ( mask[ m + 3 ] * 1800 - mask[ m ] * 450 ) / Math.max( 1, 255 - mask[ m + 2 ] );

	}

	// A regional grid includes both endpoints. Fade inside its border
	// so a coarse triangle and a fine triangle sample the same surface.
	const patch = relief?.patch;
	function regionalHeight( base ) {

		const { west, north, width, height, samplesPerDegree, data } = patch;
		const x = ( uv.x * 360 - 180 - west ) * samplesPerDegree;
		const y = ( north + 90 - uv.y * 180 ) * samplesPerDegree;
		const margin = Math.min( x, y, width - 1 - x, height - 1 - y );
		if ( margin <= 0 ) return base;
		const i = Math.floor( x ), j = Math.floor( y ), k = j * width + i;
		const first = lerp( data[ k ], data[ k + 1 ], x - i );
		const last = lerp( data[ k + width ], data[ k + width + 1 ], x - i );
		return lerp( base, lerp( first, last, y - j ), THREE.MathUtils.smoothstep( margin, 0, 0.14 * samplesPerDegree ) );

	}

	const poles = [];
	function polarHeight( h, grid, data ) {

		if ( cap === 0 ) return h;
		const row = uv.y > 0.5 ? 0 : grid.height - 1;
		// The reference atlas and Earth relief are fixed for this frame.
		// Legacy callers supplying a live surface may edit it in place.
		if ( poles[ row ] === undefined || ( ! data && ! atlas?.reference ) ) {

			let total = 0;
			const start = row * grid.width;
			for ( let i = start; i < start + grid.width; i ++ ) total += data ? data[ i ] : elevation( i );
			poles[ row ] = total / grid.width;

		}

		return lerp( h, poles[ row ], cap );

	}

	function heightAt( x, z ) {

		if ( relief?.data ) {

			locate( x, z, relief );
			const h = relief.data;
			const height = polarHeight( interpolate( h[ a ], h[ b ], h[ c ], h[ d ] ), relief, h );
			return patch?.data ? regionalHeight( height ) : height;

		}

		locate( x, z, preview );
		const h = polarHeight( interpolate( elevation( a ), elevation( b ), elevation( c ), elevation( d ) ), preview );
		return ocean && h < - 36 ? - bathymetry( - h ) : h;

	}

	// Channels of the packed mask, 0 to 1: how much of the surrounding map is
	// open sea, and how much is molten rock that glows in orbit.
	function channel( x, z, n ) {

		if ( ! mask ) return 0;
		locate( x, z, preview );
		return interpolate( mask[ maskOffset( a ) + n ], mask[ maskOffset( b ) + n ],
			mask[ maskOffset( c ) + n ], mask[ maskOffset( d ) + n ] ) / 255;

	}

	const seaAt = ( x, z ) => channel( x, z, 0 );
	const glowAt = ( x, z ) => planet.surface === 'lava' ? channel( x, z, 1 ) : 0;

	// Heights that split this planet's dry land into plains, middle ground and
	// highlands. Rows near the poles cover less ground, so they count for less.
	function quantiles( ...shares ) {

		const grid = relief?.data ? relief : preview, heights = relief?.data;
		const wet = planet.surface === 'earth' || planet.surface === 'ocean';
		const rows = Math.min( grid.height, 128 ), columns = Math.min( grid.width, 256 );
		// Count the land in 25 m steps between - 12 and 12 km.
		const bins = new Float64Array( 960 );
		let total = 0;
		for ( let j = 0; j < rows; j ++ ) {

			const weight = Math.sin( ( j + 0.5 ) / rows * Math.PI ), row = Math.floor( ( j + 0.5 ) * grid.height / rows ) * grid.width;
			for ( let i = 0; i < columns; i ++ ) {

				const k = row + Math.floor( i * grid.width / columns ), h = heights ? heights[ k ] : elevation( k );
				if ( wet && h <= 0 ) continue;
				bins[ clamp( Math.floor( h / 25 ) + 480, 0, 959 ) ] += weight;
				total += weight;

			}

		}

		return shares.map( share => {

			let i = 0, sum = bins[ 0 ];
			while ( i < 959 && sum < share * total ) sum += bins[ ++ i ];
			return total ? ( i - 479.5 ) * 25 : 0;

		} );

	}

	// Recover surface colour before blending texels in linear light. Cache
	// adjacent samples across a scanline instead of decoding a full 2K map.
	const slots = ground.width * 2;
	const keys = new Int32Array( slots ).fill( - 1 );
	const rgb = new Float32Array( slots * 3 );

	function decode( i ) {

		const slot = i % slots;
		const offset = slot * 3;
		if ( keys[ slot ] !== i ) {

			const cloud = ground === preview ? Math.min( 0.93, mask[ maskOffset( i ) + 2 ] / 255 ) : 0;
			const gain = 1 / ( 255 * ( 1 - cloud ) );
			tintColor.setRGB(
				clamp( ( pixels[ i * 4 ] - cloud * 244 ) * gain, 0, 1 ),
				clamp( ( pixels[ i * 4 + 1 ] - cloud * 249 ) * gain, 0, 1 ),
				clamp( ( pixels[ i * 4 + 2 ] - cloud * 255 ) * gain, 0, 1 ),
				THREE.SRGBColorSpace
			);
			tintColor.toArray( rgb, offset );
			keys[ slot ] = i;

		}

		return offset;

	}

	const caps = [];
	function polarTint( row ) {

		if ( caps[ row ] ) return caps[ row ];
		const sum = new THREE.Color( 0 );
		const start = row * ground.width;
		for ( let i = start; i < start + ground.width; i ++ ) {

			const offset = decode( i );
			sum.r += rgb[ offset ];
			sum.g += rgb[ offset + 1 ];
			sum.b += rgb[ offset + 2 ];

		}

		caps[ row ] = sum.multiplyScalar( 1 / ground.width );
		return caps[ row ];

	}

	function tint( x, z, color, amount = 1 ) {

		if ( amount <= 0 ) return color;
		if ( pixels ) {

			locate( x, z, ground );
			const pole = cap > 0 ? polarTint( uv.y > 0.5 ? 0 : ground.height - 1 ) : null;
			const tl = decode( a ), tr = decode( b ), bl = decode( c ), br = decode( d );
			tintColor.setRGB(
				interpolate( rgb[ tl ], rgb[ tr ], rgb[ bl ], rgb[ br ] ),
				interpolate( rgb[ tl + 1 ], rgb[ tr + 1 ], rgb[ bl + 1 ], rgb[ br + 1 ] ),
				interpolate( rgb[ tl + 2 ], rgb[ tr + 2 ], rgb[ bl + 2 ], rgb[ br + 2 ] )
			);
			if ( pole ) tintColor.lerp( pole, cap );

		}

		return color.lerp( tintColor, amount );

	}

	// The colour of the nearest dry land, about 150 km to a cell. One texel of
	// the map can hold beach, hills and open water at once, so along a coast
	// its own colour says little about the ground.
	let inland = null;
	const broad = { width: 256, height: 128 }, mixed = new THREE.Color();
	function readInland() {

		const { width: w, height: h } = broad, share = new Float32Array( w * h );
		let colours = new Float32Array( w * h * 3 ), weights = share;
		for ( let j = 0, k = 0; j < h; j ++ ) {

			for ( let i = 0; i < w; i ++, k ++ ) {

				for ( const [ s, t ] of [[ 0.25, 0.25 ], [ 0.75, 0.75 ]] ) {

					const across = ( i + s ) / w, down = ( j + t ) / h;
					const sea = mask[ maskOffset( Math.floor( down * height ) * width + Math.floor( across * width ) ) ] / 255;
					const dry = ( 1 - sea ) ** 6;
					if ( dry < 0.05 ) continue;
					const at = decode( Math.floor( down * ground.height ) * ground.width + Math.floor( across * ground.width ) );
					for ( let n = 0; n < 3; n ++ ) colours[ k * 3 + n ] += dry * rgb[ at + n ];
					share[ k ] += dry;

				}

			}

		}

		// Spread land colours out to sea, a cell at a time.
		for ( let pass = 0; pass < 5; pass ++ ) {

			const next = colours.slice(), gained = weights.slice();
			for ( let j = 0, k = 0; j < h; j ++ ) for ( let i = 0; i < w; i ++, k ++ ) {

				if ( weights[ k ] > 0.25 ) continue;
				for ( const [ x, y ] of [[ 1, 0 ], [ - 1, 0 ], [ 0, 1 ], [ 0, - 1 ]] ) {

					if ( j + y < 0 || j + y >= h ) continue;
					const q = ( j + y ) * w + ( i + x + w ) % w;
					for ( let n = 0; n < 3; n ++ ) next[ k * 3 + n ] += 0.25 * colours[ q * 3 + n ];
					gained[ k ] += 0.25 * weights[ q ];

				}

			}

			colours = next;
			weights = gained;

		}

		inland = { colours, weights };

	}

	// As tint, but along a coast it asks the land next door.
	function landTint( x, z, color, amount = 1 ) {

		const sea = seaAt( x, z );
		if ( sea < 0.01 || ! pixels || ! mask ) return tint( x, z, color, amount );
		if ( ! inland ) readInland();
		const own = tint( x, z, mixed, 1 ).clone();
		locate( x, z, broad );
		const { colours, weights } = inland;
		const total = interpolate( weights[ a ], weights[ b ], weights[ c ], weights[ d ] );
		// Far from any land there is nothing to ask.
		if ( total < 1e-4 ) return color.lerp( own, amount * ( 1 - sea ) ** 2 );
		const part = n => interpolate( colours[ 3 * a + n ], colours[ 3 * b + n ], colours[ 3 * c + n ], colours[ 3 * d + n ] ) / total;
		mixed.setRGB( part( 0 ), part( 1 ), part( 2 ) );
		return color.lerp( own.lerp( mixed, THREE.MathUtils.smoothstep( sea, 0.01, 0.12 ) ), amount );

	}

	// How far the land has turned from leaf to dust, 0 to 1, judged by the
	// hue the map gives the nearest dry land. A dry belt keeps its trees by
	// the rivers and its green along the water.
	const living = ( planet.surface === 'earth' || planet.surface === 'ocean' ) && pixels && mask;
	const leaf = new THREE.Color( planet.foliage?.orbit ?? 0x416b42 ), dust = new THREE.Color( 0xd3a369 );
	const hue = c => c.multiplyScalar( 1 / Math.max( 1e-4, 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b ) );
	hue( leaf );
	hue( dust ).sub( leaf );
	const span = dust.r * dust.r + dust.g * dust.g + dust.b * dust.b, land = new THREE.Color();
	function drynessAt( x, z ) {

		if ( ! living ) return 0;
		hue( landTint( x, z, land.setRGB( 0, 0, 0 ) ) ).sub( leaf );
		// Farmland and dry grass sit halfway, and still grow trees.
		return THREE.MathUtils.smoothstep( ( land.r * dust.r + land.g * dust.g + land.b * dust.b ) / span, 0.45, 0.92 );

	}

	return { seed, latitude, longitude, measured: !! relief, uvAt, heightAt, seaAt, glowAt, quantiles, tint, landTint, drynessAt };

}
