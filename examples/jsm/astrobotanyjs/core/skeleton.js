// Where stems go. A skeleton is { limbs: [{ nodes: [{ p, r, t, flex, phase }], depth }], tips: [...], height }.
// t runs 0 at the root to 1 at the furthest tip; flex is how far that point sways; phase is its rhythm, continuous across forks.
import { add, clamp, cross, dist, dot, GOLDEN, len, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from './math.js'

const UP = [0, 1, 0]
export class Grower {
  /** g, optional: the plant's genes. Its angular dials angles and steps (0..1) square every limb up as it grows; at 0 nothing changes. */
  constructor(rng, g) { this.rng = rng; this.limbs = []; this.tips = []; this.ang = g?.angles > 0 || g?.steps > 0 ? { snap: clamp(g.angles ?? 0), steps: clamp(g.steps ?? 0), grid: rng.fork('grid').chance(0.35) ? Math.PI / 3 : Math.PI / 2 } : null }
  /**
   * Grow one limb. opts: r0, r1, steps, wander (radians of drift), rise (pull to the sky, negative droops),
   * bend: [axis, radians] an even curve, curl (extra turn near the tip), taper (power), from: parent node, tip: false to leave it bare.
   */
  limb(start, dir, length, { r0 = 0.1, r1 = 0.02, steps = 10, wander = 0.3, rise = 0, bend, curl = 0, curlAxis, taper = 1, depth = 0, from, tip = true, flare = 0, swell = 0, flat = 0 } = {}) {
    const rng = this.rng, nodes = [], step = length / steps; let p = start, d = norm(dir), ax = perp(d)
    const ph = from?.phase ?? rng.next(), drift = from ? rng.range(-0.12, 0.12) : 0, base = from?.len ?? 0
    for (let i = 0; i <= steps; i++) {
      const t = i / steps
      let r = mix(r0, r1, t ** taper)
      if (flare) r *= 1 + flare * Math.exp(-t * length / (r0 * 1.6))
      if (swell) r *= 1 + swell * Math.sin(Math.PI * clamp(t * 1.15)) ** 1.5
      nodes.push({ p, r, len: base + length * t, phase: ph + drift * t, u: t })
      ax = norm(add(ax, mul(rng.dir(), 0.6)))
      d = norm(rotate(d, norm(cross(d, ax)), wander * rng.range(0.2, 1) / steps * 3))
      if (rise) d = steer(d, rise > 0 ? UP : [0, -1, 0], Math.abs(rise) / steps * (0.5 + t))
      if (bend) d = rotate(d, bend[0], bend[1] / steps)
      if (curl) d = rotate(d, curlAxis ?? perp(d), curl / steps * t * 2)
      if (flat) d = norm([d[0], d[1], d[2] * (1 - flat)])
      p = mad(p, d, step)
    }
    if (this.ang) nodes.splice(0, nodes.length, ...squared(nodes, from, this.ang, base))
    const limb = { nodes, depth }; this.limbs.push(limb)
    const e = nodes[nodes.length - 1]
    limb.dir = norm(sub(e.p, nodes[nodes.length - 2].p))
    if (tip) this.tips.push({ limb, node: e, p: e.p, dir: limb.dir, r: e.r, depth })
    return limb
  }
  /** Node at fraction t of a limb, with its direction. */
  at(limb, t) { const f = clamp(t) * (limb.nodes.length - 1), i = Math.min(limb.nodes.length - 2, Math.floor(f)), u = f - i, a = limb.nodes[i], b = limb.nodes[i + 1], o = { dir: norm(sub(b.p, a.p)) }; o.p = add(a.p, mul(sub(b.p, a.p), u)); for (const k of ['r', 'len', 'phase']) o[k] = mix(a[k], b[k], u); return o }
  /** Drop the tip of a limb that forked. */
  bare(limb) { this.tips = this.tips.filter(t => t.limb !== limb) }
  done() {
    let L = 0.001, top = 0.001
    for (const l of this.limbs) for (const n of l.nodes) { L = Math.max(L, n.len); top = Math.max(top, n.p[1]) }
    for (const l of this.limbs) for (const n of l.nodes) { n.t = n.len / L; n.flex = clamp(n.len / L) }
    for (const t of this.tips) { t.flex = t.node.flex; t.phase = t.node.phase; t.t = t.node.t }
    return { limbs: this.limbs, tips: this.tips, height: top, length: L }
  }
}

const DOWN = [0, -1, 0], AXES = [[1, 0, 0], [-1, 0, 0], UP, DOWN, [0, 0, 1], [0, 0, -1]], angle = (a, b) => Math.acos(clamp(dot(a, b), -1, 1))
/** The grid direction nearest `want`. Right angles keep to the world's axes; 60 degrees turns off the current run, any way round it. */
function turn(c, want, grid) {
  if (grid > 1.2) { let best = UP, s = -2; for (const a of AXES) { if (c && Math.abs(dot(a, c)) > 0.5) continue; const k = dot(a, want); if (k > s) { s = k; best = a } } return best }
  if (!c) return angle(want, UP) < grid * 0.5 ? UP : turn(UP, want, grid)
  const q = clamp(Math.round(angle(c, want) / grid), 1, 2) * grid, w = sub(want, mul(c, dot(want, c))), d = norm(add(mul(c, Math.cos(q)), mul(len(w) < 1e-4 ? perp(c) : norm(w), Math.sin(q))))
  return angle(d, UP) < 0.35 ? UP : angle(d, DOWN) < 0.35 ? DOWN : d
}
/** A limb rewritten as straight runs that turn only at grid angles (the angles dial), then as a flight of stairs (steps), each blended in by its dial. */
function squared(nodes, from, { snap, steps, grid }, base) {
  const n = nodes.length - 1, P = nodes.map(q => q.p), D = [], L = []
  for (let i = 0; i < n; i++) { const d = sub(P[i + 1], P[i]); L.push(len(d)); D.push(len(d) > 1e-9 ? norm(d) : UP) }
  let Q = P
  if (snap > 0) {
    // A branch never runs along its parent: it leaves at one grid step at least, then holds its line until the wish to turn is strong.
    const ref = from ? norm(from.dir ?? from.d ?? UP) : null, S = [P[0]]; let c = null
    for (let i = 0; i < n; i++) { if (!c) c = ref ? turn(ref, D[i], grid) : turn(null, D[i], grid); else if (angle(c, D[i]) > grid * 0.5 + 0.12) c = turn(c, D[i], grid); S.push(mad(S[i], c, L[i])) }
    Q = P.map((p, i) => lerp(p, S[i], snap))
  }
  let pts = Q.map((p, i) => ({ p, r: nodes[i].r, phase: nodes[i].phase, u: nodes[i].u }))
  if (steps > 0) { // about four treads and risers to a limb
    const k = Math.max(1, Math.round(n / 4)), out = [pts[0]], half = (a, b, p) => ({ p, r: (a.r + b.r) / 2, phase: (a.phase + b.phase) / 2, u: (a.u + b.u) / 2 })
    for (let i = 0; i < n; i += k) { const a = pts[i], b = pts[Math.min(n, i + k)], d = sub(b.p, a.p); out.push(half(a, b, lerp(lerp(a.p, b.p, 0.5), add(a.p, [d[0], 0, d[2]]), steps)), b) }
    pts = out
  }
  // Even spacing, about a limb's width apart, keeps the spline through each corner tight and free of loops.
  const seg = []; let total = 0
  for (let i = 1; i < pts.length; i++) { const l = dist(pts[i].p, pts[i - 1].p); if (l > 1e-9) { seg.push({ a: pts[i - 1], b: pts[i], at: total, l }); total += l } }
  if (!seg.length) return nodes
  const r = nodes.reduce((s, q) => s + q.r, 0) / nodes.length, N = Math.max(2, Math.round(total / clamp(r * 1.6, total / 64, total / 6))), out = []
  for (let j = 0, k = 0; j <= N; j++) {
    const s = total * j / N; while (k < seg.length - 1 && seg[k].at + seg[k].l < s) k++
    const { a, b, at, l } = seg[k], t = clamp((s - at) / l)
    out.push({ p: lerp(a.p, b.p, t), r: mix(a.r, b.r, t), len: base + s, phase: mix(a.phase, b.phase, t), u: mix(a.u, b.u, t), d: norm(sub(b.p, a.p)) })
  }
  return out
}

const out = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]

/**
 * Forms. Each takes (rng, g) and returns a skeleton. Shared genes:
 * height, girth (trunk radius / height), arms (branches), tiers (levels of forking), spread 0..1, droop -1..1, wander 0..1, flare 0..1, lean 0..1
 */
export const FORMS = {
  /** Trunk that opens into a few rising arms, like a vase sponge or a candelabra. */
  vase(rng, g) {
    const G = new Grower(rng, g), H = g.height, r = H * g.girth, a0 = rng.range(0, TAU), split = rng.range(0.34, 0.5)
    const trunk = G.limb([0, 0, 0], out(rng.range(0, TAU), g.lean * 0.35), H * split, { r0: r, r1: r * 0.74, steps: 16, wander: g.wander * 0.35, flare: g.flare * 1.1, tip: false })
    const fork = (from, dir, L, rad, level) => {
      const n = level === 0 ? Math.max(2, g.arms) : rng.int(1, 2) + (rng.chance(g.spread * 0.6) ? 1 : 0), a = rng.range(0, TAU)
      for (let i = 0; i < n; i++) {
        const tilt = mix(0.25, 0.95, g.spread) * rng.range(0.65, 1.15) * (level ? 0.8 : 1), az = (level ? a : a0) + i / n * TAU + rng.range(-0.3, 0.3)
        const side = norm(add(mul(perp(dir), Math.cos(az)), mul(cross(dir, perp(dir)), Math.sin(az)))), d = norm(add(mul(dir, Math.cos(tilt)), mul(side, Math.sin(tilt)))), l = L * rng.range(0.75, 1.15)
        const last = level >= g.tiers - 1
        const limb = G.limb(from.p, d, l, { r0: rad * rng.range(0.82, 0.95), r1: rad * (last ? 0.2 : 0.55), steps: 8, wander: g.wander * 0.6, rise: 0.35 - g.droop * 0.9, depth: level + 1, from, tip: last })
        if (!last) fork(limb.nodes[limb.nodes.length - 1], limb.dir, L * 0.72, rad * 0.55, level + 1)
      }
    }
    fork(trunk.nodes[trunk.nodes.length - 1], trunk.dir, H * (1 - split) * (g.tiers > 1 ? 0.62 : 0.95), r * 0.74, 0)
    return G.done()
  },
  /** One leader, side arms by the golden angle, shorter towards the top. */
  spire(rng, g) {
    const G = new Grower(rng, g), H = g.height, r = H * g.girth, trunk = G.limb([0, 0, 0], out(rng.range(0, TAU), g.lean * 0.2), H, { r0: r, r1: r * 0.16, steps: 18, wander: g.wander * 0.25, flare: g.flare })
    const n = Math.round(g.arms * 2.4), a0 = rng.range(0, TAU)
    for (let i = 0; i < n; i++) {
      const t = mix(0.26, 0.93, (i + 0.5) / n), f = G.at(trunk, t), L = H * mix(0.2, 0.55, g.spread) * (1.12 - t) * 1.3 * rng.range(0.8, 1.2)
      const b = G.limb(f.p, out(a0 + i * GOLDEN, mix(0.8, 1.45, g.spread) * rng.range(0.85, 1.1)), L, { r0: f.r * 0.55, r1: f.r * 0.12 + H * 0.0016, steps: 9, wander: g.wander * 0.7, rise: 0.25 - g.droop * 1.3, depth: 1, from: f })
      if (g.tiers > 1) for (let k = 0, m = rng.int(1, 3); k < m; k++) { const q = G.at(b, rng.range(0.35, 0.8)), s = norm(add(q.dir, mul(rng.dir(), 0.9))); G.limb(q.p, s, L * rng.range(0.25, 0.45), { r0: q.r * 0.7, r1: q.r * 0.25, steps: 6, wander: g.wander, rise: 0.2 - g.droop, depth: 2, from: q, tip: rng.chance(0.5) }) }
    }
    return G.done()
  },
  /** Level tiers of arms with clear air between them. */
  tiers(rng, g) {
    const G = new Grower(rng, g), H = g.height, r = H * g.girth, trunk = G.limb([0, 0, 0], out(0, g.lean * 0.15), H, { r0: r, r1: r * 0.2, steps: 16, wander: g.wander * 0.2, flare: g.flare })
    const rows = Math.max(2, g.tiers + 2)
    for (let j = 0; j < rows; j++) { const t = mix(0.3, 0.95, j / (rows - 1)), f = G.at(trunk, t), n = Math.max(3, Math.round(g.arms * (1.1 - t * 0.5))), a = rng.range(0, TAU); for (let i = 0; i < n; i++) G.limb(f.p, out(a + i / n * TAU, 1.35), H * mix(0.22, 0.5, g.spread) * (1.25 - t) * rng.range(0.85, 1.1), { r0: f.r * 0.6, r1: f.r * 0.15 + H * 0.002, steps: 9, wander: g.wander * 0.4, rise: 0.3 - g.droop, depth: 1, from: f }) }
    return G.done()
  },
  /** Arms arch up, then pour down. */
  weeping(rng, g) {
    const G = new Grower(rng, g), H = g.height, r = H * g.girth, trunk = G.limb([0, 0, 0], out(rng.range(0, TAU), g.lean * 0.4), H * 0.72, { r0: r, r1: r * 0.5, steps: 12, wander: g.wander * 0.4, flare: g.flare, tip: false }), n = Math.round(g.arms * 1.6)
    for (let i = 0; i < n; i++) { const f = G.at(trunk, mix(0.72, 1, (i + 0.5) / n)), a = i * GOLDEN + rng.range(-0.2, 0.2), L = H * mix(0.55, 0.95, g.spread) * rng.range(0.75, 1.1), side = [-Math.sin(a), 0, Math.cos(a)]; G.limb(f.p, out(a, 0.5), L, { r0: f.r * 0.6, r1: H * 0.003, steps: 16, wander: g.wander * 0.3, bend: [mul(side, -1), -(1.9 + g.droop * 0.7)], depth: 1, from: f }) }
    return G.done()
  },
  /** Bare trunk, then a flat wheel of ribs. */
  umbrella(rng, g) {
    const G = new Grower(rng, g), H = g.height, r = H * g.girth, trunk = G.limb([0, 0, 0], out(rng.range(0, TAU), g.lean * 0.5), H * 0.7, { r0: r, r1: r * 0.55, steps: 12, wander: g.wander * 0.5, flare: g.flare, tip: false }), n = Math.max(5, g.arms + 2), e = trunk.nodes[trunk.nodes.length - 1]
    for (let i = 0; i < n; i++) { const b = G.limb(e.p, out(i / n * TAU + rng.range(-0.15, 0.15), 0.55), H * mix(0.35, 0.65, g.spread) * rng.range(0.8, 1.1), { r0: e.r * 0.62, r1: e.r * 0.16, steps: 9, wander: g.wander * 0.4, rise: -0.5 - g.droop * 0.4, depth: 1, from: e }); for (let k = 0; k < g.tiers; k++) { const q = G.at(b, rng.range(0.4, 0.85)); G.limb(q.p, norm(add(q.dir, add(mul(rng.dir(), 0.7), [0, 0.35, 0]))), H * 0.2 * rng.range(0.7, 1.2), { r0: q.r * 0.7, r1: q.r * 0.25, steps: 6, wander: g.wander * 0.5, rise: 0.2, depth: 2, from: q }) } }
    return G.done()
  },
  /** One stem. Flowers, mushrooms, parasols. */
  single(rng, g) {
    const G = new Grower(rng, g), H = g.height, r = H * g.girth, a = rng.range(0, TAU), side = [-Math.sin(a), 0, Math.cos(a)]
    G.limb([0, 0, 0], out(a, g.lean * 0.5), H, { r0: r, r1: r * 0.62, steps: 18, wander: g.wander * 0.35, bend: [side, -g.lean * 0.9 * rng.range(0.4, 1)], flare: g.flare * 1.3, curl: g.droop > 0 ? -g.droop * 1.6 : 0, curlAxis: side })
    return G.done()
  },
  /** Many stems from one foot. */
  clump(rng, g) {
    const G = new Grower(rng, g), H = g.height, n = Math.max(2, g.arms), r = H * g.girth
    for (let i = 0; i < n; i++) { const q = Math.sqrt((i + 0.5) / n), a = i * GOLDEN, s = rng.range(0.6, 1.05) * (1 - q * 0.3); G.limb([Math.cos(a) * q * r * Math.sqrt(n) * 0.9, 0, Math.sin(a) * q * r * Math.sqrt(n) * 0.9], out(a, q * mix(0.15, 1, g.spread)), H * s, { r0: r * rng.range(0.75, 1.1), r1: r * rng.range(0.5, 0.8), steps: 12, wander: g.wander * 0.5, rise: 0.3 - g.droop, flare: g.flare * 0.5, depth: 0 }) }
    return G.done()
  },
  /** Everything in one plane: sea fans, espaliers. */
  fan(rng, g) {
    const G = new Grower(rng, g), H = g.height, r = H * g.girth
    const grow = (p, d, L, rad, level, from) => {
      const last = level >= g.tiers + 2, b = G.limb(p, d, L * rng.range(0.8, 1.15), { r0: rad, r1: rad * 0.72, steps: 5, wander: g.wander * 0.5, flat: 0.75, depth: level, from, flare: level ? 0 : g.flare, tip: last })
      if (last) return
      const e = b.nodes[b.nodes.length - 1], n = rng.chance(0.25 + g.spread * 0.2) ? 3 : 2
      for (let i = 0; i < n; i++) grow(e.p, norm(rotate(b.dir, [0, 0, 1], ((i / (n - 1)) - 0.5) * mix(0.7, 1.5, g.spread) + rng.range(-0.18, 0.18))), L * 0.84, rad * 0.72, level + 1, e)
    }
    grow([0, 0, 0], [0, 1, 0], H * 0.24, r, 0)
    return G.done()
  },
  /** Dense irregular forking: shrubs, staghorns, cloud trees. */
  thicket(rng, g) {
    const G = new Grower(rng, g), H = g.height, r = H * g.girth, roots = Math.max(1, Math.round(g.arms * 0.6))
    const grow = (p, d, L, rad, level, from) => {
      const last = level >= g.tiers + 1, b = G.limb(p, d, L * rng.range(0.75, 1.2), { r0: rad, r1: rad * (last ? 0.45 : 0.75), steps: 6, wander: g.wander * 0.8, rise: 0.3 - g.droop * 0.8, depth: level, from, tip: last })
      if (last) return
      const e = b.nodes[b.nodes.length - 1], n = rng.chance(0.35) ? 3 : 2
      for (let i = 0; i < n; i++) { const a = rng.range(0, TAU), x = perp(b.dir), side = add(mul(x, Math.cos(a)), mul(cross(b.dir, x), Math.sin(a))); grow(e.p, norm(add(b.dir, mul(side, mix(0.45, 1.2, g.spread) * rng.range(0.7, 1.2)))), L * 0.78, rad * 0.72, level + 1, e) }
    }
    for (let i = 0; i < roots; i++) grow([0, 0, 0], out(i / roots * TAU + rng.range(-0.4, 0.4), roots > 1 ? mix(0.3, 0.9, g.spread) * rng.range(0.6, 1.1) : g.lean * 0.3), H * 0.3, r, 0)
    return G.done()
  },
}
