// Shared geometry kit for gaps-flora: right-handed frames, watertight stems, ground mounds, leaves and glass parts.
import { stock } from '../grow.js'
import { add, clamp, cross, curve, dist, dot, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU, toWorld } from '../core/math.js'
import { fbm, noise } from '../core/noise.js'
import { frames, PROFILES, surface, tube as rawTube, turned as rawTurned } from '../core/shapes.js'

export const UP = [0, 1, 0]
export const DOWN = [0, -1, 0]
export const WORLD = { o: [0, 0, 0], x: [1, 0, 0], y: UP, z: [0, 0, 1] }

export const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k]
export const safeNorm = (v, fb = UP) => { const l = Math.hypot(v[0], v[1], v[2]); return l > 1e-6 ? [v[0] / l, v[1] / l, v[2] / l] : fb }
export const lod = (ctx, n, min = 2, pow = 0.5) => Math.max(min, Math.round(n * Math.max(0.2, ctx.detail ** pow)))
export const rooted = (p, d = 0.3) => [[0, -d], ...p]
export const flatDir = a => [Math.cos(a), 0, Math.sin(a)]

/** Guaranteed right-handed frame with +y along `y`. */
export function rightFrame(o, y = UP, hint = null) {
  y = safeNorm(y, UP)
  let x = hint ? sub(hint, mul(y, dot(hint, y))) : perp(y)
  x = len(x) < 1e-5 ? perp(y) : norm(x)
  return { o, x, y, z: cross(x, y) }
}

/** Right-handed face frame: +y faces outward along `face`, -z points upward, +z downward, +-x left/right. */
export function faceFrame(o, face, up = UP) {
  const y = safeNorm(face, [0, 0, 1])
  let x = cross(up, y)
  if (len(x) < 1e-4) x = cross([0, 0, 1], y)
  if (len(x) < 1e-4) x = [1, 0, 0]
  x = norm(x)
  return { o, x, y, z: cross(x, y) }
}

/** Unit vector perpendicular to axis d at azimuth angle a. */
export function aroundDir(d, a) {
  const x = perp(d), z = cross(x, d)
  return safeNorm(add(mul(x, Math.cos(a)), mul(z, Math.sin(a))), x)
}

/** Frame leaving head frame f at azimuth a, tilted from f.y by tilt, offset by radius r and height h. */
export function aroundFrame(f, a, tilt, r = 0, h = 0, roll = 0) {
  const c = Math.cos(a), s = Math.sin(a), out = add(mul(f.x, c), mul(f.z, s))
  const y = safeNorm(add(mul(f.y, Math.cos(tilt)), mul(out, Math.sin(tilt))), f.y)
  let x = add(mul(f.x, -s), mul(f.z, c)), z = cross(x, y)
  if (roll) { x = rotate(x, y, roll); z = rotate(z, y, roll) }
  return { o: add(f.o, add(mul(out, r), mul(f.y, h))), x, y, z }
}

/** Minimal foot skeleton so custom builds can call groundRoots(). */
export const foot = (r, p = [0, 0, 0]) => ({
  limbs: [{ nodes: [{ p, r, t: 0, flex: 0, phase: 0 }, { p: add(p, [0, Math.max(r, 0.01), 0]), r, t: 0.06, flex: 0.06, phase: 0 }], depth: 0 }],
  tips: [],
})

/** Watertight stock ground roots pinned as stems (part = 0) so they never tear or slide during beat/wind. */
export function groundRoots(ctx, m, sk) {
  const from = m.n, t0 = m.solid.length
  stock.roots(ctx, m, sk)
  seal(m, t0)
  for (let i = from; i < m.n; i++) {
    const y = m.posA[i * 3 + 1]
    m.rootA.set([m.posA[i * 3], y < 0 ? y : 0, m.posA[i * 3 + 2], 0, 1, 0, 0], i * 7)
    m.bindA[i * 4] = 0
    m.bindA[i * 4 + 2] = 0
    // Keep ground roots a subtle accent so blossoms and organs own the night light.
    m.glowA[i * 4 + 3] *= 0.42
  }
}

/** Simple 3D sphere packer so beating heads, fruits and pads stay clear of each other. */
export function packer() {
  const items = []
  return {
    items,
    fits(p, r, pad = 1.0, skip = -1) {
      for (let i = 0; i < items.length; i++) {
        if (i === skip) continue
        const q = items[i], m = (r + q.r) * pad
        const dx = p[0] - q.p[0], dy = p[1] - q.p[1], dz = p[2] - q.p[2]
        if (dx * dx + dy * dy + dz * dz < m * m) return false
      }
      return true
    },
    add(p, r) { items.push({ p, r }); return items.length - 1 },
    tryAdd(p, r, pad = 1.0, skip = -1) { if (!this.fits(p, r, pad, skip)) return -1; return this.add(p, r) },
  }
}

/** Check that a leaf blade (o along dir, length L, width W) stays strictly clear of all spheres in packer `placed`. */
export function leafClear(placed, o, dir, upHint, L, W, margin = 0.015) {
  if (!placed?.items.length) return true
  const f = leafFrame(o, dir, upHint ?? UP)
  for (const v of [0.22, 0.52, 0.82, 1.0]) {
    const hw = W * 0.52 * Math.sin(Math.PI * clamp(0.1 + v * 0.88)) ** 0.55
    for (const s of [-1, 0, 1]) {
      const p = add(mad(o, f.y, L * v), mul(f.x, s * hw))
      if (!placed.fits(p, margin, 1.0)) return false
    }
  }
  return true
}

/** Close any open profile rings (r > 0) at either end so turned solids are always watertight. */
function closedProfile(profile) {
  let out = profile
  if (out.length && out[0][0] > 1e-4) out = [[0, out[0][1] - 0.12], ...out]
  if (out.length && out[out.length - 1][0] > 1e-4) out = [...out, [0, out[out.length - 1][1] + 0.08]]
  return out
}

/** Watertight turned solid: automatically closes open profile ends so no solid edges stay open. */
export function turned(m, p, dir, size, profile, opts) {
  return rawTurned(m, p, dir, size, closedProfile(profile), opts)
}

/** Watertight solid tube: seals open start/end rings automatically. */
export function tube(m, path, opts = {}) {
  const t0 = m.solid.length
  const res = rawTube(m, path, opts)
  if (!opts.thin) seal(m, t0)
  return res
}

/** Resample a path to n + 1 evenly spaced points without zero-length segments. */
export function even(pts, n = Math.max(4, pts.length - 1)) {
  const clean = [pts[0]]
  for (let i = 1; i < pts.length; i++) if (dist(pts[i], clean[clean.length - 1]) > 1e-7) clean.push(pts[i])
  if (clean.length < 2) return [pts[0], add(pts[0], [0, 1e-3, 0])]
  const L = [0]; for (let i = 1; i < clean.length; i++) L.push(L[i - 1] + dist(clean[i], clean[i - 1]))
  const out = [], tot = L[L.length - 1]
  for (let i = 0, j = 0; i <= n; i++) {
    const d = tot * i / n
    while (j < clean.length - 2 && L[j + 1] < d) j++
    out.push(lerp(clean[j], clean[j + 1], clamp((d - L[j]) / (L[j + 1] - L[j] || 1))))
  }
  return out
}

/** Close open boundary loops in solid triangles written since index t0 (watertight tube bottoms). */
export function seal(m, t0) {
  const L = m.solid, next = new Map(), count = new Map(), key = (a, b) => a < b ? a * 1e7 + b : b * 1e7 + a
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) { const k = key(L[t + e], L[t + (e + 1) % 3]); count.set(k, (count.get(k) ?? 0) + 1) }
  for (let t = t0; t < L.length; t += 3) for (let e = 0; e < 3; e++) { const a = L[t + e], b = L[t + (e + 1) % 3]; if (count.get(key(a, b)) === 1) next.set(a, b) }
  const P = m.posA, done = new Set()
  for (const start of next.keys()) {
    if (done.has(start)) continue
    const loop = []; let a = start; while (a !== undefined && !done.has(a)) { done.add(a); loop.push(a); a = next.get(a) }
    if (a !== start || loop.length < 3) continue
    const c = [0, 1, 2].map(k => loop.reduce((s, i) => s + P[i * 3 + k], 0) / loop.length); let n = [0, 0, 0]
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
}

/** Walk n steps of L / n from p; turn(d, t, p) steers the heading. */
export function walk(p, d, L, n, turn) {
  const pts = [p]; d = safeNorm(d, UP)
  for (let i = 1; i <= n; i++) {
    p = mad(p, d, L / n); pts.push(p)
    if (turn) d = safeNorm(turn(d, i / n, p), d)
  }
  return pts
}

/**
 * Watertight living stem along pts: part = 0, each ring swells round its own centre and sways via bind(t).
 * Returns { fs, pts, at(t), out(t, a, k) } so branches, leaves and flowers anchor cleanly with matching bind.
 */
export function wood(ctx, m, rawPts, R, {
  bind = t => [t, 0], color, glow, section, twist = 0, flat = 1, sides = 10,
  skin = [0.25, 0.45, 0], cap = 'round', ao = 1, swing = null, closeBase = true,
} = {}) {
  const pts = even(rawPts, Math.max(4, rawPts.length - 1)), fs = frames(pts), N = fs.length - 1
  const row = t => {
    const f = clamp(t) * N, i = Math.min(N - 1, Math.floor(f)), u = f - i, a = fs[i], b = fs[i + 1]
    return { o: lerp(a.o, b.o, u), y: safeNorm(lerp(a.y, b.y, u), a.y), x: a.x, z: a.z, t: mix(a.t, b.t, u) }
  }
  const tri0 = m.solid.length
  m.at(); m.skin(skin[0], skin[1], skin[2] ?? 0); m.held = false
  rawTube(m, fs, {
    keepRoot: true, sides: ctx.sides(sides), cap, twist, flat, section,
    radius: t => Math.max(1e-4, R(t)),
    paint: (t, a, p, n) => {
      const f = row(t), [fl, ph] = bind(t), sw = swing?.(t)
      m.root(f.o, UP, false).bind(fl, ph)
      sw ? m.flex(sw[0], sw[1], sw[2]) : m.flex(0)
      const g = glow?.(t, a, p, n); g && g[1] > 0 ? m.glow(g[0], g[1]) : m.glow()
      const c = color ? color(t, a, p, n) : ctx.pal.stemAt(clamp(0.08 + t * 0.78))
      m.ink(ctx.mark(c, p, t), ctx.ground(p) * (typeof ao === 'function' ? ao(t, a, p, n) : ao))
    },
  })
  seal(m, tri0)
  const at = t => { const f = row(t), [fl, ph] = bind(t); return { p: f.o, dir: f.y, x: f.x, z: f.z, r: R(t), flex: fl, phase: ph, t } }
  return {
    fs, pts, at,
    out: (t, a, k = 1) => {
      const q = at(t), nrm = safeNorm(add(mul(q.x, Math.cos(a)), mul(q.z, Math.sin(a))), q.x)
      return { ...q, p: mad(q.p, nrm, q.r * k), n: nrm }
    },
  }
}

/** Short ground-hugging root flares round a trunk foot, sealed at both ends. */
export function flares(ctx, m, p0, r0, n, { reach = [2.2, 4.2], skin = [0.22, 0.38], dark = 0.85, glow = 0 } = {}) {
  const { rng, pal } = ctx, a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * TAU + rng.range(-0.28, 0.28), d = [Math.cos(a), 0, Math.sin(a)], l = r0 * rng.range(...reach)
    const pts = Array.from({ length: ctx.k(8, 4) + 1 }, (_, j) => {
      const t = j / ctx.k(8, 4)
      return [p0[0] + d[0] * (r0 * 0.35 + l * t), Math.max(0.001, r0 * 1.35 * (1 - t) ** 2.1), p0[2] + d[2] * (r0 * 0.35 + l * t)]
    })
    wood(ctx, m, pts, t => r0 * 0.42 * (1 - t * 0.84), {
      sides: 6, cap: 'point', bind: () => [0, 0], skin,
      color: t => shade(pal.stemAt(0.04 + t * 0.2), dark),
      glow: glow ? t => [pal.glow, glow * (1 - t) * ctx.lit] : null,
    })
  }
}

/** Grounded organic mossy/soil hummock (part = 0 pinned on ground). Returns { yAt(x, z), edgeR(a) }. */
export function mound(ctx, m, rx, rz, h, seed = 0, {
  tone = 0.14, dark = 1, skin = [0.35, 0.28, 0], glow = 0, wavy = 0.18, flatTop = 0, lobes = 5,
} = {}) {
  const { pal } = ctx, nu = ctx.k(28, 12), nv = ctx.k(10, 5)
  const edgeR = a => 1 + wavy * (0.65 * Math.sin(a * lobes + seed) + 0.35 * Math.cos(a * (lobes - 2) - seed * 1.4))
  const yAt = (x, z) => {
    const a = Math.atan2(z, x), e = edgeR(a), q = clamp(Math.hypot(x / (rx * e), z / (rz * e)))
    if (q >= 1) return 0
    const dome = flatTop ? (1 - q ** 3.2) ** 0.55 : Math.cos(q * Math.PI * 0.5) ** 1.15
    const bump = 1 + 0.22 * noise(x / Math.max(rx, 0.01) * 3 + seed, 1.3, z / Math.max(rz, 0.01) * 3)
    return Math.max(0, h * dome * bump)
  }
  const tri0 = m.solid.length
  m.at().bind(0, 0).flex(0)
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, q = 1 - v, e = edgeR(a)
    const x = Math.cos(a) * rx * e * q, z = Math.sin(a) * rz * e * q
    return [x, q >= 0.999 ? 0 : yAt(x, z), z]
  }, {
    loop: true, paint: (u, v, p) => {
      const n = 0.5 + 0.5 * fbm(p[0] / Math.max(rx, 0.02) * 4 + seed, p[1] * 6, p[2] / Math.max(rz, 0.02) * 4, 2)
      const c = shade(lerp3(pal.stemAt(clamp(tone + v * 0.28 + n * 0.14)), pal.leafAt(0.18 + v * 0.2), 0.35), dark)
      m.root([p[0], 0, p[2]], UP, false).bind(0, 0).flex(0).skin(skin[0], skin[1], skin[2] ?? 0)
        .ink(ctx.mark(c, p, v * 0.3), 0.52 + 0.48 * v)
        .glow(pal.glow, glow * smooth(0.4, 1, n) * v * ctx.lit)
    },
  })
  seal(m, tri0)
  m.at()
  return { yAt, edgeR }
}

/** A turned solid drawn in the glass pass (see-through arils, nectar spurs, dew bladders). */
export function glassTurned(m, p, d, size, profile, opts) {
  m.glass(true); rawTurned(m, p, d, size, closedProfile(profile), opts); m.glass(false)
}

/** A tube drawn in the glass pass, pinched closed at t = 0 and spliced into m.clear. */
export function glassTube(m, path, opts = {}) {
  const t0 = m.solid.length, baseR = opts.radius ?? (() => 0.05)
  rawTube(m, path, { ...opts, radius: t => baseR(t) * Math.sqrt(smooth(0, 0.06, t)) })
  const moved = m.solid.splice(t0)
  for (let i = 0; i < moved.length; i++) m.clear.push(moved[i])
}

/** Unified spatial flex/along for every piece of a beating head so touching organs always move as one. */
export const headFlex = (m, pivot, R, ph, amp = 0.07, span = 1.4) => p => {
  const w = m.world(p)
  const d = Math.hypot(w[0] - pivot[0], w[1] - pivot[1], w[2] - pivot[2])
  m.flex((amp * R) / m.k, clamp(d / (R * span)), ph)
}

/** Sculpted petal/blade surface along +y of frame f, inner face toward +z. Supports cup, reflex, curl, roll, ruffle, notch. */
export function shapedPetal(ctx, m, f, L, {
  width = 0.36, at = 0.55, claw = 0.08, cup = 0.4, reflex = 0.2, curl = 0,
  ruffle = 0, waves = 4, pleats = 0, notch = 0, point = 0, twist = 0, swirl = 0,
  nu = 10, nv = 12, phase = 0, sway = 0.08, pivot = null, stem = false, flex = null, paint,
} = {}) {
  const NU = ctx.k(nu, Math.min(nu, 4)), NV = ctx.k(nv, Math.min(nv, 5))
  const K = 20, alpha = v => reflex * v ** 1.35 + curl * smooth(0.5, 1, v) ** 2.2
  const sp = [[0, 0, alpha(0)]]
  for (let i = 1; i <= K; i++) {
    const a = alpha((i - 0.5) / K), q = sp[i - 1]
    sp.push([q[0] + Math.cos(a) / K, q[1] - Math.sin(a) / K, alpha(i / K)])
  }
  const spine = v => {
    const g = clamp(v) * K, i = Math.min(K - 1, g | 0), u = g - i, A = sp[i], B = sp[i + 1]
    return [mix(A[0], B[0], u), mix(A[1], B[1], u), mix(A[2], B[2], u)]
  }
  const hw = (v, side) => {
    const sw = swirl * side, pk = clamp(at - sw * 0.18, 0.2, 0.85), W = width * (1 + sw * 0.45)
    if (v < pk) return mix(claw, W, Math.sin(clamp(v / pk) * Math.PI * 0.5) ** 0.75)
    const t = clamp((v - pk) / Math.max(0.05, 1 - pk))
    return W * Math.max(0, 1 - t ** (point ? 1.25 : 2.1)) ** (point ? 0.8 : 0.52)
  }
  const local = (s, v) => {
    const side = s < 0 ? -1 : 1, q = Math.abs(s)
    const cut = notch ? notch * Math.exp(-((s / 0.34) ** 2)) * v ** 3 : 0
    const y = clamp(v - cut)
    const w = hw(y, side), x = s * w
    let z = cup * (1 - 0.3 * y) * (x * x) / Math.max(0.08, width)
    if (pleats) z += w * 0.08 * Math.cos(s * Math.PI * pleats) * smooth(0.12, 0.85, y)
    if (ruffle) z += ruffle * w * (q ** 1.8 + 0.5 * y ** 4) * smooth(0.18, 0.7, y) * Math.sin((y * 1.4 + q) * waves * TAU + phase * TAU)
    const tw = twist * y, ct = Math.cos(tw), st = Math.sin(tw)
    const X = x * ct - z * st, Z = x * st + z * ct, [Y0, Z0, a] = spine(y)
    return [X, Y0 + Math.sin(a) * Z, Z0 + Math.cos(a) * Z]
  }
  m.at(f, L)
  if (pivot) m.anchor(pivot[0], pivot[1])
  surface(m, NU, NV, (u, v) => local((u - 0.5) * 2, v), {
    thin: true,
    paint: (u, v, p) => {
      const s = (u - 0.5) * 2
      if (stem) m.root(p, UP, false)
      if (flex) flex(p)
      else m.flex(sway, v, phase)
      paint(s, v, p)
    },
  })
  m.at()
}

/** Right-handed leaf frame: +y along `dir`, +x horizontal across blade width, +z facing up toward `face`. */
export function leafFrame(o, dir, face = UP) {
  const y = safeNorm(dir, UP)
  let x = cross(y, face)
  if (len(x) < 1e-4) x = perp(y)
  x = norm(x)
  return { o, x, y, z: cross(x, y) }
}

/** Glossy or velvety simple leaf on a stem point, embedded as a stem surface (part = 0) so overlapping foliage never slips on beat. */
export function simpleLeaf(ctx, m, o, dir, upHint, L, W, {
  bind = [0.2, 0], phase = 0, gloss = 0.75, soft = 0.5, pearl = 0.05, cup = 0.22,
  droop = 0.35, teeth = 0, lobes = 0, edgeGlow = 0.25, veinGlow = 0.2, heart = 0, rounded = 0, dark = 1, tone = 0, nu = 6, nv = 8,
} = {}) {
  const { pal, lit } = ctx
  const f = leafFrame(o, dir, upHint ?? UP)
  m.at(f, L).bind(bind[0], bind[1])
  surface(m, ctx.k(nu, 3), ctx.k(nv, 4), (u, v) => {
    const s = (u - 0.5) * 2, ax = Math.abs(s)
    const baseBulge = heart
      ? Math.sin(Math.PI * clamp(v * 0.96 + 0.04)) ** (rounded ? 0.42 : 0.54) * (1 + heart * 0.34 * Math.exp(-(((v - 0.22) / 0.2) ** 2)))
      : Math.sin(Math.PI * clamp(0.05 + v * 0.95)) ** (rounded ? 0.46 : 0.68)
    const ser = teeth ? 1 + 0.075 * Math.sin(v * teeth * TAU) * smooth(0.12, 0.9, v) : 1
    const palm = lobes ? 1 + 0.22 * Math.sin(v * lobes * Math.PI) * smooth(0.12, 0.88, v) : 1
    const tipFade = rounded ? Math.sin(Math.PI * clamp(0.04 + v * 0.96)) ** 0.36 : (1 - v ** 2.6 * 0.85)
    const w = (W / L) * baseBulge * tipFade * ser * palm
    const y = v - (heart ? heart * 0.14 * (1 - v) ** 2.2 * Math.sin(ax * Math.PI * 0.85) : 0)
    const arch = -droop * v * v + (cup * ax * ax * w - 0.04 * w * Math.exp(-ax * ax * 20)) * smooth(0, 0.15, v)
    return [s * w, y, arch]
  }, {
    thin: true,
    paint: (u, v, p) => {
      const ax = Math.abs((u - 0.5) * 2), mid = 1 - smooth(0, 0.15, ax)
      const rib = Math.abs(Math.sin((v * 7 - ax * 1.1) * Math.PI)) ** 16 * (1 - ax * 0.4)
      const edge = smooth(0.8, 1, ax)
      const c = shade(pal.leafAt(clamp(0.14 + tone + v * 0.52 + ax * 0.18)), dark)
      m.root(p, UP, false).flex(0.08, v, phase).skin(soft, gloss, pearl)
        .ink(ctx.mark(c, m.world(p), v), 0.55 + 0.45 * v)
        .glow(pal.glow, clamp(mid * veinGlow + rib * veinGlow * 0.7 + edge * edgeGlow) * lit)
    },
  })
  m.at()
}

/** Narrow keeled grass/sedge/strap blade rising from a ground base. */
export function strapBlade(ctx, m, base, az, L, W, {
  pitch = 0.25, arch = 1.2, twist = 0, ph = 0, edgeGlow = 0.2, tipGlow = 0.35, wind = null, nv = 9, tone = 0,
} = {}) {
  const { pal, lit } = ctx, out = [Math.cos(az), 0, Math.sin(az)], side = [-Math.sin(az), 0, Math.cos(az)]
  const N = ctx.k(nv, 4), pts = []
  let p = [base[0], Math.max(0, base[1]), base[2]], d = safeNorm([out[0] * Math.sin(pitch), Math.cos(pitch), out[2] * Math.sin(pitch)], UP)
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const s = safeNorm(rotate(side, d, twist * t), side), nrm = cross(s, d)
    pts.push({ p, d, s, nrm, t })
    p = mad(p, d, L / N)
    if (p[1] < 0.002 && i > 0) p = [p[0], 0.002, p[2]]
    d = rotate(d, side, -(arch * (0.35 + 1.15 * t)) / N)
    if (wind) d = steer(d, safeNorm(add(d, mul(wind, 0.7)), d), 0.45 * t / N)
  }
  m.at().bind(0, ph)
  surface(m, 2, N, (u, v) => {
    const q = pts[Math.round(v * N)], x = (u - 0.5) * 2
    const w = W * (1 - v ** 1.45) * (0.75 + 0.25 * Math.sin(Math.PI * Math.min(1, 0.1 + v * 0.9)))
    const keel = (1 - Math.abs(x)) * W * 0.4
    return add(q.p, add(mul(q.s, x * w), mul(q.nrm, keel)))
  }, {
    thin: true,
    paint: (u, v, p) => {
      const ax = Math.abs((u - 0.5) * 2), edge = smooth(0.65, 1, ax)
      const c = pal.leafAt(clamp(0.12 + tone + v * 0.68))
      m.root(pts[Math.round(v * N)].p, UP, false).flex(L * 0.18, v, ph).skin(0.55, 0.45)
        .ink(ctx.mark(c, p, v), 0.5 + 0.5 * v)
        .glow(v > 0.78 ? pal.glow2 : pal.glow, clamp(edge * edgeGlow + smooth(0.76, 1, v) * tipGlow) * lit)
    },
  })
  m.at()
}

export { GOLDEN, TAU, add, clamp, cross, curve, dist, dot, fbm, frames, len, lerp, mad, mix, mul, noise, norm, perp, PROFILES, rotate, smooth, steer, sub, surface, toWorld }
