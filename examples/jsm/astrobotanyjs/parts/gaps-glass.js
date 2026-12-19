// Glass plankton seen huge. Each form draws in its own frame (set by the caller with m.at(frame, size)), radius about 1,
// a clear shell with lit plastids inside. Setae and whips flex; shells hold still and ride the bind the caller set.
import { add, clamp, mix, mul, norm, smooth, TAU } from '../core/math.js'
import { cells } from '../core/noise.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'

const LENS = PROFILES.ball.map(([r, h]) => [r, h * 0.45])
/** A clear tube along pts; radius(t, a) should fall to 0 at both ends so it closes itself. */
export function glassTube(ctx, m, pts, radius, paint, sides = 10) {
  const fs = frames(pts), n = fs.length - 1
  return surface(m, ctx.sides(sides), n, (u, v) => { const f = fs[Math.round(v * n)], a = u * TAU, r = radius(f.t, a); return add(f.o, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))) }, { loop: true, glass: true, paint: (u, v, p) => paint(fs[Math.round(v * n)].t, u * TAU, p) })
}
const shell = (ctx, m, tone, rib = 0, edge = 0) => m.flex(0).skin(0.93 - rib * 0.4, 1, 0.45).ink(ctx.pal.discAt(clamp(tone + rib * 0.25 + edge * 0.2))).glow(ctx.pal.glow, clamp(rib * 0.1 + edge * 0.3) * ctx.lit)
const plast = (ctx, m, p, d, k, hot = false) => turned(m, p, d, k, LENS, { sides: ctx.sides(11), paint: v => m.flex(0).skin(0.6, 0.8).ink(hot ? ctx.pal.tip : ctx.pal.nubAt(0.2 + v * 0.6)).glow(hot ? ctx.pal.glow2 : ctx.pal.glow, (hot ? 0.95 : 0.35 + 0.45 * v) * ctx.lit) })
const capsule = t => Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)) ** 0.55
/** A strand of living stuff inside a cell, from a to b: what holds a plastid or a lit core in place inside the glass. */
const strand = (ctx, m, a, b, w = 0.014) => tube(m, [a, mul(add(a, b), 0.5), b], { sides: 3, cap: 'none', radius: () => w, paint: t => m.flex(0).skin(0.7, 0.6).ink(ctx.pal.threadAt(0.3 + 0.4 * t)).glow(ctx.pal.glow, 0.25 * ctx.lit) })
/** A thin hair that waves: setae, whips. */
const hair = (ctx, m, pts, w, ph, amp) => tube(m, pts, { sides: 3, cap: 'point', radius: t => w * (1 - t * 0.7), paint: t => m.flex(amp, t, ph).skin(0.7, 0.6).ink(ctx.pal.threadAt(t)).glow(ctx.pal.glow2, t ** 6 * 0.8 * ctx.lit) })
const bend = (p, d, L, curl, n = 8) => { const out = []; let q = p, e = d; for (let i = 0; i <= n; i++) { out.push(q); q = add(q, mul(e, L / n)); e = norm(add(e, curl)) } return out }

/** Rounded polygon radius round the angle a: n 0 is a circle. Corners swell into knobs. */
const poly = (a, n, round) => { if (!n) return 1; const s = TAU / n, w = ((a % s) + s) % s, d = Math.abs(w - s / 2) - s / 2; return (Math.cos(Math.PI / n) / Math.cos(w - Math.PI / n)) ** round * (1 + 0.16 * Math.exp(-d * d * 50)) }

export const GLASS = {
  /** A pillbox of glass, round or with three to five knobbed corners, its faces ribbed from the middle out and pricked with pores. */
  box(ctx, m, o, ph) {
    const n = o.corners, th = o.thick, R = n ? 1.05 : 1
    surface(m, ctx.k(64, 24), ctx.k(18, 8), (u, v) => { const a = u * TAU, b = v * Math.PI, sb = Math.sin(b), cb = Math.cos(b), r = sb ** 0.28 * R * poly(a, n, o.round), side = Math.sign(cb), face = smooth(0.15, 0.9, sb ** 0.28), y = side * Math.abs(cb) ** 0.5 * th * (1 + o.wave * 0.5 * Math.cos(a * 2) * face) + side * th * 0.16 * Math.abs(Math.cos(a * o.ribs / 2)) ** 3 * face * (1 - Math.abs(cb)) ** 0.2; return [Math.cos(a) * r, y, Math.sin(a) * r] }, {
      loop: true, glass: true, paint: (u, v) => { const a = u * TAU, sb = Math.sin(v * Math.PI), r = sb ** 0.28, rib = Math.abs(Math.cos(a * o.ribs / 2)) ** 6 * smooth(0.1, 0.8, r), pore = smooth(0.75, 0.95, Math.abs(Math.sin(a * o.ribs / 2)) * Math.abs(Math.sin(r * o.ribs * 0.45))); shell(ctx, m, 0.35 + r * 0.4 - pore * 0.2, rib, smooth(0.8, 1, sb)) },
    })
    for (let i = 0; i < o.plasts; i++) { const a = i / o.plasts * TAU + ph * 3, p = [Math.cos(a) * 0.52 * R, -th * 0.2, Math.sin(a) * 0.52 * R]; plast(ctx, m, p, [0, 1, 0], 0.18); strand(ctx, m, p, [0, -th * 0.2, 0]) }
    plast(ctx, m, [0, -th * 0.25, 0], [0, 1, 0], 0.16, true)
    // The heart hangs between the two faces of the box on strands.
    strand(ctx, m, [0, -th * 1.1, 0], [0, th * 1.1, 0], 0.02)
  },
  /** A colony of rods joined at their feet, spread like a star, each with a lit thread down it. */
  star(ctx, m, o, ph) {
    for (let i = 0; i < o.rays; i++) {
      const a = i / o.rays * TAU + Math.sin(i * 2.3) * 0.12, d = norm([Math.cos(a), Math.sin(i * 1.7 + ph * 6) * o.twist, Math.sin(a)]), side = norm([-d[2], 0, d[0]]), pts = Array.from({ length: 13 }, (_, j) => { const t = j / 12; return add(mul(d, 0.1 + t * 0.95), mul(side, Math.sin(t * Math.PI) * 0.06 * o.twist)) })
      glassTube(ctx, m, pts, t => 0.075 * capsule(t) * (1 + 0.9 * Math.exp(-t * t * 40)), (t, q) => shell(ctx, m, 0.3 + t * 0.5, Math.abs(Math.cos(q * 2)) ** 8, smooth(0.9, 1, t)), 9)
      tube(m, [[0, 0, 0], ...pts.slice(1, 12)], { sides: 4, radius: t => 0.024 * (1 - t * 0.4), paint: t => m.flex(0).skin(0.6, 0.7).ink(ctx.pal.nubAt(0.4 + t * 0.4)).glow(ctx.pal.glow, (0.5 + 0.4 * t) * ctx.lit) })
      plast(ctx, m, pts[3], d, 0.06, true)
    }
    // The hub where the rods meet at their feet.
    surface(m, ctx.k(14, 8), ctx.k(8, 5), (u, v) => { const a = u * TAU, b = v * Math.PI; return [Math.cos(a) * Math.sin(b) * 0.17, -Math.cos(b) * 0.13, Math.sin(a) * Math.sin(b) * 0.17] }, { loop: true, glass: true, paint: (u, v) => shell(ctx, m, 0.3 + v * 0.3, 0, 0) })
  },
  /** A lattice ball of glass round a lit heart, bristling with spines; a few great spines carry on past the rest. */
  sphere(ctx, m, o, ph) {
    const { rng, pal } = ctx
    surface(m, ctx.k(16, 10), ctx.k(10, 6), (u, v) => { const a = u * TAU, b = v * Math.PI; return [Math.cos(a) * Math.sin(b) * 0.33, -Math.cos(b) * 0.33, Math.sin(a) * Math.sin(b) * 0.33] }, { loop: true, paint: (u, v) => m.flex(0).skin(0.7, 0.8).ink(pal.tip).glow(pal.glow2, (0.6 + 0.35 * Math.sin(v * Math.PI)) * ctx.lit) })
    surface(m, ctx.k(40, 18), ctx.k(22, 10), (u, v) => { const a = u * TAU, b = v * Math.PI; return [Math.cos(a) * Math.sin(b) * 0.66, -Math.cos(b) * 0.66, Math.sin(a) * Math.sin(b) * 0.66] }, { loop: true, glass: true, paint: (u, v, p) => { const [f1, f2] = cells(p[0] * 6 + ph * 9, p[1] * 6, p[2] * 6), bar = 1 - smooth(0.04, 0.16, f2 - f1); shell(ctx, m, 0.4 + bar * 0.4, bar, 0) } })
    // The lit heart is held in the lattice by six strands.
    for (let i = 0; i < 6; i++) { const y = 1 - (i + 0.5) / 3, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996 + ph, d = [Math.cos(a) * r, y, Math.sin(a) * r]; strand(ctx, m, mul(d, 0.25), mul(d, 0.7), 0.018) }
    const n = ctx.count(o.spines) + 6
    for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), a = i * 2.39996 + ph, d = [Math.cos(a) * r, y, Math.sin(a) * r], big = i % Math.max(3, Math.round(n / 5)) === 0, L = big ? rng.range(1, 1.5) : rng.range(0.28, 0.5); turned(m, mul(d, 0.6), d, 0.03 * (big ? 1.4 : 1), [[1, 0], [0.45, L * 12], [0, L / (0.03 * (big ? 1.4 : 1))]], { sides: ctx.sides(4), paint: v => m.flex(big ? 0.12 : 0, v, ph + i * 0.01).skin(0.8, 0.9, 0.4).ink(pal.threadAt(0.2 + v * 0.8)).glow(pal.glow2, v ** 8 * (big ? 0.9 : 0.4) * ctx.lit) }) }
  },
  /** Barrel cells joined end to end in a curving chain, a pair of long waving setae at every joint. */
  chain(ctx, m, o, ph) {
    const { rng } = ctx, k = o.cells, L = 2.4, axis = t => [(t - 0.5) * L, Math.sin(t * Math.PI) * o.arc * 0.35, Math.sin(t * 5 + ph * 6) * 0.08]
    for (let i = 0; i < k; i++) {
      const t0 = i / k + 0.012, t1 = (i + 1) / k - 0.012, pts = Array.from({ length: 7 }, (_, j) => axis(mix(t0, t1, j / 6)))
      glassTube(ctx, m, pts, (t, a) => 0.26 * Math.min(1, Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 8)) * 1.15) * (1 + 0.05 * Math.abs(Math.cos(a * 6))), (t, a) => shell(ctx, m, 0.35 + t * 0.3, Math.abs(Math.cos(a * 6)) ** 10, 1 - smooth(0, 0.2, Math.min(t, 1 - t))), 12)
      plast(ctx, m, axis((t0 + t1) / 2), [1, 0.2, 0], 0.16, i % 2 === 0)
    }
    // A lit strand runs down the chain through every cell and holds their plastids; another ties its middle to the heart of
    // the form, where the colony's threads come in.
    tube(m, Array.from({ length: k * 4 + 1 }, (_, j) => axis(j / (k * 4))), { sides: 3, cap: 'none', radius: () => 0.025, paint: t => m.flex(0).skin(0.7, 0.6).ink(ctx.pal.threadAt(0.4)).glow(ctx.pal.glow, 0.3 * ctx.lit) })
    strand(ctx, m, [0, 0, 0], axis(0.5), 0.025)
    for (let i = 0; i <= k; i++) for (const s of [-1, 1]) { const p = axis(i / k), d = norm([rng.range(-0.3, 0.3), s * 0.5, s * rng.range(0.6, 1)]); hair(ctx, m, bend(p, d, rng.range(0.9, 1.5), [0.05, -0.04 * s, 0]), 0.02, ph + i * 0.07, 0.35) }
  },
  /** A crescent with two ridged green lobes, and at each horn a clear vacuole where a grain dances. */
  crescent(ctx, m, o, ph) {
    const th = o.arc, pts = Array.from({ length: 23 }, (_, j) => { const a = (j / 22 - 0.5) * 2 * th; return [Math.sin(a), 1 - Math.cos(a) - 0.4, 0] }), at = t => pts[Math.round(clamp(t) * 22)]
    glassTube(ctx, m, pts, t => 0.22 * Math.sin(Math.PI * t) ** 0.8 + 0.004, (t, a) => shell(ctx, m, 0.3 + Math.abs(t - 0.5), Math.abs(Math.cos(a * 4)) ** 10 * 0.5, smooth(0.42, 0.5, Math.abs(t - 0.5))), 12)
    for (const [a, b] of [[0.12, 0.47], [0.53, 0.88]]) tube(m, pts.slice(Math.round(a * 22), Math.round(b * 22) + 1), { sides: ctx.sides(8), radius: t => 0.14 * Math.sin(Math.PI * t) ** 0.7 + 0.01, section: q => 1 + 0.15 * Math.abs(Math.cos(q * 3)), paint: t => m.flex(0).skin(0.6, 0.7).ink(ctx.pal.leafAt(0.4 + t * 0.4)).glow(ctx.pal.glow, (0.3 + 0.4 * Math.sin(Math.PI * t)) * ctx.lit) })
    for (const t of [0.07, 0.93]) plast(ctx, m, at(t), [0, 1, 0], 0.05, true)
    // A strand from horn to horn through both lobes, tied across the waist to the wall.
    tube(m, pts.slice(1, 22), { sides: 3, cap: 'none', radius: () => 0.018, paint: t => m.flex(0).skin(0.7, 0.6).ink(ctx.pal.threadAt(0.4)).glow(ctx.pal.glow, 0.3 * ctx.lit) })
    strand(ctx, m, add(at(0.5), [0, 0, -0.25]), add(at(0.5), [0, 0, 0.25]), 0.018)
    strand(ctx, m, [0, 0, 0], at(0.5), 0.02)
  },
  /** A clear coil with a lit thread wound inside it. */
  spiral(ctx, m, o, ph) {
    const n = 60, pts = Array.from({ length: n + 1 }, (_, j) => { const t = j / n, a = t * o.turns * TAU + ph * 6; return [Math.cos(a) * 0.38, (t - 0.5) * 2.1, Math.sin(a) * 0.38] })
    glassTube(ctx, m, pts, t => 0.11 * Math.min(1, Math.sin(Math.PI * t) * 6), (t, a) => shell(ctx, m, 0.3 + t * 0.5, Math.abs(Math.sin(t * o.turns * 18)) ** 12, 0), 8)
    strand(ctx, m, pts[0], [0, -1.05, 0], 0.02); strand(ctx, m, [0, -1.05, 0], [0, 1.05, 0], 0.02); strand(ctx, m, [0, 1.05, 0], pts[n], 0.02) // the coil's own axis
    tube(m, pts, { sides: 4, cap: 'none', radius: () => 0.035, paint: t => m.flex(0).skin(0.6, 0.7).ink(ctx.pal.nubAt(0.3 + t * 0.5)).glow(t * 7 % 1 < 0.5 ? ctx.pal.glow : ctx.pal.glow2, 0.7 * ctx.lit) })
  },
  /** A grooved body with three horns, one up and two swept back, and a whip that trails from the groove. */
  horn(ctx, m, o, ph) {
    const { rng } = ctx
    surface(m, ctx.k(30, 14), ctx.k(18, 8), (u, v) => { const a = u * TAU, b = v * Math.PI, groove = 1 - 0.16 * Math.exp(-((b - 1.62 - 0.12 * Math.sin(a)) ** 2) * 60), r = Math.sin(b) * 0.42 * groove; return [Math.cos(a) * r, -Math.cos(b) * 0.45, Math.sin(a) * r * 0.8] }, { loop: true, glass: true, paint: (u, v) => { const b = v * Math.PI, g = Math.exp(-((b - 1.62) ** 2) * 60), plate = Math.abs(Math.sin(u * TAU * 3 + v * 7)) ** 14; shell(ctx, m, 0.35 + v * 0.3, plate * 0.6, g) } })
    const horn = (d, L, curl) => { const pts = bend(mul(d, 0.36), d, L, curl, 10); glassTube(ctx, m, pts, t => 0.1 * (1 - t) ** 0.8 * Math.min(1, t * 14 + 0.6) + 0.002, (t, a) => shell(ctx, m, 0.4 + t * 0.5, 0, smooth(0.85, 1, t)), 7) }
    horn([0, 1, 0], 1.2 * o.long, [0.015, 0, 0.01]); horn(norm([0.5, -1, 0.1]), 0.75 * o.long, [0.07, 0.02, 0]); horn(norm([-0.4, -1, -0.1]), 0.5 * o.long, [-0.06, 0.03, 0])
    for (let i = 0; i < o.plasts + 3; i++) { const p = mul(norm(rng.dir()), 0.2); plast(ctx, m, p, rng.dir(), 0.09, i === 0); strand(ctx, m, p, mul(norm(p), 0.47), 0.012) }
    hair(ctx, m, bend([0.38, -0.05, 0], [1, -0.2, 0.3], 1.1, [0, -0.06, 0.03], 10), 0.014, ph, 0.4)
  },
}
export const GLASS_KINDS = Object.keys(GLASS)
/** Shape options for one species of shell. */
export const glassOptions = r => ({ corners: r.pick([0, 0, 3, 3, 4, 5]), round: r.range(0.5, 0.9), thick: r.range(0.22, 0.38), ribs: r.int(18, 44), wave: r.chance(0.4) ? r.range(0.3, 1) : 0, plasts: r.int(4, 9), rays: r.int(5, 9), twist: r.range(0, 0.6), spines: r.int(18, 40), cells: r.int(4, 8), arc: r.range(0.8, 1.3), turns: r.range(3, 6.5), long: r.range(0.8, 1.3) })
