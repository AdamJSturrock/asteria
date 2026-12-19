// Groundmaws: a ring of teeth flush with the ground round a lit pit, trip-whiskers laid out over the dust and a lure held up above.
// Each maw is drawn round one pivot at its middle, so a touch (shut) puckers the whole ring shut, and sink pulls the lure down.
import { add, clamp, curve, GOLDEN, mad, mix, mul, norm, rotate, smooth, sub, TAU } from '../core/math.js'
import { fbm, noise } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { FANG, LASH, lure } from './carnivore.js'
import { hold } from './carnivore-trap.js'

const UP = [0, 1, 0], DUST = [0.3, 0.24, 0.18], TUSK = [[0, -1.1], ...FANG.slice(1).map(([r, h]) => [r * 1.45, h])], PEG = [[0, -0.9], ...FANG.slice(1)]
// The collar in units of the mouth's radius: a low mound out of the ground, a crest, a rolled lip, then down into the pit.
const COLLAR = [[1.7, 0], [1.45, 0.06], [1.22, 0.18], [1.07, 0.29], [0.99, 0.33], [0.93, 0.31], [0.89, 0.24], [0.84, 0.1], [0.72, 0], [0.5, -0.05], [0.25, -0.07], [0, -0.075]]

/** One maw at c (on the ground), mouth radius R, lure height h. */
export function maw(ctx, m, c, R, h, o, ph = 0) {
  const { pal, rng } = ctx, lit = ctx.lit, n = COLLAR.length - 1, s0 = rng.range(0, 99), W = (x, y, z) => [c[0] + x * R, c[1] + y * R, c[2] + z * R], inC = pal.throat
  hold(m, c, UP).bind(0, ph).flex(0)
  // The collar: dusty and cracked outside, a pale lip, a ribbed lit gullet. Its foot sinks into the dust.
  surface(m, ctx.k(64, 24), n, (u, v) => { const j = Math.round(v * n), [r, y] = COLLAR[j], a = u * TAU, rough = j < 4 ? 1 + 0.14 * fbm(Math.cos(a) * 2 + s0, Math.sin(a) * 2, j * 0.3, 3) : 1 + 0.03 * Math.sin(a * o.teeth), rib = j > 6 ? 1 + 0.04 * Math.abs(Math.cos(a * o.ribs / 2)) : 1; return W(Math.cos(a) * r * rough * rib, j ? y + (j < 4 ? 0.02 * noise(Math.cos(a) * 5 + s0, Math.sin(a) * 5, 1) : 0) : -0.02, Math.sin(a) * r * rough * rib) }, {
    loop: true, paint: (u, v, p) => {
      const j = Math.round(v * n), a = u * TAU, crack = smooth(0.82, 1, Math.abs(Math.sin(a * 7 + fbm(p[0] * 9 / R, 0, p[2] * 9 / R, 2) * 3))) * (j < 5 ? 1 : 0), deep = smooth(6, n, j), rib = Math.abs(Math.cos(a * o.ribs / 2)) ** 5
      m.flex(0)
      if (j < 5) m.skin(0.1, 0.15).ink(ctx.mark(pal.stemAt(0.04 + j * 0.06).map((x, i) => mix(x, DUST[i], (1 - j / 5) * 0.5) * (0.6 + 0.25 * j / 5) * (1 - crack * 0.5)), p, 0.05), 0.55 + 0.45 * (j / 5)).glow(pal.glow, crack * 0.25 * lit)
      else if (j < 7) m.skin(0.4, 0.6).ink(pal.rim.map((x, i) => mix(x, pal.top[i], 0.3)), 0.8).glow(pal.glow2, 0.15 * lit)
      else m.skin(0.75, 0.9).ink(inC.map((x, i) => mix(pal.discAt(0.6)[i], x, deep) * (0.55 + 0.45 * rib)), 0.35 + 0.4 * (1 - deep)).glow(deep > 0.6 ? pal.glow2 : pal.glow, (0.45 + 0.55 * deep) * (0.6 + 0.4 * rib) * lit)
    },
  })
  // Teeth: an outer ring splayed open like petals laid on the ground, hooked back over the pit, and a short inner ring.
  for (let ring = 0; ring < 2; ring++) for (let i = 0, k = o.teeth; i < k; i++) {
    const a = (i + ring * 0.5) / k * TAU + s0, rad = [Math.cos(a), 0, Math.sin(a)], L = (ring ? 0.35 : o.tooth) * (i % 2 && o.alt ? 0.7 : 1), op = ring ? 0.15 : o.open, d = norm(add(mul(rad, Math.sin(op)), mul(UP, Math.cos(op)))), base = W(rad[0] * (ring ? 0.8 : 0.88), ring ? 0.07 : 0.22, rad[2] * (ring ? 0.8 : 0.88))
    turned(m, base, d, L * R / 4.6, ring ? PEG : TUSK, { sides: ctx.sides(ring ? 5 : 7), section: t => 1 - 0.3 * Math.abs(Math.sin(t)), bend: t => add(mul(rad, -L * R * o.hook * t * t), mul(UP, L * R * 0.12 * t * t)), paint: t => { m.flex(0).skin(0.5, 0.85, 0.15).ink(pal.nubAt(0.1 + 0.9 * t), 0.5 + 0.5 * t).glow(pal.glow2, (t ** 4 * 0.8 + 0.04) * lit) } })
  }
  // Trip-whiskers lying out over the dust, their tips lit.
  for (let i = 0, k = o.whiskers; i < k; i++) {
    const a = i / k * TAU + s0 + 0.3, rad = [Math.cos(a), 0, Math.sin(a)], side = [-rad[2], 0, rad[0]], L = R * o.reach * rng.range(0.7, 1.2), bend = rng.range(-0.35, 0.35)
    const pts = curve([W(rad[0] * 1.12, 0.22, rad[2] * 1.12), add(W(rad[0] * 1.15, 0.12, rad[2] * 1.15), add(mul(rad, L * 0.35), [0, R * 0.05, 0])), add(add(W(rad[0] * 1.15, 0.03, rad[2] * 1.15), mul(rad, L * 0.75)), mul(side, L * bend * 0.3)), add(add(W(rad[0] * 1.15, 0.025, rad[2] * 1.15), mul(rad, L)), mul(side, L * bend))], ctx.k(12, 6))
    tube(m, pts, { sides: ctx.sides(5), cap: 'round', radius: t => t > 0 ? R * 0.022 * (1.3 - t * 0.8) : 0, paint: t => m.flex(R * 0.06, t, ph + i / k).skin(0.6, 0.6).ink(pal.threadAt(t), 0.7 + 0.3 * t).glow(pal.glow, t * 0.4 * lit) })
    m.flex(R * 0.06, 1, ph + i / k); turned(m, pts[pts.length - 1], rad, R * 0.035, PROFILES.ball, { sides: ctx.sides(7), paint: () => m.skin(0.85, 1).ink(pal.tip).glow(pal.glow2, 0.95 * lit) })
  }
  // The lid of a trapdoor, propped open on its hinge, dust and pebbles on top and lit underneath.
  if (o.lid) {
    const b = s0 + Math.PI, hinge = W(Math.cos(b) * 1.02, 0.2, Math.sin(b) * 1.02), axis = [-Math.sin(b), 0, Math.cos(b)], lift = p => add(hinge, rotate(sub(p, hinge), axis, -o.lid))
    surface(m, ctx.k(36, 14), ctx.k(12, 6), (u, v) => { const a = u * TAU, r = 1.08 * Math.sin(Math.PI * v), e = (r / 1.08) ** 2, y = v < 0.5 ? 0.42 - 0.1 * e + 0.05 * fbm(Math.cos(a) * r * 3 + s0, 1, Math.sin(a) * r * 3, 2) : 0.24 + 0.05 * (1 - e); return lift(W(Math.cos(a) * r, y, Math.sin(a) * r)) }, { loop: true, paint: (u, v, p) => { m.flex(0); if (v < 0.5) m.skin(0.1, 0.15).ink(ctx.mark(pal.stemAt(0.1).map((x, i) => mix(x, DUST[i], 0.55)), p, 0.05), 0.75).glow(); else m.skin(0.6, 0.7).ink(inC.map((x, i) => mix(x, pal.disc[i], 0.3)), 0.7).glow(pal.glow, smooth(0.5, 0.62, v) * 0.35 * lit) } })
    for (let i = 0; i < 9; i++) { const a = i * GOLDEN + s0, q = 0.75 * Math.sqrt((i + 0.5) / 9), p = lift(W(Math.cos(a) * q, 0.36 - 0.1 * q * q, Math.sin(a) * q)); turned(m, p, rotate(UP, axis, -o.lid), R * rng.range(0.05, 0.09), PROFILES.ball, { sides: ctx.sides(7), paint: () => m.flex(0).skin(0.05, 0.2).ink(DUST.map(x => x * rng.range(0.8, 1.3)), 0.7).glow() }) }
  }
  // The lure: a thin wavering stalk up out of the pit, and the bait.
  if (h > 0) {
    const a = rng.range(0, TAU), wv = [Math.cos(a) * h * 0.08, 0, Math.sin(a) * h * 0.08], pts = curve([W(0, -0.06, 0), add(W(0, 0, 0), [wv[0] * 0.2, h * 0.3, wv[2] * 0.2]), add(W(0, 0, 0), [-wv[0], h * 0.62, -wv[2]]), add(W(0, 0, 0), [wv[0], h, wv[2]])], ctx.k(26, 10)), amp = h * 0.18, set = t => m.flex(amp, t, ph + 0.3)
    tube(m, pts, { sides: ctx.sides(8), radius: t => t > 0 ? R * 0.055 * (1.35 - 0.6 * t) * (1 + 0.6 * Math.exp(-t * 18)) : 0, paint: (t, ang) => { set(t); m.skin(0.55, 0.6).ink(pal.stemAt(0.35 + 0.6 * t), 0.7 + 0.3 * t).glow(pal.glow, (Math.max(0, Math.cos(ang)) ** 12 * 0.6 + t * 0.15) * lit) } })
    const top = pts[pts.length - 1], d = norm(sub(top, pts[pts.length - 3])), s = R * o.bait
    if (o.kind === 'berries') { set(1); for (let i = 0; i < 9; i++) { const q = norm(add(mul(norm(add(d, mul([Math.cos(i * 2.4), 0.2, Math.sin(i * 2.4)], 1.1))), 1), [0, i < 3 ? 0.3 : -0.3, 0])), e = mad(top, q, s * (0.4 + (i % 3) * 0.25)); tube(m, [top, mad(top, q, s * 0.2), e], { sides: 4, radius: t => t > 0 ? s * 0.04 : 0, paint: () => set(1) }); turned(m, mad(e, q, -s * 0.1), q, s * rng.range(0.18, 0.28), PROFILES.ball, { sides: ctx.sides(10), paint: v => { set(1); m.skin(0.8, 1, 0.3).ink(pal.nubAt(0.5 + 0.5 * v)).glow(i % 2 ? pal.glow2 : pal.glow, (0.6 + 0.4 * v) * lit) } }) } }
    else if (o.kind === 'bloom') { set(1); const k = rng.int(5, 8); turned(m, mad(top, d, -s * 0.15), d, s * 0.22, PROFILES.ball, { sides: ctx.sides(10), paint: () => { set(1); m.skin(0.8, 1).ink(pal.tip).glow(pal.glow2, lit) } }); for (let i = 0; i < k; i++) { const b = i / k * TAU, x = norm(add([Math.cos(b), 0, Math.sin(b)], mul(d, -0.2))); surface(m, 6, 8, (u, v) => { const w = Math.sin(Math.PI * v) ** 0.7 * s * 0.38, side = [-x[2], 0, x[0]]; return add(add(mad(top, x, v * s * 1.1), mul(side, (u - 0.5) * 2 * w)), [0, -v * v * s * 0.35 + Math.abs(u - 0.5) * w * 0.4, 0]) }, { thin: true, paint: (u, v) => { set(1); const vein = Math.abs(Math.cos((u - 0.5) * 9)) ** 8; m.skin(0.9, 0.6).ink(pal.discAt(0.4 + 0.6 * v)).glow(v > 0.8 ? pal.glow2 : pal.glow, (vein * 0.5 + smooth(0.85, 1, v) * 0.6) * lit) } }) } }
    else lure(ctx, m, mad(top, d, -s * 0.2), d, s * 0.7, o.kind, () => set(1), 0.6)
  }
  m.held = false; m.at()
}

export function groundmaw(ctx, m) {
  const { rng, g, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ single: 3, cluster: 3, lidded: 2, star: 2 })), a0 = rng.range(0, TAU)
  const o = ctx.once('maw', r => ({ teeth: r.int(9, 16), tooth: r.range(0.6, 1.05), open: r.range(0.55, 1.05), hook: r.range(0.25, 0.6), alt: r.chance(0.5), ribs: r.int(14, 28), whiskers: r.int(6, 12), reach: r.range(0.9, 1.5), bait: r.range(0.42, 0.6), kind: r.pick(['berries', 'bloom', 'bulb', 'tuft', 'berries', 'pearls']), lid: 0 }))
  const R = H * g.tipSize * 0.38
  if (plan === 'cluster') {
    // A family of maws of every size, each keeping its lure, the oldest in the middle.
    const k = rng.int(3, 5), spots = [{ c: [0, 0, 0], r: R }]
    for (let i = 1; i < k; i++) for (let t = 0; t < 20; t++) { const a = a0 + i * 2.3 + t * 0.6, r = R * rng.range(0.4, 0.7), q = (R + r) * (1.75 + o.reach * 0.6) + R * rng.range(0, 0.6) + t * R * 0.15, c = [Math.cos(a) * q, 0, Math.sin(a) * q]; if (spots.every(s => Math.hypot(s.c[0] - c[0], s.c[2] - c[2]) > (s.r + r) * (1.75 + o.reach * 0.6))) { spots.push({ c, r }); break } }
    spots.forEach((s, i) => maw(ctx, m, s.c, s.r, H * (i ? rng.range(0.3, 0.5) : 0.8) * (s.r / R) ** 0.3, { ...o, reach: o.reach * (i ? 0.7 : 1) }, i * 0.23))
  } else if (plan === 'lidded') maw(ctx, m, [0, 0, 0], R * 1.05, H * rng.range(0.5, 0.75), { ...o, lid: rng.range(0.6, 1), whiskers: Math.max(5, o.whiskers - 3) })
  else if (plan === 'star') maw(ctx, m, [0, 0, 0], R * 1.1, H * rng.range(0.35, 0.55), { ...o, open: rng.range(1.25, 1.45), tooth: o.tooth * 1.6, hook: o.hook * 0.5, teeth: o.teeth + 3, kind: rng.pick(['bloom', 'berries', 'star']) })
  else maw(ctx, m, [0, 0, 0], R, H * rng.range(0.6, 0.85), o)
}
