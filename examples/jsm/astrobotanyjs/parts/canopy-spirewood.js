// Spirewoods: a mast wound with logarithmic whorls of blades, or one or two helical frills, or clad in scale-blades;
// cones that open at the top like eyes of light. Registers FORMS.mast, FORMS.puzzle, STEMS.mast, COVERS.whorls, COVERS.frill, COVERS.scaleblades, ORGANS.cone.
import { add, clamp, cross, frame, GOLDEN, lerp, mad, mix, mul, norm, rotate, smooth, sub, TAU } from '../core/math.js'
import { surface, tube, turned } from '../core/shapes.js'
import { fbm } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS } from './stems.js'
import { COVERS, onStems } from './covers.js'
import { ORGANS } from './organs.js'
import { arc, capTips, hold, letGo, limbPoints, lod, out, rail, shade, stalk, strap, UP } from './canopy.js'

/** One tall mast, a little leaning, gently swaying in its line. */
FORMS.mast = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth, a = rng.range(0, TAU)
  G.limb([0, 0, 0], out(a, g.lean * 0.25), H, { r0: r, r1: r * 0.12, steps: 24, wander: g.wander * 0.2, flare: g.flare * 0.8, bend: [[-Math.sin(a), 0, Math.cos(a)], g.lean * rng.range(-0.3, 0.3)] })
  const sk = G.done(); sk.mast = true; return sk
}
/** A mast with a few whorls of long arms that turn up at the ends, like a monkey puzzle. */
FORMS.puzzle = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth, a0 = rng.range(0, TAU), trunk = G.limb([0, 0, 0], out(a0, g.lean * 0.2), H, { r0: r, r1: r * 0.2, steps: 24, wander: g.wander * 0.2, flare: g.flare * 0.8 })
  const rows = Math.max(2, Math.round(g.tiers) + 1)
  for (let j = 0; j < rows; j++) {
    const t = mix(0.42, 0.9, j / (rows - 1)), f = G.at(trunk, t), n = Math.max(3, Math.round(g.arms * 0.6)), az = a0 + j * GOLDEN
    for (let i = 0; i < n; i++) G.limb(f.p, out(az + i / n * TAU, mix(1.2, 1.6, g.spread) + g.droop * 0.3), H * mix(0.2, 0.42, g.spread) * (1.15 - t * 0.7) * rng.range(0.85, 1.1), { r0: f.r * 0.45, r1: f.r * 0.25, steps: 10, wander: g.wander * 0.3, rise: 0.9 - g.droop, depth: 1, from: f })
  }
  capTips(G, rng)
  const sk = G.done(); sk.mast = true; return sk
}

/** A ringed mast scarred with spiral diamonds where old blades fell. */
STEMS.mast = (ctx, m, sk) => {
  const rng = ctx.rng, pal = ctx.pal, rings = rng.range(60, 140), k = rng.int(5, 8), tw = rng.range(2, 5)
  m.skin(0.2, 0.4)
  for (const l of sk.limbs) {
    const pts = limbPoints(ctx, l, 3)
    stalk(m.at(), pts.map(q => q.p), {
      sides: ctx.sides(l.depth ? 9 : 16), radius: t => pts[Math.round(t * (pts.length - 1))].r * (1 + 0.04 * Math.abs(Math.sin(t * rings * (l.depth ? 0.3 : 1)))),
      paint: (t, a, p) => {
        const q = pts[Math.round(t * (pts.length - 1))], u = (a / TAU * k + t * tw * k) % 1, w = (t * rings * 0.25 + a / TAU * 2) % 1, scar = Math.abs(u - 0.5) + Math.abs(w - 0.5) < 0.18 ? 1 : 0
        m.bind(q.flex, q.phase).flex(0).glow(); m.ink(ctx.mark(shade(pal.stemAt(q.t), scar && !l.depth ? 0.65 : 1.05), p, q.t), ctx.ground(p) * (scar ? 0.7 : 1))
      },
    })
  }
}

/** Shared blade drawing: a keeled, tapering blade along a curved midline. dir out from the stem, nrm its upper face. */
function blade(ctx, m, base, dir, nrm, L, W, { droop = 0.8, curl = 0, keel = 0.35, teeth = 0, twist = 0, phase = 0, flex = 0.3, glowMid = 0.3, nv = 12, clear }) {
  const pal = ctx.pal, side = norm(cross(dir, nrm)), path = arc(base, dir, side, L, -droop, ctx.k(nv, 5), -curl), r = rail(path)
  if (clear && !clear(path, W)) return
  strap(m, r, ctx.k(4, 2), ctx.k(nv, 5), {
    width: v => W * Math.sin(Math.PI * Math.min(1, v * 1.25 + 0.04)) ** 0.7 * (1 - v * 0.35) * (1 + teeth * 0.35 * Math.abs(Math.sin(v * 40))),
    shape: (s, v) => [s, keel * Math.abs(s) * (1 - v * 0.5)], twist: v => twist * v,
    side: v => { const f = r.at(v), x = norm(sub(side, mul(f.y, side[0] * f.y[0] + side[1] * f.y[1] + side[2] * f.y[2]))); return [x, cross(x, f.y)] },
    paint: (s, v, p) => { const mid = Math.exp(-s * s * 40); m.flex(L * flex, v, phase).skin(0.7, 0.55).ink(ctx.mark(pal.leafAt(0.25 + v * 0.7).map((x, i) => mix(x, pal.rim[i], mid * 0.5)), p, 0.8), 0.55 + 0.45 * v).glow(pal.glow, mid * glowMid * smooth(0.2, 0.9, v) * ctx.lit) },
  })
}

const whorlOptions = (rng, g) => ({ n: rng.int(14, 28), q: rng.range(0.84, 0.94), per: rng.int(6, 12), droop: rng.range(-0.4, 1.4), curl: rng.range(-0.4, 0.8), width: rng.range(0.05, 0.11), keel: rng.range(0.1, 0.5), teeth: rng.chance(0.3) ? 1 : 0, twist: rng.range(-0.6, 0.6), shape: rng.range(0.7, 1.6), cones: rng.int(3, 10), turn: rng.chance(0.5) ? GOLDEN : rng.range(0.15, 0.6) })

/** Whorls of blades up the mast on a logarithmic spacing: closer and shorter towards the top, each turned so the blades fall into spiral rows. */
COVERS.whorls = (ctx, m, sk) => {
  const rng = ctx.rng, H = ctx.height, o = ctx.once('whorls', r => whorlOptions(r, ctx.g)), mast = sk.limbs[0], pts = limbPoints(ctx, mast, 3), rl = rail(pts.map(q => q.p))
  const t0 = ctx.whorlFrom ?? rng.range(0.18, 0.35), n = Math.max(4, Math.round(o.n * (ctx.g.coverDensity ?? 1) * (ctx.whorlFrom ? 0.6 : 1))), Lmax = H * rng.range(0.22, 0.38) * (ctx.g.coverLength ?? 1) * (ctx.whorlFrom ? 0.75 : 1), heads = []
  // A blade that would run into an arm gives way to it: a whorl closing on the beat would saw along the arm.
  const arms = sk.limbs.filter(l => l.depth).flatMap(l => limbPoints(ctx, l, 2)), clear = arms.length ? (path, W) => !path.some((p, j) => j && arms.some(q => Math.hypot(p[0] - q.p[0], p[1] - q.p[1], p[2] - q.p[2]) < q.r * 1.6 + W + H * 0.035)) : null // the arm, its armour of scale-blades and the blade's own width
  const inW = ctx.g?.facets > 0 ? 0.68 : ctx.g?.square > 0 ? 0.76 : 0.8
  m.at()
  for (let k = 0; k < n; k++) {
    const t = mix(t0, 0.97, (1 - o.q ** k) / (1 - o.q ** n)), f = rl.at(t), q = pts[Math.round(t * (pts.length - 1))], L = Lmax * (1 - (t - t0) / (1 - t0) * 0.85) ** o.shape + H * 0.02, per = Math.max(3, Math.round(o.per * (1.1 - t * 0.3)))
    hold(m, f.o, f.y) // a whorl is one piece pivoting in the mast: its blades close and open together and never slide over each other
    for (let i = 0; i < per; i++) {
      const a = k * o.turn + i / per * TAU, d = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), dir = norm(add(d, mul(f.y, 0.25 - o.droop * 0.15)))
      m.bind(q.flex, q.phase)
      blade(ctx, m, mad(f.o, d, q.r * inW), dir, norm(sub(f.y, mul(dir, dir[1]))), L * rng.range(0.85, 1.1), L * o.width * 2, { droop: o.droop * (0.6 + 0.4 * (1 - t)), curl: o.curl, keel: o.keel, teeth: o.teeth, twist: o.twist, phase: q.phase + a / TAU * 0.2, flex: 0.18, clear })
    }
    letGo(m)
    if (t > 0.5) heads.push({ f, q, t })
  }
  // Upright cones on the mast just above the upper whorls.
  const inC = ctx.g?.facets > 0 ? 0.68 : ctx.g?.square > 0 ? 0.78 : 0.9
  heads.sort(() => rng.next() - 0.5).slice(0, ctx.count(o.cones)).forEach((h, i) => { const a = rng.range(0, TAU), d = add(mul(h.f.x, Math.cos(a)), mul(h.f.z, Math.sin(a))), p = mad(mad(h.f.o, h.f.y, H * 0.01), d, h.q.r * inC); m.bind(h.q.flex, h.q.phase).flex(0); ORGANS.cone(ctx.fork('wcone' + i), m, frame(p, norm(add(h.f.y, mul(d, 0.5)))), H * 0.018 * rng.range(0.8, 1.2)) })
}

const frillOptions = (rng, g) => ({ strands: rng.chance(0.35) ? 2 : 1, turns: rng.range(4, 11), q: rng.range(0.6, 0.85), droop: rng.range(-0.2, 0.9), ruffle: rng.range(0.04, 0.16), waves: rng.range(9, 26), veins: rng.int(4, 9), width: rng.range(0.2, 0.36), cones: rng.int(3, 9), beads: rng.chance(0.6) ? rng.int(30, 70) : 0 })

/** One or two helical frills winding up the mast, narrowing per turn so that seen from above the edge is a logarithmic spiral. */
COVERS.frill = (ctx, m, sk) => {
  const rng = ctx.rng, pal = ctx.pal, H = ctx.height, o = ctx.once('frill', r => frillOptions(r, ctx.g)), mast = sk.limbs[0], pts = limbPoints(ctx, mast, 3), rl = rail(pts.map(q => q.p))
  const t0 = rng.range(0.15, 0.3), W0 = H * o.width * (ctx.g.coverLength ?? 1), nv = ctx.k(Math.round(o.turns * 46), 60), lit = ctx.lit, heads = []
  // Arms that pierce the frill would saw through it if it swung by itself: there it moves only with the mast.
  const swing = sk.limbs.some(l => l.depth) ? 0 : 0.35 // and a narrow frill flaps less than a wide one
  const inF = ctx.g?.facets > 0 ? 0.68 : ctx.g?.square > 0 ? 0.78 : 0.85
  for (let s = 0; s < o.strands; s++) {
    const a0 = s * Math.PI + rng.range(0, TAU), at = v => { const t = mix(t0, 0.97, v), f = rl.at(t), q = pts[Math.round(t * (pts.length - 1))], a = a0 + v * o.turns * TAU, d = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), w = W0 * o.q ** (v * o.turns) * smooth(0, 0.04, v) * (1 - smooth(0.9, 1, v) * 0.8) + q.r * 0.3; return { f, q, d, w, a, v, s } }
    m.at().skin(0.85, 0.5)
    surface(m, ctx.k(7, 4), nv, (u, v) => {
      const { f, q, d, w, a } = at(v), r = q.r * inF + w * u, wave = o.ruffle * W0 * u ** 2.2 * Math.sin(v * o.waves * o.turns + s * 2) * o.q ** (v * o.turns)
      return add(mad(f.o, d, r), mul(f.y, -o.droop * w * u * 0.55 + wave))
    }, {
      thin: true, paint: (u, v, p) => {
        const { f, q, a, d, w } = at(v), vein = Math.abs(Math.cos(a * o.veins * 0.5 + u * 0.8)) ** 18, edge = smooth(0.8, 1, u), cl = fbm(p[0] * 4 / H * 10, p[1] * 4 / H * 10, p[2] * 4 / H * 10, 2)
        m.root(mad(p, d, -q.r), f.y, false) // a flange riding the mast's surface: a breath moves it out with the surface, it does not grow wider
        m.bind(q.flex, q.phase).flex(swing * w, u, q.phase + v * 0.6).ink(ctx.mark(pal.leafAt(0.3 + u * 0.55 + cl * 0.15).map((x, i) => mix(mix(x, pal.rim[i], edge * 0.7), pal.thread[i], vein * 0.45)), p, 0.8), 0.5 + 0.5 * u).glow(pal.glow, (vein * 0.3 + edge * 0.16) * smooth(0.25, 0.9, u) * lit)
      },
    })
    // A hem of beads along the free edge.
    const nb = ctx.count(Math.round(o.turns * o.beads))
    for (let i = 0; i < nb; i++) { const v = (i + 0.5) / nb, { f, q, d, w } = at(v), wave = o.ruffle * W0 * Math.sin(v * o.waves * o.turns + s * 2) * o.q ** (v * o.turns), p = add(mad(f.o, d, q.r * inF + w), mul(f.y, -o.droop * w * 0.55 + wave)); m.bind(q.flex, q.phase).flex(swing * w, 1, q.phase + v * 0.6); turned(m, p, norm(add(d, mul(f.y, 0.3))), H * 0.0045 * (0.5 + w / W0), [[0.5, 0], [0.9, 0.6], [0.8, 1.4], [0, 1.9]], { sides: 5, paint: k => m.ink(pal.nubAt(0.4 + k * 0.6), 0.6 + 0.4 * k).glow(pal.glow2, k * 0.5 * lit) }) }
    for (let i = 0; i < o.cones; i++) heads.push(at(mix(0.35, 0.95, rng.next())))
  }
  // Cones perch on the frill's upper face (including the ruffle wave so they stay seated in troughs).
  heads.slice(0, ctx.count(o.cones * o.strands)).forEach((h, i) => { const u = rng.range(0.3, 0.6), wave = o.ruffle * W0 * u ** 2.2 * Math.sin(h.v * o.waves * o.turns + h.s * 2) * o.q ** (h.v * o.turns), p = add(mad(h.f.o, h.d, h.q.r * inF + h.w * u), mul(h.f.y, -o.droop * h.w * u * 0.55 + wave + H * 0.002)); m.bind(h.q.flex, h.q.phase).flex(0); ORGANS.cone(ctx.fork('fcone' + i), m, frame(p, norm(add(h.f.y, mul(h.d, 0.25)))), H * 0.016 * rng.range(0.8, 1.2)) })
}

/** Every limb clad in stiff overlapping blades by the golden angle: ropes of green armour. */
COVERS.scaleblades = (ctx, m, sk) => {
  const rng = ctx.rng, pal = ctx.pal, H = ctx.height, k = H * 0.007 * rng.range(0.8, 1.3) * (ctx.g.coverLength ?? 1), up = rng.range(0.25, 0.8), inS = ctx.g?.facets > 0 ? 0.68 : ctx.g?.square > 0 ? 0.78 : 0.85
  m.at().skin(0.45, 0.55)
  for (const l of sk.limbs) {
    const pts = limbPoints(ctx, l, 3), rl = rail(pts.map(q => q.p)), L = rl.length, n = ctx.count(Math.round(L / (k * 0.55) * 2.2 * (ctx.g.coverDensity ?? 1)))
    for (let i = 0; i < n; i++) {
      const t = mix(l.depth ? 0.05 : 0.2, l.depth ? 0.98 : ctx.armourTo ?? 0.98, (i + 0.5) / n), f = rl.at(t), q = pts[Math.round(t * (pts.length - 1))], a = i * GOLDEN, d = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), size = k * (l.depth ? 0.8 : 1.2) * (1.1 - t * 0.4) * Math.max(0.6, q.r / (H * 0.01)) ** 0.25
      m.bind(q.flex, q.phase).flex(0)
      turned(m, mad(f.o, d, q.r * inS), norm(add(d, mul(f.y, up))), size, [[0.35, 0], [0.75, 0.6], [0.85, 1.6], [0.5, 3], [0, 4]], { sides: 5, section: a2 => 0.22 + 0.78 * Math.abs(Math.cos(a2)), paint: v => m.ink(pal.leafAt(0.2 + v * 0.7).map(x => x * (0.75 + 0.35 * v)), 0.45 + 0.55 * v).glow(pal.glow, v ** 6 * 0.25 * ctx.lit) })
    }
  }
}

const coneOptions = rng => ({ scales: rng.int(55, 95), open: rng.range(1, 1.6), long: rng.range(1.6, 2.4), rings: rng.int(3, 7), stalk: rng.range(0.3, 0.9), plate: rng.range(0.2, 0.28), lid: rng.range(0.4, 0.6) })

/** A cone of spiral scales whose top scales part like an eyelid round a lit, striated orb. */
ORGANS.cone = (ctx, m, f, R) => {
  const rng = ctx.rng, pal = ctx.pal, o = ctx.once('cone', coneOptions), lit = ctx.lit, n = Math.max(12, Math.round(ctx.count(o.scales) * Math.sqrt(lod({ ...ctx, organ: 'cone' }, R, 6000)))), h = o.long, ph = rng.next()
  m.at(f, R).root([0, -o.stalk, 0], [0, 1, 0]) // it pivots at the foot of its stalk, inside the stem it grows from
  // A short stalk out of the stem.
  tube(m, [[0, -o.stalk, 0], [0, -o.stalk * 0.5, 0.02], [0, 0.1, 0]], { sides: ctx.sides(6), cap: 'none', radius: t => mix(0.18, 0.28, t), paint: t => m.flex(0).skin(0.3, 0.5).glow().ink(pal.stemAt(0.85), 0.7) })
  const body = y => Math.sin(Math.PI * clamp(y / h * 0.8 + 0.06)) ** 0.75 * 0.85
  // The orb: concentric bands and radial striations, light coming out of it.
  const oy = h * 0.7, or = 0.5
  surface(m, ctx.k(20, 10), ctx.k(10, 5), (u, v) => { const a = u * TAU, b = v * Math.PI; return [Math.cos(a) * Math.sin(b) * or, oy - Math.cos(b) * or, Math.sin(a) * Math.sin(b) * or] }, { loop: true, paint: (u, v) => { const ring = 0.5 + 0.5 * Math.cos((1 - v) * o.rings * 6), stri = Math.abs(Math.cos(u * TAU * 12)) ** 4; m.skin(0.9, 0.9, 0.4).ink(mix3(pal.glow2, pal.tip, ring * 0.6), 0.9).glow(v > 0.5 ? pal.glow2 : pal.glow, (0.35 + 0.65 * smooth(0.45, 1, v)) * (0.65 + 0.35 * stri) * lit) } })
  for (let i = 0; i < n; i++) {
    const y = (i + 0.5) / n * h * 0.78, a = i * GOLDEN, r = body(y), d = [Math.cos(a), 0, Math.sin(a)], openK = o.open * smooth(o.lid, 0.95, y / h)
    // Scales lie up along the cone, overlapping; near the top they lift away, opening the eye.
    const tilt = 0.3 + openK * 1.25, dir = norm(add(mul(d, Math.sin(tilt)), [0, Math.cos(tilt), 0])), size = o.plate * (0.55 + 0.6 * Math.sin(Math.PI * clamp(y / h)))
    turned(m, [d[0] * r * 0.8, y, d[2] * r * 0.8], dir, size * (1 - openK * 0.15), [[0.25, 0], [0.75, 0.5], [1, 1.2], [0.8, 1.9], [0.35, 2.4], [0, 2.55]], { sides: ctx.sides(6), section: t => 0.14 + 0.86 * Math.abs(Math.cos(t)), paint: v => m.skin(0.4, 0.55).ink(mix3(pal.backAt(0.25 + 0.6 * v), pal.glow, openK * v * 0.35), 0.5 + 0.5 * v).glow(pal.glow, openK * v * 0.3 * lit) })
  }
  m.at()
}
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
