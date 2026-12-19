// Lashers: long soft whips furred with stalked drops of lit glue, their tips still rolled like fiddleheads. They search the air, and
// curl in on whatever touches them (positive shyness, coil).
import { add, clamp, cross, curve, dist, dot, GOLDEN, mad, mix, mul, norm, rotate, smooth, sub, TAU } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { frames, PROFILES, tube, turned } from '../core/shapes.js'
import { implicit } from '../core/implicit.js'
import { blob } from './swell.js'
import { stalk } from './carnivore.js'

const UP = [0, 1, 0]
// A glue tentacle: a thin stalk and a glistening drop.
const TENT = [[0, -0.3], [0.3, 0], [0.2, 3.5], [0.16, 7.2], [0.55, 7.9], [0.78, 8.8], [0.58, 9.7], [0, 10.2]]

/** A path that leaves p along d, leans towards goal, and rolls its last part into a fiddlehead (curl turns, 0 for none). */
export function lashPath(ctx, p, d, L, { goal = UP, pull = 1.2, wob = 0.12, curl = 1.5, roll = 0.22, n = 40 } = {}) {
  const pts = [], q = ctx.rng.range(0, TAU), side = ctx.rng.sign(); let e = norm(d), k = null
  for (let i = 0; i <= n; i++) {
    const t = i / n; pts.push(p)
    const step = L / n * (t > 1 - roll ? mix(1, 0.45, (t - 1 + roll) / roll) : 1); p = mad(p, e, step)
    if (t < 1 - roll) e = norm(add(add(e, mul(sub(goal, mul(e, dot(goal, e))), pull / n)), [Math.cos(q + t * 9) * wob / n * 3, Math.sin(q * 1.7 + t * 6) * wob / n * 2, Math.sin(q + t * 9) * wob / n * 3]))
    else { k ??= norm(cross(e, side > 0 ? UP : [0, -1, 0])); e = norm(rotate(e, len3(k) ? k : [1, 0, 0], curl * TAU / (n * roll) * (0.4 + 1.6 * (t - 1 + roll) / roll))) }
  }
  return pts
}
const len3 = v => Math.hypot(v[0], v[1], v[2]) > 1e-6

/** One whip along pts, base radius w, drawn round one pivot at its foot. amp: how far the tip may drift; along(t) where a point is in
 *  its swing (0 at the foot); bind: the sway of what it stands on. Returns its frames. */
export function lash(ctx, m, pts, w, o, { amp, ph, along = t => t, bind = 0, tents = 1, to = 0.975 }) {
  const { pal, rng } = ctx, lit = ctx.lit, fs = frames(pts), L = fs.length_, R = t => w * (1 - 0.86 * t ** 0.75) * (1 + 0.07 * Math.sin(t * o.knots)), set = t => m.bind(bind, ph).flex(amp, along(t), ph)
  m.at().root(pts[0], fs[0].y); m.held = true
  tube(m, fs, { sides: ctx.sides(10), cap: 'point', radius: t => t > 0 ? R(t) : 0, paint: (t, a, p) => { set(t); const line = Math.max(0, Math.cos(a)) ** 16; m.skin(0.55, 0.6).ink(ctx.mark(pal.stemAt(0.12 + 0.85 * t).map((c, i) => mix(c, pal.rim[i], line * 0.35)), p, t), ctx.ground(p) * (0.75 + 0.25 * t)).glow(pal.glow, (line * 0.55 + 0.08) * smooth(0, 0.2, t) * lit) } })
  // Glue tentacles in a spiral down the whip, longest at its middle, short and crowded in the fiddlehead. Each stands on a ring
  // of the whip and takes that ring's swing, so the two move as one.
  const n = Math.round(ctx.count(o.tents * L / ctx.height) * tents)
  for (let j = 0; j < n; j++) {
    const t = mix(0.2, to, ((j + rng.next() * 0.6) / n) ** 0.85), f = fs[Math.round(t * (fs.length - 1))], a = j * GOLDEN * o.turn, side = norm(add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))), r = R(t)
    const l = w * o.tent * (0.35 + 0.9 * Math.sin(Math.PI * clamp(t * 1.1)) ** 0.6) * rng.range(0.75, 1.15), dir = norm(add(side, mul(f.y, o.rake)))
    turned(m, mad(f.o, side, r * 0.25), dir, l / 10.2, TENT, { sides: 4, paint: v => { set(f.t); const drop = smooth(0.62, 0.78, v); m.skin(0.6 + drop * 0.3, 0.6 + drop * 0.4, drop * 0.2).ink(drop ? pal.tip.map((c, i) => mix(pal.threadAt(v)[i], mix(c, pal.glow2[i], 0.55), drop)) : pal.threadAt(v * 0.8), 0.6 + 0.4 * v).glow(drop > 0.5 ? pal.glow2 : pal.glow, (drop * 0.9 + 0.05) * lit) } })
  }
  m.held = false; return fs
}

export function lasher(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ fountain: 3, broom: 2, candelabra: 3, arch: 2 })), a0 = rng.range(0, TAU), seed = rng.range(0, 99)
  const o = ctx.once('lash', r => ({ tents: r.range(70, 120), tent: r.range(2.4, 3.6), rake: r.range(0.15, 0.8), turn: r.chance(0.5) ? 1 : r.range(0.3, 0.6), knots: r.range(30, 90), curl: r.range(1.1, 2.2), roll: r.range(0.14, 0.26) }))
  const w0 = H * g.girth, taken = []
  // Whips keep apart, so they never rub as they swing and curl. A whip shifts to find room, or is left out.
  const room = (pts, r, from = 0.12) => pts.every((p, i) => i < pts.length * from || taken.every(q => dist(p, q.p) > q.r + r))
  const claim = (pts, r) => pts.forEach((p, i) => i % 2 || i < pts.length * 0.12 || taken.push({ p, r }))
  const tries = (make, r, from) => { for (let k = 0; k < 8; k++) { const pts = make(k); if (room(pts, r, from)) { claim(pts, r); return pts } } return null }

  // The holdfast: woody flanges gripping the ground.
  const rb = w0 * (plan === 'candelabra' ? 3 : 3.6), lumps = [{ p: [0, 0, 0], r: rb, s: [1, 0.55, 1] }]
  for (let i = 0; i < 5; i++) { const a = a0 + i * 1.3, q = rb * rng.range(0.6, 1.1); lumps.push({ p: [Math.cos(a) * q, 0, Math.sin(a) * q], r: rb * rng.range(0.3, 0.55), s: [1.3, 0.5, 1.3] }) }
  const foot = blob(lumps, 0.7, (d, x, y, z) => d + rb * 0.1 * fbm(x / rb * 3 + seed, y / rb * 3, z / rb * 3, 3))
  implicit(m.at(), { ...foot, cell: rb / (ctx.detail > 0.6 ? 9 : 5), write(x, y, z, nx, ny) { const k = fbm(x / rb * 4 + seed, y / rb * 6, z / rb * 4, 3); m.root([x * 0.5, 0, z * 0.5], UP, false).bind(0, 0).flex(0).skin(0.2, 0.3).ink(ctx.mark(pal.stemAt(clamp(0.03 + k * 0.3 + y / rb * 0.25)), [x, y, z], 0.05), 0.45 + 0.45 * smooth(-0.5, 0.8, ny)).glow() } })

  const reach = (pts, i, n, w, opts) => lash(ctx, m, pts, w, o, { amp: dist(pts[0], pts[pts.length - 1]) * 0.2, ph: i / n + rng.range(0, 0.08), ...opts })
  if (plan === 'fountain' || plan === 'broom') {
    const n = Math.round(g.arms * (plan === 'broom' ? 0.7 : 1))
    for (let i = 0; i < n; i++) {
      const q = Math.sqrt((i + 0.5) / n), a = a0 + i * GOLDEN, out = [Math.cos(a), 0, Math.sin(a)], L = H * (plan === 'broom' ? mix(1.05, 0.8, q) : mix(1.15, 0.75, q)) * rng.range(0.85, 1.1), w = w0 * mix(1, 0.7, q)
      const pts = tries(k => { const b = a + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.22, side = [Math.cos(b), 0, Math.sin(b)], lean = plan === 'broom' ? mix(0.25, 0.65, q) * g.spread + 0.1 : mix(0.3, 1.2, q) * g.spread; return lashPath(ctx, [side[0] * rb * 0.45 * q, rb * 0.3, side[2] * rb * 0.45 * q], norm(add(UP, mul(side, lean))), L, { goal: plan === 'broom' ? norm(add(UP, mul(side, 0.3 * q))) : norm(add(UP, mul(side, -0.1 + 0.9 * g.spread * q))), pull: plan === 'broom' ? 1.2 : mix(0.4, -1.2, q * g.spread), curl: o.curl, roll: o.roll }) }, w * (1 + o.tent * 0.7))
      if (pts) reach(pts, i, n, w)
    }
  } else if (plan === 'candelabra') {
    // A short trunk that forks and forks again, nearly in one plane, every fork ending in whips.
    const fan = rng.chance(0.6), plane = [Math.cos(a0), 0, Math.sin(a0)], h0 = H * rng.range(0.12, 0.25), tw = w0 * 2.2
    const fork = (p, d, L, r, level, fl0) => {
      const end = add(add(p, mul(d, L)), [0, L * 0.1, 0]), pts = curve([p, add(mad(p, d, L * 0.5), [rng.range(-1, 1) * L * 0.06, 0, rng.range(-1, 1) * L * 0.06]), end], ctx.k(10, 5)), fl1 = Math.min(0.6, fl0 + 0.15)
      stalk(ctx, m, pts, { r: t => t > 0 ? r * (1 - 0.3 * t) * (1 + 0.5 * Math.exp(-t * 9)) : 0, flex: t => mix(fl0, fl1, t), phase: 0.2, sides: 10, color: t => pal.stemAt(0.05 + (level + t) * 0.12), skin: [0.2, 0.35] })
      const e = pts[pts.length - 1], de = norm(sub(e, pts[pts.length - 2]))
      if (level < (H > 1.5 ? 2 : 1)) { for (const s of [-1, 1]) { const side = fan ? plane : norm(cross(de, [rng.range(-1, 1), 0, rng.range(-1, 1)])), nd = norm(add(de, mul(side, s * rng.range(0.45, 0.8)))); fork(e, nd, L * rng.range(0.6, 0.8), r * 0.72, level + 1, fl1) } return }
      const k = rng.int(2, 3); for (let i = 0; i < k; i++) { const side = fan ? mul(plane, (i - (k - 1) / 2) * 0.7) : mul([Math.cos(i * 2.1 + a0), 0, Math.sin(i * 2.1 + a0)], 0.4), pts2 = tries(q => lashPath(ctx, mad(e, de, -r * 0.2), norm(add(de, add(side, mul(rng.dir(), 0.1 + q * 0.12)))), (H - e[1]) * rng.range(0.85, 1.15), { goal: norm(add(UP, mul(side, 0.4))), pull: 1, curl: o.curl, roll: o.roll }), r * 0.6 * (1 + o.tent)); if (pts2) reach(pts2, i, k, r * 0.6, { bind: fl1 }) }
    }
    fork([0, rb * 0.2, 0], UP, h0 + rb * 0.2, tw, 0, 0)
  } else { // arch: whips that bow over and root again, so the thicket walks outwards in hoops
    const n = Math.max(5, Math.round(g.arms * 0.6))
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * TAU + rng.range(-0.2, 0.2), out = [Math.cos(a), 0, Math.sin(a)], span = H * rng.range(0.9, 1.6) * g.spread + H * 0.3, top = H * rng.range(0.55, 1), w = w0 * rng.range(0.75, 1)
      const pts = tries(k => { const b = a + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.2, side = [Math.cos(b), 0, Math.sin(b)], tw = cross(side, UP), wob = rng.range(-0.25, 0.25) * span; return curve([[side[0] * rb * 0.4, rb * 0.3, side[2] * rb * 0.4], add(mul(side, span * 0.2), add([0, top * 0.8, 0], mul(tw, wob * 0.5))), add(mul(side, span * 0.55), add([0, top, 0], mul(tw, wob))), add(mul(side, span * 0.9), add([0, top * 0.45, 0], mul(tw, wob * 0.5))), add(mul(side, span), [0, -H * 0.01, 0])], ctx.k(40, 16)) }, w * (1 + o.tent))
      if (pts) reach(pts, i, n, w, { along: t => Math.sin(Math.PI * t) ** 1.6, amp: span * 0.12, to: 0.8 })
    }
    // A few young whips stand up out of the middle, not yet long enough to bow.
    for (let i = 0, k = rng.int(2, 4); i < k; i++) { const a = a0 + i * GOLDEN + 0.5, side = [Math.cos(a), 0, Math.sin(a)], pts = tries(q => lashPath(ctx, [side[0] * rb * 0.2, rb * 0.3, side[2] * rb * 0.2], norm(add(UP, mul(side, 0.15 + q * 0.08))), H * rng.range(0.4, 0.65), { curl: o.curl, roll: o.roll * 1.4 }), w0 * 0.6 * (1 + o.tent)); if (pts) reach(pts, i, k, w0 * 0.6, { amp: H * 0.02 }) } // near the axis a curl would tear them, so they only quiver
  }
  // Young whips still rolled tight, crowded round the foot.
  for (let i = 0, k = rng.int(3, 6); i < k; i++) { const a = a0 + i * GOLDEN * 2 + 0.3, side = [Math.cos(a), 0, Math.sin(a)], w = w0 * rng.range(0.6, 0.85), pts = tries(q => lashPath(ctx, [side[0] * rb * 0.9, rb * 0.2, side[2] * rb * 0.9], norm(add(UP, mul(side, 0.9 + q * 0.15))), H * rng.range(0.12, 0.2), { pull: 0.3, curl: 2.4, roll: 0.62 }), w * (1 + o.tent * 0.8), 0); if (pts) reach(pts, i, k, w, { tents: 0.7, amp: H * 0.012 }) }
}
