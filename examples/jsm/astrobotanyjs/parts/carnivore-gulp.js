// Gulpbladders: feathery stolons in the current, hung with clear bladders. Each bladder has a trapdoor mouth ringed with branched
// trigger antennae and a lit core; they gulp on a heartbeat (beat) and fire on a touch, flashing as they do.
import { add, clamp, cross, curve, dist, frame, GOLDEN, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { stalk } from './carnivore.js'

const UP = [0, 1, 0]

/** One bladder on frame f (axis along +y, its stalk behind the origin), scale b. o: { squash, antennae, forks, door }. */
export function bladder(ctx, m, f, b, o, ph) {
  const { pal, rng } = ctx, lit = ctx.lit, L = 1.7, r = v => Math.sin(Math.PI * Math.min(1, v * 0.94 + 0.03)) ** 0.75 * (0.62 + 0.25 * v) * (1 - 0.18 * smooth(0.85, 1, v))
  // Pivot at the foot of its stalk, so when it draws in at a touch it pulls towards the stem, not off it.
  m.at({ ...f, o: mad(f.o, f.y, 0.75 * b) }, b).root([0, -0.75, 0], UP, true).flex(0)
  // The stalk it hangs from, running on inside to a lit core with motes round it, seen through the skin.
  tube(m, [[0, -0.75, 0], [0.04, -0.4, 0], [0, 0.15, 0], [0, L * 0.38, 0]], { sides: ctx.sides(6), radius: t => t > 0 ? 0.11 * (1.3 - t * 0.7) : 0, paint: t => m.flex(0).skin(0.6, 0.6).ink(pal.stemAt(0.5 + 0.4 * t)).glow(pal.glow, 0.2 * lit) })
  turned(m, [0, L * 0.38, 0], UP, 0.2, PROFILES.ball, { sides: ctx.sides(10), paint: v => m.flex(0).skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, (0.7 + 0.3 * v) * lit) })
  for (let i = 0; i < 4; i++) { const a = i * 2.4 + ph * 9, d = norm([Math.cos(a), (i - 1.5) * 0.5, Math.sin(a)]); turned(m, add([0, L * 0.38 + 0.2, 0], mul(d, 0.17)), d, 0.05, PROFILES.ball, { sides: 5, paint: () => m.flex(0).ink(pal.nubAt(0.8)).glow(pal.glow, 0.8 * lit) }) }
  // The skin: clear, veined along its length, a dark rim round the door at the far end.
  surface(m, ctx.k(30, 12), ctx.k(18, 8), (u, v) => { const a = u * TAU, rr = r(v) * (1 + 0.03 * Math.abs(Math.cos(a * 4))); return [Math.cos(a) * rr, v * L, Math.sin(a) * rr * o.squash] }, {
    glass: true, loop: true, paint: (u, v) => { const vein = Math.abs(Math.cos(u * TAU * 4)) ** 24, rim = smooth(0.86, 0.95, v); m.flex(0).skin(0.92 - vein * 0.4 - rim * 0.5, 1, 0.35).ink(pal.discAt(0.35 + 0.5 * v).map((c, i) => mix(c, pal.throat[i], rim * 0.7))).glow(rim > 0.5 ? pal.glow2 : pal.glow, clamp(vein * 0.4 + rim * 0.7) * lit) },
  })
  // The door: a lid set in the mouth, and short trigger hairs round it.
  const e = r(0.96) * 0.99, top = L * 0.96
  surface(m, ctx.k(18, 8), 4, (u, v) => { const a = u * TAU, q = e * (1 - v); return [Math.cos(a) * q, top + o.door * 0.12 * v * v, Math.sin(a) * q * o.squash] }, { loop: true, thin: true, paint: (u, v) => m.flex(0).skin(0.6, 0.8).ink(pal.throat.map(c => c * 0.8)).glow(pal.glow2, smooth(0.5, 1, v) * 0.6 * lit) })
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.3, d = norm([Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6 * o.squash]); turned(m, [Math.cos(a) * e, top, Math.sin(a) * e * o.squash], d, 0.025, [[0, -0.5], [0.4, 0], [0.25, 5], [0, 9]], { sides: 3, paint: t => m.flex(0.1, t, ph + i / 7).ink(pal.threadAt(t)).glow(pal.glow2, t * 0.7 * lit) }) }
  // Antennae: branched filaments sweeping forwards from beside the door, their tips lit.
  for (let i = 0; i < o.antennae; i++) {
    const a = (i / o.antennae - 0.5) * 2.2 + Math.PI * 0.5 * (i % 2 ? 1 : -1), side = [Math.cos(a), 0, Math.sin(a)], base = [side[0] * r(0.86) * 0.97, 0.86 * L, side[2] * r(0.86) * 0.97 * o.squash], d = norm(add(UP, mul(side, 0.9))), l = o.reach * rng.range(0.8, 1.2)
    const grow = (p, d, l, w, t0, level) => { const N = 6, pts = []; let q = p, k = d; for (let j = 0; j <= N; j++) { pts.push(q); q = mad(q, k, l / N); k = norm(add(k, mul(side, 0.06))) } const t1 = Math.min(1, t0 + 0.5); tube(m, pts, { sides: 4, cap: 'round', radius: t => t > 0 ? w * (1 - t * 0.6) : 0, paint: t => m.flex(0.35, mix(t0, t1, t), ph + i * 0.1).skin(0.7, 0.6).ink(pal.threadAt(mix(t0, t1, t))).glow(pal.glow, mix(t0, t1, t) * 0.4 * lit) }); if (level < o.forks) for (const s of [-1, 1]) grow(pts[N], norm(add(k, mul(cross(k, side), s * 0.7))), l * 0.6, w * 0.7, t1, level + 1); else { m.flex(0.35, t1, ph + i * 0.1); turned(m, pts[N], k, w * 1.8, PROFILES.ball, { sides: 5, paint: () => m.skin(0.8, 1).ink(pal.tip).glow(pal.glow2, 0.9 * lit) }) } }
    grow(base, d, l * 0.5, 0.035, 0, 0)
  }
  m.at()
}

/** A plume of fine filaments from p along d: the feathery leaves the bladders grow among. */
function plume(ctx, m, p, d, L, w, ph) {
  const { pal, rng } = ctx, lit = ctx.lit, x = perp(d), z = cross(d, x)
  m.at().root(p, d); m.held = true
  const go = (q, k, l, r, t0, level) => { const N = 5, pts = []; let s = q, e = k; for (let j = 0; j <= N; j++) { pts.push(s); s = mad(s, e, l / N); e = norm(add(e, mul(ctx.drift, 0.06))) } const t1 = Math.min(1, t0 + 0.45); tube(m, pts, { sides: 3, cap: 'point', radius: t => t > 0 ? r * (1 - t * 0.5) : 0, paint: t => m.flex(L * 0.4, mix(t0, t1, t), ph).skin(0.7, 0.5).ink(pal.leafAt(0.3 + 0.6 * mix(t0, t1, t))).glow(pal.glow, mix(t0, t1, t) ** 3 * 0.4 * lit) }); if (level < 2) for (let i = 0; i < 2; i++) { const a = rng.range(0, TAU); go(pts[N], norm(add(e, add(mul(x, Math.cos(a) * 0.8), mul(z, Math.sin(a) * 0.8)))), l * 0.7, r * 0.7, t1, level + 1) } }
  go(p, d, L * 0.42, w, 0, 0)
  m.held = false
}

export function gulpbladder(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ bush: 3, raft: 2, chain: 2, cluster: 2 })), a0 = rng.range(0, TAU)
  const o = ctx.once('bladder', r => ({ squash: r.range(0.6, 0.9), antennae: r.int(2, 4), forks: r.int(1, 2), reach: r.range(1.2, 2.2), door: r.range(-0.5, 1), size: r.range(0.035, 0.055) }))
  const taken = [], room = (c, r, near) => taken.every(q => near?.(q) || dist(q.c, c) > q.r + r), w0 = H * g.girth
  const stems = []
  /** A stem along pts that sways from flex0 up to flex1, with its frames kept for what grows on it. */
  const stem = (pts, r0, flex0, flex1, ph) => { const fs = stalk(ctx, m, pts, { r: t => r0 * (1 - 0.55 * t) * (1 + 0.4 * Math.exp(-t * 14)), flex: t => mix(flex0, flex1, t), phase: ph, sides: 8, color: t => pal.stemAt(0.15 + 0.8 * t), glow: (t, a) => [pal.glow, Math.max(0, Math.cos(a)) ** 14 * 0.4], skin: [0.55, 0.5] }); const id = stems.length; stems.push({ fs, r0, flex0, flex1, ph, id }); fs.forEach(f => taken.push({ c: f.o, r: r0, id })); return fs }
  // Branching stems: each forks a few times, leaning into the current.
  const branch = (p, d, L, r, level, flex0, ph, goal) => {
    const pts = curve([p, add(mad(p, d, L * 0.5), mul(ctx.drift, L * 0.12)), add(mad(p, d, L), mul(ctx.drift, L * 0.25))], ctx.k(12, 6)), flex1 = Math.min(1, flex0 + L / H * 0.9), fs = stem(pts, r, flex0, flex1, ph), e = pts[pts.length - 1], de = norm(sub(e, pts[pts.length - 2]))
    if (level < 2) for (let i = 0, k = rng.int(2, 3); i < k; i++) { const a = rng.range(0, TAU), nd = norm(add(de, mul([Math.cos(a), 0.2, Math.sin(a)], 0.7))), t = rng.range(0.55, 0.95), f = fs[Math.round(t * (fs.length - 1))]; branch(f.o, steer2(nd, goal), L * rng.range(0.5, 0.7), r * 0.66, level + 1, mix(flex0, flex1, t), ph + i * 0.07, goal) }
  }
  const steer2 = (d, goal) => norm(add(d, mul(goal, 0.5)))
  if (plan === 'bush') for (let i = 0, n = Math.round(g.arms); i < n; i++) { const a = a0 + i / n * TAU, d = norm([Math.cos(a) * 0.35 * g.spread, 1, Math.sin(a) * 0.35 * g.spread]); branch([Math.cos(a) * w0, 0, Math.sin(a) * w0], d, H * rng.range(0.45, 0.6), w0, 0, 0, i / n, UP) }
  else if (plan === 'chain') for (let i = 0, n = Math.max(2, Math.round(g.arms * 0.6)); i < n; i++) { const a = a0 + i * 2.4, s = [Math.cos(a), 0, Math.sin(a)], L = H * rng.range(1.1, 1.5), pts = curve([mul(s, w0), add(mul(s, H * 0.1), [0, H * 0.4, 0]), add(add(mul(s, H * 0.2), mul(ctx.drift, L * 0.35)), [0, H * 0.8, 0]), add(add(mul(s, H * 0.3), mul(ctx.drift, L * 0.75)), [0, H * 0.95, 0])], ctx.k(36, 14)); stem(pts, w0 * 0.8, 0, 1, i / n) }
  else if (plan === 'raft') {
    // Anchors up from the floor to a mat of runners spread just under the surface; bladders hang beneath it.
    const top = H * 0.85, k = rng.int(3, 5), R = H * mix(0.5, 0.9, g.spread)
    for (let i = 0; i < k; i++) {
      const a = a0 + i / k * TAU, s = [Math.cos(a), 0, Math.sin(a)], hub = add(mul(s, R * 0.4), [0, top, 0])
      stem(curve([mul(s, R * 0.05), add(mul(s, R * 0.05), [0, top * 0.45, 0]), add(mul(s, R * 0.2), [0, top * 0.85, 0]), hub], ctx.k(18, 8)), w0 * 0.8, 0, 0.5, i / k)
      for (let j = 0; j < 3; j++) { const b = a + (j - 1) * 0.9, s2 = [Math.cos(b), 0, Math.sin(b)], L = R * rng.range(0.5, 0.8); stem(curve([hub, add(hub, add(mul(s2, L * 0.4), [0, H * 0.06, 0])), add(hub, add(mul(s2, L * 0.75), [0, H * 0.04, 0])), add(hub, add(mul(s2, L), [0, -H * 0.05, 0]))], ctx.k(16, 8)), w0 * 0.5, 0.5, 0.85, i / k + j * 0.05) }
    }
  } else { // cluster: a stout stalk opening into a crown of short pedicels, a grape-bunch of big bladders
    const pts = curve([[0, 0, 0], [0, H * 0.2, 0], add([0, H * 0.42, 0], mul(ctx.drift, H * 0.08))], ctx.k(12, 6)), fs = stem(pts, w0 * 1.4, 0, 0.4, 0), k = rng.int(5, 8)
    for (let i = 0; i < k; i++) { const t = mix(0.55, 1, i / k), f = fs[Math.round(t * (fs.length - 1))], a = a0 + i * GOLDEN, d = norm([Math.cos(a), 0.6, Math.sin(a)]); stem(curve([f.o, mad(f.o, d, H * 0.12), add(mad(f.o, d, H * 0.22), [0, H * 0.04, 0])], ctx.k(8, 5)), w0 * 0.6, mix(0, 0.4, t), 0.6, i / k) }
  }

  // Bladders: on short stalks along the stems (hanging under a raft, crowded on a cluster), never touching.
  const b0 = H * o.size * g.tipSize * (plan === 'cluster' ? 2.4 : 1), want = ctx.count(plan === 'cluster' ? Math.round(g.arms * 2.5) : Math.round(g.arms * 9))
  let n = 0
  for (let tries = 0; n < want && tries < want * 12; tries++) {
    const s = rng.pick(stems), t = plan === 'cluster' ? rng.range(0.55, 1) : rng.range(0.2, 0.98), f = s.fs[Math.round(t * (s.fs.length - 1))], a = rng.range(0, TAU), side = norm(add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))))
    const b = b0 * rng.range(0.65, 1.25) * (plan === 'cluster' ? mix(0.6, 1, t) : 1), d = plan === 'raft' ? norm(add(side, [0, -1.4, 0])) : norm(add(side, mul(f.y, 0.3))), at = mad(f.o, side, s.r0 * 0.4), c = mad(at, d, b * 1.5), rad = b * (1.05 + o.reach * 0.6)
    const body = [1.1, 1.8, 2.4].map(k => mad(at, d, b * k)), tip = mad(at, d, b * (2.5 + o.reach * 0.35))
    // Clear of everything, its antennae too; of its own stem only the body need keep clear, beyond where it is attached.
    if (c[1] < b * 1.2 || !taken.every(q => q.id === s.id && dist(q.c, at) < b * 1.2 || (q.id === s.id ? body.every(p => dist(q.c, p) > q.r + b * 0.8) : dist(q.c, c) > q.r + rad) && dist(q.c, tip) > q.r + b * o.reach * 0.6)) continue
    taken.push({ c, r: rad }); n++
    m.bind(mix(s.flex0, s.flex1, t), s.ph); bladder(ctx, m, frame(mad(at, d, -b * 0.15), d), b, o, s.ph + t)
  }
  // Plumes of filament along the stems, in the room the bladders left.
  for (const s of stems) for (let i = 0, n = Math.round(ctx.count(12) * s.fs.length_ / H) + 1; i < n; i++) {
    const t = rng.range(0.15, 0.95), f = s.fs[Math.round(t * (s.fs.length - 1))], a = rng.range(0, TAU), side = norm(add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))), L = H * 0.12 * rng.range(0.7, 1.2), at = mad(f.o, side, s.r0 * 0.5), d = norm(add(side, mul(f.y, 0.6))), c = mad(at, d, L * 0.45)
    if (!room(c, L * 0.5, q => q.id === s.id && dist(q.c, at) < L)) continue
    taken.push({ c, r: L * 0.5 }); m.bind(mix(s.flex0, s.flex1, t), s.ph); plume(ctx, m, at, d, L, s.r0 * 0.25, s.ph + t * 0.3)
  }
}
