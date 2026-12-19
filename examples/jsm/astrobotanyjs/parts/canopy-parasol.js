// Parasols: one colossal tilted disc on a bent, fluted neck, its rolled rim packed with crystals in drifts,
// ribs inside, gills or struts beneath, heavy roots sprawling from the foot. Some stack two or three discs on one neck.
// Registers FORMS.parasol, STEMS.fluted, ORGANS.parasol, COVERS.veil.
import { add, clamp, cross, dirToLocal, GOLDEN, mad, mix, mul, norm, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { fbm, noise } from '../core/noise.js'
import { ramp, tune } from '../core/color.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS } from './stems.js'
import { COVERS } from './covers.js'
import { ORGANS } from './organs.js'
import { closeRing, limbPoints, lod, out, rail, ringCols, roots, shade, stalk, UP } from './canopy.js'

/** A neck that leans and bends over, waisted, flaring into the foot and into the disc. More discs ride lower on the same neck. */
FORMS.parasol = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth, a = rng.range(0, TAU), side = [-Math.sin(a), 0, Math.cos(a)], d0 = g.discs ?? 1, discs = d0 < 1.7 ? 1 : d0 < 2.5 ? 2 : 3, lean = g.lean * (discs > 1 ? 0.45 : 1)
  const neck = G.limb([0, 0, 0], out(a, lean * 0.5), H * 0.86, { r0: r, r1: r, steps: 22, wander: g.wander * 0.25, bend: [side, -lean * rng.range(0.6, 1.1)], curl: lean * rng.range(-0.4, 0.9), curlAxis: side, tip: false })
  const foot = rng.range(0.25, 0.6) * (0.6 + g.flare), crown = rng.range(0.6, 1.4)
  for (const n of neck.nodes) n.r = r * (0.72 + 0.12 * Math.sin(n.u * 9 + a) * 0.3 + foot * Math.exp(-n.u * 7) + crown * Math.exp(-(1 - n.u) * 9))
  const e = neck.nodes[neck.nodes.length - 1]
  G.tips.push({ limb: neck, node: e, p: e.p, dir: neck.dir, r: e.r, depth: 0, scale: 1 })
  const stack = rng.chance(0.5) ? 1 : -1 // lower discs larger (a pagoda) or smaller (a spray)
  for (let i = 1; i < discs; i++) {
    const u = mix(0.72, 0.42, (i - 1) / Math.max(1, discs - 1)) - rng.range(0, 0.06), k = Math.round(u * (neck.nodes.length - 1)), n = neck.nodes[k], d = norm(sub(neck.nodes[k + 1].p, neck.nodes[k - 1].p))
    G.tips.push({ limb: neck, node: n, p: n.p, dir: d, r: n.r, depth: 0, scale: stack > 0 ? 1 + i * 0.28 : 1 - i * 0.22, through: true })
  }
  const sk = G.done(); sk.parasol = true; sk.lean = lean; return sk
}

const rootRamp = pal => ramp([shade(pal.base, 0.8), pal.top, tune(pal.disc, -0.05, 1.1), pal.rim])

/** A deeply fluted column, or a bundle of separate fins round a dark core. Heavy roots sprawl from any foot on the ground. */
STEMS.fluted = (ctx, m, sk) => {
  const rng = ctx.rng, pal = ctx.pal, o = ctx.once('neck', r => ({ kind: r.weighted({ flutes: 3, fins: 3 }), k: r.int(16, 36), twist: r.range(-1.6, 1.6), depth: r.range(0.1, 0.22), roots: r.int(3, 6), reach: r.range(0.3, 0.6), thick: r.range(0.32, 0.5) }))
  const thick = sk.limbs[0].nodes[0].r, rr = rootRamp(pal)
  // The neck's open top, under the disc, closed by a shallow cone: the disc always has the neck's own centre to sit on.
  const shut = (base, sides, pts) => { const cols = ringCols(m, sides), e = pts[pts.length - 1], d = norm(sub(e.p, pts[pts.length - 2].p)); closeRing(m, base + (pts.length - 1) * cols, cols, e.p, d, { end: true, tip: mad(e.p, d, -e.r * 0.5) }) }
  const needsSolidBody = ctx.genome?.cover && ctx.genome.cover !== 'bare' && ctx.genome.cover !== 'veil'
  for (const l of sk.limbs) {
    const pts = limbPoints(ctx, l, 2.5), k = l.depth ? Math.max(6, Math.round(o.k / 2)) : o.k
    // A neck that ends level with a dish's top would show its rim through it: it stops a little short, inside the disc.
    if (sk.parasol && !l.depth) { const e = pts[pts.length - 1], cut = ctx.height * 0.012, d = norm(sub(e.p, pts[pts.length - 2].p)); while (pts.length > 3 && Math.hypot(...sub(pts[pts.length - 1].p, e.p)) < cut * 1.5) pts.pop(); pts.push({ ...e, p: mad(e.p, d, -cut) }) }
    const rl = rail(pts.map(q => q.p))
    const col = (q, ridge, p) => { const c = pal.stemAt(q.t * 0.75 + 0.22); return ctx.mark(c.map((x, i) => mix(x * 0.62, mix(x, pal.top[i], 0.4), ridge)), p, q.t) }
    if (o.kind === 'flutes' || needsSolidBody || pts[0].r < thick * 0.25) {
      const sides = Math.max(16, ctx.sides(Math.round(k * 4 * clamp(pts[0].r / thick * 1.5, 0.3, 1)))), kk = Math.round(sides / 4) // thin limbs carry fewer flutes
      m.skin(0.25, 0.5)
      const base = stalk(m.at(), pts.map(q => q.p), {
        sides, twist: o.twist, cap: sk.parasol ? 'none' : 'round', radius: t => pts[Math.round(t * (pts.length - 1))].r, section: a => 1 - o.depth * (1 - Math.abs(Math.cos(a * kk / 2))) ** 0.6,
        paint: (t, a, p) => { const q = pts[Math.round(t * (pts.length - 1))], ridge = Math.abs(Math.cos((a - o.twist * t) * kk / 2)) ** 2; m.bind(q.flex, q.phase).flex(0).glow(); m.ink(col(q, ridge, p), ctx.ground(p) * (0.6 + 0.4 * ridge)) },
      })
      if (sk.parasol) shut(base, sides, pts)
    } else {
      // Fins: radial blades standing out from a thin dark core, twisting up the neck.
      m.skin(0.3, 0.45)
      const base = stalk(m.at(), pts.map(q => q.p), { sides: ctx.sides(10), cap: sk.parasol ? 'none' : 'round', radius: t => pts[Math.round(t * (pts.length - 1))].r * 0.42, paint: (t, a, p) => { const q = pts[Math.round(t * (pts.length - 1))]; m.bind(q.flex, q.phase).flex(0).glow().ink(shade(pal.stemAt(q.t), 0.4), ctx.ground(p) * 0.6) } })
      if (sk.parasol) shut(base, ctx.sides(10), pts)
      const nv = Math.max(12, pts.length - 1)
      for (let i = 0; i < k; i++) {
        const a0 = i / k * TAU, wob = rng.range(-0.04, 0.04)
        surface(m, ctx.k(3, 2), nv, (u, v) => {
          const f = rl.at(v), q = pts[Math.round(v * (pts.length - 1))], a = a0 + o.twist * v + wob * Math.sin(v * 9), d = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))), sideV = add(mul(f.x, -Math.sin(a)), mul(f.z, Math.cos(a)))
          const rad = mix(q.r * 0.38, q.r * (1 + 0.06 * Math.sin(v * 13 + i)), u), bow = Math.sin(Math.PI * u) * q.r * 0.06
          return add(add(f.o, mul(d, rad)), mul(sideV, bow))
        }, { thin: true, paint: (u, v, p) => { const q = pts[Math.round(v * (pts.length - 1))], f = rl.at(v); m.root(f.o, f.y, false).bind(q.flex, q.phase).flex(0).glow().ink(col(q, 0.25 + 0.75 * u, p), ctx.ground(p) * (0.55 + 0.45 * u)) } })
      }
    }
    if (l.depth === 0 && pts[0].p[1] < thick) {
      m.skin(0.3, 0.7)
      roots(ctx, m, { n: o.roots, r0: pts[0].r, reach: ctx.height * o.reach, thick: o.thick, rise: 0.8, centre: pts[0].p, a0: rng.range(0, TAU), paint: (t, p) => m.ink(ctx.mark(rr(clamp(t)), p, 0), ctx.ground(p) * (0.75 + 0.25 * t)) })
    }
  }
}

/** Disc options, once per plant so stacked discs match. */
const discOptions = (rng, g) => {
  const mode = rng.weighted({ dish: 5, dome: 3, table: 2 })
  return {
    mode, depth: mode === 'dish' ? rng.range(0.06, 0.2) : mode === 'dome' ? rng.range(0.12, 0.3) : rng.range(0.01, 0.05), roll: rng.range(0.1, 0.2) * (mode === 'table' ? 1.3 : 1),
    waves: rng.int(3, 9), ruffle: rng.chance(0.45) ? rng.range(0.01, 0.05) : 0, lobes: rng.chance(0.3) ? rng.int(5, 9) : 0, lobeDepth: rng.range(0.03, 0.1), ribs: rng.int(20, 52), ribDepth: rng.range(0.008, 0.026), bands: rng.int(1, 3), bandAt: rng.range(0.35, 0.7),
    crystal: rng.weighted({ crystal: 3, block: 3, nub: 2, spine: 1, club: 1, druse: 2 }), size: rng.range(0.03, 0.05) * (g.coverLength ?? 1), density: rng.range(0.75, 1.15), drift: rng.range(0.15, 0.6), span: rng.range(0.04, 0.22), twoTone: rng.chance(0.7),
    centre: rng.weighted({ tongues: 3, boss: 2, well: 2, spokes: 2 }), under: mode === 'dome' ? 'gills' : rng.weighted({ gills: 3, struts: 2 }), gills: rng.int(40, 84), glowAt: rng.pick(['rim', 'ribs', 'centre', 'gills', 'centre']),
  }
}

/** One great disc: dish, dome or table, a rolled rim under drifts of crystals, ribs, a centre, and gills or struts beneath. */
ORGANS.parasol = (ctx, m, f, R, tip) => {
  const rng = ctx.rng, pal = ctx.pal, o = ctx.once('disc', r => discOptions(r, ctx.g)), lit = ctx.lit, seed = rng.range(0, 99), ph = rng.next()
  const L = o.roll, rc = 1 - L, rn = clamp((tip?.r ?? R * 0.08) / R, 0.03, 0.3), through = !!tip?.through, share = Math.min(1, (R / (ctx.height * 0.4)) ** 2, lod({ ...ctx, organ: 'parasol' }, R, 60000) * 1.5), fine = clamp(Math.sqrt(share) * 1.3, 0.3, 1)
  const well = o.centre === 'well' ? rng.range(0.06, 0.14) : 0
  const top = r => (o.mode === 'dish' ? o.depth * (r / rc) ** 2 : o.mode === 'dome' ? o.depth * (1 - (r / rc) ** 2) : o.depth * r / rc) - well * Math.exp(-((r / 0.13) ** 2))
  const thick = r => o.mode === 'dome' ? mix(0.09, 0.025, r) : mix(0.16, 0.045, r)
  // Profile (r, h) by arc length: top from the centre (or from the neck, when the neck runs on through), round the roll, back under to the neck.
  const prof = [], push = (r, h, zone) => { const l = prof.length ? Math.hypot(r - prof[prof.length - 1].r, h - prof[prof.length - 1].h) : 0; prof.push({ r, h, zone, s: (prof.length ? prof[prof.length - 1].s : 0) + l }) }
  const A = 26, r0 = through ? rn * 1.05 : 0
  if (through) push(rn * 0.9, top(rn) + 0.05, 0)
  for (let i = 0; i <= A; i++) { const r = mix(r0, rc, (i / A) ** 1.15); push(r, top(r), 0) }
  const slope = (top(rc) - top(rc - 0.01)) / 0.01, th0 = Math.atan2(1, -slope), C = [rc - L * Math.cos(th0), top(rc) - L * Math.sin(th0)], sweep = Math.PI * 1.25
  for (let i = 1; i <= 16; i++) { const th = th0 - i / 16 * sweep; push(C[0] + Math.cos(th) * L, C[1] + Math.sin(th) * L, 1) }
  const e = prof[prof.length - 1], B = 14
  for (let i = 1; i <= B; i++) { const k = i / B, r = mix(e.r, rn, k), h = mix(e.h, top(r) - thick(r), smooth(0, 0.35, k)); push(r, h, 2) }
  const S = prof[prof.length - 1].s, rollS = [prof[A + (through ? 1 : 0)].s, prof[A + (through ? 1 : 0) + 16].s]
  const look = s => { let lo = 0, hi = prof.length - 1; while (hi - lo > 1) { const k = (lo + hi) >> 1; if (prof[k].s <= s) lo = k; else hi = k } const a = prof[lo], b = prof[hi], u = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0; return { r: mix(a.r, b.r, u), h: mix(a.h, b.h, u), zone: u < 0.5 ? a.zone : b.zone } }
  const rib = a => Math.abs(Math.cos(a * o.ribs / 2)) ** 3
  const P = (a, s) => {
    const q = look(s), k = clamp(q.r) ** 2, e2 = o.lobes ? 1 + o.lobeDepth * k * (Math.abs(Math.cos(a * o.lobes / 2 + ph * 6)) ** 0.7 - 0.6) : 1
    const lift = o.ruffle * k * (Math.sin(a * o.waves + ph * 6) + 0.4 * Math.sin(a * (o.waves * 2 + 1) + ph * 9)) + (q.zone === 0 ? o.ribDepth * rib(a) * Math.sin(Math.PI * clamp(q.r / rc)) : 0)
    return [Math.cos(a) * q.r * e2, q.h + lift, Math.sin(a) * q.r * e2]
  }
  const N = (a, s) => { const d = 0.004, p = P(a, s), ds = sub(P(a, s + d), P(a, s - d)), da = sub(P(a + d, s), P(a - d, s)); return { p, n: norm(cross(da, ds)) } }
  const up = dirToLocal(f, UP), lip = pal.nubAt(0.05)
  m.at(f, R).flex(0)
  // Where the disc meets the neck it must move with the neck, not squeeze through it when it beats. Near the neck each vertex
  // pivots on itself and so rides the neck's surface; within a short band the pivot slides back to the disc's centre and the
  // disc's own beat fades in. hug: the surface touches the neck there (the underside, and the top of a disc the neck runs through).
  const neck = tip?.limb?.nodes, gap = p => { // distance from the neck's surface in units of its radius there, by its nearest stretch
    if (!neck) return Math.hypot(p[0], p[2]) / rn
    const w = m.world(p); let best = 1e9
    for (let i = 1; i < neck.length; i++) { const a = neck[i - 1], b = neck[i], ab = sub(b.p, a.p), t = clamp(((w[0] - a.p[0]) * ab[0] + (w[1] - a.p[1]) * ab[1] + (w[2] - a.p[2]) * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1)), q = mad(a.p, ab, t), r = mix(a.r, b.r, t); best = Math.min(best, Math.hypot(w[0] - q[0], w[1] - q[1], w[2] - q[2]) / r) }
    return best
  }
  const pin = (p, hug) => { const w = hug ? smooth(1.8, 1.02, gap(p)) : 0; return m.root([p[0] * w, p[1] * w, p[2] * w], [0, 1, 0]) }, unpin = () => m.root([0, 0, 0], [0, 1, 0])
  const nu = ctx.k(Math.round(144 * fine), 24), nv = prof.length - 1
  // The profile runs from the centre outwards, so the grid's own normals point in: flip it.
  surface(m, nu, nv, (u, v) => P(u * TAU, prof[Math.round(v * nv)].s), {
    loop: true, flip: true, paint: (u, v, p) => {
      const q = prof[Math.round(v * nv)], a = u * TAU, rb = rib(a), cloud = fbm(p[0] * 3 + seed, p[1] * 3, p[2] * 3, 3)
      pin(p, q.zone === 2 || (through && q.zone === 0))
      let c, ao = 1, g = 0, soft = 0.6
      if (q.zone === 0) {
        const w = q.r / rc, band = Math.sin(Math.PI * clamp((w - o.bandAt) * o.bands * 3)) ** 2 * smooth(o.bandAt - 0.05, o.bandAt, w); c = pal.discAt(clamp(w * 0.9 + cloud * 0.2))
        c = c.map((x, i) => mix(mix(x * (0.6 + 0.55 * rb), pal.rim[i] * (0.8 + 0.3 * rb), band * 0.55), lip[i], smooth(0.84, 1, w) * 0.75))
        ao = 0.55 + 0.45 * smooth(0, 0.5, w + well * 2); g = o.glowAt === 'ribs' ? rb ** 6 * 0.6 * smooth(0.15, 0.6, w) : o.glowAt === 'centre' ? smooth(0.35, 0, w) * (well ? 1 : 0.5) : 0; soft = 0.8
      } else if (q.zone === 1) { c = lip.map((x, i) => mix(x, pal.rim[i], cloud * 0.4 + 0.1)); ao = 0.6; g = o.glowAt === 'rim' ? 0.45 : 0; soft = 0.5 }
      else { const w = q.r; c = pal.backAt(clamp(w * 0.85 + cloud * 0.2)); c = c.map(x => x * (0.7 + 0.3 * rb)); ao = 0.45 + 0.4 * w; soft = 0.75 }
      m.ink(ctx.mark(c, m.world(p), 0.8), ao).skin(soft, 0.5).glow(pal.glow, g * lit)
    },
  })
  // Drifts of crystals over the roll, spilling onto the top.
  const sz = o.size, band = TAU * ((rollS[1] - rollS[0]) * 0.72 + o.span), n = ctx.count(Math.min(3600, o.density * band / (sz * sz * 1.5)))
  const prof2 = { crystal: PROFILES.crystal, block: [[0.7, 0], [0.72, 1.7], [0.58, 1.9], [0, 1.96]], nub: PROFILES.nub, spine: PROFILES.spine, club: PROFILES.club, druse: PROFILES.crystal }[o.crystal], sides = { block: 4, spine: 4 }[o.crystal] ?? 6
  // Budget by triangles, and give smaller discs of a stack fewer.
  // Small discs (a stack, or many heads on another family) get fewer, and one pool caps the whole plant.
  const per = (prof2.length - 1) * sides * 2 * (o.crystal === 'druse' ? 2 : 1), pool = ctx.once('crystals', () => ({ left: ctx.count(150000) }))
  const nn0 = Math.max(0, Math.min(n, ctx.count(Math.round(140000 / per * share)), Math.floor(pool.left / per))); pool.left -= nn0 * per
  const s0 = rollS[0], s1 = rollS[0] + (rollS[1] - rollS[0]) * 0.72, topSpan = o.span, alt = mix3(pal.top, pal.tip, 0.35)
  unpin(); m.skin(0.55, 0.6).flex(0)
  for (let i = 0; i < nn0; i++) {
    const a = i * GOLDEN + rng.range(-0.002, 0.002), x = rng.next(), onTop = x < topSpan / (topSpan + (s1 - s0))
    let s; if (onTop) { const r = rc - (rng.next() ** 1.6) * topSpan; let lo = 0; while (lo < prof.length - 1 && !(prof[lo].zone === 0 && prof[lo].r <= r && prof[lo + 1].r >= r)) lo++; s = prof[Math.min(lo, prof.length - 1)].s } else s = mix(s0, s1, rng.next())
    const w = 0.5 + 0.5 * noise(Math.cos(a) * 3.2 + seed, Math.sin(a) * 3.2, s * 4), w2 = 0.5 + 0.5 * noise(Math.cos(a) * 2.4 - seed, Math.sin(a) * 2.4, s * 3)
    if (w < o.drift * 0.28 || (onTop && w < 0.4 + 0.3 * (rc - look(s).r) / topSpan)) continue
    const { p, n: nn } = N(a, s), k = sz * mix(0.5, 1.45, w ** 1.3) * rng.range(0.8, 1.15) * (onTop ? 0.7 : 1), tone = o.twoTone ? smooth(0.42, 0.62, w2) : 0, glowK = o.twoTone ? tone : smooth(0.5, 0.65, w)
    const many = o.crystal === 'druse' ? rng.int(1, 3) : 1
    for (let j = 0; j < many; j++) {
      const d = norm(add(nn, mul(rng.dir(), 0.3 + j * 0.25))), kk = k * (j ? 0.7 : 1)
      pin(p, true); turned(m, mad(p, nn, -kk * 0.25), d, kk, prof2, { sides, paint: v => m.ink(mix3(pal.nubAt(0.1 + v * 0.9 * (0.6 + w * 0.4)), mix3(shade(pal.top, 0.9), mix3(alt, pal.tip, 0.5), v), tone), 0.45 + 0.55 * v).glow(pal.glow2, v ** 2 * (o.glowAt === 'rim' ? 0.15 + 0.75 * glowK : 0.25 * glowK) * lit) })
    }
  }
  // Underneath: gills, or struts that spring from the neck like an umbrella's stretchers.
  m.skin(0.75, 0.4)
  const under = r => top(r) - thick(r) - 0.004
  if (o.under === 'gills') {
    const g = ctx.count(Math.round(o.gills * fine)), depth = o.mode === 'dome' ? rng.range(0.1, 0.2) : rng.range(0.05, 0.11)
    for (let i = 0; i < g; i++) {
      const a = i / g * TAU, short = i % 2 ? rng.range(0.3, 0.6) : 0, ra = mix(rn, rc, short), wv = rng.range(0, 6)
      surface(m, 1, ctx.k(12, 5), (u, v) => { const r = mix(ra, rc - L * 0.3, v), d = depth * Math.sin(Math.PI * clamp((r - rn) / (rc - rn))) ** 0.6 * (1 - short * 0.3), b = a + 0.012 * Math.sin(v * 9 + wv) * u; return [Math.cos(b) * r, under(r) - d * u, Math.sin(b) * r] }, { thin: true, paint: (u, v, p) => pin(p, true).ink(pal.backAt(0.25 + v * 0.6).map(x => x * (0.6 + 0.4 * u)), 0.5 + 0.3 * u).glow(pal.glow, o.glowAt === 'gills' ? u ** 4 * 0.7 * lit : 0) })
    }
  } else {
    const g = Math.round(o.gills / 4)
    for (let i = 0; i < g; i++) {
      const a = (i + 0.5) / g * TAU, reach = rng.range(0.55, 0.85), pts = []
      for (let j = 0; j <= 10; j++) { const v = j / 10, r = mix(rn * 0.9, reach, v); pts.push([Math.cos(a) * r, under(r) - 0.12 * reach * Math.sin(Math.PI * v) ** 0.8 * (1 - v * 0.3) + (j === 0 ? -0.02 : 0), Math.sin(a) * r]) }
      tube(m, pts, { sides: ctx.sides(6), radius: t => mix(0.022, 0.009, t), cap: 'round', paint: (t, a, p) => pin(p, true).skin(0.35, 0.5).ink(pal.stemAt(0.8 + t * 0.2), 0.6 + 0.4 * t).glow(pal.glow, o.glowAt === 'gills' ? t ** 2 * 0.5 * lit : 0) })
    }
  }
  unpin()
  // The centre.
  const c0 = top(0)
  if (through) { /* the neck carries on up through a collar */ }
  else if (o.centre === 'tongues') {
    const n2 = ctx.count(rng.int(18, 40)), len = rng.range(0.25, 0.5)
    for (let i = 0; i < n2; i++) {
      const a = i * GOLDEN, l = len * rng.range(0.6, 1.2), curl = rng.range(1.5, 3.5) * rng.sign(), pts = [], pr = rng.next(); let r = rng.range(0.02, 0.08), b = a
      for (let j = 0; j <= 12; j++) { const v = j / 12; pts.push([Math.cos(b) * r, top(r) + 0.02 + 0.06 * v ** 3, Math.sin(b) * r]); r += l / 12 * (1 - v * 0.5); b += curl * v ** 3 * 0.12 }
      tube(m, pts, { sides: ctx.sides(6), radius: t => 0.022 * (1.1 - t * 0.6) * (1 + 0.6 * Math.exp(-((t - 0.95) ** 2) * 300)), paint: t => m.flex(l * 0.25, t, pr).skin(0.65, 0.6).ink(pal.threadAt(0.1 + t * 0.85), 0.5 + 0.5 * t).glow(pal.glow, (o.glowAt === 'centre' ? t ** 3 * 0.8 : t ** 4 * 0.3) * lit) })
    }
    turned(m.flex(0), [0, c0 - 0.01, 0], [0, 1, 0], 0.05, PROFILES.ball, { sides: 10, paint: v => m.ink(pal.throat, 0.6).glow(pal.glow, 0.4 * lit) })
  } else if (o.centre === 'boss') {
    const rb = rng.range(0.1, 0.17), fold = rng.range(6, 12)
    m.skin(0.4, 0.6)
    surface(m, ctx.k(40, 16), ctx.k(12, 6), (u, v) => { const a = u * TAU, b = v * Math.PI / 2, d = 1 + 0.12 * fbm(Math.cos(a) * fold * Math.cos(b) + seed, Math.sin(b) * fold, Math.sin(a) * fold * Math.cos(b), 2); return [Math.cos(a) * Math.cos(b) * rb * d, c0 - 0.01 + Math.sin(b) * rb * 0.75 * d, Math.sin(a) * Math.cos(b) * rb * d] }, { loop: true, flip: true, paint: (u, v, p) => { const fz = fbm(p[0] * 60 + seed, p[1] * 60, p[2] * 60, 2); m.ink(pal.discAt(0.1 + 0.3 * smooth(-0.2, 0.3, fz)), 0.5 + 0.5 * smooth(-0.3, 0.2, fz)).glow(pal.glow, o.glowAt === 'centre' ? 0.5 * smooth(0, 0.3, -fz) * lit : 0) } })
  } else if (o.centre === 'spokes') {
    const k = rng.int(10, 22), hub = 0.06
    for (let i = 0; i < k; i++) {
      const a = (i + 0.5) / k * TAU, pts = []
      for (let j = 0; j <= 12; j++) { const v = j / 12, r = mix(hub, rc * 0.96, v); pts.push([Math.cos(a) * r, top(r) + 0.012 + 0.07 * Math.sin(Math.PI * v) * (1 - v * 0.4), Math.sin(a) * r]) }
      tube(m, pts, { sides: ctx.sides(6), radius: t => mix(0.02, 0.008, t), paint: t => m.skin(0.3, 0.6).ink(pal.stemAt(0.7 + t * 0.3), 0.7 + 0.3 * t).glow(pal.glow, o.glowAt === 'centre' ? (1 - t) * 0.4 * lit : 0) })
    }
    turned(m, [0, c0 - 0.02, 0], [0, 1, 0], 0.06, PROFILES.ball, { sides: 10, paint: v => m.ink(pal.stemAt(0.9), 0.7).glow(pal.glow2, 0.5 * lit) })
  } else if (o.centre === 'well') { // a ring of beads round the lit pit
    const k = ctx.count(rng.int(14, 26))
    for (let i = 0; i < k; i++) { const a = i / k * TAU, r = 0.15, p = [Math.cos(a) * r, top(r), Math.sin(a) * r]; turned(m, p, norm([Math.cos(a) * 0.3, 1, Math.sin(a) * 0.3]), 0.022, PROFILES.bead, { sides: 6, paint: v => m.ink(pal.nubAt(0.5 + v * 0.5), 0.6 + 0.4 * v).glow(pal.glow2, v * 0.6 * lit) }) }
  }
  m.at()
}
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

/** A lacy net skirt hung from high on the stem: two families of helical threads beaded where they cross. */
COVERS.veil = (ctx, m, sk) => {
  const rng = ctx.rng, pal = ctx.pal, trunk = sk.limbs[0], pts = limbPoints(ctx, trunk, 2), rl = rail(pts.map(q => q.p)), H = ctx.height
  let t0 = rng.range(0.82, 0.94); const len = rng.range(0.25, 0.42) * (ctx.g.coverLength ?? 1), k = ctx.count(Math.round(rng.range(14, 26) * (ctx.g.coverDensity ?? 1))), turns = rng.range(0.25, 0.5), flare = rng.range(1.8, 3.4)
  // A net never runs through a disc: the skirt ends above the highest disc lower on the neck, or, with no room under the
  // crown, hangs under the lowest disc instead.
  const discs = sk.tips.filter(t => t.through && t.node.u < t0).map(t => t.node.u)
  let t1 = Math.max(t0 - len, ...discs.map(u => u + 0.07))
  if (t0 - t1 < 0.1 && discs.length) { t0 = Math.min(...discs) - 0.04; t1 = Math.max(0.1, t0 - len) }
  if (t0 - t1 < 0.05) return
  const inset = ctx.g?.facets > 0 ? 0.72 : ctx.g?.square > 0 ? 0.84 : 1.05
  const at = (a, v) => { const f = rl.at(mix(t0, t1, v)), q = pts[Math.round(mix(t0, t1, v) * (pts.length - 1))], r = q.r * (inset + flare * v ** 1.3) + (inset < 1 ? 0 : H * 0.002), d = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a))); return { p: mad(f.o, d, r), q } }
  m.at().skin(0.6, 0.5)
  for (const dir of [1, -1]) for (let i = 0; i < k; i++) {
    const a0 = i / k * TAU, path = [], Q = [], C = [], A = [], M = ctx.k(16, 6)
    for (let j = 0; j <= M; j++) { const v = j / M, a = a0 + dir * turns * TAU * v, { p, q } = at(a, v); path.push(p); Q.push(q); C.push(rl.at(mix(t0, t1, v))); A.push(a / TAU) }
    // A thread is a stem pivoting on the neck's axis: the skirt flares with the neck's breath and its beads ride it. Its sway
    // follows its angle round the neck, so two threads crossing at a bead move as one.
    tube(m, path, { sides: 4, radius: t => H * 0.0016 * (1.2 - t * 0.5), cap: 'none', keepRoot: true, paint: t => { const j = Math.round(t * M), q = Q[j]; m.root(C[j].o, C[j].y, false).bind(q.flex, q.phase).flex(H * 0.03, t, A[j]).ink(pal.threadAt(0.2 + t * 0.6), 0.7 + 0.3 * t).glow(pal.glow, t ** 2 * 0.3 * ctx.lit) } })
  }
  // A bead where threads cross (every other row), and a hem of drops.
  const rows = Math.floor(2 * turns * k)
  for (let c = 2; c <= rows; c += 2) for (let i = 0; i < k; i++) {
    const v = c / (2 * turns * k), { p, q } = at(i / k * TAU + turns * TAU * v, v)
    m.bind(q.flex, q.phase).flex(H * 0.03, v, (i / k * TAU + turns * TAU * v) / TAU)
    turned(m, p, norm(sub(p, rl.at(mix(t0, t1, v)).o)), H * 0.0026, PROFILES.ball, { sides: 5, paint: w => m.ink(pal.nubAt(0.4 + w * 0.6), 0.7 + 0.3 * w).glow(pal.glow2, 0.2 * ctx.lit) })
  }
  for (let i = 0; i < k; i++) { const { p, q } = at(i / k * TAU + turns * TAU, 1); m.bind(q.flex, q.phase).flex(H * 0.03, 1, i / k + turns); turned(m, p, [0, -1, 0], H * 0.004, PROFILES.drop, { sides: 5, paint: w => m.ink(pal.nubAt(0.5 + w * 0.5), 0.7 + 0.3 * w).glow(pal.glow2, 0.6 * ctx.lit) }) }
}
