// Brain domes: domes, pillars, cairns and lobed boulders carved by a labyrinth of ridges. The labyrinth is the zero set of a
// sum of plane waves of one wavelength in random directions, warped a little, which gives even-width meanders anywhere
// on any body without unwrapping it. Valleys glow. Some are lanterns: a hollow shell cut through along its valleys.
import { add, clamp, mad, mix, mul, norm, smooth, TAU } from '../core/math.js'
import { turned } from '../core/shapes.js'
import { PointGrid } from '../core/implicit.js'
import { cells, noise } from '../core/noise.js'
import { blend } from '../core/color.js'
import { FORMS } from '../core/skeleton.js'
import { STEMS } from './stems.js'
import { COVERS } from './covers.js'
import { ORGANS } from './organs.js'
import { fieldAt, melt, onSurface, segField, skeletonSegs } from './reef-kit.js'
import { dist } from '../core/math.js'

/** Skin of capsules, ends included, above the sand. */
const capsArea = sk => sk.limbs.reduce((s, l) => { let a = 0, top = -1e9, r = 0; for (let i = 0; i < l.nodes.length; i++) { const q = l.nodes[i]; top = Math.max(top, q.p[1] + q.r); r = Math.max(r, q.r); if (i) a += Math.PI * (q.r + l.nodes[i - 1].r) * dist(q.p, l.nodes[i - 1].p) } return s + (a + 4 * Math.PI * r * r) * clamp(top / (2 * r), 0.2, 1) }, 0)

/** A skeleton of blobs and posts: each body is a limb of nodes [p, r]. Rigid, so it barely sways. */
function blobs(rng, list, H) {
  let L = 1e-3; for (const b of list) L = Math.max(L, b[b.length - 1][0][1] + b[b.length - 1][1])
  const limbs = list.map((b, i) => ({ depth: i ? 1 : 0, nodes: b.map(([p, r], j) => ({ p, r, len: p[1] + r, t: clamp((p[1] + r) / L), flex: clamp((p[1] + r) / L) * 0.05, phase: rng.next(), u: j / Math.max(1, b.length - 1), tip: 0 })) }))
  for (const l of limbs) if (l.nodes.length === 1) l.nodes.push({ ...l.nodes[0], p: add(l.nodes[0].p, [0, 1e-4, 0]), u: 1 })
  return { limbs, tips: [], height: H, length: L, blend: 0.8 }
}

/** One wide dome, a sphere sunk into the sand; broader ones melt a ring of smaller spheres round it. */
FORMS.brainDome = (rng, g) => {
  const H = g.height, R = H * mix(1, 1.6, g.spread), list = [[[[0, H - R, 0], R]]], n = R > H * 1.25 ? rng.int(3, 6) : 0
  for (let i = 0; i < n; i++) { const a = i / n * TAU + rng.range(-0.3, 0.3), q = R * rng.range(0.55, 0.75); list.push([[[Math.cos(a) * R * 0.45, H * 0.55 - q, Math.sin(a) * R * 0.45], q]]) }
  return blobs(rng, list, H)
}
/** A stand of round-topped pillars on a low shared foot. */
FORMS.brainPillars = (rng, g) => {
  const H = g.height, n = clamp(Math.round(g.arms * 1.3), 3, 12), r = H * mix(0.07, 0.13, g.girth), list = [[[[0, -r * 1.5, 0], r * 3.2]]], a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.5) / n), a = a0 + i * 2.39996, x = Math.cos(a) * q * r * 2.2 * Math.sqrt(n), z = Math.sin(a) * q * r * 2.2 * Math.sqrt(n), h = H * rng.range(0.45, 1) * (1.1 - q * 0.4) - r, w = r * rng.range(0.75, 1.15), lean = rng.range(-0.08, 0.08)
    const l = [[[x, 0, z], w * 1.25], [[x + lean * h, h * 0.5, z + lean * h * 0.6], w], [[x + lean * h * 1.6, h, z + lean * h], w * rng.range(0.9, 1.1)]]; l.post = true; list.push(l)
  }
  const sk = blobs(rng, list, H); sk.limbs.forEach((l, i) => (l.post = !!list[i].post)); sk.tips = sk.limbs.filter(l => l.post).map(l => { const e = l.nodes[l.nodes.length - 1]; return { limb: l, node: e, p: add(e.p, [0, e.r, 0]), dir: [0, 1, 0], r: e.r, depth: 1, t: e.t, flex: e.flex, phase: e.phase } })
  sk.blend = 0.6; return sk
}
/** A cairn of flattened cushions stacked off-centre, each a ring melted round a core, smaller as they go up. */
FORMS.brainStack = (rng, g) => {
  const H = g.height, n = rng.int(3, 5), list = [], k = rng.range(0.7, 0.88); let r = H / ((1 - k ** n) / (1 - k) * 1.05), c = r * 0.45, x = 0, z = 0
  for (let i = 0; i < n; i++) {
    const w = r * mix(1.3, 1.7, g.spread), m = 9, ring = [], ph = rng.range(0, TAU)
    for (let j = 0; j <= m; j++) { const a = ph + j / m * TAU, e = 1 + 0.15 * Math.sin(a * 3 + i); ring.push([[x + Math.cos(a) * w * 0.55 * e, c, z + Math.sin(a) * w * 0.55 * e], r * 0.5]) }
    list.push([[[x, c, z], r * 0.62]], ring)
    const r2 = r * k * rng.range(0.92, 1.08); c += r * 0.48 + r2 * 0.46; x += rng.range(-0.3, 0.3) * w; z += rng.range(-0.3, 0.3) * w; r = r2
  }
  const sk = blobs(rng, list, H); sk.blend = 0.5; return sk
}
/** A knobbed boulder: lumps of many sizes grown into one. */
FORMS.brainLobes = (rng, g) => {
  const H = g.height, n = rng.int(3, 7), list = [[[[0, H * 0.45, 0], H * 0.55]]], a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.35, 0.35), r = H * rng.range(0.24, 0.42), d = H * 0.55 + r * rng.range(0.25, 0.6) * mix(0.8, 1.4, g.spread); list.push([[[Math.cos(a) * d, clamp(r * rng.range(0.4, 1.3), r * 0.3, H - r), Math.sin(a) * d], r]]) }
  const sk = blobs(rng, list, H); sk.blend = 0.32; return sk
}

/** The pattern of one plant. */
const habit = ctx => ctx.once('meander', q => {
  const pattern = q.weighted({ maze: 5, stars: 2, grooves: 2 }), nw = 9, W = []
  for (let i = 0; i < nw; i++) { let d = q.dir(); if (pattern === 'grooves') d = norm([d[0], d[1] * 0.15, d[2]]); W.push([...d, q.range(0, TAU)]) }
  return { pattern, W, warp: q.range(0.15, 0.6), bias: q.range(-0.25, 0.25), lantern: q.chance(0.3), tent: q.chance(0.6), sharp: q.range(0.25, 0.5), o: q.range(0, 99) }
})

/**
 * Flesh carved by the labyrinth. ridge(p) runs -1 in a valley to 1 on a ridge; the body is pushed out along ridges and in
 * along valleys. Valley floors take the second hue and glow; ridge crests go pale. Lanterns are hollow and open along valleys.
 */
STEMS.meander = (ctx, m, sk) => {
  const { pal, rng } = ctx, H = ctx.height, o = habit(ctx), segs = skeletonSegs(sk), lantern = o.lantern && sk.limbs.every(l => !l.post)
  let base = segField(segs, { blend: sk.blend ?? 0.8 })
  // Skin to budget for: the smaller of the capsules and their box, more for ridges, more again for a lantern's inner walls.
  const wx = base.max[0] - base.min[0], wz = base.max[2] - base.min[2], wy = base.max[1], box = (wx * wz * 0.8 + (wx + wz) * wy * 1.6) * 0.8, area = Math.min(capsArea(sk) * 0.8, box) * (lantern ? 2.6 : 1.5)
  const cell = Math.max(Math.sqrt(area / (38000 * ctx.detail ** 1.2)), H / 300), lam = cell * (ctx.detail > 0.4 ? 5.8 : 5), k = TAU / lam, A = lam * 0.2, shell = lam * 0.45
  base = segField(segs, { blend: sk.blend ?? 0.8, deep: A * 2.5 + cell * 3 + (lantern ? shell * 3 : 0) })
  const ridge = (x, y, z) => {
    const n = noise(x / lam * 0.3 + o.o, y / lam * 0.3, z / lam * 0.3) * o.warp * 6 // one slow warp of phase bends the meanders
    if (o.pattern === 'stars') { const [f1, f2] = cells(x / lam * 0.85 + n * 0.1, y / lam * 0.85, z / lam * 0.85); return 1 - 2 * smooth(0.03, 0.32, f2 - f1) } // shared walls high, each cup sinking to a pit
    let s = 0; for (const v of o.W) s += Math.cos((v[0] * x + v[1] * y + v[2] * z) * k + v[3] + n)
    s = s / 2.1 + o.bias; return s / (Math.abs(s) + o.sharp)
  }
  // A lantern's slits are bridged here and there, or valleys that run all the way round would cut the shell into loose rings
  // and islands; cords tie each lobe's core to the first, so no core hangs loose inside its shell.
  const cords = lantern ? sk.limbs.slice(1).map(l => [l.nodes[0].p, sk.limbs[0].nodes[0].p]) : [], cord = (x, y, z) => cords.reduce((d, [a, b]) => { const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], u = clamp(((x - a[0]) * e[0] + (y - a[1]) * e[1] + (z - a[2]) * e[2]) / ((e[0] * e[0] + e[1] * e[1] + e[2] * e[2]) || 1e-12)); return Math.min(d, Math.hypot(x - a[0] - e[0] * u, y - a[1] - e[1] * u, z - a[2] - e[2] * u) - shell) }, 1e9)
  const bridge = (x, y, z) => smooth(0.25, 0.5, noise(x / lam * 0.55 + o.o + 17, y / lam * 0.55, z / lam * 0.55)) * 0.9
  const carve = body => (x, y, z) => {
    const d0 = body(x, y, z); if (d0 > A * 2.5 + cell * 2 || d0 < -A * 2.5 - cell * 2 - (lantern ? shell * 3 : 0)) return lantern && d0 < 0 ? d0 + shell * 2.6 : d0
    const r = ridge(x, y, z); let d = d0 - A * r
    if (lantern) { d = Math.max(d, -(d0 + shell)); if (r < -0.62) d = Math.max(d, -(r + 0.62 + bridge(x, y, z)) * lam * 0.6); d = Math.min(d, d0 + shell * 2.6, cord(x, y, z)) } // a slit only opens on a valley floor // shell, bridged slits, core and cords
    return y < 0 ? Math.max(d, -y) : d
  }
  const tufts = []
  sk.surface = { gather: (x, y, z, R) => base.gather(x, y, z, R + A * 1.2), body: l => carve(base.body(l)), cell, minR: cell * 1.25 } // ridges stand out A past the capsules // the crowns find the carved skin with it
  melt(m.at(), {
    min: base.min.map(v => v - A * 2), max: base.max.map(v => v + A * 2), cell, near: (x, y, z, R) => { const f = base.near(x, y, z, R + A * 3); return f ? carve(f) : null },
    write(x, y, z, nx, ny, nz) {
      // Rigid: sway and age follow height alone, so no nearest-limb search per vertex.
      const p = [x, y, z], t = clamp(y / H), flex = t * 0.05, phase = 0.3, core = lantern && base.body(base.gather(x, y, z, shell * 3))(x, y, z) < -shell * 1.8
      if (core) { m.skin(0.9, 0.6).bind(flex, phase).flex(0).ink(blend(pal.throat, pal.glow, 0.5), 0.8).glow(pal.glow, 0.7 * ctx.lit); return }
      const r = ridge(x, y, z), valley = smooth(0.1, -0.75, r), crest = smooth(0.4, 0.95, r), h = clamp(y / H)
      let c = blend(pal.stemAt(0.35 + 0.5 * h), pal.rim, crest * 0.55); c = blend(c, pal.discAt(0.25 + 0.5 * h), valley * 0.85)
      m.skin(0.45, 0.5).bind(flex, phase).flex(0).ink(ctx.mark(c, p, t), ctx.ground(p) * (1 - valley * 0.35)).glow(pal.glow, smooth(0.6, 1, valley) * 0.4 * ctx.lit)
      if (o.tent && valley > 0.85 && y > H * 0.03 && rng.chance(0.045 * ctx.detail)) tufts.push([p, [nx, ny, nz], flex, phase])
    },
  })
  // Feeding tentacles out of the valley floors, short and soft, lit at the tips. A tuft is one animal: one pivot and one rhythm,
  // so its three arms move together. Tufts keep clear of each other, and an arm that would rest on the maze is left off.
  const crowns = sk.tips.map(t => [mad(t.p, t.dir, -t.r), t.r * 1.45 + H * 0.008]) // where the pillar crowns will sit
  const L = lam * 0.5, M = H * 0.008, taken = new PointGrid(L * 0.5), skin = (x, y, z) => { const l = base.gather(x, y, z, L * 0.3 + A * 1.2); return l.length ? carve(base.body(l))(x, y, z) : L * 0.3 }
  for (const [p, n, flex, phase] of tufts.slice(0, ctx.count(900))) {
    const q = rng.next(), clear = c => !taken.near(c[0], c[1], c[2], L * 0.15 + M).length && crowns.every(([o, r]) => dist(c, o) > r)
    const arms = [0, 1, 2].map(() => norm(add(n, mul(rng.dir(), 0.45)))).filter(d => [0.25, 0.5, 0.75, 1].every(k => { const c = mad(p, d, L * k); return (k < 0.5 || skin(...c) > L * 0.08 + M) && clear(c) }))
    if (!arms.length) continue
    for (const d of arms) for (const k of [0.25, 0.5, 0.75, 1]) taken.add(mad(p, d, L * k), 0)
    m.bind(flex, phase).at().root(p, n, true); m.held = true
    for (const d of arms) turned(m, mad(p, n, -L * 0.1), d, L * 0.07, [[1, 0], [0.75, 6], [0.9, 12], [0, 14]], { sides: ctx.sides(4), paint: v => m.flex(L * 0.6, v, q).ink(pal.threadAt(v), 0.6 + 0.4 * v).glow(pal.glow2, v > 0.8 ? 0.7 * ctx.lit : 0) })
    m.at()
  }
  m.at()
}

/** Pillar crowns: a ring of stubby lit polyps round each rounded top. */
ORGANS.pillarCrown = (ctx, m, f, R, tip) => {
  const { pal, rng } = ctx, r = tip?.r ?? R, n = ctx.count(Math.round(clamp(r / ctx.height * 900, 20, 120)))
  m.skin(0.65, 0.5)
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, b = Math.acos(1 - (i + 0.5) / n * 0.9), d = norm(add(mul(f.y, Math.cos(b)), add(mul(f.x, Math.sin(b) * Math.cos(a)), mul(f.z, Math.sin(b) * Math.sin(a))))), k = r * 0.09 * rng.range(0.8, 1.2), ph = rng.next()
    let at = mad(mad(f.o, f.y, -r), d, r * 0.98); if (at[1] + d[1] * k * 3.3 < k) continue // not into the sand
    if (tip?.surface) { // on the carved skin, and not lying on a ridge it would slide on
      const hit = onSurface(tip.surface, at, k * 2); if (!hit) continue; at = mad(hit.p, hit.n, -k * 0.4)
      if (fieldAt(tip.surface, mad(at, d, k * 3.3), k + ctx.height * 0.01) < k * 0.6 + ctx.height * 0.008) continue
    }
    turned(m, at, d, k, [[0.7, 0], [0.8, 1.2], [1, 2.2], [0.6, 3], [0, 3.3]], { sides: ctx.sides(5), paint: v => m.flex(k * 2, v, ph).ink(blend(pal.rim, pal.tip, v), 0.6 + 0.4 * v).glow(pal.glow2, v > 0.7 ? 0.55 * ctx.lit : 0) })
  }
  m.flex(0)
}
