// Kin3 trunks, palms and the rest: silk floss thorns and floss, bee combs, palm knobs, date strands, suckers and aloe candles.
import { add, clamp, cross, GOLDEN, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { arc, arm3, AXIS, begin, blend, feet, hex, lathe, local, L as on, petal, rod, SHUT, studs, sw, toward } from './kin3.js'

const stalk = (ctx, m, o, size, len, w, ink) => rod(ctx, m, [[0, 0, 0], [0.01, len * 0.5, 0], [0, len, 0]], t => w * (1.2 - 0.3 * t), t => { sw(m, o, size, 0.1 * t); m.skin(0.3, 0.4).ink(ink ?? ctx.pal.stemAt(0.6)).glow() })
/** A point on the bark of limb l at fraction t and angle a: { p, out, q } (q the node there). */
function onBark(l, t, a) { const N = l.nodes.length, j = Math.min(N - 2, Math.floor(t * (N - 1))), q = l.nodes[j], ax = norm(sub(l.nodes[j + 1].p, q.p)), e1 = perp(ax), out = norm(add(mul(e1, Math.cos(a)), mul(cross(ax, e1), Math.sin(a)))); return { p: mad(q.p, out, q.r * 0.9), out, q, ax } }

/** Floss pod: a green pod that splits and lets out its silk. Further gone the silk streams out in long lit threads that drift on their own. */
export function flossPod(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, split = 0.3 + 0.7 * A, green = toward(hex('#5e7a3a'), pal.stemAt(0.7), A, 0.1, 0.7), silk = toward(hex('#f4f0e8'), pal.thread, A, 0.05, 0.7)
  begin(m, f, size, o); stalk(ctx, m, o, size, 0.12, 0.035, green)
  for (let k = 0; k < 5; k++) petal(ctx, m, AXIS, k / 5 * TAU + o.tone, { r: v => 0.04 + 0.2 * Math.sin(Math.PI * v * 0.9) * (1 + split * v * 0.8), y: v => 0.12 + v * 0.75 * (1 - 0.35 * split * v), w: v => 0.14 * Math.sin(Math.PI * (0.1 + 0.85 * v)) ** 0.6, cup: 0.5, nv: 5 }, (u, v) => { sw(m, o, size, 0.15 + 0.5 * v); m.skin(0.35, 0.5).ink(blend(green, pal.rim, v * 0.3 * A), 0.6 + 0.4 * v).glow() })
  const n = Math.round(ctx.count(16) * (0.5 + 0.9 * A)) + 4
  for (let i = 0; i < n; i++) { const a = i * GOLDEN + o.tone * 3, up = 1 - (i + 0.5) / n * 0.9, d = norm([Math.cos(a) * (1 - up), up + 0.3, Math.sin(a) * (1 - up)]); arm3(ctx, m, o, size, arc([Math.cos(a) * 0.04, 0.45, Math.sin(a) * 0.04], d, (0.35 + 1.3 * A) * (0.7 + 0.5 * ((i * 0.37) % 1)), { n: A > 0.3 ? 8 : 4, wob: 1.2, droop: 0.6, seed: i + o.tone * 9 }), 0.012, { a0: 0.4, a1: 1, ink: t => blend(silk, pal.threadAt(t), t * A), bead: A > 0.5 ? 1.5 : 0, glow: 0.5 + A, sides: 3 }) }
}
/** Floss flower: five pink straps curled back round a long column of stamens. Further gone the straps clear and light along their veins and the column becomes a tuft of feelers. */
export function flossFlower(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, pink = toward(K.C.tip, pal.disc, A, 0.05, 0.8), cream = toward(hex('#f2ead2'), pal.throat, A, 0.1, 0.6)
  begin(m, f, size, o); stalk(ctx, m, o, size, 0.12, 0.03)
  lathe(ctx, m, AXIS, 8, 3, v => [0.07 * Math.sin(Math.PI * v) ** 0.6, 0.08 + 0.1 * v], () => { sw(m, o, size, 0.12); m.skin(0.4, 0.4).ink(pal.stemAt(0.8)).glow() })
  for (let k = 0; k < 5; k++) petal(ctx, m, AXIS, k / 5 * TAU + o.tone, { r: v => 0.05 + 0.45 * v, y: v => 0.16 + 0.3 * v - (0.25 + 0.15 * A) * v * v, w: v => 0.1 * Math.sin(Math.PI * (0.1 + 0.85 * v)) ** 0.5, cup: 0.2, ruffle: 0.04 + 0.05 * A, waves: 3, nv: 5 }, (u, v) => { const vein = Math.exp(-((u - 0.5) ** 2) * 60); sw(m, o, size, 0.2 + 0.6 * v); m.skin(0.75 + 0.2 * A, 0.45).ink(blend(cream, pink, smooth(0.05, 0.35, v)), 0.7 + 0.3 * v).glow(pal.glow2, vein * (0.03 + 0.6 * A) * ctx.lit) })
  const k = A > 0.3 ? Math.round(ctx.count(6) + 4 * A) : 5
  for (let i = 0; i < k; i++) { const a = i / k * TAU; arm3(ctx, m, o, size, arc([Math.cos(a) * 0.02, 0.16, Math.sin(a) * 0.02], [Math.cos(a) * 0.15, 1, Math.sin(a) * 0.15], 0.45 + 0.8 * A, { n: A > 0.3 ? 7 : 3, curl: -0.1 * A, side: [-Math.sin(a), 0, Math.cos(a)], wob: 0.5 * A, seed: i }), 0.015, { a0: 0.2, a1: 1, ink: t => blend(cream, pal.threadAt(t), A), bead: 1.6, sides: 3 }) }
}
/** Silk floss prickles: cones studding the green bottle trunk; further gone, a dense carpet of them, lit at the tips. */
export function trunkThorns(K) {
  const { ctx, m, T, A, H, pal, C } = K, rng = ctx.fork('thorns').rng, n = Math.round(ctx.count(50 + 220 * A)), big = T.limbs.filter(l => !l.kind && (l.depth === 0 || (l.depth === 1 && l.nodes[0].r > H * 0.01)))
  const wood = toward(blend(C.bark, hex('#6a7a4a'), 0.3), pal.stemAt(0.4), A, 0.1, 0.7)
  for (let i = 0; i < n && big.length; i++) {
    const l = big[i % 4 === 3 && big.length > 1 ? 1 + Math.floor(rng.next() * (big.length - 1)) : 0], b = onBark(l, rng.range(0.02, 0.8) ** 0.8, rng.range(0, TAU)), s = Math.max(b.q.r * rng.range(0.15, 0.32), H * 0.003) * (1 + 0.5 * A)
    m.at().bind(b.q.flex, b.q.phase); m.root(b.p, b.out, true)
    turned(m, mad(b.p, b.out, -s * 0.2), norm(add(b.out, mul(b.ax, 0.15))), s, [[0, -0.05], [0.6, 0], [0.45, 0.5], [0.15, 1.3], [0, 1.6]], { sides: 5, paint: t => m.flex(0).skin(0.3, 0.5).ink(blend(wood, pal.nubAt(0.4 + 0.6 * t), smooth(0.4, 1, t) * (0.2 + 0.6 * A)), 0.5 + 0.5 * t).glow(pal.glow2, smooth(0.7, 1, t) * A * 0.8 * ctx.lit) })
  }
  m.at()
}

/** Bee comb: a slab of hexagonal cells hanging under a limb. Further gone the cells fill with amber light that throbs like a hive. */
export function combNest(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, wax = toward(hex('#b8862e'), pal.disc, A, 0.1, 0.75), amber = toward(hex('#ffb22e'), pal.glow2, A, 0.2, 0.7)
  // Distance to the nearest cell centre on a hexagonal lattice, in cells: 0 in the middle, about 0.5 on a wall.
  const hexd = (x, y) => { const qx = x / 0.075, qy = y / 0.075, r = Math.round(qy / 0.866), ox = (r & 1) * 0.5, dx = qx - Math.round(qx - ox) - ox, dy = qy - r * 0.866; let d = Math.hypot(dx, dy); for (const [a, b] of [[0.5, 0.866], [-0.5, 0.866], [0.5, -0.866], [-0.5, -0.866], [1, 0], [-1, 0]]) d = Math.min(d, Math.hypot(dx - a, dy - b)); return d }
  const prof = v => [0.5 * Math.sin(Math.PI * Math.min(1, 0.1 + v * 0.9)) ** 0.6 * (1 - 0.25 * v), 0.04 + v * 1.05]
  begin(m, f, size, o)
  lathe(ctx, m, AXIS, 18, 12, prof, (v, u) => { const a = u * TAU, [r, y] = prof(v), d = hexd(Math.cos(a) * r, y), cell = smooth(0.46, 0.32, d); sw(m, o, size, 0.1 + 0.6 * v); m.skin(0.45, 0.7).ink(blend(wax, pal.rim, (1 - cell) * 0.3), 0.55 + 0.45 * (1 - cell * 0.5)).glow(pal.glow2, cell * (0.03 + 0.8 * A) * ctx.lit) },
    { section: (a, v) => { const [r, y] = prof(v), d = hexd(Math.cos(a) * r, y); return (1 / Math.hypot(Math.cos(a), Math.sin(a) / 0.28)) * (1 - 0.06 * smooth(0.46, 0.32, d)) } })
}

/** Palm knobs: the diamond scars where old fronds fell, swollen into studs all over the trunk; lit at their tips further gone. */
export function palmKnobs(K) {
  const { ctx, m, T, A, H, pal, C } = K, trunk = T.trunk, rows = Math.round(ctx.count(22)), per = Math.round(ctx.sides(9) + 3 * A), top = 0.93
  const wood = toward(blend(C.bark, hex('#8a6a46'), 0.4), pal.stemAt(0.5), A, 0.1, 0.7)
  for (let r = 0; r < rows; r++) for (let k = 0; k < per; k++) {
    const t = 0.06 + (top - 0.06) * (r + 0.5) / rows, a = (k + (r % 2) * 0.5) / per * TAU, b = onBark(trunk, t, a), s = b.q.r * (0.32 + 0.2 * A) * (0.85 + 0.3 * Math.sin(r * 3 + k)), grow = smooth(0.1, 0.8, t)
    m.at().bind(b.q.flex, b.q.phase); m.root(b.p, b.out, true)
    turned(m, mad(b.p, b.out, -s * 0.25), b.out, s * (0.6 + 0.4 * grow), [[0, -0.1], [1, 0], [0.95, 0.25], [0.55, 0.45 + 0.4 * A], [0, 0.55 + 0.5 * A]], { sides: 4, section: q => 1 + 0.25 * Math.cos(q * 2), paint: v => m.flex(0).skin(0.3, 0.4).ink(blend(wood, pal.nubAt(0.3 + 0.6 * v), v * (0.15 + 0.6 * A)), 0.5 + 0.5 * v).glow(pal.glow2, smooth(0.6, 1, v) * A * 0.75 * ctx.lit) })
  }
  m.at()
}
/** Date strands: from under the crown, stalks arch out and hang heavy with fruit; further gone, cascades of lit beads. bunch: dense clusters instead of open strands. */
export function dateStrands(K, { bunch = false } = {}) {
  const { ctx, m, T, A, H, pal, C } = K, rng = ctx.fork('dates').rng, crowns = T.leaders.map(l => l.nodes[l.nodes.length - 1]), n = Math.round(ctx.count(bunch ? 4 : 6) * (0.6 + 0.6 * A)) + 2
  const fruit = toward(bunch ? hex('#8a4a1e') : hex('#e88a1e'), pal.tip, A, 0.05, 0.8)
  for (const top of crowns) for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rng.range(0, 1), out = [Math.cos(a), 0, Math.sin(a)], o = mad(top.p, out, top.r * 0.7), L = H * (bunch ? 0.08 : 0.12) * rng.range(0.8, 1.2) * (1 + 0.5 * A), ph = rng.next()
    const path = arc(o, norm(add(out, [0, -0.2, 0])), L, { n: 7, droop: 2.4, seed: i }), opts = { sway: L * 0.25, phase: ph }, size = L
    const mark = [m.n, m.solid.length, m.veil.length, m.clear.length]
    m.at().bind(top.flex, top.phase); m.anchor(o, [0, -1, 0]); m.held = true
    // the strand is a stem, so the fruit riding it beat about their own stalks, not about the crown
    tube(m, path, { sides: ctx.sides(5), keepRoot: true, cap: 'point', radius: t => H * 0.004 * (1.2 - 0.7 * t), paint: t => { const q = path[Math.round(t * 7)]; m.root(q, norm(sub(path[Math.min(7, Math.round(t * 7) + 1)], path[Math.max(0, Math.round(t * 7) - 1)])), false).flex(L * 0.25, t, ph).skin(0.3, 0.4).ink(blend(toward(hex('#d8a040'), pal.stemAt(0.8), A), pal.threadAt(t), A * 0.5)).glow(pal.glow, t * A * 0.3 * ctx.lit) } })
    const k = Math.round(ctx.count(bunch ? 26 : 16) * (0.7 + 0.6 * A))
    for (let j = 0; j < k; j++) {
      const t = bunch ? 0.45 + 0.55 * (j / k) : 0.3 + 0.7 * j / k, f = t * 7, q = mad(path[Math.floor(f)], sub(path[Math.min(7, Math.floor(f) + 1)], path[Math.floor(f)]), f - Math.floor(f)), sp = H * (bunch ? 0.007 : 0.005) * (1 + 0.6 * A), d = norm([Math.cos(j * GOLDEN), -0.6, Math.sin(j * GOLDEN)]), p = mad(q, d, sp * ((j * 0.37) % 1)), s = H * (bunch ? 0.006 : 0.004) * (1 + 0.6 * A)
      turned(m, p, norm(add(d, [0, -1, 0])), s, bunch ? SHUT.drop : PROFILES.ball, { sides: ctx.sides(6), paint: v => { m.flex(L * 0.25, t, ph).skin(A > 0.4 ? 0.85 : 0.4, 0.9, 0.15 * A).ink(blend(fruit, pal.rim, v * 0.3 * A), 0.65 + 0.35 * v).glow(j % 3 ? pal.glow : pal.glow2, (0.03 + 0.7 * A * (j % 2 ? 0.6 : 1)) * ctx.lit) } })
    }
    m.held = false; m.at(); feet(m, mark, o)
  }
}
/** Suckers: young palms at the foot, a short stem and a rosette of blades; further gone they lean and search like animals at their mother's feet. */
export function suckers(K) {
  const { ctx, m, T, A, H, pal, C } = K, rng = ctx.fork('suckers').rng, foot = T.trunk.nodes[0], n = 2 + Math.round(rng.next() * 2 + 2 * A)
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rng.range(0, 1), d = foot.r * rng.range(1.1, 1.8), base = [Math.cos(a) * d, 0, Math.sin(a) * d], h = H * rng.range(0.04, 0.09) * (1 + 0.4 * A), lean = norm([Math.cos(a) * (0.3 + 0.4 * A), 1, Math.sin(a) * (0.3 + 0.4 * A)]), top = mad(base, lean, h), ph = rng.next()
    const spine = [mad(base, [0, -1, 0], h * 0.1), base, mad(base, lean, h * 0.5), top]
    m.at().bind(0.05, ph); m.held = true; rod(ctx, m, spine, t => H * 0.01 * (1.3 - 0.5 * t), (t, a, p) => { m.root(mad(base, lean, h * t), lean, false).flex(0).skin(0.3, 0.4).ink(blend(C.bark, pal.stemAt(0.3 + 0.4 * t), 0.3 + 0.6 * A)).glow() }, { sides: 7 }); m.held = false
    for (let k = 0, nk = ctx.count(9); k < nk; k++) {
      const b = k * GOLDEN + a, dd = norm([Math.cos(b) * 0.8, 0.9 - 0.25 * (k % 3), Math.sin(b) * 0.8]), L = h * rng.range(0.8, 1.3), side = norm(cross(dd, [0, 1, 0])), pts = arc(top, dd, L, { n: 5, droop: 1.2, seed: k })
      m.at(); m.anchor(top, dd)
      surface(m, 1, ctx.k(5, 3), (u, v) => { const p = pts[Math.round(v * 5)]; return mad(p, side, (u - 0.5) * L * 0.12 * (1 - v * 0.8)) }, { thin: true, paint: (u, v) => m.flex(L * 0.4, 0.5 + 0.5 * v, ph).skin(0.6, 0.45).ink(C.leaf(0.25 + 0.6 * v), 0.6 + 0.4 * v).glow(pal.glow, smooth(0.8, 1, v) * A * 0.6 * ctx.lit) })
    }
    m.at()
  }
}
/** Aloe candles: from the heart of each rosette a branched stalk of yellow tubular flowers. Further gone they rise as tall candelabra of lit beads. */
export function aloeCandles(K) {
  const { ctx, m, T, A, H, pal, C } = K, seen = new Map()
  for (const b of T.blades) if (b.rosette) { const k = b.at.p.map(x => x.toFixed(3)).join(); if (!seen.has(k)) seen.set(k, b.at) }
  const spots = [...seen.values()], yellow = toward(hex('#f2c22a'), pal.disc, A, 0.05, 0.8), share = 0.35 + 0.6 * A
  spots.forEach((at, i) => {
    if (((i * 0.618) % 1) > share) return
    const h = H * (0.08 + 0.1 * A), base = at.p, n = 2 + (i % 3), ph = (i * 0.37) % 1
    const mark = [m.n, m.solid.length, m.veil.length, m.clear.length]
    m.at().bind(at.flex, at.phase); m.anchor(base, [0, 1, 0]); m.held = true
    const stem = [base, add(base, [0, h * 0.18, 0]), add(base, [0, h * 0.35, 0])]; rod(ctx, m, stem, t => H * 0.005 * (1.2 - 0.3 * t), t => m.root(add(base, [0, h * 0.35 * t, 0]), [0, 1, 0], false).flex(h * 0.15, t * 0.4, ph).skin(0.3, 0.4).ink(pal.stemAt(0.7)).glow(), { sides: 5 })
    for (let j = 0; j < n; j++) {
      const a = j / n * TAU + i, d = norm([Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5]), path = arc(stem[1], d, h * 0.7, { n: 6, lift: 0.5, seed: j })
      rod(ctx, m, path, t => H * 0.003 * (1.2 - 0.6 * t), t => m.root(path[Math.round(t * 6)], d, false).flex(h * 0.15, 0.4 + 0.6 * t, ph).skin(0.3, 0.4).ink(pal.stemAt(0.8)).glow(), { sides: 4, cap: 'point' })
      const k = Math.round(ctx.count(14) * (0.7 + 0.6 * A))
      for (let q = 0; q < k; q++) { const t = 0.35 + 0.65 * q / k, f = t * 6, p = mad(path[Math.floor(f)], sub(path[Math.min(6, Math.floor(f) + 1)], path[Math.floor(f)]), f - Math.floor(f)), e = norm([Math.cos(q * GOLDEN), -0.5 + A, Math.sin(q * GOLDEN)]); turned(m, p, e, H * 0.006 * (1 + 0.5 * A), A > 0.4 ? PROFILES.ball : SHUT.spine, { sides: 4, paint: v => m.flex(h * 0.15, 0.4 + 0.6 * t, ph).skin(0.6, 0.7).ink(blend(yellow, pal.tip, v * A)).glow(pal.glow2, (0.05 + 0.8 * A) * (q % 2 ? 0.5 : 1) * ctx.lit) }) }
    }
    m.held = false; m.at(); feet(m, mark, base)
  })
}
