// Team kin2: fruit, seed and cone organs for kin trees. Most hang on a thread from a limb point (hang() in kin2.js).
import { add, clamp, cross, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { blend } from '../core/color.js'
import { cells } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { ride } from './ride.js'
import { burst, hang } from './kin2.js'

/** A round body at c, radius R. o: { ink(v), clear, glow, bumps (cell knobs, 0..1), seed, pits (lit pits at the knobs), stretch }. */
export function orb(ctx, m, c, R, { ink, clear = false, glow = 0, bumps = 0, pits = 0, seed = 0, up = [0, 1, 0], stretch = 1, soft, grain = 2.6 } = {}) {
  const pal = ctx.pal, big = R / ctx.height, nu = ctx.k(big > 0.02 || grain > 3 ? 16 : 10, 6), nv = Math.max(4, nu >> 1), x = perp(up), z = cross(up, x)
  const knob = d => { if (!bumps && !pits) return [0, 1]; const [f1] = cells(d[0] * grain + seed, d[1] * grain, d[2] * grain); return [smooth(0.62, 0.1, f1), f1] }
  surface(m, nu, nv, (u, v) => {
    const a = u * TAU, b = v * Math.PI, d = [Math.cos(a) * Math.sin(b), -Math.cos(b), Math.sin(a) * Math.sin(b)], [k, f1] = knob(d), r = R * (1 + bumps * 0.22 * k - pits * 0.3 * smooth(0.18, 0.02, f1))
    return add(c, add(add(mul(x, d[0] * r), mul(up, d[1] * r * stretch)), mul(z, d[2] * r)))
  }, { loop: true, glass: clear, paint: (u, v, p) => {
    const a = u * TAU, b = v * Math.PI, d = [Math.cos(a) * Math.sin(b), -Math.cos(b), Math.sin(a) * Math.sin(b)], [k, f1] = knob(d), pit = pits * smooth(0.2, 0.04, f1)
    m.skin(soft ?? (clear ? 0.9 : 0.5), clear ? 0.95 : 0.7, clear ? 0.25 : 0.1).ink(ink ? ink(v, k) : pal.discAt(0.3 + v * 0.5), 0.55 + 0.45 * v * (1 - pit * 0.6)).glow(pit > 0.05 ? pal.glow2 : pal.glow, clamp(glow * (0.25 + 0.75 * k) * (clear ? 0.4 : 1) + pit * 0.95) * ctx.lit)
  } })
}

/** Something curled and lit inside a clear fruit: a tapering coil, closed at both ends. */
export function curled(ctx, m, c, r, seed = 0, segs = 18) {
  const pal = ctx.pal, turns = 1.2 + (seed * 3.7 % 1) * 0.8, a0 = seed * 40, N = ctx.k(segs, Math.min(9, segs)), pts = Array.from({ length: N + 1 }, (_, i) => { const t = i / N, a = a0 + t * turns * TAU, q = mix(0.15, 0.7, t); return add(c, [Math.cos(a) * q * r, (t - 0.5) * 0.5 * r, Math.sin(a) * q * r]) })
  tube(m, pts, { sides: ctx.sides(6), cap: 'point', radius: t => r * (t < 0.02 ? 0 : mix(0.3, 0.08, t)), paint: t => m.skin(0.7, 0.8).ink(pal.discAt(0.2 + t * 0.7)).glow(t < 0.25 ? pal.glow2 : pal.glow, (0.3 + 0.7 * (1 - t)) * ctx.lit) })
}

/** A seed ball on a long stalk: a dry spiked ball on Earth; further gone the spikes turn to lit filaments round a clear ball with something curled inside. */
export function seedball(ctx, m, q, drop, R, a, { phase = 0, earth } = {}) {
  const pal = ctx.pal
  hang(ctx, m, q, drop, (e, d) => {
    const c = mad(e, d, R * 0.85), body = blend(earth ?? pal.stemAt(0.5), pal.tip, a * 0.7), clear = a > 0.5
    if (clear) curled(ctx, m, c, R * 0.55, phase)
    orb(ctx, m, c, R * (clear ? 0.8 : 0.6), { ink: v => clear ? pal.discAt(0.4 + v * 0.5) : body.map(x => x * (0.7 + 0.3 * v)), clear, glow: 0.2 + 0.5 * a, bumps: clear ? 0 : 0.8, seed: phase * 13 })
    burst(ctx, m, c, R * (0.75 + 0.9 * a), { n: ctx.count(Math.round(14 + 26 * a)), w: R * 0.06, len: 1, tip: 1.3 + a, ink: t => blend(body, pal.threadAt(t), a), tipInk: blend(body, pal.tip, a), glow: 0.1 + 0.8 * a, sway: 0.05 + 0.25 * a, phase })
    return R * (2.2 + a)
  }, { phase, ink: t => blend(pal.stemAt(0.6), pal.threadAt(t), a) })
}

/** A short bunch of glossy drupes at a shoot: olive-like on Earth, clear with a lit coil inside further gone. o: { n, R, drop, ink } */
export function bunch(ctx, m, q, a, { n = 4, R = ctx.height * 0.01, drop = ctx.height * 0.012, ink, phase = 0, stretch = 1.3 } = {}) {
  const pal = ctx.pal, rng = ctx.rng, clear = a > 0.55
  hang(ctx, m, q, drop, e => {
    for (let i = 0; i < n; i++) {
      const ang = i * 2.4 + phase * 9, r = R * (1 - i * 0.08), c = add(e, [Math.cos(ang) * R * 0.9 * (i ? 1 : 0), -r * stretch * 0.8 - i * R * 0.25, Math.sin(ang) * R * 0.9 * (i ? 1 : 0)])
      if (clear) curled(ctx, m, c, r * 0.6, phase + i * 0.13)
      orb(ctx, m, c, r, { ink: v => clear ? pal.discAt(0.35 + v * 0.55) : (ink ?? pal.tip).map(x => x * (0.65 + 0.35 * v)), clear, glow: 0.15 + 0.6 * a, stretch, seed: phase * 7 + i })
    }
    return R * (stretch + n * 0.3)
  }, { phase, sway: 0.25 })
}

/** An upright barrel cone on top of a limb: scale rings, lit between them further gone. */
export function barrel(ctx, m, q, L, a, { ink, phase = 0, up = [0, 1, 0] } = {}) {
  const pal = ctx.pal, prof = [[0, -0.15], [0.42, 0], [0.5, 0.15], [0.56, 0.6], [0.52, 1.05], [0.36, 1.32], [0, 1.42]], rings = 9
  m.bind(q.flex, q.phase); m.at(); m.anchor(q.p, up); m.held = true
  turned(m, mad(q.p, up, q.r * 0.6), up, L, prof, { sides: ctx.sides(9), section: (t, v) => 1 + 0.09 * Math.abs(Math.sin(v * rings * Math.PI)) + 0.04 * Math.sin(t * 6 + v * 20), paint: v => { const gap = smooth(0.85, 1, Math.cos(v * rings * Math.PI * 2)) * smooth(0.1, 0.3, v) * smooth(0.95, 0.75, v); m.flex(L * 0.03, v, phase).skin(0.3, 0.55).ink(blend(ink ?? pal.stemAt(0.6), pal.discAt(0.3 + v * 0.5), a * 0.6).map(x => x * (1 - gap * 0.5)), 0.6 + 0.4 * v).glow(pal.glow2, gap * smooth(0.2, 0.8, a) * 0.95 * ctx.lit) } })
  m.held = false; m.at()
}

/** A mangrove's propagule: a long green dart hanging from q that grows on the tree; further gone its tip and bands are lit. */
export function propagule(ctx, m, q, L, a, { phase = 0, ink } = {}) {
  const pal = ctx.pal, green = ink ?? [0.2, 0.35, 0.12]
  hang(ctx, m, q, L * 0.12, (e, d) => {
    turned(m, e, d, L / 7, [[0, 0], [0.13, 0.15], [0.1, 1], [0.13, 3], [0.16, 5], [0.1, 6.4], [0, 7]], { sides: ctx.sides(6), paint: v => { const band = smooth(0.85, 1, Math.sin(v * 40)); m.skin(0.4, 0.6).ink(blend(blend(green, [0.45, 0.15, 0.1], smooth(0.05, 0, v) + smooth(0.85, 1, v) * 0.7), pal.discAt(0.3 + 0.6 * v), 0.6 * a)).glow(pal.glow2, (smooth(0.85, 1, v) * 0.9 + band * 0.4) * a * ctx.lit) } })
    return L
  }, { phase, sway: 0.3 })
}

/** A great round cone of hooked scales at the end of an arm: closed and green on Earth; further gone its scales splay and glow at the tips round a clear heart. */
export function scaleball(ctx, m, c, R, a, { phase = 0, up = [0, 1, 0], ink } = {}) {
  const pal = ctx.pal, n = ctx.count(70), clear = a > 0.55, body = ink ?? [0.32, 0.36, 0.16]
  if (clear) curled(ctx, m, c, R * 0.5, phase)
  orb(ctx, m, c, R * 0.72, { ink: v => clear ? pal.discAt(0.35 + v * 0.5) : body.map(x => x * (0.7 + 0.4 * v)), clear, glow: 0.15 + 0.5 * a, up })
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + 0.5) / n * 2, s = Math.sqrt(1 - y * y), g = i * 2.39996, d = norm(add([Math.cos(g) * s, y, Math.sin(g) * s], mul(up, 0.35 + 0.4 * a))), k = R * (0.16 + 0.12 * a)
    turned(m, mad(c, d, R * 0.6), d, k, [[0, 0], [0.55, 0.1], [0.35, 1.5], [0, 2.6 + 1.8 * a]], { sides: 4, paint: v => m.flex(R * 0.1 * a, v, phase).skin(0.35, 0.6).ink(blend(body, pal.nubAt(0.3 + 0.7 * v), 0.25 + 0.6 * a).map(x => x * (0.75 + 0.3 * v))).glow(pal.glow2, v ** 3 * a * 0.9 * ctx.lit) })
  }
}

/** A pair of winged seeds joined at the nut, along d from c, wings L long: red and dry on Earth; further gone clear, with lit veins. */
export function samara(ctx, m, c, d, L, a, { ink, phase = 0, sway = 0 } = {}) {
  const pal = ctx.pal, x = perp(d), z = cross(d, x), go = smooth(0.15, 0.8, a), c0 = ink ?? [0.55, 0.15, 0.08]
  for (const s of [-1, 1]) {
    const w = norm(add(mul(d, 0.85), mul(x, s * 0.55)))
    surface(m, 2, ctx.k(5, 3), (u, v) => { const half = (u - 0.5) * 2, width = 0.3 * Math.sin(Math.PI * Math.min(1, 0.08 + v * 0.95)) ** 0.7 * (0.5 + 0.6 * v), p = mad(mad(c, w, v * L), x, s * (half + 0.6) * width * L * 0.5); return mad(p, z, Math.sin(v * 2 + half) * 0.04 * L) },
      { thin: true, paint: (u, v) => { const vein = Math.abs(Math.sin((u * 3 + v * 2) * Math.PI)) ** 10; m.flex(sway, 0.6 + 0.4 * v, phase).skin(mix(0.5, 0.9, go), 0.5).ink(blend(c0, pal.discAt(0.3 + 0.6 * v), go * 0.7), 0.7 + 0.3 * v).glow(pal.glow, vein * go * 0.8 * ctx.lit) } })
  }
  m.flex(sway, 0.6, phase); turned(m, mad(c, d, -L * 0.05), d, L * 0.09, PROFILES.ball, { sides: 5, paint: v => m.skin(0.5, 0.6).ink(blend(c0, pal.tip, go * 0.5).map(k => k * 0.8)).glow(pal.glow2, go * 0.7 * ctx.lit) })
}

/** A long hanging strand of grapes from q: green-purple and short on Earth; further gone clear, each with a lit coil inside. */
export function grapes(ctx, m, q, L, a, { ink, phase = 0 } = {}) {
  const pal = ctx.pal, N = ctx.k(8, 4), n = ctx.count(Math.round(9 + 9 * a)), clear = a > 0.5, pts = Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return add(q.p, [Math.sin(t * 2 + phase * 9) * L * 0.08 * t, -L * t, Math.cos(t * 1.6 + phase * 4) * L * 0.08 * t]) })
  m.bind(q.flex, q.phase)
  ride(m, p => [L * 0.35, clamp((q.p[1] - p[1]) / L), q.phase + phase, q.p], () => {
    m.at(); m.anchor(q.p, [0, -1, 0]); m.held = true
    tube(m, pts, { sides: 3, cap: 'point', radius: t => t < 1e-6 ? 0 : ctx.height * 0.0016, paint: t => m.skin(0.4, 0.4).ink(pal.stemAt(0.7)).glow() })
    for (let i = 0; i < n; i++) {
      const t = 0.1 + 0.88 * i / n, f = t * N, j = Math.min(N - 1, Math.floor(f)), c0 = add(mul(pts[j], 1 - (f - j)), mul(pts[j + 1], f - j)), R = L * 0.055 * (1.15 - 0.55 * t) * (1 + 0.3 * a), g = i * 2.4 + phase * 5, c = add(c0, [Math.cos(g) * R * 0.9, 0, Math.sin(g) * R * 0.9])
      if (clear) curled(ctx, m, c, R * 0.6, phase + i * 0.07, 8)
      orb(ctx, m, c, R, { ink: v => clear ? pal.discAt(0.35 + v * 0.5) : (ink ?? pal.tip).map(x => x * (0.6 + 0.4 * v)), clear, glow: 0.1 + 0.6 * a, seed: i + phase * 9 })
    }
    m.held = false; m.at()
  })
}

/** An amber drop hanging from the underside of a limb: clear, with a lit bead inside that throbs further gone. */
export function drip(ctx, m, q, R, a, { phase = 0, ink } = {}) {
  const pal = ctx.pal, amber = ink ?? [0.75, 0.42, 0.08]
  hang(ctx, m, q, R * 0.6, (e, d) => {
    turned(m, mad(e, d, R * 0.5), d, R * 0.3, PROFILES.ball, { sides: 5, paint: () => m.skin(0.6, 0.8).ink(pal.tip).glow(pal.glow2, (0.25 + 0.7 * a) * ctx.lit) })
    m.glass(); turned(m, e, d, R, [[0, 0], [0.18, 0.3], [0.55, 1], [0.62, 1.5], [0.4, 1.95], [0, 2.1]], { sides: ctx.sides(8), paint: v => m.skin(0.92, 1, 0.2).ink(blend(amber, pal.discAt(0.5), 0.4 * a)).glow(pal.glow2, 0.08 * ctx.lit) }); m.glass(false)
    return R * 2.2
  }, { phase, sway: 0.2, w: R * 0.12 })
}
