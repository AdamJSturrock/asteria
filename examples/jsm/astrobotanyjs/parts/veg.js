// Shared geometry and motion helpers for team veg (24 alien vegetable families).
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU, toWorld } from '../core/math.js'
import { fbm, noise } from '../core/noise.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'

export const UP = [0, 1, 0]
export const ROOTED_BALL = [[0, -0.25], ...PROFILES.ball]
export const ROOTED_DROP = [[0, -0.25], ...PROFILES.drop]
export const ROOTED_BEAD = [[0, -0.25], ...PROFILES.bead]
export const ROOTED_CRYSTAL = [[0, -0.25], ...PROFILES.crystal]
export const ROOTED_CLUB = [[0, -0.3], ...PROFILES.club]

/** Deterministic hash of two integers to 0..1. */
export const hash2 = (a, b) => {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) | 0
  h = Math.imul(h ^ h >>> 13, 1274126177)
  return ((h ^ h >>> 16) >>> 0) / 4294967296
}

export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const tint = (c, k) => [clamp(c[0] * k), clamp(c[1] * k), clamp(c[2] * k)]

/** Frame along `dir` (+y) with horizontal width (+x) and upward upper face (+z). */
export function leafFrame(o, dir, fallback = [1, 0, 0]) {
  const d = len(dir) > 1e-6 ? norm(dir) : UP, h = cross(d, UP)
  return frame(o, d, len(h) > 1e-4 ? h : fallback)
}

/** Drop near-duplicate consecutive points so frames() and tube() never produce degenerate tangents. */
export function cleanPath(pts, eps = 1e-5) {
  const out = []
  for (const p of pts) if (!out.length || dist(p, out[out.length - 1]) > eps) out.push(p)
  if (out.length === 1) out.push([out[0][0], out[0][1] + eps * 10, out[0][2]])
  return out
}

/** Resample a polyline to n + 1 evenly spaced points. */
export function even(pts, n = Math.max(2, pts.length - 1)) {
  pts = cleanPath(pts)
  const L = [0]
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + dist(pts[i], pts[i - 1]))
  const total = L[L.length - 1] || 1, out = []
  for (let i = 0, j = 0; i <= n; i++) {
    const d = total * i / n
    while (j < pts.length - 2 && L[j + 1] < d) j++
    out.push(lerp(pts[j], pts[j + 1], clamp((d - L[j]) / (L[j + 1] - L[j] || 1))))
  }
  return out
}

/** Close every open boundary loop left in solid triangles since index t0 with outward-facing fans. */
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
    n = norm(n)
    const s0 = loop[0], j = m.v(c[0], c[1], c[2], 0, 1, 0)
    for (const [A, w] of [['inkA', 4], ['glowA', 4], ['skinA', 4], ['bindA', 4], ['rootA', 7]]) m[A].set(m[A].slice(s0 * w, s0 * w + w), j * w)
    m.posA.set(c, j * 3); m.norA.set(n, j * 3)
    for (let i = 0; i < loop.length; i++) L.push(j, loop[(i + 1) % loop.length], loop[i])
  }
}

/** Closed tube wrapper: always caps the tip and seals the start ring so no solid open edge remains. */
export function sealedTube(m, path, opts = {}) {
  const tri = m.solid.length
  const cap = opts.cap && opts.cap !== 'none' ? opts.cap : 'round'
  const out = tube(m, path, { keepRoot: true, ...opts, cap })
  if (!opts.thin) seal(m, tri)
  return out
}

/**
 * Draw a solitary isolated head as one coherent beating/shutting part (part = 1) pivoting at `base` along `dir`.
 * Only use when the head is strictly clear of other parts and meets its stalk at a slim neck (`<= 0.02 * H`).
 */
export function hang(m, base, dir, bind, rule, fn) {
  const from = m.n, d = len(dir) > 1e-6 ? norm(dir) : UP
  const bf = bind[0], bp = bind[1] - Math.floor(bind[1])
  m.at().bind(bf, bp).root(base, d, true)
  m.held = true
  fn()
  m.held = false
  m.at()
  for (let i = from; i < m.n; i++) {
    const p = [m.posA[i * 3], m.posA[i * 3 + 1], m.posA[i * 3 + 2]]
    const r = rule(p, i)
    m.bindA[i * 4] = bf; m.bindA[i * 4 + 1] = bp
    if (r) {
      m.bindA[i * 4 + 2] = r[0]
      m.skinA[i * 4 + 3] = clamp(r[1])
      m.bindA[i * 4 + 3] = r[2] - Math.floor(r[2])
    }
    const j = i * 7
    m.rootA[j] = base[0]; m.rootA[j + 1] = base[1]; m.rootA[j + 2] = base[2]
    m.rootA[j + 3] = d[0]; m.rootA[j + 4] = d[1]; m.rootA[j + 5] = d[2]
    m.rootA[j + 6] = 1
  }
  return from
}

/** Standard swing rule for an organ hung from `base` of approximate length `L`: zero swing right at the socket. */
export const swingFrom = (base, L, amp, ph, dead = 0) => p => [amp, clamp((dist(p, base) - dead) / Math.max(1e-4, L)), ph]

/**
 * Apply one spatially continuous stem-motion field to vertices [from .. m.n).
 * Because every vertex's sway and flex depend continuously on its world height and share a phase,
 * touching leaves, fronds, florets and branches move identically with zero beating/swaying slip.
 * Local pivots stay within `maxGirth` of each vertex so breath/throb swells smoothly without tearing joints.
 */
export function unifyMotion(m, from, H, {
  maxFlex = 0.42, maxAmp = 0.075, ph = 0.2, maxGirth = 0.010 * H,
  rootY = 0, still = false, keepAlongBelow = true,
} = {}) {
  const bp = ph - Math.floor(ph)
  const hDiv = Math.max(1e-4, H)
  for (let i = from; i < m.n; i++) {
    const px = m.posA[i * 3], py = m.posA[i * 3 + 1], pz = m.posA[i * 3 + 2]
    const j = i * 7
    const rx = m.rootA[j], ry = m.rootA[j + 1], rz = m.rootA[j + 2]
    const dx = px - rx, dy = py - ry, dz = pz - rz, d = Math.hypot(dx, dy, dz)
    if (d > maxGirth) {
      const s = 1 - maxGirth / d
      m.rootA[j] = rx + dx * s; m.rootA[j + 1] = ry + dy * s; m.rootA[j + 2] = rz + dz * s
    }
    m.rootA[j + 3] = 0; m.rootA[j + 4] = 1; m.rootA[j + 5] = 0; m.rootA[j + 6] = 0
    if (still || py <= rootY) {
      m.bindA[i * 4] = 0
      m.bindA[i * 4 + 1] = bp
      m.bindA[i * 4 + 2] = 0
      m.bindA[i * 4 + 3] = bp
      if (!keepAlongBelow) m.skinA[i * 4 + 3] = 0
    } else {
      const h = clamp((py - rootY) / hDiv)
      m.bindA[i * 4] = h * maxFlex
      m.bindA[i * 4 + 1] = bp
      m.bindA[i * 4 + 2] = H * maxAmp
      m.skinA[i * 4 + 3] = h
      m.bindA[i * 4 + 3] = bp
    }
  }
}

/** Shift vertices written since `from` vertically so their lowest point sits on the ground at y = sink. */
export function seatOnGround(m, from, sink = -0.002) {
  if (m.n <= from) return 0
  let lo = 1e9
  for (let i = from; i < m.n; i++) if (m.posA[i * 3 + 1] < lo) lo = m.posA[i * 3 + 1]
  const dy = sink - lo
  for (let i = from; i < m.n; i++) {
    m.posA[i * 3 + 1] += dy
    m.rootA[i * 7 + 1] += dy
  }
  return dy
}

/** Lock every vertex since `from` as a stationary grounded body (zero sway, zero breath shift), keeping along for light waves. */
export function pinStill(m, from, ph = 0) {
  const bp = ph - Math.floor(ph)
  for (let i = from; i < m.n; i++) {
    const j = i * 7
    m.rootA[j] = m.posA[i * 3]; m.rootA[j + 1] = m.posA[i * 3 + 1]; m.rootA[j + 2] = m.posA[i * 3 + 2]
    m.rootA[j + 3] = 0; m.rootA[j + 4] = 1; m.rootA[j + 5] = 0; m.rootA[j + 6] = 0
    m.bindA[i * 4] = 0; m.bindA[i * 4 + 1] = bp; m.bindA[i * 4 + 2] = 0; m.bindA[i * 4 + 3] = bp
  }
}

/**
 * Curved stem built as a true stem (part = 0) so rings swell around their own spine and forks stay glued.
 * Continuous flex (f0 -> f1) and phase (ph0 -> ph1) let child branches and organs match the exact join motion.
 */
export function stalk(ctx, m, pts, r0, r1, {
  f0 = 0, f1 = 0.45, ph0 = 0, ph1 = ph0, sides = 10, ribs = 0, ribDepth = 0.09,
  flare = 0.35, cap = 'round', flat = 1, twist = 0, skin = [0.35, 0.48, 0],
  radius = null, section = null, color = null, glow = null, sealBase = true, segs = null,
} = {}) {
  const { pal, lit } = ctx
  const P = even(pts, segs ?? Math.max(6, pts.length - 1)), fs = frames(P), N = P.length - 1, tri = m.solid.length
  const rFn = radius ?? (t => Math.max(ctx.height * 0.0014, mix(r0, r1, t ** 0.85) * (1 + flare * Math.exp(-t * 14))))
  const sFn = section ?? (ribs ? a => 1 - ribDepth * Math.abs(Math.cos(a * ribs * 0.5)) ** 2 : undefined)
  m.at()
  tube(m, fs, {
    keepRoot: true, sides: ctx.sides(sides), cap, flat, twist,
    radius: rFn, section: sFn,
    paint: (t, a, p) => {
      const idx = Math.min(N, Math.round(t * N)), fl = mix(f0, f1, t), ph = mix(ph0, ph1, t)
      const c = color ? color(t, a, p) : pal.stemAt(clamp(0.12 + t * 0.65))
      const g = glow ? glow(t, a, p) : null
      m.root(P[idx], UP, false).bind(fl, ph).flex(0, t, ph).skin(skin[0], skin[1], skin[2] ?? 0)
        .ink(ctx.mark(c, p, t), p[1] >= 0 ? ctx.ground(p) : 0.72 + 0.25 * smooth(-ctx.height * 0.5, 0, p[1]))
      g ? m.glow(g[0], g[1] * lit) : m.glow()
    },
  })
  if (sealBase) seal(m, tri)
  const at = t => {
    const f = clamp(t) * N, i = Math.min(N - 1, Math.floor(f)), u = f - i, fr = fs[Math.round(f)]
    return {
      p: lerp(P[i], P[i + 1], u), d: fr.y, x: fr.x, z: fr.z,
      r: rFn(t), flex: mix(f0, f1, t), phase: mix(ph0, ph1, t),
    }
  }
  return { fs, pts: P, at, tip: P[N], dir: fs[N].y, f1, ph1, r1: rFn(1) }
}

/**
 * Compact glowing soil hollow left behind when a root or tuber is pulled up.
 * Sits flush with y = 0 with a low crumbled soil rim and glowing pit so it never looks like a floating saucer.
 */
export function glowHole(ctx, m, p, R, seed = 0) {
  const { pal, lit } = ctx
  const rad = R * 0.82
  m.at().bind(0, 0).flex(0)
  surface(m, ctx.k(20, 10), ctx.k(6, 4), (u, v) => {
    const a = u * TAU, r = rad * (0.04 + v * 0.96)
    const rim = Math.exp(-((v - 0.58) ** 2) * 26) * rad * 0.14 * (1 + 0.32 * noise(Math.cos(a) * 3 + seed, Math.sin(a) * 3, seed))
    const pit = -smooth(0.45, 0, v) * rad * 0.28
    const fade = smooth(1, 0.82, v)
    return [p[0] + Math.cos(a) * r, (rim + pit) * fade, p[2] + Math.sin(a) * r]
  }, {
    loop: true, thin: true, paint: (u, v, q) => {
      const k = 0.055 + 0.035 * fbm(q[0] * 32 + seed, 0, q[2] * 32, 2)
      m.root(q, UP, false).skin(0.08, 0.12)
        .ink([k * 1.15 + pal.base[0] * 0.28, k + pal.base[1] * 0.28, k * 0.8 + pal.base[2] * 0.28], 0.38 + 0.62 * v)
        .glow(pal.glow, smooth(0.42, 0, v) * 0.92 * lit)
    },
  })
}

/**
 * Versatile thin veined leaf blade in local frame f (+y along blade length, +z upper face).
 * Supports true cordate heart lobes (curving back around the petiole sinus), serrated/lobed edges, cupping and veining.
 */
export function veinedLeaf(ctx, m, f, L, W, {
  shape = 'ovate', serr = 0.06, lobes = 0, lobeDepth = 0.4, cup = 0.16, curl = 0.18,
  droop = 0.25, ruffle = 0, blister = 0, veins = 6, glowVein = 0.32, glowEdge = 0.22,
  tone = 0, gloss = 0.5, soft = 0.7, pearl = 0, stalkLen = -0.015, nu = 10, nv = 12,
  veinCol = null, baseCol = null, seed = 0,
} = {}) {
  const { pal, lit } = ctx
  const widthOf = v => {
    const t = clamp(v)
    if (shape === 'lance') return Math.sin(Math.PI * Math.min(1, 0.04 + t * 0.96)) ** 0.72 * (1 - t * 0.34)
    if (shape === 'heart') {
      // Smooth lushly rounded cordate heart shoulders swelling immediately past the petiole, curving cleanly to a pointed tip.
      const baseSw = Math.sin(Math.PI * Math.min(1, t ** 0.56 * 0.96 + 0.04)) ** 0.72
      return baseSw * (1.14 - 0.3 * t ** 1.35)
    }
    if (shape === 'spoon') return Math.sin(Math.PI * Math.min(1, 0.05 + t * 0.95)) ** 0.52 * (0.45 + 0.85 * smooth(0.16, 0.8, t))
    if (shape === 'lyre') return Math.sin(Math.PI * Math.min(1, 0.04 + t * 0.96)) ** 0.58 * (0.36 + 0.68 * smooth(0.28, 0.78, t)) * (1 - 0.46 * Math.abs(Math.sin(t * Math.PI * 4.5)) ** 2 * (1 - t * 0.65))
    if (shape === 'paddle') return Math.sin(Math.PI * Math.min(1, 0.05 + t * 0.95)) ** 0.48 * (0.55 + 0.58 * smooth(0.18, 0.72, t))
    if (shape === 'diamond') return Math.sin(Math.PI * Math.min(1, 0.05 + t * 0.95)) ** 0.78 * (1 + 0.26 * Math.sin(t * Math.PI * 3))
    return Math.sin(Math.PI * Math.min(1, 0.05 + t * 0.95)) ** 0.65 * (1 - 0.14 * t)
  }
  m.at(f, 1)
  surface(m, ctx.k(nu, 4), ctx.k(nv, 5), (u, v) => {
    const x = (u - 0.5) * 2, ax = Math.abs(x)
    const lb = lobes ? 1 - lobeDepth * Math.abs(Math.sin(v * Math.PI * lobes)) ** 2.2 * smooth(0.08, 0.25, v) * smooth(1, 0.85, v) : 1
    const sr = serr ? 1 + serr * Math.sin(v * Math.PI * 14) * smooth(0.12, 0.3, v) * (1 - v * 0.2) : 1
    const w = W * 0.5 * widthOf(v) * lb * sr
    // True cordate heart sinus: outer basal lobes sweep smoothly behind the petiole attachment without sharp side corners.
    const heartDip = shape === 'heart' ? -L * 0.2 * Math.sin(ax * Math.PI * 0.72) * (1 - smooth(0.04, 0.46, v)) : 0
    const y = (stalkLen + v * (1 - stalkLen)) * L + heartDip
    const rfl = ruffle ? Math.sin(v * 22 + seed + x * 3) * ax ** 1.6 * ruffle * W * 0.24 : 0
    const bl = blister ? Math.sin(x * 11 + v * 26 + seed) * Math.sin(v * 19 + seed) * (1 - ax * 0.4) * blister * W * 0.065 : 0
    const z = ax ** 1.5 * w * cup * 1.4 - v * v * L * droop + v ** 3 * L * curl * 0.35 + rfl + bl
    return [x * w, y, z]
  }, {
    thin: true, paint: (u, v, p) => {
      const ax = Math.abs(u - 0.5) * 2
      const mid = 1 - smooth(0, 0.14, ax)
      const rib = Math.abs(Math.sin((v * veins - ax * 0.95) * Math.PI)) ** 14 * (1 - ax * 0.55) * smooth(0.06, 0.22, v)
      const edge = smooth(0.8, 1, ax)
      const vStr = Math.max(mid, rib)
      const base = baseCol ? baseCol(u, v) : pal.leafAt(clamp(0.18 + tone + v * 0.48 + ax * 0.16))
      const vc = veinCol ?? pal.rim
      const col = mixc(base, vc, vStr * 0.5)
      m.root(p, UP, false).skin(soft, gloss, pearl)
        .ink(ctx.mark(col, m.world(p), v), 0.58 + 0.42 * v)
        .glow(edge > 0.4 && glowEdge > glowVein ? pal.glow2 : pal.glow, clamp(vStr * glowVein + edge * glowEdge) * lit)
    },
  })
  m.at()
}

/** Crisp star calyx gripping the top/base of a fruit or flower (tomato, chilli, aubergine, nightshade). */
export function calyxCup(ctx, m, f, R, {
  sepals = 5, len: L = 1.15, width = 0.28, curl = 0.45, flare = 0.85,
  dark = 0.72, glow = 0.3, seed = 0,
} = {}) {
  const { pal, lit } = ctx
  m.at(f, R)
  for (let i = 0; i < sepals; i++) {
    const a = i / sepals * TAU + seed, ca = Math.cos(a), sa = Math.sin(a)
    surface(m, ctx.k(4, 3), ctx.k(8, 4), (u, v) => {
      const s = (u - 0.5) * 2
      const w = width * (1 - v) ** 0.7 * (0.45 + 0.75 * Math.sin(Math.PI * Math.min(1, 0.15 + v * 0.85)))
      const r = v * L * flare
      const y = v * L * (0.55 - flare * 0.35) - v * v * L * curl
      return [ca * r - sa * s * w, y + s * s * w * 0.22, sa * r + ca * s * w]
    }, {
      thin: true, paint: (u, v, p) => {
        const edge = Math.abs(u - 0.5) * 2
        const c = tint(pal.stemAt(clamp(0.18 + v * 0.55)), dark)
        m.root(p, UP, false).skin(0.45, 0.55).ink(c, 0.55 + 0.45 * v).glow(pal.glow, smooth(0.7, 1, edge) * glow * lit)
      },
    })
  }
  m.at()
}

/** 4- or 5-petaled star flower with glowing anther cone (nightshade / brassica / allium). */
export function starFlower(ctx, m, f, R, {
  petals = 5, cup = 0.25, reflex = 0.22, glow = 0.7, cone = true, seed = 0,
} = {}) {
  const { pal, lit } = ctx
  m.at(f, R)
  for (let i = 0; i < petals; i++) {
    const a = i / petals * TAU + seed, ca = Math.cos(a), sa = Math.sin(a)
    surface(m, ctx.k(5, 3), ctx.k(7, 4), (u, v) => {
      const s = (u - 0.5) * 2
      const w = 0.42 * Math.sin(Math.PI * Math.min(1, 0.08 + v * 0.92)) ** 0.72
      const r = v * 1.0
      const y = v * cup - v * v * reflex + s * s * w * 0.3
      return [ca * r - sa * s * w, y, sa * r + ca * s * w]
    }, {
      thin: true, paint: (u, v, p) => {
        const ax = Math.abs(u - 0.5) * 2, mid = 1 - smooth(0, 0.2, ax)
        m.root(p, UP, false).skin(0.85, 0.6, 0.15).ink(pal.discAt(clamp(0.15 + v * 0.75)), 0.65 + 0.35 * v)
          .glow(v < 0.35 ? pal.glow2 : pal.glow, clamp((1 - v) * 0.5 + mid * 0.35 + smooth(0.75, 1, v) * 0.4) * glow * lit)
      },
    })
  }
  if (cone) {
    turned(m, [0, 0, 0], UP, 0.15, [[0, -0.25], [0.55, 0], [0.74, 1.2], [0.46, 2.6], [0, 3.3]], {
      sides: ctx.sides(6), paint: v => m.skin(0.7, 0.85, 0.2).ink(pal.tip).glow(pal.glow2, (0.55 + 0.45 * v) * lit),
    })
  }
  m.at()
}

/** Springy corkscrew tendril for climbing/sprawling vegetables (pea, pumpkin, yam). */
export function tendril(ctx, m, base, dir, L, r, { turns = 4.5, seed = 0 } = {}) {
  const { pal, lit } = ctx, N = ctx.k(26, 10), raw = []
  let q = base, e = norm(dir)
  for (let i = 0; i <= N; i++) {
    raw.push(q); q = mad(q, e, L / N)
    e = norm(add(e, [Math.cos(seed + i * 0.3) * 0.08, -0.05, Math.sin(seed + i * 0.3) * 0.08]))
  }
  const fs = frames(cleanPath(raw))
  const pts = fs.map((fr, i) => {
    const t = i / N, a = t * turns * TAU + seed, rad = L * 0.085 * smooth(0.25, 0.62, t) * (1.1 - t * 0.35)
    return add(fr.o, add(mul(fr.x, Math.cos(a) * rad), mul(fr.z, Math.sin(a) * rad)))
  })
  sealedTube(m, pts, {
    sides: 4, cap: 'point',
    radius: t => r * (1.05 - t * 0.65),
    paint: t => m.skin(0.55, 0.6).ink(pal.leafAt(clamp(0.35 + t * 0.55))).glow(pal.glow2, smooth(0.55, 1, t) * 0.8 * lit),
  })
}

/**
 * Closed root/tuber body of revolution in frame F scaled by L, running v = 0 (bottom tip) UP to v = 1 (crown)
 * so y increases with v and all solid normals strictly face outward.
 * prof(v) -> [r, y], bend(v) -> [bx, bz], mod(a, v, r) -> final radius, paint(u, v, p, spineLocal).
 */
export function rootSolid(ctx, m, F, L, {
  nu = 24, nv = 26, prof, bend = () => [0, 0], mod = (a, v, r) => r,
  paint, glass = false,
} = {}) {
  m.at(F, L)
  surface(m, ctx.k(nu, 8), ctx.k(nv, 10), (u, v) => {
    const a = u * TAU, [r0, y] = prof(v), [bx, bz] = bend(v), r = Math.max(0, mod(a, v, r0))
    return [Math.cos(a) * r + bx, y, Math.sin(a) * r + bz]
  }, {
    loop: true, glass,
    paint: (u, v, p) => {
      const [, y] = prof(v), [bx, bz] = bend(v)
      paint(u, v, p, [bx, y, bz])
    },
  })
  m.at()
}

/**
 * Fine root hairs / feeder rootlets sprouting from a root body in frame F scaled by L.
 * Each hair shares its slice center as root (part = false) so it breathes identically with the root.
 */
export function rootHairs(ctx, m, F, L, hairs, { ph = 0, pulled = false, thick = 0.0045, lenScale = 0.14 } = {}) {
  const { pal, lit } = ctx, n = Math.max(5, ctx.count(hairs.length))
  for (let i = 0; i < n; i++) {
    const h = hairs[Math.floor(i * hairs.length / n)]
    const hl = lenScale * (pulled ? 1.25 : 1) * (0.65 + hash2(i, 7) * 0.7)
    const d = pulled ? norm([h.d[0], Math.max(0.05, h.d[1] + 0.45), h.d[2]]) : h.d
    m.at(F, L)
    m.root(h.c, UP, false); m.held = true
    turned(m, h.p, d, thick, [[0, -0.5], [1, 0], [0.65, hl * 0.45 / thick], [0, hl / thick]], {
      sides: 3, bend: q => [0, pulled ? q * q * hl * 0.45 : -q * q * hl * 0.18, 0],
      paint: q => m.bind(0, ph).flex(0, h.v, ph).skin(0.55, 0.45).ink(pal.threadAt(0.25 + q * 0.65)).glow(pal.glow, q ** 2 * 0.65 * lit),
    })
    m.held = false
  }
  m.at()
}

/** Pinnately compound leaf (potato, tomato, celery): rachis plus broad tilted paired leaflets and terminal leaflet. */
export function compoundLeaf(ctx, m, base, dir, L, {
  pairs = 3, leafW = 0.28, shape = 'ovate', serr = 0.12, tone = 0, glowVein = 0.3,
  droop = 0.45, tiltDown = 0.45, seed = 0, r0 = L * 0.024,
} = {}) {
  const { pal } = ctx, N = ctx.k(10, 5), pts = []
  let q = base, e = norm(dir)
  for (let i = 0; i <= N; i++) { pts.push(q); q = mad(q, e, L / N); e = norm(add(e, [0, -droop * 1.45 / N * (i / N), 0])) }
  const fs = frames(cleanPath(pts))
  sealedTube(m, fs, {
    sides: 4, cap: 'point',
    radius: t => r0 * (1 - t * 0.65),
    paint: t => m.skin(0.45, 0.5).ink(pal.stemAt(clamp(0.35 + t * 0.45)), 0.65 + 0.35 * t).glow(),
  })
  for (let i = 0; i < pairs; i++) {
    const t = mix(0.26, 0.84, pairs > 1 ? i / (pairs - 1) : 0.6)
    const fr = fs[Math.round(t * N)], side = len(cross(fr.y, UP)) > 1e-4 ? norm(cross(fr.y, UP)) : fr.x
    const lSize = L * mix(0.34, 0.44, Math.sin(Math.PI * t)) * (0.9 + 0.2 * hash2(i, seed * 13))
    for (const s of [-1, 1]) {
      // Tilt leaflets slightly downward so broad veined faces read richly from side angles instead of edge-on.
      const ld = norm(add(mul(side, s * 0.82), add(mul(fr.y, 0.42), [0, -tiltDown, 0])))
      veinedLeaf(ctx, m, leafFrame(fr.o, ld, side), lSize, lSize * leafW * 2.55, {
        shape, serr, tone, glowVein, droop: 0.32, cup: 0.22, nu: 6, nv: 7, seed: seed + i * 3 + s,
      })
    }
  }
  const end = fs[N]
  const endD = norm(add(end.y, [0, -tiltDown * 0.85, 0]))
  veinedLeaf(ctx, m, leafFrame(end.o, endD, end.x), L * 0.44, L * 0.44 * leafW * 2.65, {
    shape, serr, tone: tone + 0.06, glowVein, droop: 0.34, cup: 0.22, nu: 6, nv: 7, seed: seed + 9,
  })
}
