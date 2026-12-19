// Climbers: plants that need something to hold. Each one brings its own ruin, dead trunk or stone.
import { defineFamily } from './registry.js'
import { add, clamp, cross, dist, dot, frame, GOLDEN, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { fbm, noise } from '../core/noise.js'
import { implicit, limbField, smax, smin } from '../core/implicit.js'
import { PROFILES, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import { ORGANS } from '../parts/organs.js'
import { crown, crownOptions } from '../parts/crown.js'
import { leaf, leafShape } from '../parts/leaves.js'

/** Hosts: { f(x, y, z) distance, min, max, starts(rng) feet to climb from }. Worn stone and dead wood, plain on purpose. */
const HOSTS = {
  arch(H, r, o) { const W = H * 0.34, T = H * 0.085, rough = (x, y, z) => fbm(x / H * 5 + o, y / H * 5, z / H * 5, 4) * H * 0.035, f = (x, y, z) => { const top = H * 0.6; const q = y < top ? Math.abs(Math.abs(x) - W) : Math.abs(Math.hypot(x, y - top) - W), d = Math.max(q - T, Math.abs(z) - T * 1.15), gone = x > W * 0.2 && y > top + W * 0.55 * Math.sin(o) ** 2 + H * 0.02 ? H : -H; return smax(d + rough(x, y, z) - H * 0.006, gone * 0.02, H * 0.02) }; return { f, min: [-W - T * 1.5, 0, -T * 2], max: [W + T * 1.5, H * 0.6 + W + T * 1.5, T * 2], starts: q => [[-W - T, 0.02 * H, q.range(-1, 1) * T], [-W, 0.02 * H, T * 1.2], [W + T, 0.02 * H, 0], [W, 0.02 * H, -T * 1.2]] } },
  trunk(H, r, o) { const lean = r.range(-0.12, 0.12), R = H * 0.085, f = (x, y, z) => { const t = y / H, cx = lean * H * t * t + Math.sin(t * 5 + o) * H * 0.03, a = Math.atan2(z, x - cx), top = H * (0.9 + 0.07 * Math.sin(a * 3 + o) + 0.04 * Math.sin(a * 7)); return smax(Math.hypot(x - cx, z) - R * (1.15 - t * 0.5 + 0.9 * Math.exp(-t * 14)) * (1 + 0.1 * Math.sin(a * 7 + t * 4)), y - top, H * 0.015) + fbm(x / H * 9 + o, y / H * 4, z / H * 9, 3) * H * 0.02 }; return { f, min: [-H * 0.3, 0, -H * 0.25], max: [H * 0.3, H, H * 0.25], starts: q => Array.from({ length: 5 }, (_, i) => { const a = i * 1.26 + o; return [Math.cos(a) * R * 1.8, H * 0.02, Math.sin(a) * R * 1.8] }) } },
  stone(H, r, o) { const sx = r.range(0.6, 0.95), f = (x, y, z) => (Math.hypot(x / sx, (y - H * 0.34) / 1.05, z / 0.62) - H * 0.52) * 0.62 + fbm(x / H * 3 + o, y / H * 3, z / H * 3, 4) * H * 0.09; return { f, min: [-H * 0.62, 0, -H * 0.45], max: [H * 0.62, H, H * 0.45], starts: q => Array.from({ length: 6 }, (_, i) => { const a = i * 1.05 + o; return [Math.cos(a) * H * 0.5 * sx, H * 0.02, Math.sin(a) * H * 0.33] }) } },
  ring(H, r, o) { const R = H * 0.42, T = H * 0.07, c = H * 0.46, f = (x, y, z) => { const a = Math.atan2(y - c, x), q = Math.hypot(Math.hypot(x, y - c) - R, z) - T * (1 + 0.25 * Math.sin(a * 5 + o)); return q + fbm(x / H * 6 + o, y / H * 6, z / H * 6, 3) * H * 0.03 }; return { f, min: [-R - T * 1.6, 0, -T * 2], max: [R + T * 1.6, c + R + T * 1.6, T * 2], starts: q => [[-R * 0.4, H * 0.03, T], [R * 0.4, H * 0.03, -T], [-R * 0.5, H * 0.04, -T], [R * 0.5, H * 0.04, T]] } },
}
defineFamily({
  id: 'wallvine', poster: 22, name: 'Wallvines', habitat: 'sky', echo: 'ivy and climbing figs', about: 'It has no trunk of its own. It borrows one, sends cords over every side, and where two cords meet they join, so a pulse can always find another way round.',
  height: [1.5, 9], skins: { plain: 4, mottled: 2, spotted: 1 }, nouns: ['ivy', 'creeper', 'vine', 'cling', 'veil'],
  genes: { arms: [4, 10, 7, 'Runners', 'shape'], reachUp: [0.5, 1, 0.8, 'Climb', 'shape'], girth: [0.006, 0.014, 0.01, 'Cord width', 'shape'], coverDensity: [0.5, 1.5], leafSize: [0.05, 0.13, 0.085, 'Leaf size', 'cover'], blooms: [0, 14, 6, 'Flowers', 'tips'], hang: [0, 1], run: [0.4, 1], dots: [0.3, 1], train: [2, 6], signal: [0.15, 0.5], veins: [0, 0.2], wave: [0, 0.6], breath: [0, 0.3] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, host = ctx.once('host', r => r.pick(['arch', 'trunk', 'stone', 'ring', 'arch'])), o = rng.range(0, 60), S = HOSTS[host](H, rng, o), eps = H * 0.004, dull = ctx.once('dull', r => r.range(0.5, 1))
    const N = p => norm([S.f(p[0] + eps, p[1], p[2]) - S.f(p[0] - eps, p[1], p[2]), S.f(p[0], p[1] + eps, p[2]) - S.f(p[0], p[1] - eps, p[2]), S.f(p[0], p[1], p[2] + eps) - S.f(p[0], p[1], p[2] - eps)]), onto = p => { let q = p, n; for (let i = 0; i < 4; i++) { n = N(q); q = mad(q, n, -S.f(...q) * 0.8) } return { p: q, n } }
    implicit(m.at(), { min: S.min, max: S.max, cell: H / (ctx.detail > 0.6 ? 88 : 46), near: (x, y, z, R) => Math.abs(S.f(x, y, z)) < R * 1.6 ? (X, Y, Z) => Math.max(S.f(X, Y, Z), -Y) : null, write(x, y, z, nx, ny) { const n = fbm(x / H * 8 + o, y / H * 8, z / H * 8, 4), k = 0.1 + 0.13 * (n + 0.5) + 0.05 * ny, c = [k * 1.04, k, k * 0.92]; m.root([x, y, z], [0, 1, 0], false).bind(0, 0).flex(0).glow().skin(0.02, 0.18).ink(c.map((v, i) => mix(v, pal.base[i] + k * 0.4, 0.25 * dull)), 0.55 + 0.45 * smooth(-0.8, 0.6, ny)) } })
    const feet = S.starts(rng), shape = ctx.once('leaf', leafShape), cords = [], r0 = H * g.girth, laid = []
    const run = (p, d, L, r, along, level, ph) => {
      const steps = ctx.k(Math.round(L / H * 42), 8), pts = [], path = []; let q = onto(p), met = false
      for (let i = 0; i <= steps; i++) {
        pts.push(mad(q.p, q.n, r * 0.5)); path.push(q); const t = i / steps
        d = norm(add(add(d, mul(rng.dir(), 0.32)), [0, 0.16 * g.reachUp, 0])); d = norm(sub(d, mul(q.n, dot(d, q.n)))); const next = onto(mad(q.p, d, L / steps)); if (dist(next.p, q.p) < L / steps * 0.25 || next.p[1] < H * 0.005 || Math.abs(S.f(...next.p)) > H * 0.004) break; q = next // stop where the stone ends, not climb on into the air
        // Near an older cord, lean over and join it.
        if (i > 4 && level) { const hit = laid.find(c => c.ph !== ph && dist(c.p, q.p) < r * 5); if (hit) { pts.push(hit.p); path.push({ p: hit.p, n: q.n }); met = true; break } }
      }
      if (pts.length < 4) return
      // A cord is a stem: it swells about its own middle and never stretches from where it started, so cords that meet stay met.
      const end = Math.min(1, along + L / H * 0.5), lens = [0]; for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + dist(pts[i], pts[i - 1]))
      const mid = t => { const d = t * lens[lens.length - 1]; let i = 1; while (i < lens.length - 1 && lens[i] < d) i++; const k = clamp((d - lens[i - 1]) / ((lens[i] - lens[i - 1]) || 1)); return [0, 1, 2].map(j => mix(pts[i - 1][j], pts[i][j], k)) }
      m.at(); tube(m, pts, { keepRoot: true, sides: ctx.sides(7), cap: 'point', radius: t => r * (met ? 1 - t * 0.2 : 1.05 - t * 0.75) * (1 + 0.12 * Math.sin(t * 40)), paint: t => { const s = mix(along, end, t); m.root(mid(t), [0, 1, 0], false).bind(0, ph).flex(0, s, ph).skin(0.4, 0.55).ink(pal.stemAt(0.25 + s * 0.75), 0.8).glow(pal.glow, 0.7 * ctx.lit) } })
      pts.forEach((p, i) => i % 2 || laid.push({ p, ph })); cords.push({ path, along, end, ph, level, met, r })
      if (level < 3) for (let k = 0, n = rng.int(1, 3); k < n; k++) { const i = Math.floor(rng.range(0.25, 0.95) * path.length), s = path[Math.min(path.length - 1, i)], side = rotate(d, s.n, rng.sign() * rng.range(0.5, 1.2)); run(s.p, side, L * rng.range(0.45, 0.75), r * 0.68, mix(along, end, i / path.length), level + 1, ph + 0.13 * (k + 1)) }
    }
    for (let i = 0; i < g.arms; i++) { const f = feet[i % feet.length]; run(add(f, [rng.range(-1, 1) * H * 0.03, rng.range(0, 1) * H * 0.02, rng.range(-1, 1) * H * 0.03]), [rng.range(-0.4, 0.4), 1, rng.range(-0.4, 0.4)], H * 1.05 * g.reachUp, r0, 0, 0, i / g.arms) }
    if (!cords.length) return
    const total = cords.reduce((s, c) => s + c.path.length, 0), want = ctx.count(Math.min(420, total * 0.75 * g.coverDensity)); let k = 0
    for (const c of cords) for (let i = 2; i < c.path.length; i++) { if (k++ % Math.max(1, Math.round(total / want))) continue; const s = c.path[i], prev = c.path[i - 1], dir = norm(sub(s.p, prev.p)), side = norm(add(mul(cross(s.n, dir), k % 2 ? 1 : -1), mul(dir, 0.5))), up = norm(add(add(side, mul(s.n, 0.55)), [0, g.hang > 0.6 ? -0.5 : 0.25, 0])), size = H * g.leafSize * rng.range(0.6, 1.15) * (1.15 - c.level * 0.15), f = frame(mad(s.p, s.n, r0 * 0.6), up), z = norm(sub(s.n, mul(up, dot(s.n, up)))), rc = c.r * (c.met ? 1 - i / c.path.length * 0.2 : 1.05 - i / c.path.length * 0.75), base = mad(s.p, s.n, rc * 0.5)
      // The blade starts a little way out from its frame, so a short leaf-stalk carries it from the middle of the cord.
      m.at().bind(0, c.ph).flex(0); tube(m, [base, mad(f.o, up, size * 0.08), mad(f.o, up, size * 0.17)], { sides: ctx.sides(4), radius: t => mix(rc * 0.7, size * 0.02, t), paint: t => m.skin(0.5, 0.5).ink(pal.leafAt(0.1 + t * 0.2)).glow() })
      leaf(ctx, m, { o: f.o, y: up, z, x: cross(up, z) }, size, shape, { phase: c.ph + i * 0.02, tone: rng.range(-0.08, 0.12) }) }
    const kind = ctx.once('bloom', r => r.pick(['crown', 'lantern', 'crown'])), opt = ctx.once('crown', r => crownOptions(r, g, { tendrils: 9, tendrilLength: 1.8, rimSize: 0.06, ribs: 20 }))
    for (let i = 0; i < g.blooms; i++) { const c = rng.pick(cords), k = Math.floor(rng.range(0.4, 1) * (c.path.length - 1)), s = c.path[k], d = norm(add(s.n, [0, kind === 'lantern' ? -0.2 : 0.5, 0])), f = frame(mad(s.p, s.n, c.r * (c.met ? 1 - k / c.path.length * 0.2 : 1.05 - k / c.path.length * 0.75) * 0.5), d), R = H * 0.05 * rng.range(0.7, 1.25); m.at().bind(0, c.ph).flex(0).glow(); if (kind === 'lantern') ORGANS.lantern({ ...ctx, rng: rng.fork('b' + i) }, m, f, R); else crown({ ...ctx, rng: rng.fork('b' + i) }, m, f, R, opt) } m.at()
  },
})
