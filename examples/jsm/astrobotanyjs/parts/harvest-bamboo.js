// Bamboogroves: tall jointed culms built node by node, papery sheaths on the young joints, leaf sprays on the old ones,
// light climbing from ring to ring, and new shoots pushing up at the foot like spears.
import { add, clamp, cross, frame, GOLDEN, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { hang, level, onSide, spine } from './harvest.js'

/** A narrow drooping bamboo leaf. Grows along +y of f, face +z. pin: [point, axis] of the spray it belongs to, so the spray moves as one. */
function lance(ctx, m, f, size, ph, tone, pin) {
  const pal = ctx.pal; m.at(f, size).anchor(pin[0], pin[1])
  surface(m, 2, ctx.k(7, 4), (u, v) => { const x = (u - 0.5) * 2, w = 0.075 * Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.08)) ** 0.6 * (1 - v * 0.5); return [x * w, v, x * x * w * 0.6 - v * v * 0.3] }, { thin: true, paint: (u, v) => { const mid = 1 - Math.abs(u - 0.5) * 2; m.flex(0.25, v, ph).skin(0.7, 0.55).ink(pal.leafAt(clamp(0.3 + v * 0.45 + tone)), 0.6 + 0.4 * v).glow(pal.glow, mid * v * 0.12 * ctx.lit) } })
  m.at()
}

/** One culm: a polyline of nodes, each internode drawn with rows packed at the joints. Returns its nodes and frames. */
function culm(ctx, m, nodes, r0, o, ph, k, amp) {
  const pal = ctx.pal, N = nodes.length - 1, us = [0, 0.05, 0.14, 0.5, 0.86, 0.95], rows = []
  for (let i = 0; i < N; i++) for (const u of us) rows.push({ p: lerp(nodes[i], nodes[i + 1], u), i, u, t: (i + u) / N })
  rows.push({ p: nodes[N], i: N, u: 0, t: 1 })
  const fs = frames(rows.map(r => r.p)), n = rows.length - 1, R = r => r0 * (1 - 0.72 * r.t ** 1.3) * (r.u < 0.03 || r.u > 0.97 ? 1.13 : 1) * (o.style === 'belly' ? 1 + 0.32 * Math.sin(Math.PI * r.u) ** 1.5 * (1 - r.t) : 0.97 + 0.03 * Math.abs(r.u - 0.5) * 2)
  const sect = a => o.style === 'square' ? 1 / (Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4) ** 0.25 * 0.92 : 1, sides = ctx.sides(o.style === 'square' ? 16 : 11), clear = o.style === 'lantern'
  const ring = r => Math.exp(-(((r.u < 0.5 ? r.u : 1 - r.u) / 0.055) ** 2))
  const P = (u, v, s = 1) => { const j = Math.round(v * n), f = fs[j], a = u * TAU, q = R(rows[j]) * sect(a) * s; return add(f.o, add(mul(f.x, Math.cos(a) * q), mul(f.z, Math.sin(a) * q))) }
  const brush = (j, p) => { const r = rows[j]; m.root(fs[j].o, [0, 1, 0], false).bind(r.t * k, ph).flex(amp, r.t, ph); return r }
  m.at()
  if (clear) {
    // The pith: a lit column you see through the clear wall.
    surface(m, ctx.sides(6), n, (u, v) => P(u, v, 0.28), { loop: true, paint: (u, v, p) => { const r = brush(Math.round(v * n), p); m.skin(0.6, 0.6).ink(pal.discAt(0.5 + r.t * 0.4)).glow(pal.glow, (0.45 + ring(r) * 0.5) * ctx.lit) } })
    surface(m, sides, n, (u, v) => P(u, v), { loop: true, glass: true, paint: (u, v, p) => { const r = brush(Math.round(v * n), p), g = ring(r); m.skin(0.88 - g * 0.6, 0.95, 0.2).ink(lerp(pal.stemAt(0.3 + r.t * 0.6), pal.rim, g * 0.7), ctx.ground(p)).glow(pal.glow2, g * 0.7 * ctx.lit) } })
  } else surface(m, sides, n, (u, v) => P(u, v), { loop: true, paint: (u, v, p) => { const r = brush(Math.round(v * n), p), g = ring(r), a = u * TAU, st = o.stripes ? smooth(0.6, 0.9, Math.sin(a * 3 + r.i * 1.7 + fbm(p[0] * 3, r.t * 9, p[2] * 3, 2) * 2)) : 0, c = lerp(lerp(pal.stemAt(clamp(0.2 + r.t * 0.7)), pal.rim, st * 0.6), pal.rim, g * 0.75); m.skin(0.3, 0.75).ink(ctx.mark(c.map(x => x * (0.86 + 0.14 * Math.sin(r.u * Math.PI))), p, r.t), ctx.ground(p) * (1 - g * 0.15)).glow(g > 0.05 ? pal.glow2 : pal.glow, (g * 0.85 + st * 0.15) * ctx.lit) } })
  // Its foot is closed, so from below the culm is not an open pipe.
  surface(m, sides, 2, (u, w) => P(u, 0, 1 - w), { loop: true, flip: true, paint: () => m.root(fs[0].o, [0, 1, 0], false).bind(0, ph).flex(0).skin(0.3, 0.75).ink(pal.stemAt(0.2), 0.5).glow() })
  return { fs, rows, R }
}

/**
 * A papery sheath round the internode a..b, spotted, peeling out at its top, a small blade at its tip. It is a stem pivoting on
 * the culm's own axis with the culm's flex (f0 at a, f1 at b), so it swells and sways with the culm and the culm never pushes through it.
 */
function sheath(ctx, m, a, b, r, ph, seed, [f0, f1], amp, [t0, t1]) {
  const pal = ctx.pal, d = norm(sub(b, a)), x = perp(d), z = cross(d, x), D = Math.hypot(...sub(b, a)), L = D * 0.72, a0 = seed * 7
  const pin = p => { const h = clamp((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2], 0, D) / D; return m.root(mad(a, d, h * D), [0, 1, 0], false).bind(mix(f0, f1, h), ph).flex(amp, mix(t0, t1, h), ph) }
  surface(m, ctx.k(14, 6), ctx.k(8, 4), (u, v) => { const q = a0 + (u - 0.5) * TAU * 0.82, peel = r * 0.6 * smooth(0.55, 1, v) ** 1.5 * (0.6 + 0.4 * Math.sin(u * 7 + seed)), rr = r * 1.12 + peel, y = v * L * (1 - 0.5 * Math.abs(u - 0.5) ** 2); return add(mad(a, d, y), add(mul(x, Math.cos(q) * rr), mul(z, Math.sin(q) * rr))) },
    { thin: true, paint: (u, v, p) => { const [f1] = cells(p[0] * 60 + seed, p[1] * 60, p[2] * 60), spot = smooth(0.28, 0.12, f1); pin(p).skin(0.9, 0.3).ink(lerp(pal.backAt(clamp(0.35 + v * 0.4)), pal.base, spot * 0.6), 0.55 + 0.45 * v).glow(pal.glow, smooth(0.8, 1, v) * 0.15 * ctx.lit) } })
  const tip = mad(mad(a, d, L), add(mul(x, Math.cos(a0)), mul(z, Math.sin(a0))), r * 1.2)
  turned(m, tip, norm(add(d, mul(add(mul(x, Math.cos(a0)), mul(z, Math.sin(a0))), 0.5))), r * 0.25, [[1, 0], [0.8, 1.5], [0, 4]], { sides: 3, section: t => 0.4 + 0.6 * Math.abs(Math.cos(t)), paint: () => pin(tip).skin(0.8, 0.3).ink(pal.leafAt(0.3)).glow() })
}

const plan = ctx => ctx.once('bamboo', r => ({ layout: r.weighted({ clump: 3, grove: 2.5, line: 1.5 }), style: r.weighted({ round: 3, belly: 1.2, square: 1, zigzag: 1.2, lantern: 1.2 }), stripes: r.chance(0.35), bow: r.chance(0.4) ? r.range(1.2, 2.4) : r.range(0.2, 0.9), spray: r.int(5, 9), leaf: r.range(0.8, 1.3), shoots: r.int(2, 5), zig: r.range(0.06, 0.14) }))

export function bamboogrove(ctx, m) {
  const { rng, g, pal, height: H } = ctx, o = plan(ctx), n = Math.round(g.arms * { clump: 1, grove: 0.8, line: 0.7 }[o.layout]), r0 = H * g.girth, feet = [], up = [0, 1, 0]
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.5) / n), a = i * GOLDEN + rng.range(-0.3, 0.3), ray = [Math.cos(a), 0, Math.sin(a)]
    if (o.layout === 'clump') feet.push({ p: mul(ray, H * 0.06 * q), out: ray, lean: g.spread * (0.06 + 0.32 * q), tall: (1 - 0.35 * q * q) * rng.range(0.85, 1.05) })
    else if (o.layout === 'grove') feet.push({ p: [ray[0] * H * 0.4 * g.spread * q, 0, ray[2] * H * 0.32 * g.spread * q], out: ray, lean: rng.range(0.02, 0.08), tall: rng.range(0.55, 1) })
    else { const x = ((i + rng.range(0.2, 0.8)) / n * 2 - 1) * H * 0.45 * (0.6 + g.spread); feet.push({ p: [x, 0, rng.range(-1, 1) * H * 0.03], out: norm([rng.range(-0.4, 0.4), 0, rng.sign()]), lean: rng.range(0.02, 0.1), tall: rng.range(0.7, 1) }) }
  }
  feet.forEach((f, ci) => {
    // Internodes lengthen up to about a third of the way, then shorten towards the tip.
    const Lc = H * f.tall, N = Math.max(10, Math.round(Lc / (r0 * 9))), prof = Array.from({ length: N }, (_, i) => { const t = i / N; return 0.45 + 0.85 * Math.sin(Math.PI * Math.min(1, t * 1.4 + 0.08)) ** 0.7 + 0.2 * (1 - t) }), sum = prof.reduce((s, x) => s + x, 0)
    const ph = 0.2 + ci * 0.05, k = clamp(Lc / H), amp = Lc * 0.07, bowTo = norm(add(mul(f.out, 1), [0, -0.8, 0])), side0 = rng.range(0, TAU), nodes = [f.p], rr = r0 * rng.range(0.8, 1.15) * (0.75 + 0.25 * f.tall)
    let p = f.p, d = norm(add(add(up, mul(f.out, f.lean)), mul(level(ctx.drift), g.lean * 0.15)))
    for (let i = 0; i < N; i++) { p = mad(p, d, Lc * prof[i] / sum); nodes.push(p); d = steer(d, bowTo, o.bow * 0.35 / N * (0.3 + 1.6 * (i / N) ** 2)); if (o.style === 'zigzag') d = norm(rotate(d, norm(cross(d, f.out)), (i % 2 ? 1 : -1) * o.zig)) }
    const C = culm(ctx, m, nodes, rr, o, ph, k, amp), radAt = i => rr * (1 - 0.72 * (i / N) ** 1.3)
    // Young joints keep their sheaths; old joints carry branches with leaf sprays, alternating sides.
    for (let i = 0; i < N; i++) {
      const t = i / N, a = nodes[i], b = nodes[i + 1], dir = norm(sub(b, a))
      if (t < 0.25 && rng.chance(0.5)) { m.at(); sheath(ctx, m, a, b, radAt(i), ph, ci * 3.1 + i, [t * k, (i + 1) / N * k], amp, [t, (i + 1) / N]) }
      if (t > 0.42) for (let s = 0, nb = t > 0.7 ? 1 : rng.int(1, 2); s < nb; s++) {
        const ang = side0 + i * Math.PI + s * 0.8, out = norm([Math.cos(ang), 0, Math.sin(ang)]), bd = norm(add(add(mul(out, 1), mul(dir, 0.9)), [0, -0.1, 0])), Lb = H * mix(0.16, 0.06, t) * rng.range(0.7, 1.2), bp = [a, mad(a, bd, Lb * 0.5), add(mad(a, bd, Lb), [0, -Lb * 0.15, 0])], tip = bp[2]
        // The branch is a stem, so it bends with the culm but never stretches on a beat; each spray is one piece where it sits on it.
        const rule = onSide(a, Lb + H * 0.08, amp, t, ph, 1), bfs = frames(bp), pin = spine(m, bfs)
        m.at(); tube(m, bfs, { sides: 4, cap: 'point', radius: u => radAt(i) * mix(0.22, 0.08, u), paint: (u, q, p) => { const [A, al, phs] = rule(p); pin(u).bind(t * k, ph).flex(A, al, phs).skin(0.3, 0.6).ink(pal.stemAt(0.6 + t * 0.3)).glow() } })
        for (const at of [0.55, 1]) { const c = at === 1 ? tip : lerp(bp[1], bp[2], 0.1), ns = Math.max(3, ctx.count(o.spray) - (at === 1 ? 0 : 2)); m.bind(t * k, ph); hang(m, c, bd, rule, () => { for (let j = 0; j < ns; j++) { const fan = (j / Math.max(1, ns - 1) - 0.5) * 2.2, ld = norm(add(add(mul(bd, 0.7), mul(cross(bd, up), fan)), [0, -0.5 - Math.abs(fan) * 0.3, 0])), f2 = frame(c, ld, cross(ld, up)), ls = H * 0.075 * o.leaf * rng.range(0.75, 1.2); lance(ctx, m, f2, ls, ph + j * 0.05, rng.range(-0.08, 0.1), [c, bd]); m.root(c, bd); m.held = true } }) }
      }
    }
    // A last spray and a thin whip at the very top.
    const top = nodes[N], td = norm(sub(nodes[N], nodes[N - 1])); m.bind(k, ph); hang(m, top, td, onSide(top, H * 0.1, amp, 1, ph), () => { for (let j = 0; j < o.spray; j++) { const a = j / o.spray * TAU, ld = norm(add(add(td, mul([Math.cos(a), 0, Math.sin(a)], 1.1)), [0, -0.4, 0])), f2 = frame(top, ld, cross(ld, up)); lance(ctx, m, f2, H * 0.08 * o.leaf, ph + j * 0.05, 0.05, [top, td]); m.root(top, td); m.held = true } })
  })
  // New shoots: spears of tight sheaths, lit at the tip.
  for (let i = 0; i < o.shoots + (o.layout === 'grove' ? 2 : 0); i++) {
    const f = feet[Math.floor(rng.next() * feet.length)], a = rng.range(0, TAU), p = add(f.p, [Math.cos(a) * H * rng.range(0.04, 0.12), 0, Math.sin(a) * H * rng.range(0.04, 0.12)]), hs = H * rng.range(0.035, 0.12), rb = r0 * rng.range(1.1, 1.6), d = norm([rng.range(-0.15, 0.15), 1, rng.range(-0.15, 0.15)]), fr = frame(p, d)
    m.at().bind(0, 0.3); const layers = 5
    for (let l = 0; l < layers; l++) { const y0 = l / layers * 0.55, a0 = l * 2.4 + i, L = 1 - y0; m.at(fr, 1); surface(m, ctx.k(14, 6), ctx.k(8, 4), (u, v) => { const q = a0 + (u - 0.5) * TAU * 0.9, y = (y0 + v * L) * hs, r = rb * (1 - y / hs) ** 0.9 * (1.05 + l * 0.03) * (1 + 0.12 * v * Math.abs(u - 0.5)); return [Math.cos(q) * r, y, Math.sin(q) * r] }, { thin: true, paint: (u, v, q) => { const [f1] = cells(q[0] * 70, q[1] * 70, q[2] * 70), spot = smooth(0.3, 0.12, f1); m.flex(hs * 0.05, y0 + v * L, i * 0.2).skin(0.75, 0.45).ink(lerp(pal.backAt(clamp(0.25 + v * 0.4 + l * 0.05)), pal.base, spot * 0.5), 0.5 + 0.5 * (y0 + v * L)).glow(pal.glow2, smooth(0.75, 1, y0 + v * L) * 0.85 * ctx.lit) } }) }
    m.at()
  }
  // Running bamboo shows its rhizome: a jointed cord along the ground from foot to foot.
  if (o.layout !== 'clump') { const pts = [...feet].sort((a, b) => a.p[0] - b.p[0]).map(f => [f.p[0], r0 * 0.5, f.p[2]]); for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], L = Math.hypot(...sub(b, a)); if (L > H * 0.4) continue; m.at(); tube(m, [a, add(lerp(a, b, 0.5), [0, r0 * 0.3, 0]), b], { sides: ctx.sides(7), radius: t => r0 * 0.55 * (1 + 0.25 * Math.exp(-(((t * L / (r0 * 5)) % 1 - 0.5) ** 2) * 60)), paint: (t, q, p) => m.root(p, up, false).bind(0, 0).flex(0, t, 0.2).skin(0.3, 0.5).ink(pal.stemAt(0.15 + t * 0.1), 0.7).glow(pal.glow, 0.3 * ctx.lit) }) } }
}
