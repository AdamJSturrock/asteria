// Shared anatomy helpers for gaps-fungi: safe paths, watertight tubes/seals, weathered timber hosts, ground roots and mycelium pads.
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { fbm, noise } from '../core/noise.js'
import { ramp, tune } from '../core/color.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { deepRoots, ROOTS } from './roots.js'

export const UP = [0, 1, 0]
export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const tint = (c, k) => [clamp(c[0] * k), clamp(c[1] * k), clamp(c[2] * k)]
export const safeDir = (v, fb = UP) => { const l = len(v); return l > 1e-6 ? mul(v, 1 / l) : fb }
export const safeFrame = (o, y = UP, hint = null) => frame(o, safeDir(y), hint)

/** Close the base of a turned() profile with a buried root cone so it is watertight and never floats. */
export const rooted = (profile, d = 0.25) => (profile[0][0] > 1e-4 ? [[0, -d], ...profile] : profile)

/** Drop near-duplicate consecutive points so frames() and tube() never produce degenerate tangents. */
export function cleanPath(pts, eps = 1e-5) {
  const out = []
  for (const p of pts) if (!out.length || dist(p, out[out.length - 1]) > eps) out.push(p)
  if (out.length === 1) out.push([out[0][0], out[0][1] + Math.max(eps * 10, 0.005), out[0][2]])
  return out
}

/** Resample a polyline into n + 1 evenly spaced points along arc length. */
export function evenPath(pts, n = Math.max(4, pts.length - 1)) {
  const clean = cleanPath(pts), L = [0]
  for (let i = 1; i < clean.length; i++) L.push(L[i - 1] + dist(clean[i], clean[i - 1]))
  const total = L[L.length - 1] || 1, out = []
  for (let i = 0, j = 0; i <= n; i++) {
    const d = total * i / n
    while (j < clean.length - 2 && L[j + 1] < d) j++
    out.push(lerp(clean[j], clean[j + 1], clamp((d - L[j]) / ((L[j + 1] - L[j]) || 1))))
  }
  return out
}

/** Sample point and unit tangent along a polyline at t in 0..1. */
export function atPath(pts, t) {
  const n = pts.length - 1
  if (n <= 0) return { p: pts[0] ?? [0, 0, 0], d: UP }
  const f = clamp(t) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i
  return { p: lerp(pts[i], pts[i + 1], u), d: safeDir(sub(pts[Math.min(n, i + 1)], pts[Math.max(0, i)])) }
}

/** Closest point on a polyline (or array of { pts, flexAt, phase } segments), for welding parts onto a host stem without slip. */
export function nearestOnPaths(p, paths) {
  let bestD = Infinity, bestP = paths[0].pts[0], bestFlex = 0, bestPhase = 0
  for (const seg of paths) {
    const P = seg.pts, N = P.length - 1
    for (let i = 0; i < N; i++) {
      const a = P[i], b = P[i + 1]
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]
      const l2 = dx * dx + dy * dy + dz * dz || 1e-12
      const u = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy + (p[2] - a[2]) * dz) / l2)
      const qx = a[0] + dx * u, qy = a[1] + dy * u, qz = a[2] + dz * u
      const d = (p[0] - qx) ** 2 + (p[1] - qy) ** 2 + (p[2] - qz) ** 2
      if (d < bestD) {
        bestD = d
        bestP = [qx, qy, qz]
        const t = (i + u) / N
        bestFlex = seg.flexAt ? seg.flexAt(t) : 0
        bestPhase = seg.phase ?? 0
      }
    }
  }
  return { p: bestP, flex: bestFlex, phase: bestPhase }
}

/** Re-pivot every vertex written since `from` onto the nearest host stem centerline (part = 0) so touching parts breathe and sway as one. */
export function attachStem(m, from, paths) {
  const P = m.posA, R = m.rootA, B = m.bindA
  for (let i = from; i < m.n; i++) {
    const hit = nearestOnPaths([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], paths)
    const j = i * 7
    R[j] = hit.p[0]; R[j + 1] = hit.p[1]; R[j + 2] = hit.p[2]
    R[j + 3] = 0; R[j + 4] = 1; R[j + 5] = 0; R[j + 6] = 0
    B[i * 4] = hit.flex; B[i * 4 + 1] = hit.phase - Math.floor(hit.phase)
  }
}

/** Graceful curved stem path that stays safely above floor. */
export function growCurve(rng, base, dir, L, { goal = UP, pull = 1.4, wander = 0.25, steps = 12, floor = 0 } = {}) {
  const pts = [base], q = rng.range(0, TAU), f = rng.range(0.7, 1.5)
  let p = base, d = safeDir(dir)
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    d = safeDir(add(steer(d, goal, pull / steps * (0.4 + t * 0.9)), [Math.cos(q + t * 5 * f) * wander * 0.32, 0, Math.sin(q + t * 5 * f) * wander * 0.32]))
    p = mad(p, d, L / steps)
    if (p[1] < floor) p = [p[0], floor, p[2]]
    pts.push(p)
  }
  const clean = cleanPath(pts), fs = frames(clean), last = clean[clean.length - 1], prev = clean[clean.length - 2]
  return { pts: clean, fs, top: last, dir: safeDir(sub(last, prev)) }
}

/** Minimal foot skeleton so ROOTS can anchor custom-built fungi. */
export const foot = (r, p = [0, 0, 0]) => ({
  limbs: [{ nodes: [{ p, r, t: 0, flex: 0, phase: 0 }, { p: [p[0], p[1] + Math.max(0.02, r), p[2]], r, t: 0.1, flex: 0.1, phase: 0 }], depth: 0 }],
  tips: [],
})

/** Close any open boundary loop left in solid triangles since index t0 so ends stay watertight. */
export function seal(m, t0) {
  const L = m.solid, next = new Map(), count = new Map(), key = (a, b) => a < b ? a * 1e7 + b : b * 1e7 + a
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) { const k = key(L[t + e], L[t + (e + 1) % 3]); count.set(k, (count.get(k) ?? 0) + 1) }
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) { const a = L[t + e], b = L[t + (e + 1) % 3]; if (count.get(key(a, b)) === 1) next.set(a, b) }
  const done = new Set()
  for (const start of next.keys()) {
    if (done.has(start)) continue
    const loop = []; let a = start
    while (a !== undefined && !done.has(a)) { done.add(a); loop.push(a); a = next.get(a) }
    if (a !== start || loop.length < 3) continue
    const P = m.posA
    const c = [0, 1, 2].map(k => loop.reduce((s, i) => s + P[i * 3 + k], 0) / loop.length)
    let n = [0, 0, 0]
    for (let i = 0; i < loop.length; i++) {
      const p = loop[i], q = loop[(i + 1) % loop.length]
      n = add(n, cross([P[q * 3] - c[0], P[q * 3 + 1] - c[1], P[q * 3 + 2] - c[2]], [P[p * 3] - c[0], P[p * 3 + 1] - c[1], P[p * 3 + 2] - c[2]]))
    }
    if (len(n) < 1e-12) continue
    n = norm(n)
    const s0 = loop[0], j = m.v(c[0], c[1], c[2], 0, 1, 0)
    for (const [A, w] of [['inkA', 4], ['glowA', 4], ['skinA', 4], ['bindA', 4], ['rootA', 7]]) m[A].set(m[A].slice(s0 * w, s0 * w + w), j * w)
    m.posA.set(c, j * 3); m.norA.set(n, j * 3)
    for (let i = 0; i < loop.length; i++) L.push(j, loop[(i + 1) % loop.length], loop[i])
  }
}

/** Watertight solid tube: wraps tube() and seals any open start/end ring in m.solid. */
export function solidTube(m, path, opts) {
  const t0 = m.solid.length
  const base = tube(m, path, opts)
  seal(m, t0)
  return base
}

/** Stock roots re-pivoted onto the ground as stems and sealed watertight so they never drift or show open start rings. */
export function groundRoots(ctx, m, sk, { label = 'roots', share = 1, wood = false } = {}) {
  const from = m.n, t0 = m.solid.length, kind = ctx.genome.roots
  m.at().flex(0).glow()
  ROOTS[kind]({ ...ctx.fork(label), g: { ...ctx.g, rootCount: Math.max(2, Math.round((ctx.g.rootCount ?? 6) * share)) } }, m, sk)
  if (ctx.g.deep) deepRoots(ctx.fork('deep:' + label), m.at().flex(0).glow(), sk)
  seal(m, t0)
  const R = m.rootA, P = m.posA, I = m.inkA, G = m.glowA, S = m.skinA, still = kind === 'stilts'
  const W = wood && kind === 'sprawl' ? woodColours(ctx) : null
  for (let i = from; i < m.n; i++) {
    const j = i * 7
    R[j] = P[i * 3]; R[j + 1] = still ? P[i * 3 + 1] : 0; R[j + 2] = P[i * 3 + 2]
    R[j + 3] = 0; R[j + 4] = 1; R[j + 5] = 0; R[j + 6] = 0
    m.bindA[i * 4] = 0; m.bindA[i * 4 + 2] = 0
    if (W) {
      const k = i * 4, d = clamp(Math.hypot(P[i * 3], P[i * 3 + 2]) / Math.max(0.1, ctx.height * 0.45))
      const bc = W.bark(clamp(0.18 + d * 0.52))
      I[k] = mix(I[k], bc[0], 0.84); I[k + 1] = mix(I[k + 1], bc[1], 0.84); I[k + 2] = mix(I[k + 2], bc[2], 0.84)
      G[k + 3] *= 0.14; S[k] = 0.08; S[k + 1] = 0.14
    }
  }
}

/** Closed translucent glass tube along a path, with sealed start cone and rounded or pointed end cap. */
export function glassTube(m, path, { radius = () => 0.03, sides = 8, section = null, flat = 1, twist = 0, paint, cap = 'round', keepRoot = false } = {}) {
  const fs = path[0].o ? path : frames(cleanPath(path))
  if (!m.held && !keepRoot) m.root(fs[0].o, fs[0].y)
  const R = fs.map(f => radius(f.t))
  const rows = [{ f: { ...fs[0], o: mad(fs[0].o, fs[0].y, -R[0] * 0.35) }, r: 0, t: 0 }]
  for (let i = 0; i < fs.length; i++) rows.push({ f: fs[i], r: R[i], t: fs[i].t })
  if (cap === 'round') {
    const e = fs[fs.length - 1], r = R[R.length - 1]
    if (r > 1e-5) for (const [d, k] of [[0.55, 0.83], [0.9, 0.44], [1, 0]]) rows.push({ f: { ...e, o: mad(e.o, e.y, r * d) }, r: r * k, t: 1 })
  } else if (cap === 'point') {
    const e = fs[fs.length - 1], r = R[R.length - 1]
    rows.push({ f: { ...e, o: mad(e.o, e.y, r * 2) }, r: 0, t: 1 })
  } else {
    const e = fs[fs.length - 1], r = R[R.length - 1]
    rows.push({ f: { ...e, o: mad(e.o, e.y, r * 0.35) }, r: 0, t: 1 })
  }
  const nv = rows.length - 1
  return surface(m, sides, nv, (u, v) => {
    const { f, r, t } = rows[Math.round(v * nv)], a = u * TAU + twist * t, k = r * (section ? section(u * TAU, t) : 1)
    const c = Math.cos(a) * k, s = Math.sin(a) * k * flat
    return [f.o[0] + f.x[0] * c + f.z[0] * s, f.o[1] + f.x[1] * c + f.z[1] * s, f.o[2] + f.x[2] * c + f.z[2] * s]
  }, { loop: true, glass: true, paint: paint && ((u, v, p, n) => paint(rows[Math.round(v * nv)].t, u * TAU, p, n)) })
}

/** Weathered deadwood colour ramps tinted gently by the active palette (kept dark and quiet so alien fungi pop). */
const brown = (c, k, L) => [0.13 * L, 0.092 * L, 0.062 * L].map((x, i) => mix(x, c[i], k))
export const woodColours = ctx => ctx.once('gf-wood-col', r => {
  const p = ctx.pal, k = r.range(0.14, 0.28)
  return {
    bark: ramp([brown(tune(p.base, 0, 0.45), k, 0.32), brown(tune(p.stem, -0.14, 0.38), k, 0.64), brown(tune(p.top, -0.18, 0.32), k, 0.92)]),
    bare: ramp([brown(tune(p.rim, -0.35, 0.22), k * 0.45, 1.0), brown(tune(p.rim, -0.2, 0.18), k * 0.35, 1.55), brown(tune(p.thread, -0.15, 0.14), k * 0.25, 2.0)]),
    heart: ramp([brown(tune(p.base, -0.04, 0.55), 0.22, 0.52), brown(tune(p.rim, -0.25, 0.32), 0.2, 1.25)]),
    moss: ramp([tune(p.top, -0.22, 0.75), tune(p.top, -0.06, 0.85), tune(p.disc, -0.1, 0.68)]),
  }
})

/**
 * Closed, bark-fissured weathered deadwood trunk, log or bough built as a single solid stem anchored at `centre` (or `flexAt` spine).
 * Avoids running bright palette markings onto dead bark so the fungi stay the hero; splintered broken tops bevel organically.
 * Returns exact surface helpers { fs, pts, at(t), surf(t, a), radiusAt(t, a) } so fungi weld cleanly onto the bark.
 */
export function woodLimb(ctx, m, pts, radiusFn, {
  centre = [0, 0, 0], seed = 1, sides = 22, steps = 28, flat = 1, curveArc = 0,
  capStart = 'round', capEnd = 'broken', veinGlow = 0, flexAt = null, phase = 0.1,
} = {}) {
  const W = woodColours(ctx), pal = ctx.pal, H = ctx.height
  const P = evenPath(pts, ctx.k(steps, 10)), fs = frames(P), N = fs.length - 1, nu = ctx.k(sides, 10)
  const barkAt = (t, a) => {
    const f1 = Math.sin(a * 7 + t * 4.5 + seed) * 0.5 + 0.5
    const f2 = fbm(Math.cos(a) * 2.5 + seed, t * 7.2, Math.sin(a) * 2.5 + seed * 0.3, 3)
    const groove = smooth(-0.35, 0.35, f2) * (0.58 + 0.42 * f1)
    const bare = smooth(0.38, 0.54, fbm(Math.cos(a) * 1.3 + seed + 13, t * 3.0, Math.sin(a) * 1.3, 2))
    return { mul: 1 + 0.115 * groove * (1 - bare) - 0.035 * bare + 0.025 * Math.sin(a * 13 - t * 8), groove, bare }
  }
  const frameAt = t => {
    const u = clamp(t) * N, i = Math.min(N - 1, Math.floor(u)), k = u - i, A = fs[i], B = fs[i + 1]
    return {
      o: lerp(A.o, B.o, k),
      x: safeDir(lerp(A.x, B.x, k), A.x),
      y: safeDir(lerp(A.y, B.y, k), A.y),
      z: safeDir(lerp(A.z, B.z, k), A.z),
    }
  }
  // Optional C-curve bend across flattened bark slabs (`curveArc > 0`) for realistic peeled bark shields.
  const crossPt = (f, a, r) => {
    const ca = Math.cos(a), sa = Math.sin(a)
    const bend = curveArc ? -curveArc * r * (ca * ca - 0.5) : 0
    return add(mul(f.x, ca * r), mul(f.z, sa * r * flat + bend))
  }
  const surf = (t, a) => {
    const f = frameAt(t), b = barkAt(t, a), r = radiusFn(clamp(t)) * b.mul
    const p = add(f.o, crossPt(f, a, r))
    const dp = sub(crossPt(f, a + 0.04, r), crossPt(f, a - 0.04, r))
    const n = safeDir(cross(f.y, dp), safeDir(add(mul(f.x, Math.cos(a) * flat), mul(f.z, Math.sin(a)))))
    return { p, n, tS: f.y, tA: safeDir(dp), r, f }
  }
  const rows = []
  const r0 = radiusFn(0), r1 = radiusFn(1)
  if (capStart === 'round') {
    rows.push({ t: 0, off: -r0 * 0.34, rk: 0, cap: 1 }, { t: 0, off: -r0 * 0.22, rk: 0.68, cap: 1 })
  } else {
    rows.push({ t: 0, off: 0, rk: 0, cap: 1 }, { t: 0, off: 0, rk: 0.85, cap: 1 })
  }
  for (let i = 0; i <= N; i++) rows.push({ t: i / N, off: 0, rk: 1, cap: 0 })
  if (capEnd === 'broken') {
    // Organic angled sheared break with a single dominant splintered cheek rather than symmetrical twin peaks.
    rows.push({ t: 1, off: r1 * 0.08, rk: 0.92, cap: 2 }, { t: 1, off: r1 * 0.14, rk: 0.54, cap: 2 }, { t: 1, off: r1 * 0.12, rk: 0, cap: 2 })
  } else {
    rows.push({ t: 1, off: r1 * 0.42, rk: 0.8, cap: 2 }, { t: 1, off: r1 * 0.78, rk: 0.4, cap: 2 }, { t: 1, off: r1 * 0.92, rk: 0, cap: 2 })
  }
  const nv = rows.length - 1
  const shear = a => r1 * (0.48 * Math.cos(a + seed) + 0.16 * Math.sin(a * 3 - seed * 1.7) + 0.09 * Math.cos(a * 5 + seed))
  m.at()
  surface(m, nu, nv, (u, v) => {
    const q = rows[Math.round(v * nv)], a = u * TAU, f = frameAt(q.t), b = barkAt(q.t, a)
    const jag = q.cap === 2 && capEnd === 'broken' ? shear(a) * q.rk : (q.t > 0.84 && capEnd === 'broken' ? shear(a) * smooth(0.84, 1, q.t) : 0)
    const r = radiusFn(q.t) * (q.cap ? q.rk : b.mul)
    const p = add(mad(f.o, f.y, q.off + jag), crossPt(f, a, r))
    return [p[0], Math.max(-H * 0.012, p[1]), p[2]]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const q = rows[Math.round(v * nv)], a = u * TAU, b = barkAt(q.t, a), f = frameAt(q.t)
      const fl = flexAt ? flexAt(q.t) : 0
      const piv = flexAt ? f.o : centre
      let c
      if (q.cap) {
        const ring = 0.5 + 0.5 * Math.sin(q.rk * 16 + seed)
        c = W.heart(clamp(0.25 + (1 - q.rk) * 0.55 + ring * 0.2))
      } else {
        c = mixc(W.bark(0.26 + 0.44 * b.groove), W.bare(0.35 + 0.4 * (0.5 + 0.5 * Math.sin(a * 24 + q.t * 14))), b.bare)
        c = tint(c, 0.52 + 0.56 * b.groove)
      }
      const mycel = veinGlow > 0 && !q.cap ? smooth(0.32, 0.08, b.groove) * veinGlow * smooth(0.08, 0.85, q.t) : 0
      m.root(piv, UP, false).bind(fl, phase).flex(0).skin(0.08, 0.1)
      m.ink(c, ctx.ground(p) * (0.42 + 0.58 * b.groove))
      m.glow(pal.glow, mycel * ctx.lit)
    },
  })
  m.at()
  return { fs, pts: P, at: frameAt, surf, radiusAt: (t, a) => radiusFn(clamp(t)) * barkAt(clamp(t), a).mul }
}

/** Watertight low felted mycelium cushion and delicate glowing floor cords wrapping a foot on y = 0. */
export function myceliumPad(ctx, m, center, R, { cords = 5, reach = 1.9, glow = 0.35, dark = 0.85, seed = 1 } = {}) {
  const { rng, pal, height: H } = ctx
  m.at()
  const nu = ctx.k(24, 10), nv = 5
  // Closed CCW profile: bottom center -> bottom outer rim -> dome inward to top apex.
  const rows = [{ q: 0, y: 0 }, { q: 1, y: 0 }]
  for (let i = 0; i <= nv; i++) {
    const q = 1 - i / nv
    rows.push({ q, y: R * 0.24 * Math.cos(q * Math.PI * 0.5) ** 1.35 + 0.002 * H })
  }
  const N = rows.length - 1
  surface(m, nu, N, (u, v) => {
    const row = rows[Math.round(v * N)], a = u * TAU
    const lobe = 1 + 0.22 * Math.sin(a * 5 + seed) + 0.12 * Math.cos(a * 8 - seed * 2)
    const r = R * row.q * lobe
    return [center[0] + Math.cos(a) * r, row.y, center[2] + Math.sin(a) * r]
  }, {
    loop: true,
    paint: (u, v, p) => {
      const row = rows[Math.round(v * N)]
      m.root([p[0], 0, p[2]], UP, false).bind(0, 0).flex(0).skin(0.42, 0.22)
        .ink(tint(pal.stemAt(0.12 + (1 - row.q) * 0.3), dark), 0.5 + 0.4 * (1 - row.q))
        .glow(pal.glow, (1 - row.q) * glow * 0.45 * ctx.lit)
    },
  })
  const nC = ctx.count(cords)
  for (let i = 0; i < nC; i++) {
    const a0 = i / Math.max(1, nC) * TAU + rng.range(-0.35, 0.35)
    const L = R * reach * rng.range(0.65, 1.25), w = Math.max(H * 0.0032, R * 0.052), pts = []
    let a = a0, x = center[0] + Math.cos(a0) * R * 0.42, z = center[2] + Math.sin(a0) * R * 0.42
    const steps = ctx.k(9, 4)
    for (let j = 0; j <= steps; j++) {
      const t = j / steps
      pts.push([x, w * (0.65 - 0.35 * t) + 0.0015 * H, z])
      a += rng.range(-0.55, 0.55)
      x += Math.cos(a) * L / steps; z += Math.sin(a) * L / steps
    }
    solidTube(m, pts, {
      keepRoot: true, sides: 4, cap: 'point', flat: 0.6,
      radius: t => w * (1 - t * 0.78),
      paint: (t, ang, p) => m.root([p[0], 0, p[2]], UP, false).bind(0, 0).flex(0).skin(0.55, 0.35)
        .ink(pal.threadAt(0.2 + t * 0.75), 0.6 + 0.3 * t)
        .glow(pal.glow, glow * (1 - t * 0.7) * ctx.lit),
    })
  }
  m.at()
}
