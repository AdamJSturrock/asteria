// Team kin1: the conifers. Needles, cones and crowns, each turning into its alien twin as the dial turns (k = how far it has gone).
import { add, clamp, cross, frame, GOLDEN, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { blend } from '../core/color.js'
import { fbm } from '../core/noise.js'
import { surface, tube, turned } from '../core/shapes.js'
import { implicit } from '../core/implicit.js'
import { blob } from './swell.js'
import { aim, along, lathe, leavesOn, level, limbAt, P0, root0, trunkAt, twig, WORLD } from './kin1.js'

const turn = A => smooth(0.1, 0.85, A)
const sized = (ctx, s, K, c, lo, hi) => clamp(s.len * K.grow * c, K.H * lo, K.H * hi) * (ctx.g.tipSize ?? 1)

/** Black spruce: the dense club at the top of its spire swells into a stack of fused knobs, each bristling evenly with lit spines. */
export function clubTop(ctx, m, K) {
  const { A, T, H, C } = K; if (A < 0.3) return
  const pal = ctx.pal, rng = ctx.fork('club').rng, k = smooth(0.3, 1, A), tr = T.trunk, top = tr.nodes[tr.nodes.length - 1].p[1], R = H * mix(0.018, 0.04, k), balls = []
  for (let i = 0, n = rng.int(2, 3), y = top - R * 0.6; i < n; i++) { const r = R * (1 - i * 0.22), c = trunkAt(T, y); balls.push({ p: c.p, r }); y -= r * 1.5 }
  const seed = rng.range(0, 99), body = blob(balls, 0.9), pores = (x, y, z) => smooth(0.2, 0.5, fbm(x / R * 4 + seed, y / R * 4, z / R * 4, 2))
  implicit(m.at(), { ...body, cell: R / (ctx.detail > 0.6 ? 7 : 4.5), write(x, y, z, nx, ny) { const c = trunkAt(T, Math.min(y, top)), pore = pores(x, y, z); m.root(c.p, [0, 1, 0], false).bind(c.flex, c.phase).flex(0).skin(0.45, 0.6).ink(ctx.mark(blend(C.ramp(0.35), pal.discAt(0.3 + 0.4 * pore), k * 0.6).map(v => v * (1 - pore * 0.3)), [x, y, z], 0.9), 0.55 + 0.45 * smooth(-0.6, 0.6, ny)).glow(pal.glow, pore * 0.5 * k * ctx.lit) } })
  for (const b of balls) for (let i = 0, n = ctx.count(Math.round(mix(30, 70, k) * b.r / R)) + 6; i < n; i++) { // spines spread evenly over each knob
    const y = 1 - (i + 0.5) / n * 2, rr = Math.sqrt(1 - y * y), a = i * GOLDEN, q = body.pull(add(b.p, mul([Math.cos(a) * rr, y, Math.sin(a) * rr], b.r * 1.3))); if (!q) continue
    const c = trunkAt(T, Math.min(q.p[1], top)); m.at().bind(c.flex, c.phase).flex(0)
    turned(m, mad(q.p, q.n, -R * 0.05), q.n, R * mix(0.1, 0.17, k) * rng.range(0.8, 1.2), P0.spine, { sides: 3, paint: v => m.flex(R * 0.08, v, c.phase).skin(0.5, 0.6).ink(blend(C.ramp(0.5), pal.tip, v)).glow(pal.glow2, v ** 3 * 0.9 * k * ctx.lit) })
  }
  m.at()
}
/** Black spruce: rime that never melts, beads strung under its drooping shoots, the last one lit. */
export function rime(ctx, m, s, K, { r }) {
  const { A, H, C } = K, pal = ctx.pal, tw = twig(ctx, m, s, K), ph = s.at.phase, n = 1 + Math.floor(r * 2.5)
  leavesOn(ctx, m, s, K, tw, K.keep(0.5), K.rng)
  for (let i = 0; i < n; i++) {
    const t = 0.5 + 0.5 * (i + 0.5) / n, q = tw.bez(t), L = H * mix(0.012, 0.035, A) * (0.7 + 0.6 * ((r * 7 + i * 0.37) % 1)), nb = 3 + Math.round(A * 2)
    m.bind(mix(tw.f0, tw.f1, t), ph); m.at(WORLD); m.anchor(q, [0, -1, 0]); let y = 0
    for (let j = 0; j < nb; j++) { const sz = L / nb * 0.5 * (1 - j * 0.12); m.flex(L * 0.4, y / L, ph + i * 0.1); turned(m, add(q, [0, -y, 0]), [0, -1, 0], sz, P0.bead, { sides: ctx.sides(5), paint: () => m.skin(0.85, 0.95, 0.3).ink(blend(pal.rim, pal.nubAt(j / nb), 0.4)).glow(pal.glow2, (j === nb - 1 ? 0.9 : 0.1) * (0.2 + 0.8 * A) * ctx.lit) }); y += sz * 1.8 }
  }
  m.at()
}

/** Norway spruce: its hanging branchlets become curtains of threads, sparks running down them. */
export function curtain(ctx, m, s, K, { r }) {
  const { A, H, C, rng } = K, pal = ctx.pal, tw = twig(ctx, m, s, K), ph = s.at.phase, n = 2 + Math.floor(r * 2.99)
  leavesOn(ctx, m, s, K, tw, K.keep(0.4), rng)
  for (let i = 0; i < n; i++) {
    const t = 0.4 + 0.6 * (i + 0.5) / n, q = tw.bez(t), drop = Math.min(q[1] * 0.9, H * mix(0.025, 0.1, A) * rng.range(0.6, 1.3)), N = ctx.k(8, 4), w = H * 0.0011, sw = rng.range(0, TAU)
    const pts = Array.from({ length: N + 1 }, (_, j) => { const v = j / N; return add(q, [Math.sin(v * 4 + sw) * drop * 0.03 * v, -drop * v, Math.cos(v * 3 + sw) * drop * 0.03 * v]) })
    m.bind(mix(tw.f0, tw.f1, t), ph); m.at() // a hanging branchlet is a stem: every ring pivots on its own point
    tube(m, pts, { sides: 3, keepRoot: true, radius: v => w * (1 - 0.5 * v) * root0(v), cap: 'round', paint: v => m.root(along(pts, v), [0, -1, 0], false).flex(drop * 0.25, v, ph + i * 0.07).skin(0.5, 0.6).ink(blend(C.ramp(0.3 + 0.3 * v), pal.threadAt(v), A)).glow(pal.glow, (0.05 + v ** 3 * 0.6) * A * ctx.lit) })
    if (A > 0.3) for (let j = 1, nb = Math.round(A * 3); j <= nb; j++) { const v = j / (nb + 0.5), p = along(pts, v); m.flex(drop * 0.25, v, ph + i * 0.07).root(p, [0, -1, 0]); m.held = true; turned(m, p, [0, -1, 0], w * 2.2, P0.bead, { sides: 3, paint: () => m.skin(0.7, 0.9).ink(pal.tip).glow(pal.glow2, 0.8 * ctx.lit) }); m.held = false }
  }
  m.at()
}
/** Norway spruce: long cones hang from its upper limbs; further gone each is a segmented body that wriggles, lit between its rings. */
export function larvaCone(ctx, m, s, K, r) {
  const { A, H, C } = K, pal = ctx.pal, o = s.at.p; if (o[1] < H * 0.5 || r > 0.35 + 0.4 * A) return
  const k = turn(A), L = Math.min(o[1] * 0.5, H * mix(0.025, 0.07, k) * (0.8 + 0.4 * r)), N = ctx.k(14, 7), seg = Math.round(mix(9, 14, k)), a = r * 30, ph = s.at.phase, w = L * mix(0.17, 0.15, k)
  const pts = Array.from({ length: N + 1 }, (_, j) => { const v = j / N; return add(o, [Math.sin(a) * L * 0.25 * v * v * k, -L * v, Math.cos(a) * L * 0.25 * v * v * k]) })
  m.bind(s.at.flex, s.at.phase); m.at(WORLD); m.anchor(o, [0, -1, 0])
  tube(m, pts, { sides: ctx.sides(7), cap: 'round', radius: t => w * root0(t, 6) * Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.92)) ** 0.5 * (0.82 + 0.18 * Math.abs(Math.sin(t * seg * Math.PI)) ** 0.5), section: (c, t) => 1 + 0.18 * (1 - k * 0.6) * Math.abs(Math.sin(c * 3 + t * seg * 3)) ** 3,
    paint: (t, c) => { const ring = Math.abs(Math.sin(t * seg * Math.PI)), g = (1 - ring) ** 4; m.flex(L * mix(0.15, 0.5, k), t, ph).skin(0.35 + 0.3 * k, 0.5 + 0.3 * k).ink(blend(C.own('#7a5034', pal.backAt(0.3)), pal.discAt(0.3 + 0.6 * t), k * 0.6).map(x => x * (0.6 + 0.4 * ring)), 0.6 + 0.4 * ring).glow(pal.glow2, g * 0.8 * k * ctx.lit) } })
  m.at()
}

/** European larch: its needle tufts become urchins of lit spines, golden, and its little cones open like roses. */
export function urchins(ctx, m, s, K, { r }) {
  const { A, C, H, rng } = K, pal = ctx.pal, k = turn(A), tw = twig(ctx, m, s, K), ph = s.at.phase, n = 1 + Math.floor(r * 2.5), gold = C.own('#e8a02a', pal.disc, -0.2)
  for (let i = 0; i < n; i++) {
    const t = 0.3 + 0.7 * (i + 0.5) / n, q = tw.bez(t), size = sized(ctx, s, K, mix(0.13, 0.22, k), 0.01, 0.04) * rng.range(0.8, 1.2), p2 = ph + i * 0.1, ns = ctx.count(Math.round(mix(7, 12, k))) + 3
    m.bind(mix(tw.f0, tw.f1, t), ph); m.at(level(q, norm([rng.range(-1, 1), 0.8, rng.range(-1, 1)])), size)
    turned(m, [0, -0.05, 0], [0, 1, 0], 0.09, P0.ball, { sides: ctx.sides(5), paint: () => m.flex(0.1, 0, p2).skin(0.4, 0.5).ink(C.twig).glow() })
    for (let j = 0; j < ns; j++) { const y = 1 - (j + 0.5) / ns * 1.7, rr = Math.sqrt(Math.max(0, 1 - y * y)), b = j * GOLDEN, d = norm([Math.cos(b) * rr, y + 0.5, Math.sin(b) * rr]); turned(m, [0, 0.1, 0], d, 0.06, [[0, 0], [0.6, 0.3], [0.3, 7 * mix(0.8, 1.2, k)], [0, 9 * mix(0.8, 1.2, k)]], { sides: 3, paint: v => m.flex(0.12, v, p2).skin(0.55, 0.6).ink(blend(blend(C.ramp(0.35 + 0.4 * v), gold, A * 0.6), pal.tip, smooth(0.7, 1, v) * k)).glow(pal.glow2, smooth(0.75, 1, v) * (0.1 + 0.8 * k) * ctx.lit) }) }
    m.at()
  }
  if (r < 0.4) { // a cone stands up on the shoot and opens its scales like a rose
    const size = sized(ctx, s, K, mix(0.1, 0.16, k), 0.008, 0.03); m.bind(tw.f1, ph); m.at(level(tw.e, aim(s, 2)), size)
    for (let ring = 0; ring < 3; ring++) for (let j = 0; j < 5; j++) {
      const b = j / 5 * TAU + ring * 0.6, out = [Math.cos(b), 0, Math.sin(b)], side = [-Math.sin(b), 0, Math.cos(b)], open = (0.25 + ring * 0.3) * mix(0.6, 1.3, k), len = 0.5 - ring * 0.08
      surface(m, 2, 2, (u, v) => { const x = (u - 0.5) * 2, w = 0.22 * Math.sin(Math.PI * Math.min(1, v * 0.8 + 0.2)); return add(add([0, 0.05 + ring * 0.08, 0], mul(out, len * v * Math.sin(open) + 0.05)), add(mul(side, x * w), [0, len * v * Math.cos(open) - x * x * w * 0.3, 0])) },
        { thin: true, paint: (u, v) => m.flex(0.08, v, ph).skin(0.5, 0.5).ink(blend(C.own('#a86a3a', pal.disc), pal.rim, v * k * 0.6), 0.55 + 0.45 * v).glow(pal.glow2, (1 - v) * 0.6 * k * ctx.lit) })
    }
    turned(m, [0, 0.05, 0], [0, 1, 0], 0.1, P0.bead, { sides: 5, paint: () => m.ink(pal.tip).glow(pal.glow2, (0.1 + 0.8 * k) * ctx.lit) })
    m.at()
  }
}

/** Italian stone pine: small jellies at the needle tufts while the change is young. */
export function jelly(ctx, m, s, K, { r }) {
  const { A, H, C } = K, pal = ctx.pal, tw = twig(ctx, m, s, K), ph = s.at.phase + r * 0.3, size = sized(ctx, s, K, 0.16, 0.012, 0.035)
  leavesOn(ctx, m, s, K, tw, K.keep(0.6), K.rng)
  m.bind(tw.f1, s.at.phase); m.at(frame(tw.e, norm([s.step[0] * 0.2, -1, s.step[2] * 0.2])), size)
  tube(m, [[0, 0, 0], [0, 0.15, 0], [0, 0.3, 0]], { sides: 3, radius: v => 0.03 * root0(v), cap: 'point', paint: v => m.flex(0.3, v * 0.2, ph).skin(0.4, 0.4).ink(C.twig).glow() })
  surface(m, ctx.k(12, 8), ctx.k(4, 3), (u, v) => { const a = u * TAU, rr = 0.5 * Math.sin(v * Math.PI * 0.55) * (1 + 0.06 * Math.sin(a * 8) * v); return [Math.cos(a) * rr, 0.3 + 0.5 * (1 - Math.cos(v * Math.PI * 0.55)), Math.sin(a) * rr] },
    { loop: true, thin: true, paint: (u, v) => m.flex(0.3, 0.2 + v * 0.4, ph).skin(0.92, 0.7, 0.2).ink(blend(pal.discAt(0.3 + 0.5 * v), pal.rim, 0.3)).glow(pal.glow2, smooth(0.8, 1, v) * 0.6 * ctx.lit) })
  for (let j = 0; j < 6; j++) { const b = j / 6 * TAU + r; tube(m, [0, 0.4, 0.8, 1.2].map(v => [Math.cos(b) * 0.42 * (1 - v * 0.1), 0.65 + v * 1.1, Math.sin(b) * 0.42 * (1 - v * 0.1)]), { sides: 3, radius: v => 0.02 * root0(v), cap: 'round', paint: v => m.flex(0.3, 0.6 + v * 0.4, ph).skin(0.7, 0.5).ink(pal.threadAt(v)).glow(pal.glow2, smooth(0.8, 1, v) * 0.8 * ctx.lit) }) }
  m.at()
}
/** Italian stone pine: its umbrella crown becomes one living bell, ribbed with light, its rim streaming tentacles; it beats over the tree. */
export function parasol(ctx, m, K) {
  const { A, T, H, C } = K; if (A < 0.42) return
  const pal = ctx.pal, rng = ctx.fork('parasol').rng, k = smooth(0.42, 1, A), tr = T.trunk, top = tr.nodes[tr.nodes.length - 1], c = top.p
  // How high the crown reaches at each distance from the trunk, so the bell clears every limb and shoot under it.
  const bins = new Float32Array(12).fill(-1e9); let R = 0
  const see = p => { const d = Math.hypot(p[0] - c[0], p[2] - c[2]); R = Math.max(R, d); return d }
  const pts = []; for (const l of T.limbs) if (!l.kind && l.depth) for (const q of l.nodes) pts.push(q.p)
  for (const s of T.sprays) pts.push(add(s.at.p, s.step))
  for (const p of pts) see(p); R *= 1.08
  for (const p of pts) { const b = Math.min(11, Math.floor(see(p) / R * 12)); bins[b] = Math.max(bins[b], p[1]) }
  for (let b = 10; b >= 0; b--) bins[b] = Math.max(bins[b], bins[b + 1]) // the envelope seen from outside in
  const roof = d => { const f = clamp(d / R * 12 - 0.5, 0, 11), i = Math.floor(f), j = Math.min(11, i + 1); return mix(bins[i], bins[j], f - i) + H * 0.065 } // clear of the needles too
  const apex = roof(0) + H * 0.02, lobes = rng.int(7, 11), amp = R * mix(0.06, 0.12, k), ph = top.phase, sway = v => m.flex(amp, v, ph)
  m.bind(top.flex, top.phase); m.at(WORLD); m.anchor(c, [0, 1, 0])
  // the stalk that carries it on the trunk
  tube(m, [mad(c, [0, -1, 0], H * 0.01), add(c, [0, (apex - c[1]) * 0.5, 0]), [c[0], apex - H * 0.005, c[2]]], { sides: ctx.sides(6), radius: v => tr.nodes[0].r * 0.25 * (1 - v * 0.3), cap: 'round', paint: () => sway(0).skin(0.6, 0.6).ink(pal.discAt(0.3)).glow(pal.glow, 0.3 * ctx.lit) })
  const at = (u, v) => { const a = u * TAU, rr = R * v * (1 + 0.06 * Math.sin(a * lobes) * v ** 3), skirt = smooth(0.82, 1, v), y = mix(apex, roof(rr), smooth(0, 0.35, v)) - skirt * R * 0.18 + 0.02 * R * Math.sin(a * lobes * 2) * v ** 4; return [c[0] + Math.cos(a) * rr * (1 - skirt * 0.06), y, c[2] + Math.sin(a) * rr * (1 - skirt * 0.06)] }
  const nu = ctx.k(Math.max(48, lobes * 6), 24)
  surface(m, nu, ctx.k(14, 8), at, { loop: true, thin: true, paint: (u, v) => { const canal = Math.abs(Math.cos(u * TAU * lobes)) ** 24 * smooth(0.05, 0.3, v); sway(v * 0.6).skin(0.9, 0.75, 0.25).ink(blend(pal.discAt(0.25 + 0.6 * v), pal.rim, v * 0.3 + canal * 0.3), 0.7 + 0.3 * v).glow(pal.glow, (canal * 0.8 + smooth(0.9, 1, v) * 0.5) * ctx.lit) } })
  for (let i = 0, n = ctx.count(Math.round(mix(18, 36, k))) + 6; i < n; i++) { // tentacles stream from the rim
    const u = Math.round((i + rng.range(-0.3, 0.3)) / n * nu) / nu, e = at(u, 1), a = u * TAU, L = Math.min(e[1] * 0.8, H * mix(0.12, 0.32, k) * rng.range(0.6, 1.2)), N = ctx.k(12, 6), w = H * 0.0028, q = rng.range(0, TAU)
    const path = Array.from({ length: N + 1 }, (_, j) => { const v = j / N; return add(e, [Math.cos(a) * L * 0.1 * Math.sin(Math.PI * v) + Math.sin(v * 6 + q) * L * 0.04 * v, -L * v, Math.sin(a) * L * 0.1 * Math.sin(Math.PI * v) + Math.cos(v * 5 + q) * L * 0.04 * v]) })
    tube(m, path, { sides: ctx.sides(4), radius: v => w * (1.2 - v * 0.7), cap: 'round', paint: v => sway(0.6 + v * 0.4).skin(0.75, 0.55).ink(pal.threadAt(v * 0.8 + 0.2), 0.65 + 0.35 * v).glow(pal.glow2, smooth(0.85, 1, v) * 0.9 * ctx.lit) })
  }
  m.at()
}

/** Japanese black pine: its pruned clouds of needles become cushions of nubs, white candles standing lit out of them. */
export function cloudPad(ctx, m, s, K, { r }) {
  const { A, C, H, rng } = K, pal = ctx.pal, k = turn(A), tw = twig(ctx, m, s, K), ph = s.at.phase, size = sized(ctx, s, K, mix(0.25, 0.35, k), 0.025, 0.08) * (0.8 + 0.4 * r)
  if (A < 0.7) leavesOn(ctx, m, s, K, tw, K.keep(0.2), rng)
  m.bind(tw.f1, ph); m.at(level(tw.e, [s.step[0] * 0.15, 1, s.step[2] * 0.15]), size)
  const sw = v => m.flex(0.08, v, ph), flat = mix(0.3, 0.45, k)
  lathe(m, [[0, -0.02], [0.4, 0.0], [0.56, 0.06 * flat / 0.3], [0.58, 0.14 * flat / 0.3], [0.48, 0.24 * flat / 0.3], [0.26, 0.3 * flat / 0.3], [0, 0.32 * flat / 0.3]], ctx.k(14, 8), {}, (v, u) => sw(v * 0.3).skin(0.4, 0.5).ink(blend(C.ramp(0.25 + 0.4 * v), pal.discAt(0.3 + 0.4 * v), k * 0.5), 0.55 + 0.45 * v).glow(pal.glow, smooth(0.8, 1, v) * 0.2 * k * ctx.lit))
  for (let i = 0, n = ctx.count(Math.round(mix(6, 12, k))) + 3; i < n; i++) { const a = i * GOLDEN + r, q = 0.5 * Math.sqrt((i + 0.5) / n), y = 0.32 * flat / 0.3 * (1 - (q / 0.58) ** 2) * 0.95; turned(m, [Math.cos(a) * q, y, Math.sin(a) * q], norm([Math.cos(a) * q, 0.8, Math.sin(a) * q]), 0.06 * mix(0.8, 1.2, k), P0.bead, { sides: 3, paint: v => sw(0.3 + v * 0.1).skin(0.5, 0.55).ink(blend(C.ramp(0.45 + 0.3 * v), pal.nubAt(v), k * 0.7)).glow(pal.glow2, v ** 3 * 0.5 * k * ctx.lit) }) }
  for (let i = 0, n = 1 + Math.floor(r * 2.5 * k); i < n; i++) { const a = i * 2.4 + r * 4, q = 0.15 * i; turned(m, [Math.cos(a) * q, 0.28 * flat / 0.3, Math.sin(a) * q], [Math.cos(a) * 0.15, 1, Math.sin(a) * 0.15], mix(0.06, 0.1, k), P0.club, { sides: ctx.sides(4), paint: v => sw(0.3 + v * 0.3).skin(0.6, 0.7).ink(blend(C.own('#f2efe2', pal.rim, -0.2), pal.tip, v)).glow(pal.glow2, smooth(0.6, 1, v) * (0.2 + 0.75 * k) * ctx.lit) }) }
  m.at()
}

/** Scots pine: its paired needles open into bottle brushes, every bristle lit at the end, under limbs that smoulder orange. */
export function brush(ctx, m, s, K, { r }) {
  const { A, C, H, rng } = K, pal = ctx.pal, k = turn(A), tw = twig(ctx, m, s, K), ph = s.at.phase
  if (A < 0.75) leavesOn(ctx, m, s, K, tw, K.keep(0.25), rng)
  const L = sized(ctx, s, K, mix(0.35, 0.6, k), 0.03, 0.1), N = ctx.k(6, 4), dir = aim(s, 2.2), pts = []
  let p = tw.e, d = dir; for (let j = 0; j <= N; j++) { pts.push(p); p = mad(p, d, L / N); d = norm(add(d, [0, 0.12, 0])) }
  m.bind(tw.f1, ph); m.at(WORLD); m.anchor(tw.e, dir)
  tube(m, pts, { sides: 4, radius: v => L * 0.03 * root0(v) * (1 - 0.6 * v), cap: 'round', paint: v => m.flex(L * 0.15, v, ph).skin(0.4, 0.4).ink(blend(C.twig, pal.stemAt(0.7), k)).glow() })
  for (let i = 0, n = ctx.count(Math.round(mix(16, 30, k))) + 4; i < n; i++) {
    const v = 0.12 + 0.88 * (i + 0.5) / n, q = along(pts, v), dd = norm(sub(along(pts, Math.min(1, v + 0.05)), along(pts, v - 0.05))), x = perp(dd), z = cross(dd, x), a = i * GOLDEN * 2, out = norm(add(add(mul(x, Math.cos(a)), mul(z, Math.sin(a))), mul(dd, 0.6))), l = L * 0.26 * Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.1)) ** 0.5 * mix(0.8, 1.2, k)
    m.flex(L * 0.15, v, ph); turned(m, q, out, l / 9, [[0, 0], [0.5, 0.4], [0.3, 7], [0, 9]], { sides: 3, paint: t => m.skin(0.5, 0.6).ink(blend(C.ramp(0.3 + 0.4 * t), blend(pal.stemAt(0.6), pal.discAt(0.5 + 0.5 * t), t), k * 0.8)).glow(pal.glow2, smooth(0.75, 1, t) * (0.1 + 0.8 * k) * ctx.lit) })
  }
  m.at()
}
/** Scots pine: small cones hang under the shoots, lit between their scales. */
export function emberCone(ctx, m, s, K, r) {
  const { A, H, C } = K, pal = ctx.pal; if (r > 0.25 + 0.45 * A) return
  const size = H * mix(0.006, 0.012, A), ph = s.at.phase
  m.bind(s.at.flex, s.at.phase); m.at(frame(s.at.p, [0, -1, 0]), size)
  tube(m, [[0, 0, 0], [0.02, 0.2, 0], [0, 0.4, 0]], { sides: 3, radius: v => 0.06 * root0(v), cap: 'point', paint: v => m.flex(0.2, v * 0.3, ph).skin(0.3, 0.3).ink(C.twig).glow() })
  lathe(m, [[0, 0.35], [0.25, 0.45], [0.4, 0.8], [0.38, 1.3], [0.22, 1.75], [0, 1.85]], ctx.k(10, 6), {}, (v, u) => { const sc = Math.abs(Math.sin(u * TAU * 3 + v * 12)) * Math.abs(Math.sin(u * TAU * 3 - v * 12)); m.flex(0.2, 0.3 + v * 0.7, ph).skin(0.3, 0.4).ink(blend(C.own('#8a5a3a', pal.backAt(0.3)), pal.disc, A * 0.4).map(x => x * (0.6 + 0.4 * sc)), 0.6 + 0.4 * v).glow(pal.glow2, smooth(0.25, 0, sc) * 0.7 * A * ctx.lit) })
  m.at()
}

/** Paraná pine: the tufts at the ends of its candelabra arms open into cups ringed with arms that reach for the sky. */
export function anemoneCup(ctx, m, s, K, { r }) {
  const { A, C, H, rng } = K, pal = ctx.pal, k = turn(A), tw = twig(ctx, m, s, K), ph = s.at.phase + r * 0.2, o = ctx.once('acup', q => ({ n: q.int(7, 11), deep: q.range(0.25, 0.5), reach: q.range(0.9, 1.5) }))
  if (A < 0.7) leavesOn(ctx, m, s, K, tw, K.keep(0.3), rng)
  const size = sized(ctx, s, K, mix(0.22, 0.34, k), 0.015, 0.065) * (0.8 + 0.4 * r), n = ctx.count(o.n) + 3, dp = o.deep
  m.bind(tw.f1, s.at.phase); m.at(level(tw.e, [s.step[0] * 0.25, 1, s.step[2] * 0.25]), size)
  lathe(m, [[0, 0], [0.1, 0.04], [0.2, dp * 0.5], [0.3, dp], [0.36, dp + 0.05], [0.31, dp + 0.09], [0.2, dp - 0.02], [0, dp - 0.08]], ctx.k(14, 8), {}, v => m.flex(0.06, v * 0.3, ph).skin(0.6, 0.6).ink(blend(C.ramp(0.3 + 0.4 * v), pal.discAt(0.3 + 0.6 * v), k * 0.7), 0.5 + 0.5 * v).glow(pal.glow, v > 0.7 ? 0.6 * k * ctx.lit : 0))
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + r, d = [Math.cos(a), 0, Math.sin(a)], N = ctx.k(6, 4), l = o.reach * mix(0.6, 1, k) * rng.range(0.8, 1.2), pts = []; let p = [d[0] * 0.32, dp + 0.05, d[2] * 0.32], dir = norm([d[0] * 0.5, 1, d[2] * 0.5])
    for (let j = 0; j <= N; j++) { pts.push(p); p = add(p, mul(dir, l / N)); dir = norm(add(dir, [d[0] * 0.18, 0.02, d[2] * 0.18])) }
    tube(m, pts, { sides: ctx.sides(4), cap: 'round', radius: t => 0.045 * (1 - 0.6 * t) * root0(t, 8), paint: t => m.flex(0.3, 0.3 + t * 0.7, ph + a / TAU * 0.2).skin(0.65, 0.55).ink(blend(C.ramp(0.5), pal.threadAt(t), 0.3 + 0.6 * k), 0.6 + 0.4 * t).glow(pal.glow2, smooth(0.75, 1, t) * (0.1 + 0.85 * k) * ctx.lit) })
  }
  m.at()
}
