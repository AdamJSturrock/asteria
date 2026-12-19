// Flowers of the asterid orders: twisted trumpets, scorpion coils and four-lobed clouds.
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, lerp, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { cells, fbm } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from './stems.js'
import { leafShape } from './leaves.js'
import { along, around, droop, hairs, hasChild, leafCloud, leafFrame, nodeAt, orb, out, room, roots, stalk, stalked, stalkPath, twoFaced, UP } from './orders3.js'
import { ride } from './ride.js'
import { quiet } from './orders3.js'

/** One plant's kind of trumpet. */
export const trumpetKind = r => ({
  n: r.pick([5, 5, 5, 4, 6]), tube: r.range(0.8, 2), throat: r.range(0.24, 0.4), base: r.range(0.1, 0.16), flare: r.range(1.2, 1.9), lobe: r.range(0.2, 0.55), skew: r.range(0.66, 0.9),
  twist: r.range(0.8, 1.7) * r.sign(), ruffle: r.range(0, 0.05), fringe: r.int(16, 36), fringeLen: r.range(0.22, 0.5), stripes: r.range(0.2, 0.7), spots: r.chance(0.55), sepals: r.range(0.3, 0.7),
})

/**
 * A trumpet on frame f, R the radius of its open mouth. open 0: a furled spiral bud, 1: a flat or flared pinwheel. Lobes are skewed to one side,
 * and the twist that winds the bud stays in the open flower, so the lobes overlap like the vanes of a pinwheel.
 */
export function trumpet(ctx, m, f, R, o, open, phase) {
  const { pal, rng } = ctx, vt = 0.42, n = o.n, Lb = 1 - o.throat * 0.6, ex = Math.log(0.5) / Math.log(o.skew), op = smooth(0, 1, open), tw = mix(2.8 * Math.sign(o.twist), o.twist, op), lit = ctx.lit, seed = rng.range(0, 50)
  const bump = x => Math.sin(Math.PI * x ** ex) ** 1.3, lobeX = (a, s) => { const x = ((a - tw * s) * n / TAU) % 1; return x < 0 ? x + 1 : x }
  const K = 24, arc = [[0, 0]]; for (let i = 1; i <= K; i++) { const s = (i - 0.5) / K, phi = mix(0.3, o.flare, s ** 0.7), q = arc[i - 1]; arc.push([q[0] + Math.sin(phi) / K, q[1] + Math.cos(phi) / K]) }
  const arcAt = s => { const g = clamp(s) * K, i = Math.min(K - 1, Math.floor(g)), t = g - i; return [mix(arc[i][0], arc[i + 1][0], t), mix(arc[i][1], arc[i + 1][1], t)] }
  const th0 = o.throat * mix(0.62, 1, op)
  const pos = (u, v) => {
    const a = u * TAU
    if (v <= vt) { const s = v / vt, r = mix(o.base, th0, s ** 1.5) * (1 + 0.08 * Math.sin(Math.PI * s)); return [Math.cos(a) * r, s * o.tube, Math.sin(a) * r] }
    const s = (v - vt) / (1 - vt), b = bump(lobeX(a, s)), l = 1 - o.lobe * (1 - b) * smooth(0.15, 1, s), q = arcAt(s * l)
    const rb = th0 * (1 - s) ** 0.8 * (1 + 0.35 * Math.sin(Math.PI * s)) * (1 - 0.3 * (1 - b) * Math.sin(Math.PI * s)), yb = o.tube + s * Lb * 1.25
    const r = mix(rb, th0 + q[0] * Lb, op), y = mix(yb, o.tube + q[1] * Lb, op) + op * (o.ruffle * Math.sin(a * n * 2 + seed) * s * s + 0.05 * b * s)
    return [Math.cos(a) * r, y, Math.sin(a) * r]
  }
  const zone = v => v <= vt ? v / vt * 0.4 : 0.4 + (v - vt) / (1 - vt) * 0.6
  m.at(f, R)
  // A receptacle takes the stalk and closes the foot of the tube round it, so the trumpet sits on its stalk with no ring left open.
  turned(m, [0, -0.06, 0], UP, 1, [[0.075, 0], [o.base * 1.12, 0.07], [o.base * 1.08, 0.15], [o.base * 0.55, 0.21], [0, 0.22]], { sides: ctx.sides(8), paint: v => m.flex(0.05, 0, phase).skin(0.4, 0.45).ink(pal.leafAt(0.25 + v * 0.2), 0.65 + 0.3 * v).glow() })
  // Sepals hug the foot of the tube.
  for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU, L = o.tube * o.sepals; surface(m, 3, ctx.k(6, 3), (u, v) => { const w = 0.11 * Math.sin(Math.PI * Math.min(1, 0.15 + v)) ** 0.7 * (1 - v * 0.6), x = (u - 0.5) * 2, r = mix(o.base, th0 * 0.8, (v * L / o.tube) ** 1.5) + 0.02 + Math.abs(x) * w * 0.3 + v * 0.06 * (1 - op * 0.3); return [Math.cos(a) * r - Math.sin(a) * x * w, v * L, Math.sin(a) * r + Math.cos(a) * x * w] }, { thin: true, paint: (u, v) => m.flex(0.05, v * 0.3, phase).skin(0.4, 0.4).ink(pal.leafAt(0.2 + v * 0.4), 0.6 + 0.4 * v).glow() }) }
  twoFaced(m, ctx.k(n * 9, 20), ctx.k(20, 10), pos, 0.012,
    (u, v, p) => { const a = u * TAU, s = clamp((v - vt) / (1 - vt)), b = v > vt ? bump(lobeX(a, s)) : bump(lobeX(a, 0)), str = (1 - b) ** 6 * o.stripes; m.flex(0.3, zone(v), phase + u).skin(0.6, 0.4).ink(ctx.mark(lerp(pal.backAt(0.15 + zone(v) * 0.85), pal.top, str), m.world(p), 0.8), 0.6 + 0.4 * zone(v)).glow(pal.glow, b ** 4 * s * 0.25 * op * lit) },
    (u, v, p) => {
      const a = u * TAU, s = clamp((v - vt) / (1 - vt)), b = bump(lobeX(a, s)), deep = 1 - smooth(0.1, 0.6, zone(v)), [f1] = o.spots ? cells(p[0] * 9 + seed, p[1] * 9, p[2] * 9) : [1], dot = smooth(0.24, 0.12, f1) * smooth(0.35, 0.5, zone(v)) * (1 - smooth(0.55, 0.75, zone(v))), guide = (1 - b) ** 10 * smooth(0.3, 0.6, zone(v)) * (1 - s)
      const c = lerp(lerp(pal.discAt(0.2 + zone(v) * 0.8), pal.throat, deep * 0.8), pal.tip, dot * 0.8)
      m.flex(0.3, zone(v), phase + u).skin(0.7, 0.45, 0.1).ink(ctx.mark(c, m.world(p), 0.8), 0.45 + 0.55 * smooth(0, 0.6, zone(v))).glow(pal.glow, (deep * 0.5 + guide * 0.6 + b ** 6 * s * 0.25) * op * lit)
    })
  if (op > 0.55) {
    // The fringe: a ring of hairs standing in the throat, each with a lit bead.
    const y0 = o.tube * 0.98, k = ctx.count(o.fringe * 0.7)
    for (let i = 0; i < k; i++) { const a = (i + rng.next() * 0.4) / k * TAU, l = o.fringeLen * rng.range(0.7, 1.2) * op, r0 = th0 * 0.92, pts = Array.from({ length: 6 }, (_, j) => { const t = j / 5, r = r0 - t * l * 0.25 + t * t * l * 0.55; return [Math.cos(a + t * 0.4) * r, y0 + t * l * 0.85, Math.sin(a + t * 0.4) * r] }); tube(m, pts, { sides: 3, cap: 'none', radius: t => 0.014 * (1.2 - t * 0.7), paint: t => m.flex(0.3, 0.4 + t * 0.2, phase + a / TAU).skin(0.6, 0.5).ink(pal.threadAt(t)).glow(pal.glow2, t ** 3 * 0.6 * lit) }); turned(m, pts[5], norm(sub(pts[5], pts[4])), 0.022, PROFILES.ball, { sides: 5, paint: () => m.ink(pal.tip).glow(pal.glow2, 0.8 * lit) }) }
    // Style, split into two curled lips.
    const top = o.tube + 0.12 * op; tube(m, [[0, 0.05, 0], [0, o.tube * 0.5, 0], [0.01, top, 0]], { sides: 5, radius: t => 0.035 * (1 - t * 0.4), paint: t => m.flex(0.3, t * 0.45, phase).skin(0.5, 0.6).ink(pal.discAt(0.6 + t * 0.3)).glow(pal.glow, t * 0.4 * lit) })
    for (const s of [-1, 1]) turned(m, [0.01, top, 0], [s * 0.7, 0.8, 0], 0.035, PROFILES.drop, { sides: 5, bend: v => [s * v * v * 0.03, 0, 0], paint: v => m.ink(pal.tip).glow(pal.glow2, v * 0.8 * lit) })
  }
  m.at()
}

/** Room a trumpet on frame f (R its mouth) takes up, bud or open. */
function trumpetCloud(f, R, o, open) {
  const op = smooth(0, 1, open), th0 = o.throat * mix(0.62, 1, op), Lb = 1 - o.throat * 0.6, W = (x, y, z) => add(add(add(f.o, mul(f.x, x * R)), mul(f.y, y * R)), mul(f.z, z * R)), out = []
  for (let j = 1; j <= 3; j++) out.push({ p: W(0, o.tube * j / 3, 0), r: (th0 + 0.06) * R, far: true })
  const y = o.tube + Lb * mix(1, 0.45, op), r = mix(th0, 0.8, op)
  out.push({ p: W(0, y, 0), r: th0 * R, far: true }); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; out.push({ p: W(Math.cos(a) * r, y, Math.sin(a) * r), r: mix(0.15, 0.32, op) * R, far: true }) }
  return out
}

/** Pinwheels: cushions, spires, shrubs and torches of twisted trumpets. */
export function pinwheel(ctx, m) {
  const { rng, g, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ cushion: 2, spire: 3, shrub: 2, torch: 2 })), o = ctx.once('trumpet', trumpetKind), shape = ctx.once('leaf', r => ({ ...leafShape(r), wide: r.range(0.9, 1.3), lobes: 0, cup: r.range(0, 0.3) }))
  if (plan === 'shrub') { o.flare = Math.max(o.flare, 1.6); o.tube = Math.max(o.tube, 1.4) }
  const G = new Grower(rng.fork('form')), r0 = H * g.girth, a0 = rng.range(0, TAU), spots = [], Rf = H * g.bloom
  if (plan === 'cushion') for (let i = 0, n = g.arms + 1; i < n; i++) { const q = Math.sqrt((i + 0.5) / n), a = a0 + i * GOLDEN; G.limb([Math.cos(a) * q * H * 0.12, 0, Math.sin(a) * q * H * 0.12], out(a, q * 0.7 + 0.05), H * rng.range(0.25, 0.45) * (1.1 - q * 0.4), { r0: r0 * 0.8, r1: r0 * 0.6, steps: 6, wander: 0.2, depth: 1 }) }
  else if (plan === 'spire') for (let i = 0, n = rng.int(2, 5); i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.4, 0.4); G.limb([Math.cos(a) * r0 * 2, 0, Math.sin(a) * r0 * 2], out(a, rng.range(0.1, 0.35)), H * rng.range(0.75, 1.05), { r0, r1: r0 * 0.55, steps: 16, wander: 0.15, curl: rng.range(0.7, 1.7), curlAxis: droop(a), depth: 1 }) }
  else if (plan === 'shrub') { const grow = (p, d, L, r, lv, from) => { const l = G.limb(p, d, L * rng.range(0.8, 1.15), { r0: r, r1: r * 0.75, steps: 6, wander: 0.35, rise: 0.15, depth: lv, from }); if (lv < 2) for (let k = 0; k < 2; k++) { const q = nodeAtRaw(l, rng.range(0.55, 0.9)); grow(q.p, norm(add(q.dir, mul(around(q.dir, rng.range(0, TAU)), rng.range(0.7, 1.2)))), L * 0.7, q.r * 0.8, lv + 1, q) } }; for (let i = 0; i < 3; i++) grow([0, 0, 0], out(a0 + i * 2.1, rng.range(0.4, 0.8)), H * 0.5, r0 * 1.2, 0) }
  else { G.limb([0, 0, 0], out(a0, rng.range(0, 0.12)), H * rng.range(0.55, 0.75), { r0: r0 * 1.8, r1: r0 * 1.2, steps: 14, wander: 0.1, depth: 1 }) }
  const sk = G.done()
  roots(ctx, m, sk)
  for (const l of sk.limbs) limbTube(ctx, m, l, { sides: 9, color: (t, T) => ctx.pal.stemAt(0.15 + T * 0.7) })
  // Opposite leaves, each pair turned a quarter from the last.
  for (const l of sk.limbs) {
    if (plan === 'cushion') { spots.push({ q: nodeAt(l, 1), d: norm(add(l.dir, [0, 0.8, 0])), open: rng.range(0.15, 1) ** 0.5, size: 1, len: 0.15 }); continue }
    if (plan === 'torch') { const q = nodeAt(l, 1); for (let i = 0, n = rng.int(5, 9); i < n; i++) { const a = i * GOLDEN, k = Math.sqrt((i + 0.5) / n); spots.push({ q, d: norm(add(add(out(a, k * 1.4), mul([-Math.sin(a), 0, Math.cos(a)], 0.5 * k)), mul(q.dir, 0.3))), open: clamp(k * 1.3 - 0.1 + rng.range(-0.2, 0.2)), size: 0.9, len: 0.05 + k * 0.3 }) } along(l, 0.62, 0.85, H * 0.12, (q, i) => spots.push({ q, d: norm(add(around(q.dir, i * 2.4), [0, 1.2, 0])), open: rng.range(0, 0.4), size: 0.7, len: 0.25 })); continue }
    if (plan === 'shrub') { if (l.depth >= 1 || !sk.limbs.some(c => c !== l)) spots.push({ q: nodeAt(l, 1), d: norm(add(l.dir, [0, 0.4, 0])), open: rng.range(0.3, 1), size: 1, len: 0.4 }); continue }
    along(l, 0.5, 0.97, H * 0.15, (q, i, k) => { const w = rng.int(1, 2); for (let j = 0; j < w; j++) { const side = around(q.dir, i * 1.5708 + j / w * TAU + 0.6), d = norm(add(add(side, mul(q.dir, 0.9)), [0, 0.5, 0])); spots.push({ q, d, open: clamp(1.15 - i / k * 1.2 + rng.range(-0.15, 0.15)), size: mix(1, 0.75, i / k), len: 0.25 }) } })
  }
  // Trumpets first: each beats by itself on its stalk, so it is turned round its stem, or held on a shorter stalk, until it is clear of
  // the stems and the trumpets already out, or left off. Then the leaves fit round them.
  const space = room(H * 0.012).stems(sk.limbs), plans = []
  for (const s of spots.slice(0, 34)) {
    const { q } = s, R = Rf * s.size * mix(0.55, 1, s.open), ph = q.phase + rng.range(0, 0.3), side0 = norm(sub(s.d, mul(q.dir, s.d[0] * q.dir[0] + s.d[1] * q.dir[1] + s.d[2] * q.dir[2])))
    find: for (const sc of [1, 0.7]) for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
      const d = rotate(s.d, q.dir, turn), from = mad(q.p, rotate(side0, q.dir, turn), q.r * 0.6), L = R * (0.3 + s.len * 4) * sc, st = stalkPath(from, d, norm(add(d, [0, 0.6, 0])), L, 1.2), cloud = [...st.pts.slice(4).map(p => ({ p, r: R * 0.12, far: true })), ...trumpetCloud(frame(st.end, st.dir), R, o, s.open)]
      if (!space.fits(cloud)) continue
      space.add(cloud); plans.push({ q, R, ph, from, d, L, open: s.open }); break find
    }
  }
  // Leaves keep off the first stretch of every stalk too; stalks that share a start (a torch) are let meet there.
  for (const p of plans) space.add(stalkPath(p.from, p.d, norm(add(p.d, [0, 0.6, 0])), p.L, 1.2).pts.slice(1, 5).map(x => ({ p: x, r: p.R * 0.1, far: true })))
  // Opposite leaves, each pair turned a quarter from the last, and turned on a little more where a trumpet or stem is in the way.
  for (const l of sk.limbs) along(l, plan === 'cushion' ? 0.05 : 0.1, plan === 'torch' ? 0.82 : 0.9, H * (plan === 'cushion' ? 0.1 : 0.09) / Math.max(0.3, g.coverDensity), (q, i, k) => {
    const size = H * g.leafSize * mix(1.2, 0.6, i / k) * rng.range(0.85, 1.1)
    for (const sc of [1, 0.75, 0.55]) for (const turn of [0, 0.4, -0.4, 0.8, -0.8]) {
      const pair = [0, Math.PI].map(s => { const side = around(q.dir, i * 1.5708 + s + q.phase * 7 + turn); return leafFrame(mad(q.p, side, q.r * 0.8), add(side, mul(q.dir, plan === 'cushion' ? 0.2 : 0.9))) }), cloud = pair.flatMap(f => leafCloud(f, size * sc, shape))
      if (!space.fits(cloud, l)) continue
      space.add(cloud); m.at().bind(q.flex, q.phase); pair.forEach((f, j) => quiet(m, 0.35, () => stalked(ctx, m, f, size * sc, shape, { phase: q.phase + j * Math.PI * 0.05, tone: -0.05 }))); return
    }
  })
  // A cushion's ground leaves lie over one another and the feet of its stems come up through them, so they are built as stems pivoting
  // along their own midlines: they widen with the plant's breath and never beat, so nothing slides through them. They keep off the trumpets.
  if (plan === 'cushion') { const L = H * g.leafSize * 1.6; for (let i = 0, n = 9; i < n; i++) for (const turn of [0, 0.4, -0.4, 0.8]) { const a = a0 + i * GOLDEN * 2 + turn, f = leafFrame([Math.cos(a) * H * 0.05, 0.004 * H, Math.sin(a) * H * 0.05], [Math.cos(a), 0.12, Math.sin(a)]); if (!space.fits(leafCloud(f, L, shape))) continue; const from = m.n; m.at().bind(0, 0); quiet(m, 0.35, () => stalked(ctx, m, f, L, shape, { phase: i / n, tone: -0.12 })); for (let j = from; j < m.n; j++) { const q = [m.posA[j * 3], m.posA[j * 3 + 1], m.posA[j * 3 + 2]]; m.rootA.set(mad(f.o, f.y, Math.max(0, dot(sub(q, f.o), f.y))), j * 7); m.rootA.set(f.y, j * 7 + 3); m.rootA[j * 7 + 6] = 0 } break } }
  for (const p of plans) {
    m.at().bind(p.q.flex, p.q.phase)
    const st = stalk(ctx, m, p.from, p.d, norm(add(p.d, [0, 0.6, 0])), p.L, p.R * 0.09, { sway: 0, phase: p.ph, turn: 1.2 })
    trumpet(ctx, m, frame(st.end, st.dir), p.R, o, p.open, p.ph)
  }
}
/** A point on a limb that is still growing (before done()). */
const nodeAtRaw = (l, t) => { const N = l.nodes, f = clamp(t) * (N.length - 1), i = Math.min(N.length - 2, Math.floor(f)), a = N[i], b = N[i + 1], u = f - i; return { p: lerp(a.p, b.p, u), dir: norm(sub(b.p, a.p)), r: mix(a.r, b.r, u), len: mix(a.len, b.len, u), phase: mix(a.phase, b.phase, u) } }

/** One plant's kind of coil and flower. */
export const coilKind = r => ({ turns: r.range(1.1, 1.7), power: r.range(1.5, 2.2), open: r.range(0.3, 0.5), gap: r.range(1.3, 1.8), form: r.weighted({ star: 3, salver: 2, bell: 2 }), reflex: r.range(0.1, 0.6), lobe: r.range(0.15, 0.45), cone: r.range(0.25, 0.5), size: r.range(0.9, 1.3) })

/** A flower of the coil: stage 0 a hairy bud, 1 open, 2 a spent calyx holding four seeds. f grows along +y; R its radius. */
export function coilFlower(ctx, m, f, R, o, stage, phase, ink) {
  const { pal, rng } = ctx, lit = ctx.lit
  m.at(f, R)
  // Calyx: five narrow hairy sepals.
  const sep = stage === 2 ? 1.3 : stage === 1 ? 0.65 : 0.5, close = stage === 0
  for (let i = 0; i < 5; i++) { const a = (i + 0.5) / 5 * TAU; surface(m, 2, 4, (u, v) => { const x = (u - 0.5) * 2, w = 0.16 * (1 - v * 0.85), r = close ? 0.28 * Math.sin(Math.PI * Math.min(1, v * 0.8 + 0.1)) : 0.1 + v * sep * 0.8, y = close ? v * 0.75 : v * sep * 0.45; return [Math.cos(a) * r - Math.sin(a) * x * w, y, Math.sin(a) * r + Math.cos(a) * x * w] }, { thin: true, paint: (u, v) => m.flex(0.05, v, phase).skin(0.4, 0.35).ink(pal.leafAt(0.25 + v * 0.35), 0.6 + 0.4 * v).glow() }) }
  if (stage === 0) { surface(m, ctx.k(12, 8), ctx.k(8, 5), (u, v) => { const a = u * TAU, b = v * Math.PI, r = 0.3 * Math.sin(b) * (1 + 0.1 * Math.cos(a * 5)); return [Math.cos(a) * r, 0.05 + (1 - Math.cos(b)) * 0.38, Math.sin(a) * r] }, { loop: true, paint: (u, v) => m.flex(0.05, v, phase).skin(0.6, 0.45).ink(ink(v), 0.6 + 0.4 * v).glow(pal.glow, v * 0.15 * lit) }); m.at(); return }
  if (stage === 2) { for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; turned(m, [Math.cos(a) * 0.12, 0.08, Math.sin(a) * 0.12], [Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4], 0.11, PROFILES.ball, { sides: 6, paint: v => m.flex(0.05, 0.5, phase).skin(0.3, 0.6).ink(pal.stemAt(0.2 + v * 0.3), 0.6 + 0.4 * v).glow() }) } m.at(); return }
  const edge = a => { const d = ((a / TAU * 5) % 1 + 1) % 1, q = Math.abs(d - 0.5) * 2; return o.form === 'star' ? 0.35 + 0.65 * (1 - q) ** 1.6 : 1 - o.lobe * q ** 2 }
  if (o.form === 'bell') surface(m, ctx.k(40, 20), ctx.k(10, 6), (u, v) => { const a = u * TAU, r = (0.18 + 0.5 * v ** 1.4 + 0.1 * v) * (1 - 0.15 * (1 - edge(a)) * v), y = 0.1 + v * 1.1 - 0.15 * v ** 4; return [Math.cos(a) * r, y, Math.sin(a) * r] }, { loop: true, thin: true, paint: (u, v) => m.flex(0.08, v, phase + u).skin(0.7, 0.45).ink(ink(0.3 + v * 0.7), 0.5 + 0.5 * v).glow(pal.glow, (1 - v) * 0.3 * lit) })
  else surface(m, ctx.k(40, 20), ctx.k(8, 5), (u, v) => { const a = u * TAU, rho = (0.08 + v * 0.92) * edge(a), y = 0.12 + (o.form === 'star' ? -o.reflex * rho * rho : 0.05 * rho - 0.08 * rho ** 3); return [Math.cos(a) * rho, y, Math.sin(a) * rho] }, { loop: true, thin: true, paint: (u, v) => { const eye = o.form === 'salver' ? Math.exp(-(((v - 0.2) / 0.07) ** 2)) : 0, mid = Math.abs(Math.cos(u * TAU * 2.5)) ** 30; m.flex(0.08, v, phase + u).skin(0.7, 0.45).ink(lerp(lerp(ink(0.35 + v * 0.65), pal.tip, eye * 0.85), pal.rim, mid * v * 0.3), 0.5 + 0.5 * smooth(0, 0.3, v)).glow(pal.glow2, (eye * 0.7 + (1 - v) ** 4 * 0.3) * lit) } })
  // The stamens close into a dark cone with a lit point.
  const h = o.form === 'bell' ? 0.5 : o.cone
  turned(m, [0, 0.1, 0], [0, 1, 0], 0.1, [[1, 0], [1.1, 1.5], [0.6, h * 10 * 0.7], [0, h * 10]], { sides: 5, paint: v => m.flex(0.08, 0.3, phase).skin(0.4, 0.8).ink(lerp(pal.throat, pal.base, 0.4), 0.6 + 0.4 * v).glow(pal.glow2, v ** 3 * 0.9 * lit) })
  m.at()
}

/** The path of a scorpion coil of N steps: straight where it has flowered, wound tight where it has not, about the axis side. */
export function coilPath(base, dir, side, L, o, N) {
  const s0 = o.open, T = o.turns * TAU, pts = [], tan = [], theta = s => 0.25 * s + T * smooth(s0 - 0.05, 1, s) ** o.power, stepAt = s => 1 - 0.45 * smooth(s0, 1, s)
  let p = base, total = 0; for (let i = 0; i <= N; i++) total += stepAt(i / N)
  for (let i = 0; i <= N; i++) { const s = i / N, t = norm(rotate(dir, side, -theta(s))); pts.push(p); tan.push(t); p = mad(p, t, L * stepAt(s) / total) }
  return { pts, tan }
}
/** Room a coil takes up with its flowers and hairs, past its first stretch: coils that share a foot meet there. */
const coilCloud = (base, dir, side, L, w, o) => coilPath(base, dir, side, L, o, 40).pts.filter((_, i) => i > 10 && i % 2 === 0).map(p => ({ p, r: w * 1.3 + L * 0.06 * o.size * 1.3, far: true }))

/** A scorpion coil: straight where it has flowered, wound tight where it has not. side is the axis it winds about. */
export function coil(ctx, m, base, dir, side, L, w, o, phase, axis = dir) {
  const { pal } = ctx, N = ctx.k(56, 24), s0 = o.open, { pts, tan } = coilPath(base, dir, side, L, o, N)
  // The whole coil, hairs, stalks and flowers, is one body on one pivot, and everything on it swings by how far along the coil it
  // sits by length, as the tube does: the steps shorten into the curl, so a count of points would put the flowers out of step.
  const arc = [0]; for (let i = 1; i <= N; i++) arc.push(arc[i - 1] + dist(pts[i], pts[i - 1])); for (let i = 0; i <= N; i++) arc[i] /= arc[N] || 1
  const arcAt = s => { const f = clamp(s) * N, i = Math.min(N - 1, Math.floor(f)); return mix(arc[i], arc[i + 1], f - i) }, from = m.n, ax = norm(axis)
  m.at(); m.root(base, dir); m.held = true
  const sway = L * 0.22
  tube(m, pts, { sides: ctx.sides(6), keepRoot: true, cap: 'round', radius: t => w * (1.1 - t * 0.6), paint: t => m.flex(sway, t, phase).skin(0.4, 0.4).ink(pal.stemAt(0.55 + t * 0.4), 0.7 + 0.3 * t).glow(pal.glow, t * 0.12 * ctx.lit) })
  hairs(ctx, m, pts, ctx.count(Math.round(L / w * 1.6)), w * 2.2, w * 0.12, { along: arcAt, sway, phase, lean: 0.4 })
  m.held = false
  // Flowers on the outer side, two rows: buds in the curl, open ones where it unrolls, seeds behind.
  const Ro = L * 0.06 * o.size, n = Math.min(26, Math.max(7, Math.round(L / (Ro * o.gap * 0.85)))), bud = t => lerp(pal.backAt(0.45 + t * 0.4), pal.top, 0.25), open = t => pal.discAt(t)
  for (let i = 0; i < n; i++) {
    const s = mix(0.08, 0.97, i / (n - 1)), j = Math.round(s * N), t = tan[j], outw = norm(add(cross(side, t), mul(side, (i % 2 ? 1 : -1) * 0.45))), stage = s > s0 + 0.05 ? 0 : s > s0 - 0.12 ? 1 : 2
    const R = Ro * (stage === 0 ? mix(0.7, 0.3, smooth(s0, 1, s)) : stage === 1 ? 1 : 0.6), at = mad(pts[j], outw, w * 0.8)
    m.at(); m.root(base, dir); m.held = true; tube(m, [pts[j], at], { sides: 3, keepRoot: true, cap: 'none', radius: () => w * 0.35, paint: () => m.flex(sway, arc[j], phase).ink(pal.stemAt(0.8)).glow() }); m.held = false
    ride(m, () => [sway, arc[j], phase], () => coilFlower(ctx, m, frame(at, norm(add(outw, mul(t, stage === 2 ? -0.3 : 0.2)))), R, o, stage, phase + s * 0.2, stage === 0 ? bud : open))
  }
  for (let i = from; i < m.n; i++) { m.rootA.set(base, i * 7); m.rootA.set(ax, i * 7 + 3); m.rootA[i * 7 + 6] = 1 }
}

/** Coilsprays: a hairy bush of paired coils, a tower of short coils, a few giant tails, or a fountain. */
export function coilspray(ctx, m) {
  const { rng, g, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ bush: 3, tower: 1.4, tail: 2.2, fountain: 1.5 })), o = ctx.once('coil', coilKind), shape = ctx.once('leaf', r => ({ ...leafShape(r), wide: r.range(0.55, 0.85), lobes: 0, cup: r.range(0.05, 0.3) }))
  const G = new Grower(rng.fork('form')), r0 = H * g.girth, a0 = rng.range(0, TAU), coils = []
  if (plan === 'bush') { const grow = (p, d, L, r, lv, from) => { const l = G.limb(p, d, L * rng.range(0.8, 1.15), { r0: r, r1: r * 0.75, steps: 6, wander: 0.3, rise: 0.2, depth: lv, from, tip: false }); if (lv < 1) for (let k = 0; k < 2; k++) { const e = l.nodes.at(-1); grow(e.p, norm(add(l.dir, mul(around(l.dir, rng.range(0, TAU)), 0.8))), L * 0.75, r * 0.8, lv + 1, e) } else coils.push({ limb: l, pair: true, L: H * g.coilLength }) }; for (let i = 0, n = rng.int(3, 5); i < n; i++) grow([0, 0, 0], out(a0 + i / n * TAU, rng.range(0.25, 0.6)), H * 0.42, r0, 0) }
  else if (plan === 'tower') { const s = G.limb([0, 0, 0], out(a0, 0.05), H * 0.95, { r0: r0 * 2.2, r1: r0 * 0.8, steps: 18, wander: 0.08, flare: 0.5 }); coils.push({ limb: s, tower: true }) }
  else if (plan === 'tail') for (let i = 0, n = rng.int(1, 3); i < n; i++) coils.push({ ground: [Math.cos(a0 + i * 2.1) * r0 * 8 * i, 0, Math.sin(a0 + i * 2.1) * r0 * 8 * i], a: a0 + i * 2.1, lean: i ? rng.range(0.25, 0.4) : 0.12, L: H * rng.range(1.1, 1.5) * (i ? 0.75 : 1) })
  else for (let i = 0, n = rng.int(4, 7); i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.3, 0.3); coils.push({ limb: G.limb([Math.cos(a) * r0, 0, Math.sin(a) * r0], out(a, rng.range(0.15, 0.4)), H * rng.range(0.8, 1.1), { r0, r1: r0 * 0.6, steps: 14, wander: 0.1, curl: rng.range(1.6, 2.4), curlAxis: droop(a), depth: 1 }), L: H * g.coilLength * 0.8 }) }
  if (!G.limbs.length) G.limb([0, 0, 0], [0, 1, 0], H * 0.03, { r0: r0, r1: r0, steps: 2, tip: false })
  const sk = G.done()
  roots(ctx, m, sk)
  for (const l of sk.limbs) { limbTube(ctx, m, l, { sides: 9, dense: 4, color: (t, T) => ctx.pal.stemAt(0.2 + T * 0.7) }); if (l.nodes.at(-1).len - l.nodes[0].len > H * 0.1) { m.at(); hairs(ctx, m, l.nodes.map(n => n.p), ctx.count(Math.round((l.nodes.at(-1).len - l.nodes[0].len) / l.nodes[0].r * 2)), l.nodes[0].r * 1.6, l.nodes[0].r * 0.08, { sway: 0, phase: l.nodes[0].phase, bind: t => { const q = nodeAt(l, t); return [q.flex, q.phase] } }) } }
  // Rough leaves: a rosette at the foot, and alternate up the stems.
  // Coils first: each beats and swings as one body, so it is turned in its plane or shortened until it is clear of the other coils and
  // the stems, or left out. Then the leaves fit round them.
  const space = room(H * 0.012).stems(sk.limbs), plans = []
  const place = (tries, make) => { for (const sc of [1, 0.8, 0.65]) for (const turn of tries) { const c = make(turn, sc), cloud = coilCloud(c.base, c.dir, c.side, c.L, c.w, c.o); if (space.fits(cloud, c.limb)) { space.add(cloud); plans.push(c); return } } }
  for (const c of coils) {
    if (c.ground) { const L = c.L, w = H * g.girth * 1.6; place([0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2, Math.PI], (turn, sc) => { const d = out(c.a, c.lean); return { base: c.ground, dir: d, side: rotate(mul(norm([-Math.sin(c.a), 0, Math.cos(c.a)]), -1), d, turn), L: L * sc, w, o: { ...o, open: o.open * 0.85 }, phase: c.a / TAU, bind: [0, c.a / TAU] } }); continue }
    if (c.tower) { const n = ctx.count(Math.round(12 * g.coverDensity + 8)); for (let i = 0; i < n; i++) { const t = mix(0.3, 0.98, i / n), q = nodeAt(c.limb, t), L = H * 0.3 * (1.15 - t * 0.7) * rng.range(0.8, 1.1); place([0, 0.4, -0.4, 0.8, -0.8], (turn, sc) => { const a = a0 + i * GOLDEN + turn, outw = norm([Math.cos(a), 0.35, Math.sin(a)]); return { base: mad(q.p, outw, q.r * 0.8), dir: outw, side: norm(cross(outw, [0, 1, 0])), L: L * sc, w: r0 * 0.5, o, phase: q.phase + i * 0.05, bind: [q.flex, q.phase], limb: c.limb } }) } continue }
    const q = nodeAt(c.limb, 1)
    for (const s of c.pair ? [-1, 1] : [0]) { const L = c.L * rng.range(0.8, 1.1); place([0, 0.6, -0.6, 1.2, -1.2, Math.PI], (turn, sc) => { const side0 = rotate(perp(q.dir), q.dir, turn), d = norm(add(q.dir, mul(side0, s * 0.6))), side = norm(cross(d, cross(side0, d))); return { base: q.p, dir: d, side: mul(side, s || 1), L: L * sc, w: q.r * 0.7, o, phase: q.phase + s * 0.1, bind: [q.flex, q.phase], limb: c.limb, axis: q.dir } }) }
  }
  // Leaves keep off the foot of every coil too; coils that share a foot (a pair beats about one axis) are let meet there.
  for (const c of plans) space.add(coilPath(c.base, c.dir, c.side, c.L, c.o, 40).pts.slice(1, 12).map(p => ({ p, r: c.w * 1.6, far: true })))
  // The rosette's leaves lie over one another, so it moves as one body about the crown.
  const Lr = H * g.leafSize * 1.3, rosette = []
  ride(m, p => [Lr * 0.06, Math.hypot(p[0], p[2]) / (Lr * 1.3), a0 / TAU, [0, H * 0.01, 0]], () => { for (let i = 0, n = plan === 'bush' ? 5 : 9; i < n; i++) { const size = Lr * rng.range(0.8, 1.15); for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.3]) { const a = a0 + i * GOLDEN * 2 + turn, f = leafFrame([Math.cos(a) * r0 * 2, H * 0.01, Math.sin(a) * r0 * 2], [Math.cos(a), 0.35, Math.sin(a)]); const cloud = leafCloud(f, size, shape); if (!space.fits(cloud)) continue; rosette.push(...cloud); m.at().bind(0, 0); quiet(m, 0.3, () => stalked(ctx, m, f, size, shape, { phase: i / n, tone: -0.15 })); break } } })
  space.add(rosette) // one body: its leaves may lie on each other, but nothing else on them
  for (const l of sk.limbs) along(l, 0.15, 0.85, H * 0.13, (q, i) => {
    if (plan === 'tower' && i % 2) return
    for (const sc of [1, 0.75]) for (const turn of [0, 0.5, -0.5, 1, -1, 1.6]) { const side = around(q.dir, i * 2.4 + turn), f = leafFrame(mad(q.p, side, q.r), add(side, mul(q.dir, 0.6))), size = H * g.leafSize * 0.8 * sc, cloud = leafCloud(f, size, shape); if (!space.fits(cloud, l)) continue; space.add(cloud); m.at().bind(q.flex, q.phase); quiet(m, 0.3, () => stalked(ctx, m, f, size, shape, { phase: q.phase + i * 0.1, tone: -0.1 })); return }
  })
  for (const c of plans) { m.at().bind(...c.bind); coil(ctx, m, c.base, c.dir, c.side, c.L, c.w, c.o, c.phase, c.axis) }
}

/** One plant's kind of cloud head. */
export const cloudKind = r => ({ head: r.weighted({ mop: 2, lace: 2.5, cone: 2, cloud: 3.2 }), lobe: r.range(0.3, 0.6), cup: r.range(-0.05, 0.3), ruffle: r.range(0, 0.07), shift: r.range(0.35, 0.95), skew: r.range(0, 0.4), seed: r.range(0, 90) })

/** A four-lobed floret at p facing d, s its radius. tone 0..1 moves it between the plant's two hues; beads: how many in its little heart. */
function floret(ctx, m, p, d, s, o, tone, phase, sway, along, beads = 1) {
  const { pal, rng } = ctx, lit = ctx.lit, tw = rng.range(0, TAU)
  const edge = a => (1 - o.lobe) + o.lobe * Math.abs(Math.cos(2 * a)) ** 0.55 * (1 + o.skew * Math.sin(a * 2 + 1) * 0.3)
  m.at(frame(p, d, around(d, tw)), s)
  surface(m, ctx.k(16, 12), 3, (u, v) => { const a = u * TAU, r = (0.06 + v * 0.94) * edge(a); return [Math.cos(a) * r, o.cup * r * r + o.ruffle * Math.sin(a * 8 + tw) * v * v, Math.sin(a) * r] }, {
    loop: true, thin: true, paint: (u, v) => { const vein = Math.abs(Math.cos(u * TAU * 2)) ** 20 * (1 - v); m.flex(sway / s, along, phase).skin(0.75, 0.35, 0.05).ink(lerp(lerp(pal.discAt(0.45 + v * 0.5), lerp(lerp(pal.throat, pal.top, 0.4), pal.disc, 0.25), clamp(tone) * o.shift), pal.leafAt(0.6), smooth(0.55, 0, v) * 0.35).map(c => c * (1 - vein * 0.2)), 0.6 + 0.4 * v).glow(pal.glow, (1 - v) ** 3 * 0.25 * lit) },
  })
  for (let i = 0; i < beads; i++) { const a = i / beads * TAU, q = beads > 1 ? 0.1 : 0; turned(m, [Math.cos(a) * q, o.cup * 0.01, Math.sin(a) * q], [Math.cos(a) * q, 1, Math.sin(a) * q], 0.085, PROFILES.ball, { sides: 5, paint: v => m.flex(sway / s, along, phase).skin(0.6, 0.8).ink(pal.nubAt(0.5 + v * 0.5)).glow(pal.glow2, v * 0.75 * lit) }) }
  m.at()
}

/** A beaded heart: tight lit beads packed on a solid ball, or on a dome closed underneath round the neck that carries it. */
function heart(ctx, m, c, U, r, n, full, phase, sway) {
  const { pal } = ctx, x = perp(U), z = cross(U, x), lit = ctx.lit, top = Math.acos(0.25), R = r * 0.9
  const paint = () => m.flex(sway, 0.7, phase).skin(0.5, 0.6).ink(pal.nubAt(0.2), 0.5).glow(pal.glow2, 0.15 * lit)
  if (full) orb(ctx, m, c, R, paint, { nu: 12, nv: 8 })
  else surface(m, ctx.k(14, 8), ctx.k(8, 5), (u, v) => { const a = u * TAU, e = add(mul(x, Math.cos(a)), mul(z, Math.sin(a))); if (v <= 0.8) { const t = v / 0.8 * top; return mad(mad(c, e, R * Math.sin(t)), U, R * Math.cos(t)) } return mad(mad(c, e, R * Math.sin(top) * (1 - v) / 0.2), U, R * 0.25) }, { loop: true, flip: true, paint })
  for (let i = 0; i < n; i++) { const y = full ? 1 - (i + 0.5) / n * 2 : 1 - (i + 0.5) / n * 0.75, k = Math.sqrt(1 - y * y), a = i * GOLDEN, d = norm(add(add(mul(x, Math.cos(a) * k), mul(z, Math.sin(a) * k)), mul(U, y))); turned(m, mad(c, d, r * 0.92), d, r * 1.7 / Math.sqrt(n), PROFILES.ball, { sides: 6, paint: v => m.flex(sway, 0.7, phase).skin(0.6, 0.85, 0.2).ink(pal.nubAt(0.35 + v * 0.65), 0.55 + 0.45 * v).glow(pal.glow2, v * v * 0.8 * lit) }) }
}

/**
 * One head at A opening along U, Rh its reach, on a stem of radius r0 there. The head is one body pivoting on the stem's tip: a neck runs
 * from inside the tip into a solid heart, and everything on the heart beats and swings with it.
 */
export function cloudHead(ctx, m, A, U, Rh, o, kind, phase, r0 = Rh * 0.05) {
  const { rng, pal } = ctx, x = perp(U), z = cross(U, x), sway = Rh * 0.25, noiseAt = p => smooth(-0.25, 0.25, fbm(p[0] / Rh * 1.4 + o.seed, p[1] / Rh * 1.4, p[2] / Rh * 1.4, 2))
  const dirOn = (y, a) => { const k = Math.sqrt(Math.max(0, 1 - y * y)); return norm(add(add(mul(x, Math.cos(a) * k), mul(z, Math.sin(a) * k)), mul(U, y))) }
  const from = m.n, neck = (to, hs) => tube(m, [mad(A, U, -r0), mad(A, U, dist(A, to) * 0.5), to], { sides: ctx.sides(7), cap: 'none', keepRoot: true, radius: t => r0 * (1 + t * 0.4), paint: t => m.flex(hs, t * 0.7, phase).skin(0.3, 0.45).ink(pal.stemAt(0.7 + t * 0.2), 0.7).glow() })
  m.root(A, U)
  if (kind === 'mop' || kind === 'cone') {
    const n = ctx.count(kind === 'mop' ? 90 : 80), c = mad(A, U, Rh * (kind === 'mop' ? 0.75 : 0.4)), s = Rh * (kind === 'mop' ? 2.7 : 2.9) / Math.sqrt(kind === 'mop' ? 90 : 80) // sized by the full count, so the head keeps its reach at any detail
    neck(c, sway * 0.7)
    heart(ctx, m, c, U, Rh * 0.4, ctx.count(36), true, phase, sway * 0.7)
    for (let i = 0; i < n; i++) {
      const y = 1 - (i + 0.5) / n * (kind === 'mop' ? 1.6 : 1.85), a = i * GOLDEN + o.seed, d = dirOn(y, a), stretch = kind === 'cone' ? [1, 2.1 * (0.5 + 0.5 * y) + 0.5, 1] : [1, 1, 1], p = add(c, mul(add(mul(sub(d, mul(U, y)), Rh * 0.85 * (kind === 'cone' ? 1.1 - (0.5 + 0.5 * y) * 0.7 : 1)), mul(U, y * Rh * 0.85 * stretch[1])), 1))
      m.root(A, U); m.held = true; tube(m, [c, p], { sides: 3, cap: 'none', keepRoot: true, radius: () => Rh * 0.012, paint: () => m.flex(sway, 0.6, phase).ink(pal.leafAt(0.4)).glow() }); m.held = false
      floret(ctx, m, p, norm(add(d, mul(U, 0.25))), s * rng.range(0.85, 1.15), o, noiseAt(p), phase + 0.05 * Math.sin(a), sway, 0.75, 1) // packed tight, so their rhythm drifts smoothly round the head
    }
  } else if (kind === 'lace') {
    const c = mad(A, U, Rh * -0.45)
    neck(mad(c, U, Rh * 0.75 * 0.9 * 0.25 + Rh * 0.02), sway * 0.7)
    heart(ctx, m, c, U, Rh * 0.75, ctx.count(110), false, phase, sway * 0.7)
    const n = rng.int(7, 13)
    for (let i = 0; i < n; i++) { const a = i / n * TAU + rng.range(-0.15, 0.15), d = dirOn(rng.range(-0.05, 0.25), a), p = mad(mad(A, U, Rh * 0.1), d, Rh * rng.range(0.85, 1.05)); m.root(A, U); m.held = true; tube(m, [mad(A, U, Rh * 0.1), mad(mad(A, U, Rh * 0.22), d, Rh * 0.5), p], { sides: 3, cap: 'none', keepRoot: true, radius: () => Rh * 0.012, paint: t => m.flex(sway, t * 0.75, phase + a / TAU).ink(pal.stemAt(0.7)).glow() }); m.held = false; floret(ctx, m, p, norm(add(U, mul(d, 0.6))), Rh * rng.range(0.3, 0.42), o, noiseAt(p), phase + a / TAU, sway, 0.75, 4) }
  } else {
    // A loose cloud: florets hang round the heart on stalks as fine as hair, and drift on their own.
    const c = mad(A, U, Rh * 0.5), n = ctx.count(rng.int(26, 44))
    neck(c, sway * 0.4)
    heart(ctx, m, c, U, Rh * 0.32, ctx.count(60), true, phase, sway * 0.4)
    for (let i = 0; i < n; i++) { const d = dirOn(1 - (i + 0.5) / n * 1.7, i * GOLDEN + o.seed), L = Rh * rng.range(0.6, 1.15), p = mad(c, d, L), mid = add(mad(c, d, L * 0.5), mul(U, L * 0.12)), ph = phase + i / n; m.root(c, U); m.held = true; tube(m, curve([mad(c, d, Rh * 0.28), mid, p], 5), { sides: 3, cap: 'none', keepRoot: true, radius: t => Rh * 0.006 * (1.2 - t * 0.5), paint: t => m.flex(sway * 1.8, t * 0.8, ph).ink(pal.threadAt(t)).glow(pal.glow, t * 0.2 * ctx.lit) }); m.held = false; floret(ctx, m, p, norm(add(d, mul(U, 0.3))), Rh * rng.range(0.16, 0.24), o, noiseAt(p), ph, sway * 1.8, 0.85, 4) }
  }
  for (let i = from; i < m.n; i++) { m.rootA.set(A, i * 7); m.rootA.set(U, i * 7 + 3); m.rootA[i * 7 + 6] = 1 }
}

/** Room a cloud head at A along U takes up: its heart and where its florets stand. */
function cloudCloud(A, U, Rh, o, kind) {
  const x = perp(U), z = cross(U, x), dirOn = (y, a) => { const k = Math.sqrt(Math.max(0, 1 - y * y)); return norm(add(add(mul(x, Math.cos(a) * k), mul(z, Math.sin(a) * k)), mul(U, y))) }, out = [], P = (p, r) => out.push({ p, r, far: true })
  if (kind === 'mop' || kind === 'cone') {
    const c = mad(A, U, Rh * (kind === 'mop' ? 0.75 : 0.4)), s = Rh * (kind === 'mop' ? 2.7 : 2.9) / Math.sqrt(kind === 'mop' ? 90 : 80); P(c, Rh * 0.45)
    for (let i = 0, n = 30; i < n; i++) { const y = 1 - (i + 0.5) / n * (kind === 'mop' ? 1.6 : 1.85), d = dirOn(y, i * GOLDEN + o.seed), st = kind === 'cone' ? 2.1 * (0.5 + 0.5 * y) + 0.5 : 1; P(add(c, add(mul(sub(d, mul(U, y)), Rh * 0.85 * (kind === 'cone' ? 1.1 - (0.5 + 0.5 * y) * 0.7 : 1)), mul(U, y * Rh * 0.85 * st))), s * 1.3) }
  } else if (kind === 'lace') { P(mad(A, U, Rh * -0.2), Rh * 0.8); for (let i = 0; i < 14; i++) P(mad(mad(A, U, Rh * 0.15), dirOn(0.1, i / 14 * TAU), Rh * 0.95), Rh * 0.48) }
  else { const c = mad(A, U, Rh * 0.5); P(c, Rh * 0.4); for (let i = 0, n = 30; i < n; i++) P(mad(c, dirOn(1 - (i + 0.5) / n * 1.7, i * GOLDEN + o.seed), Rh * 0.88), Rh * 0.5) }
  return out
}

/** Cloudheads: a mound, a standard tree, arching canes of cones, or slim stems each holding a loose cloud. */
export function cloudhead(ctx, m) {
  const { rng, g, height: H } = ctx, o = ctx.once('cloud', cloudKind), plan = ctx.once('plan', r => ({ mop: 'mound', lace: r.chance(0.5) ? 'mound' : 'standard', cone: 'arching', cloud: r.chance(0.6) ? 'slim' : 'standard' })[o.head]), shape = ctx.once('leaf', r => ({ ...leafShape(r), wide: r.range(0.85, 1.25), lobes: 0, cup: r.range(0, 0.35) }))
  const G = new Grower(rng.fork('form')), r0 = H * g.girth, a0 = rng.range(0, TAU)
  if (plan === 'mound') for (let i = 0, n = g.arms + 2; i < n; i++) { const q = Math.sqrt((i + 0.5) / n), a = a0 + i * GOLDEN, l = G.limb([Math.cos(a) * q * r0 * 3, 0, Math.sin(a) * q * r0 * 3], out(a, q * 0.9 + 0.1), H * rng.range(0.7, 0.95) * (1.05 - q * 0.25), { r0, r1: r0 * 0.6, steps: 10, wander: 0.3, rise: 0.15, depth: 1 }); if (rng.chance(0.4)) { const s = G.at(l, rng.range(0.45, 0.7)); G.limb(s.p, norm(add(s.dir, mul(around(s.dir, rng.range(0, TAU)), 0.7))), H * rng.range(0.25, 0.4), { r0: s.r * 0.7, r1: s.r * 0.5, steps: 6, wander: 0.3, rise: 0.2, depth: 2, from: s }) } }
  else if (plan === 'standard') { const t = G.limb([0, 0, 0], out(a0, 0.05), H * 0.55, { r0: r0 * 2.2, r1: r0 * 1.6, steps: 10, wander: 0.3, flare: 0.8, tip: false }), e = t.nodes.at(-1); for (let i = 0, n = g.arms + 1; i < n; i++) { const a = a0 + i * GOLDEN; G.limb(e.p, out(a, rng.range(0.4, 1.1)), H * rng.range(0.25, 0.42), { r0: e.r * 0.6, r1: e.r * 0.35, steps: 7, wander: 0.35, rise: 0.25, depth: 1, from: e }) } }
  else if (plan === 'arching') for (let i = 0, n = g.arms + 1; i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.3, 0.3); G.limb([Math.cos(a) * r0 * 2, 0, Math.sin(a) * r0 * 2], out(a, rng.range(0.15, 0.45)), H * rng.range(0.9, 1.15), { r0, r1: r0 * 0.55, steps: 14, wander: 0.15, curl: rng.range(0.8, 1.5), curlAxis: droop(a), depth: 1 }) }
  else for (let i = 0, n = rng.int(2, 5); i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.4, 0.4); G.limb([Math.cos(a) * r0 * 2, 0, Math.sin(a) * r0 * 2], out(a, rng.range(0.05, 0.3)), H * rng.range(0.7, 1), { r0: r0 * 0.7, r1: r0 * 0.45, steps: 14, wander: 0.2, curl: rng.range(0, 0.7), curlAxis: droop(a), depth: 1 }) }
  const sk = G.done()
  // Every head is one body that beats and drifts by itself. Heads in a canopy brush one another and the branches beside them, as separate
  // heads do (their florets drift through each other by design), but one that would sink deep into a head already out, or into another
  // stem, shrinks a little. A stem that ends without a head is left out.
  const tips = sk.tips.slice(0, 9), Rh = H * g.head / Math.max(1, Math.sqrt(tips.length) * 0.5), gap = H * 0.012, kept = []
  const heads = tips.map(t => ({ t, R: Rh * rng.range(0.8, 1.15), kind: o.head === 'lace' && rng.chance(0.25) ? 'mop' : o.head })), cloudOf = h => cloudCloud(h.t.p, h.t.dir, h.R, o, h.kind)
  const bare = l => !hasChild(sk.limbs, l), cut = l => sk.limbs.splice(sk.limbs.indexOf(l), 1)
  for (const l of [...sk.limbs]) if (bare(l) && !heads.some(h => h.t.limb === l)) cut(l)
  for (const h of heads) {
    const core = c => c.map(q => ({ ...q, r: q.r * 0.4 })), others = room(gap).stems(sk.limbs.filter(l => l !== h.t.limb)); for (const e of kept) others.add(core(cloudOf(e)))
    for (let k = 0; k < 4 && !others.fits(core(cloudOf(h))); k++) h.R *= 0.88
    kept.push(h)
  }
  const space = room(gap).stems(sk.limbs); for (const h of kept) space.add(cloudOf(h))
  roots(ctx, m, sk)
  for (const l of sk.limbs) limbTube(ctx, m, l, { sides: l.depth ? 8 : 11, color: (t, T) => ctx.pal.stemAt(0.15 + T * 0.6) })
  // Leaf pairs turn round the stem, or shrink, until they are clear of the heads, the other stems and the pairs already out.
  for (const l of sk.limbs) if (l.depth) along(l, 0.25, 0.85, H * 0.11 / g.coverDensity, (q, i) => {
    const size = H * g.leafSize * rng.range(0.8, 1.15)
    for (const sc of [1, 0.75]) for (const turn of [0, 0.5, -0.5, 1, -1]) {
      const pair = [0, Math.PI].map(s => { const side = around(q.dir, i * 1.5708 + s + turn); return leafFrame(mad(q.p, side, q.r), add(add(side, mul(q.dir, 0.4)), [0, -0.05, 0])) }), cloud = pair.flatMap(f => leafCloud(f, size * sc, shape, 0.25))
      if (!space.fits(cloud, l)) continue
      space.add(cloud); m.at().bind(q.flex, q.phase); pair.forEach((f, j) => quiet(m, 0.3, () => stalked(ctx, m, f, size * sc, shape, { phase: q.phase + j * Math.PI * 0.05, tone: -0.1, stalk: 0.25 }))); return
    }
  })
  kept.forEach((h, i) => { const t = h.t; m.at().bind(t.flex, t.phase); cloudHead(ctx, m, t.p, t.dir, h.R, o, h.kind, t.phase + i * 0.1, t.r) })
}
