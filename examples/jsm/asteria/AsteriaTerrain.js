import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { PERIOD, createGround } from './AsteriaGround.js';
import { createRelief } from './AsteriaRelief.js';
import { applyDistantWater } from './AsteriaWater.js';
import { applyRivers, createBasin, findBanks } from './AsteriaRivers.js';
import { applyShore, hasLiquidOcean } from './AsteriaShore.js';
import { wearOf } from './AsteriaWear.js';

// X and Z are tangent-plane metres. Keep one absolute height function for
// contact, vegetation, shoreline depth and all levels of the terrain mesh.
export function createTerrain( { scene, planet, radius, seed, geography, natural = false } ) {

	const surface = planet.surface;
	const ocean = surface === 'ocean';
	const wet = hasLiquidOcean( surface );
	const icy = surface === 'ice';
	const desert = surface === 'desert' || surface === 'cloud';
	const lava = surface === 'lava';
	const lattice = new Float32Array( 512 * 512 );
	let state = ( natural ? planet.seed ?? seed : geography?.seed ?? seed ) >>> 0;

	for ( let i = 0; i < lattice.length; i ++ ) {

		state = ( Math.imul( state, 1664525 ) + 1013904223 ) >>> 0;
		lattice[ i ] = state / 2147483648 - 1;

	}

	function noise( x, z, mask = 511 ) {

		const i = Math.floor( x ), j = Math.floor( z );
		const a = i & mask, b = ( i + 1 ) & mask;
		const c = ( j & mask ) << 9, d = ( ( j + 1 ) & mask ) << 9;
		x -= i;
		z -= j;
		x *= x * ( 3 - 2 * x );
		z *= z * ( 3 - 2 * z );
		return ( lattice[ c + a ] * ( 1 - x ) + lattice[ c + b ] * x ) * ( 1 - z ) +
			( lattice[ d + a ] * ( 1 - x ) + lattice[ d + b ] * x ) * z;

	}

	const smooth = THREE.MathUtils.smoothstep;
	const valley = ocean ? 1.28 : 1;
	const reach = Math.min( radius * 0.52, 1800000 );

	// Recover the globe's three planet-fixed axes once. Reconstructing the
	// sphere in XYZ avoids a longitude seam and a per-vertex UV round trip.
	const point = new THREE.Vector3();
	const axes = new THREE.Matrix3();
	if ( geography ) {

		const uv = new THREE.Vector2();
		const axis = ( x, z ) => {

			geography.uvAt( x, z, uv );
			const lon = ( 0.5 - uv.x ) * Math.PI * 2, lat = ( uv.y - 0.5 ) * Math.PI;
			return new THREE.Vector3( Math.cos( lat ) * Math.cos( lon ), Math.sin( lat ), Math.cos( lat ) * Math.sin( lon ) );

		};

		axes.setFromMatrix4( new THREE.Matrix4().makeBasis( axis( radius, 0 ), axis( 0, 0 ), axis( 0, radius ) ) );

	}

	let px2 = 0, py2 = 0, pz2 = 0;
	function locate( x, z ) {

		point.set( x, Math.sqrt( Math.max( 0, radius * radius - x * x - z * z ) ), z ).applyMatrix3( axes );
		const inv = 1 / Math.max( 1e-6, point.x * point.x + point.y * point.y + point.z * point.z );
		px2 = point.x * point.x * inv;
		py2 = point.y * point.y * inv;
		pz2 = point.z * point.z * inv;

	}

	// Ground coordinates lie on a plane facing the nearest of 26 directions:
	// the faces, edges and corners of a cube around the planet. Every arrival
	// picks the same plane, and it is never tilted enough to smear a stone.
	const frame = { east: new THREE.Vector3( 1, 0, 0 ), south: new THREE.Vector3( 0, 0, 1 ) };
	const inward = axes.clone().transpose();
	const origin = new THREE.Vector2();
	if ( natural ) {

		locate( 0, 0 );
		const up = point.clone().normalize(), best = new THREE.Vector3(), spot = new THREE.Vector3();
		let nearest = - 1;
		for ( let i = 1; i < 27; i ++ ) {

			spot.set( i % 3 - 1, Math.floor( i / 3 ) % 3 - 1, Math.floor( i / 9 ) - 1 );
			if ( spot.lengthSq() === 0 ) continue;
			const facing = spot.normalize().dot( up );
			if ( facing <= nearest ) continue;
			nearest = facing;
			best.copy( spot );

		}

		frame.east.set( Math.abs( best.y ) > 0.9 ? 1 : 0, Math.abs( best.y ) > 0.9 ? 0 : 1, 0 ).cross( best ).normalize();
		frame.south.crossVectors( frame.east, best );
		// Drop whole squares before conversion to float32. That keeps texels
		// steady at planet-sized coordinates.
		origin.set( point.dot( frame.east ), point.dot( frame.south ) ).divideScalar( PERIOD ).round().multiplyScalar( PERIOD );

	}

	// Squared normal components sum to one. Each projection contributes
	// most where it is tangent to the sphere, including at either pole.
	function planetNoise( period ) {

		const inv = 1 / period, x = point.x * inv, y = point.y * inv, z = point.z * inv;
		return px2 * noise( y + 41, z ) + py2 * noise( z + 73, x ) + pz2 * noise( x + 17, y );

	}

	function climate( x, z ) {

		if ( ! natural ) return noise( x / 63 + 2, z / 63 ) + 0.42 * noise( x / 13, z / 13 );
		locate( x, z );
		return planetNoise( 63 ) + 0.42 * planetNoise( 13 );

	}

	// The map from orbit places coasts and highlands. Ranges, hills and dunes
	// finer than its texels stand on top of it, fixed to the planet.
	const [ low, high ] = geography ? geography.quantiles( 0.15, 0.85 ) : [ 0, 1 ];
	const relief = geography ? createRelief( { surface, seed: planet.seed ?? seed, low, high, gravity: planet.gravity, finest: geography.measured ? 20000 : undefined } ) : null;

	function mappedElevation( x, z, limit ) {

		const mapped = geography.heightAt( x, z );
		const melt = lava ? geography.glowAt( x, z ) : 0;
		locate( x, z );
		return relief.raise( point.x, point.y, point.z, mapped, limit, melt );

	}

	function guidedElevation( x, z, limit = 0 ) {

		const d = Math.sqrt( x * x + z * z );
		const landing = smooth( d, 6, 105 );
		const warp = noise( x / 140 + 42, z / 140 );
		const rolling = noise( x / 35, z / 35 + 26 );
		const grain = noise( x / 7, z / 7 ) * 0.34 + noise( x / 1.9, z / 1.9 ) * 0.07;
		const meadow = 12 + ( wet ? 0.127 * z : 0.036 * z ) + landing * ( 4 * warp + 2.4 * rolling ) + grain;
		if ( d < 65 ) return meadow;

		// Two unequal headlands frame a fjord. At higher elevations they
		// dissolve into the same folded ridges as the surrounding continent.
		const a = x + 74 * warp + 21 * rolling;
		const b = z + 50 * noise( x / 121, z / 179 );
		const basin = Math.max( 0, - b );
		const shore = Math.abs( a + 0.08 * b ) - valley * ( 102 + basin * 0.44 ) +
			Math.max( 0, b ) * 0.85 + Math.max( 0, basin - 1600 ) * 0.86;
		const large = noise( x / 4200, z / 5100 ) + 0.39 * noise( x / 1450, z / 1730 );
		const inland = smooth( d, 1750, 7800 );
		const continent = wet ? ( large + 0.04 ) * 870 : 260 + large * 230;
		const foundation = ( 1 - inland ) * THREE.MathUtils.clamp( shore * 0.34, - 145, 385 ) + inland * continent;
		const rock = smooth( foundation, - 6, 135 );
		const ridge = 1 - Math.abs( noise( ( a + b * 0.54 ) / 990, ( b - a * 0.4 ) / 740 ) );
		const spine = 1 - Math.abs( noise( x / 87 + warp, z / 97 ) );
		const strata = 1 - Math.abs( noise( ( x - z ) / 26, ( x + z ) / 34 ) );
		const range = smooth( d, 120, 1320 ) * ( 425 + 350 * inland );
		const crags = ( ridge * ridge * ( 0.46 + spine * 0.15 ) + 0.032 * strata ) * range;
		const mound = foundation + rock * ( crags + 29 * warp + rolling * 11 );
		let h = THREE.MathUtils.lerp( meadow, wet ? mound : Math.max( 7, mound + 55 ),
			smooth( d, 65, 285 ) ) + grain * landing;

		if ( wet && d > 130 ) {

			// On ocean worlds, only the highest volcanic ridges break the
			// surface. Preserve the landing island and its sandy perimeter.
			if ( ocean && d > 185 ) {

				const swell = noise( x / 640 + 82, z / 570 ) + 0.42 * large;
				const islands = - 297 + 346 * swell + smooth( swell, 0.39, 0.92 ) *
					( 165 * ridge + 87 * spine + 42 * warp );
				h = THREE.MathUtils.lerp( h, islands, smooth( d, 185, 860 ) );

			}

			// A drowned valley opens out beyond the beach. Its uninterrupted
			// central channel fits the ship even at the narrowest headland.
			const north = - z;
			if ( north > 130 && north < 3400 ) {

				const span = 194 + 48 * warp + 14 * rolling + 85 * smooth( north, 360, 1500 );
				const banks = 1 - smooth( Math.abs( x ), span, span + 165 + 75 * spine );
				const channel = banks * smooth( north, 130, 328 ) * ( 1 - smooth( north, 2300, 3400 ) );
				const floor = - 270 + 27 * warp + 13 * rolling - 66 * ridge - 37 * spine;
				h = THREE.MathUtils.lerp( h, Math.min( h, floor ), channel );

			}

			if ( h < - 2 ) {

				// Low sand waves between fractured shelves and basalt spurs.
				const reef = smooth( rolling + warp * 0.45, 0.24, 0.91 );
				const bedrock = reef * ( 12 + 19 * strata + 6 * grain ) - 9 * ( 1 - strata );
				const sand = Math.sin( x * 0.82 + z * 1.47 + 8 * rolling ) * 0.13;
				h += bedrock * smooth( - h, 12, 90 ) + ( sand + grain ) * smooth( - h, 2, 10 );

			}

		}

		if ( geography && d > 3400 ) {

			// Beyond the prepared valley lies the same planet that free flight
			// shows, with its own coastlines and ranges.
			h = THREE.MathUtils.lerp( h, mappedElevation( x, z, limit ), smooth( d, 3400, 18000 ) );

		}

		return h * ( 1 - smooth( d, reach * 0.72, reach ) );

	}

	// Keep the hull and its landing gear on one shelf. Leave a metre of
	// level ground beyond the hull so the mesh can interpolate at its edge.
	const halfWidth = 56, halfLength = 70;
	// The outpost sits above the highest point beneath its deck. Sample its
	// uphill edge to leave headroom for a rising path under the access ramp.
	const approach = ! natural && surface === 'earth' ? Math.max( guidedElevation( 70, - 31 ),
		guidedElevation( 85, - 31 ), guidedElevation( 100, - 31 ) ) : Infinity;
	const meadow = ! natural && wet ? THREE.MathUtils.clamp( guidedElevation( 55, - 42 ), 6, 9 ) : 12;
	const shelf = Math.min( meadow, approach - 0.7 );

	function landingMargin( x, z ) {

		return natural ? Infinity : Math.max( Math.abs( x ) - halfWidth, Math.abs( z ) - halfLength );

	}

	// limit: the shortest wavelength, in metres, that the caller can use.
	function original( x, z, limit = 0 ) {

		if ( natural ) return mappedElevation( x, z, limit );

		const margin = landingMargin( x, z );
		if ( margin >= 45 ) return guidedElevation( x, z, limit );

		// Blend back to the original beach to the north and the outpost
		// deck at x = 70. Let the higher inland banks roll away gradually.
		const width = x > 0 ? 13 + 30 * smooth( Math.abs( z + 42 ), 11, 42 ) : 43;
		const length = wet && z < 0 ? 21 : 43;
		const dx = Math.max( 0, Math.abs( x ) - halfWidth - 1 ) / width;
		const dz = Math.max( 0, Math.abs( z ) - halfLength - 1 ) / length;
		const d2 = dx * dx + dz * dz;
		if ( d2 >= 1 ) return guidedElevation( x, z );

		const level = shelf + 0.012 * noise( x * 1.7, z * 1.7 ) + 0.009 * noise( x / 3, z / 3 );
		if ( d2 === 0 ) return level;
		const h = THREE.MathUtils.lerp( level, guidedElevation( x, z ), smooth( Math.sqrt( d2 ), 0, 1 ) );
		if ( surface === 'earth' && x > 57 && x < 70 && Math.abs( z + 42 ) < 6 ) {

			const path = THREE.MathUtils.lerp( level, approach, ( x - 57 ) / 13 );
			const edge = Math.max( smooth( x, 69, 70 ), smooth( Math.abs( z + 42 ), 2, 6 ) );
			return THREE.MathUtils.lerp( Math.min( h, path ), h, edge );

		}

		return h;

	}

	// Rivers wear their valleys into that ground once a survey is ready. Dry
	// worlds keep the valleys, fans and screes of old floods and slides.
	// Every caller reads the worn height: mesh, hull, plants and walker.
	const wear = wearOf( planet );
	const frost = wet || icy || ( planet.temperature ?? 300 ) < 255 && ( planet.air?.pressure ?? 0 ) > 1e-4;
	const basin = wear ? createBasin( { planet, radius, seed, natural, axes, base: ( x, z ) => original( x, z, wear.limit ), margin: landingMargin, wear, frost } ) : null;
	const river = { edge: Infinity, level: 0, width: 0, valley: Infinity, drift: 0, orig: 0 };
	let revision = 0, refresh = 0, woods = false;

	function elevation( x, z, limit = 0 ) {

		const h = river.orig = original( x, z, limit );
		return basin ? basin.shape( x, z, h, river, limit ) : h;

	}

	function survey( x, z, height, dt, parked ) {

		if ( ! basin?.advance( x, z, height, dt, parked ) ) return;
		revision ++;
		site.x = NaN;
		// Nothing has been drawn yet, or the ground is close. Replace every
		// ring at once. Otherwise spread the work over the next few frames.
		refresh = height < 6000 && parked ? Infinity : 0;

	}

	// Plants and stones ask for the biome of a spot, then its river, then its
	// height. Work that place out once.
	const site = { x: NaN, z: NaN, height: 0, edge: Infinity, dry: 0 };

	// Dry belts of a living world, as the map from orbit paints them. A
	// prepared valley in a desert is dry country too.
	function dryness( x, z ) {

		return wet && geography ? geography.drynessAt( x, z ) : 0;

	}

	function drynessAt( x, z ) {

		return x === site.x && z === site.z ? site.dry : dryness( x, z );

	}

	// Metres outside the nearest river, negative in the water.
	function riverAt( x, z ) {

		if ( x === site.x && z === site.z ) return site.edge;
		elevation( x, z );
		return river.edge;

	}

	function heightAt( x, z ) {

		const r2 = x * x + z * z;
		// Rationalized sagitta avoids cancellation near the landing point.
		return ( x === site.x && z === site.z ? site.height : elevation( x, z ) ) - r2 / ( radius + Math.sqrt( Math.max( 0, radius * radius - r2 ) ) );

	}

	// The most level dry ground nearby that fits the whole hull. Free flight
	// now crosses hills, where the spot below the ship is often a slope.
	function levelNear( x, z, reach = 700 ) {

		let best = { x, z, drop: Infinity }, least = Infinity;
		for ( let i = 0; i < 160; i ++ ) {

			const d = reach * Math.sqrt( i / 160 ), px = x + d * Math.cos( i * 2.399963 ), pz = z + d * Math.sin( i * 2.399963 );
			let lowest = Infinity, highest = - Infinity, dry = true;
			for ( let k = 0; k < 9 && dry; k ++ ) {

				const h = elevation( px + ( k % 3 - 1 ) * halfWidth, pz + ( Math.floor( k / 3 ) - 1 ) * halfLength );
				lowest = Math.min( lowest, h );
				highest = Math.max( highest, h );
				dry = ! wet || h > 1 && river.edge > 8;

			}

			// A nearer spot wins unless a farther one is clearly flatter.
			const cost = highest - lowest + d * 0.006;
			if ( ! dry || cost >= least ) continue;
			least = cost;
			best = { x: px, z: pz, drop: highest - lowest };

		}

		return best;

	}

	// Permanent snow starts lower towards the poles and on colder planets. It
	// reaches the sea where the map from orbit paints its white caps.
	const warmth = ( planet.temperature ?? 255 ) - 255;
	const cap = geography?.measured ? 0.97 : THREE.MathUtils.clamp( 0.89 + warmth * 0.0013, 0.5, 1.2 );
	const lines = { snow: 0, trees: 0 };
	function climateLines( x, z ) {

		// The prepared valley has low peaks with snow on them. Away from it the
		// uplands follow the climate of their latitude, as in free flight.
		const guided = natural ? 0 : 1 - smooth( Math.hypot( x, z ), 3400, 18000 );
		const snow = guided === 1 ? 0 : 5200 * ( 1 - ( Math.abs( point.y ) / radius / cap ) ** 2.6 ) + 30 * warmth;
		lines.snow = THREE.MathUtils.lerp( snow, 520, guided );
		lines.trees = THREE.MathUtils.lerp( snow * 0.62, 190, guided );
		lines.guided = guided;
		return lines;

	}

	function biomeAt( x, z ) {

		const h = site.height = elevation( x, z );
		site.x = x;
		site.z = z;
		site.edge = river.edge;
		site.dry = 0;
		if ( icy ) return 'Snow';
		if ( lava ) return 'Volcanic';
		if ( desert ) return 'Desert';
		if ( ! wet ) return 'Rock';
		if ( h < 0 ) return 'Ocean';
		if ( river.edge < 2.5 ) return 'River';
		if ( h < 3.6 ) return 'Beach';
		const { snow, trees, guided } = climateLines( x, z );
		if ( h > snow + 140 * guided ) return 'Snow';
		if ( h > trees + 95 * guided ) return 'Rock';
		// Trees follow the water across open country, and further from it
		// in a dry belt, where little else grows.
		site.dry = dryness( x, z );
		const watered = river.edge < 46 || river.valley < 30 + 130 * site.dry;
		if ( natural && relief.traits.rough > 0.12 ) {

			// Nothing takes root on a slope that sheds its own soil.
			const dx = elevation( x + 5, z ) - h, dz = elevation( x, z + 5 ) - h;
			if ( dx * dx + dz * dz > 11 ) return 'Rock';

		}

		return watered || climate( x, z ) > 0.23 + 0.6 * site.dry ? 'Forest' : 'Grassland';

	}

	// The share of the near woods' trees that can stand at a ring sample, for
	// the distant forest: 1 in woodland, a few in open country, none on sand,
	// bare rock, snow, water or the landing pad. It follows biomeAt and the
	// rules in AsteriaFlora. Call it straight after elevation( x, z ).
	function woodland( x, z, h, step ) {

		if ( ! wet || h < 3.6 || river.edge < 2.5 || landingMargin( x, z ) < 15 ) return 0;
		if ( geography ) locate( x, z );
		const { snow, trees, guided } = climateLines( x, z );
		if ( h > snow + 140 * guided || h > trees + 95 * guided ) return 0;
		const dry = dryness( x, z ), open = 0.23 * ( 1 - 0.8 * dry );
		if ( river.edge < 46 || river.valley < 30 + 130 * dry ) return 1;
		// Patches of wood finer than the ring are averaged over its cell.
		const line = 0.23 + 0.6 * dry, n = step > 12 ? 2 : 1;
		let woods = 0;
		for ( let i = 0; i < n * n; i ++ ) {

			const dx = n > 1 ? ( i % 2 - 0.5 ) * step / 2 : 0, dz = n > 1 ? ( ( i >> 1 ) - 0.5 ) * step / 2 : 0;
			if ( climate( x + dx, z + dz ) > line ) woods ++;

		}

		return open + ( 1 - open ) * woods / ( n * n );

	}

	// The ground is drawn by two copies of one material. The solid one lets
	// the depth buffer reject hidden pixels early. The other dissolves into
	// the globe, and only ever covers the rings that are still fading.
	const ground = createGround( { planet, radius, natural, beds: wear?.beds ?? 0,
		east: natural ? frame.east.clone().applyMatrix3( inward ) : new THREE.Vector3( 1, 0, 0 ),
		south: natural ? frame.south.clone().applyMatrix3( inward ) : new THREE.Vector3( 0, 0, 1 ) } );
	const solid = new THREE.MeshStandardNodeMaterial( { name: 'Planet ground' } );
	ground.apply( solid, basin && wear.liquid === 'water' ? findBanks( basin, radius ).edge : null );

	const clock = TSL.uniform( 0 );
	let tile = null;
	if ( wet ) {

		// Two periodic noise fields carry the caustics across the seabed.
		const width = 256, pixels = new Uint8Array( width * width * 4 );
		for ( let j = 0; j < width; j ++ ) {

			for ( let i = 0; i < width; i ++ ) {

				const index = 4 * ( i + j * width );
				pixels[ index + 1 ] = 127 + noise( i / 32, j / 32, 7 ) * 127;
				pixels[ index + 2 ] = 127 + noise( i / 8, j / 8, 31 ) * 127;
				pixels[ index + 3 ] = 255;

			}

		}

		tile = new THREE.DataTexture( pixels, width, width );
		tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
		tile.generateMipmaps = true;
		tile.minFilter = THREE.LinearMipmapLinearFilter;
		tile.magFilter = THREE.LinearFilter;
		tile.anisotropy = 4;
		tile.needsUpdate = true;
		// Project two moving wave fields onto the seabed. Their narrow
		// crests overlap and separate as sunlight refracts through the swells.
		const depth = TSL.attribute( 'elevation', 'float' ).negate();
		const transmission = TSL.smoothstep( 0, 1.3, depth ).mul( TSL.smoothstep( 0, 155, depth ).oneMinus() );
		const drift = clock.mul( TSL.vec2( 0.017, - 0.012 ) );
		const light = TSL.positionLocal.xz.add( depth.mul( TSL.vec2( 0.32, 0.47 ) ) );
		const waves = TSL.texture( tile, light.mul( 0.026 ).add( drift ) ).gb;
		const refraction = TSL.texture( tile, light.yx.mul( 0.021 ).sub( drift ).add( waves.mul( 0.036 ) ) ).gb;
		const focus = waves.add( refraction ).sub( 1 ).abs();
		const lines = TSL.smoothstep( TSL.vec2( 0.006 ), TSL.vec2( 0.061 ), focus ).oneMinus();
		// Fade before the distant mip levels collapse to a uniform midtone.
		const visible = TSL.smoothstep( 75, 265, TSL.positionView.length() ).oneMinus();
		const caustics = lines.x.add( lines.y.mul( 0.68 ) ).mul( transmission ).mul( visible );
		solid.emissiveNode = TSL.vec3( 0.21, 0.59, 0.56 ).mul( caustics );

	}

	const water = wet ? applyDistantWater( solid, radius, seed, clock ) : null;
	if ( water ) applyShore( solid, { radius, seed, water, clock, ground } );
	if ( basin && wear.liquid === 'water' ) applyRivers( solid, basin, radius, water, clock );
	const material = solid.clone();
	material.transparent = true;
	// Dissolve the tangent patch into the parent globe well before even
	// the nearest snapped grid edge. Keep the footprint circular and smooth
	// when a power-of-two level is added or retired during ascent.
	const footprint = TSL.uniform( 0 );
	const rim = TSL.uniform( 0 );
	const range = TSL.positionWorld.xz.sub( TSL.cameraPosition.xz ).length();
	const edge = TSL.smoothstep( footprint.mul( 0.58 ), footprint, range );
	material.opacityNode = TSL.materialOpacity.mul( edge.mul( rim ).oneMinus() );
	material.alphaTest = 0.0001;

	const { foliage } = planet;
	const layers = ground.layers;
	const base = layers[ 0 ].color.clone();
	const moss = wet ? new THREE.Color( foliage?.shade ?? 0x374e24 ).lerp( base, 0.35 ) : base.clone().multiplyScalar( 0.72 );
	const beach = new THREE.Color( 0xd6b984 );
	const silt = new THREE.Color( 0x73918b ), basalt = new THREE.Color( 0x33464c );
	const tint = new THREE.Color(), straw = new THREE.Color( foliage?.tip ?? 0xb6bf52 );
	const lush = new THREE.Color( foliage?.lush ?? 0x3c5a22 );
	// Watered meadows in a dry belt, greener than the turf around them.
	const verdant = base.clone().offsetHSL( 0, 0.14, 0.03 );

	const cells = 80, row = cells + 1, count = row * row;
	const levels = [];
	const group = new THREE.Group();
	group.name = 'Planet terrain';
	scene.add( group );

	// Unmorphed samples: world Y, height above the sea, normal, regional
	// colour with its share of patches, the four kinds of cover, then the
	// share of trees that can stand there (woodland).
	const SAMPLE = 14;
	// A ring that moves by a few cells keeps the rest of its samples. These
	// spare arrays receive the shifted copy, then trade places with the ring's.
	const spare = { samples: new Float32Array( count * SAMPLE ), projected: new Float32Array( count * 2 ), known: new Uint8Array( count ) };
	const traits = new Float32Array( count * 4 );
	// How much snow each sample gathers, from -1 to 1 (AsteriaWear.js).
	const drifts = new Float32Array( count );

	// Hidden stand-ins with a ring's vertex layout, one per material. The
	// flight builds their shaders and uploads the ground textures from orbit,
	// before the first ring exists, instead of in the frame the ground appears.
	for ( const shader of [ material, solid ] ) {

		const geometry = new THREE.BufferGeometry();
		for ( const [ name, size ] of [ [ 'position', 3 ], [ 'color', 4 ], [ 'uv', 2 ], [ 'normal', 3 ], [ 'elevation', 1 ], [ 'cover', 4 ] ] ) {

			geometry.setAttribute( name, new THREE.BufferAttribute( new Float32Array( 3 * size ), size ) );

		}

		geometry.setIndex( new THREE.BufferAttribute( new Uint16Array( 3 ), 1 ) );
		const stand = new THREE.Mesh( geometry, shader );
		stand.name = 'Ground shader warm-up';
		stand.receiveShadow = true;
		stand.visible = false;
		group.add( stand );

	}

	function createLevel() {

		const geometry = new THREE.BufferGeometry();
		const attribute = ( name, size ) => geometry.setAttribute( name, new THREE.BufferAttribute( new Float32Array( count * size ), size ) );
		attribute( 'position', 3 );
		attribute( 'color', 4 );
		attribute( 'uv', 2 );
		attribute( 'normal', 3 );
		attribute( 'elevation', 1 );
		attribute( 'cover', 4 );
		geometry.setIndex( new THREE.BufferAttribute( new Uint16Array( cells * cells * 6 ), 1 ) );
		const mesh = new THREE.Mesh( geometry, material );
		mesh.receiveShadow = true;
		group.add( mesh );
		return { mesh, samples: new Float32Array( count * SAMPLE ), projected: new Float32Array( count * 2 ), weights: new Float32Array( count ),
			revision: - 1, x: NaN, z: NaN, step: 0, holeX: NaN, holeZ: NaN, stamp: 0 };

	}

	// Collapse odd boundary vertices to the even vertices shared with the
	// coarser grid. Both grids then draw the exact same edge, even on cliffs.
	function vertex( i, j ) {

		if ( i === 0 || i === cells ) j &= ~ 1;
		if ( j === 0 || j === cells ) i &= ~ 1;
		return j * row + i;

	}

	// Height above the sea of one sample, with what it is made of, its river,
	// its drift and its place on the ground texture, written at index k.
	const heights = new Float32Array( count );
	let spent = 0;
	function measure( wx, wz, step, k, height, trait, drift, uv ) {

		spent ++;
		if ( relief ) relief.traits.rough = relief.traits.sand = relief.traits.melt = 0;
		// Leave out bands too fine for this ring to draw.
		const h = height[ k ] = elevation( wx, wz, 2 * step );
		trait[ k * 4 ] = relief ? relief.traits.rough : 0;
		trait[ k * 4 + 1 ] = relief ? relief.traits.sand : 0;
		// Wet worlds carry no melt; reuse slot 2 for unworn elevation so inland
		// flats cut near sea level never turn into pale coastal beach sand.
		trait[ k * 4 + 2 ] = wet ? river.orig : relief ? relief.traits.melt : 0;
		// Past the banks, the distance to the river's middle.
		trait[ k * 4 + 3 ] = Number.isFinite( river.edge ) ? river.edge : river.valley;
		drift[ k ] = river.drift;
		if ( natural ) {

			// mappedElevation has already located this point on the globe.
			uv[ k * 2 ] = point.dot( frame.east ) - origin.x;
			uv[ k * 2 + 1 ] = point.dot( frame.south ) - origin.y;

		} else {

			uv[ k * 2 ] = wx;
			uv[ k * 2 + 1 ] = wz;

		}

		return h;

	}

	// When new ground arrives, a ring works out its new samples over several
	// frames, then shows them all at once. Rebuilding a whole ring in one
	// frame took longer than the frame. Returns what is left of the budget.
	function prefetch( level, budget ) {

		const { x, z, step } = level;
		let cache = level.cache;
		if ( ! cache || cache.revision !== revision || cache.x !== x || cache.z !== z || cache.step !== step ) {

			cache = level.cache ??= { heights: new Float32Array( count ), traits: new Float32Array( count * 4 ), drifts: new Float32Array( count ), projected: new Float32Array( count * 2 ) };
			Object.assign( cache, { revision, x, z, step, done: 0 } );

		}

		for ( ; cache.done < count && budget > 0; cache.done ++, budget -- ) {

			const k = cache.done, i = k % row, j = ( k - i ) / row;
			measure( x + ( i - cells / 2 ) * step, z + ( j - cells / 2 ) * step, step, k, cache.heights, cache.traits, cache.drifts, cache.projected );

		}

		return budget;

	}

	function updateLevel( level, x, z, step, inner ) {

		const geometry = level.mesh.geometry;
		const { position } = geometry.attributes;
		const holeX = inner ? ( inner.x - x ) / step + cells / 4 : - cells;
		const holeZ = inner ? ( inner.z - z ) / step + cells / 4 : - cells;
		const cache = level.cache, ready = !! cache && cache.done === count && cache.revision === revision && cache.x === x && cache.z === z && cache.step === step;
		// New ground replaces a ring once its samples are ready, unless every
		// ring must change at once.
		const worn = level.revision !== revision && refresh > 0 && ( ready || refresh === Infinity );
		const moved = worn || level.x !== x || level.z !== z || step !== level.step;
		if ( ! moved && holeX === level.holeX && holeZ === level.holeZ ) return;
		const { samples: raw, projected, known } = spare;
		if ( moved ) {

			// A ring still waiting for new ground slides with the eye on the
			// samples it has, and takes the new ground once it is ready.
			const same = level.step === step && ! worn;
			if ( level.revision !== revision && ( worn || level.step !== step ) ) {

				level.revision = revision;
				if ( level.step > 0 ) {

					refresh --;
					level.rebuilt = true;

				}

			}

			// Carry over every sample the ring already had at this spacing.
			// Those on its old edge had no neighbour to take a slope from.
			const shiftX = same ? ( x - level.x ) / step : cells, shiftZ = same ? ( z - level.z ) / step : cells;
			const old = level.samples, oldUV = level.projected;
			known.fill( 0 );
			for ( let j = Math.max( 0, 1 - shiftZ ); j <= Math.min( cells, cells - 1 - shiftZ ); j ++ ) {

				const i0 = Math.max( 0, 1 - shiftX ), i1 = Math.min( cells, cells - 1 - shiftX );
				if ( i1 < i0 ) break;
				const to = j * row + i0, from = ( j + shiftZ ) * row + i0 + shiftX, length = i1 - i0 + 1;
				raw.set( old.subarray( from * SAMPLE, ( from + length ) * SAMPLE ), to * SAMPLE );
				projected.set( oldUV.subarray( from * 2, ( from + length ) * 2 ), to * 2 );
				known.fill( 1, to, to + length );

			}

			spare.samples = old;
			spare.projected = oldUV;
			level.samples = raw;
			level.projected = projected;

			if ( ready ) {

				// Shading the new ring costs about a third of working it out.
				spent += count / 3;
				traits.set( cache.traits );
				drifts.set( cache.drifts );
				projected.set( cache.projected );

			}

			let lift = 0;
			level.weights.fill( - 1 );
			for ( let j = 0, k = 0; j <= cells; j ++ ) {

				const wz = z + ( j - cells / 2 ) * step;
				for ( let i = 0; i <= cells; i ++, k ++ ) {

					const wx = x + ( i - cells / 2 ) * step, n = k * SAMPLE;
					if ( ! known[ k ] ) {

						const r2 = wx * wx + wz * wz;
						const h = ready ? cache.heights[ k ] : measure( wx, wz, step, k, heights, traits, drifts, projected );
						raw[ n ] = h - r2 / ( radius + Math.sqrt( Math.max( 0, radius * radius - r2 ) ) );
						raw[ n + 1 ] = h;

						raw[ n + 13 ] = woods ? woodland( wx, wz, h, step ) : 0;

					}

					if ( wet && - raw[ n + 1 ] > lift ) lift = - raw[ n + 1 ];
					position.setXYZ( k, wx, raw[ n ], wz );

				}

			}

			geometry.computeBoundingSphere();
			// The vertex shader can lift a deep seabed to sea level.
			// Keep the water in view even if the bed is below the frustum.
			geometry.boundingSphere.radius += lift;
			level.x = x;
			level.z = z;
			level.step = step;
			level.stamp ++;

		}

		if ( holeX !== level.holeX || holeZ !== level.holeZ ) {

			let n = 0;
			const ids = geometry.index.array;
			for ( let j = 0; j < cells; j ++ ) {

				for ( let i = 0; i < cells; i ++ ) {

					if ( i >= holeX && i < holeX + cells / 2 && j >= holeZ && j < holeZ + cells / 2 ) continue;
					const a = vertex( i, j ), b = vertex( i, j + 1 );
					const c = vertex( i + 1, j + 1 ), d = vertex( i + 1, j );
					// At the far corner both collapsed edges meet. Connect the
					// last interior sample to the corner instead of folding a face.
					const corner = i === cells - 1 && j === cells - 1;
					ids[ n ++ ] = a; ids[ n ++ ] = b; ids[ n ++ ] = corner ? c : d;
					ids[ n ++ ] = d; ids[ n ++ ] = corner ? a : b; ids[ n ++ ] = c;

				}

			}

			ids.fill( 0, n );
			geometry.index.needsUpdate = true;
			geometry.setDrawRange( 0, n );
			level.holeX = holeX;
			level.holeZ = holeZ;

		}

		if ( ! moved ) return;

		// A centred derivative belongs to the world lattice. Index-buffer
		// normals would change each time the finer level moves its hole.
		for ( let k = 0; k < count; k ++ ) {

			if ( known[ k ] ) continue;
			const n = k * SAMPLE;
			const hasL = k % row > 0, hasR = k % row < cells, hasU = k >= row, hasD = k < count - row;
			const dx = raw[ hasL ? n - SAMPLE : n ] - raw[ hasR ? n + SAMPLE : n ];
			const dz = raw[ hasU ? n - row * SAMPLE : n ] - raw[ hasD ? n + row * SAMPLE : n ];
			const inv = 1 / Math.sqrt( dx * dx + dz * dz + 4 * step * step );
			raw[ n + 2 ] = dx * inv;
			raw[ n + 3 ] = 2 * step * inv;
			raw[ n + 4 ] = dz * inv;
			const hollow = hasL && hasR && hasU && hasD
				? ( ( raw[ n - SAMPLE + 1 ] + raw[ n + SAMPLE + 1 ] + raw[ n - row * SAMPLE + 1 ] + raw[ n + row * SAMPLE + 1 ] ) * 0.25 - raw[ n + 1 ] ) / Math.max( 4, step )
				: 0;
			paint( position.getX( k ), position.getZ( k ), raw[ n + 1 ], 1 - raw[ n + 3 ], step, k * 4, hollow, raw, n + 5 );
			// Nothing takes root on a slope that sheds its own soil (biomeAt).
			if ( woods && natural && traits[ k * 4 ] > 0.12 && raw[ n + 3 ] < 0.833 ) raw[ n + 13 ] = 0;

		}

	}

	// Metres added to a height before it meets the snow line, from noise fixed
	// to the planet that never repeats. Only near the line, where it shows.
	function scatter( x, z, step, h, low, high ) {

		if ( h < low - 260 || h > high + 260 ) return 0;
		const fade = Math.min( 1, 32 / step );
		if ( natural ) return 140 * fade * ( 0.65 * planetNoise( 211 ) + 0.55 * planetNoise( 89 ) + 0.35 * planetNoise( 29 ) );
		return 140 * fade * ( 0.65 * noise( x / 211 + 5, z / 211 ) + 0.55 * noise( x / 89 + 11, z / 89 ) + 0.35 * noise( x / 29, z / 29 + 7 ) );

	}

	// Regional colour and cover for one sample of the ground.
	function paint( x, z, h, slope, step, t, hollow, out, at ) {

		const rough = traits[ t ], edge = traits[ t + 3 ];
		const d = natural ? Infinity : Math.sqrt( x * x + z * z );
		// Climate also locates the planet-fixed point for the finer flecks.
		// Rings too coarse to show a patch of it fall back to the average.
		const m = climate( x, z ) * Math.min( 1, 24 / step );
		const flecks = ( natural ? planetNoise( 6 ) : noise( x / 6, z / 6 ) ) * Math.min( 1, 4 / step );
		const broad = natural ? planetNoise( 1840 ) + 0.46 * planetNoise( 417 ) : noise( x / 620 + 9, z / 620 ) + 0.46 * noise( x / 170, z / 170 + 5 );
		let patches = 0.5, bedrock = 0, broken = 0, fine = 0, snow = 0;
		tint.copy( base ).lerp( moss, smooth( m, - 0.72, 0.58 ) * ( wet ? 0.8 : 0.6 ) );
		if ( wet ) {

			tint.lerp( straw, 0.3 * smooth( broad, 0.15, 1.1 ) );
			const { snow: line, trees } = climateLines( x, z );
			const orig = traits[ t + 2 ];
			// Restrict beach sand to actual ocean coasts so inland flats and
			// low carved valleys never read as pale sand plates.
			const coast = h < 0 || ! natural || ! geography
				? 1
				: h < 7 && orig < 9 ? smooth( geography.seaAt( x, z ), 0.05, 0.25 ) * ( 1 - smooth( orig, 3.5, 9 ) ) : 0;
			fine = coast > 0 ? ( 1 - smooth( h + m + 0.8 * broad, 1.8, 4.8 ) ) * coast : 0;
			patches = 0.3 + 0.3 * smooth( m, 0, 0.6 ) + 0.16 * smooth( h, trees - 500, trees );
			if ( h < 0 ) {

				tint.copy( beach );
				tint.lerp( silt, smooth( - h, 2, 88 ) * ( 0.74 + m * 0.15 ) );
				tint.lerp( basalt, smooth( - h, 8, 135 ) * smooth( m + slope * 2, - 0.26, 0.76 ) );

			} else {

				bedrock = 0.11 * smooth( h, trees, line );
				broken = 0.78 * smooth( h + 180 * broad, trees - 200, trees + 500 );
				// The wind lowers the snow line in the lee and in hollows, and
				// lifts it on the crests it scours. Near the line, noise that
				// never repeats breaks its edge into drifts and bare patches.
				const wind = drifts[ t / 4 ];
				const pocket = THREE.MathUtils.clamp( hollow, - 0.5, 0.5 ) * 200 * Math.min( 1, 16 / step );
				const lifted = h + m * 120 + broad * 160 + ( wind < 0 ? 360 : 300 ) * wind + pocket;
				snow = smooth( lifted + scatter( x, z, step, lifted, line - 250, line + 350 ), line - 250, line + 350 );
				// Woods keep more of their own colour than open country. In a dry
				// belt the map's dust covers nearly all of it.
				const dry = dryness( x, z ), dust = 0.3 * dry;
				if ( natural ) geography.landTint( x, z, tint, Math.min( 1, 0.14 + ( 0.66 - 0.26 * smooth( m, 0.1, 0.7 ) + dust ) * smooth( h, 0, 4 + 8 * coast ) ) );
				else if ( geography ) {

					// Beyond the prepared valley the map takes over. Within it, only
					// a dry belt shows through.
					const away = smooth( d, 3400, 20000 );
					geography.landTint( x, z, tint, ( 0.66 + dust ) * ( away + ( 1 - away ) * smooth( dry, 0.1, 0.6 ) ) * smooth( h, 0, 9 ) );

				}

				tint.multiplyScalar( 1 + 0.15 * broad * smooth( h, 1, 18 ) );
				// There the green keeps to the valleys, softly varied so basins
				// do not read as uniform strips.
				if ( dry > 0 && edge < 560 && step < 600 ) tint.lerp( verdant, 0.68 * dry * Math.min( 1, 240 / step ) * ( 1 - smooth( edge + 140 * broad, 40, 480 ) ) * ( 1 - smooth( h, trees * 0.5, trees ) ) );
				if ( edge < 110 ) {

					// Damp meadows along the water. A ring too coarse to follow
					// the banks would leave a string of beads instead.
					tint.lerp( lush, 0.5 * Math.min( 1, 40 / step ) * ( 1 - smooth( edge, 10, 110 ) ) * ( 1 - smooth( h, trees * 0.5, trees ) ) );

				}

			}

		} else {

			if ( geography ) {

				const { gain } = ground;
				geography.tint( x, z, tint.multiplyScalar( 1 / gain ), natural ? 0.78 : 0.78 * smooth( d, 3400, 20000 ) ).multiplyScalar( gain );

			}

			// Wind and frost sort the ground into paler and darker country.
			tint.multiplyScalar( 1 + 0.19 * broad ).lerp( layers[ 1 ].color, 0.3 * smooth( broad, 0.2, 1.2 ) );
			fine = traits[ t + 1 ];
			broken = 0.3 * rough + 0.3 * smooth( broad, 0.3, 1.1 );
			bedrock = 0.03 * rough;
			if ( desert ) {

				// Expose stratified bedrock on steep canyon walls, broken scree
				// on 32-degree debris aprons, and dusty alluvial wash on canyon floors.
				bedrock += 0.14 * smooth( slope, 0.13, 0.24 );
				broken += 0.42 * smooth( slope, 0.06, 0.14 ) * ( 1 - smooth( slope, 0.17, 0.26 ) );
				// Fade narrow wash strips before coarse rings turn them into beads.
				if ( edge < 160 && step < 128 ) fine = Math.max( fine, 0.32 * Math.min( 1, 24 / step ) * ( 1 - smooth( step, 48, 128 ) ) * ( 1 - smooth( edge, 0, 160 ) ) * ( 1 - smooth( slope, 0.015, 0.055 ) ) );

			}

			patches = lava ? 0.5 : icy ? 0.5 - 0.16 * rough : 0.4 + 0.1 * smooth( - broad, 0, 1 );
			const wind = drifts[ t / 4 ];
			if ( icy ) {

				// Snow drifts into the lee. The windward side is scoured to blue
				// ice, and to bare rock where it is steep.
				patches += 0.4 * Math.max( 0, - wind ) - 0.3 * Math.max( 0, wind );
				bedrock += 0.3 * Math.max( 0, - wind ) * smooth( slope, 0.05, 0.25 );

			} else if ( layers[ 5 ] ) {

				// Frost on a cold dry world: on its summits and towards its poles,
				// thickest in the lee and in hollows.
				const { snow: line } = climateLines( x, z );
				const pocket = THREE.MathUtils.clamp( hollow, - 0.5, 0.5 ) * 220 * Math.min( 1, 16 / step );
				const lifted = h + broad * 140 + ( wind < 0 ? 480 : 420 ) * wind + pocket;
				snow = smooth( lifted + scatter( x, z, step, lifted, line + 900, line + 1800 ), line + 900, line + 1800 );

			}
			if ( lava ) {

				// The map from orbit glows here. Its crust is dark underfoot.
				fine = natural ? traits[ t + 2 ] : Math.max( traits[ t + 2 ] * smooth( d, 120, 900 ),
					smooth( d, 90, 260 ) * 0.7 * smooth( noise( x / 170 + 3, z / 170 ), 0.2, 0.55 ) );
				tint.lerp( base, Math.min( 1, 2.5 * traits[ t + 2 ] ) );

			}

		}

		// The repeats of a texture never line up with this, so patches do not.
		patches += 0.2 * broad;
		if ( step < 48 ) patches += natural ? 0.13 * planetNoise( 131 ) + 0.1 * planetNoise( 37 ) : 0.13 * noise( x / 131, z / 131 ) + 0.1 * noise( x / 37, z / 37 );
		tint.multiplyScalar( 0.96 + 0.2 * flecks + 0.1 * m );
		out[ at ] = tint.r;
		out[ at + 1 ] = tint.g;
		out[ at + 2 ] = tint.b;
		out[ at + 3 ] = patches;
		out[ at + 4 ] = bedrock;
		out[ at + 5 ] = broken;
		out[ at + 6 ] = fine;
		out[ at + 7 ] = snow;

	}

	// Snap centres in eight-cell increments, but transition using the eye's
	// continuous world coordinates. Every possible edge lies 36–44 cells
	// out, inside the parent's unmodified 23-cell core. Odd vertices sample
	// the actual parent triangle (including its diagonal), not a bilinear quad.
	function morph( level, parent, x, z, clearance ) {

		const { position, color, normal, uv, elevation, cover } = level.mesh.geometry.attributes;
		const places = position.array, colors = color.array, normals = normal.array, uvs = uv.array, heights = elevation.array, covers = cover.array;
		const { step, samples, weights, projected } = level;
		const coarse = parent ? parent.samples : samples;
		const coarseUV = parent ? parent.projected : projected;
		const start = parent ? parent.holeZ * row + parent.holeX : 0;
		const vertical = clearance * ( 34 / 128 );
		const left = level.x - cells / 2 * step, top = level.z - cells / 2 * step;
		let dirty = false;
		for ( let j = 0, k = 0; j <= cells; j ++ ) {

			const far = Math.max( Math.abs( top + j * step - z ), vertical );
			const line = start + ( j >> 1 ) * row, below = ( j & 1 ) * row;
			for ( let i = 0; i <= cells; i ++, k ++ ) {

				const f = parent ? Math.fround( smooth( Math.max( Math.abs( left + i * step - x ), far ), 23 * step, 34 * step ) ) : 0;
				if ( weights[ k ] === f ) continue;
				weights[ k ] = f;
				dirty = true;

				const corner = line + ( i >> 1 );
				const a = k * SAMPLE, b = ( corner + ( i & 1 ) ) * SAMPLE, c = ( corner + below ) * SAMPLE;
				const t = 1 - f, w = f * 0.5;
				places[ k * 3 + 1 ] = samples[ a ] * t + ( coarse[ b ] + coarse[ c ] ) * w;
				heights[ k ] = samples[ a + 1 ] * t + ( coarse[ b + 1 ] + coarse[ c + 1 ] ) * w;
				// Blend the actual parent triangle's UVs. Projecting the
				// midpoint of a spherical arc is not a linear interpolation.
				const l = ( corner + ( i & 1 ) ) * 2, r = ( corner + below ) * 2;
				uvs[ k * 2 ] = projected[ k * 2 ] * t + ( coarseUV[ l ] + coarseUV[ r ] ) * w;
				uvs[ k * 2 + 1 ] = projected[ k * 2 + 1 ] * t + ( coarseUV[ l + 1 ] + coarseUV[ r + 1 ] ) * w;
				const n = k * 3, m = k * 4;
				normals[ n ] = samples[ a + 2 ] * t + ( coarse[ b + 2 ] + coarse[ c + 2 ] ) * w;
				normals[ n + 1 ] = samples[ a + 3 ] * t + ( coarse[ b + 3 ] + coarse[ c + 3 ] ) * w;
				normals[ n + 2 ] = samples[ a + 4 ] * t + ( coarse[ b + 4 ] + coarse[ c + 4 ] ) * w;
				for ( let q = 0; q < 4; q ++ ) {

					colors[ m + q ] = samples[ a + 5 + q ] * t + ( coarse[ b + 5 + q ] + coarse[ c + 5 + q ] ) * w;
					covers[ m + q ] = samples[ a + 9 + q ] * t + ( coarse[ b + 9 + q ] + coarse[ c + 9 + q ] ) * w;

				}

			}

		}

		if ( ! dirty ) return;
		position.needsUpdate = uv.needsUpdate = normal.needsUpdate = color.needsUpdate = elevation.needsUpdate = cover.needsUpdate = true;

	}

	// Rings that lie wholly inside the fade are opaque. Both pipelines exist
	// before either is needed: while the ground fades in from orbit, one
	// empty triangle keeps the solid material warm.
	let fade = 0, warm = null, frames = 0, lastClearance = 0;
	function assignMaterials() {

		for ( const level of levels ) {

			if ( ! level?.mesh.visible ) continue;
			const reaches = ( cells / 2 + 4 ) * Math.SQRT2 * level.step;
			level.mesh.material = fade === 1 && ( rim.value === 0 || reaches < footprint.value * 0.58 ) ? solid : material;

		}

	}

	function dress() {

		assignMaterials();
		if ( fade === 0 || ! levels.some( Boolean ) ) return;
		frames ++;
		if ( warm === null && frames === 12 ) {

			// Share the buffers of a real ring, so the pipeline is the same.
			const geometry = new THREE.BufferGeometry(), { attributes } = levels.find( Boolean ).mesh.geometry;
			for ( const name in attributes ) geometry.setAttribute( name, attributes[ name ] );
			geometry.setIndex( new THREE.BufferAttribute( new Uint16Array( 3 ), 1 ) );
			warm = new THREE.Mesh( geometry, solid );
			warm.receiveShadow = true;
			warm.frustumCulled = false;
			group.add( warm );

		} else if ( warm !== null && frames > 20 ) warm.visible = false;

	}

	function setFade( amount ) {

		group.visible = amount > 0;
		material.opacity = fade = amount;
		dress();

	}

	function update( x, z, altitude, time = 0 ) {

		clock.value = time;
		ground.update();
		// Use ground clearance, not sea altitude, when skimming a mountain.
		// Keep grids keyed by spacing so one altitude change never rebuilds
		// the entire pyramid.
		// Flight reports zero altitude below water. Count from the surface
		// above a trench to avoid a second LOD transition on submersion.
		const clearance = lastClearance = Math.max( 0, altitude - Math.max( 0, elevation( x, z ) ) );
		let first = Math.floor( Math.log2( Math.max( 1, clearance / 32 ) ) );
		const far = Math.min( reach, Math.max( 110000, 6 * altitude ) );
		if ( altitude > 30000 ) {

			// The ground is still fading in. Start with its two outermost rings
			// and add one a frame, instead of building them all at once.
			let i = first, fresh = levels.some( Boolean ) ? 1 : 2;
			while ( 2 ** i * 18 < far ) i ++;
			while ( i >= first && ( levels[ i ] || fresh -- > 0 ) ) i --;
			first = i + 1;

		}

		let step = 0.5 * 2 ** first;
		refresh = Math.max( refresh, 1 );
		let index = first, inner = null;
		for ( let i = 0; i < first; i ++ ) if ( levels[ i ] ) levels[ i ].mesh.visible = false;
		footprint.value = far * 0.94;
		rim.value = smooth( altitude, 2500, 5500 );
		if ( water ) water.above.value = smooth( altitude, 0, 0.25 );

		spent = 0;
		do {

			const snap = step * 8;
			const level = levels[ index ] ??= createLevel();
			updateLevel( level, Math.round( x / snap ) * snap, Math.round( z / snap ) * snap, step, inner );
			level.mesh.visible = true;
			inner = level;
			index ++;
			step *= 2;

		} while ( step * 18 < far );

		// Rings waiting for new ground work it out, finest first, with what the
		// rings that moved this frame left of a fifth of a ring.
		for ( let i = first, budget = count / 5 - spent; i < index && budget > 0 && refresh !== Infinity; i ++ ) {

			const level = levels[ i ];
			if ( level.step > 0 && level.revision !== revision ) budget = prefetch( level, budget );

		}

		// A ring blends into the next one out, so the ring inside one with new
		// ground blends again.
		for ( let i = 0; i < levels.length; i ++ ) {

			if ( ! levels[ i ]?.rebuilt ) continue;
			levels[ i ].rebuilt = false;
			levels[ i - 1 ]?.weights.fill( - 1 );

		}

		for ( let i = first; i < index; i ++ ) {

			morph( levels[ i ], i + 1 < index ? levels[ i + 1 ] : null, x, z, clearance );

		}

		for ( ; index < levels.length; index ++ ) if ( levels[ index ] ) levels[ index ].mesh.visible = false;
		assignMaterials();

	}

	function dispose() {

		group.removeFromParent();
		for ( const level of levels ) level?.mesh.geometry.dispose();
		warm?.geometry.dispose();
		material.dispose();
		solid.dispose();
		tile?.dispose();
		ground.dispose();
		water?.ripples.dispose();
		basin?.dispose();

	}

	return { setFade, update, prepare: renderer => ground.prepare( renderer ), survey, heightAt, riverAt, biomeAt, drynessAt, levelNear, landingMargin, water, dispose, ready: ground.ready, get revision() {

		return revision;

	}, get rings() {

		// Read only, for the distant forest: the rings drawn this frame, finest
		// first, and the clearance that set how far each one blends outwards.
		return { levels, cells, sample: SAMPLE, clearance: lastClearance };

	}, get woods() {

		return woods;

	}, set woods( value ) {

		// The distant forest asks for the woodland share. Rings built without
		// it are built again on the next update.
		if ( value && ! woods ) for ( const level of levels ) if ( level ) level.step = 0;
		woods = !! value;

	}, get rivers() {

		return basin?.survey?.rivers ?? null;

	} };

}
