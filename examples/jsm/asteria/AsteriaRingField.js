// Blocks of ice around a pilot inside a ring.
//
// AsteriaRingBlocks fixes every block to the ring. Each frame the CPU lists
// the tiles of ring near the eye, in float64 and relative to it, so that a ring
// a hundred thousand kilometres across keeps millimetres here. A compute pass
// opens every cell of those tiles, drops the empty, hidden and too small, and
// sorts the rest by size on screen into six levels of detail. Blocks grow in
// from nothing while they are still a pixel or two across, and the sheet in
// AsteriaCloudTops lets go of the same share of its depth at the same
// distance, so the hand-over cannot be seen. Close in, the field draws the
// sheet itself, where the planets' pass could not keep its depth.
//
// Everything is drawn in the ship's own pass, which costs far less than a pass
// of its own. All GPU memory is shared by every ring, since the pilot is only
// ever inside one.
import * as THREE from 'three/webgpu';
import {
	Fn, If, atomicAdd, atomicLoad, atomicStore, computeKernel, float, instanceIndex, instancedArray, mix, modelViewProjection, positionGeometry, select, smoothstep,
	sampler, storage, texture, texture3D, uint, uintBitsToFloat, uniform, uniformArray, unpackHalf2x16, unpackUnorm4x8, varying, vec2, vec3, vec4, vertexIndex, wgslFn
} from 'three/tsl';
import { RING_INNER, RING_OUTER, RING_SAMPLES, ringProfile } from './AsteriaGasGiant.js';
import { giantRing } from './AsteriaCloudTops.js';
import { CAP, CORE, DELIVERED, DUST, GROOVES, LAYER, NARROW, OCTAVES, PERIOD, SHAPES, SMALLEST, SPACING, THIN, TILE, bandFill, column, depthAt, grooves, noising, octave, ringExtent, shaping } from './AsteriaRingBlocks.js';

const TAU = Math.PI * 2;
// Coarsest first: a hexagon turned to the eye, then an icosahedron split up to five times.
// A block takes the next level once it is this many pixels across.
const SWITCH = [ 6, 12, 30, 90, 280, 700 ], LEVELS = 7;
const LIMIT = [ 360000, 140000, 40000, 10000, 2400, 640, 96 ];
const BASE = LIMIT.map( ( _, l ) => LIMIT.slice( 0, l ).reduce( ( a, b ) => a + b, 0 ) );
const TOTAL = LIMIT.reduce( ( a, b ) => a + b, 0 ), MAX_TILES = 8192;
// Blocks clear out of the way of the eye, and in chase view of the hull and the line to it:
// round the eye, round the hull for the sheet behind it, and off the line. Metres.
const COCKPIT = [ 5, 0, 0 ], CHASE = [ 6, 45, 1.5 ];
// The hull's own shape, as an ellipsoid in the ship's frame, in metres: its centre and half widths.
const HULL_CENTRE = new THREE.Vector3( 0, 22.6, - 0.4 ), HULL_HALF = new THREE.Vector3( 64, 19, 80 );
// Grains too fine to draw stay in the sheet, except right around an eye down in the layer.
const HAZE = 2000;
// A thin halo of fine dust round the ring: its share of the optical depth and its scale height in metres.
const HALO_SHARE = 0.05, HALO_HEIGHT = 400;
// The field draws the sheet itself out to this far from the eye, in metres.
const PATCH = 2e6;
// It does so while the eye is within this many metres of the ring's material,
// which also keeps the planets' near plane far enough out for their depth to
// hold: with it a few kilometres out, the planet draws over its own ring.
const CLOSE = 0.6 * PATCH;

const ringHash = wgslFn( `
fn ringHash(v: u32) -> u32 {
	let s = v*747796405u+2891336453u;
	let w = ((s >> ((s >> 28u)+4u)) ^ s)*277803737u;
	return (w >> 22u) ^ w;
}
` );

const ringRandom = wgslFn( `
fn ringRandom(key: u32, n: u32) -> f32 {
	return f32(ringHash(key+n) >> 8u)/16777216.0;
}
`, [ ringHash ] );

const ringKey = wgslFn( `
fn ringKey(seed: u32, k: u32, band: u32, index: u32, cell: u32) -> u32 {
	return ringHash(seed ^ ringHash(k ^ ringHash(band ^ ringHash(index ^ ringHash(cell)))));
}
`, [ ringHash ] );

const ringDepth = wgslFn( `
fn ringDepth(blocked: f32) -> f32 {
	return max(0.0,-log(max(1e-4,1.0-blocked)));
}
` );

// Where the block of one cell is, from the eye, and how big. Same steps as blockAt.
const ringPlace = wgslFn( `
fn ringPlace(key: u32, cell: u32, k: f32, centre: vec3f, axis: vec4f, phase: f32) -> vec4f {
	let smallest = ${ SMALLEST }*exp2(k);
	let side = smallest*${ SPACING.toFixed( 9 ) };
	let height = 9.0*exp2(0.3*(${ OCTAVES - 1 }.0-k));
	let drift = 0.22*side;
	let rise = 0.06*min(side,height);
	let m = 8.0+floor(24.0*ringRandom(key,14u));
	let u = (f32(cell & 15u)+ringRandom(key,2u)-${ TILE / 2 }.0)*side+drift*sin(6.28318531*(m*phase+ringRandom(key,11u)));
	let v = (f32(cell >> 4u)+ringRandom(key,3u)-${ TILE / 2 }.0)*axis.z+drift*sin(6.28318531*((m+5.0)*phase+ringRandom(key,12u)));
	let lift = ringRandom(key,5u);
	let layer = select(height,${ THIN }*height,ringRandom(key,18u) < ${ CORE });
	let y = select(-1.0,1.0,lift >= 0.5)*layer*(-log(1.0-0.9975*fract(lift*2.0)))+rise*sin(6.28318531*((m+2.0)*phase+ringRandom(key,13u)));
	let size = smallest/sqrt(1.0-0.75*ringRandom(key,4u));
	return vec4f(centre+vec3f(axis.x,0.0,axis.y)*u+vec3f(-axis.y,0.0,axis.x)*v+vec3f(0.0,y,0.0),size);
}
`, [ ringRandom ] );

// Slow tumbling about a fixed axis, in whole turns per period.
const ringSpin = wgslFn( `
fn ringSpin(key: u32, size: f32, phase: f32) -> vec4f {
	let z = 2.0*ringRandom(key,7u)-1.0;
	let around = 6.28318531*ringRandom(key,8u);
	let ring = sqrt(max(0.0,1.0-z*z));
	let turns = max(1.0,round((0.012+0.05*ringRandom(key,10u))/sqrt(max(size,0.2))*${ ( PERIOD / TAU ).toFixed( 6 ) }));
	let half = 3.14159265*(ringRandom(key,9u)+fract(turns*phase));
	let s = sin(half);
	return vec4f(ring*cos(around)*s,z*s,ring*sin(around)*s,cos(half));
}
`, [ ringRandom ] );

const ringAway = wgslFn( `
fn ringAway(p: vec3f, centre: vec3f, need: f32) -> vec3f {
	let off = p-centre;
	let d = length(off);
	if (d >= 2.0*need) { return p; }
	let towards = select(vec3f(0.0,1.0,0.0),off/d,d > 1e-4);
	return centre+towards*(need+0.5*d);
}
` );

// Ice drifts aside as the ship comes near, squeezed into a shell round the
// hull's own shape, so small pebbles lie right against it. Off the line from
// the eye to the hull it moves only as far as it is wide, so nothing big hides
// the ship. Nothing is ever in the way, and nothing jumps.
// hull: the hull's centre from the eye; ax, ay, az its axes; half its half widths, 0 for none.
const ringClear = wgslFn( `
fn ringClear(p: vec3f, radius: f32, hull: vec3f, ax: vec3f, ay: vec3f, az: vec3f, half: vec3f, bubble: vec4f) -> vec3f {
	var q = ringAway(p,vec3f(0.0),bubble.x+radius);
	if (half.x <= 0.0) { return q; }
	let e = half+vec3f(radius);
	let off = q-hull;
	let local = vec3f(dot(off,ax),dot(off,ay),dot(off,az))/e;
	let k = length(local);
	if (k < 2.0) {
		let dir = select(vec3f(0.0,1.0,0.0),local/k,k > 1e-4);
		let pushed = dir*(1.0+0.5*k)*e;
		q = hull+ax*pushed.x+ay*pushed.y+az*pushed.z;
	}
	let t = clamp(dot(q,hull)/max(dot(hull,hull),1e-6),0.0,1.0);
	return ringAway(q,hull*t,bubble.z+radius);
}
`, [ ringAway ] );

// Blocks grow in from nothing below a pixel or two, and shrink away at the edge of their octave.
const ringGrow = wgslFn( `
fn ringGrow(d: f32, size: f32, reach: f32, focal: f32) -> f32 {
	return (1.0-smoothstep(0.55*reach,reach,d))*smoothstep(0.35,1.2,size*focal/max(d,0.01));
}
` );

const ringSeen = wgslFn( `
fn ringSeen(p: vec3f, radius: f32, a: vec4f, b: vec4f, c: vec4f, d: vec4f, e: vec4f, f: vec4f) -> f32 {
	let m = min(min(min(dot(a.xyz,p)+a.w,dot(b.xyz,p)+b.w),min(dot(c.xyz,p)+c.w,dot(d.xyz,p)+d.w)),min(dot(e.xyz,p)+e.w,dot(f.xyz,p)+f.w));
	return step(-radius,m);
}
` );

// Share of the ring's material below a height, in a layer of the same scale height as on the CPU.
const ringColumn = wgslFn( `
fn ringColumn(y: f32) -> f32 {
	return select(1.0-0.5*exp(-y/${ LAYER }.0),0.5*exp(y/${ LAYER }.0),y < 0.0);
}
` );

// Optical depth per unit of the column's depth along a line through the layer.
const ringPath = wgslFn( `
fn ringPath(start: f32, end: f32, span: f32) -> f32 {
	let dy = end-start;
	if (abs(dy) < 0.25) { return span*0.5/${ LAYER }.0*exp(-abs(0.5*(start+end))/${ LAYER }.0); }
	return span*abs(ringColumn(end)-ringColumn(start))/abs(dy);
}
`, [ ringColumn ] );

// The level of detail for a block so many pixels across, where its list starts, and how long it may grow.
const ringLevel = wgslFn( `
fn ringLevel(pixels: f32) -> vec3u {
	var level = 0u;
	${ SWITCH.map( ( s, l ) => `if (pixels >= ${ s.toFixed( 1 ) }) { level = ${ l + 1 }u; }` ).join( '\n\t' ) }
	var base = array<u32,${ LEVELS }>(${ BASE.map( b => b + 'u' ).join( ',' ) });
	var limit = array<u32,${ LEVELS }>(${ LIMIT.map( b => b + 'u' ).join( ',' ) });
	return vec3u(level,base[level],limit[level]);
}
` );

const ringPack = wgslFn( `
fn ringPack(p: vec3f, scale: f32) -> vec4u {
	return bitcast<vec4u>(vec4f(p,scale));
}
` );

// Sunlight left after crossing the ring's material between a block and the
// sun. Near the equinox the sheet keeps some light on the rings, and so do the blocks.
const ringSun = wgslFn( `
fn ringSun(key: u32, height: f32, depth: f32, light: vec3f) -> f32 {
	let below = ringColumn(height);
	let enter = 0.18+0.82*abs(light.y);
	let over = select(below,1.0-below,light.y >= 0.0);
	return exp(-min(depth,6.0)*over/enter*(0.5+ringRandom(key,17u)));
}
`, [ ringColumn, ringRandom ] );

// The tumble, and light: sun through the ring above or below, the planet, and the ring around.
const ringLit = wgslFn( `
fn ringLit(p: vec3f, size: f32, key: u32, phase: f32, height: f32, depth: f32, eye: vec3f, light: vec3f, metres: f32) -> vec4u {
	let q = ringSpin(key,size,phase);
	let tau = min(depth,6.0);
	let below = ringColumn(height);
	let sun = ringSun(key,height,depth,light);
	let at = eye+p/metres;
	let shine = 0.05*max(0.0,0.4+dot(normalize(at),light))/max(dot(at.xz,at.xz),1.0)*(0.35+0.65*exp(-2.0*tau*min(below,1.0-below)));
	// Ring light from below and above. Ice this bright scatters light many
	// times, so deep in the layer it fades far more slowly than the direct sun.
	let toward = select(below,1.0-below,light.y >= 0.0);
	let diffuse = exp(-0.45*tau*toward);
	let under = (1.0-exp(-tau*below))*diffuse;
	let over = (1.0-exp(-tau*(1.0-below)))*diffuse;
	return vec4u(pack2x16float(q.xy),pack2x16float(q.zw),pack2x16float(vec2f(sun,shine)),pack2x16float(vec2f(under,over)));
}
`, [ ringSpin, ringColumn, ringSun ] );

// How bright the sheet is per unit of its cover, seen from here, against the
// average of sunlight on a lumpy block. The sheet is a layer of many blocks, so
// light bounced between them fills in what a single block leaves dark. Below
// the sheet's brightness the blocks gain a fill of ring light. Above it, they
// dim. Only small blocks, which take over from the sheet, follow it closely:
// a block seen large keeps its own light and shade.
const ringMatch = wgslFn( `
fn ringMatch(p: vec3f, depth: f32, light: vec3f, sun: f32, side: f32) -> vec2f {
	// Blocks merge into the ring as it looks from the eye's own side of the plane.
	let u = -normalize(p);
	let v = vec3f(u.x,abs(u.y)*select(-1.0,1.0,side >= 0.0),u.z);
	let leave = max(abs(v.y),0.015);
	let enter = 0.18+0.82*abs(light.y);
	var bounce = enter/(enter+leave)*(1.0-exp(-depth*(1.0/enter+1.0/leave)));
	if (v.y*light.y < 0.0) {
		let spread = select(leave-enter,0.004,abs(leave-enter) < 0.004);
		bounce = enter/spread*(exp(-depth/(enter+spread))-exp(-depth/enter));
	}
	let cover = 1.0-exp(-depth/leave);
	let turned = -dot(light,v);
	let ice = 0.62+0.75*pow(max(0.0,-turned),2.0)+0.5*pow(max(0.0,-turned),60.0);
	let sheet = bounce/max(cover,0.0008)*ice*6.6;
	let a = acos(clamp(dot(light,v),-1.0,1.0));
	// Blue faces and hollows leave a block darker on average than its frost.
	let block = 3.2*0.5*max((sin(a)+(3.14159265-a)*cos(a))/3.14159265,0.02)*sun;
	return select(vec2f(sheet/block,0.0),vec2f(1.0,(sheet-block)/3.2),sheet >= block);
}
` );

// The planet's shadow with sunset light at its edge, and the colour of the ice, as on the sheet.
const ringLook = wgslFn( `
fn ringLook(p: vec3f, key: u32, stuff: vec4f, eye: vec3f, light: vec3f, metres: f32, depth: f32, pixels: f32, height: f32) -> vec4u {
	let at = eye+p/metres;
	let along = max(0.0,-dot(at,light));
	let miss = length(at+along*light);
	let blur = 0.006+0.004*along;
	let day = smoothstep(1.0-blur,1.0+blur,miss);
	let colour = mix(vec3f(0.96,0.96,0.95),vec3f(0.95,0.71,0.48),stuff.z)*(0.18+0.82*stuff.y)*(0.88+0.24*ringRandom(key,16u));
	let shape = u32(floor(ringRandom(key,6u)*${ SHAPES }.0));
	return vec4u(pack2x16float(vec2f(day,0.6+0.6*ringRandom(key,15u))),shape | (key << 8u),pack4x8unorm(vec4f(colour,stuff.w)),pack2x16float(mix(min(ringMatch(p,depth,light,ringSun(key,height,depth,light),eye.y),vec2f(6.0,8.0)),vec2f(1.0,0.0),smoothstep(4.0,40.0,pixels))));
}
`, [ ringRandom, ringMatch, ringSun ] );

// A flat shape facing the eye. corner: a corner of it, on or round the unit circle.
const ringFace = wgslFn( `
fn ringFace(centre: vec3f, corner: vec2f, radius: f32) -> vec3f {
	let toward = normalize(centre);
	let side = normalize(cross(toward,select(vec3f(0.0,1.0,0.0),vec3f(1.0,0.0,0.0),abs(toward.y) > 0.99)));
	let up = cross(side,toward);
	return centre+(side*corner.x+up*corner.y)*radius;
}
` );

// A block too small to see: the average of sunlight on a lumpy block from this
// side, the ring's light and the planet's, as the sheet is matched against.
const ringDot = wgslFn( `
fn ringDot(at: vec3f, lit: vec4f, tone: vec4f, extra: vec4f, fills: vec2f, light: vec3f, sunlight: vec3f, body: vec3f, planet: vec3f) -> vec3f {
	let v = normalize(-at);
	let a = acos(clamp(dot(light,v),-1.0,1.0));
	let side = max((sin(a)+(3.14159265-a)*cos(a))/3.14159265,0.0);
	let rim = mix(vec3f(1.0,0.45,0.2),vec3f(1.0),smoothstep(0.0,1.0,extra.x));
	let solar = sunlight*rim*(extra.x*lit.x*fills.x);
	let enter = 0.18+0.82*abs(light.y);
	let ground = sunlight*(enter*extra.x*0.55)*(lit.z+lit.w);
	let shine = body*sunlight*(lit.y*0.5);
	let fill = sunlight*rim*(extra.x*fills.y*(0.45+0.55*lit.x));
	return 3.2*tone.rgb*(solar*0.5*side+ground+shine+fill+vec3f(0.0015));
}
` );

// Depth for the blocks. Up to the knee it is the lens's own, so ship, cabin and
// blocks hide each other properly. Beyond, where only blocks are, it climbs to
// the far plane on a logarithm and keeps its precision however near the lens begins.
const ringDistance = wgslFn( `
fn ringDistance(clip: vec4f, near: f32, knee: f32, far: f32) -> vec4f {
	// In a flight's own scene the blocks are the nearest things in it: keep them
	// in front of its near plane, in order among themselves.
	if (near < 0.0) { return vec4f(clip.xy,clip.w*0.001*clamp(log(max(clip.w,0.5)/0.5)/log(far/0.5),0.0,1.0),clip.w); }
	if (knee <= 0.0 || clip.w <= knee) { return clip; }
	let base = far/(far-near)*(1.0-near/knee);
	let t = min(log(clip.w/knee)/log(far/knee),1.0);
	return vec4f(clip.xy,mix(base,1.0,t)*clip.w,clip.w);
}
` );

const ringTurn = wgslFn( `
fn ringTurn(q: vec4f, v: vec3f) -> vec3f {
	return v+2.0*cross(q.xyz,cross(q.xyz,v)+q.w*v);
}
` );

// Bright grainy frost, and blue ice where the frost has broken away: pale
// and bright where a broken face is thin at its edge, deep within, with white
// fracture lines through it. Shade is lit by the ring all round and by light
// that scatters through frost and thin ice. extra: day, frost line, size, seed.
// surface: whether a face is broken, how hollow it lies, how far inside its face.
const ringIce = wgslFn( `
fn ringIce(grains: texture_3d<f32>, grainsSampler: sampler, normal: vec3f, at: vec3f, object: vec3f, surface: vec4f, lit: vec4f, tone: vec4f, extra: vec4f, fills: vec2f, light: vec3f, sunlight: vec3f, body: vec3f, planet: vec3f, detail: f32) -> vec3f {
	let v = normalize(-at);
	let size = extra.z;
	// Crags and cracks follow the size of the block. Frost has the same grain on every block, in metres.
	let metre = object*size;
	let foot = max(length(dpdx(object)),length(dpdy(object)));
	let span = foot*size;
	// One lattice cell of the noise volume is an eighth of it. Each is read only while it is wider than a pixel.
	var a = vec4f(0.5);
	var b = vec4f(0.5);
	var c = vec4f(0.5);
	var e = vec4f(0.5);
	if (detail > 0.5) {
		a = textureSampleLevel(grains,grainsSampler,object*0.625,0.0);
		if (foot < 0.02) { b = textureSampleLevel(grains,grainsSampler,object*1.625+vec3f(0.59),0.0); }
		if (span < 0.05) { c = textureSampleLevel(grains,grainsSampler,metre*0.75+vec3f(0.91),0.0); }
		if (span < 0.012) { e = textureSampleLevel(grains,grainsSampler,metre*3.0+vec3f(0.39),0.0); }
	}
	// Each kind of relief fades while its features are still several pixels
	// across, and is gone before its read is skipped, so pixels never disagree.
	let lumps = a.x-0.5;
	let fold = 1.0-smoothstep(0.025,0.05,foot);
	let crack = 1.0-smoothstep(0.0096,0.019,foot);
	let crags = (b.x-0.5)*crack;
	let chips = (b.y-0.5)*crack;
	let coarse = 1.0-smoothstep(0.02,0.05,span);
	let small = 1.0-smoothstep(0.005,0.012,span);
	let grain = (c.x-0.5)*coarse;
	let fine = (e.x-0.5)*small;
	let sharp = 1.0-smoothstep(0.012,0.03,span);
	// Where the frost broke away: a crisp, ragged line, never thinner than a pixel.
	let edge = surface.x+0.3*(grain+0.5*lumps+0.4*(b.z-0.5)*crack)-extra.y;
	// A block only a few pixels across shows the sheet's colour, as it will once it is part of it.
	let blue = smoothstep(-1.0,1.0,edge/max(0.02,fwidth(edge)))*(1.0-0.8*smoothstep(0.82,0.92,c.z)*smoothstep(0.35,0.6,c.w)*sharp)*smoothstep(0.3,0.08,foot);
	// White fracture lines through the ice: three planes through each block,
	// straight across its faces with a slight waver, broken into lengths.
	var line = 0.0;
	let k = u32(extra.w*16777216.0);
	for (var i = 0u; i < 3u; i++) {
		let g = ringHash(k ^ (i*0x9e3779b9u));
		let across = normalize(vec3f(f32(g & 255u),f32((g >> 8u) & 255u),f32((g >> 16u) & 255u))/127.5-1.0);
		let gap = abs(dot(object,across)-(f32(g >> 24u)/255.0-0.5)*0.6+0.012*(b.x-0.5));
		let w = 0.004+fwidth(gap);
		line = max(line,(1.0-smoothstep(0.0,w,gap))*smoothstep(0.35,0.55,ringRandom(g,1u)*0.6+a.z*0.7));
	}
	line *= fold;
	let h = (size*(0.05*lumps*fold+0.025*crags+0.01*chips)+0.02*grain+0.006*fine)*(1.0-0.7*blue);
	let dx = dpdx(at);
	let dy = dpdy(at);
	let dhx = dpdx(h);
	let dhy = dpdy(h);
	let n0 = normalize(normal);
	let r1 = cross(dy,n0);
	let r2 = cross(n0,dx);
	let det = dot(dx,r1);
	let raw = abs(det)*n0-sign(det)*(dhx*r1+dhy*r2);
	let n = select(n0,normalize(raw),dot(raw,raw) > 0.0);
	let hollow = surface.y;
	let nl = dot(n,light);
	// Seen from afar a block takes the sheet's colour. Close up its frost is clean and grainy.
	let near = smoothstep(0.1,0.02,foot);
	let white = vec3f(min(1.0,dot(tone.rgb,vec3f(0.2126,0.7152,0.0722))*1.25))*vec3f(0.97,0.99,1.03);
	let frosted = mix(tone.rgb,white,0.85*near)*(0.94+0.3*((e.y-0.5)*small+0.8*(c.y-0.5)*coarse+0.5*(b.y-0.5)*crack));
	let rim = mix(vec3f(1.0,0.45,0.2),vec3f(1.0),smoothstep(0.0,1.0,extra.x));
	let solar = sunlight*rim*(extra.x*lit.x*fills.x);
	// Light from the bright ring all round, and from the planet, cooled by the blue ice about.
	let enter = 0.18+0.82*abs(light.y);
	let ground = tone.rgb*sunlight*(enter*extra.x*1.1)*(lit.z*clamp(0.5-0.5*n.y,0.0,1.0)+lit.w*clamp(0.5+0.5*n.y,0.0,1.0));
	let shine = body*sunlight*(lit.y*1.0*clamp(0.2+0.8*dot(n,planet),0.0,1.0));
	let fill = sunlight*rim*(extra.x*fills.y*(0.45+0.55*lit.x));
	let around = (ground+shine+fill+vec3f(0.002))*(1.0-0.55*hollow)*vec3f(0.86,0.95,1.12);
	let through = pow(max(0.0,-dot(v,light)),4.0);
	let thin = pow(1.0-abs(dot(n,v)),2.5);
	// Frost scatters light into its own shade, brightest with the sun behind the eye.
	let back = pow(max(0.0,dot(v,light)),6.0);
	let wrap = clamp((nl+0.45)/1.45,0.0,1.0);
	let frost = frosted*(solar*(wrap*(1.0+0.5*back)*(1.0-0.3*hollow)+(through+0.25*max(0.0,-nl))*thin*0.9)+around);
	// Clear ice: a sharp highlight off its faces, and sunlight scattered within it,
	// strongest where the face is thin at its edge.
	let halfway = normalize(light+v);
	let gloss = pow(max(0.0,dot(n,halfway)),220.0)*(0.04+0.96*pow(1.0-max(0.0,dot(v,halfway)),5.0))*step(0.0,nl)*14.0;
	let tint = smoothstep(-0.35,0.35,a.y-0.5+0.6*grain);
	// How deep the ice is beneath a face: thin and pale towards its edge,
	// deepest within, never one even tone across it.
	let depth = clamp(surface.z*0.85+0.45*(a.y-0.5)+0.3*(c.x-0.5)*coarse+0.25*(b.z-0.5)*crack,0.0,1.0);
	let pale = vec3f(0.6,0.86,0.98);
	let mid = vec3f(0.26,0.6,0.93);
	let dark = mix(vec3f(0.09,0.34,0.76),vec3f(0.16,0.46,0.86),tint);
	let deep = mix(mix(pale,mid,smoothstep(0.0,0.45,depth)),dark,smoothstep(0.35,1.0,depth))*(0.6+0.55*dot(tone.rgb,vec3f(0.333)));
	// Sunlight that entered elsewhere on the block and scattered through the
	// ice lights even a face in shade, most where the ice is thin.
	let within = sunlight*rim*(extra.x*lit.x)*(0.32+0.6*(1.0-depth)*(1.0-depth));
	let glow = vec3f(0.2,0.55,1.0)*(through*(0.06+2.2*thin)+0.12*clamp(-nl,0.0,1.0));
	let ice = deep*(solar*clamp(nl*0.8+0.2,0.0,1.0)*(1.0-0.3*hollow)+around)+solar*(glow*deep*2.2+vec3f(gloss))+within*mix(vec3f(0.25,0.62,0.95),pale,1.0-depth)*0.9
		+(solar*0.55+around*2.0+within)*vec3f(0.8,0.92,1.0)*line
		// Clear ice mirrors the bright ring round it, most at a glancing angle.
		+(around*3.0+solar*0.12)*(0.03+0.5*pow(1.0-abs(dot(n,v)),5.0))*vec3f(0.92,0.97,1.0);
	// Glints off single crystals of frost, while they are no smaller than a pixel.
	var flash = 0.0;
	if (detail > 0.5 && span < 0.083) {
		let cell = bitcast<vec3u>(vec3i(floor(metre*12.0)));
		let g = ringHash((cell.x*73856093u) ^ (cell.y*19349663u) ^ (cell.z*83492791u) ^ u32(extra.w*16777216.0));
		let facet = normalize(n+0.5*(vec3f(f32(g & 255u),f32((g >> 8u) & 255u),f32((g >> 16u) & 255u))/127.5-1.0));
		flash = pow(max(0.0,dot(reflect(-light,facet),v)),300.0)*step(0.8,f32(g >> 24u)/255.0)*(1.0-smoothstep(0.3,1.0,span*12.0))*25.0*step(0.0,nl);
	}
	return 3.2*(mix(frost,ice,blue)+solar*flash*(1.0-blue));
}
`, [ ringHash, ringRandom ] );

// The sheet's remaining share of its depth at distance d from the eye, all
// lengths in one unit. reach: how far the smallest blocks are drawn, 0 when
// none are. Close to the eye the sheet stands only for the material on its
// side of the eye: side is that share of the column, a half at the plane and
// all of it above the layer. dust: the table's own share of dust, which never becomes blocks.
const ringLeft = wgslFn( `
fn ringLeft(d: f32, reach: f32, side: f32, haze: f32, dust: f32) -> f32 {
	if (reach <= 0.0) { return 1.0; }
	var sum = 0.0;
	var far = reach;
	for (var k = 0; k < ${ OCTAVES }; k++) {
		let keep = 1.0-smoothstep(0.55*far,far,d);
		sum += keep*keep;
		far *= 2.0;
	}
	let near = 1.0-smoothstep(0.5*haze,haze,d);
	// The blocks drawn cover only part of their share; the sheet keeps the rest.
	return max(0.0,1.0-${ ( DELIVERED * ( 1 - DUST ) / OCTAVES ).toFixed( 6 ) }*sum*(1.0-dust))*mix(1.0,side,near);
}
` );

// Grain in the near sheet where blocks too small to draw would be a pixel or
// two across: a share of cover and of brightness, in cells fixed to the ring
// that halve in size as the eye comes closer. at: from the eye, in metres.
// anchor: the eye's place in the ring plane, modulo 4096 m. It fades where even
// the largest blocks are far below a pixel, so the far sheet stays smooth.
const ringCell = wgslFn( `
fn ringCell(q: vec2f, size: f32, salt: u32) -> f32 {
	let m = vec2i(i32(4096.0/size));
	let c = ((vec2i(floor(q/size)) % m)+m) % m;
	return f32(ringHash((bitcast<u32>(c.x)*73856093u) ^ (bitcast<u32>(c.y)*19349663u) ^ salt) >> 8u)/16777216.0;
}
`, [ ringHash ] );

// Smooth noise over the ring plane on a lattice of k cells to 4,194,304 m, so
// it tiles with its anchor yet never repeats in view. q: metres, so wrapped.
const ringClump = wgslFn( `
fn ringClump(q: vec2f, k: f32) -> f32 {
	let x = q*k/4194304.0;
	let i = floor(x);
	let f = x-i;
	let u = f*f*(3.0-2.0*f);
	let m = i32(k);
	var n: array<f32,4>;
	for (var c = 0; c < 4; c++) {
		let o = ((vec2i(i)+vec2i(c & 1,c >> 1u)) % vec2i(m)+vec2i(m)) % vec2i(m);
		n[c] = f32(ringHash((bitcast<u32>(o.x)*73856093u) ^ (bitcast<u32>(o.y)*19349663u) ^ u32(k)) >> 8u)/16777216.0;
	}
	return mix(mix(n[0],n[1],u.x),mix(n[2],n[3],u.x),u.y);
}
`, [ ringHash ] );

// Sun glinting off single grains in the floor, in cells fixed to the ring a
// pixel or two across. at: from the eye, in metres. Sparkles as you move.
const ringGlint = wgslFn( `
fn ringGlint(at: vec3f, anchor: vec2f, light: vec3f) -> f32 {
	let foot = sqrt(length(dpdx(at))*length(dpdy(at)));
	let size = exp2(ceil(log2(max(foot*1.3,0.01))));
	let q = at.xz+anchor;
	let m = vec2i(i32(4096.0/size));
	let c = ((vec2i(floor(q/size)) % m)+m) % m;
	let g = ringHash((bitcast<u32>(c.x)*73856093u) ^ (bitcast<u32>(c.y)*19349663u) ^ 5u);
	let up = select(-1.0,1.0,at.y < 0.0);
	let facet = normalize(vec3f(f32(g & 255u)/127.5-1.0,up*1.6,f32((g >> 8u) & 255u)/127.5-1.0));
	let v = normalize(-at);
	let lit = pow(max(0.0,dot(reflect(-light,facet),v)),180.0)*step(0.985,f32(g >> 24u)/255.0);
	return lit*(1.0-smoothstep(150.0,1200.0,foot));
}
`, [ ringHash ] );

// The ring's material between the eye and space, seen as a haze that is
// nearly opaque along the plane and thins away from it, so the floor never
// meets space in a line. dir: the view in the ring's frame. height: the eye
// above the plane, metres. tau: the ring's optical depth there. Two parts:
// the layer of blocks and grains beyond the eye, whose fine dust reaches twice
// as high as the blocks, and seen only away from the plane, where blocks and
// sheet do not stand for it; and a thin halo of fine dust far taller, on both
// sides, which gives the ring a soft, luminous edge from above it too.
const ringHaze = wgslFn( `
fn ringHaze(dir: vec3f, height: f32, tau: f32) -> f32 {
	let up = select(-dir.y,dir.y,height >= 0.0);
	let h = abs(height);
	// The path through the layer grows towards the horizon, but smoothly over
	// about ten pixels, not to a sharp bright core one pixel high.
	let s = sqrt(up*up+0.000144);
	// Away from the plane the eye sees the dust beyond it, towards the plane the
	// dust between it and the ring. The two blend across the horizon, so its
	// brightest strip never ends in a line there.
	let away = smoothstep(-0.03,0.03,up);
	let unresolved = mix(${ DUST.toFixed( 3 ) },1.0,1.0-smoothstep(0.0,0.15,max(up,0.0)));
	var t = tau*0.5*exp(-h/${ ( 2 * LAYER ).toFixed( 1 ) })*unresolved*away;
	// The painted sheet stands for all of it from higher up: fade before it is dropped.
	// Thin, dusty rings keep a halo too, so their edge never ends in a line; gaps have none.
	let halo = max(tau,0.6)*smoothstep(0.0,0.05,tau)*${ ( HALO_SHARE / 2 ).toFixed( 4 ) }*(1.0-smoothstep(${ ( 4 * HALO_HEIGHT ).toFixed( 1 ) },${ ( 7 * HALO_HEIGHT ).toFixed( 1 ) },h));
	t += halo*mix(1.0-exp(-h/${ HALO_HEIGHT.toFixed( 1 ) }),exp(-h/${ HALO_HEIGHT.toFixed( 1 ) }),away);
	return 0.92*(1.0-exp(-t/s));
}
` );

// Single grains of dust catching the sun, in cells of the sky a pixel or so
// across, fixed to the ring's frame. They sparkle where the haze is.
const ringSparkle = wgslFn( `
fn ringSparkle(dir: vec3f, light: vec3f) -> f32 {
	let size = max(length(fwidth(dir))*1.3,1e-5);
	let a = vec2f(atan2(dir.z,dir.x),asin(clamp(dir.y,-1.0,1.0)));
	let c = bitcast<vec2u>(vec2i(floor(a/size)));
	let g = ringHash((c.x*73856093u) ^ (c.y*19349663u) ^ 11u);
	let facet = normalize(vec3f(f32(g & 255u),f32((g >> 8u) & 255u),f32((g >> 16u) & 255u))/127.5-1.0);
	let flash = 0.25+0.75*pow(max(0.0,dot(reflect(-light,facet),-dir)),4.0);
	return step(0.988,f32(g >> 24u)/255.0)*flash;
}
`, [ ringHash ] );

// Smooth noise from 0 to 1 on a unit lattice: soft blobs, never hard cells.
const ringSoft = wgslFn( `
fn ringSoft(a: vec2f, salt: u32) -> f32 {
	let i = floor(a);
	let f = a-i;
	let u = f*f*(3.0-2.0*f);
	var n: array<f32,4>;
	for (var c = 0; c < 4; c++) {
		let o = bitcast<vec2u>(vec2i(i)+vec2i(c & 1,c >> 1u));
		n[c] = f32(ringHash((o.x*83492791u) ^ (o.y*73856093u) ^ salt) >> 8u)/16777216.0;
	}
	return mix(mix(n[0],n[1],u.x),mix(n[2],n[3],u.x),u.y);
}
`, [ ringHash ] );

// Where the floor meets the horizon it thins out instead of ending in a line:
// a fade mottled by soft noise a few pixels across, fixed to the ring's frame.
// s: how far from the horizon, as a sine; span: from how far it starts; fade:
// 1 to thin to nothing at the horizon, as from the ring's shadowed side.
// Returns cover and brightness. ringThinMean is its average cover, for the
// painted sheet beyond, so the two meet without a seam.
const ringThin = wgslFn( `
fn ringThin(dir: vec3f, s: f32, span: f32, fade: f32) -> vec2f {
	// A lattice two to four pixels across, the same size all along the horizon.
	let pixel = max(max(length(dpdx(dir)),length(dpdy(dir))),1e-6);
	let size = exp2(ceil(log2(pixel*2.0)));
	let t = 1.0-smoothstep(0.003,span,s);
	if (t <= 0.0) { return vec2f(1.0); }
	let a = vec2f(atan2(dir.z,dir.x),asin(clamp(dir.y,-1.0,1.0)))/size;
	let n = ringSoft(a,29u);
	let m = ringSoft(a+vec2f(17.3,5.1),31u);
	let top = 1.0-t*(0.3+0.65*n);
	let below = clamp(1.0-1.2*t+(n-0.5)*1.6*t*(1.0-t),0.0,1.0);
	return vec2f(mix(top,below,fade),1.0+t*(0.5*m-0.15));
}
`, [ ringSoft ] );

const ringThinMean = wgslFn( `
fn ringThinMean(s: f32, span: f32, fade: f32) -> f32 {
	let t = 1.0-smoothstep(0.003,span,s);
	return mix(1.0-0.625*t,clamp(1.0-1.2*t,0.0,1.0),fade);
}
` );

const ringGrain = wgslFn( `
fn ringGrain(at: vec3f, anchor: vec2f, wide: vec2f) -> vec2f {
	let across = length(dpdx(at));
	let tall = length(dpdy(at));
	let foot = max(across,tall);
	let level = clamp(log2(max(foot*1.5,0.01)),-6.0,10.0);
	let base = floor(level);
	let t = level-base;
	let q = at.xz+anchor;
	let small = exp2(base);
	let a = mix(ringCell(q,small,1u),ringCell(q,small*2.0,1u),t);
	let b = mix(ringCell(q,small,2u),ringCell(q,small*2.0,2u),t);
	// Cells seen at a grazing angle would stretch into bars. Let them go.
	let amount = (1.0-smoothstep(25.0,200.0,foot))*(1.0-smoothstep(2.0,5.0,foot/max(min(across,tall),1e-6)));
	// Drifts and lanes of ice a few hundred metres and a kilometre across, which
	// keep the floor uneven out to the horizon.
	let far = at.xz+wide;
	let drift = (ringClump(far,22000.0)-0.5)*(1.0-smoothstep(40.0,120.0,min(across,tall)))+0.6*(ringClump(far,4096.0)-0.5)*(1.0-smoothstep(200.0,700.0,min(across,tall)));
	return vec2f((1.0+0.7*(a-0.5)*amount)*(1.0+0.5*drift),(1.0+0.5*(b-0.5)*amount)*(1.0+0.35*drift));
}
`, [ ringCell, ringClump ] );

// How far blocks were cleared from in front of a point of the sheet, 0 to 1:
// the space round the eye and the ship, and the line between them, is empty,
// so what the sheet would leave to blocks there must be its own again.
// at: the sheet point from the eye. ship: from the eye. bubble: as ringClear.
const ringCleared = wgslFn( `
fn ringCleared(at: vec3f, ship: vec3f, bubble: vec4f) -> f32 {
	let d = length(at);
	let dir = at/max(d,1e-3);
	// Rays that pass through the clearing round the ship on their way out.
	let t = dot(ship,dir);
	let miss = length(ship-dir*clamp(t,0.0,d));
	let round = (1.0-smoothstep(0.6*bubble.y,1.2*bubble.y,miss))*step(0.0,t);
	// Rays that leave along the line from the eye to the ship.
	let far = max(length(ship),1e-3);
	let off = length(cross(dir,ship/far))*min(d,far);
	let line = (1.0-smoothstep(0.6*bubble.z,1.2*bubble.z,off))*step(0.0,t);
	return max(round,line)*step(1.0,bubble.y);
}
` );

// Close in, the field draws the sheet itself. The two halves share its depth across a band.
const ringHalf = wgslFn( `
fn ringHalf(alpha: f32, left: f32, d: f32, radius: f32, near: f32) -> f32 {
	let w = select(1.0,smoothstep(0.75*radius,radius,d),radius > 0.0);
	let share = left*select(w,1.0-w,near > 0.5);
	return 1.0-pow(1.0-min(alpha,0.9999),max(share,1e-5));
}
` );

// Shapes and grain take a second to make, so they are made in small steps
// while the browser is idle, and finished at once only if a ring is reached first.
const idle = globalThis.requestIdleCallback ?? ( work => setTimeout( () => work( { timeRemaining: () => 8 } ), 100 ) );
let library = null, idling = false;
const making = ( function* () {

	const made = yield* shaping();
	library = { ...made, noise: yield* noising() };

} )();
function work( deadline ) {

	while ( ! library && deadline.timeRemaining() > 3 ) making.next();
	if ( ! library ) idle( work );

}

const shapes = () => {

	while ( ! library ) making.next();
	return library;

};

let engine = null;

// Buffers, passes and meshes, made once for every ring the pilot visits.
function createEngine( renderer ) {

	const { levels, data, offsets, noise } = shapes();
	const tileData = new Float32Array( MAX_TILES * 8 ), tileKeys = new Uint32Array( MAX_TILES * 4 );
	const tiles = instancedArray( tileData, 'vec4' ).toReadOnly(), keys = instancedArray( tileKeys, 'uvec4' ).toReadOnly();
	// The ring's table, then its grooves in the first channel.
	const table = instancedArray( new Float32Array( ( RING_SAMPLES + GROOVES ) * 4 ), 'vec4' ).toReadOnly();
	const surfaces = instancedArray( data, 'vec4' ).toReadOnly();
	const written = instancedArray( TOTAL * 3, 'uvec4' );
	const read = storage( written.value, 'uvec4' ).toReadOnly();
	const args = new THREE.IndirectStorageBufferAttribute( new Uint32Array( LEVELS * 5 ), 5 );
	const counts = storage( args, 'uint' ).toAtomic();

	const seed = uniform( 0, 'uint' ), candidates = uniform( 0, 'uint' ), phase = uniform( 0 ), metres = uniform( 1 ), camY = uniform( 0 );
	const lens = uniform( new THREE.Vector3() );
	const eye = uniform( new THREE.Vector3() ), light = uniform( new THREE.Vector3( 0, 1, 0 ) ), focal = uniform( 1000 ), reach = uniform( 1 );
	const ship = uniform( new THREE.Vector3() ), bubble = uniform( new THREE.Vector4() ), half = uniform( new THREE.Vector3() );
	const axisA = uniform( new THREE.Vector3( 1, 0, 0 ) ), axisB = uniform( new THREE.Vector3( 0, 1, 0 ) ), axisC = uniform( new THREE.Vector3( 0, 0, 1 ) );
	const planes = uniformArray( Array.from( { length: 6 }, () => new THREE.Vector4() ), 'vec4' );
	const sunlight = uniform( new THREE.Color( 1, 1, 1 ) ), body = uniform( new THREE.Color() ), planet = uniform( new THREE.Vector3( 1, 0, 0 ) ), gain = uniform( 1 );

	const reset = Fn( () => {

		for ( let l = 0; l < LEVELS; l ++ ) atomicStore( counts.element( l * 5 + 1 ), uint( 0 ) );

	} )().compute( 1 );

	// An overfull level draws what it holds.
	const clamp = Fn( () => {

		for ( let l = 0; l < LEVELS; l ++ ) {

			const count = atomicLoad( counts.element( l * 5 + 1 ) ).toVar();
			atomicStore( counts.element( l * 5 + 1 ), count.min( LIMIT[ l ] ) );

		}

	} )().compute( 1 );

	const cull = computeKernel( Fn( () => {

		const c = instanceIndex;
		If( c.lessThan( candidates ), () => {

			const tile = c.shiftRight( 8 ), cell = c.bitAnd( 255 );
			const a = tiles.element( tile.mul( 2 ) ), b = tiles.element( tile.mul( 2 ).add( 1 ) ), id = keys.element( tile );
			const k = id.z.toFloat();
			const key = ringKey( { seed, k: id.z, band: id.x, index: id.y, cell } ).toVar();
			// The table at the centre of the cell, as blockAt reads it.
			const r = a.w.add( cell.bitAnd( 15 ).toFloat().add( 0.5 - TILE / 2 ).mul( k.exp2().mul( SMALLEST * SPACING ) ) ).div( metres );
			const x = r.sub( RING_INNER ).mul( RING_SAMPLES / ( RING_OUTER - RING_INNER ) ).sub( 0.5 ).toVar();
			const i = x.floor();
			const stuff = mix( table.element( i.clamp( 0, RING_SAMPLES - 1 ).toUint() ), table.element( i.add( 1 ).clamp( 0, RING_SAMPLES - 1 ).toUint() ), x.sub( i ) ).toVar();
			const g = r.sub( RING_INNER ).mul( NARROW / ( RING_OUTER - RING_INNER ) ).fract().mul( GROOVES ).sub( 0.5 ).toVar();
			const gi = g.floor();
			const groove = mix( table.element( gi.clamp( 0, GROOVES - 1 ).toUint().add( RING_SAMPLES ) ).x, table.element( gi.add( 1 ).clamp( 0, GROOVES - 1 ).toUint().add( RING_SAMPLES ) ).x, g.sub( gi ) );
			const depth = ringDepth( { blocked: stuff.x } ).mul( groove.sub( 0.4 ).mul( 1.1 ).add( 1 ) ).toVar();
			If( ringRandom( { key, n: uint( 1 ) } ).lessThan( depth.min( CAP ).div( CAP ).mul( stuff.w.oneMinus() ) ), () => {

				const place = ringPlace( { key, cell, k, centre: a.xyz, axis: b, phase } ).toVar();
				const size = place.w;
				const p = ringClear( { p: place.xyz, radius: size.mul( 0.5 ), hull: ship, ax: axisA, ay: axisB, az: axisC, half, bubble } ).toVar();
				const d = p.length().toVar();
				const grow = ringGrow( { d, size, reach: reach.mul( k.exp2() ), focal } ).toVar();
				const seen = ringSeen( { p, radius: size.mul( 0.6 ), a: planes.element( 0 ), b: planes.element( 1 ), c: planes.element( 2 ), d: planes.element( 3 ), e: planes.element( 4 ), f: planes.element( 5 ) } );
				// Blocks deep behind others in a dense ring are hidden anyway.
				const hidden = depth.min( 6 ).mul( ringPath( { start: camY, end: camY.add( p.y ), span: d } ) );
				If( grow.greaterThan( 0.01 ).and( seen.greaterThan( 0.5 ) ).and( hidden.lessThan( 2.6 ) ), () => {

					const pixels = size.mul( grow ).mul( focal ).div( d.max( 0.01 ) );
					const choice = ringLevel( { pixels } ).toVar();
					const slot = atomicAdd( counts.element( choice.x.mul( 5 ).add( 1 ) ), uint( 1 ) ).toVar();
					If( slot.lessThan( choice.z ), () => {

						const at = choice.y.add( slot ).mul( 3 );
						written.element( at ).assign( ringPack( { p, scale: size.mul( grow ) } ) );
						written.element( at.add( 1 ) ).assign( ringLit( { p, size, key, phase, height: camY.add( p.y ), depth, eye, light, metres } ) );
						written.element( at.add( 2 ) ).assign( ringLook( { p, key, stuff, eye, light, metres, depth, pixels, height: camY.add( p.y ) } ) );

					} );

				} );

			} );

		} );

	} )(), [ 64 ] );

	const volume = new THREE.Data3DTexture( noise, 64, 64, 64 );
	volume.wrapS = volume.wrapT = volume.wrapR = THREE.RepeatWrapping;
	volume.minFilter = volume.magFilter = THREE.LinearFilter;
	volume.needsUpdate = true;
	const grains = texture3D( volume, vec3( 0 ) );
	// The blocks join the scene that holds the ship for one pass, so they cost no pass of their own.
	const group = new THREE.Group();
	group.name = 'Ring field';
	const scene = new THREE.Scene();
	scene.add( group );
	const camera = new THREE.PerspectiveCamera();
	camera.coordinateSystem = renderer.coordinateSystem;
	// One block's light and colour, read where it is shaded rather than carried from every vertex.
	const shading = slot => {

		const w1 = read.element( slot.add( 1 ) ), w2 = read.element( slot.add( 2 ) );
		return {
			lit: vec4( unpackHalf2x16( w1.z ), unpackHalf2x16( w1.w ) ), tone: unpackUnorm4x8( w2.z ), fills: unpackHalf2x16( w2.w ),
			extra: vec4( unpackHalf2x16( w2.x ), uintBitsToFloat( read.element( slot ).w ), w2.y.shiftRight( 8 ).toFloat().div( 16777216 ) )
		};

	};

	levels.forEach( ( level, l ) => {

		const geometry = new THREE.BufferGeometry();
		const material = new THREE.MeshBasicNodeMaterial();
		material.name = 'Ring ice';
		const at = instanceIndex.add( BASE[ l ] ).mul( 3 );
		const w0 = read.element( at );
		const centre = vec3( uintBitsToFloat( w0.x ), uintBitsToFloat( w0.y ), uintBitsToFloat( w0.z ) ), scale = uintBitsToFloat( w0.w );
		const slot = varying( at );
		if ( l === 0 ) {

			// Under a few pixels a block is a hexagon turned to the eye, as large as its shadow.
			geometry.setAttribute( 'position', new THREE.BufferAttribute( new Float32Array( Array.from( { length: 6 }, ( _, i ) => [ Math.cos( i * Math.PI / 3 ), Math.sin( i * Math.PI / 3 ), 0 ] ).flat() ), 3 ) );
			geometry.setIndex( [ 0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5 ] );
			material.side = THREE.DoubleSide;
			material.positionNode = ringFace( { centre, corner: positionGeometry.xy, radius: scale.mul( 0.55 ) } );
			const { lit, tone, extra, fills } = shading( slot );
			material.colorNode = ringDot( { at: varying( centre ), lit, tone, extra, fills, light, sunlight, body, planet } ).mul( gain );

		} else {

			geometry.setAttribute( 'position', new THREE.BufferAttribute( level.positions, 3 ) );
			geometry.setIndex( new THREE.BufferAttribute( level.index, 1 ) );
			const w1 = read.element( at.add( 1 ) ), w2 = read.element( at.add( 2 ) );
			const q = vec4( unpackHalf2x16( w1.x ), unpackHalf2x16( w1.y ) );
			const vertex = w2.y.bitAnd( 255 ).mul( level.count ).add( offsets[ l ] ).add( vertexIndex ).mul( 2 );
			const shape = surfaces.element( vertex ), more = surfaces.element( vertex.add( 1 ) );
			const object = positionGeometry.mul( shape.w );
			const placed = ringTurn( { q, v: object } ).mul( scale ).add( centre );
			material.positionNode = placed;
			const { lit, tone, extra, fills } = shading( slot );
			material.colorNode = ringIce( {
				grains, grainsSampler: sampler( grains ), normal: varying( ringTurn( { q, v: shape.xyz } ) ), at: varying( placed ), object: varying( object ), surface: varying( more ),
				lit, tone, extra, fills, light, sunlight, body, planet,
				// Blocks under thirty pixels across need no grain, relief or glints.
				detail: float( l >= 2 ? 1 : 0 )
			} ).mul( gain );

		}

		material.vertexNode = ringDistance( { clip: modelViewProjection, near: lens.x, knee: lens.y, far: lens.z } );
		geometry.setIndirect( args, l * 20 );
		args.array[ l * 5 ] = geometry.index.count;
		const mesh = new THREE.Mesh( geometry, material );
		mesh.name = 'Ring ice ' + l;
		mesh.frustumCulled = false;
		group.add( mesh );

	} );

	const frustum = new THREE.Frustum(), matrix = new THREE.Matrix4();
	let owner = null, ready = false;
	const warm = Promise.all( [ renderer.compileAsync( scene, camera ), renderer.computeAsync( reset ), renderer.computeAsync( clamp ) ] ).then( () => ready = true );
	warm.catch( error => console.error( error ) );

	return {
		get ready() {

			return ready;

		},
		tileData, tileKeys, frustum, camera, args, group,
		uniforms: { seed, phase, metres, camY, eye, light, focal, reach, ship, bubble, half, axisA, axisB, axisC, planes, sunlight, body, planet, gain, lens },
		// Upload a ring's table the first time it is drawn after another.
		own( field, values ) {

			if ( owner === field ) return;
			owner = field;
			table.value.array.set( values );
			grooves( values ).forEach( ( v, i ) => table.value.array[ ( RING_SAMPLES + i ) * 4 ] = v );
			table.value.needsUpdate = true;

		},
		draw( count ) {

			const view = Math.min( count, MAX_TILES );
			tiles.value.needsUpdate = keys.value.needsUpdate = true;
			candidates.value = view * TILE * TILE;
			renderer.compute( reset );
			if ( view > 0 ) renderer.compute( cull, view * TILE * TILE );
			renderer.compute( clamp );

		},
		plan() {

			frustum.setFromProjectionMatrix( matrix.multiplyMatrices( camera.projectionMatrix, camera.matrixWorldInverse ), camera.coordinateSystem );
			frustum.planes.forEach( ( plane, i ) => planes.array[ i ].set( plane.normal.x, plane.normal.y, plane.normal.z, plane.constant ) );

		}
	};

}

// Each planet's field, for the near plane of the planets' pass.
const fields = new WeakMap();

/**
 * How near the planets' pass may set its near plane for a planet's rings,
 * in planet radii: the distance from eye (planet radii, the planet's own
 * frame) to the ring's material, at least floor, or while its field draws the
 * sheet beside the eye, the distance at which the painted sheet resumes.
 */
export function ringClearance( planet, eye, floor = 0 ) {

	const field = fields.get( planet );
	return field ? field.clearance( eye, floor ) : Infinity;

}

/**
 * The inside of one planet's rings.
 *
 * eye and light are the uniforms the sheet uses: the eye and the sun in the
 * planet's turning frame, the eye in planet radii. Give fade to createRings.
 */
export function createRingField( { planet, eye, light, sunlight, gain = null } ) {

	const values = ringProfile( planet ), metres = planet.radius * 6371000, seed = planet.seed >>> 0;
	const frame = new THREE.Quaternion(), axisX = new THREE.Vector3(), axisY = new THREE.Vector3(), axisZ = new THREE.Vector3(), basis = new THREE.Matrix4();
	// The table's share of fine dust, for the sheet: dust never becomes blocks.
	const dusty = new THREE.DataTexture( Uint16Array.from( { length: RING_SAMPLES * 4 }, ( _, i ) => THREE.DataUtils.toHalfFloat( values[ i - i % 4 + 3 ] ) ), RING_SAMPLES, 1, THREE.RGBAFormat, THREE.HalfFloatType );
	dusty.magFilter = dusty.minFilter = THREE.LinearFilter;
	dusty.needsUpdate = true;
	const body = new THREE.Color( planet.color );
	// The ring's material lies between these radii, in planet radii.
	const { inner, outer } = ringExtent( values );

	// The pilot's camera in the sheet's frame. It trails the ship in chase view.
	const reach = uniform( 0 ), side = uniform( 1 ), seat = uniform( new THREE.Vector3() ), radius = uniform( 0 ), dim = uniform( 1 );
	const bands = new Map();
	const ringEye = new THREE.Vector3(), ringLight = new THREE.Vector3(), up = new THREE.Vector3( 0, 1, 0 );
	const toRing = new THREE.Quaternion(), turn = new THREE.Quaternion(), offset = new THREE.Vector3(), hostTurn = new THREE.Quaternion(), sceneTurn = new THREE.Quaternion();
	const ship = new THREE.Vector3(), origin = new THREE.Vector3(), still = new THREE.Quaternion(), hullTurn = new THREE.Quaternion(), hullAt = new THREE.Vector3();
	const trail = new THREE.Vector3(), back = new THREE.Quaternion();
	const pixels = new THREE.Vector2(), walls = new Float64Array( 24 ), worldTurn = new THREE.Quaternion();
	const lent = [];
	let near = false, live = false, close = false, cells = 280, budget = 1, frames = 0, reading = false, sheet = null;
	if ( ! idling ) idle( work );
	idling = true;

	// Most a band of one octave can hold, kept as the pilot flies along it.
	function most( k, band ) {

		const key = band * 8 + k;
		let value = bands.get( key );
		if ( value === undefined ) {

			if ( bands.size > 20000 ) bands.clear();
			value = bandFill( values, k, band, metres );
			bands.set( key, value );

		}

		return value;

	}

	const dustAt = r => texture( dusty, vec2( r.sub( RING_INNER ).div( RING_OUTER - RING_INNER ), 0.5 ) ).r;

	// The sheet near the eye, drawn here in metres from the camera, where the
	// planets' pass would need a near plane too close for its depth to hold. The
	// same shader as the far sheet, so the two cannot be told apart.
	function nearSheet() {

		const map = new THREE.DataTexture( Uint16Array.from( values, THREE.DataUtils.toHalfFloat ), RING_SAMPLES, 1, THREE.RGBAFormat, THREE.HalfFloatType );
		map.magFilter = THREE.LinearFilter;
		map.minFilter = THREE.LinearMipmapLinearFilter;
		map.generateMipmaps = true;
		map.anisotropy = 4;
		map.needsUpdate = true;
		const rings = texture( map, vec2( 0 ) );
		const here = uniform( new THREE.Vector3() ), sun = uniform( new THREE.Vector3( 0, 1, 0 ) ), anchor = uniform( new THREE.Vector2() ), drop = uniform( new THREE.Vector3() );
		const tau = uniform( 0 ), wide = uniform( new THREE.Vector2() ), flight = uniform( 0 ), flip = uniform( 1 );
		const hull = uniform( new THREE.Vector3() ), bubble = uniform( new THREE.Vector4() );
		// The floor's own detail is for an eye down near the layer; it is gone
		// well before the near sheet hands back to the painted one.
		const low = float( 1 ).sub( smoothstep( 5000, 15000, drop.y.abs() ) );
		// From the eye in the ring's frame, in metres.
		const rel = varying( positionGeometry.mul( PATCH ).add( drop ) );
		const point = here.add( rel.div( metres ) );
		const colour = giantRing( { rings, ringsSampler: sampler( rings ), point: vec3( point.x, point.z, 0 ), eye: here, light: sun, sunlight, body: uniform( body ) } );
		const material = new THREE.MeshBasicNodeMaterial( { transparent: true, depthWrite: false, side: THREE.DoubleSide } );
		material.name = 'Ring sheet near';
		// Drawn after the blocks and behind them, so it only fills the gaps between
		// them: on the far plane in space. In a flight's own scene its sky lies
		// there, so just behind the blocks, which keep in front of everything else.
		const behind = depth => Fn( () => {

			const p = modelViewProjection;
			return vec4( p.xy, select( flight.greaterThan( 0.5 ), p.w.mul( depth ), p.w ), p.w );

		} )();
		material.vertexNode = behind( 0.0019 );
		const d = rel.length();
		const open = ringLeft( { d, reach: reach.mul( metres ), side, haze: float( HAZE ), dust: dustAt( vec2( point.x, point.z ).length() ) } );
		const left = mix( open, side, ringCleared( { at: rel, ship: hull, bubble } ) );
		const grain = mix( vec2( 1 ), ringGrain( { at: rel, anchor, wide } ), low );
		// From inside the layer the material near the eye lies in the shade of what is above it, as the blocks do.
		const shade = mix( float( 1 ), dim, float( 1 ).sub( smoothstep( HAZE * 0.5, HAZE, d ) ) );
		// Towards the horizon the floor thins into grains.
		// Seen from its shadowed side the ring's edge has no bright haze to merge
		// into, so it thins out over a wider band, the planet showing between grains.
		const below = select( drop.y.negate().mul( sun.y ).lessThan( 0 ), float( 1 ), float( 0 ) );
		const thin = ringThin( { dir: rel.normalize(), s: rel.y.abs().div( d.max( 1e-3 ) ), span: mix( float( 0.06 ), float( 0.13 ), below ), fade: below } );
		const day = colour.rgb.mul( grain.y ).mul( shade ).mul( thin.y );
		material.colorNode = day.add( sunlight.mul( ringGlint( { at: rel, anchor, light: sun } ).mul( low ).mul( 9 ) ) ).mul( gain ?? 1 );
		// Its grain thins it only where the ring is thin: never see stars through a dense one.
		const grainy = mix( float( 1 ), grain.x, colour.a.oneMinus().max( 0.15 ) );
		material.opacityNode = ringHalf( { alpha: colour.a, left: left.mul( grainy ), d, radius: float( PATCH ), near: float( 1 ) } ).mul( thin.x );
		const geometry = new THREE.RingGeometry( 0, 1, 160, 48 ).rotateX( - Math.PI / 2 );
		const mesh = new THREE.Mesh( geometry, material );
		mesh.name = 'Ring sheet near';
		mesh.frustumCulled = false;
		mesh.scale.setScalar( PATCH );
		// Before any other see-through part of the ship, which it would cover.
		mesh.renderOrder = - 2;
		// The haze of the ring round the eye, on a sphere, coloured as the floor
		// just below the horizon so the two meet without a line.
		const dir = varying( positionGeometry.mul( vec3( 1, flip, 1 ) ) );
		const height = drop.y.negate();
		// No further than 20 km out: near the horizon the point where a ray meets the
		// plane races outwards across the ringlets, which would squeeze their bands
		// into a hairline. The haze is dust near the eye.
		const run = height.abs().div( dir.y.abs().max( 1e-4 ) ).min( 20000 ).div( metres );
		const ground = here.add( vec3( dir.x, 0, dir.z ).mul( run ) );
		const glow = giantRing( { rings, ringsSampler: sampler( rings ), point: vec3( ground.x, ground.z, 0 ), eye: here, light: sun, sunlight, body: uniform( body ) } );
		const veil = new THREE.MeshBasicNodeMaterial( { transparent: true, depthWrite: false, side: THREE.DoubleSide } );
		veil.name = 'Ring haze near';
		veil.vertexNode = behind( 0.0018 );
		const view = dir.normalize();
		const rise = select( height.greaterThanEqual( 0 ), dir.y, dir.y.negate() );
		// Fine dust glows brightest with the sun behind it.
		const forward = float( 1 ).add( view.dot( sun ).max( 0 ).pow( 6 ).mul( 1.6 ) );
		// From the side away from the sun the dust is in the ring's shadow, lit
		// only by sunlight scattered through the ring: a faint glow, not none.
		const shadowed = select( height.mul( sun.y ).lessThan( 0 ), float( 1 ), float( 0 ) );
		const faint = sunlight.mul( vec3( 0.85, 0.8, 0.72 ) ).mul( shadowed.mul( 0.05 ) );
		const bright = glow.rgb.mul( mix( float( 1 ), dim, smoothstep( 0.05, 0.4, rise ) ) ).max( faint ).mul( forward );
		// The haze fades out a little past the horizon, towards the plane.
		const hazy = ringHaze( { dir: view, height, tau } ).mul( smoothstep( - 0.1, - 0.02, rise ) );
		// Grains catch the sun where the haze is; in the ring's shadow, barely.
		const spark = ringSparkle( { dir: view, light: sun } ).mul( smoothstep( 0.03, 0.4, hazy ) ).mul( mix( float( 0.85 ), float( 0.08 ), shadowed ) );
		// Dust in shadow adds its faint light but hides little of what is behind it.
		const hides = hazy.mul( mix( float( 1 ), float( 0.3 ), shadowed ) );
		const cover = hides.max( spark );
		veil.colorNode = mix( bright, vec3( bright.dot( vec3( 0.2126, 0.7152, 0.0722 ) ) ), 0.3 ).mul( 1.15 ).mul( hazy )
			.add( sunlight.mul( spark ).mul( 7 ) ).div( cover.max( 1e-3 ) ).mul( gain ?? 1 );
		veil.opacityNode = cover;
		// Only the half of the sky away from the plane, and a thin band below the
		// horizon: towards the plane the sheet and blocks stand for the ring.
		const dome = new THREE.SphereGeometry( 1, 64, 22, 0, Math.PI * 2, 0, Math.PI / 2 + 0.11 );
		const haze = new THREE.Mesh( dome, veil );
		haze.name = 'Ring haze near';
		haze.frustumCulled = false;
		haze.scale.setScalar( 1000 );
		haze.renderOrder = - 1;
		const group = new THREE.Group();
		group.name = 'Ring sheet near';
		group.add( mesh, haze );
		return { group, mesh, haze, here, sun, anchor, drop, tau, wide, flight, flip, hull, bubble, dispose() {

			geometry.dispose();
			dome.dispose();
			material.dispose();
			veil.dispose();
			map.dispose();

		} };

	}

	const field = {

		/** The far sheet's opacity once blocks and the near sheet have taken their share of its depth. */
		fade: alpha => {

			const point = vec3( positionGeometry.x, 0, positionGeometry.y ), d = seat.sub( point ).length();
			const left = ringLeft( { d, reach, side, haze: float( HAZE / metres ), dust: dustAt( point.length() ) } );
			// Beside the near sheet, the painted sheet beyond thins at the horizon as the near one does.
			const below = select( seat.y.mul( light.y ).lessThan( 0 ), float( 1 ), float( 0 ) );
			const thin = ringThinMean( { s: seat.y.abs().div( d.max( 1e-9 ) ), span: mix( float( 0.06 ), float( 0.13 ), below ), fade: below } );
			return ringHalf( { alpha, left, d, radius, near: float( 0 ) } ).mul( select( radius.greaterThan( 0 ), thin, float( 1 ) ) );

		},

		/** The ring's own frame, which does not turn with the planet, as a turn from it to the planet's parent. */
		frame,

		/**
		 * Called before the planets are drawn. mesh: the planet. active: the
		 * pilot is flying, in space or over a planet. detail: 0.32 to 1, fewer
		 * blocks when low. seconds: the clock of the system.
		 */
		prepare( mesh, active, detail = 1, seconds = 0 ) {

			// What was lent to a scene last frame comes back first.
			for ( const group of lent ) group.removeFromParent();
			lent.length = 0;

			// A frame on the planet's spin axis that does not turn with the planet,
			// so blocks stay put while the planet turns beneath them.
			axisY.copy( up ).applyQuaternion( mesh.quaternion );
			axisX.set( 1, 0, 0 );
			if ( Math.abs( axisX.dot( axisY ) ) > 0.9 ) axisX.set( 0, 0, 1 );
			axisX.addScaledVector( axisY, - axisX.dot( axisY ) ).normalize();
			axisZ.crossVectors( axisX, axisY );
			frame.setFromRotationMatrix( basis.makeBasis( axisX, axisY, axisZ ) );
			toRing.copy( frame ).invert();
			ringEye.copy( eye.value ).applyQuaternion( mesh.quaternion ).applyQuaternion( toRing );
			ringLight.copy( light.value ).applyQuaternion( mesh.quaternion ).applyQuaternion( toRing ).normalize();
			const r = Math.hypot( ringEye.x, ringEye.z ), gap = Math.max( 0, inner - r, r - outer );
			const clearance = Math.hypot( gap, ringEye.y );
			// The largest octave reaches furthest. Beyond it, and its layer, nothing is drawn.
			const span = clearance * metres, far = cells * octave( OCTAVES - 1 ).cell + 6.5 * octave( 0 ).height;
			// Shaders compile well before the first block could be seen.
			near = active && inner < outer && span < 4 * far;
			live = near && span < far && engine?.ready === true;
			close = active && inner < outer && span < CLOSE;
			reach.value = live ? cells * octave( 0 ).cell / metres : 0;
			radius.value = close ? PATCH / metres : 0;
			// Last frame's camera behind the ship, carried into the planet's frame.
			seat.value.copy( trail ).applyQuaternion( back.copy( mesh.quaternion ).invert() ).divideScalar( metres ).add( eye.value );
			const height = seat.value.y * metres;
			side.value = column( Math.abs( height ) );
			// Sunlight left at the eye's height, after the material between it and the sun.
			const { depth } = depthAt( values, Math.hypot( seat.value.x, seat.value.z ) );
			const over = ringLight.y >= 0 ? 1 - column( height ) : column( height );
			dim.value = Math.exp( - Math.min( depth, 6 ) * over / ( 0.18 + 0.82 * Math.abs( ringLight.y ) ) );
			field.phase = ( seconds % PERIOD ) / PERIOD;
			field.detail = detail;

		},

		/** See ringClearance. Call after prepare. */
		clearance( at, floor = 0 ) {

			// The far sheet resumes beyond three quarters of the near sheet's reach.
			if ( close ) return 5 * PATCH / metres;
			const r = Math.hypot( at.x, at.z );
			return Math.max( Math.hypot( at.y, r - THREE.MathUtils.clamp( r, inner, outer ) ), floor );

		},

		/**
		 * Adds the near sheet and the blocks to the next draw of a scene, seen
		 * from view. target.facing: the ship's turn in that scene's axes. In
		 * space that is the ship's own pass, whose scene holds the ship at its
		 * origin in the host's axes. In free flight it is the flight's own scene:
		 * target gives the scene, eye (where the eye the planets were measured
		 * from sits in it), turn (from the host's axes to the scene's) and ship.
		 * Returns whether it drew.
		 */
		draw( renderer, view, target = null ) {

			const began = performance.now();
			const flying = !! target?.scene, hull = target?.scene ?? view.parent;
			sceneTurn.copy( target?.turn ?? still );
			hostTurn.copy( sceneTurn ).invert();
			// The camera from the eye, in the host's axes.
			trail.copy( view.position ).sub( target?.eye ?? origin ).applyQuaternion( hostTurn );
			if ( near && ! engine ) engine = createEngine( renderer );
			if ( ! close && ! live ) return false;

			// The camera, in the ring's frame and relative to itself.
			view.updateMatrixWorld();
			offset.copy( trail ).applyQuaternion( toRing );
			const cx = ringEye.x * metres + offset.x, cy = ringEye.y * metres + offset.y, cz = ringEye.z * metres + offset.z;
			turn.copy( toRing ).multiply( hostTurn ).multiply( view.quaternion );
			const cockpit = ! flying && view.position.lengthSq() < 1;
			// The hull's centre from the camera, and its axes, in the ring's frame.
			hullTurn.copy( toRing ).multiply( hostTurn ).multiply( target?.facing ?? still );
			ship.copy( target?.ship ?? origin ).sub( view.position ).applyQuaternion( hostTurn ).applyQuaternion( toRing )
				.add( hullAt.copy( HULL_CENTRE ).applyQuaternion( hullTurn ) );
			// Everything is placed at the camera, in the axes of the scene it joins.
			worldTurn.copy( sceneTurn ).multiply( frame );
			const place = group => {

				group.position.copy( view.position );
				group.quaternion.copy( worldTurn );
				group.updateMatrixWorld( true );
				hull.add( group );
				lent.push( group );

			};

			if ( close ) {

				sheet ??= nearSheet();
				sheet.drop.value.set( 0, - cy, 0 );
				sheet.mesh.position.set( 0, - cy, 0 );
				sheet.here.value.set( cx / metres, cy / metres, cz / metres );
				sheet.sun.value.copy( ringLight );
				sheet.anchor.value.set( ( cx % 4096 + 4096 ) % 4096, ( cz % 4096 + 4096 ) % 4096 );
				// The ring's material beyond the eye, away from the plane.
				sheet.tau.value = Math.min( 6, depthAt( values, Math.hypot( cx, cz ) / metres ).depth );
				sheet.flight.value = flying ? 1 : 0;
				sheet.hull.value.copy( ship );
				sheet.bubble.value.fromArray( live ? cockpit ? COCKPIT : CHASE : [ 0, 0, 0 ] );
				// In a flight's own scene its sky has see-through layers of its own,
				// drawn late. Sheet and haze are the nearest of all, so they go last.
				sheet.mesh.renderOrder = flying ? 2000 : - 2;
				sheet.haze.renderOrder = flying ? 2001 : - 1;
				// The halo is out of sight long before the eye is this high.
				sheet.haze.visible = Math.abs( cy ) < 8 * HALO_HEIGHT;
				sheet.flip.value = cy >= 0 ? 1 : - 1;
				sheet.haze.scale.set( 1000, 1000 * sheet.flip.value, 1000 );
				// For measurements.
				field.debug = { height: cy, radius: Math.hypot( cx, cz ) / metres, depth: sheet.tau.value, side: side.value, dim: dim.value, light: ringLight.toArray(), sheet: sheet.group, haze: sheet.haze };
				sheet.wide.value.set( ( cx % 4194304 + 4194304 ) % 4194304, ( cz % 4194304 + 4194304 ) % 4194304 );
				place( sheet.group );

			}

			// In space the lens reaches as far as the blocks, and in chase view starts a
			// metre out: the hull is a hundred metres away, so depth keeps its
			// precision. It is put back once the ship's pass is drawn. A flight's
			// own lens is left as it is: its scene may be drawn more than once.
			if ( ! flying ) {

				const lens = { near: view.near, far: view.far };
				const before = hull.onAfterRender;
				hull.onAfterRender = function ( ...args ) {

					view.near = lens.near;
					view.far = lens.far;
					view.updateProjectionMatrix();
					hull.onAfterRender = before;
					before.apply( this, args );

				};

			}

			if ( ! live ) {

				field.cpu = performance.now() - began;
				return true;

			}

			const { tileData, tileKeys, camera, uniforms } = engine;
			engine.own( field, values );
			camera.fov = view.fov;
			camera.aspect = view.aspect;
			camera.zoom = view.zoom;
			camera.near = cockpit ? 0.5 : 2;
			camera.far = cells * octave( OCTAVES - 1 ).cell * 1.1 + 400;
			camera.updateProjectionMatrix();
			camera.position.set( 0, 0, 0 );
			camera.quaternion.copy( turn );
			camera.updateMatrixWorld();
			engine.plan();
			const focal = renderer.getDrawingBufferSize( pixels ).y * camera.projectionMatrix.elements[ 5 ] / 2;
			// Fewer cells on a smaller budget. A larger picture needs more to keep blocks below two pixels where they grow in.
			const sharp = THREE.MathUtils.lerp( 4.5, 2.8, THREE.MathUtils.clamp( ( field.detail - 0.32 ) / 0.68, 0, 1 ) );
			cells = THREE.MathUtils.clamp( 0.58 * focal / sharp * budget, 40, 340 );

			// Tiles near enough to hold a block that could be seen. Plain numbers
			// only: this loop runs over thousands of tiles every frame.
			const r = Math.hypot( cx, cz ), angle = Math.atan2( cz, cx );
			engine.frustum.planes.forEach( ( plane, i ) => {

				walls[ i * 4 ] = plane.normal.x;
				walls[ i * 4 + 1 ] = plane.normal.y;
				walls[ i * 4 + 2 ] = plane.normal.z;
				walls[ i * 4 + 3 ] = plane.constant;

			} );
			let count = 0;
			for ( let k = OCTAVES - 1; k >= 0 && count < MAX_TILES; k -- ) {

				const o = octave( k ), far = cells * o.cell;
				const wide = o.tile / 2 + o.drift + o.size, tall = 6.2 * o.height + o.rise + o.size;
				const py = Math.max( 0, Math.abs( cy ) - tall );
				if ( py > far ) continue;
				const first = Math.floor( ( r - far - wide ) / o.tile ), last = Math.floor( ( r + far + wide ) / o.tile );
				for ( let band = first; band <= last && count < MAX_TILES; band ++ ) {

					if ( most( k, band ) <= 0 ) continue;
					const middle = ( band + 0.5 ) * o.tile, around = Math.max( 1, Math.floor( TAU * middle / o.tile ) );
					const step = TAU / around, arc = middle * step, sweep = ( far + wide ) / middle;
					const from = Math.floor( ( angle - sweep ) / step ), to = Math.floor( ( angle + sweep ) / step );
					for ( let j = from; j <= to && count < MAX_TILES; j ++ ) {

						const index = ( ( j % around ) + around ) % around, at = ( index + 0.5 ) * step;
						const cos = Math.cos( at ), sin = Math.sin( at );
						const x = middle * cos - cx, y = - cy, z = middle * sin - cz;
						// Nearest point of the tile's box to the eye.
						const pr = Math.max( 0, Math.abs( x * cos + z * sin ) - wide ), pt = Math.max( 0, Math.abs( z * cos - x * sin ) - wide );
						if ( pr * pr + pt * pt + py * py > far * far ) continue;
						let inside = true;
						for ( let w = 0; w < 24; w += 4 ) {

							const nx = walls[ w ], ny = walls[ w + 1 ], nz = walls[ w + 2 ];
							const extent = wide * ( Math.abs( nx * cos + nz * sin ) + Math.abs( nz * cos - nx * sin ) ) + tall * Math.abs( ny );
							if ( nx * x + ny * y + nz * z + walls[ w + 3 ] + extent < 0 ) {

								inside = false;
								break;

							}

						}

						if ( ! inside ) continue;
						const f = count * 8, u = count * 4;
						tileData[ f ] = x;
						tileData[ f + 1 ] = y;
						tileData[ f + 2 ] = z;
						tileData[ f + 3 ] = middle;
						tileData[ f + 4 ] = cos;
						tileData[ f + 5 ] = sin;
						tileData[ f + 6 ] = arc / TILE;
						tileKeys[ u ] = band;
						tileKeys[ u + 1 ] = index;
						tileKeys[ u + 2 ] = k;
						count ++;

					}

				}

			}

			const u = uniforms;
			u.seed.value = seed;
			u.phase.value = field.phase;
			u.metres.value = metres;
			u.camY.value = cy;
			u.eye.value.set( cx / metres, cy / metres, cz / metres );
			u.light.value.copy( ringLight );
			u.focal.value = focal;
			u.reach.value = cells * octave( 0 ).cell;
			u.ship.value.copy( ship );
			u.bubble.value.fromArray( cockpit ? COCKPIT : CHASE );
			u.half.value.copy( HULL_HALF ).multiplyScalar( cockpit ? 0 : 1 );
			u.axisA.value.set( 1, 0, 0 ).applyQuaternion( hullTurn );
			u.axisB.value.set( 0, 1, 0 ).applyQuaternion( hullTurn );
			u.axisC.value.set( 0, 0, 1 ).applyQuaternion( hullTurn );
			u.sunlight.value.copy( sunlight.value );
			u.body.value.copy( body );
			u.planet.value.set( - cx, - cy, - cz ).normalize();
			u.gain.value = gain ? gain.value : 1;
			field.tiles = count;
			engine.draw( count );
			place( engine.group );
			if ( flying ) u.lens.value.set( - 1, 0, camera.far );
			else {

				view.near = cockpit ? view.near : 1;
				view.far = Math.max( view.far, camera.far );
				view.updateProjectionMatrix();
				// The knee lies past everything of the ship's: the cabin, or the hull in chase view.
				u.lens.value.set( view.near, cockpit ? COCKPIT[ 0 ] : 420, view.far );

			}

			field.cpu = performance.now() - began;
			// Pull the reach in before a level fills up, and let it out again slowly.
			if ( count > 0.85 * MAX_TILES ) budget = Math.max( 0.3, budget * 0.95 );
			if ( ++ frames % 6 === 0 && ! reading ) {

				reading = true;
				renderer.getArrayBufferAsync( engine.args ).then( buffer => {

					const counts = new Uint32Array( buffer );
					const full = Math.max( ...LIMIT.map( ( limit, l ) => counts[ l * 5 + 1 ] / limit ) );
					if ( full > 0.8 ) budget = Math.max( 0.3, budget * 0.9 );
					else if ( full < 0.55 && count < 0.6 * MAX_TILES ) budget = Math.min( 1, budget * 1.03 );
					reading = false;

				} );

			}

			return true;

		},

		dispose() {

			for ( const group of lent ) group.removeFromParent();
			lent.length = 0;
			bands.clear();
			dusty.dispose();
			sheet?.dispose();

		},

		// For measurements: the shared buffers, once made.
		get engine() {

			return engine;

		}
	};

	fields.set( planet, field );
	return field;

}
