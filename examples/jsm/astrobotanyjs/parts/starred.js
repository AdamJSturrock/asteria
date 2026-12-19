// Shared geometry helpers for the starred families.
import { add, clamp, cross, dist, dot, len, lerp, mad, mix, mul, norm, perp, rotate, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube } from '../core/shapes.js'
import { implicit } from '../core/implicit.js'
import { stock } from '../grow.js'

export const UP = [0, 1, 0]
export const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
export const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k]

/** Small turned profiles with a closed sunk foot so no open ring shows where they meet a curved surface. */
export const SUNK = Object.fromEntries(Object.entries(PROFILES).map(([k, p]) => [k, [[0, -0.45], [p[0][0], -0.35], ...p]]))

/** Minimal foot skeleton so custom builds can call stock.roots(). */
export const foot = (r, p = [0, 0, 0]) => ({
  limbs: [{ nodes: [{ p, r, t: 0, flex: 0, phase: 0 }, { p: add(p, [0, r, 0]), r, t: 0.1, flex: 0.1, phase: 0 }], depth: 0 }],
  tips: [],
})

/** Resample a polyline to n + 1 evenly spaced points by arc length. */
export function even(pts, n = Math.max(2, pts.length - 1)) {
  const L = [0]
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + dist(pts[i], pts[i - 1]))
  const total = L[L.length - 1], out = []
  if (!(total > 1e-9)) return Array.from({ length: n + 1 }, () => pts[0])
  for (let i = 0, j = 0; i <= n; i++) {
    const d = total * i / n
    while (j < pts.length - 2 && L[j + 1] < d) j++
    out.push(lerp(pts[j], pts[j + 1], clamp((d - L[j]) / ((L[j + 1] - L[j]) || 1))))
  }
  return out
}

/** Point along a polyline by arc-length fraction t in 0..1. */
export function pathAt(pts) {
  const L = [0]
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + dist(pts[i], pts[i - 1]))
  const total = L[L.length - 1] || 1
  return t => {
    const d = clamp(t) * total
    let i = 1
    while (i < L.length - 1 && L[i] < d) i++
    return lerp(pts[i - 1], pts[i], clamp((d - L[i - 1]) / ((L[i] - L[i - 1]) || 1)))
  }
}

/** Close every open ring left in solid triangles written since index t0 so no open tube ends show. */
export function seal(m, t0) {
  const L = m.solid, next = new Map(), count = new Map(), key = (a, b) => a < b ? a * 1e7 + b : b * 1e7 + a
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) {
    const k = key(L[t + e], L[t + (e + 1) % 3])
    count.set(k, (count.get(k) ?? 0) + 1)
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

/** Draw a solid tube and immediately close any open end rings so no open edges remain in m.solid. */
export function sealedTube(m, path, opts) {
  const t0 = m.solid.length
  const out = tube(m, path, opts)
  if (!opts?.thin && !opts?.glass) seal(m, t0)
  return out
}

/** Stock roots pinned to the ground as stems so they swell with the earth and never slip. */
export function groundedRoots(ctx, m, sk) {
  const from = m.n, t0 = m.solid.length
  stock.roots(ctx, m, sk)
  seal(m, t0)
  for (let i = from; i < m.n; i++) {
    m.rootA.set([m.posA[i * 3], 0, m.posA[i * 3 + 2], 0, 1, 0, 0], i * 7)
    m.bindA[i * 4] = 0
    m.bindA[i * 4 + 2] = 0
  }
}

/** Seamless closed tube round a loop of distinct points (holonomy-corrected frames, welded end ring). */
export function closedTube(m, pts, { radius = () => 0.04, sides = 10, section, flat = 1, twist = 0, paint, thin = false, glass = false, keepRoot = false } = {}) {
  const N = pts.length; if (N < 4) return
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
  const R = fs.map(f => Math.max(1e-5, radius(f.t)))
  const list = glass ? m.clear : thin ? m.veil : m.solid, from = list.length
  const base = surface(m, sides, N, (u, v) => {
    const j = Math.round(v * N), f = fs[j], a = u * TAU, k = R[j] * (section ? section(a, f.t) : 1)
    const c = Math.cos(a) * k, s = Math.sin(a) * k * flat
    return [f.o[0] + f.x[0] * c + f.z[0] * s, f.o[1] + f.x[1] * c + f.z[1] * s, f.o[2] + f.x[2] * c + f.z[2] * s]
  }, { loop: true, thin, glass, paint: paint && ((u, v, p, n) => { const f = fs[Math.round(v * N)]; paint(f.t, u * TAU, p, n, f.o) }) })
  const last = base + N * sides
  for (let i = from; i < list.length; i++) if (list[i] >= last) list[i] -= N * sides
  return base
}

/** Closest distance between two 3D line segments (a0, a1) and (b0, b1). */
export function segDist(a0, a1, b0, b1) {
  const u = sub(a1, a0), v = sub(b1, b0), w = sub(a0, b0)
  const a = dot(u, u), b = dot(u, v), c = dot(v, v), d = dot(u, w), e = dot(v, w)
  const D = a * c - b * b
  let sN, sD = D, tN, tD = D
  if (D < 1e-10) { sN = 0; sD = 1; tN = e; tD = c }
  else {
    sN = b * e - c * d; tN = a * e - b * d
    if (sN < 0) { sN = 0; tN = e; tD = c }
    else if (sN > sD) { sN = sD; tN = e + b; tD = c }
  }
  if (tN < 0) {
    tN = 0
    if (-d < 0) sN = 0
    else if (-d > a) sN = sD
    else { sN = -d; sD = a }
  } else if (tN > tD) {
    tN = tD
    if (-d + b < 0) sN = 0
    else if (-d + b > a) sN = sD
    else { sN = -d + b; sD = a }
  }
  const sc = Math.abs(sN) < 1e-10 ? 0 : sN / sD, tc = Math.abs(tN) < 1e-10 ? 0 : tN / tD
  const dp = [w[0] + sc * u[0] - tc * v[0], w[1] + sc * u[1] - tc * v[1], w[2] + sc * u[2] - tc * v[2]]
  return Math.hypot(dp[0], dp[1], dp[2])
}

/**
 * Run implicit() into a temporary buffer and keep only connected components rooted on the ground (y < cell * 2).
 * Prevents clipped minimal-surface ridges from leaving isolated floating specks. Returns kept vertex list for dressing.
 */
export function meltGrounded(m, { write, collect, ...opts }) {
  const P = [], N = [], Q = []
  const sink = {
    n: 0,
    v(x, y, z, nx, ny, nz) { P.push(x, y, z); N.push(nx, ny, nz); return this.n++ },
    quad(a, b, c, d) { Q.push(a, b, c, d) },
  }
  const { cell } = implicit(sink, opts), n = sink.n
  const up = new Int32Array(n)
  for (let i = 0; i < n; i++) up[i] = i
  const find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  for (let i = 0; i < Q.length; i += 4) for (let j = 1; j < 4; j++) {
    const a = find(Q[i]), b = find(Q[i + j])
    if (a !== b) up[a] = b
  }
  const low = new Map(), size = new Map()
  for (let i = 0; i < n; i++) {
    const r = find(i)
    low.set(r, Math.min(low.get(r) ?? 1e9, P[i * 3 + 1]))
    size.set(r, (size.get(r) ?? 0) + 1)
  }
  let biggest = -1, bestSize = 0
  for (const [r, s] of size) if (s > bestSize) { bestSize = s; biggest = r }
  const at = new Int32Array(n).fill(-1), kept = []
  for (let i = 0; i < n; i++) {
    const r = find(i)
    // Keep any substantial component anchored on the floor (or the single largest component as a safety fallback).
    if ((low.get(r) < cell * 2.2 && size.get(r) > 12) || (bestSize > 0 && r === biggest && low.get(r) < cell * 5)) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]
      const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2]
      write?.(x, y, z, nx, ny, nz)
      at[i] = m.v(x, y, z, nx, ny, nz)
      if (collect) kept.push([x, y, z, nx, ny, nz])
    }
  }
  for (let i = 0; i < Q.length; i += 4) {
    const a = at[Q[i]], b = at[Q[i + 1]], c = at[Q[i + 2]], d = at[Q[i + 3]]
    if (a >= 0 && b >= 0 && c >= 0 && d >= 0) m.quad(a, b, c, d)
  }
  return { cell, vertices: kept.length, kept }
}
