// Kin3 needles and wood: what replaces the conifers' needles as they turn alien, and what grows on their wood and roots.
import { add, clamp, cross, GOLDEN, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { arc, arm3, AXIS, begin, blend, feet, hex, lathe, petal, rod, SHUT, studs, sw, toward } from './kin3.js'

/** Five-needle star: a white pine's bundle of five, grown into a little starfish whose arms curl up and feel about. */
export function starTuft(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K
  begin(m, f, size, o); lathe(ctx, m, AXIS, 6, 3, v => [0.07 * Math.sin(Math.PI * v), 0.1 * v], () => { sw(m, o, size, 0.05); m.skin(0.4, 0.5).ink(pal.stemAt(0.7)).glow() })
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + o.tone * 3, d = norm([Math.cos(a), 0.6 - 0.25 * A, Math.sin(a)]); arm3(ctx, m, o, size, arc([Math.cos(a) * 0.03, 0.06, Math.sin(a) * 0.03], d, 0.85, { n: 6, curl: 0.06 + 0.2 * A, side: [Math.sin(a), 0, -Math.cos(a)], wob: 0.3, seed: i + o.tone * 5 }), 0.035, { a0: 0.1, a1: 1, ink: t => blend(K.C.leaf(0.3 + 0.5 * t), pal.threadAt(t), A * t), bead: 1.5, sides: 4 }) }
}

/** Spur brush: a larch's tuft of needles on its short shoot, grown into an urchin of lit spines. */
export function pomBrush(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, n = ctx.count(size > ctx.height * 0.015 ? 18 : 12)
  begin(m, f, size, o); lathe(ctx, m, AXIS, 6, 3, v => [0.09 * Math.sin(Math.PI * v) ** 0.6, 0.14 * v], () => { sw(m, o, size, 0.05); m.skin(0.4, 0.5).ink(blend(pal.stemAt(0.5), K.C.bark, 0.3)).glow() })
  for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 1.15, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * GOLDEN + o.tone * 4, d = norm([Math.cos(a) * r, y, Math.sin(a) * r]), p = [d[0] * 0.05, 0.11, d[2] * 0.05], L = 0.55 + 0.25 * ((i * 0.618) % 1)
    turned(m, p, d, L, [[0, -0.02], [0.035, 0], [0.02, 0.6], [0, 1]], { sides: 3, paint: t => { sw(m, o, size, 0.1 + 0.85 * t); m.skin(0.5, 0.5).ink(blend(K.C.leaf(0.3 + 0.6 * t), pal.threadAt(t), A * 0.7)).glow(pal.glow, t ** 3 * A * 0.6 * ctx.lit) } })
    if (A > 0.3 && i % 2 === 0) turned(m, mad(p, d, L), d, 0.03 + 0.03 * A, PROFILES.ball, { sides: 4, paint: () => { sw(m, o, size, 1); m.skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, 0.85 * ctx.lit) } }) }
}

/** Hair: a weeping pine's drooping tuft of three, grown into long beaded threads that hang and search the air. */
export function hairTuft(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, n = 3
  begin(m, f, size, o); lathe(ctx, m, AXIS, 5, 3, v => [0.06 * Math.sin(Math.PI * v), 0.1 * v], () => { sw(m, o, size, 0.05); m.skin(0.4, 0.5).ink(pal.stemAt(0.7)).glow() })
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + o.tone * 5, d = norm([Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5]), L = (1 + 1.6 * A) * (0.8 + 0.3 * i / n) * (K.o.reach ?? 1), pts = arc([Math.cos(a) * 0.03, 0.06, Math.sin(a) * 0.03], d, L, { n: A > 0.3 ? 10 : 5, lift: 1.2, wob: 0.6, seed: i * 2 + o.tone * 9 })
    arm3(ctx, m, o, size, pts, 0.03, { a0: 0.05, a1: 1, ink: t => blend(K.C.leaf(0.25 + 0.6 * t), pal.threadAt(t), A * t), bead: A > 0.3 ? 1.8 : 0, beads: A > 0.3 ? Math.round(3 + 4 * A) : 0, sides: A > 0.3 ? 4 : 3 })
  }
}

/** Polyp pad: a cypress's wind-shorn spray, flattened into a cushion carpeted with nubs that open and shut. */
export function polypPad(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, R = 0.5, rise = 0.12
  begin(m, f, size, o); rod(ctx, m, [[0, 0, 0], [0, 0.12, 0]], () => 0.05, () => { sw(m, o, size, 0.05); m.skin(0.3, 0.4).ink(pal.stemAt(0.6)).glow() })
  lathe(ctx, m, AXIS, 10, 5, v => { const q = Math.PI * v; return [R * Math.sin(q) ** 0.5 * (1 + 0.06 * Math.sin(v * 9)), 0.1 + rise * (1 - Math.cos(q)) * 0.5 + (v > 0.5 ? rise * 0.4 * Math.sin(q) : 0)] }, (v, u) => { sw(m, o, size, 0.1 + 0.3 * v); m.skin(0.45, 0.45).ink(blend(K.C.leaf(0.35 + 0.3 * v), pal.discAt(0.3 + 0.4 * v), A), 0.6 + 0.4 * v).glow(pal.glow, smooth(0.45, 0.5, v) * smooth(0.6, 0.5, v) * A * 0.5 * ctx.lit) },
    { section: (a, v) => 1 + 0.12 * Math.sin(a * 3 + o.tone * 9) * Math.sin(Math.PI * v) })
  const n = Math.round(ctx.count(size > ctx.height * 0.02 ? 26 : 12) * (0.4 + 0.6 * A)), list = []
  for (let i = 0; i < n; i++) { const a = i * GOLDEN + o.tone, s = Math.sqrt((i + 0.5) / n) * 0.85, r = R * s; list.push({ p: [Math.cos(a) * r, 0.1 + rise * 1.25 - s * s * rise * 0.6, Math.sin(a) * r], d: norm([Math.cos(a) * s * 0.5, 1, Math.sin(a) * s * 0.5]), s: (0.04 + 0.03 * A) * (1.2 - s * 0.4) }) }
  studs(ctx, m, list, SHUT.nub, t => { sw(m, o, size, 0.4 + 0.3 * t); m.skin(0.6, 0.7).ink(blend(K.C.leaf(0.6), pal.nubAt(0.3 + 0.7 * t), 0.3 + 0.7 * A)).glow(pal.glow2, t ** 2 * (0.1 + 0.7 * A) * ctx.lit) })
}

/** Shelf: a cedar's flat tier of needles, grown into stacked ruffled plates with lit rims, like brackets on a log. */
export function shelfPad(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, k = 2 + (o.tone > 0.5 ? 1 : 0)
  begin(m, f, size, o); rod(ctx, m, [[0, 0, 0], [0, 0.1 + 0.08 * k, 0]], () => 0.04, () => { sw(m, o, size, 0.05); m.skin(0.3, 0.4).ink(pal.stemAt(0.6)).glow() })
  for (let j = 0; j < k; j++) {
    const y = 0.1 + j * 0.08, R = 0.55 * (1 - j * 0.22), waves = 5 + j * 2
    surface(m, ctx.k(14, 8), ctx.k(4, 2), (u, v) => { const a = u * TAU, r = R * v, h = y + 0.04 * v * v + (0.03 + 0.06 * A) * Math.sin(a * waves + j) * v ** 2; return [Math.cos(a) * r, h, Math.sin(a) * r] }, { loop: true, thin: true, paint: (u, v) => { sw(m, o, size, 0.15 + 0.5 * v); m.skin(0.6, 0.45).ink(blend(K.C.leaf(0.3 + 0.4 * v), pal.discAt(0.3 + 0.6 * v), A), 0.6 + 0.4 * v).glow(pal.glow2, smooth(0.85, 1, v) * (0.05 + 0.7 * A) * ctx.lit) } })
  }
}

/** Moss veil: a curtain of threads hanging from a limb, beaded with light at the ends. */
export function mossVeil(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, n = ctx.count(6) + 2
  begin(m, f, size, o)
  for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * 0.5, pts = arc([x, 0, 0], norm([x * 0.6, 1, 0.1 * Math.sin(i * 2)]), 0.7 + 0.5 * ((i * 0.618) % 1), { n: 6, wob: 1.2, seed: i * 1.7 + o.tone * 9 }); arm3(ctx, m, o, size, pts, 0.02, { a0: 0, a1: 1, ink: t => blend(toward(hex('#8e9a7a'), pal.threadAt(0.3), A), pal.threadAt(t), t * A), bead: A > 0.3 ? 1.5 : 0, glow: A, sides: 3 }) }
}

/** Knee polyps: a swamp cypress's knees standing out of the mud, each crowned further gone with a ring of feelers round a lit mouth. */
export function kneePolyps(K) {
  const { ctx, m, T, A, H, pal } = K
  if (A < 0.2) return
  const knees = T.roots.filter(l => l.kind === 'root' && !l.from && l.nodes[l.nodes.length - 1].p[1] > l.nodes[0].p[1])
  knees.forEach((l, i) => {
    const e = l.nodes[l.nodes.length - 1], size = H * (0.012 + 0.02 * A) * (0.8 + 0.4 * ((i * 0.618) % 1)), n = Math.round(ctx.count(7) + 3 * A)
    const mark = [m.n, m.solid.length, m.veil.length, m.clear.length]
    m.at().bind(0, i / knees.length); begin(m, { o: e.p, x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, size, {})
    const o = { sway: size * 0.4, phase: i * 0.37 }
    lathe(ctx, m, AXIS, 9, 4, v => [0.2 * Math.sin(Math.PI * Math.min(1, v * 1.2)) ** 0.6 * (1 - 0.6 * v), -0.1 + 0.35 * v], v => { sw(m, o, size, 0.1 + 0.2 * v); m.skin(0.5, 0.6).ink(blend(pal.stemAt(0.3), pal.discAt(0.4 + 0.4 * v), A)).glow(pal.glow2, v * v * A * 0.8 * ctx.lit) })
    for (let k = 0; k < n; k++) { const a = k / n * TAU + i, d = norm([Math.cos(a), 1.2, Math.sin(a)]); arm3(ctx, m, o, size, arc([Math.cos(a) * 0.12, 0.18, Math.sin(a) * 0.12], d, 0.6 + 1.1 * A, { n: 7, curl: -0.15, side: [-Math.sin(a), 0, Math.cos(a)], wob: 0.6, seed: k + i }), 0.035, { a0: 0.3, a1: 1 }) }
    m.at(); feet(m, mark, e.p)
  })
}

/** Resin: amber blisters on the trunk and limbs, running down the bark; further gone each holds a lit seed like something caught in it. */
export function amberBlisters(K) {
  const { ctx, m, T, A, H, pal } = K, rng = ctx.fork('amber').rng, n = Math.round(ctx.count(8 + 40 * A)), big = T.limbs.filter(l => !l.kind && (l.depth === 0 || (l.depth === 1 && l.nodes[0].r > H * 0.008)))
  const amber = toward(hex('#d1902a'), pal.disc, A, 0.1, 0.7)
  for (let i = 0; i < n && big.length; i++) {
    const l = big[Math.floor(rng.next() ** 1.5 * big.length)], N = l.nodes.length, j = Math.min(N - 2, Math.floor(rng.range(0.08, 0.85) * (N - 1))), q = l.nodes[j], ax = norm(sub(l.nodes[j + 1].p, q.p)), s0 = perp(ax), a = rng.range(0, TAU)
    const out = norm(add(mul(s0, Math.cos(a)), mul(cross(ax, s0), Math.sin(a)))), p = mad(q.p, out, q.r * 0.88), size = H * (0.01 + 0.022 * A) * rng.range(0.6, 1.4), down = norm(add([0, -1, 0], mul(out, 0.35)))
    m.at().bind(q.flex, q.phase); begin(m, { o: p, ...frameOf(down, out) }, size, { pivot: p, axis: out })
    const o = { sway: 0, phase: 0 }, clear = A > 0.4
    lathe(ctx, m, AXIS, 8, 6, v => [0.32 * Math.sin(Math.PI * v) ** 0.7 * (1 - 0.45 * v), v * 1.2], v => { sw(m, o, size, 0); m.skin(clear ? 0.85 : 0.6, 1, 0.2).ink(blend(amber, pal.rim, v * 0.3), 0.7 + 0.3 * v).glow(pal.glow2, (0.04 + 0.2 * A) * ctx.lit) }, { glass: clear, section: (t, v) => 1 + 0.4 * Math.max(0, Math.cos(t)) * (1 - v) })
    if (clear) turned(m, [0.05, 0.3, 0], [0.3, 1, 0.2], 0.12, SHUT.drop, { sides: 5, paint: t => { sw(m, o, size, 0); m.skin(0.7, 0.8).ink(pal.tip).glow(pal.glow2, (0.5 + 0.5 * t) * ctx.lit) } })
    m.at()
  }
}
const frameOf = (y, hint) => { const x = norm(sub(hint, mul(y, y[0] * hint[0] + y[1] * hint[1] + y[2] * hint[2]))); return { x, y, z: cross(x, y) } }

/** A spiral flame: the whole tree wound round a helix that widens upwards, by angle turns at the top. Used before anything is drawn. */
export function helix(K, turns, amp) {
  const { T, H, A } = K, k = turns * TAU / H, R = amp * H * A, seen = new Set(), w = y => { const t = clamp(y / H); return [Math.sin(y * k) * R * t * t, Math.cos(y * k) * R * t * t - R * t * t] }
  const move = p => { if (!p || seen.has(p)) return; seen.add(p); const d = w(p[1]); p[0] += d[0]; p[2] += d[1] }
  for (const l of T.limbs) { if (l.kind === 'root') continue; for (const n of l.nodes) move(n.p); const N = l.nodes; l.dir = norm(sub(N[N.length - 1].p, N[N.length - 2].p)) }
  for (const s of [...T.sprays, ...T.blades, ...T.hangs]) move(s.at.p)
}

/** Flame tongue: a cypress's scale spray, grown into two twisted tongues of tissue lit along their edges, licking upwards. */
export function flameTongue(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, turns = 0.6 + 0.8 * A
  begin(m, f, size, o)
  for (let j = 0; j < 2; j++) {
    const ph = o.tone * 6 + j * 2.1, c = v => [Math.sin(v * 3 + ph) * 0.1 * v, v * (1 - 0.15 * j), Math.cos(v * 2.3 + ph) * 0.07 * v]
    surface(m, ctx.k(2, 1), ctx.k(7, 4), (u, v) => { const x = (u - 0.5) * 2, w = 0.13 * Math.sin(Math.PI * (0.08 + 0.92 * v)) ** 0.6 * (1 - 0.45 * v), a = v * turns * TAU + ph, p = c(v); return [p[0] + Math.cos(a) * x * w, p[1], p[2] + Math.sin(a) * x * w] },
      { thin: true, paint: (u, v) => { const e = smooth(0.6, 1, Math.abs(u * 2 - 1)); sw(m, o, size, v); m.skin(0.7, 0.5).ink(blend(K.C.leaf(0.25 + 0.55 * v), pal.discAt(0.3 + 0.6 * v), A), 0.6 + 0.4 * v).glow(pal.glow, (e * 0.5 + smooth(0.8, 1, v) * 0.6) * (0.05 + 0.8 * A) * ctx.lit) } })
  }
}
