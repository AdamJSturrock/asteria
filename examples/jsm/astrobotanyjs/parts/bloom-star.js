// Starblooms: radial flowers. Layers of petals, coronas of banded threads, and a strange organ in the middle.
import { add, clamp, mad, mix, mul, smooth, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { tune } from '../core/color.js'
import { ORGANS } from './organs.js'
import { around, filament, florets, hold, jewels, lerp3, petal, petalInk, petalShape, receptacle, shade, streamer } from './bloom.js'

const KINDS = { rays: { n: [16, 44], layers: [1, 3] }, cups: { n: [3, 7], layers: [1, 3] }, stars: { n: [5, 10], layers: [1, 2] }, swirl: { n: [5, 9], layers: [1, 2] } }

/** Everything one plant's flowers share. g.petals and g.layers (0..1) pick within the kind's range. */
export function starOptions(rng, ctx, pin = {}) {
  const g = ctx.g, pal = ctx.pal, kind = pin.kind ?? rng.weighted({ rays: 3, cups: 2, stars: 3, swirl: 2 }), K = KINDS[kind]
  const n = Math.round(mix(K.n[0], K.n[1], g.petals ?? rng.next())), layers = Math.round(mix(K.layers[0], K.layers[1], g.layers ?? rng.next()))
  const shape = kind === 'rays' ? petalShape(rng, { width: rng.range(0.06, 0.12), at: rng.range(0.55, 0.8), tip: rng.pick(['notch', 'teeth', 'round', 'notch']), notch: rng.range(0.05, 0.12), teeth: 3, cup: rng.range(0.1, 0.5), reflex: rng.range(-0.15, 0.45), curl: rng.chance(0.25) ? rng.range(-0.8, 1.4) : 0, swirl: rng.range(-0.1, 0.1), twist: rng.chance(0.3) ? rng.range(-0.6, 0.6) : 0, ruffle: 0, veins: 2, keel: rng.range(0.3, 1), clawLen: 0.02, claw: 0.04 })
    : kind === 'cups' ? petalShape(rng, { width: rng.range(0.32, 0.48), at: rng.range(0.55, 0.72), tip: rng.pick(['round', 'round', 'notch', 'square', 'point']), cup: rng.range(0.45, 1), reflex: rng.range(-0.3, 0.15), curl: rng.chance(0.3) ? rng.range(0.4, 1.2) : 0, swirl: rng.range(-0.15, 0.15), twist: 0, ruffle: rng.chance(0.5) ? rng.range(0.05, 0.22) : 0, veins: rng.int(4, 7), keel: rng.range(0, 0.4), clawLen: rng.range(0.02, 0.1), claw: rng.range(0.06, 0.12) })
    : kind === 'stars' ? petalShape(rng, { width: rng.range(0.13, 0.24), at: rng.range(0.35, 0.55), tip: rng.pick(['point', 'acute', 'acute', 'round']), cup: rng.range(0.1, 0.5), reflex: rng.range(0.2, 1), curl: rng.chance(0.4) ? rng.range(0.5, 2) : 0, swirl: rng.range(-0.12, 0.12), twist: rng.chance(0.3) ? rng.range(-0.6, 0.6) : 0, ruffle: rng.chance(0.4) ? rng.range(0.1, 0.3) : 0, veins: rng.int(3, 5), keel: rng.range(0.4, 1), clawLen: rng.chance(0.4) ? rng.range(0.1, 0.22) : 0.01 })
    : petalShape(rng, { width: rng.range(0.3, 0.45), at: rng.range(0.6, 0.8), tip: rng.pick(['round', 'square', 'notch', 'teeth']), cup: rng.range(0, 0.3), reflex: rng.range(-0.1, 0.4), swirl: rng.range(0.4, 0.7) * rng.sign(), twist: rng.range(0.3, 0.9), curl: 0, ruffle: rng.chance(0.4) ? rng.range(0.05, 0.2) : 0, veins: rng.int(4, 6), clawLen: rng.range(0.05, 0.2), claw: rng.range(0.03, 0.07) })
  const centre = pin.centre ?? rng.weighted(kind === 'rays' ? { disc: 6, orb: 1, pagoda: 1 } : kind === 'cups' ? { stamens: 3, orb: 2, disc: 1, pagoda: 1 } : kind === 'stars' ? { stamens: 3, column: 3, pagoda: 1 } : { orb: 2, stamens: 2, column: 1, disc: 1 })
  const corona = pin.corona ?? rng.weighted(centre === 'column' ? { threads: 2, double: 3, streamers: 2 } : kind === 'stars' ? { threads: 2, double: 1, trumpet: 1, streamers: 3, none: 1 } : kind === 'rays' ? { none: 3, threads: 1, streamers: 2 } : kind === 'cups' ? { none: 2, trumpet: 2, streamers: 2 } : { none: 1, trumpet: 2, streamers: 2 })
  const marks = [pal.throat, pal.tip, tune(pal.disc, -0.3, 1.4), pal.rim, pal.glow2]
  return {
    kind, n, layers, shape, centre, corona, len: rng.range(0.85, 1), hub: rng.range(0.08, 0.14),
    tilt: kind === 'cups' ? rng.range(0.4, 0.9) : kind === 'swirl' ? rng.range(1.1, 1.45) : rng.range(1.15, 1.6), tighten: kind === 'cups' ? rng.range(0.15, 0.3) : kind === 'rays' ? rng.range(0.02, 0.1) : rng.range(0.05, 0.25),
    sepals: kind === 'cups' && rng.chance(0.5) ? 0 : rng.int(3, 8), sepalLen: rng.range(0.35, 0.75), sepalTilt: rng.range(1.7, 2.4),
    sepalShape: petalShape(rng, { tip: rng.pick(['point', 'acute']), width: rng.range(0.08, 0.18), at: 0.3, cup: rng.range(0.2, 0.6), reflex: rng.range(0, 0.6), curl: rng.chance(0.4) ? rng.range(0.5, 1.5) : 0, ruffle: 0, swirl: 0, twist: 0, venation: 'pinnate', veins: 4, keel: 0.6, clawLen: 0.01 }),
    look: { pattern: rng.weighted({ plain: 2, guides: 3, eye: 2, tipped: 2, picotee: 1, spots: kind === 'stars' ? 3 : 1, stripe: 1 }), mark: rng.pick(marks), glowAt: rng.weighted({ vein: 2, edge: 1, base: 2, mark: 1, none: 1 }), glowK: rng.range(0.25, 0.6), veinK: rng.range(0.45, 0.85), gloss: rng.range(0.2, 0.5), pearl: rng.chance(0.25) ? rng.range(0.2, 0.6) : 0, spotScale: rng.range(18, 40) / ctx.height, seed: rng.range(0, 99) },
    span: rng.range(0.75, 1), ramp0: rng.range(0, 0.15), innerShift: rng.range(-0.3, 0.1),
    coronaN: rng.int(40, 110), streamLen: rng.range(1.2, 2.2), coronaLen: rng.range(0.32, 0.6), coronaTilt: rng.range(1.15, 1.55), coronaWave: rng.range(0.2, 0.8), coronaCurl: rng.range(-1.2, 1.2), bands: rng.int(2, 4),
    trumpet: { h: rng.range(0.18, 0.45), r: rng.range(0.22, 0.4), waves: rng.int(6, 14), ruffle: rng.range(0.03, 0.09), flare: rng.range(0.3, 1.2) },
    stamens: rng.int(5, 9), stamenLen: rng.range(0.45, 0.85), stamenDroop: rng.range(0, 0.5),
    jewels: rng.chance(0.35) ? rng.range(18, 34) : 0, disc: rng.range(0.2, 0.32), dome: rng.range(0.2, 0.6), orb: rng.range(0.16, 0.26), orbRibs: rng.int(5, 12), pagoda: rng.range(0.45, 0.8),
  }
}

/** Draw one starbloom of radius R on frame f. depth > 0 for the flowers that grow out of a flower. The whole head, and any
 *  flower rising out of it, is one piece pivoting on its stalk, so petals, threads and the organ in the middle beat together. */
export function starHead(ctx, m, f, R, o, depth = 0, pivot = [f.o, f.y]) {
  const { pal, rng } = ctx, L = R * o.len, r0 = R * o.hub, lit = ctx.lit, res = ctx.headRes ?? 1
  receptacle(ctx, m, f, r0, v => lerp3(pal.stemAt(0.85), pal.discAt(0.08), smooth(0.3, 1, v)), undefined, pivot)
  if (o.sepals && depth === 0) {
    const ink = (s, y, v) => m.ink(lerp3(shade(pal.leafAt(0.25 + y * 0.6), 0.75 + 0.25 * y), tune(pal.top, 0.1), v * 0.4), 0.6 + 0.4 * y).skin(0.5, 0.4, 0).glow()
    for (let i = 0; i < o.sepals; i++) { const a = (i + 0.5) / o.sepals * TAU + rng.range(-0.1, 0.1); petal(ctx, m, around(f, a, o.sepalTilt + rng.range(-0.15, 0.15), r0 * 0.75, r0 * 0.1), L * o.sepalLen * rng.range(0.85, 1.1), o.sepalShape, { paint: ink, phase: a / TAU, sway: 0.06, nu: 6, nv: 10, pivot }) }
  }
  const nu = Math.round(clamp(4 + o.shape.width * 26, 5, 13) * res), nv = Math.round((o.kind === 'rays' ? 11 : 15) * res)
  for (let j = 0; j < o.layers; j++) {
    const n = o.kind === 'rays' ? Math.round(o.n / o.layers * (1 + j * 0.15)) : o.n, k = 1 - j * (o.kind === 'rays' ? 0.12 : 0.17), tilt = Math.max(0.12, o.tilt - j * o.tighten), off = (j % 2) * 0.5 + j * 0.13
    const inner = o.layers > 1 ? j / (o.layers - 1) : 0, sh = j ? { ...o.shape, width: o.shape.width * (1 - j * 0.06), cup: o.shape.cup + j * 0.15, reflex: o.shape.reflex * (1 - j * 0.3) } : o.shape
    const ink = petalInk(ctx, m, { ...o.look, ramp: y => pal.discAt(clamp(o.ramp0 + y * o.span + inner * o.innerShift * (1 - y))), vein: tune(pal.disc, -0.22, 1.3) })
    for (let i = 0; i < n; i++) {
      const a = (i + off) / n * TAU + rng.range(-0.04, 0.04) * (o.kind === 'rays' ? 2 : 1)
      const size = L * k * rng.range(0.93, 1.05), at = petal(ctx, m, around(f, a, tilt + rng.range(-0.06, 0.06), r0 * (0.85 - j * 0.12), r0 * (0.45 + j * 0.14), o.kind === 'swirl' ? 0.25 * Math.sign(o.shape.swirl) : 0), size, sh, { paint: ink, phase: a / TAU + j * 0.3, sway: 0.1, nu, nv, pivot })
      if (o.jewels && j === 0) jewels(ctx, m, at, Math.round(o.jewels * (0.5 + sh.width * 2.5)), size * 0.012, { ink: w => lerp3(pal.rim, pal.tip, w), phase: a / TAU + j * 0.3, sway: 0.1, L: size, pivot })
    }
  }
  if (depth === 0) corona(ctx, m, f, R, r0, o, pivot)
  centre(ctx, m, f, R, r0, o, depth, pivot)
  m.at()
}

/** Rings of banded threads, a short inner palisade, or a ruffled trumpet. */
function corona(ctx, m, f, R, r0, o, pivot) {
  const { pal, rng } = ctx, lit = ctx.lit
  if (o.corona === 'streamers') {
    // Long threads that leave along the petals, rise, lean with the air and hook at the end.
    const n = ctx.count(Math.round(o.coronaN * 0.2))
    for (let i = 0; i < n; i++) {
      const a = (i + rng.range(-0.3, 0.3)) / n * TAU, q = around(f, a, o.coronaTilt * rng.range(0.75, 1.05), r0 * 1.05, r0 * 0.7)
      streamer(ctx, m, q.o, q.y, R * o.streamLen * rng.range(0.6, 1.15), { w: R * 0.022, rise: 0.6, lean: 0.55, hook: rng.range(0.2, 0.9), ink: t => lerp3(pal.throat, pal.thread, smooth(0, 0.45, t)), head: rng.chance(0.3) ? 'bead' : null, headInk: () => pal.tip, glow: 0.7, phase: a / TAU, sway: 0.35, pivot })
    }
  } else if (o.corona === 'threads' || o.corona === 'double') {
    const n = ctx.count(o.coronaN), b = o.bands, cols = [pal.throat, pal.thread, pal.disc, pal.tip], band = t => { const x = t * b, i = Math.min(b - 1, x | 0), u = x - i; return lerp3(cols[i % 4], cols[(i + 1) % 4], smooth(0.75, 1, u)) }
    m.skin(0.6, 0.45)
    for (let i = 0; i < n; i++) {
      const a = (i + rng.range(-0.3, 0.3)) / n * TAU, q = around(f, a, o.coronaTilt + rng.range(-0.1, 0.1), r0 * 1.05, r0 * 0.7)
      filament(ctx, m, q.o, q.y, R * o.coronaLen * rng.range(0.85, 1.12), { r: R * 0.0075, taper: 0.6, wave: o.coronaWave, curl: o.coronaCurl * rng.range(0.5, 1.2), axis: q.x, steps: 9, ink: band, glow: 0.4, phase: a / TAU, sway: 0.18, sides: 4, pivot })
    }
    if (o.corona === 'double') for (let i = 0, k = ctx.count(Math.round(o.coronaN * 0.5)); i < k; i++) {
      const a = (i + 0.5) / k * TAU, q = around(f, a, 0.35 + rng.range(-0.1, 0.1), r0 * 0.75, r0 * 0.9)
      filament(ctx, m, q.o, q.y, R * 0.13 * rng.range(0.8, 1.2), { r: R * 0.009, taper: 0.3, steps: 4, head: 'ball', headSize: 1.6, ink: t => lerp3(pal.throat, pal.rim, t), headInk: () => pal.tip, headGlow: 0.5, phase: a / TAU, sway: 0.05, sides: 4, pivot })
    }
  } else if (o.corona === 'trumpet') {
    const T = o.trumpet, h = R * T.h, rr = R * T.r, ph = rng.range(0, TAU)
    hold(m, ...pivot).skin(0.75, 0.4, 0.1)
    surface(m, ctx.k(Math.max(36, T.waves * 6), 16), ctx.k(9, 5), (u, v) => {
      const a = u * TAU, rad = mix(r0 * 0.7, rr, v ** (1 + T.flare)) * (1 + T.ruffle * 2.5 * v ** 3 * Math.sin(a * T.waves + ph)), hh = h * v + T.ruffle * R * 1.6 * v ** 4 * Math.cos(a * T.waves + ph)
      return add(f.o, add(mul(f.y, r0 * 0.4 + hh), add(mul(f.x, Math.cos(a) * rad), mul(f.z, Math.sin(a) * rad))))
    }, { loop: true, thin: true, paint: (u, v) => { const a = u * TAU, rib = Math.abs(Math.cos(a * T.waves)); m.flex(0.06 * R, v, 0).ink(shade(lerp3(pal.throat, pal.rim, smooth(0.2, 1, v)), 0.8 + 0.2 * rib), 0.45 + 0.55 * v).glow(pal.glow, (1 - v) ** 2 * 0.6 * lit) } })
  }
}

/** The organ in the middle. */
function centre(ctx, m, f, R, r0, o, depth, pivot) {
  const { pal, rng } = ctx, lit = ctx.lit, top = (h) => add(f.o, mul(f.y, h))
  const kind = depth > 1 && o.centre === 'pagoda' ? 'orb' : o.centre
  if (kind === 'disc') {
    florets(ctx, m, { ...f, o: top(r0 * 0.8) }, R * o.disc, { n: Math.round(260 * o.disc / 0.3), dome: o.dome, inner: q => lerp3(pal.throat, pal.tip, q * 0.3), outer: q => lerp3(pal.tip, pal.glow2, q * 0.5), glow: 0.35, pivot })
  } else if (kind === 'stamens') {
    for (let i = 0; i < o.stamens; i++) {
      const a = (i + 0.5) / o.stamens * TAU + rng.range(-0.15, 0.15), q = around(f, a, rng.range(0.35, 0.7), r0 * 0.3, r0 * 0.7)
      filament(ctx, m, q.o, q.y, R * o.stamenLen * rng.range(0.85, 1.1), { r: R * 0.012, taper: 0.45, droop: o.stamenDroop, curl: -0.25, axis: q.x, steps: 10, head: 'anther', headSize: 2.6, ink: t => lerp3(pal.throat, pal.thread, t), headInk: v => lerp3(pal.tip, pal.glow2, v * 0.6), headGlow: 0.6, phase: a / TAU, sway: 0.12, pivot })
    }
    const p = filament(ctx, m, top(r0 * 0.6), f.y, R * o.stamenLen * 1.08, { r: R * 0.016, taper: 0.4, droop: o.stamenDroop * 0.4, steps: 10, ink: t => lerp3(pal.throat, pal.disc, t), phase: 0.5, sway: 0.08, pivot })
    for (let k = 0; k < 3; k++) { const a = k / 3 * TAU, q = around({ ...f, o: p.end, y: p.dir }, a, 1.1, 0, 0); filament(ctx, m, q.o, q.y, R * 0.07, { r: R * 0.012, taper: 0.2, steps: 3, head: 'ball', headSize: 1.5, curl: 0.8, axis: q.x, ink: () => pal.rim, headInk: () => pal.glow2, headGlow: 0.9, phase: 0.5, sway: 0.08, pivot }) }
  } else if (kind === 'column') {
    const h = R * 0.42, c = top(h)
    tube(hold(m, ...pivot), [top(0), top(h * 0.5), c], { sides: ctx.sides(10), radius: t => R * mix(0.05, 0.035, t) * (1 + 0.3 * Math.exp(-t * 6)), cap: 'none', paint: t => m.flex(0).skin(0.5, 0.5).ink(lerp3(pal.throat, pal.disc, t), 0.6 + 0.4 * t).glow(pal.glow, t * 0.3 * lit) })
    turned(m, mad(c, f.y, -R * 0.02), f.y, R * 0.075, PROFILES.ball, { sides: ctx.sides(12), section: t => 1 + 0.08 * Math.cos(t * 3), paint: v => m.ink(lerp3(pal.disc, pal.rim, v), 0.7 + 0.3 * v).skin(0.4, 0.7).glow() })
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, q = around({ ...f, o: mad(c, f.y, -R * 0.03) }, a, 1.25, R * 0.04, 0); filament(ctx, m, q.o, q.y, R * 0.24, { r: R * 0.012, taper: 0.3, droop: 0.6, steps: 7, head: 'anther', headSize: 2.8, ink: t => lerp3(pal.disc, pal.rim, t), headInk: v => lerp3(pal.tip, pal.glow2, v), headGlow: 0.5, phase: a / TAU, sway: 0.06, pivot }) }
    for (let i = 0; i < 3; i++) { const a = (i + 0.5) / 3 * TAU, q = around({ ...f, o: mad(c, f.y, R * 0.1) }, a, 0.75, R * 0.02, 0); filament(ctx, m, q.o, q.y, R * 0.2, { r: R * 0.01, taper: 0.1, curl: 0.5, axis: q.x, steps: 7, head: 'club', headSize: 1.4, ink: t => lerp3(pal.rim, pal.throat, t), headInk: () => pal.throat, headGlow: 0.3, phase: a / TAU, sway: 0.06, pivot }) }
  } else if (kind === 'orb') {
    const r = R * o.orb, k = o.orbRibs, tw = rng.range(1, 3), c = top(r0 * 0.4 + r * 0.75)
    hold(m, ...pivot).skin(0.15, 0.95, 0.9).flex(0)
    surface(m, ctx.k(36, 14), ctx.k(16, 8), (u, v) => { const a = u * TAU, b = v * Math.PI, e = r * (1 + 0.07 * Math.sin(a * k + tw * Math.cos(b) * 2) * Math.sin(b)); return add(c, add(mul(f.y, -Math.cos(b) * e * 0.92), add(mul(f.x, Math.cos(a) * Math.sin(b) * e), mul(f.z, Math.sin(a) * Math.sin(b) * e)))) }, { loop: true, paint: (u, v) => m.ink(lerp3(pal.throat, pal.tip, v), 0.6 + 0.4 * v).glow(pal.glow2, (0.3 + 0.5 * v * v) * lit) })
    for (let i = 0, n = 14; i < n; i++) { const a = (i + 0.5) / n * TAU, q = around(f, a, 0.55, r * 0.95, r0 * 0.5); filament(ctx, m, q.o, q.y, R * 0.18, { r: R * 0.008, taper: 0.3, steps: 5, curl: -0.4, axis: q.x, head: 'ball', headSize: 1.8, ink: t => lerp3(pal.disc, pal.thread, t), headInk: () => pal.tip, headGlow: 0.5, phase: a / TAU, sway: 0.08, pivot }) }
  } else if (kind === 'pagoda') {
    // The middle of the flower rises on a column and flowers again, smaller each time.
    const h = R * o.pagoda, pts = [top(0), top(h * 0.4), mad(top(h), f.x, R * 0.04 * depth)]
    tube(hold(m, ...pivot), pts, { sides: ctx.sides(9), radius: t => R * mix(0.06, 0.035, t), cap: 'none', paint: t => m.flex(0).skin(0.45, 0.5).ink(lerp3(pal.discAt(0.1), pal.stemAt(0.9), t), 0.6 + 0.4 * t).glow(pal.glow, t * 0.25 * lit) })
    starHead(ctx, m, { ...f, o: pts[2] }, R * 0.55, { ...o, layers: 1, n: o.kind === 'rays' ? Math.round(o.n * 0.6) : o.n, corona: 'none', tilt: o.tilt * 0.9 }, depth + 1, pivot)
  }
}

/** A closed bud: petals folded over each other, sepals clasping. */
export function starBud(ctx, m, f, R, o, open = 0) {
  const { pal, rng } = ctx, r0 = R * o.hub, L = R * mix(0.55, 0.8, open), pivot = [f.o, f.y]
  receptacle(ctx, m, f, r0, v => lerp3(pal.stemAt(0.85), pal.leafAt(0.4), v), undefined, pivot)
  const n = Math.min(o.n, 8), sh = { ...o.shape, width: Math.max(0.28, o.shape.width * 2.2), cup: 1.2, reflex: -0.25, curl: 0, ruffle: 0, twist: 0.4, tip: 'point' }, ink = petalInk(ctx, m, { ramp: y => lerp3(pal.backAt(0.3 + y * 0.5), pal.leafAt(0.4), (1 - y) * 0.5), vein: tune(pal.disc, -0.2), veinK: 0.3 })
  for (let i = 0; i < n; i++) petal(ctx, m, around(f, i / n * TAU, mix(0.12, 0.6, open), r0 * 0.6, r0 * 0.3), L * rng.range(0.9, 1.05), sh, { paint: ink, phase: i / n, sway: 0.05, nu: 7, nv: 9, pivot })
  if (o.sepals) { const ink2 = (s, y, v) => m.ink(lerp3(pal.leafAt(0.3 + y * 0.5), tune(pal.top, 0.1), v * 0.4), 0.6 + 0.4 * y).skin(0.5, 0.4, 0).glow(); for (let i = 0; i < o.sepals; i++) petal(ctx, m, around(f, (i + 0.5) / o.sepals * TAU, 0.35, r0 * 0.7, 0), L * 0.6, { ...o.sepalShape, reflex: 0.1, curl: 0.4 }, { paint: ink2, phase: i / 7, sway: 0.04, nu: 5, nv: 8, pivot }) }
}

ORGANS.starbloom = (ctx, m, f, R) => starHead(ctx, m, f, R, ctx.once('starbloom', rng => starOptions(rng, ctx, ctx.family.star)))
