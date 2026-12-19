// What sits at the end of a stem. ORGANS[name](ctx, mesh, frame, size, tip): grow along +y of the frame, `size` is the radius in metres.
// ctx.rng is already forked for this one organ and bind() is already set to the stem's sway.
import { add, dirToLocal, GOLDEN, mad, mix, mul, norm, TAU } from '../core/math.js'
import { PROFILES, spiral, surface, tube, turned } from '../core/shapes.js'
import { crown, crownOptions } from './crown.js'

export const ORGANS = {
  none() {},
  /** Shared options per plant, so every head on one tree is the same species of head. */
  crown(ctx, m, f, R) { crown(ctx, m, f, R, ctx.once('crown', rng => crownOptions(rng, ctx.g, ctx.family.crown))) },
  /** A clear bladder with something lit and alive inside it. */
  lantern(ctx, m, f, R) {
    const o = ctx.once('lantern', r => ({ tall: r.range(0.9, 1.7), ribs: r.int(5, 12), dent: r.range(0.02, 0.1), neck: r.range(0.12, 0.28), arms: r.int(5, 14), kind: r.pick(['branch', 'spiral', 'cluster']), fringe: r.chance(0.6) ? r.int(8, 22) : 0 })), pal = ctx.pal, rng = ctx.rng, pr = rng.next(), prof = v => Math.sin(Math.PI * Math.min(1, 0.06 + v * 0.94)) ** 0.75 * (0.75 + 0.25 * Math.sin(v * 2.6)) * 0.95 + o.neck * (1 - v) ** 6
    m.at(f, R * 0.8)
    const line = (pts, r, g) => tube(m, pts, { sides: ctx.sides(6), radius: t => r * (1.2 - t * 0.7), paint: t => m.skin(0.5, 0.6).flex(0.06, t, pr).ink(pal.discAt(0.2 + t * 0.6)).glow(g, (0.35 + 0.65 * t) * ctx.lit) })
    if (o.kind === 'spiral') line(Array.from({ length: 40 }, (_, i) => { const t = i / 39, r = 0.42 * Math.sin(Math.PI * t) ** 0.8; return [Math.cos(t * 22) * r, 0.1 + t * o.tall * 1.55, Math.sin(t * 22) * r] }), 0.05, pal.glow)
    else for (let i = 0; i < o.arms; i++) { const a = i * GOLDEN, q = Math.sqrt((i + 0.5) / o.arms), e = [Math.cos(a) * 0.55 * q, o.tall * (1.5 - q * 0.75) * rng.range(0.8, 1), Math.sin(a) * 0.55 * q]; line([[0, 0, 0], [e[0] * 0.2, e[1] * 0.55, e[2] * 0.2], e], 0.035, pal.glow); m.flex(0.06, 1, pr); turned(m, e, [e[0], 0.6, e[2]], o.kind === 'cluster' ? 0.16 : 0.08, PROFILES.ball, { sides: ctx.sides(9), paint: v => m.ink(pal.nubAt(0.4 + v * 0.6)).glow(pal.glow2, 0.95 * ctx.lit) }) }
    for (let i = 0; i < o.fringe; i++) { const a = i / o.fringe * TAU, r = prof(0.02); tube(m, Array.from({ length: 9 }, (_, j) => { const t = j / 8; return [Math.cos(a) * (r + t * 0.5 + 0.3 * t * t), 0.02 - t * 0.5 + t * t * 0.9, Math.sin(a) * (r + t * 0.5 + 0.3 * t * t)] }), { sides: 5, radius: t => 0.022 * (1.2 - t), paint: t => m.skin(0.6, 0.5).flex(0.3, t, i / o.fringe).ink(pal.threadAt(t)).glow(pal.glow2, t ** 3 * 0.8 * ctx.lit) }) }
    surface(m, ctx.k(40, 16), ctx.k(22, 9), (u, v) => { const a = u * TAU, r = prof(v) * (1 - o.dent * Math.abs(Math.cos(a * o.ribs / 2)) ** 3 * Math.sin(Math.PI * v)); return [Math.cos(a) * r, v * o.tall * 1.9, Math.sin(a) * r] }, { loop: true, glass: true, paint: (u, v) => { const rib = Math.abs(Math.cos(u * TAU * o.ribs / 2)) ** 14; m.skin(0.95 - rib * 0.5, 1, 0.35).flex(0).ink(pal.discAt(0.35 + v * 0.6)).glow(pal.glow, rib * 0.35 * Math.sin(Math.PI * v) * ctx.lit) } })
    m.at()
  },
  beads(ctx, m, f, R) {
    m.at(f, R).skin(0.6, 0.7); const n = ctx.count(16)
    spiral(n, (i, q, a) => { const b = (1 - q) * Math.PI / 2, d = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]; turned(m, mul(d, 0.45), d, 0.2 * ctx.rng.range(0.8, 1.2), PROFILES.ball, { sides: ctx.sides(8), paint: v => m.flex(0.05, 1, i * 0.1).ink(ctx.pal.nubAt(0.3 + v * 0.7), 0.6 + 0.4 * v).glow(ctx.pal.glow2, 0.5 * ctx.lit) }) }); m.at()
  },
}
