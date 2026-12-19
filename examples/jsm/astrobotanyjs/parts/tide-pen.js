// Sea pens: a swollen peduncle anchoring a fleshy quill, ranks of crescent leaves edged with polyps,
// and bands of light that seem to run up it as the leaves ripple in turn.
import { add, clamp, cross, dirToLocal, frame, len, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { frames, surface, tube, turned } from '../core/shapes.js'
import { fbm } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { limbTube, STEMS } from './stems.js'
import { COVERS } from './covers.js'
import { ORGANS } from './organs.js'
import { DRIFT, floorOf, headScale, mixc, out, pathLimb, shade, streamPath, UP } from './tide-kit.js'

export const PEN_PLANS = { feather: 3.2, whip: 1.8, brush: 2, bouquet: 1.8 }
export const penOptions = (rng, g = {}, plan = rng.weighted(PEN_PLANS)) => ({
  plan, leaf: (g.coverLength ?? 1) * ({ feather: rng.range(0.13, 0.2), brush: rng.range(0.14, 0.2), whip: rng.range(0.012, 0.02), bouquet: 0 }[plan]),
  chord: rng.range(0.22, 0.34), rise: plan === 'brush' ? rng.range(0.15, 0.5) : rng.range(0.45, 1), cup: rng.range(-0.15, 0.3), sweep: rng.range(0.1, 0.5), envelope: rng.pick(['spindle', 'spindle', 'top', 'even']), start: rng.range(0.22, 0.34),
  polyp: rng.range(0.0045, 0.0075) * (plan === 'whip' ? 0.7 : 1), waves: rng.range(2, 5), rays: rng.int(5, 12), overlap: rng.range(0.55, 0.85), spiral: plan === 'brush',
  heads: rng.int(5, 11), arms: rng.range(1.4, 2.2),
})

/** Quills after their plan: one feather, a field of whips, a brush, or a long bare stalk for a bouquet. */
FORMS.quill = (rng, g) => {
  const H = g.height, o = g.pen ?? penOptions(rng.fork('pen'), g), G = new Grower(rng), k = g.k ?? (n => n), r0 = H * (g.girth ?? 0.03)
  const pen = (foot, L, r, bulb, { bend = 0.6, d = UP } = {}) => {
    const pts = streamPath([foot[0], -L * o.start * 0.25, foot[2]], d, L * (1 + o.start * 0.25), { steps: k(28, 14), goal: norm(add(mul(DRIFT, bend), UP)), pull: 1.2, ease: -0.1, wob: 0.15 * (g.wander ?? 0.4), freq: 3, q: rng.range(0, 9) })
    // The peduncle swells into a bulb in the floor, pinches, then the rachis tapers to its tip.
    const s0 = o.start * 0.8
    pathLimb(G, pts, u => r * (u < s0 ? 1 + (bulb - 1) * Math.sin(Math.PI * clamp(u / s0)) ** 2 : mix(1, 0.12, ((u - s0) / (1 - s0)) ** 0.9) * (1 + 0.15 * Math.exp(-(((u - s0) / 0.05) ** 2)))))
    G.tips[G.tips.length - 1].pen = true
  }
  if (o.plan === 'whip') {
    const n = rng.int(3, 8)
    for (let i = 0; i < n; i++) { const a = i * 2.39996 + rng.range(-0.3, 0.3), dd = i ? H * rng.range(0.04, 0.14) : 0, s = i ? rng.range(0.45, 0.95) : 1; pen([Math.cos(a) * dd, 0, Math.sin(a) * dd], H * s, r0 * 0.4 * mix(0.75, 1, s), 1.3, { bend: rng.range(0.9, 1.8), d: out(a, rng.range(0, 0.3)) }) }
  } else if (o.plan === 'bouquet') {
    const n = rng.chance(0.4) ? rng.int(2, 3) : 1
    for (let i = 0; i < n; i++) { const a = i * 2.39996, dd = i ? H * 0.06 : 0, s = i ? rng.range(0.55, 0.8) : 1; pen([Math.cos(a) * dd, 0, Math.sin(a) * dd], H * 0.85 * s, r0 * 0.3, 1.6, { bend: rng.range(0.4, 1.2), d: out(a, 0.1) }) }
  } else if (rng.chance(0.35)) {
    const n = rng.int(2, 4)
    for (let i = 0; i < n; i++) { const a = i * 2.39996 + rng.range(-0.3, 0.3), dd = i ? H * rng.range(0.1, 0.2) : 0, s = i ? rng.range(0.45, 0.8) : 1; pen([Math.cos(a) * dd, 0, Math.sin(a) * dd], H * 0.9 * s, r0 * mix(0.7, 1, s), 1.4, { bend: rng.range(0.2, 0.7), d: out(a, rng.range(0.05, 0.2)) }) }
  } else pen([0, 0, 0], H * 0.95, r0, 1.4, { bend: rng.range(0.2, 0.8) })
  for (const t of G.tips) t.R = H * (o.plan === 'bouquet' ? 0.075 : 0.05)
  return Object.assign(G.done(), { plan: o.plan })
}

/** The quill: smooth, fleshy, with a groove down one side and fine wrinkles on the bulb. */
STEMS.quill = (ctx, m, sk) => {
  const { pal, rng } = ctx, o = ctx.once('pen', r => penOptions(r, ctx.g)), turn = rng.range(0, TAU)
  m.skin(0.55, 0.6)
  for (const l of sk.limbs) {
    const s0 = o.start * 0.8
    limbTube(ctx, m, l, { sides: 16, dense: 3,
      section: (a, t) => (1 - 0.1 * Math.max(0, Math.cos(a + turn)) ** 12) * (t < s0 * 1.2 ? 1 + (0.05 * Math.sin(a * 11) + 0.04 * Math.sin(t * 90 + a * 2)) * smooth(s0 * 1.2, 0, t) : 1),
      color: (t, T, a) => shade(t < s0 ? mixc(pal.base, pal.stemAt(0.3), t / s0) : pal.stemAt(0.3 + 0.7 * (t - s0) / (1 - s0)), 1 - 0.3 * Math.max(0, Math.cos(a + turn)) ** 12),
    })
  }
}

/** Polyp leaves in two ranks (or a spiral on a brush), crescent-shaped, overlapping like barbs, each margin set with polyps. */
COVERS.penleaves = (ctx, m, sk) => {
  const { pal, rng } = ctx, o = ctx.once('pen', r => penOptions(r, ctx.g)), H = ctx.height, lit = ctx.lit
  if (!o.leaf) return
  const crowd = Math.sqrt(sk.limbs.length)
  for (const l of sk.limbs) {
    const fs = frames(l.nodes.map(n => n.p)), N = l.nodes.length - 1, Lr = fs.length_, scale = Lr / H, Lmax = H * o.leaf * Math.max(0.5, scale), b = Lmax * o.chord
    let s = Lr * o.start, i = 0
    while (s < Lr * 0.97) {
      const t = s / Lr, x = clamp((t - o.start) / (1 - o.start)), env = o.envelope === 'top' ? Math.sin(Math.PI * Math.min(1, x * 0.75 + 0.1)) ** 0.6 : o.envelope === 'even' ? smooth(0, 0.15, x) * smooth(1, 0.8, x) : Math.sin(Math.PI * x) ** 0.7
      const F = fs[Math.round(t * N)], node = l.nodes[Math.round(t * N)], L = Lmax * (0.15 + 0.85 * env), side0 = norm(cross(F.y, DRIFT)), base = len(side0) > 0.2 ? side0 : F.x
      const ang = o.spiral ? i * 2.39996 : (i % 2 ? 0 : Math.PI) + (i % 4 < 2 ? 0.08 : -0.08), s1 = rotate(base, F.y, ang), side = s1[1] < -0.3 ? rotate(s1, F.y, Math.PI) : s1, ph = t * 2.2 + (i % 2) * 0.12
      m.bind(node.flex, node.phase)
      leaf(ctx, m, o, F.o, F.y, side, node.r, L, b * (0.5 + 0.5 * env), t, ph, crowd)
      s += Math.max(b * (1 - o.overlap) * (o.spiral ? 0.9 : 1) + b * 0.25, H * 0.011); i++
    }
  }
}

/** One leaf: a curved crescent sheet out from the quill, rays of stiffening, polyps all along its outer edge. */
function leaf(ctx, m, o, p, y, side, r, L, b, t, ph, crowd) {
  const { pal, rng } = ctx, lit = ctx.lit, up = norm(add(mul(y, Math.sin(o.rise)), mul(side, 0))), back = norm(cross(side, y)), q = rng.range(0, 9)
  const wave = smooth(0.7, 1, Math.sin(t * o.waves * TAU - ph * 0.5)), amp = L * 0.35
  const at = (s, v) => {
    const reach = L * (0.25 + 0.75 * Math.sin(Math.PI * clamp(s) ** 0.7) ** 0.8), bend = o.rise * (0.5 + 0.7 * s) + v * v * 0.5 * s, d = norm(add(mul(side, Math.cos(bend)), mul(y, Math.sin(bend))))
    return add(add(mad(p, y, (s - 0.5) * b), mul(d, r * 0.8 + v * reach)), mul(back, (o.cup * v * v + o.sweep * v * s) * reach * 0.5 + 0.03 * reach * Math.sin(s * 14 + q) * v))
  }
  // The leaf is part of the quill: a stem that breathes about where it leaves it, its polyps with it, never a loose part.
  const NU = ctx.k(7, 4), NV = ctx.k(5, 3), W = { o: [0, 0, 0], x: [1, 0, 0], y: UP, z: [0, 0, 1] }
  m.at(W).root(p, y, false).skin(0.75, 0.55)
  surface(m, NU, NV, (u, v) => at(u, v), { thin: true, paint: (u, v) => {
    const ray = Math.abs(Math.sin(u * o.rays * Math.PI)) ** 6
    m.flex(amp, v, ph).ink(shade(mixc(pal.stemAt(0.5 + t * 0.4), pal.discAt(0.4 + v * 0.55), smooth(0, 0.6, v)), 0.8 + 0.2 * ray), 0.6 + 0.4 * v).glow(pal.glow, v ** 3 * wave * 0.38 * lit)
  } })
  // Polyps along the margin: a little cup crowned with eight points.
  const n = ctx.count(Math.min(o.plan === 'whip' ? 4 : 16, Math.max(2, Math.round(L * 1.3 / (ctx.height * o.polyp * 3) / Math.max(1, crowd * 0.6)))))
  // Polyps stand on the margin as drawn, between its grid points, so a coarse leaf cannot leave them in the water.
  const edge = (s, v) => { const x = clamp(s) * NU, i = Math.min(NU - 1, Math.floor(x)), j = Math.round(v * NV); return mixc(at(i / NU, j / NV), at((i + 1) / NU, j / NV), x - i) }
  for (let i = 0; i < n; i++) {
    const s = (i + 0.5) / n, e = edge(s, 1), d = norm(sub(e, edge(s, 1 - 1 / NV))), k = ctx.height * o.polyp * rng.range(0.7, 1.1)
    m.flex(amp, 1, ph)
    turned(m, mad(e, d, -k * 0.5), norm(add(d, mul(back, -0.3))), k, [[0.35, 0], [0.4, 0.8], [0.7, 1.4], [1.05, 1.75], [0.7, 1.95], [0, 2]], { sides: ctx.sides(7), paint: v => m.ink(mixc(pal.rim, pal.tip, v), 0.6 + 0.4 * v).glow(pal.glow2, v * (0.2 + 0.6 * wave) * lit) })
  }
  m.at()
}

/** A bouquet: a knot at the top of a bare stalk, carrying big polyps with eight feathered arms that stream. Elsewhere, a small pointed bud. */
ORGANS.umbel = (ctx, m, f, R, tip) => {
  const o = ctx.once('pen', r => penOptions(r, ctx.g)), { rng, pal } = ctx, lit = ctx.lit, up = dirToLocal(f, UP), drift = dirToLocal(f, DRIFT), r = (tip?.r ?? R * 0.1) / R
  m.at(f, R).flex(0).skin(0.6, 0.6)
  if (tip?.pen && o.plan !== 'bouquet') {
    // A pointed terminal bud closing the quill.
    surface(m, ctx.sides(12), ctx.k(6, 3), (u, v) => { const a = u * TAU, w = r * 1.15 * (1 - v) ** 0.8; return [Math.cos(a) * w, -0.1 + v * r * 5, Math.sin(a) * w] }, { loop: true, paint: (u, v) => m.ink(mixc(pal.stemAt(1), pal.tip, v), 0.8).glow(pal.glow2, v ** 3 * 0.6 * lit) })
    m.at(); return
  }
  // The knot: a swollen head where the polyps sit.
  surface(m, ctx.sides(16), ctx.k(8, 4), (u, v) => { const a = u * TAU, w = mix(r, 0.32, Math.sin(v * Math.PI * 0.6)) * (1 - smooth(0.75, 1, v) * 0.8), h = -0.5 + v * 0.7; return [Math.cos(a) * w, h, Math.sin(a) * w] }, { loop: true, paint: (u, v) => m.ink(pal.stemAt(0.85 + 0.15 * v), 0.75 + 0.25 * v).glow() })
  const n = Math.max(3, Math.round(o.heads * headScale(ctx, R * 1.5, tip?.pen))), floor = floorOf(f, R)
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rng.range(-0.2, 0.2), rad = [Math.cos(a), 0, Math.sin(a)], d = norm(add(mul(rad, 1), mul(up, rng.range(-0.2, 0.6)))), base = add([0, -0.05, 0], mul(rad, 0.2)), ph = i / n
    // Polyp body: a translucent club, then eight feathered arms.
    const bl = rng.range(0.45, 0.7), bodyEnd = mad(base, d, bl), bf = frame(base, d)
    surface(m, ctx.sides(10), ctx.k(7, 4), (u, v) => { const aa = u * TAU, w = 0.12 * (0.7 + 0.6 * Math.sin(v * Math.PI * 0.85)) * (1 + 0.06 * Math.cos(aa * 8)); return add(add(bf.o, mul(bf.y, v * bl)), add(mul(bf.x, Math.cos(aa) * w), mul(bf.z, Math.sin(aa) * w))) }, { loop: true, paint: (u, v) => m.flex(o.arms * 0.45, v * 0.2, ph).skin(0.8, 0.6).ink(mixc(pal.discAt(0.3), pal.disc, v), 0.75 + 0.25 * v).glow(pal.glow, v * 0.3 * lit) })
    for (let j = 0; j < 8; j++) {
      const b = j / 8 * TAU, dd = norm(add(add(mul(d, 0.6), mul(bf.x, Math.cos(b))), mul(bf.z, Math.sin(b)))), L = o.arms * rng.range(0.8, 1.15)
      const pts = streamPath(mad(bodyEnd, dd, 0.08), dd, L, { steps: ctx.k(12, 5), goal: norm(add(mul(drift, 1), mul(up, -0.5))), pull: 2.2, wob: 0.15, q: rng.range(0, 9), floor })
      tube(m, pts, { sides: ctx.sides(5), radius: t => 0.05 * (1 - 0.7 * t), paint: t => m.flex(o.arms * 0.45, 0.2 + 0.8 * t, ph).skin(0.7, 0.5).ink(pal.threadAt(t * 0.8), 0.6 + 0.4 * t).glow(pal.glow2, t ** 3 * 0.5 * lit) })
      const fs = frames(pts), k = ctx.count(9)
      for (let p = 0; p < k; p++) { const t = mix(0.15, 0.9, p / k), F = fs[Math.round(t * (fs.length - 1))]; for (const sg of [-1, 1]) { const pd = norm(add(mul(F.x, sg), mul(F.y, 0.5))); m.flex(o.arms * 0.45, 0.2 + 0.8 * t, ph); turned(m, F.o, pd, 0.035 * (1 - 0.6 * t), [[0.5, 0], [0.3, 3], [0, 6]], { sides: 3, paint: v => m.ink(mixc(pal.threadAt(t), pal.thread, v), 0.7 + 0.3 * v).glow(pal.glow2, v * 0.25 * lit) }) } }
    }
  }
  m.at()
}
