// Jawtrees: a tree whose every branch ends in a pod split into toothed valves, lit inside, a lure hung beneath on a beaded thread.
// The whole crown leans in at a hand or a footstep (negative shyness, whole), so it seems to turn towards whatever moves.
import { add, clamp, cross, dirToLocal, dist, frame, mad, mix, mul, norm, rotate, smooth, TAU } from '../core/math.js'
import { PROFILES, surface, turned } from '../core/shapes.js'
import { stock } from '../grow.js'
import { limbTube } from './stems.js'
import { dangle, FANG, glands } from './carnivore.js'

const TUSK = [[0, -0.6], ...FANG.slice(1).map(([r, h]) => [r * 1.7, h])]

const UP = [0, 1, 0]

/** A pod of k valves on frame f (its axis along +y), scale R, opened by gape, with a lure hung `drop` local units below it. */
export function jawPod(ctx, m, f, R, o, gape, drop, ph) {
  const { pal, rng } = ctx, lit = ctx.lit, k = o.valves, L = o.long, sec = TAU / k * 0.94, seed = rng.range(0, 99)
  const r = v => o.wide * Math.sin(Math.PI * clamp(v) ** 0.85) ** 0.65 * (1 + 0.08 * Math.sin(TAU * v)), th = v => o.th * (0.35 + 0.65 * Math.sin(Math.PI * v))
  m.at(f, R).flex(0)
  for (let i = 0; i < k; i++) {
    const phi = i / k * TAU + o.turn, hinge = [-Math.sin(phi), 0, Math.cos(phi)], open = p => rotate(p, hinge, -gape)
    const P = (v, q, face) => { const a = phi + (q - 0.5) * sec, rr = r(v) * (face > 0 ? 1 - th(v) : 1); return open([Math.cos(a) * rr, v * L, Math.sin(a) * rr]) }
    // One closed shell: across the outside, back across the inside; both meet at the valve's two edges and its two ends.
    const n = ctx.k(12, 5)
    surface(m, 2 * n, ctx.k(22, 9), (u, v) => { const j = Math.round(u * 2 * n) % (2 * n), out = j < n, q = out ? j / n : 1 - (j - n) / n; return P(v, (1 - Math.cos(Math.PI * q)) / 2, out ? -1 : 1) }, {
      loop: true, paint: (u, v, p) => {
        const j = Math.round(u * 2 * n) % (2 * n), out = j < n, q = out ? j / n : 1 - (j - n) / n, edge = smooth(0.35, 0.5, Math.abs(q - 0.5)), rib = Math.abs(Math.sin(v * o.ribs * Math.PI)) ** 6
        if (out) m.skin(0.35, 0.55).ink(ctx.mark(pal.backAt(clamp(0.1 + v * 0.5)).map((c, i2) => mix(c * (0.7 + 0.3 * rib), pal.rim[i2], edge * 0.6)), m.world(p), 0.9), 0.5 + 0.5 * v).glow(pal.glow2, edge * 0.3 * lit)
        else { const dot = glands(p, 3, seed); m.skin(0.75, 0.9).ink(pal.throat.map((c, i2) => mix(mix(pal.discAt(0.75)[i2], c, 0.6 + 0.4 * (1 - v)), pal.tip[i2], dot * 0.5)), 0.4 + 0.4 * v).glow(dot > 0.4 ? pal.glow2 : pal.glow, clamp(0.35 + dot * 0.5 + (1 - v) * 0.3) * lit) }
      },
    })
    // Fangs down both edges, raked in towards the axis, so a shut pod is a cage of teeth.
    for (const side of [0, 1]) for (let t = 0, q = Math.max(3, Math.round(o.teeth * clamp(0.4 + ctx.detail, 0, 1))); t < q; t++) {
      const v = mix(0.14, 0.94, (t + side * 0.5) / q), a = phi + (side - 0.5) * sec * 0.96, rad = [Math.cos(a), 0, Math.sin(a)], base = open(mul([Math.cos(a), 0, Math.sin(a)], r(v) * (1 - th(v) * 0.5)).map((x, c) => c === 1 ? v * L : x)), d = norm(open(norm(add(mul(rad, -1), [0, 0.35, 0])))), l = o.tooth * (0.55 + 0.45 * Math.sin(Math.PI * v))
      turned(m, base, d, l / 4.6, TUSK, { sides: ctx.sides(6), bend: s => mul(open(UP), l * 0.25 * s * s), paint: s => m.flex(0).skin(0.5, 0.9, 0.15).ink(pal.nubAt(0.2 + 0.8 * s), 0.55 + 0.45 * s).glow(pal.glow2, (s ** 3 * 0.8 + 0.04) * lit) })
    }
  }
  // A lit tongue at the bottom of the mouth.
  turned(m, [0, -0.1, 0], UP, o.wide * 0.32, PROFILES.drop, { sides: ctx.sides(9), paint: s => m.flex(0).skin(0.8, 1, 0.2).ink(pal.tip).glow(pal.glow2, (0.6 + 0.4 * s) * lit) })
  // The lure: a beaded thread hanging under the pod, its bait lit.
  if (drop > 0.4) { const down = dirToLocal(f, [0, -1, 0]), from = mad(add(mul(down, o.wide * 0.25), [0, L * 0.12, 0]), down, 0); m.held = true; dangle(ctx, m, from, down, drop, o.wide * 0.07, { phase: ph, beads: o.beads, kind: o.bait }) }
  m.at()
}

export function jawtree(ctx, m) {
  const { rng, g, pal, height: H } = ctx, sk = stock.skeleton(ctx), seed = rng.range(0, 99)
  const o = ctx.once('pod', r => ({ valves: r.weighted({ 2: 5, 3: 2 }) | 0, long: r.range(1.5, 2.3), wide: r.range(0.42, 0.62), th: r.range(0.1, 0.18), teeth: r.int(5, 9), tooth: r.range(0.32, 0.5), turn: r.range(0, TAU), ribs: r.int(4, 9), gape: r.range(0.6, 1.05), beads: r.int(3, 8), bait: r.pick(['drop', 'ball']), bark: r.int(5, 11), twist: r.range(-2, 2) }))
  // Bark: twisted ridges, dark in the furrows, with lit sap where they part. A branch starts closed inside its parent.
  m.skin(0.25, 0.4)
  for (const l of sk.limbs) limbTube(ctx, m, l, { sides: l.depth ? 9 : 16, twist: o.twist, swell: t => l.depth && t <= 0 ? 0 : 1, section: a => 1 - 0.12 * Math.abs(Math.cos(a * o.bark / 2)) ** 2, color: (t, T, a) => { const c = pal.stemAt(T), d = Math.abs(Math.cos(a * o.bark / 2 + T * o.twist)) ** 3; return c.map(x => x * (1 - d * 0.55)) }, glow: (t, T, a) => [pal.glow, Math.abs(Math.cos(a * o.bark / 2 + T * o.twist)) ** 40 * 0.5 * smooth(0.3, 1, T)] })
    // A jaw on every branch end, largest branches first; where it is crowded a jaw stays small and shut, a bud.
  const tips = [...sk.tips].sort((a, b) => b.r - a.r || b.p[1] - a.p[1]), n = tips.length, R = H * 0.115 * g.tipSize / Math.max(1, Math.sqrt(n) * 0.32), kept = []
  const nodes = sk.limbs.flatMap(l => l.nodes.map(q => ({ p: q.p, r: q.r, l })))
  const clear = (t, size) => { const d = norm(add(t.dir, [0, -0.25, 0])); return [0.2, 0.5, 0.85, 1].every(s => { const c = mad(t.p, d, s * o.long * size * Math.cos(o.gape)), rho = size * (o.wide * 1.25 + o.tooth + Math.sin(o.gape * 1.25) * o.long * s); return nodes.every(q => q.l === t.limb || dist(q.p, t.p) < size * 0.6 || dist(q.p, c) > rho + q.r) }) }
  for (const t of tips) { let room = Math.min(R, ...kept.map(q => (dist(q.p, t.p) - q.size * o.long * 1.05) / (o.long * 1.05))); while (room > R * 0.1 && !clear(t, room)) room *= 0.8; if (room > R * 0.1) kept.push({ ...t, size: room }) }
  kept.forEach((t, i) => {
    const d = norm(add(t.dir, [0, -0.25, 0])), f = frame(t.p, d, cross(d, UP)), r = t.size * rng.range(0.9, 1), bud = clamp((t.size / R - 0.2) / 0.5), room = (t.p[1] - H * 0.06) / r - o.long * 0.3, hang = mad(t.p, d, r * o.long * 0.12)
    // The lure hangs in a clear column under its pod, or shorter, or not at all.
    let drop = Math.min(room, H * rng.range(0.1, 0.3) / r); while (drop > 0.4 && !nodes.every(q => dist(q.p, t.p) < r * 0.3 || q.p[1] > hang[1] + q.r || q.p[1] < hang[1] - drop * r - r || Math.hypot(q.p[0] - hang[0], q.p[2] - hang[2]) > q.r + r * 0.25 + drop * r * 0.2)) drop *= 0.75
    m.bind(t.flex, t.phase).flex(0).glow(); jawPod(ctx, m, f, r, o, o.gape * rng.range(0.7, 1.25) * mix(0.15, 1, bud), bud > 0.5 ? drop : 0, i / kept.length)
  })
}
