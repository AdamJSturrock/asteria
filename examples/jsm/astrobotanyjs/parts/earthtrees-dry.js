// Dryland trees answered: bleeding umbrellas, cracked quiver tubes and shaggy arms.
import { add, clamp, cross, frame, GOLDEN, mad, mix, mul, norm, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from './stems.js'
import { stock } from '../grow.js'
import { around, flares, foot, glassTurned, line, on, walk, wood } from './earthtrees.js'
import { strip } from './earthtrees-broad.js'

const UP = [0, 1, 0], DOWN = [0, -1, 0], RED = [1, 0.07, 0.03]

/** A rosette of stiff, keeled sword leaves standing out of a tip, innermost upright. */
function swords(ctx, m, q, n, L, o, ph, edge) {
  const { pal, rng } = ctx, up = norm(add(mul(q.dir, 0.5), UP))
  m.at().bind(q.flex, q.phase)
  for (let i = 0; i < n; i++) {
    const s = Math.sqrt((i + 0.5) / n), a = i * GOLDEN + ph * 9, tilt = mix(0.15, o.open, s) + rng.range(-0.1, 0.1), d = norm(add(mul(up, Math.cos(tilt)), mul(around(up, a), Math.sin(tilt)))), l = L * mix(0.65, 1, s) * rng.range(0.85, 1.1), side = norm(cross(d, up)), out = cross(side, d), w = l * o.wide, tone = rng.range(-0.08, 0.08)
    m.root(q.p, d, true)
    surface(m, 2, ctx.k(6, 4), (u, v) => { const x = (u - 0.5) * 2, wd = w * (1 - v ** 1.6) * (0.55 + 0.45 * smooth(0, 0.15, v)), arch = -l * o.arch * v * v; return add(add(mad(q.p, d, l * v), mul(out, arch - Math.abs(x) * wd * 0.45)), mul(side, x * wd)) }, { thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2, e = smooth(0.7, 1, x) * smooth(0.1, 0.5, v); m.flex(l * 0.08, v, ph + i * 0.01).skin(0.55, 0.6).ink(pal.leafAt(clamp(0.15 + tone + v * 0.6)).map((c, k) => mix(c, edge[k], e * 0.6 + smooth(0.85, 1, v) * 0.5)), 0.55 + 0.45 * v).glow(edge, (e * 0.4 + smooth(0.9, 1, v) * 0.5) * ctx.lit) } })
  }
}

/** Resin oozing from a fork: a string of clear red beads hanging, the lowest lit. */
function ooze(ctx, m, q, r, ph, blood) {
  const { pal, rng } = ctx, n = rng.int(2, 5), A = r * n * 1.6
  m.at().bind(q.flex, q.phase).root(q.p, DOWN); m.held = true; let p = mad(q.p, DOWN, q.r * 0.8)
  for (let i = 0; i < n; i++) { const k = r * (0.7 + i * 0.2) * rng.range(0.85, 1.15); glassTurned(m, p, DOWN, k, PROFILES.drop, { sides: ctx.sides(7), paint: v => m.flex(A, (i + v) / n, ph).skin(0.75, 1, 0.2).ink(blood.map((c, j) => mix(c * 0.6, pal.throat[j], 0.2))).glow(blood, (i === n - 1 ? 0.9 : 0.3) * ctx.lit) }); p = mad(p, DOWN, k * 3.6) }
  m.held = false
}

/** Bleedcrowns: one thick bole, then fork after even fork until the tips make a flat umbrella of sword rosettes; red light runs down the veins. */
export function bleedcrown(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ umbrella: 5, bowl: 3, twin: 1, young: 0.5 })), G = new Grower(rng), r0 = H * g.girth, levels = plan === 'young' ? 3 : Math.round(g.forks), o = rng.range(0, 99)
  const blood = pal.glow2.map((c, i) => mix(c, RED[i], 0.6)), bole = H * (plan === 'young' ? 0.62 : g.bole), so = ctx.once('sword', r => ({ open: r.range(0.9, 1.35), wide: r.range(0.04, 0.08), arch: r.range(0.05, 0.3) }))
  const fork = (from, d, L, r, level, plane) => {
    const last = level >= levels, b = G.limb(from.p, d, L, { r0: r, r1: r * 0.8, steps: 5, wander: 0.12, rise: 0, depth: level, from, tip: last })
    if (last) return
    const end = b.nodes[b.nodes.length - 1], ax = norm(rotate(plane, b.dir, Math.PI / 2)), sp = g.splay * (plan === 'bowl' ? 0.75 : 1) * rng.range(0.85, 1.15)
    const radial = norm([end.p[0], 0, end.p[2]]), lift = plan === 'bowl' ? 0.12 : 0.02
    for (const sgn of [-1, 1]) { let dd = norm(add(add(rotate(b.dir, ax, sgn * sp), mul(radial, 0.12)), [0, lift, 0])); if (dd[1] < 0.35) dd = norm(add(dd, [0, 0.35 - dd[1], 0])); fork(end, dd, L * g.forkShrink * rng.range(0.9, 1.1), r * 0.74, level + 1, ax) }
  }
  const stems = plan === 'twin' ? 2 : 1
  for (let k = 0; k < stems; k++) {
    const a = rng.range(0, TAU), lean = stems > 1 ? 0.22 : rng.range(0, 0.06), base = stems > 1 ? [Math.cos(a) * r0 * 0.8, 0, Math.sin(a) * r0 * 0.8] : [0, 0, 0], d = [Math.cos(a) * Math.sin(lean), Math.cos(lean), Math.sin(a) * Math.sin(lean)]
    const trunk = G.limb(base, d, bole, { r0: r0 * (stems > 1 ? 0.8 : 1), r1: r0 * 0.8, steps: 10, wander: 0.12, flare: 0.5, swell: 0.08, tip: false }), e = trunk.nodes[trunk.nodes.length - 1]
    const n = plan === 'young' ? 2 : rng.int(2, 3)
    for (let i = 0; i < n; i++) { const b = a + i / n * TAU, t = g.splay * 1.3, dd = [Math.cos(b) * Math.sin(t), Math.cos(t), Math.sin(b) * Math.sin(t)]; fork(e, dd, H * g.reach, r0 * 0.6, 1, norm(cross(dd, UP))) }
  }
  const sk = G.done(), veins = rng.int(5, 9), vein = (T, a, p) => Math.abs(Math.cos(a * veins / 2 + T * 5 + noise(p[0] / r0 * 0.5 + o, p[1] / r0 * 0.25, p[2] / r0 * 0.5) * 0.5)) ** 40
  stock.roots(ctx, m, sk)
  m.skin(0.3, 0.45)
  for (const l of sk.limbs) limbTube(ctx, m, l, { sides: l.depth ? 9 : 18, color: (t, T, a, p) => { const v = vein(T, a, p), c = ctx.mark(pal.stemAt(T * 0.8), p, T); return c.map((x, i) => mix(x * (0.85 + 0.15 * smooth(-0.2, 0.4, noise(a * 3 + o, p[1] / r0 * 2, 1))), blood[i] * 0.5, v * 0.7)) }, glow: (t, T, a, p) => [blood, vein(T, a, p) * 0.8 * ctx.lit] })
  // Resin hangs under the first forks.
  for (const l of sk.limbs) if (l.depth >= 1 && l.depth <= 3 && rng.chance(0.55)) { const q = on(l, 0.02), r = H * 0.006 * rng.range(0.8, 1.4); if (q.p[1] > H * 0.25) ooze(ctx, m, { ...q, r: l.nodes[0].r }, r, q.phase, blood) }
  const L = H * g.leaf, nl = Math.max(7, ctx.count(Math.round(g.rosette)))
  sk.tips.forEach((t, i) => { const q = { p: t.p, dir: t.dir, flex: t.flex, phase: t.phase }; swords(ctx, m, q, nl, L * rng.range(0.85, 1.15), so, i * 0.13, blood)
    if (rng.chance(g.berries)) for (let b = 0; b < 5; b++) { const d = norm(add(UP, mul(rng.dir(), 0.6))); m.at().bind(t.flex, t.phase); turned(m, mad(t.p, d, L * 0.12), d, L * 0.05, PROFILES.ball, { sides: ctx.sides(7), paint: v => m.flex(L * 0.06, 1, i * 0.13).skin(0.6, 0.9).ink(blood.map(c => c * 0.7)).glow(blood, 0.85 * ctx.lit) }) } })
  m.at()
}

/** A rosette of thick recurved succulent leaves, toothed edges lit, and sometimes a branched candle of lit flowers out of its heart. */
function succulent(ctx, m, q, n, L, o, ph, candle) {
  const { pal, rng } = ctx, up = norm(add(mul(q.dir, 0.6), UP))
  m.at().bind(q.flex, q.phase)
  for (let i = 0; i < n; i++) {
    const s = Math.sqrt((i + 0.5) / n), a = i * GOLDEN + ph * 7, out = around(up, a), tilt = mix(0.3, o.open, s), l = L * mix(0.6, 1, s) * rng.range(0.85, 1.1), d0 = norm(add(mul(up, Math.cos(tilt)), mul(out, Math.sin(tilt)))), N = ctx.k(9, 5)
    const pts = walk(q.p, d0, l, N, (e, t) => steer(e, t < 0.5 ? norm(add(out, mul(DOWN, o.recurve))) : UP, 0.18)), side = norm(cross(d0, up))
    m.root(q.p, d0, true); m.held = true
    strip(ctx, m, pts, side, t => l * o.wide * (1 - t ** 1.5) * (0.75 + 0.25 * smooth(0, 0.2, t)) + l * 0.01, { flat: 0.38, sides: 8, paint: (t, ang) => { const edge = Math.abs(Math.cos(ang)) ** 8 * (0.5 + 0.5 * Math.sin(t * 40) ** 8), top = Math.sin(ang) > 0; m.flex(l * 0.06, t, ph).skin(0.4, 0.7, 0.1).ink(pal.leafAt(clamp(0.2 + t * 0.55 + (top ? 0.1 : -0.05))), 0.6 + 0.4 * t).glow(t > 0.88 ? pal.glow2 : pal.glow, (edge * 0.6 + smooth(0.88, 1, t) * 0.7) * ctx.lit) } })
    m.held = false
  }
  if (!candle) return
  for (let c = 0, nc = rng.int(1, 3); c < nc; c++) {
    const d = norm(add(UP, mul(rng.dir(), 0.3))), h = L * rng.range(1.1, 1.7), pts = line(ctx.k(10, 5), t => add(mad(q.p, d, h * t), [0, 0, 0])), A = h * 0.15
    m.root(q.p, d, true); m.held = true
    tube(m, pts, { sides: 5, radius: t => L * 0.03 * (1.2 - t * 0.6), paint: t => m.flex(A, t, ph).skin(0.4, 0.5).ink(pal.stemAt(0.7 + t * 0.3)).glow() })
    for (let b = 0; b < 3; b++) { const t0 = mix(0.45, 0.8, b / 2), p0 = mad(q.p, d, h * t0), bd = norm(add(d, mul(around(d, b * 2.1 + ph), 0.8))); tube(m, [p0, mad(p0, bd, h * 0.18)], { sides: 4, radius: () => L * 0.015, paint: t => m.flex(A, t0, ph).ink(pal.stemAt(0.8)).glow() })
      for (let f = 0; f < 6; f++) { const u = f / 6, p = mad(mad(q.p, d, h * (t0 + u * 0.12)), bd, h * 0.18 * u), k = L * 0.04 * (1.2 - u * 0.5); turned(m, p, norm(add(bd, UP)), k, PROFILES.bead, { sides: 5, paint: v => m.flex(A, t0 + u * 0.1, ph).skin(0.6, 0.6).ink(pal.nubAt(0.4 + v * 0.6)).glow(pal.glow2, (0.5 + v * 0.45) * ctx.lit) }) } }
    for (let f = 0; f < 8; f++) { const u = 0.82 + f * 0.022, p = mad(q.p, d, h * u); turned(m, mad(p, around(d, f * 2.4), L * 0.02), around(d, f * 2.4), L * 0.04, PROFILES.bead, { sides: 5, paint: v => m.flex(A, u, ph).skin(0.6, 0.6).ink(pal.nubAt(0.4 + v * 0.6)).glow(pal.glow2, (0.5 + v * 0.45) * ctx.lit) }) }
    m.held = false
  }
}

/** Quivertrees: a stout tapering trunk, a few even forks of fat tubes, a rounded crown of succulent rosettes; the skin is cracked into plates and light comes out of the cracks. */
export function quivertree(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ crown: 4, tall: 2, giant: 2 })), G = new Grower(rng), r0 = H * g.girth * (plan === 'giant' ? 1.35 : 1), levels = Math.round(g.forks) + (plan === 'tall' ? -1 : 0), o = rng.range(0, 99)
  const so = ctx.once('rosette', r => ({ open: r.range(1.2, 1.7), wide: r.range(0.18, 0.28), recurve: r.range(0.2, 0.9) })), bole = H * (plan === 'tall' ? g.bole * 1.5 : g.bole)
  const fork = (from, d, L, r, level, plane) => {
    const last = level >= levels, b = G.limb(from.p, d, L, { r0: r, r1: r * 0.88, steps: 5, wander: 0.2, rise: 0, depth: level, from, tip: last })
    if (last) return
    const end = b.nodes[b.nodes.length - 1], ax = norm(rotate(plane, b.dir, Math.PI / 2 + rng.range(-0.4, 0.4))), sp = g.splay * rng.range(0.85, 1.15)
    for (const sgn of [-1, 1]) { let dd = rotate(b.dir, ax, sgn * sp); dd = norm(add(dd, mul(norm([end.p[0] + 1e-6, 0, end.p[2]]), 0.25))); if (dd[1] < 0.3) dd = norm(add(dd, [0, 0.3 - dd[1], 0])); fork(end, dd, L * g.forkShrink * rng.range(0.85, 1.12), r * 0.78, level + 1, ax) }
  }
  const lean = rng.range(0, 0.1), la = rng.range(0, TAU), trunk = G.limb([0, 0, 0], [Math.cos(la) * Math.sin(lean), Math.cos(lean), Math.sin(la) * Math.sin(lean)], bole, { r0, r1: r0 * 0.62, steps: 12, wander: 0.1, flare: 0.35, swell: plan === 'giant' ? 0.25 : 0.06, tip: false })
  const e = trunk.nodes[trunk.nodes.length - 1], d = trunk.dir, ax = norm(cross(d, [1, 0, 0.3]))
  const first = rng.chance(0.5) ? 3 : 2, a1 = rng.range(0, TAU)
  for (let i = 0; i < first; i++) { const s0 = around(d, a1 + i / first * TAU), dd = norm(add(mul(d, Math.cos(g.splay * 1.25)), mul(s0, Math.sin(g.splay * 1.25)))); fork(e, dd, H * g.reach * (first === 3 ? 0.9 : 1), r0 * (first === 3 ? 0.5 : 0.56), 1, norm(cross(dd, d))) }
  const sk = G.done(), cs = r0 * g.plates
  // Plates and cracks in world space, so they run on across forks.
  const crack = p => { const [a, b] = cells(p[0] / cs + o, p[1] / cs * 0.7, p[2] / cs); return smooth(0.16, 0.02, b - a) }
  flares(ctx, m, [0, 0, 0], r0 * 0.9, rng.int(5, 7), t => pal.stemAt(0.05 + t * 0.1), { reach: [1.3, 2.2] })
  m.skin(0.3, 0.35)
  for (const l of sk.limbs) limbTube(ctx, m, l, { sides: l.depth ? 16 : 30, dense: l.depth ? 3 : 5, swell: (t, T) => 1 + 0.06 * Math.sin(T * 30) * (1 - T), color: (t, T, a, p) => { const k = crack(p), c = ctx.mark(pal.stemAt(0.1 + T * 0.8), p, T), lift = 0.85 + 0.25 * noise(p[0] / cs * 2 + o, p[1] / cs * 2, p[2] / cs * 2); return c.map((x, i) => mix(x * lift, pal.base[i] * 0.3, k)) }, glow: (t, T, a, p) => [pal.glow, crack(p) * 0.85 * ctx.lit] })
  const L = H * g.leaf, nl = Math.max(8, ctx.count(Math.round(g.rosette)))
  sk.tips.forEach((t, i) => succulent(ctx, m, { p: t.p, dir: t.dir, flex: t.flex, phase: t.phase }, nl, L * rng.range(0.85, 1.15), so, i * 0.17, rng.chance(g.candles)))
  m.at()
}

const BULB = [[0.25, 0], [0.7, 0.3], [1, 0.9], [0.92, 1.5], [0.55, 1.95], [0.2, 2.1], [0, 2.3]]
/** Shag: dead spikes hanging all along a limb, longest low down, like a coat. */
function shag(ctx, m, l, H, dens, len, straw) {
  const { rng, pal } = ctx, L = l.nodes.reduce((s, n, i) => i ? s + Math.hypot(...sub(n.p, l.nodes[i - 1].p)) : 0, 0), n = ctx.count(Math.round(L / (H * dens)))
  for (let i = 0; i < n; i++) {
    const s = rng.range(0.04, 0.92), q = on(l, s), out = around(q.dir, rng.range(0, TAU)), d = norm(add(add(mul(out, 0.55), mul(q.dir, -0.35)), [0, -0.75, 0])), k = (q.r * 1.6 + H * len) * rng.range(0.6, 1.2) * (1.2 - s * 0.5), tone = rng.range(0, 0.5)
    m.bind(q.flex, q.phase); turned(m, mad(q.p, out, q.r * 0.8), d, k * 0.06, [[1, 0], [0.8, 6], [0.4, 13], [0, 17]], { sides: 3, paint: v => m.flex(k * 0.25, v, q.phase + s).skin(0.15, 0.2).ink(straw.map((c, j) => mix(c, pal.stemAt(0.5)[j], tone) * (0.55 + 0.45 * v)), 0.4 + 0.6 * v).glow() })
  }
}
/** A lit cluster over a rosette: a short thick stalk and a crowd of waxy bulbs, the outer ones lower. */
function bulbs(ctx, m, q, R, ph) {
  const { pal, rng } = ctx, up = norm(add(q.dir, [0, 0.8, 0])), top = mad(q.p, up, R * 1.2), n = ctx.count(rng.int(28, 44)) + 6, A = R * 0.6
  // The stalk runs on up through the cluster as a cob, swelling to where the bulbs stand, so every bulb grows from it.
  const W = u => Math.sin(Math.PI * Math.min(1, 0.1 + clamp(u) * 0.95)) ** 0.7, h0 = R * 0.95, h1 = R * 2.25, uAt = h => (h - h0) / (R * 1.3)
  m.at().bind(q.flex, q.phase).root(q.p, up); m.held = true
  tube(m, [0, 0.2, 0.42, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map(t => mad(q.p, up, h1 * t)), { sides: 6, radius: t => { const h = t * h1; return Math.max(R * 0.16 * (1 - Math.min(1, h / (R * 1.2)) * 0.4), h > h0 ? R * 0.3 * W(uAt(h)) * 0.9 : 0) }, paint: t => { const h = t * h1; m.flex(A, h < h0 ? h / h0 * 0.6 : 0.6 + uAt(h) * 0.4, ph).skin(0.4, 0.5).ink(pal.stemAt(0.7 + Math.min(1, h / h0) * 0.2)).glow(pal.glow, Math.min(1, h / h0) * 0.3 * ctx.lit) } })
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, a = i * GOLDEN, w = W(u), d = norm(add(mul(around(up, a), 1), mul(up, 0.6 - u))), p = add(mad(top, up, R * (u * 1.3 - 0.25)), mul(around(up, a), R * 0.3 * w)), k = R * 0.13 * rng.range(0.8, 1.2) * (0.6 + 0.4 * w); turned(m, p, d, k, BULB, { sides: ctx.sides(6), paint: v => m.flex(A, 0.6 + u * 0.4, ph).skin(0.75, 0.8).ink(pal.nubAt(0.3 + v * 0.7)).glow(pal.glow2, (0.35 + v * 0.6) * ctx.lit) }) }
  m.held = false
}

/** Shaggyarms: arms that grow, stop, and fork off at odd angles, every one hung with a shag of dead spikes, a dagger rosette and a lit cluster at each end. */
export function shaggyarm(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ candelabra: 4, sprawler: 2, young: 1 })), G = new Grower(rng), r0 = H * g.girth, levels = plan === 'young' ? rng.int(1, 2) : Math.round(g.forks)
  const straw = pal.rim.map((c, i) => mix(c, [0.62, 0.52, 0.36][i], 0.6)), so = ctx.once('dagger', r => ({ open: r.range(1.35, 1.8), wide: r.range(0.035, 0.06), arch: r.range(-0.05, 0.12) }))
  const seg = (from, d, L, r, level) => {
    const last = level >= levels, b = G.limb(from.p, d, L, { r0: r, r1: r * 0.85, steps: 6, wander: 0.35, rise: plan === 'sprawler' ? 0.15 : 0.35, depth: level, from, tip: last })
    if (last) return
    const end = b.nodes[b.nodes.length - 1], k = rng.chance(0.35) ? 3 : 2, a0 = rng.range(0, TAU)
    for (let i = 0; i < k; i++) { const off = rng.range(0.6, 1.4) * (plan === 'sprawler' ? 1.15 : 1), s = around(b.dir, a0 + i / k * TAU + rng.range(-0.4, 0.4)); let dd = norm(add(mul(b.dir, Math.cos(off)), mul(s, Math.sin(off)))); if (dd[1] < -0.15) dd = norm(add(dd, [0, -0.15 - dd[1], 0])); seg(end, dd, L * rng.range(0.6, 0.9), r * 0.78, level + 1) }
  }
  const lean = rng.range(0, plan === 'young' ? 0.1 : 0.2), la = rng.range(0, TAU)
  seg({ p: [0, 0, 0] }, [Math.cos(la) * Math.sin(lean), Math.cos(lean), Math.sin(la) * Math.sin(lean)], H * (plan === 'young' ? 0.6 : g.bole), r0, 0)
  const sk = G.done()
  flares(ctx, m, [0, 0, 0], r0 * 1.1, rng.int(4, 6), t => pal.base.map(c => c * 0.6), { reach: [1.5, 2.6] })
  m.skin(0.15, 0.25)
  for (const l of sk.limbs) limbTube(ctx, m, l, { sides: l.depth ? 9 : 14, color: (t, T, a, p) => { const c = ctx.mark(pal.stemAt(0.1 + T * 0.5), p, T), k = noise(a * 3, p[1] / r0 * 4, 0); return c.map(x => x * (0.55 + 0.3 * smooth(-0.3, 0.5, k))) } })
  for (const l of sk.limbs) shag(ctx, m, l, H, g.shag, g.shagLength, straw)
  const L = H * g.leaf
  sk.tips.forEach((t, i) => { const q = { p: t.p, dir: t.dir, flex: t.flex, phase: t.phase, r: t.r }; swords(ctx, m, q, Math.max(10, ctx.count(Math.round(g.rosette))), L * rng.range(0.85, 1.15), so, i * 0.11, pal.glow); if (rng.chance(g.bloom)) bulbs(ctx, m, q, L * 0.7, i * 0.11) })
  m.at()
}
