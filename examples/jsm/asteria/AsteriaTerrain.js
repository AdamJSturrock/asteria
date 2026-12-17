import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { applyDistantWater } from './AsteriaWater.js';
import { applyRivers, createBasin } from './AsteriaRivers.js';

// X and Z are tangent-plane metres. Keep one absolute height function for
// contact, vegetation, shoreline depth and all levels of the terrain mesh.
export function createTerrain( { scene, planet, radius, seed, geography, natural = false } ) {

	const surface = planet.surface;
	const ocean = surface === 'ocean';
	const wet = surface === 'earth' || ocean;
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
	if ( natural ) {

		const uv = new THREE.Vector2();
		const axis = ( x, z ) => {

			geography.uvAt( x, z, uv );
			const lon = ( 0.5 - uv.x ) * Math.PI * 2, lat = ( uv.y - 0.5 ) * Math.PI;
			return new THREE.Vector3( Math.cos( lat ) * Math.cos( lon ), Math.sin( lat ), Math.cos( lat ) * Math.sin( lon ) );

		};

		axes.setFromMatrix4( new THREE.Matrix4().makeBasis( axis( radius, 0 ), axis( 0, 0 ), axis( 0, radius ) ) );

	}

	function locate( x, z ) {

		point.set( x, Math.sqrt( Math.max( 0, radius * radius - x * x - z * z ) ), z ).applyMatrix3( axes );

	}

	// Squared normal components sum to one. Each projection contributes
	// most where it is tangent to the sphere, including at either pole.
	function planetNoise( period ) {

		const x = point.x / period, y = point.y / period, z = point.z / period;
		return ( x * x * noise( y + 41, z ) + y * y * noise( z + 73, x ) + z * z * noise( x + 17, y ) ) /
			( x * x + y * y + z * z );

	}

	function climate( x, z ) {

		if ( ! natural ) return noise( x / 63 + 2, z / 63 ) + 0.42 * noise( x / 13, z / 13 );
		locate( x, z );
		return planetNoise( 63 ) + 0.42 * planetNoise( 13 );

	}

	function mappedElevation( x, z ) {

		const mapped = geography.heightAt( x, z );
		locate( x, z );
		const ridge = 1 - Math.abs( planetNoise( 960 ) );
		const relief = ( ridge * ridge - 0.5 ) * 114 + planetNoise( 180 ) * 19 +
			planetNoise( 44 ) * 5.2 + planetNoise( 9 ) * 0.61 + planetNoise( 2.1 ) * 0.095;
		// At most 82 m of detail. Taper it near the coast so neither
		// shallow water nor low islands ever change sign.
		return mapped + relief * Math.min( 1, Math.abs( mapped ) / 300 );

	}

	function guidedElevation( x, z ) {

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

			// The signed height of the orbital map fixes coastlines and ranges.
			// Add finer folds on land without moving the zero-height contour.
			const mapped = geography.heightAt( x, z );
			const relief = smooth( mapped, 0, 450 ) * ( ( ridge * ridge - 0.5 ) * 115 +
				( spine - 0.5 ) * 23 + ( strata - 0.5 ) * 8 + 17 * warp + 4 * rolling );
			h = THREE.MathUtils.lerp( h, mapped + relief + grain, smooth( d, 3400, 18000 ) );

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

	function original( x, z ) {

		if ( natural ) return mappedElevation( x, z );

		const margin = landingMargin( x, z );
		if ( margin >= 45 ) return guidedElevation( x, z );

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

	// Rivers wear their valleys into that ground once a survey is ready.
	// Every caller reads the worn height: mesh, hull, plants and walker.
	const basin = wet ? createBasin( { planet, radius, seed, natural, axes, base: original, margin: landingMargin } ) : null;
	const river = { edge: Infinity, level: 0, width: 0 };
	let revision = 0, refresh = 0;

	function elevation( x, z ) {

		const h = original( x, z );
		return basin ? basin.shape( x, z, h, river ) : h;

	}

	function survey( x, z, height, dt, parked ) {

		if ( ! basin?.advance( x, z, height, dt, parked ) ) return;
		revision ++;
		// Nothing has been drawn yet, or the ground is close. Replace every
		// ring at once. Otherwise spread the work over the next few frames.
		refresh = height < 6000 && parked ? Infinity : 0;

	}

	// Metres outside the nearest river, negative in the water.
	function riverAt( x, z ) {

		elevation( x, z );
		return river.edge;

	}

	function heightAt( x, z ) {

		const r2 = x * x + z * z;
		// Rationalized sagitta avoids cancellation near the landing point.
		return elevation( x, z ) - r2 / ( radius + Math.sqrt( Math.max( 0, radius * radius - r2 ) ) );

	}

	function biomeAt( x, z ) {

		const h = elevation( x, z );
		if ( icy ) return 'Snow';
		if ( lava ) return 'Volcanic';
		if ( desert ) return 'Desert';
		if ( ! wet ) return 'Rock';
		if ( h < 0 ) return 'Ocean';
		if ( river.edge < 2.5 ) return 'River';
		if ( h < 3.6 ) return 'Beach';
		if ( h > ( natural ? 3500 : 660 ) ) return 'Snow';
		if ( h > ( natural ? 2100 : 285 ) ) return 'Rock';
		// Trees follow the water across open country.
		return river.edge < 46 || climate( x, z ) > 0.23 ? 'Forest' : 'Grassland';

	}

	// A periodic, mipmapped relief tile. Several rotated scales break up
	// repetition while hardware filtering removes subpixel grit at distance.
	const width = 256, pixels = new Uint8Array( width * width * 4 );
	for ( let j = 0; j < width; j ++ ) {

		for ( let i = 0; i < width; i ++ ) {

			const a = noise( i / 32, j / 32, 7 );
			const b = noise( i / 8, j / 8, 31 );
			const c = noise( i / 2, j / 2, 127 );
			const veins = Math.abs( b + a * 0.6 );
			const index = 4 * ( i + j * width );
			const r = Math.max( 0, Math.min( 255, 112 + 38 * a + 26 * b + 38 * c +
				42 * lattice[ j * 512 + i ] + 35 * smooth( veins, 0.03, 0.13 ) ) );
			pixels[ index ] = r;
			pixels[ index + 1 ] = wet ? 127 + a * 127 : r;
			pixels[ index + 2 ] = wet ? 127 + b * 127 : r;
			pixels[ index + 3 ] = 255;

		}

	}

	const tile = new THREE.DataTexture( pixels, width, width );
	tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
	tile.generateMipmaps = true;
	tile.minFilter = THREE.LinearMipmapLinearFilter;
	tile.magFilter = THREE.LinearFilter;
	tile.anisotropy = 4;
	tile.needsUpdate = true;
	const material = new THREE.MeshStandardNodeMaterial( { vertexColors: true, roughness: 0.91 } );
	const p = TSL.positionLocal;
	// UVs on geographic terrain are anchored in planet coordinates. The
	// shader samples the same material when approaching from another bearing.
	const coord = natural ? TSL.uv().mul( 4 ) : p.xz.add( p.y.mul( TSL.vec2( 0.27, - 0.63 ) ) );
	const fine = TSL.texture( tile, TSL.uv() ).r;
	const gravel = TSL.texture( tile, coord.mul( 0.071 ) ).r;
	const weathering = TSL.texture( tile, coord.yx.mul( 0.0185 ) ).r;
	// Side projections keep strata legible on vertical faces. Their offset
	// follows the weathering field instead of repeating a horizontal stripe.
	const cliff = TSL.smoothstep( 0.18, 0.58, TSL.normalLocal.y.abs().oneMinus() );
	const altitude = natural ? TSL.attribute( 'elevation', 'float' ) : p.y;
	const seam = altitude.mul( 0.13 ).add( weathering.mul( 0.42 ) );
	const cutX = TSL.texture( tile, TSL.vec2( ( natural ? coord.y : p.z ).mul( 0.023 ), seam ) ).r;
	const cutZ = TSL.texture( tile, TSL.vec2( ( natural ? coord.x : p.x ).mul( 0.023 ), seam ) ).r;
	const axis = axes.elements;
	const facing = natural ? TSL.normalLocal.dot( TSL.vec3( axis[ 0 ], axis[ 3 ], axis[ 6 ] ) ) : TSL.normalLocal.x;
	const rock = TSL.mix( cutZ, cutX, facing.abs() );
	const grain = fine.mul( 0.77 ).add( gravel.mul( 0.82 ) ).add( weathering.mul( 0.44 ) ).add( 0.035 );
	const sediment = rock.mul( 1.36 ).add( gravel.mul( 0.64 ) ).add( 0.05 );
	const mineral = TSL.texture( tile, coord.mul( 1 / 512 ) ).r;
	const veins = TSL.texture( tile, coord.yx.mul( 1 / 128 ).add( mineral.mul( 0.23 ) ) ).r;
	const contrast = mineral.sub( 0.5 ).mul( 0.9 ).add( veins.sub( 0.5 ).mul( 1.17 ) );
	const fractures = TSL.smoothstep( 0.01, 0.09, veins.sub( mineral ).abs() );
	const strata = contrast.add( fractures.mul( 0.32 ) ).add( 0.77 ).max( 0.29 );
	material.colorNode = TSL.vec3( TSL.mix( grain, sediment, cliff ).mul( TSL.mix( 1, strata, cliff.mul( 0.34 ).add( 0.66 ) ) ) );
	material.bumpMap = tile;
	material.bumpScale = 0.22;
	if ( lava ) material.emissiveNode = TSL.vec3( 3.1, 0.33, 0.028 ).mul( TSL.smoothstep( 0.68, 0.82, weathering ) );

	const clock = TSL.uniform( 0 );
	if ( wet ) {

		// Project two moving wave fields onto the seabed. Their narrow
		// crests overlap and separate as sunlight refracts through the swells.
		const depth = TSL.attribute( 'elevation', 'float' ).negate();
		const transmission = TSL.smoothstep( 0, 1.3, depth ).mul( TSL.smoothstep( 0, 155, depth ).oneMinus() );
		const drift = clock.mul( TSL.vec2( 0.017, - 0.012 ) );
		const light = p.xz.add( depth.mul( TSL.vec2( 0.32, 0.47 ) ) );
		const waves = TSL.texture( tile, light.mul( 0.026 ).add( drift ) ).gb;
		const refraction = TSL.texture( tile, light.yx.mul( 0.021 ).sub( drift ).add( waves.mul( 0.036 ) ) ).gb;
		const focus = waves.add( refraction ).sub( 1 ).abs();
		const lines = TSL.smoothstep( TSL.vec2( 0.006 ), TSL.vec2( 0.061 ), focus ).oneMinus();
		// Fade before the distant mip levels collapse to a uniform midtone.
		const visible = TSL.smoothstep( 75, 265, TSL.positionView.length() ).oneMinus();
		const caustics = lines.x.add( lines.y.mul( 0.68 ) ).mul( transmission ).mul( visible );
		material.emissiveNode = TSL.vec3( 0.21, 0.59, 0.56 ).mul( caustics );

	}

	const water = wet ? applyDistantWater( material, radius, seed, clock ) : null;
	if ( basin ) applyRivers( material, basin, radius, water, clock );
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
	const base = new THREE.Color( wet ? foliage?.meadow ?? 0x879346 : icy ? 0xc6e5f3 : lava ? 0x403532 : planet.color || 0xa28470 );
	const moss = new THREE.Color( wet ? foliage?.shade ?? 0x374e24 : icy ? 0x6ea6c6 : lava ? 0x251c24 : desert ? 0x964629 : 0x5f595a );
	const stone = new THREE.Color( wet ? 0x776d62 : icy ? 0x607c96 : lava ? 0x221b20 : desert ? 0x844529 : 0x655a51 );
	if ( planet.makeup && planet.sky && ! wet && ! icy && ! lava ) {

		// Bare ground takes every shade from the rock the planet is made of.
		moss.set( planet.color ).multiplyScalar( 0.46 );
		stone.set( planet.color ).multiplyScalar( 0.34 );

	}

	const beach = new THREE.Color( 0xd6b984 ), ice = new THREE.Color( 0xf4f6fa );
	const silt = new THREE.Color( 0x73918b ), basalt = new THREE.Color( 0x33464c );
	const shade = new THREE.Color(), granite = new THREE.Color( 0x454550 );
	const powder = new THREE.Color( 0xe1edfb );
	const shingle = new THREE.Color( 0x7d766a ), lush = new THREE.Color( foliage?.lush ?? 0x3c5a22 );

	const cells = 80, row = cells + 1, count = row * row;
	// Subtract whole tile cycles before conversion to float32 to keep
	// centimetre-scale texels steady at planet-sized coordinate magnitudes.
	const origin = new THREE.Vector2();
	if ( natural ) {

		locate( 0, 0 );
		origin.set( point.x + point.y * 0.63, point.z - point.y * 0.47 ).divideScalar( 128000 ).round().multiplyScalar( 128000 );

	}

	const levels = [];
	const group = new THREE.Group();
	group.name = 'Planet terrain';
	scene.add( group );

	function createLevel() {

		const geometry = new THREE.BufferGeometry();
		const attribute = ( name, size ) => geometry.setAttribute( name, new THREE.BufferAttribute( new Float32Array( count * size ), size ) );
		attribute( 'position', 3 );
		attribute( 'color', 3 );
		attribute( 'uv', 2 );
		attribute( 'normal', 3 );
		if ( wet || natural ) attribute( 'elevation', 1 );
		// Unmorphed samples: world Y, sea-relative height, normal and colour.
		const samples = new Float32Array( count * 8 );
		const projected = natural ? new Float32Array( count * 2 ) : null;
		const weights = new Float32Array( count );
		const banks = basin ? new Float32Array( count ) : null;
		geometry.setIndex( new THREE.BufferAttribute( new Uint16Array( cells * cells * 6 ), 1 ) );
		const mesh = new THREE.Mesh( geometry, material );
		mesh.receiveShadow = true;
		group.add( mesh );
		return { mesh, samples, projected, weights, banks, revision: 0, x: NaN, z: NaN, step: 0, holeX: NaN, holeZ: NaN };

	}

	// Collapse odd boundary vertices to the even vertices shared with the
	// coarser grid. Both grids then draw the exact same edge, even on cliffs.
	function vertex( i, j ) {

		if ( i === 0 || i === cells ) j &= ~ 1;
		if ( j === 0 || j === cells ) i &= ~ 1;
		return j * row + i;

	}

	let changed = false;
	function updateLevel( level, x, z, step, inner ) {

		const geometry = level.mesh.geometry;
		const { position } = geometry.attributes;
		const holeX = inner ? ( inner.x - x ) / step + cells / 4 : - cells;
		const holeZ = inner ? ( inner.z - z ) / step + cells / 4 : - cells;
		const worn = level.revision !== revision && refresh > 0;
		const moved = worn || level.x !== x || level.z !== z || step !== level.step;
		if ( ! moved && holeX === level.holeX && holeZ === level.holeZ ) return;
		if ( moved ) {

			if ( level.revision !== revision ) {

				level.revision = revision;
				refresh --;
				changed = true;

			}

			const raw = level.samples;
			let lift = 0;
			level.weights.fill( - 1 );
			for ( let j = 0, k = 0; j <= cells; j ++ ) {

				const wz = z + ( j - cells / 2 ) * step;
				for ( let i = 0; i <= cells; i ++, k ++ ) {

					const wx = x + ( i - cells / 2 ) * step;
					const r2 = wx * wx + wz * wz;
					const h = elevation( wx, wz );
					if ( basin ) level.banks[ k ] = river.edge;
					if ( wet && - h > lift ) lift = - h;
					const y = h - r2 / ( radius + Math.sqrt( Math.max( 0, radius * radius - r2 ) ) );
					raw[ k * 8 ] = y;
					raw[ k * 8 + 1 ] = h;
					position.setXYZ( k, wx, y, wz );
					if ( natural ) {

						// mappedElevation has already located this point on the globe.
						level.projected[ k * 2 ] = ( point.x + point.y * 0.63 + h * 0.27 - origin.x ) / 4;
						level.projected[ k * 2 + 1 ] = ( point.z - point.y * 0.47 - h * 0.63 - origin.y ) / 4;

					}

				}

			}

			geometry.computeBoundingSphere();
			// The vertex shader can lift a deep seabed to sea level.
			// Keep the water in view even if the bed is below the frustum.
			geometry.boundingSphere.radius += lift;
			level.x = x;
			level.z = z;
			level.step = step;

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
		const raw = level.samples;
		for ( let k = 0; k < count; k ++ ) {

			const n = k * 8;
			const h = raw[ n + 1 ], x = position.getX( k ), z = position.getZ( k );
			const dx = raw[ k % row ? n - 8 : n ] - raw[ k % row < cells ? n + 8 : n ];
			const dz = raw[ k >= row ? n - row * 8 : n ] - raw[ k < count - row ? n + row * 8 : n ];
			const inv = 1 / Math.sqrt( dx * dx + dz * dz + 4 * step * step );
			raw[ n + 2 ] = dx * inv;
			raw[ n + 3 ] = 2 * step * inv;
			raw[ n + 4 ] = dz * inv;
			// Climate also locates the planet-fixed point for the finer flecks.
			const m = climate( x, z );
			const flecks = natural ? planetNoise( 6 ) : noise( x / 6, z / 6 );
			const slope = 1 - raw[ n + 3 ];
			const crags = smooth( slope + m * 0.043, 0.051, 0.25 );
			shade.copy( base ).lerp( moss, smooth( m, - 0.72, 0.58 ) );
			if ( wet ) {

				shade.lerp( beach, 1 - smooth( h + m, 2.2, 5.6 ) );
				if ( h < 0 ) {

					shade.lerp( silt, smooth( - h, 2, 88 ) * ( 0.74 + m * 0.15 ) );
					shade.lerp( basalt, smooth( - h, 8, 135 ) * smooth( m + slope * 2, - 0.26, 0.76 ) );

				}

				if ( natural ) {

					// Keep foothills vegetated. The atlas supplies the local
					// snow cover, with exposed rock and frost added higher up.
					shade.lerp( stone, smooth( h, 1500, 2550 ) );

				} else {

					shade.lerp( stone, smooth( h, 160, 490 ) );
					shade.lerp( ice, smooth( h + m * 58, 392, 662 ) );

				}

			}

			shade.lerp( wet && h < - 5 ? basalt : stone, crags * 0.78 ).multiplyScalar( 0.94 + 0.24 * flecks + 0.11 * m );
			if ( natural ) {

				// Avoid bleeding kilometre-scale ocean pixels into dry sand.
				// Modulate the land in planet-fixed patches, stable across LODs.
				geography.tint( x, z, shade, wet ? 0.14 + 0.76 * smooth( h, 0, 12 ) : 0.82 );
				if ( wet && h > 0 ) {

					const cover = planetNoise( 1840 ) + 0.46 * planetNoise( 417 );
					shade.multiplyScalar( 1 + 0.17 * cover * smooth( h, 1, 18 ) );

				}

				if ( wet && h > 2400 ) {

					// Snow collects on gentle slopes. Leave the steeper faces
					// exposed, even above the local snow line.
					const high = smooth( h, 2400, 4600 );
					const frost = smooth( h + m * 200, 4100, 5600 ) * ( 1 - smooth( slope + m * 0.08, 0.08, 0.31 ) );
					shade.lerp( granite, high * 0.94 ).lerp( powder, frost );
					shade.multiplyScalar( 0.88 + 0.14 * flecks + 0.18 * m );

				}

			} else if ( geography && ( ! wet || h > 0 ) ) {

				const amount = smooth( Math.sqrt( x * x + z * z ), 3400, 20000 );
				if ( amount > 0 ) geography.tint( x, z, shade, 0.82 * amount * ( wet ? smooth( h, 0, 9 ) : 1 ) );

			}

			if ( basin && level.banks[ k ] < 110 && h > 0 ) {

				// Damp meadows along the water, then washed stone at its edge.
				const edge = level.banks[ k ];
				shade.lerp( lush, 0.5 * ( 1 - smooth( edge, 10, 110 ) ) * ( 1 - smooth( h, 900, 2300 ) ) );
				shade.lerp( shingle, 0.85 * ( 1 - smooth( edge + m * 1.6, 1, 5.5 ) ) );

			}

			raw[ n + 5 ] = shade.r;
			raw[ n + 6 ] = shade.g;
			raw[ n + 7 ] = shade.b;

		}

	}

	// Snap centres in eight-cell increments, but transition using the eye's
	// continuous world coordinates. Every possible edge lies 36–44 cells
	// out, inside the parent's unmodified 23-cell core. Odd vertices sample
	// the actual parent triangle (including its diagonal), not a bilinear quad.
	function morph( level, parent, x, z, clearance ) {

		const { position, color, normal, uv, elevation } = level.mesh.geometry.attributes;
		const { step, samples, weights } = level;
		const coarse = parent ? parent.samples : samples;
		const projected = level.projected;
		const coarseUV = parent ? parent.projected : projected;
		const start = parent ? parent.holeZ * row + parent.holeX : 0;
		const vertical = clearance * ( 34 / 128 );
		let dirty = false;
		for ( let k = 0; k < count; k ++ ) {

			const wx = position.getX( k ), wz = position.getZ( k );
			const distance = Math.max( Math.abs( wx - x ), Math.abs( wz - z ), vertical );
			const f = parent ? Math.fround( smooth( distance, 23 * step, 34 * step ) ) : 0;
			if ( weights[ k ] === f ) continue;
			weights[ k ] = f;
			dirty = true;

			const i = k % row, j = Math.floor( k / row );
			const corner = start + ( j >> 1 ) * row + ( i >> 1 );
			let a = k * 8;
			let b = ( corner + ( i & 1 ) ) * 8, c = ( corner + ( j & 1 ) * row ) * 8;
			const t = 1 - f, w = f * 0.5;
			const y = samples[ a ] * t + ( coarse[ b ] + coarse[ c ] ) * w;
			position.setY( k, y );
			if ( natural ) {

				// Blend the actual parent triangle's UVs. Projecting the
				// midpoint of a spherical arc is not a linear interpolation.
				const l = b / 4, r = c / 4;
				uv.setXY( k, projected[ k * 2 ] * t + ( coarseUV[ l ] + coarseUV[ r ] ) * w,
					projected[ k * 2 + 1 ] * t + ( coarseUV[ l + 1 ] + coarseUV[ r + 1 ] ) * w );

			} else {

				uv.setXY( k, ( wx + y * 0.27 ) * 0.33, ( wz - y * 0.63 ) * 0.33 );

			}

			if ( elevation ) elevation.setX( k, samples[ a + 1 ] * t + ( coarse[ b + 1 ] + coarse[ c + 1 ] ) * w );
			a += 2; b += 2; c += 2;
			normal.setXYZ( k,
				samples[ a ] * t + ( coarse[ b ] + coarse[ c ] ) * w,
				samples[ a + 1 ] * t + ( coarse[ b + 1 ] + coarse[ c + 1 ] ) * w,
				samples[ a + 2 ] * t + ( coarse[ b + 2 ] + coarse[ c + 2 ] ) * w );
			color.setXYZ( k,
				samples[ a + 3 ] * t + ( coarse[ b + 3 ] + coarse[ c + 3 ] ) * w,
				samples[ a + 4 ] * t + ( coarse[ b + 4 ] + coarse[ c + 4 ] ) * w,
				samples[ a + 5 ] * t + ( coarse[ b + 5 ] + coarse[ c + 5 ] ) * w );

		}

		if ( ! dirty ) return;
		position.needsUpdate = uv.needsUpdate = normal.needsUpdate = color.needsUpdate = true;
		if ( elevation ) elevation.needsUpdate = true;

	}

	function setFade( amount ) {

		group.visible = amount > 0;
		material.opacity = amount;

	}

	material.transparent = true;

	function update( x, z, altitude, time = 0 ) {

		clock.value = time;
		// Use ground clearance, not sea altitude, when skimming a mountain.
		// Keep grids keyed by spacing so one altitude change never rebuilds
		// the entire pyramid.
		// Flight reports zero altitude below water. Count from the surface
		// above a trench to avoid a second LOD transition on submersion.
		const clearance = Math.max( 0, altitude - Math.max( 0, elevation( x, z ) ) );
		const first = Math.floor( Math.log2( Math.max( 1, clearance / 32 ) ) );
		let step = 0.5 * 2 ** first;
		refresh = Math.max( refresh, 1 );
		changed = false;
		let index = first, inner = null;
		for ( let i = 0; i < first; i ++ ) if ( levels[ i ] ) levels[ i ].mesh.visible = false;
		const far = Math.min( reach, Math.max( 110000, 6 * altitude ) );
		footprint.value = far * 0.94;
		rim.value = smooth( altitude, 2500, 5500 );
		if ( water ) water.above.value = smooth( altitude, 0, 0.25 );

		do {

			const snap = step * 8;
			const level = levels[ index ] ??= createLevel();
			updateLevel( level, Math.round( x / snap ) * snap, Math.round( z / snap ) * snap, step, inner );
			level.mesh.visible = true;
			inner = level;
			index ++;
			step *= 2;

		} while ( step * 18 < far );

		// A ring blends into the next one out, so both need the new ground.
		if ( changed ) for ( const level of levels ) level?.weights.fill( - 1 );

		for ( let i = first; i < index; i ++ ) {

			morph( levels[ i ], i + 1 < index ? levels[ i + 1 ] : null, x, z, clearance );

		}

		for ( ; index < levels.length; index ++ ) if ( levels[ index ] ) levels[ index ].mesh.visible = false;

	}

	function dispose() {

		group.removeFromParent();
		for ( const level of levels ) level?.mesh.geometry.dispose();
		material.dispose();
		tile.dispose();
		water?.ripples.dispose();
		basin?.dispose();

	}

	return { setFade, update, survey, heightAt, riverAt, biomeAt, landingMargin, water, dispose, get revision() {

		return revision;

	}, get rivers() {

		return basin?.survey?.rivers ?? null;

	} };

}
