// Parts for team groundcover: plants that live low, spread, or stand alone. Threads that fuse, mats, rosettes, soft arms,
// caps, frills, fleshy lobes, turned cups and great leaves. Solid parts close their ends so no open rings show, and soft
// parts can share their host's root and motion so nothing slips when the plant breathes, beats or sways.
import { clamp, cross, dist, dot, lerp, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU, toWorld } from '../core/math.js'
import { cells } from '../core/noise.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'

export const UP = [0, 1, 0]
const W = toWorld

/** Right-handed frame at o with axis y and face (+z) turned towards `face`, safe when y and face line up. */
export function faceFrame(o, y, face = UP) {
  y = norm(y)
  const cr = cross(y, face)
  const x = Math.hypot(cr[0], cr[1], cr[2]) > 1e-4 ? norm(cr) : perp(y)
  return { o, x, y, z: cross(x, y) }
}

/** Close both ends of a turned profile (r = 0 at foot and tip) so solid parts never leave open rings. */
export function rooted(p, d = 0.25) {
  const out = p[0][0] > 0 ? [[0, p[0][1] - d], ...p] : p.slice()
  const last = out.at(-1)
  if (last[0] > 0) out.push([0, last[1]])
  return out
}

/** Close every open ring left in the solid triangles written since t0 with a fan, so no tube end can be seen into. */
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
    for (let i = 0; i < loop.length; i++) { const p = loop[i], q = loop[(i + 1) % loop.length], u = [0, 1, 2].map(k => P[p * 3 + k] - c[k]), v = [0, 1, 2].map(k => P[q * 3 + k] - c[k]), x = cross(v, u); n = [n[0] + x[0], n[1] + x[1], n[2] + x[2]] }
    if (Math.hypot(...n) < 1e-12) continue
    n = norm(n); const s0 = loop[0], j = m.v(c[0], c[1], c[2], 0, 1, 0)
    for (const [A, w] of [['inkA', 4], ['glowA', 4], ['skinA', 4], ['bindA', 4], ['rootA', 7]]) m[A].set(m[A].subarray(s0 * w, s0 * w + w), j * w)
    m.posA.set(c, j * 3); m.norA.set(n, j * 3)
    for (let i = 0; i < loop.length; i++) L.push(j, loop[(i + 1) % loop.length], loop[i])
  }
}

/** Exact barycentric point on a looped (nu x nv) grid matching surface()'s a-c diagonal split, so mounted parts never float over curved chords. */
export function sampleGrid(G, nu, nv, u, v) {
  const U = ((u % 1) + 1) % 1 * nu, V = clamp(v) * nv
  const i = Math.floor(U) % nu, j = Math.min(nv - 1, Math.floor(V)), fu = U - Math.floor(U), fv = V - j
  const i1 = (i + 1) % nu, a = G[j * nu + i], b = G[j * nu + i1], c = G[(j + 1) * nu + i1], d = G[(j + 1) * nu + i]
  if (fu >= fv) return [0, 1, 2].map(k => a[k] + (b[k] - a[k]) * fu + (c[k] - b[k]) * fv)
  return [0, 1, 2].map(k => a[k] + (d[k] - a[k]) * fv + (c[k] - d[k]) * fu)
}

/** The same path through n + 1 evenly spaced points. */
export function even(pts, n = pts.length - 1) {
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + dist(pts[i], pts[i - 1]))
  const out = []
  for (let i = 0, j = 0; i <= n; i++) {
    const d = L.at(-1) * i / n; while (j < pts.length - 2 && L[j + 1] < d) j++
    out.push(lerp(pts[j], pts[j + 1], clamp((d - L[j]) / (L[j + 1] - L[j] || 1))))
  }
  return out
}
export const pathLength = pts => pts.reduce((s, p, i) => s + (i ? dist(p, pts[i - 1]) : 0), 0)

/**
 * A stem along pts: every ring swells about its own point of the path and sways by its place in the plant (bind f0 .. f1).
 * r0 may be a function of t. run(t) is where the light's travelling waves stand (0..1), so pulses can run out from a heart.
 */
export function stalk(ctx, m, pts, r0, r1, o = {}) {
  const { f0 = 0, f1 = 0.3, ph = 0, dark = 1, ribs = 0, deep = 0.12, stripe = 0, glow = 0.15, base = 0, ridge = 0, flare = 0.5, sides = 10, cap = 'round', tone = [0.06, 0.7], flat = 1, run, ground = true, soft = 0.35, gloss = 0.5, ink, dots = 0, close = true, rootAt } = o
  const { pal, lit } = ctx, P = even(pts, Math.max(6, pts.length - 1)), fs = frames(P), N = P.length - 1, t0 = m.solid.length, least = ctx.height * 0.001
  const R = typeof r0 === 'function' ? r0 : t => mix(r0, r1, t ** 0.85), sd = 27 / ctx.height
  m.at()
  tube(m, fs, {
    keepRoot: true, sides: ctx.sides(sides), cap, flat,
    radius: t => Math.max(least, R(t) * (1 + flare * Math.exp(-t * 14))),
    section: ribs ? a => 1 - deep * Math.abs(Math.cos(a * ribs * 0.5)) ** 2 : undefined,
    paint: (t, a, p, n) => {
      const c = ink ? ink(t, p) : pal.stemAt(clamp(mix(tone[0], tone[1], t))).map(x => x * dark)
      let gl = smooth(0.6, 1, t) * glow + base
      if (ridge) gl += ridge * Math.max(0, n[1]) ** 4
      if (stripe && ribs) gl += stripe * Math.abs(Math.sin(a * ribs * 0.5)) ** 10 * smooth(0.05, 0.4, t)
      if (dots) gl += dots * smooth(0.3, 0.1, cells(p[0] * sd, p[1] * sd, p[2] * sd)[0])
      const rp = rootAt ? rootAt(t, p) : P[Math.min(N, Math.round(t * N))]
      m.root(rp, UP, false).bind(mix(f0, f1, t), ph).flex(0, run ? clamp(run(t)) : t, ph).skin(soft, gloss).ink(ctx.mark(c, p, t), ground ? ctx.ground(p) : 0.9).glow(pal.glow, clamp(gl) * lit)
    },
  })
  if (close) seal(m, t0)
  return P
}

/** A closed fleshy cushion or holdfast where threads meet or a stalk stands. It is ground-stem tissue, so it never beats. */
export function knot(ctx, m, p, r, h = 0.8, { tone = 0.25, glow = 0, up = UP, sides = 10, bind = [0, 0], sink = 0.05, dark = 1, run = 0, ribs = 0, ribDepth = 0.14, rootAt } = {}) {
  const { pal } = ctx, base = mad(p, up, -r * sink)
  m.at().root(p, up, false); m.held = true
  turned(m, base, up, r, [[0, 0], [1, 0], [0.96, h * 0.3 + sink * 0.5], [0.76, h * 0.64 + sink * 0.5], [0.42, h * 0.9 + sink * 0.5], [0, h + sink]], {
    sides: ctx.sides(sides),
    section: ribs ? (a, v) => 1 + ribDepth * (1 - v * 0.85) * Math.cos(a * ribs) : undefined,
    paint: v => {
      if (rootAt) rootAt(v)
      m.bind(bind[0], bind[1]).flex(0, run, bind[1]).skin(0.42, 0.55).ink(pal.stemAt(clamp(tone + v * 0.35)).map(x => x * dark), 0.55 + 0.45 * v).glow(pal.glow, glow * v * ctx.lit)
    },
  })
  m.held = false
}

/** A small rosette as a layered star-shaped cup of n leaf tips round a lit eye; optional closed root peg anchors it into a mat. */
export function rosette(ctx, m, f, R, { n = 6, layers = 2, rise = 0.5, tone = 0, phase = 0, sway = 0.12, eye = 0.5, sharp = 0.6, hold = false, peg = false, rootAt } = {}) {
  const { pal } = ctx, A = R * sway
  if (!hold) m.at().root(f.o, f.y)
  const held = m.held; m.held = true
  if (peg) {
    // Closed root-peg and glowing central bud anchoring every rosette layer into the mat without plunging underground.
    const sz = R * 0.22, depth = f.y[1] > 0.15 ? Math.min(R * 0.32, Math.max(R * 0.08, f.o[1] / f.y[1])) : R * 0.24, d = depth / sz
    turned(m, f.o, f.y, sz, [[0, -d], [0.58, -d * 0.45], [0.85, 0.08], [0.68, 0.6], [0, 1.05]], {
      sides: 5, paint: v => {
        if (rootAt) rootAt(f.o, 0)
        m.flex(0, 0, phase).skin(0.65, 0.55).ink(v > 0.62 ? pal.nubAt(0.45 + v * 0.45) : pal.stemAt(0.24), 0.55 + 0.45 * v).glow(pal.glow2, v > 0.64 ? eye * 0.92 * ctx.lit : 0)
      },
    })
  }
  const nu = n * (layers > 1 ? 3 : 2), nv = layers > 2 ? 4 : layers > 1 ? 3 : 2
  for (let l = 0; l < layers; l++) {
    const s = 1 - l * (layers > 2 ? 0.27 : 0.38), turn = l * Math.PI / n, h = R * rise * (0.5 + l * 0.48)
    surface(m, nu, nv, (u, v) => {
      const a = u * TAU + turn, lobe = Math.abs(Math.cos(a * n / 2)) ** 0.72, r = R * s * v * (1 - sharp * 0.48 + sharp * 0.48 * lobe)
      return W(f, [Math.cos(a) * r, h * v ** 1.38 * (0.52 + 0.48 * lobe) + R * 0.016 * l, Math.sin(a) * r])
    }, {
      loop: true, thin: true, flip: true, paint: (u, v, p) => {
        if (rootAt) rootAt(p, v)
        m.flex(A, v, phase).skin(0.74, 0.52).ink(pal.leafAt(clamp(0.14 + tone + v * 0.48 + l * 0.14)), 0.52 + 0.48 * v).glow(pal.glow2, clamp((1 - smooth(0, 0.38, v)) * eye + smooth(0.74, 1, v) * eye * 0.42) * ctx.lit)
      },
    })
  }
  m.held = held
}

/**
 * A soft tapering arm from p along d that curls about `bend` and ends in a lit knob. Sealed so no open rings show.
 * hold: keep the pivot/stem-flag already set on the mesh, then amp and al carry on the swing of what it grows from.
 */
export function tentacle(ctx, m, p, d, L, w, o = {}) {
  const { phase = 0, curl = 0.6, bend, goal, pull = 0, sway = 0.3, amp, al = [0, 1], knob = 1.6, tone = 0, glow = 0.6, sides = 6, seg = 12, hold = false, ink, taper = 0.25, wob = 0 } = o
  const { pal } = ctx, N = ctx.k(seg, 4), pts = [p], A = amp ?? L * sway, col = ink ?? pal.threadAt
  const ax = bend && Math.hypot(bend[0], bend[1], bend[2]) > 1e-4 ? norm(bend) : perp(d)
  let e = norm(d), q = p
  for (let i = 1; i <= N; i++) { const t = i / N; e = rotate(e, ax, curl * 2.4 / N * (0.3 + t * 1.4)); if (wob) e = rotate(e, perp(e), Math.sin(t * 9 + phase * 20) * wob / N); if (goal) e = norm(lerp(e, goal, pull / N)); q = mad(q, e, L / N); pts.push(q) }
  if (!hold) m.at().root(p, d)
  const held = m.held, at = t => mix(al[0], al[1], t), t0 = m.solid.length; m.held = true
  tube(m, pts, { sides: ctx.sides(sides), cap: knob ? 'none' : 'round', radius: t => w * (taper + (1 - taper) * (1 - t) ** 0.8), paint: t => m.flex(A, at(t), phase).skin(0.7, 0.6).ink(col(clamp(tone + t * 0.8)), 0.55 + 0.45 * t).glow(pal.glow, smooth(0.55, 1, t) * glow * 0.45 * ctx.lit) })
  seal(m, t0)
  if (knob) turned(m, mad(pts[N], e, -w * taper), e, w * taper * knob, PROFILES.ball, { sides: ctx.sides(sides), paint: () => m.flex(A, al[1], phase).skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, glow * ctx.lit) })
  m.held = held
  return pts
}

// Leaf outlines: half-width at v (0 base .. 1 tip) in lengths, and how far base lobes sweep back past the stalk.
export const SHAPES = ['lance', 'heart', 'arrow', 'round', 'fan', 'lobed', 'sword', 'kidney', 'fiddle']
export const BACK = { heart: 0.22, arrow: 0.42, kidney: 0.3 }
function half(k, v, o) {
  const s = Math.sin(Math.PI * clamp(0.04 + v * 0.96))
  switch (k) {
    case 'heart': return 0.6 * Math.sin(Math.PI * clamp(0.14 + 0.86 * v)) ** 0.62 * (1 - v) ** 0.18
    case 'arrow': return 0.48 * (1 - v ** 1.6) * (0.55 + 0.45 * Math.sin(Math.PI * v * 0.8))
    case 'round': return 0.58 * Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 2)) + 0.02
    case 'fan': return 0.6 * clamp(v) ** 0.55 * (1 - 0.1 * v) + 0.015
    case 'lobed': return 0.55 * s ** 0.7 * (1 - (o.depth ?? 0.3) * Math.abs(Math.sin(v * Math.PI * (o.lobes ?? 3))) ** 2.5)
    case 'sword': return 0.15 * (1 - v ** 3) ** 0.8 + 0.008
    case 'kidney': return 0.72 * Math.sin(Math.PI * clamp(0.22 + 0.78 * v)) ** 0.5 * (1 - v) ** 0.15
    case 'fiddle': return 0.5 * s ** 0.75 * (1 - 0.45 * Math.exp(-(((v - 0.45) / 0.13) ** 2)))
    default: return 0.42 * s ** 0.8 * (1 - 0.3 * v)
  }
}
export const halfWidth = half

/**
 * A great leaf along +y of frame f, face towards +z, length L. o: { shape, wide, cup, curl, arch, tip, ruffle, frills, wave,
 * wrap, veins, slant, lit, tone, soft, depth, lobes, pleat, backScale }. Returns pos(x, v) in world space, x -1..1, v 0..1.
 */
export function blade(ctx, m, f, L, o, { phase = 0, sway = 0.1, amp, al = [0, 1], nu = 22, nv = 30, hold = false, rootAt } = {}) {
  const { pal } = ctx, k = o.shape, back = (BACK[k] ?? 0) * (o.backScale ?? 1), wide = o.wide ?? 1, A = amp ?? L * sway, curl = o.curl ?? 0
  const nvx = o.veins ?? 7, sl = o.slant ?? 0.8, vl = o.lit ?? 0.7, pleat = o.pleat ?? 0.008
  const nuA = ctx.k(nu, 4), nvA = ctx.k(nv, 6), fr = o.frills ?? 5
  // Fade high-frequency edge ruffles smoothly when mesh rows are sparse so margins never alias into jagged teeth.
  const rf = (o.ruffle ?? 0) * smooth(4, 9, nvA / Math.max(1, fr))
  const pos = (x, v) => {
    const ax = Math.abs(x), hw = half(k, v, o) * wide, edge = smooth(0.5, 1, ax) ** 2
    let X = x * hw * (1 - 0.3 * Math.abs(curl) * edge), Y = v - back * ax ** 1.3 * (1 - v) ** 3
    if (k === 'fan') Y = v * (1 - 0.1 * x * x + 0.05 * Math.sin(ax * (o.lobes ?? 4) * Math.PI) * v ** 4)
    const veinRelief = pleat ? pleat * Math.sin((v * nvx - ax * sl) * TAU) * (1 - 0.55 * ax) * smooth(0.04, 0.22, v) * smooth(1, 0.82, ax) : 0
    let Z = (o.cup ?? 0) * ax * ax * hw + curl * edge * hw * 0.7 - (o.arch ?? 0) * v * v * 0.5 + (o.tip ?? 0) * smooth(0.7, 1, v) ** 2 * 0.3
      + rf * ax ** 3 * Math.sin(v * fr * TAU + (x > 0 ? 0 : 1.9)) * hw * 0.35 + (o.wave ?? 0) * Math.sin(v * TAU) * 0.05 + veinRelief
    if (o.wrap) { const a = clamp(X * o.wrap, -2.75, 2.75); Z += (1 - Math.cos(a)) / o.wrap; X = Math.sin(a) / o.wrap }
    return W(f, [X * L, Y * L, Z * L])
  }
  if (!hold) m.at().root(f.o, f.y)
  const held = m.held; m.held = true
  surface(m, nuA, nvA, (u, v) => pos((u - 0.5) * 2, v), {
    thin: true, paint: (u, v, p) => {
      const ax = Math.abs(u - 0.5) * 2, mid = 1 - smooth(0, 0.05, ax), rib = Math.abs(Math.sin((v * nvx - ax * sl) * Math.PI)) ** 22 * (1 - 0.7 * ax) * smooth(0.02, 0.12, v), edge = smooth(0.9, 1, ax)
      if (rootAt) rootAt(p, u, v)
      m.flex(A * (1 + 0.25 * ax * v), mix(al[0], al[1], v), phase).skin(o.soft ?? 0.7, 0.55, o.pearl ?? 0).ink(ctx.mark(pal.leafAt(clamp(0.12 + (o.tone ?? 0) + v * 0.45 + ax * 0.22)), p, v), 0.55 + 0.45 * Math.min(1, v * 3)).glow(pal.glow, clamp(mid * 0.8 + rib * 0.65 + edge * 0.32) * vl * ctx.lit)
    },
  })
  m.held = held
  return pos
}

/** A raised, lit midrib along a blade from blade(), sealed at its base and riding with the blade. */
export function midrib(ctx, m, pos, w, { amp = 0, al = [0, 1], phase = 0, glow = 0.7, n = 16, to = 0.9, rootAt } = {}) {
  const pts = []; for (let i = 0; i <= n; i++) pts.push(pos(0, to * i / n))
  const held = m.held, t0 = m.solid.length; m.held = true
  tube(m, pts, { sides: ctx.sides(6), cap: 'point', radius: t => w * (1 - t * 0.8), paint: (t, a, p) => { if (rootAt) rootAt(p, 0.5, to * t); m.flex(amp, mix(al[0], al[1], to * t), phase).skin(0.6, 0.6).ink(ctx.pal.leafAt(0.25 + t * 0.4)).glow(ctx.pal.glow, glow * (0.5 + 0.5 * t) * ctx.lit) } })
  seal(m, t0)
  m.held = held
}

/**
 * A leaf on its own sealed petiole: the stalk follows pts, the blade starts slightly embedded on its end with face towards `face`.
 * hold: preserve the caller's root/part/bind (for crowns or plantlets moving as one body).
 */
export function leafUnit(ctx, m, pts, L, o, { face = UP, phase = 0, sway = 0.12, w, nu = 18, nv = 24, rib = false, turn = null, hold = false, rootAt } = {}) {
  const { pal } = ctx, Lp = pathLength(pts), T = Lp + L, A = T * sway, n = pts.length - 1, r = w ?? L * 0.025
  if (!hold) m.at().root(pts[0], norm(sub(pts[Math.min(1, n)], pts[0])))
  const held = m.held, t0 = m.solid.length; m.held = true
  tube(m, pts, { sides: ctx.sides(6), cap: 'round', radius: t => r * (1.25 - 0.45 * t) * (1 + 0.5 * Math.exp(-t * 12)), paint: (t, a, p) => { if (rootAt) rootAt(p, 0.5, t * Lp / T); m.flex(A, t * Lp / T, phase).skin(0.5, 0.5).ink(pal.stemAt(clamp(0.3 + t * 0.45))).glow(pal.glow, smooth(0.7, 1, t) * 0.25 * ctx.lit) } })
  seal(m, t0)
  const y = norm(turn ?? sub(pts[n], pts[n - 1])), f = faceFrame(mad(pts[n], y, -r * 0.7), y, face)
  const pos = blade(ctx, m, f, L, o, { phase, amp: A, al: [Lp / T, 1], hold: true, nu, nv, rootAt })
  if (rib) midrib(ctx, m, pos, r * 0.9, { amp: A, al: [Lp / T, 1], phase, rootAt })
  m.held = held
  return pos
}

/** A round leaf held up from its middle (peltate), frame f at the stalk top, face +y, radius R. Returns pos(angle, v). */
export function shield(ctx, m, f, R, o, { phase = 0, sway = 0.08, amp, al = [0, 1], hold = false } = {}) {
  const { pal } = ctx, A = amp ?? R * sway, nr = o.veins ?? 11, pleat = o.pleat ?? 0.011
  const pos = (a, v) => {
    const w = 1 + 0.07 * Math.sin(a * 3 + 1) + (o.lobes ? 0.12 * Math.cos(a * o.lobes) : 0), r = v * R * w, e = smooth(0.55, 1, v)
    const vein = pleat * Math.cos(a * nr) * v * (1 - 0.35 * v)
    return W(f, [Math.cos(a) * r, R * (-(o.arch ?? 0.3) * v * v * 0.6 + (o.cup ?? 0) * v * v * 0.5 + (o.curl ?? 0) * e * e * 0.35 + (o.ruffle ?? 0) * e * Math.sin(a * (o.frills ?? 9)) * 0.12 + vein), Math.sin(a) * r])
  }
  if (!hold) m.at().root(f.o, f.y)
  const held = m.held; m.held = true
  surface(m, ctx.k(72, 20), ctx.k(20, 6), (u, v) => pos(u * TAU, v), {
    loop: true, thin: true, flip: true, paint: (u, v, p) => {
      const a = u * TAU, ray = Math.abs(Math.sin(a * nr / 2)) ** 40, twig = Math.abs(Math.sin(a * nr)) ** 60 * smooth(0.45, 0.65, v), hub = 1 - smooth(0.04, 0.12, v), edge = smooth(0.95, 1, v)
      m.flex(A, mix(al[0], al[1], v), phase).skin(o.soft ?? 0.7, 0.55, o.pearl ?? 0).ink(ctx.mark(pal.leafAt(clamp(0.15 + (o.tone ?? 0) + v * 0.5)), p, v), 0.7 + 0.3 * v).glow(pal.glow, clamp((ray + twig * 0.7) * smooth(0.02, 0.1, v) + hub + edge * 0.3) * (o.lit ?? 0.7) * ctx.lit)
    },
  })
  m.held = held
  return pos
}

/**
 * A closed cap on a stalk: frame f at the stalk's end (y up the stalk), radius R. Top and gills form one watertight skin
 * closing cleanly to the stalk axis underneath, so no open ring shows and the cap never floats.
 */
export function cap(ctx, m, f, R, o = {}, { phase = 0, sway = 0.05, al = [0, 1], hold = false } = {}) {
  const { pal } = ctx, tall = o.tall ?? 0.45, thick = o.thick ?? 0.16, st = o.stem ?? 0.14, ng = o.gills ?? 28, A = R * sway, dark = o.dark ?? 1
  const top = s => tall * (1 - s ** 2.2) + (o.umbo ?? 0) * 0.35 * Math.exp(-s * s * 26) - (o.dip ?? 0) * 0.5 * Math.sin(Math.PI * Math.min(1, s * 1.15)) - (o.lip ?? 0) * 0.5 * smooth(0.65, 1, s) ** 2
  const low = s => top(s) - thick * smooth(1, 0.72, s), y0 = low(st), S = v => v <= 0.5 ? Math.max(0, v * 2) : Math.max(0, 1 - (v - 0.5) * 2)
  const flute = o.flute ?? 0, flutes = o.flutes ?? 10, nu = ctx.k(o.sides ?? 32, 14), nv = ctx.k(7, 3) * 2
  const pos = (a, v) => {
    const s = S(v), w = (o.wave ?? 0) * 0.14 * Math.sin(a * (o.waves ?? 5) + (o.twist ?? 0)) * s * s
    const fl = flute ? 1 + flute * s * s * Math.cos(a * flutes) : 1
    return W(f, [Math.cos(a) * s * R * fl, ((v <= 0.5 ? top(s) : low(s)) + w - y0) * R, Math.sin(a) * s * R * fl])
  }
  const G = new Array((nv + 1) * nu)
  for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) G[j * nu + i] = pos(i / nu * TAU, j / nv)
  if (!hold) m.at().root(f.o, f.y)
  const held = m.held; m.held = true
  surface(m, nu, nv, (u, v) => G[Math.round(v * nv) * nu + Math.round(u * nu) % nu], {
    loop: true, flip: true, paint: (u, v, p) => {
      const s = S(v), a = u * TAU, under = v > 0.5, gill = under ? Math.abs(Math.cos(a * ng / 2)) ** 6 * smooth(st, st + 0.2, s) : 0, rim = smooth(0.8, 1, s) * (o.rim ?? 0.35)
      const pleat = !under && flute ? Math.abs(Math.cos(a * flutes * 0.5)) ** 10 * smooth(0.25, 0.95, s) * 0.35 : 0
      const c = under ? pal.discAt(clamp(0.05 + s * 0.45)) : pal.backAt(clamp(0.22 + (o.tone ?? 0) + s * 0.62))
      m.flex(A, mix(al[0], al[1], smooth(st, 1, s)), phase).skin(o.soft ?? 0.55, 0.65, 0.12).ink(ctx.mark(c.map(x => x * dark), p, 0.8), under ? 0.55 + 0.4 * s : 0.8 + 0.2 * s).glow(under ? pal.glow2 : pal.glow, clamp(gill * 0.85 + rim + pleat + (under ? 0.1 : 0)) * (o.glow ?? 0.65) * ctx.lit)
    },
  })
  m.held = held
  return (a, v) => sampleGrid(G, nu, nv, a / TAU, v)
}

/**
 * A silky ruffled collar round a column: frame f on the column's axis, inner edge r0 inside the column, outer r1.
 * Stem tissue rooted on the column axis so it bends with the column and only its edge flutters.
 */
export function frill(ctx, m, f, r0, r1, { k = 9, amp = 0.25, droop = 0.2, rise = 0, tone = 0.4, phase = 0, sway = 0.15, glow = 0.5, bind = [0, 0], twist = 0, run = 0 } = {}) {
  const { pal } = ctx, w = r1 - r0, nu = ctx.k(Math.max(40, k * 12), 20), nv = ctx.k(8, 4)
  const ampA = amp * smooth(4, 9, nu / Math.max(1, k))
  m.at()
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, r = mix(r0, r1, v), y = (rise - droop * v) * w * v + ampA * w * v ** 1.5 * Math.sin(a * k + twist * v)
    return W(f, [Math.cos(a) * r, y, Math.sin(a) * r])
  }, {
    loop: true, thin: true, paint: (u, v) => {
      const a = u * TAU, rib = Math.abs(Math.cos(a * k)) ** 14 * smooth(0.15, 0.9, v)
      m.root(f.o, f.y, false).bind(bind[0], bind[1]).flex(w * sway, v, phase).skin(0.75, 0.6, 0.15).ink(pal.discAt(clamp(tone + v * 0.5 + rib * 0.12)), 0.55 + 0.45 * v).glow(pal.glow, clamp(smooth(0.82, 1, v) * glow + rib * glow * 0.45 + run) * ctx.lit)
    },
  })
}

/**
 * A smooth fleshy bracket lobe, flat and closed, from p along d with its face towards n: width w, length L, silky waved margin
 * and lit gills underneath. Tapers to a point at both ends so it is watertight with no open rings.
 */
export function lobe(ctx, m, p, d, n, L, w, o = {}) {
  const { thick = 0.18, waves = 3, amp = 0.22, up = 0.25, droop = 0.25, phase = 0, sway = 0.05, tone = 0, glow = 0.55, gills = 14, fan = 0, hold = false, nu = 26, nv = 16, rootAt, bind } = o
  const { pal } = ctx, y = norm(d), zn = sub(n, mul(y, dot(n, y))), z = Math.hypot(zn[0], zn[1], zn[2]) > 1e-4 ? norm(zn) : perp(y), x = cross(y, z), A = L * sway
  const nuA = ctx.k(nu, 10), nvA = ctx.k(nv, 6), ampA = amp * smooth(4, 10, nuA / Math.max(1, waves * 2))
  const pos = (a, v) => {
    const spread = fan ? (0.18 + 0.82 * v ** 0.72) * (1 + fan * 0.35 * v) : (0.28 + 0.72 * v)
    const hw = w * Math.sin(Math.PI * clamp(v)) ** (fan ? 0.46 : 0.58) * spread, c = Math.cos(a), s = Math.sin(a)
    // Smooth low-frequency margin undulation along the bracket rim, never aliasing at the thin edge.
    const lift = (up * v - droop * v * v) * L + ampA * w * Math.sin(c * waves * 1.55 + v * 2.2) * v * v, th = s * hw * thick * (1 - 0.58 * v)
    return [p[0] + y[0] * v * L + x[0] * c * hw + z[0] * (lift + th), p[1] + y[1] * v * L + x[1] * c * hw + z[1] * (lift + th), p[2] + y[2] * v * L + x[2] * c * hw + z[2] * (lift + th)]
  }
  if (!hold) m.at().root(p, y)
  const held = m.held; m.held = true
  surface(m, nuA, nvA, (u, v) => pos(u * TAU, v), {
    loop: true, paint: (u, v, q) => {
      const a = u * TAU, s = Math.sin(a), under = smooth(0.12, -0.35, s), g = Math.abs(Math.sin(Math.cos(a) * gills * Math.PI * 0.5)) ** 10 * under * smooth(0.12, 0.38, v)
      const band = (1 - under) * (0.12 * Math.sin(v * 26) + 0.08 * Math.cos(v * 13))
      if (rootAt) rootAt(q, v)
      if (bind) m.bind(bind[0], bind[1])
      m.flex(A, smooth(0.2, 1, v), phase).skin(0.58, 0.46, 0.08).ink(ctx.mark(under > 0.5 ? pal.discAt(clamp(0.12 + v * 0.5)) : pal.backAt(clamp(0.18 + tone + v * 0.66 + band)), q, 0.7), 0.58 + 0.42 * v).glow(pal.glow2, clamp(g * 1.05 + smooth(0.84, 1, v) * 0.52) * glow * ctx.lit)
    },
  })
  m.held = held
  return pos
}

/**
 * A skin turned round the y axis of frame f through prof [[r, y], ...]. Written bottom up on the outside it faces out, and a
 * profile that rolls over a lip and runs back down inside makes a thick-walled cup. shape(a, v) -> [radius factor, lift].
 */
export function revolve(m, f, prof, nu, { shape, paint, glass = false, thin = false } = {}) {
  const n = prof.length - 1
  return surface(m, nu, n, (u, v) => { const a = u * TAU, j = Math.round(v * n), [r, y] = prof[j], s = shape ? shape(a, v, j) : null; return W(f, [Math.cos(a) * r * (s ? s[0] : 1), y + (s ? s[1] : 0), Math.sin(a) * r * (s ? s[0] : 1)]) }, { loop: true, glass, thin, paint: paint && ((u, v, p, nn) => paint(u * TAU, v, p, Math.round(v * n))) })
}

/**
 * Threads that grow towards scattered food and fuse where they meet: space colonisation on the ground plane.
 * inside(x, z) -> bool, origins [[x, z]]. Returns nodes [{ p: [x, z], up, kids, o, d }] (d: distance from its origin) and
 * joins [[tip, node]] where a growing tip has run into another thread.
 */
export function colonise(rng, { inside, box, origins, food = 250, extraFood = [], step, reach, kill, rounds = 125, most = 920, join }) {
  const F = extraFood.slice()
  for (let n = 0; F.length < food + extraFood.length && n < food * 40; n++) { const x = rng.range(box[0], box[2]), z = rng.range(box[1], box[3]); if (inside(x, z)) F.push([x, z]) }
  const N = origins.map((p, i) => ({ p, up: -1, kids: [], o: i, d: 0 }))
  for (let r = 0; r < rounds && F.length && N.length < most; r++) {
    const pull = new Map()
    for (let i = F.length - 1; i >= 0; i--) {
      const f = F[i]; let best = -1, bd = reach * reach
      for (let j = 0; j < N.length; j++) { const dx = N[j].p[0] - f[0], dz = N[j].p[1] - f[1], d = dx * dx + dz * dz; if (d < bd) { bd = d; best = j } }
      if (best < 0) continue
      if (bd < kill * kill) { F.splice(i, 1); continue }
      const s = pull.get(best) ?? [0, 0], l = Math.sqrt(bd) || 1; s[0] += (f[0] - N[best].p[0]) / l; s[1] += (f[1] - N[best].p[1]) / l; pull.set(best, s)
    }
    if (!pull.size) break
    let grew = 0
    for (const [j, s] of pull) {
      const a = N[j], l = Math.hypot(s[0], s[1]); if (l < 1e-6) continue
      const jit = rng.range(-0.35, 0.35), c = Math.cos(jit), sn = Math.sin(jit), dx = s[0] / l, dz = s[1] / l
      const p = [a.p[0] + (dx * c - dz * sn) * step, a.p[1] + (dx * sn + dz * c) * step]
      if (N.some(b => (b.p[0] - p[0]) ** 2 + (b.p[1] - p[1]) ** 2 < step * step * 0.25)) continue
      a.kids.push(N.length); N.push({ p, up: j, kids: [], o: a.o, d: a.d + step }); grew++
    }
    if (!grew) break
  }
  const joins = []
  for (let i = 0; i < N.length; i++) {
    const a = N[i]; if (a.kids.length || a.up < 0) continue
    const near = new Set([i]); for (let k = a.up, n = 0; k >= 0 && n < 9; k = N[k].up, n++) near.add(k)
    let best = -1, bd = join * join
    for (let j = 0; j < N.length; j++) { if (near.has(j) || near.has(N[j].up)) continue; const d = (N[j].p[0] - a.p[0]) ** 2 + (N[j].p[1] - a.p[1]) ** 2; if (d < bd) { bd = d; best = j } }
    if (best >= 0) joins.push([i, best])
  }
  for (let i = N.length - 1; i >= 0; i--) N[i].w = 1 + N[i].kids.reduce((s, k) => s + N[k].w, 0)
  return { nodes: N, joins }
}

/** Runs of a tree of nodes between forks: each starts at an origin or a fork and ends at the next fork or a tip. */
export function chains(N) {
  const out = []
  for (let s = 0; s < N.length; s++) {
    const a = N[s]; if (a.up >= 0 && a.kids.length < 2) continue
    for (const k0 of a.kids) { const c = [s]; let k = k0; for (;;) { c.push(k); if (N[k].kids.length !== 1) break; k = N[k].kids[0] } out.push(c) }
  }
  return out
}
