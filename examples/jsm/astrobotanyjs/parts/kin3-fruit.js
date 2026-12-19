// Kin3 fruit: what the orchard and forest species hang out, each Earthly at alien 0 and its own creature at 1.
import { add, clamp, mix, norm, smooth, TAU, GOLDEN } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { arc, arm3, AXIS, begin, rod, SHUT, blend, hex, lathe, petal, studs, sw, toward } from './kin3.js'

const stalk = (ctx, m, o, size, len, w, a1 = 0.3, ink) => rod(ctx, m, [[0, 0, 0], [0.015, len * 0.5, 0.01], [0, len, 0]], t => w * (1.2 - t * 0.4), t => { sw(m, o, size, t * a1); m.skin(0.2, 0.3).ink(ink ?? ctx.pal.stemAt(0.55)).glow() })

/** Apple: a hanging fruit with a dimpled crown. Further gone its skin clears over a lit five-point core and its sepals curl out as feelers. */
export function apple(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, clear = A > 0.5, skin = toward(K.C.tip, pal.disc, A, 0.05, 0.8), cheek = toward(hex('#d9c45a'), pal.rim, A, 0.1, 0.7), lobes = K.o.lobes ?? 5
  begin(m, f, size, o); stalk(ctx, m, o, size, 0.38, 0.025)
  const prof = v => { const q = Math.PI * v; return [0.44 * Math.sin(q) ** 0.85 * (1 + 0.1 * Math.cos(q)), 0.62 - 0.37 * Math.cos(q) + 0.12 * Math.exp(-((v / 0.12) ** 2)) - 0.08 * Math.exp(-(((1 - v) / 0.12) ** 2))] }
  lathe(ctx, m, AXIS, 14, 10, prof, (v, u) => { const a = u * TAU, side = 0.5 + 0.5 * Math.cos(a + o.tone * 6), rib = Math.abs(Math.cos(a * lobes / 2)) ** 18 * Math.sin(Math.PI * v); sw(m, o, size, 0.3 + 0.6 * v); m.skin(clear ? 0.72 : 0.35, 0.85, clear ? 0.25 : 0.05).ink(blend(skin, cheek, side * 0.45), 0.7 + 0.3 * v).glow(pal.glow2, (clear ? 0.06 + rib * 0.5 : 0.02 * A) * ctx.lit) },
    { glass: clear, section: (a, v) => 1 + 0.035 * Math.cos(a * lobes) * smooth(0.5, 1, v) })
  if (clear) { // the core: five seed chambers round a lit thread, walls of clear membrane between them
    rod(ctx, m, [[0, 0.38, 0], [0, 0.9, 0]], () => 0.018, t => { sw(m, o, size, 0.4 + 0.5 * t); m.skin(0.7, 0.6).ink(pal.discAt(0.6)).glow(pal.glow, 0.6 * ctx.lit) })
    for (let i = 0; i < lobes; i++) {
      const a = (i + 0.5) / lobes * TAU, d = [Math.cos(a), 0.35, Math.sin(a)]
      petal(ctx, m, AXIS, i / lobes * TAU, { r: v => v * 0.2, y: v => 0.5, w: () => 0.13, nu: 1, nv: 2 }, (u, v) => { sw(m, o, size, 0.6); m.skin(0.95, 0.4).ink(pal.discAt(0.3 + v * 0.4)).glow(pal.glow, 0.15 * ctx.lit) })
      turned(m, [d[0] * 0.08, 0.6, d[2] * 0.08], norm(d), 0.05, SHUT.drop, { sides: 5, paint: v => { sw(m, o, size, 0.6); m.skin(0.7, 0.9).ink(pal.tip).glow(pal.glow2, (0.5 + 0.5 * v) * ctx.lit) } })
    }
  }
  // Sepals at the calyx: dry crumbs on Earth, feelers that curl back over the fruit further out.
  // Sepals at the calyx: dry crumbs on Earth; further gone, feelers that trail under the fruit like a jelly's.
  const len = 0.07 + 1.5 * A * (K.o.reach ?? 1)
  for (let i = 0; i < lobes; i++) { const a = i / lobes * TAU + 0.3, p = [Math.cos(a) * 0.05, 0.9, Math.sin(a) * 0.05], d = [Math.cos(a), 0.5, Math.sin(a)]; arm3(ctx, m, o, size, arc(p, d, len, { n: A > 0.3 ? 9 : 3, curl: -0.1, side: [-Math.sin(a), 0, Math.cos(a)], lift: 2.2 * A, wob: 0.9 * A, seed: i + o.tone * 9 }), 0.02 + 0.012 * A, { a0: 0.9, a1: 1, bead: A > 0.3 ? 1.6 : 0, glow: A, ink: t => blend(pal.stemAt(0.4), blend(skin, pal.threadAt(t), t), A) }) }
}

/** Orange: a round fruit with a pitted rind. Further gone the rind turns to glass over lit segments full of glowing drops. */
export function orange(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, clear = A > 0.45, rind = toward(K.C.tip, pal.tip, A, 0.05, 0.75), n = K.o.segs ?? 10
  begin(m, f, size, o); stalk(ctx, m, o, size, 0.17, 0.03, 0.15)
  const R = v => 0.46 * Math.sin(Math.PI * v) ** 0.85, Y = v => 0.6 - 0.44 * Math.cos(Math.PI * v) + 0.05 * Math.exp(-((v / 0.1) ** 2))
  lathe(ctx, m, AXIS, 16, 10, v => [R(v), Y(v)], (v, u) => { const a = u * TAU, seam = Math.abs(Math.cos(a * n / 2)) ** 30; sw(m, o, size, 0.15 + 0.8 * v); m.skin(clear ? 0.88 : 0.3, 0.8, clear ? 0.2 : 0).ink(blend(rind, pal.rim, seam * A * 0.6), 0.72 + 0.28 * v).glow(pal.glow2, (clear ? 0.05 + seam * 0.6 : 0.015 * A) * ctx.lit) },
    { glass: clear, section: (a, v) => 1 + 0.018 * Math.sin(a * 23 + v * 31) * Math.sin(a * 17 - v * 19) })
  if (!clear) return
  for (let i = 0; i < n; i++) { // segment walls and the drops between them
    const a = i / n * TAU, b = a + Math.PI / n
    surface(m, 1, ctx.k(4, 3), (u, v) => { const w = 0.1 + 0.8 * v, r = R(w) * mix(0.06, 0.92, u); return [Math.cos(a) * r, Y(w), Math.sin(a) * r] }, { thin: true, paint: (u, v) => { sw(m, o, size, 0.2 + 0.7 * v); m.skin(0.95, 0.5).ink(pal.discAt(0.35 + 0.4 * u)).glow(pal.glow, 0.12 * u * ctx.lit) } })
    for (let k = 0; k < 2; k++) { const v = 0.35 + k * 0.3, r = R(v) * 0.55; turned(m, [Math.cos(b) * r, Y(v), Math.sin(b) * r], [Math.cos(b), 0.2, Math.sin(b)], 0.06, SHUT.drop, { sides: 5, paint: t => { sw(m, o, size, 0.5); m.skin(0.85, 0.95, 0.3).ink(pal.nubAt(0.5 + 0.5 * t)).glow(pal.glow2, (0.45 + 0.4 * t) * ctx.lit) } }) }
  }
  rod(ctx, m, [[0, Y(0.08), 0], [0, Y(0.92), 0]], () => 0.03, t => { sw(m, o, size, 0.2 + 0.7 * t); m.skin(0.7, 0.7).ink(pal.discAt(0.7)).glow(pal.glow, 0.7 * ctx.lit) })
}
