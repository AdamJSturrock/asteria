// Sponges: cubes carved into a fractal of square holes, soft lit life in the holes.
import { add, clamp, cross, frame, GOLDEN, mad, mix, mul, norm, rotate, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, tube, turned } from '../core/shapes.js'
import { fbm } from '../core/noise.js'
import { crown, crownOptions } from './crown.js'
import { stockRoots } from './geometric-crystal.js'

const UP = [0, 1, 0], frac = x => x - Math.floor(x)

/**
 * A Menger sponge of half-size S and depth L on frame F, written face by exposed face so every edge is exact. Faces on the cube's
 * own planes take the outside colour; the walls of the tunnels darken and glow the deeper they go.
 */
export function sponge(ctx, m, F, S, L, { root, flex, ph, tone }) {
  const { pal } = ctx, N = 3 ** L, s = 2 * S / N, ax = [F.x, F.y, F.z]
  const solid = (i, j, k) => { if (i < 0 || j < 0 || k < 0 || i >= N || j >= N || k >= N) return false; for (let q = 0; q < L; q++) { if ((i % 3 === 1) + (j % 3 === 1) + (k % 3 === 1) >= 2) return false; i = Math.floor(i / 3); j = Math.floor(j / 3); k = Math.floor(k / 3) } return true }
  const P = g => add(F.o, add(mul(ax[0], g[0] * s - S), add(mul(ax[1], g[1] * s - S), mul(ax[2], g[2] * s - S))))
  m.at()
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) {
    if (!solid(i, j, k)) continue
    const v = [i, j, k]
    for (let a = 0; a < 3; a++) for (const sg of [1, -1]) {
      const nb = [...v]; nb[a] += sg; if (solid(...nb)) continue
      const outer = sg > 0 ? v[a] === N - 1 : v[a] === 0, b = (a + 1) % 3, c = (a + 2) % 3, n = mul(ax[a], sg), w = P(v.map((x, q) => x + 0.5)), up = (w[1] - F.o[1] + S) / (2 * S)
      const depth = outer ? 0 : Math.min(...[0, 1, 2].filter(q => q !== a).map(q => Math.min(v[q] + 0.5, N - v[q] - 0.5))) / (N / 2)
      const c0 = [...v]; if (sg > 0) c0[a] += 1
      const corners = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => { const g = [...c0]; g[b] += x; g[c] += y; return P(g) }), ord = sg > 0 ? corners : [corners[0], corners[3], corners[2], corners[1]]
      const blot = fbm(w[0] / S * 1.7 + tone * 9, w[1] / S * 1.7, w[2] / S * 1.7, 3), col = outer ? pal.backAt(clamp(0.2 + tone * 0.35 + up * 0.3 + blot * 0.5)).map((x, q) => mix(x, pal.rim[q], smooth(0.25, 0.6, blot) * 0.5)) : pal.discAt(clamp(0.1 + depth * 0.5)).map(x => x * (0.45 + 0.4 * (1 - depth)))
      m.root(root.p, root.n, true).bind(flex, ph).flex(0).skin(outer ? 0.35 : 0.6, 0.75, outer ? 0.25 : 0.1).ink(col, outer ? 0.85 + 0.15 * Math.max(0, n[1]) : 0.45 + 0.3 * (1 - depth)).glow(pal.glow, outer ? 0 : smooth(0.15, 0.9, depth) * 0.55 * ctx.lit)
      const base = m.n; for (const p of ord) m.v(p[0], p[1], p[2], n[0], n[1], n[2]); m.quad(base, base + 1, base + 2, base + 3)
    }
  }
}

/** Spongecubes: Menger cubes grown on one another like a coral, anemones and lit tufts living in their holes. */
export function spongecube(ctx, m) {
  const { rng, g, pal, height: H } = ctx, kind = ctx.once('plan', r => r.pick(['stack', 'cluster', 'balanced', 'cluster']))
  const o = ctx.once('sponge', r => ({ polyp: r.range(0.35, 0.5), tufts: r.range(0.4, 0.9) })), cubes = []
  const add1 = (c, S, ax, from, level, L) => { const q = { c, S, ax, from, level, L }; cubes.push(q); return q }
  const yawAx = a => [rotate([1, 0, 0], UP, a), UP, rotate([0, 0, 1], UP, a)]
  if (kind === 'stack') { // a tower of sponges, each turned on the one below, smaller as it climbs
    let y = 0, S = 1, a = rng.range(0, TAU)
    for (let i = 0, n = rng.int(2, 4); i < n; i++) { const c = [rng.range(-0.15, 0.15) * S, y + S, rng.range(-0.15, 0.15) * S]; add1(c, S, yawAx(a), [c[0], y, c[2]], i, i === 0 ? 3 : 2); y += S * 2 * 0.98; S *= rng.range(0.55, 0.72); a += rng.pick([Math.PI / 4, rng.range(-0.4, 0.4)]) }
  } else if (kind === 'balanced') { // stood on an edge or a corner, as no cube should stand
    const corner = rng.chance(0.5), S = 1, tilt = corner ? Math.acos(1 / Math.sqrt(3)) : Math.PI / 4, axis = corner ? norm([1, 0, -1]) : [0, 0, 1], a = rng.range(0, TAU)
    const ax = [[1, 0, 0], UP, [0, 0, 1]].map(v => rotate(rotate(v, axis, tilt), UP, a)), h = S * (corner ? Math.sqrt(3) : Math.SQRT2)
    const top = add1([0, h, 0], S, ax, [0, 0, 0], 0, 3)
    for (let i = 0, n = rng.int(2, 4); i < n; i++) { const d = norm(add(rng.dir(), [0, 0.8, 0])), s2 = S * rng.range(0.3, 0.5), c = mad(top.c, d, S * 1.15 + s2 * 0.6); add1(c, s2, yawAx(rng.range(0, TAU)), mad(top.c, d, S), 1, 2) }
  } else { // a cluster: sponges sitting on the faces of others
    const root = add1([0, 1, 0], 1, yawAx(rng.range(0, TAU)), [0, 0, 0], 0, 3)
    const grow = (q, level) => { if (level > 1) return; for (let i = 0, n = rng.int(2, 3); i < n; i++) { const f = rng.pick([0, 1, 2, 3, 4]), dir = f === 4 ? q.ax[1] : mul(q.ax[[0, 2][f % 2]], f < 2 ? 1 : -1), S2 = q.S * rng.range(0.38, 0.58), slide = add(mul(q.ax[[2, 0][f % 2]], rng.range(-0.5, 0.5) * q.S), f === 4 ? [0, 0, 0] : mul(q.ax[1], rng.range(-0.2, 0.6) * q.S)), c = add(mad(q.c, dir, q.S + S2 * 0.92), slide); if (c[1] - S2 < 0 || cubes.some(e => e !== q && Math.hypot(...sub(e.c, c)) < (e.S + S2) * 1.05)) continue; grow(add1(c, S2, q.ax.map(v => rotate(v, dir, rng.chance(0.4) ? Math.PI / 4 : 0)), mad(q.c, dir, q.S), level + 1, 2), level + 1) } }
    grow(root, 0)
  }
  // Fit to the plant's height, then grow.
  const top = Math.max(...cubes.map(q => q.c[1] + q.S * (Math.abs(q.ax[0][1]) + Math.abs(q.ax[1][1]) + Math.abs(q.ax[2][1])))), K = H / top
  stockRoots(ctx, m, H * 0.15)
  const opt = ctx.once('polyp', r => crownOptions(r, { ...g, tendrils: g.tendrils, tendrilLength: g.tendrilLength }, { depth: r.range(0.4, 0.9), stalk: 0.25, rim: r.pick(['nub', 'bead', 'club']), rimSize: 0.07, rimCover: 0.45, inner: 0, clear: false, ribs: 18, centre: r.pick(['mouth', 'dome', 'pistil']) }))
  const maxS = Math.max(...cubes.map(q => q.S)); let polyps = 0
  cubes.forEach((q, ci) => {
    const c = mul(q.c, K), S = q.S * K, from = mul(q.from, K), F = { o: c, x: q.ax[0], y: q.ax[1], z: q.ax[2] }, flex = 0.1 + q.level * 0.3, ph = frac(ci * 0.29), L = Math.min(q.S >= maxS * 0.99 ? q.L : 2, ctx.detail < 0.5 ? 2 : 3), root = { p: from, n: norm(sub(c, from)) }
    sponge(ctx, m, F, S, L, { root, flex, ph, tone: q.level * 0.3 })
    // Life in the holes: an anemone in each great hole, lit tufts in the small ones.
    const big = q.S >= maxS * 0.45
    for (let a = 0; a < 3; a++) for (const sg of [1, -1]) {
      const n = mul(q.ax[a], sg); if (n[1] < -0.5 || (Math.abs(n[1]) < 0.5 && c[1] - S < H * 0.02)) continue
      if (!big && n[1] < 0.5) continue
      const b = q.ax[(a + 1) % 3], e = q.ax[(a + 2) % 3], fc = mad(c, n, S)
      if (polyps++ < 9) { m.at().bind(flex, ph); crown({ ...ctx, rng: rng.fork('p' + ci + a + sg) }, m, frame(mad(fc, n, -S * 0.16), n, b), S / 3 * o.polyp * 1.9, opt) }
      if (L >= 2 && big) for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) {
        if ((!u && !v) || !rng.chance(o.tufts)) continue
        const hc = add(fc, add(mul(b, u * S * 2 / 3), mul(e, v * S * 2 / 3))), hs = S / 9
        for (let k = 0, nk = ctx.count(4); k < nk; k++) { const d = norm(add(n, mul(rng.dir(), 0.45))), p = add(mad(hc, n, -hs * 1.2), add(mul(b, rng.range(-0.5, 0.5) * hs), mul(e, rng.range(-0.5, 0.5) * hs))), Lh = hs * rng.range(1.6, 3); m.at().anchor(root.p, root.n).bind(flex, ph); m.held = true; turned(m, p, d, Lh * 0.05, [[1, 0], [0.6, 8], [0.45, 16], [1.6, 18.5], [0, 20]], { sides: 4, paint: t => m.flex(Lh * 0.5, t, ph + k * 0.1).skin(0.7, 0.6).ink(pal.threadAt(t)).glow(pal.glow2, t ** 3 * 0.9 * ctx.lit) }); m.held = false }
      }
    }
  })
  m.at()
}
