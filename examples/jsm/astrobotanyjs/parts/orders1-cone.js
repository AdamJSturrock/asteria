// Coneblooms: heavy waxy bowls round a spiral cone that opens scale by scale, each open scale showing a lit seed on a thread.
import { add, clamp, cross, GOLDEN, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { PROFILES, tube, turned } from '../core/shapes.js'
import { limbTube } from './stems.js'
import { hold, mixc, scale, slab } from './orders1.js'

/** Smooth grey bark with pale lenticels, glossy where it is young. */
export function bark(ctx, m, sk) {
  const { pal } = ctx, seed = ctx.rng.range(0, 40)
  m.skin(0.15, 0.35)
  for (const l of sk.limbs) limbTube(ctx, m, l, { sides: l.depth ? 9 : 16, color: (t, T, a, p) => { const n = fbm(p[0] * 9 + seed, p[1] * 2.5, p[2] * 9, 3), len = smooth(0.62, 0.8, Math.abs(Math.sin(p[1] * 80 + n * 6)) * smooth(0.3, 0.6, n + 0.5)); return mixc(mixc(pal.stemAt(T * 0.8), [0.32, 0.31, 0.3], 0.3 * (1 - T)), pal.rim, len * 0.16) } })
}

/**
 * One waxy tepal as a thick spoon in frame (c, up, out). L long. el: how far it leans out from `up`, bend: extra outward curl to its tip.
 * o: { width, cup, flush }. tone: 0 outer whorl, 1 inner.
 */
function tepal(ctx, m, c, up, out, L, el, bend, o, tone, { phase, amp, along }) {
  const { pal } = ctx, side = norm(cross(up, out)), seed = ctx.rng.range(0, 30)
  const dir = v => { const a = el + bend * v * v; return add(mul(up, Math.cos(a)), mul(out, Math.sin(a))) }, K = 12, sp = [c]
  for (let k = 1; k <= K; k++) sp.push(mad(sp[k - 1], dir((k - 0.5) / K), L / K))
  const at = v => { const x = clamp(v) * K, i = Math.min(K - 1, Math.floor(x)); return add(sp[i], mul(sub(sp[i + 1], sp[i]), x - i)) }
  slab(ctx, m, (x, v) => { const d = dir(v), nrm = norm(cross(side, d)), w = L * o.width * Math.sin(Math.PI * Math.min(1, v ** 0.75 * 0.97 + 0.03)) ** 0.6 * (0.35 + 0.65 * smooth(0, 0.25, v)); return add(at(v), add(mul(side, x * w), mul(nrm, -(x * x) * w * o.cup + Math.sin(x * 3 + seed) * w * 0.03))) }, {
    nx: 10, nv: 12, lip: 3, thick: (x, v) => L * (0.05 * (1 - 0.5 * Math.abs(x)) * (1 - 0.4 * v) + 0.012),
    paint: (zone, x, v, p) => {
      const n = fbm(p[0] * 8 / L + seed, p[1] * 8 / L, p[2] * 8 / L, 2), vein = Math.abs(Math.sin(x * 7 + n)) ** 16 * 0.3, flush = (1 - smooth(0, 0.6, v)) * o.flush
      m.flex(amp, along + v * 0.1, phase)
      if (zone === 0) m.skin(0.7, 0.85, 0.12).ink(mixc(mixc(pal.backAt(clamp(0.55 + v * 0.4 + n * 0.15)), scale(pal.disc, 0.8), flush), pal.rim, smooth(0.85, 1, v) * 0.4), 0.7 + 0.3 * v).glow()
      else if (zone === 1) m.skin(0.78, 0.9, 0.18).ink(mixc(mixc(pal.discAt(clamp(0.55 + v * 0.45 + tone * 0.1)), pal.disc, flush * 0.6 + vein), pal.rim, smooth(0.8, 1, v) * 0.5), 0.55 + 0.45 * smooth(0, 0.5, v)).glow(pal.glow, ((1 - smooth(0, 0.55, v)) * 0.65 + vein * 0.6) * ctx.lit)
      else m.skin(0.7, 0.8).ink(pal.rim, 0.9).glow()
    },
  })
}

/**
 * The spiral cone. open: how far up the spiral the scales have lifted (0 none .. 1 all). Lifted scales show a lit seed; ripe ones hang on threads.
 */
function cone(ctx, m, c, up, L, r, n, open, { phase, amp, along, ripe = 0, stamens = 0 }) {
  const { pal, rng } = ctx, x0 = perp(up), z0 = cross(up, x0)
  tube(m, [c, mad(c, up, L * 0.5), mad(c, up, L)], { sides: ctx.sides(10), radius: t => r * (0.75 - 0.35 * t), paint: t => m.flex(amp, along, phase).skin(0.4, 0.6).ink(pal.nubAt(0.2 + t * 0.3)).glow() })
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, a = i * GOLDEN, e = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), q = mad(c, up, L * (0.05 + t * 0.88)), rr = r * Math.sin(Math.PI * mix(0.18, 0.95, t)) ** 0.5, lift = smooth(t - 0.12, t + 0.02, open), s = r * 0.42 * (1.05 - t * 0.4)
    const d = norm(add(mul(up, 1 - lift * 0.6), mul(e, 0.35 + lift * 1.1))), base = mad(q, e, rr * 0.7)
    turned(m, base, d, s, [[0.55, 0], [0.9, 0.5], [0.85, 1.3], [0.45, 2], [0, 2.3]], { sides: ctx.sides(6), section: th => 0.65 + 0.35 * Math.abs(Math.cos(th)), paint: v => m.flex(amp, along, phase).skin(0.4, 0.7, 0.1).ink(mixc(pal.nubAt(0.25 + v * 0.35), pal.disc, lift * 0.5), 0.55 + 0.45 * v).glow(pal.glow2, v * v * 0.45 * ctx.lit) })
    if (lift > 0.3) { // the seed under a lifted scale, red and lit; ripe ones drop on a silk thread
      const sd = mad(base, e, s * 0.5), hang = ripe && rng.chance(ripe) ? r * rng.range(1.5, 4) : 0, sp = hang ? add(sd, [0, -hang, 0]) : sd
      if (hang) tube(m, [sd, add(sd, add(mul(e, hang * 0.2), [0, -hang * 0.5, 0])), sp], { sides: 3, radius: () => r * 0.03, paint: k => m.flex(amp + hang * 0.6, along + k * 0.4, phase + i * 0.1).ink(pal.thread).glow() })
      turned(m, mad(sp, [0, -1, 0], s * 0.5), [0, 1, 0], s * 0.55, PROFILES.ball, { sides: ctx.sides(7), paint: () => m.flex(amp + hang * 0.6, along + (hang ? 0.4 : 0), phase + i * 0.1).skin(0.6, 0.95, 0.2).ink(pal.tip).glow(pal.glow2, 0.85 * ctx.lit) })
    }
  }
  for (let i = 0; i < stamens; i++) { // a crowded ring of curled stamens under the cone
    const a = i * GOLDEN, e = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), q = mad(c, e, r * 0.6), k = r * rng.range(0.07, 0.1)
    turned(m, q, norm(add(mul(e, 1.2), mul(up, 0.6))), k, [[0.8, 0], [1, 3], [0.9, 6], [0.4, 8], [0, 8.6]], { sides: 4, bend: v => mul(up, -v * v * k * 3), section: th => 0.5 + 0.5 * Math.abs(Math.cos(th)), paint: v => m.flex(amp, along, phase).skin(0.5, 0.6).ink(mixc(pal.rim, pal.tip, v)).glow(pal.glow2, v * 0.2 * ctx.lit) })
  }
}

/** One flower at a branch tip. stage: bud, open or fruit. R: its radius. o: shared flower options. */
export function conebloom(ctx, m, f, R, o, stage, { phase = 0 } = {}) {
  const { rng } = ctx, up = f.y, x0 = perp(up), z0 = cross(up, x0), amp = R * 0.15, a0 = rng.range(0, TAU)
  // Neck, tepals, cone, scales and the seeds on their silk are one body about the twig tip, so a beat moves them together.
  hold(m, f.o, up)
  // A short knobbed neck lifts the flower off its twig.
  tube(m, [mad(f.o, up, -R * 0.05), mad(f.o, up, R * 0.12)], { sides: ctx.sides(8), radius: t => R * (0.07 + 0.05 * t), paint: () => m.flex(0).skin(0.3, 0.5).ink(ctx.pal.stemAt(0.8)).glow() })
  const c = mad(f.o, up, R * 0.12)
  if (stage !== 'fruit') for (let w = 0; w < o.whorls; w++) {
    const k = o.tepals, outer = 1 - w / Math.max(1, o.whorls - 1), el = stage === 'bud' ? 0.08 + outer * 0.06 : mix(o.inner, o.outer, outer), L = R * (stage === 'bud' ? 0.75 : 1) * mix(0.82, 1, outer) * (o.star ? 1.1 : 1)
    for (let i = 0; i < k; i++) { const a = a0 + (i + w * 0.5) / k * TAU + rng.range(-0.08, 0.08), out = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))); tepal(ctx, m, mad(c, out, R * 0.06), up, out, L * rng.range(0.92, 1.06), el + rng.range(-0.06, 0.06), stage === 'bud' ? -0.1 : o.bend * outer, o, 1 - outer, { phase: phase + i * 0.03, amp, along: 0.5 }) }
  }
  m.flex(amp, 0.5, phase)
  if (stage !== 'bud') cone(ctx, m, c, up, R * (stage === 'fruit' ? 0.75 : 0.5), R * (stage === 'fruit' ? 0.2 : 0.14), ctx.count(stage === 'fruit' ? 70 : 46), stage === 'fruit' ? 1.05 : o.open, { phase, amp, along: 0.5, ripe: stage === 'fruit' ? 0.5 : 0, stamens: stage === 'fruit' ? 0 : ctx.count(50) })
  m.at()
}
