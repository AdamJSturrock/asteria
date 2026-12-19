// Snaptraps: rosettes of hinged jaw-leaves on winged stalks, teeth of light on every rim and a pulsing lure in every mouth.
import { add, clamp, cross, curve, dist, GOLDEN, mad, mix, mul, norm, rotate, smooth, sub, TAU } from '../core/math.js'
import { surface } from '../core/shapes.js'
import { aim, bilobe, lure, stalk } from './carnivore.js'

const UP = [0, 1, 0]
/** Hold one pivot for everything drawn next, in world space. */
export const hold = (m, p, axis = UP) => { m.at().root(p, axis); m.held = true; return m }

/** A low corm the leaves spring from: a dome sitting on the ground. */
export function corm(ctx, m, c, r, tall = 0.7) {
  const { pal } = ctx, k = ctx.rng.int(5, 9); m.at()
  surface(m, ctx.k(30, 12), ctx.k(8, 4), (u, v) => { const a = u * TAU, b = v * Math.PI / 2, q = r * Math.cos(b) * (1 + 0.07 * Math.sin(a * k) * (1 - v)); return [c[0] + Math.cos(a) * q, c[1] + Math.sin(b) * r * tall, c[2] + Math.sin(a) * q] }, { loop: true, paint: (u, v, p) => m.root([c[0], p[1], c[2]], UP, false).bind(0, 0).flex(0).skin(0.3, 0.45).ink(ctx.mark(pal.stemAt(0.04 + v * 0.3), p, 0.1), 0.45 + 0.45 * v).glow() })
}

export function snaptrap(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ rosette: 2, tower: 2, fountain: 2, scape: 2, colony: 1, crown: 2 })), vase = ctx.once('vase', r => r.chance(0.5))
  const o = ctx.once('trap', r => ({ long: r.range(1.5, 2.1), wide: r.range(0.75, 1.05), cup: r.range(0.08, 0.22), curl: r.range(0.04, 0.14), ruffle: r.chance(0.5) ? r.range(0.03, 0.08) : 0, waves: r.int(3, 7), th: r.range(0.06, 0.1), keel: r.range(0.03, 0.08), teeth: r.int(9, 16), tooth: r.range(0.45, 0.85), bend: r.range(0.35, 0.9), veins: r.int(9, 16), hairs: r.int(2, 4), seed: r.range(0, 99), lure: r.pick(['bulb', 'pearls', 'tuft', 'star']), wing: r.range(0.06, 0.1), tilt: r.range(0, 0.35) }))
  const a0 = rng.range(0, TAU)

  // Every trap keeps clear of the others and of every stalk but its own, so nothing rubs as they snap.
  const traps = [], stems = [], clear = (c, r, pts, w, reach = 0) => traps.every(t => dist(t.c, c) > t.r + r + (t.reach + reach) * 0.55) && stems.every(q => dist(q.p, c) > q.r + r) && pts.every(p => traps.every(t => dist(t.c, p) > t.r + w)) && c[1] > r * 0.25
  const keep = (pts, r) => pts.forEach((p, i) => i % 2 || stems.push({ p, r }))
  /** One jaw-leaf: a winged stalk from p0 heading out, rising by lift and bowing down by droop, and its trap. It shifts a little to find room, or is left out. */
  const leaf = (p0, out0, L0, { lift, droop, open, ph, flex0 = 0, mouth, size = 1, late = 0 }) => {
    for (let k = 0; k < 11; k++) {
      const turn = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.17, out = [out0[0] * Math.cos(turn) - out0[2] * Math.sin(turn), 0, out0[0] * Math.sin(turn) + out0[2] * Math.cos(turn)], L = L0 * (1 - k * 0.035), N = ctx.k(14, 6), ax = norm(cross(out, UP)), Lp = L * 0.58, w = L * o.wing, pts = []
      const lf = lift + (k % 2 ? 1 : -0.5) * Math.ceil(k / 2) * 0.08; let p = p0, d = norm(add(mul(out, Math.cos(lf)), mul(UP, Math.sin(lf))))
      for (let i = 0; i <= N; i++) { pts.push(p); p = mad(p, d, Lp / N); d = rotate(d, ax, -droop / N * mix(0.5 + i / N, 3 * (i / N) ** 2, late)); if (p[1] < w * 1.5 && d[1] < 0.15) d = norm([d[0], 0.15, d[2]]) }
      const e = pts[N], R = L * 0.5 / o.long * size * g.tipSize, Lt = R * o.long; let de = norm(sub(pts[N], pts[N - 1]))
      if (e[1] + de[1] * Lt < Lt * 0.3) de = norm([de[0], (Lt * 0.3 - e[1]) / Lt, de[2]])
      const f = aim(e, de, mouth ?? norm(add(UP, mul(out, o.tilt)))), c = add(mad(e, de, Lt * 0.5), mul(f.y, R * 0.2)), r = Lt * 0.44 + R * o.tooth * 0.3, reach = R * o.tooth * 0.6
      if (!clear(c, r, pts.slice(Math.round(N * 0.3)), w, reach)) { if (k < 10) continue; return }
      stalk(ctx, m, pts, { sides: 10, flat: 0.26, phase: ph, flex: t => flex0 + t * 0.22, r: t => w * (0.16 + 0.84 * smooth(0, 0.3, t) * (1 - 0.97 * smooth(0.68, 1, t))), color: (t, a) => pal.leafAt(0.1 + t * 0.4).map(c => c * (0.62 + 0.38 * clamp(Math.sin(a) + 0.4))), glow: (t, a) => [pal.glow, (1 - smooth(0, 0.12, Math.abs(Math.cos(a)))) * (Math.sin(a) > 0 ? 0.3 : 0) * t] })
      m.at(f, R); bilobe(ctx, m, o, mix(0.1, 1.05, open), { ph, bait: open > 0.3 ? o.lure : null }); m.at()
      traps.push({ c, r, reach }); keep(pts.slice(Math.round(N * 0.35), Math.round(N * 0.8)), w); return
    }
  }
  /** A rosette round c: young closed traps in the middle, the old wide open ones outside. */
  const rosette = (c, n, L0, r0, ph0 = 0, flex0 = 0) => {
    corm(ctx, m, c, r0)
    for (let i = n - 1; i >= 0; i--) { // the big old leaves claim their room first
      const q = (i + 1) / n, a = a0 + i * GOLDEN + ph0 * 9, out = [Math.cos(a), 0, Math.sin(a)], young = q < 0.28
      // A vase rosette stands its jaws up round the middle and turns their mouths in; a flat one lays them out like a star.
      leaf(add(c, [out[0] * r0 * 0.35, r0 * 0.45, out[2] * r0 * 0.35]), out, L0 * mix(0.42, 1, q ** 0.7) * rng.range(0.88, 1.1) * (vase ? 0.85 : 1) * (i % 3 === 1 ? 0.72 : 1), { lift: young ? rng.range(0.9, 1.2) : vase ? mix(1.25, 0.95, q) : mix(0.75, 0.3, q) * (1.25 - g.spread * 0.45), droop: young ? 0.2 : vase ? mix(0.1, 0.5, q) * g.spread : mix(0.3, 0.9, q) * g.spread, open: young ? rng.range(0, 0.2) : rng.range(0.5, 1), ph: ph0 + i / n, flex0, mouth: vase && !young ? norm(add(UP, mul(out, 0.45))) : undefined })
    }
  }

  if (plan === 'rosette') rosette([0, 0, 0], Math.round(g.arms), H * 0.8, H * 0.08)
  else if (plan === 'colony') {
    const k = rng.int(3, 5), spots = [[0, 0, 0]]
    for (let i = 1; i < k; i++) { const a = a0 + i * TAU / (k - 1) + rng.range(-0.4, 0.4), q = H * rng.range(1, 1.3); spots.push([Math.cos(a) * q, 0, Math.sin(a) * q]) }
    spots.forEach((c, i) => {
      rosette(c, Math.max(5, Math.round(g.arms * (i ? 0.6 : 0.9))), H * (i ? rng.range(0.55, 0.75) : 0.9), H * (i ? 0.05 : 0.07), i * 0.37)
      if (i) { const mid = add(mul(add(c, spots[0]), 0.5), [rng.range(-1, 1) * H * 0.2, 0, rng.range(-1, 1) * H * 0.2]), path = curve([[spots[0][0], H * 0.02, spots[0][2]], [mid[0], H * 0.03, mid[2]], [c[0], H * 0.02, c[2]]], ctx.k(16, 8)); stalk(ctx, m, path, { r: t => H * 0.012 * (1 - 0.3 * Math.sin(Math.PI * t)), flex: () => 0, color: t => pal.stemAt(0.1 + 0.15 * Math.sin(Math.PI * t)), sides: 7 }) }
    })
  } else if (plan === 'fountain') {
    const n = Math.round(g.arms * 0.8), r0 = H * 0.07; corm(ctx, m, [0, 0, 0], r0, 1)
    for (let i = 0; i < n; i++) { const a = a0 + i * GOLDEN, out = [Math.cos(a), 0, Math.sin(a)], q = (i + 1) / n, lf = rng.range(1.05, 1.3); leaf([out[0] * r0 * 0.3, r0 * 0.7, out[2] * r0 * 0.3], out, H * mix(1.2, 1.6, q) * rng.range(0.9, 1.1), { lift: lf, droop: lf + mix(0.3, 0.9, g.spread) * rng.range(0.8, 1.2), late: 0.85, open: rng.range(0.5, 1), ph: i / n, mouth: norm(add(out, [0, 0.25, 0])) }) }
    rosette([0, r0 * 0.6, 0], 3, H * 0.3, r0 * 0.5)
  } else if (plan === 'tower') {
    // A stout column, traps in a spiral all the way up: long and drooping below, short and upright above.
    const top = H * 0.62, lean = mul([Math.cos(a0), 0, Math.sin(a0)], H * 0.12 * g.lean), stem = curve([[0, 0, 0], [lean[0] * 0.2, top * 0.35, lean[2] * 0.2], [lean[0] * 0.6, top * 0.7, lean[2] * 0.6], [lean[0], top, lean[2]]], ctx.k(22, 10)), r0 = H * 0.045
    keep(stem, r0 * 1.3); stalk(ctx, m, stem, { r: t => r0 * (1.25 - 0.55 * t) * (1 + 0.5 * Math.exp(-t * 12)) * (1 + 0.06 * Math.sin(t * 70)), flex: t => t * 0.5, sides: 14, color: (t, a) => pal.stemAt(0.08 + t * 0.6).map(c => c * (0.8 + 0.2 * Math.sin(t * 70))), skin: [0.25, 0.4] })
    const n = Math.round(g.arms * 1.6)
    for (let i = 0; i < n; i++) { const t = mix(0.12, 0.92, i / n), s = stem[Math.round(t * (stem.length - 1))], a = a0 + i * GOLDEN, out = [Math.cos(a), 0, Math.sin(a)], rr = r0 * (1.25 - 0.55 * t); leaf(add(s, mul(out, rr * 0.5)), out, H * mix(0.62, 0.3, t) * rng.range(0.9, 1.1), { lift: mix(-0.15, 0.85, t), droop: mix(0.9, 0.25, t), open: rng.range(0.35, 1), ph: t * 0.3, flex0: t * 0.5 }) }
    const s = stem[stem.length - 1]; for (let i = 0; i < 4; i++) { const a = a0 + i * GOLDEN, out = [Math.cos(a), 0, Math.sin(a)]; leaf(add(s, mul(out, r0 * 0.2)), out, H * 0.2, { lift: 1.25, droop: 0.15, open: rng.range(0, 0.15), ph: 0.3, flex0: 0.5 }) }
  } else if (plan === 'crown') {
    // A bare trunk with a crown of arching jaw-leaves, the traps hung out round it like lamps.
    const top = H * 0.55, r0 = H * 0.04, bend = mul([Math.cos(a0), 0, Math.sin(a0)], H * 0.15 * g.lean), stem = curve([[0, 0, 0], [bend[0] * 0.5, top * 0.4, bend[2] * 0.5], [bend[0], top * 0.8, bend[2]], [bend[0] * 0.8, top, bend[2] * 0.8]], ctx.k(22, 10)), rings = rng.range(25, 45)
    keep(stem, r0 * 1.2); stalk(ctx, m, stem, { r: t => r0 * (1.2 - 0.4 * t) * (1 + 0.8 * Math.exp(-t * 14)) * (1 + 0.1 * smooth(0.3, 1, Math.sin(t * rings))), flex: t => t * 0.45, sides: 14, color: t => pal.stemAt(0.05 + t * 0.5).map(c => c * (0.7 + 0.3 * smooth(0.3, 1, Math.sin(t * rings)))), skin: [0.2, 0.35] })
    const s = stem[stem.length - 1], n = Math.round(g.arms)
    for (let i = 0; i < n; i++) { const a = a0 + i * GOLDEN, out = [Math.cos(a), 0, Math.sin(a)]; leaf(add(s, mul(out, r0 * 0.4)), out, H * rng.range(0.55, 0.75), { lift: rng.range(0.6, 1.1), droop: rng.range(1.6, 2.4) * g.spread + 0.6, late: 0.7, open: rng.range(0.5, 1), ph: 0.45 + i * 0.05, flex0: 0.45, mouth: norm(add(out, [0, 0.4, 0])) }) }
    for (let i = 0; i < 4; i++) { const a = a0 + i * GOLDEN + 1, out = [Math.cos(a), 0, Math.sin(a)]; leaf(add(s, mul(out, r0 * 0.2)), out, H * 0.22, { lift: 1.3, droop: 0.1, open: rng.range(0, 0.15), ph: 0.45, flex0: 0.45 }) }
  } else { // scape: a rosette below and tall stalks of glowing decoys above it, out of reach of the jaws
    const k = rng.int(1, 3), paths = []
    for (let j = 0; j < k; j++) {
      const a = a0 + j * TAU / k + rng.range(-0.3, 0.3), h = H * rng.range(0.8, 1) * (1 - j * 0.12), sway = [Math.cos(a) * H * 0.14, 0, Math.sin(a) * H * 0.14]
      paths.push({ a, path: curve([[0, H * 0.02, 0], [sway[0] * 0.3, h * 0.35, sway[2] * 0.3], [-sway[0] * 0.1, h * 0.7, -sway[2] * 0.1], [sway[0] * (k > 1 ? 1.3 : 0.4), h, sway[2] * (k > 1 ? 1.3 : 0.4)]], ctx.k(24, 10)) }); keep(paths[j].path, H * 0.02)
    }
    rosette([0, 0, 0], Math.round(g.arms * 0.8), H * 0.5, H * 0.06)
    paths.forEach(({ a, path }, j) => {
      stalk(ctx, m, path, { r: t => H * 0.011 * (1.3 - t * 0.6), flex: t => t, phase: j * 0.3, sides: 8, color: t => pal.stemAt(0.15 + t * 0.7) })
      const tip = path[path.length - 1], n = rng.int(7, 12), s = H * 0.034; hold(m, tip).bind(1, j * 0.3)
      for (let i = 0; i < n; i++) { const b = i * GOLDEN + a, d = norm([Math.cos(b) * 0.9, 0.6 + (i % 3) * 0.25, Math.sin(b) * 0.9]); lure(ctx, m, tip, d, s * rng.range(0.8, 1.2), i % 2 ? 'bulb' : o.lure === 'bulb' ? 'tuft' : o.lure, t => m.flex(s * 1.2, t, j * 0.3 + i * 0.07), 1.4) }
      m.held = false; m.at()
    })
  }
}
