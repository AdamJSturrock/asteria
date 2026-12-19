// Hedgewalls: clipped hedges and topiary in shapes no gardener on Earth would try. The clipped body is one implicit field,
// lumpy where it was cut; tiny packed leaves are grown onto its skin, and lit buds sit in the clipped faces in patterns.
import { add, clamp, cross, curve, frame, GOLDEN, lerp, mad, mix, mul, norm, perp, smooth, TAU } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { implicit, limbField, smax, smin } from '../core/implicit.js'
import { made } from './harvest.js'

const sph = (x, y, z, c, r, s = [1, 1, 1]) => (Math.hypot((x - c[0]) / s[0], (y - c[1]) / s[1], (z - c[2]) / s[2]) - r) * Math.min(s[0], s[1], s[2])
const rbox = (x, y, z, c, b, r) => { const qx = Math.abs(x - c[0]) - b[0], qy = Math.abs(y - c[1]) - b[1], qz = Math.abs(z - c[2]) - b[2]; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r }

/** Each shape: { f(x, y, z) distance, lo, hi, trunk: [[point, radius], ...] or null, stems: true when old wood shows under it }. y0 lifts it into a planter. */
const SHAPES = {
  wall(H, r, g) {
    const L = H * mix(0.75, 1.15, g.spread), T = H * r.range(0.15, 0.22), top = H * 0.86, kind = r.pick(['wave', 'crenel', 'balls', 'flat']), k = r.int(2, 4), win = r.chance(0.6), cx = r.range(-0.3, 0.3) * L, ww = H * r.range(0.12, 0.18), wy = H * 0.28
    const prof = x => kind === 'wave' ? top + H * 0.07 * Math.cos(x / L * Math.PI * k) : kind === 'crenel' ? top + H * 0.1 * smooth(-0.15, 0.15, Math.sin(x / L * Math.PI * (k * 2 + 1))) : top
    const balls = kind === 'balls' ? Array.from({ length: k + 2 }, (_, i) => [((i / (k + 1)) * 2 - 1) * (L - T), top + T * 0.85]) : []
    return { lo: [-L - T, 0, -T * 1.6], hi: [L + T, top + T * 1.9 + H * 0.12, T * 1.6], stems: true, f(x, y, z) {
      let d = smax(rbox(x, y, z, [0, H * 0.5, 0], [L - T * 0.5, H * 0.55, T * 0.55], T * 0.45), y - prof(x), T * 0.35)
      for (const [bx, by] of balls) d = smin(d, sph(x, y, z, [bx, by, 0], T * 0.75), T * 0.3)
      if (win) d = smax(d, -Math.min(rbox(x, y, z, [cx, wy, 0], [ww, wy * 0.6, T * 3], 0), Math.hypot(x - cx, y - wy * 1.6) - ww), T * 0.2)
      return d
    } }
  },
  arch(H, r, g) {
    const P = H * r.range(0.11, 0.15), D = H * r.range(0.11, 0.17), hp = H * r.range(0.42, 0.55), R = H * 0.93 - hp - P, fin = r.chance(0.6)
    return { lo: [-R - P * 2, 0, -D * 1.8], hi: [R + P * 2, H * 1.1, D * 1.8], stems: true, f(x, y, z) {
      let d = Math.min(rbox(x, y, z, [-R, hp * 0.5, 0], [P * 0.6, hp * 0.5, D * 0.6], P * 0.4), rbox(x, y, z, [R, hp * 0.5, 0], [P * 0.6, hp * 0.5, D * 0.6], P * 0.4))
      d = smin(d, smax(Math.max(Math.abs(Math.hypot(x, y - hp) - R) - P, Math.abs(z) - D) - P * 0.15, hp - y - P * 0.2, P * 0.3), P * 0.4)
      if (fin) for (const s of [-1, 1]) d = smin(d, sph(x, y, z, [s * R * 1.12, hp + P * 0.8, 0], P * 0.75), P * 0.2)
      return d
    } }
  },
  spiral(H, r, g) {
    const Ht = H * 0.9, R0 = H * r.range(0.2, 0.3), turns = r.range(3, 5), rs = R0 * r.range(0.3, 0.42), P = Ht / turns
    return { lo: [-R0 - rs * 1.5, 0, -R0 - rs * 1.5], hi: [R0 + rs * 1.5, H * 1.02, R0 + rs * 1.5], trunk: [[[0, 0, 0], rs * 0.35], [[0, Ht, 0], rs * 0.15]], f(x, y, z) {
      const th = Math.atan2(z, x) / TAU, k0 = Math.floor((y / P) - th); let d = 1e3
      for (const k of [k0, k0 + 1]) { const s = clamp((th + k) * P, rs * 0.8, Ht), R = R0 * (1 - s / Ht * 0.82), tr = rs * (1 - s / Ht * 0.55); d = Math.min(d, Math.hypot(Math.hypot(x, z) - R, y - s) - tr) }
      return smin(d, sph(x, y, z, [0, Ht, 0], rs * 1.15), rs * 0.4)
    } }
  },
  stack(H, r, g) {
    const n = r.int(3, 5), balls = []; let y = H * r.range(0.12, 0.22), rad = H * r.range(0.15, 0.2)
    for (let i = 0; i < n && y < H; i++) { const sq = r.range(0.55, 1); balls.push({ c: [r.range(-0.03, 0.03) * H, y + rad * sq, r.range(-0.03, 0.03) * H], r: rad, s: [1, sq, 1] }); y += rad * sq * 2 + H * r.range(0.04, 0.1); rad *= r.range(0.62, 0.82) }
    const sc = (H * 0.98) / (y - H * 0.02); for (const b of balls) { b.c[1] *= Math.min(1, sc); }
    const top = balls[balls.length - 1]
    return { lo: [-H * 0.3, 0, -H * 0.3], hi: [H * 0.3, H * 1.05, H * 0.3], trunk: [[[0, 0, 0], H * 0.025], [top.c, H * 0.012]], f(x, y, z) { let d = 1e3; for (const b of balls) d = Math.min(d, sph(x, y, z, b.c, b.r, b.s)); return d } }
  },
  ring(H, r, g) {
    const t = H * r.range(0.06, 0.09), R = (H - t * 2.4) * 0.48, cy = H - R - t, two = r.chance(0.5), tilt = r.range(-0.4, 0.4)
    return { lo: [-R - t * 2, 0, -R - t * 2], hi: [R + t * 2, H * 1.02, R + t * 2], trunk: [[[0, 0, 0], t * 0.5], [[0, cy - R, 0], t * 0.35]], f(x, y, z) {
      const c = Math.cos(tilt), s = Math.sin(tilt), X = x * c - z * s, Z = x * s + z * c, Y = y - cy
      let d = Math.hypot(Math.hypot(X, Y) - R, Z) - t
      if (two) d = Math.min(d, Math.hypot(Math.hypot(Z, Y) - R * 0.92, X) - t * 0.9)
      return smin(d, sph(x, y, z, [0, t * 1.3, 0], t * 1.5, [1.3, 0.8, 1.3]), t)
    } }
  },
}
/** A trefoil knot of hedge, built as a skeleton so the field only looks at the stretch nearby. */
function knot(H, r) {
  const S = H / 7.4, w = S * r.range(0.45, 0.6), M = 90, nodes = Array.from({ length: M + 1 }, (_, i) => { const t = i / M * TAU; return { p: [(Math.sin(t) + 2 * Math.sin(2 * t)) * S, (Math.cos(t) - 2 * Math.cos(2 * t)) * S * 0.9 + 3.2 * S + w, -Math.sin(3 * t) * S * 1.2], r: w, t: i / M, flex: 0, phase: 0 } })
  return { limbs: [{ nodes, depth: 0 }], w, foot: nodes.reduce((a, n) => n.p[1] < a.p[1] ? n : a) }
}

const plan = ctx => ctx.once('hedge', r => ({ shape: r.weighted({ wall: 2, arch: 2, spiral: 2, stack: 2, ring: 1.5, knot: 1.5 }), buds: r.pick(['scatter', 'bands', 'spiral', 'rows']), lump: r.range(0.6, 1.4), leaf: r.range(0.8, 1.25), urn: r.chance(0.45), budSize: r.range(0.8, 1.3) }))

export function hedgewall(ctx, m) {
  const { rng, g, pal, height: H } = ctx, o = plan(ctx), seed = rng.range(0, 99), up = [0, 1, 0]
  let S, field = null
  if (o.shape === 'knot') { const k = knot(H, rng); field = limbField(k, { blend: 0.4, cut: false }); S = { lo: field.min.map(v => v - k.w), hi: field.max.map(v => v + k.w), trunk: [[[0, 0, 0], k.w * 0.4], [k.foot.p, k.w * 0.3]], f: null } }
  else S = SHAPES[o.shape](H, rng, g)
  // The clipped growth thickens into a collar where the old wood goes into it, so the trunk is not a stick pushed into a ball.
  if (S.trunk) {
    const [[a, ra], [b, rb]] = S.trunk, ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2, rw = Math.min(ra, rb) * 0.6, k = H * 0.02
    const wood = (x, y, z) => { const t = clamp(((x - a[0]) * ab[0] + (y - a[1]) * ab[1] + (z - a[2]) * ab[2]) / l2); return Math.hypot(x - a[0] - ab[0] * t, y - a[1] - ab[1] * t, z - a[2] - ab[2] * t) - rw }
    if (S.f) { const f0 = S.f; S.f = (x, y, z) => smin(f0(x, y, z), wood(x, y, z), k) }
    else { const n0 = field.near; field = { ...field, near: (x, y, z, R) => { const fl = n0(x, y, z, R); return fl ? (X, Y, Z) => smin(fl(X, Y, Z), wood(X, Y, Z), k) : Math.abs(wood(x, y, z)) < R + k ? (X, Y, Z) => wood(X, Y, Z) : null } } }
  }
  const urn = o.urn && o.shape !== 'wall' && o.shape !== 'arch', y0 = urn ? H * 0.16 : 0, A = H * 0.012 * o.lump, cut = S.stems ? H * 0.06 : 0
  // Clipped growth: big soft lumps plus a fine leafy roughness, floored where it meets the ground or the planter.
  const lumps = (x, y, z) => A * (0.6 * noise(x / H * 9 + seed, y / H * 9, z / H * 9) + 0.4 * noise(x / H * 34, y / H * 34 + seed, z / H * 34))

  const near = (x, y, z, R) => {
    const fl = field ? field.near(x, y - y0, z, R + A * 2) : null
    if (field && !fl) return null
    const d0 = field ? fl(x, y - y0, z) : S.f(x, y - y0, z)
    if (!field && Math.abs(d0) > R + A * 2 + H * 0.015) return null
    return (X, Y, Z) => Math.max((field ? fl(X, Y - y0, Z) : S.f(X, Y - y0, Z)) + lumps(X, Y, Z), y0 + cut - Y)
  }
  const from = m.n, cell = H / (ctx.detail > 0.6 ? 56 : ctx.detail > 0.3 ? 40 : 28)
  const res = implicit(m.at(), { min: [S.lo[0], S.lo[1] + y0, S.lo[2]], max: [S.hi[0], S.hi[1] + y0, S.hi[2]], cell, near, write(x, y, z, nx, ny, nz) {
    const k = fbm(x / H * 14 + seed, y / H * 14, z / H * 14, 3), [f1] = cells(x / H * 38 + seed, y / H * 38, z / H * 38), leafy = smooth(0.15, 0.55, f1)
    m.root([x - nx * H * 0.1, y - ny * H * 0.1, z - nz * H * 0.1], up, false).bind(clamp(y / H) * 0.12, x / H * 0.3).flex(0).skin(0.35, 0.35).ink(pal.leafAt(clamp(0.14 + k * 0.18 + (1 - leafy) * 0.1 + ny * 0.05)), 0.45 + 0.4 * (1 - leafy) + 0.15 * smooth(-0.5, 0.8, ny)).glow()
  } })
  const nv = res.vertices, P = i => [m.posA[(from + i) * 3], m.posA[(from + i) * 3 + 1], m.posA[(from + i) * 3 + 2]], N = i => [m.norA[(from + i) * 3], m.norA[(from + i) * 3 + 1], m.norA[(from + i) * 3 + 2]]
  if (!nv) return
  // Tiny packed leaves grown onto the clipped skin, each on its own pivot so it flutters and closes in the dry season.
  const nl = Math.round(Math.min(3500, nv * 0.5 * g.coverDensity) * Math.min(1, ctx.detail * 1.5)), ls = H * 0.02 * o.leaf
  for (let i = 0; i < nl; i++) {
    const j = Math.floor(rng.next() * nv), p = P(j), n = N(j); if (p[1] < y0 + cut + H * 0.01) continue
    const tg = norm(add(perp(n), mul(cross(n, perp(n)), rng.range(-1, 1)))), d = norm(add(add(mul(n, rng.range(0.25, 0.8)), mul(tg, 0.8)), [0, 0.25, 0])), s = ls * rng.range(0.7, 1.3), f = frame(mad(p, n, -s * 0.15), d, cross(d, n)), ph = rng.next()
    m.at(f, s).bind(clamp(p[1] / H) * 0.12, p[0] / H * 0.3)
    surface(m, 2, 3, (u, v) => { const x = (u - 0.5) * 2, w = Math.sin(Math.PI * Math.min(1, v * 0.95 + 0.05)) ** 0.8 * 0.32; return [x * w, v, x * x * w * 0.4 + v * v * 0.12] }, { thin: true, paint: (u, v) => m.flex(0.15, v, ph).skin(0.5, 0.75).ink(pal.leafAt(clamp(0.28 + v * 0.3 + rng.range(-0.1, 0.12) + p[1] / H * 0.15)), 0.6 + 0.4 * v).glow() })
  }
  m.at()
  // Lit buds sit in the clipped faces in the plant's own pattern.
  const pat = (p, n) => { const th = Math.atan2(p[2], p[0]); return o.buds === 'bands' ? Math.sin(p[1] / H * 26) : o.buds === 'spiral' ? Math.sin(th * 3 + p[1] / H * 18) : o.buds === 'rows' ? Math.sin(p[0] / H * 22) * Math.sin(p[1] / H * 22) : 1 }
  const nb = ctx.count(Math.round(g.buds)), bs = H * 0.011 * o.budSize; let placed = 0
  for (let tries = 0; tries < nb * 12 && placed < nb; tries++) {
    const j = Math.floor(rng.next() * nv), p = P(j), n = N(j); if (p[1] < y0 + cut + H * 0.03 || pat(p, n) < 0.82) continue
    placed++; m.at().bind(clamp(p[1] / H) * 0.12, p[0] / H * 0.3).flex(0)
    turned(m, mad(p, n, -bs * 0.6), norm(add(n, mul(rng.dir(), 0.2))), bs * rng.range(0.7, 1.3), PROFILES.bead, { sides: ctx.sides(7), paint: v => m.skin(0.7, 0.9, 0.2).ink(pal.nubAt(0.4 + v * 0.6)).glow(placed % 3 ? pal.glow2 : pal.glow, (0.4 + v * 0.6) * ctx.lit) })
  }
  // Old wood: a trunk under topiary, or many crooked stems under a hedge.
  const bark = (pts, r0, r1, ph) => { m.at(); tube(m, curve(pts, ctx.k(14, 6)), { sides: ctx.sides(9), cap: 'round', radius: t => mix(r0, r1, t) * (1 + 0.15 * Math.sin(t * 23 + ph * 9)) * (1 + 0.6 * Math.exp(-t * 14)), paint: (t, a, p) => m.root(p, up, false).bind(0, 0).flex(0).skin(0.15, 0.3).ink(ctx.mark(pal.stemAt(0.05 + t * 0.35).map(c => c * (0.8 + 0.2 * Math.sin(a * 5 + t * 30))), p, t), ctx.ground(p)).glow(pal.glow, smooth(0.85, 1, Math.sin(a * 5 + t * 30)) * 0.2 * ctx.lit) }) }
  if (S.trunk) { const [[a, ra], [b, rb]] = S.trunk, top = add(b, [0, y0, 0]), foot = [0, y0 * 0.85, 0]; bark([foot, add(lerp(foot, top, 0.5), [rng.range(-1, 1) * H * 0.015, 0, rng.range(-1, 1) * H * 0.015]), top], ra, rb, 0.3) }
  if (S.stems) for (let i = 0, n = Math.round((S.hi[0] - S.lo[0]) / H * 5) + 2; i < n; i++) { const x = mix(S.lo[0] * 0.85, S.hi[0] * 0.85, (i + rng.next()) / n), z = rng.range(-1, 1) * (S.hi[2] * 0.3); if (S.f(x, cut + H * 0.03, z) > 0) continue; bark([[x, 0, z], [x + rng.range(-1, 1) * H * 0.02, cut * 0.6, z + rng.range(-1, 1) * H * 0.02], [x + rng.range(-1, 1) * H * 0.03, cut + H * 0.05, z]], H * 0.014, H * 0.009, i) }
  // A stone urn for the topiary to stand in.
  if (urn) {
    const R = Math.max(H * 0.14, (S.hi[0] - S.lo[0]) * 0.22), prof = v => table2(v, R, y0); m.at()
    surface(m, ctx.k(36, 14), ctx.k(16, 8), (u, v) => { const a = u * TAU, [r, y] = prof(v), fl = 1 + 0.03 * Math.abs(Math.cos(a * 8)) * smooth(0.3, 0.6, v); return [Math.cos(a) * r * fl, y, Math.sin(a) * r * fl] }, { loop: true, paint: (u, v, p) => { const k = 0.42 + 0.12 * fbm(p[0] / H * 20, p[1] / H * 20, p[2] / H * 20, 3); made(m, p); m.skin(0.05, 0.25).glow().ink([k * 0.98 + pal.base[0] * 0.1, k * 0.95 + pal.base[1] * 0.1, k * 0.9 + pal.base[2] * 0.1], v > 0.92 ? 0.35 : 0.55 + 0.45 * smooth(0, 0.6, v)) } })
  }
}
/** Urn profile: foot, belly, neck and lip, then in over the rim and down to the soil. v 0..1 -> [radius, height]. */
function table2(v, R, h) {
  const pts = [[0, 0], [0.55, 0], [0.62, 0.06], [0.5, 0.14], [0.78, 0.4], [0.88, 0.75], [1.02, 0.88], [1.05, 0.98], [0.95, 1], [0.9, 0.92], [0, 0.88]], f = v * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), t = f - i
  return [mix(pts[i][0], pts[i + 1][0], t) * R, mix(pts[i][1], pts[i + 1][1], t) * h]
}
