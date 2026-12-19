// Sporelamps: puffballs, earthstars, nest cups, and the slime that wanders between them. Light comes out of their pores and eggs.
import { add, clamp, cross, frame, GOLDEN, len, mad, mix, mul, norm, perp, smooth, steer, sub, TAU } from '../core/math.js'
import { PROFILES, spiral, surface, tube, turned } from '../core/shapes.js'
import { fbm, noise } from '../core/noise.js'
import { ramp, tune } from '../core/color.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { limbTube, STEMS } from './stems.js'
import { ORGANS } from './organs.js'
import { honey, lathe, out, path, res, shade, UP } from './rot.js'

export const lampColours = ctx => ctx.once('lamp-colours', rng => {
  const p = ctx.pal
  return {
    skin: rng.chance(0.5) ? ramp([tune(p.rim, -0.32, 0.7), tune(p.rim, -0.12, 0.8), tune(p.thread, -0.02, 0.9)]) : ramp([tune(p.top, -0.1, 0.8), tune(p.disc, -0.12, 0.9), tune(p.rim, -0.04, 0.9)]),
    flesh: ramp([tune(p.disc, -0.28, 1.15), tune(p.disc, -0.05, 1.1), tune(p.rim, 0, 1.1)]),
    dark: ramp([p.base, tune(p.stem, -0.08, 0.9), tune(p.top, -0.05, 0.9)]),
    slime: ramp([tune(p.disc, -0.12, 1.4), tune(p.disc, 0.02, 1.3), tune(p.rim, 0.02, 1.3)]),
  }
})
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

// ---------------------------------------------------------------- the globe

/**
 * A spore globe sitting on the frame origin, units of its radius: papery skin, a pleated beak on top whose pore is lit.
 * o: squash, pear, beak, pleats, coat ('spines' | 'warts' | 'cracked' | 'smooth')
 */
export function globe(ctx, m, f, R, o, { base = 0.22 } = {}) {
  const { rng, pal } = ctx, C = lampColours(ctx), lit = ctx.lit, sq = o.squash, seed = rng.range(0, 60), n = res(ctx, R, 18, 7), lat0 = Math.PI / 2 - 0.42, rows = []
  rows.push({ r: 0, y: -0.07, z: 0, v: 0 }, { r: base * 0.8, y: -0.06, z: 0, v: 0 }) // closed underneath: seen from below, and over a stalk's end
  for (let i = 0; i <= n; i++) { const b = -Math.PI / 2 + 0.25 + i / n * (lat0 + Math.PI / 2 - 0.25), c = Math.cos(b), s = Math.sin(b); rows.push({ r: c * (1 + o.pear * (0.3 - 0.5 * s)), y: sq * (1 + s) - (1 - Math.cos(0.25)) * sq, z: 0, v: i / n }) }
  const e = rows[rows.length - 1], tipY = e.y + o.beak
  for (let i = 1; i <= 5; i++) { const t = i / 5; rows.push({ r: mix(e.r, 0.07, t ** 0.8), y: mix(e.y, tipY, t), z: 1, v: t }) }
  rows.push({ r: 0.035, y: tipY - 0.03, z: 2, v: 1 }, { r: 0, y: tipY - 0.06, z: 2, v: 1 })
  m.at(f, R).flex(0)
  lathe(m, res(ctx, R, 44, 12), rows, {
    warp: (a, q) => { if (q.z === 1) return [q.r * (1 - 0.22 * Math.abs(Math.sin(a * o.pleats / 2)) * (1 - q.v * 0.5)), q.y]; if (q.z) return [q.r, q.y]; const p = [Math.cos(a) * q.r, q.y, Math.sin(a) * q.r], plate = o.coat === 'cracked' ? 0.03 * smooth(0.02, 0.12, honey(p[0] * 6 + seed, p[1] * 6, p[2] * 6)) : 0; return [q.r * (1 + 0.012 * fbm(Math.cos(a) * 3 + seed, q.y * 3, Math.sin(a) * 3, 2) + plate), q.y] },
    paint: (a, q, p) => {
      if (q.z === 2) return m.ink(C.dark(0.1), 0.3).skin(0.6, 0.6).glow(pal.glow, 1 * lit)
      if (q.z === 1) return m.ink(shade(C.dark(0.4 + 0.5 * q.v), 1 - 0.4 * Math.abs(Math.sin(a * o.pleats / 2))), 0.7).skin(0.4, 0.3).glow(pal.glow, smooth(0.6, 1, q.v) * 0.6 * lit)
      let c = C.skin(0.3 + 0.6 * q.v + 0.15 * fbm(p[0] * 4 + seed, p[1] * 4, p[2] * 4, 2)), ao = 0.55 + 0.45 * q.v
      if (o.coat === 'cracked') { const k = smooth(0.02, 0.1, honey(p[0] * 6 + seed, p[1] * 6, p[2] * 6)); c = mixc(shade(C.dark(0.3), 0.8), c, k); ao *= 0.6 + 0.4 * k }
      const ring = smooth(0.82, 1, q.v)
      m.ink(ctx.mark(mixc(c, C.dark(0.6), ring * 0.5), m.world(p), q.v), ao).skin(0.55, o.coat === 'smooth' ? 0.5 : 0.25).glow(pal.glow, ring * 0.12 * lit)
    },
  })
  if (o.coat === 'spines' || o.coat === 'warts') { // cone spines with small warts between, thinning towards the beak
    const N = ctx.count(Math.round((o.coat === 'spines' ? 260 : 380) * clamp(R / (ctx.height * 0.12), 0.3, 1.2) * (ctx.load ?? 1)))
    m.skin(0.45, 0.3)
    for (let i = 0; i < N; i++) {
      const v = rng.range(0.12, 0.92), b = -Math.PI / 2 + 0.25 + v * (lat0 + Math.PI / 2 - 0.25), a = i * GOLDEN, c = Math.cos(b), s = Math.sin(b), r = c * (1 + o.pear * (0.3 - 0.5 * s)), p = [Math.cos(a) * r, sq * (1 + s) - (1 - Math.cos(0.25)) * sq, Math.sin(a) * r], nn = norm([Math.cos(a) * c, s / sq, Math.sin(a) * c])
      const big = o.coat === 'spines' && i % 3 === 0, k = (big ? 0.06 : 0.028) * rng.range(0.7, 1.3) * (1.1 - v * 0.4)
      turned(m, mad(p, nn, -k * 0.3), nn, k, big ? [[0, -0.3], [1, 0], [0.55, 1.4], [0.2, 2.6], [0, 3.2]] : NUB, { sides: big ? 5 : 4, paint: t => m.ink(big ? C.skin(0.75 + 0.25 * t) : shade(C.skin(0.3 + 0.4 * t), 0.85), 0.5 + 0.5 * t).glow(pal.glow2, big ? t ** 4 * 0.4 * lit : 0) })
    }
  }
  m.at()
  return { top: tipY, base: rows[1].r }
}

// ---------------------------------------------------------------- the star

/** Rays of the split outer skin, round a globe. style: flat (lie out), arched (stand on their tips and lift it), cupped (curl up round it).
 *  On the ground the lowest point of every ray touches it; on a stalk (stalk: true) the star sits on the stalk's end and the rays hang round it, beating. */
export function star(ctx, m, f, R, o, { stalk = false } = {}) {
  const { rng, pal } = ctx, C = lampColours(ctx), lit = ctx.lit, n = o.rays, seed = rng.range(0, 50), L = o.rayLength, st = o.style
  const theta = st === 'flat' ? s => -0.18 + 1.9 * s ** 4 : st === 'arched' ? s => 0.55 - 2.5 * s ** 1.15 : s => 0.35 + 1.05 * s ** 1.6
  // Walk one ray's mid-line to learn where its tip lands: an arched star stands on it.
  const walk = (k) => { const pts = []; let x = 0.42, y = 0; for (let i = 0; i <= k; i++) { pts.push([x, y]); const t = theta((i + 0.5) / k); x += Math.cos(t) * L / k; y += Math.sin(t) * L / k } return pts }
  const N = res(ctx, R, 16, 7), mid = walk(N), K = 3, lift = stalk ? 0.06 : Math.max(0.06, -Math.min(...mid.map(q => q[1])) - 0.01)
  m.at(f, R).skin(0.45, 0.35).flex(0)
  for (let i = 0; i < n; i++) {
    const a = (i + rng.range(-0.15, 0.15)) / n * TAU, ca = Math.cos(a), sa = Math.sin(a), side = [-sa, 0, ca], len_ = rng.range(0.85, 1.12), w0 = TAU * 0.42 / n * 0.62
    // Each ray springs from a point under the middle of the globe, so the rays meet there closed and the star is one skin.
    // Only its reach varies, not its drop, so every tip still lands.
    const inner = Array.from({ length: K }, (_, j) => [ca * 0.42 * j / K, lift - 0.03 * (1 - j / K), sa * 0.42 * j / K])
    const pts = [...inner, ...mid.map(([x, y]) => [ca * (0.42 + (x - 0.42) * len_), lift + y, sa * (0.42 + (x - 0.42) * len_)])], M = pts.length - 1
    const fs = pts.map((p, j) => { const y = norm(sub(pts[Math.min(M, j + 1)], pts[Math.max(0, j - 1)])); return { o: p, x: side, y, z: cross(side, y), t: j / M } })
    const out_ = t => (t * M - K) / N
    tube(m, fs, {
      sides: ctx.sides(10), flat: 0.24, cap: 'point', radius: t => { const s = out_(t); return s < 0 ? w0 * Math.sqrt(Math.max(0, t * M / K)) : w0 * (1 - s) ** 0.75 * (1 + 0.25 * Math.sin(Math.PI * s)) },
      paint: (t0, ang, p) => {
        if (!stalk) m.root(pts[Math.round(t0 * M)], [0, 1, 0], false) // on the soil the rays are grown as stems: the globe puffs, the star holds still
        const t = Math.max(0, out_(t0)), up = Math.sin(ang), crack = smooth(0.02, 0.1, honey(t * 16 + seed + i * 3, Math.cos(ang) * 3.5, i * 1.7)), inner = smooth(-0.1, 0.4, up)
        m.ink(mixc(C.skin(0.2 + 0.35 * t), shade(C.flesh(0.15 + 0.65 * t), 0.35 + 0.65 * crack), inner), 0.5 + 0.5 * t).glow(pal.glow, inner * (1 - crack) * o.crackGlow * lit)
      },
    })
  }
  m.at()
  return lift
}

// ---------------------------------------------------------------- the nest cup

/** A fluted chalice, shaggy outside and grooved within, holding lit eggs on cords. Young cups keep a lid. */
export function nestCup(ctx, m, f, R, o, { young = false } = {}) {
  const { rng, pal } = ctx, C = lampColours(ctx), lit = ctx.lit, seed = rng.range(0, 40), n = res(ctx, R, 12, 6), h = o.cupDepth, lipR = 0.62, rows = []
  rows.push({ r: 0, y: -0.01, z: 0, v: 0 }) // closed underneath and at the bottom of the bowl
  for (let i = 0; i <= n; i++) { const t = i / n; rows.push({ r: mix(0.12, lipR, t ** 1.6) + 0.06 * Math.sin(t * Math.PI), y: h * t, z: 0, v: t }) }
  for (let i = 1; i < 4; i++) { const b = -Math.PI / 2 + i / 4 * Math.PI; rows.push({ r: lipR + 0.035 + Math.cos(b) * 0.035, y: h + Math.sin(b) * 0.035 + 0.035, z: 1, v: 1 }) }
  for (let i = n; i >= 0; i--) { const t = i / n; rows.push({ r: mix(0.04, lipR - 0.05, t ** 1.5) + 0.05 * Math.sin(t * Math.PI), y: 0.12 + (h - 0.12) * t, z: 2, v: t }) }
  rows.push({ r: 0, y: 0.11, z: 2, v: 0 })
  m.at(f, R).flex(0)
  lathe(m, res(ctx, R, 40, 12), rows, {
    warp: (a, q) => [q.r * (1 + (q.z === 2 ? -0.05 : 0.03) * Math.abs(Math.sin(a * o.grooves / 2)) * q.v + 0.04 * q.v ** 2 * Math.sin(a * 5 + seed)), q.y],
    paint: (a, q, p) => {
      if (q.z === 2) { const g = Math.abs(Math.sin(a * o.grooves / 2)); m.ink(shade(C.flesh(0.15 + 0.6 * q.v), 0.65 + 0.35 * g), 0.4 + 0.5 * q.v).skin(0.4, 0.75).glow(pal.glow, (1 - q.v) * 0.25 * lit) }
      else m.ink(ctx.mark(C.dark(0.3 + 0.6 * q.v + 0.2 * fbm(p[0] * 6 + seed, p[1] * 6, p[2] * 6, 2)), m.world(p), q.v), 0.55 + 0.45 * q.v).skin(0.3, 0.2).glow()
    },
  })
  // Shaggy hairs outside.
  const hairs = ctx.count(Math.round(90 * clamp(R / (ctx.height * 0.08), 0.3, 1) * (ctx.load ?? 1)))
  for (let i = 0; i < hairs; i++) { const t = rng.range(0.15, 0.95), a = i * GOLDEN, r = mix(0.12, lipR, t ** 1.6) + 0.06 * Math.sin(t * Math.PI), p = [Math.cos(a) * r, h * t, Math.sin(a) * r], d = norm([Math.cos(a), 0.6, Math.sin(a)]), k = 0.012; turned(m, mad(p, d, -k * 1.5), d, k, [[0, -0.5], [1, 0], [0.6, 3], [0, 7]], { sides: 3, paint: v => m.ink(C.dark(0.5 + 0.4 * v), 0.6 + 0.4 * v).glow() }) }
  if (young) { m.skin(0.7, 0.3); lathe(m, 20, [{ r: lipR + 0.02, y: h + 0.03 }, { r: lipR * 0.6, y: h - 0.02 }, { r: 0, y: h - 0.03 }].reverse(), { thin: true, paint: (a, q) => m.ink(C.skin(0.8), 0.8).glow(pal.glow, 0.15 * lit) }) }
  else { // eggs: lens-shaped, lit from inside, each on a cord to the wall
    const k = o.eggs
    for (let i = 0; i < k; i++) {
      const a = i / k * TAU + rng.range(-0.3, 0.3), q = i === 0 ? 0 : rng.range(0.12, 0.26), p = [Math.cos(a) * q, 0.2 + i * 0.035, Math.sin(a) * q], tilt = norm([Math.cos(a) * 0.4 * (q > 0 ? 1 : 0), 1, Math.sin(a) * 0.4 * (q > 0 ? 1 : 0)])
      m.skin(0.55, 0.85)
      turned(m, p, tilt, 0.13, [[0, -0.18], [0.75, -0.12], [1, 0], [0.75, 0.12], [0, 0.18]], { sides: 12, paint: v => m.ink(C.dark(0.2 + 0.5 * Math.sin(v * Math.PI)), 0.8).glow(pal.glow2, 0.55 * lit) })
      const wall = [Math.cos(a + 0.5) * (lipR - 0.12) * 0.6, h * 0.45, Math.sin(a + 0.5) * (lipR - 0.12) * 0.6]
      tube(m, [p, [mix(p[0], wall[0], 0.5), mix(p[1], wall[1], 0.5) - 0.04, mix(p[2], wall[2], 0.5)], wall], { sides: 3, cap: 'none', radius: () => 0.007, paint: () => m.ink(C.skin(0.7), 0.6).glow() })
    }
  }
  m.at()
}

// ---------------------------------------------------------------- slime

/** A point along a polyline by its share of the length, 0..1. */
const along = pts => { const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + len(sub(pts[i], pts[i - 1]))); const T = L[L.length - 1] || 1; return t => { const d = clamp(t, 0, 1) * T; let i = 1; while (i < pts.length - 1 && L[i] < d) i++; const u = clamp((d - L[i - 1]) / ((L[i] - L[i - 1]) || 1), 0, 1); return [mix(pts[i - 1][0], pts[i][0], u), mix(pts[i - 1][1], pts[i][1], u), mix(pts[i - 1][2], pts[i][2], u)] } }
// A slime's forest is grown as stems and sways by height alone, one law for every stalk, head, strand and drop: whatever
// touches moves together, and nothing stretches when the plant beats.
const drift = (ctx, m, p) => { const u = clamp(p[1] / ctx.height, 0, 1); return m.bind(0.85 * u, 0).flex(ctx.height * 0.08, u, 0) }
const forest = ctx => ctx.genome.form === 'slimeweb'

/** Sporangia of a slime: a dark hair-fine stalk and a head (ball, column, drop). Frame at the foot. On another plant's stem it is one part swinging from its foot. */
export function sporangium(ctx, m, f, h, kind, lean) {
  const { rng, pal } = ctx, C = lampColours(ctx), lit = ctx.lit, top = mad(mad(f.o, f.y, h), lean, h * 0.15), ph = rng.next(), field = forest(ctx)
  const stalk = kind === 'column' ? 0.35 : 0.7, s = mad(mad(f.o, f.y, h * stalk), lean, h * 0.15 * stalk)
  const hold = (c, t, p = c) => field ? drift(ctx, m.root(c, UP, false), p) : m.anchor(f.o, f.y).flex(h * 0.12, t, ph)
  m.skin(0.4, 0.6)
  const P = [f.o, mad(mad(f.o, f.y, h * stalk * 0.5), lean, h * 0.03), s], Ps = along(P)
  tube(m, P, { sides: 4, cap: 'none', keepRoot: true, radius: t => h * 0.018 * (1.4 - t * 0.6), paint: (t, a, p) => { hold(Ps(t), t * stalk, p); m.ink(C.dark(0.1 + 0.3 * t), 0.5 + 0.5 * t).glow() } })
  const d = norm(sub(top, s))
  if (kind === 'column') { // starts inside the stalk's end and grows out of it, so no open ring shows from below
    const Q = [mad(s, d, -h * 0.03), mad(s, d, h * (1 - stalk) * 0.5), mad(s, d, h * (1 - stalk))], Qs = along(Q)
    tube(m, Q, { sides: ctx.sides(7), cap: 'point', keepRoot: true, radius: t => h * 0.026 * mix(0.45, 1, smooth(0, 0.12, t)) * (1 - 0.7 * t ** 2.5) * (1 + 0.3 * Math.sin(Math.PI * t)), section: (a, t) => 1 + 0.28 * noise(Math.cos(a) * 6 + ph * 9, t * 40, Math.sin(a) * 6), paint: (t, a, p) => { hold(Qs(t), stalk + t * (1 - stalk), p); m.skin(0.55, 0.1).ink(shade(C.flesh(0.1 + 0.45 * t), 0.45 + 0.4 * smooth(0.02, 0.12, honey(p[0] / h * 60, p[1] / h * 60, p[2] / h * 60))), 0.55 + 0.45 * t).glow(pal.glow, t > 0.85 ? 0.3 * lit : 0) } })
  } else {
    const k = h * (kind === 'drop' ? 0.055 : 0.07), b = mad(s, d, -h * 0.02), prof = kind === 'drop' ? [[0, -0.1], ...PROFILES.drop] : PROFILES.ball
    turned(m, b, d, k, prof, { sides: ctx.sides(9), paint: v => { hold(mad(b, d, prof[Math.round(v * (prof.length - 1))][1] * k), 1); m.skin(0.4, 0.85, kind === 'ball' ? 0.6 : 0).ink(kind === 'drop' ? C.skin(0.5 + 0.5 * v) : C.slime(0.3 + 0.6 * v), 0.6 + 0.4 * v).glow(pal.glow2, v ** 2 * 0.3 * lit) } })
  }
  m.flex(0)
}

/** The wandering body: thick glossy veins from a few sources, forking and thinning to a fan of fingers at the front. Returns points along it.
 *  Grown as stems lying on the ground, so it swells but never stretches under what stands on it. */
export function plasmodium(ctx, m, centre, reach, width) {
  const { rng, pal } = ctx, C = lampColours(ctx), lit = ctx.lit, pts = []
  m.at().skin(0.55, 0.92).bind(0, 0).flex(0)
  const vein = (p, a, L, w, depth) => {
    const n = ctx.k(9, 4), path = []; let q = p
    for (let i = 0; i <= n; i++) { path.push([q[0], w * 0.38, q[2]]); a += rng.range(-0.3, 0.3); q = [q[0] + Math.cos(a) * L / n, 0, q[2] + Math.sin(a) * L / n] }
    const at = along(path)
    tube(m, path, { sides: ctx.sides(5), flat: 0.5, cap: 'round', keepRoot: true, radius: t => w * (1 - 0.55 * t) * (1 + 0.15 * Math.sin(t * 17 + depth)), paint: t => m.root(at(t), UP, false).ink(C.slime(0.2 + 0.25 * depth + 0.3 * t), 0.6 + 0.3 * t).glow(pal.glow, (0.12 + 0.2 * t) * lit) })
    pts.push(...path.slice(2).map(q => ({ p: q, w, depth })))
    if (depth < 4) for (let b = 0, k = depth < 2 ? 2 : rng.int(2, 3); b < k; b++) vein(path[Math.round(n * (b ? rng.range(0.55, 1) : 1))], a + (b - (k - 1) / 2) * rng.range(0.45, 0.85), L * rng.range(0.55, 0.78), w * 0.68, depth + 1)
  }
  for (let i = 0, k = rng.int(2, 4); i < k; i++) vein(centre, i / k * TAU + rng.range(-0.4, 0.4), reach * rng.range(0.32, 0.45), width, 0)
  // A low mound where the veins leave the source covers their open roots.
  const mound = [[0, -0.5], [1, -0.3], [1.15, 0.15], [0.8, 0.55], [0, 0.7]]
  turned(m, [centre[0], 0, centre[2]], UP, width * 1.25, mound, { sides: ctx.sides(10), paint: v => m.root([centre[0], mound[Math.round(v * 4)][1] * width * 1.25, centre[2]], UP, false).ink(C.slime(0.15 + 0.2 * v), 0.6 + 0.3 * v).glow(pal.glow, 0.12 * lit) })
  return pts
}

/** Slime let down between two points, sagging, with lit drops gathering where it hangs lowest. */
export function strand(ctx, m, a, b, w, drops) {
  const { rng, pal } = ctx, C = lampColours(ctx), lit = ctx.lit, n = 8, sag = len(sub(a, b)) * rng.range(0.15, 0.32), pts = [], ph = rng.next(), field = forest(ctx)
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push(add(add(a, mul(sub(b, a), t)), [0, -sag * 4 * t * (1 - t), 0])) }
  const at = along(pts), hold = (t, p) => field ? drift(ctx, m.root(at(t), UP, false), p) : m.flex(sag * 0.5, Math.sin(t * Math.PI), ph)
  m.skin(0.6, 0.9)
  tube(m, pts, { sides: 4, cap: 'none', keepRoot: field, radius: t => w * (1 + 0.6 * Math.abs(t - 0.5)), paint: (t, x, p) => { hold(t, p); m.ink(C.slime(0.5), 0.8).glow(pal.glow, 0.25 * lit) } })
  for (let i = 0; i < drops; i++) { // drops hang from their necks as parts, riding the strand
    const t = rng.range(0.3, 0.7), p = pts[Math.round(t * n)], L = w * rng.range(4, 9)
    field ? drift(ctx, m, p) : m.flex(sag * 0.5, Math.sin(t * Math.PI), ph)
    turned(m, mad(p, UP, w * 0.5), [0, -1, 0], L / 3.7, HANG, { sides: 6, paint: v => m.ink(C.slime(0.6 + 0.4 * v), 0.8).glow(pal.glow2, v * 0.8 * lit) })
  }
  m.flex(0)
}

const NUB = [[0, -0.3], ...PROFILES.nub]
const HANG = [[0.15, 0], [0.2, 0.8], [0.55, 1.8], [0.9, 2.6], [0.8, 3.2], [0.4, 3.6], [0, 3.7]]

// ---------------------------------------------------------------- registry

export const lampOptions = (rng, g = {}) => ({
  squash: rng.range(0.78, 1.05), pear: rng.chance(0.4) ? rng.range(0.1, 0.3) : 0, beak: rng.range(0.12, 0.35), pleats: rng.int(10, 22), coat: rng.weighted({ spines: 3, warts: 2, cracked: 2, smooth: 0.4 }),
  rays: rng.int(5, 11), rayLength: rng.range(0.9, 1.4), style: rng.weighted({ flat: 2, arched: 2.5, cupped: 1.5 }), crackGlow: rng.chance(0.55) ? rng.range(0.25, 0.6) : 0,
  cupDepth: rng.range(0.8, 1.3), grooves: rng.int(12, 26), eggs: rng.int(3, 7),
})
const opts = ctx => ctx.once('lamp', rng => lampOptions(rng, ctx.g))

/** A globe on its own: a puffball. */
// A sunk tip sits on the soil, not on the end of its stub, and is as still as the soil: it does not sway like the top of a stem.
const ground = (m, f, tip) => tip?.sunk ? (m.bind(0, m.b[1]), { ...f, o: [f.o[0], 0, f.o[2]] }) : f
ORGANS.puffball = (ctx, m, f, R, tip) => { globe(ctx, m, ground(m, f, tip), R * 0.7, opts(ctx)) }
/** A globe on a star of split skin. On a stalk the rays hang round it like petals. */
ORGANS.earthstar = (ctx, m, f, R, tip) => {
  const o = opts(ctx), k = R * 0.55, stalk = !!tip?.r && !tip?.sunk; f = ground(m, f, tip)
  const lift = star(ctx, m, f, k, stalk ? { ...o, style: o.style === 'flat' ? 'cupped' : o.style } : o, { stalk })
  globe(ctx, m, { ...f, o: mad(f.o, f.y, (lift - 0.05) * k) }, k * 0.48, o)
}
ORGANS.nestcup = (ctx, m, f, R, tip) => nestCup(ctx, m, f, R * 0.5, opts(ctx), { young: (tip?.age ?? 1) < 0.25 })
ORGANS.sporangium = (ctx, m, f, R) => sporangium(ctx, m, f, R * 2, ctx.once('slime-kind', r => r.pick(['ball', 'column', 'drop'])), [0, 0, 0])

/** Shaggy stalks: twisted fibres with scales peeling down them. */
STEMS.shaggy = (ctx, m, sk) => {
  const C = lampColours(ctx), rng = ctx.rng, tw = rng.range(2, 6) * rng.sign(), o = rng.range(0, 40)
  m.skin(0.3, 0.25)
  for (const l of sk.limbs) {
    limbTube(ctx, m, l, { sides: 12, twist: tw, cap: 'none', section: a => 1 + 0.06 * Math.abs(Math.sin(a * 5)), color: (t, T, a) => shade(C.dark(0.15 + 0.7 * T), 0.75 + 0.25 * Math.abs(Math.sin(a * 5 + t * tw))) })
    const fs = l.nodes, n = ctx.count(Math.round(40 * clamp(fs[0].r / (ctx.height * 0.012), 0.5, 2)))
    for (let i = 0; i < n; i++) { const t = rng.range(0.08, 0.9), j = Math.min(fs.length - 2, Math.floor(t * (fs.length - 1))), A = fs[j], B = fs[j + 1], u = t * (fs.length - 1) - j, p = add(A.p, mul(sub(B.p, A.p), u)), dir = norm(sub(B.p, A.p)), a = rng.range(0, TAU), x = perp(dir), side = add(mul(x, Math.cos(a)), mul(cross(dir, x), Math.sin(a))), r = mix(A.r, B.r, u); m.bind(mix(A.flex, B.flex, u), A.phase); turned(m, mad(p, side, r * 0.85), norm(add(mul(dir, -0.75), mul(side, 0.65))), r * 0.35, [[0, -0.4], [1, 0], [0.9, 1], [0.4, 2], [0, 2.6]], { sides: 4, section: q => 0.35 + 0.65 * Math.abs(Math.cos(q)), paint: v => m.flex(0).ink(C.skin(0.3 + 0.4 * v), 0.6 + 0.4 * v).glow() }) }
  }
}

// Forms. Tips carry sunk (sits on the ground), age, cap (head size, metres).

/** Globes and stars scattered over the ground, of several ages. */
FORMS.starfield = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = clamp(Math.round(g.arms * 0.9), 1, 6), wide = H * mix(0.4, 0.8, g.spread), placed = []
  for (let i = 0; i < n; i++) {
    const a = i * GOLDEN + rng.range(-0.3, 0.3), age = i === 0 ? 1 : rng.range(0.2, 1), cap = H * (i ? rng.range(0.4, 0.75) : 1) * mix(0.55, 1, age)
    let d = i ? Math.sqrt(i / n) * wide : 0, p = [Math.cos(a) * d, 0, Math.sin(a) * d]
    for (let k = 0; k < 40 && placed.some(o => Math.hypot(o.p[0] - p[0], o.p[2] - p[2]) < (o.cap + cap) * 0.95); k++) { d += H * 0.06; p = [Math.cos(a) * d, 0, Math.sin(a) * d] }
    placed.push({ p, cap })
    G.limb(p, [0, 1, 0], H * 0.01, { r0: H * 0.01, r1: H * 0.01, steps: 1, wander: 0 })
    Object.assign(G.tips[G.tips.length - 1], { sunk: true, age, cap })
  }
  return G.done()
}

/** Slender stalks of different heights from one patch, each carrying a lamp. */
FORMS.lampstalk = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = clamp(Math.round(g.arms * 1.2), 2, 9), r = H * g.girth
  for (let i = 0; i < n; i++) {
    const q = i ? Math.sqrt((i + rng.range(-0.3, 0.3)) / n) : 0, a = i * GOLDEN + rng.range(-0.3, 0.3), s = i ? rng.range(0.45, 0.92) : 1
    G.limb([Math.cos(a) * q * H * 0.28, 0, Math.sin(a) * q * H * 0.28], out(a, q * 0.35 + g.lean * 0.2), H * s * 0.85, { r0: r * s, r1: r * s * 0.7, steps: 12, wander: g.wander * 0.4, rise: 0.2, flare: g.flare })
    Object.assign(G.tips[G.tips.length - 1], { age: rng.range(0.5, 1), cap: H * s * 0.2 })
  }
  return G.done()
}

/** A slime spreading over the ground and rising into a forest of sporangia. The build draws it; the tips mark where sporangia stand. */
FORMS.slimeweb = (rng, g) => {
  const G = new Grower(rng), H = g.height
  for (let i = 0, n = rng.int(3, 6); i < n; i++) { const a = i * GOLDEN, q = H * rng.range(0.1, 0.4); G.limb([Math.cos(a) * q, 0, Math.sin(a) * q], out(a, rng.range(0, 0.3)), H * rng.range(0.25, 0.6), { r0: H * 0.012, r1: H * 0.008, steps: 6, wander: 0.2 }); Object.assign(G.tips[G.tips.length - 1], { cap: H * 0.12 }) }
  return Object.assign(G.done(), { slime: true })
}

/** A clutch of nest cups, some on short stalks. */
FORMS.nestcups = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = clamp(Math.round(g.arms * 1.5), 4, 11), r = H * 0.035
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.5) / n), a = i * GOLDEN + rng.range(-0.2, 0.2), s = rng.range(0.55, 1) * (1.15 - q * 0.4), h = H * s * rng.range(0.04, 0.35) * (1 - q * 0.5)
    G.limb([Math.cos(a) * q * H * 0.4, 0, Math.sin(a) * q * H * 0.4], out(a, q * 0.4), Math.max(H * 0.48 * s * 0.42, h), { r0: r * s, r1: r * s * 0.8, steps: 6, wander: g.wander * 0.3, rise: 0.4 })
    Object.assign(G.tips[G.tips.length - 1], { age: rng.range(0, 1), cap: H * 0.48 * s })
  }
  return G.done()
}
