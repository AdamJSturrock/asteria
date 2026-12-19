// What grows along stems. Each takes (ctx, mesh, skeleton).
import { add, clamp, cross, GOLDEN, mad, mix, mul, norm, perp, steer, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'

/** n spots on the stems' skin, spread evenly by length: fn({ p, n, dir, t, r, flex, phase, u, a, i }). from / to limit t along the plant. */
export function onStems(ctx, sk, n, fn, { from = 0.12, to = 1, minDepth = 0, inset = 0.92 } = {}) {
  const limbs = sk.limbs.filter(l => l.depth >= minDepth), seg = []; let L = 0
  for (const l of limbs) for (let i = 1; i < l.nodes.length; i++) { const a = l.nodes[i - 1], b = l.nodes[i]; if (b.t < from || a.t > to) continue; const d = sub(b.p, a.p), k = Math.hypot(...d); seg.push({ a, b, d, k, at: L }); L += k }
  if (!seg.length) return
  const effInset = ctx.g?.facets > 0 ? Math.min(inset, 0.72) : ctx.g?.square > 0 ? Math.min(inset, 0.84) : inset
  let j = 0
  for (let i = 0; i < n; i++) {
    const s = (i + ctx.rng.next()) / n * L; while (j < seg.length - 1 && seg[j].at + seg[j].k < s) j++
    const { a, b, d, k, at } = seg[j], u = clamp((s - at) / (k || 1)), dir = mul(d, 1 / (k || 1)), ang = i * GOLDEN + ctx.rng.range(-0.5, 0.5), x = perp(dir), nn = add(mul(x, Math.cos(ang)), mul(cross(dir, x), Math.sin(ang))), q = key => mix(a[key], b[key], u), r = q('r')
    fn({ p: mad(add(a.p, mul(d, u)), nn, r * effInset), n: nn, dir, t: q('t'), r, flex: q('flex'), phase: q('phase'), a: ang, i })
  }
}
const amount = (ctx, sk, per) => ctx.count(per * (ctx.g.coverDensity ?? 1) * Math.sqrt(sk.limbs.length + 2) * 2)
const span = (ctx, k) => ctx.height * 0.02 * k * (ctx.g.coverLength ?? 1)

export const COVERS = {
  bare() {},
  /** Short strings of beads standing or hanging from the stem. */
  beads(ctx, m, sk) {
    const hang = ctx.g.hang ?? 0; m.at().skin(0.55, 0.7)
    onStems(ctx, sk, amount(ctx, sk, 34), s => { const n = ctx.rng.int(1, 5), k = span(ctx, 0.42) * ctx.rng.range(0.7, 1.3); let p = s.p, d = norm(add(s.n, [0, hang * 1.5, 0])); m.bind(s.flex, s.phase); for (let i = 0; i < n; i++) { const q = k * (1 - i * 0.13); turned(m, p, d, q, PROFILES.ball, { sides: ctx.sides(7), paint: v => m.flex(k * n * 0.6, (i + v) / n, s.phase + s.a).ink(ctx.pal.nubAt(0.35 + 0.6 * (i + v) / n), 0.55 + 0.45 * v).glow(ctx.pal.glow2, (i === n - 1 ? 0.7 : 0.12) * ctx.lit) }); p = mad(p, d, q * 1.8); d = steer(d, [0, hang < 0 ? -1 : 1, 0], 0.25) } }, { from: 0.25 })
  },
  /** Stalked globes. */
  baubles(ctx, m, sk) {
    m.at().skin(0.6, 0.65)
    onStems(ctx, sk, amount(ctx, sk, 18), s => { const L = span(ctx, 2.6) * ctx.rng.range(0.5, 1.3), k = L * ctx.rng.range(0.14, 0.24), e = add(s.p, mul(norm(add(s.n, [0, 0.35, 0])), L)), mid = mad(mad(s.p, s.n, L * 0.6), [0, 1, 0], -L * 0.08); m.bind(s.flex, s.phase); tube(m, [s.p, mid, e], { sides: 5, radius: t => k * mix(0.28, 0.16, t), cap: 'none', paint: t => m.flex(L * 0.25, t, s.a / TAU).ink(ctx.pal.leafAt(0.3 + t * 0.5), 0.6 + 0.4 * t).glow() }); turned(m, mad(e, s.n, -k * 0.3), s.n, k, PROFILES.ball, { sides: ctx.sides(9), paint: v => m.flex(L * 0.25, 1, s.a / TAU).ink(ctx.pal.nubAt(0.5 + v * 0.5), 0.75 + 0.25 * v).glow(ctx.pal.glow2, 0.45 * ctx.lit) }) }, { from: 0.3 })
  },
  /** Fine hairs. */
  cilia(ctx, m, sk) {
    m.at().skin(0.6, 0.4)
    onStems(ctx, sk, amount(ctx, sk, 110), s => { const L = span(ctx, 1.1) * ctx.rng.range(0.6, 1.3), d = norm(add(s.n, add(mul(s.dir, 0.35), mul(ctx.rng.dir(), 0.25)))); m.bind(s.flex, s.phase); turned(m, s.p, d, L * 0.06, [[1, 0], [0.7, 8], [0, 16]], { sides: 4, paint: v => m.flex(L * 0.3, v, s.phase + s.t).ink(ctx.pal.threadAt(v), 0.5 + 0.5 * v).glow(ctx.pal.glow, v * 0.4 * ctx.lit) }) })
  },
  /** Star-bursts of needles. */
  spines(ctx, m, sk) {
    m.at().skin(0.35, 0.5)
    onStems(ctx, sk, amount(ctx, sk, 20), s => { const L = span(ctx, 1.5), n = ctx.rng.int(4, 8); m.bind(s.flex, s.phase); for (let i = 0; i < n; i++) turned(m, s.p, norm(add(s.n, mul(ctx.rng.dir(), 0.85))), L * 0.055, [[1, 0], [0.6, 9], [0, 18 * ctx.rng.range(0.6, 1)]], { sides: 4, paint: v => m.flex(0).ink(ctx.pal.nubAt(0.2 + v * 0.8), 0.5 + 0.5 * v).glow(ctx.pal.glow, v * 0.3 * ctx.lit) }) })
  },
  /** Soft hanging arms, ball-tipped. */
  tendrils(ctx, m, sk) {
    const hang = ctx.g.hang ?? (ctx.water ? 0.4 : -0.6); m.at()
    onStems(ctx, sk, amount(ctx, sk, 12), s => { const L = span(ctx, 6) * ctx.rng.range(0.5, 1.3), w = L * 0.016, pts = [], N = ctx.k(12, 6), q = ctx.rng.range(0, 6); let p = s.p, d = s.n; for (let i = 0; i <= N; i++) { pts.push(p); p = mad(p, d, L / N); d = norm(add(steer(d, norm(add([0, hang, 0], mul(ctx.drift, 0.4))), 2.4 / N), [Math.cos(q + i * 0.8) * 0.09, 0, Math.sin(q + i * 0.8) * 0.09])) } m.bind(s.flex, s.phase); tube(m, pts, { sides: ctx.sides(5), radius: t => w * (1.5 - t), paint: t => m.skin(0.7, 0.5).flex(L * 0.4, t, q / 6).ink(ctx.pal.threadAt(t), 0.55 + 0.45 * t).glow(ctx.pal.glow, t * 0.2 * ctx.lit) }); turned(m, pts[N], d, w * 2.4, PROFILES.ball, { sides: 7, paint: () => m.flex(L * 0.4, 1, q / 6).ink(ctx.pal.tip).glow(ctx.pal.glow2, 0.9 * ctx.lit) }) }, { from: 0.3 })
  },
}
