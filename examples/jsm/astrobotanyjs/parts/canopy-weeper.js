// Weepers: limbs that arch over and pour curtains almost to the ground: strings of beads, twisting ribbons or threads of lit pods.
// The curtain moves as one cloth. Registers FORMS.weeper, STEMS.sinew, COVERS.curtain, ORGANS.lantern.
import { add, clamp, cross, frame, GOLDEN, lerp, mad, mix, mul, norm, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { fbm, noise } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS } from './stems.js'
import { COVERS } from './covers.js'
import { ORGANS } from './organs.js'
import { capTips, limbPoints, out, rail, shade, stalk as stalkTube, strap, UP } from './canopy.js'

/** Four ways to hold a curtain up: a fountain of arching arms, a dome of ribs, tiers of whorls, or one long leaning arch. */
FORMS.weeper = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * g.girth, a0 = rng.range(0, TAU), plan = rng.weighted({ fountain: 4, dome: 2, tiers: 2, arch: 2 })
  // An arm that rises, then rolls over until it points at the ground.
  const arch = (from, q, az, tilt, L, r0, over, depth) => { const d = out(az, tilt), side = norm([-Math.sin(az), 0, Math.cos(az)]); const l = G.limb(q.p, d, L, { r0, r1: H * 0.0035, steps: 14, wander: g.wander * 0.25, bend: [side, over], depth, from: q }); l.parent = from; return l }
  if (plan === 'fountain' || plan === 'arch') {
    const lean = plan === 'arch' ? rng.range(0.55, 0.95) : g.lean * 0.35, split = plan === 'arch' ? rng.range(0.75, 0.9) : rng.range(0.4, 0.62)
    const side = [-Math.sin(a0), 0, Math.cos(a0)], trunk = G.limb([0, 0, 0], out(a0, lean * 0.6), H * split, { r0: r, r1: r * 0.6, steps: 16, wander: g.wander * 0.4, flare: g.flare, bend: [side, plan === 'arch' ? -lean * 1.2 : 0], tip: false })
    // Some fountains fork low into two or three leaders, each with its own spray of arms.
    const leaders = [trunk], e0 = trunk.nodes[trunk.nodes.length - 1]
    if (plan === 'fountain' && rng.chance(0.45)) { leaders.length = 0; for (let i = 0, k = rng.int(2, 3); i < k; i++) { const l = G.limb(e0.p, out(a0 + i / k * TAU + rng.range(-0.3, 0.3), rng.range(0.25, 0.5)), H * rng.range(0.15, 0.3), { r0: e0.r * 0.75, r1: e0.r * 0.55, steps: 8, wander: g.wander * 0.4, depth: 0, from: e0, tip: false }); l.parent = trunk; l.on = 1; leaders.push(l) } }
    for (const lead of leaders) {
      const e = lead.nodes[lead.nodes.length - 1], n = Math.max(3, Math.round(g.arms * (plan === 'arch' ? 0.7 : 1) / Math.sqrt(leaders.length)))
      for (let i = 0; i < n; i++) {
        const on = plan === 'arch' ? mix(0.45, 1, (i + rng.next()) / n) : rng.range(0.85, 1), q = on > 0.99 ? e : G.at(lead, on), az = plan === 'arch' ? a0 + rng.range(-1.1, 1.1) : a0 + i * GOLDEN + rng.range(-0.2, 0.2)
        const arm = arch(lead, q, az, rng.range(0.25, 0.8) * (0.6 + g.spread), H * mix(0.32, 0.62, g.spread) * rng.range(0.8, 1.15), (q.r ?? r) * 0.45, -(1.9 + g.droop * 0.6) * rng.range(0.85, 1.15), 1)
        arm.on = on
        for (let k = 0, m = Math.round(g.tiers) + rng.int(0, 1); k < m; k++) { const f = G.at(arm, rng.range(0.2, 0.6)); arch(arm, f, az + rng.range(-1, 1), rng.range(0.5, 1.1), H * rng.range(0.14, 0.3), f.r * 0.7, -rng.range(1.4, 2.1), 2) }
      }
    }
    if (plan === 'arch') trunk.curtain = [0.55, 1]
  } else {
    const trunk = G.limb([0, 0, 0], out(a0, g.lean * 0.25), H * (plan === 'dome' ? rng.range(0.7, 0.85) : 0.95), { r0: r, r1: r * (plan === 'dome' ? 0.7 : 0.25), steps: 16, wander: g.wander * 0.3, flare: g.flare, tip: false })
    const rows = plan === 'dome' ? 1 : Math.max(2, Math.round(g.tiers))
    for (let j = 0; j < rows; j++) {
      const on = plan === 'dome' ? 1 : mix(0.45, 0.97, j / (rows - 1)), q = on >= 1 ? trunk.nodes[trunk.nodes.length - 1] : G.at(trunk, on), n = Math.max(6, Math.round(g.arms * (plan === 'dome' ? 1.5 : 1.1))), az = rng.range(0, TAU), k = plan === 'dome' ? 1 : mix(1.15, 0.55, j / Math.max(1, rows - 1))
      for (let i = 0; i < n; i++) { const arm = arch(trunk, q, az + i / n * TAU + rng.range(-0.12, 0.12), rng.range(0.9, 1.25), H * mix(0.28, 0.5, g.spread) * k * rng.range(0.9, 1.1), (q.r ?? r) * 0.5, -(plan === 'dome' ? 1.2 : 1.5) * rng.range(0.9, 1.1) * (1 + g.droop * 0.3), 1); arm.on = on }
    }
  }
  capTips(G, rng)
  const sk = G.done(); sk.plan = plan
  // Arms that roll over on a short trunk would dig in: hold them just above the ground.
  for (const l of sk.limbs) if (l.depth) for (const n of l.nodes) n.p = [n.p[0], Math.max(n.p[1], n.r * 1.5 + g.height * 0.015), n.p[2]]
  return sk
}

/** Old sinewy limbs: three to five lobes that twist like muscle, with burls where they knot. */
STEMS.sinew = (ctx, m, sk) => {
  const rng = ctx.rng, pal = ctx.pal, k = rng.int(3, 5), tw = rng.range(2.5, 6) * rng.sign(), deep = rng.range(0.16, 0.3), seed = rng.range(0, 99), thick = sk.limbs[0].nodes[0].r
  m.skin(0.2, 0.45)
  for (const l of sk.limbs) {
    const pts = limbPoints(ctx, l, 2.5), len = rail(pts.map(q => q.p)).length, lobes = l.depth > 1 ? 2 : k, turns = tw * len / (thick * 30)
    stalkTube(m.at(), pts.map(q => q.p), {
      sides: ctx.sides(l.depth ? 10 : 22), cap: 'round', radius: t => pts[Math.round(t * (pts.length - 1))].r,
      section: (a, t) => 1 + deep * Math.cos(lobes * (a - turns * t)) + 0.12 * Math.max(0, noise(t * len / thick * 0.8 + seed, Math.cos(a) * 1.5, Math.sin(a) * 1.5)) ** 2 * 4,
      paint: (t, a, p) => { const q = pts[Math.round(t * (pts.length - 1))], groove = 0.5 + 0.5 * Math.cos(lobes * (a - turns * t)); m.bind(q.flex, q.phase).flex(0).glow(); m.ink(ctx.mark(shade(pal.stemAt(q.t), 0.6 + 0.45 * groove), p, q.t), ctx.ground(p) * (0.6 + 0.4 * groove)) },
    })
  }
}

const curtainOptions = (rng, g) => ({
  kind: rng.weighted({ beads: 4, ribbons: 3, pods: 3 }), tress: [rng.int(2, 4), rng.int(5, 9)], vee: rng.range(0, 0.6), taper: rng.range(0.1, 0.45), hem: rng.weighted({ even: 2, ragged: 3, arched: 2 }), low: rng.range(0.03, 0.2), gap: rng.range(0.012, 0.022) / (g.coverDensity ?? 1),
  bead: rng.pick(['ball', 'bead', 'drop', 'crystal']), grade: rng.range(-0.4, 0.8), every: rng.int(3, 7), twist: rng.range(1.5, 6), ruffle: rng.range(0, 0.5), width: rng.range(0.004, 0.009), pod: rng.int(4, 9), bow: rng.range(0.01, 0.06),
})

/** Strands hung from the undersides of the arching limbs almost to the ground, all on one rhythm so the curtain moves as a cloth. */
COVERS.curtain = (ctx, m, sk) => {
  const rng = ctx.rng, pal = ctx.pal, H = ctx.height, o = ctx.once('curtain', r => curtainOptions(r, ctx.g)), lit = ctx.lit, step = H * o.gap, sway = rng.next()
  const sites = []
  // A strand never hangs through wood: it stops above any limb below it, so a tier rests its curtain on the arms beneath and
  // the trunk stays clear, as a willow's does. Limbs are sampled into a grid across the ground plan.
  const cell = H * 0.05, wood = new Map(), at2 = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`
  for (const l of sk.limbs) { const ps = limbPoints(ctx, l, 2); ps.forEach((q, j) => { const k = at2(q.p[0], q.p[2]); (wood.get(k) ?? wood.set(k, []).get(k)).push({ ...q, l, s: j / (ps.length - 1) }) }) }
  const blocked = (p, site) => { const cx = Math.floor(p[0] / cell), cz = Math.floor(p[2] / cell); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const q of wood.get(`${cx + a},${cz + b}`) ?? []) { if (q.l === site.l && Math.abs(q.s - site.s) < 0.2) continue; if (Math.abs(p[1] - q.p[1]) < q.r * 1.6 + H * 0.01 && Math.hypot(q.p[0] - p[0], q.p[2] - p[2]) < q.r * 1.5 + H * 0.015) return true } return false }
  for (const l of sk.limbs) {
    const [t0, t1] = l.curtain ?? (l.depth ? [0.22, 0.98] : null) ?? [2, 2]; if (t0 > 1) continue
    const pts = limbPoints(ctx, l, 3), L = rail(pts.map(q => q.p)).length
    // Strands hang in tresses: a bunch of close strands, then a gap. Each tress shares a length and tapers to a point or a notch.
    let s = t0 * L + rng.range(0, step * 2)
    while (s < t1 * L) {
      const k = rng.int(o.tress[0], o.tress[1]), len = rng.range(0.75, 1.15), shape = rng.chance(o.vee) ? -1 : 1
      for (let j = 0; j < k && s < t1 * L; j++, s += step * 0.55 * rng.range(0.8, 1.2)) {
        const f = s / L * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), u = f - i, a = pts[i], b = pts[i + 1], p = lerp(a.p, b.p, u), r = mix(a.r, b.r, u), c = Math.abs(j - (k - 1) / 2) / Math.max(1, (k - 1) / 2)
        if (p[1] < H * (o.low + 0.12)) continue
        sites.push({ p: [p[0], p[1] - r * 0.7, p[2]], flex: mix(a.flex, b.flex, u), phase: mix(a.phase, b.phase, u), s: s / L, l, len: len * (1 - o.taper * (shape > 0 ? c : 1 - c)) })
      }
      s += step * rng.range(1.2, 2.6)
    }
  }
  const n = sites.length, keep = Math.max(1, Math.ceil(n / ctx.count((o.kind === 'beads' ? 520 : 560) * (sk.plan ? 1 : 0.6)))) // a budget of strands; far away, fewer
  const centre = [0, 0, 0]; for (const q of sites) { centre[0] += q.p[0] / n; centre[2] += q.p[2] / n }
  const reach = Math.max(...sites.map(q => Math.hypot(q.p[0] - centre[0], q.p[2] - centre[2])), 1e-3)
  // Beads by budget: space them out when the curtain is long.
  const total = sites.reduce((a, q) => a + Math.max(0, q.p[1] - H * o.low) * q.len, 0) / keep, kb0 = H * 0.0042, budget = ctx.count(sk.plan ? 2600 : 1500), spread = Math.max(1, total / (kb0 * 2.6) / budget)
  sites.forEach((q, i) => {
    if (i % keep) return
    const rad = Math.hypot(q.p[0] - centre[0], q.p[2] - centre[2]) / reach, hem = o.hem === 'even' ? 0 : o.hem === 'ragged' ? rng.range(0, 0.25) * H : (1 - rad) * 0.2 * H
    const bottom = H * o.low + hem + rng.range(0, H * 0.01), outw = norm([q.p[0] - centre[0] + 1e-4, 0, q.p[2] - centre[2]]), wq = rng.range(0, 6)
    const line = (len, N) => Array.from({ length: N + 1 }, (_, j) => { const v = j / N; return add(q.p, [outw[0] * Math.sin(Math.PI * v) * len * o.bow + ctx.drift[0] * v * v * len * 0.05 + Math.sin(wq + v * 5) * len * 0.006, -v * len, outw[2] * Math.sin(Math.PI * v) * len * o.bow + ctx.drift[2] * v * v * len * 0.05 + Math.cos(wq + v * 4) * len * 0.006]) })
    let len = (q.p[1] - bottom) * q.len; { const test = line(len, 40), hit = test.findIndex(p => blocked(p, q)); if (hit >= 0) len *= Math.max(0, hit - 1) / 40 }
    if (len < H * 0.05) return
    const N = ctx.k(Math.round(10 + len / H * 26), 6), path = line(len, N)
    // One cloth: the phase ripples across space and the swing grows with how far below the limb a point hangs, so strands
    // side by side move together whatever arm or length they have. A strand lives as a stem round its own line: it hangs
    // and sways but never stretches into the ground, and its beads and pods ride it.
    const ph = sway + (q.p[0] * 0.8 + q.p[2] * 0.6) / H * 0.3, fall = H * 0.9, amp = fall * 0.2, at = v => v * len / fall
    m.at().bind(q.flex, q.phase)
    if (o.kind === 'ribbons') {
      const w = H * o.width * rng.range(0.7, 1.2), rl = rail(path), tw = o.twist * rng.range(0.7, 1.3), sp = rng.range(0, 6)
      strap(m, rl, 2, N * 2, {
        width: v => w * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, v * 1.3 + 0.08))) * (1 - 0.6 * smooth(0.85, 1, v)),
        shape: (s, v) => [s, o.ruffle * Math.abs(s) ** 2 * Math.sin(v * 60 + sp + s * 2)], twist: v => tw * v * TAU + sp,
        paint: (s, v, p) => { const vein = Math.exp(-s * s * 30), f = rl.at(v); m.root(f.o, f.y, false).flex(amp, at(v), ph).skin(0.85, 0.45).ink(ctx.mark(mixc(pal.leafAt(0.35 + v * 0.65), pal.thread, vein * 0.4 * v), p, 0.9), 0.6 + 0.4 * v).glow(pal.glow, (vein * 0.5 * smooth(0.5, 1, v) + smooth(0.9, 1, v) * 0.5) * lit) },
      })
    } else {
      stalkTube(m, path, { sides: 3, cap: 'none', radius: () => H * 0.0011, paint: t => m.flex(amp, at(t), ph).skin(0.5, 0.5).ink(pal.threadAt(0.2 + t * 0.6), 0.75).glow() })
      if (o.kind === 'beads') {
        const kb = kb0 * rng.range(0.8, 1.2), nb = Math.max(2, Math.round(len / (kb * 2.6 * spread)))
        for (let j = 0; j < nb; j++) {
          const v = (j + 0.5) / nb, p = path[Math.min(N, Math.round(v * N))], k = kb * (1 + o.grade * (v - 0.5)) * (j % o.every === 0 ? 1.35 : 1), lam = j % o.every === 0 || j === nb - 1
          m.flex(amp, at(v), ph); turned(m, p, [0, -1, 0], k, PROFILES[o.bead], { sides: 5, paint: w => m.skin(0.6, 0.75).ink(pal.nubAt(0.25 + v * 0.65 + w * 0.1), 0.6 + 0.4 * w).glow(pal.glow2, (lam ? 0.55 : 0.05) * smooth(0.3, 1, v) * lit) })
        }
      } else {
        const np = Math.max(1, Math.round(o.pod * len / H * 1.5 / Math.sqrt(spread))), kp = H * 0.0065 * rng.range(0.8, 1.2)
        for (let j = 0; j < np; j++) {
          const v = np === 1 ? 1 : mix(0.2, 1, (j / (np - 1)) ** 0.8), p = path[Math.min(N, Math.round(v * N))], k = kp * mix(0.5, 1.15, v)
          m.flex(amp, at(v), ph); pod(ctx, m, p, k, v)
        }
      }
    }
  })
  m.at()
}
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

/** A small ribbed pod lit from inside, hanging from its thread. Flex is already set by the caller. */
function pod(ctx, m, p, k, v) {
  const pal = ctx.pal, ribs = 6
  turned(m, p, [0, -1, 0], k, [[0.12, 0], [0.55, 0.35], [0.9, 1], [0.95, 1.6], [0.7, 2.3], [0.25, 2.8], [0, 3]], { sides: 12, section: a => 0.82 + 0.18 * Math.abs(Math.cos(a * ribs / 2)), paint: w => m.skin(0.9, 0.5).ink(pal.discAt(0.35 + w * 0.5), 0.7 + 0.3 * w).glow(pal.glow, (0.25 + 0.6 * Math.sin(Math.PI * w)) * ctx.lit * (0.4 + 0.6 * v)) })
}

const lanternOptions = rng => ({ kind: rng.weighted({ husk: 3, cage: 2 }), ribs: rng.int(5, 9), long: rng.range(1.3, 2.2), waist: rng.range(0.55, 0.9), twist: rng.range(-0.4, 0.4), stalk: rng.range(0.8, 2) })

/** A lantern: a ribbed husk or an open cage round a lit berry, hanging from a curved stalk whatever way its branch points. */
ORGANS.lantern = (ctx, m, f, R) => {
  const rng = ctx.rng, pal = ctx.pal, o = ctx.once('lantern', lanternOptions), lit = ctx.lit, ph = rng.next()
  R = Math.min(R, f.o[1] * 0.85 / (o.stalk + o.long * 2 + 0.3)) // it hangs: never through the ground
  // The stalk turns from wherever the branch points until it hangs straight down.
  const sl = R * o.stalk, d0 = f.y, axr = cross(d0, [0, -1, 0]), ok = Math.hypot(...axr) > 1e-3, ax = ok ? norm(axr) : [1, 0, 0], ang = ok ? Math.acos(clamp(-d0[1], -1, 1)) : d0[1] > 0 ? Math.PI : 0, stalk = []
  { let p = f.o; for (let j = 0; j <= 8; j++) { const d = rotate(d0, ax, ang * smooth(0, 0.75, j / 8)); stalk.push(p); p = mad(p, d, sl / 8) } }
  const total = sl + R * o.long * 2
  // The stalk lives as a stem, so the lantern rides its end instead of being left behind when the stalk beats.
  stalkTube(m.at(), stalk, { sides: ctx.sides(5), cap: 'none', radius: t => R * mix(0.09, 0.06, t), paint: t => m.flex(total * 0.3, t * sl / total, ph).skin(0.4, 0.5).glow().ink(pal.stemAt(0.9 + 0.1 * t), 0.8) })
  const top = stalk[8], F = frame(top, [0, -1, 0], rng.dir()), h = o.long * 2, prof = v => Math.sin(Math.PI * v) ** o.waist * (1 + 0.25 * (v - 0.4))
  const al = v => (sl + v * h * R) / total
  m.at(F, R)
  // Inner berry: the light.
  surface(m, ctx.k(12, 6), ctx.k(8, 4), (u, v) => { const a = u * TAU, b = v * Math.PI, rr = 0.42; return [Math.cos(a) * Math.sin(b) * rr, h * 0.55 - Math.cos(b) * rr * 1.1, Math.sin(a) * Math.sin(b) * rr] }, { loop: true, paint: (u, v) => m.flex(total * 0.3, al(0.55), ph).skin(0.9, 0.8).ink(pal.tip, 0.9).glow(pal.glow2, 0.95 * lit) })
  const k = o.ribs
  if (o.kind === 'husk') { // papery panels between the ribs, puffed out, lit through
    surface(m, k * ctx.k(4, 2), ctx.k(12, 6), (u, v) => { const a = u * TAU + o.twist * v, rib = Math.abs(Math.sin(u * TAU * k / 2)), r = prof(v) * (0.85 + 0.15 * rib ** 0.5); return [Math.cos(a) * r, v * h, Math.sin(a) * r] }, { loop: true, paint: (u, v, p) => { const rib = 1 - Math.abs(Math.sin(u * TAU * k / 2)); m.flex(total * 0.3, al(v), ph).skin(0.95, 0.35).ink(mixc(mixc(pal.discAt(0.25 + v * 0.5), pal.glow, 0.25), pal.rim, rib ** 6 * 0.6), 0.75 + 0.25 * v).glow(pal.glow, (1 - rib) * Math.sin(Math.PI * v) * 0.75 * lit) } })
  }
  for (let i = 0; i < k; i++) { // ribs
    const a0 = i / k * TAU, pts = []
    for (let j = 0; j <= 10; j++) { const v = j / 10, a = a0 + o.twist * v, r = prof(v) * 1.02 + 0.02; pts.push([Math.cos(a) * r, v * h, Math.sin(a) * r]) }
    tube(m, pts, { sides: ctx.sides(4), radius: t => 0.05 * (0.6 + 0.4 * Math.sin(Math.PI * t)), cap: 'none', paint: t => m.flex(total * 0.3, al(t), ph).skin(0.4, 0.55).ink(pal.backAt(0.3 + 0.6 * t), 0.8).glow(pal.glow, o.kind === 'cage' ? 0.25 * lit : 0) })
  }
  m.flex(total * 0.3, 1, ph); turned(m, [0, h, 0], [0, 1, 0], 0.09, PROFILES.drop, { sides: 6, paint: w => m.ink(pal.tip, 0.8).glow(pal.glow2, 0.8 * lit) })
  m.at()
}
