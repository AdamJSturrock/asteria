// Grow one of ProcThreeTree's hand-tuned species as an AstrobotanyJS skeleton. Derived from ProcThreeTree (MIT, see THIRD_PARTY.md):
// the limb path, the radius taper and the crown loop (trunk, main limbs, forks, shoots) follow its src/grow.js, with its per-species
// special cases read from data (src/kin/species.js). What it drew as one mesh comes out here as plain lists:
//   limbs    our skeleton ({ nodes: [{ p, r, len, phase, t, flex }], depth }), ready for limbTube; limb.kind marks roots, rachises, scaly arms
//   sprays   shoots: a twig from o along step, where a cluster of leaves (or what replaces them) grows
//   blades   single leaves with their own direction: palm pinnae, rosette swords, fan leaves, paddles, scale leaves along a limb
//   hangs    places under the limbs where things may hang, and aerial roots
// alien 0..1 bends the Earth plan: limbs coil, tips curl, limbs snap to a few-fold symmetry, the trunk swells in beads.
import { add, clamp, cross, dot, len, mad, mix, mul, norm, rotate, smooth, sub } from '../core/math.js'

const { sin, cos, PI, pow, max, min, exp, floor, sqrt, hypot } = Math, UP = [0, 1, 0], radial = a => [cos(a), 0, sin(a)]
const GOLD = 2.39996

/** Trunk radius along t, for trunks that are not plain tapers. */
const BOLES = {
  palm: t => 0.93 - 0.29 * t + 0.13 * cos(t * 8) + 0.038 * sin(t * 80),
  coconut: t => 0.87 - 0.22 * t + 0.36 * (1 - t) ** 8 + 0.178 * t ** 9,
  date: t => 1.07 - 0.23 * t + 0.35 * t ** 10 + 0.172 * (1 - t) ** 9,
  ddate: t => 0.924 - 0.13 * t + 0.147 * t ** 8 + 0.18 * (1 - t) ** 8,
  fern: t => 0.91 + 0.36 * (1 - t) ** 5 + 0.57 * t ** 8,
  sfern: t => 0.91 + 0.36 * (1 - t) ** 5 + 0.34 * t ** 8,
  fan: t => 1.04 - 0.28 * t + 0.149 * t ** 7 + 0.18 * (1 - t) ** 8,
  windmill: t => 0.76 + 0.29 * t + 0.04 * cos(76 * t),
  traveller: t => 0.98 - 0.16 * t + 0.35 * t ** 5,
  wine: t => 1.17 - 0.21 * t - 0.37 * t ** 5,
  royal: t => 0.83 + 0.24 * sin(1.23 * PI * t) + 0.21 * (1 - t) ** 8 - 0.168 * smooth(0.74, 0.84, t),
  bristle: t => 1 - 0.79 * t - 0.18 * t ** 5,
  kauri: t => (1.28 - 0.17 * t) * (1 - t ** 9),
  quiver: t => 1.18 - 0.62 * t + 0.23 * (1 - t) ** 5,
  joshua: t => 1.02 - 0.58 * t + 0.18 * (1 - t) ** 5,
  baobab: t => (1.75 - 0.76 * t + 0.13 * sin(PI * t * 1.9)) * (1 - 0.98 * t ** 10),
  grandidier: t => (1.58 - 0.34 * t) * (1 - 0.97 * t ** 18),
  floss: t => (1 + 0.54 * sin(PI * min(1, t * 1.8))) * (1 - pow(t, 1.56)),
  redwood: t => 1 - 0.97 * t ** 1.35,
}
/** How far a main limb reaches by its place u up the crown. */
const PROFILE = {
  lin: (u, t, a, b) => a - b * u, pow: (u, t, k) => pow(1 - u, k), sn: (u, t, c, d, e) => c + d * sin(PI * u) - e * u, tier: (u, t, a, b) => a - b * t,
  ps: (u, t, k, c, d, ripple = 0) => pow(1 - u, k) * (c + d * sin(PI * u)) * (ripple ? 0.88 + ripple * sin(37 * u) : 1),
  sl: (u, t, c, d, e) => (c + d * sin(PI * u)) * (1 - e * u), orange: u => 0.43 + 0.69 * pow(sin(PI * (0.062 + 0.934 * u)), 0.73),
}
/** What a habit means when the species does not say. */
const HABITS = {
  spruce: { prof: ['pow', 0.82], rise: ['flat', 0.025, 0.14, 0.16, 0.022], rad: 0.44, arch: -0.09, shoots: 4, whorls: true, conifer: 'needle', sy: [['len', 0.18, 0.69]] },
}

/** Pick the plan of a species, with the genome's dials laid over it. o: { height, girth, spread, droop, lean, flare, branches, forks, wander, density, alien, coil, yaw }. */
export function plan(sp, o = {}) {
  const p = { ...HABITS[sp.habit], ...sp }, k = o.wander ?? 1
  return {
    ...p, h: o.height ?? sp.h, R: (o.girth ?? sp.r / sp.h) * (o.height ?? sp.h), spread: o.spread ?? sp.spread, droop: o.droop ?? sp.droop, lean: o.lean ?? sp.lean, flare: o.flare ?? sp.flare,
    branches: max(3, Math.round(sp.branches * (o.branches ?? 1))), forks: max(2, Math.round(sp.forks * (o.forks ?? 1))), bend: sp.bend * k, twist: sp.twist * k, irr: sp.irr * k, density: sp.density * (o.density ?? 1),
    alien: o.alien ?? 0, coil: o.coil ?? 0, yaw: o.yaw ?? 0,
  }
}

/** Grow a plan into a skeleton and lists of places for leaves. rng: an Rng. budget: { sprays, blades } most kept at this detail. */
export function growTree(rng, p, budget = { sprays: 420, blades: 2600 }) {
  const h = p.h, R = p.R, scale = h / 10, rnd = () => rng.next(), r = () => rnd() * 2 - 1, j = r, A = p.alien
  const limbs = [], sprays = [], blades = [], hangs = [], roots = [], rosettes = [], W = radial(p.yaw)
  const conifer = p.conifer, spruce = p.habit === 'spruce', palmy = ['palm', 'fan', 'pinnate', 'traveller'].includes(p.habit)
  const narrow = p.spread < 0.2, cyp = p.fy?.some(f => f[0] === 'cyp'), shoots = p.shoots ?? 6
  // Alien: coils and curls grow on with the square of the dial, so low values stay Earthly; symmetry and beads come late.
  const coil = A * A * (0.35 + 0.65 * p.coil), curl = smooth(0.35, 1, A), sym = smooth(0.5, 1, A) * 0.8, beads = smooth(0.3, 1, A), fold = rnd() < 0.5 ? 3 : 5
  const snap = a => { const s = PI * 2 / fold, q = Math.round(a / s) * s; return mix(a, q, sym) }

  /** A limb from origin along delta, its centre line drawn as the source does, then our alien bends. */
  function limb(origin, delta, radius, segments, level, arch = 0, endRatio = 0, { from, kind, bole, taper } = {}) {
    const L = len(delta), phase = r() * PI, rough = p.twist * (level === 0 ? 0.017 : 0.075), lateral = norm(cross(delta, UP)), pts = [origin]
    const sway = p.scaffold && level < 3 ? L * p.scaffold[3] * (level ? p.twist : p.bend) : 0
    for (let i = 1; i <= segments; i++) {
      const t = i / segments; let q = mad(origin, delta, t)
      q[1] += L * arch * sin(t * PI)
      q = mad(q, lateral, L * rough * (sin(5 * t + phase) - sin(phase)) * 0.65)
      if (!level) q = mad(q, radial(phase + 6 * t), L * p.bend * 0.098 * t)
      q = add(q, mul([r(), r() * 0.6, r()], (level ? 1 : p.bend) * L * rough * 0.32))
      if (!level) q = mad(q, W, L * (sin(8 * t + phase) - sin(phase)) * 0.022 * p.bend)
      if (sway) { const s = sway * sin(PI * t); if (!level) q = mad(q, radial(phase + 3.4 * t), s * 0.057); else { q = mad(q, lateral, s * (0.067 * sin(8 * t + phase) + 0.055)); q[1] += s * 0.059 * cos(phase + 9 * t) } }
      pts.push(q)
    }
    // Smooth the control polygon without moving either end.
    if (level < 3) { const o = pts.map(q => q.slice()); for (let i = 1; i < segments; i++) pts[i] = add(add(mul(o[i], 0.48), mul(o[i - 1], 0.26)), mul(o[i + 1], 0.26)) }
    if (coil && kind !== 'root') { // a helix laid along the limb, fading in from its foot
      const d = norm(delta), e1 = norm(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : UP)), e2 = cross(d, e1), turns = 1.2 + 2.2 * A, amp = L * coil * (level ? 0.07 : 0.022)
      for (let i = 1; i <= segments; i++) { const t = i / segments, a = turns * PI * 2 * t + phase, s = amp * sin(PI * min(1, t * 1.6)) ** 1.2; pts[i] = add(pts[i], add(mul(e1, cos(a) * s), mul(e2, sin(a) * s))) }
    }
    if (curl && level >= 1 && level <= 2 && kind !== 'root' && kind !== 'rachis' && kind !== 'petiole') { // tips roll up like a fern's crozier
      // Short limbs turn less, or the few segments they have make corners instead of a curve.
      const t0 = 0.45, i0 = Math.round(segments * t0), piv = pts[i0], d = norm(sub(pts[segments], pts[0])), ax = norm(cross(d, p.droop > 0.45 ? [0, -1, 0] : UP)), turn = curl * (1.1 + 1.6 * A) * Math.min(1, (segments / 13) ** 2) * (len(ax) ? 1 : 0)
      for (let i = i0 + 1; i <= segments; i++) { const s = (i - i0) / (segments - i0); pts[i] = add(piv, rotate(sub(pts[i], piv), ax, turn * s * s)) }
    }
    // Whatever the dial bends, wood above the ground stays above it.
    if (kind !== 'root' && kind !== 'prop') for (let i = 1; i <= segments; i++) pts[i][1] = max(pts[i][1], h * 0.015 + (origin[1] > h * 0.05 ? h * 0.02 : 0))
    const base = from?.len ?? 0, ph = from?.phase ?? rnd(), drift = from ? r() * 0.12 : 0, tip = 0.027, nodes = []; let s = 0
    for (let i = 0; i <= segments; i++) {
      const t = i / segments; if (i) s += len(sub(pts[i], pts[i - 1]))
      const collar = level && level < 3 ? 1 + 0.28 * exp(-t * 15) : 1
      let rad = radius * collar * (tip + (1 - tip) * pow(1 - t, level ? 0.86 : taper ?? p.taper ?? 0.76))
      if (bole) rad = radius * BOLES[bole](t)
      if (endRatio) rad = radius * endRatio + rad * (1 - endRatio)
      if (beads && level <= 1 && kind !== 'root') rad *= 1 + beads * 0.38 * pow(0.5 + 0.5 * sin(t * (level ? 9 : 13) * PI + phase), 6) * (1 - t * 0.5)
      nodes.push({ p: pts[i], r: max(rad, h * 4e-4), len: base + s, phase: ph + drift * t, u: t })
    }
    const l = { nodes, depth: level, kind, from }; l.dir = norm(sub(pts[segments], pts[segments - 1])); limbs.push(l)
    if (from?.limb) (from.limb.kids ??= []).push(from.t)
    return l
  }
  /** A point at fraction t of a limb, with its direction. */
  // On the same Catmull-Rom curve the bark draws through the nodes, so what grows from a limb starts on its drawn axis.
  const at = (l, t) => {
    const n = l.nodes, x = clamp(t) * (n.length - 1), i = min(n.length - 2, floor(x)), u = x - i, a = n[i], b = n[i + 1], z = n[max(0, i - 1)].p, w = n[min(n.length - 1, i + 2)].p
    const p = [0, 1, 2].map(j => 0.5 * (2 * a.p[j] + (b.p[j] - z[j]) * u + (2 * z[j] - 5 * a.p[j] + 4 * b.p[j] - w[j]) * u * u + (3 * a.p[j] - z[j] - 3 * b.p[j] + w[j]) * u * u * u))
    return { p, r: mix(a.r, b.r, u), len: mix(a.len, b.len, u), phase: mix(a.phase, b.phase, u), flex: a.flex === undefined ? 0 : mix(a.flex, b.flex, u), dir: norm(sub(b.p, a.p)), limb: l, t: clamp(t) }
  }
  const end = l => at(l, 1)
  const taperAt = (radius, t, level) => radius * (level && level < 3 ? 1 + 0.28 * exp(-t * 15) : 1) * (0.027 + 0.973 * pow(1 - t, level ? 0.86 : 0.76))
  const cap = (parent, f = 0.9) => parent * f / 1.28

  // The trunk.
  let stem = p.stem ?? 0.97; if (Array.isArray(stem)) stem = stem[0] + stem[1] * p.start
  const trunk = limb([0, 0, 0], add(mul(W, h * p.lean), [0, h * stem, 0]), R, 30, 0, 0, 0, { bole: p.bole ?? (palmy ? 'palm' : null) })
  trunk.trunk = true
  // Anchor roots round the foot: half buried, they read as the flare.
  for (let i = 0, n = palmy || p.fern ? 5 : 9; i < n; i++) {
    const d = (i + 0.16 * r()) * PI * 2 / n, o = at(trunk, 0.015 + 0.026 * rnd())
    roots.push(limb(o.p, add(mul(radial(d), R * (1.72 + p.flare + r() * 0.48)), [0, -R * scale * 0.63, 0]), R * (0.24 + p.flare * 0.21), 8, 1, -0.06, 0, { from: o, kind: 'root' }))
  }
  const leaders = [trunk]
  if (p.clump === 'himalayan') for (const a of [0.27, 3.26]) { const o = at(trunk, 0.021), s = add(mul(radial(a + 0.29 * r()), p.spread * h * 0.51), [0, h * (0.62 + 0.19 * r()), 0]); leaders.push(limb(o.p, add(s, mul(W, p.lean * h)), R * 0.79, 21, 1, 0.082, 0, { from: o, taper: 0.76 })) }
  else if (p.clump) for (const a of [0.27, 3.26]) {
    const o = at(trunk, 0.017), y = p.clump === 'acai' ? 0.54 + 0.1 * r() : p.clump === 'mountain' || p.clump === 'andean' ? 0.55 + 0.12 * r() : 0.81 + 0.09 * r()
    leaders.push(limb(o.p, add(add(mul(radial(a + 0.34 * r()), h * p.spread * (0.42 + 0.08 * r())), [0, h * y, 0]), mul(W, h * p.lean)), R * 0.79, 24, 1, -0.038, p.clump === 'acai' ? 0.78 : 0, { from: o, taper: 0.76, bole: p.clump === 'acai' ? 'palm' : null }))
  }
  for (const l of leaders) l.leader = true
  if (p.doum) { // two generations of forks, each carrying its own fan crown
    leaders.length = 0; const angle = r() * PI
    for (const sign of [-1, 1]) {
      const o = at(trunk, 0.95), arm = limb(o.p, add(mul(radial(angle), h * p.spread * 0.42 * sign), [0, h * (0.22 + 0.035 * r()), 0]), R * 0.72, 12, 1, -0.075, 0.78, { from: o })
      for (const side of [-1, 1]) { const e = at(arm, 0.97); leaders.push(limb(e.p, add(mul(radial(angle + side * 1.21), h * p.spread * 0.39 * sign), [0, h * (0.203 + 0.073 * r()), 0]), R * 0.53, 9, 1, -0.06, 0.81, { from: e })) }
    }
  }
  if (p.props === 'mangrove') for (let i = 0; i < 11; i++) { // stilts leave the trunk high and divide on the way down
    const top = at(trunk, 0.17 + 0.35 * rnd()), a = i * GOLD + 0.33 * r(), span = h * p.spread * (0.27 + 0.32 * rnd())
    const main = limb(top.p, add(mul(radial(a), span), [0, -top.p[1] - 0.04 * scale, 0]), R * (0.31 + 0.15 * rnd()), 14, 1, 0.21, 0.42, { from: top, kind: 'root' }); roots.push(main)
    for (const side of [-1, 1]) { const f = at(main, 0.4 + 0.31 * rnd()); roots.push(limb(f.p, add(mul(radial(a + side * (0.56 + 0.52 * rnd())), span * (0.4 + 0.29 * rnd())), [0, -f.p[1] - 0.04 * scale, 0]), R * 0.16, 9, 2, 0.12, 0.4, { from: f, kind: 'root' })) }
  }
  if (p.knees) for (let i = 0; i < 14; i++) { // cypress knees stand up from the roots round the tree
    const a = PI * 2 * i / 14 + r() * 0.21, d = R * (2.6 + 3.4 * rnd()), q = [cos(a) * d, -0.02 * h, sin(a) * d]
    roots.push(limb(q, [r() * 0.01 * h, h * (0.025 + 0.035 * rnd()), r() * 0.01 * h], R * (0.18 + 0.1 * rnd()), 5, 1, 0, 0.12, { kind: 'root', taper: 1.2 }))
  }
  const tiers = p.whorls && !p.tiers ? whorlTiers(p.branches, rng) : null

  // Habits that are not branching trees.
  if (p.habit === 'palm') palms()
  else if (p.habit === 'pinnate') pinnates()
  else if (p.habit === 'fan') fans()
  else if (p.habit === 'traveller') traveller()
  else if (p.habit === 'rosette') yuccas()
  else if (p.habit === 'aloe') aloes()
  else if (p.habit === 'araucaria') araucarias()
  else if (p.habit === 'puzzle') puzzles()
  else if (p.habit === 'coast') coast()
  else crown()

  function crown() {
    const offset = r() * PI
    for (let i = 0; i < p.branches; i++) {
      const u = (i + 0.5 + r() * 0.32) / p.branches
      const a = snap(tiers ? tiers[i].angle + offset + r() * 0.22 : i * GOLD + offset + r() * 0.44)
      const tier = tiers ? tiers[i].t : p.tiers ? (floor(u * p.tiers) + 0.4 + 0.15 * r()) / p.tiers : u
      const level = conifer ? u + (tier - u) * (tiers ? 0.2 : 0.26) : tier
      const t = p.crownHigh ? 0.74 + 0.21 * p.start + u * (0.25 - 0.21 * p.start) : p.start + (0.986 - p.start) * level
      const host = leaders[i % leaders.length], base = at(host, t), y = base.p[1]
      let profile = p.prof ? PROFILE[p.prof[0]](u, tier, ...p.prof.slice(1)) : pow(1 - u, 0.47) * (0.84 + 0.27 * sin(u * PI))
      if (p.bl) profile *= p.bl[0] + (p.bl[1] - p.bl[0]) * u
      const reach = h * p.spread * profile * (0.87 + (0.11 + 0.28 * p.irr) * r())
      let rise = riseOf(p.rise, u, tier, y, a)
      if (p.gnarl) rise += (h - y) * (0.125 * (1 - u) + 0.068 * sin(a * 3))
      if (p.rmul) rise *= p.rmul[0] + p.rmul[1] * r()
      const length = hypot(reach, rise), minFork = h * (p.minFork ? 0.009 + 0.047 * (1 - u) : 0.046)
      let d = add(mul(radial(a), reach * (p.umbrella ? 0.96 : 0.77)), [0, rise * (p.umbrella ? 0.97 : 0.83), 0])
      if (p.push) d = mad(d, W, reach * p.push)
      const radius = R * (p.limbRadius ? p.limbRadius[0] - p.limbRadius[1] * u : 0.48 - 0.405 * u) * (p.rad ?? 1)
      const arch = archOf(u)
      const main = limb(base.p, d, min(radius, cap(base.r, 0.95)), 12, 1, arch, 0, { from: base })
      if (p.snags && (i % 4 === 0 || i % 3 === 0 && u > 0.64)) { const q = at(main, 0.68); limb(q.p, add(mul(radial(a - 0.6), h * 0.089), [0, h * (0.12 + 0.08 * r()), 0]), min(radius * 0.38, cap(taperAt(radius, 0.68, 1))), 7, 2, -0.07, 0, { from: q }); continue }
      if (p.blossomOnLimbs) for (let k = 0; k < 4; k++) { const q = at(main, 0.2 + k * 0.2); sprays.push({ at: q, step: mul(norm(add(radial(a + k * 2.4), [0, 0.6, 0])), h * 0.03), u, v: 0.5, blossom: true, len: h * 0.03 }) }
      if (p.loops && u < 0.38) { const q = at(main, 0.63); roots.push(limb(q.p, add(mul(radial(a), 0.16 * h), [0, -q.p[1] - 0.04 * scale, 0]), R * 0.225, 12, 2, 0.11, 0.52, { from: q, kind: 'root' })) }
      if (p.props === 'banyan' && u < 0.67) {
        const top = at(main, 0.44 + 0.43 * rnd()), foot = [top.p[0] + h * r() * 0.012, -0.02 * h, top.p[2] + h * r() * 0.012]
        const prop = limb(foot, sub(top.p, foot), R * 0.2, 10, 1, 0, 0.65, { kind: 'prop' }); prop.top = top; roots.push(prop)
        for (let k = 1; k < 4; k++) { const q = at(main, 0.42 + 0.57 * rnd()); hangs.push({ at: q, drop: q.p[1] * (0.23 + 0.68 * rnd()), aerial: true }) }
      }
      for (let f = 0; f < p.forks; f++) {
        const v = (f + 0.6 + r() * 0.31) / p.forks, begin = p.begin ?? 0.17, tAt = begin + (1 - begin) * v, anchor = at(main, tAt)
        const phi = a + (f % 2 === 0 ? -1 : 1) * (conifer ? f === p.forks - 1 ? r() * 0.12 : 0.48 + (1 - v) * 0.82 + r() * 0.21 : 0.32 + (1 - v) * 1.19 + r() * 0.35)
        const ext = (spruce ? h * (0.012 + 0.096 * (1 - u)) : cyp ? h * (0.015 + 0.049 * (1 - u)) : max(minFork, length * (0.21 + 0.17 * (1 - v)))) * (0.98 + 0.28 * r())
        const fd = mul(radial(phi), ext * (spruce ? 1 : narrow ? 0.42 : 0.87)); fd[1] = ext * (spruce ? 0.1 + r() * 0.18 : 0.47 + p.lift * 0.55 + r() * 0.52)
        if (p.bl) fd[1] *= p.bl[2] + (1 - p.bl[2]) * u * v
        for (const op of p.fy ?? []) forkOp(op, fd, ext, u, v, anchor.p[1], phi)
        const fr = min(radius * (0.46 - 0.26 * v), cap(taperAt(radius, tAt, 1)))
        const branch = limb(anchor.p, fd, fr, 6, 2, p.forkArch ?? -0.047 + r() * 0.13, 0, { from: anchor })
        if (u < 0.85 && rnd() < 0.5) hangs.push({ at: at(branch, 0.35 + 0.4 * rnd()), drop: 0 })
        for (let m = 0; m < shoots; m++) {
          const along = (m + 0.88 + r() * 0.115) / shoots
          const q = conifer === 'pine' ? m === shoots - 1 ? 1 : 0.38 * along + 0.62 * (floor(m / 2) + 0.76) / Math.ceil(shoots / 2) : along
          const heading = phi + (m % 2 ? -1 : 1) * (conifer ? m === shoots - 1 ? r() * 0.12 : 0.62 + 0.46 * (1 - q) + r() * 0.25 : 1.2 + r() * 0.95)
          let L = (0.029 * h + 0.28 * ext) * (1 + 0.42 * r()) * (cyp ? 0.44 : 1)
          for (const op of p.sy ?? []) if (op[0] === 'len') L *= op[1] + op[2] * (1 - u)
          const step = mul(radial(heading), L * (narrow ? 0.56 : 1)); step[1] = L * (0.48 + 0.8 * r() - p.droop * 1.8)
          if (conifer) { step[1] *= 0.73; step[1] += L * (0.21 * q - (conifer === 'pine' ? 0 : 0.19)) }
          for (const op of p.sy ?? []) shootOp(op, step, L, u, v, q)
          if (p.bl) step[1] += L * p.bl[3] * (0.38 + 0.62 * v) * (1 - 0.63 * u)
          if (p.weep) step[1] -= L * p.weep * (1.4 + 1.6 * u) // the long hanging shoots that make a weeper
          sprays.push({ at: at(branch, q), step, len: hypot(...step), u, v })
        }
      }
    }
  }
  function riseOf(s, u, tier, y, a) {
    const top = h - y, k = s?.[0]
    if (!s) return top * (p.lift * (0.71 + 0.27 * u) + 0.15 * u + 0.115 * r())
    if (k === 'lift') return top * (p.lift * (s[1] + s[2] * u) + s[3] * r())
    if (k === 'flat') return h * (s[1] + (p.lift - s[2]) * s[3] + (s[4] ?? 0) * r() + (s[5] ?? 0) * (p.tiers ? tier : u))
    if (k === 'to') return (h * (s[1] + s[2] * u) - y) * (s[3] + (s[6] ?? 1) * p.lift + s[4] * r()) + h * (s[5] ?? 0) * r()
    if (k === 'mix') return top * (s[1] * p.lift + s[2] * u + s[3] * r())
    if (k === 'abs') return h * (s[1] + s[2] * u + s[3] * r())
    if (k === 'cyp') return h * (1 - u) * p.lift * s[1]
    if (k === 'umb') return (h * 0.886 - y) * (0.96 + 0.1 * r()) * p.lift * 1.85
    return 0
  }
  function archOf(u) {
    const a = p.arch
    if (typeof a === 'number') return a
    if (a === 'oak') return 0.094 - 0.123 * u - 0.012 + 0.087 * r()
    if (a === 'sbirch') return 0.13 + 0.16 * (1 - u) * p.droop
    if (a === 'ginkgo') return -0.093 * (1 - u)
    return -0.012 + 0.087 * r()
  }
  function forkOp([k, a, b, c], fd, ext, u, v, y, phi) {
    if (k === 'mul') fd[1] *= a
    else if (k === 'to') fd[1] = h * (a + b * u + c * r()) - y
    else if (k === 'abs') fd[1] = h * (a + b * r())
    else if (k === 'oak') fd[1] = ext * (0.15 + 0.68 * u + 0.54 * r() * 0.95 + 0.17 * sin(v * PI))
    else if (k === 'willow') fd[1] = ext * (0.33 + r() * 0.54)
    else if (k === 'sbirch') fd[1] *= 0.89 - 0.81 * v * p.droop
    else if (k === 'ginkgo') fd[1] *= 0.37 + 0.71 * v
    else if (k === 'mtn') { const w = mul(W, ext * 0.32); fd[0] += w[0]; fd[2] += w[2]; fd[1] *= 0.57 + 0.36 * v }
    else if (k === 'larch') fd[1] += ext * (0.15 * u - 0.24 * p.droop * (1 - v))
    else if (k === 'kauri') fd[1] += h * (0.136 * u - 0.119 * v - 0.024)
  }
  function shootOp([k, a, b], s, L, u, v, q) {
    if (k === 'mul') s[1] *= a
    else if (k === 'sub') s[1] -= L * (a + b * v)
    else if (k === 'q') s[1] -= L * (a - b * q)
    else if (k === 'u') s[1] *= a + b * u
    else if (k === 'dv') s[1] -= L * p.droop * a * v
    else if (k === 'x') { s[0] += W[0] * L * a; s[2] += W[2] * L * a }
    else if (k === 'cyp') { for (let i = 0; i < 3; i++) s[i] *= 0.52; s[1] += L * 0.435 }
    else if (k === 'larch') s[1] = L * (0.31 - p.droop * (1.85 - 1.73 * v) + r() * 0.41)
    else if (k === 'sbirch') { for (let i = 0; i < 3; i++) s[i] *= 0.68; s[1] = L * (0.39 * u + 0.47 * r() - p.droop * (0.46 + 2.48 * v * q)) }
    else if (k === 'mtn') { s[0] += W[0] * L * 0.38; s[2] += W[2] * L * 0.38; s[1] += L * 0.47 * q }
    else if (k === 'patula') s[1] = -h * p.droop * (0.026 + 0.134 * rnd()) * (1 - 0.77 * u)
  }

  // Feather palms and tree ferns: arching fronds with two ranks of leaflets.
  function palms() {
    const [low, high, archF, start, pitch0, scatter, stalk] = p.frond, fern = !!p.fern, n = p.branches
    const pairs = max(4, Math.round(min(p.density * (fern ? 12 + p.forks : 41 + 2 * p.forks), budget.blades / (2 * n))))
    const fill = p.density * (fern ? 12 + p.forks : 41 + 2 * p.forks) / pairs
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5 + r() * 0.32) / n, az = snap(i * GOLD + r() * 0.44), o = at(trunk, 0.96 + 0.039 * u), hz = radial(az), lat = [-hz[2], 0, hz[0]]
      const pitch = low + (high - low) * u + 0.72 * (p.lift - 0.54) - 0.42 * (p.droop - 0.41) + 0.124 * r(), span = h * p.spread * (1.02 - 0.29 * u ** 3) * (1 + 0.086 * r())
      const step = add(mul(hz, span * cos(pitch)), [0, span * sin(pitch), 0]), arch = archF * (0.69 + 0.76 * p.droop) * (1 - 0.82 * u * u)
      const line = limb(o.p, step, R * stalk, 22, 1, arch, 0.055, { from: o, kind: 'rachis' })
      if (fern && u > 0.9 && A > 0) hangs.push({ at: end(line), crozier: true })
      for (let m = 0; m < pairs; m++) {
        const hh = (m + 0.5) / pairs
        for (const side of [-1, 1]) {
          const t = start + (0.992 - start) * (hh + 0.14 * (side + j()) / pairs), b = at(line, t), along = b.dir, normal = norm(cross(lat, along))
          const bank = pitch0 + scatter * j() - 0.43 * p.droop * t, sweep = fern ? 0.18 + 0.59 * hh : 0.26 + 0.89 * hh * hh
          const dir = norm(add(add(mul(lat, side * cos(bank)), mul(normal, sin(bank))), mul(along, sweep))), across = norm(sub(along, mul(dir, dot(along, dir))))
          const env = sin(PI * hh) ** (fern ? 0.75 : 0.62), size = h * 0.1 * p.leaf * (fern ? 0.48 + 4.68 * env : 0.62 + 2.47 * env) * (1 + j() * 0.088)
          blades.push({ at: b, dir, side: across, size, width: sqrt(fill), kind: fern ? 'frond' : 'blade', u })
        }
      }
    }
  }
  // Pinnate palms without their own frond table: a rachis with paired leaflets.
  function pinnates() {
    const n = p.branches, pairs = max(4, Math.round(min(p.density * (26 + 2 * p.forks), budget.blades / (2 * n)))), fill = p.density * (26 + 2 * p.forks) / pairs
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5 + r() * 0.32) / n, a = snap(i * GOLD + r() * 0.44), L = h * p.spread * (1.04 - 0.49 * u) * (0.89 + 0.17 * r()), o = at(leaders[i % leaders.length], 0.914 + 0.086 * u)
      const line = limb(o.p, add(mul(radial(a), L), [0, h * ((u - 0.54) * 0.44 + p.lift * 0.22 - p.droop * 0.16), 0]), R * 0.24, 18, 1, 0.18 + 0.18 * p.droop, 0, { from: o, kind: 'rachis' })
      for (let m = 0; m < pairs; m++) for (const side of [-1, 1]) {
        const t = 0.105 + 0.891 * (m + rnd()) / pairs, dir = norm(add(radial(a + side * (1.22 - 0.88 * t)), [0, 0.26 - p.droop * (1.3 - t) + j() * 0.17, 0]))
        blades.push({ at: at(line, t), dir, side: norm(add(radial(a), [0, 0.16, 0])), size: scale * p.leaf * (0.98 + 2.8 * pow(sin(t * PI), 0.68)) * (1 + j() * 0.16), width: sqrt(fill), kind: 'blade', u })
      }
    }
  }
  // Fan palms: stiff petioles, each ending in a round pleated fan; old fans hang as a skirt.
  function fans() {
    const n = p.branches, skirt = p.skirt ?? 0, doum = !!p.doum
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5 + r() * 0.32) / n, a = snap(i * GOLD + r() * 0.44), host = leaders[i % leaders.length], dry = u < skirt, rank = max(0, (u - skirt) / (1 - skirt))
      const s = at(host, (doum ? 0.91 : 0.951) + (doum ? 0.089 : 0.048) * u)
      const tilt = dry ? -1.35 + 0.65 * u / skirt + 0.087 * r() : (doum ? -1.12 : -0.81) + (doum ? 2.61 : 2.19) * rank + 0.53 * (p.lift - 0.52) - 0.44 * (p.droop - 0.26) + 0.154 * r()
      const dir = add(mul(radial(a), cos(tilt)), [0, sin(tilt), 0]), stalk = mul(dir, h * p.spread * (0.326 + 0.132 * rnd()) * (doum ? 0.46 : 1))
      const line = limb(s.p, stalk, R * (doum ? 0.094 : 0.126), 9, 1, dry ? -0.028 : 0.086, 0.44, { from: s, kind: 'petiole' })
      if ((i * 0.754877666) % 1 < p.density / 1.8) {
        const d = norm(add(dir, [0, dry ? -0.212 : 0.36 + 0.17 * rank - p.droop * 0.35, 0])), side = norm(sub(radial(a + PI / 2), mul(d, dot(radial(a + PI / 2), d))))
        blades.push({ at: end(line), dir: d, side, size: scale * p.leaf * (doum ? 7.56 : 7.73) * (1 + 0.11 * j()), kind: 'fan', dry, u })
      }
    }
  }
  // Two opposing ranks of long petioles open like a hand of cards; paddle leaves with torn edges.
  function traveller() {
    const n = p.branches, turn = rnd() * PI, fwd = radial(turn), side0 = radial(turn + PI / 2)
    const inPlane = (x, y, z) => add(add(mul(fwd, x), [0, y, 0]), mul(side0, z))
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5 + r() * 0.32) / n, sign = i % 2 === 0 ? 1 : -1, angle = sign * (0.025 + 1.46 * u + 0.016 * r()), b = at(trunk, 0.992 - 0.083 * u)
      const d = norm(inPlane(sin(angle), cos(angle), r() * 0.14)), L = h * (0.359 - 0.147 * u + 0.019 * r()) * p.spread / 0.568
      const line = limb(b.p, mul(d, L), R * (0.31 - 0.09 * u), 10, 1, 0.041, 0.51, { from: b, kind: 'petiole' })
      const bend = angle + sign * (u * p.droop + 0.105 * r())
      if (i < Math.round(n * min(1, p.density / 1.45))) blades.push({ at: end(line), dir: norm(inPlane(sin(bend), cos(bend), r() * 0.21)), side: norm(inPlane(cos(bend), -sin(bend), 0.85 * r())), size: scale * p.leaf * (10.54 - 3.15 * u + 0.59 * j()), kind: 'paddle', u })
    }
  }
  // A rosette of swords at the end of a stem; the oldest leaves hang dead below it.
  function rosette(o, tilt, a) { rosettes.push({ at: o, tilt, a }) }
  function finishRosettes() {
    const quiver = p.habit === 'aloe', cab = !!p.cabbage, full = p.density * (quiver ? 68 : cab ? 142 : 172), n = max(6, Math.round(min(full, budget.blades / max(1, rosettes.length)))), fill = full / n
    for (const { at: o, tilt, a } of rosettes) for (let k = 0; k < n; k++) {
      const angle = k * GOLD + a, age = k / n, polar = (quiver ? 1.42 : cab ? 1.85 : 2.025) * sqrt(age) + p.droop * 0.39 + 0.092 * sin(7 * angle), dry = !quiver && age > (cab ? 0.91 : 0.79)
      let dir = norm(add(add(mul(radial(angle), sin(polar)), [0, cos(polar), 0]), mul(radial(a), tilt)))
      if (cab) dir = norm(add(dir, [0, -0.81 * age ** 1.7, 0])); if (dry) dir = norm(add(dir, [0, -1.04 - 1.7 * age, 0]))
      blades.push({ at: o, dir, side: radial(angle + PI / 2), size: scale * p.leaf * ((quiver ? 1.98 : cab ? 3.51 : 2.47) + 0.42 * j()) * (dry ? 1.11 : 1), width: sqrt(fill), kind: 'blade', dry, rosette: true, u: age })
    }
  }
  function yuccas() {
    const cab = !!p.cabbage; rosette(end(trunk), 0, 0)
    for (let i = 0; i < p.branches; i++) {
      const u = (i + 0.5 + r() * 0.32) / p.branches, a = snap(i * GOLD + r() * 0.44), b = at(trunk, p.start + (0.994 - p.start) * u), span = h * p.spread * (1.15 - 0.82 * u) * (0.88 + 0.33 * r())
      const arm = limb(b.p, add(mul(radial(a), span), [0, h * ((cab ? 0.15 : 0.053) + p.lift * 0.19 + 0.089 * r()), 0]), min(R * (cab ? 0.497 : 0.655), cap(b.r)), 9, 1, cab ? -0.093 : -0.17, 0.78, { from: b })
      for (let k = 0, n = 1 + floor(rnd() * p.forks * 0.72); k < n; k++) {
        const s = at(arm, 1 - k / n * 0.73), angle = a + k * 2.4, step = add(mul(radial(angle), h * (0.044 + 0.1 * rnd())), [0, h * (0.098 + (cab ? 0.109 : 0.17) * rnd()), 0])
        rosette(end(limb(s.p, step, min(R * (cab ? 0.298 : 0.417), cap(s.r)), 6, 2, -0.09, 0.77, { from: s })), 0.29, angle)
      }
    }
    finishRosettes()
  }
  // Quiver trees fork again and again in alternate planes, a rosette on every end.
  function aloes() {
    const deep = p.forks >= 6 ? 3 : 2
    const fork = (s, a, span, radius, depth) => { const step = add(mul(radial(a), h * p.spread * span), [0, h * (0.101 + 0.022 * r() + 0.07 * p.lift) * (0.814 + 0.16 * depth), 0]), e = end(limb(s.p, step, min(radius, cap(s.r, 0.95)), 5, min(2, deep - depth + 1), -0.074, 0.67, { from: s })); if (depth > 0) for (const sign of [-1, 1]) fork(e, a + sign * (0.97 + 0.27 * r()), span * 0.612, radius * 0.72, depth - 1); else rosette(e, 0.24, a) }
    for (let i = 0; i < p.branches; i++) { const u = (i + 0.5 + r() * 0.32) / p.branches; fork(at(trunk, p.start + (1 - p.start) * u), snap(i * GOLD + r() * 0.44), 0.503 * (1 - 0.75 * u), R * (0.41 - 0.12 * u), deep) }
    finishRosettes()
  }
  // Norfolk Island pines: flat sprays in whorls of five. Paraná pines: a long bare trunk, arms bent up into a shallow bowl.
  function araucarias() {
    const parana = !!p.parana, offset = r() * PI, rows = Math.ceil(p.branches / 5), forks = max(1, min(p.forks, floor((budget.limbs ?? 1e9) / (p.branches * 2))))
    for (let i = 0; i < p.branches; i++) {
      const tier = floor(i / 5), t = (tier + 0.48 + r() * (parana ? 0.35 : 0.1)) / rows, a = offset + i * PI * 2 / 5 + tier * 0.69 + r() * p.irr * 0.58, s = at(trunk, p.start + (0.995 - p.start) * t)
      const span = h * p.spread * (parana ? 1.13 - 0.85 * t : pow(1 - t, 0.74)) * (1 + 0.09 * r()), step = mul(radial(a), span); step[1] = parana ? (h * (0.831 + t * 0.1) - s.p[1]) * (0.52 + p.lift) : span * (p.lift - 0.34 + 0.11 * r())
      const arm = limb(s.p, step, min(R * (parana ? 0.32 : 0.19) * (1 - 0.64 * t), cap(s.r)), 15, 1, parana ? -0.132 : -0.067, 0, { from: s }), top = end(arm).p[1]
      for (let k = 0; k < forks; k++) {
        const f = (k + 0.72) / forks, o = at(arm, parana ? 0.54 + 0.46 * f : f)
        for (const sign of [-1, 1]) {
          const reach = parana ? h * (0.04 + 0.092 * (1 - f)) : span * (0.31 - 0.21 * f) + h * 0.012, d = mul(radial(a + sign * (0.51 + 0.69 * (1 - f) + 0.12 * r())), reach)
          d[1] = parana ? h * (0.052 + t * 0.01 + 0.029 * r()) + (top - o.p[1]) * 0.59 : reach * (0.13 - p.droop * 0.61 + 0.33 * r())
          const line = limb(o.p, d, R * (parana ? 0.057 : 0.036), 5, 2, parana ? -0.12 : 0.085, 0, { from: o })
          if (parana) for (const turn of [-1, 0, 1]) { const tw = mul(radial(a + sign * 0.86 + turn * 1.17 + r() * 0.32), h * (0.041 + 0.016 * r())); tw[1] = h * (0.025 + 0.015 * r()); sprays.push({ at: at(line, turn === 0 ? 1 : 0.7), step: tw, len: hypot(...tw), u: t, v: f, tuft: true }) }
          else { line.kind = 'scaly'; for (let q = 0; q < 3; q++) sprays.push({ at: at(line, 0.25 + q * 0.3), step: mul(norm(add(d, [0, -p.droop * reach, 0])), reach * 0.45), len: reach * 0.45, u: t, v: f }) }
        }
      }
    }
  }
  // Monkey puzzles: whorls of five arms clad all round in hard scale leaves, turning up at their ends.
  function puzzles() {
    const offset = r() * PI, rows = Math.ceil(p.branches / 5)
    for (let i = 0; i < p.branches; i++) {
      const u = (i + 0.5) / p.branches, tier = floor(i / 5), t = (tier + 0.32) / rows, a = offset + i * PI * 2 / 5 + tier * 0.54 + r() * p.irr * 0.24, b = at(trunk, p.start + (0.99 - p.start) * t)
      const reach = h * p.spread * (1 - t ** 2.37) * (0.98 + 0.134 * r()), d = mul(radial(a), reach); d[1] = reach * (p.lift - 0.49 + 0.35 * u - p.droop * 0.4)
      const main = limb(b.p, d, min(R * (0.19 - 0.11 * u), cap(b.r)), 21, 1, -0.22, 0, { from: b, kind: 'scaly' })
      for (let k = 0; k < p.forks; k++) { const s = at(main, 0.23 + 0.72 * k / p.forks), step = mul(norm(add(radial(a + (k % 2 ? -1 : 1) * (0.993 + 0.27 * r())), [0, 0.42 + p.lift + 0.34 * r(), 0])), h * (0.044 + 0.068 * (1 - u))); limb(s.p, step, R * 0.065, 8, 2, -0.19, 0, { from: s, kind: 'scaly' }) }
    }
  }
  // Monterey cypress: scaffolds swept by the sea wind into flat, broken pads.
  function coast() {
    const exposure = 0.25 + 0.5 * rnd()
    for (let i = 0; i < p.branches; i++) {
      const u = (i + 0.5 + r() * 0.32) / p.branches, angle = snap(i * GOLD + r() * 0.44), b = at(trunk, p.start + u * (0.97 - p.start)), heading = radial(angle), windward = max(0, -dot(heading, W)), damage = exposure * windward * (1.15 - 0.4 * u)
      const width = h * p.spread * (0.67 + 0.37 * exposure) * (1 - 0.68 * u), reach = width * (0.82 + p.irr * 0.28 * r()) * (1 - 0.58 * damage), crownY = h * (0.54 + 0.41 * u - exposure * (0.045 + 0.16 * u) + 0.065 * r())
      const arm = mad(mul(heading, reach), W, width * exposure * (0.44 - 0.32 * windward)); arm[1] = max(0.04 * h, (crownY - b.p[1]) * (0.31 + 0.72 * p.lift) * (1 - 0.54 * damage))
      const radius = R * (0.58 - 0.42 * u), sc = limb(b.p, arm, min(radius, cap(b.r)), 16, 1, 0.08 * r() - 0.085, 0.09, { from: b })
      for (let f = 0; f < p.forks; f++) {
        const t = (f + 0.52 + 0.32 * r()) / p.forks, s = at(sc, 0.36 + 0.63 * t), a = angle + (f % 2 ? 1 : -1) * (1.28 - 0.74 * t + 0.4 * r()), br = radial(a), burn = damage + exposure * max(0, -dot(W, br)) * 0.23, vigour = clamp(1.3 - 1.58 * burn + 0.22 * r())
        const L = h * p.spread * (0.21 + 0.13 * r()) * (0.52 + 0.48 * vigour), d = mad(mul(br, L), W, exposure * L * 0.74); d[1] = (crownY - s.p[1] + 0.05 * h * r()) * (0.38 + 0.57 * vigour)
        const fork = limb(s.p, d, min(radius * (0.49 - t * 0.32), cap(taperAt(radius, 0.36 + 0.63 * t, 1))), 8, 2, 0.13 * r(), 0, { from: s })
        for (let k = 0; k < 9; k++) { const q = at(fork, 0.41 + (k + 0.55 + 0.3 * r()) * 0.065), span = h * (0.067 + 0.032 * r()) * (0.22 + 0.78 * vigour), sh = mad(mul(radial(a + 2.4 * k + r() * 0.49), span), W, span * exposure * 0.52); sh[1] = span * (0.55 + r() * 0.63 - 0.32 * exposure); if (vigour > 0.15) sprays.push({ at: q, step: sh, len: hypot(...sh), u, v: t, pad: true }) }
      }
    }
  }

  // Lengths along the plant decide how far each point sways (as Grower.done does); roots then stay put at the ground.
  let L = 1e-3, top = 1e-3
  for (const l of limbs) for (const n of l.nodes) { L = max(L, n.len); top = max(top, n.p[1]) }
  for (const l of limbs) for (const n of l.nodes) { n.t = n.len / L; n.flex = clamp(n.len / L) }
  for (const l of roots) for (const n of l.nodes) n.flex = l.kind === 'prop' ? n.u * l.top.len / L : l.from ? l.from.len / L * (1 - n.u) ** 2 : 0
  for (const list of [sprays, blades, hangs]) for (const s of list) { const q = at(s.at.limb, s.at.t); s.at.flex = q.flex; s.at.phase = q.phase }
  // Too many shoots for the detail asked: keep an even share and let each kept one carry more.
  const thin = (list, most) => { if (list.length <= most) return { list, boost: 1 }; const keep = [], step = list.length / most; for (let x = rnd() * step; x < list.length; x += step) keep.push(list[floor(x)]); return { list: keep, boost: list.length / keep.length } }
  const S = thin(sprays, budget.sprays), H = thin(hangs, max(4, Math.round(budget.sprays / 12)))
  for (const s of [...S.list, ...H.list]) (s.at.limb.kids ??= []).push(s.at.t) // twigs and hanging things, too, start inside a ring
  return { limbs, roots, trunk, leaders, sprays: S.list, boost: S.boost, blades, hangs: H.list, height: top, length: L, plan: p, wind: W }
}

/** Spruce-like whorls: rings of four to six limbs at nearly one height. */
function whorlTiers(n, rng) {
  const out = []
  while (out.length < n) { const s = out.length, c = min(n - s, 4 + floor(3 * rng.next())), ph = PI * 2 * rng.next(); for (let i = 0; i < c; i++) out.push({ t: (s + c * (0.38 + 0.19 * (i + 0.5) / c + 0.09 * rng.next())) / n, angle: ph + i * PI * 2 / c }) }
  return out
}
