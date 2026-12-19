// What spreads over the ground. Each takes (ctx, mesh, skeleton). Roots carry the plant's light outwards: along runs 0 at the foot to 1 at the far end.
import { add, clamp, cross, GOLDEN, mad, mix, mul, norm, smooth, TAU } from '../core/math.js'
import { noise } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'

/** Walk a forking network over the floor. draw(points, r0, r1, from, to, phase, level) per stretch, knot(point, radius, along, phase) at forks. */
function network(ctx, sk, { thick, levels, forks, wander, hug }, draw, knot) {
  const rng = ctx.rng, foot = sk.limbs[0].nodes[0], n = Math.round(ctx.g.rootCount ?? 6), L = ctx.height * 0.62 * (ctx.g.rootReach ?? 1), seed = rng.range(0, 99), a0 = rng.next()
  const go = (p, a, len, r, along, level, phase) => {
    const N = ctx.k(9, 4), pts = [p], step = len / N, r1 = r * 0.62, end = along + len / (L * 1.75)
    for (let i = 1; i <= N; i++) { a += noise(p[0] / L * 5 + seed, p[2] / L * 5, level * 3.1) * wander + rng.range(-0.1, 0.1); const t = i / N, hump = level === 0 ? (1 - t) ** 2 * r * hug : 0; p = [p[0] + Math.cos(a) * step, hump + mix(r, r1, t) * 0.35 + Math.max(0, noise(p[0] / L * 9, seed, p[2] / L * 9)) * r * 0.8, p[2] + Math.sin(a) * step]; pts.push(p) }
    const last = level >= levels
    draw(pts, r, last ? r * 0.12 : r1, along, Math.min(1, end), phase, last)
    if (last) return knot?.(p, r, Math.min(1, end), phase, true)
    knot?.(p, r1, end, phase, false)
    const k = rng.int(...forks); for (let i = 0; i < k; i++) go(p, a + ((k > 1 ? i / (k - 1) : 0.5) - 0.5) * rng.range(0.9, 1.5), len * rng.range(0.62, 0.95), r1, end, level + 1, phase + i * 0.07)
  }
  for (let i = 0; i < n; i++) { const a = (i + a0 + rng.range(-0.25, 0.25)) / n * TAU, s = foot.r * 0.7; go([foot.p[0] + Math.cos(a) * s, thick * ctx.height * hug * 0.8, foot.p[2] + Math.sin(a) * s], a, L * 0.36 * rng.range(0.75, 1.2), ctx.height * thick * rng.range(0.8, 1.2), 0, 0, i / n) }
}
export const ROOTS = {
  none() {},
  /** A thin lit net, like nerves on the soil, with a bud at every fork. */
  web(ctx, m, sk) {
    const pal = ctx.pal, foot = sk.limbs[0].nodes[0].p, from = m.n, f0 = [foot[0], 0, foot[2]]
    m.at().root(f0, [0, 1, 0], false); m.held = true
    network(ctx, sk, { thick: 0.0075, levels: 3, forks: [1, 3], wander: 0.5, hug: 2 }, (pts, r0, r1, a, b, ph) => tube(m, pts, { sides: ctx.sides(6), radius: t => mix(r0, r1, t), cap: 'point', paint: t => { const s = mix(a, b, t); m.bind(0, 0).flex(0, s, ph).skin(0.5, 0.6).ink(pal.stemAt(0.15 + s * 0.8), 0.8).glow(pal.glow, (0.75 - 0.3 * s) * ctx.lit) } }),
      (p, r, s, ph, end) => { const k = r * (end ? 2.6 : 2.2); turned(m, [p[0], Math.max(0, p[1] - k * 0.8), p[2]], [0, 1, 0], k, PROFILES.ball, { sides: ctx.sides(8), paint: v => m.bind(0, 0).flex(0, s, ph).skin(0.6, 0.7).ink(pal.nubAt(0.4 + v * 0.6), 0.6 + 0.4 * v).glow(pal.glow2, (end ? 0.95 : 0.6) * ctx.lit) }) })
    m.held = false; m.at()
    m.markRoot(from, f0, false)
  },
  /** Heavy arms that sprawl, knuckled, half out of the ground. */
  sprawl(ctx, m, sk) {
    const pal = ctx.pal, foot = sk.limbs[0].nodes[0].p, from = m.n, f0 = [foot[0], 0, foot[2]], girth = clamp((sk.limbs[0].nodes[0].r / ctx.height) * 0.42, 0.012, 0.05)
    m.at().root(f0, [0, 1, 0], false); m.held = true
    network(ctx, sk, { thick: girth, levels: 1, forks: [1, 2], wander: 0.7, hug: 1.6 }, (pts, r0, r1, a, b, ph, last) => tube(m, pts, { sides: ctx.sides(10), radius: t => mix(r0, r1, t ** 0.8) * (1 + 0.12 * Math.sin(t * 19 + ph * 30)), cap: last ? 'point' : 'round', paint: t => { const s = mix(a, b, t); m.bind(0, 0).flex(0, s, ph).skin(0.25, 0.6).ink(ctx.mark(pal.stemAt(0.1 + s * 0.9), pts[Math.round(t * (pts.length - 1))], s), 0.75).glow(pal.glow, smooth(0.5, 1, s) * 0.5 * ctx.lit) } }))
    m.held = false; m.at()
    m.markRoot(from, f0, false)
  },
  /** Props: legs that leave the trunk above the ground and plant themselves round it, as a mangrove stands in its mud. */
  stilts(ctx, m, sk) {
    const { rng, pal, height: H } = ctx, trunk = sk.limbs[0], n = Math.round((ctx.g.rootCount ?? 6) * 1.4), L = H * 0.3 * (ctx.g.rootReach ?? 1)
    for (let i = 0; i < n; i++) {
      const q = trunk.nodes[Math.min(trunk.nodes.length - 1, Math.round(trunk.nodes.length * rng.range(0.12, 0.42)))], a = i * GOLDEN, l = L * rng.range(0.6, 1.1), w = Math.max(q.r * 0.24, H * 0.006), N = ctx.k(16, 8), from = m.n
      const pts = Array.from({ length: N + 1 }, (_, j) => { const t = j / N; return [q.p[0] + Math.cos(a) * l * t ** 0.75, q.p[1] * (1 - t ** 1.9), q.p[2] + Math.sin(a) * l * t ** 0.75] })
      m.at().root(q.p, [0, 1, 0], false); m.held = true
      tube(m, pts, { sides: ctx.sides(9), radius: t => w * (1.15 - 0.35 * t + 0.5 * smooth(0.9, 1, t)), paint: t => m.bind(q.flex * (1 - t) ** 2, q.phase).flex(0, t, i / n).skin(0.25, 0.5).ink(ctx.mark(pal.stemAt(0.35 - t * 0.2), pts[Math.round(t * N)], 0.2), 0.7).glow(pal.glow, 0.2 * ctx.lit) })
      m.held = false; m.at()
      m.markRoot(from, q.p, true)
    }
  },
  /** Standing fins: tall thin walls that snake away from the trunk. */
  buttress(ctx, m, sk) {
    const { rng, pal, height: H } = ctx, foot = sk.limbs[0].nodes[0], from = m.n, f0 = [foot.p[0], 0, foot.p[2]], n = Math.max(4, Math.round((ctx.g.rootCount ?? 6) * 0.9)), L = H * 0.3 * (ctx.g.rootReach ?? 1)
    m.at().root(f0, [0, 1, 0], false); m.held = true
    for (let i = 0; i < n; i++) {
      const a0 = i / n * TAU + rng.range(-0.2, 0.2), l = L * rng.range(0.7, 1.2), hi = H * rng.range(0.14, 0.26), bendy = rng.range(-1.1, 1.1), s = rng.range(0, 9), spine = t => { const a = a0 + bendy * t * t + Math.sin(t * 6 + s) * 0.14; return [foot.p[0] + Math.cos(a) * (foot.r * 0.4 + l * t), foot.p[2] + Math.sin(a) * (foot.r * 0.4 + l * t), a] }
      surface(m, ctx.k(26, 10), ctx.k(22, 9), (u, v) => { const [x, z, a] = spine(v), t = u * TAU, h = hi * (1 - v) ** 1.7 + H * 0.006, w = foot.r * 0.16 * (1 - v * 0.7), up = Math.sin(t) * 0.5 + 0.5, k = Math.cos(t) * w * (1.6 - up * 1.2); return [x - Math.sin(a) * k, up * h, z + Math.cos(a) * k] }, { loop: true, paint: (u, v, p) => m.bind(0, 0).flex(0, v, i / n).skin(0.2, 0.4).ink(ctx.mark(pal.stemAt(0.08 + v * 0.35 + 0.15 * (Math.sin(u * TAU) * 0.5 + 0.5)), p, 0.1), 0.55 + 0.45 * smooth(0, hi * 0.5, p[1])).glow(pal.glow, smooth(0.8, 1, Math.sin(u * TAU)) * 0.4 * ctx.lit) })
    }
    m.held = false; m.at()
    m.markRoot(from, f0, false)
  },
  /** Cables that leave the ground in loops and dive back, feelers at their ends. */
  loops(ctx, m, sk) {
    const pal = ctx.pal, rng = ctx.rng, foot = sk.limbs[0].nodes[0], from = m.n, f0 = [foot.p[0], 0, foot.p[2]], n = Math.round(ctx.g.rootCount ?? 6), L = ctx.height * 0.5 * (ctx.g.rootReach ?? 1)
    m.at().root(f0, [0, 1, 0], false); m.held = true
    for (let i = 0; i < n; i++) { const a = i * GOLDEN + rng.range(-0.3, 0.3), l = L * rng.range(0.6, 1.2), w = ctx.height * 0.011 * rng.range(0.7, 1.3), hops = rng.int(1, 3), tw = rng.range(-0.7, 0.7), N = ctx.k(30, 12), pts = Array.from({ length: N + 1 }, (_, j) => { const t = j / N, b = a + tw * t; return [foot.p[0] + Math.cos(b) * (foot.r * 0.6 + l * t), Math.abs(Math.sin(t * Math.PI * hops)) * l * 0.28 * (1 - t * 0.6) + w * 0.3, foot.p[2] + Math.sin(b) * (foot.r * 0.6 + l * t)] }); tube(m, pts, { sides: ctx.sides(8), radius: t => w * (1.3 - t), cap: 'point', paint: t => m.bind(0, 0).flex(0, t, i / n).skin(0.4, 0.65).ink(pal.stemAt(0.2 + t * 0.8), 0.6 + 0.4 * clamp(pts[Math.round(t * N)][1] / w)).glow(pal.glow, 0.5 * ctx.lit) }) }
    m.held = false; m.at()
    m.markRoot(from, f0, false)
  },
}

/**
 * The half nobody sees: a taproot, laterals by the golden angle, finer ones off those, hairs and lit nodules. Grows below y = 0,
 * so it costs nothing until the gene "deep" asks for it. For cutaways, cliffs, floating islands and uprooted plants.
 */
export function deepRoots(ctx, m, sk, at = null) {
  const { rng, pal, g, height: H } = ctx, foot = sk.limbs[0].nodes[0], D = H * 0.55 * g.deep, r0 = Math.min(foot.r * 0.55, H * 0.05), o = at ?? [foot.p[0], 0.02 * H, foot.p[2]], f0 = [o[0], 0, o[2]], kind = ctx.once('deep', r => r.pick(['tap', 'spread', 'bulb'])), from = m.n
  m.at().root(f0, [0, 1, 0], false); m.held = true
  const grow = (p, d, L, r, level, s0, ph) => {
    const N = ctx.k(level ? 9 : 26, 4), pts = [], path = []; let q = p, e = d
    for (let i = 0; i <= N; i++) { pts.push(q); path.push({ p: q, d: e }); q = mad(q, e, L / N); e = norm(add(add(e, mul(rng.dir(), 0.32)), [0, level ? -0.07 : -0.22, 0])) }
    const s1 = Math.min(1, s0 + (level ? 0.28 : 0.5)), bulb = level === 0 && kind === 'bulb'
    tube(m, pts, { sides: ctx.sides(level ? 6 : 12), cap: 'point', radius: t => r * (1 - t) ** 0.8 * (bulb ? 1 + 2.2 * Math.exp(-((t - 0.16) ** 2) * 60) : 1) * (1 + 0.08 * Math.sin(t * 40 + ph * 9)) + r * 0.04, paint: t => { const s = mix(s0, s1, t); m.bind(0, 0).flex(0, s, ph).skin(0.4, 0.45).ink(pal.threadAt(clamp(0.1 + s * 0.8)).map((x, i) => mix(pal.base[i], x, 0.35 + s * 0.65)), 0.75).glow(pal.glow, (0.25 + 0.55 * s) * ctx.lit) } })
    if (level < 2) {
      const n = ctx.count([kind === 'spread' ? 16 : 11, 4][level])
      for (let i = 0; i < n; i++) { const t = mix(level ? 0.25 : 0.06, 0.92, (i + rng.next()) / n), k = path[Math.min(N, Math.round(t * N))], a = i * GOLDEN + ph * 9; grow(k.p, norm([Math.cos(a), level ? -0.5 : kind === 'spread' ? -0.15 : -0.45, Math.sin(a)]), L * (level ? 0.42 : kind === 'spread' ? 0.85 : 0.6) * (1.1 - t * 0.6) * rng.range(0.6, 1.2), Math.max(H * 0.0016, r * (1 - t) * (level ? 0.5 : 0.42)), level + 1, mix(s0, s1, t), ph + i * 0.11) }
    } else if (rng.chance(0.55)) { const k = path[N]; turned(m, k.p, k.d, Math.max(r * 1.8, H * 0.0035) * rng.range(0.8, 1.6), PROFILES.ball, { sides: ctx.sides(7), paint: v => m.bind(0, 0).flex(0, s1, ph).skin(0.7, 0.7).ink(pal.nubAt(0.5 + v * 0.5)).glow(pal.glow2, 0.9 * ctx.lit) }) }
  }
  grow(o, [0, -1, 0], D * (kind === 'spread' ? 0.55 : 1), r0, 0, 0, rng.next())
  m.held = false; m.at()
  m.markRoot(from, f0, false)
}
