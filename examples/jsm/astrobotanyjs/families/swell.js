// Families of team swell: bodies that learned to photosynthesise.
import { defineFamily } from './registry.js'
import { stock } from '../grow.js'
import { add, clamp, cross, curve, dirToWorld, dist, dot, frame, GOLDEN, len, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU, toWorld } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { frames, PROFILES, spiral, surface, tube, turned } from '../core/shapes.js'
import { implicit, smax, smin } from '../core/implicit.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from '../parts/stems.js'
import { ORGANS } from '../parts/organs.js'
import { crown, crownOptions } from '../parts/crown.js'
import { ball, blob, embryo, pile, sphere, vessels } from '../parts/swell.js'
import { ride } from '../parts/ride.js'

const foot = (r, x = 0, z = 0) => ({ limbs: [{ nodes: [{ p: [x, 0, z], r, t: 0, flex: 0, phase: 0 }, { p: [x, r, z], r, t: 0.1, flex: 0.1, phase: 0 }], depth: 0 }], tips: [] })
const LIVE = { breath: [0.3, 1], tempo: [0.12, 0.4] }

defineFamily({
  id: 'orbstack', poster: 203, name: 'Orbstacks', habitat: 'rot', echo: 'grapes and sea grapes', about: 'Glossy fruit that never falls. Each ball swells until it touches its neighbours, and the clear ones still have something growing inside.',
  height: [0.5, 5], skins: { plain: 4, spotted: 2, marbled: 2, banded: 1 }, roots: { web: 2, sprawl: 2, loops: 1 }, nouns: ['pearl', 'cluster', 'grape', 'roe', 'orbs'],
  genes: { arms: [14, 46, 28, 'Balls', 'shape'], spread: [0, 1], lean: [0, 0.8], girth: [0.1, 0.24, 0.16, 'Ball size', 'shape'], clear: [0, 0.5, 0.25, 'Clear balls', 'shape'], tendrils: [0, 12], ...LIVE, beat: [0, 0.35] },
  build(ctx, m) {
    const { rng, g, height: H, pal } = ctx, kind = ctx.once('kind', r => r.pick(['tower', 'mound', 'arch', 'twin'])), a = rng.range(0, TAU), dx = Math.cos(a), dz = Math.sin(a), big = H * g.girth
    const spines = { tower: t => [dx * H * 0.22 * Math.sin(t * 3) * g.lean, big * 0.5 + t * H * 0.86, dz * H * 0.22 * Math.sin(t * 3) * g.lean], mound: t => { const q = t * 9.4; return [Math.cos(q) * t * H * 0.42, big * (0.7 + (1 - t) * 1.4), Math.sin(q) * t * H * 0.42] }, arch: t => [dx * (t - 0.5) * H * 1.1, Math.sin(t * Math.PI) * H * 0.75 + big * 0.5, dz * (t - 0.5) * H * 1.1], twin: t => { const s = t < 0.5 ? -1 : 1, q = (t * 2) % 1; return [dx * s * H * 0.16 * (0.4 + q), big * 0.5 + q * H * (s < 0 ? 0.86 : 0.55), dz * s * H * 0.16 * (0.4 + q)] } }
    const balls = pile(rng, { count: ctx.genome.genes.arms, spine: spines[kind], big, small: big * mix(0.16, 0.34, rng.next()), tight: rng.range(0.78, 0.92) })
    // The stack moves as one body: every point beats and closes about the ground half way in to the middle, and swings by its
    // height, so balls pressed together stay together however hard they pulse, and a beat runs up the stack. The roots grow under
    // the first ball, where the stack stands, and move with it: up to their tops the stack only rises and falls with the beat,
    // never sideways, and above them it eases into the full beat, so roots and the ball they hold stay pressed together. A root keeps
    // its own light running outwards, but beats when the stack beside it does.
    let roots = 0, soil = 0
    ride(m, (p, i) => { const t = clamp(p[1] / H), w = smooth(soil, soil + big, p[1]), at = [p[0] * (1 - 0.5 * w), 0, p[2] * (1 - 0.5 * w)]; return i < roots ? [m.bindA[i * 4 + 2], m.skinA[i * 4 + 3], m.bindA[i * 4 + 3], at, m.bindA[i * 4], 0.2 - t * 0.37 + m.skinA[i * 4 + 3] * 0.22 + m.bindA[i * 4] * 0.15] : [big * 0.06, t, 0.3, at, t, 0.2] }, () => {
      const r0 = m.n; stock.roots(ctx, m, foot(big * 0.8, balls[0].p[0], balls[0].p[2])); roots = m.n
      for (let i = r0; i < roots; i++) soil = Math.max(soil, m.posA[i * 3 + 1])
      balls.forEach((b, i) => {
        const up = b.from >= 0 ? norm(sub(b.p, balls[b.from].p)) : [0, 1, 0], clear = b.r > big * 0.42 && rng.chance(g.clear), t = clamp(b.p[1] / H), dir = norm(add(up, [0, 0.4, 0]))
        m.at().bind(t, 0.2)
        if (clear) embryo(ctx, m, b.p, b.r * 0.72, rng.next(), rng.next(), { hold: mad(b.p, dir, -b.r), axis: dir }) // tied to the side it grew from
        ball(ctx, m, b.p, b.r, dir, { tone: mix(0.2, 0.75, t) + rng.range(-0.12, 0.12), clear, glow: rng.chance(0.3) ? 0.9 : 0.15, seed: i * 0.37, dent: rng.range(0.05, 0.25) })
      })
    })
    // A hair beats and sways about its own foot, so it may not lie against another hair or any ball but the one it grows from, nor fall back
    // onto that one. One that would tries again, more upright each time.
    const hairs = [], clear = (own, w) => pts => { const ok = pts.every((p, j) => balls.every(c => dist(p, c.p) > c.r + w + H * 0.01 || (c === own && j < 3)) && hairs.every(([q, v]) => dist(p, q) > w + v + H * 0.005)); if (ok) for (const p of pts) hairs.push([p, w]); return ok }
    const top = [...balls].sort((x, y) => y.p[1] - x.p[1]).slice(0, Math.max(2, Math.round(balls.length * 0.3)))
    top.forEach((b, i) => { const n = Math.round(g.tendrils / 3); for (let k = 0; k < n; k++) for (let tries = 0; tries < 8; tries++) { const d = norm(add(sub(b.p, spines[kind](t01(b.p[1] / H))), add(mul(rng.dir(), b.r), [0, b.r * (1 + tries * 0.5), 0]))), L = H * rng.range(0.1, 0.24); if (whisker(ctx, m, mad(b.p, d, b.r * 0.95), d, L, L * 0.02, (i + k / n) / top.length, 2.6, clear(b, L * 0.02 * 2.6))) break } })
  },
})
const t01 = t => clamp(t)
/** A hair with a lit drop at its end. ok(points) may turn down its path before it is drawn. */
function whisker(ctx, m, p, d, L, w, phase, drop = 2.6, ok = () => true) {
  const N = ctx.k(12, 6), pts = [], q = ctx.rng.range(0, 6), p0 = p
  for (let i = 0; i <= N; i++) { pts.push(p); p = mad(p, d, L / N); d = norm(add(d, [Math.cos(q + i * 0.5) * 0.12 + ctx.drift[0] * 0.05, 0.07, Math.sin(q + i * 0.5) * 0.12])) }
  if (!ok(pts)) return false
  m.at().bind(clamp(p0[1] / ctx.height), 0.2)
  tube(m, pts, { sides: ctx.sides(5), radius: t => w * (1.4 - t), paint: t => m.skin(0.6, 0.6).flex(L * 0.3, t, phase).ink(ctx.pal.threadAt(t)).glow(ctx.pal.glow, t * 0.3 * ctx.lit) })
  m.held = true; turned(m, pts[N], d, w * drop, PROFILES.ball, { sides: ctx.sides(8), paint: () => m.flex(L * 0.3, 1, phase).skin(0.8, 1).ink(ctx.pal.tip).glow(ctx.pal.glow2, 0.95 * ctx.lit) }); m.held = false // the drop shares the hair's pivot
  return true
}

defineFamily({
  id: 'sporemother', poster: 105, name: 'Sporemothers', habitat: 'rot', echo: 'giant puffballs', about: 'One enormous globe of plates and vents. When she is ready the vents open, the light inside leaks out, and her young bud from the ground around her.',
  height: [1, 8], skins: { plain: 3, mottled: 2, marbled: 2 }, roots: { sprawl: 3, web: 2, loops: 1 }, nouns: ['mother', 'globe', 'moon', 'matron', 'mine'],
  genes: { plates: [30, 110, 60, 'Plates', 'shape'], vents: [0.15, 0.7, 0.4, 'Open vents', 'shape'], squash: [0.75, 1.3, 1, 'Roundness', 'shape'], tendrils: [0, 26], tendrilLength: [0.4, 1.6], young: [1, 7, 4, 'Young', 'shape'], ...LIVE, beat: [0, 0.25], rootCount: [5, 11] },
  build(ctx, m) {
    const { g, pal, height: H } = ctx, R = H / (1.12 + g.squash) * 0.98, rng = ctx.rng, kind = ctx.once('skin', r => r.pick(['crater', 'plate', 'spike']))
    // Each globe grows, beats and closes about the spot where it meets the ground, so it never lifts off its foot.
    const one = (c, R, n, detail, seed, grown) => {
      const seeds = []; sphere(n, (d, i) => seeds.push({ d: norm(add(d, mul(rng.dir(), 0.12))), open: rng.chance(g.vents * grown) ? rng.range(0.5, 1) : 0, i })); const gap = Math.sqrt(4 / n) * 1.9
      const f = frame(c, norm(add([0, 1, 0], mul(rng.dir(), 0.16)))), nu = ctx.k(detail * 2, 24), nv = ctx.k(detail, 12); m.at(f, R).anchor([c[0], 0, c[2]], [0, 1, 0])
      const look = d => { let a = 9, b = 9, s; for (const q of seeds) { const e = Math.hypot(q.d[0] - d[0], q.d[1] - d[1], q.d[2] - d[2]); if (e < a) { b = a; a = e; s = q } else if (e < b) b = e } return { edge: clamp((b - a) / gap * 1.5), a: a / gap, s } }
      // How far out the skin is along d, in units of R before squashing: seams, spikes and vents.
      const lift = d => { const o = { d, ...look(d) }, e = o.edge, hole = o.s.open * smooth(0.3, 0.75, e); let h = kind === 'plate' ? 0.06 * smooth(0, 0.35, e) : kind === 'spike' ? 0.16 * e ** 2.2 : 0.05 * smooth(0, 0.3, e) - 0.05 * smooth(0.35, 0.9, e); h += o.s.open * 0.05 * smooth(0.05, 0.3, e) - hole * 0.2; o.h = 1 + h + 0.02 * fbm(d[0] * 3 + seed, d[1] * 3, d[2] * 3, 2); o.hole = hole; return o }
      const memo = new Map(), at = (u, v) => { const k = Math.round(u * nu) % nu + Math.round(v * nv) * (nu + 1); let o = memo.get(k); if (!o) { const a = u * TAU, b = v * Math.PI; o = lift([Math.cos(a) * Math.sin(b), -Math.cos(b), Math.sin(a) * Math.sin(b)]); memo.set(k, o) } return o }
      m.bind(0.3, seed)
      surface(m, nu, nv, (u, v) => { const o = at(u, v); return [o.d[0] * o.h, o.d[1] * o.h * g.squash, o.d[2] * o.h] }, { loop: true, paint: (u, v, p) => { const o = at(u, v), n = fbm(p[0] * 2 + seed, p[1] * 2, p[2] * 2, 3), seam = 1 - smooth(0, 0.22, o.edge), lit = Math.max(o.hole, seam * 0.35); const base = pal.backAt(clamp(0.25 + o.edge * 0.5 + n * 0.5)), c = base.map((x, i) => mix(x, pal.throat[i], o.hole * 0.8) * (1 - seam * 0.5)); m.flex(0.02, v, o.s.i * 0.17).skin(0.55, 0.55, 0.1).ink(ctx.mark(c, m.world(p), 0.6), (0.45 + 0.55 * smooth(-1, -0.2, p[1])) * (1 - o.hole * 0.25)).glow(pal.glow, clamp(lit) * ctx.lit) } })
      // Filaments crowd in every open vent, rooted just under its floor.
      for (const q of seeds) if (q.open) { const k = ctx.count(9 * q.open), b = perp(q.d), e = cross(q.d, b), rad = gap * 0.22; for (let i = 0; i < k; i++) { const a = i * GOLDEN, s = Math.sqrt((i + 0.5) / k) * rad, o = add(mul(b, Math.cos(a) * s), mul(e, Math.sin(a) * s)), dd = norm(add(q.d, o)), p0 = mul(dd, lift(dd).h - 0.04), L = 0.24 * (1.1 - s / rad * 0.5), d = norm(add(q.d, mul(o, 2.2))), y = [p0[0], p0[1] * g.squash, p0[2]]; turned(m, y, d, L * 0.07, [[0.6, 0], [0.4, 6], [0.5, 10], [1.3, 12.5], [1.2, 14], [0, 15]], { sides: ctx.sides(6), paint: v => m.flex(0.07, v, a / TAU).skin(0.6, 0.7).ink(pal.threadAt(v)).glow(v > 0.6 ? pal.glow2 : pal.glow, (0.25 + v * 0.7) * ctx.lit) }) } }
      // A point on the skin along d, sunk by `deep` (units of R), and the way out there, in the world.
      m.at(); return { f, seeds, on: (d, deep) => toWorld(f, mul([d[0], d[1] * g.squash, d[2]], R * (lift(d).h - deep))), out: d => dirToWorld(f, d) }
    }
    stock.roots(ctx, m, foot(R * 0.5)); m.at()
    const neck = R * 0.5, c = [0, neck * 0.55 + R * g.squash * 0.95, 0], fold = rng.int(9, 17), hb = neck * 0.55 + R * g.squash * 0.3, nb = ctx.k(14, 6) + 4, e = 2 / nb
    // The foot is closed by a sole on the ground and a dome inside the globe, so it does not vanish when seen from below. It is
    // part of her body, sharing her pivot, sway and beat where it meets her.
    const sole = w => w < e ? [0, w / e, 0] : w > 1 - e ? [1, Math.sqrt((1 - w) / e), (1 - (1 - w) / e) * neck * 0.3] : [(w - e) / (1 - 2 * e), 1, 0]
    surface(m, ctx.k(72, 24), nb, (u, w) => { const [v, k, up] = sole(w), a = u * TAU, r = k * neck * (1.5 - 1.05 * Math.sin(v * Math.PI * 0.75) ** 0.8 + v * v * 0.7) * (1 + 0.1 * Math.abs(Math.cos(a * fold / 2)) * (1 - v * 0.6)); return [Math.cos(a) * r, v * hb + up, Math.sin(a) * r] }, { loop: true, paint: (u, w, p) => { const v = sole(w)[0]; m.anchor([0, 0, 0], [0, 1, 0]).bind(0.3 * v, 0.3).flex(0, 0.26 * v).skin(0.35, 0.5).ink(ctx.mark(pal.stemAt(0.1 + v * 0.6), p, v * 0.3), 0.45 + 0.4 * (1 - v)).glow() } })
    const big = one(c, R, Math.round(g.plates), 84, 0.3, 1)
    // Whiskers grow out of closed plates on her upper half (the vents hold filaments), from just under the skin and in her own tilt.
    const shut = big.seeds.slice(0, Math.ceil(big.seeds.length * 0.45)).filter(q => !q.open), pool = shut.length ? shut : big.seeds
    const n = Math.round(g.tendrils); for (let i = 0; i < n; i++) { const q = pool[Math.floor(rng.range(0, pool.length * (shut.length ? 1 : 0.45)))], d = norm(add(big.out(q.d), [0, 0.5, 0])), L = R * 0.8 * g.tendrilLength * rng.range(0.5, 1.2); whisker(ctx, m, big.on(q.d, 0.05), d, L + R * 0.06, R * 0.011, i / n, 2.8) }
    // The young sit down into the ground they bud from.
    for (let i = 0; i < g.young; i++) { const a = i * GOLDEN + rng.range(0, 1), r = R * rng.range(0.1, 0.3), q = R * rng.range(0.95, 1.7); one([Math.cos(a) * q, r * g.squash * 0.85, Math.sin(a) * q], r, 22, 26, i * 0.21, 0.6) }
  },
})

defineFamily({
  id: 'lungtree', poster: 103, name: 'Lungtrees', habitat: 'canopy', echo: 'nothing: an animal’s lungs, planted', about: 'A windpipe for a trunk, ringed all the way up. It forks and forks until every twig ends in clear sacs that fill and empty in turn.',
  height: [2, 12], form: { vase: 3, thicket: 2, spire: 1 }, skins: { plain: 4, mottled: 2, marbled: 1 }, roots: { sprawl: 2, web: 2, loops: 1 }, nouns: ['lung', 'breath', 'bellows', 'sigh', 'gasp'],
  genes: { girth: [0.035, 0.065], arms: [3, 5], tiers: [2, 2], spread: [0.35, 0.8], droop: [-0.3, 0.1], flare: [0.3, 0.9], lean: [0, 0.4], wander: [0.2, 0.6], tipSize: [0.8, 1.3], breath: [0.5, 1], beat: [0.5, 1], tempo: [0.1, 0.28], run: [0.5, 1] },
  build(ctx, m) {
    const sk = stock.skeleton(ctx), { pal, rng, g, height: H } = ctx, rings = rng.range(34, 60)
    m.skin(0.35, 0.7); for (const l of sk.limbs) limbTube({ ...ctx, fine: ctx.fine * 1.4 }, m, l, { sides: l.depth ? 10 : 18, dense: l.depth ? 4 : 5, swell: (t, T) => 1 + 0.13 * smooth(-0.2, 0.7, Math.sin(T * rings * 6.283)), color: (t, T) => { const k = smooth(-0.2, 0.7, Math.sin(T * rings * 6.283)), c = pal.stemAt(T); return c.map((x, i) => mix(x * 0.6, mix(x, pal.rim[i], 0.45), k)) }, glow: (t, T) => [pal.glow, (1 - smooth(-0.5, 0.2, Math.sin(T * rings * 6.283))) * 0.45 * ctx.lit] })
    stock.roots(ctx, m, sk)
    const R = H * 0.075 * g.tipSize * Math.min(1, Math.sqrt(12 / sk.tips.length))
    sk.tips.forEach((t, i) => { const n = rng.int(5, 9), f = frame(t.p, t.dir), list = []
      for (let k = 0; k < n; k++) { const a = k * GOLDEN, b = k ? 0.35 + 1.15 * Math.sqrt(k / n) : 0, r = R * mix(1, 0.5, k / n) * rng.range(0.8, 1.2), d = norm(add(mul(f.y, Math.cos(b)), add(mul(f.x, Math.sin(b) * Math.cos(a)), mul(f.z, Math.sin(b) * Math.sin(a))))), p = mad(t.p, d, R * 0.55 + r * 0.8); list.push({ p, r, d }) }
      list.forEach((s, k) => { const ph = i / sk.tips.length + k * 0.03; m.at().bind(t.flex, ph); tube(m, [t.p, mad(t.p, s.d, R * 0.35), mad(s.p, s.d, s.r * 0.15)], { sides: ctx.sides(6), radius: u => R * mix(0.13, 0.05, u), paint: u => m.flex(0, 0, 0).skin(0.5, 0.6).ink(pal.discAt(0.3 + u * 0.5)).glow(pal.glow, (0.4 + 0.5 * u) * ctx.lit) })
        for (let q = 0; q < ctx.count(4); q++) { const a = q * 1.57 + k, e = norm(add(s.d, add(mul(perp(s.d), Math.cos(a)), mul(cross(s.d, perp(s.d)), Math.sin(a))))); turned(m, mad(s.p, s.d, s.r * 0.1), e, s.r * 0.035, [[1, 0], [0.7, 8], [1.6, 11], [0, 13]], { sides: 5, paint: v => m.ink(pal.nubAt(v)).glow(pal.glow2, v * 0.9 * ctx.lit) }) }
        ball(ctx, m, s.p, s.r, s.d, { clear: true, tone: 0.55, glow: 0.5, seed: k + i, dent: -0.12, from: t.p }) }) })
  },
})

defineFamily({
  id: 'heartbulb', poster: 104, name: 'Heartbulbs', habitat: 'rot', echo: 'nothing: a bulb that pumps', about: 'Two or three chambers wrapped in vessels as thick as your arm. Every beat throws light down the vessels and out along the roots.',
  height: [0.6, 5], skins: { plain: 3, mottled: 3, marbled: 2 }, roots: { web: 3, loops: 2, sprawl: 1 }, nouns: ['heart', 'pulse', 'pump', 'throb', 'drum'],
  genes: { chambers: [2, 4, 3, 'Chambers', 'shape'], squash: [0.9, 1.35, 1.1, 'Roundness', 'shape'], mouths: [3, 7, 4, 'Mouths', 'shape'], rootCount: [7, 12], rootReach: [1, 2], breath: [0.5, 1], beat: [0.55, 1], tempo: [0.45, 1.1], run: [0.8, 1], ring: [0, 0], spark: [0, 0], signal: [0.5, 1.1] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, R = H * 0.3, n = Math.round(g.chambers), a0 = rng.range(0, TAU), balls = [{ p: [0, R * 1.25, 0], r: R, s: [0.95, g.squash, 0.95] }], o = rng.range(0, 99)
    for (let i = 1; i < n; i++) { const a = a0 + i * 2.2, r = R * rng.range(0.5, 0.72); balls.push({ p: [Math.cos(a) * R * 0.75, R * (1.25 + rng.range(0.15, 0.75)), Math.sin(a) * R * 0.75], r, s: [1, 1.1, 1] }) }
    balls.push({ p: [0, R * 0.22, 0], r: R * 0.5, s: [1, 1, 1] })
    const body = blob(balls, 0.55, (d, x, y, z) => d + R * 0.035 * Math.sin(Math.atan2(z, x) * 9 + y / R * 5 + fbm(x / R * 2 + o, y / R * 2, z / R * 2, 2) * 5)), mid = [0, R * 1.2, 0]
    stock.roots(ctx, m, foot(R * 0.6))
    implicit(m.at(), { ...body, cell: R / (ctx.detail > 0.6 ? 15 : 8), write(x, y, z, nx, ny) { const t = clamp(y / H), k = fbm(x / R * 2.4 + o, y / R * 2.4, z / R * 2.4, 3); m.root([0, clamp(y, H * 0.1, mid[1]), 0], [0, 1, 0], true).bind(0.05, 0).flex(0).skin(0.6, 0.8).ink(ctx.mark(pal.backAt(clamp(0.2 + t * 0.6 + k * 0.6)), [x, y, z], t), 0.5 + 0.5 * smooth(-0.8, 0.5, ny)).glow(pal.glow, smooth(0.15, 0.4, -k) * 0.18 * ctx.lit) } })
    // The skin pivots on its own axis no lower than a tenth of the way up, out of reach of the roots, so none of it is dragged by
    // them; vessels and mouths beat in step with it.
    m.at().root(mid, [0, 1, 0], true).bind(0.05, 0)
    vessels(ctx, m, Array.from({ length: ctx.count(6) + 3 }, (_, i) => { const a = i * GOLDEN; return { p: [Math.cos(a) * R * 0.5, R * 0.35, Math.sin(a) * R * 0.5], d: norm([Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5]) } }), body.pull, { length: R * 0.85, radius: R * 0.055, levels: ctx.detail > 0.5 ? 3 : 2, pivot: p => [0, clamp(p[1], H * 0.1, mid[1]), 0], beat: 0 })
    // Cut vessels at the top: open pipes with lit throats.
    for (let i = 0; i < g.mouths; i++) { const a = a0 + i * GOLDEN, q = body.pull([Math.cos(a) * R * 0.45, H, Math.sin(a) * R * 0.45]), L = R * rng.range(0.5, 1.3), r = R * rng.range(0.12, 0.2), side = [Math.cos(a), 0, Math.sin(a)], pts = curve([mad(q.p, q.n, -r), mad(q.p, q.n, L * 0.4), add(mad(q.p, q.n, L * 0.7), mul(side, L * 0.3)), add(mad(q.p, q.n, L * 0.85), mul(side, L * 0.65))], ctx.k(14, 7)), e = pts[pts.length - 1], d = norm(sub(e, pts[pts.length - 2])); m.at().root(mid, [0, 1, 0], true).bind(0.1, 0); tube(m, pts, { keepRoot: true, sides: ctx.sides(16), cap: 'none', radius: t => r * (1.25 - 0.35 * Math.sin(t * Math.PI) + 0.12 * Math.sin(t * 34)), paint: t => m.flex(0).skin(0.5, 0.75).ink(pal.backAt(0.15 + t * 0.8), 0.6 + t * 0.4).glow(pal.glow, smooth(0.75, 1, t) * 0.4 * ctx.lit) }); m.bind(0.12, i / g.mouths); const fr = frame(e, d), RR = r * 1.1, c0 = m.n; crown({ ...ctx, rng }, m, fr, RR, crownOptions(rng, { ...g, tendrils: 7, tendrilLength: 3 }, { depth: 0.12, stalk: 0.9, lip: 0.28, centre: 'well', rim: 'bead', rimSize: 0.12, rimCover: 1, inner: 0, ruffle: 0, lobes: 0, ribs: 16, fill: 0, tendrilWidth: 0.07, glowAt: 'throat', clear: false })); for (let j = c0; j < m.n; j++) m.rootA.set([...mid, 0, 1, 0, 1], j * 7) } // the crown beats with its mouth
  },
})

defineFamily({
  id: 'eggbed', poster: 202, name: 'Eggbeds', habitat: 'rot', echo: 'finger limes and frogspawn', about: 'Clear eggs packed on a soft cushion, each with a seedling curled inside it, lit, and turning. A few have already opened.',
  height: [0.25, 1.8], skins: { plain: 4, spotted: 1, marbled: 1 }, roots: { web: 3, none: 1 }, nouns: ['roe', 'nest', 'clutch', 'brood', 'cradle'],
  genes: { arms: [12, 42, 24, 'Eggs', 'shape'], girth: [0.16, 0.34, 0.24, 'Egg size', 'shape'], spread: [0.2, 1], hatched: [0.05, 0.35, 0.2, 'Hatched', 'shape'], ...LIVE, beat: [0.1, 0.4], spark: [0.3, 1], rootReach: [1.2, 2.5] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, kind = ctx.once('kind', r => r.pick(['mound', 'ring', 'stairs', 'string'])), r0 = H * g.girth, W = H * mix(0.5, 1.3, g.spread), eggs = []
    const place = { mound: t => { const a = t * 40, q = Math.sqrt(t); return [Math.cos(a) * q * W, (1 - q * q) * H * 0.55, Math.sin(a) * q * W] }, ring: t => [Math.cos(t * TAU) * W, H * 0.16, Math.sin(t * TAU) * W], stairs: t => [Math.cos(t * 9) * W * (1 - t * 0.6), t * H * 0.75, Math.sin(t * 9) * W * (1 - t * 0.6)], string: t => [(t - 0.5) * W * 2.6, H * 0.2 + Math.abs(Math.sin(t * 8)) * H * 0.4, Math.sin(t * 5) * W * 0.6] }[kind]
    for (const b of pile(rng, { count: g.arms, spine: place, big: r0, small: r0 * 0.4, tight: 0.96, floor: H * 0.02 })) eggs.push(b)
    stock.roots(ctx, m, foot(W * 0.4))
    const bed = blob(eggs.map(e => ({ p: [e.p[0], Math.max(0, e.p[1] - e.r * 0.62), e.p[2]], r: e.r * 0.8 })), 0.9), o = rng.range(0, 99)
    // Bed and eggs are one body: every point beats, swells and closes about the ground under it, so packed eggs never slide through
    // each other or the bed. The seedlings' crowns keep their own motion.
    const crowns = []; ride(m, (p, i) => crowns.some(([a, b]) => i >= a && i < b) ? null : [H * 0.05, clamp(p[1] / H), 0.2, [p[0] * 0.8, 0, p[2] * 0.8], 0.03, 0.2], () => {
    implicit(m.at(), { ...bed, cell: r0 / (ctx.detail > 0.6 ? 7 : 4), write(x, y, z, nx, ny) { const k = fbm(x / r0 * 2 + o, y / r0 * 2, z / r0 * 2, 3); m.root([x * 0.8, 0, z * 0.8], [0, 1, 0], false).bind(0.02, 0.2).flex(0).skin(0.55, 0.85).ink(ctx.mark(pal.stemAt(clamp(0.35 + y / H * 0.8 + k * 0.5)), [x, y, z], 0.3), 0.45 + 0.55 * smooth(-0.6, 0.8, ny)).glow(pal.glow, smooth(0.1, 0.45, k) * 0.25 * ctx.lit) } })
    eggs.forEach((e, i) => { const out = norm(add(sub(e.p, [0, -H * 0.3, 0]), mul(rng.dir(), H * 0.1))), ph = i * 0.31; m.at().bind(0.05, ph); if (rng.chance(g.hatched)) { // an open cup and what came out of it
      m.at(frame(e.p, out), e.r); const lobes = rng.int(4, 6); surface(m, ctx.k(30, 12), ctx.k(12, 6), (u, v) => { const a = u * TAU, b = v * Math.PI * (0.56 + 0.16 * Math.cos(a * lobes)), k = 1 + 0.35 * v ** 4; return [Math.cos(a) * Math.sin(b) * k, -Math.cos(b), Math.sin(a) * Math.sin(b) * k] }, { loop: true, thin: true, paint: (u, v) => m.flex(0.06, v, ph).skin(0.85, 0.9, 0.2).ink(pal.discAt(0.3 + v * 0.7)).glow(pal.glow, v ** 6 * 0.6 * ctx.lit) })
      m.bind(0.1, ph); const c0 = m.n; crown({ ...ctx, rng }, m, frame(mad(e.p, out, -e.r * 0.2), out), e.r * 0.62, crownOptions(rng, { ...g, tendrils: 9, tendrilLength: 2.4 }, { depth: 1.3, stalk: 0.1, rimSize: 0.07, rimCover: 0.5, ribs: 20, inner: 0, clear: false, centre: rng.pick(['dome', 'pistil', 'pearl']) })); crowns.push([c0, m.n]) } else { embryo(ctx, m, e.p, e.r * 0.8, rng.next(), ph, { hold: mad(e.p, out, -e.r), axis: out }); ball(ctx, m, e.p, e.r, out, { clear: true, tone: 0.6, glow: 0.25, seed: ph, dent: rng.range(-0.06, 0.1) }) } })
    })
  },
})

defineFamily({
  id: 'gutvine', poster: 104, name: 'Gutvines', habitat: 'sky', echo: 'dodder and strangling vines', about: 'One fat tube, folded on itself like an intestine, climbing nothing. Slow gulps travel its whole length to the mouths at the ends.',
  height: [1, 7], skins: { banded: 3, plain: 2, mottled: 2 }, roots: { loops: 3, sprawl: 1, web: 1 }, nouns: ['gut', 'coil', 'gullet', 'knot', 'bowel'],
  genes: { girth: [0.035, 0.07], turns: [3, 8, 5, 'Folds', 'shape'], spread: [0.3, 1], wander: [0.2, 0.8], arms: [1, 4, 2, 'Tubes', 'shape'], tipSize: [0.7, 1.3], tendrils: [6, 18], tendrilLength: [0.8, 2], breath: [0.7, 1], tempo: [0.14, 0.4], run: [0.5, 1] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, G = new Grower(rng), n = Math.round(g.arms), kind = ctx.once('kind', r => r.pick(['coil', 'fold', 'knot'])), R = H * mix(0.14, 0.34, g.spread), r0 = H * g.girth
    for (let i = 0; i < n; i++) {
      const a0 = i / n * TAU + rng.next(), N = Math.round(g.turns * 22), s = rng.range(0, 50), top = H * rng.range(0.7, 0.95), nodes = []; let len = 0, prev = null
      for (let j = 0; j <= N; j++) { const t = j / N, w = smooth(0, 0.08, t), q = t * g.turns * TAU, y = t * top; let p = kind === 'coil' ? [Math.cos(q + a0) * R * (1 - t * 0.45), y + Math.sin(q * 2) * r0 * 0.6, Math.sin(q + a0) * R * (1 - t * 0.45)] : kind === 'fold' ? [Math.sin(q) * R * (1.1 + 0.35 * Math.sin(t * 5 + s)), y * 0.96 + Math.sin(q * 2 + s) * r0 * 0.5, Math.sin(q * 0.5 + a0) * R * 0.5 + (i - (n - 1) / 2) * r0 * 2.6] : [(Math.sin(q + a0) + 1.2 * Math.sin(q * 2)) * R * 0.5, y + Math.cos(q * 3) * r0, (Math.cos(q + a0) - 1.2 * Math.cos(q * 2)) * R * 0.5]
        p = [p[0] * w + Math.cos(a0) * r0 * 2 * (1 - w) + noise(t * 9 + s, 1, 0) * R * 0.35 * g.wander, Math.max(0, p[1]), p[2] * w + Math.sin(a0) * r0 * 2 * (1 - w) + noise(2, t * 9 + s, 0) * R * 0.35 * g.wander]; if (prev) len += dist(p, prev); prev = p; nodes.push({ p, r: r0 * mix(1.15, 0.6, t), len, phase: i * 0.2 }) }
      const l = { nodes, depth: 0, dir: norm(sub(nodes[N].p, nodes[N - 2].p)) }; G.limbs.push(l); G.tips.push({ limb: l, node: nodes[N], p: nodes[N].p, dir: norm(add(l.dir, [0, 0.5, 0])), r: r0 * 0.6, depth: 0 })
    }
    const sk = G.done(), puck = rng.range(60, 130); for (const l of sk.limbs) for (const q of l.nodes) q.flex = clamp(q.p[1] / H) * 0.9 // sways with height, not with its great length
    m.skin(0.55, 0.85); for (const l of sk.limbs) limbTube(ctx, m, l, { sides: 14, dense: 2.4, swell: (t, T) => 1 + 0.09 * Math.sin(T * puck * 6.283 * 0.5) + 0.14 * noise(T * 22, 3, 1), color: (t, T) => { const c = pal.backAt(clamp(0.1 + T * 0.85)), k = 0.5 + 0.5 * Math.sin(T * puck * 3.1416); return c.map(x => x * (0.62 + 0.45 * k)) }, glow: (t, T, a) => [pal.glow, Math.max(0, Math.cos(a)) ** 10 * 0.5 * ctx.lit] })
    stock.roots(ctx, m, sk)
    sk.tips.forEach((t, i) => { m.at().bind(t.node.flex, t.phase); crown({ ...ctx, rng }, m, frame(t.p, t.dir), r0 * 2.9 * g.tipSize, ctx.once('mouth', r => crownOptions(r, g, { depth: r.range(0.5, 1), stalk: 0.24, lip: 0.16, centre: r.pick(['mouth', 'tongues']), glowAt: 'throat', clear: false, rimSize: 0.05 }))) })
  },
})

defineFamily({
  id: 'tonguebed', poster: 205, name: 'Tonguebeds', habitat: 'meadow', echo: 'liverworts and hart’s-tongue fern', about: 'Fountains of thick, velvety tongues with a lit groove down the middle. They taste the air, and they curl if you come close.',
  height: [0.3, 2.6], skins: { plain: 2, mottled: 2, spotted: 3 }, roots: { none: 1, web: 2 }, nouns: ['tongue', 'lick', 'lapper', 'taster', 'velvet'],
  genes: { arms: [9, 34, 18, 'Tongues', 'shape'], girth: [0.05, 0.12, 0.08, 'Tongue width', 'shape'], spread: [0.4, 1], curl: [0.4, 1.5], fork: [0, 1, 0.3, 'Forked tips', 'shape'], restless: [0.6, 1.6], shy: [0.4, 1], breath: [0.1, 0.5], run: [0.4, 1] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, n = ctx.count(g.arms * 0.4) + Math.round(g.arms * 0.6), split = g.fork > 0.55 ? mix(0.2, 0.6, g.fork) : 0
    stock.roots(ctx, m, foot(H * 0.12)); m.at()
    for (let i = n - 1; i >= 0; i--) {
      const q = Math.sqrt((i + 0.4) / n), a = i * GOLDEN, L = H * mix(1.15, 0.7, q) * rng.range(0.8, 1.15), W = L * g.girth * rng.range(0.85, 1.2), N = ctx.k(20, 9), base = [Math.cos(a) * q * H * 0.12, -0.01, Math.sin(a) * q * H * 0.12], out = [Math.cos(a), 0, Math.sin(a)], side = [-Math.sin(a), 0, Math.cos(a)], path = [], tw = rng.range(-0.3, 0.3); let p = base, d = norm(add(mul(out, 0.15 + q * g.spread * 1.1), [0, 1, 0]))
      for (let j = 0; j <= N; j++) { path.push({ p, d }); p = mad(p, d, L / N); d = norm(rotate(d, side, -(0.25 + 1.7 * q * g.spread + (j / N > 0.62 ? g.curl * 9 * (j / N - 0.62) : 0)) / N)) }
      m.at().root(base, [0, 1, 0], true); const nu = ctx.k(16, 8)
      surface(m, nu, N, (u, v) => { const f = path[Math.round(v * N)], s = norm(add(side, mul(cross(f.d, side), tw * v))), nn = cross(s, f.d), t = u * TAU, w = W * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, v * 0.82 + 0.1)) ** 0.7) * Math.sqrt(Math.max(0, 1 - Math.max(0, (v - 0.86) / 0.14) ** 2)), x = Math.cos(t), groove = Math.sin(t) > 0 ? 0.55 * Math.exp(-x * x * 16) : 0, gap = split && v > 1 - split * 0.5 ? Math.sign(x || 1) * (v - (1 - split * 0.5)) * W * 1.6 : 0; return add(f.p, add(mul(s, x * w + gap), mul(nn, Math.sin(t) * w * 0.34 * (1 - groove)))) }, { loop: true, paint: (u, v, p) => { const x = Math.cos(u * TAU), top = Math.sin(u * TAU) > 0, gr = top ? Math.exp(-x * x * 26) : 0, c = pal.leafAt(clamp(0.15 + v * 0.8)); m.bind(v * 0.25, i * 0.13).flex(L * 0.3, v, i * 0.13).skin(0.6, 0.5 + gr * 0.4).ink(ctx.mark(c.map(k => k * (top ? 1 : 0.7)), p, v), 0.35 + 0.65 * smooth(0, 0.3, v)).glow(pal.glow, gr * (0.35 + 0.65 * v) * ctx.lit) } })
      const k = ctx.count(34); m.skin(0.6, 0.5); for (let j = 0; j < k; j++) { const v = rng.range(0.25, 0.94), u = rng.sign() * rng.range(0.25, 0.8), f = path[Math.round(v * N)], s = norm(add(side, mul(cross(f.d, side), tw * v))), nn = cross(s, f.d), w = W * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, v * 0.82 + 0.1)) ** 0.7); m.root(base, [0, 1, 0], true); m.held = true; turned(m, add(f.p, add(mul(s, u * w), mul(nn, Math.sqrt(1 - u * u) * w * 0.31))), norm(add(nn, mul(f.d, 0.5))), W * 0.05, PROFILES.nub, { sides: 5, paint: t => m.bind(v * 0.25, i * 0.13).flex(L * 0.3, v, i * 0.13).ink(pal.nubAt(0.2 + t * 0.8), 0.5 + 0.5 * t).glow(pal.glow2, t * 0.35 * ctx.lit) }); m.held = false }
    }
  },
})

defineFamily({
  id: 'sacling', poster: 104, name: 'Saclings', habitat: 'thicket', echo: 'milkweed and bladder campion', about: 'Tight, veined skins hung from arching canes, so full the light shows through. They drip, and whatever the drops land on begins to glow.',
  height: [0.8, 4.5], form: { weeping: 3, clump: 2, thicket: 1 }, stem: { smooth: 2, jointed: 1, ribbed: 1 }, cover: { bare: 3, cilia: 2 }, tip: { sac: 1 }, skins: { plain: 3, mottled: 2, spotted: 1 }, roots: { sprawl: 2, web: 1, none: 1 }, nouns: ['sac', 'udder', 'purse', 'bladder', 'weeper'],
  genes: { girth: [0.016, 0.03], arms: [3, 7], tiers: [1, 2], spread: [0.4, 0.9], droop: [0.1, 0.7], wander: [0.2, 0.6], coverLength: [0.3, 0.7], tipSize: [0.9, 1.5], breath: [0.3, 0.8], beat: [0.3, 0.9], tempo: [0.12, 0.35], veins: [0.5, 1] },
  headSize: 0.17, headGap: 1.1,
})
/** A taut hanging skin with vessels, nipples and a string of drops at each. It hangs from a stalk out of the cane's end,
 *  which curls over like a crook when the cane points up, so the cane never runs through the sac. */
ORGANS.sac = (ctx, m, f, R, tip) => {
  const { pal, rng } = ctx, o = ctx.once('sac', r => ({ long: r.range(1.2, 2.2), lobes: r.int(1, 4), nozzles: r.int(1, 6), clear: r.chance(0.35), ribs: r.int(5, 9), pinch: r.range(0.12, 0.3), drops: r.int(2, 4) })), ph = rng.next()
  const s0 = v => (o.pinch * (1 - v) ** 3 + Math.sin(Math.PI * Math.min(1, v ** 0.8 * 0.98 + 0.02)) ** 0.7 * (0.45 + 0.55 * v)) * 0.85, vein = (a, v) => Math.abs(Math.cos(a * o.ribs / 2 + Math.sin(v * 7 + a) * 0.5)) ** 22
  // The stalk: out of the cane's end, turning over until it points down, far enough round that no part of the cane is inside the sac.
  const b0 = m.b[0], b1 = m.b[1], d = f.y, down = [0, -1, 0], c = -d[1], rc = Math.min(tip?.r ?? R * 0.06, R * 0.12), rk = rc * 1.15, wide = 0.85 * 1.2
  const out = norm([f.o[0] + d[0] * 0.1, 0, f.o[2] + d[2] * 0.1]), side = sub(out, mul(d, dot(out, d))), n0 = add(sub(down, mul(d, c)), mul(side, 0.35 * (1 - Math.hypot(d[0], d[2])))), n = len(n0) > 1e-3 ? norm(n0) : f.x, turn = Math.acos(clamp(c, -1, 1))
  const hangAt = q => norm(add(down, mul(n, 0.12 + 0.1 * (1 - c)))), arc = (q, a) => add(f.o, add(mul(d, q * Math.sin(a)), mul(n, q * (1 - Math.cos(a)))))
  const top = q => mad(arc(q, turn), hangAt(q), R * 0.12), inside = (q, P) => { const E = top(q), h = hangAt(q), w = sub(P, E), v = dot(w, h) / (o.long * R); return v > -0.05 && v < 1.05 && len(sub(w, mul(h, v * o.long * R))) < (wide * Math.sin(Math.PI * clamp(v * 0.9 + 0.1)) ** 0.5 + 0.08) * R + rc }
  let q = R * 0.12; while (q < R * 1.4 && [0.3, 0.6, 1, 1.5, 2, 2.6].some(s => inside(q, mad(f.o, d, -s * R)))) q += R * 0.06
  const hang = hangAt(q), E = top(q), N = Math.max(3, Math.round(turn * 4)), path = [mad(f.o, d, -rc * 0.6), ...Array.from({ length: N + 1 }, (_, i) => arc(q, turn * i / N)), mad(E, hang, -R * 0.04), mad(E, hang, R * 0.06)]
  const T = tip?.node?.t ?? 1; m.skin(0.3, 0.5)
  limbTube(ctx, m, { nodes: path.map((p, i) => ({ p, r: mix(rc * 0.92, rk, smooth(0, 1, i / (path.length - 1))), flex: b0, phase: b1, t: T })), dir: d }, { sides: 8, dense: 3, color: t => pal.stemAt(T).map((x, i) => mix(x, pal.backAt(0.2)[i], smooth(0.6, 1, t))) })
  m.bind(b0, b1).at(frame(E, hang, f.x), R)
  // The top domes in round the stalk, the bottom closes to a point; more rows go to the dome.
  const V1 = 0.08, cap = s0(V1), rn = rk * 0.85 / R, shape = v => v < V1 ? rn + (cap - rn) * Math.sqrt(1 - (1 - v / V1) ** 2) : s0(v), vOf = w => w < 0.2 ? w / 0.2 * V1 : V1 + (w - 0.2) / 0.8 * (1 - V1)
  // Clear sacs show their seeds, each hanging on a thread from the end of the stalk.
  if (o.clear) for (let i = 0; i < 12; i++) { const a = i * GOLDEN, r = 0.4 * Math.sqrt(i / 12), y = o.long * rng.range(0.6, 0.85), e = [Math.cos(a) * r, y, Math.sin(a) * r], at = y => [0, 1, 2].map(k => mix([0, 0.05, 0][k], e[k], (y - 0.05) / (e[1] - 0.05))); rng.dir()
    tube(m, [0, 0.33, 0.66, 1].map(t => { const p = at(mix(0.05, e[1], t)); return [p[0] * (1 + 0.15 * Math.sin(t * Math.PI)), p[1], p[2] * (1 + 0.15 * Math.sin(t * Math.PI))] }), { sides: 3, cap: 'none', radius: () => 0.012, paint: t => m.flex(0.12, mix(0.05, e[1], t) / o.long * 0.85, ph).skin(0.7, 0.6).ink(pal.threadAt(0.4 + t * 0.6)).glow(pal.glow, t * 0.4 * ctx.lit) })
    turned(m, e, [0, 1, 0], 0.09, PROFILES.ball, { sides: ctx.sides(8), paint: v => m.flex(0.12, (e[1] + v * 0.18) / o.long * 0.85, ph).skin(0.7, 0.8).ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) }) }
  surface(m, ctx.k(48, 18), ctx.k(26, 10), (u, w) => { const v = vOf(w), a = u * TAU, r = shape(v) * (1 + 0.13 * Math.cos(a * o.lobes + 1) * v * (o.lobes > 1 ? 1 : 0) + 0.035 * vein(a, v) * Math.sin(Math.PI * v)); return [Math.cos(a) * r, v * o.long, Math.sin(a) * r] }, { loop: true, glass: o.clear, paint: (u, w, p) => { const v = vOf(w), k = vein(u * TAU, v) * Math.sin(Math.PI * v) ** 0.5, c = pal.backAt(clamp(0.2 + v * 0.75)); m.flex(0.12, v * 0.85, ph).skin(o.clear ? 0.85 - k * 0.4 : 0.9, 0.85).ink(ctx.mark(c.map((x, i) => mix(x, pal.throat[i], k * 0.6)), m.world(p), 0.7), 0.6 + 0.4 * v).glow(pal.glow, clamp(k * 0.75 + smooth(0.5, 1, v) * 0.18) * ctx.lit) } })
  // Nipples, and from each a string of drops, every one hanging by its neck from the point of the one above.
  for (let i = 0; i < o.nozzles; i++) {
    const a = i / o.nozzles * TAU, r = o.nozzles > 1 ? 0.34 : 0, y = o.long * (o.nozzles > 1 ? 0.95 : 1), L = 0.28, x = Math.cos(a) * r * 1.2, z = Math.sin(a) * r * 1.2
    tube(m, [[Math.cos(a) * r, y - 0.08, Math.sin(a) * r], [Math.cos(a) * r * 1.15, y + L * 0.5, Math.sin(a) * r * 1.15], [x, y + L, z]], { sides: ctx.sides(9), radius: t => mix(0.13, 0.055, t ** 0.6) * (1 + 0.3 * smooth(0.8, 1, t)), paint: t => m.flex(0.12, mix(0.85, 0.94, t), ph).skin(0.7, 0.8).ink(pal.backAt(0.5 + t * 0.5)).glow(pal.glow, t * 0.5 * ctx.lit) })
    let y2 = y + L + 0.04; for (let k = 0; k < o.drops; k++) { const s = 0.06 * (1 - k * 0.22), al = mix(0.94, 1, (k + 1) / o.drops); turned(m, [x, y2, z], [0, 1, 0], s, PROFILES.drop, { sides: ctx.sides(8), paint: () => m.flex(0.12, al, ph).skin(0.9, 1).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) }); y2 += s * 3.4 }
  }
  m.at()
}
