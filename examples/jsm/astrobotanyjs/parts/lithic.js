// Shared helpers, mineral palettes and closed-mesh organs for team lithic: stone, metal and fire.
import { add, clamp, cross, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU, toWorld } from '../core/math.js'
import { cells, fbm } from '../core/noise.js'
import { frames, outline, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { deepRoots, ROOTS } from './roots.js'

export const UP = [0, 1, 0]
export const DOWN = [0, -1, 0]

export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const tint = (c, k) => [clamp(c[0] * k), clamp(c[1] * k), clamp(c[2] * k)]
export const outDir = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]
export const rooted = (p, d = 0.35) => [[0, -d], ...p]

export function safeFrame(o, y = UP, hint = null) {
  const yl = len(y), yy = yl > 1e-6 ? mul(y, 1 / yl) : UP
  return frame(o, yy, hint)
}

/** Drop near-duplicate points so frames() and tube() never produce degenerate normals. */
export function cleanPath(pts, eps = 1e-5) {
  const out = []
  for (const p of pts) if (!out.length || dist(p, out[out.length - 1]) > eps) out.push(p)
  if (out.length === 1) out.push([out[0][0], out[0][1] + eps * 10, out[0][2]])
  return out
}

/** Resample a path to n + 1 evenly spaced points. */
export function even(pts, n = pts.length - 1) {
  const c = cleanPath(pts), L = [0]
  for (let i = 1; i < c.length; i++) L.push(L[i - 1] + dist(c[i], c[i - 1]))
  const out = [], total = L[L.length - 1] || 1
  for (let i = 0, j = 0; i <= n; i++) {
    const d = total * i / n
    while (j < c.length - 2 && L[j + 1] < d) j++
    out.push(lerp(c[j], c[j + 1], clamp((d - L[j]) / (L[j + 1] - L[j] || 1))))
  }
  return out
}

/** Point and unit tangent along a polyline at t in 0..1. */
export function atPath(pts, t) {
  const n = pts.length - 1
  if (n <= 0) return { p: pts[0] ?? [0, 0, 0], d: UP }
  const f = clamp(t) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i
  const p = lerp(pts[i], pts[i + 1], u)
  const d0 = sub(pts[Math.min(n, i + 1)], pts[Math.max(0, i)]), dl = len(d0)
  return { p, d: dl > 1e-6 ? mul(d0, 1 / dl) : UP }
}

export function segDist(p, a, b) {
  const ab = sub(b, a), l2 = Math.max(1e-12, dot(ab, ab))
  const t = clamp(dot(sub(p, a), ab) / l2)
  return len(sub(p, mad(a, ab, t)))
}

export function limbGap(p, limbs, skip = []) {
  let d = 1e9
  for (const l of limbs) if (!skip.includes(l)) for (let k = 1; k < l.nodes.length; k++) {
    d = Math.min(d, segDist(p, l.nodes[k - 1].p, l.nodes[k].p) - Math.max(l.nodes[k - 1].r, l.nodes[k].r))
  }
  return d
}

/** Minimal skeleton foot so stock ROOTS can anchor custom-built stone bodies. */
export const foot = (r, p = [0, 0, 0]) => ({
  limbs: [{ nodes: [{ p, r, t: 0, flex: 0, phase: 0 }, { p: [p[0], p[1] + Math.max(0.02, r), p[2]], r, t: 0.1, flex: 0.1, phase: 0 }], depth: 0 }],
  tips: [],
})

/**
 * Roots anchored on the soil so they never tear at forks when the plant breathes or beats.
 * Every root vertex takes its pivot directly beneath it on y = 0 as a stem.
 */
export function groundRoots(ctx, m, sk, { label = 'roots', share = 1, stone = false, tone = null } = {}) {
  const from = m.n, t0 = m.solid.length, c = ctx.fork(label), kind = ROOTS[ctx.genome.roots] ? ctx.genome.roots : 'none'
  m.at().flex(0).glow()
  ROOTS[kind]({ ...c, g: { ...ctx.g, rootCount: Math.max(2, Math.round((ctx.g.rootCount ?? 6) * share)) } }, m, sk)
  if (ctx.g.deep) deepRoots(ctx.fork('deep' + label), m.at().flex(0).glow(), sk)
  seal(m, t0)
  const R = m.rootA, P = m.posA, S = m.skinA, I = m.inkA, G = m.glowA, still = kind === 'stilts' || stone
  const rock = tone ?? [0.06, 0.056, 0.058]
  for (let i = from; i < m.n; i++) {
    const j = i * 7, q = i * 4
    R[j] = P[i * 3]; R[j + 1] = still ? P[i * 3 + 1] : 0; R[j + 2] = P[i * 3 + 2]
    R[j + 3] = 0; R[j + 4] = 1; R[j + 5] = 0; R[j + 6] = 0
    if (stone) {
      I[q] = mix(I[q] * 0.35, rock[0], 0.72)
      I[q + 1] = mix(I[q + 1] * 0.35, rock[1], 0.72)
      I[q + 2] = mix(I[q + 2] * 0.35, rock[2], 0.72)
      S[q] = 0.04; S[q + 1] = 0.18; S[q + 2] = 0
      G[q + 3] *= 0.12
    }
  }
  const pts = []
  for (let i = from; i < m.n; i += 3) pts.push([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]])
  return pts
}

/** Close any open boundary rings left in solid triangles since index t0 so solid bodies are watertight. */
export function seal(m, t0) {
  const L = m.solid, next = new Map(), count = new Map(), key = (a, b) => a < b ? a * 1e7 + b : b * 1e7 + a
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) {
    const k = key(L[t + e], L[t + (e + 1) % 3]); count.set(k, (count.get(k) ?? 0) + 1)
  }
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) {
    const a = L[t + e], b = L[t + (e + 1) % 3]; if (count.get(key(a, b)) === 1) next.set(a, b)
  }
  const P = m.posA, done = new Set(), end = L.length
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
    n = norm(n); const s0 = loop[0], j = m.v(c[0], c[1], c[2], 0, 1, 0)
    for (const [A, w] of [['inkA', 4], ['glowA', 4], ['skinA', 4], ['bindA', 4], ['rootA', 7]]) m[A].set(m[A].slice(s0 * w, s0 * w + w), j * w)
    m.posA.set(c, j * 3); m.norA.set(n, j * 3)
    for (let i = 0; i < loop.length; i++) L.push(j, loop[(i + 1) % loop.length], loop[i])
  }
  return L.length - end
}

/** Stone and metal stay rigid: every vertex pivots on itself as a stem so breathing and beating never turn rock to rubber. */
export function rigid(m, fn, flex = null, phase = null) {
  const from = m.n; fn()
  const R = m.rootA, P = m.posA, B = m.bindA
  for (let i = from; i < m.n; i++) {
    const j = i * 7
    R[j] = P[i * 3]; R[j + 1] = P[i * 3 + 1]; R[j + 2] = P[i * 3 + 2]
    R[j + 3] = 0; R[j + 4] = 1; R[j + 5] = 0; R[j + 6] = 0
    if (flex !== null) B[i * 4] = typeof flex === 'function' ? flex(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) : flex
    if (phase !== null) B[i * 4 + 1] = phase - Math.floor(phase)
  }
}

/** Give every vertex fn() writes one shared world-space pivot and axis, so a whole bloom or crown moves as one unit. */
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

/** Drop tiny floating islands that cellular noise can carve off an implicit stone body. */
export function dropSpecks(m, from, tri, least = 32) {
  const count = m.n - from
  if (count <= 0) return
  const up = new Int32Array(count).map((_, i) => i)
  const find = i => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i] } return i }
  const L = m.solid
  for (let t = tri; t < L.length; t += 3) {
    const a = find(L[t] - from), b = find(L[t + 1] - from), c = find(L[t + 2] - from)
    up[a] = c; up[b] = c
  }
  const size = new Map()
  for (let i = 0; i < count; i++) { const r = find(i); size.set(r, (size.get(r) ?? 0) + 1) }
  let big = -1, most = 0
  for (const [r, k] of size) if (k > most) { most = k; big = r }
  if (big < 0) return
  // Keep only the single main connected component if everything else is a speck, or large connected pieces.
  const minKeep = Math.max(least, Math.round(most * 0.15))
  const keep = []
  for (let t = tri; t < L.length; t += 3) {
    if (size.get(find(L[t] - from)) >= minKeep) keep.push(L[t], L[t + 1], L[t + 2])
  }
  L.length = tri; for (const v of keep) L.push(v)
  const home = up.findIndex((_, i) => find(i) === big) + from
  for (let i = 0; i < count; i++) {
    if (size.get(find(i)) < minKeep) for (let k = 0; k < 3; k++) m.posA[(from + i) * 3 + k] = m.posA[home * 3 + k]
  }
}

/** Volcanic, stone and iron colour tables anchored to ctx.pal so alien world palettes always read cleanly. */
export function lithicPal(ctx, kind = 'magma') {
  return ctx.once('lithic-pal-' + kind, () => {
    const p = ctx.pal, k = ctx.genome.world ? 0.34 : 0.78
    if (kind === 'obsidian') return {
      glass: mixc(p.base, [0.011, 0.011, 0.016], 0.9),
      sheen: mixc(p.stem, [0.062, 0.058, 0.078], 0.8),
      lava: mixc(p.glow, [1.0, 0.18, 0.015], k),
      core: mixc(p.glow2, [1.0, 0.72, 0.10], k),
      stem: mixc(p.base, [0.032, 0.029, 0.034], 0.85),
    }
    if (kind === 'basalt') return {
      dark: mixc(p.base, [0.042, 0.044, 0.052], 0.84),
      mid: mixc(p.stem, [0.10, 0.105, 0.118], 0.8),
      edge: mixc(p.top, [0.21, 0.21, 0.22], 0.74),
      crust: mixc(p.discAt(0.75), [0.64, 0.50, 0.20], k * 0.58),
      gas: mixc(p.glow, [0.95, 0.52, 0.12], k * 0.35),
      hot: mixc(p.glow2, [1.0, 0.88, 0.45], k * 0.35),
    }
    if (kind === 'pumice') return {
      pale: mixc(p.top, [0.30, 0.27, 0.24], 0.82),
      ash: mixc(p.stem, [0.15, 0.14, 0.132], 0.84),
      pit: mixc(p.base, [0.032, 0.028, 0.028], 0.88),
      fire: mixc(p.glow, [1.0, 0.20, 0.015], k),
      hot: mixc(p.glow2, [1.0, 0.76, 0.14], k),
    }
    if (kind === 'slag') return {
      char: mixc(p.base, [0.028, 0.025, 0.030], 0.88),
      clinker: mixc(p.stem, [0.095, 0.068, 0.062], 0.82),
      glass: mixc(p.top, [0.165, 0.145, 0.185], 0.74),
      bead: mixc(p.glow, [1.0, 0.22, 0.018], k),
      hot: mixc(p.glow2, [1.0, 0.80, 0.16], k),
    }
    if (kind === 'iron') return {
      steel: mixc(p.base, [0.056, 0.062, 0.075], 0.84),
      iron: mixc(p.stem, [0.135, 0.13, 0.14], 0.8),
      rust: mixc(p.top, [0.44, 0.115, 0.026], k * 0.9),
      ochre: mixc(p.discAt(0.5), [0.64, 0.24, 0.045], k * 0.84),
      spark: mixc(p.glow2, [1.0, 0.86, 0.36], k * 0.85),
      ember: mixc(p.glow, [1.0, 0.28, 0.025], k * 0.85),
    }
    if (kind === 'geyser') return {
      rock: mixc(p.base, [0.11, 0.10, 0.095], 0.78),
      sinter: mixc(p.stem, [0.44, 0.37, 0.29], k * 0.76),
      shelf: mixc(p.rim, [0.82, 0.75, 0.62], k * 0.72),
      band: mixc(p.discAt(0.6), [0.70, 0.44, 0.18], k * 0.56),
      steam: mixc(p.glow, [0.58, 0.90, 1.0], k * 0.32),
      hot: mixc(p.glow2, [1.0, 0.96, 0.88], k * 0.42),
    }
    if (kind === 'lichen') return {
      slate: mixc(p.base, [0.058, 0.062, 0.068], 0.84),
      stone: mixc(p.stem, [0.145, 0.148, 0.155], 0.82),
      pale: mixc(p.top, [0.27, 0.265, 0.26], 0.74),
      lichen: mixc(p.discAt(0.65), p.glow, 0.42),
      margin: mixc(p.rim, p.glow2, 0.52),
      petal: mixc(p.discAt(0.35), [0.56, 0.53, 0.49], 0.42),
      glow: p.glow,
      glow2: p.glow2,
    }
    // meteor
    return {
      crust: mixc(p.base, [0.028, 0.028, 0.036], 0.88),
      iron: mixc(p.stem, [0.108, 0.108, 0.125], 0.84),
      cut: mixc(p.top, [0.29, 0.285, 0.31], 0.78),
      deep: mixc(p.glow, [0.88, 0.085, 0.01], k * 0.92),
      fire: mixc(p.glow, [1.0, 0.24, 0.015], k * 0.9),
      flame: mixc(p.glow2, [1.0, 0.66, 0.08], k * 0.86),
      white: mixc(p.tip, [1.0, 0.94, 0.70], 0.72),
    }
  })
}

/**
 * Watertight flat-shaded hexagonal (or pentagonal) basalt column with crisp horizontal cooling joints.
 * Active columns open into a mineral-encrusted fumarole vent throat; inactive columns end in cleaved basalt caps.
 */
export function hexColumn(ctx, m, base, axis, R, H, {
  sides = 6, joints = 4, active = true, seed = 0, pal, sink = 0.015, tiltRim = 0.08, turn = null,
} = {}) {
  const f = safeFrame(base, axis), ring = outline(sides * 2, 0, sides)
  const throatDepth = active ? Math.min(H * 0.24, R * 1.35) : 0
  const rInner = 0.56
  // Crisp stepped cooling joints: explicit tight rows around each horizontal fracture notch.
  const nJ = Math.max(1, Math.min(7, Math.round(joints)))
  const jPos = Array.from({ length: nJ }, (_, k) => clamp((k + 0.5 + 0.16 * Math.sin(seed * 2.3 + k * 3.1)) / nJ, 0.14, 0.88))
  const dw = Math.min(0.02, 0.18 / nJ)
  const rows = [{ y: -sink, r: 0, zone: 0, s: 0, joint: 0 }, { y: -sink, r: 1.07, zone: 0, s: 0, joint: 0 }]
  const addShaft = (s, notch, block) => {
    const flare = 1 + 0.09 * Math.exp(-s * 12) - 0.03 * s
    const step = 1 + 0.026 * Math.sin(block * 2.9 + seed)
    rows.push({ y: s * H, r: flare * step * (1 - 0.105 * notch), zone: 1, s, joint: notch })
  }
  let prev = 0.03
  addShaft(0.03, 0, 0)
  for (let k = 0; k < nJ; k++) {
    const sj = jPos[k], lo = Math.max(prev + 0.008, sj - dw), hi = Math.min(0.97, sj + dw)
    if (sj <= prev + 0.012) continue
    if (lo - prev > 0.08) addShaft((prev + lo) * 0.5, 0, k)
    if (lo > prev + 0.005 && lo < sj - 0.004) addShaft(lo, 0, k)
    addShaft(sj, 1, k)
    addShaft(hi, 0, k + 1)
    prev = hi
  }
  if (1 - prev > 0.08) addShaft((prev + 1) * 0.5, 0, nJ)
  if (prev < 0.99) addShaft(1, 0, nJ)

  if (active) {
    // Rugged mineral-crusted rim rolling into a deep glowing fumarole vent throat.
    rows.push({ y: H + R * 0.11, r: 0.92, zone: 2, s: 0.35, joint: 0 })
    rows.push({ y: H + R * 0.15, r: 0.78, zone: 2, s: 0.7, joint: 0 })
    rows.push({ y: H + R * 0.07, r: rInner, zone: 2, s: 1, joint: 0 })
    rows.push({ y: H - throatDepth * 0.5, r: rInner * 0.78, zone: 3, s: 0.5, joint: 0 })
    rows.push({ y: H - throatDepth, r: rInner * 0.44, zone: 3, s: 0.9, joint: 0 })
    rows.push({ y: H - throatDepth, r: 0, zone: 3, s: 1, joint: 0 })
  } else {
    // Crisp cleaved hexagonal basalt ball-and-socket cap (solid stone, no hollow ferrule).
    const dish = Math.sin(seed * 3.7) * 0.06
    rows.push({ y: H + R * 0.06, r: 0.93, zone: 2, s: 0.45, joint: 0 })
    rows.push({ y: H + R * (0.08 + dish * 0.35), r: 0.68, zone: 2, s: 0.8, joint: 0 })
    rows.push({ y: H + R * (0.04 + dish), r: 0.28, zone: 2, s: 0.95, joint: 0 })
    rows.push({ y: H + R * (0.02 + dish), r: 0, zone: 2, s: 1, joint: 0 })
  }

  const nv = rows.length - 1, rot = turn ?? seed * 1.3, fy = Math.max(0.42, f.y[1])
  // Level local base height so tilted columns seat flat at world y = -sink with zero lifted edge or deep sink.
  const footY = (px, pz) => Math.min(H * 0.36, (-sink - f.o[1] - f.x[1] * px - f.z[1] * pz) / fy)
  const ptAt = (u, v) => {
    const row = rows[Math.round(v * nv)], ci = Math.round(u * ring.cols) % ring.cols
    const [rx, rz, ang] = ring.at(ci, rot), poleFade = smooth(0, 0.25, row.r)
    const bevelW = row.zone === 1 ? smooth(0.55, 1, row.s) : row.zone === 2 ? 1 : row.zone === 3 ? 1 - row.s : 0
    const bevel = Math.cos(ang + seed) * tiltRim * R * bevelW * poleFade
    const chip = (row.zone === 2 ? Math.sin(ang * 3 + seed * 4) * R * 0.035 : 0) * poleFade
    const rad = row.r * R * (1 + 0.018 * fbm(rx * 2 + seed, row.y / Math.max(0.1, H) * 3, rz * 2, 2))
    const px = rx * rad, pz = rz * rad
    let py = row.y
    if (row.zone === 0) py = footY(px, pz)
    else if (row.zone === 1) { const q = 1 - row.s; py = footY(rx * 1.07 * R, rz * 1.07 * R) * q * q + row.s * H }
    return { p: [px, py + bevel + chip, pz], row, ang }
  }
  m.at(f, 1).bind(0, 0)
  rigid(m, () => {
    surface(m, ring.cols, nv, (u, v) => ptAt(u, v).p, {
      loop: true,
      paint: (u, v) => {
        const { p, row, ang } = ptAt(u, v), wp = m.world(p)
        const faceTone = 0.84 + 0.2 * Math.sin(Math.floor((ang / TAU) * sides + 0.5) * 2.4 + seed)
        const n = fbm(wp[0] * 4 + seed, wp[1] * 4, wp[2] * 4, 2)
        if (row.zone === 3) {
          const deep = smooth(0.08, 1, row.s)
          const c = mixc(pal.dark, mixc(pal.gas, pal.hot, deep), 0.4 + deep * 0.6)
          m.flex(0).skin(0.6, 0.45, 0).ink(c, 0.5 + 0.5 * deep).glow(deep > 0.6 ? pal.hot : pal.gas, (0.45 + 0.55 * deep) * ctx.lit)
        } else if (row.zone === 2) {
          const hot = active ? smooth(0.4, 1, row.s) : 0
          const crust = clamp(0.35 + n * 0.55) * (active ? 0.72 : 0.25)
          const c = mixc(mixc(pal.edge, pal.crust, crust), pal.gas, hot * 0.62)
          m.flex(0).skin(0.04 + hot * 0.45, 0.22 + crust * 0.15, 0).ink(c, 0.76 + 0.24 * row.s).glow(pal.gas, hot * 0.68 * ctx.lit)
        } else {
          const baseC = mixc(pal.dark, pal.mid, clamp(0.18 + row.s * 0.5 + n * 0.28))
          const topCrust = active ? smooth(0.82, 1, row.s) * clamp(0.35 + n * 0.6) * 0.42 : 0
          const rockC = mixc(tint(baseC, faceTone * (1 - row.joint * 0.55)), pal.crust, topCrust)
          const seamHeat = active ? row.joint * smooth(0.5, 1, row.s) : 0
          const marked = mixc(rockC, ctx.mark(rockC, wp, row.s), 0.28)
          m.flex(0).skin(0.03 + seamHeat * 0.45, 0.22 + faceTone * 0.12, 0.03)
            .ink(mixc(marked, pal.gas, seamHeat * 0.8), ctx.ground(wp) * (1 - row.joint * 0.45))
            .glow(pal.gas, seamHeat * 0.82 * ctx.lit)
        }
      },
    })
    // Mineral fumarole encrustations perched on the active vent rim, sunk cleanly into the stone lip.
    if (active && ctx.detail > 0.25) {
      const nc = Math.max(3, Math.min(6, Math.round(sides * 0.85)))
      for (let i = 0; i < nc; i++) {
        const a = rot + (i + 0.35) / nc * TAU + Math.sin(seed + i * 2.1) * 0.18
        const rr = R * 0.82, bevel = Math.cos(a + seed) * tiltRim * R
        const p = [Math.cos(a) * rr, H + bevel + R * 0.04, Math.sin(a) * rr]
        const dir = norm([Math.cos(a) * 0.28, 1, Math.sin(a) * 0.28]), sz = R * (0.14 + 0.08 * ((i * 0.618 + seed) % 1))
        turned(m, p, dir, sz, rooted(PROFILES.crystal, 0.7), {
          sides: 5,
          paint: v => {
            const tip = smooth(0.45, 1, v)
            m.flex(0).skin(0.18 + tip * 0.48, 0.68, 0.18)
              .ink(mixc(pal.crust, pal.hot, tip * 0.55), 0.74 + 0.26 * v)
              .glow(tip > 0.6 ? pal.hot : pal.gas, tip * 0.62 * ctx.lit)
          },
        })
      }
    }
  }, 0, 0)
  m.at()
  return {
    throat: toWorld(f, [0, H - throatDepth, 0]),
    rim: toWorld(f, [0, H + R * 0.12, 0]),
    depth: throatDepth,
    axis: f.y,
  }
}

/**
 * Billowing, widening translucent gas or steam plume surging out of a vent throat.
 * Starts at a closed point inside the throat so it never floats or slips, then expands and drifts with the wind.
 */
export function gasPlume(ctx, m, throat, axis, R, L, {
  pal, colorA, colorB, phase = 0, seed = 0, ribbons = 3, sway = 0.28, bend = 0.45, kind = 'gas',
} = {}) {
  const { drift, lit } = ctx, cA = colorA ?? pal.gas ?? ctx.pal.glow, cB = colorB ?? pal.hot ?? ctx.pal.glow2
  const steam = kind === 'steam'
  const f = safeFrame(throat, axis), lean = norm(add(mul(axis, 0.72), add([0, 0.85, 0], mul([drift[0], 0, drift[2]], bend))))
  const N = ctx.k(18, 8), pts = []
  for (let i = 0; i <= N; i++) {
    const t = i / N, d = norm(lerp(axis, lean, smooth(0.12, 0.92, t)))
    const p = mad(throat, d, L * t)
    const wobX = Math.sin(t * 6.5 + seed) * R * 0.28 * t, wobZ = Math.cos(t * 5.2 - seed) * R * 0.22 * t
    pts.push(add(p, add(mul(f.x, wobX), mul(f.z, wobZ))))
  }
  const fs = frames(cleanPath(pts))
  // 1. Widening billowing vapor core (puffed steam rings for geyser, curling fumarole jet for basalt vents).
  m.at().root(throat, UP, false).bind(0, phase)
  const innerN = ctx.sides(10)
  surface(m, innerN, N, (u, v) => {
    const fr = fs[Math.round(v * N)], a = u * TAU + v * (steam ? 2.4 : 4.2) + seed
    const expand = steam ? (0.42 + 1.05 * v ** 0.75) : (0.36 + 0.92 * v ** 0.8)
    const prof = v === 0 || v === 1 ? 0 : smooth(0, 0.12, v) * smooth(1, 0.74, v) * expand
    const billow = steam
      ? (1 + 0.32 * Math.sin(v * Math.PI * 3.8 + seed) ** 2 * smooth(0.1, 0.85, v) + 0.16 * Math.cos(a * 3 + v * 5))
      : (1 + 0.28 * Math.sin(a * 3 - v * 9 + seed) * smooth(0.15, 0.82, v) + 0.14 * Math.sin(v * 11 + seed))
    const rad = R * 0.56 * prof * billow
    return add(fr.o, add(mul(fr.x, Math.cos(a) * rad), mul(fr.z, Math.sin(a) * rad)))
  }, {
    loop: true, glass: true,
    paint: (u, v) => {
      const hot = (1 - v) ** 1.1, fade = smooth(1, 0.58, v)
      const puff = steam ? 0.8 + 0.2 * Math.sin(v * Math.PI * 3.8 + seed) ** 2 : 1
      m.flex(L * sway, v, phase).skin(clamp(0.76 + v * 0.23, 0.74, 0.99), 0.18, 0.12)
        .ink(mixc(cA, cB, hot * 0.85), 1)
        .glow(hot > 0.52 ? cB : cA, clamp((0.28 + 0.72 * hot) * fade * puff) * lit)
    },
  })
  // 2. Wide, drifting translucent eddies fanning outward as they rise and dissolving softly at edges.
  const nr = Math.max(3, Math.round(ribbons))
  for (let k = 0; k < nr; k++) {
    const a0 = k / nr * TAU + seed, spin = (k % 2 ? 1 : -1) * (steam ? 1.45 : 2.2)
    surface(m, 5, N, (u, v) => {
      const fr = fs[Math.round(v * N)], s = (u - 0.5) * 2
      const a = a0 + v * spin
      const spread = R * smooth(0, 0.16, v) * (0.18 + (steam ? 1.18 : 1.05) * v ** 0.78) * smooth(1, 0.84, v)
      const w = R * (steam ? 0.68 : 0.58) * smooth(0, 0.18, v) * (0.55 + 0.65 * v) * smooth(1, 0.78, v)
      const rad = add(mul(fr.x, Math.cos(a)), mul(fr.z, Math.sin(a)))
      const tan = add(mul(fr.x, -Math.sin(a)), mul(fr.z, Math.cos(a)))
      const curl = Math.sin(v * 7 + k * 2 + seed) * R * 0.16 * v
      return add(fr.o, add(mul(rad, spread + curl * s * s), mul(tan, s * w)))
    }, {
      glass: true,
      paint: (u, v) => {
        const edge = 1 - Math.abs(u - 0.5) * 2, fade = smooth(0, 0.12, v) * smooth(1, 0.45, v)
        m.flex(L * (sway * 1.18), v, phase + k * 0.19).skin(clamp(0.98 - edge * fade * 0.18, 0.8, 0.99), 0.12, 0.15)
          .ink(mixc(cA, cB, (1 - v) * 0.75), 1)
          .glow(v < 0.35 ? cB : cA, clamp(fade * (0.2 + 0.65 * edge)) * lit)
      },
    })
  }
  m.at()
}

/**
 * Viscous hanging lava drop joined by a stretched molten neck.
 * Keeps the current mesh pivot/bind so it moves seamlessly with the petal tip or overhang it hangs from.
 */
export function lavaDrip(ctx, m, start, L, r, {
  pal, amp = 0, along0 = 0, along1 = 1, phase = 0, sides = 8,
} = {}) {
  const N = ctx.k(16, 8), two = L > r * 10
  const pts = Array.from({ length: N + 1 }, (_, i) => [start[0], start[1] - L * i / N, start[2]])
  const bead = t => two
    ? 0.95 * Math.exp(-((t - 0.54) ** 2) * 85) + 1.32 * Math.exp(-((t - 0.88) ** 2) * 70)
    : 1.42 * Math.exp(-((t - 0.85) ** 2) * 58)
  const radAt = t => t <= 0 ? 0 : r * (1.55 * (1 - t) ** 2.8 + 0.36 + bead(t)) * Math.sqrt(smooth(0, 0.06, t))
  tube(m, pts, {
    keepRoot: true, sides: ctx.sides(sides), cap: 'round',
    radius: radAt,
    paint: t => {
      const hot = smooth(0.06, 0.55, t), tip = smooth(0.68, 0.94, t)
      const col = mixc(pal.glass ?? pal.crust ?? [0.02, 0.02, 0.02], mixc(pal.lava ?? pal.fire, pal.core ?? pal.hot, tip), smooth(0.03, 0.42, t))
      m.flex(amp, mix(along0, along1, t), phase)
        .skin(0.28 + 0.65 * hot, 0.96, 0.08)
        .ink(col, 0.88 + 0.12 * hot)
        .glow(tip > 0.45 ? (pal.core ?? pal.hot) : (pal.lava ?? pal.fire), (0.38 + 0.62 * hot) * ctx.lit)
    },
  })
}

/**
 * Attached radiating burst of fiery forge sparks welded directly onto an iron frond tip.
 * Keeps the host frond's pivot, bind and flex so sparks ride the tip with zero floating or slipping.
 */
export function sparkBurst(ctx, m, p, dir, size, { pal, amp = 0, along = 1, phase = 0, count = 7, seed = 0 } = {}) {
  const f = safeFrame(p, dir), n = Math.max(4, Math.round(count))
  // White-hot glowing ember node welded squarely to the iron tip.
  turned(m, mad(p, f.y, -size * 0.06), f.y, size * 0.16, PROFILES.ball, {
    sides: ctx.sides(6),
    paint: v => m.flex(amp, along, phase).skin(0.8, 0.95, 0.1).ink(pal.spark, 1).glow(pal.spark, (0.9 + 0.1 * v) * ctx.lit),
  })
  // Crisp radiating fiery spark streaks springing directly out of the hot ember node (long streaks flare into a hot comet-head).
  const needleProf = [[0, 0], [0.95, 0.25], [0.58, 3.8], [0.24, 9.2], [0, 13.5]]
  const cometProf = [[0, 0], [0.92, 0.25], [0.52, 3.8], [0.24, 9.0], [0.58, 11.4], [0.64, 12.6], [0, 13.8]]
  for (let i = 0; i < n; i++) {
    const a = i * GOLDEN * 2 + seed, spread = mix(0.2, 1.32, (i + 0.35) / n)
    const d = norm(add(mul(f.y, Math.cos(spread)), add(mul(f.x, Math.sin(spread) * Math.cos(a)), mul(f.z, Math.sin(spread) * Math.sin(a)))))
    const L = size * mix(0.58, 1.48, ((i * 0.618 + seed) % 1))
    const droop = [0, -L * 0.26 * smooth(0.28, 1.1, spread), 0], comet = L > size * 0.95
    turned(m, p, d, L / (comet ? 13.8 : 13.5), comet ? cometProf : needleProf, {
      sides: comet ? 4 : 3,
      bend: v => mul(droop, v * v),
      paint: v => {
        const hot = comet && v > 0.65 ? 0.95 : 1 - v * 0.45
        m.flex(amp, along, phase).skin(0.74, 0.92, 0.08)
          .ink(mixc(pal.ember, pal.spark, hot), 1)
          .glow(hot > 0.58 ? pal.spark : pal.ember, (0.68 + 0.32 * hot) * ctx.lit)
      },
    })
  }
}

/**
 * Chiseled layered stone-petal flower (desert-rose / mineral lotus) seated firmly on a boulder.
 * Built rigid as stone with a bright crystalline glowing heart and lit mineral veins.
 */
export function stoneFlower(ctx, m, base, normal, R, { pal, whorls = 3, petals = 7, seed = 0 } = {}) {
  const f = safeFrame(base, normal)
  m.at(f, R).bind(0, 0)
  rigid(m, () => {
    // Stout faceted stone calyx base sunk cleanly into the boulder and rising high enough to house every petal whorl.
    turned(m, [0, -0.24, 0], UP, 0.38, [[0, 0], [0.98, 0.2], [1.22, 0.65], [1.05, 1.05], [0.68, 1.3], [0, 1.38]], {
      sides: ctx.sides(8),
      paint: v => m.flex(0).skin(0.04, 0.16, 0).ink(mixc(pal.slate, pal.stone, 0.3 + v * 0.5), 0.55 + 0.45 * v).glow(),
    })
    // Concentric whorls of crisp chiseled solid stone petals with glowing inner veins and crystalline margins.
    for (let w = 0; w < whorls; w++) {
      const qW = w / Math.max(1, whorls - 1)
      const k = Math.max(5, petals - w), tilt = mix(1.16, 0.34, qW)
      const L = mix(1.06, 0.54, qW), W = mix(0.48, 0.28, qW)
      const thick = mix(0.092, 0.064, qW)
      for (let i = 0; i < k; i++) {
        const a = (i + w * 0.5) / k * TAU + seed + (i % 2 ? 0.04 : -0.04)
        const rad = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
        const dir = norm(add(mul(UP, Math.cos(tilt)), mul(rad, Math.sin(tilt))))
        const upP = norm(cross(side, dir)), rootP = [rad[0] * mix(0.16, 0.06, qW), 0.05 + w * 0.045, rad[2] * mix(0.16, 0.06, qW)]
        const nu = 6, nv = ctx.k(8, 4)
        surface(m, nu, nv, (u, v) => {
          const ang = u * TAU, ca = Math.cos(ang), sa = Math.sin(ang)
          const env = v === 0 || v === 1 ? 0 : Math.sin(Math.PI * v) ** 0.52 * (0.72 + 0.52 * (1 - v))
          const facetW = W * 0.5 * env * (1 + 0.07 * Math.cos(v * 7 + i))
          const th = thick * env * (0.68 + 0.32 * (1 - v))
          const ridge = (1 - Math.abs(ca)) ** 1.2 * th * 0.92 + v * v * L * 0.16
          return add(rootP, add(mul(dir, v * L), add(mul(side, ca * facetW), mul(upP, sa * th + ridge))))
        }, {
          loop: true,
          paint: (u, v) => {
            const inner = Math.sin(u * TAU) > 0, edge = Math.abs(Math.cos(u * TAU))
            const throatGlow = smooth(0.55, 0, v) * (inner ? 0.85 : 0.25)
            const rimGlow = smooth(0.72, 1, edge) * smooth(0.25, 0.95, v) * 0.72
            const glowV = clamp(throatGlow + rimGlow)
            const c = mixc(mixc(pal.stone, pal.petal, 0.35 + v * 0.58), pal.margin, clamp(edge * 0.45 * v + throatGlow * 0.4))
            m.flex(0).skin(0.06 + glowV * 0.45, 0.22 + edge * 0.48, 0.2)
              .ink(mixc(c, pal.lichen, glowV * 0.55), 0.62 + 0.38 * v)
              .glow(w === whorls - 1 || edge > 0.85 ? pal.glow2 : pal.glow, glowV * 0.92 * ctx.lit)
          },
        })
      }
    }
    // Tall glowing mineral crystal cluster erupting from the flower heart, rooted deep inside the stone calyx.
    const nc = 9
    for (let i = 0; i < nc; i++) {
      const a = i * GOLDEN + seed, q = Math.sqrt((i + 0.25) / nc)
      const d = norm([Math.cos(a) * q * 0.58, 1, Math.sin(a) * q * 0.58])
      const sz = mix(0.145, 0.072, q)
      turned(m, [Math.cos(a) * q * 0.11, 0.12, Math.sin(a) * q * 0.11], d, sz, rooted(PROFILES.crystal, 0.55), {
        sides: 5,
        paint: v => m.flex(0).skin(0.6, 0.95, 0.4).ink(mixc(pal.lichen, pal.margin, v), 0.88 + 0.12 * v).glow(i % 2 ? pal.glow2 : pal.glow, (0.62 + 0.38 * v) * ctx.lit),
      })
    }
  }, 0, 0)
  m.at()
}

/**
 * Watertight thick-walled cratered iron-nickel meteorite shell (one cracked lobe/half).
 * Deep regmaglypt impact craters with bright metallic rims, jagged sheared fracture faces,
 * and a blazing molten inner cleft face.
 */
export function craterShell(ctx, m, center, openDir, R, {
  openAngle = 1.18, thick = 0.28, craters = [], seed = 0, pal, stretch = [1, 1.06, 0.94],
} = {}) {
  const f = safeFrame(center, openDir)
  const nu = ctx.k(72, 24), A = ctx.k(17, 7), B = ctx.k(5, 3), C = ctx.k(10, 5)
  const rows = []
  for (let i = 0; i <= A; i++) rows.push({ zone: 0, s: i / A })
  for (let i = 1; i <= B; i++) rows.push({ zone: 1, s: i / B })
  for (let i = 1; i <= C; i++) rows.push({ zone: 2, s: i / C })
  const nv = rows.length - 1

  const craterAt = (dx, dy, dz) => {
    let maxBowl = 0, maxRim = 0, rimHit = 0, pitHit = 0
    for (const c of craters) {
      const ang = Math.acos(clamp(dx * c.d[0] + dy * c.d[1] + dz * c.d[2], -1, 1))
      const q = ang / c.r
      if (q < 1.38) {
        const bowl = smooth(1, 0, q) ** 1.5 * c.depth
        const rim = Math.exp(-((q - 1.02) ** 2) * 22) * c.depth * 0.55
        if (bowl > maxBowl) maxBowl = bowl
        if (rim > maxRim) maxRim = rim
        pitHit = Math.max(pitHit, smooth(0.95, 0.15, q))
        rimHit = Math.max(rimHit, Math.exp(-((q - 1.0) ** 2) * 24))
      }
    }
    return { disp: clamp(maxRim - maxBowl, -0.18, 0.14), rimHit, pitHit }
  }
  const phiRim = a => clamp(Math.PI - openAngle + 0.22 * fbm(Math.cos(a) * 2.8 + seed, Math.sin(a) * 2.8, seed, 3) + 0.09 * Math.sin(a * 5 + seed * 2) + 0.05 * Math.cos(a * 9 - seed), 0.72, Math.PI - 0.3)
  const seat = (dx, dy, dz) => {
    const wy = f.x[1] * dx + f.y[1] * dy + f.z[1] * dz
    return 1 - 0.18 * smooth(-0.32, -0.98, wy)
  }
  const minOuter = (1 - thick) * 1.12, maxInner = (1 - thick) * 1.03
  const ptAt = (u, v) => {
    const a = u * TAU, row = rows[Math.round(v * nv)], pr = phiRim(a)
    const rimX = Math.cos(a) * Math.sin(pr), rimY = -Math.cos(pr), rimZ = Math.sin(a) * Math.sin(pr)
    const crRim = craterAt(rimX, rimY, rimZ)
    const roRim = Math.max(minOuter, 1 + 0.09 * fbm(rimX * 2.8 + seed, rimY * 2.8, rimZ * 2.8, 3) + crRim.disp) * seat(rimX, rimY, rimZ)
    let phi, r, cr = { disp: 0, rimHit: 0, pitHit: 0 }
    if (row.zone === 0) {
      phi = row.s * pr
      const dx = Math.cos(a) * Math.sin(phi), dy = -Math.cos(phi), dz = Math.sin(a) * Math.sin(phi)
      cr = craterAt(dx, dy, dz)
      const rock = 0.09 * fbm(dx * 2.8 + seed, dy * 2.8, dz * 2.8, 3) + cr.disp
      r = Math.max(minOuter, 1 + rock) * seat(dx, dy, dz)
    } else if (row.zone === 1) {
      cr = crRim
      phi = pr + 0.025 * Math.sin(row.s * Math.PI)
      r = mix(roRim, roRim * (1 - thick), row.s)
    } else {
      phi = (1 - row.s) * pr
      const dx = Math.cos(a) * Math.sin(phi), dy = -Math.cos(phi), dz = Math.sin(a) * Math.sin(phi)
      const rough = 0.045 * fbm(dx * 4.5 + seed, dy * 4.5, dz * 4.5, 2)
      const rFloor = Math.min(maxInner, (1 - thick) * (1 + rough)) * seat(dx, dy, dz)
      r = mix(roRim * (1 - thick), rFloor, smooth(0, 0.35, row.s))
    }
    return {
      p: [Math.cos(a) * Math.sin(phi) * r * stretch[0], -Math.cos(phi) * r * stretch[1], Math.sin(a) * Math.sin(phi) * r * stretch[2]],
      row, cr,
    }
  }
  m.at(f, R).bind(0, 0)
  rigid(m, () => {
    surface(m, nu, nv, (u, v) => ptAt(u, v).p, {
      loop: true,
      paint: (u, v) => {
        const { p, row, cr } = ptAt(u, v), wp = m.world(p)
        const n = fbm(p[0] * 4 + seed, p[1] * 4, p[2] * 4, 3)
        if (row.zone === 0) {
          // Blackened iron-nickel fusion crust with bright metallic crater rims and radiating glowing stress cracks near the split.
          const [c1, c2] = cells(p[0] * 3.8 + seed, p[1] * 3.8, p[2] * 3.8)
          const fissure = smooth(0.14, 0.015, c2 - c1) * smooth(0.56, 0.96, row.s)
          const edgeHeat = clamp(Math.max(fissure, smooth(0.84, 1, row.s) * smooth(0.32, 0.88, Math.abs(Math.sin(u * TAU * 4 + seed + n * 4)))))
          const metal = mixc(pal.crust, pal.iron, clamp(0.24 + n * 0.45 + cr.rimHit * 0.76 - cr.pitHit * 0.45))
          const c = mixc(metal, mixc(pal.fire, pal.flame, smooth(0.65, 1, edgeHeat)), edgeHeat * 0.92)
          m.flex(0).skin(0.02 + edgeHeat * 0.5, clamp(0.45 + cr.rimHit * 0.5 - cr.pitHit * 0.35, 0.08, 0.95), 0.26)
            .ink(c, ctx.ground(wp) * (0.58 + 0.42 * (1 - cr.pitHit * 0.62)))
            .glow(edgeHeat > 0.72 ? pal.flame : pal.fire, edgeHeat * 0.9 * ctx.lit)
        } else if (row.zone === 1) {
          // Sheared metallic nickel-iron fracture lip heating to fiery orange along the inner cleft.
          const heat = smooth(0.3, 1, row.s)
          const grain = 0.5 + 0.5 * Math.sin((p[0] * 18 + p[2] * 14) + n * 6)
          const c = mixc(mixc(pal.iron, pal.cut, 0.48 + grain * 0.45), mixc(pal.fire, pal.flame, heat), heat * 0.88)
          m.flex(0).skin(0.06 + heat * 0.6, 0.88, 0.32).ink(c, 0.82 + 0.18 * heat).glow(heat > 0.62 ? pal.flame : pal.fire, heat * 0.92 * ctx.lit)
        } else {
          // Incandescent molten inner cleft cavity where the fire flower takes root.
          const deep = smooth(0, 0.9, row.s)
          const c = mixc(pal.deep, pal.flame, deep)
          m.flex(0).skin(0.65, 0.5, 0.05).ink(c, 0.85 + 0.15 * deep).glow(deep > 0.55 ? pal.flame : pal.fire, (0.58 + 0.42 * deep) * ctx.lit)
        }
      },
    })
  }, 0, 0)
  m.at()
}
