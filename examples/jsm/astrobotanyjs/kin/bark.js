// Wood for a kin tree: every limb of the skeleton as a tube, in Earth bark or in what the alien dial turns it into.
// Earth bark follows ProcThreeTree's bark types (furrowed, plate, paper, ringed, fibrous, smooth and their kin) as relief round the
// tube and as colour; its furrows hold a little light even at alien 0. Alien barks: lattice (a net of crossing strands round a lit core),
// ribs (deep twisted flutes, lit in the grooves), glass (a clear skin with lit vessels climbing inside), flesh (swollen, wet, soft),
// veins (Earth bark split by a net of light). Derived in part from ProcThreeTree (MIT, see THIRD_PARTY.md): bark kinds, flare, buttresses.
import { add, mix, mul, smooth, TAU } from '../core/math.js'
import { blend, hex } from '../core/color.js'
import { cells, fbm, noise } from '../core/noise.js'
import { frames, surface, tube } from '../core/shapes.js'

export const BARKS = ['bark', 'lattice', 'ribs', 'glass', 'flesh', 'veins']
// Earth bark kinds, grouped by how they read.
const KIND = { furrowed: 'furrow', cork: 'furrow', reticulate: 'net', diamond: 'net', lace: 'net', plate: 'plate', block: 'plate', box: 'plate', scaly: 'plate', scroll: 'plate', paper: 'paper', lenticel: 'paper', satin: 'paper', ringed: 'ring', fibrous: 'fibre', shaggy: 'fibre', stringybark: 'fibre', smooth: 'smooth', fine: 'smooth', mottled: 'smooth', spotted: 'smooth', rainbow: 'rainbow' }

/** Relief of Earth bark round a limb: radius multiplier at angle a, fraction t, metres s along it. Returns [k, groove 0..1]. */
function relief(kind, a, s, R, seed) {
  const n = Math.max(5, Math.round(TAU * R / (0.09 + R * 0.25)))
  if (kind === 'furrow') { const w = noise(a * 1.3 + seed, s * 2.2, 0) * 1.2, g = Math.abs(Math.sin(a * n / 2 + w)) ** 0.5; return [1 - 0.09 * (1 - g), 1 - g] }
  if (kind === 'net') { const q = s / (R * 0.9), g = Math.abs(Math.sin(a * n / 2 + q)) * Math.abs(Math.sin(a * n / 2 - q)); return [1 - 0.07 * (1 - g ** 0.4), smooth(0.3, 0, g)] }
  if (kind === 'plate') { const col = a * n / TAU + noise(s * 1.5, seed, 0) * 0.6, row = s / (R * 1.1) + Math.floor(col) * 0.37, e = Math.min(Math.abs(col - Math.round(col)), Math.abs(row - Math.round(row)) * 1.3); return [1 - 0.06 * smooth(0.14, 0, e), smooth(0.12, 0, e)] }
  if (kind === 'ring') { const g = Math.abs(Math.sin(s / (R * 0.35) * Math.PI)) ** 8; return [1 + 0.045 * g, g * 0.6] }
  if (kind === 'fibre') { const g = Math.abs(Math.sin(a * n + s / R * 0.9 + noise(s, a, seed) * 2)) ** 3; return [1 + 0.04 * g, 1 - g] }
  return [1 + 0.015 * noise(a * 2 + seed, s * 1.4, 1), 0]
}

/** Draw every limb. o: { sp species, alien 0..1, bark index into BARKS, glow 0..1 }. */
export function barkTree(ctx, m, T, o) {
  const { sp } = o, pal = ctx.pal, A = o.alien, kind = KIND[sp.bark] ?? 'furrow', alienBark = BARKS[o.bark] ?? 'bark', b = alienBark === 'bark' ? 0 : smooth(0.12, 0.6, A), seed = ctx.rng.range(0, 99)
  const earth = hex(sp.colours[2]), young = hex(sp.colours[3]), green = hex(sp.colours[0]), H = ctx.height, many = T.limbs.length > 420
  // Colour travels from the species' own bark to the palette as it turns alien; the foot stays dark either way.
  const tint = 0.22 + 0.7 * A, light = 0.06 + 0.3 * A
  const woodAt = (T0, depth) => { const own = depth >= 2 ? blend(earth, young, 0.5) : earth, c = blend(own, pal.stemAt(T0), tint); return c.map(x => x * (0.55 + 0.45 * smooth(0, 0.25, T0))) }
  for (const l of T.limbs) {
    const big = l.depth === 0 || l.leader, R0 = l.nodes[0].r, tiny = R0 < H * 0.0035, soft = l.kind === 'rachis' || l.kind === 'petiole'
    const sides = big ? 22 : l.kind === 'root' ? 9 : l.depth === 1 ? (R0 > H * 0.01 ? 12 : 8) : tiny || many ? 3 : 5
    const curly = l.depth === 1 ? 1 + 1.2 * smooth(0.3, 1, A) : 1, dense = (big ? 1.4 : l.depth >= 2 ? (tiny || many ? 0.7 : 1) : 1.1) * curly, len0 = l.nodes[0].len
    if (soft) { // palm and fern stalks are leaf, not wood
      m.skin(0.55, 0.5); kinTube(ctx, m, l, { sides: 6, dense: 0.8, cap: 'point', color: (t, T0) => blend(blend(green, pal.leafAt(0.25 + t * 0.3), tint), pal.stemAt(T0), 0.15), glow: t => [pal.glow, (0.08 + 0.3 * A) * (1 - t) * ctx.lit] }); continue
    }
    if (l.kind === 'scaly') { // monkey puzzle arms: clad all round in overlapping scale leaves
      m.skin(0.35, 0.55); const n = 7; kinTube(ctx, m, l, { sides: l.depth === 1 ? 10 : many ? 3 : 5, dense: l.depth === 1 ? 2 : many ? 0.6 : 1.4, cap: 'point', section: (a, t) => 1.25 + 0.3 * Math.abs(Math.sin(a * n / 2 + t * 40)) ** 0.5, color: (t, T0, a) => blend(green, pal.leafAt(0.3 + 0.4 * Math.abs(Math.sin(a * n / 2 + t * 40))), tint), glow: (t, T0, a) => [pal.glow, (0.05 + 0.4 * A) * Math.abs(Math.cos(a * n / 2 + t * 40)) ** 8 * ctx.lit] }); continue
    }
    const flare = l.depth === 0 ? sp.flare * 0.9 : 0, fall = sp.flareFall ?? 20, butt = l.depth === 0 && sp.buttress ? sp.buttress : 0, Rm = R0
    // Earth relief and its alien replacements, as one section function so the dial blends them.
    const section = (a, t) => {
      const s = t * (l.nodes[l.nodes.length - 1].len - len0), [k] = relief(kind, a, s, Rm, seed), fl = flare * Math.exp(-t * fall) * (1 + 0.56 * Math.cos(9 * a + 2 * t)), wob = 1 + 0.04 * Math.sin(5 * a + 3 * t)
      let x = (big || l.depth === 1 ? k : 1) * wob + fl
      if (butt && t < 0.29) x += Math.abs(Math.cos(3.5 * a + 0.55 * Math.sin(10 * t))) ** 12 * butt * 0.5 * (1 - t / 0.29) ** 2.6
      if (alienBark === 'ribs') x *= 1 - b * 0.22 * Math.abs(Math.cos(a * 4 + t * 6)) ** 1.5
      if (alienBark === 'flesh') x *= 1 + b * (0.18 * fbm(Math.cos(a) * 1.4 + seed, t * 6, Math.sin(a) * 1.4, 2) + 0.08 * Math.sin(t * 17 + a))
      if (alienBark === 'lattice') x *= 1 - b * 0.12 * smooth(0.25, 0, Math.abs(Math.sin(a * 3 + t * 9)) * Math.abs(Math.sin(a * 3 - t * 9)))
      return x
    }
    const color = (t, T0, a, p) => {
      const s = t * (l.nodes[l.nodes.length - 1].len - len0), [, g] = relief(kind, a, s, Rm, seed); let c = woodAt(T0, l.depth)
      if (kind === 'paper') { const dash = smooth(0.82, 0.95, Math.sin(s * 23 + Math.floor(a * 3) * 1.7)) * smooth(0.3, 0.8, Math.sin(a * 5 + s * 3)); c = c.map((x, i) => mix(x * 1.25, pal.base[i] * 0.6, dash * 0.8)) }
      else if (kind === 'rainbow') { const v = fbm(Math.cos(a) * 1.3 + seed, s * 0.8, Math.sin(a) * 1.3, 3), hues = [pal.disc, pal.rim, pal.top, pal.tip]; c = blend(c, hues[Math.floor((v + 1) * 2) & 3], 0.55) }
      else if (kind === 'smooth' || kind === 'fibre') c = c.map(x => x * (0.88 + 0.24 * fbm(Math.cos(a) + seed, s * 2, Math.sin(a), 2)))
      c = c.map(x => x * (1 - g * 0.32))
      if (alienBark === 'flesh') c = blend(c, pal.discAt(0.3 + 0.4 * (0.5 + 0.5 * Math.sin(t * 11 + a))), b * 0.75)
      if (alienBark === 'glass') c = blend(c, pal.rim, b * 0.5)
      return c
    }
    const glow = (t, T0, a) => {
      const s = t * (l.nodes[l.nodes.length - 1].len - len0), [, g] = relief(kind, a, s, Rm, seed); let amount = g * light * (big || l.depth === 1 ? 1 : 0.4), col = pal.glow
      if (alienBark === 'ribs') amount = mix(amount, Math.abs(Math.sin(a * 4 + t * 6)) ** 10 * 0.8, b)
      if (alienBark === 'veins') { const [f1, f2] = cells(Math.cos(a) * 2.2 + seed, s / (Rm * 2.4), Math.sin(a) * 2.2); amount = Math.max(amount, smooth(0.12, 0.02, f2 - f1) * b * 0.9) }
      if (alienBark === 'lattice') amount = Math.max(amount, smooth(0.2, 0, Math.abs(Math.sin(a * 3 + t * 9)) * Math.abs(Math.sin(a * 3 - t * 9))) * b * 0.7)
      if (alienBark === 'flesh') { amount = Math.max(amount * (1 - b), b * 0.25 * smooth(0.6, 1, Math.sin(t * 11 + a))); col = pal.glow2 }
      return amount > 0.01 ? [col, amount * ctx.lit] : null
    }
    const skinOf = alienBark === 'flesh' ? [mix(0.25, 0.55, b), mix(0.4, 0.75, b)] : alienBark === 'glass' ? [mix(0.25, 0.8, b), mix(0.4, 0.9, b)] : kind === 'paper' || kind === 'smooth' ? [0.25, 0.5] : [0.15, 0.3]
    m.skin(skinOf[0], skinOf[1], alienBark === 'glass' ? b * 0.3 : 0)
    if (alienBark === 'glass' && b > 0.5 && (big || l.depth === 1) && l.kind !== 'root') { glassLimb(ctx, m, l, b, woodAt); continue }
    if (alienBark === 'lattice' && b > 0.5 && big) { latticeLimb(ctx, m, l, b, woodAt); continue }
    kinTube(ctx, m, l, { sides, dense, section, color, glow, cap: tiny || many ? 'point' : 'round', twist: alienBark === 'ribs' ? b * 2 : 0 })
  }
}

/**
 * Points along a limb, each [x, y, z, r, flex, phase, t], on the Catmull-Rom curve through its nodes: evenly spaced, plus one wherever
 * another limb or a shoot grows out of it, plus a closed point hidden inside the parent at its foot.
 */
function samples(ctx, l, dense, thin = false) {
  const N = l.nodes.length, n = Math.max(thin && !l.kids ? 2 : 4, Math.round((N - 1) * dense * ctx.fine)), kids = (l.kids ?? []).filter(t => t > 0.004 && t < 0.996)
  const ts = [...Array.from({ length: n + 1 }, (_, k) => k / n).filter(t => !kids.some(c => Math.abs(c - t) < 0.3 / n)), ...kids].sort((a, b) => a - b)
  const data = l.nodes.map(q => [...q.p, q.r, q.flex, q.phase, q.t]), at = t => { const f = Math.min(t * (N - 1), N - 1 - 1e-6), k = Math.floor(f), u = f - k, a = data[Math.max(0, k - 1)], b = data[k], c = data[k + 1], d = data[Math.min(N - 1, k + 2)]; return b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * u * u * u)) }
  const pts = ts.map(at)
  if (l.from || l.kind === 'root') { const a = pts[0], b = pts[1], d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, k = a[3] * 0.6 / d; pts.unshift([a[0] - (b[0] - a[0]) * k, a[1] - (b[1] - a[1]) * k, a[2] - (b[2] - a[2]) * k, 0, ...a.slice(4)]) }
  return pts
}

/**
 * A tube along a limb, like limbTube, with one more ring wherever another limb grows out of it: each child then starts inside a ring
 * of its parent instead of between two, and the join stays closed at any detail.
 */
export function kinTube(ctx, m, l, { sides = 10, dense = 2, section, color, glow, cap = 'round', twist = 0 } = {}) {
  const pts = samples(ctx, l, dense, sides <= 3), fs = frames(pts.map(q => q.slice(0, 3))), rowOf = new Map(fs.map((f, i) => [f.t, i])), row = t => pts[rowOf.get(t) ?? Math.round(t * (pts.length - 1))], up = l.dir ?? [0, 1, 0]
  m.at()
  tube(m, fs, {
    sides: ctx.sides(sides), cap, keepRoot: true, section, twist, radius: t => row(t)[3],
    paint: (t, a, p) => { const q = row(t), T = q[6]; m.root([q[0], q[1], q[2]], up, false).bind(q[4], q[5]).flex(0); const g = glow?.(t, T, a, p); g ? m.glow(g[0], g[1]) : m.glow(); m.ink(ctx.mark(color ? color(t, T, a, p) : ctx.pal.stemAt(T), p, T), ctx.ground(p)) },
  })
}


/** A clear limb: lit vessels wind up inside a glass skin. */
function glassLimb(ctx, m, l, b, woodAt) {
  const raw = samples(ctx, l, 1.2), fs = frames(raw.map(q => q.slice(0, 3))), row = t => raw[Math.round(t * (raw.length - 1))], up = l.dir ?? [0, 1, 0], n = l.depth ? 2 : 3, tw = 3
  for (let i = 0; i < n; i++) tube(m, fs.map((f, j) => { const a = i / n * TAU + tw * f.t * TAU * 0.5, r = raw[j][3] * 0.45; return add(f.o, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))) }), { keepRoot: true, sides: ctx.sides(5), radius: t => row(t)[3] * 0.16, paint: t => { const q = row(t); m.skin(0.5, 0.7).root(q, up, false).bind(q[4], q[5]).flex(0).ink(ctx.pal.discAt(0.3 + 0.6 * q[6])).glow(i % 2 ? ctx.pal.glow2 : ctx.pal.glow, 0.8 * ctx.lit) } })
  surface(m.at(), ctx.sides(l.depth ? 10 : 18), raw.length - 1, (u, v) => { const j = Math.round(v * (raw.length - 1)), f = fs[j], a = u * TAU, r = raw[j][3] * (1 + 0.04 * Math.sin(a * 5 + v * 9)); return add(f.o, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))) },
    { loop: true, glass: true, paint: (u, v, p) => { const q = row(v); m.skin(0.85, 0.95, 0.15).root(q, up, false).bind(q[4], q[5]).flex(0).glow().ink(woodAt(q[6], l.depth).map((x, i) => mix(x, ctx.pal.rim[i], 0.5)), ctx.ground(p)) } })
}
/** A net of strands crossing round a dim lit core. */
function latticeLimb(ctx, m, l, b, woodAt) {
  const raw = samples(ctx, l, 1.6), fs = frames(raw.map(q => q.slice(0, 3))), row = t => raw[Math.round(t * (raw.length - 1))], up = l.dir ?? [0, 1, 0], n = l.depth === 0 ? 6 : 4, L = fs.length_
  tube(m, fs.map(f => f.o), { keepRoot: true, sides: ctx.sides(8), radius: t => row(t)[3] * 0.5, paint: t => { const q = row(t); m.skin(0.6, 0.6).root(q, up, false).bind(q[4], q[5]).flex(0).ink(ctx.pal.discAt(0.3 + 0.5 * q[6])).glow(ctx.pal.glow, 0.55 * ctx.lit) } })
  for (const dir of [-1, 1]) for (let i = 0; i < n; i++) {
    const path = fs.map((f, j) => { const a = i / n * TAU + dir * f.t * L / (raw[0][3] * 3.2), r = raw[j][3] * 0.92; return add(f.o, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))) })
    tube(m, path, { keepRoot: true, sides: ctx.sides(5), radius: t => row(t)[3] * 0.16, cap: 'point', paint: (t, a, p) => { const q = row(t); m.skin(0.2, 0.45).root(q, up, false).bind(q[4], q[5]).flex(0).ink(woodAt(q[6], l.depth), ctx.ground(p)).glow(ctx.pal.glow, 0.08 * ctx.lit) } })
  }
}
