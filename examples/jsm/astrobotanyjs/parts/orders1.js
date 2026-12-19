// Parts for team orders1: the older flowering plants and the monocots, grown alien.
// A small kit shared by its families (thick blades, stalked leaves, snakeskin, tubers), then the organs of the hoodlamps.
import { add, clamp, cross, GOLDEN, lerp, mad, mix, mul, norm, smooth, steer, sub, table, TAU, toWorld } from '../core/math.js'
import { cells, fbm } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { ride } from './ride.js'

export const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
export const scale = (c, k) => [c[0] * k, c[1] * k, c[2] * k]
const WORLD = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
/** Draw in world space with one pivot for everything until m.at(): tubes and turned parts written meanwhile keep it, so a
 *  head and all that is on it beat and swing as one body instead of each bit about a point of its own. */
export const hold = (m, p, axis = [0, 1, 0], part = true) => part ? m.at(WORLD).anchor(p, norm(axis)) : m.at(WORLD).root(p, norm(axis), false)
/** The fractional point index at arc-length share t along a path: where a tube's ring at t sits, however unevenly it is sampled. */
export const arcIndex = pts => {
  const L = [0], memo = new Map(); for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]))
  const T = L[L.length - 1] || 1
  return t => { let k = memo.get(t); if (k !== undefined) return k; const s = clamp(t) * T; let i = 1; while (i < L.length - 1 && L[i] < s) i++; k = i - 1 + clamp((s - L[i - 1]) / Math.max(1e-12, L[i] - L[i - 1])); memo.set(t, k); return k }
}
/** Point k (fractional) of a list of points. */
export const pointAt = (pts, k) => { const i = Math.min(pts.length - 2, Math.floor(k)); return lerp(pts[i], pts[i + 1], k - i) }
/** The point at arc-length share t along a path: the centre of a tube's ring at t. */
export const pathAt = pts => { const idx = arcIndex(pts); return t => pointAt(pts, idx(t)) }
/** Points over a blade, so other parts can keep clear of it. */
export const bladePoints = (f, L, o) => { const { pos } = bladeForm(o), r = []; for (let j = 1; j <= 6; j++) for (let i = 0; i <= 8; i++) r.push(toWorld(f, mul(pos(i / 8, j / 6), L))); return r }
/** A thread, whisker or hanging stalk drawn as a stem: each ring swells about its own middle and a beat never stretches it,
 *  while paint still gives it its own swing. Heads hung on it ride its end. */
export function cord(m, pts, radius, { sides = 5, cap = 'point', paint } = {}) {
  m.at(); const at = pathAt(pts)
  tube(m, pts, { keepRoot: true, sides, cap, radius, paint: (t, a, p, nn) => { m.root(at(t), [0, 1, 0], false); paint?.(t, a, p, nn) } })
}
/** A skeleton that is only a foot, so the stock roots know where to start. */
export const foot = r => ({ limbs: [{ nodes: [{ p: [0, 0, 0], r, t: 0, flex: 0, phase: 0 }, { p: [0, r, 0], r, t: 0.1, flex: 0.1, phase: 0 }], depth: 0 }], tips: [] })

/**
 * A blade with real thickness, closed all round: back, a rounded lip, then the face, so the two sides can differ in colour.
 * mid(x, v) -> point on the middle sheet, x -1..1 across, v 0..1 along. The face is the side cross(d/dv, d/dx) points to.
 * thick(x, v) full thickness in the same units. paint(zone, x, v, p, n): zone 0 back, 1 face, 2 lip.
 */
export function slab(ctx, m, mid, { nx = 12, nv = 20, lip = 3, thick = () => 0.01, paint, glass = false } = {}) {
  const A = ctx.k(nx, 4), V = ctx.k(nv, 6), L = Math.max(2, lip), G = [], N = [], T = []
  for (let j = 0; j <= V; j++) { const row = []; for (let i = 0; i <= A; i++) row.push(mid(-1 + 2 * i / A, j / V)); G.push(row) }
  for (let j = 0; j <= V; j++) {
    N.push([]); T.push([])
    for (let i = 0; i <= A; i++) {
      const dx = sub(G[j][Math.min(A, i + 1)], G[j][Math.max(0, i - 1)]), dv = sub(G[Math.min(V, j + 1)][i], G[Math.max(0, j - 1)][i]), n = cross(dv, dx), l = Math.hypot(...n), k = Math.hypot(...dx)
      N[j].push(l > 1e-14 ? mul(n, 1 / l) : null); T[j].push(k > 1e-9 ? mul(dx, 1 / k) : null)
    }
  }
  // Where the blade comes to a point the sheet has no normal of its own: borrow the next row's.
  const rows = [...Array(V + 1).keys()]
  for (const order of [rows, [...rows].reverse()]) for (let q = 1; q < order.length; q++) { const j = order[q], b = order[q - 1]; for (let i = 0; i <= A; i++) { N[j][i] ??= N[b][i]; T[j][i] ??= T[b][i] } }
  const cols = []
  for (let i = 0; i <= A; i++) cols.push([i, 0])
  for (let q = 1; q < L; q++) cols.push([A, 2, q / L * Math.PI, 1])
  for (let i = A; i >= 0; i--) cols.push([i, 1])
  for (let q = 1; q < L; q++) cols.push([0, 2, q / L * Math.PI, -1])
  const nc = cols.length, pos = (u, v) => {
    const [i, zone, b, s] = cols[Math.round(u * nc) % nc], j = Math.round(v * V), p = G[j][i], n = N[j][i] ?? [0, 0, 1], t = thick(-1 + 2 * i / A, v) * 0.5
    if (zone < 2) return mad(p, n, zone ? t : -t)
    const e = mul(T[j][i] ?? [1, 0, 0], s), c = Math.cos(b) * t * (s > 0 ? -1 : 1)
    return add(p, add(mul(n, c), mul(e, Math.sin(b) * t)))
  }
  const base = surface(m, nc, V, pos, { loop: true, flip: true, glass, paint: paint && ((u, v, p, n) => { const [i, zone] = cols[Math.round(u * nc) % nc]; paint(zone, -1 + 2 * i / A, v, p, n) }) })
  // Both ends are rings with the slab's thickness: close them, or the blade shows a hole at its foot and its point.
  const ring = j => Array.from({ length: nc }, (_, i) => pos(i / nc, j / V)), mean = r => mul(r.reduce(add, [0, 0, 0]), 1 / r.length)
  if (glass) m.glass()
  for (const [j, k] of [[0, 1], [V, V - 1]]) {
    const r = ring(j), c = mean(r), out = norm(sub(c, mean(ring(k)))); let w = [0, 0, 0]
    for (let i = 0; i < nc; i++) w = add(w, cross(r[i], r[(i + 1) % nc]))
    paint?.(2, 0, j / V, c, out); const o = m.v(c[0], c[1], c[2], out[0], out[1], out[2]), at = i => base + j * nc + i % nc, fwd = w[0] * out[0] + w[1] * out[1] + w[2] * out[2] > 0
    for (let i = 0; i < nc; i++) fwd ? m.tri(o, at(i), at(i + 1)) : m.tri(o, at(i + 1), at(i))
  }
  m.thin(false)
  return base
}

const bend = (s, k) => Math.abs(k) < 1e-6 ? [s, 0] : [Math.sin(k * s) / k, (1 - Math.cos(k * s)) / k]
/** A plane curve that turns k1 per unit length up to s1, then k2 after: [along, across] at arc length s, and its heading. */
export function curl2(s, s1, k1, k2) {
  if (s <= s1) return [...bend(s, k1), k1 * s]
  const [a, b] = bend(s1, k1), [c, d] = bend(s - s1, k2), q = k1 * s1, co = Math.cos(q), si = Math.sin(q)
  return [a + c * co - d * si, b + c * si + d * co, q + k2 * (s - s1)]
}

/** A soft stalk that sways as a stem: bind runs from `from` at its foot to `to` at its end. */
export function stalk(ctx, m, pts, radius, { from = 0, to = 0.5, phase = 0, color, sides = 9, skin = [0.3, 0.5], glow, section } = {}) {
  m.at(); const at = pathAt(pts)
  tube(m, pts, { keepRoot: true, sides: ctx.sides(sides), radius, section, paint: (t, a, p) => { const q = at(t), g = glow?.(t, a, p); m.root(q, [0, 1, 0], false).bind(mix(from, to, t), phase).flex(0).skin(...skin).ink(color(t, a, p), ctx.ground(p)); g ? m.glow(g[0], g[1]) : m.glow() } })
}

/** Snakeskin: dark blotches with pale seams, the way arum stalks hide in leaf litter. k is blotches per metre. */
export function snake(ctx, c, p, k, seed = 0) {
  const [a, b] = cells(p[0] * k + seed, p[1] * k * 0.45, p[2] * k), blot = smooth(0.5, 0.26, a), seam = smooth(0.12, 0, b - a) * (1 - blot)
  return mixc(mixc(c, scale(ctx.pal.base, 0.7), blot * 0.8), ctx.pal.rim, seam * 0.22 + smooth(0.07, 0, a) * 0.35)
}

/** A squat storage tuber half sunk in the mud. */
export function tuber(ctx, m, r, { seed = 0, color } = {}) {
  const pal = ctx.pal; m.at()
  surface(m, ctx.k(30, 12), ctx.k(10, 5), (u, v) => { const a = u * TAU, b = v * Math.PI / 2, k = r * (1 + 0.16 * fbm(Math.cos(a) * 1.6 + seed, Math.sin(a) * 1.6, v * 1.5, 3)) * (1 + 0.05 * Math.sin(a * 7)); return [Math.cos(a) * Math.cos(b) * k * 1.12, -r * 0.25 + Math.sin(b) * r * 0.78, Math.sin(a) * Math.cos(b) * k * 1.12] }, {
    paint: (u, v, p) => m.root([0, 0, 0], [0, 1, 0], false).bind(0, 0).flex(0).skin(0.25, 0.4).glow().ink(color ? color(p, v) : snake(ctx, pal.stemAt(0.08 + v * 0.2), p, 3 / r, seed), ctx.ground(p) * (0.6 + 0.4 * v)),
  })
}

/** Leaf outlines as a ray length for each angle round the stalk's end; bias crowds the grid where the blade is. */
export const OUTLINES = {
  heart: { gap: 0.12, bias: 1.15, r: [[0, 1], [0.5, 0.82], [1.1, 0.58], [1.7, 0.5], [2.3, 0.56], [2.75, 0.48], [3.1, 0.16]] },
  arrow: { gap: 0.3, bias: 1.15, r: [[0, 1], [0.4, 0.66], [1, 0.34], [1.6, 0.3], [2.2, 0.46], [2.55, 0.66], [2.8, 0.42], [3.1, 0.14]] },
  paddle: { gap: 0.02, bias: 1.7, r: [[0, 1], [0.3, 0.92], [0.6, 0.72], [1, 0.48], [1.5, 0.3], [2.1, 0.16], [2.7, 0.08], [3.14, 0.05]] },
  ellipse: { gap: 0.02, bias: 1.9, r: [[0, 1], [0.2, 0.9], [0.45, 0.6], [0.8, 0.33], [1.3, 0.18], [2, 0.09], [3.14, 0.05]] },
  lance: { gap: 0.02, bias: 2.3, r: [[0, 1], [0.15, 0.78], [0.35, 0.42], [0.7, 0.18], [1.2, 0.09], [2, 0.05], [3.14, 0.03]] },
}
/**
 * A leaf drawn round its stalk's end, one ray per angle. f: y along the midrib, z the face. L its length.
 * o: { shape, droop, cup, fold, wave, veins, tone, seed, slits }. along: [root, tip] of its swing, amp how far the tip drifts (in L).
 */
/** The shape of a blade in units of its length: pos(u, v) and the angle round the stalk's end of column u. */
function bladeForm(o) {
  const sh = OUTLINES[o.shape], span = Math.PI - sh.gap, seed = o.seed ?? 0, ang = u => { const w = (u - 0.5) * 2; return Math.sign(w) * Math.abs(w) ** sh.bias * span }
  const ray = a => table(sh.r, Math.abs(a)) * (o.slits ? 1 - 0.55 * smooth(0.82, 1, Math.cos(a * o.slits * 2 + seed)) * smooth(0.15, 0.4, Math.abs(a)) : 1)
  return { ang, ray, seed, pos: (u, v) => {
    const a = ang(u), R = ray(a), X = Math.sin(a) * R * v, Y = Math.cos(a) * R * v
    return [X, Y, -o.droop * Y * Math.abs(Y) + o.cup * Math.abs(X) ** 1.5 + o.fold * Math.abs(X) + o.wave * v ** 3 * R * Math.sin(a * 11 + seed) * 0.08 + (o.pleat ? o.pleat * Math.sin(a * o.veins * 5) * R * v * smooth(0, 0.3, v) * 0.05 : 0)]
  } }
}
export function blade(ctx, m, f, L, o, { phase = 0, amp = 0.12, along = [0.5, 1], glow = 0.3, pivot } = {}) {
  const { pal } = ctx, { ang, ray, pos } = bladeForm(o)
  m.at(f, L); if (pivot) m.anchor(pivot[0], norm(pivot[1])) // leaflets of one leaf share its pivot and beat as one
  surface(m, ctx.k(22, 9), ctx.k(10, 5), pos, {
    thin: true, paint: (u, v, p) => {
      const a = ang(u), rays = Math.abs(Math.cos(a * o.veins)) ** 24 * smooth(0.08, 0.35, v), rib = Math.exp(-((a / 0.12) ** 2)), edge = smooth(0.86, 1, v)
      const c = ctx.mark(pal.leafAt(clamp(o.tone + v * 0.45 + edge * 0.2 + rays * 0.12)), m.world(p), 0.5)
      // It swings by its distance from the stalk, so lobes beside the stalk stay with it.
      m.flex(amp, mix(along[0], along[1], v * ray(a)), phase).skin(0.62, 0.55).ink(mixc(c, pal.rim, rib * 0.25), 0.55 + 0.45 * v).glow(pal.glow, clamp(rib * 0.6 + rays * 0.5 + edge * 0.3) * glow * ctx.lit)
    },
  })
}
/** Frame for a blade: y along `fwd`, z its face, turned towards `up`. */
export const bladeFrame = (o, fwd, up = [0, 1, 0]) => { const y = norm(fwd); let x = cross(y, up); if (Math.hypot(...x) < 1e-4) x = cross(y, [1, 0, 0]); x = norm(x); const z = cross(x, y); return { o, x, y, z } }

/** A stalked leaf from the ground: the stalk rises and arches out, the blade leaves its end at `tilt` above level. */
const leafPlan = (ctx, base, out, { stalk: sl, tilt = 0, lean = 0.35 }) => {
  const up = [0, 1, 0], top = add(base, add(mul(up, sl), mul(out, sl * lean))), pts = []
  for (let i = 0, n = ctx.k(10, 5); i <= n; i++) { const t = i / n; pts.push(add(base, add(mul(up, sl * Math.sin(t * Math.PI / 2) ** 0.8 * t ** 0.2), mul(out, sl * lean * t * t)))) }
  const dir = norm(sub(pts[pts.length - 1], pts[pts.length - 2])), fwd = norm(add(mul(out, Math.cos(tilt)), mul(up, Math.sin(tilt))))
  return { top, pts, f: bladeFrame(top, steer(dir, fwd, 0.85)) }
}
/** Points on a ground leaf's stalk and blade, so other parts can keep clear of it before it is drawn. */
export const leafPoints = (ctx, base, out, opts) => {
  const { pts, f } = leafPlan(ctx, base, out, opts), { pos } = bladeForm(opts.o), res = pts.filter((_, i) => i % 3 === 2)
  for (let j = 1; j <= 8; j++) for (let i = 0; i <= 12; i++) res.push(toWorld(f, mul(pos(i / 12, j / 8), opts.len)))
  return res
}
export function groundLeaf(ctx, m, base, out, { stalk: sl, len, tilt = 0, lean = 0.35, o, phase = 0, r = len * 0.035, pattern = true }) {
  const { pal } = ctx, { top, pts, f } = leafPlan(ctx, base, out, { stalk: sl, tilt, lean }), sway = len * 0.14
  // The stalk drifts with its blade, a little at its foot and fully at its end, so it bends rather than slides.
  const k = sl / (sl + len), y0 = base[1], y1 = Math.max(y0 + 1e-4, top[1])
  ride(m, p => [sway, clamp((p[1] - y0) / (y1 - y0)) * k, phase], () => stalk(ctx, m, pts, t => r * (1.25 - 0.5 * t) * (1 + 0.6 * smooth(0.12, 0, t)), { to: 0, phase, sides: 8, color: (t, a, p) => pattern ? snake(ctx, pal.stemAt(0.1 + t * 0.5), p, 1 / (r * 3), phase * 9) : pal.stemAt(0.1 + t * 0.5) }))
  blade(ctx, m, f, len, o, { phase, amp: 0.14, along: [k, 1] })
  m.at(); return top
}

// ---------------------------------------------------------------- hoodlamps

const HOODS = {
  titan: { rim: true, wrap: [0.1, 0.2], open: [2.5, 2.95], curl: [-0.1, 0.15], flare: [0.7, 1.5], ruffle: [0.03, 0.08], tail: [0, 0], spike: { club: 3, knob: 1 }, spikeLen: [1.15, 1.6], width: [0.85, 1.1], bulge: [0, 0.1], bell: [0.2, 0.55], roll: [0.02, 0.07] },
  cobra: { wrap: [0.25, 0.4], open: [1.5, 2.1], curl: [1.6, 2.5], flare: [0.25, 0.9], ruffle: [0, 0.07], tail: [0.6, 1.6], spike: { whip: 3, finger: 2 }, spikeLen: [0.28, 0.42], width: [0.3, 0.42], bulge: [0, 0.25] },
  lantern: { wrap: [0.4, 0.58], open: [1.9, 2.5], curl: [1, 1.75], flare: [0.3, 1], ruffle: [0, 0.1], tail: [0.2, 0.8], spike: { knob: 2, finger: 2, club: 1 }, spikeLen: [0.36, 0.52], width: [0.34, 0.48], bulge: [0.3, 0.65] },
  mire: { wrap: [0.5, 0.7], open: [2.1, 2.7], curl: [1.3, 1.9], flare: [0, 0.45], ruffle: [0, 0.05], tail: [0.15, 0.4], spike: { knob: 3, club: 1 }, spikeLen: [0.32, 0.46], width: [0.4, 0.56], bulge: [0.25, 0.55] },
}
/** Everything a hood is, drawn once per plant so all its hoods match. */
export function hoodOptions(r, plan) {
  const P = HOODS[plan], R = k => r.range(...P[k])
  return {
    plan, rim: !!P.rim, wrap: R('wrap'), open: R('open'), curl: R('curl'), flare: R('flare'), ruffle: R('ruffle'), waves: r.int(4, 10), bell: P.bell ? R('bell') : 0, roll: P.roll ? R('roll') : 0, back: plan === 'mire' ? 'dark' : r.weighted({ leaf: 2, disc: 2, dark: 1 }),
    tail: P.tail[1] && r.chance({ cobra: 1, lantern: 0.55, mire: 0.3 }[plan]) ? R('tail') : 0, tails: r.chance(0.3) ? r.int(2, 3) : 1, spike: r.weighted(P.spike), spikeLen: R('spikeLen'), whip: r.range(0.4, 0.9), width: R('width'), bulge: R('bulge'),
    chamber: r.range(0.09, 0.13), pattern: plan === 'mire' ? 'spots' : r.weighted({ stripes: 3, spots: 2, veins: 2 }), stripes: r.int(5, 12), panes: plan === 'lantern' || r.chance(0.35) ? r.int(4, 8) : 0, veins: r.int(9, 19), asym: r.range(-0.35, 0.35), cellSize: r.range(7, 13), inside: r.weighted({ veins: 2, spots: 2, bands: 1 }), edge: P.rim ? r.pick(['nubs', 'beads']) : r.weighted({ hairs: 3, beads: 1, nubs: 1, none: 1 }),
  }
}

/** The shape of a hood in its own units: mid(x, v) on its middle sheet, its spine C with tangents T, and samp() along them. */
function hoodForm(o, seed = 0) {
  const K = 64, C = [], N = [], T = []
  // The spine of the back: it rises, then curls forward over the spike.
  let q = [0, 0, 0]
  for (let k = 0; k <= K; k++) { const v = k / K, a = o.curl * smooth(0.25, 1, v) ** 1.3; T.push([Math.sin(a), Math.cos(a), 0]); N.push([Math.cos(a), -Math.sin(a), 0]); C.push(q); q = mad(q, T[k], (o.rim ? 0.72 : 1) / K) }
  const samp = (A, v) => { const x = clamp(v) * K, i = Math.min(K - 1, Math.floor(x)); return lerp(A[i], A[i + 1], x - i) }
  // Cross-section at v: half its width as arc length, how far it turns round the spike, where the lip rolls back.
  const memo = new Map(), geo = v => {
    let g = memo.get(v); if (g) return g
    if (o.rim) {
      const hw = o.width * (0.4 + 0.6 * v ** 0.65) * (1 + o.bell * smooth(0.5, 1, v) ** 2) * (0.7 + 0.3 * smooth(0, 0.05, v)), s = smooth(0.05, 0.5, v), s1 = hw * (1 - 0.2 * s), k1 = o.open / s1
      g = { hw, s, s1, k1, d: 1 / k1 }
    } else {
      const s = smooth(o.wrap * 0.55, o.wrap * 1.3, v), ch = o.chamber * Math.PI * (0.45 + 0.55 * smooth(0, 0.08, v)) * (1 + o.bulge * Math.exp(-(((v - o.wrap * 0.45) / (o.wrap * 0.38)) ** 2)))
      const bl = o.width * Math.sin(Math.PI * clamp(v) ** 0.8) ** 0.75, hw = Math.max(1e-4, mix(ch, bl, s)), A = mix(Math.PI * 0.985, o.open, s) * mix(1, 0.55, smooth(0.78, 1, v)), s1 = hw * (1 - 0.32 * s), k1 = A / s1
      g = { hw, s, s1, k1, d: mix(1 / k1, Math.min(1 / k1, o.chamber * 1.2), s) }
    }
    memo.set(v, g); return g
  }
  const mid = (x, v) => {
    const g = geo(v), side = x < 0 ? -1 : 1, sa = Math.abs(x) * g.hw, k2 = -o.flare * (1 + side * o.asym) * g.k1 * 1.3 * g.s, [u, w, psi] = curl2(sa, g.s1, g.k1, k2)
    let rf = o.ruffle * g.hw * smooth(0.45, 1, Math.abs(x)) ** 2 * g.s * Math.sin(v * o.waves * TAU + (side > 0 ? 0 : 1.9) + seed)
    if (o.rim) rf += o.ruffle * g.hw * 1.6 * smooth(0.7, 1, v) ** 2 * Math.sin(x * o.waves * Math.PI + seed)
    const c = samp(C, v), n = samp(N, v), out = w - g.d + rf * Math.cos(psi), p = [c[0] + n[0] * out, c[1] + n[1] * out, u * side - rf * Math.sin(psi) * side]
    if (!o.roll) return p
    // A skirt: the top rolls outwards and down.
    const e = sub(p, c), l = Math.hypot(...e) || 1, k = o.roll * smooth(0.6, 1, v) ** 2
    return [p[0] + e[0] / l * k, p[1] - o.roll * 0.7 * smooth(0.82, 1, v) ** 2, p[2] + e[2] / l * k]
  }
  return { mid, C, T, samp }
}
/** A cloud of points with its bounding sphere, for quick clearance tests. */
const d2 = (p, q) => { const x = p[0] - q[0], y = p[1] - q[1], z = p[2] - q[2]; return x * x + y * y + z * z }
export const cloud = pts => { const c = mul(pts.reduce(add, [0, 0, 0]), 1 / pts.length); let r = 0; for (const p of pts) r = Math.max(r, d2(p, c)); return { pts, c, r: Math.sqrt(r) } }
/** Nearest distance between two clouds, cut short once it falls below `stop`: callers mostly need to know whether they meet. */
export function gap(A, B, stop = -1) {
  const d0 = Math.sqrt(d2(A.c, B.c)) - A.r - B.r; if (d0 > Math.max(stop, 0)) return d0 // apart by more than is asked: no need to look closer
  let lo = 1e18; const s2 = stop > 0 ? stop * stop : -1
  for (const p of A.pts) {
    const e = Math.sqrt(d2(p, B.c)) - B.r; if (e > 0 && e * e > lo) continue
    for (const q of B.pts) { const d = d2(p, q); if (d < lo) { lo = d; if (lo < s2) return Math.sqrt(lo) } }
  }
  return Math.sqrt(lo)
}
/** Points on the middle sheet of a hood drawn in frame f at size S, so other parts can keep clear of it. */
export const hoodPoints = (o, f, S) => {
  const { mid } = hoodForm(o), out = [], top = o.spike === 'whip' ? Math.max(o.spikeLen, o.wrap + 0.1) : o.spikeLen
  for (let j = 0; j <= 16; j++) for (let i = 0; i <= 16; i++) out.push(toWorld(f, mul(mid(-1 + i / 8, j / 16), S)))
  for (let j = 1; j <= 12; j++) out.push(toWorld(f, [0, j / 12 * top * S, 0])) // and the spike
  return out
}

/**
 * One hood round its spike, `S` metres from foot to tip along its back. The opening faces +x of the frame.
 * The spike is a column of florets, a ring of bristles, then a lit, wrinkled lamp. Long-tailed kinds trail a searching tail from the tip.
 */
export function hood(ctx, m, f, S, o, { phase = 0, tailMax = 2 } = {}) {
  const { pal, rng } = ctx, lit = ctx.lit, seed = rng.range(0, 50), amp = 0.08 + 0.3 * o.tail, { mid, T, samp } = hoodForm(o, seed)
  const stripe = (x, v) => o.pattern === 'stripes' ? smooth(0.55, 0.92, Math.cos(x * o.stripes * Math.PI + Math.sin(v * 5 + seed) * 0.6)) * smooth(0.05, 0.3, v) : 0
  const pane = (x, v) => { if (!o.panes || o.rim) return 0; let s = 0; for (let k = 0; k < o.panes; k++) { const px = -0.88 + 1.76 * (k + 0.5) / o.panes, pv = o.wrap * (0.4 + 0.2 * (k % 2)); s = Math.max(s, smooth(1, 0.35, Math.hypot((x - px) / 0.1, (v - pv) / (o.wrap * 0.17)))) } return s }
  m.at(f, S)
  slab(ctx, m, mid, {
    nx: o.rim ? 26 : 16, nv: 30, lip: 3, thick: (x, v) => 0.016 * (1 - 0.55 * Math.abs(x)) * (1 - 0.5 * v) + 0.005,
    paint: (zone, x, v, p) => {
      const cloud = fbm(p[0] * 4 + seed, p[1] * 4, p[2] * 4, 3), w = m.world(p), pn = pane(x, v)
      m.flex(amp, v * 0.35, phase)
      if (zone === 0) {
        let c = o.back === 'leaf' ? pal.leafAt(clamp(0.15 + v * 0.65 + cloud * 0.25)) : o.back === 'dark' ? pal.stemAt(clamp(0.2 + v * 0.6 + cloud * 0.25)) : pal.backAt(clamp(0.12 + v * 0.7 + cloud * 0.25)); c = scale(c, 0.5 + 0.5 * smooth(0, 0.45, v))
        c = mixc(c, pal.thread, stripe(x, v) * 0.7)
        if (o.pattern === 'spots') { const [a] = cells(p[0] * o.cellSize + seed, p[1] * o.cellSize * 0.6, p[2] * o.cellSize); c = mixc(c, scale(pal.base, 0.8), smooth(0.42, 0.18, a) * 0.75) }
        if (o.pattern === 'veins') c = scale(c, 1 - 0.45 * Math.abs(Math.cos(x * o.veins * Math.PI * 0.5 + cloud)) ** 16)
        m.skin(0.6 + pn * 0.35, 0.45, 0.05).ink(mixc(ctx.mark(c, w, 0.6), pal.thread, pn * 0.6), 0.55 + 0.45 * smooth(0, 0.35, v)).glow(pal.glow2, pn * lit)
      } else if (zone === 1) {
        const t = clamp(0.04 + smooth(0, 1, v * 0.85 + Math.abs(x) * 0.4) * 0.96 + cloud * 0.12), deep = 1 - smooth(0, o.rim ? 0.4 : o.wrap + 0.15, v)
        let c = pal.discAt(t), k
        if (o.inside === 'veins') k = Math.abs(Math.cos(x * o.veins * Math.PI * 0.5 + Math.sin(v * 7) * 0.4)) ** 14
        else if (o.inside === 'spots') { const [a] = cells(p[0] * o.cellSize * 1.3 + seed, p[1] * o.cellSize * 1.3, p[2] * o.cellSize * 1.3); k = smooth(0.36, 0.16, a) * smooth(0.95, 0.4, t) }
        else k = smooth(0.2, 0.8, Math.sin(v * o.stripes * 2.2 + Math.abs(x) * 2 + cloud * 2)) * (1 - Math.abs(x) * 0.5)
        c = o.inside === 'spots' ? mixc(c, scale(pal.throat, 0.7), k * 0.85) : mixc(c, pal.thread, k * 0.45)
        m.skin(0.72, 0.75, 0.15).ink(ctx.mark(c, w, 0.6), 0.45 + 0.55 * smooth(0, 0.5, v + Math.abs(x) * 0.25)).glow(pal.glow, clamp((o.inside === 'spots' ? 0.15 : k * 0.55) + deep * 0.9 + pn * 0.5) * lit)
      } else m.skin(0.6, 0.6).ink(pal.rim, 0.85).glow(pal.glow2, 0.2 * lit)
    },
  })
  if (o.rim) { // the top rim is open: close it with a rolled lip
    const pts = Array.from({ length: ctx.k(48, 16) + 1 }, (_, i) => mid(-1 + 2 * i / ctx.k(48, 16), 1))
    tube(m, pts, { sides: ctx.sides(6), radius: () => 0.0075, cap: 'round', paint: t => m.flex(amp, 0.35, phase).skin(0.6, 0.6).ink(pal.rim, 0.9).glow(pal.glow2, 0.25 * lit) })
  }
  // The lips are dressed: soft lit hairs leaning into the mouth, or a crowded row of beads or nubs.
  if (o.edge !== 'none') {
    const n = ctx.count(o.rim ? 170 : 84), half = Math.ceil(n / 2)
    for (let i = 0; i < n; i++) {
      const x = o.rim ? -0.985 + 1.97 * ((i * 0.618034) % 1) : i % 2 ? 0.985 : -0.985, v = o.rim ? 0.99 - (i % 3) * 0.014 : mix(o.wrap * 0.85, 0.93, ((i >> 1) + 0.5) / half)
      const p = mid(x, v), dx = sub(mid(Math.min(1, x + 0.01), v), mid(Math.max(-1, x - 0.01), v)), dv = sub(mid(x, Math.min(1, v + 0.01)), mid(x, Math.max(0, v - 0.01))), nf = norm(cross(dv, dx))
      const d = o.rim ? norm(add(norm(dv), mul(nf, rng.range(-0.8, 0.1)))) : norm(add(mul(nf, 0.75), mul(norm(dx), -Math.sign(x) * 0.65))), sz = (o.rim ? 0.011 : 0.008) * rng.range(0.75, 1.25) * (o.rim ? 1 : 1.1 - v * 0.4)
      const prof = o.edge === 'hairs' ? [[1, 0], [0.6, 5], [0.42, 9], [0.7, 10.5], [0, 12]] : PROFILES[o.edge === 'beads' ? 'ball' : 'nub']
      turned(m, mad(p, nf, o.edge === 'hairs' ? 0.004 : 0), d, sz, prof, { sides: o.edge === 'hairs' ? 4 : 6, paint: q => m.flex(amp, v * 0.35 + q * 0.05, phase).skin(0.6, 0.8).ink(pal.nubAt(0.35 + q * 0.6), 0.6 + 0.4 * q).glow(pal.glow2, q * q * (o.edge === 'hairs' ? 0.9 : 0.45) * lit) })
    }
  }
  // The spike.
  const R0 = (o.rim ? o.width * 0.16 : o.chamber) * { club: 0.62, finger: 0.38, knob: 0.3, whip: 0.15 }[o.spike], top = o.spike === 'whip' ? Math.max(o.spikeLen, o.wrap + 0.1) : o.spikeLen
  const path = []; for (let i = 0; i <= 28; i++) { const t = i / 28; path.push([0.05 * t * t * top, 0.012 + t * top, 0]) }
  let tv = 1
  if (o.spike === 'whip') { let p = path[28], d = norm([0.9, 0.55, 0]); const n = 16, L = o.whip; for (let i = 1; i <= n; i++) { p = mad(p, d, L / n); d = steer(d, norm([0.25, -1, Math.sin(i * 0.7 + seed) * 0.3]), 0.14); path.push(p) } tv = top / (top + L) }
  const rad = t => { const u = t / tv; return R0 * (o.spike === 'club' ? (0.5 + 0.62 * smooth(0.2, 0.8, u)) * (1 - 0.2 * smooth(0.9, 1, u)) : o.spike === 'finger' ? 1 - 0.3 * u : o.spike === 'knob' ? 0.6 + 1.4 * Math.exp(-(((u - 0.86) / 0.13) ** 2)) : u <= 1 ? 1 - 0.3 * u : 0.7 * (1 - (t - tv) / (1 - tv)) ** 0.8 + 0.08) }
  const lamp = t => smooth(0.36, 0.5, t / tv) * (t <= tv ? 1 : 0.4)
  tube(m, path, {
    sides: ctx.sides(14), cap: o.spike === 'whip' ? 'point' : 'round', radius: rad, section: (a, t) => 1 + (o.rim ? 0.12 : 0.08) * lamp(t) * Math.sin(a * 9 + t * 47 + 2 * Math.sin(a * 3 + t * 9)),
    paint: (t, a, p) => {
      const [f1, f2] = cells(p[0] * 60 + seed, p[1] * 40, p[2] * 60), seam = smooth(0.14, 0.02, f2 - f1), k = lamp(t)
      m.flex(amp, t <= tv ? t * 0.12 : 0.12 + (t - tv) / (1 - tv) * 0.88, phase).skin(0.5, 0.8, 0.15).ink(mixc(pal.nubAt(0.15 + t * 0.4), mixc(scale(pal.discAt(0.2 + f1 * 0.5), 0.75), pal.tip, seam * 0.8), k), 0.55 + 0.45 * k).glow(pal.glow2, k * (0.12 + 0.88 * seam) * lit)
    },
  })
  // Florets low on the spike: berries, a ring of bristles that let visitors in but not out, then a crowd of small ones.
  const ring = (n, t0, t1, prof, size, dir, tone, gl) => { for (let i = 0; i < n; i++) { const t = mix(t0, t1, (i + 0.5) / n) * tv, a = i * GOLDEN, j = t / tv * 28, b = path[Math.min(28, Math.round(j))], e = [Math.cos(a), 0, Math.sin(a)], r = rad(t); turned(m, add(b, mul(e, r * 0.85)), norm(add(e, [0, dir, 0])), R0 * size * rng.range(0.85, 1.15), prof, { sides: 5, paint: v => m.flex(amp, t * 0.12, phase).skin(0.6, 0.8).ink(pal.nubAt(tone + v * 0.4), 0.55 + 0.45 * v).glow(pal.glow2, v * gl * lit) }) } }
  ring(ctx.count(70), 0.02, 0.17, PROFILES.ball, 0.32, 0.15, 0.25, 0.25)
  ring(ctx.count(30), 0.19, 0.24, PROFILES.spine, 0.22, -0.55, 0.45, 0.6)
  ring(ctx.count(60), 0.26, 0.35, PROFILES.nub, 0.17, 0.4, 0.5, 0.2)
  // The lamp is warty: each papilla carries its own light.
  if (o.spike !== 'whip') ring(ctx.count(o.rim ? 280 : 130), 0.42, 0.97, PROFILES.nub, o.rim ? 0.13 : 0.16, 0.5, 0.55, 0.9)
  if (o.spike === 'whip') turned(m, path[path.length - 1], norm(sub(path[path.length - 1], path[path.length - 2])), 0.02, PROFILES.drop, { sides: ctx.sides(7), paint: () => m.flex(amp, 1, phase).skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, 0.95 * lit) })
  // Tails from the tip, hanging and searching.
  if (o.tail) {
    const tip = mid(0, 0.995), d0 = samp(T, 1)
    for (let k = 0; k < o.tails; k++) {
      const L = Math.min(tailMax, o.tail * (1 - 0.22 * k)), n = ctx.k(26, 10), pts = [], w = rng.range(0.5, 1.4), sd = (k - (o.tails - 1) / 2) * 0.7; let p = tip, d = norm(add(d0, [0, 0, sd]))
      for (let i = 0; i <= n; i++) { const t = i / n; pts.push(p); p = mad(p, d, L / n); d = norm(add(steer(d, [0, -1, 0], 2.4 / n), [Math.sin(t * 9 * w + seed) * 0.05, 0, Math.cos(t * 7 * w + seed) * 0.07])) }
      tube(m, pts, { sides: ctx.sides(7), cap: 'point', radius: t => 0.013 * (1 - t) ** 0.7 + 0.0035, paint: t => m.flex(amp, 0.35 + 0.65 * t, phase + k * 0.13).skin(0.6, 0.6).ink(mixc(pal.backAt(0.85), pal.thread, t), 0.7 + 0.3 * t).glow(pal.glow, smooth(0.6, 1, t) * 0.4 * lit) })
      turned(m, pts[n], norm(sub(pts[n], pts[n - 1])), 0.016, PROFILES.drop, { sides: ctx.sides(7), paint: () => m.flex(amp, 1, phase + k * 0.13).skin(0.85, 0.95).ink(pal.tip).glow(pal.glow2, 0.95 * lit) })
    }
  }
  m.at()
}

/** After the hood withers: a column of glossy berries on its stalk, ripening from the bottom up. */
export function berries(ctx, m, f, S, { phase = 0 } = {}) {
  const { pal, rng } = ctx, n = ctx.count(70), lit = ctx.lit
  m.at(f, S)
  tube(m, [[0, 0, 0], [0, 0.5, 0], [0.02, 1, 0]], { sides: ctx.sides(8), radius: t => 0.06 * (1 - 0.4 * t), paint: t => m.flex(0.05, t * 0.4, phase).skin(0.3, 0.4).ink(pal.stemAt(0.6)) })
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, a = i * GOLDEN, e = [Math.cos(a), 0.25, Math.sin(a)], r = 0.06 * (1 - 0.4 * t), k = 0.085 * (1.1 - t * 0.35) * rng.range(0.8, 1.15), ripe = smooth(0.7, 0.1, t + rng.range(-0.15, 0.15)); turned(m, [e[0] * r + t * t * 0.02, 0.04 + t * 0.94, e[2] * r], norm(e), k, PROFILES.ball, { sides: ctx.sides(8), paint: v => m.flex(0.05, t * 0.4, phase).skin(0.75, 0.95, 0.2).ink(mixc(pal.nubAt(0.3 + v * 0.4), pal.tip, ripe * 0.7), 0.6 + 0.4 * v).glow(pal.glow2, ripe * 0.6 * lit) }) }
  m.at()
}
