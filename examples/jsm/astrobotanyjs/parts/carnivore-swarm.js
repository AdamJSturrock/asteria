// Swarmmouths: a cushion carpeted with small lipped mouths on short necks, lit inside. Each mouth takes its beat from the spot of mat
// it stands on, and the mat's rhythm runs outwards from the middle, so they open and close in waves; a step sends a wave of shutting.
import { add, clamp, cross, dist, frame, GOLDEN, mad, mix, mul, norm, smooth, sub, TAU } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { surface, turned } from '../core/shapes.js'
import { implicit, PointGrid } from '../core/implicit.js'
import { blob } from './swell.js'
import { FANG, glands } from './carnivore.js'

const UP = [0, 1, 0]

/** One mouth on frame f (its neck along +y), radius s. Its own neck is `neck` radii long. o: { lips, flare, pucker, teeth }. */
export function mouth(ctx, m, f, s, o, neck, open = 1, root = 0) {
  const { pal } = ctx, lit = ctx.lit, k = o.lips, lip = 1 + neck + root, flare = mix(0.5, o.flare, open)
  // Profile in mouth radii: a root `root` radii long, a neck pinched to a waist where it leaves the mat (so it can squeeze without leaving it), a swollen bulb, lips rolled out (flare) and a throat down to the axis.
  const P = [[0, -0.45], [0.08, -0.35], [0.09, root + 0.05], [0.26, root + neck * 0.5 + 0.2], [0.42, root + neck + 0.15], [0.7, lip + 0.15], [0.86, lip + 0.5], [1.05 * flare + 0.1, lip + 0.78], [1.12 * flare + 0.1, lip + 0.9], [0.86 * flare, lip + 0.92], [0.55, lip + 0.62], [0.3, lip + 0.38], [0, lip + 0.28]]
  const n = P.length - 1, at = (j, a) => { const w = smooth(4, 8, j) * (1 - smooth(9, 12, j) * 0.6), lobe = 1 + o.pucker * w * (Math.cos(a * k) * 0.5 - 0.15), dip = -w * 0.18 * (1 - Math.cos(a * k)) * smooth(6, 8, j) * (1 - smooth(9, 11, j)), i = Math.min(n - 1, Math.floor(j)), t = j - i, r = mix(P[i][0], P[i + 1][0], t), y = mix(P[i][1], P[i + 1][1], t); return [Math.cos(a) * r * lobe, y + dip, Math.sin(a) * r * lobe] }
  m.at(f, s)
  surface(m, ctx.k(k * 7, 12), n, (u, v) => at(Math.round(v * n), u * TAU), {
    loop: true, paint: (u, v, p) => {
      const j = Math.round(v * n), inside = j > 8, deep = inside ? (j - 8) / (n - 8) : 0, w = m.world(p); m.flex(0)
      if (!inside) { const rib = Math.abs(Math.cos(u * TAU * (o.lips * 4) / 2)) ** 4; m.skin(0.6, 0.55).ink(ctx.mark(pal.stemAt(clamp(0.25 + j * 0.07)).map((c, i) => mix(c, pal.rim[i], smooth(5, 8, j) * 0.7) * (0.75 + 0.25 * rib)), w, 0.6), 0.45 + 0.55 * j / 8).glow(pal.glow, j > 6 ? 0.35 * lit : rib * 0.12 * lit) }
      else m.skin(0.75, 0.9).ink(pal.throat.map((c, i) => mix(pal.discAt(0.7)[i], c, deep) * (0.7 + 0.3 * glands(p, 4, 7))), 0.35 + 0.4 * (1 - deep)).glow(deep > 0.5 ? pal.glow2 : pal.glow, (0.35 + 0.65 * deep) * lit)
    },
  })
  // A ring of tiny teeth inside the lips.
  for (let i = 0, q = ctx.count(o.teeth); i < q; i++) { const a = (i + 0.5) / q * TAU, rad = [Math.cos(a), 0, Math.sin(a)], b = at(9.4, a); turned(m, [b[0] * 1.03, b[1], b[2] * 1.03], norm(add(mul(rad, -0.8), [0, 0.45, 0])), 0.045, FANG, { sides: 3, paint: t => m.flex(0).skin(0.5, 0.9).ink(pal.nubAt(0.4 + 0.6 * t)).glow(pal.glow2, t * 0.5 * lit) }) }
  m.at()
}

export function swarmmouth(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ mound: 3, ring: 2, drift: 2, stalks: 2, terraces: 2 })), a0 = rng.range(0, TAU), seed = rng.range(0, 99)
  const o = ctx.once('mouth', r => ({ lips: r.int(3, 5), flare: r.range(0.85, 1.2), pucker: r.range(0.15, 0.4), teeth: r.int(8, 14), wave: r.range(0.35, 0.7) }))
  // The cushion as melted balls; where a ball sits and how big it is depends on the plan.
  const W = H * mix(1.1, 1.8, g.spread), balls = []
  if (plan === 'mound') { balls.push({ p: [0, 0, 0], r: W * 0.55, s: [1, 0.3, 1] }); for (let i = 0; i < 6; i++) { const a = a0 + i * 1.1, q = W * rng.range(0.25, 0.5); balls.push({ p: [Math.cos(a) * q, 0, Math.sin(a) * q], r: W * rng.range(0.22, 0.34), s: [1, 0.28, 1] }) } }
  else if (plan === 'ring') { const k = 14; for (let i = 0; i < k; i++) { const a = a0 + i / k * TAU, q = W * 0.62 * (1 + 0.1 * Math.sin(i * 1.7)); balls.push({ p: [Math.cos(a) * q, 0, Math.sin(a) * q], r: W * rng.range(0.15, 0.22), s: [1, 0.45, 1] }) } }
  else if (plan === 'drift') { const k = 12, dx = [Math.cos(a0), 0, Math.sin(a0)], dz = [-dx[2], 0, dx[0]]; for (let i = 0; i < k; i++) { const t = i / (k - 1) - 0.5, p = add(mul(dx, t * W * 2), mul(dz, Math.sin(t * 5 + seed) * W * 0.3)); balls.push({ p, r: W * rng.range(0.16, 0.24) * (1 - Math.abs(t) * 0.6), s: [1, 0.5, 1] }) } }
  else if (plan === 'stalks') { balls.push({ p: [0, 0, 0], r: W * 0.6, s: [1, 0.2, 1] }) }
  else { for (let i = 0; i < 5; i++) { const a = a0 + i * GOLDEN, q = W * 0.45 * Math.sqrt(i / 5), h = H * 0.1 * (4 - i) * 0.4; balls.push({ p: [Math.cos(a) * q, h, Math.sin(a) * q], r: W * rng.range(0.22, 0.32), s: [1, 0.32, 1] }) } }
  for (const b of balls) b.p = [b.p[0], b.p[1] + b.r * b.s[1] * 0.93, b.p[2]] // cushions sitting on the ground, closed all round
  const body = blob(balls, 0.6, (d, x, y, z) => d + W * 0.025 * fbm(x / W * 6 + seed, y / W * 6, z / W * 6, 3))
  // The beat runs outwards from the middle (or along a drift): this is the rhythm each mouth inherits from where it stands.
  const beat = p => plan === 'drift' ? (p[0] * Math.cos(a0) + p[2] * Math.sin(a0)) / W * o.wave * 2.5 : Math.hypot(p[0], p[2]) / W * o.wave * 2.5
  // The whole field everywhere (blob()'s own culling drops balls block by block, which can leave seams in a flat mat), cut flat
  // just under the ground so the cut never shows.
  const cell = W / (ctx.detail > 0.6 ? 40 : 22), cut = (x, y, z) => Math.max(body.f(x, y, z), -(y + H * 0.035)), pad = W * 0.3 // blending squashed balls swells them well past blob()'s box
  implicit(m.at(), { min: [body.min[0] - pad, -H * 0.05, body.min[2] - pad], max: body.max.map(v => v + pad), near: (x, y, z, Q) => body.f(x, y, z) > Q + W * 0.04 ? null : cut, cell, write(x, y, z, nx, ny) { const k = fbm(x / W * 8 + seed, y / W * 8, z / W * 8, 3); m.root([x, Math.min(y, 0) - W * 0.05, z], UP, false).bind(0.02, beat([x, y, z])).flex(0).skin(0.3, 0.25).ink(ctx.mark(pal.stemAt(clamp(0.02 + k * 0.4 + y / H * 0.25)), [x, y, z], 0.2), 0.4 + 0.5 * smooth(-0.3, 0.9, ny)).glow(pal.glow, smooth(0.15, 0.35, -k) * 0.25 * ctx.lit) } })

  // blob().pull takes four steps, too few for squashed balls (their distance is only a bound): walk down onto the skin properly.
  const onto = p => { const f = body.f, e = W * 0.002; let q = p, n = UP; for (let i = 0; i < 40; i++) { const d = f(...q); n = norm([f(q[0] + e, q[1], q[2]) - f(q[0] - e, q[1], q[2]), f(q[0], q[1] + e, q[2]) - f(q[0], q[1] - e, q[2]), f(q[0], q[1], q[2] + e) - f(q[0], q[1], q[2] - e)]); q = mad(q, n, -d); if (Math.abs(d) < W * 0.0015) return { p: q, n } } return null }
  // Mouths: dart-thrown over the top of the cushion, big in the middle, buds at the edges, never touching.
  const grid = new PointGrid(W * 0.1), want = ctx.count(Math.round(g.arms)), lo = body.min, hi = body.max
  let placed = 0
  for (let tries = 0; tries < want * 14 && placed < want; tries++) {
    const x = mix(lo[0], hi[0], rng.next()), z = mix(lo[2], hi[2], rng.next()), q = onto([x, hi[1] + W * 0.05, z]); if (!q || q.n[1] < 0.4 || q.p[1] < H * 0.04 || body.f(...mad(q.p, q.n, -cell * 2)) > -cell) continue // only where the mat is thick enough to hold it
    // Patches: clumps of big mouths, drifts of small ones, and bare clearings between.
    const patch = fbm(q.p[0] / W * 2.6 + seed, 0, q.p[2] / W * 2.6, 3); if (patch < -0.18) continue
    const centre = 1 - clamp(Math.hypot(q.p[0], q.p[2]) / (W * 0.8)), stalks = plan === 'stalks', s = H * (stalks ? 0.07 : 0.075) * mix(0.45, 1.5, clamp(centre * 0.5 + patch + 0.35)) * rng.range(0.8, 1.15) * g.tipSize, neck = stalks ? rng.range(3, 6) : rng.range(0.15, 1), reach = s * (stalks ? 1.8 : 1.7)
    if (grid.near(q.p[0], q.p[1], q.p[2], reach * 2.2).some(e => dist(e.p, q.p) < reach + e.data)) continue
    grid.add(q.p, reach); placed++
    const dir = norm(add(q.n, add(mul(UP, stalks ? 2.5 : 0.6), mul(rng.dir(), 0.15)))), open = rng.chance(0.15) ? rng.range(0, 0.3) : rng.range(0.7, 1)
    const deep = s * 0.08 + cell * 0.6 // the mat's mesh lies a little under its true skin: root below that
    m.at().bind(0.02, beat(q.p)); mouth(ctx, m, frame(mad(q.p, q.n, -deep), dir), s, o, neck, open, deep / s)
  }
}
