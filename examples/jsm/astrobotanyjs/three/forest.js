// Forests: a world's species spread over the ground the way vegetation grows, and cheap to draw, because each individual plant
// is one instanced field however many copies of it stand about.
// Big plants go down first and keep apart; smaller ones come in clumps, often in the part-shade under a big one but off its trunk;
// and patches stay bare, so the ground reads as thickets and clearings rather than an even carpet. A few species are common, most are rare.
import * as THREE from 'three/webgpu'
import { Rng } from '../core/rng.js'
import { fbm } from '../core/noise.js'
import { grow, PLANETS, speciesOf, worldOf } from '../index.js' // the index, so the families are registered
import { createField } from './plant.js'

const TAU = Math.PI * 2
// Per layer (0 tall, 1 middle, 2 low): share of the ground their crowns cover, how close two of a layer may stand in sums of radii, and clump size.
const COVER = [0.45, 0.3, 0.5], APART = [0.85, 0.7, 0.6], CLUMP = [1, 4, 9]

/** Which layer a plant belongs to: 0 tall (3 m and up), 1 middle, 2 low (under 0.8 m). Among small plants only, the tallest of them stand in for trees. */
export const layerOf = (height, tallest) => height >= Math.min(3, tallest * 0.5) ? 0 : height >= Math.min(0.8, tallest * 0.2) ? 1 : 2

/**
 * layoutWorld(kinds, area, options) -> [{ kind, x, z }]: where plants stand, no three.js needed.
 * kinds: [{ radius, height, share, triangles }] crown radius and height in metres, share how common it is, triangles in one copy.
 * area as for plantWorld. options: seed (1), density (1), gaps (0.3: share of the ground left bare), most (3000 plants at most),
 * triangles (2e6 in all at most: low plants are thinned first, then middle, then tall).
 */
export function layoutWorld(kinds, area = 40, { seed = 1, density = 1, gaps = 0.3, most = 3000, triangles = 2e6 } = {}) {
  const r = new Rng('layout:' + seed), box = typeof area === 'number' ? { width: area } : area, cx = box.x ?? 0, cz = box.z ?? 0, round = box.radius != null
  const W = round ? box.radius * 2 : box.width, D = round ? W : box.depth ?? box.width, size = round ? Math.PI * box.radius ** 2 : W * D
  const inside = (x, z) => round ? (x - cx) ** 2 + (z - cz) ** 2 <= box.radius ** 2 : Math.abs(x - cx) <= W / 2 && Math.abs(z - cz) <= D / 2
  const anywhere = () => { for (let i = 0; i < 64; i++) { const x = cx + r.range(-W / 2, W / 2), z = cz + r.range(-D / 2, D / 2); if (inside(x, z)) return [x, z] } return [cx, cz] }
  const tallest = Math.max(...kinds.map(k => k.height)), big = Math.max(...kinds.map(k => k.radius)), layer = kinds.map(k => layerOf(k.height, tallest))
  // Fertile ground: smooth noise, cut at the share that stays bare, in patches some five big crowns across.
  const s = Math.max(3, big * 5), o = r.range(0, 99), rich = (x, z) => fbm(x / s + o, 0.37, z / s - o, 3)
  const probe = Array.from({ length: 400 }, () => rich(...anywhere())).sort((a, b) => a - b), cut = gaps > 0 ? probe[Math.min(399, Math.floor(gaps * 400))] : -Infinity
  // How many of each: the layer's cover shared out by how common each kind is, then all cut back together if there are too many.
  const sum = [0, 0, 0]; kinds.forEach((k, i) => sum[layer[i]] += k.share)
  const want = kinds.map((k, i) => COVER[layer[i]] * density * size * (1 - gaps * 0.5) * k.share / sum[layer[i]] / (Math.PI * Math.max(0.01, k.radius) ** 2)), total = want.reduce((a, b) => a + b, 0)
  const count = want.map(n => n * Math.min(1, most / Math.max(1, total)))
  const spend = (only = -1) => count.reduce((a, n, i) => a + (only < 0 || layer[i] === only ? n * (kinds[i].triangles ?? 0) : 0), 0)
  for (const L of [2, 1, 0]) { const cost = spend(), mine = spend(L); if (cost > triangles && mine > 0) { const f = Math.max(0.15, 1 - (cost - triangles) / mine); count.forEach((n, i) => { if (layer[i] === L) count[i] = n * f }) } }
  const all = Math.min(1, triangles / Math.max(1, spend())); count.forEach((n, i) => { count[i] = Math.round(n * all) })
  // Who stands where, in a grid of cells as wide as the biggest crown.
  const cell = Math.max(0.05, big * 2), grid = new Map(), key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`, out = []
  const near = (x, z, reach, f) => { const n = Math.ceil(reach / cell), i0 = Math.floor(x / cell), j0 = Math.floor(z / cell); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const p of grid.get(`${i0 + i},${j0 + j}`) ?? []) if (f(p) === false) return false; return true }
  const fits = (x, z, k) => { const rk = kinds[k].radius, L = layer[k]; return inside(x, z) && rich(x, z) >= cut && near(x, z, rk + big, p => { const d = Math.hypot(p.x - x, p.z - z), q = kinds[p.kind].radius, M = layer[p.kind]; return M === L ? d >= (rk + q) * APART[L] : M < L ? d >= q * 0.3 + rk * 0.5 : d >= rk * 0.3 + q * 0.5 }) }
  const put = (x, z, kind) => { const p = { kind, x, z }; out.push(p); const c = key(x, z); (grid.get(c) ?? grid.set(c, []).get(c)).push(p) }
  // Tall plants first, biggest first; then middle and low plants in clumps, many of them round the foot of a tall one.
  const order = kinds.map((k, i) => i).sort((a, b) => layer[a] - layer[b] || kinds[b].radius - kinds[a].radius)
  for (const k of order) {
    const L = layer[k], rk = kinds[k].radius, over = L ? out.filter(p => layer[p.kind] === 0) : []; let placed = 0, tries = 0
    while (placed < count[k] && tries++ < count[k] * 12 + 20) {
      let [x, z] = anywhere()
      if (L > 0 && over.length && r.chance(0.6)) { const t = r.pick(over), q = kinds[t.kind].radius, a = r.range(0, TAU), d = q * r.range(0.4, 1.05) + rk; x = t.x + Math.cos(a) * d; z = t.z + Math.sin(a) * d }
      const n = L ? Math.max(1, Math.round(CLUMP[L] * r.range(0.5, 1.5))) : 1
      for (let c = 0; c < n && placed < count[k]; c++) { const px = c ? x + r.gauss() * rk * (L + 1.5) : x, pz = c ? z + r.gauss() * rk * (L + 1.5) : z; if (fits(px, pz, k)) { put(px, pz, k); placed++ } }
    }
  }
  return out
}

/**
 * plantWorld(planet, area, options) -> THREE.Group of instanced fields, one per individual, every copy turned and sized a little differently.
 * planet: a name from PLANETS, a planet, or worldOf(planet). area: the side of a square in metres, { width, depth }, or { radius },
 * round the origin unless it has x and z.
 * options: seed (1), species (8), individuals (3 per species, each grown from its own seed), density (1), gaps (0.3), detail (0.2),
 * vary (0.12: spread of sizes), tint (0.06: spread of shades, through three's instance colour), ground ((x, z) => 0: height of the ground),
 * most (3000 copies), triangles (2e6 in all). It grows species x individuals plants at once, which takes a second or two: do it while loading.
 * group.userData: { planet, species: [{ genome, layer, individuals, copies }], copies }.
 */
export function plantWorld(planet, area = 40, { seed = 1, species = 8, individuals = 3, density = 1, gaps = 0.3, detail = 0.2, vary = 0.12, tint = 0.06, ground = () => 0, most = 3000, triangles = 2e6 } = {}) {
  const w = typeof planet === 'string' ? worldOf(PLANETS[planet] ?? (() => { throw new Error(`Unknown planet "${planet}". Known: ${Object.keys(PLANETS).join(', ')}`) })()) : planet.palettes ? planet : worldOf(planet)
  const r = new Rng('forest:' + seed), rank = Array.from({ length: species }, (_, i) => i)
  for (let i = species - 1; i > 0; i--) { const j = r.int(0, i); [rank[i], rank[j]] = [rank[j], rank[i]] }
  // Each species several times over: the same genes from a different seed grows a different individual of it.
  const kinds = Array.from({ length: species }, (_, i) => {
    const g = speciesOf(w, r.int(1, 999999)), ds = Array.from({ length: Math.max(1, individuals) }, (_, j) => grow(j ? { ...g, seed: g.seed + 7919 * j } : g, { detail }))
    const radius = ds.reduce((s, d) => s + Math.max(0.05, Math.max(d.max[0] - d.min[0], d.max[2] - d.min[2]) * 0.45), 0) / ds.length
    return { genome: g, ds, radius, height: ds.reduce((s, d) => s + d.height, 0) / ds.length, share: 0.62 ** rank[i], triangles: ds.reduce((s, d) => s + d.triangles, 0) / ds.length }
  })
  const spots = layoutWorld(kinds, area, { seed, density, gaps, most, triangles }), tallest = Math.max(...kinds.map(k => k.height))
  const group = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color()
  const copies = kinds.map(k => k.ds.map(() => []))
  for (const p of spots) { const k = p.kind, j = r.int(0, kinds[k].ds.length - 1), s = Math.min(1 + vary * 2, Math.max(1 - vary * 2, 1 + r.gauss() * vary)); copies[k][j].push({ m: m.compose(new THREE.Vector3(p.x, ground(p.x, p.z), p.z), q.setFromAxisAngle(up, r.range(0, TAU)), new THREE.Vector3(s, s, s)).clone(), shade: r.gauss(), warm: r.gauss() }) }
  kinds.forEach((k, i) => k.ds.forEach((d, j) => {
    const list = copies[i][j]; if (!list.length) return
    const field = createField(d, list.map(x => x.m)); field.name = `${d.genome.name.common} ${j + 1}`
    if (tint > 0) { list.forEach((x, n) => { const v = 1 + x.shade * tint, h = x.warm * tint * 0.4; field.setColorAt(n, c.setRGB(v * (1 + h), v, v * (1 - h))) }); field.instanceColor.needsUpdate = true }
    group.add(field)
  }))
  group.name = 'forest'
  group.userData = { planet: w.planet, species: kinds.map((k, i) => ({ genome: k.genome, layer: layerOf(k.height, tallest), individuals: k.ds.length, copies: copies[i].reduce((s, l) => s + l.length, 0) })), copies: spots.length }
  return group
}
