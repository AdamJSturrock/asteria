// Procedural alien ecosystems powered by AstrobotanyJS (MIT).
// Grows each exoplanet's species from its real chemistry, star temperature,
// gravity and atmosphere in a background Web Worker, then renders living,
// GPU-animated instanced stands (near full-detail + distant silhouette hulls)
// that react to wind, storms, water currents, daylight, touch and footsteps.
import * as THREE from 'three/webgpu';
import {
	clearTouches, clock, farMaterial, plantMaterials, release, step, touch, world
} from '../astrobotanyjs/three/material.js';
import { facts, toGeometry } from '../astrobotanyjs/three/plant.js';
import { attachLenses } from '../astrobotanyjs/three/lens.js';
import { cellKey, hash, prune, spiral } from './AsteriaCanopy.js';
import { ecologicalScale, pickEcologicalSpecies, sampleHabitat } from './AsteriaEcology.js';

const tau = Math.PI * 2;
const NEAR_CANOPY_REACH = 220;
const FAR_CANOPY_MIN = 165;
const FAR_CANOPY_REACH = 920;
const HORIZON_MIN = 780;
const HORIZON_REACH = 5800;
const HORIZON_STEP = 110;
const LOW_REACH = 132;
const FLOAT_REACH = 520;
const NEAR_CANOPY_CAP = 320;
const FAR_CANOPY_CAP = 1400;
const HORIZON_CAP = 1200;
const LOW_CAP = 520;
const FLOAT_CAP = 96;

/** True for generated exoplanets (keeps Sol's Earth trees and barren Sol worlds intact). */
export function hasBotany( planet ) {

	return Boolean( planet && ( planet.foliage || planet.starTemperature !== undefined ) );

}

function worldStature( planet, seed ) {

	const g = Math.max( 0.25, planet.gravity ?? 1 );
	const pressure = planet.air?.pressure ?? 1;
	const wet = planet.surface === 'earth' || planet.surface === 'ocean';
	const gravBoost = Math.max( 0.70, Math.min( 1.55, Math.pow( 1 / g, 0.35 ) ) );
	const airBoost = Math.max( 0.85, Math.min( 1.20, Math.pow( Math.max( 0.2, pressure ), 0.12 ) ) );
	const giantRoll = hash( ( planet.seed ?? seed ) >>> 0, 71, 13, 991 );
	// Low-gravity or dense-atmosphere living worlds (~25%+) grow colossal megatrees!
	const giantWorld = wet && ( g < 0.72 || ( pressure > 1.25 && giantRoll < 0.45 ) || giantRoll < 0.22 );
	const heightMul = gravBoost * airBoost * ( giantWorld ? 1.45 : 1 );
	// High-gravity worlds favour stouter, wider-rooted crowns.
	const crownAspect = Math.max( 0.90, Math.min( 1.25, Math.pow( g, 0.22 ) ) );
	return { giantWorld, heightMul, crownAspect };

}

function ecologyOf( planet, stature ) {

	const s = planet.surface;
	const pressure = planet.air?.pressure ?? ( s === 'rock' ? 0.02 : s === 'ice' ? 0.3 : 1 );
	const giantSpread = stature.giantWorld ? 1.32 : 1;
	if ( s === 'gas' || s === 'neptune' || s === 'cloud' ) {

		return { mode: 'adrift', tallStep: 58, lowStep: 34, tallDensity: 0.44, lowDensity: 0.36, tallCount: 4, lowCount: 3 };

	}

	if ( s === 'earth' || s === 'ocean' ) {

		return { mode: 'wet', tallStep: Math.round( 16 * giantSpread ), lowStep: 5.5, tallDensity: 0.68, lowDensity: 0.48, tallCount: 5, lowCount: 4 };

	}

	if ( s === 'desert' ) {

		return { mode: 'dry', tallStep: 22, lowStep: 7.5, tallDensity: 0.36, lowDensity: 0.30, tallCount: 4, lowCount: 3 };

	}

	if ( s === 'ice' ) {

		return { mode: 'dry', tallStep: 24, lowStep: 8.0, tallDensity: 0.32, lowDensity: 0.26, tallCount: 4, lowCount: 3 };

	}

	if ( s === 'lava' ) {

		return { mode: 'dry', tallStep: 25, lowStep: 8.5, tallDensity: 0.30, lowDensity: 0.26, tallCount: 4, lowCount: 3 };

	}

	// Rocky exoplanets: sparse hardy alien flora scaled by atmosphere / water.
	const thin = pressure < 0.02 && ( planet.layers?.water ?? 0 ) < 0.01;
	return {
		mode: 'dry',
		tallStep: thin ? 34 : 26,
		lowStep: thin ? 12 : 9,
		tallDensity: thin ? 0.16 : 0.26,
		lowDensity: thin ? 0.16 : 0.24,
		tallCount: 3,
		lowCount: 2
	};

}

// Compute a realistic species base scale from its true mesh height & width so
// canopy trees stand 14–55 m tall without ever inflating flat pads/bushes into walls.
function speciesBaseScale( item, stature, seed ) {

	const rawH = Math.max( 0.55, item.height || 2 );
	const rawW = Math.max( 0.55, item.width || rawH );
	const flatPad = rawW / rawH > 2.0;
	const r = hash( seed, item.order ?? 0, item.role === 'tall' ? 19 : 37, 613 );
	let targetH, maxWidth, maxScale;
	let stratum;
	if ( item.role === 'tall' && ! flatPad ) {

		if ( item.order === 0 ) {

			// Dominant emergent / megacanopy tree (24-36 m normal, 38-58 m giant worlds).
			stratum = 'giant';
			targetH = ( 24 + 12 * r ) * stature.heightMul;
			maxWidth = stature.giantWorld ? 36 : 26;
			maxScale = stature.giantWorld ? 4.6 : 3.4;

		} else if ( item.order <= 2 ) {

			// Primary forest canopy tree (15-26 m normal, 24-38 m giant worlds).
			stratum = 'tree';
			targetH = ( 15 + 11 * r ) * stature.heightMul;
			maxWidth = stature.giantWorld ? 28 : 20;
			maxScale = stature.giantWorld ? 3.8 : 2.9;

		} else {

			// Sub-canopy / pioneer tree (9-16 m).
			stratum = 'understory-tree';
			targetH = ( 9 + 7 * r ) * Math.min( 1.4, stature.heightMul );
			maxWidth = 16;
			maxScale = 2.6;

		}

	} else if ( item.role === 'tall' || item.order <= 1 ) {

		// Mid-story alien shrubs, tree-ferns & broad canopy pads (2.4-5.2 m).
		stratum = 'shrub';
		targetH = ( 2.4 + 2.6 * r ) * Math.min( 1.3, Math.max( 0.85, stature.heightMul * 0.78 ) );
		maxWidth = 7.5;
		maxScale = 2.4;

	} else {

		// Groundcover, alien grasses & glowing wildflowers (0.7-1.9 m).
		stratum = 'ground';
		targetH = 0.7 + 1.2 * r;
		maxWidth = 3.2;
		maxScale = 1.9;

	}

	const widthCap = maxWidth / ( rawW * stature.crownAspect );
	const scaleY = Math.max( 0.55, Math.min( maxScale, widthCap, targetH / rawH ) );
	const scaleXZ = scaleY * stature.crownAspect;
	return { stratum, targetHeight: rawH * scaleY, scaleY, scaleXZ };

}

let nextJobId = 1;

export function createBotany( { scene, planet, radius, seed, terrain, geography = null, natural = false, sun, sea } ) {

	if ( ! hasBotany( planet ) ) {

		return { update() {}, dispose() {}, get species() { return []; } };

	}

	const stature = worldStature( planet, seed );
	const eco = ecologyOf( planet, stature );
	const group = new THREE.Group();
	group.name = 'Alien biosphere';
	scene.add( group );

	const nearMaterials = plantMaterials( false );
	const farMat = farMaterial();
	const geometries = [];
	const meshes = [];
	const tallKinds = [];
	const lowKinds = [];
	const readySpecies = [];
	const incoming = [];

	let disposed = false;
	let worker = null;
	const jobId = nextJobId ++;

	// Plain-data planet snapshot for the worker (no Three.js objects).
	const planetSpec = {
		seed: ( planet.seed ?? seed ) >>> 0,
		surface: planet.surface,
		temperature: planet.temperature ?? 288,
		gravity: planet.gravity ?? 1,
		starTemperature: planet.starTemperature ?? 5772,
		makeup: planet.makeup ?? {},
		air: planet.air ?? { pressure: 1, mix: [] },
		carbide: planet.carbide ?? 0,
		layers: planet.layers ?? {},
		sky: planet.sky ?? null
	};

	if ( typeof Worker !== 'undefined' ) {

		try {

			worker = new Worker( new URL( './AsteriaBotany.worker.js', import.meta.url ), { type: 'module' } );
			worker.onmessage = ( { data } ) => {

				if ( disposed || data.id !== jobId ) return;
				if ( data.kind === 'species' ) incoming.push( data );
				else if ( data.kind === 'error' ) console.warn( 'AstrobotanyJS worker error:', data.error );

			};
			worker.onerror = error => console.warn( 'AstrobotanyJS worker failed:', error.message );
			worker.postMessage( {
				id: jobId,
				planet: planetSpec,
				seed: ( ( planet.seed ?? seed ) ^ 0x4b07a1 ) >>> 0,
				tall: eco.tallCount,
				low: eco.lowCount,
				details: [ 0.28, 0.14 ]
			} );

		} catch ( error ) {

			console.warn( 'AstrobotanyJS worker unavailable:', error.message );

		}

	}

	function makeInstanced( meshData, material, capacity, label, castShadow, withVary ) {

		const geometry = toGeometry( meshData );
		if ( withVary ) {

			const vary = new THREE.InstancedBufferAttribute( new Float32Array( capacity * 2 ), 2 );
			vary.setUsage( THREE.DynamicDrawUsage );
			geometry.setAttribute( 'vary', vary );

		}

		geometries.push( geometry );
		const mesh = new THREE.InstancedMesh( geometry, material, capacity );
		mesh.name = label;
		mesh.count = 0;
		mesh.visible = false;
		mesh.frustumCulled = false;
		mesh.castShadow = castShadow;
		mesh.receiveShadow = true;
		mesh.instanceMatrix.setUsage( THREE.DynamicDrawUsage );
		if ( ! withVary ) {

			mesh.instanceColor = new THREE.InstancedBufferAttribute( new Float32Array( capacity * 3 ), 3 );
			mesh.instanceColor.setUsage( THREE.DynamicDrawUsage );

		}
		mesh.userData.plant = facts( meshData );
		if ( withVary && meshData.lenses?.length ) {

			const lensCopies = Array.from( { length: Math.min( capacity, 32 ) }, () => new THREE.Matrix4() );
			attachLenses( mesh, meshData.lenses, lensCopies );

		}

		group.add( mesh );
		meshes.push( mesh );
		return mesh;

	}

	function mountSpecies( item ) {

		const [ nearData, midData, hullData ] = item.levels;
		const commonName = item.genome?.name?.common ?? item.genome?.family ?? 'Alien flora';
		const sizing = speciesBaseScale( item, stature, ( planet.seed ?? seed ) >>> 0 );
		readySpecies.push( {
			role: item.role,
			stratum: sizing.stratum,
			name: commonName,
			family: item.genome?.family,
			height: Math.round( sizing.targetHeight * 10 ) / 10,
			giantWorld: stature.giantWorld
		} );

		if ( eco.mode === 'adrift' ) {

			const mesh = makeInstanced( nearData, nearMaterials, FLOAT_CAP, 'Sky flora · ' + commonName, false, true );
			( item.role === 'tall' ? tallKinds : lowKinds ).push( { share: item.share, niche: item.order % 4, height: sizing.targetHeight, width: item.width * sizing.scaleXZ, scaleY: sizing.scaleY, scaleXZ: sizing.scaleXZ, water: false, near: mesh, far: null, horizon: null } );
			return;

		}

		if ( item.role === 'tall' ) {

			const near = makeInstanced( nearData, nearMaterials, NEAR_CANOPY_CAP, 'Alien canopy · ' + commonName, true, true );
			const far = makeInstanced( hullData, farMat, FAR_CANOPY_CAP, 'Alien canopy far · ' + commonName, false, false );
			const horizon = makeInstanced( hullData, farMat, HORIZON_CAP, 'Alien horizon forest · ' + commonName, false, false );
			tallKinds.push( { share: item.share, niche: tallKinds.length % 4, height: sizing.targetHeight, width: item.width * sizing.scaleXZ, scaleY: sizing.scaleY, scaleXZ: sizing.scaleXZ, water: item.water, near, far, horizon } );

		} else {

			const near = makeInstanced( midData, nearMaterials, LOW_CAP, 'Alien undergrowth · ' + commonName, false, true );
			lowKinds.push( { share: item.share, niche: lowKinds.length % 3, height: sizing.targetHeight, width: item.width * sizing.scaleXZ, scaleY: sizing.scaleY, scaleXZ: sizing.scaleXZ, water: item.water, near, far: null, horizon: null } );

		}

	}

	// Weighted species index from roll in [0, 1).
	function pickKind( list, roll ) {

		let total = 0;
		for ( let i = 0; i < list.length; i ++ ) total += list[ i ].share;
		let run = 0;
		const target = roll * total;
		for ( let i = 0; i < list.length; i ++ ) {

			run += list[ i ].share;
			if ( target <= run ) return i;

		}

		return list.length - 1;

	}

	const random = ( i, j, salt ) => hash( seed, i, j, salt );
	const matrix = new THREE.Matrix4(), scaleVec = new THREE.Vector3(), tintColor = new THREE.Color();

	function putInstance( mesh, site, sx = site.size, sy = site.size ) {

		const idx = mesh.count;
		if ( idx >= mesh.instanceMatrix.count ) return;
		matrix.makeRotationY( site.yaw ).scale( scaleVec.set( sx, sy, sx ) );
		matrix.setPosition( site.x, site.y, site.z );
		mesh.setMatrixAt( idx, matrix );
		if ( mesh.instanceColor ) {

			tintColor.setRGB( site.r, site.g, site.b );
			mesh.setColorAt( idx, tintColor );

		}
		const vary = mesh.geometry.getAttribute( 'vary' );
		if ( vary ) vary.setXY( idx, site.phase, site.hue );
		mesh.count = idx + 1;

	}

	function finishMeshes( list ) {

		for ( const mesh of list ) {

			mesh.visible = mesh.count > 0;
			mesh.instanceMatrix.needsUpdate = true;
			if ( mesh.instanceColor ) mesh.instanceColor.needsUpdate = true;
			const vary = mesh.geometry.getAttribute( 'vary' );
			if ( vary ) vary.needsUpdate = true;

		}

	}

	const seaLevelAt = ( x, z ) => {

		if ( sea ) return sea( x, z );
		const d = x * x + z * z;
		return - d / ( radius + Math.sqrt( Math.max( 0, radius * radius - d ) ) );

	};

	// Evaluate a deterministic cell using ecological habitat & forestry composition.
	function evalGroundCell( i, j, isTall ) {

		const saltBase = isTall ? 101 : 211;
		const stepSize = isTall ? eco.tallStep : eco.lowStep;
		const cover = random( i, j, saltBase + 3 );
		const maxDensity = isTall ? Math.min( 0.96, eco.tallDensity * 1.25 ) : Math.min( 0.96, eco.lowDensity * 1.35 );
		if ( cover > maxDensity ) return null;

		const x = ( i + 0.84 * ( random( i, j, saltBase + 1 ) - 0.5 ) ) * stepSize;
		const z = ( j + 0.84 * ( random( i, j, saltBase + 2 ) - 0.5 ) ) * stepSize;

		// Clear outpost footprint on earth-like worlds.
		if ( planet.surface === 'earth' && x > 51 && x < 104 && z > - 57 && z < - 27 ) return null;
		// Keep plants clear of the actual ship hull footprint and the immediate
		// starboard disembark step when on a guided pad, while letting alien
		// flora tower right beside the walkway.
		const hullClear = isTall ? 52 : 44;
		if ( terrain.landingMargin( x, z ) < ( isTall ? 10 : 4 ) && x * x + z * z < hullClear * hullClear ) return null;
		const rampR = isTall ? 13 : 5.5;
		if ( ( x - 62 ) ** 2 + z * z < rampR * rampR ) return null;

		const waterY = seaLevelAt( x, z );
		const habitat = sampleHabitat( {
			terrain,
			geography,
			seed,
			x,
			z,
			surface: planet.surface,
			seaLevel: waterY,
			natural
		} );

		const submerged = eco.mode === 'wet' && habitat.zone === 'AbyssalKelp';
		if ( submerged && ( planet.surface !== 'ocean' || habitat.elevation < - 85 ) ) return null;
		if ( eco.mode !== 'wet' && terrain.biomeAt( x, z ) === 'Ocean' ) return null;

		// Ecological density gate (slope, treeline, moisture, canopy-understory coupling).
		const ecoGate = isTall ? habitat.canopyChance * ( eco.tallDensity / 0.66 ) : habitat.lowChance * ( eco.lowDensity / 0.44 );
		if ( cover > ecoGate ) return null;

		const variation = random( i, j, saltBase + 4 );
		const speciesRoll = random( i, j, saltBase + 6 );
		const scaleFactor = ecologicalScale( habitat, variation, isTall );

		return {
			x,
			y: habitat.y - ( isTall ? 0.14 : 0.05 ),
			z,
			yaw: random( i, j, saltBase + 5 ) * tau,
			size: scaleFactor,
			speciesRoll,
			habitat,
			submerged,
			phase: random( i, j, saltBase + 14 ),
			hue: ( random( i, j, saltBase + 15 ) - 0.5 ) * 0.32 + ( habitat.moisture - 0.5 ) * 0.08,
			r: 0.86 + variation * 0.24 - habitat.exposure * 0.06,
			g: 0.86 + habitat.moisture * 0.18 + cover * 0.12,
			b: 0.88 + variation * 0.2
		};

	}

	const tallSites = new Map();
	function tallSiteAt( i, j ) {

		const key = cellKey( i, j );
		let s = tallSites.get( key );
		if ( s === undefined ) tallSites.set( key, s = evalGroundCell( i, j, true ) );
		return s;

	}

	const farRings = eco.mode !== 'adrift' ? spiral( FAR_CANOPY_REACH / eco.tallStep ) : null;
	const horizonRings = eco.mode !== 'adrift' ? spiral( HORIZON_REACH / HORIZON_STEP ) : null;
	const horizonSites = new Map();
	let tallX = Infinity, tallZ = Infinity, farX = Infinity, farZ = Infinity, horizonX = Infinity, horizonZ = Infinity, lowX = Infinity, lowZ = Infinity;
	let floatX = Infinity, floatY = Infinity, floatZ = Infinity;
	let farPending = false;
	let horizonPending = false;
	let revision = terrain?.revision ?? 0;

	function evalHorizonCell( i, j ) {

		const cover = random( i, j, 403 );
		if ( cover > 0.72 ) return null;
		const x = ( i + 0.72 * ( random( i, j, 401 ) - 0.5 ) ) * HORIZON_STEP;
		const z = ( j + 0.72 * ( random( i, j, 402 ) - 0.5 ) ) * HORIZON_STEP;
		const waterY = seaLevelAt( x, z );
		const habitat = sampleHabitat( {
			terrain,
			geography,
			seed,
			x,
			z,
			surface: planet.surface,
			seaLevel: waterY,
			natural
		} );
		if ( habitat.zone === 'AbyssalKelp' || habitat.zone === 'AlpineBare' ) return null;
		if ( eco.mode !== 'wet' && terrain.biomeAt( x, z ) === 'Ocean' ) return null;
		const gate = habitat.canopyChance * ( eco.tallDensity / 0.66 );
		if ( gate < 0.18 || cover > gate * 0.92 ) return null;
		const v = random( i, j, 404 );
		return {
			x,
			y: habitat.y - 1.2,
			z,
			yaw: random( i, j, 405 ) * tau,
			size: 1.5 + 0.75 * v,
			spread: 3.4 + 2.1 * v,
			speciesRoll: random( i, j, 406 ),
			habitat,
			phase: 0,
			hue: 0,
			r: 0.78 + v * 0.22,
			g: 0.80 + habitat.moisture * 0.16,
			b: 0.80 + v * 0.18
		};

	}

	function horizonSiteAt( i, j ) {

		const key = cellKey( i, j );
		let s = horizonSites.get( key );
		if ( s === undefined ) horizonSites.set( key, s = evalHorizonCell( i, j ) );
		return s;

	}

	function rebuildNearTall( fx, fz ) {

		if ( ! tallKinds.length ) return;
		const stepSize = eco.tallStep;
		const n = Math.ceil( NEAR_CANOPY_REACH / stepSize );
		const cx = Math.round( fx / stepSize ), cz = Math.round( fz / stepSize );
		for ( const k of tallKinds ) k.near.count = 0;

		// Spiral nearest-first so close plants are never dropped if a species hits capacity.
		const localRings = spiral( n );
		const reachSq = NEAR_CANOPY_REACH * NEAR_CANOPY_REACH;
		for ( let p = 0; p < localRings.length; p += 2 ) {

			const i = cx + localRings[ p ], j = cz + localRings[ p + 1 ];
			const site = tallSiteAt( i, j );
			if ( ! site ) continue;
			const dx = site.x - fx, dz = site.z - fz;
			if ( dx * dx + dz * dz > reachSq ) continue;
			const kind = tallKinds[ pickEcologicalSpecies( tallKinds, site.habitat, site.speciesRoll, true ) ];
			if ( ! kind ) continue;
			if ( site.submerged && ! kind.water ) continue;
			putInstance( kind.near, site, site.size * kind.scaleXZ, site.size * kind.scaleY );

		}

		finishMeshes( tallKinds.map( k => k.near ) );
		tallX = fx;
		tallZ = fz;

	}

	function rebuildFarTall( x, z, fx, fz ) {

		if ( ! tallKinds.length || ! farRings ) return;
		const stepSize = eco.tallStep;
		const cx = Math.round( x / stepSize ), cz = Math.round( z / stepSize );
		let budget = 520;
		farPending = false;
		for ( const k of tallKinds ) if ( k.far ) k.far.count = 0;

		const minSq = FAR_CANOPY_MIN * FAR_CANOPY_MIN;
		const maxSq = FAR_CANOPY_REACH * FAR_CANOPY_REACH;
		for ( let p = 0; p < farRings.length; p += 2 ) {

			const i = cx + farRings[ p ], j = cz + farRings[ p + 1 ];
			const key = cellKey( i, j );
			if ( ! tallSites.has( key ) ) {

				if ( budget === 0 ) {

					farPending = true;
					continue;

				}

				budget --;

			}

			const site = tallSiteAt( i, j );
			if ( ! site || site.submerged ) continue;
			const dCamSq = ( site.x - x ) ** 2 + ( site.z - z ) ** 2;
			if ( dCamSq > maxSq ) continue;
			const dFocusSq = ( site.x - fx ) ** 2 + ( site.z - fz ) ** 2;
			if ( dFocusSq < minSq ) continue;
			const kind = tallKinds[ pickEcologicalSpecies( tallKinds, site.habitat, site.speciesRoll, true ) ];
			if ( kind?.far ) putInstance( kind.far, site, site.size * kind.scaleXZ, site.size * kind.scaleY );

		}

		prune( tallSites, cx, cz, Math.ceil( FAR_CANOPY_REACH / stepSize ) + 6 );
		finishMeshes( tallKinds.map( k => k.far ).filter( Boolean ) );
		farX = x;
		farZ = z;

	}

	function rebuildHorizon( x, z, fx, fz ) {

		if ( ! tallKinds.length || ! horizonRings ) return;
		const cx = Math.round( x / HORIZON_STEP ), cz = Math.round( z / HORIZON_STEP );
		let budget = 240;
		horizonPending = false;
		for ( const k of tallKinds ) if ( k.horizon ) k.horizon.count = 0;

		const minSq = HORIZON_MIN * HORIZON_MIN;
		const maxSq = HORIZON_REACH * HORIZON_REACH;
		for ( let p = 0; p < horizonRings.length; p += 2 ) {

			const i = cx + horizonRings[ p ], j = cz + horizonRings[ p + 1 ];
			const key = cellKey( i, j );
			if ( ! horizonSites.has( key ) ) {

				if ( budget === 0 ) {

					horizonPending = true;
					continue;

				}

				budget --;

			}

			const site = horizonSiteAt( i, j );
			if ( ! site ) continue;
			const dCamSq = ( site.x - x ) ** 2 + ( site.z - z ) ** 2;
			if ( dCamSq > maxSq ) continue;
			const dFocusSq = ( site.x - fx ) ** 2 + ( site.z - fz ) ** 2;
			if ( dFocusSq < minSq ) continue;
			const kind = tallKinds[ pickEcologicalSpecies( tallKinds, site.habitat, site.speciesRoll, true ) ];
			if ( kind?.horizon ) putInstance( kind.horizon, site, site.spread * kind.scaleXZ, site.size * kind.scaleY );

		}

		prune( horizonSites, cx, cz, Math.ceil( HORIZON_REACH / HORIZON_STEP ) + 4, 8192 );
		finishMeshes( tallKinds.map( k => k.horizon ).filter( Boolean ) );
		horizonX = x;
		horizonZ = z;

	}

	function rebuildLow( fx, fz ) {

		if ( ! lowKinds.length ) return;
		const stepSize = eco.lowStep;
		const n = Math.ceil( LOW_REACH / stepSize );
		const cx = Math.round( fx / stepSize ), cz = Math.round( fz / stepSize );
		for ( const k of lowKinds ) k.near.count = 0;

		const localRings = spiral( n );
		const reachSq = LOW_REACH * LOW_REACH;
		for ( let p = 0; p < localRings.length; p += 2 ) {

			const i = cx + localRings[ p ], j = cz + localRings[ p + 1 ];
			const site = evalGroundCell( i, j, false );
			if ( ! site ) continue;
			const dx = site.x - fx, dz = site.z - fz;
			if ( dx * dx + dz * dz > reachSq ) continue;
			const kind = lowKinds[ pickEcologicalSpecies( lowKinds, site.habitat, site.speciesRoll, false ) ];
			if ( ! kind ) continue;
			if ( site.submerged && ! kind.water ) continue;
			putInstance( kind.near, site, site.size * kind.scaleXZ, site.size * kind.scaleY );

		}

		finishMeshes( lowKinds.map( k => k.near ) );
		lowX = fx;
		lowZ = fz;

	}

	function rebuildFloaters( fx, fy, fz ) {

		const all = [ ...tallKinds, ...lowKinds ];
		if ( ! all.length ) return;
		for ( const k of all ) k.near.count = 0;
		const stepSize = eco.tallStep;
		const n = Math.ceil( FLOAT_REACH / stepSize );
		const cx = Math.round( fx / stepSize ), cz = Math.round( fz / stepSize );
		const baseY = Math.round( fy / 120 ) * 120;
		for ( let j = cz - n; j <= cz + n; j ++ ) {

			for ( let i = cx - n; i <= cx + n; i ++ ) {

				const c = random( i, j, 301 );
				if ( c > eco.tallDensity ) continue;
				const px = ( i + 0.85 * ( random( i, j, 302 ) - 0.5 ) ) * stepSize;
				const pz = ( j + 0.85 * ( random( i, j, 303 ) - 0.5 ) ) * stepSize;
				if ( ( px - fx ) ** 2 + ( pz - fz ) ** 2 > FLOAT_REACH * FLOAT_REACH ) continue;
				const py = baseY + ( random( i, j, 304 ) - 0.5 ) * 220;
				const variation = random( i, j, 305 );
				const kind = all[ pickKind( all, random( i, j, 306 ) ) ];
				putInstance( kind.near, {
					x: px, y: py, z: pz,
					yaw: random( i, j, 307 ) * tau,
					size: 1.4 + 1.8 * variation,
					phase: random( i, j, 308 ),
					hue: ( random( i, j, 309 ) - 0.5 ) * 0.4,
					r: 0.92 + variation * 0.16, g: 0.92 + c * 0.16, b: 0.95 + variation * 0.15
				} );

			}

		}

		finishMeshes( all.map( k => k.near ) );
		floatX = fx;
		floatY = fy;
		floatZ = fz;

	}

	// Footstep tracker for glowing bioluminescent trails while walking.
	let lastStepX = Infinity, lastStepZ = Infinity;
	let touching = false;

	function update( x, z, altitude, time, dt = 0, env = {} ) {

		if ( disposed ) return;

		// Mount up to two newly grown species per frame so the biosphere appears promptly.
		if ( incoming.length ) {

			mountSpecies( incoming.shift() );
			if ( incoming.length ) mountSpecies( incoming.shift() );
			tallX = farX = horizonX = lowX = floatX = Infinity;

		}

		const maxAlt = eco.mode === 'adrift' ? 12000 : 5200;
		group.visible = altitude < maxAlt && ( tallKinds.length > 0 || lowKinds.length > 0 );
		if ( ! group.visible ) {

			if ( touching ) {

				release();
				touching = false;

			}

			return;

		}

		// Sync AstrobotanyJS shared world uniforms with Asteria's live planet & weather.
		clock.rate = 0;
		clock.t += Math.min( 0.1, Math.max( 0, dt ) );
		if ( sun ) world.sun.value.copy( sun ).normalize();
		const storm = env.storm ?? 0;
		const daylight = env.daylight ?? 1;
		const submergence = env.submergence ?? 0;
		world.strength.value = 0.65 + storm * 2.2;
		world.direction.value = 0.4 + Math.sin( time * 0.05 ) * 0.35;
		world.medium.value = submergence > 0.5 ? 1 : - 1;
		world.glow.value = 0.85 + ( 1 - daylight ) * 1.4;
		world.free.value = 1;

		const craft = env.craft;
		const fx = craft ? craft.position.x : x;
		const fy = craft ? craft.position.y : ( terrain ? terrain.heightAt( x, z ) + altitude : altitude );
		const fz = craft ? craft.position.z : z;

		// Interactive touch & glowing footsteps when walking or hovering very low.
		if ( craft?.walking ) {

			world.feel.value = 2.4;
			touch( fx, fy + 1.0, fz, 1 );
			touching = true;
			if ( ! Number.isFinite( lastStepX ) ) {

				lastStepX = fx;
				lastStepZ = fz;

			} else if ( Math.hypot( fx - lastStepX, fz - lastStepZ ) >= 0.75 ) {

				step( fx, fz, 1 );
				lastStepX = fx;
				lastStepZ = fz;

			}

		} else if ( craft && altitude < 18 ) {

			world.feel.value = 8;
			touch( fx, fy, fz, 0.75 );
			touching = true;
			lastStepX = lastStepZ = Infinity;

		} else {

			if ( touching ) {

				release();
				touching = false;

			}

			lastStepX = lastStepZ = Infinity;

		}

		if ( eco.mode === 'adrift' ) {

			if ( ( floatX - fx ) ** 2 + ( floatZ - fz ) ** 2 > 64 ** 2 || Math.abs( floatY - fy ) > 50 ) {

				rebuildFloaters( fx, fy, fz );

			}

			return;

		}

		if ( terrain && revision !== terrain.revision ) {

			revision = terrain.revision;
			tallSites.clear();
			horizonSites.clear();
			tallX = farX = horizonX = lowX = Infinity;

		}

		const showNearTall = altitude < 280;
		if ( showNearTall && ( tallX - fx ) ** 2 + ( tallZ - fz ) ** 2 > 22 ** 2 ) {

			rebuildNearTall( fx, fz );

		}

		for ( const k of tallKinds ) k.near.visible = showNearTall && k.near.count > 0;

		const showLow = altitude < 140;
		if ( showLow && ( lowX - fx ) ** 2 + ( lowZ - fz ) ** 2 > 14 ** 2 ) {

			rebuildLow( fx, fz );

		}

		for ( const k of lowKinds ) k.near.visible = showLow && k.near.count > 0;

		const showFar = altitude < 1300;
		if ( showFar && ( farPending || ( farX - x ) ** 2 + ( farZ - z ) ** 2 > 34 ** 2 ) ) {

			rebuildFarTall( x, z, fx, fz );

		}

		for ( const k of tallKinds ) if ( k.far ) k.far.visible = showFar && k.far.count > 0;

		if ( horizonPending || ( horizonX - x ) ** 2 + ( horizonZ - z ) ** 2 > 140 ** 2 ) {

			rebuildHorizon( x, z, fx, fz );

		}

	}

	function dispose() {

		disposed = true;
		if ( worker ) {

			try { worker.postMessage( { id: jobId, kind: 'cancel' } ); } catch {}
			worker.terminate();
			worker = null;

		}

		if ( touching ) {

			release();
			touching = false;

		}

		clearTouches();
		group.removeFromParent();
		for ( const mesh of meshes ) {

			for ( const child of [ ...mesh.children ] ) {

				child.geometry?.dispose?.();
				child.removeFromParent();

			}

			mesh.dispose();

		}

		for ( const g of geometries ) g.dispose();
		farMat.dispose();
		tallSites.clear();
		horizonSites.clear();
		incoming.length = 0;

	}

	return {
		update,
		dispose,
		get species() { return readySpecies; }
	};

}
