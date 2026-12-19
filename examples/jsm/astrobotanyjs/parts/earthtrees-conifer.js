// Conifers answered: tiers of glass, stacked discs, scaled tails, bone wood and pillars.
import { add, clamp, cross, mad, mix, mul, norm, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { noise } from '../core/noise.js'
import { implicit, smax } from '../core/implicit.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { stock } from '../grow.js'
import { around, flares, foot, glassTurned, line, walk, wood } from './earthtrees.js'

const DOWN = [0, -1, 0], UP = [0, 1, 0]
const ROD = [[0, 0], [0.8, 0.5], [1, 1.3], [1, 12.4], [0.86, 13.3], [0, 14.3]], NEEDLE = [[0.55, 0], [1, 1], [0.75, 6.5], [0, 10]], SPIRE = [[0.3, 0], [1, 1], [0.9, 6], [0.5, 12], [0, 18]]

/** What each tier of a Chimespire carries. */
const TIER = {
  /** Clear rods hung on threads under the branch, longer towards its tip, a lit drop under each. */
  chimes(ctx, m, br, l, ph, spray) {
    const { rng, pal, height: H } = ctx, n = ctx.count(spray ? Math.round(mix(2, 4, clamp(l / (H * 0.08)))) : Math.round(mix(4, 8, clamp(l / (H * 0.3)))))
    for (let i = 0; i < n; i++) {
      const s = mix(0.18, 0.97, (i + rng.range(0.25, 0.75)) / n), q = br.at(s), top = mad(q.p, DOWN, q.r * 0.7), len = H * rng.range(0.026, 0.05) * (spray ? 0.7 + s * 0.4 : 0.55 + s * 0.8), thread = len * rng.range(0.12, 0.5), w = len / 14.3, sw = len * 0.45, p2 = ph + s * 0.3 + i * 0.07
      m.at().bind(q.flex, q.phase).root(top, DOWN); m.held = true
      tube(m, [top, mad(top, DOWN, thread * 0.5), mad(top, DOWN, thread + w)], { sides: 3, cap: 'none', radius: () => w * 0.2, paint: t => m.flex(sw, t * 0.15, p2).skin(0.4, 0.6).ink(pal.threadAt(0.2)).glow() })
      glassTurned(m, mad(top, DOWN, thread), DOWN, w, ROD, { sides: 5, paint: v => m.flex(sw, 0.15 + v * 0.85, p2).skin(0.9, 1, 0.4).ink(pal.discAt(0.35 + v * 0.55)).glow(pal.glow, (0.06 + v ** 3 * 0.45) * ctx.lit) })
      turned(m, mad(top, DOWN, thread + len * 0.97), DOWN, w * 0.75, PROFILES.drop, { sides: 6, paint: () => m.flex(sw, 1, p2).skin(0.7, 0.95).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) })
      m.held = false
    }
  },
  /** Fans of glass needles standing up off the branch like frost, every few lit at the point. */
  brush(ctx, m, br, l, ph, spray) {
    const { rng, pal, height: H } = ctx, n = ctx.count(Math.max(2, Math.round(l / (H * (spray ? 0.016 : 0.022)))))
    for (let i = 0; i < n; i++) {
      const s = mix(0.08, 1, (i + rng.range(0.2, 0.8)) / n), q = br.at(s), side = norm(cross(q.dir, UP)), k = ctx.count(rng.int(4, 7)), lit = rng.chance(0.35), tone = rng.range(0, 0.2)
      m.bind(q.flex, q.phase)
      for (let f = 0; f < k; f++) {
        const e = (f / (k - 1) - 0.5) * 2, d = norm(add(add(mul(UP, 0.75 - Math.abs(e) * 0.35), mul(q.dir, 0.4)), add(mul(side, e * 0.85), mul(rng.dir(), 0.1)))), len = H * rng.range(0.02, 0.036) * (1.25 - s * 0.45) * (1 - Math.abs(e) * 0.3)
        glassTurned(m, mad(q.p, d, q.r * 0.4), d, len / 10, NEEDLE, { sides: 4, paint: v => m.flex(len * 0.12, v, ph + s * 0.3).skin(0.72, 1, 0.3).ink(v < 0.8 ? pal.backAt(tone + v * 0.7) : pal.tip).glow(lit ? pal.glow2 : pal.glow, (lit ? v ** 4 * 0.85 : v ** 6 * 0.25) * ctx.lit) })
      }
    }
  },
  /** Bare ribs: the skirt over them does the work. */
  skirt() {},
}

/** A conical glass skirt over one whorl, scalloped between the ribs, and a fringe of needles hanging from its edge. */
function skirt(ctx, m, base, L, sag, k, a0, ph) {
  const { pal, rng } = ctx, edge = (a, v) => { const sc = Math.abs(Math.cos((a - a0) * k / 2)) ** 0.6, r = base.r * 0.8 + L * v * (0.58 + 0.42 * sc); return [base.p[0] + Math.cos(a) * r, base.p[1] + base.r * 1.4 + L * (0.12 * v - sag * 0.45 * v * v) - L * 0.1 * (1 - sc) * v * v, base.p[2] + Math.sin(a) * r] }
  m.at().bind(base.flex, ph).root(base.p, UP); m.held = true
  surface(m, ctx.k(k * 12, 28), ctx.k(9, 5), (u, v) => edge(u * TAU, v), { loop: true, glass: true, paint: (u, v) => { const rib = Math.abs(Math.cos((u * TAU - a0) * k / 2)) ** 40; m.flex(L * 0.06, v, u).skin(0.82 - rib * 0.4, 1, 0.45).ink(v < 0.9 ? pal.backAt(0.05 + v * 0.6) : pal.rim).glow(pal.glow, (rib * 0.45 + smooth(0.88, 1, v) * 0.55) * ctx.lit) } })
  const n = ctx.count(k * 7)
  for (let i = 0; i < n; i++) { const u = (i + rng.range(-0.3, 0.3)) / n, p = edge(u * TAU, 1), len = L * rng.range(0.1, 0.22) * (0.6 + 0.4 * Math.abs(Math.cos((u * TAU - a0) * k / 2))); glassTurned(m, p, DOWN, len / 10, NEEDLE, { sides: 4, paint: v => m.flex(L * 0.06 + len * 0.3, 1, u).skin(0.9, 1, 0.3).ink(pal.discAt(0.6 + v * 0.4)).glow(pal.glow2, v ** 3 * 0.9 * ctx.lit) }) }
  m.held = false
}

/** Chimespires: a leader collared at every tier, whorls of branches with side sprays, glass on every tier and a glass spire on top. */
export function chimespire(ctx, m) {
  const { rng, g, pal, height: H } = ctx, kind = ctx.once('kind', r => r.weighted({ chimes: 3, brush: 3, skirt: 2 })), n = kind === 'skirt' ? Math.max(5, Math.round(g.rings * 0.62)) : Math.round(g.rings), r0 = H * g.girth, o = rng.range(0, 9), lean = rng.range(-1, 1) * g.lean * 0.08, wind = rng.range(0, TAU)
  const ys = Array.from({ length: n }, (_, j) => H * mix(g.skirt0, 0.9, (j / (n - 1)) ** g.space)), cone = y => clamp(1 - y / H) ** g.shape
  const collar = t => { let k = 0; for (const y of ys) k = Math.max(k, Math.exp(-(((t * H - y) / (r0 * 1.3)) ** 2))); return k }
  const axis = t => [lean * t * t * H + Math.sin(t * 3 + o) * H * 0.006, t * H, Math.cos(t * 2.3 + o) * H * 0.006]
  stock.roots(ctx, m, foot(r0 * 1.3))
  const trunk = wood(ctx, m, line(ctx.k(56, 18), axis), t => r0 * (1 - t * 0.93) * (1 + 1.1 * Math.exp(-t * 18)) * (1 + 0.32 * collar(t)), {
    sides: 14, bind: t => [t * 0.8, 0.1], skin: [0.25, 0.55], section: a => 1 + 0.035 * Math.sin(a * 9),
    color: (t, a, p) => { const k = collar(t), c = ctx.mark(pal.stemAt(0.05 + t * 0.85), p, t); return c.map((x, i) => mix(x * (0.82 + 0.18 * Math.sin(a * 9)), pal.rim[i], k * 0.55)) },
    glow: t => [pal.glow, collar(t) * 0.45 * ctx.lit],
  })
  ys.forEach((y, j) => {
    const base = trunk.at(y / H), k = Math.max(4, Math.round(g.whorl * mix(1, 0.7, j / n))), long = 1 + (kind === 'skirt' ? 0 : 0.18 * Math.sin(j * 2.1 + o)), L = H * g.spread * mix(0.08, 0.55, cone(y)) * long, a0 = (j * 0.5 / k) * TAU + o, rb = Math.max(base.r * 0.38, H * 0.0028), sag = (kind === 'skirt' ? mix(0.45, 1, g.droop) : g.droop) * (1 - j / n * 0.5)
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU + (kind === 'skirt' ? 0 : rng.range(-0.15, 0.15)), out = [Math.cos(a), 0, Math.sin(a)], l = L * (kind === 'skirt' ? 1 : rng.range(0.85, 1.12) * (1 + g.flag * Math.cos(a - wind))), N = ctx.k(14, 6), ph = i / k + j * 0.17
      const pts = line(N, t => add(add(base.p, mul(out, base.r * 0.5 + l * t)), [0, l * (0.12 * t - sag * 0.45 * t * t + Math.max(0, sag - 0.3) * 0.3 * t ** 4), 0]))
      const br = wood(ctx, m, pts, t => rb * (1 - t * 0.72) * (1 + 0.7 * Math.exp(-t * 12)), { sides: 7, bind: t => [base.flex + t * 0.3, ph], skin: [0.25, 0.5], color: (t, a, p) => ctx.mark(pal.stemAt(clamp(y / H * 0.8 + 0.1 + t * 0.15)), p, y / H) })
      TIER[kind](ctx, m, br, l, ph, 0)
      if (kind === 'skirt') continue
      // Side sprays, forward and a little down, so each tier reads as a full layer and not a row of sticks.
      const sprays = Math.max(2, Math.round(l / (H * 0.05)))
      for (let s = 0; s < sprays; s++) {
        const t0 = mix(0.22, 0.85, (s + 0.5) / sprays), q = br.at(t0), side = norm(cross(q.dir, UP)), sg = s % 2 ? 1 : -1, d = norm(add(add(mul(q.dir, 0.75), mul(side, sg * 0.7)), [0, -0.12 * g.droop, 0])), ll = l * 0.36 * (1.1 - t0 * 0.6) * rng.range(0.8, 1.15)
        const sp = wood(ctx, m, line(ctx.k(6, 4), t => add(mad(q.p, d, ll * t), [0, -ll * 0.18 * t * t * g.droop, 0])), t => q.r * 0.6 * (1 - t * 0.6), { sides: 5, bind: t => [q.flex + t * 0.12, ph], skin: [0.25, 0.5], color: (t, a, p) => ctx.mark(pal.stemAt(clamp(y / H * 0.8 + 0.2 + t * 0.2)), p, y / H) })
        TIER[kind](ctx, m, sp, ll, ph + s * 0.05, 1)
      }
    }
    if (kind === 'skirt') skirt(ctx, m, base, L * 1.02, sag, k, a0, j * 0.17)
  })
  // The spire: a tall clear crystal with a lit wick inside it.
  const tip = axis(1), s = H * 0.011 * g.spireSize
  m.at().bind(0.85, 0.1).root(tip, UP); m.held = true
  tube(m, [mad(tip, UP, -s * 2), mad(tip, UP, s * 6), mad(tip, UP, s * 12)], { sides: 6, radius: t => s * 0.22 * (1 - t * 0.6), paint: t => m.flex(s * 2, t, 0.1).skin(0.6, 0.8).ink(pal.tip).glow(pal.glow2, (0.6 + 0.4 * t) * ctx.lit) })
  glassTurned(m, mad(tip, UP, -s * 2.5), UP, s, SPIRE, { sides: 6, paint: v => m.flex(s * 2, v, 0.1).skin(0.92, 1, 0.5).ink(pal.discAt(0.4 + v * 0.6)).glow(pal.glow, (0.15 + v ** 2 * 0.5) * ctx.lit) })
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + o, d = norm([Math.cos(a), 0.8, Math.sin(a)]); glassTurned(m, mad(tip, UP, s * 0.5), d, s * 0.28, NEEDLE, { sides: 4, paint: v => m.flex(s, v, i / 6).skin(0.9, 1, 0.4).ink(pal.discAt(0.6 + v * 0.4)).glow(pal.glow2, v ** 3 * 0.9 * ctx.lit) }) }
  m.held = false; m.at()
}

/** A tail: a limb shingled with overlapping scales from root to tip, and the scales move with it. sw(t) is its own swing. */
function tail(ctx, m, pts, R, { bind, sw, tone = 0, lift = 0.25, glowSeam = 0.5, gap = 1 }) {
  const { pal, rng } = ctx
  const w = wood(ctx, m, pts, R, { sides: 10, bind, swing: sw, skin: [0.3, 0.6], color: t => pal.stemAt(0.25 + t * 0.4).map(x => x * 0.6), glow: t => [pal.glow, glowSeam * (0.4 + 0.6 * t) * ctx.lit] })
  const L = w.fs.length_, lod = 1 / Math.max(0.4, Math.sqrt(ctx.detail)), grid = ctx.detail < 0.5 ? 2 : 3; let s = 0, row = 0
  m.skin(0.35, 0.8, 0.45)
  while (s < L * 0.985) {
    const t = s / L, q = w.at(t), r = q.r, k = Math.max(4, Math.round(ctx.k(r / (ctx.height * 0.008) + 3, 4))), len = r * 1.7 + ctx.height * 0.005, W = TAU * r / k * 0.85, [fl, ph] = bind(t), swing = sw(t)
    for (let j = 0; j < k; j++) {
      const a = (j + (row % 2) * 0.5) / k * TAU, nrm = norm(add(mul(q.x, Math.cos(a)), mul(q.z, Math.sin(a)))), tan = cross(q.dir, nrm), base = add(q.p, mul(nrm, r * 0.88)), up = mul(q.dir, 1), lf = lift * (0.6 + 0.4 * rng.next())
      m.root(base, nrm, true).bind(fl, ph).flex(swing[0], swing[1], swing[2])
      surface(m, grid, grid, (u, v) => { const x = (u - 0.5) * 2, wd = W * Math.sin(Math.PI * (0.18 + v * 0.82)) ** 0.55 * (1 - v * 0.55), h = len * v; return add(add(base, mul(up, h)), add(mul(tan, x * wd * 0.5), mul(nrm, r * 0.1 + lf * len * v * v - Math.abs(x) ** 2 * wd * 0.18))) }, { thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2, edge = smooth(0.6, 1, Math.max(x, v)); m.ink(pal.backAt(clamp(tone + 0.15 + v * 0.45 + t * 0.25)).map(c => c * (0.7 + 0.3 * v)), 0.55 + 0.45 * v).glow(pal.glow2, edge * v * 0.35 * ctx.lit) } })
    }
    s += len * 0.72 * gap * lod; row++
  }
  return w
}

/** Scaletails: a ringed column, whorls of scaled arms that run out level and curl up into tight spirals, like tails. */
export function scaletail(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ young: 3, old: 3, candelabra: 2 })), r0 = H * g.girth, o = rng.range(0, 99), lean = rng.range(-1, 1) * 0.03
  const lo = { young: 0.18, old: 0.62, candelabra: 0.4 }[plan], n = Math.round(g.rings * (plan === 'old' ? 0.6 : 1)), ys = Array.from({ length: n }, (_, j) => H * mix(lo, 0.93, n > 1 ? (j / (n - 1)) ** 0.85 : 1))
  const axis = t => [lean * H * t * t + Math.sin(t * 4 + o) * r0 * 0.3, t * H, Math.cos(t * 3 + o) * r0 * 0.3]
  stock.roots(ctx, m, foot(r0 * 1.2))
  const trunk = wood(ctx, m, line(ctx.k(44, 16), axis), t => r0 * (1 - t * 0.8) * (1 + 0.7 * Math.exp(-t * 18)), { sides: 16, bind: t => [t * 0.7, 0.1], skin: [0.25, 0.35], color: (t, a, p) => { const ringy = smooth(0.7, 1, Math.sin(p[1] / r0 * 3.1 + noise(a + o, p[1] / r0, 0) * 1.2)); return ctx.mark(pal.stemAt(0.05 + t * 0.6), p, t).map((x, i) => mix(x, pal.base[i] * 0.4, ringy * 0.7)) } })
  const curl = g.curl, gap = Math.max(1, n * g.whorl * g.spread * 0.8 / 16)
  // One scaled arm: a little down, then up and over into a spiral in a plane rolled by roll about its heading; steps shorten as it tightens.
  const coil = (p0, out, l, rb, rise, turns, roll, droop, ph, f0, top) => {
    const N = ctx.k(40, 16), U = norm(rotate(UP, out, roll)), side = norm(cross(out, U)), pts = [p0]; let p = p0
    for (let s = 1; s <= N; s++) { const t = s / N, th = -droop + rise * smooth(0.2, 0.65, t) + turns * TAU * smooth(0.55, 1, t) ** 1.6, step = l / N * (1.15 - 0.55 * smooth(0.5, 1, t)); p = add(p, add(mul(out, Math.cos(th) * step), mul(U, Math.sin(th) * step))); p = add(p, mul(side, Math.sin(t * 5 + ph * 9) * step * 0.12)); pts.push(p) }
    const w = tail(ctx, m, pts, t => rb * (1 - t * 0.82) * (1 + 0.5 * Math.exp(-t * 12)), { bind: t => [f0 + t * 0.3, ph], sw: t => [l * 0.12, t, ph], tone: top * 0.2, lift: g.scaleLift, gap })
    const e = pts[N], d = norm(sub(e, pts[N - 1]))
    m.at().bind(f0 + 0.3, ph).flex(l * 0.12, 1, ph); turned(m, mad(e, d, -rb * 0.1), d, rb * 0.22, PROFILES.spine, { sides: 5, paint: v => m.skin(0.6, 0.9, 0.4).ink(pal.tip).glow(pal.glow2, (0.4 + v * 0.55) * ctx.lit) })
    return w
  }
  ys.forEach((y, j) => {
    const base = trunk.at(y / H), k = Math.round(g.whorl), a0 = j * 0.6 + o, top = y / H, L = H * g.spread * (plan === 'young' ? mix(0.75, 0.25, (j / Math.max(1, n - 1))) : plan === 'old' ? mix(0.7, 0.45, j / Math.max(1, n - 1)) : 0.55)
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU + rng.range(-0.15, 0.15), out = [Math.cos(a), 0, Math.sin(a)], l = L * rng.range(0.8, 1.15), ph = i / k + j * 0.19, rb = Math.max(base.r * 0.55, H * 0.0085)
      const arm = coil(mad(base.p, out, base.r * 0.5), out, l, rb, plan === 'candelabra' ? 1.5 : 1.15, curl * rng.range(0.8, 1.2) * (plan === 'candelabra' ? 0.55 : 1), rng.range(-0.8, 0.8), rng.range(0.05, 0.2), ph, base.flex, top)
      // Side tails off the upper flank of each arm, smaller and curled their own way.
      for (let b = 0, nb = rng.int(1, 2); b < nb; b++) { const t = rng.range(0.22, 0.55), q = arm.at(t), side = norm(add(cross(q.dir, UP), [0, 0, 0])), sg = rng.sign(), d = norm(add(add(mul(q.dir, 0.6), mul(side, sg * 0.75)), [0, 0.25, 0])); coil(q.p, d, l * rng.range(0.32, 0.48), q.r * 0.7, 0.9, curl * rng.range(0.7, 1.3), rng.range(-1.2, 1.2), 0.1, ph + 0.3, q.flex, top) }
    }
  })
  // The leader ends in a tight cone of scales of its own.
  const tp = axis(1), cn = line(ctx.k(12, 6), t => add(tp, [0, t * H * 0.06, 0]))
  tail(ctx, m, [axis(0.96), ...cn], t => r0 * 0.25 * (1 - t * 0.9), { bind: t => [0.7 + t * 0.1, 0.1], sw: t => [H * 0.01, t, 0.1], tone: 0.3, lift: 0.4 })
  m.at()
}

const BONE = [0.74, 0.7, 0.62]
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
/** A foxtail: a crooked live twig packed all round with fine lit needles, densest at the end. */
function foxtail(ctx, m, q, d, L, ph) {
  const { rng, pal } = ctx, pts = walk(q.p, d, L, ctx.k(8, 5), (e, t) => add(steer(e, UP, 0.12), mul(rng.dir(), 0.12))), n = ctx.count(Math.round(L / (ctx.height * 0.0011))) + 8, A = L * 0.2
  m.at().bind(q.flex, q.phase).root(q.p, d); m.held = true
  tube(m, pts, { sides: 5, radius: t => q.r * 0.5 * (1 - t * 0.6), paint: t => m.flex(A, t, ph).skin(0.3, 0.4).ink(pal.stemAt(0.3 + t * 0.4)).glow() })
  for (let i = 0; i < n; i++) { const t = Math.sqrt(rng.range(0.04, 1)), j = t * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(j)), p = add(pts[k], mul(sub(pts[k + 1], pts[k]), j - k)), dir = norm(sub(pts[k + 1], pts[k])), out = around(dir, rng.range(0, TAU)), nd = norm(add(add(out, mul(dir, 0.6)), [0, 0.2, 0])), len = ctx.height * rng.range(0.016, 0.03)
    turned(m, p, nd, len / 14, [[1, 0], [0.7, 7], [0.35, 12], [0, 14]], { sides: 3, paint: v => m.flex(A, t, ph).skin(0.55, 0.5).ink(pal.leafAt(0.25 + v * 0.6)).glow(v > 0.75 ? pal.glow2 : pal.glow, v ** 3 * 0.75 * ctx.lit) }) }
  m.held = false
}

/** Bonepines: twisted, fluted, bone-white dead wood with broken snags, and one living strip of bark winding up it to a few live limbs. */
export function bonepine(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ krummholz: 3, spire: 3, split: 2 })), r0 = H * g.girth, o = rng.range(0, 99), tw = g.twist * rng.sign(), flutes = rng.int(6, 11), wide = g.strip, a0 = rng.range(0, TAU)
  const bone = BONE.map((c, i) => mix(c, pal.rim[i], 0.2)), live = pal.stemAt(0.35)
  const fl = (a, t) => 1 - 0.22 * Math.abs(Math.cos(a * flutes / 2)) ** 1.4 + 0.12 * smooth(wide, wide * 0.4, Math.abs(wrap(a - a0)))
  const skin = (t, a, p) => { const s = smooth(wide, wide * 0.6, Math.abs(wrap(a - a0))), grain = Math.abs(Math.cos(a * flutes / 2)) ** 1.4, crack = smooth(0.06, 0, Math.abs(noise(a * 3 + o, p[1] / r0 * 1.5, 0))), c = bone.map((x, i) => x * (0.62 + 0.38 * (1 - grain)) * (1 - crack * 0.5)); return c.map((x, i) => mix(x, ctx.mark(live, p, t)[i] * (0.7 + 0.3 * noise(a * 6, p[1] / r0 * 6, 2)), s)) }
  const lit = (t, a) => { const e = Math.abs(wrap(a - a0)); return [pal.glow, (smooth(wide * 1.05, wide * 0.8, e) * smooth(wide * 0.3, wide * 0.75, e) * 0.9 + smooth(wide * 0.5, 0, e) * 0.3) * ctx.lit] }
  // The trunk: contorted, leaning with the wind, the strip on the lee side.
  const lean = { krummholz: rng.range(0.5, 0.8), spire: rng.range(0.05, 0.2), split: rng.range(0.15, 0.35) }[plan], la = rng.range(0, TAU), dir = [Math.cos(la), 0, Math.sin(la)], side = [-dir[2], 0, dir[0]], tall = plan === 'krummholz' ? 0.55 : 0.95
  const axis = t => add(add(mul(dir, Math.sin(lean) * H * t * (plan === 'krummholz' ? 1.2 : 0.8) + Math.sin(t * 4 + o) * H * 0.04), mul(side, Math.sin(t * 3.3 + o * 2) * H * 0.05)), [0, H * tall * t * (1 - (plan === 'krummholz' ? 0.35 * t : 0)), 0])
  flares(ctx, m, [0, 0, 0], r0 * 0.8, rng.int(4, 6), t => bone.map(x => x * (0.75 + 0.25 * t)), { reach: [1.2, 2.2] })
  const R = t => r0 * (1 - t * 0.78) * (1 + 0.9 * Math.exp(-t * 9)) * (1 + 0.12 * Math.sin(t * 13 + o))
  const trunk = wood(ctx, m, line(ctx.k(48, 18), axis), R, { sides: flutes * 5, twist: tw, section: fl, bind: t => [t * 0.6, 0.1], skin: [0.15, 0.55], color: skin, glow: lit, cap: 'point' })
  // A point on the strip at t: the twist turns the strip with the grain.
  const strip = t => trunk.out(t, a0 + tw * t, 1.05)
  const snag = (q, d, L, r, ph, broken = true) => { const wq = rng.range(0, 9), pts = walk(q.p, d, L, ctx.k(14, 7), (e, t) => add(steer(e, UP, 0.05), add(mul(rng.dir(), 0.22), mul(around(e, wq + t * 9), 0.15)))), f2 = rng.int(5, 8), t2 = rng.range(1.5, 4) * rng.sign(); return wood(ctx, m, pts, t => r * (1 - t * (broken ? 0.45 : 0.85)) * (1 + 0.15 * Math.sin(t * 17 + wq)), { sides: f2 * 3, twist: t2, section: (a, t) => (1 - 0.22 * Math.abs(Math.cos(a * f2 / 2)) ** 1.4) * (broken && t > 0.97 ? 0.75 + 0.5 * noise(a * 2 + wq, 0, 0) : 1), bind: t => [q.flex + t * 0.2, ph], skin: [0.15, 0.55], color: (t, a, p) => bone.map(x => x * (0.65 + 0.35 * (1 - Math.abs(Math.cos(a * f2 / 2)) ** 1.4)) * (broken && t > 0.95 ? 0.7 : 1)), cap: broken ? 'none' : 'point' }) }
  // Dead limbs: thrown out, broken off, a few forking into spikes.
  for (let i = 0, n = Math.round(g.snags); i < n; i++) { const t = rng.range(0.25, 0.92), a = a0 + Math.PI + rng.range(-1.6, 1.6), q = trunk.out(t, a + tw * t, 0.6), d = norm(add(add(q.n, mul(q.dir, 0.6)), [0, 0.3, 0])), w = snag(q, d, H * rng.range(0.15, 0.38), q.r * 0.6 * 0.45 + R(t) * 0.25, i * 0.2); if (rng.chance(0.5)) { const s = w.at(rng.range(0.4, 0.7)); snag(s, norm(add(s.dir, mul(rng.dir(), 0.8))), H * rng.range(0.08, 0.16), s.r * 0.6, i * 0.2 + 0.1) } }
  if (plan === 'split') { const q = trunk.at(0.35), d = norm(add(mul(q.dir, 0.5), mul(side, -0.9))); snag(q, d, H * 0.55, q.r * 0.7, 0.4, false) }
  // The living limbs leave from the strip near the top, and carry the foxtails.
  const nl = Math.round(g.living)
  for (let i = 0; i < nl; i++) {
    const t = mix(0.5, 0.9, nl > 1 ? i / (nl - 1) : 0.7), q = strip(t), d = norm(add(add(q.n, mul(q.dir, 0.4)), [0, 0.35, 0])), L = H * rng.range(0.25, 0.42), ph = 0.3 + i * 0.17
    const lb = wood(ctx, m, walk(q.p, d, L, ctx.k(10, 5), (e, s) => add(steer(e, norm(add(d, [0, 0.4, 0])), 0.1), mul(rng.dir(), 0.15))), s => R(t) * 0.35 * (1 - s * 0.6), { sides: 8, bind: s => [q.flex + s * 0.3, ph], skin: [0.3, 0.4], color: (s, a, p) => ctx.mark(live, p, s), glow: s => [pal.glow, 0.25 * ctx.lit] })
    for (let k = 0, nf = rng.int(7, 12); k < nf; k++) { const s = mix(0.25, 1, k / Math.max(1, nf - 1)), w = lb.at(s), fd = norm(add(around(w.dir, rng.range(0, TAU)), mul(w.dir, 0.8))); foxtail(ctx, m, w, fd, H * g.foxtail * rng.range(0.7, 1.2), ph + k * 0.05) }
  }
  m.at()
}

/** One column of a Stackcypress: a lit spindle threaded with discs whose radii make a flame, alternate discs turning opposite ways. */
function stack(ctx, m, base, d0, Hc, R, o, ph, f0) {
  const { rng, pal, height: H } = ctx, bend = norm(add(d0, mul(ctx.drift, 0.04))), sway = rng.range(0, 9), axis = t => add(add(base, mul(bend, Hc * t)), mul(ctx.drift, Math.sin(t * 2.4 + sway) * Hc * 0.015 + t * t * Hc * 0.03))
  const sp = wood(ctx, m, line(ctx.k(30, 12), axis), t => R * 0.12 * (1 - t * 0.6) * (1 + 1.5 * Math.exp(-t * 25)) + H * 0.002, { sides: 8, bind: t => [f0 + t * 0.7, ph], skin: [0.4, 0.6], color: t => t < 0.1 ? pal.stemAt(t * 3) : pal.discAt(0.1 + t * 0.3), glow: t => [pal.glow, smooth(0.06, 0.15, t) * (0.5 + 0.3 * t) * ctx.lit], cap: 'point' })
  const prof = t => Math.sin(Math.PI * Math.min(1, t ** o.belly * 0.98 + 0.02)) ** 0.85 * (1 - 0.15 * t), gap = H * o.gap
  let y = Hc * o.skirt, i = 0
  while (y < Hc * 0.985) {
    const t = y / Hc, q = sp.at(t), r = R * prof(t) * (1 + 0.06 * Math.sin(i * 1.7 + sway)), sg = i % 2 ? 1 : -1, rot = i * o.step, lobes = o.lobes, f = { o: q.p, y: q.dir, x: q.x, z: q.z }, tone = rng.range(-0.06, 0.06)
    if (r > H * 0.004) {
      const shape = (u, v) => { const a = u * TAU + rot, k = o.kind === 'stars' ? 0.62 + 0.38 * Math.abs(Math.cos(a * lobes / 2)) ** 0.6 : 1 + 0.07 * Math.cos(a * lobes), rr = (q.r * 0.8 + (r - q.r * 0.8) * v) * k, h = (o.kind === 'bowls' ? 0.28 * v * v * sg : 0) * r - o.droop * v * v * r + (o.kind === 'gills' ? 0.07 * r * Math.sin(a * o.waves) * v * v : 0); return [Math.cos(a) * rr, h, Math.sin(a) * rr] }
      m.at(f, 1).root([0, 0, 0], [0, 1, 0]).bind(q.flex, q.phase); m.held = true
      surface(m, ctx.k(o.kind === 'stars' ? lobes * 8 : 40, 16), ctx.k(4, 2), shape, { loop: true, thin: true, paint: (u, v) => { const a = u * TAU, rib = Math.abs(Math.cos(a * o.ribs / 2)) ** 30 * smooth(0.3, 0.7, v), rim = smooth(0.92, 1, v), c = mix(0.05, 0.6, v ** 1.5); m.flex(r * 0.22, v, sg > 0 ? u : 1 - u).skin(0.45, 0.6, 0.2).ink((v < 0.9 ? pal.stemAt(clamp(c + tone + t * 0.25)) : pal.rim).map(x => x * (0.55 + 0.45 * v)), 0.45 + 0.55 * v).glow(pal.glow2, (rib * 0.2 + rim * 0.45) * ctx.lit) } })
      for (let b = 0, nb = i % 2 ? 0 : ctx.count(Math.round(r / (H * 0.008))) + 3; b < nb; b++) { const u = (b + 0.5) / nb, a = u * TAU + rot, p = shape(u, 1), dd = norm([Math.cos(a), 0.4 - o.droop * 0.8, Math.sin(a)]); turned(m, p, dd, H * 0.0032, PROFILES.bead, { sides: 5, paint: v => m.flex(r * 0.22, 1, sg > 0 ? u : 1 - u).skin(0.7, 0.8).ink(pal.nubAt(0.4 + v * 0.6)).glow(pal.glow2, v * 0.5 * ctx.lit) }) }
      m.held = false; m.at()
    }
    y += gap * (0.75 + 0.5 * prof(t)); i++
  }
  return sp
}

/** Stackcypresses: narrow flames of stacked discs, alone, in pairs, or branching like a candelabra from one foot. */
export function stackcypress(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ flame: 4, twin: 2, candelabra: 2 })), R = H * g.width, o = ctx.once('disc', r => ({ kind: r.weighted({ plates: 3, stars: 2, bowls: 2, gills: 2 }), lobes: r.int(5, 9), ribs: r.int(12, 24), waves: r.int(4, 8), step: r.range(0.2, 0.6), droop: r.range(0, 0.25), belly: r.range(0.5, 0.9), gap: 0, skirt: 0 }))
  o.gap = g.gap; o.skirt = g.skirt
  flares(ctx, m, [0, 0, 0], R * 0.12 + H * 0.004, rng.int(4, 6), t => pal.stemAt(0.05 + t * 0.15), { reach: [2, 4] })
  const lean = rng.range(0, 0.05), la = rng.range(0, TAU), up = [Math.cos(la) * lean, 1, Math.sin(la) * lean]
  if (plan === 'flame') stack(ctx, m, [0, 0, 0], norm(up), H, R, o, 0.1, 0)
  else if (plan === 'twin') { const n = rng.int(2, 3); for (let i = 0; i < n; i++) { const a = la + i / n * TAU, b = [Math.cos(a) * R * 0.35, 0, Math.sin(a) * R * 0.35], h = H * (i ? rng.range(0.55, 0.85) : 1); stack(ctx, m, b, norm([Math.cos(a) * 0.08, 1, Math.sin(a) * 0.08]), h, R * (i ? 0.8 : 1), o, i * 0.3, 0) } }
  else {
    const trunk = stack(ctx, m, [0, 0, 0], norm(up), H, R * 0.9, o, 0.1, 0), n = rng.int(2, 4)
    for (let i = 0; i < n; i++) { const t = rng.range(0.08, 0.2), q = trunk.at(t), a = la + i / n * TAU + rng.range(-0.3, 0.3), out = [Math.cos(a), 0, Math.sin(a)], reach = R * rng.range(1.2, 1.8), arm = line(ctx.k(10, 5), s => add(q.p, add(mul(out, reach * Math.sin(s * 1.4)), [0, reach * (1 - Math.cos(s * 1.4)) * 0.9, 0]))), e = arm[arm.length - 1]
      wood(ctx, m, arm, s => H * 0.006 * (1 - s * 0.3), { sides: 7, bind: s => [q.flex + s * 0.1, i * 0.3], skin: [0.5, 0.7], color: s => pal.discAt(0.15 + s * 0.2), glow: () => [pal.glow, 0.5 * ctx.lit] })
      stack(ctx, m, e, UP, (H - e[1]) * rng.range(0.55, 0.8), R * rng.range(0.6, 0.8), { ...o, skirt: 0.02 }, i * 0.3 + 0.2, q.flex + 0.1) }
  }
  m.at()
}

/** A cushion of small cupped leathery leaves, packed over a dome facing out. */
function cushion(ctx, m, q, c, R, ph) {
  const { pal, rng } = ctx, n = ctx.count(Math.round(40 + R / ctx.height * 1400)), shell = d => add(c, mul([d[0], d[1] * 0.9, d[2]], R * (1 + 0.12 * noise(d[0] * 3, d[1] * 3, d[2] * 3 + ph * 9))))
  // A dark, solid heart the scales are shingled on, wrapped round the twig's end, so the cushion grows from the twig rather than
  // hanging round it. The scales ride it: as it swells they move out with it, and only their tips flutter.
  m.at().bind(q.flex, q.phase)
  surface(m, ctx.k(20, 10), ctx.k(12, 6), (u, v) => { const a = u * TAU, b = v * Math.PI, d = [Math.cos(a) * Math.sin(b), -Math.cos(b), Math.sin(a) * Math.sin(b)]; return mad(c, sub(shell(d), c), 0.94) }, { loop: true, paint: (u, v) => m.root(c, UP, false).flex(0).skin(0.3, 0.2).ink(pal.leafAt(0.05 + v * 0.1).map(x => x * 0.35), 0.3).glow() })
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + 0.5) / n * 1.75, rr = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, d = norm([Math.cos(a) * rr, y, Math.sin(a) * rr]), p = shell(d), s = R * rng.range(0.26, 0.36), side = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : UP)), up = cross(side, d), tone = rng.range(-0.1, 0.1)
    m.root(p, d, true)
    surface(m, 3, 2, (u, v) => { const x = (u - 0.5) * 2, w = s * 0.5 * Math.sin(Math.PI * Math.min(1, 0.15 + v * 0.9)), z = -(x * x) * w * 0.4 + v * s * 0.15; return add(add(add(p, mul(up, (v - 0.3) * s)), mul(side, x * w)), mul(d, z)) }, { thin: true, paint: (u, v) => m.flex(R * 0.2, v, ph).skin(0.4, 0.6).ink(pal.leafAt(clamp(0.25 + tone + v * 0.4 + d[1] * 0.15)), 0.5 + 0.5 * (d[1] * 0.5 + 0.5)).glow(pal.glow, smooth(0.8, 1, v) * 0.15 * ctx.lit) })
  }
}

/** Pillar giants: one colossal smooth column hollowed into lit rooms that open through its sides, and far above, a small crown. */
export function pillargiant(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ pillar: 3, gallery: 2, crowned: 2 })), R0 = H * g.girth, top = H * g.bole, o = rng.range(0, 99), flutes = rng.int(5, 9), lean = rng.range(-1, 1) * 0.015
  const cx = y => lean * y + Math.sin(y / H * 3 + o) * R0 * 0.08, cz = y => Math.cos(y / H * 2.3 + o) * R0 * 0.08, Rr = y => R0 * (1 - 0.32 * (y / top)) * (1 + 0.9 * Math.exp(-y / R0 * 1.4))
  // Rooms: tall hollows just inside the skin, each breaking out through one side.
  const nh = Math.round(g.hollows * (plan === 'gallery' ? 1.6 : 1)), rooms = []
  for (let i = 0; i < nh; i++) { const y = top * mix(0.06, 0.8, (i + rng.range(0.2, 0.8)) / nh), a = i * 2.4 + rng.range(-0.4, 0.4) + o, r = Rr(y) * rng.range(0.42, 0.56), into = Rr(y) * rng.range(0.78, 0.9), h = r * rng.range(2.8, 4.2); rooms.push({ c: [cx(y) + Math.cos(a) * into, y, cz(y) + Math.sin(a) * into], r, a, h, floor: y - h * 0.5, ceil: y + h * 0.5 }) }
  const sdf = (x, y, z) => {
    const dx = x - cx(y), dz = z - cz(y), a = Math.atan2(dz, dx), rad = Rr(Math.max(0, y)) * (1 + 0.035 * Math.cos(a * flutes) + 0.015 * noise(a * 3 + o, y / R0 * 0.8, 0)), body = smax(Math.hypot(dx, dz) - rad, y - top, R0 * 0.3)
    let d = body
    for (const q of rooms) { const yy = Math.min(Math.max(y, q.floor + q.r), q.ceil - q.r), cap = Math.hypot(x - q.c[0], y - yy, z - q.c[2]) - q.r, cav = Math.max(cap, q.floor - y); d = smax(d, -cav, q.r * 0.2) }
    return Math.max(d, -y)
  }
  const box = R0 * 2.4
  flares(ctx, m, [cx(0), 0, cz(0)], R0 * 0.8, rng.int(5, 8), t => pal.stemAt(0.08 + t * 0.1), { reach: [1.2, 2] })
  // Blocks deep inside the wood or well clear of it need no real field: a constant does.
  const near = (x, y, z, B) => { const rr = Math.hypot(x - cx(y), z - cz(y)), rad = Rr(Math.max(0, y)); if (y - B > top + R0 * 0.5 || rr - B > rad * 1.15) return null; if (rr + B < rad * 0.8 && y - B > R0 && y + B < top - R0 && rooms.every(q => Math.hypot(x - q.c[0], y - Math.min(Math.max(y, q.floor), q.ceil), z - q.c[2]) > q.r + B * 1.2)) return () => -R0 * 0.3; return sdf }
  implicit(m.at(), { min: [-box, 0, -box], max: [box, top + R0, box], cell: R0 / (ctx.detail > 0.75 ? 10 : ctx.detail > 0.3 ? 6.5 : 4.5), near, write(x, y, z, nx, ny, nz) {
    const rr = Math.hypot(x - cx(y), z - cz(y)), inside = smooth(0.88, 0.7, rr / Rr(y)), t = clamp(y / H), p = [x, y, z], scale = smooth(0.25, 0.55, noise(x / R0 * 2.2 + o, y / R0 * 1.4, z / R0 * 2.2))
    const c = ctx.mark(pal.stemAt(0.12 + t * 0.5), p, t).map((v, i) => v * (0.8 + 0.22 * scale)), warm = pal.discAt(0.3 + 0.5 * smooth(-0.5, 0.8, ny))
    m.skin(0.2, 0.3 + inside * 0.4).root([cx(y), y, cz(y)], [0, 1, 0], false).bind(t * 0.25, 0.1).flex(0).ink(c.map((v, i) => mix(v, warm[i], inside)), ctx.ground(p) * (1 - inside * 0.3)).glow(pal.glow, inside * 0.55 * ctx.lit)
  } })
  // What lives in the rooms: lit threads from the ceilings, glowing knobs on the floors, little brackets on the walls.
  rooms.forEach((q, i) => {
    const ceil = q.ceil - q.r * 0.15, floor = q.floor, f = clamp(q.c[1] / H) * 0.25
    for (let k = 0, n = ctx.count(rng.int(4, 9)); k < n; k++) { const a = rng.range(0, TAU), s = rng.range(0, 0.55) * q.r, p = [q.c[0] + Math.cos(a) * s, ceil * 0.98 + q.c[1] * 0.02, q.c[2] + Math.sin(a) * s], L = (ceil - floor) * rng.range(0.25, 0.65), A = L * 0.2, ph = i * 0.2 + k * 0.05
      m.at().bind(f, 0.1).root(p, DOWN); m.held = true; tube(m, [p, mad(p, DOWN, L * 0.5), mad(p, DOWN, L)], { sides: 4, radius: () => H * 0.0016, paint: t => m.flex(A, t, ph).skin(0.6, 0.5).ink(pal.threadAt(t)).glow(pal.glow, t * 0.4 * ctx.lit) }); turned(m, mad(p, DOWN, L), DOWN, H * 0.005, PROFILES.drop, { sides: 6, paint: () => m.flex(A, 1, ph).skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) }); m.held = false }
    for (let k = 0, n = ctx.count(rng.int(5, 12)); k < n; k++) { const a = rng.range(0, TAU), s = Math.sqrt(rng.next()) * q.r * 0.6, p = [q.c[0] + Math.cos(a) * s, floor + H * 0.002, q.c[2] + Math.sin(a) * s], k2 = H * rng.range(0.004, 0.009); m.at().bind(f, 0.1); turned(m, mad(p, UP, -k2), norm(add(UP, mul(rng.dir(), 0.3))), k2, PROFILES.nub, { sides: 6, paint: v => m.flex(0).skin(0.7, 0.8).ink(pal.nubAt(0.3 + v * 0.7)).glow(pal.glow2, (0.4 + v * 0.5) * ctx.lit) }) }
  })
  // The crown: a few massive limbs from the very top, forking once, cushions on their ends.
  const crownTop = [cx(top), top, cz(top)], nl = rng.int(4, 7), wide = H * g.crown * (plan === 'crowned' ? 1.4 : 1), cushions = []
  for (let i = 0; i < nl; i++) {
    const a = i / nl * TAU + rng.range(-0.3, 0.3), out = [Math.cos(a), 0, Math.sin(a)], d = norm(add(mul(out, 0.8), [0, rng.range(0.35, 0.8), 0])), l = wide * rng.range(0.7, 1.1), start = add(crownTop, [0, -R0 * 0.4, 0])
    const lb = wood(ctx, m, walk(start, d, l, ctx.k(12, 6), (e, s) => add(steer(e, norm(add(out, [0, 0.3, 0])), 0.08), mul(rng.dir(), 0.12))), s => R0 * 0.32 * (1 - s * 0.65), { sides: 12, bind: s => [0.25 + s * 0.35, i / nl], skin: [0.2, 0.3], color: (s, a2, p) => ctx.mark(pal.stemAt(0.55 + s * 0.3), p, 0.6) })
    for (let k = 0, nk = rng.int(3, 4); k < nk; k++) { const s = mix(0.4, 1, k / Math.max(1, nk - 1)), q = lb.at(s), d2 = norm(add(around(q.dir, rng.range(0, TAU)), [0, 0.5, 0])), l2 = l * rng.range(0.25, 0.4), e = mad(q.p, d2, l2); wood(ctx, m, [q.p, mad(q.p, d2, l2 * 0.5), e], s2 => q.r * 0.6 * (1 - s2 * 0.5), { sides: 8, bind: s2 => [q.flex + s2 * 0.2, i / nl], skin: [0.2, 0.3], color: () => pal.stemAt(0.75) }); const Rc = wide * rng.range(0.12, 0.17); cushions.push({ q: { ...q, p: e, flex: q.flex + 0.2 }, c: mad(e, UP, Rc * 0.55), R: Rc, ph: i / nl + k * 0.07 }) }
  }
  for (const c of cushions) cushion(ctx, m, c.q, c.c, c.R, c.ph)
  m.at()
}

/** Tierpines: a dead-straight leader, gear collars at every tier, and perfectly level combs that turn tier against tier. */
export function tierpine(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ pyramid: 4, stagger: 2, old: 2, column: 1 })), n = Math.round(g.rings), r0 = H * g.girth, o = rng.range(0, 99), lean = rng.range(0, 0.06), la = rng.range(0, TAU)
  const lo = plan === 'old' ? 0.5 : g.skirt0, ys = Array.from({ length: n }, (_, j) => H * mix(lo, 0.92, j / (n - 1))), k = Math.round(g.whorl), teeth = rng.int(10, 18)
  const axis = t => [Math.cos(la) * lean * H * t * t, t * H, Math.sin(la) * lean * H * t * t]
  stock.roots(ctx, m, foot(r0 * 1.1))
  const trunk = wood(ctx, m, line(ctx.k(40, 14), axis), t => r0 * (1 - t * 0.85) * (1 + 0.6 * Math.exp(-t * 20)), { sides: 14, bind: t => [t * 0.7, 0.1], skin: [0.2, 0.5], color: (t, a, p) => ctx.mark(pal.stemAt(0.05 + t * 0.7), p, t).map(x => x * (0.85 + 0.15 * Math.sin(p[1] / r0 * 4))) })
  const comb = ctx.once('comb', r => ({ teeth: r.int(18, 28), tooth: r.range(0.24, 0.36), up: r.range(0.02, 0.12), saw: r.int(3, 6) }))
  ys.forEach((y, j) => {
    const q = trunk.at(y / H), sg = j % 2 ? 1 : -1, top = 1 - y / H, a0 = j * Math.PI / k + o, L = H * g.spread * (plan === 'column' ? 0.45 : 1) * (plan === 'stagger' ? (j % 2 ? 0.65 : 1) : 1) * mix(0.18, 1, top ** g.shape), cr = q.r * 2.1 + H * 0.004
    // The collar: a ring with gear teeth, lit in the gaps.
    m.at().bind(q.flex, q.phase).root(q.p, UP); m.held = true
    surface(m, ctx.k(teeth * 6, 30), 6, (u, v) => { const a = u * TAU, b = v * TAU, gear = 1 + 0.25 * smooth(-0.2, 0.2, Math.cos(a * teeth + a0)), rr = cr * (1 + 0.4 * Math.cos(b) * gear), h = cr * 0.35 * Math.sin(b); return [q.p[0] + Math.cos(a) * rr, q.p[1] + h, q.p[2] + Math.sin(a) * rr] }, { loop: true, paint: (u, v) => { const gap = smooth(0.1, -0.3, Math.cos(u * TAU * teeth + a0)) * smooth(0.2, 1, Math.cos(v * TAU)); m.flex(cr * 0.2, 0.3, sg > 0 ? u : 1 - u).skin(0.2, 0.85, 0.5).ink(pal.backAt(0.15 + 0.3 * Math.cos(v * TAU)), 0.7).glow(pal.glow, gap * 0.8 * ctx.lit) } })
    m.held = false
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU, out = [Math.cos(a), 0, Math.sin(a)], side = [-out[2], 0, out[0]], ph = sg > 0 ? i / k : 1 - i / k, p0 = mad(q.p, out, cr * 0.9), A = L * 0.06
      const at = t => add(mad(p0, out, L * t), [0, L * comb.up * t * t, 0])
      m.at().bind(q.flex, q.phase).root(q.p, out); m.held = true
      tube(m, line(ctx.k(12, 6), at), { sides: 6, radius: t => (q.r * 0.4 + H * 0.002) * (1 - t * 0.7), paint: t => m.flex(A, t, ph).skin(0.25, 0.5).ink(pal.stemAt(clamp(y / H * 0.6 + 0.2 + t * 0.2))).glow() })
      // Teeth: flat saw-edged blades both sides, level, shorter towards the tip, lit at their points.
      const nt = ctx.count(comb.teeth) + 3
      for (let s = 0; s < nt; s++) for (const e of [-1, 1]) {
        const t = mix(0.06, 0.97, (s + 0.5) / nt), base = at(t), len = L * comb.tooth * (1.1 - t * 0.65), d = norm(add(mul(side, e), mul(out, 0.5))), w = len * 0.2, tone = (s % 2) * 0.06
        surface(m, 2, ctx.k(5, 3), (u, v) => { const x = (u - 0.5) * 2, wd = w * (1 - v) * (0.75 + 0.25 * Math.abs(Math.sin(v * comb.saw * Math.PI))), droop = -len * 0.06 * v * v; return add(add(mad(base, d, len * v), mul(cross(d, UP), x * wd)), [0, droop + Math.abs(x) * wd * 0.2, 0]) }, { thin: true, paint: (u, v) => m.flex(A, t, ph).skin(0.5, 0.55).ink(pal.leafAt(clamp(0.25 + tone + v * 0.5 + top * 0.15)), 0.6 + 0.4 * v).glow(pal.glow2, smooth(0.8, 1, v) * 0.55 * ctx.lit) })
      }
      turned(m, at(1), out, L * 0.012, PROFILES.bead, { sides: 6, paint: v => m.flex(A, 1, ph).skin(0.6, 0.9, 0.4).ink(pal.tip).glow(pal.glow2, (0.5 + v * 0.45) * ctx.lit) })
      m.held = false
    }
  })
  // The leader ends in a small lit bud of folded combs.
  const tp = axis(1); m.at().bind(0.7, 0.1).root(tp, UP); m.held = true
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + o, d = norm([Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5]); turned(m, tp, d, H * 0.004, [[1, 0], [1.2, 3], [0.6, 7], [0, 10]], { sides: 5, paint: v => m.flex(H * 0.01, v, i / 5).skin(0.5, 0.6).ink(pal.leafAt(0.5 + v * 0.4)).glow(pal.glow2, v * 0.8 * ctx.lit) }) }
  m.held = false; m.at()
}
