// Veilcages: netted fruit bodies, lace skirts and the eggs they burst from.
import { add, clamp, cross, dist, dot, frame, GOLDEN, len, mad, mix, mul, norm, perp, smooth, steer, sub, TAU } from '../core/math.js'
import { curve } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { cells, fbm, noise } from '../core/noise.js'
import { ramp, tune } from '../core/color.js'
import { implicit, limbField } from '../core/implicit.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS } from './stems.js'
import { ORGANS } from './organs.js'
import { crumbs, glue, hold, holder, honey, lathe, out, path, planter, shade, UP, volva } from './rot.js'

/** Colours shared by every part of one veilcage. */
export const cageColours = ctx => ctx.once('cage-colours', rng => {
  const p = ctx.pal, pale = rng.chance(0.5)
  return {
    net: ramp([tune(p.disc, -0.28, 1.25), tune(p.disc, -0.05, 1.2), p.disc, tune(p.rim, 0.02, 1.2)]),
    gleba: ramp([tune(p.base, -0.02, 0.8), tune(p.stem, -0.12, 0.7), tune(p.top, -0.1, 0.8)]),
    stalk: pale ? ramp([p.base, tune(p.rim, -0.18, 0.7), tune(p.rim, 0, 0.8), p.thread]) : ramp([p.base, p.stem, p.top, tune(p.disc, 0, 1)]),
    lace: rng.chance(0.55) ? ramp([tune(p.rim, -0.15, 1), p.rim, p.thread]) : ramp([tune(p.disc, -0.1, 1.2), p.disc, p.rim]),
    egg: ramp([tune(p.rim, -0.38, 0.5), tune(p.rim, -0.12, 0.6), tune(p.thread, -0.02, 0.8)]),
  }
})

// ---------------------------------------------------------------- the lattice ball

/** Unit directions spread evenly, jittered: the cells of a net. */
const cellSeeds = (rng, n, jit = 0.35) => Array.from({ length: n }, (_, i) => { const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * GOLDEN; return norm(add([Math.cos(a) * r, y, Math.sin(a) * r], mul(rng.dir(), jit * Math.sqrt(4 * Math.PI / n) / 2))) })

/** Distance from direction d (unit) to the nearest wall between two cells, on the unit sphere. */
function wall(seeds, dx, dy, dz) {
  let b1 = -2, b2 = -2, s1 = seeds[0], s2 = seeds[1]
  for (const s of seeds) { const d = s[0] * dx + s[1] * dy + s[2] * dz; if (d > b1) { b2 = b1; s2 = s1; b1 = d; s1 = s } else if (d > b2) { b2 = d; s2 = s } }
  return (b1 - b2) / (Math.hypot(s1[0] - s2[0], s1[1] - s2[1], s1[2] - s2[2]) || 1)
}

/**
 * A hollow ball of round, spongy ribs (radius 1 local, sitting on the frame origin). The gleba lines the inside; slime hangs from the roof and is lit at the tips.
 * o: cells, rib, squash, drips. held(p): holder() for the stalk it sits on; plant: planter() when it sits on the soil.
 */
export function netBall(ctx, m, f, R, o, held = () => 1, plant) {
  const { rng, pal } = ctx, C = cageColours(ctx), seeds = cellSeeds(rng, o.cells, 0.55), spacing = Math.sqrt(4 * Math.PI / o.cells), sq = o.squash, cy = sq * 0.96, rib = o.rib, wr = rng.range(0, 50), lit = ctx.lit
  const cell = rib / (ctx.detail > 0.75 ? 1.95 : ctx.detail > 0.4 ? 1.5 : 1.05) / Math.sqrt(ctx.load ?? 1)
  const ribAt = dy => rib * (1.3 - 0.45 * (dy * 0.5 + 0.5))
  m.at(f, R).flex(0)
  implicit(m, {
    min: [-1.4, cy - 1.4 * sq, -1.4], max: [1.4, cy + 1.4 * sq, 1.4], cell,
    near(x, y, z, r) {
      const qy = (y - cy) / sq, rho = Math.hypot(x, qy, z); if (Math.abs(rho - 1) > r / Math.min(1, sq) + rib * 2.5) return null
      // Only cells near this block can own its points.
      const reach = Math.cos(Math.min(Math.PI, (r / Math.min(1, sq)) / Math.max(0.3, rho - r) + spacing * 2.2)), list = seeds.filter(s => (s[0] * x + s[1] * qy + s[2] * z) / (rho || 1) > reach)
      return list.length > 1 ? (X, Y, Z) => field(X, Y, Z, list) : null
    },
    write(x, y, z, nx, ny, nz) {
      plant ? plant(m, m.world([x, y, z])) : hold(m, held, [x, y, z])
      const qy = (y - cy) / sq, rho = Math.hypot(x, qy, z) || 1, inner = -(nx * x + ny * qy + nz * z) / rho, g = smooth(-0.1, 0.5, inner), w = fbm(x * 5 + wr, y * 5, z * 5, 2)
      const c = C.net(0.12 + 0.3 * (qy / rho * 0.5 + 0.5) + 0.45 * smooth(0.1, 0.95, -inner) + w * 0.18)
      const pit = smooth(0.12, 0.3, honey(x * 30 + wr, y * 30, z * 30)) * (1 - g)
      m.ink(shade(mixc(c, C.gleba(0.3 + w * 0.5), g * 0.92), 1 - 0.3 * pit), (0.55 + 0.45 * (1 - g)) * (1 - 0.25 * pit)).skin(mix(0.45, 0.2, g), mix(0.3, 0.85, g)).glow(pal.glow, g * 0.08 * lit)
    },
  })
  function field(x, y, z, list) {
    const qy = (y - cy) / sq, rho = Math.hypot(x, qy, z) || 1e-6, dx = x / rho, dy = qy / rho, dz = z / rho
    const d = Math.hypot(rho - 1, wall(list, dx, dy, dz) * rho * 0.85) - ribAt(dy)
    return Math.abs(d) > rib * 0.9 ? d : d + rib * 0.4 * fbm(x * 6 + wr, y * 6, z * 6, 2)
  }
  // Slime let down from the roof on the inside, lit where it gathers into a drop.
  glue(m, false)
  const n = ctx.count(o.drips)
  for (let i = 0, k = 0; i < n && k < n * 8; k++) {
    const d = norm([rng.range(-1, 1), rng.range(0.25, 1), rng.range(-1, 1)]); if (wall(seeds, d[0], d[1], d[2]) > ribAt(d[1]) * 0.6) continue
    i++
    const top = [d[0] * (1 - rib * 0.3), cy + d[1] * (1 - rib * 0.3) * sq, d[2] * (1 - rib * 0.3)], ph = rng.next() // starts inside the rib it hangs from
    let L = (top[1] - 0.15) * rng.range(0.2, 0.6); while (L > 0.05 && held(mad(top, [0, -1, 0], L + rib)) < 1) L *= 0.8 // drips stay clear of the held bottom
    const sw = mul(rng.dir(), L * 0.08)
    tube(m, [top, add(mad(top, [0, -1, 0], L * 0.45), sw), mad(top, [0, -1, 0], L)], { sides: ctx.sides(5), radius: t => rib * (0.3 * (1 - t) ** 2 + 0.06) + rib * 0.42 * Math.exp(-((t - 0.95) ** 2) * 300), cap: 'round', paint: (t, a, p) => (plant ? plant(m, m.world(p)) : m).flex(L * 0.25, t, ph).ink(C.gleba(0.4 + 0.4 * t), 0.5 + 0.5 * t).skin(0.6, 0.9).glow(pal.glow, smooth(0.8, 1, t) * 0.9 * lit) })
  }
  m.flex(0).at()
}
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

// ---------------------------------------------------------------- arms

/** A small skeleton in local units, for limbField. */
const skel = limbs => ({ limbs: limbs.map((pts, i) => ({ depth: 1, nodes: pts.map((q, j) => ({ p: q.slice(0, 3), r: q[3], t: j / (pts.length - 1), flex: 0, phase: i * 0.13 })) })) })

/**
 * Spongy arms: 'column' rise and meet overhead, 'star' splay out and fork, 'clasp' curl in like fingers that do not quite close.
 * Gleba lies on the inner faces. Grows from the frame origin, height about 2 local units. Held round the stalk it stands on
 * (rs, local) and wherever it rests on the soil; plant: planter() when it stands on the soil itself.
 */
export function cageArms(ctx, m, f, R, o, { rs = 0, plant } = {}) {
  const { rng, pal } = ctx, C = cageColours(ctx), n = o.arms, lit = ctx.lit, wr = rng.range(0, 40), lines = [], w = o.armWidth, ground = f.y[1] > 0.7 ? -f.o[1] / R : -1e9 // never below the soil
  const a0 = rng.range(0, TAU), n2 = o.style === 'column' ? Math.max(4, n) : n
  for (let i = 0; i < n2; i++) {
    const a = a0 + i / n2 * TAU + rng.range(-0.12, 0.12), c = Math.cos(a), s = Math.sin(a), k = rng.range(0.9, 1.1)
    if (o.style === 'column') lines.push([[c * 0.42, 0.02, s * 0.42, w * 1.25], [c * 0.88 * k, 0.75, s * 0.88 * k, w], [c * 0.8 * k, 1.45, s * 0.8 * k, w * 0.9], [c * 0.25, 2.0, s * 0.25, w * 0.85], [0, 2.12, 0, w * 0.9]])
    else if (o.style === 'clasp') lines.push([[c * 0.2, 0.05, s * 0.2, w * 1.2], [c * 0.62, 0.55, s * 0.62, w], [c * 0.78 * k, 1.25, s * 0.78 * k, w * 0.85], [c * 0.45, 1.85 * k, s * 0.45, w * 0.6], [c * 0.12, 1.9 * k, s * 0.12, w * 0.32]])
    else {
      const b = [c * 0.2, 0.1, s * 0.2, w * 1.3], m1 = [c * 0.75, 0.32, s * 0.75, w * 1.05]
      lines.push([b, m1])
      for (const side of [-1, 1]) { const a2 = a + side * rng.range(0.16, 0.3), c2 = Math.cos(a2), s2 = Math.sin(a2); lines.push([m1, [c2 * 1.25, 0.34, s2 * 1.25, w * 0.75], [c2 * 1.6 * k, 0.12, s2 * 1.6 * k, w * 0.5], [c2 * 1.72 * k, -0.18, s2 * 1.72 * k, w * 0.28]]) }
    }
  }
  if (o.style === 'star') lines.push(o.lift ? [[0, -o.lift, 0, 0.3], [0, -o.lift * 0.5, 0, 0.24], [0, -0.15, 0, 0.3], [0, 0.12, 0, 0.42]] : [[0, -0.15, 0, 0.32], [0, 0.12, 0, 0.42]])
  if (o.style === 'clasp') lines.push([[0, -0.35, 0, 0.17], [0, -0.1, 0, 0.2], [0, 0.12, 0, 0.27]])
  const sk = skel(lines.map(l => curve(l, ctx.k(14, 6)))), field = limbField(sk, { blend: 0.7, cut: false, shape: (d, x, y, z) => Math.max(d > w * 0.5 || d < -w * 0.6 ? d : d + w * 0.22 * smooth(0.04, 0.3, honey(x * 7 + wr, y * 7, z * 7)) - w * 0.12, ground - y) })
  const held = holder({ rs, ground: ground > -1e8 ? ground + w * 0.5 : undefined, band: 0.6 })
  // The field's box stops at local y = 0 as if that were the soil; a lifted star's column and drooping tips reach below it.
  const lo = field.min.map((v, i) => i === 1 ? Math.max(ground, Math.min(v, ...lines.flat().map(q => q[1] - q[3]))) : v), v0 = m.n, t0 = m.solid.length
  m.at(f, R).flex(0)
  implicit(m, {
    min: lo.map(v => v - w), max: field.max.map(v => v + w), cell: w / (ctx.detail > 0.75 ? 3.4 : ctx.detail > 0.4 ? 2.4 : 1.5) / Math.sqrt(ctx.load ?? 1), near: field.near,
    write(x, y, z, nx, ny, nz) {
      plant ? plant(m, m.world([x, y, z])) : hold(m, held, [x, y, z])
      const ax = o.style === 'star' ? [0, 1, 0] : [-x, 0, -z], al = len(ax) || 1, inner = (nx * ax[0] + ny * ax[1] + nz * ax[2]) / al, g = smooth(0.15, 0.7, inner) * (o.style === 'star' ? smooth(0.1, 0.5, Math.hypot(x, z)) : 1), t = clamp(y / 2.1), v = fbm(x * 4 + wr, y * 4, z * 4, 2)
      m.ink(mixc(C.net(0.3 + 0.55 * (o.style === 'star' ? Math.hypot(x, z) / 1.7 : t) + v * 0.2), C.gleba(0.35 + v * 0.4), g * 0.9), 0.6 + 0.4 * (1 - g)).skin(mix(0.4, 0.2, g), mix(0.3, 0.85, g)).glow(pal.glow, g * 0.22 * lit)
    },
  })
  crumbs(m, v0, t0)
  m.at()
}

// ---------------------------------------------------------------- the veiled head and its lace

/** A bell-shaped head with a netted, slime-filled surface and a pale ring round the pore at its tip. Sits on the frame origin,
 *  held round the stalk that enters it (held: holder()). */
export function veilHead(ctx, m, f, R, o, held = () => 1) {
  const { rng, pal } = ctx, C = cageColours(ctx), h = o.headHeight, rb = 0.62, seed = rng.range(0, 60), K = o.reticle, rows = [], n = ctx.k(20, 8), lit = ctx.lit
  rows.push({ r: 0.2, y: -0.08, z: 0, v: 0 })
  for (let i = 0; i <= n; i++) { const v = i / n; rows.push({ r: mix(0.13, rb, (1 - v ** 1.5) ** 0.8) + 0.04 * Math.sin(v * Math.PI), y: h * Math.sin(v * Math.PI / 2) ** 1.1, z: 1, v }) }
  for (const [r, y] of [[0.17, h * 1.03], [0.12, h * 1.05], [0.08, h * 0.98]]) rows.push({ r, y, z: 2, v: 1 })
  const ridge = p => smooth(0.03, 0.15, honey(p[0] * K + seed, p[1] * K * 0.8, p[2] * K))
  m.at(f, R).flex(0)
  lathe(m, ctx.k(64, 20), rows, {
    warp: (a, q) => { if (q.z !== 1) return [q.r, q.y]; const p = [Math.cos(a) * q.r, q.y, Math.sin(a) * q.r], pit = ridge(p) * smooth(0.02, 0.15, q.v) * smooth(1, 0.88, q.v); return [q.r - 0.05 * pit, q.y] },
    paint: (a, q, p) => {
      hold(m, held, p)
      if (q.z === 2) return m.ink(C.lace(0.8), 0.8).skin(0.4, 0.4).glow()
      const pit = q.z === 1 ? ridge(p) * smooth(0.02, 0.15, q.v) * smooth(1, 0.88, q.v) : 1
      m.ink(mixc(C.net(0.55 + 0.3 * q.v), C.gleba(0.25 + 0.3 * fbm(p[0] * 9 + seed, p[1] * 9, p[2] * 9, 2)), pit), 0.55 + 0.45 * (1 - pit)).skin(0.3, mix(0.3, 0.95, pit)).glow(pal.glow, (1 - pit) * o.ridgeGlow * lit)
    },
  })
  m.at()
}

/**
 * A lace skirt hung from a stalk, as a net of strands on a flaring bell (brick pattern, so the holes are six-sided).
 * In the frame's local units: top at y0 with radius r0, hem `length` below with radius r1. Strands sway more towards the hem.
 */
export function lace(ctx, m, f, R, { y0 = 0, r0 = 0.5, r1 = 1.6, length = 2.5, cols = 24, rows = 10, strand = 0.02, flare = 1.3 } = {}) {
  const { rng, pal } = ctx, C = cageColours(ctx), lit = ctx.lit, ph = rng.next(), J = ctx.k(rows, 4), I = ctx.k(cols, 8), o = rng.range(0, 30), knots = ctx.detail > 0.4, K = ctx.detail > 0.5 ? 4 : 2
  const S = (a, v) => { v = clamp(v, 0, 1); const r = mix(r0, r1, 1 - (1 - v) ** flare) * (1 + 0.08 * noise(Math.cos(a) * 2 + o, Math.sin(a) * 2, v * 2) * v), y = y0 - length * v * (1 - 0.07 * (0.5 + 0.5 * Math.sin(a * 7 + o)) * v ** 3); return [Math.cos(a) * r, y, Math.sin(a) * r] }
  const node = [], hem = rng.range(0.85, 1)
  for (let j = 0; j <= J; j++) { const row = []; for (let i = 0; i < I; i++) { const v = (j + (j && j < J ? rng.range(-0.22, 0.22) : 0)) / J * (j === J ? hem : 1), a = (i + 0.5 * (j % 2) + rng.range(-0.18, 0.18)) / I * TAU; row.push({ a, v }) } node.push(row) }
  m.at(f, R).skin(0.65, 0.45)
  const seg = (A, B) => {
    let da = B.a - A.a; da -= TAU * Math.round(da / TAU)
    const pts = [], k = K; for (let s = 0; s <= k; s++) { const t = s / k; pts.push(S(A.a + da * t, mix(A.v, B.v, t) + Math.sin(t * Math.PI) * 0.01)) }
    tube(m, pts, { sides: ctx.sides(4), cap: knots ? 'none' : 'round', radius: t => strand * (1.35 - 0.6 * mix(A.v, B.v, t)), paint: t => { const v = mix(A.v, B.v, t); m.flex(length * 0.12, v, ph + A.a / TAU * 0.3).ink(C.lace(0.25 + 0.7 * v), 0.55 + 0.45 * v).glow(pal.glow2, 0.06 * lit) } })
  }
  for (let j = 0; j <= J; j++) for (let i = 0; i < I; i++) {
    const A = node[j][i]
    if (j > 0) seg(A, node[j][(i + 1) % I])
    if (j < J && (i + j) % 2 === 0) seg(A, node[j + 1][(i + (j % 2)) % I])
    if (j > 0 && (knots || j === J)) { const p = S(A.a, A.v); m.flex(length * 0.12, A.v, ph + A.a / TAU * 0.3); turned(m, mad(p, norm([p[0], 0, p[2]]), -strand * 1.6), norm([p[0], -0.4, p[2]]), strand * 1.25, PROFILES.ball, { sides: 5, paint: () => m.ink(C.lace(0.4 + 0.6 * A.v), 0.8).glow(pal.glow2, (j === J ? 0.7 : 0.12) * lit) }) }
  }
  m.flex(0).at()
}

// ---------------------------------------------------------------- eggs

/** A closed egg on the ground, the net showing through its skin. Radius r metres, centre at height r * 0.8. */
export function egg(ctx, m, p, r, { crack = 0 } = {}) {
  const { rng, pal } = ctx, C = cageColours(ctx), seeds = cellSeeds(rng, rng.int(10, 22)), rows = [], n = ctx.k(12, 6), o = rng.range(0, 40), sq = rng.range(0.78, 0.95)
  for (let i = 0; i <= n; i++) { const v = i / n, b = -Math.PI / 2 + v * Math.PI; rows.push({ r: Math.cos(b) * (1 + 0.08 * (0.5 - v)), y: (Math.sin(b) * sq + sq) * 0.98 - 0.04, v }) }
  const rest = planter(p, r * 0.9) // it lies on the soil: the bottom stays, the top swells and beats
  m.at(frame(p, UP), r).skin(0.55, 0.35).flex(0)
  lathe(m, ctx.k(28, 10), rows, {
    warp: (a, q) => { const d = [Math.cos(a) * q.r, q.y / sq - 0.98, Math.sin(a) * q.r], l = len(d) || 1, e = wall(seeds, d[0] / l, d[1] / l, d[2] / l); return [q.r * (1 + 0.04 * smooth(0.12, 0, e) * crack + 0.03 * fbm(Math.cos(a) * 3 + o, q.v * 3, Math.sin(a) * 3, 2)), q.y] },
    paint: (a, q, p) => { rest(m, m.world(p)); const d = [Math.cos(a) * q.r, q.y / sq - 0.98, Math.sin(a) * q.r], l = len(d) || 1, e = wall(seeds, d[0] / l, d[1] / l, d[2] / l), net = smooth(0.12, 0, e) * (0.55 + 0.45 * crack); m.ink(mixc(C.egg(0.25 + 0.7 * q.v), C.net(0.5), net), 0.5 + 0.5 * q.v).glow(pal.glow, net * crack * 0.25 * ctx.lit) },
  })
  m.at()
}

// ---------------------------------------------------------------- registry

export const cageOptions = (rng, g = {}) => ({
  cells: rng.int(12, 34), rib: rng.range(0.07, 0.12), squash: rng.range(0.85, 1.35), drips: rng.int(4, 12),
  arms: rng.int(3, 6), style: rng.weighted({ column: 3, star: 2, clasp: 2 }), armWidth: rng.range(0.09, 0.14),
  headHeight: rng.range(0.9, 1.4), reticle: rng.range(5, 9), ridgeGlow: rng.chance(0.5) ? rng.range(0.2, 0.5) : 0,
  laceCols: rng.int(18, 34), laceRows: rng.int(8, 14), laceLength: rng.range(0.55, 0.9), laceFlare: rng.range(1.8, 3.2), laceWidth: rng.range(0.9, 1.6),
})
const opts = ctx => ctx.once('cage', rng => cageOptions(rng, ctx.g))

/** Organs: a netted ball, spongy arms, a veiled head. Each grows from the frame origin along +y. */
// Each is held where it sits: round the stalk that enters it, so it beats from there out instead of sliding over it. One that
// sits on the soil in the egg it hatched from (tip.cup) carries the egg as part of itself, planted on the ground.
const hatched = (ctx, m, tip, plant) => { if (tip?.cup) { const c = tip.cup; m.bind(tip.flex ?? 0, tip.phase ?? 0); volva(ctx.fork('cup'), m, c.p, UP, c.r, { h: c.h, lobes: c.lobes, color: c.color, plant }) } m.at() }
ORGANS.latticeball = (ctx, m, f, R, tip) => {
  const o = opts(ctx), C = cageColours(ctx), rs = (tip?.r ?? 0) / R, held = holder({ rs: tip?.sunk ? 0 : rs }), plant = tip?.sunk ? planter([f.o[0], 0, f.o[2]], R * 0.6) : null
  netBall(ctx, m, f, R, o, held, plant)
  if (plant) hatched(ctx, m, tip, plant)
  if (rs > 0.02 && !tip?.sunk) { m.at(f, R).skin(0.4, 0.4).flex(0).glow(); lathe(m, ctx.k(24, 8), [[0.9, -0.5], [0.95, -0.2], [1.25, 0.02], [1.9, 0.14], [1.7, 0.2], [0.8, 0.12]].map(([r, y], i) => ({ r: r * rs, y: y * 0.55 + 0.02, i })), { paint: (a, q, p) => hold(m, held, p).ink(C.net(0.15 + q.i * 0.08), 0.6 + q.i * 0.06) }); glue(m, false); m.at() }
}
ORGANS.cagearms = (ctx, m, f, R, tip) => {
  const o = opts(ctx), k = R * (tip?.sunk ? 0.8 : !tip?.r ? 0.55 : 0.85), lift = o.style === 'star' && tip?.sunk ? 1.3 : 0
  const plant = tip?.sunk ? planter([f.o[0], 0, f.o[2]], k * 0.6) : null
  cageArms(ctx, m, lift ? { ...f, o: mad(f.o, f.y, lift * k) } : f, k, { ...o, lift }, { rs: tip?.sunk ? 0 : (tip?.r ?? 0) / k, plant })
  if (plant) hatched(ctx, m, tip, plant)
}
ORGANS.veilhead = (ctx, m, f, R, tip) => {
  const o = opts(ctx), k = R * 0.75, below = f.o[1] / k
  veilHead(ctx, m, f, k, o, holder({ rs: (tip?.r ?? 0) / k }))
  glue(m, false)
  const L = Math.min(below * o.laceLength, 7)
  if (L > 0.5) lace(ctx, m, f, k, { y0: 0.05, r0: 0.55, r1: 0.6 + L * o.laceWidth * 0.2, length: L, cols: Math.round(o.laceCols * clamp(R / (ctx.height * 0.1), 0.6, 1)), rows: Math.max(4, Math.round(o.laceRows * clamp(L / 4, 0.5, 1.2))), strand: 0.026, flare: o.laceFlare })
}

/** Limbs that touch, gathered so each group gets its own small grid. */
export function groups(sk) {
  const out = [], box = l => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const n of l.nodes) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], n.p[i] - n.r * 1.5); hi[i] = Math.max(hi[i], n.p[i] + n.r * 1.5) } return { lo, hi } }
  const meet = (a, b) => [0, 1, 2].every(i => a.lo[i] <= b.hi[i] && b.lo[i] <= a.hi[i])
  for (const l of sk.limbs) {
    const b = box(l), hit = out.filter(g => meet(g.b, b)), g = hit[0] ?? { limbs: [], b }
    if (!hit.length) out.push(g)
    for (const h of hit.slice(1)) { g.limbs.push(...h.limbs); out.splice(out.indexOf(h), 1); for (let i = 0; i < 3; i++) { g.b.lo[i] = Math.min(g.b.lo[i], h.b.lo[i]); g.b.hi[i] = Math.max(g.b.hi[i], h.b.hi[i]) } }
    g.limbs.push(l); for (let i = 0; i < 3; i++) { g.b.lo[i] = Math.min(g.b.lo[i], b.lo[i]); g.b.hi[i] = Math.max(g.b.hi[i], b.hi[i]) }
  }
  return out.map(g => ({ limbs: g.limbs }))
}

/** Spongy stalks: one melted body of honeycombed flesh, pale or bright. */
STEMS.spongy = (ctx, m, sk) => { for (const g of groups(sk)) spongy(ctx, m, g) }
function spongy(ctx, m, sk) {
  const C = cageColours(ctx), thick = sk.limbs.reduce((a, l) => Math.max(a, l.nodes[l.nodes.length >> 1].r), 0), o = ctx.rng.range(0, 90), k = 1 / (thick * 0.36)
  const pit = (x, y, z) => smooth(0.03, 0.26, honey(x * k + o, y * k * 0.6, z * k))
  const field = limbField(sk, { blend: 0.8, shape: (d, x, y, z) => d > thick * 0.3 || d < -thick * 0.4 ? d : d + thick * 0.09 * pit(x, y, z) })
  implicit(m.at(), {
    min: field.min, max: field.max, cell: thick / (ctx.detail > 0.75 ? 6 : ctx.detail > 0.4 ? 4.2 : 3) / Math.sqrt(ctx.load ?? 1), near: field.near,
    write(x, y, z) { const w = field.where(x, y, z), p = [x, y, z], q = pit(x, y, z); m.root(w.axis, UP, false).skin(0.45, 0.3).bind(w.flex, w.phase).flex(0).glow().ink(ctx.mark(shade(C.stalk(0.08 + 0.92 * smooth(0, 0.16, w.t) ** 0.7), 1 - 0.22 * q), p, w.t), ctx.ground(p) * (1 - 0.3 * q)) },
  })
}

// Forms. Tips carry age (0 egg .. 1 ripe) and cap (head size, metres).

/** Fruit bodies hatching from eggs on the ground, of every age. */
FORMS.hatch = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = clamp(Math.round(g.arms * 0.8) + 1, 2, 5), wide = H * mix(0.95, 1.4, g.spread)
  const placed = []
  for (let i = 0; i < n; i++) {
    const q = i ? Math.sqrt((i + rng.range(-0.2, 0.2)) / n) : 0, a = i * GOLDEN + rng.range(-0.3, 0.3), age = i === 0 ? rng.range(0.75, 1) : rng.range(0.05, 1), s = mix(0.35, 1, smooth(0, 0.8, age)) * (i ? rng.range(0.5, 0.85) : 1)
    // Push each newcomer out until it clears the ones already standing: what is drawn there (a ball in its torn cup, a star of
    // arms) reaches about half as far again as the head, and further on a plant with big heads.
    let d = q * wide, R = H * 0.42 * s * mix(0.45, 1, smooth(0.22, 0.6, age)) * 1.45 * (g.tipSize ?? 1), p = [Math.cos(a) * d, 0, Math.sin(a) * d]
    for (let k = 0; k < 60 && placed.some(o => Math.hypot(o.p[0] - p[0], o.p[2] - p[2]) < o.R + R + H * 0.03); k++) { d += H * 0.05; p = [Math.cos(a) * d, 0, Math.sin(a) * d] }
    placed.push({ p, R })
    G.limb(p, out(a, rng.range(0, 0.15)), H * 0.03 * s, { r0: H * 0.06 * s, r1: H * 0.05 * s, steps: 3, wander: 0 })
    Object.assign(G.tips[G.tips.length - 1], { age, cap: H * 0.42 * s, sunk: true })
  }
  // These stubs sit on the ground: measure their sway against the plant, not the longest stub, or a head in its egg swings
  // like a treetop and slides out of the cup it hatched from.
  const sk = G.done()
  for (const l of sk.limbs) for (const n of l.nodes) n.flex = n.len / H
  for (const t of sk.tips) t.flex = t.node.flex
  return sk
}

/** Tall spindle stalks, swollen in the middle, a head on each. */
FORMS.stinkhorn = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = clamp(Math.round(g.arms * 0.5), 1, 3), r = H * g.girth
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rng.range(-0.4, 0.4), q = i ? H * rng.range(0.25, 0.5) : 0, s = i ? rng.range(0.55, 0.85) : 1, side = [-Math.sin(a), 0, Math.cos(a)]
    G.limb([Math.cos(a) * q, 0, Math.sin(a) * q], out(a, g.lean * 0.3 * rng.range(0.3, 1)), H * s * 0.86, { r0: r * s * 0.85, r1: r * s * 0.7, steps: 14, wander: g.wander * 0.3, swell: 0.35, bend: [side, rng.range(-0.3, 0.3)], flare: g.flare * 0.4 })
    Object.assign(G.tips[G.tips.length - 1], { age: rng.range(0.7, 1), cap: H * s * 0.15 })
  }
  return G.done()
}
