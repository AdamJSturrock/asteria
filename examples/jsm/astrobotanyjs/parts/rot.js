// Team rot, the Underglow: shared helpers and the gillcaps. See docs/CONTRACTS.md.
import { add, clamp, cross, dot, frame, GOLDEN, len, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { frames, PROFILES, spiral, surface, tube, turned } from '../core/shapes.js'
import { cells, fbm, noise } from '../core/noise.js'
import { ramp, tune } from '../core/color.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { limbTube, STEMS } from './stems.js'
import { ORGANS } from './organs.js'

export const UP = [0, 1, 0]
export const DEG = Math.PI / 180
export const out = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]
export const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k]
export const wrapA = a => a - TAU * Math.floor((a + Math.PI) / TAU)

/** Cheap cells for pits and honeycomb: jitter kept inside the middle half of each cell, so 8 neighbours are enough. Returns f2 - f1, 0 on a wall. */
const hash = (i, j, k) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 }
export function honey(x, y, z) {
  const i0 = Math.floor(x - 0.5), j0 = Math.floor(y - 0.5), k0 = Math.floor(z - 0.5); let a = 9, b = 9
  for (let i = i0; i < i0 + 2; i++) for (let j = j0; j < j0 + 2; j++) for (let k = k0; k < k0 + 2; k++) {
    const h = hash(i, j, k), d = (i + 0.25 + 0.5 * h - x) ** 2 + (j + 0.25 + 0.5 * hash(k, i, j) - y) ** 2 + (k + 0.25 + 0.5 * hash(j, k, i + 7) - z) ** 2
    if (d < a) { b = a; a = d } else if (d < b) b = d
  }
  return Math.sqrt(b) - Math.sqrt(a)
}

/** Surface of revolution round local +y. rows [{ r, y }] must run counterclockwise in (r, y) for outward normals. warp(a, row) -> [r, y]. */
export function lathe(m, nu, rows, { warp, paint, thin = false } = {}) {
  const nv = rows.length - 1
  return surface(m, nu, nv, (u, v) => {
    const q = rows[Math.round(v * nv)], a = u * TAU, w = warp ? warp(a, q) : null, r = w ? w[0] : q.r, y = w ? w[1] : q.y
    return [Math.cos(a) * r, y, Math.sin(a) * r]
  }, { loop: true, thin, paint: paint && ((u, v, p, n) => paint(u * TAU, rows[Math.round(v * nv)], p, n)) })
}

/** A tube built as a stem: each ring swells about its own centre and nothing slides along it, so what lies on it, crosses it
 *  or branches from it stays put while the plant moves. Same options as tube(). */
export function stemTube(m, pts, opts = {}) {
  const fs = pts[0].o ? pts : frames(pts), n = fs.length - 1, paint = opts.paint
  const at = t => { let i = 1; while (i < n && fs[i].t < t) i++; const a = fs[i - 1], b = fs[i], u = clamp((t - a.t) / (b.t - a.t || 1)); return { o: add(a.o, mul(sub(b.o, a.o), u)), y: u < 0.5 ? a.y : b.y } }
  return tube(m, fs, { ...opts, keepRoot: true, paint: (t, a, p, nn) => { const c = at(t); m.root(c.o, c.y, false); paint?.(t, a, p, nn) } })
}

/** Point on a limb `d` metres from its start (negative: from its end): { p, dir, r, flex, phase, t }. */
export function limbAt(limb, d) {
  const ns = limb.nodes, L = []; let s = 0
  for (let i = 0; i < ns.length; i++) { if (i) s += len(sub(ns[i].p, ns[i - 1].p)); L.push(s) }
  if (d < 0) d += s
  d = clamp(d, 0, s)
  let i = 1; while (i < ns.length - 1 && L[i] < d) i++
  const a = ns[i - 1], b = ns[i], u = clamp((d - L[i - 1]) / (L[i] - L[i - 1] || 1)), q = k => mix(a[k], b[k], u)
  return { p: add(a.p, mul(sub(b.p, a.p), u)), dir: norm(sub(b.p, a.p)), r: q('r'), flex: q('flex') ?? 0, phase: q('phase') ?? 0, t: q('t') ?? 0, length: s }
}

/** Grow a free path: start, direction, length, steps, and a steer(d, t, p) -> new direction. */
export function path(p, d, L, n, steerFn) {
  const pts = [p]; d = norm(d)
  for (let i = 1; i <= n; i++) { p = mad(p, d, L / n); pts.push(p); d = norm(steerFn ? steerFn(d, i / n, p) : d) }
  return pts
}

/** Detail scaled by how big a part is on the plant, so small things stay cheap. */
export const res = (ctx, R, n, min = 4) => ctx.k(n * clamp(R / (ctx.height * 0.16), 0.3, 1) * Math.sqrt(ctx.load ?? 1), min)
/** How much of the triangle budget each of a plant's many heads may spend: set ctx.load before growing them. */
export const share = (ctx, sizes, full = 3.2) => clamp(full / sizes.reduce((a, R) => a + (R > 0 ? clamp(R / (ctx.height * 0.16), 0.3, 1) : 0.5), 0.01), 0.25, 1)

/** Mycelial cords spread over the ground from feet [{ p, r, phase, start }]: pale, faintly lit, forking. Returns points along
 *  them for pins. Each foot's cords keep its rhythm, so a head resting on them beats with its stalk; start: they leave from that
 *  far out, clear of a cup with a head sat in it. */
export function cords(ctx, m, feet, { reach = 0.3, per = [5, 9], width = 0.005, color, glow = 0.3 } = {}) {
  const { rng, pal, height: H } = ctx, spots = [], col = color ?? ramp([tune(pal.rim, -0.2, 0.7), pal.rim, pal.thread])
  m.at().skin(0.5, 0.35).bind(0, 0).flex(0)
  const cord = (p, a, L, w, depth) => {
    const n = ctx.k(12, 5), pts = []; let q = p
    for (let i = 0; i <= n; i++) { pts.push([q[0], w * 0.45 * (1 - i / n) + w * 0.2, q[2]]); a += rng.range(-0.35, 0.35); q = [q[0] + Math.cos(a) * L / n, 0, q[2] + Math.sin(a) * L / n] }
    stemTube(m, pts, { sides: ctx.sides(4), flat: 0.6, radius: t => w * (1 - 0.8 * t), cap: 'point', paint: t => m.ink(col(0.15 + t * 0.7), 0.45 + 0.35 * t).glow(pal.glow, glow * ctx.lit * (1 - t) ** 2) })
    for (let i = 3; i < n; i += 3) spots.push({ p: pts[i], a, depth })
    for (let b = 0; b < 2 - depth; b++) if (rng.chance(0.75)) { const k = rng.int(2, n - 3); cord(pts[k], a + rng.sign() * rng.range(0.4, 1.1), L * rng.range(0.35, 0.6), w * 0.65, depth + 1) }
  }
  const kept = []; for (const f of feet) if (!kept.some(k => Math.hypot(k.p[0] - f.p[0], k.p[2] - f.p[2]) < H * 0.08)) kept.push(f)
  for (const f of kept) {
    m.bind(0, f.phase ?? 0)
    const k = Math.max(2, Math.round(rng.int(per[0], per[1]) / Math.sqrt(kept.length * 0.5 + 0.5))), w = H * width * rng.range(0.8, 1.2)
    for (let i = 0; i < k; i++) { const a = i / k * TAU + rng.range(-0.4, 0.4), s = f.start ?? 0; cord([f.p[0] + Math.cos(a) * s, 0, f.p[2] + Math.sin(a) * s], a, H * reach * rng.range(0.4, 1.1), w * rng.range(0.7, 1.3), 0) }
    if (f.r) pad(ctx, m, f.p, f.r, ramp([pal.base, tune(pal.rim, -0.3, 0.6)]))
  }
  m.at()
  return spots
}

/** A low felted pad where a stem meets the ground. Built as a stem, so it swells with the foot it wraps. */
export function pad(ctx, m, p, r, col) {
  const o = ctx.rng.range(0, 40), rows = []
  for (let i = 0; i <= 6; i++) { const v = i / 6; rows.push({ r: mix(1.6, 0.94, v ** 0.6), y: Math.sin(v * Math.PI / 2) ** 2 * 0.45 - 0.05, v }) }
  m.at(frame([p[0], 0, p[2]], UP), r).skin(0.5, 0.15).flex(0).glow()
  lathe(m, ctx.k(24, 8), rows, { warp: (a, q) => [q.r * (1 + 0.25 * (1 - q.v) * noise(Math.cos(a) * 2 + o, Math.sin(a) * 2, 0)), q.y + 0.08 * fbm(Math.cos(a) * 6 + o, Math.sin(a) * 6, q.v * 3, 2)], paint: (a, q, p) => m.root([0, p[1], 0], UP, false).ink(col(0.1 + 0.35 * q.v + 0.2 * fbm(p[0] * 9 + o, p[1] * 9, p[2] * 9, 2)), 0.3 + 0.3 * q.v) })
  m.at()
}

/** A torn cup round the foot of a stem: what is left of the egg the plant burst from. Dead skin, built as a stem: it swells
 *  with the foot inside it but never beats or closes for winter. plant: a planter(), for a cup that belongs to the head sat in
 *  it and beats with it. */
export function volva(ctx, m, p, dir, r, { h = 2.2, lobes = 4, color, glow = 0, plant } = {}) {
  const rng = ctx.rng, ph = rng.range(0, TAU), o = rng.range(0, 50), pal = ctx.pal, col = color ?? ramp([tune(pal.rim, -0.25, 0.8), pal.rim, pal.thread]), rows = [], n = ctx.k(10, 5)
  for (let i = 0; i <= n; i++) { const v = i / n; rows.push({ r: 1.04 + 0.42 * Math.sin(v * Math.PI * 0.8), y: v * h, v, side: 0 }) }
  rows.push({ r: 1.3, y: h * 1.02, v: 1, side: 1 })
  for (let i = n; i >= 0; i--) { const v = i / n; rows.push({ r: 0.99 + 0.33 * Math.sin(v * Math.PI * 0.8), y: v * h, v, side: 2 }) }
  m.at(frame(p, dir), r).skin(0.55, 0.3).flex(0)
  lathe(m, ctx.k(28, 10), rows, {
    warp: (a, q) => { const tear = 0.45 + 0.55 * Math.abs(Math.cos(a * lobes / 2 + ph)) ** 0.6 + 0.12 * noise(Math.cos(a) * 3 + o, Math.sin(a) * 3, 0), top = q.v * tear, peel = smooth(0.6, 1, top) * 0.22; return [q.r + peel + (q.side === 1 ? 0 : 0), q.y * tear + (q.side === 2 ? -0.02 : 0)] },
    paint: (a, q, p) => (plant ? plant(m, m.world(p)) : m.root([0, p[1], 0], UP, false)).ink(ctx.mark(col(q.v * 0.8 + 0.1 * fbm(p[0] * 4 + o, p[1] * 4, p[2] * 4, 2)), m.world(p), 0), q.side === 2 ? 0.45 : 0.6 + 0.4 * q.v).glow(pal.glow, glow * q.v * ctx.lit),
  })
  m.at()
}

// ---------------------------------------------------------------- gillcaps

const SHAPES = {
  convex: s => 72 * s ** 1.2,
  bell: s => 12 + 74 * smooth(0, 0.55, s) - 34 * smooth(0.72, 1, s),
  cone: s => 54 + 30 * s,
  umbo: s => -44 * (1 - smooth(0, 0.22, s)) + 66 * smooth(0.12, 1, s),
  flat: s => 8 * s + 40 * smooth(0.8, 1, s),
  funnel: s => -30 + 8 * s + 46 * smooth(0.84, 1, s),
  parasol: s => -36 * (1 - smooth(0, 0.16, s)) + 12 * s + 36 * smooth(0.86, 1, s),
}
export const CAPS = Object.keys(SHAPES)

/** Mid-line of a cap from apex to margin, units of its open radius: [{ r, y, nr, ny, s }]. age: 0 button, 0.4 young, 0.7 open, 1 old and lifted. */
const SHUT = { bell: 0.5, cone: 0.35 }
function capLine(shape, age, n) {
  const f = SHAPES[shape], close = (1 - smooth(0, 0.75, age)) * (SHUT[shape] ?? 1), lift = smooth(0.8, 1, age)
  const phi = s => clamp(f(s) * (1 - 0.5 * close) + close * 150 * smooth(0, 1, s) ** 0.75 - lift * 58 * smooth(0.45, 1, s), -70, 178) * DEG
  const line = (k, L) => { const pts = []; let r = 0, y = 0; for (let i = 0; i <= k; i++) { const s = i / k, a = phi(s); pts.push({ r, y, nr: Math.sin(a), ny: Math.cos(a), s }); r += Math.cos(phi(s + 0.5 / k)) * L / k; y -= Math.sin(phi(s + 0.5 / k)) * L / k } return pts }
  return line(n, 1)
}
const capReach = new Map()
// Open caps are sized by their reach, or by their depth when they are taller than wide.
const reachOf = shape => { if (!capReach.has(shape)) { const f = SHAPES[shape]; let r = 0, x = 0, y = 0, lo = 0; for (let i = 0; i < 64; i++) { const a = f((i + 0.5) / 64) * DEG; x += Math.cos(a) / 64; y -= Math.sin(a) / 64; r = Math.max(r, x); lo = Math.min(lo, y) } capReach.set(shape, Math.max(r, -lo * 0.75)) } return capReach.get(shape) }

/** Options shared by every cap on one plant. */
const FORM_SHAPES = {
  pagoda: { flat: 2, parasol: 2, funnel: 1, umbo: 1.5 }, crook: { bell: 3, cone: 1.5, convex: 1.5 }, gillcluster: { convex: 2, umbo: 2, flat: 1, funnel: 1.5, bell: 1 },
  any: { convex: 3, bell: 2.5, cone: 1.5, umbo: 2, flat: 1, funnel: 1, parasol: 1.5 },
}
export const capOptions = (rng, g = {}, form = 'any') => striae({
  shape: rng.weighted(FORM_SHAPES[form] ?? FORM_SHAPES.any), rim: rng.weighted({ none: 2, hairs: 2, nubs: 1.5 }), rimCount: rng.int(260, 700), rimBand: rng.range(0.12, 0.3),
  under: rng.weighted({ gills: 5, spiral: 2, pores: 1.2, teeth: 1.5 }),
  gills: rng.int(24, 46), tiers: rng.int(1, 3), gillDepth: rng.range(0.16, 0.32), free: rng.chance(0.6), crisp: rng.chance(0.3) ? rng.range(0.01, 0.03) : 0, spiral: rng.range(0.6, 1.6) * rng.sign(),
  thick: rng.range(0.14, 0.28), lobes: rng.int(3, 9), lobe: rng.chance(0.4) ? rng.range(0.03, 0.12) : 0, waves: rng.int(5, 13), ruffle: rng.chance(0.45) ? rng.range(0.02, 0.07) : 0,
  striate: rng.chance(0.45) ? rng.int(40, 90) : 0, top: rng.weighted({ plain: 2, warts: 2, scales: 2, zones: 2, cracked: 1 }), gloss: rng.range(0.1, 0.5),
  fringe: rng.chance(0.42) ? rng.int(18, 46) : 0, fringeLength: rng.range(0.5, 1.6) * (g.tendrilLength ?? 1), teeth: rng.int(260, 600), pore: rng.range(9, 16),
  glowAt: rng.weighted({ gills: 4, edge: 2, flesh: 1, fringe: 2 }), fibres: rng.range(0.15, 0.5),
  ...(form === 'pagoda' ? { thick: rng.range(0.07, 0.12), top: rng.pick(['plain', 'zones']), fringe: rng.chance(0.6) ? rng.int(24, 50) : 0 } : {}),
  ...(form === 'crook' ? { fringe: rng.chance(0.7) ? rng.int(20, 44) : 0, glowAt: rng.pick(['gills', 'fringe', 'edge']) } : {}),
}, rng)
const striae = (o, rng) => (o.shape === 'bell' || o.shape === 'cone') && !o.striate ? { ...o, striate: rng.int(36, 70), fibres: Math.max(o.fibres, 0.35) } : o

/** Colours shared by every cap and stipe on one plant. */
// Two hues that travel: a dark foot, a saturated body, pale lit edges. Stipes are pale or coloured, independently of the cap.
export const fungusColours = ctx => ctx.once('fungus-colours', rng => {
  const p = ctx.pal, s = rng.int(0, 2), pale = rng.chance(0.45)
  const stipe = pale ? ramp([p.base, tune(p.stem, 0.1, 0.8), tune(p.rim, -0.05, 0.9), p.thread]) : ramp([p.base, p.stem, p.top, tune(p.rim, -0.05, 1.1)]), veil = ramp([tune(p.rim, -0.1, 1.1), p.thread])
  if (s === 0) return { cap: ramp([tune(p.stem, -0.04, 1.2), p.top, p.disc, p.rim]), gill: ramp([tune(p.rim, -0.3, 1.1), tune(p.rim, -0.08, 1.2), p.thread]), stipe, veil }
  if (s === 1) return { cap: ramp([tune(p.disc, -0.22, 1.3), tune(p.disc, -0.06, 1.2), p.disc, p.rim]), gill: ramp([p.base, p.stem, p.top]), stipe, veil }
  return { cap: ramp([p.base, p.stem, p.top, tune(p.disc, 0.02, 1.1)]), gill: ramp([tune(p.disc, -0.2, 1.2), p.disc, p.rim]), stipe, veil }
})

/** Inside m.at(frame): pivot the next vertices on p itself (local), so they ride whatever body they lie on instead of beating
 *  with the part; w 0..1 moves the pivot back towards the frame's origin, to fade from glued to beating. false: the origin. */
// Pivots snap to a grid of 3% of the part's size, so neighbours share one: far fewer groups for the mesh to seat, and what
// little they still beat about it is lost in the skin.
export const glue = (m, p, w = 0) => m.root(p && w < 0.97 ? p.map(v => Math.round(v * (1 - w) / 0.03) * 0.03) : [0, 0, 0], UP, true)

/**
 * How far a part beats at its local point p, 0 held .. 1 free: held round the stalk it sits on (radius rs, arriving along
 * +stalk, its end at the origin), below the rim of a cup it sits in, and along the ground (local heights). Use with glue().
 */
export const holder = ({ rs = 0, stalk = UP, rim, ground, band = 0.35 } = {}) => p => {
  let w = 1
  if (rs > 0) { const h = Math.min(0, dot(p, stalk)); w = smooth(rs * 1.05, rs * 2.6, len(sub(p, mul(stalk, h)))) }
  if (rim !== undefined) w = Math.min(w, smooth(rim, rim + band, p[1]))
  if (ground !== undefined) w = Math.min(w, smooth(ground, ground + band, p[1]))
  return w
}
/** Root the next vertices as a stem on world point pw, whatever frame the brush is in: they swell and grow about it and never
 *  beat, as one body with the stem that ends there. */
export const rootAt = (m, pw) => { const f = m.f, d = sub(pw, f.o), k = m.k || 1; return m.root([dot(d, f.x) / k, dot(d, f.y) / k, dot(d, f.z) / k], UP, false) }

/** glue() by a holder at p. */
export const hold = (m, w, p) => glue(m, w(p) < 1 && p, w(p))
/**
 * For a part that stands on the soil with nothing under it: each vertex (world pw) pivots on the ground below a blend of
 * itself and the part's middle o, leaning to the middle with height over band metres. Its foot never slides, it rides nothing,
 * and it beats the more the higher it reaches. Returns (m, pw) => m.
 */
export const planter = (o, band) => (m, pw) => { const w = smooth(0, band, pw[1]), c = band * 0.05; return m.anchor([Math.round(mix(pw[0], o[0], w) / c) * c, 0, Math.round(mix(pw[2], o[2], w) / c) * c], UP) }

/**
 * Fold away the crumbs an implicit surface leaves where two limbs nearly meet: pieces of fewer than `keep` vertices among those
 * written since vertex v0 (solid triangles since index t0). Their triangles go and their vertices become copies of one on the
 * body, so nothing is left floating.
 */
export function crumbs(m, v0, t0, keep = 24) {
  const n = m.n - v0, S = m.solid; if (n <= 0) return
  const up = new Int32Array(n).map((_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }, join = (a, b) => { a = find(a); b = find(b); if (a !== b) up[a] = b }
  for (let t = t0; t < S.length; t += 3) { join(S[t] - v0, S[t + 1] - v0); join(S[t] - v0, S[t + 2] - v0) }
  const size = new Map(); for (let i = 0; i < n; i++) { const r = find(i); size.set(r, (size.get(r) ?? 0) + 1) }
  let main = -1, best = 0; for (const [r, k] of size) if (k > best) { best = k; main = r }
  const small = i => { const r = find(i); return r !== main && size.get(r) < keep }
  let w = t0; for (let t = t0; t < S.length; t += 3) if (!small(S[t] - v0)) { S[w++] = S[t]; S[w++] = S[t + 1]; S[w++] = S[t + 2] } S.length = w
  let at = 0; while (find(at) !== main) at++
  const STRIDE = { pos: 3, nor: 3, ink: 4, glow: 4, skin: 4, bind: 4, root: 7 }
  for (let i = 0; i < n; i++) if (small(i)) for (const k in STRIDE) { const d = STRIDE[k], A = m[k + 'A']; for (let c = 0; c < d; c++) A[(v0 + i) * d + c] = A[(v0 + at) * d + c] }
}

/** A cap's profile in units of its radius: top line P, thickness T, underside und(i), the row c where the underside meets the
 *  stipe, and dy, the lift that seats it on the stipe. */
function capGeom(o, age, rs, hang, n) {
  const line = capLine(o.shape, age, n), Ls = (0.48 + 0.52 * smooth(0, 0.72, age)) / reachOf(o.shape)
  const P = line.map(q => ({ ...q, r: q.r * Ls, y: q.y * Ls })), T = o.thick * (o.shape === 'parasol' ? 0.6 : 1) * (1 + 0.4 * (1 - age))
  const th = s => T * (1 - 0.86 * s ** 0.75), und = i => { const q = P[i], t = th(q.s); return { r: q.r - q.nr * t, y: q.y - q.ny * t, s: q.s, nr: q.nr, ny: q.ny } }
  let c = 0; while (c < n - 2 && und(c).r < rs) c++
  return { P, T, th, und, c, dy: hang ? -P[0].y : -0.03 - und(c).y }
}

/** How far a cap reaches from its pivot in units of its radius, dress included: { r across, top above, low below (negative) }.
 *  Lets a family keep its caps out of each other before it grows them. */
export function capBox(o, age = 0.72, rs = 0.14, hang = false) {
  const { P, und, dy } = capGeom(o, age, rs, hang, 16), ys = [...P.map(q => q.y), ...P.map((q, i) => und(i).y)]
  const dress = o.top === 'warts' || o.top === 'scales' ? 0.04 : 0, rim = o.rim === 'none' ? 0 : 0.07
  return { r: Math.max(...P.map(q => q.r)) * (1 + o.lobe) + rim, top: Math.max(...ys) + dy + o.ruffle * 1.35 + dress, low: Math.min(...ys) + dy - o.ruffle * 1.35 - rim }
}

/**
 * Keep the caps of one plant out of each other and out of each other's stalks, and give each tip a floor so its fringe stops on
 * top of whatever lies beneath. Before the stalks are built (sink), a cap on its own stalk ducks under a taller one by growing a
 * shorter stalk, the way a troop layers; with move, a whole fruit body may also step aside. Only what is left is shrunk, the
 * smaller cap first and never below about half. axis(t): the way the cap will face. Writes t.cap and t.floor.
 */
export function spaceCaps(ctx, { tips, limbs }, o, { size = 1, axis = t => UP, sink = false, move = false } = {}) {
  const H = ctx.height, gap = H * 0.015
  const C = tips.map(t => { const R = (t.cap ?? H * 0.15) * size; return { t, R, R0: R, b: capBox(o, t.age ?? 0.72, capRs(t, R), !!t.hang) } })
  // A tilted cap reaches higher and lower; a fringed cap also owns the curtain under its lip: L long, flaring f outwards.
  const box = q => {
    const r = q.R * q.b.r, age = q.t.age ?? 0.72, y = axis(q.t), c = y[1], s = Math.sqrt(Math.max(0, 1 - c * c)), L = o.fringe && age > 0.35 && q.R >= H * 0.05 ? q.R * o.fringeLength * 1.2 * (0.6 + 0.4 * age) : 0
    return { x: q.t.p[0], z: q.t.p[2], r, top: q.t.p[1] + q.R * q.b.top * c + r * s, low: q.t.p[1] + q.R * q.b.low * c - r * s, L, f: L * 0.18 }
  }
  // Curtains tangle with each other and flare into caps level with them; a cap beneath one is handled by the floor.
  const zone = (A, B, d) => A.L > 0 && d < A.r + A.f + B.r + B.f + gap && B.top > A.low - gap && B.low - B.L < A.low
  const meets = (A, B) => { const d = Math.hypot(A.x - B.x, A.z - B.z); return d < A.r + B.r + gap && A.low < B.top + gap && B.low < A.top + gap || zone(A, B, d) || zone(B, A, d) }
  // A stalk through a cap: any limb but the cap's own and the one it grows from.
  const into = (l, q, A = box(q)) => l !== q.t.limb && l.nodes.at(-1).p !== q.t.limb.nodes[0].p && l.nodes.find(n => n.p[1] > A.low - gap && n.p[1] < A.top && Math.hypot(n.p[0] - A.x, n.p[2] - A.z) < A.r + n.r + gap)
  const pierced = q => { for (const l of limbs) { const n = into(l, q); if (n) return n } }
  const own = q => sink && !q.t.mid && !q.t.hang && !q.t.limb?.depth && tips.filter(t => t.limb === q.t.limb).length === 1
  // Reshape a fruit body's stalk, kept only if no stalk then passes through a cap.
  const reshape = (q, f) => {
    const ns = q.t.limb.nodes, was = ns.map(n => n.p), dir = q.t.dir, fit = () => { q.t.p = q.t.node.p; q.t.dir = q.t.limb.dir = norm(sub(ns.at(-1).p, ns.at(-2).p)) }
    ns.forEach(n => { n.p = f(n.p) }); fit()
    if (!pierced(q) && C.every(c => c === q || !into(q.t.limb, c))) return true
    ns.forEach((n, i) => { n.p = was[i] }); fit(); q.t.dir = q.t.limb.dir = dir; return false
  }
  // Lowered by sinking the whole stalk into the ground and cutting it there: the cap stays over the same ground, the stalk keeps
  // its lean and still enters its cap from below, and comes up a little further out.
  const lower = (q, dy) => {
    if (!own(q)) return false
    const l = q.t.limb, was = l.nodes, foot = was[0]; q.h0 ??= q.t.p[1] - foot.p[1]
    if (q.t.p[1] - dy - foot.p[1] < q.h0 * 0.5) return false
    const ns = was.map(n => ({ ...n, p: [n.p[0], n.p[1] - dy, n.p[2]] })), k = ns.findIndex(n => n.p[1] >= foot.p[1])
    if (k < 1 || k > ns.length - 3) return false
    const a = ns[k - 1], b = ns[k], u = (foot.p[1] - a.p[1]) / (b.p[1] - a.p[1])
    l.nodes = [{ ...foot, p: add(a.p, mul(sub(b.p, a.p), u)) }, ...ns.slice(k)]; q.t.node = l.nodes.at(-1); q.t.p = q.t.node.p
    if (!pierced(q) && C.every(c => c === q || !into(l, c))) return true
    l.nodes = was; q.t.node = was.at(-1); q.t.p = q.t.node.p; return false
  }
  const step = (q, from, need) => {
    if (!move || !own(q)) return false; const dx = q.t.p[0] - from[0], dz = q.t.p[2] - from[2], l = Math.hypot(dx, dz) || 1; q.walk ??= 0
    return q.walk + need <= box(q).r * 1.2 && reshape(q, p => [p[0] + dx / l * need, p[1], p[2] + dz / l * need]) && (q.walk += need, true)
  }
  const shrink = (q, min) => q.R > q.R0 * min && (q.R *= 0.92, true)
  for (let pass = 0; pass < 16; pass++) {
    let changed = false
    for (const q of C) { const n = pierced(q); if (!n) continue; const A = box(q); changed = step(q, n.p, A.r + n.r + gap * 1.5 - Math.hypot(A.x - n.p[0], A.z - n.p[2])) || shrink(q, 0.5) || changed }
    for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
      const A = box(C[i]), B = box(C[j]); if (!meets(A, B)) continue
      const up = C[i].t.p[1] >= C[j].t.p[1], hi = up ? C[i] : C[j], lo = up ? C[j] : C[i], Hb = up ? A : B, Lb = up ? B : A, dy = Lb.top - Hb.low + gap
      const apart = Hb.r + Lb.r + Math.max(Hb.f, Lb.f) * 2 + gap * 1.5 - Math.hypot(A.x - B.x, A.z - B.z)
      const [a, b] = C[i].R < C[j].R ? [C[i], C[j]] : [C[j], C[i]]
      changed = Lb.low - dy > H * 0.03 && lower(lo, dy) || step(lo, hi.t.p, apart) || shrink(a, 0.55) || shrink(b, 0.7) || changed
    }
    if (!changed) break
  }
  const boxes = C.map(box)
  C.forEach((q, i) => {
    q.t.cap = q.R / size
    // Fringe threads stop on whatever is beneath them: another cap, another stalk, or the pad or torn egg at a foot.
    q.t.floor = (x, z) => {
      let f = 0
      boxes.forEach((B, j) => { if (j !== i && B.top < q.t.p[1] && Math.hypot(x - B.x, z - B.z) < B.r + gap) f = Math.max(f, B.top + gap * 0.5) })
      for (const l of limbs) if (l !== q.t.limb) l.nodes.forEach((n, k) => { const r = n.r * (k ? 1 : 1.9); if (n.p[1] < q.t.p[1] && Math.hypot(x - n.p[0], z - n.p[2]) < r + gap) f = Math.max(f, n.p[1] + (k ? r : n.r * 3.3) + gap * 0.5) })
      return f
    }
  })
}

/**
 * One cap of radius R on frame f (grows along +y). age 0 button .. 1 old. rs: stipe radius / R at the join. hang: the cap hangs from its apex.
 * floor(x, z): world height the fringe must stop above (another cap beneath it), else the ground. stalk: the stipe's direction
 * where it enters, in the cap's frame.
 */
export function cap(ctx, m, f, R, o, { age = 0.72, rs = 0.14, hang = false, knob = 0, floor, stalk = UP } = {}) {
  const { rng, pal } = ctx, C = fungusColours(ctx), lit = ctx.lit, ph = rng.range(0, TAU), seed = rng.range(0, 99), small = R < ctx.height * 0.05
  const n = small ? 10 : res(ctx, R, 26, 8), { P, T, th, und, c, dy } = capGeom(o, age, rs, hang, n)
  // Never dig into the ground: shrink the cap until its lowest point clears it.
  const low = Math.min(...P.map(q => q.y)) + dy - T * 0.2, sink = f.o[1] + R * low * f.y[1]
  if (sink < f.o[1] * 0.08 && low < 0) R = Math.max(R * 0.3, f.o[1] * 0.92 / (-low * Math.max(0.3, f.y[1])))
  // Old caps split at a few places round the margin.
  const splits = age > 0.82 ? Array.from({ length: rng.int(1, 4) }, () => ({ a: rng.range(0, TAU), w: rng.range(0.05, 0.14), d: rng.range(0.15, 0.4) * smooth(0.82, 1, age) })) : []
  const warp = (a, s, r, y) => {
    const k = s ** 3; let e = 1 + o.lobe * k * Math.cos(a * o.lobes + ph)
    for (const q of splits) e -= q.d * smooth(0.55, 1, s) * Math.exp(-((wrapA(a - q.a) / q.w) ** 2))
    return [r * e, y + dy + o.ruffle * k * (Math.sin(a * o.waves + ph * 2) + 0.35 * Math.sin(a * (o.waves * 2 + 1) + ph))]
  }
  // Profile, counterclockwise: hidden collar, underside out to the margin, round the lip, top back to the apex.
  // The collar and the ring where the underside meets the stipe are glued to the stipe: each vertex pivots on itself and rides
  // the stipe's skin, and the next rows fade back to the cap's own pivot, so the cap beats from there out instead of sliding
  // over the stalk.
  // Held round the stipe, so a deep bell round a leaning stipe stays on it while a dome high over the stipe's end still beats.
  const fade = hang ? () => 1 : holder({ rs, stalk })
  const rows = [{ r: rs * 0.7, y: und(c).y - rs * 0.8, s: 0, z: 0 }]
  for (let i = c; i <= n; i++) rows.push({ ...und(i), z: 0 })
  const e = P[n], te = th(1), mid = { r: e.r - e.nr * te / 2, y: e.y - e.ny * te / 2 }, tr = e.ny, ty = -e.nr
  for (let k = 1; k < 4; k++) { const b = -Math.PI / 2 + k / 4 * Math.PI, cr = Math.cos(b), sn = Math.sin(b); rows.push({ r: mid.r + (tr * cr + e.nr * sn) * te / 2, y: mid.y + (ty * cr + e.ny * sn) * te / 2, s: 1, z: 1 }) }
  for (let i = n; i >= 0; i--) rows.push({ ...P[i], z: 2 })
  const pores = o.under === 'pores' && age > 0.3, zones = o.top === 'zones', K = o.pore
  m.at(f, R).flex(0)
  lathe(m, small ? 16 : res(ctx, R, pores ? 128 : 72, ctx.detail < 0.4 ? 10 : 16), rows, {
    warp: (a, q) => {
      let [r, y] = warp(a, q.s, q.r, q.y)
      if (q.z === 2 && o.striate) y -= 0.012 * Math.abs(Math.sin(a * o.striate / 2)) ** 3 * smooth(0.55, 1, q.s)
      if (q.z === 2 && zones) y += 0.006 * Math.sin(q.s * 38 + noise(a * 2, seed, 0) * 2)
      if (q.z === 0 && pores && q.s > 0) { const [f1, f2] = cells(Math.cos(a) * r * K + seed, Math.sin(a) * r * K, 0.5); y += 0.02 * smooth(0.04, 0.22, f2 - f1) * smooth(0.05, 0.25, q.s) }
      return [r, y]
    },
    paint: (a, q, p) => {
      glue(m, fade(p) < 1 && p, fade(p))
      const cloud = fbm(p[0] * 3 + seed, p[1] * 3, p[2] * 3, 3)
      if (q.z === 2 || q.z === 1) {
        let col = C.cap(q.s ** 1.7 * 0.92 + cloud * 0.16 + (1 - age) * 0.06), ao = 0.82 + 0.18 * q.s
        col = shade(col, 1 - o.fibres * smooth(0.1, 0.8, fbm(a * 34 + seed, q.s * 2.5, seed, 2) + 0.15) * smooth(0.08, 0.4, q.s))
        if (o.striate) col = shade(col, 1 - 0.3 * Math.abs(Math.sin(a * o.striate / 2)) ** 6 * smooth(0.5, 1, q.s))
        if (zones) col = shade(col, 0.78 + 0.32 * (0.5 + 0.5 * Math.sin(q.s * 38 + noise(a * 2, seed, 0) * 2)))
        if (o.top === 'cracked') { const [f1, f2] = cells(p[0] * 9 + seed, p[1] * 9, p[2] * 9); col = shade(col, mix(0.45, 1, smooth(0.02, 0.1, f2 - f1) * 0.7 + 0.3 * (1 - smooth(0.2, 0.7, q.s)))) }
        m.ink(ctx.mark(col, m.world(p), 0.9), ao).skin(0.45, o.gloss).glow(pal.glow, o.glowAt === 'flesh' ? 0.25 * lit * q.s ** 2 : o.glowAt === 'edge' && q.z === 1 ? 0.7 * lit : 0)
      } else {
        let col = C.gill(0.15 + cloud * 0.1), ao = 0.45
        if (pores) { const [f1, f2] = cells(p[0] * K + seed, p[2] * K, 0.5), pit = smooth(0.04, 0.2, f2 - f1); col = shade(C.gill(0.65 - pit * 0.4), 1 - pit * 0.5); ao = 0.6 - pit * 0.25 }
        m.ink(col, ao).skin(0.5, 0.2).glow(pal.glow, o.glowAt === 'gills' && pores ? 0.4 * lit * smooth(0.1, 0.25, q.s) : 0)
      }
    },
  })
  glue(m, false)
  if (hang && knob) { m.skin(0.45, 0.3).glow(); turned(m, [0, -knob * 0.6, 0], UP, knob, [[1, 0], [1.25, 0.5], [1.1, 1.1], [0.7, 1.5], [0, 1.6]], { sides: 8, paint: v => m.ink(fungusColours(ctx).stipe(0.85 - v * 0.2), 0.7) }) }
  if (age < 0.3 || age < 0.48 && !hang) veil(ctx, m, P, und, c, rs, dy, warp, age, C, fade)
  else if (o.under === 'gills' || o.under === 'spiral') gills(ctx, m, R, o, und, n, c, rs, warp, small, fade)
  else if (o.under === 'teeth') teeth(ctx, m, R, o, und, n, c, warp, fade)
  if (!small && (o.top === 'warts' || o.top === 'scales')) topDress(ctx, m, R, o, P, n, warp, age, C, fade)
  if (!small && o.rim !== 'none' && age > 0.25) rimDress(ctx, m, R, o, P, n, warp, age, fade)
  if (o.fringe && age > 0.35 && !small) fringe(ctx, m, R, o, P, n, warp, age, C, floor, fade)
  glue(m, false)
  m.at()
}

/** Young caps keep the veil stretched from margin to stipe; buttons are closed eggs. */
function veil(ctx, m, P, und, c, rs, dy, warp, age, C, fade) {
  const u = und(P.length - 1), drop = mix(0.05, 0.22, age), n = 6, rows = []
  for (let i = 0; i <= n; i++) { const v = i / n; rows.push({ r: mix(rs * 1.02, u.r, v), y: mix(und(c).y - drop, u.y, v) - Math.sin(v * Math.PI) * 0.04, s: mix(0.2, 1, v) }) }
  m.skin(0.7, 0.25).glow()
  lathe(m, ctx.k(36, 10), rows, { thin: true, warp: (a, q) => warp(a, q.s, q.r, q.y), paint: (a, q, p) => glue(m, fade(p) < 1 && p, fade(p)).ink(C.veil(0.3 + 0.6 * q.s), 0.7).glow(ctx.pal.glow, 0.15 * ctx.lit * q.s) })
  glue(m, false)
}

/** True gills: thin radial plates, full ones and shorter ones between, straight or spiralling. */
function gills(ctx, m, R, o, und, n, c, rs, warp, small, fade) {
  const { rng, pal, lit } = ctx, C = fungusColours(ctx), N = small ? 12 : Math.round(o.gills * clamp(R / (ctx.height * 0.12), 0.5, 1.2) * Math.sqrt(ctx.load ?? 1)), per = 1 << Math.min(2, o.tiers), total = ctx.count(N * per) < N ? N : N * per, s0 = clamp(und(c).s + (o.free ? 0.06 : 0.01), 0, 0.5)
  const U = small ? 5 : res(ctx, R, 10, 5), tw = o.under === 'spiral' ? o.spiral : 0
  const at = s => { const f = clamp(s, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), k = f - i, A = und(i), B = und(i + 1); return { r: mix(A.r, B.r, k), y: mix(A.y, B.y, k), nr: mix(A.nr, B.nr, k), ny: mix(A.ny, B.ny, k) } }
  m.skin(0.6, 0.3)
  for (let j = 0; j < total; j++) {
    const lvl = total === N ? 0 : j % per === 0 ? 0 : j % (per >> 1) === 0 ? 1 : 2, a0 = j / total * TAU + rng.range(-0.01, 0.01), start = [s0, mix(s0, 1, 0.42), mix(s0, 1, 0.68)][lvl], depth = o.gillDepth * [1, 0.75, 0.5][lvl], w = rng.range(0, 6)
    surface(m, U, 2, (u, v) => {
      const s = mix(start, 0.975, u), q = at(s), D = depth * Math.sin(Math.PI * clamp(u * (o.free || lvl ? 1 : 0.55) + (o.free || lvl ? 0 : 0.45))) ** 0.6 * smooth(0, 0.08, 1 - u), a = a0 + tw * (s - s0) + o.crisp * Math.sin(s * 40 + w) * v
      const [r, y] = warp(a, s, q.r - q.nr * (D * v - 0.012), q.y - q.ny * (D * v - 0.012))
      return [Math.cos(a) * r, y, Math.sin(a) * r]
    }, { thin: true, paint: (u, v, p) => glue(m, fade(p) < 1 && p, fade(p)).ink(C.gill(0.12 + 0.8 * v), 0.3 + 0.55 * v).glow(pal.glow, (o.glowAt === 'gills' ? smooth(0.6, 1, v) * 0.75 : 0) * lit) })
  }
  glue(m, false)
}

/** Teeth: soft spines hanging from the underside. */
function teeth(ctx, m, R, o, und, n, c, warp, fade) {
  const { rng, pal, lit } = ctx, C = fungusColours(ctx), N = ctx.count(Math.round(o.teeth * clamp(R / (ctx.height * 0.12), 0.3, 1.2) * (ctx.load ?? 1))), s0 = und(c).s + 0.04
  m.skin(0.55, 0.35)
  for (let i = 0; i < N; i++) {
    const q = Math.sqrt(mix(s0 * s0, 0.93, (i + 0.5) / N)), a = i * GOLDEN, k = q * n, j = Math.min(n - 1, Math.floor(k)), A = und(j), B = und(j + 1), f = k - j
    const rr = mix(A.r, B.r, f), yy = mix(A.y, B.y, f), nr = mix(A.nr, B.nr, f), ny = mix(A.ny, B.ny, f), [r, y] = warp(a, q, rr + nr * 0.01, yy + ny * 0.01), dir = norm([-Math.cos(a) * nr * 0.5, -0.5 - ny * 0.5, -Math.sin(a) * nr * 0.5])
    const L = 0.05 + 0.13 * Math.sin(Math.PI * q) * rng.range(0.6, 1.2)
    const p = [Math.cos(a) * r, y, Math.sin(a) * r], w = fade(p); glue(m, w < 1 && p, w)
    turned(m, p, dir, L / 4, PROFILES.spine, { sides: 4, paint: v => m.ink(C.gill(0.2 + 0.75 * v), 0.4 + 0.6 * v).glow(pal.glow, o.glowAt === 'gills' ? v ** 2 * 0.8 * lit : 0) })
  }
  glue(m, false)
}

/** Warts (torn veil) or scales lying on the cap top. */
function topDress(ctx, m, R, o, P, n, warp, age, C, fade) {
  const { rng } = ctx, warts = o.top === 'warts', N = ctx.count(Math.round((warts ? 150 : 320) * clamp(R / (ctx.height * 0.12), 0.4, 1.3) * (ctx.load ?? 1) * (ctx.detail < 0.4 ? 0.5 : 1)))
  m.skin(0.4, 0.3).glow()
  for (let i = 0; i < N; i++) {
    const q = Math.sqrt((i + 0.5) / N) * 0.9, a = i * GOLDEN + rng.range(-0.2, 0.2), k = q * n, j = Math.min(n - 1, Math.floor(k)), A = P[j], B = P[j + 1], f = k - j
    const nr = mix(A.nr, B.nr, f), ny = mix(A.ny, B.ny, f), [r, y] = warp(a, q, mix(A.r, B.r, f), mix(A.y, B.y, f)), p = [Math.cos(a) * r, y, Math.sin(a) * r], nn = [Math.cos(a) * nr, ny, Math.sin(a) * nr]
    glue(m, fade(p) < 1 && p, fade(p))
    if (warts) { const s = rng.range(0.012, 0.034) * (1.3 - q * 0.8) * (0.6 + age * 0.5); turned(m, mad(p, nn, -s * 0.2), nn, s, [[1, 0], [0.95, 0.35], [0.6, 0.7], [0, 0.85]], { sides: 5, paint: v => m.ink(C.veil(0.4 + v * 0.6), 0.7 + 0.3 * v) }) }
    else { const s = rng.range(0.01, 0.022) * (0.4 + q), tang = [Math.cos(a) * ny, -nr, Math.sin(a) * ny]; turned(m, mad(p, nn, -s * 0.15), norm(add(mul(tang, 0.8), mul(nn, 0.45))), s, [[0.9, 0], [1, 0.8], [0.6, 1.8], [0.15, 2.6], [0, 2.8]], { sides: 4, bend: v => mul(nn, v * v * s * 0.8), section: t => 0.3 + 0.7 * Math.abs(Math.cos(t)), paint: v => m.ink(shade(C.cap(0.1 + v * 0.25 - q * 0.1), 0.55 + 0.25 * v), 0.6 + 0.4 * v) }) }
  }
  glue(m, false)
}

/** A dense band of hairs or nubs on the margin, thickest at the lip: the fine rhythm against the plain cap. */
function rimDress(ctx, m, R, o, P, n, warp, age, fade) {
  const { rng, pal, lit } = ctx, N = ctx.count(Math.round(o.rimCount * clamp(R / (ctx.height * 0.14), 0.35, 1.2) * (ctx.load ?? 1) * (ctx.detail < 0.4 ? 0.45 : 1))), hairs = o.rim === 'hairs', seed = rng.range(0, 50)
  m.skin(0.6, 0.45)
  for (let i = 0; i < N; i++) {
    const q = 1 - o.rimBand * rng.next() ** 1.6, a = i * GOLDEN + rng.range(-0.05, 0.05), k = q * n, j = Math.min(n - 1, Math.floor(k)), A = P[j], B = P[j + 1], f = k - j
    const nr = mix(A.nr, B.nr, f), ny = mix(A.ny, B.ny, f), [r, y] = warp(a, q, mix(A.r, B.r, f), mix(A.y, B.y, f)), p = [Math.cos(a) * r, y, Math.sin(a) * r], nn = [Math.cos(a) * nr, ny, Math.sin(a) * nr], tang = [Math.cos(a) * ny, -nr, Math.sin(a) * ny]
    const w = 0.5 + 0.5 * noise(Math.cos(a) * 3 + seed, Math.sin(a) * 3, q * 4), edge = smooth(1 - o.rimBand, 1, q), d = norm(add(add(nn, mul(tang, 0.4 + edge * 0.6)), mul(rng.dir(), 0.25)))
    const s = (hairs ? 0.006 : 0.014) * mix(0.5, 1.25, edge) * mix(0.7, 1.2, w) * rng.range(0.8, 1.2)
    glue(m, fade(p) < 1 && p, fade(p))
    turned(m, mad(p, nn, -s * 0.4), d, s, hairs ? [[1, 0], [0.8, 3], [0.45, 7], [0, 10]] : PROFILES.nub, { sides: hairs ? 3 : 5, paint: v => m.ink(pal.nubAt(0.1 + v * 0.75 + w * 0.15), 0.45 + 0.55 * v).glow(pal.glow2, v ** 3 * (o.glowAt === 'edge' ? 0.8 : 0.2) * lit) })
  }
}

/** A curtain of fine threads let down from the margin, the cap's one unearthly habit. Tips lit. */
function fringe(ctx, m, R, o, P, n, warp, age, C, floor, fade) {
  const { rng, pal, lit } = ctx, N = ctx.count(Math.round(o.fringe * Math.sqrt(ctx.load ?? 1))), e = P[n]
  for (let i = 0; i < N; i++) {
    const a = (i + rng.range(-0.3, 0.3)) / N * TAU, [r, y] = warp(a, 1, e.r, e.y), w = rng.range(0.5, 1.5), q = rng.range(0, 6), lip = m.world([Math.cos(a) * r, y, Math.sin(a) * r])
    const p0 = [Math.cos(a) * r * 0.985, y - 0.01, Math.sin(a) * r * 0.985], hang = L => path(p0, [Math.cos(a) * 0.35, -1, Math.sin(a) * 0.35], L, ctx.k(14, 6), (d, t) => add(steer(d, [Math.cos(a) * 0.12, -1, Math.sin(a) * 0.12], 0.25), [Math.cos(q + t * 9 * w) * 0.05, 0, Math.sin(q + t * 7 * w) * 0.05]))
    // Threads stop short of the ground and of anything beneath them, read all along the way they hang: one that rests on or
    // hangs through another piece slides across it in the wind.
    let L = o.fringeLength * rng.range(0.55, 1.2) * (0.6 + age * 0.4), under = 0
    for (const pt of hang(L)) { const g = m.world(pt); under = Math.max(under, floor ? floor(g[0], g[2]) : 0) }
    L = Math.min(L, (lip[1] - under) / (m.k * 1.1))
    if (L < 0.08) continue
    glue(m, fade(p0) < 1 && p0, fade(p0))
    const pts = hang(L)
    tube(m, pts, { sides: ctx.sides(4), radius: t => 0.007 * (1.3 - t * 0.8) + 0.012 * Math.exp(-((t - 0.97) ** 2) * 600), cap: 'round', paint: t => m.flex(L * 0.5, t, a / TAU + q * 0.02).skin(0.7, 0.4).ink(C.veil(0.3 + 0.7 * t), 0.6 + 0.4 * t).glow(pal.glow2, (o.glowAt === 'fringe' ? (t > 0.88 ? 1 : t * 0.25) : t > 0.9 ? 0.5 : 0) * lit) })
  }
  m.flex(0)
}

/** A skirt hanging from a stipe: what the veil leaves behind as the cap opens. Frame at the stipe, +y up the stipe. Built as a
 *  stem round the stipe's axis, so it swells with the stipe instead of beating through it. */
export function annulus(ctx, m, f, rs, { drop = 2.2, flare = 1.4, ruffle = 0.25, waves = 9, color } = {}) {
  const { rng, pal } = ctx, ph = rng.range(0, TAU), o = rng.range(0, 40), rows = [], n = ctx.k(7, 4), col = color ?? fungusColours(ctx).veil
  for (let i = 0; i <= n; i++) { const v = i / n; rows.push({ r: 1.02 + flare * Math.sin(v * Math.PI * 0.5) ** 1.3, y: 0.15 - drop * v ** 1.2, v }) }
  m.at(f, rs).skin(0.7, 0.3)
  lathe(m, ctx.k(40, 12), rows, { thin: true, warp: (a, q) => { const tear = 1 - 0.3 * Math.max(0, noise(Math.cos(a) * 2.5 + o, Math.sin(a) * 2.5, 0)) * q.v; return [q.r + ruffle * q.v ** 2 * Math.sin(a * waves + ph), q.y * tear] }, paint: (a, q, p) => m.root([0, p[1], 0], UP, false).flex(drop * 0.15, q.v, ph / TAU).ink(col(0.25 + 0.7 * q.v), 0.5 + 0.5 * q.v).glow(pal.glow, 0.12 * ctx.lit * q.v) })
  m.flex(0).at()
}

export const capRs = (tip, R) => tip?.hang ? 0.04 : clamp((tip?.r ?? R * 0.14) * 1.3 / R, 0.06, 0.5)
ORGANS.gillcap = (ctx, m, f, R, tip) => {
  const o = ctx.once('gillcap', rng => capOptions(rng, ctx.g)), hang = !!tip?.hang
  const d = tip?.dir ?? f.y, stalk = norm([dot(d, f.x), dot(d, f.y), dot(d, f.z)])
  cap(ctx, m, f, R, o, { age: tip?.age ?? 0.72, rs: capRs(tip, R), hang, knob: (tip?.r ?? 0) * 1.2 / R, floor: tip?.floor, stalk })
}

/** Stipes: pale fibrous stalks that flare into the cap, a bulb at the foot, sometimes banded like snakeskin. */
STEMS.stipe = (ctx, m, sk) => {
  const C = fungusColours(ctx), rng = ctx.rng, n = rng.int(14, 30), bands = rng.chance(0.4) ? rng.range(18, 40) : 0, o = rng.range(0, 50), tw = rng.range(-1.5, 1.5)
  // Only a stalk that ends in a cap flares into it and is left open there; one that runs on into a hook closes and stays slim.
  const capped = new Set(sk.tips.filter(t => !t.mid).map(t => t.limb))
  m.skin(0.45, 0.3)
  for (const l of sk.limbs) limbTube(ctx, m, l, {
    sides: l.depth ? 10 : 16, twist: tw, cap: capped.has(l) ? 'none' : 'round', section: a => 1 + 0.03 * Math.sin(a * n), swell: t => 1 + (capped.has(l) ? 0.32 * smooth(0.86, 1, t) ** 2 : 0),
    color: (t, T, a, p) => { let c = C.stipe(0.08 + 0.92 * smooth(0, 1, t) ** 0.55); c = shade(c, 0.86 + 0.18 * fbm(Math.cos(a) * 3 + o, t * 30, Math.sin(a) * 3, 2)); if (bands) { const b = Math.sin(t * bands + Math.sin(a * 3 + t * 12) * 1.4); c = shade(c, 1 - 0.38 * smooth(0.55, 0.95, b) * smooth(0.05, 0.3, t) * (1 - smooth(0.75, 0.9, t))) } return c },
  })
}

// Forms. Each tip may carry age (0 button .. 1 old), cap (open radius, metres) and hang (cap hangs from its apex).

/** A troop: fruit bodies of every age scattered over one patch, one or two of them full grown. */
FORMS.gilltroop = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = clamp(Math.round(g.arms * 1.4), 2, 11), r = H * g.girth, wide = H * mix(0.25, 0.8, g.spread)
  for (let i = 0; i < n; i++) {
    const q = i ? Math.sqrt((i + rng.range(-0.3, 0.3)) / n) : 0, a = i * GOLDEN + rng.range(-0.4, 0.4), age = i === 0 ? rng.range(0.62, 0.92) : i === 1 ? rng.range(0.4, 0.8) : rng.range(0.04, 1) ** 0.9
    const grown = smooth(0, 0.8, age), h = H * mix(0.08, 1, grown) * (i ? rng.range(0.55, 0.92) : 1), rad = r * mix(0.5, 1, grown) * (i ? rng.range(0.6, 0.9) : 1)
    const limb = G.limb([Math.cos(a) * q * wide, 0, Math.sin(a) * q * wide], out(a, (g.lean * 0.3 + q * 0.25) * rng.range(0.4, 1)), h, { r0: rad, r1: rad * 0.82, steps: 10, wander: g.wander * 0.25, rise: 0.5, flare: g.flare * 1.3 })
    Object.assign(G.tips[G.tips.length - 1], { age, cap: h * mix(0.5, 0.42, grown) + rad * 1.5 })
  }
  return G.done()
}

/** A clustered tuft: many stems from one fused foot, curving out so the caps make a dome. */
FORMS.gillcluster = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = clamp(Math.round(g.arms * 2), 4, 15), r = H * g.girth * 0.5
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.5) / n), a = i * GOLDEN + rng.range(-0.2, 0.2), age = rng.range(0.35, 1) ** 0.7, h = H * mix(1, 0.6, q) * rng.range(0.85, 1.1) * mix(0.6, 1, age)
    const limb = G.limb([Math.cos(a) * q * r * 2, 0, Math.sin(a) * q * r * 2], out(a, q * mix(0.6, 1.25, g.spread)), h, { r0: r * rng.range(0.8, 1.1), r1: r * 0.8, steps: 12, wander: g.wander * 0.3, rise: 1.1, flare: g.flare * 0.25 })
    Object.assign(G.tips[G.tips.length - 1], { age, cap: h * 0.3 })
  }
  return G.done()
}

/** Pagoda: one stout stalk threading several caps, the lower ones wider. Nothing on Earth fruits twice up one stem. */
FORMS.pagoda = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth * 1.2, k = clamp(Math.round(g.tiers + 1), 2, 4)
  const limb = G.limb([0, 0, 0], out(rng.range(0, TAU), g.lean * 0.2), H, { r0: r, r1: r * 0.55, steps: 18, wander: g.wander * 0.15, flare: g.flare * 1.4, tip: false })
  for (let i = 0; i < k; i++) {
    const t = i === k - 1 ? 1 : mix(0.42, 0.95, i / (k - 1)), j = Math.round(t * (limb.nodes.length - 1)), node = limb.nodes[j], next = limb.nodes[Math.min(j + 1, limb.nodes.length - 1)], prev = limb.nodes[Math.max(j - 1, 0)]
    G.tips.push({ limb, node, p: node.p, dir: norm(sub(next.p, prev.p)), r: node.r, depth: 0, age: i === k - 1 ? rng.range(0.4, 0.75) : rng.range(0.7, 0.95), cap: Math.min(H * mix(0.4, 0.2, i / Math.max(1, k - 1)), node.p[1] * 0.7), mid: i < k - 1 })
  }
  return G.done()
}

/** Crooks: tall stalks that arch over and let their caps hang like lamps. */
FORMS.crook = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = clamp(Math.round(g.arms * 0.7), 1, 5), r = H * g.girth * 0.6
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rng.range(-0.5, 0.5), q = n > 1 ? rng.range(0.03, 0.12) * H : 0, s = i ? rng.range(0.6, 0.95) : 1, side = [-Math.sin(a), 0, Math.cos(a)]
    const rise = G.limb([Math.cos(a) * q, 0, Math.sin(a) * q], out(a, rng.range(0.04, 0.18)), H * s * 0.78, { r0: r, r1: r * 0.62, steps: 14, wander: g.wander * 0.25, rise: 0.2, flare: g.flare, tip: false }), e = rise.nodes[rise.nodes.length - 1]
    G.limb(e.p, rise.dir, H * s * rng.range(0.3, 0.42), { r0: r * 0.62, r1: r * 0.5, steps: 12, wander: 0.05, bend: [side, -rng.range(2.5, 2.9)], depth: 1, from: e })
    Object.assign(G.tips[G.tips.length - 1], { age: rng.range(0.55, 0.9), cap: H * s * rng.range(0.16, 0.22), hang: true })
  }
  return G.done()
}
