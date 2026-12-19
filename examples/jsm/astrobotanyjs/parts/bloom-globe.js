// Sporeglobes: perfect spheres of geometry on stems. Star umbels, seed clocks shedding parachutes,
// spiny cones on ruffs of toothed bracts, and netted cages grown round a glowing core.
import { add, clamp, cross, GOLDEN, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { implicit } from '../core/implicit.js'
import { cells, fbm } from '../core/noise.js'
import { ORGANS } from './organs.js'
import { around, hold, lerp3, petal, petalInk, petalShape, UP } from './bloom.js'

export function globeOptions(rng, ctx, pin = {}) {
  const kind = pin.kind ?? rng.weighted({ allium: 3, clock: 3, holly: 2, cage: 2 })
  return {
    kind, n: Math.round(mix(70, 200, ctx.g.florets ?? rng.next())), bare: rng.range(0.55, 0.8), stalk: rng.range(0.65, 0.9), tepals: rng.int(5, 7), star: rng.range(0.25, 0.6), open: rng.range(0.4, 1),
    shed: kind === 'clock' ? rng.range(0.1, 0.45) : 0, flyers: kind === 'clock' ? rng.int(4, 12) : 0, pappus: rng.int(10, 15), cone: rng.range(1.1, 1.7), bracts: rng.int(6, 11), bractLen: rng.range(1.3, 2.2),
    cell: rng.range(2.4, 3.6), web: rng.range(0.016, 0.03), shell: rng.range(0.03, 0.05), core: rng.range(0.35, 0.55), spikes: rng.chance(0.6),
    inner: kind === 'allium' && rng.chance(0.3), seed: rng.range(0, 99), ramp: rng.range(0, 0.3),
  }
}

/** Points spread evenly over the part of a sphere above `low` (cos of angle from the top), by the golden angle. */
export const sphere = (n, low, fn) => { for (let i = 0; i < n; i++) { const y = mix(1, low, (i + 0.5) / n), r = Math.sqrt(1 - y * y), a = i * GOLDEN; fn(i, [Math.cos(a) * r, y, Math.sin(a) * r], (i + 0.5) / n) } }
const toFrame = (f, d) => norm(add(add(mul(f.x, d[0]), mul(f.y, d[1])), mul(f.z, d[2])))

/** One globe of radius R whose centre sits R above f.o, along f.y. The whole globe is one piece pivoting on its stalk tip,
 *  so florets, seeds and their stalks beat together; m.held keeps every part of it on that pivot. */
export function globeHead(ctx, m, f, R, o) {
  const { pal } = ctx, c = mad(f.o, f.y, R * (o.kind === 'holly' ? 0.15 : 0.85)), lit = ctx.lit
  hold(m, f.o, f.y).skin(0.4, 0.5).flex(0).glow()
  turned(m, f.o, f.y, R * 0.07, [[0, -0.8], [0.45, -0.5], [0.7, 0], [1, 2], [1.6, 6], [1.9, 9.5], [1.3, 12], [0, 12.6]].map(([r, h]) => [r * (o.kind === 'holly' ? 2 : 1), h * (o.kind === 'holly' ? 0.15 : 1)]), { sides: ctx.sides(10), paint: v => m.ink(lerp3(pal.stemAt(0.9), pal.discAt(0.1), v), 0.6 + 0.4 * v) })
  if (o.kind === 'allium') umbel(ctx, m, c, f, R, o)
  else if (o.kind === 'clock') clock(ctx, m, c, f, R, o)
  else if (o.kind === 'holly') holly(ctx, m, f, R, o)
  else cage(ctx, m, c, f, R, o)
  m.at()
}

/** Star florets on fine stalks radiating from the centre. */
function umbel(ctx, m, c, f, R, o) {
  const { pal, rng } = ctx, lit = ctx.lit, n = ctx.count(o.n), sides = ctx.sides(o.tepals * 2), sec = t => 1 - o.star * (0.5 - 0.5 * Math.cos(t * o.tepals))
  turned(m, mad(c, f.y, -R * 0.14), f.y, R * 0.14, PROFILES.ball, { sides: ctx.sides(10), paint: v => m.ink(lerp3(pal.stemAt(0.9), pal.throat, v), 0.5).glow() })
  sphere(n, -0.75, (i, d0, q) => {
    const d = toFrame(f, d0), L = R * o.stalk * rng.range(0.92, 1.04), e = mad(c, d, L), ripe = o.open * rng.range(0.7, 1.1), k = R * 0.09 * Math.sqrt(150 / Math.max(60, o.n))
    turned(m, mad(c, d, R * 0.1), d, k * 0.12, [[1, 0], [0.8, (L / k / 0.12) * 0.9], [0.5, L / k / 0.12]], { sides: 3, paint: v => m.flex(0).ink(lerp3(pal.stemAt(0.85), pal.leafAt(0.6), v), 0.5 + 0.5 * v).glow() })
    // The floret: a star cup of tepals round a glowing bead.
    m.skin(0.75, 0.4, 0.15)
    turned(m, e, d, k, [[0.05, 0], [0.35, 0.3], [0.8 * ripe + 0.3, 0.75], [1.1 * ripe + 0.2, 1.05 - ripe * 0.25], [1.05 * ripe + 0.15, 1.15 - ripe * 0.3]], { sides, section: sec, paint: v => m.flex(R * 0.04, 1, q).ink(pal.discAt(clamp(o.ramp + 0.2 + v * 0.7)), 0.5 + 0.5 * v).glow(pal.glow, v > 0.8 ? 0.25 * lit : 0) })
    turned(m, mad(e, d, k * 0.2), d, k * 0.28, PROFILES.bead, { sides: 5, paint: v => m.ink(lerp3(pal.throat, pal.tip, v), 0.7).glow(pal.glow2, v * 0.6 * lit) })
  })
  if (o.inner) sphere(ctx.count(40), -0.9, (i, d0) => { const d = toFrame(f, d0); turned(m, mad(c, d, R * 0.3), d, R * 0.045, PROFILES.ball, { sides: 6, paint: v => m.flex(0).skin(0.3, 0.9, 0.6).ink(pal.tip, 0.8).glow(pal.glow2, 0.8 * lit) }) })
}

/** Seeds on beaks under parachutes of fine hairs. Some have gone, and a few are still leaving. */
function clock(ctx, m, c, f, R, o) {
  const { pal, rng } = ctx, lit = ctx.lit, n = ctx.count(Math.round(o.n * 1.2)), away = norm(sub(ctx.drift, mul(f.y, 0.3))), k = R * 0.022 * Math.sqrt(180 / Math.max(60, o.n))
  turned(m, mad(c, f.y, -R * 0.16), f.y, R * 0.16, PROFILES.ball, { sides: ctx.sides(12), section: t => 1 + 0.08 * Math.cos(t * 13), paint: v => m.flex(0).skin(0.4, 0.4).ink(lerp3(pal.stemAt(0.9), pal.rim, v * 0.6), 0.55 + 0.4 * v).glow() })
  sphere(n, -0.6, (i, d0, q) => {
    const d = toFrame(f, d0), gone = fbm(d0[0] * 2 + o.seed, d0[1] * 2, d0[2] * 2, 2) + Math.max(0, d[0] * away[0] + d[1] * away[1] + d[2] * away[2]) * 0.6
    if (gone > 0.75 - o.shed) return
    seedling(ctx, m, mad(c, d, R * 0.14), d, R * 0.82, k, o, q, 0)
  })
  // Parachutes already in the air, drifting off downwind and up, each still tethered to the clock by a line of silk.
  for (let i = 0; i < o.flyers; i++) {
    const t = (i + rng.next()) / o.flyers, p = add(c, add(mul(away, R * (1.6 + t * 5)), [rng.range(-1, 1) * R * (0.4 + t), R * (0.3 + t * 2.2 + rng.range(-0.3, 0.3)), rng.range(-1, 1) * R * (0.4 + t)])), d = norm(add(UP, mul(rng.dir(), 0.35)))
    const q = rng.next(), s0 = mad(p, d, -R * 0.7), b = mad(c, norm(sub(s0, c)), R * 0.12), L = Math.hypot(...sub(s0, b)), mid = mad(lerp3(b, s0, 0.5), UP, -L * 0.07), line = Array.from({ length: 17 }, (_, j) => { const u = j / 16; return lerp3(lerp3(b, mid, u), lerp3(mid, s0, u), u) })
    tube(m, line, { sides: 3, radius: u => k * (0.45 - 0.2 * u), cap: 'none', paint: u => m.flex(R * 0.82 * 0.5 * (1 + t), u * 0.9, q).skin(0.8, 0.6).ink(lerp3(pal.thread, pal.rim, 0.2), 0.9).glow(pal.glow2, u * 0.15 * lit) })
    seedling(ctx, m, s0, d, R * 0.82, k, o, q, 1 + t)
  }
}
/** One seed: body, long beak, and a parachute of hairs at the end. drift > 0 for one that has let go. */
function seedling(ctx, m, p, d, L, k, o, q, drift) {
  const { pal } = ctx, lit = ctx.lit, e = mad(p, d, L), x = perp(d), z = cross(d, x), sway = drift ? L * 0.5 * drift : L * 0.04
  m.skin(0.35, 0.4)
  turned(m, p, d, k * 1.4, PROFILES.drop, { sides: 4, paint: v => m.flex(sway, drift ? 0.9 : 0, q).ink(lerp3(pal.stemAt(0.7), pal.tip, v * 0.5), 0.6 + 0.4 * v).glow() })
  turned(m, mad(p, d, k * 4), d, k * 0.25, [[1, 0], [0.7, (L - k * 4) / k / 0.25]], { sides: 3, paint: v => m.flex(sway, drift ? 0.95 : v * 0.3, q).ink(lerp3(pal.rim, pal.thread, v), 0.7 + 0.3 * v).glow() })
  // A soft veil under the hairs: the parachute reads as a disc of light from afar.
  const P = L * 0.42, a0 = q * 7
  m.skin(0.95, 0.2)
  if (drift) surface(m, Math.max(5, Math.round(o.pappus * 0.7)), 2, (u, v) => { const a = u * TAU + a0, h = add(mul(d, 0.3 * v * P + v * v * P * 0.06), mul(add(mul(x, Math.cos(a)), mul(z, Math.sin(a))), v * P * 0.92)); return add(e, h) }, { loop: true, thin: true, paint: (u, v) => m.flex(sway, drift ? 1 : 0.3 + v * 0.7, q).ink(lerp3(pal.thread, pal.rim, 0.2), 0.9).glow(pal.glow2, v * 0.12 * lit) })
  m.skin(0.8, 0.3)
  for (let j = 0, n = o.pappus; j < n; j++) {
    const a = j / n * TAU + q * 7, h = norm(add(mul(d, 0.3), add(mul(x, Math.cos(a)), mul(z, Math.sin(a)))))
    turned(m, e, h, k * (drift ? 0.35 : 0.32), [[1, 0], [0.6, L / k * 0.9], [0, L / k * 1.5]], { sides: 3, paint: v => m.flex(sway, drift ? 1 : 0.3 + v * 0.7, q).ink(lerp3(pal.thread, pal.rim, v * 0.3), 0.8 + 0.2 * v).glow(pal.glow2, v > 0.8 ? 0.35 * lit : 0) })
  }
}

/** A cone of spiny florets on a ruff of toothed, metallic bracts. */
function holly(ctx, m, f, R, o) {
  const { pal, rng } = ctx, lit = ctx.lit, h = R * o.cone, base = mad(f.o, f.y, R * 0.15), n = ctx.count(Math.round(o.n * 1.1))
  m.skin(0.3, 0.7, 0.5)
  surface(m, ctx.k(24, 10), ctx.k(12, 6), (u, v) => { const a = u * TAU, r = R * 0.62 * Math.sin(Math.PI * (0.06 + 0.94 * v)) ** 0.7 * (1 - 0.15 * v); return add(base, add(mul(f.y, h * v), add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r)))) }, { loop: true, paint: (u, v) => m.flex(0).ink(pal.discAt(clamp(o.ramp + 0.25 + v * 0.5)), 0.5 + 0.3 * v).glow() })
  for (let i = 0; i < n; i++) {
    const v = (i + 0.5) / n, a = i * GOLDEN, r = R * 0.62 * Math.sin(Math.PI * (0.06 + 0.94 * v)) ** 0.7 * (1 - 0.15 * v), out = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), p = add(base, add(mul(f.y, h * v), mul(out, r))), d = norm(add(mul(out, 1), mul(f.y, (v - 0.4) * 1.6)))
    turned(m, p, d, R * 0.035, [[0.9, 0], [1, 0.6], [0.5, 1.3], [0.12, 2.6], [0, 3.6]], { sides: 4, paint: w => m.ink(pal.discAt(clamp(o.ramp + 0.35 + w * 0.6)), 0.55 + 0.45 * w).glow(pal.glow2, w > 0.8 ? 0.4 * lit : 0) })
  }
  const sh = petalShape(rng, { tip: 'acute', width: rng.range(0.1, 0.16), at: 0.4, claw: 0.05, clawLen: 0.02, cup: 0.35, swirl: 0, curl: rng.range(0, 0.8), twist: rng.range(-0.3, 0.3), ruffle: 0.15, waves: 5, veins: 3, venation: 'pinnate', keel: 0.8, reflex: rng.range(0.2, 0.7), lobes: 5, lobeDepth: 0.5 })
  const ink = petalInk(ctx, m, { ramp: y => lerp3(pal.discAt(clamp(o.ramp + 0.2 + y * 0.6)), pal.rim, smooth(0.6, 1, y) * 0.5), vein: pal.rim, veinK: 0.6, gloss: 0.7, pearl: 0.5, soft: 0.4, glowAt: 'vein', glowK: 0.25 })
  for (let i = 0; i < o.bracts; i++) {
    const a = (i + 0.5) / o.bracts * TAU, fr = around(f, a, rng.range(1.35, 1.7), R * 0.2, R * 0.12), L = R * o.bractLen * rng.range(0.85, 1.1), at = petal(ctx, m, fr, L, sh, { paint: ink, phase: a / TAU, sway: 0.04, nu: 8, nv: 18, pivot: [f.o, f.y] })
    hold(m, f.o, f.y).skin(0.3, 0.7, 0.5)
    for (let j = 0; j < 9; j++) { const v = 0.25 + j * 0.085, u = j % 2, p = at(u, v), dd = norm(sub(p, at(0.5, v - 0.05))); turned(m, p, dd, L * 0.012, PROFILES.spine, { sides: 3, paint: w => m.flex(0.04 * L, v, a / TAU).ink(lerp3(pal.rim, pal.tip, w), 0.7 + 0.3 * w).glow() }) }
  }
}

/** A hollow sphere eaten into a net, a glowing core floating inside, spines at some of the knots. */
function cage(ctx, m, c, f, R, o) {
  // Struts and shell stay at least ~1.6 cells thick, or surface nets fold them inside out; at low detail they grow chunkier instead.
  const { pal, rng } = ctx, lit = ctx.lit, sc = o.cell / R, cell = R / (ctx.detail > 0.75 ? 24 : ctx.detail > 0.3 ? 16 : 10), th = Math.max(R * o.shell, cell * 0.85), w = Math.max(o.web, cell * 0.8 / R), sd = o.seed
  const lo = c.map(x => x - R * 1.15), hi = c.map(x => x + R * 1.15)
  const net = (dx, dy, dz) => { const r = Math.hypot(dx, dy, dz), k = R / Math.max(r, 1e-6), [f1, f2] = cells(dx * k * sc + sd, dy * k * sc, dz * k * sc); return (f2 - f1) * 0.5 / sc - w * R }
  implicit(m, {
    min: lo, max: hi, cell,
    near(x, y, z, Rn) {
      const d = Math.abs(Math.hypot(x - c[0], y - c[1], z - c[2]) - R); if (d > Rn + th * 2) return null
      return (X, Y, Z) => { const dx = X - c[0], dy = Y - c[1], dz = Z - c[2]; return Math.max(Math.abs(Math.hypot(dx, dy, dz) - R) - th, net(dx, dy, dz)) }
    },
    write(x, y, z) { const dy = (y - c[1]) / R, n = fbm(x / R * 3 + sd, y / R * 3, z / R * 3, 2); m.flex(0).skin(0.35, 0.6, 0.3).ink(lerp3(pal.discAt(clamp(o.ramp + 0.3 + dy * 0.3 + n * 0.3)), pal.rim, smooth(0.3, 1, dy) * 0.3), 0.6 + 0.4 * smooth(-1, 1, dy)).glow() },
  })
  const r = R * o.core
  m.skin(0.2, 0.95, 0.8)
  surface(m, ctx.k(28, 12), ctx.k(14, 7), (u, v) => { const a = u * TAU, b = v * Math.PI, e = r * (1 + 0.06 * Math.sin(a * 5 + b * 3)); return [c[0] + Math.cos(a) * Math.sin(b) * e, c[1] - Math.cos(b) * e, c[2] + Math.sin(a) * Math.sin(b) * e] }, { loop: true, paint: (u, v) => m.flex(0).ink(lerp3(pal.throat, pal.tip, v), 0.8).glow(pal.glow2, (0.5 + 0.4 * v) * lit) })
  if (o.spikes) sphere(ctx.count(60), -0.85, (i, d) => { const p = mad(c, d, R + th * 0.5); turned(m, p, d, R * 0.03, PROFILES.spine, { sides: 4, paint: v => m.ink(lerp3(pal.rim, pal.tip, v), 0.7 + 0.3 * v).glow(pal.glow, v > 0.8 ? 0.5 * lit : 0) }) })
  // Threads that hang the core from the cage, each tied to a strut of the net rather than ending in a hole.
  for (let i = 0; i < 5; i++) {
    let d = norm(add(rng.dir(), [0, 0.6, 0]))
    for (let j = 0, best = net(...mul(d, R)), d0 = d, x = perp(d0), z = cross(d0, x); j < 40 && best > -w * R * 0.3; j++) { const a = j * GOLDEN, q = 0.04 * Math.sqrt(j + 1), e = norm(add(d0, add(mul(x, Math.cos(a) * q), mul(z, Math.sin(a) * q)))), v = net(...mul(e, R)); if (v < best) { best = v; d = e } }
    tube(m, [mad(c, d, r * 0.9), mad(c, d, (r + R) * 0.5), mad(c, d, R)], { sides: 3, radius: () => R * 0.008, cap: 'none', paint: t => m.ink(pal.thread, 0.8).glow(pal.glow2, 0.2 * lit) })
  }
}

ORGANS.sporeglobe = (ctx, m, f, R) => globeHead(ctx, m, f, R * 0.8, ctx.once('sporeglobe', rng => globeOptions(rng, ctx, ctx.family.globe)))
