// Kin3 broadleaves: pods, husks, keys, bells, cups and bark of the forest species, Earthly at alien 0 and their own creatures at 1.
import { add, cross, dirToWorld, GOLDEN, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { arc, arm3, AXIS, begin, blend, hex, lathe, local, L as on, petal, rod, SHUT, studs, sw, toward } from './kin3.js'

const stalk = (ctx, m, o, size, len, w, ink) => rod(ctx, m, [[0, 0, 0], [0.01, len * 0.5, 0], [0, len, 0]], t => w * (1.2 - 0.3 * t), t => { sw(m, o, size, 0.1 * t); m.skin(0.3, 0.4).ink(ink ?? ctx.pal.stemAt(0.6)).glow() })
/** World down in the part's own axes. */
const downIn = f => norm([-f.x[1], -f.y[1], -f.z[1]])

/** Brazil nut pod: a heavy woody ball hanging from the crown. Further gone its shell clears over a wheel of lit nuts, and feelers reach out of its opening. */
export function nutPod(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, clear = A > 0.45, wood = toward(hex('#5a3a24'), pal.stemAt(0.5), A, 0.1, 0.7), R = 0.45, cy = 0.64
  begin(m, f, size, o); stalk(ctx, m, o, size, 0.21, 0.07, wood)
  lathe(ctx, m, AXIS, 16, 10, v => [R * Math.sin(Math.PI * v), cy - R * Math.cos(Math.PI * v)], (v, u, p) => { const n = fbm(p[0] * 9, p[1] * 9, p[2] * 9, 3); sw(m, o, size, 0.2 + 0.7 * v); m.skin(clear ? 0.85 : 0.2, clear ? 0.9 : 0.3, clear ? 0.2 : 0).ink(blend(wood, pal.rim, clear ? 0.35 : 0.15 * (n + 0.5)), 0.6 + 0.4 * v).glow(pal.glow2, smooth(0.88, 1, v) * A * 0.8 * ctx.lit) },
    { glass: clear, section: (a, v) => 1 + 0.03 * Math.sin(a * 9 + v * 13) })
  if (clear) { const n = ctx.count(14), list = []; for (let i = 0; i < n; i++) { const a = i / n * TAU * 2, lay = i % 2, d = norm([Math.cos(a), lay ? 0.35 : -0.35, Math.sin(a)]); list.push({ p: [d[0] * 0.06, cy + d[1] * 0.06, d[2] * 0.06], d, s: 0.15 }) } studs(ctx, m, list, SHUT.drop, (t, i) => { sw(m, o, size, 0.6); m.skin(0.7, 0.8).ink(pal.nubAt(0.3 + 0.6 * t)).glow(i % 3 ? pal.glow : pal.glow2, (0.25 + 0.55 * t) * ctx.lit) }, 4) }
  if (A > 0.3) { const k = Math.round(ctx.count(8) * A) + 2; for (let i = 0; i < k; i++) { const a = i / k * TAU + o.tone; arm3(ctx, m, o, size, arc([Math.cos(a) * 0.12, cy + R * 0.93, Math.sin(a) * 0.12], [Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6], 0.3 + 1.1 * A, { n: 8, lift: 0.8, wob: 0.7, seed: i + o.tone * 7 }), 0.03, { a0: 0.85, a1: 1 }) } }
}

/** Beech husk: a bristly cup of four valves round two three-sided nuts. Further gone the valves spread like a flower and the bristles grow into lit filaments. */
export function beechHusk(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, husk = toward(hex('#8a6a3a'), pal.discAt(0.4), A, 0.1, 0.8), phi = 0.25 + 0.75 * A + 0.25, curl = 0.7 * A
  begin(m, f, size, o); stalk(ctx, m, o, size, 0.13, 0.04)
  const rV = v => 0.07 + 0.42 * v * Math.sin(phi + curl * v), yV = v => 0.12 + 0.42 * v * Math.cos(phi + curl * v), wV = v => 0.17 * Math.sin(Math.PI * (0.15 + 0.85 * v)) ** 0.5, list = []
  for (let k = 0; k < 4; k++) {
    const a = k * TAU / 4 + o.tone * 2, c = Math.cos(a), s = Math.sin(a)
    petal(ctx, m, AXIS, a, { r: rV, y: yV, w: wV, cup: 0.5, nv: 4 }, (u, v) => { sw(m, o, size, 0.15 + 0.6 * v); m.skin(0.4 + 0.3 * A, 0.4).ink(blend(husk, pal.rim, v * 0.4 * A), 0.6 + 0.4 * v).glow(pal.glow, smooth(0.8, 1, v) * A * 0.4 * ctx.lit) })
    for (let j = 0, n = ctx.count(7); j < n; j++) { const v = 0.25 + 0.7 * (j + 0.5) / n, x = ((j * 0.618) % 1) * 1.4 - 0.7, W = wV(v), R = rV(v) - 0.5 * x * x * W * 0.5; list.push({ p: [c * R - s * x * W, yV(v) + 0.5 * x * x * W, s * R + c * x * W], d: norm([c * Math.cos(phi + curl * v), -Math.sin(phi + curl * v) * 0.6 + 0.3, s * Math.cos(phi + curl * v)]), s: 0.1 + 0.2 * A }) }
  }
  studs(ctx, m, list, [[0, -0.02], [0.05, 0], [0.02, 0.6], [0, 1]], t => { sw(m, o, size, 0.8); m.skin(0.5, 0.5).ink(blend(husk, pal.threadAt(t), A)).glow(pal.glow2, t ** 3 * A * 0.8 * ctx.lit) }, 3)
  for (let i = 0; i < 2; i++) { const a = i * Math.PI + o.tone * 2; turned(m, [Math.cos(a) * 0.05, 0.12, Math.sin(a) * 0.05], norm([Math.cos(a) * 0.2, 1, Math.sin(a) * 0.2]), 0.16, [[0, -0.05], [0.55, 0.15], [0.5, 0.75], [0, 1.25]], { sides: 3, paint: t => { sw(m, o, size, 0.4); m.skin(0.5, 0.7).ink(blend(hex('#7a4f2a'), pal.tip, A), 0.6 + 0.4 * t).glow(pal.glow2, t * A * 0.8 * ctx.lit) } }) }
}

/** Acacia pod: a twisted pod hanging in a coil, beaded with seeds. Further gone it winds into a lit spring whose seeds glow. */
export function coilPod(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, turns = 1.2 + 1.3 * A, seeds = 7, pod = toward(hex('#a88a4a'), pal.disc, A, 0.1, 0.75)
  begin(m, f, size, o); stalk(ctx, m, o, size, 0.1, 0.03)
  const N = ctx.k(30, 14), pts = Array.from({ length: N + 1 }, (_, i) => { const t = i / N, a = t * turns * TAU + o.tone * 6, r = 0.13 * smooth(0, 0.15, t); return [Math.cos(a) * r, 0.1 + t * (0.85 + 0.4 * A), Math.sin(a) * r] })
  tube(m, pts, { sides: ctx.sides(6), flat: 0.4, twist: turns * TAU, cap: 'round', radius: t => 0.055 * (1 + 0.4 * Math.max(0, Math.sin(t * seeds * Math.PI)) ** 2) * (1 - 0.3 * t), paint: t => { const b = Math.max(0, Math.sin(t * seeds * Math.PI)) ** 6; sw(m, o, size, 0.1 + 0.9 * t); m.skin(0.4, 0.6).ink(blend(pod, pal.rim, b * 0.3), 0.6 + 0.4 * t).glow(pal.glow2, b * A * 0.8 * ctx.lit) } })
}
/** Thorn pair: an acacia's paired white thorns, grown long and tipped with lit beads. */
export function thornPair(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, white = toward(hex('#efe8da'), pal.thread, A, 0.05, 0.6)
  begin(m, f, size, o); lathe(ctx, m, AXIS, 6, 3, v => [0.06 * Math.sin(Math.PI * v), 0.08 * v], () => { sw(m, o, size, 0.05); m.skin(0.3, 0.4).ink(pal.stemAt(0.6)).glow() })
  for (const s of [-1, 1]) { const d = norm([s * 0.8, 1, 0.2 * s]), L = 0.7 + 0.5 * A; turned(m, [s * 0.02, 0.05, 0], d, L, [[0, -0.02], [0.05, 0], [0.03, 0.5], [0, 1]], { sides: 4, paint: t => { sw(m, o, size, t); m.skin(0.4, 0.7).ink(white).glow(pal.glow, t ** 4 * A * 0.6 * ctx.lit) } }); if (A > 0.3) turned(m, mad([s * 0.02, 0.05, 0], d, L), d, 0.05 + 0.03 * A, PROFILES.ball, { sides: 5, paint: () => { sw(m, o, size, 1); m.skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) } }) }
}

/** Ash keys: a hanging bunch of winged seeds. Further gone the wings go clear and lit along their veins, like the wings of something about to fly. */
export function keyBunch(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, n = K.o.keys ?? 6, wingC = toward(hex('#c7a24a'), pal.disc, A, 0.1, 0.8)
  begin(m, f, size, o); stalk(ctx, m, o, size, 0.12, 0.03)
  for (let i = 0; i < n; i++) {
    const a = i * GOLDEN + o.tone * 4, d = norm([Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55]), side = norm(cross(d, [Math.sin(a), 0, -Math.cos(a)])), p0 = add([0, 0.12, 0], mul(d, 0.06)), len = (0.75 + 0.35 * A) * (0.85 + 0.3 * ((i * 0.37) % 1))
    rod(ctx, m, [[0, 0.12, 0], p0], () => 0.012, () => { sw(m, o, size, 0.15); m.skin(0.3, 0.4).ink(pal.stemAt(0.7)).glow() }, { sides: 3 })
    turned(m, p0, d, 0.07, SHUT.drop, { sides: 4, paint: t => { sw(m, o, size, 0.2); m.skin(0.4, 0.5).ink(blend(hex('#6e5a2e'), pal.tip, A)).glow(pal.glow2, A * 0.7 * ctx.lit) } })
    surface(m, ctx.k(2, 1), ctx.k(6, 3), (u, v) => { const x = (u - 0.3) * 2, w = 0.11 * Math.sin(Math.PI * (0.08 + 0.92 * v)) ** 0.7 * (0.55 + 0.45 * v); return add(add(p0, mul(d, 0.1 + v * len)), add(mul(side, x * w), [0, 0, Math.sin(v * 3) * 0.02])) },
      { thin: true, paint: (u, v) => { const vein = Math.exp(-((u - 0.25) ** 2) * 90) + Math.abs(Math.sin(v * 14 - u * 3)) ** 16 * 0.5; sw(m, o, size, 0.2 + 0.8 * v); m.skin(0.6 + 0.35 * A, 0.6, 0.35 * A).ink(blend(wingC, pal.rim, v * 0.4 * A), 0.7 + 0.3 * v).glow(pal.glow, vein * (0.03 + 0.7 * A) * ctx.lit) } })
  }
}

/** Ear pod: a flat pod coiled like an ear. Further gone it winds into a shell-like spiral with a lit window at every seed. */
export function earPod(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, turns = 1.2 + 0.6 * A, pod = toward(hex('#4a2a1a'), pal.stemAt(0.6), A, 0.1, 0.7), seeds = 9
  begin(m, f, size, o); stalk(ctx, m, o, size, 0.12, 0.035)
  const cy = 0.55, c = t => { const a = t * turns * TAU, r = 0.42 * (1 - 0.72 * t); return [Math.sin(a) * r, cy - Math.cos(a) * r, 0] }, N = [0, 0, 1]
  surface(m, ctx.k(8, 6), ctx.k(30, 14), (u, v) => { const p = c(v), tg = norm(sub(c(Math.min(1, v + 0.01)), c(Math.max(0, v - 0.01)))), B = norm(cross(N, tg)), a = u * TAU, w = 0.11 * (1 - 0.6 * v) * smooth(0, 0.05, v) * smooth(1, 0.97, v) + 0.004, th = 0.035 * (1 + 0.6 * Math.max(0, Math.sin(v * seeds * Math.PI)) ** 2) * smooth(0, 0.05, v); return add(p, add(mul(B, Math.cos(a) * w), mul(N, Math.sin(a) * th))) },
    { loop: true, paint: (u, v) => { const b = Math.max(0, Math.sin(v * seeds * Math.PI)) ** 6 * Math.abs(Math.sin(u * TAU)); sw(m, o, size, 0.1 + 0.9 * v); m.skin(0.3 + 0.4 * A, 0.8).ink(blend(pod, pal.disc, b * A * 0.8), 0.6 + 0.4 * (1 - v)).glow(pal.glow2, b * (0.02 + 0.9 * A) * ctx.lit) } })
}

/** Birch scrolls: the white bark peeling round the trunk in curls; further gone, broad clear membranes that lift off like gills, lit at the edge. */
export function birchScrolls(K) {
  const { ctx, m, T, A, H, pal, C } = K, rng = ctx.fork('scrolls').rng, n = Math.round(ctx.count(10 + 40 * A)), big = T.limbs.filter(l => !l.kind && (l.depth === 0 || l.leader || (l.depth === 1 && l.nodes[0].r > H * 0.006)))
  const outC = toward(blend(C.bark, hex('#f2ece0'), 0.5), pal.rim, A, 0.1, 0.6), inC = toward(hex('#d9906a'), pal.disc, A, 0.1, 0.8)
  for (let i = 0; i < n && big.length; i++) {
    const l = big[Math.floor(rng.next() ** 0.7 * big.length)], N = l.nodes.length, j = Math.min(N - 2, Math.floor(rng.range(0.05, 0.75) * (N - 1))), q = l.nodes[j], ax = norm(sub(l.nodes[j + 1].p, q.p)), e1 = perp(ax), e2 = cross(ax, e1), a0 = rng.range(0, TAU), span = rng.range(1, 2.2), hgt = Math.max(q.r * rng.range(0.4, 0.9), H * 0.004), lift = rng.range(0.3, 1) * (0.25 + 1.2 * A), ph = rng.next()
    const at = (u, v) => { const t = u * span, peel = smooth(0.35, 1, u), rr = q.r * (1.01 + lift * peel * peel * 0.9), a = a0 + t - peel * peel * lift * 0.8, R = mad(q.p, ax, (v - 0.5) * hgt); return add(R, add(mul(e1, Math.cos(a) * rr), mul(e2, Math.sin(a) * rr))) }
    m.at(); m.bind(q.flex, q.phase); m.anchor(at(0, 0.5), ax)
    surface(m, ctx.k(8, 4), 1, at, { thin: true, paint: (u, v) => { const peel = smooth(0.35, 1, u); m.flex(hgt * peel, peel, ph).skin(0.4 + 0.5 * A * peel, 0.4).ink(blend(outC, inC, peel * 0.6), 0.75 + 0.25 * peel).glow(pal.glow, smooth(0.85, 1, u) * A * 0.7 * ctx.lit) } })
  }
  m.at()
}
/** Catkin: a hanging tail of tight scales; further gone, a long beaded tail that glows bead by bead. */
export function catkin(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, n = ctx.count(9 + Math.round(6 * A)), len = 0.8 + 0.8 * A, pts = arc([0, 0, 0], [0.1, 1, 0], len, { n: Math.max(4, Math.round(n / 2)), wob: 0.4, seed: o.tone * 9 })
  begin(m, f, size, o); rod(ctx, m, pts, t => 0.025 * (1 - 0.5 * t), t => { sw(m, o, size, t); m.skin(0.4, 0.4).ink(pal.stemAt(0.6)).glow() }, { sides: 3 })
  for (let i = 0; i < n; i++) { const t = (i + 1) / (n + 1), k = t * (pts.length - 1), a = Math.floor(k), b = Math.min(pts.length - 1, a + 1), p = mad(pts[a], sub(pts[b], pts[a]), k - a); turned(m, p, norm(sub(pts[b], pts[a])), 0.07 * (1 - 0.4 * t), PROFILES.ball, { sides: 5, paint: v => { sw(m, o, size, t); m.skin(0.5, 0.6).ink(blend(toward(hex('#8a7a4a'), pal.disc, A), pal.nubAt(0.4 + 0.5 * v), A * 0.6)).glow(i % 3 ? pal.glow : pal.glow2, A * (0.2 + 0.6 * (i % 3 === 0)) * ctx.lit) } }) }
}

/** Jacaranda panicle: a spray of violet bells. Further gone the bells hang like small jellies, frilled at the mouth and trailing lit threads. */
export function bellPanicle(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, n = K.o.bells ?? 7, violet = toward(K.C.tip, pal.disc, A, 0.05, 0.45), down = downIn(f)
  begin(m, f, size, o)
  const spine = arc([0, 0, 0], [0, 1, 0], 0.55, { n: 4, wob: 0.3, seed: o.tone * 5 }); rod(ctx, m, spine, t => 0.025 * (1 - 0.5 * t), t => { sw(m, o, size, 0.5 * t); m.skin(0.3, 0.4).ink(pal.stemAt(0.7)).glow() }, { sides: 3 })
  for (let i = 0; i < n; i++) {
    const t = 0.25 + 0.75 * (i + 0.5) / n, k = t * (spine.length - 1), a = i * GOLDEN + o.tone * 3, base = mad(spine[Math.floor(k)], [Math.cos(a), 0.2, Math.sin(a)], 0.12), hang = norm(add(down, mul([Math.cos(a), 0, Math.sin(a)], 0.35))), sf = local(base, hang), len = 0.3 + 0.1 * A
    rod(ctx, m, [spine[Math.floor(k)], base], () => 0.012, () => { sw(m, o, size, 0.5 * t); m.skin(0.3, 0.4).ink(pal.stemAt(0.7)).glow() }, { sides: 3 })
    lathe(ctx, m, sf, 8, 4, v => [0.04 + 0.12 * v ** 1.5 + 0.05 * A * smooth(0.75, 1, v), v * len], (v, u) => { sw(m, o, size, 0.5 * t + 0.2 * v); m.skin(0.8, 0.45).ink(blend(violet, pal.rim, v * v * (0.2 + 0.4 * A)), 0.6 + 0.4 * v).glow(pal.glow2, (1 - v) * (0.04 + 0.5 * A) * ctx.lit) }, { thin: true, section: (q, v) => 1 + 0.12 * A * v ** 3 * Math.sin(q * 5 + i) })
    if (A > 0.3) for (let j = 0; j < 3; j++) { const b = j / 3 * TAU + a; arm3(ctx, m, o, size, arc(on(sf, [Math.cos(b) * 0.04, len * 0.4, Math.sin(b) * 0.04]), hang, (0.3 + 0.8 * A), { n: 6, wob: 0.8, seed: i * 3 + j }), 0.012, { a0: 0.5 * t + 0.2, a1: 1, bead: 1.6, sides: 3 }) }
  }
}

/** Lenga cups: a few small ruffled cups on short stalks, like the crinkled round leaves of an alpine beech cupped open, lit in the throat. */
export function frillCups(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, n = 3 + Math.floor(((o.tone * 13) % 1) * 3), red = toward(K.C.tip, pal.disc, A, 0.1, 0.8)
  begin(m, f, size, o)
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + o.tone * 5, d = norm([Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6]), q = mul(d, 0.25 + 0.15 * ((i * 0.618) % 1)), sf = local(q, norm(add(d, [0, 0.6, 0])))
    rod(ctx, m, [[0, 0, 0], q], () => 0.025, () => { sw(m, o, size, 0.1); m.skin(0.3, 0.4).ink(pal.stemAt(0.6)).glow() }, { sides: 3 })
    lathe(ctx, m, sf, 12, 4, v => [0.03 + 0.24 * v ** 1.1, 0.24 * v ** 0.8], (v, u) => { sw(m, o, size, 0.2 + 0.7 * v); m.skin(0.75, 0.45).ink(blend(red, pal.rim, smooth(0.7, 1, v) * (0.3 + 0.5 * A)), 0.55 + 0.45 * v).glow(pal.glow2, ((1 - v) ** 2 * 0.6 + smooth(0.9, 1, v) * 0.4) * (0.05 + 0.7 * A) * ctx.lit) }, { thin: true, section: (q, v) => 1 + (0.1 + 0.15 * A) * v ** 3 * Math.sin(q * (7 + i) + i) })
  }
}

/** Red oak acorn: a nut in a flat scaly cap. Further gone the cap grows a rim of nubs, the nut clears round a lit seed, and its tip opens into a tuft of feelers. */
export function acornCap(ctx, m, f, size, o) {
  const pal = ctx.pal, A = o.A ?? 0, K = o.K, clear = A > 0.5, cap = toward(hex('#7a5a36'), pal.stemAt(0.7), A, 0.1, 0.7), nut = toward(hex('#9a6a32'), pal.disc, A, 0.1, 0.75)
  begin(m, f, size, o); stalk(ctx, m, o, size, 0.1, 0.03, cap)
  lathe(ctx, m, AXIS, 12, 4, v => v < 0.6 ? [0.3 * Math.sin(v / 0.6 * Math.PI / 2) ** 0.7, 0.08 + 0.14 * v / 0.6] : [0.3 * (1 - (v - 0.6) / 0.4 * 0.9), 0.22], (v, u) => { const sc = Math.abs(Math.sin(u * TAU * 9 + v * 7)) ** 0.5; sw(m, o, size, 0.15 + 0.1 * v); m.skin(0.25, 0.35).ink(blend(cap, pal.rim, sc * 0.2), 0.55 + 0.45 * sc).glow() }, { section: (a, v) => 1 + 0.06 * Math.abs(Math.sin(a * 9 + v * 7)) })
  if (A > 0.3) { const k = Math.round(ctx.count(14) * A) + 4, list = []; for (let i = 0; i < k; i++) { const a = i / k * TAU; list.push({ p: [Math.cos(a) * 0.29, 0.21, Math.sin(a) * 0.29], d: norm([Math.cos(a), -0.2, Math.sin(a)]), s: 0.04 + 0.03 * A }) } studs(ctx, m, list, SHUT.nub, t => { sw(m, o, size, 0.25); m.skin(0.6, 0.7).ink(pal.nubAt(0.3 + 0.7 * t)).glow(pal.glow2, t * t * A * 0.8 * ctx.lit) }) }
  lathe(ctx, m, AXIS, 12, 8, v => [0.26 * Math.sin(Math.PI * Math.min(1, 0.55 + v * 0.45)) ** 0.8 * (v < 0.02 ? 0 : 1), 0.16 + v * 0.5], v => { sw(m, o, size, 0.25 + 0.6 * v); m.skin(clear ? 0.85 : 0.35, 0.85, clear ? 0.2 : 0.05).ink(blend(nut, pal.rim, v * 0.3), 0.7 + 0.3 * v).glow(pal.glow2, (clear ? 0.06 : 0) * ctx.lit) }, { glass: clear })
  if (clear) turned(m, [0, 0.3, 0], [0.2, 1, 0.1], 0.14, SHUT.drop, { sides: 6, paint: t => { sw(m, o, size, 0.5); m.skin(0.7, 0.8).ink(pal.tip).glow(pal.glow2, (0.5 + 0.5 * t) * ctx.lit) } })
  if (A > 0.4) { const k = Math.round(ctx.count(6) * A) + 2; for (let i = 0; i < k; i++) { const a = i / k * TAU + o.tone; arm3(ctx, m, o, size, arc([Math.cos(a) * 0.03, 0.64, Math.sin(a) * 0.03], [Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5], 0.3 + 0.7 * A, { n: 7, curl: -0.15, side: [-Math.sin(a), 0, Math.cos(a)], seed: i }), 0.025, { a0: 0.8, a1: 1 }) } }
}
