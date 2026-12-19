// Team mire: the shared kit (explicit limbs, oriented straps, pads, heads sized by the form) and the pitchers.
import { add, clamp, cross, curve, dist, dot, frame, GOLDEN, len, mad, mix, mul, norm, perp, rotate, smooth, sub, table, TAU, toWorld } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { cells, fbm, noise } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { limbTube, STEMS } from './stems.js'
import { ORGANS } from './organs.js'
import { stock } from '../grow.js'

export const UP = [0, 1, 0]
export const out = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]
export const flat = a => [Math.cos(a), 0, Math.sin(a)]

/** A limb through explicit points, so a form can draw its own curves. Extra fields (kind, width...) ride along for the stem to read. */
export function limbOf(G, pts, r0, r1, { depth = 0, from, tip = false, taper = 1, size, reach, hint, ...extra } = {}) {
  const ph = from?.phase ?? G.rng.next(), base = from?.len ?? 0; let L = 0
  const nodes = pts.map((p, i) => { if (i) L += dist(p, pts[i - 1]); return { p, len: L } })
  for (const n of nodes) { const t = L ? n.len / L : 0; n.r = mix(r0, r1, t ** taper); n.u = t; n.phase = ph + (from ? 0.04 * t : 0); n.len += base }
  const limb = { nodes, depth, ...extra }; G.limbs.push(limb)
  const e = nodes[nodes.length - 1]; limb.dir = norm(sub(e.p, nodes[nodes.length - 2].p))
  if (tip) G.tips.push({ limb, node: e, p: e.p, dir: tip === true ? limb.dir : tip, r: e.r, depth, size, reach, hint })
  return limb
}
/** Node of a limb at fraction t, interpolated: { p, dir, r, len, phase }. */
export const nodeAt = (limb, t) => {
  const f = clamp(t) * (limb.nodes.length - 1), i = Math.min(limb.nodes.length - 2, Math.floor(f)), u = f - i, a = limb.nodes[i], b = limb.nodes[i + 1]
  return { p: add(a.p, mul(sub(b.p, a.p), u)), dir: norm(sub(b.p, a.p)), r: mix(a.r, b.r, u), len: mix(a.len, b.len, u), phase: mix(a.phase, b.phase, u), flex: a.flex === undefined ? 0 : mix(a.flex, b.flex, u), t: a.t === undefined ? 0 : mix(a.t, b.t, u) }
}
/** Walk from p along d: turn(d, t, p) returns the next direction. */
export function walk(p, d, L, n, turn) { const pts = [p]; for (let i = 1; i <= n; i++) { d = turn ? norm(turn(d, i / n, p)) : d; p = mad(p, d, L / n); pts.push(p) } return pts }

/** Frames along a path whose z follows a wanted normal: straps and blades that must face a way. tube() flattens along z. */
export function orient(path, want) {
  const fs = frames(path)
  return Object.assign(fs.map((f, i) => { const w = typeof want === 'function' ? want(f.t, i, f) : want; let z = sub(w, mul(f.y, dot(w, f.y))); z = len(z) < 1e-5 ? f.z : norm(z); return { o: f.o, y: f.y, z, x: cross(f.y, z), t: f.t } }), { length_: fs.length_ })
}

/** A closed pad in the x-y plane of frame f (z its face): outline(u) -> [x, y], domed by dome(x, y), thickness thick(x, y). paint(u, top, x, y, p). */
export function pad(m, f, nu, nv, outline, { thick = () => 0.03, dome = () => 0, centre = [0, 0], paint } = {}) {
  const O = Array.from({ length: nu + 1 }, (_, i) => outline(i / nu))
  return surface(m, nu, nv, (u, v) => {
    const o = O[Math.round(u * nu)], q = Math.sin(v * Math.PI), x = centre[0] + (o[0] - centre[0]) * q, y = centre[1] + (o[1] - centre[1]) * q
    return toWorld(f, [x, y, dome(x, y) + Math.cos(v * Math.PI) * thick(x, y) * (0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - q * q * 0.9)))])
  }, { loop: true, paint: paint && ((u, v, p) => { const o = O[Math.round(u * nu)], q = Math.sin(v * Math.PI); paint(u, v < 0.5, centre[0] + (o[0] - centre[0]) * q, centre[1] + (o[1] - centre[1]) * q, p, v) }) })
}

/** How far a leaf or tendril swings at its tip and its rhythm; an organ on its end borrows this so they move as one. */
export const swayOf = l => [dist(l.nodes[0].p, l.nodes.at(-1).p) * (l.kind === 'tendril' ? 0.22 : 0.12), l.nodes[0].phase]
const SWINGS = new Set(['tendril', 'blade', 'petiole', 'lash', 'stalk'])

/** Heads at every tip, sized by the form (tip.size radius, tip.reach height). Foreign forms fall back to the stock heads. */
export function heads(ctx, m, sk) {
  if (!sk.tips.length || sk.tips.some(t => !t.size)) return stock.heads(ctx, m, sk)
  const organ = ORGANS[ctx.genome.tip], k = ctx.g.tipSize ?? 1
  sk.tips.forEach((t, i) => { const [amp, ph] = SWINGS.has(t.limb?.kind) ? swayOf(t.limb) : []; m.bind(t.flex, t.phase).flex(0).glow(); organ(ctx.fork('head' + i), m, frame(t.p, t.dir, t.hint), t.size * k, { ...t, reach: t.reach && t.reach * k, amp, ph, top: t.flex + (t.reach ?? 0) * k / sk.length }) })
}
/** The common build of the team: skeleton from the form, stem, cover, heads by the form, then any extra organs. */
export function build(ctx, m, extra) {
  const sk = stock.skeleton(ctx); stock.stem(ctx, m, sk); stock.cover(ctx, m, sk); heads(ctx, m, sk); stock.growth(ctx, m, sk)
  m.at().flex(0).glow(); extra?.(ctx, m, sk)
}

/** A strap leaf along a limb: lanceolate, keeled, facing up. limb.width is its widest half-width. */
/** Built as a stem round its midrib, so it bends and breathes but never beats like a head or slides through its neighbours:
 *  as one part rooted at its foot, a leaf as long as the plant stretched on every beat. A leaf that carries a tendril
 *  (l.carry) also has no swing of its own, so the two bend as one. */
export function blade(ctx, m, l, { width = l.width ?? l.nodes[0].r * 3, shape = t => Math.sin(Math.PI * clamp(t) ** 0.75) ** 0.8, thick = 0.16, color, glow, stem = true } = {}) {
  const pts = curve(l.nodes.map(n => [...n.p, n.flex ?? 0, n.phase, n.t ?? 0]), ctx.k(16, 6)), path = pts.map(p => p.slice(0, 3)), [sw, pr] = swayOf(l)
  const fs = orient(path, (t, i, f) => { const side = cross(f.y, UP); return len(side) < 1e-3 ? f.z : norm(cross(side, f.y)) })
  const q = t => pts[Math.min(pts.length - 1, Math.round(t * (pts.length - 1)))]
  tube(m.at(), fs, {
    sides: ctx.sides(12), flat: thick, cap: 'point', keepRoot: stem, radius: t => width * Math.max(0.04, shape(t)), section: a => 1 + 1.4 * Math.max(0, Math.sin(a)) ** 16 + 0.8 * Math.max(0, -Math.sin(a)) ** 12,
    paint: (t, a, p) => { const c = q(t), vein = Math.abs(Math.cos(a)) ** 30; if (stem) m.root(c, UP, false); m.bind(c[3], c[4]).flex(l.carry ? 0 : sw, t, pr); m.skin(0.45, 0.5); m.ink(ctx.mark(color ? color(t, a, p) : ctx.pal.leafAt(0.15 + t * 0.7).map(x => x * (0.8 + 0.25 * vein)), p, c[5]), 0.6 + 0.4 * t); const g = glow?.(t, a, p); g ? m.glow(g[0], g[1]) : m.glow() },
  })
}

/** A cushion of moss at the foot, so stems stand in something. */
/** clear: [[x, z, radius]] spots where something stands, kept free of tufts. */
export function moss(ctx, m, r, { tone = 0.18, clear = [] } = {}) {
  const { rng, pal } = ctx, o = rng.range(0, 99), lump = (x, z) => fbm(x / r * 2.5 + o, 0, z / r * 2.5, 3)
  m.at().bind(0, 0).flex(0).glow().skin(0.3, 0.15)
  const nu = ctx.k(40, 12), nv = ctx.k(10, 4), at = (u, v) => { const a = u * TAU, q = 1 - v, w = 1 + 0.22 * noise(Math.cos(a) * 2 + o, Math.sin(a) * 2, 0), x = Math.cos(a) * q * r * w, z = Math.sin(a) * q * r * w; return [x, Math.max(0, r * 0.22 * (1 - q * q) * (1 + 0.6 * lump(x, z)) - 0.004 * r), z] }
  // Each point of the cushion breathes about the ground under it, so it swells up, not out from under what stands on it.
  surface(m, nu, nv, at, { loop: true, paint: (u, v, p) => m.root([p[0], 0, p[2]], UP, false).ink(pal.stemAt(tone + 0.15 * lump(p[0], p[2])).map((c, i) => mix(c, pal.base[i], 0.45) * 0.8), 0.45 + 0.4 * v) })
  surface(m, nu, 1, (u, v) => { const p = at(u, 0); return [p[0] * (1 - v), 0, p[2] * (1 - v)] }, { loop: true, flip: true, paint: (u, v, p) => m.root(p, UP, false).ink(pal.base.map(c => c * 0.5), 0.4) }) // its underside, seen from below
  // Tufts stand on the cushion as drawn, between its grid points, so a coarse cushion cannot leave them in the air.
  const on = (u, v) => { const i = Math.floor(u * nu), j = Math.min(nv - 1, Math.floor(v * nv)), s = u * nu - i, t = v * nv - j, c = [at(i / nu, j / nv), at((i + 1) / nu, j / nv), at(i / nu, (j + 1) / nv), at((i + 1) / nu, (j + 1) / nv)]; return [0, 1, 2].map(k => mix(mix(c[0][k], c[1][k], s), mix(c[2][k], c[3][k], s), t)) }
  // Tufts are stems of the cushion: each grows from the ground under it, so it rises and swells with the moss round it.
  const n = ctx.count(Math.round(160 * r / 0.25)); m.at({ o: [0, 0, 0], x: [1, 0, 0], y: UP, z: [0, 0, 1] })
  for (let i = 0; i < n; i++) {
    const p = on(rng.next(), 1 - Math.sqrt(rng.next()) * 0.92), k = r * rng.range(0.01, 0.02), d = norm(add(UP, mul(rng.dir(), 0.35)))
    if (clear.some(([x, z, R]) => Math.hypot(p[0] - x, p[2] - z) < R + k * 3)) continue
    m.root([p[0], 0, p[2]], UP, false); turned(m, [p[0], p[1] - k * 0.6, p[2]], d, k, PROFILES.nub, { sides: 5, paint: v => m.ink(pal.stemAt(tone + 0.25 + v * 0.3), 0.45 + 0.4 * v) })
  }
  m.at()
}

// ---------------------------------------------------------------- pitchers

const VESSELS = {
  urn: [[0, 0], [0.02, 0.4], [0.08, 0.78], [0.25, 1.1], [0.44, 0.92], [0.58, 0.7], [0.8, 0.78], [1, 0.96]],
  goblet: [[0, 0], [0.03, 0.17], [0.2, 0.3], [0.5, 0.55], [0.8, 0.8], [1, 1]],
  trumpet: [[0, 0], [0.015, 0.11], [0.3, 0.22], [0.68, 0.48], [0.9, 0.8], [1, 1]],
  flask: [[0, 0], [0.04, 0.6], [0.22, 1.16], [0.5, 1.14], [0.78, 0.82], [1, 0.9]],
}
export const pitcherOptions = (rng, plan) => {
  const shape = rng.weighted(plan === 'pitcherClump' ? { trumpet: 1 } : plan === 'pitcherUrns' ? { flask: 3, urn: 2 } : { urn: 3, goblet: 2, flask: 1, trumpet: 0.4 })
  const lid = rng.weighted(shape === 'trumpet' ? { hood: 4, heart: 1 } : { heart: 3, round: 2, hood: 0.5 })
  return {
    shape, tall: rng.range(...{ urn: [2.4, 3.3], goblet: [2.8, 3.8], trumpet: [8.5, 12.5], flask: [1.5, 2.1] }[shape]), tilt: rng.range(0.12, 0.38), collar: rng.range(0.12, 0.21), dimorph: rng.chance(0.7), thick: rng.range(0.045, 0.07),
    ribs: rng.int(48, 84), rise: rng.range(0.3, 1.2), droop: rng.range(0.05, 0.55), lid, open: lid === 'hood' ? rng.range(0.85, 1.3) : rng.range(0.6, 1.35), lidLen: rng.range(1, 1.3) * (lid === 'hood' ? 1.6 : 1), lidWide: rng.range(0.9, 1.15) * (lid === 'hood' ? 1.45 : 1),
    fangs: rng.weighted({ none: 2, pair: 2, ring: 1.4 }), wings: rng.chance(shape === 'trumpet' ? 0.85 : 0.65), wingW: rng.range(0.1, 0.2), pattern: rng.weighted(shape === 'trumpet' ? { windows: 4, veins: 3, net: 1 } : { net: 3, spots: 2, windows: 1, veins: 2 }),
    cell: rng.range(3, 6), vein: rng.chance(0.65) ? 0 : 1, pool: rng.range(0.16, 0.3), seed: rng.range(0, 99),
  }
}

/** A pitcher: tall vessel with a ribbed glossy collar, lid, wings and fangs, a lit pool at the bottom. Bottom at the frame origin, mouth up +y. */
ORGANS.pitcher = (ctx, m, f, R, tip) => {
  const base = ctx.once('pitcher', rng => pitcherOptions(rng, ctx.genome.form)), { rng, pal, lit } = ctx
  // Climbers grow two kinds: fat winged urns low down, slim wingless funnels up in the air.
  const o = tip?.upper && base.dimorph && base.shape !== 'goblet' ? { ...base, shape: 'goblet', tall: base.tall * 1.05, wings: false, fangs: base.fangs === 'ring' ? 'pair' : base.fangs } : base, S = VESSELS[o.shape]
  if (tip?.reach) R = tip.reach / o.tall
  // A trumpet standing in the bog is a stalk as much as a head: each ring pivots on its own axis and bends with the stem law,
  // so it breathes and sways instead of stretching like a beating head. Pitchers that hang or squat stay heads.
  const stalk = tip?.limb?.kind === 'socket' && o.shape === 'trumpet', f0 = tip?.flex ?? 0, f1 = tip?.top ?? f0
  const pin = s => stalk && m.root([0, clamp(s) * H, 0], UP, false).bind(mix(f0, f1, clamp(s)), tip.phase)
  const lock = tip?.amp ? [tip.amp / R, tip.ph] : null, fx = (along, k = 1) => (pin(along), lock ? m.flex(lock[0], 1, lock[1]) : m.flex(amp * k, along, ph))
  const H = o.tall * rng.range(0.9, 1.1), rad = s => table(S, s), sp = o.pool, ph = rng.next(), amp = 0.05 * H, fine = clamp(R / (ctx.height * 0.03), 0.45, 1)
  const cb = a => -Math.cos(a), back = a => Math.max(0, -Math.cos(a)) ** 2, spout = (a, s) => 1 + 0.12 * Math.max(0, Math.cos(a)) ** 2 * smooth(0.72, 1, s), tilt = (a, s) => o.tilt * cb(a) * smooth(0.45, 1, s)
  const lum = c => 0.21 * c[0] + 0.72 * c[1] + 0.07 * c[2], body = lum(pal.leafAt(0.6)), pick = [pal.throat, pal.stem, pal.top].sort((x, y) => lum(x) - lum(y))[o.vein]
  const veinC = pick.map(x => x * Math.min(1, body * 0.42 / Math.max(1e-4, lum(pick)))), winC = pal.thread, P = [o.cell, o.cell * 0.7, o.cell]
  // The skin pattern: veins, blotches, pale windows or ribs, laid in the pitcher's own space so all pitchers on a plant agree.
  const skinAt = (s, a, p) => {
    let c = pal.leafAt(0.06 + 0.82 * s).map(x => x * mix(0.5, 1, smooth(0, 0.55, s))), win = 0, vein = 0
    const [f1, f2] = cells(p[0] * P[0] + o.seed, p[1] * P[1], p[2] * P[2])
    if (o.pattern === 'net') { vein = smooth(0.13, 0.03, f2 - f1); win = (1 - vein) * smooth(0.45, 0.95, s) * 0.45 }
    else if (o.pattern === 'spots') { const [g1, , id] = cells(p[0] * P[0] * 1.8 + o.seed, p[1] * P[1] * 1.8, p[2] * P[2] * 1.8); vein = smooth(0.2 + 0.14 * id, 0.12 + 0.14 * id, g1) * (0.3 + 0.7 * smooth(0.05, 0.7, s)) }
    else if (o.pattern === 'windows') { const up = smooth(0.55, 0.8, s); vein = smooth(0.1, 0.03, f2 - f1) * (0.35 + 0.65 * up) + (1 - up) * 0.15 * Math.abs(Math.sin(a * 11)) ** 8; win = (1 - smooth(0.1, 0.03, f2 - f1)) * up }
    else { vein = smooth(0.82, 0.97, Math.abs(Math.sin(a * 9 + fbm(p[0] * 3 + o.seed, p[1] * 2, p[2] * 3, 2) * 2.2))) * (0.5 + 0.5 * s) }
    c = c.map((x, i) => mix(mix(x, winC[i], win * 0.75), veinC[i], vein * 0.8))
    return { c, win, vein }
  }
  m.at(f, R).skin(0.45, 0.6)
  const nu = ctx.k(Math.round(56 * fine), 14), A = ctx.k(Math.round(26 * fine), 9)
  // Outside of the vessel, from the bottom up to the collar.
  surface(m, nu, A, (u, v) => { const a = u * TAU, s = v ** 0.9, r = rad(s) * spout(a, s); return [Math.cos(a) * r, s * H + tilt(a, s), Math.sin(a) * r] }, {
    loop: true, paint: (u, v, p) => { const s = v ** 0.9, k = skinAt(s, u * TAU, p); fx(s).skin(0.5 + k.win * 0.3, 0.55).ink(k.c, 0.55 + 0.45 * smooth(0, 0.3, s)).glow(pal.glow, smooth(0.5, 0.9, 1 - k.vein) * smooth(sp + 0.12, sp - 0.04, s) * smooth(0, 0.06, s) * 0.35 * lit) },
  })
  // The collar: a flared roll, wider and higher at the back, ribbed across like a comb.
  const collar = (a, b) => {
    const Lw = o.collar * (1 + o.rise * back(a)), Lh = o.collar * 0.22 * (1 + 1.1 * back(a)), rib = Math.abs(Math.cos(a * o.ribs / 2)) ** 0.6, k = 0.92 + 0.18 * rib, d = o.droop * (1 - back(a))
    const dx = Math.cos(b) * Lw * k, dy = Math.sin(b) * Lh * k, x = dx * Math.cos(d) + dy * Math.sin(d), y = -dx * Math.sin(d) + dy * Math.cos(d)
    return [rad(1) * spout(a, 1) + Lw * 0.62 + x, H + tilt(a, 1) + Lh * 0.55 + y, rib]
  }
  const b0 = -0.62 * Math.PI, b1 = 1.12 * Math.PI, B = ctx.k(14, 6)
  surface(m, ctx.k(Math.min(200, o.ribs * 3) * (ctx.detail < 0.5 ? 0.6 : 1), 24), B, (u, v) => { const a = u * TAU, [r, h] = collar(a, mix(b0, b1, v)); return [Math.cos(a) * r, h, Math.sin(a) * r] }, {
    loop: true, paint: (u, v) => { const a = u * TAU, b = mix(b0, b1, v), rib = smooth(0.12, 0.55, Math.abs(Math.cos(a * o.ribs / 2))), edge = smooth(0.1, -0.6, Math.abs(b - 0.15)); fx(1).skin(0.3, 0.92).ink(pal.discAt(0.55 + 0.45 * edge).map((x, i) => mix(veinC[i] * 0.7, x, rib)), 0.55 + 0.45 * rib).glow(pal.glow2, edge * rib * 0.12 * lit) },
  })
  // Inside, down to the pool, then the pool itself, lit from below.
  const C = ctx.k(Math.round(12 * fine), 5)
  surface(m, nu, C + 3, (u, v) => {
    const a = u * TAU, j = Math.round(v * (C + 3))
    if (j <= C) { const s = mix(1, sp, j / C), r = (rad(s) - o.thick) * spout(a, s); return [Math.cos(a) * r, s * H + tilt(a, s) - 0.01, Math.sin(a) * r] }
    const q = (j - C) / 3, r = (rad(sp) - o.thick) * (1 - q); return [Math.cos(a) * r, sp * H + 0.03 * (1 - q) ** 2, Math.sin(a) * r]
  }, {
    loop: true, paint: (u, v) => {
      const j = Math.round(v * (C + 3)), s = j <= C ? mix(1, sp, j / C) : sp
      if (j <= C) fx(s).skin(0.4, 0.9).ink(pal.discAt(0.15 + 0.4 * s).map((x, i) => mix(pal.throat[i], x, 0.4)), 0.25 + 0.6 * s).glow(pal.glow, smooth(sp + 0.4, sp, s) ** 1.5 * 0.7 * lit)
      else fx(sp).skin(0.7, 1).ink(pal.glow, 0.9).glow(pal.glow, 0.95 * lit)
    },
  })
  // Lid on its hinge at the back.
  const [hr, hh] = collar(Math.PI, Math.PI / 2), hinge = [-hr + o.collar * 0.25, hh - 0.01, 0], phi = o.open, along = [Math.cos(phi), Math.sin(phi), 0]
  const lf = { o: hinge, x: [0, 0, 1], y: along, z: [-Math.sin(phi), Math.cos(phi), 0] }, Ll = o.lidLen * (rad(1) + o.collar * 0.4), Wl = o.lidWide * (rad(1) + o.collar * 0.5), cup = o.lid === 'hood' ? 0.16 : 0.1
  const outline = u => { const t = u * TAU, heart = o.lid === 'heart' ? 0.16 : 0.04, wave = o.lid === 'hood' ? 0.05 * Math.sin(t * 7) : 0; return [Math.sin(t) * Wl / 2 * (1 + heart * Math.cos(t) + wave), Ll / 2 - Math.cos(t) * Ll / 2 * (1 + 0.1 * Math.max(0, -Math.cos(t)) ** 3) - 0.04] }
  pad(m, lf, ctx.k(Math.round(36 * fine), 12), ctx.k(10, 6), outline, {
    centre: [0, Ll * 0.45], thick: () => 0.022, dome: (x, y) => cup * Math.max(0, 1 - (2 * x / Wl) ** 2 - (2 * y / Ll - 1) ** 2) * Ll + 0.025 * Math.exp(-((x / 0.05) ** 2)) * (1 - y / Ll) - (o.lid === 'hood' ? 0.45 : 0.12) * (y / Ll) ** 2 * Ll,
    paint: (u, top, x, y, p) => { const fan = smooth(0.8, 0.97, Math.abs(Math.cos(Math.atan2(x, y + 0.15) * 9))) * smooth(0.1, 0.4, y / Ll), [g1] = cells(x * 9 + o.seed, y * 9, 0.5), c = pal.leafAt(0.55 + 0.4 * y / Ll).map((q, i) => mix(q, veinC[i], fan * 0.7)); fx(1, 1.25).skin(0.55, 0.6).ink(top ? c : pal.discAt(0.35 + 0.3 * y / Ll), top ? 0.9 : 0.55).glow(pal.glow2, top ? 0 : smooth(0.22, 0.08, g1) * 0.85 * lit) },
  })
  // Fangs under the lid, or a ring of teeth curling into the mouth.
  if (o.fangs !== 'none') {
    const list = o.fangs === 'pair' ? [Math.PI - 0.32, Math.PI + 0.32] : (n => Array.from({ length: n }, (_, i) => Math.PI + (i / (n - 1) - 0.5) * 4.6))(Math.max(4, ctx.count(Math.round(o.ribs * 0.5))))
    for (const a of list) {
      const [r, h] = collar(a, Math.PI * 0.95), p = [Math.cos(a) * r, h, Math.sin(a) * r], inn = [-Math.cos(a), 0, -Math.sin(a)], L = o.fangs === 'pair' ? 0.32 : 0.12 * (0.6 + 0.4 * back(a))
      tube(m, [p, mad(mad(p, inn, L * 0.25), UP, -L * 0.35), mad(mad(p, inn, L * 0.28), UP, -L * 0.75), mad(mad(p, inn, L * 0.15), UP, -L)], { sides: ctx.sides(6), cap: 'point', radius: t => L * 0.11 * (1 - t * 0.75), paint: t => fx(1).skin(0.35, 0.85).ink(pal.nubAt(0.4 + t * 0.6), 0.6 + 0.4 * t).glow(pal.glow2, t ** 4 * 0.5 * lit) })
    }
  }
  // Two fringed wings down the front.
  if (o.wings) for (const side of [-1, 1]) {
    const a = side * 0.3, s0 = 0.12, s1 = 0.9, W = o.wingW, body = s => { const r = rad(s) * spout(a, s); return [Math.cos(a) * r * 0.97, s * H + tilt(a, s), Math.sin(a) * r * 0.97] }, wide = s => W * Math.sin(Math.PI * clamp((s - s0) / (s1 - s0))) ** 0.6, dir = [Math.cos(a), 0, Math.sin(a)]
    surface(m, 3, ctx.k(20, 8), (u, v) => { const s = mix(s0, s1, v); return mad(mad(body(s), dir, wide(s) * u), UP, -0.03 * u * wide(s) / W) }, { thin: true, paint: (u, v) => fx(mix(s0, s1, v)).skin(0.6, 0.5).ink(pal.leafAt(0.5 + 0.4 * u), 0.6 + 0.4 * u).glow() })
    const n = ctx.count(Math.round(16 * fine))
    for (let i = 0; i < n; i++) { const s = mix(s0 + 0.04, s1 - 0.04, (i + 0.5) / n), w = wide(s), e = mad(body(s), dir, w); turned(m, e, norm(add(dir, [0, -0.55, 0])), w * 0.11, PROFILES.spine, { sides: 4, paint: v => fx(s).ink(pal.nubAt(0.3 + 0.7 * v), 0.7 + 0.3 * v).glow() }) }
  }
  m.at()
}

// Body plans. Tips carry size (mouth radius) and reach (height) so the organ fits the plan.
const leafOff = (G, from, a, L, w, rise = 0.25, droop = 0.6) => limbOf(G, walk(from.p, out(a, Math.PI / 2 - rise), L, 7, (d, t) => add(d, [0, -droop * 0.28 * t, 0])), w * 0.25, w * 0.1, { from, depth: 1, kind: 'blade', width: w })
/** The same path through n + 1 evenly spaced points. A stem's rings find their pivots by count along the limb, so they must be even. */
export function even(pts, n) {
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + dist(pts[i], pts[i - 1]))
  const out = []; for (let i = 0, j = 0; i <= n; i++) { const d = L.at(-1) * i / n; while (j < pts.length - 2 && L[j + 1] < d) j++; out.push(lerp3(pts[j], pts[j + 1], clamp((d - L[j]) / (L[j + 1] - L[j] || 1)))) }
  return out
}
/** A tendril that hangs a pitcher at e: it runs on a little into the pitcher's foot, swelling as it goes in, and the pitcher
 *  stands on its end, so the two read as one and cannot part. sprout: it grows out of a leaf, starting from a point inside it. */
function hang(G, pts, from, e, r0, { reach, r1 = reach * 0.03, depth = 1, hint, sprout = false, upper } = {}) {
  const l = limbOf(G, even([...pts, mad(e, UP, reach * 0.035)], pts.length), r0, r1, { from, depth, kind: 'tendril', tip: UP, size: reach / 3, reach, hint, foot: true, sprout })
  Object.assign(G.tips.at(-1), { p: e, upper }); return l
}
/** A tendril from the end of a leaf that sags, makes one loop, and rises into the bottom of a hanging pitcher at e. */
function tendrilTo(G, leaf, e, d, { r = 0.004, coil = 1, reach, upper, side = 1 } = {}) {
  const from = nodeAt(leaf, 0.82), p = leaf.nodes.at(-1).p, drop = Math.max(0.05, dist(p, e) * 0.5)
  // Down past one side of the pitcher, clear of its collar and lid, then a hook up into its foot, or along the ground into it.
  const s = mul([-d[2], 0, d[0]], side), c = reach * 0.9, by = (k, h, o = 0) => mad(mad(mad(e, s, c * k), UP, reach * h), d, c * o), hook = upper ? [-0.3, -0.22] : [0.04, 0.03]
  const base = curve([from.p, p, by(1, Math.min(1.15, (p[1] - e[1]) / reach * 0.75), -0.6), by(1.05, 0.3), by(0.6, hook[0]), by(0.14, hook[1]), e], 30)
  const fs = frames(base), rc = drop * 0.12 * coil, pts = fs.map((f, i) => { const t = i / (fs.length - 1), w = Math.sin(Math.PI * clamp((t - 0.42) / 0.26)) ** 2, a = t * TAU * 3.2; return add(f.o, add(mul(f.x, Math.cos(a) * rc * w), mul(f.z, Math.sin(a) * rc * w))) })
  leaf.carry = true
  return hang(G, pts, from, e, r, { reach, depth: 2, hint: flat(Math.atan2(e[2], e[0])), sprout: true, upper })
}
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

/** Pitchers standing in a ring from a sodden foot, tallest at the heart, with nodding flowers on scapes. */
FORMS.pitcherClump = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = Math.max(3, Math.round(g.arms * 0.9)), a0 = rng.range(0, TAU), ring = H * mix(0.07, 0.16, g.spread)
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.5) / n), a = a0 + i * GOLDEN + rng.range(-0.2, 0.2), p = [Math.cos(a) * q * ring, 0, Math.sin(a) * q * ring], tall = H * mix(1, 0.5, q) * rng.range(0.82, 1.08)
    const d = out(a, mix(0.1, 0.42, g.spread) * q + g.lean * 0.15 + rng.range(-0.03, 0.06))
    limbOf(G, [mad(p, d, -0.01 * H), p], H * 0.01, H * 0.01, { kind: 'socket', tip: d, size: tall / 10, reach: tall, hint: flat(a) })
  }
  for (let i = 0, k = rng.int(5, 9); i < k; i++) { const a = a0 + i / k * TAU + rng.range(-0.3, 0.3), L = H * rng.range(0.12, 0.2); limbOf(G, walk([0, 0.004 * H, 0], out(a, 1.25), L, 7, (d, t) => add(d, [0, -0.12 * t, 0])), H * 0.008, H * 0.003, { kind: 'blade', width: L * 0.12 }) }
  for (let i = 0, k = rng.chance(0.6) ? rng.int(1, 3) : 0; i < k; i++) { const a = a0 + rng.range(0, TAU), L = H * rng.range(1.05, 1.35), pts = walk([Math.cos(a) * ring * 0.4, 0, Math.sin(a) * ring * 0.4], out(a, 0.12), L, 12, (d, t) => t > 0.85 ? add(d, [Math.cos(a) * 0.5, -0.9, Math.sin(a) * 0.5]) : d); limbOf(G, pts, H * 0.007, H * 0.005, { kind: 'scape' }) }
  return G.done()
}
/** A climbing stem that needs nothing to climb: strap leaves, each throwing a tendril that hangs a pitcher. */
FORMS.pitcherLiana = (rng, g) => {
  const G = new Grower(rng), H = g.height, a0 = rng.range(0, TAU), r = H * g.girth, stems = rng.chance(0.5) ? rng.int(2, 3) : 1
  for (let k = 0; k < stems; k++) {
    const az = a0 + k / stems * TAU + rng.range(-0.4, 0.4), side = [-Math.sin(az), 0, Math.cos(az)], tall = H * (k ? rng.range(0.55, 0.85) : 0.92), arch = rng.chance(0.4) ? rng.range(1, 1.8) * rng.sign() : rng.range(-0.5, 0.5)
    const stem = G.limb([Math.cos(az) * r * k, 0, Math.sin(az) * r * k], out(az, g.lean * 0.3 + (stems > 1 ? 0.25 : 0)), tall, { r0: r * (k ? 0.75 : 1), r1: r * 0.35, steps: 18, wander: g.wander * 0.9, rise: Math.abs(arch) > 1 ? 0 : 0.15, bend: [side, arch], flare: g.flare * 0.6, tip: false })
    stem.kind = 'vine'
    const n = Math.max(3, Math.round(g.arms * (k ? 0.75 : 1.05)))
    for (let i = 0; i < n; i++) {
      const t = mix(0.12, 0.96, (i + 0.5) / n), f = G.at(stem, t), a = az + i * 2.4 + rng.range(-0.3, 0.3), L = H * mix(0.3, 0.17, t) * rng.range(0.85, 1.15), leaf = leafOff(G, f, a, L, L * 0.2, 0.3 - t * 0.2)
      const e0 = leaf.nodes.at(-1), low = e0.p[1] < H * 0.28, dir = flat(a), reach = H * mix(0.17, 0.11, t) * rng.range(0.8, 1.15)
      // An upper pitcher hangs at least its own height below the leaf, so its collar stays clear of the leaf and tendril.
      const e = low ? [e0.p[0] + dir[0] * L * 0.6, 0.002 * H, e0.p[2] + dir[2] * L * 0.6] : mad(mad(e0.p, dir, L * rng.range(0.3, 0.6)), UP, -Math.max(H * rng.range(0.08, 0.18), reach * 1.3)); e[1] = Math.max(e[1], 0.002 * H)
      if (e[1] > 0 && (low || rng.chance(0.8))) tendrilTo(G, leaf, e, dir, { r: Math.max(r * 0.28, reach * 0.035), reach, coil: low ? 0.4 : 1, upper: !low && e[1] > reach * 0.4, side: i % 2 ? 1 : -1 })
    }
  }
  return G.done()
}
/** A tall mast with a crown of leaves, pouring arched tendrils that each hang a pitcher in the air. */
FORMS.pitcherChandelier = (rng, g) => {
  const G = new Grower(rng), H = g.height, a0 = rng.range(0, TAU), r = H * g.girth
  const stem = G.limb([0, 0, 0], out(a0, g.lean * 0.2), H * rng.range(0.66, 0.8), { r0: r, r1: r * 0.6, steps: 16, wander: g.wander * 0.3, flare: g.flare, tip: false }); stem.kind = 'vine'
  const top = stem.nodes.at(-1), tiers = rng.chance(0.45) ? 2 : 1
  for (let k = 0, n = rng.int(6, 10); k < n; k++) leafOff(G, top, a0 + k / n * TAU, H * rng.range(0.1, 0.16), H * 0.025, 0.9, 0.9)
  for (let tier = 0; tier < tiers; tier++) {
    const f = tier ? G.at(stem, rng.range(0.55, 0.7)) : top, n = Math.max(4, Math.round(g.arms * (tier ? 0.8 : 1.3))), L = H * mix(0.42, 0.62, g.spread) * (tier ? 0.75 : 1)
    for (let i = 0; i < n; i++) {
      const a = a0 + (i + tier * 0.5) / n * TAU + rng.range(-0.15, 0.15), d = flat(a), L2 = L * rng.range(0.8, 1.15), reach = H * rng.range(0.15, 0.21)
      const e = mad(mad(f.p, d, L2), UP, -L2 * rng.range(0.45, 0.8)), p1 = mad(mad(f.p, d, L2 * 0.45), UP, L2 * rng.range(0.15, 0.32))
      // Down past one side of the pitcher, clear of its collar, then a hook up into its foot: never through the vessel.
      const s = mul([-d[2], 0, d[0]], i % 2 ? 1 : -1), c = reach * 0.9, by = (k, h, o = 0) => mad(mad(mad(e, s, c * k), UP, reach * h), d, c * o)
      hang(G, curve([f.p, mad(mad(f.p, d, L2 * 0.12), UP, L2 * 0.12), p1, by(1, 1.4, -0.3), by(1.05, 0.35), by(0.6, -0.3), by(0.14, -0.22), e], 34), f, e, Math.max(r * 0.25, reach * 0.025), { reach, r1: reach * 0.02, hint: d })
    }
  }
  return G.done()
}
/** Squat urns seated on the bog in one or two rings, mouths outward, round a knot of fleshy leaves. */
FORMS.pitcherUrns = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = Math.max(4, Math.round(g.arms)), a0 = rng.range(0, TAU), ring = H * mix(0.42, 0.62, g.spread), rows = n > 7 ? 2 : 1
  for (let i = 0; i < n; i++) {
    const row = rows > 1 && i % 3 === 2 ? 1 : 0, a = a0 + i * GOLDEN * (rows > 1 ? 1 : 0) + (rows > 1 ? 0 : i / n * TAU) + rng.range(-0.15, 0.15), q = (row ? 0.55 : 1) * rng.range(0.85, 1.05)
    const p = [Math.cos(a) * ring * q, 0, Math.sin(a) * ring * q], reach = H * rng.range(0.26, 0.38) * (row ? 0.7 : 1), d = out(a, rng.range(0.15, 0.4) * (row ? 0.6 : 1))
    limbOf(G, [mad(p, d, -0.01 * H), p], H * 0.01, H * 0.01, { kind: 'socket', tip: d, size: reach / 2, reach, hint: flat(a) })
  }
  for (let i = 0, k = rng.int(6, 9); i < k; i++) { const a = a0 + (i + 0.5) / k * TAU, L = H * rng.range(0.28, 0.42); limbOf(G, walk([0, 0.01 * H, 0], out(a, 0.85), L, 7, (d, t) => add(d, [0, -0.35 * t, 0])), H * 0.02, H * 0.01, { kind: 'blade', width: L * 0.26 }) }
  return G.done()
}

/** Limb kinds other team files draw: KINDS[kind](ctx, mesh, limb). */
export const KINDS = {}
/** Bog stems: a vine with leaf scars, strap leaves, wiry tendrils and flower scapes, each limb by its kind. */
STEMS.creeper = (ctx, m, sk) => {
  const { pal } = ctx
  for (const l of sk.limbs) {
    if (l.kind === 'socket') continue
    if (KINDS[l.kind]) { m.at().glow(); KINDS[l.kind](ctx, m, l); continue }
    if (l.kind === 'blade' || l.kind === 'petiole') { blade(ctx, m, l, l.kind === 'petiole' ? { shape: t => 0.16 + 0.84 * Math.sin(Math.PI * clamp(t) ** 1.5) ** 0.6, thick: 0.12 } : {}); continue }
    if (l.kind === 'tendril' || l.kind === 'stalk') {
      // A pitcher's tendril grows out of its leaf from a point and swells into the pitcher's foot.
      const [sw, ph] = swayOf(l), swell = l.foot ? t => (l.sprout ? smooth(0, 0.05, t) : 1) * (1 + 0.6 * smooth(0.9, 1, t)) : undefined
      m.skin(0.35, 0.5); limbTube(ctx, m, l, { sides: l.kind === 'stalk' ? 8 : 6, dense: 3, cap: l.foot ? 'round' : 'none', swell, color: (t, T) => (m.flex(sw, t, ph), pal.stemAt(0.3 + 0.35 * t)) }); continue
    }
    if (l.kind === 'scape') { m.skin(0.3, 0.4); limbTube(ctx, m, l, { sides: 7, dense: 3 }); FLOWERS[l.flower ?? 'nodding'](ctx, m, l); continue }
    const step = ctx.rng.range(0.05, 0.09) * ctx.height
    m.skin(0.3, 0.45); limbTube(ctx, m, l, { sides: l.depth ? 8 : 14, dense: 3, swell: (t, T) => 1 + 0.12 * Math.exp(-((T * ctx.height / step % 1 - 0.5) ** 2) * 160), color: (t, T, a, p) => { const c = pal.stemAt(T * 0.85), b = Math.exp(-((T * ctx.height / step % 1 - 0.5) ** 2) * 220); return c.map((x, i) => mix(x * (0.85 + 0.15 * Math.cos(a * 5)), pal.top[i], b * 0.3)) } })
  }
}
/** Flowers at the end of a scape, by name. Other team files add to this. */
export const FLOWERS = {}
/** A nodding flower at the end of a scape: sepals like a skirt, long petals hanging past an umbrella. Local +y hangs along the scape. */
FLOWERS.nodding = function nodding(ctx, m, l) {
  const { pal, rng, lit } = ctx, e = l.nodes.at(-1), R = ctx.height * rng.range(0.028, 0.042), f = frame(e.p, l.dir), n = 5, ph = e.phase, k = ctx.k(8, 4)
  m.at(f, R).bind(e.flex ?? 1, ph).skin(0.6, 0.4).glow()
  turned(m, [0, -0.15, 0], UP, 0.2, PROFILES.ball, { sides: 10, paint: v => m.flex(0.3, 0.5, ph).ink(pal.stemAt(0.75 + 0.25 * v), 0.7) })
  const leaf = (a, w0, spine, cup, color, along) => surface(m, 6, k, (u, v) => { const x = u * 2 - 1, c = spine(v), r = [Math.cos(a), 0, Math.sin(a)], s = [-Math.sin(a), 0, Math.cos(a)], w = w0 * Math.sin(Math.PI * (0.06 + 0.94 * v) ** 0.8) ** 0.7; return add(add(mad(mul(r, c[0]), UP, c[1]), mul(s, x * w)), mul(r, -cup * w * (1 - x * x))) }, { thin: true, paint: (u, v) => m.flex(0.35, along(v), ph).ink(color(u, v), 0.55 + 0.45 * v) })
  for (let i = 0; i < n; i++) leaf(i / n * TAU, 0.4, v => [0.18 + 0.7 * v, 0.1 + 0.25 * v + 0.3 * v * v], -0.12, (u, v) => pal.backAt(0.3 + 0.5 * v), v => 0.5 + 0.2 * v)
  for (let i = 0; i < n; i++) leaf((i + 0.5) / n * TAU, 0.3, v => [0.24 + 0.2 * v + 0.45 * v ** 3, 0.15 + 1.55 * v], 0.1, (u, v) => pal.discAt(0.45 + 0.5 * v).map(x => x * (0.85 + 0.15 * Math.cos((u - 0.5) * 18))), v => 0.55 + 0.45 * v)
  tube(m, [[0, 0.05, 0], [0, 0.45, 0], [0, 0.8, 0]], { sides: 6, radius: () => 0.05, cap: 'none', paint: t => m.flex(0.3, 0.55, ph).ink(pal.leafAt(0.6)) })
  surface(m, ctx.k(30, 12), 4, (u, v) => { const a = u * TAU, r = v * 0.62 * (1 + 0.16 * Math.cos(a * n)); return [Math.cos(a) * r, 0.78 + 0.22 * v * v, Math.sin(a) * r] }, { loop: true, thin: true, paint: (u, v) => m.flex(0.3, 0.6, ph).ink(pal.leafAt(0.5 + 0.4 * v), 0.6 + 0.4 * v).glow(pal.glow2, (1 - v) * 0.4 * lit) })
  m.at()
}
