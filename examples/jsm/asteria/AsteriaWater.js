import * as THREE from 'three/webgpu';
import {
	attribute, cameraPosition, cameraWorldMatrix, cos, frontFacing, fwidth, materialOpacity, mix, positionGeometry,
	positionWorld, refract, sin, smoothstep, texture, uniform, uv, varying, vec2, vec3, vec4
} from 'three/tsl';

// Integer wave vectors give a seamless square tile. Store surface derivatives
// alongside the height so distant ripples filter out in the same mip chain.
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

// The same long-wave field spans the detailed mesh and the terrain rings.
// Its mip-filtered blue channel carries signed height, the other two slope.
function seaSwell( ripples, p, clock ) {

	return texture( ripples, p.mul( 0.00083 ).sub( clock.mul( vec2( 0.0016, 0.0051 ) ) ) ).rgb.sub( 0.502 );

}

// Shallow breakers lose contrast as their wavelength drops below a pixel.
// Depth decreases towards land, so adding elapsed time rolls surf onshore.
function spillingFoam( depth, clock, grain ) {

	const band = smoothstep( 0.28, 3.6, depth ).oneMinus();
	const phase = depth.mul( 3.2 ).add( clock.mul( 1.65 ) ).add( grain.mul( 4.4 ) );
	const resolve = smoothstep( 0.65, 3, fwidth( phase ) ).oneMinus();
	const roller = smoothstep( 0.42, 0.98, sin( phase ) );
	return band.mul( mix( 0.22, roller, resolve ) );

}

export function oceanColour( shallows, normal, up, light, view, eye, storm, compression, tint = null ) {

	const body = tint ?? mix( vec3( 0.005, 0.047, 0.088 ), vec3( 0.044, 0.36, 0.31 ), shallows );
	const diffuse = body.mul( normal.dot( light ).max( 0 ).mul( 0.61 ).add( 0.66 ) );

	// The reflected sky is analytic, with a broad aureole and much narrower
	// sun glitter. Mip-filtered gradients keep subpixel waves from sparkling.
	const facing = normal.dot( view ).clamp( 0, 1 );
	const reflection = normal.mul( facing.mul( 2 ) ).sub( view );
	const spec = reflection.dot( light ).clamp( 0, 1 );
	const elevation = reflection.dot( up ).clamp( 0, 1 );
	const horizon = mix( vec3( 0.39, 0.60, 0.77 ), vec3( 1.36, 0.80, 0.43 ), spec.pow( 5 ) );
	const sky = mix( mix( horizon, vec3( 0.045, 0.21, 0.46 ), elevation.sqrt() ),
		vec3( 0.14, 0.19, 0.25 ), storm.mul( 0.82 ) );
	// Water-air reflectance at normal incidence. Widen and dim the
	// solar glint as its footprint falls below the ripple mip chain.
	const f0 = ( ( 1.333 - 1 ) / ( 1.333 + 1 ) ) ** 2;
	const fresnel = facing.oneMinus().pow( 5 ).mul( 1 - f0 ).add( f0 );
	const blur = smoothstep( 24, 290, eye.length() ).mul( 4 ).add( storm.mul( 1.8 ) ).add( 1 );
	const glitter = spec.pow( blur.reciprocal().mul( 880 ) ).mul( 4.8 ).div( blur ).add( spec.pow( 88 ).mul( 0.25 ) )
		.mul( storm.mul( 0.9 ).oneMinus() );

	// Thin crests transmit blue-green light most strongly when backlit.
	// Attenuate this lobe under cloud and keep the reflected sky intact.
	const crest = smoothstep( 0.018, 0.15, compression );
	const through = view.dot( light ).negate().clamp( 0, 1 ).pow2().mul( 0.78 ).add( 0.22 );
	const scatter = vec3( 0.008, 0.23, 0.19 ).mul( crest ).mul( through ).mul( storm.mul( 0.72 ).oneMinus() );
	return mix( diffuse.add( scatter ), sky, fresnel ).add( vec3( 1, 0.84, 0.66 ).mul( glitter ) );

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
	// Leave the far surface below mean sea level inside the blend.
	// Otherwise its triangles fight the fading wave grid for depth.
	const clearance = smoothstep( 520, 700, distance ).oneMinus().mul( 1.5 );
	const lift = smoothstep( 240, 360, distance ).mul( above ).mul( depth.sub( clearance ).max( 0 ) );
	material.positionNode = positionGeometry.add( vec3( 0, lift, 0 ) );

	const eye = cameraPosition.sub( positionWorld );
	const up = positionWorld.add( vec3( 0, radius, 0 ) ).normalize();
	const sunUp = smoothstep( - 0.06, 0.21, light.dot( up ) );
	const width = fwidth( depth ).max( 0.015 );
	const wet = smoothstep( width.mul( - 0.5 ), width.mul( 0.5 ), depth );
	const ocean = wet.mul( smoothstep( 240, 350, eye.length() ) ).mul( above );
	const column = depth.max( 0 );
	const shallows = column.mul( - 0.16 ).exp().mul( 0.68 ).add( column.mul( - 0.028 ).exp().mul( 0.32 ) );
	// Sample larger swells beyond the wave mesh. The existing slope
	// texture has a mip chain, so the highlights soften into the horizon.
	const ripples = createRipples( seed >>> 0 );
	const p = positionWorld.xz;
	const swell = seaSwell( ripples, p, clock );
	const wind = texture( ripples, p.yx.mul( 0.0061 ).add( swell.xy.mul( 0.16 ) ).sub( clock.mul( vec2( 0.009, 0.022 ) ) ) ).rgb.sub( 0.502 );
	const slope = swell.xy.mul( 0.11 ).add( wind.yx.mul( 0.18 ) ).mul( storm.mul( 0.5 ).add( 1 ) );
	const normal = up.sub( vec3( slope.x, 0, slope.y ) ).normalize();
	const water = oceanColour( shallows, normal, up, light, eye.normalize(), eye, storm, swell.z.mul( 0.32 ) );
	const grain = swell.z.mul( 0.48 ).add( wind.z );
	const wash = smoothstep( 0, 0.6, column ).oneMinus().mul( 0.46 );
	const foam = spillingFoam( column, clock, grain ).mul( smoothstep( - 0.23, 0.14, grain ) );
	const surf = wash.max( foam ).div( width.mul( 2 ).add( 1 ) );
	const caps = smoothstep( 0.29, 0.47, grain ).mul( storm.mul( 0.31 ).add( 0.17 ) );
	const colour = mix( water, vec3( 0.86, 0.96, 0.95 ), surf.max( caps ) ).mul( sunUp.mul( 0.97 ).add( 0.03 ) );
	material.colorNode = material.colorNode.mul( ocean.oneMinus() );
	material.emissiveNode = mix( material.emissiveNode, colour, ocean );

	return { storm, light, above, ripples };

}

export function createWater( { scene, radius, seed, sun, terrain } ) {

	if ( ! terrain.water ) return { update() {}, dispose() {} };

	const clock = uniform( 0 );
	const { storm, light, above: aerial, ripples } = terrain.water;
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
	// The sky and collision tests use mean sea level. Let the geometry
	// meet it beneath the eye, retaining the refractive normal at the seam.
	const range = positionGeometry.xz.length();
	const line = smoothstep( 2.6, 9, range );
	const fade = smoothstep( 82, 128, range ).oneMinus();
	const phase = ( seed >>> 0 ) / 4294967296 * Math.PI * 2;

	// The wind follows the cloud layer. Store the two analytic slopes
	// together with displacement, so changing wavelength keeps both in sync.
	function wave( dx, dz, wavelength, amplitude, shift ) {

		const k = 2 * Math.PI / wavelength;
		const direction = vec2( dx, dz ).mul( k / Math.hypot( dx, dz ) );
		const angle = point.dot( direction ).sub( clock.mul( Math.sqrt( 9.81 * k ) ) ).add( phase + shift );
		const h = sin( angle );
		const steepness = storm.mul( 0.09 ).add( 0.1 );
		const slope = cos( angle ).mul( h.mul( steepness ).mul( 2 ).add( 1 ) );
		// w accumulates the first-order horizontal compression k A sin(phase).
		// A short wave can break on a swell even where absolute height is low.
		return vec4( direction.mul( slope ), h.add( h.pow2().sub( 0.5 ).mul( steepness ) ), h.mul( k ) ).mul( amplitude );

	}

	const swellFade = smoothstep( 135, 230, range ).oneMinus();
	const waves = wave( 0.94, 0.34, 49, 0.32, 0.4 ).mul( swellFade )
		.add( wave( 0.83, 0.56, 19, 0.19, 2.7 ).add( wave( 0.99, - 0.17, 10, 0.079, 1.4 ) )
			.add( wave( 0.36, 0.933, 6, 0.032, 4.7 ) ).mul( fade ) )
		.mul( storm.mul( 0.85 ).add( 1 ) );
	// A decaying wave packet travels away from the original contact point.
	const age = impact.z;
	const reach = age.mul( 14 ).add( 29 );
	const offset = point.sub( impact.xy );
	const ring = offset.length().sub( reach );
	const force = smoothstep( 0, 0.26, age ).mul( smoothstep( 0.52, 5.2, age ).oneMinus() ).mul( impact.w );
	const crest = ring.mul( 0.062 ).pow2().negate().exp().mul( force );
	const swell = cos( ring.mul( 0.28 ) ).mul( crest ).mul( 1.7 );
	const displacement = waves.z.add( swell ).mul( line );
	material.positionNode = vec3( point.x, sea.add( displacement ), point.y );

	const p = positionWorld.xz;
	const eye = cameraPosition.sub( positionWorld );
	const view = eye.normalize();
	const coarse = texture( ripples, p.yx.mul( 0.036 ).sub( clock.mul( vec2( 0.017, 0.054 ) ) ) ).rgb.sub( 0.502 );
	const fine = texture( ripples, p.mul( 0.156 ).sub( clock.mul( vec2( 0.069, 0.023 ) ) ).add( coarse.xy.mul( 0.047 ) ) ).rgb.sub( 0.502 );
	const capillary = texture( ripples, p.yx.mul( 0.57 ).sub( clock.mul( vec2( - 0.05, 0.087 ) ) ) ).rg.sub( 0.502 );
	const wind = coarse.yx.mul( 0.28 ).add( fine.xy.mul( 0.20 ) ).add( capillary.yx.mul( 0.12 ) )
		.mul( storm.mul( 0.5 ).add( 1 ) );
	const up = positionWorld.add( vec3( 0, radius, 0 ) ).normalize();
	const packetSlope = sin( ring.mul( 0.28 ) ).mul( crest ).mul( - 0.476 ).sub( ring.mul( swell ).mul( 2 * 0.062 ** 2 ) );
	const radial = offset.div( offset.length().max( 1 ) ).mul( packetSlope );
	const longWave = seaSwell( ripples, p, clock );
	const resolved = varying( fade );
	const slope = varying( waves.xy );
	const tangent = slope.add( varying( radial ) ).add( wind ).add( longWave.xy.mul( resolved.oneMinus().mul( 0.11 ) ) );
	const normal = up.sub( vec3( tangent.x, 0, tangent.y ) ).normalize();

	// Treat shallow sand and deeper water separately. The sample window
	// fades to open ocean before its wrapped edges enter the image.
	const delta = p.sub( centre ).abs();
	const coast = smoothstep( 110, 140, delta.x.max( delta.y ) ).oneMinus()
		.mul( smoothstep( 450, 850, eye.length() ).oneMinus() );
	const seabed = texture( shore, p.div( width * spacing ).add( 0.5 / width ) ).r.mul( 255 / 12 ).sub( 2 );
	const depth = mix( 20, seabed.add( varying( displacement ) ), coast ).max( 0 );
	const shallows = depth.mul( - 0.23 ).exp();
	const sunUp = smoothstep( - 0.06, 0.21, light.dot( up ) );
	const compression = varying( waves.w );
	const ridges = mix( longWave.z.mul( 0.32 ), compression, resolved );
	const surface = oceanColour( shallows, normal, up, light, view, eye, storm, ridges );

	// Move the breaker towards the beach as time advances. A second
	// irregular strand remains at the waterline when the wave retreats.
	const froth = coarse.z.mul( 0.68 ).add( fine.z.mul( 0.47 ) );
	const swash = spillingFoam( depth, clock, froth );
	const wash = smoothstep( 0.095, 0.55, depth.add( froth.mul( 0.44 ) ) ).oneMinus();
	const bubbles = smoothstep( - 0.26, 0.11, froth );
	const foam = wash.max( swash.mul( 0.8 ) ).mul( bubbles ).mul( 0.94 );
	const wavefront = p.sub( impact.xy ).length().sub( reach ).add( froth.mul( 11 ) );
	const wake = wavefront.mul( 0.096 ).pow2().negate().exp().mul( force ).mul( bubbles )
		.mul( smoothstep( 0.1, 2, depth ) );
	// Reconstruct a short-lived foam trail without a screen-space history
	// buffer. The slope along the wind approximates the cosine quadrature
	// of compression, so shifting phase back by ~0.8 rad leaves a pale wake.
	const trail = compression.mul( 0.7 ).add( slope.dot( vec2( 0.9, 0.436 ) ).mul( 0.714 ) );
	const breakup = froth.mul( 0.19 );
	const fresh = smoothstep( 0.095, 0.191, compression.add( breakup ) );
	const faded = smoothstep( 0.10, 0.183, trail.add( breakup ) ).mul( 0.42 );
	const whitecaps = fresh.max( faded ).mul( bubbles ).mul( storm.mul( 0.35 ).add( 0.49 ) );
	const whitewater = foam.max( wake ).max( whitecaps );
	const above = mix( surface, vec3( 0.86, 0.96, 0.95 ), whitewater );

	// Snell's window: rays outside the water-to-air critical angle return
	// into the sea. Sample an analytic sky through the moving wave normals.
	const transmitted = refract( view.negate(), normal.negate(), 1.333 );
	const skyWindow = smoothstep( 0.6615, 0.76, normal.dot( view ).negate() );
	const sunlight = transmitted.dot( light ).clamp( 0, 1 );
	const zenith = transmitted.dot( up ).clamp( 0, 1 );
	const dome = mix( vec3( 0.47, 0.83, 0.84 ), vec3( 0.095, 0.47, 0.75 ), zenith.sqrt() )
		.add( vec3( 1, 0.93, 0.66 ).mul( sunlight.pow( 420 ).mul( 7 ).add( sunlight.pow( 14 ).mul( 0.66 ) ) ) );
	const reflected = mix( vec3( 0.003, 0.066, 0.088 ), vec3( 0.055, 0.28, 0.21 ), shallows )
		.mul( froth.mul( 0.74 ).add( 1 ) );
	// Align the underside of the window with the volume shafts. Red
	// attenuates fastest along the path back to the submerged observer.
	const path = eye.length();
	const transmission = vec3( - 0.008, - 0.0022, - 0.0012 ).mul( path ).exp();
	const refractedSky = dome.mul( transmission ).mul( storm.mul( 0.66 ).oneMinus() );
	const below = mix( mix( reflected, refractedSky, skyWindow ), vec3( 0.49, 0.89, 0.81 ).mul( transmission ), whitewater.mul( 0.53 ) );
	const colour = frontFacing.select( above, below ).mul( sunUp.mul( 0.97 ).add( 0.03 ) );
	material.colorNode = vec4( colour, smoothstep( 0, 0.32, depth ) );

	// Fade the wave mesh into the common terrain surface. Below water
	// retain the underside of the ocean out to the fog limit.
	const distant = smoothstep( 360, 520, eye.length() ).mul( aerial );
	const edge = smoothstep( 1150, 1750, p.sub( centre ).length() );
	material.opacityNode = materialOpacity.mul( distant.oneMinus() ).mul( edge.oneMinus() );
	material.alphaTest = 0.0001;
	const ocean = new THREE.Mesh( geometry, material );
	ocean.name = 'Ocean waves';
	ocean.renderOrder = 1;
	ocean.frustumCulled = false;
	scene.add( ocean );

	let inRange = true;

	function setFade( amount ) {

		ocean.visible = amount > 0 && inRange;
		material.opacity = amount;

	}

	function update( x, z, altitude, time, craft, weather = 0 ) {

		const dt = THREE.MathUtils.clamp( craft?.dt ?? time - clock.value, 0, 0.1 );
		spray.update( craft, dt );
		clock.value = time;
		storm.value = weather;
		centre.value.set( x, z );
		inRange = altitude < 550;
		if ( inRange ) updateShore( x, z );

	}

	function dispose() {

		spray.dispose();
		ocean.removeFromParent();
		geometry.dispose();
		material.dispose();
		shore.dispose();

	}

	return { setFade, update, dispose };

}
