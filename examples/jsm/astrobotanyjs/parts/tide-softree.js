// Soft trees: a swollen, translucent trunk melted at its forks and stiffened by spicules you can see,
// carrying blossoms of eight-armed polyps that shimmer open and shut.
import { add, clamp, cross, dirToLocal, frame, len, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { frames, PROFILES, spiral, surface, tube, turned } from '../core/shapes.js'
import { implicit, limbField } from '../core/implicit.js'
import { fbm } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS } from './stems.js'
import { COVERS, onStems } from './covers.js'
import { ORGANS } from './organs.js'
import { DRIFT, floorOf, headScale, mixc, out, pathLimb, shade, streamPath, UP } from './tide-kit.js'

export const SOFT_PLANS = { carnation: 3, xenia: 2.4, willow: 1.6, fan: 1.3 }
export const softOptions = (rng, g = {}, plan = rng.weighted(SOFT_PLANS)) => ({
  plan, polyps: { carnation: rng.int(10, 18), xenia: rng.int(20, 32), willow: rng.int(7, 12), fan: rng.int(7, 12) }[plan], stalk: plan === 'xenia' ? rng.range(0.6, 1.1) : rng.range(0.2, 0.45),
  arm: plan === 'xenia' ? rng.range(0.35, 0.55) : rng.range(0.22, 0.38), feather: plan === 'xenia' || rng.chance(0.35), open: rng.range(0.5, 1.2), spicules: (g.coverDensity ?? 1) * rng.range(0.7, 1.3), needle: rng.range(0.9, 1.4), pale: rng.chance(0.4),
})

/** Soft-tree bodies: forking swollen branches, a clump of stalks, a willow, or a fan. Tips carry R, the blossom radius. */
FORMS.softtree = (rng, g) => {
  const H = g.height, o = g.soft ?? softOptions(rng.fork('soft'), g), G = new Grower(rng), r = H * (g.girth ?? 0.07), k = g.k ?? (n => n), tips = []
  const grow = (p, d, L, rad, lv, from, max, spread, rise, droop = 0) => {
    const last = lv >= max, l = G.limb(p, d, L, { r0: rad, r1: rad * (last ? 0.5 : 0.68), steps: last ? 5 : 7, wander: 0.5, rise: rise - droop * lv, depth: lv, from, tip: last, swell: 0.22 })
    if (last) return
    const e = l.nodes[l.nodes.length - 1], n = rng.chance(lv ? 0.15 : 0.4) ? 3 : 2, a0 = rng.range(0, TAU)
    for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.4, 0.4), x = perp(l.dir), s = add(mul(x, Math.cos(a)), mul(cross(l.dir, x), Math.sin(a))); grow(e.p, norm(add(l.dir, mul(s, spread * rng.range(0.7, 1.2)))), L * rng.range(0.62, 0.8), rad * 0.62, lv + 1, e, max, spread, rise, droop) }
  }
  if (o.plan === 'xenia') {
    const n = rng.int(3, 9)
    for (let i = 0; i < n; i++) { const q = Math.sqrt((i + 0.5) / n), a = i * 2.39996, s = rng.range(0.55, 1) * (1 - q * 0.3); G.limb([Math.cos(a) * q * r * 3, 0, Math.sin(a) * q * r * 3], out(a, q * rng.range(0.35, 0.75)), H * 0.36 * s, { r0: r * 0.9, r1: r * 0.8, steps: 7, wander: 0.3, rise: 0.4, swell: 0.1 }) }
  } else if (o.plan === 'willow') {
    const trunk = G.limb([0, 0, 0], out(rng.range(0, TAU), 0.1), H * 0.45, { r0: r, r1: r * 0.7, steps: 8, wander: 0.3, flare: 0.6, tip: false, swell: 0.15 }), e = trunk.nodes[trunk.nodes.length - 1], n = rng.int(4, 7)
    for (let i = 0; i < n; i++) { const a = i / n * TAU + rng.range(-0.3, 0.3); grow(e.p, out(a, rng.range(0.6, 1)), H * 0.28, r * 0.6, 1, e, 3, 0.7, 0.4, 0.9) }
  } else if (o.plan === 'fan') {
    const fan = (p, d, L, rad, lv, from) => { const last = lv >= 4, l = G.limb(p, d, L, { r0: rad, r1: rad * 0.75, steps: 5, wander: 0.3, flat: 0.85, depth: lv, from, tip: last, swell: 0.15 }); if (last) return; const e = l.nodes[l.nodes.length - 1]; for (const sg of [-1, 1]) fan(e.p, norm(rotate(l.dir, [0, 0, 1], sg * rng.range(0.3, 0.6))), L * 0.78, rad * 0.72, lv + 1, e) }
    fan([0, 0, 0], [0, 1, 0], H * 0.28, r, 0)
  } else grow([0, 0, 0], out(rng.range(0, TAU), 0.1), H * 0.32, r, 0, null, 4, rng.range(0.5, 0.95), 0.35)
  const sk = G.done()
  for (const t of sk.tips) t.R = Math.max(t.r * 3, H * (o.plan === 'xenia' ? 0.11 : 0.07))
  return Object.assign(sk, { plan: o.plan })
}

/** Swollen translucent flesh melted at every fork, dressed with spicules lying in the skin. */
STEMS.spicule = (ctx, m, sk) => {
  const { pal, rng } = ctx, o = ctx.once('soft', r => softOptions(r, ctx.g)), thick = sk.limbs.reduce((a, l) => Math.max(a, l.nodes[0].r), 0), seed = rng.range(0, 90), lump = thick * rng.range(0.05, 0.12)
  // Twigs stay thicker than the grid that draws them, or a coarse tree breaks into islands with its blossoms in the water.
  const cell = thick / (ctx.detail > 0.75 ? 7 : ctx.detail > 0.4 ? 5 : 3.5), fat = { ...sk, limbs: sk.limbs.map(l => ({ ...l, nodes: l.nodes.map(n => ({ ...n, r: Math.max(n.r, cell * 0.7) })) })) }
  const field = limbField(fat, { blend: 0.8, shape: (d, x, y, z) => d + lump * fbm(x / thick * 2 + seed, y / thick * 0.8, z / thick * 2, 2) })
  const flesh = t => mixc(mixc(pal.stemAt(0.25 + t * 0.6), pal.disc, 0.3), pal.thread, 0.12 + 0.2 * t)
  implicit(m.at(), { min: field.min, max: field.max, cell, near: field.near,
    // Each point of the flesh swells about the branch axis under it, not about the plant's foot.
    write(x, y, z) { const w = field.where(x, y, z), p = [x, y, z], vein = smooth(0.12, 0, Math.abs(fbm(x / thick * 3 + seed, y / thick * 1.2, z / thick * 3, 3))); m.root(w.axis, UP, false).skin(0.9, 0.65, 0.1).bind(w.flex, w.phase).flex(0).ink(ctx.mark(shade(flesh(w.t), 0.85 + 0.15 * vein), p, w.t), ctx.ground(p)).glow(pal.glow, vein * 0.18 * ctx.lit) },
  })
  // Where the flesh really is along a normal from a point on the skeleton: the lumpy skin, not the bare limb radius.
  // Kept on the skeleton so knobs find the skin too.
  const sd = q => { const f = field.near(q[0], q[1], q[2], thick); return f ? f(q[0], q[1], q[2]) : thick }
  sk.skin = (s, sink = 0.3) => { const a = mad(s.p, s.n, -s.r * 0.999 * (s.inset ?? 1)); let h = Math.max(s.r, cell * 0.7); for (let i = 0; i < 4; i++) h -= sd(mad(a, s.n, h)); return mad(a, s.n, h - cell * sink) }
  // Spicules: spindle-shaped sclerites lying along the skin, crowded on the trunk, sparse on twigs.
  const n = ctx.count(Math.round(420 * o.spicules * Math.sqrt(sk.limbs.length / 8 + 0.5) * (o.plan === 'xenia' ? 0.1 : 1)))
  m.skin(0.4, 0.8)
  onStems(ctx, sk, n, s => {
    if (s.p[1] < s.r) return
    const k = s.r * rng.range(0.06, 0.12) * o.needle, d = norm(add(s.dir, mul(cross(s.n, s.dir), rng.range(-0.8, 0.8))))
    m.bind(s.flex, s.phase).flex(0)
    turned(m, mad(sk.skin(s), d, -k * 3), d, k, [[0, 0], [0.6, 1.2], [1, 3], [0.6, 4.8], [0, 6]], { sides: 4, paint: v => m.ink(o.pale ? mixc(pal.tip, pal.thread, v) : shade(pal.nubAt(0), 0.75 + 0.25 * Math.sin(v * Math.PI)), 0.85).glow(pal.glow2, 0.12 * ctx.lit) })
  }, { from: 0.02, to: 0.92, inset: 1 })
}

/** Little knobs of resting polyps along the branches. */
COVERS.knobs = (ctx, m, sk) => {
  const { pal, rng } = ctx
  m.at().skin(0.7, 0.6)
  onStems(ctx, sk, ctx.count(Math.round(90 * (ctx.g.coverDensity ?? 1))), s => { if (s.p[1] < s.r) return; const k = s.r * rng.range(0.18, 0.3); m.bind(s.flex, s.phase).flex(0); turned(m, sk.skin ? sk.skin({ ...s, inset: 1.05 }, 0.5) : mad(s.p, s.n, s.r * 0.05), s.n, k, PROFILES.nub, { sides: ctx.sides(6), paint: v => m.ink(mixc(pal.discAt(0.35), pal.disc, v), 0.6 + 0.4 * v).glow(pal.glow2, v ** 3 * 0.4 * ctx.lit) }) }, { from: 0.4, inset: 1.05 })
}

/** A blossom of eight-armed polyps on a soft knot: tight bunches on a carnation tree, a pom-pom of feathered hands on xenia. R is its radius. */
ORGANS.blossom = (ctx, m, f, R, tip) => {
  const o = ctx.once('soft', r => softOptions(r, ctx.g)), { rng, pal } = ctx, lit = ctx.lit, up = dirToLocal(f, UP), drift = dirToLocal(f, DRIFT), c = clamp((tip?.r ?? R * 0.3) / R, 0.1, 0.8)
  const crowd = o.crowd ?? 1, n = ctx.count(clamp(Math.round((o.feather ? 120 : 260) / crowd * headScale(ctx, R * 2, o.own)), 3, o.polyps)), dome = 0.45, ph0 = rng.next()
  m.at(f, R).flex(0).skin(0.85, 0.6)
  surface(m, ctx.sides(14), ctx.k(7, 4), (u, v) => { const a = u * TAU, w = mix(c, dome, Math.sin(v * Math.PI / 2)) * Math.cos(v * Math.PI / 2 * 0.95) + c * 0.1 * (1 - v), h = -0.3 + v * 0.55 + Math.sin(v * Math.PI / 2) * 0.15; return [Math.cos(a) * w, h, Math.sin(a) * w] }, { loop: true, paint: (u, v) => m.ink(mixc(mixc(pal.stemAt(0.85), pal.disc, 0.3), pal.thread, 0.2 + 0.2 * v), 0.6 + 0.3 * v).glow() })
  spiral(n, (i, q, a) => {
    const b = (1 - q) * Math.PI / 2 * 0.9, d0 = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)], base = [d0[0] * dome * 0.8, 0.12 + d0[1] * dome * 0.45, d0[2] * dome * 0.8]
    const L = o.stalk * rng.range(0.75, 1.2), d = norm(add(d0, mul(up, 0.5))), ph = ph0 + i * 0.07, amp = (L + o.arm) * 0.4
    // Each stalk starts inside the knot, so the outer ring grows out of it instead of standing just off it.
    const stalk = [[base[0] * 0.55, base[1] * 0.8, base[2] * 0.55], ...streamPath(base, d, L, { steps: ctx.k(5, 3), goal: norm(add(up, mul(drift, 0.4))), pull: 1.2, wob: 0.15, q: rng.range(0, 9) })]
    tube(m, stalk, { sides: ctx.sides(6), cap: 'none', radius: t => 0.075 * (1 - 0.25 * t) * (1 + 0.3 * smooth(0.7, 1, t)), paint: t => m.flex(amp, t * 0.5, ph).skin(0.85, 0.6).ink(mixc(mixc(pal.stemAt(0.9), pal.disc, 0.4), pal.discAt(0.15), t), 0.6 + 0.4 * t).glow() })
    polyp(ctx, m, o, stalk[stalk.length - 1], norm(sub(stalk[stalk.length - 1], stalk[stalk.length - 2])), { up, drift, ph, amp, lit })
  })
  m.at()
}

/** One polyp: a little cup and eight arms, plain or feathered, alternate arms on opposite beats so the hand seems to pulse. */
function polyp(ctx, m, o, p, d, { up, drift, ph, amp, lit }) {
  const { rng, pal } = ctx, f = frame(p, d), L = o.arm * rng.range(0.8, 1.2), open = o.open * rng.range(0.8, 1.2)
  m.flex(amp, 0.5, ph)
  turned(m, mad(p, d, -0.03), d, 0.06, [[1.2, 0], [1.5, 0.6], [1.6, 1], [0.6, 1.3], [0, 1.35]], { sides: ctx.sides(8), paint: v => m.ink(mixc(pal.disc, pal.throat, v), 0.7 + 0.3 * v).glow(pal.glow, v * 0.4 * lit) })
  for (let j = 0; j < 8; j++) {
    const a = j / 8 * TAU, side = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), dd = norm(add(mul(d, Math.cos(open)), mul(side, Math.sin(open)))), beat = ph + (j % 2) * 0.5
    const pts = streamPath(mad(p, side, 0.06), dd, L, { steps: ctx.k(6, 3), goal: norm(add(mul(d, 0.6), mul(drift, 0.5))), pull: 1.2, curl: 1.4, curlAxis: norm(cross(side, d)), from: 0.4 })
    tube(m, pts, { sides: ctx.sides(4), radius: t => 0.026 * (1 - 0.6 * t), paint: t => m.flex(amp, 0.5 + 0.5 * t, beat).ink(mixc(pal.disc, pal.rim, t * 0.8), 0.7 + 0.3 * t).glow(pal.glow2, t ** 2 * 0.5 * lit) })
    if (!o.feather) continue
    const fs = frames(pts), k = ctx.count(4)
    for (let i = 0; i < k; i++) { const t = mix(0.2, 0.9, i / k), F = fs[Math.round(t * (fs.length - 1))]; for (const sg of [-1, 1]) { const pd = norm(add(mul(F.x, sg), mul(F.y, 0.6))); m.flex(amp, 0.5 + 0.5 * t, beat); turned(m, F.o, pd, 0.02, [[0.6, 0], [0.4, 2], [0, 4]], { sides: 3, paint: v => m.ink(mixc(pal.disc, pal.rim, 0.5 + v * 0.5), 0.8).glow(pal.glow2, v * 0.3 * lit) }) } }
  }
}
