// Ladders: one plant at every distance. A field draws thousands to millions of copies of a few plants, so each plant is grown
// once at two levels of detail and then cut down twice more: a coarse far copy, then a hull that keeps its outline, colour and
// light. No three.js here: ladders bake in node, in workers and in the browser, and every level is plain mesh data like grow()'s.
//
//   level 0  grow() at near detail                 every part, the full plant material
//   level 1  grow() at middle detail               every part, the full plant material
//   level 2  level 1 with its points merged        a few hundred triangles, one plain opaque material
//   level 3  a hull round the plant                its outline in slices and sectors, coloured and lit like the parts inside
//   level 4  a smaller hull                        stretched to stand for 4, 16, 64 or 256 plants far away
import './families/index.js' // the families, so anything can grow
import { grow } from './grow.js'
import { CALM, rootless } from './motion.js'
import { speciesOf } from './planet.js'

/** Detail of the two grown levels. Below about 0.3 grow() thins leaves and small parts, which leaves a forest bare, and it stops
 *  simplifying near 0.12, so the far levels are cut by hand instead. */
export const DETAILS = [0.6, 0.3]

const clamp01 = x => x < 0 ? 0 : x > 1 ? 1 : x
const unit = (x, y, z) => { const l = Math.hypot(x, y, z); return l > 1e-9 ? [x / l, y / l, z / l] : [0, 1, 0] }

/** Mesh data from flat lists, in the layout grow() returns. `thin` triangles (after the solid ones) are drawn from both sides. */
function meshOf(src, P, N, ink, glow, skin, bind, index, thin = 0) {
  const n = P.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
  for (let i = 0; i < n * 3; i++) { const a = i % 3; lo[a] = Math.min(lo[a], P[i]); hi[a] = Math.max(hi[a], P[i]) }
  const u8 = a => Uint8Array.from(a, x => Math.round(clamp01(x) * 255))
  return {
    count: n, position: Float32Array.from(P), normal: Float32Array.from(N), ink: u8(ink), glow: u8(glow), skin: u8(skin), bind: Uint16Array.from(bind, x => Math.round(clamp01(x) * 65535)),
    // Far levels do not grow, beat or flinch, so every point is its own stem pivot at the foot.
    root: Int16Array.from({ length: n * 4 }, (_, i) => i % 4 === 3 ? -1 : 0), ride: new Int16Array(n * 4), rise: new Int16Array(n * 4), box: src.box,
    index: Uint32Array.from(index), solidCount: index.length - thin, thinCount: thin, glassCount: 0, min: lo, max: hi, height: src.height, reach: src.reach, triangles: index.length / 3,
    genome: src.genome, water: src.water, lamp: src.lamp, vein: src.vein, body: src.body,
  }
}

/** Normals from the faces round each point (weighted by area), so they agree with the way the triangles face. */
function faceNormals(P, index, from = 0, to = index.length, N = new Float32Array(P.length)) {
  for (let t = from; t < to; t += 3) {
    const [A, B, C] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3], u = [0, 1, 2].map(e => P[B + e] - P[A + e]), v = [0, 1, 2].map(e => P[C + e] - P[A + e])
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const V of [A, B, C]) for (let e = 0; e < 3; e++) N[V + e] += f[e]
  }
  return N
}

/**
 * simplify(d, cells) -> mesh data with nearby points merged into one, on a grid `cells` points across the plant's size.
 * Each merged point takes the average place of the points it stands for and the colour of the first; triangles that collapse
 * are dropped, and so is whatever lies underground. Thin stems vanish first, which is what the eye loses first at a distance.
 * Merging folds closed shapes, so every triangle is drawn from both sides.
 */
export function simplify(d, cells = 20) {
  const c = Math.max(d.height, d.max[0] - d.min[0], d.max[2] - d.min[2]) / cells, map = new Map(), of = new Int32Array(d.count), sum = []
  for (let i = 0; i < d.count; i++) {
    const x = d.position[i * 3], y = d.position[i * 3 + 1], z = d.position[i * 3 + 2], k = `${Math.floor(x / c)},${Math.floor(y / c)},${Math.floor(z / c)}`
    let j = map.get(k); if (j === undefined) { j = map.size; map.set(k, j); sum.push({ first: i, n: 0, p: [0, 0, 0], q: [0, 0, 0], g: [0, 0, 0, 0] }) }
    const s = sum[j]; s.n++; for (let a = 0; a < 3; a++) { s.p[a] += d.position[i * 3 + a]; s.q[a] += d.normal[i * 3 + a] }
    // Light is kept as the brightest point's, so a lamp does not dim into its stem.
    const w = d.glow[i * 4 + 3]; if (w > s.g[3]) s.g = [d.glow[i * 4], d.glow[i * 4 + 1], d.glow[i * 4 + 2], w]
    of[i] = j
  }
  const P = sum.flatMap(s => s.p.map(v => v / s.n)), under = -d.height * 0.01, seen = new Set(), I = d.index, lists = [[], []]
  for (let t = 0; t < I.length; t += 3) {
    const a = of[I[t]], b = of[I[t + 1]], e = of[I[t + 2]]
    if (a === b || b === e || a === e || Math.max(P[a * 3 + 1], P[b * 3 + 1], P[e * 3 + 1]) < under) continue
    const key = [a, b, e].sort((x, y) => x - y).join(); if (seen.has(key)) continue; seen.add(key); lists[t < d.solidCount ? 0 : 1].push(a, b, e)
  }
  const tris = [...lists[0], ...lists[1]], n = sum.length
  // Clamp any surviving merged vertex from ground-crossing triangles so far levels never reach underground.
  for (let i = 0; i < n; i++) if (P[i * 3 + 1] < under) P[i * 3 + 1] = under
  const N0 = faceNormals(P, tris, 0, lists[0].length), N = [], ink = [], glow = [], skin = [], bind = []
  for (let i = 0; i < n; i++) {
    const s = sum[i], f = Math.hypot(N0[i * 3], N0[i * 3 + 1], N0[i * 3 + 2]) > 1e-12 ? [N0[i * 3], N0[i * 3 + 1], N0[i * 3 + 2]] : s.q
    N.push(...unit(...f))
    for (let a = 0; a < 4; a++) { ink.push(d.ink[s.first * 4 + a] / 255); skin.push(d.skin[s.first * 4 + a] / 255); bind.push(d.bind[s.first * 4 + a] / 65535); glow.push(s.g[a] / 255) }
  }
  // Points no triangle uses any more are left out.
  const used = new Int32Array(n).fill(-1); let m = 0; for (const v of tris) if (used[v] < 0) used[v] = m++
  const keep = (list, k) => { const o = new Array(m * k); for (let i = 0; i < n; i++) if (used[i] >= 0) for (let a = 0; a < k; a++) o[used[i] * k + a] = list[i * k + a]; return o }
  return meshOf(d, keep(P, 3), keep(N, 3), keep(ink, 4), keep(glow, 4), keep(skin, 4), keep(bind, 4), tris.map(v => used[v]), tris.length)
}

/**
 * hull(d, { slices, sides, foot }) -> mesh data: the plant as rings stacked up its height, each ring as wide in each direction
 * as the plant is there. The outline survives (a crown on a bare trunk stays a crown on a stick, a fan stays flat), and each
 * point takes the colour and the light of the parts in its slice and sector, weighed by how much surface they have, so a
 * plant that glows still glows far away and a few bright beads do not light a whole crown. foot: false leaves the underside
 * open, for hulls only ever seen from above.
 */
export function hull(d, { slices = 4, sides = 6, foot: closed = true } = {}) {
  const H = d.height, P = d.position, n = d.count, yLo0 = Math.max(d.min[1], 0)
  let y0 = Infinity; for (let i = 0; i < n; i++) if (P[i * 3 + 1] >= yLo0 - 1e-6) y0 = Math.min(y0, P[i * 3 + 1])
  const y1 = Math.max(d.max[1], y0 + H * 0.05), cx = (d.min[0] + d.max[0]) / 2, cz = (d.min[2] + d.max[2]) / 2, span = y1 - y0
  const cells = Array.from({ length: slices * sides }, () => ({ r: [], ink: [0, 0, 0, 0], skin: [0, 0, 0], glow: [0, 0, 0], light: 0, n: 0, area: 0 }))
  // How much surface each point stands for: a third of the triangles round it.
  const area = new Float64Array(n), I = d.index
  for (let t = 0; t < I.length; t += 3) {
    const [A, B, C] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], u = [0, 1, 2].map(e => P[B + e] - P[A + e]), v = [0, 1, 2].map(e => P[C + e] - P[A + e])
    const s = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 6; area[I[t]] += s; area[I[t + 1]] += s; area[I[t + 2]] += s
  }
  for (let i = 0; i < n; i++) {
    const y = P[i * 3 + 1]; if (y < y0) continue
    const x = P[i * 3] - cx, z = P[i * 3 + 2] - cz, j = Math.min(slices - 1, Math.floor((y - y0) / span * slices)), a = Math.atan2(z, x) / (Math.PI * 2) + 1
    const k = Math.floor(a * sides + 0.5) % sides, c = cells[j * sides + k], q = i * 4
    const s = area[i]; c.r.push(Math.hypot(x, z)); c.n++; c.area += s
    for (let e = 0; e < 3; e++) { const v = d.ink[q + e] / 255; c.ink[e] += v * v * s; c.skin[e] += d.skin[q + e] / 255 * s }
    c.ink[3] += d.ink[q + 3] / 255 * s
    const w = d.glow[q + 3] / 255; c.light += w * s; for (let e = 0; e < 3; e++) { const v = d.glow[q + e] / 255; c.glow[e] += v * v * w * s }
  }
  // How wide each slice reaches in each direction: most of the way out, not to the single furthest twig.
  const widest = Math.max(H * 0.02, ...cells.map(c => c.r.length ? Math.max(...c.r) : 0))
  const reach = cells.map(c => { if (!c.r.length) return 0; const r = c.r.sort((u, v) => u - v); return r[Math.min(r.length - 1, Math.floor(r.length * 0.88))] })
  for (let j = 0; j < slices; j++) for (let k = 0; k < sides; k++) {
    const i = j * sides + k; if (cells[i].n) continue
    // An empty sector takes a little of its neighbours, so the ring stays closed.
    const near = [reach[j * sides + (k + 1) % sides], reach[j * sides + (k + sides - 1) % sides]].filter(v => v > 0)
    reach[i] = near.length ? Math.min(...near) * 0.5 : 0
  }
  const floor = Math.max(H * 0.012, widest * 0.03), mean = (c, e) => c.area > 0 ? c.ink[e] / c.area : 0
  // Slices with nothing in them borrow colour from the nearest slice that has.
  const colourOf = (j, k) => { for (let s = 0; s < slices; s++) for (const jj of [j - s, j + s]) { const c = cells[jj * sides + k]; if (jj >= 0 && jj < slices && c?.area > 0) return c } return cells.find(c => c.area > 0) ?? cells[0] }
  const Pp = [], ink = [], glow = [], skin = [], bind = [], put = (x, y, z, c) => {
    Pp.push(x, y, z)
    const A = c.area > 0 ? c.area : 0, inkOf = e => Math.sqrt(mean(c, e)); ink.push(inkOf(0), inkOf(1), inkOf(2), A ? c.ink[3] / A : 1)
    const w = A ? c.light / A : 0, g = e => w > 1e-4 ? Math.sqrt(c.glow[e] / A / w) : 0; glow.push(g(0), g(1), g(2), Math.min(1, w))
    skin.push(A ? c.skin[0] / A : 0.3, A ? c.skin[1] / A : 0.4, A ? c.skin[2] / A : 0, 0)
    // It sways as a whole, more towards the top.
    bind.push(clamp01((y - y0) / span), 0, 0, 0)
  }
  for (let j = 0; j < slices; j++) {
    const y = y0 + span * (j + 0.5) / slices
    for (let k = 0; k < sides; k++) { const a = k / sides * Math.PI * 2, r = Math.max(floor, reach[j * sides + k]); put(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r, colourOf(j, k)) }
  }
  const foot = Pp.length / 3; put(cx, y0, cz, colourOf(0, 0)); const top = Pp.length / 3; put(cx, y1, cz, colourOf(slices - 1, 0))
  // Facing out: round each ring, then a fan up to the top and down to the foot.
  const index = []
  for (let j = 0; j + 1 < slices; j++) for (let k = 0; k < sides; k++) { const a = j * sides + k, b = j * sides + (k + 1) % sides, c = a + sides, e = b + sides; index.push(a, c, b, b, c, e) }
  for (let k = 0; k < sides; k++) { const a = (slices - 1) * sides + k, b = (slices - 1) * sides + (k + 1) % sides; index.push(a, top, b) }
  if (closed) for (let k = 0; k < sides; k++) { const a = k, b = (k + 1) % sides; index.push(a, b, foot) }
  // Normals from the faces round each point, so the hull is lit as a solid.
  const N = faceNormals(Pp, index), Nn = []; for (let i = 0; i < N.length; i += 3) Nn.push(...unit(N[i], N[i + 1], N[i + 2]))
  return meshOf(d, Pp, Nn, ink, glow, skin, bind, index)
}

/** How far a rootless plant can get from where it started, in metres (see wander() in motion.js). 0 for plants with roots. */
export function strays(d) {
  const who = { ...CALM, ...d.genome.genes }; if (!rootless(who)) return 0
  const r = d.body.r, Q = r * (3 + who.roam * 6)
  return who.roll > 0 ? 2 * Q + r : r * (who.roam * 1.4 + who.hover * 0.3) + r * 0.2
}

/**
 * ladder(genome, { details, grown }) -> { levels: [mesh data x 5], height, width, strays, genome }.
 * details: the two grown levels' detail (DETAILS). grown: finished mesh data for those two levels, if you grew them elsewhere
 * (a worker), in the same order.
 */
export function ladder(genome, { details = DETAILS, grown = null } = {}) {
  const [near, mid] = grown ?? details.map(detail => grow(genome, { detail }))
  const levels = [near, mid, simplify(mid, 20), hull(mid, { slices: 4, sides: 6 }), hull(mid, { slices: 2, sides: 4, foot: strays(near) > 0 })]
  const width = Math.max(near.max[0] - near.min[0], near.max[2] - near.min[2])
  return { levels, height: near.height, width, strays: strays(near), genome: near.genome }
}

/**
 * fieldSpecies(world, options) -> { tall: [{ genome, share, variants }], low: [...] }: the species a field of this world grows,
 * a few tall ones for the canopy and a few low ones beneath, each with its variants (the same genes from another seed grow
 * another individual). A few are common and most are rare. options: seed (11), tall (5), low (3), variants (2), height (2.5:
 * the least a canopy species stands, in metres).
 */
export function fieldSpecies(world, { seed = 11, tall = 5, low = 3, variants = 2, height = 2.5 } = {}) {
  const up = [], down = []
  for (let i = 0; i < 60 && (up.length < tall || down.length < low); i++) {
    const g = speciesOf(world, seed + i * 7919)
    if (g.height >= height && up.length < tall) up.push(g); else if (g.height < height && g.height > 0.25 && down.length < low) down.push(g)
  }
  if (!up.length) up.push(...down.splice(0, Math.max(1, down.length - 1)))
  const pack = list => list.map((genome, i) => ({ genome, share: 0.62 ** i, variants: Array.from({ length: variants }, (_, j) => j ? { ...genome, seed: genome.seed + 104729 * j } : genome) }))
  return { tall: pack(up), low: pack(down) }
}

// ------------------------------------------------ CPU field placement (no three.js)

/** Plants along a block's side. */
export const BLOCK = 16
/** Levels in a ladder, finest first. */
export const LEVELS = 5
/** How far a plant strays from the middle of its cell, as a share of the cell. */
export const STRAY = 0.96
/** Where stands open into clearings: below the first density nothing grows, above the second the stand is full. */
export const OPEN = [0.3, 0.38]
/** Which ladders stand together: smooth noise over a few dozen cells, with some plants mixed in from elsewhere. */
export const STANDS = 40
export const LUMP_X = 73856093, LUMP_Z = 19349663

/** three.js's TSL `hash`, on the CPU. */
export const hashCpu = seed => {
  const e = (Math.imul(seed >>> 0, 747796405) + 2891336453) >>> 0
  const t = Math.imul(((e >>> ((e >>> 28) + 4)) ^ e) >>> 0, 277803737) >>> 0
  return (((t >>> 22) ^ t) >>> 0) / 2 ** 32
}
/** Smooth noise on the whole-number grid of cells, `size` cells a side per lump, so it is exact anywhere in the field. */
export const lumpyCpu = (cx, cz, size, seed) => {
  const gx = Math.floor(cx / size), gz = Math.floor(cz / size), ease = f => f * f * (3 - 2 * f)
  const sx = ease(((cx % size) + 0.5) / size), sz = ease(((cz % size) + 0.5) / size), lerp = (a, b, t) => a + (b - a) * t
  const at = (dx, dz) => hashCpu(((Math.imul(gx + dx, LUMP_X) ^ Math.imul(gz + dz, LUMP_Z)) + seed) >>> 0)
  return lerp(lerp(at(0, 0), at(1, 0), sx), lerp(at(0, 1), at(1, 1), sx), sz)
}
const smoothCpu = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** How thickly plants stand in a cell by default: 0 a clearing, 1 a full stand. */
export const standCpu = (cx, cz) => smoothCpu(OPEN[0], OPEN[1], lumpyCpu(cx, cz, 64, 11) * 0.65 + lumpyCpu(cx, cz, 16, 23) * 0.35)
const pickCpu = (cx, cz, id, seed) => lumpyCpu(cx, cz, STANDS, seed + 71) * 0.75 + hashCpu((id ^ 0x5bd1e995) >>> 0) * 0.25

/** CPU-side layout of a field, matching the shaders in src/three/field.js without importing three.js. */
export function fieldLayout({ species, cells = [4096, 4096], spacing = 6, centre = [0, 0], coverCpu = standCpu, seed = 1 } = {}) {
  const [W, D] = cells, ladders = species.flatMap(s => s.ladders), shareOf = species.flatMap(s => s.ladders.map(() => s.share / s.ladders.length)), total = shareOf.reduce((a, b) => a + b, 0)
  if (W % BLOCK || D % BLOCK) throw new Error('A field is a whole number of 16 x 16 blocks.')
  if (ladders.length * LEVELS > 255) throw new Error('Too many ladders for one field.')
  const salt = Math.imul(seed, 2654435761) >>> 0
  // Species stand together: thresholds on the pick value (pickCpu) that give each ladder its share, found from a sample.
  const sample = Float64Array.from({ length: 1 << 15 }, (_, i) => { const cx = Math.floor(hashCpu(i * 2 + salt) * W), cz = Math.floor(hashCpu(i * 2 + 1 + salt) * D); return pickCpu(cx, cz, (Math.imul(cz, W) + cx + salt) >>> 0, seed) }).sort()
  let run = 0; const upper = shareOf.map(s => { run += s / total; return run >= 0.99999 ? 2 : sample[Math.min(sample.length - 1, Math.floor(run * sample.length))] })
  const corner = [centre[0] - W * spacing / 2, centre[1] - D * spacing / 2]
  const plantAt = (cx, cz) => {
    const id = (Math.imul(cz, W) + cx) >>> 0, key = (id + salt) >>> 0, r = k => hashCpu((Math.imul(key, 6) + k) >>> 0), growth = coverCpu(cx, cz)
    const pick = lumpyCpu(cx, cz, STANDS, seed + 71) * 0.75 + hashCpu((key ^ 0x5bd1e995) >>> 0) * 0.25; let ladder = 0; for (let i = 0; i + 1 < ladders.length; i++) if (pick > upper[i]) ladder++
    const scale = (0.8 + 0.4 * r(3)) * (0.62 + 0.38 * growth) * (0.88 + 0.22 * lumpyCpu(cx, cz, 32, 37))
    return { x: corner[0] + cx * spacing + (r(0) - 0.5) * spacing * STRAY, z: corner[1] + cz * spacing + (r(1) - 0.5) * spacing * STRAY, ladder, height: ladders[ladder].height * scale, grows: hashCpu((key ^ 0x9e3779b9) >>> 0) < growth }
  }
  const cellAt = (x, z) => [Math.floor((x - corner[0]) / spacing + 0.5), Math.floor((z - corner[1]) / spacing + 0.5)]
  return { W, D, ladders, shareOf, total, salt, upper, corner, plantAt, cellAt }
}
