// A second growth: long arcs thrown from the top of the trunk, over or through the crown. Each takes (ctx, mesh, skeleton).
import { add, GOLDEN, mad, mix, mul, norm, steer, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'

function arcs(ctx, sk, fn) {
  const trunk = sk.limbs[0], e = trunk.nodes[trunk.nodes.length - 1], n = Math.round(ctx.g.leaders ?? 9), reach = ctx.height * 0.42 * (ctx.g.reach ?? 1), sweep = ctx.g.sweep ?? 0.6
  for (let i = 0; i < n; i++) {
    const a = i * GOLDEN + ctx.rng.range(-0.2, 0.2), L = reach * ctx.rng.range(0.7, 1.2), N = ctx.k(18, 8), pts = []; let p = e.p, d = norm([Math.cos(a) * 0.6, 1.1, Math.sin(a) * 0.6])
    for (let j = 0; j <= N; j++) { pts.push(p); p = mad(p, d, L / N); d = steer(d, norm([Math.cos(a), -sweep * 1.4, Math.sin(a)]), 2.2 / N * (0.4 + j / N)) }
    ctx.mesh.bind(e.flex, e.phase); fn(pts, L, i, a)
  }
}
export const GROWTHS = {
  none() {},
  tubes(ctx, m, sk) { m.at(); arcs(ctx, sk, (pts, L, i) => { tube(m, pts, { sides: ctx.sides(8), radius: t => L * 0.022 * (1.15 - t * 0.75), paint: t => m.skin(0.5, 0.6).flex(L * 0.14, t, i * 0.37).ink(ctx.pal.leafAt(0.15 + t * 0.85)).glow(ctx.pal.glow, t ** 4 * ctx.lit) }) }) },
  streamers(ctx, m, sk) { m.at(); arcs(ctx, sk, (pts, L, i) => { for (let k = 0; k < 3; k++) { const o = mul(ctx.rng.dir(), L * 0.05); tube(m, pts.map((p, j) => mad(p, o, j / pts.length * 2)), { sides: 5, radius: t => L * 0.007 * (1.2 - t), cap: 'point', paint: t => m.skin(0.7, 0.4).flex(L * 0.4, t, i * 0.37 + k * 0.1).ink(ctx.pal.threadAt(t)).glow(ctx.pal.glow2, t ** 3 * 0.8 * ctx.lit) }) } }) },
  plumes(ctx, m, sk) { m.at(); arcs(ctx, sk, (pts, L, i) => { tube(m, pts, { sides: 6, radius: t => L * 0.012 * (1.2 - t), paint: t => m.skin(0.5, 0.5).flex(L * 0.16, t, i * 0.37).ink(ctx.pal.leafAt(t)).glow() }); const n = ctx.count(90); for (let j = 0; j < n; j++) { const t = mix(0.15, 1, j / n), q = pts[Math.min(pts.length - 1, Math.floor(t * (pts.length - 1)))]; turned(m, q, norm(add(ctx.rng.dir(), [0, 0.2, 0])), L * 0.005, [[1, 0], [0.8, 10], [0, 24 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08))]], { sides: 4, paint: v => m.flex(L * 0.16, t, i * 0.37).ink(ctx.pal.threadAt(v)).glow(ctx.pal.glow, v * 0.3 * ctx.lit) }) } }) },
}
