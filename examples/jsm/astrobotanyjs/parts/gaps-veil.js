// Veils: thin sheets that pass light, the way red seaweeds do. Deep in the middle, lit along the margin, veins branching.
import { add, clamp, cross, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { cells } from '../core/noise.js'
import { frames, surface } from '../core/shapes.js'

/** Options for one species of veil, drawn once per plant. */
export const veilShape = r => ({ ruffle: r.range(0.06, 0.3), waves: r.range(1.2, 3.2), lobes: r.int(0, 4), lobe: r.range(0.1, 0.5), veins: r.int(5, 12), twist: r.range(-1.6, 1.6), rise: r.range(0.8, 2), cup: r.range(-0.1, 0.25), fan: r.range(0.9, 1.9), cuts: r.int(3, 7), cutDepth: r.range(0.15, 0.55), pinnae: r.int(9, 18), sori: r.range(0, 1) })

/**
 * One veil from `base` along d, L long and W wide. kind: flame, ribbon, feather, fan.
 * Motion: A metres at the far end, `t0`..`t0 + span` of the swing it carries on, `ph` its rhythm (angle / TAU in a ring).
 * normal fixes the plane (pinnae lie flat in their feather). kids: how many smaller veils may sprout from its margin.
 */
/** flutter: how far the rhythm shifts from midrib to margin. A veil that sprouts from another takes, whole, the rhythm of
 *  the margin it grows from, or the two would part where they meet. */
export function veil(ctx, m, base, d, L, W, o, { kind = 'flame', A = L * 0.4, t0 = 0, span = 1, ph = 0, ph0 = ph, normal, kids = 0, tone = 0, flutter = 0.06 } = {}) {
  const { rng, pal } = ctx, goal = norm(add([0, 1, 0], mul(ctx.drift, 0.55))), q = rng.range(0, TAU)
  // ph0: the rhythm of what it grows from. The veil starts in that rhythm and finds its own a little way out, so siblings that
  // share a root do not tear apart there.
  const phAt = (v, x) => { const k = smooth(0, 0.3, v); return mix(ph0, ph, k) + x * flutter * k }
  m.root(base, d); m.held = true
  const paint = (x, v, edge, vein, p) => {
    const s = t0 + v * span, sori = o.sori > 0.3 ? smooth(0.32, 0.12, cells(p[0] / L * 9 + q, p[1] / L * 9, p[2] / L * 9)[0]) * smooth(0.5, 0.9, v) * (1 - edge) : 0, c = pal.backAt(clamp(0.04 + v * 0.42 + x * 0.22 + tone)).map(k => k * (0.28 + 0.32 * x + 0.16 * v))
    m.flex(A, s, phAt(v, x)).skin(0.92, 0.5, 0.1).ink(c.map((k, i) => mix(mix(k, pal.rim[i], vein * 0.5), pal.rim[i], edge * 0.8)), 0.6 + 0.4 * v).glow(sori > 0.3 ? pal.glow2 : pal.glow, clamp(edge * 0.62 + vein * 0.18 + sori * 0.8) * ctx.lit)
  }
  if (kind === 'fan') { // a polar sheet, cut into lobes, ruffled at the rim, veins running out and forking
    const y = d, side = normal ? norm(cross(d, normal)) : perp(d), n = cross(side, y), fan = o.fan, nu = ctx.k(30, 12), nv = ctx.k(16, 6)
    const r = u => 1 - o.cutDepth * (1 - Math.abs(Math.sin(u * o.cuts * Math.PI)) ** 0.4)
    surface(m, nu, nv, (u, v) => { const th = (u - 0.5) * fan, e = add(mul(y, Math.cos(th)), mul(side, Math.sin(th))), k = v * L * r(u); return add(add(add(base, mul(e, k)), mul(n, (o.ruffle * 0.6 * v * v * Math.sin(th * o.waves * 3 + q + v * 3) + o.cup * 0.4 * v * v) * L)), mul(goal, v * v * L * 0.18)) }, {
      thin: true, paint: (u, v, p) => { const th = (u - 0.5) * fan, edge = smooth(0.8, 1, v / r(u) * 0.98), vein = Math.abs(Math.cos(th * o.veins * 2)) ** 14 * smooth(0.05, 0.4, v) + Math.abs(Math.cos(th * o.veins * 4)) ** 18 * smooth(0.55, 0.9, v); paint(Math.abs(u - 0.5) * 2, v, edge, clamp(vein), p) },
    })
    m.held = false; return [base, mad(base, d, L * 0.9)]
  }
  // A spine that rises into the current, twisting slowly; the sheet hangs either side of it.
  const N = ctx.k(Math.round((kind === 'ribbon' ? 44 : 34) * clamp(L / (ctx.height * 0.4), 0.3, 1)), 6), pts = []; let p = base, e = d
  for (let i = 0; i <= N; i++) { const t = i / N; pts.push(p); p = mad(p, e, L / N); e = norm(add(steer(e, goal, o.rise / N * (kind === 'ribbon' ? 0.7 : 1)), [Math.cos(q + t * 5) * 0.05, 0, Math.sin(q + t * 4) * 0.05])) }
  const fs = frames(pts), width = v => kind === 'ribbon' ? W * 0.42 * Math.min(1, v * 9) ** 0.5 * (1 - v ** 5 * 0.75) : kind === 'feather' ? W * 0.05 * (1 - v * 0.6) : W * Math.sin(Math.PI * Math.min(1, 0.05 + v * 0.98)) ** 0.62 * (1 + o.lobe * 0.35 * Math.sin(v * Math.max(1, o.lobes) * Math.PI) ** 2)
  const plane = v => { const f = fs[Math.round(v * N)], s = normal ? norm(cross(f.y, normal)) : rotate(f.x, f.y, o.twist * v + q), nn = cross(s, f.y); return { f, s, nn } }
  const ruff = kind === 'ribbon' ? o.ruffle * 1.25 : kind === 'feather' ? 0 : o.ruffle
  const at = (u, v) => { const { f, s, nn } = plane(v), x = (u - 0.5) * 2, w = width(v); return add(add(f.o, mul(s, x * w)), mul(nn, (Math.abs(x) ** 2.2 * ruff * Math.sin(v * o.waves * (kind === 'ribbon' ? 2.5 : 1.6) * TAU + x * 1.3 + q) + o.cup * x * x * 0.4) * w * 1.6)) }
  surface(m, ctx.k(kind === 'feather' ? 4 : 12, 4), N, at, { thin: true, paint: (u, v, pp) => { const x = Math.abs(u - 0.5) * 2, mid = 1 - smooth(0, 0.1, x), lat = Math.abs(Math.sin((v * o.veins - x * 0.9) * Math.PI)) ** 14 * (1 - x * 0.5), fine = Math.abs(Math.sin((v * o.veins * 2 - x * 1.9) * Math.PI)) ** 20 * smooth(0.45, 0.9, x); paint(x, v, Math.max(smooth(0.7, 1, x), kind === 'ribbon' ? 0 : smooth(0.93, 1, v)), clamp(mid * 0.8 + (kind === 'ribbon' ? 0 : lat + fine * 0.6)), pp) } })
  m.held = false
  if (kind === 'feather') for (let i = 0, n = o.pinnae; i < n; i++) { // pinnae lie flat in the feather, longest in the middle
    const v = mix(0.08, 0.96, i / n), { f, s, nn } = plane(v), side = i % 2 ? 1 : -1, l = L * 0.24 * Math.sin(Math.PI * Math.min(1, v * 0.95 + 0.05)) ** 0.6, dir = norm(add(mul(s, side), mul(f.y, 0.75)))
    veil(ctx, m, add(f.o, mul(s, side * width(v))), dir, l, l * 0.3, o, { kind: 'flame', A, t0: t0 + v * span, span: span * 0.25, ph: phAt(v, 1), flutter: 0, normal: nn, tone: tone + 0.05 })
  }
  for (let i = 0; i < kids; i++) { // proliferations: small veils from the margin, overlapping their parent like flames
    const v = rng.range(0.35, 0.92), side = rng.sign(), { f, s } = plane(v), dir = norm(add(add(mul(f.y, 0.8), mul(s, side * 0.7)), mul(goal, 0.3)))
    const Lk = L * rng.range(0.3, 0.5), Wk = W * rng.range(0.35, 0.55); rng.next()
    veil(ctx, m, add(f.o, mul(s, side * width(v) * 0.85)), dir, Lk, Wk, o, { kind: kind === 'ribbon' ? 'ribbon' : 'flame', A, t0: t0 + v * span, span: span * (1 - v) * 0.8, ph: phAt(v, 0.85), flutter: 0, tone: tone + 0.08 })
  }
  return pts
}
