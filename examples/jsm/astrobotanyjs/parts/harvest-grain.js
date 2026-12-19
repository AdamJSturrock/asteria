// Grainfields: a patch of stalks under heavy ears. Every ear kind is its own organ; a patch grows one kind.
import { add, clamp, cross, frame, GOLDEN, lerp, mad, mix, mul, norm, perp, smooth, steer, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { blade, cane, GRAIN, hair, hang, hash2, level, onSide, onTip, pearl } from './harvest.js'

const along = (path, s) => { const f = clamp(s) * (path.length - 1), i = Math.min(path.length - 2, Math.floor(f)); return { p: lerp(path[i], path[i + 1], f - i), d: norm(sub(path[i + 1], path[i])) } }

/** Ears. (ctx, mesh, base, direction, length, plan), drawn in world space inside hang(). */
export const EARS = {
  /** Grains in a two-, three- or six-start helix round the rachis, each with a long awn. */
  spiral(ctx, m, b, d, L, o) {
    const { pal } = ctx, N = ctx.k(18, 6), pts = []; let q = b, e = d
    for (let i = 0; i <= N; i++) { pts.push(q); q = mad(q, e, L / N); e = norm(add(e, [0, -o.droop * 1.5 / N, 0])) }
    const fs = frames(pts), at = t => fs[Math.round(clamp(t) * N)], n = Math.max(14, ctx.count(o.grains)), R = L * o.fat, s = o.starts, step = o.turns * TAU / n * s
    const env = t => o.shape === 'spindle' ? Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9)) ** 0.6 : o.shape === 'club' ? (0.45 + 0.55 * t ** 0.8) * (1 - smooth(0.88, 1, t) * 0.6) : 1 - 0.55 * t
    tube(m, fs, { sides: ctx.sides(5), keepRoot: true, cap: 'point', radius: t => R * 0.3 * (1 - t * 0.5), paint: () => m.skin(0.4, 0.5).ink(pal.stemAt(0.9)).glow(pal.glow, 0.35 * ctx.lit) })
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, f = at(t), a = Math.floor(i / s) * step + (i % s) / s * TAU, side = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), w = env(t), k = R * 0.5 * (0.4 + 0.6 * w), gd = norm(add(f.y, mul(side, o.splay))), p = mad(f.o, side, R * 0.35 * w), lit = i % 3 === 0 ? 1 : 0.35
      turned(m, p, gd, k, GRAIN, { sides: ctx.sides(7), paint: v => m.skin(0.75, 0.85, 0.12).ink(pal.nubAt(clamp(0.05 + v * 0.8 + t * 0.15)), 0.5 + 0.5 * v).glow(pal.glow2, v ** 2.5 * lit * 0.9 * ctx.lit) })
      if (o.awn) { const al = L * o.awn * 0.6 * (0.6 + 0.4 * w), ad = norm(add(gd, mul(f.y, 1.1))), r = k * 0.16; turned(m, mad(p, gd, k * 2.9), ad, r, hair(al / r), { sides: 3, paint: v => m.skin(0.6, 0.4).ink(pal.threadAt(0.3 + v * 0.7)).glow(pal.glow2, v ** 6 * 0.7 * ctx.lit) }) }
    }
  },
  /** The top arches over and lets down strings of touching beads that swell towards their ends. */
  chain(ctx, m, b, d, L, o) {
    const { pal, rng } = ctx, h = level(d), sd = norm(cross([0, 1, 0], h)), N = ctx.k(12, 5), pts = []; let q = b, e = d
    for (let i = 0; i <= N; i++) { pts.push(q); q = mad(q, e, L * 0.4 / N); e = norm(add(e, add(mul(h, 0.8 / N), [0, -2 / N, 0]))) }
    tube(m, pts, { sides: ctx.sides(5), keepRoot: true, cap: 'point', radius: t => L * 0.012 * (1 - t * 0.5), paint: t => m.skin(0.4, 0.5).ink(pal.stemAt(0.85 + t * 0.15)).glow(pal.glow, 0.3 * ctx.lit) })
    for (let i = 0, k = o.branches; i < k; i++) {
      const t = 0.12 + 0.88 * i / Math.max(1, k - 1), f = pts[Math.round(t * N)], a = (i % 2 ? 1 : -1) * rng.range(0.5, 1.3), l = L * mix(0.85, 0.45, t) * rng.range(0.8, 1.1), M = ctx.k(10, 5), path = []
      let c = f, g = norm(add(add(mul(sd, Math.sin(a)), mul(h, Math.cos(a) * 0.5)), [0, -0.2, 0]))
      for (let j = 0; j <= M; j++) { path.push(c); c = mad(c, g, l / M); g = steer(g, [0, -1, 0], 0.22) }
      tube(m, path, { sides: 3, keepRoot: true, cap: 'none', radius: () => L * 0.005, paint: s => m.skin(0.5, 0.5).ink(pal.threadAt(0.2 + s * 0.5)).glow(pal.glow, 0.2 * ctx.lit) })
      for (let s = 0.1, j = 0; s < 1;) { const u = along(path, s), r = L * o.bead * mix(0.5, 1, s ** 0.7) * (j % 3 === 2 ? 1.15 : 1); pearl(ctx, m, mad(u.p, u.d, r), r, u.d, { tone: 0.25 + s * 0.5, clear: o.clear && r > L * o.bead * 0.75, lit: j % 3 === 2 ? 1 : 0.45, seed: i + j }); s += r * 2.1 / l; j++ }
    }
  },
  /** A loose head of branchlets, each feathered with hairs and seeds: a torch that stands or a fountain that falls. */
  plume(ctx, m, b, d, L, o) {
    const { pal, rng } = ctx, n = Math.max(5, ctx.count(o.plumes)), x = perp(d), z = cross(d, x)
    tube(m, [b, mad(b, d, L * 0.25), mad(b, d, L * 0.45)], { sides: ctx.sides(5), keepRoot: true, cap: 'point', radius: t => L * 0.014 * (1 - t * 0.6), paint: () => m.skin(0.4, 0.5).ink(pal.stemAt(0.92)).glow() })
    for (let i = 0; i < n; i++) {
      const t = i / n, a = i * GOLDEN, rad = add(mul(x, Math.cos(a)), mul(z, Math.sin(a))), goal = o.torch ? norm(add(mul(d, 1.4), mul(rad, 0.3))) : norm(add(mul(rad, 0.8), [0, -1, 0])), l = L * mix(0.8, 0.42, t) * rng.range(0.85, 1.1), M = ctx.k(9, 4), path = []
      let c = mad(b, d, L * 0.42 * t), g = norm(add(d, mul(rad, o.pspread * (0.5 + 0.5 * t))))
      for (let j = 0; j <= M; j++) { path.push(c); c = mad(c, g, l / M); g = steer(g, goal, o.torch ? 0.08 : 0.2) }
      tube(m, path, { sides: 3, keepRoot: true, cap: 'point', radius: s => L * 0.006 * (1 - s * 0.6), paint: s => m.skin(0.5, 0.4).ink(pal.leafAt(0.6 + s * 0.4)).glow(pal.glow, s * 0.25 * ctx.lit) })
      for (let j = 0, k = ctx.count(o.hairs) + 2; j < k; j++) {
        const s = 0.15 + 0.85 * (j + 0.5) / k, u = along(path, s), sh = norm(cross(u.d, rad)), hd = norm(add(add(mul(u.d, 0.7), mul(sh, j % 2 ? 1 : -1)), mul(rad, 0.3))), hl = l * o.fluff * (1.1 - s * 0.6)
        turned(m, u.p, hd, hl * 0.055, hair(18), { sides: 3, paint: v => m.skin(0.7, 0.4).ink(pal.discAt(clamp(0.3 + v * 0.6 + s * 0.2))).glow(pal.glow, v * 0.3 * ctx.lit) })
        if (j % 2 === 0) turned(m, mad(u.p, hd, hl * 0.9), hd, hl * 0.1, PROFILES.drop, { sides: 5, paint: v => m.skin(0.7, 0.9).ink(pal.nubAt(0.5 + v * 0.5)).glow(pal.glow2, (0.3 + v * 0.6) * ctx.lit) })
      }
    }
  },
  /** Nothing on Earth: whorls of arching spokes stacked into a pagoda, a lit seed hanging from every spoke. */
  tiers(ctx, m, b, d, L, o) {
    const { pal } = ctx, x = perp(d), z = cross(d, x), J = o.whorls, S = o.spokes
    tube(m, [b, mad(b, d, L * 0.5), mad(b, d, L)], { sides: ctx.sides(6), keepRoot: true, cap: 'point', radius: t => L * 0.02 * (1 - t * 0.7), paint: t => m.skin(0.4, 0.5).ink(pal.stemAt(0.85 + t * 0.15)).glow(pal.glow, 0.35 * ctx.lit) })
    turned(m, mad(b, d, L * 0.98), d, L * 0.025, PROFILES.crystal, { sides: ctx.sides(6), paint: v => m.skin(0.7, 0.9, 0.3).ink(pal.nubAt(0.5 + v * 0.5)).glow(pal.glow2, 0.9 * ctx.lit) })
    for (let j = 0; j < J; j++) {
      const t = (j + 0.5) / J * 0.86, c = mad(b, d, L * t), sl = L * 0.45 * (1 - t * 0.6) * o.reach
      turned(m, mad(c, d, -sl * 0.05), d, sl * 0.09, [[0.5, 0], [1, 0.4], [0.7, 0.9], [0.3, 1.2]], { sides: ctx.sides(8), paint: v => m.skin(0.5, 0.6).ink(pal.backAt(0.3 + v * 0.5)).glow(pal.glow, v * 0.4 * ctx.lit) })
      for (let s = 0; s < S; s++) {
        const a = (s + j * 0.5) / S * TAU, rad = add(mul(x, Math.cos(a)), mul(z, Math.sin(a))), M = ctx.k(8, 4), path = []; let p = c, g = norm(add(rad, mul(d, o.lift)))
        for (let i = 0; i <= M; i++) { path.push(p); p = mad(p, g, sl / M); g = steer(g, [0, -1, 0], 0.17) }
        tube(m, path, { sides: ctx.sides(4), keepRoot: true, cap: 'none', radius: u => sl * 0.028 * (1 - u * 0.5), paint: u => m.skin(0.5, 0.5).ink(pal.backAt(0.3 + u * 0.6)).glow(pal.glow, u * 0.3 * ctx.lit) })
        const e = path[M], ed = norm(sub(path[M], path[M - 1]))
        turned(m, e, steer(ed, [0, -1, 0], 0.6), sl * 0.085, PROFILES[o.tdrop], { sides: ctx.sides(6), paint: v => m.skin(0.75, 0.9, 0.2).ink(pal.nubAt(0.3 + v * 0.7)).glow(pal.glow2, (0.3 + v * 0.6) * ctx.lit) })
        for (const u of [0.4, 0.7]) turned(m, path[Math.round(u * M)], norm(add(rad, d)), sl * 0.04, GRAIN, { sides: ctx.sides(5), paint: v => m.skin(0.6, 0.7).ink(pal.nubAt(0.1 + v * 0.6)).glow() })
      }
    }
  },
  /** The flowering top of a cob plant: a few drooping branches hung with pollen drops. */
  tassel(ctx, m, b, d, L, o) { EARS.plume(ctx, m, b, d, L, { ...o, plumes: 8, hairs: 7, torch: false, pspread: 0.9, fluff: 0.12 }) },
}

/** A cob on the side of the stalk: packed kernels in rows, a few lit from inside, husks peeled back, silk streaming. rs: radius of the stalk it sits on. */
export function cob(ctx, m, b, d, L, o, tower = false, rs = 0) {
  const { pal, rng } = ctx, R = L * o.cfat, rows = o.rows, rings = Math.max(8, Math.round(L / (TAU * R / rows) * 0.9)), f = frame(b, d), nu = ctx.k(rows * 3, 12), nv = ctx.k(rings * 3, 14)
  // The base closes round the stalk it grows on, so no open ring shows the stalk inside.
  const env = v => mix(rs * 1.15 / R, Math.sin(Math.PI * Math.min(1, 0.04 + v * 0.98)) ** 0.3 * (1 - 0.3 * v), smooth(0, 0.07, v))
  const cell = (u, v) => { const x = u * rows + v * o.twist * rows * 0.2, ci = Math.floor(x), cu = x - ci, y = v * rings + (((ci % 2) + 2) % 2) * 0.5 * o.stagger, ri = Math.floor(y), cv = y - ri; return { ci: ((ci % rows) + rows) % rows, ri, bump: (Math.sin(Math.PI * cu) * Math.sin(Math.PI * cv)) ** 0.5 } }
  const W = (a, r, y) => add(b, add(mul(f.x, Math.cos(a) * r), add(mul(f.y, y), mul(f.z, Math.sin(a) * r))))
  surface(m, nu, nv, (u, v) => W(u * TAU, R * env(v) * (0.88 + 0.14 * cell(u, v).bump), v * L), { loop: true, paint: (u, v) => { const c = cell(u, v), h = hash2(c.ci + 11, c.ri), lit = h > 0.78 ? 1 : 0, col = h > 0.5 ? pal.nubAt(0.3 + h * 0.6) : pal.discAt(0.15 + h); m.skin(0.6, 0.92, 0.15).ink(col.map(x => x * (0.35 + 0.65 * c.bump)), 0.6 + 0.4 * c.bump).glow(pal.glow2, lit * c.bump * 0.95 * ctx.lit) } })
  for (let i = 0; i < o.husks; i++) {
    const a0 = i / o.husks * TAU + rng.range(-0.3, 0.3), span = TAU / o.husks * (tower ? 0.85 : 0.7), Lh = L * (tower ? rng.range(0.45, 0.7) : rng.range(0.6, 0.95)), open = tower ? rng.range(1.6, 2.6) : rng.range(0.8, 1.6), from = tower ? 0 : 0.2
    surface(m, ctx.k(6, 3), ctx.k(14, 6), (u, v) => { const peel = R * open * smooth(from, 1, v) ** 1.3 * 3, r = R * (env(Math.min(v, 0.9)) * 1.06 + 0.05) + peel; return W(a0 + (u - 0.5) * span * (1 - v * 0.6), r, v * Lh - peel * 0.25) },
      { thin: true, paint: (u, v) => { const vein = Math.abs(Math.sin(u * 14)) ** 8; m.skin(0.8, 0.35).ink(pal.leafAt(clamp(0.3 + v * 0.55)).map(x => x * (0.8 + 0.2 * vein)), 0.55 + 0.45 * v).glow(pal.glow, vein * 0.25 * v * ctx.lit) } })
  }
  const tip = mad(b, f.y, L), fall = norm(add([0, -1, 0], mul(ctx.drift, 0.5)))
  for (let i = 0, n = ctx.count(26) + 5; i < n; i++) {
    const M = ctx.k(8, 4), pts = [], l = L * rng.range(0.3, 0.65); let p = mad(tip, rng.dir(), R * 0.15), g = norm(add(f.y, mul(rng.dir(), 0.7)))
    for (let j = 0; j <= M; j++) { pts.push(p); p = mad(p, g, l / M); g = steer(g, fall, 0.18) }
    tube(m, pts, { sides: 3, keepRoot: true, cap: 'point', radius: t => L * 0.005 * (1 - t * 0.5), paint: t => m.skin(0.7, 0.6).ink(pal.threadAt(0.3 + t * 0.7)).glow(pal.glow2, t ** 4 * 0.8 * ctx.lit) })
  }
}

const plan = ctx => ctx.once('grain', r => {
  const ear = r.weighted({ spiral: 3, chain: 2, plume: 2, cob: 1.4, tiers: 1.6 })
  return {
    ear, layout: r.weighted(ear === 'cob' ? { drift: 2, row: 2, clump: 1 } : { clump: 3, drift: 3, row: 1.2, ring: 1 }), inward: r.chance(0.4),
    len: { spiral: r.range(0.13, 0.2), chain: r.range(0.18, 0.26), plume: r.range(0.16, 0.24), tiers: r.range(0.16, 0.24), cob: r.range(0.1, 0.13) }[ear],
    nod: { spiral: r.range(0, 0.7), chain: r.range(0.8, 1.4), plume: r.range(0.3, 1.1), tiers: r.range(0, 0.4), cob: r.range(0, 0.15) }[ear],
    more: { spiral: 0.3, chain: 1.2, plume: 0.8, tiers: 0.6, cob: 0.5 }[ear],
    grains: r.int(36, 70), starts: r.pick([1, 2, 2, 3, 4]), turns: r.range(2.5, 7), fat: r.range(0.08, 0.13), splay: r.range(0.35, 1.2), awn: r.chance(0.75) ? r.range(0.5, 1.4) : 0, shape: r.pick(['spindle', 'club', 'taper']), droop: r.range(-0.2, 0.6),
    branches: r.int(4, 8), bead: r.range(0.035, 0.06), clear: r.chance(0.6),
    plumes: r.int(12, 22), hairs: r.int(10, 18), torch: r.chance(0.45), pspread: r.range(0.4, 1), fluff: r.range(0.2, 0.32),
    whorls: r.int(3, 6), spokes: r.int(6, 11), reach: r.range(0.7, 1.2), lift: r.range(0.2, 1), tdrop: r.pick(['drop', 'ball', 'crystal']),
    rows: 2 * r.int(6, 9), twist: r.chance(0.4) ? r.range(-1.5, 1.5) : 0, stagger: r.chance(0.6) ? 1 : 0, cfat: r.range(0.15, 0.22), husks: r.int(3, 6), cobs: r.int(1, 2), tower: r.chance(0.88),
    blades: r.int(2, 4), leafW: r.range(0.7, 1.3),
  }
})

/** Where the stalks stand: a clump that fans, a drift, a planted row, or a ring. */
function layout(o, n, H, spread, rng) {
  const out = []
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.5) / n), a = i * GOLDEN + rng.range(-0.3, 0.3), ray = [Math.cos(a), 0, Math.sin(a)]
    if (o.layout === 'clump') { const r = H * 0.05 * q; out.push({ p: [ray[0] * r, 0, ray[2] * r], out: ray, lean: spread * (0.08 + 0.5 * q), tall: (1 - 0.3 * q * q) * rng.range(0.85, 1.05) }) }
    else if (o.layout === 'drift') { const r = H * mix(0.25, 0.55, spread) * q; out.push({ p: [ray[0] * r, 0, ray[2] * r * 0.75], out: ray, lean: 0.05 + 0.12 * q, tall: (1 - 0.25 * q * q) * rng.range(0.82, 1.06) }) }
    else if (o.layout === 'row') { const W = H * mix(0.45, 0.8, spread), x = ((i + rng.range(0.2, 0.8)) / n * 2 - 1) * W, z = rng.range(-1, 1) * H * 0.04 + (i % 2 ? 1 : -1) * H * 0.04; out.push({ p: [x, 0, z], out: norm([rng.range(-0.3, 0.3), 0, z < 0 ? -1 : 1]), lean: rng.range(0.03, 0.15), tall: (1 - 0.18 * (x / W) ** 2) * rng.range(0.85, 1.05) }) }
    else { const b = i / n * TAU + rng.range(-0.1, 0.1), r = H * mix(0.22, 0.4, spread) * rng.range(0.85, 1.12); out.push({ p: [Math.cos(b) * r, 0, Math.sin(b) * r], out: [Math.cos(b), 0, Math.sin(b)], lean: rng.range(0.1, 0.3) * (o.inward ? -1 : 1), tall: rng.range(0.8, 1.05) }) }
  }
  return out
}

export function grainfield(ctx, m) {
  const { rng, g, height: H } = ctx, o = plan(ctx), isCob = o.ear === 'cob'
  const n = Math.max(o.layout === 'row' ? 10 : 7, Math.round(g.arms * { spiral: 1, chain: 0.7, plume: 0.6, tiers: 0.55, cob: 0.22 }[o.ear])), wind = mul(level(ctx.drift), g.lean * 0.3), r0 = H * g.girth * (isCob ? 1.45 : 1)
  layout(o, n, H, g.spread, rng).forEach((f, i) => {
    const Ls = H * f.tall, k = clamp(Ls / H), ph = 0.25 + rng.range(-0.05, 0.05), A = Ls * 0.2, N = ctx.k(32, 10), pts = [], nod = g.nod * o.nod * rng.range(0.7, 1.25), bow = norm(add(mul(f.out, 0.6), [0, -1, 0]))
    let p = f.p, d = norm(add(add([0, 1, 0], mul(f.out, f.lean)), wind))
    for (let j = 0; j <= N; j++) { pts.push(p); p = mad(p, d, Ls / N); d = norm(add(d, mul(bow, nod * 2.6 / N * smooth(0.5, 1, j / N)))) }
    const joints = isCob ? [0.08, 0.19, 0.3, 0.41, 0.52, 0.63, 0.74] : [0.14, 0.33, 0.55, 0.74], s = cane(ctx, m, pts, { r0: r0 * rng.range(0.85, 1.15), r1: r0 * 0.55, joints, k, phase: ph, amp: A, sides: isCob ? 9 : 6 })
    // Leaves alternate up the stalk, two ranks, as grasses grow them.
    const side0 = rng.range(0, TAU)
    for (let j = 0, nl = isCob ? o.blades + 1 : o.blades; j < nl; j++) {
      const t0 = joints[isCob ? [0, 1, 2, 5, 6][j] : j], fr = s.at(t0), sa = side0 + j * Math.PI + rng.range(-0.4, 0.4), out = [Math.cos(sa), 0, Math.sin(sa)], Ll = Ls * rng.range(0.3, 0.48) * (isCob ? 1.3 : 1), W = Ls * (isCob ? 0.034 : 0.026) * o.leafW, dl = norm(add(fr.y, mul(out, 0.75)))
      m.bind(t0 * k, ph); hang(m, fr.o, dl, onSide(fr.o, Ll, A, t0, ph), () => blade(ctx, m, fr.o, dl, out, Ll, W, { droop: rng.range(0.5, 1.3) * (isCob ? 1.4 : 1), ruffle: isCob ? 0.12 : 0, fold: isCob ? 0.15 : 0.3, glow: 0.12 }))
    }
    // A few short blades at the foot, the newest growth.
    for (let j = 0, nb = o.layout === 'clump' ? 0 : ctx.count(2); j < nb; j++) { const a = rng.range(0, TAU), out = [Math.cos(a), 0, Math.sin(a)], Lb = Ls * rng.range(0.12, 0.22), dl = norm(add([0, 1, 0], mul(out, 0.6))); m.bind(0, ph); hang(m, f.p, dl, q => [Lb * 0.25, clamp(q[1] / (Lb * 0.8)), ph + j * 0.1], () => blade(ctx, m, add(f.p, mul(out, r0)), dl, out, Lb, Ls * 0.02, { droop: rng.range(0.6, 1.4), glow: 0.1 })) }
    const e = s.fs[s.fs.length - 1], Le = H * o.len * g.tipSize * rng.range(0.85, 1.15)
    m.bind(k, ph)
    if (isCob && o.tower) { const Lt = Le * 2.2; hang(m, e.o, e.y, onTip(e.o, Lt, A, ph, 0.3), () => cob(ctx, m, mad(e.o, e.y, -Lt * 0.05), e.y, Lt, o, true, r0 * 0.7)) }
    else hang(m, e.o, e.y, onTip(e.o, Le, A, ph, o.more), () => EARS[isCob ? 'tassel' : o.ear](ctx, m, e.o, e.y, Le, o))
    if (isCob) for (let j = 0; j < (o.tower ? o.cobs - 1 : o.cobs); j++) {
      const t0 = joints[3 + j], fr = s.at(t0), sa = side0 + (j + 0.5) * Math.PI, out = [Math.cos(sa), 0, Math.sin(sa)], Lc = H * o.len * g.tipSize * 1.7 * rng.range(0.85, 1.1), cd = norm(add(fr.y, mul(out, 1.1))), b = mad(fr.o, out, r0 * 1.4)
      m.bind(t0 * k, ph); hang(m, b, cd, onSide(b, Lc, A, t0, ph), () => { tube(m, [fr.o, mad(fr.o, cd, Lc * 0.08), mad(b, cd, Lc * 0.14)], { sides: ctx.sides(7), keepRoot: true, radius: t => r0 * mix(0.9, 0.7, t), paint: t => m.skin(0.3, 0.5).ink(ctx.pal.stemAt(0.5 + t * 0.2)).glow() }); cob(ctx, m, mad(b, cd, Lc * 0.1), cd, Lc, o, false, r0 * 0.75) })
    }
  })
}
