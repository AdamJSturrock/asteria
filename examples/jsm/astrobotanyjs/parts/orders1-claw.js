// Clawblooms: furry curved tubes that split into claws, held up in hands and fans; flat fans of strap leaves; bead-haired stars.
import { add, clamp, cross, GOLDEN, mad, mix, mul, norm, perp, smooth, steer, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { cord, hold, mixc, scale } from './orders1.js'
import { silk } from './orders1-poppy.js'

const HAIR = [[1, 0], [0.55, 5], [0, 11]]

/** Strap leaves from one foot, all in the plane square to `face` (iris-like) or round it (grassy), keeled, arching. */
export function straps(ctx, m, base, face, n, L, W, o, { phase = 0 } = {}) {
  const { pal, rng } = ctx, side = norm(cross([0, 1, 0], face))
  m.at().bind(0, phase)
  for (let i = 0; i < n; i++) {
    const f = (i / Math.max(1, n - 1) - 0.5) * 2, a = o.round ? i * GOLDEN : 0, out = o.round ? [Math.cos(a), 0, Math.sin(a)] : mul(side, Math.sign(f) || 1), el = o.round ? rng.range(0.15, 0.7) : Math.abs(f) * o.spread + rng.range(-0.05, 0.05)
    const l = L * rng.range(0.7, 1.1) * (1 - Math.abs(f) * 0.3), N = ctx.k(14, 6), pts = [], fn = o.round ? norm(cross(out, [0, 1, 0])) : face; let p = add(base, mul(side, f * W * 1.5)), d = norm(add(mul([0, 1, 0], Math.cos(el)), mul(out, Math.sin(el))))
    for (let k = 0; k <= N; k++) { pts.push(p); p = mad(p, d, l / N); d = steer(d, [0, -1, 0], o.arch * (0.3 + k / N) * 1.6 / N) }
    // A strap is a stem: each row swells about its own spot on the midrib, so a beat never stretches the leaf into its neighbours.
    surface(m, ctx.k(4, 2), N, (u, v) => { const k = Math.round(v * N), q = pts[k], t = norm(sub(pts[Math.min(N, k + 1)], pts[Math.max(0, k - 1)])), s = norm(cross(t, fn)), nn = cross(s, t), x = (u - 0.5) * 2, w = W * (1 - v ** 1.6) * (0.6 + 0.4 * smooth(0, 0.15, v)); return add(q, add(mul(s, x * w), mul(nn, Math.abs(x) * w * o.keel))) }, {
      thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2; m.root(pts[Math.round(v * N)], [0, 1, 0], false).flex(l * 0.1, v, phase + i * 0.07).skin(0.5, 0.5).ink(mixc(pal.leafAt(clamp(0.1 + v * 0.65)), pal.rim, (1 - smooth(0, 0.2, x)) * 0.15 + smooth(0.85, 1, x) * 0.2), 0.5 + 0.5 * v).glow(pal.glow, (1 - smooth(0, 0.2, x)) * v * 0.2 * ctx.lit) },
    })
  }
  m.at()
}

/**
 * One furry claw-flower from p along d: a curved velvet tube that splits at its end into claws curling back. open 0 bud .. 1 wide.
 * o: { lobes, curl, hair, swell }.
 */
export function claw(ctx, m, p, d, out, L, open, o, { phase = 0, amp = 0.05, along = 0.5 } = {}) {
  const { pal, rng } = ctx, N = ctx.k(12, 6), pts = []; let q = p, e = norm(d)
  for (let k = 0; k <= N; k++) { pts.push(q); q = mad(q, e, L / N); e = steer(e, out, o.curl * 1.4 / N) }
  const rad = t => L * (0.035 + o.swell * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.05)) ** 0.8) * (1 - 0.25 * smooth(0.85, 1, t)), tan = k => norm(sub(pts[Math.min(N, k + 1)], pts[Math.max(0, k - 1)]))
  tube(m, pts, { sides: ctx.sides(9), cap: 'none', radius: rad, paint: t => m.flex(amp, along + t * 0.1, phase).skin(0.75, 0.3, 0.05).ink(mixc(pal.stemAt(0.55 + t * 0.4), pal.disc, smooth(0.35, 0.9, t)), 0.55 + 0.45 * t).glow() })
  // Velvet: short hairs all over the tube.
  for (let i = 0, n = ctx.count(o.hair); i < n; i++) { const t = rng.range(0.05, 0.95), k = Math.round(t * N), tt = tan(k), s = norm(cross(tt, rng.dir())), b = mad(pts[k], s, rad(t) * 0.9); turned(m, b, norm(add(s, mul(tt, 0.6))), L * 0.006, HAIR, { sides: 3, paint: v => m.flex(amp, along + t * 0.1, phase).skin(0.8, 0.2).ink(mixc(pal.disc, pal.threadAt(0.4), v * 0.6)).glow() }) }
  // Claws: the tube's end splits and each lobe curls back, lit inside.
  const end = pts[N], te = tan(N), x0 = perp(te), z0 = cross(te, x0), r = rad(1)
  for (let i = 0; i < o.lobes; i++) {
    const a = i / o.lobes * TAU, s = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), l = L * 0.36, K = ctx.k(6, 3), P = []; let b = mad(end, s, r * 0.8), f = norm(add(mul(te, 1), mul(s, 0.15 + open * 0.5)))
    for (let k = 0; k <= K; k++) { P.push(b); b = mad(b, f, l / K); f = steer(f, norm(mad(mul(te, -1), s, 1.2)), open * o.claw * 0.16) }
    tube(m, P, { sides: ctx.sides(5), cap: 'point', radius: t => r * 0.55 * (1 - t * 0.85), section: th => 0.6 + 0.4 * Math.abs(Math.cos(th)), paint: t => m.flex(amp, along + 0.1 + t * 0.05, phase).skin(0.7, 0.4).ink(mixc(pal.disc, pal.rim, t), 0.6 + 0.4 * t).glow(pal.glow, (0.15 + t * 0.25) * open * ctx.lit) })
  }
  if (open > 0.4 && ctx.detail > 0.45) for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, s = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))); turned(m, mad(end, s, r * 0.3), norm(add(te, mul(s, 0.25))), L * 0.012, [[0.6, 0], [0.4, 10], [1.4, 12], [0, 14]], { sides: 4, paint: v => m.flex(amp, along + 0.12, phase).skin(0.6, 0.7).ink(v > 0.8 ? pal.tip : pal.threadAt(0.3)).glow(pal.glow2, v > 0.8 ? 0.9 * ctx.lit : 0) }) }
}

/** A hand: a curved branch with claws standing along its upper side, open at the foot, buds towards the tip. */
export function hand(ctx, m, p, d, L, n, o, { phase = 0, bf = 0.6 } = {}) {
  const { pal, rng } = ctx, N = ctx.k(10, 5), pts = []; let q = p, e = norm(d)
  const up0 = norm(sub([0, 1, 0], mul(e, e[1])))
  for (let k = 0; k <= N; k++) { pts.push(q); q = mad(q, e, L / N); e = steer(e, mul(up0, -0.3), o.droop * 0.5 / N) }
  // The branch is a stem; every claw on it, with its hairs, lobes and tuft, beats as one body about its own foot.
  const amp = L * 0.25
  m.at().bind(bf, phase)
  cord(m, pts, t => L * 0.03 * (1.2 - 0.6 * t), { sides: ctx.sides(7), cap: 'round', paint: t => m.flex(amp, t * 0.5, phase).skin(0.7, 0.3).ink(mixc(pal.stemAt(0.6), pal.disc, t * 0.5), 0.7).glow() })
  for (let i = 0; i < n; i++) {
    const t = mix(0.1, 0.98, i / Math.max(1, n - 1)), k = Math.round(t * N), tt = norm(sub(pts[Math.min(N, k + 1)], pts[Math.max(0, k - 1)])), up = norm(sub([0, 1, 0], mul(tt, tt[1]))), side = norm(cross(tt, up)), s = (i % 2 ? 1 : -1) * rng.range(0, 0.35)
    const dir = norm(add(add(mul(up, 1), mul(tt, 0.35)), mul(side, s))), open = smooth(0.95, 0.45, t) * rng.range(0.8, 1)
    hold(m, pts[k], dir); claw(ctx, m, pts[k], dir, tt, L * o.size * (1 - t * 0.3), open, o, { phase: phase + i * 0.04, amp, along: t * 0.5 })
  }
  m.at()
}

/** A three-petalled star with bead-chain hairs on its stamens, the beads lit. */
export function beadstar(ctx, m, c, up, L, o, { phase = 0, amp = 0.05, along = 0.5 } = {}) {
  const { pal, rng } = ctx, x0 = perp(up), z0 = cross(up, x0)
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, e = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))); silk(ctx, m, mad(c, e, L * 0.04), up, e, L, 1.25, 0.15, { span: 0.62, crumple: 0.04, pleats: 7, cup: 0.15, blotch: 0.08, veins: 9 }, { phase, amp, along }) }
  for (let i = 0; i < 6; i++) {
    const a = (i + 0.5) / 6 * TAU, e = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), d = norm(add(mul(up, 1), mul(e, 0.6))), l = L * 0.55, top = mad(c, d, l)
    tube(m, [c, mad(c, d, l * 0.5), top], { sides: 4, radius: () => L * 0.012, paint: () => m.flex(amp, along, phase).skin(0.5, 0.5).ink(pal.threadAt(0.4)).glow() })
    turned(m, top, d, L * 0.04, PROFILES.ball, { sides: 6, paint: () => m.flex(amp, along, phase).skin(0.6, 0.8).ink(pal.tip).glow(pal.glow2, 0.5 * ctx.lit) })
    for (let k = 0, kc = Math.min(o.chains, ctx.count(o.chains)); k < kc; k++) { const t = rng.range(0.15, 0.8), s = norm(cross(d, rng.dir())); let b = mad(c, d, l * t); for (let j = 0; j < 5; j++) { b = mad(b, norm(add(s, mul(up, 0.3))), L * 0.025); turned(m, b, s, L * 0.011 * (1 - j * 0.1), PROFILES.ball, { sides: 4, paint: () => m.flex(amp, along, phase).skin(0.9, 0.9).ink(mixc(pal.disc, pal.thread, j / 5)).glow(pal.glow, (0.2 + j * 0.12) * ctx.lit) }) } }
  }
}
