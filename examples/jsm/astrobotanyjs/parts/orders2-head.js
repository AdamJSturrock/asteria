// Fractalheads: a head made of smaller heads made of smaller heads, every level wound on the same golden spiral.
import { add, clamp, cross, dot, frame, GOLDEN, mad, mix, mul, norm, smooth, sub, TAU } from '../core/math.js'
import { curve } from '../core/math.js'
import { surface } from '../core/shapes.js'
import { limbTube } from './stems.js'
import { ride } from './ride.js'
import { arcPts, around, blade, hold, limbOf, mixc, onRing, shade } from './orders2.js'

const UP = [0, 1, 0], CORE = 0.96
export const headLook = r => ({ hand: r.sign(), turn: r.chance(0.5) ? -1 : 1, lift: r.range(0.22, 0.5), tall: r.range(1.25, 1.75), size: r.range(0.95, 1.12), lattice: r.pick([[2, 3], [3, 5], [3, 5]]), wrap: r.range(0.45, 0.8), arms: r.int(1, 2), point: r.range(0.88, 1.04), lamps: r.pick([5, 8, 8, 13]), pale: r.range(0.25, 0.6) })

/** The last level: a cone whose skin is a lattice of spiral bumps, the next level down, too small to be anything but texture. */
function bud(ctx, m, F, R, h, bulge, o, tone, lamp, shut) {
  const pal = ctx.pal, [p1, p2] = o.lattice, s = R / Math.hypot(R, h), w = o.wrap / s, b0 = Math.max(bulge, 0.8)
  const look = (u, v) => { const a = u * TAU, rho = Math.log((1 - v) * 0.85 + 0.15); return ((1 + Math.cos(p1 * a + p2 * w * rho)) * (1 + Math.cos(p2 * a - p1 * w * rho)) / 4) ** 1.5 }
  const foot = pal.backAt(0.2 + tone * 0.35), mid = pal.discAt(0.55 + tone * 0.3), tip = pal.nubAt(0.55 + o.pale * 0.6)
  surface(m, ctx.k(13, 6), ctx.k(9, 4), (u, v) => { const q = 1 - v, b = look(u, v) * Math.min(1, q * 2.5); return onRing(F, R * q ** b0 * (1 + 0.17 * b), h * v + b * R * 0.05, u * TAU) }, {
    loop: true, paint: (u, v) => { const b = look(u, v), k = clamp(v + b * 0.2); m.ink(k < 0.65 ? mixc(foot, mid, k / 0.65) : mixc(mid, tip, (k - 0.65) / 0.35), 0.45 + 0.55 * v).glow(pal.glow2, (lamp ? smooth(0.5, 1, v) : smooth(0.85, 1, v) * 0.22) * ctx.lit) },
  })
  // The bud capping the tip of the cone below has its foot shut, so it closes round that tip instead of standing open over it.
  if (shut) surface(m, ctx.k(13, 6), 2, (u, v) => { const b = look(u, 0); return onRing(F, R * (1 + 0.17 * b) * (1 - v), b * R * 0.05 * (1 - v) - R * 0.15 * Math.sin(v * Math.PI / 2), u * TAU) }, { loop: true, flip: true, paint: () => m.ink(foot, 0.45).glow() })
}

/** One floret on frame F, base radius R: a dark core under a golden spiral of smaller florets that shrink towards the apex as the whole does. */
function floret(ctx, m, F, R, tall, kidTall, bulge, counts, level, o, tone, lamp, shut = false) {
  const h = R * tall, pal = ctx.pal, n = counts[level]
  if (!n) return bud(ctx, m, F, R, h, bulge, o, tone, lamp, shut)
  // The core fills the cone the florets stand on, so each floret is sunk in it, up to the apex.
  surface(m, ctx.k(level ? 12 : 22, 6), ctx.k(level ? 6 : 12, 4), (u, v) => onRing(F, R * CORE * (1 - v) ** bulge, h * CORE * v, u * TAU), {
    loop: true, paint: (u, v) => m.ink(shade(pal.backAt(0.1 + tone * 0.3 + v * 0.2), 0.5 + level * 0.15), 0.3 + 0.3 * v).glow(pal.glow, ctx.veins * 0.25 * ctx.lit),
  })
  // Conformal spacing: each floret is the same fraction of the radius it sits at, so every level packs like the one above.
  // The count is fixed, so the spiral stops where it has run out and one apex floret closes the top.
  // Sunk past the parent's flat facets as well as its curve, so no floret stands off a coarse parent.
  const sag = 1 - Math.cos(Math.PI / ctx.k(level ? 12 : 22, 6)) + 0.6 / ctx.k(level ? 6 : 12, 4) ** 2
  const s = R / Math.hypot(R, h), kap = o.size * (level ? 0.52 : 0.46), lam = 0.45 * kap * kap * s, rmin = Math.min(0.55, Math.exp(-n * lam)), a0 = ctx.rng.range(0, TAU), hand = o.hand * (level % 2 && o.turn < 0 ? -1 : 1), j0 = ctx.rng.int(0, o.lamps - 1)
  for (let i = 0; i <= n; i++) {
    const top = i === n, rr = top ? rmin * 0.35 : 0.97 * Math.exp(-i * lam), q = rr ** (1 / bulge), v = 1 - q, a = a0 + i * GOLDEN * hand
    const nr = h, ny = R * bulge * q ** (bulge - 1), l = Math.hypot(nr, ny), rad = around(F, a), nW = norm(add(mul(rad, nr / l), mul(F.y, ny / l)))
    const ax = top ? F.y : norm(add(mul(nW, 1 - o.lift), mul(F.y, o.lift))), k = top ? R * rmin * 1.05 : kap * R * rr
    floret(ctx, m, frame(mad(onRing(F, R * rr, h * v, a), nW, -k * 0.22 - sag * R * rr), ax, rad), k, kidTall * ctx.rng.range(0.92, 1.08), kidTall, Math.max(bulge, o.point), counts, level + 1, o, mix(tone, v, 0.55), (lamp || level === counts.length - 1) && i % o.lamps === j0, top)
  }
}

/**
 * One motion over a head and whatever clings to it, by place: how far it may drift, how far along it is, its rhythm. The rhythm winds
 * round the head in its spiral arms and wraps behind it (a = ±π), where the drift fades so the wrap cannot tear it. extra: more drift
 * for what stands out past the head's flank (its leaves), so their tips still stream while the parts pressed to the head move with it.
 */
const field = (F, R, h, o, ph, extra = 0) => p => {
  const d = sub(p, F.o), y = dot(d, F.y), x = dot(d, F.x), z = dot(d, F.z), r = Math.hypot(x, z), a = Math.atan2(z, x), al = clamp(r / R * 0.45 + y / h * 0.55)
  const past = extra ? smooth(0, R * 0.6, r - R * Math.sqrt(1 - clamp(y / h))) : 0
  return [(R * 0.07 + extra * past) * smooth(0, 0.8, Math.PI - Math.abs(a)), al, a / TAU * o.arms + al * 0.6 + ph]
}
/** Make vertices from..to one body: one pivot (o, axis), one stem rhythm, and the drift field rule. */
function join(m, from, to, rule, o, axis, flex, ph) {
  for (let i = from; i < to; i++) {
    const r = rule([m.posA[i * 3], m.posA[i * 3 + 1], m.posA[i * 3 + 2]])
    m.bindA[i * 4] = flex; m.bindA[i * 4 + 1] = ph; m.bindA[i * 4 + 2] = r[0]; m.skinA[i * 4 + 3] = r[1]; m.bindA[i * 4 + 3] = r[2] - Math.floor(r[2])
    m.rootA.set([...o, ...axis, 1], i * 7)
  }
}

/** A whole head: draws its florets, closes its underside round the stalk, then gives them one motion so the head beats as one body
 *  while light runs round its spirals. Its leaves (hd.leaves, a range of vertices drawn earlier) join that body. */
function head(ctx, m, hd, o, bulge, budget) {
  const { F, R, tall, kidTall, flex, ph } = hd, s0 = 1 / Math.hypot(1, tall), want = Math.log(14) / (0.45 * 0.46 * 0.46 * o.size * o.size * s0), n0 = clamp(Math.round(want), 5, 90), n1 = clamp(Math.round(budget / n0) - 1, 0, 21), counts = n1 >= 4 ? [n0, n1] : [n0], h = R * tall, pal = ctx.pal
  m.at().anchor(F.o, F.y).bind(flex, ph).flex(0).skin(0.45, 0.55, 0.05)
  ride(m, field(F, R, h, o, ph), () => {
    floret(ctx, m, F, R, tall, kidTall, bulge, counts, 0, o, 0, false)
    // Under the head its flesh gathers into the stalk, so from below it is closed and the stalk goes into it.
    const neck = hd.neck * 0.8, fl = hd.flutes
    surface(m, ctx.k(22, 6), ctx.k(5, 3), (u, v) => onRing(F, mix(R * CORE, neck, v ** 0.55) * (1 + 0.06 * Math.cos(u * TAU * fl) * (1 - v)), -R * 0.32 * v ** 1.6, u * TAU), { loop: true, flip: true, paint: (u, v) => m.ink(shade(mixc(pal.backAt(0.15), pal.stemAt(0.85), smooth(0.2, 1, v)), 0.55 + 0.25 * v + 0.15 * Math.cos(u * TAU * fl)), 0.35 + 0.4 * v).glow(pal.glow, ctx.veins * 0.2 * ctx.lit) })
  })
  if (hd.leaves) join(m, ...hd.leaves, field(F, R, h, o, ph, hd.leafDrift), F.o, F.y, flex, ph)
}

/** A fleshy ruff leaf: pale midrib, wavy rim, curling back at the tip. */
function ruff(ctx, m, base, out, L, W, { rise = 1, curl = -0.9, flex0 = 0.05, ph = 0, ruffle = 0.12 } = {}) {
  const side = norm(cross(out, UP)), d0 = norm(add(mul(out, Math.cos(rise)), mul(UP, Math.sin(rise)))), pts = arcPts(base, d0, L, ctx.k(12, 6), { axis: side, turn: -curl }), pal = ctx.pal
  m.at().root(base, d0).bind(flex0, ph)
  blade(ctx, m, pts, norm(add(mul(out, -1), mul(UP, 0.4))), v => W * Math.sin(Math.PI * Math.min(1, 0.05 + v * 0.98)) ** 0.6 * (1 - 0.3 * v), {
    ruffle, waves: 4 + ctx.rng.int(0, 3), cup: 0.25, veins: 8, glow: 0.45, flex: L * 0.16, phase: ph, soft: 0.6,
    ink: (v, e) => mixc(mixc(pal.leafAt(clamp(0.08 + v * 0.55 + e * 0.15)), pal.rim, (1 - smooth(0, 0.07, e)) * 0.55), pal.base, (1 - v) ** 4 * 0.5),
  })
}

export function fractalhead(ctx, m) {
  const from = m.n, { rng, g, height: H } = ctx, o = ctx.once('look', headLook), plan = ctx.once('plan', r => r.weighted({ dome: 3, spire: 3, candelabra: 3, helix: 3 })), bulge = mix(0.48, 1.02, g.cone), heads = [], a0 = rng.range(0, TAU)
  const fl = ctx.once('flute', r => ({ n: r.int(5, 9), tw: r.range(2, 7) * r.sign(), deep: r.range(0.08, 0.18) }))
  const stalk = (pts, r0, r1, f0, f1, ph) => { m.skin(0.35, 0.5); limbTube(ctx, m, limbOf(curve(pts, ctx.k(14, 6)), { r0, r1, f0, f1, ph, flare: f0 ? 0 : 0.7 }), { sides: 16, dense: 3, section: (a, t) => 1 + fl.deep * Math.cos(a * fl.n + t * fl.tw), color: (t, T, a) => shade(mixc(ctx.pal.stemAt(T), ctx.pal.top, 0.5 + 0.5 * Math.cos(a * fl.n + t * fl.tw)), 0.75 + 0.3 * Math.cos(a * fl.n + t * fl.tw)) }) }
  // Heads on their own stalks beat on their own, so a head may not touch one placed before it: it shrinks until it clears. Each is
  // judged as a stack of balls up its axis, wide enough for its florets.
  const balls = (hd, s) => [0, 0.3, 0.6, 0.85].map(t => [mad(hd.F.o, hd.F.y, hd.R * s * hd.tall * t), hd.R * s * (1.25 * (1 - t) ** 0.75 + 0.12)])
  const clash = (hd, s) => heads.some(e => balls(e, 1).some(([c, r]) => balls(hd, s).some(([q, k]) => Math.hypot(...sub(c, q)) < r + k + H * 0.01)))
  const fit = hd => { let s = 1; while (s > 0.45 && clash(hd, s)) s *= 0.92; hd.R *= s; heads.push(hd); return hd }
  // The rosette at the foot is held by the stem: inside it the leaves' bases are its flesh, beyond it they beat about its skin.
  const rosette = (...a) => { const lf = m.n; leaves(...a); hold(m, lf, frame([0, 0, 0], UP), H * 0.06, H * 0.05, p => [[0, p[1], 0], UP]) }
  const leaves = (n, at, L, W, rise, curl, f0 = 0.02) => { for (let i = 0; i < n; i++) { const a = a0 + i * GOLDEN * 1.0 + rng.range(-0.2, 0.2), out = [Math.cos(a), 0, Math.sin(a)], p = typeof at === 'function' ? at(i, a) : at; ruff(ctx, m, mad(p, out, H * 0.02), out, L * rng.range(0.8, 1.15), W * rng.range(0.85, 1.1), { rise: rise * rng.range(0.85, 1.12), curl: curl * rng.range(0.8, 1.2), flex0: f0, ph: i / n }) } }
  if (plan === 'dome') {
    const top = [Math.cos(a0) * H * 0.03, H * 0.3, Math.sin(a0) * H * 0.03], R = H * 0.4
    stalk([[0, 0, 0], [0, H * 0.15, 0], top], H * 0.085, H * 0.11, 0, 0.35, 0.1)
    heads.push({ F: frame(mad(top, UP, -R * 0.05), UP), R, tall: o.tall * 0.78, kidTall: o.tall, flex: 0.35, ph: 0.1, neck: H * 0.11 })
    leaves(rng.int(7, 11), (i, a) => [Math.cos(a) * H * 0.06, H * rng.range(0.03, 0.2), Math.sin(a) * H * 0.06], H * 0.7, H * 0.2, 1.2, 1.1, 0.1)
  } else if (plan === 'spire') {
    const n = rng.int(1, 3)
    for (let i = 0; i < n; i++) {
      const k = i ? rng.range(0.45, 0.7) : 1, a = a0 + i * 2.4, off = i ? H * 0.2 : 0, base = [Math.cos(a) * off, H * 0.06, Math.sin(a) * off], tall = rng.range(2.5, 3.3), R = H * 0.8 * k / tall, ax = norm([Math.cos(a) * (i ? 0.4 : 0.08), 1, Math.sin(a) * (i ? 0.4 : 0.08)])
      stalk([[base[0] * 0.6, 0, base[2] * 0.6], base, mad(base, ax, H * 0.04)], R * 0.42, R * 0.5, 0, 0.12, i * 0.3)
      heads.push({ F: frame(mad(base, ax, H * 0.03), ax), R, tall, kidTall: o.tall, flex: 0.15, ph: i * 0.3, neck: R * 0.5 })
    }
    leaves(rng.int(6, 9), [0, H * 0.02, 0], H * 0.45, H * 0.15, 0.5, 0.9)
  } else if (plan === 'candelabra') {
    const n = clamp(Math.round(g.heads / 2), 3, 6), fork = [Math.cos(a0) * H * 0.03, H * 0.24, Math.sin(a0) * H * 0.03]
    stalk([[0, 0, 0], [0, H * 0.12, 0], fork], H * 0.05, H * 0.036, 0, 0.3, 0)
    const arm = (from, a, reach, y, R, f0, ph, depth) => {
      const out = [Math.cos(a), 0, Math.sin(a)], end = add(mad([0, y, 0], out, reach), [fork[0], 0, fork[2]]), mid = add(mad(from, out, reach * 0.55), [0, (y - from[1]) * 0.25, 0])
      stalk([from, mid, mad(end, UP, -(y - from[1]) * 0.3), end], H * 0.026 * (depth ? 0.7 : 1), H * 0.016 * (depth ? 0.7 : 1), f0, f0 + 0.35, ph)
      const hd = fit({ F: frame(end, norm(add(UP, mul(out, 0.3)))), R, tall: o.tall * mix(0.7, 1.15, g.cone), kidTall: o.tall, flex: f0 + 0.35, ph, neck: H * 0.016 * (depth ? 0.7 : 1) }), r = hd.R, lf = m.n
      leaves(2, () => mad(end, UP, -r * 0.4), r * 1.6, r * 0.5, 0.3, 0.7, f0 + 0.3); hd.leaves = [lf, m.n]; hd.leafDrift = r * 0.25
      if (!depth && rng.chance(0.55)) { const t = rng.range(0.45, 0.7), p = add(mad(from, out, reach * t * 0.8), [0, (y - from[1]) * t * 0.6, 0]); arm(p, a + rng.sign() * rng.range(0.5, 0.9), reach * 0.55, mix(p[1], y, 0.6), R * 0.6, f0 + 0.2, ph + 0.13, 1) }
    }
    for (let i = 0; i < n; i++) arm(fork, a0 + i / n * TAU + rng.range(-0.3, 0.3), H * rng.range(0.14, 0.32), H * rng.range(0.52, 0.85), H * rng.range(0.09, 0.14), 0.3, i / n, 0)
    rosette(rng.int(4, 7), [0, H * 0.02, 0], H * 0.32, H * 0.1, 0.6, 0.9)
  } else {
    const top = [Math.cos(a0) * H * 0.05, H * 0.82, Math.sin(a0) * H * 0.05], col = t => [top[0] * t * t, top[1] * t, top[2] * t * t], n = clamp(Math.round(g.heads * 0.75), 5, 9)
    stalk([col(0), col(0.35), col(0.7), col(1)], H * 0.05, H * 0.018, 0, 0.8, 0)
    for (let i = 0; i < n; i++) {
      const t = mix(0.14, 0.86, (i + 0.5) / n), a = a0 + i * GOLDEN * o.hand, out = [Math.cos(a), 0, Math.sin(a)], R = H * 0.15 * (1 - t * 0.45), p = col(t), ax = norm(add(mul(out, 1.5 - t * 0.7), UP))
      // A head that would touch one below it first reaches further out on its stalk, and only then shrinks.
      let L = H * mix(0.24, 0.1, t), end, hd
      for (let k = 0; k < 5; k++, L *= 1.15) { end = add(mad(p, out, L * 0.9), [0, L * 0.45, 0]); hd = { F: frame(end, ax), R, tall: o.tall * mix(0.75, 1.1, g.cone), kidTall: o.tall, flex: t * 0.8 + 0.15, ph: i / n, neck: H * 0.015 * (1 - t * 0.5) }; if (!clash(hd, 1)) break }
      stalk([p, add(mad(p, out, L * 0.45), [0, L * 0.05, 0]), end], H * 0.022 * (1 - t * 0.5), H * 0.015 * (1 - t * 0.5), t * 0.8, t * 0.8 + 0.15, i / n)
      fit(hd); const r = hd.R, lf = m.n
      leaves(1, () => end, r * 1.3, r * 0.45, 0.2, 0.6, t * 0.8 + 0.1); hd.leaves = [lf, m.n]; hd.leafDrift = r * 0.2
    }
    fit({ F: frame(col(1), UP), R: H * 0.07, tall: o.tall * 1.3, kidTall: o.tall, flex: 0.9, ph: 0.5, neck: H * 0.018 })
    rosette(rng.int(5, 7), [0, H * 0.02, 0], H * 0.34, H * 0.1, 0.6, 0.9)
  }
  const total = 770 * Math.max(0.2, Math.sqrt(ctx.detail)) * g.florets, sum = heads.reduce((s, h) => s + h.R * h.R * h.tall, 0)
  for (const hd of heads) head(ctx, m, { ...hd, flutes: fl.n }, o, bulge, total * hd.R * hd.R * hd.tall / sum)
  // A dome or a spire is one animal: its heads crowd together and its leaves wrap them, so stalk, heads and leaves are one body that beats
  // from the ground up, and one field of drift lies over all of it.
  if (plan === 'dome' || plan === 'spire') { const hd = heads[0]; join(m, from, m.n, field(hd.F, hd.R, hd.R * hd.tall, o, hd.ph, H * (plan === 'dome' ? 0.11 : 0.07)), [0, 0, 0], UP, 0.1, 0) }
  m.at()
}
