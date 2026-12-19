// Flowers. One petal builder that every bloom family shares, and the stalks, leaves and small organs around it.
// A petal grows along +y of its frame with its inner face towards +z. Its size is its length in metres.
import { add, clamp, cross, GOLDEN, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU, toWorld } from '../core/math.js'
import { PROFILES, spiral, surface, tube, turned } from '../core/shapes.js'
import { cells, fbm } from '../core/noise.js'
import { tune } from '../core/color.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { limbTube, STEMS } from './stems.js'
import { COVERS, onStems } from './covers.js'

export const UP = [0, 1, 0]
export const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
export const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k]
/** Write in world space into the part whose pivot is p on axis a. What is stuck on a part (a bead on a thread, a spine on a
 *  bract) shares its pivot so the two move as one piece; a part drawn with surface() after a bare m.at() needs it too, or it
 *  pivots on the plant's foot. Call m.at() after. */
export const WORLD = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
export const hold = (m, p, a = UP) => m.at(WORLD).root(p, a)

// How the outline closes: superellipse powers [a, b], and how far along it the top edge cuts it off.
const TIPS = { round: [2, 2, 1], point: [1.35, 1.1, 1], acute: [1, 0.65, 1], notch: [2, 2, 0.86], fork: [1.8, 1.5, 0.8], teeth: [2.4, 2.4, 0.9], square: [4, 3, 0.94] }

/** The outline and habits every petal of one flower shares, drawn once per flower. Pin anything. */
export function petalShape(rng, pin = {}) {
  return {
    tip: rng.weighted({ round: 5, point: 3, acute: 2, notch: 2, fork: 1, teeth: 1, square: 1 }),
    claw: rng.range(0.03, 0.09), clawLen: rng.chance(0.35) ? rng.range(0.08, 0.22) : 0.01, width: rng.range(0.16, 0.4), at: rng.range(0.45, 0.72), full: rng.range(0.5, 1.4),
    swirl: rng.chance(0.3) ? rng.range(0.25, 0.6) * rng.sign() : rng.range(-0.08, 0.08),
    cup: rng.range(0, 0.6), lift: 0, reflex: rng.range(-0.2, 0.7), curl: rng.chance(0.3) ? rng.range(-1.2, 2) : 0, twist: rng.chance(0.25) ? rng.range(-0.7, 0.7) : 0,
    ruffle: rng.chance(0.5) ? rng.range(0.05, 0.35) : 0, waves: rng.range(2.5, 7), keel: rng.range(0, 0.6), pleats: 0,
    veins: rng.int(3, 7), venation: 'fan', notch: rng.range(0.08, 0.2), teeth: rng.int(3, 7), ...pin,
  }
}

/** Half width at y along the petal, on one side (-1 left, 1 right). The swirl moves the widest point, so petals turn like a pinwheel. */
export function halfWidth(o, y, side) {
  const sw = o.swirl * side, at = clamp(o.at - sw * 0.22, 0.2, 0.88), W = o.width * (1 + sw * 0.55), [a, b, end] = TIPS[o.tip]
  // Waist: a three-lobed lip. Lobes: teeth that point back to the foot, as on a dandelion leaf.
  const waist = (o.waist ? 1 - o.waist * Math.exp(-(((y - 0.5) / 0.09) ** 2)) : 1) * (o.lobes ? 1 - o.lobeDepth * ((y * o.lobes) % 1) ** 1.5 * smooth(0.08, 0.25, y) * (1 - smooth(0.85, 1, y)) : 1)
  if (y < at) { const x = clamp((y - o.clawLen) / Math.max(0.05, at - o.clawLen)); return mix(o.claw, W, Math.sin(x * Math.PI / 2) ** o.full) * waist }
  const x = clamp((y - at) / (1 - at)) * end; return W * Math.max(0, 1 - x ** a) ** (1 / b) * waist
}
/** The top edge as a fraction of the length, across s -1..1: round shoulders, notches, forks and teeth. */
function topEdge(o, s) {
  const [a, b, end] = TIPS[o.tip]; if (end >= 1) return 1
  const q = Math.abs(s), tw = o.width * (1 - end ** a) ** (1 / b), cap = tw * 0.8 * (1 - Math.sqrt(Math.max(0, 1 - q * q)))
  const cut = o.tip === 'notch' ? o.notch * Math.exp(-((s / 0.3) ** 2)) : o.tip === 'fork' ? o.notch * 2.2 * (1 - q) ** 1.4 : o.tip === 'teeth' ? o.notch * 0.55 * (0.5 - 0.5 * Math.cos(q * Math.PI * o.teeth)) : 0
  return 1 - cap - cut
}
/** Vein strength 0..1. Fan veins fork twice on the way out; pinnate veins leave a midrib and branch near the margin. */
export function veinAt(o, s, y) {
  const q = Math.abs(s)
  if (o.venation === 'pinnate') {
    const mid = Math.exp(-((q / 0.035) ** 2)), k = o.veins * 1.6, l = y * k - q ** 0.8 * k * 0.55, f = l - Math.floor(l) - 0.5, l2 = l * 2 + 0.5, f2 = l2 - Math.floor(l2) - 0.5
    return Math.max(mid, Math.exp(-((f / 0.07) ** 2)) * (1 - q * 0.6) * smooth(0.02, 0.1, q) * 0.8, Math.exp(-((f2 / 0.06) ** 2)) * 0.35 * smooth(0.35, 0.7, q))
  }
  const n = o.veins * 2, u = (s * 0.5 + 0.5) * n, l = u - Math.floor(u) - 0.5, f1 = smooth(0.22, 0.5, y), f2 = smooth(0.55, 0.85, y)
  let d = Math.abs(Math.abs(l) - 0.25 * f1); d = Math.abs(d - 0.11 * f2)
  return Math.max(Math.exp(-((d / (0.05 + 0.05 * (1 - y))) ** 2)) * (0.5 + 0.5 * (1 - y)), Math.exp(-((s / 0.05) ** 2)) * (1 - y * 0.4))
}

/**
 * One petal, sepal, bract or leaf on frame f. o from petalShape().
 * paint(s, y, vein, p) sets the brush: s -1..1 across, y 0..1 along, vein 0..1, p local point.
 * mirror -1 draws the mirror image, for two-sided flowers. sway: how far the tip drifts, in petal lengths.
 * pivot: [point, axis] in world space when the petal belongs to a head that beats as one piece about its stalk.
 * stem: a leaf, built as a stem round its midrib, so it bends and breathes but never beats like a head or slides through its neighbours.
 * climb: for a stem leaf, how much flex it gains per metre out along its midrib, as a branch does, so a leaf reaching up under a
 * head sways, breathes and flinches like the stalk beside it instead of like the point it grows from.
 */
export function petal(ctx, m, f, size, o, { paint, phase = 0, sway = 0.1, mirror = 1, nu = 12, nv = 16, pivot, stem = false, climb = 0 } = {}) {
  const K = 28, [f0, p0] = m.b, W = Math.max(0.05, o.width), ph = phase * TAU
  const alpha = y => o.lift * smooth(o.clawLen * 0.5, o.clawLen + 0.15, y) + o.reflex * y ** 1.4 + o.curl * smooth(0.5, 1, y) ** 2
  const cl = [[0, 0, alpha(0)]]
  for (let k = 1; k <= K; k++) { const a = alpha((k - 0.5) / K), q = cl[k - 1]; cl.push([q[0] + Math.cos(a) / K, q[1] - Math.sin(a) / K, alpha(k / K)]) }
  const spine = y => { const g = clamp(y) * K, i = Math.min(K - 1, g | 0), u = g - i, A = cl[i], B = cl[i + 1]; return [mix(A[0], B[0], u), mix(A[1], B[1], u), mix(A[2], B[2], u)] }
  const sy = (u, v) => { const s = (u * 2 - 1) * mirror; return [s, v + (topEdge(o, s) - 1) * v ** 3] }
  const local = (s, y) => {
    const side = s < 0 ? -1 : 1, q = Math.abs(s), w = halfWidth(o, y, side), x = s * w
    let z = (o.cupEnd === undefined ? o.cup * (1 - 0.35 * y) : mix(o.cup, o.cupEnd, smooth(0, 0.9, y))) * x * x / W - o.keel * W * 0.12 * Math.exp(-((s * 3.2) ** 2)) * (1 - y * 0.6)
    if (o.pleats) z += w * 0.12 * Math.cos(s * Math.PI * o.pleats) * smooth(0.1, 0.8, y)
    if (o.quilt) z += o.quilt * W * 0.06 * Math.abs(Math.sin(s * Math.PI * o.veins * 0.5)) * Math.abs(Math.sin((y - q * 0.4) * Math.PI * o.veins * 1.4)) * smooth(0.05, 0.3, y)
    if (o.ruffle) z += o.ruffle * w * (q ** 2.2 + 0.6 * y ** 6) * smooth(0.12, 0.6, y) * (Math.sin((y + q * w) * o.waves * TAU + ph + side * 1.3) + 0.35 * Math.sin((y * 2.3 + q) * o.waves * TAU + ph * 2))
    const t = o.twist * y, c = Math.cos(t), sn = Math.sin(t), X = x * c - z * sn, Z = x * sn + z * c, [Y0, Z0, a] = spine(y)
    return [X, Y0 + Math.sin(a) * Z, Z0 + Math.cos(a) * Z]
  }
  const NU = ctx.k(nu, 4), NV = ctx.k(nv, 5)
  m.at(f, size); if (pivot) m.anchor(...pivot)
  surface(m, NU, NV, (u, v) => local(...sy(u, v)), { thin: true, flip: mirror < 0, paint: (u, v, p) => { const [s, y] = sy(u, v); if (stem) m.root(local(0, y), [0, 1, 0], false); if (climb) m.bind(clamp(f0 + climb * y * size), p0); m.flex(sway, v, phase); paint(s, y, veinAt(o, s, y), p) } })
  m.at(); if (climb) m.bind(f0, p0)
  // Where things sit on this petal later: (u 0..1 across, v 0..1 along) -> world point on the petal as drawn, between its grid
  // points, so a bead on the margin touches it however coarse the petal is.
  const g = (i, j) => toWorld(f, mul(local(...sy(i / NU, j / NV)), size))
  return (u, v) => { const x = clamp(u) * NU, y = clamp(v) * NV, i = Math.min(NU - 1, Math.floor(x)), j = Math.min(NV - 1, Math.floor(y)), a = x - i, b = y - j; return lerp3(lerp3(g(i, j), g(i + 1, j), a), lerp3(g(i, j + 1), g(i + 1, j + 1), a), b) }
}

/** Glistening beads along a petal's margin, each on its own short stalk: glandular hairs. at from petal(). */
export function jewels(ctx, m, at, n, size, { ink, glow = 0.6, phase = 0, sway = 0.1, L = 1, from = 0.3, pivot } = {}) {
  const k = ctx.count(n), sides = ctx.sides(5)
  if (pivot) hold(m, ...pivot)
  m.skin(0.3, 0.9, 0.3)
  for (let i = 0; i < k; i++) {
    const t = (i + 0.5) / k, u = t < 0.5 ? 0 : 1, v = from + (1 - from) * (t < 0.5 ? t * 2 : (1 - t) * 2) * 0.97, p = at(u, v), c = at(0.5, v), d = norm(add(sub(p, c), mul(sub(at(0.5, Math.min(1, v + 0.05)), at(0.5, v)), 2)))
    turned(m, p, d, size * (0.7 + 0.5 * v), [[0.18, 0], [0.16, 1.6], [0.6, 2], [0.75, 2.5], [0.5, 3], [0, 3.1]], { sides, paint: w => m.flex(sway * L, v, phase).ink(ink(w), 0.7 + 0.3 * w).glow(ctx.pal.glow2, w > 0.5 ? glow * ctx.lit : 0) })
  }
}

/**
 * A painter for petals. look: ramp(y, s) colour along the petal, vein colour and veinK, pattern
 * ('plain' | 'guides' | 'eye' | 'tipped' | 'picotee' | 'spots' | 'stripe'), mark colour, glowAt ('vein' | 'edge' | 'base' | 'none'), glowK, soft, gloss, pearl.
 */
export function petalInk(ctx, m, look) {
  const L = { soft: 0.8, gloss: 0.3, pearl: 0, veinK: 0.45, glowK: 0.5, pattern: 'plain', glowAt: 'none', seed: 0, ...look }, lit = ctx.lit, glow = L.glowColor ?? ctx.pal.glow
  return (s, y, vein, p) => {
    let c = L.ramp(y, s), k = 0; const q = Math.abs(s)
    const vk = L.pattern === 'guides' ? L.veinK * (1.6 - 1.4 * smooth(0.2, 0.75, y)) : L.veinK
    if (L.vein) c = lerp3(c, L.vein, clamp(vein * vk))
    if (L.pattern === 'eye') k = smooth(0.1, 0.18, y) * (1 - smooth(0.3, 0.42, y + q * 0.1))
    else if (L.pattern === 'tipped') k = smooth(0.62, 0.9, y + q * 0.08)
    else if (L.pattern === 'picotee') k = smooth(0.8, 0.95, Math.max(q, (y - 0.15) / 0.85)) * smooth(0.2, 0.4, y)
    else if (L.pattern === 'stripe') k = (1 - smooth(0.1, 0.22, q)) * smooth(0.05, 0.2, y) * 0.85
    else if (L.pattern === 'spots') { const w = m.world(p), [d] = cells(w[0] * L.spotScale + L.seed, w[1] * L.spotScale, w[2] * L.spotScale); k = (1 - smooth(0.18, 0.3, d)) * (1 - smooth(0.25, 0.6, y)) * smooth(0.04, 0.12, y) }
    if (k) c = lerp3(c, L.mark, k)
    const g = L.glowAt === 'vein' ? vein ** 2 * (1 - y * 0.5) : L.glowAt === 'edge' ? smooth(0.86, 1, Math.max(q, y)) : L.glowAt === 'base' ? (1 - smooth(0, 0.35, y)) ** 2 : L.glowAt === 'mark' ? k : 0
    m.ink(c, 0.5 + 0.5 * smooth(0, 0.35, y)).skin(L.soft, L.gloss, L.pearl).glow(glow, g * L.glowK * lit)
  }
}

/** Frame leaving head frame f at angle a round its axis, tilted from the axis by tilt, from radius r and height h (metres). Inner face looks back at the axis. */
export function around(f, a, tilt, r = 0, h = 0, roll = 0) {
  const c = Math.cos(a), s = Math.sin(a), out = add(mul(f.x, c), mul(f.z, s)), y = norm(add(mul(f.y, Math.cos(tilt)), mul(out, Math.sin(tilt))))
  let x = add(mul(f.x, -s), mul(f.z, c)), z = cross(x, y); if (roll) { x = rotate(x, y, roll); z = rotate(z, y, roll) }
  return { o: add(f.o, add(mul(out, r), mul(f.y, h))), x, y, z }
}
/** A frame whose +y is dir and whose +z faces as near to `face` as it can. */
export function facing(o, dir, face = UP) {
  const y = norm(dir); let x = cross(y, face); if (Math.hypot(...x) < 1e-4) x = perp(y); x = norm(x); return { o, x, y, z: cross(x, y) }
}

/**
 * A thread: stamen, corona filament, style or whisker. Starts at p heading d, L long. droop pulls it down, curl rolls its end,
 * wave makes it snake. head: a profile name from PROFILES or 'anther'. ink(t) colour along it. Returns the end and its direction.
 */
export function filament(ctx, m, p, d, L, { r = 0.01, taper = 0.55, droop = 0, curl = 0, wave = 0, steps = 10, head = null, headSize = 2.5, ink, headInk, glow = 0, headGlow = 0, phase = 0, sway = 0.25, sides = 5, cap = 'round', axis, goal, pull = 0, pivot } = {}) {
  const pts = [], ax = axis ?? perp(d), q = phase * 9.7; let dir = norm(d)
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; pts.push(p); p = mad(p, dir, L / steps)
    if (droop) dir = norm(add(dir, [0, -droop * 2.2 / steps, 0]))
    if (goal) dir = steer(dir, goal, pull / steps * (0.3 + t))
    if (curl) dir = rotate(dir, ax, curl * 3 / steps * t)
    if (wave) dir = norm(add(dir, mul(cross(dir, ax), Math.sin(t * 8 + q) * wave * 3 / steps)))
  }
  const e = pts[steps], ed = norm(sub(e, pts[steps - 1])), lit = ctx.lit
  pivot ? hold(m, ...pivot) : m.at()
  tube(m, pts, { sides: ctx.sides(sides), radius: t => r * (1 - t * taper), cap: head ? 'none' : cap, paint: t => m.flex(sway * L, t, phase).ink(ink(t), 0.55 + 0.45 * t).glow(ctx.pal.glow, t ** 3 * glow * lit) })
  if (head) {
    m.flex(sway * L, 1, phase)
    if (head === 'anther') { const s = norm(add(cross(ed, ax), mul(ed, 0.2))); turned(m, mad(e, s, -r * headSize * 1.3), s, r * headSize * 0.62, PROFILES.drop, { sides: ctx.sides(6), paint: v => m.ink(headInk(v), 0.7 + 0.3 * v).glow(ctx.pal.glow2, headGlow * lit) }) }
    else turned(m, mad(e, ed, -r * 0.5), ed, r * headSize, PROFILES[head], { sides: ctx.sides(7), paint: v => m.ink(headInk(v), 0.65 + 0.35 * v).glow(ctx.pal.glow2, headGlow * (0.4 + 0.6 * v) * lit) })
  }
  return { end: e, dir: ed, pts }
}

/**
 * A long soft thread that leaves along `out`, rises and leans with the air, and hooks at its end: corona streamers, whiskers.
 * w is its width at the root.
 */
export function streamer(ctx, m, p, out, L, { w = 0.01, rise = 0.75, lean = 0.5, hook = 0.6, wob = 0.16, steps = 18, ink, glow = 0.6, head = null, headInk, phase = 0, sway = 0.4, pivot } = {}) {
  const rng = ctx.rng, pts = [], q = rng.range(0, 6), f = rng.range(0.6, 1.5), goal = norm(add(add(mul(UP, rise + rng.range(-0.2, 0.2)), mul(ctx.drift, lean)), mul(out, 0.3))); let d = norm(out)
  for (let j = 0; j <= steps; j++) {
    const t = j / steps; pts.push(p); p = mad(p, d, L / steps)
    const k = Math.sin(t * 7 * f + q) * wob * (0.3 + t)
    d = norm(add(steer(d, goal, 2.4 / steps * (0.4 + t)), [Math.cos(q) * k, Math.sin(q * 1.7) * k * 0.5, Math.sin(q) * k]))
    if (t > 0.8) d = norm(add(d, mul(out, hook * (t - 0.8) * 4 / steps * 6)))
  }
  pivot ? hold(m, ...pivot) : m.at()
  tube(m, pts, { sides: ctx.sides(5), radius: t => w * (1.2 * (1 - t) ** 0.8 + 0.25 + 0.45 * Math.exp(-((t - 0.95) ** 2) * 500)), cap: head ? 'none' : 'point', paint: t => m.flex(L * sway, t, phase).skin(0.7, 0.5).ink(ink(t), 0.6 + 0.4 * t).glow(ctx.pal.glow2, (t > 0.86 ? 1 : t * 0.15) * glow * ctx.lit) })
  if (head) { m.flex(L * sway, 1, phase); turned(m, pts[steps], norm(sub(pts[steps], pts[steps - 1])), w * 1.6, PROFILES[head], { sides: ctx.sides(6), paint: v => m.ink(headInk(v), 0.7 + 0.3 * v).glow(ctx.pal.glow2, glow * ctx.lit) }) }
}

/** A point along a limb: { p, dir, r, flex, phase, t, climb }; climb is flex gained per metre up the limb there. */
export function along(limb, t) {
  const N = limb.nodes, f = clamp(t) * (N.length - 1), i = Math.min(N.length - 2, Math.floor(f)), u = f - i, a = N[i], b = N[i + 1], k = key => mix(a[key], b[key], u)
  return { p: lerp3(a.p, b.p, u), dir: norm(sub(b.p, a.p)), r: k('r'), flex: k('flex'), phase: k('phase'), t: k('t'), climb: (b.flex - a.flex) / (Math.hypot(...sub(b.p, a.p)) || 1) }
}

/** Florets packed by the golden angle on a dome: daisy discs, thistle heads. Outer ones open first. */
export function florets(ctx, m, f, R, { n = 220, dome = 0.45, size = 1, inner, outer, glow = 0.4, sway = 0, pivot } = {}) {
  const lit = ctx.lit, k = ctx.count(n), sides = ctx.sides(5)
  if (pivot) hold(m, ...pivot); else m.at()
  m.skin(0.45, 0.55, 0.1)
  spiral(k, (i, q, a) => {
    const b = (1 - q) * Math.PI / 2 * 0.98 + 0.02, h = Math.sin(b) * dome, rr = Math.cos(b), d = norm(add(mul(f.y, Math.sin(b) + 0.4), add(mul(f.x, Math.cos(a) * rr), mul(f.z, Math.sin(a) * rr))))
    const p = add(f.o, add(mul(f.y, h * R), add(mul(f.x, Math.cos(a) * rr * R), mul(f.z, Math.sin(a) * rr * R)))), ripe = smooth(0.55, 0.95, q), s = R * 0.055 * size * (0.55 + 0.6 * ripe) * Math.sqrt(220 / Math.max(60, n))
    turned(m, p, d, s, ripe > 0.5 ? [[0.5, 0], [0.62, 0.8], [1.05, 1.5], [0.9, 1.8], [0, 1.6]] : PROFILES.bead, { sides, section: ripe > 0.5 ? t => 0.8 + 0.25 * Math.cos(t * 5) : null, paint: v => m.flex(sway, 1, 0).ink(lerp3(inner(q), outer(q), v), 0.45 + 0.55 * v).glow(ctx.pal.glow2, v * glow * ripe * lit) })
  })
}

/** A fleshy knob under the flower where petals and sepals meet the stalk. Profile in units of r. */
export function receptacle(ctx, m, f, r, ink, profile = [[0, -0.62], [0.35, -0.56], [0.55, -0.4], [0.75, 0], [1.05, 0.45], [1.1, 0.7], [0.8, 0.95], [0, 1.02]], pivot) {
  if (pivot) hold(m, ...pivot); else m.at()
  m.skin(0.4, 0.5).flex(0).glow()
  turned(m, f.o, f.y, r, profile, { sides: ctx.sides(14), section: t => 1 + 0.06 * Math.cos(t * 5), paint: v => m.ink(ink(v), 0.55 + 0.45 * v) })
}

/** Leaf colours: dark at the foot, the palette's leaf ramp out to the tip, veins lit or dark. */
export function leafInk(ctx, m, { light = 0, veinK = 0.35, lift = 0 } = {}) {
  const pal = ctx.pal, vein = tune(pal.top, 0.12, 1.2)
  return (s, y, v, p) => { const c = pal.leafAt(clamp(lift + 0.05 + y * 0.38 + light)), d = 0.62 + 0.38 * smooth(0, 0.3, y); m.ink(lerp3(shade(c, d * (0.85 + 0.15 * Math.abs(s))), vein, v * veinK), 0.55 + 0.45 * y).skin(0.5, 0.45, 0).glow() }
}
/** One leaf on a stem point: petiole, sheath and blade. s from onStems(). */
export function stemLeaf(ctx, m, s, L, shape, ink, { up = 0.5, droop = 0.5, nu = 12, nv = 16 } = {}) {
  const y = norm(add(add(mul(s.n, 1), mul(s.dir, up)), [0, 0.15, 0]))
  m.bind(s.flex, s.phase)
  petal(ctx, m, facing(mad(s.p, s.n, -s.r * 0.5), y, add(s.dir, mul(s.n, -0.3))), L, { ...shape, reflex: shape.reflex + droop }, { paint: ink, phase: s.phase + s.a, sway: 0.08, nu, nv, stem: true, climb: s.climb ?? 0 })
}

/** A ring of leaves at the foot, arching out. */
export function rosette(ctx, m, n, L, shape, ink, { tilt = 1.1, r = 0, droop = 0.6, a0 = 0 } = {}) {
  const rng = ctx.rng, f = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
  m.bind(0, 0)
  for (let i = 0; i < n; i++) {
    const a = a0 + i * GOLDEN + rng.range(-0.2, 0.2), l = L * rng.range(0.7, 1.1) * (1 - 0.25 * (i / n)), t = tilt * rng.range(0.85, 1.1) - 0.25 * (i / n)
    petal(ctx, m, around(f, a, t, r, L * 0.01), l, { ...shape, reflex: shape.reflex + droop * rng.range(0.7, 1.3), twist: rng.range(-0.25, 0.25) }, { paint: ink, phase: i * 0.13, sway: 0.06, stem: true })
  }
}

/** Green stalks with fine ribs and a dark foot. */
STEMS.stalk = (ctx, m, sk) => {
  const k = ctx.rng.int(6, 12), pal = ctx.pal; m.skin(0.4, 0.5)
  for (const l of sk.limbs) limbTube(ctx, m, l, { sides: l.depth ? 8 : 12, section: a => 1 - 0.035 * Math.abs(Math.cos(a * k / 2)), color: (t, T, a) => shade(pal.stemAt(0.08 + T * 0.92), 0.9 + 0.1 * Math.cos(a * k)) })
}
/** A few large clasping leaves low on each stalk, smaller as they climb, turning by the golden angle. */
COVERS.leafy = (ctx, m, sk) => {
  const shape = ctx.once('leaf', rng => petalShape(rng, { tip: rng.pick(['point', 'acute', 'round']), width: rng.range(0.12, 0.26), at: rng.range(0.3, 0.5), claw: 0.09, clawLen: 0.02, cup: rng.range(0.2, 0.6), swirl: 0, curl: 0, twist: 0, ruffle: rng.chance(0.3) ? 0.12 : 0, venation: 'pinnate', veins: rng.int(5, 9), keel: 0.8, reflex: rng.range(0.2, 0.6) }))
  const L = ctx.height * 0.2 * (ctx.g.coverLength ?? 1), ink = leafInk(ctx, m), rng = ctx.rng, dens = ctx.g.coverDensity ?? 1
  m.at().flex(0).glow()
  for (const l of sk.limbs) {
    if (l.depth > 1) continue
    const k = Math.max(1, Math.round((l.depth ? 1.2 : 3) * dens * rng.range(0.7, 1.3))), a0 = rng.range(0, TAU)
    for (let i = 0; i < k; i++) {
      const t = (l.depth ? 0.15 : 0.05) + 0.5 * (i / k) ** 1.3 + rng.range(0, 0.06), q = along(l, t), a = a0 + i * GOLDEN * 1.3, x = perp(q.dir), n = norm(add(mul(x, Math.cos(a)), mul(cross(q.dir, x), Math.sin(a))))
      stemLeaf(ctx, m, { ...q, n, p: mad(q.p, n, q.r * 0.6), a }, L * (1 - 0.55 * i / k) * (l.depth ? 0.6 : 1) * rng.range(0.85, 1.1), shape, ink, { up: 0.8, droop: 0.3 })
    }
  }
}

/** Several stalks rising from one foot, of differing heights, leaning out: a bunch of flowers. */
FORMS.bouquet = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = Math.max(1, Math.round(g.arms)), r = H * g.girth, a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) {
    const a = a0 + i * GOLDEN, k = n === 1 ? 1 : mix(1, 0.5, (i / (n - 1)) ** 0.8) * rng.range(0.9, 1.05), tilt = n === 1 ? g.lean * 0.4 : mix(0.05, 0.75, g.spread) * (0.4 + i / n) * rng.range(0.8, 1.2), side = [-Math.sin(a), 0, Math.cos(a)]
    G.limb([Math.cos(a) * r * 0.6, 0, Math.sin(a) * r * 0.6], [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)], H * k, { r0: r * (1 - i * 0.04), r1: r * 0.55, steps: 14, wander: g.wander * 0.3, bend: [side, -tilt * 0.6 - g.droop * 0.5], flare: g.flare * 0.4 })
  }
  return G.done()
}
/** Stems that rise and arch over, bowing at the end: orchid sprays, fountains, canes. */
FORMS.arch = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = Math.max(1, Math.round(g.arms)), r = H * g.girth, a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * TAU + rng.range(-0.4, 0.4), tilt = rng.range(0.05, 0.3) + g.spread * 0.25, side = [-Math.sin(a), 0, Math.cos(a)], o = [Math.cos(a) * r * 1.5, 0, Math.sin(a) * r * 1.5]
    G.limb(o, [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)], H * rng.range(0.85, 1.05), { r0: r, r1: r * 0.45, steps: 20, wander: g.wander * 0.25, bend: [side, -(0.95 + g.droop * 0.7) * rng.range(0.8, 1.15)] })
  }
  return G.done()
}

/** A stalk that forks again and again, each fork ending in a flower. */
FORMS.cyme = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth, split = rng.range(0.4, 0.62)
  const trunk = G.limb([0, 0, 0], [Math.sin(g.lean * 0.3), 1, 0], H * split, { r0: r, r1: r * 0.8, steps: 12, wander: g.wander * 0.3, flare: g.flare * 0.5, tip: false })
  const fork = (node, dir, L, rad, level) => {
    const n = level === 0 ? Math.max(2, Math.min(5, Math.round(g.arms))) : 2, a = rng.range(0, TAU)
    for (let i = 0; i < n; i++) {
      const az = a + i / n * TAU, side = norm(add(mul(perp(dir), Math.cos(az)), mul(cross(dir, perp(dir)), Math.sin(az)))), tilt = mix(0.25, 0.65, g.spread) * rng.range(0.8, 1.15) * (level ? 0.8 : 1), d = norm(add(mul(dir, Math.cos(tilt)), mul(side, Math.sin(tilt)))), last = level >= g.tiers - 1
      const limb = G.limb(node.p, d, L * rng.range(0.8, 1.1), { r0: rad * 0.9, r1: rad * 0.6, steps: 8, wander: g.wander * 0.4, rise: 0.6 - g.droop, depth: level + 1, from: node, tip: last })
      if (!last) fork(limb.nodes[limb.nodes.length - 1], limb.dir, L * 0.7, rad * 0.7, level + 1)
    }
  }
  fork(trunk.nodes[trunk.nodes.length - 1], trunk.dir, H * (1 - split) * (g.tiers > 1 ? 0.55 : 0.9), r * 0.8, 0)
  return G.done()
}

/** A closed bud: n petals folded round the axis of f, twisted shut. open 0..1 lets them part. */
export function bud(ctx, m, f, L, n, ink, { open = 0, twist = 0.5, phase = 0, pivot = [f.o, f.y] } = {}) {
  const sh = { tip: 'point', claw: 0.12, clawLen: 0.01, width: 0.42, at: 0.42, full: 0.7, swirl: 0.2, cup: 1.4, cupEnd: 0.9, lift: 0, reflex: -0.35 + open * 0.5, curl: 0, twist, ruffle: 0, waves: 3, keel: 0.3, pleats: 0, veins: 4, venation: 'fan', notch: 0.1, teeth: 3 }
  hold(m, ...pivot).flex(0)
  turned(m, f.o, f.y, L * 0.1, [[0, -0.75], [0.5, -0.5], [0.9, 0], [1, 0.5], [0, 0.8]], { sides: ctx.sides(8), paint: v => ink(0, v * 0.1, 0, [0, 0, 0]) })
  for (let i = 0; i < n; i++) petal(ctx, m, around(f, i / n * TAU + phase, 0.28 + open * 0.5, L * 0.07, 0), L * ctx.rng.range(0.92, 1.05), sh, { paint: ink, phase: phase + i / n, sway: 0.04, nu: 6, nv: 8, pivot })
}

/** Steer a direction towards the horizontal by k: flowers on tall stalks turn to face out. */
export const nod = (d, k) => steer(d, norm([d[0], 0.0001, d[2]]), k)
export { fbm }
