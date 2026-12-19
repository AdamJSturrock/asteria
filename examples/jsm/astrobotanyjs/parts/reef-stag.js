// Staghorns: blunt antlers of lime, crowded with little cups, their growing tips pale and lit.
import { add, clamp, cross, GOLDEN, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { surface, tube, turned } from '../core/shapes.js'
import { implicit, PointGrid } from '../core/implicit.js'
import { fbm, noise } from '../core/noise.js'
import { blend } from '../core/color.js'
import { FORMS } from '../core/skeleton.js'
import { STEMS } from './stems.js'
import { COVERS } from './covers.js'
import { ORGANS } from './organs.js'
import { branchTree, budTips, coreRoot, melt, onSkin, onSurface, sealed, segField, skeletonSegs, skinArea, treeSkeleton } from './reef-kit.js'

const segDist = (p, a, b) => { const d = sub(b, a), u = clamp(((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / ((d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) || 1e-12)); return Math.hypot(...sub(p, mad(a, d, u))) }
const out = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]
const horiz = p => Math.hypot(p[0], p[2])

/** Upright antlers: a few leaders from one foot, forking every hand's width, spreading into a rounded bush. */
FORMS.antlerBush = (rng, g) => {
  const H = g.height, n = clamp(Math.round(g.arms), 2, 8), a0 = rng.range(0, TAU), step = H / 28, wide = mix(0.55, 1.05, g.spread)
  const starts = Array.from({ length: n }, (_, i) => { const a = a0 + i / n * TAU + rng.range(-0.3, 0.3); return { p: [Math.cos(a) * H * 0.03, 0, Math.sin(a) * H * 0.03], d: out(a, mix(0.25, 0.85, g.spread) * rng.range(0.7, 1.2)), first: 0.6, max: H * rng.range(0.75, 1.35) } })
  const nodes = branchTree(rng, {
    starts, step, forkAt: [H * mix(0.2, 0.11, g.tiers / 4), H * mix(0.32, 0.19, g.tiers / 4)], angle: mix(0.5, 0.95, g.spread), rise: 0.35 - g.droop * 0.6, wander: g.wander, kill: H * g.girth * 2.4,
    maxNodes: 700, keep: p => p[1] < H * (0.9 + 0.1 * Math.sin(p[0] * 7 / H + p[2] * 5 / H)) && p[1] > H * 0.02 && horiz(p) < H * wide,
  })
  return budTips(treeSkeleton(rng, nodes, { rTip: H * g.girth * 0.8, exp: 2.8, stiff: 0.14, flare: 0.5, taper: 0.3, taperLen: H * 0.3 }))
}

/** A short trunk that opens into a flat table of fused branches, carpeted with upturned fingers. */
FORMS.tableTop = (rng, g) => {
  const H = g.height, h0 = H * rng.range(0.4, 0.62), R = H * mix(1.2, 1.8, g.spread), step = H / 22, n = rng.int(6, 9), a0 = rng.range(0, TAU), tilt = rng.range(-0.04, 0.14), r = H * g.girth, ns = rng.int(1, 3), bowl = rng.chance(0.5) ? rng.range(0.1, 0.45) : 0
  const level = (d, p, t) => {
    if (t.kind === 'stalk') return steer(d, [0, 1, 0], 0.3)
    if (t.kind === 'finger') return steer(d, [0, 1, 0], 0.35)
    const q = horiz(p) / R, want = tilt + q * (tilt * 0.6 + bowl) - q * q * g.droop * 0.5; return norm([d[0], mix(d[1], want, 0.5), d[2]])
  }
  const nodes = branchTree(rng, {
    starts: Array.from({ length: ns }, (_, i) => ({ p: [Math.cos(a0 + i * 2.1) * H * 0.06 * (ns - 1), 0, Math.sin(a0 + i * 2.1) * H * 0.06 * (ns - 1)], d: out(a0 + i * 2.1, 0.25 * (ns - 1) + g.lean * 0.3), first: 99, tag: { kind: 'stalk' } })), step, forkAt: [H * 0.1, H * 0.2], angle: 0.6, wander: g.wander * 0.5, kill: r * 2.3, maxLen: h0 + R * 1.2, maxNodes: 900, plane: level, three: 0.1,
    axis: () => [0, 1, 0], keep: (p, t) => t.kind === 'stalk' ? p[1] < h0 + step * 0.5 : horiz(p) < R * (0.85 + 0.15 * Math.sin(Math.atan2(p[2], p[0]) * 3 + a0)),
    side: (q, t, add) => {
      if (t.kind === 'stalk') { if (q.p[1] >= h0 - step * 0.5) for (let i = 0; i < n; i++) { if (rng.chance(0.3)) continue; const a = a0 + i / n * TAU + rng.range(-0.2, 0.2); add({ d: norm([Math.cos(a), tilt + 0.3, Math.sin(a)]), tag: { kind: 'arm' } }) } return }
      if (t.kind === 'arm' && horiz(q.p) > H * 0.25 && rng.chance(0.3)) add({ d: norm([rng.range(-0.25, 0.25), 1, rng.range(-0.25, 0.25)]), max: q.len + H * rng.range(0.07, 0.17) * (1.3 - horiz(q.p) / R), tag: { kind: 'finger' } })
    },
  })
  for (const q of nodes) q.rMax = q.kind === 'stalk' ? r * 2.8 : q.kind === 'finger' ? r * 1.2 : r * 2.2
  const sk = treeSkeleton(rng, nodes, { rTip: r, exp: 2.3, stiff: 0.1, flare: 0.9, taper: 0.2, taperLen: H * 0.2 }); sk.blend = 1.25
  return budTips(sk)
}

/** A few leaders bristling all round with short blunt side twigs. */
FORMS.bottlebrush = (rng, g) => {
  const H = g.height, n = clamp(Math.round(g.arms * 0.6), 2, 5), step = H / 30, a0 = rng.range(0, TAU), r = H * g.girth
  const starts = Array.from({ length: n }, (_, i) => ({ p: [0, 0, 0], d: out(a0 + i / n * TAU + rng.range(-0.3, 0.3), mix(0.2, 0.7, g.spread) * rng.range(0.6, 1.2)), max: H * rng.range(0.8, 1.3), tag: { kind: 'leader' } }))
  let k = 0
  const nodes = branchTree(rng, {
    starts, step, forkAt: [H * 0.3, H * 0.6], angle: 0.6, rise: 0.4 - g.droop * 0.5, wander: g.wander * 0.7, kill: r * 2.2, maxNodes: 1400, three: 0, avoid: 0.4,
    keep: (p, t) => t.kind === 'twig' || p[1] < H, ignore: (o, t) => t.kind !== 'twig' && o.kind === 'twig',
    side: (q, t, add) => {
      if (t.kind === 'twig' || q.p[1] < H * 0.18) return
      const a = (k++) * GOLDEN * 1.7, x = perp(q.d), s = add2(add2(mul(x, Math.cos(a)), mul(cross(q.d, x), Math.sin(a))), add2(mul(q.d, rng.range(0.7, 1.2)), [0, 0.3, 0]))
      add({ d: norm(s), max: q.len + H * rng.range(0.09, 0.19) * (1.3 - q.p[1] / H), first: 9, tag: { kind: 'twig' } })
    },
  })
  for (const q of nodes) { q.rMax = q.kind === 'twig' ? r * 0.8 : r * 1.6; if (q.kind === 'twig') q.rTip = r * 0.7 }
  return budTips(treeSkeleton(rng, nodes, { rTip: r, exp: 2.6, stiff: 0.12, flare: 0.5, taper: 0.2, taperLen: H * 0.4 }))
}
const add2 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]

/** A low crust that throws up a crowd of thick stubby fingers. */
FORMS.fingerMound = (rng, g) => {
  const H = g.height, R = H * mix(0.6, 1.2, g.spread), step = H / 16, n = rng.int(4, 7), a0 = rng.range(0, TAU), r = H * g.girth * 1.4
  const starts = Array.from({ length: n }, (_, i) => ({ p: [0, r * 2.4, 0], d: norm([Math.cos(a0 + i / n * TAU), 0.12, Math.sin(a0 + i / n * TAU)]), first: 9, tag: { kind: 'crust' } }))
  const nodes = branchTree(rng, {
    starts, step, forkAt: [H * 0.25, H * 0.45], angle: 0.9, wander: 0.4, kill: r * 1.7, maxLen: R, maxNodes: 900,
    plane: (d, p, t) => t.kind === 'up' ? steer(d, [0, 1, 0], 0.25) : norm([d[0], 0.05 - (p[1] - r * 2.4) * 2 / H, d[2]]), keep: (p, t) => t.kind === 'up' ? p[1] < H * (0.6 + 0.4 * (1 - horiz(p) / R)) : horiz(p) < R,
    side: (q, t, add) => { if (t.kind !== 'up' && rng.chance(0.7)) add({ d: norm([rng.range(-0.3, 0.3), 1, rng.range(-0.3, 0.3)]), max: q.len + H * rng.range(0.3, 0.95) * (1 - horiz(q.p) / R * 0.5), tag: { kind: 'up' } }) },
  })
  for (const q of nodes) { q.rMax = r * (q.kind === 'up' ? 1.5 : 2.2); if (q.kind === 'crust') q.rTip = r * 1.3 }
  const sk = treeSkeleton(rng, nodes, { rTip: r, exp: 2.2, stiff: 0.08, flare: 0.4, taper: 0.25, taperLen: H * 0.25 }); sk.blend = 1
  return budTips(sk)
}

/** Lime laid down as one melted body. The growing ends go pale and glow; older lime darkens towards the foot. */
STEMS.limestone = (ctx, m, sk) => {
  const { pal, rng } = ctx, H = ctx.height, segs = skeletonSegs(sk, ['tip']), o = rng.range(0, 99)
  let rmin = 1e9, rmax = 0; for (const s of segs) { rmin = Math.min(rmin, s.rb); rmax = Math.max(rmax, s.ra) }
  // Fine enough to round the thinnest twig, coarse enough that the body stays near 60k quads at full detail.
  const cell = Math.max(rmin / (ctx.detail > 0.75 ? 1.7 : ctx.detail > 0.4 ? 1.2 : 0.8), Math.sqrt(skinArea(sk) * 1.15 / (45000 * ctx.detail ** 1.3)), H / 300)
  for (const q of segs) { q.ra = Math.max(q.ra, cell * 1.25); q.rb = Math.max(q.rb, cell * 1.25) } // no twig thinner than the grid carries
  const young = H * 0.07, tipC = blend(pal.rim, pal.tip, 0.5), pore = rmin * 0.12, field = segField(segs, { blend: sk.blend ?? 0.75, shape: (d, x, y, z) => Math.abs(d) < pore * 4 ? d + pore * noise(x / rmin * 3 + o, y / rmin * 3, z / rmin * 3) : d }) // pores only in the skin: deeper, noise opens bubbles inside
  // Cups and crowns find the skin with this: the same body without its pores, which are shallower than any foot sinks.
  sk.surface = Object.assign(segField(segs.map(s => ({ ...s })), { blend: sk.blend ?? 0.75 }), { cell, minR: cell * 1.25 })
  melt(m.at(), {
    min: field.min, max: field.max, cell, near: field.near, write(x, y, z, nx, ny, nz) {
      const w = field.where(x, y, z), [t, flex, phase, age] = w.at, p = [x, y, z], k = Math.exp(-age / young), band = 0.5 + 0.5 * Math.sin(age / young * 9 + fbm(x * 9 / H + o, y * 9 / H, z * 9 / H, 2) * 3)
      let c = pal.stemAt(clamp(t * 0.85 + 0.1))
      c = blend(c, tipC, smooth(0.15, 0.9, k) * 0.9).map(v => v * (0.86 + 0.14 * band))
      coreRoot(m, p, [nx, ny, nz], w.r).skin(0.35 + k * 0.35, 0.3 + k * 0.25).bind(flex, phase).flex(0).ink(ctx.mark(c, p, t), ctx.ground(p) * (0.75 + 0.25 * clamp(-w.d / (w.r * 0.2) + 1)))
      m.glow(pal.glow, smooth(0.6, 1, k) * 0.75 * ctx.lit)
    },
  })
}

/** Little lipped cups set slantwise along the branches, pointing to the growing end. Young lime is crowded with them, old lime nearly smooth. */
const CUP = [[0.42, -0.7], [0.6, 0], [0.72, 0.9], [0.62, 1.42], [0.36, 1.25], [0, 0.85]] // the foot reaches into the lime so a slanted cup never lifts off it
COVERS.corallites = (ctx, m, sk) => {
  const { pal, rng } = ctx, H = ctx.height, rmin = Math.min(H * 0.05, (sk.buds ?? sk.tips).reduce((a, t) => Math.min(a, t.r), Infinity)), size = clamp(rmin * 0.42, H * 0.004, H * 0.02) * (ctx.g.coverLength ?? 1) ** 0.5
  const young = H * 0.12, youth = q => Math.exp(-(q.tip ?? 0) / young), weight = (a, b) => 0.06 + (youth(a) + youth(b)) / 2
  let area = 0; for (const l of sk.limbs) for (let i = 1; i < l.nodes.length; i++) area += skinArea({ limbs: [{ nodes: [l.nodes[i - 1], l.nodes[i]] }] }) * weight(l.nodes[i - 1], l.nodes[i])
  const n = ctx.count(Math.min(2400, area / (size * size * 5) * (ctx.g.coverDensity ?? 1))), sides = ctx.sides(5)
  m.at().skin(0.4, 0.35)
  onSkin(ctx, sk, n, s => {
    // On a melted body the cup sits on the real skin, not on the skeleton capsule inside it.
    const hit = sk.surface ? onSurface(sk.surface, s.p, s.r) : { p: s.p, n: s.n }; if (!hit || hit.p[1] < size) return
    if (sk.surface && sealed(sk.surface, hit.p, hit.n, s.r)) return // skin facing into a sealed pocket or crevice: nobody sees it
    const k = Math.exp(-s.at('tip') / young), d = norm(add(hit.n, mul(s.dir, mix(0.7, 1.4, rng.next())))), q = size * mix(0.75, 1.15, k) * rng.range(0.8, 1.2) * clamp((s.r / rmin) ** 0.45, 1, 2.2)
    m.bind(s.at('flex'), s.at('phase')).flex(0)
    turned(m, mad(hit.p, hit.n, -q * 0.25), d, q, CUP, { sides, paint: v => { const c = blend(pal.stemAt(clamp(s.at('t') * 0.85 + 0.1)), pal.tip, clamp(k * 0.8 + 0.25 * v)); m.ink(v > 0.7 ? c.map(x => x * 0.5) : c, 0.6 + 0.4 * Math.min(1, v * 1.6)).glow(pal.glow, v > 0.7 ? k * 0.4 * ctx.lit : 0) } })
  }, { from: 0.04, inset: 0.92, weight })
}

/**
 * The growing tip: a broad axial cup, then one of three habits shared by the whole colony:
 * a ring of short living fingers, a few long threads streaming down-current, or a swollen lantern full of light.
 */
ORGANS.axial = (ctx, m, f, R, tip) => {
  const r = tip ? Math.min(R, tip.r * 1.05) : R * 0.3, base = mad(f.o, f.y, r * 0.55)
  // One pivot for the whole crown, where it meets the branch: fingers, threads and grains beat with the cup or club they sit on.
  m.at().root(base, f.y, true); m.held = true
  axial(ctx, m, f, r, tip, base)
  m.at()
}
const axial = (ctx, m, f, r, tip, base) => {
  const { pal, rng } = ctx, ph = rng.next()
  const o = ctx.once('axial', q => ({ habit: q.weighted({ fingers: 3, streamers: 2, lantern: 2 }), n: q.int(7, 11), reach: q.range(1.1, 2.2), threads: q.int(2, 4), long: q.range(0.06, 0.13) }))
  m.skin(0.55, 0.5).flex(0)
  if (o.habit === 'lantern') { // a translucent club, brightest at its crown, seeded with pale grains
    // Slimmer and shorter where a neighbour is close: two clubs that touch at rest part as soon as either beats.
    const H = ctx.height, clubs = ctx.once('clubs', () => []), away = (p, need) => clubs.reduce((d, c) => Math.min(d, segDist(p, c.a, c.b) - c.r), tip?.clear ? tip.clear(p, need) : 1e9)
    const fits = (L, w) => [[0.25, 1.1], [0.5, 1.22], [0.75, 1.15], [1, 0.6]].every(([k, g]) => away(mad(base, f.y, L * k), r * 1.4 + H * 0.01) > r * g * w + H * 0.006)
    let L = r * rng.range(3, 4.4), w = 1; while (!fits(L, w)) { if (w > 0.64) w -= 0.06; else if (L > r * 1.4) L *= 0.88; else return } // no room: the tip stays bare, lit by its own lime
    clubs.push({ a: base, b: mad(base, f.y, L), r: r * 1.3 * w })
    turned(m, mad(f.o, f.y, r * 0.2), f.y, r * w, [[0.95 / w, 0], [0.98, 0.5], [1.18, 1.3], [1.24, 2.0], [1.05, 2.6], [0.6, 3.0], [0, 3.15]].map(([a, b]) => [a, b * L / r / w / 3]), {
      sides: ctx.sides(10), section: (t, v) => 1 + 0.06 * Math.sin(t * 7 + v * 5),
      paint: v => m.skin(0.85, 0.7, 0.2).ink(blend(pal.stemAt(0.9), pal.tip, 0.4 + v * 0.6), 0.75 + 0.25 * v).glow(pal.glow, smooth(0.3, 1, v) * ctx.lit),
    })
    for (let i = 0, k = ctx.count(14); i < k; i++) { const a = i * GOLDEN, v = rng.range(0.3, 0.85), side = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), g = (1.05 + 0.15 * Math.sin(v * 3)) * w; turned(m, add(mad(f.o, f.y, r * 0.2 + v * L), mul(side, r * g)), norm(add(side, mul(f.y, 0.4))), r * 0.11, [[1, 0], [0.9, 0.6], [0, 1]], { sides: 5, paint: () => m.ink(pal.tip, 1).glow(pal.glow2, 0.8 * ctx.lit) }) }
    return
  }
  turned(m, base, f.y, r, [[0.95, 0], [1.02, 0.35], [0.92, 0.62], [0.6, 0.58], [0.3, 0.3], [0, 0.22]], { sides: ctx.sides(9), paint: v => m.ink(blend(pal.rim, pal.tip, v), 0.7 + 0.3 * v).glow(pal.glow, (0.4 + 0.6 * v) * 0.8 * ctx.lit) })
  const top = mad(base, f.y, r * 0.5)
  if (o.habit === 'streamers') { // long threads that leave upwards, then give in to the current
    const drift = ctx.drift, H = ctx.height, laid = ctx.once('streamers', () => new PointGrid(H * 0.03)), gap = H * 0.016
    for (let i = 0, nt = ctx.detail < 0.4 ? Math.min(2, o.threads) : o.threads; i < nt; i++) {
      const a = (i + rng.range(-0.3, 0.3)) / o.threads * TAU, side = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), L = H * o.long * rng.range(0.6, 1.3), N = ctx.k(14, 6), pts = [], q = rng.range(0, 6)
      let p = mad(top, side, r * 0.5), d = norm(add(f.y, mul(side, 0.5)))
      // A thread ends before it would lie on another branch or another thread: resting on it, the two would slide apart in the surge.
      const blocked = p => (tip?.clear && tip.clear(p, r * 0.4 + H * 0.012) < r * 0.3 + H * 0.012) || laid.near(p[0], p[1], p[2], Math.max(gap, L / N)).length > 0
      for (let j = 0; j <= N; j++) { if (j > 1 && blocked(p)) break; pts.push(p); p = mad(p, d, L / N); d = norm(add(steer(d, norm(add(drift, [0, 0.35, 0])), 2.2 / N), mul([Math.cos(q + j), 0.3, Math.sin(q + j * 1.3)], 0.08))) }
      if (pts.length < 4) continue
      for (const p of pts.slice(2)) laid.add(p, 0)
      const Lr = L * (pts.length - 1) / N
      tube(m, pts, { sides: ctx.sides(5), radius: t => r * 0.16 * (1.1 - t * 0.7 + 0.5 * Math.exp(-((t - 0.95) ** 2) * 400)), cap: 'point', paint: t => m.flex(Lr * 0.45, t, ph + i * 0.1).skin(0.7, 0.5).ink(pal.threadAt(t), 0.6 + 0.4 * t).glow(pal.glow2, t > 0.88 ? 0.9 * ctx.lit : t * 0.15 * ctx.lit) })
    }
    m.flex(0); return
  }
  // Fingers reach about 1.1 L out from a ring of 0.62 r; each crown takes at most half the gap to the next limb.
  const room = tip?.clear ? tip.clear(top) : 1e9, L = Math.min(r * o.reach * rng.range(0.8, 1.2), Math.max(r * 0.5, (room * 0.5 - r * 0.62) / 1.1)), nf = Math.max(3, Math.round(o.n * Math.min(1, ctx.detail * 1.6)))
  for (let i = 0; i < nf; i++) {
    const a = (i + rng.range(-0.2, 0.2)) / nf * TAU, side = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), d = norm(add(f.y, mul(side, rng.range(0.8, 1.6)))), p = mad(top, side, r * 0.62), c = rng.range(0.5, 1.4)
    turned(m, p, d, L * 0.1, [[1, 0], [0.85, 3], [0.6, 6], [0.75, 8.6], [0, 10]], {
      sides: ctx.sides(5), bend: v => mul(add(mul(side, v * v * c), mul(f.y, -v * v * 0.4 * c)), L * 0.5),
      paint: v => m.flex(L * 0.8, v, ph + i * 0.07).ink(blend(pal.threadAt(v), pal.tip, v * 0.5), 0.6 + 0.4 * v).glow(pal.glow2, v > 0.82 ? 0.9 * ctx.lit : v * 0.2 * ctx.lit),
    })
  }
  m.flex(0)
}
