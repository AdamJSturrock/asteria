// Organ pipes: packed tubes, each with a crown of feathers that is spread wide, half open or drawn back into the tube.
// Feathers are a rachis and a scalloped vane drawn from both sides, banded, with a lit eye at the tip.
import { add, clamp, cross, curve, dot, GOLDEN, lerp, mad, mix, mul, norm, perp, smooth, steer, sub, TAU } from '../core/math.js'
import { frames, surface, tube, turned } from '../core/shapes.js'
import { blend } from '../core/color.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS } from './stems.js'
import { ORGANS } from './organs.js'
import { bandPhases, roomOf } from './reef-kit.js'

const UP = [0, 1, 0]
/** Stiffen a colony, and give each tip clear(p): room to the rest of the colony (all but the end of its own pipe). */
const rigid = (sk, k) => {
  for (const l of sk.limbs) { for (const q of l.nodes) q.flex *= k; for (let j = l.nodes.length - 1, d = 0; j >= 0; j--) { if (j < l.nodes.length - 1) d += Math.hypot(...sub(l.nodes[j + 1].p, l.nodes[j].p)); l.nodes[j].tip = d } }
  for (const t of sk.tips) t.flex *= k
  bandPhases(sk.limbs, sk.tips); return roomOf(sk)
}

/** A packed block: parallel tubes on a loose hex grid inside a lobed footprint, under a domed top, tied by platforms. */
FORMS.pipeBlock = (rng, g) => {
  const H = g.height, r = H * mix(0.025, 0.045, g.bulk ?? 0.5), gap = r * 2.5, Rf = H * mix(0.3, 0.55, g.spread), lob = rng.int(2, 5), ph = rng.range(0, TAU), G = new Grower(rng), cs = []
  for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) {
    const x = (i + (j & 1) * 0.5) * gap + rng.range(-0.15, 0.15) * gap, z = j * gap * 0.87 + rng.range(-0.15, 0.15) * gap, d = Math.hypot(x, z), a = Math.atan2(z, x)
    if (d < Rf * (0.75 + 0.25 * Math.sin(a * lob + ph)) && cs.length < 44) cs.push([x, z, d])
  }
  const top = d => H * (1 - 0.45 * (d / Rf) ** 2)
  for (const [x, z, d] of cs) G.limb([x, 0, z], norm([x * 0.15 / Rf, 1, z * 0.15 / Rf]), top(d) * rng.range(0.8, 1), { r0: r * 1.05, r1: r * rng.range(0.9, 1.05), steps: 6, wander: 0.05 })
  const sk = rigid(G.done(), 0.06), n = rng.int(2, 4)
  sk.platforms = Array.from({ length: n }, (_, i) => ({ y: H * mix(0.18, 0.7, (i + rng.range(0.2, 0.8)) / n), r }))
  return sk
}

/** Long tubes from one foot, splaying and bending, the longest near the middle: a vent colony. */
FORMS.pipeSplay = (rng, g) => {
  const H = g.height, n = clamp(Math.round(g.arms * 2), 5, 22), r = H * mix(0.016, 0.03, g.bulk ?? 0.5), G = new Grower(rng), a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) { const q = Math.sqrt((i + 0.5) / n), a = a0 + i * GOLDEN, L = H * rng.range(0.55, 1) * (1.05 - q * 0.4); G.limb([Math.cos(a) * q * r * 2.6 * Math.sqrt(n), 0, Math.sin(a) * q * r * 2.6 * Math.sqrt(n)], norm([Math.cos(a) * q * mix(0.2, 0.8, g.spread), 1, Math.sin(a) * q * mix(0.2, 0.8, g.spread)]), L, { r0: r * 1.1, r1: r * rng.range(0.8, 1), steps: 12, wander: g.wander * 0.5, rise: 0.3 - g.droop * 0.5, flare: 0.3 }) }
  return rigid(G.done(), 0.35)
}

/** A rising spiral of pipes, each a little taller than the last. */
FORMS.pipeSpiral = (rng, g) => {
  const H = g.height, n = rng.int(10, 22), r = H * mix(0.018, 0.032, g.bulk ?? 0.5), G = new Grower(rng), turns = rng.range(1.2, 2.2), R = H * mix(0.15, 0.35, g.spread), a0 = rng.range(0, TAU)
  for (let i = 0; i < n; i++) { const s = i / (n - 1), a = a0 + s * turns * TAU, d = R * (0.35 + 0.65 * s); G.limb([Math.cos(a) * d, 0, Math.sin(a) * d], norm([Math.cos(a) * 0.08, 1, Math.sin(a) * 0.08]), H * mix(0.2, 1, s ** 0.9), { r0: r * 1.05, r1: r, steps: 8, wander: 0.08 }) }
  return rigid(G.done(), 0.1)
}

/** A mat: short sinuous pipes crowded over a low mound, lying along it before they turn up, like a worm reef. */
FORMS.pipeMat = (rng, g) => {
  const H = g.height, n = clamp(Math.round(g.arms * 3), 10, 30), r = H * mix(0.035, 0.06, g.bulk ?? 0.5), R = H * mix(0.8, 1.5, g.spread), G = new Grower(rng)
  for (let i = 0; i < n; i++) {
    const q = Math.sqrt((i + 0.5) / n), a = i * GOLDEN + rng.range(-0.3, 0.3), p = [Math.cos(a) * q * R * 0.6, r * 0.6, Math.sin(a) * q * R * 0.6], d = norm([Math.cos(a + rng.range(-1, 1)), 0.12, Math.sin(a + rng.range(-1, 1))])
    G.limb(p, d, H * rng.range(0.35, 0.75), { r0: r, r1: r * rng.range(0.85, 1), steps: 10, wander: 0.6 + g.wander, rise: 1.4, depth: 0 })
  }
  const sk = G.done(); for (const l of sk.limbs) for (const q of l.nodes) q.p[1] = Math.max(q.p[1], r * 0.8) // wandering pipes stay on the sand
  return rigid(sk, 0.15)
}

/** The crown habit and the open state of the colony. */
const habit = ctx => ctx.once('pipes', q => ({
  crown: q.weighted({ duster: 4, spiral: 2, star: 2 }), feathers: q.int(16, 30), bands: q.int(2, 6), collar: q.range(2.4, 4.5), open: ctx.g.open ?? 0.75, spread: q.range(0.6, 1.2), curl: q.range(0.1, 0.6), ribs: q.chance(0.4) ? q.int(6, 12) : 0,
}))

/** Annulated tubes with collared, open mouths and a dark lit throat; platforms tie a block together. */
STEMS.pipes = (ctx, m, sk) => {
  const { pal, rng } = ctx, o = habit(ctx), H = ctx.height
  o.share = clamp(16 / Math.max(1, sk.tips.length), 0.3, 1) // many crowns on one colony each carry fewer feathers
  m.at().skin(0.45, 0.5)
  for (const l of sk.limbs) {
    const pts = curve(l.nodes.map(n => [...n.p, n.r, n.flex, n.phase, n.t]), Math.max(6, Math.round((l.nodes.length - 1) * 2 * ctx.fine))), fs = frames(pts.map(p => p.slice(0, 3))), N = fs.length - 1, L = fs.length_
    const at = (t, k) => { const f = clamp(t) * N, i = Math.min(N - 1, Math.floor(f)); return mix(pts[i][k], pts[i + 1][k], f - i) }, F = t => { const f = clamp(t) * N, i = Math.min(N - 1, Math.floor(f)), u = f - i, a = fs[i], b = fs[i + 1], x = norm(lerp(a.x, b.x, u)), y = norm(lerp(a.y, b.y, u)); return { o: lerp(a.o, b.o, u), x, y, z: cross(x, y) } }
    const rEnd = at(1, 3), w = rEnd * 0.16, rings = L / (rEnd * o.collar), nu = Math.min(ctx.sides(o.ribs ? o.ribs * 3 : 14), Math.max(6, Math.round(Math.sqrt(50000 * ctx.detail / sk.limbs.length / 2)))), A = Math.max(4, Math.round(clamp(rings * 4, Math.min(10, nu), Math.min(120, 50000 * ctx.detail / (sk.limbs.length * nu))))), rows = [{ t: 0, k: 0, z: 0 }]
    for (let i = 0; i <= A; i++) rows.push({ t: i / A, k: 1, z: 0 })
    for (let i = 1; i < 5; i++) { const b = i / 5 * Math.PI; rows.push({ t: 1, k: 1, lip: [Math.cos(b) * w / 2 - w / 2, Math.sin(b) * w * 0.8], z: 1 }) }
    const deep = Math.min(0.9, rEnd * 3 / L)
    for (let i = 0; i <= 3; i++) rows.push({ t: 1 - deep * i / 3, k: 1, inner: true, z: 2 + i / 3 })
    rows.push({ t: 1 - deep, k: 0, inner: true, z: 3 })
    const ring = t => { const s = (t * rings) % 1; return Math.exp(-((s - 0.5) ** 2) * 90) }
    surface(m, nu, rows.length - 1, (u, v) => {
      const q = rows[Math.round(v * (rows.length - 1))], a = u * TAU, f = F(q.t), r0 = at(q.t, 3), flare = 1 + 0.18 * smooth(0.9, 1, q.t)
      let rad = q.k ? r0 * flare * (q.inner ? 1 : 1 + 0.03 * ring(q.t) * (q.t < 0.97 ? 1 : 0) - (o.ribs ? 0.05 * Math.abs(Math.cos(a * o.ribs / 2)) : 0)) : 0, lift = 0
      if (q.inner && q.k) rad -= w; if (q.lip) { rad += q.lip[0]; lift = q.lip[1] }
      const c = Math.cos(a) * rad, s = Math.sin(a) * rad
      return [f.o[0] + f.x[0] * c + f.z[0] * s + f.y[0] * lift, f.o[1] + f.x[1] * c + f.z[1] * s + f.y[1] * lift, f.o[2] + f.x[2] * c + f.z[2] * s + f.y[2] * lift]
    }, {
      loop: true, paint: (u, v, p) => {
        const q = rows[Math.round(v * (rows.length - 1))], T = at(q.t, 6), rg = q.inner ? 0 : ring(q.t), fq = F(q.t)
        m.root(fq.o, fq.y, false).bind(at(q.t, 4), at(q.t, 5)).flex(0) // the wall swells round its own pipe's axis
        if (q.z >= 2) { m.ink(pal.discAt(0.1 + (q.z - 2) * 0.2), 0.4).glow(pal.glow, (q.z - 2) * 0.7 * ctx.lit).skin(0.7, 0.4); return }
        const c = blend(pal.stemAt(clamp(T * 0.75 + 0.15)), pal.rim, rg * 0.1 + (q.z === 1 ? 0.6 : 0) + smooth(0.85, 1, q.t) * 0.25)
        m.ink(ctx.mark(c, p, T), ctx.ground(p) * (0.75 + 0.25 * rg)).glow(pal.glow2, q.z === 1 ? 0.4 * ctx.lit : 0).skin(0.45, 0.5)
      },
    })
  }
  // Platforms: flat ledges that tie a block of pipes together, outlined round the pipes that reach them.
  for (const pl of sk.platforms ?? []) {
    const cs = sk.limbs.filter(l => l.nodes[l.nodes.length - 1].p[1] > pl.y + pl.r).map(l => l.nodes.reduce((b, q) => Math.abs(q.p[1] - pl.y) < Math.abs(b.p[1] - pl.y) ? q : b).p); if (cs.length < 3) continue
    const c = cs.reduce((s, p) => add(s, mul(p, 1 / cs.length)), [0, 0, 0]), hull = a => { const d = [Math.cos(a), 0, Math.sin(a)]; let e = 0; for (const p of cs) e = Math.max(e, dot(sub(p, c), d)); return e + pl.r * 1.8 }
    const nu = ctx.k(48, 16), th = pl.r * 0.32, wob = rng.range(0, 6), P = (a, v, y) => { const e = hull(a) * (1 + 0.1 * Math.sin(a * 3 + wob) + 0.06 * Math.sin(a * 7 + wob * 2)) * v; return [c[0] + Math.cos(a) * e, pl.y + y, c[2] + Math.sin(a) * e] }
    m.at().bind(0.02, 0).flex(0)
    // A ledge holds still while the pipes through it swell.
    const paint = (u, v, p) => m.root(p, UP, false).ink(blend(pal.stemAt(clamp(pl.y / ctx.height * 0.75 + 0.15)), pal.rim, smooth(0.9, 1, v) * 0.35), 0.5 + 0.3 * v).glow(pal.glow2, smooth(0.95, 1, v) * 0.4 * ctx.lit).skin(0.4, 0.4)
    surface(m, nu, 4, (u, v) => P(u * TAU, v, th - th * 0.3 * v * v), { loop: true, paint })
    surface(m, nu, 4, (u, v) => P(u * TAU, v, -th + th * 0.3 * v * v), { loop: true, flip: true, paint })
    surface(m, nu, 3, (u, v) => { const b = -Math.PI / 2 + v * Math.PI, e = 1 + Math.cos(b) * th * 0.7 / hull(u * TAU); return P(u * TAU, e, Math.sin(b) * th * 0.7) }, { loop: true, paint: (u, v, p) => paint(u, 1, p) })
  }
  m.at()
}

/**
 * A feather: rachis along pts, a vane either side in the plane of `side`, scalloped into pinnules. Drawn with sway.
 * w(t) half-width; the vane is thin and seen from both sides.
 */
function feather(ctx, m, pts, side, w, { amp, phase, bands, tip = true }) {
  const { pal } = ctx, fs = frames(pts), n = fs.length - 1, k = ctx.detail > 0.4 ? 12 : 6
  const col = t => blend(pal.discAt(0.3 + 0.6 * t), pal.rim, smooth(0.6, 1, Math.abs(Math.sin(t * bands * Math.PI))) * 0.6)
  tube(m, pts, { sides: ctx.sides(4), radius: t => w(t) * 0.18 + 1e-4, cap: 'point', paint: t => m.flex(amp, t, phase).ink(col(t), 0.6 + 0.4 * t).skin(0.65, 0.5).glow() })
  // Pinnules: the vane edge is cut into a comb of teeth, each swept back towards the base, dark in the gaps between.
  const teeth = ctx.detail > 0.4 ? 12 : 5, nv = teeth * 3, tooth = v => Math.abs(Math.sin(v * teeth * Math.PI)) ** 0.6
  surface(m, 2, nv, (u, v) => { const f = fs[Math.min(n, Math.round(v * n))], s = u * 2 - 1, edge = Math.abs(s), off = edge * w(v) * (0.3 + 0.7 * tooth(v)); return add(add(f.o, mul(side, s * off)), mul(f.y, -edge * w(v) * (0.35 + 0.5 * tooth(v)))) }, { thin: true, paint: (u, v) => { const e = Math.abs(u * 2 - 1), t = tooth(v); m.flex(amp, v, phase).ink(blend(col(v), pal.thread, e * t * 0.5).map(c => c * (1 - e * (1 - t) * 0.5)), 0.5 + 0.5 * v).skin(0.85, 0.35).glow(pal.glow, e * t * smooth(0.5, 1, v) * 0.12 * ctx.lit) } })
  if (tip) { const e = fs[n]; m.flex(amp, 1, phase); turned(m, e.o, e.y, w(0.5) * 0.32, [[0.6, 0], [1, 0.8], [0.6, 1.6], [0, 1.8]], { sides: 5, paint: () => m.ink(pal.tip).glow(pal.glow2, 0.85 * ctx.lit) }) }
}

/**
 * The crown on a pipe: a funnel of feathers (duster), two spiralling cones of them, or an eight-armed star.
 * Each pipe draws its own open state round the colony's, from fully spread to drawn back with only the tips showing.
 */
ORGANS.featherCrown = (ctx, m, f, R, tip) => {
  const { rng, pal } = ctx, o = habit(ctx), r = tip?.r ?? R * 0.3, open = clamp(o.open + rng.range(-0.35, 0.25)), s = smooth(0.08, 0.9, open), ph = rng.next()
  const jit = Array.from({ length: 64 }, () => [rng.range(-0.06, 0.06), rng.range(0.85, 1.1)]), plan = layout(ctx, f, r, o, s, ph, jit)
  // The worm: a soft column from the pipe's floor up to its crown, so the feathers grow from something. The column is flesh of
  // the pipe, swelling round the same axis and never beating; the crown pivots where it leaves the column and beats as one,
  // like a jellyfish. A feather that would run inside another pipe is left off.
  const Lp = tip?.limb ? tip.limb.nodes.reduce((a, q, i, l) => i ? a + Math.hypot(...sub(q.p, l[i - 1].p)) : 0, 0) : r * 4, foot = mad(f.o, f.y, -Math.min(0.9 * Lp, r * 3) + r * 0.05)
  m.at()
  tube(m, [foot, lerp(foot, plan.base, 0.5), plan.base], { sides: ctx.sides(8), keepRoot: true, radius: t => r * (0.66 - 0.06 * t), cap: 'round', paint: t => m.root(lerp(foot, plan.base, t), f.y, false).flex(0).ink(blend(pal.stemAt(0.9), pal.disc, t), 0.4 + 0.5 * t).skin(0.7, 0.5).glow() })
  m.root(plan.base, f.y, true); m.held = true
  for (const st of plan.stalks) tube(m, st.pts, { sides: ctx.sides(6), radius: st.radius, cap: 'round', paint: t => m.flex(0).ink(blend(pal.stemAt(0.85), pal.disc, t), 0.5 + 0.4 * t).skin(0.7, 0.5).glow() })
  for (const q of plan.feathers) if (!tip?.clear || q.samples.every(([p, w]) => tip.clear(p) > w * 0.5)) feather(ctx, m, q.pts, q.side, q.w, q.opts)
  m.at()
}

/** Where a crown's feathers go at openness s: { base, stalks, feathers: [{ pts, side, w, opts, samples: [[point, half-width]] }] }. */
function layout(ctx, f, r, o, s, ph, jit) {
  const sink = Math.min((1 - s) * r * 2.4, Math.max(0, f.o[1] - r * 1.5)), base = mad(f.o, f.y, r * 0.4 - sink), stalks = [], feathers = [] // the worm's collar shows above the lip, so spread feathers clear it
  const add1 = (pts, side, w, opts) => feathers.push({ pts, side, w, opts, samples: pts.map((p, i) => [p, w(i / (pts.length - 1)) + w(0.5) * 0.2]) })
  if (o.crown === 'spiral') {
    for (const sideSign of [-1, 1]) {
      const c0 = add(base, mul(f.x, sideSign * r * 0.5)), h = r * mix(1.5, 7, s), turns = 3.5, n = Math.max(8, Math.round(ctx.k(30, 8) * mix(0.5, 1, s) * (ctx.detail < 0.4 ? 0.6 : 1) * (o.share ?? 1)))
      // The stalk each cone winds up, as thick as the turn of feathers round it.
      stalks.push({ pts: [mad(c0, f.y, -r * 0.3), mad(c0, f.y, h * 0.5), mad(c0, f.y, h)], radius: t => r * mix(0.55, 0.06, Math.max(0, t)) * mix(0.4, 1, s) + r * 0.04 })
      for (let i = 0; i < n; i++) {
        const q = i / n, a = q * turns * TAU * sideSign + ph * 6, rr = r * mix(2, 0.2, q) * mix(0.4, 1, s), dir = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), p0 = add(mad(c0, f.y, q * h), mul(dir, rr * 0.25)), L = rr * 1.3 + r * 0.25
        const pts = [p0, add(p0, add(mul(dir, L * 0.55), mul(f.y, L * 0.05))), add(p0, add(mul(dir, L), mul(f.y, -L * 0.15 * o.curl)))]
        add1(curve(pts, 5), norm(cross(dir, f.y)), t => L * 0.11 * (1 - t * 0.5), { amp: L * 0.25, phase: ph + q, bands: o.bands, tip: i % 3 === 0 })
      }
    }
    return { base, stalks, feathers }
  }
  const star = o.crown === 'star', n = star ? 8 : Math.max(8, Math.round(o.feathers * mix(0.6, 1, s) * (ctx.detail < 0.4 ? 0.55 : 1) * (o.share ?? 1))), Lf = r * (star ? 4.6 : mix(6, 12, o.spread / 1.2)) * mix(0.35, 1, s), open2 = mix(0.08, star ? 1.35 : 0.75, s) * o.spread
  for (let i = 0; i < n; i++) {
    const [da, dl] = jit[i % jit.length], a = i / n * TAU + da + ph, dir = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), p0 = add(base, mul(dir, r * 0.55)), L = Lf * dl
    const out = norm(add(mul(f.y, Math.cos(open2)), mul(dir, Math.sin(open2)))), mid = mad(p0, out, L * 0.55), end = add(mad(mid, out, L * 0.45), mul(dir, L * o.curl * 0.25 * s))
    // The vane starts past a bare quill, so its swept-back edge clears the lip.
    add1(curve([p0, mid, end], ctx.k(10, 4)), norm(cross(out, dir)), t => L * (star ? 0.2 : 0.13) * (1 - t * 0.5) * smooth(0.05, 0.3, t), { amp: L * 0.35, phase: ph + i * 0.03, bands: o.bands })
  }
  return { base, stalks, feathers }
}
