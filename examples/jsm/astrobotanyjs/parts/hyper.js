// Heads that are shapes in four dimensions. What we see is their projection; the hyper gene turns them through the fourth
// dimension while the plant lives (see turn4() in src/motion.js). Registers ORGANS.tesseract, ORGANS.swellstar,
// ORGANS.clifford, ORGANS.linkwreath.
//
// Everything here is made of rigid pieces hung from four-dimensional points (beads, cores, shells), so it stays round and
// shades true however it turns. Each head has a lit heart at its four-dimensional centre, which never moves: the stalk holds
// it, and spokes or the shape itself hold everything else to it, so nothing floats.
import { add, mix, mul, norm, TAU } from '../core/math.js'
import { PROFILES, surface, turned } from '../core/shapes.js'
import { ORGANS } from './organs.js'

const lerp4 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
/** The eye along the fourth axis, metres, once per plant: `k` head radii from the first head drawn. */
const eyeOf = (ctx, R, k) => ctx.once('eye4', () => R * k)

const BEAD = [[0, 0], [0.75, 0.35], [1, 1], [0.75, 1.65], [0, 2]]
/** A bead hung from the four-dimensional point c (unit space of the head), r its radius. */
function bead(ctx, m, c, r, paint, sides = 5) {
  const p = m.view4(c, c[3]); m.hyper(c[3], { at: p })
  turned(m, [p[0], p[1] - r, p[2]], [0, 1, 0], r, sides > 5 ? PROFILES.ball : BEAD, { sides: ctx.sides(sides), paint })
}
/** Beads from a to b, close enough to read as one strut even when the turn draws it out to twice its length. skip(c): leave a bead out. */
function strut(ctx, m, a, b, r, paint, ends = false, skip = () => false) {
  const seen = Math.hypot(...[0, 1, 2].map(i => m.view4(b, b[3])[i] - m.view4(a, a[3])[i])), n = Math.max(2, Math.ceil(seen * 2.2 / (r * 2) * Math.max(0.6, Math.sqrt(ctx.detail))))
  for (let i = ends ? 0 : 1; i <= (ends ? n : n - 1); i++) { const c = lerp4(a, b, i / n); if (!skip(c)) bead(ctx, m, c, r, v => paint(i / n, v)) }
}
/** A spoke from the heart (radius h) out to c: it starts at the heart's skin, so nothing the turn moves is hidden inside it
 *  against the stalk, and keeps off the stalk where it comes in. */
const spoke = (ctx, m, c, r, h, down, paint) => strut(ctx, m, c.map(v => v * 0.04), c, r, paint, true, q => Math.hypot(...m.view4(q, q[3])) < h * 0.85 || onStalk(m, q, 0.16, down))
/**
 * Beads round a closed curve at(t) in four dimensions, t 0..1, placed by how long the curve looks at rest, so they touch
 * wherever the eye draws it out; paint(t, v).
 */
function loop(ctx, m, at, r, paint, skip = () => false) {
  const N = 240, seen = Array.from({ length: N + 1 }, (_, i) => { const c = at(i / N); return m.view4(c, c[3]) }), len = [0]
  for (let i = 1; i <= N; i++) len.push(len[i - 1] + Math.hypot(...[0, 1, 2].map(k => seen[i][k] - seen[i - 1][k])))
  const n = Math.max(10, Math.ceil(len[N] / (r * 1.6) * Math.max(0.85, Math.sqrt(ctx.detail)))) // never so few that neighbours part
  for (let k = 0, i = 0; k < n; k++) { const want = k / n * len[N]; while (len[i + 1] < want) i++; const t = (i + (want - len[i]) / Math.max(1e-9, len[i + 1] - len[i])) / N; if (!skip(at(t))) bead(ctx, m, at(t), r, v => paint(t, v)) }
}
/** Where the stalk comes into the head, in the head's frame: a unit direction from the heart down the stalk. */
const stalkIn = (f, tip) => { const d = tip?.dir ?? f.y, v = [f.x, f.y, f.z].map(a => -(a[0] * d[0] + a[1] * d[1] + a[2] * d[2])), l = Math.hypot(...v) || 1; return v.map(x => x / l) }
/** True if a four-dimensional point is seen within `clear` of the stalk below the heart, where it comes in. */
const onStalk = (m, c, clear, down) => { const p = m.view4(c, c[3]), h = p[0] * down[0] + p[1] * down[1] + p[2] * down[2]; return h > 0.08 && Math.hypot(p[0] - down[0] * h, p[1] - down[1] * h, p[2] - down[2] * h) < clear }
/** The heart: a lit bud at the centre, with a collar where the stalk comes in from below. */
function heart(ctx, m, r, pal) {
  m.hyper(null)
  turned(m, [0, -r * 1.9, 0], [0, 1, 0], r, [[0, 0], [0.55, 0.05], [0.7, 0.5], [0.95, 1.2], [1, 1.9], [0.75, 2.6], [0, 2.9]], { sides: ctx.sides(10), paint: v => m.skin(0.7, 0.8, 0.3).ink(pal.discAt(0.3 + v * 0.6), 0.6 + 0.4 * v).glow(pal.glow, (0.25 + 0.75 * v) * ctx.lit) })
}

/**
 * A hypercube of lit struts: 16 corners, 32 edges, and 8 spokes from the heart to the corners of the far cube. Seen in
 * perspective, the far cube is the small one inside; turning through the fourth dimension swaps them, so it turns itself
 * inside out.
 */
ORGANS.tesseract = (ctx, m, f, R, tip) => {
  const pal = ctx.pal, o = ctx.once('tesseract', r => ({ eye: r.range(2.8, 3.4), strut: r.range(0.045, 0.07), node: r.range(1.7, 2.4), size: r.range(0.42, 0.5) })), s = o.size
  m.at(f, R); m.hyper(0, { eye: eyeOf(ctx, R, o.eye) }); m.flex(0)
  const corners = Array.from({ length: 16 }, (_, k) => [0, 1, 2, 3].map(i => (k >> i & 1 ? 1 : -1) * s))
  const lit = (t, v) => m.skin(0.6, 0.8, 0.25).ink(pal.threadAt(0.4 + 0.5 * Math.abs(t - 0.5) * 2), 0.8).glow(pal.glow2, (0.25 + 0.3 * v) * ctx.lit)
  for (let a = 0; a < 16; a++) for (let i = 0; i < 4; i++) { const b = a ^ (1 << i); if (b > a) strut(ctx, m, corners[a], corners[b], o.strut, lit) }
  for (const c of corners) bead(ctx, m, c, o.strut * o.node, v => m.skin(0.75, 0.9, 0.4).ink(pal.tip, 0.9).glow(pal.glow, (0.6 + 0.4 * v) * ctx.lit), 8)
  for (const c of corners.filter(c => c[3] < 0)) spoke(ctx, m, c, o.strut * 0.7, 0.13, stalkIn(f, tip), (t, v) => m.skin(0.5, 0.6).ink(pal.discAt(0.2 + 0.6 * t), 0.7).glow(pal.glow, t * 0.3 * ctx.lit))
  heart(ctx, m, 0.13, pal)
  m.at()
}

/**
 * A star of balls that are each four-dimensional: a lit core inside a clear shell, resting in our space round the heart. As
 * the head turns, each ball passes out of our space and back, so we see it shrink to a point and swell again, the core
 * before the shell: slices of a bloom passing through.
 */
ORGANS.swellstar = (ctx, m, f, R) => {
  const pal = ctx.pal, o = ctx.once('swellstar', r => ({ n: r.int(5, 8), ball: r.range(0.26, 0.34), core: r.range(0.45, 0.6), tilt: r.range(-0.35, 0.45), out: r.range(0.92, 1.05) }))
  m.at(f, R); m.flex(0)
  const H = 0.16, W = (H + o.ball) * o.out, sides = ctx.sides(14), rows = ctx.k(10, 6), rng = ctx.rng
  for (let k = 0; k < o.n; k++) {
    const a = k / o.n * TAU + rng.range(-0.2, 0.2), e = o.tilt + rng.range(-0.25, 0.25), d = norm([Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]), c = mul(d, W), r = o.ball * rng.range(0.85, 1.12)
    // Slices: each vertex's distance from the ball's middle is its slice's radius.
    const ball = (rad, paint, glass) => { m.hyper(0, { at: c, slice: true }); surface(m, sides, rows, (u, v) => { const t = u * TAU, p = v * Math.PI; return add(c, mul([Math.cos(t) * Math.sin(p), -Math.cos(p), Math.sin(t) * Math.sin(p)], rad)) }, { loop: true, glass, paint }) }
    ball(r * o.core, (u, v) => m.skin(0.8, 0.9, 0.35).ink(pal.tip, 0.9).glow(pal.glow, (0.55 + 0.45 * Math.sin(v * Math.PI)) * ctx.lit))
    ball(r, (u, v) => m.skin(0.9, 0.95, 0.2).ink(pal.discAt(0.5 + 0.4 * v), 0.95).glow(pal.glow2, 0.12 * ctx.lit), true)
    // A neck of beads from the heart to the ball's middle, seen straight on so it keeps to that middle as the ball turns
    // away; when the ball has gone, the neck still points to where it will come back.
    const steps = Math.max(3, Math.ceil(W / 0.05 * Math.max(0.6, Math.sqrt(ctx.detail))))
    for (let i = 1; i <= steps; i++) { const t = i / steps, p = mul(d, mix(H * 0.6, W, t)); m.hyper(0, { at: p, flat: true }); turned(m, [p[0], p[1] - 0.035, p[2]], [0, 1, 0], 0.035, [[0, 0], [0.75, 0.35], [1, 1], [0.75, 1.65], [0, 2]], { sides: ctx.sides(5), paint: v => m.skin(0.5, 0.6).ink(pal.stemAt(0.6 + 0.4 * t), 0.8).glow(pal.glow, t * 0.35 * ctx.lit) }) }
  }
  heart(ctx, m, H, pal)
  m.at()
}

/** Points of the Clifford torus, a flat torus on the unit three-sphere: (cos a, sin a) in one plane, (cos b, sin b) in the other. */
const torus4 = (a, b) => [Math.cos(a), Math.cos(b), Math.sin(a), Math.sin(b)].map(v => v * Math.SQRT1_2)

/**
 * A torus woven of lit rings that lies on a sphere in four dimensions. Seen from an eye just off that sphere it is a ring
 * round the stalk; turning through the fourth dimension, it rolls through its own hole.
 */
ORGANS.clifford = (ctx, m, f, R, tip) => {
  const pal = ctx.pal, o = ctx.once('clifford', r => ({ a: r.int(7, 10), b: r.int(5, 8), bead: r.range(0.035, 0.05), size: r.range(0.42, 0.5), eye: r.range(1.5, 1.8), spokes: r.int(3, 5) }))
  m.at(f, R); m.hyper(0, { eye: eyeOf(ctx, R, o.eye * o.size) }); m.flex(0)
  const s = o.size, at = (a, b) => torus4(a, b).map(v => v * s), down = stalkIn(f, tip), clear = c => onStalk(m, c, 0.16, down)
  // Rings both ways round the torus, one family lit warm, the other cool: strings of pearls, kept off the stalk.
  for (let j = 0; j < o.b; j++) loop(ctx, m, t => at(t * TAU, j / o.b * TAU), o.bead, (t, v) => m.skin(0.6, 0.8, 0.3).ink(pal.threadAt(0.3 + 0.6 * t), 0.85).glow(pal.glow, (0.3 + 0.4 * v) * ctx.lit), clear)
  for (let i = 0; i < o.a; i++) loop(ctx, m, t => at(i / o.a * TAU, t * TAU), o.bead * 0.8, (t, v) => m.skin(0.6, 0.8, 0.3).ink(pal.nubAt(0.3 + 0.6 * t), 0.85).glow(pal.glow2, (0.2 + 0.3 * v) * ctx.lit), clear)
  // Spokes from the heart to the inner equator, where the torus is nearest the heart: none along the stalk, but always the two
  // furthest from it, so the ring is held.
  const gap = p => Math.min(...[0.3, 0.6, 1].map(t => { const q = m.view4(p.map(v => v * t), p[3] * t), h = q[0] * down[0] + q[1] * down[1] + q[2] * down[2]; return h < 0 ? 1 : Math.hypot(q[0] - down[0] * h, q[1] - down[1] * h, q[2] - down[2] * h) }))
  const spokes = Array.from({ length: o.spokes }, (_, k) => at((k + 0.5) / o.spokes * TAU, Math.PI * 1.5)).map(p => ({ p, gap: gap(p) })).sort((a, b) => b.gap - a.gap)
  spokes.forEach(({ p, gap }, k) => { if (k < 2 || gap > 0.16) spoke(ctx, m, p, o.bead * 0.8, 0.12, down, (t, v) => m.skin(0.5, 0.6).ink(pal.discAt(0.3 + 0.5 * t), 0.75).glow(pal.glow, t * 0.3 * ctx.lit)) })
  heart(ctx, m, 0.12, pal)
  m.at()
}

/**
 * Rings of light that are each linked through every other: great circles of the three-sphere, one through each point of a
 * small patch of directions, seen from just off the sphere. Turning, they flow round and through one another and never touch.
 * Each ring is held to the heart by one spoke.
 */
ORGANS.linkwreath = (ctx, m, f, R, tip) => {
  const pal = ctx.pal, o = ctx.once('linkwreath', r => ({ n: r.int(7, 13), spread: r.range(0.35, 0.7), bead: r.range(0.03, 0.045), size: r.range(0.42, 0.5), eye: r.range(1.55, 1.85), twist: r.range(0, TAU) }))
  m.at(f, R); m.hyper(0, { eye: eyeOf(ctx, R, o.eye * o.size) }); m.flex(0)
  const s = o.size, rng = ctx.rng, down = stalkIn(f, tip)
  for (let k = 0; k < o.n; k++) {
    // The fibre over one direction: cos(eta) e^(i(t + p)) in one plane, sin(eta) e^(i(t + q)) in the other. One that would pass
    // where the stalk comes up is drawn again.
    const fibre = () => { const eta = Math.PI / 4 + (rng.next() - 0.5) * o.spread, p = k / o.n * TAU + rng.range(-0.3, 0.3), q = o.twist + rng.range(-0.6, 0.6); return t => [Math.cos(eta) * Math.cos(t * TAU + p), Math.sin(eta) * Math.cos(t * TAU + q), Math.cos(eta) * Math.sin(t * TAU + p), Math.sin(eta) * Math.sin(t * TAU + q)].map(v => v * s) }
    let at = fibre(); for (let tries = 0; tries < 20 && Array.from({ length: 48 }, (_, i) => at(i / 48)).some(c => onStalk(m, c, 0.16, down)); tries++) at = fibre()
    const hue = k / o.n
    loop(ctx, m, at, o.bead, (t, v) => m.skin(0.6, 0.85, 0.35).ink(pal.threadAt(mix(0.25, 0.9, hue)), 0.85).glow(hue < 0.5 ? pal.glow : pal.glow2, (0.3 + 0.5 * v) * ctx.lit))
    // Its spoke, to the point of the ring nearest the heart.
    let best = 0, near = Infinity; for (let i = 0; i < 96; i++) { const c = at(i / 96), d = Math.hypot(...m.view4(c, c[3])); if (d < near) { near = d; best = i } }
    const c = at(best / 96); spoke(ctx, m, c, o.bead * 0.75, 0.12, down, (t, v) => m.skin(0.5, 0.6).ink(pal.discAt(0.3 + 0.5 * t), 0.75).glow(pal.glow, t * 0.25 * ctx.lit))
  }
  heart(ctx, m, 0.12, pal)
  m.at()
}
