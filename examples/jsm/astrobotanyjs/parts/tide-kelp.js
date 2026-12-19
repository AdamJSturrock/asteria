// Kelps: a holdfast of melted, branching roots, stipes that rise and bend over in the current,
// broad translucent ruffled blades, and gas bladders that glow.
import { add, clamp, cross, dirToLocal, dist, frame, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { frames, surface, tube } from '../core/shapes.js'
import { implicit, limbField } from '../core/implicit.js'
import { fbm, noise } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { limbTube, STEMS } from './stems.js'
import { COVERS } from './covers.js'
import { ORGANS } from './organs.js'
import { DRIFT, headScale, mixc, out, pathLimb, ribbon, shade, streamPath, UP, WORLD_FLOOR } from './tide-kit.js'

export const KELP_PLANS = { giant: 3, bull: 2.2, palm: 2, digit: 1.6, chain: 1.6 }
const BLADES = { lance: 3, strap: 2, oval: 1.5, fringe: 1.2 }

/** Options drawn once per plant: the plan and the cut of its blades. */
export const kelpOptions = (rng, g = {}, plan = rng.weighted(KELP_PLANS)) => {
  const o = {
    plan, shape: rng.weighted(BLADES), ruffle: (g.ruffle ?? 0.5) * rng.range(0.4, 1.4), bullate: rng.chance(0.5) ? rng.range(0.2, 0.8) : 0, midrib: rng.chance(0.4) ? rng.range(0.4, 1) : 0, fold: rng.range(-0.15, 0.25),
    len: 0.2 * (g.coverLength ?? 1) * rng.range(0.8, 1.2), width: rng.range(0.09, 0.15), bladder: rng.range(0.06, 0.09), twist: rng.range(-0.5, 0.5), current: rng.range(0.9, 1.4), lift: rng.range(-0.45, 0.05),
    veins: rng.int(5, 11), spacing: rng.range(0.13, 0.22), unilateral: rng.chance(0.5), flat: rng.chance(0.4) ? rng.range(0.4, 0.7) : 1, glowAt: rng.pick(['bladder', 'bladder', 'margin']),
  }
  if (plan === 'bull') Object.assign(o, { shape: rng.pick(['strap', 'strap', 'lance', 'fringe']), len: rng.range(0.3, 0.5) * (g.coverLength ?? 1), width: rng.range(0.035, 0.06), lift: rng.range(-0.15, 0.1), twist: rng.range(-0.4, 0.4), fronds: rng.int(10, 24) })
  if (plan === 'palm') Object.assign(o, { shape: rng.pick(['strap', 'lance', 'lance', 'fringe']), len: rng.range(0.28, 0.42), width: rng.range(0.07, 0.13), lift: rng.range(-1, 0.3), current: rng.range(0.3, 0.8), ruffle: Math.max(o.ruffle, 0.6), fold: rng.range(0.1, 0.3) })
  if (plan === 'digit') Object.assign(o, { shape: 'strap', len: rng.range(0.5, 0.75), width: rng.range(0.04, 0.07), fingers: rng.int(5, 11), palm: rng.range(0.12, 0.22), spread: rng.range(0.9, 1.7), lift: rng.range(-0.15, 0.4) })
  if (plan === 'chain') Object.assign(o, { shape: rng.pick(['lance', 'oval', 'fringe']), len: rng.range(0.035, 0.06), width: rng.range(0.22, 0.35), spacing: rng.range(0.6, 0.9), beads: rng.range(0.006, 0.01), flat: rng.range(0.3, 0.45), unilateral: false })
  return o
}

/** Width of a blade along its length, 0 at the root. */
const outline = (shape, t) => shape === 'strap' ? smooth(0, 0.07, t) * (1 - 0.35 * t) * (1 - smooth(0.9, 1, t) * 0.7)
  : shape === 'oval' ? Math.sin(Math.PI * clamp(t) ** 0.8) ** 0.7
  : shape === 'fringe' ? smooth(0, 0.1, t) * (1 - 0.6 * t ** 1.5)
  : Math.sin(Math.PI * clamp(t) ** 0.62) ** 0.85 * (1 - 0.25 * t)

/** One blade from p along d: a ruffled, corrugated, translucent sheet that streams. phase is its rhythm. */
export function kelpBlade(ctx, m, p, d, L, W, o, { phase = 0, side, along = [0, 1], amp = L * 0.5, goal } = {}) {
  const { rng, pal } = ctx, waves = clamp(Math.round(L / W * 0.5 * (0.7 + o.ruffle * 0.4)), 3, 14), steps = ctx.k(Math.min(44, Math.max(16, waves * 3)), 8), q = rng.range(0, 9)
  const pts = streamPath(p, d, L, { steps, goal: goal ?? norm(add(mul(ctx.drift, o.current), [0, o.lift, 0])), pull: o.pull ?? 4, ease: 0.25, wob: 0.12, freq: 3 + rng.range(0, 3), q, floor: { up: UP, h: W * 0.6 } })
  const teeth = o.shape === 'fringe' ? rng.int(30, 60) : 0, tw = o.twist * rng.range(0.5, 1.5)
  // A blade is a stem rooted on its own skin: as one part it stretched on every beat, and rooted on its midrib its broad
  // ruffled edges pulled apart wherever neighbouring fronds touched while growing or breathing.
  m.skin(0.85, 0.5)
  ribbon(m, pts, {
    side: side ?? perp(d), nu: ctx.k(o.midrib ? 10 : 8, 4), twist: t => tw * t,
    width: t => W * outline(o.shape, t) * (teeth ? 1 + 0.14 * Math.abs(Math.sin(t * teeth)) : 1) + W * 0.02,
    shape: (s, t, w) => { const e = Math.abs(s); return [s * w, w * (o.ruffle * 0.55 * e ** 2.2 * Math.sin(t * waves * TAU * 0.5 + q + (s > 0 ? 0 : 1.7)) + o.fold * e + o.bullate * 0.12 * Math.sin(s * 8 + q) * Math.sin(t * waves * 2.3) * (1 - e) - o.midrib * 0.1 * Math.max(0, 1 - e * 6))] },
    paint: (t, s, P) => {
      const e = Math.abs(s), vein = Math.abs(Math.cos(s * o.veins * Math.PI * 0.5)) ** 12, cl = fbm(P[0] * 3 / W + q, P[1] * 3 / W, P[2] * 3 / W, 2)
      let c = mixc(pal.leafAt(0.2 + t * 0.55 + cl * 0.15), pal.rim, smooth(0.72, 1, e) * 0.55 + smooth(0.8, 1, t) * 0.3)
      c = shade(c, (0.82 + 0.18 * (1 - vein)) * (o.midrib ? 1 - 0.25 * Math.max(0, 1 - e * 8) : 1))
      m.root(P, UP, false).flex(amp, mix(along[0], along[1], t), phase).ink(c, 0.6 + 0.4 * smooth(0, 0.3, t)).glow(pal.glow, o.glowAt === 'margin' ? smooth(0.86, 1, e) * 0.5 * ctx.lit : 0)
    },
  })
  return pts
}

/** A gas bladder: a pear of glassy tissue with fine ribs, lit from inside. Grows along d from p; returns its far end. */
export function bladder(ctx, m, p, d, L, R, { glow = 0.8 } = {}) {
  const { pal } = ctx, f = frame(p, d), k = Math.round(ctx.k(8, 5))
  // A stem too, rooted on its own skin so it never pulls apart from blade, stalk or neighbouring fronds.
  m.skin(0.8, 0.9, 0.25).flex(0)
  surface(m, ctx.sides(10), ctx.k(9, 5), (u, v) => {
    const a = u * TAU, r = R * (Math.sin(Math.PI * v ** 0.75) ** 0.9 * (1 + 0.04 * Math.cos(a * k)) + 0.06 * (1 - v)), h = L * v
    return add(add(f.o, mul(f.y, h)), add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r)))
  }, { loop: true, paint: (u, v, pt) => m.root(pt, UP, false).ink(mixc(pal.top, mixc(pal.disc, pal.tip, 0.35), Math.sin(Math.PI * v) * 0.8), 0.8 + 0.2 * v).glow(pal.glow, (0.35 + 0.65 * Math.sin(Math.PI * v) ** 2) * glow * ctx.lit) })
  return mad(p, f.y, L)
}

/** Haptera: roots that fork and grip the floor, melted into one knot under the stipes. */
export function holdfast(ctx, m, feet, Rh) {
  const rng = ctx.rng, G = new Grower(rng), hr = Rh * rng.range(0.08, 0.11), n = rng.int(12, 20), top = Rh * rng.range(0.45, 0.8)
  for (const f of feet) G.limb([f[0], 0, f[2]], UP, top * 1.1, { r0: hr * 2.6, r1: hr * 1.8, steps: 4, tip: false })
  const fork = (p, d, L, r, level) => {
    const l = G.limb(p, d, L, { r0: r, r1: r * 0.72, steps: 4, wander: 0.4, rise: -1.4, depth: level + 1, tip: false })
    if (level < 2 && l.nodes[l.nodes.length - 1].p[1] > r * 0.5) { const e = l.nodes[l.nodes.length - 1], k = rng.chance(0.4) ? 3 : 2; for (let i = 0; i < k; i++) { const a = rng.range(0, TAU), x = perp(l.dir), s = add(mul(x, Math.cos(a)), mul(cross(l.dir, x), Math.sin(a))); fork(e.p, norm(add(add(l.dir, mul(s, 0.7)), [0, -0.4, 0])), L * rng.range(0.55, 0.8), r * 0.72, level + 1) } }
  }
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rng.range(-0.25, 0.25), f = feet[i % feet.length], h = top * rng.range(0.3, 1)
    fork([f[0] + Math.cos(a) * hr, h, f[2] + Math.sin(a) * hr], out(a, rng.range(1.5, 2.1)), Rh * rng.range(0.35, 0.6), hr * rng.range(0.8, 1.15), 0)
  }
  const sk = G.done(), field = limbField(sk, { blend: 0.8 }), o = rng.range(0, 50), pal = ctx.pal
  implicit(m.at(), {
    min: field.min, max: field.max, cell: hr / (ctx.detail > 0.75 ? 2.2 : ctx.detail > 0.4 ? 1.6 : 1.1), near: field.near,
    write(x, y, z) { const w = field.where(x, y, z), p = [x, y, z], k = 0.8 + 0.25 * fbm(x / hr + o, y / hr, z / hr, 2); m.skin(0.25, 0.55).root(w.axis, UP, false).bind(0, 0).flex(0).glow().ink(ctx.mark(shade(pal.stemAt(0.05 + 0.25 * smooth(0, top * 1.2, y)), k), p, 0.05), ctx.ground(p) * (0.75 + 0.25 * smooth(0, top, y))) },
  })
  return top
}

/** Slender, glossy, slightly flattened stalks with faint growth rings. */
STEMS.stipe = (ctx, m, sk) => {
  const flat = ctx.once('kelp', rng => kelpOptions(rng, ctx.g)).flat ?? 1, rings = ctx.rng.range(60, 140), pal = ctx.pal, dense = Math.max(2, Math.round(2.5 * ctx.fine)) / ctx.fine
  m.skin(0.4, 0.75)
  for (const l of sk.limbs) limbTube(ctx, m, l, { sides: l.depth ? 7 : 10, dense, flat: l.nodes[0].r > ctx.height * 0.012 ? 1 : flat, twist: 3, swell: (t, T) => 1 + 0.03 * Math.sin(T * rings), color: (t, T, a) => shade(pal.stemAt(T), 0.85 + 0.15 * Math.cos(a)) })
}

/** Blades along the stems on short petioles, each with a glowing bladder at its foot. On a chain-kelp: strings of bladders and little blades. */
COVERS.fronds = (ctx, m, sk) => {
  const o = ctx.once('kelp', rng => kelpOptions(rng, ctx.g)), { rng } = ctx, H = ctx.height, dens = ctx.g.coverDensity ?? 1
  if (o.plan === 'bull' || o.plan === 'digit') return
  const L0 = H * o.len, chain = o.plan === 'chain'
  for (const l of sk.limbs) {
    if (o.plan === 'palm' && !l.depth) continue
    if (o.plan === 'giant' && l.nodes[l.nodes.length - 1].len < H * 0.3) continue
    const fs = frames(l.nodes.map(n => n.p)), N = l.nodes.length - 1, total = fs.length_
    let s = total * (chain ? 0.08 : o.plan === 'palm' ? 0.5 : 0.15), i = 0
    while (s < total * 0.94) {
      const t = s / total, f = fs[Math.round(t * N)], node = l.nodes[Math.round(t * N)], side = o.unilateral ? 1 : i % 2 ? 1 : -1, sway = rng.range(-0.5, 0.5)
      const dirOut = norm(add(add(mul(f.x, side * Math.cos(sway)), mul(f.z, Math.sin(sway))), mul(f.y, 0.3))), L = L0 * rng.range(0.75, 1.2) * (0.7 + 0.5 * Math.sin(Math.PI * t)), W = L * o.width
      if (f.o[1] < L0 * 0.12) { s += L0 * 0.3; continue }
      m.bind(node.flex, node.phase).flex(0)
      if (chain) {
        // Small blades off both edges of the strap; every few, a short hanging string of lantern beads.
        kelpBlade(ctx, m, mad(f.o, dirOut, node.r * 0.5), dirOut, L, W, o, { phase: node.phase + t * 2, side: f.y })
        if (i % 3 === 1) {
          let p = mad(f.o, dirOut, -node.r * 0.3), d = norm(add(mul(dirOut, -1), [0, -0.4, 0])); const k = rng.int(2, 4), b = H * o.beads
          for (let j = 0; j < k; j++) { const bb = b * (1 - j * 0.15); p = bladder(ctx, m, p, d, bb * 2, bb * 0.8, { glow: 0.75 }); d = norm(add(d, [0, -0.5, 0])) }
        }
        s += L * 0.28 / dens * rng.range(0.8, 1.2)
      } else {
        const pet = L * 0.12 + node.r * 0.5, bl = L * o.bladder, root = f.o, e = mad(root, dirOut, pet)
        m.held = true; tube(m, [root, mad(root, dirOut, pet * 0.5), e], { sides: ctx.sides(5), cap: 'none', radius: () => node.r * 0.35, paint: t => m.root(mad(root, dirOut, pet * t), UP, false).ink(ctx.pal.stemAt(node.t)).glow() }); m.held = false
        const end = bladder(ctx, m, mad(e, dirOut, -bl * 0.08), dirOut, bl, bl * 0.42, { glow: o.glowAt === 'bladder' ? 0.9 : 0.35 })
        kelpBlade(ctx, m, mad(end, dirOut, -bl * 0.1), dirOut, L, W, o, { phase: node.phase + t * 2, side: f.y })
        s += L * o.spacing / dens * rng.range(0.8, 1.2)
      }
      i++
    }
  }
}

/** What a kelp stipe ends in: a float with streaming straps, a hand of fingers, a hanging blade or a growing scimitar. */
ORGANS.kelptip = (ctx, m, f, R, tip) => {
  const o = ctx.once('kelp', rng => kelpOptions(rng, ctx.g)), { rng } = ctx, H = ctx.height, r = tip?.r ?? R * 0.2, ph = tip?.phase ?? rng.next()
  if (o.plan === 'bull' || !tip?.kelp) {
    // A hollow float: the stipe swells into it, straps pour from its crown.
    const Lb = Math.min(R * rng.range(1.6, 2.4), Math.max(R * 0.05, (f.o[1] - R * 0.6) / 0.9 / Math.max(0.3, f.y[1]))), Rb = R * rng.range(0.55, 0.8), pal = ctx.pal, k = rng.int(5, 9)
    // The float is part of the stipe: base ring on the stipe axis, body rooted on its own skin so crown blades never pull apart.
    m.skin(0.75, 0.9, 0.2).flex(0)
    surface(m, ctx.sides(16), ctx.k(14, 6), (u, v) => {
      const a = u * TAU, y = mix(-Lb * 0.9, Lb * 0.35, v), w = mix(r, Rb, smooth(0, 0.75, v) ** 1.3) * (v > 0.75 ? Math.sqrt(Math.max(0, 1 - ((v - 0.75) / 0.25) ** 2)) : 1) * (1 + 0.03 * Math.cos(a * k))
      return add(add(f.o, mul(f.y, y)), add(mul(f.x, Math.cos(a) * w), mul(f.z, Math.sin(a) * w)))
    }, { loop: true, paint: (u, v, pt) => m.root(v ? pt : mad(f.o, f.y, -Lb * 0.9), UP, false).ink(mixc(pal.stemAt(1), pal.tip, smooth(0.3, 0.9, v)), 0.8 + 0.2 * v).glow(pal.glow, smooth(0.35, 0.8, v) * 0.85 * ctx.lit) })
    const n = ctx.count((o.fronds ?? 12) * headScale(ctx, R * 3, tip?.kelp)), L = H * (o.plan === 'bull' ? o.len : 0.15), top = mad(f.o, f.y, Lb * 0.2), groups = rng.int(2, 3), g0 = rng.range(0, TAU)
    for (let i = 0; i < n; i++) {
      const a = g0 + Math.floor(i % groups) / groups * TAU + rng.range(-0.5, 0.5), d = norm(add(mul(f.y, 0.8), add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))))), p = mad(top, d, Rb * 0.55)
      kelpBlade(ctx, m, p, d, L * rng.range(0.6, 1.15), L * o.width * rng.range(0.8, 1.2), o, { phase: ph + i * 0.03, side: cross(d, f.y) })
    }
  } else if (o.plan === 'digit') {
    // A broad palm that splits into fingers; one flex chain from the stipe to the finger tips.
    const P = H * o.palm, W = P * rng.range(0.9, 1.3), n = o.fingers, L = H * o.len, side = perp(f.y), q = rng.range(0, 9), steps = ctx.k(6, 3), pal = ctx.pal
    const pts = streamPath(f.o, f.y, P, { steps, goal: norm(add(f.y, mul(ctx.drift, 0.4))), pull: 1 }), fs = frames(pts), amp = (P + L) * 0.45, cut = P / (P + L)
    const roll = norm(sub(side, mul(fs[0].y, side[0] * fs[0].y[0] + side[1] * fs[0].y[1] + side[2] * fs[0].y[2])))
    m.skin(0.85, 0.5)
    ribbon(m, pts, { side: roll, nu: ctx.k(12, 6), width: t => mix(r * 1.2, W, smooth(0, 1, t) ** 0.7), shape: (s, t, w) => [s * w, w * 0.18 * s * s + w * 0.06 * Math.sin(s * 9 + q) * t], paint: (t, s, pt) => m.root(t ? pt : f.o, UP, false).flex(amp, t * cut, ph).ink(shade(pal.leafAt(0.2 + t * 0.25), 0.85 + 0.15 * Math.cos(s * 9 + q)), 0.6 + 0.4 * t).glow() })
    const e = fs[fs.length - 1], x = norm(sub(roll, mul(e.y, roll[0] * e.y[0] + roll[1] * e.y[1] + roll[2] * e.y[2])))
    for (let i = 0; i < n; i++) {
      const s = (i + 0.5) / n * 2 - 1, p = add(e.o, add(mul(x, s * W), mul(cross(x, e.y), W * 0.18 * s * s))), d = norm(add(e.y, mul(x, s * o.spread * 0.6)))
      kelpBlade(ctx, m, mad(p, e.y, -W * 0.04), d, L * rng.range(0.55, 1.25) * (1 - 0.35 * Math.abs(s)), W / n * 1.15, { ...o, ruffle: o.ruffle * 0.6 }, { phase: ph, side: x, along: [cut, 1], amp })
    }
  } else if (o.plan === 'palm') {
    const L = H * o.len * rng.range(0.8, 1.2), d = norm(add(f.y, [0, 0.2, 0]))
    kelpBlade(ctx, m, mad(f.o, f.y, -r), d, L, L * o.width, o, { phase: ph, side: cross(d, UP), goal: norm(add(mul(ctx.drift, o.current), [0, o.lift, 0])) })
  } else {
    // The growing tip: a curved scimitar blade, splitting off young blades along its inner edge.
    const L = H * o.len * rng.range(1.2, 1.6), d = f.y
    kelpBlade(ctx, m, mad(f.o, f.y, -r), d, L, L * o.width * 0.8, { ...o, shape: 'lance', twist: 0.6 }, { phase: ph, side: cross(d, UP) })
  }
  m.at()
}

/** Stipes after their plan, standing in a holdfast. g carries height, genes, and may carry pinned kelp options and a detail scale k. */
FORMS.kelp = (rng, g) => {
  const o = g.kelp ?? kelpOptions(rng.fork('kelp'), g), k = g.k ?? (n => n), H = g.height * ({ giant: 1, bull: 0.92, palm: 0.42, digit: 0.36, chain: 0.6 }[o.plan] ?? 1), G = new Grower(rng), girth = g.girth ?? 0.006
  const n = { giant: rng.int(3, 7), bull: rng.int(1, 3), palm: 1, digit: rng.int(1, 3), chain: rng.int(3, 6) }[o.plan] * (g.arms ? Math.max(0.5, g.arms / 4) : 1)
  const count = Math.max(1, Math.round(n)), feet = [], Rh = H * ({ palm: 0.1, digit: 0.09, bull: 0.05 }[o.plan] ?? 0.065) * rng.range(0.85, 1.2)
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996 + rng.range(-0.3, 0.3), d = count > 1 ? Rh * 0.3 * Math.sqrt((i + 0.5) / count) : 0, foot = [Math.cos(a) * d, 0, Math.sin(a) * d], s = i ? rng.range(0.6, 1) : 1
    const L = H * s * ({ giant: rng.range(0.9, 1.15), bull: rng.range(0.85, 1.05), palm: rng.range(0.9, 1.1), digit: rng.range(0.7, 1.1), chain: rng.range(0.8, 1.2) }[o.plan])
    const r = H * girth * ({ palm: 4.5, digit: 2.2, chain: 1.2, bull: 1.1 }[o.plan] ?? 1) * mix(0.7, 1, s)
    const tilt = o.plan === 'palm' ? rng.range(0, 0.15) : rng.range(0.05, 0.35), steps = k(o.plan === 'palm' ? 12 : 22, 10)
    const goal = o.plan === 'palm' ? UP : norm(add(mul(DRIFT, o.plan === 'giant' ? 1 : o.plan === 'chain' ? 0.9 : 0.5), [0, o.plan === 'giant' ? 0.3 : o.plan === 'chain' ? 0.5 : 0.9, 0]))
    const pts = streamPath([foot[0], Rh * 0.4, foot[2]], out(a, tilt), L, { steps, goal, pull: o.plan === 'giant' ? 3.2 : o.plan === 'chain' ? 1.6 : 0.9, ease: o.plan === 'giant' ? -0.4 : o.plan === 'chain' ? -0.2 : 0, wob: (g.wander ?? 0.3) * (o.plan === 'chain' ? 0.6 : 0.25), freq: o.plan === 'chain' ? 9 : 4, q: rng.range(0, 9) })
    const limb = pathLimb(G, pts, u => r * (1 + 0.6 * Math.exp(-u * 12)) * mix(1, o.plan === 'bull' ? 0.7 : 0.75, u), { tip: o.plan !== 'palm' })
    feet.push(foot)
    if (o.plan === 'palm') {
      // The stout stalk forks at its head into a fountain of short arms, each hung with a blade.
      const e = limb.nodes[limb.nodes.length - 1], k2 = rng.int(4, 14), splay = rng.range(0.3, 1.2)
      for (let j = 0; j < k2; j++) { const az = j / k2 * TAU + rng.range(-0.2, 0.2), pts2 = streamPath(e.p, out(az, splay * rng.range(0.7, 1.2)), H * rng.range(0.05, 0.14), { steps: k(6, 4), goal: out(az, 0.8 + splay), pull: 1.2 }); pathLimb(G, pts2, u => e.r * mix(0.45, 0.25, u), { depth: 1, from: e }) }
    }
  }
  const sk = G.done()
  for (const t of sk.tips) { t.kelp = true; t.R = Math.max(t.r * 2.5, H * (o.plan === 'bull' ? 0.038 : 0.016)) }
  return Object.assign(sk, { feet, Rh, plan: o.plan })
}
