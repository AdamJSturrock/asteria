// Rootcrops: a bed of leafy tops whose real body is under the soil, swollen and lit. A few have been pulled and lie on
// the ground beside the lit hole they came from, root hairs curled like legs. Each crop is drawn in its own frame F, so the
// same code stands a plant in the soil or lays it down.
import { add, clamp, cross, dirToWorld, frame, GOLDEN, lerp, mad, mix, mul, norm, smooth, table, toWorld, TAU } from '../core/math.js'
import { fbm, noise } from '../core/noise.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { blade, hang, hash2, spine } from './harvest.js'

const inF = (F, f) => ({ o: toWorld(F, f.o), x: dirToWorld(F, f.x), y: dirToWorld(F, f.y), z: dirToWorld(F, f.z) })
/** Root profiles: v 0 at the crown to 1 at the tip -> [radius, height], in units of the root's length. */
const BODY = {
  carrot: v => [0.12 * Math.sqrt(smooth(0, 0.05, v)) * (1 - v) ** 0.85 * (1 + 0.2 * Math.exp(-v * 20)), 0.07 - v],
  beet: v => [table([[0, 0], [0.04, 0.2], [0.12, 0.3], [0.3, 0.33], [0.48, 0.25], [0.6, 0.1], [0.75, 0.035], [1, 0]], v), 0.22 - v * 1.05],
  radish: v => [table([[0, 0], [0.05, 0.24], [0.2, 0.33], [0.38, 0.29], [0.55, 0.11], [0.7, 0.03], [1, 0]], v), 0.32 - v],
  onion: v => [table([[0, 0], [0.03, 0.035], [0.12, 0.07], [0.35, 0.33], [0.6, 0.4], [0.8, 0.3], [0.95, 0.1], [0.98, 0.04], [1, 0]], v), 0.5 - v * 0.75],
}

/** The swollen root, its hairs and rootlets, in frame F scaled by L. */
function rootBody(ctx, m, F, L, o, s) {
  const pal = ctx.pal, P = BODY[o.kind], bend = v => [Math.sin(v * 2.3 + s.seed) * 0.06 * v, Math.cos(v * 1.7 + s.seed) * 0.05 * v], hairs = []
  if (o.kind === 'coil') {
    const turns = o.turns, M = ctx.k(60, 20), path = Array.from({ length: M + 1 }, (_, i) => { const v = i / M, a = v * turns * TAU + s.seed, rc = 0.09 * (1 - v * 0.7); return [Math.cos(a) * rc, 0.06 - v, Math.sin(a) * rc] })
    // Drawn from the tip up so the crown, where the leaves leave, is the capped end.
    m.at(F, L); tube(m, [...path].reverse(), { keepRoot: true, sides: ctx.sides(10), cap: 'round', radius: t => { const v = 1 - t; return 0.085 * (1 - v) ** 0.8 * (1 + 0.15 * Math.exp(-v * 20)) + 0.004 }, section: (a, t) => 1 - 0.12 * Math.abs(Math.sin(a * 2 + (1 - t) * 30)) ** 6,
      paint: (t, a, p) => { const v = 1 - t, groove = Math.abs(Math.sin(a * 2 + v * 30)) ** 6; m.root(path[Math.round(v * M)], [0, 1, 0], false).bind(0, s.ph).flex(0, v, s.ph).skin(0.7, 0.75, 0.1).ink(lerp(pal.discAt(clamp(0.35 + v * 0.4 + s.tone)), pal.throat, groove * 0.5), 0.7 + 0.3 * (1 - v)).glow(pal.glow2, (groove * 0.75 + smooth(0.85, 1, v) * 0.6) * ctx.lit) } })
    for (let i = 0; i < 18; i++) { const v = 0.15 + 0.8 * i / 18, j = Math.round(v * M); hairs.push({ p: path[j], c: path[j], d: norm([path[j][0], -0.4, path[j][2]]), v }) }
  } else {
    const nv = ctx.k(30, 10), ring = o.kind === 'carrot' ? 0.05 : o.kind === 'onion' ? 0 : 0.015
    m.at(F, L); surface(m, ctx.k(o.kind === 'carrot' ? 16 : 24, 8), nv, (u, v) => { const a = u * TAU, [r0, y] = P(v), b = bend(v), k = r0 * (1 - ring * Math.abs(Math.sin(v * o.rings * Math.PI)) ** 10) * (1 + 0.035 * noise(Math.cos(a) * 3 + s.seed * 9, v * 9, Math.sin(a) * 3)) * (o.kind === 'onion' ? 1 + 0.02 * Math.abs(Math.cos(a * 6)) : 1); return [Math.cos(a) * k + b[0], y, Math.sin(a) * k + b[1]] },
      { loop: true, paint: (u, v, p) => {
        const a = u * TAU, [r0, y] = P(v), b = bend(v), cr = Math.abs(Math.sin(v * o.rings * Math.PI)) ** 10, band = o.kind === 'beet' ? smooth(0.6, 0.95, Math.sin(v * o.rings * 1.4 + Math.cos(a * 3) * 0.3)) : 0, mer = o.kind === 'onion' ? Math.abs(Math.cos(a * 7)) ** 16 : 0, up = smooth(0.1, -0.05, y)
        let c = o.kind === 'radish' ? lerp(pal.discAt(clamp(0.5 + s.tone)), pal.rim, smooth(0.25, 0.45, v)) : o.kind === 'beet' ? lerp(pal.backAt(clamp(0.1 + v * 0.3 + s.tone)), pal.rim, band * 0.6) : o.kind === 'onion' ? lerp(pal.backAt(clamp(0.45 + v * 0.3 + s.tone)), pal.stemAt(0.4), mer * 0.6) : lerp(pal.nubAt(clamp(0.15 + v * 0.3 + s.tone)), pal.throat, cr * 0.4)
        m.root([b[0], y, b[1]], [0, 1, 0], false).bind(0, s.ph).flex(0, v, s.ph).skin(o.kind === 'onion' ? 0.85 : 0.6, o.kind === 'onion' ? 0.6 : 0.8, o.kind === 'onion' ? 0.25 : 0.05).ink(c, 0.6 + 0.4 * up + 0.2 * (1 - v)).glow(pal.glow2, (cr * 0.6 + band * 0.5 + mer * 0.5 + smooth(0.8, 1, v) * 0.5) * ctx.lit)
      } })
    for (let i = 0, n = 26; i < n; i++) { const v = o.kind === 'onion' ? 0.97 : mix(0.25, 0.95, (i + 0.5) / n), a = i * GOLDEN + s.seed, [r0, y] = P(v), b = bend(v); hairs.push({ p: [Math.cos(a) * r0 * 0.9 + b[0], y, Math.sin(a) * r0 * 0.9 + b[1]], c: [b[0], y, b[1]], d: norm([Math.cos(a), o.kind === 'onion' ? -1.6 : -0.35, Math.sin(a)]), v }) }
  }
  // Hairs: fine and straight in the soil; on a pulled root they curl over like legs.
  const n = Math.max(6, ctx.count(hairs.length))
  for (let i = 0; i < n; i++) { const h = hairs[Math.floor(i * hairs.length / n)], l = (o.kind === 'onion' ? 0.25 : 0.1) * (s.pulled ? 1.4 : 1) * (0.6 + hash2(i, 3) * 0.8), lift = s.pulled ? 0.7 : 0.1, wd = dirToWorld(F, h.d), d = wd[1] < 0 && s.pulled ? norm([h.d[0], h.d[1], h.d[2] + 0.8]) : h.d
    m.at(F, L); m.root(h.c, [0, 1, 0], false); m.held = true; turned(m, h.p, d, 0.004, [[1, 0], [0.7, l * 80], [0, l * 250]], { sides: 3, bend: q => [0, 0, -q * q * l * lift], paint: q => m.bind(0, s.ph).flex(s.pulled ? 0 : L * 0.02, h.v, s.ph).skin(0.5, 0.4).ink(pal.threadAt(0.3 + q * 0.6)).glow(pal.glow, q ** 2 * 0.6 * ctx.lit) }); m.held = false }
  m.at()
}

/** The tops: feathery fronds, broad veined blades, lobed leaves, hollow tubes with a flower ball, or a flat fan. */
function tops(ctx, m, F, H, o, s) {
  const { pal, rng } = ctx, n = { feather: o.leaves + 2, broad: o.leaves, lobed: o.leaves + 1, tube: o.leaves - 1, fan: o.leaves }[o.top], up = [0, 1, 0]
  for (let i = 0; i < n; i++) {
    const a = s.pulled ? (i / Math.max(1, n - 1) - 0.5) * 1.6 : i * GOLDEN + s.seed, q = s.pulled ? 1 : Math.sqrt((i + 0.5) / n), spread = s.pulled ? 0.5 : o.spread * (0.3 + 0.7 * q) * (o.top === 'broad' || o.top === 'lobed' ? 1.6 : 1), dl = s.pulled ? norm([Math.sin(a) * 0.5, 1, 0.15]) : o.top === 'fan' ? norm([Math.cos(o.fanA) * (i / (n - 1) - 0.5) * 1.6, 1, Math.sin(o.fanA) * (i / (n - 1) - 0.5) * 1.6]) : norm([Math.cos(a) * spread, 1, Math.sin(a) * spread])
    const Lf = H * rng.range(0.6, 1) * (1.1 - q * 0.3) * (s.pulled ? 0.8 : 1), base = toWorld(F, [0, (BODY[o.kind] ? BODY[o.kind](0.02)[1] : 0.05) * s.L, 0]), d = norm(dirToWorld(F, dl)), ph = s.ph + i * 0.11, droop = s.pulled ? 0.9 : o.droop * (o.top === 'broad' || o.top === 'lobed' ? 1.5 : 1)
    const N = ctx.k(10, 5), pts = []; let p = base, e = d
    for (let j = 0; j <= N; j++) { pts.push(p); p = mad(p, e, Lf / N); e = norm(add(e, [0, -droop * 2 / N * (j / N), 0])); if (s.pulled && p[1] < Lf * 0.02) p[1] = Lf * 0.02 }
    m.at().bind(0, s.ph)
    const sway = s.pulled ? 0.04 : 0.22, flexT = t => m.flex(Lf * sway, t, ph)
    if (o.top === 'tube') {
      tube(m, pts, { sides: ctx.sides(7), cap: 'point', radius: t => H * 0.016 * (1 - t * 0.75), paint: t => { flexT(t); m.skin(0.6, 0.85).ink(pal.leafAt(clamp(0.25 + t * 0.6)), 0.6 + 0.4 * t).glow(pal.glow, Math.abs(Math.sin(t * 40)) ** 30 * 0.3 * ctx.lit) } })
      if (i === 0 && !s.pulled && o.bloom) {
        const scape = frames(curve3(base, H * 1.35, d)), top = scape[scape.length - 1].o, pin = spine(m, scape), R = H * 0.13
        tube(m, scape, { sides: ctx.sides(6), radius: t => H * 0.01 * (1 - t * 0.4), paint: t => { pin(t).flex(H * 0.25, t, ph); m.skin(0.5, 0.7).ink(pal.leafAt(0.4 + t * 0.4)).glow() } })
        hang(m, top, scape[scape.length - 1].y, () => [H * 0.25, 1, ph], () => { for (let k = 0, c = ctx.count(70); k < c; k++) { const y = 1 - (k + 0.5) / c * 1.7, r = Math.sqrt(Math.max(0, 1 - y * y)), b = k * GOLDEN, dd = [Math.cos(b) * r, y, Math.sin(b) * r]; tube(m, [top, mad(top, dd, R * 0.85)], { sides: 3, cap: 'none', radius: () => H * 0.0015, paint: () => m.skin(0.5, 0.5).ink(pal.stemAt(0.8)).glow() }); turned(m, mad(top, dd, R * 0.85), dd, R * 0.07, [[0.3, 0], [1, 0.5], [0.6, 1.2], [0, 1.4]], { sides: 5, paint: v => m.skin(0.7, 0.5).ink(pal.discAt(0.5 + v * 0.5)).glow(pal.glow2, v * 0.8 * ctx.lit) }) } })
        m.at().bind(0, s.ph)
      }
    } else if (o.top === 'fan') {
      const side = norm(cross(d, up)), from = m.n; m.root(base, d); m.held = true; blade(ctx, m, base, d, cross(side, up), Lf, H * 0.07, { droop: droop * 0.6, twist: 0.2, fold: 0.15, glow: 0.35 }); m.held = false
      fixFlex(m, from, base, Lf, Lf * sway, ph)
    } else {
      const fs = frames(pts), pin = o.top === 'feather' ? spine(m, fs) : () => m
      tube(m, fs, { sides: ctx.sides(o.top === 'broad' ? 7 : 5), cap: 'point', radius: t => H * (o.top === 'broad' ? 0.012 : 0.006) * (1 - t * 0.6), paint: t => { pin(t); flexT(t); m.skin(0.5, 0.7).ink(o.top === 'broad' ? pal.discAt(clamp(0.3 + t * 0.5)) : pal.leafAt(clamp(0.2 + t * 0.6)), 0.6 + 0.4 * t).glow(pal.glow, (o.top === 'broad' ? 0.45 : 0.1) * ctx.lit) } })
      if (o.top === 'feather') for (let j = 1, k = 5; j < k; j++) for (const sg of [-1, 1]) {
        const t = j / k, idx = Math.round(t * N), c = pts[idx], dir = norm(add(pts[Math.min(N, idx + 1)], mul(c, -1))), sd = norm(add(mul(norm(cross(dir, up)), sg), mul(dir, 0.6))), bl = Lf * 0.3 * (1.1 - t * 0.7), sp = [c, mad(c, sd, bl * 0.5), add(mad(c, sd, bl), [0, -bl * 0.15, 0])]
        const sfs = frames(sp), spin = spine(m, sfs); tube(m, sfs, { sides: 3, cap: 'point', radius: () => H * 0.003, paint: u => { spin(u); flexT(t); m.skin(0.5, 0.5).ink(pal.leafAt(0.4 + t * 0.4)).glow() } })
        for (let l = 0, nl = Math.max(1, Math.min(3, ctx.count(3))); l < nl; l++) { const u = (l + 0.5) / nl, lp = u < 0.5 ? lerp(sp[0], sp[1], u * 2) : lerp(sp[1], sp[2], u * 2 - 1), ld = norm(add(sd, add(mul(up, 0.4), mul(dir, l % 2 ? 0.5 : -0.5)))), f = frame(lp, ld, cross(ld, up)); m.at(f, bl * 0.3); surface(m, 3, 3, (x, v) => { const w = Math.sin(Math.PI * v) * 0.35 * (1 + 0.4 * Math.sin(v * 9)), e = (x - 0.5) * 2; return [e * w, v, e * e * 0.1] }, { thin: true, paint: (x, v) => { m.flex(Lf * sway / (bl * 0.3), Math.min(1, t + v * 0.1), ph).skin(0.75, 0.4).ink(pal.leafAt(clamp(0.45 + v * 0.3 + t * 0.2))).glow(pal.glow, (1 - Math.abs(x - 0.5) * 2) * 0.1 * ctx.lit) } }); m.at().bind(0, s.ph) }
      }
      else {
        // One blade along the stalk: broad and blistered with lit veins, or lobed towards its base.
        const lobed = o.top === 'lobed', W = Lf * (lobed ? 0.22 : 0.34), v0 = 0.25
        surface(m, ctx.k(8, 4), N, (u, v) => { const j = Math.round(v * N), c = pts[j], dir = norm(add(pts[Math.min(N, j + 1)], mul(pts[Math.max(0, j - 1)], -1))), sd = norm(cross(dir, up)), nn = cross(sd, dir), x = (u - 0.5) * 2, t = clamp((v - v0) / (1 - v0)), w = W * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.03)) ** 0.7 * (lobed ? 1 - 0.45 * Math.abs(Math.sin(t * Math.PI * 4)) ** 2 * (1 - t) : 1), bl = lobed ? 0 : Math.sin(x * 9 + v * 30) * Math.sin(v * 21) * W * 0.04; return add(c, add(mul(sd, x * w * 0.5), mul(nn, Math.abs(x) * w * 0.06 + bl))) },
          { thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2, vein = Math.abs(Math.sin((v * 5 - x * 1.2) * Math.PI)) ** 16 * (1 - x * 0.6), mid = 1 - smooth(0, 0.12, x); flexT(v); m.skin(0.65, lobed ? 0.35 : 0.75).ink(lerp(pal.leafAt(clamp(0.3 + v * 0.3 + x * 0.1)), o.top === 'broad' ? pal.discAt(0.6) : pal.rim, Math.max(vein, mid) * 0.6), 0.6 + 0.4 * v).glow(pal.glow, Math.max(vein, mid) * (o.top === 'broad' ? 0.5 : 0.2) * ctx.lit) } })
      }
    }
  }
}
const curve3 = (base, L, d) => Array.from({ length: 9 }, (_, i) => { const t = i / 8; return add(base, [d[0] * L * 0.15 * t, L * t, d[2] * L * 0.15 * t]) })
/** Give the vertices written since `from` the swing of a leaf rooted at base: tip lags, root stays. */
function fixFlex(m, from, base, L, A, ph) { for (let i = from; i < m.n; i++) { const d = Math.hypot(m.posA[i * 3] - base[0], m.posA[i * 3 + 1] - base[1], m.posA[i * 3 + 2] - base[2]); m.bindA[i * 4 + 2] = A; m.skinA[i * 4 + 3] = clamp(d / L); m.bindA[i * 4 + 3] = ph - Math.floor(ph) } }

const plan = ctx => ctx.once('root', r => {
  const kind = r.weighted({ carrot: 3, beet: 2.5, radish: 2, onion: 2, coil: 1.5 })
  return { kind, top: { carrot: 'feather', beet: 'broad', radish: 'lobed', onion: 'tube', coil: r.pick(['fan', 'feather', 'broad']) }[kind], layout: r.weighted({ rows: 3, bed: 2, ring: 1 }), rings: r.range(14, 30), turns: r.range(2, 4.5), leaves: r.int(5, 8), spread: r.range(0.35, 0.8), droop: r.range(0.2, 0.9), bloom: r.chance(0.6), fanA: r.range(0, TAU) }
})

export function rootcrop(ctx, m) {
  const { rng, g, pal, height: H } = ctx, o = plan(ctx), n = Math.round(g.arms), Lr = H * g.deep * 0.6 * { carrot: 1, beet: 0.75, radish: 0.55, onion: 0.85, coil: 0.9 }[o.kind], gap = H * 0.32 * mix(0.8, 1.3, g.spread), spots = []
  for (let i = 0; i < n; i++) {
    if (o.layout === 'rows') { const rows = n > 7 ? 2 : 1, per = Math.ceil(n / rows), r = i % rows, k = Math.floor(i / rows); spots.push([(k - (per - 1) / 2) * gap + rng.range(-0.15, 0.15) * gap, 0, (r - (rows - 1) / 2) * gap * 1.6 + rng.range(-0.1, 0.1) * gap]) }
    else if (o.layout === 'ring') { const a = i / n * TAU, R = gap * n / TAU * 1.1; spots.push([Math.cos(a) * R, 0, Math.sin(a) * R]) }
    else { const a = i * GOLDEN, R = gap * 0.62 * Math.sqrt(i + 0.5); spots.push([Math.cos(a) * R, 0, Math.sin(a) * R]) }
  }
  const pulled = Math.max(1, Math.min(Math.floor(n / 3), rng.int(1, 3))), out = new Set(spots.map((p, i) => ({ i, k: Math.hypot(p[0], p[2]) + rng.range(0, gap) })).sort((a, b) => b.k - a.k).slice(0, pulled).map(e => e.i))
  spots.forEach((p, i) => {
    const size = rng.range(0.75, 1.15), L = Lr * size, s = { seed: i * 0.71 + 0.3, tone: rng.range(-0.08, 0.1), ph: i * 0.13, L, pulled: false }
    if (!out.has(i)) { const F = frame(p, norm([rng.range(-0.06, 0.06), 1, rng.range(-0.06, 0.06)])); rootBody(ctx, m, F, L, o, s); tops(ctx, m, F, H * size * 0.85, o, s); return }
    // The hole it came from: a soil lip round a lit hollow, seen from both sides so it does not vanish from below.
    const R = Math.max(L * 0.25, H * 0.05); m.at().bind(0, 0).flex(0)
    surface(m, ctx.k(24, 10), ctx.k(6, 4), (u, v) => { const a = u * TAU, r = R * (0.4 + v * 1.4), y = Math.sin(Math.PI * Math.min(1, v * 1.4)) * R * 0.35 * (1 + 0.3 * noise(Math.cos(a) * 3 + i, Math.sin(a) * 3, 0)) - (v < 0.3 ? (0.3 - v) * R * 0.8 : 0); return [p[0] + Math.cos(a) * r, Math.max(-R * 0.25, y), p[2] + Math.sin(a) * r] }, { loop: true, thin: true, paint: (u, v, q) => { const k = 0.08 + 0.05 * fbm(q[0] * 30, 0, q[2] * 30, 2); m.root(q, [0, 1, 0], false).skin(0.05, 0.1).ink([k * 1.2 + pal.base[0] * 0.3, k + pal.base[1] * 0.3, k * 0.8 + pal.base[2] * 0.3], 0.5 + 0.5 * v).glow(pal.glow, smooth(0.25, 0, v) * 0.9 * ctx.lit) } })
    // The plant itself, lying beside it with its root bared.
    const a = rng.range(0, TAU), dir = [Math.cos(a), 0.12, Math.sin(a)], r0 = BODY[o.kind] ? BODY[o.kind](0.3)[0] * L : L * 0.08, c = add(p, [Math.cos(a + 1.6) * R * 2.2, r0 * 0.95, Math.sin(a + 1.6) * R * 2.2]), F = frame(c, norm(dir), [0, 1, 0])
    F.x = norm(cross(F.y, [0, 1, 0])); F.z = cross(F.x, F.y)
    rootBody(ctx, m, F, L, o, { ...s, pulled: true }); tops(ctx, m, F, H * size * 0.7, o, { ...s, pulled: true })
  })
}
