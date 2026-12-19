// Driftcorals: grown by the water. Nutrient grains sink and drift; where one comes within reach of the colony, the nearest
// polyp grows a step towards it. Drift, stickiness, reach and shading decide between antlers, brackets, columns and mounds.
import { add, clamp, cross, dist, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { PointGrid } from '../core/implicit.js'
import { turned } from '../core/shapes.js'
import { cells, fbm } from '../core/noise.js'
import { blend } from '../core/color.js'
import { FORMS } from '../core/skeleton.js'
import { STEMS } from './stems.js'
import { COVERS } from './covers.js'
import { ORGANS } from './organs.js'
import { budTips, coreRoot, fieldAt, melt, onSkin, onSurface, sealed, segField, skeletonSegs, skinArea, treeSkeleton } from './reef-kit.js'

const CURRENT = 0.4 // the library's current runs this way (radians round y)

/**
 * The growth simulation. seeds: starting nodes. flow: direction grains travel. jitter: how much they wander.
 * stick: chance a grain is taken when it passes within reach. light: how far new growth bends to the sky.
 * spawn(rng, top, extent) -> [x, y, z] where a grain is let go. bound(p) keeps grains, room(p) allows growth.
 */
function simulate(rng, { seeds, chain = false, flow, jitter, stick, reach, step, light, flat = 0, spawn, grains, maxNodes, bound, room }) {
  const nodes = seeds.map((p, i) => ({ p, up: chain && i ? i - 1 : -1 })), S = reach, grid = new Map(), key = (x, y, z) => (Math.floor(x / S) * 73856093 ^ Math.floor(y / S) * 19349663 ^ Math.floor(z / S) * 83492791) | 0
  const put = (p, up) => { const i = nodes.length; nodes.push({ p, up }); const k = key(...p), l = grid.get(k); l ? l.push(i) : grid.set(k, [i]); return i }
  nodes.forEach((q, i) => { const k = key(...q.p), l = grid.get(k); l ? l.push(i) : grid.set(k, [i]) })
  const nearest = (p, r) => {
    let best = -1, bd = r; const i0 = Math.floor((p[0] - r) / S), i1 = Math.floor((p[0] + r) / S), j0 = Math.floor((p[1] - r) / S), j1 = Math.floor((p[1] + r) / S), k0 = Math.floor((p[2] - r) / S), k1 = Math.floor((p[2] + r) / S)
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
      const l = grid.get((i * 73856093 ^ j * 19349663 ^ k * 83492791) | 0); if (!l) continue
      for (const n of l) { const q = nodes[n].p, d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (d < bd) { bd = d; best = n } }
    }
    return [best, bd]
  }
  // Grains are let go just beyond the colony as it stands, so almost every one has a chance to land.
  let top = seeds.reduce((a, p) => Math.max(a, p[1]), 0), ext = seeds.reduce((a, p) => Math.max(a, Math.hypot(p[0], p[2])), 0)
  for (let n = 0; n < grains && nodes.length < maxNodes; n++) {
    let p = spawn(rng, top + reach * 3, ext + reach * 2.5)
    for (let s = 0; s < 220; s++) {
      const w = rng.dir(); p = [p[0] + (flow[0] + w[0] * jitter) * step, p[1] + (flow[1] + w[1] * jitter) * step, p[2] + (flow[2] + w[2] * jitter) * step]
      if (p[1] < 0 || !bound(p)) break
      const [i, d] = nearest(p, reach); if (i < 0) continue
      if (rng.next() > stick) continue
      const q = nodes[i].p, v = add(mul(sub(p, q), 1 / (d || 1)), [0, light, 0]), dir = norm([v[0], v[1] * (1 - flat), v[2]]), np = mad(q, dir, step)
      if (np[1] > 0 && room(np) && nearest(np, step * 0.72)[0] < 0) { put(np, i); top = Math.max(top, np[1]); ext = Math.max(ext, Math.hypot(np[0], np[2])); break }
      // No room to grow there: the grain slips past and may feed someone further down.
    }
  }
  return nodes
}

/**
 * The shapes the water makes. Grains that stick at first touch are caught by whatever stands out, so the colony branches;
 * grains that seldom stick soak into it and fill it, so it grows massive. Each preset is tuned by the genes drift, stick, grasp and shade.
 */
const PRESETS = {
  antler: { flow: [0.5, -1, 0], jitter: 0.35, stick: 1, reach: 1.1, light: 0.5, seeds: 'point', spawn: 'plane', wide: 0.8, nodes: 300, r: 0.26, blend: 0.45, steps: 10 },
  bracket: { flow: [1, -0.15, 0], jitter: 0.25, stick: 0.9, reach: 1.2, light: 0, flat: 0.92, seeds: 'post', spawn: 'upstream', wide: 1, nodes: 460, r: 0.3, blend: 1, steps: 14 },
  column: { flow: [0.06, -1, 0], jitter: 0.08, stick: 1, reach: 1.05, light: 0.8, seeds: 'scatter', spawn: 'plane', wide: 0.75, nodes: 480, r: 0.42, blend: 0.7, steps: 12 },
  mound: { flow: [0.1, -0.5, 0], jitter: 1, stick: 0.2, reach: 1.3, light: 0.1, seeds: 'disc', spawn: 'dome', wide: 1.05, nodes: 520, r: 0.55, blend: 1.2, steps: 8 },
}
function driftForm(rng, g, kind) {
  const P = PRESETS[kind], H = g.height, step = H / P.steps, a = CURRENT + Math.PI + rng.range(-0.4, 0.4) // grains come from upstream
  const side = (g.drift ?? 0.5) * 2, f = norm([P.flow[0] * side * Math.cos(a), P.flow[1], P.flow[0] * side * Math.sin(a)])
  const flow = norm([-f[0], f[1], -f[2]]), R = H * P.wide * mix(0.7, 1.2, g.spread), up = [Math.cos(a), 0, Math.sin(a)]
  const seeds = P.seeds === 'point' ? [[0, 0, 0]] : P.seeds === 'disc' ? Array.from({ length: 7 }, (_, i) => i ? [Math.cos(i) * step * 1.2, 0, Math.sin(i) * step * 1.2] : [0, 0, 0])
    : P.seeds === 'post' ? Array.from({ length: Math.ceil(H * 0.8 / step) }, (_, i) => [Math.sin(i * 0.9) * step * 0.25, i * step, Math.cos(i * 1.3) * step * 0.25])
    : Array.from({ length: rng.int(3, 7) }, () => { const r = Math.sqrt(rng.next()) * R * 0.45, t = rng.range(0, TAU); return [Math.cos(t) * r, 0, Math.sin(t) * r] })
  const spawn = P.spawn === 'plane' ? (q, top, ext) => { const r = Math.sqrt(q.next()) * Math.min(R, ext), t = q.range(0, TAU); return [Math.cos(t) * r - flow[0] / -flow[1] * top, top, Math.sin(t) * r - flow[2] / -flow[1] * top] }
    : P.spawn === 'upstream' ? (q, top, ext) => { const w = Math.min(R, ext), t = q.range(-1, 1), h = q.range(0, 1) * Math.min(H, top + step * 3); return add(mul(up, w), [-up[2] * t * w, h, up[0] * t * w]) }
    : (q, top, ext) => { const d = q.dir(); d[1] = Math.abs(d[1]) * 0.8 + 0.2; return mul(norm(d), Math.min(R, Math.max(top, ext) + step * 2)) }
  const lob = rng.int(2, 5), ph = rng.range(0, TAU) // an uneven outline, so no two colonies fill the same box
  // Brackets lay their shelves at a few levels up the post, in thin sheets.
  const tiers = Array.from({ length: rng.int(3, 5) }, (_, i, ) => H * (0.25 + 0.6 * (i + rng.range(0.1, 0.9)) / 4)), arc = Math.cos(rng.range(0.9, 1.4)), shelf = p => { if (kind !== 'bracket') return true; const r = Math.hypot(p[0], p[2]); if (r < step * 0.8) return true; return (p[0] * up[0] + p[2] * up[2]) / r > arc && tiers.some(y => Math.abs(p[1] - y + r * 0.15) < step * 0.55) }
  const nodes = simulate(rng, {
    seeds, chain: P.seeds === 'post', flow: P.spawn === 'dome' ? [0, -0.4, 0] : flow, jitter: P.jitter * mix(0.7, 1.4, g.wander), stick: clamp(P.stick * mix(0.6, 1.2, g.stick ?? 0.5)), reach: step * P.reach * mix(0.85, 1.25, g.grasp ?? 0.5), step,
    light: P.light * mix(0.4, 1.6, g.shade ?? 0.5), flat: P.flat ?? 0, grains: 14000, maxNodes: P.nodes, spawn,
    bound: p => p[1] < H * 1.3 + step * 8 && Math.hypot(p[0], p[2]) < R * 1.4 + step * 6, room: p => { const r = Math.hypot(p[0], p[2]), a = Math.atan2(p[2], p[0]), w = 1 + 0.18 * Math.sin(a * lob + ph) + 0.1 * Math.sin(a * 2 * lob + ph * 2), y = p[1] / (H * (0.82 + 0.18 * Math.sin(a * 3 + ph))); return y < 1 && shelf(p) && (kind === 'mound' ? (r / (R * w)) ** 2 + y * y < 1 : r < R * w * (kind === 'antler' ? 0.3 + 0.7 * Math.sqrt(y) : 1)) },
  })
  const sk = treeSkeleton(rng, nodes, { rTip: step * P.r * mix(0.8, 1.2, g.bulk ?? 0.5), exp: 3, rMax: step * P.r * 2.4, stiff: 0.08, flare: 0.3 }); sk.blend = P.blend
  return budTips(sk)
}
FORMS.driftAntler = (rng, g) => driftForm(rng, g, 'antler')
FORMS.driftBracket = (rng, g) => driftForm(rng, g, 'bracket')
FORMS.driftColumn = (rng, g) => driftForm(rng, g, 'column')
FORMS.driftMound = (rng, g) => driftForm(rng, g, 'mound')

/**
 * Pitted flesh: the melted colony, every polyp sitting in its own small crater. Craters glow faintly at night.
 * The pits are a cell pattern laid on the skin, at a scale the grid can carry.
 */
STEMS.pitted = (ctx, m, sk) => {
  const { pal, rng } = ctx, H = ctx.height, segs = skeletonSegs(sk, ['tip']), o = rng.range(0, 99)
  let rmin = 1e9; for (const s of segs) rmin = Math.min(rmin, s.rb)
  const cell = Math.max(rmin / (ctx.detail > 0.75 ? 1.6 : ctx.detail > 0.4 ? 1.1 : 0.75), Math.sqrt(skinArea(sk) * 1.1 / (50000 * ctx.detail ** 1.3)), H / 320)
  for (const q of segs) { q.ra = Math.max(q.ra, cell * 1.25); q.rb = Math.max(q.rb, cell * 1.25) } // no twig thinner than the grid carries
  // Shallow pits on twigs barely wider than the grid.
  const pit = cell * 2.7, depth = cell * 0.5 * clamp(rmin / (cell * 1.6), 0.25, 1), pits = (x, y, z) => cells(x / pit + o, y / pit, z / pit)[0]
  const field = segField(segs, { blend: sk.blend ?? 1.1, shape: (d, x, y, z) => { if (d > depth * 3 || d < -depth * 3) return d; const f = pits(x, y, z); return d + depth * (smooth(0.42, 0.12, f) - 0.45 * smooth(0.3, 0.45, f) * smooth(0.62, 0.45, f)) } })
  // Polyps and knobs find the skin with this: the same body without its pits, which are shallower than any foot sinks.
  sk.surface = Object.assign(segField(segs.map(s => ({ ...s })), { blend: sk.blend ?? 1.1 }), { cell, minR: cell * 1.25 })
  melt(m.at(), {
    min: field.min, max: field.max, cell, near: field.near, write(x, y, z, nx, ny, nz) {
      const w = field.where(x, y, z), [t, flex, phase, tip] = w.at, p = [x, y, z], f = pits(x, y, z), cup = smooth(0.38, 0.1, f), lip = smooth(0.28, 0.42, f) * smooth(0.62, 0.45, f), young = Math.exp(-tip / (H * 0.15))
      let c = pal.stemAt(clamp(t * 0.8 + 0.12 + young * 0.15)); c = blend(c, pal.rim, lip * 0.3 + young * 0.25).map(v => v * (1 - cup * 0.3))
      coreRoot(m, p, [nx, ny, nz], w.r).skin(0.4, 0.4).bind(flex, phase).flex(0).ink(ctx.mark(c, p, t), ctx.ground(p) * (1 - cup * 0.4)).glow(pal.glow, cup * 0.18 * ctx.lit)
    },
  })
}

/** Long-stalked flower polyps out of the craters, each a stalk and a round of arms; the colony leans them into the current. */
COVERS.flowerPolyps = (ctx, m, sk) => {
  const { pal, rng } = ctx, H = ctx.height, rmin = Math.min(H * 0.05, (sk.buds ?? sk.tips).reduce((a, t) => Math.min(a, t.r), Infinity))
  const o = ctx.once('flowers', q => ({ long: q.range(1.2, 3.2), arms: q.pick([10, 12]), open: q.range(0.5, 1), hue: q.next() }))
  const size = Math.max(rmin * 0.55, H * 0.011) * (ctx.g.coverLength ?? 1), n = ctx.count(Math.min(520, skinArea(sk) / (size * size * 10) * (ctx.g.coverDensity ?? 1))), sides = ctx.detail > 0.4 ? o.arms : 4
  const prof = [[0.32, 0], [0.24, o.long * 0.5], [0.3, o.long * 0.9], [0.5, o.long + 0.25], [0.7 + o.open * 0.6, o.long + 0.75 + o.open * 0.25], [0.8 + o.open * 0.75, o.long + 1.1 + o.open * 0.3], [0.62 + o.open * 0.6, o.long + 1.15 + o.open * 0.3], [0.3, o.long + 0.6], [0, o.long + 0.5]]
  // Each polyp keeps clear of the ones before it, of the knobs to come on the growing ends and of other branches: touching at
  // rest, two would slide apart as soon as either swayed. More spots are tried than kept, since a fused colony hides much of its
  // skeleton, and up to n of those that fit are kept, in shuffled order so the colony is covered evenly.
  const taken = ctx.once('drift-taken', () => new PointGrid(size * 4)), M = H * 0.008, fits = pts => pts.every(([p, r]) => taken.near(p[0], p[1], p[2], r + size * 2.4 + M).every(e => dist(e.p, p) > r + Math.abs(e.data) + M))
  if (sk.surface) for (const t of sk.buds ?? sk.tips) { const r = Math.max(t.r, sk.surface.minR ?? 0); taken.add(mad(t.p, t.dir, r), -r * 1.6) } // kept for the knobs (negative: only polyps give way to it)
  const spots = []
  onSkin(ctx, sk, n * 2, s => {
    const hit = sk.surface ? onSurface(sk.surface, s.p, s.r) : { p: s.p, n: s.n }; if (!hit) return
    if (sk.surface && sealed(sk.surface, hit.p, hit.n, s.r)) return // a sealed pocket or crevice
    const q = size * rng.range(0.7, 1.3), ph = rng.next(), d = norm(add(hit.n, add(mul(ctx.drift, 0.35), [0, 0.25, 0]))), sway = mul(ctx.drift, q * o.long * 0.5)
    if (hit.p[1] + d[1] * q * (o.long + 1.5) < q * 0.5) return // nothing grows into the sand
    // The crown is a flat ring of arms: test its rim, not a ball round it, or every short polyp would bump its own skin.
    const base = mad(hit.p, hit.n, -q * 0.4), crown = add(mad(base, d, q * (o.long + 1.1 + o.open * 0.3)), sway), cr = q * (0.8 + o.open * 0.75), u = perp(d), v = cross(d, u) // the ring of arm tips
    const me = [[mad(crown, d, -q * 0.4), q * 0.5], ...[0, 1, 2, 3, 4, 5, 6, 7].map(k => [add(crown, add(mul(u, Math.cos(k * 0.785) * cr), mul(v, Math.sin(k * 0.785) * cr))), q * 0.3])]
    const stalk = [0.35, 0.7].map(k => [add(mad(base, d, q * o.long * k), mul(sway, smooth(0, 0.5, k * o.long / (o.long + 1.15)))), q * 0.3]) // another crown must not rest on it
    if (sk.surface && me.some(([p, r]) => fieldAt(sk.surface, p, r + M + sk.surface.cell) < r + M + (sk.surface.cell ?? 0) * 0.25)) return // the meshed skin strays a little from the field's
    spots.push({ q, ph, d, sway, base, me: [...me, ...stalk], flex: s.at('flex'), phase: s.at('phase'), k: rng.next() })
  }, { from: 0.15, inset: 0.88, weight: (a, b) => 0.15 + Math.exp(-((a.tip ?? 0) + (b.tip ?? 0)) / (H * 0.3)) })
  m.at().skin(0.75, 0.45)
  let placed = 0
  for (const { q, ph, d, sway, base, me, flex, phase } of spots.sort((a, b) => a.k - b.k)) {
    if (placed >= n || !fits(me)) continue
    for (const [p, r] of me) taken.add(p, r)
    placed++; m.bind(flex, phase)
    turned(m, base, d, q, prof, {
      sides, bend: v => mul(sway, smooth(0, 0.5, v)), // the stalk bends; the crown rides on it rigidly so its flat rings do not shear
      section: (t, v) => v > 0.5 && sides > 4 ? 0.55 + 0.45 * Math.abs(Math.cos(t * sides / 4)) ** 0.6 : 1,
      paint: v => m.flex(q * o.long * 0.9, v, ph).ink(v < 0.45 ? blend(pal.stemAt(0.85), pal.disc, v) : blend(pal.discAt(0.5 + o.hue * 0.5), pal.tip, (v - 0.45) * 1.6), 0.55 + 0.45 * v).glow(pal.glow2, v > 0.85 ? 0.5 * ctx.lit : 0),
    })
  }
}

/** A growing end: a rounded knob crowded with closed buds, glowing at the crown. Each bud stands on the real skin and pulses
 *  about its own foot; buds that would touch a polyp or another knob are left off. */
ORGANS.driftKnob = (ctx, m, f, R, tip) => {
  const { pal, rng } = ctx, r = tip ? Math.min(R, tip.r) : R * 0.25, n = Math.max(4, ctx.count(9)), M = ctx.height * 0.008, taken = ctx.once('drift-taken', () => new PointGrid(r * 3))
  if (f.o[1] + f.y[1] * r * 2 < r) return
  m.skin(0.6, 0.5).flex(0); const mine = [] // buds of one knob crowd each other; they give way only to others
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, b = 0.25 + 0.7 * Math.sqrt((i + 0.5) / n), d = norm(add(mul(f.y, Math.cos(b)), add(mul(f.x, Math.sin(b) * Math.cos(a)), mul(f.z, Math.sin(b) * Math.sin(a))))), s = r * 0.28 * rng.range(0.8, 1.2)
    let p = mad(f.o, d, r * 0.85)
    if (tip?.surface) { const hit = onSurface(tip.surface, p, r); if (!hit || sealed(tip.surface, hit.p, hit.n, r)) continue; p = mad(hit.p, hit.n, -s * 0.5 - (tip.surface.cell ?? 0) * 0.2) } // relaxed, the meshed skin lies a little inside the field's
    const me = [[mad(p, d, s * 0.8), s], [mad(p, d, s * 1.6), s * 0.4]]
    if (tip?.surface && fieldAt(tip.surface, me[1][0], r * 0.5) < -s * 0.3) continue // buried: nothing of it would show
    if (me.some(([q, w]) => taken.near(q[0], q[1], q[2], w + r * 2 + M).some(e => e.data > 0 && dist(e.p, q) < w + e.data + M))) continue
    mine.push(...me)
    turned(m, p, d, s, [[0.8, 0], [1, 0.6], [0.8, 1.3], [0, 1.6]], { sides: 6, paint: v => m.ink(blend(pal.rim, pal.tip, v), 0.6 + 0.4 * v).glow(pal.glow2, v * 0.6 * ctx.lit) })
  }
  for (const [q, w] of mine) taken.add(q, w)
}
