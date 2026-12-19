import { createCockpit } from './AsteriaCockpit.js';
import { createStage } from './AsteriaBackdrop.js';
import { createVTOL } from './AsteriaVTOL.js';
import * as THREE from 'three/webgpu';
import { attribute, cos, float, mix, positionGeometry, sin, smoothstep as tslSmoothstep, uniform, uv, vec3 } from 'three/tsl';
import { ringShadeAt, ringThroughAir } from './AsteriaCloudTops.js';
import { RING_OUTER, ringProfile } from './AsteriaGasGiant.js';
import { createReef } from './AsteriaReef.js';
import { createShoals } from './AsteriaShoals.js';
import { createGeography } from './AsteriaGeography.js';
import { createSky } from './AsteriaSky.js';
import { createTerrain } from './AsteriaTerrain.js';
import { createWater } from './AsteriaWater.js';
import { createFlora } from './AsteriaFlora.js';
import { createScatter } from './AsteriaScatter.js';
import { createBotany, hasBotany } from './AsteriaBotany.js';
import { createShip } from './AsteriaShip.js';
import { createPilot } from './AsteriaPilot.js';
import { createFlightHud, formatLocalTime } from './AsteriaFlightHud.js';
import { createDrive } from './AsteriaDrive.js';
import { createOutpost } from './AsteriaOutpost.js';
import { CSMShadowNode } from '../csm/CSMShadowNode.js';
import { createMicro } from './AsteriaMicro.js';
import { LOWEST, colourAt, formatLength, materials } from './AsteriaScale.js';

const { clamp, smoothstep, lerp, damp } = THREE.MathUtils;
const element = id => document.getElementById( id );
const range = n => n >= 1000 ? ( n / 1000 ).toLocaleString( 'en', { maximumFractionDigits: 1 } ) + ' km' : Math.round( n ) + ' m';
const tau = Math.PI * 2;
const hullScale = 10;
const minimumDiveDepth = 84;
const lightYear = 9.46073e15;
// Keep a circular flight above the outer edge of any rendered rings.
const orbitalHeight = ( planet, radius ) => planet.rings ? radius * 1.42 : Math.max( 150000, radius * ( 450 / 6371 ) );
const distanceLabel = meters => meters >= 1e9 * lightYear ? ( meters / ( 1e9 * lightYear ) ).toFixed( 2 ) + ' Gly' :
	meters >= 1e6 * lightYear ? ( meters / ( 1e6 * lightYear ) ).toFixed( 2 ) + ' Mly' :
		meters >= lightYear ? ( meters / lightYear ).toLocaleString( 'en', { maximumFractionDigits: 2 } ) + ' ly' :
			meters > 1e11 ? ( meters / 1.495978707e11 ).toLocaleString( 'en', { maximumFractionDigits: 2 } ) + ' AU' : range( meters );

export function canLand( planet ) {

	return ! [ 'gas', 'neptune' ].includes( planet.surface );

}

// From the ground, the far edge of a ring sits up to (1 + RING_OUTER) radii away.
export const ringCameraFar = ( altitude, radius ) => altitude + ( 1 + RING_OUTER + 0.04 ) * radius;

// Move any ring meshes off the flight globe into their own sibling node at full
// radius, so hiding or recessing the globe in low flight never hides the rings.
export function detachRings( globe, radius ) {

	const meshes = globe.children.filter( child => child.name === 'Rings' );
	if ( meshes.length === 0 ) return null;
	const rings = new THREE.Group();
	rings.name = 'Flight rings';
	rings.position.copy( globe.position );
	rings.quaternion.copy( globe.quaternion );
	rings.scale.setScalar( radius );
	for ( const mesh of meshes ) {

		mesh.frustumCulled = false;
		mesh.renderOrder = - 500;
		rings.add( mesh );

	}

	return rings;

}

let globeUnitSphere = null;

// Rebase the selected sphere from the host scene's physical coordinates
// at its sub-camera point, preserving angular size, pole, spin and viewing ray.
// All coordinates in this frame, including camera clearance, are in metres.
function surfaceFrame( body, orbitCamera, distance, rig, natural ) {

	const { planet } = body;
	const radius = planet.radius * 6371000;
	const orbit = Math.max( 0, radius * ( distance / body.worldSize - 1 ) );
	const seed = planet.seed >>> 0;
	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( orbitCamera.fov, orbitCamera.aspect, 0.1, 12 * radius );
	camera.rotation.order = 'YXZ';
	camera.rotation.x = - Math.PI / 2;
	// Build the tangent frame from the actual entry point. Looking sideways
	// or flying nose-out must never move the planet under the pilot.
	const centre = body.worldCenter.clone();
	const up = orbitCamera.position.clone().sub( centre ).normalize();
	const right = new THREE.Vector3( 1, 0, 0 ).applyQuaternion( orbitCamera.quaternion ).projectOnPlane( up );
	if ( right.lengthSq() < 1e-8 ) right.set( 0, 1, 0 ).applyQuaternion( orbitCamera.quaternion ).projectOnPlane( up );
	right.normalize();
	const back = new THREE.Vector3().crossVectors( right, up );
	const north = new THREE.Quaternion().setFromRotationMatrix( new THREE.Matrix4().makeBasis( right, up, back ) ).invert();
	camera.quaternion.multiplyQuaternions( north, orbitCamera.quaternion );
	const inverseNorth = north.clone().invert();
	const savedPosition = orbitCamera.position.clone();
	const savedAttitude = orbitCamera.quaternion.clone();
	const savedFov = orbitCamera.fov;
	// Sunlight outweighs light from the open sky by about four to one under
	// clear air. Thick cloud evens them out, and without air there is none.
	const air = clamp( ( planet.atmosphere ?? 0 ) / 0.58, 0, 1 );
	const ringAir = uniform( new THREE.Vector4( 0, radius, air, 1 ) );
	const clonedMaterials = [];
	const globe = body.mesh.clone();
	// The host can fade unresolved planets to point sources. The local
	// globe always participates in depth testing against its terrain.
	globe.visible = true;
	// The globe's light is measured for a camera in orbit. Undo the change of
	// exposure on the way down, or the planet burns out to white.
	const orbitGain = uniform( 1 );
	globe.material = body.mesh.material.clone();
	globe.material.colorNode = body.mesh.material.colorNode.mul( orbitGain );
	globe.material.transparent = false;
	globe.material.opacityNode = null;
	globe.material.opacity = 1;
	globe.material.depthWrite = true;
	for ( const layer of globe.children ) {

		// Local haze must not settle on the rim of air or on the rings.
		const { colorNode, opacityNode } = layer.material;
		const material = layer.material.clone();
		material.fog = false;
		if ( layer.name === 'Rings' ) {

			const alpha = opacityNode ?? float( 1 );
			const through = ringThroughAir( { point: positionGeometry, eye: body.localEye, light: body.localLight, air: ringAir } );
			// Premultiplied alpha lets the sunlit ring add over daytime sky while
			// the planet's shadow vanishes cleanly, yet still occludes stars at night.
			material.blending = THREE.CustomBlending;
			material.blendSrc = THREE.OneFactor;
			material.blendDst = THREE.OneMinusSrcAlphaFactor;
			material.colorNode = colorNode.mul( orbitGain ).mul( alpha ).mul( through.rgb );
			material.opacityNode = alpha.mul( through.a );

		} else {

			material.colorNode = colorNode.mul( orbitGain );

		}

		layer.material = material;
		clonedMaterials.push( material );

	}

	const rim = globe.getObjectByName( 'Orbital air' );
	if ( rim ) rim.renderOrder = - 600;
	globe.geometry = globeUnitSphere ??= new THREE.SphereGeometry( 1, 384, 256 );
	globe.quaternion.premultiply( north );
	globe.position.set( 0, - radius, 0 );
	globe.scale.setScalar( radius );
	const rings = detachRings( globe, radius );
	const ringTable = planet.rings ? ringProfile( planet ) : null;
	scene.add( globe );
	if ( rings ) scene.add( rings );

	// Transform the same orbital sunlight into tangent space for the sky,
	// terrain and ship, including at guided landing sites.
	const sun = body.localLight.value.clone().applyQuaternion( globe.quaternion ).normalize();
	const localUp = new THREE.Vector3();
	let skylight = 1, settling = 40;
	const veiled = planet.surface === 'cloud' ? 1 : 0;
	const sunlight = lerp( 3, 1.5, veiled ), openSky = lerp( lerp( 0.05, 0.56, air ), 1.15, veiled );
	const key = new THREE.DirectionalLight( 0xfff6ea, sunlight );
	const fill = new THREE.HemisphereLight( 0xfffafa, 0x887463, openSky );
	// The sky lights shadows with its own colour, and the ground throws some
	// of its colour back up.
	if ( planet.sky ) fill.color.setHex( planet.sky.horizon ).lerp( new THREE.Color( planet.sky.zenith ), 0.3 );
	else fill.color.setHex( 0xc9dcf2 );
	const tone = Math.max( fill.color.r, fill.color.g, fill.color.b );
	// Light bounced between hills loses some of the sky's blue.
	fill.color.multiplyScalar( 1 / tone ).lerp( new THREE.Color( 0xffffff ), 0.28 );
	const dayTint = fill.color.clone();
	const nightTint = new THREE.Color( 0x8f9dbd );
	// The same starlight colours this planet from orbit. Air takes out the
	// blue first, and a low sun shines through far more of it.
	const starlight = key.color.clone();
	if ( body.irradiance ) starlight.multiply( body.irradiance );
	starlight.multiplyScalar( 1 / Math.max( starlight.r, starlight.g, starlight.b ) );
	const haze = air;
	function redden( color, elevation ) {

		const path = haze * ( 1 / ( Math.max( 0, elevation ) + 0.075 ) - 1 / 1.075 );
		color.copy( starlight );
		color.r *= Math.exp( - 0.026 * path );
		color.g *= Math.exp( - 0.073 * path );
		color.b *= Math.exp( - 0.165 * path );

	}

	key.position.copy( sun ).multiplyScalar( 100 );
	scene.add( fill, key );
	key.castShadow = true;
	// Two shadow ranges follow the view. The near one, to 200 m, is as sharp as
	// the single map it replaces. The chase camera rides 210 m behind the ship,
	// so from 300 m up the ship's shadow lands about 500 m away: the far range
	// holds full shadow to 525 m and fades out by 700 m.
	const sharp = 200, reach = 700, margin = 400;
	key.shadow.mapSize.setScalar( innerWidth > 750 ? 4096 : 2048 );
	// Catch trees up to 400 m towards the sun from what is in view.
	key.shadow.camera.far = margin + 2.5 * reach;
	key.shadow.normalBias = 0.2;
	// The same 0.2 m of depth bias as before. The far range doubles it.
	key.shadow.bias = - 0.2 / ( key.shadow.camera.far - key.shadow.camera.near );
	const cascades = new CSMShadowNode( key, { cascades: 2, maxFar: reach, lightMargin: margin, mode: 'custom',
		customSplitsCallback: ( count, near, far, breaks ) => breaks.push( sharp / far, 1 ) } );
	cascades.fade = true;
	key.shadow.shadowNode = cascades;
	const lens = new THREE.Vector2();
	scene.add( key.target );
	scene.fog = new THREE.FogExp2( 0xb5d6ee, 0.000075 );
	// The orbital pass already draws each disc. Follow its exact viewing
	// ray and angular radius from the pilot, including surface parallax.
	const suns = body.suns.map( ( { mesh, tint } ) => ( { mesh, tint, ray: new THREE.Vector4() } ) );
	const offset = new THREE.Vector3(), direction = new THREE.Vector3();
	const options = { scene, planet, radius, seed, sun, suns, camera, natural, albedo: body.map };
	const sky = createSky( options );
	const solid = canLand( planet );
	const wet = [ 'earth', 'ocean' ].includes( planet.surface );
	if ( solid ) options.geography = createGeography( { planet, radius, globe, albedo: body.map } );
	const terrain = solid ? createTerrain( options ) : null;
	options.terrain = terrain;
	const lamps = [];
	if ( wet ) {

		for ( let i = 0; i < 2; i ++ ) {

			const lamp = new THREE.SpotLight( 0x93e6ff, 0, 460, 0.34, 0.86, 2 );
			lamps.push( lamp );
			scene.add( lamp, lamp.target );

		}

	}

	const alien = hasBotany( planet );
	let outpost = null;
	const { ship, jets } = rig;
	// Ground layers use transparent materials during the terrain crossfade.
	// Blend the contact haze and exhaust over them, retaining depth tests.
	ship.group.getObjectByName( 'Vectored lift' ).renderOrder = 8;
	scene.add( ship.group, camera );
	function shadeable( mesh ) {

		if ( mesh.isMesh && ! mesh.material.transparent && mesh.geometry !== globe.geometry && mesh.material.fog ) {

			mesh.castShadow = mesh.receiveShadow = true;

		}

	}

	scene.traverse( shadeable );

	// Nothing on the ground shows from orbit. Build it a layer per frame on
	// the way down, so starting a flight does not hold up the picture.
	let water = null, flora = null, scatter = null, reef = null, shoals = null;
	const unbuilt = solid ? [
		() => water = createWater( options ),
		() => outpost = createOutpost( options ),
		() => flora = createFlora( { ...options, alien, staged: true } ),
		() => scatter = createScatter( { ...options, alien } )
	] : [];
	if ( wet ) unbuilt.push( () => reef = createReef( options ), () => shoals = createShoals( options ) );
	let orbiting = 2;
	function build( altitude ) {

		if ( -- orbiting > 0 && altitude > 200000 ) return false;
		let built = false;
		do {

			const before = scene.children.length;
			if ( unbuilt.length > 0 ) {

				unbuilt.shift()();
				built = true;

			} else if ( flora?.step?.() ) {

				built = true;

			}

			// Reefs and fish live below the light that casts shadows.
			if ( ! reef ) for ( const added of scene.children.slice( before ) ) added.traverse( shadeable );

		} while ( ( unbuilt.length > 0 || flora?.pending ) && altitude < 200000 );
		return built;

	}

	// A shader is built the first time something is drawn, and that holds up
	// the frame: a quarter of a second for the ground, more for everything lit.
	// Build them while the view is still high and the ground is hidden, a few
	// milliseconds a frame, so nothing new has to be built in the descent.
	// Prioritize terrain & water first and deduplicate by material so all
	// high-altitude pipelines finish compiling long before crossing 88 km.
	const warmed = new WeakSet(), warmedMaterials = new WeakSet(), warming = [];
	let wavesWarmed = false, forestWarmed = false, terrainPrepared = false, looked = 0;
	function queueWarm( root, priority = false ) {

		if ( ! root ) return;
		root.traverse( object => {

			if ( ! ( object.isMesh || object.isPoints || object.isLine || object.isSprite ) ) return;
			if ( warmed.has( object ) ) return;
			warmed.add( object );
			const mat = object.material;
			if ( mat && ! Array.isArray( mat ) && warmedMaterials.has( mat ) ) return;
			if ( mat && ! Array.isArray( mat ) ) warmedMaterials.add( mat );
			if ( priority ) warming.unshift( object );
			else warming.push( object );

		} );

	}

	function warm( renderer, high ) {

		if ( ! renderer.compileAsync ) return;
		if ( ! terrainPrepared && high ) {

			terrainPrepared = true;
			terrain?.prepare?.( renderer );
			// Queue the terrain shader stand-ins immediately on frame 0/1.
			for ( const child of scene.children ) {

				if ( child.name === 'Terrain' || child.children?.some?.( c => c.name === 'Ground shader warm-up' ) ) queueWarm( child, true );

			}

		}

		if ( ! wavesWarmed && water && terrain?.water?.waves?.warm ) {

			wavesWarmed = true;
			Promise.resolve( terrain.water.waves.warm( renderer ) ).catch( () => {} );
			const ocean = scene.getObjectByName( 'Ocean waves' );
			if ( ocean ) queueWarm( ocean, true );

		}

		if ( ! forestWarmed && unbuilt.length === 0 && ! flora?.pending && flora?.forest?.field?.warm ) {

			forestWarmed = true;
			Promise.resolve( flora.forest.field.warm( renderer ) ).catch( () => {} );

		}

		// Scan remaining layers once built, and periodically check for late-arriving models.
		if ( unbuilt.length === 0 && ! flora?.pending && warming.length === 0 && ( high || ++ looked % 20 === 0 ) ) {

			for ( const layer of [ ...scene.children, ship.group ] ) {

				if ( layer.isLight || layer === camera ) continue;
				queueWarm( layer, false );

			}

		}

		const start = performance.now(), budget = high ? 6 : 2.5;
		while ( warming.length > 0 && performance.now() - start < budget ) {

			const object = warming.shift();
			const changed = [];
			for ( let o = object; o; o = o.parent ) {

				if ( ! o.visible ) {

					changed.push( o );
					o.visible = true;

				}

			}

			const culled = object.frustumCulled;
			object.frustumCulled = false;
			// The scene is projected before the first await, so the object is
			// drawn as visible only for this call.
			renderer.compileAsync( object, camera, scene ).catch( () => {} );
			object.frustumCulled = culled;
			for ( const o of changed ) o.visible = false;

		}

	}

	// A soft contact shadow gives the landing gear a reference as it settles.
	const contact = new Uint8Array( 4 * 64 * 64 );
	for ( let i = 0; i < 4096; ++ i ) {

		const r = Math.hypot( ( i % 64 - 31.5 ) / 32, ( ( i >> 6 ) - 31.5 ) / 32 );
		contact[ i * 4 + 1 ] = 255 * ( 1 - smoothstep( r, 0.12, 1 ) );

	}

	const shadowMap = new THREE.DataTexture( contact, 64, 64 );
	shadowMap.needsUpdate = true;
	const shadow = new THREE.Mesh( new THREE.PlaneGeometry( 14 * hullScale, 18 * hullScale ), new THREE.MeshBasicMaterial( { alphaMap: shadowMap, color: 0x0, transparent: true, depthWrite: false } ) );
	shadow.renderOrder = 2;
	shadow.rotation.order = 'YXZ';
	shadow.rotation.x = - Math.PI / 2;
	scene.add( shadow );

	const sea = ( x, z ) => - ( x * x + z * z ) / ( radius + Math.sqrt( Math.max( 0, radius ** 2 - x ** 2 - z ** 2 ) ) );
	const botany = alien ? createBotany( { ...options, sea } ) : null;
	const bed = ( x, z ) => solid ? Math.max( terrain.heightAt( x, z ), outpost ? outpost.heightAt( x, z ) : - Infinity ) : sea( x, z ) + 620;
	const ground = ( x, z ) => wet ? Math.max( bed( x, z ), sea( x, z ) ) : bed( x, z );
	// Sample the keel and both wings so a submerged bank or a shoal
	// can stop the hull before the pilot's seat hits the bottom.
	function clearance( x, z, yaw ) {

		let floor = bed( x, z );
		const dx = 52 * Math.cos( yaw ), dz = 52 * Math.sin( yaw );
		for ( let i = - 1; i <= 1; i ++ ) {

			for ( let j = - 1; j <= 1; j ++ ) {

				floor = Math.max( floor, bed( x + i * dx - j * dz, z + i * dz + j * dx ) );

			}

		}

		return floor;

	}

	const eye = body.localEye.value.clone();
	const inv = globe.quaternion.clone().invert();
	const observer = { body, bed };
	const subpoint = new THREE.Vector3();
	const east = new THREE.Vector3();
	const localNorth = new THREE.Vector3();

	function observe( position, yaw, altitude ) {

		// Match the tangent projection used for terrain and collision samples.
		const { x, z } = position;
		subpoint.set( x, Math.sqrt( Math.max( 0, radius * radius - x * x - z * z ) ), z ).normalize().applyQuaternion( inv );
		const longitude = Math.atan2( - subpoint.z, subpoint.x );
		east.set( - Math.sin( longitude ), 0, - Math.cos( longitude ) );
		localNorth.crossVectors( subpoint, east ).applyQuaternion( globe.quaternion );
		observer.x = x;
		observer.z = z;
		observer.altitude = altitude;
		observer.latitude = Math.asin( clamp( subpoint.y, - 1, 1 ) );
		observer.longitude = longitude;
		observer.northYaw = Math.atan2( localNorth.x, - localNorth.z );
		observer.bearing = yaw - observer.northYaw;
		return observer;

	}


	// The ground keeps turning with the planet. Read its spin, its place in
	// orbit and its starlight from the host every frame, so the sky, the sun
	// and the shadows below are the ones a pilot sees from space.
	function turn() {

		inverseNorth.copy( body.mesh.quaternion ).multiply( inv );
		north.copy( inverseNorth ).invert();
		centre.copy( body.worldCenter );
		sun.copy( body.localLight.value ).applyQuaternion( globe.quaternion ).normalize();

	}

	// Convert this tangent frame back into the host scene before drawing the
	// sky behind it. Only one copy of the planet may contribute to the limb.
	function align() {

		turn();
		orbitCamera.position.copy( camera.position ).sub( globe.position ).multiplyScalar( body.worldSize / radius ).applyQuaternion( inverseNorth ).add( centre );
		orbitCamera.quaternion.copy( inverseNorth ).multiply( camera.quaternion );
		orbitCamera.fov = camera.fov;
		orbitCamera.updateProjectionMatrix();

	}

	function background( render, dt, gain ) {

		align();
		const visible = body.mesh.visible;
		// The flight copy of the planet compiles its shader first. Until it
		// appears, the one in orbit stands in at the same place and size.
		const high = ! solid || camera.position.distanceTo( globe.position ) - radius > 2000;
		body.mesh.visible = settling > 0 && high;
		settling = Math.max( 0, settling - 1 );
		try {

			render( orbitCamera, body, dt, gain );

		} finally {

			body.mesh.visible = visible;
			orbitCamera.position.copy( savedPosition );
			orbitCamera.quaternion.copy( savedAttitude );
			orbitCamera.fov = savedFov;
			orbitCamera.updateProjectionMatrix();

		}

	}

	function syncSun( at = camera.position ) {

		turn();
		const elevation = localUp.subVectors( at, globe.position ).normalize().dot( sun );
		redden( key.color, elevation );
		return localUp;

	}

	function draw( renderer, time, height, dt, thrust, reverse, heat, flow, landed, extend, hover, detached, craft, submergence, microNear = 0 ) {

		const { x, y, z } = camera.position;
		const altitude = Math.max( 0, localUp.subVectors( camera.position, globe.position ).length() - radius );
		const elevation = localUp.normalize().dot( sun );
		const daylight = smoothstep( elevation, - 0.13, 0.08 );
		camera.aspect = renderer.domElement.width / renderer.domElement.height;
		camera.near = clamp( height * 0.0009, 0.065, detached ? radius * 0.01 : 2 );
		if ( microNear > 0 ) camera.near = Math.min( camera.near, microNear );
		// Only the near hemisphere can be seen. Bound the depth range by
		// the horizon, including the recessed globe under the terrain.
		const reach = altitude + 3000;
		const horizon = Math.sqrt( reach * ( reach + 2 * radius ) );
		// From high up, also keep the far side of the rim of air in view.
		const high = altitude > 45000;
		if ( rim ) rim.visible = high;
		camera.far = Math.max( 480000, 1.5 * horizon, high ? horizon + 0.34 * radius : 0 );
		// Reversed depth keeps sub-millimetre precision even with a distant far
		// plane, so include the full atmosphere shell and rings without clipping.
		if ( renderer.reversedDepthBuffer ) camera.far = Math.max( camera.far, 1e7, altitude + 4 * radius );
		// Rings reach far past the horizon, out to 2.56 radii from the centre.
		if ( planet.rings ) camera.far = Math.max( camera.far, ringCameraFar( altitude, radius ) );
		camera.updateProjectionMatrix();
		// Size the shadow ranges again only when the lens changes. Resizing them
		// as the near plane moves would change their texels and make edges crawl.
		// They start at the eye, wherever the near plane is: kilometres out in
		// orbit, where the first frame is drawn.
		if ( cascades.camera && ( lens.x !== camera.fov || lens.y !== camera.aspect ) ) {

			const near = camera.near;
			lens.set( camera.fov, camera.aspect );
			camera.near = 0.1;
			cascades.updateFrustums();
			camera.near = near;
			camera.updateProjectionMatrix();

		}

		if ( ! detached ) {

			if ( ship.group.parent !== scene ) scene.add( ship.group );
			ship.update( dt, { time, thrust, reverse, heat, flow, landed, gear: extend, hover } );
			jets.update( dt, { time, altitude: height, power: landed ? 0 : ( 1 - 0.65 * submergence ) * ( 1 - smoothstep( height, 8, 200 ) ),
				engineAngle: ship.engineAngle, thrust, reverse, heat, landed, submergence, wet: wet && bed( craft.position.x, craft.position.z ) < sea( craft.position.x, craft.position.z ) } );

		}

		for ( let i = 0; i < lamps.length; i ++ ) {

			const lamp = lamps[ i ];
			const side = i === 0 ? - 1 : 1;
			lamp.intensity = submergence * 135000;
			lamp.position.set( side * 22, 7, - 47 ).applyQuaternion( ship.group.quaternion ).add( craft.position );
			lamp.target.position.set( side * 52, - 63, - 185 ).applyQuaternion( ship.group.quaternion ).add( craft.position );

		}

		offset.subVectors( camera.position, globe.position ).multiplyScalar( body.size / radius );
		for ( const { mesh, ray } of suns ) {

			direction.subVectors( mesh.position, body.mesh.position ).applyQuaternion( north ).sub( offset );
			const apparent = Math.min( 1, mesh.scale.x / direction.length() );
			direction.normalize();
			ray.set( direction.x, direction.y, direction.z, apparent );

		}

		const built = ( unbuilt.length > 0 || flora?.pending ) && build( altitude );
		if ( ! built || altitude <= 120000 ) warm( renderer, altitude > 90000 );
		sky.update( x, z, altitude, time );
		// Above the far range there is nothing near enough to shade. Measure from
		// the ground, not the sea, or shadows on high land never move.
		const below = ground( x, z );
		key.shadow.autoUpdate = y - below < reach && elevation > - 0.015;
		for ( const { shadow } of cascades.lights ) shadow.autoUpdate = key.shadow.autoUpdate;
		// The open sky still lights the land at sunset and fades after it.
		skylight = lerp( daylight, smoothstep( elevation, - 0.21, 0.17 ), haze );
		fill.color.copy( nightTint ).lerp( dayTint, skylight );
		fill.intensity = lerp( 0.15, openSky, skylight );
		redden( key.color, elevation );
		key.target.position.set( x, below, z );
		key.position.copy( key.target.position ).addScaledVector( sun, 480 );
		body.localEye.value.subVectors( camera.position, globe.position ).applyQuaternion( inv ).divideScalar( radius );
		const ringShade = ringTable ? ringShadeAt( ringTable, body.localEye.value, body.localLight.value ) : 1;
		key.intensity = smoothstep( elevation, - 0.015, 0.045 ) * sunlight * ringShade * ( scene.fog.density > 0.00019 ? 0.2 : 1 );
		const cover = 1 - smoothstep( altitude, 17000, 88000 );
		terrain?.survey( craft.position.x, craft.position.z, height, dt, landed );
		globe.visible = ! solid || altitude > 2000;
		globe.scale.setScalar( radius - ( solid ? 2300 * cover : 0 ) );
		const submerged = wet ? sea( x, z ) - y : - 1;
		const cameraDepth = Math.max( 0, submerged );
		if ( rings ) {

			const baseFog = air * 0.000115 * Math.exp( - altitude / 3200 );
			const storm = air > 0 && altitude < 6500 && submerged < - 0.18 && baseFog > 1e-7
				? clamp( ( scene.fog.density / baseFog - 1 ) / ( 0.00039 / 0.000115 ), 0, 1 ) : 0;
			const clear = ( 1 - smoothstep( submerged, - 0.18, 0.25 ) ) * ( 1 - 0.85 * storm );
			ringAir.value.set( altitude, radius, air, clear );

		}

		if ( solid && cover > 0 ) {

			terrain.update( x, z, altitude, time );
			water?.update( x, z, altitude, time, craft.walking ? undefined : craft, sky.swell );
			reef?.update( x, z, cameraDepth, time, craft.position );
			shoals?.update( x, z, cameraDepth, time, craft.position );
			flora?.update( x, z, height, time, craft.position );
			scatter?.update( x, z, height, time, craft.position );
			outpost?.update( x, z, height, time );

		}

		if ( cover > 0 || ! solid ) botany?.update( x, z, height, time, dt, { craft, sun, storm: sky.storm, daylight, submergence } );

		terrain?.setFade( cover );
		water?.setFade?.( cover );
		const p = ship.group.position;
		const floor = ground( p.x, p.z );
		shadow.visible = ! detached && solid && p.y >= floor && p.y - floor < 100;
		if ( shadow.visible ) {

			shadow.position.set( p.x, floor + 0.18, p.z );
			shadow.rotation.y = ship.group.rotation.y;
			shadow.material.opacity = 0.6 * ( 1 - smoothstep( p.y - floor, 0, 100 ) );

		}

		flora?.forest?.frame( renderer, solid ? cover : 0 );
		renderer.render( scene, camera );

	}

	function dispose() {

		for ( const layer of [ terrain, water, reef, shoals, flora, scatter, botany, outpost, sky ] ) layer?.dispose();
		cascades.dispose();
		key.shadow.dispose();
		shadowMap.dispose();
		shadow.material.dispose();
		shadow.geometry.dispose();
		rings?.removeFromParent();
		for ( const material of clonedMaterials ) material.dispose();
		globe.material.dispose();
		body.localEye.value.copy( eye );

	}

	return { align, background, observe, inverseNorth, sun, sunColour: key.color, sunlight: key.color, syncSun, spin: body.spin, orbitGain, brightness: body.brightness ?? 1, get skylight() {

		return skylight;

	}, get forest() {

		return flora?.forest ?? null;

	}, get outpost() {

		return outpost;

	}, radius, orbit, planet, solid, wet, natural, geography: options.geography, scene, camera, ship, sky, terrain, botany, ground, sea, bed, clearance, draw, dispose };

}

// Monotone cubic through orbital, atmospheric and final-approach waypoints.
// Slopes are in metres per second. Log altitude avoids a stall above the clouds.
function altitudeAt( t, orbit ) {

	const profile = [
		[ 0, orbit, 0 ], [ 3.6, 116000, - 25600 ], [ 6.4, 46000, - 18000 ],
		[ 8.5, 12600, - 7000 ], [ 10.2, 4500, - 2500 ], [ 13.2, 980, - 520 ], [ 15.7, 56, - 38 ], [ 18, 1, 0 ]
	];
	for ( let i = 1; i < profile.length; i ++ ) {

		const [ a, p, v ] = profile[ i - 1 ], [ b, q, w ] = profile[ i ];
		if ( t > b ) continue;
		const u = clamp( ( t - a ) / ( b - a ), 0, 1 );
		const y = lerp( Math.log( p ), Math.log( q ), u * u * ( 3 - 2 * u ) );
		return Math.exp( y + u * ( 1 - u ) * ( b - a ) * ( ( 1 - u ) * v / p - u * w / q ) ) - 1;

	}

	return 0;

}

// Keep the same articulated craft across reference frames. In deep space
// its geometry stays in metres relative to the flight camera, so even at
// gigalight-year distances the two engine pivots stay independently resolved.
function createRig() {

	const scene = new THREE.Scene();
	const camera = new THREE.PerspectiveCamera( 65, 1, 0.035, 3000 );
	const ship = createShip();
	ship.group.scale.setScalar( hullScale );
	const jets = createVTOL( ship.group );
	const cabin = createCockpit( camera );
	const key = new THREE.DirectionalLight( 0xfff3da, 2.6 );
	const rim = new THREE.DirectionalLight( 0x72baff, 3.5 );
	const fill = new THREE.HemisphereLight( 0xe1ebff, 0x6a76a2, 1.35 );
	key.position.set( - 3, 5, 3 );
	rim.position.set( 1, 2, - 5 );
	scene.add( camera, key, rim, fill );

	// Build the Shrink pop ring of sparks and flash halo once with the rig so
	// pressing Shrink never allocates a material or triggers a compile stall.
	const sparkCount = 48;
	const sparkPos = new Float32Array( sparkCount * 4 * 3 );
	const sparkUv = new Float32Array( sparkCount * 4 * 2 );
	const sparkData = new Float32Array( sparkCount * 4 * 4 );
	const sparkIndex = new Uint16Array( sparkCount * 6 );
	const corners = [ [ - 1, - 1 ], [ 1, - 1 ], [ 1, 1 ], [ - 1, 1 ] ];
	let seed = 0x51a7c3;
	const nextRand = () => {

		seed = ( Math.imul( seed, 1664525 ) + 1013904223 ) >>> 0;
		return seed / 4294967296;

	};

	for ( let i = 0; i < sparkCount; i ++ ) {

		const angle = ( i + ( nextRand() - 0.5 ) * 0.55 ) * tau / sparkCount;
		const speed = 0.55 + 0.75 * nextRand();
		const tilt = ( nextRand() - 0.5 ) * 0.42;
		const size = 0.65 + 0.7 * nextRand();
		const base = i * 4;
		for ( let c = 0; c < 4; c ++ ) {

			const v = base + c;
			sparkUv[ v * 2 ] = corners[ c ][ 0 ];
			sparkUv[ v * 2 + 1 ] = corners[ c ][ 1 ];
			sparkData[ v * 4 ] = angle;
			sparkData[ v * 4 + 1 ] = speed;
			sparkData[ v * 4 + 2 ] = tilt;
			sparkData[ v * 4 + 3 ] = size;

		}

		const idx = i * 6;
		sparkIndex[ idx ] = base;
		sparkIndex[ idx + 1 ] = base + 1;
		sparkIndex[ idx + 2 ] = base + 2;
		sparkIndex[ idx + 3 ] = base;
		sparkIndex[ idx + 4 ] = base + 2;
		sparkIndex[ idx + 5 ] = base + 3;

	}

	const sparkGeo = new THREE.BufferGeometry();
	sparkGeo.setAttribute( 'position', new THREE.BufferAttribute( sparkPos, 3 ) );
	sparkGeo.setAttribute( 'uv', new THREE.BufferAttribute( sparkUv, 2 ) );
	sparkGeo.setAttribute( 'spark', new THREE.BufferAttribute( sparkData, 4 ) );
	sparkGeo.setIndex( new THREE.BufferAttribute( sparkIndex, 1 ) );

	const popPhase = uniform( 0 );
	const sparkHot = uniform( new THREE.Color( 0xb8f8ff ) );
	const sparkWarm = uniform( new THREE.Color( 0xffdf9a ) );
	const sparkMat = new THREE.MeshBasicNodeMaterial( {
		transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
	} );
	{

		const meta = attribute( 'spark', 'vec4' );
		const travel = float( 1 ).sub( float( 1 ).sub( popPhase ).pow( 2.4 ) );
		const radius = float( 4.2 * hullScale ).add( travel.mul( meta.y ).mul( 24 * hullScale ) );
		const radialDir = vec3( cos( meta.x ), meta.z, sin( meta.x ) ).normalize();
		const tangent = vec3( sin( meta.x ).negate(), float( 0 ), cos( meta.x ) );
		const centre = vec3( 0, 1.7 * hullScale, 0 ).add( radialDir.mul( radius ) );
		const len = meta.w.mul( 3.2 * hullScale ).mul( float( 1.25 ).sub( popPhase.mul( 0.85 ) ) );
		const width = meta.w.mul( 0.42 * hullScale );
		sparkMat.positionNode = centre.add( radialDir.mul( uv().x.mul( len ) ) ).add( tangent.mul( uv().y.mul( width ) ) );
		const falloff = uv().dot( uv() ).mul( - 3.6 ).exp();
		const fade = tslSmoothstep( 0, 0.08, popPhase ).mul( tslSmoothstep( 0.35, 1, popPhase ).oneMinus() );
		const tint = mix( sparkHot, sparkWarm, meta.z.abs().mul( 2.4 ).min( 1 ) );
		sparkMat.colorNode = tint.mul( falloff ).mul( fade ).mul( 2.8 );

	}

	const sparks = new THREE.Mesh( sparkGeo, sparkMat );
	sparks.name = 'Shrink sparks';
	sparks.frustumCulled = false;
	sparks.visible = false;
	scene.add( sparks );

	const haloGeo = new THREE.RingGeometry( 0.84, 1.0, 48 );
	const haloAlpha = uniform( 0 );
	const haloTint = uniform( new THREE.Color( 0xb8f8ff ) );
	const haloMat = new THREE.MeshBasicNodeMaterial( {
		transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
	} );
	haloMat.colorNode = haloTint.mul( haloAlpha );
	const halo = new THREE.Mesh( haloGeo, haloMat );
	halo.name = 'Shrink flash';
	halo.rotation.x = - Math.PI / 2;
	halo.position.set( 0, 1.65 * hullScale, 0 );
	halo.frustumCulled = false;
	halo.visible = false;
	scene.add( halo );

	function disposePop() {

		sparks.removeFromParent();
		halo.removeFromParent();
		sparkGeo.dispose();
		sparkMat.dispose();
		haloGeo.dispose();
		haloMat.dispose();

	}

	const studio = key.position.clone(), white = key.color.clone();

	/**
	 * Light the ship by the sun of the world below it, or as in a studio when
	 * there is none. exposure: how far the eye is open, so that the hull keeps
	 * its brightness as the ship climbs away from the ground.
	 */
	function light( sun, colour, lit, exposure ) {

		const gain = sun ? Math.min( 4, 1 / exposure ) : 1;
		key.position.copy( sun ?? studio );
		key.color.copy( colour ?? white );
		key.intensity = sun ? 3 * lit * gain : 2.6;
		rim.intensity = sun ? ( 0.42 + 0.35 * lit ) * gain : 3.5;
		fill.intensity = sun ? ( 0.2 + 0.5 * lit ) * gain : 1.35;

	}

	return { scene, camera, ship, jets, cabin, key, rim, fill, light, sparks, halo, popPhase, haloAlpha, compiled: false, disposePop };

}

export function createFlight( renderer, soundtrack, renderOrbit, onTap, onExit ) {

	const canvas = renderer.domElement;
	const pilot = createPilot( { canvas, onTap: ( x, y ) => {

		if ( cruising && ! freeLook && ! document.pointerLockElement ) onTap( x, y );

	} } );
	const drive = createDrive( { canvas, renderer } );
	const stage = createStage( renderer );
	const hud = element( 'flight-hud' );
	const flightHud = createFlightHud( { root: hud, pilot } );
	const hudVp = new THREE.Matrix4();
	const hudBaseColor = new THREE.Color();
	const hudSampleColor = new THREE.Color();
	const hudOutpostPos = { x: 0, y: 0, z: 0 };
	let hudSampler = null;
	let boosting = false;
	const reduce = matchMedia( '(prefers-reduced-motion: reduce)' );
	const position = new THREE.Vector3(), velocity = new THREE.Vector3();
	const orientation = new THREE.Euler( 0, 0, 0, 'YXZ' );
	const direction = new THREE.Vector3(), scratch = new THREE.Vector3();
	const start = new THREE.Vector3(), previous = new THREE.Vector3();
	const aim = new THREE.Quaternion(), from = new THREE.Quaternion();
	const chase = new THREE.Vector3();
	let world, mode = 'idle', time = 0, phase = 0, heat = 0, thrust = 0, reverse = 0, weather = 'auto';
	let mainCommand = 0, retroCommand = 0, retroThrottle = 0;
	let yaw = 0, pitch = 0, bank = 0, transition = 0, duration = 0;
	let dayMode = 0;
	let speed = 0, height = 0, cockpit = false, jump = false, wheel = 0;
	let homeSite = false, berth = null, lift = false, startHeight = 0, startYaw = 0, startPitch = 0;
	let exposure, shadows, rig;
	const craft = { position, velocity, speed: 0, dt: 0, cockpit: false, walking: false };
	const diveFrom = new THREE.Vector3();
	const shipFlow = new THREE.Vector3( 0, 0, - 1 ), shipForward = new THREE.Vector3();
	const invShip = new THREE.Quaternion();
	let waterCourse = null, submergence = 0, depth = 0, aboveBed = 0;
	let cruising = false, cruise = false, freeLook = false, held = false;
	// Called in space just before the hull is drawn, with its camera and the ship's facing: ice inside a ring joins that pass.
	let aroundHull = null;
	let lookYaw = 0, lookPitch = 0, zoom = 1, hover = 0, throttle = 0;
	const facing = new THREE.Quaternion(), look = new THREE.Quaternion(), delta = new THREE.Quaternion();
	const motion = new THREE.Vector3(), radial = new THREE.Vector3(), shift = new THREE.Vector3();
	const lastEye = new THREE.Vector3();
	const nav = { up: new THREE.Vector3(), title: '', detail: '', label: '' };
	const axis = new THREE.Vector3(), forward = new THREE.Vector3();
	const coordinate = new THREE.Vector2();
	const nozzles = element( 'nozzles' );
	const shrinkButton = element( 'shrink' );
	const microDownButton = element( 'micro-down' );
	const microUpButton = element( 'micro-up' );
	const microFullButton = element( 'micro-full' );
	const controlsBar = element( 'flight-controls' );
	const actionsRow = element( 'flight-actions' );
	const toolsRow = element( 'flight-tools' );
	const morePanel = element( 'flight-more-panel' );
	const moreButton = element( 'flight-more' );
	const visionButton = element( 'flight-vision' );
	const cameraButton = element( 'flight-camera' );
	const weatherButton = element( 'flight-weather' );
	const orbitExitButton = element( 'orbit' );
	const jumpButton = element( 'walk-jump' );
	let jumpQueued = false;
	let micro = null, microPrepared = '', microReady = Promise.resolve();
	let microS = 0.5, microStartS = 2.6, microYaw = 0, microPitch = - 0.92;
	let microAutoPitch = true, microChase = 1, microTravel = null, microReturning = false;
	let popTime = 0, popActive = false;
	let shrinkKey = false, growKey = false, shrinkTouch = false, growTouch = false;
	let microDownPointer = null, microUpPointer = null;
	let shrinkFromLand = false, microWheel = 0;
	let savedLanded = null, lastViewScale = null;
	const microVel = new THREE.Vector2();
	const microDrift = { x: 0, z: 0 };
	const microUp = new THREE.Vector3( 0, 1, 0 );
	const microFrame = {
		s: 0.5, dt: 0, time: 0, sun: null, sunColour: null, up: microUp,
		yaw: 0, pitch: - 0.92, fov: 65, drift: microDrift
	};
	const groundSample = new THREE.Color();
	const rigKeyDefault = new THREE.Vector3( - 3, 5, 3 );
	const rigKeyColorDefault = new THREE.Color( 0xfff3da );
	const rigRimDefault = new THREE.Color( 0x72baff );
	const popFlashColor = new THREE.Color( 0xc6fbff );
	function clearInput() {

		pilot.reset();
		held = false;
		wheel = 0;
		shrinkKey = growKey = shrinkTouch = growTouch = shrinkFromLand = false;
		jumpQueued = false;
		microWheel = 0;
		boosting = false;
		if ( microDownPointer !== null ) {

			const id = microDownPointer;
			microDownPointer = null;
			try {

				if ( microDownButton?.hasPointerCapture?.( id ) ) microDownButton.releasePointerCapture( id );

			} catch { /* Ignore capture release failures on synthetic events. */ }

		}

		if ( microUpPointer !== null ) {

			const id = microUpPointer;
			microUpPointer = null;
			try {

				if ( microUpButton?.hasPointerCapture?.( id ) ) microUpButton.releasePointerCapture( id );

			} catch { /* Ignore capture release failures on synthetic events. */ }

		}

	}
	const settings = [ 'Auto', 'Down', 'Aft' ];
	let nozzleMode = 0;
	nozzles.onclick = () => {

		nozzleMode = ( nozzleMode + 1 ) % settings.length;
		syncFlightBar();

	};

	function vectorThrust() {

		return nozzleMode === 0 ? hover : Number( nozzleMode === 1 );

	}

	function instruments() {

		const degrees = Math.round( THREE.MathUtils.radToDeg( rig.ship.engineAngle ) );
		const label = 'Engines · ' + settings[ nozzleMode ] + ' ' + degrees + '°';
		if ( nozzles.textContent !== label ) nozzles.textContent = label;
		hud.dataset.engineAngle = degrees;

	}

	const lookButton = element( 'flight-look' );
	const rearButton = element( 'flight-rear' );
	let rearView = false;
	const burn = element( 'cruise' );

	function setMoreOpen( open ) {

		if ( ! morePanel || ! moreButton ) return;
		morePanel.hidden = ! open;
		moreButton.setAttribute( 'aria-expanded', String( open ) );
		moreButton.setAttribute( 'aria-pressed', String( open ) );

	}

	function placeControl( node, inPrimary, anchor ) {

		if ( ! node || ! actionsRow || ! toolsRow ) return;
		if ( inPrimary ) {

			if ( node.parentNode !== actionsRow ) actionsRow.insertBefore( node, anchor || moreButton );

		} else if ( node.parentNode !== toolsRow ) {

			toolsRow.append( node );

		}

	}

	function syncFlightBar() {

		if ( ! actionsRow || ! toolsRow ) return;
		const isSpace = cruising;
		const visionActive = visionButton?.getAttribute( 'aria-pressed' ) === 'true';
		const lookActive = lookButton?.getAttribute( 'aria-pressed' ) === 'true';
		const rearActive = rearButton?.getAttribute( 'aria-pressed' ) === 'true';

		placeControl( orbitExitButton, isSpace, moreButton );
		const primaryEnd = orbitExitButton?.parentNode === actionsRow ? orbitExitButton : moreButton;
		placeControl( burn, isSpace || cruise, cameraButton?.parentNode === actionsRow ? cameraButton : primaryEnd );
		placeControl( cameraButton, isSpace || mode === 'flight', primaryEnd );
		placeControl( weatherButton, false, primaryEnd );
		placeControl( nozzles, nozzleMode !== 0, primaryEnd );
		placeControl( visionButton, visionActive, primaryEnd );
		placeControl( lookButton, lookActive, primaryEnd );
		placeControl( rearButton, rearActive, primaryEnd );

		const scanDock = element( 'flight-scan' );
		const elementsButton = element( 'flight-elements' );
		if ( ! isSpace && elementsButton && scanDock && ! scanDock.hidden ) elementsButton.hidden = true;

		if ( moreButton ) {

			const hiddenInMode = mode === 'micro' ? new Set( [ 'flight-chart', 'flight-vision', 'flight-route' ] ) :
				mode === 'ascent' ? new Set( [ 'flight-chart', 'flight-elements', 'flight-route' ] ) : null;
			const hasMore = Array.from( toolsRow.children ).some( child => ! child.hidden && ! hiddenInMode?.has( child.id ) );
			moreButton.hidden = ! hasMore;
			if ( ! hasMore ) setMoreOpen( false );

		}

	}

	if ( moreButton && morePanel ) {

		moreButton.onclick = () => {

			if ( morePanel.hidden ) syncFlightBar();
			setMoreOpen( morePanel.hidden );

		};
		document.addEventListener( 'pointerdown', event => {

			if ( ! morePanel.hidden && controlsBar && ! controlsBar.contains( event.target ) ) setMoreOpen( false );

		}, true );
		for ( const id of [ 'flight-chart', 'flight-elements', 'flight-help-button', 'orbit' ] ) {

			element( id )?.addEventListener( 'click', () => setMoreOpen( false ) );

		}

		element( 'flight-route' )?.addEventListener( 'change', () => setMoreOpen( false ) );

	}

	visionButton?.addEventListener( 'click', () => syncFlightBar() );
	element( 'gs-infrared' )?.addEventListener( 'change', () => syncFlightBar() );

	function setCruise( enabled ) {

		if ( enabled === cruise ) return;
		cruise = enabled;
		burn.textContent = cruise ? 'Stop cruise' : 'Cruise out';
		burn.setAttribute( 'aria-pressed', cruise );
		syncFlightBar();

	}

	function setLook( enabled, rear = false ) {

		rearView = rear;
		rearButton.setAttribute( 'aria-pressed', rear );
		rearButton.textContent = rear ? 'Face forward' : 'Look back';
		freeLook = enabled;
		lookButton.setAttribute( 'aria-pressed', enabled && ! rear );
		lookButton.textContent = enabled && ! rear ? 'Centre view' : 'Free look';
		syncFlightBar();

	}

	function resetView() {

		clearInput();
		lookYaw = lookPitch = 0;
		zoom = 1;
		look.identity();
		setLook( false );
		setCruise( false );

	}

	function readInput( dt ) {

		const input = pilot.update( dt, mode === 'walk' ? 'walk' : 'flight' );
		if ( mode === 'landed' && ( input.yaw || input.pitch ) && ! freeLook ) setLook( true );
		// Swing the chase camera around the ship without reversing its course.
		if ( rearView && ( input.yaw || input.pitch ) ) setLook( true );
		if ( rearView ) {

			const target = Math.PI + tau * Math.round( ( lookYaw - Math.PI ) / tau );
			lookYaw = reduce.matches ? target : damp( lookYaw, target, 9, dt );
			lookPitch = reduce.matches ? 0 : damp( lookPitch, 0, 9, dt );

		} else if ( freeLook ) {

			lookYaw += input.yaw;
			if ( cockpit ) lookYaw = clamp( lookYaw, - 1.395, 1.395 );
			lookPitch = clamp( lookPitch + input.pitch, cockpit ? - 0.73 : - 1.36, cockpit ? 0.785 : 1.36 );
			input.yaw = input.pitch = 0;

		} else {

			lookYaw = damp( lookYaw % tau - Math.round( ( lookYaw % tau ) / tau ) * tau, 0, 9, dt );
			lookPitch = damp( lookPitch, 0, 9, dt );
			zoom = damp( zoom, 1, 9, dt );

		}

		look.setFromEuler( orientation.set( lookPitch, - lookYaw, 0 ) );
		// Steering overrides cruise. A free look only moves the camera, so
		// its yaw and pitch have already been consumed above.
		if ( input.yaw || input.pitch || input.roll || input.brake || input.lift || held ||
			Math.abs( wheel ) > 0.1 || input.forward || input.strafe ) setCruise( false );
		if ( input.brake ) {

			input.lift = input.forward = input.strafe = wheel = 0;

		} else input.lift = clamp( input.lift + ( held || cruise ? 1 : 0 ) + wheel, - 1, 1 );
		wheel *= Math.exp( - 3 * dt );
		return input;

	}

	function cameraOffset( vector, aspect ) {

		const narrow = Math.max( 0, 1 - aspect );
		return vector.set( 0, 5.75 + narrow * 2.1, ( 21 + narrow * 16 ) * zoom ).multiplyScalar( hullScale );

	}

	function flightFov() {

		return cockpit ? 72 : 65;

	}

	function drawRig( dt, detached, aspect ) {

		const { scene, camera, ship, cabin, jets } = rig;
		if ( world && ! cruising ) {

			// High up the sun shows past the edge of the planet.
			const { sun, radius } = world, reach = Math.hypot( position.x, position.y + radius, position.z );
			const elevation = ( position.x * sun.x + ( position.y + radius ) * sun.y + position.z * sun.z ) / reach;
			const dip = Math.sqrt( 2 * Math.max( 0, height ) / radius );
			rig.light( sun, world.sunlight, smoothstep( elevation + dip, - 0.03, 0.08 ), renderer.toneMappingExposure );

		} else rig.light();

		if ( detached ) {

			if ( ship.group.parent !== scene ) scene.add( ship.group );
			ship.group.visible = ! cockpit;
			ship.group.position.setScalar( 0 );
			ship.group.quaternion.copy( facing );
			ship.update( dt, { time, thrust, reverse, heat, flow: shipFlow, landed: false, gear: false, hover: vectorThrust() } );
			jets.update( dt, { time, altitude: height, power: 0, wet: false, engineAngle: ship.engineAngle, thrust, reverse, heat, landed: false } );

		}

		camera.aspect = aspect;
		camera.fov = flightFov();
		camera.updateProjectionMatrix();
		camera.quaternion.copy( facing ).multiply( look );
		if ( cockpit ) camera.position.setScalar( 0 );
		else cameraOffset( camera.position, aspect ).applyQuaternion( camera.quaternion );
		cabin.update( dt, { active: cockpit, heat, thrust, reverse, speed, altitude: depth > 0 ? - depth : height, time, lookYaw, lookPitch, nav: cruising ? nav : null } );
		if ( ! cockpit && ! detached ) return;
		const clear = renderer.autoClear;
		renderer.autoClear = false;
		try {

			if ( cruising ) aroundHull?.( camera, facing );
			renderer.clearDepth();
			renderer.render( scene, camera );

		} finally {

			renderer.autoClear = clear;

		}

	}

	function effects( dt, warp = 0 ) {

		const state = {
			time, speed, heat, thrust: Math.max( thrust, reverse ), reverse, warp, mode, submergence, viewX: motion.x, viewY: motion.y, viewZ: motion.z, altitude: height, storm: weather === 'storm',
			wet: world?.wet, atmosphere: world?.planet.atmosphere
		};
		soundtrack.flight( state );
		if ( reduce.matches ) state.warp = state.heat = 0;
		drive.update( dt, state );

	}

	function setMode( next, seconds = 0 ) {

		from.copy( world.camera.quaternion );
		start.copy( world.camera.position );
		transition = 0;
		duration = seconds;
		mode = next;
		waterCourse = null;
		previous.copy( position );
		nozzles.hidden = next !== 'flight';
		orbitButton.hidden = true;
		rearButton.hidden = true;
		if ( rearView ) setLook( false );
		if ( next !== 'flight' ) nozzleMode = 0;
		if ( next === 'walk' || next === 'landed' || next === 'micro' ) {

			cockpit = false;
			setLook( false );
			setCruise( false );
			element( 'flight-camera' ).textContent = 'Cockpit';

		}

		hud.dataset.mode = next;
		hud.classList.toggle( 'cockpit', cockpit );
		boosting = false;
		pilot.update( 0, next === 'landed' || next === 'landing' ? 'flight' : next === 'micro' ? 'walk' : next );
		wheel = 0;
		velocity.setScalar( 0 );
		const entry = mode === 'entry', walk = mode === 'walk', flight = mode === 'flight', parked = mode === 'landed', shrunk = mode === 'micro';
		element( 'flight-weather' ).hidden = shrunk || ! world.planet.atmosphere || ! world.wet && world.planet.surface !== 'cloud';
		element( 'takeoff' ).hidden = ! parked;
		element( 'flight-day' ).hidden = ! parked && ! walk && ! flight;
		const hasScanDock = Boolean( element( 'flight-scan' ) && ! element( 'flight-scan' ).hidden );
		element( 'flight-elements' ).hidden = hasScanDock;
		element( 'disembark' ).hidden = ! parked;
		if ( shrinkButton ) shrinkButton.hidden = ! parked || ! world.solid;
		if ( microDownButton ) microDownButton.hidden = ! shrunk;
		if ( microUpButton ) microUpButton.hidden = ! shrunk;
		if ( microFullButton ) microFullButton.hidden = ! shrunk;
		element( 'board' ).hidden = ! walk;
		if ( jumpButton ) jumpButton.hidden = ! walk;
		jumpQueued = false;
		element( 'orbit' ).hidden = mode === 'ascent';
		element( 'manual' ).hidden = mode !== 'landing';
		element( 'touchdown' ).hidden = ! flight || ! world.solid;
		element( 'flight-camera' ).hidden = ! flight && ! parked;
		lookButton.hidden = burn.hidden = ! flight && ! parked;
		element( 'submerge' ).hidden = ! world.wet || ! flight && ! parked;
		element( 'orbit' ).textContent = 'Return to orbit';
		element( 'orbit' ).setAttribute( 'aria-keyshortcuts', 'O Escape' );
		element( 'height-label' ).textContent = shrunk ? 'Ship' : 'Altitude';
		const speedLabel = element( 'speed-label' );
		if ( speedLabel ) speedLabel.textContent = shrunk ? 'View' : 'Speed';
		element( 'flight-lift' ).hidden = ! flight;
		element( 'flight-map' ).hidden = ! world.outpost?.position || ! walk && ! flight;
		element( 'pilot-hint' ).textContent = matchMedia( '(pointer: coarse)' ).matches ?
			( shrunk ? 'Hold ▼ to shrink · ▲ to grow · Drag left to drift · Drag right to look' : flight || walk ? 'Drag left to move · Drag right to look' : '' ) :
			shrunk ? 'Hold Z to shrink · X to grow · Scroll to zoom · WASD to drift · Drag to look · G for full size' :
				walk ? 'WASD to walk · Drag to look · Shift to run · Space to jump · E to board' :
					flight ? 'W/S forward or reverse · A/D strafe · Drag to steer · Space/X climb or dive · Shift boost · F brake · T tilt' :
						parked ? 'Drag to look around · E to walk · Z to shrink · Space to take off' : '';
		if ( parked ) prepareMicro();
		setMoreOpen( false );
		syncFlightBar();

	}

	// Build the ship while its pilot is still choosing where to go.
	let spare = null;
	function prepare() {

		if ( ! rig ) spare ??= createRig();

	}

	function launch( body, camera, distance, land, natural = false, direct = false ) {

		const returning = cruising;
		if ( ! returning ) {

			rig = spare ?? createRig();
			spare = null;
			resetView();
			cockpit = false;

		}

		cruising = false;
		leaveOrbit();
		submergence = depth = 0;
		setCruise( false );
		world = surfaceFrame( body, camera, distance, rig, natural );
		hudBaseColor.set( body.planet.color || 0x8a796b );
		const landFallback = ( body.planet.surface === 'earth' || body.planet.surface === 'ocean' ) && body.planet.foliage?.orbit ?
			new THREE.Color( body.planet.foliage.orbit ) : hudBaseColor;
		const baseRgb = [
			Math.round( Math.sqrt( clamp( landFallback.r, 0, 1 ) ) * 255 ),
			Math.round( Math.sqrt( clamp( landFallback.g, 0, 1 ) ) * 255 ),
			Math.round( Math.sqrt( clamp( landFallback.b, 0, 1 ) ) * 255 )
		];
		hudSampler = world.solid && world.terrain ? {
			wet: world.wet,
			surface: body.planet.surface,
			baseRgb,
			get revision() {

				return world?.terrain?.revision ?? 0;

			},
			heightAt( wx, wz ) {

				return world.terrain.heightAt( wx, wz ) - world.sea( wx, wz );

			},
			tintAt: world.geography ? ( wx, wz, out ) => {

				if ( ! world.natural && wx * wx + wz * wz < 3400 * 3400 ) {

					out[ 0 ] = baseRgb[ 0 ];
					out[ 1 ] = baseRgb[ 1 ];
					out[ 2 ] = baseRgb[ 2 ];
					return;

				}

				hudSampleColor.copy( hudBaseColor );
				world.geography.tint( wx, wz, hudSampleColor, 0.85 );
				out[ 0 ] = Math.round( Math.sqrt( clamp( hudSampleColor.r, 0, 1 ) ) * 255 );
				out[ 1 ] = Math.round( Math.sqrt( clamp( hudSampleColor.g, 0, 1 ) ) * 255 );
				out[ 2 ] = Math.round( Math.sqrt( clamp( hudSampleColor.b, 0, 1 ) ) * 255 );

			} : null
		} : null;
		hud.dataset.terrain = natural ? 'geographic' : 'site';
		exposure = renderer.toneMappingExposure;
		shadows = renderer.shadowMap.enabled;
		renderer.shadowMap.enabled = true;
		document.body.classList.add( 'piloting' );
		hud.hidden = false;
		flightHud.show( true );
		time = phase = heat = thrust = reverse = mainCommand = retroCommand = yaw = bank = height = speed = 0;
		shipFlow.set( 0, 0, - 1 );
		weather = 'auto';
		element( 'flight-weather' ).textContent = 'Weather · Auto';
		element( 'flight-camera' ).textContent = cockpit ? 'Chase' : 'Cockpit';
		element( 'flight-world' ).textContent = body.planet.name;
		element( 'flight-radius' ).textContent = body.planet.kind + ' · ' + range( 2 * world.radius ) + ' across · ' + body.planet.gravity.toFixed( 2 ) + ' g';
		lift = false;
		position.set( 0, world.orbit, 0 );
		previous.copy( position );
		world.camera.position.copy( position );
		world.ship.group.position.copy( position );
		pitch = - Math.PI / 2;
		const manualEntry = returning && distance < 3 * body.worldSize;
		if ( manualEntry ) {

			orientation.setFromQuaternion( facing.premultiply( world.inverseNorth.clone().invert() ) );
			pitch = orientation.x;
			yaw = - orientation.y;
			bank = - orientation.z;

		}

		// Direct URL links (?land= or ?lat=&lon=) open directly on site.
		// All interactive descents start straight in manual free flight.
		const dry = ! natural || ! world.wet || world.bed( 0, 0 ) > 1;
		if ( direct ) {

			if ( land && world.solid && dry ) {

				phase = 18;
				position.set( 0, world.ground( 0, 0 ), 0 );
				previous.copy( position );
				world.ship.group.position.copy( position );
				world.ship.group.rotation.set( 0, 0, 0, 'YXZ' );
				pitch = - 0.13;
				setMode( 'landed' );

			} else {

				position.set( 0, world.ground( 0, 0 ) + ( world.solid ? 320 : 1200 ), 0 );
				previous.copy( position );
				pitch = - 0.13;
				setMode( 'flight' );

			}

		} else {

			setMode( 'flight' );
			if ( ! manualEntry && world.orbit > 5000 ) {

				// Give a gentle initial orbital insertion glide toward the planet
				// while keeping 100% manual flight control from the first frame.
				velocity.set( 0, - Math.min( world.orbit * 0.28, 3500000 ), 0 );

			}

		}

		element( 'manual' ).hidden = true;

	}

	function finish() {

		if ( mode === 'micro' ) exitMicro( false );
		rig.disposePop();
		for ( const object of [ rig.jets, rig.cabin, rig.ship ] ) object.dispose();
		rig = null;
		cruising = held = false;
		lastViewScale = null;
		leaveOrbit();
		nozzleMode = 0;
		setCruise( false );
		setLook( false );
		setMoreOpen( false );
		boosting = false;
		hudSampler = null;
		flightHud.show( false );
		hud.hidden = true;
		document.body.classList.remove( 'piloting' );
		mode = 'idle';
		pilot.update( 0, 'idle' );
		renderer.toneMappingExposure = exposure;
		renderer.shadowMap.enabled = shadows;
		speed = heat = thrust = reverse = mainCommand = retroCommand = retroThrottle = height = 0;
		effects( 0 );
		onExit();

	}

	function orbit( onward = false ) {

		if ( ! world || mode === 'ascent' ) return;
		if ( mode === 'micro' ) exitMicro( false );
		// A local ascent inserts into a circular orbit. A transfer hands
		// the same rig straight to the destination flight.
		if ( ! onward ) requestOrbit();
		else setCruise( false );
		if ( mode === 'walk' ) board();
		const { x, y, z } = position;
		startHeight = y - world.ground( x, z );
		startYaw = yaw % tau;
		startPitch = pitch;
		setMode( 'ascent', 0.8 );
		chase.copy( position );
		phase = 0;

	}

	function manual() {

		if ( ! world || ! [ 'landing', 'landed' ].includes( mode ) ) return;
		lift = mode === 'landed';
		if ( lift ) phase = 0;
		pitch = clamp( pitch, - Math.PI / 2, Math.PI / 2 );
		setMode( 'flight', 0.7 );
		previous.copy( position );

	}

	function touchdown() {

		if ( mode !== 'flight' || ! world?.solid ) return;
		if ( world.natural && world.wet && world.bed( position.x, position.z ) < world.sea( position.x, position.z ) + 1 ) return;
		chase.copy( position );
		startHeight = position.y - world.ground( position.x, position.z );
		startYaw = yaw;
		startPitch = pitch;
		// Put a wet or obstructed approach on the surveyed landing site.
		const { x, z } = position;
		homeSite = world.wet && world.terrain.heightAt( x, z ) < world.sea( x, z ) + 1 || world.outpost.position && Math.hypot( world.outpost.position.x - x, world.outpost.position.z - z ) < 24;
		// Among hills, set down on the flattest ground within easy reach.
		berth = homeSite ? { x: 0, z: 0 } : world.natural && world.terrain.levelNear ? world.terrain.levelNear( x, z, clamp( startHeight * 1.5, 120, 700 ) ) : { x, z };
		phase = 0;
		setMode( 'landing', 0.65 );

	}

	function walk() {

		if ( mode !== 'landed' ) return;
		position.addScaledVector( direction.set( Math.cos( yaw ), 0, Math.sin( yaw ) ), 6.15 * hullScale );
		position.y = world.ground( position.x, position.z );
		pitch = - 0.05;
		setMode( 'walk', 0.85 );

	}

	function board() {

		if ( mode !== 'walk' ) return;
		position.copy( world.ship.group.position );
		yaw = - world.ship.group.rotation.y;
		pitch = - 0.13;
		setMode( 'landed', 1.1 );

	}

	function landedScale() {

		const aspect = Math.max( 0.25, renderer.domElement.width / Math.max( 1, renderer.domElement.height ) );
		const dist = cameraOffset( scratch, aspect ).length();
		const width = 2 * dist * Math.tan( THREE.MathUtils.degToRad( flightFov() * 0.5 ) ) * aspect;
		return Math.log10( Math.max( 0.5, width ) );

	}

	function buildSite() {

		const { planet, terrain, geography, wet, natural, sea, bed } = world;
		const { x, z } = position;
		const biome = terrain?.biomeAt?.( x, z ) ?? 'Rock';
		const underwater = Boolean( wet && ( position.y < sea( x, z ) - 0.1 || bed( x, z ) < sea( x, z ) - 0.5 ) );
		const life = Boolean( planet.life ?? ( planet.surface === 'earth' || planet.surface === 'ocean' ) );
		const siteSeed = ( ( planet.seed >>> 0 ) ^ Math.imul( Math.round( x ), 73856093 ) ^ Math.imul( Math.round( z ), 19349663 ) ) >>> 0;

		if ( underwater || biome === 'Ocean' ) groundSample.set( 0x1a5c78 );
		else if ( biome === 'River' ) groundSample.set( 0x2d6f7a );
		else if ( biome === 'Snow' ) groundSample.set( planet.surface === 'ice' ? 0xc6e5f3 : 0xe4edf7 );
		else if ( biome === 'Volcanic' ) groundSample.set( 0x362c2b );
		else if ( biome === 'Beach' ) groundSample.set( 0xd6b984 );
		else if ( biome === 'Forest' ) groundSample.set( planet.foliage?.shade ?? 0x3b5327 );
		else if ( biome === 'Grassland' ) groundSample.set( planet.foliage?.meadow ?? 0x879346 );
		else groundSample.set( planet.color || 0x8a796b );

		if ( geography && natural && ! underwater ) geography.tint( x, z, groundSample, 0.7 );

		return {
			surface: planet.surface,
			biome,
			life,
			wet: Boolean( wet ),
			underwater,
			makeup: planet.makeup,
			layers: planet.layers,
			carbide: planet.carbide ?? 0,
			air: planet.air,
			temperature: planet.temperature ?? 288,
			seed: siteSeed,
			groundColour: '#' + groundSample.getHexString(),
			foliage: planet.foliage ?? null
		};

	}

	function prepareMicro() {

		if ( ! world || ! world.solid ) return Promise.resolve();
		const key = world.planet.seed + ':' + Math.round( position.x ) + ':' + Math.round( position.z ) + ':' + Number( world.natural );
		if ( micro && microPrepared === key ) return microReady;
		micro ??= createMicro( renderer );
		microPrepared = key;
		const jobs = [ micro.prepare( buildSite() ) ];
		if ( rig && ! rig.compiled && renderer.compileAsync ) {

			const currentRig = rig;
			currentRig.compiled = true;
			currentRig.sparks.visible = currentRig.halo.visible = true;
			jobs.push( Promise.resolve( renderer.compileAsync( currentRig.scene, currentRig.camera ) ).finally( () => {

				if ( ! popActive ) currentRig.sparks.visible = currentRig.halo.visible = false;

			} ) );

		}

		microReady = Promise.all( jobs ).catch( error => console.warn( 'Micro prepare failed', error ) );
		return microReady;

	}

	function restoreRigDefaults() {

		if ( ! rig ) return;
		rig.ship.group.scale.setScalar( hullScale );
		rig.key.position.copy( rigKeyDefault );
		rig.key.color.copy( rigKeyColorDefault );
		rig.key.intensity = 2.6;
		rig.rim.color.copy( rigRimDefault );
		rig.rim.intensity = 3.5;
		rig.fill.intensity = 1.35;
		rig.sparks.visible = false;
		rig.halo.visible = false;
		rig.popPhase.value = 0;
		rig.haloAlpha.value = 0;

	}

	function exitMicro( restoreMode = true ) {

		if ( mode !== 'micro' ) return;
		microTravel = null;
		microReturning = false;
		popActive = false;
		shrinkKey = growKey = shrinkTouch = growTouch = shrinkFromLand = false;
		jumpQueued = false;
		microWheel = 0;
		microVel.set( 0, 0 );
		restoreRigDefaults();
		if ( savedLanded ) {

			position.copy( savedLanded.position );
			yaw = savedLanded.yaw;
			pitch = savedLanded.pitch;
			bank = savedLanded.bank;
			if ( world ) {

				if ( rig.ship.group.parent !== world.scene ) world.scene.add( rig.ship.group );
				rig.ship.group.position.copy( savedLanded.position );
				rig.ship.group.rotation.set( 0, savedLanded.shipRotY, 0, 'YXZ' );
				rig.ship.group.scale.setScalar( hullScale );
				rig.ship.group.visible = true;

			}

			savedLanded = null;

		}

		if ( world ) {

			element( 'flight-world' ).textContent = world.planet.name;
			element( 'flight-radius' ).textContent = world.planet.kind + ' · ' + range( 2 * world.radius ) + ' across · ' + world.planet.gravity.toFixed( 2 ) + ' g';

		}

		element( 'height-label' ).textContent = 'Altitude';
		const speedLabel = element( 'speed-label' );
		if ( speedLabel ) speedLabel.textContent = 'Speed';
		delete hud.dataset.scale;
		delete hud.dataset.regime;
		if ( restoreMode && world ) setMode( 'landed' );

	}

	function shrink( targetS = null, instant = false ) {

		if ( ! world || ! world.solid ) return;
		if ( mode === 'micro' ) {

			if ( targetS !== null && Number.isFinite( targetS ) ) {

				const goal = clamp( targetS, LOWEST, microStartS );
				microReturning = false;
				shrinkFromLand = false;
				if ( instant ) {

					microS = goal;
					micro.setScale( microS );
					microTravel = null;

				} else {

					const span = Math.abs( goal - microS );
					const travelDuration = reduce.matches ? 0.18 : clamp( 0.65 + span * 0.12, 0.75, 2.8 );
					microTravel = { startS: microS, endS: goal, elapsed: 0, duration: travelDuration, returning: false };

				}

			}

			return;

		}

		if ( mode !== 'landed' ) return;
		prepareMicro();
		savedLanded = {
			position: position.clone(),
			yaw, pitch, bank,
			shipRotY: world.ship.group.rotation.y
		};
		microStartS = landedScale();
		const goal = targetS !== null && Number.isFinite( targetS ) ? clamp( targetS, LOWEST, microStartS ) : - 0.35;
		microYaw = yaw;
		microPitch = instant ? - 0.92 : pitch;
		microAutoPitch = ! instant;
		microVel.set( 0, 0 );
		microWheel = 0;
		microReturning = false;

		if ( instant ) {

			microS = goal;
			microChase = 1.45;
			popActive = false;
			popTime = 1;
			microTravel = null;

		} else {

			microS = microStartS;
			microChase = 1.0;
			popActive = true;
			popTime = 0;
			soundtrack.pop?.();
			const span = Math.abs( goal - microS );
			const travelDuration = reduce.matches ? 0.22 : targetS !== null ? clamp( 0.8 + span * 0.12, 0.9, 3.0 ) : 2.1;
			microTravel = { startS: microS, endS: goal, elapsed: 0, duration: travelDuration, returning: false };

		}

		micro.setScale( microS );
		setMode( 'micro' );

	}

	function fullSize( instant = false ) {

		if ( mode !== 'micro' ) return;
		if ( instant ) return exitMicro( true );
		microReturning = true;
		microAutoPitch = false;
		popActive = false;
		rig.sparks.visible = false;
		rig.halo.visible = false;
		shrinkKey = growKey = shrinkTouch = growTouch = shrinkFromLand = false;
		jumpQueued = false;
		microWheel = 0;
		const travelDuration = reduce.matches ? 0.18 : clamp( 1.5 + Math.abs( microStartS - microS ) * 0.02, 1.6, 2.2 );
		microTravel = {
			startS: microS,
			endS: microStartS,
			startYaw: microYaw,
			startPitch: microPitch,
			startChase: microChase,
			elapsed: 0,
			duration: travelDuration,
			returning: true
		};

	}

	function weatherToggle() {

		weather = weather === 'auto' ? 'storm' : weather === 'storm' ? 'clear' : 'auto';
		world.sky.setWeather( weather );
		element( 'flight-weather' ).textContent = 'Weather · ' + weather[ 0 ].toUpperCase() + weather.slice( 1 );

	}

	// The surface shares the orbital clock. One minute on the ground is an
	// hour of the planet's own day, so a slow world keeps its long noon.
	const dayModes = [ 'Auto', 'Fast', 'Paused' ];
	element( 'flight-day' ).onclick = () => {

		dayMode = ( dayMode + 1 ) % dayModes.length;
		element( 'flight-day' ).textContent = 'Day · ' + dayModes[ dayMode ];

	};

	function dayRate( still ) {

		if ( ! world || dayMode === 2 || still && dayMode === 0 ) return 0;
		return dayMode === 1 ? Math.abs( world.spin ) / 48 : 1 / 1440;

	}

	// The guided dive is optional. Manual flight can cross the waterline
	// anywhere with enough room for the hull, using the same climb controls.
	const dive = element( 'submerge' );
	dive.onclick = () => {

		if ( ! world?.wet ) return;
		if ( waterCourse ) {

			waterCourse = null;
			return;

		}

		if ( mode === 'landed' ) manual();
		if ( mode !== 'flight' ) return;
		setCruise( false );
		boosting = false;
		lift = false;
		diveFrom.copy( position );
		const waterline = world.sea( position.x, position.z );
		const surface = depth > 0;
		const column = waterline - world.clearance( position.x, position.z, yaw );
		const local = surface || column > minimumDiveDepth;
		if ( world.natural && ! local ) return;
		// Plan the above-water leg high enough to clear the intervening terrain.
		let peak = Math.max( position.y, 74 );
		if ( ! local ) {

			for ( let step = 1; step <= 48; ++ step ) {

				const u = step / 48;
				peak = Math.max( peak, world.ground( position.x * ( 1 - u ), lerp( position.z, - 520, u ) ) + 74 );

			}

		}

		// The deepest basins take longer than a coastal dive, but the pilot
		// can reach the seabed without holding the dive key for minutes.
		const distance = surface ? depth : Math.max( 0, column + position.y - waterline );
		const duration = local ? Math.max( 4, 2 + 0.1 * Math.sqrt( distance ) ) : 10;
		waterCourse = { elapsed: 0, surface, local, peak, pitch, yaw: yaw % tau, duration };
		velocity.setScalar( 0 );

	};

	function guideDive( dt ) {

		const route = waterCourse;
		route.elapsed += dt;
		const t = Math.min( 1, route.elapsed / route.duration );
		if ( ! route.local ) {

			const move = smoothstep( t, 0.16, 0.59 );
			position.x = diveFrom.x * ( 1 - move );
			position.z = lerp( diveFrom.z, - 520, move );
			yaw = route.yaw * ( 1 - smoothstep( t, 0, 0.48 ) );

		}

		const waterline = world.sea( position.x, position.z );
		const approach = route.local ? diveFrom.y : lerp( diveFrom.y, route.peak, smoothstep( t, 0, 0.16 ) );
		// Sample under the hull, including its wings, as the route settles.
		// Leave enough clearance for the pilot to see and explore the floor.
		const bed = world.clearance( position.x, position.z, yaw );
		const goal = route.surface ? waterline - 10 : bed + clamp( ( waterline - bed ) * 0.3, 42, 105 );
		position.y = lerp( approach, goal, smoothstep( t, route.local ? 0 : 0.58, 1 ) );
		const trim = - 0.09 * ( 1 - smoothstep( t, 0.5, 0.9 ) );
		pitch = lerp( route.pitch, trim, smoothstep( t, 0, 0.45 ) );
		bank = damp( bank, 0, 6, dt );
		hover = 1 - smoothstep( Math.hypot( velocity.x, velocity.z ), 2, 74 );
		velocity.subVectors( position, previous ).divideScalar( Math.max( dt, 0.001 ) );
		if ( t === 1 ) {

			waterCourse = null;
			velocity.setScalar( 0 );

		}

	}

	element( 'orbit' ).onclick = () => cruising ? finish() : orbit();
	burn.onclick = () => {

		if ( mode === 'landed' ) manual();
		setCruise( ! cruise );

	};

	lookButton.onclick = () => setLook( rearView || ! freeLook );
	rearButton.onclick = () => setLook( ! rearView, ! rearView );
	element( 'manual' ).onclick = element( 'takeoff' ).onclick = manual;
	element( 'touchdown' ).onclick = touchdown;
	element( 'board' ).onclick = board;
	if ( jumpButton ) {

		jumpButton.onpointerdown = event => {

			if ( event.button <= 0 ) {

				event.preventDefault();
				jumpQueued = true;

			}

		};

		jumpButton.onclick = () => {

			jumpQueued = true;

		};

	}
	element( 'disembark' ).onclick = walk;
	if ( shrinkButton ) shrinkButton.onclick = () => shrink();
	if ( microFullButton ) microFullButton.onclick = () => fullSize();
	for ( const [ button, down ] of [ [ microDownButton, true ], [ microUpButton, false ] ] ) {

		if ( ! button ) continue;
		button.onpointerdown = event => {

			event.preventDefault();
			try {

				button.setPointerCapture?.( event.pointerId );

			} catch { /* Ignore capture failures on synthetic events. */ }

			if ( down ) {

				microDownPointer = event.pointerId;
				shrinkTouch = true;

			} else {

				microUpPointer = event.pointerId;
				growTouch = true;

			}

		};

		const endHold = event => {

			if ( down ) {

				if ( microDownPointer !== null && event.pointerId !== microDownPointer ) return;
				microDownPointer = null;
				shrinkTouch = false;

			} else {

				if ( microUpPointer !== null && event.pointerId !== microUpPointer ) return;
				microUpPointer = null;
				growTouch = false;

			}

		};

		button.onpointerup = endHold;
		button.onpointercancel = endHold;
		button.onlostpointercapture = endHold;

	}

	element( 'flight-weather' ).onclick = weatherToggle;
	element( 'flight-camera' ).onclick = () => {

		cockpit = ! cockpit;
		rearButton.hidden = cockpit || ! cruising;
		if ( rearView ) setLook( false );
		element( 'flight-camera' ).textContent = cockpit ? 'Chase' : 'Cockpit';
		hud.classList.toggle( 'cockpit', cockpit );
		lookYaw = lookPitch = 0;
		look.identity();
		if ( ! world ) return;
		from.copy( world.camera.quaternion );
		start.copy( world.camera.position );
		transition = 0;
		duration = 0.42;

	};

	window.addEventListener( 'keydown', event => {

		if ( ! world && ! cruising || event.repeat || event.isComposing || event.metaKey || event.ctrlKey || event.altKey ||
			event.target?.isContentEditable || event.target?.closest?.( 'select,input,textarea,[role="textbox"],[role="slider"]' ) ) return;
		if ( document.querySelector( 'dialog[open]' ) ) return;
		if ( event.code === 'KeyT' && ! nozzles.hidden ) nozzles.click();
		if ( event.code === 'KeyO' ) {

			if ( world ) orbit();
			else if ( ! orbitButton.hidden ) orbitButton.click();

		}

		if ( event.code === 'KeyR' && ! rearButton.hidden ) rearButton.click();
		if ( event.code === 'KeyB' && ! dive.hidden ) dive.click();
		if ( event.code === 'KeyC' && ! lookButton.hidden ) lookButton.click();
		if ( event.code === 'Space' && mode !== 'walk' && mode !== 'micro' ) held = true;
		if ( event.code === 'Escape' && ! document.pointerLockElement ) {

			if ( morePanel && ! morePanel.hidden ) {

				event.preventDefault();
				event.stopImmediatePropagation();
				setMoreOpen( false );
				return;

			}

			element( 'orbit' ).click();

		}
		if ( event.code === 'KeyV' && ! element( 'flight-camera' ).hidden ) element( 'flight-camera' ).click();
		if ( event.code === 'KeyL' && mode === 'flight' && world ) touchdown();
		if ( event.code === 'KeyZ' ) {

			if ( mode === 'landed' ) {

				shrinkFromLand = true;
				shrinkKey = true;
				shrink();

			} else if ( mode === 'micro' ) {

				shrinkFromLand = false;
				shrinkKey = true;

			}

		}

		if ( event.code === 'KeyX' && mode === 'micro' ) growKey = true;
		if ( event.code === 'KeyG' && mode === 'micro' ) fullSize();
		if ( event.code === 'KeyE' ) {

			if ( mode === 'landed' ) walk();
			else if ( mode === 'walk' ) board();

		}

		if ( event.code === 'Space' && mode === 'landed' ) {

			event.preventDefault();
			manual();

		}

	}, true );
	window.addEventListener( 'keyup', event => {

		if ( event.code === 'Space' ) held = false;
		if ( event.code === 'KeyZ' ) {

			shrinkKey = false;
			shrinkFromLand = false;

		}

		if ( event.code === 'KeyX' ) growKey = false;

	} );
	window.addEventListener( 'blur', () => {

		clearInput();
		setCruise( false );

	} );
	document.addEventListener( 'visibilitychange', () => {

		if ( document.hidden ) clearInput();

	} );
	document.addEventListener( 'focusin', () => {

		if ( document.querySelector( 'dialog[open]' ) ) clearInput();

	}, true );
	document.addEventListener( 'close', () => {

		clearInput();

	}, true );
	canvas.addEventListener( 'wheel', event => {

		if ( ! world && ! cruising ) return;
		event.preventDefault();
		if ( mode === 'micro' ) {

			const delta = Math.sign( event.deltaY ) * Math.min( 120, Math.abs( event.deltaY ) );
			microWheel = clamp( microWheel + delta * 0.018, - 4, 4 );
			return;

		}

		if ( freeLook && ! cockpit ) {

			zoom = clamp( zoom * Math.exp( event.deltaY * 0.001 ), 0.62, 2.6 );
			return;

		}

		if ( mode === 'flight' ) wheel = clamp( wheel + event.deltaY * 0.012, - 1, 1 );
		else if ( event.deltaY < 0 && mode === 'landed' ) walk();
		else if ( event.deltaY > 0 && mode === 'walk' ) board();
		else if ( event.deltaY > 0 && mode === 'landed' ) orbit();

	}, { passive: false } );

	function steer( dt, input ) {

		const { solid, ground, outpost, sea, terrain } = world;
		const walk = mode === 'walk';
		if ( waterCourse ) {

			if ( input.brake || input.forward || input.strafe || input.lift || input.yaw || input.pitch || input.roll ) waterCourse = null;
			else {

				boosting = false;
				return guideDive( dt );

			}

		}

		yaw += input.yaw;
		pitch = clamp( pitch + input.pitch, - Math.PI / 2, Math.PI / 2 );
		// A manual approach keeps its incoming bearing, even if holding
		// forward takes us through the boundary of the surface frame.
		if ( ! walk && cruise && ! input.pitch && height > 150 ) {

			// Only the cruise autopilot steers into the climb. Manual lift
			// leaves pitch, heading and the pilot's view independent.
			const vertical = Math.PI / 2;
			pitch = damp( pitch, vertical, 2.8 * smoothstep( height, 150, 1800 ), dt );

		}

		const turn = clamp( input.yaw / Math.max( dt, 0.004 ), - 2, 2 );
		bank = damp( bank, walk ? 0 : 0.74 * input.roll + 0.24 * input.strafe + turn * 0.14, 6, dt );
		orientation.set( walk ? 0 : pitch, - yaw, 0 );
		direction.set( input.strafe, 0, - input.forward ).applyEuler( orientation );
		// A level heading holds depth. Strafe is lateral even while banking.
		boosting = Boolean( input.boost );
		const h = position.y - sea( position.x, position.z );
		const atmo = Math.max( 0, ( world.planet.atmosphere ?? 0 ) / 0.58 );
		const atmDensity = atmo * Math.exp( - Math.max( 0, h ) / 9000 ) * ( 1 - smoothstep( h, 95000, 145000 ) );
		const vacuum = ( 54 + 1.38 * height ) * ( input.boost ? 2.4 : 1 );
		// Realistic atmospheric drag slows orbital descent as air thickens.
		// Climbing straight out retains extra rocket authority to clear orbit.
		let air = vacuum;
		if ( ! walk && atmDensity > 1e-7 ) {

			const atmoBase = ( input.boost ? 4400 : 2200 ) / Math.pow( atmDensity, 0.32 );
			const intentLen = Math.hypot( direction.x, direction.y + input.lift, direction.z );
			const climbRate = intentLen > 1e-4 ? ( direction.y + input.lift ) / intentLen : 0;
			const climbFactor = smoothstep( climbRate, 0.2, 0.85 );
			air = Math.min( vacuum, lerp( atmoBase, vacuum, climbFactor * 0.72 ) );

		}
		// Speed up in open water and ease back to manoeuvring speed as
		// either the surface or the seabed comes into range.
		const offshore = smoothstep( Math.min( depth, aboveBed ), 190, 850 );
		const swim = ( input.boost ? 275 : 110 ) * ( 1 + 3 * offshore );
		const limit = walk ? input.boost ? 7.5 : 3.2 : lerp( air, swim, submergence );
		if ( ! walk ) direction.y += input.lift * lerp( 1, 0.78 + 0.22 * offshore, submergence );
		const forwardBurn = smoothstep( Math.max( 0, input.forward ), 0.05, 0.95 );
		hover = ( 1 - smoothstep( height, 65, 1900 ) ) * ( 1 - forwardBurn * ( 1 - Math.max( 0, input.lift ) ) );
		const commanded = direction.lengthSq() > 0;
		direction.clampLength( 0, 1 ).multiplyScalar( limit );
		shipForward.set( 0, 0, - 1 ).applyEuler( orientation );
		const forwardSpeed = velocity.dot( shipForward );
		retroCommand = walk ? 0 : input.brake ? clamp( Math.max( forwardSpeed, speed * 0.4 ) / 35, 0, 1 ) : clamp( - input.forward, 0, 1 );
		mainCommand = walk || input.brake ? 0 : Math.min( 1, Math.max( 0, input.forward ) + Math.abs( input.strafe ) * 0.65 + Math.abs( input.lift ) * 0.75 );
		const fall = velocity.y;
		const dragTone = Math.pow( atmDensity, 0.35 );
		const coastResponse = walk ? 10 : lerp( 10, 1.5 + 5.5 * dragTone, smoothstep( height, 1500, 12000 ) );
		const aerobraking = ! walk && submergence === 0 && atmDensity > 1e-7 && velocity.length() > air * 1.02;
		const response = input.brake ? 19 :
			retroCommand > 0.1 && forwardSpeed > 15 ? 12 :
				! commanded ? coastResponse : 6.5;
		velocity.lerp( direction, 1 - Math.exp( - dt * response ) );
		// Realistic atmospheric aerobraking sheds excess orbital entry velocity
		// as air density rises, preventing the ship from tunneling past the sky.
		if ( aerobraking ) {

			const currentSpeed = velocity.length();
			if ( currentSpeed > air ) {

				const brakeRate = 5.5 + 14 * dragTone;
				const nextSpeed = air + ( currentSpeed - air ) * Math.exp( - dt * brakeRate );
				velocity.multiplyScalar( nextSpeed / currentSpeed );

			}

		}

		// Bound single-frame descent fraction so high-speed dives never skip the atmosphere.
		if ( ! walk && velocity.y < 0 && height > 200 ) {

			const maxDescent = Math.max( 120, height * 0.28 ) / Math.max( dt, 0.001 );
			if ( - velocity.y > maxDescent ) velocity.multiplyScalar( maxDescent / - velocity.y );

		}
		if ( walk ) {

			const wantJump = input.lift > 0 || jumpQueued;
			const jumpNow = wantJump && ! jump && position.y < ground( position.x, position.z ) + 0.08;
			velocity.y = jumpNow ? 4.4 : fall - dt * clamp( world.planet.gravity * 9.81, 1, 60 );
			jump = input.lift > 0;
			jumpQueued = false;

		}

		scratch.copy( position );
		position.addScaledVector( velocity, dt );
		outpost?.resolve( position, walk ? 0.38 : hullScale * 5.5 );
		const { x, z } = position;
		if ( walk && world.wet && terrain.heightAt( x, z ) < sea( x, z ) - 0.82 ) position.copy( scratch );
		if ( walk ) {

			const ship = world.ship.group.position;
			if ( ( x - ship.x ) ** 2 + ( z - ship.z ) ** 2 < 17 * hullScale ** 2 ) position.copy( scratch );

		}

		phase += dt;
		const channel = world.wet && ! walk && terrain.heightAt( x, z ) < sea( x, z ) - 2;
		const bottom = channel ? world.clearance( x, z, yaw ) : ground( position.x, position.z );
		const floor = bottom + ( walk ? 0 : lift && phase < 1.8 ? 4 * hullScale * smoothstep( phase, 0, 1.8 ) : 2.5 * hullScale );
		if ( submergence > 0 && ! walk ) {

			// Read the slope ahead of the wings. Keep tangential velocity on
			// contact and slow only the portion that cannot clear a steep bank.
			const ahead = world.clearance( x + velocity.x * 0.32, z + velocity.z * 0.32, yaw ) + 2.5 * hullScale;
			const ceiling = scratch.y + 92 * dt;
			const guide = Math.min( ahead, sea( x, z ) - 36 );
			if ( guide > position.y ) position.y = Math.max( position.y, Math.min( ceiling, damp( scratch.y, guide, 5, dt ) ) );
			if ( floor > Math.max( ceiling, position.y ) ) {

				let low = 0, high = 1;
				for ( let i = 0; i < 5; i ++ ) {

					const t = ( low + high ) * 0.5;
					const edge = world.clearance( lerp( scratch.x, x, t ), lerp( scratch.z, z, t ), yaw );
					if ( edge + 2.5 * hullScale <= ceiling ) low = t;
					else high = t;

				}

				position.x = lerp( scratch.x, x, low );
				position.z = lerp( scratch.z, z, low );
				position.y = ceiling;
				velocity.x *= low;
				velocity.z *= low;

			}

		}

		if ( position.y <= floor ) {

			position.y = submergence > 0 ? Math.max( position.y, Math.min( floor, scratch.y + 92 * dt ) ) : floor;
			velocity.y = Math.max( 0, velocity.y );

		}

		const diving = input.lift < 0 || input.forward > 0 && pitch < - 1.15;
		if ( ! walk && ! input.lift && diving && ! input.pitch && ( channel || position.y <= floor ) ) {

			// A steep dive levels out as the bow reaches the seabed.
			const ease = channel ? 1 - smoothstep( position.y - floor, 10, 145 ) : 1;
			pitch = damp( pitch, 0, ease * 6, dt );

		}

		if ( ! walk && submergence === 0 && position.y <= floor && diving && solid && ! channel ) touchdown();

	}

	function course( dt ) {

		const { orbit: far, ground, solid } = world;
		if ( mode === 'entry' || mode === 'approach' ) {

			phase = reduce.matches ? 18 : Math.min( 18, phase + dt );
			if ( mode === 'approach' ) phase = Math.min( phase, solid ? 14.3 : 10.2 );
			const progress = solid ? smoothstep( phase, 6.6, 15.1 ) : smoothstep( phase, 6.7, 11.4 );
			pitch = lerp( - Math.PI / 2, - 0.13, progress );
			position.y = ground( 0, 0 ) + altitudeAt( phase, far - ground( 0, 0 ) + 1 );
			if ( mode === 'approach' && phase >= ( solid ? 14.3 : 10.2 ) ) manual();
			else if ( phase >= 18 ) setMode( 'landed' );

		} else if ( mode === 'landing' ) {

			phase += dt;
			const glide = Math.hypot( berth.x - chase.x, berth.z - chase.z );
			const u = smoothstep( phase, 0, clamp( 2 + Math.log1p( Math.max( 0, startHeight ) ) * 0.6 + glide / 130, homeSite ? 10 : 3, 13 ) );
			const move = homeSite ? smoothstep( u, 0.3, 0.78 ) : smoothstep( u, 0, 0.72 );
			position.x = lerp( chase.x, berth.x, move );
			position.z = lerp( chase.z, berth.z, move );
			if ( homeSite ) {

				const peak = Math.max( 125, chase.y );
				const rise = lerp( chase.y, peak, smoothstep( u, 0, 0.34 ) );
				position.y = lerp( rise, ground( 0, 0 ), smoothstep( u, 0.73, 1 ) );

			} else {

				position.y = ground( position.x, position.z ) + Math.expm1( ( 1 - u ) * Math.log1p( startHeight ) );

			}

			pitch = lerp( startPitch, - 0.13, u );
			yaw = homeSite ? startYaw * ( 1 - move ) : startYaw;
			bank *= Math.exp( - dt * 3 );
			if ( u >= 1 ) setMode( 'landed' );

		} else if ( mode === 'ascent' ) {

			phase += dt;
			const u = reduce.matches ? 1 : smoothstep( phase, 0, 10 );
			const drift = startHeight < 0 ? smoothstep( u, 0.35, 1 ) : u;
			position.x = chase.x * ( 1 - drift );
			position.z = chase.z * ( 1 - drift );
			const goal = requested ? orbitalHeight( world.planet, world.radius ) : far;
			const y = lerp( Math.log1p( Math.max( 0, startHeight ) + 5 ), Math.log1p( goal - ground( 0, 0 ) + 5 ), u );
			position.y = ground( position.x, position.z ) + Math.expm1( y ) - 5 + Math.min( 0, startHeight ) * ( 1 - smoothstep( u, 0, 0.29 ) );
			pitch = lerp( startPitch, Math.PI / 2, smoothstep( u, 0.12, 0.6 ) );
			if ( requested ) pitch = lerp( pitch, - Math.acos( world.radius / ( world.radius + goal ) ) - 0.065, smoothstep( u, 0.65, 1 ) );
			yaw = startYaw * ( 1 - u );
			bank *= Math.exp( - dt * 3 );
			if ( u >= 1 ) return false;

		}

		return true;

	}

	function pose( dt ) {

		const { camera, ship, bed } = world;
		if ( mode !== 'flight' ) hover = 1 - smoothstep( height, 40, 490 );
		const walk = mode === 'walk', parked = mode === 'landed' || walk;
		orientation.set( pitch, - yaw, - bank, 'YXZ' );
		facing.setFromEuler( orientation );
		// The chase camera looks over the bow without pitching the ship
		// into the seabed. Reduce lateral roll for an easier horizon.
		const buffet = ! reduce.matches && ! parked && submergence === 0 && heat > 0.08 ? ( heat - 0.08 ) * 0.0045 : 0;
		const tremorPitch = buffet * ( Math.sin( time * 29 ) + 0.6 * Math.sin( time * 47 ) );
		const tremorRoll = buffet * ( Math.cos( time * 33 ) + 0.5 * Math.sin( time * 53 ) );
		const viewPitch = pitch - ( cockpit ? 0 : 0.23 * submergence * Math.cos( pitch ) ) + tremorPitch;
		aim.setFromEuler( orientation.set( viewPitch, - yaw, - bank * ( cockpit ? 1 : 0.42 ) + tremorRoll ) ).multiply( look );
		if ( ! walk ) {

			ship.group.position.copy( position );
			ship.group.rotation.set( parked ? 0 : lerp( pitch * smoothstep( height, 30, 130 ), clamp( pitch, - 0.29, 0.29 ), submergence ), - yaw, - bank * Math.max( submergence, smoothstep( height, 15, 65 ) ), 'YXZ' );

		}

		ship.group.visible = walk || ! cockpit && height < 4000;
		cameraOffset( camera.position, camera.aspect ).applyQuaternion( aim );
		if ( cockpit ) camera.position.set( 0, 2.56, - 3.68 ).multiplyScalar( hullScale ).applyQuaternion( facing );
		if ( walk ) camera.position.set( 0, 1.72 + 0.037 * Math.sin( time * 11 ) * Math.min( 1, speed / 3 ), 0 );
		camera.position.add( position );
		camera.quaternion.copy( aim );
		transition += dt;
		if ( transition < duration ) {

			const t = 1 - smoothstep( transition, 0, duration );
			camera.position.lerp( start, t );
			camera.quaternion.slerp( from, t );

		}

		const { x, z } = camera.position;
		camera.position.y = Math.max( bed( x, z ) + 1.4, camera.position.y );
		// The same lens follows the pilot through the atmosphere and into space.
		camera.fov = flightFov();
		if ( ! reduce.matches ) camera.fov += submergence * 9 * smoothstep( speed, 10, 275 );

	}

	const labels = { landed: 'Touchdown', walk: 'On foot', flight: 'Free flight', ascent: 'Returning to orbit', landing: 'Landing' };
	function display() {

		const { x, z } = position;
		instruments();
		hud.dataset.pitch = pitch.toFixed( 5 );
		if ( world.geography ) {

			world.geography.uvAt( x, z, coordinate );
			hud.dataset.elevation = world.geography.heightAt( x, z ).toFixed( 1 );
			hud.dataset.latitude = ( 180 * coordinate.y - 90 ).toFixed( 5 );
			hud.dataset.longitude = ( 360 * coordinate.x - 180 ).toFixed( 5 );
			if ( world.natural ) {

				const lat = Number( hud.dataset.latitude ), lon = Number( hud.dataset.longitude );
				const label = Math.abs( lat ).toFixed( 3 ) + ( lat < 0 ? '° S' : '° N' ) + ' · ' +
					Math.abs( lon ).toFixed( 3 ) + ( lon < 0 ? '° W' : '° E' );
				if ( element( 'flight-radius' ).textContent !== label ) element( 'flight-radius' ).textContent = label;

			}

		}

		hud.dataset.x = x.toFixed( 2 );
		hud.dataset.z = z.toFixed( 2 );
		hud.dataset.altitude = height.toFixed( 2 );
		hud.dataset.depth = depth.toFixed( 2 );
		hud.dataset.speed = speed.toFixed( 2 );
		hud.dataset.heat = heat.toFixed( 3 );
		hud.dataset.reverse = reverse.toFixed( 3 );
		element( 'flight-status' ).textContent = waterCourse ? waterCourse.surface ? 'Surfacing' : 'Diving' :
			depth > 0 ? 'Submerged · ' + range( aboveBed ) + ' above bed' : submergence > 0 ? 'Waterline' : labels[ mode ];
		element( 'height-label' ).textContent = depth > 0 ? 'Depth' : 'Altitude';
		element( 'flight-alt' ).textContent = range( depth || height );
		dive.textContent = waterCourse ? 'Take control' : depth > 0 ? 'Surface' : 'Dive';
		dive.hidden = ! world.wet || mode !== 'flight' && mode !== 'landed' || height > 1500;
		if ( world.natural && world.wet ) {

			const shore = world.sea( x, z );
			if ( ! waterCourse && depth === 0 && world.clearance( x, z, yaw ) >= shore - minimumDiveDepth ) dive.hidden = true;
			element( 'touchdown' ).hidden = mode !== 'flight' || world.bed( x, z ) < shore + 1;

		}

		element( 'touchdown' ).textContent = submergence > 0 ? 'Return to land' : 'Land';
		element( 'flight-weather' ).hidden = depth > 0 || ! world.planet.atmosphere || ! world.wet && world.planet.surface !== 'cloud';
		element( 'flight-speed' ).textContent = speed < 10 ? speed.toFixed( 1 ) + ' m/s' : range( speed ) + '/s';
		element( 'flight-heat' ).hidden = heat < 0.02;
		element( 'heat-level' ).style.transform = 'scaleX(' + heat + ')';
		const site = world.outpost?.position;
		if ( site && ! element( 'flight-map' ).hidden ) {

			const bearing = Math.atan2( site.x - x, z - site.z ) - yaw;
			element( 'flight-bearing' ).style.transform = 'rotate(' + bearing + 'rad)';
			element( 'flight-distance' ).textContent = range( Math.hypot( site.x - x, site.z - z ) );

		}

		if ( mode === 'walk' ) element( 'board' ).textContent = 'Board ship · ' + range( position.distanceTo( world.ship.group.position ) );

		// Feed the instruments HUD with the current planetary telemetry.
		const obs = world.observe( position, yaw, height );
		const sunLocal = obs.body.localLight.value;
		const sunLon = Math.hypot( sunLocal.x, sunLocal.z ) > 1e-6 ? Math.atan2( - sunLocal.z, sunLocal.x ) : NaN;
		const localTime = formatLocalTime( obs.longitude, sunLon, world.spin );
		const walk = mode === 'walk';
		const offshore = smoothstep( Math.min( depth, aboveBed ), 190, 850 );
		const baseTop = walk ? 3.2 : lerp( 54 + 1.38 * height, 110 * ( 1 + 3 * offshore ), submergence );
		const boostTop = walk ? 7.5 : lerp( ( 54 + 1.38 * height ) * 2.4, 275 * ( 1 + 3 * offshore ), submergence );
		const activeBoost = boosting && ( mode === 'flight' || walk );
		const topSpeed = mode === 'flight' || walk ? ( activeBoost ? boostTop : baseTop ) : Math.max( baseTop, speed );
		const r2 = x * x + z * z;
		const upY = Math.sqrt( Math.max( 0, world.radius * world.radius - r2 ) );
		const invR = 1 / world.radius;
		const sunUp = ( x * world.sun.x + upY * world.sun.y + z * world.sun.z ) * invR;
		const cosN = Math.cos( obs.northYaw );
		const sinN = Math.sin( obs.northYaw );
		const sunEast = cosN * world.sun.x + sinN * world.sun.z;
		const sunNorth = sinN * world.sun.x - cosN * world.sun.z;
		if ( site ) {

			hudOutpostPos.x = site.x;
			hudOutpostPos.y = site.y + 10;
			hudOutpostPos.z = site.z;
			world.camera.updateMatrixWorld();
			hudVp.multiplyMatrices( world.camera.projectionMatrix, world.camera.matrixWorldInverse );

		}

		flightHud.update( {
			mode: waterCourse || depth > 0 || submergence > 0.5 ? 'diving' : mode,
			space: false,
			hasGround: world.solid && !! world.terrain,
			worldKey: world,
			worldName: world.planet.name,
			altitude: height,
			depth,
			overWater: world.wet && world.bed( x, z ) < world.sea( x, z ),
			solid: world.solid,
			localTime,
			speed,
			topSpeed,
			boost: activeBoost,
			heat,
			time,
			x,
			z,
			northYaw: obs.northYaw,
			bearing: obs.bearing,
			planetRadius: world.radius,
			sunUp,
			sunEast,
			sunNorth,
			sampler: hudSampler,
			outpost: site ? hudOutpostPos : null,
			outpostDistance: site ? Math.hypot( site.x - x, site.z - z ) : 0,
			viewProj: site ? hudVp.elements : null,
			canCamera: ! element( 'flight-camera' ).hidden,
			canFreeLook: ! lookButton.hidden,
			canLand: ! element( 'touchdown' ).hidden,
			canDive: ! dive.hidden,
			canShrink: ! shrinkButton?.hidden,
			canNavChart: mode !== 'ascent'
		} );

	}

	function startSpace( camera ) {

		if ( cruising ) return;
		if ( ! world ) {

			exposure = renderer.toneMappingExposure;
			shadows = renderer.shadowMap.enabled;
			rig = spare ?? createRig();
			spare = null;
			facing.copy( camera.quaternion );
			resetView();
			cockpit = false;
			element( 'flight-camera' ).textContent = 'Cockpit';

		} else {

			world.align();
			facing.premultiply( world.inverseNorth );
			world.dispose();
			world = null;
			renderer.shadowMap.enabled = shadows;
			renderer.toneMappingExposure = exposure;

		}

		mode = 'flight';
		boosting = false;
		hudSampler = null;
		nozzles.hidden = false;
		orbitButton.hidden = true;
		dive.hidden = true;
		hud.dataset.depth = '0';
		cruising = true;
		rearButton.hidden = cockpit;
		lastEye.copy( camera.position );
		hud.hidden = false;
		flightHud.show( true );
		document.body.classList.add( 'piloting' );
		hud.dataset.mode = 'space';
		hud.classList.toggle( 'cockpit', cockpit );
		for ( const key of [ 'takeoff', 'disembark', 'board', 'walk-jump', 'manual', 'touchdown', 'flight-weather', 'flight-day', 'flight-elements', 'flight-map', 'flight-heat', 'shrink', 'micro-down', 'micro-up', 'micro-full' ] ) {

			const node = element( key );
			if ( node ) node.hidden = true;

		}

		for ( const key of [ 'flight-lift', 'flight-camera', 'orbit', 'cruise', 'flight-look' ] ) element( key ).hidden = false;
		element( 'height-label' ).textContent = 'Distance';
		const speedLabel = element( 'speed-label' );
		if ( speedLabel ) speedLabel.textContent = 'Speed';
		element( 'orbit' ).textContent = 'Exit flight';
		element( 'orbit' ).setAttribute( 'aria-keyshortcuts', 'Escape' );
		element( 'pilot-hint' ).textContent = matchMedia( '(pointer: coarse)' ).matches ?
			'Drag left to fly · Drag right to look · Tap a destination' : 'W/S forward or reverse · A/D strafe · Drag to steer · Space/X climb or dive · Shift boost · F brake';
		pilot.update( 0, mode );
		heat = hover = reverse = retroThrottle = 0;
		shipFlow.set( 0, 0, - 1 );
		setMoreOpen( false );
		syncFlightBar();

	}

	// Store the orbital plane in inertial coordinates. Free look moves the
	// pilot's head without changing the trajectory or the artificial horizon.
	const orbitButton = document.createElement( 'button' );
	orbitButton.id = 'flight-low-orbit';
	orbitButton.type = 'button';
	orbitButton.setAttribute( 'aria-keyshortcuts', 'O' );
	orbitButton.title = 'Enter or release a circular orbit (O)';
	orbitButton.hidden = true;
	( actionsRow || burn.parentNode ).insertBefore( orbitButton, element( 'submerge' ) || burn );
	const plane = new THREE.Vector3(), tangent = new THREE.Vector3(), zenith = new THREE.Vector3();
	const frame = new THREE.Matrix4();
	const orbitStart = new THREE.Quaternion();
	let circular = null, requested = false, instantOrbit = false;

	function leaveOrbit() {

		circular = null;
		requested = false;
		orbitButton.textContent = 'Low orbit';
		orbitButton.setAttribute( 'aria-pressed', 'false' );

	}

	function lowOrbit( immediate = false ) {

		if ( ! cruising ) return;
		if ( requested ) leaveOrbit();
		else requestOrbit( immediate );

	}

	function requestOrbit( immediate = false ) {

		instantOrbit = immediate;

		requested = true;
		orbitButton.textContent = 'Release orbit';
		orbitButton.setAttribute( 'aria-pressed', 'true' );
		setCruise( false );
		held = false;
		wheel = 0;

	}

	leaveOrbit();
	orbitButton.onclick = () => lowOrbit();

	function captureOrbit( body ) {

		// At Earth's mean radius this gives 450 km altitude and 7.64 km/s.
		// Use the JPL DE440 Earth GM and masses in Earth units.
		const radius = body.planet.radius * 6371000;
		const height = orbitalHeight( body.planet, radius );
		const speed = Math.sqrt( 3.98600435507e14 * body.planet.mass / ( radius + height ) );
		const end = body.worldSize * ( 1 + height / radius );
		const start = radial.length();
		const duration = instantOrbit || reduce.matches ? 0 : clamp( 1 + Math.abs( Math.log( start / end ) ) * 1.6, 1.6, 8 );
		zenith.copy( radial ).normalize();
		tangent.set( 0, 0, - 1 ).applyQuaternion( facing ).projectOnPlane( zenith );
		if ( tangent.lengthSq() < 0.001 ) tangent.set( 0, 1, 0 ).applyQuaternion( facing ).projectOnPlane( zenith );
		plane.crossVectors( zenith, tangent ).normalize();
		orbitStart.copy( facing );
		circular = { body, start, end, speed, omega: speed / ( radius + height ), duration, elapsed: 0 };

	}

	function advanceOrbit( step, camera, target ) {

		const path = circular;
		path.elapsed += step;
		const t = path.duration === 0 ? 1 : smoothstep( path.elapsed, 0, path.duration );
		const distance = path.start * ( path.end / path.start ) ** t;
		zenith.applyAxisAngle( plane, path.omega * step * t ).normalize();
		tangent.crossVectors( plane, zenith );
		// Track just below the limb. The horizon dips by acos(R / r).
		const dip = Math.acos( clamp( path.body.worldSize / distance, 0, 1 ) ) + 0.065;
		direction.copy( tangent ).multiplyScalar( Math.cos( dip ) ).addScaledVector( zenith, - Math.sin( dip ) );
		frame.lookAt( axis.setScalar( 0 ), direction, zenith );
		facing.slerpQuaternions( orbitStart, aim.setFromRotationMatrix( frame ), t );
		camera.quaternion.copy( facing ).multiply( look );
		camera.position.copy( target ).addScaledVector( zenith, distance );
		throttle = 1 - t;
		return distance;

	}

	// Limit manual travel by the nearest surface, even on an untargeted
	// flyby. The normalised step is bounded before applying the exponential.
	function nearby( camera, system, distance ) {

		if ( ! system ) return distance;
		scratch.subVectors( camera.position, system.center.value );
		for ( const body of system.bodies ) {

			axis.copy( scratch ).addScaledVector( body.mesh.position, - system.au );
			distance = Math.min( distance, Math.max( body.worldSize * 0.02, axis.length() - body.worldSize ) );
			for ( const moon of body.moons ) {

				const size = moon.size * body.worldSize;
				const range = forward.copy( scratch ).addScaledVector( moon.mesh.position, - system.au ).length();
				distance = Math.min( distance, Math.max( size * 0.02, range - size ) );

			}

		}

		return distance;

	}

	function navigate( dt, camera, target, next, min, max, system ) {

		const step = Math.min( dt, 0.1 );
		const input = readInput( step );
		boosting = Boolean( input.boost );
		if ( next ) {

			shift.subVectors( next, target );
			camera.position.add( shift );
			lastEye.add( shift );
			target.copy( next );

		}

		radial.subVectors( camera.position, target );
		const body = system?.bodies[ system.selected ];
		if ( requested ) {

			if ( ! body || system.moon >= 0 || radial.lengthSq() === 0 || input.lift || input.forward || input.strafe || input.roll || input.brake ||
				input.pitch || input.yaw || circular && circular.body !== body ) {

				leaveOrbit();

			} else {

				if ( ! circular ) captureOrbit( body );
				return advanceOrbit( step, camera, target );

			}

		}

		facing.multiply( delta.setFromEuler( orientation.set( input.pitch, - input.yaw, - input.roll * step ) ) ).normalize();
		if ( cruise && ! input.pitch && ! input.yaw && radial.lengthSq() > 0 ) {

			forward.set( 0, 0, - 1 ).applyQuaternion( facing );
			direction.copy( radial ).normalize();
			axis.crossVectors( forward, direction );
			const angle = Math.atan2( axis.length(), forward.dot( direction ) );
			if ( axis.lengthSq() < 1e-10 ) axis.set( 1, 0, 0 ).applyQuaternion( facing );
			facing.premultiply( delta.setFromAxisAngle( axis.normalize(), Math.min( angle, step * 2.8 ) ) ).normalize();

		}

		camera.quaternion.copy( facing ).multiply( look );
		// Releasing a circular orbit must preserve the close-in view. An
		// inward step is passed to the swept contact test in the host.
		const distance = Math.max( Number.EPSILON, min, radial.length() );
		const rate = step * ( input.boost ? 2.65 : 1.1 ) * nearby( camera, system, distance ) / distance;
		const outward = input.lift;
		direction.set( input.strafe, 0, - input.forward ).applyQuaternion( facing );
		radial.multiplyScalar( Math.exp( rate * outward ) ).addScaledVector( direction, distance * rate ).clampLength( min, max );
		camera.position.copy( target ).add( radial );
		retroThrottle = input.brake ? 0.7 : Math.max( 0, - input.forward );
		throttle = input.brake ? 0 : Math.min( 1, Math.abs( outward ) + Math.max( 0, input.forward ) + Math.abs( input.strafe ) * 0.8 );
		const range = radial.length();
		if ( range >= max * 0.999999 && outward > 0 ) {

			setCruise( false );
			throttle = 0;

		}

		return range;

	}

	function turnTo( camera, heading ) {

		facing.slerpQuaternions( heading.start, heading.goal, heading.turn );
		// Let the chase camera trail the yaw slightly, catching up
		// before ignition. A previous free look unwinds with the turn.
		const { turn, view, goal, angle } = heading;
		const lag = cockpit ? 0 : Math.min( 0.8, 0.55 / angle ) * turn * ( 1 - turn );
		camera.quaternion.slerpQuaternions( view, goal, turn - lag );
		look.copy( facing ).invert().multiply( camera.quaternion );

	}

	function renderSpace( dt, camera, target, scale, body, title, scaleName, warp, travelling, metresPerUnit, eta, system, heading ) {

		const turning = heading && heading.turn < 1;
		if ( travelling ) {

			if ( requested ) leaveOrbit();
			if ( ! turning ) {

				facing.copy( camera.quaternion );
				if ( heading ) look.identity();
				else camera.quaternion.multiply( look );

			}

			throttle = turning ? 0 : 1;

		}

		const distance = camera.position.distanceTo( target );
		const factor = metresPerUnit ?? ( 1000 * lightYear / scale );
		const moon = body?.moons[ system?.moon ];
		const radius = body ? body.worldSize * ( moon ? moon.size : 1 ) : 0;
		const local = radius > 0 && ! travelling;
		height = Math.max( 0, distance - ( local ? radius : 0 ) ) * factor;
		motion.subVectors( camera.position, lastEye );
		// At cosmic distances a single rounding step can span several AU.
		const displacement = motion.length();
		speed = dt && displacement > distance * Number.EPSILON * 8 ? displacement * factor / dt : 0;
		if ( speed < 0.01 ) speed = 0;
		lastEye.copy( camera.position );
		const remaining = circular ? Math.max( 0, circular.duration - circular.elapsed ) : eta;
		const settled = circular && remaining === 0;
		if ( settled ) speed = circular.speed;
		const countdown = remaining > 0 ? 'ETA ' + remaining.toFixed( 1 ) + ' s' : '';
		nav.title = moon ? moon.mesh.name : body ? body.planet.name : title;
		nav.label = local ? 'ALTITUDE' : 'RANGE';
		nav.up.subVectors( camera.position, target ).normalize();
		nav.detail = countdown || ( settled ? 'PERIOD ' + ( tau / circular.omega / 60 ).toFixed( 1 ) + ' min' : travelling ? 'IN TRANSIT' : 'FREE FLIGHT' );
		motion.normalize().applyQuaternion( delta.copy( camera.quaternion ).invert() );
		reverse = damp( reverse, settled || turning || travelling ? 0 : retroThrottle, 7, dt );
		thrust = damp( thrust, settled || turning ? 0 : ( retroThrottle > 0.1 ? 0.06 : 0.11 + 0.89 * throttle ), 4.5, dt );
		shipFlow.set( 0, 0, - 1 );
		const cruiseTrail = ! travelling && ! circular ? smoothstep( speed, 3e6, 3e8 ) * throttle * 0.4 : 0;
		effects( dt, Math.max( warp, cruiseTrail ) );
		drawRig( dt, true, camera.aspect );
		stage.end();
		instruments();
		orbitButton.hidden = ! local || !! moon;
		hud.dataset.radialFacing = forward.set( 0, 0, - 1 ).applyQuaternion( facing ).dot( nav.up ).toFixed( 4 );
		hud.dataset.altitude = height.toFixed( 2 );
		hud.dataset.speed = speed.toFixed( 2 );
		hud.dataset.heat = '0';
		hud.dataset.reverse = reverse.toFixed( 3 );
		const viewWidth = 2 * Math.max( distance * factor, 1 ) * Math.tan( THREE.MathUtils.degToRad( camera.fov * 0.5 ) ) * Math.max( 0.25, camera.aspect );
		lastViewScale = Math.log10( Math.max( 1, viewWidth ) );
		element( 'height-label' ).textContent = local ? 'Altitude' : 'Range';
		const speedLabel = element( 'speed-label' );
		if ( speedLabel ) speedLabel.textContent = 'Speed';
		element( 'flight-alt' ).textContent = distanceLabel( height );
		element( 'flight-speed' ).textContent = settled ? ( speed / 1000 ).toFixed( 2 ) + ' km/s' : distanceLabel( speed ) + '/s';
		element( 'flight-status' ).textContent = circular ? settled ? 'Circular orbit' : 'Entering orbit' : turning ? 'Aligning' : travelling ? 'In transit' : 'Space flight';
		element( 'flight-world' ).textContent = nav.title;
		element( 'flight-radius' ).textContent = countdown || ( settled ? 'Orbital period ' + ( tau / circular.omega / 60 ).toFixed( 1 ) + ' min' : scaleName );
		flightHud.update( {
			mode: 'space',
			space: true,
			hasGround: false,
			worldName: nav.title,
			altitude: height,
			depth: 0,
			altitudeLabel: local ? 'Altitude' : 'Range',
			status: element( 'flight-status' ).textContent,
			detail: element( 'flight-radius' ).textContent,
			speed,
			thrustShare: circular ? ( settled ? 0 : throttle ) : travelling ? ( turning ? 0 : 1 ) : throttle,
			boost: boosting && ! circular && ! travelling,
			heat: 0,
			time,
			outpost: null,
			canCamera: true,
			canFreeLook: true,
			canLand: false,
			canDive: false,
			canShrink: false,
			canNavChart: true
		} );

	}

	function stepMicro( dt ) {

		const step = Math.min( 0.1, dt );
		const input = pilot.update( step, 'walk' );
		const manualOverride = growKey || growTouch || shrinkTouch || Math.abs( microWheel ) > 0.02 || ( shrinkKey && ! shrinkFromLand );
		if ( manualOverride && ! microReturning ) microTravel = null;
		if ( input.yaw || input.pitch ) microAutoPitch = false;

		// Pop on Shrink: 0.08 s squash, overshoot spring, bright rim flash and
		// spark ring; reduced motion settles smoothly without bounce.
		if ( popActive ) {

			popTime += step;
			const popEnd = reduce.matches ? 0.22 : 0.65;
			if ( popTime >= popEnd ) {

				popActive = false;
				microChase = 1.45;
				rig.sparks.visible = false;
				rig.halo.visible = false;
				rig.popPhase.value = 0;
				rig.haloAlpha.value = 0;

			} else if ( reduce.matches ) {

				microChase = lerp( 1.0, 1.45, smoothstep( popTime, 0, popEnd ) );

			} else {

				microChase = lerp( 1.0, 1.45, smoothstep( popTime, 0.06, 0.36 ) );

			}

		}

		if ( microTravel ) {

			microTravel.elapsed += step;
			const u = microTravel.duration > 0 ? smoothstep( microTravel.elapsed, 0, microTravel.duration ) : 1;
			microS = lerp( microTravel.startS, microTravel.endS, u );
			if ( microTravel.returning && savedLanded ) {

				microYaw = lerp( microTravel.startYaw, savedLanded.yaw, u );
				microPitch = lerp( microTravel.startPitch, savedLanded.pitch, u );
				microChase = lerp( microTravel.startChase, 1.0, u );
				position.lerp( savedLanded.position, u );

			}

			if ( u >= 1 ) {

				const doneReturning = microTravel.returning;
				microTravel = null;
				shrinkFromLand = false;
				if ( doneReturning ) {

					exitMicro( true );
					return false;

				}

			}

		} else {

			// Hold Z / ▼ to shrink (~1 decade per 2.5 s), X / ▲ to grow, wheel to scale.
			const dir = ( growKey || growTouch ? 1 : 0 ) - ( shrinkKey || shrinkTouch ? 1 : 0 );
			const baseRate = microS > 0.5 ? 0.65 : 0.4;
			const rate = baseRate * ( input.boost ? 2.5 : 1 );
			const deltaS = ( dir * rate + microWheel ) * step;
			microWheel *= Math.exp( - 8 * step );
			if ( Math.abs( microWheel ) < 0.001 ) microWheel = 0;
			if ( deltaS !== 0 ) {

				microS = clamp( microS + deltaS, LOWEST, microStartS );
				if ( microS >= microStartS - 0.002 && deltaS > 0 ) {

					exitMicro( true );
					return false;

				}

			}

		}

		// Ground layers look down onto the surface slab; molecular, atomic and
		// subatomic layers open up to full 3D look around the origin.
		const free3D = smoothstep( - microS, 8.3, 9.2 );
		const maxPitch = lerp( - 0.3, Math.PI / 2 - 0.05, free3D );
		if ( ! microReturning ) {

			microYaw += input.yaw;
			if ( microAutoPitch ) {

				const progress = smoothstep( microStartS - microS, 0, 1.8 );
				const goalPitch = lerp( savedLanded?.pitch ?? - 0.13, - 0.92, progress );
				microPitch = reduce.matches ? goalPitch : damp( microPitch, goalPitch, 6, step );

			} else {

				microPitch = clamp( microPitch + input.pitch, - Math.PI / 2 + 0.04, maxPitch );

			}

		}

		// WASD drifts in view widths per second so movement feels steady at every scale.
		const driftLimit = input.boost ? 1.8 : 0.75;
		orientation.set( 0, - microYaw, 0, 'YXZ' );
		direction.set( input.strafe, 0, - input.forward ).applyEuler( orientation );
		const accel = direction.lengthSq() > 0 ? 8 : 10;
		microVel.x = damp( microVel.x, direction.x * driftLimit, accel, step );
		microVel.y = damp( microVel.y, direction.z * driftLimit, accel, step );
		microDrift.x = microVel.x * step;
		microDrift.z = microVel.y * step;

		if ( ! micro.opaque && ! microReturning && ( microDrift.x !== 0 || microDrift.z !== 0 ) ) {

			const spanMetres = Math.pow( 10, microS );
			position.x += microDrift.x * spanMetres;
			position.z += microDrift.z * spanMetres;
			position.y = world.ground( position.x, position.z );

		}

		micro.setScale( microS );
		return true;

	}

	function poseMicro( aspect ) {

		const halfFov = THREE.MathUtils.degToRad( flightFov() * 0.5 );
		const viewDistance = 1 / ( 2 * Math.tan( halfFov ) * aspect );
		const ratio = Math.pow( 10, microS - microStartS );
		const blend = smoothstep( microStartS - microS, 0.1, 1.3 );
		cameraOffset( world.camera.position, aspect ).multiplyScalar( ratio ).applyQuaternion( aim );
		const distMetres = viewDistance * Math.pow( 10, microS );
		direction.set( 0, 0, distMetres ).applyQuaternion( aim );
		world.camera.position.lerp( direction, blend ).add( position );
		const floor = world.bed( world.camera.position.x, world.camera.position.z ) + Math.max( 0.03, 0.12 * distMetres );
		if ( world.camera.position.y < floor ) world.camera.position.y = floor;
		world.camera.quaternion.copy( aim );
		world.camera.fov = flightFov();

	}

	function drawMicroRig( dt, aspect, col ) {

		const { scene, camera, ship, jets, key, rim, fill, sparks, halo, popPhase, haloAlpha } = rig;
		if ( ship.group.parent !== scene ) scene.add( ship.group );
		ship.group.visible = true;
		ship.group.position.setScalar( 0 );

		let sx = hullScale, sy = hullScale, sz = hullScale;
		let flash = 0;
		if ( popActive && ! reduce.matches ) {

			if ( popTime < 0.08 ) {

				const q = smoothstep( popTime, 0, 0.08 );
				sy = hullScale * lerp( 1, 0.56, q );
				sx = sz = hullScale * lerp( 1, 1.24, q );

			} else {

				const u = popTime - 0.08;
				const pulse = 1 + 0.26 * Math.exp( - 8.5 * u ) * Math.sin( 21 * u + 0.4 );
				const stretch = Math.exp( - 11 * u ) * Math.cos( 23 * u );
				sy = hullScale * pulse * ( 1 + 0.34 * stretch );
				sx = sz = hullScale * pulse * ( 1 - 0.14 * stretch );
				flash = Math.exp( - 10 * u );
				const sparkT = clamp( u / 0.52, 0, 1 );
				sparks.visible = sparkT > 0 && sparkT < 1;
				popPhase.value = sparkT;
				const haloT = clamp( u / 0.32, 0, 1 );
				halo.visible = haloT > 0 && haloT < 1;
				halo.scale.setScalar( hullScale * lerp( 5, 22, 1 - ( 1 - haloT ) ** 2.2 ) );
				haloAlpha.value = ( 1 - haloT ) * ( 1 - haloT ) * 3.2;

			}

		} else {

			sparks.visible = false;
			halo.visible = false;

		}

		ship.group.scale.set( sx, sy, sz );
		const depthFactor = smoothstep( microStartS - microS, 0.25, 1.8 );
		const noseTilt = lerp( 0, clamp( microPitch * 0.38, - 0.42, 0.32 ), depthFactor );
		const driftRight = microVel.x * Math.cos( microYaw ) + microVel.y * Math.sin( microYaw );
		const driftRoll = clamp( driftRight * 0.24, - 0.32, 0.32 ) * depthFactor;
		ship.group.rotation.set( noseTilt, - microYaw, - driftRoll, 'YXZ' );

		const retract = microStartS - microS > 0.25 && ! ( microReturning && microStartS - microS < 0.7 );
		const driftPower = Math.min( 1, Math.hypot( microVel.x, microVel.y ) );
		ship.update( dt, {
			time,
			thrust: retract ? 0.14 + 0.45 * driftPower : 0,
			heat: 0,
			landed: ! retract,
			gear: ! retract,
			hover: retract ? 0.35 : 0
		} );
		jets.update( dt, { time, altitude: 0, power: 0, engineAngle: ship.engineAngle, thrust: 0, heat: 0, landed: true, submergence: 0, wet: false } );

		const dark = Math.max( col.grey, col.labels );
		key.position.copy( world.sun ).multiplyScalar( 10 ).lerp( rigKeyDefault, dark * 0.65 );
		key.color.copy( world.sunColour ).lerp( rigKeyColorDefault, dark * 0.85 );
		key.intensity = lerp( 2.3, 2.8, dark );
		rim.color.copy( rigRimDefault ).lerp( popFlashColor, flash );
		rim.intensity = 3.5 + dark * 2.2 + flash * 19;
		fill.intensity = lerp( 1.2, 1.45, dark );

		camera.aspect = aspect;
		camera.fov = flightFov();
		camera.updateProjectionMatrix();
		camera.quaternion.copy( aim );
		cameraOffset( camera.position, aspect ).multiplyScalar( microChase ).applyQuaternion( aim );

		const clear = renderer.autoClear;
		renderer.autoClear = false;
		try {

			renderer.clearDepth();
			renderer.render( scene, camera );

		} finally {

			renderer.autoClear = clear;

		}

	}

	function microSubjectLabel() {

		const plan = micro?.plan;
		const step = micro?.step;
		const atom = micro?.atom;
		const target = micro?.target;
		const id = step?.id;
		const matInfo = plan?.material ? materials?.[ plan.material ] : null;
		const matName = matInfo?.name || ( plan?.material ? plan.material[ 0 ].toUpperCase() + plan.material.slice( 1 ) : '' );
		if ( id === 'atom' ) return atom?.name ? atom.name + ' atom' : step?.label || 'Atom';
		if ( id === 'electron-cloud' ) return atom?.name ? atom.name + ' electron cloud' : step?.label || 'Electron cloud';
		if ( id === 'nucleus' ) return atom?.name && atom?.A ? atom.name + '-' + atom.A + ' nucleus' : step?.label || 'Nucleus';
		if ( id === 'nucleon' ) return target?.name || step?.label || 'Proton';
		if ( id === 'quark' ) return step?.label || 'Quark';
		if ( id === 'unexplored' ) return step?.label || 'Quantum foam';
		if ( id === 'planck' ) return step?.label || 'Planck length';
		if ( id === 'molecule' ) return step?.name || matName || step?.label || 'Molecules';
		return step?.label || matName || world.planet.name;

	}

	function displayMicro( col ) {

		const viewMetres = Math.pow( 10, microS );
		const viewFmt = formatLength( viewMetres );
		const shipLength = 12.9 * hullScale * Math.pow( 10, microS - microStartS ) / Math.max( 1, microChase );
		const shipFmt = formatLength( shipLength );

		hud.dataset.scale = microS.toFixed( 3 );
		hud.dataset.regime = col.regime;
		element( 'flight-status' ).textContent = col.label;
		const subject = microSubjectLabel();
		element( 'flight-world' ).textContent = subject;

		const plan = micro?.plan;
		const molStep = plan?.steps?.find( s => s.id === 'molecule' );
		const detailParts = [ world.planet.name ];
		if ( molStep?.formula && microS <= - 6 && microS >= - 10.5 ) detailParts.push( molStep.formula );
		else if ( plan?.material && microS > - 11.5 ) {

			const matName = materials?.[ plan.material ]?.name || plan.material;
			if ( matName && matName !== subject ) detailParts.push( matName );

		}

		if ( viewFmt.alt ) detailParts.push( viewFmt.alt );
		element( 'flight-radius' ).textContent = detailParts.join( ' · ' );
		element( 'height-label' ).textContent = 'Ship';
		element( 'flight-alt' ).textContent = shipFmt.text;
		const speedLabel = element( 'speed-label' );
		if ( speedLabel ) speedLabel.textContent = 'View';
		element( 'flight-speed' ).textContent = viewFmt.text;
		element( 'flight-heat' ).hidden = true;
		flightHud.update( {
			mode: 'micro',
			space: false,
			hasGround: false,
			hideAltitudeTape: true,
			worldName: subject,
			subline: col.label + ' · ' + element( 'flight-radius' ).textContent,
			speedText: viewFmt.text,
			speedLabel: 'View',
			thrustShare: 0,
			boost: false,
			heat: 0,
			time,
			outpost: null,
			canCamera: false,
			canFreeLook: false,
			canLand: false,
			canDive: false,
			canShrink: false,
			canNavChart: false
		} );

	}

	function update( dt, warp, camera ) {

		time += dt;
		if ( ! world ) {

			if ( ! cruising ) effects( dt, warp );
			return false;

		}

		if ( mode === 'micro' ) {

			if ( stepMicro( dt ) ) {

				const col = colourAt( microS );
				const aspect = Math.max( 0.25, renderer.domElement.width / Math.max( 1, renderer.domElement.height ) );
				orientation.set( microPitch, - microYaw, 0, 'YXZ' );
				aim.setFromEuler( orientation );
				microFrame.s = microS;
				microFrame.dt = dt;
				microFrame.time = time;
				microFrame.fov = flightFov();
				microFrame.yaw = microYaw;
				microFrame.pitch = microPitch;

				if ( micro.opaque ) {

					microUp.copy( world.syncSun( position ) );
					microFrame.sun = world.sun;
					microFrame.sunColour = world.sunColour;
					renderer.toneMappingExposure = 1;
					micro.draw( renderer, microFrame );

				} else {

					// The ground is still in view: light and frame it exactly as the
					// landed view does, so pressing Shrink changes no brightness.
					poseMicro( aspect );
					const clear = renderer.autoClear;
					renderer.toneMappingExposure = lerp( 2.6, 1, world.skylight );
					const gain = exposure / renderer.toneMappingExposure;
					world.orbitGain.value = gain / world.brightness;
					stage.begin();
					world.background( renderOrbit, dt, gain );
					renderer.autoClear = false;
					renderer.clearDepth();
					craft.speed = 0;
					craft.dt = dt;
					craft.cockpit = false;
					craft.walking = false;
					const microNear = Math.max( 0.015, Math.min( 0.065, Math.pow( 10, microS ) * 0.025 ) );
					world.draw( renderer, time, 0, dt, 0, 0, 0, shipFlow, true, false, 0, true, craft, 0, microNear );
					stage.end( 0 );
					renderer.autoClear = clear;
					renderer.toneMappingExposure = 1;
					microUp.copy( world.syncSun( position ) );
					microFrame.sun = world.sun;
					microFrame.sunColour = world.sunColour;
					micro.draw( renderer, microFrame );

				}

				drawMicroRig( dt, aspect, col );
				lastViewScale = microS;
				const quietHeight = height + Math.max( 0, - microS ) * 2500;
				const audioState = {
					time, speed: 0, heat: 0, thrust: 0, warp: 0, mode: 'landed', submergence: 0,
					viewX: 0, viewY: 0, viewZ: 0, altitude: quietHeight, storm: weather === 'storm',
					wet: world?.wet, atmosphere: world?.planet.atmosphere
				};
				soundtrack.flight( audioState );
				drive.update( dt, audioState );
				displayMicro( col );
				return true;

			}

		}

		const input = mode === 'walk' || mode === 'flight' || mode === 'landed' || mode === 'landing' ? readInput( dt ) : pilot.update( dt, mode );
		if ( mode === 'landing' && ( input.forward || input.strafe || input.lift || input.roll || input.brake || input.yaw || input.pitch ) ) {

			manual();

		}
		if ( mode === 'flight' || mode === 'walk' ) steer( Math.min( 0.1, dt ), input );
		else if ( ! course( dt ) ) {

			// Complete the last pose even when reduced motion skips the
			// ascent. Only an explicit exit in space disposes the ship.
			transition = duration;
			pose( dt );
			startSpace( camera );
			return false;

		}

		const { x, y, z } = position;
		height = Math.max( 0, y - world.ground( x, z ) );
		motion.subVectors( position, previous );
		speed = dt ? motion.length() / dt : 0;
		if ( speed < 0.01 ) speed = 0;
		previous.copy( position );

		// Illustrative stagnation heating. Use air speed, not the animation
		// timer. There is no heating in a vacuum or at stationary hover.
		const h = y - world.sea( x, z );
		const bed = world.wet ? world.bed( x, z ) : 0;
		const afloat = world.wet && bed < world.sea( x, z );
		aboveBed = afloat ? Math.max( 0, y - bed ) : 0;
		submergence = afloat ? smoothstep( - h, 0, 36 ) : 0;
		depth = afloat ? Math.max( 0, - h - 18 ) : 0;
		const density = world.planet.atmosphere / 0.58 * Math.exp( - Math.max( 0, h ) / 8200 ) * ( 1 - smoothstep( h, 90000, 135000 ) );
		const flux = Math.sqrt( density ) * ( Math.min( speed, 40000 ) / 5700 ) ** 3;
		heat = damp( heat, 1 - Math.exp( - flux ), flux > heat ? 4 : 1.2, dt );
		const landed = mode === 'landed' || mode === 'walk';
		const targetReverse = mode === 'flight' && retroCommand > 0.01 ? ( 0.35 + 0.65 * retroCommand ) * ( input.boost ? 1 : 0.85 ) : 0;
		reverse = damp( reverse, targetReverse, 11, dt );
		const targetThrust = landed ? 0 :
			mode === 'flight' && ( retroCommand > 0.1 || input.brake ) ? 0.08 * ( 1 - retroCommand ) :
				0.15 + 0.85 * Math.max( mode === 'flight' ? mainCommand * 0.85 : 0, smoothstep( speed, 0, lerp( 260, 154, submergence ) ) );
		thrust = landed ? 0 : damp( thrust, targetThrust, 8, dt );
		pose( dt );
		const detached = height >= 4000;
		if ( speed > 1 ) {

			invShip.copy( detached ? facing : world.ship.group.quaternion ).invert();
			shipFlow.copy( motion ).normalize().applyQuaternion( invShip );

		} else {

			shipFlow.set( 0, 0, - 1 );

		}

		motion.normalize().applyQuaternion( delta.copy( world.camera.quaternion ).invert() );
		if ( mode === 'flight' && ( h >= world.radius * 1.93 && velocity.y > 0 || Math.hypot( x, z ) > world.radius * 0.23 ) ) {

			startSpace( camera );
			return false;

		}

		// Compensate the sky for the brighter ground exposure. Keep the
		// two depth ranges independent within the same colour buffer.
		const clear = renderer.autoClear;
		const space = smoothstep( height, 60000, 165000 );
		// Eyes open up at night. The stars keep their own brightness.
		renderer.toneMappingExposure = lerp( lerp( 2.6, 1, world.skylight ), exposure, space );
		const gain = exposure / renderer.toneMappingExposure;
		// The ground is lit for eyes used to this star. Ease into that, so a
		// dim outer world does not jump in brightness on arrival.
		world.orbitGain.value = gain * lerp( 1 / world.brightness, 1, space );
		stage.begin();
		world.background( renderOrbit, dt, gain );
		renderer.autoClear = false;
		renderer.clearDepth();

		const extend = submergence === 0 && ! waterCourse && height < 95 && ( mode !== 'flight' && mode !== 'ascent' || mode === 'flight' && lift && phase < 0.7 );
		craft.speed = speed;
		craft.dt = dt;
		craft.cockpit = cockpit;
		craft.walking = mode === 'walk';
		world.draw( renderer, time, height, dt, thrust, reverse, heat, shipFlow, landed, extend, vectorThrust(), detached, craft, submergence );
		drawRig( dt, detached, world.camera.aspect );
		stage.end( space );
		renderer.autoClear = clear;
		const viewAspect = Math.max( 0.25, renderer.domElement.width / Math.max( 1, renderer.domElement.height ) );
		const tanHalf = Math.tan( THREE.MathUtils.degToRad( world.camera.fov * 0.5 ) );
		if ( mode === 'walk' ) lastViewScale = Math.log10( 2 * 2.5 * tanHalf * viewAspect );
		else if ( mode === 'landed' ) lastViewScale = landedScale();
		else {

			const refDist = Math.max( height, cameraOffset( scratch, viewAspect ).length() );
			lastViewScale = Math.log10( Math.max( 1, 2 * refDist * tanHalf * viewAspect ) );

		}

		// Pre-warm the WebGL2 atmospheric plasma overlay while still in orbit
		// so the first frame of reentry heating never pauses to link GLSL.
		if ( world.planet.atmosphere > 0 && height > 120000 && time > 0.15 ) drive.warm?.();
		effects( dt );
		display();
		return true;

	}

	// Allow manual flight input to immediately override interplanetary cruise warps.
	function interrupt( dt ) {

		if ( ! cruising ) return false;
		const input = pilot.update( Math.min( dt, 0.1 ), 'flight' );
		return Boolean( input.forward || input.strafe || input.lift || input.roll || input.brake || input.yaw || input.pitch );

	}

	// An origin shift must not be reported as a jump in velocity.
	function rebase( origin, sign ) {

		if ( cruising ) lastEye.addScaledVector( origin, sign );

	}

	return { launch, prepare, update, dayRate, stage, orbit, startSpace, navigate, renderSpace, lowOrbit, rebase, resetView, clearInput, turnTo, interrupt, shrink, fullSize, heading: () => world ? facing.clone().premultiply( world.inverseNorth ) : facing.clone(), get frame() {

		// The flight's own scene, for drawing things beside the ship. Its axes
		// are the host's turned by the inverse of inverseNorth, in metres.
		return world ? { scene: world.scene, camera: world.camera, inverseNorth: world.inverseNorth, ship: position, facing } : null;

	}, get surfaceObserver() {

		return world ? world.observe( position, yaw, height ) : null;

	}, get site() {

		// For regression tests and captures. The pilot may be moved through it.
		return world ? { position, velocity, terrain: world.terrain, forest: world.forest, botany: world.botany, sun: world.sun, sea: world.sea, aim( heading, tilt ) {

			yaw = heading;
			pitch = tilt;

		} } : null;

	}, get altitude() {

		return world ? height : Infinity;

	}, get cockpit() {

		return cockpit && rig ? rig.cabin : null;

	}, get fieldOfView() {

		return flightFov();

	}, get orbiting() {

		return requested;

	}, set aroundHull( draw ) {

		aroundHull = draw;

	}, get cruising() {

		return cruising;

	}, get active() {

		return !! world;

	}, get mode() {

		return mode;

	}, get viewScale() {

		return world || cruising ? lastViewScale : null;

	}, get micro() {

		return micro;

	}, get ready() {

		return microReady;

	} };

}
