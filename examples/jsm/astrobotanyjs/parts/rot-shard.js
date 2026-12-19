// Shardplants: faceted crystals grown by roots. Each crystal sits in sheaths like a bud, roots climb it, and something lit grows inside.
import { add, clamp, cross, frame, GOLDEN, len, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { curve } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { fbm, noise } from '../core/noise.js'
import { ramp, tune } from '../core/color.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { limbTube, STEMS } from './stems.js'
import { ORGANS } from './organs.js'
import { out, path, res, rootAt, shade, stemTube, UP } from './rot.js'

export const shardColours = ctx => ctx.once('shard-colours', rng => {
  const p = ctx.pal, cool = rng.chance(0.5)
  return {
    crystal: cool ? ramp([tune(p.disc, -0.18, 1.25), tune(p.disc, 0, 1.1), tune(p.rim, 0.02, 1), p.thread]) : ramp([tune(p.throat, -0.1, 1.1), tune(p.rim, -0.06, 1.2), tune(p.thread, 0, 1), p.thread]),
    root: ramp([p.base, tune(p.stem, -0.04, 0.9), tune(p.top, -0.04, 0.85)]),
    sheath: ramp([tune(p.stem, -0.05, 0.9), tune(p.top, 0, 0.9), tune(p.disc, 0.05, 0.7)]),
  }
})
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

/**
 * One crystal on frame f, base at the origin, growing along +y. Units of R: radius about 1, length L.
 * Every facet is its own flat grid, so it shades hard and can carry the growth painted inside: phantom bands, a lit core, dark threads.
 */
export function crystal(ctx, m, f, R, o, L, pin) {
  const { rng, pal } = ctx, C = shardColours(ctx), lit = ctx.lit, n = o.sides, seed = rng.range(0, 50), tipH = mix(1.1, 2.2, o.point) * rng.range(0.85, 1.15), hs = Math.max(L * 0.35, L - tipH)
  const ang = Array.from({ length: n }, (_, i) => (i + rng.range(-0.12, 0.12)) / n * TAU), rad = Array.from({ length: n }, () => rng.range(0.8, 1.15)), taper = rng.range(0.82, 1.02)
  const apex = [rng.range(-0.12, 0.12), L, rng.range(-0.12, 0.12)], corner = (i, y) => { const j = i % n, k = mix(1, taper, y / hs) * rad[j]; return [Math.cos(ang[j]) * k, y, Math.sin(ang[j]) * k] }
  const bands = o.bands, nv = res(ctx, R, 10, 3), nu = ctx.detail > 0.4 ? 6 : 2, ghost = L * rng.range(0.5, 0.78), vein = rng.int(0, n - 1), wob = rng.range(2, 5)
  // What grows inside: a ghost crystal, chevron phantoms of earlier growth, and the root carried on in as a lit vein.
  const paint = (u, v, y, i, cap, p) => {
    pin?.(m, p)
    const c = Math.abs(u - 0.5), deep = clamp(y / L), g = smooth(0.36, 0.24, c) * smooth(ghost, ghost - L * 0.1, y + c * L * 0.25) * (cap ? 0.6 : 1)
    const band = smooth(0.93, 1, Math.abs(Math.sin((y + c * L * 0.22) / L * bands * Math.PI + seed))) * (1 - g * 0.3), root = i === vein && !cap ? smooth(0.06, 0.02, Math.abs(u - 0.5 - 0.18 * Math.sin(y / L * wob * Math.PI + seed))) * smooth(ghost * 1.1, ghost * 0.6, y) : 0
    let col = mixc(C.crystal(0.3 + 0.65 * deep ** 0.9), C.crystal(0.02 + 0.12 * deep), g * 0.85)
    col = mixc(mixc(col, C.crystal(0), band * 0.6), C.root(0.4), root * 0.85)
    m.ink(col, 0.78 + 0.22 * deep).skin(0.85, 0.95, o.pearl).glow(root ? pal.glow2 : pal.glow, (g * 0.45 + band * 0.25 + root * 0.8) * o.inner * lit)
  }
  m.at(f, R).flex(0)
  for (let i = 0; i < n; i++) {
    surface(m, nu, nv, (u, v) => { const a = corner(i, v * hs), b = corner(i + 1, v * hs); return [mix(a[0], b[0], u), v * hs, mix(a[2], b[2], u)] }, { paint: (u, v, p) => paint(u, v, v * hs, i, false, p) })
    surface(m, nu, 3, (u, v) => { const a = corner(i, hs), b = corner(i + 1, hs), e = [mix(a[0], b[0], u), hs, mix(a[2], b[2], u)]; return [mix(e[0], apex[0], v), mix(hs, L, v), mix(e[2], apex[2], v)] }, { paint: (u, v, p) => paint(mix(u, 0.5, v), v, mix(hs, L, v), i, true, p) })
  }
  surface(m, n, 1, (u, v) => { const c = corner(Math.round(u * n), 0); return [c[0] * v, 0, c[2] * v] }, { paint: (u, v, p) => { pin?.(m, p); m.ink(C.crystal(0.05), 0.4).glow() } })
  m.at()
  return { hs, L, rad: Math.max(...rad) }
}

/** Sheaths: veined bracts cupping a crystal's foot like the scales of a bud, their tips curling away. */
export function sheaths(ctx, m, f, R, o, h, pin) {
  const { rng, pal } = ctx, C = shardColours(ctx), k = o.sheaths, lit = ctx.lit
  m.at(f, R).skin(0.75, 0.4)
  for (let i = 0; i < k; i++) {
    const a0 = i / k * TAU + rng.range(-0.3, 0.3), span = rng.range(1.8, 2.6) * Math.PI / Math.max(2, k) * 1.4, H = h * rng.range(0.6, 1.1) * (1 - i * 0.06), veins = rng.int(5, 9), curl = rng.range(0.3, 0.8), r0 = 1.2 + i * 0.06
    surface(m, ctx.k(10, 5), ctx.k(8, 4), (u, v) => {
      const s = u * 2 - 1, a = a0 + s * span / 2, top = 1 - 0.55 * Math.abs(s) ** 1.4, y = v * H * top, lift = smooth(0.55, 1, v) * curl * top
      const r = r0 + 0.14 * Math.sin(v * Math.PI) * (1 - v * 0.5) + lift * H * 0.35
      return [Math.cos(a) * r, y - lift * H * 0.08, Math.sin(a) * r]
    }, { thin: true, paint: (u, v, p) => { pin?.(m, p); const vein = Math.abs(Math.sin((u * 2 - 1) * veins * Math.PI / 2)) ** 8; m.ink(shade(C.sheath(0.2 + 0.7 * v), 0.75 + 0.35 * vein), 0.45 + 0.55 * v).glow(pal.glow2, vein * v * 0.12 * lit) } })
  }
  m.at()
}

/** Root tendrils climbing a crystal in loose spirals, fastened to its facets. */
export function climbers(ctx, m, f, R, o, hs, rad, pin) {
  const { rng } = ctx, C = shardColours(ctx), k = o.climbers
  m.at(f, R).skin(0.35, 0.35)
  for (let i = 0; i < k; i++) {
    const a0 = rng.range(0, TAU), turns = rng.range(0.3, 1.1) * rng.sign(), top = hs * rng.range(0.35, 0.8), N = ctx.k(20, 8), w = rng.range(0.05, 0.09), ph = rng.next()
    const pts = Array.from({ length: N + 1 }, (_, j) => { const t = j / N, a = a0 + turns * TAU * t, r = rad * 1.04 + w; return [Math.cos(a) * r, -0.2 + (top + 0.2) * t, Math.sin(a) * r] })
    const A = a0 + turns * TAU, e = pts[N], d = norm([-Math.sin(A) * Math.sign(turns), 0.6, Math.cos(A) * Math.sign(turns)]), radial = norm([e[0], 0, e[2]])
    for (let j = 1; j <= 4; j++) pts.push(mad(mad(pts[pts.length - 1], d, w * 1.4), radial, w * 0.5 * j)) // the free end lifts off and curls away
    tube(m, pts, { sides: ctx.sides(6), cap: 'point', radius: t => w * (1 - 0.6 * t), paint: (t, a, p) => { pin?.(m, p); m.flex(t > 0.8 ? 0.2 : 0, smooth(0.8, 1, t), ph).ink(C.root(0.35 + 0.5 * t), 0.5 + 0.5 * t).glow() } })
  }
  m.flex(0).at()
}

export const shardOptions = (rng, g = {}) => ({
  sides: rng.weighted({ 4: 1, 5: 1, 6: 4, 7: 1, 8: 1 }) | 0, point: rng.next(), bands: rng.int(3, 9), pearl: rng.range(0.4, 1), inner: rng.range(0.5, 1),
  sheaths: rng.int(3, 6), climbers: rng.int(1, 3), slender: rng.range(1.8, 3.4),
})
const opts = ctx => ctx.once('shard', rng => shardOptions(rng, ctx.g))

/**
 * A crystal in its sheaths, roots climbing it. tip.len: length in metres. Crystals do not beat: crystal, sheaths and roots are
 * built as part of the root that carries them, rooted on the crystal's foot, so they swell and grow with it as one body and
 * crowded neighbours never beat through each other.
 */
ORGANS.shard = (ctx, m, f, R, tip) => {
  const o = opts(ctx), r = R * 0.46, L = Math.min((tip?.len ?? R * 2.4) / r, o.slender * 3.4), lift = Math.max(0, r * 0.6 - f.o[1]), F = { ...f, o: mad(f.o, UP, lift) }, base = mad(F.o, f.y, -r * 0.35)
  const pin = m => rootAt(m, base)
  const c = crystal(ctx, m, { ...F, o: base }, r, o, L, pin)
  sheaths(ctx, m, { ...F, o: mad(F.o, f.y, -r * 0.5) }, r, o, Math.min(c.hs * 0.6, 3.2), pin)
  if (o.climbers) climbers(ctx, m, { ...F, o: base }, r, o, c.hs, c.rad, pin)
}

/** Living roots: a few cords twisted round each limb, bristling with root hairs, flaring where they meet the ground. The cords
 *  swell about their limb's own axis, so they stay wound round it. */
STEMS.roots = (ctx, m, sk) => {
  const C = shardColours(ctx), rng = ctx.rng
  m.skin(0.35, 0.35)
  for (const l of sk.limbs) {
    limbTube(ctx, m, l, { sides: 9, cap: 'none', swell: () => 0.75, color: (t, T) => C.root(0.1 + 0.7 * T) })
    const raw = curve(l.nodes.map(q => [...q.p, q.r, q.flex, q.phase, q.t]), Math.max(6, Math.round(l.nodes.length * 2 * ctx.fine))), fs = frames(raw.map(p => p.slice(0, 3))), k = rng.int(2, 4), tw = rng.range(0.8, 2.2) * rng.sign()
    for (let i = 0; i < k; i++) {
      const ph = rng.range(0, TAU), path = fs.map((f, j) => { const a = ph + tw * f.t * TAU + 0.4 * Math.sin(f.t * 9 + i), r = raw[j][3] * 0.78; return add(f.o, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))) })
      // The tube runs by length along the cord: find the cord point, and so the limb point it winds round, by length too.
      const T = [0]; for (let j = 1; j < path.length; j++) T.push(T[j - 1] + len(sub(path[j], path[j - 1]))); const at = t => { let j = 0; while (j < T.length - 1 && T[j + 1] / T[T.length - 1] < t) j++; return raw[j] }
      tube(m, path, { keepRoot: true, sides: ctx.sides(6), cap: 'round', radius: t => at(t)[3] * 0.38 * (1 + 0.35 * Math.sin(t * 13 + i * 2)), paint: (t, a, p) => { const q = at(t); m.root(q, UP, false).bind(q[4], q[5]).flex(0).glow().ink(C.root(0.15 + 0.7 * q[6]), ctx.ground(p) * (0.7 + 0.3 * Math.sin(a))) } })
    }
    // Root hairs near the foot, swelling with their limb like the cords.
    for (let i = 0, n = ctx.count(30); i < n; i++) { const t = rng.range(0, 0.4), q = raw[Math.round(t * (raw.length - 1))], f = fs[Math.round(t * (fs.length - 1))], a = rng.range(0, TAU), d = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))); m.bind(q[4], q[5]); turned(m, mad(f.o, d, q[3] * 0.95), norm(add(d, [0, -0.4, 0])), q[3] * 0.06, [[1, 0], [0.5, 5], [0, 10]], { sides: 3, paint: v => m.root(q, UP, false).ink(C.root(0.3 + 0.4 * v), 0.6 + 0.4 * v) }) }
  }
}

/** Runners over the ground from a foot, knotted, sinking back into the soil. Built as stems, so they never slide over it. */
export function runners(ctx, m, p, r, n, reach) {
  const { rng } = ctx, C = shardColours(ctx)
  m.at().skin(0.35, 0.3).bind(0, 0).flex(0).glow()
  for (let i = 0; i < n; i++) {
    let a = i / n * TAU + rng.range(-0.4, 0.4); const L = reach * rng.range(0.5, 1.2), N = ctx.k(10, 5), w = r * rng.range(0.14, 0.26), pts = []
    let q = [p[0] + Math.cos(a) * r * 0.6, 0, p[2] + Math.sin(a) * r * 0.6]
    for (let j = 0; j <= N; j++) { const t = j / N; pts.push([q[0], w * (0.9 - t) + Math.sin(t * Math.PI) * w * 0.8, q[2]]); a += rng.range(-0.3, 0.3); q = [q[0] + Math.cos(a) * L / N, 0, q[2] + Math.sin(a) * L / N] }
    stemTube(m, pts, { sides: ctx.sides(7), cap: 'point', radius: t => w * (1 - 0.7 * t) * (1 + 0.25 * Math.sin(t * 15 + i)), paint: (t, ang, P) => m.ink(C.root(0.15 + 0.4 * t), ctx.ground(P) * 0.9) })
  }
  m.at()
}

// Forms. Tips carry cap (crystal head size, metres) and len (crystal length, metres).

/** A druse: crystals of every size bursting out of one knot of roots. */
FORMS.druse = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = clamp(Math.round(g.arms * 1.6), 4, 14), r = H * g.girth
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.5) / n), a = i * GOLDEN + rng.range(-0.3, 0.3), tilt = q * mix(0.5, 1.3, g.spread) * rng.range(0.8, 1.1), s = (1.1 - q * 0.6) * rng.range(0.7, 1.1)
    G.limb([Math.cos(a) * q * r * 1.5, 0, Math.sin(a) * q * r * 1.5], out(a, tilt * 0.8), H * 0.12 * s, { r0: r * s * 0.9, r1: r * s * 0.7, steps: 4, wander: g.wander * 0.3 })
    Object.assign(G.tips[G.tips.length - 1], { cap: H * 0.16 * s, len: H * 0.85 * s })
  }
  return G.done()
}

/** An obelisk: one to three tall crystals, gripped by roots at the foot. */
FORMS.obelisk = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = clamp(Math.round(g.arms * 0.5), 1, 3), r = H * g.girth * 1.4
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rng.range(-0.3, 0.3), q = i ? H * 0.12 : 0, s = i ? rng.range(0.45, 0.7) : 1
    G.limb([Math.cos(a) * q, 0, Math.sin(a) * q], out(a, i ? rng.range(0.25, 0.5) : g.lean * 0.2), H * 0.1 * s, { r0: r * s, r1: r * s * 0.8, steps: 4, wander: 0.1 })
    Object.assign(G.tips[G.tips.length - 1], { cap: H * 0.2 * s, len: H * 0.9 * s })
  }
  return G.done()
}

/** Fingers: roots rising from the ground and curling up, each holding a crystal. */
FORMS.crystalfingers = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = clamp(Math.round(g.arms), 3, 7), r = H * g.girth
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rng.range(-0.25, 0.25), s = rng.range(0.6, 1), side = [-Math.sin(a), 0, Math.cos(a)]
    G.limb([Math.cos(a) * r * 1.2, 0, Math.sin(a) * r * 1.2], out(a, rng.range(0.5, 0.9) * mix(0.7, 1.2, g.spread)), H * 0.6 * s, { r0: r * s, r1: r * s * 0.55, steps: 12, wander: g.wander * 0.4, bend: [side, rng.range(0.6, 1.1)], rise: 0.3 })
    Object.assign(G.tips[G.tips.length - 1], { cap: H * 0.11 * s, len: H * 0.42 * s })
  }
  return G.done()
}

/** A rhizome: one root creeping over the ground, crystals rising from its knots in a row. */
FORMS.rhizome = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth * 1.6, a = rng.range(0, TAU), L = H * mix(0.9, 1.4, g.spread)
  const run = G.limb([Math.cos(a) * -L / 2, r * 0.7, Math.sin(a) * -L / 2], [Math.cos(a), 0, Math.sin(a)], L, { r0: r, r1: r * 0.65, steps: 14, wander: 0.25, tip: false })
  for (const nd of run.nodes) nd.p = [nd.p[0], Math.max(nd.r * 0.6, nd.p[1] * 0.2 + nd.r * 0.6), nd.p[2]]
  const k = clamp(Math.round(g.arms * 1.2), 3, 8)
  for (let i = 0; i < k; i++) {
    const q = G.at(run, mix(0.08, 0.95, i / (k - 1))), s = Math.sin(Math.PI * mix(0.15, 0.95, i / (k - 1))) * rng.range(0.6, 1.1) + 0.15
    G.limb(q.p, out(rng.range(0, TAU), rng.range(0, 0.45)), H * 0.06, { r0: q.r * 0.9, r1: q.r * 0.75, steps: 3, depth: 1, from: q })
    Object.assign(G.tips[G.tips.length - 1], { cap: H * 0.17 * s, len: H * 0.7 * s })
  }
  return G.done()
}
