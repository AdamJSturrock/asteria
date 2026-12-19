// Living stones: plump split bodies with translucent patterned windows, melted together where they touch, one flower from the cleft.
import { add, clamp, cross, dot, GOLDEN, mad, mix, mul, norm, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, surface, turned } from '../core/shapes.js'
import { implicit, smax, smin } from '../core/implicit.js'
import { cells, fbm, noise } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS } from './stems.js'
import { ORGANS } from './organs.js'
import { flat, limbOf, out, UP } from './mire.js'

export const stoneOptions = rng => ({ split: rng.weighted({ 2: 7, 3: 2, 4: 1 }) | 0, cleft: rng.range(0.35, 0.65), gap: rng.range(0.025, 0.06), dome: rng.range(0.03, 0.14), flare: rng.range(1.05, 1.3), lobe: rng.range(0.04, 0.12), pattern: rng.weighted({ net: 3, islands: 2, dots: 2 }), cell: rng.range(2.4, 4.5), seed: rng.range(0, 99), husk: rng.range(0.2, 0.7) })

/** One body's signed distance and its parts, in its own frame: X across the cleft, Y up its axis. */
function bodyAt(b, o, x, y, z) {
  const px = x - b.o[0], py = y - b.o[1], pz = z - b.o[2], lx = px * b.X[0] + py * b.X[1] + pz * b.X[2], ly = px * b.Y[0] + py * b.Y[1] + pz * b.Y[2], lz = px * b.Z[0] + py * b.Z[1] + pz * b.Z[2]
  const q = Math.hypot(lx, lz), t = clamp(ly / b.h), ang = Math.atan2(lz, lx)
  const r = mix(b.r0, b.r1, t ** 0.7) * (1 + o.lobe * Math.cos(ang * o.split) * smooth(0.2, 1, t))
  const top = b.h + o.dome * b.r1 * (1 - Math.min(1, q / b.r1) ** 2), d0 = smax(q - r, ly - top, b.r1 * 0.38)
  // The cleft: rays from the axis at even angles, a V that opens upwards.
  let ray = 1e9
  for (let k = 0; k < o.split; k++) { const a = k / o.split * TAU, c = Math.cos(a), s = Math.sin(a), along = lx * c + lz * s; ray = Math.min(ray, along < 0 ? q : Math.abs(-lx * s + lz * c)) }
  const yf = b.h - Math.min(b.h * o.cleft, b.r1 * 0.75), gap = b.r1 * (o.gap + 0.06 * smooth(yf, top, ly)), slot = Math.max(ray - gap, yf - ly)
  return { d: smax(d0, -slot, b.r1 * 0.06), lx, ly, lz, q, t, slot, ray, top }
}

/** Living stone bodies: every limb becomes a split body, melted to its neighbours. Reads limb.fissure (angle) and limb.split when a form sets them. */
STEMS.stones = (ctx, m, sk) => {
  const { pal, lit } = ctx, o = ctx.once('stone', stoneOptions)
  const bodies = sk.limbs.map((l, i) => {
    const a = l.nodes[0], e = l.nodes.at(-1), Y = norm(sub(e.p, a.p)), f = l.fissure ?? ctx.rng.range(0, TAU), X0 = norm(sub([Math.cos(f), 0, Math.sin(f)], mul(Y, dot([Math.cos(f), 0, Math.sin(f)], Y)))), Z = cross(X0, Y)
    return { o: a.p, X: X0, Y, Z, h: Math.hypot(...sub(e.p, a.p)), r0: a.r, r1: e.r, flex: e.flex ?? 0, phase: a.phase, i, tone: ctx.rng.range(-0.08, 0.08), c: mad(a.p, Y, Math.hypot(...sub(e.p, a.p)) * 0.5) }
  })
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], rmin = Math.min(...bodies.map(b => b.r1))
  for (const b of bodies) for (const p of [b.o, mad(b.o, b.Y, b.h * 1.3)]) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k] - b.r1 * 1.5); hi[k] = Math.max(hi[k], p[k] + b.r1 * 1.5) }
  lo[1] = Math.max(lo[1], -rmin * 0.2)
  // A capsule round each body bounds its distance, so only points near a surface pay for the exact shape.
  const cap = (b, x, y, z) => { const px = x - b.o[0], py = y - b.o[1], pz = z - b.o[2], t = clamp((px * b.Y[0] + py * b.Y[1] + pz * b.Y[2]) / (b.h * 1.2)) * b.h * 1.2; return Math.hypot(px - b.Y[0] * t, py - b.Y[1] * t, pz - b.Y[2] * t) - b.r1 * 1.3 }
  const rmax = Math.max(...bodies.map(b => b.r1)), cell = Math.max(rmin / 6, rmax / 13) * (ctx.detail > 0.75 ? 1 : ctx.detail > 0.4 ? 1.5 : 2.2)
  const field = list => (x, y, z) => { let d = 1e9, far = 1e9; for (const b of list) { const c = cap(b, x, y, z); if (c > cell * 2.5) far = Math.min(far, c); else d = smin(d, bodyAt(b, o, x, y, z).d, b.r1 * 0.18) } return Math.max(Math.min(d, far), -y) }
  const P = [o.cell, o.cell]
  implicit(m.at(), {
    min: lo, max: hi, cell,
    near(x, y, z, R) { const list = bodies.filter(b => cap(b, x, y, z) < R + cell * 3); return list.length ? field(list) : null },
    write(x, y, z, nx, ny, nz) {
      let best = null, bb = null
      // A body runs on below its foot until the ground cuts it, so a point is only its own if it is not below it.
      let score = 1e9
      for (const b of bodies) { if (cap(b, x, y, z) > cell * 3) continue; const s = bodyAt(b, o, x, y, z), k = s.d + Math.max(0, -s.ly); if (k < score) { score = k; best = s; bb = b } }
      bb ??= bodies[0]; best ??= bodyAt(bb, o, x, y, z)
      const up = nx * bb.Y[0] + ny * bb.Y[1] + nz * bb.Y[2], win = smooth(0.05, 0.55, up) * smooth(0.5, 0.85, best.ly / bb.h), inCleft = smooth(bb.r1 * 0.04, 0, best.slot + bb.r1 * 0.01)
      const u = best.lx / bb.r1, v = best.lz / bb.r1, [f1, f2, id] = cells(u * P[0] + o.seed + bb.i * 7.3, v * P[1], bb.i * 3.1)
      let mark = 0 // 1 = pale opaque line or island, -1 = dark dot
      if (o.pattern === 'net') mark = smooth(0.14, 0.05, f2 - f1)
      else if (o.pattern === 'islands') mark = smooth(0.42, 0.3, f1) * (id > 0.35 ? 1 : 0)
      else mark = -smooth(0.24, 0.14, f1) * (id > 0.3 ? 1 : 0)
      const side = pal.top.map((c, k) => mix(c, pal.disc[k], 0.35) * (0.62 + 0.38 * smooth(0, 0.7, best.t) + bb.tone)), glass = pal.stem.map((c, k) => mix(c, pal.throat[k], 0.45) * mix(0.75, 0.4, smooth(0.25, 0.6, pal.stem[0] * 0.2 + pal.stem[1] * 0.7 + pal.stem[2] * 0.1))), pale = pal.rim, dark = pal.base
      let c = side
      if (win > 0) { const w = mark > 0 ? pale.map((q, k) => mix(glass[k], q, mark * 0.85)) : glass.map((q, k) => mix(q, dark[k], -mark * 0.8)); c = side.map((q, k) => mix(q, w[k], win)) }
      c = c.map((q, k) => mix(q, mix(pal.top[k], pal.throat[k], 0.4) * 1.1, inCleft * 0.7))
      const clear = win * (1 - Math.max(0, mark))
      // Each point swells about the axis of its own body, not the plant's foot.
      m.root(mad(bb.o, bb.Y, clamp(best.ly, 0, bb.h)), bb.Y, false).bind(bb.flex, bb.phase).flex(0).skin(0.2 + clear * 0.7, 0.12 + clear * 0.5, 0.05).ink(c, ctx.ground([x, y, z]) * (0.65 + 0.35 * up) * (1 - inCleft * 0.45)).glow(pal.glow, clear * smooth(0.2, 0.6, up) * 0.15 * lit)
    },
  })
  // Papery husks of last season's leaves, torn round the foot of some bodies.
  for (const b of bodies) {
    if (ctx.rng.next() > o.husk) continue
    const hh = b.h * ctx.rng.range(0.25, 0.55), s0 = ctx.rng.range(0, 99), c = pal.base.map((x, k) => mix(x, [0.42, 0.34, 0.24][k], 0.6))
    m.at().bind(b.flex, b.phase).flex(0).glow().skin(0.35, 0.05)
    surface(m, ctx.k(28, 10), 3, (u2, v2) => { const a = u2 * TAU, tear = 0.55 + 0.45 * noise(Math.cos(a) * 3 + s0, Math.sin(a) * 3, 0), h = hh * v2 * tear, r = mix(b.r0, b.r1, h / b.h) * (1.06 + 0.06 * v2); const q = add(add(b.o, mul(b.Y, h - b.r1 * 0.04)), add(mul(b.X, Math.cos(a) * r), mul(b.Z, Math.sin(a) * r))); q[1] = Math.max(q[1], h * 0.3); return q }, { loop: true, thin: true, paint: (u2, v2, p) => m.root(mad(b.o, b.Y, clamp(dot(sub(p, b.o), b.Y), 0, b.h)), b.Y, false).ink(c.map(x => x * (0.7 + 0.5 * v2)), 0.5 + 0.5 * v2) })
  }
}

/** A daisy from the cleft: many narrow petals in two rows round a domed boss of stamens. Grows along +y. */
ORGANS.stoneflower = (ctx, m, f, R) => {
  const o = ctx.once('stoneflower', rng => ({ petals: rng.int(20, 34), long: rng.range(0.85, 1.15), cup: rng.range(0.15, 0.5), thin: rng.range(0.08, 0.13), stalk: rng.range(0.04, 0.16) })), { rng, pal, lit } = ctx, ph = rng.next(), k = ctx.k(6, 3), S = o.stalk
  m.at(f, R).skin(0.7, 0.4)
  // The stalk swells into the domed boss the stamens stand on, closed on top.
  turned(m, [0, -0.3, 0], UP, 0.1, [[1, 0], [0.9, (S + 0.3) / 0.1], [1.6, (S + 0.36) / 0.1], [1.3, (S + 0.384) / 0.1], [0.8, (S + 0.4125) / 0.1], [0, (S + 0.43) / 0.1]], { sides: 6, paint: v => m.flex(0.05, v * 0.5, ph).ink(pal.discAt(0.15), 0.6 + 0.4 * v).glow() })
  for (let row = 0; row < 2; row++) {
    const n = Math.round(o.petals / 2)
    for (let i = 0; i < n; i++) {
      const b = (i + row * 0.5) / n * TAU + rng.range(-0.05, 0.05), r = [Math.cos(b), 0, Math.sin(b)], s = [-Math.sin(b), 0, Math.cos(b)], L = o.long * (row ? 0.85 : 1) * rng.range(0.9, 1.05), lift = o.cup * (row ? 1.5 : 1)
      surface(m, 3, k, (u, v) => { const x = (u * 2 - 1) * o.thin * Math.sin(Math.PI * (0.06 + 0.94 * v) ** 0.6), e = v * L; return add(add(mul(r, 0.14 + e), mul(s, x)), [0, S + 0.04 + lift * e * e * 0.8 + row * 0.02, 0]) }, { thin: true, paint: (u, v) => m.flex(0.12, 0.5 + 0.5 * v, ph).ink(pal.discAt(0.35 + 0.65 * v).map((c, j) => mix(c, pal.throat[j], (1 - v) ** 3 * 0.6)), 0.6 + 0.4 * v).glow() })
    }
  }
  const n = ctx.count(40)
  for (let i = 0; i < n; i++) { const q = Math.sqrt((i + 0.5) / n), a = i * GOLDEN, p = [Math.cos(a) * q * 0.16, S + 0.06 + 0.07 * (1 - q * q), Math.sin(a) * q * 0.16]; turned(m, p, norm([Math.cos(a) * q, 1, Math.sin(a) * q]), 0.022, PROFILES.bead, { sides: 4, paint: v => m.flex(0.06, 0.6, ph).ink(pal.nubAt(0.5 + 0.5 * v), 0.7).glow(pal.glow2, v * 0.35 * lit) }) }
  m.at()
}

// Body plans. Each limb is a body: base at the ground, axis up; its tip, when it has one, is where the flower stands.
const body = (G, rng, p, axis, r, h, flower, extra = {}) => limbOf(G, [p, mad(p, axis, h)], r * rng.range(0.72, 0.85), r, { kind: 'stone', fissure: rng.range(0, TAU), tip: flower ? axis : false, size: r * rng.range(0.85, 1.2), ...extra })
/** Greedy packing: place discs of radius r near the middle without overlap. */
function pack(rng, radii, spread = 1) {
  const out2 = []
  for (const r of radii) {
    let best = null
    for (let k = 0; k < 60 && !best; k++) { const d = out2.length ? (k / 60) ** 0.7 * radii[0] * 6 * spread : 0, a = rng.range(0, TAU), p = [Math.cos(a) * d, Math.sin(a) * d]; if (out2.every(q => Math.hypot(p[0] - q.p[0], p[1] - q.p[1]) > (r + q.r) * 0.96)) best = { p, r } }
    if (best) out2.push(best)
  }
  return out2
}
/** A huddle of bodies, big ones in the middle, the outer ones leaning away. */
FORMS.stoneCluster = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = Math.max(2, Math.round(g.arms)), R = H * 0.42 / Math.sqrt(n) ** 0.8
  const radii = Array.from({ length: n }, (_, i) => R * mix(1, 0.5, (i / n) ** 0.8) * rng.range(0.85, 1.1))
  for (const d of pack(rng, radii, 0.9)) { const dd = Math.hypot(...d.p), a = Math.atan2(d.p[1], d.p[0]), ax = out(a, Math.min(0.5, dd / (R * 4)) * (0.4 + g.spread)); body(G, rng, [d.p[0], -d.r * 0.04, d.p[1]], ax, d.r, d.r * rng.range(0.95, 1.4), rng.chance(0.55)) }
  return G.done()
}
/** A ring of stones round an empty middle, the old heart long gone. */
FORMS.stoneRing = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = Math.max(5, Math.round(g.arms * 1.4)), Rr = H * 0.45, arc = rng.chance(0.4) ? rng.range(0.55, 0.8) : 1, a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) { const a = a0 + (i + rng.range(-0.25, 0.25)) / n * TAU * arc, r = Rr * TAU * arc / n * 0.55 * rng.range(0.8, 1.15), d = Rr * rng.range(0.92, 1.08); body(G, rng, [Math.cos(a) * d, -r * 0.04, Math.sin(a) * d], out(a, rng.range(0.1, 0.35)), r, r * rng.range(0.9, 1.3), rng.chance(0.45)) }
  return G.done()
}
/** Tall split pillars standing close, windows on their tops like skylights. */
FORMS.stonePillars = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = Math.max(2, Math.round(g.arms * 0.7)), R = H * 0.2
  const radii = Array.from({ length: n }, (_, i) => R * mix(1, 0.6, i / n) * rng.range(0.85, 1.1))
  for (const d of pack(rng, radii, 0.8)) { const a = Math.atan2(d.p[1], d.p[0]), dd = Math.hypot(...d.p); body(G, rng, [d.p[0], -d.r * 0.04, d.p[1]], out(a, Math.min(0.3, dd / (R * 6))), d.r, d.r * rng.range(2, 3.6) * (1 - dd / (R * 12)), rng.chance(0.5)) }
  return G.done()
}
/** A stone that grows out of its own cleft, again and again, leaning as it climbs. */
FORMS.stoneStack = (rng, g) => {
  const G = new Grower(rng), H = g.height, R = H * 0.24, levels = rng.int(2, 4), a0 = rng.range(0, TAU)
  let p = [0, -R * 0.04, 0], ax = UP, r = R
  for (let i = 0; i < levels; i++) {
    const h = r * rng.range(1, 1.3), last = i === levels - 1; body(G, rng, p, ax, r, h, last || rng.chance(0.25))
    p = mad(p, ax, h * 0.82); r *= rng.range(0.62, 0.75); ax = norm(add(ax, mul(flat(a0 + i * 2.1), rng.range(0.25, 0.5))))
  }
  for (let i = 0, k = rng.int(1, 4); i < k; i++) { const a = a0 + rng.range(0, TAU), rr = R * rng.range(0.4, 0.65), d = R + rr * 1.05; body(G, rng, [Math.cos(a) * d, -rr * 0.04, Math.sin(a) * d], out(a, 0.25), rr, rr * rng.range(0.9, 1.3), rng.chance(0.4)) }
  return G.done()
}
