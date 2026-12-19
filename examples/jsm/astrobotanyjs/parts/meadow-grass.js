// Glassgrasses: tufts of glassy blades with lit margins, culms carrying plumes, combs, coils and cages of seed.
import { add, clamp, dirToLocal, dot, GOLDEN, lerp, mad, mix, mul, norm, smooth, steer, TAU } from '../core/math.js'
import { PROFILES, tube, turned } from '../core/shapes.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS, limbTube } from './stems.js'
import { ORGANS } from './organs.js'
import { across, along, around, blade, DOWN, few, out, shade, UP, walk } from './meadow.js'

// Culms: thin stems that lift the seed heads clear of the blades. The form also says how the blades are laid out.
const culm = (G, rng, g, p, d, L, o = {}) => G.limb(p, d, L, { r0: g.height * g.girth, r1: g.height * g.girth * 0.5, steps: 10, wander: g.wander * 0.45, rise: 0.3 - g.droop * 0.6, ...o })
const done = (G, habit) => Object.assign(G.done(), { habit })
Object.assign(FORMS, {
  /** A fountain of blades, culms rising from its heart. */
  tuft(rng, g) {
    const G = new Grower(rng), H = g.height, n = Math.max(1, g.arms), rb = H * 0.03, lean = rng.range(0, TAU)
    for (let i = 0; i < n; i++) { const q = Math.sqrt((i + 0.5) / n), a = i * GOLDEN + rng.range(-0.3, 0.3); culm(G, rng, g, [Math.cos(a) * q * rb, 0, Math.sin(a) * q * rb], norm(add(out(a, mix(0.04, 0.55, g.spread) * q * rng.range(0.6, 1.3)), mul(out(lean, 1), g.lean * 0.3))), H * rng.range(0.75, 1.02)) }
    return done(G, { kind: 'fountain', rb: rb * 1.6 })
  },
  /** Blades two-ranked in one plane, edge on, like a hand of cards. */
  sedgefan(rng, g) {
    const G = new Grower(rng), H = g.height, n = Math.max(1, g.arms), a0 = rng.range(0, TAU)
    for (let i = 0; i < n; i++) { const s = n > 1 ? i / (n - 1) * 2 - 1 : 0; culm(G, rng, g, [Math.cos(a0) * s * H * 0.04, 0, Math.sin(a0) * s * H * 0.04], out(a0 + (s < 0 ? Math.PI : 0), Math.abs(s) * mix(0.15, 0.7, g.spread) + rng.range(0, 0.1)), H * rng.range(0.8, 1.02)) }
    return done(G, { kind: 'fan', a: a0 })
  },
  /** A screw of stiff, twisting blades, some coiled like springs. */
  screw(rng, g) {
    const G = new Grower(rng), H = g.height, n = Math.max(1, g.arms)
    for (let i = 0; i < n; i++) { const a = i * GOLDEN; culm(G, rng, g, [Math.cos(a) * H * 0.02, 0, Math.sin(a) * H * 0.02], out(a, rng.range(0.02, 0.3) * (0.4 + g.spread)), H * rng.range(0.7, 1.02), { wander: g.wander * 0.2, rise: 0.5 }) }
    return done(G, { kind: 'whorl' })
  },
  /** A low hedgehog of rolled needles with tall straight culms. */
  urchin(rng, g) {
    const G = new Grower(rng), H = g.height, n = Math.max(3, Math.round(g.arms * 1.4))
    for (let i = 0; i < n; i++) { const q = Math.sqrt((i + 0.5) / n), a = i * GOLDEN; culm(G, rng, g, [Math.cos(a) * q * H * 0.05, 0, Math.sin(a) * q * H * 0.05], out(a, q * mix(0.05, 0.4, g.spread)), H * rng.range(0.82, 1), { wander: g.wander * 0.15, rise: 0.6 }) }
    return done(G, { kind: 'urchin' })
  },
  /** Long blades pour over a mound to the ground; short culms. */
  mop(rng, g) {
    const G = new Grower(rng), H = g.height, n = Math.max(1, g.arms)
    for (let i = 0; i < n; i++) { const q = Math.sqrt((i + 0.5) / n), a = i * GOLDEN + rng.range(-0.4, 0.4); culm(G, rng, g, [Math.cos(a) * q * H * 0.05, 0, Math.sin(a) * q * H * 0.05], out(a, mix(0.1, 0.5, q) * mix(0.6, 1.1, g.spread)), H * rng.range(0.85, 1.05), { rise: 0.45 }) }
    return done(G, { kind: 'mop' })
  },
})

/** Round culms with faint nodes; lighter towards the head. */
STEMS.culm = (ctx, m, sk) => {
  const gap = ctx.rng.range(0.14, 0.26); m.skin(0.4, 0.6)
  for (const l of sk.limbs) limbTube(ctx, m, l, { sides: 6, dense: 1.6, swell: t => 1 + 0.4 * Math.exp(-((t / gap % 1 - 0.5) ** 2) * 90), color: (t, T) => ctx.pal.stemAt(0.3 + T * 0.7) })
}

// One blade's path, width and lie, by habit. Lengths in metres.
function lay(ctx, habit, i, n) {
  const { rng, height: H, g } = ctx, arch = g.arch ?? 0.6, q = Math.sqrt((i + 0.5) / n), steps = ctx.k(13, 6)
  const W = g.bladeWidth ?? 0.03, ground = H * 0.004
  if (habit.kind === 'fan') {
    const s = (i + 0.5) / n * 2 - 1, a = habit.a + (s < 0 ? Math.PI : 0), e = Math.abs(s) * 1.05 + rng.range(-0.05, 0.05), L = H * mix(0.78, 0.45, Math.abs(s)) * rng.range(0.85, 1.05), dn = out(a, Math.PI / 2)
    const pts = walk([Math.cos(habit.a) * s * H * 0.035, ground, Math.sin(habit.a) * s * H * 0.035], out(a, e * 0.6), L, steps, (t, d) => steer(d, out(a, Math.PI / 2 + 0.9), arch * 0.2 * t * (0.2 + Math.abs(s))), ground)
    return { pts, L, w: L * W * 1.25, side: norm(add(mul(UP, -Math.sin(e)), mul(dn, Math.cos(e)))), fold: 0.12, twist: rng.range(-0.3, 0.3) }
  }
  if (habit.kind === 'whorl') {
    const a = i * GOLDEN, e = mix(0.05, 0.5, q) * rng.range(0.7, 1.2), L = H * mix(0.85, 0.55, q) * rng.range(0.8, 1.1), D = out(a, e), base = [Math.cos(a) * H * 0.02, ground + i / n * H * 0.03, Math.sin(a) * H * 0.02]
    if (i % 3 === 0) { // a corkscrew: a widening helix round a slowly drooping axis
      const turns = rng.range(2, 3.5), rho = L * rng.range(0.1, 0.16), X = around(D, 0), Z = around(D, Math.PI / 2), pts = [], N = steps * 3, ph = rng.range(0, TAU)
      for (let j = 0; j <= N; j++) { const s = j / N, ax = steer(D, DOWN, arch * 0.3 * s * s), ang = ph + s * turns * TAU, r = rho * smooth(0, 0.35, s) * (0.6 + 0.4 * s); pts.push(add(add(base, mul(ax, s * L * 0.75)), add(mul(X, Math.cos(ang) * r), mul(Z, Math.sin(ang) * r)))) }
      return { pts, L, w: L * W * 0.75, side: across(a), fold: 0.45, twist: 0 }
    }
    const pts = walk(base, D, L, steps, (t, d) => steer(d, out(a, 2), arch * 0.06 * t), ground)
    return { pts, L, w: L * W, side: across(a), fold: 0.3, twist: rng.range(3, 6) * (i % 2 ? 1 : -1) }
  }
  if (habit.kind === 'urchin') {
    const a = i * GOLDEN + rng.range(-0.2, 0.2), e = mix(0.1, 1.4, q ** 0.8), L = H * mix(0.5, 0.36, q) * rng.range(0.75, 1.1)
    const pts = walk([Math.cos(a) * q * H * 0.05, ground + H * 0.02 * (1 - q), Math.sin(a) * q * H * 0.05], out(a, e), L, Math.max(4, steps >> 1), (t, d) => steer(d, out(a, 2.2), arch * 0.03), ground)
    return { pts, L, w: L * W * 1.1, side: across(a), fold: 0.7, twist: rng.range(-0.4, 0.4) }
  }
  if (habit.kind === 'mop') { // rise steeply, then pour over in one long arc to the ground
    const a = i * GOLDEN + rng.range(-0.3, 0.3), e = mix(0.04, 0.55, q) * rng.range(0.8, 1.2), L = H * mix(1.7, 1.1, q) * rng.range(0.85, 1.1)
    const pts = walk([Math.cos(a) * q * H * 0.05, ground, Math.sin(a) * q * H * 0.05], out(a, e), L, steps + 4, (t, d) => steer(d, out(a, 2.7), (0.05 + arch * 0.09) * (0.3 + 1.4 * t)), ground)
    return { pts, L, w: L * W * 0.6, side: across(a), fold: 0.25, twist: rng.range(-0.6, 0.6) }
  }
  // fountain: inner blades stand, outer ones arch further and spill
  const a = i * GOLDEN + rng.range(-0.25, 0.25), e = mix(0.04, 0.85, q ** 0.9) * mix(0.7, 1.15, g.spread) * rng.range(0.8, 1.15), L = H * mix(0.85, 0.6, q) * rng.range(0.75, 1.1), rb = habit.rb ?? H * 0.05
  const pts = walk([Math.cos(a) * q * rb, ground, Math.sin(a) * q * rb], out(a, e), L, steps, (t, d) => steer(d, out(a, 2.6), arch * 0.16 * (0.25 + t) * (0.45 + q)), ground)
  return { pts, L, w: L * W, side: across(a), fold: 0.35, twist: rng.range(-1, 1) }
}

/** The tuft: every blade glassy, its margins lit as a line or strung with beads of light. */
export function grassBlades(ctx, m, sk) {
  const { rng, pal, lit, height: H } = ctx, habit = sk.habit ?? { kind: 'fountain', rb: H * 0.05 }, n = few(ctx, Math.round((ctx.g.blades ?? 50) * ({ whorl: 0.6, urchin: 1.3, mop: 1.1 }[habit.kind] ?? 1)), 0.55)
  const o = ctx.once('glass', r => ({ edge: r.weighted({ line: 3, beads: 2, both: 2 }), beads: r.int(4, 7), band: r.chance(0.3) ? r.range(10, 22) : 0, tipGlow: r.chance(0.4) }))
  const cols = ctx.detail > 0.5 ? 4 : 2, beadAt = []
  for (let i = 0; i < n; i++) {
    const b = lay(ctx, habit, i, n), ph = rng.next(), L = b.L, w = b.w * rng.range(0.8, 1.2), tone = rng.range(-0.08, 0.08)
    const width = t => w * (0.55 + 0.45 * smooth(0, 0.1, t)) * (1 - t ** 2.2) ** 0.7
    m.at().bind(0, ph).skin(0.7, 0.75, 0.35)
    const rows = blade(m, b.pts, {
      width, side: b.side, fold: b.fold, twist: b.twist, cols, stem: true,
      paint: (e, t, p) => {
        let c = pal.leafAt(clamp(0.08 + t * 0.85 + tone)); c = shade(c, 0.78 + 0.3 * e)
        if (o.band) c = lerp(c, pal.rim, smooth(0.6, 0.95, Math.sin(t * o.band + i)) * 0.45)
        c = lerp(c, pal.rim, smooth(0.8, 1, e) * 0.7)
        const g = (o.edge !== 'beads' && e > 0.95 ? 0.42 * smooth(0.15, 0.7, t) : 0) + (o.tipGlow ? smooth(0.85, 1, t) * 0.6 : 0)
        m.flex(L * 0.4, t, ph).ink(ctx.mark(c, p, t * L / H), (0.3 + 0.7 * smooth(0, 0.35, t)) * ctx.ground(p)).glow(pal.glow, g * lit)
      },
    })
    if (o.edge !== 'line' && rng.chance((o.edge === 'beads' ? 0.4 : 0.25) * Math.min(1, 30 / n))) beadAt.push({ rows, L, ph })
  }
  // Beads of light strung evenly along one margin, swelling towards the tip like dew running down.
  m.skin(0.5, 0.9, 0.5)
  for (const { rows, L, ph } of beadAt) {
    const k = Math.max(3, ctx.count(o.beads)), x = rng.sign()
    for (let j = 0; j < k; j++) {
      const t = mix(0.42, 0.94, j / (k - 1)), e = rows.edge(t, x * 0.92), r = rows[Math.round(t * (rows.length - 1))], s = Math.max(r.W, H * 0.002) * mix(0.55, 0.95, j / (k - 1))
      turned(m, e.p, add(mul(e.w, x), mul(e.n, 0.5)), s * 0.6, PROFILES.bead, { sides: ctx.sides(6), paint: v => m.flex(L * 0.4, r.t, ph).ink(pal.nubAt(0.55 + v * 0.45), 0.7 + 0.3 * v).glow(pal.glow2, (0.35 + 0.55 * v) * lit) })
    }
  }
}

// Seed heads. Each grows along +y of its frame in units of R, nods with its own weight and sways from its base.
const gravity = f => dirToLocal(f, DOWN)
/** A turned profile with a flat lid on any open end, for parts whose ends can be seen. */
const shut = prof => { const a = prof[0], b = prof[prof.length - 1]; return [...(a[0] > 0 ? [[0, a[1]]] : []), ...prof, ...(b[0] > 0 ? [[0, b[1]]] : [])] }
// The swollen joint where a culm hands over to its head, so the colour change sits on a node and not on a bare seam.
const joint = (ctx, m) => turned(m, [0, -0.45, 0], UP, 1, shut([[0.05, 0], [0.07, 0.25], [0.12, 0.42], [0.11, 0.52], [0.06, 0.6]]), { sides: ctx.sides(6), paint: v => m.flex(0).skin(0.4, 0.6).ink(ctx.pal.threadAt(v * 0.3), 0.75).glow() })
Object.assign(ORGANS, {
  /** A nodding plume of fine barbs, longest at its middle, lit at the ends. */
  plumehead(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, o = ctx.once('plumehead', r => ({ len: r.range(3, 5), nod: r.range(0.3, 1.6), fluff: r.range(0.55, 1.1), lean: r.range(0.35, 0.85), droop: r.range(0, 0.5) }))
    const L = o.len * rng.range(0.85, 1.1), N = ctx.k(14, 6), ph = rng.next(), gv = gravity(f), side = norm([1, 0, rng.range(-0.5, 0.5)])
    const pts = walk([0, 0, 0], UP, L, N, (t, d) => steer(d, add(gv, mul(side, 0.3)), o.nod / N * (0.2 + t * 1.6)))
    m.at(f, R); joint(ctx, m); m.skin(0.55, 0.5)
    tube(m, pts, { sides: ctx.sides(5), radius: t => mix(0.07, 0.025, t), cap: 'point', paint: t => m.flex(L * 0.3, t * 0.85, ph).ink(pal.threadAt(t * 0.5), 0.6 + 0.4 * t).glow() })
    const n = few(ctx, 150, 0.3), prof = shut([[1, 0], [0.5, 7], [0, 14]])
    m.skin(0.7, 0.4)
    for (let j = 0; j < n; j++) {
      const t = mix(0.1, 1, (j + rng.next()) / n), { p, d } = along(pts, t), len = o.fluff * (0.3 + 0.9 * Math.sin(Math.PI * Math.min(1, t * 1.05)) ** 0.8) * rng.range(0.7, 1.15)
      const dir = norm(add(around(d, rng.range(0, TAU)), mul(d, o.lean))), sag = len * o.droop
      turned(m, p, dir, len / 14, prof, { sides: 3, bend: v => mul(gv, sag * v * v), paint: v => m.flex(L * 0.3, t * 0.85 + v * 0.15, ph).ink(pal.threadAt(0.25 + 0.75 * v), 0.55 + 0.45 * v).glow(pal.glow2, v ** 4 * 0.8 * lit) })
    }
    m.at()
  },
  /** An arching comb: one or two rows of flat seeds hanging from a bowed spine. */
  combhead(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, o = ctx.once('combhead', r => ({ len: r.range(2.4, 3.8), arc: r.range(0.7, 1.7), teeth: r.int(16, 30), rows: r.chance(0.35) ? 1 : 2, tooth: r.range(0.6, 1), flat: r.range(0.2, 0.4) }))
    const L = o.len * rng.range(0.85, 1.1), N = ctx.k(14, 6), ph = rng.next(), side = norm([1, 0, rng.range(-0.3, 0.3)]), gv = gravity(f)
    const pts = walk([0, 0, 0], UP, L, N, (t, d) => steer(d, add(side, mul(gv, 0.4)), o.arc / N * 1.2))
    m.at(f, R); joint(ctx, m); m.skin(0.5, 0.55)
    tube(m, pts, { sides: ctx.sides(5), radius: t => mix(0.08, 0.035, t), cap: 'round', paint: t => m.flex(L * 0.28, t * 0.85, ph).ink(pal.threadAt(t * 0.4), 0.6 + 0.4 * t).glow() })
    const n = few(ctx, o.teeth, 0.5), prof = [[0.25, 0], [0.8, 0.5], [1, 1.3], [0.62, 2.3], [0, 3]]
    m.skin(0.6, 0.6, 0.2)
    for (let j = 0; j < n * o.rows; j++) {
      const t = mix(0.1, 0.98, (Math.floor(j / o.rows) + 0.5) / n), { p, d } = along(pts, t), hang = add(gv, mul(side, -0.6)), lower = norm(add(hang, mul(d, -dot(hang, d))))
      const dir = o.rows === 2 ? norm(add(lower, [0, 0, j % 2 ? 0.8 : -0.8])) : lower, k = o.tooth * (0.55 + 0.45 * Math.sin(Math.PI * t)) / 3
      turned(m, p, dir, k, prof, { sides: ctx.sides(6), section: a => Math.abs(Math.cos(a)) * (1 - o.flat) + o.flat, paint: v => m.flex(L * 0.28, t * 0.85 + v * 0.1, ph).ink(pal.nubAt(0.15 + v * 0.85), 0.55 + 0.45 * v).glow(pal.glow2, smooth(0.6, 1, v) * 0.7 * lit) })
    }
    m.at()
  },
  /** A coiled spring of seed, beads turned outwards, opening in its middle. */
  coilhead(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, o = ctx.once('coilhead', r => ({ turns: r.range(2.5, 5), len: r.range(2.6, 4.2), rad: r.range(0.28, 0.55), per: r.range(5, 8), open: r.chance(0.6) }))
    const L = o.len * rng.range(0.9, 1.1), N = ctx.k(Math.round(o.turns * 10), 10), ph = rng.next(), a0 = rng.range(0, TAU), pts = [], at = []
    for (let j = 0; j <= N; j++) { const s = j / N, a = a0 + s * o.turns * TAU, r = o.rad * (o.open ? Math.sin(Math.PI * s) ** 0.6 : Math.min(1, s * 5) * (1 - s * 0.55)); pts.push([Math.cos(a) * r, s * L, Math.sin(a) * r]); at.push([Math.cos(a), 0, Math.sin(a)]) }
    m.at(f, R); joint(ctx, m); m.skin(0.5, 0.6)
    tube(m, pts, { sides: ctx.sides(5), radius: t => mix(0.07, 0.03, t), cap: 'round', paint: t => m.flex(L * 0.25, t * 0.85, ph).ink(pal.threadAt(t * 0.5), 0.6 + 0.4 * t).glow(pal.glow, t * 0.2 * lit) })
    const n = ctx.count(Math.round(o.turns * o.per))
    m.skin(0.55, 0.85, 0.4)
    for (let j = 0; j < n; j++) {
      const s = mix(0.06, 0.97, (j + 0.5) / n), k = Math.round(s * N), out2 = norm(add(at[k], [0, 0.35, 0]))
      turned(m, pts[k], out2, 0.13 * (0.6 + 0.4 * Math.sin(Math.PI * s)), PROFILES.bead, { sides: ctx.sides(6), paint: v => m.flex(L * 0.25, s * 0.85, ph).ink(pal.nubAt(0.3 + v * 0.7), 0.6 + 0.4 * v).glow(pal.glow2, v * v * 0.8 * lit) })
    }
    m.at()
  },
  /** A lantern of ribs bowed round one lit seed. */
  cagehead(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, o = ctx.once('cagehead', r => ({ ribs: r.int(5, 9), h: r.range(1.8, 2.8), w: r.range(0.55, 0.95), twist: r.range(-1.3, 1.3), seed: r.pick(['drop', 'ball', 'crystal']), hang: r.chance(0.5) }))
    const N = ctx.k(12, 6), ph = rng.next(), h = o.h * rng.range(0.9, 1.1), w = o.w * rng.range(0.9, 1.1)
    m.at(f, R).skin(0.45, 0.65)
    // the collar narrows round the culm that enters it, so there is no open ring to see up into
    turned(m, [0, -0.22, 0], UP, 1, [[0, 0], [0.06, 0.03], [0.12, 0.09], [0.15, 0.22], [0.16, 0.3], [0.11, 0.42], [0, 0.48]], { sides: ctx.sides(6), paint: () => m.flex(0).ink(pal.threadAt(0), 0.7).glow() })
    for (let k = 0; k < o.ribs; k++) {
      const a0 = k / o.ribs * TAU, pts = []
      for (let j = 0; j <= N; j++) { const s = j / N, r = w * Math.sin(Math.PI * s) ** 0.8, a = a0 + o.twist * s; pts.push([Math.cos(a) * r, 0.08 + h * s, Math.sin(a) * r]) }
      tube(m, pts, { sides: ctx.sides(5), radius: t => 0.045 * (1 - 0.35 * Math.sin(Math.PI * t)) * Math.min(1, t * 12), cap: 'round', paint: t => m.flex(h * 0.3, t * 0.8, ph).ink(pal.threadAt(0.2 + 0.6 * Math.sin(Math.PI * t)), 0.65 + 0.35 * t).glow(pal.glow, Math.sin(Math.PI * t) ** 6 * 0.35 * lit) })
    }
    m.flex(h * 0.3, 0.8, ph); turned(m, [0, 0.08 + h, 0], UP, 0.09, shut(PROFILES.nub), { sides: ctx.sides(6), paint: v => m.ink(pal.nubAt(0.3 + 0.7 * v)).glow(pal.glow2, v * 0.6 * lit) })
    // The seed: hanging from the roof on a thread, or standing on the floor.
    const y = o.hang ? h * 0.45 : 0.15, sz = w * 0.22
    if (o.hang) tube(m, [[0, 0.14 + h, 0], [0, (h + y) * 0.55, 0], [0, y + sz * 3.6, 0]], { sides: 3, radius: () => 0.015, cap: 'none', paint: t => m.flex(h * 0.3, 0.8 - t * 0.2, ph).ink(pal.threadAt(0.6)).glow() })
    m.skin(0.8, 0.8, 0.3)
    turned(m, [0, o.hang ? y + sz * 3.7 : y, 0], o.hang ? DOWN : UP, sz, shut(PROFILES[o.seed]), { sides: ctx.sides(8), paint: v => m.flex(h * 0.3, o.hang ? 0.6 : 0.3, ph).ink(pal.nubAt(0.5 + 0.5 * v), 0.8).glow(pal.glow2, (0.55 + 0.35 * v) * lit) })
    m.at()
  },
})
