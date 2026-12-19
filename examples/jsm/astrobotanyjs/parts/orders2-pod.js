// Podrattles: beans whose pods are the body. Clear, curled and twisted, seeds lit inside; the ripest have sprung open into a pair of helices.
import { add, clamp, cross, curve, dot, frame, GOLDEN, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from './stems.js'
import { ride } from './ride.js'
import { arcPts, blade, faceFrames, limbOf, mixc, room, shade, stemTube } from './orders2.js'

const UP = [0, 1, 0], DOWN = [0, -1, 0]
export const podLook = r => ({
  kind: r.weighted({ scimitar: 2, coil: 2, twist: 3, loop: 1, beads: 2 }), flat: r.range(0.3, 0.55), turns: r.range(1.3, 2.8), twist: r.range(0.7, 1.7) * r.sign(), seeds: r.int(4, 9), bead: r.range(0.05, 0.3),
  cluster: r.int(1, 4), leaf: r.weighted({ three: 3, pinnate: 2 }), pairs: r.int(4, 8), vturns: r.range(1.2, 2.4),
})

/** Pod outline along its length: tapers to a stalk at one end and a beak at the other, swelling over each seed. */
const env = (t, o, bead) => Math.sin(Math.PI * clamp(t * 1.02)) ** 0.42 * (1 - 0.55 * smooth(0.86, 1, t)) * (1 + bead * (Math.cos(TAU * (o.seeds * mix(-0.04, 1.04, t) - 0.5)) * 0.5 + 0.5) - bead * 0.5)

/** Centre line of a pod hanging from p along d. */
function podPath(ctx, p, d, L, kind, o, hand, w) {
  const N = ctx.k(34, 12), side = perp(d), z = cross(d, side)
  if (kind === 'coil') { const rc = Math.max(L / (o.turns * TAU) * 0.82, w * 2.1), turns = Math.min(o.turns, L * 0.85 / (rc * TAU)), pitch = w * 2.8 * turns; return Array.from({ length: N + 1 }, (_, i) => { const t = i / N, a = t * turns * TAU * hand, r = rc * smooth(0, 0.15, t); return add(p, add(mul(d, t * pitch + smooth(0, 0.15, t) * rc * 0.3), add(mul(side, (Math.cos(a) - 1) * r), mul(z, Math.sin(a) * r)))) }) }
  if (kind === 'loop') { const pts = []; let q = p, e = d; for (let i = 0; i <= N; i++) { const t = i / N; pts.push(q); e = rotate(e, side, Math.sin(t * TAU) * 4.2 / N * hand); q = mad(q, e, L / N) } return pts }
  return arcPts(p, d, L, N, { axis: side, turn: (kind === 'twist' ? 0.5 : kind === 'beads' ? 0.9 : 1.5) * hand * ctx.rng.range(0.7, 1.2), wob: 0.02, q: ctx.rng.range(0, 6) })
}

/** One pod from p along d, length L, width w. open: sprung into two twisting valves. Swings as one body with its seeds. */
export function pod(ctx, m, p, d, L, w, o, { kind = o.kind, open = false, ph = 0, tone = 0, axis = d } = {}) {
  const pal = ctx.pal, rng = ctx.rng, hand = rng.sign(), bead = kind === 'beads' ? 0.5 : kind === 'twist' ? o.bead * 0.4 : o.bead, glassy = pal.discAt(0.35 + tone * 0.3), seam = pal.backAt(0.15)
  m.at().root(p, axis); const held = m.held; m.held = true
  ride(m, q => [L * 0.32, clamp(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / L), ph], () => {
    if (!open) {
      const pts = podPath(ctx, p, d, L, kind, o, hand, w), N = pts.length - 1, fr = faceFrames(pts, perp(d)), tw = kind === 'twist' ? o.twist * TAU : 0.4
      const sec = (i, a) => { const f = fr[i], t = i / N, W = w * env(t, o, bead), b = tw * t, x = rotate(f.x, f.y, b), z = rotate(f.z, f.y, b), k = W * (1 + 0.1 * Math.exp(-((Math.cos(a) - 1) ** 2) * 30)); return add(f.o, add(mul(x, Math.cos(a) * k), mul(z, Math.sin(a) * k * o.flat))) }
      m.skin(0.88, 0.95, 0.25)
      surface(m, ctx.k(14, 7), N, (u, v) => sec(Math.round(v * N), u * TAU), { loop: true, glass: true, paint: (u, v) => { const a = u * TAU, s = Math.exp(-((Math.cos(a) - 1) ** 2) * 30) + Math.exp(-((Math.cos(a) + 1) ** 2) * 30); m.ink(mixc(glassy, seam, s * 0.6), 0.85).glow(pal.glow, s * 0.25 * ctx.lit) } })
      for (let i = 0; i < o.seeds; i++) { const t = mix(0.06, 0.94, (i + 0.5) / o.seeds), j = Math.round(t * N), f = fr[j], k = w * env(t, o, bead) * 0.5; turned(m, mad(f.o, f.y, -k), f.y, k, PROFILES.ball, { sides: ctx.sides(7), section: a => Math.abs(Math.cos(a)) * 0.35 + 0.65, paint: v => m.skin(0.5, 0.9, 0.3).ink(mixc(pal.tip, pal.nubAt(0.3), v * 0.4)).glow(pal.glow2, 0.75 * ctx.lit) }) }
    } else {
      // Sprung: the valves part from the beak back and each rolls into a helix, a few seeds still held on the inner face.
      const side = perp(d)
      for (const j of [-1, 1]) {
        const dj = rotate(d, side, j * 0.5), x0 = perp(dj), z0 = cross(dj, x0), rh = w * 1.5, N = ctx.k(36, 12), pts = [], rad = []
        for (let i = 0; i <= N; i++) { const t = i / N, th = t * o.vturns * TAU * j * hand, r = rh * smooth(0, 0.25, t), ra = add(mul(x0, Math.cos(th)), mul(z0, Math.sin(th))); pts.push(add(add(p, mul(dj, t * L * 0.72)), add(mul(x0, -r), mul(ra, r)))); rad.push(ra) }
        const fr = pts.map((q, i) => { const y = norm(sub(pts[Math.min(N, i + 1)], pts[Math.max(0, i - 1)])), z = norm(sub(rad[i], mul(y, dot(rad[i], y)))); return { o: q, y, z, x: cross(y, z) } })
        surface(m, ctx.k(6, 4), N, (u, v) => { const f = fr[Math.round(v * N)], s = (u - 0.5) * 2, W = w * 0.85 * env(v, o, bead * 0.5) + w * 0.05; return add(f.o, add(mul(f.x, s * W), mul(f.z, (1 - s * s) * W * 0.45))) }, { thin: true, paint: (u, v) => { const e = Math.abs(u - 0.5) * 2; m.skin(0.8, 0.8, 0.2).ink(mixc(glassy, seam, smooth(0.7, 1, e) * 0.7), 0.85).glow(pal.glow, smooth(0.8, 1, e) * 0.4 * ctx.lit) } })
        for (let i = 0; i < o.seeds; i += 2) { const t = mix(0.15, 0.9, (i + 0.5) / o.seeds), f = fr[Math.round(t * N)], k = w * 0.42; turned(m, add(f.o, add(mul(f.x, (i % 4 ? 1 : -1) * w * 0.45), mul(f.z, -k * 0.2))), mul(f.z, -1), k, PROFILES.ball, { sides: ctx.sides(7), paint: () => m.skin(0.5, 0.9).ink(pal.tip).glow(pal.glow2, 0.85 * ctx.lit) }) }
      }
    }
    m.skin(0.3, 0.5).glow(); turned(m, p, d, w * 0.25, [[1.2, -0.3], [1.5, 0.6], [0.8, 1.4], [0.6, 2.2]], { sides: ctx.sides(6), section: a => 1 + 0.3 * Math.cos(a * 5), paint: v => m.ink(pal.stemAt(0.6)) })
  })
  m.held = held; m.at()
}

/** A trifoliate or pinnate leaf from p along d, face up. Its petiole or rachis is stem, so the leaflets on it stay where they grow. */
function leaf(ctx, m, p, d, L, o, ph, f0) {
  const pal = ctx.pal, rng = ctx.rng, side = norm(cross(d, UP)), up = norm(cross(side, d))
  const one = (q, e, l, W) => { const pts = arcPts(q, e, l, ctx.k(8, 4), { axis: norm(cross(e, UP)), turn: -0.5 }); m.root(q, e); blade(ctx, m, pts, up, v => W * Math.sin(Math.PI * Math.min(1, v * 0.96 + 0.04)) ** 0.75 * (1 - 0.2 * v), { ruffle: 0.05, cup: 0.15, veins: 6, flex: l * 0.25, phase: ph, glow: 0.5, along: [0.4, 1] }) }
  m.at().bind(f0, ph)
  if (o.leaf === 'three') {
    const pe = arcPts(p, d, L * 0.45, 5, { axis: side, turn: -0.4 }), e = pe[5], dir = norm(sub(pe[5], pe[4]))
    stemTube(m, pe, { sides: ctx.sides(5), radius: t => L * 0.025 * (1 - t * 0.4), paint: t => m.flex(L * 0.08, t * 0.4, ph).ink(pal.stemAt(0.7)).glow() })
    // The three leaflets cross at the petiole's end, so they share its pivot and fold together when they beat.
    for (const a of [-1.05, 0, 1.05]) { const from = m.n; one(e, rotate(dir, up, a), L * (a ? 0.48 : 0.6), L * (a ? 0.16 : 0.2)); for (let i = from; i < m.n; i++) m.rootA.set([...e, ...dir, 1], i * 7) }
  } else {
    const ra = arcPts(p, d, L, 2 * o.pairs + 2, { axis: side, turn: -0.6 })
    stemTube(m, ra, { sides: ctx.sides(5), cap: 'point', radius: t => L * 0.018 * (1 - t * 0.6), paint: t => m.flex(L * 0.15, t * 0.5, ph).ink(pal.stemAt(0.7)).glow() })
    for (let i = 1; i <= o.pairs; i++) for (const s of [-1, 1]) { const q = ra[i * 2], e = norm(sub(ra[i * 2 + 1], ra[i * 2 - 1])); one(q, norm(add(mul(norm(cross(e, up)), s), mul(e, 0.5))), L * 0.22 * (1 - i / o.pairs * 0.3), L * 0.07) }
  }
}

export function podrattle(ctx, m) {
  const { rng, g, pal, height: H } = ctx, o = ctx.once('pod', podLook), plan = ctx.once('plan', r => r.weighted({ twine: 3, bush: 2, tree: 3, fountain: 2 })), a0 = rng.range(0, TAU)
  const PL = H * g.podLength, PW = PL * g.podWidth, sites = [], leafs = []
  const limbs = [], bark = (l, sides = 9) => { limbs.push(l); m.skin(0.25, 0.45); limbTube(ctx, m, l, { sides, dense: 2, section: a => 1 + 0.06 * Math.cos(a * 6) }) }
  if (plan === 'twine') {
    // Two to four stems twine into a rope that rises and hooks over.
    const dx = [Math.cos(a0), 0, Math.sin(a0)], c = curve([[0, 0, 0], [0, H * 0.35, 0], mad([0, H * 0.66, 0], dx, H * 0.05), mad([0, H * 0.9, 0], dx, H * 0.2), mad([0, H * 0.88, 0], dx, H * 0.42), mad([0, H * 0.66, 0], dx, H * 0.55)], ctx.k(40, 16)), fr = faceFrames(c, norm(cross(dx, UP))), k = rng.int(2, 4), tw = rng.range(5, 9)
    for (let j = 0; j < k; j++) {
      const pts = fr.map((f, i) => { const t = i / (fr.length - 1), a = j / k * TAU + t * tw * TAU, r = H * 0.016 * (1 - t * 0.6); return add(f.o, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))) }), l = limbOf(pts, { r0: H * 0.009, r1: H * 0.004, f0: 0, f1: 1, ph: j * 0.1 })
      l.rope = fr; bark(l, 7)
      l.nodes.forEach((q, i) => { if (i % 2 !== j % 2 || i < 5) return; (i % 4 < 2 ? leafs : sites).push({ p: q.p, d: norm(add(mul(fr[i].z, 1), [0, 0.3, 0])), t: q.t, flex: q.flex, ph: q.phase + i * 0.02, l }) })
    }
  } else {
    const G = new Grower(rng.fork('form')), r = H * g.girth
    if (plan === 'tree') {
      const trunk = G.limb([0, 0, 0], [rng.range(-0.1, 0.1), 1, rng.range(-0.1, 0.1)], H * 0.45, { r0: r, r1: r * 0.7, steps: 10, wander: 0.3, flare: 0.8, tip: false }), e = trunk.nodes[trunk.nodes.length - 1], n = rng.int(3, 5)
      for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, b = G.limb(e.p, norm([Math.cos(a), 0.9, Math.sin(a)]), H * rng.range(0.32, 0.45), { r0: e.r * 0.7, r1: e.r * 0.3, steps: 8, wander: 0.4, rise: -0.4, depth: 1, from: e }); for (let k = 0; k < 3; k++) { const q = G.at(b, rng.range(0.4, 0.95)); G.limb(q.p, norm(add(q.dir, add(mul(rng.dir(), 0.7), [0, 0.2, 0]))), H * rng.range(0.14, 0.24), { r0: q.r * 0.7, r1: q.r * 0.25, steps: 6, wander: 0.4, rise: -0.2, depth: 2, from: q }) } }
    } else if (plan === 'bush') {
      for (let i = 0, n = rng.int(3, 5); i < n; i++) { const a = a0 + i / n * TAU, b = G.limb([0, 0, 0], norm([Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5]), H * rng.range(0.45, 0.7), { r0: r * 0.6, r1: r * 0.25, steps: 9, wander: 0.7, rise: 0.1, depth: 1 }); for (let k = 0; k < 2; k++) { const q = G.at(b, rng.range(0.35, 0.8)); G.limb(q.p, norm(add(q.dir, mul(rng.dir(), 0.8))), H * rng.range(0.2, 0.32), { r0: q.r * 0.7, r1: q.r * 0.3, steps: 6, wander: 0.6, depth: 2, from: q }) } }
    } else {
      for (let i = 0, n = rng.int(5, 8); i < n; i++) { const a = a0 + i * GOLDEN, b = G.limb([Math.cos(a) * r, 0, Math.sin(a) * r], norm([Math.cos(a) * 0.25, 1, Math.sin(a) * 0.25]), H * rng.range(0.8, 1.1), { r0: r * 0.4, r1: r * 0.18, steps: 12, wander: 0.15, bend: [[-Math.sin(a), 0, Math.cos(a)], -rng.range(0.7, 1.25)], depth: 1 }); b.spray = true }
    }
    const sk = G.done()
    for (const l of sk.limbs) {
      bark(l, l.depth ? 8 : 14)
      l.nodes.forEach((q, i) => { if (i < 2 || (l.depth === 0 && plan !== 'bush')) return; const dir = norm(sub(q.p, l.nodes[i - 1].p)), side = norm(cross(dir, rng.dir())); if (l.spray) { if (i === l.nodes.length - 1) for (let k = 0; k < 6; k++) sites.push({ p: q.p, d: norm(add(dir, mul(rng.dir(), 0.7))), t: q.t, flex: q.flex, ph: q.phase + k * 0.1, up: true, spray: q, l }); else if (i % 3 === 0) leafs.push({ p: q.p, d: norm(add(side, [0, 0.4, 0])), t: q.t, flex: q.flex, ph: q.phase, l }); return } (i % 2 ? leafs : sites).push({ p: q.p, d: norm(add(side, [0, 0.35, 0])), t: q.t, flex: q.flex, ph: q.phase + i * 0.03, l }) })
    }
  }
  const wantLeaves = ctx.count(Math.round(70 * g.leafy)), wantPods = ctx.count(Math.round(g.pods)), step = Math.max(1, sites.length / wantPods)
  // Pods come first and hang clear of other clusters and other limbs (a crowded site gives way to the next one along); the leaves then
  // keep clear of the pods, growing smaller before giving up. Pods of one cluster or one spray cross freely: one pivot, one rhythm.
  // Where a leaf lies, judged along the same arcs leaf() draws: its rachis, or its petiole and three leaflets.
  const leafBalls = (p, d, L) => {
    const side = norm(cross(d, UP)), up = norm(cross(side, d))
    if (o.leaf !== 'three') return arcPts(p, d, L, 4, { axis: side, turn: -0.6 }).slice(1).map(q => [q, L * 0.24])
    const pe = arcPts(p, d, L * 0.45, 5, { axis: side, turn: -0.4 }), e = pe[5], dir = norm(sub(pe[5], pe[4]))
    return [[pe[2], L * 0.08], ...[-1.05, 0, 1.05].map(a => [mad(e, rotate(dir, up, a), L * (a ? 0.26 : 0.32)), L * (a ? 0.22 : 0.26)])]
  }
  const space = room(), held = room(), pods = []
  for (const l of limbs) space.take(l.nodes.map(q => [q.p, q.r * 1.3 + H * 0.004]), l.rope ?? l) // a twined rope's strands are one
  for (let f = rng.range(0, step); f < sites.length; f += step) {
    for (let j = 0; j < 3 && Math.floor(f) + j < sites.length; j++) {
      const s = sites[Math.floor(f) + j], n = s.up ? 1 : rng.int(1, o.cluster), cl = []
      for (let k = 0; k < n; k++) {
        const hang = s.up ? s.d : norm(add(DOWN, add(mul(rng.dir(), 0.35), mul(s.d, 0.25)))), stalk = H * 0.025, p0 = mad(s.p, s.up ? s.d : norm(add(s.d, DOWN)), stalk), L = PL * rng.range(0.75, 1.2) * (s.up ? 0.9 : 1)
        if (!s.up && p0[1] < L * 0.5) continue
        cl.push({ s, p0, hang, L, w: PW * rng.range(0.85, 1.15), open: rng.chance(g.sprung), ph: s.spray ? s.spray.phase : s.ph + (n > 1 ? 0 : k * 0.17), tone: rng.range(-0.2, 0.2), axis: s.up ? UP : n > 1 ? DOWN : hang })
      }
      // Each pod judged as balls down the line it hangs on, wide enough for a coil or a sprung pair.
      const balls = cl.flatMap(c => [0.25, 0.55, 0.85].map(t => [mad(c.p0, c.hang, c.L * t), Math.max(c.w * 1.3, c.L * 0.22)]))
      if (!cl.length || space.hits(balls, s.l.rope ?? s.l, s.spray)) continue
      space.take(balls, s.spray ?? {}); held.take(balls); pods.push(...cl); break
    }
  }
  leafs.forEach((s, i) => {
    if (i % Math.max(1, Math.round(leafs.length / wantLeaves))) return
    const L0 = H * g.leafSize * rng.range(0.8, 1.2), L = [1, 0.8, 0.62].map(k => L0 * k).find(L => !held.hits(leafBalls(s.p, s.d, L)))
    if (L) leaf(ctx, m, s.p, s.d, L, o, s.ph, s.flex)
  })
  for (const { s, p0, hang, L, w, open, ph, tone, axis } of pods) {
    m.at().bind(s.flex, s.ph); stemTube(m, [s.p, p0], { sides: ctx.sides(5), radius: t => PW * 0.18 * (1 - t * 0.3), paint: () => m.flex(0).skin(0.3, 0.5).ink(pal.stemAt(0.75)).glow() })
    pod(ctx, m, p0, hang, L, w, o, { open, ph, tone, axis })
  }
  m.at()
}
