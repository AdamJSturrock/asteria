// Team kin1: the palms. Their leaflets, fans and trunks turn into their alien twins as the dial turns (k = how far it has gone).
import { add, clamp, cross, frame, GOLDEN, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { blend } from '../core/color.js'
import { surface, tube, turned } from '../core/shapes.js'
import { along, bladeLeaf, limbAt, P0, root0, WORLD } from './kin1.js'

const turn = A => smooth(0.1, 0.85, A)
const hash = i => Math.abs(Math.sin(i * 127.1 + 311.7) * 43758.5453) % 1
/** Which blades the twin takes, rising with the dial; the rest stay Earth leaves. */
const takes = (i, A, a = 0.12, b = 0.75) => hash(i) < smooth(a, b, A)

/** A sheath round a limb from t0 to t1, swollen in the middle: clear and lit inside further gone. Every row pivots on the limb. */
function sheath(ctx, m, l, t0, t1, K, swell, tint) {
  const { A } = K, pal = ctx.pal, glass = A > 0.4, N = ctx.k(8, 5), rows = Array.from({ length: N + 1 }, (_, j) => limbAt(l, mix(t0, t1, j / N))), up = l.dir ?? [0, 1, 0]
  const fr = rows.map(q => { const x = perp(q.dir); return { x, z: cross(q.dir, x) } })
  surface(m.at(), ctx.sides(14), N, (u, v) => { const j = Math.round(v * N), q = rows[j], a = u * TAU, r = q.r * (1.05 + swell * Math.sin(Math.PI * v) ** 0.8) * (1 + 0.03 * Math.sin(a * 9)); return add(q.p, add(mul(fr[j].x, Math.cos(a) * r), mul(fr[j].z, Math.sin(a) * r))) },
    { loop: true, glass, paint: (u, v) => { const q = rows[Math.round(v * N)], vein = Math.abs(Math.cos(u * TAU * 4.5 + v * 3)) ** 16; m.root(q.p, up, false).bind(q.flex, q.phase).flex(0).skin(glass ? 0.85 - vein * 0.3 : 0.4, 0.9, glass ? 0.2 : 0).ink(blend(tint, pal.rim, glass ? 0.4 : 0.1)).glow(pal.glow, vein * 0.5 * A * ctx.lit) } })
  if (glass) for (let i = 0, n = ctx.count(9) + 3; i < n; i++) { const v = 0.15 + 0.7 * (i + 0.5) / n, q = rows[Math.round(v * N)], a = i * GOLDEN, rr = q.r * (1 + swell * 0.6 * Math.sin(Math.PI * v)), p = add(q.p, add(mul(fr[0].x, Math.cos(a) * rr), mul(fr[0].z, Math.sin(a) * rr))); m.at().bind(q.flex, q.phase).flex(0); turned(m, p, norm(sub(p, q.p)), q.r * swell * 0.18, P0.ball, { sides: ctx.sides(6), paint: () => m.skin(0.7, 0.8).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) }) }
  m.at()
}
/** A branched bunch hanging from o: berries on Earth, lit beads or drops further gone. All of it swings as one. */
function panicle(ctx, m, at, dir, L, K, ph, { berry, drops = false, n = 10 }) {
  const { A, C } = K, pal = ctx.pal, rng = K.rng, o = at.p, N = ctx.k(8, 4), main = []
  let p = o, d = dir; for (let j = 0; j <= N; j++) { main.push(p); p = mad(p, d, L * 0.6 / N); d = norm(add(d, [0, -0.25, 0])) }
  m.bind(at.flex, at.phase); m.at(WORLD); m.anchor(o, dir); const sway = v => m.flex(L * 0.35, v, ph)
  tube(m, main, { sides: ctx.sides(4), radius: v => L * 0.02 * root0(v) * (1 - 0.5 * v), cap: 'round', paint: v => sway(v * 0.5).skin(0.4, 0.5).ink(blend(C.twig, pal.stemAt(0.5), A * 0.5)).glow() })
  for (let i = 0, nb = ctx.count(n) + 3; i < nb; i++) {
    const v0 = 0.25 + 0.75 * (i + 0.5) / nb, b = along(main, v0), a = i * GOLDEN, l = L * mix(0.35, 0.6, rng.next()) * (1 - v0 * 0.3), pts = [b, add(b, [Math.cos(a) * l * 0.2, -l * 0.5, Math.sin(a) * l * 0.2]), add(b, [Math.cos(a) * l * 0.25, -l, Math.sin(a) * l * 0.25])]
    tube(m, pts, { sides: 3, radius: v => L * 0.008 * root0(v), cap: 'round', paint: v => sway(v0 * 0.5 + v * 0.5).skin(0.5, 0.5).ink(blend(C.twig, pal.threadAt(v), A)).glow(pal.glow, v ** 3 * 0.4 * A * ctx.lit) })
    if (drops) { sway(1); turned(m, pts[2], [0, -1, 0], L * 0.03, P0.drop, { sides: ctx.sides(5), paint: () => m.skin(0.85, 1).ink(pal.tip).glow(pal.glow2, (0.2 + 0.75 * A) * ctx.lit) }); continue }
    for (let j = 0, nj = 3; j < nj; j++) { const v = 0.45 + 0.55 * j / (nj - 1), q = along(pts, v); sway(v0 * 0.5 + v * 0.5); turned(m, q, [Math.cos(a + j), -0.4, Math.sin(a + j)], L * mix(0.022, 0.03, A), P0.ball, { sides: ctx.sides(5), paint: () => m.skin(A > 0.45 ? 0.8 : 0.3, 0.85).ink(blend(berry, pal.discAt(0.6), A * 0.7)).glow(pal.glow2, (j === nj - 1 ? 0.8 : 0.25) * A * ctx.lit) }) }
  }
  m.at()
}

/** Açaí: the leaflets of its drooping fronds become strings of glossy beads that stream like water weed. */
export function beadWhip(ctx, m, b, K, i) {
  const { A, C } = K, pal = ctx.pal, k = turn(A)
  if (!takes(i, A)) return false
  if (i % 2) return true // every other leaflet falls away, so the strings hang free
  const L = b.size * mix(1, 1.8, k), N = ctx.k(8, 4), pts = []; let p = b.at.p, d = b.dir
  for (let j = 0; j <= N; j++) { pts.push(p); p = mad(p, d, L / N); d = norm(add(d, [0, -0.3, 0])) }
  m.at(); const w = b.size * 0.012, ph = b.at.phase + hash(i + 7) * 0.3
  tube(m, pts, { sides: 3, keepRoot: true, radius: v => w * root0(v), cap: 'round', paint: v => m.root(along(pts, v), [0, -1, 0], false).flex(L * 0.3, v, ph).skin(0.5, 0.6).ink(blend(C.ramp(0.4), pal.threadAt(v), k)).glow() })
  for (let j = 1, nb = 3 + Math.round(k * 3); j <= nb; j++) { const v = j / (nb + 0.4), q = along(pts, v); m.flex(L * 0.3, v, ph).root(q, [0, -1, 0]); m.held = true; turned(m, q, [0, -1, 0], w * mix(2.5, 4, k) * (1.2 - v * 0.4), P0.ball, { sides: ctx.sides(5), paint: () => m.skin(0.75, 0.95, 0.25 * k).ink(blend(C.ramp(0.5), pal.nubAt(v), k)).glow(pal.glow2, (j === nb ? 0.9 : 0.15) * k * ctx.lit) }); m.held = false }
  m.at(); return true
}
/** Açaí: under each crown a glassy crownshaft, and below it bunches of berries that turn into lit beads. */
export function acaiCrown(ctx, m, K) {
  const { A, T, H } = K
  T.leaders.forEach((l, i) => {
    sheath(ctx, m, l, 0.86, 0.97, K, mix(0.2, 0.7, A), blend(K.C.leaf, ctx.pal.discAt(0.5), A))
    for (let j = 0, n = 2 + Math.round(A * 2); j < n; j++) { const at = limbAt(l, 0.84), a = j * 2.3 + i, d = norm([Math.cos(a), -0.2, Math.sin(a)]); panicle(ctx, m, { p: add(at.p, mul(d, at.r * 0.8)), flex: at.flex, phase: at.phase }, d, H * mix(0.06, 0.1, A), K, at.phase, { berry: blend([0.12, 0.03, 0.1], ctx.pal.disc, 0.2 * A), n: 9 }) }
  })
}

/** Bismarck palm: its great silver fans become sun shields: ribbed discs round a pearl, their rims crowded with lit nubs. */
export function sunShield(ctx, m, b, K, i) {
  const { A, C } = K, pal = ctx.pal, k = turn(A); if (b.kind !== 'fan' || b.dry || !takes(i, A, 0.15, 0.7)) return false
  const R = b.size * 0.5, f = frame(b.at.p, b.dir, b.side), ph = b.at.phase + hash(i) * 0.2, ribs = 18 + (i % 3) * 4, cup = mix(0.1, 0.3, k), z = r => cup * (r / R) ** 2 * R
  m.at(f, 1); m.anchor(b.at.p, b.dir); const sway = v => m.flex(R * 0.1, v, ph)
  tube(m, [[0, 0, 0], [0, R * 0.5, R * 0.02], [0, R * 0.85, z(0) + R * 0.02]], { sides: 3, radius: v => R * 0.04 * root0(v), cap: 'round', paint: v => sway(v * 0.2).skin(0.4, 0.5).ink(C.twig).glow() })
  surface(m, ctx.k(30, 14), ctx.k(5, 3), (u, v) => { const a = u * TAU, rr = mix(0.18, 1, v) * R * (1 + 0.03 * Math.sin(a * ribs)), rib = Math.abs(Math.cos(a * ribs / 2)) ** 6; return [Math.sin(a) * rr, R + Math.cos(a) * rr, z(rr) + rib * R * 0.03 * v] },
    { loop: true, thin: true, paint: (u, v) => { const band = Math.abs(Math.sin(v * Math.PI * 3)) ** 4, rib = Math.abs(Math.cos(u * TAU * ribs / 2)) ** 10; sway(0.2 + v * 0.8).skin(0.6, 0.6, 0.3 * k).ink(blend(blend(C.own('#7a9a9c', pal.discAt(0.4)), pal.rim, band * 0.5), pal.discAt(0.9), smooth(0.8, 1, v) * k), 0.6 + 0.4 * v).glow(pal.glow, rib * smooth(0.25, 0.9, v) * 0.3 * k * ctx.lit) } })
  for (let j = 0, n = ctx.count(Math.round(mix(14, 34, k))) + 6; j < n; j++) { const a = j / n * TAU, p = [Math.sin(a) * R * 0.98, R + Math.cos(a) * R * 0.98, z(R) + R * 0.01]; turned(m, p, norm([Math.sin(a), Math.cos(a), 0.6]), R * 0.035 * mix(0.8, 1.3, k), P0.bead, { sides: 3, paint: v => sway(1).skin(0.6, 0.7).ink(blend(pal.nubAt(v), pal.tip, v)).glow(pal.glow2, v * 0.8 * k * ctx.lit) }) }
  surface(m, ctx.k(12, 7), ctx.k(7, 4), (u, v) => { const a = u * TAU, t = v * Math.PI, rr = R * 0.17; return [Math.cos(a) * Math.sin(t) * rr, R + Math.sin(a) * Math.sin(t) * rr, z(0) + (1 - Math.cos(t)) * rr * 0.9] }, { loop: true, paint: (u, v) => sway(0.2).skin(0.1, 1, 1).ink(blend(pal.discAt(0.7), pal.rim, v * 0.5)).glow(pal.glow2, smooth(0.6, 1, v) * 0.25 * k * ctx.lit) })
  m.at(); return true
}
/** Bismarck palm: the split leaf bases on its trunk lie as overlapping scales, lit in their seams. */
export function bootScales(ctx, m, K) {
  const { A, T, H, C } = K; if (A < 0.25) return
  const pal = ctx.pal, tr = T.trunk, R0 = tr.nodes[0].r, k = smooth(0.25, 0.9, A), rows = Math.round(clamp(tr.nodes[tr.nodes.length - 1].len / (R0 * 0.6), 6, 40) * ctx.fine), per = Math.max(6, Math.round(ctx.sides(11)))
  for (let j = 0; j < rows; j++) for (let i = 0; i < per; i++) {
    const t = 0.04 + 0.9 * (j + 0.5) / rows, q = limbAt(tr, t), a = (i + (j % 2) * 0.5) / per * TAU, x = perp(q.dir), z = cross(q.dir, x), n = add(mul(x, Math.cos(a)), mul(z, Math.sin(a))), w = q.r * TAU / per * 0.75
    m.at().bind(q.flex, q.phase).flex(0)
    turned(m, mad(q.p, n, q.r * 0.82), norm(add(q.dir, mul(n, 0.55))), w, [[0, 0], [0.9, 0.2], [1, 0.9], [0.6, 1.9], [0, 2.4]], { sides: 4, section: c => Math.abs(Math.cos(c)) * 0.75 + 0.3, paint: v => m.skin(0.3, 0.45).ink(ctx.mark(blend(C.bark, pal.backAt(0.3 + 0.4 * v), k * 0.7), q.p, t), 0.55 + 0.45 * v).glow(pal.glow, (1 - v) ** 4 * 0.6 * k * ctx.lit) })
  }
  m.at()
}

/** California fan palm: every segment of its fans runs on as a long thread that streams like hair in water, a lit drop at its end. */
export function threadFan(ctx, m, b, K, i) {
  const { A, C, H } = K, pal = ctx.pal, k = turn(A); if (b.kind !== 'fan' || !takes(i, A, 0.12, 0.7)) return false
  if (b.dry) return skirtVeil(ctx, m, b, K, i)
  const R = b.size * 0.42, f = frame(b.at.p, b.dir, b.side), ph = b.at.phase + hash(i) * 0.3, seg = 22 + (i % 3) * 3, span = 3.2
  m.at(f, 1); m.anchor(b.at.p, b.dir); const sway = v => m.flex(R * mix(0.15, 0.4, k), v, ph)
  surface(m, ctx.k(seg, 12), ctx.k(4, 3), (u, v) => { const a = (u - 0.5) * span, rr = R * v * (1 - 0.1 * Math.abs(Math.cos(a * seg / span * Math.PI))), pl = Math.cos(a * seg / span * Math.PI * 2) * R * 0.04 * v; return [Math.sin(a) * rr, R * 0.08 + Math.cos(a) * rr, pl + R * 0.1 * v * v] },
    { thin: true, paint: (u, v) => sway(v * 0.4).skin(0.6, 0.45).ink(blend(C.ramp(0.3 + 0.5 * v), pal.discAt(0.3 + 0.4 * v), k * 0.5), 0.6 + 0.4 * v).glow(pal.glow, Math.abs(Math.cos((u - 0.5) * span * seg / span * Math.PI)) ** 12 * 0.25 * k * ctx.lit) })
  for (let j = 0, n = Math.round(seg / 2); j < n; j++) {
    const a = ((j + 0.5) / n - 0.5) * span, e = [Math.sin(a) * R, R * 0.08 + Math.cos(a) * R, R * 0.1], L = R * mix(0.4, 2.6, k) * (0.7 + 0.6 * hash(i * 31 + j)), N = ctx.k(8, 4), pts = []; let p = e
    const g = [f.x[1], f.y[1], f.z[1]].map(c => -c) // the plant's own down, written in the fan's frame: the thread falls that way
    let d = norm(add([Math.sin(a), Math.cos(a), 0], mul(g, 0.5)))
    for (let q = 0; q <= N; q++) { pts.push(p); p = add(p, mul(d, L / N)); d = norm(add(d, mul(g, 0.35))) }
    tube(m, pts, { sides: 3, radius: v => R * 0.008 * (1 - 0.4 * v) * root0(v), cap: 'round', paint: v => sway(0.4 + v * 0.6).skin(0.7, 0.5).ink(pal.threadAt(v)).glow(pal.glow, v ** 3 * 0.3 * k * ctx.lit) })
    if (k > 0.3) { sway(1); turned(m, pts[N], d, R * 0.012, P0.drop, { sides: 3, paint: () => m.skin(0.85, 1).ink(pal.tip).glow(pal.glow2, 0.9 * k * ctx.lit) }) }
  }
  m.at(); return true
}
/** California fan palm: the dead fans of its petticoat hang as veils, lit along their hems. */
function skirtVeil(ctx, m, b, K, i) {
  const { A, C } = K, pal = ctx.pal, k = turn(A), o = b.at.p, L = Math.min(o[1] * 0.4, b.size * mix(0.8, 2.2, k)), ph = b.at.phase + hash(i) * 0.3, side = norm([b.side[0], 0, b.side[2]]), w = b.size * 0.35
  m.at(WORLD); m.anchor(o, [0, -1, 0])
  surface(m, ctx.k(4, 3), ctx.k(8, 4), (u, v) => add(o, add(mul(side, (u - 0.5) * w * (1 + 0.5 * v)), [Math.sin(v * 7 + u * 4) * w * 0.12, -L * v * (0.8 + 0.2 * Math.sin(u * 9 + i)), Math.cos(v * 5 + u * 3) * w * 0.1])),
    { thin: true, paint: (u, v) => m.flex(L * 0.25, v, ph + u * 0.2).skin(0.85, 0.35).ink(blend(C.own('#9a8058', pal.backAt(0.4)), pal.discAt(0.3 + 0.5 * v), k * 0.6), 0.55 + 0.45 * v).glow(pal.glow2, smooth(0.85, 1, v) * 0.6 * k * ctx.lit) })
  m.at(); return true
}

/** Chilean wine palm: the leaflets of its fronds stiffen into combs of lit spines, shimmering as a light runs down them. */
export function combFrond(ctx, m, b, K, i) {
  const { A, C } = K, pal = ctx.pal, k = turn(A); if (!takes(i, A, 0.12, 0.75)) return false
  m.at().bind(b.at.flex, b.at.phase)
  turned(m, b.at.p, norm(add(b.dir, [0, 0.35 * k, 0])), b.size * 0.022, [[0, 0], [0.6, 0.4], [0.5, 12], [0.25, 30], [0, 40 * mix(0.8, 1.1, k)]], { sides: 3, paint: v => m.flex(b.size * 0.08, v, b.at.phase + hash(i) * 0.2).skin(0.6, 0.9, 0.7 * k).ink(blend(C.ramp(0.3 + 0.5 * v), pal.rim, v * k * 0.6)).glow(pal.glow2, smooth(0.85, 1, v) * 0.8 * k * ctx.lit) })
  m.at(); return true
}
/** Chilean wine palm: bunches of its little nuts hang under the crown, lit as the change goes on. */
export function coquitos(ctx, m, K) {
  const { A, T, H } = K, tr = T.trunk, at = limbAt(tr, 0.95)
  for (let j = 0, n = 2 + Math.round(A * 3); j < n; j++) { const a = j * 2.4, d = norm([Math.cos(a), -0.1, Math.sin(a)]); panicle(ctx, m, { p: add(at.p, mul(d, at.r * 0.85)), flex: at.flex, phase: at.phase }, d, H * mix(0.05, 0.09, A), K, at.phase, { berry: blend([0.45, 0.32, 0.12], ctx.pal.tip, 0.3 * A), n: 8 }) }
}

/** Cuban royal palm: its green crownshaft swells into a clear lamp with lit seeds inside, and chandeliers of lit drops hang below it. */
export function lampshaft(ctx, m, K) {
  const { A, T, H } = K, tr = T.trunk
  sheath(ctx, m, tr, 0.74, 0.985, K, mix(0.12, 1.1, A), blend(K.C.leaf, ctx.pal.discAt(0.4), A * 0.7))
  if (A < 0.2) return
  const at = limbAt(tr, 0.72)
  for (let j = 0, n = 3 + Math.round(A * 3); j < n; j++) { const a = j * 2.4 + 0.7, d = norm([Math.cos(a), 0.15, Math.sin(a)]); panicle(ctx, m, { p: add(at.p, mul(d, at.r * 0.8)), flex: at.flex, phase: at.phase }, d, H * mix(0.07, 0.19, A), K, at.phase, { drops: true, n: 12 }) }
}
/** Cuban royal palm: its leaflets go clear, their veins lit. */
export function clearLeaflet(ctx, m, b, K, i) { if (K.A < 0.25) return false; bladeLeaf(ctx, m, b, K, i, { alien: 'translucent', amount: smooth(0.25, 0.9, K.A) }); return true }

/** Windmill palm: its fans part into hands of long fingers that curl at the tips and feel the air; dead ones hang withered below. */
export function fingerFan(ctx, m, b, K, i) {
  const { A, C } = K, pal = ctx.pal, k = turn(A); if (b.kind !== 'fan' || !takes(i, A, 0.12, 0.7)) return false
  const R = b.size * 0.45, f = frame(b.at.p, b.dir, b.side), ph = b.at.phase + hash(i) * 0.3, n = 10 + (i % 4) * 2, dry = b.dry, curl = (dry ? -1.4 : 1.6) * mix(0.4, 1, k)
  m.at(f, 1); m.anchor(b.at.p, b.dir); const sway = v => m.flex(R * mix(0.1, 0.35, k), v, ph)
  for (let j = 0; j < n; j++) {
    const a = ((j + 0.5) / n - 0.5) * 3.4, L = R * (0.75 + 0.25 * Math.cos(a * 0.8)) * mix(0.9, 1.3, k), N = ctx.k(7, 4), pts = []; let p = [Math.sin(a) * R * 0.06, R * 0.04, 0]
    for (let q = 0; q <= N; q++) { const t = q / N, th = curl * t * t; pts.push(p); p = add(p, mul(norm([Math.sin(a) * Math.cos(th), Math.cos(a) * Math.cos(th), Math.sin(th)]), L / N)) }
    tube(m, pts, { sides: ctx.sides(4), flat: 0.45, cap: 'round', radius: v => R * 0.045 * (1 - 0.6 * v) * root0(v, 6), paint: v => sway(v).skin(dry ? 0.2 : 0.55, dry ? 0.2 : 0.5).ink(dry ? blend(C.own('#5a4430', pal.backAt(0.2)), C.bark, 0.3) : blend(C.ramp(0.3 + 0.5 * v), pal.discAt(0.5 + 0.5 * v), smooth(0.4, 1, v) * k * 0.7), 0.55 + 0.45 * v).glow(pal.glow2, dry ? 0 : smooth(0.8, 1, v) * 0.8 * k * ctx.lit) })
  }
  m.at(); return true
}
/** Windmill palm: the hairy fibre round its trunk grows into a pelt of long soft hairs, lit at their ends. */
export function pelt(ctx, m, K) {
  const { A, T, H, C } = K; if (A < 0.2) return
  const pal = ctx.pal, rng = ctx.fork('pelt').rng, tr = T.trunk, k = smooth(0.2, 0.9, A), n = ctx.count(Math.round(mix(150, 600, k)))
  for (let i = 0; i < n; i++) {
    const t = rng.range(0.08, 0.93), q = limbAt(tr, t), a = rng.range(0, TAU), x = perp(q.dir), z = cross(q.dir, x), nn = add(mul(x, Math.cos(a)), mul(z, Math.sin(a))), L = q.r * mix(0.6, 2.2, k) * rng.range(0.6, 1.3)
    m.at().bind(q.flex, q.phase).flex(0)
    turned(m, mad(q.p, nn, q.r * 0.85), norm(add(nn, [0, -mix(0.4, 1.1, k), 0])), L / 4, P0.spine, { sides: 3, paint: v => m.flex(L * 0.5, v, q.phase + a / TAU * 0.3).skin(0.5, 0.3).ink(blend(C.own('#6a4a2e', pal.backAt(0.3)), pal.threadAt(v), v * k)).glow(pal.glow2, smooth(0.75, 1, v) * 0.6 * k * ctx.lit) })
  }
  m.at()
}
