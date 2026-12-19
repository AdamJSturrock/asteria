// Sea lilies: a stalk of star-shaped columnals with whorls of cirri, a cup of plates, and arms that fork,
// feather with pinnules and curl inwards at the tips, opening like a parasol into the current.
import { add, clamp, cross, dirToLocal, len, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { fbm } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { limbTube, STEMS } from './stems.js'
import { ORGANS } from './organs.js'
import { DRIFT, floorOf, headScale, mixc, out, pathLimb, shade, streamPath, UP, WORLD_FLOOR } from './tide-kit.js'

export const LILY_PLANS = { tall: 3, garden: 2.6, crook: 1.6, star: 1.6, spiral: 1.2 }
export const lilyOptions = (rng, g = {}, plan = rng.weighted(LILY_PLANS)) => {
  const o = {
    plan, pose: rng.weighted({ parasol: 3, open: 2.5, tulip: 1.5, stream: 1.5 }), levels: rng.weighted({ 1: 1.2, 2: 3, 3: 2 }) | 0, primaries: 5,
    length: (g.tendrilLength ?? 1.4) * rng.range(2.5, 3.6), width: rng.range(0.12, 0.16), first: rng.range(0.06, 0.18), split: rng.range(0.12, 0.26), fan: rng.range(0.25, 0.5),
    curl: (g.curl ?? 0.8) * rng.range(2, 5), pinnule: rng.range(6, 10), gap: rng.range(1.4, 2), depth: rng.range(0.6, 1.1), lobes: rng.range(0.04, 0.12), beads: rng.chance(0.55), plates: rng.int(2, 4),
  }
  if (plan === 'star') Object.assign(o, { primaries: 10, levels: rng.chance(0.5) ? 1 : 0, length: o.length * 1.2, pose: rng.pick(['stream', 'open', 'parasol']), depth: 0.35 })
  if (plan === 'crook') o.pose = rng.pick(['stream', 'tulip', 'open'])
  return o
}

/** Stalks after their plan. Tips carry R, the radius of the cup. */
FORMS.lily = (rng, g) => {
  const H = g.height, plan = g.lily?.plan ?? rng.weighted(LILY_PLANS), G = new Grower(rng), k = g.k ?? (n => n), r0 = H * (g.girth ?? 0.011), feet = []
  const stalk = (foot, L, r, R, { goal = norm(add(UP, mul(DRIFT, 0.5))), pull = 1, ease = -0.2, wob = 0.15, d = UP, helix = 0 } = {}) => {
    let pts = streamPath([foot[0], 0, foot[2]], d, L, { steps: k(24, 12), goal, pull, ease, wob: wob * (g.wander ?? 0.4), freq: 3, q: rng.range(0, 9) })
    if (helix) { const fs = frames(pts), tw = rng.range(1.5, 2.6) * rng.sign(); pts = fs.map(f => { const a = f.t * tw * TAU, h = helix * smooth(0, 0.2, f.t) * (1 - 0.3 * f.t); return add(f.o, add(mul(f.x, Math.cos(a) * h), mul(f.z, Math.sin(a) * h))) }) }
    const l = pathLimb(G, pts, u => r * (1 + 0.5 * Math.exp(-u * 30)) * mix(1, 0.72, u)); feet.push(foot)
    const t = G.tips[G.tips.length - 1]; t.R = R * 0.72; return l
  }
  if (plan === 'garden') {
    const n = rng.int(3, 6)
    for (let i = 0; i < n; i++) { const a = i * 2.39996 + rng.range(-0.4, 0.4), dd = i ? H * rng.range(0.05, 0.14) : 0, s = i ? rng.range(0.4, 0.85) : 1; stalk([Math.cos(a) * dd, 0, Math.sin(a) * dd], H * 0.66 * s, r0 * mix(0.7, 1, s), H * 0.085 * mix(0.65, 1, s), { d: out(a, i ? rng.range(0.15, 0.45) : 0.05), wob: 0.4 }) }
  } else if (plan === 'crook') {
    const n = rng.int(1, 2)
    for (let i = 0; i < n; i++) { const a = rng.range(0, TAU); stalk([Math.cos(a) * H * 0.03 * i, 0, Math.sin(a) * H * 0.03 * i], H * rng.range(0.9, 1.1) * (i ? 0.75 : 1), r0, H * 0.085, { goal: norm(add(mul(DRIFT, 1), [0, -0.9, 0])), pull: 6, ease: -0.35, d: out(a + Math.PI, 0.15) }) }
  } else if (plan === 'star') stalk([0, 0, 0], H * rng.range(0.1, 0.18), r0 * 1.6, H * 0.13, { wob: 0 })
  else if (plan === 'spiral') stalk([0, 0, 0], H * 0.7, r0, H * 0.095, { helix: H * rng.range(0.03, 0.06), wob: 0.05 })
  else stalk([0, 0, 0], H * rng.range(0.55, 0.72), r0, H * rng.range(0.09, 0.12), { wob: 0.22, pull: 1.6 })
  for (const t of G.tips) t.lily = true
  return Object.assign(G.done(), { feet, plan })
}

/** A stalk of columnals: star-shaped section, a groove at every joint, a swollen nodal every few, each with a whorl of five cirri. */
STEMS.columnal = (ctx, m, sk) => {
  const { rng, pal } = ctx, star = rng.range(0.06, 0.2), step = rng.range(0.7, 1.1), every = rng.int(3, 5), Ltot = sk.length ?? ctx.height
  m.skin(0.35, 0.6)
  for (const l of sk.limbs) {
    const r = l.nodes[Math.round(l.nodes.length * 0.6)].r, st = r * step * 2, rows = Math.min(14, Math.max(2, Math.round((l.nodes[l.nodes.length - 1].len - l.nodes[0].len) / st * 3.2 / (l.nodes.length - 1))))
    const joint = T => { const u = T * Ltot / st, f = u - Math.floor(u), nod = Math.floor(u) % every === 0; return { g: Math.exp(-((f - 0.5) ** 2) * 60), nod } }
    limbTube(ctx, m, l, {
      sides: 15, dense: rows, section: a => 1 + star * Math.cos(a * 5),
      swell: (t, T) => { const j = joint(T); return 1 - 0.13 * j.g + (j.nod ? 0.16 * (1 - j.g) : 0) },
      color: (t, T, a) => { const j = joint(T), c = pal.stemAt(T); return shade(c, (1 - 0.3 * j.g) * (0.85 + 0.15 * Math.cos(a * 5)) * (j.nod ? 1.08 : 1)) },
      glow: (t, T) => { const j = joint(T); return j.nod && j.g > 0.6 ? [pal.glow2, 0.2 * ctx.lit] : null },
    })
    // Cirri: whorls of five jointed hooks at the nodals, curling down.
    if (l.depth) continue
    const fs = frames(l.nodes.map(n => n.p)), L = fs.length_, N = l.nodes.length - 1
    for (let s = st * every * 0.5 + st * every * rng.int(1, 3); s < L * 0.9; s += st * every * rng.int(1, 2)) {
      const t = s / L, f = fs[Math.round(t * N)], n = l.nodes[Math.round(t * N)], cl = n.r * rng.range(5, 9) * (1 - t * 0.5), a0 = rng.range(0, TAU)
      m.bind(n.flex, n.phase)
      for (let i = 0; i < 5; i++) {
        const a = a0 + i / 5 * TAU, side = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), pts = streamPath(mad(f.o, side, n.r * 0.8), norm(add(side, mul(f.y, 0.3))), cl, { steps: ctx.k(7, 4), goal: [0, -1, 0], pull: 2.5, curl: 1.2, curlAxis: norm(cross(side, UP)), from: 0.6, floor: WORLD_FLOOR })
        tube(m, pts, { sides: ctx.sides(5), radius: q => n.r * 0.16 * (1 - 0.5 * q) * (1 - 0.18 * Math.abs(Math.sin(q * 18))), paint: q => m.flex(cl * 0.4, q, n.phase + i * 0.2).ink(shade(mixc(pal.stemAt(n.t), pal.rim, q * 0.4), 0.8 + 0.2 * Math.cos(q * 36)), 0.6 + 0.4 * q).glow() })
      }
    }
  }
}

/** Roots that crawl out over the floor and fork, jointed like the stalk. */
export function radix(ctx, m, feet, r) {
  const { rng, pal } = ctx
  m.skin(0.3, 0.5).bind(0, 0).flex(0)
  const root = (p, d, L, w, lv) => {
    const pts = streamPath(p, d, L, { steps: ctx.k(8, 4), goal: norm([d[0], -0.6, d[2]]), pull: 2.5, wob: 0.3, q: rng.range(0, 9) })
    for (const q of pts) q[1] = Math.max(q[1], w * 0.6)
    // Roots lying on the floor are stems, each ring about its own point: as parts they stretched along the ground on every beat.
    m.held = true; tube(m, pts, { sides: ctx.sides(6), radius: t => w * (1 - 0.45 * t) * (1 - 0.15 * Math.abs(Math.sin(t * 14))), paint: (t, a, P) => m.root(pts[Math.round(t * (pts.length - 1))], [0, 1, 0], false).ink(shade(pal.stemAt(0.15 + t * 0.2), 0.8 + 0.2 * Math.cos(t * 28)), 0.7 + 0.3 * ctx.ground(P)).glow() }); m.held = false
    if (lv < 2) for (let i = 0; i < 2; i++) { const e = pts[pts.length - 1], dd = norm(add(d, mul(perp(d), (i ? 1 : -1) * rng.range(0.5, 1)))); root(e, [dd[0], -0.1, dd[2]], L * rng.range(0.5, 0.75), w * 0.6, lv + 1) }
  }
  for (const f of feet) { const n = rng.int(4, 7); for (let i = 0; i < n; i++) { const a = i / n * TAU + rng.range(-0.3, 0.3); root([f[0], r * 0.8, f[2]], [Math.cos(a), -0.15, Math.sin(a)], r * rng.range(5, 8), r * 0.7, 0) } }
}

/** The crown: a cup of plates, then arms that fork, feather and curl. R is the cup's radius. */
export function crinoid(ctx, m, f, R, tip, opts) {
  let o = opts
  const { rng, pal } = ctx, lit = ctx.lit, up = dirToLocal(f, UP), drift = dirToLocal(f, DRIFT), c = clamp((tip?.r ?? R * 0.2) / R, 0.1, 0.6), D = o.depth, ph = rng.range(0, 1)
  m.at(f, R).flex(0)
  // Cup: five-lobed, in rows of plates, closed by a soft tegmen with a little vent.
  const rows = o.plates, plate = (a, v) => { const row = v * rows, ri = Math.floor(row), col = a / TAU * 5 + (ri % 2) * 0.5 - ph * 5; return Math.max(Math.abs(row - ri - 0.5), Math.abs(col - Math.floor(col) - 0.5)) * 2 }
  const cup = (a, v) => { const r = mix(c, 1, Math.sin(v * Math.PI / 2) ** 1.4) * (1 + o.lobes * Math.cos(a * 5 + ph * TAU) * v) * (1 - 0.04 * smooth(0.7, 1, plate(a, v)) * v), h = mix(-0.25, D, v); return [Math.cos(a) * r, h, Math.sin(a) * r] }
  m.skin(0.35, 0.65)
  surface(m, ctx.k(40, 15), ctx.k(10, 5), (u, v) => cup(u * TAU, v), { loop: true, paint: (u, v) => {
    const e = plate(u * TAU, v)
    m.ink(shade(mixc(mixc(pal.stemAt(0.9), pal.leafAt(0.35 + v * 0.3), v * 0.8), pal.rim, smooth(0.5, 0, e) * 0.25), 1 - 0.45 * smooth(0.72, 1, e)), 0.65 + 0.35 * v).glow(pal.glow, smooth(0.85, 1, e) * v * 0.3 * lit)
  } })
  surface(m, ctx.k(40, 15), ctx.k(6, 3), (u, v) => { const a = u * TAU, p = cup(a, 1), k = 1 - v; return [p[0] * k, D + 0.25 * Math.sin(v * Math.PI / 2) - 0.05 * v * v, p[2] * k] }, { loop: true, paint: (u, v) => m.ink(pal.discAt(0.5 + v * 0.4), 0.8).glow(pal.glow, v ** 4 * 0.5 * lit) })
  // Arms: each primary forks `levels` times; every branch continues one flex chain from the cup to its tip.
  const P = o.primaries, Ltot = o.length * rng.range(0.9, 1.1), w = o.width, pose = rng.chance(0.25) ? rng.pick(['parasol', 'open', 'tulip', 'stream']) : o.pose, crowd = o.crowns ?? 1
  const hs = headScale(ctx, R, o.own)
  o = { ...o, levels: crowd > 3 || hs < 0.7 ? Math.min(o.levels, hs < 0.5 ? 1 : 2) : o.levels, gap: o.gap * Math.max(1, Math.sqrt(crowd) / 1.5) / hs }
  const lean = { parasol: [1.35, -0.55, 0.45], open: [1.0, 0.15, 0.5], tulip: [0.38, 0.9, 0.2], stream: [0.9, 0.1, 1.1] }[pose]
  for (let i = 0; i < P; i++) {
    const a = (i + 0.5) / P * TAU + ph * TAU, rad = [Math.cos(a), 0, Math.sin(a)], tilt = lean[0] * rng.range(0.85, 1.1), d0 = norm(add(mul([0, 1, 0], Math.cos(tilt)), mul(rad, Math.sin(tilt))))
    const start = add(cup(a, 1), [0, 0.02, 0]), goal = norm(add(add(mul(up, lean[1]), mul(rad, 0.6)), mul(drift, lean[2])))
    branch(ctx, m, o, { p: start, d: d0, rad, goal, len: Ltot, seg: Ltot * o.first, w, lv: 0, a0: 0, ph: i / P + ph, lit, floor: floorOf(f, R) })
  }
  m.at()
}

function branch(ctx, m, o, s) {
  const { rng, pal } = ctx, last = s.lv >= o.levels, L = last ? s.len - s.a0 * s.len : s.seg, amp = s.len * 0.42, A0 = s.a0, A1 = last ? 1 : s.a0 + L / s.len
  const steps = ctx.k(Math.max(5, Math.round(L / s.w * (last ? 0.9 : 1.2))), 4), axis = norm(cross(s.rad, [0, 1, 0]))
  const pts = streamPath(s.p, s.d, L, { steps, goal: s.goal, pull: 2.2, ease: 0.1, wob: 0.1, q: rng.range(0, 9), curl: last ? o.curl * rng.range(0.7, 1.3) : 0, curlAxis: axis, from: 0.62, floor: s.floor })
  const w0 = s.w, w1 = last ? s.w * 0.35 : s.w * 0.8, joints = L / (s.w * 1.5)
  tube(m, pts, { sides: ctx.sides(6), cap: last ? 'round' : 'none', radius: t => mix(w0, w1, t) * (1 - 0.12 * Math.abs(Math.sin(t * joints * Math.PI)) ** 6),
    paint: t => m.flex(amp, mix(A0, A1, t), s.ph).skin(0.55, 0.55).ink(shade(pal.leafAt(0.3 + mix(A0, A1, t) * 0.6), 0.75 + 0.25 * Math.abs(Math.cos(t * joints * Math.PI))), 0.55 + 0.45 * Math.min(1, mix(A0, A1, t) * 3)).glow() })
  // Pinnules: alternate sides, leaning forward and towards the mouth, shorter near the tip.
  const fs = frames(pts), gap = s.w * o.gap, n = Math.floor(L / gap)
  const cnt = n > 0 ? ctx.count(n) : 0
  for (let k = 0; k < cnt; k++) {
    const t = (k + 0.5) / cnt, F = fs[Math.round(t * (fs.length - 1))], A = mix(A0, A1, t), side = norm(cross(F.y, [0, 1, 0])), sg = k % 2 ? 1 : -1
    const sd = len(side) > 0.2 ? side : F.x, d = norm(add(add(mul(sd, sg), mul(F.y, 0.65)), [0, 0.35, 0])), pl = s.w * o.pinnule * (1 - 0.55 * A ** 1.5) * smooth(0, 0.06, A) + s.w
    const q = streamPath(mad(F.o, d, mix(w0, w1, t) * 0.5), d, pl, { steps: 3, goal: norm(add(F.y, [0, 0.5, 0])), pull: 1.2, curl: 0.8, curlAxis: norm(cross(d, [0, 1, 0])), from: 0.3 })
    tube(m, q, { sides: 3, cap: 'point', radius: v => mix(w0, w1, t) * 0.32 * (1 - 0.55 * v), paint: v => m.flex(amp, A, s.ph).ink(mixc(pal.leafAt(0.5 + A * 0.4), pal.thread, v * 0.6), 0.6 + 0.4 * v).glow(pal.glow2, o.beads ? 0 : v ** 4 * 0.5 * ctx.lit) })
    if (o.beads && k % 2 === 0) turned(m, q[q.length - 1], norm(sub(q[q.length - 1], q[q.length - 2])), mix(w0, w1, t) * 0.32, PROFILES.ball, { sides: 5, paint: () => m.ink(pal.tip).glow(pal.glow2, 0.7 * s.lit) })
  }
  if (last) return
  // Fork: two children fan out round the crown, sharing the parent's chain.
  const e = pts[pts.length - 1], d = norm(sub(e, pts[pts.length - 2])), spread = o.fan * (1 - s.lv * 0.15)
  for (const sg of [-1, 1]) branch(ctx, m, o, { ...s, p: e, d: norm(rotate(d, s.rad, sg * spread)), rad: norm(rotate(s.rad, [0, 1, 0], sg * spread * 0.6)), seg: s.len * o.split, w: s.w * 0.82, lv: s.lv + 1, a0: A1, ph: s.ph + sg * 0.02 })
}

ORGANS.crinoid = (ctx, m, f, R, tip) => crinoid(ctx, m, f, R, tip, ctx.once('lily', rng => lilyOptions(rng, ctx.g)))
