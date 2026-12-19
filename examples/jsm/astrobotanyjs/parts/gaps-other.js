// Shared anatomy helpers for team gaps-other: aquatic plants, seaweeds, corals, fruits, vegetables, herbs and crops.
// Every stem is part=0 (pivots ring-by-ring so it swells without stretching), every composite organ uses holdPivot/hang
// right at its attachment point so wind, breath, beat and touch move joined pieces as one without slipping.
import { add, clamp, cross, curve, dist, dot, frame, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { fbm, noise } from '../core/noise.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from './stems.js'
import { deepRoots, ROOTS } from './roots.js'
import { ride } from './ride.js'

export const UP = [0, 1, 0]

export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const tint = (c, k) => [clamp(c[0] * k), clamp(c[1] * k), clamp(c[2] * k)]
export const outDir = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]
export const level = d => { const l = Math.hypot(d[0], d[2]); return l > 1e-4 ? [d[0] / l, 0, d[2] / l] : [1, 0, 0] }
export const hash2 = (a, b) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 }

/** Right-handed orthonormal frame safe against zero or parallel vectors. */
export function safeFrame(o, y = UP, hint = null) {
  const yl = len(y), yy = yl > 1e-6 ? mul(y, 1 / yl) : UP
  return frame(o, yy, hint)
}

/**
 * Right-handed leaf/blade frame along +y = dir, with +x horizontal sideways and +z facing upward/inward.
 * Unlike safeFrame(o, dir, UP) (which puts +x upward!), this ensures leaf width is horizontal,
 * +z cups upward toward the sky, and -z arches/droops naturally downward with gravity.
 */
export function leafFrame(o, dir, upHint = UP) {
  const y = len(dir) > 1e-6 ? norm(dir) : UP
  const u = len(upHint) > 1e-6 ? norm(upHint) : UP
  let x = cross(y, u)
  if (len(x) < 1e-5) x = perp(y)
  else x = norm(x)
  return { o, x, y, z: cross(x, y) }
}

/**
 * Grow a branching woody skeleton with Grower (always calls .done()).
 * trunks: [{ p, dir, L, r0, tiers, startDepth, from }].
 */
export function growTree(rng, g, trunks, {
  kids = 3, kidScale = 0.72, rDecay = 0.64, spread = 0.75,
  wander = 0.28, rise = 0.22, flare = 0.55, steps = 8, flatAxis = null,
} = {}) {
  const G = new Grower(rng, g)
  const branch = (start, dir, L, r0, level, maxLevel, from) => {
    const last = level >= maxLevel
    const r1 = r0 * (last ? 0.34 : rDecay)
    const st = Math.max(4, Math.round(steps * (level === 0 ? 1.25 : 0.85)))
    const limb = G.limb(start, dir, L, {
      r0, r1, steps: st, wander: wander * (level ? 1.15 : 0.75),
      rise: typeof rise === 'function' ? rise(level) : rise,
      depth: level, from, tip: last, flare: level === 0 ? flare : 0,
    })
    if (last) return
    const end = limb.nodes[limb.nodes.length - 1]
    const n = typeof kids === 'function' ? kids(level) : (level === 0 ? kids : Math.max(2, kids - (rng.chance(0.32) ? 1 : 0)))
    const a0 = rng.range(0, TAU)
    let ax = flatAxis ? sub(flatAxis, mul(limb.dir, dot(flatAxis, limb.dir))) : perp(limb.dir)
    ax = len(ax) > 1e-4 ? norm(ax) : perp(limb.dir)
    const az = cross(limb.dir, ax)
    for (let i = 0; i < n; i++) {
      let side
      if (flatAxis) {
        const sgn = n === 1 ? 0 : (i / (n - 1) - 0.5) * 2
        side = norm(add(mul(ax, sgn), mul(az, rng.range(-0.18, 0.18))))
      } else {
        const azA = a0 + i / n * TAU + rng.range(-0.3, 0.3)
        side = norm(add(mul(ax, Math.cos(azA)), mul(az, Math.sin(azA))))
      }
      const tilt = mix(0.38, 0.92, clamp(spread)) * rng.range(0.76, 1.14)
      let nd = norm(add(mul(limb.dir, Math.cos(tilt)), mul(side, Math.sin(tilt))))
      if (nd[1] < -0.05) nd = norm([nd[0], -0.05, nd[2]])
      const nL = L * kidScale * rng.range(0.82, 1.16)
      const join = end.p[1] > r1 * 2 ? mad(end.p, limb.dir, -r1 * 0.45) : end.p
      branch(join, nd, nL, r1 * rng.range(0.84, 0.96), level + 1, maxLevel, end)
    }
  }
  for (const tr of trunks) {
    branch(tr.p ?? [0, 0, 0], tr.dir ?? UP, tr.L, tr.r0, tr.startDepth ?? 0, tr.tiers ?? 2, tr.from)
  }
  return G.done()
}

/** Render every limb of a Grower skeleton as bark tubes (part=0) with all bases sealed watertight. */
export function woodLimbs(ctx, m, sk, { sides0 = 9, sides1 = 6, ribs = 0, ribDepth = 0.08, gloss = 0.38, soft = 0.22, dark = 1 } = {}) {
  m.at().skin(soft, gloss)
  for (const limb of sk.limbs) {
    const tri = m.solid.length
    const sec = limb.depth === 0 && ribs ? a => 1 - ribDepth * Math.abs(Math.cos(a * ribs * 0.5)) ** 2 : undefined
    const col = dark === 1 ? undefined : (t, T) => tint(ctx.pal.stemAt(T), dark)
    limbTube(ctx, m, limb, { sides: limb.depth === 0 ? sides0 : sides1, section: sec, color: col })
    seal(m, tri)
  }
  m.at()
}

/** Drop near-duplicate consecutive points so frames() and tube() never produce degenerate normals. */
export function cleanPath(pts, eps = 1e-5) {
  const out = []
  for (const p of pts) if (!out.length || dist(p, out[out.length - 1]) > eps) out.push(p)
  if (out.length === 1) out.push([out[0][0], out[0][1] + eps * 10, out[0][2]])
  return out
}

/** Resample a polyline into n + 1 evenly spaced points by arc length. */
export function even(pts, n = Math.max(4, pts.length - 1)) {
  const clean = cleanPath(pts), L = [0]
  for (let i = 1; i < clean.length; i++) L.push(L[i - 1] + dist(clean[i], clean[i - 1]))
  const total = L[L.length - 1] || 1, out = []
  for (let i = 0, j = 0; i <= n; i++) {
    const d = total * i / n
    while (j < clean.length - 2 && L[j + 1] < d) j++
    out.push(lerp(clean[j], clean[j + 1], clamp((d - L[j]) / (L[j + 1] - L[j] || 1))))
  }
  return out
}

/** Sample point and unit tangent along a polyline at t in 0..1. */
export function atPath(pts, t) {
  const n = pts.length - 1
  if (n <= 0) return { p: pts[0] ?? [0, 0, 0], d: UP }
  const f = clamp(t) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i
  const p = lerp(pts[i], pts[i + 1], u)
  const d0 = sub(pts[Math.min(n, i + 1)], pts[Math.max(0, i)]), dl = len(d0)
  return { p, d: dl > 1e-6 ? mul(d0, 1 / dl) : UP }
}

/** Distance from point p to segment a-b. */
export function segDist(p, a, b) {
  const ab = sub(b, a), l2 = Math.max(1e-12, dot(ab, ab))
  const t = clamp(dot(sub(p, a), ab) / l2)
  return dist(p, mad(a, ab, t))
}

/** Minimal skeleton foot so stock ROOTS can anchor custom builds. */
export const foot = (r, p = [0, 0, 0]) => ({
  limbs: [{ nodes: [{ p, r, t: 0, flex: 0, phase: 0 }, { p: [p[0], p[1] + Math.max(0.02, r), p[2]], r, t: 0.1, flex: 0.1, phase: 0 }], depth: 0 }],
  tips: [],
})

/** Stock roots re-pivoted onto the ground as stems (part=0), sealed watertight so no open ends remain. */
export function groundRoots(ctx, m, sk, { label = 'roots', share = 1 } = {}) {
  const from = m.n, tri = m.solid.length, c = ctx.fork(label), kind = ctx.genome.roots
  if (!ROOTS[kind]) return
  m.at().flex(0).glow()
  ROOTS[kind]({ ...c, g: { ...ctx.g, rootCount: Math.max(2, Math.round((ctx.g.rootCount ?? 6) * share)) } }, m, sk)
  if (ctx.g.deep) deepRoots(ctx.fork('deep' + label), m.at().flex(0).glow(), sk)
  seal(m, tri)
  const R = m.rootA, P = m.posA, still = kind === 'stilts'
  for (let i = from; i < m.n; i++) {
    const j = i * 7
    R[j] = P[i * 3]; R[j + 1] = still ? P[i * 3 + 1] : 0; R[j + 2] = P[i * 3 + 2]
    R[j + 3] = 0; R[j + 4] = 1; R[j + 5] = 0; R[j + 6] = 0
  }
}

/** Lock every vertex written by fn() onto one shared world-space pivot and axis (part=1 default, 0 for stem). */
export function holdPivot(m, p, axis, fn, part = 1) {
  const from = m.n, a = len(axis) > 1e-6 ? norm(axis) : UP
  fn()
  const R = m.rootA
  for (let i = from; i < m.n; i++) {
    const j = i * 7
    R[j] = p[0]; R[j + 1] = p[1]; R[j + 2] = p[2]
    R[j + 3] = a[0]; R[j + 4] = a[1]; R[j + 5] = a[2]; R[j + 6] = part
  }
}

/** Stone, shell or rigid coral: every vertex pivots on itself as part=0 so it never swells or beats. */
export function rigid(m, fn) {
  const from = m.n; fn()
  const R = m.rootA, P = m.posA
  for (let i = from; i < m.n; i++) {
    const j = i * 7
    R[j] = P[i * 3]; R[j + 1] = P[i * 3 + 1]; R[j + 2] = P[i * 3 + 2]
    R[j + 3] = 0; R[j + 4] = 1; R[j + 5] = 0; R[j + 6] = 0
  }
}

/** Draw fn() as one part pivoting at base along dir with shared continuous motion rule(p) -> [amp, along, phase]. */
export function hang(m, base, dir, rule, fn) {
  const from = m.n, ax = len(dir) > 1e-6 ? norm(dir) : UP
  m.at().root(base, ax, true); m.held = true
  ride(m, p => { const r = rule(p); return r ? [r[0], r[1], r[2], base] : null }, fn)
  for (let i = from; i < m.n; i++) { const j = i * 7; m.rootA[j + 3] = ax[0]; m.rootA[j + 4] = ax[1]; m.rootA[j + 5] = ax[2] }
  m.held = false; m.at()
}

/** Motion rule for an organ mounted at the tip of a flexible cane/stalk of swing A. */
export const onTip = (base, L, A, ph, more = 0.35) => p => [A * (1 + more * clamp(dist(p, base) / Math.max(1e-4, L))), 1, ph]

/** Motion rule for an organ mounted partway along a flexible cane/stalk at fraction t0. */
export const onSide = (base, L, A, t0, ph, k = 0.65) => p => [A, clamp(t0 + (1 - t0) * k * clamp(dist(p, base) / Math.max(1e-4, L))), ph]

/** Close open boundary loops left at tube bases so solid undersides never show holes. */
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

/** Solid tube sealed watertight at any open end. */
export function solidTube(m, path, opts = {}) {
  const tri = m.solid.length
  const out = tube(m, path, opts)
  seal(m, tri)
  return out
}

/** Solid turned part guaranteed closed at both ends (zero open boundary rings), preserving original v=0..1 on real rings. */
export function solidTurned(m, p, dir, size, profile, opts = {}) {
  const prof = profile.slice(), origN = profile.length
  const pad0 = prof[0][0] > 1e-6 ? 1 : 0
  const pad1 = prof[prof.length - 1][0] > 1e-6 ? 1 : 0
  if (pad0) prof.unshift([0, prof[0][1] - 0.04])
  if (pad1) prof.push([0, prof[prof.length - 1][1] + 0.04])
  if (!pad0 && !pad1) return turned(m, p, dir, size, prof, opts)
  const n = prof.length, remap = v => clamp((v * (n - 1) - pad0) / Math.max(1, origN - 1))
  const mapped = { ...opts }
  if (opts.paint) mapped.paint = v => opts.paint(remap(v))
  if (opts.bend) mapped.bend = v => opts.bend(remap(v))
  if (opts.section) mapped.section = (t, v) => opts.section(t, remap(v))
  return turned(m, p, dir, size, prof, mapped)
}

/** Seamless closed loop tube around a cycle of points (no start/end seam, zero open edges). */
export function closedRingTube(m, pts, { radius = () => 0.03, sides = 6, flat = 1, paint } = {}) {
  const N = pts.length; if (N < 4) return
  const T = Array.from({ length: N }, (_, i) => {
    const d = sub(pts[(i + 1) % N], pts[(i - 1 + N) % N])
    return len(d) > 1e-8 ? norm(d) : UP
  })
  let x = perp(T[0]), prev = T[0], total = 0
  const fs = [{ o: pts[0], x, y: T[0], z: cross(x, T[0]), t: 0 }], cum = [0]
  for (let i = 1; i <= N; i++) {
    const p = pts[i % N], y = T[i % N]
    cum.push(total += dist(p, pts[(i - 1) % N]))
    const ax = cross(prev, y), s = len(ax)
    if (s > 1e-6) x = rotate(x, mul(ax, 1 / s), Math.atan2(s, clamp(dot(prev, y), -1, 1)))
    x = norm(sub(x, mul(y, dot(x, y))))
    fs.push({ o: p, x, y, z: cross(x, y), t: 0 }); prev = y
  }
  for (let i = 0; i <= N; i++) fs[i].t = total > 1e-9 ? cum[i] / total : i / N
  const err = Math.atan2(dot(fs[N].x, fs[0].z), dot(fs[N].x, fs[0].x))
  for (let i = 0; i <= N; i++) {
    const nx = rotate(fs[i].x, fs[i].y, err * fs[i].t)
    fs[i].x = nx; fs[i].z = cross(nx, fs[i].y)
  }
  const from = m.solid.length
  const base = surface(m, sides, N, (u, v) => {
    const j = Math.round(v * N), f = fs[j], a = u * TAU, r = radius(f.t)
    const c = Math.cos(a) * r, s = Math.sin(a) * r * flat
    return [f.o[0] + f.x[0] * c + f.z[0] * s, f.o[1] + f.x[1] * c + f.z[1] * s, f.o[2] + f.x[2] * c + f.z[2] * s]
  }, { loop: true, paint: paint && ((u, v, p, n) => paint(fs[Math.round(v * N)].t, u * TAU, p, n)) })
  const last = base + N * sides
  for (let i = from; i < m.solid.length; i++) if (m.solid[i] >= last) m.solid[i] -= N * sides
  return base
}

/**
 * Curved organic stem (part=0): every ring pivots on its own centre so the stem swells and bends with the plant
 * without stretching away from organs mounted on it. Always seals its base watertight. Returns { fs, pts, at(t), top, dir }.
 */
export function stalk(ctx, m, pts, r0, r1, {
  f0 = 0, f1 = 0.45, ph = 0, amp = 0, sides = 10, ribs = 0, ribDepth = 0.1,
  flare = 0.5, dark = 1, soft = 0.3, gloss = 0.5, pearl = 0, glow = 0, glowColor = null,
  color = null, cap = 'round', swell = null, twist = 0,
} = {}) {
  const { pal, lit } = ctx, P = even(pts, Math.max(6, pts.length - 1)), fs = frames(P), N = P.length - 1, tri = m.solid.length
  m.at()
  tube(m, fs, {
    keepRoot: true, sides: ctx.sides(sides), cap, twist,
    radius: t => Math.max(ctx.height * 0.0014, mix(r0, r1, t ** 0.85) * (1 + flare * Math.exp(-t * 14)) * (swell ? swell(t) : 1)),
    section: ribs ? a => 1 - ribDepth * Math.abs(Math.cos(a * ribs * 0.5)) ** 2 : undefined,
    paint: (t, a, p) => {
      const f = mix(f0, f1, t), c0 = color ? color(t, a, p) : pal.stemAt(clamp(0.1 + t * 0.72))
      const c = dark === 1 ? c0 : tint(c0, dark)
      m.root(P[Math.min(N, Math.round(t * N))], UP, false).bind(f, ph).flex(amp, amp ? t : 0, ph)
        .skin(soft, gloss, pearl).ink(ctx.mark(c, p, t), ctx.ground(p))
        .glow(glowColor ?? pal.glow, (typeof glow === 'function' ? glow(t, a, p) : smooth(0.6, 1, t) * glow) * lit)
    },
  })
  seal(m, tri)
  const at = t => { const i = Math.min(N, Math.round(clamp(t) * N)); return { ...fs[i], flex: mix(f0, f1, i / N), r: mix(r0, r1, (i / N) ** 0.85) } }
  return { fs, pts: P, at, top: P[N], dir: fs[N].y, flex: f1, phase: ph }
}

/** Translucent glass tube closed watertight at both ends. */
export function glassTube(m, path, { radius = () => 0.04, sides = 8, section = null, flat = 1, twist = 0, paint, cap = 'round', keepRoot = false } = {}) {
  const fs = path[0]?.o ? path : frames(cleanPath(path))
  if (!m.held && !keepRoot) m.root(fs[0].o, fs[0].y)
  const R = fs.map(f => radius(f.t)), rows = fs.map((f, i) => ({ f, r: R[i], t: f.t }))
  if (cap === 'round' && R[0] > 1e-5) {
    const s0 = fs[0], r0 = R[0]
    for (const [d, k] of [[-0.55, 0.83], [-0.9, 0.44], [-1, 0]]) rows.unshift({ f: { ...s0, o: mad(s0.o, s0.y, r0 * d) }, r: r0 * k, t: 0 })
  }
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

/** Smoothly curved stem path grown upward or outward, clamped safely above floor. */
export function growCurve(rng, base, dir, L, { goal = UP, pull = 1.2, wander = 0.2, steps = 12, floor = 0 } = {}) {
  const pts = [base], q = rng.range(0, TAU), f = rng.range(0.7, 1.4); let p = base, d = len(dir) > 1e-6 ? norm(dir) : UP
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    d = norm(add(steer(d, goal, pull / steps * (0.4 + t * 0.8)), [Math.cos(q + t * 5 * f) * wander * 0.3, 0, Math.sin(q + t * 5 * f) * wander * 0.3]))
    p = mad(p, d, L / steps)
    if (floor !== null && p[1] < floor) p = [p[0], floor, p[2]]
    pts.push(p)
  }
  const clean = cleanPath(pts), fs = frames(clean), last = clean[clean.length - 1]
  return { pts: clean, fs, top: last, dir: fs[fs.length - 1].y }
}

/**
 * A single watertight reef boulder or intertidal holdfast stone seated firmly in the ground (y <= 0).
 * Always rigid (part=0), so algae, corals or cascades anchored on it never slip and zero open edges exist.
 */
export function rockMound(ctx, m, center, rx, ry, rz, { seed = 0, dark = 0.45, tintCol = null, glow = 0 } = {}) {
  const { pal } = ctx, nu = ctx.k(24, 10), nv = ctx.k(12, 6), baseCol = tintCol ?? mixc([0.11, 0.1, 0.095], pal.base, 0.45)
  const sink = Math.min(ry * 0.025, 0.004), rows = nv + 2
  const domePt = (u, vd) => {
    const a = u * TAU, b = vd * Math.PI * 0.5
    const n = 1 + 0.18 * fbm(Math.cos(a) * 2.1 + seed, Math.sin(b) * 2.1, Math.sin(a) * 2.1, 3) + 0.07 * Math.sin(a * 5 + seed)
    const r = Math.cos(b) * n, y = Math.sin(b) * ry * (0.9 + 0.15 * n) - sink * (1 - vd)
    return [center[0] + Math.cos(a) * rx * r, center[1] + y, center[2] + Math.sin(a) * rz * r]
  }
  const bot = [center[0], center[1] - sink, center[2]]
  m.at().bind(0, 0).flex(0)
  rigid(m, () => {
    // One continuous closed manifold: j=0 bottom pole -> j=1 underside ring -> j=2..rows dome to crest pole.
    surface(m, nu, rows, (u, v) => {
      const j = Math.round(v * rows)
      if (j === 0) return bot
      if (j === 1) return lerp(bot, domePt(u, 0), 0.92)
      return domePt(u, (j - 2) / nv)
    }, {
      loop: true,
      paint: (u, v, p) => {
        const j = Math.round(v * rows)
        if (j < 2) { m.skin(0.05, 0.1).ink(tint(baseCol, 0.4), 0.4).glow(); return }
        const vd = (j - 2) / nv
        const n = fbm(p[0] / Math.max(0.05, rx) * 3 + seed, p[1] / Math.max(0.05, ry) * 3, p[2] / Math.max(0.05, rz) * 3, 2)
        const c = mixc(tint(baseCol, dark + 0.45 * vd + 0.25 * n), pal.stemAt(0.25), 0.25 * vd)
        m.skin(0.08, 0.22).ink(c, 0.55 + 0.45 * vd).glow(pal.glow, glow * smooth(0.3, 0.9, n + 0.4) * ctx.lit)
      },
    })
  })
  m.at()
  return {
    topAt: (a, q = 0.5) => {
      const b = (1 - clamp(q)) * Math.PI * 0.48 + 0.04
      const n = 1 + 0.18 * fbm(Math.cos(a) * 2.1 + seed, Math.sin(b) * 2.1, Math.sin(a) * 2.1, 3) + 0.07 * Math.sin(a * 5 + seed)
      const r = Math.cos(b) * n, y = Math.sin(b) * ry * (0.9 + 0.15 * n)
      const p = [center[0] + Math.cos(a) * rx * r, center[1] + Math.max(0.005, y), center[2] + Math.sin(a) * rz * r]
      const dn = norm([Math.cos(a) * Math.cos(b) / rx, Math.sin(b) / ry, Math.sin(a) * Math.cos(b) / rz])
      return { p, n: dn }
    },
  }
}

/**
 * Reusable organic leaf blade grown along +y of frame f, face +z.
 * stem: true pivots every row on its own midrib point (part=0) so leaves wave cleanly without beating through stems or neighbours.
 */
export function leafBlade(ctx, m, f, L, W, {
  serr = 0, teeth = 9, cup = 0.18, curl = 0.22, ruffle = 0, waves = 5,
  quilt = 0, gloss = 0.65, soft = 0.6, tone = 0, veinGlow = 0.25,
  edgeGlow = 0, flex = 0.14, phase = 0, nu = 8, nv = 12,
  shape = 'ovate', colorAt = null, keepPivot = false, stem = false,
} = {}) {
  const { pal, lit } = ctx, cnu = ctx.k(nu, 3), cnv = ctx.k(nv, 4)
  const wAt = v => {
    if (shape === 'lance') return Math.sin(Math.PI * clamp(0.05 + v * 0.95)) ** 0.78 * (1.15 - 0.42 * v)
    if (shape === 'heart') return Math.sin(Math.PI * clamp(v ** 0.62)) ** 0.65 * (1.18 - 0.3 * v)
    if (shape === 'spoon') return Math.sin(Math.PI * clamp(v ** 1.3)) ** 0.55 * (0.45 + 0.72 * v)
    return Math.sin(Math.PI * clamp(0.04 + v * 0.96)) ** 0.7 * (1.06 - 0.22 * v)
  }
  const midLoc = v => {
    const arch = -curl * L * v * v * 0.38
    const dip = shape === 'heart' ? -L * 0.08 * smooth(0.2, 0, v) : 0
    return [0, v * L + dip, arch]
  }
  const prevHeld = m.held
  if (keepPivot) { m.f = f; m.k = 1 } else m.at(f, 1)
  surface(m, cnu, cnv, (u, v) => {
    const x = (u - 0.5) * 2, ax = Math.abs(x)
    const saw = serr ? 1 - serr * (1 - ((v * teeth) % 1)) * smooth(0.08, 0.25, v) * (1 - smooth(0.88, 1, v)) : 1
    const hw = W * 0.5 * wAt(v) * saw
    const arch = -curl * L * v * v * 0.38
    const trough = Math.pow(ax, 1.5) * hw * cup * 1.6
    const frill = ruffle ? Math.sin(v * waves * TAU + x * 2.5) * ruffle * hw * ax * ax : 0
    const blister = quilt ? Math.sin(v * 26 + ax * 4) * Math.cos(ax * 9) * quilt * hw * 0.14 * (1 - ax * 0.4) : 0
    const dip = shape === 'heart' ? -L * 0.08 * (1 - ax * ax) * smooth(0.2, 0, v) : 0
    return [x * hw, v * L + dip, arch + trough + frill + blister]
  }, {
    thin: true,
    paint: (u, v, p) => {
      const ax = Math.abs(u - 0.5) * 2, mid = 1 - smooth(0, 0.14, ax)
      const rib = Math.abs(Math.sin((v * Math.max(4, teeth * 0.65) - ax * 0.95) * Math.PI)) ** 14 * (1 - ax * 0.5)
      const edge = smooth(0.82, 1, ax)
      const baseC = colorAt ? colorAt(u, v, ax) : pal.leafAt(clamp(0.16 + tone + v * 0.48 + ax * 0.14))
      const c = mixc(baseC, pal.rim, clamp(mid * 0.28 + rib * 0.18 + edge * 0.12))
      if (stem) m.root(midLoc(v), UP, false)
      if (flex > 0) m.flex(L * flex, v, phase)
      else m.flex(0, 0, phase)
      m.skin(soft, gloss).ink(ctx.mark(c, m.world(p), v), 0.62 + 0.38 * v)
        .glow(edgeGlow > veinGlow ? pal.glow2 : pal.glow, clamp(mid * veinGlow + rib * veinGlow * 0.65 + edge * edgeGlow) * lit)
    },
  })
  if (keepPivot) { m.at(); m.held = prevHeld } else m.at()
}

/** A curved tapering calyx of pointed sepals rooted cleanly on the stem axis at r = 0 (never floats or slips). */
export function calyxCup(ctx, m, f, R, { n = 5, L = 1.2, width = 0.32, flare = 0.7, dark = 0.78, glow = 0.12, phase = 0, keepPivot = false } = {}) {
  const { pal, lit } = ctx, prevHeld = m.held
  if (keepPivot) { m.f = f; m.k = R } else m.at(f, R)
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, ca = Math.cos(a), sa = Math.sin(a)
    surface(m, ctx.k(4, 2), ctx.k(7, 4), (u, v) => {
      const s = (u - 0.5) * 2, w = width * Math.sin(Math.PI * clamp(0.08 + v * 0.92)) ** 0.7 * (1 - v * 0.3)
      const r = v * L * flare + v * v * L * 0.22
      const y = v * L * (0.95 - flare * 0.45) - v * v * L * 0.25 + s * s * w * 0.2
      return [ca * r - sa * s * w, y, sa * r + ca * s * w]
    }, {
      thin: true,
      paint: (u, v) => {
        const edge = Math.abs(u - 0.5) * 2
        m.flex(0, 0, phase).skin(0.45, 0.5).ink(tint(pal.stemAt(clamp(0.18 + v * 0.55)), dark), 0.55 + 0.45 * v)
          .glow(pal.glow, smooth(0.75, 1, edge) * glow * lit)
      },
    })
  }
  if (keepPivot) { m.at(); m.held = prevHeld } else m.at()
}

/** Five- or six-petal starry wildflower built cleanly closed and slip-free inside current pivot. */
export function starFlower(ctx, m, f, R, {
  petals = 5, cup = 0.32, wide = 0.44, glowCore = 0.9, pale = 0.78,
  petalCol = null, coreCol = null, keepPivot = true, phase = 0, flex = 0.06,
} = {}) {
  const { pal, lit } = ctx, prevHeld = m.held
  const pCol = petalCol ?? mixc(pal.rim, [1, 1, 1], pale * 0.65)
  const cCol = coreCol ?? mixc(pal.glow2, pal.tip, 0.5)
  if (keepPivot) { m.f = f; m.k = R } else m.at(f, R)
  solidTurned(m, [0, -0.18, 0], UP, 0.16, [[0, -0.2], [0.5, 0], [1, 0.65], [0.7, 1.2], [0, 1.3]], {
    sides: ctx.sides(6),
    paint: v => m.flex(0, 0, phase).skin(0.4, 0.45).ink(pal.stemAt(0.35 + v * 0.35), 0.6 + 0.4 * v).glow(),
  })
  for (let i = 0; i < petals; i++) {
    const a = i / petals * TAU, ca = Math.cos(a), sa = Math.sin(a)
    surface(m, ctx.k(5, 3), ctx.k(7, 4), (u, v) => {
      const s = (u - 0.5) * 2, w = wide * Math.sin(Math.PI * clamp(0.08 + v * 0.92)) ** 0.65 * (0.9 + 0.2 * v)
      const r = 0.06 + v * 0.98, y = 0.04 + v * cup - v * v * 0.12 + s * s * w * 0.25
      return [ca * r - sa * s * w * 0.5, y, sa * r + ca * s * w * 0.5]
    }, {
      thin: true,
      paint: (u, v) => {
        const s = Math.abs(u - 0.5) * 2, throat = smooth(0.35, 0, v)
        const c = mixc(mixc(pCol, pal.discAt(0.65), 0.25 * v), pal.throat, throat * 0.45)
        if (flex > 0) m.flex(flex, v, phase)
        else m.flex(0, 0, phase)
        m.skin(0.82, 0.45, 0.08).ink(c, 0.72 + 0.28 * v)
          .glow(throat > 0.3 ? pal.glow2 : pal.glow, (throat * 0.45 + smooth(0.82, 1, s) * 0.15) * lit)
      },
    })
  }
  solidTurned(m, [0, 0.05, 0], UP, 0.2, [[0, 0], [0.8, 0.18], [1, 0.55], [0.75, 0.95], [0, 1.15]], {
    sides: ctx.sides(7),
    paint: v => m.flex(0, 0, phase).skin(0.65, 0.85).ink(cCol, 0.75 + 0.25 * v).glow(pal.glow2, (0.55 + 0.45 * v) * glowCore * lit),
  })
  if (keepPivot) { m.at(); m.held = prevHeld } else m.at()
}

/** A closed smooth ovoid/sphere drawn in local space (unit radius, stretch sy), outward normals. */
export function closedBlob(m, nu, nv, pos, opts = {}) {
  return surface(m, nu, nv, (u, v) => {
    const a = u * TAU, b = v * Math.PI
    return pos(a, b, Math.cos(a) * Math.sin(b), -Math.cos(b), Math.sin(a) * Math.sin(b))
  }, { loop: true, ...opts })
}

/** Check if all parts in a list have safe ground clearance; clamps y above minY. */
export const liftY = (p, minY) => p[1] < minY ? [p[0], minY, p[2]] : p
