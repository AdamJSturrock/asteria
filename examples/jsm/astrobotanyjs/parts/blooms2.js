// Shared geometry, motion and colour primitives for the blooms2 flower families.
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU, toWorld } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { oklch, ramp, tune } from '../core/color.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { deepRoots, ROOTS } from './roots.js'

export const UP = [0, 1, 0]
export const WORLD = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const tint = (c, k) => [clamp(c[0] * k), clamp(c[1] * k), clamp(c[2] * k)]
export const outDir = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]
export const nodDir = (d, k) => steer(d, norm([d[0], 0.001, d[2]]), k)

/** Right-handed orthonormal frame safe against zero or parallel hints. */
export function safeFrame(o, y = UP, hint = null) {
  const l = len(y), yy = l > 1e-6 ? mul(y, 1 / l) : UP
  return frame(o, yy, hint)
}

/** Frame leaving head frame f at azimuth a, tilted away from f.y by tilt, at offset radius r and height h. Inner face (+z) looks toward axis. */
export function aroundFrame(f, a, tilt, r = 0, h = 0, roll = 0) {
  const c = Math.cos(a), s = Math.sin(a)
  const rad = add(mul(f.x, c), mul(f.z, s))
  const y = norm(add(mul(f.y, Math.cos(tilt)), mul(rad, Math.sin(tilt))))
  let x = add(mul(f.x, -s), mul(f.z, c)), z = cross(x, y)
  if (roll) { x = rotate(x, y, roll); z = rotate(z, y, roll) }
  return { o: add(f.o, add(mul(rad, r), mul(f.y, h))), x, y, z }
}

/** Right-handed frame growing along +y = dir with +z facing toward `face`. */
export function facingFrame(o, dir, face = UP) {
  const y = norm(dir)
  let x = cross(y, face)
  if (len(x) < 1e-4) x = perp(y)
  x = norm(x)
  return { o, x, y, z: cross(x, y) }
}

/** Right-handed frame looking forward along D with dorsal (+z) as close to `dorsal` as possible. */
export function faceFrame(o, D, dorsal = UP) {
  const y = norm(D)
  let z = sub(dorsal, mul(y, dot(dorsal, y)))
  if (len(z) < 1e-4) z = perp(y)
  z = norm(z)
  return { o, x: cross(y, z), y, z }
}

/** Drop near-duplicate consecutive points so frames() and tube() never divide by zero. */
export function cleanPath(pts, eps = 1e-5) {
  const out = []
  for (const p of pts) if (!out.length || dist(p, out[out.length - 1]) > eps) out.push(p)
  if (out.length === 1) out.push([out[0][0], out[0][1] + eps * 10, out[0][2]])
  return out
}

/** Resample a polyline to n + 1 evenly spaced points by arc length. */
export function evenPath(pts, n = Math.max(4, pts.length - 1)) {
  const src = cleanPath(pts), L = [0]
  for (let i = 1; i < src.length; i++) L.push(L[i - 1] + dist(src[i], src[i - 1]))
  const total = L[L.length - 1] || 1e-5, out = []
  for (let i = 0, j = 0; i <= n; i++) {
    const d = total * i / n
    while (j < src.length - 2 && L[j + 1] < d) j++
    out.push(lerp(src[j], src[j + 1], clamp((d - L[j]) / (L[j + 1] - L[j] || 1))))
  }
  return out
}

/** Sample point and unit tangent along a polyline at t in 0..1. */
export function atPath(pts, t) {
  const n = pts.length - 1
  if (n <= 0) return { p: pts[0] ?? [0, 0, 0], d: UP }
  const f = clamp(t) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i
  const p = lerp(pts[i], pts[i + 1], u)
  const d0 = sub(pts[Math.min(n, i + 1)], pts[Math.max(0, i)])
  return { p, d: len(d0) > 1e-6 ? norm(d0) : UP }
}

/** Distance from point p to segment a-b. */
export function segDist(p, a, b) {
  const ab = sub(b, a), l2 = Math.max(1e-12, dot(ab, ab))
  const t = clamp(dot(sub(p, a), ab) / l2)
  return dist(p, mad(a, ab, t))
}

/** Minimal foot skeleton so custom builds can call groundRoots(). */
export const foot = (r, p = [0, 0, 0]) => ({
  limbs: [{ nodes: [{ p, r, t: 0, flex: 0, phase: 0 }, { p: [p[0], p[1] + Math.max(0.02, r), p[2]], r, t: 0.1, flex: 0.1, phase: 0 }], depth: 0 }],
  tips: [],
})

/** Assign one world-space pivot and axis to every vertex fn() writes so a whole flower beats and closes as one piece. */
export function holdPivot(m, p, axis = UP, fn, part = 1) {
  const from = m.n, a = len(axis) > 1e-6 ? norm(axis) : UP
  fn()
  const R = m.rootA
  for (let i = from; i < m.n; i++) {
    const j = i * 7
    R[j] = p[0]; R[j + 1] = p[1]; R[j + 2] = p[2]
    R[j + 3] = a[0]; R[j + 4] = a[1]; R[j + 5] = a[2]; R[j + 6] = part
  }
}

/** Rigid crystal/stone pass: each vertex stays fixed to its own rest point and only sways with its stem. */
export function rigid(m, fn) {
  const from = m.n
  fn()
  const R = m.rootA, P = m.posA
  for (let i = from; i < m.n; i++) {
    const j = i * 7
    R[j] = P[i * 3]; R[j + 1] = P[i * 3 + 1]; R[j + 2] = P[i * 3 + 2]
    R[j + 3] = 0; R[j + 4] = 1; R[j + 5] = 0; R[j + 6] = 0
  }
}

/** Ensure a turned() profile closes cleanly to r = 0 at both bottom and top so no open solid edges remain. */
export function rooted(profile, d = 0.12) {
  const out = profile.slice()
  if (out[0][0] > 1e-5) out.unshift([0, out[0][1] - d])
  if (out[out.length - 1][0] > 1e-5) out.push([0, out[out.length - 1][1] + 0.04])
  return out
}

/** Close any open solid rings written since index t0 (such as the underside of a stalk foot). */
export function sealCap(m, t0) {
  const L = m.solid, next = new Map(), count = new Map(), key = (a, b) => a < b ? a * 1e7 + b : b * 1e7 + a
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) { const k = key(L[t + e], L[t + (e + 1) % 3]); count.set(k, (count.get(k) ?? 0) + 1) }
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) { const a = L[t + e], b = L[t + (e + 1) % 3]; if (count.get(key(a, b)) === 1) next.set(a, b) }
  const P = m.posA, done = new Set()
  for (const start of next.keys()) {
    if (done.has(start)) continue
    const loop = []; let a = start
    while (a !== undefined && !done.has(a)) { done.add(a); loop.push(a); a = next.get(a) }
    if (a !== start || loop.length < 3) continue
    const c = [0, 1, 2].map(k => loop.reduce((s, i) => s + P[i * 3 + k], 0) / loop.length); let n = [0, 0, 0]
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

/** Roots anchored cleanly to the soil so breathing lifts them together without tearing at forks. */
export function groundRoots(ctx, m, sk, { label = 'roots', share = 1 } = {}) {
  const from = m.n, t0 = m.solid.length, kind = ctx.genome.roots ?? 'none'
  m.at().flex(0).glow()
  if (ROOTS[kind]) ROOTS[kind]({ ...ctx.fork(label), g: { ...ctx.g, rootCount: Math.max(2, Math.round((ctx.g.rootCount ?? 6) * share)) } }, m, sk)
  if (ctx.g.deep) deepRoots(ctx.fork('deep' + label), m.at().flex(0).glow(), sk)
  sealCap(m, t0)
  const R = m.rootA, P = m.posA, still = kind === 'stilts'
  for (let i = from; i < m.n; i++) {
    const j = i * 7
    R[j] = P[i * 3]; R[j + 1] = still ? P[i * 3 + 1] : 0; R[j + 2] = P[i * 3 + 2]
    R[j + 3] = 0; R[j + 4] = 1; R[j + 5] = 0; R[j + 6] = 0
  }
}

/** Organic ribbed or faceted stalk built as a stem (part = 0) so each ring breathes about its own centre. */
export function sculptStalk(ctx, m, pts, r0, r1, {
  f0 = 0, f1 = 0.45, ph = 0, dark = 1, ribs = 7, ribDepth = 0.08, glow = 0.12, flare = 0.7,
  sides = 11, facets = 0, inside = 0, soft = 0.34, gloss = 0.5, pearl = 0, colorFn = null,
} = {}) {
  const { pal, lit } = ctx, P = evenPath(pts, Math.max(8, pts.length - 1)), fs = frames(P), N = P.length - 1
  const t0 = inside / (fs.length_ || 1), tri = m.solid.length
  m.at()
  const base = tube(m, fs, {
    keepRoot: true, sides: ctx.sides(sides), cap: 'round', facets,
    radius: t => Math.max(ctx.height * 0.0018, mix(r0, r1, t ** 0.85) * (1 + flare * Math.exp(-t * 14))) * (inside ? Math.sqrt(smooth(0, t0, t)) : 1),
    section: !facets && ribs ? a => 1 - ribDepth * Math.abs(Math.cos(a * ribs * 0.5)) ** 1.8 : undefined,
    paint: (t, a, p) => {
      const f = mix(f0, f1, t), c0 = colorFn ? colorFn(t, a, p) : tint(pal.stemAt(clamp(0.08 + t * 0.72)), dark)
      const groove = !facets && ribs ? Math.abs(Math.cos(a * ribs * 0.5)) ** 2 : 0
      const c = c0.map(v => v * (1 - groove * 0.18))
      m.root(P[Math.min(N, Math.round(t * N))], UP, false).bind(f, ph).flex(0)
        .skin(soft, gloss, pearl).ink(ctx.mark(c, p, t), ctx.ground(p)).glow(pal.glow, smooth(0.65, 1, t) * glow * lit)
    },
  })
  if (facets >= 3) {
    // Faceted tubes double corner indices for flat shading; fan ALL bottom edges (including zero-width bridges) so every index edge is closed.
    if (!inside) {
      const k = Math.round(facets), per = Math.max(1, Math.round(ctx.sides(sides) / k)), cols = k * (per + 1)
      const s0 = base, c = P[0], n = mul(fs[0].y, -1), ci = m.v(c[0], c[1], c[2], n[0], n[1], n[2])
      for (const [A, w] of [['inkA', 4], ['glowA', 4], ['skinA', 4], ['bindA', 4], ['rootA', 7]]) m[A].set(m[A].slice(s0 * w, s0 * w + w), ci * w)
      for (let i = 0; i < cols; i++) m.solid.push(ci, base + i, base + (i + 1) % cols)
    }
  } else sealCap(m, tri)
  return { pts: P, fs, top: P[N], dir: fs[N].y, bind: [f1, ph], f0 }
}

/** Closed solid tube along a path: caps both ends cleanly so no solid open edges remain. */
export function solidTube(m, path, opts = {}) {
  const t0 = m.solid.length
  const res = tube(m, path, { cap: 'round', ...opts })
  sealCap(m, t0)
  return res
}

/** Translucent glass tube along a path, useful for glass veins, spurs and medusa filaments. */
export function glassTube(m, path, { radius = () => 0.03, sides = 7, section = null, flat = 1, twist = 0, paint, cap = 'round', keepRoot = false } = {}) {
  const fs = path[0].o ? path : frames(cleanPath(path))
  if (!m.held && !keepRoot) m.root(fs[0].o, fs[0].y)
  const R = fs.map(f => radius(f.t)), rows = fs.map((f, i) => ({ f, r: R[i], t: f.t }))
  if (cap === 'round') {
    const e = fs[fs.length - 1], r = R[R.length - 1]
    if (r > 1e-5) for (const [d, k] of [[0.55, 0.83], [0.9, 0.44], [1, 0]]) rows.push({ f: { ...e, o: mad(e.o, e.y, r * d) }, r: r * k, t: 1 })
  } else if (cap === 'point') {
    const e = fs[fs.length - 1], r = R[R.length - 1]
    rows.push({ f: { ...e, o: mad(e.o, e.y, r * 2) }, r: 0, t: 1 })
  }
  const nv = rows.length - 1
  return surface(m, sides, nv, (u, v) => {
    const { f, r, t } = rows[Math.round(v * nv)], a = u * TAU + twist * t, k = r * (section ? section(u * TAU, t) : 1)
    const c = Math.cos(a) * k, s = Math.sin(a) * k * flat
    return [f.o[0] + f.x[0] * c + f.z[0] * s, f.o[1] + f.x[1] * c + f.z[1] * s, f.o[2] + f.x[2] * c + f.z[2] * s]
  }, { loop: true, glass: true, paint: paint && ((u, v, p, n) => paint(rows[Math.round(v * nv)].t, u * TAU, p, n)) })
}

/** Cyclic iridescent/prismatic OKLab colour ramp anchored to the plant's palette. */
export function iridColor(ctx, key = 'irid2', spread = 140) {
  return ctx.once(key, r => {
    const p = ctx.pal, s = r.sign(), a0 = r.range(-25, 25)
    const c0 = tune(p.disc, 0.04, 1.35, a0 - spread * 0.7 * s)
    const c1 = tune(p.rim, 0.05, 1.25, a0)
    const c2 = tune(p.glow, 0.03, 1.3, a0 + spread * 0.6 * s)
    const c3 = tune(p.glow2, 0.04, 1.3, a0 + spread * 1.25 * s)
    const c4 = tune(p.disc, 0.01, 1.35, a0 + spread * 1.85 * s)
    const fn = ramp([c0, c1, c2, c3, c4, c0])
    return x => fn(((x % 1) + 1) % 1)
  })
}

/** Full saturated spectral rainbow ramp for vivid crystal prism light-splitting. */
export function prismSpectrum(ctx, key = 'prism-rainbow') {
  return ctx.once(key, r => {
    const h0 = r.range(0, 360), dir = r.sign()
    const stops = Array.from({ length: 7 }, (_, i) => oklch(0.6, 0.25, h0 + i * 60 * dir))
    const fn = ramp(stops)
    return x => fn(((x % 1) + 1) % 1)
  })
}

/**
 * Sculpted petal supporting both thin silk and translucent glass, recurve, curl, cupping, pleats,
 * crumpled silk folds, notches, pointed or rounded tips, edge-focused grids and surface query at(u, v).
 */
export function sculptPetal(ctx, m, f, L, shape = {}, {
  paint, phase = 0, sway = 0.1, mirror = 1, nu = 8, nv = 12,
  glass = false, stem = false, climb = 0, edgeFocus = false,
} = {}) {
  const o = {
    width: 0.34, at: 0.55, claw: 0.06, clawLen: 0.04, full: 0.85,
    tip: 'round', notch: 0.12, cup: 0.35, cupEnd: undefined, reflex: 0.2, curl: 0,
    twist: 0, swirl: 0, ruffle: 0, waves: 4, pleats: 0, crinkle: 0, crinkleFreq: 7,
    keel: 0.2, seed: 0, ...shape,
  }
  const K = 24, [f0, p0] = m.b, W = Math.max(0.04, o.width), ph = phase * TAU
  const alpha = y => o.reflex * y ** 1.35 + o.curl * smooth(0.48, 1, y) ** 2
  const cl = [[0, 0, alpha(0)]]
  for (let k = 1; k <= K; k++) {
    const a = alpha((k - 0.5) / K), q = cl[k - 1]
    cl.push([q[0] + Math.cos(a) / K, q[1] - Math.sin(a) / K, alpha(k / K)])
  }
  const spine = y => {
    const g = clamp(y) * K, i = Math.min(K - 1, g | 0), u = g - i, A = cl[i], B = cl[i + 1]
    return [mix(A[0], B[0], u), mix(A[1], B[1], u), mix(A[2], B[2], u)]
  }
  const hw = (y, side) => {
    const sw = o.swirl * side, at = clamp(o.at - sw * 0.2, 0.18, 0.88), W0 = W * (1 + sw * 0.45)
    if (y < at) {
      const x = clamp((y - o.clawLen) / Math.max(0.04, at - o.clawLen))
      return mix(o.claw, W0, Math.sin(x * Math.PI * 0.5) ** o.full)
    }
    const x = clamp((y - at) / Math.max(0.04, 1 - at))
    if (o.tip === 'acute') return W0 * Math.max(0, 1 - x) ** 1.35
    if (o.tip === 'point') return W0 * Math.max(0, 1 - x ** 1.35) ** 0.9
    if (o.tip === 'heart' || o.tip === 'notch') return W0 * Math.max(0, 1 - (x * 0.88) ** 2) ** 0.5
    if (o.tip === 'square') return W0 * Math.max(0, 1 - (x * 0.94) ** 4) ** 0.33
    return W0 * Math.max(0, 1 - x * x) ** 0.5
  }
  const topY = s => {
    const q = Math.abs(s)
    if (o.tip === 'notch' || o.tip === 'heart') return 1 - o.notch * Math.exp(-((s / 0.32) ** 2)) - (1 - Math.sqrt(Math.max(0, 1 - q * q))) * W * 0.22
    return 1
  }
  const sy = (u, v) => {
    const rawS = u * 2 - 1
    const su = edgeFocus ? Math.sign(rawS) * (1 - (1 - Math.abs(rawS)) ** 2) : rawS
    const sv = edgeFocus ? 1 - (1 - v) ** 1.55 : v
    const s = su * mirror
    return [s, sv + (topY(s) - 1) * sv ** 3, sv]
  }
  const local = (s, y) => {
    const side = s < 0 ? -1 : 1, q = Math.abs(s), w = hw(y, side), x = s * w
    const cupV = o.cupEnd === undefined ? o.cup * (1 - 0.35 * y) : mix(o.cup, o.cupEnd, smooth(0, 0.9, y))
    let z = cupV * x * x / W - o.keel * W * 0.12 * Math.exp(-((s * 3.2) ** 2)) * (1 - y * 0.6)
    if (o.pleats) z += w * 0.1 * Math.cos(s * Math.PI * o.pleats) * smooth(0.1, 0.85, y)
    if (o.ruffle) z += o.ruffle * w * (q ** 2 + 0.55 * y ** 5) * smooth(0.15, 0.65, y) * (Math.sin((y + q * w) * o.waves * TAU + ph + side) + 0.38 * Math.sin((y * 2.2 + q) * o.waves * TAU + ph * 2))
    if (o.crinkle) {
      // Smooth billowing silk folds kept well inside grid Nyquist so thin-film petals drape softly without spikes.
      const f1 = clamp(o.crinkleFreq, 2.2, 4.2)
      const pleat = Math.sin(s * Math.PI * 2.5 + o.seed) * 0.55
      const billow = Math.sin(s * f1 + y * f1 * 0.9 + o.seed) * Math.cos(y * f1 * 1.05 - s * f1 * 0.65 + o.seed * 1.4)
      const softCrease = Math.sin(s * f1 * 1.7 - y * f1 * 1.25 + o.seed * 2.1) * 0.28
      z += o.crinkle * W * 0.088 * (pleat + billow + softCrease) * smooth(0.08, 0.4, y) * (0.42 + 0.58 * q)
    }
    const t = o.twist * y, ct = Math.cos(t), st = Math.sin(t), X = x * ct - z * st, Z = x * st + z * ct
    const [Y0, Z0, a] = spine(y)
    return [X, Y0 + Math.sin(a) * Z, Z0 + Math.cos(a) * Z]
  }
  const NU = ctx.k(nu, 3), NV = ctx.k(nv, 4)
  m.at(f, L)
  surface(m, NU, NV, (u, v) => { const [s, y] = sy(u, v); return local(s, y) }, {
    thin: !glass, glass, flip: mirror < 0,
    paint: (u, v, p, n) => {
      const [s, y, sv] = sy(u, v)
      if (stem) m.root(local(0, y), UP, false)
      if (climb) m.bind(clamp(f0 + climb * y * L), p0)
      m.flex(sway, sv, phase)
      paint?.(s, y, p, n)
    },
  })
  m.at()
  if (climb) m.bind(f0, p0)
  const g = (i, j) => { const [s, y] = sy(i / NU, j / NV); return toWorld(f, mul(local(s, y), L)) }
  return (u, v) => {
    const x = clamp(u) * NU, y = clamp(v) * NV
    const i = Math.min(NU - 1, Math.floor(x)), j = Math.min(NV - 1, Math.floor(y))
    const a = x - i, b = y - j
    return lerp(lerp(g(i, j), g(i + 1, j), a), lerp(g(i, j + 1), g(i + 1, j + 1), a), b)
  }
}

/** Smooth fan-vein strength 0..1 across s (-1..1) and along y (0..1). */
export function fanVein(s, y, veins = 5) {
  const n = veins * 2, u = (s * 0.5 + 0.5) * n, l = u - Math.floor(u) - 0.5
  const f1 = smooth(0.24, 0.52, y), f2 = smooth(0.58, 0.86, y)
  let d = Math.abs(Math.abs(l) - 0.25 * f1)
  d = Math.abs(d - 0.11 * f2)
  return Math.max(Math.exp(-((d / (0.05 + 0.045 * (1 - y))) ** 2)) * (0.45 + 0.55 * (1 - y)), Math.exp(-((s / 0.055) ** 2)) * (1 - y * 0.45))
}

/** Receptacle cup + curled green sepals dressing the base of any flower head (call inside holdPivot). */
export function dressCalyx(ctx, m, f, r0, {
  sepals = 5, sepalLen = 2.8, sepalTilt = 1.6, sepalW = 0.26, dark = 0.78,
  glow = 0.08, phase = 0, sway = 0.04, profile = null, sepalCurl = 0.4,
} = {}) {
  const { pal, lit } = ctx
  const prof = profile ?? [[0, -0.75], [0.42, -0.62], [0.75, -0.25], [1.0, 0.25], [1.08, 0.65], [0.85, 0.95], [0, 1.02]]
  m.at().skin(0.38, 0.5).flex(0).glow()
  turned(m, f.o, f.y, r0, prof, {
    sides: ctx.sides(12), section: a => 1 + 0.05 * Math.cos(a * Math.max(3, sepals)),
    paint: v => m.ink(tint(mixc(pal.stemAt(0.75), pal.leafAt(0.35), v), dark), 0.55 + 0.45 * v).glow(pal.glow, v > 0.9 ? glow * lit : 0),
  })
  if (sepals > 0) {
    const sh = { width: sepalW, at: 0.32, tip: 'acute', cup: 0.45, reflex: 0.35, curl: sepalCurl, keel: 0.7 }
    for (let i = 0; i < sepals; i++) {
      const a = (i + 0.5) / sepals * TAU + phase * 3
      sculptPetal(ctx, m, aroundFrame(f, a, sepalTilt, r0 * 0.72, r0 * 0.15), r0 * sepalLen, sh, {
        phase: phase + i / sepals, sway, nu: 5, nv: 8,
        paint: (s, y) => {
          const v = fanVein(s, y, 3), c = mixc(tint(pal.leafAt(0.15 + y * 0.5), dark), pal.top, v * 0.3)
          m.skin(0.45, 0.45).ink(c, 0.55 + 0.45 * y).glow(pal.glow, smooth(0.84, 1, Math.abs(s)) * glow * lit)
        },
      })
    }
  }
}

/** Curved stamen filament with embedded glowing pollen anther (call inside holdPivot). */
export function stamen(ctx, m, base, dir, L, {
  r = 0.006, droop = 0.15, curl = -0.35, wave = 0, axis = null, steps = 8,
  antherScale = 2.6, antherKind = 'anther', phase = 0, sway = 0.14,
  filInk = null, antherInk = null, filGlow = 0.15, antherGlow = 0.85,
} = {}) {
  const { pal, lit } = ctx, ax = axis ?? perp(dir), pts = [], q = phase * 9.3
  let p = base, d = norm(dir)
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    pts.push(p)
    p = mad(p, d, L / steps)
    if (droop) d = norm(add(d, [0, -droop * 1.8 / steps, 0]))
    if (curl) d = rotate(d, ax, curl * 2.4 / steps * t)
    if (wave) d = norm(add(d, mul(cross(d, ax), Math.sin(t * 7 + q) * wave * 2.2 / steps)))
  }
  const e = pts[steps], ed = norm(sub(e, pts[steps - 1]))
  m.at()
  solidTube(m, cleanPath(pts), {
    keepRoot: true, sides: ctx.sides(5), radius: t => r * (1.15 - 0.5 * t), cap: 'round',
    paint: t => m.flex(L * sway, t, phase).skin(0.6, 0.55).ink(filInk ? filInk(t) : pal.threadAt(0.2 + t * 0.7), 0.55 + 0.45 * t).glow(pal.glow, t * t * filGlow * lit),
  })
  m.flex(L * sway, 1, phase)
  if (antherKind === 'anther') {
    const sDir = norm(add(cross(ed, ax), mul(ed, 0.25)))
    turned(m, mad(e, sDir, -r * antherScale * 0.9), sDir, r * antherScale * 0.55, rooted(PROFILES.drop), {
      sides: ctx.sides(6),
      paint: v => m.skin(0.55, 0.75, 0.2).ink(antherInk ? antherInk(v) : mixc(pal.tip, pal.glow2, v * 0.5), 0.7 + 0.3 * v).glow(pal.glow2, antherGlow * lit),
    })
  } else {
    const prof = rooted(PROFILES[antherKind] ?? PROFILES.ball)
    turned(m, mad(e, ed, -r * antherScale * 0.45), ed, r * antherScale * 0.55, prof, {
      sides: ctx.sides(6),
      paint: v => m.skin(0.6, 0.85, 0.25).ink(antherInk ? antherInk(v) : mixc(pal.tip, pal.glow2, v * 0.4), 0.7 + 0.3 * v).glow(pal.glow2, antherGlow * lit),
    })
  }
  return { end: e, dir: ed }
}

/** Glowing drop of liquid light: blazing inner bead wrapped in a glistening glass droplet. */
export function nectarDrop(ctx, m, p, dir, r, { phase = 0, sway = 0, along = 1, glowK = 0.95, coreColor = null } = {}) {
  const { pal, lit } = ctx, d = norm(dir), f = safeFrame(p, d)
  m.at(f, r)
  turned(m, [0, 0.15, 0], UP, 0.52, PROFILES.ball, {
    sides: ctx.sides(7),
    paint: v => m.flex(sway / Math.max(1e-4, r), along, phase).skin(0.7, 0.95, 0.2).ink(coreColor ?? pal.tip, 1).glow(pal.glow2, glowK * lit),
  })
  surface(m, ctx.sides(12), ctx.k(8, 5), (u, v) => {
    const a = u * TAU, b = v * Math.PI, sb = Math.sin(b)
    const pear = 1 + 0.18 * Math.sin(b) * (1 - v)
    return [Math.cos(a) * sb * pear, (1 - Math.cos(b)) * 1.18 - 0.12, Math.sin(a) * sb * pear]
  }, {
    loop: true, glass: true,
    paint: (u, v) => m.flex(sway / Math.max(1e-4, r), along, phase).skin(0.88, 1, 0.45).ink(mixc(pal.rim, pal.tip, 0.5 + 0.4 * v), 1).glow(pal.glow, (0.2 + 0.4 * v) * glowK * lit),
  })
  m.at()
}

/** Basal rosette of leaves built as stems (part = 0 along midrib) so they sway cleanly with the foot. */
export function basalFoliage(ctx, m, base, {
  n = 7, len: L = 0.25, width = 0.18, tilt = 1.05, kind = 'lance', dark = 0.82,
  phase = 0, r0 = 0.01, gloss = 0.55, pearl = 0,
} = {}) {
  const { rng, pal } = ctx
  const sh = kind === 'strap' ? { width: width * 0.42, at: 0.45, tip: 'acute', cup: 0.25, reflex: 0.55, keel: 0.85 }
    : kind === 'heart' ? { width: width * 1.65, at: 0.32, tip: 'point', cup: 0.3, reflex: 0.35, keel: 0.65, ruffle: 0.08, waves: 3 }
      : kind === 'spoon' ? { width: width * 1.25, at: 0.68, tip: 'round', cup: 0.45, reflex: 0.25, keel: 0.7 }
        : kind === 'sword' ? { width: width * 0.48, at: 0.35, tip: 'acute', cup: 0.35, reflex: 0.12, keel: 1.0 }
          : { width, at: 0.42, tip: 'point', cup: 0.35, reflex: 0.42, keel: 0.8, ruffle: 0.06, waves: 4 }
  const a0 = rng.range(0, TAU), footP = [base[0], Math.max(0, base[1]), base[2]]
  const f = { o: footP, x: [1, 0, 0], y: UP, z: [0, 0, 1] }
  // Grounded fleshy crown sheath uniting all basal leaves and the stem foot into the soil.
  const crownR = Math.max(r0 * 1.15, L * 0.045)
  m.at().bind(0, phase).flex(0).glow()
  turned(m, footP, UP, crownR, rooted([[1.05, 0], [0.95, 0.35], [0.65, 0.68], [0, 0.8]], 0.05), {
    sides: ctx.sides(10), section: a => 1 + 0.06 * Math.cos(a * 5),
    paint: v => m.root(footP, UP, false).skin(0.35, gloss * 0.8, pearl).ink(tint(pal.stemAt(0.08 + v * 0.25), dark * 0.85), 0.55 + 0.45 * v).glow(),
  })
  m.at().bind(0, phase)
  for (let i = 0; i < n; i++) {
    const q = i / Math.max(1, n - 1), a = a0 + i * GOLDEN + rng.range(-0.18, 0.18)
    const l = L * mix(1.06, 0.68, q) * rng.range(0.86, 1.12), tl = clamp(tilt * mix(1.08, 0.72, q) + rng.range(-0.1, 0.1), 0.22, 1.38)
    sculptPetal(ctx, m, aroundFrame(f, a, tl, r0 * (0.2 + q * 0.35), 0), l, { ...sh, twist: rng.range(-0.18, 0.18) }, {
      phase: phase + a / TAU, sway: 0.07, nu: kind === 'strap' ? 4 : 6, nv: 9, stem: true,
      paint: (s, y) => {
        const v = fanVein(s, y, kind === 'strap' ? 3 : 5)
        const c = mixc(tint(pal.leafAt(clamp(0.08 + y * 0.48)), dark * (0.8 + 0.2 * Math.abs(s))), pal.top, v * 0.35)
        m.skin(0.45, gloss, pearl).ink(c, 0.55 + 0.45 * y).glow()
      },
    })
  }
  m.at()
}

/** One clasping stem leaf or bract growing out from a stalk point q ({ p, dir, r, flex, phase }). */
export function stemLeaf(ctx, m, q, out, L, { width = 0.24, tip = 'point', dark = 0.85, up = 0.6, reflex = 0.45, gloss = 0.55, heart = false } = {}) {
  const { pal } = ctx
  const y = norm(add(add(mul(out, 1), mul(q.dir, up)), [0, 0.15, 0]))
  const base = mad(q.p, out, q.r * 0.45)
  m.bind(q.flex, q.phase)
  sculptPetal(ctx, m, facingFrame(base, y, add(q.dir, mul(out, -0.25))), L, {
    width: heart ? width * 1.45 : width, at: heart ? 0.3 : 0.4, tip, cup: 0.32, reflex, keel: 0.75,
  }, {
    phase: q.phase, sway: 0.07, nu: 5, nv: 8, stem: true,
    paint: (s, v) => {
      const vn = fanVein(s, v, 5)
      const c = mixc(tint(pal.leafAt(clamp(0.12 + v * 0.52)), dark), pal.top, vn * 0.32)
      m.skin(0.48, gloss).ink(c, 0.58 + 0.42 * v).glow()
    },
  })
}

/**
 * A crisp flat-shaded faceted crystal blade / prism petal along +y of frame f (width W, thickness T, length L).
 * Every facet has its own flat vertices so specular highlights and rainbow dispersion split cleanly across edges.
 */
export function crystalPetal(ctx, m, f, L, W, T, {
  point = 0.32, curl = 0.18, glass = true, soft = 0.66, pearl = 0.95,
  dispersion = 0.65, rainbow = null, seed = 0, phase = 0, sway = 0.02, glowEdge = 0.65,
} = {}) {
  const { pal, lit } = ctx, spec = rainbow ?? prismSpectrum(ctx)
  const hs = L * (1 - clamp(point, 0.15, 0.5)), nv = ctx.k(4, 2)
  // 6-point hexagonal beveled cross-section: flat front face, beveled sides, razor edges, flat back face.
  const sec = [[1, 0], [0.55, 1], [-0.55, 1], [-1, 0], [-0.55, -1], [0.55, -1]]
  const widthAt = y => {
    const t = clamp(y / L)
    if (y <= hs) return W * 0.5 * (0.28 + 0.72 * Math.sin(clamp(t / (1 - point)) * Math.PI * 0.62) ** 0.65)
    return W * 0.5 * (1 - clamp((y - hs) / Math.max(1e-5, L - hs)))
  }
  const thickAt = y => T * 0.5 * (0.55 + 0.45 * Math.sin(clamp(y / L) * Math.PI) ** 0.6)
  const bendZ = y => curl * L * (y / L) ** 2
  const ptAt = (k, y) => {
    const [sx, sz] = sec[k % 6], hw = widthAt(y), ht = thickAt(y)
    return [sx * hw, y, sz * ht + bendZ(y)]
  }
  const apex = [0, L, bendZ(L)], baseApex = [0, -T * 0.35, 0]
  const facetTone = [1.05, 0.74, 1.12, 0.66, 0.94, 0.8]
  // One watertight closed grid (18 cols = 6 faces x 3 verts across; doubled crease rows at y = 0 and y = hs) so every
  // bevel and crown crease shades razor-flat with zero open edges by both vertex index and 3D position.
  const cols = 18, nvTotal = nv + 5
  m.at(f, 1)
  const paintFacet = (fi, uLocal, y, isTip) => {
    const t = clamp(y / L), edge = smooth(0.34, 0.5, Math.abs(uLocal - 0.5)) ** 1.6
    // Each cut crystal facet refracts a distinct spectral band so light splits sharply across bevel edges.
    const prism = spec(fi / 6 * 0.88 + t * 0.34 + seed * 0.29)
    const base = tint(pal.discAt(clamp(0.18 + t * 0.48)), glass ? 0.65 : 0.72)
    const col = tint(mixc(base, prism, clamp(dispersion * (0.72 + 0.28 * edge))), facetTone[fi % 6] * (0.82 + 0.26 * t))
    const gCol = mixc(prism, fi % 2 ? pal.glow2 : pal.glow, 0.28)
    // Keep glow strictly on razor bevel edges and gem tips so glass facets stay jewel-saturated instead of blowing out white.
    const g = (edge * glowEdge * (glass ? 0.48 : 0.72) + (1 - t) ** 3 * (glass ? 0.14 : 0.26) + (isTip ? t * t * (glass ? 0.24 : 0.42) : 0)) * lit
    m.flex(L * sway, t, phase).skin(glass ? clamp(soft - edge * 0.14, 0.68, 0.92) : soft, 1, pearl)
      .ink(col, 0.76 + 0.24 * t).glow(gCol, clamp(g))
  }
  surface(m, cols, nvTotal, (u, v) => {
    const cIdx = Math.round(u * cols) % cols, fi = Math.floor(cIdx / 3), s = (cIdx % 3) * 0.5
    const j = Math.round(v * nvTotal)
    if (j === 0) return baseApex
    if (j === 1) return lerp(ptAt(fi, 0), ptAt(fi + 1, 0), s)
    if (j <= nv + 2) {
      const y = (j - 2) / nv * hs
      return lerp(ptAt(fi, y), ptAt(fi + 1, y), s)
    }
    if (j === nvTotal) return apex
    const vt = (j - (nv + 3)) / 2
    return lerp(lerp(ptAt(fi, hs), ptAt(fi + 1, hs), s), apex, vt)
  }, {
    loop: true, glass,
    paint: (u, v) => {
      const cIdx = Math.round(u * cols) % cols, fi = Math.floor(cIdx / 3), s = (cIdx % 3) * 0.5
      const j = Math.round(v * nvTotal)
      if (j <= 1) paintFacet(fi, s, 0, false)
      else if (j <= nv + 2) paintFacet(fi, s, (j - 2) / nv * hs, false)
      else {
        const vt = (j - (nv + 3)) / 2
        paintFacet(fi, mix(s, 0.5, vt), mix(hs, L, vt), true)
      }
    },
  })
  m.at()
}

/** Simple sphere clearance helper: keeps multi-head flowers from colliding with each other. */
export function clearOf(placed, p, r, gap = 0) {
  for (const o of placed) if (dist(o.p, p) < o.r + r + gap) return false
  return true
}
