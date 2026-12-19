// Trunkfruits and catkinwoods: two trees that put their life somewhere unusual. One bears straight off a swollen trunk; the other hangs
// thousands of tassels from fine weeping twigs, and each tassel pours a thin stream of lit dust.
import { add, clamp, cross, curve, dot, frame, GOLDEN, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from './stems.js'
import { ride } from './ride.js'
import { arcPts, blade, limbOf, mixc, shade, stemTube } from './orders2.js'

const UP = [0, 1, 0], DOWN = [0, -1, 0]
const out = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]

// ---------- Trunkfruit ----------
export const fruitLook = r => ({ kind: r.weighted({ pod: 3, jack: 3, ball: 2 }), ribs: r.int(8, 12), studs: r.range(9, 15), buttress: r.int(3, 6), swell: r.range(0.3, 0.9), flowers: r.range(0.5, 1), leaf: r.range(0.8, 1.2) })

/** A great fruit hanging along +y of F: a ridged pod, a studded jack, or a smooth cannonball with a lit seam. */
function fruit(ctx, m, F, L, kind, o, ph, tone) {
  const pal = ctx.pal, seed = ctx.rng.range(0, 99), nu = ctx.k(kind === 'jack' ? 44 : 34, 12), nv = ctx.k(kind === 'jack' ? 30 : 22, 8)
  const prof = { pod: s => 0.2 * Math.sin(Math.PI * s) ** 0.8 * (1 + 0.25 * (s - 0.4)), jack: s => 0.34 * Math.sin(Math.PI * clamp(s * 0.98 + 0.01)) ** 0.42, ball: s => 0.5 * Math.sin(Math.PI * s) }[kind], len = { pod: 1.25, jack: 1, ball: 1 }[kind]
  const stud = p => kind === 'jack' ? smooth(0.55, 0, cells(p[0] * o.studs + seed, p[1] * o.studs, p[2] * o.studs)[0]) : 0
  const pos = (u, v) => { const a = u * TAU, rib = kind === 'pod' ? 1 - 0.2 * (1 - Math.abs(Math.sin(a * o.ribs / 2)) ** 0.45) * Math.sin(Math.PI * v) ** 0.6 + 0.05 * smooth(0.3, 0.05, cells(Math.cos(a) * 3 + seed, v * 9, Math.sin(a) * 3)[0]) : 1, r = prof(v) * rib, q = [Math.cos(a) * r, v * len, Math.sin(a) * r]; const k = stud(q) * Math.sin(Math.PI * v) ** 0.5; return k ? [q[0] * (1 + k * 0.16), q[1], q[2] * (1 + k * 0.16)] : q }
  m.at(F, L)
  surface(m, nu, nv, pos, { loop: true, paint: (u, v, p) => {
    const a = u * TAU, n = fbm(p[0] * 4 + seed, p[1] * 4, p[2] * 4, 3), k = stud(p), ridge = kind === 'pod' ? Math.abs(Math.sin(a * o.ribs / 2)) ** 3 : 0, seam = kind === 'ball' ? Math.exp(-(Math.cos(a) ** 2) * 60) : 0
    let c = mixc(pal.backAt(clamp(0.2 + tone + v * 0.3 + n * 0.3)), pal.discAt(0.5 + n * 0.3), 0.45 + ridge * 0.3); c = mixc(c, pal.tip, k * 0.55); c = mixc(c, pal.stemAt(0.3), smooth(0.1, 0, v) * 0.7)
    m.flex(0.05, v, ph).skin(0.3, 0.7, 0.05).ink(ctx.mark(c, m.world(p), 0.6), 0.6 + 0.4 * smooth(-0.2, 0.2, p[0])).glow(pal.glow, (seam * 0.9 + ridge * 0.15 + k * 0.1) * ctx.lit)
  } })
  m.at()
}

/** A cushion on the bark: a knob that sends out a cluster of small star flowers, lit in the middle. */
function cushion(ctx, m, p, n, s, o, ph) {
  const pal = ctx.pal, rng = ctx.rng, k = rng.int(3, 7)
  // The knob is bark and the flower stalks are stems: they swell with the trunk and never stretch away from the flowers they hold.
  m.at().root(p, n, false).held = true; turned(m, mad(p, n, -s * 0.3), n, s * 0.5, [[1.3, 0], [1.2, 0.5], [0.8, 0.9], [0, 1.1]], { sides: ctx.sides(7), paint: () => m.flex(0).skin(0.2, 0.4).ink(pal.stemAt(0.3), 0.7).glow() }); m.held = false
  for (let i = 0; i < k; i++) {
    const d = norm(add(n, mul(rng.dir(), 0.8))), e = mad(p, d, s * rng.range(0.8, 1.6)), pp = ph + i * 0.1
    stemTube(m, [p, mad(mad(p, d, s * 0.5), DOWN, s * 0.15), e], { sides: 3, cap: 'none', radius: () => s * 0.05, paint: t => m.flex(s * 0.4, t * 0.5, pp).ink(pal.stemAt(0.8)).glow() })
    const F = frame(e, d), R = s * 0.55; m.at(F, R)
    for (let j = 0; j < 5; j++) { const a = j / 5 * TAU; surface(m, 4, 4, (u, v) => { const b = a + (u - 0.5) * 0.9 * (1 - v * 0.6), r = 0.15 + v; return [Math.cos(b) * r, 0.3 * v * v + 0.1, Math.sin(b) * r] }, { thin: true, paint: (u, v) => m.flex(0.3, 0.5 + v * 0.5, pp).skin(0.8, 0.4).ink(pal.discAt(0.3 + v * 0.7)).glow(pal.glow, (1 - v) * 0.3 * ctx.lit) }) }
    turned(m, [0, 0.05, 0], [0, 1, 0], 0.12, PROFILES.ball, { sides: 5, paint: () => m.flex(0.3, 0.6, pp).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) })
    m.at()
  }
}

export function trunkfruit(ctx, m) {
  const { rng, g, pal, height: H } = ctx, o = ctx.once('fruit', fruitLook), plan = ctx.once('plan', r => r.weighted({ barrel: 3, pillar: 3, cords: 2, forked: 2 })), a0 = rng.range(0, TAU), seed = rng.range(0, 99)
  const G = new Grower(rng.fork('form')), R = H * g.girth, top = H * (plan === 'pillar' ? 0.78 : plan === 'barrel' ? 0.5 : 0.42)
  const sw = plan === 'barrel' ? o.swell * 1.6 : plan === 'pillar' ? o.swell * 0.4 : o.swell
  const radius = t => R * (1 + sw * Math.sin(Math.PI * clamp(t * 0.95 + 0.05)) ** 1.4 * (plan === 'barrel' ? 1 : 0.8)) * (1 - 0.35 * t)
  // The trunk: written by hand so it can swell like a cask and flare into buttresses.
  const lean = out(rng.range(0, TAU), g.lean * 0.25), nt = 16, tp = Array.from({ length: nt + 1 }, (_, i) => { const t = i / nt; return add(mul(lean, top * t), [Math.sin(t * 4 + seed) * R * 0.15, 0, Math.cos(t * 3 + seed) * R * 0.15]) }), tl = limbOf(tp, { r0: 1, r1: 1, f0: 0, f1: 0.3 })
  tl.nodes.forEach((q, i) => { q.r = radius(i / nt) })
  m.skin(0.15, 0.35)
  limbTube(ctx, m, tl, { sides: 34, dense: 3, section: (a, t) => (1 + 0.5 * Math.abs(Math.cos(a * o.buttress / 2 + seed)) ** 4 * Math.exp(-t * 9)) * (1 - 0.1 * Math.abs(Math.sin(a * 13 + noise(t * 9, a, seed) * 3)) ** 0.3), color: (t, T, a, p) => { const f = Math.abs(Math.sin(a * 13 + noise(t * 9, a, seed) * 3)) ** 0.3; return shade(mixc(pal.stemAt(0.1 + t * 0.4), pal.rim, smooth(0.3, 0.12, cells(p[0] * 30 / H, p[1] * 12 / H, p[2] * 30 / H)[0]) * 0.25), 0.4 + 0.6 * f) } })
  // A short crown: thick limbs, thinner branches, leaves hung in rosettes at the ends.
  const e = tp[nt], er = radius(1), n = plan === 'forked' ? rng.int(2, 3) : rng.int(3, 5)
  for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, b = G.limb(e, out(a, plan === 'forked' ? 0.45 : rng.range(0.7, 1.1)), H * (plan === 'forked' ? 0.4 : 0.3) * rng.range(0.8, 1.15), { r0: er * 0.6, r1: er * 0.25, steps: 8, wander: 0.4, rise: plan === 'pillar' ? -0.3 : 0.15, depth: 1 }); b.base = true; for (let k = 0, kk = rng.int(3, 4); k < kk; k++) { const q = G.at(b, rng.range(0.4, 0.92)); G.limb(q.p, norm(add(q.dir, add(mul(rng.dir(), 0.8), [0, 0.2, 0]))), H * rng.range(0.14, 0.24), { r0: q.r * 0.65, r1: q.r * 0.25, steps: 6, wander: 0.5, rise: 0.1, depth: 2, from: q }) } }
  const sk = G.done(); sk.limbs.forEach(l => l.nodes.forEach(q => { q.flex = 0.3 + q.flex * 0.7; q.t = 0.5 + q.t * 0.5 })); sk.tips.forEach(t => { t.flex = t.node.flex })
  m.skin(0.2, 0.4); for (const l of sk.limbs) limbTube(ctx, m, l, { sides: l.depth > 1 ? 7 : 12, section: a => 1 + 0.06 * Math.cos(a * 7) })
  const lshape = r => ({ w: r.range(0.17, 0.28), droop: r.range(0.9, 1.7) }), ls = ctx.once('leaf', lshape)
  for (const t of sk.tips) for (let k = 0, kk = rng.int(7, 11); k < kk; k++) {
    const a = k * GOLDEN + rng.range(-0.2, 0.2), d = norm(add(mul(t.dir, 0.4), out(a, rng.range(0.7, 1.5)))), L = H * g.leafSize * o.leaf * rng.range(0.8, 1.15), side = norm(cross(d, UP)), pts = arcPts(t.p, d, L, ctx.k(10, 5), { axis: side, turn: -ls.droop })
    m.at().root(t.p, d).bind(t.flex, t.phase); blade(ctx, m, pts, norm(add(UP, mul(d, -0.3))), v => L * ls.w * Math.sin(Math.PI * Math.min(1, v * 0.97 + 0.03)) ** 0.8 * (1 - 0.2 * v), { ruffle: 0.04, cup: -0.15, veins: 9, flex: L * 0.2, phase: t.phase + k * 0.05, glow: 0.35 })
  }
  // On the trunk itself: fruit, flower cushions, and for some, cords hung with balls.
  const at = (t, a) => { const f = t * nt, i = Math.min(nt - 1, Math.floor(f)), c = add(tp[i], mul(sub(tp[i + 1], tp[i]), f - i)), n = [Math.cos(a), 0, Math.sin(a)], r = radius(t) * (1 + 0.5 * Math.abs(Math.cos(a * o.buttress / 2 + seed)) ** 4 * Math.exp(-t * 9)); return { p: mad(c, n, r * 0.92), n, t } }
  const nf = Math.round(g.fruits), nc = ctx.count(Math.round(18 * o.flowers))
  for (let i = 0; i < nc; i++) { const s = at(mix(0.15, 0.95, rng.next()), rng.range(0, TAU)); m.bind(s.t * 0.3, 0); cushion(ctx, m, s.p, s.n, H * 0.022, o, i / nc) }
  if (plan === 'cords') {
    for (let i = 0, k = rng.int(5, 9); i < k; i++) {
      const s = at(rng.range(0.25, 0.75), a0 + i * GOLDEN), Lc = s.p[1] * rng.range(0.7, 0.95), pts = arcPts(s.p, norm(add(s.n, [0, -0.3, 0])), Lc, ctx.k(24, 10), { goal: DOWN, pull: 3, wob: 0.12, q: i * 3 }), ph = i / k
      m.at().bind(s.t * 0.3, ph)
      ride(m, p => [Lc * 0.25, clamp(Math.hypot(p[0] - s.p[0], p[1] - s.p[1], p[2] - s.p[2]) / Lc), ph], () => {
        // The cord is stem, so it swings but never stretches; each ball beats about the point where it hangs from it.
        stemTube(m, pts, { sides: ctx.sides(5), cap: 'point', radius: t => H * 0.006 * (1 - t * 0.5), paint: t => m.skin(0.3, 0.5).ink(pal.stemAt(0.5 + t * 0.3)).glow(pal.glow, t * 0.2 * ctx.lit) })
        for (let j = 1, nb = rng.int(2, 4); j <= nb; j++) { const q = pts[Math.round(j / (nb + 0.6) * (pts.length - 1))]; fruit(ctx, m, frame(mad(q, DOWN, H * 0.005), DOWN), H * g.fruitSize * 0.6 * rng.range(0.8, 1.1), 'ball', o, ph, rng.range(-0.1, 0.2)) }
      })
    }
  }
  for (let i = 0; i < nf; i++) {
    const s = at(mix(0.22, plan === 'pillar' ? 0.95 : 0.9, (i + rng.next()) / nf), a0 + i * GOLDEN * 1.0), kind = plan === 'cords' && o.kind === 'ball' ? 'pod' : o.kind, L = H * g.fruitSize * rng.range(0.7, 1.15) * (kind === 'ball' ? 0.65 : 1), ph = i / nf
    if (s.p[1] < L * 0.75) continue
    const st = mad(s.p, s.n, L * 0.16), hang = norm(add(DOWN, mul(s.n, 0.45))) // out far enough to hang clear of the swelling cask below
    m.at().bind(s.t * 0.3, ph); stemTube(m, [mad(s.p, s.n, -L * 0.03), st, mad(st, hang, L * 0.05)], { sides: ctx.sides(6), radius: t => L * 0.05 * (1 - t * 0.3), paint: () => m.flex(0).skin(0.2, 0.4).ink(pal.stemAt(0.4)).glow() })
    fruit(ctx, m, frame(mad(st, hang, L * 0.04), hang), L, kind, o, ph, rng.range(-0.15, 0.25))
  }
  m.at()
}

// ---------- Catkinwood ----------
export const catkinLook = r => ({ scale: r.int(5, 9), twist: r.range(20, 40), len: r.range(0.8, 1.3), dust: r.range(0.6, 1), peel: r.range(0.3, 1), bands: r.range(30, 70), curtain: r.range(0.7, 1.3) })

/** Birch skin: pale, banded with dark lenticels, and papery curls lifting off it. */
function birch(ctx, m, l, o, seed) {
  const pal = ctx.pal
  m.skin(0.2, 0.3)
  limbTube(ctx, m, l, { sides: l.depth ? 6 : 16, dense: l.depth ? 1 : 3, section: (a, t) => 1 + 0.04 * noise(Math.cos(a) * 2, t * 20, seed), color: (t, T, a, p) => { const band = smooth(0.82, 0.95, noise(p[1] * o.bands / ctx.height + seed, Math.cos(a) * 1.2, Math.sin(a) * 1.2) * 0.5 + 0.5) * smooth(0.35, 0.05, T); return mixc(mixc(pal.rim, pal.stemAt(T * 0.8 + 0.2), smooth(0.2, 0.8, T)), pal.base, band * 0.85) } })
}

/** A tassel: a scaled spiral spike hanging from p, and below it a falling stream of lit motes on a thread. Drawn in the caller's ride().
 *  All of it is stem, like the twig it hangs from: it swings with the twig's field and swells, but never stretches like a beating head. */
function tassel(ctx, m, p, L0, w, o, ph) {
  // Neither the tassel nor its thread reaches into the ground.
  const pal = ctx.pal, rng = ctx.rng, bend = rng.range(-0.25, 0.25), d = norm([bend, -1, rng.range(-0.25, 0.25)]), L = Math.min(L0, (p[1] - ctx.height * 0.01) * 0.9), pts = arcPts(p, d, L, ctx.k(10, 5), { goal: DOWN, pull: 0.6 })
  if (L < L0 * 0.3) return
  stemTube(m, pts, { sides: ctx.sides(7), cap: 'round', radius: t => w * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, 0.15 + t))) * (1 - 0.3 * t), section: (a, t) => 1 + 0.28 * Math.abs(Math.sin(a * o.scale / 2 + t * o.twist)) ** 0.5, paint: (t, a) => { const sc = Math.abs(Math.sin(a * o.scale / 2 + t * o.twist)); m.skin(0.55, 0.5).ink(mixc(pal.nubAt(0.2 + t * 0.6), pal.tip, sc * 0.35), 0.55 + 0.45 * sc).glow(pal.glow2, sc ** 4 * 0.35 * ctx.lit) } })
  // Dust pours from the tip on a lit thread that drifts a little as it falls, each mote smaller than the last and still held by it.
  const e = pts[pts.length - 1], fall = Math.min(L * 1.8, e[1] - ctx.height * 0.01), n = Math.round(ctx.count(7) * o.dust * fall / (L * 1.8)), at = t => add(e, [ctx.drift[0] * t * t * L * 0.6 + Math.sin(t * 9 + L * 50) * w * 0.4 * t, -t * fall, ctx.drift[2] * t * t * L * 0.6 + Math.cos(t * 7 + L * 50) * w * 0.4 * t])
  if (n < 1) return
  stemTube(m, Array.from({ length: 9 }, (_, i) => at(i / 8)), { sides: 3, cap: 'point', radius: t => w * 0.07 * (1 - t * 0.5), paint: t => m.skin(0.9, 0.6).ink(pal.tip).glow(pal.glow2, (0.5 - t * 0.25) * ctx.lit) })
  for (let i = 1; i <= n; i++) { const t = i / n, k = w * 0.32 * (1 - t * 0.6); m.root(at(t * 0.97), UP, false).held = true; turned(m, at(t * 0.97), UP, k, [[0, -1], [1, 0], [0, 1]], { sides: 3, paint: () => m.skin(0.9, 0.6).ink(pal.tip).glow(pal.glow2, (0.95 - t * 0.4) * ctx.lit) }); m.held = false }
}

export function catkinwood(ctx, m) {
  const { rng, g, pal, height: H } = ctx, o = ctx.once('catkin', catkinLook), plan = ctx.once('plan', r => r.weighted({ weeping: 4, clump: 3, contorted: 2, spire: 2 })), a0 = rng.range(0, TAU), seed = rng.range(0, 99)
  const G = new Grower(rng.fork('form')), r = H * g.girth, limbs = []
  if (plan === 'weeping' || plan === 'spire') {
    const trunk = G.limb([0, 0, 0], out(rng.range(0, TAU), g.lean * 0.3), H * (plan === 'spire' ? 0.95 : 0.8), { r0: r, r1: r * 0.2, steps: 18, wander: 0.2, flare: 0.6 }), n = plan === 'spire' ? 22 : rng.int(9, 15)
    for (let i = 0; i < n; i++) { const t = mix(0.3, 0.95, (i + 0.5) / n), f = G.at(trunk, t), L = H * (plan === 'spire' ? 0.18 : 0.42) * (1.15 - t * 0.7) * rng.range(0.8, 1.2), az = a0 + i * GOLDEN; G.limb(f.p, out(az, rng.range(0.8, 1.2)), L, { r0: f.r * 0.55, r1: H * 0.002, steps: 10, wander: 0.3, bend: [norm([Math.sin(az), 0, -Math.cos(az)]), plan === 'spire' ? 1.4 : 1.1], depth: 1, from: f }) }
  } else if (plan === 'clump') {
    for (let i = 0, n = rng.int(4, 7); i < n; i++) { const az = a0 + i * GOLDEN, s = G.limb([Math.cos(az) * r * 1.5, 0, Math.sin(az) * r * 1.5], out(az, rng.range(0.15, 0.5)), H * rng.range(0.75, 1.05), { r0: r * 0.6, r1: H * 0.003, steps: 14, wander: 0.25, bend: [norm([Math.sin(az), 0, -Math.cos(az)]), rng.range(0.9, 1.5)], depth: 0 }); for (let k = 0; k < 6; k++) { const f = G.at(s, rng.range(0.35, 0.9)), a = az + rng.range(-1.2, 1.2); G.limb(f.p, out(a, 1), H * rng.range(0.15, 0.28), { r0: f.r * 0.6, r1: H * 0.002, steps: 7, wander: 0.3, bend: [norm([Math.sin(a), 0, -Math.cos(a)]), 0.9], depth: 1, from: f }) } }
  } else {
    // Contorted: limbs that corkscrew as they climb.
    const trunk = G.limb([0, 0, 0], UP, H * 0.35, { r0: r, r1: r * 0.7, steps: 8, wander: 0.5, flare: 0.5, tip: false }), e = trunk.nodes[trunk.nodes.length - 1]
    for (let i = 0, n = rng.int(4, 6); i < n; i++) { const az = a0 + i / n * TAU, b = G.limb(e.p, out(az, 0.6), H * rng.range(0.5, 0.7), { r0: e.r * 0.6, r1: H * 0.003, steps: 18, wander: 0.2, curl: rng.range(5, 9) * rng.sign(), rise: 0.2, depth: 1, from: e }); for (let k = 0; k < 3; k++) { const f = G.at(b, rng.range(0.3, 0.8)); G.limb(f.p, norm(add(f.dir, mul(rng.dir(), 0.9))), H * rng.range(0.15, 0.25), { r0: f.r * 0.6, r1: H * 0.002, steps: 10, curl: rng.range(4, 8) * rng.sign(), depth: 2, from: f }) } }
  }
  const sk = G.done()
  for (const l of sk.limbs) birch(ctx, m, l, o, seed)
  // Papery curls lift off the trunk and the old limbs: bark, so stem about the limb's own centre, swelling with it.
  for (const l of sk.limbs) { if (l.depth > 0 && plan !== 'clump') continue; const n = Math.round(ctx.count(10) * o.peel); for (let i = 0; i < n; i++) { const f = G.at(l, rng.range(0.05, 0.6)), a = rng.range(0, TAU), x = perp(f.dir), z = cross(f.dir, x), nn = add(mul(x, Math.cos(a)), mul(z, Math.sin(a))), w = f.r * rng.range(1, 2), lift = rng.range(0.6, 1.4); m.at().root(f.p, f.dir, false).bind(f.len / sk.length * 0.5, 0); surface(m, 4, 6, (u, v) => { const b = a + (u - 0.5) * 1.6, q = add(mul(x, Math.cos(b)), mul(z, Math.sin(b))), c = f.r * (1.02 + v * v * lift * 1.5); return add(add(f.p, mul(f.dir, (u - 0.5) * w)), mul(q, c)) }, { thin: true, paint: (u, v) => m.flex(0.002 * H, v, i * 0.1).skin(0.6, 0.3).ink(mixc(pal.rim, pal.disc, v * 0.4), 0.8).glow() }) } }
  // Fine twigs pour off the limbs, each hung with tassels.
  const want = ctx.count(Math.round(380 * g.tassels)), sites = []
  for (const l of sk.limbs) if (l.depth >= 1 || plan === 'clump') for (let i = 2; i < l.nodes.length; i++) sites.push({ l, i })
  const nTw = Math.max(1, Math.round(want / 6)), step = sites.length / nTw
  for (let f = rng.range(0, step); f < sites.length; f += step) {
    const { l, i } = sites[Math.floor(f)], q = l.nodes[i], len = H * rng.range(0.14, 0.36) * o.curtain * (plan === 'spire' ? 0.6 : 1), ph = q.phase + i * 0.02
    if (q.p[1] < len * 0.5) continue
    const side = norm(add(rng.dir(), [0, -0.6, 0])), tw = arcPts(q.p, side, Math.min(len, q.p[1] * 0.85), ctx.k(10, 5), { goal: DOWN, pull: 2.6, wob: 0.06, q: f })
    m.at().bind(q.flex, q.phase)
    ride(m, p => [len * 0.4, clamp(Math.hypot(p[0] - q.p[0], p[1] - q.p[1], p[2] - q.p[2]) / (len * 1.4)), ph], () => {
      stemTube(m, tw, { sides: 3, cap: 'none', radius: t => H * 0.0022 * (1 - t * 0.5), paint: t => m.skin(0.3, 0.4).ink(pal.stemAt(0.6 + t * 0.3)).glow(pal.glow, t * 0.25 * ctx.lit) })
      for (let k = 1; k <= 6; k++) { const pk = tw[Math.min(tw.length - 1, Math.round((k / 6) ** 0.8 * (tw.length - 1)))], big = k === 6 ? 1.35 : rng.range(0.6, 1.1); tassel(ctx, m, add(pk, mul(rng.dir(), H * 0.0015)), H * 0.065 * o.len * big, H * 0.0065 * Math.sqrt(big), o, ph + k * 0.03) }
      m.held = false
    })
  }
  m.at()
}
