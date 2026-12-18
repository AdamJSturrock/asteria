import * as THREE from 'three/webgpu';
import {
	Fn, cubeTexture, float, modelViewProjection, positionGeometry, sampler, screenCoordinate, smoothstep, texture, texture3D, uniform, uniformArray, vec2, vec3, vec4, wgslFn
} from 'three/tsl';
import {
	LANES, RING_INNER, RING_OUTER, RING_SAMPLES, STORMS, WAVES, giantProfile, laneAt, ringProfile
} from './AsteriaGasGiant.js';

// The GPU half of AsteriaGasGiant. Three bakes run once per planet:
//   wind    a cube of velocities, from the stream function
//   tops    a cube of colour and cloud height, each texel traced back through it
//   folds   how far the air around each point has travelled, for close detail
// The surface shader reads the last two, then keeps adding smaller eddies for
// as long as they are wider than a pixel. Nothing turns blank on approach.
const OVERVIEW = { wind: 160, tops: 256, folds: 96 };
const CLOSE = { wind: 512, tops: 1024, folds: 384 };
const MAX_LANES = 16;

/** Gas and ice giants. Every other world has ground to stand on. */
export const isGiant = planet => planet.surface === 'gas' || planet.surface === 'neptune';

const giantNoise = wgslFn( `
fn giantNoise(at: vec3f, seed: i32) -> f32 {
	let base = floor(at);
	let f = at - base;
	let cell = vec3i(base);
	let t = f*f*f*(f*(f*6.0-15.0)+10.0);
	var total = 0.0;
	for (var i = 0; i < 8; i++) {
		let o = vec3i(i&1, (i>>1u)&1, i>>2u);
		let k = bitcast<vec3u>(cell+o)*vec3u(0x8da6b343u,0xd8163841u,0xcb1ab31fu);
		var h = k.x ^ k.y ^ k.z ^ bitcast<u32>(seed);
		h = (h ^ (h>>15u))*0x2c1b3c6du;
		h = (h ^ (h>>12u))*0x297a2d39u;
		h = h ^ (h>>15u);
		let slope = vec3f(f32(h&1023u),f32((h>>10u)&1023u),f32((h>>20u)&1023u))/511.5 - 1.0;
		let away = f - vec3f(o);
		let w = mix(1.0-t,t,vec3f(o));
		total += dot(slope,away)*w.x*w.y*w.z;
	}
	return total*1.35;
}
` );

// Row of one of the tables by latitude, interpolated.
const giantLane = wgslFn( `
fn giantLane(lanes: texture_2d<f32>, latitude: f32, row: i32) -> vec4f {
	let x = clamp((latitude/3.14159265359+0.5)*${ LANES }.0-0.5, 0.0, ${ LANES - 1 }.0);
	let i = min(i32(x),${ LANES - 2 });
	return mix(textureLoad(lanes,vec2i(i,row),0),textureLoad(lanes,vec2i(i+1,row),0),x-f32(i));
}
` );

const giantLatitude = wgslFn( `
fn giantLatitude(facts: texture_2d<f32>, p: vec3f) -> f32 {
	let latitude = asin(clamp(p.y,-1.0,1.0));
	let pole = textureLoad(facts,vec2i(select(3,2,p.y<0.0),8),0);
	if (pole.x < 0.5) { return latitude; }
	let d = (abs(latitude)-pole.y)/0.14;
	return latitude + sign(p.y)*pole.z*cos(pole.x*atan2(-p.z,p.x)+pole.w)*exp(-d*d);
}
` );

// The same stream function as streamAt() in AsteriaGasGiant.
const giantStream = wgslFn( `
fn giantStream(facts: texture_2d<f32>, lanes: texture_2d<f32>, p: vec3f) -> vec2f {
	let misc = textureLoad(facts,vec2i(0,8),0);
	let seed = i32(textureLoad(facts,vec2i(8,8),0).x)*65536 + i32(textureLoad(facts,vec2i(8,8),0).y);
	let latitude = giantLatitude(facts,p);
	let row = giantLane(lanes,latitude,0);
	var psi = row.x;
	var act = row.y*misc.x;
	var swirl = 0.0;
	let pole = textureLoad(facts,vec2i(select(3,2,p.y<0.0),8),0);
	if (pole.x > 0.5) { act *= 1.0-0.88*smoothstep(pole.y-0.2,pole.y-0.06,abs(latitude)); }
	for (var i = 0; i < i32(misc.w); i++) {
		let centre = textureLoad(facts,vec2i(i,0),0);
		if (dot(p,centre.xyz) < 0.5) { continue; }
		let east = textureLoad(facts,vec2i(i,1),0);
		let north = textureLoad(facts,vec2i(i,2),0);
		let kind = textureLoad(facts,vec2i(i,4),0);
		let u = dot(p,east.xyz)/centre.w;
		let v = dot(p,north.xyz)/east.w;
		let r = u*u+v*v;
		act += kind.y*0.75*exp(-v*v*0.7)*smoothstep(0.7,2.0,-u)*smoothstep(-11.0,-4.0,u);
		if (r > 18.0) { continue; }
		psi = mix(psi,textureLoad(facts,vec2i(i,5),0).x,exp(-r*r*0.16));
		act *= 1.0-0.93*exp(-r*r*0.1);
		swirl -= north.w*centre.w*east.w*exp(-r*0.5);
	}
	let longitude = atan2(-p.z,p.x);
	let bend = 2.2*giantNoise(p*2.3,seed+91);
	let waves = i32(textureLoad(facts,vec2i(1,8),0).w);
	for (var i = 0; i < waves; i++) {
		let wave = textureLoad(facts,vec2i(i,6),0);
		let d = (latitude-wave.x)/wave.y;
		psi += wave.w*(0.3+act)*sin(wave.z*longitude+textureLoad(facts,vec2i(i,7),0).x+bend)*exp(-d*d);
	}
	for (var i = 0; i < 4; i++) {
		let eddy = textureLoad(facts,vec2i(4+i,8),0);
		psi += act*eddy.y/(eddy.x*eddy.x)*giantNoise(p*vec3f(1.0,2.3,1.0)*eddy.x,seed+i);
	}
	return vec2f(psi+swirl,act);
}
`, [ giantNoise, giantLane, giantLatitude ] );

// WebGPU's own layout of a cube map. Both ends use it, so no axis is flipped.
const giantFace = wgslFn( `
fn giantFace(face: i32, at: vec2f) -> vec3f {
	switch (face) {
		case 0: { return normalize(vec3f(1.0,-at.y,-at.x)); }
		case 1: { return normalize(vec3f(-1.0,-at.y,at.x)); }
		case 2: { return normalize(vec3f(at.x,1.0,at.y)); }
		case 3: { return normalize(vec3f(at.x,-1.0,-at.y)); }
		case 4: { return normalize(vec3f(at.x,-at.y,1.0)); }
		default: { return normalize(vec3f(-at.x,-at.y,-1.0)); }
	}
}
` );

const giantWind = wgslFn( `
fn giantWind(facts: texture_2d<f32>, lanes: texture_2d<f32>, pixel: vec2f, face: f32, size: f32) -> vec4f {
	let p = giantFace(i32(face),2.0*pixel/size-1.0);
	// Any tangent frame will do, since only the vector is stored.
	let a = normalize(cross(select(vec3f(0.0,1.0,0.0),vec3f(1.0,0.0,0.0),abs(p.y)>0.9),p));
	let b = cross(p,a);
	let e = 0.0015;
	let da = giantStream(facts,lanes,normalize(p+a*e)).x-giantStream(facts,lanes,normalize(p-a*e)).x;
	let db = giantStream(facts,lanes,normalize(p+b*e)).x-giantStream(facts,lanes,normalize(p-b*e)).x;
	return vec4f(cross(p,a*da+b*db)/(2.0*e),giantStream(facts,lanes,p).y);
}
`, [ giantFace, giantStream ] );

const giantTrace = wgslFn( `
fn giantTrace(wind: texture_cube<f32>, windSampler: sampler, p: vec3f, span: f32, steps: i32) -> vec3f {
	var q = p;
	let dt = span/f32(steps);
	for (var i = 0; i < steps; i++) {
		// Half a step, then the wind found there. Tight vortices need it.
		let midway = normalize(q-textureSampleLevel(wind,windSampler,q,0.0).xyz*dt*0.5);
		q = normalize(q-textureSampleLevel(wind,windSampler,midway,0.0).xyz*dt);
	}
	return q;
}
` );

// The same colours as pigment() in AsteriaGasGiant.
const giantPigment = wgslFn( `
fn giantPigment(facts: texture_2d<f32>, lanes: texture_2d<f32>, q: vec3f, p: vec3f) -> vec4f {
	let misc = textureLoad(facts,vec2i(0,8),0);
	let streak = textureLoad(facts,vec2i(1,8),0).rgb;
	let seed = i32(textureLoad(facts,vec2i(8,8),0).x)*65536 + i32(textureLoad(facts,vec2i(8,8),0).y);
	let a = giantNoise(q*vec3f(3.1,7.0,3.1),seed+11);
	let b = giantNoise(q*vec3f(7.7,21.0,7.7),seed+12);
	let c = giantNoise(q*vec3f(19.0,55.0,19.0),seed+13);
	let d = giantNoise(q*vec3f(47.0,120.0,47.0),seed+14);
	let latitude = giantLatitude(facts,q) + 0.02*a*(0.35+misc.x) + 0.009*b;
	let one = giantLane(lanes,latitude,1);
	let two = giantLane(lanes,latitude,2);
	let lane = giantLane(lanes,latitude,0);
	let folds = 0.45*a+0.5*b+0.42*c+0.3*d;
	var color = mix(one.rgb,two.rgb,smoothstep(-0.25,0.65,folds)*(0.4+0.6*lane.y));
	var height = 0.5+0.3*folds-0.18*lane.w;
	let plume = smoothstep(0.3,0.75,0.8*c+0.3*d-0.2*a)*lane.y*misc.y;
	color = mix(color,streak,0.55*plume)*(1.0+misc.y*(0.2*a+0.16*b+0.16*c+0.14*d));
	height += 0.35*plume;
	for (var i = 0; i < i32(misc.w); i++) {
		let centre = textureLoad(facts,vec2i(i,0),0);
		if (dot(q,centre.xyz) < 0.5) { continue; }
		let east = textureLoad(facts,vec2i(i,1),0);
		let north = textureLoad(facts,vec2i(i,2),0);
		let r = length(vec2f(dot(q,east.xyz)/centre.w,dot(q,north.xyz)/east.w));
		if (r > 4.0) { continue; }
		let dye = textureLoad(facts,vec2i(i,3),0);
		let kind = textureLoad(facts,vec2i(i,4),0);
		let inside = 1.0-smoothstep(0.98,1.22,r+0.1*b);
		let collar = exp(-((r-1.42)/0.22)*((r-1.42)/0.22));
		let arms = 1.0+kind.z*(0.5*b+0.7*c+0.4*d);
		color = mix(color,dye.rgb*arms*(0.82+0.3*smoothstep(0.0,0.8,r)),dye.a*inside);
		color = select(color*(1.0+kind.x*collar),mix(color,streak,0.8*kind.x*collar),kind.x > 0.0);
		height = mix(height,0.8,0.8*inside);
		if (kind.w > 0.0) {
			let n = dot(p,north.xyz)/east.w*textureLoad(facts,vec2i(i,5),0).y;
			let g = dot(p,east.xyz)/centre.w;
			let crest = exp(-((n-1.22+0.16*g*g)/0.2)*((n-1.22+0.16*g*g)/0.2)-(g/0.95)*(g/0.95));
			let w = clamp(kind.w*crest*(0.75+0.9*giantNoise(p*vec3f(26.0,130.0,26.0),seed+21)),0.0,1.0);
			color = mix(color,streak,w);
			height = mix(height,1.0,w);
		}
	}
	let veil = 0.6*giantNoise(p*vec3f(2.1,3.4,2.1),seed+31) + 0.5*giantNoise(p*vec3f(6.0,46.0,6.0),seed+32) + 0.35*giantNoise(p*vec3f(17.0,150.0,17.0),seed+33);
	let wisp = smoothstep(0.42,0.95,veil)*misc.z*(1.0-0.8*one.a);
	color = mix(color,streak,wisp);
	return vec4f(max(color,vec3f(0.0)),clamp(mix(height,1.0,0.6*wisp),0.0,1.0));
}
`, [ giantNoise, giantLane, giantLatitude ] );

// Store square roots, which spend the eight bits where the eye can see them.
const giantTops = wgslFn( `
fn giantTops(facts: texture_2d<f32>, lanes: texture_2d<f32>, wind: texture_cube<f32>, windSampler: sampler, pixel: vec2f, face: f32, size: f32) -> vec4f {
	let p = giantFace(i32(face),2.0*pixel/size-1.0);
	let air = giantPigment(facts,lanes,giantTrace(wind,windSampler,p,1.0,44),p);
	return vec4f(sqrt(clamp(air.rgb,vec3f(0.0),vec3f(1.0))),air.a);
}
`, [ giantFace, giantTrace, giantPigment ] );

// Six faces side by side. Texels sit on the corners of each face, so the two
// sides of every cube edge hold the same numbers and no seam can open.
const giantFolds = wgslFn( `
fn giantFolds(facts: texture_2d<f32>, lanes: texture_2d<f32>, wind: texture_cube<f32>, windSampler: sampler, pixel: vec2f, size: f32) -> vec4f {
	let face = floor(pixel.x/size);
	let at = floor(pixel-vec2f(face*size,0.0))*2.0/(size-1.0)-1.0;
	let p = giantFace(i32(face),at);
	return vec4f(giantTrace(wind,windSampler,p,0.14,12)-p,textureSampleLevel(wind,windSampler,p,0.0).w);
}
`, [ giantFace, giantTrace ] );

// Where the air at q set out from, and how that changes along three
// directions. Texture units only interpolate in 256 steps, which would show
// as stairs this close, so fit a smooth curve through nine texels by hand.
// Straight lines between texels would crease the clouds along the grid.
const giantOrigin = wgslFn( `
fn giantOrigin(folds: texture_2d<f32>, q: vec3f, sun: vec3f, qx: vec3f, qy: vec3f) -> mat4x4f {
	let a = abs(q);
	var m = vec3f(0.0,0.0,1.0);
	var s = vec3f(1.0,0.0,0.0);
	var t = vec3f(0.0,-1.0,0.0);
	var face = 4;
	if (a.x >= a.y && a.x >= a.z) {
		let k = select(-1.0,1.0,q.x > 0.0);
		m = vec3f(k,0.0,0.0);
		s = vec3f(0.0,0.0,-k);
		face = select(1,0,k > 0.0);
	} else if (a.y >= a.z) {
		let k = select(-1.0,1.0,q.y > 0.0);
		m = vec3f(0.0,k,0.0);
		t = vec3f(0.0,0.0,k);
		face = select(3,2,k > 0.0);
	} else {
		let k = select(-1.0,1.0,q.z > 0.0);
		m = vec3f(0.0,0.0,k);
		s = vec3f(k,0.0,0.0);
		face = select(5,4,k > 0.0);
	}
	let d = dot(q,m);
	let at = vec2f(dot(q,s),dot(q,t))/d;
	let size = i32(textureDimensions(folds).y);
	let span = 0.5*f32(size-1);
	let g = (at+1.0)*span;
	let corner = vec2i(face*size,0);
	let edge = min(min(g.x,g.y),f32(size-1)-max(g.x,g.y));
	let inner = smoothstep(0.5,2.5,edge);
	var here = vec4f(0.0);
	var du = vec4f(0.0);
	var dv = vec4f(0.0);
	if (inner > 0.0) {
		let i = clamp(vec2i(round(g)),vec2i(1),vec2i(size-2));
		let f = g-vec2f(i);
		let wx = vec3f(0.5*(0.5-f.x)*(0.5-f.x),0.75-f.x*f.x,0.5*(0.5+f.x)*(0.5+f.x));
		let wy = vec3f(0.5*(0.5-f.y)*(0.5-f.y),0.75-f.y*f.y,0.5*(0.5+f.y)*(0.5+f.y));
		let sx = vec3f(f.x-0.5,-2.0*f.x,f.x+0.5);
		let sy = vec3f(f.y-0.5,-2.0*f.y,f.y+0.5);
		for (var j = 0; j < 3; j++) {
			let c0 = textureLoad(folds,corner+i+vec2i(-1,j-1),0);
			let c1 = textureLoad(folds,corner+i+vec2i(0,j-1),0);
			let c2 = textureLoad(folds,corner+i+vec2i(1,j-1),0);
			let line = c0*wx.x+c1*wx.y+c2*wx.z;
			here += line*wy[j];
			du += (c0*sx.x+c1*sx.y+c2*sx.z)*wy[j];
			dv += line*sy[j];
		}
	}
	// Two faces only share the texels on the edge itself. Straight lines there
	// keep both sides equal.
	if (inner < 1.0) {
		let i = clamp(vec2i(g),vec2i(0),vec2i(size-2));
		let f = g-vec2f(i);
		let c00 = textureLoad(folds,corner+i,0);
		let c10 = textureLoad(folds,corner+i+vec2i(1,0),0);
		let c01 = textureLoad(folds,corner+i+vec2i(0,1),0);
		let c11 = textureLoad(folds,corner+i+vec2i(1,1),0);
		here = mix(mix(mix(c00,c10,f.x),mix(c01,c11,f.x),f.y),here,inner);
		du = mix(mix(c10-c00,c11-c01,f.y),du,inner);
		dv = mix(mix(c01-c00,c11-c10,f.x),dv,inner);
	}
	du *= span/d;
	dv *= span/d;
	let toward = vec2f(dot(sun,s),dot(sun,t))-at*dot(sun,m);
	let right = vec2f(dot(qx,s),dot(qx,t))-at*dot(qx,m);
	let down = vec2f(dot(qy,s),dot(qy,t))-at*dot(qy,m);
	return mat4x4f(here,du*toward.x+dv*toward.y,du*right.x+dv*right.y,du*down.x+dv*down.y);
}
` );

// Colour, cloud height and slope toward the sun in one drifting lane. Detail
// comes in eight sizes, each 2.6 times finer than the last. The first three
// are drawn out along the flow. The rest are billows those three push around.
const giantDeck = wgslFn( `
fn giantDeck(tops: texture_cube<f32>, topsSampler: sampler, folds: texture_2d<f32>, curls: texture_3d<f32>, curlsSampler: sampler,
		q: vec3f, qx: vec3f, qy: vec3f, sun: vec3f, fine: f32, pale: vec3f, deep: vec3f) -> mat2x4f {

	let origin = giantOrigin(folds,q,sun,qx,qy);
	let turn = mat3x3f(0.0,0.8,0.6,-0.8,0.36,-0.48,-0.6,-0.48,0.64);
	let first = 60.0;
	let grow = 2.63;
	var x = (q+origin[0].xyz)*first;
	var up = normalize(x);
	var along = sun+origin[1].xyz;
	along /= max(1.0,length(along));
	var sides = vec2f(length(qx+origin[2].xyz),length(qy+origin[3].xyz));
	// Cells per pixel, favouring the sharper direction toward the horizon.
	var foot = pow(max(sides.x,sides.y),0.62)*pow(max(min(sides.x,sides.y),1e-9),0.38)*first;
	var back = mat3x3f(1.0,0.0,0.0,0.0,1.0,0.0,0.0,0.0,1.0)*(1.0/first);
	var push = vec3f(0.0);
	var weight = 1.0;
	var hill = 1.0;
	var h = 0.0;
	var slope = 0.0;
	var broad = 0.0;
	var near = 0.0;
	for (var i = 0; i < 8; i++) {
		if (i == 3) {
			let scale = first*grow*grow*grow;
			x = (q+push)*scale+vec3f(3.7,11.3,23.9);
			up = q;
			along = sun;
			sides = vec2f(length(qx),length(qy));
			foot = pow(max(sides.x,sides.y),0.62)*pow(max(min(sides.x,sides.y),1e-9),0.38)*scale;
		}
		let show = 1.0-smoothstep(0.07,0.26,foot);
		if (show <= 0.0) { if (i < 3) { continue; } break; }
		let g = textureSampleLevel(curls,curlsSampler,fract(x*0.125),0.0);
		let swirl = cross(up,g.xyz)*0.3;
		var value = g.w;
		var rise = dot(g.xyz,along);
		if (i > 2) {
			// Round the tops and crease the valleys where cloud is piled high.
			let r = sqrt(value*value+0.004);
			let piled = smoothstep(-0.35,0.35,broad);
			rise = mix(rise,2.2*value/r*rise,piled);
			value = mix(value,2.2*r-0.55,piled);
		}
		h += value*weight*show;
		slope += rise*hill*show;
		if (i < 2) { broad += g.w*show; }
		if (i == 1) { near = show; }
		// Only bend the colours below once the bends are wide enough to look smooth.
		if (i < 3) { push += back*swirl*(1.0-smoothstep(0.02,0.1,foot)); }
		x = turn*(x+swirl)*grow+vec3f(17.3,5.1,29.7);
		up = turn*up;
		along = turn*along;
		back = back*transpose(turn)*(1.0/grow);
		foot *= grow;
		weight *= 0.66;
		hill *= 0.72;
	}
	let top = textureSampleGrad(tops,topsSampler,q+push,qx,qy);
	let color = top.rgb*top.rgb;
	// Broad regions are rougher or smoother than their neighbours.
	let mood = textureSampleLevel(curls,curlsSampler,fract((q*7.3+vec3f(1.7,6.1,3.9))*0.125),0.0).w+0.5*broad;
	let rough = min(1.0,fine*(0.45+0.55*min(origin[0].w,1.2))*(0.35+0.75*smoothstep(-0.5,0.45,mood))*near);
	// Two decks: pale cloud on top, and richer, darker air in the gaps below.
	let cover = smoothstep(-0.12,0.2,h);
	let high = mix(color,pale,0.3)*(0.92+0.3*smoothstep(0.1,1.1,h));
	let rich = color*(0.45+0.6*color/max(0.004,max(color.r,max(color.g,color.b))));
	let dim = dot(color,vec3f(0.33))/max(0.04,dot(deep,vec3f(0.33)));
	let low = mix(rich,deep*dim,0.16)*(0.95-0.35*smoothstep(0.0,1.0,-h));
	// The upper deck throws its shadow away from the sun.
	let umbra = smoothstep(-0.12,0.3,h+slope*0.4)*(1.0-cover)*0.5;
	let detailed = mix(color,mix(low,high,cover)*(1.0-umbra),rough);
	return mat2x4f(vec4f(detailed,clamp(top.a+0.3*h*rough,0.0,1.0)),vec4f(slope*rough,0.0,0.0,0.0));
}
`, [ giantOrigin ] );

const giantSurface = wgslFn( `
fn giantSurface(tops: texture_cube<f32>, topsSampler: sampler, folds: texture_2d<f32>, curls: texture_3d<f32>, curlsSampler: sampler,
		point: vec3f, eye: vec3f, light: vec3f, sunlight: vec3f, turns: vec4f, join: f32, fine: f32,
		pale: vec3f, deep: vec3f, haze: vec4f, ember: vec4f, shade: f32, ringlight: f32) -> vec3f {

	let n = normalize(point);
	let nx = dpdx(n);
	let ny = dpdy(n);
	let v = normalize(eye-n);
	let mu = clamp(dot(n,v),0.0,1.0);
	let sun = dot(n,light);
	let level = light-n*sun;
	// Each lane turns as one. Undo its drift and read the clouds it carries.
	let a = mat3x3f(turns.x,0.0,turns.y,0.0,1.0,0.0,-turns.y,0.0,turns.x);
	// Where two lanes meet, one layer of cloud slides over the other along a
	// ragged line. Most pixels then need only one of them.
	var over = join;
	if (join > 0.0 && join < 1.0) {
		let ragged = 0.6*textureSampleLevel(curls,curlsSampler,fract(n*3.1),0.0).w+0.4*textureSampleLevel(curls,curlsSampler,fract(n.zxy*10.7),0.0).w;
		over = smoothstep(0.42,0.58,join+ragged*2.4*join*(1.0-join));
	}
	var deck = mat2x4f();
	if (over < 0.999) { deck = giantDeck(tops,topsSampler,folds,curls,curlsSampler,a*n,a*nx,a*ny,a*level,fine,pale,deep); }
	if (over > 0.001) {
		let b = mat3x3f(turns.z,0.0,turns.w,0.0,1.0,0.0,-turns.w,0.0,turns.z);
		let next = giantDeck(tops,topsSampler,folds,curls,curlsSampler,b*n,b*nx,b*ny,b*level,fine,pale,deep);
		deck = deck*(1.0-over)+next*over;
	}
	let pigment = deck[0].rgb;
	// Clouds lean toward or away from the sun. Near the terminator they throw
	// the longest shadows.
	var tilt = deck[1].x*0.3;
	tilt = 0.5*tilt/(0.5+abs(tilt));
	let facing = sun-tilt*smoothstep(-0.12,0.1,sun);
	let direct = 0.5*(facing+sqrt(facing*facing+0.0016))*smoothstep(-0.09,0.05,sun);
	let light1 = pow(max(direct,1e-5),0.94)*pow(max(mu,0.02),0.1)*shade;
	let dusk = exp(-abs(sun)*8.5)*0.62;
	let sunTint = sunlight*mix(vec3f(1.0),vec3f(1.0,0.58,0.33),dusk);
	var radiance = pigment*(sunTint*light1*3.4+vec3f(0.011,0.014,0.021)+sunlight*ringlight);

	// Haze above the clouds. It hides them toward the limb, where the path is long.
	let path = pow(1.0-mu,3.2);
	let veil = clamp(haze.a*(0.3+1.5*path),0.0,0.8);
	let lit = smoothstep(-0.2,0.45,sun);
	radiance = mix(radiance,haze.rgb*sunTint*(lit*(0.3+0.7*max(sun,0.0)))*2.7*shade,veil);
	radiance += haze.rgb*sunTint*pow(1.0-mu,5.0)*lit*0.7*shade;

	// Hot gas glows through the gaps between clouds. The hottest air blows
	// east of noon before it has had time to cool.
	if (ember.a > 0.001) {
		let noon = vec3f(light.x*0.82+light.z*0.57,light.y,light.z*0.82-light.x*0.57);
		let warmth = (0.22+0.78*smoothstep(-0.9,0.7,dot(n,noon)))*(1.0-0.94*smoothstep(-0.1,0.45,sun));
		let gap = 1.0-smoothstep(0.2,0.62,deck[0].w);
		radiance += ember.rgb*ember.a*warmth*(0.06+2.8*gap*gap*gap)*(0.5+0.5*mu);
	}
	return radiance;

}
`, [ giantDeck ] );

/** Share of the planet's sunlight that gets past its own rings. */
const giantRingShade = wgslFn( `
fn giantRingShade(rings: texture_2d<f32>, ringsSampler: sampler, point: vec3f, light: vec3f) -> f32 {
	let n = normalize(point);
	let sine = max(abs(light.y),0.012);
	let plane = -n.y/select(-sine,sine,light.y >= 0.0);
	let radial = length(n.xz+plane*light.xz);
	// The sun is a disc, so a shadow blurs as it travels. Distant views blur more.
	let blur = max(0.004*plane,fwidth(radial));
	let at = (radial-${ RING_INNER })/${ RING_OUTER - RING_INNER };
	let block = textureSampleLevel(rings,ringsSampler,vec2f(at,0.5),log2(max(1.0,blur*${ ( RING_SAMPLES / ( RING_OUTER - RING_INNER ) ).toFixed( 1 ) }))).r;
	let inside = smoothstep(0.0,0.004,plane)*step(0.0,at)*step(at,1.0);
	return 1.0-0.94*inside*(1.0-pow(max(1e-6,1.0-block),min(1.0/sine,14.0)));
}
` );

/**
 * Share of sunlight that reaches a point on the globe past its rings.
 * CPU counterpart of giantRingShade, for shading the ground in flight.
 */
export function ringShadeAt( table, point, light ) {

	const len = Math.hypot( point.x, point.y, point.z );
	if ( len < 1e-6 ) return 1;
	const nx = point.x / len, ny = point.y / len, nz = point.z / len;
	const sine = Math.max( Math.abs( light.y ), 0.012 );
	const plane = - ny / ( light.y >= 0 ? sine : - sine );
	if ( plane <= 0 ) return 1;
	const radial = Math.hypot( nx + plane * light.x, nz + plane * light.z );
	const span = RING_OUTER - RING_INNER;
	const at = ( radial - RING_INNER ) / span;
	if ( at < 0 || at > 1 ) return 1;
	// Average across the sun's apparent disc on the ring plane.
	const half = 0.004 * plane / span;
	let block = 0;
	for ( let k = - 2; k <= 2; k ++ ) {

		const u = THREE.MathUtils.clamp( at + k * 0.5 * half, 0, 1 );
		const x = u * RING_SAMPLES - 0.5;
		const i = Math.floor( x ), f = x - i;
		const a = Math.min( RING_SAMPLES - 1, Math.max( 0, i ) ) * 4;
		const b = Math.min( RING_SAMPLES - 1, Math.max( 0, i + 1 ) ) * 4;
		block += ( table[ a ] + ( table[ b ] - table[ a ] ) * f ) * 0.2;

	}

	const inside = THREE.MathUtils.smoothstep( plane, 0, 0.004 );
	return 1 - 0.94 * inside * ( 1 - Math.pow( Math.max( 1e-6, 1 - block ), Math.min( 1 / sine, 14 ) ) );

}

// Atmospheric extinction and foreground sky veil for a ring seen from within
// a planet's atmosphere. Returns rgb transmittance and a background occlusion
// weight: 1 in space or at night, 0 behind a bright daytime sky so the
// planet's shadow vanishes cleanly into the sky rather than darkening it.
export const ringThroughAir = wgslFn( `
fn ringThroughAir(point: vec3f, eye: vec3f, light: vec3f, air: vec4f) -> vec4f {
	let scatter = max(0.0,air.z);
	let clear = clamp(air.w,0.0,1.0);
	let h = max(0.0,air.x);
	if (scatter <= 0.0 || h >= 165000.0) {
		return vec4f(vec3f(clear),clear);
	}
	let p = vec3f(point.x,0.0,point.y);
	let toward = eye-p;
	let d = -toward/max(length(toward),1e-6);
	let up = eye/max(length(eye),1e-6);
	let mu = dot(d,up);
	let radius = max(air.y,1.0);
	let eyeR = h+radius;
	let tangent = eyeR*sqrt(max(0.0,1.0-mu*mu))-radius;
	let nearest = select(h,max(0.0,tangent),mu < 0.0);
	let optical = exp(-nearest/8150.0)*scatter;
	// Airmass climbs steeply toward the horizon so the ring dissolves into haze.
	let airmass = 1.0/(max(0.0,mu)+0.028);
	let fade = 1.0-smoothstep(60000.0,165000.0,h);
	let transmit = exp(-vec3f(0.16,0.20,0.25)*optical*airmass);
	let through = mix(vec3f(1.0),transmit,fade)*clear;
	let path = min(7.0,1.0/(max(0.0,mu)+0.143));
	let visible = 1.0-exp(-optical*path*3.7);
	let twilight = smoothstep(-0.21,0.015,dot(up,light));
	let skyPresence = smoothstep(0.0,0.35,visible)*twilight*fade;
	let occlusion = (1.0-skyPresence)*clear;
	return vec4f(through,occlusion);
}
` );

// A thin sheet of ice and dust, scattering light once. Seen from the sunlit
// side it reflects. From the other side only what filters through is left,
// and fine dust with the sun behind it shines brightest of all.
export const giantRing = wgslFn( `
fn giantRing(rings: texture_2d<f32>, ringsSampler: sampler, point: vec3f, eye: vec3f, light: vec3f, sunlight: vec3f, body: vec3f) -> vec4f {
	let p = vec3f(point.x,0.0,point.y);
	let radial = length(p);
	let at = vec2f((radial-${ RING_INNER })/${ RING_OUTER - RING_INNER },0.5);
	let wide = fwidth(radial)*${ ( 1 / ( RING_OUTER - RING_INNER ) ).toFixed( 4 ) };
	let here = textureSampleGrad(rings,ringsSampler,at,vec2f(wide,0.0),vec2f(0.0,0.0));
	// Grooves too fine for the table, only near enough to tell them apart.
	let groove = textureSampleLevel(rings,ringsSampler,vec2f(fract(at.x*23.7),0.5),2.0).r;
	let near = 1.0-smoothstep(0.00004,0.0004,wide);
	let depth = -log(max(0.002,1.0-here.r))*(1.0+near*1.1*(groove-0.4));
	let toward = eye-p;
	let v = toward/max(length(toward),1e-6);
	let leave = max(abs(v.y),0.015);
	// Near the equinox real rings go dark. Keep some light on them.
	let enter = 0.18+0.82*abs(light.y);
	let cover = 1.0-exp(-depth/leave);
	var bounce = enter/(enter+leave)*(1.0-exp(-depth*(1.0/enter+1.0/leave)));
	if (v.y*light.y < 0.0) {
		// Equal angles make the general form zero over zero.
		let spread = select(leave-enter,0.004,abs(leave-enter) < 0.004);
		bounce = enter/spread*(exp(-depth/(enter+spread))-exp(-depth/enter));
	}
	let turned = -dot(light,v);
	let back = max(1e-6,-turned);
	let ice = 0.62+0.75*pow(back,2.0)+0.5*pow(back,60.0);
	let g = 0.76;
	let dust = (1.0-g*g)/pow(max(1e-4,1.0+g*g-2.0*g*turned),1.5);
	let along = max(0.0,-dot(p,light));
	let miss = length(p+along*light);
	let blur = 0.006+0.004*along;
	let day = smoothstep(1.0-blur,1.0+blur,miss);
	let color = mix(vec3f(0.96,0.96,0.95),vec3f(0.95,0.71,0.48),here.b)*(0.18+0.82*here.g);
	// The edge of the planet's shadow is sunset light bent through its air.
	let rim = mix(vec3f(1.0,0.45,0.2),vec3f(1.0),smoothstep(0.0,1.0,day));
	var light1 = color*bounce*(ice*(1.0-here.a)+1.1*dust*here.a)*6.6;
	// Light off the planet keeps the dark side of the rings from going black.
	let shine = 0.05*max(0.0,0.4+dot(p/max(radial,1e-6),light))/max(radial*radial,1e-6);
	light1 = light1*sunlight*day*rim+color*body*sunlight*shine*cover;
	// Hide what the globe covers. The depth of a far ring is not exact.
	let abreast = -dot(p,v);
	let hidden = step(length(p+v*abreast),0.9995)*step(0.0,abreast)*step(abreast,length(toward));
	return vec4f(light1/max(cover,0.0008),cover*(1.0-hidden));
}
` );

// A thin shell of haze around the edge of the disc, down to low orbit.
const giantAir = wgslFn( `
fn giantAir(point: vec3f, eye: vec3f, light: vec3f, sunlight: vec3f, haze: vec4f, scale: vec3f) -> vec3f {
	let ray = normalize(eye-point*scale.x);
	// From inside the shell, a ray that climbs never meets thicker air ahead.
	let ahead = dot(eye,ray);
	let tangent = select(eye,(point-dot(ray,point)*ray)*scale.x,ahead > 0.0);
	let reach = select(0.015/(0.03-ahead),0.5+0.5*smoothstep(0.0,0.06,ahead),ahead > 0.0);
	let altitude = max(0.0,length(tangent)-1.0);
	let sun = dot(light,tangent);
	let glow = exp(-altitude*420.0)+0.22*exp(-altitude*130.0);
	let end = 1.0-smoothstep(0.6,1.0,altitude/(scale.x-1.0));
	let tint = mix(vec3f(1.0,0.34,0.12),haze.rgb,smoothstep(-0.14,0.2,sun));
	// The flight sky draws its own air below this height.
	let outside = smoothstep(scale.y,scale.z,length(eye)-1.0);
	return tint*sunlight*glow*end*smoothstep(-0.24,0.26,sun)*(0.35+0.9*haze.a)*1.35*reach*outside;
}
` );

// Tileable eddies: the slope in three directions and the height itself.
let curls;
function eddies() {

	if ( curls ) return curls;
	const size = 64, data = new Uint16Array( size ** 3 * 4 ), half = THREE.DataUtils.toHalfFloat;
	let state = 0x6d2b79f5;
	const random = () => {

		state = Math.imul( state ^ state >>> 15, state | 1 );
		state ^= state + Math.imul( state ^ state >>> 7, state | 61 );
		return ( ( state ^ state >>> 14 ) >>> 0 ) / 4294967296;

	};

	// A coarse lattice of 8 cells and a finer one of 16 share the tile.
	const total = new Float32Array( size ** 3 * 4 );
	for ( const [ cells, gain ] of [ [ 8, 1 ], [ 16, 0.42 ] ] ) {

		const step = size / cells, rate = gain * cells / 8, wrap = cells - 1;
		const lattice = Float32Array.from( { length: cells ** 3 * 3 }, () => 2 * random() - 1 );
		// Distance to both ends of a cell, with the weight there and its slope.
		const ends = Array.from( { length: 2 * step }, ( _, i ) => {

			const f = ( i >> 1 ) / step, t = f * f * f * ( f * ( f * 6 - 15 ) + 10 ), s = 30 * f * f * ( f * ( f - 2 ) + 1 );
			return i & 1 ? [ f - 1, t, s ] : [ f, 1 - t, - s ];

		} );
		for ( let c = 0; c < 8; c ++ ) for ( let k = 0, o = 0; k < size; k ++ ) {

			const cx = c & 1, cy = c >> 1 & 1, cz = c >> 2;
			const [ z, wz, dz ] = ends[ k % step * 2 + cz ], a = ( Math.floor( k / step ) + cz & wrap ) * cells;
			for ( let j = 0; j < size; j ++ ) {

				const [ y, wy, dy ] = ends[ j % step * 2 + cy ], b = ( a + ( Math.floor( j / step ) + cy & wrap ) ) * cells;
				for ( let i = 0; i < size; i ++, o += 4 ) {

					const end = ends[ i % step * 2 + cx ], x = end[ 0 ], wx = end[ 1 ];
					const n = ( b + ( Math.floor( i / step ) + cx & wrap ) ) * 3;
					const gx = lattice[ n ], gy = lattice[ n + 1 ], gz = lattice[ n + 2 ], value = gx * x + gy * y + gz * z;
					total[ o ] += rate * wy * wz * ( gx * wx + value * end[ 2 ] );
					total[ o + 1 ] += rate * wx * wz * ( gy * wy + value * dy );
					total[ o + 2 ] += rate * wx * wy * ( gz * wz + value * dz );
					total[ o + 3 ] += gain * value * wx * wy * wz;

				}

			}

		}

	}

	for ( let i = 0; i < data.length; i ++ ) data[ i ] = half( total[ i ] * 1.5 );
	curls = new THREE.Data3DTexture( data, size, size, size );
	curls.type = THREE.HalfFloatType;
	curls.wrapS = curls.wrapT = curls.wrapR = THREE.RepeatWrapping;
	curls.minFilter = curls.magFilter = THREE.LinearFilter;
	curls.needsUpdate = true;
	return curls;

}

// The shaders choose their own coordinates. These only name the map.
const table = map => texture( map, vec2( 0 ) );
const globe = map => cubeTexture( map, vec3( 0, 0, 1 ) );

// One set of bake materials serves every planet. Only their inputs change.
let press;
function bakery() {

	if ( press ) return press;
	const blank = new THREE.DataTexture( new Float32Array( 4 ), 1, 1, THREE.RGBAFormat, THREE.FloatType );
	blank.needsUpdate = true;
	const still = new THREE.CubeRenderTarget( 1, { type: THREE.HalfFloatType, depthBuffer: false } );
	const facts = table( blank ), lanes = table( blank ), wind = globe( still.texture );
	const face = uniform( 0 ), size = uniform( 1 ), pixel = screenCoordinate.xy;
	const pass = node => {

		const material = new THREE.NodeMaterial();
		material.fragmentNode = node;
		material.depthTest = material.depthWrite = false;
		material.blending = THREE.NoBlending;
		return new THREE.QuadMesh( material );

	};

	press = {
		facts, lanes, wind, face, size,
		windPass: pass( giantWind( { facts, lanes, pixel, face, size } ) ),
		topsPass: pass( giantTops( { facts, lanes, wind, windSampler: sampler( wind ), pixel, face, size } ) ),
		foldsPass: pass( giantFolds( { facts, lanes, wind, windSampler: sampler( wind ), pixel, size } ) )
	};
	return press;

}

// Pack the storms, waves and numbers of one profile into a small table.
function tabulate( profile ) {

	const width = 64, rows = 9, data = new Float32Array( width * rows * 4 );
	const put = ( x, y, ...values ) => data.set( values, ( y * width + x ) * 4 );
	profile.storms.forEach( ( s, i ) => {

		put( i, 0, ...s.centre, s.a );
		put( i, 1, ...s.east, s.b );
		put( i, 2, ...s.north, s.spin );
		put( i, 3, ...s.color, s.tint );
		put( i, 4, s.collar, s.wake, s.arms, s.bright );
		put( i, 5, laneAt( profile.flow, s.lat )[ 0 ], Math.sign( s.lat ) );

	} );
	const waves = profile.waves.slice( 0, WAVES );
	waves.forEach( ( w, i ) => {

		put( i, 6, w.lat, w.width, w.count, w.amount );
		put( i, 7, w.phase );

	} );
	put( 0, 8, profile.swirl, profile.contrast, profile.cirrus, Math.min( STORMS, profile.storms.length ) );
	put( 1, 8, ...profile.streak, waves.length );
	profile.poles.forEach( ( p, i ) => put( 2 + i, 8, p.sides, p.lat, p.amount, p.phase ) );
	profile.eddies.forEach( ( e, i ) => put( 4 + i, 8, ...e ) );
	put( 8, 8, profile.seed >> 16, profile.seed & 65535 );
	const facts = new THREE.DataTexture( data, width, rows, THREE.RGBAFormat, THREE.FloatType );
	facts.needsUpdate = true;

	const rowsOf = new Float32Array( LANES * 3 * 4 );
	rowsOf.set( profile.flow );
	rowsOf.set( profile.colour, LANES * 4 );
	rowsOf.set( profile.other, LANES * 8 );
	const lanes = new THREE.DataTexture( rowsOf, LANES, 3, THREE.RGBAFormat, THREE.FloatType );
	lanes.needsUpdate = true;
	return { facts, lanes };

}

const cube = ( size, type, mipmaps ) => new THREE.CubeRenderTarget( size, {
	type, depthBuffer: false, generateMipmaps: mipmaps, anisotropy: mipmaps ? 8 : 1, magFilter: THREE.LinearFilter,
	minFilter: mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter
} );

// The steps of one bake, so a large one can be spread over several frames.
function* bake( renderer, tables, sizes ) {

	const { facts, lanes, wind, face, size, windPass, topsPass, foldsPass } = bakery();
	const breeze = cube( sizes.wind, THREE.HalfFloatType, false );
	const tops = cube( sizes.tops, THREE.UnsignedByteType, true );
	const folds = new THREE.RenderTarget( sizes.folds * 6, sizes.folds, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } );
	tops.texture.mipmapsAutoUpdate = false;

	function draw( quad, target, length, layer ) {

		const previous = renderer.getRenderTarget(), side = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
		facts.value = tables.facts;
		lanes.value = tables.lanes;
		if ( quad !== windPass ) wind.value = breeze.texture;
		face.value = layer;
		size.value = length;
		renderer.setRenderTarget( target, layer );
		quad.render( renderer );
		renderer.setRenderTarget( previous, side, level );

	}

	let finished = false;
	try {

		for ( let i = 0; i < 6; i ++ ) {

			draw( windPass, breeze, sizes.wind, i );
			yield;

		}

		for ( let i = 0; i < 6; i ++ ) {

			// Filter the smaller copies once, after the last face.
			tops.texture.mipmapsAutoUpdate = i === 5;
			draw( topsPass, tops, sizes.tops, i );
			yield;

		}

		draw( foldsPass, folds, sizes.folds, 0 );
		finished = true;
		return { tops, folds };

	} finally {

		// Leaving the planet halfway abandons the bake.
		breeze.dispose();
		if ( ! finished ) release( { tops, folds } );

	}

}

const release = maps => {

	maps?.tops.dispose();
	maps?.folds.dispose();

};

// Only the giant being looked at holds the large maps.
let held = null;

/**
 * Rings for any planet that has them, with the shade they cast. fade, if
 * given, thins the sheet where blocks of ice are drawn in its place.
 */
export function createRings( { planet, light, eye, sunlight, fade = null } ) {

	const data = Uint16Array.from( ringProfile( planet ), THREE.DataUtils.toHalfFloat );
	const map = new THREE.DataTexture( data, RING_SAMPLES, 1, THREE.RGBAFormat, THREE.HalfFloatType );
	map.magFilter = THREE.LinearFilter;
	map.minFilter = THREE.LinearMipmapLinearFilter;
	map.generateMipmaps = true;
	map.anisotropy = 8;
	map.needsUpdate = true;
	const rings = table( map );
	const material = new THREE.MeshBasicNodeMaterial( { transparent: true, depthWrite: false, side: THREE.DoubleSide } );
	const colour = giantRing( { rings, ringsSampler: sampler( rings ), point: positionGeometry, eye, light, sunlight, body: uniform( new THREE.Color( planet.color ) ) } );
	material.colorNode = colour.rgb;
	// Up close the painted sheet gives way to the ice it is made of: by the
	// share the ring's field draws, or else within 2 km of the eye. The ring
	// lies in its own XY plane, turned a quarter onto the equator.
	const fromEye = positionGeometry.sub( vec3( eye.x, eye.z, eye.y.negate() ) ).length().mul( planet.radius * 6371000 );
	material.opacityNode = fade ? fade( colour.a ) : colour.a.mul( smoothstep( 500, 1900, fromEye ) );
	material.vertexNode = reachable();
	const mesh = new THREE.Mesh( new THREE.RingGeometry( RING_INNER, RING_OUTER, 256, 6 ), material );
	mesh.name = 'Rings';
	mesh.rotation.x = Math.PI / 2;
	material.addEventListener( 'dispose', () => map.dispose() );
	return { mesh, shade: giantRingShade( { rings, ringsSampler: sampler( rings ), point: positionGeometry, light } ) };

}

// Low flight brings the far plane in to the horizon. Hold whatever arches
// over it just inside that plane, behind distant mountains, so it is not cut off.
const reachable = () => Fn( () => {

	const p = modelViewProjection;
	return vec4( p.xy, p.z.min( p.w.mul( 0.9999999 ) ), p.w );

} )();

/**
 * One giant: a surface for its sphere, and the shells and rings around it.
 *
 * light and eye are uniforms in the planet's own frame, in planet radii.
 */
export function createGiant( { planet, renderer, light, eye, sunlight, rings } ) {

	const profile = giantProfile( planet ), tables = tabulate( profile );
	const queue = bake( renderer, tables, OVERVIEW );
	let step = queue.next();
	while ( ! step.done ) step = queue.next();
	const overview = step.value;
	let close = null, work = null;

	const tops = globe( overview.tops.texture ), folds = table( overview.folds.texture ), noise = texture3D( eddies(), vec3( 0 ) );
	const lanes = table( tables.lanes );
	const lane = giantLane( { lanes, latitude: positionGeometry.normalize().y.clamp( - 1, 1 ).asin(), row: 0 } ).z;
	const turns = uniformArray( Array.from( { length: MAX_LANES }, () => new THREE.Vector4( 1, 0, 0, 0 ) ) );
	const here = lane.floor(), next = here.add( 1 ).min( MAX_LANES - 1 );
	const { look } = profile;

	// Sunlight fades with distance more slowly here than in the rest of the
	// system, so the outer giants keep their colours.
	const strength = Math.max( sunlight.value.r, sunlight.value.g, sunlight.value.b );
	const brightness = Math.min( 1.25, 1.3 * strength ** 0.4 );
	const sun = uniform( sunlight.value.clone().multiplyScalar( brightness / strength ) );
	const haze = uniform( new THREE.Vector4( ...profile.haze, profile.veil ) );
	const surface = giantSurface( {
		tops, topsSampler: sampler( tops ), folds, curls: noise, curlsSampler: sampler( noise ),
		point: positionGeometry, eye, light, sunlight: sun,
		turns: vec4( turns.element( here.toInt() ).xy, turns.element( next.toInt() ).xy ), join: lane.fract(),
		// Ice giants stay calm however close the pilot gets.
		fine: float( THREE.MathUtils.clamp( 0.12 + 0.95 * look.swirl * ( 1 - look.veil ), 0.16, 1.1 ) * ( planet.surface === 'neptune' ? 0.72 : 1 ) ),
		pale: uniform( new THREE.Color( ...profile.streak ) ), deep: uniform( new THREE.Color( ...profile.deep ) ),
		haze, ember: uniform( new THREE.Vector4( ...profile.heat, 0.5 * profile.glow + 2.8 * profile.glow ** 2 ) ),
		shade: rings ? rings.shade : float( 1 ), ringlight: float( rings ? 0.02 * ( planet.ringOpacity ?? 0 ) : 0 )
	} );

	const thickness = 1.022, radius = planet.radius * 6371;
	const shell = new THREE.MeshBasicNodeMaterial( { side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false } );
	shell.colorNode = giantAir( { point: positionGeometry, eye, light, sunlight: sun, haze, scale: uniform( new THREE.Vector3( thickness, 160 / radius, 340 / radius ) ) } );
	shell.vertexNode = reachable();

	function update( days ) {

		profile.speeds.slice( 0, MAX_LANES ).forEach( ( speed, i ) => {

			const angle = ( speed * days ) % ( 2 * Math.PI );
			turns.array[ i ].set( Math.cos( angle ), Math.sin( angle ), 0, 0 );

		} );
		if ( ! work ) return;
		const result = work.next();
		if ( ! result.done ) return;
		work = null;
		close = result.value;
		tops.value = close.tops.texture;
		folds.value = close.folds.texture;

	}

	function blur() {

		work?.return();
		work = null;
		tops.value = overview.tops.texture;
		folds.value = overview.folds.texture;
		release( close );
		close = null;

	}

	const giant = {
		profile, surface, shell, thickness, brightness, update,
		get sharp() {

			return !! close;

		},
		// Bake the large maps a step at a time over the next frames.
		focus() {

			if ( held !== giant ) held?.blur();
			held = giant;
			if ( ! close ) work ??= bake( renderer, tables, CLOSE );

		},
		blur,
		dispose() {

			blur();
			if ( held === giant ) held = null;
			release( overview );
			tables.facts.dispose();
			tables.lanes.dispose();

		}
	};
	return giant;

}
