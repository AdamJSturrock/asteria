// Shared geometry, sealing, palette-shifting, stem and foliage helpers for structure families and modules.
import {
  add, clamp, cross, curve, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU,
} from '../core/math.js'
import { ramp, tune } from '../core/color.js'
import { frames, surface, tube } from '../core/shapes.js'

export const UP = [0, 1, 0]
export const DOWN = [0, -1, 0]

/** Minimal foot skeleton so custom builds can invoke stock.roots(). */
export const foot = (r, p = [0, 0, 0]) => ({
  limbs: [{ nodes: [{ p, r, t: 0, flex: 0, phase: 0 }, { p: add(p, [0, Math.max(r, 0.02), 0]), r, t: 0.1, flex: 0.1, phase: 0 }], depth: 0 }],
  tips: [],
})

/** Resample a path to n + 1 evenly spaced points by arc length. */
export function even(pts, n = pts.length - 1) {
  const L = [0]
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + dist(pts[i], pts[i - 1]))
  const out = [], total = L[L.length - 1]
  for (let i = 0, j = 0; i <= n; i++) {
    const d = total * i / n
    while (j < pts.length - 2 && L[j + 1] < d) j++
    out.push(lerp(pts[j], pts[j + 1], clamp((d - L[j]) / (L[j + 1] - L[j] || 1))))
  }
  return out
}

/** Close any open boundary loops left in solid triangles written since index t0. */
export function seal(m, t0) {
  const L = m.solid, next = new Map(), count = new Map()
  const key = (a, b) => (a < b ? a * 1e7 + b : b * 1e7 + a)
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) {
    const k = key(L[t + e], L[t + (e + 1) % 3]); count.set(k, (count.get(k) ?? 0) + 1)
  }
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = L[t + e], b = L[t + (e + 1) % 3]
    if (count.get(key(a, b)) === 1) next.set(a, b)
  }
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
      const u = [P[p * 3] - c[0], P[p * 3 + 1] - c[1], P[p * 3 + 2] - c[2]]
      const v = [P[q * 3] - c[0], P[q * 3 + 1] - c[1], P[q * 3 + 2] - c[2]]
      n = add(n, cross(v, u))
    }
    if (len(n) < 1e-12) continue
    n = norm(n)
    const s0 = loop[0], j = m.v(c[0], c[1], c[2], 0, 1, 0)
    for (const [A, w] of [['inkA', 4], ['glowA', 4], ['skinA', 4], ['bindA', 4], ['rootA', 7]]) {
      m[A].set(m[A].slice(s0 * w, s0 * w + w), j * w)
    }
    m.posA.set(c, j * 3); m.norA.set(n, j * 3)
    for (let i = 0; i < loop.length; i++) L.push(j, loop[(i + 1) % loop.length], loop[i])
  }
}

/** Seamless closed tube round a loop of distinct points (holonomy-corrected, welded seam). */
export function closedTube(m, pts, { radius = () => 0.04, sides = 10, section, flat = 1, twist = 0, paint, thin = false, keepRoot = false } = {}) {
  const N = pts.length; if (N < 4) return -1
  const T = new Array(N)
  for (let i = 0; i < N; i++) {
    const d = sub(pts[(i + 1) % N], pts[(i - 1 + N) % N])
    T[i] = len(d) > 1e-8 ? norm(d) : UP
  }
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
  const full = err + Math.round(twist) * TAU
  for (let i = 0; i <= N; i++) {
    const nx = rotate(fs[i].x, fs[i].y, full * fs[i].t)
    fs[i].x = nx; fs[i].z = cross(nx, fs[i].y)
  }
  if (!m.held && !keepRoot) m.root(pts[0], fs[0].y)
  const R = fs.map(f => Math.max(1e-5, radius(f.t))), list = thin ? m.veil : m.solid, from = list.length
  const base = surface(m, sides, N, (u, v) => {
    const j = Math.round(v * N), f = fs[j], a = u * TAU, k = R[j] * (section ? section(a, f.t) : 1)
    const c = Math.cos(a) * k, s = Math.sin(a) * k * flat
    return [f.o[0] + f.x[0] * c + f.z[0] * s, f.o[1] + f.x[1] * c + f.z[1] * s, f.o[2] + f.x[2] * c + f.z[2] * s]
  }, { loop: true, thin, paint: paint && ((u, v, p, n) => { const f = fs[Math.round(v * N)]; paint(f.t, u * TAU, p, n, f.o) }) })
  const last = base + N * sides
  for (let i = from; i < list.length; i++) if (list[i] >= last) list[i] -= N * sides
  return base
}

/** Curved organic stem: each ring swells about its own centre (part = false) so attached parts never tear. */
export function stalk(ctx, m, pts, r0, r1, {
  f0 = 0, f1 = 0.4, flexFn, ph = 0, dark = 0.72, ribs = 6, glow = 0.16, glowCol, flare = 0.75, sides = 10,
  inside = 0, cap = 'round', twist = 0, soft = 0.3, gloss = 0.5, pearl = 0.08, tone = [0.06, 0.72], pal: palIn,
} = {}) {
  const pal = palIn ?? ctx.pal, lit = ctx.lit, P = even(pts, Math.max(6, pts.length - 1)), fs = frames(P), N = P.length - 1
  const t0 = inside / (fs.length_ || 1), tri = m.solid.length, gc = glowCol ?? pal.glow
  m.at()
  tube(m, fs, {
    keepRoot: true, sides: ctx.sides(sides), cap, twist,
    radius: t => {
      const rr = typeof r0 === 'function' ? r0(t) : mix(r0, r1, t ** 0.88)
      return Math.max(ctx.height * 0.0018, rr * (1 + flare * Math.exp(-t * 13))) * (inside ? Math.sqrt(smooth(0, t0, t)) : 1)
    },
    section: ribs ? a => 1 - 0.11 * Math.abs(Math.cos(a * ribs * 0.5)) ** 2 : undefined,
    paint: (t, a, p) => {
      const f = flexFn ? flexFn(t) : mix(f0, f1, t)
      const c = pal.stemAt(clamp(mix(tone[0], tone[1], t))).map(x => x * dark)
      const ridge = ribs ? smooth(0.75, 1, Math.abs(Math.sin(a * ribs * 0.5))) : 0
      m.root(P[Math.min(N, Math.round(t * N))], UP, false).bind(f, ph).flex(0)
        .skin(soft, gloss, pearl).ink(ctx.mark(c, p, t), ctx.ground(p))
        .glow(gc, (smooth(0.65, 1, t) * glow + ridge * glow * 0.45) * lit)
    },
  })
  seal(m, tri)
  return P
}

/** Grounded stock roots converted to ground-stem tissue so they never slip from trunk flares. */
export function groundRoots(ctx, m, stock, sk) {
  const from = m.n, t0 = m.solid.length
  stock.roots(ctx, m, sk)
  seal(m, t0)
  for (let i = from; i < m.n; i++) {
    m.rootA.set([m.posA[i * 3], 0, m.posA[i * 3 + 2], 0, 1, 0, 0], i * 7)
    m.bindA[i * 4] = m.skinA[i * 4 + 3] * 0.18
    m.bindA[i * 4 + 2] = 0
  }
}

/** Shift a painted palette's hue, lightness and chroma so nested scales and guest tiers read clearly apart. */
export function shiftPal(pal, dh = 0, dL = 0, kC = 1) {
  const s = c => tune(c, dL, kC, dh)
  const base = s(pal.base), stem = s(pal.stem), top = s(pal.top), disc = s(pal.disc)
  const throat = s(pal.throat), rim = s(pal.rim), tip = s(pal.tip), thread = s(pal.thread)
  const glow = tune(pal.glow, 0.02, Math.max(1, kC), dh * 0.85)
  const glow2 = tune(pal.glow2, 0.02, Math.max(1, kC), dh * 1.1)
  return {
    base, stem, top, disc, throat, rim, tip, thread, glow, glow2,
    stemAt: ramp([base, stem, stem, top]),
    discAt: ramp([throat, disc, disc, rim]),
    backAt: ramp([top, tune(disc, -0.14, 1.15), disc, rim]),
    nubAt: ramp([tune(disc, -0.12, 1.2), rim, tip]),
    threadAt: ramp([tune(rim, -0.08, 1.4), rim, thread, thread]),
    leafAt: ramp([stem, top, disc, rim]),
  }
}

/** Sculpted organic mossy bark-pocket / root-cushion seated at f.o to cradle epiphytes or bridge bases. */
export function graftCollar(ctx, m, f, r, h, { pal: palIn, dark = 0.52, glow = 0.08, ribs = 7, sides = 10, sink = 0.35, rootlets = 0 } = {}) {
  const pal = palIn ?? ctx.pal, nu = ctx.k(sides * 2, 10), nv = 5
  const baseF = { ...f, o: mad(f.o, f.y, -h * sink) }
  m.at(baseF, 1)
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, b = v * Math.PI
    const rib = 1 + 0.14 * Math.sin(a * ribs) * Math.sin(b) + 0.06 * Math.cos(a * (ribs - 2))
    const rad = Math.sin(b) * r * rib * (v > 0.55 ? mix(1, 0.84, (v - 0.55) / 0.45) : 1)
    const y = (1 - Math.cos(b)) * 0.5 * h * (1 + 0.09 * Math.cos(a * ribs))
    return [Math.cos(a) * rad, y, Math.sin(a) * rad]
  }, {
    loop: true, paint: (u, v) => {
      const edge = Math.sin(v * Math.PI)
      m.skin(0.45, 0.38, 0.04).ink(pal.stemAt(clamp(0.08 + v * 0.32)).map(c => c * dark), 0.45 + 0.48 * v)
        .glow(pal.glow, edge * glow * ctx.lit)
    },
  })
  // Optional fine clasping rootlets gripping downward over the host branch
  for (let k = 0; k < rootlets; k++) {
    const a = k / rootlets * TAU + 0.3, ca = Math.cos(a), sa = Math.sin(a)
    const pts = [
      [ca * r * 0.55, h * 0.55, sa * r * 0.55],
      [ca * r * 1.05, h * 0.22, sa * r * 1.05],
      [ca * r * 1.28, -h * 0.25, sa * r * 1.28],
    ]
    const t0 = m.solid.length
    tube(m, pts, {
      keepRoot: true, sides: 4, cap: 'point', radius: t => r * mix(0.14, 0.04, t),
      paint: t => m.skin(0.35, 0.42).ink(pal.stemAt(0.12 + t * 0.22).map(c => c * dark), 0.55 + 0.35 * (1 - t)).glow(),
    })
    seal(m, t0)
  }
  m.at()
}

/** Graceful asymmetric spray of slender tapering curved leaves (stem-bound, zero beating slip). */
export function leafSpray(ctx, m, anchor, dir, L, { pal = ctx.pal, count = 7, flex = 0.25, phase = 0.2, offset = [0, 0, 0] } = {}) {
  const { rng, lit } = ctx, from = m.n, f = frame(anchor, dir)
  const n = Math.max(4, Math.round(count * clamp(0.5 + ctx.detail * 0.5, 0.5, 1)))
  const a0 = rng.range(0, TAU)
  m.at(f, L)
  // Small dark terminal bud-sheath dressing the stem tip
  const bt0 = m.solid.length
  tube(m, [[0, -0.06, 0], [0, 0.06, 0], [0, 0.16, 0]], {
    keepRoot: true, sides: 5, cap: 'round', radius: t => mix(0.08, 0.04, t),
    paint: t => m.skin(0.35, 0.5).ink(pal.stemAt(0.18 + t * 0.3).map(c => c * 0.65)).glow(),
  })
  seal(m, bt0)
  for (let k = 0; k < n; k++) {
    const q = k / n, a = a0 + k * GOLDEN, ca = Math.cos(a), sa = Math.sin(a)
    const lenK = mix(0.58, 1.08, 1 - Math.abs(q - 0.55)) * rng.range(0.85, 1.15)
    const wK = mix(0.13, 0.18, q), flare = mix(0.38, 0.96, q), droop = mix(0.14, 0.42, q)
    surface(m, 3, 6, (u, v) => {
      const s = (u - 0.5) * 2
      const bw = wK * Math.sin(Math.PI * clamp(0.05 + v * 0.95)) ** 0.78 * (1 - v * 0.25)
      const rad = 0.03 + v * lenK * flare
      const y = 0.04 + v * lenK * (0.92 - flare * 0.42) - v * v * lenK * droop + Math.abs(s) * bw * 0.22
      return [ca * rad - sa * s * bw, y, sa * rad + ca * s * bw]
    }, {
      thin: true, paint: (u, v) => {
        const edge = Math.abs(u - 0.5) * 2
        m.skin(0.7, 0.52, 0.14).ink(pal.leafAt(clamp(0.14 + v * 0.68)).map(c => c * 0.88), 0.52 + 0.48 * v)
          .glow(pal.glow, (smooth(0.82, 1, edge) * 0.32 + smooth(0.82, 1, v) * 0.38) * lit)
      },
    })
  }
  m.at()
  unifyStem(m, from, anchor, dir, { flex, phase, swing: L * 0.15, span: L * 1.15, swayPhase: phase, offset })
}

/** Build a frame whose +y points along `dir`, with optional hint. */
export function aimFrame(o, dir, hint) {
  return frame(o, dir, hint)
}

/**
 * Lock every vertex written since `from` as stem-coupled tissue (part = 0):
 * root = p - offset so breathing/throbbing moves the whole unit rigidly by `offset * gulp` (matching its host stem),
 * beating is identically 0 (zero tearing against host stems or neighbours), and sway glides smoothly out from `pivot`.
 */
export function unifyStem(m, from, pivot, axis, {
  flex = 0, phase = 0, swing = 0, span = 1, swayPhase = phase, offset = [0, 0, 0],
} = {}) {
  const P = m.posA, R = m.rootA, B = m.bindA, S = m.skinA
  const ax = norm(axis), inv = 1 / Math.max(span, 1e-4)
  const sp = swayPhase - Math.floor(swayPhase), ph = phase - Math.floor(phase)
  const ox = offset[0], oy = offset[1], oz = offset[2]
  for (let i = from; i < m.n; i++) {
    const j = i * 7, q = i * 4, p = i * 3
    R[j] = P[p] - ox; R[j + 1] = P[p + 1] - oy; R[j + 2] = P[p + 2] - oz
    R[j + 3] = ax[0]; R[j + 4] = ax[1]; R[j + 5] = ax[2]; R[j + 6] = 0
    B[q] = flex; B[q + 1] = ph; B[q + 2] = swing; B[q + 3] = sp
    const d = Math.hypot(P[p] - pivot[0], P[p + 1] - pivot[1], P[p + 2] - pivot[2])
    S[q + 3] = clamp(d * inv, 0, 1)
  }
}

/** Lock every vertex written since `from` to one unified pivot, host bind and smooth distance-based swing. */
export function unifyCluster(m, from, pivot, axis, { flex = 0, phase = 0, swing = 0, span = 1, swayPhase = phase, part = 1 } = {}) {
  const P = m.posA, R = m.rootA, B = m.bindA, S = m.skinA
  const ax = norm(axis), inv = 1 / Math.max(span, 1e-4)
  const sp = swayPhase - Math.floor(swayPhase), ph = phase - Math.floor(phase)
  for (let i = from; i < m.n; i++) {
    const j = i * 7, q = i * 4, p = i * 3
    R[j] = pivot[0]; R[j + 1] = pivot[1]; R[j + 2] = pivot[2]
    R[j + 3] = ax[0]; R[j + 4] = ax[1]; R[j + 5] = ax[2]; R[j + 6] = part
    B[q] = flex; B[q + 1] = ph; B[q + 2] = swing; B[q + 3] = sp
    const d = Math.hypot(P[p] - pivot[0], P[p + 1] - pivot[1], P[p + 2] - pivot[2])
    S[q + 3] = clamp(d * inv, 0, 1)
  }
}

/** Copy exact motion attributes of vertex `hostV` onto every vertex written since `from`. */
export function stickToVertex(m, hostV, from, hostAlong = null) {
  const R = m.rootA, B = m.bindA, S = m.skinA, al = hostAlong ?? S[hostV * 4 + 3]
  for (let i = from; i < m.n; i++) {
    for (let k = 0; k < 7; k++) R[i * 7 + k] = R[hostV * 7 + k]
    for (let k = 0; k < 4; k++) B[i * 4 + k] = B[hostV * 4 + k]
    S[i * 4 + 3] = al
  }
}
