// Custom builders for the five structures families:
// Russian forests (nested scales), Host towers (three tiers), Flockweeds (swarm), Chainlords (specialists), Spanbridges (catenary archways).
import { stock } from '../grow.js'
import {
  add, clamp, cross, curve, dist, dot, frame, GOLDEN, lerp, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU,
} from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { nestedOrgan, mountThreeTiers, pickPlanetGuests } from './nest.js'
import { buildSwarm, buildSpecialistChain } from './colony.js'
import { closedTube, DOWN, even, foot, graftCollar, groundRoots, leafSpray, seal, shiftPal, stalk, unifyStem, UP } from './structures-util.js'

const CLOSED_DROP = [[0, 0], ...PROFILES.drop]

/** Sculpted hanging inverted glowing bell-lantern with calyx, ribbed translucent skirt, lit heart and fine tassels. */
function hangingLantern(ctx, m, anchor, R, hangLen, { pal = ctx.pal, flex = 0.25, phase = 0.2, tassels = 4 } = {}) {
  const { rng, lit } = ctx, from = m.n
  const bellTop = mad(anchor, DOWN, hangLen)
  const pPts = even(curve([mad(anchor, UP, R * 0.14), lerp(anchor, bellTop, 0.5), bellTop], 6), 6)
  const t0 = m.solid.length
  m.at()
  tube(m, pPts, {
    keepRoot: true, sides: 5, cap: 'round', radius: t => R * mix(0.11, 0.16, t),
    paint: t => m.skin(0.35, 0.6).ink(pal.stemAt(0.2 + t * 0.45)).glow(pal.glow, t * 0.32 * lit),
  })
  seal(m, t0)

  const f = frame(bellTop, DOWN)
  m.at(f, R)
  turned(m, [0, -0.1, 0], UP, 0.44, [[0, 0], [0.75, 0.22], [1.0, 0.65], [0.62, 0.95], [0, 1.0]], {
    sides: ctx.sides(8), section: a => 1 + 0.14 * Math.cos(a * 6),
    paint: v => m.skin(0.3, 0.65, 0.15).ink(pal.stemAt(0.15 + v * 0.45)).glow(pal.glow, v * 0.3 * lit),
  })
  const st0 = m.solid.length
  tube(m, [[0, 0.12, 0], [0, 0.72, 0], [0, 1.28, 0]], {
    keepRoot: true, sides: 5, cap: 'round', radius: t => mix(0.09, 0.055, t),
    paint: t => m.skin(0.7, 0.85).ink(pal.threadAt(t)).glow(pal.glow2, (0.5 + 0.5 * t) * lit),
  })
  seal(m, st0)
  turned(m, [0, 1.12, 0], UP, 0.25, PROFILES.ball, {
    sides: ctx.sides(8), paint: v => m.skin(0.8, 0.95, 0.3).ink(pal.tip).glow(pal.glow2, (0.75 + 0.25 * v) * lit),
  })
  const ribs = 8
  surface(m, ctx.k(20, 10), ctx.k(10, 5), (u, v) => {
    const a = u * TAU
    const flare = Math.sin(v * Math.PI * 0.72) ** 0.78 * (0.85 + 0.32 * smooth(0.65, 1, v))
    const rib = 1 + 0.12 * Math.cos(a * ribs) * smooth(0.15, 0.95, v)
    const sc = 0.11 * smooth(0.75, 1, v) * Math.abs(Math.sin(a * ribs * 0.5))
    return [Math.cos(a) * flare * rib, 0.18 + v * 1.18 + sc, Math.sin(a) * flare * rib]
  }, {
    loop: true, glass: true, paint: (u, v) => {
      const rib = Math.abs(Math.cos(u * TAU * ribs * 0.5)) ** 12
      const edge = smooth(0.84, 1, v)
      m.skin(0.9 - rib * 0.38, 0.95, 0.38).ink(pal.discAt(clamp(0.22 + v * 0.7)))
        .glow(pal.glow, clamp(rib * 0.5 + edge * 0.82) * lit)
    },
  })
  const nt = Math.max(0, Math.round(tassels * clamp(0.4 + ctx.detail * 0.6)))
  for (let i = 0; i < nt; i++) {
    const a = i / Math.max(1, nt) * TAU + rng.range(-0.15, 0.15)
    const rx = Math.cos(a) * 0.9, rz = Math.sin(a) * 0.9, lenT = rng.range(0.62, 1.25)
    const pts = [[rx, 1.22, rz], [rx * 1.05, 1.22 + lenT * 0.5, rz * 1.05], [rx * 0.96, 1.22 + lenT, rz * 0.96]]
    const tt0 = m.solid.length
    tube(m, pts, {
      keepRoot: true, sides: 4, cap: 'point', radius: t => mix(0.036, 0.015, t),
      paint: t => m.skin(0.7, 0.7).ink(pal.threadAt(t)).glow(pal.glow, (0.25 + 0.45 * t) * lit),
    })
    seal(m, tt0)
    turned(m, [rx * 0.96, 1.18 + lenT, rz * 0.96], UP, 0.09, CLOSED_DROP, {
      sides: 5, paint: v => m.skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, (0.55 + 0.45 * v) * lit),
    })
  }
  m.at()
  // Stem-coupled motion (part = 0) with exact bridge phase -> 0% beating slip and smooth pendulum sway!
  unifyStem(m, from, anchor, DOWN, {
    flex, phase, swing: (hangLen + R * 2.0) * 0.12, span: hangLen + R * 2.4, swayPhase: phase, offset: [0, 0, 0],
  })
}

/** Wrap a slender braiding root-vine spiralling round a stem path P, sharing P's centerline roots -> 0% slip. */
function braidStrand(ctx, m, P, rHost0, rHost1, rVine, { turns = 1.6, ph0 = 0, flexFn, ph = 0.2, dark = 0.62, glow = 0.28 } = {}) {
  const fs = frames(P), n = fs.length, from = m.n
  const pts = fs.map((f, i) => {
    const t = i / Math.max(1, n - 1), a = ph0 + t * TAU * turns
    const env = Math.sin(clamp(0.05 + t * 0.9) * Math.PI) ** 0.25
    const rr = mix(rHost0, rHost1, t ** 0.88) * 0.84 * env
    return add(f.o, add(mul(f.x, Math.cos(a) * rr), mul(f.z, Math.sin(a) * rr)))
  })
  stalk(ctx, m, pts, rVine, rVine * 0.74, {
    flexFn, ph, dark, ribs: 4, glow, flare: 0.12, inside: rVine * 0.8, sides: 5,
  })
  // Match each braid vertex's swelling root to the nearest host stem centerline point P[k] so both breathe as one!
  for (let i = from; i < m.n; i++) {
    const x = m.posA[i * 3], y = m.posA[i * 3 + 1], z = m.posA[i * 3 + 2]
    let best = P[0], bd = Infinity
    for (let k = 0; k < P.length; k++) {
      const q = P[k], d = (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2
      if (d < bd) { bd = d; best = q }
    }
    m.rootA[i * 7] = best[0]; m.rootA[i * 7 + 1] = best[1]; m.rootA[i * 7 + 2] = best[2]
  }
}

// =================================================================================================
// 1. RUSSIAN FORESTS — nested scales: a tree whose leaves are tiny trees whose leaves are tinier ones
// =================================================================================================

export function buildRussianForest(ctx, m) {
  ctx._nestDone = true
  const { rng, g, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ canopy: 3.1, pagoda: 2.6, weeping: 2.4, bonsai: 2.3 }))
  const r0 = clamp(H * (g.girth ?? 0.055), H * 0.032, H * 0.085)
  const spread = clamp(g.spread ?? 0.7, 0.35, 1)
  const nArms = clamp(Math.round(g.arms ?? 5), 4, 7)
  const depth = clamp(Math.round(g.nestDepth ?? 3), 2, 3)
  const scaleStep = clamp(g.nestScale ?? 0.29, 0.2, 0.38)
  const a0 = rng.range(0, TAU)
  const tips = []

  groundRoots(ctx, m, stock, foot(r0 * 1.85))

  if (plan === 'pagoda') {
    // Tall tapering spire trunk with 3 gracefully upturned temple-eave whorls + apex crown.
    const top = [Math.cos(a0) * H * 0.04, H * 0.82, Math.sin(a0) * H * 0.04]
    const tP = stalk(ctx, m, curve([[0, 0, 0], [top[0] * 0.4, H * 0.4, top[2] * 0.4], top], ctx.k(18, 9)), r0, r0 * 0.2, { f0: 0, f1: 0.34, ph: 0.15, dark: 0.62, ribs: 7 })
    tips.push({ p: tP[tP.length - 1], dir: UP, R: H * 0.15, flex: 0.34, phase: 0.15 })
    const whorls = 3
    for (let w = 0; w < whorls; w++) {
      const q = w / (whorls - 1), t = mix(0.34, 0.78, q)
      const base = tP[Math.round(t * (tP.length - 1))], nW = w === 2 ? 3 : Math.min(5, Math.max(3, nArms - w))
      for (let i = 0; i < nW; i++) {
        const a = a0 + w * 0.95 + i / nW * TAU + rng.range(-0.14, 0.14), out = [Math.cos(a), 0, Math.sin(a)]
        const L = H * mix(0.42, 0.23, q) * (0.78 + 0.32 * spread)
        const end = add(base, [out[0] * L, H * mix(0.11, 0.07, q), out[2] * L])
        const mid = add(lerp(base, end, 0.55), [0, -H * 0.03, 0])
        const bP = stalk(ctx, m, curve([base, mid, end], ctx.k(12, 6)), r0 * mix(0.4, 0.22, q), r0 * 0.1, { f0: t * 0.34, f1: t * 0.34 + 0.16, ph: 0.15, dark: 0.65, inside: r0 * 0.4, sides: 7 })
        tips.push({ p: bP[bP.length - 1], dir: norm(add(UP, mul(out, 0.22))), R: H * mix(0.15, 0.11, q), flex: t * 0.34 + 0.16, phase: 0.15 })
      }
    }
  } else if (plan === 'weeping') {
    // Graceful upright trunk throwing long sweeping weeping limbs whose upturned tips blossom into mini-trees.
    const crownP = [0, H * 0.66, 0]
    const tP = stalk(ctx, m, curve([[0, 0, 0], [Math.cos(a0) * H * 0.05, H * 0.33, Math.sin(a0) * H * 0.05], crownP], ctx.k(16, 8)), r0 * 1.1, r0 * 0.48, { f0: 0, f1: 0.24, ph: 0.12, dark: 0.58, ribs: 7 })
    const top = tP[tP.length - 1]
    tips.push({ p: top, dir: UP, R: H * 0.16, flex: 0.24, phase: 0.12 })
    const k = clamp(nArms, 5, 6)
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU + rng.range(-0.15, 0.15), out = [Math.cos(a), 0, Math.sin(a)]
      const reach = H * (0.38 + 0.16 * spread) * rng.range(0.88, 1.14)
      const peak = add(top, [out[0] * reach * 0.45, H * 0.19, out[2] * reach * 0.45])
      const dip = add(top, [out[0] * reach * 0.88, -H * rng.range(0.1, 0.22), out[2] * reach * 0.88])
      const tip = add(dip, [out[0] * reach * 0.14, H * 0.1, out[2] * reach * 0.14])
      const bP = stalk(ctx, m, curve([top, peak, dip, tip], ctx.k(16, 8)), r0 * 0.42, r0 * 0.11, { f0: 0.24, f1: 0.44, ph: 0.12, dark: 0.64, inside: r0 * 0.45, sides: 7 })
      tips.push({ p: bP[bP.length - 1], dir: norm(add(UP, mul(out, 0.16))), R: H * rng.range(0.14, 0.17), flex: 0.44, phase: 0.12 })
    }
  } else if (plan === 'bonsai') {
    // Sculptural windswept S-trunk with well-spaced asymmetric cantilevered cloud-boughs.
    const X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]]
    const tP = stalk(ctx, m, curve([
      [0, 0, 0],
      add(mul(X, H * 0.18), [0, H * 0.22, 0]),
      add(mul(X, -H * 0.06), add(mul(Z, H * 0.08), [0, H * 0.48, 0])),
      add(mul(X, H * 0.15), [0, H * 0.72, 0]),
    ], ctx.k(20, 10)), r0 * 1.15, r0 * 0.28, { f0: 0, f1: 0.3, ph: 0.15, dark: 0.56, ribs: 8 })
    tips.push({ p: tP[tP.length - 1], dir: norm(add(UP, mul(X, 0.2))), R: H * 0.16, flex: 0.3, phase: 0.15 })
    const tiers = clamp(nArms, 4, 6)
    for (let i = 0; i < tiers; i++) {
      const q = i / Math.max(1, tiers - 1), t = mix(0.36, 0.88, q)
      const base = tP[Math.round(t * (tP.length - 1))], a = a0 + i * 2.28 + rng.range(-0.18, 0.18)
      const out = [Math.cos(a), 0, Math.sin(a)], L = H * mix(0.42, 0.24, q) * (0.78 + 0.32 * spread)
      const end = add(base, [out[0] * L, H * 0.1, out[2] * L])
      const bP = stalk(ctx, m, curve([base, add(lerp(base, end, 0.5), [0, H * 0.03, 0]), end], ctx.k(12, 6)), r0 * mix(0.45, 0.22, q), r0 * 0.11, { f0: t * 0.3, f1: t * 0.3 + 0.18, ph: 0.15, dark: 0.62, inside: r0 * 0.45, sides: 7 })
      tips.push({ p: bP[bP.length - 1], dir: norm(add(UP, mul(out, 0.24))), R: H * mix(0.16, 0.12, q), flex: t * 0.3 + 0.18, phase: 0.15 })
    }
  } else {
    // Canopy: monumental fluted trunk opening into spreading vase boughs + outer sub-boughs.
    const forkP = [0, H * 0.38, 0]
    const tP = stalk(ctx, m, curve([[0, 0, 0], [Math.cos(a0) * H * 0.03, H * 0.19, Math.sin(a0) * H * 0.03], forkP], ctx.k(14, 7)), r0 * 1.12, r0 * 0.64, { f0: 0, f1: 0.18, ph: 0.15, dark: 0.58, ribs: 8 })
    const top = tP[tP.length - 1], k = clamp(nArms, 4, 6)
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU + rng.range(-0.15, 0.15), out = [Math.cos(a), 0, Math.sin(a)]
      const reach = H * (0.32 + 0.18 * spread) * rng.range(0.86, 1.14), rise = H * rng.range(0.28, 0.39)
      const end = add(top, [out[0] * reach, rise, out[2] * reach])
      const bP = stalk(ctx, m, curve([top, add(top, [out[0] * reach * 0.46, rise * 0.64, out[2] * reach * 0.46]), end], ctx.k(14, 7)), r0 * 0.52, r0 * 0.13, { f0: 0.18, f1: 0.38, ph: 0.15, dark: 0.64, inside: r0 * 0.6, sides: 8 })
      tips.push({ p: bP[bP.length - 1], dir: norm(add(UP, mul(out, 0.34))), R: H * rng.range(0.15, 0.19), flex: 0.38, phase: 0.15 })
      if (i % 2 === 0 && tips.length < 9) {
        const subIdx = Math.round((bP.length - 1) * 0.54), sb = bP[subIdx], sa = a + (i % 4 ? 0.72 : -0.72)
        const sOut = [Math.cos(sa), 0, Math.sin(sa)], sEnd = add(sb, [sOut[0] * reach * 0.62, rise * 0.46, sOut[2] * reach * 0.62])
        const sP = stalk(ctx, m, curve([sb, lerp(sb, sEnd, 0.5), sEnd], ctx.k(10, 5)), r0 * 0.28, r0 * 0.1, { f0: 0.28, f1: 0.44, ph: 0.15, dark: 0.68, inside: r0 * 0.35, sides: 6 })
        tips.push({ p: sP[sP.length - 1], dir: norm(add(UP, mul(sOut, 0.28))), R: H * rng.range(0.12, 0.14), flex: 0.44, phase: 0.15 })
      }
    }
  }

  const styleMap = { canopy: 'vase', pagoda: 'pagoda', weeping: 'weeping', bonsai: 'bonsai' }
  const nestStyle = styleMap[plan] ?? 'vase'
  const budget = Math.min(108000, Math.round(92000 * Math.max(0.28, ctx.detail)))
  for (let i = 0; i < tips.length; i++) {
    if (m.triangles > budget) break
    const t = tips[i]
    m.bind(t.flex, t.phase)
    nestedOrgan(ctx.fork('rf' + i), m, frame(t.p, t.dir), t.R, {
      depth, scale: scaleStep, style: nestStyle, flex: t.flex, phase: t.phase, budget,
      arms1: tips.length > 7 ? 4 : 5, arms2: 4, arms3: 3, tall: 1.52, offset: [0, 0, 0],
    })
  }
  m.at()
}

// =================================================================================================
// 2. HOST TOWERS — three tiers: colossal host tower + planet-suited epiphytes + crust colonies
// =================================================================================================

export function buildHostTower(ctx, m) {
  ctx._epibiontDone = true
  const { rng, g, pal, height: H } = ctx
  const plan = ctx.once('plan', r => r.weighted({ banyan: 3.1, cradle: 2.6, terrace: 2.5, arch: 2.3 }))
  const r0 = clamp(H * (g.girth ?? 0.064), H * 0.042, H * 0.08)
  const spread = clamp(g.spread ?? 0.74, 0.38, 1)
  const nArms = clamp(Math.round(g.arms ?? 6), 4, 8)
  const epiAmt = clamp(g.epibiont ?? 0.9, 0.4, 1)
  const a0 = rng.range(0, TAU)
  const forkSites = [], crownTips = []

  groundRoots(ctx, m, stock, foot(r0 * 1.9))

  /** Grow a pair of graceful tapering secondary fork-twigs off a primary bough end so Tier 1 reads as an ancient tree. */
  const forkTip = (pEnd, out, rEnd, flex, phase, key) => {
    const side = [-out[2], 0, out[0]]
    for (const s of [-1, 1]) {
      const dir = norm(add(mul(out, 0.7), add(mul(side, s * 0.55), [0, 0.65, 0])))
      const L = H * rng.range(0.11, 0.16)
      const tip = add(pEnd, mul(dir, L))
      const tP = stalk(ctx, m, curve([pEnd, add(lerp(pEnd, tip, 0.5), [0, H * 0.02, 0]), tip], ctx.k(7, 4)), rEnd * 0.72, rEnd * 0.28, {
        f0: flex, f1: flex + 0.06, ph: phase, dark: 0.58, inside: rEnd * 0.6, sides: 6,
      })
      crownTips.push({ p: tP[tP.length - 1], dir: norm(add(dir, [0, 0.4, 0])), flex: flex + 0.06, phase })
    }
  }

  if (plan === 'cradle') {
    // Massive split trunks curving outward like ancient gnarled arms cradling tiered epiphyte gardens.
    const splitP = [0, H * 0.24, 0]
    stalk(ctx, m, curve([[0, 0, 0], [0, H * 0.12, 0], splitP], ctx.k(10, 5)), r0 * 1.25, r0 * 0.85, { f0: 0, f1: 0.12, ph: 0.1, dark: 0.48, ribs: 9, glow: 0.08 })
    forkSites.push({ p: mad(splitP, UP, r0 * 0.72), center: splitP, up: UP, r: r0 * 0.68, flex: 0.12, phase: 0.1, size: H * 0.23 })
    const trunks = 3
    for (let i = 0; i < trunks; i++) {
      const a = a0 + i / trunks * TAU + rng.range(-0.18, 0.18), out = [Math.cos(a), 0, Math.sin(a)]
      const reach = H * (0.3 + 0.17 * spread) * rng.range(0.86, 1.12), topY = H * rng.range(0.76, 0.92)
      const pts = curve([
        splitP,
        add(splitP, [out[0] * reach * 0.55, topY * 0.28, out[2] * reach * 0.55]),
        add(splitP, [out[0] * reach * 1.06, topY * 0.62, out[2] * reach * 1.06]),
        add(splitP, [out[0] * reach * 0.86, topY - splitP[1], out[2] * reach * 0.86]),
      ], ctx.k(18, 8))
      const P = stalk(ctx, m, pts, r0 * 0.68, r0 * 0.2, { f0: 0.12, f1: 0.34, ph: 0.1, dark: 0.52, ribs: 7, inside: r0 * 0.6, glow: 0.1 })
      const midIdx = Math.round((P.length - 1) * 0.48), midP = P[midIdx]
      const rMid = mix(r0 * 0.68, r0 * 0.2, 0.48)
      forkSites.push({ p: mad(midP, UP, rMid * 0.82), center: midP, up: norm(add(UP, mul(out, -0.22))), r: rMid * 0.85, flex: 0.22, phase: 0.1, size: H * rng.range(0.18, 0.23) })
      const latA = a + (i % 2 ? 0.78 : -0.78), latOut = [Math.cos(latA), 0, Math.sin(latA)]
      const latEnd = add(midP, [latOut[0] * reach * 0.66, H * 0.16, latOut[2] * reach * 0.66])
      const lP = stalk(ctx, m, curve([midP, lerp(midP, latEnd, 0.5), latEnd], ctx.k(10, 5)), rMid * 0.6, r0 * 0.14, { f0: 0.22, f1: 0.36, ph: 0.1, dark: 0.56, inside: rMid * 0.5, sides: 7 })
      const lMid = lP[Math.round(lP.length * 0.55)]
      forkSites.push({ p: mad(lMid, UP, rMid * 0.42), center: lMid, up: UP, r: rMid * 0.4, flex: 0.29, phase: 0.1, size: H * rng.range(0.15, 0.2) })
      forkTip(P[P.length - 1], out, r0 * 0.2, 0.34, 0.1, 'ct' + i)
      crownTips.push({ p: lP[lP.length - 1], dir: norm(add(UP, mul(latOut, 0.45))), flex: 0.36, phase: 0.1 })
    }
  } else if (plan === 'terrace') {
    // Gnarled corkscrew tower with broad horizontal bark shelf-ledges stepping upward.
    const segs = ctx.k(24, 12)
    const tPts = Array.from({ length: segs + 1 }, (_, i) => {
      const t = i / segs, a = a0 + t * 2.9, rad = H * 0.095 * Math.sin(t * Math.PI)
      return [Math.cos(a) * rad, t * H * 0.88, Math.sin(a) * rad]
    })
    const tP = stalk(ctx, m, tPts, r0 * 1.18, r0 * 0.24, { f0: 0, f1: 0.3, ph: 0.12, dark: 0.48, ribs: 9, glow: 0.08 })
    forkTip(tP[tP.length - 1], [Math.cos(a0), 0, Math.sin(a0)], r0 * 0.24, 0.3, 0.12, 'tt')
    const shelves = clamp(nArms, 4, 6)
    for (let i = 0; i < shelves; i++) {
      const q = i / Math.max(1, shelves - 1), t = mix(0.26, 0.8, q)
      const base = tP[Math.round(t * (tP.length - 1))], a = a0 + i * GOLDEN + 0.5, out = [Math.cos(a), 0, Math.sin(a)]
      const L = H * mix(0.36, 0.2, q) * (0.78 + 0.32 * spread)
      const end = add(base, [out[0] * L, H * 0.06, out[2] * L])
      const rB = r0 * mix(0.58, 0.3, q)
      const bP = stalk(ctx, m, curve([base, add(lerp(base, end, 0.5), [0, -H * 0.015, 0]), end], ctx.k(12, 6)), rB, rB * 0.32, { f0: t * 0.3, f1: t * 0.3 + 0.15, ph: 0.12, dark: 0.54, inside: rB * 0.65, sides: 8 })
      const idx = Math.round((bP.length - 1) * 0.54), mP = bP[idx]
      forkSites.push({ p: mad(mP, UP, rB * 0.55), center: mP, up: UP, r: rB * 0.55, flex: t * 0.3 + 0.08, phase: 0.12, size: H * mix(0.22, 0.16, q) })
      forkTip(bP[bP.length - 1], out, rB * 0.32, t * 0.3 + 0.15, 0.12, 'ts' + i)
    }
  } else if (plan === 'arch') {
    // Sweeping wide cantilevered host bough curving dramatically in X and Z (reads clearly from EVERY angle!).
    const X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]]
    const span = H * mix(0.68, 0.96, spread)
    const pts = curve([
      mul(X, -span * 0.42),
      add(mul(X, -span * 0.3), add(mul(Z, -H * 0.08), [0, H * 0.44, 0])),
      add(mul(X, span * 0.04), add(mul(Z, H * 0.12), [0, H * 0.74, 0])),
      add(mul(X, span * 0.42), add(mul(Z, H * 0.04), [0, H * 0.72, 0])),
      add(mul(X, span * 0.66), add(mul(Z, -H * 0.1), [0, H * 0.64, 0])),
    ], ctx.k(26, 12))
    const P = stalk(ctx, m, pts, r0 * 1.22, r0 * 0.24, { f0: 0, f1: 0.32, ph: 0.15, dark: 0.5, ribs: 9, glow: 0.09 })
    groundRoots(ctx.fork('ar'), m, stock, foot(r0 * 1.45, pts[0]))
    // Twin angled prop-legs grounding the sweeping bough shoulder like an ancient leaning banyan
    for (const [fT, sideS] of [[0.42, 1], [0.64, -1]]) {
      const shP = P[Math.round((P.length - 1) * fT)]
      const pFoot = [shP[0] + Z[0] * sideS * H * 0.18, 0, shP[2] + Z[2] * sideS * H * 0.18]
      stalk(ctx, m, curve([pFoot, lerp(pFoot, shP, 0.52), shP], ctx.k(14, 7)), r0 * 0.52, r0 * 0.34, {
        flexFn: t => t * fT * 0.32, ph: 0.15, dark: 0.48, ribs: 6,
      })
    }
    // Sweeping lateral counter-bough branching sideways from the crest for 3D depth
    const crestP = P[Math.round((P.length - 1) * 0.52)]
    const sideEnd = add(crestP, add(mul(Z, H * 0.36), [0, H * 0.14, 0]))
    const sP = stalk(ctx, m, curve([crestP, lerp(crestP, sideEnd, 0.5), sideEnd], ctx.k(10, 5)), r0 * 0.45, r0 * 0.16, { f0: 0.17, f1: 0.3, ph: 0.15, dark: 0.54, inside: r0 * 0.45, sides: 7 })
    forkTip(P[P.length - 1], X, r0 * 0.24, 0.32, 0.15, 'at1')
    forkTip(sP[sP.length - 1], Z, r0 * 0.16, 0.3, 0.15, 'at2')
    const k = clamp(nArms, 5, 7)
    for (let i = 0; i < k; i++) {
      const t = mix(0.28, 0.86, i / Math.max(1, k - 1)), idx = Math.round(t * (P.length - 1))
      const rHere = mix(r0 * 1.22, r0 * 0.24, t)
      forkSites.push({ p: mad(P[idx], UP, rHere * 0.85), center: P[idx], up: UP, r: rHere * 0.8, flex: t * 0.32, phase: 0.15, size: H * mix(0.22, 0.15, i / k) })
    }
  } else {
    // Banyan: braided pillar-trunk + prop-columns + aerial curtain roots + spreading forked epiphyte boughs!
    const crownY = H * 0.48
    const tP = stalk(ctx, m, curve([[0, 0, 0], [Math.cos(a0) * H * 0.03, crownY * 0.5, Math.sin(a0) * H * 0.03], [0, crownY, 0]], ctx.k(14, 7)), r0 * 1.2, r0 * 0.78, { f0: 0, f1: 0.18, ph: 0.12, dark: 0.48, ribs: 10, glow: 0.08 })
    const hub = tP[tP.length - 1]
    // 3 braided buttress prop-columns welding into the upper trunk
    for (let p = 0; p < 3; p++) {
      const pa = a0 + p / 3 * TAU + 0.5, pFoot = [Math.cos(pa) * r0 * 3.1, 0, Math.sin(pa) * r0 * 3.1]
      const joinT = mix(0.68, 0.92, p / 2), join = tP[Math.round((tP.length - 1) * joinT)]
      stalk(ctx, m, curve([pFoot, [pFoot[0] * 0.72, join[1] * 0.5, pFoot[2] * 0.72], join], ctx.k(12, 6)), r0 * 0.45, r0 * 0.3, {
        flexFn: t => t * joinT * 0.18, ph: 0.12, dark: 0.46, ribs: 5,
      })
    }
    // Central crotch garden perched cleanly on top of the crown basin
    forkSites.push({ p: mad(hub, UP, r0 * 0.78), center: hub, up: UP, r: r0 * 0.72, flex: 0.18, phase: 0.12, size: H * 0.22 })
    const k = clamp(nArms, 4, 6)
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU + rng.range(-0.16, 0.16), out = [Math.cos(a), 0, Math.sin(a)]
      const reach = H * (0.36 + 0.18 * spread) * rng.range(0.86, 1.14), rise = H * rng.range(0.24, 0.36)
      const end = add(hub, [out[0] * reach, rise, out[2] * reach])
      const bP = stalk(ctx, m, curve([hub, add(hub, [out[0] * reach * 0.5, rise * 0.52, out[2] * reach * 0.5]), end], ctx.k(14, 7)), r0 * 0.54, r0 * 0.16, { f0: 0.18, f1: 0.36, ph: 0.12, dark: 0.54, ribs: 6, inside: r0 * 0.65, sides: 8 })
      const idx = Math.round((bP.length - 1) * 0.5), mP = bP[idx], rMid = mix(r0 * 0.54, r0 * 0.16, 0.5)
      forkSites.push({ p: mad(mP, UP, rMid * 0.76), center: mP, up: norm(add(UP, mul(out, 0.14))), r: rMid * 0.75, flex: 0.27, phase: 0.12, size: H * rng.range(0.18, 0.23) })
      // Aerial curtain prop-root descending from alternating mid-boughs to the earth for monumental banyan character!
      if (i % 2 === 0) {
        const dropP = bP[Math.round((bP.length - 1) * 0.58)]
        const gFoot = [dropP[0] * 1.06, 0, dropP[2] * 1.06]
        const midDrop = [mix(gFoot[0], dropP[0], 0.5) + out[0] * H * 0.03, dropP[1] * 0.5, mix(gFoot[2], dropP[2], 0.5) + out[2] * H * 0.03]
        stalk(ctx, m, curve([gFoot, midDrop, dropP], ctx.k(12, 6)), r0 * 0.26, r0 * 0.16, {
          flexFn: t => t * 0.28, ph: 0.12, dark: 0.45, ribs: 4, flare: 0.6, sides: 6,
        })
      }
      forkTip(bP[bP.length - 1], out, r0 * 0.16, 0.36, 0.12, 'bt' + i)
    }
  }

  // Dress outer host twigs with graceful native leaf-sprays so Tier 1 reads unmistakably as a living tree.
  for (let i = 0; i < crownTips.length; i++) {
    const ct = crownTips[i]
    leafSpray(ctx.fork('hs' + i), m, ct.p, ct.dir, H * rng.range(0.11, 0.15), { pal, count: 6, flex: ct.flex, phase: ct.phase })
  }

  // Mount Tier 2 planet-suited epiphytes + Tier 3 crust colonies on the host forks!
  const guests = pickPlanetGuests(ctx)
  const keepCount = Math.max(3, Math.round(forkSites.length * epiAmt))
  mountThreeTiers(ctx, m, forkSites.slice(0, keepCount), { guests, crustCount: 7 })
  m.at()
}

// =================================================================================================
// 3. FLOCKWEEDS — swarm colonies of hundreds of tiny plants linked by gossamer threads
// =================================================================================================

export function buildFlockweed(ctx, m) {
  buildSwarm(ctx, m)
}

// =================================================================================================
// 4. CHAINLORDS — colonies of 5 specialist organs budding in strict biological order
// =================================================================================================

export function buildChainlord(ctx, m) {
  buildSpecialistChain(ctx, m)
}

// =================================================================================================
// 5. SPANBRIDGES — anastomosing fused root-towers weaving catenary suspension arches & inverted gardens
// =================================================================================================

export function buildSpanbridge(ctx, m) {
  const { rng, g, pal, height: H, lit } = ctx
  const plan = ctx.once('plan', r => r.weighted({ viaduct: 3.1, triarch: 2.7, cradle: 2.4, cloister: 2.3 }))
  const r0 = clamp(H * (g.girth ?? 0.042), H * 0.025, H * 0.068)
  const spread = clamp(g.spread ?? 0.74, 0.42, 1)
  const droop = clamp(g.droop ?? 0.55, 0.18, 0.9)
  const a0 = rng.range(0, TAU)
  const X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]]
  const lanternPal = shiftPal(pal, rng.sign() * rng.range(34, 72), 0.05, 1.15)
  const PH = 0.2
  const flexY = y => clamp(y / H, 0, 1) * 0.24
  const placedLanterns = []

  const addCatenary = (A, B, sag, rad, segs = 22) => {
    const pts = Array.from({ length: segs + 1 }, (_, i) => {
      const t = i / segs, dip = Math.sin(t * Math.PI) * sag
      return add(lerp(A, B, t), [0, -dip, 0])
    })
    const P = stalk(ctx, m, pts, rad, rad, {
      flexFn: t => flexY(pts[Math.min(segs, Math.round(t * segs))][1]),
      ph: PH, dark: 0.6, ribs: 5, glow: 0.28, flare: 0.06, inside: rad * 1.1, sides: 7,
    })
    braidStrand(ctx, m, P, rad, rad, rad * 0.42, {
      turns: 2.2, ph0: rng.range(0, TAU), flexFn: t => flexY(P[Math.min(P.length - 1, Math.round(t * (P.length - 1)))][1]), ph: PH,
    })
    return P
  }

  /** Place a hanging lantern only if its bell & tassels stay clear of all previously placed lanterns. */
  const tryLantern = (anchor, R, hangLen, key, tassels = 4) => {
    const botY = anchor[1] - hangLen - R * 2.35
    if (botY < H * 0.05 || hangLen < R * 0.75) return false
    const topY = anchor[1] - hangLen * 0.4
    for (const o of placedLanterns) {
      const dXZ = Math.hypot(anchor[0] - o.x, anchor[2] - o.z)
      if (dXZ < (R + o.R) * 1.18 + H * 0.018 && botY < o.topY && topY > o.botY) return false
    }
    placedLanterns.push({ x: anchor[0], z: anchor[2], R, topY, botY })
    hangingLantern(ctx.fork(key), m, anchor, R, hangLen, {
      pal: lanternPal, flex: flexY(anchor[1]), phase: PH, tassels,
    })
    return true
  }

  const drapeLanterns = (P, count, rBase, minLen, maxLen, keyPrefix) => {
    const k = Math.max(2, Math.round(count * clamp(0.45 + ctx.detail * 0.55, 0.48, 1)))
    for (let i = 0; i < k; i++) {
      const q = (i + 0.5) / k, t = mix(0.16, 0.84, q), idx = clamp(Math.round(t * (P.length - 1)), 1, P.length - 2)
      const anchor = P[idx], centerWeight = Math.sin(q * Math.PI)
      const R = rBase * mix(0.75, 1.2, centerWeight)
      const maxAllow = Math.max(R * 1.4, anchor[1] - R * 2.6 - H * 0.06)
      const hangLen = Math.min(maxAllow, mix(minLen, maxLen, centerWeight) * rng.range(0.84, 1.12))
      tryLantern(anchor, R, hangLen, `${keyPrefix}_${i}`, centerWeight > 0.7 ? 5 : 3)
    }
  }

  if (plan === 'triarch') {
    // Three spaced braided root-towers arcing overhead into a vaulted 3-way cathedral dome + central chandelier!
    const rad = H * mix(0.35, 0.5, spread), apex = [0, H * 0.88, 0]
    const shoulders = []
    for (let i = 0; i < 3; i++) {
      const a = a0 + i / 3 * TAU + rng.range(-0.1, 0.1), out = [Math.cos(a), 0, Math.sin(a)]
      const side = [-out[2], 0, out[0]], footP = mul(out, rad)
      groundRoots(ctx.fork('tr' + i), m, stock, foot(r0 * 1.4, footP))
      const pts = curve([
        footP,
        add(mul(out, rad * 1.05), [0, H * 0.36, 0]),
        add(mul(out, rad * 0.62), add(mul(side, H * 0.05), [0, H * 0.76, 0])),
        apex,
      ], ctx.k(22, 10))
      const P = stalk(ctx, m, pts, r0 * 1.15, r0 * 0.42, {
        flexFn: t => flexY(pts[Math.min(pts.length - 1, Math.round(t * (pts.length - 1)))][1]),
        ph: PH, dark: 0.5, ribs: 7, glow: 0.2,
      })
      braidStrand(ctx, m, P, r0 * 1.15, r0 * 0.42, r0 * 0.24, {
        turns: 1.5, ph0: i * 2.1, flexFn: t => flexY(P[Math.min(P.length - 1, Math.round(t * (P.length - 1)))][1]), ph: PH,
      })
      shoulders.push(P[Math.round((P.length - 1) * 0.62)])
      const shTop = P[Math.round((P.length - 1) * 0.76)]
      leafSpray(ctx.fork('ts' + i), m, shTop, norm(add(UP, mul(out, 0.38))), H * 0.13, { pal, count: 6, flex: flexY(shTop[1]), phase: PH })
    }
    const kFrom = m.n
    graftCollar(ctx, m, frame(apex, UP), r0 * 1.38, r0 * 1.35, { pal, dark: 0.46, glow: 0.22, ribs: 9, sides: 10, sink: 0.5 })
    unifyStem(m, kFrom, apex, UP, { flex: flexY(apex[1]), phase: PH, swing: 0, span: 1 })

    tryLantern(mad(apex, DOWN, r0 * 0.4), H * 0.105, H * 0.2, 'king', 6)

    for (let i = 0; i < 3; i++) {
      const catP = addCatenary(shoulders[i], shoulders[(i + 1) % 3], H * (0.1 + 0.09 * droop), r0 * 0.3, ctx.k(16, 8))
      drapeLanterns(catP, 3, H * 0.048, H * 0.07, H * 0.15, 'tc' + i)
    }
  } else if (plan === 'cradle') {
    // Asymmetric tall sweeping braided tower + stout anchor buttress linked by double suspension spans; lanterns hang cleanly below catLo!
    const span = H * mix(0.68, 0.94, spread)
    const fA = mul(X, -span * 0.46), fB = mul(X, span * 0.46)
    groundRoots(ctx.fork('ca'), m, stock, foot(r0 * 1.55, fA))
    groundRoots(ctx.fork('cb'), m, stock, foot(r0 * 1.35, fB))
    const pA = curve([fA, add(mul(X, -span * 0.52), add(mul(Z, H * 0.06), [0, H * 0.46, 0])), add(mul(X, -span * 0.26), add(mul(Z, H * 0.03), [0, H * 0.86, 0])), add(mul(X, span * 0.08), [0, H * 0.94, 0])], ctx.k(24, 10))
    const pB = curve([fB, add(mul(X, span * 0.5), add(mul(Z, -H * 0.05), [0, H * 0.32, 0])), add(mul(X, span * 0.36), [0, H * 0.62, 0])], ctx.k(16, 8))
    const PA = stalk(ctx, m, pA, r0 * 1.25, r0 * 0.36, { flexFn: t => flexY(pA[Math.min(pA.length - 1, Math.round(t * (pA.length - 1)))][1]), ph: PH, dark: 0.48, ribs: 8, glow: 0.18 })
    const PB = stalk(ctx, m, pB, r0 * 1.08, r0 * 0.42, { flexFn: t => flexY(pB[Math.min(pB.length - 1, Math.round(t * (pB.length - 1)))][1]), ph: PH, dark: 0.5, ribs: 7, glow: 0.18 })
    braidStrand(ctx, m, PA, r0 * 1.25, r0 * 0.36, r0 * 0.24, { turns: 1.8, ph0: 0.4, flexFn: t => flexY(PA[Math.min(PA.length - 1, Math.round(t * (PA.length - 1)))][1]), ph: PH })
    braidStrand(ctx, m, PB, r0 * 1.08, r0 * 0.42, r0 * 0.22, { turns: 1.4, ph0: 2.1, flexFn: t => flexY(PB[Math.min(PB.length - 1, Math.round(t * (PB.length - 1)))][1]), ph: PH })

    const topA = PA[PA.length - 1], midA = PA[Math.round((PA.length - 1) * 0.64)], topB = PB[PB.length - 1], midB = PB[Math.round((PB.length - 1) * 0.72)]
    const catHi = addCatenary(topA, topB, H * (0.12 + 0.1 * droop), r0 * 0.38, ctx.k(20, 10))
    const catLo = addCatenary(midA, midB, H * (0.1 + 0.08 * droop), r0 * 0.3, ctx.k(18, 9))
    for (let s = 1; s <= 4; s++) {
      const t = s / 5, uP = catHi[Math.round(t * (catHi.length - 1))], lP = catLo[Math.round(t * (catLo.length - 1))]
      stalk(ctx, m, [uP, lerp(uP, lP, 0.5), lP], r0 * 0.18, r0 * 0.16, { flexFn: q => flexY(mix(uP[1], lP[1], q)), ph: PH, dark: 0.65, ribs: 4, inside: r0 * 0.22, sides: 5, glow: 0.3 })
    }
    drapeLanterns(catLo, 4, H * 0.056, H * 0.07, H * 0.16, 'crL')
    leafSpray(ctx.fork('crs1'), m, topA, UP, H * 0.15, { pal, count: 7, flex: flexY(topA[1]), phase: PH })
    leafSpray(ctx.fork('crs2'), m, topB, norm(add(UP, mul(X, 0.4))), H * 0.13, { pal, count: 6, flex: flexY(topB[1]), phase: PH })
  } else if (plan === 'cloister') {
    // Four organically arched braided piers curving into a vaulted sky-gallery ring + Gothic dome ribs + lantern curtain!
    const rad = H * mix(0.3, 0.42, spread), ringY = H * 0.78, waveA = H * 0.018
    const ringSegs = ctx.k(32, 16)
    const ringPts = Array.from({ length: ringSegs }, (_, i) => {
      const a = a0 + i / ringSegs * TAU
      return [Math.cos(a) * rad, ringY + Math.cos((a - a0) * 4) * waveA, Math.sin(a) * rad]
    })
    m.at()
    closedTube(m, ringPts, {
      keepRoot: true, sides: ctx.sides(8), radius: () => r0 * 0.52,
      section: a => 1 + 0.1 * Math.cos(a * 5),
      paint: (t, a, p) => m.root(p, UP, false).bind(flexY(p[1]), PH).flex(0).skin(0.32, 0.55).ink(pal.stemAt(0.45), 0.75).glow(pal.glow, 0.28 * lit),
    })
    const apex = [0, H * 0.94, 0]
    for (let i = 0; i < 4; i++) {
      const a = a0 + i / 4 * TAU, out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]]
      const footP = mul(out, rad * 1.24)
      const join = [Math.cos(a) * rad, ringY + waveA, Math.sin(a) * rad]
      groundRoots(ctx.fork('cl' + i), m, stock, foot(r0 * 1.25, footP))
      const pLeg = curve([
        footP,
        add(mul(out, rad * 1.28), add(mul(side, H * 0.04), [0, ringY * 0.35, 0])),
        add(mul(out, rad * 1.14), add(mul(side, -H * 0.02), [0, ringY * 0.72, 0])),
        join,
      ], ctx.k(18, 9))
      const P = stalk(ctx, m, pLeg, r0 * 1.05, r0 * 0.5, { flexFn: t => flexY(pLeg[Math.min(pLeg.length - 1, Math.round(t * (pLeg.length - 1)))][1]), ph: PH, dark: 0.5, ribs: 6, glow: 0.16 })
      braidStrand(ctx, m, P, r0 * 1.05, r0 * 0.5, r0 * 0.2, { turns: 1.5, ph0: i * 1.5, flexFn: t => flexY(P[Math.min(P.length - 1, Math.round(t * (P.length - 1)))][1]), ph: PH })
      const pRib = curve([join, add(mul(out, rad * 0.52), [0, H * 0.92, 0]), apex], ctx.k(12, 6))
      stalk(ctx, m, pRib, r0 * 0.38, r0 * 0.24, { flexFn: t => flexY(pRib[Math.min(pRib.length - 1, Math.round(t * (pRib.length - 1)))][1]), ph: PH, dark: 0.56, ribs: 5, inside: r0 * 0.4, sides: 6, glow: 0.25 })
    }
    tryLantern(apex, H * 0.088, H * 0.18, 'clKing', 6)
    const nL = Math.max(4, Math.round(8 * clamp(0.5 + ctx.detail * 0.5)))
    for (let i = 0; i < nL; i++) {
      const idx = Math.floor((i + 0.5) / nL * ringPts.length), p = ringPts[idx]
      tryLantern(p, H * 0.046, H * rng.range(0.14, 0.26), 'clL' + i, 3)
    }
  } else {
    // Viaduct: twin gnarled braided root-towers welding overhead + twin laterally offset suspension cables with non-overlapping lanterns!
    const span = H * mix(0.68, 0.96, spread), archTop = [0, H * 0.88, 0], deckW = H * 0.11
    const towers = []
    for (const s of [-1, 1]) {
      const fP = mul(X, s * span * 0.48)
      groundRoots(ctx.fork('vr' + s), m, stock, foot(r0 * 1.55, fP))
      const pts = curve([
        fP,
        add(mul(X, s * span * 0.54), [0, H * 0.42, 0]),
        add(mul(X, s * span * 0.34), add(mul(Z, s * H * 0.04), [0, H * 0.78, 0])),
        archTop,
      ], ctx.k(22, 10))
      const P = stalk(ctx, m, pts, r0 * 1.2, r0 * 0.44, {
        flexFn: t => flexY(pts[Math.min(pts.length - 1, Math.round(t * (pts.length - 1)))][1]),
        ph: PH, dark: 0.48, ribs: 8, glow: 0.18,
      })
      braidStrand(ctx, m, P, r0 * 1.2, r0 * 0.44, r0 * 0.24, {
        turns: 1.8, ph0: s > 0 ? 0.2 : 2.8, flexFn: t => flexY(P[Math.min(P.length - 1, Math.round(t * (P.length - 1)))][1]), ph: PH,
      })
      towers.push(P)
      const spurBase = P[Math.round((P.length - 1) * 0.68)]
      const spurEnd = add(spurBase, [X[0] * s * span * 0.24, H * 0.14, X[2] * s * span * 0.24])
      const sP = stalk(ctx, m, curve([spurBase, lerp(spurBase, spurEnd, 0.5), spurEnd], ctx.k(10, 5)), r0 * 0.46, r0 * 0.16, { flexFn: t => flexY(mix(spurBase[1], spurEnd[1], t)), ph: PH, dark: 0.55, inside: r0 * 0.5, sides: 7 })
      leafSpray(ctx.fork('vs' + s), m, sP[sP.length - 1], norm(add(UP, mul(X, s * 0.45))), H * 0.14, { pal, count: 6, flex: flexY(spurEnd[1]), phase: PH })
    }
    leafSpray(ctx.fork('vtop'), m, archTop, UP, H * 0.15, { pal, count: 7, flex: flexY(archTop[1]), phase: PH })

    // Twin parallel suspension catenaries offset in +Z and -Z (real 3D bridge deck!), bridged by braided cross-ribs.
    const a0P = towers[0][Math.round((towers[0].length - 1) * 0.62)]
    const b0P = towers[1][Math.round((towers[1].length - 1) * 0.62)]
    const cables = []
    for (const side of [-1, 1]) {
      const off = mul(Z, side * deckW)
      const startA = add(a0P, mul(off, 0.5)), startB = add(b0P, mul(off, 0.5))
      // Anchor brace from tower out to side cable
      stalk(ctx, m, [a0P, lerp(a0P, startA, 0.5), startA], r0 * 0.34, r0 * 0.28, { flexFn: () => flexY(a0P[1]), ph: PH, dark: 0.55, inside: r0 * 0.3, sides: 5 })
      stalk(ctx, m, [b0P, lerp(b0P, startB, 0.5), startB], r0 * 0.34, r0 * 0.28, { flexFn: () => flexY(b0P[1]), ph: PH, dark: 0.55, inside: r0 * 0.3, sides: 5 })
      const sag = H * (0.14 + 0.11 * droop)
      const pts = Array.from({ length: 21 }, (_, i) => {
        const t = i / 20, dip = Math.sin(t * Math.PI) * sag, bulge = Math.sin(t * Math.PI) * deckW * 0.55 * side
        return add(lerp(startA, startB, t), add(mul(Z, bulge), [0, -dip, 0]))
      })
      const cP = stalk(ctx, m, pts, r0 * 0.32, r0 * 0.32, {
        flexFn: t => flexY(pts[Math.min(20, Math.round(t * 20))][1]), ph: PH, dark: 0.6, ribs: 5, glow: 0.28, flare: 0.06, inside: r0 * 0.32, sides: 7,
      })
      braidStrand(ctx, m, cP, r0 * 0.32, r0 * 0.32, r0 * 0.14, { turns: 2.0, ph0: side, flexFn: t => flexY(cP[Math.min(cP.length - 1, Math.round(t * (cP.length - 1)))][1]), ph: PH })
      cables.push(cP)
    }
    // Braided cross-ribs tying the twin suspension cables into a living aerial walkway
    for (let r = 1; r <= 3; r++) {
      const t = r / 4, p1 = cables[0][Math.round(t * (cables[0].length - 1))], p2 = cables[1][Math.round(t * (cables[1].length - 1))]
      stalk(ctx, m, [p1, lerp(p1, p2, 0.5), p2], r0 * 0.16, r0 * 0.16, { flexFn: () => flexY(p1[1]), ph: PH, dark: 0.62, ribs: 4, inside: r0 * 0.2, sides: 5, glow: 0.26 })
    }
    drapeLanterns(cables[0], 3, H * 0.056, H * 0.08, H * 0.18, 'vL1')
    drapeLanterns(cables[1], 3, H * 0.052, H * 0.12, H * 0.22, 'vL2')
  }
  m.at()
}
