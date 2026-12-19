import { createWeather } from './AsteriaWeather.js';
import * as THREE from 'three/webgpu';
import {
	Fn, mix, smoothstep, varying, wgslFn, uniform, texture3D, positionGeometry, positionView, uv, cameraWorldMatrix, cameraNear, cameraFar,
	perspectiveDepthToViewZ, screenUV, viewportDepthTexture, vec3, vec4, instanceIndex, instancedArray
} from 'three/tsl';

const sharedFloatDepth = new THREE.DepthTexture( 1, 1, THREE.FloatType );
const depthHasGeometry = Fn( ( [ d ], builder ) => builder.renderer.reversedDepthBuffer ? d.greaterThan( 1e-6 ) : d.lessThan( 0.999999 ) );

// A periodic 3D weather field, baked once per landing. Sampling the same
// volume from above and below also keeps distant clouds fixed during flight.
function weatherField( random ) {

	const n = 64;
	const field = new Uint8Array( n ** 3 );
	const noise = new Float32Array( n ** 3 );
	for ( let step = 16; step >= 1; step /= 2 ) {

		const cells = n / step, mask = cells - 1;
		const grid = Float32Array.from( { length: cells ** 3 }, random );
		const weight = 0.45 * ( step / 16 ) ** 0.72;
		const linear = ( a, b, t ) => a + t * ( b - a );
		const fade = x => x * x * ( 3 - 2 * x );
		for ( let k = 0, i = 0; k < n; k ++ ) {

			const z = Math.floor( k / step ), w = fade( k / step - z );
			for ( let j = 0; j < n; j ++ ) {

				const y = Math.floor( j / step ), v = fade( j / step - y );
				const a = ( z * cells + y ) * cells;
				const b = ( z * cells + ( y + 1 & mask ) ) * cells;
				const c = ( ( z + 1 & mask ) * cells + y ) * cells;
				const d = ( ( z + 1 & mask ) * cells + ( y + 1 & mask ) ) * cells;
				for ( let h = 0; h < n; h ++ ) {

					const x = Math.floor( h / step ), r = x + 1 & mask, u = fade( h / step - x );
					const lo = linear( linear( grid[ a + x ], grid[ a + r ], u ), linear( grid[ b + x ], grid[ b + r ], u ), v );
					const hi = linear( linear( grid[ c + x ], grid[ c + r ], u ), linear( grid[ d + x ], grid[ d + r ], u ), v );
					noise[ i ++ ] += weight * ( linear( lo, hi, w ) - 0.5 );

				}

			}

		}

	}

	for ( let i = 0; i < field.length; i ++ ) field[ i ] = Math.min( 255, Math.max( 0, 128 + 500 * noise[ i ] ) );
	const map = new THREE.Data3DTexture( field, n, n, n );
	map.format = THREE.RedFormat;
	map.minFilter = map.magFilter = THREE.LinearFilter;
	map.wrapS = map.wrapT = map.wrapR = THREE.RepeatWrapping;
	map.needsUpdate = true;
	return map;

}

// Keep the orbital image (including transits, limb shading and colour)
// visible through daylight haze. Only the scattered halo is added here.
const aureole = wgslFn( `
fn stellarHaze(ray:vec3f, up:vec3f, star:vec4f, tint:vec3f) -> vec4f {
	let d = normalize(ray);
	let pixels = max(0.0001, length(fwidth(d))*0.5);
	let separation = length(d-star.xyz);
	let radius = 2.0*sin(0.5*asin(star.w));
	let coverage = min(1.0, radius*radius/(pixels*pixels));
	let disc = 1.0-smoothstep(radius-pixels*0.9,radius+pixels*0.5,separation);
	let glare = max(0.0,dot(d,star.xyz));
	let dusk = 1.0-smoothstep(0.0,0.32,dot(star.xyz,up));
	let light = tint*mix(vec3f(1.0),vec3f(1.0,0.32,0.09),dusk);
	let halo = 0.05*pow(glare,6.0)+0.12*pow(glare,32.0)+0.42*pow(glare,410.0);
	return vec4f(light*halo*coverage,disc);
}
` );

const air = wgslFn( `
fn coastalSky(ray:vec3f, up:vec3f, sun:vec3f, blue:vec3f, horizon:vec3f, state:vec4f, weather:vec4f, stars:vec4f) -> vec4f {
	let d = normalize(ray);
	let mu = dot(d,up);
	let h = max(0.0, state.x);
	let r = state.y;
	let scatter = state.z;
	let alignment = clamp(dot(d,sun),-1.0,1.0);
	let glare = max(0.0,alignment);
	let daylight = smoothstep(-0.13,0.08,dot(up,sun));
	let eye = h+r;
	let tangent = eye*sqrt(max(0.0,1.0-mu*mu))-r;
	let nearest = select(h,max(0.0,tangent),mu < 0.0);
	let optical = exp(-nearest/8150.0)*scatter;
	// Air mass falls off smoothly above the horizon. A step here once drew
	// a dark band with stars in it across the daytime sky.
	let path = min(7.0,1.0/(max(0.0,mu)+0.143));
	let visible = 1.0-exp(-optical*path*3.7);
	let edge = exp(-max(0.0,mu)*4.3);
	let dusk = pow(1.0-clamp(abs(dot(sun,up))*3.3,0.0,1.0),2.0);
	let haze = mix(horizon,vec3f(1.25,0.36,0.092),dusk*(0.32+0.63*glare));
	let zenith = mix(blue,vec3f(0.008,0.028,0.11),smoothstep(500.0,15500.0,h));
	// Starlight and airglow are all that is left of the sky by midnight.
	var sky = mix(vec3f(0.0035,0.0062,0.0135)*(0.6+edge),mix(zenith,haze,edge),0.004+0.996*daylight);
	sky += stars.rgb;
	let storm = weather.x * (1.0-smoothstep(1800.0,6500.0,h));
	sky = mix(sky,(vec3f(0.047,0.072,0.126)+vec3f(0.13,0.143,0.15)*edge)*(0.035+0.965*daylight),storm*0.94);
	sky += vec3f(0.48,0.65,1.0)*weather.y*(0.1+pow(glare,6.0));
	// RGB is scattered radiance. Alpha is the fraction of the actual
	// stellar background lost to the atmosphere along this direction.
	let twilight = smoothstep(-0.21,0.015,dot(up,sun));
	// No star outshines a bright sky, however thin the air.
	let bright = dot(sky*visible,vec3f(0.2126,0.7152,0.0722));
	let transmission = mix(exp(-0.19*optical*path),1.0-visible,twilight)*(1.0-0.95*storm)*(1.0-0.94*smoothstep(0.015,0.16,bright));
	let fade = 1.0-smoothstep(60000.0,165000.0,h);
	let direct = min(1.0,stars.a)*(1.0-0.98*storm)*exp(-0.035*optical*path);
	return vec4f(sky*visible, 1.0-transmission)*fade*(1.0-direct);
}
` );

// Keep the depth test no further than the front of the cloud deck, so it
// never cuts off cloud in front of hills. The march itself stops at the
// ground, so the deck fades into a slope instead of ending in a line.
// The few metres of floor keep the shell past the near plane.
const cloudShell = wgslFn( `
fn coastalCloudShell(ray:vec3f, up:vec3f, state:vec4f, weather:vec4f) -> vec3f {
	let mu = dot(ray,up);
	let base = 1250.0-480.0*weather.x;
	let top = 3200.0+1400.0*weather.x;
	let gap = max(0.0,max(base-state.x,state.x-top));
	let dist = gap/sqrt(mu*mu+0.0225+gap/state.y);
	return ray*max(8.0,dist);
}
` );

const vapour = wgslFn( `
fn coastalVapour(ray:vec3f, up:vec3f, sun:vec3f, eye:vec3f, horizon:vec3f, pigment:vec3f, state:vec4f, weather:vec4f,
	flow:vec2f, limit:f32, cloud:texture_3d<f32>, cloudSampler:sampler) -> vec4f {
	let d = normalize(ray);
	let mu = dot(up,d);
	let h = max(0.0,state.x);
	let radius = state.y;
	let b = (radius+h)*mu;
	let storm = weather.x;
	let flash = weather.y;
	let wind = vec3f(flow.x,0.0,flow.y)*weather.z;
	let cover = weather.w;
	let base = 1250.0-480.0*storm;
	let top = 3200.0+1400.0*storm;
	let height = top-base;
	let bottomOffset = (base-h)*(2.0*radius+base+h);
	let topOffset = (top-h)*(2.0*radius+top+h);
	let lower = b*b+bottomOffset;
	let upper = b*b+topOffset;
	let light = max(0.0,dot(sun,d));
	let glow = pow(light,12.0);
	let day = 0.026+0.974*smoothstep(-0.16,0.12,dot(sun,up));
	let lowSun = mix(vec3f(1.45,0.48,0.2),vec3f(1.0,0.97,0.93),smoothstep(-0.01,0.44,dot(sun,up)));
	// Once the last red light has gone, clouds keep only faint starlight.
	let warm = mix(vec3f(0.34,0.46,0.78),lowSun,smoothstep(-0.2,-0.07,dot(sun,up)));
	// Solve the shell intersections without subtracting planet-sized
	// distances at the instant the camera crosses either cloud boundary.
	let bottomRoot = max(1.0,abs(b)+sqrt(max(0.0,lower)));
	let topRoot = max(1.0,abs(b)+sqrt(max(0.0,upper)));
	let fromBelow = select(bottomOffset/bottomRoot,bottomRoot,b<0.0);
	let fromAbove = select(0.0,-topOffset/topRoot,b<0.0);
	// The first 340 m stay clear so the chase camera's ship shows inside the
	// deck. Cloud then thickens from nothing, so the ground never meets a line.
	let first = max(340.0,select(fromAbove,fromBelow,h<base));
	let exitTop = select(topOffset/topRoot,topRoot,b<0.0);
	// Air behind the ground or the ship holds no cloud that can be seen.
	let last = min(limit,select(exitTop,-bottomOffset/bottomRoot,b<0.0 && lower>=0.0 && h>=base));
	let beyond = max(0.0,h-top);
	let rangeFade = 1.0-smoothstep(85000.0,280000.0,h);
	let groundMask = mix(smoothstep(0.024,0.22,mu),1.0,smoothstep(500.0,base,h));
	let span = min(21000.0,max(0.0,last-first));
	let reach = 1.0-smoothstep(31000.0,89000.0,first-beyond);
	var total = 0.0;
	var lit = vec3f(0.0);
	let fine = 1.0-smoothstep(26000.0,120000.0,first);
	if(upper>0.0 && span>0.0 && reach>0.0 && groundMask>0.0){
		let ds = span/11.0;
		let fade = rangeFade*groundMask*reach;
		let density = 0.0025+0.0038*storm;
		for(var i=0;i<11;i++){
			let t = first + (f32(i)+0.5)*ds;
			let world = eye + d*t;
			let delta = t*(2.0*b+t);
			let h1 = h + delta/(radius+h+sqrt(max(0.0,(radius+h)*(radius+h)+delta)));
			let u = clamp((h1-base)/height,0.0,1.0);
			// Anchor the weather front to each sample, so entering the deck
			// never drags the cloud shape along with the view midpoint.
			let front = textureSampleLevel(cloud,cloudSampler,(world-wind)/195000.0,0.0).r-0.5;
			let coord = (world-wind)/vec3f(27200.0,14200.0,24100.0) + front*vec3f(0.38,0.12,-0.28);
			let broad = textureSampleLevel(cloud,cloudSampler,coord,0.0).r;
			let detail = textureSampleLevel(cloud,cloudSampler,coord.zxy*3.83+vec3f(0.2,0.6,0.7),0.0).r;
			let low = smoothstep(0.0,0.18,u);
			let envelope = low*(1.0-smoothstep(0.37,1.0,u));
			let body = broad*0.75+detail*0.25+0.29*storm+cover+0.69*front-0.24*(1.0-envelope);
			if(body>0.13 && envelope>0.0){
				let erosion = textureSampleLevel(cloud,cloudSampler,coord.yzx*14.71+vec3f(0.31),0.0).r;
				let f = smoothstep(0.405,0.71,body+0.19*fine*(erosion-0.5))*envelope;
				let alpha = 1.0-exp(-ds*density*f);
				let cap = textureSampleLevel(cloud,cloudSampler,coord + sun*0.044,0.0).r;
				// Billows facing the sun shine and the hollows between them do
				// not. Without that a deck seen from above is one white sheet.
				let direct = clamp((broad-cap)*2.9+(detail-0.5)*1.25+u*0.62+0.2,0.0,1.0)*(1.0-0.68*storm);
				let shadow = mix(vec3f(0.23,0.31,0.44),vec3f(0.036,0.058,0.096),storm);
				let rim = glow*(1.0-0.65*f)*(1.0-0.92*storm);
				var col = (shadow+warm*(direct*0.8+rim))*pigment*day;
				col += flash*vec3f(0.54,0.69,1.0)*(0.25+direct+glow);
				let haze = smoothstep(4500.0,62000.0,t-beyond);
				col = mix(col,horizon*day,haze*0.83);
				lit += col*alpha*(1.0-total);
				total += alpha*(1.0-total);
				if(total>0.985){break;}
			}
		}
		lit *= fade;
		total *= fade;
	}
	// Sheared high-altitude ice strands move faster than the lower cloud deck.
	// Integrate the visible fraction of a finite veil instead of flipping
	// an infinitely thin plane from overhead to underfoot in a single frame.
	let through = smoothstep(7400.0,9200.0,h);
	let fraction = mix(1.0-through,through,smoothstep(-0.06,0.06,-mu));
	let iceHeight = 0.5*(clamp(h,7400.0,9200.0) + mix(7400.0,9200.0,smoothstep(-0.06,0.06,mu)));
	let iceOffset = (iceHeight-h)*(2.0*radius+iceHeight+h);
	let high = b*b+iceOffset;
	let tHigh = abs(iceOffset)/max(1.0,abs(b)+sqrt(max(0.0,high)));
	if(high>0.0 && fraction>0.0 && tHigh<limit && tHigh<max(0.0,h-8300.0)+115000.0){
		let p = (eye+d*tHigh-wind*3.6)/vec3f(83500.0,36000.0,25200.0);
		let v = textureSampleLevel(cloud,cloudSampler,p,0.0).r;
		let w = textureSampleLevel(cloud,cloudSampler,p*5.3+vec3f(v*0.35),0.0).r;
		let a = smoothstep(0.48,0.92,v*0.70+w*0.30)*fraction*rangeFade*groundMask*0.41*(1.0-smoothstep(52000.0,115000.0,tHigh-max(0.0,h-8300.0)));
		let ice = mix(horizon,vec3f(1.0,0.98,0.97)*pigment,0.68)*day;
		lit += (ice*(1.0-total)+through*(ice*total-lit))*a;
		total += a*(1.0-total);
	}
	if(flash>0.0 && d.z < -0.3 && h < base && mu > 0.002 && mu < 0.245){
		let y = d.y / -d.z;
		let off = d.x / -d.z - 0.35*sin(floor(weather.z/9.0)*3.6+state.w);
		let path = off + y*0.26 + 0.010*sin(y*51.0) + 0.0035*sin(y*203.0) + 0.0016*sin(y*417.0);
		let fork = abs(path-abs(y-0.125)*0.55-0.003*sin(y*241.0));
		let bolt = min(abs(path),fork*2.5);
		let strength = flash*(1.0-smoothstep(0.12,0.23,y))*smoothstep(0.002,0.018,y);
		let voltage = strength*(exp(-bolt*780.0)+0.16*exp(-abs(path)*43.0));
		lit += vec3f(2.9,3.3,4.7)*voltage;
		total = max(total,min(1.0,voltage));
	}
	return vec4f(lit/max(0.0001,total),total);
}
` );

function rainfall( weather, eye, random, flow ) {

	const count = 3100;
	const drops = new Float32Array( count * 4 );
	for ( let i = 0; i < drops.length; i ++ ) drops[ i ] = random();
	const phase = instancedArray( drops, 'vec4' ).toReadOnly().element( instanceIndex );
	const box = vec3( 24, 17, 24 );
	const velocity = vec3( flow.x.mul( 0.36 ), - 16, flow.y.mul( 0.36 ) );
	const wind = velocity.mul( weather.z ).mul( phase.w.mul( 0.3 ).add( 0.83 ) );
	const center = phase.xyz.add( wind.sub( eye ).div( box ) ).fract().sub( 0.5 ).mul( box );
	const len = phase.w.mul( 0.35 ).add( 0.22 );
	const side = cameraWorldMatrix.mul( vec4( 1, 0, 0, 0 ) ).xyz;
	const m = new THREE.MeshBasicNodeMaterial( { transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide } );
	m.forceSinglePass = true;
	m.positionNode = center.add( side.mul( positionGeometry.x.mul( 0.012 ) ) ).add( velocity.div( - 16 ).mul( positionGeometry.y.mul( len ) ) );
	m.colorNode = vec3( 0.7, 0.83, 1 );
	m.opacityNode = uv().y.oneMinus().mul( 0.62 ).mul( weather.x );
	const mesh = new THREE.Mesh( new THREE.PlaneGeometry(), m );
	mesh.count = count;
	mesh.name = 'Wind-driven rain';
	return mesh;

}

// Integrate refracted sun in two depth-tested intervals. A nearby hull can
// receive the first veil of scattered light without drawing the far one over it.
// Project samples back to moving surface waves in planet-local metres.
const scatterWater = wgslFn( `
fn coastalShafts(ray:vec3f, up:vec3f, light:vec3f, eye:vec3f, water:vec4f, layer:f32,
	field:texture_3d<f32>, filtering:sampler) -> vec4f {
	let d = normalize(ray);
	let upward = dot(d,up);
	let facing = max(0.0,dot(d,light));
	let t = water.w;
	let side = normalize(cross(up,select(vec3f(0,0,1),vec3f(1,0,0),abs(up.z)>0.93)));
	let along = cross(side,up);
	let slope = light/max(dot(light,up),0.5);
	let entry = eye + water.x*slope;
	let stepRay = d-upward*slope;
	let uv0 = vec2f(dot(entry,side),dot(entry,along));
	let delta = vec2f(dot(stepRay,side),dot(stepRay,along));

	// Keep rays out of the air above the ocean. The interval behind the
	// vessel has softer, broader shafts and a larger forward-scattering lobe.
	let start = layer*98.0;
	let end = min(98.0+layer*240.0,water.x/max(upward,0.001));
	let span = max(0.0,end-start);
	let k = smoothstep(-0.45,0.56,upward);
	let gain = (0.44+0.56*k)*(0.68+0.32*facing*facing);
	let drift = vec2f(0.89,-0.31)*t;
	var sum = 0.0;
	for (var i=0; i<5; i++){
		let s = start+span*((f32(i)+0.5)/5.0);
		let p = uv0+s*delta;
		let swell = textureSampleLevel(field,filtering,vec3f((p+drift)/865.0,t*0.0025),0.0).r;
		let foam = textureSampleLevel(field,filtering,vec3f((p-0.71*drift)/295.0,0.23+t*0.006),0.0).r;
		let wave = dot(p,vec2f(0.089,0.041))+swell*5.1+0.31*t;
		let fold = sin(wave+foam*2.6)+0.54*sin(dot(p,vec2f(-0.041,0.057))-0.24*t);
		let crest = exp(-fold*fold*mix(5.1,2.4,layer));
		let pockets = smoothstep(0.28,0.82,swell*0.69+foam*0.31);
		sum += pockets*(0.26+0.74*crest);
	}
	let integral = sum*0.2*span/(98.0+layer*142.0);
	let beams = integral*gain*mix(0.14,0.27,layer);
	let mist = layer*(0.013+0.12*k*k+0.088*pow(facing,5.0))*span/240.0;
	let halo = (1.0-layer)*(0.14*pow(facing,10.0)+0.28*pow(facing,83.0));
	let radiance = vec3f(0.27,0.97,1.0)*(beams+halo)+vec3f(0.065,0.84,1.0)*mist;
	return vec4f(radiance,water.y*water.z);
}
` );

// Billboard flecks wrap in a volume around the eye. Only the boundaries
// follow the camera; swimming past an individual mote reveals parallax.
function plankton( water, eye, random ) {

	const count = 3600;
	const data = new Float32Array( count * 4 );
	for ( let i = 0; i < data.length; i ++ ) data[ i ] = random();
	const phase = instancedArray( data, 'vec4' ).toReadOnly().element( instanceIndex );
	const drift = vec3( 0.067, 0.021, - 0.052 ).mul( water.w ).mul( phase.w.add( 0.6 ) );
	// Distribute scales continuously so even a fast chase camera sees
	// slower, more distant motes behind the near drifting ones.
	const span = phase.x.mul( 117 ).add( 27 );
	const bob = phase.z.mul( 17 ).add( water.w.mul( 0.43 ) ).sin().mul( 0.29 );
	const motion = drift.add( vec3( bob, bob.mul( 0.73 ), 0 ) );
	const centre = phase.xyz.add( motion.sub( eye ).div( span ) ).fract().sub( 0.5 ).mul( span );
	const range = centre.length().div( span );
	const offset = cameraWorldMatrix.mul( vec4( positionGeometry, 0 ) ).xyz;
	const size = phase.w.pow2().mul( 0.0016 ).add( 0.00064 ).mul( span );
	const m = new THREE.MeshBasicNodeMaterial( {

		fog: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false

	} );
	m.positionNode = centre.add( offset.mul( size ) );
	m.colorNode = varying( mix( vec3( 0.32, 0.88, 1 ), vec3( 0.71, 1, 0.81 ), phase.z ) );
	const focus = varying( smoothstep( 0.051, 0.15, range ).mul( smoothstep( 0.34, 0.49, range ).oneMinus() ) );
	const glint = water.w.mul( 1.15 ).add( phase.x.mul( 19 ) ).sin().mul( 0.25 ).add( 0.58 );
	const disc = uv().sub( 0.5 ).length().pow2().mul( - 19 ).exp();
	m.opacityNode = disc.mul( focus ).mul( varying( glint ) ).mul( water.y ).mul( water.z.mul( 0.51 ).add( 0.24 ) );
	const mesh = new THREE.Mesh( new THREE.PlaneGeometry(), m );
	mesh.name = 'Drifting plankton';
	mesh.count = count;
	return mesh;

}

export function createSky( { scene, planet, radius, seed, sun, suns, camera } ) {

	let s = seed >>> 0;
	const random = () => ( s = ( Math.imul( s, 1664525 ) + 1013904223 ) >>> 0 ) / 4294967296;
	const kind = planet.surface || ( planet.name === 'Earth' ? 'earth' : 'rock' );
	const wet = [ 'earth', 'ocean' ].includes( kind );
	const arid = [ 'desert', 'lava', 'cloud' ].includes( kind );
	const atmosphere = planet.atmosphere ?? ( wet ? 0.58 : 0 );
	const strength = Math.min( 1, Math.max( 0, atmosphere / 0.58 ) );
	const hasClouds = strength > 0 && ( wet || kind === 'cloud' || kind === 'gas' || kind === 'neptune' );
	const globe = new THREE.SphereGeometry( 1, 32, 20 );
	const state = uniform( new THREE.Vector4( 0, radius, strength, 143 * random() ) );
	const weather = uniform( new THREE.Vector4( 0, 0, 0, 0 ) );
	const eye = uniform( new THREE.Vector3() );
	const up = uniform( new THREE.Vector3( 0, 1, 0 ) );
	const sunDir = uniform( sun );
	const stars = suns.map( ( { ray, tint } ) => aureole( positionGeometry, up, uniform( ray ), uniform( tint ) ) );
	const tint = uniform( new THREE.Color( planet.sky ? planet.sky.zenith : arid ? 0x8a6459 : kind === 'ice' ? 0x487eb3 : 0x2065b2 ) );
	const pale = new THREE.Color( planet.sky ? planet.sky.horizon : arid ? 0xf1bd8e : 0xb5d6ee );
	const stormTint = new THREE.Color( 0x637789 );
	const haze = uniform( pale.clone() );
	const midnight = new THREE.Color( 0.0052, 0.0092, 0.0195 );
	const original = scene.fog?.clone();
	const water = uniform( new THREE.Vector4() );
	const waterFog = uniform( new THREE.Color() );
	const refracted = uniform( new THREE.Vector3() );
	const deepBlue = new THREE.Color( 0x03152e );
	const openWater = new THREE.Color( 0x086c93 );
	const shallows = new THREE.Color( 0x139795 );
	const parts = [];
	const field = hasClouds || wet ? weatherField( random ) : null;
	const smooth = THREE.MathUtils.smoothstep;
	const front = createWeather( seed );
	const flow = uniform( new THREE.Vector2( front.wind.x, front.wind.z ) );
	let mode = 'auto';
	function add( mesh, order ) {

		mesh.renderOrder = order;
		mesh.frustumCulled = false;
		parts.push( mesh );
		scene.add( mesh );
		return mesh;

	}

	let shafts, motes;
	// Scattering adds light even on very transparent rays. The shader
	// already applied path length, so do not multiply its RGB by alpha.
	const background = new THREE.MeshBasicNodeMaterial( {
		side: THREE.BackSide, depthWrite: false, fog: false, transparent: true,
		blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor
	} );
	const skyColour = air( positionGeometry, up, sunDir, tint, haze, state, weather, stars.length === 2 ? stars[ 0 ].add( stars[ 1 ] ) : stars[ 0 ] );
	if ( wet ) {

		const lift = positionGeometry.normalize().dot( up ).mul( 0.56 ).add( 1 );
		background.colorNode = mix( skyColour.rgb, waterFog.mul( lift ), water.y );
		background.opacityNode = mix( skyColour.a, 1, water.y );

	} else {

		background.colorNode = skyColour.rgb;
		background.opacityNode = skyColour.a;

	}

	const sky = add( new THREE.Mesh( globe, background ), - 1000 );
	sky.name = 'Atmospheric scattering';
	let clouds, rain;
	if ( hasClouds ) {

		const m = new THREE.MeshBasicNodeMaterial( { side: THREE.BackSide, fog: false, transparent: true, depthWrite: false, depthTest: true } );
		const volume = texture3D( field );
		// Water clouds are white. Those of other worlds take the colour of
		// their air, as bright as the same cloud would be in white.
		const pigment = uniform( new THREE.Color( 0xffffff ) );
		if ( ! wet ) {

			const { r, g, b } = pale;
			pigment.value.setRGB( r, g, b ).multiplyScalar( 1 / Math.max( r, g, b, 0.001 ) ).lerp( new THREE.Color( 0xffffff ), 0.22 );

		}

		const shell = cloudShell( positionGeometry, up, state, weather );
		m.positionNode = shell;
		// Distance along this pixel's ray to whatever opaque thing is drawn
		// there: the shell is centred on the eye, so scale its view depth.
		const sceneDepth = viewportDepthTexture( screenUV, null, sharedFloatDepth ).r;
		const sceneZ = perspectiveDepthToViewZ( sceneDepth, cameraNear, cameraFar ).negate();
		const limit = depthHasGeometry( sceneDepth ).select( sceneZ.mul( positionView.length().div( positionView.z.negate().max( 1e-4 ) ) ), 1e9 );
		m.colorNode = vapour( varying( shell ), up, sunDir, eye, haze, pigment, state, weather, flow, limit, volume, volume );
		clouds = add( new THREE.Mesh( new THREE.SphereGeometry( 1, 80, 56 ), m ), 50 );
		clouds.name = 'Cumulus and cirrus';
		if ( wet ) rain = add( rainfall( weather, eye, random, flow ), 51 );

	}

	if ( wet ) {

		const glow = new THREE.MeshBasicNodeMaterial( {
			side: THREE.BackSide, fog: false, transparent: true,
			depthWrite: false, blending: THREE.AdditiveBlending
		} );
		const layer = instanceIndex.toFloat();
		const volume = texture3D( field );
		glow.positionNode = positionGeometry.mul( layer.mul( 206 ).add( 34 ) );
		glow.colorNode = scatterWater( positionGeometry, up, refracted, eye, water, varying( layer ), volume, volume );
		shafts = add( new THREE.Mesh( globe, glow ), 52 );
		shafts.count = 2;
		shafts.name = 'Refracted sunlight';
		motes = add( plankton( water, eye, random ), 53 );
		shafts.visible = motes.visible = false;

	}

	function setWeather( next ) {

		mode = next;

	}

	let lastStorm = 0;
	function update( x, z, altitude, time ) {

		const h = Math.max( 0, altitude );
		const climate = strength === 0 || ( ! wet && mode === 'auto' ) ? 'clear' : mode;
		const { storm } = front.step( x, z, time, climate );
		lastStorm = storm;
		// Altitude is clamped in the flight controller. Use the actual eye
		// radius to follow the curved surface, including far from the landing.
		eye.value.copy( camera.position );
		up.value.copy( camera.position );
		up.value.y += radius;
		const submerged = wet ? radius - up.value.length() : - 1;
		const depth = Math.max( 0, submerged );
		const immersion = smooth( submerged, - 0.18, 0 );
		const airWeight = 1 - immersion;
		up.value.normalize();
		const localStorm = storm * airWeight * ( 1 - smooth( h, 1700, 4700 ) );
		const flash = localStorm * front.flash;
		const cover = kind === 'cloud' ? 0.17 : wet ? front.cover : - 0.076;
		state.value.x = h;
		weather.value.set( storm * airWeight, flash, time, cover );
		haze.value.copy( pale ).lerp( stormTint, localStorm );
		sky.visible = h < 165000;
		sky.position.copy( camera.position );
		// With reversed depth the far plane keeps plenty of precision; place
		// the sky dome past the planet horizon while staying inside camera.far.
		sky.scale.setScalar( camera.reversedDepth || camera.far >= 1e7 ? camera.far * 0.5 : Math.min( camera.far * 0.8, Math.max( 100000, camera.near * 1e6 ) ) );
		if ( clouds ) {

			clouds.visible = h < 280000 && airWeight > 0;
			clouds.material.opacity = airWeight;
			clouds.position.copy( sky.position );

		}

		if ( rain ) {

			rain.position.copy( camera.position );
			rain.visible = storm > 0.08 && h < 1750 && airWeight > 0;

		}

		const cosine = sun.dot( up.value );
		const daylight = 0.03 + 0.97 * smooth( cosine, - 0.16, 0.13 );
		if ( wet ) {

			// Approximate seawater's index of refraction (1.33). The wave
			// pattern bends towards the normal as the sun nears the horizon.
			const incidence = Math.max( 0, cosine );
			refracted.value.copy( sun ).addScaledVector( up.value, - cosine ).multiplyScalar( 0.75 );
			refracted.value.addScaledVector( up.value, Math.sqrt( 1 - 0.75 ** 2 * ( 1 - incidence ** 2 ) ) );
			// Exposure is compressed for the 210 m chase view. Blue-green
			// scattering remains visible over the shelf and recedes in deep water.
			const transmission = ( 1 - smooth( depth, 490, 1550 ) ) / ( 1 + ( depth / 380 ) ** 1.75 );
			water.value.set( depth, immersion, transmission, time );
			waterFog.value.copy( openWater ).lerp( shallows, Math.exp( - depth / 105 ) );
			waterFog.value.lerp( deepBlue, 1 - transmission ).multiplyScalar( daylight );
			shafts.position.copy( camera.position );
			shafts.material.opacity = smooth( cosine, 0, 0.14 );
			shafts.visible = immersion > 0 && cosine > 0 && transmission > 0;
			motes.position.copy( camera.position );
			motes.visible = immersion > 0;

		}

		if ( scene.fog ) {

			scene.fog.color.copy( haze.value ).multiplyScalar( daylight ).lerp( midnight, 1 - smooth( cosine, - 0.2, - 0.04 ) );
			if ( wet ) scene.fog.color.lerp( waterFog.value, immersion );
			if ( scene.fog.isFogExp2 ) {

				const density = strength * ( 0.000115 + 0.00039 * localStorm ) * Math.exp( - h / 3200 );
				scene.fog.density = THREE.MathUtils.lerp( density, 0.0028 + 0.0012 * smooth( depth, 35, 520 ), immersion );

			}

		}

	}

	function dispose() {

		for ( const mesh of parts ) {

			mesh.removeFromParent();
			mesh.material.dispose();
			if ( mesh.geometry !== globe ) mesh.geometry.dispose();

		}

		globe.dispose();
		field?.dispose();
		if ( original && scene.fog ) {

			scene.fog.color.copy( original.color );
			if ( original.isFogExp2 ) scene.fog.density = original.density;

		}

	}

	return {
		update, dispose, setWeather,
		get swell() {

			return front.swell;

		},
		get storm() {

			return lastStorm;

		}
	};

}
