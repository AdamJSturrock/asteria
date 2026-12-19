// The leaf library: Earth's leaf types, each with alien versions, behind one function any family can call.
//   kinLeaf(ctx, mesh, frame, size, options)   grows along +y of the frame, face towards +z, `size` its length in metres.
// Types: simple, lobed, toothed, palmate, compound, pinnate, needle, scale, frond, blade, peltate, heart, fan.
// Alien versions: translucent (passes light, lit rim), veined (veins of light), frilled (ruffled margin), beaded (lit beads on the
// edge), tendrils (the tip splits into curling threads), crystal (faceted, glassy, a prism at the tip), eyed (eye-spot rings).
// `amount` 0..1 says how far a leaf has gone: 0 is the Earth leaf, still faintly lit along its midrib.
// Genes (group 'leaf'): leafType, leafAlien, leafAmount, leafScale; leafOptions(ctx) reads them, so a family only has to ask.
// The simple, toothed and lobed outlines follow the leaf outlines of ProcThreeTree (MIT, see THIRD_PARTY.md).
import { GENES } from '../families/registry.js'
import { add, clamp, frame, mix, norm, smooth, TAU } from '../core/math.js'
import { surface, turned } from '../core/shapes.js'

export const LEAF_TYPES = ['simple', 'lobed', 'toothed', 'palmate', 'compound', 'pinnate', 'needle', 'scale', 'frond', 'blade', 'peltate', 'heart', 'fan']
export const LEAF_ALIENS = ['none', 'translucent', 'veined', 'frilled', 'beaded', 'tendrils', 'crystal', 'eyed']
Object.assign(GENES, {
  leafType: [0, 13, 0, 'Leaf: simple, lobed, toothed, palmate, compound, pinnate, needle, scale, frond, blade, peltate, heart, fan', 'leaf'],
  leafAlien: [0, 8, 0, 'Alien leaf: none, translucent, veined, frilled, beaded, tendrils, crystal, eyed', 'leaf'],
  leafAmount: [0, 1, 0.5, 'How alien the leaf', 'leaf'], leafScale: [0.4, 2.5, 1, 'Leaf size', 'leaf'],
})
const pick = (list, v) => list[clamp(Math.floor(v ?? 0), 0, list.length - 1)]
/** Leaf options from a plant's genes, drawn once per plant so every leaf on it matches. over: anything to pin. */
export function leafOptions(ctx, over = {}) {
  const g = ctx.g, base = ctx.once('kinleaf', r => ({ lobes: r.int(3, 6), teeth: r.int(10, 22), wide: r.range(0.8, 1.2), cup: r.range(-0.15, 0.3), curl: r.range(-0.2, 0.5), tilt: r.range(0.6, 1.4), seed: r.range(0, 9) }))
  return { ...base, type: pick(LEAF_TYPES, g.leafType), alien: pick(LEAF_ALIENS, g.leafAlien), amount: g.leafAmount ?? 0.5, scale: g.leafScale ?? 1, ...over }
}

// Half-widths along the midrib, v 0 at the base to 1 at the tip.
const W = {
  simple: (v, o) => 0.4 * Math.sin(Math.PI * v) ** 0.75 * (1.15 - 0.45 * v) * o.wide,
  toothed: (v, o, s) => 0.36 * Math.sin(Math.PI * v) ** 0.7 * (1.2 - 0.5 * v) * (1 + 0.13 * tooth(v * o.teeth + (s > 0 ? 0.5 : 0))) * o.wide,
  lobed: (v, o, s) => 0.42 * (0.72 + 0.4 * Math.cos((v * o.lobes + (s > 0 ? 0.25 : 0)) * TAU)) * Math.sin(Math.PI * v) ** 0.49 * (0.72 + 0.53 * v) * o.wide,
  scale: (v, o, s) => 0.3 * Math.sin(Math.PI * v) ** 0.6 * (0.45 + 0.55 * Math.abs(Math.cos((v * 7 + (s > 0 ? 0.5 : 0)) * Math.PI))),
  frond: (v, o, s) => 0.34 * (1 - v) ** 0.45 * Math.min(1, v * 6) * (0.3 + 0.7 * Math.abs(Math.sin((v * 9 + (s > 0 ? 0.5 : 0)) * Math.PI)) ** 0.6),
  blade: v => 0.075 * (1 - v ** 1.6) * Math.min(1, v * 7 + 0.25),
  leaflet: v => 0.42 * Math.sin(Math.PI * v) ** 0.7 * (1.1 - 0.3 * v),
}
const tooth = x => { const f = x - Math.floor(x); return f < 0.7 ? f / 0.7 : (1 - f) / 0.3 }

/**
 * One leaf. o: { type, alien, amount, colour(v, x) -> rgb, glow 0..1, sway metres the tip may drift, phase, along0/along1 where it sits
 * on a longer swinging part, pivot/axis to share a pivot with what it hangs from, width multiplier, tone, soft, dry,
 * extra 0..1 how much of the alien trimming (beads) to grow, for plants that carry thousands of leaves }.
 */
export function kinLeaf(ctx, m, f, size, o = {}) {
  const opt = { lobes: 4, teeth: 16, wide: 1, cup: 0.1, curl: 0.2, seed: 0, type: 'simple', alien: 'none', amount: 0, ...o }, a = opt.alien === 'none' ? 0 : clamp(opt.amount)
  // On a plant with thousands of leaves only a share of them grow the trimmings (beads, prisms, split ends), picked by phase.
  const trimmed = (opt.extra ?? 1) >= 1 || Math.abs(Math.sin((opt.phase ?? 0) * 91.7 + size * 13.1) * 43758.5) % 1 < opt.extra
  const leaf = { ctx, m, f, size, o: opt, a, trimmed, k: opt.sway ? opt.sway / size : 0.12, ph: opt.phase ?? 0, a0: opt.along0 ?? 0, a1: opt.along1 ?? 1 }
  m.at(f, size); if (opt.pivot) m.anchor(opt.pivot, opt.axis ?? f.y)
  const build = TYPES[opt.type] ?? TYPES.simple; build(leaf)
  if (a > 0.05 && trimmed && opt.alien === 'beaded') beads(leaf)
  if (a > 0.05 && trimmed && opt.alien === 'crystal') prism(leaf)
  m.at()
}

/** Brush for one vertex of a leaf. v along 0..1, x across -1..1 (0 the midrib), rib how close to a vein 0..1. */
function brush(L, v, x, rib, edge) {
  const { ctx, m, o, a } = L, pal = ctx.pal, ax = Math.abs(x)
  let c = o.colour ? o.colour(v, x) : pal.leafAt(clamp(0.2 + (o.tone ?? 0) + v * 0.45 + ax * 0.25)), g = 0.04 + 0.1 * rib, soft = o.soft ?? 0.65, gloss = 0.45, pearl = 0, gc = pal.glow
  if (o.dry) { c = c.map((y, i) => mix(y, [0.42, 0.3, 0.17][i], 0.75)); g = 0; soft = 0.2; gloss = 0.15 }
  else if (o.alien === 'translucent') { c = c.map((y, i) => mix(y, pal.rim[i], a * 0.55)); soft = mix(soft, 0.98, a); gloss = mix(gloss, 0.85, a); g += a * (0.35 * smooth(0.8, 1, ax + edge) + 0.04) }
  else if (o.alien === 'veined') { c = c.map(y => y * (1 - a * 0.45)); g += a * 1.4 * rib ** 3 }
  else if (o.alien === 'frilled') { c = c.map((y, i) => mix(y, pal.disc[i], a * smooth(0.5, 1, ax) * 0.7)); g += a * 0.3 * smooth(0.85, 1, ax + edge * 0.5); gc = pal.glow2 }
  else if (o.alien === 'crystal') { c = c.map((y, i) => mix(y, pal.tip[i], a * 0.6)); gloss = mix(gloss, 1, a); pearl = a * 0.7; soft = mix(soft, 0.9, a); g += a * 0.35 * (1 - ax) }
  else if (o.alien === 'eyed') { // rings round a spot on each half: dark, bright, dark, a lit pupil
    const d = Math.hypot((ax - 0.48) * 1.6, (v - 0.58) * 2.4), ring = Math.cos(d * 22), on = smooth(0.62, 0.3, d) * a
    c = c.map((y, i) => mix(y, ring > 0.3 ? pal.rim[i] : pal.base[i], on * 0.8)); g += on * smooth(0.12, 0.02, d) * 1.4; gc = pal.glow2
  } else if (o.alien === 'tendrils' || o.alien === 'beaded') g += a * 0.4 * rib
  // A leaf is mostly lamina: keep its light to the veins and marks, so the plant still reads as a shape at night.
  m.flex(L.k, mix(L.a0, L.a1, v), L.ph).skin(soft, gloss, pearl).ink(c, 0.62 + 0.38 * v).glow(gc, clamp(g * (o.glow ?? 1) * 0.5) * ctx.lit)
}

/** A blade drawn about its midrib. width(v, side) half-width; y0 where the blade starts (the stalk below it), len how long. */
function lamina(L, width, { y0 = 0.1, len = 1, ox = 0, oy = 0, dir = [0, 1], scale = 1, nu = 2, nv = 6, fold = 0.15, veins = 6, minor = false } = {}) {
  const { ctx, m, o, a } = L, frill = o.alien === 'frilled' ? a : 0, crystal = o.alien === 'crystal' ? a : 0, split = o.alien === 'tendrils' && !minor && L.trimmed ? a * 0.55 : 0
  const cu = ctx.k(nu, nu), cv = ctx.k(nv, Math.min(nv, 4)), [dx, dy] = dir, cup = o.cup ?? 0.1, curl = o.curl ?? 0.2
  surface(m, cu, cv, (u, v) => {
    const x = u * 2 - 1, s = x < 0 ? -1 : 1, ax = Math.abs(x), cut = split && v > 1 - split ? 1 - (v - 1 + split) / split * 0.8 : 1
    const w = (width(v, o, s) * (1 + frill * 0.3) * (o.width ?? 1) + 0.006) * cut, X = x * w, Y = y0 + v * len
    let Z = ax ** 1.6 * w * cup * 2 - ax * w * fold + curl * v * v * 0.35 + 0.012 * Math.sin(v * veins * TAU + ax * 3)
    if (frill) Z += frill * 0.09 * Math.sin(v * 31 + s * 1.7) * ax ** 2.5 * scale
    if (crystal) Z += crystal * 0.14 * (1 - ax) * w * (v < 0.5 ? 1 : -0.4)
    return [ox + (X * dy + Y * dx) * scale, oy + (-X * dx + Y * dy) * scale, Z * scale]
  }, { thin: true, paint: (u, v) => { const x = u * 2 - 1, ax = Math.abs(x); brush(L, v, x, Math.max(1 - smooth(0, 0.16, ax), Math.abs(Math.sin((v * veins - ax * 0.9) * Math.PI)) ** 14 * (1 - ax * 0.5)), smooth(0.85, 1, ax)) } })
  if (split) for (const s of [-1, 1]) { // the split ends run on as curling threads
    const v0 = 1 - split, w0 = width(v0, o, s || 1) * (o.width ?? 1), x0 = s * w0 * 0.6, n = ctx.k(4, 3)
    surface(m, 1, n, (u, v) => { const t = v, r = (u - 0.5) * w0 * 0.3 * (1 - t), ang = t * 4.2 * (s || 1), X = x0 + r + Math.sin(ang) * 0.12 * t * (s || 0.6), Y = y0 + v0 * len + t * len * split * 1.6, Z = (1 - Math.cos(ang)) * 0.1 * t; return [ox + (X * dy + Y * dx) * scale, oy + (-X * dx + Y * dy) * scale, Z * scale] }, { thin: true, paint: (u, v) => brush(L, Math.min(1, v0 + v * split), 0, 0.6 + 0.4 * v, 0) })
  }
}
/** A short stalk under a blade. */
function stalk(L, y1, w = 0.018) { surface(L.m, 1, 2, (u, v) => [(u - 0.5) * w * 2 * (1 - v * 0.4), v * y1, 0], { thin: true, paint: (u, v) => brush(L, v * y1 * 0.5, 0, 1, 0) }) }
/** A blade laid out round a point: r(phi) the edge at angle phi (0 points along +y), in a sector `span` wide. */
function radialBlade(L, edge, { span = TAU * 0.92, cx = 0, cy = 0.25, flat = false, pleats = 0, nu = 10, nv = 4, rise = 0 } = {}) {
  const { ctx, m, o, a } = L, frill = o.alien === 'frilled' ? a : 0, cu = ctx.k(nu, 6), cv = ctx.k(nv, 3), cup = o.cup ?? 0.1
  surface(m, cu, cv, (u, v) => {
    const phi = (u - 0.5) * span, rr = edge(phi) * v * (1 + frill * 0.12 * Math.sin(phi * 9)), X = Math.sin(phi) * rr, Y = Math.cos(phi) * rr
    let Z = cup * rr * rr * 1.2 + (pleats ? Math.cos(phi * pleats) * 0.05 * v : 0) + frill * 0.07 * Math.sin(phi * 13) * v ** 2.5
    return flat ? [cx + X, cy + rise + Z * 0.5, Y] : [cx + X, cy + Y, Z]
  }, { thin: true, paint: (u, v) => { const phi = (u - 0.5) * span; brush(L, v, Math.sin(phi) * v, Math.abs(Math.cos(phi * (pleats || 5) * 0.5)) ** 12 * 0.8 + (1 - smooth(0, 0.15, v)) * 0.3, smooth(0.9, 1, v)) } })
}

const TYPES = {
  simple: L => { stalk(L, 0.12); lamina(L, W.simple, { nv: 6 }) },
  toothed: L => { stalk(L, 0.12); lamina(L, W.toothed, { nv: 8 }) },
  lobed: L => { stalk(L, 0.1); lamina(L, W.lobed, { nv: Math.max(6, L.o.lobes * 2 + 1) }) },
  heart: L => { stalk(L, 0.22); radialBlade(L, phi => 0.62 * (0.52 + 0.48 * Math.cos(phi)) ** 0.85 * (1 + 0.25 * Math.exp(-phi * phi * 18)), { cy: 0.3 }) },
  palmate: L => { const n = L.o.lobes + 1 | 1, span = TAU * 0.78; stalk(L, 0.25); radialBlade(L, phi => { const q = (phi / span + 0.5) * n, f = q - Math.floor(q); return 0.62 * (0.42 + 0.58 * Math.sin(Math.PI * f) ** 0.6) * (1 - 0.25 * Math.abs(phi) / Math.PI) }, { span, cy: 0.28, nu: n * 2, nv: 3 }) },
  peltate: L => { stalk(L, 0.55, 0.026); radialBlade(L, phi => 0.5 * (1 + 0.04 * Math.sin(phi * 7)), { span: TAU, cy: 0.55, flat: true, nu: 12, rise: 0.02 }) },
  fan: L => { const ginkgo = L.size < L.ctx.height * 0.12; stalk(L, ginkgo ? 0.3 : 0.12, ginkgo ? 0.018 : 0.03); radialBlade(L, phi => (ginkgo ? 0.62 : 0.75) * (1 - (ginkgo ? 0.2 * Math.exp(-phi * phi * 40) : 0.12 * (0.5 + 0.5 * Math.cos(phi * 24)))), { span: ginkgo ? 2.1 : 3.4, cy: ginkgo ? 0.3 : 0.12, pleats: ginkgo ? 0 : 20, nu: ginkgo ? 8 : 18, nv: 4 }) },
  blade: L => lamina(L, W.blade, { y0: 0, nu: 2, nv: 5, fold: 0.5, veins: 2 }),
  scale: L => lamina(L, W.scale, { y0: 0.02, nu: 2, nv: 7, fold: 0.05, veins: 7 }),
  frond: L => lamina(L, W.frond, { y0: 0.02, nu: 2, nv: 9, fold: 0.1, veins: 9 }),
  compound: L => { // a rachis with paired leaflets and one at the end
    const n = 2 + (L.o.lobes > 4 ? 1 : 0); stalk(L, 1, 0.014)
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const y = 0.25 + i * 0.6 / n, ang = s * (0.95 - i * 0.08); lamina(L, W.leaflet, { y0: 0, len: 0.42, ox: 0, oy: y, dir: [Math.sin(ang), Math.cos(ang)], nv: 4, fold: 0.1, minor: true }) }
    lamina(L, W.leaflet, { y0: 0, len: 0.45, oy: 0.9, nv: 4 })
  },
  pinnate: L => { // many small leaflets, as on an acacia or a mimosa
    const n = 7; stalk(L, 1, 0.01)
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const y = 0.12 + i * 0.85 / n, ang = s * 1.15; lamina(L, W.leaflet, { y0: 0, len: 0.2 * (1 - i * 0.04), oy: y, dir: [Math.sin(ang), Math.cos(ang)], nu: 1, nv: 2, fold: 0, minor: true }) }
  },
  needle: L => { // a bundle of needles fanning out from the twig
    const n = L.ctx.k(7, 4) | 1 // odd, so one needle runs straight on and can carry a tip
    for (let i = 0; i < n; i++) { const ang = (i / (n - 1) - 0.5) * 1.3, tw = (i % 2 ? 1 : -1) * 0.25; lamina(L, (v) => 0.022 * (1 - v ** 2), { y0: 0, len: 0.9 + 0.1 * Math.sin(i * 2.3), dir: [Math.sin(ang), Math.cos(ang)], nu: 1, nv: 2, fold: tw, minor: i !== n >> 1 }) }
  },
}
// Lit beads along the edge.
function beads(L) {
  const { ctx, m, o, a, size, f } = L, n = 2 + Math.round(a * 3), w = W[o.type]
  for (let i = 0; i < n; i++) {
    // Along the margin of a blade drawn about its midrib; on round, compound and needle leaves along the midrib or stalk, where there is leaf.
    const edge = !!W[o.type], v = 0.25 + 0.65 * (i + 0.5) / n, s = i % 2 ? 1 : -1, x = edge ? s * Math.min(0.45, w(v, o, s) * (o.width ?? 1)) : 0, y = (0.1 + v) * Math.min(1, (TIP[o.type] ?? 1) * 0.92), p = [f.o[0] + (f.x[0] * x + f.y[0] * y) * size, f.o[1] + (f.x[1] * x + f.y[1] * y) * size, f.o[2] + (f.x[2] * x + f.y[2] * y) * size]
    m.at(WORLD); m.anchor(o.pivot ?? f.o, o.axis ?? f.y)
    turned(m, p, norm(add(f.z, [f.x[0] * s * 0.5, f.x[1] * s * 0.5, f.x[2] * s * 0.5])), size * 0.035 * (0.8 + a * 0.6), PIP, { sides: 4, paint: t => m.flex(L.k * size, mix(L.a0, L.a1, v), L.ph).skin(0.6, 0.8).ink(ctx.pal.nubAt(0.5 + t * 0.5)).glow(ctx.pal.glow2, 0.85 * ctx.lit) })
  }
}
// How far along +y each leaf type ends, in leaf lengths: where a crystal tip stands.
const TIP = { simple: 1.1, lobed: 1.1, toothed: 1.1, heart: 1.05, palmate: 0.88, peltate: 0.56, fan: 0.8, compound: 1.33, pinnate: 0.98, needle: 0.88, scale: 1, frond: 1, blade: 0.97 }
const PIP = [[0, 0], [0.9, 0.45], [0.9, 1.35], [0, 1.8]]
/** The plant's own space as a frame that holds the pivot (at() treats the bare default as letting go). */
export const WORLD = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
// A clear prism standing on the tip.
function prism(L) {
  const { ctx, m, o, a, size, f } = L, y = (TIP[o.type] ?? 1) * 0.94, tip = [f.o[0] + f.y[0] * size * y, f.o[1] + f.y[1] * size * y, f.o[2] + f.y[2] * size * y]
  m.at(WORLD); m.anchor(o.pivot ?? f.o, o.axis ?? f.y)
  turned(m, tip, f.y, size * 0.05 * (0.6 + a), [[0, 0], [0.7, 0.05], [0.8, 1.6], [0.78, 2.2], [0, 3.2]], { sides: 4, paint: t => m.flex(L.k * size, L.a1, L.ph).skin(0.85, 1, 0.6).ink(ctx.pal.tip).glow(ctx.pal.glow, (0.3 + 0.6 * t) * a * ctx.lit) })
}

/** A frame for a leaf at p pointing along dir, its face turned by the hint `side` (the leaf's width runs along side). */
export const leafFrame = (p, dir, side) => frame(p, dir, side)
