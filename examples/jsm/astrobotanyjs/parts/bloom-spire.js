// Spiretowers: tall spikes of flowers that open from the bottom up. Bells with clappers, pea flowers, spurred stars.
import { add, clamp, cross, GOLDEN, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { surface, tube } from '../core/shapes.js'
import { cells } from '../core/noise.js'
import { tune } from '../core/color.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { ORGANS } from './organs.js'
import { around, facing, filament, hold, lerp3, petal, petalInk, petalShape, shade, UP } from './bloom.js'
import { faceFrame } from './bloom-mask.js'

export function spireOptions(rng, ctx, pin = {}) {
  const pal = ctx.pal, flower = pin.flower ?? rng.weighted({ bell: 5, pea: 3, spur: 2 })
  return {
    flower, hang: flower === 'bell' ? rng.range(0.35, 1) : rng.range(-0.25, 0.15), secund: flower === 'bell' && rng.chance(0.45),
    bell: { n: rng.int(4, 6), waist: rng.range(0.1, 0.16), mouth: rng.range(0.22, 0.34), belly: rng.range(1.8, 3.2), flare: rng.range(0.05, 0.5), lobe: rng.range(0.08, 0.3), slant: rng.range(0, 0.35), ribs: rng.range(0, 0.04), spots: rng.chance(0.65), clapper: rng.chance(0.7) ? rng.range(1.05, 1.5) : 0, sepal: rng.chance(0.7) },
    banner: petalShape(rng, { tip: rng.pick(['round', 'notch']), notch: 0.08, width: rng.range(0.42, 0.55), at: 0.6, cup: rng.range(0.3, 0.6), reflex: rng.range(0.6, 1.2), curl: 0, swirl: 0, twist: 0, ruffle: rng.chance(0.4) ? 0.1 : 0, veins: 5, keel: 0.5, clawLen: 0.12, claw: 0.08 }),
    wing: petalShape(rng, { tip: 'round', width: rng.range(0.3, 0.42), at: 0.6, cup: rng.range(0.6, 1), reflex: 0.1, curl: 0, swirl: 0.25, twist: 0, ruffle: 0, veins: 4, keel: 0.2, clawLen: 0.1, claw: 0.06 }),
    sepal: petalShape(rng, { tip: rng.pick(['round', 'point', 'acute']), width: rng.range(0.28, 0.4), at: 0.55, cup: rng.range(0.2, 0.5), reflex: rng.range(0, 0.5), curl: 0, swirl: rng.range(-0.2, 0.2), twist: 0, ruffle: rng.chance(0.3) ? 0.12 : 0, veins: 4, keel: 0.4, clawLen: 0.03 }),
    spur: rng.range(0.7, 1.4), size: rng.range(0.07, 0.12), from: rng.range(0.3, 0.55), density: rng.range(0.8, 1.25),
    helix: rng.chance(0.25) ? { turns: rng.range(1.5, 3.5) * rng.sign(), r: rng.range(0.03, 0.06) } : null,
    leaf: rng.weighted({ palmate: flower === 'pea' ? 4 : 1, broad: flower === 'bell' ? 3 : 1, lance: 1 }),
    look: { pattern: rng.weighted({ plain: 2, guides: 2, eye: 2, tipped: 1, picotee: 1 }), mark: rng.pick([pal.throat, tune(pal.disc, -0.3, 1.4), pal.tip, pal.rim]), veinK: rng.range(0.3, 0.7), glowAt: rng.weighted({ none: 2, vein: 1, base: 2 }), glowK: rng.range(0.25, 0.5), gloss: rng.range(0.25, 0.5), pearl: rng.chance(0.25) ? 0.4 : 0, seed: rng.range(0, 99) },
    spotScale: rng.range(70, 140) / ctx.height, seed: rng.range(0, 99), ramp: rng.range(0, 0.25),
  }
}

/**
 * A bell on frame f (+y from its base to its mouth), length L. open 0 is a shut bud, 1 a ringing bell.
 * Five scalloped lobes, a slanted mouth with a longer lower lip, spots in the throat, a glowing clapper.
 */
export function bell(ctx, m, f, L, o, open, phase = 0, pivot) {
  const { pal } = ctx, B = o.bell, lit = ctx.lit, n = B.n, sd = o.seed + phase * 31, rows = ctx.k(12, 6), sides = ctx.k(Math.max(24, n * 6), 12)
  // Down is the lower lip: where the frame's -z looks. The top closes onto the flower stalk, so no ring of sky shows round it.
  const prof = v => { const r = mix(B.waist, B.mouth, 1 - (1 - smooth(0, 0.85, v)) ** B.belly) * (1 - 0.06 * smooth(0.55, 0.85, v)) + B.flare * smooth(0.8, 1, v) ** 2 * 0.3, shut = 0.16 * Math.sin(Math.PI * Math.min(1, v * 0.98 + 0.02)) ** 0.75 + 0.04 * (1 - v); return mix(0.022, mix(shut, r, open), smooth(0, 0.12, v) ** 0.6) }
  const at = (u, v) => {
    const a = u * TAU, lobe = 0.5 + 0.5 * Math.cos(a * n), low = -Math.sin(a), k = smooth(0.7, 1, v) * open
    const r = prof(v) * (1 + B.ribs * Math.cos(a * n * 2)) * (1 + B.lobe * 0.5 * (lobe - 0.5) * k), y = v * (1 - B.lobe * 0.3 * (1 - lobe) * k * k) + B.slant * 0.25 * low * v * v * open - B.flare * 0.12 * k * k
    return [Math.cos(a) * r, y, Math.sin(a) * r]
  }
  m.at(f, L); if (pivot) m.anchor(...pivot)
  surface(m, sides, rows, at, {
    loop: true, thin: true, paint: (u, v, p) => {
      const a = u * TAU, low = clamp(-Math.sin(a)), w = m.world(p), [d] = B.spots ? cells(w[0] * o.spotScale + sd, w[1] * o.spotScale, w[2] * o.spotScale) : [1], spot = (1 - smooth(0.16, 0.3, d)) * smooth(0.25, 0.45, v) * (1 - smooth(0.8, 0.95, v)) * smooth(0.2, 0.8, low) * open
      const halo = (1 - smooth(0.26, 0.4, d)) * smooth(0.25, 0.45, v) * smooth(0.2, 0.8, low) * open, rib = 0.5 + 0.5 * Math.cos(a * n * 2)
      let c = pal.discAt(clamp(o.ramp + v * 0.75 + 0.1 * (1 - open))); c = lerp3(c, pal.leafAt(0.4), (1 - open) * (1 - v) * 0.5); c = shade(c, 0.9 + 0.1 * rib)
      c = lerp3(lerp3(c, pal.rim, halo * 0.6), shade(pal.throat, 0.7), spot)
      m.flex(0.12, v, phase).ink(c, 0.45 + 0.55 * smooth(0, 0.6, v)).skin(0.8, 0.4, o.look.pearl).glow(pal.glow, (1 - smooth(0.05, 0.4, v)) ** 2 * 0.5 * open * lit)
    },
  })
  m.at()
  if (B.sepal) { const ink = (s, y, v) => m.ink(lerp3(pal.leafAt(0.3 + y * 0.4), tune(pal.top, 0.1), v * 0.4), 0.6 + 0.4 * y).skin(0.5, 0.4).glow(); for (let i = 0; i < 5; i++) petal(ctx, m, around(f, (i + 0.5) / 5 * TAU, 0.5 + open * 0.5, L * B.waist * 0.6, 0), L * 0.3, { tip: 'acute', claw: 0.1, clawLen: 0.01, width: 0.18, at: 0.3, full: 1, swirl: 0, cup: 0.4, lift: 0, reflex: 0.2 + open * 0.5, curl: 0, twist: 0, ruffle: 0, waves: 3, keel: 0.5, pleats: 0, veins: 3, venation: 'pinnate', notch: 0.1, teeth: 3 }, { paint: ink, phase, sway: 0.03, nu: 4, nv: 5, pivot }) }
  // The clapper hangs from the top of the bell, where the stalk comes in.
  if (B.clapper && open > 0.6) filament(ctx, m, mad(f.o, f.y, L * 0.01), f.y, L * (B.clapper * open + 0.2), { r: L * 0.018, taper: 0.4, droop: 0.25, steps: 7, head: 'ball', headSize: 3.2, ink: t => lerp3(pal.discAt(0.2), pal.thread, t), headInk: v => lerp3(pal.tip, pal.glow2, v), headGlow: 1, phase, sway: 0.2, sides: 5, pivot })
}

/** A pea flower looking along +y of f: banner up behind, two cupped wings, and a boat of a keel. */
export function pea(ctx, m, f, L, o, open, phase = 0, pivot) {
  const { pal } = ctx, ink = petalInk(ctx, m, { ...o.look, ramp: y => pal.discAt(clamp(o.ramp + y * 0.8)), vein: tune(pal.disc, -0.25, 1.3) }), keelInk = petalInk(ctx, m, { ramp: y => lerp3(pal.rim, pal.discAt(0.5), y * 0.6), vein: pal.disc, veinK: 0.3, glowAt: 'base', glowK: 0.3 })
  const k = mix(0.25, 1, open)
  petal(ctx, m, around(f, Math.PI / 2, 0.35 + 0.55 * k, L * 0.05, 0), L, { ...o.banner, reflex: o.banner.reflex * k }, { paint: ink, phase, sway: 0.06, nu: 9, nv: 10, pivot })
  for (const s of [1, -1]) petal(ctx, m, around(f, -Math.PI / 2 + s * 0.85, 0.3 + 0.3 * k, L * 0.04, 0), L * 0.8, o.wing, { paint: ink, phase: phase + 0.1 * s, sway: 0.05, mirror: s, nu: 7, nv: 8, pivot })
  petal(ctx, m, around(f, -Math.PI / 2, 0.45 * k + 0.2, L * 0.03, 0), L * 0.72, { ...o.wing, width: 0.26, cup: 1.5, curl: -0.9, swirl: 0, tip: 'point' }, { paint: keelInk, phase, sway: 0.05, nu: 7, nv: 8, pivot })
}

/** A spurred star: five spreading sepals, a spur thrown back, a dark eye of small hairy petals. */
export function spurred(ctx, m, f, L, o, open, phase = 0, pivot) {
  const { pal, rng } = ctx, ink = petalInk(ctx, m, { ...o.look, ramp: y => pal.discAt(clamp(o.ramp + 0.1 + y * 0.8)), vein: tune(pal.disc, -0.25, 1.3) }), k = mix(0.2, 1, open)
  for (let i = 0; i < 5; i++) petal(ctx, m, around(f, Math.PI / 2 + i / 5 * TAU, 0.25 + 1.15 * k, L * 0.05, 0), L * (i ? 0.9 : 1), o.sepal, { paint: ink, phase: phase + i / 5, sway: 0.06, nu: 8, nv: 9, pivot })
  const sp = []; let p = mad(f.o, f.z, L * 0.08), d = norm(add(mul(f.y, -0.85), mul(f.z, 0.5)))
  for (let i = 0; i <= 8; i++) { sp.push(p); p = mad(p, d, L * o.spur * k / 8); d = norm(add(d, [0, 0.06, 0])) }
  tube(pivot ? hold(m, ...pivot) : m.at(), sp, { sides: ctx.sides(6), radius: t => L * mix(0.09, 0.02, t ** 0.8), cap: 'round', paint: t => m.flex(L * 0.1, t, phase).skin(0.7, 0.45).ink(pal.discAt(clamp(o.ramp + 0.3 + t * 0.4)), 0.6 + 0.4 * t).glow() })
  if (open > 0.5) for (let i = 0; i < 4; i++) petal(ctx, m, around(f, i / 4 * TAU + 0.4, 0.35, L * 0.03, L * 0.02), L * 0.35, { ...o.wing, width: 0.4, cup: 1, curl: -1, tip: 'notch', notch: 0.15, swirl: 0 }, { paint: petalInk(ctx, m, { ramp: y => lerp3(pal.throat, shade(pal.throat, 0.5), y), vein: pal.tip, veinK: 0.5, glowAt: 'vein', glowK: 0.4 }), phase, sway: 0.04, nu: 5, nv: 6, pivot })
}

const FLOWERS = { bell, pea, spur: spurred }

/** One flower of the spike at a stem point q ({ p, dir, r, flex, phase }) looking out along `out`. maturity 0 open .. 1 youngest bud. */
export function spireFlower(ctx, m, q, out, size, o, maturity, phase) {
  const { pal } = ctx, open = 1 - smooth(0.35, 0.8, maturity), L = size * mix(1, 0.4, smooth(0.55, 1, maturity))
  const down = o.flower === 'bell' ? o.hang * (0.4 + 0.6 * open) : o.hang, D = norm(add(mul(out, 1), [0, -down * 1.6 + (1 - open) * 0.9, 0]))
  const ped = L * (o.flower === 'bell' ? 0.35 : 0.25), b = mad(mad(q.p, out, q.r * 0.8 + ped), [0, 1, 0], ped * 0.25)
  // The flower stalk is a little stem; the flower on it, petals to clapper, is one piece pivoting where it hangs from the
  // stalk, so its parts beat together and it pulses instead of sliding off.
  const pivot = [b, D], ps = [mad(q.p, out, q.r * 0.5), mad(lerp3(q.p, b, 0.6), [0, 1, 0], ped * 0.25), b], mid = t => t < 0.5 ? lerp3(ps[0], ps[1], t * 2) : lerp3(ps[1], ps[2], t * 2 - 1)
  m.bind(q.flex, q.phase).flex(0).glow()
  tube(m.at(), ps, { sides: ctx.sides(5), radius: t => L * mix(0.04, 0.025, t), cap: 'none', keepRoot: true, paint: t => m.root(mid(t), out, false).skin(0.4, 0.5).ink(lerp3(pal.stemAt(0.9), pal.leafAt(0.5), t), 0.7 + 0.3 * t) })
  if (o.flower === 'bell') bell(ctx, m, facing(b, D, UP), L, o, open, phase, pivot)
  else FLOWERS[o.flower](ctx, m, faceFrame(b, D), L * 0.75, o, open, phase, pivot)
  // A small bract where the stalk leaves the spike.
  petal(ctx, m, facing(mad(q.p, out, q.r * 0.6), norm(add(out, [0, 0.9, 0])), out), L * 0.35, { tip: 'acute', claw: 0.1, clawLen: 0.01, width: 0.16, at: 0.3, full: 1, swirl: 0, cup: 0.5, lift: 0, reflex: 0.4, curl: 0, twist: 0, ruffle: 0, waves: 3, keel: 0.5, pleats: 0, veins: 3, venation: 'pinnate', notch: 0.1, teeth: 3 }, { paint: (s, y, v) => m.ink(lerp3(pal.leafAt(0.3 + y * 0.4), pal.discAt(0.3), y * 0.3), 0.6 + 0.4 * y).skin(0.5, 0.4).glow(), phase, sway: 0.03, nu: 4, nv: 5, stem: true })
  m.at()
}

/** Flowers all the way up a limb from t0: open below, buds above, by the golden angle or all to one side. */
export function raceme(ctx, m, limb, o, size, t0) {
  const len = limb.nodes[limb.nodes.length - 1].len * (1 - t0), n = Math.max(5, Math.round(len / (size * (o.flower === 'bell' ? 0.3 : 0.22)) * o.density)), a0 = ctx.rng.range(0, TAU)
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1), t = mix(t0, 0.985, u), q = { ...alongL(limb, t) }, x = perp(q.dir), a = o.secund ? a0 + (i % 2 ? 0.5 : -0.5) + ctx.rng.range(-0.2, 0.2) : a0 + i * GOLDEN, out = norm(add(mul(x, Math.cos(a)), mul(cross(q.dir, x), Math.sin(a))))
    spireFlower(ctx, m, q, out, size * (1 - 0.2 * u), o, u, a / TAU)
  }
}
const alongL = (l, t) => { const N = l.nodes, f = clamp(t) * (N.length - 1), i = Math.min(N.length - 2, Math.floor(f)), u = f - i, a = N[i], b = N[i + 1], k = key => mix(a[key], b[key], u); return { p: lerp3(a.p, b.p, u), dir: norm(sub(b.p, a.p)), r: k('r'), flex: k('flex'), phase: k('phase') } }

/** A palmate leaf: leaflets radiating from the top of a long stalk, lying open to the sky. */
export function palmate(ctx, m, base, dir, L, k, ink, phase = 0) {
  const pts = [base, mad(mad(base, dir, L * 0.5), UP, L * 0.25), mad(mad(base, dir, L * 0.85), UP, L * 0.38)], e = pts[2], sh = { tip: 'point', claw: 0.06, clawLen: 0.02, width: 0.13, at: 0.6, full: 0.8, swirl: 0, cup: 0.5, lift: 0, reflex: 0.35, curl: 0, twist: 0, ruffle: 0, waves: 3, keel: 0.8, pleats: 0, veins: 4, venation: 'pinnate', notch: 0.1, teeth: 3 }
  // A leaf is a stem: stalk and leaflets bend and breathe together and never beat like a head.
  const mid = t => t < 0.5 ? lerp3(pts[0], pts[1], t * 2) : lerp3(pts[1], pts[2], t * 2 - 1)
  tube(m.at(), pts, { sides: ctx.sides(5), radius: t => L * mix(0.018, 0.01, t), cap: 'round', keepRoot: true, paint: t => m.root(mid(t), dir, false).flex(L * 0.05, t, phase).skin(0.4, 0.5).ink(ctx.pal.stemAt(0.3 + t * 0.4), 0.6 + 0.4 * t).glow() })
  const f = { o: e, x: [1, 0, 0], y: norm(add(UP, mul(dir, 0.3))), z: [0, 0, 1] }; f.x = norm(cross(f.y, [0, 0, 1])); f.z = cross(f.x, f.y)
  for (let i = 0; i < k; i++) petal(ctx, m, around(f, i / k * TAU, 1.25, L * 0.02, 0), L * 0.55 * (0.8 + 0.2 * Math.cos(i / k * TAU)), sh, { paint: ink, phase: phase + 0.05, sway: 0.06, nu: 5, nv: 8, stem: true })
}

/** Spikes: one, a clump from the foot, or a candelabra branching from the main stem. */
FORMS.spires = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth, n = Math.max(1, Math.round(g.arms)), a0 = rng.range(0, TAU)
  const main = G.limb([0, 0, 0], [Math.sin(g.lean * 0.2), 1, 0], H, { r0: r, r1: r * 0.25, steps: 22, wander: g.wander * 0.2, flare: g.flare * 0.5, taper: 1.4 })
  for (let i = 1; i < n; i++) {
    const a = a0 + i * GOLDEN
    if (g.tiers > 1) { const q = G.at(main, rng.range(0.22, 0.42)); G.limb(q.p, [Math.cos(a) * 0.9, 0.5, Math.sin(a) * 0.9], H * rng.range(0.45, 0.65), { r0: q.r * 0.7, r1: r * 0.2, steps: 16, wander: g.wander * 0.2, rise: 1.8, depth: 1, from: q, taper: 1.4 }) }
    else G.limb([Math.cos(a) * r * 2.2, 0, Math.sin(a) * r * 2.2], [Math.cos(a) * 0.25 * (0.5 + g.spread), 1, Math.sin(a) * 0.25 * (0.5 + g.spread)], H * rng.range(0.55, 0.9), { r0: r * 0.6, r1: r * 0.18, steps: 18, wander: g.wander * 0.25, rise: 0.4, taper: 1.4 })
  }
  return G.done()
}

/** As an organ on any tip: a hanging cluster of bells. */
ORGANS.spiretower = (ctx, m, f, R) => {
  const o = ctx.once('spiretower', rng => spireOptions(rng, ctx, { flower: 'bell' })), n = ctx.rng.int(4, 7)
  for (let i = 0; i < n; i++) { const a = i / n * TAU, out = around(f, a, 1.2).y; spireFlower(ctx, m, { p: f.o, dir: f.y, r: R * 0.05, flex: m.b[0], phase: m.b[1] }, out, R * 0.7, { ...o, hang: Math.max(0.6, o.hang) }, i === n - 1 ? 0.8 : 0.1, a / TAU) }
}
