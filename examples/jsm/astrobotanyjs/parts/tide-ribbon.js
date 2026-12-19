// Ribbon beds: runners crawl over the floor and send up sheathed shoots of long blades with lit margins,
// strap, corkscrew, fringed or paddle by species, all bending the same way as the current goes through.
import { add, clamp, cross, dirToLocal, frame, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { fbm } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { limbTube, STEMS } from './stems.js'
import { COVERS } from './covers.js'
import { ORGANS } from './organs.js'
import { DRIFT, mixc, out, pathLimb, ribbon, shade, streamPath, UP } from './tide-kit.js'

export const BED_PLANS = { meadow: 3, spiral: 2, fringe: 1.8, paddle: 1.3, tuft: 1.8, ring: 1.2 }
export const bedOptions = (rng, g = {}, plan = rng.weighted(BED_PLANS)) => ({
  plan, blades: { meadow: rng.int(2, 4), spiral: rng.int(1, 2), fringe: rng.int(2, 4), paddle: 2, tuft: rng.int(5, 9), ring: rng.int(2, 4) }[plan],
  width: { meadow: rng.range(0.008, 0.014), spiral: rng.range(0.01, 0.016), fringe: rng.range(0.014, 0.022), paddle: rng.range(0.35, 0.5), tuft: rng.range(0.016, 0.026), ring: rng.range(0.008, 0.014) }[plan],
  length: plan === 'paddle' ? rng.range(0.1, 0.16) : rng.range(0.7, 1.05), current: rng.range(1, 2.2), buoy: rng.range(0.2, 0.8), turns: rng.range(2, 4) * rng.sign(), coil: rng.range(0.006, 0.012),
  veins: rng.int(3, 7), lash: rng.range(0.3, 0.6), tipGlow: rng.chance(0.4), spacing: rng.range(0.035, 0.06), patch: rng.range(-0.25, 0.05), seed: rng.range(0, 99), wave: rng.range(0.3, 0.7),
})

/** A network of runners over the floor. Its tips are growing ends; shoots stand at its nodes. */
FORMS.bed = (rng, g) => {
  const H = g.height, o = g.bed ?? bedOptions(rng.fork('bed'), g), G = new Grower(rng), k = g.k ?? (n => n), r = H * (g.girth ?? 0.01), span = H * ({ paddle: 0.9, tuft: 0.9, ring: 1.1 }[o.plan] ?? 0.75) * (g.spread ?? 1)
  const run = (p, a, L, lv, from) => {
    const pts = [p]; let q = p, ang = a
    const n = k(10, 5)
    for (let i = 1; i <= n; i++) { ang += rng.range(-0.25, 0.25); q = [q[0] + Math.cos(ang) * L / n, r * 1.25, q[2] + Math.sin(ang) * L / n]; pts.push(q) }
    const l = pathLimb(G, pts, u => r * (1 - 0.3 * u), { from, depth: lv })
    if (lv < (o.plan === 'tuft' ? 1 : 2)) for (let i = 0, m = rng.int(1, 3); i < m; i++) { const u = rng.range(0.3, 0.8), at = G.at(l, u); run(at.p, ang + rng.sign() * rng.range(0.5, 1.1), L * rng.range(0.45, 0.7), lv + 1, at) }
  }
  const n = o.plan === 'ring' ? rng.int(7, 11) : o.plan === 'tuft' ? rng.int(3, 5) : rng.int(3, 5), a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.3, 0.3), p = o.plan === 'ring' ? [Math.cos(a) * span * 0.25, r * 1.25, Math.sin(a) * span * 0.25] : [rng.range(-0.05, 0.05) * span, r * 1.25, rng.range(-0.05, 0.05) * span]; run(p, a, span * rng.range(0.4, 0.6), 0) }
  const sk = G.done()
  // Growing ends point up, so whatever grows on them stands off the floor.
  for (const t of sk.tips) { t.R = H * 0.05; t.dir = UP; t.p = [t.p[0], t.p[1] + r * 0.3, t.p[2]] } // inside the runner's end, so it grows from it
  return Object.assign(sk, { plan: o.plan, span })
}

/** Runners: jointed, with a swollen node every so often and rootlets reaching into the floor. */
STEMS.rhizome = (ctx, m, sk) => {
  const { pal, rng } = ctx, step = ctx.height * rng.range(0.03, 0.05)
  m.skin(0.3, 0.45)
  for (const l of sk.limbs) {
    const len = l.nodes[l.nodes.length - 1].len - l.nodes[0].len, j = T => { const u = T * (sk.length ?? 1) / step; return Math.exp(-(((u - Math.round(u)) / 0.12) ** 2)) }
    limbTube(ctx, m, l, { sides: 8, dense: Math.min(8, Math.max(2, Math.round(len / step * 3 / (l.nodes.length - 1)))), swell: (t, T) => 1 + 0.25 * j(T), color: (t, T) => shade(mixc(pal.stemAt(0.1), pal.stemAt(0.35), j(T)), 0.85 + 0.15 * j(T)) })
    const fs = frames(l.nodes.map(n => n.p))
    for (let s = step * 0.5; s < fs.length_; s += step) {
      const f = fs[Math.round(s / fs.length_ * (fs.length - 1))], r = l.nodes[0].r
      m.at(W).root(f.o, UP, false).bind(0, 0).flex(0) // rootlets are part of the runner
      for (let i = 0; i < 3; i++) { const d = norm(add(add(mul(f.x, rng.range(-1, 1)), mul(f.z, rng.range(-1, 1))), [0, -0.25, 0])); turned(m, f.o, d, r * 0.25, [[1, 0], [0.6, 3], [0, 6]], { sides: 3, paint: v => m.ink(shade(pal.stemAt(0.08), 0.7 + 0.3 * v), 0.6).glow() }) }
    }
  }
}

/** Shoots along the stems: a sheath, then blades after the species. On other plants they sprout like tufts of grass. */
COVERS.shoots = (ctx, m, sk) => {
  const o = ctx.once('bed', r => bedOptions(r, ctx.g)), { rng } = ctx, H = ctx.height, span = sk.span ?? H, dens = ctx.g.coverDensity ?? 1, bed = !!sk.span
  const spots = []
  for (const l of sk.limbs) {
    const fs = frames(l.nodes.map(n => n.p)), step = H * o.spacing / dens * (o.plan === 'tuft' ? 2.5 : 1)
    for (let s = step * rng.range(0.3, 1); s < fs.length_; s += step * rng.range(0.7, 1.3)) {
      const t = s / fs.length_, i = Math.round(t * (fs.length - 1)), node = l.nodes[i], p = fs[i].o
      if (o.plan === 'ring' && bed && Math.hypot(p[0], p[2]) < span * 0.42) continue
      if (bed && fbm(p[0] / span * 3 + o.seed, 0, p[2] / span * 3, 2) < o.patch) continue
      spots.push({ p, node, dir: bed ? UP : norm(add(fs[i].y, [0, 0.6, 0])) })
    }
  }
  const per = Math.max(1, Math.round(Math.min(1, ctx.count(900) / Math.max(1, spots.length * o.blades)) * o.blades))
  for (const s of spots) shoot(ctx, m, o, s, per, span, bed)
}

/** A world frame that keeps the pivot set by hand: everything here is a stem, built round its own midline. */
const W = { o: [0, 0, 0], x: [1, 0, 0], y: UP, z: [0, 0, 1] }
const at = (pts, t) => pts[Math.round(clamp(t) * (pts.length - 1))]

/** A shoot is a stem, sheath and blades alike, so the blades breathe and bend but never stretch like beating heads. */
function shoot(ctx, m, o, s, n, span, bed) {
  const { rng, pal } = ctx, H = ctx.height, lit = ctx.lit, centre = bed ? (1 - 0.5 * clamp(Math.hypot(s.p[0], s.p[2]) / span) ** 1.5) * (0.65 + 0.7 * (0.5 + 0.5 * fbm(s.p[0] / span * 2.5 + o.seed, 1, s.p[2] / span * 2.5, 2))) : 1, L0 = H * o.length * centre * rng.range(0.7, 1.15), W0 = H * o.width * (o.plan === 'paddle' ? o.length : 1)
  const ph = (s.p[0] * DRIFT[0] + s.p[2] * DRIFT[2]) / Math.max(span, 0.1) * o.wave + rng.range(-0.05, 0.05), side0 = norm(cross(UP, DRIFT))
  const sheath = W0 * (o.plan === 'paddle' ? 0.15 : 0.75), sh = o.plan === 'paddle' ? 0 : L0 * rng.range(0.035, 0.065)
  m.at(W).bind(s.node.flex ?? 0, s.node.phase ?? 0).flex(0)
  if (sh) tube(m, [s.p, mad(s.p, s.dir, sh * 0.5), mad(s.p, s.dir, sh)], { sides: ctx.sides(7), radius: t => sheath * (1 - 0.25 * t), cap: 'none', paint: t => m.root(mad(s.p, s.dir, sh * t), s.dir, false).skin(0.5, 0.4).ink(mixc(pal.stemAt(0.3), pal.leafAt(0.15), t), ctx.ground(s.p)).glow() })
  const top = mad(s.p, s.dir, sh * 0.85)
  for (let i = 0; i < n; i++) {
    const fan = (i - (n - 1) / 2) / Math.max(1, n - 1), roll = fan * (o.plan === 'tuft' ? 1.2 : 0.5) + rng.range(-0.3, 0.3), side = rotate(side0, UP, roll * 0.5)
    const d = norm(add(add(s.dir, mul(side, fan * (o.plan === 'tuft' ? 0.9 : 0.3))), mul(DRIFT, 0.15))), L = L0 * (o.plan === 'tuft' ? 1 - 0.35 * Math.abs(fan) : rng.range(0.75, 1.1)), W = W0 * rng.range(0.85, 1.15), q = rng.range(0, 9)
    if (o.plan === 'paddle') { paddle(ctx, m, o, top, d, L, W, ph + i * 0.1); continue }
    const goal = norm(add(mul(DRIFT, o.current), [0, o.buoy, 0])), steps = ctx.k(o.plan === 'spiral' ? 30 : 18, 7)
    let pts = streamPath(mad(top, d, -sh * 0.2), d, L, { steps, goal, pull: 3, ease: 0.05, wob: 0.14, freq: 3, q, floor: { up: UP, h: W * 0.6 } })
    if (o.plan === 'spiral') { const fs = frames(pts), hr = H * o.coil; pts = fs.map(f => { const a = f.t * o.turns * TAU + q, rr = hr * smooth(0, 0.25, f.t); return add(f.o, add(mul(f.x, Math.cos(a) * rr), mul(f.z, Math.sin(a) * rr))) }) }
    const amp = L * 0.38, fringe = o.plan === 'fringe'
    m.skin(0.82, 0.55)
    ribbon(m, pts, { side, nu: ctx.k(fringe ? 4 : 3, 2), width: t => W * smooth(0, 0.04, t) * (1 - 0.25 * t) * (1 - smooth(0.88, 1, t) * 0.8) + W * 0.05, twist: o.plan === 'spiral' ? t => o.turns * TAU * t : t => 0.4 * t * Math.sin(q),
      shape: (sg, t, w) => [sg * w, w * (0.25 * sg * sg + (fringe ? 0.12 * Math.sin(t * 40 + q) * Math.abs(sg) ** 3 : 0))],
      paint: (t, sg) => { const e = Math.abs(sg), vein = Math.abs(Math.cos(sg * o.veins * Math.PI * 0.5)) ** 10; m.root(at(pts, t), UP, false).flex(amp, t, ph).ink(shade(mixc(pal.leafAt(0.15 + t * 0.7), pal.rim, smooth(0.7, 1, e) * 0.75), 0.85 + 0.15 * vein), 0.55 + 0.45 * smooth(0, 0.35, t)).glow(pal.glow, (smooth(0.93, 1, e) * 0.4 + (o.tipGlow ? smooth(0.93, 1, t) * 0.5 : 0)) * lit) },
    })
    if (fringe) { // lashes along both margins, standing off the edge
      const fs = frames(pts), k = ctx.count(14)
      for (let j = 0; j < k; j++) { const t = mix(0.1, 0.95, j / k), F = fs[Math.round(t * (fs.length - 1))], sd = norm(sub(side, mul(F.y, side[0] * F.y[0] + side[1] * F.y[1] + side[2] * F.y[2]))), w = W * (1 - 0.25 * t); for (const sg of [-1, 1]) { const dd = norm(add(mul(sd, sg), mul(F.y, 0.5))); m.root(F.o, UP, false).flex(amp, t, ph); turned(m, mad(F.o, sd, sg * w * 0.95), dd, w * 0.12, [[1, 0], [0.5, 3], [0, 6 * o.lash / 0.45]], { sides: 3, paint: v => m.ink(mixc(pal.rim, pal.thread, v), 0.8).glow(pal.glow2, v * 0.4 * lit) }) } }
    }
  }
  m.at()
}

/** A paddle leaf: an oval blade on a short stalk, veined like a feather. */
function paddle(ctx, m, o, p, d, L, W, ph) {
  const { pal, rng } = ctx, pet = L * 0.6, e = mad(p, norm(add(d, [0, 0.5, 0])), pet), dd = norm(add(d, mul(DRIFT, 0.5))), stalk = [p, mad(p, d, pet * 0.5), e]
  tube(m, stalk, { sides: ctx.sides(4), cap: 'none', radius: () => W * 0.05, paint: t => m.root(t < 0.5 ? mixc(stalk[0], stalk[1], t * 2) : mixc(stalk[1], stalk[2], t * 2 - 1), d, false).flex(L * 0.4, t * 0.4, ph).ink(pal.stemAt(0.4 + t * 0.2)).glow() })
  const pts = streamPath(e, dd, L, { steps: ctx.k(7, 4), goal: norm(add(DRIFT, [0, 0.4, 0])), pull: 1.5 })
  m.skin(0.8, 0.6)
  ribbon(m, pts, { side: norm(cross(dd, UP)), nu: ctx.k(6, 3), width: t => W * Math.sin(Math.PI * clamp(t) ** 0.8) ** 0.7 + W * 0.04, shape: (s, t, w) => [s * w, w * (0.2 * s * s - 0.06 * Math.max(0, 1 - Math.abs(s) * 6))], paint: (t, s) => { const vein = Math.abs(Math.sin((t * 6 + Math.abs(s) * 3) * Math.PI)) ** 10; m.root(at(pts, t), UP, false).flex(L * 0.4, 0.4 + 0.6 * t, ph).ink(shade(mixc(pal.leafAt(0.4 + t * 0.4), pal.rim, smooth(0.75, 1, Math.abs(s)) * 0.6), 0.85 + 0.15 * vein), 0.7 + 0.3 * t).glow(pal.glow, smooth(0.85, 1, Math.abs(s)) * 0.35 * ctx.lit) } })
}

/** A flowering spike: a slim stalk rising above the blades, hung with glowing seed pods in a sheath. */
ORGANS.spathe = (ctx, m, f, R, tip) => {
  const { rng, pal } = ctx, H = ctx.height, o = ctx.once('bed', r => bedOptions(r, ctx.g)), L = H * o.length * rng.range(0.4, 0.65), p = f.o, goal = norm(add(mul(DRIFT, 0.6), UP)), ph = rng.next()
  const pts = streamPath(p, norm(add(UP, mul(f.y, 0.2))), L, { steps: ctx.k(14, 6), goal, pull: 1.5, wob: 0.1, q: rng.range(0, 9) }), w = H * 0.004, amp = L * 0.4
  // The spike's stalk is a stem, so it bends instead of stretching like a head, and its pods are part of it: on a stalk this
  // thin a loose pod would take its rhythm from whatever blade passes nearest.
  m.at().skin(0.5, 0.5)
  tube(m, pts, { sides: ctx.sides(5), radius: t => w * (1.2 - 0.5 * t), keepRoot: true, paint: t => m.root(at(pts, t), UP, false).flex(amp, t, ph).ink(pal.leafAt(0.3 + 0.5 * t), 0.7 + 0.3 * t).glow() })
  const fs = frames(pts), n = ctx.count(rng.int(5, 9))
  for (let i = 0; i < n; i++) {
    const t = mix(0.6, 0.98, i / n), F = fs[Math.round(t * (fs.length - 1))], sg = i % 2 ? 1 : -1, d = norm(add(mul(F.x, sg), mul(F.y, 0.8)))
    m.at(W).root(F.o, UP, false).flex(amp, t, ph)
    turned(m, mad(F.o, d, w * 0.5), d, w * 1.6, PROFILES.drop, { sides: ctx.sides(7), paint: v => m.skin(0.8, 0.8, 0.2).ink(mixc(pal.disc, pal.tip, v), 0.8).glow(pal.glow2, (0.3 + 0.6 * Math.sin(v * Math.PI)) * ctx.lit) })
  }
  m.at()
}
