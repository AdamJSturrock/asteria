// Vinerows: vines trained on a frame that people built. Gnarled trunks, cordons that wind along the wires, shoots with
// lobed leaves, tendrils that grip a wire or search the air, and bunches of lit fruit hanging below.
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, lerp, mad, mix, mul, norm, perp, smooth, steer, sub, TAU } from '../core/math.js'
import { fbm, noise } from '../core/noise.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { cane, hang, level, made, onSide, pearl, spine } from './harvest.js'

const LOWBALL = [[0, 0], [0.85, 0.35], [0.9, 1.5], [0, 2]]
/** Weathered timber: grey-brown, a little of the plant's own dark in it. */
const timber = (ctx, p, o, k = 1) => { const n = fbm(p[0] * 9 + o, p[1] * 2.2, p[2] * 9, 3), g = (0.12 + 0.07 * n) * k, b = ctx.pal.base; return [g * 1.08 + b[0] * 0.18, g * 0.94 + b[1] * 0.18, g * 0.8 + b[2] * 0.18] }
function post(ctx, m, a, b, r, o) {
  m.at(); tube(m, [a, lerp(a, b, 0.5), b], { keepRoot: true, sides: ctx.sides(9), cap: 'round', radius: t => r * (1 + 0.05 * Math.sin(t * 13 + o)), section: (q, t) => 1 + 0.05 * Math.sin(q * 5 + o) + 0.04 * Math.sin(q * 11 + t * 7),
    paint: (t, q, p) => { made(m, p); m.skin(0.05, 0.12).glow().ink(timber(ctx, p, o, 0.75 + 0.25 * Math.sin(q * 11 + t * 7)), ctx.ground(p) * (0.7 + 0.3 * clamp(Math.sin(q) + 0.5))) } })
}
function wire(ctx, m, a, b, r, rope) {
  const pts = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return add(lerp(a, b, t), [0, -dist(a, b) * 0.012 * 4 * t * (1 - t), 0]) })
  m.at(); tube(m, pts, { keepRoot: true, sides: ctx.sides(4), cap: 'none', radius: () => r, paint: (t, q, p) => { made(m, p); m.skin(rope ? 0.1 : 0.05, rope ? 0.15 : 0.6).glow().ink(rope ? [0.32, 0.26, 0.17] : [0.18, 0.19, 0.2], 0.8) } })
  return { a, b, r, at: t => pts[Math.round(clamp(t) * 8)] }
}
/** The point of the nearest wire within reach of p, if any. */
const grip = (wires, p, reach) => { let best = null, bd = reach; for (const w of wires) { const d = sub(w.b, w.a), t = clamp(dot(sub(p, w.a), d) / dot(d, d)), q = w.at(t), e = dist(p, q); if (e < bd) { bd = e; best = { q, dir: norm(d), w } } } return best }

/** A palmate leaf: lobes, sinuses, veins running out to every lobe. Grows along +y of f from its stalk, face +z. */
export function vineLeaf(ctx, m, f, size, o, tone = 0) {
  const pal = ctx.pal, k = o.lobes, Th = Math.PI * 0.86, lobe = th => k ? Math.abs(Math.cos(th / Th * Math.PI * k / 2)) : 1
  const R = th => (0.42 + 0.58 * Math.cos(th * 0.5)) * (k ? 1 - o.depth + o.depth * lobe(th) ** 0.6 : 0.9 + 0.1 * Math.cos(th)) * (1 + o.serr * Math.sin(th * 26))
  m.at(f, size)
  surface(m, ctx.k(k ? k * 6 : 16, 8), ctx.k(6, 3), (u, v) => { const th = (u - 0.5) * 2 * Th, r = v * R(th) * 0.6, x = Math.sin(th) * r, y = Math.cos(th) * r + 0.06; return [x, y, o.cup * r * r * 1.4 - 0.12 * y * y + 0.03 * Math.sin(th * 9) * v] },
    { thin: true, paint: (u, v) => { const th = (u - 0.5) * 2 * Th, vein = k ? lobe(th) ** 60 : Math.abs(Math.cos(th * 2.5)) ** 40; m.skin(0.7, 0.55).ink(lerp(pal.leafAt(clamp(0.42 + v * 0.12 + tone)), pal.rim, vein * 0.45 * (1 - v * 0.5)), 0.65 + 0.35 * v).glow(pal.glow, vein * 0.3 * ctx.lit) } })
  m.at()
}

/**
 * A tendril: reaches out, then winds round a wire it found or into a tightening spring of its own. sw is the shoot's motion where
 * it leaves: { f flex, A swing, t0 along, ph rhythm, lag }. One that grips is a stem whose sway dies away towards the wire, so it
 * holds the wire while the shoot moves; a free one swings from the shoot, its tip a little behind.
 */
function tendril(ctx, m, p, d, L, w, wires, sw) {
  const { pal, rng } = ctx, g = grip(wires, mad(p, d, L * 0.5), L * 0.8), N = ctx.k(30, 12), turns = rng.range(4, 8); let pts
  if (g) { const wr = g.w.r + w * 1.4, ax = g.dir, x = perp(ax), z = cross(ax, x), wind = Array.from({ length: Math.round(N * 0.6) }, (_, i) => { const t = i / (N * 0.6 - 1), a = t * TAU * 2.5; return add(add(g.q, mul(ax, (t - 0.5) * L * 0.25)), add(mul(x, Math.cos(a) * wr), mul(z, Math.sin(a) * wr))) }); pts = [...curve([p, add(lerp(p, wind[0], 0.5), [0, L * 0.12, 0]), wind[0]], Math.round(N * 0.4)), ...wind.slice(1)] }
  else { const raw = []; let q = p, e = d; for (let i = 0; i <= N; i++) { raw.push(q); q = mad(q, e, L / N); e = norm(add(steer(e, [0, 1, 0], 0.03), [0, 0, 0])) } const fs = frames(raw); pts = fs.map((f, i) => { const t = i / N, a = t * turns * TAU, r = L * 0.07 * smooth(0.35, 0.65, t) * (1.15 - t * 0.6); return add(f.o, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))) }) }
  const look = t => m.skin(0.55, 0.6).ink(pal.leafAt(clamp(0.35 + t * 0.5))).glow(pal.glow2, smooth(0.75, 1, t) * 0.7 * ctx.lit)
  if (g) { const fs = frames(pts), pin = spine(m, fs), tw = fs[Math.round(N * 0.4)].t; m.at(); tube(m, fs, { sides: ctx.sides(4), cap: 'point', radius: t => w * (1 - t * 0.6), paint: t => { const k = 1 - smooth(0, tw, t); pin(t).bind(sw.f * k, sw.ph).flex(sw.A * k, sw.t0, sw.ph); look(t) } }); return }
  hang(m, p, d, q => { const u = clamp(dist(q, p) / L); return [sw.A, sw.t0 + (1 - sw.t0) * u, sw.ph + sw.lag * u] }, () => tube(m, pts, { sides: ctx.sides(4), keepRoot: true, cap: 'point', radius: t => w * (1 - t * 0.6), paint: look }))
}

/** Bunches hang from `top` and grow downwards; piv is the point the whole bunch pivots on. */
export const BUNCHES = {
  /** A cone of packed berries, ring under ring, a few clear with a lit seed. */
  grape(ctx, m, top, L, o, s) {
    const { pal, rng } = ctx, br = ctx.height * o.berry, R = L * 0.34, rows = Math.max(3, Math.round(L / (br * 1.65))), tilt = norm([rng.range(-0.15, 0.15), -1, rng.range(-0.15, 0.15)])
    tube(m, [top, mad(top, tilt, L * 0.5), mad(top, tilt, L * 0.92)], { sides: ctx.sides(4), keepRoot: true, radius: t => br * mix(0.28, 0.12, t), paint: t => m.skin(0.3, 0.4).ink(pal.stemAt(0.7 + t * 0.2)).glow() })
    const x = perp(tilt), z = cross(tilt, x)
    for (let j = 0; j < rows; j++) {
      const t = (j + 0.5) / rows, ring = R * (1 - t * 0.82) ** 0.75 * (1 + (o.shoulder && t < 0.3 ? 0.35 : 0)), n = Math.max(1, Math.round(TAU * ring / (br * 1.85))), c = mad(top, tilt, br + t * (L - br * 2))
      for (let i = 0; i < n; i++) { const a = (i + j * 0.5) / n * TAU + rng.range(-0.15, 0.15), p = add(c, add(mul(x, Math.cos(a) * ring), mul(z, Math.sin(a) * ring))), r = br * rng.range(0.85, 1.12), d = norm(add(sub(p, c), mul(tilt, -br)))
        if (rng.chance(o.clear)) pearl(ctx, m, p, r, d, { tone: 0.35 + t * 0.4, clear: true, lit: rng.chance(0.5) ? 1 : 0.5, seed: i + j, squash: 1.12 })
        else turned(m, mad(p, d, -r), d, r, ctx.detail < 0.4 ? LOWBALL : PROFILES.ball, { sides: ctx.sides(8), paint: v => m.skin(0.55, o.bloom ? 0.3 : 0.95, o.bloom ? 0 : 0.1).ink(pal.discAt(clamp(0.25 + t * 0.35 + v * 0.3 + (i % 3) * 0.06)), 0.55 + 0.45 * v).glow(pal.glow, v * 0.15 * ctx.lit) }) }
    }
  },
  /** Papery cones of overlapping bracts round a lit core: the light comes through the paper. */
  cone(ctx, m, top, L, o, s) {
    const { pal, rng } = ctx, k = rng.int(2, 4)
    for (let c = 0; c < k; c++) {
      const a = c / k * TAU + s, d = norm([Math.cos(a) * 0.45, -1, Math.sin(a) * 0.45]), sl = L * rng.range(0.1, 0.3), b = mad(top, d, sl), Lc = L * rng.range(0.55, 0.85), R = Lc * 0.3, ax = norm(add(d, [0, -1.5, 0])), x = perp(ax), z = cross(ax, x)
      tube(m, [top, mad(top, d, sl * 0.6), b], { sides: 3, keepRoot: true, cap: 'none', radius: () => L * 0.012, paint: () => m.skin(0.4, 0.4).ink(pal.stemAt(0.8)).glow() })
      turned(m, mad(b, ax, Lc * 0.1), ax, R * 0.32, PROFILES.drop, { sides: ctx.sides(6), paint: v => m.skin(0.8, 0.7).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) })
      const rows = ctx.k(7, 4), per = 5
      for (let j = 0; j < rows; j++) for (let i = 0; i < per; i++) {
        const t = j / rows, q = (i + j * 0.5) / per * TAU, rad = add(mul(x, Math.cos(q)), mul(z, Math.sin(q))), env = Math.sin(Math.PI * (0.12 + 0.85 * t)) ** 0.7, base = mad(b, ax, Lc * t * 0.92), bl = R * (0.7 + 0.6 * env), side = cross(ax, rad)
        surface(m, ctx.k(5, 3), ctx.k(4, 3), (u, v) => { const w = (u - 0.5) * bl * 0.95 * Math.sin(Math.PI * Math.min(1, 0.25 + v * 0.8)), out = R * 0.25 + v * bl * env * 0.75 + Math.abs(u - 0.5) * bl * 0.25; return add(add(base, mul(rad, out)), add(mul(side, w), mul(ax, v * bl * 0.65))) },
          { thin: true, paint: (u, v) => m.skin(0.92, 0.35).ink(lerp(pal.backAt(0.35 + v * 0.4), pal.rim, smooth(0.7, 1, v) * 0.5), 0.6 + 0.4 * v).glow(pal.glow, (0.1 + smooth(0.6, 1, v) * 0.2) * ctx.lit) })
      }
    }
  },
  /** Long strings of clear beads, small at the end, like currants that kept growing. */
  string(ctx, m, top, L, o, s) {
    const { pal, rng } = ctx, k = rng.int(3, 6), br = ctx.height * o.berry * 0.8
    for (let c = 0; c < k; c++) {
      const a = c / k * TAU + s, l = L * rng.range(0.7, 1.3), M = ctx.k(8, 4), path = []; let p = top, d = norm([Math.cos(a) * 0.6, -1, Math.sin(a) * 0.6])
      for (let j = 0; j <= M; j++) { path.push(p); p = mad(p, d, l / M); d = steer(d, [0, -1, 0], 0.25) }
      tube(m, path, { sides: 3, keepRoot: true, cap: 'none', radius: () => br * 0.15, paint: t => m.skin(0.5, 0.4).ink(pal.threadAt(0.2 + t * 0.4)).glow(pal.glow, 0.2 * ctx.lit) })
      for (let u = 0.12, j = 0; u < 1; j++) { const f = Math.min(M - 1, Math.floor(u * M)), q = lerp(path[f], path[f + 1], u * M - f), r = br * mix(1.15, 0.6, u); pearl(ctx, m, q, r, [0, -1, 0], { tone: 0.3 + u * 0.5, clear: j % 2 === 0, lit: j % 3 ? 0.5 : 1, seed: c + j }); u += r * 2.3 / l }
    }
  },
  /** Fuzzy fruit whose hairs are lit at their tips, so each one wears a halo. */
  fuzzy(ctx, m, top, L, o, s, piv = top) {
    const { pal, rng } = ctx, k = rng.int(1, 3)
    for (let c = 0; c < k; c++) {
      const a = c / k * TAU + s, sl = L * rng.range(0.15, 0.35), r = L * rng.range(0.22, 0.3), d = norm([Math.cos(a) * 0.5, -1, Math.sin(a) * 0.5]), cen = mad(mad(top, d, sl), [0, -1, 0], r * 1.25), f = frame(cen, norm(sub(top, cen)))
      tube(m, [top, mad(top, d, sl * 0.5), mad(cen, f.y, r * 1.2)], { sides: 4, keepRoot: true, cap: 'none', radius: () => r * 0.08, paint: () => m.skin(0.3, 0.3).ink(pal.stemAt(0.75)).glow() })
      const P = (u, v) => { const q = u * TAU, b = v * Math.PI; return [Math.cos(q) * Math.sin(b) * 0.85, -Math.cos(b) * 1.25, Math.sin(q) * Math.sin(b) * 0.85] }
      m.at(f, r); m.anchor(piv, [0, -1, 0])
      surface(m, ctx.k(18, 8), ctx.k(12, 6), P, { loop: true, paint: (u, v, p) => m.skin(0.45, 0.2).ink(lerp(pal.backAt(clamp(0.2 + fbm(p[0] * 4 + s, p[1] * 4, p[2] * 4, 2) * 0.5)), pal.discAt(0.6), 0.25), 0.6 + 0.4 * v).glow(pal.glow, 0.05 * ctx.lit) })
      for (let i = 0, n = ctx.count(60); i < n; i++) { const u = rng.next(), v = rng.range(0.1, 0.9), p = P(u, v), nn = norm([p[0], p[1] * 0.6, p[2]]); turned(m, p, norm(add(nn, mul(rng.dir(), 0.3))), 0.012, [[1, 0], [0.5, 8], [0, 15]], { sides: 3, paint: q => m.skin(0.6, 0.3).ink(pal.threadAt(0.3 + q * 0.6)).glow(pal.glow2, q ** 3 * 0.7 * ctx.lit) }) }
      m.at().root(piv, [0, -1, 0]); m.held = true
    }
  },
}

const plan = ctx => ctx.once('vine', r => {
  const frameKind = r.weighted({ row: 3, arch: 2, teepee: 2, pergola: 1.6 })
  return { frame: frameKind, fruit: r.weighted(frameKind === 'teepee' ? { cone: 3, string: 1, grape: 1 } : { grape: 3, cone: 1, string: 1.5, fuzzy: 1.2 }), lobes: r.pick([0, 3, 5, 5, 7]), depth: r.range(0.2, 0.55), cup: r.range(0.05, 0.35), serr: r.range(0, 0.07),
    berry: r.range(0.011, 0.018), bunch: r.range(0.1, 0.16), clear: r.range(0.1, 0.45), bloom: r.chance(0.5), shoulder: r.chance(0.5), posts: r.int(3, 4), wires: r.int(2, 3), rope: frameKind === 'teepee' || r.chance(0.3), leaf: r.range(0.75, 1.2) }
})

export function vinerow(ctx, m) {
  const { rng, g, pal, height: H } = ctx, o = plan(ctx), F = o.frame, seed = rng.range(0, 50), wires = [], cords = [], spurs = [], rp = H * 0.022, rw = H * 0.0022, r0 = H * g.girth
  // The frame, then the woody vine trained on it. cords: { pts, r0, r1, f0, f1, ph }. spurs: where shoots break: { p, d, side, f, ph, goal }.
  const cord = (pts, a, b, f0, f1, ph) => { cords.push({ pts, r0: a, r1: b, f0, f1, ph }); return pts }
  const trunk = (foot, top, ph) => cord(curve([foot, add(lerp(foot, top, 0.35), [rng.range(-1, 1) * H * 0.03, 0, rng.range(-1, 1) * H * 0.03]), add(lerp(foot, top, 0.7), [rng.range(-1, 1) * H * 0.025, 0, rng.range(-1, 1) * H * 0.025]), top], ctx.k(14, 7)), r0, r0 * 0.7, 0, 0.15, ph)
  // A cord trained along a wire winds round it close enough to touch, starting underneath where the trunk below meets it.
  const along = (w, t0, t1, wr, ph, f0) => { const n = ctx.k(Math.round(dist(w.a, w.b) * Math.abs(t1 - t0) / H * 40), 6), turns = Math.abs(t1 - t0) * dist(w.a, w.b) / H * 3, dw = norm(sub(w.b, w.a)), x = norm(sub([0, -1, 0], mul(dw, -dw[1]))), z = cross(dw, x); return cord(Array.from({ length: n + 1 }, (_, i) => { const t = mix(t0, t1, i / n), a = i / n * turns * TAU; return add(w.at(t), add(mul(x, Math.cos(a) * wr), mul(z, Math.sin(a) * wr))) }), r0 * 0.7, r0 * 0.3, f0, f0 + 0.12, ph) }
  if (F === 'row') {
    const W = H * mix(0.6, 1, g.spread), np = o.posts, ys = [0.42, 0.64, 0.86].slice(3 - o.wires).map(y => y * H), xs = Array.from({ length: np }, (_, i) => (i / (np - 1) * 2 - 1) * W)
    xs.forEach((x, i) => post(ctx, m, [x, 0, 0], [x, H * 0.9, 0], rp * (i % (np - 1) ? 0.8 : 1), seed + i))
    for (const y of ys) wires.push(wire(ctx, m, [xs[0], y, 0], [xs[np - 1], y, 0], rw))
    for (let i = 0; i < np - 1; i++) {
      const xv = (xs[i] + xs[i + 1]) / 2 + rng.range(-0.1, 0.1) * W / np, w = wires[0], tv = (xv - xs[0]) / (xs[np - 1] - xs[0]), ph = i / np, half = 0.48 / (np - 1)
      trunk([xv, 0, rng.range(-1, 1) * H * 0.02], add(w.at(tv), [0, -r0, 0]), ph)
      for (const s of [-1, 1]) { const c = along(w, tv, tv + s * half, w.r + r0 * 0.55, ph, 0.15); for (let k = 2; k < c.length - 1; k += Math.max(2, Math.round(c.length / 4))) { const sz = rng.sign(); spurs.push({ p: c[k], d: norm([rng.range(-0.25, 0.25), 1, sz * rng.range(0, 0.3)]), side: [0, 0, sz], f: 0.27, ph: ph + k * 0.01, goal: norm([rng.range(-0.3, 0.3), 0.3, sz]), L: H * rng.range(0.4, 0.6) }) } }
    }
  } else if (F === 'arch') {
    const W = H * mix(0.45, 0.8, g.spread), D = H * 0.36, np = o.posts, hs = H * 0.55, xs = Array.from({ length: np }, (_, i) => (i / (np - 1) * 2 - 1) * W)
    const hoop = x => Array.from({ length: 17 }, (_, i) => { const t = i / 16, a = t * Math.PI; return [x, t < 0.001 || t > 0.999 ? hs : hs + (H * 0.96 - hs) * Math.sin(a), -Math.cos(a) * D] })
    xs.forEach((x, i) => { for (const z of [-D, D]) post(ctx, m, [x, 0, z], [x, hs, z], rp * 0.8, seed + i + z); const h = hoop(x); m.at(); tube(m, h, { keepRoot: true, sides: ctx.sides(7), cap: 'none', radius: () => rp * 0.45, paint: (t, q, p) => { made(m, p); m.skin(0.05, 0.12).glow().ink(timber(ctx, p, seed + i)) } }) })
    for (const z of [-D, 0, D]) wires.push(wire(ctx, m, [xs[0], z ? hs : H * 0.96, z], [xs[np - 1], z ? hs : H * 0.96, z], rw, o.rope))
    xs.forEach((x, i) => { for (const s of [-1, 1]) { if (rng.chance(0.25)) continue; const ph = i / np + s * 0.1, foot = [x + rng.range(-1, 1) * H * 0.03, 0, s * D * 1.05], h = hoop(x), up = trunk(foot, [x, hs * 0.95, s * D * 1.03], ph), arc = (s < 0 ? h.slice(0, 10) : h.slice(7).reverse()).map((p, k) => add(p, [Math.sin(k * 1.7) * r0, r0 * 1.2, Math.cos(k * 1.7) * r0])); cord(curve([up[up.length - 1], ...arc], ctx.k(16, 8)), r0 * 0.7, r0 * 0.35, 0.15, 0.3, ph).forEach((p, k, A) => { if (k > 2 && k % 3 === 0) spurs.push({ p, d: norm([rng.range(-0.5, 0.5), -0.2, s * 0.6]), side: [0, -0.3, s], f: 0.3, ph: ph + k * 0.01, goal: norm([rng.range(-0.3, 0.3), -1, s * 0.4]), L: H * rng.range(0.22, 0.38) }) }) } })
    wires.slice(1, 2).forEach(w => { const c = along(w, 0.05, 0.95, w.r + r0 * 0.55, 0.5, 0.3); for (let k = 2; k < c.length; k += 3) spurs.push({ p: c[k], d: norm([0, -0.4, rng.sign()]), side: [0, -1, 0], f: 0.42, ph: 0.5 + k * 0.01, goal: [0, -1, 0], L: H * rng.range(0.2, 0.32) }) })
  } else if (F === 'teepee') {
    const n = rng.int(3, 5), Rb = H * mix(0.22, 0.38, g.spread), apex = [0, H, 0]
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + rng.range(-0.2, 0.2), foot = [Math.cos(a) * Rb, 0, Math.sin(a) * Rb], top = add(apex, [Math.cos(a) * H * 0.06, H * 0.03, Math.sin(a) * H * 0.06]); post(ctx, m, foot, top, rp * 0.65, seed + i)
      wires.push({ a: foot, b: top, r: rp * 0.65, at: t => lerp(foot, top, t) })
      const ph = i / n, turns = rng.range(1.6, 2.8), ax = norm(sub(top, foot)), x = norm(cross(ax, [0, 1, 0])), z = cross(ax, x), M = ctx.k(40, 16), wr = rp * 0.65 + r0, pts = Array.from({ length: M + 1 }, (_, j) => { const t = j / M * 0.9, q = t * turns * TAU + a; return add(lerp(foot, top, t), add(mul(x, Math.cos(q) * wr), mul(z, Math.sin(q) * wr))) })
      cord(pts, r0 * 0.8, r0 * 0.35, 0.05, 0.5, ph).forEach((p, j) => { if (j > 4 && j % 4 === 0) { const out = norm(sub([p[0], 0, p[2]], [0, 0, 0])); spurs.push({ p, d: norm(add(out, [0, 0.3, 0])), side: out, f: 0.05 + 0.45 * j / M, ph: ph + j * 0.01, goal: norm(add(out, [0, -0.6, 0])), L: H * rng.range(0.14, 0.24) }) } })
    }
    // The poles are lashed together near the top, and strings run from the lashing down to pegs between them.
    const yl = H * 0.95, rl = Rb + (H * 0.06 - Rb) * yl / (H * 1.03) + rp * 0.65, rope = (t, a, p) => { made(m, p); m.skin(0.1, 0.1).glow().ink([0.32, 0.26, 0.17], 0.8) }
    m.at(); tube(m, Array.from({ length: 17 }, (_, k) => [Math.cos(k / 16 * TAU) * rl, yl, Math.sin(k / 16 * TAU) * rl]), { keepRoot: true, sides: ctx.sides(5), cap: 'none', radius: () => rp * 0.3, paint: rope })
    for (let i = 0; i < n; i++) { const b = (i + 0.5) / n * TAU, sag = H * rng.range(0.35, 0.6) * 0.04, top = [Math.cos(b) * rl, yl, Math.sin(b) * rl], peg = [Math.cos(b) * Rb * 1.05, 0, Math.sin(b) * Rb * 1.05]; m.at(); tube(m, [top, add(lerp(top, peg, 0.5), [0, -sag, 0]), peg], { keepRoot: true, sides: 3, cap: 'none', radius: () => rw * 1.4, paint: rope }) }
  } else {
    const W = H * mix(0.5, 0.85, g.spread), D = H * 0.34, ht = H * 0.86, np = o.posts - 1, xs = Array.from({ length: np }, (_, i) => np > 1 ? (i / (np - 1) * 2 - 1) * W * 0.8 : 0)
    xs.forEach((x, i) => { post(ctx, m, [x, 0, 0], [x, ht + rp, 0], rp, seed + i); post(ctx, m, [x, ht, -D * 1.05], [x, ht, D * 1.05], rp * 0.7, seed + i + 5) })
    for (const z of [-D, -D * 0.33, D * 0.33, D]) wires.push(wire(ctx, m, [-W, ht + rp * 0.8, z], [W, ht + rp * 0.8, z], rw))
    const xv = xs[Math.floor(np / 2)] + rp * 1.5, top = [xv, ht, 0], up = trunk([xv + H * 0.02, 0, H * 0.01], top, 0.1)
    wires.forEach((w, i) => { const tv = (xv + W) / (2 * W), ph = i * 0.2; for (const s of [-1, 1]) { const head = curve([top, add(lerp(top, w.at(tv), 0.5), [0, H * 0.04, 0]), w.at(tv)], ctx.k(6, 3)); cord(head, r0 * 0.8, r0 * 0.6, 0.15, 0.2, ph); const c = along(w, tv, s < 0 ? 0.03 : 0.97, w.r + r0 * 0.55, ph, 0.2); const edge = Math.abs(w.a[2]) > D * 0.5, out = Math.sign(w.a[2] || 1); for (let k = 3; k < c.length; k += edge ? 4 : 7) spurs.push({ p: c[k], d: norm([rng.range(-0.4, 0.4), 0.3, out * 0.8]), side: [0, -0.4, out], f: 0.3, ph: ph + k * 0.01, goal: norm([rng.range(-0.2, 0.2), -1, out * (edge ? 0.25 : 0.6)]), L: H * (edge ? rng.range(0.3, 0.5) : rng.range(0.15, 0.25)), pull: edge ? 0.3 : 0.15 }) } })
  }
  // Wood: knotted, ridged, dark at the foot.
  for (const c of cords) { const fs = frames(c.pts), n = fs.length - 1, L = fs.length_, o2 = rng.range(0, 9); m.at(); tube(m, fs, { keepRoot: true, sides: ctx.sides(9), cap: 'round', radius: t => mix(c.r0, c.r1, t) * (1 + 0.25 * Math.max(0, noise(t * L / c.r0 * 0.25 + o2, 1, 2)) + (c.f0 ? 0 : 0.4) * Math.exp(-t * 30)), section: (a, t) => 1 + 0.1 * Math.sin(a * 4 + t * L / c.r0 * 0.3),
    paint: (t, a, p) => { const f = fs[Math.round(t * n)], rid = Math.sin(a * 4 + t * L / c.r0 * 0.3); m.root(f.o, [0, 1, 0], false).bind(mix(c.f0, c.f1, t), c.ph).flex(0).skin(0.2, 0.35).ink(ctx.mark(pal.stemAt(mix(0.05, 0.45, t)).map(x => x * (0.75 + 0.25 * rid)), p, t * 0.4), ctx.ground(p)).glow(pal.glow, smooth(-0.6, -1, rid) * 0.3 * ctx.lit) } }) }
  // Shoots: green canes with a leaf at every node, a tendril opposite it, and bunches at the lowest nodes.
  const leafSize = H * 0.1 * o.leaf, nb = Math.round(g.fruit)
  const pick = new Set(); spurs.map((s, i) => ({ i, k: rng.next() })).sort((a, b) => a.k - b.k).slice(0, nb).forEach(e => pick.add(e.i))
  const solid = [...cords.flatMap(c => c.pts), ...wires.flatMap(w => Array.from({ length: 25 }, (_, k) => w.at(k / 24)))], hung = [] // what a bunch must not hang through
  spurs.forEach((s, si) => {
    const N = ctx.k(12, 6), pts = [], L = s.L * rng.range(0.8, 1.2); let p = s.p, d = s.d
    for (let j = 0; j <= N; j++) { pts.push(p); p = mad(p, d, L / N); d = norm(add(steer(d, s.goal, s.pull ?? 0.12), mul(rng.dir(), 0.08))) }
    const k = Math.min(1 - s.f, 0.45), A = L * 0.16, sh = cane(ctx, m, pts, { r0: r0 * 0.32, r1: r0 * 0.14, joints: [0.2, 0.4, 0.6, 0.8], f0: s.f, k, phase: s.ph, amp: A, sides: 5, tone: [0.55, 0.95], lit: 0.3 })
    const nL = Math.max(3, Math.round((5 + rng.int(0, 2)) * Math.min(1, 0.4 + ctx.detail)))
    for (let j = 0; j < nL; j++) {
      const t0 = (j + 0.7) / (nL + 0.4), fr = sh.at(t0), sgn = j % 2 ? 1 : -1, lat = norm(cross(fr.y, s.side.some(Boolean) ? s.side : [0, 0, 1])), face = norm(add(s.side, mul(lat, sgn * 0.45))), ld = norm(add(add(mul(lat, sgn), mul(face, 0.6)), [0, 0.35, 0])), lp = mad(fr.o, ld, leafSize * 0.35), size = leafSize * rng.range(0.7, 1.15) * (1 - t0 * 0.35)
      m.bind(s.f + t0 * k, s.ph); hang(m, fr.o, ld, onSide(fr.o, size * 1.4, A, t0, s.ph), () => { tube(m, [fr.o, lerp(fr.o, lp, 0.5), lp], { sides: 3, keepRoot: true, cap: 'none', radius: () => r0 * 0.08, paint: () => m.skin(0.5, 0.5).ink(pal.leafAt(0.4)).glow() }); const fy = norm(add(ld, [0, -0.25, 0])), f = frame(lp, fy, cross(fy, face)); vineLeaf(ctx, m, f, size, o, rng.range(-0.1, 0.1)); m.root(fr.o, ld); m.held = true })
      if (j >= 1) { const td = norm(add(mul(lat, -sgn), [0, 0.5, 0])), tl = leafSize * rng.range(1, 1.8), tp = ctx.fork('t' + si + '-' + j); m.bind(s.f + t0 * k, s.ph); tendril(tp, m, fr.o, td, tl, r0 * 0.05, wires, { f: s.f + t0 * k, A, t0, ph: s.ph, lag: j * 0.1 }) }
    }
    if (pick.has(si)) {
      // A bunch hangs where nothing of the frame or the old wood is under it, so it never swings through them: higher up the
      // shoot, or a little shorter, or not at all.
      const t1 = rng.range(0.15, 0.4), L0 = H * o.bunch * g.tipSize * rng.range(0.8, 1.2)
      // Where its own shoot is in the way it hangs to one side on a short stalk.
      const room = (top, L) => [...solid, ...pts].every(q => q[1] > top[1] - r0 || q[1] < top[1] - L * 1.05 - r0 || Math.hypot(q[0] - top[0], q[2] - top[2]) > L * 0.45 + r0 * 1.2)
        && hung.every(b => top[1] - L > b.top[1] || b.top[1] - b.L > top[1] || Math.hypot(b.top[0] - top[0], b.top[2] - top[2]) > (L + b.L) * 0.45 + r0)
      const spot = [t1, t1 + 0.15, t1 + 0.3, t1 + 0.45].flatMap(t0 => [0, 1, -1].flatMap(sd => [L0, L0 * 0.75].map(Lb => { const fr = sh.at(t0), arm = sd ? Lb * 0.45 + r0 * 1.5 : 0; return { t0, Lb, fr, arm, top: add(fr.o, add(mul(level(cross(fr.y, [0, 1, 0])), sd * arm), [0, -r0 * 0.3, 0])) } }))).find(c => room(c.top, c.Lb))
      if (spot) {
        const { t0, Lb, fr, arm, top } = spot; m.bind(s.f + t0 * k, s.ph); hung.push({ top, L: Lb })
        hang(m, fr.o, [0, -1, 0], onSide(fr.o, Lb + arm, A, t0, s.ph, 1), () => { if (arm) tube(m, [fr.o, add(lerp(fr.o, top, 0.5), [0, arm * 0.15, 0]), top], { sides: 4, keepRoot: true, cap: 'none', radius: () => r0 * 0.14, paint: () => m.skin(0.3, 0.4).ink(pal.stemAt(0.7)).glow() }); BUNCHES[o.fruit](ctx, m, top, Lb, o, si * 0.7, fr.o) })
      }
    }
  })
}
