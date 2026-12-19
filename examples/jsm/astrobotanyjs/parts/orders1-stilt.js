// Stiltcrowns: a trunk held up on a cage of props or a few long legs, spiral tufts of sword leaves, knobbed globe fruit.
import { add, clamp, cross, curve, GOLDEN, lerp, mad, mix, mul, norm, perp, smooth, steer, sub, TAU } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { sphere } from './swell.js'
import { cord, hold, mixc, pathAt, scale } from './orders1.js'

/** A prop: leaves the trunk at q, arches out and plants itself at `foot`, splitting into toes there. bf: sway where it leaves the trunk. */
export function prop(ctx, m, q, foot, r, { bf = 0, phase = 0, toes = 0, knee = 0, glow = 0.5 } = {}) {
  const { pal, rng } = ctx, out = norm([foot[0] - q[0], 0, foot[2] - q[2]]), h = q[1] - foot[1], R = Math.hypot(foot[0] - q[0], foot[2] - q[2])
  const P1 = add(q, add(mul(out, R * (0.35 + knee * 0.3)), [0, h * (0.08 + knee * 0.35), 0])), P2 = add(foot, add(mul(out, -R * 0.08), [0, h * (0.45 - knee * 0.15), 0])), pts = curve([q, P1, P2, foot], ctx.k(22, 9)), n = pts.length - 1
  const bands = rng.range(18, 32), at = pathAt(pts)
  m.at()
  tube(m, pts, { keepRoot: true, sides: ctx.sides(9), cap: toes ? 'round' : 'point', radius: t => r * (1.25 - 0.45 * t + 0.6 * smooth(0.12, 0, t)) * (1 + 0.08 * smooth(0.4, 1, Math.sin(t * bands * TAU))) * (toes ? 1 : 1 + 0.5 * smooth(0.85, 1, t)), paint: (t, a, p) => {
    const k = smooth(0.4, 1, Math.sin(t * bands * TAU)), tip = smooth(0.8, 1, t)
    m.root(at(t), [0, 1, 0], false).bind(bf * (1 - t) ** 2, phase).flex(0).skin(0.25, 0.45).ink(ctx.mark(mixc(mixc(pal.stemAt(0.25 + (1 - t) * 0.35), pal.rim, k * 0.2), pal.nubAt(0.6), tip * 0.5), p, 0.2), ctx.ground(p) * (0.7 + 0.3 * (1 - k))).glow(pal.glow, tip * glow * ctx.lit)
  } })
  if (toes) for (let i = 0; i < toes; i++) { // where a leg meets the ground it splits into rooting toes
    const a = Math.atan2(out[2], out[0]) + (i / Math.max(1, toes - 1) - 0.5) * 2.2 + rng.range(-0.2, 0.2), l = r * rng.range(4, 7), s = mad(foot, [0, 1, 0], r * 1.2), e = add(foot, [Math.cos(a) * l, r * 0.2, Math.sin(a) * l])
    tube(m, curve([s, add(lerp(s, e, 0.4), [0, r * 0.9, 0]), e], ctx.k(8, 4)), { sides: ctx.sides(6), cap: 'point', radius: t => r * 0.45 * (1 - t * 0.8), paint: (t, a2, p) => m.bind(0, 0).flex(0).skin(0.3, 0.5).ink(mixc(pal.stemAt(0.3), pal.nubAt(0.6), t), ctx.ground(p)).glow(pal.glow, t * glow * ctx.lit) })
  }
}

/** A trunk or branch as a tube with ring scars. bind from b0 to b1. */
export function limb(ctx, m, pts, r0, r1, { b0 = 0, b1 = 0.4, phase = 0, t0 = 0, t1 = 1, flare = 0, foot = false } = {}) {
  // A foot in the air ends in a blunt point, not an open ring.
  if (foot) pts = [mad(pts[0], norm(sub(pts[0], pts[1])), r0 * (1 + flare) * 0.6), ...pts]
  const { pal } = ctx, at = pathAt(pts), rings = ctx.rng.range(40, 70) * (t1 - t0)
  m.at()
  tube(m, pts, { keepRoot: true, sides: ctx.sides(12), radius: t => (foot && !t ? 0 : 1) * mix(r0, r1, t) * (1 + flare * smooth(0.15, 0, t)) * (1 + 0.05 * smooth(0.55, 1, Math.sin(t * rings * TAU))), paint: (t, a, p) => {
    const k = smooth(0.55, 1, Math.sin(t * rings * TAU)), T = mix(t0, t1, t)
    m.root(at(t), [0, 1, 0], false).bind(mix(b0, b1, t), phase).flex(0).skin(0.2, 0.4).ink(ctx.mark(mixc(pal.stemAt(0.2 + T * 0.7), scale(pal.base, 1.1), k * 0.35), p, T), ctx.ground(p) * (0.8 + 0.2 * (1 - k))).glow(pal.glow, k * ctx.veins * 0.4 * ctx.lit)
  } })
}

/**
 * A tuft of sword leaves in three twisting ranks, young ones upright in the middle, old ones arching and hanging.
 * c: the branch end, d: its heading. L: longest leaf. o: { n, W, droop, fold, teeth, edge, twist }.
 */
export function tuft(ctx, m, c, d, L, o, { phase = 0, bf = 0.5 } = {}) {
  const { pal, rng } = ctx, x0 = perp(d), z0 = cross(d, x0), step = TAU / 3 + o.twist
  m.at().bind(bf, phase)
  for (let i = 0; i < o.n; i++) {
    const age = i / (o.n - 1), a = i * step, out = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), el = mix(1.25, 0.12, age ** 0.8) + rng.range(-0.12, 0.12), l = L * mix(1, 0.55, age ** 2.5) * rng.range(0.85, 1.1), N = ctx.k(16, 7), pts = []
    let p = mad(c, d, -L * 0.015 * (1 - age)), e = norm(add(mul(out, Math.cos(el)), mul(d, Math.sin(el))))
    for (let k = 0; k <= N; k++) { pts.push(p); p = mad(p, e, l / N); e = steer(e, [0, -1, 0], o.droop * (0.4 + age) * 2.2 / N) }
    const side = norm(cross(norm(sub(pts[1], pts[0])), [0, 1, 0])), W = o.W * l, ph = phase + a / TAU * 0.3
    m.root(c, d)
    surface(m, ctx.k(4, 2), N, (u, v) => {
      const k = Math.round(v * N), q = pts[k], t = norm(sub(pts[Math.min(N, k + 1)], pts[Math.max(0, k - 1)])), s = norm(cross(t, cross(side, t))), up = cross(s, t), x = (u - 0.5) * 2
      const w = W * Math.sin(Math.PI * Math.min(1, v * 1.4 + 0.05)) ** 0.25 * (1 - v) ** 0.7 * (1 + (o.teeth ? 0.12 * Math.abs(x) * (Math.sin(v * 140) > 0.6 ? 1 : 0) : 0))
      return add(q, add(mul(s, x * w), mul(up, Math.abs(x) * w * o.fold)))
    }, { thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2, keel = 1 - smooth(0, 0.25, x); m.flex(l * 0.12, v, ph).skin(0.5, 0.6).ink(mixc(pal.leafAt(clamp(0.15 + v * 0.55 + age * 0.15)), pal.rim, keel * 0.25 + smooth(0.8, 1, x) * 0.3 * o.edge), 0.55 + 0.45 * v).glow(pal.glow, (keel * 0.25 + smooth(0.85, 1, x) * o.edge * 0.5) * v * ctx.lit) } })
  }
  m.at()
}

/** A globe of wedge-shaped keys, each capped with a knob; some keys ripen and light up. r radius, hung from the tip `from`, out by `off`. */
export function globe(ctx, m, from, r, o, { phase = 0, bf = 0.5, stalk = 1.2, off = [0, 0, 0] } = {}) {
  const { pal, rng } = ctx, c = add(add(from, off), [0, -r * (stalk + 1), 0]), seeds = [], gap = Math.sqrt(4 / o.keys) * 1.9, seed = rng.range(0, 40)
  sphere(o.keys, (d, i) => seeds.push({ d: norm(add(d, mul(rng.dir(), 0.08))), ripe: rng.chance(o.ripe), i }))
  const look = d => { let a = 9, b = 9, s; for (const q of seeds) { const e = Math.hypot(q.d[0] - d[0], q.d[1] - d[1], q.d[2] - d[2]); if (e < a) { b = a; a = e; s = q } else if (e < b) b = e } return { edge: clamp((b - a) / gap * 1.6), a: a / gap, s } }
  // A short stalk from the tip, then the globe, which swings from it as one body.
  const amp = r * 0.6
  hold(m, from, sub(c, from)).bind(bf, phase)
  tube(m, [from, add(add(from, mul(off, 0.6)), [0, -r * stalk * 0.5, r * 0.05]), add(c, [0, r * 0.9, 0])], { sides: ctx.sides(7), radius: t => r * (0.16 - 0.04 * t), paint: t => m.flex(amp, t * 0.5, phase).skin(0.3, 0.4).ink(pal.stemAt(0.7)).glow() })
  const nu = ctx.k(56, 18), nv = ctx.k(28, 10), memo = new Map()
  const at = (u, v) => { const k = Math.round(u * nu) % nu + Math.round(v * nv) * (nu + 1); let q = memo.get(k); if (!q) { const a = u * TAU, b = v * Math.PI, d = [Math.cos(a) * Math.sin(b), -Math.cos(b), Math.sin(a) * Math.sin(b)]; q = { d, ...look(d) }; q.h = r * (1 + o.cushion * smooth(0, 0.45, q.edge) + o.knob * Math.exp(-((q.a * 3.2) ** 2))); memo.set(k, q) } return q }
  surface(m, nu, nv, (u, v) => { const q = at(u, v); return add(c, mul(q.d, q.h)) }, { loop: true, paint: (u, v, p) => {
    const q = at(u, v), seam = 1 - smooth(0, 0.25, q.edge), cap = Math.exp(-((q.a * 3.2) ** 2)), n = fbm(p[0] / r * 2 + seed, p[1] / r * 2, p[2] / r * 2, 2), ripe = q.s.ripe ? 1 : 0
    const base = mixc(pal.nubAt(clamp(0.2 + n * 0.4 + q.edge * 0.3)), pal.tip, cap * 0.6), c2 = ripe ? mixc(base, pal.glow2, 0.35) : base
    m.flex(amp, 0.5 + v * 0.1, phase).skin(0.45, 0.75, 0.1).ink(scale(c2, 1 - seam * 0.6), 0.5 + 0.5 * (1 - seam)).glow(ripe ? pal.glow2 : pal.glow, (ripe ? 0.25 + cap * 0.6 : seam * 0.5 * o.seams) * ctx.lit)
  } })
  m.at()
}

/** A seedling that germinates while it hangs: a long green spindle, lit at its point, swinging from its branch. */
export function spindle(ctx, m, from, L, { phase = 0, bf = 0.5, tip } = {}) {
  const { pal, rng } = ctx, lean = [rng.range(-1, 1) * 0.06, -1, rng.range(-1, 1) * 0.06], nk = ctx.k(12, 6), pts = Array.from({ length: nk + 1 }, (_, i) => mad(from, norm(lean), L * i / nk))
  // It hangs from the branch tip on a thin stalk, not beside it in the air.
  if (tip) { m.at().bind(bf, phase); cord(m, [tip, add(lerp(tip, from, 0.5), [0, L * 0.04, 0]), from], () => L * 0.012, { sides: 4, cap: 'round', paint: () => m.flex(0).skin(0.3, 0.4).ink(pal.stemAt(0.6)).glow() }) }
  m.at().bind(bf, phase)
  tube(m, pts, { sides: ctx.sides(8), cap: 'point', radius: t => L * 0.035 * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95)) ** 0.7) * (1 + 0.6 * smooth(0.06, 0, t)), paint: t => m.flex(L * 0.35, t, phase).skin(0.45, 0.7).ink(t < 0.08 ? pal.nubAt(0.3) : pal.leafAt(0.25 + t * 0.5), 0.6 + 0.4 * t).glow(pal.glow2, smooth(0.8, 1, t) * 0.9 * ctx.lit) })
}
