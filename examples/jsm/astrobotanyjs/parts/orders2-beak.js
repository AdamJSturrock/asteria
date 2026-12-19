// Cranebills: wiry forking stems over a rosette of cut leaves, each fork ending in a flower or a long beak. Ripe beaks split, their five
// awns roll into springs, and the springs fling their lit seeds; a few are always in the air.
import { add, clamp, cross, dot, frame, GOLDEN, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { limbTube } from './stems.js'
import { ride } from './ride.js'
import { palm } from './orders2-vine.js'
import { arcPts, blade, limbOf, mixc, shade } from './orders2.js'

const UP = [0, 1, 0], DOWN = [0, -1, 0]
export const beakLook = r => ({ lobes: r.pick([5, 7, 7]), lobeDepth: r.range(0.55, 0.8), turns: r.range(2.2, 4), coil: r.range(0.07, 0.12), cup: r.range(0.3, 0.9), petal: r.range(0.8, 1.2), veins: r.int(5, 8), stage: [r.range(0.15, 0.35), r.range(0.1, 0.25), r.range(0.15, 0.3), r.range(0.25, 0.5)] })

/** A lit seed on its awn. */
const lamp = (ctx, m, p, d, k) => turned(m, mad(p, d, -k * 0.5), d, k, PROFILES.drop, { sides: ctx.sides(7), paint: v => m.skin(0.7, 0.9, 0.2).ink(mixc(ctx.pal.tip, ctx.pal.nubAt(0.4), v * 0.4)).glow(ctx.pal.glow2, (0.6 + 0.4 * v) * ctx.lit) })

/** A five-petalled saucer facing d, veins drawn in to a lit centre. */
function flower(ctx, m, p, d, R, o, ph) {
  const pal = ctx.pal, x0 = perp(d), z0 = cross(d, x0)
  for (let j = 0; j < 5; j++) {
    const a = j / 5 * TAU + ph, r = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), e = norm(add(mul(r, Math.cos(o.cup * 0.8)), mul(d, Math.sin(o.cup * 0.8)))), pts = arcPts(mad(p, d, R * 0.05), e, R, 6, { axis: norm(cross(e, d)), turn: -o.cup * 0.6 })
    blade(ctx, m, pts, d, v => R * 0.5 * o.petal * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.9)) ** 0.5 * (0.35 + 0.65 * v ** 0.6), { veins: o.veins, flex: R * 0.15, phase: ph + j / 5, glow: 0.35, soft: 0.85, along: [0.6, 1], ink: (v, e) => mixc(pal.discAt(0.3 + v * 0.65), pal.backAt(0.15), (1 - smooth(0, 0.08, Math.abs(Math.sin(e * o.veins)))) * (1 - v) * 0.5) })
  }
  for (let j = 0; j < 10; j++) { const a = j / 10 * TAU, q = mad(add(p, mul(add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))), R * 0.08)), d, R * 0.05); turned(m, q, norm(add(d, mul(sub(q, p), 3 / R))), R * 0.05, PROFILES.club, { sides: 4, paint: v => m.ink(pal.threadAt(v)).glow(pal.glow2, v * 0.6 * ctx.lit) }) }
}

/**
 * A beak from p along d, length L. stage 0 closed, 1 splitting from the foot, 2 sprung into springs hung from the column's tip.
 * flung: how many of the five have already thrown their lamp. Drawn inside the caller's ride().
 */
function beak(ctx, m, p, d, L, stage, o, ph, flung) {
  const pal = ctx.pal, rng = ctx.rng, x0 = perp(d), z0 = cross(d, x0), T = mad(p, d, L), rad = j => { const a = j / 5 * TAU + ph * 3; return add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))) }
  // Calyx: five pointed sepals cupping the foot.
  for (let j = 0; j < 5; j++) { const r = rad(j + 0.5), e = norm(add(mul(r, 0.55), d)); turned(m, p, e, L * 0.03, [[0.8, 0], [1, 1.2], [0.6, 2.4], [0, 3.6]], { sides: 4, section: a => 0.4 + 0.6 * Math.abs(Math.cos(a)), paint: v => m.skin(0.4, 0.4).ink(pal.leafAt(0.2 + v * 0.4)).glow() }) }
  const col = stage === 2 ? 0.006 : 0.022
  tube(m, [p, mad(p, d, L * 0.5), T], { sides: ctx.sides(10), cap: 'point', radius: t => L * mix(col * 1.6, col * 0.4, t), section: a => stage ? 1 : 1 - 0.18 * Math.abs(Math.cos(a * 2.5)), paint: t => m.skin(0.35, 0.5).ink(mixc(pal.stemAt(0.7), pal.backAt(0.3), t)).glow(pal.glow, t * 0.2 * ctx.lit) })
  for (let j = 0; j < 5; j++) {
    const r = rad(j), seed = mad(add(p, mul(r, L * 0.04)), d, L * 0.06)
    if (stage === 0) { lamp(ctx, m, seed, norm(add(d, mul(r, 0.3))), L * 0.045); continue }
    if (stage === 1) { const a = curveTo(seed, add(mad(seed, r, L * 0.32), mul(d, L * 0.35)), mad(T, r, L * 0.02)); tube(m, a, { sides: ctx.sides(4), cap: 'none', radius: t => L * 0.012 * (1 - t * 0.5), paint: t => m.skin(0.4, 0.5).ink(pal.backAt(0.25 + t * 0.3)).glow(pal.glow, t * 0.15 * ctx.lit) }); lamp(ctx, m, seed, norm(sub(a[0], a[2])), L * 0.055); continue }
    if (j < flung) continue
    // Sprung: the awn hangs from the tip, rolled into a spring, its lamp still held at the end.
    const N = ctx.k(30, 12), out = norm(add(r, mul(d, -0.25))), base = arcPts(T, norm(add(r, mul(d, 0.2))), L * 0.62, N, { axis: norm(cross(r, d)), turn: -1.6 }), pts = [], rc = L * o.coil
    for (let i = 0; i <= N; i++) { const t = i / N, f = norm(sub(base[Math.min(N, i + 1)], base[Math.max(0, i - 1)])), x = norm(cross(f, d)), z = cross(x, f), w = smooth(0.25, 0.45, t), a = t * o.turns * TAU; pts.push(add(base[i], add(mul(x, Math.cos(a) * rc * w), mul(z, Math.sin(a) * rc * w)))) }
    tube(m, pts, { sides: ctx.sides(4), cap: 'none', radius: t => L * 0.011 * (1.1 - t * 0.4), paint: t => m.skin(0.4, 0.5).ink(pal.backAt(0.25 + t * 0.4)).glow(pal.glow, t * 0.25 * ctx.lit) })
    lamp(ctx, m, pts[N], norm(sub(pts[N], pts[N - 1])), L * 0.06)
  }
}
const curveTo = (a, b, c) => Array.from({ length: 9 }, (_, i) => { const t = i / 8, u = 1 - t; return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1], u * u * a[2] + 2 * u * t * b[2] + t * t * c[2]] })

/** A lamp in flight: a lit seed on the end of the streak it draws from the beak that threw it, so it is never loose in the air. */
function inFlight(ctx, m, from, L, ph) {
  const rng = ctx.rng, pal = ctx.pal, a = rng.range(0, TAU), reach = L * rng.range(1.2, 2.6), h = L * rng.range(0.4, 1.1), N = 10, pts = Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return add(from, [Math.cos(a) * reach * t, h * 4 * t * (1 - t) + (t > 0.5 ? -h * (t - 0.5) * 0.6 : 0), Math.sin(a) * reach * t]) })
  tube(m, pts, { sides: 3, cap: 'none', radius: t => L * (0.003 + 0.005 * t), paint: t => m.skin(0.9, 0.5).ink(pal.tip).glow(pal.glow2, (0.1 + t * t * 0.5) * ctx.lit) })
  lamp(ctx, m, pts[N], norm(sub(pts[N], pts[N - 1])), L * 0.05)
}

export function cranebill(ctx, m) {
  const { rng, g, pal, height: H } = ctx, o = ctx.once('beak', beakLook), plan = ctx.once('plan', r => r.weighted({ tuft: 3, tall: 3, fountain: 2, giant: 2 })), a0 = rng.range(0, TAU), tips = []
  // Rosette of cut leaves on arching stalks.
  const leaves = Math.round(g.leaves), lo = { lobes: o.lobes, lobeDepth: o.lobeDepth }
  for (let i = 0; i < leaves; i++) {
    const a = a0 + i * GOLDEN, outd = [Math.cos(a), 0, Math.sin(a)], pl = H * g.leafSize * rng.range(1.2, 2), pts = arcPts([0, H * 0.01, 0], norm(add(outd, [0, 1.6, 0])), pl, 6, { axis: norm(cross(outd, UP)), turn: -rng.range(1, 1.6) }), e = pts[6], fwd = norm(sub(pts[6], pts[5]))
    m.at().bind(0, i / leaves); limbTube(ctx, m, limbOf(pts, { r0: H * 0.006, r1: H * 0.004, f0: 0, f1: 0.25, ph: i / leaves }), { sides: 5, dense: 1 })
    const y = norm([fwd[0], 0.15, fwd[2]]), z = norm(sub(UP, mul(y, dot(UP, y)))); m.bind(0.25, i / leaves); palm(ctx, m, { o: e, y, z, x: cross(y, z) }, H * g.leafSize * rng.range(0.85, 1.15), lo, i / leaves)
  }
  // Wiry stems that fork in pairs; every last fork ends in a flower or a beak.
  const stem = (pts, r0, f0, f1, ph) => { m.at(); m.skin(0.3, 0.45); limbTube(ctx, m, limbOf(pts, { r0, r1: r0 * 0.75, f0, f1, ph }), { sides: 6, dense: 1, glow: () => ctx.veins ? [pal.glow, ctx.veins * 0.3] : null }) }
  const cyme = (p, d, L, level, top, f0, ph) => {
    const pts = arcPts(p, d, L, 6, { goal: UP, pull: plan === 'fountain' ? (level ? -0.3 : 0.3) : 0.8, wob: 0.03, q: ph * 9 }), e = pts[6], de = norm(sub(pts[6], pts[5])), f1 = Math.min(1, f0 + L / H * 0.9)
    stem(pts, H * 0.009 * (1 - level * 0.18), f0, f1, ph)
    if (level >= top) return tips.push({ p: e, d: norm(add(de, [0, 0.6, 0])), flex: f1, ph })
    const side = norm(cross(de, rng.dir())); for (const s of [-1, 1]) cyme(e, norm(rotate(de, side, s * rng.range(0.35, 0.65))), L * rng.range(0.6, 0.8), level + 1, top, f1, ph + s * 0.07)
  }
  if (plan === 'giant') {
    const top = [Math.cos(a0) * H * 0.04, H * 0.42, Math.sin(a0) * H * 0.04], pts = arcPts([0, 0, 0], norm(top), H * 0.42, 8, { wob: 0.02 }); m.at(); m.skin(0.3, 0.45); limbTube(ctx, m, limbOf(pts, { r0: H * 0.02, r1: H * 0.014, f0: 0, f1: 0.4 }), { sides: 10, dense: 1 })
    for (let i = 0, n = rng.int(6, 10); i < n; i++) { const a = a0 + i * GOLDEN, d = norm([Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55]); tips.push({ p: pts[8], d, flex: 0.4, ph: i / n, big: 2.4 - i * 0.1, crown: true }) }
  } else {
    const n = plan === 'tall' ? rng.int(1, 3) : rng.int(4, 7), top = plan === 'tall' ? 3 : 2
    for (let i = 0; i < n; i++) { const a = a0 + i * GOLDEN + 0.4, tilt = plan === 'fountain' ? rng.range(0.45, 0.75) : plan === 'tall' ? rng.range(0, 0.25) : rng.range(0.1, 0.35); cyme([Math.cos(a) * H * 0.02, H * 0.01, Math.sin(a) * H * 0.02], [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)], H * (plan === 'tall' ? 0.32 : plan === 'fountain' ? 0.4 : 0.34) * rng.range(0.8, 1.15), 0, top, 0, i / n) }
  }
  // Ends: flower, closed beak, splitting beak or sprung springs, a few lamps already in the air.
  const L0 = H * g.beak, [w0, w1, w2, w3] = o.stage, tot = w0 + w1 + w2 + w3; let flying = Math.round(g.flung)
  // Each end beats and swings on its own, so it keeps clear of the ends placed before it: it shrinks, then closes to a slender beak.
  const taken = [], balls = (p, d, L, kind) => kind < 0 ? [[mad(p, d, L * 0.1), L * 0.34]] : kind === 0 ? [0.2, 0.5, 0.8].map(t => [mad(p, d, L * t), L * 0.08]) : kind === 1 ? [[mad(p, d, L * 0.4), L * 0.35], [mad(p, d, L * 0.85), L * 0.15]] : [[mad(p, d, L), L * 0.55], [mad(p, d, L * 0.5), L * 0.08]]
  const clear = b => b.every(([c, r]) => taken.every(([q, k]) => Math.hypot(...sub(c, q)) > r + k))
  // The giant's crown is one head of ends from one point: one body round the top of the stalk, its swing laid over it by angle.
  const crown = tips.find(t => t.crown), Lc = L0 * 2
  const draw = (t, kind, L, flung) => {
    if (kind < 0) flower(ctx, m, t.p, t.d, L * 0.32, o, t.ph); else beak(ctx, m, t.p, t.d, L, kind, o, t.ph, flung)
    if (kind === 2 && flung && flying-- > 0) inFlight(ctx, m, mad(t.p, t.d, L), L, t.ph)
  }
  if (crown) {
    m.at().bind(crown.flex, 0)
    ride(m, p => { const d = sub(p, crown.p); return [Lc * 0.35, clamp(Math.hypot(...d) / (Lc * 1.3)), 0.5 - 0.5 * Math.cos(Math.atan2(d[2], d[0]) - a0)] }, () => {
      m.at().root(crown.p, UP); m.held = true
      for (const t of tips) { const u = rng.next() * tot, kind = u < w0 ? -1 : u < w0 + w1 ? 0 : u < w0 + w1 + w2 ? 1 : 2, L = L0 * t.big * rng.range(0.8, 1.15), flung = kind === 2 ? rng.int(0, 3) : 0; draw(t, kind, L, flung) }
      m.held = false
    })
  } else tips.forEach(t => {
    const u = rng.next() * tot; let kind = u < w0 ? -1 : u < w0 + w1 ? 0 : u < w0 + w1 + w2 ? 1 : 2, L = L0 * (t.big ?? 1) * rng.range(0.8, 1.15); const flung = kind === 2 ? rng.int(0, 3) : 0
    for (let k = 0; k < 3 && !clear(balls(t.p, t.d, L, kind)); k++) L *= 0.85
    if (!clear(balls(t.p, t.d, L, kind))) kind = 0
    taken.push(...balls(t.p, t.d, L, kind))
    m.at().bind(t.flex, t.ph)
    ride(m, p => [L * 0.35, clamp(Math.hypot(p[0] - t.p[0], p[1] - t.p[1], p[2] - t.p[2]) / (L * 1.3)), t.ph], () => { m.at().root(t.p, t.d); m.held = true; draw(t, kind, L, flung); m.held = false })
  })
  m.at()
}
