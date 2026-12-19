// Things that hang from, or ride along with, something that moves.
import { clamp, curve, mix, TAU } from '../core/math.js'
import { tube } from '../core/shapes.js'

/**
 * Draw parts with fn(), then give every vertex they wrote one shared motion, decided by where it is:
 * rule([x, y, z]) -> [amount, along, phase] (metres the far end may drift, 0..1 along the swing, rhythm) and optionally a pivot [x, y, z],
 * then the stem's flex and rhythm under it (bind). So a cocoon, its thread and what is inside it swing as one thing, and nothing comes loose.
 * rule(p, i) may return null to leave vertex i as it was drawn.
 */
export function ride(m, rule, fn) {
  const from = m.n; fn()
  for (let i = from; i < m.n; i++) {
    const r = rule([m.posA[i * 3], m.posA[i * 3 + 1], m.posA[i * 3 + 2]], i); if (!r) continue; m.bindA[i * 4 + 2] = r[0]; m.skinA[i * 4 + 3] = clamp(r[1]); m.bindA[i * 4 + 3] = r[2] - Math.floor(r[2])
    if (r[3]) { const j = i * 7; m.rootA[j] = r[3][0]; m.rootA[j + 1] = r[3][1]; m.rootA[j + 2] = r[3][2]; m.rootA[j + 3] = 0; m.rootA[j + 4] = 1; m.rootA[j + 5] = 0; m.rootA[j + 6] = 1 }
    if (r[4] !== undefined) { m.bindA[i * 4] = r[4]; m.bindA[i * 4 + 1] = (r[5] ?? 0) - Math.floor(r[5] ?? 0) }
  }
}
/** A dead or living bough to hang things from: rises, arches over, ends in the air. Returns its points and at(t). */
export function bough(ctx, m, { span = 0.5, girth = 0.035 } = {}) {
  const { rng, pal, height: H } = ctx, s = H * span, w = H * girth, k = rng.range(-0.12, 0.12) * H, pts = curve([[-s, 0, 0], [-s * 0.98, H * 0.34, k * 0.4], [-s * 0.6, H * 0.78, k], [0, H * 0.96, k * 0.5], [s * 0.62, H * 0.88, -k * 0.5], [s * 1.05, H * 0.7, -k]], ctx.k(46, 18)), at = t => pts[Math.round(clamp(t) * (pts.length - 1))]
  m.at(); tube(m, pts, { keepRoot: true, sides: ctx.sides(14), cap: 'point', radius: t => w * (1.3 - t * 1.15) * (1 + 0.9 * Math.exp(-t * 22)) * (1 + 0.1 * Math.sin(t * 37)), section: (a, t) => 1 + 0.12 * Math.sin(a * 5 + t * 14), paint: (t, a, p) => m.root(at(t), [0, 1, 0], false).bind(t * 0.35, 0.1).flex(0).skin(0.15, 0.35).ink(ctx.mark(pal.stemAt(0.05 + t * 0.6), p, t), 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(a))).glow() })
  return { pts, at, bind: t => m.bind(t * 0.35, 0.1) }
}
