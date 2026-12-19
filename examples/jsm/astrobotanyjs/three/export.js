// Plants for other programs: GLB or glTF that move by themselves, and USDZ for AR viewers.
// A plant moves in our shader, so a plain download stands still. The bake replays the CPU copy of the motion (pose() in
// src/motion.js) and stores one morph target per frame, played by a looping animation of the weights. Frames, not a skeleton:
// the motion is not rigid (waves travel along arms, bodies swell and squeeze, tips trail), so bones would have to be fitted and
// would still lose it, while frames are exact at every key and every engine plays them (Blender shape keys, Unity and Godot
// blend shapes, three.js morph targets). The price is one copy of the positions per frame, so frames and detail set the size.
import * as THREE from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { grow } from '../index.js' // the index, so the families are registered
import { CALM, pose } from '../motion.js'

// Node has Blob but no FileReader, which the exporters read their output with.
const base64 = r => typeof Buffer === 'function' ? Buffer.from(r).toString('base64') : btoa(Array.from(new Uint8Array(r), c => String.fromCharCode(c)).join(''))
globalThis.FileReader ??= class { readAsArrayBuffer(b) { this.read(b, r => r) } readAsDataURL(b) { this.read(b, r => `data:${b.type || 'application/octet-stream'};base64,${base64(r)}`) } read(b, f) { b.arrayBuffer().then(r => { this.result = f(r); this.onload?.({ target: this }); this.onloadend?.({ target: this }) }) } }

const TAU = Math.PI * 2, smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)

/** The plant's rhythms bent to repeat every L seconds: travelling waves pass a whole number of times, a spinner turns whole turns.
 *  Heartbeats already fit, because L is a whole number of beats. Tumbling is left to the engine, which moves the plant about. */
function fit(genes, L) {
  const g = { ...genes }, whole = (rate, k = 1) => (Math.round(rate * L * k) || Math.sign(rate) || 1) / L / k
  if (g.breath) g.signal = whole(g.signal ?? CALM.signal); else if (g.wave) g.signal = whole(g.signal ?? CALM.signal, 0.8)
  if (g.spin) g.spin = whole(g.spin * 2.4 / TAU) * TAU / 2.4
  if (g.roll) g.roll = 0
  return g
}
/** A few hundred vertices of a plant, enough to judge how well a loop closes. */
function sample(d, n = 256) {
  const N = Math.min(n, d.count), at = Array.from({ length: N }, (_, k) => Math.floor(k * d.count / N))
  const take = (A, w) => { if (!A) return A; const o = new A.constructor(N * w); at.forEach((i, k) => { for (let c = 0; c < w; c++) o[k * w + c] = A[i * w + c] }); return o }
  return { ...d, count: N, position: take(d.position, 3), bind: take(d.bind, 4), skin: take(d.skin, 4), root: take(d.root, 4), ride: take(d.ride, 4), rise: take(d.rise, 4) }
}
const fade = 0.3 // share of the loop spent blending its end into its start
/** How the loop should run: its length, rhythms and frame count. most: the most frames the file can afford. */
function plan(d, { seconds = 6, frames, most = 48, env, season = 1, age = 1 }) {
  const who = { ...CALM, ...d.genome.genes }, state = { env, season, age, follow: true }, beats = (who.beat > 0 || who.throb > 0) && who.tempo * seconds * 2 >= 1
  // Enough frames to catch every squeeze of a heartbeat, four a second for the rest.
  const rate = Math.max(4, beats ? who.tempo * 10 : 0), cap = Math.min(48, most)
  // A heartbeat must land whole, so the loop is a whole number of beats, no more than the frames can show; otherwise any length near the one asked for.
  const whole = [...new Set(Array.from({ length: 12 }, (_, i) => Math.max(1, Math.round(seconds * who.tempo) - 5 + i)))].map(k => k / who.tempo), fits = whole.filter(L => L >= seconds * 0.5 && L <= seconds * 2 && L * rate <= cap)
  const lengths = beats ? (fits.length ? fits : whole.slice(0, 1)) : Array.from({ length: 13 }, (_, i) => seconds * (0.75 + i * 0.0625))
  // Pick the length where the end of the loop already looks most like its start, so the blend between them hardly shows.
  const s = sample(d); let best = null
  for (const L of lengths) {
    const m = { ...s, genome: { ...s.genome, genes: fit(who, L) } }, W = L * fade; let e = 0
    for (const u of [0, 0.5, 1]) { const A = pose(m, { ...state, time: L - W + u * W }), B = pose(m, { ...state, time: (u - 1) * W }); for (let i = 0; i < A.length; i++) e += (A[i] - B[i]) ** 2 }
    e *= 1 + Math.abs(Math.log(L / seconds)); if (!best || e < best.e) best = { e, L }
  }
  const L = best.L
  return { L, frames: frames ?? Math.min(cap, Math.max(Math.min(12, cap), Math.ceil(L * rate))), genes: fit(d.genome.genes, L), state }
}

/** Area-weighted normals of a posed mesh, not normalised. */
function facing(P, I, n) {
  const N = new Float32Array(n * 3)
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2]
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (const j of [a, b, c]) { N[j] += x; N[j + 1] += y; N[j + 2] += z }
  }
  return N
}
/** How far each normal turns in a pose: the grown normal turned as its surface turned, so hard edges stay hard. */
function turn(d, P, rest) {
  const now = facing(P, d.index, d.count), N = d.normal, out = new Float32Array(N.length)
  for (let j = 0; j < N.length; j += 3) {
    const la = Math.hypot(rest[j], rest[j + 1], rest[j + 2]), lb = Math.hypot(now[j], now[j + 1], now[j + 2]); if (la < 1e-12 || lb < 1e-12) continue
    const a = [rest[j] / la, rest[j + 1] / la, rest[j + 2] / la], b = [now[j] / lb, now[j + 1] / lb, now[j + 2] / lb], n = [N[j], N[j + 1], N[j + 2]]
    const k = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], s2 = k[0] * k[0] + k[1] * k[1] + k[2] * k[2], c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], kn = k[0] * n[0] + k[1] * n[1] + k[2] * n[2]
    for (let i = 0; i < 3; i++) out[j + i] = s2 < 1e-12 ? (c > 0 ? 0 : -2 * n[i]) : n[i] * c + (k[(i + 1) % 3] * n[(i + 2) % 3] - k[(i + 2) % 3] * n[(i + 1) % 3]) + k[i] * kn * (1 - c) / s2 - n[i]
  }
  return out
}

/**
 * bakeLoop(meshData, options) -> { seconds, frames, normals, grow, genes }: the plant's movement as a seamless loop of poses.
 * frames[k] is the whole position array at time k * seconds / frames.length; the end blends into the start over its last 30%.
 * options: seconds (about 6; moved to a whole number of heartbeats), frames (12..48 by default, enough for the heartbeat),
 * normals (also turn the normals: needed for spinning plants), grow (seconds of growing from a sprout, 0 for none),
 * env (AIR or WATER, default the plant's own), season (1), age (1), most (48: the most frames to use when frames is not given).
 */
export function bakeLoop(d, options = {}) {
  const { L, frames, genes, state } = plan(d, options), m = { ...d, genome: { ...d.genome, genes } }, W = L * fade
  const at = t => { const P = pose(m, { ...state, time: t }), s = smooth((t - L + W) / W); if (s > 0) { const Q = pose(m, { ...state, time: t - L }); for (let i = 0; i < P.length; i++) P[i] += (Q[i] - P[i]) * s } return P }
  const list = Array.from({ length: frames }, (_, k) => at(k * L / frames))
  // Growing ends where the loop begins, so the two clips follow on.
  const G = options.grow ?? 0, n = G ? Math.min(24, Math.max(8, Math.round(G * 2))) : 0, sprouting = Array.from({ length: n }, (_, j) => pose(m, { ...state, age: 0.02 + 0.98 * j / n, time: (j / n - 1) * G }))
  const rest = options.normals ? facing(d.position, d.index, d.count) : null
  return { seconds: L, frames: list, grow: { seconds: G, frames: sprouting }, normals: rest && [...list, ...sprouting].map(P => turn(d, P, rest)), genes }
}

// Normals of exactly unit length, as glTF asks.
const unit = N => { const o = new Float32Array(N.length); for (let j = 0; j < N.length; j += 3) { const l = Math.hypot(N[j], N[j + 1], N[j + 2]) || 1; o[j] = N[j] / l; o[j + 1] = N[j + 1] / l; o[j + 2] = N[j + 2] / l } return o }
// The plant's colour as glTF wants it: linear, darkened where it is occluded.
const tint = d => { const c = new Float32Array(d.count * 3); for (let i = 0; i < d.count; i++) for (let k = 0; k < 3; k++) c[i * 3 + k] = (d.ink[i * 4 + k] / 255) ** 2 * (0.45 + 0.55 * d.ink[i * 4 + 3] / 255); return c }
/** Sort triangles into materials. key(a, b, c, t) -> a name; make(name, list) -> a material. Returns the geometry with groups and the materials. */
function sorted(g, d, key, make) {
  const lists = new Map(), I = d.index
  for (let t = 0; t < I.length; t += 3) { const k = key(I[t], I[t + 1], I[t + 2], t); let l = lists.get(k); if (!l) lists.set(k, l = []); l.push(I[t], I[t + 1], I[t + 2]) }
  const index = new Uint32Array(I.length), mats = []; let at = 0
  for (const [k, l] of lists) { index.set(l, at); g.addGroup(at, l.length, mats.length); mats.push(make(k, l)); at += l.length }
  g.setIndex(new THREE.BufferAttribute(index, 1)); return mats
}
/** Which part of the mesh a triangle is in: solid, thin (two-sided) or glass (clear). */
const region = (d, t) => t < d.solidCount ? 'flesh' : t < d.solidCount + (d.thinCount ?? d.index.length) ? 'tissue' : 'glass'
const hot = (d, a, b, c) => (d.glow[a * 4 + 3] + d.glow[b * 4 + 3] + d.glow[c * 4 + 3]) / 765 > 0.45
/** The colour of a triangle's light, brightest channel 1, so one hue at two strengths is still one light. */
const hue = (d, a, b, c) => { const g = [0, 1, 2].map(k => [a, b, c].reduce((s, v) => s + (d.glow[v * 4 + k] / 255) ** 2, 0)), top = Math.max(...g, 1e-9); return g.map(x => x / top) }
/** Gather colours into at most k groups, the first centres taken from start; returns the centres and a function from a colour to its group. */
function groups(colours, k, near, start = colours) {
  const centres = []
  for (const c of start) if (centres.length < k && !centres.some(q => Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]) < near)) centres.push(c)
  for (let pass = 0; pass < 4; pass++) { const sum = centres.map(() => [0, 0, 0, 0]); for (const c of colours) { const s = sum[nearest(centres, c)]; s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; s[3]++ } sum.forEach((s, i) => { if (s[3]) centres[i] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]] }) }
  return { centres, of: c => nearest(centres, c) }
}
const nearest = (list, c) => { let best = 0, bd = Infinity; list.forEach((q, i) => { const e = (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2; if (e < bd) { bd = e; best = i } }); return best }
const mean = (d, list, A, k, scale = 255) => { let s = 0; for (const v of list) s += A[v * 4 + k] / scale; return s / list.length }
/** A material for one group of triangles. Glow keeps its own material, lit in the colour of the plant's light. */
function material(d, name, list, light = false) {
  const rough = 0.82 - 0.66 * mean(d, list, d.skin, 1), side = name === 'flesh' || name.startsWith('light') && !name.endsWith('tissue') ? THREE.FrontSide : THREE.DoubleSide
  const m = new THREE.MeshStandardMaterial({ name, vertexColors: true, roughness: rough, metalness: 0.55 * mean(d, list, d.skin, 2), side })
  if (name === 'glass') Object.assign(m, { transparent: true, opacity: 0.75 - 0.65 * mean(d, list, d.skin, 0), depthWrite: false })
  // Light in the shader is glow² x strength; here the mean of that, brightened so it still reads as light in an engine without bloom.
  if (light) { const e = [0, 1, 2].map(k => { let s = 0; for (const v of list) s += (d.glow[v * 4 + k] / 255) ** 2 * d.glow[v * 4 + 3] / 255; return s / list.length }), top = Math.max(...e, 1e-6), k = Math.min(1, Math.max(0.5, top * 1.5)) / top; m.emissive.setRGB(...e.map(x => x * k), THREE.LinearSRGBColorSpace) }
  return m
}

/** The plant as a three.js group ready for an exporter, with its clips. baked: from bakeLoop(), or null for a still plant. */
function scene(d, baked) {
  const g = new THREE.BufferGeometry(), I = d.index
  g.setAttribute('position', new THREE.BufferAttribute(d.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(unit(d.normal), 3)); g.setAttribute('color', new THREE.BufferAttribute(tint(d), 3))
  // The raw motion numbers (flex, phase, reach, arm phase), for anyone who wants to write their own wind.
  g.setAttribute('_sway', new THREE.BufferAttribute(d.bind, 4, true))
  const lit = [], where = new Map(); for (let t = 0; t < I.length; t += 3) if (region(d, t) !== 'glass' && hot(d, I[t], I[t + 1], I[t + 2])) { where.set(t, lit.length); lit.push(hue(d, I[t], I[t + 1], I[t + 2])) }
  const glows = groups(lit, 3, 0.3)
  const mats = sorted(g, d, (a, b, c, t) => where.has(t) ? `light ${glows.of(lit[where.get(t)]) + 1}${region(d, t) === 'tissue' ? ' tissue' : ''}` : region(d, t), (name, list) => material(d, name, list, name.startsWith('light')))
  const clips = []
  if (baked) {
    const all = [...baked.frames, ...baked.grow.frames], F = baked.frames.length, n = all.length, rest = d.position
    g.morphAttributes.position = all.map((P, k) => { const o = new Float32Array(P.length); for (let i = 0; i < P.length; i++) o[i] = P[i] - rest[i]; const a = new THREE.BufferAttribute(o, 3); a.name = k < F ? `loop ${k}` : `grow ${k - F}`; return a })
    if (baked.normals) g.morphAttributes.normal = baked.normals.map(o => new THREE.BufferAttribute(o, 3))
    g.morphTargetsRelative = true
    // One key per frame, each showing only its own target; the last key shows the first again, so the clip loops.
    const keys = (from, count, seconds, last) => { const times = [], values = []; for (let k = 0; k <= count; k++) { times.push(k * seconds / count); const w = new Array(n).fill(0); w[k < count ? from + k : last] = 1; values.push(...w) } return new THREE.NumberKeyframeTrack('plant.morphTargetInfluences', times, values) }
    clips.push(new THREE.AnimationClip('Loop', baked.seconds, [keys(0, F, baked.seconds, 0)]))
    if (baked.grow.frames.length) clips.push(new THREE.AnimationClip('Grow', baked.grow.seconds, [keys(F, baked.grow.frames.length, baked.grow.seconds, 0)]))
  }
  const mesh = new THREE.Mesh(g, mats), root = new THREE.Group(); mesh.name = 'plant'; root.add(mesh)
  root.name = d.genome.name.common; root.userData = { genome: d.genome, height: d.height, reach: d.reach, ...(baked ? { loop: +baked.seconds.toFixed(4) } : {}), ...(d.body ? { centre: d.body.c, radius: d.body.r } : {}) }
  return { root, clips }
}

/**
 * exportGLB(plant, options) -> Promise<Blob>. plant: mesh data from grow(), or a genome, grown at options.detail (0.3).
 * The file holds one mesh with its colours in the vertices, a material for flesh, two-sided tissue, clear glass and each colour
 * of light, and an animation "Loop" that plays the plant's own movement seamlessly (and "Grow" when options.grow is set).
 * options: animate (true), binary (true; false writes .gltf), budget (24e6: the most bytes of frames; past it there are
 * fewer frames, never below 8), and everything bakeLoop() takes: seconds, frames, normals, grow, env, season, age.
 */
export async function exportGLB(plant, { detail = 0.3, animate = true, binary = true, budget = 24e6, ...opts } = {}) {
  const d = plant.position ? plant : grow(plant, { detail }), who = { ...CALM, ...d.genome.genes }, normals = opts.normals ?? who.spin > 0
  const baked = animate ? bakeLoop(d, { ...opts, normals, most: Math.max(8, Math.floor(budget / (d.count * 12 * (normals ? 2 : 1)))) }) : null
  const { root, clips } = scene(d, baked), out = await new GLTFExporter().parseAsync(root, { binary, animations: clips })
  return binary ? new Blob([out], { type: 'model/gltf-binary' }) : new Blob([JSON.stringify(out)], { type: 'model/gltf+json' })
}
/** exportGLTF(plant, options) -> Promise<Blob>: the same as exportGLB, as one .gltf text file with its data inside. */
export const exportGLTF = (plant, options) => exportGLB(plant, { ...options, binary: false })

/** USDZ has no two-sided materials, so thin and clear parts get a back face of their own, facing the other way. */
function twoSided(d) {
  const I = d.index, from = d.solidCount, mid = from + (d.thinCount ?? I.length - from), back = new Map(), extra = []; let n = d.count
  for (let t = from; t < I.length; t++) if (!back.has(I[t])) { back.set(I[t], n++); extra.push(I[t]) }
  const more = (A, w, sign = 1) => { const o = new A.constructor(n * w); o.set(A); extra.forEach((v, k) => { for (let c = 0; c < w; c++) o[(d.count + k) * w + c] = A[v * w + c] * sign }); return o }
  const flip = (a, b) => { const o = []; for (let t = a; t < b; t += 3) o.push(back.get(I[t]), back.get(I[t + 2]), back.get(I[t + 1])); return o }
  return { ...d, count: n, position: more(d.position, 3), normal: more(d.normal, 3, -1), ink: more(d.ink, 4), glow: more(d.glow, 4), skin: more(d.skin, 4), index: Uint32Array.from([...I.subarray(0, mid), ...flip(from, mid), ...I.subarray(mid), ...flip(mid, I.length)]), thinCount: (mid - from) * 2, glassCount: (I.length - mid) * 2 }
}
/**
 * exportUSDZ(plant, { detail = 0.3, time = null, colors = 12 }) -> Promise<Blob>: a still plant for AR viewers (Quick Look on
 * iPhone and iPad). Still, because three's USDZ exporter writes no blend-shape animation; time poses it at that moment, null at rest.
 * AR viewers ignore vertex colours, so the colours are gathered into that many materials.
 */
export async function exportUSDZ(plant, { detail = 0.3, time = null, colors = 12 } = {}) {
  const { USDZExporter } = await import('three/addons/exporters/USDZExporter.js')
  const d0 = plant.position ? plant : grow(plant, { detail }), d = twoSided(time == null ? d0 : { ...d0, position: pose(d0, { time }) }), I = d.index, col = tint(d)
  const tri = (a, b, c) => [0, 1, 2].map(k => (col[a * 3 + k] + col[b * 3 + k] + col[c * 3 + k]) / 3), cs = []; for (let t = 0; t < I.length; t += 3) cs.push(tri(I[t], I[t + 1], I[t + 2]))
  // Start from colours spread from dark to light, so pale tips get a material of their own and not only the trunk.
  const order = cs.map((c, i) => [c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15, i]).sort((p, q) => p[0] - q[0]), pal = groups(cs, colors, 1e-3, Array.from({ length: colors }, (_, i) => cs[order[Math.floor((i + 0.5) * order.length / colors)][1]]))
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(d.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(unit(d.normal), 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  const mats = sorted(g, d, (a, b, c, t) => `${region(d, t)} ${pal.of(cs[t / 3])}${region(d, t) !== 'glass' && hot(d, a, b, c) ? ' light' : ''}`, (name, list) => {
    const [kind, k, light] = name.split(' '), m = material(d, kind, list, !!light); m.vertexColors = false; m.side = THREE.FrontSide; m.color.setRGB(...pal.centres[+k], THREE.LinearSRGBColorSpace); return m
  })
  const mesh = new THREE.Mesh(g, mats), root = new THREE.Group(); mesh.name = 'plant'; root.name = d.genome.name.common; root.add(mesh)
  return new Blob([await new USDZExporter().parseAsync(root)], { type: 'model/vnd.usdz+zip' })
}
