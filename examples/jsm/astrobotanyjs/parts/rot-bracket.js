// Brackets: shelf fungi and the dead wood they eat. The wood is part of the plant: hollow, broken, its bark coming away.
import { add, clamp, cross, frame, GOLDEN, len, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { fbm, noise } from '../core/noise.js'
import { ramp, tune } from '../core/color.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { limbTube, STEMS } from './stems.js'
import { ORGANS } from './organs.js'
import { honey, res, shade, UP } from './rot.js'

/** Dead wood keeps a little of the palette: grey-brown bark, pale bare wood, a red-dark rotten heart. */
const brown = (c, k, L) => { const n = [0.13, 0.09, 0.06].map(x => x * L); return mixc(n, c, k) }
export const woodColours = ctx => ctx.once('wood-colours', rng => {
  const p = ctx.pal, k = rng.range(0.18, 0.38)
  return {
    bark: ramp([brown(tune(p.base, 0, 0.6), k, 0.35), brown(tune(p.stem, -0.1, 0.5), k, 0.75), brown(tune(p.top, -0.12, 0.4), k, 1.05)]),
    bare: ramp([brown(tune(p.rim, -0.38, 0.3), k * 0.6, 1.1), brown(tune(p.rim, -0.22, 0.25), k * 0.5, 1.9), brown(tune(p.thread, -0.15, 0.2), k * 0.4, 2.6)]),
    heart: ramp([brown(tune(p.base, -0.04, 0.9), 0.4, 0.25), brown(tune(p.throat, -0.25, 0.6), 0.35, 0.6), brown(tune(p.stem, -0.1, 0.7), 0.4, 0.9)]),
    end: ramp([brown(tune(p.base, 0, 0.5), k, 0.6), brown(tune(p.rim, -0.3, 0.3), k * 0.5, 1.2)]),
    moss: ramp([tune(p.top, -0.22, 0.9), tune(p.top, -0.08, 1), tune(p.disc, -0.1, 0.8)]),
  }
})

/** Bark: plates split by fissures, worn bare in patches. Returns { r, bare, groove } for a point at angle a, length s (metres) round a limb of radius r. */
const bark = (o, a, s, r) => {
  const c = Math.cos(a), si = Math.sin(a), k = 4.2, groove = smooth(0.0, 0.22, honey(c * k + o, si * k, s / r * 0.22)), bare = smooth(0.28, 0.4, fbm(c * 1.2 + o, si * 1.2, s / r * 0.3, 2))
  return { r: r * (1 + 0.065 * groove * (1 - bare) - 0.03 * bare + 0.015 * Math.sin(a * 23 + s / r * 2) * groove), bare, groove }
}

/**
 * A hollow, broken length of wood along a path: bark outside, a rotten heart inside, jagged ends that show the hollow.
 * Ends: 'open' (broken both ends, a log), 'top' (buried foot, broken top), 'closed' (rounded, for limbs). wall: thickness / radius.
 * All of the wood swells about one point, centre (world), so whatever limb a shelf is held on, it goes with the wood. seed: its
 * bark pattern, shared with the moss on it.
 */
export function hollow(ctx, m, pts, radius, { ends = 'open', wall = 0.22, jag = 0.5, glow = 0.15, seed, centre = [0, 0, 0] } = {}) {
  const { rng, pal } = ctx, W = woodColours(ctx), fs = frames(pts), L = fs.length_, o0 = rng.range(0, 90), o = seed ?? o0, lit = ctx.lit, R0 = radius(0.5)
  const spikes = Array.from({ length: 2 }, () => Array.from({ length: rng.int(2, 5) }, () => ({ a: rng.range(0, TAU), w: rng.range(0.2, 0.6), h: rng.range(0.4, 1.4) })))
  const tear = (a, e) => { let d = 0.35 + 0.25 * noise(Math.cos(a) * 2 + o + e * 9, Math.sin(a) * 2, 0); for (const q of spikes[e]) d += q.h * Math.max(0, 1 - Math.abs(Math.atan2(Math.sin(a - q.a), Math.cos(a - q.a))) / q.w) ** 2; return d * jag * R0 }
  const at = s => { const f = clamp(s / L) * (fs.length - 1), i = Math.min(fs.length - 2, Math.floor(f)), u = f - i, A = fs[i], B = fs[i + 1]; return { o: add(A.o, mul(sub(B.o, A.o), u)), x: norm(add(A.x, mul(sub(B.x, A.x), u))), z: norm(add(A.z, mul(sub(B.z, A.z), u))), t: s / L } }
  const n = ctx.k(Math.round(clamp(L / R0, 2, 8) * 5), 10), lipN = 3, rows = []
  // Rows: outer wall A -> B, over the B lip, inner wall B -> A, over the A lip. A buried foot needs no lip there.
  for (let i = 0; i <= n; i++) rows.push({ z: 0, s: i / n })
  for (let i = 1; i < lipN; i++) rows.push({ z: 1, s: 1, k: i / lipN })
  for (let i = n; i >= 0; i--) rows.push({ z: 2, s: i / n })
  for (let i = 1; i <= lipN; i++) rows.push({ z: 3, s: 0, k: i / lipN })
  const sA = a => ends === 'open' ? tear(a, 0) : 0, sB = a => L - (ends === 'closed' ? 0 : tear(a, 1))
  // A broken end bulges a little past the line of its tear.
  const where = (a, q) => {
    const s = q.z === 1 ? sB(a) : q.z === 3 ? sA(a) : mix(sA(a), sB(a), q.s), f = at(s), r = radius(f.t), b = bark(o, a, s, r), ri = r * (1 - wall) * (1 + 0.05 * noise(Math.cos(a) * 3 + o, Math.sin(a) * 3, s / r))
    const rr = q.z === 0 ? b.r : q.z === 2 ? ri : q.z === 1 ? mix(b.r, ri, q.k) : mix(ri, b.r, q.k), bulge = q.z === 1 && ends !== 'closed' ? 1 : q.z === 3 && ends === 'open' ? -1 : 0
    const p = mad(f.o, add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), rr)
    return { p: bulge ? mad(p, bulge > 0 ? fs[fs.length - 1].y : fs[0].y, bulge * Math.sin(q.k * Math.PI) * r * 0.06) : p, b, s, f }
  }
  m.at().flex(0).bind(0, 0)
  surface(m, ctx.k(120, 24), rows.length - 1, (u, v) => where(u * TAU, rows[Math.round(v * (rows.length - 1))]).p, {
    loop: true, paint: (u, v, p) => {
      const q = rows[Math.round(v * (rows.length - 1))], a = u * TAU, w = where(a, q), deep = q.z === 2 ? smooth(0, 0.35, Math.min(q.s, 1 - q.s) * L / R0) : 0
      let c, ao = ctx.ground(p)
      if (q.z === 0) { c = mixc(W.bark(0.35 + 0.35 * w.b.groove + 0.2 * fbm(p[0] * 3 + o, p[1] * 3, p[2] * 3, 2)), W.bare(0.35 + 0.4 * (0.5 + 0.5 * Math.sin(a * 40 + fbm(Math.cos(a) * 3, w.s * 3 / R0, o, 2) * 6))), w.b.bare); c = shade(c, 1 - 0.82 * (1 - w.b.groove) * (1 - w.b.bare)); ao *= 0.35 + 0.65 * w.b.groove }
      else if (q.z === 2) { c = shade(W.heart(0.3 + 0.4 * fbm(p[0] * 4 + o, p[1] * 4, p[2] * 4, 2)), 1 - deep * 0.55); ao *= 1 - deep * 0.6 }
      else c = W.end(0.4 + 0.3 * Math.sin(q.k * 26 + fbm(Math.cos(a) * 3 + o, Math.sin(a) * 3, q.z, 2) * 4))
      m.root(centre, UP, false).ink(c, ao).skin(0.12, q.z === 2 ? 0.25 : 0.12).glow(pal.glow, q.z === 2 ? deep * glow * lit * smooth(0.2, 0.6, fbm(p[0] * 6 + o, p[1] * 6, p[2] * 6, 2) + 0.4) : 0)
    },
  })
  return { at, L, sA, sB }
}
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

/** The trunk's bark pattern, drawn once per plant so the moss can find the bark it sits on. */
const barkSeed = ctx => ctx.once('trunk-bark', rng => rng.range(0, 90))

/** Moss and fine hairs where the wood faces the sky, on the trunk (the first limb): the small rhythm on the big dead shape.
 *  avoid: [{ p, r }] places to keep clear of. */
export function moss(ctx, m, pts, radius, { amount = 1, avoid = [] } = {}) {
  const { rng } = ctx, W = woodColours(ctx), fs = frames(pts), L = fs.length_, n = ctx.count(Math.round(amount * clamp(L / radius(0.5), 1, 8) * 260)), o = rng.range(0, 40), seed = barkSeed(ctx), end = Math.min(0.3, radius(0.5) * 1.2 / L) // clear of the torn ends
  m.at().skin(0.5, 0.2).bind(0, 0)
  for (let i = 0; i < n; i++) {
    const s = mix(end, 1 - end, rng.next()), f = fs[Math.min(fs.length - 1, Math.round(s * (fs.length - 1)))], a = rng.range(0, TAU), d = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
    if (d[1] < 0.15 || fbm(f.o[0] * 2 + o, f.o[1] * 2, f.o[2] * 2 + a, 2) < -0.05) continue
    const r = radius(f.t), p = mad(f.o, d, bark(seed, a, f.t * L, r).r * 0.985), h = r * rng.range(0.03, 0.08) // set on the bark itself
    if (avoid.some(q => len(sub(p, q.p)) < q.r)) continue // none under a shelf, where it would beat through them
    // A thin root runs down through the bark, which the mesh draws coarser than this, so every tuft meets it.
    turned(m, p, norm(add(d, mul(rng.dir(), 0.3))), h / 6, [[0.5, -r * 0.7 / h], [1, 0], [0.7, 3], [1.2, 5], [0, 6.5]], { sides: 3, paint: v => m.flex(h * 0.4, v, s).ink(W.moss(v * 0.8 + 0.1), 0.45 + 0.55 * v).glow() })
  }
  m.flex(0)
}

/** The point on the ground under the trunk that dead wood swells about. */
export const woodCentre = sk => { const ns = sk.limbs[0].nodes; return [ns.reduce((a, n) => a + n.p[0], 0) / ns.length, 0, ns.reduce((a, n) => a + n.p[2], 0) / ns.length] }

/** Dead wood: the first limb a hollow broken trunk, the rest broken bark-covered branches. All of it swells about one point on
 *  the ground under the trunk, as one body. */
STEMS.deadwood = (ctx, m, sk) => {
  const W = woodColours(ctx), o = ctx.rng.range(0, 50), centre = woodCentre(sk)
  sk.limbs.forEach((l, i) => {
    const pts = l.nodes.map(n => n.p), rs = l.nodes.map(n => n.r), radius = t => { const f = t * (rs.length - 1), j = Math.min(rs.length - 2, Math.floor(f)); return mix(rs[j], rs[j + 1], f - j) }
    const end = pts[pts.length - 1]
    if (i === 0 || l.depth === 0) hollow(ctx, m, pts, radius, { ends: pts[0][1] < rs[0] * 0.5 && end[1] > pts[0][1] + rs[0] ? 'top' : 'open', wall: ctx.rng.range(0.15, 0.3), seed: i === 0 ? barkSeed(ctx) : undefined, centre })
    else if (!l.root) hollow(ctx, m, pts, radius, { ends: 'top', wall: 0.3, jag: 0.8, centre }) // a branch broken off: its end splintered and hollow
    else { m.at().bind(0, 0).flex(0).glow().skin(0.12, 0.12); tube(m, pts, { sides: ctx.sides(12), cap: 'round', radius: t => radius(t) * (1 - 0.8 * smooth(0.6, 1, t)) * mix(0.22, 1, smooth(0, 0.3, t)), section: (a, t) => 1 + 0.07 * Math.abs(Math.sin(a * 4 + t * 3 + o)), paint: (t, a, p) => m.root(centre, UP, false).ink(shade(W.bark(0.3 + 0.3 * t), 0.6 + 0.4 * Math.abs(Math.sin(a * 4 + t * 3 + o))), ctx.ground(p) * 0.85) }) } // roots run on into the ground
  })
}

// ---------------------------------------------------------------- the shelf

/**
 * One shelf on frame f: x out of the wood, y up, units of its reach R. The centre sits inside the wood; wrap bends its back round a trunk of radius R / wrap.
 * kinds: hoof (thick, ridged), shelf (lacquered fan), turkey (thin, wavy, many bands), frill (ruffled lobes).
 * depth: how far its back may sink into the wood (local), so it stays in the wall and never shows in the hollow.
 * wood: the point the wood it grows on swells about (world). Shelf fungi are woody: given it, the shelf is built as part of
 * that wood and pulses with it as one body, so shelves that overlap like tiles never beat through each other or the bark.
 */
const KINDS = {
  hoof: { tc: 0.7, tm: 0.12, under: 0.38, width: 1.0, bands: 7, ridge: 0.045, wave: 0.01, lobes: 0.03, size: 0.85, pow: 1 },
  shelf: { tc: 0.36, tm: 0.07, under: 0.08, width: 1.3, bands: 11, ridge: 0.016, wave: 0.025, lobes: 0.06, size: 1, pow: 1.1 },
  turkey: { tc: 0.16, tm: 0.035, under: 0.03, width: 1.15, bands: 14, ridge: 0.01, wave: 0.045, lobes: 0.1, size: 0.6, pow: 1.1 },
  frill: { tc: 0.32, tm: 0.09, under: 0.06, width: 1.35, bands: 6, ridge: 0.014, wave: 0.06, lobes: 0.14, size: 0.8, pow: 1.1 },
}
export function shelf(ctx, m, f, R, o, { wrap = 0, tint = 0, depth = 0.25, wood } = {}) {
  const { rng, pal } = ctx, K = KINDS[o.kind], d = 0.32, A = 1 + d, B = K.width * rng.range(0.85, 1.15), ph = rng.range(0, TAU), seed = rng.range(0, 60), lit = ctx.lit, nl = rng.int(3, 7), waves = rng.int(4, 9)
  const C = shelfColours(ctx), bandOff = rng.range(0, 3), small = R < ctx.height * 0.04
  const M = a => { const c = Math.cos(a), s = Math.sin(a); return (1 / Math.hypot(c / A, s / B)) * (1 + K.lobes * Math.cos(a * nl + ph) * smooth(-0.2, 0.6, c)) }
  const top = (r, a) => K.tc * (o.kind === 'hoof' ? (1 - r) ** 0.85 : (1 - r ** 1.4) ** K.pow) + K.tm + K.ridge * Math.sin(r * K.bands * Math.PI + bandOff + 0.6 * noise(Math.cos(a) * 2 + seed, Math.sin(a) * 2, 0))
  const bot = (r) => -K.under * (1 - r) ** (o.kind === 'hoof' ? 0.8 : 1.3)
  const N = small ? 6 : ctx.k(12, 5), rows = []
  for (let i = 0; i <= N; i++) rows.push({ z: 0, r: i / N })
  for (let i = 1; i < 4; i++) rows.push({ z: 1, r: 1, k: i / 4 })
  for (let i = N; i >= 0; i--) rows.push({ z: 2, r: i / N })
  const pos = (a, q) => {
    const mr = M(a), r = q.r, wv = K.wave * r ** 2.5 * (Math.sin(a * waves + ph) + 0.4 * Math.sin(a * (waves * 2 + 1) + ph * 2)), lip = K.tm * 0.5
    let y = q.z === 0 ? bot(r) : q.z === 2 ? top(r, a) : mix(bot(1), top(1, a), q.k) , rr = q.z === 1 ? 1 + Math.sin(q.k * Math.PI) * lip / mr : r
    let x = -d + Math.cos(a) * rr * mr, z = Math.sin(a) * rr * mr
    if (x < 0) x = -depth * (1 - Math.exp(x / depth))
    x -= z * z * wrap * 0.5
    return [x, y + wv, z]
  }
  const held = () => wood ? m.root(wood, UP, false) : m
  m.at(f, R).flex(0)
  surface(m, small ? 14 : res(ctx, R, 64, 14), rows.length - 1, (u, v) => pos(u * TAU, rows[Math.round(v * (rows.length - 1))]), {
    loop: true, paint: (u, v, p) => {
      held()
      const q = rows[Math.round(v * (rows.length - 1))], a = u * TAU, band = 0.5 + 0.5 * Math.sin(q.r * K.bands * Math.PI + bandOff + 0.6 * noise(Math.cos(a) * 2 + seed, Math.sin(a) * 2, 0)), edge = smooth(0.82, 1, q.r)
      if (q.z === 2) { const zone = smooth(0.35, 0.65, band), fibre = 0.88 + 0.12 * fbm(a * 40 + seed, q.r * 4, seed, 2) * 2, c = mixc(C.top(clamp(q.r * 0.7 + zone * 0.3 - 0.05 + tint)), C.edge, edge * 0.85); m.ink(ctx.mark(shade(c, (0.6 + 0.5 * zone) * fibre), m.world(p), q.r), 0.6 + 0.4 * q.r).skin(0.25, o.gloss).glow(pal.glow, (band > 0.92 ? o.ringGlow : 0) * lit * (1 - edge)) }
      else if (q.z === 1) m.ink(C.edge, 0.8).skin(0.4, 0.3).glow(pal.glow2, o.edgeGlow * lit)
      else { const pit = smooth(0.08, 0.25, honey(p[0] * 26 + seed, p[2] * 26, p[1] * 26)); m.ink(shade(C.pore(0.4 + 0.5 * q.r), 1 - 0.35 * pit), 0.45 + 0.2 * q.r).skin(0.3, 0.15).glow(pal.glow2, o.edgeGlow * lit * smooth(0.85, 1, q.r)) }
    },
  })
  if (o.teeth && !small) { // icicle teeth hang from the underside, where it stands out of the bark
    const n = ctx.count(Math.round(o.teeth * (ctx.load ?? 1)))
    m.skin(0.5, 0.3)
    for (let i = 0; i < n; i++) { const r = Math.sqrt(rng.range(0.08, 0.95)), a = rng.range(-1.4, 1.4), p = pos(a, { z: 0, r }), L = (0.1 + 0.3 * Math.sin(Math.PI * r)) * rng.range(0.6, 1.2); if (p[0] + p[2] * p[2] * wrap * 0.5 < 0.08) continue; held(); turned(m, mad(p, UP, 0.01), [0, -1, 0], L / 4, PROFILES.spine, { sides: 4, paint: v => m.flex(L * 0.15, v, i * 0.1).ink(C.pore(0.6 + 0.4 * v), 0.5 + 0.5 * v).glow(pal.glow2, v ** 3 * o.edgeGlow * lit) }) }
    m.flex(0)
  }
  m.at()
}

export const shelfColours = ctx => ctx.once('shelf-colours', rng => {
  const p = ctx.pal, s = rng.int(0, 2)
  const top = s === 0 ? ramp([tune(p.base, 0.04, 1.2), p.stem, p.top, p.disc]) : s === 1 ? ramp([tune(p.throat, -0.1, 1.1), tune(p.disc, -0.1, 1.2), p.disc, p.rim]) : ramp([p.stem, tune(p.disc, -0.05, 1.3), p.rim, p.disc])
  return { top, edge: tune(p.thread, -0.03, 1.2), pore: ramp([tune(p.rim, -0.3, 0.9), tune(p.rim, -0.1, 0.8), p.thread]) }
})

export const shelfOptions = (rng, g = {}) => ({
  kind: rng.weighted({ hoof: 2, shelf: 3, turkey: 2.5, frill: 1.5 }), stack: rng.int(1, 4), gloss: rng.range(0.1, 0.7),
  ringGlow: rng.chance(0.6) ? rng.range(0.3, 0.7) : 0, edgeGlow: rng.range(0.15, 0.5), teeth: rng.chance(0.22) ? rng.int(60, 160) : 0, arrange: rng.weighted({ stair: 2, tiers: 2, scatter: 1.5 }),
})

/** How far apart one shelf of a kind and the next above it must be, in its reach: its top, its underside, its teeth and a
 *  little air. */
export const thick = (kind, teeth) => { const K = KINDS[kind]; return (K.tc + K.tm) * 1.15 + K.under + 0.1 + (teeth ? 0.4 : 0) }

/** A stack of shelves on one spot, each smaller than the one below, offset a little round the wood. Frame: y up, x out of the wood. */
ORGANS.bracket = (ctx, m, f, R, tip) => {
  const o = ctx.once('bracket', rng => shelfOptions(rng, ctx.g)), rng = ctx.rng; R *= KINDS[o.kind].size
  const k = Math.max(1, Math.round((tip?.stack ?? o.stack) * rng.range(0.5, 1.2))), wrap = tip?.wrap ?? 0.2, gap = thick(o.kind, o.teeth)
  const sink = tip?.r ? tip.r * 0.06 : R * 0.25 // its back stays inside the wall of the wood, however thin
  for (let i = 0; i < k; i++) {
    const s = 1 - i * rng.range(0.12, 0.22), side = rng.range(-0.25, 0.25), fr = { ...f, o: add(f.o, add(mul(f.y, i * gap * R * (o.kind === 'turkey' ? 1.6 : 1)), mul(f.z, side * R))) }
    shelf(ctx, m, fr, R * s, o, { wrap: wrap / s, tint: i * 0.06, depth: sink / (R * s), wood: tip?.wood })
    // Turkey-tails come in overlapping rows of small fans.
    if (o.kind === 'turkey') for (let j = 0, n = rng.int(2, 4); j < n; j++) { const side = (j % 2 ? 1 : -1) * (0.75 + 0.35 * (j >> 1)) * R * rng.range(0.85, 1.1), g = { ...fr, o: add(fr.o, add(mul(f.z, side), mul(f.y, R * rng.range(-0.12, 0.18)))) }; const Rj = R * s * rng.range(0.6, 0.85); shelf(ctx, m, g, Rj, o, { wrap: wrap / s, tint: 0.05 * j, depth: sink / Rj, wood: tip?.wood }) }
  }
}

// ---------------------------------------------------------------- substrates (forms). They never sway.

const still = sk => { for (const l of sk.limbs) for (const n of l.nodes) { n.flex = 0 } for (const t of sk.tips) t.flex = 0; return sk }
/**
 * Clusters of shelves on a limb's bark. Each cluster climbs the wood from where it starts, shelves shrinking as they go,
 * and stops where the wood ends. place(u, e, side, c) -> { p, out } or null: a spot at fraction u along the limb, e metres further up the wood.
 */
function clusters(G, rng, limb, n, place, { size = 1, flat = false, per = [1, 4] } = {}) {
  for (let c = 0; c < n; c++) {
    const u0 = clamp(mix(0.12, 0.88, n > 1 ? c / (n - 1) : 0.5) + rng.range(-0.05, 0.05)), k = rng.int(per[0], per[1]), R0 = size * rng.range(0.6, 1.05), side = rng.next(), node = limb.nodes[Math.round(u0 * (limb.nodes.length - 1))]
    let e = 0
    for (let j = 0; j < k; j++) {
      const q = place(clamp(u0 + rng.range(-0.02, 0.02)), e, side, c); if (!q) break
      const cap = node.r * R0 * (1 - j * rng.range(0.1, 0.2))
      G.tips.push({ limb, node, p: q.p, dir: q.out, r: node.r, depth: 1, cap, wrap: flat ? 0 : cap / node.r, stack: 1 })
      e += cap * rng.range(0.42, 0.62)
    }
  }
}

/** A fallen hollow log. */
FORMS.log = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * 0.4, L = H * mix(1.7, 2.6, g.spread), a = rng.range(0, TAU), d = [Math.cos(a), 0, Math.sin(a)]
  const limb = G.limb(mad([0, r * 1.02, 0], d, -L / 2), d, L, { r0: r, r1: r * rng.range(0.8, 0.95), steps: 10, wander: g.wander * 0.15, tip: false })
  const n = clamp(Math.round(g.arms * 1.5), 4, 10)
  // A broken branch or two still standing off the log.
  for (let i = 0, k = rng.int(0, 2); i < k; i++) { const q = G.at(limb, rng.range(0.25, 0.75)), side = rng.sign(), dir = norm(add(add(mul([d[2], 0, -d[0]], side * 0.6), [0, 0.8, 0]), mul(d, rng.range(-0.4, 0.4)))); G.limb(mad(q.p, dir, q.r * 0.6), dir, r * rng.range(0.8, 2), { r0: q.r * rng.range(0.22, 0.35), r1: q.r * 0.15, steps: 5, wander: 0.3, depth: 1, from: q, tip: false }) }
  // On the flanks, a little above the middle, alternating sides; a cluster climbs round the log towards its top.
  const flank = [d[2], 0, -d[0]]
  clusters(G, rng, limb, n, (u, e, side, c) => {
    const f = G.at(limb, u), ang = side * 0.45 - 0.12 + e / f.r, k = c % 2 ? 1 : -1; if (ang > 1.15) return null
    const out = norm(add(mul(flank, k * Math.cos(ang)), [0, Math.sin(ang), 0]))
    return { p: mad(f.p, out, f.r * 0.95), out }
  }, { size: 1.15, flat: true, per: [1, 3] })
  return still(G.done())
}

/** A broken hollow stump, buttress roots running into the ground. */
FORMS.stump = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * 0.27, h = H * mix(0.55, 0.9, rng.next())
  const trunk = G.limb([0, -r * 0.01, 0], [0, 1, 0], h, { r0: r * 1.05, r1: r * 0.92, steps: 8, wander: g.wander * 0.1, flare: 0.25, tip: false })
  for (let i = 0, n = rng.int(3, 6); i < n; i++) { const a = i / n * TAU + rng.range(-0.3, 0.3), p = [Math.cos(a) * r * 0.95, r * 0.5, Math.sin(a) * r * 0.95]; const root = G.limb(p, norm([Math.cos(a), -0.32, Math.sin(a)]), r * rng.range(1.3, 2), { r0: r * 0.42, r1: r * 0.22, steps: 6, wander: 0.15, rise: -0.6, depth: 1, tip: false }); root.root = true; for (const q of root.nodes) q.p = [q.p[0], Math.max(q.p[1], q.r * 1.02 - H * 0.008), q.p[2]] }
  const a0 = rng.range(0, TAU), turn = rng.range(0.6, 1.4) * rng.sign()
  clusters(G, rng, trunk, clamp(Math.round(g.arms * 1.3), 4, 9), (u, e, side) => { const v = mix(0.25, 0.85, u), f = G.at(trunk, v), y = f.p[1] + e; if (y > h * 0.9 - r * 0.4) return null; const a = a0 + v * turn * TAU + side * 0.5, out = [Math.cos(a), 0, Math.sin(a)]; return { p: [f.p[0] + out[0] * f.r * 0.95, y, f.p[2] + out[2] * f.r * 0.95], out } }, { size: 1.1 })
  return still(G.done())
}

/** A tall dead snag, a broken branch or two, shelves climbing it in tiers. */
FORMS.snag = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * 0.1
  const trunk = G.limb([0, -r * 0.2, 0], out2(rng.range(0, TAU), g.lean * 0.12), H * 0.95, { r0: r * 1.1, r1: r * 0.7, steps: 14, wander: g.wander * 0.25, flare: 0.5, tip: false })
  for (let i = 0, n = rng.int(1, 2); i < n; i++) { const q = G.at(trunk, rng.range(0.45, 0.8)); G.limb(q.p, norm(add([Math.cos(i * 2.6 + 1) * 0.9, 0.5, Math.sin(i * 2.6 + 1) * 0.9], [0, 0, 0])), H * rng.range(0.1, 0.22), { r0: q.r * 0.45, r1: q.r * 0.3, steps: 4, wander: 0.2, depth: 1, from: q, tip: false }) }
  const a0 = rng.range(0, TAU), turn = rng.range(0.8, 1.8) * rng.sign()
  clusters(G, rng, trunk, clamp(Math.round(g.arms * 0.75), 2, 5), (u, e) => { const v = mix(0.15, 0.85, u) + e / (H * 0.95); if (v > 0.9) return null; const f = G.at(trunk, v), a = a0 + v * turn * TAU, out = norm([Math.cos(a), 0, Math.sin(a)]); return { p: mad(f.p, out, f.r * 0.95), out } }, { size: 1.8, per: [1, 3] })
  return still(G.done())
}
const out2 = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]
