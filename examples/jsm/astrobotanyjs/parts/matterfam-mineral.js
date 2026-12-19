// Mineral, fire and frost families: Emberspines (lavaspine), Rimewoods, Geodepods.
import { add, clamp, cross, curve, GOLDEN, len, lerp, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { cells, fbm } from '../core/noise.js'
import { frames, surface, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from './stems.js'
import { ride } from './ride.js'
import { cleanPath, crystalPrism, foot, freeDrop, glassTube, groundRoots, limbGap, mixc, outDir, rigid, safeFrame, UP } from './matterfam.js'

// ---------------------------------------------------------------------------
// 7. EMBERSPINES (lavaspine) — black cracked basalt columns, molten core, drips
// ---------------------------------------------------------------------------

/** Volcanic colours anchored to the plant's palette so molten cores burn brightly on any world. */
function magmaPalette(ctx) {
  return ctx.once('magma-col', () => {
    const p = ctx.pal, k = ctx.genome.world ? 0.28 : 0.65
    return {
      crust: mixc(p.base, [0.025, 0.022, 0.026], 0.78),
      ash: mixc(p.stem, [0.08, 0.06, 0.06], 0.72),
      red: mixc(p.glow, [0.98, 0.22, 0.02], k),
      hot: mixc(p.glow2, [1, 0.72, 0.14], k),
    }
  })
}

/** One ribbed, Voronoi-cracked volcanic column built along a skeleton limb, closed cleanly at its crown. */
function magmaColumn(ctx, m, limb, { ribs, cracks, seed, magma, H }) {
  // Fine enough that the fissures are lines, not smudges between vertices.
  const raw = curve(limb.nodes.map(q => [...q.p, q.r, q.flex, q.phase, q.t]), Math.max(16, Math.round((limb.nodes.length - 1) * 6 * ctx.fine)))
  const pts = raw.map(p => p.slice(0, 3)), fs = frames(cleanPath(pts))
  // Add dome closure rings at the tip so the solid column is watertight and cratered.
  const rows = fs.map((f, i) => {
    const q = raw[Math.min(raw.length - 1, i)]
    return { f, r: q[3], flex: q[4], phase: q[5], T: q[6], cap: 0 }
  })
  const last = rows[rows.length - 1]
  for (const [d, k, c] of [[0.45, 0.84, 0.4], [0.82, 0.48, 0.75], [0.95, 0, 1]]) {
    rows.push({ ...last, f: { ...last.f, o: mad(last.f.o, last.f.y, last.r * d) }, r: last.r * k, cap: c })
  }
  const nu = ctx.sides(Math.max(28, ribs * 4)), nv = rows.length - 1, sc = Math.max(H * 0.07, rows[0].r * 1.6), twist = (seed % 2 - 1) * 1.4
  const crackAt = (wp, T, cap) => {
    const [c1, c2] = cells(wp[0] / sc + seed, wp[1] / sc, wp[2] / sc)
    const width = mix(0.03, 0.1, cracks) * (0.6 + 0.6 * T) + cap * 0.12
    return smooth(width, 0.015, c2 - c1)
  }
  const at = (u, v) => {
    const row = rows[Math.round(v * nv)], a = u * TAU
    const flute = 1 + 0.14 * Math.abs(Math.cos(a * ribs / 2 + twist * row.T)) ** 1.7 * (1 - row.cap * 0.7)
    const dir = add(mul(row.f.x, Math.cos(a)), mul(row.f.z, Math.sin(a)))
    const baseP = mad(row.f.o, dir, row.r * flute)
    const cr = crackAt(baseP, row.T, row.cap)
    const rough = 1 - cr * 0.19 + 0.04 * fbm(baseP[0] / sc * 2 + seed, baseP[1] / sc * 2, baseP[2] / sc * 2, 2)
    return { p: mad(row.f.o, dir, row.r * flute * rough), cr, row, a }
  }
  m.at()
  surface(m, nu, nv, (u, v) => at(u, v).p, {
    loop: true,
    paint: (u, v) => {
      const { p, cr, row, a } = at(u, v)
      const hot = clamp(cr ** 1.25 * (0.65 + 0.55 * row.T) + row.cap * 0.65)
      const ridge = Math.abs(Math.cos(a * ribs / 2 + twist * row.T)) ** 3
      const crust = mixc(magma.crust, magma.ash, ridge * 0.45 * (1 - cr))
      const col = mixc(crust, mixc(magma.red, magma.hot, smooth(0.5, 0.95, hot)), smooth(0.2, 0.75, hot))
      m.root(row.f.o, UP, false).bind(row.flex, row.phase).flex(0)
        .skin(0.03 + hot * 0.72, 0.26 + ridge * 0.35 + hot * 0.4, 0.05)
        .ink(col, ctx.ground(p) * (0.65 + 0.35 * ridge) + hot * 0.35)
        .glow(hot > 0.72 ? magma.hot : magma.red, smooth(0.28, 0.95, hot) * 0.96 * ctx.lit)
    },
  })
  return rows
}

/**
 * Lava welling over a crater rim and running down the column like wax down a candle, ending in a fat glowing bead.
 * It lies on the column's skin and every ring takes the pivot and rhythm of the column ring beside it, so it swells and
 * sways with the column and never peels away from it.
 */
function lavaTongue(ctx, m, rows, a, len, w, phase, magma) {
  const n0 = rows.findIndex(r => r.cap > 0), top = n0 < 0 ? rows.length - 1 : n0, pts = [], cen = [], bind = []
  let run = 0
  for (let k = top; k >= 0 && run < len; k--) {
    const r = rows[k], wob = a + 0.25 * Math.sin(k * 0.7 + phase * 9), dir = add(mul(r.f.x, Math.cos(wob)), mul(r.f.z, Math.sin(wob)))
    const p = mad(r.f.o, dir, r.r * (r.cap ? 0.9 : 1.02))
    if (pts.length) run += len3(sub(p, pts[pts.length - 1]))
    pts.push(p); cen.push(r.f.o); bind.push([r.flex, r.phase])
  }
  if (pts.length < 3) return
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + len3(sub(pts[i], pts[i - 1])))
  const at = t => { const d = t * L[L.length - 1]; let i = 0; while (i < L.length - 2 && L[i + 1] < d) i++; return i }
  m.at()
  tube(m, pts, {
    keepRoot: true, sides: ctx.sides(7), cap: 'round',
    radius: t => w * (1 - 0.35 * t + 0.9 * Math.exp(-((t - 0.94) ** 2) * 90)),
    paint: t => {
      const i = at(t), bead = Math.exp(-((t - 0.94) ** 2) * 90), hot = clamp(1 - 0.55 * smooth(0.25, 0.85, t) + bead * 0.6)
      m.root(cen[i], UP, false).bind(bind[i][0], bind[i][1]).flex(0)
        .skin(0.25 + 0.6 * hot, 0.92, 0.08).ink(mixc(magma.red, magma.hot, smooth(0.4, 1, hot)), 0.85 + 0.15 * hot)
        .glow(hot > 0.7 ? magma.hot : magma.red, (0.35 + 0.65 * hot) * ctx.lit)
    },
  })
}
const len3 = v => Math.hypot(v[0], v[1], v[2])

/** A viscous drip hanging from an overhang: a stretched glowing neck, a fat bead, and a smaller bead below it on a thread. */
function lavaDrip(ctx, m, attachP, flex, stemPh, L, r, phase, magma) {
  const N = ctx.k(18, 9), two = L > r * 10
  const pts = Array.from({ length: N + 1 }, (_, i) => [attachP[0], attachP[1] - L * i / N, attachP[2]])
  const bead = t => two ? 1.05 * Math.exp(-((t - 0.68) ** 2) * 120) + 0.7 * Math.exp(-((t - 0.95) ** 2) * 260) : 1.1 * Math.exp(-((t - 0.9) ** 2) * 90)
  m.at().bind(flex, stemPh)
  ride(m, p => {
    const d = clamp((attachP[1] - p[1]) / Math.max(1e-4, L))
    return [L * 0.08 * d, d, phase, attachP]
  }, () => {
    tube(m, pts, {
      keepRoot: true, sides: ctx.sides(7), cap: 'round',
      radius: t => r * (1.25 * (1 - t) ** 2.2 + 0.2 + bead(t)),
      paint: t => {
        const hot = smooth(0.08, 0.7, t)
        m.skin(0.2 + 0.65 * hot, 0.9, 0.08).ink(mixc(magma.crust, mixc(magma.red, magma.hot, hot), smooth(0.05, 0.6, t)), 0.8 + 0.2 * hot)
          .glow(hot > 0.65 ? magma.hot : magma.red, (0.25 + 0.75 * hot) * ctx.lit)
      },
    })
  })
}

export function buildLavaspine(ctx, m) {
  const { rng, g, height: H } = ctx
  const kind = ctx.once('kind', r => r.pick(['candelabra', 'organ', 'spire', 'arch']))
  const magma = magmaPalette(ctx), ribs = ctx.once('ribs', r => r.int(7, 13))
  const r0 = clamp(H * g.girth, H * 0.04, H * 0.12), a0 = rng.range(0, TAU), cracks = clamp(g.cracks ?? 0.65, 0.2, 1)
  const G = new Grower(rng), dripNodes = []

  if (kind === 'candelabra') {
    const trunk = G.limb([0, 0, 0], outDir(a0, 0.08), H * 0.94, { r0: r0 * 1.12, r1: r0 * 0.62, steps: 14, wander: 0.18, flare: 0.75 })
    const na = clamp(Math.round(g.arms ?? 4), 2, 5)
    for (let i = 0; i < na; i++) {
      const f = G.at(trunk, mix(0.28, 0.62, i / Math.max(1, na - 1))), a = a0 + i * GOLDEN + 0.6
      const side = [-Math.sin(a), 0, Math.cos(a)], out = [Math.cos(a), 0, Math.sin(a)]
      const L = H * rng.range(0.36, 0.56)
      const armL = G.limb(f.p, norm(add(mul(out, 1.3), [0, -0.1, 0])), L, { r0: f.r * 0.78, r1: f.r * 0.48, steps: 12, wander: 0.2, bend: [side, 1.48], depth: 1, from: f })
      const mid = armL.nodes[Math.floor(armL.nodes.length * 0.35)]
      dripNodes.push({ node: mid, scale: 0.32 })
    }
  } else if (kind === 'organ') {
    const na = clamp(Math.round((g.arms ?? 4) * 1.35), 3, 7)
    for (let i = 0; i < na; i++) {
      const a = a0 + i * GOLDEN, q = i === 0 ? 0 : Math.sqrt(i / na) * H * mix(0.14, 0.28, g.spread)
      const L = H * (i === 0 ? 0.96 : mix(0.84, 0.42, i / na) * rng.range(0.85, 1.08))
      const tilt = i === 0 ? 0.06 : mix(0.12, 0.36, i / na)
      G.limb([Math.cos(a) * q, 0, Math.sin(a) * q], outDir(a, tilt), L, { r0: r0 * (i === 0 ? 1.15 : rng.range(0.68, 0.95)), r1: r0 * 0.45, steps: 12, wander: 0.2, flare: 0.65 })
    }
  } else if (kind === 'spire') {
    G.limb([0, 0, 0], outDir(a0, 0.12), H * 0.96, { r0: r0 * 1.45, r1: r0 * 0.3, steps: 16, wander: 0.24, flare: 1.1 })
    for (let i = 0, n = rng.int(1, 2); i < n; i++) {
      const a = a0 + i * 2.6 + 1.1, q = r0 * 1.35
      G.limb([Math.cos(a) * q, 0, Math.sin(a) * q], outDir(a, 0.28), H * rng.range(0.45, 0.66), { r0: r0 * 0.82, r1: r0 * 0.26, steps: 10, wander: 0.22, flare: 0.7 })
    }
  } else {
    const na = clamp(Math.round(g.arms ?? 3), 2, 4)
    for (let i = 0; i < na; i++) {
      const a = a0 + i / na * TAU + rng.range(-0.25, 0.25), side = [-Math.sin(a), 0, Math.cos(a)]
      // A lava-tube arch: up, over in a pointed crown, and back down into the ground.
      const span = H * rng.range(0.55, 0.95), h = H * rng.range(0.78, 1), out = [Math.cos(a), 0, Math.sin(a)], o0 = [Math.cos(a) * r0 * 0.9, 0, Math.sin(a) * r0 * 0.9]
      const l = G.limb(o0, UP, span + h, { r0: r0 * 1.1, r1: r0 * 0.7, steps: 22, wander: 0, flare: 0.8, tip: false })
      l.nodes.forEach((q, j) => { const t = j / (l.nodes.length - 1), w = Math.sin(t * TAU * 1.5 + a) * span * 0.06; q.p = add(add(o0, mul(out, span * t)), add(mul(side, w), [0, h * Math.sin(Math.PI * t) ** 0.62 - r0 * 1.6 * t ** 10, 0])) })
      l.dir = norm(sub(l.nodes[l.nodes.length - 1].p, l.nodes[l.nodes.length - 2].p))
      for (const frac of [0.58, 0.78]) {
        const q = l.nodes[Math.min(l.nodes.length - 1, Math.round(frac * (l.nodes.length - 1)))]
        dripNodes.push({ node: q, scale: 0.34 })
      }
    }
  }

  const sk = G.done()
  if (kind !== 'arch') for (const l of sk.limbs) for (const q of l.nodes) if (q.p[1] < H * 0.08 && q.t > 0.2) q.p = [q.p[0], H * 0.08, q.p[2]]
  const rootPts = groundRoots(ctx, m, sk)

  // Build every cracked basalt column over its glowing molten core.
  const cols = sk.limbs.map((l, li) => magmaColumn(ctx, m, l, { ribs, cracks, seed: li * 7.3 + a0, magma, H }))

  // Jagged black-obsidian spines along the column ridges, tipped with heat, rooted well inside the crust and clear of
  // every other column, since each beats about its own root.
  const nSpines = ctx.count(clamp(Math.round((g.spines ?? 26) * 3.2), 28, 125))
  const spineProf = [[0, -0.6], [0.72, 0], [0.56, 1.3], [0.34, 2.7], [0.14, 3.8], [0, 4.5]]
  for (let i = 0; i < nSpines; i++) {
    const l = sk.limbs[i % sk.limbs.length], t = mix(0.14, 0.96, rng.next()), q = G.at(l, t)
    const qFlex = clamp(q.len / Math.max(1e-4, sk.length))
    const a = Math.round(rng.range(0, ribs)) / ribs * TAU + rng.range(-0.12, 0.12)
    const x = perp(q.dir), out = add(mul(x, Math.cos(a)), mul(cross(q.dir, x), Math.sin(a)))
    const p = mad(q.p, out, q.r * 0.72), dir = norm(add(mul(out, 0.92), add(mul(q.dir, 0.38), [0, 0.2, 0])))
    const sz = q.r * rng.range(0.16, 0.3) * (1.2 - t * 0.35)
    if (limbGap(mad(p, dir, sz * 4.6), sk.limbs.filter(o => o !== l)) < H * 0.015 || rootPts.some(o => len(sub(o, p)) < q.r + sz * 4.6 + H * 0.02) || dripNodes.some(d => len(sub(d.node.p, p)) < d.node.r * 2.5 + sz * 4.6)) continue
    m.at().bind(qFlex, q.phase)
    turned(m, p, dir, sz, spineProf, {
      sides: 4,
      bend: v => [0, v * v * sz * 0.9, 0],
      paint: v => {
        const hot = smooth(0.62, 1, v) * smooth(0.25, 0.85, t)
        m.flex(0).skin(0.05 + hot * 0.65, 0.92, 0.12)
          .ink(mixc(magma.crust, mixc(magma.red, magma.hot, hot), hot), 0.7 + 0.3 * v)
          .glow(hot > 0.55 ? magma.hot : magma.red, hot * 0.88 * ctx.lit)
      },
    })
  }

  // Lava wells over the rim of every column crown and runs down its side.
  const dripScale = clamp(g.drips ?? 0.85, 0.35, 1.5)
  for (const t of sk.tips) {
    const rows = cols[sk.limbs.indexOf(t.limb)], nd = rng.int(2, 4), a1 = rng.range(0, TAU)
    for (let k = 0; k < nd; k++) lavaTongue(ctx, m, rows, a1 + k / nd * TAU + rng.range(-0.3, 0.3), H * rng.range(0.1, 0.26) * dripScale, t.r * rng.range(0.15, 0.24), k / nd, magma)
  }
  // Under elbows and arches drops hang free, as far as they can without touching a column below.
  dripNodes.forEach(({ node: q, scale }, i) => {
    const at = [q.p[0], q.p[1] - q.r * 0.75, q.p[2]], room = at[1] - H * 0.055, r = clamp(q.r * scale, H * 0.006, H * 0.025)
    if (room < H * 0.07) return
    const pad = y => r * 1.4 + H * 0.014 + y * 0.03
    const L = freeDrop(sk.limbs, at, Math.min(room, H * rng.range(0.1, 0.26) * dripScale), q.r * 0.4, pad, q.r * 1.3)
    if (L > H * 0.06) lavaDrip(ctx, m, at, q.flex, q.phase, L, r, i / Math.max(1, dripNodes.length), magma)
  })
  m.at()
}

// ---------------------------------------------------------------------------
// 8. RIMEWOODS — trees of rime, feathers of ice, icicles below, frozen light
// ---------------------------------------------------------------------------

/** Glacial ice & rime frost palette anchored to the plant's palette. */
function rimePalette(ctx) {
  return ctx.once('rime-col', () => {
    const p = ctx.pal, k = ctx.genome.world ? 0.25 : 0.62
    return {
      deep: mixc(p.base, [0.1, 0.26, 0.42], k),
      ice: mixc(p.discAt(0.55), [0.68, 0.88, 0.98], Math.min(1, k * 1.3)),
      frost: mixc(p.rim, [0.92, 0.97, 1], Math.min(1, k * 1.25)),
      core: mixc(p.glow, [0.48, 0.9, 1], k * 0.55),
      spark: mixc(p.glow2, [0.85, 0.95, 1], k * 0.55),
    }
  })
}

/** One feathery herringbone plume of hoarfrost ice grown along +y of frame f. */
function rimeFeather(ctx, m, f, L, W, flex, stemPh, ph, rime, barbs = 9) {
  // Rigid ice: it never beats, it only swells a little with the tree, from its foot.
  m.at(f, 1).bind(flex, stemPh); m.part = 0
  // Sharp crystalline central ice-quill.
  turned(m, [0, 0, 0], UP, W * 0.09, [[1, 0], [0.75, L / (W * 0.09) * 0.5], [0.35, L / (W * 0.09) * 0.85], [0, L / (W * 0.09)]], {
    sides: 4,
    paint: v => m.flex(L * 0.04, v, ph).skin(0.45, 0.98, 0.65).ink(mixc(rime.ice, rime.frost, 0.4 + 0.6 * v), 0.8 + 0.2 * v).glow(rime.core, smooth(0.55, 1, v) * 0.28 * ctx.lit),
  })
  // Barbed herringbone crystalline feather vanes angled in a crisp V-keel.
  const nv = ctx.k(Math.max(10, barbs * 2), 6)
  surface(m, 4, nv, (u, v) => {
    const x = (u - 0.5) * 2, ax = Math.abs(x)
    const saw = 0.52 + 0.48 * Math.pow((v * barbs) % 1, 0.42)
    const env = Math.sin(Math.PI * Math.min(1, 0.06 + v * 0.94)) ** 0.65 * (1.15 - 0.4 * v)
    const w = W * 0.5 * env * mix(1, saw, smooth(0.2, 0.8, ax))
    return [x * w, v * L - ax * w * 0.35, ax * w * 0.32 + v * v * L * 0.08]
  }, {
    thin: true,
    paint: (u, v) => {
      const ax = Math.abs(u - 0.5) * 2, rib = Math.abs(Math.sin((v * barbs - ax * 0.5) * Math.PI)) ** 8
      const col = mixc(rime.ice, rime.frost, clamp(0.35 + ax * 0.45 + v * 0.35))
      m.flex(L * 0.05, v, ph).skin(0.42, 0.96, 0.72)
        .ink(col, 0.75 + 0.25 * v)
        .glow(ax > 0.7 ? rime.spark : rime.core, clamp((rib * 0.14 + smooth(0.75, 1, v) * 0.28) * (0.4 + 0.6 * ax)) * ctx.lit)
    },
  })
  m.at()
}

/** One ringed translucent icicle hanging straight down from a frozen bough. */
function icicle(ctx, m, p, L, r, flex, stemPh, ph, seed, rime) {
  const nu = ctx.sides(7), nv = ctx.k(9, 4)
  m.at(safeFrame(p, [0, -1, 0]), 1).bind(flex, stemPh); m.part = 0 // rigid ice, hung from its root
  // Frozen light sliver locked inside larger icicles.
  if (r > ctx.height * 0.008) {
    turned(m, [0, L * 0.08, 0], UP, r * 0.28, [[0.8, 0], [0.45, L * 0.45 / (r * 0.28)], [0, L * 0.65 / (r * 0.28)]], {
      sides: 4,
      paint: v => m.flex(0).skin(0.7, 0.9, 0.4).ink(rime.frost).glow(rime.core, (0.75 - 0.35 * v) * ctx.lit),
    })
  }
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, flare = 1 + 0.55 * Math.exp(-v * 14)
    const ring = 1 + 0.14 * Math.sin(v * 24 + seed) * (1 - v) * smooth(0.05, 0.25, v)
    const rad = r * Math.max(0, 1 - v) ** 0.92 * flare * ring * (1 + 0.08 * Math.cos(a * 4))
    return [Math.cos(a) * rad, v * L, Math.sin(a) * rad]
  }, {
    loop: true, glass: true,
    paint: (u, v) => {
      const tip = smooth(0.76, 1, v)
      m.flex(L * 0.015, v, ph).skin(0.68 - tip * 0.18, 1, 0.65)
        .ink(mixc(rime.ice, rime.frost, 0.35 + 0.55 * v), 1)
        .glow(tip > 0.5 ? rime.spark : rime.core, (0.08 + tip * 0.48) * ctx.lit)
    },
  })
  m.at()
}

export function buildRimewood(ctx, m) {
  const { rng, g, height: H } = ctx
  const kind = ctx.once('kind', r => r.pick(['windswept', 'spire', 'crown', 'twin']))
  const rime = rimePalette(ctx), G = new Grower(rng), r0 = clamp(H * g.girth, H * 0.022, H * 0.075)
  const a0 = rng.range(0, TAU), arms = clamp(Math.round(g.arms ?? 7), 4, 12)
  const wind = norm([ctx.drift[0], 0, ctx.drift[2]]), boughs = []

  if (kind === 'windswept') {
    const wa = Math.atan2(wind[2], wind[0]), lean = clamp(g.lean ?? 0.28, 0.12, 0.5)
    const trunk = G.limb([0, 0, 0], outDir(wa, lean), H * 0.82, { r0: r0 * 1.15, r1: r0 * 0.24, steps: 14, wander: 0.24, flare: 1.0 })
    for (let i = 0; i < arms; i++) {
      const t = mix(0.34, 0.96, (i + 0.3) / arms), f = G.at(trunk, t)
      const a = wa + rng.range(-1.35, 1.35), L = H * mix(0.56, 0.22, t) * mix(0.75, 1.15, g.spread)
      const b = G.limb(f.p, outDir(a, 1.18), L, { r0: f.r * 0.62, r1: H * 0.005, steps: 9, wander: 0.22, rise: -0.15, depth: 1, from: f })
      boughs.push(b)
    }
  } else if (kind === 'spire') {
    const trunk = G.limb([0, 0, 0], outDir(a0, g.lean * 0.14), H * 0.95, { r0: r0 * 1.12, r1: r0 * 0.14, steps: 16, wander: 0.14, flare: 1.1 })
    const tiers = rng.int(4, 5)
    for (let t = 0; t < tiers; t++) {
      const v = mix(0.28, 0.88, t / (tiers - 1)), f = G.at(trunk, v), k = Math.max(3, Math.round(arms * mix(0.72, 0.36, t / tiers)))
      for (let i = 0; i < k; i++) {
        const a = a0 + t * 0.85 + i / k * TAU + rng.range(-0.18, 0.18)
        const L = H * mix(0.48, 0.14, t / tiers) * mix(0.75, 1.15, g.spread)
        boughs.push(G.limb(f.p, outDir(a, 1.24), L, { r0: f.r * 0.58, r1: H * 0.005, steps: 8, wander: 0.18, rise: -0.2, depth: 1, from: f }))
      }
    }
  } else if (kind === 'crown') {
    const trunk = G.limb([0, 0, 0], outDir(a0, g.lean * 0.2), H * 0.44, { r0: r0 * 1.15, r1: r0 * 0.72, steps: 11, wander: 0.2, flare: 1.0, tip: false })
    const fork = (from, dir, L, rad, level) => {
      const n = level === 0 ? Math.max(4, Math.round(arms * 0.75)) : 2
      for (let i = 0; i < n; i++) {
        const az = a0 + i / n * TAU + level * 1.3 + rng.range(-0.25, 0.25), tilt = mix(0.45, 0.95, g.spread) * (level ? 0.75 : 1)
        const x = perp(dir), side = add(mul(x, Math.cos(az)), mul(cross(dir, x), Math.sin(az)))
        const d = norm(add(mul(dir, Math.cos(tilt)), mul(side, Math.sin(tilt))))
        const b = G.limb(from.p, d, L * rng.range(0.8, 1.12), { r0: rad * 0.82, r1: rad * (level ? 0.24 : 0.52), steps: 8, wander: 0.24, rise: 0.12, depth: level + 1, from, tip: level >= 1 })
        boughs.push(b)
        if (level < 1) fork(b.nodes[b.nodes.length - 1], b.dir, L * 0.68, rad * 0.52, level + 1)
      }
    }
    fork(trunk.nodes[trunk.nodes.length - 1], trunk.dir, H * 0.42, r0 * 0.72, 0)
  } else {
    for (let k = 0; k < 2; k++) {
      const a = a0 + k * Math.PI + rng.range(-0.35, 0.35), side = [-Math.sin(a), 0, Math.cos(a)]
      const t = G.limb([Math.cos(a) * r0 * 1.1, 0, Math.sin(a) * r0 * 1.1], outDir(a, 0.24), H * (k ? 0.76 : 0.92), { r0: r0 * (k ? 0.85 : 1.05), r1: r0 * 0.22, steps: 14, wander: 0.22, bend: [mul(side, -1), -0.65], flare: 0.9 })
      for (let i = 0, nb = Math.max(3, Math.round(arms * 0.55)); i < nb; i++) {
        const f = G.at(t, mix(0.4, 0.94, i / Math.max(1, nb - 1))), a2 = a + (i % 2 ? 0.9 : -0.9) + rng.range(-0.25, 0.25)
        boughs.push(G.limb(f.p, outDir(a2, 1.12), H * mix(0.42, 0.2, i / nb) * g.spread, { r0: f.r * 0.6, r1: H * 0.005, steps: 8, wander: 0.22, rise: -0.18, depth: 1, from: f }))
      }
    }
  }

  const sk = G.done()
  for (const l of sk.limbs) for (const q of l.nodes) if (q.p[1] < H * 0.14 && q.t > 0.25) q.p = [q.p[0], H * 0.14, q.p[2]]
  groundRoots(ctx, m, sk)

  // Translucent faceted ice limbs with frozen veins of light locked inside.
  for (const l of sk.limbs) {
    const raw = curve(l.nodes.map(q => [...q.p, q.r, q.flex, q.phase, q.t]), Math.max(6, Math.round((l.nodes.length - 1) * 2.5 * ctx.fine)))
    const pts = cleanPath(raw.map(p => p.slice(0, 3))), fs = frames(pts)
    const row = t => raw[Math.min(raw.length - 1, Math.round(clamp(t) * (raw.length - 1)))]
    // 1. Frozen glowing crystal heart trapped inside the ice trunk & main boughs.
    const strands = l.depth ? 1 : 2
    for (let s = 0; s < strands; s++) {
      const ip = fs.map((f, j) => {
        const a = s * Math.PI + f.t * 8 + a0, rad = strands > 1 ? raw[Math.min(raw.length - 1, j)][3] * 0.34 : 0
        return add(f.o, add(mul(f.x, Math.cos(a) * rad), mul(f.z, Math.sin(a) * rad)))
      })
      m.at()
      tube(m, cleanPath(ip), {
        keepRoot: true, sides: ctx.sides(5), cap: 'point',
        radius: t => row(t)[3] * (l.depth ? 0.36 : 0.26) * (0.85 + 0.3 * Math.sin(t * 28 + s * 2)),
        paint: t => {
          const q = row(t)
          m.root([q[0], q[1], q[2]], UP, false).bind(q[4], q[5]).flex(0)
            .skin(0.65, 0.95, 0.55).ink(mixc(rime.ice, rime.frost, 0.5 + 0.4 * q[6]))
            .glow(s ? rime.spark : rime.core, (0.55 + 0.4 * Math.sin(q[6] * 14 + s)) * ctx.lit)
        },
      })
    }
    // 2. Faceted outer glacial ice shell.
    m.at()
    glassTube(m, fs, {
      keepRoot: true, sides: ctx.sides(l.depth ? 6 : 8), cap: 'point',
      radius: t => row(t)[3],
      section: (a, t) => 1 + 0.14 * Math.abs(Math.cos(a * 3 + t * 5)) ** 2,
      paint: (t, a) => {
        const q = row(t), ridge = Math.abs(Math.cos(a * 3 + t * 5)) ** 4
        m.root([q[0], q[1], q[2]], UP, false).bind(q[4], q[5]).flex(0)
          .skin(0.8 - ridge * 0.14, 0.98, 0.62)
          .ink(mixc(rime.deep, mixc(rime.ice, rime.frost, ridge), 0.45 + 0.55 * q[6]), 1)
          .glow(rime.core, ridge * 0.14 * ctx.lit)
      },
    })
  }

  // Feathers of hoarfrost ice crowning every bough (angled into the wind / sky) and every tip.
  const fScale = clamp(g.feathers ?? 1, 0.5, 1.5), iScale = clamp(g.icicles ?? 1, 0.4, 1.5)
  const wantFeathers = ctx.count(92), wantIcicles = ctx.count(88)
  const fSpots = [], iSpots = []
  for (const b of boughs) {
    for (let i = 1; i < b.nodes.length; i++) {
      const q = b.nodes[i], dir = norm(sub(q.p, b.nodes[i - 1].p))
      fSpots.push({ p: q.p, dir, r: q.r, flex: q.flex, ph: q.phase, t: i / (b.nodes.length - 1), limb: b })
      if (q.p[1] > H * 0.16 && Math.abs(dir[1]) < 0.78) iSpots.push({ p: [q.p[0], q.p[1] - q.r * 0.72, q.p[2]], r: q.r, flex: q.flex, ph: q.phase, t: i / (b.nodes.length - 1) })
    }
  }
  // A feather is left off where it would reach into another bough; the rest are kept as obstacles for the icicles.
  const fStep = Math.max(1, Math.floor(fSpots.length / Math.max(1, wantFeathers))), plumes = [], gap = H * 0.012
  for (let i = 0; i < fSpots.length; i += fStep) {
    const s = fSpots[i], per = s.t > 0.82 ? 3 : 2, others = sk.limbs.filter(l => l !== s.limb)
    for (let k = 0; k < per; k++) {
      const sg = k === 0 ? 1 : k === 1 ? -1 : 0, side = perp(s.dir)
      const fDir = norm(add(add(mul(UP, 0.68), mul(wind, kind === 'windswept' ? 0.95 : 0.25)), add(mul(side, sg * 0.55), mul(s.dir, 0.45))))
      const fL = H * mix(0.11, 0.055, s.t * 0.7) * fScale * rng.range(0.75, 1.25)
      const fW = fL * rng.range(0.32, 0.52), base = mad(s.p, UP, s.r * 0.55)
      if ([0.5, 1].some(t => limbGap(mad(base, fDir, fL * t), others) < fW * 0.5 + gap)) continue
      plumes.push({ nodes: [{ p: base, r: fW * 0.5 }, { p: mad(base, fDir, fL), r: fW * 0.3 }] })
      rimeFeather(ctx, m, safeFrame(base, fDir, s.dir), fL, fW, s.flex, s.ph, (i * 0.13 + k * 0.3) % 1, rime, rng.int(7, 11))
    }
  }
  // Crown apex crystal spire on spire form.
  if (kind === 'spire' && sk.tips[0]) {
    const apex = sk.tips[0]
    m.bind(apex.flex, apex.phase)
    crystalPrism(ctx, m, safeFrame(apex.p, UP), r0 * 0.38, H * 0.16, {
      sides: 6, glass: true, soft: 0.62, pearl: 0.78, glowBase: 0.7, glowTip: 0.3, colorA: rime.ice, colorB: rime.frost, seed: a0,
    })
  }
  // Organ-pipe curtains of icicles hanging strictly above ground beneath every bough.
  const iStep = Math.max(1, Math.floor(iSpots.length / Math.max(1, wantIcicles)))
  for (let i = 0; i < iSpots.length; i += iStep) {
    const s = iSpots[i], room = s.p[1] - H * 0.06
    if (room < H * 0.08) continue
    // As long as it can hang without touching a bough or a feather below it.
    const want = Math.min(room, H * mix(0.22, 0.07, s.t * 0.75) * iScale * rng.range(0.55, 1.28)), r0 = clamp(Math.min(s.r * 0.42, want * 0.075), H * 0.0035, H * 0.022)
    const L = freeDrop([...sk.limbs, ...plumes], s.p, want, s.r * 0.3, y => r0 * 1.6 + gap, s.r * 1.3)
    if (L < H * 0.03) continue
    const r = clamp(Math.min(s.r * 0.42, L * 0.075), H * 0.0035, H * 0.022)
    icicle(ctx, m, s.p, L, r, s.flex, s.ph, (i * 0.17) % 1, i * 2.3 + a0, rime)
  }
  m.at()
}

// ---------------------------------------------------------------------------
// 9. GEODEPODS — dull stone pods split open to glowing crystal-lined hollows
// ---------------------------------------------------------------------------

/**
 * One thick-walled split stone geode pod with dull weathered rock outside, agate-banded
 * fracture lip, and a concave hollow packed with gleaming faceted crystal prisms.
 */
function geodePod(ctx, m, center, openDir, R, {
  openAngle = 0.95, thick = 0.24, nCrystals = 26, seed = 0, flex = 0.06, phase = 0, closed = false, abyss = false,
}) {
  const { rng, pal } = ctx, f = safeFrame(center, openDir)
  const stoneDark = mixc([0.1, 0.095, 0.092], pal.base, 0.28)
  const stoneMid = mixc([0.22, 0.21, 0.2], pal.stem, 0.22)
  const nu = ctx.k(80, 24), A = ctx.k(14, 6), B = ctx.k(5, 3), C = ctx.k(10, 5)
  const rockN = (x, y, z) => 0.1 * fbm(x * 2.6 + seed, y * 2.6, z * 2.6, 3) + 0.04 * (1 - cells(x * 4.5 + seed, y * 4.5, z * 4.5)[0])
  // Flatten the bottom gently where a world-space point meets the ground so heavy pods sit naturally without sinking.
  const seat = (x, y, z) => {
    const wy = f.x[1] * x + f.y[1] * y + f.z[1] * z
    return 1 - 0.16 * smooth(-0.45, -1, wy)
  }

  // Stone and crystal do not pulse: the pod is rigid and only sways with whatever it sits on. Its light still beats.
  m.at().bind(flex, phase)
  rigid(m, () => {
    m.at(f, R)
    if (closed) {
      // Unopened rough stone bud with a single faint glowing crack line.
      surface(m, ctx.k(24, 12), ctx.k(16, 8), (u, v) => {
        const a = u * TAU, b = v * Math.PI, dx = Math.cos(a) * Math.sin(b), dy = -Math.cos(b), dz = Math.sin(a) * Math.sin(b)
        const crack = Math.exp(-(((a - Math.PI) * 3.5) ** 2)) * smooth(0.35, 0.9, v)
        const r = (1 + rockN(dx, dy, dz) - crack * 0.07) * (1 + 0.1 * Math.sin(b)) * seat(dx, dy, dz)
        return [dx * r, dy * r * 1.06, dz * r]
      }, {
        loop: true,
        paint: (u, v, p) => {
          const a = u * TAU, crack = Math.exp(-(((a - Math.PI) * 5) ** 2)) * smooth(0.45, 0.92, v)
          const n = fbm(p[0] * 3 + seed, p[1] * 3, p[2] * 3, 2)
          m.flex(0).skin(0.02 + crack * 0.5, 0.1 + crack * 0.7, 0)
            .ink(mixc(mixc(stoneDark, stoneMid, clamp(0.45 + n * 0.6)), pal.disc, crack * 0.8), 0.55 + 0.45 * v)
            .glow(pal.glow, crack * 0.85 * ctx.lit)
        },
      })
      m.at()
      return
    }

    const cracks = Array.from({ length: rng.int(3, 5) }, () => ({ a: rng.range(0, TAU), w: rng.range(0.06, 0.09), end: rng.range(0.15, 0.55) }))
    // Continuous closed solid shell: outer stone wall -> jagged agate rim -> inner crystal hollow.
    const phiRim = a => clamp(Math.PI - openAngle + 0.14 * fbm(Math.cos(a) * 2.4 + seed, Math.sin(a) * 2.4, seed, 3) + 0.055 * Math.sin(a * 5 + seed), 0.72, Math.PI - 0.35)
    const rows = []
    for (let i = 0; i <= A; i++) rows.push({ zone: 0, s: i / A })
    for (let i = 1; i <= B; i++) rows.push({ zone: 1, s: i / B })
    for (let i = 1; i <= C; i++) rows.push({ zone: 2, s: i / C })
    const nv = rows.length - 1
    const ptAt = (u, v) => {
      const a = u * TAU, row = rows[Math.round(v * nv)], pr = phiRim(a)
      const rimX = Math.cos(a) * Math.sin(pr), rimY = -Math.cos(pr), rimZ = Math.sin(a) * Math.sin(pr)
      const roRim = (1 + rockN(rimX, rimY, rimZ)) * seat(rimX, rimY, rimZ)
      let phi, r
      if (row.zone === 0) {
        phi = row.s * pr
        const dx = Math.cos(a) * Math.sin(phi), dy = -Math.cos(phi), dz = Math.sin(a) * Math.sin(phi)
        r = (1 + rockN(dx, dy, dz)) * seat(dx, dy, dz)
      } else if (row.zone === 1) {
        phi = pr + 0.03 * Math.sin(row.s * Math.PI)
        r = mix(roRim, roRim * (1 - thick), row.s)
      } else {
        phi = (1 - row.s) * pr
        const dx = Math.cos(a) * Math.sin(phi), dy = -Math.cos(phi), dz = Math.sin(a) * Math.sin(phi)
        const rFloor = (1 - thick) * (1 + 0.05 * fbm(dx * 5 + seed, dy * 5, dz * 5, 2)) * seat(dx, dy, dz)
        r = mix(roRim * (1 - thick), rFloor, smooth(0, 0.35, row.s))
      }
      return { p: [Math.cos(a) * Math.sin(phi) * r, -Math.cos(phi) * r * 1.05, Math.sin(a) * Math.sin(phi) * r], row }
    }

    surface(m, nu, nv, (u, v) => ptAt(u, v).p, {
      loop: true,
      paint: (u, v) => {
        const { p, row } = ptAt(u, v), n = fbm(p[0] * 3.5 + seed, p[1] * 3.5, p[2] * 3.5, 3)
        if (row.zone === 0) {
          // Dull matte stone, split by a few fractures that run down from the rim and leak the hollow's light.
          const c = mixc(stoneDark, stoneMid, clamp(0.45 + n * 0.7 + row.s * 0.2)), a = u * TAU
          let crack = 0
          for (const ck of cracks) { const d = Math.abs(((a - ck.a + 0.12 * Math.sin(row.s * 9 + ck.a * 3) + Math.PI) % TAU + TAU) % TAU - Math.PI); crack = Math.max(crack, Math.exp(-((d / ck.w) ** 2)) * smooth(ck.end, 1, row.s)) }
          m.flex(0).skin(0.02 + crack * 0.4, 0.1 + crack * 0.5, 0).ink(mixc(c, abyss ? pal.glow2 : pal.disc, crack * 0.85), 0.52 + 0.48 * smooth(-1, 0.4, p[1])).glow(abyss ? pal.glow2 : pal.glow, crack * 0.9 * ctx.lit)
        } else if (row.zone === 1 && abyss) {
          // An accretion rim: hot bands wound round the lip, swirling towards the dark.
          const band = 0.5 + 0.5 * Math.sin(row.s * 4 * Math.PI + u * TAU * 3 + n * 3)
          m.flex(0).skin(0.5, 0.9, 0.4).ink(mixc(pal.glow, pal.glow2, band), 0.9).glow(band > 0.5 ? pal.glow2 : pal.glow, (0.45 + 0.5 * band * row.s) * ctx.lit)
        } else if (row.zone === 1) {
          // Sliced chalcedony/agate mineral banding framing the split rim.
          const band = 0.5 + 0.5 * Math.sin(row.s * 5 * Math.PI + n * 2.5)
          const agate = mixc(mixc(stoneMid, pal.rim, 0.4 + 0.5 * band), pal.discAt(row.s), 0.45 * row.s)
          m.flex(0).skin(0.18, 0.72, 0.3).ink(agate, 0.8 + 0.2 * band).glow(pal.glow, row.s ** 3 * 0.35 * ctx.lit)
        } else if (abyss) {
          // The hollow of a void pod swallows the light: no colour, no shine, no glow.
          m.flex(0).skin(0, 0, 0).ink([0.004, 0.004, 0.006], 0.2).glow()
        } else {
          // Deep crystalline druse floor glowing softly from within.
          const deep = smooth(0, 1, row.s)
          const c = mixc(pal.discAt(0.25 + 0.45 * deep), pal.throat, 0.45 * deep)
          m.flex(0).skin(0.45, 0.88, 0.65).ink(c, 0.65 + 0.35 * (1 - deep)).glow(pal.glow, (0.28 + 0.52 * deep) * ctx.lit)
        }
      },
    })
    // A void wears its accretion ring: a glowing torus lying on the jagged lip, a little proud of it.
    if (abyss) {
      const n = ctx.k(48, 20), ring = Array.from({ length: n + 1 }, (_, i) => { const q = ptAt((i % n) / n, (A + B * 0.5) / nv).p, l = Math.hypot(q[0], q[2]) || 1; return [q[0] + q[0] / l * 0.03, q[1] + 0.02, q[2] + q[2] / l * 0.03] })
      tube(m, ring, {
        keepRoot: true, sides: ctx.sides(8), cap: 'none', radius: t => 0.055 + 0.02 * Math.sin(t * TAU * 5 + seed),
        paint: t => { const b = 0.5 + 0.5 * Math.sin(t * TAU * 3 + seed * 2); m.flex(0).skin(0.6, 1, 0.5).ink(mixc(pal.glow, pal.glow2, b), 1).glow(b > 0.5 ? pal.glow2 : pal.glow, (0.7 + 0.3 * b) * ctx.lit) },
      })
    }
    m.at()

    // Dense glowing crystal druse lining the concave hollow and pointing inward toward the heart.
    const nc = ctx.count(nCrystals), rIn = R * (1 - thick)
    for (let i = 0; i < nc; i++) {
      const q = abyss ? 0.86 + 0.12 * ((i * 0.618) % 1) : Math.sqrt((i + 0.35) / nc), a = abyss ? i / nc * TAU + seed : i * GOLDEN + seed * 1.7
      const phi = q * clamp(phiRim(a) * 0.88, 0.4, Math.PI - 0.55)
      const locDir = [Math.cos(a) * Math.sin(phi), -Math.cos(phi), Math.sin(a) * Math.sin(phi)]
      const st = seat(locDir[0], locDir[1], locDir[2]), kIn = rIn * st * 1.03
      const baseP = add(center, add(mul(f.x, locDir[0] * kIn), add(mul(f.y, locDir[1] * 1.05 * kIn), mul(f.z, locDir[2] * kIn))))
      const wDir = norm(sub(baseP, center))
      // Crystals grow radially inward toward the hollow center with natural cluster fan-out.
      // Round a void they lean along the rim, a swirl falling inwards; elsewhere they point into the hollow.
      const swirl = norm(add(mul(f.x, -Math.sin(a)), mul(f.z, Math.cos(a))))
      const cDir = abyss ? norm(add(add(mul(swirl, 0.85), mul(wDir, -0.45)), mul(f.y, 0.3))) : norm(add(mul(wDir, -1), add(mul(f.y, 0.28), mul(rng.dir(), 0.28))))
      const hero = i < Math.max(4, Math.round(nc * 0.22))
      const cLen = R * (hero ? rng.range(0.36, 0.56) : rng.range(0.16, 0.34)) * (1.12 - q * 0.38)
      const cRad = cLen * (hero ? rng.range(0.19, 0.26) : rng.range(0.2, 0.3))
      m.bind(flex, phase)
      crystalPrism(ctx, m, safeFrame(baseP, cDir), cRad, cLen, {
        sides: hero ? 6 : rng.pick([5, 6]), point: rng.range(0.26, 0.42), taper: rng.range(0.88, 1.02),
        glass: false, soft: 0.62, pearl: 0.88,
        glowBase: hero ? 0.85 : 0.65, glowTip: hero ? 0.55 : 0.35,
        colorA: abyss ? pal.glow : i % 3 === 0 ? pal.throat : pal.disc, colorB: abyss ? pal.glow2 : i % 2 === 0 ? pal.tip : pal.rim,
        seed: seed + i * 0.71, flex: 0, phase: a / TAU,
      })
    }
  })
}

export function buildGeodepod(ctx, m) {
  const { rng, g, pal, height: H } = ctx
  const kind = ctx.once('kind', r => r.pick(['egg', 'clutch', 'stalked', 'splitpair', 'void']))
  const a0 = rng.range(0, TAU), split = clamp(g.split ?? 0.7, 0.3, 1), nCrys = clamp(Math.round(g.crystals ?? 30), 14, 48)
  const R0 = clamp(H * g.girth, H * 0.14, H * 0.36)
  // A pod's flattened seat lies a little below its middle, so a pod centred at 0.84 of its radius sits in the soil.
  const sit = 0.84

  if (kind === 'egg' || kind === 'void') {
    // Void: a black hollow that swallows the light, an accretion rim round it and crystals swirling in.
    const abyss = kind === 'void', R = Math.max(R0 * 1.35, H * 0.38), cy = R * sit
    const face = abyss ? norm([Math.cos(a0) * 0.55, 1, Math.sin(a0) * 0.55]) : norm([Math.cos(a0) * 0.45, 0.9, Math.sin(a0) * 0.45])
    // The hollow's floor lies near the soil, so roots leave the outer wall instead of rising through it.
    groundRoots(ctx, m, foot(R * 1.25))
    geodePod(ctx, m, [0, cy, 0], face, R, { openAngle: abyss ? mix(1.15, 1.4, split) : mix(0.95, 1.35, split), thick: abyss ? 0.2 : 0.24, nCrystals: Math.round(nCrys * (abyss ? 0.9 : 1.2)), seed: a0, flex: 0.04, phase: 0.1, abyss })
    // 1-2 smaller stone pups half-buried at the foot.
    for (let i = 0, np = rng.int(1, 2); i < np; i++) {
      const a = a0 + (i ? -1.4 : 1.45) + (abyss ? 1.6 : 0), r = R * rng.range(0.26, 0.38), d = R * rng.range(0.95, 1.25)
      geodePod(ctx, m, [Math.cos(a) * d, r * sit, Math.sin(a) * d], norm([Math.cos(a) * 0.6, 0.8, Math.sin(a) * 0.6]), r, {
        openAngle: 0.85, thick: 0.26, nCrystals: Math.round(nCrys * 0.45), seed: a + i * 9, flex: 0.02, phase: 0.4 + i * 0.25, closed: i === 1 && rng.chance(0.5),
      })
    }
  } else if (kind === 'clutch') {
    const np = clamp(Math.round(g.arms ?? 4) + 1, 3, 6), W = H * mix(0.24, 0.48, g.spread)
    groundRoots(ctx, m, foot(H * 0.3 * 1.25 * 1.12))
    for (let i = 0; i < np; i++) {
      const q = i === 0 ? 0 : Math.sqrt(i / np), a = a0 + i * GOLDEN
      const r = H * (i === 0 ? 0.3 : mix(0.22, 0.12, q)) * rng.range(0.88, 1.12)
      const d = i === 0 ? 0 : (H * 0.26 + r * 0.85) * mix(0.75, 1.15, g.spread) * (0.65 + 0.45 * q)
      const openDir = norm([Math.cos(a + (i ? 0 : 0.4)) * 0.6, rng.range(0.7, 1), Math.sin(a + (i ? 0 : 0.4)) * 0.6])
      geodePod(ctx, m, [Math.cos(a) * d, r * sit, Math.sin(a) * d], openDir, r, {
        openAngle: mix(0.7, 1.25, split) * rng.range(0.85, 1.12), thick: 0.25,
        nCrystals: Math.round(nCrys * (i === 0 ? 0.95 : 0.48)), seed: i * 4.3 + a0, flex: 0.04, phase: i / np, closed: i >= np - 1 && rng.chance(0.55),
      })
    }
  } else if (kind === 'stalked') {
    const np = clamp(Math.round(g.arms ?? 3), 2, 4), G = new Grower(rng), sr = H * 0.045
    for (let i = 0; i < np; i++) {
      const a = a0 + i / np * TAU + rng.range(-0.25, 0.25), tilt = i === 0 ? 0.16 : rng.range(0.32, 0.68) * g.spread
      const L = H * (i === 0 ? 0.66 : rng.range(0.36, 0.56))
      G.limb([Math.cos(a) * sr * 0.8, 0, Math.sin(a) * sr * 0.8], outDir(a, tilt), L, { r0: sr * (i === 0 ? 1.15 : 0.85), r1: sr * 0.62, steps: 9, wander: 0.35, flare: 0.8 })
    }
    const sk = G.done()
    groundRoots(ctx, m, sk)
    m.skin(0.06, 0.18, 0)
    for (const l of sk.limbs) limbTube(ctx, m, l, { sides: 10, dense: 2, section: (a, t) => 1 + 0.1 * Math.sin(a * 5 + t * 9), color: (t, T) => mixc([0.14, 0.13, 0.12], pal.stemAt(T), 0.38) })
    // Each pod sits on its stalk tip and sways exactly as the tip does.
    sk.tips.forEach((t, i) => {
      const r = H * (i === 0 ? 0.24 : rng.range(0.15, 0.2))
      // Turned out to the side like a split seed case, not up like a cup.
      const outw = norm([t.p[0], 0, t.p[2]].map((v, k) => k === 1 ? 0 : v || 1e-3)), dir = norm(add(add(mul(outw, 1), mul(t.dir, 0.35)), [Math.cos(a0 + i * 2) * 0.25, 0.15, Math.sin(a0 + i * 2) * 0.25]))
      geodePod(ctx, m, mad(t.p, t.dir, r * 0.62), dir, r, {
        openAngle: mix(0.75, 1.32, split), thick: 0.24, nCrystals: Math.round(nCrys * (i === 0 ? 0.85 : 0.55)), seed: i * 5.7 + a0, flex: t.flex, phase: t.phase,
      })
    })
  } else {
    // Splitpair: two book-matched stone halves leaning apart on gnarled roots, glowing hollows facing each other.
    const R = Math.max(R0 * 1.25, H * 0.35), sep = R * mix(0.68, 1.05, split), X = [Math.cos(a0), 0, Math.sin(a0)]
    const halves = []
    for (const sg of [-1, 1]) {
      const r = R * (sg > 0 ? 1 : rng.range(0.86, 0.96)), c = [X[0] * sg * sep, r * sit, X[2] * sg * sep]
      groundRoots(ctx, m, foot(r * 1.25, [c[0], 0, c[2]]), { label: 'roots' + sg, share: 0.6 })
      const openDir = norm([-X[0] * sg * 0.78, 0.62, -X[2] * sg * 0.78])
      halves.push({ c, openDir, r })
      geodePod(ctx, m, c, openDir, r, {
        openAngle: 1.32, thick: 0.24, nCrystals: Math.round(nCrys * 0.85), seed: a0 + (sg > 0 ? 1 : 2), flex: 0.05, phase: sg > 0 ? 0 : 0.5,
      })
    }
    // Glowing crystal-silk strung from the floor of one hollow to the floor of the other, as still as the stone.
    const nt = ctx.count(6), [A, B] = halves
    rigid(m, () => {
      for (let i = 0; i < nt; i++) {
        const off = [rng.range(-0.25, 0.25), rng.range(-0.15, 0.25), rng.range(-0.25, 0.25)]
        const a = mad(add(A.c, mul(off, A.r)), A.openDir, -A.r * 0.68), b = mad(add(B.c, mul(off, B.r)), B.openDir, -B.r * 0.68), d = len(sub(a, b)), mid = add(lerp(a, b, 0.5), [0, -d * 0.08, 0])
        m.at().bind(0.05, i / nt)
        tube(m, cleanPath(curve([a, [mid[0], Math.max(H * 0.04, mid[1]), mid[2]], b], ctx.k(10, 5))), {
          keepRoot: true, sides: 4, cap: 'round', radius: () => H * 0.0035,
          paint: t => m.flex(0).skin(0.7, 0.95, 0.6).ink(pal.thread).glow(pal.glow2, (0.45 + 0.5 * Math.sin(Math.PI * t)) * ctx.lit),
        })
      }
    })
  }
  m.at()
}
