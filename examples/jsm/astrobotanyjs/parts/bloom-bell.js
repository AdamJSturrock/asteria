// Chandeliers: flowers that hang. A tube, sepals flung back, skirts of petals stacked one under another,
// hems hung with drops of light, and stamens trailing far below. Or long trumpets with curling points.
import { add, clamp, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { tune } from '../core/color.js'
import { ORGANS } from './organs.js'
import { around, facing, filament, hold, lerp3, petal, petalInk, petalShape } from './bloom.js'

export function bellOptions(rng, ctx, pin = {}) {
  const pal = ctx.pal, kind = pin.kind ?? rng.weighted({ fuchsia: 3, chandelier: 3, trumpet: 2 })
  return {
    kind, tube: rng.range(0.25, 0.6), sepals: rng.pick([4, 4, 5]), sepalTilt: rng.range(1.9, 2.6), skirts: kind === 'chandelier' ? rng.int(2, 4) : kind === 'fuchsia' ? rng.int(1, 2) : 0, perSkirt: rng.int(4, 5),
    sepal: petalShape(rng, { tip: rng.pick(['point', 'acute']), width: rng.range(0.14, 0.24), at: 0.35, cup: rng.range(0.3, 0.7), reflex: rng.range(0.1, 0.5), curl: rng.range(0, 1.2), swirl: rng.range(-0.15, 0.15), twist: rng.range(-0.3, 0.3), ruffle: 0, veins: 3, keel: 0.6, clawLen: 0.02 }),
    skirt: petalShape(rng, { tip: rng.pick(['round', 'notch', 'square', 'teeth']), notch: 0.08, teeth: 4, width: rng.range(0.45, 0.62), at: rng.range(0.6, 0.8), cup: rng.range(0.9, 1.4), reflex: rng.range(-0.1, 0.35), curl: rng.range(0, 0.7), swirl: rng.range(0.1, 0.35), twist: 0, ruffle: rng.range(0.08, 0.3), waves: rng.range(3, 6), veins: rng.int(4, 6), keel: 0.2, clawLen: 0.02, claw: 0.12 }),
    skirtTilt: rng.range(0.2, 0.5), flare: rng.range(0.1, 0.3), drops: kind === 'chandelier' || rng.chance(0.2), stamens: rng.int(5, 8), stamenLen: rng.range(1.1, 2), style: rng.range(1.2, 1.5),
    trumpet: { lobes: 5, mouth: rng.range(0.32, 0.5), throat: rng.range(0.06, 0.1), point: rng.range(0.12, 0.3), curl: rng.range(0.2, 0.8), sheath: rng.range(0.25, 0.45), pleat: rng.range(0.02, 0.06) },
    twoTone: rng.chance(0.7), look: { pattern: rng.weighted({ plain: 2, guides: 2, picotee: 1, tipped: 1, stripe: 1 }), mark: rng.pick([pal.throat, pal.rim, tune(pal.disc, -0.3, 1.4)]), veinK: rng.range(0.3, 0.7), glowAt: rng.weighted({ none: 2, edge: 1, base: 1, vein: 1 }), glowK: rng.range(0.2, 0.45), gloss: rng.range(0.3, 0.6), pearl: rng.chance(0.3) ? rng.range(0.2, 0.5) : 0, seed: rng.range(0, 99) },
    ramp: rng.range(0, 0.2),
  }
}

/** One hanging flower of length L on frame f, +y pointing the way it hangs. open 0 is a closed bud. It is one piece pivoting
 *  where it hangs from its stalk, so sepals, skirts, drops and stamens beat together. */
export function bellHead(ctx, m, f, L, o, open = 1, phase = 0, pivot = [f.o, f.y]) {
  if (o.kind === 'trumpet') return trumpet(ctx, m, f, L, o, open, phase, pivot)
  const { pal, rng } = ctx, lit = ctx.lit, Lt = L * o.tube * 0.5, k = mix(0.1, 1, open), res = ctx.headRes ?? 1, nu = Math.max(5, Math.round(10 * res)), nv = Math.max(6, Math.round(11 * res))
  // The sepals and the skirts argue in colour, as on Earth: one hue outside, the other within.
  const sepalInk = petalInk(ctx, m, { ...o.look, pattern: 'plain', ramp: y => o.twoTone ? pal.backAt(clamp(0.3 + y * 0.6)) : pal.discAt(clamp(0.4 + y * 0.6)), vein: pal.rim, veinK: 0.25, glowAt: 'none' })
  const skirtInk = petalInk(ctx, m, { ...o.look, ramp: y => o.twoTone ? lerp3(pal.throat, pal.discAt(clamp(o.ramp + y * 0.6)), smooth(0, 0.4, y)) : pal.discAt(clamp(o.ramp + 0.2 + y * 0.6)), vein: tune(pal.disc, -0.25, 1.3) })
  hold(m, ...pivot).skin(0.5, 0.5).flex(0).glow()
  turned(m, f.o, f.y, L * 0.05, [[0, -0.6], [0.5, -0.4], [1, 0], [1.1, 0.6], [0.6, 1.1], [0.55, 1.4]], { sides: ctx.sides(7), paint: v => m.ink(lerp3(pal.stemAt(0.9), pal.leafAt(0.5), v), 0.7) })
  const t0 = mad(f.o, f.y, L * 0.07), t1 = mad(t0, f.y, Lt)
  tube(m, [t0, mad(t0, f.y, Lt * 0.5), t1], { sides: ctx.sides(8), radius: t => L * mix(0.035, 0.06, t * t), cap: 'none', paint: t => m.flex(0.06 * L, t * 0.2, phase).skin(0.6, 0.5).ink(o.twoTone ? pal.backAt(0.25 + t * 0.2) : pal.discAt(0.3 + t * 0.2), 0.6 + 0.4 * t).glow() })
  const fb = { ...f, o: t1 }
  for (let i = 0; i < o.sepals; i++) { const a = i / o.sepals * TAU + phase * 3; petal(ctx, m, around(fb, a, mix(0.15, o.sepalTilt, open), L * 0.05, 0), L * 0.62, o.sepal, { paint: sepalInk, phase: phase + i / o.sepals, sway: 0.12, nu: Math.max(4, Math.round(7 * res)), nv, pivot }) }
  if (open > 0.4) for (let j = 0; j < o.skirts; j++) {
    const n = o.perSkirt, Ls = L * 0.55 * (1 - j * 0.12), h = j * L * 0.13
    for (let i = 0; i < n; i++) {
      const a = (i + j * 0.5) / n * TAU + phase * 3, at = petal(ctx, m, around(fb, a, (o.skirtTilt + j * o.flare) * k, L * (0.04 + j * 0.02), h), Ls, o.skirt, { paint: skirtInk, phase: phase + i / n + j * 0.2, sway: 0.15, nu, nv, pivot })
      if (o.drops) { const p = at(0.5, 0.995), d = norm(add(sub(p, at(0.5, 0.95)), [0, -0.6, 0])); hold(m, ...pivot).flex(0.15 * Ls, 1, phase + i / n + j * 0.2).skin(0.2, 1, 0.6); turned(m, mad(p, d, -L * 0.005), d, L * 0.03, PROFILES.drop, { sides: 6, paint: v => m.ink(lerp3(pal.rim, pal.tip, v), 0.9).glow(pal.glow2, (0.5 + 0.5 * v) * lit) }) }
    }
  }
  // Stamens and the style trail far below the skirts.
  if (open > 0.6) {
    for (let i = 0, ns = Math.max(3, Math.round(o.stamens * res)); i < ns; i++) { const a = i / ns * TAU, q = around(fb, a, 0.12, L * 0.02, 0); filament(ctx, m, q.o, q.y, L * o.stamenLen * rng.range(0.85, 1.05), { r: L * 0.01, taper: 0.3, steps: 9, wave: 0.15, axis: q.x, head: 'anther', headSize: 2.4, ink: t => lerp3(pal.discAt(0.3), pal.thread, t), headInk: v => lerp3(pal.tip, pal.glow2, v), headGlow: 0.4, phase: phase + a / TAU, sway: 0.3, sides: 4, pivot }) }
    filament(ctx, m, fb.o, f.y, L * o.stamenLen * o.style, { r: L * 0.012, taper: 0.2, steps: 10, wave: 0.1, head: 'ball', headSize: 2.6, ink: t => lerp3(pal.discAt(0.3), pal.rim, t), headInk: () => pal.glow2, headGlow: 1, phase, sway: 0.3, sides: 5, pivot })
  }
  m.at()
}

/** A long trumpet in a green sheath, opening into points that curl back. */
function trumpet(ctx, m, f, L, o, open, phase, pivot) {
  const { pal } = ctx, T = o.trumpet, lit = ctx.lit, n = T.lobes, rows = ctx.k(18, 8), sides = ctx.k(50, 20)
  const prof = v => { const r = T.throat + (T.mouth - T.throat) * smooth(0.35, 1, v) ** 2.2 * open; return mix(0.05 + 0.06 * Math.sin(Math.PI * v), r, open) }
  m.at(f, L).anchor(...pivot)
  surface(m, sides, rows, (u, v) => {
    const a = u * TAU, lobe = Math.max(0, Math.cos(a * n / 2) ** 2) ** 3, pl = 1 + T.pleat * Math.cos(a * n) * smooth(0.4, 0.9, v), e = smooth(0.82, 1, v) * open
    const r = prof(v) * pl + e * lobe * T.point * 0.6, y = v + e * lobe * T.point - e * e * lobe * T.curl * 0.25 - e * e * 0.04, out = e * e * lobe * T.curl * 0.15
    return [Math.cos(a) * (r + out), y, Math.sin(a) * (r + out)]
  }, { loop: true, thin: true, paint: (u, v) => { const a = u * TAU, rib = Math.abs(Math.cos(a * n / 2)); m.flex(0.12, v, phase).skin(0.8, 0.4, o.look.pearl).ink(lerp3(lerp3(pal.backAt(0.3), pal.discAt(clamp(o.ramp + 0.4 + v * 0.6)), smooth(0.2, 0.9, v)), pal.rim, rib ** 8 * 0.3 * v), 0.5 + 0.5 * v).glow(pal.glow, (1 - smooth(0.4, 0.8, v)) * 0.25 * open * lit) } })
  // The calyx: a green sheath round the top of the tube.
  surface(m, ctx.k(20, 10), 5, (u, v) => { const a = u * TAU, r = 0.075 + 0.025 * v + 0.01 * Math.cos(a * 5), y = v * T.sheath + (1 - Math.abs(Math.cos(a * 2.5))) * 0.05 * v; return [Math.cos(a) * r, y, Math.sin(a) * r] }, { loop: true, thin: true, paint: (u, v) => m.flex(0.12, v * T.sheath, phase).skin(0.5, 0.45).ink(pal.leafAt(0.25 + v * 0.3), 0.6 + 0.4 * v).glow() })
  m.at()
  if (open > 0.6) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, q = around(f, a, 0.04, L * 0.04, L * 0.5); filament(ctx, m, q.o, q.y, L * 0.5, { r: L * 0.008, taper: 0.2, steps: 6, axis: q.x, head: 'anther', headSize: 2.4, ink: t => lerp3(pal.discAt(0.4), pal.rim, t), headInk: () => pal.tip, headGlow: 0.5, phase, sway: 0.08, sides: 4, pivot }) }
  m.at()
}

/** Hang a flower from a stem point: a thin stalk out and down, the flower swinging under it. */
export function hangFrom(ctx, m, q, out, L, o, open, phase, stalk = 0.6) {
  const { pal } = ctx, Lp = L * stalk, b = add(mad(q.p, out, Lp * 0.75), [0, -Lp * 0.45, 0]), mid = add(mad(q.p, out, Lp * 0.55), [0, Lp * 0.12, 0])
  // The stalk is a little stem; the flower pivots where it hangs from it.
  const a = mad(q.p, out, q.r * 0.5), along = t => t < 0.5 ? lerp3(a, mid, t * 2) : lerp3(mid, b, t * 2 - 1)
  m.bind(q.flex, q.phase).flex(0).glow()
  tube(m.at(), [a, mid, b], { sides: ctx.sides(5), radius: t => L * mix(0.022, 0.016, t), cap: 'none', keepRoot: true, paint: t => m.root(along(t), out, false).skin(0.4, 0.5).ink(lerp3(pal.stemAt(0.85), o.twoTone ? pal.backAt(0.3) : pal.leafAt(0.5), t), 0.7 + 0.3 * t) })
  bellHead(ctx, m, facing(b, norm(add([0, -1, 0], mul(out, 0.2))), out), L, o, open, phase)
}

ORGANS.bellvine = (ctx, m, f, R) => { const o = ctx.once('bellvine', rng => bellOptions(rng, ctx, ctx.family.bell)); hangFrom(ctx, m, { p: f.o, dir: f.y, r: R * 0.04, flex: m.b[0], phase: m.b[1] }, norm(add(perp([0, 1, 0]), f.y)), R * 1.4, o, 1, ctx.rng.next(), 0.4) }
