// Shared anatomy helpers for fruit pass and alien fruit families: watertight shells, safe riding mounts, foliage, drops and roots.
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { limbTube } from './stems.js'
import { ride } from './ride.js'
import { deepRoots, ROOTS } from './roots.js'

export const UP = [0, 1, 0]
export const DOWN = [0, -1, 0]
export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const tint = (c, k) => [clamp(c[0] * k), clamp(c[1] * k), clamp(c[2] * k)]
export const outDir = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]
export const safeFrame = (o, y = UP, hint = null) => frame(o, len(y) > 1e-6 ? norm(y) : UP, hint)
/** Safe horizontal outward unit vector from c (never collapses near the Y axis). */
export const horizOut = (c, fallback = 0) => {
  const l = Math.hypot(c[0], c[2])
  return l > 1e-3 ? [c[0] / l, 0, c[2] / l] : [Math.cos(fallback), 0, Math.sin(fallback)]
}

// Watertight turned profiles: start and end at radius 0 so solid meshes never leave open rings.
export const CLOSED_BALL = [[0, 0], [0.58, 0.14], [0.94, 0.56], [1, 1], [0.84, 1.54], [0.46, 1.88], [0, 2]]
export const CLOSED_DROP = [[0, 0], [0.34, 0.25], [0.76, 0.85], [1, 1.55], [0.84, 2.3], [0.42, 3.1], [0, 3.7]]
export const CLOSED_SEED = [[0, 0], [0.55, 0.3], [0.92, 0.9], [0.72, 1.65], [0.32, 2.2], [0, 2.5]]
export const CLOSED_SPIKE = [[0, -0.35], [0.85, 0], [0.52, 0.95], [0.22, 1.9], [0, 2.6]]

/** Drop near-duplicate consecutive points (or frames) so frames() and tube() never divide by zero. */
export function cleanPath(pts, eps = 1e-5) {
  if (!pts?.length) return [[0, 0, 0], [0, eps * 10, 0]]
  if (pts[0]?.o) {
    const out = []
    for (const f of pts) if (!out.length || dist(f.o, out[out.length - 1].o) > eps) out.push(f)
    if (out.length === 1) { const f = out[0]; out.push({ ...f, o: mad(f.o, f.y, eps * 10), t: 1 }) }
    return out
  }
  const out = []
  for (const p of pts) if (!out.length || dist(p, out[out.length - 1]) > eps) out.push(p)
  if (out.length === 1) out.push([out[0][0], out[0][1] + eps * 10, out[0][2]])
  return out
}

/** Distance from point p to segment a-b. */
export function segDist(p, a, b) {
  const ab = sub(b, a), l2 = Math.max(1e-12, dot(ab, ab))
  return dist(p, mad(a, ab, clamp(dot(sub(p, a), ab) / l2)))
}

/** Clearance from p to the skin of every limb in limbs, skipping those in skip. */
export function limbGap(p, limbs, skip = null) {
  let d = 1e9
  for (const l of limbs) {
    if (l === skip) continue
    for (let k = 1; k < l.nodes.length; k++) d = Math.min(d, segDist(p, l.nodes[k - 1].p, l.nodes[k].p) - Math.max(l.nodes[k - 1].r, l.nodes[k].r))
  }
  return d
}

/** Create a skeleton limb from a polyline, carrying length, optional root flare and rhythm from parent node `from`. */
export function limbOf(G, pts, r0, r1, depth, from, tip = false, flare = 0) {
  const clean = cleanPath(pts)
  let L = from?.len ?? 0
  const ph = from?.phase ?? G.rng.next(), n = clean.length - 1
  const nodes = clean.map((p, i) => {
    if (i) L += dist(p, clean[i - 1])
    const u = i / n
    const r = mix(r0, r1, u) * (flare ? 1 + flare * Math.exp(-u * 11) : 1)
    return { p, r, len: L, phase: ph }
  })
  const l = { nodes, depth, dir: norm(sub(clean[n], clean[n - 1])) }
  G.limbs.push(l)
  if (tip) G.tips.push({ limb: l, node: nodes[n], p: clean[n], dir: l.dir, r: r1, depth })
  return l
}

/** Minimal foot skeleton so custom builds can call groundRoots(). */
export const foot = (r, p = [0, 0, 0]) => ({
  limbs: [{ nodes: [{ p, r, t: 0, flex: 0, phase: 0 }, { p: [p[0], p[1] + Math.max(0.02, r), p[2]], r, t: 0.1, flex: 0.1, phase: 0 }], depth: 0 }],
  tips: [],
})

/** Stock roots re-pivoted on the soil as stems so they swell with the tree and never slip. Supports multi-footed plants. */
export function groundRoots(ctx, m, sk, { label = 'roots', share = 1, feet = null } = {}) {
  const kind = ctx.genome.roots
  if (!kind || kind === 'none') return
  const list = feet?.length ? feet : [null]
  const per = share / Math.max(1, Math.sqrt(list.length))
  list.forEach((ft, idx) => {
    const from = m.n, t0 = m.solid.length
    const s = ft ? (ft.limb ? { limbs: [ft.limb], tips: [] } : foot(ft.r, ft.p)) : sk
    const c = ctx.fork(label + (idx ? idx : ''))
    m.at().flex(0).glow()
    ROOTS[kind]({ ...c, g: { ...ctx.g, rootCount: Math.max(2, Math.round((ctx.g.rootCount ?? 6) * per)) } }, m, s)
    if (ctx.g.deep && idx === 0) deepRoots(ctx.fork('deep' + label), m.at().flex(0).glow(), s)
    seal(m, t0)
    const R = m.rootA, P = m.posA, still = kind === 'stilts'
    for (let i = from; i < m.n; i++) {
      const j = i * 7
      R[j] = P[i * 3]; R[j + 1] = still ? P[i * 3 + 1] : 0; R[j + 2] = P[i * 3 + 2]
      R[j + 3] = 0; R[j + 4] = 1; R[j + 5] = 0; R[j + 6] = 0
    }
  })
}

/** Collect every grounded trunk/vine foot from a skeleton (depth 0 limbs whose first node sits on the floor). */
export function groundFeet(sk, H) {
  const feet = []
  for (const l of sk.limbs) {
    const n0 = l.nodes[0]
    if (n0 && n0.p[1] < H * 0.03 && !feet.some(f => dist(f.p, n0.p) < Math.max(f.r, n0.r) * 1.5)) feet.push({ p: [n0.p[0], 0, n0.p[2]], r: n0.r, limb: l })
  }
  return feet
}

/** Close any open solid rings written since index t0 so nothing ever leaves a see-through hole. */
export function seal(m, t0) {
  const L = m.solid, next = new Map(), count = new Map(), key = (a, b) => a < b ? a * 1e7 + b : b * 1e7 + a
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) { const k = key(L[t + e], L[t + (e + 1) % 3]); count.set(k, (count.get(k) ?? 0) + 1) }
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) { const a = L[t + e], b = L[t + (e + 1) % 3]; if (count.get(key(a, b)) === 1) next.set(a, b) }
  const P = m.posA, done = new Set()
  for (const start of next.keys()) {
    if (done.has(start)) continue
    const loop = []; let a = start
    while (a !== undefined && !done.has(a)) { done.add(a); loop.push(a); a = next.get(a) }
    if (a !== start || loop.length < 3) continue
    const c = [0, 1, 2].map(k => loop.reduce((s, i) => s + P[i * 3 + k], 0) / loop.length)
    let n = [0, 0, 0]
    for (let i = 0; i < loop.length; i++) {
      const p = loop[i], q = loop[(i + 1) % loop.length]
      n = add(n, cross([P[q * 3] - c[0], P[q * 3 + 1] - c[1], P[q * 3 + 2] - c[2]], [P[p * 3] - c[0], P[p * 3 + 1] - c[1], P[p * 3 + 2] - c[2]]))
    }
    if (len(n) < 1e-12) continue
    n = norm(n); const s0 = loop[0], j = m.v(c[0], c[1], c[2], 0, 1, 0)
    for (const [A, w] of [['inkA', 4], ['glowA', 4], ['skinA', 4], ['bindA', 4], ['rootA', 7]]) m[A].set(m[A].slice(s0 * w, s0 * w + w), j * w)
    m.posA.set(c, j * 3); m.norA.set(n, j * 3)
    for (let i = 0; i < loop.length; i++) L.push(j, loop[(i + 1) % loop.length], loop[i])
  }
}

/** Watertight tube: closes both ends cleanly so solid stalks never report open edges. */
export function sealedTube(m, pts, opts = {}) {
  const clean = cleanPath(pts), t0 = m.solid.length
  tube(m, clean, { cap: 'round', ...opts })
  if (!opts.thin) seal(m, t0)
}

/** Alien seasonal ripeness curve: 0 Flush (green), 1 Bloom (ripening), 2 Spore (peak split & glow), 3 Dormant (spent). */
export function seasonRipeness(s) {
  const stops = [0.18, 0.58, 1.0, 0.36], q = ((s % 4) + 4) % 4, i = Math.floor(q), t = smooth(0.25, 1, q - i)
  return mix(stops[i], stops[(i + 1) % 4], t)
}

/** Effective ripeness for a plant, combining its genome dial with seasonal state when present. */
export function ripenessOf(ctx, fallback = 0.72) {
  const base = clamp(ctx.g.ripeness ?? fallback, 0, 1)
  const s = ctx.genome.world?.season ?? ctx.genome.season
  return s == null ? base : clamp(base * 0.45 + seasonRipeness(s) * 0.65, 0, 1)
}

/** Ripeness-driven skin colour: unripe leaf-green shifting to deep saturated blush/disc as ripeness rises. */
export function ripeTone(pal, ripe, v = 0.5, side = 0.5, unripe = null, target = null) {
  const raw = unripe ?? pal.leafAt(clamp(0.18 + v * 0.32))
  const full = target ?? mixc(pal.backAt(clamp(0.22 + v * 0.36 + side * 0.16)), pal.discAt(clamp(0.28 + v * 0.34 + side * 0.16)), 0.45)
  return mixc(raw, full, smooth(0.08, 0.82, ripe + side * 0.16 - 0.08))
}

/** Deep saturated jewel tint for translucent glass skins so they stay rich instead of chalky white. */
export const glassTint = (pal, ripe, v = 0.5, side = 0.5) => tint(mixc(pal.backAt(clamp(0.18 + v * 0.3)), ripeTone(pal, ripe, v, side), 0.78), 0.64)

/** Build a tree skeleton's woody limbs as watertight part = 0 stems with optional bark flutes or horizontal cherry bands. */
export function barkLimbs(ctx, m, limbs, { ribs = 6, band = 0, dark = 1, glow = 0.15, pale = 0 } = {}) {
  const { pal, lit } = ctx
  m.skin(0.22, band ? 0.65 : 0.4)
  for (const l of limbs) {
    const sides = l.depth === 0 ? 12 : l.depth === 1 ? 8 : 5, t0 = m.solid.length
    limbTube(ctx, m, l, {
      sides, dense: l.depth > 1 ? 1.5 : 2,
      section: ribs ? (a, t) => 1 + 0.07 * Math.sin(a * ribs + t * 8) : undefined,
      color: (t, T, a) => {
        let c = pal.stemAt(clamp(0.08 + T * 0.72))
        if (pale > 0) c = mixc(c, [0.58, 0.56, 0.53], pale)
        c = tint(c, dark * (ribs ? 0.85 + 0.15 * Math.sin(a * ribs + t * 8) : 1))
        if (band > 0) { const b = smooth(0.86, 0.98, Math.abs(Math.sin(T * 72 + Math.sin(a * 2) * 0.4))); c = mixc(c, pal.rim, b * band * 0.55) }
        return c
      },
      glow: glow > 0 ? (t, T, a) => {
        const g = band > 0 ? smooth(0.88, 0.99, Math.abs(Math.sin(T * 72))) * glow : smooth(-0.7, -1, Math.sin(a * ribs + t * 8)) * glow
        return [pal.glow, g * lit]
      } : undefined,
    })
    seal(m, t0)
  }
}

/** Wrap a hanging fruit (stalk + calyx + body + inner seeds + drop) into one unified part riding its attach point. */
export function hangFruit(m, attachP, axis, flex, stemPh, span, swing, ph, fn) {
  const ax = len(axis) > 1e-6 ? norm(axis) : DOWN
  m.at().bind(flex, stemPh).root(attachP, ax, true)
  m.held = true
  ride(m, p => {
    // Only vertices forward of attachP along ax swing; the buried stalk collar stays locked to the bark.
    const d = clamp(dot(sub(p, attachP), ax) / Math.max(1e-4, span))
    return [swing, d, ph, attachP, flex, stemPh]
  }, fn)
  m.held = false
  m.at()
}

/** Spatial vertex grid over a PlantMesh: snaps mounts onto exact bark vertices and prevents any part brushing another piece. */
export class MeshGrid {
  constructor(m, H) {
    this.m = m
    this.cell = Math.max(H * 0.018, 1e-4)
    this.map = new Map()
    this.indexed = 0
    this.sync()
  }
  key(i, j, k) { return ((i * 73856093) ^ (j * 19349663) ^ (k * 83492791)) | 0 }
  sync() {
    const P = this.m.posA, c = this.cell, map = this.map
    for (let i = this.indexed; i < this.m.n; i++) {
      const h = this.key(Math.floor(P[i * 3] / c), Math.floor(P[i * 3 + 1] / c), Math.floor(P[i * 3 + 2] / c))
      const l = map.get(h); l ? l.push(i) : map.set(h, [i])
    }
    this.indexed = this.m.n
  }
  /** True when no vertex below ignoreFrom lies within rad of p, except inside skipR of skipP. */
  clear(p, rad, skipP = null, skipR = 0, ignoreFrom = 1e9) {
    const P = this.m.posA, c = this.cell, K = Math.ceil(rad / c)
    const cx = Math.floor(p[0] / c), cy = Math.floor(p[1] / c), cz = Math.floor(p[2] / c)
    const r2 = rad * rad, s2 = skipR * skipR
    for (let dx = -K; dx <= K; dx++) for (let dy = -K; dy <= K; dy++) for (let dz = -K; dz <= K; dz++) {
      const list = this.map.get(this.key(cx + dx, cy + dy, cz + dz)); if (!list) continue
      for (let q = 0; q < list.length; q++) {
        const i = list[q]
        if (i >= ignoreFrom) continue
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]
        const d2 = (x - p[0]) ** 2 + (y - p[1]) ** 2 + (z - p[2]) ** 2
        if (d2 >= r2) continue
        if (skipP && (x - skipP[0]) ** 2 + (y - skipP[1]) ** 2 + (z - skipP[2]) ** 2 < s2) continue
        return false
      }
    }
    return true
  }
  /** Snap target onto the exact nearest stiff stem vertex in [minIdx, maxIdx) within maxR. */
  snapStem(target, maxR, minIdx = 0, maxIdx = this.m.n) {
    const P = this.m.posA, R = this.m.rootA, B = this.m.bindA, c = this.cell
    const K = Math.ceil(maxR / c), cx = Math.floor(target[0] / c), cy = Math.floor(target[1] / c), cz = Math.floor(target[2] / c)
    let best = maxR * maxR, hit = -1
    for (let k = 0; k <= K; k++) {
      for (let dx = -k; dx <= k; dx++) for (let dy = -k; dy <= k; dy++) for (let dz = -k; dz <= k; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) !== k) continue
        const list = this.map.get(this.key(cx + dx, cy + dy, cz + dz)); if (!list) continue
        for (let q = 0; q < list.length; q++) {
          const i = list[q]
          if (i < minIdx || i >= maxIdx || R[i * 7 + 6] !== 0 || B[i * 4 + 2] > 1e-5) continue
          const d2 = (P[i * 3] - target[0]) ** 2 + (P[i * 3 + 1] - target[1]) ** 2 + (P[i * 3 + 2] - target[2]) ** 2
          if (d2 < best) { best = d2; hit = i }
        }
      }
      if (hit >= 0 && Math.sqrt(best) <= k * c) break
    }
    if (hit < 0) return null
    const p = [P[hit * 3], P[hit * 3 + 1], P[hit * 3 + 2]]
    const center = [R[hit * 7], R[hit * 7 + 1], R[hit * 7 + 2]]
    return { i: hit, p, center, flex: B[hit * 4], phase: B[hit * 4 + 1] }
  }
  /** True when every vertex written since `from` keeps `gap` clear of earlier vertices outside `skipR` of `skipP`. */
  fitAdded(from, gap, skipP, skipR, minY = -1e9) {
    const P = this.m.posA, s2 = skipR * skipR
    for (let i = from; i < this.m.n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]
      if (y < minY) return false
      if (skipP && (x - skipP[0]) ** 2 + (y - skipP[1]) ** 2 + (z - skipP[2]) ** 2 < s2) continue
      if (!this.clear([x, y, z], gap, skipP, skipR, from)) return false
    }
    return true
  }
}

/** Buried stalk entry slightly inside a snapped bark surface vertex, staying within the safe joint collar. */
export function stalkStart(snap, H) {
  const d = dist(snap.p, snap.center)
  if (d < 1e-5) return snap.p
  return lerp(snap.p, snap.center, Math.min(0.42, (H * 0.007) / d))
}

/** Build a part via fn(), rolling back cleanly if any vertex brushes earlier geometry outside the joint collar. */
export function placePart(m, grid, attachP, skipR, gap, fn, minY = -1e9) {
  const from = m.n, lens = [m.solid.length, m.veil.length, m.clear.length]
  fn()
  if (!grid.fitAdded(from, gap, attachP, skipR, minY)) {
    m.n = from; m.solid.length = lens[0]; m.veil.length = lens[1]; m.clear.length = lens[2]
    m.at().thin(false).glass(false).flex(0).glow()
    return false
  }
  grid.sync()
  return true
}

/** Wrap a seated fruit (on trunk, bough or crown top) into one rigid-sway part riding its attach point. */
export function sitFruit(m, attachP, axis, flex, stemPh, fn) {
  const ax = len(axis) > 1e-6 ? norm(axis) : UP
  const from = m.n
  m.at().bind(flex, stemPh).root(attachP, ax, true)
  m.held = true
  fn()
  m.held = false
  const R = m.rootA, B = m.bindA, S = m.skinA
  for (let i = from; i < m.n; i++) {
    const j = i * 7
    R[j] = attachP[0]; R[j + 1] = attachP[1]; R[j + 2] = attachP[2]
    R[j + 3] = ax[0]; R[j + 4] = ax[1]; R[j + 5] = ax[2]; R[j + 6] = 1
    B[i * 4] = flex; B[i * 4 + 1] = stemPh; B[i * 4 + 2] = 0; S[i * 4 + 3] = 0
  }
  m.at()
}

/** Test that sphere (c, r) stays clear of the ground, other placed fruits, and all limbs except near attachP. */
export function fruitFits(c, r, placed, limbs, H, { skipLimb = null, skipP = null, skipR = 0, minY = H * 0.04 } = {}) {
  if (c[1] - r < minY) return false
  for (const q of placed) if (dist(q.c, c) < q.r + r + H * 0.01) return false
  for (const l of limbs) {
    for (let k = 1; k < l.nodes.length; k++) {
      const a = l.nodes[k - 1], b = l.nodes[k]
      if (l === skipLimb && skipP && (dist(a.p, skipP) < skipR || dist(b.p, skipP) < skipR)) continue
      if (segDist(c, a.p, b.p) < r + Math.max(a.r, b.r) + H * 0.008) return false
    }
  }
  return true
}

/** Internal pith column joining seeds/cores inside a clear fruit to its stalk entry so nothing ever floats. */
export function innerCore(ctx, m, y0, y1, r, lit = 0.5) {
  const { pal } = ctx, h = Math.max(0.05, y1 - y0)
  turned(m, [0, y0, 0], UP, 1, [[0, 0], [r, h * 0.08], [r * 0.72, h * 0.5], [r * 0.9, h * 0.92], [0, h]], {
    sides: ctx.sides(5),
    paint: v => m.skin(0.65, 0.7).ink(pal.stemAt(0.7 + v * 0.25)).glow(pal.glow2, (0.75 - v * 0.45) * lit * ctx.lit),
  })
}

/** Glowing viscous nectar drip hanging straight down from a ripe fruit tip (in current local frame or world). */
export function nectarDrop(ctx, m, o, dir, r, { glow = 0.95, glass = false } = {}) {
  const { pal, lit } = ctx
  if (glass) m.glass(true)
  turned(m, o, dir, r, CLOSED_DROP, {
    sides: ctx.sides(6),
    paint: v => m.skin(glass ? 0.85 : 0.75, 1, 0.25).ink(mixc(pal.rim, pal.tip, v)).glow(pal.glow2, (0.45 + 0.55 * v) * glow * lit),
  })
  if (glass) m.glass(false)
}

/** Small star of sepals/calyx teeth (thin, two-sided) at a fruit's stalk or flower end. */
export function calyxStar(ctx, m, o, dir, r, { n = 5, spread = 0.65, len: L = 1.6, glow = 0.25, col = null } = {}) {
  const { pal, lit } = ctx, f = safeFrame(o, dir), baseCol = col ?? pal.leafAt(0.22)
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, out = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), side = cross(f.y, out)
    surface(m, 2, 4, (u, v) => {
      const s = (u - 0.5) * 2, w = r * 0.34 * Math.sin(Math.PI * (0.12 + v * 0.88)) ** 0.7 * (1 - v * 0.5)
      const rad = r * (0.12 + v * L * spread + v * v * L * 0.2), h = r * (v * L * (1 - spread * 0.45) - v * v * L * 0.25)
      return add(o, add(mul(out, rad), add(mul(side, s * w), mul(f.y, h))))
    }, {
      thin: true,
      paint: (u, v) => m.skin(0.5, 0.45).ink(mixc(baseCol, pal.rim, v * 0.35), 0.6 + 0.4 * v).glow(pal.glow, v * v * glow * lit),
    })
  }
}

/** Simple veined oval/lance leaf (thin, two-sided) growing along +y of frame f, face +z. stem: true keeps dense canopies tear-free. */
export function fruitLeaf(ctx, m, f, L, W, { cup = 0.2, curl = 0.28, serr = 0, tone = 0, glow = 0.1, flex = 0.12, ph = 0, stem = true, pin = null } = {}) {
  const { pal, lit } = ctx
  m.at(f, 1)
  if (!stem && pin) m.anchor(pin[0], pin[1])
  surface(m, ctx.k(3, 2), ctx.k(5, 3), (u, v) => {
    const x = (u - 0.5) * 2, env = Math.sin(Math.PI * Math.min(1, 0.05 + v * 0.94)) ** 0.72
    const w = W * 0.5 * env * (serr ? 1 + serr * Math.sin(v * 34) : 1)
    return [x * w, v * L, Math.abs(x) ** 1.5 * w * cup + curl * v * v * L * 0.22]
  }, {
    thin: true,
    paint: (u, v, p) => {
      const x = Math.abs(u - 0.5) * 2, mid = 1 - smooth(0, 0.22, x)
      // Root on the blade itself so leaves flutter in wind without ballooning sideways or perturbing nearby mounts.
      if (stem) m.root(p, UP, false)
      m.flex(flex * L, v, ph).skin(0.58, 0.65).ink(tint(pal.leafAt(clamp(0.14 + tone + v * 0.44 + x * 0.12)), 0.78 + 0.22 * mid), 0.62 + 0.38 * v).glow(pal.glow, mid * v * glow * lit)
    },
  })
  m.at()
}

/** Palmate lobed leaf (grape, fig, passionfruit, kiwi) growing along +y of frame f, face +z. */
export function lobedLeaf(ctx, m, f, size, { lobes = 5, depth = 0.45, cup = 0.18, tone = 0, glow = 0.14, flex = 0.12, ph = 0, stem = true, pin = null } = {}) {
  const { pal, lit } = ctx, Th = Math.PI * 0.86
  const lobe = th => Math.abs(Math.cos(th / Th * Math.PI * lobes * 0.5))
  m.at(f, size)
  if (!stem && pin) m.anchor(pin[0], pin[1])
  surface(m, ctx.k(lobes * 4, 9), ctx.k(5, 3), (u, v) => {
    const th = (u - 0.5) * 2 * Th, R = (0.45 + 0.55 * Math.cos(th * 0.5)) * (1 - depth + depth * lobe(th) ** 0.55)
    const r = v * R * 0.62, x = Math.sin(th) * r, y = Math.cos(th) * r + 0.04 * smooth(0, 0.35, v)
    return [x, y, cup * r * r * 1.4 - 0.1 * y * y]
  }, {
    thin: true,
    paint: (u, v, p) => {
      const th = (u - 0.5) * 2 * Th, vein = lobe(th) ** 40
      if (stem) m.root(p, UP, false)
      m.flex(flex, v, ph).skin(0.64, 0.55).ink(mixc(pal.leafAt(clamp(0.2 + tone + v * 0.26)), pal.rim, vein * 0.32), 0.62 + 0.38 * v).glow(pal.glow, vein * glow * lit)
    },
  })
  m.at()
}

/**
 * Watertight thick-walled split fruit cup (outer rind -> cut wall rim -> hollow interior).
 * Opens round +y of local space by `openAngle` (0..1.5 rad); when openAngle <= 0.05 draws a closed whole orb.
 * shape(a, phi) -> radius multiplier; paint({ zone, s, a, phi, p }) sets brush (zone: 0 outer, 1 rim, 2 inner).
 */
export function splitHull(m, nu, nvA, nvB, nvC, { openAngle = 0.9, thick = 0.18, stretch = 1, shape = null, paint }) {
  if (openAngle <= 0.06) {
    surface(m, nu, Math.max(8, nvA), (u, v) => {
      const a = u * TAU, phi = v * Math.PI, r = shape ? shape(a, phi) : 1
      return [Math.cos(a) * Math.sin(phi) * r, -Math.cos(phi) * r * stretch, Math.sin(a) * Math.sin(phi) * r]
    }, { loop: true, paint: (u, v, p) => paint({ zone: 0, s: v, a: u * TAU, phi: v * Math.PI, p }) })
    return
  }
  const rows = []
  for (let i = 0; i <= nvA; i++) rows.push({ zone: 0, s: i / nvA })
  for (let i = 1; i <= nvB; i++) rows.push({ zone: 1, s: i / nvB })
  for (let i = 1; i <= nvC; i++) rows.push({ zone: 2, s: i / nvC })
  const nv = rows.length - 1, pr0 = Math.PI - clamp(openAngle, 0.18, 1.55)
  const evalAt = (u, v) => {
    const a = u * TAU, row = rows[Math.round(v * nv)], pr = pr0
    const rRim = shape ? shape(a, pr) : 1
    let phi, r
    if (row.zone === 0) { phi = row.s * pr; r = shape ? shape(a, phi) : 1 }
    else if (row.zone === 1) { phi = pr + 0.025 * Math.sin(row.s * Math.PI); r = mix(rRim, rRim * (1 - thick), row.s) }
    else { phi = (1 - row.s) * pr; r = mix(rRim * (1 - thick), (shape ? shape(a, phi) : 1) * (1 - thick), smooth(0, 0.35, row.s)) }
    return { p: [Math.cos(a) * Math.sin(phi) * r, -Math.cos(phi) * r * stretch, Math.sin(a) * Math.sin(phi) * r], row, a, phi }
  }
  surface(m, nu, nv, (u, v) => evalAt(u, v).p, {
    loop: true,
    paint: (u, v) => { const q = evalAt(u, v); paint({ zone: q.row.zone, s: q.row.s, a: q.a, phi: q.phi, p: q.p }) },
  })
}

/** Natural foliage canopy along twigs: organic alternating sprays on upper sides + soft tip rosette, leaving hanging fruit clear below. */
export function foliageCanopy(ctx, m, limbs, L, W, { per = 4, serr = 0, cup = 0.22, curl = 0.35, glow = 0.08, tone = 0, spread = 0.75 } = {}) {
  const count = Math.max(2, ctx.count(per))
  for (const l of limbs) {
    const n = l.nodes.length
    if (n < 2) continue
    for (let k = 0; k < count; k++) {
      const frac = mix(0.22, 0.94, k / Math.max(1, count - 1)), idx = Math.min(n - 1, Math.max(1, Math.round(frac * (n - 1))))
      const nd = l.nodes[idx], prev = l.nodes[idx - 1], dir = norm(sub(nd.p, prev.p))
      const side = norm(cross(dir, UP).some(v => Math.abs(v) > 1e-4) ? cross(dir, UP) : perp(dir))
      const h = (k * 0.618 + nd.phase * 5) % 1
      const sc = mix(1.18, 0.76, frac) * (0.86 + 0.3 * h)
      m.bind(nd.flex, nd.phase)
      for (const sgn of [-1, 1]) {
        const upBias = 0.48 + 0.34 * ((h + (sgn > 0 ? 0.37 : 0)) % 1), lat = spread * (0.78 + 0.42 * ((h * 2.1 + (sgn > 0 ? 0.5 : 0)) % 1))
        const ld = norm(add(mul(dir, 0.48 + 0.22 * (1 - frac)), add(mul(side, sgn * lat), [0, upBias, 0])))
        const hint = norm(cross(ld, UP).some(v => Math.abs(v) > 1e-4) ? cross(ld, UP) : side)
        fruitLeaf(ctx, m, safeFrame(mad(nd.p, UP, nd.r * 0.4), ld, hint), L * sc, W * sc, { cup, curl: curl * (0.8 + 0.4 * h), serr, tone: tone + (sgn > 0 ? 0.05 : -0.02), glow, flex: 0.14, ph: nd.phase + k * 0.11 + (sgn > 0 ? 0.05 : 0), stem: true })
      }
    }
    const e = l.nodes[n - 1], side = norm(cross(l.dir, UP).some(v => Math.abs(v) > 1e-4) ? cross(l.dir, UP) : perp(l.dir))
    m.bind(e.flex, e.phase)
    for (let i = 0; i < 3; i++) {
      const off = (i - 1) * 0.68, ld = norm(add(mul(l.dir, 0.72), add(mul(side, off), [0, 0.42 + (i === 1 ? 0.18 : 0), 0])))
      const hint = norm(cross(ld, UP).some(v => Math.abs(v) > 1e-4) ? cross(ld, UP) : side)
      fruitLeaf(ctx, m, safeFrame(e.p, ld, hint), L * (i === 1 ? 0.88 : 0.76), W * (i === 1 ? 0.88 : 0.76), { cup, curl: curl * 0.85, serr, tone: tone + i * 0.03, glow, flex: 0.15, ph: e.phase + 0.2 + i * 0.09, stem: true })
    }
  }
}

/** Lush rosette of leaves at a twig tip (stem: true so overlapping crowns stay tear-free in wind and beating). */
export function leafRosette(ctx, m, o, dir, n, L, W, { flex = 0, ph = 0, tone = 0, curl = 0.35, cup = 0.22, serr = 0, glow = 0.08 } = {}) {
  const f = safeFrame(o, dir)
  m.bind(flex, ph)
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + ph * 6, d = norm(add(mul(f.y, 0.45), add(mul(f.x, Math.cos(a)), add(mul(f.z, Math.sin(a)), [0, 0.25, 0]))))
    const lf = safeFrame(o, d, cross(d, UP).some(v => Math.abs(v) > 1e-4) ? cross(d, UP) : f.x)
    const sc = 0.78 + 0.38 * ((i * 0.618) % 1)
    fruitLeaf(ctx, m, lf, L * sc, W * sc, { cup, curl, serr, tone, glow, flex: 0.14, ph: ph + i * 0.09, stem: true })
  }
}

/** Small 5-petalled starry blossom (used on strawberry, citrus, pomegranate, cherry) sharing one pivot. */
export function tinyBlossom(ctx, m, o, dir, r, { petals = 5, flex = 0, ph = 0, col = null, glow = 0.45 } = {}) {
  const { pal, lit } = ctx, f = safeFrame(o, dir), cP = col ?? pal.rim
  m.at(f, r).bind(flex, ph)
  for (let i = 0; i < petals; i++) {
    const a = i / petals * TAU, out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
    surface(m, 3, 4, (u, v) => {
      const s = (u - 0.5) * 2, w = 0.42 * Math.sin(Math.PI * (0.1 + v * 0.88)) ** 0.7
      const rad = 0.1 + v * 0.9, y = 0.18 * Math.sin(v * Math.PI * 0.8) + s * s * 0.12 * v
      return [out[0] * rad + side[0] * s * w, y, out[2] * rad + side[2] * s * w]
    }, {
      thin: true,
      paint: (u, v) => m.flex(0.08, v, ph).skin(0.82, 0.55).ink(mixc(pal.throat, cP, smooth(0, 0.55, v)), 0.75 + 0.25 * v).glow(pal.glow, (1 - v) ** 2 * glow * lit),
    })
  }
  turned(m, [0, 0, 0], UP, 0.22, CLOSED_BALL, {
    sides: 5,
    paint: v => m.flex(0).skin(0.6, 0.8).ink(pal.tip).glow(pal.glow2, (0.5 + 0.5 * v) * glow * lit),
  })
  m.at()
}
