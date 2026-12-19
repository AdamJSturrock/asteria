// Wyrmroots: colossal roots with no tree. They arch in and out of the ground, curl into hooks or open like hands, and carry small gardens.
import { add, clamp, cross, curve, dot, frame, GOLDEN, len, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { fbm, noise } from '../core/noise.js'
import { ramp, tune } from '../core/color.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS } from './stems.js'
import { ORGANS } from './organs.js'
import { cap, capOptions, honey, out, path, rootAt, shade, stemTube, UP } from './rot.js'

export const wyrmColours = ctx => ctx.once('wyrm-colours', rng => {
  const p = ctx.pal, k = rng.range(0.2, 0.42), brown = (c, L) => [0.12 * L + (c[0] - 0.12 * L) * k, 0.085 * L + (c[1] - 0.085 * L) * k, 0.06 * L + (c[2] - 0.06 * L) * k]
  return {
    bark: ramp([brown(p.base, 0.3), brown(tune(p.stem, -0.04, 0.9), 0.7), brown(tune(p.top, -0.06, 0.9), 1.1)]),
    moss: ramp([tune(p.top, -0.15, 1), tune(p.disc, -0.1, 0.9), tune(p.rim, -0.05, 0.9)]),
    hair: ramp([tune(p.rim, -0.2, 0.7), p.thread]),
    frond: ramp([tune(p.stem, 0, 1.1), tune(p.top, 0.05, 1.1), tune(p.disc, 0.05, 1)]),
  }
})
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

const L0 = H => H * 0.02 // how far a hanging thread may drift sideways

/** The nearest point of a limb's axis to world point p. */
export const axisOf = limb => p => { let best = 1e18, at = limb.nodes[0].p; for (let i = 1; i < limb.nodes.length; i++) { const a = limb.nodes[i - 1].p, d = sub(limb.nodes[i].p, a), t = clamp(dot(sub(p, a), d) / (dot(d, d) || 1e-9)), q = mad(a, d, t), e = len(sub(p, q)); if (e < best) { best = e; at = q } } return at }

/** The pattern of a wyrm's skin, drawn once per plant so its gardens can find the skin they sit on. */
const skinSeed = ctx => ctx.once('wyrm-skin', rng => rng.range(0, 60))
/** How far a wyrm's skin stands from its axis at point p of a limb of radius r: swollen at the soil, lumpy. */
export const wyrmRadius = (ctx, p, r) => { const H = ctx.height, o = skinSeed(ctx); return r * (1 + 0.8 * Math.exp(-Math.max(0, p[1]) / (r * 1.4))) * (1 + 0.12 * noise(p[0] * 3 / H + o, p[1] * 3 / H, p[2] * 3 / H)) }

/**
 * Wyrm wood: each limb a fluted, twisting root, swelling where it meets the soil, knotted, mossy where it faces the sky,
 * with threads hanging from its underside where it arches high. Ends under the ground stay open; free ends close. Each ring
 * swells about its own axis, so what rides it stays put.
 */
STEMS.wyrm = (ctx, m, sk) => {
  const { rng, pal } = ctx, C = wyrmColours(ctx), H = ctx.height, o0 = rng.range(0, 60), o = skinSeed(ctx), flutes = rng.int(7, 13), twist = rng.range(1, 3.5) * rng.sign(), mossy = rng.range(0.55, 0.9), lit = ctx.lit
  for (const l of sk.limbs) {
    // Rings close enough that what rides the root is carried by one under it, not one far along (the core rides the nearest).
    let span = 0; for (let i = 1; i < l.nodes.length; i++) span += len(sub(l.nodes[i].p, l.nodes[i - 1].p))
    const raw = curve(l.nodes.map(q => [...q.p, q.r, q.flex, q.phase, q.t]), Math.max(8, Math.round(l.nodes.length * 2.5 * ctx.fine), Math.ceil(span / (H * 0.035)))), N = raw.length - 1
    const R = raw.map(q => wyrmRadius(ctx, q, q[3]))
    const at = (t, k) => { const f = clamp(t) * N, i = Math.min(N - 1, Math.floor(f)), u = f - i; return k === 'r' ? mix(R[i], R[i + 1], u) : mix(raw[i][k], raw[i + 1][k], u) }
    const end = raw[N], free = end[1] > end[3] * 0.5
    m.at().skin(0.2, 0.14)
    stemTube(m, raw.map(q => q.slice(0, 3)), {
      sides: ctx.sides(l.depth ? 12 : 22), twist: twist * (l.depth ? 0.5 : 1), cap: free ? (l.depth ? 'round' : 'point') : 'none',
      radius: t => at(t, 'r') * (free ? 1 - 0.55 * smooth(0.7, 1, t) : 1),
      section: (a, t) => 1 + 0.09 * Math.abs(Math.sin(a * flutes / 2)) ** 0.7 + 0.05 * Math.exp(-(((t * 9 + o) % 1 - 0.5) ** 2) * 60) + 0.045 * smooth(0, 0.2, honey(Math.cos(a) * 2.6 + o, Math.sin(a) * 2.6, t * N * 0.22)),
      paint: (t, a, p, n) => {
        const groove = Math.abs(Math.sin(a * flutes / 2 + twist * t)), up = n ? smooth(0.5, 0.92, n[1]) : 0, patch = smooth(-0.15, 0.2, fbm(p[0] * 7 / H + o, p[1] * 7 / H, p[2] * 7 / H, 3))
        const plate = smooth(0.0, 0.18, honey(p[0] * 14 / H + o, p[1] * 7 / H, p[2] * 14 / H))
        let c = shade(C.bark(0.25 + 0.5 * groove + 0.2 * plate + 0.15 * fbm(p[0] * 9 / H, p[1] * 9 / H + o, p[2] * 9 / H, 2)), (0.55 + 0.3 * groove) * (0.6 + 0.4 * plate))
        c = mixc(c, C.moss(0.3 + 0.5 * patch), up * patch * mossy)
        m.bind(at(t, 4), at(t, 5)).flex(0).ink(c, ctx.ground(p) * (0.5 + 0.3 * groove + 0.2 * plate)).glow(pal.glow, (1 - groove) ** 8 * 0.05 * lit * smooth(0.3, 0.9, plate))
      },
    })
    // Threads let down from the underside of high arches, lit at their ends.
    const k = ctx.count(Math.round(l.depth ? 3 : 14 * (ctx.g.coverDensity ?? 1)))
    for (let i = 0; i < k; i++) {
      const t = rng.range(0.15, 0.85), p = [at(t, 0), at(t, 1), at(t, 2)], r = at(t, 'r'); if (p[1] < H * 0.3) continue
      const top = [p[0] + rng.range(-0.4, 0.4) * r, p[1] - r * 0.85, p[2] + rng.range(-0.4, 0.4) * r], ph0 = rng.range(0.08, 0.45), ph = rng.next(), w = H * rng.range(0.0012, 0.0024)
      // A thread stops short of any root arching under it, or it hangs through it.
      let floor = 0; for (const k2 of sk.limbs) for (const nd of k2.nodes) if (nd.p[1] < top[1] - nd.r && Math.hypot(nd.p[0] - top[0], nd.p[2] - top[2]) < nd.r * 1.8 + L0(H)) floor = Math.max(floor, nd.p[1] + nd.r * 1.4)
      const L = Math.min(p[1] * ph0 ** 1.3 * 1.6, H * 0.35, (top[1] - floor) * 0.9); if (L < H * 0.02) continue
      m.bind(at(t, 4), at(t, 5))
      tube(m, [top, add(top, [L * 0.05, -L * 0.5, 0]), add(top, [0, -L, L * 0.05])], { sides: 3, cap: 'round', radius: q => w * (1.2 - q * 0.6) + w * 1.5 * Math.exp(-((q - 0.97) ** 2) * 500), paint: q => m.flex(L * 0.3, q, ph).skin(0.6, 0.4).ink(mixc(C.moss(0.4), C.hair(0.5 + 0.5 * q), q), 0.6 + 0.4 * q).glow(pal.glow2, q > 0.9 ? 0.7 * lit : 0) })
    }
    m.flex(0)
  }
}

// ---------------------------------------------------------------- the small gardens it carries

/**
 * A garden on frame f (+y away from the root, x along it): fiddlehead ferns, a few tiny caps, lit bulbs on hairs. Size R.
 * bed: the radius of the root under it (metres), round: it sits on a root's tip, axis(pw): the nearest point of the root's
 * axis to a world point. Everything is set into the root's curve and kept on it where it is narrow, and its stalks are built as part of the
 * root, so nothing slides over it.
 */
export function garden(ctx, m, f, R, o, bed = 0, round = false, axis) {
  const { rng, pal } = ctx, C = wyrmColours(ctx), lit = ctx.lit, rb = bed / R, reach = rb ? Math.min(1, rb * 0.85) : 1
  // Its stalks swell about the root's own axis under them, as the root's skin does there, so all of it goes with the root.
  const under = p => rootAt(m, axis(m.world(p)))
  const stalk = (pts, opts) => axis ? tube(m, pts, { ...opts, keepRoot: true, paint: (t, a, p, n) => { under(p); opts.paint(t, a, p, n) } }) : stemTube(m, pts, opts)
  // Where the root's skin lies under a point: across a root (z) it curves away, on a tip it falls away all round.
  const floor = (x, z) => { if (!rb) return -0.03; const d = round ? Math.hypot(x, z) : Math.abs(z); return -(rb - Math.sqrt(Math.max(0, rb * rb - d * d))) - 0.03 }
  const spot = (a, q) => { q *= reach; const x = Math.cos(a) * q, z = Math.sin(a) * q; return [x, floor(x, z), z] }
  m.at(f, R).skin(0.5, 0.4)
  const ferns = rng.int(1, o.ferns)
  for (let i = 0; i < ferns; i++) { // a stalk that rises and rolls up into a crozier, or opens into a frond
    const a = rng.range(0, TAU), d = norm([Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35]), side = [-Math.sin(a), 0, Math.cos(a)], L = rng.range(0.6, 1.1), open = rng.chance(0.45), ph = rng.next()
    const pts = path(spot(a, 0.15), d, L, ctx.k(16, 8), (q, t) => rotate(q, side, (open ? 0.6 : 3.4 * t * t) / 8))
    stalk(pts, { sides: ctx.sides(5), cap: 'round', radius: t => 0.03 * (1.3 - 0.6 * t), paint: t => m.flex(L * 0.15, t, ph).ink(C.frond(0.2 + 0.6 * t), 0.6 + 0.4 * t).glow(pal.glow2, !open && t > 0.92 ? 0.5 * lit : 0) })
    if (open) for (let j = 2; j < pts.length - 1; j++) for (const s of [-1, 1]) { const t = j / (pts.length - 1), q = pts[j], fw = norm(sub(pts[j + 1], q)), sd = norm(cross(fw, UP)), l = 0.28 * Math.sin(Math.PI * t) + 0.04; surface(m, 1, 3, (u, v) => mad(mad(mad(q, sd, s * v * l), fw, v * l * 0.25), UP, -v * v * l * 0.25 + (u - 0.5) * 0.04 * (1 - v)), { thin: true, paint: (u, v, p) => (axis ? under(p) : m.root(q, UP, false)).flex(L * 0.15, t, ph).ink(C.frond(0.3 + 0.6 * v), 0.6 + 0.4 * v) }) }
  }
  for (let i = 0, n = rng.int(0, o.caps); i < n; i++) { const a = rng.range(0, TAU), q = rng.range(0.1, 0.5), h = rng.range(0.12, 0.35), p = spot(a, q); stalk([p, mad(p, UP, h * 0.5), mad(p, UP, h)], { sides: 5, cap: 'none', radius: () => 0.022, paint: t => m.ink(C.hair(0.3 + 0.5 * t), 0.7).glow() }); cap(ctx, m, { o: m.world(mad(p, UP, h)), x: m.worldDir([1, 0, 0]), y: m.worldDir([0, 1, 0]), z: m.worldDir([0, 0, 1]) }, R * rng.range(0.1, 0.2), o.cap, { age: rng.range(0.4, 0.9), rs: 0.15 }); m.at(f, R) }
  for (let i = 0, n = rng.int(1, o.bulbs); i < n; i++) { const a = rng.range(0, TAU), q = rng.range(0, 0.4), h = rng.range(0.25, 0.7), p = spot(a, q), e = add(mad(p, UP, h), [rng.range(-0.1, 0.1), 0, rng.range(-0.1, 0.1)]), ph = rng.next(); stalk([p, mad(p, UP, h * 0.6), e], { sides: 3, cap: 'none', radius: () => 0.012, paint: t => m.flex(h * 0.2, t, ph).ink(C.hair(0.5), 0.7).glow() }); m.flex(h * 0.2, 1, ph); turned(m, e, UP, 0.05, PROFILES.drop, { sides: 7, paint: v => m.skin(0.7, 0.7).ink(C.moss(0.7 + 0.3 * v), 0.8).glow(pal.glow, 0.8 * lit) }) }
  // A pad of moss under it all.
  for (let i = 0, n = ctx.count(40); i < n; i++) { const a = rng.range(0, TAU), q = Math.sqrt(rng.next()) * 0.55, p = spot(a, q); m.root(p, UP, true); turned(m, p, norm(add(UP, mul(rng.dir(), 0.4))), 0.012, [[1, 0], [0.7, 3], [1.3, 5], [0, 6.5]], { sides: 3, paint: v => m.flex(0.02, v, i * 0.1).ink(C.moss(0.2 + 0.6 * v), 0.5 + 0.5 * v) }) }
  m.flex(0).at()
}
export const wyrmOptions = (rng, g = {}) => ({ ferns: rng.int(3, 7), caps: rng.int(1, 4), bulbs: rng.int(2, 5), cap: { ...capOptions(rng, g), fringe: 0, rim: 'none', top: 'plain' }, end: rng.weighted({ hook: 2, hand: 2, mixed: 1.5 }) })
export const wyrmOpts = ctx => ctx.once('wyrm', rng => wyrmOptions(rng, ctx.g))
ORGANS.garden = (ctx, m, f, R, tip) => garden(ctx, m, f, R, wyrmOpts(ctx), tip?.bed, tip?.round, tip?.axis)

// ---------------------------------------------------------------- forms

const still = (sk, k = 0.25) => { for (const l of sk.limbs) for (const n of l.nodes) n.flex *= k; for (const t of sk.tips) t.flex = (t.flex ?? 0) * k; return sk }
/** A root along given control points, as one limb: radius r0 -> r1. */
function root(G, rng, ctrl, r0, r1, depth = 0, tip = false) {
  const pts = curve(ctrl, 16), ph = rng.next(), nodes = []; let s = 0
  pts.forEach((p, i) => { if (i) s += len(sub(p, pts[i - 1])); nodes.push({ p, r: mix(r0, r1, i / (pts.length - 1)), len: s, phase: ph, u: i / (pts.length - 1) }) })
  const limb = { nodes, depth }; G.limbs.push(limb)
  limb.dir = norm(sub(pts[pts.length - 1], pts[pts.length - 2]))
  if (tip) G.tips.push({ limb, node: nodes[nodes.length - 1], p: nodes[nodes.length - 1].p, dir: limb.dir, r: r1, depth })
  return limb
}
/** One arch from ground point a to ground point b, apex height h, with a sideways lean. */
const arch = (a, b, h, lean, r) => { const m1 = mix(a[0], b[0], 0.5), m3 = mix(a[2], b[2], 0.5), d = norm(sub(b, a)), s = [-d[2], 0, d[0]]; return [[a[0], -r * 0.15, a[2]], [a[0], h * 0.2, a[2]], add(mad(a, d, len(sub(b, a)) * 0.1), [0, h * 0.6, 0]), add([m1, h, m3], mul(s, lean)), add(mad(b, d, -len(sub(b, a)) * 0.1), [0, h * 0.6, 0]), [b[0], h * 0.2, b[2]], [b[0], -r * 0.15, b[2]]] }
/** A free end: rise from the ground at p and curl into a hook, or open into fingers. */
function riser(G, rng, p, dir, h, r, kind) {
  const side = norm(cross(UP, dir)), base = [[p[0], -r * 0.15, p[2]], add(p, [0, h * 0.25, 0]), add(mad(p, dir, h * 0.15), [0, h * 0.6, 0]), add(mad(p, dir, h * 0.25), [0, h * 0.9, 0])]
  if (kind === 'hook') { // a crozier: the end rolls up on itself, tighter and tighter
    const c = add(mad(p, dir, h * 0.25), [0, h * 0.9, 0]), ctrl = [...base]; let a = 0, rad = h * 0.22
    for (let i = 1; i <= 9; i++) { a += 0.75; rad *= 0.84; ctrl.push(add(c, add(mul(dir, Math.sin(a) * rad * 1.2), [0, (1 - Math.cos(a)) * rad * 0.9 - rad * 0.2 + h * 0.06, 0]))) }
    return root(G, rng, ctrl, r, r * 0.12, 0, true)
  }
  const stem = root(G, rng, base, r, r * 0.85), e = stem.nodes[stem.nodes.length - 1], k = rng.int(4, 6), cup = rng.range(0.2, 0.7)
  for (let i = 0; i < k; i++) { // fingers splay from the palm and curl back a little, like a hand held open
    const a = (i / (k - 1) - 0.5) * rng.range(2.2, 3), d = norm(add(add(mul(UP, 1.1), mul(side, Math.sin(a) * 1.1)), mul(dir, Math.cos(a) * 0.9 - 0.3))), L = h * rng.range(0.28, 0.45) * (i === 0 ? 0.75 : 1)
    const c1 = mad(e.p, d, L * 0.45), c2 = add(mad(c1, d, L * 0.35), mul(norm(sub(c1, mad(e.p, dir, -h * 0.3))), L * cup * 0.3)), c3 = add(mad(c2, d, L * 0.25), mul(dir, -L * cup * 0.25))
    root(G, rng, [mad(e.p, d, -e.r * 0.3), c1, c2, c3], e.r * 0.48, e.r * 0.14, 1, true)
  }
  return stem
}

/** A serpent: one root weaving in and out of the soil in arches, rising at the end. */
FORMS.wyrm = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth, n = clamp(Math.round(g.arms * 0.6), 2, 4), end = rng.weighted({ hook: 1, hand: 1 })
  let a = rng.range(0, TAU), p = [0, 0, 0], k = 1
  for (let i = 0; i < n; i++) {
    const span = H * rng.range(0.55, 0.85) * k, b = [p[0] + Math.cos(a) * span, 0, p[2] + Math.sin(a) * span]
    root(G, rng, arch(p, b, H * rng.range(0.55, 1) * k, span * rng.range(-0.25, 0.25), r * k), r * k, r * k * 0.9)
    p = mad(b, [Math.cos(a), 0, Math.sin(a)], r * k * 1.2); a += rng.range(-0.8, 0.8); k *= 0.84
  }
  riser(G, rng, p, [Math.cos(a), 0, Math.sin(a)], H * 0.9 * k, r * k, end)
  return still(G.done())
}

/** A gate: great arches crossing over one another, a free end or two among them. */
FORMS.rootgate = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth, n = clamp(Math.round(g.arms * 0.5), 2, 4), a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) { const a = a0 + i / n * Math.PI + rng.range(-0.2, 0.2), span = H * rng.range(0.7, 1.1), c = [rng.range(-0.1, 0.1) * H, 0, rng.range(-0.1, 0.1) * H], d = [Math.cos(a), 0, Math.sin(a)], s = rng.range(0.75, 1); root(G, rng, arch(mad(c, d, -span / 2), mad(c, d, span / 2), H * rng.range(0.6, 1) * s, span * rng.range(-0.2, 0.2), r * s), r * s, r * s) }
  for (let i = 0, k = rng.int(1, 2); i < k; i++) { const a = rng.range(0, TAU), q = H * rng.range(0.3, 0.55), p = [Math.cos(a) * q, 0, Math.sin(a) * q]; riser(G, rng, p, [-Math.cos(a), 0, -Math.sin(a)], H * rng.range(0.6, 0.9), r * 0.75, rng.weighted({ hook: 1, hand: 1 })) }
  return still(G.done())
}

/** A crown: free roots rising from a ring and leaning out, each ending in a hook or a hand. */
FORMS.rootcrown = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth * 0.85, n = clamp(Math.round(g.arms * 0.8), 3, 6), ring = H * mix(0.15, 0.35, g.spread), kind = rng.weighted({ hook: 1, hand: 1, mixed: 1 })
  for (let i = 0; i < n; i++) { const a = i / n * TAU + rng.range(-0.3, 0.3), p = [Math.cos(a) * ring, 0, Math.sin(a) * ring], s = rng.range(0.65, 1); riser(G, rng, p, [Math.cos(a), 0, Math.sin(a)], H * s, r * s, kind === 'mixed' ? (i % 2 ? 'hook' : 'hand') : kind) }
  return still(G.done())
}
