// Cradles: perfect spheres of forked twigs that grip a dying tree and drink from it. The tree is drawn here too.
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, lerp, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { fbm, noise } from '../core/noise.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from './stems.js'
import { ride } from './ride.js'
import { around, nodeAt, orb, out, roots, UP } from './orders3.js'

const WOOD = [0.13, 0.12, 0.11]
/** Dead wood: furrowed, grey, lichened, every end snapped off. */
function deadwood(ctx, m, sk, seed, open = false) {
  const { pal } = ctx, tint = lerp(WOOD, pal.base, 0.3), pale = lerp([0.42, 0.4, 0.37], pal.rim, 0.15), lichen = lerp(pal.leafAt(0.6), [0.6, 0.62, 0.45], 0.5)
  for (const l of sk.limbs) {
    const Lm = (l.nodes.at(-1).len - l.nodes[0].len) / (l.nodes[0].r + 1e-3), bark = (a, t) => fbm(Math.cos(a) * 6 + seed + l.depth * 7, Math.sin(a) * 6, t * Lm * 0.12, 3)
    limbTube(ctx, m, l, {
      sides: l.depth ? 12 : 24, dense: 3, cap: 'round',
      section: (a, t) => (1 + 0.2 * bark(a, t)) * (t > 0.94 ? 1 - 0.45 * smooth(0.94, 1, t) * (0.5 + 0.5 * Math.sin(a * 4 + seed)) : 1),
      color: (t, T, a, p) => { const b = bark(a, t), li = smooth(0.62, 0.8, fbm(p[0] * 26 + seed, p[1] * 26, p[2] * 26, 2) + 0.5); return lerp(lerp(tint, pale, smooth(-0.15, 0.35, b) * 0.7), lichen, li * 0.6).map(x => x * (0.55 + 0.55 * smooth(-0.25, 0.2, b))) },
    })
    // A fallen log shows its first end too: close it with bare wood and growth rings, on the same rim as the bark.
    if (open && !l.depth) {
      const pts = curve(l.nodes.map(n => [...n.p, n.r, n.flex, n.phase, n.t]), Math.max(4, Math.round((l.nodes.length - 1) * 3 * ctx.fine))), f = frames(pts.map(p => p.slice(0, 3)))[0], r = pts[0][3]
      m.at().root(f.o, f.y, false).bind(pts[0][4], pts[0][5])
      surface(m, ctx.sides(24), ctx.k(6, 3), (u, v) => { const a = u * TAU, k = r * (1 + 0.2 * bark(a, 0)) * v; return add(f.o, add(add(mul(f.x, Math.cos(a) * k), mul(f.z, Math.sin(a) * k)), mul(f.y, -r * 0.1 * (1 - v * v)))) }, {
        loop: true, paint: (u, v, p) => { const ring = smooth(0.3, 0.9, Math.sin(v * 26 + fbm(p[0] / r * 3 + seed, p[1] / r * 3, p[2] / r * 3, 2) * 4)); m.flex(0).skin(0.15, 0.2).ink(lerp(lerp(pale, tint, 0.25 + ring * 0.35), tint, smooth(0.86, 0.97, v)), 0.6 + 0.3 * v).glow() },
      })
    }
  }
}

/** One plant's kind of cradle. */
export const cradleKind = r => ({ angle: r.range(0.65, 1), shrink: r.range(0.86, 0.92), out: r.range(0.12, 0.3), three: r.range(0, 0.15), berry: r.range(0.3, 0.6), leaf: r.range(0.9, 1.4), levels: 10, first: r.range(0.26, 0.34), hang: r.chance(0.4) })

/** Distance from p to the bark of a skeleton, with room for its furrows. */
export const toBark = (limbs, p) => { let d = 1e9; for (const l of limbs) for (let i = 1; i < l.nodes.length; i++) { const a = l.nodes[i - 1], b = l.nodes[i], ab = sub(b.p, a.p), t = clamp(dot(sub(p, a.p), ab) / (dot(ab, ab) || 1)); d = Math.min(d, dist(p, mad(a.p, ab, t)) - mix(a.r, b.r, t) * 1.3) } return d }

/**
 * A ball of forked twigs of radius Rb round C, grown from the grip `at` on a host branch of radius hr. clear(p) is how far p is
 * from the host's bark: past the grip, the twigs keep off the wood, so the ball beats round the branches it engulfs without rubbing them.
 */
export function cradle(ctx, m, at, C, Rb, hr, o, phase, clear = () => 1e9) {
  const { rng, pal } = ctx, lit = ctx.lit, segs = [], forks = [], tips = [], most = ctx.count(300), gap = ctx.height * 0.016
  const grow = (p, d, l, r, lv, roll) => {
    let e = mad(p, d, l); const pc = sub(p, C), b = dot(pc, d), c = dot(pc, pc) - Rb * Rb, disc = b * b - c
    let last = lv >= o.levels || segs.length > most; if (dist(e, C) > Rb && disc > 0) { e = mad(p, d, Math.max(l * 0.3, -b + Math.sqrt(disc))); last = true }
    if (lv >= 2 && (clear(e) < gap + r || clear(lerp(p, e, 0.5)) < gap + r)) return false
    segs.push({ p, e, r, lv }); if (last || dist(e, C) > Rb * 0.92) { tips.push({ p: e, d, lv }); return true }
    const k = rng.chance(o.three) ? 3 : 2, ax = rotate(perp(d), d, roll), radial = norm(sub(e, C))
    forks.push({ p: e, d, lv, ax }); let any = false
    for (let i = 0; i < k; i++) { const ang = k === 2 ? (i ? 1 : -1) * o.angle : (i - 1) * o.angle * 1.1; any = grow(e, norm(add(rotate(d, ax, ang * rng.range(0.85, 1.15)), mul(radial, o.out))), l * o.shrink * rng.range(0.9, 1.08), r * 0.8, lv + 1, roll + Math.PI / 2 + rng.range(-0.3, 0.3)) || any }
    if (!any) tips.push({ p: e, d, lv }) // pruned by the wood: it ends in leaves like any other twig
    return true
  }
  grow(at, norm(sub(C, at)), Rb * o.first, Rb * 0.045, 0, rng.range(0, TAU))
  const from = m.n, hang = norm(sub(C, at))
  ride(m, p => [Rb * 0.25, clamp(dist(p, at) / (Rb * 2)), phase + dist(p, at) / Rb * 0.05, at], () => {
    for (const s of segs) tube(m, [s.p, s.e], { sides: ctx.sides(s.lv < 3 ? 6 : 4), cap: 'round', keepRoot: true, radius: t => s.r * (1 + 0.45 * smooth(0.75, 1, t)), paint: t => m.skin(0.4, 0.6).ink(pal.stemAt(0.55 + s.lv * 0.05 + t * 0.04).map((x, i) => mix(x, pal.leafAt(0.4)[i], 0.45)), 0.65 + 0.35 * clamp(s.lv / 5)).glow(pal.glow, (s.lv < 2 ? 0.35 : 0) * lit) })
    // Two thick strap leaves at every tip.
    const size = Rb * 0.045 * o.leaf
    for (const t of tips) for (const s of [-1, 1]) { const ax = perp(t.d), d = norm(rotate(t.d, ax, s * rng.range(0.35, 0.7))); if (t.lv >= 2 && clear(mad(t.p, d, size * 3.6)) < gap) continue; turned(m, t.p, d, size, [[0.25, 0], [0.9, 0.7], [1, 1.7], [0.6, 2.9], [0, 3.6]], { sides: 4, section: a => 0.22 + 0.78 * Math.abs(Math.cos(a)), paint: v => m.skin(0.35, 0.8, 0.1).ink(pal.leafAt(0.35 + v * 0.45), 0.6 + 0.4 * v).glow() }) }
    // Berries sit in the forks: clear skins with a lit seed inside.
    for (const f of forks) if (f.lv >= 2 && rng.chance(o.berry)) for (let j = 0, n = rng.int(1, 3); j < n; j++) {
      const rb = Rb * rng.range(0.032, 0.045), c = mad(mad(f.p, f.d, rb * 1.1), around(f.d, j * 2.1 + rng.next()), rb * 0.9)
      if (clear(c) < gap + rb) continue
      m.at(); turned(m, mad(c, UP, -rb * 0.35), UP, rb * 0.35, PROFILES.ball, { sides: 6, paint: () => m.skin(0.7, 0.8).ink(pal.tip).glow(pal.glow2, 0.95 * lit) })
      orb(ctx, m, c, rb, (u, v) => m.skin(0.85, 1, 0.3).ink(lerp(pal.thread, pal.tip, 0.3), 1).glow(pal.glow2, 0.15 * lit), { glass: true, nu: 10, nv: 6 })
    }
  })
  // The whole ball beats as one body about its grip, along the line it hangs on.
  for (let i = from; i < m.n; i++) m.rootA.set(hang, i * 7 + 3)
  return segs.length
}

/** The grip: a burl swollen round the host, root fingers wrapped about it, and lit strands running back along the branch. */
function grip(ctx, m, limb, t, hr, seed) {
  const { pal, rng } = ctx, q = nodeAt(limb, t), lit = ctx.lit
  // The burl and the fingers are swollen bark: they pivot on the branch's centre line, so they swell and sway with it.
  m.at().bind(q.flex, q.phase).root(q.p, q.dir, false)
  orb(ctx, m, q.p, hr * 1.22, (u, v, p) => { const n = fbm(p[0] / hr * 2 + seed, p[1] / hr * 2, p[2] / hr * 2, 3); m.flex(0).skin(0.2, 0.25).ink(lerp(lerp(WOOD, [0.4, 0.38, 0.35], 0.4), pal.stemAt(0.5), smooth(0, 0.5, n) * 0.6), 0.7).glow(pal.glow, smooth(0.25, 0.45, n) * 0.4 * lit) }, { nu: 14, nv: 9, s: [1, 0.9, 1], bump: (a, b) => 1 + 0.18 * noise(Math.cos(a) * 2 + seed, Math.sin(a) * 2, b * 2) })
  for (let i = 0, n = rng.int(3, 6); i < n; i++) {
    const dir = rng.chance(0.5) ? 1 : -1, len = rng.range(0.08, 0.3), a0 = rng.range(0, TAU), turn = rng.range(1.5, 4) * rng.sign(), N = ctx.k(16, 8), pts = [], ks = []
    for (let j = 0; j <= N; j++) { const s = j / N, k = nodeAt(limb, clamp(t + dir * s * len)); ks.push(k); pts.push(mad(k.p, around(k.dir, a0 + turn * s), k.r * 1.04)) }
    tube(m, pts, { sides: ctx.sides(5), cap: 'point', keepRoot: true, radius: s => hr * 0.16 * (1.2 - s), paint: s => { const k = ks[Math.round(s * N)]; m.root(k.p, k.dir, false).bind(k.flex, k.phase).flex(0, 1 - s, q.phase).skin(0.4, 0.6).ink(pal.stemAt(0.45 + s * 0.2)).glow(pal.glow, (0.4 + 0.5 * (1 - s)) * lit) } })
  }
}

/** Cradles: a dead snag, bough, fork or log, and the balls that have taken it. */
export function parasite(ctx, m) {
  const { rng, g, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ snag: 3, bough: 2, fork: 2, log: 1.5 })), o = ctx.once('cradle', cradleKind), seed = rng.range(0, 90)
  const G = new Grower(rng.fork('host')), R0 = H * g.girth, a0 = rng.range(0, TAU)
  if (plan === 'log') {
    const L = H * 1.2, d = [Math.cos(a0), 0, Math.sin(a0)], log = G.limb(mad([0, R0 * 1.3, 0], d, -L / 2), d, L, { r0: R0 * 1.4, r1: R0 * 1.1, steps: 14, wander: 0.15, tip: false })
    for (const nd of log.nodes) nd.p[1] = nd.r * 0.85
    for (let i = 0, n = rng.int(2, 4); i < n; i++) { const q = G.at(log, mix(0.15, 0.85, (i + 0.5) / n)), a = rng.range(0, TAU); G.limb(mad(q.p, UP, q.r * 0.6), out(a, rng.range(0.1, 0.6)), H * rng.range(0.3, 0.6), { r0: q.r * 0.5, r1: q.r * 0.25, steps: 8, wander: 0.4, depth: 1, from: q, tip: false }) }
  } else {
    const lean = plan === 'bough' ? rng.range(0.35, 0.6) : rng.range(0, 0.15), trunk = G.limb([0, 0, 0], out(a0, lean), H * (plan === 'fork' ? 0.42 : plan === 'bough' ? 0.55 : 0.82), { r0: R0, r1: R0 * 0.62, steps: 14, wander: 0.6, flare: 1, tip: false }), e = trunk.nodes.at(-1)
    if (plan === 'bough') G.limb(e.p, out(a0, rng.range(1.2, 1.45)), H * rng.range(0.7, 0.95), { r0: e.r * 0.95, r1: e.r * 0.35, steps: 14, wander: 0.25, rise: -0.1, depth: 1, from: e, tip: false })
    const arms = plan === 'fork' ? 2 : plan === 'bough' ? rng.int(1, 3) : rng.int(2, 4)
    for (let i = 0; i < arms; i++) { const q = plan === 'fork' ? e : G.at(trunk, rng.range(0.4, 0.9)), a = a0 + Math.PI * (plan === 'fork' ? i : 1) + rng.range(-1, 1), l = G.limb(q.p, out(a, plan === 'fork' ? rng.range(0.35, 0.6) : rng.range(0.7, 1.2)), H * rng.range(0.3, 0.55), { r0: q.r * (plan === 'fork' ? 0.8 : 0.6), r1: q.r * 0.25, steps: 10, wander: 0.9, rise: 0.1, depth: 1, from: q, tip: false }); for (let k = 0, n = rng.int(1, 3); k < n; k++) { const s = G.at(l, rng.range(0.3, 0.8)); G.limb(s.p, norm(add(s.dir, mul(rng.dir(), 0.9))), H * rng.range(0.08, 0.2), { r0: s.r * 0.5, r1: s.r * 0.2, steps: 5, wander: 0.5, depth: 2, from: s, tip: false }) } }
  }
  const sk = G.done()
  for (const l of sk.limbs) for (const nd of l.nodes) nd.flex *= 0.3 // dead wood hardly moves
  roots(ctx, m, sk)
  deadwood(ctx, m, sk, seed, plan === 'log')
  // Balls: the first is the biggest, each takes a branch where there is room.
  const placed = [], n = g.balls
  for (let i = 0, tries = 0; placed.length < n && tries < 80; tries++) {
    const l = rng.pick(sk.limbs.filter(l => l.depth < 2 || rng.chance(0.3))), t = rng.range(0.3, 0.92), q = nodeAt(l, t), Rb = H * g.ball * (placed.length ? rng.range(0.45, 0.85) : 1)
    if (q.p[1] < H * 0.25 && plan !== 'log') continue
    const hang = (o.hang || plan === 'bough') && q.dir[1] < 0.6 && rng.chance(0.6), side = norm(add(hang ? [0, -1, 0] : [0, 0.35, 0], around(q.dir, rng.range(0, TAU)))), at = mad(q.p, side, q.r * 0.7), C = mad(at, side, Rb * 0.92)
    if (C[1] - Rb < 0.02 * H || placed.some(b => dist(b.C, C) < (b.Rb + Rb) * 1.3)) continue
    placed.push({ l, t, q, at, C, Rb })
  }
  placed.forEach((b, i) => { grip(ctx, m, b.l, b.t, b.q.r, seed + i); m.at().bind(b.q.flex, b.q.phase); cradle(ctx, m, b.at, b.C, b.Rb, b.q.r, o, i / Math.max(1, placed.length), p => toBark(sk.limbs, p)) })
}
