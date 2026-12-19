// More broadleaf trees answered: lowering banyans, jelly blossom and fire maples.
import { add, clamp, cross, frame, GOLDEN, mad, mix, mul, norm, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { noise } from '../core/noise.js'
import { ramp } from '../core/color.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { stock } from '../grow.js'
import { around, flares, foot, glassTurned, line, on, walk, wood } from './earthtrees.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from './stems.js'

const UP = [0, 1, 0], DOWN = [0, -1, 0]

/** A round leathery pad facing up on a short stalk, veins running out from the middle and a lit seam round the edge. */
function pad(ctx, m, q, p, r, ph, o) {
  const { pal, rng } = ctx, f = frame(p, norm(add(UP, mul(rng.dir(), 0.18)))), cup = rng.range(-0.08, 0.14), tone = rng.range(-0.1, 0.12), sp = rng.range(0, TAU)
  m.at().bind(q.flex, q.phase); tube(m, [q.p, mad(mad(q.p, sub(p, q.p), 0.5), UP, r * 0.15), mad(p, UP, -r * 0.02)], { sides: 4, cap: 'none', radius: t => r * 0.05 * (1.3 - t * 0.6), paint: t => m.flex(r * 0.3, t * 0.4, ph).skin(0.3, 0.5).ink(pal.stemAt(0.7 + t * 0.2)).glow() })
  m.at(f, r).root([0, 0, 0], [0, 1, 0]); m.held = true
  surface(m, ctx.k(o.lobes * 6, 14), ctx.k(6, 4), (u, v) => { const a = u * TAU, notch = 1 - 0.14 * Math.abs(Math.cos(a * o.lobes / 2 + sp)) ** 6, w = v * notch; return [Math.cos(a) * w, cup * v * v + 0.05 * Math.sin(a * o.waves + sp) * v ** 3, Math.sin(a) * w] }, { thin: true, loop: true, paint: (u, v) => { const vein = Math.abs(Math.cos(u * TAU * o.veins / 2)) ** 30 * smooth(0.1, 0.4, v), edge = smooth(0.88, 1, v); m.flex(0.3, 0.4 + v * 0.6, ph).skin(0.7, 0.6).ink(pal.leafAt(clamp(0.25 + tone + v * 0.5 + vein * 0.2)), 0.65 + 0.35 * v).glow(pal.glow, (vein * 0.4 + edge * 0.6) * ctx.lit) } })
  m.held = false; m.at()
}

/** An aerial root still on its way down: a cord that ends in a clear bulb with a lit core and fine hairs feeling for the ground. */
function lowering(ctx, m, q, L, w, ph) {
  const { pal, rng } = ctx, N = ctx.k(16, 8), cq = rng.range(0, TAU), pts = walk(mad(q.p, DOWN, q.r * 0.6), DOWN, L, N, (e, t) => add(steer(e, DOWN, 0.3), [Math.cos(cq + t * 5) * 0.03, 0, Math.sin(cq + t * 5) * 0.03])), end = pts[N], b = w * 3.2, A = L * 0.18
  m.at().bind(q.flex, q.phase).root(q.p, DOWN); m.held = true
  tube(m, pts, { sides: ctx.sides(5), cap: 'none', radius: t => w * (1.3 - t * 0.6), paint: t => m.flex(A, t * 0.92, ph).skin(0.4, 0.5).ink(pal.threadAt(0.1 + t * 0.4)).glow(pal.glow, smooth(0.6, 1, t) * 0.35 * ctx.lit) })
  turned(m, mad(end, DOWN, b * 0.6), DOWN, b * 0.45, PROFILES.ball, { sides: ctx.sides(7), paint: () => m.flex(A, 0.97, ph).skin(0.7, 0.9).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) })
  glassTurned(m, mad(end, DOWN, -b * 0.1), DOWN, b * 0.55, PROFILES.drop, { sides: ctx.sides(8), paint: v => m.flex(A, 0.92 + v * 0.08, ph).skin(0.9, 1, 0.3).ink(pal.discAt(0.4 + v * 0.4)).glow(pal.glow, v * 0.4 * ctx.lit) })
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + cq, s = mad(end, DOWN, b * 1.6), d = norm([Math.cos(a) * 0.6, -1, Math.sin(a) * 0.6]); tube(m, [s, mad(s, d, b * 0.9), add(mad(s, d, b * 1.7), [0, b * 0.3, 0])], { sides: 3, cap: 'point', radius: t => w * 0.32 * (1 - t), paint: t => m.flex(A, 1, ph).skin(0.6, 0.5).ink(pal.threadAt(0.6 + t * 0.4)).glow(pal.glow2, t * 0.8 * ctx.lit) }) }
  m.held = false; m.at()
}

/** Lowering banyans: one trunk of fused cords, long level limbs, roots coming down from them all along; the ones that landed are trunks now. */
export function banyan(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ grove: 3, young: 2, walker: 2 })), r0 = H * g.girth, top = H * g.limbHeight, o = rng.range(0, 99), cords = rng.int(5, 9), tw = rng.range(1, 2.6) * rng.sign()
  const padO = ctx.once('pad', r => ({ lobes: r.int(5, 9), veins: r.int(9, 16), waves: r.int(3, 6) })), bark = (t, a, p) => { const c = ctx.mark(pal.stemAt(0.05 + t * 0.7), p, t), k = noise(p[0] / r0 * 3 + o, p[1] / r0 * 1, p[2] / r0 * 3); return c.map(x => x * (0.75 + 0.35 * smooth(-0.3, 0.4, k))) }
  const fluted = n => (a, t) => 1 - 0.2 * Math.abs(Math.cos(a * n / 2)) ** 1.5
  stock.roots(ctx, m, foot(r0 * 1.4))
  // The hub: a trunk, or for a walker only the knot that is left where the old trunk rotted away, held up by its children.
  const hub = [rng.range(-1, 1) * r0, top, rng.range(-1, 1) * r0]
  if (plan !== 'walker') wood(ctx, m, line(ctx.k(30, 12), t => [hub[0] * t + Math.sin(t * 4 + o) * r0 * 0.25, t * top * 1.04, hub[2] * t + Math.cos(t * 3 + o) * r0 * 0.25]), t => r0 * (1 - t * 0.25) * (1 + 1.2 * Math.exp(-t * 10)), { sides: cords * 4, twist: tw, section: fluted(cords), bind: t => [t * 0.3, 0.1], skin: [0.2, 0.45], color: bark })
  else for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + o, b = [hub[0] + Math.cos(a) * r0 * 2.2, 0, hub[2] + Math.sin(a) * r0 * 2.2]; wood(ctx, m, line(ctx.k(18, 8), t => [mix(b[0], hub[0], t * t), t * top * 1.03, mix(b[2], hub[2], t * t)]), t => r0 * 0.45 * (1 + Math.exp(-t * 9)), { sides: 12, twist: tw, section: fluted(4), bind: t => [t * 0.3, 0.1], skin: [0.2, 0.45], color: bark }) }
  const n = Math.round(g.limbs), a0 = rng.range(0, TAU), limbs = []
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * TAU + rng.range(-0.35, 0.35), L = H * g.spread * rng.range(0.75, 1.15), dir = [Math.cos(a), 0, Math.sin(a)], side = [-dir[2], 0, dir[0]], lift = rng.range(-0.06, 0.12), wv = rng.range(-0.15, 0.15)
    const pts = line(ctx.k(22, 10), t => add(add(hub, mul(dir, L * t + r0 * 0.4)), add(mul(side, wv * L * Math.sin(t * 3)), [0, L * (lift * t + 0.05 * Math.sin(t * 7 + i) * t - 0.06 * t * t), 0])))
    const ph = i / n, R = t => r0 * 0.55 * (1 - t * 0.7) * (1 + 0.6 * Math.exp(-t * 8))
    limbs.push({ w: wood(ctx, m, pts, R, { sides: 10, bind: t => [0.3 + t * 0.35, ph], skin: [0.2, 0.45], color: (t, a, p) => bark(0.4 + t * 0.4, a, p) }), L, ph })
    for (let k = 0, nk = rng.int(1, 2); k < nk; k++) { const s = rng.range(0.35, 0.7), q = limbs[limbs.length - 1].w.at(s), d = norm(add(mul(q.dir, 0.7), mul(side, (k % 2 ? -1 : 1) * 0.7))), l = L * rng.range(0.4, 0.6), p2 = line(ctx.k(12, 6), t => add(mad(q.p, d, l * t), [0, l * (0.08 * t - 0.05 * t * t), 0])); limbs.push({ w: wood(ctx, m, p2, t => q.r * 0.7 * (1 - t * 0.7), { sides: 8, bind: t => [q.flex + t * 0.25, ph], skin: [0.2, 0.45], color: (t, a, p) => bark(0.6 + t * 0.3, a, p) }), L: l, ph }) }
  }
  // Roots from every limb. The ones that reached the ground thickened into trunks; the rest are still coming down, lit at the tip.
  const landed = plan === 'young' ? g.landed * 0.4 : plan === 'walker' ? Math.min(1, g.landed * 1.5) : g.landed, total = ctx.count(Math.round(g.roots))
  limbs.forEach(({ w, L, ph }, li) => {
    const k = Math.max(2, Math.round(total * L / limbs.reduce((s, x) => s + x.L, 0)))
    for (let j = 0; j < k; j++) {
      const s = mix(0.15, 0.95, (j + rng.range(0.1, 0.9)) / k), q = w.at(s), down = q.p[1] - q.r
      if (rng.chance(landed * (0.5 + s * 0.6))) { const rr = Math.max(q.r * rng.range(0.35, 0.7), H * 0.004), bot = [q.p[0] + rng.range(-1, 1) * rr, 0, q.p[2] + rng.range(-1, 1) * rr], ns = rng.int(3, 5); wood(ctx, m, line(ctx.k(14, 6), t => [mix(q.p[0], bot[0], t), mix(q.p[1] - q.r * 0.3, -rr * 0.2, t), mix(q.p[2], bot[2], t)]), t => rr * (1 + 0.6 * smooth(0.8, 1, t) ** 2 + 0.4 * Math.exp(-t * 14)), { sides: ns * 4, twist: rng.range(-2, 2), section: fluted(ns), bind: t => [q.flex * (1 - t), ph], skin: [0.2, 0.45], color: (t, a, p) => bark(0.3 + (1 - t) * 0.4, a, p) }) }
      else if (rng.chance(0.9)) lowering(ctx, m, q, down * rng.range(0.25, 0.92), Math.max(q.r * 0.2, H * 0.003), ph + j * 0.07)
    }
  })
  // The roof: twigs rise off the top of every limb, higher towards the middle, and carry pads in overlapping layers.
  const twigs = [], nt = ctx.count(Math.round(g.pads / 5)) + 4, Ltot = limbs.reduce((s, x) => s + x.L, 0)
  limbs.forEach(({ w, L, ph }) => { const k = Math.max(2, Math.round(nt * L / Ltot)); for (let j = 0; j < k; j++) { const s = mix(0.1, 1, (j + rng.next()) / k), q = w.at(s), hi = H * g.dome * (1.1 - s * 0.6) * rng.range(0.5, 1.1), d = norm(add(add(UP, mul(q.dir, 0.45)), mul(rng.dir(), 0.3))), tp = walk(q.p, d, hi, ctx.k(7, 4), (e, t) => steer(e, UP, 0.1)); twigs.push({ q, w: wood(ctx, m, tp, t => q.r * 0.5 * (1 - t * 0.75), { sides: 6, bind: t => [q.flex + t * 0.2, ph], skin: [0.2, 0.45], color: (t, a, p) => bark(0.7 + t * 0.3, a, p) }) }) } })
  const np = ctx.count(Math.round(g.pads))
  for (let i = 0; i < np; i++) {
    const { w } = twigs[i % twigs.length], s = rng.range(0.35, 1), q = w.at(s), r = H * g.padSize * rng.range(0.65, 1.2), p = add(q.p, add(mul(around(UP, rng.range(0, TAU)), r * rng.range(0.3, 1.3)), [0, q.r + r * rng.range(0.15, 0.6), 0]))
    pad(ctx, m, q, p, r, q.phase + s * 0.3 + i * 0.01, padO)
  }
  m.at()
}

/** One jelly bell hanging from q on a pedicel: a clear scalloped dome with lit canals, a velum, a mouth stalk and trailing threads. */
function jellybell(ctx, m, q, p, R, ph, o) {
  const { pal, rng } = ctx, tot = R * 4, A = tot * 0.32, sl = Math.hypot(...sub(p, q.p)), a0 = sl / (sl + R * (1 + o.trail))
  m.at().bind(q.flex, q.phase); tube(m, [q.p, add(mad(q.p, sub(p, q.p), 0.5), [0, R * 0.25, 0]), p], { sides: 3, cap: 'none', radius: t => R * 0.07, paint: t => m.flex(A, t * a0, ph).skin(0.4, 0.5).ink(pal.stemAt(0.8)).glow() })
  const f = frame(p, norm(add(DOWN, mul(rng.dir(), 0.25)))), k = (1 - a0) / (1 + o.trail), along = y => a0 + clamp(y) * k
  m.at(f, R).root([0, 0, 0], [0, 1, 0]); m.held = true
  const shape = v => [Math.sin(Math.min(1, v) * 1.65) ** 0.8 * (1 + 0.1 * smooth(0.85, 1, v)), (1 - Math.cos(v * 1.45)) * o.deep]
  surface(m, ctx.k(o.lobes * 3, 10), ctx.k(5, 3), (u, v) => { const a = u * TAU, [r, y] = shape(v), sc = 1 + 0.12 * Math.sin(a * o.lobes) * smooth(0.7, 1, v); return [Math.cos(a) * r * sc, y - 0.08 * smooth(0.85, 1, v) * Math.abs(Math.sin(a * o.lobes)), Math.sin(a) * r * sc] }, { loop: true, glass: true, paint: (u, v, pp) => { const canal = Math.abs(Math.cos(u * TAU * o.canals / 2)) ** 30, rim = smooth(0.85, 1, v); m.flex(A / R, along(pp[1]), ph).skin(0.8 - canal * 0.3, 1, 0.4).ink(pal.backAt(0.35 + v * 0.55)).glow(rim > 0.5 ? pal.glow2 : pal.glow, (canal * 0.55 * Math.sin(Math.PI * v) + rim * 0.75) * ctx.lit) } })
  turned(m, [0, 0.05, 0], [0, 1, 0], 0.16, PROFILES.drop, { sides: 5, paint: v => m.flex(A / R, along(0.05 + v * 0.6), ph).skin(0.7, 0.8).ink(pal.throat).glow(pal.glow, (0.3 + v * 0.5) * ctx.lit) })
  const [rr, ry] = shape(1)
  for (let i = 0, nt = Math.min(o.threads, ctx.count(o.threads) + 1); i < nt; i++) { const a = (i + 0.5) / nt * TAU + rng.range(-0.2, 0.2), s = [Math.cos(a) * rr * 0.92, ry, Math.sin(a) * rr * 0.92], L = o.trail * rng.range(0.6, 1.2); tube(m, [s, [s[0] * 1.05, ry + L * 0.5, s[2] * 1.05], [s[0] * 0.95, ry + L, s[2] * 0.95]], { sides: 3, cap: 'point', radius: t => 0.06 * (1 - t * 0.7), paint: t => m.flex(A / R, along(ry + t * L), ph).skin(0.7, 0.6).ink(pal.threadAt(t)).glow(pal.glow2, t * 0.6 * ctx.lit) }) }
  m.held = false; m.at()
}

/** Jellyblossoms: glossy black wood in zigzags, and blossom that is all small clear bells, beating. */
export function jellyblossom(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ vase: 3, spreading: 3, weeping: 2, old: 1 })), G = new Grower(rng), r0 = H * g.girth, o = rng.range(0, 99)
  const bo = ctx.once('bell', r => ({ lobes: r.int(6, 10), canals: r.pick([4, 4, 6, 8]), threads: r.int(3, 6), trail: r.range(1, 2.6), deep: r.range(0.55, 1) }))
  const lean = plan === 'old' ? rng.range(0.25, 0.4) : rng.range(0, 0.08), la = rng.range(0, TAU), bole = H * (plan === 'old' ? 0.22 : rng.range(0.24, 0.36))
  const trunk = G.limb([0, 0, 0], [Math.cos(la) * Math.sin(lean), Math.cos(lean), Math.sin(la) * Math.sin(lean)], bole, { r0, r1: r0 * 0.75, steps: 7, wander: 0.4, flare: 0.8, tip: false })
  const e = trunk.nodes[trunk.nodes.length - 1], n = rng.int(3, 5), a0 = rng.range(0, TAU), tilt0 = { vase: 0.45, spreading: 0.85, weeping: 0.7, old: 0.9 }[plan], rise = plan === 'weeping' ? -0.9 : plan === 'spreading' ? 0.05 : 0.3
  // Zigzag: every fork kinks the line, as cherry wood does.
  const fork = (from, d, L, r, level) => {
    const last = level >= 4, b = G.limb(from.p, d, L, { r0: r, r1: r * (last ? 0.3 : 0.65), steps: last ? 4 : 6, wander: 0.35, rise: level > 1 ? rise : 0.2, depth: level, from, tip: last })
    if (last) return
    const end = b.nodes[b.nodes.length - 1], k = level >= 2 ? rng.int(2, 3) : 2
    for (let i = 0; i < k; i++) { const s = around(b.dir, rng.range(0, TAU) + i * Math.PI), dd = norm(add(mul(b.dir, 0.9), mul(s, 0.8))); fork(end, dd, L * rng.range(0.6, 0.8), r * 0.66, level + 1) }
  }
  for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.3, 0.3), t = tilt0 * rng.range(0.8, 1.2); fork(e, [Math.cos(a) * Math.sin(t), Math.cos(t), Math.sin(a) * Math.sin(t)], H * g.reach * rng.range(0.85, 1.15), r0 * 0.6, 1) }
  const sk = G.done(), black = pal.base.map((x, i) => mix(0.025, x * 0.6, 0.6))
  flares(ctx, m, [0, 0, 0], r0, rng.int(4, 6), t => black)
  m.skin(0.15, 0.85)
  const band = (T, a, p) => smooth(0.86, 0.97, Math.sin(p[1] / r0 * 7 + noise(a * 2 + o, p[1] / r0, 0) * 1.5)) * (1 - T * 0.7)
  for (const l of sk.limbs) limbTube(ctx, m, l, { sides: l.depth ? 7 : 14, color: (t, T, a, p) => { const b = band(T, a, p), c = pal.stemAt(0.3 + T * 0.5); return black.map((x, i) => mix(mix(x, c[i] * 0.5, smooth(0.6, 1, T) * 0.6), pal.rim[i] * 0.55, b * 0.6)) } })
  // Bells in clusters from short spurs, all over the finest wood.
  const fine = sk.limbs.filter(l => l.depth >= 3), want = Math.round(g.bells * Math.max(0.08, ctx.detail * 0.9 + 0.1 * ctx.detail ** 2)), clusters = Math.max(fine.length * 0.3, want / 4), Rb = H * g.bellSize
  for (let c = 0; c < clusters; c++) {
    const l = fine[Math.floor((c + rng.next()) / clusters * fine.length) % fine.length], q = on(l, rng.range(0.25, 1)), k = rng.int(3, 5), ph = q.phase + rng.next() * 0.3
    for (let i = 0; i < k; i++) { const R = Rb * rng.range(0.7, 1.25), d = norm(add(around(q.dir, rng.range(0, TAU)), [0, -0.4, 0])), p = add(mad(q.p, d, R * rng.range(1, 2.2)), [0, -R * 0.4, 0]); if (p[1] < R * 4) continue; jellybell(ctx, m, q, p, R * (ctx.detail < 0.4 ? 1.25 : 1), ph + i * 0.08, bo) }
  }
  m.at()
}

/** A hand-shaped leaf whose lobes are flames: pointed tongues that lick upwards and twist, white-hot at the tips. f grows along +y, faces +z. */
function flameleaf(ctx, m, f, L, o, ph, burn, fire, { anchor, a0 = 0, ground = false } = {}) {
  const { rng } = ctx, spread = o.spread, lob = o.lobes, wob = rng.range(0, 9), lick = o.lick * rng.range(0.7, 1.3)
  m.at(f, L); if (anchor) m.anchor(anchor[0], anchor[1]); else m.root([0, 0, 0], [0, 1, 0])
  m.held = true
  surface(m, ctx.k(lob * 4, 10), ctx.k(6, 4), (u, v) => {
    const a = (u - 0.5) * 2 * spread, k = Math.abs(Math.cos(a / spread * Math.PI / 2 * lob)), tip = 0.3 + 0.7 * k ** o.sharp * (1 - 0.55 * Math.abs(a / spread)), r = v * tip, x = Math.sin(a) * r, y = Math.cos(a) * r * 1.05, tw = Math.sin(v * 5 + wob + a * 3) * 0.06 * v * v
    const z = ground ? 0.005 * v + lick * v * v * k + 0.005 * v * (1 + Math.sin(a * lob)) : lick * v * v * k + 0.04 * Math.sin(a * lob) * v
    return [x + tw, y, z]
  }, { thin: true, flip: ground, paint: (u, v) => { const a = (u - 0.5) * 2, k = Math.abs(Math.cos(a * Math.PI / 2 * lob)), heat = clamp(v ** 2 * (0.3 + 0.65 * k ** 2) * burn); m.flex(ground ? 0 : 0.18, a0 + v * (1 - a0), ph + u * 0.2 * v).skin(0.5, 0.3).ink(fire(0.04 + heat * 0.58), ground ? 0.7 + 0.3 * v : 1).glow(fire(clamp(0.3 + heat * 0.55)), clamp(heat * 0.75 - 0.05) * ctx.lit) } })
  m.held = false; m.at()
}

/** Fireleaf maples: a round crown of flame leaves on dark wood with embers in its cracks, and a litter of fallen leaves still glowing underneath. */
export function fireleaf(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ round: 4, tall: 2, spreading: 2, young: 1 })), G = new Grower(rng), r0 = H * g.girth, o = ctx.once('leaf', r => ({ lobes: r.pick([3, 5, 5, 7]), spread: r.range(0.6, 0.95), sharp: r.range(2.5, 5), lick: r.range(0.2, 0.45) }))
  const fire = ramp([pal.base.map((c, i) => mix(c, [0.16, 0.005, 0.005][i], 0.8)), pal.glow.map((c, i) => mix(c, [0.9, 0.09, 0.01][i], 0.72)), pal.glow2.map((c, i) => mix(c, [1, 0.5, 0.05][i], 0.65)), [1, 0.92, 0.65]])
  const bole = H * (plan === 'tall' ? 0.3 : plan === 'young' ? 0.4 : 0.26), lean = rng.range(0, 0.08), la = rng.range(0, TAU)
  const trunk = G.limb([0, 0, 0], [Math.cos(la) * Math.sin(lean), Math.cos(lean), Math.sin(la) * Math.sin(lean)], bole, { r0, r1: r0 * 0.75, steps: 8, wander: 0.3, flare: 0.8, tip: false }), e = trunk.nodes[trunk.nodes.length - 1]
  const tilt0 = { round: 0.75, tall: 0.45, spreading: 1.05, young: 0.55 }[plan], levels = plan === 'young' ? 3 : 4
  const fork = (from, d, L, r, level) => {
    const last = level >= levels, b = G.limb(from.p, d, L, { r0: r, r1: r * (last ? 0.35 : 0.65), steps: last ? 4 : 6, wander: 0.4, rise: 0.25, depth: level, from, tip: last })
    if (last) return
    const end = b.nodes[b.nodes.length - 1]
    for (let i = 0, k = rng.int(2, 3); i < k; i++) { const s = around(b.dir, rng.range(0, TAU)), q = i === 0 ? G.at(b, rng.range(0.4, 0.7)) : end; fork(q, norm(add(mul(b.dir, 0.8), mul(s, 0.75))), L * rng.range(0.6, 0.78), (i === 0 ? q.r : r * 0.66) * 0.85, level + 1) }
  }
  for (let i = 0, n = rng.int(3, 5); i < n; i++) { const a = la + i / n * TAU + rng.range(-0.3, 0.3), t = tilt0 * rng.range(0.8, 1.2); fork(e, [Math.cos(a) * Math.sin(t), Math.cos(t), Math.sin(a) * Math.sin(t)], H * g.reach * rng.range(0.85, 1.15), r0 * 0.6, 1) }
  const sk = G.done(), char = pal.base.map(c => c * 0.45)
  flares(ctx, m, [0, 0, 0], r0, rng.int(4, 6), () => char)
  m.skin(0.15, 0.3)
  for (const l of sk.limbs) limbTube(ctx, m, l, { sides: l.depth ? 7 : 14, color: (t, T, a, p) => { const k = Math.abs(noise(a * 2.5, p[1] / r0 * 1.5, 1)); return char.map((c, i) => mix(c, pal.stemAt(0.3 + T * 0.5)[i] * 0.5, smooth(0.1, 0.4, k))) }, glow: (t, T, a, p) => [fire(0.75), smooth(0.07, 0, Math.abs(noise(a * 2.5, p[1] / r0 * 1.5, 1))) * (1 - T) * 0.8 * ctx.lit] })
  // Leaves along the outer twigs and in a spray at each end, sharing pivot and flex with their petioles so they move as one.
  const fine = sk.limbs.filter(l => l.depth >= levels - 2), want = ctx.count(Math.round(g.leaves)), per = Math.max(2, Math.round(want / fine.length)), Ls = H * g.leafSize
  m.head(false)
  for (const l of fine) for (let i = 0; i < per; i++) {
    const s = mix(0.3, 1, (i + rng.next()) / per), q = on(l, s), side = around(q.dir, rng.range(0, TAU)), d = norm(add(add(side, mul(q.dir, 0.5)), [0, 0.6, 0])), L = Ls * rng.range(0.7, 1.25), p = mad(q.p, d, L * 0.25), ph = q.phase + i * 0.07
    const out = norm([p[0] + rng.range(-1, 1) * H * 0.05, 0, p[2] + rng.range(-1, 1) * H * 0.05]), fr = frame(p, norm(add(add(UP, mul(d, 0.35)), mul(rng.dir(), 0.2))), cross(UP, out))
    m.at().bind(q.flex, q.phase).root(q.p, d, true); m.held = true
    tube(m, [q.p, p, mad(p, fr.y, L * 0.04)], { sides: 3, cap: 'point', radius: t => L * 0.02 * (1 - t * 0.5), paint: t => m.flex(L * 0.18, t * 0.232, ph).skin(0.3, 0.3).ink(fire(0.1)).glow() })
    flameleaf(ctx, m, fr, L, o, ph, rng.range(0.8, 1.15), fire, { anchor: [q.p, d], a0: 0.2 })
  }
  // Fallen flame-leaves resting on the ground around the foot, clear of the growing root flares, still smouldering.
  const crownR = H * g.reach * 1.6, rMin = r0 * 6.9 + Ls * 1.1, rMax = Math.max(rMin + Ls * 1.5, crownR * 1.15)
  for (let i = 0, n = ctx.count(Math.round(g.falling * 1.2)); i < n; i++) {
    const a = rng.range(0, TAU), r = Math.sqrt(mix(rMin * rMin, rMax * rMax, rng.next())), p = [Math.cos(a) * r, 0, Math.sin(a) * r], b = rng.range(0, TAU), y = [Math.cos(b), 0, Math.sin(b)], fr = { o: p, y, z: UP, x: cross(y, UP) }
    m.bind(0, 0); flameleaf(ctx, m, fr, Ls * rng.range(0.6, 1), { ...o, lick: 0.05 }, rng.next(), rng.range(0.05, 0.5), fire, { ground: true })
  }
  m.head(null).at()
}

const THREAD = [[1, 0], [0.55, 8], [0.45, 18], [2.1, 20.5], [1.8, 22], [0, 23]]
/** A pompom: a burst of fine threads from a small lit heart, each swelling to a lit bead at its end; the heart sits in a cup of bracts. */
function pompom(ctx, m, q, c, R, ph, o) {
  const { pal, rng } = ctx, up = norm(add(UP, mul(rng.dir(), 0.25))), n = ctx.count(o.threads) + 8, A = R * 0.35
  m.at().bind(q.flex, q.phase); tube(m, [q.p, add(mad(q.p, sub(c, q.p), 0.5), [0, R * 0.2, 0]), c], { sides: 4, radius: t => R * 0.05 * (1.2 - t * 0.4), paint: t => m.flex(A, t * 0.3, ph).skin(0.3, 0.4).ink(pal.stemAt(0.75 + t * 0.2)).glow() })
  m.root(c, up, true); m.held = true
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, d = norm(add(mul(around(up, a), 0.8), mul(up, 0.4))); turned(m, mad(c, up, -R * 0.06), d, R * 0.05, [[0.5, 0], [1, 1], [0.6, 2.2], [0, 3]], { sides: 4, paint: v => m.flex(A, 0.3, ph).skin(0.4, 0.5).ink(pal.leafAt(0.3 + v * 0.3)).glow() }) }
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + 0.5) / n * (1 + o.full), rr = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, d0 = norm(add(add(mul(around(up, a), rr), mul(up, y)), mul(rng.dir(), 0.08))), len = R * rng.range(0.85, 1.1), s = len / 23
    turned(m, c, d0, s, THREAD, { sides: 3, bend: v => mul(DOWN, len * o.droop * v * v), paint: v => m.flex(A + len * 0.15, 0.3 + v * 0.7, ph + i * 0.003).skin(0.7, 0.5).ink(v < 0.85 ? pal.threadAt(0.15 + v * 0.6) : pal.tip, 0.7 + 0.3 * v).glow(v > 0.85 ? pal.glow2 : pal.glow, (v > 0.85 ? 1 : 0.15 + v * v * 0.6) * ctx.lit) })
  }
  turned(m, mad(c, up, -R * 0.08), up, R * 0.09, PROFILES.ball, { sides: ctx.sides(7), paint: v => m.flex(A, 0.3, ph).skin(0.6, 0.7).ink(pal.throat).glow(pal.glow, 0.6 * ctx.lit) })
  m.held = false
}

/** A feathery frond lying level: a rachis, paired pinnae, each pinna a narrow strip of tiny leaflets drawn as a saw edge. */
function frond(ctx, m, q, d, L, ph) {
  const { pal, rng } = ctx, side = norm(cross(d, UP)), np = ctx.count(11) + 3, A = L * 0.2, at = t => add(mad(q.p, d, L * t), [0, -L * 0.12 * t * t, 0]), tone = rng.range(-0.08, 0.08)
  m.at().bind(q.flex, q.phase).root(q.p, d); m.held = true
  tube(m, line(ctx.k(8, 4), at), { sides: 4, cap: 'none', radius: t => L * 0.012 * (1 - t * 0.6), paint: t => m.flex(A, t, ph).skin(0.3, 0.4).ink(pal.stemAt(0.7 + t * 0.2)).glow() })
  for (let i = 0; i < np; i++) for (const e of [-1, 1]) {
    const t = mix(0.1, 0.97, (i + 0.5) / np), b = at(t), l = L * 0.36 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.85)) ** 0.7, pd = norm(add(mul(side, e), mul(d, 0.55))), w = l * 0.2, n2 = norm(cross(pd, UP))
    surface(m, 2, ctx.k(5, 3), (u, v) => { const x = (u - 0.5) * 2, saw = 0.55 + 0.45 * Math.abs(Math.sin(v * 9 * Math.PI)), wd = w * saw * (1 - v * 0.6); return add(add(mad(b, pd, l * v), mul(n2, x * wd)), [0, -l * 0.08 * v * v + Math.abs(x) * wd * 0.25, 0]) }, { thin: true, paint: (u, v) => m.flex(A, t, ph).skin(0.75, 0.5).ink(pal.leafAt(clamp(0.2 + tone + v * 0.35 + t * 0.2)), 0.55 + 0.45 * v).glow(pal.glow, smooth(0.9, 1, v) * 0.15 * ctx.lit) })
  }
  m.held = false
}

/** Silkpuffs: a low vase of spreading limbs, a flat roof of feathery fronds in layers, and pompoms of lit threads standing on top. */
export function silkpuff(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ umbrella: 4, vase: 2, multi: 2 })), G = new Grower(rng), r0 = H * g.girth, o = ctx.once('puff', r => ({ threads: r.int(60, 90), full: r.range(0.3, 0.9), droop: r.range(0, 0.25) }))
  const stems = plan === 'multi' ? rng.int(2, 4) : 1, tilt0 = { umbrella: 1.05, vase: 0.65, multi: 0.85 }[plan], top = H * 0.86
  const fork = (from, d, L, r, level) => {
    const last = level >= 3, b = G.limb(from.p, d, L, { r0: r, r1: r * (last ? 0.4 : 0.66), steps: 6, wander: 0.35, rise: level >= 2 ? 0.3 : 0.12, depth: level, from, tip: last })
    if (last) return
    const end = b.nodes[b.nodes.length - 1]
    for (let i = 0, k = rng.int(2, 3); i < k; i++) { const s = around(b.dir, rng.range(0, TAU)); let dd = norm(add(mul(b.dir, 0.75), mul(s, 0.8))); if (end.p[1] > top * 0.8) dd = norm([dd[0], Math.min(dd[1], 0.35), dd[2]]); fork(end, dd, L * rng.range(0.62, 0.8), r * 0.68, level + 1) }
  }
  for (let k = 0; k < stems; k++) {
    const a = rng.range(0, TAU), lean = stems > 1 ? 0.3 : rng.range(0, 0.12), b0 = stems > 1 ? [Math.cos(a) * r0 * 1.2, 0, Math.sin(a) * r0 * 1.2] : [0, 0, 0]
    const trunk = G.limb(b0, [Math.cos(a) * Math.sin(lean), Math.cos(lean), Math.sin(a) * Math.sin(lean)], H * g.bole, { r0: r0 * (stems > 1 ? 0.75 : 1), r1: r0 * 0.7, steps: 8, wander: 0.3, flare: 0.6, tip: false }), e = trunk.nodes[trunk.nodes.length - 1]
    for (let i = 0, n = stems > 1 ? 2 : rng.int(3, 5); i < n; i++) { const b = a + i / n * TAU + rng.range(-0.3, 0.3), t = tilt0 * rng.range(0.85, 1.15); fork(e, [Math.cos(b) * Math.sin(t), Math.cos(t), Math.sin(b) * Math.sin(t)], H * g.reach * rng.range(0.85, 1.15), r0 * 0.62, 1) }
  }
  const sk = G.done()
  stock.roots(ctx, m, sk)
  m.skin(0.25, 0.4)
  for (const l of sk.limbs) limbTube(ctx, m, l, { sides: l.depth ? 7 : 12, color: (t, T, a, p) => ctx.mark(pal.stemAt(0.1 + T * 0.75), p, T).map(x => x * (0.85 + 0.15 * Math.sin(p[1] * 40 + a))) })
  // The roof: fronds held level all over the outer wood.
  const fine = sk.limbs.filter(l => l.depth >= 2), nf = ctx.count(Math.round(g.fronds)), Lf = H * g.frond, before = m.triangles
  for (let i = 0; i < nf; i++) { const l = fine[i % fine.length], q = on(l, rng.range(0.2, 1)), d = norm([q.dir[0] + rng.range(-1, 1), rng.range(-0.08, 0.1), q.dir[2] + rng.range(-1, 1)]); frond(ctx, m, q, d, Lf * rng.range(0.75, 1.2), q.phase + i * 0.01) }
  // Pompoms on top, on short stalks from the twig ends, as many as the budget left by the roof allows.
  const Rp = H * g.puff
  const cap = Math.min(ctx.count(64), Math.max(8, Math.floor((290000 * Math.max(0.12, ctx.detail) - m.triangles) / 3300))), each = Math.min(3, cap / Math.max(1, sk.tips.length * g.bloom)); let made = 0
  sk.tips.forEach((t, i) => { for (let k = 0, n = Math.max(1, Math.round(each * rng.range(0.6, 1.4))); k < n; k++) { if (!rng.chance(g.bloom) || made++ >= cap) continue; const c = add(t.p, add(mul(around(UP, rng.range(0, TAU)), Rp * rng.range(0, 1.2)), [0, Rp * rng.range(0.6, 1.4), 0])); pompom(ctx, m, { p: t.p, flex: t.flex, phase: t.phase }, c, Rp * rng.range(0.75, 1.15), t.phase + k * 0.1, o) } })
  m.at()
}
