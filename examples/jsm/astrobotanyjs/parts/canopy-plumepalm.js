// Plumepalms: a plated, ringed or shaggy trunk under a burst of great arching fronds whose leaflets are tongues, combs or fans,
// with young fronds coiled in the heart. Registers FORMS.palm, FORMS.palmclump, STEMS.plated, ORGANS.plume.
import { add, clamp, cross, dot, frame, GOLDEN, lerp, mad, mix, mul, norm, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { fbm } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS } from './stems.js'
import { ORGANS } from './organs.js'
import { arc, DOWN, hold, letGo, limbPoints, lod, out, rail, shade, stalk, strap, UP } from './canopy.js'

/** One trunk: tall and curving like a beach palm, or short and stout like a cycad. */
FORMS.palm = (rng, g) => {
  const G = new Grower(rng), H = g.height, stout = rng.chance(0.3), r = H * g.girth * (stout ? 2.2 : 1), a = rng.range(0, TAU), side = [-Math.sin(a), 0, Math.cos(a)], lean = stout ? g.lean * 0.3 : g.lean
  G.limb([0, 0, 0], out(a, lean * 0.6), H * (stout ? rng.range(0.22, 0.35) : rng.range(0.55, 0.75)), { r0: r, r1: r * (stout ? 0.85 : 0.7), steps: 20, wander: g.wander * 0.2, flare: g.flare * 0.6, bend: [side, lean * rng.range(-0.2, 0.9)], swell: stout ? rng.range(0, 0.3) : rng.range(-0.1, 0.15) })
  const sk = G.done(); sk.palm = true; sk.stout = stout; return sk
}
/** Two to four trunks of different heights from one foot, leaning apart. */
FORMS.palmclump = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth * 0.8, n = rng.int(2, 4), a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.4, 0.4), side = [-Math.sin(a), 0, Math.cos(a)], h = H * mix(0.75, 0.4, i / n) * rng.range(0.85, 1.1); G.limb([Math.cos(a) * r * 1.2, 0, Math.sin(a) * r * 1.2], out(a, rng.range(0.15, 0.45)), h, { r0: r, r1: r * 0.72, steps: 18, wander: g.wander * 0.2, flare: g.flare * 0.4, bend: [side, rng.range(-0.1, 0.4)] }) }
  const sk = G.done(); sk.palm = true; return sk
}

/** Trunks: diamond plates in a spiral lattice, raised leaf-scar rings, or a shag of old frond stubs. A cone of root nubs at the foot. */
STEMS.plated = (ctx, m, sk) => {
  const rng = ctx.rng, pal = ctx.pal, o = ctx.once('trunk', r => ({ kind: r.weighted({ diamond: 3, rings: 3, shag: 2 }), k: r.int(7, 13), pitch: r.range(5, 9), rings: r.range(40, 90), bulge: r.range(0.05, 0.12) })), thick = sk.limbs[0].nodes[0].r
  for (const l of sk.limbs) {
    const pts = limbPoints(ctx, l, 4), rl = rail(pts.map(q => q.p)), len = rl.length, rr = t => pts[Math.round(t * (pts.length - 1))]
    // Lattice of two helical families: a plate sits on every crossing.
    const plate = (a, t) => { const s = t * len / (thick * 2), u = a / TAU * o.k + s / o.pitch * o.k * 0.5, w = a / TAU * o.k - s / o.pitch * o.k * 0.5, du = u - Math.round(u), dw = w - Math.round(w); return Math.max(0, 1 - (Math.abs(du) + Math.abs(dw)) * 2.1) }
    const ring = t => { const v = t * o.rings * len / (thick * 30) % 1; return smooth(0.0, 0.25, v) * smooth(1, 0.55, v) }
    const sides = o.kind === 'diamond' ? Math.max(24, ctx.sides(o.k * 9)) : ctx.sides(20)
    m.skin(0.2, o.kind === 'rings' ? 0.5 : 0.3)
    stalk(m.at(), pts.map(q => q.p), {
      sides, cap: 'round', radius: t => rr(t).r,
      section: (a, t) => o.kind === 'diamond' ? 1 + o.bulge * plate(a, t) ** 0.6 : o.kind === 'rings' ? 1 + o.bulge * 0.6 * ring(t) : 1 + 0.06 * fbm(Math.cos(a) * 3, t * len / thick * 2, Math.sin(a) * 3, 2),
      paint: (t, a, p) => {
        const q = rr(t), c = pal.stemAt(q.t * 0.9), k = o.kind === 'diamond' ? plate(a, t) : o.kind === 'rings' ? ring(t) : 0.5 + 0.5 * fbm(Math.cos(a) * 9, t * len / thick * 6, Math.sin(a) * 9, 2)
        m.bind(q.flex, q.phase).flex(0).glow(); m.ink(ctx.mark(c.map((x, i) => mix(x * 0.45, mix(x, pal.top[i], 0.45), k)), p, q.t), ctx.ground(p) * (0.55 + 0.45 * k))
      },
    })
    if (o.kind === 'shag') { // stubs of old fronds pointing up and out, thicker towards the top
      const n = ctx.count(Math.round(len / thick * 9))
      for (let i = 0; i < n; i++) {
        const t = mix(0.12, 0.97, (i + 0.5) / n), f = rl.at(t), q = rr(t), a = i * GOLDEN, d = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
        m.bind(q.flex, q.phase).flex(0); turned(m, mad(f.o, d, q.r * 0.8), norm(add(d, mul(f.y, 0.9))), q.r * 0.28 * (0.6 + t), [[0.8, 0], [0.75, 1], [0.6, 2.2], [0, 2.8]], { sides: 4, section: a2 => 0.35 + 0.65 * Math.abs(Math.cos(a2)), paint: v => m.ink(shade(pal.stemAt(q.t), 0.55 + 0.5 * v), 0.5 + 0.5 * v) })
      }
    }
    if (pts[0].p[1] < thick) { // root boss: a cone of short roots diving into the ground
      const n = ctx.count(rng.int(18, 36)), r0 = pts[0].r
      for (let i = 0; i < n; i++) { const a = i * GOLDEN, h = r0 * rng.range(0.1, 1.2), d = [Math.cos(a), 0, Math.sin(a)], p = add(pts[0].p, [d[0] * r0 * 0.85, h, d[2] * r0 * 0.85]); m.bind(0, 0).flex(0); turned(m, p, norm(add(d, [0, -1.1 + h / r0 * 0.3, 0])), r0 * 0.11, [[1, 0], [0.9, 2], [0.6, 3.5], [0, 4.5 + h / r0 * 3]], { sides: 5, paint: v => m.ink(shade(pal.stemAt(0.05), 0.8 + 0.3 * v), ctx.ground(p) * 0.9) }) }
    }
  }
}

const plumeOptions = (rng, g) => {
  const kind = rng.weighted({ tongues: 4, combs: 3, fans: 2 })
  return {
    kind, fronds: rng.int(kind === 'fans' ? 10 : 9, kind === 'fans' ? 18 : 22), droop: rng.range(0.5, 1.7) + (g.droop ?? 0) * 0.5, lift: rng.range(0.2, 0.6), petiole: kind === 'fans' ? rng.range(0.3, 0.45) : rng.range(0.1, 0.28),
    leaflets: rng.int(22, 42), leafLen: rng.range(0.22, 0.38), leafW: rng.range(0.05, 0.09), tipCurl: rng.chance(0.55) ? rng.range(0.6, 1.4) : 0, beads: rng.chance(0.6), vee: rng.range(0, 0.6), forward: rng.range(0.35, 0.9), hang: kind === 'tongues' ? rng.range(0.4, 1.4) : rng.range(0, 0.25),
    segments: rng.int(22, 40), split: rng.range(0.35, 0.65), pleat: rng.range(0.04, 0.09), spread: rng.range(1.9, 3.1),
    croziers: rng.int(3, 7), coil: rng.range(2.2, 3.4), fruit: rng.chance(0.45) ? rng.int(2, 4) : 0, hairs: rng.chance(0.6),
  }
}

/** The crown: great arching fronds by the golden angle, young ones upright and old ones drooping, croziers coiled in the heart. */
ORGANS.plume = (ctx, m, f, R) => {
  const rng = ctx.rng, pal = ctx.pal, o = ctx.once('plume', r => plumeOptions(r, ctx.g)), lit = ctx.lit, axis = steer(f.y, UP, 0.6), F = frame(f.o, axis, rng.dir())
  // What this crown costs at full detail, from its own options, so many crowns on one plant share a budget.
  const per = o.kind === 'fans' ? o.segments * 40 : 2 * o.leaflets * (o.kind === 'combs' ? 18 + (o.beads ? 20 : 0) : ctx.k(6, 3) * 4 + (o.beads ? 40 : 0))
  const q = lod({ ...ctx, organ: 'plume' }, R, o.fronds * (per + 400) + o.croziers * 1500), small = q ** 0.75, n = Math.max(5, Math.round((ctx.count(o.fronds) + (ctx.detail < 0.3 ? 2 : 0)) * q ** 0.25)) // small crowns on other families carry less
  // A knob where the fronds leave the trunk: the trunk's own top, so it swells with it.
  hold(m, F.o, F.y, false)
  turned(m, mad(F.o, F.y, -R * 0.06), F.y, R * 0.07, [[0.8, 0], [1, 0.5], [0.9, 1.1], [0.4, 1.5], [0, 1.6]], { sides: ctx.sides(12), paint: v => m.flex(0).skin(0.3, 0.4).glow().ink(pal.stemAt(0.95 + v * 0.05), 0.7) })
  // The crown is one piece: it closes and opens like an umbrella when the plant beats, and fronds that cross never slide apart.
  hold(m, F.o, F.y)
  for (let i = 0; i < n; i++) {
    const age = (i + 0.5) / n, a = i * GOLDEN + rng.range(-0.15, 0.15), d = add(mul(F.x, Math.cos(a)), mul(F.z, Math.sin(a))), tilt = mix(0.6, 1.5, age ** 0.8) - o.lift * 0.25
    const dir = norm(add(mul(F.y, Math.cos(tilt)), mul(d, Math.sin(tilt)))), ax = norm(cross(F.y, d)), L = R * rng.range(0.8, 1.1) * mix(0.85, 1.05, age)
    const path = arc(mad(F.o, dir, R * 0.03), dir, ax, L, o.droop * mix(0.5, 1.15, age) * (o.kind === 'fans' ? 0.45 : 1), Math.max(6, Math.round(ctx.k(22, 8) * q ** 0.25))), rl = rail(path), ph = rng.next(), amp = L * 0.16
    frond(ctx, m, rl, path, L, o, { ph, amp, up: F.y, age, small })
  }
  // Croziers: young fronds coiled on a shrinking spiral in the heart.
  for (let i = 0; i < Math.max(1, Math.round(ctx.count(o.croziers) * small)); i++) {
    const a = i / o.croziers * TAU + rng.range(-0.3, 0.3), d = add(mul(F.x, Math.cos(a)), mul(F.z, Math.sin(a))), Lc = R * rng.range(0.75, 1.1), N = ctx.k(48, 16), pts = []
    let p = mad(F.o, d, R * 0.02), dir = norm(add(F.y, mul(d, 0.12))), ax = norm(cross(F.y, d)); const straight = rng.range(0.45, 0.6), ds = Lc / N
    for (let j = 0; j <= N; j++) { pts.push(p); const t = j / N; if (t > straight) { const k = (t - straight) / (1 - straight), rho = Lc * 0.1 * Math.exp(-k * o.coil * 0.9); dir = rotate(dir, ax, ds / rho) } p = mad(p, dir, ds) }
    const ph = rng.next()
    tube(m, pts, { sides: ctx.sides(8), radius: t => R * mix(0.04, 0.016, t ** 1.4), cap: 'round', paint: t => m.flex(Lc * 0.1, t, ph).skin(0.55, 0.5).ink(pal.leafAt(0.15 + t * 0.5).map((x, k) => mix(x, pal.rim[k], smooth(0.6, 1, t) * 0.5)), 0.6 + 0.4 * t).glow(pal.glow2, smooth(0.75, 1, t) * 0.8 * lit) })
    for (let j = 4; j < N; j += small < 0.6 ? 3 : 1) { // furred with fine scales on the outside of the coil
      const q = pts[j], dd = norm(sub(pts[j + 1] ?? q, pts[j - 1])), nn = norm(cross(dd, ax)), t = j / N
      for (const s of [-1, 1]) turned(m, q, norm(add(add(nn, mul(ax, s * 0.6)), mul(dd, 0.2))), R * (o.hairs ? 0.012 : 0.008), o.hairs ? [[1, 0], [0.5, 2], [0, 4]] : PROFILES.bead, { sides: 3, paint: v => m.flex(Lc * 0.1, t, ph).ink(pal.threadAt(0.2 + v * 0.5), 0.7) })
    }
  }
  // Hanging bunches of lit fruit under the crown.
  for (let i = 0; i < Math.round(o.fruit * small); i++) {
    const a = rng.range(0, TAU), d = add(mul(F.x, Math.cos(a)), mul(F.z, Math.sin(a))), Lf = R * rng.range(0.25, 0.4), stalk = arc(mad(F.o, d, R * 0.05), norm(add(d, mul(F.y, -0.2))), norm(cross(d, F.y)), Lf, 1.2, 8), ph = rng.next()
    tube(m, stalk, { sides: ctx.sides(5), radius: t => R * mix(0.014, 0.008, t), paint: t => m.flex(Lf * 0.25, t, ph).skin(0.3, 0.5).glow().ink(pal.stemAt(0.9), 0.7) })
    for (let j = 0, k = ctx.count(rng.int(14, 26)); j < k; j++) { const t = rng.range(0.35, 1), q = stalk[Math.round(t * 8)], dd = norm(add(rng.dir(), [0, -0.8, 0])), p2 = mad(q, dd, R * 0.03)
      tube(m, [q, mad(q, dd, R * 0.018), p2], { sides: 3, radius: () => R * 0.004, cap: 'none', paint: () => m.flex(Lf * 0.25, t, ph).skin(0.3, 0.5).glow().ink(pal.stemAt(0.9), 0.7) }) // a pedicel: no fruit floats
      turned(m, p2, dd, R * 0.022 * rng.range(0.8, 1.2), PROFILES.ball, { sides: ctx.sides(7), paint: v => m.flex(Lf * 0.25, t, ph).skin(0.7, 0.8).ink(pal.nubAt(0.4 + v * 0.6), 0.7 + 0.3 * v).glow(pal.glow2, (0.25 + 0.4 * v) * lit) }) }
  }
  letGo(m)
}

/** One frond: a rachis with tongues or combs down both sides, or a pleated fan split at its edge. */
function frond(ctx, m, rl, path, L, o, { ph, amp, up, age, small = 1 }) {
  const rng = ctx.rng, pal = ctx.pal, lit = ctx.lit, N = path.length - 1, w0 = L * 0.018
  tube(m, path, { sides: ctx.sides(7), radius: t => w0 * mix(1.3, 0.25, t), cap: 'point', paint: t => m.flex(amp, t, ph).skin(0.4, 0.5).glow().ink(pal.leafAt(0.05 + t * 0.35), 0.65 + 0.35 * t) })
  if (o.kind === 'fans') {
    const c = rl.at(1), y = c.y, side = norm(cross(y, up)), nrm = norm(cross(side, y)), k = Math.max(6, ctx.count(Math.round(o.segments * small))), rad = L * 0.62
    for (let j = 0; j < k; j++) {
      const s = j / (k - 1) - 0.5, a = s * o.spread, d = norm(add(mul(y, Math.cos(a)), mul(side, Math.sin(a)))), fold = j % 2 ? 1 : -1, path2 = arc(mad(c.o, d, rad * 0.04), norm(add(d, mul(nrm, 0.15))), norm(cross(d, nrm)), rad * (1 - Math.abs(s) * 0.35), -0.15, 8), r2 = rail(path2), sp = o.split
      strap(m, r2, 2, ctx.k(8, 4), {
        width: v => rad * Math.sin(o.spread / k) * 0.55 * (v * 0.9 + 0.1) * (v > 1 - sp ? mix(1, 0.15, (v - 1 + sp) / sp) : 1),
        shape: (q, v) => [q, fold * o.pleat * 8 * Math.abs(q) * (v < 1 - sp ? 1 : 0.4)],
        side: v => { const f2 = r2.at(v), x = norm(cross(f2.y, nrm)); return [x, cross(x, f2.y)] },
        paint: (q, v, p) => { const vein = Math.exp(-q * q * 30); m.flex(amp, 1 - (1 - v) * 0.05, ph).skin(0.75, 0.45).ink(ctx.mark(pal.leafAt(0.4 + v * 0.55).map((x, i) => mix(x * (fold > 0 ? 1.05 : 0.85), pal.rim[i], vein * 0.35)), p, 0.8), 0.55 + 0.45 * v).glow(pal.glow, vein * smooth(0.5, 1, v) * 0.35 * lit) },
      })
    }
    return
  }
  const n = Math.max(4, ctx.count(Math.round(o.leaflets * small))), down = DOWN
  for (let j = 0; j < n; j++) for (const s of [-1, 1]) {
    const t = mix(o.petiole, 0.98, (j + (s > 0 ? 0.25 : 0.75)) / n), f = rl.at(t), side = norm(cross(f.y, up)), nrm = norm(cross(side, f.y)), size = Math.sin(Math.PI * clamp((t - o.petiole) / (1 - o.petiole) * 0.9 + 0.08)) ** 0.6
    const dir = norm(add(add(mul(side, s), mul(f.y, o.forward)), mul(nrm, o.vee))), ll = L * o.leafLen * size * rng.range(0.9, 1.1)
    if (o.kind === 'combs') { // stiff flat teeth
      m.flex(amp, t, ph); turned(m, f.o, dir, ll * 0.1, [[0.5, 0], [0.45, 4], [0.3, 8], [0, 10]], { sides: 3, section: a2 => 0.3 + 0.7 * Math.abs(Math.cos(a2)), paint: v => m.skin(0.6, 0.55).ink(pal.leafAt(0.35 + v * 0.6), 0.5 + 0.5 * v).glow(pal.glow, v ** 8 * 0.4 * lit) })
      if (o.beads && j % 2 === 0) turned(m, mad(f.o, dir, ll * 0.95), dir, ll * 0.05, PROFILES.bead, { sides: 5, paint: v => m.skin(0.7, 0.8).ink(pal.tip, 0.8).glow(pal.glow2, 0.6 * lit) })
      continue
    }
    // Tongues: soft straps with rounded ends that hang under their own weight.
    const hang = o.hang * (0.6 + 0.4 * t), path2 = [], cax = norm(cross(dir, down)); let p = f.o, d = dir
    for (let k = 0; k <= 8; k++) { path2.push(p); p = mad(p, d, ll / 8); d = steer(d, down, hang / 8); if (k > 5 && o.tipCurl) d = norm(rotate(d, Math.hypot(...cax) > 0.1 ? cax : side, o.tipCurl * s * 0.4)) }
    const r2 = rail(path2), w = ll * o.leafW * 1.5
    strap(m, r2, 2, ctx.k(6, 3), {
      width: v => w * Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.12)) ** 0.45 * (1 - 0.7 * smooth(0.9, 1, v)),
      shape: (q, v) => [q, -0.25 * Math.abs(q)],
      side: v => { const f2 = r2.at(v), x = norm(cross(f2.y, nrm)); return [x, cross(x, f2.y)] },
      paint: (q, v, p2) => { const mid = Math.exp(-q * q * 40), vein = Math.exp(-q * q * 160); m.flex(amp, t + (1 - t) * v * 0.25, ph).skin(0.75, 0.5).ink(ctx.mark(pal.leafAt(0.3 + v * 0.65).map((x, i) => mix(x, pal.rim[i], mid * 0.5)), p2, 0.8), 0.55 + 0.45 * v).glow(pal.glow, vein * smooth(0.3, 1, v) * 0.2 * lit) },
    })
    if (o.beads) { const e = path2[8], de = norm(sub(path2[8], path2[7])); m.flex(amp, t + (1 - t) * 0.25, ph); turned(m, e, de, w * 0.45, PROFILES.bead, { sides: 5, paint: v => m.skin(0.7, 0.8).ink(pal.tip, 0.8).glow(pal.glow2, 0.7 * lit) }) }
  }
}
