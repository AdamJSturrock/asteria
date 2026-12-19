// Bottlewoods: a swollen, deeply folded body, hollow, with lipped windows into a glowing cavity; a small nervous crown of jittery twigs.
// Registers FORMS.bottle, STEMS.bottle, ORGANS.tuft.
import { add, clamp, cross, dot, GOLDEN, mad, mix, mul, norm, rotate, smooth, table, TAU } from '../core/math.js'
import { PROFILES, tube, turned } from '../core/shapes.js'
import { fbm, noise } from '../core/noise.js'
import { implicit, smax, smin } from '../core/implicit.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS, limbTube } from './stems.js'
import { ORGANS } from './organs.js'
import { capTips, out, shade, UP } from './canopy.js'

/** A bottle: base point, height, belly radius, and the shape of its profile, folds and windows. */
function bottle(rng, c, h, Rb, g, flask) {
  const belly = flask ? rng.range(0.2, 0.32) : rng.range(0.3, 0.5), neckAt = flask ? rng.range(0.5, 0.62) : rng.range(0.68, 0.82), neck = Rb * (flask ? rng.range(0.26, 0.36) : rng.range(0.24, 0.4)), foot = rng.range(0.05, 0.3)
  const stops = [[0, Rb * (0.78 + foot)], [belly * 0.45, Rb * 0.9], [belly, Rb], [mix(belly, neckAt, 0.6), Rb * mix(0.85, 0.6, flask ? 1 : 0)], [neckAt, neck * 1.45], [mix(neckAt, 1, 0.6), neck * 1.08], [1, neck]]
  const n = Math.round(rng.range(3, 12) * (0.4 + (g.holes ?? 0.5)))
  const windows = Array.from({ length: n }, (_, i) => ({ a: i * GOLDEN * 1.7 + rng.range(-0.3, 0.3), u: mix(0.12, flask ? 0.38 : neckAt * 0.85, rng.next() ** 0.8), w: rng.range(0.12, 0.26), hgt: rng.range(0.22, 0.45) }))
  const prof = u => table(stops, clamp(u))
  for (const w of windows) w.ru = prof(w.u)
  return { c, h, Rb, prof, neck, neckAt, folds: rng.int(7, 16), fold: rng.range(0.06, 0.15), sharp: rng.range(1.5, 4), twist: rng.chance(0.4) ? rng.range(-2.2, 2.2) : rng.range(-0.3, 0.3), wall: rng.range(0.1, 0.16), windows, lip: rng.range(0.03, 0.08), seed: rng.range(0, 99), buttress: rng.range(0.2, 0.6) }
}

/** The body as bottles fused together, and a small crown of jittery twigs from the top of each. */
FORMS.bottle = (rng, g) => {
  const G = new Grower(rng), H = g.height, plan = rng.weighted({ single: 4, twins: 3, flask: 1 }), Rb = H * g.girth * (plan === 'flask' ? 0.85 : 1), hb = H * (plan === 'flask' ? rng.range(0.7, 0.8) : rng.range(0.5, 0.66)), bottles = []
  bottles.push(bottle(rng, [0, 0, 0], hb, Rb, g, plan === 'flask'))
  if (plan === 'twins') for (let i = 0, k = rng.int(1, 2); i < k; i++) { const a = rng.range(0, TAU), s = rng.range(0.45, 0.75); bottles.push(bottle(rng, [Math.cos(a) * Rb * (0.8 + s * 0.3), 0, Math.sin(a) * Rb * (0.8 + s * 0.3)], hb * s, Rb * s, g, false)) }
  for (const b of bottles) {
    // The axis carries the body's radii, so any stem can still be drawn on this skeleton.
    const axis = G.limb(b.c, UP, b.h, { r0: b.prof(0), r1: b.neck, steps: 16, wander: 0, tip: false })
    axis.nodes.forEach(n => { n.r = b.prof(n.u) }); b.axis = axis
    const top = axis.nodes[axis.nodes.length - 1], n = Math.max(2, Math.round(g.arms * (b === bottles[0] ? 1 : 0.6)))
    const grow = (p, d, L, r, level, from) => {
      const last = level >= g.tiers, l = G.limb(p, d, L, { r0: r, r1: r * 0.55, steps: 5, wander: g.wander * 1.6, rise: 0.25, depth: level, from, tip: last })
      if (last) return
      const e = l.nodes[l.nodes.length - 1]
      for (let i = 0, k = rng.chance(0.4) ? 3 : 2; i < k; i++) grow(e.p, norm(add(l.dir, mul(rng.dir(), 0.9))), L * rng.range(0.6, 0.8), r * 0.6, level + 1, e)
    }
    // A twin's crown leans away from the bigger body beside it, into open air, rather than rubbing along its wall.
    const away = b === bottles[0] ? [0, 0, 0] : mul(norm([b.c[0] - bottles[0].c[0], 0, b.c[2] - bottles[0].c[2]]), 0.9)
    for (let i = 0; i < n; i++) grow(top.p, norm(add(out(i / n * TAU + rng.range(-0.4, 0.4), rng.range(0.3, 0.8)), away)), H * rng.range(0.1, 0.17), b.neck * 0.32, 1, top)
  }
  // Every twig ends in a tuft here, but heads from other families are heavier: keep at most 18 tipped ends.
  capTips(G, rng)
  const sk = G.done(); sk.bottles = bottles
  // The body does not sway; the crown starts its sway where it leaves the body.
  const body = Math.max(...bottles.map(b => b.axis.nodes[b.axis.nodes.length - 1].len))
  for (const l of sk.limbs) for (const n of l.nodes) n.flex = clamp((n.len - body) / Math.max(1e-3, sk.length - body))
  for (const t of sk.tips) t.flex = t.node.flex
  return sk
}

/** The hollow folded body by implicit surface, windows cut through its wall into a lit cavity, and the crown as fine tubes. */
STEMS.bottle = (ctx, m, sk) => {
  const pal = ctx.pal, lit = ctx.lit, seed = ctx.rng.range(0, 99)
  let bottles = sk.bottles
  if (!bottles) { // any other skeleton: swell its first limb into one bottle
    const l = sk.limbs[0], r = Math.max(...l.nodes.map(n => n.r)) * 2.4, h = Math.max(...l.nodes.map(n => n.p[1])) * 0.6
    bottles = [bottle(ctx.rng, l.nodes[0].p, h, r, ctx.g, false)]
  }
  const fold = (b, a, u) => (0.5 + 0.5 * Math.cos(b.k * (a + b.twist * u))) ** b.sharp
  const wrap = a => a - Math.round(a / TAU) * TAU
  // Signed distances for one bottle: outer skin (with folds, lips) and the cavity.
  const one = (b, x, y, z) => {
    const X = x - b.c[0], Y = y - b.c[1], Z = z - b.c[2], u = Y / b.h, rho = Math.hypot(X, Z), a = Math.atan2(Z, X), r = b.prof(u)
    // Folds of uneven depth, lumps, and ridges that run out over the ground as buttresses.
    const fk = fold(b, a, u), deep = b.fold * (0.55 + 0.9 * (0.5 + 0.5 * noise(Math.cos(a) * 1.7 + b.seed, Math.sin(a) * 1.7, u * 3))), lump = b.Rb * 0.05 * fbm(X / b.Rb * 2.2 + b.seed, Y / b.Rb * 1.1, Z / b.Rb * 2.2, 2)
    const buttress = b.Rb * b.buttress * (1 - fk) ** 2 * Math.max(0, 1 - Y / (b.Rb * 0.6)) ** 2
    let d = (rho - r * (1 - deep * fk * smooth(1.02, 0.85, u)) - lump - buttress) * 0.75, cav = (rho - r * (1 - deep * fk) + b.Rb * 0.05) * 0.75 + b.wt
    d = smax(d, Y - b.h, b.neck * 0.5)
    let hole = 1e3
    for (const w of b.win) {
      if (Math.abs(Y - w.u * b.h) > w.hgt * b.Rb * 1.8) continue
      const da = wrap(a - w.a); if (Math.abs(da) > 1.3) continue
      const e = Math.hypot(da * w.ru / (w.w * b.Rb), (Y - w.u * b.h) / (w.hgt * b.Rb)) - 1
      d -= b.lip * b.Rb * Math.exp(-((e / 0.35) ** 2)) // swollen lips round each window
      hole = Math.min(hole, e * Math.min(w.w, w.hgt) * b.Rb * 0.8)
    }
    cav = Math.max(cav, b.wt * 1.5 - Y, Y - b.h * b.neckAt * 0.92)
    return { d, cav, hole, u, a, rho, r }
  }
  const field = (x, y, z) => {
    let d = 1e3, cav = 1e3, hole = 1e3
    for (const b of bottles) { const q = one(b, x, y, z); d = smin(d, q.d, b.Rb * 0.3); cav = Math.min(cav, q.cav); hole = Math.min(hole, q.hole) }
    return Math.max(smax(Math.max(d, -cav), -hole, bottles[0].Rb * 0.04), -y)
  }
  const lo = [1e9, 0, 1e9], hi = [-1e9, -1e9, -1e9]
  for (const b of bottles) { const R = b.Rb * (1.35 + b.buttress); lo[0] = Math.min(lo[0], b.c[0] - R); lo[2] = Math.min(lo[2], b.c[2] - R); hi[0] = Math.max(hi[0], b.c[0] + R); hi[2] = Math.max(hi[2], b.c[2] + R); hi[1] = Math.max(hi[1], b.c[1] + b.h + b.neck) }
  const Rb = bottles[0].Rb, cell = Rb / (ctx.detail > 0.75 ? 14 : ctx.detail > 0.4 ? 10 : 6)
  // No folds or windows finer than the grid can carry, or the surface folds over itself.
  for (const b of bottles) { b.wt = Math.max(b.wall * b.Rb, cell * 1.7); b.k = Math.max(3, Math.min(b.folds, Math.floor(TAU * b.Rb / (cell * 3.5)))); b.win = b.windows.filter(w => Math.min(w.w, w.hgt) * b.Rb > cell * 2) }
  implicit(m.at(), {
    min: lo, max: hi, cell,
    near(x, y, z, R) {
      // Cull blocks far outside the body, or deep in the cavity.
      let close = false
      for (const b of bottles) { const Y = y - b.c[1], u = Y / b.h; if (u < -0.1 - R / b.h || u > 1.1 + R / b.h) continue; const rho = Math.hypot(x - b.c[0], z - b.c[2]), r = b.prof(u); if (rho - r * 1.1 - b.Rb * b.buttress * Math.max(0, 1 - Y / (b.Rb * 0.6)) ** 2 < R + cell * 2 && rho - r * (1 - b.fold) + b.wt * 1.6 > -R - cell * 2) close = true }
      return close ? field : null
    },
    write(x, y, z, nx, ny, nz) {
      let best = bottles[0], q = one(best, x, y, z), ws = 0; const piv = [0, y, 0]
      for (const b of bottles) {
        const r = b === best ? q : one(b, x, y, z); if (r.d < q.d) { q = r; best = b }
        // The body breathes about its own axis like a chest: it swells outwards and its top, where the crown grows, never rises.
        // Fused bottles share the pivot by nearness, so the seam does not crease.
        const w = Math.exp(-Math.max(0, r.d) / (b.Rb * 0.15)); piv[0] += b.c[0] * w; piv[2] += b.c[2] * w; ws += w
      }
      // At the foot the pivot moves onto the surface itself, so buttresses never slide over the ground.
      const k = smooth(0, Rb * 0.5, y); m.root([mix(x, piv[0] / ws, k), y, mix(z, piv[2] / ws, k)], UP, false)
      const inner = smooth(best.wt * 0.4, 0, Math.abs(q.cav)) * smooth(0, best.Rb * 0.08, y), rim = smooth(best.Rb * 0.06, 0, q.hole) * (1 - inner), fd = fold(best, q.a, q.u), p = [x, y, z]
      const vein = Math.abs(fbm(x / Rb * 3 + seed, y / Rb * 3, z / Rb * 3, 3)), c = pal.stemAt(clamp(q.u * 0.75 + 0.1))
      let ink = c.map((v, i) => mix(v * (0.55 + 0.6 * (1 - fd)), pal.top[i], (1 - fd) * 0.25)); ink = ink.map((v, i) => mix(v, pal.rim[i], rim * 0.75))
      if (inner > 0) ink = ink.map((v, i) => mix(v, mix(pal.throat[i], pal.glow[i], 0.5), inner))
      m.skin(0.45, 0.45).bind(0, 0).flex(0).ink(ctx.mark(ink, p, q.u * 0.6), ctx.ground(p) * (0.6 + 0.4 * (1 - fd)) * (1 - inner * 0.3))
      inner > 0 || rim > 0 ? m.glow(inner > 0 ? pal.glow : pal.glow2, (inner * (0.45 + 0.55 * smooth(0.05, 0.25, vein)) + rim * 0.25) * lit) : m.glow()
    },
  })
  // The crown: thin, nervous twigs.
  m.skin(0.25, 0.45)
  for (const l of sk.limbs) if (!bottles.some(b => b.axis === l) && (sk.bottles || l !== sk.limbs[0])) limbTube(ctx, m, l, { sides: l.depth > 2 ? 4 : 6, dense: 3, color: (t, T) => shade(pal.stemAt(0.8 + 0.2 * T), 0.8) })
}

/** A tiny tuft: a burst of needles round a lit bud. */
ORGANS.tuft = (ctx, m, f, R) => {
  const rng = ctx.rng, pal = ctx.pal, o = ctx.once('tuft', r => ({ n: r.int(6, 14), long: r.range(1.2, 2.4), open: r.range(0.4, 1.2) })), ph = rng.next()
  m.at(f, R)
  for (let i = 0; i < o.n; i++) { const a = i * GOLDEN, d = norm([Math.cos(a) * o.open, 1, Math.sin(a) * o.open]); turned(m, [0, 0, 0], d, 0.12, [[0.5, 0], [0.4, 4], [0, 8 * o.long * rng.range(0.7, 1.1)]], { sides: 3, paint: v => m.flex(0.4, v, ph).skin(0.6, 0.5).ink(pal.leafAt(0.4 + v * 0.55), 0.6 + 0.4 * v).glow(pal.glow, v ** 4 * 0.3 * ctx.lit) }) }
  m.flex(0.1, 0.3, ph); turned(m, [0, 0, 0], [0, 1, 0], 0.32, PROFILES.drop, { sides: ctx.sides(7), paint: v => m.skin(0.7, 0.7).ink(pal.tip, 0.7 + 0.3 * v).glow(pal.glow2, (0.3 + 0.6 * v) * ctx.lit) })
  m.at()
}
