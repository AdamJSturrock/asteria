// Shelf reefs: thin plates whose edges grow faster than their middles, so they buckle into ruffles that double towards the rim.
// One plate builder makes whorls round a column, spiral staircases, upright lettuce blades and funnels; the forms say where.
import { add, clamp, cross, dot, frame, GOLDEN, mad, mix, mul, norm, perp, smooth, steer, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { fbm } from '../core/noise.js'
import { blend } from '../core/color.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { PointGrid } from '../core/implicit.js'
import { STEMS, limbTube } from './stems.js'
import { ORGANS } from './organs.js'

const UP = [0, 1, 0]
/** Offset from a limb's axis, at the point nearest p, out to its wall in the direction of p. */
const wallOffset = (l, p) => {
  let best = 1e9, o = [0, 0, 0]
  for (let i = 1; i < l.nodes.length; i++) {
    const a = l.nodes[i - 1], b = l.nodes[i], d = sub(b.p, a.p), u = clamp(dot(sub(p, a.p), d) / (dot(d, d) || 1e-12)), c = mad(a.p, d, u), e = Math.hypot(...sub(p, c))
    if (e < best) { best = e; o = mul(norm(sub(p, c)), a.r + (b.r - a.r) * u) }
  }
  return o
}

/** A column with plate specs and a tip at each plate's root, so other families can still put heads there. */
function column(rng, g, H, lean = 0.15, thick = 1) {
  const G = new Grower(rng), r = H * mix(0.022, 0.05, g.bulk ?? 0.5) * thick
  const trunk = G.limb([0, 0, 0], norm([rng.range(-1, 1) * lean, 1, rng.range(-1, 1) * lean]), H, { r0: r * 1.3, r1: r * 0.7, steps: 14, wander: g.wander * 0.25, flare: 0.8, tip: false })
  return { G, trunk, r }
}
/** The column ends in a small funnel, not a bare post. */
const insetOf = g => g?.facets > 0 ? 0.68 : g?.square > 0 ? 0.78 : 1
const crown = (G, trunk, plates, rng, H, g) => { const e = trunk.nodes[trunk.nodes.length - 1]; plates.push({ o: mad(e.p, [0, 1, 0], -e.r * 0.5), n: UP, x: [1, 0, 0], a0: 0, a1: TAU, rIn: e.r * 0.8 * insetOf(g), R: H * rng.range(0.07, 0.12), cup: rng.range(0.5, 1), droop: 0, funnel: true, phase: e.phase, on: trunk }) }
const finish = (G, plates) => { const sk = G.done(); sk.plates = plates; for (const p of plates) p.all = plates; for (const p of plates) sk.tips.push({ p: p.o, dir: norm(add(p.x, [0, 0.8, 0])), r: p.R * 0.1, t: 0.6, flex: 0.05, phase: p.phase ?? 0, plate: p }); sk.flex = 0.1; for (const l of sk.limbs) for (const q of l.nodes) q.flex *= 0.12; return sk }

/** A pagoda: tiers up a column, each a whorl of one to three plates, broad below and small above. */
FORMS.shelfPagoda = (rng, g) => {
  const H = g.height, { G, trunk, r } = column(rng, g, H), tiers = clamp(Math.round(g.tiers + 2), 3, 6), plates = [], kIn = insetOf(g)
  for (let i = 0; i < tiers; i++) {
    const s = mix(0.22, 0.95, i / (tiers - 1)), f = G.at(trunk, s), R = H * mix(0.55, 0.18, i / (tiers - 1)) * mix(0.7, 1.25, g.spread) * rng.range(0.85, 1.15), k = rng.int(1, 3), a0 = rng.range(0, TAU)
    for (let j = 0; j < k; j++) {
      const span = TAU / k * rng.range(0.7, 0.95), a = a0 + j / k * TAU, x = [Math.cos(a), 0, Math.sin(a)], n = norm(add(UP, mul(x, rng.range(-0.25, 0.2))))
      plates.push({ o: add(f.p, [0, rng.range(-0.04, 0.04) * H, 0]), n, x: norm(sub(x, mul(n, dot(x, n)))), a0: -span / 2, a1: span / 2, rIn: f.r * 0.85 * kIn, R, cup: rng.range(-0.05, 0.3), droop: g.droop * 0.3, phase: f.phase, on: trunk })
    }
  }
  crown(G, trunk, plates, rng, H, g)
  return finish(G, plates)
}

/** A spiral staircase: one or two plates winding up a column, narrowing as they climb. */
FORMS.shelfSpiral = (rng, g) => {
  const H = g.height, { G, trunk, r } = column(rng, g, H, 0.06), n = rng.int(1, 2), turns = rng.range(1.6, 3.2), plates = [], kIn = insetOf(g)
  for (let j = 0; j < n; j++) { const f = G.at(trunk, 0.15), a0 = rng.range(0, TAU) + j * Math.PI; plates.push({ o: f.p, n: UP, x: [Math.cos(a0), 0, Math.sin(a0)], a0: 0, a1: turns * TAU, rIn: r * 0.9 * kIn, R: H * mix(0.3, 0.55, g.spread), shrink: 0.55, helix: H * 0.7 / (turns * TAU), cup: rng.range(-0.05, 0.12), droop: g.droop * 0.2, phase: f.phase, on: trunk }) }
  crown(G, trunk, plates, rng, H, g)
  return finish(G, plates)
}

/** Lettuce: a rosette of upright blades from one foot, curled and fused at their bases, ruffled along the top. */
FORMS.shelfLettuce = (rng, g) => {
  const H = g.height, G = new Grower(rng), n = clamp(Math.round(g.arms * 1.4), 4, 13), plates = [], a0 = rng.range(0, TAU), base = H * 0.08
  G.limb([0, 0, 0], UP, base, { r0: H * 0.07, r1: H * 0.06, steps: 3, tip: false })
  for (let i = 0; i < n; i++) {
    const a = a0 + i * GOLDEN * 1.0 + rng.range(-0.2, 0.2), q = Math.sqrt((i + 0.5) / n), o = [Math.cos(a) * q * H * 0.18, base * 0.5, Math.sin(a) * q * H * 0.18], out = norm([Math.cos(a) * mix(0.15, 0.6, g.spread) * q, 1, Math.sin(a) * mix(0.15, 0.6, g.spread) * q]), side = norm(cross(out, [Math.cos(a), 0, Math.sin(a)]))
    const R = H * rng.range(0.6, 1) * (1.05 - q * 0.3), n2 = norm(cross(side, out))
    plates.push({ o, n: n2, x: out, a0: -rng.range(0.5, 0.9), a1: rng.range(0.5, 0.9), rIn: 0, R, cup: rng.range(0.15, 0.45), droop: 0, upright: true, phase: rng.next() })
    // A midrib up each blade: the stalk draws it as a thin rib, and other families' covers find a stem there.
    G.limb(o, out, R * 0.75, { r0: H * 0.012, r1: H * 0.005, steps: 6, depth: 1, tip: false })
  }
  return finish(G, plates)
}

/** Funnels: a short stalk opening into one to three nested, whorled funnels, the inner ones rising from the outer. */
FORMS.shelfFunnel = (rng, g) => {
  const H = g.height, { G, trunk, r } = column(rng, g, H * 0.45, 0.2, 3.2), n = rng.int(2, 3), plates = [], scroll = rng.chance(0.5), kIn = insetOf(g) // a stout foot under a wide cup
  for (let j = 0; j < n; j++) {
    const f = G.at(trunk, mix(0.5, 1, j / (n - 1))), R = H * mix(0.75, 0.38, j / n) * mix(0.8, 1.2, g.spread), a = rng.range(0, TAU), turns = scroll ? rng.range(1.15, 1.5) : 1
    // A scroll winds a little past one turn on a shallow helix, so the funnel overlaps itself like a rolled leaf.
    plates.push({ o: f.p, n: norm([rng.range(-0.15, 0.15), 1, rng.range(-0.15, 0.15)]), x: [Math.cos(a), 0, Math.sin(a)], a0: 0, a1: TAU * turns, rIn: f.r * 0.8 * kIn, R, cup: rng.range(0.45, 0.85), helix: scroll ? R * 0.04 : 0, droop: 0, funnel: true, phase: f.phase, on: trunk })
  }
  return finish(G, plates)
}

/** The plate habit shared by every plate of one plant. */
const habit = ctx => ctx.once('shelf', q => ({ waves: q.int(3, 6), ruffle: (ctx.g.ruffle ?? 0.5) * q.range(0.06, 0.16), layers: q.int(3, 4), septa: q.int(50, 110), bands: q.range(8, 18), fringe: q.weighted({ short: 3, nubs: 3, streaming: 1, none: 1 }), lobes: q.int(3, 8), lobe: q.range(0.05, 0.22), thick: q.range(0.008, 0.016), ph: q.range(0, 99) }))

/**
 * One plate. spec: o root, n plate normal, x direction of angle 0, a0..a1 angle span, rIn inner radius, R outer radius,
 * helix rise per radian, shrink (outer radius lost over a spiral), cup (rise towards the edge), droop.
 * Height off the plane = cup and droop + ruffles whose count doubles in rings outwards, each fading in later than the last.
 */
export function plate(ctx, m, spec, defer = false) {
  const { pal, rng } = ctx, o = habit(ctx), H = ctx.height, z = norm(cross(spec.n, spec.x)), x = norm(cross(z, spec.n)), span = spec.a1 - spec.a0, full = span >= TAU - 1e-3
  const R = spec.R, ph = rng.range(0, TAU), wob = rng.range(0, TAU), turns = span / TAU
  const rOut = a => R * (1 - (spec.shrink ?? 0) * (a - spec.a0) / span) * (1 + o.lobe * Math.sin(a * o.lobes + wob) * (full || spec.helix ? 1 : Math.sin(Math.PI * (a - spec.a0) / span)))
  const lift = (r, a, v) => {
    let h = (spec.cup * r * r / R) - spec.droop * r * r / R + (spec.helix ?? 0) * (a - spec.a0)
    for (let k = 0; k < o.layers; k++) { const n = o.waves * 2 ** k * (spec.upright ? 0.6 : 1), start = 0.25 + k * 0.2; h += o.ruffle * R * 0.55 ** k * smooth(start, 1, v) ** 1.5 * Math.sin(a * n + ph * (k + 1) + (k ? Math.sin(a * 2 + k) : 0)) }
    return h
  }
  const at = (a, v) => { const r = mix(spec.rIn, rOut(a), v), c = Math.cos(a), s = Math.sin(a), h = lift(r, a, v); return [spec.o[0] + (x[0] * c + z[0] * s) * r + spec.n[0] * h, spec.o[1] + (x[1] * c + z[1] * s) * r + spec.n[1] * h, spec.o[2] + (x[2] * c + z[2] * s) * r + spec.n[2] * h] }
  const nu = ctx.k(Math.round(clamp(90 * Math.max(1, turns) * (span / TAU) ** 0.5 + 30, 30, 320)), 16), nv = ctx.k(Math.round(clamp(R / H * 60, 12, 30)), 6), seed = rng.range(0, 99), flex = spec.flex ?? 0.05
  // Lime, not a head: plate, lip and all are flesh of the column. Each point is pivoted at itself less the offset from the
  // column's axis to its wall, so as the column swells the plate moves out with the wall it grows from, as one, and never
  // beats or swells on its own. A plate with no column (a lettuce blade) holds still on its rib.
  const fix = p => m.root(spec.on ? sub(p, wallOffset(spec.on, p)) : p, spec.n, false), verts = []
  m.at().bind(flex, spec.phase ?? 0).flex(0)
  surface(m, nu, nv, (u, v) => at(spec.a0 + u * span, v), {
    thin: true, paint: (u, v, p) => {
      fix(p); verts.push(p); const a = spec.a0 + u * span, septum = Math.abs(Math.cos(a * o.septa * (0.4 + 0.6 * v))) ** 6, band = 0.5 + 0.5 * Math.sin(v * o.bands + fbm(p[0] * 5 / H + seed, p[1] * 5 / H, p[2] * 5 / H, 2) * 2), edge = smooth(0.8, 1, v)
      let c = blend(pal.stemAt(clamp(0.45 + 0.4 * v)), pal.disc, smooth(0.3, 0.9, v) * 0.55); c = blend(c, pal.rim, edge * 0.7).map(q => q * (0.85 + 0.12 * band - 0.18 * septum * (1 - edge)))
      m.ink(ctx.mark(c, p, 0.5 + v * 0.5), (0.55 + 0.45 * v) * ctx.ground(p)).skin(0.5, 0.45).glow(pal.glow, smooth(0.9, 1, v) * 0.55 * ctx.lit)
    },
  })
  // The growing edge: a rounded lip that gives the plate its thickness, then the fringe.
  const rim = [], N = nu; for (let i = 0; i <= N; i++) rim.push(at(spec.a0 + i / N * span, 1))
  const th = H * o.thick * (0.6 + R / H * 0.6)
  tube(m, rim, { sides: ctx.sides(5), radius: () => th, cap: full ? 'none' : 'round', keepRoot: true, paint: (t, a2, p) => (verts.push(p), fix(p)).ink(blend(pal.rim, pal.tip, 0.5), 0.85).skin(0.55, 0.55).glow(pal.glow, 0.6 * ctx.lit) })
  // The fringe, now or once every plate is drawn: near(p, r, foot, skip) is true where a plate lies within r of p (its own
  // plate too, away from the foot) and whatever would rest there is left off, since it would slide on it as the two moved.
  const fringe = (near = () => false) => {
    const M = H * 0.008
    if (o.fringe === 'none') return
    if (o.fringe === 'nubs') { // a crowded band of nubs on the upper face just inside the edge, densest at the lip
      const k = H * 0.011 * (0.7 + R / H * 0.5), area = Math.abs(span) * R * R * 0.25, n = ctx.count(Math.min(1400, Math.round(area / (k * k * 6))))
      for (let i = 0; i < n; i++) {
        const u = rng.next(), v = 1 - 0.22 * rng.next() ** 1.8, a = spec.a0 + u * span, p = at(a, v), q1 = at(a + 0.01, v), q2 = at(a, v - 0.02), nn = norm(cross(sub(q2, p), sub(q1, p))), up = dot(nn, spec.n) < 0 ? mul(nn, -1) : nn, size = k * rng.range(0.7, 1.3) * (0.6 + 0.4 * (v - 0.78) / 0.22), pr = rng.next(), d = norm(add(up, mul(rng.dir(), 0.25)))
        if (near(mad(p, d, size * 2.6), size * 0.7 + M, p, size * 4) || near(mad(p, d, size * 1.4), size * 0.8 + M, p, size * 4)) continue
        turned(m, p, d, size, PROFILES.nub, { sides: ctx.sides(5), paint: w => m.flex(size * 1.2, w, u * 4 + pr * 0.1).ink(pal.nubAt(0.3 + w * 0.7), 0.5 + 0.5 * w).glow(pal.glow2, w > 0.8 ? 0.5 * ctx.lit : 0) })
      }
      m.flex(0); return
    }
    const long = o.fringe === 'streaming', step = long ? H * 0.035 : H * 0.012, L = long ? H * 0.22 : H * 0.03, rimLen = rim.reduce((s, p, i) => i ? s + Math.hypot(p[0] - rim[i - 1][0], p[1] - rim[i - 1][1], p[2] - rim[i - 1][2]) : 0, 0), count = ctx.count(Math.min(long ? 160 : 700, Math.round(rimLen / step)))
    // Streaming threads are hair: one rhythm for the colony, combed past the threads before them and ended before they lie on one.
    const laid = ctx.once('shelf-threads', () => new PointGrid(H * 0.05)), beat = ctx.once('shelf-beat', q => q.next()), tr = th * 0.6
    for (let i = 0; i < count; i++) {
      const u = (i + rng.next()) / count, j = Math.min(N - 1, Math.floor(u * N)), p = rim[j], out = norm(sub(p, at(spec.a0 + u * span, 0.9))), l = L * (long ? rng.range(0.6, 1.3) : rng.range(0.8, 1.15)), pr = rng.next()
      // Fingers crowd the lip: near enough parallel and even that they do not cross their neighbours.
      if (!long) { const d = norm(add(out, mul(rng.dir(), 0.2))); if (near(mad(p, d, l * 0.9), l * 0.08 + M, p, l * 0.4) || near(mad(p, d, l * 0.5), l * 0.08 + M, p, l * 0.4)) continue; turned(m, p, d, l * 0.08, [[1, 0], [0.7, 5], [0.9, 10], [0, 12]], { sides: ctx.sides(4), paint: v => m.flex(l * 0.6, v, u * 3 + pr * 0.1).ink(pal.nubAt(0.4 + v * 0.6), 0.6 + 0.4 * v).glow(pal.glow2, v > 0.8 ? 0.6 * ctx.lit : 0) }); continue }
      const pts = [], K = ctx.k(12, 5), w = rng.range(0, 6); let c = p, d = norm(add(out, [0, 0.4, 0]))
      const blocked = (a, b) => { for (let n = Math.ceil(Math.hypot(...sub(b, a)) / (M * 0.8)), k = 1; k <= n; k++) { const e = mad(a, sub(b, a), k / n); if (e[1] < M || near(e, tr + M, p, H * 0.04) || laid.near(e[0], e[1], e[2], tr * 2 + M).length) return true } return false }
      for (let k = 0; k <= K; k++) {
        if (k > 1 && blocked(pts.at(-1), c)) break
        pts.push(c)
        const push = k > 1 ? laid.near(c[0], c[1], c[2], H * 0.05).reduce((v, e) => { const g = sub(c, e.p), q = Math.hypot(...g) || 1e-9; return mad(v, g, 1 / (q * q)) }, [0, 0, 0]) : [0, 0, 0]
        c = mad(c, d, l / K); d = norm(add(steer(d, norm(add(ctx.drift, [0, 0.1, 0])), 2.2 / K * (0.4 + k / K)), mul([Math.cos(w + k), 0.2, Math.sin(w + k)], 0.06)))
        if (Math.hypot(...push) > 1e-9) d = steer(d, norm(push), 0.4)
      }
      if (pts.length < 4) continue
      for (let k = 2; k < pts.length; k++) for (let n = Math.ceil(Math.hypot(...sub(pts[k], pts[k - 1])) / (M * 0.8)), q = 1; q <= n; q++) laid.add(mad(pts[k - 1], sub(pts[k], pts[k - 1]), q / n), 0)
      const lr = l * (pts.length - 1) / K
      tube(m, pts, { sides: ctx.sides(4), radius: t => th * 0.55 * (1.1 - 0.75 * t + 0.6 * Math.exp(-((t - 0.95) ** 2) * 400)), cap: 'point', paint: t => m.flex(lr * 0.45, t, beat).skin(0.7, 0.5).ink(pal.threadAt(t), 0.6 + 0.4 * t).glow(pal.glow2, t > 0.9 ? 0.85 * ctx.lit : 0.05 * ctx.lit) })
    }
    m.flex(0)
  }
  if (!defer) fringe()
  return { verts, fringe }
}

/** A light grid of every plate's vertices by plate: hit(p, r, id, foot, skip) when a vertex of another plate, or of plate id
 *  farther than skip from foot, lies within r of p. */
class Plates {
  constructor(s) { this.s = s; this.m = new Map() }
  key(x, y, z) { return `${Math.floor(x / this.s)},${Math.floor(y / this.s)},${Math.floor(z / this.s)}` }
  add(p, id) { const k = this.key(...p); (this.m.get(k) ?? this.m.set(k, []).get(k)).push(p, id) }
  hit(p, r, id, foot, skip) {
    const s = this.s, mine = q => foot && Math.hypot(q[0] - foot[0], q[1] - foot[1], q[2] - foot[2]) > skip
    for (let i = Math.floor((p[0] - r) / s); i <= Math.floor((p[0] + r) / s); i++) for (let j = Math.floor((p[1] - r) / s); j <= Math.floor((p[1] + r) / s); j++) for (let k = Math.floor((p[2] - r) / s); k <= Math.floor((p[2] + r) / s); k++) {
      const l = this.m.get(`${i},${j},${k}`); if (l) for (let n = 0; n < l.length; n += 2) if ((l[n + 1] !== id || mine(l[n])) && Math.hypot(l[n][0] - p[0], l[n][1] - p[1], l[n][2] - p[2]) < r) return true
    }
    return false
  }
}

/** A column ribbed with fine septa and buttressed at the foot. */
STEMS.shelfStalk = (ctx, m, sk) => {
  const { pal } = ctx, n = sk.limbs.length > 12 ? 4 : ctx.rng.int(14, 26) // ribs only where few stems carry them
  m.skin(0.3, 0.35)
  for (const l of sk.limbs) limbTube(ctx, m, l, { sides: n * 2, section: (a, t) => 1 - 0.07 * Math.abs(Math.cos(a * n / 2)) ** 2 + 0.25 * Math.exp(-t * 12) * Math.abs(Math.sin(a * 2.5)), color: (t, T, a) => blend(pal.stemAt(0.25 + T * 0.75), pal.base, Math.abs(Math.cos(a * n / 2)) ** 3 * 0.35) })
  // A tube is open at its root: a stalk standing on the sand gets a flat sole, or from below you look up inside it.
  for (const l of sk.limbs) {
    const q = l.nodes[0], d = norm(sub(l.nodes[1].p, q.p)); if (q.p[1] > q.r) continue // square to the stalk, which may lean
    m.at().root(q.p, d, false).bind(0, q.phase ?? 0).flex(0).glow().ink(pal.base, 0.4); m.held = true
    turned(m, mad(q.p, d, q.r * 0.02), mul(d, -1), q.r * 1.32, [[1, 0], [0, 0.04]], { sides: ctx.sides(n * 2) })
    m.at()
  }
}

/** A plate on any stem's end, its face turned to the light. */
ORGANS.plate = (ctx, m, f, R, tip) => {
  const all = tip?.plate?.all
  if (all) { // the first call draws every plate, then every fringe, so no fringe rests on a plate drawn after its own
    const done = ctx.once('plates', () => ({})); if (done.v) return; done.v = true
    const built = all.map((s, j) => plate(ctx.fork('tip' + j), m, s, true)), near = new Plates(ctx.height * 0.03)
    built.forEach((b, j) => b.verts.forEach(p => near.add(p, j)))
    built.forEach((b, j) => b.fringe((p, r, foot, skip) => near.hit(p, r, j, foot, skip)))
    return void m.at()
  }
  if (tip?.plate) return plate(ctx, m, tip.plate)
  const out = norm(sub(f.y, mul(UP, dot(f.y, UP) * 0.7))), n = norm(add(mul(UP, 1), mul(f.y, -0.3)))
  plate(ctx, m, { o: f.o, n, x: norm(sub(out, mul(n, dot(out, n)))), a0: -1.2, a1: 1.2, rIn: 0, R: R * 1.4, cup: 0.15, droop: 0, phase: tip?.phase ?? 0 })
}
