// Team kin1: the flowering trees. Each flower grows on Earth as the species has it, then turns into its alien twin as the dial
// turns (k = how far it has gone): petals fuse, tubes stretch, stamens become lit filaments that move by themselves.
import { add, clamp, cross, frame, GOLDEN, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { blend } from '../core/color.js'
import { surface, tube, turned } from '../core/shapes.js'
import { kinLeaf } from './kin-leaves.js'
import { aim, along, lathe, leavesOn, level, P0, root0, twig, WORLD } from './kin1.js'

const turn = A => smooth(0.1, 0.85, A)
/** A flower's size from its shoot, grown as the engine grows leaves on a thinned crown, within lo..hi of the plant's height. */
const bloom = (ctx, s, K, c, lo, hi) => clamp(s.len * K.grow * c, K.H * lo, K.H * hi) * (ctx.g.tipSize ?? 1)
/** Earth leaves kept on a flowering shoot: fewer as it turns, none at all when `none` says so. */
const few = (ctx, m, s, K, tw, from, to) => { const n = Math.round(K.per * mix(from, to, K.A)); if (n > 0) leavesOn(ctx, m, s, K, tw, n, K.rng) }
/** A point and its frame inside a part's own units: base b, axis d, across e1, e2. */
const axes = d => { const e1 = perp(d); return [e1, cross(d, e1)] }

/** Cherry: blossoms on Earth; further gone the petals fuse into translucent bells that hang, trail lit filaments and beat. */
export function bells(ctx, m, s, K, { r }) {
  const { A, C, H, rng } = K, pal = ctx.pal, k = turn(A), tw = twig(ctx, m, s, K), ph = s.at.phase, n = 2 + Math.floor(r * 2.5)
  few(ctx, m, s, K, tw, 0.5, 0.1)
  for (let i = 0; i < n; i++) {
    const t = 0.45 + 0.55 * (i + 0.5) / n, q = tw.bez(t), a = r * 9 + i * 2.4, dir = norm([Math.cos(a) * mix(1, 0.45, k), mix(0.35, -1, k) + rng.range(-0.2, 0.2), Math.sin(a) * mix(1, 0.45, k)])
    const size = bloom(ctx, s, K, mix(0.18, 0.28, k), 0.012, 0.045) * rng.range(0.85, 1.15), lp = mix(0.4, 1.1, k), p2 = ph + i * 0.11, sway = v => m.flex(mix(0.2, 0.5, k), v, p2)
    m.bind(mix(tw.f0, tw.f1, t), ph); m.at(frame(q, dir), size)
    tube(m, [[0, 0, 0], [0.02, lp * 0.5, 0], [0, lp, 0]], { sides: 3, radius: v => 0.035 * root0(v), cap: 'point', paint: v => sway(v * 0.3).skin(0.4, 0.4).ink(C.twig).glow() })
    const d = mix(0.12, 0.85, k), R = mix(0.55, 0.45, k), notch = 1 - k
    surface(m, ctx.k(12, 8), ctx.k(4, 3), (u, v) => { const b = u * TAU, lobe = 1 - notch * 0.55 * (1 - Math.abs(Math.cos(b * 2.5)) ** 0.6) * v * v, rr = R * v ** mix(1, 0.6, k) * lobe; return [Math.cos(b) * rr, lp + d * v ** 1.6 + k * 0.05 * Math.sin(b * 11) * v ** 4, Math.sin(b) * rr] },
      { loop: true, thin: true, paint: (u, v) => sway(0.3 + v * 0.7).skin(mix(0.75, 0.95, k), 0.5, 0.1 * k).ink(blend(C.flower, pal.rim, v * 0.4 + k * 0.2), 0.75 + 0.25 * v).glow(pal.glow2, (smooth(0.88, 1, v) * k * 0.6 + (1 - v) ** 3 * 0.12) * ctx.lit) })
    for (let j = 0, nj = ctx.count(4) + 1; j < nj; j++) { // stamens on Earth, trailing filaments further gone
      const b = j / nj * TAU + r, len = mix(0.25, 1.4, k) * rng.range(0.7, 1.2), pts = [0, 0.35, 0.7, 1].map(v => [Math.cos(b) * mix(0.08, 0.12, k) * (1 + v), lp + 0.02 + len * v, Math.sin(b) * mix(0.08, 0.12, k) * (1 + v)])
      tube(m, pts, { sides: 3, radius: v => 0.018 * root0(v) * (1 - v * 0.4), cap: 'round', paint: v => sway(0.3 + v * 0.7).skin(0.6, 0.6).ink(pal.threadAt(v)).glow(pal.glow2, smooth(0.8, 1, v) * (0.3 + 0.6 * k) * ctx.lit) })
    }
    m.at()
  }
}

/** Chilean firebush: clusters of scarlet tubes that split into curling lobes; further gone they stretch like tube worms with lit collars. */
export function fireTubes(ctx, m, s, K, { r }) {
  const { A, C, H, rng } = K, pal = ctx.pal, k = turn(A), tw = twig(ctx, m, s, K), ph = s.at.phase, n = ctx.count(3 + Math.round(r * 3)) + 1
  few(ctx, m, s, K, tw, 0.7, 0.25)
  m.bind(tw.f1, ph); m.at(level(tw.e, aim(s, 1)), bloom(ctx, s, K, mix(0.2, 0.28, k), 0.014, 0.042))
  for (let i = 0; i < n; i++) {
    const a = i * GOLDEN + r * 5, b = mix(0.3, 1.2, Math.sqrt((i + 0.5) / n)), len = mix(0.7, 1.25, k) * rng.range(0.8, 1.2), N = ctx.k(6, 4), curl = rng.range(-1, 1), pts = [], p2 = ph + i * 0.07, sway = v => m.flex(mix(0.15, 0.4, k), v, p2)
    let p = [0, 0, 0], d = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]
    for (let j = 0; j <= N; j++) { pts.push(p); p = add(p, mul(d, len / N)); d = norm(add(d, [Math.cos(a + curl * 2) * 0.12 * k, 0.08, Math.sin(a + curl * 2) * 0.12 * k])) }
    const e = pts[N], de = norm(sub(pts[N], pts[N - 1])), [s1, s2] = axes(de), rm = mix(0.04, 0.05, k) * 1.2
    tube(m, pts, { sides: ctx.sides(5), cap: 'round', radius: t => mix(0.04, 0.05, k) * (0.6 + 0.6 * t) * root0(t, 6), paint: t => sway(t * 0.8).skin(0.55, 0.6).ink(blend(C.flower, pal.discAt(0.3 + 0.6 * t), k * 0.6), 0.55 + 0.45 * t).glow(pal.glow, smooth(0.85, 1, t) * 0.6 * k * ctx.lit) })
    for (let q = 0; q < 4; q++) { // four lobes curl back from the mouth; further gone they spread into a lit collar
      const c = q / 4 * TAU + a, o = norm(add(mul(s1, Math.cos(c)), mul(s2, Math.sin(c)))), x = cross(de, o), back = mix(2.6, 1.3, k), Rc = mix(0.35, 0.32, k) / back, st = add(e, mul(o, rm * 0.8))
      surface(m, 1, ctx.k(4, 3), (u, v) => { const th = back * v; return add(add(add(st, mul(de, Rc * Math.sin(th))), mul(o, Rc * (1 - Math.cos(th)))), mul(x, (u - 0.5) * 0.1 * (1 - v * 0.6))) },
        { thin: true, paint: (u, v) => sway(0.8 + v * 0.2).skin(0.7, 0.5).ink(blend(C.flower, pal.rim, v * 0.5 * k)).glow(pal.glow2, smooth(0.6, 1, v) * 0.7 * k * ctx.lit) })
    }
    tube(m, [add(e, mul(de, -0.05)), add(e, mul(de, 0.2)), add(e, mul(de, mix(0.35, 0.65, k)))], { sides: 3, radius: t => 0.012 * root0(t), cap: 'round', paint: t => sway(0.8 + t * 0.2).skin(0.6, 0.6).ink(pal.threadAt(t)).glow(pal.glow2, smooth(0.7, 1, t) * (0.2 + 0.7 * k) * ctx.lit) })
  }
  m.at()
}

/** Himalayan rhododendron: trusses of red bells over a ruff of leaves; further gone a ball of lit trumpets that opens and closes. */
export function truss(ctx, m, s, K, { r }) {
  const { A, C, H, rng } = K, pal = ctx.pal, k = turn(A), tw = twig(ctx, m, s, K), ph = s.at.phase
  const size = bloom(ctx, s, K, mix(0.22, 0.32, k), 0.02, 0.06) * (0.8 + 0.4 * r), f = level(tw.e, aim(s, 1.6)), n = ctx.count(Math.round(mix(5, 9, k))) + 3
  m.bind(tw.f1, ph)
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + r, dir = norm(add(add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), mul(f.y, -0.2))); kinLeaf(ctx, m, level(tw.e, dir), size * 1.5, K.leaf(ph + i * 0.1, size * 0.3, 0)) }
  m.at(f, size)
  turned(m, [0, -0.05, 0], [0, 1, 0], 0.11, P0.ball, { sides: ctx.sides(6), paint: () => m.flex(0.05, 0.2, ph).skin(0.5, 0.5).ink(C.twig).glow() })
  for (let i = 0; i < n; i++) {
    const a = i * GOLDEN + r * 3, b = Math.acos(clamp(1 - (i + 0.5) / n * 1.3, -1, 1)), d = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)], [e1, e2] = axes(d), base = mul(d, 0.08), p2 = ph + i * 0.05, sway = v => m.flex(mix(0.08, 0.2, k), v, p2)
    const len = mix(0.6, 0.85, k), wide = mix(0.3, 0.42, k)
    surface(m, ctx.k(8, 6), ctx.k(3, 3), (u, v) => { const c = u * TAU, rr = 0.04 + wide * v ** 1.8 * (1 + 0.1 * Math.sin(c * 5)), y = len * v + 0.06 * Math.sin(c * 5) * v ** 3 * (0.5 + k); return add(add(base, mul(d, y)), add(mul(e1, Math.cos(c) * rr), mul(e2, Math.sin(c) * rr))) },
      { loop: true, thin: true, paint: (u, v) => { const spot = smooth(0.6, 0.9, Math.sin(u * TAU * 5 + 1.2)) * smooth(0.5, 0.2, v); sway(0.2 + v * 0.8).skin(mix(0.6, 0.92, k), 0.55).ink(blend(C.flower, pal.discAt(0.4 + 0.5 * v), k * 0.55).map(x => x * (1 - spot * 0.5)), 0.6 + 0.4 * v).glow(pal.glow2, ((1 - v) ** 2 * 0.7 + smooth(0.9, 1, v) * 0.3) * k * ctx.lit) } })
    for (let j = 0; j < 2; j++) { const jt = norm(add(d, add(mul(e1, (j - 0.5) * 0.3), mul(e2, rng.range(-0.15, 0.15))))), l2 = len * mix(1.05, 1.35, k); tube(m, [base, add(base, mul(jt, l2 * 0.5)), add(base, mul(norm(add(jt, [0, 0.25, 0])), l2))], { sides: 3, radius: t => 0.012 * root0(t), cap: 'round', paint: t => sway(0.2 + t * 0.8).skin(0.6, 0.6).ink(pal.threadAt(t)).glow(pal.glow2, smooth(0.8, 1, t) * (0.2 + 0.7 * k) * ctx.lit) }) }
  }
  m.at()
}

/** Southern magnolia: great cupped flowers among glossy leaves; further gone each is a lamp, its petals clear and lit from the base. */
export function lampCup(ctx, m, s, K, { r }) {
  const { A, C, H, rng } = K, pal = ctx.pal, k = turn(A), tw = twig(ctx, m, s, K), ph = s.at.phase, white = C.own('#fff4dc', pal.rim, -0.15), o = ctx.once('cup', q => ({ open: q.range(0.5, 1.1), cup: q.range(0.4, 0.9) }))
  leavesOn(ctx, m, s, K, tw, K.keep(0.5), rng)
  const size = bloom(ctx, s, K, mix(0.3, 0.45, k), 0.025, 0.08) * (0.85 + 0.3 * r), np = Math.round(mix(6, 9, k)), sway = v => m.flex(mix(0.08, 0.2, k), v, ph)
  m.bind(tw.f1, ph); m.at(level(tw.e, aim(s, 2.5)), size)
  for (let i = 0; i < np; i++) {
    const ring = i % 2, a = i / np * TAU + ring * 0.4 + r, tilt = (ring ? 0.35 : 0.65) * o.open * mix(1, 0.85, k), len = ring ? 0.85 : 1, out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)]
    surface(m, 3, ctx.k(5, 3), (u, v) => { const x = (u - 0.5) * 2, th = tilt * (0.4 + 0.6 * v) + o.cup * 0.3 * v * v, w = 0.3 * Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.15)) ** 0.7 * (1 - 0.2 * v); return add(add(add([0, 0.08, 0], mul(out, 0.06 + len * v * Math.sin(th))), [0, len * v * Math.cos(th), 0]), add(mul(side, x * w), mul(out, -x * x * w * 0.5 * o.cup))) },
      { thin: true, paint: (u, v) => sway(v).skin(mix(0.55, 0.92, k), 0.7).ink(blend(white, pal.discAt(0.3 + 0.6 * v), k * 0.5), 0.6 + 0.4 * v).glow(pal.glow, ((1 - v) ** 2 * 0.6 + smooth(0.92, 1, v) * 0.2) * k * ctx.lit) })
  }
  lathe(m, [[0, 0], [0.1, 0.08], [0.12, 0.3], [0.1, 0.5], [0.05, 0.62], [0, 0.65]], ctx.k(10, 6), {}, (v, u) => { const bump = Math.abs(Math.sin(u * TAU * 4 + v * 9)) ** 6; sway(0.2).skin(0.5, 0.7).ink(blend(C.own('#c8a85a', pal.disc), pal.tip, k * 0.6), 0.6 + 0.4 * v).glow(pal.glow2, bump * 0.8 * k * ctx.lit) })
  for (let j = 0, nj = ctx.count(9) + 3; j < nj; j++) { const b = j / nj * TAU; turned(m, [Math.cos(b) * 0.1, 0.06, Math.sin(b) * 0.1], norm([Math.cos(b), 1.2, Math.sin(b)]), 0.035, P0.spine, { sides: 3, paint: v => sway(0.2 + v * 0.1).skin(0.5, 0.6).ink(blend(C.own('#e8c070', pal.tip), pal.tip, v)).glow(pal.glow2, v ** 2 * 0.8 * k * ctx.lit) }) }
  m.at()
}
/** Southern magnolia: its seed cones hang from the limbs with red seeds dangling on threads, lit like drops. */
export function seedCone(ctx, m, s, K, r) {
  const { A, C, H } = K, pal = ctx.pal; if (r > 0.25 + 0.5 * A) return
  const size = H * mix(0.012, 0.022, A), ph = s.at.phase, sway = v => m.flex(0.3, v, ph), red = C.own('#c8302a', pal.tip, -0.2)
  m.bind(s.at.flex, s.at.phase); m.at(frame(s.at.p, norm([Math.sin(r * 30) * 0.3, -1, Math.cos(r * 30) * 0.3])), size)
  tube(m, [[0, 0, 0], [0, 0.2, 0.02], [0, 0.45, 0]], { sides: 3, radius: v => 0.06 * root0(v), cap: 'point', paint: v => sway(v * 0.2).skin(0.3, 0.3).ink(C.twig).glow() })
  lathe(m, [[0, 0.4], [0.22, 0.5], [0.3, 0.8], [0.28, 1.3], [0.16, 1.7], [0, 1.8]], ctx.k(10, 6), {}, (v, u) => { const sc = Math.abs(Math.sin(u * TAU * 4 + v * 14)) ** 3; sway(0.2 + v * 0.4).skin(0.35, 0.5).ink(blend(C.own('#8a6a4a', pal.backAt(0.4)), pal.disc, A * 0.4).map(x => x * (0.6 + 0.4 * sc)), 0.6 + 0.4 * v).glow(pal.glow, (1 - sc) * 0.25 * A * ctx.lit) })
  for (let j = 0, nj = 3 + Math.round(A * 5); j < nj; j++) {
    const b = j * GOLDEN, y = 0.6 + 1.0 * (j + 0.5) / nj, p0 = [Math.cos(b) * 0.26, y, Math.sin(b) * 0.26], drop = mix(0.3, 1.6, A) * (0.6 + 0.5 * Math.sin(j * 3.1) ** 2), e = add(p0, [Math.cos(b) * 0.1, drop, Math.sin(b) * 0.1])
    tube(m, [p0, add(p0, [Math.cos(b) * 0.08, drop * 0.5, Math.sin(b) * 0.08]), e], { sides: 3, radius: v => 0.012 * root0(v), cap: 'round', paint: v => sway(0.6 + v * 0.4).skin(0.6, 0.6).ink(pal.threadAt(v)).glow() })
    turned(m, e, [0, 1, 0], 0.11, P0.ball, { sides: ctx.sides(6), paint: () => sway(1).skin(0.5, 0.9).ink(red).glow(pal.glow2, (0.15 + 0.75 * A) * ctx.lit) })
  }
  m.at()
}

/** Royal poinciana: flame-red flowers, one petal streaked; further gone the petals ruffle and clear, and the stamens curl like arms. */
export function flames(ctx, m, s, K, { r }) {
  const { A, C, H, rng } = K, pal = ctx.pal, k = turn(A), tw = twig(ctx, m, s, K), ph = s.at.phase, n = 1 + Math.floor(r * 2.5), streak = C.own('#ffe27a', pal.rim, -0.1)
  leavesOn(ctx, m, s, K, tw, K.keep(0.4), rng)
  for (let i = 0; i < n; i++) {
    const t = 0.55 + 0.45 * (i + 0.5) / n, q = tw.bez(t), a = r * 7 + i * 2.2, dir = norm([Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5]), size = bloom(ctx, s, K, mix(0.2, 0.3, k), 0.014, 0.05) * rng.range(0.85, 1.15), p2 = ph + i * 0.13, sway = v => m.flex(mix(0.1, 0.3, k), v, p2)
    m.bind(mix(tw.f0, tw.f1, t), ph); m.at(level(q, dir), size)
    tube(m, [[0, 0, 0], [0, 0.12, 0.02], [0, 0.25, 0]], { sides: 3, radius: v => 0.04 * root0(v), cap: 'point', paint: v => sway(v * 0.2).skin(0.4, 0.4).ink(C.twig).glow() })
    for (let j = 0; j < 5; j++) {
      const b = j / 5 * TAU + 0.3, out = [Math.cos(b), 0, Math.sin(b)], side = [-Math.sin(b), 0, Math.cos(b)], std = j === 0, up = std ? 0.75 : 0.12, len = std ? 0.62 : 0.72
      surface(m, 4, ctx.k(4, 3), (u, v) => { const x = (u - 0.5) * 2, w = 0.05 + 0.3 * smooth(0.2, 0.65, v) * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) ** 0.5, ruff = 0.05 * Math.sin(x * 7 + v * 5 + j) * v * v * (1 + 1.5 * k); return add(add([0, 0.24, 0], mul(out, 0.03 + len * v)), add(mul(side, x * w), [0, up * len * v + ruff + x * x * w * 0.25, 0])) },
        { thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2, vein = Math.abs(Math.sin(x * 9 + v * 2)) ** 10 * v; sway(0.2 + v * 0.8).skin(mix(0.65, 0.92, k), 0.5).ink(std ? blend(streak, C.flower, smooth(0.1, 0.45, x) * (1 - vein)) : blend(C.flower, pal.discAt(0.5 + 0.5 * v), k * 0.45), 0.65 + 0.35 * v).glow(pal.glow2, vein * 0.6 * k * ctx.lit) } })
    }
    for (let j = 0, nj = ctx.count(4) + 1; j < nj; j++) {
      const b = j / nj * TAU + r, len = mix(0.6, 1.3, k) * rng.range(0.8, 1.2), N = ctx.k(4, 3), pts = []; let p = [0, 0.24, 0], d = norm([Math.cos(b) * 0.35, 1, Math.sin(b) * 0.35])
      for (let q2 = 0; q2 <= N; q2++) { pts.push(p); p = add(p, mul(d, len / N)); d = norm(add(d, [Math.cos(b) * 0.25 * (0.4 + k), -0.05, Math.sin(b) * 0.25 * (0.4 + k)])) }
      tube(m, pts, { sides: 3, radius: v => 0.014 * root0(v) * (1 + 1.4 * smooth(0.85, 1, v)), cap: 'round', paint: v => sway(0.2 + v * 0.8).skin(0.6, 0.6).ink(blend(blend(C.flower, pal.threadAt(v), 0.3 + 0.5 * v), C.own('#5a2a14', pal.tip), smooth(0.88, 1, v))).glow(pal.glow2, smooth(0.8, 1, v) * (0.2 + 0.7 * k) * ctx.lit) })
    }
    m.at()
  }
}
/** Royal poinciana: long scabbard pods hang from the limbs, their seams lit, swelling over each seed. */
export function scabbard(ctx, m, s, K, r) {
  const { A, C, H } = K, pal = ctx.pal, o = s.at.p; if (r > 0.3 + 0.5 * A || o[1] < H * 0.25) return
  const L = Math.min(o[1] * 0.6, H * mix(0.06, 0.13, A) * (0.8 + 0.4 * r)), a = r * 20, N = ctx.k(10, 5), ph = s.at.phase, seeds = Math.round(mix(8, 12, A))
  const pts = Array.from({ length: N + 1 }, (_, j) => { const v = j / N; return add(o, [Math.sin(a) * L * 0.18 * v * v, -L * v, Math.cos(a) * L * 0.18 * v * v]) })
  m.bind(s.at.flex, s.at.phase); m.at(WORLD); m.anchor(o, [0, -1, 0])
  tube(m, pts, { sides: ctx.sides(8), flat: 0.3, cap: 'round', radius: t => L * 0.05 * root0(t, 8) * (1 - 0.3 * t) * (1 + 0.15 * A * Math.abs(Math.sin(t * seeds * Math.PI))), paint: (t, c) => { const seam = Math.abs(Math.cos(c)) ** 30; m.flex(L * 0.3, t, ph).skin(0.25, 0.45).ink(blend(C.own('#3b2416', pal.base), pal.stemAt(0.35), A * 0.5), 0.6 + 0.4 * t).glow(pal.glow2, seam * (0.05 + 0.8 * A) * ctx.lit) } })
  m.at()
}

/** Blue palo verde: clouds of small yellow flowers; further gone each is a burst of lit pins, winking. */
export function sparks(ctx, m, s, K, { r }) {
  const { A, C, H, rng } = K, pal = ctx.pal, k = smooth(0.15, 0.85, A), tw = twig(ctx, m, s, K), ph = s.at.phase, n = 2 + Math.floor(r * 2.5), yellow = C.own('#ffd319', pal.disc, -0.15)
  few(ctx, m, s, K, tw, 0.5, 0)
  for (let i = 0; i < n; i++) {
    const t = 0.4 + 0.6 * (i + 0.5) / n, q = tw.bez(t), a = r * 8 + i * 2.4, size = bloom(ctx, s, K, mix(0.13, 0.24, k), 0.009, 0.04) * rng.range(0.8, 1.2), p2 = ph + i * 0.1, sway = v => m.flex(0.25, v, p2)
    m.bind(mix(tw.f0, tw.f1, t), ph); m.at(level(q, norm([Math.cos(a), 0.7, Math.sin(a)])), size)
    tube(m, [[0, 0, 0], [0, 0.3, 0]], { sides: 3, radius: v => 0.05 * root0(v), cap: 'point', paint: v => sway(v * 0.3).skin(0.4, 0.4).ink(C.twig).glow() })
    if (k < 0.75) for (let j = 0; j < 5; j++) { // the Earth flower, shrinking as the pins take over
      const b = j / 5 * TAU, out = [Math.cos(b), 0, Math.sin(b)], side = [-Math.sin(b), 0, Math.cos(b)], sc = 1 - k
      surface(m, 2, 2, (u, v) => { const x = (u - 0.5) * 2, w = 0.28 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) * sc; return add(add([0, 0.3, 0], mul(out, (0.05 + 0.5 * v) * sc)), add(mul(side, x * w), [0, 0.15 * v * sc, 0])) },
        { thin: true, paint: (u, v) => sway(0.3 + v * 0.3).skin(0.75, 0.4).ink(j === 0 ? blend(yellow, C.own('#d0402a', pal.throat), smooth(0.2, 0.6, v) * 0.5) : yellow, 0.7 + 0.3 * v).glow(pal.glow2, (1 - v) * 0.2 * ctx.lit) })
    }
    if (k > 0.15) for (let j = 0, nj = ctx.count(8) + 3; j < nj; j++) { // a burst of pins, each lit at its tip
      const y = 1 - (j + 0.5) / nj * 1.6, rr = Math.sqrt(Math.max(0, 1 - y * y)), b = j * GOLDEN, d = norm([Math.cos(b) * rr, y + 0.35, Math.sin(b) * rr]), len = k * (0.8 + 0.4 * Math.sin(j * 2.7) ** 2)
      turned(m, [0, 0.32, 0], d, 0.05, [[0, 0], [0.7, 0.3], [0.3, len * 12], [0, len * 15]], { sides: 3, paint: v => sway(0.3 + v * 0.7).skin(0.6, 0.7).ink(blend(yellow, pal.tip, v)).glow(pal.glow2, smooth(0.6, 1, v) * (0.2 + 0.7 * k) * ctx.lit) })
    }
    m.at()
  }
}

/** Persian silk tree: powder puffs of pink-tipped filaments; further gone they lengthen and arch like an anemone's arms, lit at the tips. */
export function puff(ctx, m, s, K, { r }) {
  const { A, C, H, rng } = K, pal = ctx.pal, k = turn(A), tw = twig(ctx, m, s, K), ph = s.at.phase
  leavesOn(ctx, m, s, K, tw, K.keep(0.4), rng)
  const size = bloom(ctx, s, K, mix(0.2, 0.3, k), 0.02, 0.045) * (0.8 + 0.4 * r), n = ctx.count(Math.round(mix(26, 44, k))) + 6, N = ctx.k(4, 3), white = C.own('#fff4f4', pal.rim, -0.2)
  m.bind(tw.f1, ph); m.at(level(tw.e, aim(s, 2)), size)
  lathe(m, [[0, 0], [0.06, 0.05], [0.09, 0.15], [0.05, 0.2], [0, 0.19]], ctx.k(8, 5), {}, v => m.flex(0.05, 0.1, ph).skin(0.4, 0.5).ink(C.ramp(0.4)).glow())
  for (let i = 0; i < n; i++) {
    const a = i * GOLDEN + r * 4, b = 1.45 * Math.sqrt((i + 0.5) / n), out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)], l = mix(0.7, 1.15, k) * rng.range(0.8, 1.2), pts = [], p2 = ph + a / TAU * 0.3
    let p = [0, 0.17, 0], d = [Math.sin(b) * out[0], Math.cos(b), Math.sin(b) * out[2]]
    for (let j = 0; j <= N; j++) { pts.push(p); p = add(p, mul(d, l / N)); d = norm(add(d, add(mul(out, 0.12 * k), [0, -0.1 * k, 0]))) }
    surface(m, 1, N, (u, v) => add(along(pts, v), mul(side, (u - 0.5) * 0.024 * (1 + 1.2 * smooth(0.85, 1, v) * k))), { thin: true, paint: (u, v) => m.flex(mix(0.15, 0.4, k), v, p2).skin(0.75, 0.5).ink(blend(white, C.flower, smooth(0.35, 0.9, v)), 0.7 + 0.3 * v).glow(pal.glow2, smooth(0.82, 1, v) * (0.15 + 0.75 * k) * ctx.lit) })
  }
  m.at()
}
