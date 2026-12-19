// Pipelures: twining vines hung with bent pipe flowers. A netted chamber with a lit window at the bend, a narrow neck, a flared patterned mouth.
import { add, clamp, cross, curve, GOLDEN, lerp, mad, mix, mul, norm, perp, smooth, sub, TAU, toWorld } from '../core/math.js'
import { cells, fbm } from '../core/noise.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { arcIndex, blade, bladeFrame, bladePoints, cloud, cord, mixc, pathAt, pointAt, scale } from './orders1.js'

/** Net lines on a skin: 0 in the cells, 1 on their walls. */
const net = (p, k, seed) => { const [a, b] = cells(p[0] * k + seed, p[1] * k, p[2] * k); return smooth(0.13, 0.03, b - a) }

/**
 * One pipe flower in frame f (x where the mouth looks, y up), L long. It hangs from f.o, swells into a chamber, bends back up and opens.
 * o: { utricle, neck, bend, limb, mouth, cup, net, waves, tail, fringe, window }.
 */
export function pipe(ctx, m, f, L, o, { phase = 0, amp = 0.15, along = 0.4 } = {}) {
  const { pal, rng } = ctx, lit = ctx.lit, seed = rng.range(0, 40), b = o.bend
  const ctrl = [[0, 0, 0], [0.02, -0.18, 0], [0.06 * b, -0.4, 0.02], [0.22 * b, -0.5 - 0.05 * b, 0], [0.4 * b, -0.43, -0.02], [0.5 * b, -0.26, 0], [0.64 * b + 0.08, -0.12, 0]]
  const pts = curve(ctrl, ctx.k(30, 12)), fs = frames(pts), n = pts.length - 1, ru = o.utricle, rt = o.neck
  const rad = t => t < 0.45 ? rt + (ru - rt) * Math.sin(Math.PI * clamp((t - 0.02) / 0.43)) ** 0.75 : rt * (1 + 1.8 * smooth(0.82, 1, t) ** 2)
  m.at(f, L)
  tube(m, fs, { sides: ctx.sides(18), cap: 'none', radius: t => t ? rad(t) * (0.6 + 0.4 * smooth(0, 0.05, t)) : 0, section: (a, t) => 1 + 0.05 * Math.cos(a * 8) * smooth(0.4, 0.6, t), paint: (t, a, p, nn) => {
    const w = o.window * Math.exp(-(((t - 0.36) / 0.09) ** 2)) * smooth(0.1, 0.7, -nn[1] * 0.6 + nn[0] * 0.5), k = net(p, o.net, seed), c = mixc(pal.backAt(clamp(0.25 + t * 0.5)), pal.rim, 0.15)
    m.flex(amp, along * t, phase).skin(0.55 + w * 0.4, 0.6, 0.1).ink(mixc(mixc(c, scale(pal.base, 0.9), k * 0.65), pal.thread, w * 0.7), 0.6 + 0.4 * smooth(0, 0.3, t)).glow(pal.glow2, (w * 0.95 + k * 0.08) * lit)
  } })
  // The mouth: one flared lip round the end of the neck, netted, dark in the throat.
  const e = fs[n], up = norm(sub([0, 1, 0], mul(e.y, e.y[1]))), s1 = Math.hypot(...up) > 0.1 ? norm(up) : e.x, s2 = cross(e.y, s1), R = o.limb, r0 = rt * 2.8
  const lobe = q => o.mouth === 'round' ? 0.82 + 0.18 * Math.sin(q * o.waves) : o.mouth === 'heart' ? (0.3 + 0.7 * ((1 + Math.cos(q)) / 2) ** 0.7) * (1 - 0.3 * Math.exp(-((Math.atan2(Math.sin(q), Math.cos(q)) / 0.18) ** 2))) : 0.22 + 0.78 * ((1 - Math.cos(q)) / 2) ** 2.2
  const at = (u, v) => { const q = u * TAU, Rq = R * lobe(q), r = r0 + Rq * v, d = add(mul(s1, Math.cos(q)), mul(s2, Math.sin(q))); return add(e.o, add(mul(d, r), mul(e.y, (o.cup * v * v - 0.02) * Rq + o.ruffle * Rq * v ** 2 * Math.sin(q * o.waves * 2 + seed)))) }
  surface(m, ctx.k(56, 20), ctx.k(12, 5), at, { loop: true, thin: true, paint: (u, v, p) => {
    const k = net(p, o.net * 0.8, seed + 3), throat = 1 - smooth(0, 0.3, v), rim = smooth(0.88, 1, v), c = mixc(scale(pal.throat, 0.45), pal.discAt(clamp(0.25 + v * 0.6)), smooth(0.05, 0.4, v))
    m.flex(amp, along + v * (1 - along) * 0.5, phase).skin(0.65, 0.55, 0.1).ink(mixc(mixc(c, o.pale ? pal.thread : scale(pal.base, 0.6), k * 0.7 * smooth(0.1, 0.3, v)), pal.rim, rim * 0.45), 0.5 + 0.5 * v).glow(pal.glow, (throat * 0.7 + k * 0.1) * lit)
  } })
  // A dark throat going down into the neck.
  surface(m, ctx.k(18, 8), 3, (u, v) => { const q = u * TAU, d = add(mul(s1, Math.cos(q)), mul(s2, Math.sin(q))); return add(e.o, add(mul(d, mix(r0 * 1.02, rt * 0.5, v)), mul(e.y, -v * r0 * 1.6))) }, { loop: true, thin: true, paint: (u, v) => m.flex(amp, along, phase).skin(0.3, 0.3).ink(scale(pal.throat, 0.25 * (1 - v) + 0.05), 0.3).glow(pal.glow, (0.25 + v * 0.5) * lit) })
  if (o.fringe) for (let i = 0, nf = ctx.count(30); i < nf; i++) { const q = i / nf * TAU + rng.range(-0.05, 0.05), d = add(mul(s1, Math.cos(q)), mul(s2, Math.sin(q))), p = add(e.o, mul(d, r0 * 1.05)); turned(m, p, norm(add(e.y, mul(d, 0.8))), R * 0.012, [[1, 0], [0.6, 5], [0.9, 7], [0, 8.5]], { sides: 4, paint: v => m.flex(amp, along, phase).skin(0.6, 0.6).ink(pal.nubAt(0.3 + v * 0.6)).glow(pal.glow2, v * 0.8 * lit) }) }
  if (o.tail) { // a long tail from the far point of the lip, hanging and searching
    const s = at(0.5, 1), N = ctx.k(20, 8), pts2 = []; let p = s, d = norm(add(mul(s1, -1), [0, -0.5, 0])); const l = o.tail, q = rng.range(0, 6)
    for (let i = 0; i <= N; i++) { const t = i / N; pts2.push(p); p = mad(p, d, l / N); d = norm(add(mad(d, [0, -1, 0], 0.18), [Math.sin(q + t * 8) * 0.12, 0, Math.cos(q + t * 6) * 0.12])); if (m.world(p)[1] < ctx.height * 0.015) d = norm([d[0], Math.max(0.05, d[1]), d[2]]) }
    tube(m, pts2, { sides: ctx.sides(6), cap: 'point', radius: t => R * 0.05 * (1 - t) ** 0.6 + 0.004, paint: t => m.flex(amp + l * 0.3, along + 0.5 * (1 - along) + t * 0.5 * (1 - along), phase).skin(0.6, 0.6).ink(mixc(pal.discAt(0.7), pal.thread, t), 0.7 + 0.3 * t).glow(pal.glow, smooth(0.7, 1, t) * 0.5 * lit) })
  }
  m.at()
}

/** Points over a pipe's chamber, bend and mouth (and its neck with from = 0), so pipes can be hung clear of each other and of leaves. */
export function pipePoints(f, L, o, from = 4) {
  const b = o.bend, ctrl = [[0, 0, 0], [0.02, -0.18, 0], [0.06 * b, -0.4, 0.02], [0.22 * b, -0.5 - 0.05 * b, 0], [0.4 * b, -0.43, -0.02], [0.5 * b, -0.26, 0], [0.64 * b + 0.08, -0.12, 0]], pts = curve(ctrl, 16), fs = frames(pts), e = fs[fs.length - 1]
  const up = norm(sub([0, 1, 0], mul(e.y, e.y[1]))), s1 = Math.hypot(...up) > 0.1 ? norm(up) : e.x, s2 = cross(e.y, s1), out = pts.slice(from).map(p => toWorld(f, mul(p, L)))
  for (let i = 0; i < 12; i++) { const q = i / 12 * TAU; out.push(toWorld(f, mul(add(e.o, add(mul(s1, Math.cos(q) * o.limb), mul(s2, Math.sin(q) * o.limb))), L))) }
  return out
}

/** A twining stem along `path`: two strands wound round each other, leaves alternating up it. Returns sample points for flowers. */
export function vine(ctx, m, path, r, { phase = 0, b0 = 0, b1 = 0.4, leaf, lo, every = 0.08, twist = 9, leaves } = {}) {
  const { pal, rng } = ctx, fs = frames(path), n = fs.length - 1, len = fs.length_, mids = fs.map(f => f.o)
  m.at()
  for (let k = 0; k < 2; k++) {
    // Each strand swells about the vine's middle at the same point along it, found by the strand's own arc length.
    const P = fs.map((f, i) => { const a = k * Math.PI + f.t * twist * TAU, w = r * 1.1 * (1 - f.t * 0.6); return add(f.o, add(mul(f.x, Math.cos(a) * w), mul(f.z, Math.sin(a) * w))) }), idx = arcIndex(P)
    tube(m, P, { keepRoot: true, sides: ctx.sides(6), cap: 'point', radius: t => r * (1 - t * 0.7) * (k ? 0.75 : 1), paint: (t, a, p) => m.root(pointAt(mids, idx(t)), [0, 1, 0], false).bind(mix(b0, b1, t), phase).flex(0).skin(0.35, 0.5).ink(ctx.mark(pal.stemAt(0.2 + t * 0.6), p, t), ctx.ground(p) * (0.75 + 0.25 * Math.sin(a))).glow(pal.glow, smooth(0.9, 1, t) * 0.5 * ctx.lit) })
  }
  const out = []
  for (let s = every * rng.range(0.3, 1); s < 0.97; s += every * rng.range(0.7, 1.3)) {
    const i = Math.round(s * n), f = fs[i], side = (out.length % 2 ? 1 : -1), a = rng.range(0, TAU), d = norm(add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))), p = mad(f.o, d, r)
    out.push({ p, d, t: s, b: mix(b0, b1, s), y: f.y })
    // The petiole is a stem, so the blade rides its end and a beat never stretches it out of the blade. Given a list, the leaf
    // waits there to be drawn later, so flowers can be hung first and the leaves they would pass through left out.
    if (leaf && rng.chance(0.8)) {
      const L = leaf * (1.1 - s * 0.4) * rng.range(0.8, 1.15), st = mad(p, norm(add(d, [0, 0.3, 0])), L * 0.25), bf = bladeFrame(st, norm(add(d, [0, -0.25 + side * 0.05, 0]))), b = mix(b0, b1, s), ph = phase + s
      const draw = () => { m.at().bind(b, ph); cord(m, [p, st], () => r * 0.4, { sides: 4, cap: 'round', paint: k => m.flex(L * 0.12, k * 0.35, ph).ink(pal.stemAt(0.5)).glow() }); blade(ctx, m, bf, L, lo, { phase: ph, amp: 0.12, along: [0.35, 1] }); m.at() }
      leaves ? leaves.push({ c: cloud([p, ...bladePoints(bf, L, lo)]), draw }) : draw()
    }
  }
  m.at(); void len; return out
}

/** A dead snag for a vine to climb: grey, cracked, broken off at the top. Returns { pts, r }. */
export function snag(ctx, m, h, r) {
  const { pal, rng } = ctx, seed = rng.range(0, 40), lean = [rng.range(-1, 1) * h * 0.06, 0, rng.range(-1, 1) * h * 0.06], pts = curve([[0, 0, 0], [lean[0] * 0.2, h * 0.4, lean[2] * 0.2], [lean[0], h, lean[2]]], ctx.k(20, 8))
  const grey = p => { const k = fbm(p[0] / r * 0.8 + seed, p[1] / r * 0.3, p[2] / r * 0.8, 3), crack = smooth(0.45, 0.6, Math.abs(Math.sin(Math.atan2(p[2] - lean[2] * p[1] / h, p[0] - lean[0] * p[1] / h) * 7 + k * 4))); return scale(mixc(mixc(pal.stemAt(0.1), [0.24, 0.22, 0.2], 0.65), [0.45, 0.42, 0.38], 0.25 + k * 0.5), 1 - crack * 0.45) }
  m.at(); const at = pathAt(pts)
  tube(m, pts, { keepRoot: true, sides: ctx.sides(14), cap: 'none', radius: t => r * (1.2 - 0.35 * t) * (1 + 0.5 * smooth(0.08, 0, t)), section: (a, t) => 1 + 0.12 * Math.sin(a * 7 + t * 3) * smooth(0, 0.2, t), paint: (t, a, p) => m.root(at(t), [0, 1, 0], false).bind(0, 0).flex(0).skin(0.05, 0.15).glow().ink(grey(p), ctx.ground(p) * (0.6 + 0.4 * (0.5 + 0.5 * Math.sin(a)))) })
  // Jagged broken top round a splintered heartwood floor, so the hollow is closed when seen from above.
  const top = pts[pts.length - 1], rt = r * 0.85 * 1.02, dy = -r * 0.15
  surface(m, ctx.sides(14), 4, (u, v) => { const a = u * TAU, k = rt * (1 - v) * (1 + 0.12 * Math.sin(a * 7 + 3) * smooth(0, 0.2, 1 - v)); return add(top, [Math.cos(a) * k, dy * (1 - v * v) - r * 0.12 * fbm(Math.cos(a) * 2 + seed, Math.sin(a) * 2, v * 3, 2) * v, Math.sin(a) * k]) }, { loop: true, paint: (u, v, p) => m.root(top, [0, 1, 0], false).bind(0, 0).flex(0).skin(0.05, 0.1).glow().ink(scale(grey(p), 0.55 + 0.2 * v), 0.45) })
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, q = add(top, [Math.cos(a) * r * 0.8, 0, Math.sin(a) * r * 0.8]); turned(m, q, norm([Math.cos(a) * 0.2, 1, Math.sin(a) * 0.2]), r * 0.32, [[1, 0], [0.7, 0.8], [0, 1.6 + Math.sin(i * 2.7 + seed) * 0.9]], { sides: 4, paint: () => m.bind(0, 0).flex(0).skin(0.05, 0.15).ink(grey(q)).glow() }) }
  return { pts, r: r * 0.85 }
}
