import { createCockpit } from './AsteriaCockpit.js';
import { createVTOL } from './AsteriaVTOL.js';
import * as THREE from 'three/webgpu';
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
import { createDrive } from './AsteriaDrive.js';
import { createOutpost } from './AsteriaOutpost.js';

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
	const globe = body.mesh.clone();
	// The host can fade unresolved planets to point sources. The local
	// globe always participates in depth testing against its terrain.
	globe.visible = true;
	globe.material = body.mesh.material.clone();
	globe.material.transparent = false;
	globe.material.opacityNode = null;
	globe.material.opacity = 1;
	globe.material.depthWrite = true;
	globe.geometry = new THREE.SphereGeometry( 1, 384, 256 );
	globe.quaternion.premultiply( north );
	globe.position.set( 0, - radius, 0 );
	globe.scale.setScalar( radius );
	scene.add( globe );

	// Transform the same orbital sunlight into tangent space for the sky,
	// terrain and ship, including at guided landing sites.
	const sun = body.localLight.value.clone().applyQuaternion( globe.quaternion ).normalize();
	const localUp = new THREE.Vector3();
	const key = new THREE.DirectionalLight( 0xfff0d7, 2.2 );
	const fill = new THREE.HemisphereLight( 0xfffafa, 0x887463, 1.45 );
	const dayTint = fill.color.clone();
	const nightTint = new THREE.Color( 0x849bce );
	// The same starlight colours this planet from orbit. Air takes out the
	// blue first, and a low sun shines through far more of it.
	const starlight = key.color.clone();
	if ( body.irradiance ) starlight.multiply( body.irradiance );
	starlight.multiplyScalar( 1 / Math.max( starlight.r, starlight.g, starlight.b ) );
	const haze = ( planet.atmosphere ?? 0 ) / 0.58;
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
	key.shadow.mapSize.setScalar( innerWidth > 750 ? 2048 : 1024 );
	key.shadow.camera.left = key.shadow.camera.bottom = - 112;
	key.shadow.camera.right = key.shadow.camera.top = 112;
	key.shadow.camera.far = 460;
	key.shadow.normalBias = 0.14;
	key.shadow.bias = - 0.0002;
	key.shadow.camera.updateProjectionMatrix();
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
	const water = solid ? createWater( options ) : null;
	const lamps = [];
	if ( wet ) {

		for ( let i = 0; i < 2; i ++ ) {

			const lamp = new THREE.SpotLight( 0x93e6ff, 0, 460, 0.34, 0.86, 2 );
			lamps.push( lamp );
			scene.add( lamp, lamp.target );

		}

	}

	const alien = hasBotany( planet );
	const flora = solid ? createFlora( { ...options, alien } ) : null;
	const scatter = solid ? createScatter( { ...options, alien } ) : null;
	const outpost = solid ? createOutpost( options ) : null;
	const { ship, jets } = rig;
	// Ground layers use transparent materials during the terrain crossfade.
	// Blend the contact haze and exhaust over them, retaining depth tests.
	ship.group.getObjectByName( 'Vectored lift' ).renderOrder = 8;
	scene.add( ship.group, camera );
	scene.traverse( mesh => {

		if ( mesh.isMesh && ! mesh.material.transparent && mesh.geometry !== globe.geometry && mesh.material.fog ) {

			mesh.castShadow = mesh.receiveShadow = true;

		}

	} );

	const reef = wet ? createReef( options ) : null;
	const shoals = wet ? createShoals( options ) : null;

	// A soft contact shadow gives the landing gear a reference as it settles.
	const shade = new Uint8Array( 4 * 64 * 64 );
	for ( let i = 0; i < 4096; ++ i ) {

		const r = Math.hypot( ( i % 64 - 31.5 ) / 32, ( ( i >> 6 ) - 31.5 ) / 32 );
		shade[ i * 4 + 1 ] = 255 * ( 1 - smoothstep( r, 0.12, 1 ) );

	}

	const shadowMap = new THREE.DataTexture( shade, 64, 64 );
	shadowMap.needsUpdate = true;
	const shadow = new THREE.Mesh( new THREE.PlaneGeometry( 14 * hullScale, 18 * hullScale ), new THREE.MeshBasicMaterial( { alphaMap: shadowMap, color: 0x0, transparent: true, depthWrite: false } ) );
	shadow.renderOrder = 2;
	shadow.rotation.order = 'YXZ';
	shadow.rotation.x = - Math.PI / 2;
	scene.add( shadow );

	const sea = ( x, z ) => - ( x * x + z * z ) / ( radius + Math.sqrt( Math.max( 0, radius ** 2 - x ** 2 - z ** 2 ) ) );
	const botany = alien ? createBotany( { ...options, sea } ) : null;
	const bed = ( x, z ) => solid ? Math.max( terrain.heightAt( x, z ), outpost.heightAt( x, z ) ) : sea( x, z ) + 620;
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
		body.mesh.visible = false;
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

	function draw( renderer, time, height, dt, thrust, reverse, heat, flow, landed, extend, hover, detached, craft, submergence ) {

		const { x, y, z } = camera.position;
		const altitude = Math.max( 0, localUp.subVectors( camera.position, globe.position ).length() - radius );
		const elevation = localUp.normalize().dot( sun );
		const daylight = smoothstep( elevation, - 0.13, 0.08 );
		camera.aspect = renderer.domElement.width / renderer.domElement.height;
		camera.near = clamp( height * 0.0009, 0.065, detached ? radius * 0.01 : 2 );
		// Reversed depth keeps sub-millimetre precision even with a distant far
		// plane, so include the full atmosphere shell and rings without clipping.
		const reach = altitude + 3000;
		camera.far = Math.max( 480000, 1.5 * Math.sqrt( reach * ( reach + 2 * radius ) ) );
		if ( renderer.reversedDepthBuffer ) camera.far = Math.max( camera.far, 1e7, altitude + 4 * radius );
		// Rings reach far past the horizon, out to 2.25 radii from the centre.
		if ( planet.rings ) camera.far = Math.max( camera.far, altitude + 3.3 * radius );
		camera.updateProjectionMatrix();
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

		sky.update( x, z, altitude, time );
		key.shadow.autoUpdate = altitude < 430 && elevation > - 0.015;
		// The open sky dims well before sunset, while its last light lingers.
		const skylight = lerp( daylight, smoothstep( elevation, - 0.16, 0.34 ), Math.min( 1, haze ) );
		fill.color.copy( nightTint ).lerp( dayTint, skylight );
		fill.intensity = lerp( 0.52, 1.45, skylight );
		redden( key.color, elevation );
		key.target.position.set( x, ground( x, z ), z );
		key.position.copy( key.target.position ).addScaledVector( sun, 220 );
		key.intensity = smoothstep( elevation, - 0.015, 0.045 ) * ( scene.fog.density > 0.00019 ? 0.44 : 2.2 );
		const cover = 1 - smoothstep( altitude, 17000, 88000 );
		terrain?.survey( craft.position.x, craft.position.z, height, dt, landed );
		globe.visible = ! solid || altitude > 2000;
		globe.scale.setScalar( radius - ( solid ? 2300 * cover : 0 ) );
		body.localEye.value.subVectors( camera.position, globe.position ).applyQuaternion( inv ).divideScalar( radius );
		if ( solid && cover > 0 ) {

			terrain.update( x, z, altitude, time );
			water.update( x, z, altitude, time, craft.walking ? undefined : craft, sky.swell );
			const cameraDepth = Math.max( 0, sea( x, z ) - y );
			reef?.update( x, z, cameraDepth, time, craft.position );
			shoals?.update( x, z, cameraDepth, time, craft.position );
			flora.update( x, z, height, time, craft.position );
			scatter.update( x, z, height, time, craft.position );
			outpost.update( x, z, height, time );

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

		renderer.render( scene, camera );

	}

	function dispose() {

		for ( const layer of [ terrain, water, reef, shoals, flora, scatter, botany, outpost, sky ] ) layer?.dispose();
		key.shadow.dispose();
		shadowMap.dispose();
		shadow.material.dispose();
		shadow.geometry.dispose();
		globe.geometry.dispose();
		globe.material.dispose();
		body.localEye.value.copy( eye );

	}

	return { align, background, observe, inverseNorth, sun, spin: body.spin, radius, orbit, planet, solid, wet, natural, geography: options.geography, camera, scene, ship, sky, terrain, botany, ground, sea, bed, clearance, outpost, draw, dispose };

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
	key.position.set( - 3, 5, 3 );
	rim.position.set( 1, 2, - 5 );
	scene.add( camera, key, rim, new THREE.HemisphereLight( 0xe1ebff, 0x6a76a2, 1.35 ) );
	return { scene, camera, ship, jets, cabin };

}

function createFlightHelp( after, onOpen ) {

	const styles = document.createElement( 'style' );
	styles.textContent = `
		#flight-help { display:block; pointer-events:auto; margin-top:8px; padding:8px 14px; border:1px solid #c3e2f557; border-radius:20px; color:#b8f5e8; background:#07142adc }
		#flight-help:hover { border-color:#9fffed }
		#flight-guide { width:min(390px,94vw); max-height:90dvh; padding:0 18px 14px; border:1px solid #a7ceef55; border-radius:20px; color:#eaf3ff; background:linear-gradient(130deg,#101e32,#060c18); overscroll-behavior:contain; scrollbar-width:thin }
		#flight-guide::backdrop { background:#01041096; backdrop-filter:blur(5px) }
		#flight-guide h2 { margin:0; font-size:18px; font-weight:500; display:flex; align-items:center; justify-content:space-between; position:sticky; top:0; background:#0e1b2e; padding:6px 0 }
		#flight-guide button { font-size:20px; padding:0; width:44px; height:44px; color:#b8f5e8 }
		#flight-guide table { width:100%; font-size:13px; border-collapse:collapse }
		#flight-guide th { text-align:left; font-weight:400 }
		#flight-guide td { color:#b8f5e8; font:12px ui-monospace,monospace; text-align:right }
		#flight-guide :is(th,td) { padding:6px 0; border-top:1px solid #c3e2f526 }
		#flight-guide p { margin:2px 0 12px; font-size:13px; line-height:1.5; color:#bfd2eb }
		#flight-guide summary { cursor:pointer; color:#b8f5e8; padding:10px 0 }
		@media(pointer:coarse) { #flight-help { min-height:40px } }
		@media(max-height:480px) { #flight-help { margin-top:4px; padding:5px 12px; min-height:32px } }
	`;
	document.head.append( styles );

	const button = document.createElement( 'button' );
	button.id = 'flight-help';
	button.type = 'button';
	button.textContent = 'Controls ?';
	button.setAttribute( 'aria-haspopup', 'dialog' );
	button.setAttribute( 'aria-controls', 'flight-guide' );
	button.setAttribute( 'aria-keyshortcuts', 'Shift+/' );
	after.after( button );

	const dialog = document.createElement( 'dialog' );
	dialog.id = 'flight-guide';
	dialog.setAttribute( 'aria-labelledby', 'flight-guide-title' );
	dialog.innerHTML = `
		<h2><span id="flight-guide-title">Flight controls</span><button aria-label="Close controls">×</button></h2>
		<p>Steering takes over from cruise. Use Free look to look around without changing course.</p>
		<details><summary>Touch controls</summary>
			<p>Drag on the left to move. Push beyond the circle to boost. Drag on the right to steer. Hold ↑ or ↓ to climb or descend.</p>
			<p>Tap Cockpit or Chase to switch cameras. In space, tap a destination or use Scan planets.</p>
		</details>
		<details><summary>Keyboard and mouse</summary>
			<table>
				<tr><th>Steer or look</th><td>Drag or arrow keys</td></tr>
				<tr><th>Capture mouse</th><td>Double-click</td></tr>
				<tr><th>Forward / reverse / strafe</th><td>W S · A D</td></tr>
				<tr><th>Roll or bank</th><td>Q / E</td></tr>
				<tr><th>Climb / descend</th><td>Space / X</td></tr>
				<tr><th>Boost or run / brake</th><td>Shift / F</td></tr>
				<tr><th>Free look / switch camera</th><td>C / V</td></tr>
				<tr><th>Look back in space · Chase</th><td>R</td></tr>
				<tr><th>Hologram / scan planets</th><td>N / P</td></tr>
				<tr><th>Near-infrared vision</th><td>I</td></tr>
				<tr><th>Low orbit / tilt engines</th><td>O / T</td></tr>
				<tr><th>Dive or surface</th><td>B</td></tr>
				<tr><th>Land / board or exit ship</th><td>L / E</td></tr>
				<tr><th>Lift off or jump</th><td>Space</td></tr>
				<tr><th>Show or hide HUD</th><td>H</td></tr>
				<tr><th>Return to orbit or exit flight in space</th><td>Esc</td></tr>
			</table>
		</details>
	`;
	document.body.append( dialog );
	dialog.querySelectorAll( 'details' )[ matchMedia( '(pointer: coarse)' ).matches ? 0 : 1 ].open = true;
	dialog.querySelector( 'button' ).onclick = () => dialog.close();
	dialog.onkeydown = event => {

		event.stopPropagation();
		if ( event.key === '?' && ! event.repeat ) dialog.close();

	};

	button.onclick = () => {

		onOpen();
		dialog.showModal();
		dialog.scrollTop = 0;

	};

	return button;

}

export function createFlight( renderer, soundtrack, renderOrbit, onTap, onExit ) {

	const canvas = renderer.domElement;
	const pilot = createPilot( { canvas, onTap: ( x, y ) => {

		if ( cruising && ! freeLook && ! document.pointerLockElement ) onTap( x, y );

	} } );
	const drive = createDrive( { canvas } );
	const hud = element( 'flight-hud' );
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
	let speed = 0, height = 0, cockpit = false, jump = false, wheel = 0, touchLift = 0;
	let homeSite = false, lift = false, startHeight = 0, startYaw = 0, startPitch = 0;
	let exposure, shadows, rig;
	const craft = { position, velocity, speed: 0, dt: 0, cockpit: false, walking: false };
	const diveFrom = new THREE.Vector3();
	const shipFlow = new THREE.Vector3( 0, 0, - 1 ), shipForward = new THREE.Vector3();
	const invShip = new THREE.Quaternion();
	let waterCourse = null, submergence = 0, depth = 0, aboveBed = 0;
	let cruising = false, cruise = false, freeLook = false, held = false;
	let lookYaw = 0, lookPitch = 0, zoom = 1, hover = 0, throttle = 0;
	const facing = new THREE.Quaternion(), look = new THREE.Quaternion(), delta = new THREE.Quaternion();
	const motion = new THREE.Vector3(), radial = new THREE.Vector3(), shift = new THREE.Vector3();
	const lastEye = new THREE.Vector3();
	const nav = { up: new THREE.Vector3(), title: '', detail: '', label: '' };
	const axis = new THREE.Vector3(), forward = new THREE.Vector3();
	const coordinate = new THREE.Vector2();
	const nozzles = element( 'nozzles' );
	const help = createFlightHelp( nozzles, () => {

		pilot.reset();
		held = false;
		wheel = touchLift = 0;

	} );
	const settings = [ 'Auto', 'Down', 'Aft' ];
	let nozzleMode = 0;
	nozzles.onclick = () => {

		nozzleMode = ( nozzleMode + 1 ) % settings.length;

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
	function setCruise( enabled ) {

		if ( enabled === cruise ) return;
		cruise = enabled;
		burn.textContent = cruise ? 'Stop cruise' : 'Cruise out';
		burn.setAttribute( 'aria-pressed', cruise );

	}

	function setLook( enabled, rear = false ) {

		rearView = rear;
		rearButton.setAttribute( 'aria-pressed', rear );
		rearButton.textContent = rear ? 'Face forward' : 'Look back';
		freeLook = enabled;
		lookButton.setAttribute( 'aria-pressed', enabled && ! rear );
		lookButton.textContent = enabled && ! rear ? 'Centre view' : 'Free look';

	}

	function resetView() {

		pilot.reset();
		held = false;
		wheel = touchLift = lookYaw = lookPitch = 0;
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
		if ( input.yaw || input.pitch || input.roll || input.brake || input.lift || held || touchLift ||
			Math.abs( wheel ) > 0.1 || input.forward || input.strafe ) setCruise( false );
		if ( input.brake ) {

			input.lift = input.forward = input.strafe = wheel = 0;

		} else input.lift = clamp( input.lift + ( held || cruise ? 1 : 0 ) + touchLift + wheel, - 1, 1 );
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
		if ( next === 'walk' || next === 'landed' ) {

			cockpit = false;
			setLook( false );
			setCruise( false );
			element( 'flight-camera' ).textContent = 'Cockpit';

		}

		hud.dataset.mode = next;
		hud.classList.toggle( 'cockpit', cockpit );
		pilot.update( 0, next === 'landed' || next === 'landing' ? 'flight' : next );
		wheel = 0;
		touchLift = 0;
		velocity.setScalar( 0 );
		const walk = mode === 'walk', flight = mode === 'flight', parked = mode === 'landed';
		element( 'flight-weather' ).hidden = ! world.planet.atmosphere || ! world.wet && world.planet.surface !== 'cloud';
		element( 'takeoff' ).hidden = ! parked;
		element( 'flight-day' ).hidden = ! parked && ! walk && ! flight;
		element( 'flight-elements' ).hidden = false;
		element( 'disembark' ).hidden = ! parked;
		element( 'board' ).hidden = ! walk;
		element( 'orbit' ).hidden = mode === 'ascent';
		element( 'manual' ).hidden = mode !== 'landing';
		element( 'touchdown' ).hidden = ! flight || ! world.solid;
		element( 'flight-camera' ).hidden = ! flight && ! parked;
		lookButton.hidden = burn.hidden = ! flight && ! parked;
		element( 'submerge' ).hidden = ! world.wet || ! flight && ! parked;
		element( 'orbit' ).textContent = 'Return to orbit';
		element( 'orbit' ).setAttribute( 'aria-keyshortcuts', 'O Escape' );
		element( 'height-label' ).textContent = 'Altitude';
		element( 'flight-lift' ).hidden = ! flight;
		element( 'flight-map' ).hidden = ! world.outpost?.position || ! walk && ! flight;
		element( 'pilot-hint' ).textContent = matchMedia( '(pointer: coarse)' ).matches ?
			( flight || walk ? 'Drag left to move · Drag right to look' : '' ) :
			walk ? 'WASD to walk · Drag to look · Shift to run · Space to jump · E to board' :
				flight ? 'W/S forward or reverse · A/D strafe · Drag to steer · Space/X climb or dive · Shift boost · F brake' :
					parked ? 'Drag to look around · E to walk · Space to take off' : '';

	}

	function launch( body, camera, distance, land, natural = false, direct = false ) {

		const returning = cruising;
		if ( ! returning ) {

			rig = createRig();
			resetView();
			cockpit = false;

		}

		cruising = false;
		leaveOrbit();
		submergence = depth = 0;
		setCruise( false );
		world = surfaceFrame( body, camera, distance, rig, natural );
		hud.dataset.terrain = natural ? 'geographic' : 'site';
		exposure = renderer.toneMappingExposure;
		shadows = renderer.shadowMap.enabled;
		renderer.shadowMap.enabled = true;
		document.body.classList.add( 'piloting' );
		hud.hidden = false;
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

				position.set( 0, world.ground( 0, 0 ), 0 );
				previous.copy( position );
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

		for ( const object of [ rig.jets, rig.cabin, rig.ship ] ) object.dispose();
		rig = null;
		cruising = held = false;
		leaveOrbit();
		nozzleMode = 0;
		setCruise( false );
		setLook( false );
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
	element( 'disembark' ).onclick = walk;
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

	for ( const id of [ 'rise', 'dive' ] ) {

		const button = element( id );
		button.onpointerdown = event => {

			button.setPointerCapture( event.pointerId );
			touchLift = id === 'rise' ? 1 : - 1;

		};

		button.onlostpointercapture = () => touchLift = 0;

	}

	window.addEventListener( 'keydown', event => {

		if ( ! world && ! cruising || event.repeat || event.metaKey || event.ctrlKey || event.altKey || event.target.closest?.( 'select,input,textarea' ) ) return;
		if ( document.querySelector( 'dialog[open]' ) ) return;
		if ( event.key === '?' ) help.click();
		if ( event.code === 'KeyT' && ! nozzles.hidden ) nozzles.click();
		if ( event.code === 'KeyO' ) {

			if ( world ) orbit();
			else if ( ! orbitButton.hidden ) orbitButton.click();

		}

		if ( event.code === 'KeyR' && ! rearButton.hidden ) rearButton.click();
		if ( event.code === 'KeyB' && ! dive.hidden ) dive.click();
		if ( event.code === 'KeyC' && ! lookButton.hidden ) lookButton.click();
		if ( event.code === 'Space' && mode !== 'walk' ) held = true;
		if ( event.code === 'Escape' && ! document.pointerLockElement ) element( 'orbit' ).click();
		if ( event.code === 'KeyV' && ! element( 'flight-camera' ).hidden ) element( 'flight-camera' ).click();
		if ( event.code === 'KeyL' && mode === 'flight' && world ) touchdown();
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

	} );
	window.addEventListener( 'blur', () => {

		held = false;
		touchLift = 0;
		setCruise( false );

	} );
	canvas.addEventListener( 'wheel', event => {

		if ( ! world && ! cruising ) return;
		event.preventDefault();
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
			else return guideDive( dt );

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

			const jumpNow = input.lift > 0 && ! jump && position.y < ground( position.x, position.z ) + 0.03;
			velocity.y = jumpNow ? 4 : fall - dt * clamp( world.planet.gravity * 9.81, 1, 60 );
			jump = input.lift > 0;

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

		const { orbit: far, ground } = world;
		if ( mode === 'landing' ) {

			phase += dt;
			const u = smoothstep( phase, 0, clamp( 2 + Math.log1p( Math.max( 0, startHeight ) ) * 0.6, homeSite ? 10 : 3, 13 ) );
			const move = homeSite ? smoothstep( u, 0.3, 0.78 ) : u;
			position.x = lerp( chase.x, homeSite ? 0 : chase.x, move );
			position.z = lerp( chase.z, homeSite ? 0 : chase.z, move );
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

	}

	function startSpace( camera ) {

		if ( cruising ) return;
		if ( ! world ) {

			exposure = renderer.toneMappingExposure;
			shadows = renderer.shadowMap.enabled;
			rig = createRig();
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
		nozzles.hidden = false;
		orbitButton.hidden = true;
		dive.hidden = true;
		hud.dataset.depth = '0';
		cruising = true;
		rearButton.hidden = cockpit;
		lastEye.copy( camera.position );
		hud.hidden = false;
		document.body.classList.add( 'piloting' );
		hud.dataset.mode = 'space';
		hud.classList.toggle( 'cockpit', cockpit );
		for ( const key of [ 'takeoff', 'disembark', 'board', 'manual', 'touchdown', 'flight-weather', 'flight-day', 'flight-elements', 'flight-map', 'flight-heat' ] ) element( key ).hidden = true;
		for ( const key of [ 'flight-lift', 'flight-camera', 'orbit', 'cruise', 'flight-look' ] ) element( key ).hidden = false;
		element( 'height-label' ).textContent = 'Distance';
		element( 'orbit' ).textContent = 'Exit flight';
		element( 'orbit' ).setAttribute( 'aria-keyshortcuts', 'Escape' );
		element( 'pilot-hint' ).textContent = matchMedia( '(pointer: coarse)' ).matches ?
			'Drag left to fly · Drag right to look · Tap a destination' : 'W/S forward or reverse · A/D strafe · Drag to steer · Space/X climb or dive · Shift boost · F brake';
		pilot.update( 0, mode );
		heat = hover = reverse = retroThrottle = 0;
		shipFlow.set( 0, 0, - 1 );

	}

	// Store the orbital plane in inertial coordinates. Free look moves the
	// pilot's head without changing the trajectory or the artificial horizon.
	const orbitButton = document.createElement( 'button' );
	orbitButton.id = 'flight-low-orbit';
	orbitButton.type = 'button';
	orbitButton.setAttribute( 'aria-keyshortcuts', 'O' );
	orbitButton.title = 'Enter or release a circular orbit (O)';
	orbitButton.hidden = true;
	burn.before( orbitButton );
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
		touchLift = wheel = 0;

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
		instruments();
		orbitButton.hidden = ! local || !! moon;
		hud.dataset.radialFacing = forward.set( 0, 0, - 1 ).applyQuaternion( facing ).dot( nav.up ).toFixed( 4 );
		hud.dataset.altitude = height.toFixed( 2 );
		hud.dataset.speed = speed.toFixed( 2 );
		hud.dataset.heat = '0';
		hud.dataset.reverse = reverse.toFixed( 3 );
		element( 'height-label' ).textContent = local ? 'Altitude' : 'Range';
		element( 'flight-alt' ).textContent = distanceLabel( height );
		element( 'flight-speed' ).textContent = settled ? ( speed / 1000 ).toFixed( 2 ) + ' km/s' : distanceLabel( speed ) + '/s';
		element( 'flight-status' ).textContent = circular ? settled ? 'Circular orbit' : 'Entering orbit' : turning ? 'Aligning' : travelling ? 'In transit' : 'Space flight';
		element( 'flight-world' ).textContent = nav.title;
		element( 'flight-radius' ).textContent = countdown || ( settled ? 'Orbital period · ' + ( tau / circular.omega / 60 ).toFixed( 1 ) + ' min' : scaleName );

	}

	function update( dt, warp, camera ) {

		time += dt;
		if ( ! world ) {

			if ( ! cruising ) effects( dt, warp );
			return false;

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
		renderer.toneMappingExposure = lerp( 1, exposure, smoothstep( height, 60000, 165000 ) );
		world.background( renderOrbit, dt, exposure / renderer.toneMappingExposure );
		renderer.autoClear = false;
		renderer.clearDepth();

		const extend = submergence === 0 && ! waterCourse && height < 95 && ( mode !== 'flight' && mode !== 'ascent' || mode === 'flight' && lift && phase < 0.7 );
		craft.speed = speed;
		craft.dt = dt;
		craft.cockpit = cockpit;
		craft.walking = mode === 'walk';
		world.draw( renderer, time, height, dt, thrust, reverse, heat, shipFlow, landed, extend, vectorThrust(), detached, craft, submergence );
		renderer.autoClear = clear;
		drawRig( dt, detached, world.camera.aspect );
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

	return { launch, update, dayRate, orbit, startSpace, navigate, renderSpace, lowOrbit, rebase, resetView, turnTo, interrupt, heading: () => world ? facing.clone().premultiply( world.inverseNorth ) : facing.clone(), get frame() {

		// The flight's own scene, for drawing things beside the ship. Its axes
		// are the host's turned by the inverse of inverseNorth, in metres.
		return world ? { scene: world.scene, camera: world.camera, inverseNorth: world.inverseNorth } : null;

	}, get surfaceObserver() {

		return world ? world.observe( position, yaw, height ) : null;

	}, get site() {

		// For regression tests and captures. The pilot may be moved through it.
		return world ? { position, velocity, terrain: world.terrain, botany: world.botany, sun: world.sun, sea: world.sea, aim( heading, tilt ) {

			yaw = heading;
			pitch = tilt;

		} } : null;

	}, get cockpit() {

		return cockpit && rig ? rig.cabin : null;

	}, get fieldOfView() {

		return flightFov();

	}, get orbiting() {

		return requested;

	}, get cruising() {

		return cruising;

	}, get active() {

		return !! world;

	} };

}
