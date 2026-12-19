// Tallycorals. Take any number: halve it if even, else treble it and add one. Every path found so far ends at 1.
// Drawn backwards from 1, turning one way on a halving and the other on a trebling, those paths share roots and fray like weed.
import { defineFamily } from './registry.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { limbTube, STEMS } from '../parts/stems.js'
import { ORGANS } from '../parts/organs.js'
import { turned } from '../core/shapes.js'
import { add, cross, mad, mix, mul, norm, perp, rotate, smooth, TAU } from '../core/math.js'

FORMS.tally = (rng, g) => {
  const G = new Grower(rng), n = Math.round(10 + g.arms * 6), even = mix(0.09, 0.3, g.spread) * rng.range(0.8, 1.2), odd = even * (rng.chance(0.5) ? rng.range(0.9, 1.45) : rng.range(2, 2.9)), roll = rng.range(0.15, 0.9) * rng.sign(), sky = rng.range(0.03, 0.13), root = { kids: new Map(), w: 0, d: 0 }
  for (let i = 0; i < n; i++) {
    let k = Math.floor(rng.range(3, 900)), path = []; while (k !== 1 && path.length < 70) { path.push(k & 1); k = k & 1 ? k * 3 + 1 : k / 2 }
    path.reverse(); let at = root, key = ''; path = path.slice(0, 60)
    for (let j = 0; j < path.length; j += 1) { key += path[j]; let q = at.kids.get(key); if (!q) at.kids.set(key, q = { kids: new Map(), w: 0, d: at.d + 1, odd: path[j] }); q.w++; at = q }
  }
  const H = g.height, step = H * 0.032, r0 = H * g.girth, lean = rng.range(-0.25, 0.25), total = n
  const walk = (node, p, dir, side, from, len) => { // follow one path until it forks, then hand over to each fork
    const nodes = [{ p, r: from.r, len, phase: from.phase }]; let cur = node, d = dir, s = side
    for (;;) {
      const a = cur.odd ? odd : -even; d = norm(rotate(d, s, a * 1.25)); d = norm(add(d, [0, sky, 0])); if (p[1] < H * 0.16 && d[1] < 0.25) d = norm([d[0], 0.25, d[2]]); s = norm(rotate(s, d, roll * (cur.odd ? 0.5 : 0.12)))
      p = mad(p, d, step); len += step; nodes.push({ p, r: Math.max(H * 0.0065, r0 * Math.sqrt(cur.w / total)), len, phase: from.phase + (len / H) * 0.12 })
      if (cur.kids.size !== 1) break; cur = cur.kids.values().next().value
    }
    if (nodes.length < 3) nodes.splice(1, 0, { ...nodes[0], p: mul(add(nodes[0].p, nodes[1].p), 0.5), len: (nodes[0].len + nodes[1].len) / 2 })
    const e = nodes[nodes.length - 1], limb = { nodes, depth: node.d < 6 ? 0 : cur.w > 3 ? 1 : 2, dir: d }; G.limbs.push(limb)
    if (!cur.kids.size) { G.tips.push({ limb, node: e, p: e.p, dir: d, r: e.r, depth: 2 }); return }
    let i = 0; for (const k of cur.kids.values()) walk(k, p, d, norm(rotate(s, d, (i++) * 1.3 * rng.range(0.4, 1))), e, len)
  }
  for (const k of root.kids.values()) walk(k, [0, 0, 0], norm([lean, 1, 0]), [0, 0, 1], { r: r0, phase: rng.next() }, 0)
  return G.done()
}
// Soft flattened whips ringed with pale joints, lit along the growing half.
STEMS.whip = (ctx, m, sk) => { const n = ctx.rng.range(30, 70); m.skin(0.55, 0.6); for (const l of sk.limbs) limbTube(ctx, m, l, { sides: 9, flat: 0.6, dense: 2, swell: (t, T) => 1 + 0.14 * Math.sin(T * n * 6.283), color: (t, T) => { const c = ctx.pal.leafAt(T * 1.05), r = ctx.pal.rim, k = smooth(0.5, 1, Math.sin(T * n * 6.283)) * 0.6; return c.map((x, i) => mix(x, r[i], k)) }, glow: (t, T) => [ctx.pal.glow, smooth(0.55, 1, T) * smooth(0.5, 1, Math.sin(T * n * 6.283)) * 0.7 * ctx.lit] }) }
// The stock bead cluster sits its beads on a dome round the tip with nothing in the middle; here they stud a lit boss on the tip.
ORGANS.beadknot = (ctx, m, f, R, tip) => { ORGANS.beads(ctx, m, f, R, tip); m.at(f, R).flex(0); turned(m, [0, -0.5, 0], [0, 1, 0], 0.5, [[0, 0], [0.85, 0.3], [1, 1], [0.7, 1.7], [0, 2]], { sides: ctx.sides(6), paint: v => m.skin(0.6, 0.7).ink(ctx.pal.nubAt(0.2 + v * 0.3)).glow(ctx.pal.glow, 0.3 * ctx.lit) }); m.at() }
defineFamily({
  id: 'tallycoral', poster: 15, name: 'Tallycorals', habitat: 'reef', echo: 'whip corals and sea whips', water: true,
  about: 'Every branch is the history of one number: halve it, or treble it and add one, until it reaches 1. Shared histories share a stem.',
  height: [0.6, 4], form: { tally: 1 }, stem: { smooth: 2, whip: 3 }, cover: { bare: 3, cilia: 1, beads: 2 }, tip: { beadknot: 3, crown: 2 }, growth: { none: 1 }, roots: { none: 1, web: 1 },
  genes: { girth: [0.03, 0.06], arms: [3, 12], spread: [0.1, 1], tipSize: [0.5, 1.1], tendrils: [0, 5], tendrilLength: [0.5, 1.4], coverDensity: [0.4, 1.1], coverLength: [0.3, 0.8] },
  headSize: 0.13, headGap: 0.8, crown: { ribs: 14, inner: 0, rimSize: 0.07, centre: 'dome' }, nouns: ['whip', 'coral', 'reckoning', 'ledger', 'weed'],
})
