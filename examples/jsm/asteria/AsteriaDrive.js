// One screen quad for the flowing gas, then one perspective ribbon per star or ember.
// Depth and parallax are reconstructed from a stable seed. No particle state is uploaded.
const wgsl = /* wgsl */`
struct Uniforms {
	resolution: vec2<f32>,
	_pad0: vec2<f32>,
	drive: vec4<f32>,
	clock: vec4<f32>,
	motion: vec4<f32>,
};

@group(0) @binding(0) var<uniform> u: Uniforms;

struct VertexOut {
	@builtin(position) pos: vec4<f32>,
	@location(0) uv: vec2<f32>,
	@location(1) @interpolate(flat) tint: vec4<f32>,
};

fn random3(seed: f32) -> vec3<f32> {
	var p = fract(seed * vec3<f32>(0.1031, 0.11369, 0.13787));
	p = p + dot(p, p.yzx + 19.19);
	return fract((p.xxy + p.yzz) * p.zyx);
}

@vertex
fn vs_main(@builtin(vertex_index) vertexIndex: u32, @builtin(instance_index) instanceIndex: u32) -> VertexOut {
	var out: VertexOut;
	let uv = vec2<f32>(f32(vertexIndex & 1u), f32(vertexIndex >> 1u));
	out.uv = uv;
	out.tint = vec4<f32>(-1.0);
	if (instanceIndex == 0u) {
		out.pos = vec4<f32>(uv * 2.0 - 1.0, 0.0, 1.0);
		return out;
	}

	let ember = instanceIndex <= 224u;
	let intensity = select(u.drive.x, u.drive.y, ember);
	if (intensity < 0.002) {
		out.pos = vec4<f32>(2.0, 2.0, 0.0, 1.0);
		return out;
	}

	let id = f32(instanceIndex);
	let a = random3(id);
	let b = random3(id + 1223.0);
	var azimuth = 6.2831853 * a.x;
	let travel = select(u.clock.x, u.clock.y, ember);
	let phase = fract(a.y + travel);
	let z = mix(2.2, 0.12, phase);
	var distanceXY = mix(0.24, 1.17, a.z);
	var lag = (0.07 + b.x * b.x * 0.52) * (0.24 + intensity + u.drive.z * 0.4 + 0.22 * u.drive.w);
	if (ember) {
		distanceXY = distanceXY * 1.7;
		lag = lag * 0.25;
		azimuth = azimuth + 0.046 * sin(phase * 11.0 + b.y * 32.0);
	}

	let farEnd = distanceXY / (z + lag);
	let nearEnd = distanceXY / z;
	let radial = vec2<f32>(cos(azimuth), sin(azimuth));
	let tangent = vec2<f32>(-radial.y, radial.x);
	let radius = mix(farEnd, nearEnd, uv.x);
	let width = (1.8 + 4.6 * b.y * b.y) * (0.72 + 0.32 * min(nearEnd, 2.0));
	let extent = u.resolution / min(u.resolution.x, u.resolution.y);
	// Keep the vanishing point continuous as the pilot looks off axis.
	let focus = u.motion.xy * select(0.66, 0.39, ember);
	var p = (radial * radius + focus) / extent;
	if (ember) {
		p = p + tangent * (uv.x - 0.5) * 0.028 * sin(azimuth * 13.0 + phase * 4.0);
	}
	p = p + tangent * (uv.y * 2.0 - 1.0) * width / u.resolution;
	out.pos = vec4<f32>(p, 0.0, 1.0);

	let fade = smoothstep(0.0, 0.22, phase) * (1.0 - smoothstep(0.92, 1.0, phase));
	let cold = mix(vec3<f32>(0.12, 0.56, 1.0), vec3<f32>(0.57, 0.18, 1.0), b.z);
	let hot = mix(vec3<f32>(1.0, 0.16, 0.013), vec3<f32>(1.0, 0.82, 0.28), b.z);
	let leading = clamp(0.72 + dot(radial, u.motion.xy) * 0.34, 0.25, 1.0);
	let alpha = select(0.80, leading * 0.31, ember);
	out.tint = vec4<f32>(select(cold, hot, ember), intensity * fade * (0.24 + b.y * b.y) * alpha);
	return out;
}

fn hash2(p: vec2<f32>) -> f32 {
	var v = fract(p.xyx * vec3<f32>(0.1031, 0.103, 0.0973));
	v = v + dot(v, v.yzx + 33.33);
	return fract((v.x + v.y) * v.z);
}

// Periodic in azimuth so the tunnel has no seam at the wrap.
fn noise2(pIn: vec2<f32>, count: f32) -> f32 {
	let p = vec2<f32>(pIn.x * count, pIn.y);
	var f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	var a = floor(p);
	var b = a + 1.0;
	a.x = a.x - count * floor(a.x / count);
	b.x = b.x - count * floor(b.x / count);
	return mix(
		mix(hash2(a), hash2(vec2<f32>(b.x, a.y)), f.x),
		mix(hash2(vec2<f32>(a.x, b.y)), hash2(b), f.x),
		f.y
	);
}

fn bell(x: f32) -> f32 {
	return exp2(-x * x);
}

fn corridor(angle: f32, r: f32) -> vec3<f32> {
	let depth = log2(r) - 2.4 * u.clock.x;
	let wave = noise2(vec2<f32>(angle + 0.007 * depth, depth * 0.65), 17.0);
	let arc = angle + 0.012 * wave + 0.008 * sin(depth * 1.4);
	let gas = noise2(vec2<f32>(arc, depth), 63.0);
	let ice = noise2(vec2<f32>(arc, depth * 2.0), 215.0);
	let caustic = bell(12.0 * (gas + ice * 0.21 - 0.94));
	let hue = mix(vec3<f32>(0.05, 0.27, 1.0), vec3<f32>(0.56, 0.055, 0.94), wave);
	var light = hue * (0.12 + 0.63 * gas * gas + 0.24 * wave) * (0.45 + 0.55 * ice);
	light = light + vec3<f32>(0.25, 0.75, 1.0) * caustic * wave * 0.63;
	return light * smoothstep(0.26, 1.46, r);
}

fn plasma(angle: f32, edge: f32) -> vec3<f32> {
	let t = u.clock.y;
	let stream = 2.75 * edge - 4.1 * t;
	let gust = noise2(vec2<f32>(angle, stream), 12.0);
	let curl = angle + 0.032 * gust + 0.005 * sin(stream * 4.0);
	let eddy = noise2(vec2<f32>(curl, stream * 2.25), 31.0);
	let flame = noise2(vec2<f32>(curl + eddy * 0.014, stream * 3.0), 86.0);
	let grit = noise2(vec2<f32>(curl + flame * 0.008, stream * 7.0), 212.0);
	let flow = 0.49 * gust + 0.26 * eddy + 0.18 * flame + 0.07 * grit;
	let shock = edge - (1.14 - u.drive.y * 0.38) + (flow - 0.5) * 0.6;
	let sheath = smoothstep(-0.22, 0.17, shock);
	let rim = bell(shock * 17.0) * (0.44 + flame);
	let heat = sheath * (0.24 + 0.9 * eddy + 0.46 * grit);
	var light = vec3<f32>(1.0, 0.105, 0.018) * (heat + 0.58 * bell(shock * 6.0));
	light = light + vec3<f32>(1.0, 0.68, 0.15) * (rim + 0.65 * heat * heat);
	light = light + vec3<f32>(0.56, 0.72, 1.0) * bell((shock + 0.034) * 43.0) * flow;
	return light * smoothstep(0.4, 0.79, edge);
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4<f32> {
	let q = vec2<f32>(
		in.pos.x * 2.0 / u.resolution.x - 1.0,
		1.0 - in.pos.y * 2.0 / u.resolution.y
	);
	let p = q * u.resolution / min(u.resolution.x, u.resolution.y);
	let axis = p - u.motion.xy * 0.66;
	let r = max(length(axis), 0.0001);
	let edge = pow(dot(q * q, q * q), 0.25);
	if (edge < 0.16) {
		discard;
	}
	var light = vec3<f32>(0.0);
	if (in.tint.a >= 0.0) {
		let v = 2.0 * in.uv.y - 1.0;
		let reverse = smoothstep(0.02, 0.4, u.motion.z) * (1.0 - u.drive.y);
		let trail = mix(in.uv.x * in.uv.x, (1.0 - in.uv.x) * (1.0 - in.uv.x), reverse)
			* smoothstep(0.0, 0.06, in.uv.x) * (1.0 - smoothstep(0.94, 1.0, in.uv.x));
		let core = bell(v * 5.0);
		light = (in.tint.rgb * (0.38 * bell(v * 2.0) + core) + 0.53 * core * trail)
			* in.tint.a * trail;
		light = light * smoothstep(0.16, 0.51, r) * smoothstep(0.21 + 0.36 * u.drive.y, 0.84, edge);
	} else {
		let angle = atan2(axis.y, axis.x + 0.000001) / 6.2831853;
		if (u.drive.x > 0.001) {
			light = light + corridor(angle, r) * u.drive.x * smoothstep(0.22, 0.82, edge);
		}
		if (u.drive.y > 0.001 && edge > 0.57) {
			// Compression brightens the leading side of the canopy. The
			// centre stays clear through the hottest part of atmospheric entry.
			let facing = dot(q / max(length(q), 0.001), u.motion.xy);
			let buffet = sin(25.0 * u.clock.z) * sin(17.0 * u.clock.z) * 0.009;
			let shock = edge + 0.073 * facing + u.drive.y * buffet;
			let rim = smoothstep(0.57, 0.99, edge) * (0.33 + 0.16 * facing);
			light = light + plasma(angle, shock) * u.drive.y * rim;
		}
		if (u.clock.w < 1.0) {
			let d = r - (0.21 + 2.65 * u.clock.w);
			let pulse = 0.62 * (1.0 - smoothstep(0.1, 1.0, u.clock.w)) * smoothstep(0.16, 0.58, edge);
			light = light + pulse * (vec3<f32>(0.35, 0.7, 1.0) * bell(d * 19.0)
				+ vec3<f32>(0.38, 0.22, 0.75) * bell(d * 5.0)
				+ vec3<f32>(0.36, 0.58, 0.8) * bell(p.y * 40.0) * bell(u.clock.w * 4.0));
		}
		light = 1.0 - exp(-light);
	}
	return vec4<f32>(light, max(light.r, max(light.g, light.b)));
}
`;

const vertex = `#version 300 es
precision highp float;
uniform vec2 resolution;
uniform vec4 drive;
uniform vec4 clock;
uniform vec3 motion;
out vec2 uv;
flat out vec4 tint;

vec3 random3(float seed) {
	vec3 p = fract(seed * vec3(.1031, .11369, .13787));
	p += dot(p, p.yzx + 19.19);
	return fract((p.xxy + p.yzz) * p.zyx);
}

void main() {
	uv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
	tint = vec4(-1.);
	if (gl_InstanceID == 0) {
		gl_Position = vec4(uv * 2. - 1., 0., 1.);
		return;
	}

	bool ember = gl_InstanceID <= 224;
	float intensity = ember ? drive.y : drive.x;
	if (intensity < .002) {
		gl_Position = vec4(2.,2.,0.,1.);
		return;
	}

	vec3 a = random3(float(gl_InstanceID));
	vec3 b = random3(float(gl_InstanceID) + 1223.);
	float azimuth = 6.2831853 * a.x;
	float travel = ember ? clock.y : clock.x;
	float phase = fract(a.y + travel);
	float z = mix(2.2, .12, phase);
	float distanceXY = mix(.24, 1.17, a.z);
	float lag = (.07 + b.x * b.x * .52) * (.24 + intensity + drive.z * .4 + .22 * drive.w);
	if (ember) {
		distanceXY *= 1.7;
		lag *= .25;
		azimuth += .046 * sin(phase * 11. + b.y * 32.);
	}

	float farEnd = distanceXY / (z + lag);
	float nearEnd = distanceXY / z;
	vec2 radial = vec2(cos(azimuth), sin(azimuth));
	vec2 tangent = vec2(-radial.y, radial.x);
	float radius = mix(farEnd, nearEnd, uv.x);
	float width = (1.8 + 4.6 * b.y * b.y) * (.72 + .32 * min(nearEnd, 2.));
	vec2 extent = resolution / min(resolution.x, resolution.y);
	// Keep the vanishing point continuous as the pilot looks off axis.
	vec2 focus = motion.xy * (ember ? .39 : .66);
	vec2 p = (radial * radius + focus) / extent;
	if (ember) {
		p += tangent * (uv.x - .5) * .028 * sin(azimuth * 13. + phase * 4.);
	}
	p += tangent * (uv.y * 2. - 1.) * width / resolution;
	gl_Position = vec4(p, 0., 1.);

	float fade = smoothstep(0., .22, phase) * (1. - smoothstep(.92, 1., phase));
	vec3 cold = mix(vec3(.12,.56,1.), vec3(.57,.18,1.), b.z);
	vec3 hot = mix(vec3(1.,.16,.013), vec3(1.,.82,.28), b.z);
	float leading = clamp(.72 + dot(radial, motion.xy) * .34, .25, 1.);
	float alpha = ember ? leading * .31 : .80;
	tint = vec4(ember ? hot : cold, intensity * fade * (.24 + b.y * b.y) * alpha);
}`;

const fragment = `#version 300 es
precision highp float;
uniform vec2 resolution;
uniform vec4 drive;
uniform vec4 clock;
uniform vec3 motion;
in vec2 uv;
flat in vec4 tint;
out vec4 color;

float hash(vec2 p) {
	vec3 v = fract(p.xyx * vec3(.1031,.103,.0973));
	v += dot(v, v.yzx + 33.33);
	return fract((v.x + v.y) * v.z);
}

// Periodic in azimuth so the tunnel has no seam at the wrap.
float noise(vec2 p, float count) {
	p.x *= count;
	vec2 f = fract(p);
	f = f * f * (3. - 2. * f);
	vec2 a = floor(p);
	vec2 b = a + 1.;
	a.x = mod(a.x, count);
	b.x = mod(b.x, count);
	return mix(mix(hash(a), hash(vec2(b.x,a.y)), f.x),
		mix(hash(vec2(a.x,b.y)), hash(b), f.x), f.y);
}

float bell(float x) {
	return exp2(-x*x);
}

vec3 corridor(float angle, float r) {
	float depth = log2(r) - 2.4 * clock.x;
	float wave = noise(vec2(angle + .007 * depth, depth * .65), 17.);
	float arc = angle + .012 * wave + .008 * sin(depth * 1.4);
	float gas = noise(vec2(arc, depth), 63.);
	float ice = noise(vec2(arc, depth * 2.), 215.);
	float caustic = bell(12. * (gas + ice * .21 - .94));
	vec3 hue = mix(vec3(.05,.27,1.), vec3(.56,.055,.94), wave);
	vec3 light = hue * (.12 + .63 * gas * gas + .24 * wave) * (.45 + .55 * ice);
	light += vec3(.25,.75,1.) * caustic * wave * .63;
	return light * smoothstep(.26, 1.46, r);
}

vec3 plasma(float angle, float edge) {
	float t = clock.y;
	float stream = 2.75 * edge - 4.1 * t;
	float gust = noise(vec2(angle, stream), 12.);
	float curl = angle + .032 * gust + .005 * sin(stream * 4.);
	float eddy = noise(vec2(curl, stream * 2.25), 31.);
	float flame = noise(vec2(curl + eddy * .014, stream * 3.), 86.);
	float grit = noise(vec2(curl + flame * .008, stream * 7.), 212.);
	float flow = .49 * gust + .26 * eddy + .18 * flame + .07 * grit;
	float shock = edge - (1.14 - drive.y * .38) + (flow - .5) * .6;
	float sheath = smoothstep(-.22, .17, shock);
	float rim = bell(shock * 17.) * (.44 + flame);
	float heat = sheath * (.24 + .9 * eddy + .46 * grit);
	vec3 light = vec3(1.,.105,.018) * (heat + .58 * bell(shock * 6.));
	light += vec3(1.,.68,.15) * (rim + .65 * heat * heat);
	light += vec3(.56,.72,1.) * bell((shock + .034) * 43.) * flow;
	return light * smoothstep(.4, .79, edge);
}

void main() {
	vec2 q = gl_FragCoord.xy * 2. / resolution - 1.;
	vec2 p = q * resolution / min(resolution.x, resolution.y);
	vec2 axis = p - motion.xy * .66;
	float r = max(length(axis), .0001);
	float edge = pow(dot(q*q, q*q), .25);
	if (edge < .16) discard;
	vec3 light = vec3(0.);
	if (tint.a >= 0.) {
		float v = 2. * uv.y - 1.;
		float reverse = smoothstep(.02, .4, motion.z) * (1. - drive.y);
		float trail = mix(uv.x * uv.x, (1. - uv.x) * (1. - uv.x), reverse)
			* smoothstep(0., .06, uv.x) * (1. - smoothstep(.94, 1., uv.x));
		float core = bell(v * 5.);
		light = (tint.rgb * (.38 * bell(v * 2.) + core) + .53 * core * trail)
			* tint.a * trail;
		light *= smoothstep(.16, .51, r) * smoothstep(.21 + .36 * drive.y, .84, edge);
	} else {
		float angle = atan(axis.y, axis.x + .000001) / 6.2831853;
		if (drive.x > .001) light += corridor(angle, r) * drive.x * smoothstep(.22, .82, edge);
		if (drive.y > .001 && edge > .57) {
			// Compression brightens the leading side of the canopy. The
			// centre stays clear through the hottest part of atmospheric entry.
			float facing = dot(q / max(length(q), .001), motion.xy);
			float buffet = sin(25. * clock.z) * sin(17. * clock.z) * .009;
			float shock = edge + .073 * facing + drive.y * buffet;
			float rim = smoothstep(.57, .99, edge) * (.33 + .16 * facing);
			light += plasma(angle, shock) * drive.y * rim;
		}
		if (clock.w < 1.) {
			float d = r - (.21 + 2.65 * clock.w);
			float pulse = .62 * (1. - smoothstep(.1, 1., clock.w)) * smoothstep(.16, .58, edge);
			light += pulse * (vec3(.35,.7,1.) * bell(d * 19.)
				+ vec3(.38,.22,.75) * bell(d * 5.)
				+ vec3(.36,.58,.8) * bell(p.y * 40.) * bell(clock.w * 4.));
		}
		light = 1. - exp(-light);
	}
	color = vec4(light, max(light.r, max(light.g, light.b)));
}`;

export function createDrive( { canvas, renderer } ) {

	const layer = document.createElement( 'canvas' );
	layer.setAttribute( 'aria-hidden', 'true' );
	layer.style.cssText = 'display:none;position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:0;mix-blend-mode:screen';

	// Share the existing WebGPU device when available so the overlay never
	// creates a second GPU API context (a WebGL2 getContext stalls ~600 ms on
	// macOS when WebGPU is already active) and compiles its pipeline async.
	let gpuCtx = null, gpuPipeline = null, gpuBuffer = null, gpuBindGroup = null, gpuBuilding = false;
	const gpuUniforms = new Float32Array( 16 );

	let gl, program, resolution, drive, clock, motion;
	let dx = 0, dy = 0, dz = - 1;
	let warp = 0, heat = 0, travel = 0, flow = 0, arrival = 1;
	let armed = false, visible = false, disposed = false;

	function initWebGPU() {

		const device = renderer?.backend?.device;
		if ( ! device || typeof navigator === 'undefined' || ! navigator.gpu ) return false;
		if ( gpuCtx ) return true;
		gpuCtx = layer.getContext( 'webgpu' );
		if ( ! gpuCtx ) return false;

		const format = navigator.gpu.getPreferredCanvasFormat();
		gpuCtx.configure( { device, format, alphaMode: 'premultiplied' } );
		document.body.prepend( layer );

		gpuBuffer = device.createBuffer( {
			size: 64,
			usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
		} );
		const module = device.createShaderModule( { code: wgsl } );
		gpuBuilding = true;
		device.createRenderPipelineAsync( {
			layout: 'auto',
			vertex: { module, entryPoint: 'vs_main' },
			fragment: {
				module,
				entryPoint: 'fs_main',
				targets: [ {
					format,
					blend: {
						color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' },
						alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'add' }
					}
				} ]
			},
			primitive: { topology: 'triangle-strip' }
		} ).then( pipeline => {

			gpuBuilding = false;
			if ( disposed ) return;
			gpuPipeline = pipeline;
			gpuBindGroup = device.createBindGroup( {
				layout: pipeline.getBindGroupLayout( 0 ),
				entries: [ { binding: 0, resource: { buffer: gpuBuffer } } ]
			} );

		} ).catch( error => {

			gpuBuilding = false;
			console.warn( 'Asteria drive WebGPU', error );

		} );
		return true;

	}

	function build() {

		program = gl.createProgram();

		for ( const [ type, source ] of [[ gl.VERTEX_SHADER, vertex ], [ gl.FRAGMENT_SHADER, fragment ]] ) {

			const shader = gl.createShader( type );
			gl.shaderSource( shader, source );
			gl.compileShader( shader );
			gl.attachShader( program, shader );
			gl.deleteShader( shader );

		}

		gl.linkProgram( program );

		if ( ! gl.getProgramParameter( program, gl.LINK_STATUS ) ) {

			console.warn( 'Asteria drive', gl.getProgramInfoLog( program ) );
			dispose();
			return;

		}

		gl.useProgram( program );
		gl.enable( gl.BLEND );
		gl.blendFunc( gl.ONE, gl.ONE );
		resolution = gl.getUniformLocation( program, 'resolution' );
		drive = gl.getUniformLocation( program, 'drive' );
		clock = gl.getUniformLocation( program, 'clock' );
		motion = gl.getUniformLocation( program, 'motion' );

	}

	function lost( event ) {

		event.preventDefault();
		program = null;
		layer.style.display = 'none';
		visible = false;

	}

	function ensureContext() {

		if ( gpuCtx || gl ) return true;
		if ( initWebGPU() ) return true;
		gl = layer.getContext( 'webgl2', { alpha: true, premultipliedAlpha: true, depth: false, antialias: false } );
		if ( ! gl ) {

			disposed = true;
			return false;

		}

		layer.addEventListener( 'webglcontextlost', lost );
		layer.addEventListener( 'webglcontextrestored', build );
		document.body.prepend( layer );
		build();
		return true;

	}

	function update( dt, { warp: targetWarp, heat: targetHeat, speed, thrust, time, viewX = 0, viewY = 0, viewZ = - 1 } ) {

		if ( disposed ) return;

		dt = Math.min( .1, Math.max( dt, 0 ) );
		warp += ( targetWarp - warp ) * ( 1 - Math.exp( - dt * 10 ) );
		heat += ( targetHeat - heat ) * ( 1 - Math.exp( - dt * 7 ) );
		arrival = Math.min( 1, arrival + dt / .65 );

		// Fire a single outward pulse on leaving sustained warp.
		if ( warp > .64 ) armed = true;

		if ( armed && warp < .42 ) {

			armed = false;
			arrival = 0;

		}

		if ( heat < .002 && warp < .002 && arrival === 1 ) {

			if ( visible ) layer.style.display = 'none';
			visible = false;
			return;

		}

		if ( ! ensureContext() ) return;

		// Camera-space velocity, with a short lag on changes of heading.
		const follow = 1 - Math.exp( - 9 * dt );
		dx += ( viewX - dx ) * follow;
		dy += ( viewY - dy ) * follow;
		dz += ( viewZ - dz ) * follow;
		const velocity = Math.min( 1, Math.log10( 1 + speed ) / 9 );
		travel -= dz * dt * ( .23 + warp * .71 + velocity * .35 + thrust * .24 );
		flow += dt * ( .25 + heat * .73 + velocity * .53 );
		const ratio = Math.min( 1, Math.sqrt( 1800000 / Math.max( 1, canvas.width * canvas.height ) ) );
		const width = Math.max( 1, Math.round( canvas.width * ratio ) );
		const height = Math.max( 1, Math.round( canvas.height * ratio ) );

		if ( gpuCtx ) {

			if ( ! gpuPipeline || ! gpuBindGroup || gpuBuilding ) return;
			const device = renderer?.backend?.device;
			if ( ! device ) return;
			if ( layer.width !== width ) layer.width = width;
			if ( layer.height !== height ) layer.height = height;
			if ( ! visible ) layer.style.display = 'block';
			visible = true;

			gpuUniforms[ 0 ] = width;
			gpuUniforms[ 1 ] = height;
			gpuUniforms[ 4 ] = warp;
			gpuUniforms[ 5 ] = heat;
			gpuUniforms[ 6 ] = velocity;
			gpuUniforms[ 7 ] = thrust;
			gpuUniforms[ 8 ] = travel;
			gpuUniforms[ 9 ] = flow;
			gpuUniforms[ 10 ] = time;
			gpuUniforms[ 11 ] = arrival;
			gpuUniforms[ 12 ] = dx;
			gpuUniforms[ 13 ] = dy;
			gpuUniforms[ 14 ] = dz;
			device.queue.writeBuffer( gpuBuffer, 0, gpuUniforms );

			const encoder = device.createCommandEncoder();
			const pass = encoder.beginRenderPass( {
				colorAttachments: [ {
					view: gpuCtx.getCurrentTexture().createView(),
					clearValue: { r: 0, g: 0, b: 0, a: 0 },
					loadOp: 'clear',
					storeOp: 'store'
				} ]
			} );
			pass.setPipeline( gpuPipeline );
			pass.setBindGroup( 0, gpuBindGroup );
			pass.draw( 4, warp > .001 ? 1185 : 225 );
			pass.end();
			device.queue.submit( [ encoder.finish() ] );
			return;

		}

		if ( ! program ) return;
		if ( layer.width !== width ) layer.width = width;
		if ( layer.height !== height ) layer.height = height;
		if ( ! visible ) layer.style.display = 'block';
		visible = true;

		gl.viewport( 0, 0, width, height );
		gl.clear( gl.COLOR_BUFFER_BIT );
		gl.uniform2f( resolution, width, height );
		gl.uniform4f( drive, warp, heat, velocity, thrust );
		gl.uniform4f( clock, travel, flow, time, arrival );
		gl.uniform3f( motion, dx, dy, dz );
		gl.drawArraysInstanced( gl.TRIANGLE_STRIP, 0, 4, warp > .001 ? 1185 : 225 );

	}

	function warm() {

		if ( disposed || gpuCtx || gl ) return;
		ensureContext();

	}

	function dispose() {

		disposed = true;
		layer.removeEventListener( 'webglcontextlost', lost );
		layer.removeEventListener( 'webglcontextrestored', build );
		if ( gpuBuffer ) gpuBuffer.destroy();
		gpuBuffer = null;
		gpuPipeline = null;
		gpuBindGroup = null;
		gpuCtx = null;
		if ( program ) gl.deleteProgram( program );
		program = null;
		layer.remove();

	}

	return { update, warm, dispose };

}
