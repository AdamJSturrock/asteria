// Team kin1: organs and woods of the broadleaf trees. Each grows where the kin engine would hold a shoot, a trunk or a limb.
import { add, clamp, cross, curve, frame, GOLDEN, mad, mix, mul, norm, perp, smooth, TAU } from '../core/math.js'
import { blend } from '../core/color.js'
import { cells } from '../core/noise.js'
import { frames, surface, tube, turned } from '../core/shapes.js'
import { implicit, limbField } from '../core/implicit.js'
import { STEMS, limbTube } from './stems.js'
import { aim, along, lathe, leavesOn, level, limbAt, P0, root0, thread, trunkAt, twig, WORLD } from './kin1.js'

const size1 = (ctx, s, H, lo, hi, k = 1) => clamp(s.len * k, H * lo, H * hi) * (ctx.g.tipSize ?? 1)
/** Where a part sits on a limb's bark: { p on the bark, q the limb point, y along, n out, side }. */
const onBark = (l, t, a, sink = 0.9) => { const q = limbAt(l, t), y = q.dir, x0 = perp(y), z0 = cross(x0, y), n = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))); return { q, y, n, side: cross(n, y), p: mad(q.p, n, q.r * sink) } }
/** As onBark, but facing away from the middle of the plant (within `spread` radians), so what peels off a clump of stems clears the others. */
const outBark = (l, t, spread, rng, sink = 0.9) => {
  const q = limbAt(l, t), y = q.dir, o0 = [q.p[0], 0, q.p[2]], o = add(o0, mul(y, -(o0[0] * y[0] + o0[2] * y[2]))), d = rng.range(-spread, spread), L = Math.hypot(...o)
  if (L < q.r * 0.5) return onBark(l, t, rng.range(0, TAU), sink)
  const u = mul(o, 1 / L), n = norm(add(mul(u, Math.cos(d)), mul(cross(y, u), Math.sin(d)))); return { q, y, n, side: cross(n, y), p: mad(q.p, n, q.r * sink) }
}

/**
 * Japanese maple: a hand of fingers where the tree holds its leaves. Webbed like a maple leaf at first; further gone the web
 * draws back, the fingers lengthen and curl at their lit tips, and they search the air by themselves.
 */
export function hand(ctx, m, s, K, { r }) {
  const { A, C, H } = K, pal = ctx.pal, o = ctx.once('hand', q => ({ n: q.int(4, 6), spread: q.range(2, 3.2), curl: q.range(1.4, 2.8), web: q.range(0.18, 0.42), lift: q.range(0.2, 0.6), long: q.range(0.8, 1.25) }))
  const size = clamp(s.len * 1.2, H * 0.04, H * 0.09) * (ctx.g.tipSize ?? 1) * (0.85 + 0.3 * r) * mix(0.8, 1.15, A)
  m.at(level(s.at.p, aim(s, o.lift)), size)
  const n = o.n, N = ctx.k(7, 4), web = mix(0.8, o.web, smooth(0.2, 0.9, A)), curl = o.curl * (0.3 + 0.7 * A), ph = s.at.phase + r * 0.3, paths = []
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1) - 0.5, phi = u * o.spread, l = (0.5 + 0.5 * Math.cos(u * 2.4)) * o.long * mix(0.8, 1.2, A), pts = []; let p = [0, 0.15, 0]
    for (let j = 0; j <= N; j++) { const t = j / N, th = curl * t * t * (0.8 + 0.4 * Math.cos(u * 3)), d = [Math.sin(phi) * Math.cos(th), Math.cos(phi) * Math.cos(th), Math.sin(th) + 0.1]; pts.push(p); p = add(p, mul(norm(d), l / N)) }
    paths.push(pts)
  }
  const at = (i, t) => along(paths[i], t)
  tube(m, [[0, 0, 0], [0, 0.08, 0.01], [0, 0.16, 0]], { sides: ctx.sides(4), radius: t => 0.03 * root0(t, 6) * (1 - t * 0.3), cap: 'point', paint: () => m.flex(0.3, 0, ph).skin(0.4, 0.45).ink(C.twig).glow() })
  // The web between the fingers, drawing back as the hand turns alien.
  surface(m, (n - 1) * 3, ctx.k(4, 3), (u, v) => { const x = u * (n - 1), i = Math.min(n - 2, Math.floor(x)), w = x - i, t = v * web, p = add(mul(at(i, t), 1 - w), mul(at(i + 1, t), w)); return add(p, [0, 0, -Math.sin(Math.PI * w) * 0.06 * v]) },
    { thin: true, paint: (u, v) => { const w = (u * (n - 1)) % 1, vein = (1 - Math.sin(Math.PI * w)) ** 8; m.flex(0.3, v * web, ph).skin(0.75, 0.45).ink(C.ramp(clamp(0.18 + v * 0.45 + vein * 0.1)), 0.65 + 0.35 * v).glow(pal.glow, vein * (0.05 + 0.35 * A) * ctx.lit) } })
  for (let i = 0; i < n; i++) tube(m, paths[i], {
    sides: ctx.sides(5), flat: 0.7, cap: 'round', radius: t => (0.07 * (1 - t) ** 0.55 + 0.016) * root0(t, 9) * (1 + 0.1 * Math.sin(t * 9.4) ** 8),
    paint: t => m.flex(0.3, t, ph + i * 0.04).skin(0.6, 0.6).ink(blend(C.ramp(clamp(0.25 + 0.5 * t)), pal.discAt(0.5 + 0.5 * t), smooth(0.3, 1, t) * A * 0.7), 0.55 + 0.45 * t).glow(pal.glow2, smooth(0.8, 1, t) * (0.15 + 0.75 * A) * ctx.lit),
  })
  m.at()
}

/** Andean polylepis: its bark peels in papery layers; further gone they lift off as translucent scrolls, lit along their edges. */
export function scrolls(ctx, m, K) {
  const { A, T, H, C } = K, pal = ctx.pal, rng = ctx.fork('scrolls').rng, big = mix(1.6, 6.5, A)
  for (const l of T.limbs) {
    const r0 = l.nodes[0].r; if (l.kind || l.depth > 1 || r0 < H * 0.005) continue
    const L = l.nodes[l.nodes.length - 1].len - l.nodes[0].len, n = ctx.count(Math.round(clamp(L / (r0 * 2.4), 2, 36) * (l.depth === 0 || l.leader ? 1.6 : 1)))
    for (let k = 0; k < n; k++) {
      const { q, y, n: nn, side, p } = outBark(l, rng.range(0.03, 0.8), 1.3, rng), len = q.r * big * rng.range(0.6, 1.3), w = q.r * rng.range(1, 2) * mix(1, 1.4, A), turn = Math.PI * rng.range(0.7, 1.6), N = ctx.k(8, 4), path = [p], ph = q.phase + k * 0.13
      for (let j = 0; j < N; j++) { const th = 0.5 + turn * ((j + 0.5) / N) ** 1.4; path.push(add(path[j], mul(add(mul(y, Math.cos(th)), mul(nn, Math.sin(th))), len / N))) }
      m.at(); m.bind(q.flex, q.phase) // peeled bark is still bark: each row pivots on its own line, as a stem does
      surface(m, 2, N, (u, v) => { const j = Math.round(v * N), x = u - 0.5, th = 0.5 + turn * v ** 1.4; return add(add(path[j], mul(side, x * w * (1 - 0.35 * v) * (0.25 + 0.75 * smooth(0, 0.35, v)))), mul(add(mul(nn, Math.cos(th)), mul(y, -Math.sin(th))), x * x * w * 0.7 * smooth(0, 0.35, v))) },
        { thin: true, paint: (u, v) => { const e = Math.max(Math.abs(u - 0.5) * 2, v); m.root(path[Math.round(v * N)], y, false).flex(len * 0.25, v, ph).skin(mix(0.5, 0.95, A), 0.6, A * 0.3).ink(blend(blend(C.bark, pal.rim, 0.25 + 0.35 * v), pal.discAt(0.4 + 0.6 * v), A * 0.6), 0.55 + 0.45 * v).glow(pal.glow2, smooth(0.88, 1, e) * (0.05 + 0.5 * A) * ctx.lit) } })
    }
  }
  m.at()
}
/** Andean polylepis: the small leaflets crowd into fleshy rosettes at the twig ends, lit in their hearts. */
export function rosette(ctx, m, s, K, { r }) {
  const { A, C, H } = K, pal = ctx.pal, o = ctx.once('rosette', q => ({ n: q.int(10, 16), cup: q.range(0.2, 0.7), fat: q.range(0.22, 0.36), open: q.range(0.9, 1.4) }))
  const tw = twig(ctx, m, s, K), size = size1(ctx, s, H, 0.02, 0.06, 0.6) * mix(0.75, 1.3, A) * (0.6 + 0.8 * r ** 2), ph = s.at.phase + r * 0.2, n = ctx.count(o.n) + 3, N = ctx.k(4, 3)
  m.bind(tw.f1, s.at.phase); m.at(level(tw.e, aim(s, 1.2)), size)
  for (let i = n - 1; i >= 0; i--) {
    const k = (i + 0.5) / n, a = i * GOLDEN, b = mix(0.1, o.open, Math.sqrt(k)), l = mix(0.4, 1, Math.sqrt(k)), d = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)], up = cross(side, d)
    surface(m, 2, N, (u, v) => { const x = (u - 0.5) * 2, wd = o.fat * l * Math.sin(Math.PI * Math.min(1, v * 0.95 + 0.05)) ** 0.7 * (1.1 - 0.4 * v); return add(add(mul(d, v * l + 0.04), mul(side, x * wd)), mul(up, o.cup * v * v * l + Math.abs(x) * wd * 0.45)) },
      { thin: true, paint: (u, v) => m.flex(0.12, 0.3 + v * 0.7, ph).skin(0.55, 0.7).ink(blend(C.ramp(clamp(0.1 + v * 0.7)), pal.rim, smooth(0.7, 1, v) * A * 0.6), 0.5 + 0.5 * v).glow(pal.glow2, (1 - k) * (1 - v) * 0.7 * A * ctx.lit) })
  }
  turned(m, [0, 0, 0], [0, 1, 0], 0.09, P0.bead, { sides: ctx.sides(6), paint: () => m.flex(0.05, 0.3, ph).skin(0.7, 0.8).ink(pal.tip).glow(pal.glow2, (0.2 + 0.7 * A) * ctx.lit) })
  m.at()
}

/** Black alder: catkins hang from its twigs as tassels of scales lit in their seams; its little cones turn to glass with seeds alight. */
export function tassels(ctx, m, s, K, { r }) {
  const { A, C, H, rng } = K, pal = ctx.pal, tw = twig(ctx, m, s, K), n = 1 + Math.floor(r * 1.99), ph = s.at.phase
  leavesOn(ctx, m, s, K, tw, K.keep(0.45), rng)
  for (let i = 0; i < n; i++) {
    const t = 0.65 + 0.35 * (i + 0.5) / n, q = tw.bez(t), L = H * mix(0.025, 0.075, A) * rng.range(0.7, 1.3), w = L * mix(0.07, 0.1, A), N = ctx.k(14, 7), sw = rng.range(-1, 1), seg = Math.round(mix(7, 12, A)), curl = rng.range(0.1, 0.35) * A
    const pts = Array.from({ length: N + 1 }, (_, j) => { const v = j / N; return add(q, [Math.sin(v * 2 + sw) * L * (0.08 + curl * v * v) * v, -L * v * (1 - curl * v * v * 0.5), Math.cos(v * 2 + sw) * L * 0.05 * v]) })
    const ring = v => Math.abs(Math.sin(Math.PI * v * seg)) ** 0.6
    m.bind(mix(tw.f0, tw.f1, t), ph); m.at(WORLD); m.anchor(q, [0, -1, 0])
    tube(m, pts, { sides: ctx.sides(6), cap: 'round', radius: v => w * Math.sin(Math.PI * Math.min(1, v * 0.97)) ** 0.45 * (0.7 + 0.3 * ring(v)) * (1 - 0.3 * v), section: (a, v) => 1 + 0.16 * Math.abs(Math.sin(a * 2.5 + v * seg * 3)) ** 2,
      paint: (v, a) => { const g = (1 - ring(v)) ** 3; m.flex(L * 0.45, v, ph + i * 0.1).skin(0.45, 0.6).ink(blend(blend(C.twig, pal.stemAt(0.5), A * 0.6), pal.discAt(0.4 + 0.6 * v), smooth(0.1, 0.9, v) * (0.3 + 0.6 * A)).map(c => c * (0.55 + 0.45 * ring(v))), 0.6 + 0.4 * ring(v)).glow(pal.glow2, (g * (0.05 + 0.7 * A) + smooth(0.85, 1, v) * 0.6 * A) * ctx.lit) } })
  }
  // A cone, upright: woody on Earth, glass with lit seeds further gone.
  const glass = A > 0.5, size = H * mix(0.008, 0.016, A)
  m.bind(tw.f1, ph); m.at(level(tw.e, aim(s, 1.4)), size)
  lathe(m, [[0, 0], [0.25, 0.2], [0.5, 0.6], [0.55, 1.1], [0.42, 1.6], [0.18, 1.9], [0, 2]], ctx.k(10, 6), { glass }, (v, u) => { const sc = Math.abs(Math.sin(u * TAU * 3 + v * 12)) ** 3; m.flex(0.1, v, ph).skin(glass ? 0.85 : 0.2, glass ? 0.95 : 0.3).ink(glass ? blend(pal.rim, pal.discAt(v), 0.4) : C.bark.map(x => x * (0.6 + 0.4 * sc)), 0.6 + 0.4 * v).glow(pal.glow, glass ? 0.1 * ctx.lit : 0) })
  if (glass) for (let k = 0; k < 3; k++) turned(m, [Math.cos(k * 2.1) * 0.16, 0.55 + k * 0.38, Math.sin(k * 2.1) * 0.16], [0, 1, 0], 0.13, P0.ball, { sides: 5, paint: () => m.flex(0.1, 0.5, ph).skin(0.7, 0.8).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) })
  m.at()
}

/** Cork oak: the thick cork of its trunk and great limbs turns to a living sponge, every pore lit from within. The foot stays stripped and red. */
export function sponge(ctx, m, K) {
  const { A, T, H, C } = K; if (A < 0.3) return
  const pal = ctx.pal, R0 = T.trunk.nodes[0].r, cell = R0 / (ctx.detail > 0.75 ? 5 : ctx.detail > 0.4 ? 3.8 : 2.8)
  // Only where a limb is thick enough for the grid: thin ends would break into islands. The bark stays underneath, closing every end.
  const limbs = T.limbs.filter(l => !l.kind && (l.depth === 0 || l.leader || (l.depth === 1 && l.nodes[0].r > R0 * 0.42))).map(l => ({ ...l, nodes: l.nodes.filter((q, i) => i < 2 || q.r > cell * 2.2) })).filter(l => l.nodes.length > 2)
  const field = limbField({ limbs }, { blend: 0.75 }), s = R0 * mix(1.15, 0.8, A), depth = R0 * mix(0.12, 0.32, smooth(0.3, 0.9, A)), seed = K.rng.range(0, 99), strip = K.rng.chance(0.55) ? H * K.rng.range(0.04, 0.12) : -1, red = C.own('#a4472c', pal.throat, -0.2)
  const pore = (x, y, z) => { const [f1, f2] = cells(x / s + seed, y / s, z / s); return smooth(0.02, 0.22, f2 - f1) * (strip > 0 ? smooth(strip * 0.85, strip * 1.15, y) : 1) }
  implicit(m.at(), {
    min: field.min, max: field.max, cell, limit: 3e6,
    near(x, y, z, R) { const body = field.near(x, y, z, R + depth); if (!body) return null; return (X, Y, Z) => { const d = body(X, Y, Z); return d > depth * 2 || d < -depth * 3 ? d : Math.max(d + depth * pore(X, Y, Z), -Y) } },
    write(x, y, z) {
      const w = field.where(x, y, z), k = pore(x, y, z), p = [x, y, z], bare = strip > 0 ? 1 - smooth(strip * 0.85, strip * 1.15, y) : 0, c = blend(blend(C.bark, pal.discAt(0.25 + 0.5 * k), k * A * 0.8), red, bare * 0.85).map(v => v * (1 - k * 0.35))
      m.skin(0.35, 0.25 + 0.4 * (k + bare) * A).root(w.axis, [0, 1, 0], false).bind(w.flex, w.phase).flex(0).ink(ctx.mark(c, p, w.t), ctx.ground(p) * (1 - k * 0.4)).glow(pal.glow, (k ** 2 * 0.6 + bare * 0.05 * Math.abs(Math.sin(x * 40 / R0)) ** 4) * A * ctx.lit)
    },
  })
}
/** Cork oak: its shaggy acorn cups hold a nut that turns to a pearl, ringed by lit nubs. */
export function acorns(ctx, m, s, K, { r }) {
  const { A, C, H, rng } = K, pal = ctx.pal, tw = twig(ctx, m, s, K), n = r > 0.7 ? 2 : 1, ph = s.at.phase
  leavesOn(ctx, m, s, K, tw, K.keep(0.6), rng)
  for (let i = 0; i < n; i++) {
    const t = 0.55 + 0.45 * (i + 0.5) / n, q = tw.bez(t), a = rng.range(0, TAU), size = H * mix(0.009, 0.03, A) * (ctx.g.tipSize ?? 1), long = mix(1.5, 1, smooth(0.3, 0.9, A)), cy = 0.8 + 0.42 * long * 0.55
    m.bind(mix(tw.f0, tw.f1, t), ph); m.at(frame(q, norm([Math.cos(a), 0.9, Math.sin(a)])), size)
    tube(m, [[0, 0, 0], [0, 0.18, 0], [0, 0.34, 0]], { sides: ctx.sides(4), radius: v => 0.07 * root0(v, 5), cap: 'point', paint: () => m.flex(0.08, 0, ph).skin(0.3, 0.3).ink(C.twig).glow() })
    lathe(m, [[0, 0.3], [0.32, 0.36], [0.52, 0.55], [0.6, 0.78], [0.64, 0.92], [0.58, 0.98], [0.46, 0.9], [0.3, 0.8], [0, 0.76]], ctx.k(11, 7), {}, (v, u) => { const sc = Math.abs(Math.sin(u * TAU * 7 + v * 14)) ** 2; m.flex(0.08, v * 0.5, ph).skin(0.3, 0.35).ink(blend(C.bark, pal.backAt(v), A * 0.7).map(c => c * (0.65 + 0.35 * sc)), 0.55 + 0.45 * v).glow(pal.glow, smooth(0.85, 1, v) * 0.3 * A * ctx.lit) })
    // Curled scales round the cup on Earth; a rim of lit nubs further gone.
    for (let k = 0, nk = ctx.count(8) + 2; k < nk; k++) { const b = k / nk * TAU + r, d = norm([Math.cos(b), mix(0.5, 1.4, A), Math.sin(b)]); turned(m, [Math.cos(b) * 0.6, 0.86, Math.sin(b) * 0.6], d, mix(0.06, 0.08, A), A > 0.4 ? P0.bead : P0.spine, { sides: 3, paint: v => m.flex(0.08, 0.5, ph).skin(0.4, 0.5).ink(blend(C.bark, pal.nubAt(v), A)).glow(pal.glow2, v ** 2 * 0.8 * A * ctx.lit) }) }
    surface(m, ctx.k(10, 6), ctx.k(6, 4), (u, v) => { const aa = u * TAU, b = v * Math.PI; return [Math.cos(aa) * Math.sin(b) * 0.42, cy - Math.cos(b) * 0.42 * long, Math.sin(aa) * Math.sin(b) * 0.42] },
      { loop: true, paint: (u, v) => m.flex(0.08, 0.5 + v * 0.3, ph).skin(mix(0.2, 0.1, A), mix(0.6, 1, A), A).ink(blend(C.own('#7a5a2c', pal.disc), pal.rim, v * 0.3), 0.6 + 0.4 * v).glow(pal.glow2, smooth(0.7, 1, v) * 0.3 * A * ctx.lit) })
  }
  m.at()
}

/** European hornbeam: its fluted trunk becomes what it always looked like, cords of sinew twisting round a lit core. */
export function sinew(ctx, m, K) {
  const { A, T, H, C } = K; if (A < 0.3) return
  const pal = ctx.pal, o = ctx.once('sinew', q => ({ n: q.int(6, 10), tw: q.range(0.12, 0.4) * q.sign() })), limbs = T.limbs.filter(l => !l.kind && (l.depth === 0 || l.leader || (l.depth === 1 && l.nodes[0].r > H * 0.005)))
  for (const l of limbs) {
    K.skip.add(l)
    const big = l.depth === 0 || l.leader, n = big ? o.n : Math.max(3, Math.round(o.n * 0.5)), raw = curve(l.nodes.map(q => [...q.p, q.r, q.flex ?? 0, q.phase, q.t ?? 0]), Math.max(6, Math.round((l.nodes.length - 1) * (big ? 1.6 : 1) * ctx.fine))), fs = frames(raw.map(q => q.slice(0, 3))), L = fs.length_, R0 = raw[0][3], row = t => raw[Math.round(t * (raw.length - 1))], up = l.dir ?? [0, 1, 0], foot = t => l.depth ? root0(t * L / (R0 * 1.5), 1) : 1
    tube(m.at(), fs, { keepRoot: true, sides: ctx.sides(8), cap: 'round', radius: t => row(t)[3] * 0.6 * foot(t), paint: (t, a, p) => { const q = row(t); m.root(q, up, false).bind(q[4], q[5]).flex(0).skin(0.5, 0.6).ink(pal.discAt(0.2 + 0.5 * q[6]), ctx.ground(p)).glow(pal.glow, 0.6 * smooth(0.3, 0.8, A) * ctx.lit) } })
    for (let i = 0; i < n; i++) {
      const path = fs.map((f, j) => { const r = raw[j][3], a = i / n * TAU + o.tw * f.t * L / R0 * (big ? 1 : 1.5), splay = l.depth === 0 ? 1 + 0.8 * Math.exp(-f.t * 9) : 1; return add(f.o, add(mul(f.x, Math.cos(a) * r * 0.62 * splay), mul(f.z, Math.sin(a) * r * 0.62 * splay))) })
      tube(m, path, { keepRoot: true, sides: ctx.sides(6), flat: 0.7, cap: 'round', radius: t => row(t)[3] * TAU / n * 0.42 * (1 + 0.25 * Math.sin(t * 7 + i * 2.3) ** 2) * foot(t), paint: (t, a, p) => { const q = row(t); m.root(q, up, false).bind(q[4], q[5]).flex(0).skin(0.35, 0.55).ink(ctx.mark(blend(C.bark, pal.stemAt(q[6]), 0.3 + 0.6 * A), p, q[6]), ctx.ground(p) * (0.7 + 0.3 * Math.max(0, Math.sin(a)))).glow() } })
    }
  }
}
/** European hornbeam: its hanging bracts, three-lobed wings each holding a nut, turn to chains of lit, glassy wings. */
export function samaras(ctx, m, s, K, { r }) {
  const { A, C, H, rng } = K, pal = ctx.pal, tw = twig(ctx, m, s, K), ph = s.at.phase, e = tw.e, n = ctx.count(4 + Math.round(r * 3)) + 1, L = H * mix(0.03, 0.08, A) * (0.8 + 0.4 * r), l = L / n * mix(1.7, 2.1, A)
  leavesOn(ctx, m, s, K, tw, K.keep(0.45), rng)
  m.bind(tw.f1, ph); m.at(WORLD); m.anchor(e, [0, -1, 0])
  const sway = v => m.flex(L * 0.4, v, ph), tint = blend(C.own('#b8c070', pal.disc), pal.rim, A * 0.4)
  tube(m, [e, add(e, [0, -L * 0.5, L * 0.02]), add(e, [0, -L, 0])], { sides: 3, radius: v => H * 0.0009 * (1 - v * 0.5) * root0(v), cap: 'point', paint: v => sway(v).skin(0.4, 0.4).ink(C.twig).glow() })
  for (let k = 0; k < n; k++) {
    const v0 = (k + 0.5) / n, q = add(e, [0, -L * v0, L * 0.02 * (1 - Math.abs(2 * v0 - 1))]), a = k * GOLDEN + r * 6, out = [Math.cos(a), 0, Math.sin(a)], acr = [-out[2], 0, out[0]]
    for (const [ang, len] of [[0, 1], [0.75, 0.45], [-0.75, 0.45]]) {
      const d = norm(add(mul(out, Math.cos(0.6) * Math.cos(ang)), add([0, -Math.sin(0.6), 0], mul(acr, Math.sin(ang))))), side = norm(cross(d, [0, 1, 0])), nn = cross(side, d)
      surface(m, 2, ctx.k(4, 3), (u, v) => { const x = (u - 0.5) * 2, w = l * len * 0.28 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) ** 0.6; return add(add(q, mul(d, v * l * len)), add(mul(side, x * w), mul(nn, x * x * w * 0.4))) },
        { thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2, vein = (1 - smooth(0, 0.08, x)) * 0.6 + Math.abs(Math.sin(v * 9 - x * 3)) ** 24 * 0.4; sway(v0 + v * 0.06).skin(mix(0.6, 0.95, A), 0.5).ink(tint, 0.6 + 0.4 * v).glow(pal.glow, vein * (0.02 + 0.3 * A) * ctx.lit) } })
    }
    sway(v0); turned(m, q, [0, -1, 0], l * 0.12, P0.ball, { sides: 5, paint: () => m.skin(0.6, 0.7).ink(blend(C.bark, pal.tip, A)).glow(pal.glow2, (k === n - 1 ? 0.9 : 0.15) * A * ctx.lit) })
  }
  m.at()
}

/** Ghaf: its weeping shoots run down as threads like rain, each ending in a lit drop that never falls. */
export function rain(ctx, m, s, K, { r }) {
  const { A, C, H, rng } = K, pal = ctx.pal, tw = twig(ctx, m, s, K), ph = s.at.phase, n = 2 + Math.floor(r * 3.99)
  if (A < 0.8) leavesOn(ctx, m, s, K, tw, K.keep(0.2), rng)
  for (let i = 0; i < n; i++) {
    const t = 0.6 + 0.4 * (i + 0.5) / n, q = tw.bez(t), drop = Math.min(q[1] * 0.92, H * mix(0.05, 0.28, A) * rng.range(0.5, 1.2)), N = ctx.k(9, 5), out = norm([s.step[0], 1e-6, s.step[2]]), sw = rng.range(0, TAU), w = H * mix(0.0008, 0.0014, A)
    const pts = Array.from({ length: N + 1 }, (_, j) => { const v = j / N, bow = drop * 0.12 * Math.sin(Math.PI * v * 0.8); return add(q, [out[0] * bow + Math.sin(v * 5 + sw) * drop * 0.015, -drop * v, out[2] * bow + Math.cos(v * 4 + sw) * drop * 0.015]) })
    m.bind(mix(tw.f0, tw.f1, t), ph); m.at()
    tube(m, pts, { sides: 3, keepRoot: true, radius: v => w * (1 - v * 0.5) * root0(v), cap: 'point', paint: v => m.root(along(pts, v), [0, -1, 0], false).flex(drop * 0.25, v, ph + i * 0.07).skin(0.6, 0.6).ink(blend(C.ramp(0.3 + v * 0.4), pal.threadAt(v), A)).glow(pal.glow, v ** 4 * 0.4 * A * ctx.lit) })
    m.flex(drop * 0.25, 1, ph + i * 0.07).root(pts[N], [0, -1, 0]); m.held = true; turned(m, pts[N], [0, -1, 0], w * mix(2.5, 4, A), P0.drop, { sides: 5, paint: () => m.skin(0.85, 1).ink(pal.tip).glow(pal.glow2, (0.15 + 0.8 * A) * ctx.lit) }); m.held = false
  }
  m.at()
}
/** Ghaf: its pods hang as strings of seeds, lit one by one as it turns. */
export function beadPod(ctx, m, s, K, r) {
  const { A, H } = K, pal = ctx.pal, o = s.at.p; if (r > 0.3 + 0.6 * A) return
  const drop = Math.min((o[1] - H * 0.05) * 0.8, H * mix(0.04, 0.09, A)); if (drop < H * 0.01) return
  const pts = thread(ctx, m, s.at, drop, H * 0.0012, A * 0.5), n = ctx.count(7) + 2
  m.at(WORLD); m.anchor(o, [0, -1, 0])
  for (let i = 1; i <= n; i++) { const v = i / (n + 0.5); m.flex(drop * 0.35, v * 0.7, s.at.phase); turned(m, along(pts, v), [0, -1, 0], H * 0.0035 * mix(1, 1.6, A), P0.ball, { sides: 5, paint: () => m.skin(0.6, 0.8).ink(blend(K.C.bark, pal.nubAt(v), A)).glow(pal.glow2, (i === n ? 0.9 : 0.25) * A * ctx.lit) }) }
  m.at()
}

/** Grandidier's baobab: its great column becomes a cistern, a netted wall round a column of lit water. */
export function cistern(ctx, m, K) {
  const { A, T } = K; if (A < 0.35) return
  const pal = ctx.pal, tr = T.trunk; K.skip.add(tr)
  m.skin(0.6, 0.85); limbTube(ctx, m, tr, { sides: 14, dense: 1.2, swell: () => 0.45, color: (t, T0) => pal.discAt(0.25 + 0.6 * t), glow: (t, T0, a) => [pal.glow, (0.3 + 0.45 * smooth(0.6, 1, Math.sin(a * 4 + t * 40))) * ctx.lit] })
  STEMS.lattice({ ...ctx, detail: Math.min(ctx.detail, 0.6), g: { ...ctx.g, holes: mix(0.35, 0.85, smooth(0.35, 1, A)) }, rng: ctx.fork('cistern').rng }, m, { limbs: [tr] })
}
/** Grandidier's baobab: its short twigs end in small cups ringed with arms that open to the sky. */
export function polyp(ctx, m, s, K, { r }) {
  const { A, C, H, rng } = K, pal = ctx.pal, o = ctx.once('polyp', q => ({ n: q.int(5, 8), long: q.range(0.6, 1.1), deep: q.range(0.3, 0.6) }))
  const tw = twig(ctx, m, s, K), ph = s.at.phase + r * 0.3, size = size1(ctx, s, H, 0.012, 0.035, 0.5) * mix(0.7, 1.25, A), n = ctx.count(o.n) + 3, dp = o.deep
  if (A < 0.7) leavesOn(ctx, m, s, K, tw, K.keep(0.25), rng)
  m.bind(tw.f1, s.at.phase); m.at(level(tw.e, aim(s, 1.6)), size)
  lathe(m, [[0, 0], [0.12, 0.06], [0.22, dp * 0.6], [0.3, dp], [0.34, dp + 0.05], [0.29, dp + 0.08], [0.18, dp - 0.04], [0, dp - 0.1]], ctx.k(10, 6), {}, v => m.flex(0.1, v * 0.4, ph).skin(0.6, 0.6).ink(blend(C.ramp(0.3 + 0.4 * v), pal.discAt(0.3 + 0.6 * v), A * 0.7), 0.5 + 0.5 * v).glow(pal.glow, v > 0.75 ? 0.5 * A * ctx.lit : 0))
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + r, d = [Math.cos(a), 0, Math.sin(a)], N = ctx.k(5, 3), l = o.long * rng.range(0.8, 1.2), pts = []; let p = [d[0] * 0.3, dp + 0.04, d[2] * 0.3], dir = norm([d[0], 0.8, d[2]])
    for (let j = 0; j <= N; j++) { pts.push(p); p = add(p, mul(dir, l / N)); dir = norm(add(dir, [d[0] * 0.25, -0.12, d[2] * 0.25])) }
    tube(m, pts, { sides: ctx.sides(4), cap: 'round', radius: t => 0.05 * (1 - t * 0.6) * root0(t, 8), paint: t => m.flex(0.35, 0.35 + t * 0.65, ph + a / TAU * 0.2).skin(0.65, 0.55).ink(blend(C.ramp(0.5), pal.threadAt(t), 0.4 + 0.5 * A), 0.6 + 0.4 * t).glow(pal.glow2, smooth(0.7, 1, t) * (0.1 + 0.8 * A) * ctx.lit) })
  }
  m.at()
}

/** Kapok: its plank buttresses rise into fins of living membrane, veined with light; thorns stand out of the trunk. */
export function fins(ctx, m, K) {
  const { A, T, H, C } = K; if (A < 0.15) return
  const pal = ctx.pal, rng = ctx.fork('fins').rng, R = T.trunk.nodes[0].r, n = rng.int(4, 6), a0 = rng.range(0, TAU), k = smooth(0.15, 0.8, A)
  for (let i = 0; i < n; i++) {
    const a = a0 + (i + rng.range(-0.15, 0.15)) * TAU / n, d = [Math.cos(a), 0, Math.sin(a)], sd = [-d[2], 0, d[0]], reach = R * mix(2, 9, k) * rng.range(0.8, 1.2), top = H * mix(0.06, 0.32, k) * rng.range(0.75, 1.15), bow = rng.range(-1, 1) * R * 0.6
    const at = (u, v) => { const x = R * 0.7 + u * reach, h = top * (1 - u) ** 1.8 + R * 0.04, y = v * h - R * 0.03, c = trunkAt(T, Math.max(0, y)); return { p: add(add([c.p[0], y, c.p[2]], mul(d, x)), mul(sd, bow * Math.sin(Math.PI * u) * (0.3 + 0.7 * v) + Math.sin(v * 5 + u * 7) * R * 0.05 * u)), c, y } }
    surface(m.at(), ctx.k(10, 5), ctx.k(9, 5), (u, v) => at(u, v).p, { thin: true, paint: (u, v) => { const { c, y } = at(u, v), ang = Math.atan2(v * (1 - u) ** 1.8, u + 0.05), vein = Math.abs(Math.sin(ang * 9)) ** 24 * smooth(0, 0.3, u), rim = smooth(0.82, 1, v); m.root(c.p, [0, 1, 0], false).bind(c.flex, c.phase).flex(0).skin(mix(0.3, 0.9, A), 0.55).ink(blend(C.bark, pal.discAt(0.3 + 0.5 * v), 0.25 + 0.65 * A), ctx.ground([0, y, 0])).glow(pal.glow, (vein * 0.6 + rim * 0.5) * A * ctx.lit) } })
  }
  const tr = T.trunk, nt = ctx.count(Math.round(mix(10, 70, A)))
  for (let i = 0; i < nt; i++) { const { q, n: nn, p } = onBark(tr, rng.range(0.04, 0.7), rng.range(0, TAU), 0.85), sz = q.r * rng.range(0.1, 0.2); m.at().bind(q.flex, q.phase).flex(0); turned(m, p, norm(add(nn, [0, 0.35, 0])), sz, P0.spine, { sides: ctx.sides(5), paint: v => m.skin(0.3, 0.5).ink(blend(C.bark, pal.tip, v * A)).glow(pal.glow2, v ** 3 * 0.8 * A * ctx.lit) }) }
  m.at()
}
/** Kapok: a pod that has split, pouring out floss that streams in the air, each thread lit at its end. at: { p, flex, phase }. */
export function flossPod(ctx, m, at, size, K, ph) {
  const { A, C, rng } = K, pal = ctx.pal
  m.bind(at.flex, at.phase); m.at(frame(at.p, [0, -1, 0]), size)
  tube(m, [[0, 0, 0], [0.02, 0.2, 0], [0, 0.35, 0]], { sides: 4, radius: t => 0.05 * root0(t), cap: 'point', paint: () => m.flex(0.3, 0, ph).skin(0.3, 0.3).ink(C.twig).glow() })
  lathe(m, [[0, 0.3], [0.18, 0.42], [0.27, 0.7], [0.28, 1.05], [0.2, 1.35], [0.08, 1.55], [0, 1.6]], ctx.k(10, 6), {}, (v, u) => { const seam = Math.abs(Math.cos(u * TAU * 2.5)) ** 30; m.flex(0.3, v * 0.6, ph).skin(0.3, 0.45).ink(blend(C.own('#6b5a2e', pal.backAt(0.3)), pal.throat, seam * A), 0.6 + 0.4 * v).glow(pal.glow, seam * 0.6 * A * ctx.lit) })
  for (let i = 0, n = Math.round(ctx.count(22) * A); i < n; i++) {
    const a = i * GOLDEN, b = rng.range(0.2, 1.3), l = rng.range(1, 2.4) * A, N = ctx.k(5, 3), pts = []; let p = [0, 1.5, 0], dir = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]
    for (let j = 0; j <= N; j++) { pts.push(p); p = add(p, mul(dir, l / N)); dir = norm(add(dir, [0.15, -0.05, 0.08])) }
    surface(m, 1, N, (u, v) => add(pts[Math.round(v * N)], [(u - 0.5) * 0.025, 0, 0]), { thin: true, paint: (u, v) => m.flex(0.6, 0.6 + v * 0.4, ph).skin(0.9, 0.3).ink(pal.threadAt(v)).glow(pal.glow2, smooth(0.8, 1, v) * 0.7 * ctx.lit) })
  }
  m.at()
}
/** Kapok pods on the shoots, a share of them, among palmate leaves. */
export function kapokShoot(ctx, m, s, K, { r }) {
  const tw = twig(ctx, m, s, K); leavesOn(ctx, m, s, K, tw, K.keep(0.6), K.rng)
  if (r < 0.55) flossPod(ctx, m, { p: tw.e, flex: tw.f1, phase: s.at.phase }, K.H * mix(0.014, 0.034, K.A) * (ctx.g.tipSize ?? 1), K, s.at.phase + r)
}

/** One hanging fruit along +y of frame f: yellow on Earth, a lit sac with its stone glowing inside further gone. */
export function sacFruit(ctx, m, f, size, K, ph, { stalk = true, sway = 0.12 } = {}) {
  const { A, C } = K, pal = ctx.pal, glass = A > 0.45
  m.at(f, size)
  if (stalk) tube(m, [[0, 0, 0], [0.02, 0.15, 0], [0, 0.3, 0]], { sides: 3, radius: t => 0.05 * root0(t), cap: 'point', paint: () => m.flex(sway, 0, ph).skin(0.3, 0.3).ink(C.twig).glow() })
  lathe(m, [[0, 0.25], [0.28, 0.32], [0.46, 0.55], [0.5, 0.78], [0.44, 1.02], [0.26, 1.2], [0, 1.25]], ctx.k(12, 7), { glass }, (v, u) => { const vein = Math.abs(Math.cos(u * TAU * 3 + v * 2)) ** 20 * Math.sin(Math.PI * v); m.flex(sway, 0.2 + v * 0.8, ph).skin(glass ? 0.85 - vein * 0.3 : 0.35, 0.85, glass ? 0.25 : 0.05).ink(blend(C.own('#d9c24a', pal.disc), pal.rim, v * 0.25 + vein * A * 0.4), 0.65 + 0.35 * v).glow(pal.glow, vein * 0.7 * A * ctx.lit) })
  if (glass) turned(m, [0, 0.55, 0], [0, 1, 0], 0.2, P0.ball, { sides: ctx.sides(6), paint: () => m.flex(sway, 0.7, ph).skin(0.7, 0.8).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) })
  m.at()
}
/** Marula: plums hang in clusters among the compound leaves; further gone they swell into sacs with their stones alight. */
export function plums(ctx, m, s, K, { r }) {
  const { A, H, rng } = K, tw = twig(ctx, m, s, K), ph = s.at.phase, n = 1 + Math.floor(r * 3.5)
  leavesOn(ctx, m, s, K, tw, K.keep(0.35), rng)
  for (let i = 0; i < n; i++) { const t = 0.5 + 0.5 * (i + 0.5) / n, q = tw.bez(t); m.bind(mix(tw.f0, tw.f1, t), ph); sacFruit(ctx, m, frame(q, norm([rng.range(-0.4, 0.4), -1, rng.range(-0.4, 0.4)])), H * mix(0.01, 0.034, A) * (ctx.g.tipSize ?? 1) * rng.range(0.8, 1.2), K, ph + i * 0.1) }
}
/** Marula: fallen fruit lies glowing in the grass round the trunk, as it ferments. */
export function windfall(ctx, m, K) {
  const { A, H, T } = K; if (A < 0.3) return
  const rng = ctx.fork('windfall').rng, n = ctx.count(Math.round(mix(4, 22, A))), reach = H * T.plan.spread * 0.55
  for (let i = 0; i < n; i++) {
    const a = rng.range(0, TAU), d = reach * Math.sqrt(rng.range(0.05, 1)) + T.trunk.nodes[0].r * 1.5, size = H * mix(0.015, 0.038, A) * rng.range(0.7, 1.2), dir = norm([Math.cos(a + 1.3), rng.range(-0.15, 0.15), Math.sin(a + 1.3)]), c = [Math.cos(a) * d, size * 0.47, Math.sin(a) * d]
    m.at().bind(0, 0).flex(0); sacFruit(ctx, m, frame(add(c, mul(dir, -0.75 * size)), dir), size, K, i * 0.1, { stalk: false, sway: 0 })
  }
}

/** Moreton Bay fig: roots that came down from the crown wrap its trunk and fuse into a net; further gone the net is most of what you see. */
export function strangler(ctx, m, K) {
  const { A, T, H, C } = K; if (A < 0.25) return
  const pal = ctx.pal, rng = ctx.fork('strangler').rng, tr = T.trunk, R = tr.nodes[0].r, n = rng.int(7, 12), topY = tr.nodes[tr.nodes.length - 1].p[1] * mix(0.35, 0.9, smooth(0.25, 1, A)), w = R * 0.2, limbs = []
  for (let i = 0; i < n; i++) {
    const a0 = (i + rng.range(-0.3, 0.3)) / n * TAU, turns = (i % 2 ? 1 : -1) * rng.range(0.25, 0.7), J = 14, top = topY * rng.range(0.7, 1), nodes = []
    for (let j = 0; j <= J; j++) { const t = j / J, y = mix(-w, top, t), c = trunkAt(T, Math.max(0, y)), a = a0 + turns * TAU * t, rad = c.r * 1.02 + w * 0.5 + (1 - t) ** 3 * R * 2.4; nodes.push({ p: [c.p[0] + Math.cos(a) * rad, y, c.p[2] + Math.sin(a) * rad], r: w * (1 + 0.9 * (1 - t) ** 2) * (1 - 0.15 * t), flex: c.flex, phase: c.phase, t: c.flex }) }
    limbs.push({ nodes, depth: 1 })
  }
  const field = limbField({ limbs }, { blend: 0.9 }), cell = w / (ctx.detail > 0.75 ? 2 : ctx.detail > 0.4 ? 1.8 : 1.6)
  implicit(m.at(), { min: field.min, max: field.max, cell, limit: 2.5e6, near: field.near, write(x, y, z) { const q = field.where(x, y, z), p = [x, y, z]; m.skin(0.3, 0.45).root(q.axis, [0, 1, 0], false).bind(q.flex, q.phase).flex(0).ink(ctx.mark(blend(C.bark, pal.stemAt(0.2 + 0.5 * clamp(y / H)), 0.25 + 0.6 * A), p, q.t), ctx.ground(p) * (1 - smooth(0.1, 0.6, q.d / w) * 0.3)).glow(pal.glow, smooth(0.15, 0.6, q.d / w) * 0.7 * A * ctx.lit) } })
}
/** Moreton Bay fig: aerial roots drop from the limbs; some reach the ground and become props, the rest hang with lit tips. */
export function aerialRoot(ctx, m, s, K, r) {
  const { A, H, C } = K, pal = ctx.pal, o = s.at.p; if (r > 0.3 + 0.7 * A || o[1] < H * 0.12) return
  const reach = r < 0.1 + 0.25 * A, drop = reach ? o[1] + H * 0.01 : Math.min(o[1] * 0.85, H * mix(0.05, 0.35, A) * (0.5 + r)), N = ctx.k(10, 5), w = H * mix(0.002, 0.005, A) * (reach ? 1.6 : 1)
  const pts = Array.from({ length: N + 1 }, (_, j) => { const v = j / N; return add(o, [Math.sin(v * 3 + s.at.phase * 7) * drop * 0.03 * v, -drop * v, Math.cos(v * 2.3) * drop * 0.03 * v]) })
  if (reach) { // a prop: grounded, swaying less the nearer the ground
    m.at(); tube(m, pts, { sides: ctx.sides(5), cap: 'round', keepRoot: true, radius: v => w * (0.5 + 0.9 * v) * root0(v, 20), paint: (v, a, p) => { const q = pts[Math.round(v * N)]; m.root(q, [0, 1, 0], false).bind(s.at.flex * (1 - v), s.at.phase).flex(0).skin(0.3, 0.4).ink(ctx.mark(blend(C.bark, pal.stemAt(0.3), 0.3 + 0.6 * A), p, 0.3), ctx.ground(p)).glow(pal.glow, smooth(0.7, 1, Math.sin(v * 31 + a)) * 0.4 * A * ctx.lit) } })
    return
  }
  m.at(WORLD); m.anchor(o, [0, -1, 0])
  tube(m, pts, { sides: ctx.sides(4), cap: 'round', radius: v => w * (1 - v * 0.4) * root0(v, 20), paint: v => m.flex(drop * 0.3, v, s.at.phase).skin(0.4, 0.5).ink(blend(C.bark, pal.threadAt(v), A * 0.7)).glow(pal.glow, v ** 4 * 0.5 * A * ctx.lit) })
  turned(m, pts[N], [0, -1, 0], w * 1.4, P0.ball, { sides: ctx.sides(6), paint: () => m.skin(0.7, 0.9).ink(pal.tip).glow(pal.glow2, (0.2 + 0.7 * A) * ctx.lit) })
  m.at()
}
/** Moreton Bay fig: figs crowd along the shoots, turning clear with their seeds alight. */
export function figs(ctx, m, s, K, { r }) {
  const { A, C, H, rng } = K, pal = ctx.pal, tw = twig(ctx, m, s, K), ph = s.at.phase, n = 1 + Math.floor(r * 2.99), glass = A > 0.55
  leavesOn(ctx, m, s, K, tw, K.keep(0.6), rng)
  for (let i = 0; i < n; i++) {
    const t = 0.25 + 0.75 * (i + 0.5) / n, q = tw.bez(t), a = rng.range(0, TAU), size = H * mix(0.005, 0.011, A) * rng.range(0.8, 1.2) * (ctx.g.tipSize ?? 1)
    m.bind(mix(tw.f0, tw.f1, t), ph); m.at(frame(q, norm([Math.cos(a), -0.3, Math.sin(a)])), size)
    lathe(m, [[0, 0], [0.18, 0.15], [0.42, 0.45], [0.55, 0.9], [0.5, 1.3], [0.3, 1.55], [0.1, 1.62], [0, 1.6]], ctx.k(8, 6), { glass }, v => m.flex(0.06, v, ph).skin(glass ? 0.8 : 0.3, 0.7).ink(blend(C.own('#5b3a5e', pal.discAt(v)), pal.rim, smooth(0.8, 1, v) * A), 0.6 + 0.4 * v).glow(pal.glow2, smooth(0.9, 1, v) * (0.1 + 0.7 * A) * ctx.lit))
    if (glass) for (let k = 0; k < 3; k++) turned(m, [Math.cos(k * 2.4) * 0.18, 0.55 + k * 0.25, Math.sin(k * 2.4) * 0.18], [0, 1, 0], 0.12, P0.bead, { sides: 4, paint: () => m.ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) })
  }
  m.at()
}

/** Mountain birch: its paper bark peels in long ribbons that stream from the stems, lit along their edges. */
export function ribbons(ctx, m, K) {
  const { A, T, H, C } = K; if (A < 0.15) return
  const pal = ctx.pal, rng = ctx.fork('ribbons').rng, white = C.own('#e8e2d2', pal.rim, -0.1)
  for (const l of T.limbs) {
    const r0 = l.nodes[0].r; if (l.kind || l.depth > 1 || r0 < H * 0.006) continue
    for (let k = 0, n = ctx.count(Math.round(mix(2, 12, A) * (l.depth === 0 || l.leader ? 2 : 1))); k < n; k++) {
      const { q, y, n: nn, side, p } = outBark(l, rng.range(0.1, 0.85), 1.1, rng), L = H * mix(0.03, 0.2, A) * rng.range(0.6, 1.3), w = q.r * rng.range(0.8, 1.4) * mix(1, 1.5, A), N = ctx.k(12, 6), twist = rng.range(-3, 3), path = [p], ph = q.phase + k * 0.1
      let d = norm(add(mul(y, -0.5), nn))
      for (let j = 0; j < N; j++) { path.push(add(path[j], mul(d, L / N))); d = norm(add(d, add(mul(nn, 0.05), [0, -0.22, 0]))) }
      m.at(); m.bind(q.flex, q.phase)
      surface(m, 2, N, (u, v) => { const j = Math.round(v * N), ang = twist * v * v; return add(path[j], mul(add(mul(side, Math.cos(ang)), mul(nn, Math.sin(ang))), (u - 0.5) * w * (1 - 0.4 * v))) },
        { thin: true, paint: (u, v) => { const e = Math.abs(u - 0.5) * 2, dash = smooth(0.8, 0.95, Math.sin(v * 37 + u * 3 + k)) * (1 - e); m.root(path[Math.round(v * N)], y, false).flex(L * 0.35, v, ph).skin(mix(0.4, 0.85, A), 0.45).ink(white.map((c, i) => mix(c, pal.base[i], dash * 0.8)), 0.6 + 0.4 * v).glow(pal.glow2, (smooth(0.7, 1, e) * 0.5 + dash * 0.6) * A * ctx.lit) } })
    }
  }
  m.at()
}
/** Mountain birch: its round leaves turn to clear coins on hair-thin stalks that tremble and wink; a catkin hangs as a string of beads. */
export function coins(ctx, m, s, K, { r }) {
  const { A, C, H, rng } = K, pal = ctx.pal, tw = twig(ctx, m, s, K), ph = s.at.phase, n = ctx.count(3) + 2
  for (let i = 0; i < n; i++) {
    const t = 0.3 + 0.7 * (i + 0.5) / n, q = tw.bez(t), a = i * 2.4 + r * 6, len = H * mix(0.009, 0.022, A) * rng.range(0.8, 1.2) * (ctx.g.tipSize ?? 1), dir = norm([Math.cos(a), 0.2 + rng.range(-0.3, 0.5), Math.sin(a)]), p2 = ph + i * 0.13
    m.bind(mix(tw.f0, tw.f1, t), ph); m.at(level(q, dir), len)
    tube(m, [[0, 0, 0], [0, 0.5, 0.05], [0, 1, 0]], { sides: 3, radius: v => 0.03 * root0(v), cap: 'point', paint: v => m.flex(0.5, v * 0.5, p2).skin(0.4, 0.4).ink(C.twig).glow() })
    surface(m, ctx.k(10, 6), 2, (u, v) => { const phi = u * TAU, rr = 0.55 * v; return [Math.sin(phi) * rr, 1.5 - Math.cos(phi) * rr, 0.08 * v * v] },
      { loop: true, thin: true, paint: (u, v, p) => m.flex(0.5, clamp(p[1] / 2.05), p2).skin(mix(0.6, 0.95, A), 0.7, A * 0.4).ink(blend(C.ramp(0.3 + 0.4 * v), pal.rim, A * 0.5 * v)).glow(pal.glow2, smooth(0.85, 1, v) * (0.05 + 0.6 * A) * ctx.lit) })
  }
  if (r < 0.5) { // a catkin, as a string of beads
    const e = tw.e, L = H * mix(0.02, 0.045, A), nb = ctx.count(5) + 2
    m.bind(tw.f1, ph); m.at(WORLD); m.anchor(e, [0, -1, 0])
    for (let k = 0; k < nb; k++) { const v = k / nb; m.flex(L * 0.4, v, ph); turned(m, add(e, [0, -L * v, 0]), [0, -1, 0], L / nb * 0.55 * (1 - v * 0.3), P0.bead, { sides: 5, paint: () => m.skin(0.6, 0.7).ink(blend(C.twig, pal.nubAt(v), A)).glow(pal.glow2, (k === nb - 1 ? 0.9 : 0.15) * A * ctx.lit) }) }
  }
  m.at()
}
/** Kapok: pods that have split hang from the limbs, pouring out floss. */
export function kapokHang(ctx, m, s, K, r) { if (r < 0.15 + 0.45 * K.A && s.at.p[1] > K.H * 0.3) flossPod(ctx, m, s.at, K.H * mix(0.016, 0.036, K.A) * (ctx.g.tipSize ?? 1), K, s.at.phase + r) }
