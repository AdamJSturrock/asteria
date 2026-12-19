// Silkpoppies: crumpled silk petals, spurred backs, pepper-pot capsules whose lids glow and shake out light.
import { add, clamp, cross, GOLDEN, lerp, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { hold, mixc, scale } from './orders1.js'

/**
 * A crumpled silk petal as a fan from its claw at c: `up` the flower's axis, `out` the petal's side of it. L long.
 * o: { span, crumple, pleats, cup, blotch, veins }. el: how far it opens from the axis, bend: how much more towards its edge.
 */
export function silk(ctx, m, c, up, out, L, el, bend, o, { phase = 0, amp = 0.1, along = 0.5 } = {}) {
  const { pal, rng } = ctx, side = norm(cross(up, out)), s1 = rng.range(0, 40), s2 = rng.range(0, 40), span = o.span * rng.range(0.85, 1.1)
  const d0 = v => { const a = el + bend * v; return add(mul(up, Math.cos(a)), mul(out, Math.sin(a))) }
  const pos = (u, v) => {
    const f = (u - 0.5) * 2, phi = f * span, R = L * (1 - 0.14 * Math.abs(f) ** 3) * (1 + 0.05 * Math.sin(phi * 9 + s1)), d = d0(v), n = cross(side, d), r = R * v
    const crum = L * o.crumple * (fbm(f * 2.6 + s1, v * 3.2, s2, 3) * 0.7 + fbm(f * 8 + s2, v * 9, s1, 2) * 0.3) * v ** 0.7 + L * 0.018 * Math.sin(phi * o.pleats) * v
    return add(c, add(add(mul(d, r * Math.cos(phi)), mul(side, r * Math.sin(phi))), mul(n, crum + L * o.cup * f * f * v)))
  }
  if (!m.held) m.root(c, up) // inside a held flower the petal beats with the rest of it
  surface(m, ctx.k(18, 8), ctx.k(12, 6), pos, { thin: true, paint: (u, v) => {
    const f = (u - 0.5) * 2, vein = Math.abs(Math.sin(f * span * o.veins)) ** 18 * smooth(0.1, 0.4, v), b = smooth(o.blotch + 0.06, o.blotch - 0.04, v), ring = Math.exp(-(((v - o.blotch - 0.04) / 0.05) ** 2)), edge = smooth(0.85, 1, v)
    const c2 = mixc(mixc(mixc(pal.discAt(clamp(0.4 + v * 0.45)), pal.rim, edge * 0.5), scale(pal.throat, 0.5), b * 0.85), pal.thread, vein * 0.25)
    m.flex(amp, along + v * (1 - along), phase).skin(0.9, 0.45, 0.3).ink(c2, 0.6 + 0.4 * v).glow(pal.glow, (ring * 0.6 + vein * 0.2) * ctx.lit)
  } })
}

/** The pepper-pot: a ribbed urn under a flat rayed lid that glows, pores round its shoulder, motes of light drifting off. h tall. */
export function capsule(ctx, m, c, up, h, o, { phase = 0, amp = 0.05, along = 0.5, ripe = 1 } = {}) {
  const { pal, rng } = ctx, x0 = perp(up), z0 = cross(up, x0), rc = h * o.fat, rays = o.rays, seed = rng.range(0, 30)
  const ring = (a, r, y) => add(c, add(add(mul(x0, Math.cos(a) * r), mul(z0, Math.sin(a) * r)), mul(up, y)))
  const rad = v => rc * (0.42 + 0.58 * Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.04)) ** 0.55) * (1 - 0.32 * smooth(0.82, 1, v))
  if (!m.held) m.root(c, up)
  surface(m, ctx.k(rays * 4, 16), ctx.k(12, 6), (u, v) => { const a = u * TAU; return ring(a, rad(v) * (1 + 0.07 * Math.cos(a * rays)) * (0.4 + 0.6 * smooth(0, 0.08, v)), v * h) }, { loop: true, paint: (u, v) => {
    const a = u * TAU, rib = Math.cos(a * rays) * 0.5 + 0.5, pore = Math.exp(-(((v - 0.86) / 0.045) ** 2)) * smooth(0.25, 0, Math.abs(Math.sin(a * rays / 2 + Math.PI / 2))) * ripe
    m.flex(amp, along, phase).skin(0.35, 0.65, 0.1).ink(scale(mixc(pal.leafAt(clamp(0.3 + v * 0.4 + rib * 0.15)), pal.rim, smooth(0.9, 1, v) * 0.3 + rib * 0.1), 1 - pore * 0.75), 0.6 + 0.4 * rib).glow(pal.glow2, pore * ripe * ctx.lit)
  } })
  // The lid: a flat disc with raised rays and a scalloped edge, the plant's own lamp.
  const rl = rc * 0.95, top = h * 1.0
  surface(m, ctx.k(rays * 6, 24), ctx.k(5, 3), (u, v) => { const a = u * TAU, k = Math.cos(a * rays) * 0.5 + 0.5, r = rl * v * (1 + 0.1 * k * v), y = top + rc * (0.12 * (1 - v * v) + 0.1 * k ** 6 * v - 0.08 * smooth(0.85, 1, v)); return ring(a, r, y) }, { loop: true, paint: (u, v) => {
    const k = (Math.cos(u * TAU * rays) * 0.5 + 0.5) ** 6
    m.flex(amp, along, phase).skin(0.6, 0.8, 0.2).ink(mixc(pal.nubAt(0.5 + v * 0.3), pal.tip, k), 0.7 + 0.3 * k).glow(pal.glow2, (0.25 + k * 0.75) * smooth(0.1, 0.5, v) * ripe * ctx.lit)
  } })
  // Motes shaken out of the pores, still held on fine lit silk that rises from the pore and sways them as it drifts.
  if (ripe > 0.5) for (let i = 0, n = ctx.count(o.motes); i < n; i++) {
    const a = (Math.floor(rng.next() * rays) + 0.5) / rays * TAU, q = ring(a, rc * rng.range(1.1, 2.6), h * rng.range(0.9, 2.2)), k = rc * rng.range(0.04, 0.08), pore = ring(a, rad(0.86) * 0.98, h * 0.86), lift = add(lerp(pore, q, 0.5), mul(up, h * 0.25))
    tube(m, [pore, lerp(pore, lift, 0.6), lift, lerp(lift, q, 0.6), mad(q, up, -k * 0.8)], { sides: 3, cap: 'none', radius: t => rc * 0.012 * (1 - t * 0.4), paint: t => m.flex(amp + h * 0.6 * t, along + (1 - along) * t, phase + i * 0.13 * t).skin(0.8, 0.6).ink(mixc(pal.threadAt(0.5), pal.tip, t)).glow(pal.glow2, t * 0.5 * ctx.lit) })
    turned(m, mad(q, up, -k), up, k, PROFILES.ball, { sides: 5, paint: () => m.flex(amp + h * 0.6, 1, phase + i * 0.13).skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) })
  }
}

/** A ring of stamens round the capsule's foot: fine filaments with dusty anthers. */
export function stamens(ctx, m, c, up, r, L, n, { phase = 0, amp = 0.05, along = 0.5 } = {}) {
  const { pal, rng } = ctx, x0 = perp(up), z0 = cross(up, x0)
  for (let i = 0; i < n; i++) {
    const a = i * GOLDEN, e = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), p = mad(c, e, r), d = norm(add(mul(up, 1), mul(e, rng.range(0.4, 1.1)))), l = L * rng.range(0.7, 1.1)
    turned(m, p, d, l * 0.035, [[0.5, 0], [0.35, 10], [0.4, 22], [1.8, 24], [1.6, 26.5], [0, 27.5]], { sides: 4, paint: v => m.flex(amp, along, phase).skin(0.4, 0.5).ink(v > 0.85 ? pal.tip : scale(pal.throat, 0.7)).glow(pal.glow2, v > 0.85 ? 0.3 * ctx.lit : 0) })
  }
}

/**
 * A columbine-like flower facing `face`: spreading pointed sepals, and five petals that are each a lip in front and a long spur
 * swept back, ending in a lit nectar knob.
 */
export function spurred(ctx, m, c, face, L, o, { phase = 0, amp = 0.1, along = 0.5 } = {}) {
  const { pal, rng } = ctx, x0 = perp(face), z0 = cross(face, x0), back = mul(face, -1)
  hold(m, c, face) // sepals, spurs, knobs, petals and stamens beat as one flower
  for (let i = 0; i < 5; i++) { // sepals
    const a = (i + 0.5) / 5 * TAU, e = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a)))
    silk(ctx, m, mad(c, face, L * 0.05), face, e, L * 0.75, 1.15, 0.2, { span: 0.32, crumple: 0.04, pleats: 6, cup: 0.12, blotch: 0.05, veins: 7 }, { phase, amp, along })
  }
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU, e = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), N = ctx.k(14, 7), l = L * o.spur * rng.range(0.9, 1.1), pts = []; let p = mad(c, e, L * 0.12), d = norm(add(mul(back, 1), mul(e, 0.45)))
    for (let k = 0; k <= N; k++) { pts.push(p); p = mad(p, d, l / N); d = norm(add(d, mul(e, o.flare * 0.12))) }
    tube(m, pts, { sides: ctx.sides(8), radius: t => L * (0.11 * (1 - t) ** 1.3 + 0.012), cap: 'none', paint: t => m.flex(amp, along + t * 0.2, phase).skin(0.75, 0.6, 0.15).ink(mixc(pal.discAt(0.55 + t * 0.2), pal.backAt(0.6), t), 0.6 + 0.4 * (1 - t)).glow(pal.glow, smooth(0.75, 1, t) * 0.4 * ctx.lit) })
    turned(m, pts[N], norm(sub(pts[N], pts[N - 1])), L * 0.035, PROFILES.ball, { sides: 6, paint: () => m.flex(amp, along + 0.2, phase).skin(0.8, 0.95).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) })
    silk(ctx, m, mad(c, e, L * 0.1), face, e, L * 0.42, 0.35, -0.2, { span: 0.55, crumple: 0.03, pleats: 5, cup: -0.25, blotch: 0.12, veins: 6 }, { phase, amp, along })
  }
  stamens(ctx, m, mad(c, face, L * 0.05), face, L * 0.03, L * 0.55, ctx.count(16), { phase, amp, along })
  m.at()
}
