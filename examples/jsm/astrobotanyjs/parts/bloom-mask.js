// Maskflowers: two-sided flowers. A hood, a pair of wings, a patterned landing lip, a column, sometimes a spur.
// Head frames here look out along +y with their back (dorsal) side towards +z.
import { add, clamp, cross, mad, mix, mul, norm, smooth, steer, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { cells } from '../core/noise.js'
import { tune } from '../core/color.js'
import { ORGANS } from './organs.js'
import { around, bud, hold, lerp3, petal, petalInk, petalShape, shade, UP } from './bloom.js'

/** A frame looking along D with its back as near the sky as it can be. */
export function faceFrame(o, D, dorsal = UP) {
  const y = norm(D); let z = sub(dorsal, mul(y, dorsal[0] * y[0] + dorsal[1] * y[1] + dorsal[2] * y[2]))
  if (Math.hypot(...z) < 1e-3) z = [1, 0, 0]; z = norm(z)
  return { o, x: cross(y, z), y, z }
}

export function maskOptions(rng, ctx, pin = {}) {
  const pal = ctx.pal, plan = pin.plan ?? rng.weighted({ orchid: 5, iris: 2 }), lip = plan === 'iris' ? 'beard' : pin.lip ?? rng.weighted({ flare: 4, pouch: 3, tongue: 2 })
  const wing = rng.weighted(lip === 'pouch' ? { broad: 2, strap: 2, ribbon: 3 } : lip === 'tongue' ? { broad: 3, strap: 2, ribbon: 1 } : { broad: 4, strap: 2, ribbon: 1 })
  const marks = [pal.throat, tune(pal.disc, -0.32, 1.4), pal.tip, pal.glow2]
  return {
    plan, lip, wing,
    hood: petalShape(rng, { tip: rng.pick(['point', 'round', 'acute']), width: rng.range(0.2, 0.34), at: rng.range(0.4, 0.6), cup: rng.range(0.3, 0.8), reflex: rng.range(-0.1, 0.25), curl: lip === 'pouch' ? rng.range(-1.4, -0.4) : rng.range(-1, 0.3), twist: 0, swirl: 0, ruffle: rng.chance(0.3) ? 0.1 : 0, veins: rng.int(3, 6), keel: 0.6, clawLen: 0.02 }),
    sepal: petalShape(rng, { tip: rng.pick(['point', 'acute', 'round']), width: rng.range(0.14, 0.26), at: 0.45, cup: rng.range(0.2, 0.6), reflex: rng.range(0, 0.4), curl: rng.chance(0.3) ? rng.range(0.3, 1.2) : 0, twist: rng.range(-0.3, 0.3), swirl: rng.range(-0.15, 0.15), ruffle: 0, veins: 3, keel: 0.7, clawLen: 0.02 }),
    wings: wing === 'broad' ? petalShape(rng, { tip: rng.pick(['round', 'round', 'notch', 'square']), width: rng.range(0.36, 0.55), at: rng.range(0.55, 0.72), cup: rng.range(0.05, 0.35), reflex: rng.range(-0.1, 0.35), curl: 0, swirl: rng.range(0.15, 0.4), twist: rng.range(-0.2, 0.2), ruffle: rng.chance(0.5) ? rng.range(0.05, 0.25) : 0, veins: rng.int(4, 7), keel: 0.3, clawLen: rng.range(0.02, 0.12), claw: 0.05 })
      : petalShape(rng, { tip: rng.pick(['round', 'point']), width: rng.range(0.09, 0.15), at: 0.45, cup: 0.1, reflex: rng.range(0.1, 0.5), curl: rng.range(0, 1), swirl: 0, twist: rng.range(1, 2.6) * rng.sign(), ruffle: rng.range(0.3, 0.6), waves: rng.range(4, 7), veins: 2, keel: 0.4, clawLen: 0.02, claw: 0.04 }),
    lipShape: lip === 'tongue' ? petalShape(rng, { tip: rng.pick(['fork', 'teeth', 'notch']), notch: rng.range(0.1, 0.2), teeth: rng.int(4, 7), width: rng.range(0.13, 0.22), at: rng.range(0.55, 0.8), cup: rng.range(0.3, 0.8), cupEnd: 0, reflex: rng.range(0.7, 1.3), curl: rng.range(-0.6, 0.8), swirl: 0, twist: 0, ruffle: rng.range(0.05, 0.25), waves: rng.range(4, 8), veins: 4, keel: 0.5, clawLen: 0.05, claw: 0.06 })
      : lip === 'beard' ? petalShape(rng, { tip: rng.pick(['round', 'notch', 'round']), width: rng.range(0.3, 0.42), at: rng.range(0.6, 0.72), cup: rng.range(0.2, 0.5), cupEnd: -0.1, reflex: rng.range(0.7, 1.3), curl: rng.range(0, 0.6), swirl: 0, twist: 0, ruffle: rng.range(0.1, 0.35), waves: rng.range(3, 6), veins: rng.int(5, 8), keel: 0.3, clawLen: rng.range(0.15, 0.25), claw: 0.07 })
      : petalShape(rng, { tip: rng.pick(['notch', 'fork', 'round', 'notch']), notch: rng.range(0.06, 0.14), width: rng.range(0.5, 0.68), at: rng.range(0.62, 0.8), waist: rng.range(0.12, 0.35), cup: rng.range(0.9, 1.4), cupEnd: rng.range(-0.1, 0.2), reflex: rng.range(0.3, 0.7), curl: rng.range(0, 0.6), swirl: 0, twist: 0, ruffle: rng.range(0.08, 0.28), waves: rng.range(4, 8), veins: rng.int(4, 7), keel: 0.2, clawLen: rng.range(0.06, 0.14), claw: 0.09 }),
    standard: petalShape(rng, { tip: rng.pick(['round', 'notch']), width: rng.range(0.3, 0.42), at: 0.62, cup: rng.range(0.4, 0.9), reflex: rng.range(-0.2, 0.3), curl: rng.range(-1.5, -0.4), swirl: 0, twist: rng.range(-0.3, 0.3), ruffle: rng.range(0.15, 0.4), waves: rng.range(3, 6), veins: 5, keel: 0.3, clawLen: rng.range(0.12, 0.22), claw: 0.05 }),
    hoodTilt: rng.range(1.2, 1.5), wingDrop: rng.range(-0.2, 0.55), wingTilt: rng.range(1.35, 1.65), wingLen: wing === 'strap' ? rng.range(1.1, 1.5) : rng.range(0.85, 1.05), ribbon: rng.range(2, 3.4), ribbonTwist: rng.range(5, 12),
    sepalSpread: rng.range(0.45, 1), lipLen: lip === 'tongue' ? rng.range(1.3, 2) : rng.range(1.05, 1.35), lipTilt: lip === 'tongue' ? rng.range(1.1, 1.4) : rng.range(0.85, 1.15), column: rng.range(0.22, 0.36),
    spur: rng.chance(lip === 'flare' ? 0.4 : 0.25) ? rng.range(0.7, 1.8) : 0, calli: rng.int(2, 4),
    pouch: { rx: rng.range(0.26, 0.38), ry: rng.range(0.34, 0.48), rz: rng.range(0.32, 0.46), open: rng.range(0.55, 0.85), toe: rng.range(0.05, 0.25) },
    petalLook: { pattern: rng.weighted({ plain: 2, guides: 2, spots: 2, stripe: 1, tipped: 1, picotee: 1 }), mark: rng.pick(marks), veinK: rng.range(0.35, 0.8), glowAt: rng.weighted({ none: 2, vein: 1, edge: 1 }), glowK: rng.range(0.2, 0.45), gloss: rng.range(0.25, 0.55), pearl: rng.chance(0.3) ? rng.range(0.2, 0.5) : 0, spotScale: rng.range(25, 60) / ctx.height, seed: rng.range(0, 99) },
    lipLook: { pattern: rng.weighted({ spots: 3, eye: 2, guides: 2, stripe: 1, picotee: 1 }), mark: rng.pick(marks), veinK: rng.range(0.5, 0.9), glowAt: rng.weighted({ mark: 2, vein: 2, base: 1 }), glowK: rng.range(0.3, 0.6), gloss: rng.range(0.35, 0.7), pearl: rng.chance(0.3) ? rng.range(0.2, 0.6) : 0, spotScale: rng.range(40, 90) / ctx.height, seed: rng.range(0, 99) },
    lipHue: rng.range(0, 1), ramp0: rng.range(0, 0.2),
  }
}

/** One maskflower of size R on frame f (looking along +y, back towards +z). The whole flower is one piece pivoting where it
 *  meets its stalk, so hood, wings, lip and column beat together. */
export function maskHead(ctx, m, f, R, o, pivot = [f.o, f.y]) {
  if (o.plan === 'iris') return irisHead(ctx, m, f, R, o, pivot)
  const { pal, rng } = ctx, L = R, lit = ctx.lit, ph = rng.next()
  const ink = petalInk(ctx, m, { ...o.petalLook, ramp: y => pal.discAt(clamp(o.ramp0 + 0.15 + y * 0.8)), vein: tune(pal.disc, -0.22, 1.3) })
  const lipRamp = y => lerp3(pal.discAt(clamp(0.05 + y * 0.6)), lerp3(pal.throat, pal.rim, smooth(0.2, 1, y)), o.lipHue)
  const lipInk = petalInk(ctx, m, { ...o.lipLook, ramp: lipRamp, vein: shade(pal.throat, 0.7) })
  // Back of the flower: the knot where everything meets.
  hold(m, ...pivot).skin(0.4, 0.5).flex(0).glow()
  turned(m, mad(f.o, f.y, -L * 0.12), f.y, L * 0.06, [[0.6, 0], [1, 0.8], [1.1, 1.6], [0.6, 2.2], [0, 2.4]], { sides: ctx.sides(8), paint: v => m.ink(lerp3(pal.stemAt(0.9), pal.backAt(0.4), v), 0.6 + 0.4 * v) })
  // Hood, lateral sepals, wings.
  petal(ctx, m, around(f, Math.PI / 2, o.hoodTilt, L * 0.03, 0), L * 0.95, o.hood, { paint: ink, phase: ph, sway: 0.08, nu: 10, nv: 13, pivot })
  for (const s of [1, -1]) {
    petal(ctx, m, around(f, -Math.PI / 2 + s * o.sepalSpread, 1.5, L * 0.03, -L * 0.01), L * 0.85, o.sepal, { paint: ink, phase: ph + 0.3 * s, sway: 0.08, mirror: s, nu: 8, nv: 12, pivot })
    const a = s > 0 ? -o.wingDrop : Math.PI + o.wingDrop
    if (o.wing === 'ribbon') ribbon(ctx, m, around(f, a, o.wingTilt, L * 0.04, L * 0.02), L * o.ribbon, L * 0.07, o, ph + s * 0.2, pivot)
    else petal(ctx, m, around(f, a, o.wingTilt, L * 0.04, L * 0.02), L * o.wingLen, o.wings, { paint: ink, phase: ph + 0.15 * s, sway: 0.1, mirror: s, nu: o.wing === 'broad' ? 12 : 6, nv: 15, pivot })
  }
  // The lip, the landing place.
  const lipAt = -Math.PI / 2
  if (o.lip === 'pouch') pouch(ctx, m, f, L, o, pivot)
  else {
    const at = petal(ctx, m, around(f, lipAt, o.lipTilt, L * 0.06, -L * 0.02), L * o.lipLen, o.lipShape, { paint: lipInk, phase: ph + 0.5, sway: 0.1, nu: 14, nv: 17, pivot })
    // Raised crests running into the throat.
    hold(m, ...pivot).skin(0.4, 0.8, 0.2)
    for (let c = 0; c < o.calli; c++) { const u = 0.5 + (c - (o.calli - 1) / 2) * 0.07; for (let i = 0; i < 7; i++) { const v = 0.06 + i * 0.05, p = at(u, v), d = norm(sub(at(u, v + 0.02), p)), up = norm(sub(p, at(u, Math.max(0, v - 0.04)))); turned(m, p, norm(add(cross(d, sub(at(u + 0.05, v), at(u - 0.05, v))), mul(up, 0.2))), L * 0.022 * (1 - i * 0.08), PROFILES.bead, { sides: 5, paint: w => m.flex(0.1 * L * o.lipLen, v, ph + 0.5).ink(lerp3(pal.tip, pal.glow2, w), 0.7 + 0.3 * w).glow(pal.glow2, w * 0.6 * lit) }) } }
  }
  // Column: arches over the lip and ends in a pale cap.
  const c0 = mad(f.o, f.z, L * 0.04), pts = []; let p = c0, d = norm(add(mul(f.y, 0.85), mul(f.z, 0.4)))
  for (let i = 0; i <= 8; i++) { pts.push(p); p = mad(p, d, L * o.column / 8); d = norm(add(d, mul(f.z, -0.16))) }
  tube(hold(m, ...pivot), pts, { sides: ctx.sides(8), radius: t => L * mix(0.085, 0.06, t) * (1 + 0.35 * smooth(0.7, 1, t)), cap: 'none', paint: t => m.flex(0).skin(0.5, 0.6).ink(lerp3(pal.discAt(0.2), pal.rim, t), 0.6 + 0.4 * t).glow(pal.glow, t * 0.2 * lit) })
  turned(m, pts[8], norm(sub(pts[8], pts[7])), L * 0.055, PROFILES.ball, { sides: ctx.sides(9), paint: v => m.ink(lerp3(pal.rim, pal.tip, v), 0.8).skin(0.3, 0.8, 0.4).glow(pal.glow2, 0.5 * lit) })
  if (o.spur) {
    const sp = [], q0 = mad(f.o, f.z, -L * 0.1); let q = q0, e = norm(add(mul(f.y, -0.6), mul(f.z, -0.8)))
    for (let i = 0; i <= 10; i++) { sp.push(q); q = mad(q, e, L * o.spur / 10); e = steer(e, [0, -1, 0], 0.07) }
    tube(hold(m, ...pivot), sp, { sides: ctx.sides(7), radius: t => L * mix(0.06, 0.018, t ** 0.7), cap: 'round', paint: t => m.flex(L * o.spur * 0.15, t, ph).skin(0.7, 0.5).ink(lerp3(lipRamp(0.1), pal.backAt(0.8), t), 0.6 + 0.4 * t).glow(pal.glow, t ** 4 * 0.6 * lit) })
  }
  m.at()
}

/** Wings drawn out into long twisted ribbons that fall and stream. */
function ribbon(ctx, m, f, L, w, o, ph, pivot) {
  const { pal } = ctx, pts = [], n = ctx.k(20, 8); let p = f.o, d = f.y
  const goal = norm(add([0, -1, 0], mul(ctx.drift, 0.5)))
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push(p); p = mad(p, d, L / n); d = norm(add(steer(d, goal, 0.16 * (0.3 + t)), mul(f.z, Math.sin(t * 6 + ph * 9) * 0.05))) }
  pivot ? hold(m, ...pivot) : m.at()
  tube(m, pts, { sides: ctx.sides(8), flat: 0.14, twist: o.ribbonTwist, radius: t => w * (smooth(0, 0.08, t) * 0.7 + 0.3) * (1 - 0.6 * t), cap: 'round', paint: (t, a) => { const band = 0.5 + 0.5 * Math.sin(t * 34 + ph * 9); m.flex(L * 0.4, t, ph).skin(0.7, 0.4).ink(lerp3(pal.discAt(0.25 + 0.6 * t), o.petalLook.mark, band * 0.45 * smooth(0.1, 0.3, t)), 0.6 + 0.4 * t).glow(pal.glow, t > 0.9 ? 0.5 * ctx.lit : 0) } })
}

/** An inflated slipper under the column, rim rolled in, glowing from inside like a lantern. */
function pouch(ctx, m, f, L, o, pivot = [f.o, f.y]) {
  const { pal, rng } = ctx, P = o.pouch, lit = ctx.lit, th0 = P.open, ph = rng.next() * 9, c = add(mad(f.o, f.z, -L * (P.ry + 0.05)), mul(f.y, L * (P.rz * 0.8)))
  // Rows: rolled rim inside, rim, then down the outside to the toe.
  const rows = [[th0 + 0.3, 0.8, -0.04], [th0 + 0.08, 0.92, 0.02], [th0 - 0.04, 1, 0.03]]; for (let i = 1, n = ctx.k(12, 6); i <= n; i++) rows.push([mix(th0, Math.PI, i / n), 1, 0])
  const tilt = -0.45, ct = Math.cos(tilt), st = Math.sin(tilt)
  hold(m, ...pivot)
  surface(m, ctx.k(26, 12), rows.length - 1, (u, v) => {
    const [th, k, dy] = rows[Math.round(v * (rows.length - 1))], a = u * TAU, x = Math.sin(th) * Math.cos(a) * P.rx * k, y0 = Math.cos(th) * P.ry * k + dy, z0 = Math.sin(th) * Math.sin(a) * P.rz * k + P.toe * smooth(1.6, Math.PI, th)
    const y = y0 * ct - z0 * st, z = y0 * st + z0 * ct, bump = 1 + 0.03 * Math.sin(a * 7 + th * 5 + ph)
    return add(c, add(mul(f.x, x * L * bump), add(mul(f.z, y * L), mul(f.y, z * L * bump))))
  }, {
    loop: true, thin: true, paint: (u, v, p) => {
      const i = Math.round(v * (rows.length - 1)), th = rows[i][0], inner = i === 0, w = smooth(th0, Math.PI, th), [d1, d2] = cells(p[0] / L * 9 + ph, p[1] / L * 9, p[2] / L * 9), net = 1 - smooth(0, 0.12, d2 - d1)
      const base = inner ? pal.throat : lerp3(pal.discAt(0.3 + 0.5 * w), pal.rim, smooth(0.7, 1, w) * 0.4)
      m.flex(0.06 * L, 0.5 + 0.5 * w, 0).skin(0.85, 0.75, o.lipLook.pearl).ink(lerp3(base, o.lipLook.mark, net * 0.5 * (1 - w * 0.5)), inner ? 0.4 : 0.6 + 0.4 * w).glow(pal.glow, (inner ? 0.45 : w ** 3 * 0.3) * lit)
    },
  })
}

/** Irises: three falls with beards, three standards folding into a dome, three crested style arms. Looks up along +y. */
function irisHead(ctx, m, f, R, o, pivot = [f.o, f.y]) {
  const { pal, rng } = ctx, L = R, lit = ctx.lit, a0 = rng.range(0, TAU), ph = rng.next()
  const ink = petalInk(ctx, m, { ...o.petalLook, ramp: y => pal.discAt(clamp(0.2 + y * 0.8)), vein: tune(pal.disc, -0.22, 1.3) })
  const fallInk = petalInk(ctx, m, { ...o.lipLook, ramp: y => lerp3(pal.discAt(clamp(0.1 + y * 0.75)), pal.throat, (1 - smooth(0, 0.5, y)) * 0.6 * o.lipHue), vein: shade(pal.throat, 0.7) })
  hold(m, ...pivot).skin(0.4, 0.5).flex(0).glow()
  turned(m, mad(f.o, f.y, -L * 0.2), f.y, L * 0.07, [[0.6, 0], [1, 0.8], [1.15, 1.8], [0.7, 2.8], [0, 3]], { sides: ctx.sides(9), paint: v => m.ink(lerp3(pal.stemAt(0.9), pal.leafAt(0.5), v), 0.6 + 0.4 * v) })
  for (let i = 0; i < 3; i++) {
    const a = a0 + i / 3 * TAU, fr = around(f, a, 1.25, L * 0.05, L * 0.02), at = petal(ctx, m, fr, L * 1.05, o.lipShape, { paint: fallInk, phase: ph + i / 3, sway: 0.1, nu: 13, nv: 16, pivot })
    // The beard: a fuzzy strip down the haft of each fall.
    hold(m, ...pivot).skin(0.6, 0.3)
    for (let k = 0, n = ctx.count(34); k < n; k++) { const v = 0.04 + 0.42 * k / n, u = 0.5 + rng.range(-0.06, 0.06), p = at(u, v), side = sub(at(u + 0.1, v), at(u - 0.1, v)), d = norm(add(cross(sub(at(u, v + 0.03), p), side), mul(rng.dir(), 0.4))); turned(m, p, d, L * 0.012, [[0.6, 0], [0.4, 2], [0, 3.6]], { sides: 3, paint: w => m.flex(0.1 * L, v, ph + i / 3).ink(lerp3(pal.tip, pal.glow2, w), 0.7 + 0.3 * w).glow(pal.glow2, w * 0.5 * lit) }) }
    petal(ctx, m, around(f, a + Math.PI / 3, rng.range(0.3, 0.5), L * 0.04, L * 0.05), L * 0.9, o.standard, { paint: ink, phase: ph + i / 3 + 0.5, sway: 0.08, nu: 11, nv: 14, pivot })
    petal(ctx, m, around(f, a, 0.95, L * 0.03, L * 0.08), L * 0.5, { ...o.standard, tip: 'fork', notch: 0.18, width: 0.16, at: 0.6, cup: 0.8, curl: 0.5, reflex: 0.1, ruffle: 0.1, clawLen: 0.02 }, { paint: petalInk(ctx, m, { ramp: y => lerp3(pal.rim, pal.discAt(0.6), y * 0.5), vein: pal.disc, veinK: 0.4, glowAt: 'edge', glowK: 0.3 }), phase: ph + i / 3, sway: 0.06, nu: 7, nv: 9, pivot })
  }
  m.at()
}

export const maskBud = (ctx, m, f, L, pivot) => bud(ctx, m, f, L, 3, petalInk(ctx, m, { ramp: y => lerp3(ctx.pal.leafAt(0.4), ctx.pal.backAt(0.5), smooth(0.2, 0.9, y)), vein: ctx.pal.disc, veinK: 0.3 }), { twist: 0.3, pivot })

/** As an organ on any stem tip: the flower looks along the stem, back to the sky. */
ORGANS.maskflower = (ctx, m, f, R) => { const o = ctx.once('maskflower', rng => maskOptions(rng, ctx, ctx.family.mask)); maskHead(ctx, m, o.plan === 'iris' ? f : faceFrame(f.o, f.y), R, o) }
