// Snapjaws and dewlashes: toothed jaws that shut on whatever lands, and lashes furred with stalked drops of glue.
import { add, clamp, cross, curve, frame, GOLDEN, mad, mix, mul, norm, perp, rotate, smooth, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { cells } from '../core/noise.js'
import { lin2lab } from '../core/color.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { ORGANS } from './organs.js'
import { COVERS, onStems } from './covers.js'
import { flat, FLOWERS, KINDS, limbOf, orient, out, pad, swayOf, UP, walk } from './mire.js'

// ---------------------------------------------------------------- snapjaws

export const jawOptions = (rng, plan) => ({
  kind: rng.weighted(plan === 'snapWheel' ? { jaw: 1 } : { jaw: 3, claw: 1.3 }), lobes: rng.int(3, 5), long: rng.range(1.05, 1.45), cup: rng.range(0.14, 0.3), curl: rng.range(0.06, 0.16), thick: rng.range(0.07, 0.11),
  teeth: rng.int(11, 18), tooth: rng.range(0.4, 0.75), bendT: rng.range(0.25, 0.7), glands: rng.range(0.4, 1), band: rng.range(0.07, 0.14), seed: rng.range(0, 99), inner: rng.pick(['throat', 'disc', 'throat', 'tip']),
})
const SPIKE = [[0.35, 0], [0.22, 1.4], [0.1, 2.9], [0, 4]], HAIR = [[0.3, 0], [0.14, 2.6], [0.34, 3], [0.26, 3.5], [0, 3.8]]

/** Faces of a trap: leafy outside, a wet coloured throat dotted with glands inside, a nectar band at the rim. */
const faces = (ctx, o) => {
  const { pal } = ctx, leaf = lin2lab(pal.leafAt(0.35)), far = c => { const q = lin2lab(c); return Math.hypot(q[0] - leaf[0], (q[1] - leaf[1]) * 2, (q[2] - leaf[2]) * 2) }
  // The throat takes whichever palette colour stands furthest from the leaf, so it always reads against the outside.
  const inC = ctx.once('throat', () => [pal.throat, pal.tip, pal.glow, pal.glow2, pal.disc, pal.top].sort((a, b) => far(b) - far(a))[0])
  return {
    outer: (x, p, s = 0.5) => { const vein = smooth(0.9, 1, Math.abs(Math.sin(Math.PI * s * 13 + x * 0.8))) * smooth(0.05, 0.3, x); return ctx.mark(pal.leafAt(0.18 + 0.4 * x).map(c => c * (1 - 0.3 * vein)), p, 0.8) },
    inner: (x, p) => { const [g1] = cells(p[0] * 14 + o.seed, p[1] * 14, p[2] * 14), c = inC.map((q, i) => mix(q * (0.55 + 0.45 * x), pal.discAt(0.8)[i], 0.15 * x)), dot = smooth(0.24, 0.12, g1) * o.glands; return c.map((q, i) => mix(q, pal.tip[i], dot * 0.5)) },
    band: x => smooth(1 - o.band * 1.6, 1 - o.band * 0.4, x),
  }
}

/** A trap: two hinged lobes on a midrib, or three to five spoon lobes closing like a fist. Grows along +y, mouth towards +z. tip.open 0 shut .. 1 wide. */
ORGANS.snapjaw = (ctx, m, f, R, tip) => {
  const o = ctx.once('snapjaw', rng => jawOptions(rng, ctx.genome.form)), { rng } = ctx, open = tip?.open ?? rng.range(0, 1)
  // Stiff: it rides the end of its leaf, so it borrows the leaf's swing.
  const lock = tip?.amp ? [tip.amp / R, tip.ph] : [0.1, rng.next()], fx = () => m.flex(lock[0], 1, lock[1]), fine = clamp(R / (ctx.height * 0.08), 0.5, 1)
  m.at(f, R)
  ;(o.kind === 'claw' ? claw : jaw)(ctx, m, o, open, fx, fine)
  m.at()
}

function jaw(ctx, m, o, open, fx, fine) {
  const { pal, lit } = ctx, F = faces(ctx, o), Lt = 2 * o.long, th = mix(0.035, 1, open), fat = open < 0.12 ? 1.45 : 1, curl = o.curl * smooth(0.1, 0.4, open)
  const W = s => Math.sin(Math.PI * clamp(s)) ** 0.55 * (1 + 0.1 * Math.sin(TAU * s - 0.6))
  const P = (side, s, x, face) => {
    const w = W(s), d = [side * Math.sin(th), 0, Math.cos(th)], n = [-side * Math.cos(th), 0, Math.sin(th)], tk = o.thick * (1 - 0.65 * x) * Math.sqrt(w) + 0.004
    const off = -o.cup * fat * w * Math.sin(Math.PI * x) ** 0.9 + curl * w * smooth(0.65, 1, x) ** 2 + face * tk / 2
    return [d[0] * x * w + n[0] * off, s * Lt, -0.07 * Math.sin(Math.PI * s) + d[2] * x * w + n[2] * off]
  }
  // One closed skin: outside of lobe A, its inside, the inside of B, the outside of B.
  const k = ctx.k(Math.round(9 * fine), 4), nu = 4 * k, nv = ctx.k(Math.round(24 * fine), 8), seg = u => { const j = Math.round(u * nu) % nu, g = Math.floor(j / k), e = (1 - Math.cos(Math.PI * (j % k) / k)) / 2; return [g < 2 ? 1 : -1, g === 0 || g === 2 ? e : 1 - e, g === 1 || g === 2 ? 1 : -1] }
  surface(m, nu, nv, (u, v) => { const [side, x, face] = seg(u); return P(side, v, x, face) }, {
    loop: true, paint: (u, v, p) => {
      const [, x, face] = seg(u); fx()
      if (face < 0) m.skin(0.4, 0.35).ink(F.outer(x, p, v), 0.55 + 0.45 * x).glow()
      else { const b = F.band(x); m.skin(0.65, 0.8).ink(F.inner(x, p).map((c, i) => mix(c, pal.rim[i], b * 0.8)), 0.45 + 0.55 * x).glow(pal.glow2, b * 0.45 * lit) }
    },
  })
  for (const side of [1, -1]) {
    // Teeth: one lobe's sit between the other's, so a shut jaw interlocks.
    const n = Math.round(o.teeth * (0.6 + 0.4 * fine) * clamp(0.3 + ctx.detail, 0, 1)), d = [side * Math.sin(th), 0, Math.cos(th)], nn = [-side * Math.cos(th), 0, Math.sin(th)]
    for (let i = 0; i < n; i++) {
      const s = mix(0.07, 0.93, (i + (side > 0 ? 0.25 : 0.75)) / n), L = o.tooth * (0.45 + 0.55 * Math.sin(Math.PI * s)) * W(s) ** 0.3, dir = norm(add(add(d, mul(nn, curl * 2)), [0, (s - 0.5) * 0.7, 0]))
      turned(m, P(side, s, 0.985, 0), dir, L / 4, SPIKE, { sides: 4, bend: v => mul(nn, L * o.bendT * v * v), paint: v => { fx(); m.skin(0.4, 0.6).ink(pal.nubAt(0.35 + 0.65 * v), 0.6 + 0.4 * v).glow(pal.glow2, v ** 6 * 0.4 * lit) } })
    }
    // Trigger hairs, their tips lit as a lure.
    if (fine > 0.6) for (const [s, x] of [[0.36, 0.42], [0.55, 0.5], [0.72, 0.38]]) turned(m, P(side, s, x, 1), norm(add(nn, [0, 0.15, 0])), 0.045, HAIR, { sides: 4, paint: v => { fx(); m.ink(pal.nubAt(0.5 + 0.5 * v), 0.7).glow(pal.glow, v > 0.7 ? 0.9 * lit : 0) } })
  }
  // A swollen keel where the jaw meets its leaf.
  turned(m, [0, -0.14, -0.05], UP, 0.13, [[0.5, 0], [0.78, 0.6], [0.6, 1.4], [0.25, 2.1]], { sides: ctx.sides(8), paint: v => { fx(); m.skin(0.4, 0.4).ink(pal.leafAt(0.25 + 0.2 * v), 0.6 + 0.3 * v).glow() } })
}

function claw(ctx, m, o, open, fx, fine) {
  const { pal, lit } = ctx, F = faces(ctx, o), n = o.lobes, Ls = 1.7 * o.long, steps = ctx.k(Math.round(22 * fine), 8), W0 = 2 / n, a0 = ctx.rng.range(0, TAU)
  // One lobe's spine in its own plane: heading from upright psi turns inwards, so shut lobes meet over the axis.
  const p0 = mix(0.85, 1.3, open), p1 = mix(-1, 0.75, open ** 0.8), sp = []
  { let r = 0.12, h = 0.04; for (let i = 0; i <= steps; i++) { const s = i / steps, psi = mix(p0, p1, s); sp.push([r, h, psi]); r += Math.sin(psi) * Ls / steps; h += Math.cos(psi) * Ls / steps } }
  const miss = (sp[steps][0] - 0.03) * (1 - open)
  const at = s => { const f = clamp(s) * steps, i = Math.min(steps - 1, Math.floor(f)), u = f - i, a = sp[i], b = sp[i + 1]; return [mix(a[0], b[0], u) - s * s * miss, mix(a[1], b[1], u), mix(a[2], b[2], u)] }
  const W = s => W0 * Math.sin(Math.PI * clamp(s) ** 0.75) ** 0.65
  for (let i = 0; i < n; i++) {
    const al = a0 + i / n * TAU, rad = [Math.cos(al), 0, Math.sin(al)], side = [-Math.sin(al), 0, Math.cos(al)]
    const P = (s, x, face) => { const [r, h, psi] = at(s), w = W(s), nIn = add(mul(rad, -Math.cos(psi)), mul(UP, Math.sin(psi))), tk = o.thick * (1 - 0.5 * Math.abs(x)) * Math.sqrt(w / W0) + 0.004; return add(add(add(mul(rad, r), mul(UP, h)), mul(side, x * w)), mul(nIn, o.cup * 1.4 * w * x * x + face * tk / 2)) }
    const k = ctx.k(Math.round(8 * fine), 4), seg = u => { const j = Math.round(u * 2 * k) % (2 * k), q = (j % k) / k; return j < k ? [-Math.cos(Math.PI * q), -1] : [Math.cos(Math.PI * q), 1] }
    surface(m, 2 * k, steps, (u, v) => { const [x, face] = seg(u); return P(v, x, face) }, {
      loop: true, paint: (u, v, p) => {
        const [x, face] = seg(u), e = 1 - Math.abs(x) * 0.5; fx()
        if (face < 0) m.skin(0.4, 0.35).ink(F.outer(0.3 + 0.7 * v, p, Math.abs(x) * 0.6), 0.5 + 0.5 * v).glow()
        else { const b = F.band(Math.max(Math.abs(x), v ** 3)); m.skin(0.65, 0.75).ink(F.inner(v * e, p).map((c, j) => mix(c, pal.rim[j], b * 0.8)), 0.4 + 0.6 * v).glow(pal.glow2, b * 0.45 * lit) }
      },
    })
    // Teeth down both margins and round the tip, bent inwards so neighbours cross when the fist shuts.
    const tn = Math.round(o.teeth * 0.55 * (0.6 + 0.4 * fine) * clamp(0.3 + ctx.detail, 0, 1))
    for (const sx of [-1, 1]) for (let j = 0; j < tn; j++) {
      const s = mix(0.22, 0.97, (j + (sx > 0 ? 0.3 : 0.8)) / tn), [, , psi] = at(s), T = add(mul(rad, Math.sin(psi)), mul(UP, Math.cos(psi))), nIn = add(mul(rad, -Math.cos(psi)), mul(UP, Math.sin(psi))), L = o.tooth * 0.75 * (0.5 + 0.5 * Math.sin(Math.PI * s))
      turned(m, P(s, sx * 0.985, 0), norm(add(add(mul(side, sx), mul(T, 0.45 + s * 0.6)), mul(nIn, 0.2))), L / 4, SPIKE, { sides: 4, bend: v => mul(nIn, L * o.bendT * v * v), paint: v => { fx(); m.skin(0.4, 0.6).ink(pal.nubAt(0.35 + 0.65 * v), 0.6 + 0.4 * v).glow(pal.glow2, v ** 6 * 0.4 * lit) } })
    }
    if (fine > 0.6) { const b = P(0.45, 0, 1), [, , psi] = at(0.45), nIn = add(mul(rad, -Math.cos(psi)), mul(UP, Math.sin(psi))); turned(m, b, nIn, 0.05, HAIR, { sides: 4, paint: v => { fx(); m.ink(pal.nubAt(0.5 + 0.5 * v), 0.7).glow(pal.glow, v > 0.7 ? 0.9 * lit : 0) } }) }
  }
  turned(m, [0, -0.16, 0], UP, 0.2, [[0.4, 0], [0.8, 0.5], [0.95, 1], [0.6, 1.5], [0.2, 1.7]], { sides: ctx.sides(10), paint: v => { fx(); m.skin(0.4, 0.4).ink(pal.leafAt(0.2 + 0.25 * v), 0.6 + 0.35 * v).glow() } })
}

/** An umbel of small starry flowers on a scape held high above the traps, out of their reach. */
FLOWERS.umbel = (ctx, m, l) => {
  const { pal, rng, lit } = ctx, e = l.nodes.at(-1), R = ctx.height * rng.range(0.02, 0.03), n = rng.int(3, 7), ph = e.phase
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + rng.range(-0.3, 0.3), d = norm(add(out(a, rng.range(0.35, 1)), mul(l.dir, 0.4))), Lp = R * rng.range(1.4, 2.6), q = mad(e.p, d, Lp), sw = Lp * 0.3
    m.at().bind(e.flex ?? 1, ph); tube(m, [e.p, mad(mad(e.p, d, Lp * 0.5), UP, Lp * 0.1), q], { sides: 4, radius: () => R * 0.07, cap: 'none', paint: t => m.flex(sw, t, ph + i * 0.1).skin(0.3, 0.3).ink(pal.stemAt(0.75)).glow() })
    m.at(frame(q, norm(add(d, UP))), R).skin(0.7, 0.35)
    for (let j = 0; j < 5; j++) { const b = j / 5 * TAU + i, r = [Math.cos(b), 0, Math.sin(b)], s = [-Math.sin(b), 0, Math.cos(b)]; surface(m, 5, ctx.k(6, 3), (u, v) => { const x = (u * 2 - 1) * 0.42 * Math.sin(Math.PI * (0.08 + 0.92 * v) ** 0.7); return add(add(mul(r, 0.12 + 0.9 * v), mul(s, x)), [0, 0.18 * v * v - 0.1 * x * x, 0]) }, { thin: true, paint: (u, v) => m.flex(sw / R, 1, ph + i * 0.1).ink(pal.discAt(0.6 + 0.4 * v).map(c => c * (0.9 + 0.1 * Math.cos((u - 0.5) * 20))), 0.7 + 0.3 * v).glow() }) }
    turned(m, [0, -0.05, 0], UP, 0.12, [[0.6, 0], [1, 0.6], [0.7, 1.2], [0, 1.4]], { sides: 6, paint: () => m.flex(sw / R, 1, ph + i * 0.1).ink(pal.leafAt(0.6), 0.7).glow(pal.glow2, 0.4 * lit) })
  }
  m.at()
}

// Body plans. Each trap tip carries open, its stage: young traps sit shut, old ones gape.
const trapTip = (G, open) => { G.tips.at(-1).open = open; return G.tips.at(-1) }
const hintOf = d => { const h = cross(d, UP); return Math.hypot(...h) < 1e-3 ? [1, 0, 0] : norm(h) }
const petiole = (G, from, d, L, { open, size, droop = 0.12, rise = 0, depth = 1 }) => {
  const pts = walk(from.p ?? from, d, L, 8, (dd, t) => add(dd, [0, -droop * t + rise * (1 - t), 0])), dir = norm([pts[8][0] - pts[7][0], pts[8][1] - pts[7][1], pts[8][2] - pts[7][2]])
  limbOf(G, pts, L * 0.03, L * 0.02, { from: from.p ? from : undefined, depth, kind: 'petiole', width: L * 0.11, tip: dir, size: size ?? L * 0.24, hint: hintOf(dir) }); return trapTip(G, open)
}
const stage = (rng, youth) => youth > 0.75 ? rng.range(0, 0.15) : rng.chance(0.28) ? rng.range(0, 0.1) : rng.range(0.4, 1)
const scapes = (G, rng, H, k, flower) => { for (let i = 0; i < k; i++) { const a = rng.range(0, TAU), L = H * rng.range(1.1, 1.5); limbOf(G, walk([0, 0, 0], out(a, rng.range(0.05, 0.2)), L, 12, (d, t) => add(d, [Math.cos(a) * 0.02, 0, Math.sin(a) * 0.02])), H * 0.008, H * 0.005, { kind: 'scape', flower }) } }

/** Leaves flat on the bog in a spiral, every leaf ending in a jaw; the young ones in the middle still shut. */
FORMS.snapRosette = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = Math.max(6, Math.round(g.arms * 1.5)), a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) { const q = (i + 0.5) / n, L = H * mix(0.35, 0.9, q) * rng.range(0.85, 1.1); petiole(G, [0, 0.02 * H, 0], out(a0 + i * GOLDEN, mix(0.45, 1.12, q)), L, { open: stage(rng, 1 - q), droop: 0.1 * q, size: L * mix(0.22, 0.28, q) }) }
  scapes(G, rng, H * 0.9, rng.chance(0.55) ? rng.int(1, 2) : 0, 'umbel')
  return G.done()
}
/** A basal tuft, and long stalks that lift jaws into the air like heads on necks. */
FORMS.snapStalks = (rng, g) => {
  const G = new Grower(rng), H = g.height, a0 = rng.range(0, TAU), n = Math.max(3, Math.round(g.arms * 0.6))
  for (let i = 0, k = rng.int(5, 8); i < k; i++) { const L = H * rng.range(0.16, 0.26); petiole(G, [0, 0.01 * H, 0], out(a0 + i * GOLDEN, rng.range(0.9, 1.3)), L, { open: stage(rng, rng.next()), droop: 0.1 }) }
  for (let i = 0; i < n; i++) {
    const a = a0 + i * GOLDEN + rng.range(-0.3, 0.3), L = H * rng.range(0.6, 1) * (1 - 0.3 * i / n), bend = rng.range(0.1, 0.35) + g.spread * 0.2
    const pts = walk([0, 0, 0], out(a, rng.range(0.08, 0.3) + g.spread * 0.25), L, 14, (d, t) => add(d, add(mul(flat(a), bend * 0.12 * t), [0, -0.09 * t * t * (1 + g.spread), 0]))), d = norm([pts[14][0] - pts[13][0], pts[14][1] - pts[13][1], pts[14][2] - pts[13][2]])
    limbOf(G, pts, H * g.girth * 0.75, H * g.girth * 0.45, { kind: 'stalk', tip: d, size: H * rng.range(0.1, 0.14) * (1 - 0.25 * i / n), hint: hintOf(d) }); trapTip(G, rng.chance(0.2) ? rng.range(0, 0.1) : rng.range(0.5, 1))
  }
  return G.done()
}
/** An upright column with whorls of jaws: wide open and heavy below, small and shut near the top. */
FORMS.snapColumn = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth, a0 = rng.range(0, TAU), side = [-Math.sin(a0), 0, Math.cos(a0)]
  const col = G.limb([0, 0, 0], out(a0, g.lean * 0.25), H * 0.9, { r0: r * 1.3, r1: r * 0.45, steps: 16, wander: g.wander * 0.3, bend: [side, rng.range(-0.3, 0.3)], flare: g.flare, tip: false }); col.kind = 'vine'
  const tiers = rng.int(3, 5)
  for (let j = 0; j < tiers; j++) {
    const t = mix(0.22, 0.86, j / (tiers - 1)), f = G.at(col, t), k = rng.int(3, 5), a = a0 + j * 1.1
    for (let i = 0; i < k; i++) { const L = H * mix(0.3, 0.14, t) * rng.range(0.85, 1.1); petiole(G, f, out(a + i / k * TAU, mix(1.25, 0.75, t)), L, { open: stage(rng, t * 0.9), droop: mix(0.25, 0.05, t), size: L * 0.28 }) }
  }
  const top = col.nodes.at(-1); for (let i = 0; i < 3; i++) petiole(G, top, out(a0 + i / 3 * TAU, 0.35), H * 0.07, { open: rng.range(0, 0.08), droop: 0, size: H * 0.022 })
  return G.done()
}
/** Arching wands that carry wheels of small jaws at every node, like spokes. */
FORMS.snapWheel = (rng, g) => {
  const G = new Grower(rng), H = g.height, a0 = rng.range(0, TAU), stems = rng.int(1, 3)
  for (let k = 0; k < stems; k++) {
    const a = a0 + k / stems * TAU + rng.range(-0.3, 0.3), L = H * rng.range(0.9, 1.2) * (k ? 0.8 : 1), arch = rng.range(0.6, 1.1)
    const pts = walk([0, 0, 0], out(a, rng.range(0.1, 0.3)), L, 20, (d, t) => add(d, add(mul(flat(a), 0.06 * arch), [0, -0.07 * arch * t, 0]))), wand = limbOf(G, pts, H * g.girth, H * g.girth * 0.45, { kind: 'vine' })
    const whorls = rng.int(3, 4)
    for (let j = 0; j < whorls; j++) {
      const t = mix(0.3, 0.97, j / (whorls - 1)), f = { ...wandAt(wand, t), len: L * t, phase: wand.nodes[0].phase }, x = perp(f.dir), z = cross(f.dir, x), m = rng.int(4, 6), Lw = H * mix(0.14, 0.08, t)
      for (let i = 0; i < m; i++) { const b = i / m * TAU + j, d = norm(add(add(mul(x, Math.cos(b)), mul(z, Math.sin(b))), mul(f.dir, 0.45))); petiole(G, f, d, Lw, { open: stage(rng, t * 0.8), droop: 0.04, size: Lw * 0.55, depth: 2 }) }
    }
  }
  return G.done()
}
const wandAt = (l, t) => { const f = clamp(t) * (l.nodes.length - 1), i = Math.min(l.nodes.length - 2, Math.floor(f)), u = f - i, a = l.nodes[i].p, b = l.nodes[i + 1].p; return { p: [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)], dir: norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]) } }

// ---------------------------------------------------------------- dewlashes

/** Glue for one plant: tentacle stalks that blush towards their tips, clear lit drops. */
const glue = ctx => ctx.once('glue', rng => {
  const { pal } = ctx, leaf = lin2lab(pal.leafAt(0.4)), far = c => { const q = lin2lab(c); return Math.hypot(q[0] - leaf[0], (q[1] - leaf[1]) * 2, (q[2] - leaf[2]) * 2) }, acc = [pal.throat, pal.tip, pal.glow2, pal.top].sort((a, b) => far(b) - far(a))[rng.chance(0.75) ? 0 : 1]
  return { stalk: v => pal.leafAt(0.45).map((c, i) => mix(c, acc[i], smooth(0.05, 0.8, v))), drop: pal.glow.map((c, i) => mix(c, pal.thread[i], 0.45)), lit: rng.range(0.25, 0.5), long: rng.range(0.8, 1.3) }
})
/** One tentacle: a tapering stalk with a drop of glue at its tip. fx() sets the sway it shares with whatever it stands on. */
function tentacle(ctx, m, p, d, L, fx) {
  const g = glue(ctx), r = L * 0.035, k = L * 0.12
  turned(m, p, d, r, [[1, 0], [0.7, L / r * 0.5], [0.45, L / r]], { sides: 3, paint: v => { fx(); m.skin(0.4, 0.45).ink(g.stalk(v), 0.6 + 0.4 * v).glow() } })
  turned(m, mad(p, d, L - k * 0.4), d, k, PROFILES.ball, { sides: ctx.sides(6), paint: v => { fx(); m.skin(0.85, 1, 0.35).ink(g.drop, 0.95).glow(ctx.pal.glow, g.lit * ctx.lit) } })
}

/** A lash: a narrow strap whose upper face, the outside of its coil, is furred with tentacles, longest at the margins. limb.side is its hinge axis. */
KINDS.lash = (ctx, m, l) => {
  const { rng, pal } = ctx, pts = curve(l.nodes.map(n => [...n.p, n.flex ?? 0, n.phase, n.t ?? 0]), ctx.k(30, 10)), path = pts.map(p => p.slice(0, 3)), [sw, ph] = swayOf(l), W = l.width, q = t => pts[Math.min(pts.length - 1, Math.round(t * (pts.length - 1)))]
  const fs = orient(path, (t, i, f) => cross(l.side, f.y)), rad = t => W * (0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.05)) ** 0.5) * (1 - 0.45 * t)
  // A lash is a stem, each ring about its own point of the midrib, with its tentacles part of it: as one part it would stretch on every beat.
  const axis = t => { let i = 0; while (i < fs.length - 1 && fs[i + 1].t <= t + 1e-9) i++; return fs[i].o }, WF = { o: [0, 0, 0], x: [1, 0, 0], y: UP, z: [0, 0, 1] }
  tube(m, fs, { sides: ctx.sides(8), flat: 0.24, cap: 'round', keepRoot: true, radius: rad, paint: (t, a, p) => { const c = q(t); m.root(axis(t), UP, false).bind(c[3], c[4]).flex(sw, t, ph).skin(0.45, 0.55).ink(ctx.mark(pal.leafAt(0.15 + 0.6 * t).map(x => x * (0.75 + 0.25 * Math.abs(Math.cos(a)))), p, c[5]), 0.6 + 0.4 * t).glow() } })
  const g = glue(ctx), n = ctx.count(Math.min(240, Math.round(2.8 * fs.length_ / W / g.long)))
  for (let i = 0; i < n; i++) {
    const t = mix(0.07, 0.995, (i + rng.next()) / n), j = Math.min(fs.length - 1, Math.round(t * (fs.length - 1))), f = fs[j], c = q(t), x = rng.range(-1, 1), w = rad(t)
    const base = add(add(f.o, mul(f.x, x * w * 0.85)), mul(f.z, w * 0.2)), d = norm(add(add(f.z, mul(f.x, x * 1.3)), mul(f.y, 0.2))), L = W * 1.5 * g.long * mix(0.4, 1, Math.abs(x) ** 1.5) * (0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 1.2)))
    m.at(WF).root(f.o, UP, false).bind(c[3], c[4]); tentacle(ctx, m, base, d, L, () => m.flex(sw, t, ph))
  }
  m.at()
}
/** A dew paddle: a spoon on a stalk, tilted up, its rim fringed with long splayed tentacles, short ones in the middle. Face +z, reaching along +y. */
ORGANS.dewpad = (ctx, m, f, R, tip) => {
  const o = ctx.once('dewpad', rng => ({ long: rng.range(1.2, 1.9), cup: rng.range(0.15, 0.32), rim: rng.range(0.8, 1.15), lift: rng.range(0.25, 0.6) })), { rng, pal } = ctx, lock = tip?.amp ? [tip.amp / R, tip.ph] : [0.12, rng.next()], fx = () => m.flex(lock[0], 1, lock[1]), Lg = o.long
  // The spoon is cupped, its rim above its middle; it is lowered so the rim at its base meets the stalk, not hovers over it.
  const c = Math.cos(o.lift), s = Math.sin(o.lift), PF = { o: [0, o.cup * s, -o.cup * c], x: [1, 0, 0], y: [0, c, s], z: [0, -s, c] }, dome = (x, y) => o.cup * (x * x + ((y - Lg) / Lg) ** 2), W = (x, y, z) => [x, y * c - (z - o.cup) * s, y * s + (z - o.cup) * c]
  m.at(f, R)
  pad(m, PF, ctx.k(28, 12), ctx.k(8, 4), u => { const t = u * TAU; return [Math.sin(t) * (1 - 0.25 * Math.max(0, -Math.cos(t))), Lg - Math.cos(t) * Lg] }, { centre: [0, Lg], thick: () => 0.08, dome, paint: (u, top, x, y) => { fx(); m.skin(0.5, 0.6).ink(top ? pal.leafAt(0.3 + 0.5 * Math.hypot(x, (y - Lg) / Lg)) : pal.leafAt(0.25), top ? 0.8 : 0.6).glow() } })
  turned(m, [0, -0.1, 0], UP, 0.12, [[0.6, 0], [0.9, 0.8], [0.5, 1.6], [0.2, 2]], { sides: 6, paint: () => { fx(); m.ink(pal.leafAt(0.3), 0.7) } })
  const n = ctx.count(Math.round(64 * Lg)), g = glue(ctx)
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.5) / n), b = i * GOLDEN, x = Math.cos(b) * q * 0.94 * (1 - 0.25 * Math.max(0, -Math.sin(b)) * q), y = Lg + Math.sin(b) * q * 0.94 * Lg, d = norm(W(Math.cos(b) * q * q * 1.8, Math.sin(b) * q * q * 1.8, 1))
    tentacle(ctx, m, W(x, y, dome(x, y) + 0.06), d, mix(0.2, 0.9, q ** 2.5) * o.rim * g.long, fx)
  }
  m.at()
}
/** Dew on any stem: tentacles standing out from the skin. */
COVERS.dew = (ctx, m, sk) => {
  // Tentacles are part of the stem they stand on, rooted on its axis, so they swell out with its skin.
  const WF = { o: [0, 0, 0], x: [1, 0, 0], y: UP, z: [0, 0, 1] }
  onStems(ctx, sk, ctx.count(Math.round(160 * (ctx.g.coverDensity ?? 1))), s => { const L = ctx.height * 0.03 * (ctx.g.coverLength ?? 1) * ctx.rng.range(0.6, 1.2); m.at(WF).root(mad(s.p, s.n, -s.r * 0.92), UP, false).bind(s.flex, s.phase); tentacle(ctx, m, s.p, norm(add(s.n, mul(s.dir, 0.3))), L, () => m.flex(0)) }, { from: 0.15 })
  m.at()
}
/** Sundew flowers: a scape whose tip is still rolled up in buds, opening one star at a time from the bottom. */
FLOWERS.cyme = (ctx, m, l) => {
  const { pal, rng, lit } = ctx, nodes = l.nodes, N = nodes.length, R = ctx.height * rng.range(0.018, 0.026), k = rng.int(4, 7)
  for (let i = 0; i < k; i++) {
    const t = mix(0.62, 0.97, i / (k - 1)), j = Math.round(t * (N - 1)), nd = nodes[j], nx = nodes[Math.min(N - 1, j + 1)], tang = norm([nx.p[0] - nd.p[0] + 1e-6, nx.p[1] - nd.p[1], nx.p[2] - nd.p[2]]), side = norm(cross(tang, l.side ?? [0, 0, 1])), bloom = i / (k - 1) < 0.45
    const d = norm(add(side, [0, 0.6, 0])), q = mad(nd.p, d, R * 0.9)
    // Flower and its little stalk are one piece, pivoting where it leaves the scape.
    m.at({ o: [0, 0, 0], x: [1, 0, 0], y: UP, z: [0, 0, 1] }).root(nd.p, d).bind(nd.flex ?? 1, nd.phase); tube(m, [nd.p, q], { sides: 4, radius: () => R * 0.08, cap: 'none', paint: () => m.flex(0).ink(pal.stemAt(0.7)).glow() })
    m.at(frame(q, d), R).anchor(nd.p, d).skin(0.7, 0.35).flex(0)
    if (bloom) for (let p5 = 0; p5 < 5; p5++) { const b = p5 / 5 * TAU + i, r = [Math.cos(b), 0, Math.sin(b)], s = [-Math.sin(b), 0, Math.cos(b)]; surface(m, 5, ctx.k(6, 3), (u, v) => { const x = (u * 2 - 1) * 0.45 * Math.sin(Math.PI * (0.08 + 0.92 * v) ** 0.7); return add(add(mul(r, 0.1 + 0.95 * v), mul(s, x)), [0, 0.15 * v * v - 0.08 * x * x, 0]) }, { thin: true, paint: (u, v) => m.ink(pal.discAt(0.55 + 0.45 * v).map(c => c * (0.9 + 0.1 * Math.cos((u - 0.5) * 20))), 0.7 + 0.3 * v).glow() }) }
    turned(m, [0, -0.1, 0], UP, bloom ? 0.14 : 0.3, PROFILES.ball, { sides: 7, paint: v => m.ink(bloom ? pal.leafAt(0.6) : pal.backAt(0.3 + 0.5 * v), 0.7).glow(pal.glow2, (bloom ? 0.4 : 0.15) * lit) })
  }
  m.at()
}

/** A lash's path: up from p along T, bending away from its upper face, the tip rolled into a coil. coil: radians spent in the last part. */
function lashPath(rng, p, T, side, L, { bend = 0.6, coil = 1, steps = 26, wobble = 0.1 } = {}) {
  const pts = [p]; let n = cross(side, T), w = rng.range(0, 6)
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, turn = bend / steps + coil * 5 * t ** 4 / steps
    T = norm(rotate(T, side, -turn)); T = norm(rotate(T, n = cross(side, T), Math.sin(t * 5 + w) * wobble / steps * 3)); p = mad(p, T, L / steps * (1 - 0.55 * t ** 3 * Math.min(1, coil / 4))); pts.push(p)
  }
  return pts
}
const lashOf = (G, rng, from, T, side, L, W, o) => limbOf(G, lashPath(rng, from.p ?? from, T, side, L, o), W * 0.5, W * 0.4, { from: from.p ? from : undefined, depth: from.p ? 1 : 0, kind: 'lash', side, width: W })
const sideOf = a => [-Math.sin(a), 0, Math.cos(a)]
const coiledScape = (G, rng, H, n) => { for (let i = 0; i < n; i++) { const a = rng.range(0, TAU), L = H * rng.range(1.05, 1.4), side = sideOf(a), pts = lashPath(rng, [0, 0, 0], out(a, rng.range(0.05, 0.2)), side, L, { bend: 0.15, coil: rng.range(1.6, 2.6), wobble: 0.05 }); limbOf(G, pts, H * 0.007, H * 0.004, { kind: 'scape', flower: 'cyme', side }) } }

/** Paddles on stalks in a flat spiral, the youngest still lifted and small in the middle. */
FORMS.dewRosette = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = Math.max(7, Math.round(g.arms * 1.8)), a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) {
    const q = (i + 0.5) / n, a = a0 + i * GOLDEN, L = H * mix(0.3, 0.75, q) * rng.range(0.85, 1.1), pts = walk([0, 0.01 * H, 0], out(a, mix(0.45, 1.15, q)), L, 10, (d, t) => add(d, [0, -0.1 * t * q + 0.04 * (1 - q), 0])), d = norm([pts[10][0] - pts[9][0], pts[10][1] - pts[9][1], pts[10][2] - pts[9][2]])
    limbOf(G, pts, H * 0.01, H * 0.007, { kind: 'stalk', tip: d, size: L * mix(0.08, 0.12, q), hint: hintOf(d) })
  }
  coiledScape(G, rng, H * 0.8, rng.chance(0.6) ? rng.int(1, 2) : 0)
  return G.done()
}
/** Long lashes thrown up from the foot and arching out, young ones still rolled into fiddleheads. */
FORMS.dewFountain = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = Math.max(6, Math.round(g.arms * 1.5)), a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) { const q = (i + 0.5) / n, a = a0 + i * GOLDEN, L = H * mix(0.55, 1.05, 1 - q) * rng.range(0.85, 1.1); lashOf(G, rng, [0, 0, 0], out(a, mix(0.08, 0.5, 1 - q) * (0.5 + g.spread)), sideOf(a), L, L * rng.range(0.022, 0.035), { bend: mix(0.5, 1.4, (1 - q) * g.spread + 0.2), coil: q > 0.7 ? rng.range(9, 14) : rng.range(1, 4) }) }
  coiledScape(G, rng, H, rng.chance(0.5) ? rng.int(1, 2) : 0)
  return G.done()
}
/** Straps that fork and fork again in their own plane, like antlers wet with glue. */
FORMS.dewForks = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = Math.max(3, Math.round(g.arms * 0.5)), a0 = rng.range(0, TAU), levels = n > 4 ? 2 : 3
  const grow = (from, T, side, L, W, lv) => {
    const last = lv >= levels, l = lashOf(G, rng, from, T, side, L, W, { bend: rng.range(-0.15, 0.25), coil: last ? rng.range(1.2, 3) : 0, steps: last ? 20 : 12, wobble: 0.05 })
    if (last) return
    const e = l.nodes.at(-1), T2 = l.dir, nn = norm(cross(side, T2)), sp = rng.range(0.35, 0.6)
    for (const s of [-1, 1]) { const Tn = norm(rotate(T2, nn, s * sp)); grow(e, Tn, norm(cross(Tn, nn)), L * rng.range(0.72, 0.88), W * 0.8, lv + 1) }
  }
  for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.3, 0.3), T = out(a, rng.range(0.1, 0.35) + g.spread * 0.25), side = sideOf(a); grow([0, 0, 0], T, side, H * rng.range(0.3, 0.4) * (levels > 2 ? 0.85 : 1), H * 0.022, 0) }
  coiledScape(G, rng, H * 0.9, rng.chance(0.4) ? 1 : 0)
  return G.done()
}
/** A slim trunk with lashes spiralling out all the way up, curling at their ends: a tree of dew. */
FORMS.dewTree = (rng, g) => {
  const G = new Grower(rng), H = g.height, a0 = rng.range(0, TAU), r = H * g.girth, side0 = sideOf(a0)
  const stem = G.limb([0, 0, 0], out(a0, g.lean * 0.25), H * 0.75, { r0: r, r1: r * 0.55, steps: 16, wander: g.wander * 0.4, bend: [side0, rng.range(-0.25, 0.25)], flare: g.flare, tip: false }); stem.kind = 'vine'
  const n = Math.max(8, Math.round(g.arms * 2.4))
  for (let i = 0; i < n; i++) {
    const t = mix(0.3, 1, (i + 0.5) / n), f = G.at(stem, t), a = a0 + i * GOLDEN, L = H * mix(0.42, 0.28, t) * rng.range(0.85, 1.15), side = sideOf(a)
    lashOf(G, rng, f, out(a, mix(1.25, 0.5, t)), side, L, L * rng.range(0.025, 0.035), { bend: mix(1.6, 0.8, t), coil: t > 0.85 ? rng.range(8, 12) : rng.range(1.5, 4.5), steps: 22 })
  }
  return G.done()
}
