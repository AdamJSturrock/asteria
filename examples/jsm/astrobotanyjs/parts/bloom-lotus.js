// Lotuses: deep bowls of layered petals over great veined pads. Pads lie flat, turn their rims up,
// cup like funnels, or pour off their edges in strands that end in glowing drops.
import { add, clamp, cross, GOLDEN, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, spiral, surface, tube, turned } from '../core/shapes.js'
import { fbm } from '../core/noise.js'
import { tune } from '../core/color.js'
import { ORGANS } from './organs.js'
import { around, filament, hold, lerp3, petal, petalInk, petalShape, shade } from './bloom.js'

export function lotusOptions(rng, ctx, pin = {}) {
  const pal = ctx.pal, plan = pin.plan ?? rng.weighted({ lotus: 1, lily: 1 }), lily = plan === 'lily'
  return {
    plan, pad: pin.pad ?? rng.weighted(lily ? { flat: 3, upturned: 3 } : { cupped: 3, dripping: 3, flat: 1 }),
    sinus: lily ? rng.range(0.15, 0.5) : 0, rim: rng.range(0.07, 0.14), padCup: lily ? rng.range(-0.02, 0.04) : rng.range(0.1, 0.3), waves: rng.int(5, 11), wave: rng.range(0.01, 0.05), veins: rng.int(11, 22), drips: rng.int(14, 30), dripLen: rng.range(0.25, 0.7), dew: rng.chance(0.6),
    petals: Math.round(lily ? rng.range(18, 36) : rng.range(12, 26)), tiltOut: lily ? rng.range(1.25, 1.55) : rng.range(1.1, 1.45), tiltIn: rng.range(0.15, 0.45),
    shape: petalShape(rng, lily ? { tip: rng.pick(['point', 'round', 'point']), width: rng.range(0.2, 0.3), at: rng.range(0.45, 0.6), cup: rng.range(0.4, 0.8), reflex: rng.range(-0.1, 0.15), curl: 0, swirl: rng.range(-0.1, 0.1), twist: 0, ruffle: 0, veins: 4, keel: 0.4, clawLen: 0.02 }
      : { tip: rng.pick(['point', 'point', 'round']), width: rng.range(0.36, 0.48), at: rng.range(0.5, 0.62), cup: rng.range(0.8, 1.25), reflex: rng.range(-0.25, 0.05), curl: 0, swirl: rng.range(-0.1, 0.1), twist: 0, ruffle: rng.chance(0.3) ? 0.06 : 0, veins: rng.int(5, 8), keel: 0.3, clawLen: 0.02, claw: 0.08 }),
    centre: lily ? 'crown' : 'pod', sepals: lily ? 4 : 0, sockets: rng.int(9, 21), stamens: rng.int(40, 90), pool: rng.chance(0.5),
    look: { pattern: rng.weighted({ tipped: 4, plain: 1, guides: 2, picotee: 1 }), mark: rng.pick([pal.disc, tune(pal.disc, -0.15, 1.3), pal.glow2]), veinK: rng.range(0.25, 0.55), glowAt: rng.weighted({ base: 2, none: 1, vein: 1 }), glowK: rng.range(0.25, 0.5), gloss: rng.range(0.25, 0.45), pearl: rng.chance(0.4) ? rng.range(0.2, 0.5) : 0, seed: rng.range(0, 99) },
    pale: rng.range(0.3, 0.8), seed: rng.range(0, 99),
  }
}

/** A pad of radius R centred at c, facing up. The stalk meets it underneath, in the middle. */
export function pad(ctx, m, c, R, o, phase = 0, { tilt = [0, 1, 0] } = {}) {
  const { pal, rng } = ctx, lit = ctx.lit, a0 = rng.range(0, TAU), sin = o.sinus * TAU * 0.15, ph = rng.range(0, 9), y = norm(tilt), x = perp(y), z = cross(x, y)
  const kind = o.pad, rows = ctx.k(kind === 'upturned' ? 16 : 12, 6), nu = ctx.k(Math.max(40, o.veins * 3), 18)
  // Rows crowd at the rim, where the wall or the drip turns.
  const rv = j => { const t = j / rows; return 1 - (1 - t) ** 1.6 }
  const at = (u, v) => {
    const a = a0 + sin / 2 + u * (TAU - sin), wob = 1 + 0.03 * Math.sin(a * 3 + ph) + 0.015 * Math.sin(a * 7 + ph)
    let r = R * v * wob, h = o.padCup * R * v * v + o.wave * R * v ** 3 * Math.sin(a * o.waves + ph)
    if (kind === 'upturned') { const w = smooth(0.86, 1, v); r = R * wob * (v < 0.86 ? v : 0.86 + (v - 0.86) * 0.25); h += o.rim * R * w }
    else if (kind === 'dripping') h -= R * 0.18 * smooth(0.62, 1, v) ** 2
    else if (kind === 'cupped') h += R * 0.08 * smooth(0.7, 1, v) - R * 0.05 * (1 - smooth(0, 0.25, v))
    const vein = veinPolar(a, v, o.veins)
    h -= vein * R * 0.008
    return add(c, add(add(mul(x, Math.cos(a) * r), mul(z, Math.sin(a) * r)), mul(y, h)))
  }
  // A pad is a leaf, so a stem: it breathes about the middle where its stalk meets it, and dew and drips are part of it.
  hold(m, c, y).root(c, y, false)
  surface(m, nu, rows, (u, v) => at(u, rv(Math.round(v * rows))), {
    loop: sin === 0, thin: true, paint: (u, v, p) => {
      const vv = rv(Math.round(v * rows)), a = a0 + sin / 2 + u * (TAU - sin), vein = veinPolar(a, vv, o.veins), n = fbm(p[0] / R * 3 + o.seed, p[1] / R * 3, p[2] / R * 3, 3), wall = kind === 'upturned' ? smooth(0.86, 0.95, vv) : 0
      let col = pal.leafAt(clamp(0.06 + vv * 0.24 + n * 0.12)); col = lerp3(col, tune(pal.top, 0.15, 1.1), vein * 0.45); col = lerp3(col, kind === 'upturned' ? pal.throat : pal.discAt(0.3), wall * 0.85)
      m.flex(R * 0.05, vv, phase).ink(col, 0.55 + 0.45 * smooth(0, 0.3, vv)).skin(0.45, 0.6, 0.05).glow(pal.glow, vein ** 3 * 0.18 * lit * (kind === 'dripping' ? 2 : 1))
    },
  })
  if (o.dew) { m.skin(0.1, 1, 0.6); for (let i = 0, k = ctx.count(14); i < k; i++) { const u = rng.next(), v = rng.range(0.2, 0.8), p = at(u, v); turned(m, p, y, R * rng.range(0.012, 0.03), PROFILES.ball, { sides: 6, paint: () => m.flex(R * 0.05, v, phase).ink(lerp3(pal.rim, [1, 1, 1], 0.5), 0.9).glow() }) } }
  if (kind === 'dripping') {
    // The edge pours down into strands that end in drops of light.
    for (let i = 0, k = ctx.count(o.drips); i < k; i++) {
      const u = (i + rng.range(-0.3, 0.3)) / k, p = at(u, 0.995), L = R * o.dripLen * rng.range(0.4, 1.2), pts = [p, mad(p, [0, -1, 0], L * 0.5), mad(p, [0, -1, 0], L)].map((q, j) => add(q, mul(sub(p, c), 0.04 * j)))
      tube(m, pts, { sides: ctx.sides(4), radius: t => R * 0.012 * (1 - 0.55 * t), cap: 'none', paint: t => m.flex(L * 0.35, t, phase + u).skin(0.7, 0.8).ink(lerp3(pal.leafAt(0.4), pal.rim, t), 0.7 + 0.3 * t).glow(pal.glow2, t ** 3 * 0.4 * lit) })
      m.flex(L * 0.35, 1, phase + u); turned(m, mad(pts[2], [0, 1, 0], R * 0.012), [0, -1, 0], R * 0.022, PROFILES.drop, { sides: 6, paint: v => m.skin(0.3, 1, 0.5).ink(lerp3(pal.rim, pal.tip, v)).glow(pal.glow2, 0.9 * lit) })
    }
  }
  m.at()
}
const veinPolar = (a, v, n) => {
  const q = a / TAU * n, l = q - Math.floor(q) - 0.5, f1 = smooth(0.3, 0.55, v), f2 = smooth(0.6, 0.85, v)
  let d = Math.abs(Math.abs(l) - 0.25 * f1); d = Math.abs(d - 0.11 * f2)
  return Math.exp(-((d / (0.04 + 0.04 * (1 - v))) ** 2)) * smooth(0.04, 0.12, v)
}

/** A deep bowl of petals laid by the golden angle, outer ones open, inner ones standing. */
export function lotusHead(ctx, m, f, R, o) {
  // One piece pivoting on its stalk; the knob under it closes round the stalk instead of leaving it in an open ring.
  const { pal, rng } = ctx, lit = ctx.lit, n = o.petals, L = R, pivot = [f.o, f.y]
  hold(m, ...pivot).skin(0.4, 0.5).flex(0).glow()
  turned(m, f.o, f.y, R * 0.13, [[0, -0.6], [0.32, -0.56], [0.45, -0.5], [0.8, 0], [1.05, 0.5], [1.05, 0.8], [0.6, 1.05], [0, 1.1]], { sides: ctx.sides(12), paint: v => m.ink(lerp3(pal.stemAt(0.85), pal.leafAt(0.5), v), 0.55 + 0.45 * v) })
  if (o.sepals) { const ink = (s, y, v) => m.ink(lerp3(shade(pal.leafAt(0.3 + y * 0.4), 0.8), pal.throat, smooth(0.5, 1, y) * 0.3), 0.6 + 0.4 * y).skin(0.5, 0.5).glow(); for (let i = 0; i < 4; i++) petal(ctx, m, around(f, i / 4 * TAU + 0.4, o.tiltOut + 0.1, R * 0.1, R * 0.02), L * 0.95, { ...o.shape, width: o.shape.width * 1.2, cup: 0.4 }, { paint: ink, phase: i / 4, sway: 0.04, nu: 8, nv: 10, pivot }) }
  const ink = petalInk(ctx, m, { ...o.look, ramp: y => lerp3(lerp3(pal.rim, pal.discAt(0.4), 1 - o.pale), pal.discAt(clamp(0.5 + y * 0.5)), smooth(0.2, 1, y) * (1 - o.pale * 0.5)), vein: tune(pal.disc, -0.1, 1.2) })
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1), a = i * GOLDEN, tilt = mix(o.tiltOut, o.tiltIn, k ** 0.75) + rng.range(-0.05, 0.05)
    petal(ctx, m, around(f, a, tilt, R * mix(0.11, 0.06, k), R * mix(0.05, 0.14, k)), L * mix(1, 0.62, k) * rng.range(0.94, 1.04), { ...o.shape, cup: o.shape.cup * mix(1, 1.25, k) }, { paint: ink, phase: a / TAU, sway: 0.06, nu: 11, nv: 13, pivot })
  }
  if (o.centre === 'pod') pod(ctx, m, mad(f.o, f.y, R * 0.12), f.y, R * 0.3, o, true, pivot)
  else {
    // Water lily: a crown of incurved, petal-like stamens round a rayed stigma.
    const sh = { ...o.shape, width: 0.12, cup: 0.6, tip: 'round', reflex: -0.4, curl: -0.6 }, sink = petalInk(ctx, m, { ramp: y => lerp3(pal.throat, pal.tip, smooth(0.2, 1, y)), vein: pal.tip, veinK: 0.2, glowAt: 'edge', glowK: 0.5 })
    for (let i = 0, k = ctx.count(Math.round(o.stamens * 0.5)); i < k; i++) { const a = i * GOLDEN; petal(ctx, m, around(f, a, rng.range(0.2, 0.5), R * 0.1, R * 0.12), R * rng.range(0.3, 0.45), sh, { paint: sink, phase: a / TAU, sway: 0.03, nu: 4, nv: 6, pivot }) }
    hold(m, ...pivot).skin(0.4, 0.7, 0.2)
    surface(m, ctx.k(24, 10), 3, (u, v) => { const a = u * TAU, r = R * 0.12 * (1 - v * 0.85), h = R * (0.16 + 0.03 * Math.cos(a * 12) * (1 - v)); return add(f.o, add(mul(f.y, h - v * R * 0.02), add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r)))) }, { loop: true, paint: (u, v) => m.flex(0).ink(lerp3(pal.tip, pal.throat, v), 0.7).glow(pal.glow, v * 0.6 * lit) })
  }
  m.at()
}

/** The seed pod: a flat-topped cone with seeds sunk in sockets, ringed with stamens while it is young. */
export function pod(ctx, m, o0, d, r, o, young, pivot = [o0, d]) {
  const { pal } = ctx, lit = ctx.lit, top = mad(o0, d, r * 0.95), x = perp(d), z = cross(d, x)
  hold(m, ...pivot).skin(0.35, 0.55).flex(0).glow()
  turned(m, o0, d, r, [[0, -0.12], [0.28, 0], [0.45, 0.3], [0.85, 0.75], [1, 0.92], [0.98, 0.97], [0.8, 0.99], [0, 1]], { sides: ctx.sides(18), section: t => 1 + 0.03 * Math.cos(t * 9), paint: v => m.ink(lerp3(young ? pal.leafAt(0.4) : pal.stemAt(0.6), young ? pal.tip : pal.top, v), 0.6 + 0.4 * v).glow(o.pool && v > 0.95 ? pal.glow : null, 0.4 * lit) })
  spiral(o.sockets, (i, q, a) => {
    const p = add(top, add(mul(x, Math.cos(a) * q * r * 0.72), mul(z, Math.sin(a) * q * r * 0.72)))
    turned(m, mad(p, d, -r * 0.03), d, r * 0.1, [[1, 0], [1.05, 0.25], [0.6, 0.35], [0, 0.32]], { sides: 7, paint: v => m.ink(shade(pal.throat, 0.5 + v * 0.3), 0.4).glow(pal.glow, (o.pool ? 0.5 : 0.2) * lit) })
    turned(m, mad(p, d, -r * 0.02), d, r * 0.06, PROFILES.ball, { sides: 6, paint: v => m.skin(0.2, 0.9, 0.4).ink(lerp3(pal.tip, pal.rim, v), 0.8).glow(pal.glow2, 0.3 * lit) })
  })
  if (young) for (let i = 0, k = ctx.count(o.stamens); i < k; i++) { const a = i * GOLDEN, q = around({ o: o0, x, y: d, z }, a, ctx.rng.range(0.5, 0.95), r * 0.5, r * 0.25); filament(ctx, m, q.o, q.y, r * ctx.rng.range(0.7, 1), { r: r * 0.014, taper: 0.3, steps: 5, curl: -0.3, axis: q.x, head: 'club', headSize: 1.6, ink: t => lerp3(pal.rim, pal.tip, t), headInk: () => pal.glow2, headGlow: 0.5, phase: a / TAU, sway: 0.08, sides: 4, pivot }) }
  m.at()
}

/** A pointed bud, petals still wrapped. */
export function lotusBud(ctx, m, f, R, o) {
  const { pal } = ctx, ink = petalInk(ctx, m, { ramp: y => lerp3(lerp3(pal.rim, pal.leafAt(0.5), 0.4), pal.discAt(0.7), smooth(0.3, 1, y)), vein: pal.disc, veinK: 0.3 })
  for (let i = 0; i < 6; i++) petal(ctx, m, around(f, i * GOLDEN, 0.18, R * 0.05, 0), R * (1 - i * 0.04), { ...o.shape, tip: 'point', width: 0.42, cup: 1.5, reflex: -0.32, ruffle: 0, swirl: 0.2, twist: 0.2 }, { paint: ink, phase: i / 6, sway: 0.04, nu: 8, nv: 10, pivot: [f.o, f.y] })
}

ORGANS.mirelotus = (ctx, m, f, R) => lotusHead(ctx, m, f, R, ctx.once('mirelotus', rng => lotusOptions(rng, ctx, ctx.family.lotus)))
