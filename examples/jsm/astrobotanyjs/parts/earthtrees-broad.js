// Broadleaf trees answered: peeling birches, brood oaks, lowering banyans, jelly blossom, fire maples, ribbon gums, silk puffs.
import { add, clamp, cross, curve, dot, frame, GOLDEN, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { ramp, tune } from '../core/color.js'
import { implicit, limbField } from '../core/implicit.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from './stems.js'
import { fbm, noise } from '../core/noise.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { stock } from '../grow.js'
import { around, foot, line, walk, wood } from './earthtrees.js'

const UP = [0, 1, 0], DOWN = [0, -1, 0]
const WHITE = [0.82, 0.8, 0.76], CHAR = [0.035, 0.03, 0.03]

/**
 * A strip of something flat along pts: a very flat closed tube, so its two faces can be painted apart (a = 0..TAU round it,
 * the outer face has sin(a) > 0). side0 is the way its width lies at the start; twist turns it along its length.
 */
export function strip(ctx, m, pts, side0, W, { twist = 0, flat = 0.14, paint, sides = 8 } = {}) {
  const fs = frames(pts), f0 = fs[0], s = norm(sub(side0, mul(f0.y, dot(side0, f0.y)))), a0 = Math.atan2(dot(cross(f0.x, s), f0.y), dot(f0.x, s))
  const fr = fs.map(f => { const x = rotate(f.x, f.y, a0 + twist * f.t); return { ...f, x, z: cross(x, f.y) } })
  return tube(m, fr, { keepRoot: true, sides: ctx.sides(sides), flat, cap: 'none', radius: t => W(t) * 0.5, paint })
}

/** A curl of bark that has let go: it lies on the trunk, lifts off, streams and rolls up at its end. Two faces: pale outside, coloured inside. */
function peel(ctx, m, q, len, wide, ph, { outer, inner }) {
  const { rng, pal } = ctx, up = q.dir, n = q.n, roll = rng.range(4, 8) * rng.sign(), goal = norm(add(add(mul(up, 0.75), mul(n, 0.7)), mul(ctx.drift, 0.3))), N = ctx.k(22, 10), side = cross(up, n), wf = rng.range(1, 2.2), wq = rng.range(0, TAU)
  let d = norm(add(mul(up, 0.75), mul(n, 0.45)))
  const pts = walk(mad(q.p, n, -q.r * 0.04), d, len, N, (e, t) => t > 0.6 ? rotate(e, side, roll * (t - 0.6) * 2.4 / N) : add(steer(e, goal, 0.1 + t * 0.1), mul(side, Math.sin(t * wf * TAU + wq) * 0.14)))
  m.at().bind(q.flex, q.phase).root(q.p, n); m.held = true
  strip(ctx, m, pts, side, t => wide * (1 - t * 0.7) * (0.7 + 0.3 * smooth(0, 0.1, t)) * (1 + 0.12 * Math.sin(t * 31 + wq)), { twist: rng.range(-1.2, 1.2), flat: 0.08, paint: (t, a) => { const out = Math.sin(a) > 0, edge = Math.abs(Math.cos(a)) ** 10; m.flex(len * 0.38, t, ph).skin(out ? 0.35 : 0.75, out ? 0.35 : 0.7, out ? 0.15 : 0).ink(out ? outer(t) : inner(t), 0.55 + 0.45 * smooth(0, 0.3, t)).glow(pal.glow, (edge * (0.25 + 0.6 * t) + (out ? 0 : t ** 3 * 0.25)) * ctx.lit) } })
  m.held = false
}

/** A twig that arches out and weeps, with a lit catkin hanging from its end, swinging as one. */
function catkin(ctx, m, q, d, L, ph, kind) {
  const { rng, pal } = ctx, N = ctx.k(9, 5), cl = L * rng.range(0.55, 0.9), tot = L + cl, w = L * 0.024
  const pts = walk(q.p, norm(add(d, [0, 0.4, 0])), L, N, (e, t) => steer(e, DOWN, 0.1 + t * 0.12))
  const end = pts[N]; m.at().bind(q.flex, q.phase).root(q.p, d); m.held = true
  tube(m, pts, { sides: 4, radius: t => w * (1.2 - t * 0.7), paint: t => m.flex(tot * 0.3, t * L / tot, ph).skin(0.3, 0.4).ink(pal.stemAt(0.7 + t * 0.3)).glow() })
  // The beads are strung on a thread that runs on from the stalk, so however few there are, none hangs on nothing.
  tube(m, [end, mad(end, DOWN, cl * 0.5), mad(end, DOWN, cl * 0.97)], { sides: 3, radius: t => w * 0.4 * Math.min(1, t * 6), paint: t => m.flex(tot * 0.3, (L + cl * t * 0.97) / tot, ph).skin(0.5, 0.5).ink(pal.threadAt(0.3 + t * 0.5)).glow() })
  const beads = ctx.count(kind === 'chain' ? 9 : 6) + 2
  for (let i = 0; i < beads; i++) { const s = (i + 0.5) / beads, p = mad(end, DOWN, cl * s), k = kind === 'chain' ? w * 2.2 * (1.2 - s * 0.5) : w * 1.6 * Math.sin(Math.PI * (0.15 + s * 0.8)) + w; turned(m, mad(p, DOWN, -k), DOWN, k, PROFILES.ball, { sides: 5, paint: v => m.flex(tot * 0.3, (L + cl * s) / tot, ph).skin(0.7, 0.8).ink(pal.nubAt(0.2 + s * 0.8)).glow(i === beads - 1 ? pal.glow2 : pal.glow, (i === beads - 1 ? 0.9 : 0.25 + s * 0.35) * ctx.lit) }) }
  if (kind === 'tassel') for (let i = 0; i < 5; i++) { const a = i / 5 * TAU, o = mad(end, DOWN, cl), e = norm([Math.cos(a) * 0.4, -1, Math.sin(a) * 0.4]); tube(m, [o, mad(o, e, cl * 0.25), mad(o, e, cl * 0.5)], { sides: 3, cap: 'point', radius: t => w * 0.5 * (1 - t), paint: t => m.flex(tot * 0.3, 1, ph).skin(0.6, 0.5).ink(pal.threadAt(t)).glow(pal.glow2, t * 0.7 * ctx.lit) }) }
  m.held = false
}

/** Peelbirches: white trunks in a clump, dark dashes and lit chevrons on the bark, ribbons of it peeling off and swimming, weeping twigs with catkins. */
export function peelbirch(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ clump: 3, pair: 2, single: 2, leaner: 2 })), n = { clump: rng.int(3, 5), pair: 2, single: 1, leaner: rng.int(1, 2) }[plan], o = rng.range(0, 99), cat = ctx.once('catkin', r => r.pick(['chain', 'tassel', 'bead']))
  const twiggy = []
  const white = WHITE.map((x, i) => mix(x, pal.rim[i], 0.25)), inner = t => pal.discAt(0.15 + t * 0.75), outer = t => { const c = pal.backAt(0.4 + t * 0.5); return white.map((x, i) => mix(x, c[i], smooth(0.15, 0.85, t) * 0.85)) }, r0 = H * g.girth * (n > 2 ? 0.75 : 1)
  for (let k = 0; k < n; k++) {
    const a = k / n * TAU + rng.range(-0.3, 0.3), spread = n > 1 ? r0 * 1.4 : 0, tilt = plan === 'leaner' ? rng.range(0.35, 0.6) : n > 1 ? rng.range(0.08, 0.28) : rng.range(0, 0.08), L = H * (k === 0 ? 1 : rng.range(0.7, 0.95)) / Math.cos(tilt * 0.7), out = [Math.cos(a), 0, Math.sin(a)], b0 = [out[0] * spread, 0, out[2] * spread], wob = rng.range(0, 9)
    const bow = plan === 'leaner' ? -0.25 : rng.range(-0.08, 0.08)
    const axis = t => add(b0, [out[0] * (Math.sin(tilt) * L * t + bow * L * t * t) + Math.sin(t * 5 + wob) * L * 0.012, Math.cos(tilt) * L * t * (1 - (plan === 'leaner' ? 0.18 * t * t : 0)), out[2] * (Math.sin(tilt) * L * t + bow * L * t * t) + Math.cos(t * 4 + wob) * L * 0.012])
    const joints = [], R = t => r0 * (1 - t * 0.85) * (1 + 0.8 * Math.exp(-t * 16))
    const bark = (t, a, p) => {
      const ln = noise(Math.cos(a) * 1.6 + o + k * 7, p[1] / r0 * 2.2, Math.sin(a) * 1.6), dash = smooth(0.38, 0.62, ln) * smooth(0.02, 0.1, t), sole = 1 - smooth(0.02, 0.14, t) + smooth(0.05, 0.5, noise(a * 2 + o, p[1] / r0 * 0.7, 3)) * (1 - smooth(0.05, 0.3, t)) * 0.6
      let chev = 0; for (const j of joints) { const dy = (p[1] - j.y) / j.r, da = Math.atan2(Math.sin(a - j.a), Math.cos(a - j.a)) * R(t) / j.r; if (dy < 0.3 && dy > -3) chev = Math.max(chev, smooth(0.32, 0.08, Math.abs(dy + 0.9 + Math.abs(da) * 0.65 - 0.4)) * smooth(2.6, 1.6, Math.abs(da))) }
      const c = white.map((x, i) => mix(mix(x, CHAR[i], clamp(dash * 0.85 + sole * 0.9)), CHAR[i] * 0.6, chev))
      return c
    }
    const glowAt = (t, a, p) => { let chev = 0; for (const j of joints) { const dy = (p[1] - j.y) / j.r, da = Math.atan2(Math.sin(a - j.a), Math.cos(a - j.a)) * R(t) / j.r; if (dy < 0.3 && dy > -3) chev = Math.max(chev, smooth(0.14, 0.02, Math.abs(dy + 0.9 + Math.abs(da) * 0.65 - 0.4)) * smooth(2.4, 1.4, Math.abs(da))) } return [pal.glow, chev * 0.9 * ctx.lit] }
    // Branches first, so the trunk knows where to put its chevrons.
    const nb = Math.round(g.boughs * (k ? 0.75 : 1)), bs = []
    for (let i = 0; i < nb; i++) { const t = mix(g.clear, 0.94, (i + rng.range(0.2, 0.8)) / nb), ba = a + i * GOLDEN * 1.5 + rng.range(-0.3, 0.3), p = axis(t); joints.push({ y: p[1], a: Math.atan2(Math.sin(ba), Math.cos(ba)), r: R(t), t }); bs.push({ t, ba }) }
    const trunk = wood(ctx, m, line(ctx.k(44, 16), axis), R, { sides: 16, bind: t => [t * 0.9, k * 0.21], skin: [0.25, 0.3], color: bark, glow: glowAt })
    // Root flares: short, white turning charcoal, sinking into the ground.
    for (let i = 0, nr = rng.int(4, 6); i < nr; i++) { const ra = a + i / nr * TAU + rng.range(-0.3, 0.3), dir = [Math.cos(ra), 0, Math.sin(ra)], rl = r0 * rng.range(3, 6); wood(ctx, m, line(ctx.k(8, 5), t => add(b0, [dir[0] * (r0 * 0.5 + rl * t), r0 * 1.6 * (1 - t) ** 2, dir[2] * (r0 * 0.5 + rl * t)])), t => r0 * 0.45 * (1 - t * 0.8), { sides: 7, cap: 'point', bind: () => [0, 0], skin: [0.25, 0.3], color: t => white.map((x, c) => mix(x, CHAR[c], 0.4 + t * 0.5)) }) }
    // Peeling ribbons: crowded at mid height, where the bark is thinnest.
    const np = ctx.count(Math.round(g.peel * (k ? 0.6 : 1)))
    for (let i = 0; i < np; i++) { const t = mix(0.06, g.clear + 0.12, rng.next() ** 0.8), q = trunk.out(t, rng.range(0, TAU)), len = H * g.peelLength * rng.range(0.55, 1.25) * (1.2 - t * 0.5); peel(ctx, m, q, len, R(t) * rng.range(1.1, 2), i * 0.137 + k * 0.3, { outer, inner }) }
    for (const { t, ba } of bs) {
      const q = trunk.at(t), d0 = norm(add(mul(q.dir, 0.55), mul([Math.cos(ba), 0, Math.sin(ba)], 0.85))), l = H * g.reach * (1.15 - t * 0.7) * rng.range(0.8, 1.15), rb = q.r * 0.48, ph = q.phase + t * 0.3
      const pts = walk(mad(q.p, d0, -q.r * 0.3), d0, l, ctx.k(12, 6), (e, s) => add(steer(e, UP, 0.05 - s * 0.12 * g.weep), mul(rng.dir(), 0.06)))
      const br = wood(ctx, m, pts, s => rb * (1 - s * 0.8) * (1 + 0.5 * Math.exp(-s * 10)), { sides: 8, bind: s => [q.flex + s * 0.35, ph], skin: [0.25, 0.3], color: (s, a, p) => white.map((x, i) => mix(x, CHAR[i], s * 0.75 + smooth(0.45, 0.62, noise(a + o, p[1] / rb, 1)) * 0.6 * (1 - s))) })
      if (rng.chance(0.5)) { const s = rng.range(0.1, 0.4), w = br.out(s, rng.range(0, TAU)); peel(ctx, m, w, H * g.peelLength * 0.6, rb * 1.4, ph + 0.5, { outer, inner }) }
      const limbs = [{ br, l }]
      for (let f = 0, nf = rng.int(1, 3); f < nf; f++) { const s = rng.range(0.3, 0.7), w = br.at(s), d = norm(add(around(w.dir, rng.range(0, TAU)), mul(w.dir, 0.9))), ll = l * rng.range(0.4, 0.6); limbs.push({ br: wood(ctx, m, walk(w.p, d, ll, ctx.k(8, 5), (e, u) => steer(e, DOWN, 0.04 + u * 0.08 * g.weep)), u => w.r * 0.7 * (1 - u * 0.75), { sides: 6, bind: u => [w.flex + u * 0.25, ph], skin: [0.25, 0.3], color: (u, a, p) => white.map((x, i) => mix(x, CHAR[i], 0.45 + u * 0.4)) }), l: ll }) }
      for (const { br: b, l: ll } of limbs) twiggy.push({ b, want: g.twigs * ll / H * 14 + 1, ph })
    }
  }
  // Catkins last, shared out under one budget so a big clump costs no more than a lone tree.
  const want = twiggy.reduce((a, q) => a + q.want, 0), share = Math.min(1, ctx.count(310) / want)
  for (const { b, want: w0, ph } of twiggy) { const nt = Math.max(1, Math.round(w0 * share)); for (let j = 0; j < nt; j++) { const s = mix(0.25, 1, (j + rng.next()) / nt), w = b.at(s), side = norm(cross(w.dir, UP)), d = norm(add(add(w.dir, mul(side, rng.range(-1, 1))), [0, -0.1, 0])); catkin(ctx, m, w, d, H * rng.range(0.06, 0.12) * g.twigLength, ph + j * 0.09, cat) } }
  m.at()
}

/** One egg sac on frame f, radius r: clear skin with faint veins, a calyx gripping it at the stalk, a grub or a clutch of seeds inside. A and a0 carry on the stalk's swing. */
function eggsac(ctx, m, f, r, { A, a0, ph, inside, long }) {
  const { pal, rng } = ctx, k = (1 - a0) / (2 + long), ribs = rng.int(5, 8), lobes = rng.int(4, 6), tw = rng.range(-1, 1)
  m.at(f, r).root([0, -1, 0], [0, 1, 0]); m.held = true
  const along = y => a0 + (y + 1) * k * 0.98
  // Whatever is inside hangs on a fine lit cord from the foot of the sac, where the stalk comes in, so nothing floats loose in it.
  // Seeds are strung along one cord, one after another.
  const cord = (pts, r = 0.045) => { tube(m, [[0, -1.05, 0], [pts[0][0] * 0.35, mix(-1.05, pts[0][1], 0.5), pts[0][2] * 0.35], ...pts], { sides: 3, cap: 'point', radius: t => r * (1.3 - t * 0.5) * Math.min(1, t * 6), paint: (t, a, p) => m.flex(A, along(p[1]), ph).skin(0.6, 0.6).ink(pal.threadAt(0.3 + t * 0.5)).glow(pal.glow, (0.2 + t * 0.4) * ctx.lit) }) }
  if (inside === 'grub') { // curled, segmented, lit at the head
    const turn = rng.range(1.2, 2), pts = Array.from({ length: 16 }, (_, i) => { const t = i / 15, a = t * turn * Math.PI + tw; return [Math.cos(a) * 0.38, (t - 0.5) * 0.5 * long + 0.15, Math.sin(a) * 0.38] })
    cord([pts[15]], 0.05)
    tube(m, pts, { sides: ctx.sides(7), radius: t => (0.2 - t * 0.1) * (0.82 + 0.18 * Math.abs(Math.sin(t * 24))), paint: (t, a, p) => m.flex(A + 0.15, along(p[1]), ph + 0.3).skin(0.75, 0.8).ink(pal.nubAt(0.15 + t * 0.7)).glow(t < 0.15 ? pal.glow2 : pal.glow, (t < 0.15 ? 0.95 : 0.25 + 0.3 * Math.abs(Math.sin(t * 24))) * ctx.lit) })
  } else if (inside === 'seeds') for (let i = 0, seeds = Array.from({ length: 5 }, (_, i) => { const a = i * GOLDEN; return [Math.cos(a) * 0.32 * Math.sqrt(i / 5), -0.35 + i * 0.22 * long, Math.sin(a) * 0.32 * Math.sqrt(i / 5)] }); i < 5; i++) { const q = seeds[i]; if (!i) cord(seeds.map(p => add(p, [0, 0.12, 0])), 0.035); turned(m, q, [0, 1, 0], 0.17, PROFILES.ball, { sides: ctx.sides(7), paint: v => m.flex(A, along(q[1]), ph).skin(0.7, 0.9).ink(pal.tip).glow(pal.glow2, (0.5 + v * 0.45) * ctx.lit) }) }
  else { cord([[0, -0.2, 0]]); turned(m, [0, -0.3, 0], [0, 1, 0], 0.36, PROFILES.ball, { sides: ctx.sides(8), paint: v => m.flex(A, along(-0.3 + v * 0.7), ph).skin(0.8, 0.9).ink(pal.tip).glow(pal.glow2, (0.55 + v * 0.4) * ctx.lit) }) }
  const rad = v => Math.sin(Math.PI * Math.min(1, 0.04 + v * 0.96)) ** 0.75 * (0.92 + 0.12 * v), Y = v => -1 + v * (2 + long)
  surface(m, ctx.k(16, 9), ctx.k(10, 6), (u, v) => { const a = u * TAU, q = rad(v) * (1 + 0.03 * Math.sin(a * ribs + v * 4)); return [Math.cos(a) * q, Y(v), Math.sin(a) * q] }, { loop: true, glass: true, paint: (u, v, p) => { const vein = Math.abs(Math.cos(u * TAU * ribs / 2 + Math.sin(v * 5 + tw) * 0.6)) ** 24 * Math.sin(Math.PI * v); m.flex(A, along(p[1]), ph).skin(0.8 - vein * 0.4, 1, 0.3).ink(pal.backAt(0.3 + v * 0.45)).glow(pal.glow, (vein * 0.45 + smooth(0.9, 1, v) * 0.5) * ctx.lit) } })
  // The calyx: leathery lobes that cup the bottom of the sac.
  surface(m, ctx.k(lobes * 6, 12), 4, (u, v) => { const a = u * TAU, lob = Math.abs(Math.cos(a * lobes / 2)) ** 0.7, h = v * 0.75 * (0.35 + 0.65 * lob), q = rad(h / (2 + long) + 0.001) * 1.06 + 0.02; return [Math.cos(a) * q, Y(0) + h * (2 + long) * 0.42, Math.sin(a) * q] }, { loop: true, paint: (u, v, p) => m.flex(A, along(p[1]), ph).skin(0.3, 0.5).ink(pal.stemAt(0.55 + v * 0.35), 0.6 + 0.4 * v).glow() })
  m.held = false; m.at()
}

/** Broodoaks: a short, gnarled, melted trunk, limbs thrown wide, and a dome of egg sacs where the leaves should be. */
export function broodoak(ctx, m) {
  const { rng, g, pal, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ spreading: 3, round: 2, ancient: 2, leaning: 1.2 })), G = new Grower(rng), r0 = H * g.girth, o = rng.range(0, 99), lean = plan === 'leaning' ? rng.range(0.12, 0.22) : rng.range(0, 0.08), la = rng.range(0, TAU)
  const trunk = G.limb([0, 0, 0], [Math.cos(la) * Math.sin(lean), Math.cos(lean), Math.sin(la) * Math.sin(lean)], H * g.bole, { r0, r1: r0 * 0.8, steps: 8, wander: 0.5, flare: 1.2, tip: false })
  const e = trunk.nodes[trunk.nodes.length - 1], n = Math.round(g.limbs), a0 = rng.range(0, TAU), wide = { spreading: 1.25, round: 0.85, ancient: 1.05, leaning: 1 }[plan]
  const fork = (from, d, L, r, level) => {
    const last = level >= 4, b = G.limb(from.p, d, L, { r0: r, r1: r * (last ? 0.35 : 0.62), steps: last ? 4 : level > 1 ? 6 : 9, wander: g.gnarl * (level > 2 ? 0.7 : 1.2), rise: level === 1 ? 0.05 : 0.4 + level * 0.1, depth: level, from, tip: last })
    if (last) return
    const end = b.nodes[b.nodes.length - 1], k = level === 3 ? 2 : rng.int(2, 3)
    for (let i = 0; i < k; i++) { const s = around(b.dir, rng.range(0, TAU)), side = i === 0 && level < 3, q = side ? G.at(b, rng.range(0.4, 0.7)) : end, dd = norm(add(add(mul(b.dir, 0.85), mul(s, 0.7)), [0, 0.35 + level * 0.1, 0])); fork(q, dd, L * rng.range(0.55, 0.72), (side ? q.r : r * 0.62) * 0.85, level + 1) }
  }
  for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.3, 0.3), tilt = rng.range(0.95, 1.3) * (plan === 'round' ? 0.7 : 1), d = [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]; fork(e, d, H * 0.36 * wide * rng.range(0.8, 1.15), r0 * 0.52, 1) }
  const sk = G.done(), heavy = { limbs: sk.limbs.filter(l => l.depth <= 1), tips: [] }, fine = sk.limbs.filter(l => l.depth > 1)
  // The heavy wood is one melted body: burrs, folds and deep furrows.
  const field = limbField(heavy, { blend: 1, shape: (d, x, y, z) => d - r0 * 0.12 * smooth(0.25, 0.7, noise(x / r0 * 1.2 + o, y / r0 * 1.2, z / r0 * 1.2)) + r0 * 0.05 * fbm(x / r0 * 3 + o, y / r0 * 0.8, z / r0 * 3, 2) })
  stock.roots(ctx, m, sk)
  implicit(m.at(), { min: field.min, max: field.max, cell: r0 / (ctx.detail > 0.75 ? 6.5 : ctx.detail > 0.3 ? 4.5 : 3), near: field.near, write(x, y, z, nx, ny, nz) {
    const w = field.where(x, y, z), p = [x, y, z], fur = Math.abs(fbm(x / r0 * 3.5 + o, y / r0 * 0.9, z / r0 * 3.5, 3)), deep = smooth(0.08, 0, fur), c = ctx.mark(pal.stemAt(w.t * 0.9), p, w.t)
    m.skin(0.2, 0.3).root(w.axis, [0, 1, 0], false).bind(w.flex, w.phase).flex(0).ink(c.map((v, i) => mix(v * (0.8 + 0.4 * smooth(0.1, 0.3, fur)), pal.base[i] * 0.5, deep * 0.8)), ctx.ground(p) * (1 - deep * 0.4)).glow(pal.glow, deep * (ctx.veins ? 0.5 : 0.2) * ctx.lit)
  } })
  m.skin(0.2, 0.3); for (const l of fine) limbTube(ctx, m, l, { sides: 7, color: (t, T, a, p) => pal.stemAt(T * 0.9) })
  // The brood: a bunch of sacs at every twig end, packed so they never pass through each other.
  const placed = [], tips = sk.tips, want = ctx.count(Math.round(g.brood)), per = Math.max(2, Math.ceil(want / tips.length)) + 2, Rs = H * g.sacSize, kind = ctx.once('inside', r => r.pick(['grub', 'seeds', 'yolk']))
  tips.forEach((tp, ti) => {
    if (plan === 'ancient' && rng.chance(0.25)) return
    const ph = tp.phase + ti * 0.07
    for (let i = 0; i < per && placed.length < want * (ti + 1) / tips.length + 2; i++) {
      let best = null
      for (let tries = 0; tries < 14 && !best; tries++) { const d = norm(add(add(mul(tp.dir, 0.4), rng.dir()), [0, 0.15, 0])), r = Rs * rng.range(0.6, 1.15) * (1 - tries * 0.03), sl = Rs * rng.range(0.3, 1.4), c = mad(tp.p, d, sl + r); if (c[1] > r && placed.every(q => Math.hypot(q.c[0] - c[0], q.c[1] - c[1], q.c[2] - c[2]) > (q.r + r) * 0.95)) best = { c, r, d, sl } }
      if (!best) continue
      placed.push(best)
      const { c, r, d, sl } = best, long = rng.range(0.15, 0.6), tot = sl + r * (2 + long), A = tot * 0.3, base = mad(c, d, -r), mid = add(mad(tp.p, d, sl * 0.5), [0, -sl * 0.15, 0])
      m.at().bind(tp.flex, tp.phase); tube(m, [tp.p, mid, base], { sides: 4, radius: t => r * 0.11 * (1.2 - t * 0.5), paint: t => m.flex(A, t * sl / tot, ph).skin(0.3, 0.5).ink(pal.stemAt(0.75 + t * 0.2)).glow() })
      eggsac(ctx, m, frame(mad(c, d, r * 0.0), d), r, { A: A / r, a0: sl / tot, ph, long, inside: rng.chance(g.alive) ? kind : 'yolk' })
    }
  })
  m.at()
}

/** A strip of shed bark hanging in a loose spiral from q: weathered outside, fresh and lit inside, edges glowing. Some reach the ground and coil there. */
function shed(ctx, m, q, L, W, ph, { old, fresh }) {
  const { rng, pal } = ctx, turns = rng.range(1.5, 4.5) * rng.sign(), rad = W * rng.range(0.8, 1.8), N = ctx.k(30, 12), a0 = rng.range(0, TAU), top = q.n ? mad(q.p, q.n, rad * 1.3) : mad(q.p, DOWN, q.r * 0.7), floor = rng.chance(0.35)
  const pts = line(N, t => { const a = a0 + t * turns * TAU, r = rad * smooth(0, 0.15, t) * (1 + 0.5 * t); let y = top[1] - L * t; if (floor && y < W) y = W * 0.5 + Math.max(0, y) * 0.1; return [top[0] + Math.cos(a) * r + ctx.drift[0] * L * 0.08 * t, y, top[2] + Math.sin(a) * r + ctx.drift[2] * L * 0.08 * t] })
  const side = t => { const a = a0 + t * turns * TAU; return [Math.cos(a), 0, Math.sin(a)] }
  m.at().bind(q.flex, q.phase).root(q.p, DOWN); m.held = true
  strip(ctx, m, pts, side(0), t => W * (1 - t * 0.5) * (0.6 + 0.4 * smooth(0, 0.08, t)), { twist: turns * TAU, flat: 0.1, paint: (t, a) => { const out = Math.sin(a) > 0, edge = Math.abs(Math.cos(a)) ** 10; m.flex(floor ? L * 0.08 * (1 - t) : L * 0.3, floor ? t * 0.5 : t, ph).skin(out ? 0.3 : 0.7, out ? 0.4 : 0.8, out ? 0 : 0.3).ink(out ? old(t) : fresh(t), 0.6 + 0.4 * (1 - t)).glow(pal.glow, (edge * 0.6 + (out ? 0 : 0.25)) * ctx.lit) } })
  m.held = false
}

/** A clump of sickle leaves hanging edge-on from a twig end, glossy, with a lit midrib. */
function sickles(ctx, m, q, n, L, ph) {
  const { rng, pal } = ctx
  m.at().bind(q.flex, q.phase)
  for (let i = 0; i < n; i++) {
    const a = i * GOLDEN + ph * 7, out = [Math.cos(a), 0, Math.sin(a)], d = norm(add(mul(out, 0.45), [0, -1, 0])), l = L * rng.range(0.7, 1.2), side = norm(cross(d, out)), curve = rng.range(0.15, 0.35) * rng.sign(), w = l * rng.range(0.08, 0.13), p0 = mad(q.p, out, l * 0.05), tone = rng.range(-0.1, 0.1)
    m.root(q.p, d, true)
    surface(m, 2, ctx.k(7, 4), (u, v) => { const x = (u - 0.5) * 2, c = curve * Math.sin(v * Math.PI * 0.8) * l, wd = w * Math.sin(Math.PI * Math.min(1, 0.08 + v * 0.95)) ** 0.8; return add(add(mad(p0, d, l * v), mul(out, c + Math.abs(x) * wd * 0.15)), mul(side, x * wd)) }, { thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2, mid = 1 - smooth(0, 0.2, x); m.flex(l * 0.25 + L * 0.1, v * 0.8 + 0.2, ph + i * 0.03).skin(0.55, 0.85, 0.15).ink(pal.leafAt(clamp(0.2 + tone + v * 0.45)), 0.65 + 0.35 * v).glow(pal.glow, mid * 0.35 * ctx.lit) } })
  }
}

/** Ribbongums: crooked stems from one knobbed foot, streaked in spiralling colours, shedding long glowing strips; sickle leaves in clumps. */
export function ribbongum(ctx, m) {
  const { rng, g, pal, height: H } = ctx, n = Math.round(g.stems), r0 = H * g.girth, o = rng.range(0, 99), tw = g.twist * rng.sign()
  const band = ramp([pal.stem, tune(pal.disc, -0.05, 1.3), pal.top, tune(pal.glow, -0.1, 0.9), tune(pal.throat, 0.05, 1.2), pal.rim, pal.stem]), streak = (a, p, t) => band(((a / TAU * 3 + t * tw + noise(p[0] / r0 * 0.6 + o, p[1] / r0 * 0.35, p[2] / r0 * 0.6) * 0.8) % 1 + 1) % 1)
  const knob = rng.range(1.6, 2.4) * r0
  // The lignotuber: a knobbed swelling the stems rise from.
  wood(ctx, m, line(ctx.k(10, 6), t => [Math.sin(t * 3 + o) * r0 * 0.2, t * knob * 0.9, 0]), t => knob * (1 - t * 0.55) * (1 + 0.12 * Math.sin(t * 9 + o)), { sides: 18, section: (a, t) => 1 + 0.18 * Math.max(0, Math.sin(a * 5 + o)) * Math.sin(Math.PI * t), bind: () => [0, 0], skin: [0.25, 0.35], color: (t, a, p) => pal.stemAt(0.05 + t * 0.2) })
  const twigs = []
  for (let k = 0; k < n; k++) {
    const a = k / n * TAU + rng.range(-0.4, 0.4), out = [Math.cos(a), 0, Math.sin(a)], tilt = n > 1 ? rng.range(0.2, 0.55) : rng.range(0.05, 0.2), L = H * (k ? rng.range(0.65, 0.92) : 0.95), b0 = [out[0] * knob * 0.4, knob * 0.6, out[2] * knob * 0.4], kinks = rng.int(3, 5)
    // Crooked: straight runs with kinks between them.
    const P = [b0]; let p = b0, d = norm(add(mul(out, Math.sin(tilt)), [0, Math.cos(tilt), 0]))
    for (let s = 0; s < kinks; s++) { p = mad(p, d, L / kinks); P.push(p); d = norm(add(add(d, mul(around(d, rng.range(0, TAU)), rng.range(0.35, 0.7))), [0, 0.22, 0])) }
    const pts = curve(P, ctx.k(36, 14)), R = t => r0 * (k ? 0.75 : 1) * (1 - t * 0.7) * (1 + 0.6 * Math.exp(-t * 10))
    const stem = wood(ctx, m, pts, R, { sides: 14, bind: t => [t * 0.85, k * 0.23], skin: [0.25, 0.75, 0.25], color: (t, a, p) => streak(a, p, t), glow: (t, a, p) => [pal.glow, smooth(0.035, 0, Math.abs(((a / TAU * 2 + t * tw) % 0.5 + 0.5) % 0.5 - 0.25) - 0.22) * 0.3 * ctx.lit] })
    // Boughs from the top half, each forking once into twigs that carry the leaf clumps.
    for (let b = 0, nb = rng.int(4, 7); b < nb; b++) {
      const t = mix(0.4, 0.95, (b + rng.next()) / nb), q = stem.at(t), d2 = norm(add(add(mul(q.dir, 0.5), mul(around(q.dir, rng.range(0, TAU)), 0.85)), [0, 0.1, 0])), l = H * g.reach * (1.2 - t * 0.5) * rng.range(0.8, 1.2), ph = q.phase + b * 0.11
      const bw = wood(ctx, m, walk(q.p, d2, l, ctx.k(10, 5), (e, s) => add(steer(e, UP, 0.08), mul(rng.dir(), 0.12))), s => q.r * 0.55 * (1 - s * 0.7), { sides: 8, bind: s => [q.flex + s * 0.3, ph], skin: [0.25, 0.75, 0.25], color: (s, a, p) => streak(a, p, t + s * 0.3) })
      for (let f = 0, nf = rng.int(4, 7); f < nf; f++) { const s = mix(0.3, 1, f / Math.max(1, nf - 1)), w = bw.at(s), td = norm(add(around(w.dir, rng.range(0, TAU)), mul(w.dir, 0.6))), tl = l * rng.range(0.2, 0.35), tp = mad(mad(w.p, td, tl), UP, tl * 0.2); wood(ctx, m, [w.p, mad(w.p, td, tl * 0.5), tp], s2 => w.r * 0.5 * (1 - s2 * 0.6), { sides: 5, bind: s2 => [w.flex + s2 * 0.15, ph], skin: [0.25, 0.6], color: () => pal.stemAt(0.7) }); twigs.push({ q: { ...w, p: tp, flex: w.flex + 0.15 }, ph: ph + f * 0.05 }) }
      if (rng.chance(g.shed)) { const s = rng.range(0.05, 0.4), w = bw.at(s); shed(ctx, m, w, Math.min(w.p[1] * 0.98, H * g.ribbon * rng.range(0.6, 1.3)), w.r * 2.2, ph + 0.4, { old: s2 => pal.stemAt(0.3 + s2 * 0.3).map(c => c * 0.8), fresh: s2 => band((s2 * 0.8 + b * 0.27) % 1) }) }
    }
    // Strips hanging off the stem itself.
    for (let i = 0, ns = Math.round(g.shed * 5); i < ns; i++) { const t = rng.range(0.25, 0.85), w = stem.out(t, rng.range(0, TAU), 0.9); shed(ctx, m, w, Math.min(w.p[1] * 0.98, H * g.ribbon * rng.range(0.5, 1.1)), R(t) * 1.6, k * 0.23 + i * 0.13, { old: s2 => pal.stemAt(0.3 + s2 * 0.3).map(c => c * 0.8), fresh: s2 => band((s2 + i * 0.31) % 1) }) }
  }
  const per = Math.max(Math.min(9, ctx.count(9)), Math.round(ctx.count(Math.round(g.leaves)) / twigs.length)), Ls = H * g.leafSize
  for (const { q, ph } of twigs) sickles(ctx, m, q, per, Ls, ph)
  m.at()
}
