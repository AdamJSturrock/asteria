// Murmurs: fields of listening organs, horns, ears and dishes, all turned one way, sized in a harmonic series like pipes.
import { add, clamp, cross, dot, frame, GOLDEN, len, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { fbm, noise } from '../core/noise.js'
import { ramp, tune } from '../core/color.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { limbTube, STEMS } from './stems.js'
import { ORGANS } from './organs.js'
import { hold, holder, lathe, out, res, shade, UP } from './rot.js'

export const murmurColours = ctx => ctx.once('murmur-colours', rng => {
  const p = ctx.pal
  return {
    skin: ramp([tune(p.stem, -0.05, 1), p.top, tune(p.disc, -0.05, 1.1)]),
    inner: ramp([tune(p.throat, -0.15, 1.1), tune(p.disc, -0.02, 1.15), tune(p.rim, 0.02, 1.1)]),
    membrane: ramp([tune(p.rim, -0.1, 1), p.thread]),
    stalk: ramp([p.base, p.stem, tune(p.top, -0.02, 1)]),
  }
})
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

/** A drum skin across an opening: rim radius r at local height y, sagging back by sag; radial and ring veins, faintly lit. Frame: +y towards the sound. */
function membrane(ctx, m, r, y, sag, rib = 0, nRib = 0) {
  const { pal } = ctx, C = murmurColours(ctx), rows = [], n = 5
  for (let i = 0; i <= n; i++) { const t = i / n; rows.push({ r: r * (1 - t), y: y - sag * (1 - (1 - t) ** 2), t }) }
  m.skin(0.85, 0.5)
  lathe(m, ctx.k(32, 10), rows, { thin: true, warp: (a, q) => [q.r * (1 + rib * Math.abs(Math.sin(a * nRib / 2)) * (1 - q.t)), q.y], paint: (a, q) => { const vein = Math.max(Math.abs(Math.sin(a * 9)) ** 30, Math.abs(Math.sin(q.t * 14)) ** 24); m.flex(r * 0.04, Math.sin(q.t * Math.PI), 0.5).ink(shade(C.membrane(0.3 + 0.6 * q.t), 0.8 + 0.3 * vein), 0.8).glow(pal.glow, (0.1 + vein * 0.55) * ctx.lit) } })
  m.flex(0)
}

/** Fine hairs on the inside of a throat, leaning towards the sound. */
function hairs(ctx, m, at, n, k) {
  const { rng, pal } = ctx, C = murmurColours(ctx)
  for (let i = 0; i < n; i++) { const q = at(rng.next(), rng.range(0, TAU)); turned(m, q.p, norm(add(q.n, mul(q.fwd, 0.8))), k * rng.range(0.7, 1.3), [[1, 0], [0.6, 4], [0, 9]], { sides: 3, paint: v => m.flex(k * 3, v, i * 0.07).ink(C.membrane(0.4 + 0.6 * v), 0.5 + 0.5 * v).glow(pal.glow2, v ** 3 * 0.5 * ctx.lit) }) }
  m.flex(0)
}

// ---------------------------------------------------------------- horn

/** A horn: neck rising from the frame origin along +y, bending over to face +x, flaring to a pleated bell with a membrane in its throat. Units of the bell radius.
 *  Held round the stalk it rises from (rs, local), it beats from there out, membrane and all. */
export function horn(ctx, m, f, R, o, rs = 0) {
  const { rng, pal } = ctx, C = murmurColours(ctx), lit = ctx.lit, L = o.hornLength, bend = o.bend, n = res(ctx, R, 22, 9), wall = 0.05, ph = rng.range(0, TAU)
  const axis = []; let p = [0, 0, 0]
  for (let i = 0; i <= n; i++) { const t = i / n, th = bend * smooth(0.05, 0.75, t); axis.push(p); p = add(p, mul([Math.sin(th + bend / n * 0.5), Math.cos(th + bend / n * 0.5), 0], L / n)) }
  const fs = frames(axis), r = s => o.neck + (1 - o.neck) * s ** o.flare, rows = []
  for (let i = 0; i <= n; i++) rows.push({ z: 0, i, s: i / n })
  for (let k = 1; k < 4; k++) rows.push({ z: 1, i: n, s: 1, k: k / 4 })
  for (let i = n; i >= 2; i--) rows.push({ z: 2, i, s: i / n })
  const rad = (a, s) => 1 + o.pleat * Math.abs(Math.sin(a * o.pleats / 2)) * s ** 2 + o.ruffle * smooth(0.8, 1, s) * Math.sin(a * o.waves + ph)
  const held = holder({ rs })
  m.at(f, R).flex(0)
  surface(m, res(ctx, R, 48, 14), rows.length - 1, (u, v) => {
    const q = rows[Math.round(v * (rows.length - 1))], a = u * TAU, F = fs[q.i], rr = r(q.s) * rad(a, q.s), d = add(mul(F.x, Math.cos(a)), mul(F.z, Math.sin(a)))
    if (q.z === 1) { const b = q.k * Math.PI, w = wall * 1.4; return add(mad(F.o, d, rr * (1 + wall) - w * (1 - Math.cos(b)) * 0.5 + w * Math.sin(b) * 0.4), mul(F.y, w * Math.sin(b))) }
    return mad(F.o, d, rr * (q.z === 0 ? 1 + wall : 1 - wall))
  }, {
    loop: true, paint: (u, v, P) => {
      hold(m, held, P)
      const q = rows[Math.round(v * (rows.length - 1))], a = u * TAU, pleat = Math.abs(Math.sin(a * o.pleats / 2))
      if (q.z === 2) m.ink(shade(C.inner(0.1 + 0.85 * q.s ** 1.5), 0.7 + 0.3 * pleat), 0.35 + 0.65 * q.s).skin(0.6, 0.6).glow(pal.glow, (1 - q.s) ** 3 * 0.8 * lit)
      else { const band = 0.5 + 0.5 * Math.sin(q.s * o.bands * Math.PI * 2 + 0.6 * noise(Math.cos(a) * 2, q.s * 3, ph)), vein = Math.abs(Math.sin(a * o.pleats / 2 + q.s * 2)) ** 14; m.ink(ctx.mark(shade(C.skin(0.15 + 0.7 * q.s + 0.15 * band), 0.7 + 0.25 * pleat + 0.2 * vein), m.world(P), q.s), 0.6 + 0.4 * q.s).skin(0.45, 0.5).glow(q.z === 1 ? pal.glow2 : null, q.z === 1 ? 0.35 * lit : 0) }
    },
  })
  m.root([0, 0, 0], UP, true)
  const E = fs[n], beads = ctx.count(Math.round(o.beads * (ctx.load ?? 1)))
  for (let i = 0; i < beads; i++) { const a = (i + 0.5) / beads * TAU, d = add(mul(E.x, Math.cos(a)), mul(E.z, Math.sin(a))), p = mad(E.o, d, r(1) * rad(a, 1) * (1 + wall * 1.1)); turned(m, p, norm(add(d, mul(E.y, 0.6))), 0.035, PROFILES.nub, { sides: 4, paint: v => m.ink(C.membrane(0.4 + 0.6 * v), 0.6 + 0.4 * v).glow(pal.glow2, v ** 3 * 0.45 * lit) }) }
  // The membrane across the throat, and hairs between it and the bell.
  const sm = o.membrane, im = Math.round(sm * n), F = fs[im], mf = { o: F.o, x: F.x, y: F.y, z: F.z }
  const at0 = m.f, k0 = m.k
  const pivot = m.world([0, 0, 0]), up = m.worldDir([0, 1, 0])
  m.at({ o: m.world(F.o), x: m.worldDir(F.x), y: m.worldDir(F.y), z: m.worldDir(F.z) }, R).anchor(pivot, up) // the membrane beats with the horn
  membrane(ctx, m, r(sm) * (1 - wall * 1.5), 0, r(sm) * 0.25, o.pleat, o.pleats)
  m.at(at0, k0)
  hairs(ctx, m, (t, a) => { const s = mix(sm + 0.05, 0.85, t), i = Math.round(s * n), G = fs[i], d = add(mul(G.x, Math.cos(a)), mul(G.z, Math.sin(a))); return { p: mad(G.o, d, r(s) * (1 - wall)), n: mul(d, -1), fwd: G.y } }, ctx.count(Math.round(o.hairs * (ctx.load ?? 1))), 0.012)
  m.at()
}

// ---------------------------------------------------------------- ear

/** An ear: a deep asymmetric scoop facing +y, tall and rolled on one side, a ridge folded inside, a lit canal at the bottom. Sits on the frame origin. */
export function ear(ctx, m, f, R, o, pivot) {
  const { rng, pal } = ctx, C = murmurColours(ctx), lit = ctx.lit, n = res(ctx, R, 14, 7), aT = o.tallSide, wall = 0.05, rows = []
  const depth = 1.05, H = a => 0.35 + 1.1 * Math.max(0, Math.cos(a - aT)) ** 1.3 + 0.12 * Math.cos(2 * (a - aT) + 1), E = a => 1 + 0.38 * Math.cos(a - aT) ** 2 - 0.12 * Math.sin(a - aT) ** 2
  // Outer wall from the back up to the rim, the rolled rim, the inner wall down into the canal.
  for (let i = 0; i <= n; i++) { const t = i / n; rows.push({ z: 0, t, r: 0.18 + 0.82 * Math.sin(t * Math.PI / 2) ** 0.9, y: -depth * (1 - t) ** 1.6 }) }
  for (let k = 1; k < 5; k++) rows.push({ z: 1, t: 1, k: k / 5 })
  for (let i = n; i >= 0; i--) { const t = i / n; rows.push({ z: 2, t, r: 0.06 + 0.88 * Math.sin(t * Math.PI / 2) ** 0.85, y: -depth * (1 - t) ** 1.3 + wall }) }
  rows.push({ z: 3, t: 0, r: 0, y: -depth * 0.85 })
  const roll = a => 0.06 + 0.1 * Math.max(0, Math.cos(a - aT))
  m.at(f, R).flex(0)
  if (pivot) m.anchor(pivot.o, pivot.y)
  lathe(m, res(ctx, R, 56, 16), rows, {
    warp: (a, q) => {
      const h = H(a), ridge = q.z === 2 ? 0.07 * Math.exp(-(((q.t - 0.62) / 0.08) ** 2)) * Math.max(0, Math.cos(a - aT + 0.4)) : 0
      if (q.z === 1) { const b = q.k * Math.PI, w = roll(a); return [E(a) * (1 + wall) + w * Math.sin(b) * 0.9 - w * (1 - Math.cos(b)) * 0.4, (h - 1) * 0.45 + w * Math.sin(b) * 0.3] }
      return [q.r * E(a) * (1 + (q.z === 0 ? wall : -wall)), q.y * (0.6 + 0.4 * h) + (h - 1) * 0.45 * q.t ** 2 + ridge]
    },
    paint: (a, q, p) => {
      if (q.z >= 2) { const deep = 1 - q.t; m.ink(C.inner(0.15 + 0.8 * q.t), 0.3 + 0.7 * q.t).skin(0.6, 0.55).glow(pal.glow, (q.z === 3 ? 1 : deep ** 4) * 0.9 * lit) }
      else { const vein = Math.abs(Math.sin(a * 7 + q.t * 3 + Math.sin(a * 3) * 1.5)) ** 16; m.ink(ctx.mark(shade(C.skin(0.2 + 0.7 * q.t), 0.75 + 0.35 * vein), m.world(p), q.t), 0.5 + 0.5 * q.t).skin(0.5, 0.45).glow(q.z === 1 ? pal.glow2 : null, q.z === 1 ? 0.3 * lit : vein * 0.08 * lit) }
    },
  })
  m.at(f, R)
  if (pivot) m.anchor(pivot.o, pivot.y)
  membrane(ctx, m, 0.16, -depth * 0.72, 0.03)
  // Hairs root on the inner wall itself, found by the same shape as the wall, a little sunk into it.
  hairs(ctx, m, (t, a) => { const s = mix(0.15, 0.55, t), r = (0.06 + 0.88 * Math.sin(s * Math.PI / 2) ** 0.85) * E(a) * (1 - wall) + 0.01, h = H(a), ridge = 0.07 * Math.exp(-(((s - 0.62) / 0.08) ** 2)) * Math.max(0, Math.cos(a - aT + 0.4)), y = (-depth * (1 - s) ** 1.3 + wall) * (0.6 + 0.4 * h) + (h - 1) * 0.45 * s * s + ridge, d = [Math.cos(a), 0, Math.sin(a)]; return { p: [d[0] * r, y, d[2] * r], n: mul(d, -1), fwd: UP } }, ctx.count(Math.round(o.hairs * (ctx.load ?? 1))), 0.01)
  m.at()
}

// ---------------------------------------------------------------- dish

/** A shallow dish facing +y, a beaded rim, and a feed spike held at its focus by three struts, its tip lit. */
export function dish(ctx, m, f, R, o, pivot) {
  const { rng, pal } = ctx, C = murmurColours(ctx), lit = ctx.lit, n = res(ctx, R, 12, 6), d = o.dishDepth, wall = 0.035, rows = []
  for (let i = 0; i <= n; i++) { const t = i / n; rows.push({ z: 0, t, r: 0.12 + 0.88 * t, y: d * t * t - wall }) }
  for (let k = 1; k < 4; k++) { const b = k / 4 * Math.PI; rows.push({ z: 1, t: 1, r: 1 + Math.sin(b) * wall, y: d - wall * Math.cos(b) }) }
  for (let i = n; i >= 0; i--) { const t = i / n; rows.push({ z: 2, t, r: t, y: d * t * t + wall * 0.2 }) }
  m.at(f, R).flex(0)
  if (pivot) m.anchor(pivot.o, pivot.y)
  lathe(m, res(ctx, R, 56, 16), rows, {
    warp: (a, q) => [q.r * (1 + 0.025 * Math.sin(a * o.waves) * q.t ** 2), q.y + (q.z === 2 ? 0.006 * Math.sin(q.t * 40) : 0)],
    paint: (a, q, p) => {
      if (q.z === 2) { const ring = Math.abs(Math.sin(q.t * 20)) ** 12, ray = Math.abs(Math.sin(a * o.pleats / 2)) ** 20; m.ink(shade(C.inner(0.15 + 0.8 * q.t), 0.75 + 0.35 * Math.max(ring, ray)), 0.5 + 0.5 * q.t).skin(0.65, 0.6, 0.3).glow(pal.glow, Math.max(ring, ray) * 0.3 * lit * (1 - q.t * 0.5)) }
      else { const vein = Math.abs(Math.sin(a * o.pleats / 2)) ** 16; m.ink(ctx.mark(shade(C.skin(0.2 + 0.7 * q.t), 0.75 + 0.35 * vein), m.world(p), q.t), 0.55 + 0.45 * q.t).skin(0.45, 0.4).glow() }
    },
  })
  const beads = ctx.count(Math.round(o.beads * (ctx.load ?? 1)))
  for (let i = 0; i < beads; i++) { const a = (i + 0.5) / beads * TAU, p = [Math.cos(a) * (1 + wall), d + wall, Math.sin(a) * (1 + wall)]; turned(m, p, norm([Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6]), 0.03, PROFILES.bead, { sides: 5, paint: v => m.ink(C.membrane(0.5 + 0.5 * v), 0.7 + 0.3 * v).glow(pal.glow2, v ** 2 * 0.5 * lit) }) }
  // The feed: a spike from the centre to the focus, struts from the rim.
  const focus = [0, d + o.focus, 0]
  tube(m, [[0, 0, 0], [0, focus[1] * 0.5, 0], focus], { sides: 6, cap: 'none', radius: t => mix(0.05, 0.025, t), paint: t => m.flex(0.04, t, 0.2).ink(C.stalk(0.6 + 0.3 * t), 0.7).glow() })
  turned(m, focus, UP, 0.05, PROFILES.ball, { sides: 8, paint: () => m.flex(0.04, 1, 0.2).ink(C.membrane(0.9), 0.9).glow(pal.glow, 0.9 * lit) })
  for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + rng.range(-0.2, 0.2), s = [Math.cos(a) * 0.95, d * 0.92, Math.sin(a) * 0.95]; tube(m, [s, [s[0] * 0.5, focus[1] * 0.95 + 0.05, s[2] * 0.5], [focus[0], focus[1] - 0.02, focus[2]]], { sides: 4, cap: 'none', radius: () => 0.012, paint: t => m.flex(0.04, t, 0.2).ink(C.stalk(0.7), 0.7).glow() }) }
  m.flex(0).at()
}

// ---------------------------------------------------------------- registry

export const murmurOptions = (rng, g = {}) => ({
  hornLength: rng.range(1.6, 3), bend: rng.range(1.1, 1.75), neck: rng.range(0.1, 0.18), flare: rng.range(2.2, 4), pleat: rng.range(0.02, 0.07), pleats: rng.int(10, 24), ruffle: rng.chance(0.5) ? rng.range(0.02, 0.06) : 0, waves: rng.int(5, 11), membrane: rng.range(0.35, 0.6), hairs: rng.int(40, 110),
  tallSide: rng.range(1.2, 1.9), dishDepth: rng.range(0.2, 0.42), focus: rng.range(0.35, 0.6), beads: rng.int(30, 70),
  bands: rng.int(4, 9), listen: rng.range(0, TAU), lift: rng.range(-0.05, 0.35), ratio: rng.pick([0.84, 0.89, 0.94, 0.79]), second: rng.chance(0.45),
})
export const murmurOpts = ctx => ctx.once('murmur', rng => murmurOptions(rng, ctx.g))

/**
 * Roughly where a head sits and how far it reaches, as a ball { c, r } (world), from the top of its stalk p, the stalk's way y
 * and its size R: enough for a family to keep neighbouring heads from growing into each other.
 */
export const headBall = (ctx, kind, p, y, R) => {
  const o = murmurOpts(ctx), a = o.listen, e = o.lift, face = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]
  if (kind === 'horn') { const b = R * 0.42; return { c: mad(mad(p, y, b * o.hornLength * 0.55), face, b * o.hornLength * 0.35), r: b * 1.15 } }
  const b = R * 0.5, knuckle = mad(p, y, Math.max(R * 0.08, (R * 1.15 - p[1]) / Math.max(0.3, y[1])))
  return kind === 'ear' ? { c: mad(knuckle, face, b * 0.9), r: b * 1.6 } : { c: mad(knuckle, face, b * 0.3), r: b * 1.08 }
}

/** Where a funnel faces: the plant's listening bearing, lifted a little, with a small error of its own. */
export const facing = (ctx, rng) => { const o = murmurOpts(ctx), a = o.listen + rng.range(-0.18, 0.18), e = o.lift + rng.range(-0.1, 0.1); return norm([Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]) }

/** Each organ is handed the stalk's frame (+y along the stalk). It turns to the plant's bearing on a short knuckle. */
const turnTo = (ctx, m, f, R, behind) => {
  const dir = facing(ctx, ctx.rng), knuckle = mad(f.o, f.y, Math.max(R * 0.08, (R * 1.15 - f.o[1]) / Math.max(0.3, f.y[1]))), back = mad(knuckle, dir, R * (0.2 + behind))
  const C = murmurColours(ctx); m.skin(0.4, 0.4).flex(0)
  tube(m, [f.o, knuckle, mad(knuckle, dir, R * 0.24)], { sides: ctx.sides(8), cap: 'round', radius: t => R * mix(0.08, 0.11, Math.sin(t * Math.PI)), paint: t => m.ink(mixc(C.stalk(0.9), C.skin(0.2), t), 0.8).glow() })
  return frame(back, dir, f.y)
}
// Each beats about the top of its stalk, where its knuckle or neck starts.
ORGANS.horn = (ctx, m, f, R, tip) => { const o = murmurOpts(ctx), dir = facing(ctx, ctx.rng), side = norm(sub(dir, mul(f.y, dot(dir, f.y)))); horn(ctx, m, { o: f.o, y: f.y, x: len(side) > 0.1 ? side : perp(f.y), z: cross(len(side) > 0.1 ? side : perp(f.y), f.y) }, R * 0.42, o, (tip?.r ?? 0) * 1.35 / (R * 0.42)) }
ORGANS.ear = (ctx, m, f, R) => ear(ctx, m, turnTo(ctx, m, f, R * 0.5, 1.02), R * 0.5, murmurOpts(ctx), { o: f.o, y: f.y })
ORGANS.dish = (ctx, m, f, R) => dish(ctx, m, turnTo(ctx, m, f, R * 0.5, 0.04), R * 0.5, murmurOpts(ctx), { o: f.o, y: f.y })

/** Sinew stalks: tendons running their length, a gloss on them, swelling to a knuckle at the top. */
STEMS.sinew = (ctx, m, sk) => {
  const C = murmurColours(ctx), n = ctx.rng.int(5, 9), tw = ctx.rng.range(-1, 1)
  m.skin(0.35, 0.6)
  for (const l of sk.limbs) limbTube(ctx, m, l, { sides: n * 3, twist: tw, cap: 'round', section: a => 1 + 0.07 * Math.abs(Math.sin(a * n / 2)) ** 0.6, swell: t => 1 + 0.35 * smooth(0.88, 1, t) ** 2, color: (t, T, a) => shade(C.stalk(0.08 + 0.9 * T), 0.8 + 0.25 * Math.abs(Math.sin(a * n / 2))) })
}

// Forms. Tips carry cap (funnel size, metres) graded in a harmonic series, and order.

/** A chorus: stalks scattered over a patch, the largest at the back, the series running down to the smallest at the front. */
FORMS.chorus = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = clamp(Math.round(g.arms * 2), 4, 14), r = H * g.girth, ratio = mix(0.82, 0.93, rng.next()), wide = H * mix(0.4, 0.8, g.spread)
  for (let i = 0; i < n; i++) {
    const s = ratio ** i, q = Math.sqrt((i + 0.5) / n), a = i * GOLDEN + rng.range(-0.3, 0.3), h = H * mix(0.35, 1, s) * rng.range(0.85, 1.05)
    G.limb([Math.cos(a) * q * wide, 0, Math.sin(a) * q * wide], out(a, q * 0.25 + g.lean * 0.2), h, { r0: r * mix(0.5, 1, s), r1: r * mix(0.5, 1, s) * 0.7, steps: 12, wander: g.wander * 0.3, rise: 0.4, flare: g.flare })
    Object.assign(G.tips[G.tips.length - 1], { cap: H * 0.32 * s, order: i })
  }
  return G.done()
}

/** A row: a rhizome creeping in an arc, stalks rising from it, graded from one end to the other like pipes. */
FORMS.pipes = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth, n = clamp(Math.round(g.arms * 1.5), 4, 10), ratio = mix(0.82, 0.92, rng.next()), a0 = rng.range(0, TAU), R0 = H * mix(1.1, 1.7, g.spread), arc = rng.range(0.8, 1.5)
  // Neighbours stand far enough apart for their heads (g.room of each head's size across), the arc opening out to fit them.
  const cap = i => H * 0.3 * ratio ** i * (g.tipSize ?? 1) * (g.room ?? 0), at = [0]
  for (let i = 1; i < n; i++) at.push(at[i - 1] + Math.max(arc / (n - 1), (cap(i - 1) + cap(i)) * 1.08 / R0))
  for (let i = 0; i < n; i++) {
    const s = ratio ** i, a = a0 + at[i] - at[n - 1] / 2, p = [Math.cos(a) * R0 - Math.cos(a0) * R0, 0, Math.sin(a) * R0 - Math.sin(a0) * R0]
    G.limb(p, out(a, 0.08), H * mix(0.3, 1, s), { r0: r * mix(0.5, 1, s), r1: r * mix(0.5, 1, s) * 0.7, steps: 12, wander: g.wander * 0.2, rise: 0.5, flare: g.flare })
    Object.assign(G.tips[G.tips.length - 1], { cap: H * 0.3 * s, order: i })
  }
  return Object.assign(G.done(), { row: true })
}

/** A candelabra: one trunk that forks into arms, a funnel on each, every one turned the same way. */
FORMS.candelabra = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth * 1.5, n = clamp(Math.round(g.arms * 1.2), 3, 8), ratio = mix(0.85, 0.94, rng.next())
  const trunk = G.limb([0, 0, 0], out(rng.range(0, TAU), g.lean * 0.15), H * 0.42, { r0: r, r1: r * 0.75, steps: 10, wander: g.wander * 0.2, flare: g.flare, tip: false }), e = trunk.nodes[trunk.nodes.length - 1]
  for (let i = 0; i < n; i++) {
    const s = ratio ** i, a = i * GOLDEN + rng.range(-0.3, 0.3), side = [-Math.sin(a), 0, Math.cos(a)]
    G.limb(e.p, out(a, rng.range(0.5, 1)), H * mix(0.3, 0.58, s), { r0: e.r * 0.7, r1: e.r * 0.4, steps: 10, wander: g.wander * 0.3, rise: 0.9, depth: 1, from: e })
    Object.assign(G.tips[G.tips.length - 1], { cap: H * 0.26 * s, order: i })
  }
  return G.done()
}
