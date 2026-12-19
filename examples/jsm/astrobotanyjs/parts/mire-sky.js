// Sky growers: vines that climb nothing, and kelp that floats in the air on gas bags.
import { add, clamp, cross, curve, dot, frame, GOLDEN, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { cells, fbm, noise } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { COVERS } from './covers.js'
import { ORGANS } from './organs.js'
import { limbTube } from './stems.js'
import { flat, KINDS, limbOf, nodeAt, out, UP, walk } from './mire.js'
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

const DOWN = [0, -1, 0]

// ---------------------------------------------------------------- skyvines

export const vineOptions = rng => ({ leaf: rng.range(0.055, 0.09), lobed: rng.chance(0.3), every: rng.range(0.045, 0.075), lantern: rng.range(0.2, 0.45), tendril: rng.range(0.25, 0.5), bell: rng.chance(0.35), glow: rng.range(0.35, 0.7), vein: rng.pick(['top', 'rim', 'thread']), seed: rng.range(0, 99) })

/** A heart-shaped leaf with palmate veins, on a petiole, hanging from p. side picks which way it leans. */
function heartLeaf(ctx, m, o, p, dir, side, size, sway) {
  const { pal, rng } = ctx, k = ctx.k(9, 4), Lp = size * 0.45, pd = norm(add(add(mul(side, 1), mul(UP, 0.35)), mul(dir, 0.3))), b = mad(p, pd, Lp)
  const f = norm(add(pd, mul(DOWN, rng.range(0.5, 1.1)))), n = norm(sub(UP, mul(f, dot(UP, f)))), s = cross(n, f), droop = rng.range(0.1, 0.3), tone = rng.range(-0.1, 0.1)
  tube(m, [p, mad(mad(p, pd, Lp * 0.6), UP, Lp * 0.15), b], { sides: 4, radius: () => size * 0.025, cap: 'none', paint: t => m.flex(sway, t * 0.3, sway * 7).ink(pal.leafAt(0.3)).glow() })
  const R = a => size * (0.15 + 0.85 * ((1 + Math.cos(a)) / 2) ** 0.8) * (1 - 0.9 * Math.exp(-(((Math.abs(a) - Math.PI) / 0.28) ** 2))) * (o.lobed ? 1 - 0.28 * Math.abs(Math.sin(a * 2.5)) ** 3 : 1)
  const vein = a => Math.abs(Math.cos(a * 3.5)) ** 40
  surface(m, ctx.k(26, 12), k, (u, v) => { const a = (u - 0.5) * TAU, r = R(a) * v, x = Math.cos(a) * r, y = Math.sin(a) * r; return add(add(add(b, mul(f, x)), mul(s, y)), mul(n, -droop * (x / size) ** 2 * size + 0.06 * size * Math.sin(a) ** 2 * v - 0.012 * size * vein(a) * v)) }, {
    thin: true, paint: (u, v) => { const a = (u - 0.5) * TAU, w = vein(a) * smooth(0.1, 0.3, v) * (1 - v * 0.6); m.flex(sway, 0.3 + 0.7 * v, sway * 7).skin(0.6, 0.45).ink(pal.leafAt(0.18 + 0.4 * v + tone).map((c, i) => mix(c, pal[o.vein][i], w * 0.6)), 0.55 + 0.45 * v).glow() },
  })
}
/** A tendril that coils out and back: its helix turns one way, then the other, about a still middle. */
function spring(ctx, m, p, d, L, r, sway) {
  const fs = frames(curve([p, mad(mad(p, d, L * 0.5), UP, L * 0.1), mad(mad(p, d, L), DOWN, L * 0.15)], 60)), turns = ctx.rng.range(3, 5), rc = L * 0.07
  const pts = fs.map((f, i) => { const t = i / (fs.length - 1), w = smooth(0, 0.15, t), a = TAU * turns * (t < 0.5 ? t : 1 - t) * 2; return add(f.o, add(mul(f.x, Math.cos(a) * rc * w), mul(f.z, Math.sin(a) * rc * w))) })
  tube(m, pts, { sides: 4, radius: t => r * (1 - 0.6 * t), cap: 'point', paint: t => m.flex(sway, t, sway * 5).skin(0.4, 0.4).ink(ctx.pal.leafAt(0.4 + 0.3 * t)).glow() })
}

/** Leaves, coiling tendrils and hanging lanterns along vines (limbs of kind liana, or any limb on another plant). */
COVERS.vinery = (ctx, m, sk) => {
  const o = ctx.once('vine', vineOptions), { rng } = ctx, H = ctx.height
  m.at()
  for (const l of sk.limbs) {
    if (l.kind && l.kind !== 'liana') continue
    let L = 0; for (let i = 1; i < l.nodes.length; i++) L += Math.hypot(...sub(l.nodes[i].p, l.nodes[i - 1].p))
    const step = H * o.every * (l.depth ? 1.2 : 1) * (l.sparse ?? 1), n = Math.floor(L / step)
    for (let i = 1; i < n; i++) {
      const t = (i + rng.range(-0.2, 0.2)) / n, q = nodeAt(l, t), x = perp(q.dir), side = norm(add(mul(x, Math.cos(i * 2.6)), mul(cross(q.dir, x), Math.sin(i * 2.6)))), size = H * o.leaf * rng.range(0.75, 1.2) * (1 - 0.35 * t)
      if (q.p[1] < size * 1.1) continue
      m.bind(q.flex, q.phase)
      heartLeaf(ctx, m, o, mad(q.p, side, q.r * 0.8), q.dir, side, size, size * 0.35)
      if (rng.chance(o.tendril)) spring(ctx, m, mad(q.p, side, -q.r * 0.8), norm(add(mul(side, -1), mul(q.dir, 0.4))), size * rng.range(0.9, 1.6), H * 0.0025, size * 0.3)
      if (rng.chance(o.lantern) && q.p[1] > size * 2.4) { const Lp = size * rng.range(0.5, 1.2), e = mad(mad(q.p, side, -q.r), DOWN, Lp), sp = [q.p, mad(mad(q.p, side, -q.r - Lp * 0.2), UP, Lp * 0.1), e]; m.held = true; tube(m, sp, { sides: 4, radius: () => H * 0.002, cap: 'none', paint: t => m.root(t < 0.5 ? lerp3(sp[0], sp[1], t * 2) : lerp3(sp[1], sp[2], t * 2 - 1), UP, false).flex(Lp * 0.5, t, i * 0.1).ink(ctx.pal.stemAt(0.7)).glow() }); m.held = false; lantern(ctx, m, o, frame(e, DOWN), size * rng.range(0.32, 0.45), [Lp * 0.5, 1, i * 0.1]) }
    }
  }
}
/** A lantern hanging along +y of f: a five-ribbed papery husk lit from inside, or an open bell with a lit tongue. sway: [amp, along, phase] it shares with its stalk. */
function lantern(ctx, m, o, f, R, sway) {
  const { pal, lit } = ctx, L = R * 2.4, fx = () => m.flex(...sway)
  m.at(f, 1)
  if (!o.bell) {
    surface(m, ctx.k(30, 12), ctx.k(12, 6), (u, v) => { const a = u * TAU, rib = Math.abs(Math.cos(a * 2.5)), r = R * Math.sin(Math.PI * Math.min(1, v * 0.97 + 0.03) ** 0.75) ** 0.85 * (0.84 + 0.16 * rib ** 0.5); return [Math.cos(a) * r, L * v, Math.sin(a) * r] }, {
      loop: true, paint: (u, v, p) => { const [f1, f2] = cells(p[0] / R * 3 + o.seed, p[1] / R * 2, p[2] / R * 3), net = smooth(0.12, 0.03, f2 - f1), rib = Math.abs(Math.cos(u * TAU * 2.5)) ** 30; fx(); m.skin(0.9, 0.3).ink(pal.backAt(0.45 + 0.4 * v).map((c, i) => mix(c, pal.rim[i], net * 0.5 + rib * 0.4)), 0.7 + 0.3 * v).glow(pal.glow2, (1 - net) * (1 - rib) * smooth(0.15, 0.6, v) * o.glow * lit) },
    })
  } else {
    surface(m, ctx.k(30, 12), ctx.k(10, 5), (u, v) => { const a = u * TAU, r = R * (0.25 + 0.95 * v ** 1.6) * (1 + 0.12 * Math.cos(a * 5) * v), h = L * 0.85 * v; return [Math.cos(a) * r, h - 0.1 * R * Math.cos(a * 5) * v * v, Math.sin(a) * r] }, { loop: true, thin: true, paint: (u, v) => { fx(); m.skin(0.85, 0.4).ink(pal.discAt(0.3 + 0.65 * v), 0.6 + 0.4 * v).glow(pal.glow2, (1 - v) * 0.4 * o.glow * lit) } })
    tube(m, [[0, 0, 0], [0, L * 0.6, 0], [0, L * 1.05, 0]], { sides: 5, radius: t => R * 0.08 * (1 - t * 0.4), paint: t => { fx(); m.skin(0.6, 0.6).ink(pal.threadAt(t)).glow(pal.glow2, t ** 2 * o.glow * lit) } })
    turned(m, [0, L * 1.05, 0], UP, R * 0.16, PROFILES.ball, { sides: 7, paint: () => { fx(); m.ink(pal.tip).glow(pal.glow2, 0.95 * lit) } })
  }
  turned(m, [0, -R * 0.1, 0], UP, R * 0.18, [[0.5, 0], [1, 0.6], [0.6, 1.2], [0, 1.3]], { sides: 6, paint: () => { fx(); m.ink(pal.leafAt(0.4), 0.7).glow() } })
  m.at()
}
/** A lantern at a vine's end, hanging. */
ORGANS.lantern = (ctx, m, f, R, tip) => { const o = ctx.once('vine', vineOptions); lantern(ctx, m, o, f, R, tip?.amp ? [tip.amp, 1, tip.ph] : [R * 0.6, 1, ctx.rng.next()]) }

/** Vines: a rope of a stem with fine spiral grooves. */
KINDS.liana = (ctx, m, l) => { const k = 7, tw = ctx.rng.range(4, 9); m.skin(0.3, 0.45); limbTube(ctx, m, l, { sides: 10, dense: 3, twist: tw, section: a => 1 - 0.08 * Math.abs(Math.sin(a * k / 2)) ** 2, color: (t, T, a) => ctx.pal.stemAt(0.2 + 0.7 * T).map(c => c * (0.82 + 0.18 * Math.abs(Math.cos(a * k / 2)))) }) }
/** A dead mast, bleached and split along its grain. */
KINDS.dead = (ctx, m, l) => {
  const o = ctx.rng.range(0, 99), grey = [0.42, 0.4, 0.37]
  m.skin(0.05, 0.12); limbTube(ctx, m, l, { sides: 16, dense: 3, cap: 'point', section: (a, t) => 1 - 0.1 * smooth(0.3, 0.9, Math.abs(Math.sin(a * 6 + fbm(t * 6 + o, a, 0, 2) * 2))), color: (t, T, a, p) => { const g = Math.abs(Math.sin(a * 6 + fbm(t * 6 + o, a, 0, 2) * 2)); return ctx.pal.thread.map((c, i) => mix(c, grey[i], 0.7) * (0.45 + 0.4 * (1 - smooth(0.6, 0.95, g))) * (0.75 + 0.25 * T)) } })
}

// Body plans. Side shoots end in hanging lanterns: tip size is the lantern's radius.
const shoot = (G, rng, from, H, depth = 1) => { const a = rng.range(0, TAU), L = H * rng.range(0.12, 0.22), pts = walk(from.p, norm(add(out(a, 1.2), mul(from.dir, 0.3))), L, 8, (d, t) => add(d, [0, -0.14 * t, 0])); return limbOf(G, pts, from.r * 0.55, from.r * 0.3, { from, depth, kind: 'liana', tip: DOWN, size: H * rng.range(0.025, 0.035) }) }
/** A vine that holds itself up in a tapering corkscrew, nothing inside it. */
FORMS.vineHelix = (rng, g) => {
  const G = new Grower(rng), H = g.height, turns = rng.range(2.2, 4.2), R0 = H * mix(0.14, 0.26, g.spread), a0 = rng.range(0, TAU), N = 90, sign = rng.sign()
  const pts = Array.from({ length: N + 1 }, (_, i) => { const t = i / N, a = a0 + sign * turns * TAU * t, r = R0 * (1 - 0.6 * t) * (0.15 + 0.85 * smooth(0, 0.08, t)); return [Math.cos(a) * r, H * t, Math.sin(a) * r] })
  const main = limbOf(G, pts, H * g.girth, H * g.girth * 0.3, { kind: 'liana' })
  for (let i = 0, k = Math.round(g.arms * 0.6); i < k; i++) shoot(G, rng, nodeAt(main, mix(0.25, 0.9, (i + rng.next()) / k)), H)
  return G.done()
}
/** A vine that throws itself up in loops, each turned a different way. */
FORMS.vineLoops = (rng, g) => {
  const G = new Grower(rng), H = g.height, strands = rng.chance(0.4) ? 2 : 1
  for (let s = 0; s < strands; s++) {
    const pts = [[s * H * 0.06, 0, 0]]; let p = pts[0], d = norm([rng.range(-0.2, 0.2), 1, rng.range(-0.2, 0.2)]), loops = rng.int(2, 4), ds = H * 0.014
    const push = n => { for (let i = 0; i < n; i++) { p = mad(p, d, ds); pts.push(p) } }
    for (let k = 0; k < loops; k++) {
      push(Math.round(rng.range(14, 26) * (k ? 1 : 1.4))); d = norm(add(d, mul(flat(rng.range(0, TAU)), 0.2)))
      const ax = norm(cross(d, flat(rng.range(0, TAU)))), rl = H * rng.range(0.08, 0.13) * (1 - k * 0.15), n = Math.round(TAU * rl / ds), lat = cross(ax, d)
      for (let i = 0; i < n; i++) { d = norm(rotate(d, ax, TAU / n)); p = add(mad(p, d, ds), mul(ax, ds * 0.18)); pts.push(p) }
      d = norm(add(d, [0, 0.8, 0]))
    }
    for (let i = 0; i < 12; i++) { d = norm(add(d, [0, -0.12, 0])); p = mad(p, d, ds); pts.push(p) }
    const lift = Math.min(0, ...pts.map(q => q[1])); const v = limbOf(G, pts.map(q => [q[0], q[1] - lift, q[2]]), H * g.girth * (s ? 0.75 : 1), H * g.girth * 0.35, { kind: 'liana', tip: DOWN, size: H * 0.035, sparse: 2 })
    for (let i = 0, k = Math.round(g.arms * 0.4); i < k; i++) shoot(G, rng, nodeAt(v, rng.range(0.3, 0.9)), H)
  }
  return G.done()
}
/** A dead, bleached mast with a vine wound round it, thrown out at the top and hanging in lanterns. */
FORMS.vineMast = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth * 3.8, a0 = rng.range(0, TAU), side = [-Math.sin(a0), 0, Math.cos(a0)]
  const trunk = G.limb([0, 0, 0], out(a0, g.lean * 0.2), H * 0.85, { r0: r, r1: r * 0.35, steps: 14, wander: g.wander * 0.5, bend: [side, rng.range(-0.3, 0.3)], flare: g.flare, tip: false }); trunk.kind = 'dead'
  for (let i = 0, k = rng.int(2, 4); i < k; i++) { const f = G.at(trunk, rng.range(0.35, 0.85)), b = G.limb(f.p, norm(add(out(a0 + i * 2.2, 1.0), mul(f.dir, 0.4))), H * rng.range(0.14, 0.3), { r0: f.r * 0.6, r1: f.r * 0.25, steps: 5, wander: 0.4, rise: 0.2, depth: 1, from: f, tip: false }); b.kind = 'dead' }
  const fs = frames(trunk.nodes.map(n => n.p)), turns = rng.range(3, 6), pts = []
  for (let i = 0; i < fs.length; i++) { const t = i / (fs.length - 1); if (t > 0.94) break; const f = fs[i], a = turns * TAU * t, rr = trunk.nodes[i].r * 1.05 + H * g.girth * 0.35; pts.push(add(f.o, add(mul(f.x, Math.cos(a) * rr), mul(f.z, Math.sin(a) * rr)))) }
  const sm = curve(pts, 120), e = sm.at(-1), d = norm(sub(e, sm.at(-4)))
  const tail = walk(e, norm(add(d, [0, 0.6, 0])), H * 0.3, 14, (dd, t) => add(dd, [0, -0.16, 0])), v = limbOf(G, [...sm, ...tail.slice(1)], H * g.girth * 0.55, H * g.girth * 0.25, { kind: 'liana', tip: DOWN, size: H * 0.035 })
  for (let i = 0, k = Math.round(g.arms * 0.5); i < k; i++) shoot(G, rng, nodeAt(v, rng.range(0.35, 0.95)), H)
  return G.done()
}
/** Two or three vines plaited into a rope that rises and bows over at the top. */
FORMS.vineBraid = (rng, g) => {
  const G = new Grower(rng), H = g.height, a0 = rng.range(0, TAU), n = rng.int(2, 3), tw = rng.range(2, 6) * rng.sign(), bow = rng.weighted({ 0.35: 1, 1.4: 1, 2.4: 1, 3.4: 1 }) * rng.range(0.85, 1.15), rb = H * g.girth * rng.range(1.2, 2.6)
  const start = bow > 3 ? 0.3 : 0.45, core = walk([0, 0, 0], out(a0, 0.05), H * (bow < 1 ? 1 : 1.15), 60, (d, t) => t > start ? rotate(d, [-Math.sin(a0), 0, Math.cos(a0)], -bow / 60 / (1 - start)) : d), fs = frames(core)
  for (let s = 0; s < n; s++) {
    const pts = fs.map(f => { const a = s / n * TAU + tw * TAU * f.t, w = rb * (1 + 1.2 * smooth(0.85, 1, f.t)); return add(f.o, add(mul(f.x, Math.cos(a) * w), mul(f.z, Math.sin(a) * w))) })
    const lift = Math.min(0, ...pts.map(q => q[1])), v = limbOf(G, pts.map(q => [q[0], q[1] - lift, q[2]]), H * g.girth, H * g.girth * 0.35, { kind: 'liana', tip: DOWN, size: H * 0.035 })
    for (let i = 0, k = Math.round(g.arms * 0.25); i < k; i++) shoot(G, rng, nodeAt(v, rng.range(0.3, 0.95)), H)
  }
  return G.done()
}

// ---------------------------------------------------------------- driftbladders

export const bladderOptions = rng => ({ shape: rng.weighted({ balloon: 3, fig: 2, lobed: 2, capsule: 1 }), lobes: rng.int(3, 6), ribs: rng.int(6, 14), blades: rng.int(1, 4), bladeLen: rng.range(2, 4.5), veils: rng.int(2, 6), veilLen: rng.range(3, 6.5), threads: rng.int(6, 16), sail: rng.chance(0.25), ruffle: rng.range(0.04, 0.12), glow: rng.range(0.3, 0.6), seed: rng.range(0, 99) })
const BAG = {
  balloon: v => [Math.sin(Math.PI * v) ** 0.9, (1 - Math.cos(Math.PI * v)) * 1.1],
  fig: v => [Math.sin(Math.PI * v) ** 0.8 * (0.55 + 0.5 * v), (1 - Math.cos(Math.PI * v)) * 1.25],
  lobed: v => [Math.sin(Math.PI * v) ** 0.85, (1 - Math.cos(Math.PI * v)) * 1.05],
  capsule: v => [Math.sin(Math.PI * v) ** 0.45 * 0.75, (1 - Math.cos(Math.PI * v)) * 1.6],
}
/** A ribbon that hangs from p and streams downwind: kelp blade (corrugated, leafy) or veil (wide, pale, nearly clear). */
function ribbon(ctx, m, p, outw, down, drift, L, W, ruffle, look, ph) {
  const { pal, lit } = ctx, nv = ctx.k(36, 10), side = norm(cross(outw, down)), wav = ctx.rng.range(0, 6)
  const c = v => add(add(add(p, mul(outw, L * 0.18 * Math.sin(Math.PI * Math.min(1, v * 1.4)))), mul(down, L * v * 0.85)), add(mul(drift, L * v * v * 0.55), mul(side, Math.sin(v * 5 + wav) * L * 0.05 * v)))
  surface(m, look === 'veil' ? 6 : 4, nv, (u, v) => { const x = (u - 0.5) * 2, w = W * Math.sin(Math.PI * (0.05 + 0.95 * v) ** 0.6) ** 0.8 * (look === 'veil' ? 1 - 0.3 * v : 1), r = ruffle * W * x * x * Math.sin(v * Math.min(L / W * 0.8, 9) + x * 2 + wav) * 5; return add(add(c(v), mul(side, x * w)), mul(outw, r)) }, {
    thin: true, paint: (u, v) => { const edge = Math.abs(u - 0.5) * 2; m.flex(L * 0.45, v, ph + u * 0.05); look === 'veil' ? m.skin(0.95, 0.45, 0.3).ink(pal.threadAt(0.3 + 0.6 * v).map((q, i) => mix(q, pal.rim[i], edge * 0.4)), 0.8).glow(pal.glow, edge ** 6 * 0.3 * lit) : m.skin(0.8, 0.55).ink(pal.leafAt(0.3 + 0.45 * v).map(q => q * (0.8 + 0.25 * Math.abs(Math.sin(v * 40)))), 0.6 + 0.4 * v).glow() },
  })
}
/** A gas bag on its tether: ribbed, see-through, veins lit; kelp blades, veils and threads hang from its neck and stream; a crest sail on some. */
ORGANS.bladder = (ctx, m, f, R, tip) => {
  const o = ctx.once('bladder', bladderOptions), { rng, pal, lit } = ctx, B = BAG[o.shape], ph = rng.next(), lock = tip?.amp ? [tip.amp / R, tip.ph] : [0, 0], fx = () => m.flex(lock[0], 1, lock[1])
  const loc = v => [v[0] * f.x[0] + v[1] * f.x[1] + v[2] * f.x[2], v[0] * f.y[0] + v[1] * f.y[1] + v[2] * f.y[2], v[0] * f.z[0] + v[1] * f.z[1] + v[2] * f.z[2]], drift = norm(loc(ctx.drift)), down = loc(DOWN)
  m.at(f, R)
  const st = rng.range(0.85, 1.35), lean = mul(drift, rng.range(0.05, 0.25)), tipH = rng.range(0.05, 0.15)
  const rad = (a, v) => { const [r] = B(v); return r * (o.shape === 'lobed' ? 1 + 0.2 * Math.cos(a * o.lobes) * Math.sin(Math.PI * v) : 1) * (1 + 0.06 * Math.abs(Math.cos(a * o.ribs / 2)) ** 6) * smooth(0, 0.12, v) ** 0.4 * (1 - 0.75 * smooth(0.9, 1, v)) }
  surface(m, ctx.k(44, 16), ctx.k(24, 10), (u, v) => { const a = u * TAU, r = rad(a, v), h = B(v)[1] * st + tipH * smooth(0.85, 1, v); return [Math.cos(a) * r + lean[0] * h * h * 0.3, h, Math.sin(a) * r + lean[2] * h * h * 0.3] }, {
    loop: true, paint: (u, v, p) => {
      const a = u * TAU, rib = Math.abs(Math.cos(a * o.ribs / 2)) ** 24, [f1, f2] = cells(p[0] * 3 + o.seed, p[1] * 3, p[2] * 3), net = smooth(0.1, 0.02, f2 - f1) * 0.6, vein = Math.max(rib, net)
      fx(); m.skin(0.92, 0.85, 0.45).ink(pal.discAt(0.2 + 0.6 * v).map((q, i) => mix(mix(q, pal.top[i], (1 - v) * 0.35), rib > 0.3 ? pal.top[i] : pal.rim[i], vein * 0.75)), 0.7 + 0.3 * v).glow(pal.glow, vein * smooth(0.05, 0.4, v) * o.glow * lit)
    },
  })
  turned(m, [0, -0.25, 0], UP, 0.16, [[0.5, 0], [0.8, 0.8], [1.1, 1.6], [0.6, 2.1]], { sides: 8, paint: v => { fx(); m.skin(0.4, 0.5).ink(pal.stemAt(0.7 + 0.3 * v), 0.7).glow() } })
  // Blades and veils from the neck, streaming downwind; fine threads between them.
  const neck = 0.18, nb = Math.round(o.blades * (tip?.small ? 0.5 : 1)), nvl = Math.round(o.veils * (tip?.small ? 0.4 : 1)), room = Math.max(0.5, (f.o[1] - ctx.height * 0.03) / R / 1.05)
  for (let i = 0; i < nb + nvl; i++) {
    const veil = i >= nb, a = (i + rng.range(-0.2, 0.2)) / (nb + nvl) * TAU, outw = [Math.cos(a), 0, Math.sin(a)], p = [Math.cos(a) * rad(a, neck) * 0.9, B(neck)[1], Math.sin(a) * rad(a, neck) * 0.9]
    ribbon(ctx, m, p, outw, down, drift, Math.min(room, (veil ? o.veilLen : o.bladeLen) * rng.range(0.7, 1.15)), veil ? 0.2 : 0.22, o.ruffle * (veil ? 1.4 : 1), veil ? 'veil' : 'blade', ph + i * 0.11)
  }
  for (let i = 0, n = ctx.count(o.threads); i < n; i++) {
    const a = i * GOLDEN, L = Math.min(room, o.veilLen * rng.range(0.4, 1.1)), p = [Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3], pts = Array.from({ length: 13 }, (_, j) => { const t = j / 12; return add(add(p, mul([Math.cos(a), 0, Math.sin(a)], 0.2 * Math.sin(Math.PI * Math.min(1, t * 2)))), add(mul(down, L * t), mul(drift, L * t * t * 0.6))) })
    tube(m, pts, { sides: 3, radius: t => 0.018 * (1 - 0.7 * t), cap: 'point', paint: t => m.flex(L * 0.5, t, ph + i * 0.07).skin(0.8, 0.5).ink(pal.threadAt(t)).glow(pal.glow2, t > 0.9 ? 0.8 * lit : 0) })
    turned(m, pts[12], down, 0.03, PROFILES.ball, { sides: 5, paint: () => m.flex(L * 0.5, 1, ph + i * 0.07).ink(pal.tip).glow(pal.glow2, 0.8 * lit) })
  }
  // A crest sail standing on top, ribbed like a fan.
  if (tip?.sail ?? o.sail) {
    const az = Math.atan2(drift[2], drift[0]) + Math.PI / 2, ax = [Math.cos(az), 0, Math.sin(az)], top = B(0.82)[1] * st, Hs = 1.2, Ls = 2.1
    surface(m, ctx.k(28, 12), 6, (u, v) => { const x = (u - 0.5) * Ls, hmax = Hs * Math.sin(Math.PI * u) ** 0.6 * (1 + 0.3 * (u - 0.5)) * (1 - 0.1 * Math.abs(Math.sin(u * Math.PI * 7))), y = top - 0.25 * (1 - Math.sin(Math.PI * u)) + v * hmax; return [ax[0] * x + Math.sin(u * 9) * 0.05 * v, y, ax[2] * x + Math.cos(u * 9) * 0.05 * v] }, { thin: true, paint: (u, v) => { fx(); m.skin(0.85, 0.5, 0.3).ink(pal.backAt(0.4 + 0.5 * v).map((q, i) => mix(q, pal.rim[i], Math.abs(Math.sin(u * 30)) ** 20 * 0.5)), 0.7 + 0.3 * v).glow(pal.glow2, v > 0.92 ? 0.4 * lit : 0) } })
  }
  m.at()
}

/** Holdfast claws gripping the ground, knobbed at the joints. */
KINDS.root = (ctx, m, l) => { m.skin(0.3, 0.5); limbTube(ctx, m, l, { sides: 7, dense: 3, cap: 'round', swell: t => 1 + 0.25 * Math.max(0, Math.sin(t * 18)) ** 6, color: t => ctx.pal.stemAt(0.1 + 0.3 * t) }) }
/** A tether thread with no swing of its own. */
KINDS.thread = (ctx, m, l) => { m.skin(0.5, 0.5); limbTube(ctx, m, l, { sides: 6, dense: 3, cap: 'none', color: t => ctx.pal.stemAt(0.5 + 0.4 * t) }) }

// Body plans: a holdfast, then tethers whose tips are bladders (size: radius).
function holdfast(G, rng, H) {
  const n = rng.int(12, 20), r = H * 0.03
  for (let i = 0; i < n; i++) { const a = i * GOLDEN, L = H * rng.range(0.035, 0.07), h = r * rng.range(0.4, 1.6); limbOf(G, walk([Math.cos(a) * r * 0.4, h, Math.sin(a) * r * 0.4], out(a, rng.range(1.2, 1.5)), L, 6, (d, t) => add(d, [0, -0.45, 0])), r * 0.35, r * 0.12, { kind: 'root' }) }
  limbOf(G, [[0, 0, 0], [0, r * 1.2, 0], [0, r * 2.4, 0]], r * 1.4, r * 0.7, { kind: 'root' })
}
const tether = (G, rng, H, a, lean, L, size, extra = {}) => { const w = rng.range(0, 6), pts = walk([0, H * 0.06, 0], norm(add(out(a, lean), [0.2, 0, 0.12])), L, 20, (d, t) => add(d, [Math.cos(0.4) * 0.012 + Math.sin(t * 9 + w) * 0.03, 0.02, Math.sin(0.4) * 0.012 + Math.cos(t * 7 + w) * 0.03])), d = norm(sub(pts[20], pts[19])); return limbOf(G, pts, H * 0.009, H * 0.0035, { kind: 'stalk', tip: d, size, ...extra }) }
/** One great bag high on a long tether, veils trailing under it like a bell. */
FORMS.driftSingle = (rng, g) => {
  const G = new Grower(rng), H = g.height; holdfast(G, rng, H)
  tether(G, rng, H, rng.range(0, TAU), 0.1, H * 0.62, H * rng.range(0.13, 0.17))
  if (rng.chance(0.5)) tether(G, rng, H, rng.range(0, TAU), 0.35, H * 0.35, H * rng.range(0.05, 0.08))
  return G.done()
}
/** A bunch of small bags on threads fanned from one root. */
FORMS.driftCluster = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = Math.max(4, Math.round(g.arms * 1.2)), a0 = rng.range(0, TAU); holdfast(G, rng, H)
  for (let i = 0; i < n; i++) tether(G, rng, H, a0 + i * GOLDEN, mix(0.1, 0.55, g.spread) * rng.range(0.6, 1.2), H * rng.range(0.45, 0.85), H * rng.range(0.045, 0.075), { small: true })
  for (const t of G.tips) t.small = true
  return G.done()
}
/** Bags strung up a thread like beads, each with its own blade, the thread bowing downwind. */
FORMS.driftChain = (rng, g) => {
  const G = new Grower(rng), H = g.height, chains = rng.int(1, 3), a0 = rng.range(0, TAU); holdfast(G, rng, H)
  for (let c = 0; c < chains; c++) {
    let p = [0, H * 0.06, 0], d = norm(add(out(a0 + c * 2.3, rng.range(0.1, 0.3)), [0.15, 0, 0.1])), from
    const k = rng.int(3, 5), R0 = H * rng.range(0.05, 0.07) * (c ? 0.8 : 1)
    for (let i = 0; i < k; i++) {
      const L = H * rng.range(0.12, 0.2), R = R0 * (1 - i * 0.12), pts = walk(p, d, L, 6, (dd, t) => add(dd, [Math.cos(0.4) * 0.04, 0.01, Math.sin(0.4) * 0.04])), l = limbOf(G, pts, H * 0.005, H * 0.004, { from, depth: i ? 1 : 0, kind: 'thread' }), e = l.nodes.at(-1)
      d = l.dir; G.tips.push({ limb: l, node: e, p: e.p, dir: d, r: e.r, depth: i, size: R, small: true })
      p = mad(e.p, d, R * 2.2); from = { p, len: e.len + R * 2.2, phase: e.phase }
    }
  }
  return G.done()
}
/** A few bags on tethers, each carrying a fanned crest sail turned across the wind. */
FORMS.driftSail = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = rng.int(2, 4), a0 = rng.range(0, TAU); holdfast(G, rng, H)
  for (let i = 0; i < n; i++) tether(G, rng, H, a0 + i / n * TAU, rng.range(0.15, 0.45), H * rng.range(0.4, 0.7), H * rng.range(0.07, 0.1), { sail: true })
  for (const t of G.tips) t.sail = true
  return G.done()
}
