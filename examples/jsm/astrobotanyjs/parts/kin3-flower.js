// Kin3 flowers: the flowering species' own heads, Earthly at alien 0 and their own creatures at 1, and the gum's peeling bark.
import { add, cross, dirToWorld, GOLDEN, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { arc, arm3, AXIS, begin, rod, SHUT, blend, hex, L as on, lathe, local, petal, studs, sw, toward } from './kin3.js'

const peduncle = (ctx, m, o, size, len, w, ink) => rod(ctx, m, [[0, 0, 0], [0.012, len * 0.55, -0.01], [0, len, 0]], t => w * (1.2 - 0.35 * t), t => { sw(m, o, size, t * 0.15); m.skin(0.3, 0.4).ink(ink ?? ctx.pal.stemAt(0.7)).glow() })

/** Tulip cup: six tepals banded orange round a cone of carpels. Further gone it deepens into a goblet with a rim of nubs, and its carpels become feelers that arch over the rim. */
export function tulipCup(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, op = K.o, band = toward(hex('#ec7a1a'), pal.glow2, A, 0.05, 0.8), tep = toward(hex('#d8e49c'), pal.disc, A, 0.1, 0.8), base = 0.2
  const deep = 0.42 + 0.32 * A * (op.deep ?? 1), flare = 0.05 + 0.3 * A * (op.flare ?? 1)
  begin(m, f, size, o); peduncle(ctx, m, o, size, base, 0.035)
  lathe(ctx, m, AXIS, 8, 5, v => [0.09 * Math.sin(Math.PI * v) ** 0.7, base - 0.04 + 0.1 * v], () => { sw(m, o, size, 0.2); m.skin(0.4, 0.5).ink(blend(K.C.green, pal.stemAt(0.8), A)).glow() })
  for (let k = 0; k < 3; k++) petal(ctx, m, AXIS, k * TAU / 3 + 0.5, { r: v => 0.07 + v * 0.34, y: v => base + 0.03 + 0.1 * v - (0.12 + 0.14 * A) * v * v, w: v => 0.11 * Math.sin(Math.PI * Math.min(1, 0.12 + v)) ** 0.6, cup: -0.2, nv: 4 }, (u, v) => { sw(m, o, size, 0.2 + 0.25 * v); m.skin(0.55, 0.4).ink(blend(K.C.leaf(0.45), pal.rim, v * 0.35 * A), 0.8).glow() })
  const rT = v => 0.07 + (0.26 - 0.08 * A) * Math.sin(v * 1.55) + flare * smooth(0.6, 1, v), yT = v => base + 0.02 + deep * v, wT = v => (0.15 + 0.12 * A) * Math.sin(Math.PI * (0.1 + 0.85 * v)) ** 0.55, cup = 0.45 + 0.25 * A
  for (let k = 0; k < 6; k++) {
    const a = k * TAU / 6 + (k % 2) * 0.1, dr = (k % 2) * 0.015
    petal(ctx, m, AXIS, a, { r: v => rT(v) + dr, y: yT, w: wT, cup, ruffle: 0.05 * A, waves: 2.5, nu: 3, nv: 7 }, (u, v) => { sw(m, o, size, 0.25 + 0.55 * v); const b = smooth(0.1, 0.25, v) * smooth(0.55, 0.38, v); m.skin(0.78, 0.45).ink(blend(blend(tep, band, b * 0.9), pal.rim, smooth(0.78, 1, v) * (0.3 + 0.4 * A)), 0.75 + 0.25 * v).glow(pal.glow2, b * (0.08 + 0.55 * A) * ctx.lit) })
  }
  if (A > 0.25) { // the goblet's rim grows a crowd of nubs
    const list = [], per = Math.max(2, Math.round(ctx.count(6) * A))
    for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + (k % 2) * 0.1, c = Math.cos(a), s = Math.sin(a); for (let j = 0; j < per; j++) { const x = (j + 0.5) / per * 1.6 - 0.8, v = 0.97 - 0.12 * x * x, W = wT(v), R = rT(v) - cup * x * x * W * 0.5, Y = yT(v) + cup * x * x * W; list.push({ p: [c * R - s * x * W, Y, s * R + c * x * W], d: norm([c * 0.8 - s * x * 0.5, 1, s * 0.8 + c * x * 0.5]), s: 0.03 * (0.7 + 0.5 * A) }) } }
    studs(ctx, m, list, SHUT.nub, v => { sw(m, o, size, 0.85); m.skin(0.6, 0.7).ink(pal.nubAt(0.3 + 0.7 * v)).glow(pal.glow2, v * v * 0.6 * ctx.lit) })
  }
  if (A < 0.3) { // a green cone of carpels in a ring of stamens
    lathe(ctx, m, AXIS, 8, 5, v => [0.065 * (1 - v) ** 0.8 + 0.004 * (1 - v), base + 0.02 + 0.33 * v], v => { sw(m, o, size, 0.3 + 0.3 * v); m.skin(0.4, 0.5).ink(blend(hex('#c4cf66'), pal.disc, A)).glow(pal.glow, 0.08 * ctx.lit) })
    const list = []; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; list.push({ p: [Math.cos(a) * 0.07, base + 0.03, Math.sin(a) * 0.07], d: norm([Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45]), s: 0.07 }) }
    studs(ctx, m, list, SHUT.spine, v => { sw(m, o, size, 0.3 + 0.3 * v); m.skin(0.5, 0.5).ink(blend(hex('#e9c96a'), pal.tip, A)).glow(pal.glow2, v * 0.2 * ctx.lit) }, 3)
  } else {
    const n = Math.round(ctx.count(7 + 8 * A)), reach = (0.45 + 0.9 * A) * (op.reach ?? 1)
    for (let i = 0; i < n; i++) { const a = i * GOLDEN + o.tone * 7, r = 0.02 + 0.05 * ((i * 0.618) % 1), p = [Math.cos(a) * r, base + 0.04, Math.sin(a) * r], d = [Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45]; arm3(ctx, m, o, size, arc(p, d, reach * (0.75 + 0.5 * ((i * 0.37) % 1)), { n: 9, curl: -(0.1 + 0.12 * A), side: [-Math.sin(a), 0, Math.cos(a)], droop: 0.9, wob: 0.7, seed: i }), 0.03, { a0: 0.3, a1: 1, ink: t => blend(pal.discAt(0.55), pal.threadAt(t), smooth(0, 0.7, t)) }) }
  }
}

/** Trumpets: a knot of golden trumpets with crinkled mouths. Further gone they lengthen, their throats light up and their stamens stream out as feelers. */
export function trumpets(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, small = size < ctx.height * 0.025, n = (K.o.trumpets ?? 5) - (small ? 1 : 0), gold = toward(K.C.tip, pal.disc, A, 0.05, 0.8), throat = toward(hex('#b4501a'), pal.throat, A, 0.1, 0.7), top = 0.16
  begin(m, f, size, o); peduncle(ctx, m, o, size, top, 0.03)
  lathe(ctx, m, AXIS, 7, 4, v => [0.06 * Math.sin(Math.PI * v) ** 0.6, top - 0.04 + 0.09 * v], () => { sw(m, o, size, 0.15); m.skin(0.4, 0.4).ink(blend(hex('#7d6a2a'), pal.stemAt(0.8), A)).glow() })
  for (let i = 0; i < n; i++) {
    const a = i * GOLDEN + o.tone * 5, d = norm([Math.cos(a), 0.3 + 0.6 * ((i * 0.618) % 1), Math.sin(a)]), sf = local([0, top, 0], d), len = (0.5 + 0.55 * A) * (0.85 + 0.3 * ((i * 0.37) % 1)), a0 = 0.15
    const rC = v => 0.03 + 0.035 * v + 0.15 * v ** 3, mouth = rC(1)
    lathe(ctx, m, sf, small ? 6 : 8, small ? 3 : 5, v => [rC(v), v * len], v => { sw(m, o, size, a0 + 0.55 * v); m.skin(0.8, 0.45).ink(blend(throat, gold, smooth(0, 0.6, v)), 0.6 + 0.4 * v).glow(pal.glow2, (1 - v) * (0.04 + 0.45 * A) * ctx.lit) }, { thin: true })
    for (let k = 0; k < 5; k++) petal(ctx, m, sf, k * TAU / 5 + a, { r: v => mouth * 0.92 + v * (0.19 + 0.12 * A), y: v => len + v * 0.05 - v * v * (0.04 + 0.18 * A), w: v => 0.12 * Math.sin(Math.PI * (0.14 + 0.86 * v)) ** 0.55, cup: -0.15, ruffle: 0.03 + 0.09 * A, waves: 2 + 2 * A, nu: small ? 2 : 3, nv: small ? 2 : 4 }, (u, v) => { sw(m, o, size, a0 + 0.55 + 0.15 * v); m.skin(0.82, 0.45).ink(blend(gold, pal.rim, v * (0.15 + 0.5 * A)), 0.85).glow(pal.glow2, smooth(0.8, 1, v) * 0.45 * A * ctx.lit) })
    const k = A > 0.3 && !small ? 3 : 2
    for (let j = 0; j < k; j++) { const b = j / k * TAU + a, p = on(sf, [Math.cos(b) * 0.02, len * 0.3, Math.sin(b) * 0.02]), dd = norm(add(d, mul(dirToWorld(sf, [Math.cos(b), 0, Math.sin(b)]), 0.12))); arm3(ctx, m, o, size, arc(p, dd, len * (0.75 + 1.1 * A), { n: A > 0.3 ? (small ? 5 : 9) : 3, droop: 0.6 * A, wob: 0.7 * A, seed: i * 3 + j }), small ? 0.016 : 0.011, { a0: a0 + 0.2, a1: 1, glow: 0.3 + A, bead: small && A < 0.4 ? 0 : 1.7, sides: small ? 3 : 5 }) }
  }
}

/** Gum umbel: a few capped buds on a stalk; the caps fall and puffs of stamens burst out. Further gone the puffs open into spheres of long lit threads. */
export function gumUmbel(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, n = K.o.buds ?? 7, cupC = toward(hex('#7f8f5e'), pal.stemAt(0.85), A, 0.1, 0.7), cream = toward(hex('#f1ead0'), pal.thread, A, 0.05, 0.8), capC = toward(hex('#c7a264'), pal.disc, A, 0.1, 0.8)
  const top = [0, 0.22, 0], open = 0.35 + 0.55 * A, reach = (0.13 + 0.6 * A) * (K.o.reach ?? 1)
  begin(m, f, size, o); peduncle(ctx, m, o, size, 0.22, 0.025)
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + o.tone * 3, d = norm([Math.cos(a) * 0.85, 1, Math.sin(a) * 0.85]), q = add(top, mul(d, 0.13)), sf = local(q, d)
    rod(ctx, m, [top, q], () => 0.014, () => { sw(m, o, size, 0.2); m.skin(0.3, 0.4).ink(cupC).glow() }, { sides: 3 })
    lathe(ctx, m, sf, 7, 4, v => v < 0.75 ? [0.075 * Math.sin(v / 0.75 * Math.PI * 0.5) ** 0.7, 0.13 * v / 0.75] : [0.075 * (1 - v) / 0.25, 0.13], () => { sw(m, o, size, 0.3); m.skin(0.3, 0.45).ink(cupC).glow() })
    if ((i * 0.618 + o.tone) % 1 > open) { // still capped: a dome drawn out into a beak, glassy and lit further gone
      lathe(ctx, m, sf, 7, 5, v => [0.078 * Math.cos(v * Math.PI / 2) ** 0.7, 0.12 + 0.17 * v ** 1.3], v => { sw(m, o, size, 0.35 + 0.1 * v); m.skin(0.4 + 0.5 * A, 0.7).ink(capC).glow(pal.glow2, A * (0.2 + 0.6 * v) * ctx.lit) })
      continue
    }
    const k = Math.round(ctx.count(size < ctx.height * 0.025 ? 8 : 14) * (0.7 + 0.8 * A))
    for (let j = 0; j < k; j++) {
      const az = j * GOLDEN + a, pol = Math.acos(1 - 1.25 * (j + 0.5) / k), dl = [Math.sin(pol) * Math.cos(az), Math.cos(pol), Math.sin(pol) * Math.sin(az)], dir = dirToWorld(sf, dl), p = on(sf, [dl[0] * 0.05, 0.125, dl[2] * 0.05]), len = reach * (0.8 + 0.4 * ((j * 0.37) % 1))
      const tip = mad(p, dir, len)
      turned(m, p, dir, len, [[0, -0.02], [0.025, 0], [0.014, 0.5], [0.007, 1]], { sides: 3, paint: v => { sw(m, o, size, 0.4 + 0.6 * v); m.skin(0.6, 0.5).ink(blend(cream, pal.threadAt(v), A * 0.6)).glow(pal.glow, v * v * 0.35 * A * ctx.lit) } })
      turned(m, tip, dir, 0.016 + 0.01 * A, PROFILES.ball, { sides: 3, paint: () => { sw(m, o, size, 1); m.skin(0.7, 0.8).ink(blend(hex('#e8c34a'), pal.tip, A)).glow(pal.glow2, (0.15 + 0.75 * A) * ctx.lit) } })
    }
  }
}

/** The gum's bark peeling in ribbons: short curls on Earth, long lit streamers that sway from the trunk further gone. */
export function gumRibbons(K) {
  const { ctx, m, T, A, H, pal, C } = K, rng = ctx.fork('ribbons').rng, n = Math.round(ctx.count(8 + 34 * A)), big = T.limbs.filter(l => !l.kind && (l.depth === 0 || l.leader || (l.depth === 1 && l.nodes[0].r > H * 0.008)))
  const fresh = toward(hex('#d98a5a'), pal.disc, A, 0.1, 0.8), old = toward(C.bark, pal.stemAt(0.5), A, 0.2, 0.6)
  for (let i = 0; i < n && big.length; i++) {
    const l = big[Math.floor(rng.next() ** 0.6 * big.length)], N = l.nodes.length, t = rng.range(0.12, 0.8), j = Math.min(N - 2, Math.floor(t * (N - 1))), q = l.nodes[j], ax = norm(sub(l.nodes[j + 1].p, q.p)), s0 = perp(ax), a = rng.range(0, TAU)
    const out = norm(add(mul(s0, Math.cos(a)), mul(cross(ax, s0), Math.sin(a)))), p = mad(q.p, out, q.r * 0.92), len = H * (0.015 + 0.06 * A) * rng.range(0.6, 1.3), w = Math.max(q.r * 0.5, H * 0.006), side = norm(cross(ax, out)), ph = rng.next()
    const path = arc(p, norm(add(mul(ax, -0.6), mul(out, 0.35 + 0.3 * A))), len, { n: 6, curl: 0.25 + 0.3 * A, side, droop: 1.2, seed: i })
    m.at(); m.bind(q.flex, q.phase); m.anchor(p, norm(sub(path[6], p)))
    surface(m, 1, ctx.k(6, 3), (u, v) => { const k = Math.round(v * 6), c = path[k], tw = Math.sin(v * 3 + ph * 6) * 0.6; return mad(c, norm(add(side, mul(out, tw))), (u - 0.5) * w * (1 - 0.55 * v)) }, { thin: true, paint: (u, v) => { const e = smooth(0.7, 1, Math.abs(u * 2 - 1)); m.flex(len * 0.22, v, ph).skin(0.45, 0.35).ink(blend(old, fresh, 0.35 + 0.5 * v), 0.7 + 0.3 * v).glow(pal.glow, (e * 0.5 + v * v * 0.3) * A * ctx.lit) } })
  }
  m.at()
}
