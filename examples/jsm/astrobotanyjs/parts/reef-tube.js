// Tube sponges: clusters of open chimneys. Each wall is one surface up the outside, over a ruffled lip and down the inside
// to a floor that glows, so the light comes out of the mouths. Walls fold, ridge, net or knob; each mouth breathes out threads.
import { add, clamp, cross, curve, dist, GOLDEN, lerp, mad, mix, mul, norm, perp, smooth, steer, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { cells, fbm } from '../core/noise.js'
import { PointGrid } from '../core/implicit.js'
import { blend } from '../core/color.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS } from './stems.js'
import { bandPhases } from './reef-kit.js'
import { ORGANS } from './organs.js'
import { GROWTHS } from './growths.js'

const out = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]
const banded = sk => (bandPhases(sk.limbs, sk.tips), sk)
/** Nearest point of a limb's axis to p: { c, r radius there, e distance }. */
const axisNear = (l, p) => {
  let o = { c: l.nodes[0].p, r: l.nodes[0].r, e: 1e9 }
  for (let i = 1; i < l.nodes.length; i++) {
    const a = l.nodes[i - 1], b = l.nodes[i], d = sub(b.p, a.p), u = clamp(((p[0] - a.p[0]) * d[0] + (p[1] - a.p[1]) * d[1] + (p[2] - a.p[2]) * d[2]) / ((d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) || 1e-12)), c = mad(a.p, d, u), e = dist(p, c)
    if (e < o.e) o = { c, r: mix(a.r, b.r, u), e }
  }
  return o
}
/** For a point near a limb: the offset from the limb's axis to its wall in that direction. */
const wallOffset = l => p => { const { c, r } = axisNear(l, p); return mul(norm(sub(p, c)), r) }

/** A cluster from one foot: chimneys of mixed heights leaning out a little, the tallest near the middle. */
FORMS.chimneyCluster = (rng, g) => {
  const G = new Grower(rng), H = g.height, n = clamp(Math.round(g.arms), 1, 9), a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) {
    const q = n === 1 ? 0 : Math.sqrt((i + 0.5) / n), a = a0 + i * GOLDEN, r = H * g.girth * rng.range(0.7, 1.15) * (1.1 - q * 0.35), L = H * (n === 1 ? 1 : rng.range(0.45, 1) * (1.05 - q * 0.45))
    G.limb([Math.cos(a) * q * r * 1.8 * Math.sqrt(n), 0, Math.sin(a) * q * r * 1.8 * Math.sqrt(n)], out(a, q * mix(0.1, 0.55, g.spread) + g.lean * 0.2), L, { r0: r * 0.85, r1: r * rng.range(1.0, 1.25), steps: 12, wander: g.wander * 0.4, rise: 0.25, flare: g.flare * 0.6, depth: 0 })
  }
  return banded(G.done())
}

/** One or two leading tubes that bud side chimneys, which turn up and open on their own. */
FORMS.chimneyBranch = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth * 0.85, n = rng.int(1, 2), a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) {
    const main = G.limb([i * r * 2, 0, 0], out(a0 + i * Math.PI, 0.15 + g.lean * 0.3), H * rng.range(0.75, 1), { r0: r, r1: r * 1.1, steps: 14, wander: g.wander * 0.5, rise: 0.2, flare: g.flare * 0.5 })
    for (let k = 0, m = rng.int(2, 2 + Math.round(g.arms * 0.5)); k < m; k++) {
      const f = G.at(main, rng.range(0.08, 0.6)), a = a0 + k * 2.4 + rng.range(-0.4, 0.4), side = norm(add(out(a, 1.3), [0, 0.2, 0]))
      G.limb(mad(f.p, side, f.r * 0.6), norm(add(side, [0, 0.6, 0])), H * rng.range(0.2, 0.45), { r0: f.r * rng.range(0.4, 0.6), r1: f.r * rng.range(0.5, 0.8), steps: 10, wander: g.wander * 0.6, rise: 0.25, depth: 1, from: f }).parent = main
    }
  }
  return banded(G.done())
}

/** A single wide barrel, thick-walled, with a few small vents round its foot. */
FORMS.barrel = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * mix(0.24, 0.4, g.spread)
  G.limb([0, 0, 0], out(rng.range(0, TAU), g.lean * 0.15), H, { r0: r * 0.7, r1: r * rng.range(1.05, 1.3), steps: 14, wander: 0.05, flare: 0.3, swell: rng.range(0, 0.25) })
  const main = G.limbs[0]
  for (let k = 0, m = rng.int(0, 3); k < m; k++) { const a = rng.range(0, TAU), L = H * rng.range(0.2, 0.35); G.limb([Math.cos(a) * r * 1.05, 0, Math.sin(a) * r * 1.05], out(a, 0.3), L, { r0: r * 0.22, r1: r * 0.26, steps: 8, rise: 0.4, depth: 1 }).parent = main }
  return banded(G.done())
}

/** The wall habit of one plant, shared by its stem and its mouths. */
export const chimneyHabit = ctx => ctx.once('chimney', q => ({
  wall: q.weighted({ folded: 3, ridged: 2, netted: 3, knobbed: 2 }), folds: q.int(7, 15), fold: q.range(0.1, 0.22), twist: q.range(-2, 2), rings: q.range(10, 22), spiral: q.chance(0.6) ? q.int(1, 3) : 0,
  ruffle: (ctx.g.ruffle ?? 0.5) * q.range(0.04, 0.14), waves: q.int(4, 9), flare: q.range(0.05, 0.3), wallT: q.range(0.1, 0.2), cell: q.range(2.6, 4.2), deep: q.range(0.6, 0.85), ph: q.range(0, 6),
}))

/** Radius multiplier of the outer wall at angle a, height t along the chimney, for a chimney of length L and radius r. */
function relief(o, a, t, L, r, inner) {
  const top = smooth(0.82, 1, t), foot = smooth(0, 0.12, t) * o.depth
  if (o.wall === 'folded') { const b = a * o.kf / 2 + o.twist * t + o.ph, c = o.split ? mix(Math.abs(Math.cos(b)), Math.abs(Math.cos(b * 2)), smooth(0.45, 0.7, t)) : Math.abs(Math.cos(b)); return 1 + o.fold * foot * (1 - top * 0.5) * (c ** 0.6 * 2 - 1) * (inner ? 0.8 : 1) }
  if (o.wall === 'ridged') { if (inner) return 1; const s = Math.sin(t * L / r * o.rings * 0.06 * TAU + a * o.spiral + 0.6 * Math.sin(a * 3 + t * 7)); return 1 + 0.08 * foot * (1 - top) * s }
  if (o.wall === 'netted') { if (inner) return 1; const k = o.cell * 2 / TAU, [f1, f2] = cells(Math.cos(a) * k + o.ph, t * L / (TAU * r) * o.cell * 2, Math.sin(a) * k); return 1 - Math.min(0.16 * foot, o.wallT * 0.55) * (1 - top) * smooth(0.03, 0.14, f2 - f1) } // never deeper than the wall
  if (inner) return 1
  const k = o.cell * 1.5 / TAU, [f1] = cells(Math.cos(a) * k + o.ph, t * L / (TAU * r) * o.cell * 1.5, Math.sin(a) * k); return 1 + 0.22 * foot * (1 - top) * smooth(0.45, 0.05, f1) ** 1.5
}

/**
 * Open chimneys along every limb: a closed foot, the outer wall, a lip that flares and ruffles, the inner wall and a glowing floor.
 * Light comes from inside: the inner wall glows more the deeper it goes.
 */
STEMS.chimney = (ctx, m, sk) => {
  const { pal, rng } = ctx, habit = chimneyHabit(ctx), H = ctx.height, seed = rng.range(0, 99)
  m.at().skin(0.55, 0.35)
  for (const l of sk.limbs) {
    // This chimney's own relief, kept for the mouth that sits on it. A side chimney also moves out with its parent's wall as
    // the parent swells: pivoted at its own axis less the offset from the parent's axis to the parent's wall beside it. A vent
    // on a far fatter body keeps the rhythm of the wall where it joins, or a wave up that body would shear it row from row.
    const o = { ...habit }, on = l.parent ? wallOffset(l.parent) : null, roots = new Map(), rigid = l.parent && l.parent.nodes[0].r > l.nodes[0].r * 3
    o.depth = clamp(l.nodes[l.nodes.length - 1].r / (H * 0.07), 0.8, 1.9) // wide chimneys carry deeper relief
    const pts = curve(l.nodes.map(n => [...n.p, n.r, n.flex, n.phase, n.t]), Math.max(8, Math.round((l.nodes.length - 1) * 2 * ctx.fine))), fs = frames(pts.map(p => p.slice(0, 3))), L = fs.length_, N = fs.length - 1
    const R = t => { const f = clamp(t) * N, i = Math.min(N - 1, Math.floor(f)), u = f - i; return mix(pts[i][3], pts[i + 1][3], u) }
    const F = t => { const f = clamp(t) * N, i = Math.min(N - 1, Math.floor(f)), u = f - i, a = fs[i], b = fs[i + 1], x = norm(lerp(a.x, b.x, u)), y = norm(lerp(a.y, b.y, u)); return { o: lerp(a.o, b.o, u), x, y, z: cross(x, y) } } // rows between frames must not collapse
    const rEnd = R(1), w = rEnd * o.wallT, lipR = w * 0.5, cap = Math.max(6, Math.round(Math.sqrt(90000 * ctx.detail / sk.limbs.length / 3))), nu = Math.min(cap, o.wall === 'folded' ? Math.round(clamp(ctx.k(o.folds * 10, 12), 24, 120)) : ctx.k(Math.max(24, Math.min(80, Math.round(rEnd / H * 1000))), 12)), A = Math.max(4, Math.round(clamp(nu * L / (TAU * rEnd) * 0.75, Math.min(12, cap), Math.min(150, 110000 * ctx.detail / (sk.limbs.length * nu))))), B = ctx.k(7, 4), C = ctx.k(Math.max(8, Math.round(L / rEnd * 1.6)), 5), floor = l.depth ? 0.55 : 1 - o.deep
    // Profile rows: [t along the axis, radial offset in units of the local radius (or absolute for the lip), height offset, zone, z 0..1].
    const rows = [{ t: 0, k: 0, zone: -1, z: 0 }]
    for (let i = 0; i <= A; i++) rows.push({ t: i / A, k: 1, zone: 0, z: i / A })
    for (let i = 1; i < B; i++) { const b = i / B * Math.PI; rows.push({ t: 1, k: 1, lip: [Math.cos(b) * lipR - lipR, Math.sin(b) * lipR * 1.5], zone: 1, z: i / B }) }
    for (let i = 0; i <= C; i++) { const t = mix(1, floor, i / C); rows.push({ t, k: 1, inner: true, zone: 2, z: i / C }) }
    rows.push({ t: floor, k: 0, inner: true, zone: 3, z: 1, sink: w })
    o.kf = Math.max(3, Math.min(o.folds, Math.floor(nu / 5))); o.split = nu >= o.kf * 10 // folds the grid can carry, five columns each
    const nv = rows.length - 1
    const pos = (u, v) => {
      const q = rows[Math.round(v * nv)], a = u * TAU, f = F(q.t), r0 = R(q.t), up = smooth(0.8, 1, q.t), flare = 1 + o.flare * up * up
      let rad = q.k * r0 * flare * relief(o, a, q.t, L, r0, q.inner), lift = 0
      if (q.inner && q.k) rad -= w * relief(o, a, q.t, L, r0, true)
      if (q.lip) { rad += q.lip[0]; lift = q.lip[1] }
      lift += o.ruffle * rEnd * up ** 2 * (Math.sin(a * o.waves + o.ph) + 0.35 * Math.sin(a * (o.waves * 2 + 1) + o.ph * 2)) - (q.sink ?? 0)
      const c = Math.cos(a) * rad, s = Math.sin(a) * rad
      return [f.o[0] + f.x[0] * c + f.z[0] * s + f.y[0] * lift, f.o[1] + f.x[1] * c + f.z[1] * s + f.y[1] * lift, f.o[2] + f.x[2] * c + f.z[2] * s + f.y[2] * lift]
    }
    const at = (t, k) => { const f = clamp(t) * N, i = Math.min(N - 1, Math.floor(f)); return mix(pts[i][k], pts[i + 1][k], f * 1 - i) }
    // Where the mouth's parts go: the lip at angle a ({ c centre of its round, side, up, w half its width, h half its height })
    // and the inner wall at height t.
    const ruffle = a => o.ruffle * rEnd * (Math.sin(a * o.waves + o.ph) + 0.35 * Math.sin(a * (o.waves * 2 + 1) + o.ph * 2))
    l.clear = p => sk.limbs.reduce((d, k) => k === l ? d : Math.min(d, (q => q.e - q.r * (1 + o.flare) * 1.2)(axisNear(k, p))), 1e9) // room to the other chimneys' walls
    l.lip = a => { const f = F(1), side = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))); return { c: mad(mad(f.o, side, R(1) * (1 + o.flare) * relief(o, a, 1, L, R(1), false) - lipR), f.y, ruffle(a)), side, up: f.y, w: lipR, h: lipR * 1.5 } }
    l.inner = (a, t) => { const f = F(t), r0 = R(t), up = smooth(0.8, 1, t), side = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))); return { p: mad(mad(f.o, side, r0 * (1 + o.flare * up * up) * relief(o, a, t, L, r0, true) - w * relief(o, a, t, L, r0, true)), f.y, ruffle(a) * up * up), side, up: f.y } }
    surface(m, nu, nv, pos, {
      loop: true, paint: (u, v, p) => {
        const q = rows[Math.round(v * nv)], a = u * TAU, T = at(q.t, 6), r0 = R(q.t), cloud = fbm(p[0] * 3 / H + seed, p[1] * 3 / H, p[2] * 3 / H, 2), fq = F(q.t)
        if (!roots.has(q.t)) roots.set(q.t, on ? sub(fq.o, on(fq.o)) : fq.o)
        m.root(roots.get(q.t), fq.y, false).bind(rigid ? pts[0][4] : at(q.t, 4), rigid ? pts[0][5] : at(q.t, 5)).flex(0) // the wall swells round its own axis
        let c, ao = 1, g = 0
        if (q.zone <= 0) { const rel = relief(o, a, q.t, L, r0, false), groove = smooth(-0.02, 0.12, 1 - rel), crest = smooth(0.02, 0.15, rel - 1); c = blend(pal.stemAt(clamp(T * 0.8 + 0.1 + cloud * 0.15)), pal.top, smooth(0.6, 1, q.t) * 0.5 + crest * 0.4).map(x => x * (1 - groove * 0.35)); ao = ctx.ground(p) * (0.8 + 0.2 * (1 - groove)); if (o.wall === 'netted') g = groove * 0.12 * smooth(0.3, 0.9, q.t) }
        else if (q.zone === 1) c = blend(pal.rim, pal.tip, Math.sin(q.z * Math.PI) * 0.6)
        else { c = pal.discAt(clamp(1 - q.z * 0.9 + cloud * 0.2)); ao = 0.55 + 0.45 * (1 - q.z); g = smooth(0.15, 1, q.z) * 0.9 }
        m.ink(ctx.mark(c, p, T), ao).skin(q.zone >= 2 ? 0.75 : 0.55, q.zone === 1 ? 0.55 : 0.35).glow(q.zone >= 2 ? pal.glow : pal.glow2, g * ctx.lit)
      },
    })
  }
  m.at()
}

/** The mouth: a crowded rim of soft nubs round the lip, set from the same ruffle as the wall so they sit on it. */
ORGANS.osculum = (ctx, m, f, R, tip) => {
  const { pal, rng } = ctx, o = chimneyHabit(ctx), r = (tip?.r ?? R) * (1 + o.flare), w = (tip?.r ?? R) * o.wallT, n = ctx.count(Math.round(clamp(r / ctx.height * 2600, 50, 480))), size = clamp(w * 0.28, ctx.height * 0.003, ctx.height * 0.0105)
  const lip = tip?.limb?.lip // the lip as the wall drew it, folds and all: nubs set on a plain ring float off a folded lip
  m.skin(0.6, 0.55)
  for (let i = 0; i < n; i++) {
    const a = i * GOLDEN * 3 + rng.range(-0.05, 0.05), b = rng.range(-0.6, 1.9), lift = o.ruffle * (tip?.r ?? R) * (Math.sin(a * o.waves + o.ph) + 0.35 * Math.sin(a * (o.waves * 2 + 1) + o.ph * 2)), side = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
    const L = lip?.(a), nn = L ? norm(add(mul(L.side, Math.cos(b)), mul(L.up, Math.sin(b)))) : norm(add(mul(side, Math.cos(b)), mul(f.y, Math.sin(b))))
    const p = L ? add(L.c, add(mul(L.side, Math.cos(b) * L.w * 0.65), mul(L.up, Math.sin(b) * L.h * 0.65))) : add(add(f.o, mul(side, r - w * 0.5)), add(mul(f.y, lift + w * 0.2), mul(nn, w * 0.4))), k = size * rng.range(0.7, 1.3), ph = rng.next()
    if (tip?.limb?.clear && tip.limb.clear(p) < k * 3.5 + ctx.height * 0.012) continue // pressed against another chimney, it would slide on it
    turned(m, p, norm(add(nn, mul(rng.dir(), 0.2))), k, PROFILES.nub, { sides: ctx.sides(5), paint: v => m.flex(k * 1.2, v, a / TAU + ph * 0.1).ink(pal.nubAt(0.35 + v * 0.65), 0.55 + 0.45 * v).glow(pal.glow2, v > 0.75 ? 0.5 * ctx.lit : 0) })
  }
  m.flex(0)
}

/** Breath: fine threads let out of each mouth, rising, then carried off by the current like smoke. The threads of one mouth
 *  are one plume: each leaves from the inner wall just below the lip and follows the mouth's own path, opening a little as
 *  it rises, so they never cross and those that lie together sway and beat together. A plume combs past the plumes before
 *  it, and a thread ends before it would lie on another plume or another chimney: resting there, the two would slide apart. */
GROWTHS.exhale = (ctx, m, sk) => {
  const { pal, rng } = ctx, H = ctx.height, per = Math.max(4, Math.round((ctx.g.tendrils ?? 10) * 1.4)), o = chimneyHabit(ctx), M = H * 0.012, comb = H * 0.06, laid = new PointGrid(comb), wr = H * 0.0042 * 1.15
  const walls = sk.limbs.flatMap(l => l.nodes.slice(1).map((b, i) => ({ l, a: l.nodes[i].p, b: b.p, r: Math.max(l.nodes[i].r, b.r) * (1 + o.flare) * 1.15 + M })))
  const near = (p, own) => walls.some(s => { if (s.l === own) return false; const d = sub(s.b, s.a), u = clamp(((p[0] - s.a[0]) * d[0] + (p[1] - s.a[1]) * d[1] + (p[2] - s.a[2]) * d[2]) / ((d[0] * d[0] + d[1] * d[1] + d[2] * d[2]) || 1e-12)); return dist(p, mad(s.a, d, u)) < s.r })
  m.at()
  sk.tips.forEach((t, mouth) => {
    const n = Math.max(2, Math.round(per * clamp(t.r / (H * 0.08), 0.4, 1.6) * Math.min(1, ctx.detail * 2))), beat = rng.next(), L = H * (ctx.g.tendrilLength ?? 1) * rng.range(0.25, 0.6), N = ctx.k(16, 6), q = rng.range(0, 6)
    const others = (c, r) => laid.near(c[0], c[1], c[2], r).filter(e => e.data !== mouth)
    // The mouth's path, from its middle: straight up until clear of the lip and its nubs, then bending away.
    const clear = t.r * (o.ruffle * 1.4 + o.wallT) + H * 0.04, up = c => (c[0] - t.p[0]) * t.dir[0] + (c[1] - t.p[1]) * t.dir[1] + (c[2] - t.p[2]) * t.dir[2]
    const path = [t.p]; let p = t.p, d = t.dir, j0 = N
    for (let j = 1; j <= N; j++) {
      if (up(p) < clear) { p = mad(p, t.dir, L / N); path.push(p); continue }
      j0 = Math.min(j0, j - 1)
      const push = others(p, comb).reduce((v, e) => { const k = sub(p, e.p), l = Math.hypot(...k) || 1e-9; return mad(v, k, 1 / (l * l)) }, [0, 0, 0])
      p = mad(p, d, L / N); path.push(p); d = norm(add(steer(d, norm(add(ctx.drift, [0, 0.5, 0])), 2.2 / N * (0.3 + j / N)), mul([Math.cos(q + j * 0.8), 0.2, Math.sin(q + j * 0.6)], 0.06)))
      if (Math.hypot(...push) > 1e-9) d = steer(d, norm(push), 0.5)
    }
    const mine = []
    for (let i = 0; i < n; i++) {
      const a = (i + rng.range(-0.3, 0.3)) / n * TAU, x = perp(t.dir), side = add(mul(x, Math.cos(a)), mul(cross(t.dir, x), Math.sin(a))), w = t.limb?.inner?.(a, 0.95)
      const start = w ? mad(w.p, w.side, wr * 0.6) : mad(add(t.p, mul(side, t.r * 0.6)), t.dir, -t.r * 0.4), off = sub(start, t.p), ax = mul(t.dir, off[0] * t.dir[0] + off[1] * t.dir[1] + off[2] * t.dir[2]), lat = sub(off, ax)
      const pts = [], blocked = c => c[1] < M || near(c, t.limb) || others(c, H * 0.008 + wr * 2).length > 0 // surfaces, not centres, must stay apart
      for (let j = 0; j <= N; j++) {
        const c = add(add(path[j], ax), mul(lat, 1 + 0.35 * Math.max(0, j - j0) / N))
        if (j > 1) { const b = pts.at(-1), k = Math.ceil(dist(b, c) / (M * 0.8)); let hit = false; for (let s = 1; s <= k && !hit; s++) hit = blocked(lerp(b, c, s / k)); if (hit) break } // threads cross between their points
        pts.push(c)
      }
      if (pts.length < 5) continue
      mine.push(pts)
      const Lr = L * (pts.length - 1) / N
      m.bind(t.flex, t.phase)
      tube(m, pts, { sides: ctx.sides(5), radius: s => H * 0.0042 * (1.15 - 0.75 * s + 0.5 * Math.exp(-((s - 0.95) ** 2) * 400)), cap: 'point', paint: s => m.flex(Lr * 0.5, s, beat).skin(0.8, 0.45).ink(pal.threadAt(0.2 + s * 0.8), 0.7 + 0.3 * s).glow(pal.glow2, (s > 0.9 ? 0.8 : 0.03 + 0.08 * s) * ctx.lit) })
    }
    for (const pts of mine) for (let i = 2; i < pts.length; i++) for (let k = Math.ceil(dist(pts[i - 1], pts[i]) / (M * 0.8)), j = 1; j <= k; j++) laid.add(lerp(pts[i - 1], pts[i], j / k), mouth)
  })
}
