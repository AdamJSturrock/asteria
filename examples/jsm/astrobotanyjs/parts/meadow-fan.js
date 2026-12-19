// Fanleaves: a few enormous leaves on stout stalks. Palmate, heart, arrow or shield blades, ribbed and quilted,
// some cut through with real holes, some glazed with lit windows between their veins.
import { add, clamp, cross, dot, GOLDEN, lerp, mad, mix, mul, norm, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, turned } from '../core/shapes.js'
import { cells } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS, limbTube } from './stems.js'
import { ORGANS } from './organs.js'
import { around, few, out, shade, sheet, UP } from './meadow.js'

const stalk = (G, rng, g, p, d, L, k = 1, o = {}) => G.limb(p, d, L, { r0: g.height * g.girth * k, r1: g.height * g.girth * k * 0.6, steps: 9, wander: g.wander * 0.3, flare: 0.5, ...o })
Object.assign(FORMS, {
  /** A rosette: leaves arch out of one crown, the inner ones younger, smaller and more upright. */
  fanrosette(rng, g) {
    const G = new Grower(rng), H = g.height, n = Math.max(4, Math.round(g.arms * 1.2))
    for (let i = 0; i < n; i++) { const q = (i + 0.5) / n, a = i * GOLDEN + rng.range(-0.2, 0.2); stalk(G, rng, g, [Math.cos(a) * H * 0.02, 0, Math.sin(a) * H * 0.02], out(a, mix(0.25, 0.95, q) * mix(0.8, 1.2, g.spread)), H * mix(0.45, 0.75, 1 - q * 0.5) * rng.range(0.85, 1.1), mix(0.7, 1, q), { rise: -0.15 - g.droop * 0.3 }) }
    return G.done()
  },
  /** Giants: two to five huge leaves on thick, rising stalks that arch at the top. */
  fangiant(rng, g) {
    const G = new Grower(rng), H = g.height, n = rng.int(2, 5)
    for (let i = 0; i < n; i++) { const a = i / n * TAU + rng.range(-0.4, 0.4); stalk(G, rng, g, [Math.cos(a) * H * 0.04, 0, Math.sin(a) * H * 0.04], out(a, rng.range(0.15, 0.45)), H * rng.range(0.5, 0.75), 1.8, { rise: -0.15, curl: 0.3 }) }
    return G.done()
  },
  /** Parasols: near-upright stalks of many heights, each holding a level shield. */
  fanpeltate(rng, g) {
    const G = new Grower(rng), H = g.height, n = Math.max(3, Math.round(g.arms * 0.9))
    for (let i = 0; i < n; i++) { const q = Math.sqrt((i + 0.5) / n), a = i * GOLDEN; stalk(G, rng, g, [Math.cos(a) * q * H * 0.12, 0, Math.sin(a) * q * H * 0.12], out(a, rng.range(0.03, 0.3)), H * mix(1, 0.35, q) * rng.range(0.85, 1.1), mix(1.1, 0.7, q), { rise: 0.3 }) }
    return G.done()
  },
  /** A clump of tall stalks holding arrows up and out. */
  fanclump(rng, g) {
    const G = new Grower(rng), H = g.height, n = Math.max(4, Math.round(g.arms * 1.1))
    for (let i = 0; i < n; i++) { const q = (i + 0.5) / n, a = i * GOLDEN + rng.range(-0.2, 0.2); stalk(G, rng, g, [Math.cos(a) * H * 0.03, 0, Math.sin(a) * H * 0.03], out(a, mix(0.12, 0.6, q)), H * mix(0.75, 0.5, q) * rng.range(0.85, 1.1), 1, { rise: 0.15 }) }
    return G.done()
  },
})

/** Petioles: stout, grooved along their top, sheathing at the foot, sometimes armed with soft prickles. */
STEMS.petiole = (ctx, m, sk) => {
  const { pal, rng, lit } = ctx, prickles = rng.chance(0.4), stripe = rng.range(0.5, 0.9)
  m.skin(0.4, 0.55)
  for (const l of sk.limbs) {
    limbTube(ctx, m, l, { sides: 10, dense: 2, section: a => 1 - 0.12 * Math.exp(-((a - Math.PI / 2) ** 2) * 6), swell: t => 1 + 0.25 * smooth(0.9, 1, t), color: (t, T, a) => { const c = pal.stemAt(clamp(0.1 + T * 0.75)); return shade(lerp(c, pal.top, 0.3 * Math.abs(Math.sin(a * 3))), mix(1, stripe, Math.exp(-((a - Math.PI / 2) ** 2) * 6))) } })
    if (!prickles) continue
    const n = ctx.count(30); m.skin(0.3, 0.5)
    for (let i = 0; i < n; i++) { const t = rng.range(0.05, 0.85), f = t * (l.nodes.length - 1), j = Math.min(l.nodes.length - 2, Math.floor(f)), a = l.nodes[j], b = l.nodes[j + 1], p = lerp(a.p, b.p, f - j), d = norm(sub(b.p, a.p)), s = around(d, rng.range(0, TAU)), r = mix(a.r, b.r, f - j); m.bind(a.flex, a.phase).flex(0); turned(m, mad(p, s, r * 0.85), norm(add(s, mul(d, 0.5))), r * 0.25, [[0, -1], [1, 0], [0.5, 1.5], [0, 3.5]], { sides: 3, paint: v => m.ink(lerp(pal.stemAt(0.6), pal.rim, v * 0.6), 0.7 + 0.3 * v).glow(pal.glow2, v > 0.8 ? 0.3 * lit : 0) }) }
  }
}

/**
 * One great leaf on frame f (the stalk's tip), radius R. shape: palm | heart | arrow | shield.
 * The blade is held out level from the stalk, face up; everything below is in units of R.
 */
function bigLeaf(ctx, m, f, R, shape) {
  const { rng, pal, lit } = ctx, o = ctx.once('fanleaf', r => ({
    holes: r.weighted({ none: 4, holes: 2, windows: 2, slits: 1 }), pattern: r.weighted({ veins: 3, margin: 2, splash: 2, plain: 1 }), quilt: r.chance(0.6) ? r.range(0.015, 0.05) : 0, cup: r.range(0.05, 0.3),
    droop: r.range(0.2, 0.7), ruffle: r.chance(0.4) ? r.range(0.02, 0.06) : 0, veins: r.int(5, 8), lobes: r.int(5, 9), lobeDepth: r.range(0.08, 0.45), groove: r.range(0.012, 0.03), tilt: r.range(0.15, 0.5), teeth: r.chance(0.5), rings: r.range(3, 5), sp: r.range(0, 99),
  }))
  const polar = shape === 'palm' || shape === 'shield', ph = rng.next(), hor = norm(Math.abs(f.y[1]) > 0.97 ? [f.x[0], 0, f.x[2]] : [f.y[0], 0, f.y[2]])
  // each shape holds its blade at its own pitch, so from the side a face is seen, not an edge: arrows hang, palms and hearts lift
    const [p0, p1] = { shield: [0, 0.2], arrow: [-1.2, -0.7], heart: [0.4, 0.95], palm: [0.3, 0.9] }[shape], pitch = Math.max(mix(p0, p1, o.tilt / 0.5) + rng.range(-0.12, 0.12), Math.asin(clamp(-f.o[1] * 0.8 / R, -1, 1))), Y = norm(add(mul(hor, Math.cos(pitch)), mul(UP, Math.sin(pitch)))), Z = norm(sub(UP, mul(Y, dot(UP, Y)))), X = cross(Y, Z)
  const gy = ctx.height * 0.004, soil = p => { const wy = f.o[1] + R * (X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2]); return wy < gy && Z[1] > 0.15 ? [p[0], p[1], p[2] + (gy - wy) / (R * Z[1])] : p }
  const fine = ctx.detail > 0.3, holes = o.holes === 'holes' && fine ? 'holes' : o.holes === 'holes' ? 'windows' : o.holes
  m.at({ o: f.o, x: X, y: Y, z: Z }, R).skin(0.65, 0.6)
  if (polar) {
    // u: angle round the attachment, v: out to the margin. A palm leaves a notch behind its stalk; a shield is whole.
    const T = shape === 'shield' ? Math.PI : Math.PI * 0.86, k = shape === 'shield' ? o.lobes + 2 : o.lobes, ld = shape === 'shield' ? o.lobeDepth * 0.25 : o.lobeDepth * (o.holes === 'slits' ? 1.8 : 1)
    const lobe = th => { const ph2 = (th + T) / (2 * T) * k, w = Math.abs(Math.sin(Math.PI * ph2)); return { ph2, w, R: (1 - ld * (1 - w ** 0.45)) * (o.teeth ? 1 + 0.025 * Math.abs(Math.sin(ph2 * 9 * Math.PI)) : 1) } }
    const vein = (ph2, r) => Math.abs(Math.sin(Math.PI * ph2)) ** 10
    const hole = (u, v) => { const { ph2 } = lobe((u * 2 - 1) * T), d = Math.abs((ph2 % 1) - 0.5); return d > 0.13 && d < 0.32 && v > 0.32 && v < 0.85 && ((v * o.rings + (Math.floor(ph2) % 2) * 0.5) % 1) > 0.25 && ((v * o.rings + (Math.floor(ph2) % 2) * 0.5) % 1) < 0.75 }
    const pos = (u, v) => { const th = (u * 2 - 1) * T, L = lobe(th), r = v * L.R, z = o.cup * r * r - o.droop * 0.35 * r * r * (0.5 + 0.5 * Math.cos(th)) - o.groove * vein(L.ph2, v) + o.quilt * Math.sin(Math.PI * (L.ph2 % 1)) * Math.abs(Math.sin(Math.PI * v * o.rings * 1.5)) + o.ruffle * Math.sin(th * 13) * v ** 4; return soil([Math.sin(th) * r, Math.cos(th) * r, z]) }
    sheet(m, Math.max(16, Math.round(k * mix(3.5, 10, ctx.detail))), Math.max(6, Math.round(mix(5, 28, ctx.detail))), pos, {
      mask: holes === 'holes' ? hole : null,
      paint: (u, v, p) => { const th = (u * 2 - 1) * T, L = lobe(th), vn = vein(L.ph2, v), win = holes === 'windows' && hole(u, v); paintLeaf(ctx, m, o, v, vn, v, smooth(0.85, 1, v), win, ph) },
    })
  } else {
    // u across -1..1, v along the midrib from the basal lobes (vb) to the tip; the sinus between the lobes is cut away
    const vb = shape === 'arrow' ? -0.55 : -0.28, W0 = shape === 'arrow' ? 0.52 : 0.62, sA = 0.32
    const W = s => shape === 'arrow' ? W0 * (s < sA ? 0.55 + 0.45 * Math.sin(Math.PI / 2 * s / sA) : (1 - (s - sA) / (1 - sA)) ** 0.85) : W0 * Math.sin(Math.PI * Math.min(1, s ** 0.75)) ** 0.75
    const V = v => mix(vb, 1, v), chev = (x, vv) => vv + 0.32 * Math.abs(x) ** 1.2
    const vein = (x, vv) => Math.max(Math.exp(-(x * x) * 250), Math.abs(Math.cos(Math.PI * chev(x, vv) * o.veins)) ** 8 * smooth(0, 0.15, Math.abs(x)) * 0.8)
    const sinus = (x, vv) => vv < 0 && Math.abs(x) < (shape === 'arrow' ? 0.5 : 0.16) * (-vv / -vb) ** (shape === 'arrow' ? 0.65 : 0.8)
    const hole = (x, vv, e) => { const c = (chev(x, vv) * o.veins) % 1, ax = Math.abs(x); return holes === 'slits' ? c > 0.46 && c < 0.54 && ax > 0.6 && vv > 0.05 : c > 0.3 && c < 0.7 && ax > 0.22 && ax < 0.72 && vv > 0.12 && vv < 0.85 }
    const pos = (u, v) => { const vv = V(v), s = v, x = u * 2 - 1, w = W(s), z = o.cup * x * x * w - o.droop * Math.max(0, vv) ** 2 * 0.5 - o.groove * vein(x, vv) + o.quilt * Math.abs(Math.sin(Math.PI * chev(x, vv) * o.veins)) * Math.sin(Math.PI * Math.abs(x)) + o.ruffle * Math.sin(vv * 30 + x) * x ** 4; return soil([x * w, vv, z]) }
    sheet(m, Math.max(10, Math.round(mix(12, 40, ctx.detail))), Math.max(12, Math.round(mix(14, 48, ctx.detail))), pos, {
      mask: (u, v) => { const x = u * 2 - 1, vv = V(v); return sinus(x, vv) || ((holes === 'holes' || holes === 'slits') && hole(x, vv)) },
      paint: (u, v) => { const x = u * 2 - 1, vv = V(v), vn = vein(x, vv), win = holes === 'windows' && hole(x, vv); paintLeaf(ctx, m, o, Math.max(0, vv), vn, Math.abs(x), smooth(0.82, 1, Math.abs(x)), win, ph, Math.hypot(x * 0.6, vv) / 1.1) },
    })
  }
  m.at()
}
function paintLeaf(ctx, m, o, along, vein, centre, edge, win, ph, reach = along) {
  const { pal, lit } = ctx
  let c = pal.leafAt(clamp(0.25 + along * 0.4))
  if (o.pattern === 'veins') c = lerp(c, pal.disc, vein * 0.55)
  else if (o.pattern === 'margin') c = lerp(lerp(c, pal.rim, edge * 0.85), pal.top, vein * 0.25)
  else if (o.pattern === 'splash') c = lerp(lerp(c, pal.disc, smooth(0.55, 0.05, centre) * 0.75), pal.rim, vein * 0.22)
  else c = shade(c, 1 - vein * 0.25)
  if (win) c = lerp(c, pal.rim, 0.6)
  m.skin(win ? 1 : 0.65, win ? 0.95 : 0.55, win ? 0.35 : 0.05).flex(0.35, clamp(reach), ph).ink(c, 0.55 + 0.45 * clamp(reach * 2)).glow(win ? pal.glow2 : pal.glow, win ? 0.7 * lit : vein ** 4 * (o.pattern === 'veins' ? 0.5 : 0.15) * lit)
}
Object.assign(ORGANS, {
  /** A palmate leaf: lobed and toothed, veins running out from the stalk, a notch behind it. */
  palmleaf: (ctx, m, f, R) => bigLeaf(ctx, m, f, R, 'palm'),
  /** A heart: a pointed blade with curving veins and two rounded lobes behind the stalk. */
  heartleaf: (ctx, m, f, R) => bigLeaf(ctx, m, f, R, 'heart'),
  /** An arrow: a long point ahead, two sharp lobes swept back behind a deep sinus. */
  arrowleaf: (ctx, m, f, R) => bigLeaf(ctx, m, f, R, 'arrow'),
  /** A shield: a round blade held level on a stalk at its centre, scalloped at the rim. */
  shieldleaf: (ctx, m, f, R) => bigLeaf(ctx, m, f, R, 'shield'),
})

/** The crown: papery sheaths wrapped round the foot of the stalks, so they do not stand bare in the soil. */
export function fanCrown(ctx, m, sk) {
  const { rng, pal, height: H } = ctx, feet = sk.limbs.filter(l => l.nodes[0].p[1] < H * 0.02), n = Math.min(10, feet.length + 2)
  m.skin(0.6, 0.3)
  for (let i = 0; i < n; i++) {
    const l = feet[i % feet.length], q = l.nodes[0], d = norm(sub(l.nodes[2].p, q.p)), s = around(d, i * GOLDEN), y = norm(add(d, mul(s, 0.15))), x = norm(cross(y, s)), h = H * rng.range(0.04, 0.08), w = q.r * 1.5
    // a sheath is part of the stalk it wraps: it swells with it round the same axis
    m.at().bind(q.flex, q.phase).flex(0)
    sheet(m, ctx.detail > 0.4 ? 6 : 3, ctx.detail > 0.4 ? 4 : 2, (u, v) => { const a = (u * 2 - 1) * 1.9, r = w * (1 - 0.4 * v) * (1 + 0.25 * v * v), p = add(add(q.p, mul(y, v * h)), add(mul(s, Math.cos(a) * r), mul(x, Math.sin(a) * r))); return [p[0], Math.max(p[1], H * 0.003), p[2]] }, {
      paint: (u, v, p) => m.root(mad(q.p, d, dot(sub(p, q.p), d)), d, false).ink(lerp(pal.base, pal.stemAt(0.3), 0.3 + 0.5 * v), 0.45 + 0.4 * v).glow(),
    })
  }
  m.at()
}
