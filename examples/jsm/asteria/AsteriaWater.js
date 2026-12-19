// Curved-planet ocean surface: 3-cascade GPU iFFT waves, depth-aware Snell
// refraction, per-channel Beer-Lambert absorption, LEAN / Cox-Munk specular
// glint, craft splash rings, spray and shore foam.
// Refraction, absorption and LEAN / Cox-Munk specular adapted from
// gelatin-ultra-water-native, MIT, Copyright (c) 2026 Humpalumps,
// and Gelatin, MIT, Copyright (c) 2026 Ian Cadle / Gelatin Contributors.
import * as THREE from 'three/webgpu';
import {
	Fn, attribute, cameraFar, cameraNear, cameraPosition, cameraWorldMatrix, cos, dFdx, dFdy, float,
	frontFacing, fwidth, materialOpacity, mix, perspectiveDepthToViewZ, positionGeometry, positionView,
	positionWorld, refract, screenUV, sin, smoothstep, texture, uniform, uv, varying, vec2, vec3, vec4,
	viewportDepthTexture, viewportSharedTexture
} from 'three/tsl';

const sharedFloatDepth = new THREE.DepthTexture( 1, 1, THREE.FloatType );
const depthHasGeometry = Fn( ( [ d ], builder ) => builder.renderer.reversedDepthBuffer ? d.greaterThan( 1e-6 ) : d.lessThan( 0.99999 ) );
import {
	BEER_LAMBERT_ABSORPTION, CASCADE_LENGTHS, OCEAN_MAX_MIP, createOceanWaves
} from './AsteriaOceanWaves.js';

// Integer wave vectors give a seamless square tile. Retained for AsteriaRivers
// and close-range capillary / foam breakup.
function createRipples( seed ) {

	const n = 128;
	const data = new Uint8ClampedArray( n * n * 4 );
	const phases = new Float32Array( n * n * 3 );
	const turn = Math.PI * 2;
	for ( let i = 0; i < 18; i ++ ) {

		seed = ( 1664525 * seed + 1013904223 ) >>> 0;
		const angle = ( seed / 4294967296 - 0.5 ) * 2.3;
		const frequency = 3 + 35 * ( i / 17 ) ** 2;
		const kx = Math.round( Math.sin( angle ) * frequency );
		const kz = Math.round( Math.cos( angle ) * frequency );
		const phase = turn * ( seed & 65535 ) / 65536;

		for ( let j = 0; j < n * n; j ++ ) {

			const a = turn / n * ( kx * ( j % n ) + kz * Math.floor( j / n ) ) + phase;
			const slope = Math.cos( a ) / frequency;
			phases[ j * 3 ] += kx * slope;
			phases[ j * 3 + 1 ] += kz * slope;
			phases[ j * 3 + 2 ] += Math.sin( a );

		}

	}

	for ( let i = 0; i < n * n; i ++ ) {

		data[ i * 4 ] = 128 + phases[ i * 3 ] * 20;
		data[ i * 4 + 1 ] = 128 + phases[ i * 3 + 1 ] * 18;
		data[ i * 4 + 2 ] = 128 + phases[ i * 3 + 2 ] * 16;
		data[ i * 4 + 3 ] = 255;

	}

	const map = new THREE.DataTexture( new Uint8Array( data.buffer ), n, n );
	map.wrapS = map.wrapT = THREE.RepeatWrapping;
	map.minFilter = THREE.LinearMipmapLinearFilter;
	map.magFilter = THREE.LinearFilter;
	map.generateMipmaps = true;
	map.needsUpdate = true;
	return map;

}

// A single dynamic billboard batch holds one ballistic spray burst plus
// continuous rising trails. The sign of the opacity selects the bubble rim.
function createSpray( scene, seed, sea, terrain, impact ) {

	const burst = 560, trail = 400;
	const geometry = new THREE.InstancedBufferGeometry();
	geometry.copy( new THREE.PlaneGeometry( 2, 2 ) );
	const centres = new THREE.InstancedBufferAttribute( new Float32Array( ( burst + trail ) * 4 ), 4 ).setUsage( THREE.DynamicDrawUsage );
	const opacity = new THREE.InstancedBufferAttribute( new Float32Array( burst + trail ), 1 ).setUsage( THREE.DynamicDrawUsage );
	geometry.setAttribute( 'drop', centres );
	geometry.setAttribute( 'weight', opacity );
	const drop = attribute( 'drop', 'vec4' );
	const weight = varying( attribute( 'weight', 'float' ) );
	const material = new THREE.MeshBasicNodeMaterial( { transparent: true, depthWrite: false } );
	material.positionNode = drop.xyz.add( cameraWorldMatrix.mul( vec4( positionGeometry, 0 ) ).xyz.mul( drop.w ) );
	const q = uv().mul( 2 ).sub( 1 );
	const r = q.dot( q );
	const rim = smoothstep( 0.21, 0.75, r ).mul( smoothstep( 0.74, 1, r ).oneMinus() );
	const offset = q.sub( vec2( - 0.34, 0.4 ) );
	const glint = offset.dot( offset ).mul( - 19 ).exp();
	const bubble = rim.mul( 0.65 ).add( glint ).add( smoothstep( 0.6, 1, r ).oneMinus().mul( 0.09 ) );
	material.opacityNode = weight.abs().mul( weight.lessThan( 0 ).select( bubble, r.mul( - 3.7 ).exp().mul( r.oneMinus().max( 0 ) ) ) );
	material.colorNode = weight.lessThan( 0 ).select( vec3( 0.38, 0.89, 1.02 ).add( glint ), vec3( 0.86, 0.98, 1.12 ) );
	const mesh = new THREE.Mesh( geometry, material );
	mesh.name = 'Splash and bubble trails';
	mesh.visible = mesh.frustumCulled = false;
	mesh.renderOrder = 2;
	scene.add( mesh );

	const drops = Array.from( { length: burst + trail }, () => ( { life: 0 } ) );
	let lastLevel, carry = 0, next = 0, age = 12;
	const previous = new THREE.Vector3();

	function random() {

		seed = ( Math.imul( seed, 1664525 ) + 1013904223 ) >>> 0;
		return seed / 4294967296;

	}

	function splash( x, z, velocity ) {

		if ( sea( x, z ) - terrain.heightAt( x, z ) < 0.5 ) return;
		age = 0;
		const power = THREE.MathUtils.clamp( 0.38 + Math.abs( velocity.y ) / 42, 0.4, 1 );
		impact.value.set( x, z, age, power );
		for ( let i = 0; i < burst; i ++ ) {

			const d = drops[ i ];
			const theta = random() * Math.PI * 2;
			const spread = 17 + random() * 34, speed = ( 9 + random() * 23 ) * power;
			d.x = x + spread * Math.cos( theta );
			d.z = z + spread * Math.sin( theta );
			d.y = sea( d.x, d.z );
			d.vx = speed * Math.cos( theta ) + THREE.MathUtils.clamp( velocity.x * 0.12, - 8, 8 );
			d.vz = speed * Math.sin( theta ) + THREE.MathUtils.clamp( velocity.z * 0.12, - 8, 8 );
			d.vy = ( 9 + 25 * random() ) * power;
			d.size = 0.3 + 3.8 * random() ** 2;
			d.life = d.y > terrain.heightAt( d.x, d.z ) ? 2 * d.vy / 9.81 : 0;

		}

	}

	function update( craft, dt ) {

		if ( ! craft ) {

			lastLevel = undefined;

		} else {

			const { position, velocity, speed, cockpit } = craft;
			const level = position.y - sea( position.x, position.z );
			if ( lastLevel > 0 && level <= 0 && age > 1.2 ) {

				const t = lastLevel / ( lastLevel - level );
				splash( THREE.MathUtils.lerp( previous.x, position.x, t ), THREE.MathUtils.lerp( previous.z, position.z, t ), velocity );

			}

			lastLevel = level;
			previous.copy( position );
			if ( level < - 3 ) {

				// Emit at both engine pods. In the cockpit, fine bubbles sweep
				// past the canopy instead of starting behind the observer.
				const h = Math.hypot( velocity.x, velocity.z );
				const dx = h > 0.1 ? velocity.x / h : 0, dz = h > 0.1 ? velocity.z / h : - 1;
				carry += dt * ( 14 + Math.min( speed * 3, 110 ) );
				while ( carry >= 1 ) {

					carry --;
					const d = drops[ burst + next ];
					next = ( next + 1 ) % trail;
					const forward = cockpit ? 52 + random() * 25 : - 38 - random() * 18;
					const side = ( random() < 0.5 ? 1 : - 1 ) * ( cockpit ? 3 + random() * 18 : 22 + random() * 13 );
					d.x = position.x + dx * forward - dz * side;
					d.z = position.z + dz * forward + dx * side;
					d.y = position.y + ( cockpit ? 18 : 3 ) + random() * 11;
					d.vx = ( random() - 0.5 ) * 2.5;
					d.vz = ( random() - 0.5 ) * 2.5;
					d.vy = 2.4 + random() * 4.3;
					d.size = ( 0.13 + random() ** 2 * 0.84 ) * ( cockpit ? 0.46 : 1 );
					d.life = d.y > terrain.heightAt( d.x, d.z ) ? 2 + random() * 1.5 : 0;

				}

			}

		}

		age += dt;
		impact.value.z = Math.min( age, 12 );
		if ( age > 10 ) impact.value.w = 0;
		let count = 0;
		for ( let i = 0; i < drops.length; i ++ ) {

			const d = drops[ i ];
			if ( d.life <= 0 ) continue;
			d.life -= dt;
			const air = i < burst;
			d.x += d.vx * dt;
			d.z += d.vz * dt;
			d.y += d.vy * dt;
			if ( air ) d.vy -= 9.81 * dt;
			const level = d.y - sea( d.x, d.z );
			if ( air ? level < 0 : level > 0 ) {

				d.life = 0;
				continue;

			}

			const fade = THREE.MathUtils.smoothstep( d.life, 0, 0.6 ) * THREE.MathUtils.smoothstep( Math.abs( level ), 0, 0.7 );
			centres.setXYZW( count, d.x, d.y, d.z, d.size );
			opacity.setX( count ++, fade * ( air ? 0.78 : - 0.84 ) );

		}

		mesh.visible = count > 0;
		geometry.instanceCount = count;
		if ( count ) centres.needsUpdate = opacity.needsUpdate = true;

	}

	function dispose() {

		mesh.removeFromParent();
		geometry.dispose();
		material.dispose();

	}

	return { update, dispose };

}

// Sample the 3-cascade GPU iFFT LEAN slope pyramid and compute resolved slope,
// sub-pixel LEAN variance and unresolved Cox-Munk capillary variance.
function sampleWaveSlopes( waves, p, seaState, storm, dist ) {

	const s0 = texture( waves.slopeTex, p.mul( 1 / CASCADE_LENGTHS[ 0 ] ) ).depth( 0 );
	const s1 = texture( waves.slopeTex, p.mul( 1 / CASCADE_LENGTHS[ 1 ] ) ).depth( 1 );
	const s2 = texture( waves.slopeTex, p.mul( 1 / CASCADE_LENGTHS[ 2 ] ) ).depth( 2 );

	// Top mip (1x1) holds the tile-mean second moments for each cascade.
	const m0 = texture( waves.slopeTex, vec2( 0.5 ) ).depth( 0 ).level( OCEAN_MAX_MIP );
	const m1 = texture( waves.slopeTex, vec2( 0.5 ) ).depth( 1 ).level( OCEAN_MAX_MIP );
	const m2 = texture( waves.slopeTex, vec2( 0.5 ) ).depth( 2 ).level( OCEAN_MAX_MIP );

	// Beyond ~3-5 tile widths, transfer each cascade's resolved slope smoothly
	// into its unbiased tile-mean LEAN variance so periodic tile banding never
	// appears at kilometre range while specular glint energy stays conserved.
	const f0 = smoothstep( 1050, 2600, dist );
	const f1 = smoothstep( 260, 780, dist );
	const f2 = smoothstep( 55, 165, dist );
	const e0 = mix( s0, vec4( 0, 0, m0.z, m0.w ), f0 );
	const e1 = mix( s1, vec4( 0, 0, m1.z, m1.w ), f1 );
	const e2 = mix( s2, vec4( 0, 0, m2.z, m2.w ), f2 );

	const slope = e0.xy.add( e1.xy ).add( e2.xy ).mul( seaState );
	const v0 = e0.zw.sub( e0.xy.mul( e0.xy ) ).max( 0 );
	const v1 = e1.zw.sub( e1.xy.mul( e1.xy ) ).max( 0 );
	const v2 = e2.zw.sub( e2.xy.mul( e2.xy ) ).max( 0 );
	const state2 = seaState.pow2();
	const leanVar = v0.x.add( v0.y ).add( v1.x ).add( v1.y ).add( v2.x ).add( v2.y ).mul( state2 );

	const resolvedTotal = m0.z.add( m0.w ).add( m1.z ).add( m1.w ).add( m2.z ).add( m2.w ).mul( state2 );

	// Cox-Munk (1954) total slope variance sigma^2 = 0.003 + 0.00512 * U_10.
	const windSpeed = storm.mul( 10.5 ).add( 6.8 );
	const targetVar = windSpeed.mul( 0.00512 ).add( 0.003 );
	const unresolvedCM = targetVar.sub( resolvedTotal ).max( 0 );

	return { slope, leanVar, unresolvedCM };

}

// Shallow breakers lose contrast as their wavelength drops below a pixel.
// Depth decreases towards land, so adding elapsed time rolls surf onshore.
function spillingFoam( depth, clock, grain ) {

	const band = smoothstep( 0.25, 3.2, depth ).oneMinus();
	const phase = depth.mul( 3.1 ).add( clock.mul( 1.6 ) ).add( grain.mul( 4.2 ) );
	const resolve = smoothstep( 0.65, 3, fwidth( phase ) ).oneMinus();
	const roller = smoothstep( 0.45, 0.98, sin( phase ) );
	return band.mul( mix( 0.18, roller, resolve ) );

}

// Roughness-aware dielectric Fresnel, sky reflection and energy-conserving
// GGX sun glint driven by LEAN + Cox-Munk + Kaplanyan variance.
function shadeOceanSurface( body, normal, up, light, view, storm, alpha, specWeight = float( 1 ) ) {

	const NoV = normal.dot( view ).clamp( 1e-4, 1 );
	const NoL = normal.dot( light ).max( 0 );

	// Polarised air-water Fresnel with rough-surface grazing attenuation.
	const eta = 0.75;
	const cosT = float( 1 ).sub( float( eta * eta ).mul( float( 1 ).sub( NoV.pow2() ) ) ).max( 0 ).sqrt();
	const f0 = 0.02;
	const f90 = float( 1 ).sub( alpha.sqrt().mul( 0.65 ) ).max( f0 );
	const rs = float( eta ).mul( NoV ).sub( cosT ).div( float( eta ).mul( NoV ).add( cosT ).max( 1e-4 ) );
	const rp = NoV.sub( float( eta ).mul( cosT ) ).div( NoV.add( float( eta ).mul( cosT ) ).max( 1e-4 ) );
	const fExact = rs.pow2().add( rp.pow2() ).mul( 0.5 );
	const fresnel = float( f0 ).add( f90.sub( f0 ).mul( fExact.sub( f0 ).div( 1 - f0 ).clamp( 0, 1 ) ) );

	// Analytic sky reflection softened by surface roughness and occluded on steep wave backs.
	const reflection = normal.mul( NoV.mul( 2 ) ).sub( view );
	const specAlign = reflection.dot( light ).clamp( 0, 1 );
	const elevation = reflection.dot( up ).clamp( 0, 1 );
	const roughMix = alpha.mul( 1.35 ).clamp( 0, 0.72 );
	const horizon = mix( vec3( 0.39, 0.60, 0.77 ), vec3( 1.28, 0.80, 0.46 ), specAlign.pow( 5 ).mul( roughMix.oneMinus() ) );
	const clearSky = mix( horizon, vec3( 0.045, 0.21, 0.46 ), mix( elevation.sqrt(), float( 0.45 ), roughMix ) );
	const sky = mix( clearSky, vec3( 0.14, 0.19, 0.25 ), storm.mul( 0.82 ) );
	const skyView = smoothstep( alpha.negate().sub( 0.18 ), alpha.add( 0.04 ), reflection.dot( up ) );
	const refl = mix( body, sky, skyView );

	// Energy-conserving GGX solar specular lobe.
	const H = light.add( view ).normalize();
	const NoH = normal.dot( H ).clamp( 0, 1 );
	const VoH = view.dot( H ).clamp( 0, 1 );
	const aS = alpha.max( 0.018 );
	const a2 = aS.pow2();
	const dDenom = NoH.pow2().mul( a2.sub( 1 ) ).add( 1 );
	const D = a2.div( dDenom.pow2().mul( Math.PI ).max( 1e-6 ) );
	const gv = NoL.mul( NoV.pow2().mul( a2.oneMinus() ).add( a2 ).sqrt() );
	const gl = NoV.mul( NoL.pow2().mul( a2.oneMinus() ).add( a2 ).sqrt() );
	const vis = float( 0.5 ).div( gv.add( gl ).max( 1e-5 ) );
	const fSpec = float( f0 ).add( float( 1 - f0 ).mul( VoH.oneMinus().pow( 5 ) ) );
	const sunVis = storm.mul( 0.88 ).oneMinus().mul( smoothstep( - 0.02, 0.14, light.dot( up ) ) );
	const glitter = D.mul( vis ).mul( fSpec ).mul( NoL ).mul( Math.PI * 3.6 ).min( 16 ).mul( sunVis ).mul( specWeight );

	return mix( body, refl, fresnel.mul( specWeight ) ).add( vec3( 1.0, 0.87, 0.70 ).mul( glitter ) );

}

export function oceanColour( shallows, normal, up, light, view, eye, storm, compression, tint = null, roughness = null ) {

	const body = tint ?? mix( vec3( 0.005, 0.047, 0.088 ), vec3( 0.014, 0.13, 0.15 ), shallows );
	const diffuse = body.mul( normal.dot( light ).max( 0 ).mul( 0.55 ).add( 0.68 ) );
	const crest = smoothstep( 0.04, 0.22, compression );
	const through = view.dot( light ).negate().clamp( 0, 1 ).pow( 3 ).mul( 0.82 ).add( 0.18 );
	const scatter = vec3( 0.008, 0.18, 0.15 ).mul( crest ).mul( through ).mul( storm.mul( 0.72 ).oneMinus() );
	const alpha = roughness ?? smoothstep( 24, 320, eye.length() ).mul( 0.11 ).add( storm.mul( 0.07 ) ).add( 0.045 );
	return shadeOceanSurface( diffuse.add( scatter ), normal, up, light, view, storm, alpha );

}

// A single signed elevation interpolant defines both sides of the distant
// coastline. At kilometre distances the depth buffer cannot reliably resolve
// shallow banks against a second, independently triangulated water surface.
export function applyDistantWater( material, radius, seed, clock ) {

	const storm = uniform( 0 );
	const light = uniform( new THREE.Vector3( 0, 1, 0 ) );
	const above = uniform( 0 );
	const depth = attribute( 'elevation', 'float' ).negate();
	const sea = positionGeometry.add( vec3( 0, depth, 0 ) );
	const distance = cameraPosition.sub( sea ).length();
	// Raise only the submerged part of the rendered grid. The physical
	// seabed remains in place for diving, collision and the nearby waves.
	// Leave the far surface 14 m below mean sea level inside the overlap so the
	// near water's depth-buffer refraction sees true shallows (0..14 m) without
	// triggering false shallow rings or foam over lifted deep ocean.
	const clearance = smoothstep( 520, 720, distance ).oneMinus().mul( 14 );
	const lift = smoothstep( 300, 420, distance ).mul( above ).mul( depth.sub( clearance ).max( 0 ) );
	material.positionNode = positionGeometry.add( vec3( 0, lift, 0 ) );

	const eye = cameraPosition.sub( positionWorld );
	const dist = eye.length().max( 1e-4 );
	const view = eye.div( dist );
	const up = positionWorld.add( vec3( 0, radius, 0 ) ).normalize();
	const sunUp = smoothstep( - 0.06, 0.21, light.dot( up ) );
	const width = fwidth( depth ).max( 0.015 );
	const wet = smoothstep( width.mul( - 0.5 ), width.mul( 0.5 ), depth );
	const ocean = wet.mul( smoothstep( 300, 410, dist ) ).mul( above );
	const column = depth.max( 0 );

	// Shared GPU iFFT wave spectrum + LEAN slope variance for seamless transition from 350 m to orbit.
	const ripples = createRipples( seed >>> 0 );
	const waves = createOceanWaves( seed >>> 0 );
	const p = positionWorld.xz;
	const seaState = storm.mul( 0.62 ).add( 0.68 );
	const { slope, leanVar, unresolvedCM } = sampleWaveSlopes( waves, p, seaState, storm, dist );
	const normal = up.sub( vec3( slope.x, 0, slope.y ) ).normalize();
	const dndx = dFdx( normal );
	const dndy = dFdy( normal );
	const geoVar = dndx.dot( dndx ).add( dndy.dot( dndy ) ).mul( 0.25 ).min( 0.18 );
	const alpha = float( 0.018 * 0.018 ).add( unresolvedCM ).add( leanVar ).add( geoVar ).clamp( 1e-5, 0.48 ).sqrt();

	// Per-channel Beer-Lambert absorption over the terrain's own seabed colour
	// replaces the flat turquoise coastal halo on distant islands.
	const seabedAlbedo = material.colorNode;
	const bedLit = seabedAlbedo.rgb.mul( up.dot( light ).max( 0 ).mul( 0.65 ).add( 0.35 ) );
	const viewSlope = view.dot( up ).max( 0.16 );
	const opticalCol = column.div( viewSlope );
	const absorption = vec3( BEER_LAMBERT_ABSORPTION[ 0 ], BEER_LAMBERT_ABSORPTION[ 1 ], BEER_LAMBERT_ABSORPTION[ 2 ] );
	const trans = absorption.negate().mul( opticalCol.min( 80 ) ).exp();
	const shelf = smoothstep( 1.2, 16, column ).oneMinus();
	const scatterCol = mix( vec3( 0.005, 0.047, 0.088 ), vec3( 0.011, 0.115, 0.135 ), shelf );
	const inscatter = scatterCol.mul( normal.dot( light ).max( 0 ).mul( 0.52 ).add( 0.68 ) );
	const body = bedLit.mul( trans ).add( inscatter.mul( trans.oneMinus() ) );
	const water = shadeOceanSurface( body, normal, up, light, view, storm, alpha );

	// Subtle shoreline surf attenuated by screen footprint; no periodic whitecap grids at km range.
	const t0 = texture( waves.dispTex, p.mul( 1 / CASCADE_LENGTHS[ 0 ] ) ).depth( 0 ).w;
	const t1 = texture( waves.dispTex, p.mul( 1 / CASCADE_LENGTHS[ 1 ] ) ).depth( 1 ).w;
	const jac = t0.add( t1 ).sub( 1 );
	const grain = texture( ripples, p.mul( 0.019 ).sub( clock.mul( vec2( 0.006, 0.011 ) ) ) ).b.sub( 0.502 );
	const wash = smoothstep( 0, 0.55, column ).oneMinus().mul( 0.36 );
	const foam = spillingFoam( column, clock, grain ).mul( smoothstep( - 0.18, 0.18, grain ) );
	const surf = wash.max( foam ).div( width.mul( 2.4 ).add( 1 ) );
	const capRange = smoothstep( 500, 1400, dist ).oneMinus();
	const caps = smoothstep( 0.14, - 0.42, jac ).mul( smoothstep( - 0.10, 0.26, grain ) )
		.mul( storm.mul( 0.48 ).add( 0.16 ) ).mul( capRange );
	const colour = mix( water, vec3( 0.86, 0.95, 0.94 ), surf.max( caps ) ).mul( sunUp.mul( 0.97 ).add( 0.03 ) );
	material.colorNode = seabedAlbedo.mul( ocean.oneMinus() );
	material.emissiveNode = mix( material.emissiveNode, colour, ocean );

	return { storm, light, above, ripples, waves };

}

export function createWater( { scene, radius, seed, sun, terrain } ) {

	if ( ! terrain.water ) return { update() {}, dispose() {} };

	const clock = uniform( 0 );
	const { storm, light, above: aerial, ripples, waves } = terrain.water;
	// Share the vector. The sun keeps moving while the ship is down.
	light.value = sun;
	const centre = uniform( new THREE.Vector2() );
	const impact = uniform( new THREE.Vector4( 0, 0, 12, 0 ) );
	const seaLevel = ( x, z ) => - ( x * x + z * z ) / ( radius + Math.sqrt( Math.max( 0, radius * radius - x * x - z * z ) ) );
	const spray = createSpray( scene, seed, seaLevel, terrain, impact );

	// A rolling depth map wraps in world space. Walking into the next cell
	// only samples terrain in newly exposed rows and columns.
	const width = 96, spacing = 3;
	const depths = new Uint8ClampedArray( width * width );
	const shore = new THREE.DataTexture( new Uint8Array( depths.buffer ), width, width, THREE.RedFormat );
	shore.wrapS = shore.wrapT = THREE.RepeatWrapping;
	shore.minFilter = shore.magFilter = THREE.LinearFilter;
	let left = Infinity, top = Infinity, revision = terrain.revision;

	function updateShore( x, z ) {

		const u = Math.round( x / spacing ) - width / 2;
		const v = Math.round( z / spacing ) - width / 2;
		if ( revision !== terrain.revision ) left = top = Infinity;
		revision = terrain.revision;
		if ( u === left && v === top ) return;

		for ( let j = v; j < v + width; j ++ ) {

			const row = THREE.MathUtils.euclideanModulo( j, width ) * width;
			const overlap = j >= top && j < top + width;
			const first = overlap && u >= left ? Math.max( u, left + width ) : u;
			const last = overlap && u < left ? Math.min( left, u + width ) : u + width;
			for ( let i = first; i < last; i ++ ) {

				const px = i * spacing, pz = j * spacing;
				const depth = seaLevel( px, pz ) - terrain.heightAt( px, pz );
				depths[ row + THREE.MathUtils.euclideanModulo( i, width ) ] = ( depth + 2 ) * 12;

			}

		}

		left = u;
		top = v;
		shore.needsUpdate = true;

	}

	// A dense central grid grades into a distant skirt. Pin the wave phase
	// to world coordinates while the grid follows the observer.
	const geometry = new THREE.PlaneGeometry( 2, 2, 224, 224 ).rotateX( - Math.PI / 2 );
	const pos = geometry.attributes.position;
	for ( let i = 0; i < pos.count; i ++ ) {

		const x = pos.getX( i ), z = pos.getZ( i );
		const r = Math.max( Math.abs( x ), Math.abs( z ) );
		const scale = 184 + 1700 * r ** 12;
		pos.setXYZ( i, x * scale, 0, z * scale );

	}

	const material = new THREE.MeshBasicNodeMaterial( { side: THREE.DoubleSide, transparent: true, forceSinglePass: true } );
	const point = positionGeometry.xz.add( centre );
	const d2 = point.dot( point );
	const sea = d2.negate().div( d2.negate().add( radius * radius ).max( 0 ).sqrt().add( radius ) );
	const basePos = vec3( point.x, sea, point.y );
	const upV = basePos.add( vec3( 0, radius, 0 ) ).normalize();

	// The sky and collision tests use mean sea level. Let the geometry
	// meet it beneath the eye, retaining the refractive normal at the seam.
	const range = positionGeometry.xz.length();
	const line = smoothstep( 2.6, 9, range );
	const farFade = smoothstep( 240, 440, range ).oneMinus();
	const seaState = storm.mul( 0.62 ).add( 0.68 );

	// Damp vertex waves on dry/ankle-deep beaches inside the rolling depth window.
	const deltaV = point.sub( centre ).abs();
	const coastV = smoothstep( 110, 140, deltaV.x.max( deltaV.y ) ).oneMinus();
	const shoreDepthV = texture( shore, point.div( width * spacing ).add( 0.5 / width ) ).level( 0 ).r.mul( 255 / 12 ).sub( 2 );
	const bedV = mix( 20, shoreDepthV, coastV );
	const shoreDamp = smoothstep( 0.25, 3.2, bedV );

	// Sample the 3-cascade GPU iFFT displacement in the local tangent plane and
	// displace along radial up (with tangent-projected Gerstner choppiness).
	const disp0 = texture( waves.dispTex, point.mul( 1 / CASCADE_LENGTHS[ 0 ] ) ).depth( 0 ).level( 0 );
	const disp1 = texture( waves.dispTex, point.mul( 1 / CASCADE_LENGTHS[ 1 ] ) ).depth( 1 ).level( 0 );
	const disp2 = texture( waves.dispTex, point.mul( 1 / CASCADE_LENGTHS[ 2 ] ) ).depth( 2 ).level( 0 );
	const w1 = smoothstep( 120, 260, range ).oneMinus();
	const w2 = smoothstep( 45, 115, range ).oneMinus();
	const fftDisp = disp0.xyz.add( disp1.xyz.mul( w1 ) ).add( disp2.xyz.mul( w2 ) ).mul( seaState ).mul( farFade ).mul( shoreDamp );

	// A decaying craft splash wave packet travels away from the contact point.
	const age = impact.z;
	const reach = age.mul( 14 ).add( 29 );
	const offset = point.sub( impact.xy );
	const ring = offset.length().sub( reach );
	const force = smoothstep( 0, 0.26, age ).mul( smoothstep( 0.52, 5.2, age ).oneMinus() ).mul( impact.w );
	const crest = ring.mul( 0.062 ).pow2().negate().exp().mul( force );
	const swell = cos( ring.mul( 0.28 ) ).mul( crest ).mul( 1.7 );
	const dispY = fftDisp.y.add( swell ).mul( line );
	const horizRaw = vec3( fftDisp.x, 0, fftDisp.z ).mul( line ).mul( 0.72 );
	const horizTangent = horizRaw.sub( upV.mul( horizRaw.dot( upV ) ) );
	material.positionNode = basePos.add( upV.mul( dispY ) ).add( horizTangent );

	const packetSlope = sin( ring.mul( 0.28 ) ).mul( crest ).mul( - 0.476 ).sub( ring.mul( swell ).mul( 2 * 0.062 ** 2 ) );
	const radial = offset.div( offset.length().max( 1 ) ).mul( packetSlope );
	const vUndisp = varying( point );
	const vWaveH = varying( dispY );
	const vRadial = varying( radial );

	// --- Fragment: curved-planet view geometry & opaque scene depth ---
	const p = positionWorld.xz;
	const eye = cameraPosition.sub( positionWorld );
	const dist = eye.length().max( 1e-4 );
	const view = eye.div( dist );
	const up = positionWorld.add( vec3( 0, radius, 0 ) ).normalize();
	const sunUp = smoothstep( - 0.06, 0.21, light.dot( up ) );

	// Copy the opaque scene colour and depth once per frame before drawing water.
	const sceneColorBase = viewportSharedTexture( screenUV );
	const sceneDepthBase = viewportDepthTexture( screenUV, null, sharedFloatDepth );
	const sampleSceneDepth = coord => {

		const s = sceneDepthBase.sample( coord );
		s.updateBeforeType = THREE.NodeUpdateType.NONE;
		return s;

	};

	const sampleSceneColor = coord => {

		const s = sceneColorBase.sample( coord );
		s.updateBeforeType = THREE.NodeUpdateType.NONE;
		return s;

	};

	// True view-ray distance to the opaque seabed behind this water fragment.
	const waterViewZ = positionView.z.negate().max( 0.01 );
	const viewCos = waterViewZ.div( dist ).clamp( 0.06, 1 );
	const viewSlope = view.dot( up ).max( 0.03 );
	const rawSceneD = sceneDepthBase.r;
	const hasBed = depthHasGeometry( rawSceneD );
	const sceneViewZ = hasBed.select( perspectiveDepthToViewZ( rawSceneD, cameraNear, cameraFar ).negate(), cameraFar );
	const rawThick = sceneViewZ.sub( waterViewZ ).max( 0 ).div( viewCos );

	// --- Fragment: 3-cascade iFFT slopes + LEAN / Cox-Munk roughness ---
	const { slope: fftSlope, leanVar, unresolvedCM } = sampleWaveSlopes( waves, vUndisp, seaState, storm, dist );
	const footprint = fwidth( vUndisp ).length();
	const microResolve = smoothstep( 0.012, 0.085, footprint ).oneMinus();
	const capDetail = texture( ripples, vUndisp.mul( 0.41 ).sub( clock.mul( vec2( - 0.04, 0.07 ) ) ) ).rg.sub( 0.502 );
	const filmCalm = smoothstep( 0.0, 0.9, rawThick ).mul( 0.62 ).add( 0.38 );
	const totalSlope = fftSlope.mul( filmCalm ).add( vRadial ).add( capDetail.mul( microResolve.mul( 0.08 ) ) );
	const normal = up.sub( vec3( totalSlope.x, 0, totalSlope.y ) ).normalize();
	const dndx = dFdx( normal );
	const dndy = dFdy( normal );
	const geoVar = dndx.dot( dndx ).add( dndy.dot( dndy ) ).mul( 0.25 ).min( 0.18 );
	const alpha = float( 0.018 * 0.018 ).add( unresolvedCM ).add( leanVar ).add( geoVar ).clamp( 1e-5, 0.48 ).sqrt();

	// --- Depth-aware Snell refraction with foreground & depth-error rejection ---
	const NoV = normal.dot( view ).clamp( 1e-4, 1 );
	const eta = 0.75;
	const cosT = float( 1 ).sub( float( eta * eta ).mul( float( 1 ).sub( NoV.pow2() ) ) ).max( 0 ).sqrt();
	const bend = cosT.sub( NoV.mul( eta ) );
	const normalUp = normal.dot( up ).max( 0 );
	const waveTilt = normal.sub( up.mul( normalUp ) );
	const camRight = cameraWorldMatrix.mul( vec4( 1, 0, 0, 0 ) ).xyz;
	const camUp = cameraWorldMatrix.mul( vec4( 0, 1, 0, 0 ) ).xyz;
	const nScreen = vec2( waveTilt.dot( camRight ), waveTilt.dot( camUp ).negate() );
	const refractScale = rawThick.mul( 0.34 ).clamp( 0, 2.0 ).mul( bend.add( 0.22 ) ).div( waterViewZ.mul( 0.045 ).add( 0.42 ) );
	const shift = nScreen.mul( refractScale ).mul( 0.32 );
	const maxShift = float( 0.045 );
	const shiftLimited = shift.mul( maxShift.div( maxShift.pow2().add( shift.dot( shift ) ).sqrt() ) );
	const ruv = screenUV.add( shiftLimited ).clamp( vec2( 0.002 ), vec2( 0.998 ) );

	const rawHitD = sampleSceneDepth( ruv ).r;
	const hitHasBed = depthHasGeometry( rawHitD );
	const hitViewZ = hitHasBed.select( perspectiveDepthToViewZ( rawHitD, cameraNear, cameraFar ).negate(), cameraFar );
	// Reject any refracted sample hitting foreground rocks/cliffs above the water or a large depth jump.
	const behindWater = smoothstep( 0.02, 0.14, hitViewZ.sub( waterViewZ ) );
	const spread = rawThick.max( 0.5 );
	const depthErr = hitViewZ.sub( sceneViewZ ).abs();
	const depthAgree = smoothstep( spread.mul( 0.25 ).add( 0.15 ), spread.mul( 0.85 ).add( 0.60 ), depthErr ).oneMinus();
	const edgeOk = smoothstep( 0.46, 0.50, ruv.x.sub( 0.5 ).abs().max( ruv.y.sub( 0.5 ).abs() ) ).oneMinus();
	const keep = behindWater.mul( depthAgree ).mul( edgeOk ).mul( hitHasBed.select( float( 1 ), float( 0 ) ) );

	const baseCol = sceneColorBase.rgb;
	const refrCol = sampleSceneColor( ruv ).rgb;
	const refracted = mix( baseCol, refrCol, keep );

	const hitThick = hitViewZ.sub( waterViewZ ).max( 0 ).div( viewCos );
	const snellFactor = viewSlope.div( float( eta ).mul( viewSlope ).add( bend.mul( normalUp ) ).max( 0.12 ) ).clamp( 0.55, 1 );
	const opticalPath = mix( rawThick, hitThick, keep ).mul( mix( float( 1 ), snellFactor, smoothstep( 0.18, 0.65, viewSlope ) ) );
	const vertDepth = opticalPath.mul( viewSlope );

	// Per-channel Beer-Lambert RGB absorption: red vanishes first, then green, then blue.
	const absorption = vec3( BEER_LAMBERT_ABSORPTION[ 0 ], BEER_LAMBERT_ABSORPTION[ 1 ], BEER_LAMBERT_ABSORPTION[ 2 ] );
	const trans = absorption.negate().mul( opticalPath.min( 80 ) ).exp();

	// Sunlit water volume inscatter + backlit wave-crest subsurface scattering.
	const t0 = texture( waves.dispTex, vUndisp.mul( 1 / CASCADE_LENGTHS[ 0 ] ) ).depth( 0 ).w;
	const t1 = texture( waves.dispTex, vUndisp.mul( 1 / CASCADE_LENGTHS[ 1 ] ) ).depth( 1 ).w;
	const t2 = texture( waves.dispTex, vUndisp.mul( 1 / CASCADE_LENGTHS[ 2 ] ) ).depth( 2 ).w;
	const jac = t0.add( t1 ).add( t2 ).sub( 2 );

	const shelf = smoothstep( 1.2, 16, vertDepth ).oneMinus();
	const scatterCol = mix( vec3( 0.005, 0.047, 0.088 ), vec3( 0.011, 0.115, 0.135 ), shelf );
	const inscatter = scatterCol.mul( normal.dot( light ).max( 0 ).mul( 0.52 ).add( 0.68 ) );
	const crestH = vWaveH.max( 0 );
	const backSun = light.dot( view.negate() ).clamp( 0, 1 );
	const backThin = float( 0.5 ).sub( normal.dot( light ).mul( 0.5 ) ).clamp( 0, 1 );
	const crestComp = smoothstep( 0.12, 0.68, jac ).oneMinus().mul( smoothstep( 0.04, 0.45, crestH ) );
	const sss = vec3( 0.010, 0.16, 0.14 )
		.mul( crestH.mul( backSun.pow( 4 ) ).mul( backThin.pow( 2.5 ) ).mul( 1.5 )
			.add( crestComp.mul( backSun.pow( 3 ).mul( 0.55 ).add( 0.06 ) ) ) )
		.mul( storm.mul( 0.75 ).oneMinus() );

	// refracted is already lit in the opaque pass; scale water emission by sunUp.
	const litScale = sunUp.mul( 0.97 ).add( 0.03 );
	const body = refracted.mul( trans ).add( inscatter.add( sss ).mul( litScale ).mul( trans.oneMinus() ) );
	const shoreSpec = smoothstep( 0.0, 0.28, vertDepth );
	const litSurface = shadeOceanSurface( body, normal, up, light, view, storm, alpha, shoreSpec );
	// Scale only the added reflection/glint by sunUp while keeping refracted seabed brightness intact.
	const surface = mix( body, litSurface, litScale );

	// --- Shore foam, craft splash wake and organic Jacobian whitecaps ---
	const delta = p.sub( centre ).abs();
	const coast = smoothstep( 110, 140, delta.x.max( delta.y ) ).oneMinus()
		.mul( smoothstep( 450, 850, dist ).oneMinus() );
	const seabed = texture( shore, p.div( width * spacing ).add( 0.5 / width ) ).r.mul( 255 / 12 ).sub( 2 );
	const shoreDepth = mix( 20, seabed.add( vWaveH ), coast ).max( 0 );
	// Pixel-accurate water depth from the depth buffer drives shore foam everywhere within view.
	const foamDepth = hasBed.select( vertDepth.min( shoreDepth.add( 1.5 ) ), shoreDepth );

	const fA = texture( ripples, vUndisp.mul( 0.053 ).sub( clock.mul( vec2( 0.014, 0.029 ) ) ) ).b.sub( 0.502 );
	const fB = texture( ripples, vUndisp.yx.mul( 0.173 ).add( clock.mul( vec2( 0.037, - 0.021 ) ) ) ).b.sub( 0.502 );
	const froth = fA.mul( 0.62 ).add( fB.mul( 0.52 ) );
	const swash = spillingFoam( foamDepth, clock, froth );
	const wash = smoothstep( 0.03, 0.28, foamDepth.add( froth.mul( 0.24 ) ) ).oneMinus();
	const bubbles = smoothstep( - 0.20, 0.16, froth );
	const foam = wash.max( swash.mul( 0.52 ) ).mul( bubbles ).mul( 0.78 ).mul( smoothstep( 0.0, 0.04, opticalPath ) );
	const wavefront = p.sub( impact.xy ).length().sub( reach ).add( froth.mul( 11 ) );
	const wake = wavefront.mul( 0.096 ).pow2().negate().exp().mul( force ).mul( bubbles )
		.mul( smoothstep( 0.1, 2, foamDepth ) );
	const capResolve = smoothstep( 0.4, 2.2, footprint ).oneMinus();
	// Suppress open-ocean whitecaps in sheltered shallow water so refracted seabeds stay clear.
	const openWater = smoothstep( 1.4, 6.0, foamDepth );
	const whitecaps = smoothstep( 0.14, - 0.42, jac ).mul( bubbles ).mul( openWater )
		.mul( storm.mul( 0.52 ).add( 0.20 ) ).mul( mix( 0.18, 1.0, capResolve ) );
	const whitewater = foam.max( wake ).max( whitecaps );
	const above = mix( surface, vec3( 0.86, 0.96, 0.95 ).mul( litScale ), whitewater );

	// --- Seen from below: Snell's window + Total Internal Reflection ---
	const transmitted = refract( view.negate(), normal.negate(), 1.333 );
	const skyWindow = smoothstep( 0.6615, 0.76, normal.dot( view ).negate() );
	const sunlight = transmitted.dot( light ).clamp( 0, 1 );
	const zenith = transmitted.dot( up ).clamp( 0, 1 );
	const dome = mix( vec3( 0.47, 0.83, 0.84 ), vec3( 0.095, 0.47, 0.75 ), zenith.sqrt() )
		.add( vec3( 1, 0.93, 0.66 ).mul( sunlight.pow( 420 ).mul( 7 ).add( sunlight.pow( 14 ).mul( 0.66 ) ) ) );
	const underShallows = shoreDepth.mul( - 0.23 ).exp();
	const reflected = mix( vec3( 0.003, 0.066, 0.088 ), vec3( 0.055, 0.28, 0.21 ), underShallows )
		.mul( froth.mul( 0.74 ).add( 1 ) );
	const transmission = vec3( - 0.008, - 0.0022, - 0.0012 ).mul( dist ).exp();
	const refractedSky = dome.mul( transmission ).mul( storm.mul( 0.66 ).oneMinus() );
	const below = mix( mix( reflected, refractedSky, skyWindow ), vec3( 0.49, 0.89, 0.81 ).mul( transmission ), whitewater.mul( 0.53 ) )
		.mul( litScale );

	const colour = frontFacing.select( above, below );
	const waterline = frontFacing.select( smoothstep( 0, 0.035, opticalPath ), smoothstep( 0, 0.32, shoreDepth ) );
	material.colorNode = vec4( colour, waterline );

	// Fade the wave mesh into the common terrain surface. Below water
	// retain the underside of the ocean out to the fog limit.
	const distant = smoothstep( 360, 520, dist ).mul( aerial );
	const edge = smoothstep( 1150, 1750, p.sub( centre ).length() );
	material.opacityNode = materialOpacity.mul( distant.oneMinus() ).mul( edge.oneMinus() );
	material.alphaTest = 0.0001;
	const ocean = new THREE.Mesh( geometry, material );
	ocean.name = 'Ocean waves';
	ocean.renderOrder = 1;
	ocean.frustumCulled = false;
	scene.add( ocean );

	let inRange = true;
	let fadeAmount = 1;
	let lastDt = 0.016;

	// Run the GPU iFFT compute passes right before the scene draws both distant
	// terrain water and the near wave mesh. Skip when faded out in deep orbit.
	const prevBeforeRender = scene.onBeforeRender;
	const runWaveCompute = function ( renderer, targetScene, camera, renderTarget ) {

		if ( fadeAmount > 0 ) waves.step( renderer, clock.value, storm.value, lastDt );
		if ( prevBeforeRender ) prevBeforeRender.call( this, renderer, targetScene, camera, renderTarget );

	};

	scene.onBeforeRender = runWaveCompute;

	function setFade( amount ) {

		fadeAmount = amount;
		ocean.visible = amount > 0 && inRange;
		material.opacity = amount;

	}

	function update( x, z, altitude, time, craft, weather = 0 ) {

		const dt = THREE.MathUtils.clamp( craft?.dt ?? time - clock.value, 0, 0.1 );
		lastDt = dt;
		spray.update( craft, dt );
		clock.value = time;
		storm.value = weather;
		centre.value.set( x, z );
		inRange = altitude < 550;
		if ( inRange ) updateShore( x, z );

	}

	function dispose() {

		if ( scene.onBeforeRender === runWaveCompute ) scene.onBeforeRender = prevBeforeRender;
		spray.dispose();
		ocean.removeFromParent();
		geometry.dispose();
		material.dispose();
		shore.dispose();
		waves.dispose();

	}

	return { setFade, update, dispose };

}
