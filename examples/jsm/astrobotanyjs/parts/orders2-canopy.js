// Wingseeds, fanwoods and wheelwoods: canopy trees whose foliage is something else. Glassy seed wings in pairs and propellers,
// pleated gold fans on knobbed spurs, and stacks of spoked wheels on candelabra arms.
import { add, clamp, cross, curve, dot, frame, GOLDEN, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { fbm, noise } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from './stems.js'
import { ride } from './ride.js'
import { arcPts, blade, limbOf, mixc, repivot, shade, stemTube } from './orders2.js'

const UP = [0, 1, 0], DOWN = [0, -1, 0]
const out = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]
const across = a => norm([Math.sin(a), 0, -Math.cos(a)])
const bark = (ctx, m, sk, { ridges = 7, deep = 0.06, tone = 0 } = {}) => { m.skin(0.2, 0.4); for (const l of sk.limbs) limbTube(ctx, m, l, { sides: l.depth > 1 ? 7 : l.depth ? 11 : 18, dense: l.depth ? 2 : 3, section: (a, t) => 1 + deep * Math.cos(a * ridges + t * 3), color: (t, T, a) => shade(ctx.pal.stemAt(clamp(T * 0.9 + tone)), 0.8 + 0.25 * Math.cos(a * ridges + t * 3)) }) }

// ---------- Wingseed ----------
export const wingLook = r => ({ kind: r.weighted({ pair: 4, propeller: 2 }), blades: r.int(3, 5), spread: r.range(0.9, 2.4), long: r.range(1.7, 2.5), camber: r.range(0.1, 0.3), pitch: r.range(0.2, 0.6), veins: r.int(5, 9), bunch: r.int(3, 7) })

/** One glassy wing from the seed at p along d, face n: a thick lit leading vein and finer veins fanning back to the trailing edge. */
function wing(ctx, m, p, d, n, L, W, o, side) {
  const pal = ctx.pal, x = mul(norm(cross(d, n)), side)
  surface(m, ctx.k(6, 3), ctx.k(9, 4), (u, v) => { const w = W * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.08)) ** 0.4 * (0.22 + 0.78 * v ** 0.7), z = o.camber * Math.sin(Math.PI * u) * w + o.pitch * v * (u - 0.2) * w * 0.8; return add(add(p, mul(d, v * L)), add(mul(x, u * w), mul(n, z))) }, {
    thin: true, paint: (u, v) => { const lead = 1 - smooth(0, 0.14, u), vein = Math.abs(Math.sin(Math.PI * (u * o.veins - (1 - v) * 2.2))) ** 24 * (1 - lead); m.skin(0.95, 0.9, 0.4).ink(mixc(mixc(mixc(pal.discAt(0.55 + v * 0.3), pal.rim, 0.35), pal.backAt(0.1), lead * 0.85), pal.backAt(0.25), vein * 0.55), 0.75 + 0.25 * v).glow(pal.glow, (lead * 0.45 + vein * 0.45) * ctx.lit) },
  })
}

/** A samara or a propeller hanging from p on a short stalk, drawn inside the caller's ride(). */
function samara(ctx, m, p, d, L, o, ph) {
  const pal = ctx.pal, rng = ctx.rng, seedR = L * 0.12, s = mad(p, d, L * 0.25)
  tube(m, [p, mad(mad(p, d, L * 0.12), DOWN, L * 0.02), s], { sides: 3, cap: 'none', radius: () => L * 0.02, paint: () => m.skin(0.3, 0.4).ink(pal.stemAt(0.8)).glow() })
  if (o.kind === 'pair') {
    const n = norm(cross(d, rng.dir())), b = perp(n)
    for (const k of [-1, 1]) { const w = norm(add(mul(d, Math.cos(o.spread / 2)), mul(norm(cross(n, d)), k * Math.sin(o.spread / 2)))); turned(m, s, w, seedR, PROFILES.drop, { sides: ctx.sides(6), section: a => 1 + 0.15 * Math.cos(a * 4), paint: v => m.skin(0.4, 0.6).ink(pal.nubAt(0.3 + v * 0.4)).glow(pal.glow2, 0.25 * ctx.lit) }); wing(ctx, m, mad(s, w, seedR * 1.6), w, n, L, L / o.long, o, k) }
  } else {
    const ax = d, x0 = perp(ax), z0 = cross(ax, x0)
    turned(m, mad(s, ax, -seedR), ax, seedR, PROFILES.ball, { sides: ctx.sides(7), paint: v => m.skin(0.4, 0.6).ink(pal.nubAt(0.3 + v * 0.4)).glow(pal.glow2, 0.3 * ctx.lit) })
    for (let j = 0; j < o.blades; j++) { const a = j / o.blades * TAU, r = norm(add(add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), mul(ax, -0.45))), n = norm(add(ax, mul(norm(cross(r, ax)), o.pitch))); wing(ctx, m, mad(s, r, seedR), r, n, L * 0.8, L * 0.8 / o.long * 1.2, o, 1) }
  }
}

export function wingseed(ctx, m) {
  const { rng, g, pal, height: H } = ctx, o = ctx.once('wing', wingLook), plan = ctx.once('plan', r => r.weighted({ dome: 3, layered: 3, vase: 2, weeping: 2 })), a0 = rng.range(0, TAU)
  const G = new Grower(rng.fork('form')), r = H * g.girth
  if (plan === 'layered') {
    const trunk = G.limb([0, 0, 0], out(a0, g.lean * 0.3), H * 0.85, { r0: r, r1: r * 0.25, steps: 16, wander: 0.3, flare: 0.6 }), rows = rng.int(3, 4)
    for (let j = 0; j < rows; j++) { const t = mix(0.3, 0.92, j / (rows - 1)), f = G.at(trunk, t), n = rng.int(3, 5), az = rng.range(0, TAU); for (let i = 0; i < n; i++) { const a = az + i / n * TAU, b = G.limb(f.p, out(a, 1.3), H * mix(0.45, 0.2, t) * rng.range(0.85, 1.15), { r0: f.r * 0.55, r1: f.r * 0.12, steps: 8, wander: 0.3, rise: 0.1, depth: 1, from: f }); for (let k = 0; k < 2; k++) { const q = G.at(b, rng.range(0.4, 0.85)); G.limb(q.p, norm(add(q.dir, mul(across(a), rng.sign() * 0.8))), H * rng.range(0.1, 0.18), { r0: q.r * 0.6, r1: q.r * 0.2, steps: 5, wander: 0.3, depth: 2, from: q }) } } }
  } else {
    const split = plan === 'vase' ? 0.25 : plan === 'weeping' ? 0.55 : 0.4, trunk = G.limb([0, 0, 0], out(a0, g.lean * 0.3), H * split, { r0: r, r1: r * 0.75, steps: 10, wander: 0.3, flare: 0.6, tip: false }), e = trunk.nodes[trunk.nodes.length - 1], n = rng.int(4, 6)
    for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.3, 0.3), tilt = plan === 'vase' ? rng.range(0.3, 0.55) : plan === 'weeping' ? rng.range(0.8, 1.1) : rng.range(0.55, 0.95), b = G.limb(e.p, out(a, tilt), H * (plan === 'weeping' ? 0.45 : 0.42) * rng.range(0.8, 1.1), { r0: e.r * 0.6, r1: e.r * 0.2, steps: 10, wander: 0.4, rise: plan === 'weeping' ? 0 : 0.25, bend: plan === 'weeping' ? [across(a), 1.6] : undefined, depth: 1, from: e }); for (let k = 0; k < 3; k++) { const q = G.at(b, rng.range(0.35, 0.9)); G.limb(q.p, norm(add(q.dir, add(mul(rng.dir(), 0.9), [0, plan === 'weeping' ? -0.4 : 0.3, 0]))), H * rng.range(0.14, 0.24), { r0: q.r * 0.6, r1: q.r * 0.2, steps: 6, wander: 0.4, depth: 2, from: q }) } }
  }
  const sk = G.done(); bark(ctx, m, sk, { ridges: 6, deep: 0.05 })
  // Bunches of wings at the tips and along the outer limbs, hanging and turning.
  const sites = []; for (const l of sk.limbs) if (l.depth) l.nodes.forEach((q, i) => { if (i > l.nodes.length * 0.4 && (i % 2 === 0 || i === l.nodes.length - 1)) sites.push(q) })
  const want = ctx.count(Math.round(55 * g.bunches)), step = Math.max(1, sites.length / want), L = H * g.wingSize
  for (let f = rng.range(0, step); f < sites.length; f += step) {
    const q = sites[Math.floor(f)], n = rng.int(2, o.bunch), ph = q.phase + f * 0.01
    m.at().bind(q.flex, q.phase)
    ride(m, p => [L * 0.6, clamp(Math.hypot(p[0] - q.p[0], p[1] - q.p[1], p[2] - q.p[2]) / (L * 1.4)), ph], () => { m.at().root(q.p, DOWN); m.held = true; for (let k = 0; k < n; k++) samara(ctx, m, q.p, norm(add(DOWN, mul(rng.dir(), 0.7))), L * rng.range(0.8, 1.15), o, ph); m.held = false })
  }
  m.at()
}

// ---------- Fanwood ----------
export const fanLook = r => ({ span: r.range(1.6, 2.6), notch: r.range(0.15, 0.6), pleats: r.int(9, 16), pleat: r.range(0.03, 0.07), wave: r.range(0, 0.06), fans: r.int(4, 7), chichi: r.range(0.3, 1), seeds: r.range(0, 0.4) })

/** A pleated fan on its petiole: F at the petiole's end, y outwards, z its face. */
function fan(ctx, m, F, L, o, ph) {
  const pal = ctx.pal, sd = ctx.rng.range(0, 9)
  m.at(F, L)
  surface(m, ctx.k(22, 10), ctx.k(7, 4), (u, v) => { const th = (u - 0.5) * o.span, e = 1 - o.notch * Math.exp(-th * th * 40) + o.wave * Math.sin(th * 23 + sd), r = v * e, z = o.pleat * v * Math.abs(Math.sin(th * o.pleats)) * 2 + 0.12 * v * v; return [Math.sin(th) * r, Math.cos(th) * r, z] }, {
    thin: true, paint: (u, v) => { const th = (u - 0.5) * o.span, vein = Math.abs(Math.cos(th * o.pleats * 2)) ** 18, fold = Math.abs(Math.sin(th * o.pleats)); m.flex(0.25, v, ph + u * 0.1).skin(0.85, 0.5, 0.15).ink(mixc(pal.discAt(0.25 + v * 0.6), pal.rim, smooth(0.85, 1, v) * 0.6), 0.65 + 0.35 * fold).glow(pal.glow, (vein * v * 0.7 + smooth(0.9, 1, v) * 0.3) * ctx.lit) },
  })
  m.at()
}

export function fanwood(ctx, m) {
  const { rng, g, pal, height: H } = ctx, o = ctx.once('fan', fanLook), plan = ctx.once('plan', r => r.weighted({ spire: 3, broad: 3, sentinel: 2, pendulous: 2 })), a0 = rng.range(0, TAU)
  const G = new Grower(rng.fork('form')), r = H * g.girth
  if (plan === 'spire' || plan === 'sentinel') {
    const trunk = G.limb([0, 0, 0], out(a0, g.lean * 0.2), H, { r0: r, r1: r * 0.18, steps: 18, wander: 0.25, flare: 0.5 }), n = rng.int(9, 15)
    for (let i = 0; i < n; i++) { const t = mix(0.22, 0.92, (i + 0.5) / n), f = G.at(trunk, t), a = a0 + i * GOLDEN; G.limb(f.p, out(a, plan === 'sentinel' ? rng.range(0.3, 0.5) : rng.range(0.9, 1.25)), H * (plan === 'sentinel' ? 0.3 : 0.38) * (1.15 - t * 0.75) * rng.range(0.8, 1.2), { r0: f.r * 0.5, r1: f.r * 0.15, steps: 8, wander: 0.5, rise: plan === 'sentinel' ? 0.3 : 0.15, depth: 1, from: f }) }
  } else {
    const trunk = G.limb([0, 0, 0], out(a0, g.lean * 0.3), H * 0.38, { r0: r, r1: r * 0.75, steps: 10, wander: 0.4, flare: 0.8, tip: false }), e = trunk.nodes[trunk.nodes.length - 1], n = rng.int(3, 5)
    for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.4, 0.4), b = G.limb(e.p, out(a, plan === 'pendulous' ? 0.9 : rng.range(0.55, 1)), H * rng.range(0.4, 0.55), { r0: e.r * 0.6, r1: e.r * 0.2, steps: 10, wander: 0.7, rise: plan === 'pendulous' ? -0.2 : 0.2, bend: plan === 'pendulous' ? [across(a), 1.5] : undefined, depth: 1, from: e }); for (let k = 0; k < 3; k++) { const q = G.at(b, rng.range(0.3, 0.85)); G.limb(q.p, norm(add(q.dir, mul(rng.dir(), 0.9))), H * rng.range(0.15, 0.28), { r0: q.r * 0.6, r1: q.r * 0.2, steps: 6, wander: 0.6, rise: plan === 'pendulous' ? -0.5 : 0.1, depth: 2, from: q }) } }
  }
  const sk = G.done(); bark(ctx, m, sk, { ridges: 9, deep: 0.08 })
  // Old limbs grow stalactites of wood from their undersides.
  if (plan === 'broad' || plan === 'pendulous') for (const l of sk.limbs) { if (l.depth !== 1 || !rng.chance(o.chichi)) continue; const f = G.at(l, rng.range(0.15, 0.45)), len = Math.min(f.p[1] * 0.7, H * rng.range(0.1, 0.24)); m.at(); limbTube(ctx, m, limbOf(arcPts(mad(f.p, DOWN, f.r * 0.5), DOWN, len, 8, { wob: 0.05, q: f.len }), { r0: f.r * 0.85, r1: f.r * 0.15, f0: f.len / sk.length, f1: f.len / sk.length + 0.05, ph: f.phase, taper: 0.7 }), { sides: 10, section: (a, t) => 1 + 0.2 * noise(Math.cos(a) * 2, t * 6, f.len * 9), color: (t, T) => shade(pal.stemAt(0.35), 0.9 + t * 0.2) }) }
  // Spurs: knobbed stubs ringed with old scars, each holding a little bunch of fans.
  const spurs = []; for (const l of sk.limbs) if (l.depth) l.nodes.forEach((q, i) => { if (i > 1 && i % 2 === 0) spurs.push({ l, q, i }) })
  const want = ctx.count(Math.round(95 * g.spurs)), step = Math.max(1, spurs.length / want), L = H * g.fanSize
  for (let f = rng.range(0, step); f < spurs.length; f += step) {
    const { l, q, i } = spurs[Math.floor(f)], dir = norm(sub(q.p, l.nodes[i - 1].p)), side = norm(cross(dir, rng.dir())), sd = norm(add(add(side, [0, 0.9, 0]), mul(dir, 0.3))), sl = H * rng.range(0.012, 0.025), base = mad(q.p, side, q.r * 0.6), tip = mad(base, sd, sl), ph = q.phase + f * 0.013
    m.at().bind(q.flex, q.phase)
    // The spur is bark, stem with the limb. Its fans and their petioles are one body pivoting on the spur's tip, their swing laid over
    // them by distance from it, so crossing fans and the petioles they sit on move as one.
    m.at().root(base, sd, false).held = true
    turned(m, base, sd, sl / 2.2, [[1, 0], [1.15, 0.3], [0.9, 0.5], [1.1, 0.8], [0.85, 1.1], [1.05, 1.4], [0.8, 1.8], [0.6, 2.2]], { sides: ctx.sides(7), paint: v => m.flex(0).skin(0.2, 0.4).ink(shade(pal.stemAt(0.6), 0.75 + v * 0.3)).glow() }); m.held = false
    const from = m.n
    ride(m, p => [L * 0.25, clamp(Math.hypot(...sub(p, tip)) / (L * 1.8)), ph], () => {
      for (let k = 0, n = rng.int(2, o.fans); k < n; k++) {
        const a = k / n * TAU + rng.range(-0.3, 0.3), pd = norm(add(sd, out(a, 1.1))), pl = L * rng.range(0.5, 0.9), e = mad(mad(tip, pd, pl), DOWN, pl * 0.15)
        m.at(); tube(m, [tip, mad(tip, pd, pl * 0.6), e], { sides: 3, cap: 'none', radius: () => L * 0.015, paint: t => m.ink(pal.stemAt(0.85)).glow() })
        const y = norm(add(pd, [0, -0.15, 0])), z = norm(sub(UP, mul(y, dot(UP, y)))), F = { o: e, y, z, x: cross(y, z) }
        fan(ctx, m, F, L * rng.range(0.8, 1.15), o, ph + k * 0.07)
      }
    })
    repivot(m, from, () => [tip, sd])
    // Seeds hang on stalks that are stem; each seed beats about the point where it hangs.
    if (rng.chance(o.seeds)) for (const s of [-1, 1]) { const e = add(mad(tip, DOWN, L * 0.7), mul(side, s * L * 0.2)); stemTube(m, [tip, mad(tip, side, s * L * 0.1), e], { sides: 3, cap: 'none', radius: () => L * 0.012, paint: t => m.flex(L * 0.3, t * 0.6, ph).ink(pal.stemAt(0.8)).glow() }); m.flex(L * 0.3, 0.7, ph); turned(m, mad(e, DOWN, L * 0.02), DOWN, L * 0.11, PROFILES.ball, { sides: ctx.sides(9), paint: v => m.skin(0.5, 0.8).ink(mixc(pal.tip, pal.nubAt(0.4), v * 0.5)).glow(pal.glow2, 0.4 * ctx.lit) }) }
  }
  m.at()
}

// ---------- Wheelwood ----------
export const wheelLook = r => ({ spokes: r.int(24, 44), rim: r.chance(0.6), stack: r.int(2, 4), arch: r.range(-0.15, 0.25), hub: r.range(0.22, 0.32), leaves: r.int(5, 8) })

/** One wheel: a domed hub ringed with carpels, spokes out to lit beads, sometimes a fine rim joining them. Each spoke's rhythm is its angle, so light chases round. */
function wheel(ctx, m, F, R, o, flex0) {
  const pal = ctx.pal, n = Math.round(ctx.count(o.spokes) * (o.share ?? 1)) + 4, hr = R * o.hub, a0 = ctx.rng.range(0, TAU)
  m.at(F, R)
  // The hub is a lens, shallow underneath, so from below it is closed round the stalk that goes into it.
  surface(m, ctx.k(20, 10), ctx.k(9, 5), (u, v) => { const a = u * TAU, b = (v - 1 / 3) * 0.75 * Math.PI; return [Math.cos(a) * Math.cos(b) * o.hub, Math.sin(b) * o.hub * (b < 0 ? 0.25 : 0.6), Math.sin(a) * Math.cos(b) * o.hub] }, { loop: true, paint: (u, v) => { const w = clamp(v * 1.5 - 0.5); m.flex(0.02, 0, u).skin(0.45, 0.6).ink(mixc(pal.throat, pal.discAt(0.5), w), 0.6 + 0.4 * w).glow(pal.glow, w * 0.4 * ctx.lit) } })
  for (let i = 0, k = Math.max(5, ctx.count(10)); i < k; i++) { const a = i / k * TAU; turned(m, [Math.cos(a) * o.hub * 0.65, o.hub * 0.4, Math.sin(a) * o.hub * 0.65], [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 0.05, PROFILES.bead, { sides: 5, paint: v => m.flex(0.03, 0.2, i / k).ink(pal.nubAt(0.3 + v * 0.5)).glow(pal.glow2, v * 0.4 * ctx.lit) }) }
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * TAU, c = Math.cos(a), s = Math.sin(a), pts = Array.from({ length: 6 }, (_, j) => { const t = j / 5, r = mix(o.hub * 0.9, 1, t); return [c * r, o.hub * 0.25 + o.arch * Math.sin(Math.PI * t * 0.8) + (j === 5 ? 0 : 0), s * r] })
    tube(m, pts, { sides: 3, cap: 'none', radius: t => 0.012 * (1.2 - t * 0.5), paint: t => m.flex(0.12, t, a / TAU).skin(0.5, 0.5).ink(pal.threadAt(t * 0.8)).glow(pal.glow, t * 0.2 * ctx.lit) })
    turned(m, mad(pts[5], [c, 0, s], -0.02), [c, 0.3, s], 0.035, PROFILES.drop, { sides: ctx.sides(5), paint: () => m.flex(0.12, 1, a / TAU).skin(0.7, 0.8).ink(pal.tip).glow(pal.glow2, 0.85 * ctx.lit) })
  }
  if (o.rim) { const N = ctx.k(48, 16); tube(m, Array.from({ length: N + 1 }, (_, j) => { const a = j / N * TAU; return [Math.cos(a), o.hub * 0.25 + o.arch * Math.sin(Math.PI * 0.8), Math.sin(a)] }), { sides: 4, cap: 'none', radius: () => 0.01, paint: t => m.flex(0.12, 1, t).skin(0.7, 0.8).ink(pal.rim).glow(pal.glow2, 0.55 * ctx.lit) }) }
  m.at()
}

/** A stack of wheels at the end of an arm, smaller going up, with a whorl of glossy leaves under it. */
function stack(ctx, m, p, d, R, o, q, ph) {
  const pal = ctx.pal, rng = ctx.rng, n = Math.max(1, o.stack - (o.crowded ? 1 : 0)), sp = R * 0.55, top = mad(p, d, sp * (n - 0.4))
  m.at().bind(q.flex, q.phase); limbTube(ctx, m, limbOf([p, mad(p, d, sp * n * 0.5), top], { r0: R * 0.06, r1: R * 0.035, f0: q.flex, f1: q.flex + 0.04, ph: q.phase }), { sides: 7, dense: 2 })
  // The whorl of leaves under the stack shares one pivot, so their crossing bases beat as one.
  for (let k = 0, kk = Math.max(3, Math.round(o.leaves * Math.max(0.5, Math.sqrt(ctx.detail)))); k < kk; k++) {
    const a = k / kk * TAU + rng.range(-0.2, 0.2), e = norm(add(out(a, 1.25), mul(d, 0.1))), L = R * rng.range(1.1, 1.5), pts = arcPts(mad(p, d, -R * 0.1), e, L, ctx.k(9, 4), { axis: across(a), turn: -0.6 })
    m.at().root(p, d).bind(q.flex, q.phase); blade(ctx, m, pts, UP, v => L * 0.2 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) ** 0.8 * (1 + 0.06 * Math.sin(v * 40)), { cup: 0.2, veins: 8, flex: L * 0.12, phase: ph + k / kk, glow: 0.3, soft: 0.45, along: [0.2, 1] })
  }
  for (let i = 0; i < n; i++) { m.bind(q.flex + 0.04, q.phase); wheel(ctx, m, frame(mad(p, d, sp * (i + 0.3)), d), R * (1 - i * 0.18), o, q.flex) }
}

export function wheelwood(ctx, m) {
  const { rng, g, pal, height: H } = ctx, o = ctx.once('wheel', wheelLook), plan = ctx.once('plan', r => r.weighted({ candelabra: 4, pagoda: 3, spiral: 2 })), a0 = rng.range(0, TAU)
  const G = new Grower(rng.fork('form')), r = H * g.girth, R = H * g.wheel, ends = []
  if (plan === 'candelabra') {
    // Arms leave the trunk, then turn straight up like candles; some fork again.
    const trunk = G.limb([0, 0, 0], out(a0, g.lean * 0.2), H * rng.range(0.28, 0.4), { r0: r, r1: r * 0.8, steps: 10, wander: 0.2, flare: 0.7, tip: false }), e = trunk.nodes[trunk.nodes.length - 1], n = rng.int(2, 4), flat = rng.chance(0.4)
    const candle = (from, a, reach, rise, rad, depth) => {
      const side = across(a), b = G.limb(from.p, out(a, 1.35), reach, { r0: rad, r1: rad * 0.8, steps: 6, wander: 0.1, bend: [side, 1.5], depth, from })
      const q = b.nodes[b.nodes.length - 1], up = G.limb(q.p, norm(add(b.dir, [0, 1.5, 0])), rise, { r0: q.r, r1: q.r * 0.6, steps: 8, wander: 0.15, rise: 1.2, depth: depth + 1, from: q })
      if (depth === 1 && rng.chance(0.6)) { const f = G.at(up, rng.range(0.15, 0.4)); for (const s of [-1, 1]) candle(f, a + s * (flat ? Math.PI / 2 : rng.range(0.6, 1.2)), reach * 0.45, rise * 0.55, f.r * 0.7, 3) ; G.bare(up) }
    }
    for (let i = 0; i < n; i++) candle(e, a0 + (flat ? i * Math.PI : i / n * TAU + rng.range(-0.3, 0.3)), H * rng.range(0.14, 0.24), H * rng.range(0.25, 0.4), e.r * 0.65, 1)
  } else if (plan === 'pagoda') {
    const trunk = G.limb([0, 0, 0], out(a0, g.lean * 0.15), H * 0.92, { r0: r, r1: r * 0.3, steps: 16, wander: 0.15, flare: 0.6 }), rows = rng.int(3, 4)
    for (let j = 0; j < rows; j++) { const t = mix(0.32, 0.8, j / Math.max(1, rows - 1)), f = G.at(trunk, t), n = rng.int(3, 5), az = rng.range(0, TAU); for (let i = 0; i < n; i++) { const a = az + i / n * TAU; G.limb(f.p, out(a, 1.2), H * mix(0.3, 0.14, t), { r0: f.r * 0.45, r1: f.r * 0.25, steps: 6, wander: 0.15, rise: 0.9, depth: 1, from: f }) } }
  } else {
    const trunk = G.limb([0, 0, 0], out(a0, g.lean * 0.2), H * 0.9, { r0: r, r1: r * 0.35, steps: 18, wander: 0.25, flare: 0.6 }), n = rng.int(7, 12)
    for (let i = 0; i < n; i++) { const t = mix(0.28, 0.9, (i + 0.5) / n), f = G.at(trunk, t), a = a0 + i * GOLDEN; G.limb(f.p, out(a, 1.0), H * mix(0.22, 0.1, t), { r0: f.r * 0.4, r1: f.r * 0.25, steps: 6, wander: 0.15, rise: 1.0, depth: 1, from: f }) }
  }
  const sk = G.done(); bark(ctx, m, sk, { ridges: 5, deep: 0.04 })
  o.crowded = sk.tips.length > 12; o.share = Math.min(1, Math.sqrt(20 / (sk.tips.length * o.stack)))
  sk.tips.forEach((t, i) => { const k = t.depth === 0 ? 1.1 : plan === 'spiral' || plan === 'pagoda' ? mix(1, 0.6, t.p[1] / H) : 1; stack(ctx, m, t.p, norm(add(t.dir, [0, 1.5, 0])), R * k * rng.range(0.85, 1.1), o, t.node, i / sk.tips.length) })
  m.at()
}
