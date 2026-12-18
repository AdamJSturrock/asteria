// The plume of an erupting volcano, of ice or of ash, ray marched through a volume.
//
// A column rises from the vent, widens, bends downwind and spreads into a cap
// where it stops rising. Curl noise swirls it and cellular noise carves its
// edge into rounded lobes (density minus cells moved by the eddies). It is lit
// by the sun through itself, takes the colour of the sky and fades into haze.
// Everything depends on the seed and the time, so it is the same for everyone.
//
// const plume = createPlume( { seed, height, ventWidth, wind, kind preset... } );
// scene.add( plume.mesh );           // local metres, +Y up, origin at the vent
// plume.update( delta, { time, wind, sunDirection, sunColor, skyColor, haze: { color, density } } );
//
// The mesh is a convex hull around the column. Only its far side is drawn,
// with the depth test on, so terrain in front hides the plume. Each frame (or
// less often far away) compute passes bake the vapour and its light into 3D
// textures; the march reads those at a fraction of the screen's resolution
// in its own pass. Needs a WebGPU renderer.
import * as THREE from 'three/webgpu';
import {
	Fn, instanceIndex, mix, positionGeometry, rtt, sampler, screenCoordinate, screenUV, smoothstep, texture3D,
	textureStore, uniform, varying, vec2, vec3, vec4, wgslFn
} from 'three/tsl';

const { abs, exp, floor, hypot, imul, log2, max, min, pow, round, sqrt } = Math;

const GRAVITY_REF = 9.81;
const NOISE_SIZE = 64;
// Column profile, shared by the CPU and the shader: how fast the trunk widens with height, and how far the
// cap spreads at the level where the column stops rising.
const TRUNK = 0.16;
const TRUNK_POWER = 0.75;
const UMBRELLA = 0.13;
const HULL_SIDES = 20;

/** An icy cryovolcano under low gravity, and a hot column of ash under Earth's. */
export const PLUME_PRESETS = Object.freeze( {
	ice: Object.freeze( {
		height: 4200,
		ventWidth: 280,
		strength: 1.0,
		gravity: 1.35,
		colour: 0xfbfaf7,
		temperature: 170,
		wind: Object.freeze( { x: 6, z: 0 } )
	} ),
	ash: Object.freeze( {
		height: 4500,
		ventWidth: 320,
		strength: 1.25,
		gravity: 9.81,
		colour: 0x675e56,
		temperature: 1320,
		wind: Object.freeze( { x: 10, z: 0 } )
	} )
} );

const clamp = ( x, a = 0, b = 1 ) => min( b, max( a, x ) );
const lerp = ( a, b, t ) => a + ( b - a ) * t;
const smooth = ( x, a, b ) => {

	const t = clamp( ( x - a ) / ( b - a ) );
	return t * t * ( 3 - 2 * t );

};

/** Normalise a numeric or string seed into an unsigned 32-bit integer. */
export function plumeSeed( seed = 1 ) {

	if ( typeof seed === 'number' && Number.isFinite( seed ) ) return ( seed >>> 0 ) || 1;
	const text = String( seed ?? 1 );
	let h = 2166136261;
	for ( let i = 0; i < text.length; i ++ ) h = imul( h ^ text.charCodeAt( i ), 16777619 );
	return ( h >>> 0 ) || 1;

}

function mulberry( seed ) {

	let state = plumeSeed( seed );
	return () => {

		state = ( state + 0x6d2b79f5 ) >>> 0;
		let x = imul( state ^ ( state >>> 15 ), state | 1 );
		x ^= x + imul( x ^ ( x >>> 7 ), x | 61 );
		return ( ( x ^ ( x >>> 14 ) ) >>> 0 ) / 4294967296;

	};

}

function readWind( wind ) {

	if ( ! wind ) return { x: 0, z: 0 };
	if ( Array.isArray( wind ) ) {

		const x = Number( wind[ 0 ] ) || 0;
		const z = Number( wind.length >= 3 ? wind[ 2 ] : wind[ 1 ] ) || 0;
		return { x, z };

	}

	const x = Number( wind.x ) || 0;
	const z = Number( wind.z !== undefined ? wind.z : wind.y ) || 0;
	return { x, z };

}

function readOptions( options = {} ) {

	const height = max( 100, Number( options.height ) || PLUME_PRESETS.ice.height );
	const ventWidth = max( 8, Number( options.ventWidth ) || PLUME_PRESETS.ice.ventWidth );
	const strength = max( 0.05, Number( options.strength ?? PLUME_PRESETS.ice.strength ) || 1 );
	const gravity = max( 0.05, Number( options.gravity ?? PLUME_PRESETS.ice.gravity ) || PLUME_PRESETS.ice.gravity );
	const temperature = max( 0, Number( options.temperature ?? PLUME_PRESETS.ice.temperature ) || 0 );
	const colour = options.colour ?? options.color ?? PLUME_PRESETS.ice.colour;
	const seed = plumeSeed( options.seed ?? 1 );
	const wind = readWind( options.wind ?? PLUME_PRESETS.ice.wind );
	return { height, ventWidth, strength, gravity, temperature, colour, seed, wind };

}

/** How fast the vapour rises, in metres per second. */
export function plumeRiseSpeed( options = {} ) {

	const { height, strength, gravity } = readOptions( options );
	return 48 * sqrt( strength * ( gravity / GRAVITY_REF ) ) * pow( height / 4000, 0.25 );

}

/** How far the cap spreads: wider for a stronger eruption and for lower gravity. */
export function plumeSpread( options = {} ) {

	const { strength, gravity } = readOptions( options );
	const gScale = clamp( pow( GRAVITY_REF / gravity, 0.14 ), 0.78, 1.38 );
	const sScale = clamp( pow( strength, 0.16 ), 0.78, 1.32 );
	return gScale * sScale;

}

/** Total horizontal wind deflection at the top of the column, in metres. */
export function plumeBend( options = {}, windOverride ) {

	const opts = readOptions( options );
	const w = windOverride !== undefined ? readWind( windOverride ) : opts.wind;
	const speed = hypot( w.x, w.z );
	const rise = plumeRiseSpeed( opts );
	const ratio = speed / max( rise, 1 );
	// The bend levels off, so even a gale cannot lay the column flat.
	const fraction = ( 0.68 * ratio ) / ( 1 + 0.30 * ratio );
	const dirX = speed > 1e-6 ? w.x / speed : 0;
	const dirZ = speed > 1e-6 ? w.z / speed : 0;
	return {
		x: dirX * fraction * opts.height,
		z: dirZ * fraction * opts.height,
		dirX,
		dirZ,
		fraction,
		speed
	};

}

/** Share of the drift reached at height fraction u: none, and rising level, at the vent; all at the crown. */
export function windCurve( u ) {

	const t = clamp( u, 0, 1 );
	return 0.62 * pow( t, 1.65 ) + 0.38 * t * t * t;

}

/** The column's axis at height y, in local metres. */
export function columnCenter( y, options = {}, windOverride ) {

	const opts = readOptions( options );
	const u = clamp( y / opts.height, 0, 1 );
	const bend = plumeBend( opts, windOverride );
	const f = windCurve( u );
	// `|| 0` turns the -0 of a westward or southward wind at the vent into 0.
	return { x: ( bend.x * f ) || 0, y: clamp( y, 0, opts.height ), z: ( bend.z * f ) || 0 };

}

/** The column's radius at height y, in metres. */
export function columnRadius( y, options = {} ) {

	const opts = readOptions( options );
	if ( y < 0 || y >= opts.height ) return 0;
	const u = y / opts.height;
	const r0 = opts.ventWidth * 0.5;
	const spread = plumeSpread( opts );
	// Air drawn in widens the trunk. Where the vapour stops rising it spreads into a cap, which closes
	// over in a dome.
	const trunk = r0 + TRUNK * opts.height * pow( u, TRUNK_POWER );
	const umbrella = spread * opts.height * UMBRELLA * smooth( u, 0.48, 0.84 );
	const crownArg = clamp( ( u - 0.78 ) / 0.22, 0, 1 );
	const dome = sqrt( max( 0, 1 - pow( crownArg, 2.2 ) ) );
	return ( trunk + umbrella ) * dome;

}

/**
 * A convex solid that holds the column and every billow: rings about a straight axis from the vent to the
 * drifted crown, sized by the upper concave hull of how far the vapour can reach at each height. A ray
 * leaves a convex solid once, so the plume is drawn once per pixel, and it hugs the column, so terrain
 * beside the column cannot hide it. Returns the rings ({ y, x, z, radius }), and positions and an index
 * for a mesh of `segments` sides wound outward.
 */
export function plumeHull( options = {}, windOverride, segments = 20 ) {

	const opts = readOptions( options );
	const bend = plumeBend( opts, windOverride );
	const { height, ventWidth } = opts;
	const top = height * 1.03;
	const samples = 32;
	const bendLength = hypot( bend.x, bend.z );
	const hull = [];
	for ( let i = 0; i <= samples; i ++ ) {

		const y = ( i / samples ) * top;
		const u = min( 1, y / height );
		const r = columnRadius( min( y, height * 0.999 ), opts );
		const cap = smooth( u, 0.52, 0.88 );
		// Eddies and the rolling cap push vapour out to about 1.4 radii; the cap trails downwind; and the
		// real axis curves away from the straight one by up to a quarter of the drift.
		const reach = r * ( 1.36 + 0.12 * u ) + ventWidth * 0.18 + bend.fraction * cap * r * 0.32 + bendLength * abs( y / height - windCurve( u ) );
		const point = { y, e: reach };
		while ( hull.length >= 2 ) {

			const a = hull[ hull.length - 2 ], b = hull[ hull.length - 1 ];
			if ( ( b.y - a.y ) * ( point.e - a.e ) - ( b.e - a.e ) * ( point.y - a.y ) < 0 ) break;
			hull.pop();

		}

		hull.push( point );

	}

	// A fixed number of rings, so a change of wind only moves vertices.
	while ( hull.length < samples + 1 ) hull.push( hull[ hull.length - 1 ] );
	const grow = 1 / Math.cos( Math.PI / segments );
	const rings = hull.map( ( { y, e } ) => ( { y, x: bend.x * y / height, z: bend.z * y / height, radius: e * grow } ) );

	const positions = new Float32Array( ( rings.length * segments + 2 ) * 3 );
	let o = 0;
	for ( const ring of rings ) {

		for ( let k = 0; k < segments; k ++ ) {

			const angle = ( k / segments ) * Math.PI * 2;
			positions[ o ++ ] = ring.x + ring.radius * Math.cos( angle );
			positions[ o ++ ] = ring.y;
			positions[ o ++ ] = ring.z + ring.radius * Math.sin( angle );

		}

	}

	const first = rings[ 0 ], last = rings[ rings.length - 1 ];
	positions.set( [ first.x, first.y, first.z, last.x, last.y, last.z ], o );
	const bottom = rings.length * segments, crown = bottom + 1;
	const index = [];
	for ( let j = 0; j < rings.length - 1; j ++ ) {

		for ( let k = 0; k < segments; k ++ ) {

			const a = j * segments + k, b = j * segments + ( k + 1 ) % segments;
			const c = b + segments, d = a + segments;
			index.push( a, c, b, a, d, c );

		}

	}

	for ( let k = 0; k < segments; k ++ ) {

		const k1 = ( k + 1 ) % segments;
		index.push( bottom, k, k1 );
		index.push( crown, ( rings.length - 1 ) * segments + k1, ( rings.length - 1 ) * segments + k );

	}

	return { rings, positions, index };

}

/** Local-space axis-aligned box (metres) around plumeHull(): the plume and its billows. */
export function plumeBounds( options = {}, windOverride ) {

	const { rings } = plumeHull( options, windOverride );
	let minX = Infinity, maxX = - Infinity;
	let minZ = Infinity, maxZ = - Infinity;
	for ( const { x, z, radius } of rings ) {

		minX = min( minX, x - radius );
		maxX = max( maxX, x + radius );
		minZ = min( minZ, z - radius );
		maxZ = max( maxZ, z + radius );

	}

	return {
		min: { x: minX, y: 0, z: minZ },
		max: { x: maxX, y: rings[ rings.length - 1 ].y, z: maxZ }
	};

}

/** Steps across the column for a camera this far away: few at 100 km, more at 5 km and inside. */
export function plumeStepCount( distance, height = PLUME_PRESETS.ice.height ) {

	const ratio = max( 0, distance ) / max( 100, height );
	const t = smooth( log2( ratio + 0.15 ), log2( 0.30 ), log2( 12.15 ) );
	return round( lerp( 50, 14, t ) );

}

/** Glow of a hot vent at height fraction u, as linear RGB: none below 650 K, cooling with height. */
export function plumeThermalGlow( temperature, normalizedHeight = 0 ) {

	const temp = max( 0, Number( temperature ) || 0 );
	if ( temp <= 650 ) return { r: 0, g: 0, b: 0 };
	const u = clamp( normalizedHeight, 0, 1 );
	const localTemp = temp * exp( - u * 5.8 );
	if ( localTemp <= 650 ) return { r: 0, g: 0, b: 0 };
	const heat = clamp( ( localTemp - 650 ) / 850, 0, 2 );
	const energy = pow( heat, 3.1 ) * 5.5;
	// Deep red at 750 K, orange at 1150 K, gold at 1500 K.
	const r = energy * 1.0;
	const g = energy * clamp( 0.14 + 0.52 * smooth( localTemp, 780, 1450 ), 0, 1 );
	const b = energy * clamp( 0.015 + 0.24 * smooth( localTemp, 1080, 1650 ), 0, 1 );
	return { r, g, b };

}

// Value noise that tiles, on a lattice of `cells` per axis, added into `out`.
function addPeriodicOctave( out, size, cells, weight, random ) {

	const mask = cells - 1;
	const grid = Float32Array.from( { length: cells * cells * cells }, random );
	const invStep = cells / size;
	const fade = t => t * t * t * ( t * ( t * 6 - 15 ) + 10 );

	for ( let k = 0, i = 0; k < size; k ++ ) {

		const fz = k * invStep;
		const z0 = floor( fz ), z1 = ( z0 + 1 ) & mask, wz = fade( fz - z0 );
		const az = z0 * cells, bz = z1 * cells;
		for ( let j = 0; j < size; j ++ ) {

			const fy = j * invStep;
			const y0 = floor( fy ), y1 = ( y0 + 1 ) & mask, wy = fade( fy - y0 );
			const a0 = ( az + y0 ) * cells, a1 = ( az + y1 ) * cells;
			const b0 = ( bz + y0 ) * cells, b1 = ( bz + y1 ) * cells;
			for ( let h = 0; h < size; h ++ ) {

				const fx = h * invStep;
				const x0 = floor( fx ), x1 = ( x0 + 1 ) & mask, wx = fade( fx - x0 );
				const lo = lerp( lerp( grid[ a0 + x0 ], grid[ a0 + x1 ], wx ), lerp( grid[ a1 + x0 ], grid[ a1 + x1 ], wx ), wy );
				const hi = lerp( lerp( grid[ b0 + x0 ], grid[ b0 + x1 ], wx ), lerp( grid[ b1 + x0 ], grid[ b1 + x1 ], wx ), wy );
				out[ i ++ ] += weight * ( lerp( lo, hi, wz ) - 0.5 );

			}

		}

	}

}

// Cellular noise that tiles: distance to the nearest of one random point per cell, into one channel.
function bakeWorleyChannel( rgba, channel, size, cells, random ) {

	const count = cells * cells * cells;
	const pts = new Float32Array( count * 3 );
	for ( let cz = 0, p = 0; cz < cells; cz ++ ) {

		for ( let cy = 0; cy < cells; cy ++ ) {

			for ( let cx = 0; cx < cells; cx ++, p += 3 ) {

				pts[ p ] = cx + 0.1 + 0.8 * random();
				pts[ p + 1 ] = cy + 0.1 + 0.8 * random();
				pts[ p + 2 ] = cz + 0.1 + 0.8 * random();

			}

		}

	}

	const step = size / cells;
	const invSize = cells / size;
	const neighbours = new Float32Array( 27 * 3 );

	for ( let cz = 0; cz < cells; cz ++ ) {

		for ( let cy = 0; cy < cells; cy ++ ) {

			for ( let cx = 0; cx < cells; cx ++ ) {

				// Gather the 27 wrapped neighbour feature points once for every voxel in this cell.
				let n = 0;
				for ( let dz = - 1; dz <= 1; dz ++ ) {

					const nz = ( cz + dz + cells ) % cells;
					const oz = cz + dz - nz;
					for ( let dy = - 1; dy <= 1; dy ++ ) {

						const ny = ( cy + dy + cells ) % cells;
						const oy = cy + dy - ny;
						const row = ( nz * cells + ny ) * cells;
						for ( let dx = - 1; dx <= 1; dx ++ ) {

							const nx = ( cx + dx + cells ) % cells;
							const ox = cx + dx - nx;
							const p = ( row + nx ) * 3;
							neighbours[ n ++ ] = pts[ p ] + ox;
							neighbours[ n ++ ] = pts[ p + 1 ] + oy;
							neighbours[ n ++ ] = pts[ p + 2 ] + oz;

						}

					}

				}

				const zStart = cz * step, yStart = cy * step, xStart = cx * step;
				for ( let kz = 0; kz < step; kz ++ ) {

					const iz = zStart + kz;
					const vz = ( iz + 0.5 ) * invSize;
					const slice = iz * size;
					for ( let ky = 0; ky < step; ky ++ ) {

						const iy = yStart + ky;
						const vy = ( iy + 0.5 ) * invSize;
						const rowIdx = ( slice + iy ) * size;
						for ( let kx = 0; kx < step; kx ++ ) {

							const ix = xStart + kx;
							const vx = ( ix + 0.5 ) * invSize;
							let best = 9;
							for ( let m = 0; m < 81; m += 3 ) {

								const dx = vx - neighbours[ m ];
								const dy = vy - neighbours[ m + 1 ];
								const dz = vz - neighbours[ m + 2 ];
								const d2 = dx * dx + dy * dy + dz * dz;
								if ( d2 < best ) best = d2;

							}

							rgba[ ( rowIdx + ix ) * 4 + channel ] = min( 255, max( 0, round( sqrt( best ) * 244 ) ) );

						}

					}

				}

			}

		}

	}

}

/**
 * The two tiling noise volumes, made on the CPU from the seed alone:
 * - curl: RGB an eddy velocity with no divergence (the curl of a noise potential), A a broad noise.
 * - worley: RGB cellular noise at three scales (coarse, medium, fine), A a broad noise.
 */
export function plumeNoiseTables( seed = 1, size = NOISE_SIZE ) {

	const random = mulberry( seed );
	const total = size * size * size;
	const mask = size - 1;
	const shift = round( log2( size ) );
	const octaves = size >= 32 ? [ [ 4, 1.0 ], [ 8, 0.45 ], [ 16, 0.16 ] ] : [ [ 2, 1.0 ], [ 4, 0.48 ] ];

	// A vector potential of three independent noises...
	const px = new Float32Array( total );
	const py = new Float32Array( total );
	const pz = new Float32Array( total );
	const mass = new Float32Array( total );
	for ( const [ cells, weight ] of octaves ) {

		addPeriodicOctave( px, size, cells, weight, random );
		addPeriodicOctave( py, size, cells, weight, random );
		addPeriodicOctave( pz, size, cells, weight, random );
		addPeriodicOctave( mass, size, cells, weight * ( cells === octaves[ 0 ][ 0 ] ? 1.0 : 0.8 ), random );

	}

	// ...whose curl has no divergence, so the eddies neither gather nor thin the vapour.
	const curlFloat = new Float32Array( total * 3 );
	let sumSq = 0;
	for ( let z = 0, o = 0; z < size; z ++ ) {

		const zm = ( z - 1 & mask ) << shift;
		const zp = ( z + 1 & mask ) << shift;
		const z0 = z << shift;
		for ( let y = 0; y < size; y ++ ) {

			const ym = ( y - 1 & mask );
			const yp = ( y + 1 & mask );
			const row = ( z0 + y ) << shift;
			const rowYm = ( z0 + ym ) << shift;
			const rowYp = ( z0 + yp ) << shift;
			const rowZm = ( zm + y ) << shift;
			const rowZp = ( zp + y ) << shift;
			for ( let x = 0; x < size; x ++, o += 3 ) {

				const xm = x - 1 & mask;
				const xp = x + 1 & mask;
				const cx = ( pz[ rowYp + x ] - pz[ rowYm + x ] ) - ( py[ rowZp + x ] - py[ rowZm + x ] );
				const cy = ( px[ rowZp + x ] - px[ rowZm + x ] ) - ( pz[ row + xp ] - pz[ row + xm ] );
				const cz = ( py[ row + xp ] - py[ row + xm ] ) - ( px[ rowYp + x ] - px[ rowYm + x ] );
				curlFloat[ o ] = cx;
				curlFloat[ o + 1 ] = cy;
				curlFloat[ o + 2 ] = cz;
				sumSq += cx * cx + cy * cy + cz * cz;

			}

		}

	}

	const invRms = 1 / max( 1e-6, sqrt( sumSq / ( total * 3 ) ) * 2.4 );
	const curl = new Uint8Array( total * 4 );
	for ( let i = 0, c = 0, q = 0; i < total; i ++, c += 3, q += 4 ) {

		curl[ q ] = min( 255, max( 0, round( 128 + 127 * clamp( curlFloat[ c ] * invRms, - 1, 1 ) ) ) );
		curl[ q + 1 ] = min( 255, max( 0, round( 128 + 127 * clamp( curlFloat[ c + 1 ] * invRms, - 1, 1 ) ) ) );
		curl[ q + 2 ] = min( 255, max( 0, round( 128 + 127 * clamp( curlFloat[ c + 2 ] * invRms, - 1, 1 ) ) ) );
		curl[ q + 3 ] = min( 255, max( 0, round( 128 + 260 * clamp( mass[ i ], - 0.5, 0.5 ) ) ) );

	}

	const worley = new Uint8Array( total * 4 );
	const scales = size >= 64 ? [ 4, 8, 16 ] : size >= 32 ? [ 4, 8, 16 ] : [ 2, 4, 8 ];
	bakeWorleyChannel( worley, 0, size, scales[ 0 ], random );
	bakeWorleyChannel( worley, 1, size, scales[ 1 ], random );
	bakeWorleyChannel( worley, 2, size, scales[ 2 ], random );

	const fbm = new Float32Array( total );
	for ( const [ cells, weight ] of octaves ) addPeriodicOctave( fbm, size, cells, weight, random );
	for ( let i = 0; i < total; i ++ ) {

		worley[ i * 4 + 3 ] = min( 255, max( 0, round( 128 + 270 * clamp( fbm[ i ], - 0.5, 0.5 ) ) ) );

	}

	return { curl, worley, size };

}

function make3DTexture( data, size ) {

	const map = new THREE.Data3DTexture( data, size, size, size );
	map.format = THREE.RGBAFormat;
	map.type = THREE.UnsignedByteType;
	map.minFilter = THREE.LinearFilter;
	map.magFilter = THREE.LinearFilter;
	map.wrapS = map.wrapT = map.wrapR = THREE.RepeatWrapping;
	map.generateMipmaps = false;
	map.needsUpdate = true;
	return map;

}

// The ray's starting offset for a pixel, fixed to the screen so it never crawls: the four pixels of each 2 x 2
// block start a quarter step apart, plus a little randomness. The composite averages each 2 x 2 block, so
// together they sample the step four times as finely.
const plumeHash = wgslFn( `
fn plumeHash( pixel: vec2f ) -> f32 {
	let x = u32( pixel.x );
	let y = u32( pixel.y );
	var h = x * 1973u + y * 9277u + 26699u;
	h = ( h ^ ( h >> 16u ) ) * 0x7feb352du;
	h = ( h ^ ( h >> 15u ) ) * 0x846ca68bu;
	h = h ^ ( h >> 16u );
	let bx = f32( x & 1u );
	let by = f32( y & 1u );
	// 0, 1/2, 3/4 and 1/4 across the block.
	return 0.5 * bx + 0.75 * by - bx * by + 0.25 * f32( h & 0xffffffu ) / 16777216.0;
}
` );

// Henyey-Greenstein lobes: a sharp forward one for the silver lining, a broad one, and a little back scatter.
// x is the phase for single scattering, y a flatter one for light that has bounced.
const plumePhase = wgslFn( `
fn plumePhase( cosTheta: f32 ) -> vec2f {
	let g1 = 0.74;
	let g2 = 0.28;
	let g3 = -0.24;
	let p1 = ( 1.0 - g1 * g1 ) / pow( max( 0.02, 1.0 + g1 * g1 - 2.0 * g1 * cosTheta ), 1.5 );
	let p2 = ( 1.0 - g2 * g2 ) / pow( max( 0.05, 1.0 + g2 * g2 - 2.0 * g2 * cosTheta ), 1.5 );
	let p3 = ( 1.0 - g3 * g3 ) / pow( max( 0.05, 1.0 + g3 * g3 - 2.0 * g3 * cosTheta ), 1.5 );
	return vec2f( ( 0.46 * p1 + 0.34 * p2 + 0.20 * p3 ) * 0.07957747, ( 0.55 * p2 + 0.45 ) * 0.07957747 );
}
` );

// Downwind drift of the axis at height fraction u, as windCurve() on the CPU.
const plumeDrift = wgslFn( `
fn plumeDrift( u: f32 ) -> f32 {
	let c = clamp( u, 0.0, 1.0 );
	return 0.62 * pow( max( c, 1e-5 ), 1.65 ) + 0.38 * c * c * c;
}
` );

// How far p lies outside an open cylinder that holds the column and every billow, in metres.
const plumePreDist = wgslFn( `
fn plumePreDist( p: vec3f, shape: vec4f, bend: vec4f, bendFrac: f32 ) -> f32 {
	let uc = clamp( p.y / shape.x, 0.0, 1.0 );
	let f = plumeDrift( uc );
	let rel = vec2f( p.x - bend.x * f, p.z - bend.y * f );
	let trunk = shape.y + ${ TRUNK } * shape.x * pow( max( uc, 1e-5 ), ${ TRUNK_POWER } );
	let umbrella = shape.z * shape.x * ${ UMBRELLA } * smoothstep( 0.48, 0.84, uc );
	return length( rel ) - ( trunk + umbrella ) * 1.45 * ( 1.0 + 0.30 * bendFrac );
}
`, [ plumeDrift ] );

// The column at the height of p: x = distance from the axis over the radius, y = radius in metres,
// z = height over the column's height, w = how far the cap has spread. Matches columnRadius().
const plumeEnvelope = wgslFn( `
fn plumeEnvelope( p: vec3f, shape: vec4f, bend: vec4f, bendFrac: f32 ) -> vec4f {
	let u = p.y / shape.x;
	if ( u <= 0.0 || u >= 1.03 ) { return vec4f( 99.0, 1.0, u, 0.0 ); }
	let uc = clamp( u, 0.0, 1.0 );
	let f = plumeDrift( uc );
	let trunk = shape.y + ${ TRUNK } * shape.x * pow( max( uc, 1e-5 ), ${ TRUNK_POWER } );
	let cap = smoothstep( 0.48, 0.84, uc );
	let umbrella = shape.z * shape.x * ${ UMBRELLA } * cap;
	let crown = clamp( ( uc - 0.78 ) / 0.22, 0.0, 1.0 );
	let radius = max( 1.0, ( trunk + umbrella ) * sqrt( max( 0.0, 1.0 - pow( max( crown, 1e-5 ), 2.2 ) ) ) );
	var rel = vec2f( p.x - bend.x * f, p.z - bend.y * f );
	// A strong crosswind drags the spreading cap downwind.
	let along = dot( rel, bend.zw );
	if ( along > 0.0 && bendFrac > 0.01 && cap > 0.0 ) {
		rel -= bend.zw * ( along * ( 1.0 - 1.0 / ( 1.0 + 0.30 * bendFrac * cap ) ) );
	}
	return vec4f( length( rel ) / radius, radius, uc, cap );
}
`, [ plumeDrift ] );

// Displacement of the vapour at p by the eddies (xyz, metres) and a broad variation in mass (w).
// The curl field rises with the column, and the eddies grow as the column widens.
const plumeWarp = wgslFn( `
fn plumeWarp( p: vec3f, env: vec4f, bend: vec4f, flow: vec4f, scale: vec4f,
		curlTex: texture_3d<f32>, curlSampler: sampler ) -> vec4f {
	let f = plumeDrift( env.z );
	let rel = vec2f( p.x - bend.x * f, p.z - bend.y * f );
	let seedOff = vec3f( scale.w, fract( scale.w * 1.618 ), fract( scale.w * 2.718 ) );
	let c = textureSampleLevel( curlTex, curlSampler, vec3f( rel.x, p.y, rel.y ) * scale.x - vec3f( 0.0, flow.x, 0.0 ) + seedOff, 0.0 );
	// Displacement is capped well below the eddies' wavelength: more would shear the cells into streaks.
	let amp = min( env.y * scale.z * ( 0.34 + 0.1 * env.z ), 0.08 / scale.x ) * smoothstep( 0.0, 0.09, env.z );
	// The cap rolls outward, and a little down, at its rim.
	let push = env.w * smoothstep( 0.25, 0.95, env.x ) * env.y * 0.14;
	let outward = rel / max( length( rel ), 1.0 );
	return vec4f( ( c.xyz * 2.0 - 1.0 ) * amp + vec3f( outward.x * push, - push * 0.35, outward.y * push ), c.a );
}
`, [ plumeDrift ] );

// The column's profile at p, carved into rounded lobes by cellular noise at up to four scales and moved by the
// eddies. Octaves smaller than the footprint (metres) fade out. Returns ( carved field, thinning ): the
// vapour's edge is where the field crosses zero.
const plumeDensity = wgslFn( `
fn plumeDensity( p: vec3f, env: vec4f, warp: vec4f, bend: vec4f, flow: vec4f, scale: vec4f, look: vec4f,
		footprint: f32, worleyTex: texture_3d<f32>, worleySampler: sampler ) -> vec2f {
	let u = env.z;
	let f = plumeDrift( u );
	let warped = vec3f( p.x - bend.x * f, p.y, p.z - bend.y * f ) + warp.xyz;
	var rel = warped.xz;
	let along = dot( rel, bend.zw );
	if ( along > 0.0 && flow.w > 0.01 && env.w > 0.0 ) {
		rel -= bend.zw * ( along * ( 1.0 - 1.0 / ( 1.0 + 0.28 * flow.w * env.w ) ) );
	}
	let r = length( rel ) / env.y;
	let base = ( 1.0 - smoothstep( 0.35, 1.15, r ) ) * smoothstep( 0.0, 0.028, u ) * ( 1.0 - smoothstep( 0.91, 1.005, u ) ) * ( 0.8 + 0.4 * warp.w );
	if ( base <= 0.005 ) { return vec2f( 0.0, 1.0 ); }

	let seedOff = vec3f( scale.w, fract( scale.w * 1.618 ), fract( scale.w * 2.718 ) ) * 0.5;
	let period = 1.0 / scale.y;
	let medium = 1.0 - smoothstep( period * 0.035, period * 0.11, footprint );
	let fine = 1.0 - smoothstep( period * 0.016, period * 0.055, footprint );
	let finest = 1.0 - smoothstep( period * 0.010, period * 0.040, footprint );
	let w1 = textureSampleLevel( worleyTex, worleySampler, warped * scale.y - vec3f( 0.0, flow.y, 0.0 ) + seedOff, 0.0 );
	// Lobes grow with the column: small cells near the vent, large ones in the cap.
	let grow = smoothstep( 0.0, 0.7, u );
	let coarseW = mix( 0.45, 0.7, grow );
	let mediumW = mix( 0.4, 0.25, grow ) * medium;
	let fineW = mix( 0.15, 0.05, grow ) * fine;
	// Weights are renormalised, so fading an octave changes detail but never the mean shape.
	var cells = ( coarseW * w1.r + mediumW * w1.g + fineW * w1.b ) / ( coarseW + mediumW + fineW );
	if ( finest > 0.01 ) {
		// A second, rotated lookup at an irrational scale hides the tiling. Shifting by flow.z before the
		// rotation keeps it rising straight up.
		let turn = mat3x3f( 0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64 );
		let w2 = textureSampleLevel( worleyTex, worleySampler, turn * ( warped * ( scale.y * 1.7320508 ) - vec3f( 0.0, flow.z, 0.0 ) ) + vec3f( 0.37, 0.19, 0.61 ), 0.0 );
		cells = mix( cells, 0.85 * cells + 0.15 * ( 0.6 * w2.g + 0.4 * w2.b ), finest );
	}
	// Squared, the cells round into domes instead of cones: florets, not pits.
	cells = cells * cells * 2.4;
	// The middle of the column is thin, so from inside it the lit walls show through, and what vapour there
	// is gathers into wisps around the medium and fine cells.
	let wisp = 0.08 + 3.2 * smoothstep( 0.5, 0.15, 0.6 * w1.g + 0.4 * w1.b );
	let hollow = mix( 0.15 * wisp, 1.0, smoothstep( 0.3, 0.8, r ) );
	// The outermost layer is thin too, so where the plume meets the haze its edge is translucent.
	let outer = mix( 0.4, 1.0, smoothstep( 1.2, 0.8, r ) );
	return vec2f( base - look.y * cells, hollow * outer );
}
`, [ plumeDrift ] );

// Density from the carved field and the thinning of the middle. Applied after the volume is filtered, so a
// lobe's edge is as smooth and sharp between voxels as at them. Each lobe thickens toward its heart, which
// shades it like a cauliflower floret.
const plumeShape = wgslFn( `
fn plumeShape( field: vec4f, look: vec4f ) -> f32 {
	return field.y * smoothstep( 0.0, look.z, field.x ) * ( 0.25 + 0.75 * smoothstep( 0.05, 0.6, field.x ) );
}
` );

// One voxel of the field volume: ( carved field, thinning, height ). Octaves finer than the voxel are left
// out, so the volume holds no aliasing; outside the column the field is -1.
const plumeBakeDensity = wgslFn( `
fn plumeBakeDensity( cell: vec3f, size: vec3f, boxMin: vec3f, boxMax: vec3f, shape: vec4f, bend: vec4f,
		flow: vec4f, scale: vec4f, look: vec4f, curlTex: texture_3d<f32>, curlSampler: sampler,
		worleyTex: texture_3d<f32>, worleySampler: sampler ) -> vec4f {
	let p = mix( boxMin, boxMax, ( cell + 0.5 ) / size );
	let env = plumeEnvelope( p, shape, bend, flow.w );
	if ( env.x >= 1.42 || env.z <= 0.0 || env.z >= 1.01 ) { return vec4f( -1.0, 0.0, 0.0, 0.0 ); }
	let warp = plumeWarp( p, env, bend, flow, scale, curlTex, curlSampler );
	let voxel = ( boxMax.y - boxMin.y ) / size.y;
	let s = plumeDensity( p, env, warp, bend, flow, scale, look, voxel * 1.5, worleyTex, worleySampler );
	return vec4f( s.x, s.y, env.z, 0.0 );
}
`, [ plumeEnvelope, plumeWarp, plumeDensity ] );

// One voxel of the light volume, which has half the density volume's resolution: ( optical depth toward the
// sun, optical depth straight up ). The sun's ray is traced through the density volume in lengthening steps.
const plumeBakeLight = wgslFn( `
fn plumeBakeLight( cell: vec3f, size: vec3f, boxMin: vec3f, boxMax: vec3f, sunDir: vec3f, sigma: vec2f,
		steps: f32, look: vec4f, volTex: texture_3d<f32>, volSampler: sampler ) -> vec4f {
	let uvw = ( cell + 0.5 ) / size;
	// Far from any vapour (the filtered field over this cell well below zero) no light is ever looked up.
	if ( textureSampleLevel( volTex, volSampler, uvw, 0.0 ).x < -0.4 ) { return vec4f( 0.0, 0.0, 0.0, 1.0 ); }
	let extent = boxMax - boxMin;
	let p = boxMin + uvw * extent;
	let voxel = extent.y / size.y;
	var tau = 0.0;
	var s = voxel * 0.5;
	let count = i32( steps );
	for ( var n: i32 = 0; n < count; n++ ) {
		let ds = voxel * ( 0.75 + 0.25 * f32( n ) );
		let q = ( p + sunDir * ( s + ds * 0.5 ) - boxMin ) / extent;
		if ( any( q < vec3f( 0.0 ) ) || any( q > vec3f( 1.0 ) ) ) { break; }
		tau += plumeShape( textureSampleLevel( volTex, volSampler, q, 0.0 ), look ) * ds;
		s += ds;
	}
	let lift = voxel / extent.y;
	let up = plumeShape( textureSampleLevel( volTex, volSampler, uvw + vec3f( 0.0, lift, 0.0 ), 0.0 ), look ) * 2.0
		+ plumeShape( textureSampleLevel( volTex, volSampler, uvw + vec3f( 0.0, lift * 3.0, 0.0 ), 0.0 ), look ) * 2.0
		+ plumeShape( textureSampleLevel( volTex, volSampler, uvw + vec3f( 0.0, lift * 6.0, 0.0 ), 0.0 ), look ) * 4.0
		+ plumeShape( textureSampleLevel( volTex, volSampler, uvw + vec3f( 0.0, lift * 11.0, 0.0 ), 0.0 ), look ) * 6.0;
	return vec4f( tau * sigma.x, up * voxel * sigma.y, 0.0, 1.0 );
}
`, [ plumeShape ] );

// Direction through a point of the screen (uv, top left at 0) in the plume's own frame.
const plumeRay = wgslFn( `
fn plumeRay( uv: vec2f, projInv: mat4x4f, viewToLocal: mat4x4f ) -> vec3f {
	let v = projInv * vec4f( uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.5, 1.0 );
	return normalize( ( viewToLocal * vec4f( v.xyz / v.w, 0.0 ) ).xyz );
}
` );

// The finest cells, carved into the edge of the vapour at march time where a pixel can resolve them: the
// density minus cellular noise moved with the flow. It only erodes, and only near the edge, so it sharpens
// florets without adding vapour.
const plumeFine = wgslFn( `
fn plumeFine( p: vec3f, field: f32, footprint: f32, shape: vec4f, bend: vec4f, flow: vec4f, scale: vec4f,
		look: vec4f, strength: f32, worleyTex: texture_3d<f32>, worleySampler: sampler ) -> f32 {
	if ( field <= 0.0 || field >= look.z + 1.2 * strength ) { return field; }
	let period = 1.0 / scale.y;
	let show = 1.0 - smoothstep( period * 0.02, period * 0.05, footprint );
	if ( show < 0.01 ) { return field; }
	let d = plumeDrift( clamp( p.y / shape.x, 0.0, 1.0 ) );
	let q = vec3f( p.x - bend.x * d, p.y, p.z - bend.y * d ) * scale.y + vec3f( 0.31, 0.17 - flow.y, 0.53 );
	let c = textureSampleLevel( worleyTex, worleySampler, q, 0.0 ).b;
	return field - strength * show * c * c * 2.2;
}
`, [ plumeDrift ] );

// The ray march through the baked volumes. Returns premultiplied ( radiance, alpha ). Built twice, with and
// without the glow of a hot vent: a cold plume's shader is smaller, so more of it runs at once.
const plumeMarchSource = `
fn plumeMarch( eye: vec3f, rayDir: vec3f, pixel: vec2f, boxMin: vec3f, boxMax: vec3f,
		shape: vec4f, bend: vec4f, flow: vec4f, look: vec4f, quality: vec4f, light: vec4f,
		sunDir: vec3f, sunColor: vec3f, skyColor: vec3f, haze: vec4f, pigment: vec4f,
		scale: vec4f, view: vec4f, volTex: texture_3d<f32>, volSampler: sampler,
		lightTex: texture_3d<f32>, lightSampler: sampler, worleyTex: texture_3d<f32>, worleySampler: sampler ) -> vec4f {

	// Ray against the box, which also works with the eye inside it.
	let safeDir = select( rayDir, vec3f( 1e-6 ), abs( rayDir ) < vec3f( 1e-6 ) );
	let invDir = 1.0 / safeDir;
	let t0 = ( boxMin - eye ) * invDir;
	let t1 = ( boxMax - eye ) * invDir;
	let tNear = min( t0, t1 );
	let tFar = max( t0, t1 );
	var tEnter = max( max( tNear.x, tNear.y ), max( tNear.z, 0.0 ) );
	var tExit = min( min( tFar.x, tFar.y ), tFar.z );
	if ( tExit - tEnter <= 0.05 ) { return vec4f( 0.0 ); }

	let height = shape.x;
	let yTop = height * 1.015;
	let yEnter = eye.y + rayDir.y * tEnter;
	if ( yEnter > yTop ) {
		if ( rayDir.y >= -1e-5 ) { return vec4f( 0.0 ); }
		tEnter += ( yTop - yEnter ) / rayDir.y;
	}
	let yExit = eye.y + rayDir.y * tExit;
	if ( yExit > yTop ) {
		if ( rayDir.y <= 1e-5 ) { return vec4f( 0.0 ); }
		tExit += ( yTop - yExit ) / rayDir.y;
	}
	if ( tExit - tEnter <= 0.5 ) { return vec4f( 0.0 ); }

	// Close in on the column from both ends: empty sky costs no texture reads.
	let outerScale = 1.45 * ( 1.0 + 0.30 * flow.w );
	let lip = max( 0.25, length( rayDir.xz ) + abs( rayDir.y ) * ( outerScale * ( 0.12 + 0.86 * shape.z ) + 2.17 * flow.w ) );
	let invLip = 0.92 / lip;
	for ( var k: i32 = 0; k < 6; k++ ) {
		let df = plumePreDist( eye + rayDir * tEnter, shape, bend, flow.w );
		if ( df <= 0.0 ) { break; }
		tEnter += df * invLip;
		if ( tEnter >= tExit ) { return vec4f( 0.0 ); }
	}
	for ( var k: i32 = 0; k < 5; k++ ) {
		let db = plumePreDist( eye + rayDir * tExit, shape, bend, flow.w );
		if ( db <= 0.0 ) { break; }
		tExit -= db * invLip;
		if ( tExit <= tEnter ) { return vec4f( 0.0 ); }
	}
	let span = tExit - tEnter;
	if ( span <= 0.5 ) { return vec4f( 0.0 ); }

	// The same step budget for the whole draw, from the distance to the column (plumeStepCount on the CPU).
	let camDist = length( eye - vec3f( bend.x * 0.35, height * 0.45, bend.y * 0.35 ) );
	let distT = smoothstep( log2( 0.30 ), log2( 12.15 ), log2( camDist / max( 100.0, height ) + 0.15 ) );
	// Dark vapour hides what is behind it and its light varies little, so it takes fewer steps and a ray
	// through it stops sooner.
	let darkness = 1.0 - dot( pigment.rgb, vec3f( 0.2126, 0.7152, 0.0722 ) );
	let budget = mix( 50.0, 14.0, distT ) * quality.x * view.w * ( 1.0 - 0.2 * darkness );
	let cutoff = quality.y * ( 1.0 + 1.2 * darkness );
	let dsFar = span / budget;
	let dsDense = max( dsFar * 0.15, 2.0 );

	let extent = boxMax - boxMin;
	let invExtent = 1.0 / extent;
	let jitter = plumeHash( pixel );
	let cosTheta = dot( rayDir, sunDir );
	let phase = plumePhase( cosTheta );
	let daylight = smoothstep( -0.10, 0.08, sunDir.y );
	let backlit = smoothstep( 0.15, 0.92, cosTheta );
	let sunGain = sunColor * ( light.x * daylight );
	let albedo = pigment.rgb;
	let albedoLuma = dot( albedo, vec3f( 0.2126, 0.7152, 0.0722 ) );
	let sigmaT = shape.w * look.x;
	let ventTemp = pigment.a;
	let heatOn = smoothstep( 650.0, 880.0, ventTemp );
	let nearSoft = min( 18.0, span * 0.06 );
	// Sky light drawn toward its own brightness and a little cooler: shaded vapour is grey, not the sky's hue.
	let cool = vec3f( 0.93, 0.98, 1.06 );
	let skyLight = mix( skyColor, vec3f( dot( skyColor, vec3f( 0.2126, 0.7152, 0.0722 ) ) ) * cool, 0.7 );
	let hazeLight = mix( haze.rgb, vec3f( dot( haze.rgb, vec3f( 0.2126, 0.7152, 0.0722 ) ) ) * cool, 0.7 );
	let iso = 0.07957747;
	let share = light.z * albedoLuma;
	// The volumes were baked view.y seconds of rise ago; looking them up that far down keeps the vapour
	// moving smoothly between bakes.
	let lag = vec3f( 0.0, view.y, 0.0 );

	var lit = vec3f( 0.0 );
	var transmittance = 1.0;
	// Vapour within nearSoft of the eye is faded out, so the march can start a quarter of the way in.
	tEnter = max( tEnter, nearSoft * 0.25 );
	var t = tEnter + jitter * min( dsFar, max( 2.0, tEnter * 0.25 ) );
	// Long strides through empty air; once the ray has touched vapour, short ones. When a long stride lands
	// in vapour the ray steps back and comes in again finely, so the sunlit skin of a lobe is never skipped.
	var touched = false;
	var lastDs = 0.0;

	for ( var i: i32 = 0; i < 96; i++ ) {
		if ( t >= tExit ) { break; }
		// Near the eye a step is a fraction of the distance: close vapour keeps its shape.
		let reach = min( dsFar, max( 2.0, t * 0.4 ) );
		var ds = min( select( dsFar, dsDense, touched ), reach );
		let p = eye + rayDir * t;
		let uvw = ( p - lag - boxMin ) * invExtent;
		let footprint = max( t, 1.0 ) * view.x;
		var v = textureSampleLevel( volTex, volSampler, uvw, 0.0 );
		v.x = plumeFine( p, v.x, footprint, shape, bend, flow, scale, look, view.z, worleyTex, worleySampler );
		// Fade in the vapour right at the eye, so flying into the plume never pops.
		let density = plumeShape( v, look ) * smoothstep( 0.0, max( 0.5, nearSoft ), t );
		if ( density > 0.004 && ! touched && lastDs > dsDense * 1.5 ) {
			touched = true;
			t = max( tEnter, t - lastDs );
			lastDs = 0.0;
			continue;
		}
		if ( density > 0.004 ) {
			touched = true;
			let u = max( v.z, 0.0 );
			let sky = textureSampleLevel( lightTex, lightSampler, uvw, 0.0 );
			// The light volume is coarse; one look a voxel toward the sun puts back the shading of each lobe.
			let voxel = extent.y / f32( textureDimensions( volTex ).y );
			let lobe = plumeShape( textureSampleLevel( volTex, volSampler, uvw + sunDir * ( voxel * invExtent ), 0.0 ), look );
			// The cone shades the bottom of the column when the sun is low.
			let shadowTau = sky.x + quality.w * lobe * voxel * sigmaT * 1.2
				+ 2.8 * ( 1.0 - smoothstep( -80.0, 40.0, p.y + sunDir.y * 150.0 ) );

			// Four orders of scattering (Wrenninge): each carries a share of the light on, is dimmed b times as
			// much and scatters more evenly. The share follows the albedo, so ice glows deep inside and ash does
			// not. Within a kilometre or so of the eye b rises from 0.5 to 0.65, so the wisps around you stand
			// out from the darker core while the column seen from afar keeps its light shading.
			let b = mix( 0.65, 0.5, smoothstep( 300.0, 1500.0, t ) );
			let rim = look.w * backlit * exp( -shadowTau * 0.65 ) * ( 0.6 + 0.4 * ( 1.0 - min( density, 1.0 ) ) );
			let order0 = ( phase.x + rim * iso ) * exp( -shadowTau );
			let order1 = mix( phase.x, iso, 0.5 ) * exp( -shadowTau * b );
			let order2 = mix( phase.x, iso, 0.75 ) * exp( -shadowTau * b * b );
			let order3 = mix( phase.x, iso, 0.875 ) * exp( -shadowTau * b * b * b );
			let direct = sunGain * ( order0 + share * ( order1 + share * ( order2 + share * order3 ) ) );

			// Sky light from above, haze light from below the cap, less of both under vapour.
			let ao = light.w + ( 1.05 - light.w ) * exp( -sky.y * 0.6 );
			let hemi = mix( hazeLight * 0.34, skyLight, clamp( 0.28 + 0.72 * u, 0.0, 1.0 ) );
			var radiance = albedo * ( direct + hemi * ( light.y * ao ) );

			// A hot vent glows in its throat and lights the ash just above it.
			// glow {
			if ( heatOn > 0.001 && u < 0.42 ) {
				let localT = ventTemp * exp( -u * 5.8 ) * ( 0.75 + 0.35 * min( density, 1.0 ) );
				if ( localT > 650.0 ) {
					let heat = clamp( ( localT - 650.0 ) / 850.0, 0.0, 2.0 );
					let power = pow( max( heat, 1e-4 ), 3.1 ) * 5.2 * heatOn;
					let ember = vec3f(
						1.0,
						clamp( 0.14 + 0.52 * smoothstep( 780.0, 1450.0, localT ), 0.0, 1.0 ),
						clamp( 0.015 + 0.24 * smoothstep( 1080.0, 1650.0, localT ), 0.0, 1.0 )
					);
					radiance += ember * power * ( 0.35 + 0.65 * exp( -density * 1.4 ) );
				}
				radiance += albedo * vec3f( 2.8, 0.75, 0.14 ) * ( heatOn * exp( -max( 0.08, u * 3.2 ) * 2.4 ) * 0.7 );
			}
			// } glow

			// Haze between the eye and this point, thinner with height.
			let hazeAmt = ( 1.0 - exp( -t * haze.a * exp( -p.y / 3600.0 ) ) ) * 0.76;
			radiance = mix( radiance, haze.rgb, hazeAmt );

			// Exact integration over a step of constant density: brightness does not depend on step size.
			// Steps lengthen through thin vapour, where the light changes slowly.
			let extinction = density * sigmaT;
			ds = clamp( 0.2 / extinction, min( dsDense, ds ), reach );
			let stepTrans = exp( -extinction * ds );
			lit += transmittance * radiance * ( 1.0 - stepTrans );
			transmittance *= stepTrans;
			if ( transmittance < cutoff ) {
				transmittance = 0.0;
				break;
			}
		}
		t += ds;
		lastDs = ds;
	}

	return vec4f( lit, 1.0 - transmittance );
}
`;
const marchIncludes = [ plumeHash, plumePhase, plumePreDist, plumeShape, plumeFine ];
const plumeMarchHot = wgslFn( plumeMarchSource, marchIncludes );
const plumeMarchCold = wgslFn( plumeMarchSource.replace( /\/\/ glow \{[\s\S]*?\/\/ \} glow/, '' ), marchIncludes );

function setColor( target, value, fallback ) {

	if ( value === undefined || value === null ) return target.set( fallback );
	if ( value.isColor ) return target.copy( value );
	if ( Array.isArray( value ) ) return target.setRGB( value[ 0 ] || 0, value[ 1 ] || 0, value[ 2 ] || 0 );
	return target.set( value );

}

/**
 * A plume, in local metres with +Y up and the vent at the origin. Needs a WebGPU renderer: it bakes its
 * volumes with compute passes when it is drawn.
 *
 * @param {Object} [options] - seed, height, ventWidth, strength, wind, gravity, colour, temperature;
 * resolution (fraction of the screen to march at, default 0.4), insideResolution (when the eye is in the
 * column, default 0.175), insideSteps (share of the step budget there, default 0.8), bakeInterval (shortest time between bakes, default 1/30 s), volume ([ x, y, z ] voxels, default [ 80, 96, 80 ]), detail (how deep the finest
 * cells carve, default 0.15) and smooth (soften and sharpen the stretched result, default true).
 * @returns {{ mesh: THREE.Mesh, update: Function, dispose: Function, setResolution: Function,
 * look: THREE.Vector4, quality: THREE.Vector4 }}
 */
export function createPlume( options = {} ) {

	const config = readOptions( options );
	// Fraction of the screen's resolution the vapour is marched at: 0.4 keeps a plume filling a third of a
	// 1920 x 1200 screen within 2 ms on a base M4.
	let resolution = clamp( Number( options.resolution ) || 0.4, 0.25, 1 );
	const { curl, worley, size } = plumeNoiseTables( config.seed, NOISE_SIZE );
	const curlTex = make3DTexture( curl, size );
	const worleyTex = make3DTexture( worley, size );
	const curlNode = texture3D( curlTex, vec3( 0 ) );
	const worleyNode = texture3D( worleyTex, vec3( 0 ) );

	const spread = plumeSpread( config );
	const riseSpeed = plumeRiseSpeed( config );
	// Thinner vapour for a wider column, so plumes of any size look as solid.
	const sigmaT = ( 7.4 / max( config.ventWidth, config.height * 0.065 ) ) * pow( config.strength, 0.72 );

	// Tile periods that do not divide each other, so nothing visibly repeats in space or time.
	const curlPeriod = max( 160, config.height * 0.42 );
	const worleyPeriod = max( 140, config.height * 0.34164078 );
	const worleyPeriod2 = worleyPeriod / 1.7320508;
	const seedPhase = ( config.seed % 10007 ) / 10007;

	const uBoxMin = uniform( new THREE.Vector3() );
	const uBoxMax = uniform( new THREE.Vector3() );
	const uShape = uniform( new THREE.Vector4( config.height, config.ventWidth * 0.5, spread, sigmaT ) );
	const uBend = uniform( new THREE.Vector4( 0, 0, 1, 0 ) );
	const uFlow = uniform( new THREE.Vector4( 0, 0, 0, 0 ) );
	const uScale = uniform( new THREE.Vector4( 1 / curlPeriod, 1 / worleyPeriod, clamp( pow( config.strength, 0.2 ), 0.75, 1.35 ), seedPhase ) );
	const uSunDir = uniform( new THREE.Vector3( 0.65, 0.45, 0.61 ).normalize() );
	const uSunColor = uniform( new THREE.Color( 0xfff0d6 ) );
	const uSkyColor = uniform( new THREE.Color( 0x9b7e4c ) );
	const uHaze = uniform( new THREE.Vector4( 0.62, 0.44, 0.20, 0.000038 ) );
	const pigmentColor = setColor( new THREE.Color(), config.colour, PLUME_PRESETS.ice.colour );
	const uPigment = uniform( new THREE.Vector4( pigmentColor.r, pigmentColor.g, pigmentColor.b, config.temperature ) );
	// Look: x scales the opacity, y how deep the cells carve, z how soft the edge of a lobe is, w the extra
	// silver lining against the sun.
	const uLook = uniform( new THREE.Vector4( 1.4, 0.8, 0.4, 1 ) );
	// Cost: x scales the step budget, y is the transmittance at which a ray stops (raised for dark vapour), z is the number of steps
	// toward the sun in the light bake, w weights the extra look toward the sun on each lit step.
	const uQuality = uniform( new THREE.Vector4( 0.8, 0.04, 14, 1 ) );
	// Light: x the sun's strength, y the sky's, z the share of light each order of scattering passes on
	// (times the albedo), w the least sky light that reaches deep inside.
	const uLight = uniform( new THREE.Vector4( 20, 0.4, 0.6, 0.4 ) );
	// View: x the angle of one marched pixel, y how far the vapour has risen since the last bake, z how deep
	// the finest cells carve, w the share of the step budget (lower deep inside the column).
	const uView = uniform( new THREE.Vector4( 0.001, 0, Number( options.detail ?? 0.15 ), 1 ) );

	// Each frame two compute passes bake the vapour into volumes over the box: its density (with the eddies
	// and cells already applied), then the light that reaches each voxel from the sun and from the sky. The
	// march then reads one texel per step.
	const [ NX, NY, NZ ] = options.volume ?? [ 80, 96, 80 ];
	const [ LX, LY, LZ ] = [ NX, NY, NZ ].map( n => Math.ceil( n / 2 ) );
	const makeVolume = ( name, x, y, z ) => {

		const volume = new THREE.Storage3DTexture( x, y, z );
		volume.type = THREE.HalfFloatType;
		volume.generateMipmaps = false;
		volume.wrapS = volume.wrapT = volume.wrapR = THREE.ClampToEdgeWrapping;
		volume.name = name;
		return volume;

	};
	const densityVolume = makeVolume( 'Plume field', NX, NY, NZ );
	const lightVolume = makeVolume( 'Plume light', LX, LY, LZ );
	const densityNode = texture3D( densityVolume );
	const lightNode = texture3D( lightVolume );
	const voxelOf = ( x, y ) => vec3( instanceIndex.mod( x ), instanceIndex.div( x ).mod( y ), instanceIndex.div( x * y ) );
	const bakeDensity = Fn( () => {

		const cell = voxelOf( NX, NY );
		textureStore( densityVolume, cell, plumeBakeDensity( {
			cell, size: vec3( NX, NY, NZ ), boxMin: uBoxMin, boxMax: uBoxMax, shape: uShape, bend: uBend, flow: uFlow,
			scale: uScale, look: uLook, curlTex: curlNode, curlSampler: sampler( curlNode ),
			worleyTex: worleyNode, worleySampler: sampler( worleyNode )
		} ) );

	} )().compute( NX * NY * NZ, [ 64 ] ).setName( 'Plume density' );
	const bakeLight = Fn( () => {

		const cell = voxelOf( LX, LY );
		const extinction = uShape.w.mul( uLook.x );
		textureStore( lightVolume, cell, plumeBakeLight( {
			cell, size: vec3( LX, LY, LZ ), boxMin: uBoxMin, boxMax: uBoxMax, sunDir: uSunDir,
			sigma: vec2( extinction.mul( 1.2 ), extinction ), steps: uQuality.z, look: uLook, volTex: densityNode, volSampler: sampler( densityNode )
		} ) );

	} )().compute( LX * LY * LZ, [ 64 ] ).setName( 'Plume light' );

	const geometry = new THREE.BufferGeometry();
	const material = new THREE.MeshBasicNodeMaterial( {
		side: THREE.BackSide,
		transparent: true,
		depthWrite: false,
		depthTest: true,
		fog: false,
		blending: THREE.CustomBlending,
		blendSrc: THREE.OneFactor,
		blendDst: THREE.OneMinusSrcAlphaFactor
	} );

	// The eye and the camera's rays are found on the CPU in double precision, in the plume's frame, so the
	// plume stays sharp however far the world's origin is.
	const uEye = uniform( new THREE.Vector3() );
	const uProjInv = uniform( new THREE.Matrix4() );
	const uViewToLocal = uniform( new THREE.Matrix4() );
	const rayDir = resolution < 1
		? plumeRay( { uv: screenUV, projInv: uProjInv, viewToLocal: uViewToLocal } )
		: varying( positionGeometry ).sub( uEye ).normalize();
	const march = ( config.temperature > 650 ? plumeMarchHot : plumeMarchCold )( {
		eye: uEye,
		rayDir,
		pixel: screenCoordinate.xy,
		boxMin: uBoxMin,
		boxMax: uBoxMax,
		shape: uShape,
		bend: uBend,
		flow: uFlow,
		look: uLook,
		quality: uQuality,
		light: uLight,
		sunDir: uSunDir,
		sunColor: uSunColor,
		skyColor: uSkyColor,
		haze: uHaze,
		pigment: uPigment,
		scale: uScale,
		view: uView,
		volTex: densityNode,
		volSampler: sampler( densityNode ),
		lightTex: lightNode,
		lightSampler: sampler( lightNode ),
		worleyTex: worleyNode,
		worleySampler: sampler( worleyNode )
	} );

	// Below full resolution the march runs in its own pass over a smaller target, which the hull then
	// stretches over the screen. The hull keeps testing depth, so terrain in front still hides the plume.
	let colour = march;
	let volume = null;
	const uTexel = uniform( new THREE.Vector2( 0.001, 0.001 ) );
	// Inside the column the vapour is soft fog, so the march drops toward insideResolution there.
	const insideResolution = clamp( Number( options.insideResolution ) || 0.175, 0.15, 1 );
	const insideSteps = clamp( Number( options.insideSteps ) || 0.8, 0.4, 1 );
	let applied = resolution;
	// The shortest time between bakes, in seconds. A thirtieth: the rise between bakes is made up by the
	// lookup, so from inside the vapour still moves every frame.
	const bakeInterval = max( 0, Number( options.bakeInterval ?? 1 / 30 ) || 0 );
	if ( resolution < 1 ) {

		volume = rtt( march, null, null, { resolutionScale: resolution, depthBuffer: false } );
		if ( options.smooth === false ) {

			volume.uvNode = screenUV;
			colour = volume;

		} else {

			// Four taps half a marched pixel apart, a small tent over the stretched target, soften the grain
			// the jitter leaves. Then the stretched edge is steepened above half cover, so the dense outline of
			// each lobe is as crisp as the screen's pixels, while the thin fringe stays translucent.
			volume.uvNode = screenUV.add( uTexel );
			const soft = volume.add( volume.sample( screenUV.sub( uTexel ) ) )
				.add( volume.sample( screenUV.add( vec2( uTexel.x, uTexel.y.negate() ) ) ) )
				.add( volume.sample( screenUV.add( vec2( uTexel.x.negate(), uTexel.y ) ) ) ).mul( 0.25 );
			const cover = soft.a.lessThan( 0.5 ).select( soft.a, mix( soft.a, smoothstep( 1 / 3, 2 / 3, soft.a ), 0.5 ) );
			colour = vec4( soft.rgb.mul( cover.div( soft.a.max( 1e-4 ) ) ), cover );

		}

	}

	material.colorNode = colour.rgb;
	material.opacityNode = colour.a;

	const mesh = new THREE.Mesh( geometry, material );
	mesh.name = 'Volcanic plume';
	mesh.renderOrder = 10;

	const toLocal = new THREE.Matrix4();
	const buffer = new THREE.Vector2();
	const bakedLook = new THREE.Vector4();
	let bakedSteps = NaN;
	let bakedTime = NaN;
	let stale = true;
	mesh.onBeforeRender = ( renderer, scene, camera ) => {

		toLocal.copy( mesh.matrixWorld ).invert();
		uEye.value.setFromMatrixPosition( camera.matrixWorld ).applyMatrix4( toLocal );
		uProjInv.value.copy( camera.projectionMatrixInverse );
		uViewToLocal.value.multiplyMatrices( toLocal, camera.matrixWorld );

		// The deeper the eye is in the column, the lower the resolution, in steps of 0.025 so the target is
		// rarely resized.
		const e = uEye.value, lo = uBoxMin.value, hi = uBoxMax.value;
		if ( volume ) {

			const axis = columnCenter( e.y, config, { x: lastWindX, z: lastWindZ } );
			const depth = hypot( e.x - axis.x, e.z - axis.z ) / max( 1, columnRadius( e.y, config ) );
			const deep = e.y > 0 && e.y < config.height ? smooth( depth, 1.4, 0.9 ) : 0;
			const target = round( lerp( resolution, min( resolution, insideResolution ), deep ) * 40 ) / 40;
			uView.value.w = lerp( 1, insideSteps, deep );
			if ( target !== applied ) {

				applied = target;
				volume.setResolutionScale( applied );

			}

		}

		renderer.getDrawingBufferSize( buffer );
		uTexel.value.set( 0.5 / max( 1, buffer.x * applied ), 0.5 / max( 1, buffer.y * applied ) );
		const fov = ( camera.isPerspectiveCamera ? camera.getEffectiveFOV() : 50 ) * Math.PI / 180;
		uView.value.x = 2 * Math.tan( fov / 2 ) / max( 1, buffer.y * applied );

		// Bake when the sun, wind or look has changed, and as time passes. Between bakes the march looks the
		// volumes up lower by the distance the vapour has risen, which is exact for the cells and close for
		// the eddies; bake often enough that what is left moves under half a pixel. That is every frame from
		// inside, a few times a second far away.
		const away = hypot( max( lo.x - e.x, 0, e.x - hi.x ), max( lo.y - e.y, 0, e.y - hi.y ), max( lo.z - e.z, 0, e.z - hi.z ) );
		const pixelsPerMetre = buffer.y / ( 2 * Math.tan( fov / 2 ) * max( 30, away ) );
		const interval = min( 1, max( bakeInterval, 1.5 / ( riseSpeed * pixelsPerMetre ) ) );
		if ( ! bakedLook.equals( uLook.value ) || bakedSteps !== uQuality.value.z ) stale = true;
		if ( stale || ( elapsed !== bakedTime && ! ( abs( elapsed - bakedTime ) < interval ) ) ) {

			renderer.compute( bakeDensity );
			renderer.compute( bakeLight );
			bakedTime = elapsed;
			bakedLook.copy( uLook.value );
			bakedSteps = uQuality.value.z;
			stale = false;

		}

		uView.value.y = riseSpeed * ( elapsed - bakedTime );

	};

	const tmpColor = new THREE.Color();
	const tmpSun = new THREE.Vector3();
	const tmpQuat = new THREE.Quaternion();
	let elapsed = 0;
	let lastWindX = NaN, lastWindZ = NaN;

	function applyWind( wind ) {

		const w = readWind( wind );
		if ( w.x === lastWindX && w.z === lastWindZ ) return;
		lastWindX = w.x;
		lastWindZ = w.z;

		const bend = plumeBend( config, w );
		stale = true;
		uBend.value.set( bend.x, bend.z, bend.dirX, bend.dirZ );
		uFlow.value.w = bend.fraction;

		const bounds = plumeBounds( config, w );
		uBoxMin.value.set( bounds.min.x, bounds.min.y, bounds.min.z );
		uBoxMax.value.set( bounds.max.x, bounds.max.y, bounds.max.z );

		// The mesh is the convex hull: only its far side is drawn, and only where nothing opaque is in front.
		const hull = plumeHull( config, w, HULL_SIDES );
		if ( geometry.index === null ) {

			geometry.setIndex( hull.index );
			geometry.setAttribute( 'position', new THREE.BufferAttribute( hull.positions, 3 ) );

		} else {

			geometry.attributes.position.array.set( hull.positions );
			geometry.attributes.position.needsUpdate = true;

		}

		if ( ! geometry.boundingBox ) geometry.boundingBox = new THREE.Box3();
		geometry.boundingBox.min.copy( uBoxMin.value );
		geometry.boundingBox.max.copy( uBoxMax.value );
		if ( ! geometry.boundingSphere ) geometry.boundingSphere = new THREE.Sphere();
		geometry.boundingBox.getBoundingSphere( geometry.boundingSphere );

	}

	applyWind( config.wind );

	function update( delta = 0, state = {} ) {

		const dt = Number.isFinite( delta ) ? max( 0, delta ) : 0;
		elapsed = Number.isFinite( state.time ) ? max( 0, state.time ) : elapsed + dt;

		// Scroll phases stay small. 25 periods of the rotated lookup are a whole number of tiles in every
		// axis through `turn` (20, -9, 12), so wrapping there never shows.
		const advect = elapsed * riseSpeed;
		uFlow.value.x = ( advect * 0.62 / curlPeriod ) % 1;
		uFlow.value.y = ( advect / worleyPeriod ) % 1;
		uFlow.value.z = ( advect * 1.12 / worleyPeriod2 ) % 25;

		if ( state.wind !== undefined ) applyWind( state.wind );

		const sunInput = state.sunDirection ?? state.sunDir ?? state.sun;
		if ( sunInput ) {

			if ( Array.isArray( sunInput ) ) tmpSun.set( sunInput[ 0 ] || 0, sunInput[ 1 ] || 0, sunInput[ 2 ] || 0 );
			else tmpSun.set( sunInput.x || 0, sunInput.y || 0, sunInput.z || 0 );
			if ( tmpSun.lengthSq() > 1e-12 ) {

				tmpSun.normalize();
				mesh.getWorldQuaternion( tmpQuat );
				if ( tmpQuat.x !== 0 || tmpQuat.y !== 0 || tmpQuat.z !== 0 ) {

					tmpQuat.invert();
					tmpSun.applyQuaternion( tmpQuat );

				}

				if ( ! tmpSun.equals( uSunDir.value ) ) stale = true;
				uSunDir.value.copy( tmpSun );

			}

		}

		const sunCol = state.sunColor ?? state.sunColour;
		if ( sunCol !== undefined ) setColor( uSunColor.value, sunCol, 0xfff0d6 );

		const skyCol = state.skyColor ?? state.skyColour ?? state.sky;
		if ( skyCol !== undefined ) setColor( uSkyColor.value, skyCol, 0x9b7e4c );

		if ( state.haze !== undefined ) {

			if ( state.haze && typeof state.haze === 'object' && ! state.haze.isColor && ! Array.isArray( state.haze ) ) {

				const hc = state.haze.color ?? state.haze.colour;
				if ( hc !== undefined ) {

					setColor( tmpColor, hc, 0xcaa15a );
					uHaze.value.x = tmpColor.r;
					uHaze.value.y = tmpColor.g;
					uHaze.value.z = tmpColor.b;

				}

				const hd = state.haze.density ?? state.haze.strength;
				if ( Number.isFinite( hd ) ) uHaze.value.w = max( 0, hd );

			} else {

				setColor( tmpColor, state.haze, 0xcaa15a );
				uHaze.value.x = tmpColor.r;
				uHaze.value.y = tmpColor.g;
				uHaze.value.z = tmpColor.b;

			}

		}

		if ( Number.isFinite( state.hazeDensity ) ) uHaze.value.w = max( 0, state.hazeDensity );

	
	}

	function dispose() {

		mesh.removeFromParent();
		geometry.dispose();
		material.dispose();
		curlTex.dispose();
		worleyTex.dispose();
		densityVolume.dispose();
		lightVolume.dispose();
		bakeDensity.dispose();
		bakeLight.dispose();
		if ( volume ) volume.dispose();

	}

	// Fraction of the screen's resolution to march at outside the column, for scaling cost (applied on the
	// next frame; reduced resolution path only).
	function setResolution( scale ) {

		resolution = clamp( Number( scale ) || 0.4, 0.25, 1 );

	}

	return { mesh, update, dispose, setResolution, look: uLook.value, quality: uQuality.value, light: uLight.value };

}
