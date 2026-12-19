// Kin3 cones: one spiral of scales over a turned body, shaped and turned alien differently for each conifer.
import { add, clamp, cross, dot, GOLDEN, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { cells, fbm } from '../core/noise.js'
import { surface, turned } from '../core/shapes.js'
import { arc, arm3, AXIS, begin, blend, hex, lathe, local, L as on, petal, rod, SHUT, studs, sw, toward } from './kin3.js'

/**
 * Scales on the golden spiral over a body prof(v) -> [r, y] (v 0 foot .. 1 top). Each is a cupped plate that lies along the body at
 * open 0 and stands out from it at open pi/2. bend(v) -> [x, z] curves the whole cone. paint(v, u, w, i): u across, w along the scale.
 */
function scales(ctx, m, { n, prof, open, len, wide, cup = 0.35, from = 0.06, to = 0.96, bend, nu = 2, nv = 2 }, paint) {
  const at = v => { const [r, y] = prof(v), b = bend ? bend(v) : [0, 0]; return { r, c: [b[0], y, b[1]] } }
  for (let i = 0; i < n; i++) {
    const v = mix(from, to, (i + 0.5) / n), a = i * GOLDEN, A0 = at(v), A1 = at(Math.min(1, v + 0.02)), out = [Math.cos(a), 0, Math.sin(a)]
    const base = add(A0.c, mul(out, A0.r)), tv = norm(sub(add(A1.c, mul(out, A1.r)), base)), nrm = norm(sub(out, mul(tv, dot(out, tv)))), op = open(v, i)
    const dir = norm(add(mul(tv, Math.cos(op)), mul(nrm, Math.sin(op)))), side = norm(cross(nrm, tv)), face = norm(cross(dir, side)), Lw = len(v, i), W = wide(v, i)
    surface(m, ctx.k(nu, 1), ctx.k(nv, 1), (u, w) => { const x = (u - 0.5) * 2, ww = W * Math.sin(Math.PI * (0.22 + 0.7 * w)) ** 0.5; return add(add(base, mul(dir, w * Lw)), add(mul(side, x * ww), mul(face, -cup * x * x * ww))) }, { thin: true, paint: (u, w) => paint(v, u, w, i) })
  }
}
/** The body under the scales: dark wood on Earth, lit seeds glowing through the gaps further gone. */
function core(ctx, m, o, size, prof, A, { k = 0.82, glow = 1 } = {}) {
  const pal = ctx.pal
  lathe(ctx, m, AXIS, 8, 8, v => { const [r, y] = prof(v); return [r * k * (v > 0.02 && v < 0.98 ? 1 : 0), y] }, (v, u) => { sw(m, o, size, 0.2 + 0.7 * v); m.skin(0.4, 0.5).ink(blend(pal.stemAt(0.3), pal.throat, A * 0.6)).glow(pal.glow2, A * glow * (0.4 + 0.4 * Math.sin(u * TAU * 5 + v * 9) ** 2) * ctx.lit) })
}
const woodC = (K, A, t = 0.5) => toward(blend(K.C.bark, hex('#8a5a32'), 0.5), K.pal.stemAt(0.55 + t * 0.4), A, 0.1, 0.75)

/** Barrel cone: upright on the limb, flat-topped, scales pressed tight. Further gone the scales stand out in rings like gills over a lit core. */
export function cedarBarrel(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, prof = v => [0.3 * Math.sin(Math.PI * Math.min(1, v * 1.25)) ** 0.25 * (1 - 0.15 * v), 0.08 + v * 1.05], wood = woodC(K, A)
  begin(m, f, size, o); rod(ctx, m, [[0, 0, 0], [0, 0.1, 0]], () => 0.08, () => { sw(m, o, size, 0.05); m.skin(0.3, 0.4).ink(wood).glow() })
  core(ctx, m, o, size, prof, A)
  const n = ctx.count(size > ctx.height * 0.03 ? 90 : 46)
  scales(ctx, m, { n, prof, open: v => 0.12 + A * (0.6 + 0.6 * Math.sin(v * 14)) * (K.o.gill ?? 1), len: v => 0.16 + 0.06 * A, wide: () => 0.11, cup: 0.5 }, (v, u, w) => { sw(m, o, size, 0.2 + 0.7 * v); m.skin(0.35 + 0.4 * A, 0.5).ink(blend(wood, pal.rim, w * w * A * 0.8), 0.6 + 0.4 * w).glow(pal.glow, smooth(0.6, 1, w) * A * 0.5 * ctx.lit) })
  // the flat crown of the barrel, dimpled; further gone a ring of short feelers round it
  lathe(ctx, m, AXIS, 10, 3, v => [0.27 * (1 - v), 1.12 - 0.05 * Math.sin(Math.PI * v)], () => { sw(m, o, size, 0.95); m.skin(0.4, 0.5).ink(blend(wood, pal.discAt(0.6), A)).glow(pal.glow2, A * 0.4 * ctx.lit) }, { thin: true })
  if (A > 0.4) { const k = Math.round(ctx.count(9) * A); for (let i = 0; i < k; i++) { const a = i / k * TAU; arm3(ctx, m, o, size, arc([Math.cos(a) * 0.22, 1.12, Math.sin(a) * 0.22], [Math.cos(a), 1.4, Math.sin(a)], 0.25 + 0.5 * A, { n: 6, curl: -0.2, side: [-Math.sin(a), 0, Math.cos(a)], seed: i }), 0.025, { a0: 0.9, a1: 1 }) } }
}

/** Douglas cone: hanging, with a three-pointed bract poking out from under every scale. Further gone the bracts grow into forked tails that trail and search. */
export function forkCone(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, prof = v => [0.24 * Math.sin(Math.PI * v) ** 0.75, 0.12 + v * 0.95], wood = woodC(K, A, 0.3), bract = toward(hex('#b9a77a'), pal.threadAt(0.4), A, 0.1, 0.8)
  begin(m, f, size, o); rod(ctx, m, [[0, 0, 0], [0, 0.14, 0]], () => 0.04, () => { sw(m, o, size, 0.05); m.skin(0.3, 0.4).ink(wood).glow() })
  core(ctx, m, o, size, prof, A)
  const n = ctx.count(size > ctx.height * 0.03 ? 56 : 30), tails = []
  scales(ctx, m, { n, prof, open: v => 0.35 + 0.25 * A, len: () => 0.17, wide: () => 0.12, cup: 0.4 }, (v, u, w) => { sw(m, o, size, 0.2 + 0.6 * v); m.skin(0.3, 0.45).ink(wood, 0.6 + 0.4 * w).glow() })
  for (let i = 0; i < n; i++) { // the bracts: a trident from under each scale
    const v = mix(0.06, 0.96, (i + 0.5) / n), a = i * GOLDEN + 0.15, [r, y] = prof(v), out = [Math.cos(a), 0, Math.sin(a)], base = add([0, y, 0], mul(out, r * 0.9)), dir = norm(add(mul(out, 0.9), [0, 0.75, 0])), side = [-Math.sin(a), 0, Math.cos(a)]
    const long = A > 0.35 && i % 3 === 0, Lb = long ? 0.4 + 1.3 * A * (K.o.reach ?? 1) : 0.22
    for (const s of [-1, 0, 1]) { const d = norm(add(dir, mul(side, s * 0.35))); if (long && s === 0) tails.push({ p: base, d }); else turned(m, base, d, Lb * 0.9, [[0, -0.02], [0.05, 0], [0.025, 0.6], [0, 1]], { sides: 3, paint: t => { sw(m, o, size, 0.3 + 0.5 * v); m.skin(0.5, 0.4).ink(bract).glow(pal.glow, t * A * 0.3 * ctx.lit) } }) }
  }
  for (const [i, t] of tails.entries()) arm3(ctx, m, o, size, arc(t.p, t.d, 0.4 + 1.3 * A * (K.o.reach ?? 1), { n: 8, lift: 1.4, wob: 0.8, seed: i * 1.3 }), 0.03, { a0: 0.5, a1: 1, ink: v => blend(bract, pal.threadAt(v), v) })
}

/** White pine cone: long, slender and curved, each scale tipped with resin. Further gone the scales open wide over lit seeds and the resin glows. */
export function longCone(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, curve = K.o.curve ?? 0.25, prof = v => [0.11 * Math.sin(Math.PI * Math.min(1, v * 1.1 + 0.05)) ** 0.6, 0.1 + v * 1.1], bend = v => [curve * v * v, 0], wood = woodC(K, A, 0.4)
  begin(m, f, size, o); rod(ctx, m, [[0, 0, 0], [0, 0.12, 0]], () => 0.03, () => { sw(m, o, size, 0.05); m.skin(0.3, 0.4).ink(wood).glow() })
  rod(ctx, m, Array.from({ length: 7 }, (_, i) => { const v = i / 6, [, y] = prof(v), b = bend(v); return [b[0], y, b[1]] }), t => 0.08 * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.05)) ** 0.5 + 0.01, t => { sw(m, o, size, 0.1 + 0.85 * t); m.skin(0.4, 0.5).ink(blend(pal.stemAt(0.3), pal.throat, A * 0.6)).glow(pal.glow2, A * 0.6 * ctx.lit) }, { sides: 6 })
  const n = ctx.count(size > ctx.height * 0.03 ? 64 : 34)
  scales(ctx, m, { n, prof, bend, open: v => 0.3 + 0.9 * A * smooth(0, 0.5, v), len: () => 0.14, wide: () => 0.07, cup: 0.3 }, (v, u, w) => { sw(m, o, size, 0.15 + 0.8 * v); const tip = smooth(0.75, 1, w); m.skin(0.35 + 0.5 * tip, 0.6 + 0.3 * tip).ink(blend(wood, blend(hex('#f2efe6'), pal.tip, A), tip * 0.8), 0.6 + 0.4 * w).glow(pal.glow2, tip * (0.05 + 0.75 * A) * ctx.lit) })
}

/** Jack pine cones: two to four small, crooked cones hugging the twig, shut tight with knobbed scales. Further gone fire lives in them: the cracks glow and they half open. */
export function emberCones(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, k = 2 + Math.floor((o.tone * 7) % 3), wood = woodC(K, A, 0.2), ember = toward(hex('#ff7a2a'), pal.glow2, A, 0.2, 0.6)
  begin(m, f, size, o)
  for (let j = 0; j < k; j++) {
    const a = j / k * TAU + o.tone * 4, d = norm([Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55]), sf = local([0, 0.05, 0], d), lean = 0.18 + 0.1 * j
    const prof = v => [0.22 * Math.sin(Math.PI * Math.min(1, v * 1.05)) ** 0.7 * (1 + 0.35 * v * (1 - v)), v * 0.9]
    lathe(ctx, m, sf, 9, 6, v => { const [r, y] = prof(v); return [r * 0.9, y] }, (v, u) => { const crack = Math.abs(Math.sin(u * TAU * 4 + v * 13)) ** 12; sw(m, o, size, 0.2 + 0.6 * v); m.skin(0.25, 0.35).ink(blend(wood, ember, crack * A), 0.55 + 0.45 * v).glow(pal.glow2, crack * (0.1 + 0.9 * A) * ctx.lit) }, { section: (t, v) => 1 + lean * Math.cos(t) * v })
    const n = ctx.count(18)
    for (let i = 0; i < n; i++) { const v = mix(0.12, 0.92, (i + 0.5) / n), t = i * GOLDEN, [r, y] = prof(v), rr = r * 0.9 * (1 + lean * Math.cos(t) * v), op = A * 0.5 * smooth(0.3, 1, v), dd = norm(add(add(mul(sf.x, Math.cos(t)), mul(sf.z, Math.sin(t))), mul(d, 0.3 + op))); turned(m, on(sf, [Math.cos(t) * rr, y, Math.sin(t) * rr]), dd, 0.055, [[0, -0.1], [0.9, 0], [1, 0.4], [0.5, 0.9], [0, 1]], { sides: 4, paint: q => { sw(m, o, size, 0.6); m.skin(0.25, 0.4).ink(blend(wood, pal.rim, q * 0.3 * A), 0.6 + 0.4 * q).glow(pal.glow2, (1 - q) * A * 0.6 * ctx.lit) } }) }
  }
}

/** Stone pine cone: an upright violet egg of rhomb scales that never opens on Earth. Further gone its top peels back in valves round a cluster of lit nuts. */
export function stoneEgg(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, violet = toward(hex('#5a3f6e'), pal.disc, A, 0.1, 0.7), peel = smooth(0.3, 0.9, A), top = 1 - 0.45 * peel
  const prof = v => [0.36 * Math.sin(Math.PI * Math.min(1, v)) ** 0.62 * (1 - 0.2 * v), 0.1 + v * 0.95]
  begin(m, f, size, o); rod(ctx, m, [[0, 0, 0], [0, 0.12, 0]], () => 0.06, () => { sw(m, o, size, 0.05); m.skin(0.3, 0.4).ink(pal.stemAt(0.6)).glow() })
  // the shell up to where it has peeled, rhombs raised on it
  lathe(ctx, m, AXIS, 18, 10, v => { const [r, y] = prof(v * top); return [v > 0.98 && peel < 0.05 ? 0 : r, y] }, (v, u) => { const a = u * TAU, q = v * top, d = Math.abs(Math.sin(a * 4 + q * 11)) * Math.abs(Math.sin(a * 4 - q * 11)); sw(m, o, size, 0.15 + 0.7 * q); m.skin(0.35, 0.55, 0.1).ink(blend(violet, pal.rim, smooth(0.5, 0.9, d) * 0.35), 0.55 + 0.45 * smooth(0.1, 0.6, d)).glow(pal.glow, smooth(0.15, 0, d) * A * 0.5 * ctx.lit) },
    { section: (a, v) => 1 + 0.06 * smooth(0.2, 0.9, Math.abs(Math.sin(a * 4 + v * top * 11)) * Math.abs(Math.sin(a * 4 - v * top * 11))), thin: peel >= 0.05 })
  if (peel < 0.05) return
  const valves = 5, [r0, y0] = prof(top)
  for (let i = 0; i < valves; i++) petal(ctx, m, AXIS, i / valves * TAU + o.tone, { r: v => r0 + v * (0.25 + 0.2 * peel), y: v => y0 + v * 0.18 * (1 - peel) - v * v * 0.25 * peel, w: v => 0.24 * (1 - 0.6 * v), cup: -0.2, nv: 3 }, (u, v) => { sw(m, o, size, 0.75 + 0.2 * v); m.skin(0.5, 0.5).ink(blend(violet, pal.rim, v * 0.6)).glow(pal.glow2, v * peel * 0.4 * ctx.lit) })
  const nuts = [], n = Math.round(ctx.count(14) * peel) + 3
  for (let i = 0; i < n; i++) { const a = i * GOLDEN, s = Math.sqrt((i + 0.5) / n), r = r0 * 0.85 * s; nuts.push({ p: [Math.cos(a) * r, y0 - 0.05 + (1 - s) * 0.12, Math.sin(a) * r], d: norm([Math.cos(a) * s * 0.6, 1, Math.sin(a) * s * 0.6]), s: 0.07 * (1 - 0.3 * s) }) }
  studs(ctx, m, nuts, SHUT.drop, (t, i) => { sw(m, o, size, 0.85); m.skin(0.75, 0.9, 0.2).ink(pal.nubAt(0.4 + 0.6 * t)).glow(i % 3 ? pal.glow : pal.glow2, (0.3 + 0.6 * t) * peel * ctx.lit) }, 6)
}

/** Larch rose: a small upright cone of broad round scales. Further gone the scales open into a lit rose that turns to follow the light. */
export function larchRose(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, rose = toward(hex('#a8644a'), pal.disc, A, 0.1, 0.8), prof = v => [0.2 * Math.sin(Math.PI * Math.min(1, v * 0.95 + 0.05)) ** 0.7, 0.1 + v * 0.6]
  begin(m, f, size, o); rod(ctx, m, [[0, 0, 0], [0, 0.12, 0]], () => 0.04, () => { sw(m, o, size, 0.05); m.skin(0.3, 0.4).ink(pal.stemAt(0.6)).glow() })
  core(ctx, m, o, size, prof, A, { k: 0.7, glow: 1.4 })
  const n = ctx.count(size > ctx.height * 0.02 ? 30 : 18)
  scales(ctx, m, { n, prof, open: v => 0.2 + A * (1.4 - 0.9 * v), len: v => 0.2 + 0.18 * A * (1 - v), wide: v => 0.15 + 0.1 * A, cup: 0.6, nu: 3, nv: 3 }, (v, u, w) => { sw(m, o, size, 0.2 + 0.7 * v); m.skin(0.55 + 0.35 * A, 0.5).ink(blend(rose, pal.rim, w * (0.2 + 0.5 * A)), 0.6 + 0.4 * w).glow(pal.glow2, smooth(0.5, 1, w) * A * 0.45 * ctx.lit) })
}

/** Cypress ball: a sphere of shield-shaped plates, each with a boss. Further gone the seams between the plates glow and the bosses grow into short lit horns. */
export function plateBall(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, wood = toward(blend(K.C.bark, hex('#7a6a4a'), 0.5), pal.stemAt(0.7), A, 0.1, 0.75), seed = o.tone * 40, cellsK = K.o.plates ?? 2.2
  begin(m, f, size, o); rod(ctx, m, [[0, 0, 0], [0, 0.1, 0]], () => 0.05, () => { sw(m, o, size, 0.05); m.skin(0.3, 0.4).ink(wood).glow() })
  const cell = d => cells(d[0] * cellsK + seed, d[1] * cellsK, d[2] * cellsK)
  lathe(ctx, m, AXIS, 18, 12, v => [0.42 * Math.sin(Math.PI * v), 0.5 - 0.42 * Math.cos(Math.PI * v)], (v, u) => { const d = [Math.cos(u * TAU) * Math.sin(Math.PI * v), -Math.cos(Math.PI * v), Math.sin(u * TAU) * Math.sin(Math.PI * v)], [a, b] = cell(d), seam = smooth(0.12, 0.02, b - a); sw(m, o, size, 0.2 + 0.7 * v); m.skin(0.3, 0.5).ink(blend(wood, pal.rim, smooth(0.4, 0, a) * 0.3), 0.5 + 0.5 * (1 - seam)).glow(pal.glow2, seam * (0.05 + 0.85 * A) * ctx.lit) },
    { section: (t, v) => { const d = [Math.cos(t) * Math.sin(Math.PI * v), -Math.cos(Math.PI * v), Math.sin(t) * Math.sin(Math.PI * v)], [a, b] = cell(d); return 1 - 0.08 * smooth(0.12, 0.02, b - a) + 0.07 * smooth(0.35, 0, a) } })
  if (A < 0.35) return
  const k = Math.round(ctx.count(8) * A), list = []
  for (let i = 0; i < k; i++) { const y = 1 - (i + 0.5) / k * 1.6, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * GOLDEN + seed; const d = [Math.cos(a) * r, y, Math.sin(a) * r]; list.push({ p: [d[0] * 0.4, 0.5 + d[1] * 0.4, d[2] * 0.4], d, s: 0.05 + 0.05 * A }) }
  studs(ctx, m, list, SHUT.spine, t => { sw(m, o, size, 0.9); m.skin(0.6, 0.7).ink(pal.nubAt(0.3 + 0.7 * t)).glow(pal.glow2, t * t * 0.9 * ctx.lit) }, 4)
}

/** Kauri globe: a round cone of broad overlapping scales. Further gone it sets clear like resin round a curled, lit seed. */
export function amberOrb(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, clear = A > 0.45, amber = toward(hex('#c98a2e'), pal.disc, A, 0.1, 0.7), wood = woodC(K, A, 0.5)
  begin(m, f, size, o); rod(ctx, m, [[0, 0, 0], [0, 0.12, 0]], () => 0.06, () => { sw(m, o, size, 0.05); m.skin(0.3, 0.4).ink(wood).glow() })
  const prof = v => [0.4 * Math.sin(Math.PI * v), 0.52 - 0.42 * Math.cos(Math.PI * v)]
  if (clear) { // the seed inside: a lit curl
    const pts = Array.from({ length: 12 }, (_, i) => { const t = i / 11, a = t * 1.6 * TAU + o.tone * 6, r = mix(0.04, 0.2, t); return [Math.cos(a) * r, 0.52 + (t - 0.5) * 0.25, Math.sin(a) * r] })
    arm3(ctx, m, o, size, pts, 0.05, { a0: 0.4, a1: 0.7, ink: t => pal.discAt(0.3 + 0.6 * t), glow: 1.6 })
  }
  lathe(ctx, m, AXIS, 16, 10, prof, (v, u) => { const sc = Math.abs(Math.sin(u * TAU * 6 + v * 10)) ** 0.5; sw(m, o, size, 0.2 + 0.7 * v); m.skin(clear ? 0.85 : 0.35, 0.9, clear ? 0.25 : 0).ink(clear ? blend(amber, pal.rim, 0.3 * sc) : blend(wood, amber, 0.4 * sc), 0.6 + 0.4 * v).glow(pal.glow2, (clear ? 0.08 + 0.2 * (1 - sc) : 0.02) * ctx.lit) },
    { glass: clear, section: (a, v) => 1 + 0.05 * Math.abs(Math.sin(a * 6 + v * 10)) })
}
