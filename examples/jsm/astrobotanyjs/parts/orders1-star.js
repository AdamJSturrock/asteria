// Starpods: woody stars of boat-shaped pods, each split along its top on one polished, lit seed; stars of strap tepals for flowers.
import { add, clamp, cross, GOLDEN, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { mixc, scale, slab } from './orders1.js'

const SEED = [[0, 0], ...PROFILES.drop] // a drop closed at its foot

/**
 * A star of k woody pods round c in the plane square to `up`. R: pod length. gape: how far the pods have split (0 shut .. 1 wide).
 * o: { k, width, depth, beak, gape, wrinkle }. Seeds shine and light up as the pods open.
 */
export function starpod(ctx, m, c, up, R, o, { phase = 0, amp = 0.05, along = 0.5, through = false } = {}) {
  const { pal, rng } = ctx, x0 = perp(up), z0 = cross(up, x0), seed = rng.range(0, 30), a0 = rng.range(0, TAU), gape = o.gape * rng.range(0.7, 1.15)
  for (let i = 0; i < o.k; i++) {
    const a = a0 + i / o.k * TAU + rng.range(-0.06, 0.06), e = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), side = norm(cross(up, e)), L = R * rng.range(0.88, 1.08), W = L * o.width
    const lift = v => o.beak * smooth(0.6, 1, v) ** 2 * L + (through ? 0 : -0.08 * L * v)
    slab(ctx, m, (x, v) => {
      const w = W * Math.sin(Math.PI * clamp(v * 0.97 + 0.02) ** 0.6) ** 0.8, open = 1 + gape * 0.9 * smooth(0.1, 0.5, v) * smooth(1, 0.7, v), X = x
      return add(add(c, mul(e, L * (0.08 + v * 0.92))), add(mul(side, X * w * open), mul(up, (X * X * (1 + gape * 0.6) - 1) * w * o.depth + lift(v))))
    }, {
      nx: 8, nv: 10, lip: 2, thick: (x, v) => L * (0.06 * (1 - 0.4 * Math.abs(x)) + 0.015),
      paint: (zone, x, v, p) => {
        const n = fbm(p[0] / L * 6 + seed, p[1] / L * 6, p[2] / L * 6, 4), groove = Math.abs(Math.sin(v * 22 + x * 3 + n * 4)) ** 6 * o.wrinkle
        m.flex(amp, along + v * 0.15, phase)
        if (zone === 0) m.skin(0.08, 0.2).ink(scale(mixc(pal.stemAt(clamp(0.35 + n * 0.4 + v * 0.2)), [0.26, 0.16, 0.1], 0.55), 1 - groove * 0.55), 0.5 + 0.5 * (1 - groove)).glow()
        else if (zone === 1) m.skin(0.25, 0.55).ink(mixc(pal.backAt(clamp(0.3 + v * 0.3)), [0.6, 0.46, 0.3], 0.68), 0.45 + 0.4 * smooth(0, 0.5, v)).glow(pal.glow, (1 - smooth(0.2, 0.6, Math.abs(v - 0.45) * 2)) * gape * 0.4 * ctx.lit)
        else m.skin(0.1, 0.3).ink(scale(pal.stemAt(0.3), 0.6), 0.7).glow()
      },
    })
    // The seed sits in the split, polished and lit; shut pods keep theirs dark.
    const sp = add(add(c, mul(e, L * 0.48)), mul(up, -W * o.depth * 0.25 + lift(0.45)))
    turned(m, sp, norm(add(e, mul(up, 0.3))), W * 0.42, SEED, { sides: ctx.sides(9), section: t => 0.78 + 0.22 * Math.abs(Math.cos(t)), paint: v => m.flex(amp, along + 0.07, phase).skin(0.3, 1, 0.45).ink(mixc(scale(mixc(pal.stemAt(0.4), [0.3, 0.17, 0.08], 0.5), 0.6), pal.tip, v * v * 0.5), 0.6 + 0.4 * v).glow(pal.glow2, gape * (0.4 + 0.6 * v) * ctx.lit) })
  }
  // The boss the pods grow from, closed underneath round the stem that may pass through it.
  turned(m, mad(c, up, -R * 0.08), up, R * 0.09, [[0, -0.05], [0.6, 0], [1, 0.5], [0.95, 1.2], [0.5, 1.7], [0, 1.85]], { sides: ctx.sides(9), paint: v => m.flex(amp, along, phase).skin(0.1, 0.3).ink(scale(pal.stemAt(0.35), 0.7 + 0.3 * v)).glow() })
}

/** A flower of many narrow tepals in a spiral, a boss of stamens in the middle. */
export function strapstar(ctx, m, c, up, L, o, { phase = 0, amp = 0.05, along = 0.5 } = {}) {
  const { pal, rng } = ctx, x0 = perp(up), z0 = cross(up, x0)
  for (let i = 0; i < o.tepals; i++) {
    const age = i / o.tepals, a = i * GOLDEN, e = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), el = mix(1.45, 0.5, age), l = L * mix(1, 0.55, age) * rng.range(0.85, 1.1), N = ctx.k(8, 4), side = norm(cross(up, e)), pts = []; let p = mad(c, e, L * 0.05), d = norm(add(mul(up, Math.cos(el)), mul(e, Math.sin(el))))
    for (let k = 0; k <= N; k++) { pts.push(p); p = mad(p, d, l / N); d = norm(add(d, mul(up, -o.droop * 0.15))) }
    surface(m, ctx.k(3, 2), N, (u, v) => { const k = Math.round(v * N), x = (u - 0.5) * 2, w = L * o.strap * Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.15)) ** 0.5; return add(pts[k], add(mul(side, x * w), mul(up, x * x * w * 0.3))) }, { thin: true, paint: (u, v) => m.flex(amp, along + v * 0.2, phase).skin(0.7, 0.6, 0.1).ink(mixc(pal.discAt(clamp(0.3 + v * 0.6 + age * 0.1)), pal.rim, smooth(0.8, 1, v) * 0.4), 0.6 + 0.4 * v).glow(pal.glow, (1 - v) * 0.35 * ctx.lit) })
  }
  for (let i = 0, n = ctx.count(24); i < n; i++) { const a = i * GOLDEN, q = Math.sqrt((i + 0.5) / n), e = add(mul(x0, Math.cos(a) * q), mul(z0, Math.sin(a) * q)); turned(m, add(c, mul(e, L * 0.12)), norm(add(up, mul(e, 0.8))), L * 0.025, PROFILES.club, { sides: 4, paint: v => m.flex(amp, along, phase).skin(0.5, 0.6).ink(mixc(pal.rim, pal.tip, v)).glow(pal.glow2, v * 0.5 * ctx.lit) }) }
}
