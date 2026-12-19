// Families of team harsh: beautiful and dangerous, lit hot or cold. See docs/CONTRACTS.md.
import { defineFamily } from './registry.js'
import { add, clamp, cross, curve, dist, dot, GOLDEN, lerp, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { Grower } from '../core/skeleton.js'
import { limbTube } from '../parts/stems.js'
import { blade, blossom, boots, burr, dry, fix, glassThorn, lattice, mix3, needle, out, pin, sawBlade, shut, slab, stalk } from '../parts/harsh.js'
import { sphere } from '../parts/swell.js'
import { stock } from '../grow.js'
import { frames } from '../core/shapes.js'
import { leaf, leafShape } from '../parts/leaves.js'
import { ball, embryo } from '../parts/swell.js'
import { crown, crownOptions } from '../parts/crown.js'

const HOT = ['Sulphur vent', 'Blood moon', 'Ember reef', 'Mango shade', 'Copper dusk', 'Kelp forge', 'Cobalt fire']
const COLD = ['Glacier vein', 'Deep lagoon', 'Void bloom', 'Ultraviolet', 'Ink and milk', 'Jade smoke', 'Sea glass', 'Night orchid']

// ---------------------------------------------------------------------------------------------------------------------------
defineFamily({
  id: 'razorpalm', poster: 112, name: 'Razorpalms', habitat: 'dryland', echo: 'agaves and saw palmetto',
  about: 'Fans of stiff blade fronds, every edge a saw and every blade ending in a needle. Light runs up the teeth to the needles, and the whole fan folds shut when something comes too close.',
  height: [0.8, 6], palettes: [...COLD, 'Verdigris', 'Blood moon', 'Sulphur vent', 'Copper dusk', 'Cobalt fire'], skins: { plain: 4, mottled: 2, marbled: 1 }, nouns: ['razor', 'saw', 'fan', 'blade', 'palm'],
  genes: {
    blades: [14, 44, 26, 'Blades', 'shape'], bladeWidth: [0.08, 0.16, 0.12, 'Blade width', 'shape'], spread: [0.4, 1], droop: [0, 0.8], trunk: [0, 1, 0.4, 'Trunk', 'shape'], girth: [0.03, 0.055],
    teeth: [7, 20, 12, 'Teeth', 'cover'], toothSize: [0.28, 0.55, 0.4, 'Tooth size', 'cover'], needle: [0.06, 0.15, 0.1, 'Needle', 'tips'], stripe: [0, 1, 0.4, 'Margin band', 'cover'],
    sharpness: [0.3, 0.9], hooks: [0, 0.3], run: [0.5, 1], signal: [0.25, 0.8], train: [1.5, 3.5], sharp: [0.6, 1], spark: [0, 0.3], breath: [0, 0], beat: [0, 0], throb: [0, 0.2], restless: [0, 0], wave: [0, 0.25], shy: [0.6, 1.4],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, kind = ctx.once('kind', r => r.weighted({ rosette: 3, fan: 3, crown: 2 })), nb = Math.round(g.blades)
    // Widest a third of the way up, then a long taper into the needle.
    const sword = (L, W, q, ph, thick = 0.34) => ({ width: v => W * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, v * 1.5 + 0.12))) * (1 - v) ** 0.85 + W * 0.05, thick: v => W * (thick * (1 - v) + 0.05), fold: 0.24, teeth: g.teeth * mix(0.7, 1.1, q), tooth: g.toothSize, hook: 0.7, needle: L * g.needle, sway: L * 0.035, phase: ph, stripe: g.stripe, glow: 0.7, tone: rng.range(-0.05, 0.05) })
    // Nothing but roots goes under the ground: a blade that droops that far lies along it, floor above it, so its flesh stays out too.
    const path = (p, d, L, N, sag, floor = 0) => { const pts = []; p = [p[0], Math.max(p[1], floor), p[2]]; for (let j = 0; j <= N; j++) { pts.push(p); p = mad(p, d, L / N); d = steer(d, [0, -1, 0], sag / N * (j / N) * 2.2); if (p[1] < floor) { p = [p[0], floor, p[2]]; d = norm(Math.hypot(d[0], d[2]) > 1e-3 ? [d[0], 0, d[2]] : [1, 0, 0]) } } return pts }
    const BUD = [[0, -0.6], [1, 0], [1.05, 1.2], [0.75, 3], [0.32, 5], [0, 6.6]], bud = (p, d, s, ph) => { pin(m, p, d).bind(0.1, ph).flex(0); turned(m, p, d, s, BUD, { sides: ctx.sides(12), section: (a, v) => 1 + 0.1 * Math.cos(a * 3 + v * 7), paint: v => m.root(mad(p, d, s * BUD[Math.round(v * 5)][1]), d, false).flex(s * 0.4, v, ph).skin(0.3, 0.7).ink(pal.leafAt(0.2 + v * 0.6), 0.5 + 0.5 * v).glow(pal.glow2, smooth(0.8, 1, v) * 0.8 * ctx.lit) }) }

    if (kind === 'rosette') { // an agave: blades from the ground in a spiral, a furled bud at the heart, sometimes a lit mast
      const mast = ctx.once('mast', r => r.chance(0.4)), Lmax = (mast ? H * 0.42 : H) * 0.95, W = Lmax * g.bladeWidth
      m.at(); stalk(ctx, m, [[0, 0, 0], [0, H * 0.03, 0], [0, H * 0.06, 0]], { r0: t => W * (1.5 - t * 0.9), f0: 0, f1: 0.05, cap: 'round' })
      for (let i = 0; i < nb; i++) {
        const q = (i + 0.5) / nb, a = i * GOLDEN + rng.range(-0.1, 0.1), tilt = mix(0.12, 1.45, q ** 0.85) * mix(0.6, 1, g.spread), L = Lmax * mix(0.5, 1, smooth(0, 0.55, q)) * rng.range(0.85, 1.08), o = [Math.cos(a), 0, Math.sin(a)]
        const pts = path([o[0] * W * q * 0.8, H * 0.05 * (1 - q) + W * 0.15, o[2] * W * q * 0.8], out(a, tilt), L, ctx.k(30, 10), g.droop * q, W * 0.45)
        m.bind(0.06, a / TAU); blade(ctx, m, pts, [-o[2], 0, o[0]], sword(L, W * rng.range(0.85, 1.15), q, a / TAU))
      }
      bud([0, Math.max(H * 0.04, W * 0.32), 0], [0, 1, 0], W * 0.5, 0.3) // its sunk foot stays above the ground
      if (mast) { // the flowering spear: lit umbels on short arms, the way an agave spends itself
        const top = H * rng.range(0.92, 1), lean = rng.range(-0.08, 0.08), sp = curve([[0, H * 0.06, 0], [lean * H * 0.3, top * 0.5, 0], [lean * H, top * 0.97, lean * H * 0.3]], 14)
        const spine = stalk(ctx, m, sp, { r0: W * 0.32, r1: W * 0.1, f0: 0.05, f1: 1, phase: 0.2, t0: 0.3, t1: 1, sides: 9 }), arms = rng.int(6, 12)
        for (let i = 0; i < arms; i++) {
          const t = mix(0.52, 0.96, i / (arms - 1 || 1)), k = Math.round(t * (sp.length - 1)), p = sp[k], a = i * GOLDEN, l = H * mix(0.12, 0.05, t) * rng.range(0.8, 1.2), d = norm([Math.cos(a), 0.45, Math.sin(a)])
          const arm = curve([p, mad(p, d, l * 0.6), add(mad(p, d, l), [0, l * 0.35, 0])], 6), e = arm[arm.length - 1], fl = spine.nodes[Math.round(t * (spine.nodes.length - 1))].flex
          stalk(ctx, m, arm, { r0: W * 0.12, r1: W * 0.06, f0: fl, f1: Math.min(1, fl + 0.15), phase: 0.2 + i * 0.05, t0: 0.6, t1: 0.9, sides: 6 })
          const n = ctx.count(16) + 4; m.at().bind(Math.min(1, fl + 0.15), 0.2 + i * 0.05)
          for (let j = 0; j < n; j++) { const b = j * GOLDEN, s = Math.sqrt((j + 0.5) / n), f = norm([Math.cos(b) * s, 1.1 - s * 0.5, Math.sin(b) * s]); turned(m, mad(e, f, W * 0.02), f, W * 0.035, [[0, -0.5], [0.6, 0], [0.4, 3], [0.9, 4.2], [0.8, 5.2], [0, 6]], { sides: ctx.sides(5), paint: v => m.flex(W * 0.1, v, i * 0.05 + j * 0.01).skin(0.6, 0.6).ink(mix3(pal.disc, pal.tip, v)).glow(v > 0.6 ? pal.glow2 : pal.glow, v * 0.9 * ctx.lit) }) }
        }
      }
    } else if (kind === 'fan') { // a palmetto: a booted trunk (or none), petioles with saw edges, pleated fans, a skirt of dead fans
      // The trunk leaves the ground upright, so its foot sits flat on the ground however it leans above.
      const Ht = H * mix(0.04, 0.5, g.trunk), Rt = H * g.girth, fans = ctx.once('fans', r => r.int(1, 4)), lean = rng.range(-0.25, 0.25), la = rng.range(0, TAU)
      const tp = curve([[0, 0, 0], [Math.cos(la) * lean * Ht * 0.25, Ht * 0.5, Math.sin(la) * lean * Ht * 0.25], [Math.cos(la) * lean * Ht, Math.max(Ht, H * 0.05), Math.sin(la) * lean * Ht]], 12).map(p => { const k = smooth(0, Rt * 4, p[1]); return [p[0] * k, p[1], p[2] * k] }), top = tp[tp.length - 1], b = boots(ctx, Ht, Rt)
      stalk(ctx, m, tp, { r0: t => Rt * (1.25 - t * 0.35) * (1 + 0.6 * Math.exp(-t * 9)), f0: 0, f1: 0.15, t0: 0, t1: 0.45, sides: 16, ...b })
      const fan = (a, tilt, Lp, dead, ph) => {
        const d0 = out(a, tilt), pp = path(top, d0, Lp, 8, dead ? 1.4 : 0.25, Rt * 0.35), e = pp[pp.length - 1], dp = norm(sub(e, pp[pp.length - 2]))
        const pet = stalk(ctx, m, pp, { r0: Rt * 0.32, r1: Rt * 0.18, f0: 0.15, f1: dead ? 0.2 : 0.55, phase: ph, t0: 0.45, t1: 0.75, sides: 8, color: (t, T) => dead ? dry(pal.stemAt(T)) : pal.stemAt(T) })
        // a saw down both sides of the petiole
        if (!dead) for (const s of [-1, 1]) for (let i = 1, n = ctx.count(14) + 3; i < n; i++) { const t = i / n, k = Math.round(t * (pp.length - 1)), f = pet.nodes[k], dd = norm(sub(pp[Math.min(pp.length - 1, k + 1)], pp[Math.max(0, k - 1)])), side = norm(cross(dd, [0, 1, 0])), r = mix(Rt * 0.32, Rt * 0.18, t); pin(m, f.p, dd).bind(f.flex, ph).flex(0); turned(m, mad(f.p, side, s * r * 0.85), norm(add(mul(side, s), mul(dd, 0.5))), r * 0.22, [[0, -0.5], [0.55, 0], [0.4, 1], [0.18, 2.4], [0, 3.8]], { sides: ctx.sides(4), paint: v => m.skin(0.2, 0.8).ink(mix3(pal.base, pal.tip, v * v)).glow(pal.glow2, smooth(0.6, 1, v) * 0.8 * ctx.lit) }) }
        const X = norm(cross(dp, [0, 1, 0])), up = norm(add(dp, [0, dead ? -0.2 : 0.7, 0])), N = norm(cross(X, up)), nf = Math.max(7, Math.round(nb * 0.55)), span = dead ? 0.7 : mix(1.8, 4.2, g.spread), L = H * mix(0.28, 0.42, g.spread) * (Ht < H * 0.2 ? 1.25 : 1), W = L * g.bladeWidth * 0.5
        pin(m, e, up).bind(dead ? 0.2 : 0.55, ph).flex(0); turned(m, mad(e, dp, -Rt * 0.1), up, Rt * 0.32, [[0, -0.3], [1, 0], [1.3, 0.6], [0.8, 1.2], [0, 1.4]], { sides: ctx.sides(8), paint: v => m.skin(0.3, 0.5).glow().ink(dead ? dry(pal.stemAt(0.8)) : pal.stemAt(0.8 + v * 0.2)) })
        for (let j = 0; j < nf; j++) {
          // A dead fan hangs down the trunk and ends clear of the ground, as a palm's skirt does. Teeth may stand out of a blade by most of its width.
          const ang = (j / (nf - 1) - 0.5) * span, bd = norm(add(mul(up, Math.cos(ang)), mul(X, Math.sin(ang)))), l0 = L * (1 - 0.25 * Math.abs(ang) / span) * rng.range(0.85, 1.05), l = dead ? Math.min(l0, Math.max(l0 * 0.3, e[1] - W * 2.5)) : l0
          const pts = path(mad(e, bd, Rt * 0.2), bd, l, ctx.k(22, 8), dead ? 2.5 : 0.5 + g.droop * 0.8, W * 1.8), Xb = norm(cross(N, bd))
          m.bind(dead ? 0.2 : 0.55, ph); blade(ctx, m, pts, Xb, { width: v => W * Math.sin(Math.PI * Math.min(1, 0.18 + v * 0.95)) ** 0.5 * (1 - v * 0.6) + W * 0.06, thick: v => W * 0.1, fold: (j % 2 ? 0.45 : -0.45), teeth: g.teeth * 0.7, tooth: g.toothSize * 1.3, hook: 0.5, turn: 0, needle: l * g.needle * 0.7, sway: l * 0.07, phase: ph + j * 0.012, stripe: g.stripe * 0.5, glow: 0.65, dead: dead ? 0.85 : 0, sides: 8 })
        }
      }
      for (let k = 0; k < fans; k++) fan(la + k / fans * TAU + rng.range(-0.4, 0.4), fans === 1 ? rng.range(0.05, 0.4) : rng.range(0.45, 0.95), H * rng.range(0.16, 0.28), false, k / fans)
      if (Ht > H * 0.3) for (let k = 0, n = rng.int(2, 4); k < n; k++) fan(k / n * TAU + rng.next(), rng.range(2.5, 2.8), H * rng.range(0.05, 0.08), true, 0.5 + k * 0.1)
      bud(top, [0, 1, 0], Rt * 0.3, 0.7)
    } else { // a dragon tree: a booted trunk that forks, a ball of blades on every branch end, a skirt of dead ones under it
      const G = new Grower(rng), Rt = H * g.girth * 0.55, a0 = rng.range(0, TAU), tiers = rng.int(1, 2)
      const trunk = G.limb([0, 0, 0], out(rng.range(0, TAU), rng.range(0, 0.15)), H * rng.range(0.28, 0.45), { r0: Rt * 1.1, r1: Rt * 0.8, steps: 8, wander: 0.2, flare: 0.8, tip: false })
      const fork = (from, dir, L, r, level) => { const n = rng.int(2, 3); for (let i = 0; i < n; i++) { const d = norm(add(dir, mul(out(a0 + i / n * TAU + level, Math.PI / 2), rng.range(0.7, 1.3)))), last = level >= tiers - 1, l = G.limb(from.p, d, L * rng.range(0.8, 1.15), { r0: r, r1: r * 0.7, steps: 6, wander: 0.25, rise: 0.4, depth: level + 1, from, tip: last }); if (!last) fork(l.nodes[l.nodes.length - 1], l.dir, L * 0.75, r * 0.72, level + 1) } }
      fork(trunk.nodes[trunk.nodes.length - 1], trunk.dir, H * 0.26, Rt * 0.8, 0)
      // The trunk leaves the ground upright, so its foot sits flat on the ground however it leans above.
      const sk = G.done(), s1 = trunk.nodes[1].p[1]; for (const q of trunk.nodes) { const k = smooth(s1 * 1.5, s1 * 4, q.p[1]); q.p = [q.p[0] * k, q.p[1], q.p[2] * k] }
      for (const l of sk.limbs) { const L = l.nodes[l.nodes.length - 1].len - l.nodes[0].len; limbTube(ctx, m, shut(ctx, l), { sides: l.depth ? 10 : 14, ...boots(ctx, L, l.nodes[0].r) }) }
      for (const [k, t] of sk.tips.entries()) {
        const n = Math.max(14, Math.round(nb * 1.1)), L = H * rng.range(0.17, 0.25), W = L * g.bladeWidth * 0.65
        for (let j = 0; j < n; j++) { const y = 1 - (j + 0.5) / n * 1.45, s = Math.sqrt(Math.max(0, 1 - y * y)), a = j * GOLDEN, d = norm(add([Math.cos(a) * s, y, Math.sin(a) * s], mul(t.dir, 0.4))), pts = path(mad(t.p, d, t.r * 0.3), d, L * rng.range(0.85, 1.1), ctx.k(16, 7), 0.25 * (1 - y), W * 1.6); m.bind(t.flex, t.phase); blade(ctx, m, pts, perp(d), { ...sword(L, W, 0.7, t.phase + j * 0.01, 0.2), teeth: g.teeth * 0.55, sides: 8 }) }
        for (let j = 0, nd = ctx.count(14) + 4; j < nd; j++) { const a = j * GOLDEN + k, d = norm([Math.cos(a) * 0.35, -1, Math.sin(a) * 0.35]), l = Math.min(L * rng.range(0.7, 1), Math.max(L * 0.2, t.p[1] - W * 2)), pts = path(mad(t.p, d, t.r * 0.2), d, l, ctx.k(10, 5), 0, W); m.bind(t.flex, t.phase); blade(ctx, m, pts, perp(d), { ...sword(l, W * 0.8, 0.5, t.phase, 0.1), teeth: 0, needle: 0, dead: 0.9, sides: 6 }) }
        bud(t.p, t.dir, t.r * 0.8, t.phase)
      }
    }
  },
})

// ---------------------------------------------------------------------------------------------------------------------------
/** A pair of swollen horns at a node, the way an ant acacia arms itself. */
function horns(ctx, m, p, d, side, L, w, fl, ph) {
  const { pal } = ctx
  for (const s of [-1, 1]) {
    const e = norm(add(mul(side, s), mul(d, 0.55))), up = norm(sub(d, mul(e, dot(d, e)))), pts = curve([mad(p, e, -w * 0.8), mad(p, e, L * 0.45), add(mad(p, e, L * 0.85), mul(up, L * 0.3)), add(mad(p, e, L), mul(up, L * 0.55))], ctx.k(9, 5))
    pin(m, p, d).bind(fl, ph).flex(0); tube(m, pts, { sides: ctx.sides(7), cap: 'point', radius: t => w * Math.min(1, t * 12) ** 0.5 * (1.25 - t) * (1 + 0.55 * Math.sin(Math.PI * Math.min(1, t * 1.4))), paint: t => m.skin(0.2, 0.8).ink(mix3(mix3(pal.disc, pal.tip, 0.5), pal.base, smooth(0.6, 1, t)), 0.6 + 0.4 * t).glow(pal.glow2, smooth(0.85, 1, t) * 0.7 * ctx.lit) })
  }
}

defineFamily({
  id: 'hookthorn', poster: 124, name: 'Hookcages', habitat: 'thicket', echo: 'acacia thorns and devil’s claw',
  about: 'Curved claws that grow out, turn back and fuse wherever they cross, until they have built a cage. Something lit is always caught inside, and it beats.',
  height: [0.6, 4.5], palettes: [...HOT, 'Dust lily', 'Salt rose', 'Bruised plum', 'Ink and milk', 'Void bloom'], skins: { plain: 3, mottled: 2, marbled: 1 }, nouns: ['cage', 'claw', 'snare', 'hook', 'gaol'],
  genes: {
    claws: [7, 15, 10, 'Claws', 'shape'], twist: [0.25, 1.1, 0.6, 'Twist', 'shape'], cage: [0.24, 0.36, 0.3, 'Cage size', 'shape'], girth: [0.035, 0.065, 0.05, 'Claw width', 'shape'], prickles: [0, 1, 0.5, 'Prickles', 'cover'], horns: [0.2, 1, 0.6, 'Bullhorns', 'cover'],
    hooks: [0.4, 1], sharpness: [0.3, 0.8], throb: [0.4, 0.9], tempo: [0.25, 0.6], beat: [0, 0.25], breath: [0, 0], spark: [0, 0.4], run: [0, 0.4], ring: [0, 0], restless: [0, 0], wave: [0, 0], shy: [-0.5, 0.5], veins: [0.3, 0.8],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, kind = ctx.once('kind', r => r.weighted({ globe: 2, lantern: 2, claw: 2, thicket: 2, hanging: 2 })), what = ctx.once('catch', r => r.weighted({ orb: 3, coal: 2, bloom: 2 }))
    const sway = p => [clamp(0.12 + 0.55 * p[1] / H), 0.15]
    /** One cage round centre C: claws rise from a collar under it, twist alternately left and right so neighbours cross, and turn in over the top. */
    const cage = (C, Rc, sy, n, twist, reach, cell, hang = false, small = false) => {
      const list = [], tips = [], rw = Rc * g.girth * 1.45, N = ctx.k(22, 10), o = rng.range(0, TAU)
      for (let i = 0; i < n; i++) {
        const sg = i % 2 ? 1 : -1, a0 = o + i / n * TAU, w = rng.range(0.92, 1.08), pts = []
        for (let j = 0; j <= N; j++) { const s = mix(0.06, reach * w, j / N), th = Math.PI * (1 - s), az = a0 + sg * twist * Math.PI * s * 0.5, k = Rc * (1 + 0.05 * Math.sin(s * 9 + i)); pts.push(add(C, [Math.sin(th) * Math.cos(az) * k, -Math.cos(th) * k * sy * (hang ? -1 : 1), Math.sin(th) * Math.sin(az) * k])) }
        list.push({ pts, r: t => rw * (1.3 - 0.8 * t) * (1 + 0.12 * Math.sin(t * 40) ** 16) })
        tips.push({ p: pts[N], d: norm(sub(pts[N], pts[N - 1])), w: rw * 0.52, i })
      }
      // The collar the claws grow from, as one more fat claw.
      list.push({ pts: [add(C, [0, -Rc * sy * 1.12 * (hang ? -1 : 1), 0]), add(C, [0, -Rc * sy * 0.9 * (hang ? -1 : 1), 0])], r: () => rw * 1.7 })
      lattice(ctx, m, list, { cell, sway, ink: (p, t, nn) => { const toC = norm(sub(C, p)), ring = smooth(0.6, 1, Math.sin(t * 46 + p[1] * 3) ** 2) * 0.25, c = mix3(pal.stemAt(0.15 + t * 0.45), mix3(pal.disc, pal.tip, 0.6), smooth(0.4, 1, t) * 0.85); return [c.map(x => x * (1 - ring)), smooth(0.3, 0.95, dot(nn, toC)) * 0.28 * ctx.lit] } })
      // Free ends: hooks that curl in towards whatever is inside.
      for (const tp of tips) { const toC = norm(sub(C, tp.p)), turn = norm(cross(tp.d, toC)), pts = []; let p = mad(tp.p, tp.d, -tp.w * 2), d = tp.d; for (let j = 0; j <= 6; j++) { pts.push(p); p = mad(p, d, Rc * 0.055); d = rotate(d, turn, 0.36) } const [fl, ph] = sway(tp.p); stalk(ctx, m, pts, { r0: t => tp.w * (1.1 - t), f0: fl, f1: fl, phase: ph, sides: 7, cap: 'point', color: t => mix3(pal.tip, pal.base, smooth(0.5, 1, t)), glow: t => [pal.glow2, smooth(0.8, 1, t) * 0.8 * ctx.lit] }) }
      // Prickles on the outside of each claw, raked back.
      for (const c of list.slice(0, n)) for (let j = 0, k = Math.round(1 + g.prickles * ctx.count(9)); j < k; j++) { const t = mix(0.15, 0.75, (j + rng.next()) / k), q = Math.round(t * N), p = c.pts[q], d = norm(sub(c.pts[Math.min(N, q + 1)], c.pts[Math.max(0, q - 1)])), o2 = norm(sub(p, C)), r = c.r(t), dir = norm(add(o2, mul(d, -0.6))), [fl, ph] = sway(p); m.at().bind(fl, ph).flex(0); turned(m, mad(p, o2, r * 0.6), dir, r * (j % 3 ? 0.45 : 0.9), [[0, -0.5], [0.6, 0], [0.4, 1.2], [0.15, 2.8], [0, 4]], { sides: ctx.sides(5), bend: v => mul(d, -r * (j % 3 ? 0.9 : 2.2) * v * v), paint: v => m.skin(0.2, 0.8).ink(mix3(pal.tip, pal.base, v)).glow(pal.glow2, smooth(0.7, 1, v) * 0.6 * ctx.lit) }) }
      // What it caught.
      const Rk = Rc * 0.46, top = add(C, [0, Rc * sy * (hang ? 0.95 : 0.86), 0]), at = add(C, [0, -Rc * sy * (hang ? 0.05 : 0.12), 0]), [fl, ph] = sway(C)
      if (what !== 'bloom') for (let k = 0, n2 = Math.min(n, rng.int(3, 5)); k < n2; k++) { const a = k / n2 * TAU, s = tips[Math.floor(k * n / n2)].p, e = add(at, [Math.cos(a) * Rk * 0.3, Rk * 0.95, Math.sin(a) * Rk * 0.3]); stalk(ctx, m, curve([s, lerp(s, e, 0.5), e], 6), { r0: t => rw * 0.14 * (1 + 0.6 * Math.sin(t * 19) ** 8), f0: fl, f1: fl, phase: ph, sides: 4, color: t => pal.threadAt(t), glow: () => [pal.glow, 0.35 * ctx.lit] }) }
      m.at().bind(fl, ph)
      if (what === 'bloom') { const b0 = add(C, [0, -Rc * sy * 0.92 * (hang ? -1 : 1), 0]), b1 = add(at, [0, -Rk * 0.55, 0]); if (hang) stalk(ctx, m, curve([b0, lerp(b0, b1, 0.5), add(b1, [0, Rk * 1.6, 0])], 6), { r0: rw * 0.12, f0: fl, f1: fl, phase: ph, sides: 4, color: t => pal.threadAt(t) }); else stalk(ctx, m, curve([b0, add(lerp(b0, b1, 0.5), [Rc * 0.05, 0, 0]), b1], 6), { r0: t => rw * (0.7 - t * 0.35), f0: fl, f1: fl, phase: ph, sides: 7 }) } m.at().bind(fl, ph)
      if (what === 'bloom') crown({ ...ctx, rng }, m, { o: add(at, [0, -Rk * 0.6, 0]), x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, Rk * 1.1, ctx.once('crown', r => crownOptions(r, g, { tendrils: 5, tendrilLength: 0.4, curl: 1.2, glowAt: 'throat', clear: false, rim: 'bare', inner: 0, depth: 0.8, stalk: 0.06, centre: r.pick(['pearl', 'well', 'pearl']) })))
      else { if (what === 'orb' && !small) embryo(ctx, m, at, Rk * 0.7, rng.next(), 0.4); else if (what === 'orb') turned(m, add(at, [0, -Rk * 0.3, 0]), [0, 1, 0], Rk * 0.3, PROFILES.ball, { sides: ctx.sides(8), paint: () => m.skin(0.7, 0.8).flex(0).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) }); ball(ctx, m, at, Rk, [0, 1, 0], { clear: what === 'orb', glow: what === 'coal' ? 1 : 0.85, tone: what === 'coal' ? 0.8 : 0.6, dent: 0.05, from: add(at, [0, Rk, 0]), rim: 0.5 }) }
    }
    const R = H * g.cage, cell = R * g.girth * 1.45 / (ctx.detail > 0.75 ? 2.2 : ctx.detail > 0.4 ? 1.4 : 0.95)
    const trunk = (p0, p1, r0, r1) => { const pts = curve([p0, add(lerp(p0, p1, 0.5), [rng.range(-1, 1) * H * 0.03, 0, rng.range(-1, 1) * H * 0.03]), p1], 12); stalk(ctx, m, pts, { r0, r1, f0: sway(p0)[0], f1: sway(p1)[0], phase: 0.15, t0: 0.05, t1: 0.5, sides: 10 }); return pts }
    const armed = (pts, r) => { const n = Math.round(1 + g.horns * 4); for (let i = 0; i < n; i++) { const t = mix(0.08, 0.92, (i + 0.5) / n), k = Math.round(t * (pts.length - 1)), p = pts[k], d = norm(sub(pts[Math.min(pts.length - 1, k + 1)], pts[Math.max(0, k - 1)])), side = rotate(perp(d), d, i * Math.PI / 2 + 0.3); horns(ctx, m, p, d, side, r * rng.range(4, 6.5) * (1.2 - t * 0.5), r * 0.42, sway(p)[0], 0.15) } }
    if (kind === 'thicket') { // an acacia: forked, armed at every node, small cages hung along it like galls
      const G = new Grower(rng), r0 = H * 0.026, roots = rng.int(1, 3)
      const grow = (p, d, L, r, level, from) => { const last = level >= 2, b = G.limb(p, d, L * rng.range(0.8, 1.15), { r0: r, r1: r * 0.6, steps: 6, wander: 0.9, rise: 0.15, depth: level, from, tip: last }); if (!last) for (let i = 0, n = rng.int(2, 3); i < n; i++) grow(b.nodes[b.nodes.length - 1].p, norm(add(b.dir, mul(out(rng.range(0, TAU), Math.PI / 2), rng.range(0.6, 1.1)))), L * 0.72, r * 0.68, level + 1, b.nodes[b.nodes.length - 1]) }
      for (let i = 0; i < roots; i++) grow([0, 0, 0], out(i / roots * TAU + rng.next(), roots > 1 ? rng.range(0.2, 0.5) : 0.1), H * 0.36, r0, 0)
      const sk = G.done(); for (const l of sk.limbs) { limbTube(ctx, m, shut(ctx, l), { sides: l.depth ? 8 : 11 }); const pts = l.nodes.map(q => q.p); armed(pts, l.nodes[0].r * 0.9) }
      const galls = [...sk.tips].sort((a, b) => b.p[1] - a.p[1]).slice(0, rng.int(4, 7))
      for (const t of galls) { const r = H * rng.range(0.075, 0.11); cage(add(t.p, [0, r, 0]), r, 1, rng.int(6, 9), g.twist, 0.95, r * g.girth * 1.6 / (ctx.detail > 0.75 ? 2 : ctx.detail > 0.4 ? 1.3 : 0.9), false, true) }
    } else if (kind === 'claw') { // a devil's claw: a split pod on a stalk, horns that arc up and cross over what it holds
      const Rc = R * 1.15, C = [0, H - Rc * 1.1, 0], base = add(C, [0, -Rc * 0.95, 0]), pts = trunk([0, 0, 0], base, R * 0.13, R * 0.1); armed(pts, R * 0.08)
      cage(C, Rc, 1.05, rng.int(4, 6), g.twist * 0.7, 0.86, cell)
    } else if (kind === 'hanging') { // the stalk arches over like a crook and the cage hangs from it, turning slowly
      const Rc = R * 0.8, a = rng.range(0, TAU), o = [Math.cos(a), 0, Math.sin(a)], reach = H * rng.range(0.22, 0.32), top = H * 0.97, C = add(mul(o, reach), [0, top - Rc * 0.25 - Rc * 1.15 - H * 0.08, 0])
      const pts = curve([[0, 0, 0], add(mul(o, -reach * 0.12), [0, top * 0.55, 0]), add(mul(o, reach * 0.25), [0, top, 0]), add(mul(o, reach * 0.8), [0, top - H * 0.02, 0]), add(C, [0, Rc * 1.15 + H * 0.05, 0])], 18)
      stalk(ctx, m, pts, { r0: t => Rc * 0.15 * (1 - t * 0.45), f0: 0, f1: 0.75, phase: 0.15, t0: 0.05, t1: 0.6, sides: 10 }); armed(pts.slice(0, 12), Rc * 0.09)
      cage(C, Rc, 1.15, Math.round(g.claws), g.twist, rng.range(0.9, 1), cell, true)
    } else {
      const sy = kind === 'lantern' ? rng.range(1.4, 1.8) : 1, Rc = kind === 'lantern' ? R * 0.72 : R, C = [0, H - Rc * sy * 1.05, 0], base = add(C, [0, -Rc * sy * 1.05, 0]), pts = trunk([0, 0, 0], base, Rc * 0.15, Rc * 0.1); armed(pts, Rc * 0.09)
      cage(C, Rc, sy, Math.round(g.claws), g.twist * (kind === 'lantern' ? 1.6 : 1), rng.range(0.92, 1.02), cell)
    }
  },
})

// ---------------------------------------------------------------------------------------------------------------------------
defineFamily({
  id: 'glassbriar', poster: 131, name: 'Glassbriars', habitat: 'thicket', echo: 'bramble and blackthorn',
  about: 'Dark canes that arch over and root where they land, so the thicket walks. Every thorn is clear as glass with a lit thread inside, and they wink to each other.',
  height: [0.6, 3.6], palettes: ['Ink and milk', 'Void bloom', 'Blood moon', 'Night orchid', 'Bruised plum', 'Glacier vein', 'Deep lagoon', 'Ultraviolet', 'Royal rot', 'Cobalt fire'], skins: { plain: 4, mottled: 1 }, nouns: ['briar', 'thorn', 'bramble', 'glass', 'snag'],
  genes: {
    canes: [5, 11, 8, 'Canes', 'shape'], spread: [0.5, 1], girth: [0.012, 0.02, 0.016, 'Cane width', 'shape'], density: [0.6, 1.6, 1, 'Thorns', 'cover'], thornSize: [0.7, 1.5, 1, 'Thorn size', 'cover'], rooting: [0, 1, 0.5, 'Tips that root', 'shape'], leafy: [0, 1, 0.5, 'Leaves', 'cover'],
    barbs: [0.4, 0.9], sharpness: [0.4, 1], hooks: [0, 0.35], spark: [0.5, 1], signal: [0.6, 1.4], run: [0, 0.3], dots: [0, 0.5], ring: [0, 0], breath: [0, 0], beat: [0, 0], throb: [0, 0], restless: [0, 0.2], wave: [0, 0], shy: [0, 0.8],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, kind = ctx.once('kind', r => r.weighted({ fountain: 3, tangle: 2, blackthorn: 2, whip: 1 })), fruit = ctx.once('fruit', r => r.weighted({ berry: 3, sloe: 2, blossom: 2 })), shape = ctx.once('leaf', leafShape), r0 = H * g.girth
    const tint = t => { const c = pal.stemAt(0.08 + t * 0.4); return kind === 'blackthorn' ? c.map(x => x * 0.55) : c }
    /** Thorns down a cane, on alternate sides by the golden angle. */
    const arm = (pts, rad, fl, ph, from = 0.04) => {
      const n = pts.length - 1, L = pts.reduce((s, p, i) => i ? s + dist(p, pts[i - 1]) : 0, 0), k = Math.round(ctx.count(L / (H * 0.055) * g.density))
      for (let i = 0; i < k; i++) {
        const t = mix(from, 0.96, (i + rng.next()) / k), j = Math.min(n - 1, Math.floor(t * n)), q = pts[j], tan = norm(sub(pts[j + 1], q)), x = perp(tan), a = i * GOLDEN * 2 + rng.range(-0.3, 0.3), nn = norm(add(mul(x, Math.cos(a)), mul(cross(tan, x), Math.sin(a)))), r = rad(t)
        glassThorn(ctx, m, mad(q, nn, r * 0.9), nn, tan, Math.max(r * 1.05, H * 0.01) * g.thornSize * rng.range(0.7, 1.25), q, { hook: rng.range(0.3, 0.9), fl: fl(t), ph, tone: rng.range(0.3, 0.8) })
      }
    }
    const fruitAt = (p, d, s, fl, ph) => {
      m.at().bind(fl, ph)
      if (fruit === 'blossom') return blossom(ctx, m, p, d, s * 1.6, ph)
      if (fruit === 'sloe') { stalk(ctx, m, [p, mad(p, d, s * 0.6), add(mad(p, d, s * 1.0), [0, -s * 0.5, 0])], { r0: s * 0.08, f0: fl, f1: fl, phase: ph, sides: 4 }); return ball(ctx, m, add(mad(p, d, s * 1.0), [0, -s * 1.3, 0]), s * 0.8, [0, -1, 0], { tone: 0.15, glow: 0.35, dent: 0.15, rim: 0.2, from: add(mad(p, d, s * 1.0), [0, -s * 0.5, 0]) }) }
      const c = mad(p, d, s * 0.75), n = ctx.count(16) + 6; pin(m, p, d).bind(fl, ph).flex(0); turned(m, mad(p, d, -s * 0.05), d, s * 0.3, [[0, 0], [0.6, 0.3], [0.7, 1.5], [1.15, 2.4], [1, 3.6], [0, 4.2]], { sides: ctx.sides(7), paint: () => m.skin(0.4, 0.8).ink(pal.discAt(0.08)).glow(pal.glow2, 0.3 * ctx.lit) })
      for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 1.7, w = Math.sqrt(Math.max(0, 1 - y * y)), a = i * GOLDEN, e = [Math.cos(a) * w, y, Math.sin(a) * w], f = { o: c, ...frameOf(d) }, q = add(c, add(add(mul(f.x, e[0] * s * 0.34), mul(f.y, e[1] * s * 0.46)), mul(f.z, e[2] * s * 0.34))); turned(m, mad(q, norm(sub(q, c)), -s * 0.16), norm(sub(q, c)), s * 0.15, PROFILES.ball, { sides: ctx.sides(5), paint: v => m.flex(0).skin(0.5, 1, 0.2).ink(pal.discAt(0.05 + v * 0.25 + (i % 5) * 0.03)).glow(pal.glow2, (0.25 + 0.4 * v) * ctx.lit) }) }
    }
    const lowLeaf = { ...ctx, k: (n, min) => ctx.k(n * 0.55, min), lit: ctx.lit * 0.25 }, leaves = (pts, fl, ph, every) => { const n = pts.length - 1; for (let j = 3; j < n - 1; j += every) { if (!rng.chance(mix(0.25, 0.85, g.leafy))) continue; const q = pts[j], tan = norm(sub(pts[j + 1], q)), side = norm(cross(tan, [0, 1, 0])), s0 = (j % 2 ? 1 : -1), up = norm(add(add(mul(side, s0), [0, 0.6, 0]), mul(tan, 0.3))), z = norm(cross(up, side)), size = H * rng.range(0.035, 0.06); m.at().bind(fl(j / n), ph); const from = m.n; for (const k of [-1, 0, 1]) { const yy = norm(add(up, mul(side, k * 0.6 * s0))); leaf(lowLeaf, m, { o: mad(q, up, r0 * 0.2), y: yy, z, x: cross(yy, z) }, size * (k ? 0.75 : 1), shape, { phase: ph + j * 0.02, tone: -0.3, stalk: 0.01 }) } fix(m, from, q, tan) } }
    const cane = (pts, rad, fl, ph, rooted, depth = 0) => {
      stalk(ctx, m, pts, { r0: rad, f0: fl, phase: ph, t0: 0.05, t1: 0.7, sides: 9, color: (t, T) => tint(T) }); arm(pts, rad, fl, ph); leaves(pts, fl, ph, 4)
      const e = pts[pts.length - 1], d = norm(sub(e, pts[pts.length - 2]))
      if (rooted) { // where the tip lands it roots and sends up a new shoot
        for (let i = 0; i < 4; i++) { const a = i * 1.7 + ph * 9, o = [Math.cos(a), -0.15, Math.sin(a)]; m.at().bind(0, ph); tube(m, curve([e, add(e, mul(o, H * 0.025)), add(e, [o[0] * H * 0.05, -H * 0.004, o[2] * H * 0.05])], 6), { sides: ctx.sides(5), cap: 'point', radius: t => r0 * 0.35 * Math.min(1, t * 8) ** 0.5 * (1 - t * 0.7), paint: t => m.flex(0).skin(0.2, 0.4).ink(tint(0.1)) }) }
        const sp = curve([e, add(e, [d[0] * H * 0.03, H * 0.06, d[2] * H * 0.03]), add(e, [d[0] * H * 0.06, H * 0.13, d[2] * H * 0.06])], 8); stalk(ctx, m, sp, { r0: t => r0 * 0.5 * (1 - t * 0.6), f0: 0, f1: 0.3, phase: ph + 0.3, sides: 6, color: () => tint(0.3) }); arm(sp, t => r0 * 0.5 * (1 - t * 0.6), t => t * 0.3, ph + 0.3, 0.2)
      } else fruitAt(e, d, H * 0.03 * rng.range(0.8, 1.3), fl(1), ph)
      // a lesser arch or two thrown from the middle of a cane: this is what makes the tangle
      if (depth === 0 && kind !== 'whip') for (let i = 0, n = rng.int(1, 2); i < n; i++) { const t = rng.range(0.25, 0.5), j = Math.round(t * (pts.length - 1)), q = pts[j], f0 = fl(t), o2 = norm([rng.range(-1, 1), 0, rng.range(-1, 1)]), W2 = H * rng.range(0.3, 0.6), up = H * rng.range(0.1, 0.3), root2 = rng.chance(g.rooting * 0.6), end = [q[0] + o2[0] * W2, root2 ? r0 * 0.3 : Math.max(H * 0.15, q[1] * 0.6), q[2] + o2[2] * W2], sp = curve([q, add(mad(q, o2, W2 * 0.3), [0, up, 0]), add(lerp(q, end, 0.7), [0, up * 0.6, 0]), end], ctx.k(20, 9)), rad2 = u => rad(t) * 0.7 * (1 - u * 0.55); cane(sp, rad2, root2 ? u => f0 * (1 - u) + Math.sin(Math.PI * u) * 0.4 : u => Math.min(1, f0 + u * (1 - f0)), ph + 0.2 + i * 0.1, root2, 1) }
      // a side shoot or two, bearing fruit
      for (let i = 0, n = depth ? 0 : rng.int(1, 2); i < n; i++) { const t = rng.range(0.35, 0.75), j = Math.round(t * (pts.length - 1)), q = pts[j], tan = norm(sub(pts[j + 1], q)), side = norm(add(cross(tan, [0, 1, 0]), [0, 0.5, 0])), l = H * rng.range(0.08, 0.16), sp = curve([q, mad(mad(q, side, l * 0.5), tan, l * 0.2), add(mad(q, side, l), [0, -l * 0.15, 0])], 7), f0 = fl(t), rad2 = u => rad(t) * 0.45 * (1 - u * 0.5); stalk(ctx, m, sp, { r0: rad2, f0, f1: Math.min(1, f0 + 0.2), phase: ph + 0.1 * i, sides: 6, color: () => tint(0.5) }); arm(sp, rad2, u => f0 + u * 0.2, ph + 0.1 * i, 0.15); fruitAt(sp[sp.length - 1], norm(sub(sp[sp.length - 1], sp[sp.length - 2])), H * 0.025 * rng.range(0.8, 1.2), Math.min(1, f0 + 0.2), ph + 0.1 * i) }
    }
    const nc = Math.round(g.canes)
    if (kind === 'blackthorn') { // a small dark tree: stiff zigzag limbs, spur shoots that end in thorns, flowers or sloes on bare wood
      const G = new Grower(rng)
      const grow = (p, d, L, r, level, from) => { const last = level >= 3, b = G.limb(p, d, L * rng.range(0.8, 1.15), { r0: r, r1: r * 0.62, steps: 5, wander: 0.55, rise: 0.25, depth: level, from, tip: last }); if (!last) for (let i = 0, n = rng.int(2, 3); i < n; i++) grow(b.nodes[b.nodes.length - 1].p, norm(add(b.dir, mul(out(rng.range(0, TAU), Math.PI / 2), rng.range(0.6, 1.2) * g.spread))), L * 0.7, r * 0.66, level + 1, b.nodes[b.nodes.length - 1]) }
      grow([0, 0, 0], out(rng.range(0, TAU), 0.1), H * 0.36, r0 * 1.5, 0)
      const sk = G.done()
      for (const l of sk.limbs) {
        limbTube(ctx, m, shut(ctx, l), { sides: l.depth > 1 ? 7 : 10, color: (t, T) => tint(T) }); const pts = l.nodes.map(q => q.p), rad = t => l.nodes[Math.round(t * (l.nodes.length - 1))].r, fl = t => l.nodes[Math.round(t * (l.nodes.length - 1))].flex, ph = l.nodes[0].phase
        arm(pts, t => rad(t) * 0.7, fl, ph, 0.1)
        for (let i = 0, n = l.depth ? rng.int(1, 4) : 0; i < n; i++) { const t = rng.range(0.2, 0.9), j = Math.round(t * (pts.length - 1)), q = pts[Math.min(pts.length - 2, j)], tan = norm(sub(pts[Math.min(pts.length - 1, j + 1)], q)), d = norm(add(mul(out(rng.range(0, TAU), Math.PI / 2), 1), mul(tan, 0.4))), len = H * rng.range(0.03, 0.07), sp = [q, mad(q, d, len * 0.5), mad(q, d, len)]; stalk(ctx, m, sp, { r0: u => rad(t) * 0.5 * (1 - u * 0.97), f0: fl(t), f1: fl(t), phase: ph, sides: 5, cap: 'point', color: () => tint(0.6) }); if (rng.chance(0.5)) fruitAt(mad(q, d, len * 0.4), norm(add(d, [0, 0.6, 0])), H * 0.022, fl(t), ph) }
      }
      for (const t of sk.tips) if (rng.chance(0.6)) fruitAt(t.p, t.dir, H * 0.026, t.flex, t.phase)
    } else for (let i = 0; i < nc; i++) { // arching canes from one crown
      const a = i / nc * TAU + rng.range(-0.3, 0.3), o = [Math.cos(a), 0, Math.sin(a)], side = [-o[2], 0, o[0]], hk = H * (kind === 'whip' ? rng.range(0.75, 1) : rng.range(0.5, 1)), W = H * mix(0.5, 1.3, g.spread) * rng.range(0.7, 1.1) * (kind === 'whip' ? 0.7 : 1), rooted = kind !== 'whip' && rng.chance(g.rooting), wob = kind === 'tangle' ? 0.45 : 0.12, ph = i / nc
      const tw = t => mul(side, W * wob * Math.sin(t * 5 + i) * t)
      const ap = rng.range(0.22, 0.42), ctrl = rooted ? [[0, 0, 0], [0.04, 0.55], [ap, 1], [0.72, 0.72], [0.95, 0.2], [1.02, 0]] : [[0, 0, 0], [0.05, 0.6], [ap, 1], [0.62, 0.82], [0.82, 0.5]]
      const pts = curve(ctrl.map(([u, v], k) => k === 0 ? [o[0] * r0 * 3, 0, o[2] * r0 * 3] : add(add(mul(o, W * u), [0, hk * v + (k === ctrl.length - 1 && rooted ? r0 * 0.3 : 0), 0]), tw(u))), ctx.k(36, 14))
      if (kind === 'whip') for (let j = 0; j < pts.length; j++) { const t = j / (pts.length - 1), sp = H * 0.08 * t; pts[j] = add(pts[j], [Math.cos(t * 9 + i) * sp, 0, Math.sin(t * 9 + i) * sp]) }
      const rad = t => r0 * (1.25 - t * 0.75), fl = rooted ? t => Math.sin(Math.PI * Math.min(1, t)) * 0.75 : t => t
      cane(pts, rad, fl, ph, rooted)
    }
  },
})
const frameOf = d => { const x = perp(d); return { x, y: d, z: cross(x, d) } }

// ---------------------------------------------------------------------------------------------------------------------------
defineFamily({
  id: 'ironbark', poster: 126, name: 'Ironbarks', habitat: 'canopy', echo: 'cork oak and ironwood',
  about: 'A trunk clad in riveted plates that overlap like roof tiles, with molten light running up the seams between them. The twigs end in bursts of hot needles that throw sparks.',
  height: [2.5, 11], form: { vase: 3, thicket: 2, tiers: 1, spire: 1, umbrella: 1 }, palettes: [...HOT, 'Glacier vein', 'Void bloom'], skins: { plain: 3, mottled: 3 }, nouns: ['iron', 'oak', 'forge', 'rivet', 'bark'],
  genes: {
    girth: [0.045, 0.085], arms: [3, 6], tiers: [2, 3], spread: [0.45, 0.95], droop: [-0.2, 0.3], wander: [0.3, 0.7], flare: [0.6, 1], lean: [0, 0.4], rootCount: [5, 9], rootReach: [0.6, 1.3],
    plateSize: [1, 1.8, 1.3, 'Plate size', 'cover'], seams: [0.04, 0.16, 0.09, 'Seam width', 'cover'], rivets: [0, 1, 0.6, 'Rivets', 'cover'], sparks: [6, 16, 10, 'Sparks per tip', 'tips'], leafy: [0, 1, 0.4, 'Leaves', 'cover'],
    barbs: [0.2, 0.7], sharpness: [0.2, 0.6], hooks: [0, 0.2], run: [0.5, 1], signal: [0.1, 0.35], train: [1, 2.5], sharp: [0.2, 0.6], spark: [0.5, 1], throb: [0, 0.35], breath: [0, 0.3], beat: [0, 0], restless: [0, 0], wave: [0, 0], ring: [0, 0], veins: [0.6, 1],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, sk = stock.skeleton(ctx), shape = ctx.once('leaf', leafShape), lowLeaf = { ...ctx, k: (n, min) => ctx.k(n * 0.5, min), lit: ctx.lit * 0.2 }, trunk = sk.limbs[0], rt = Math.max(H * 0.0075, trunk.nodes[trunk.nodes.length >> 1].r * 0.2)
    const rAt = (l, t) => { const f = clamp(t) * (l.nodes.length - 1), i = Math.min(l.nodes.length - 2, Math.floor(f)); return mix(l.nodes[i].r, l.nodes[i + 1].r, f - i) }, armoured = l => l.depth <= 2 && rAt(l, 0.3) > rt
    for (const l of sk.limbs) { l.tEnd = 0; shut(ctx, l) }
    for (const l of sk.limbs) { const q = l.nodes[0]; if (q.p[1] < H * 0.01) l.nodes.unshift({ ...q, p: [q.p[0], -q.r * 0.5, q.p[2]] }) } // sink every foot so a tilted rim stays underground
    // Plates: rows round every thick limb, each row half a plate round from the last, every plate riveted at its upper corners.
    for (const l of sk.limbs) {
      if (!armoured(l)) continue
      const fs = frames(l.nodes.map(q => q.p)), L = fs.length_, nodeAt = s => { const f = s / L * (fs.length - 1), i = Math.min(fs.length - 2, Math.floor(f)), u = f - i, a = l.nodes[i], b = l.nodes[i + 1]; return { i, u, r: mix(a.r, b.r, u), flex: mix(a.flex, b.flex, u), phase: a.phase, o: lerp(fs[i].o, fs[i + 1].o, u), f: fs[i] } }
      let s = l.depth ? L * 0.04 : L * 0.005, row = 0
      while (s < L * 0.93) {
        const q = nodeAt(s), r = q.r * 0.92; if (q.r <= rt) break; const k = Math.max(4, Math.round(TAU * r / (H * 0.055 * g.plateSize))), w = TAU * r / k * (1 - g.seams), pl = Math.min(w * rng.range(1.15, 1.45), H * 0.09), th = Math.max(r * 0.12, H * 0.0035)
        for (let j = 0; j < k; j++) {
          const a = (j + (row % 2) * 0.5 + rng.range(-0.08, 0.08)) / k * TAU, N = norm(add(mul(q.f.x, Math.cos(a)), mul(q.f.z, Math.sin(a)))), Y = mul(q.f.y, -1), X = cross(Y, N), o = mad(q.o, N, r * 1.02), rust = rng.next()
          pin(m, q.o, q.f.y).bind(q.flex, q.phase).flex(0).skin(0.12, 0.55)
          slab(ctx, m, o, X, Y, N, w, pl, th, r, (top, rim, y) => { const c = top > 0.5 ? mix3(pal.stemAt(0.3 + rust * 0.35), pal.rim, smooth(0.85, 1, rim) * 0.25) : pal.base; m.ink(ctx.mark(c, o, q.flex), top > 0.5 ? 0.55 + 0.45 * smooth(-1, 0.6, y) : 0.4).glow(pal.glow, top < 0.5 ? smooth(0.2, 1, y) * 0.5 * ctx.lit : 0) }, { lift: 1 + rng.range(0, 0.6) })
          if (rng.chance(g.rivets)) for (const sx of [-1, 1]) { const rp = add(o, add(mul(X, sx * w * 0.3), add(mul(Y, -pl * 0.3), mul(N, th * 0.45)))); turned(m, mad(rp, N, -th * 0.2), N, th * 0.55, [[0, -0.4], [1, 0], [0.92, 0.35], [0.6, 0.7], [0, 0.85]], { sides: ctx.sides(6), paint: v => m.skin(0.05, 0.9).glow().ink(mix3(pal.stemAt(0.6), pal.tip, v * 0.5)) }) }
          m.held = false
        }
        s += pl * 0.6; row++; l.tEnd = Math.min(1, s / L)
      }
    }
    // The core: dark iron, molten where it shows between the plates.
    m.skin(0.3, 0.6)
    for (const l of sk.limbs) { const a = t => t < l.tEnd; limbTube(ctx, m, l, { sides: l.depth ? 9 : 16, swell: t => a(t) ? 0.9 : 1, color: (t, T) => a(t) ? mix3(pal.base, pal.throat, 0.3) : pal.stemAt(T * 0.7).map(x => x * 0.6), glow: t => a(t) ? [pal.glow, 0.75 * ctx.lit] : null }) }
    // Root arms that leave the foot and run off over the ground, iron like the trunk, a seam of light along the top.
    const r0 = trunk.nodes[Math.min(3, trunk.nodes.length - 1)].r, nr = Math.round(g.rootCount)
    for (let i = 0; i < nr; i++) { const a = i / nr * TAU + rng.range(-0.3, 0.3), o = [Math.cos(a), 0, Math.sin(a)], L = H * 0.22 * g.rootReach * rng.range(0.7, 1.2), side = [-o[2], 0, o[0]], bend = rng.range(-0.25, 0.25), pts = curve([add(mul(o, r0 * 0.3), [0, r0 * 1.2, 0]), add(mul(o, r0 * 0.9), [0, r0 * 0.5, 0]), add(add(mul(o, L * 0.5), mul(side, L * bend * 0.5)), [0, r0 * 0.25, 0]), add(add(mul(o, L), mul(side, L * bend)), [0, r0 * 0.05, 0])], ctx.k(14, 7))
      stalk(ctx, m, pts, { r0: t => r0 * (0.55 * (1 - t) ** 1.3 + 0.03), f0: 0, f1: 0, phase: 0, t0: 0, t1: 0.15, sides: 9, cap: 'point', color: () => pal.stemAt(0.1).map(x => x * 0.7), glow: (t, T, b) => [pal.glow, smooth(0.85, 1, Math.sin(b)) * (1 - t) * 0.6 * ctx.lit] }) }
    // Twigs end in bursts of hot needles; small hard leaves cluster at the nodes.
    for (const t of sk.tips) {
      const n = ctx.count(Math.round(g.sparks)) + 3, f = { o: t.p, y: t.dir, x: perp(t.dir), z: cross(perp(t.dir), t.dir) }, len = H * rng.range(0.025, 0.045)
      pin(m, t.p, t.dir).bind(t.flex, t.phase).flex(0)
      for (let i = 0; i < n; i++) { const b = i * GOLDEN * 2, c = Math.sqrt((i + 0.5) / n) * 1.25, d = norm(add(mul(f.y, Math.cos(c)), add(mul(f.x, Math.sin(c) * Math.cos(b)), mul(f.z, Math.sin(c) * Math.sin(b))))); turned(m, t.p, d, len / 14, [[0, 0], [1, 0.4], [0.6, 7], [0, 14]], { sides: 3, paint: v => m.flex(len * 0.25, v, t.phase + i * 0.03).skin(0.3, 0.7).ink(mix3(pal.base, pal.tip, v * v)).glow(pal.glow2, smooth(0.55, 1, v) * ctx.lit) }) }
      turned(m, t.p, t.dir, len * 0.09, PROFILES.ball, { sides: ctx.sides(7), paint: () => m.flex(0).skin(0.5, 0.9).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) })
      m.held = false
      if (rng.chance(mix(0.15, 0.85, g.leafy))) { const from = m.n, l = t.limb, q = l.nodes[Math.max(0, l.nodes.length - 3)]; m.at().bind(q.flex, q.phase); for (let i = 0; i < 4; i++) { const a = i * 1.9 + t.phase * 7, y = norm([Math.cos(a), 0.55, Math.sin(a)]), z = norm(cross(y, perp(y))); leaf(lowLeaf, m, { o: q.p, y, z, x: cross(y, z) }, H * rng.range(0.022, 0.035), shape, { phase: t.phase + i * 0.05, tone: -0.35, stalk: 0.02 }) } fix(m, from, q.p, l.dir) }
    }
  },
})

// ---------------------------------------------------------------------------------------------------------------------------
defineFamily({
  id: 'sawgrass', poster: 115, name: 'Sawgrass', habitat: 'meadow', echo: 'sawgrass and pampas',
  about: 'Stiff blades in sheaves, both edges a fine saw with a spark on every tooth. Over them stand plumes of clear glass seed that chime and glitter in the wind.',
  height: [0.5, 3.2], palettes: ['Sulphur vent', 'Kelp forge', 'Verdigris', 'Jade smoke', 'Copper dusk', 'Mango shade', 'Glacier vein', 'Dust lily', 'Toxic lime', 'Sea glass', 'Blood moon'], skins: { plain: 4, mottled: 1 }, nouns: ['saw', 'sedge', 'plume', 'blade', 'sheaf'],
  genes: {
    sheaves: [3, 9, 5, 'Sheaves', 'shape'], blades: [5, 12, 8, 'Blades per sheaf', 'shape'], spread: [0.3, 1], droop: [0, 0.7], bladeWidth: [0.016, 0.034, 0.024, 'Blade width', 'shape'], teeth: [14, 40, 24, 'Teeth', 'cover'], toothSize: [0.25, 0.7, 0.45, 'Tooth size', 'cover'], plumes: [1, 7, 3, 'Plumes', 'tips'], plumeSize: [0.9, 1.6, 1.2, 'Plume size', 'tips'],
    sharpness: [0.5, 1], hooks: [0, 0.25], wave: [0.3, 0.8], restless: [0, 0.3], run: [0.4, 1], spark: [0.3, 0.8], signal: [0.3, 0.9], train: [2, 5], sharp: [0.5, 1], breath: [0, 0], beat: [0, 0], throb: [0, 0], shy: [0, 1],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, kind = ctx.once('kind', r => r.weighted({ tussock: 3, sheaves: 2, ring: 1, tall: 2 })), ns = Math.round(g.sheaves), nb = Math.round(g.blades), low = kind === 'tall' ? 0.45 : 1
    /** A fan of blades from one sheath, opening in a plane. */
    const sheaf = (p, a, tilt, size, ph) => {
      const o = [Math.cos(a), 0, Math.sin(a)], side = [-o[2], 0, o[0]], fan = mix(0.5, 1.4, g.spread), up = norm(add([0, 1, 0], mul(o, Math.sin(tilt))))
      stalk(ctx, m, [p, add(p, mul(up, H * 0.035 * size)), add(p, mul(up, H * 0.07 * size))], { r0: t => H * g.bladeWidth * 1.3 * (1 - t * 0.3) * size, f0: 0, f1: 0.05, phase: ph, sides: 8, color: t => pal.stemAt(0.1 + t * 0.3) })
      for (let i = 0; i < nb; i++) {
        const k = nb > 1 ? i / (nb - 1) - 0.5 : 0, d = norm(add(up, add(mul(side, k * fan), mul(o, rng.range(-0.15, 0.25))))), L = H * low * size * (1 - Math.abs(k) * 0.45) * rng.range(0.8, 1.05), N = ctx.k(Math.round(g.teeth * 2.6), 14), pts = []
        let q = add(p, mul(up, H * 0.02 * size)), e = d; for (let j = 0; j <= N; j++) { const t = j / N; pts.push(q); q = mad(q, e, L / N); e = steer(e, norm(add([0, -1, 0], mul(d, 0.4))), g.droop * (0.3 + Math.abs(k)) * 1.6 / N * t * 2) }
        m.bind(0.05, ph); sawBlade(ctx, m, pts, norm(cross(d, o)), { width: v => H * g.bladeWidth * size * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, v * 1.3 + 0.08))) * (1 - v ** 1.6) + H * 0.0008, teeth: g.teeth, tooth: g.toothSize, fold: 0.4, sway: L * 0.08, phase: ph + k * 0.1, tone: rng.range(-0.06, 0.06) })
      }
    }
    /** A culm with a plume of glass seed: fine branchlets off a nodding rachis, a clear seed with a lit core at every end. */
    const plume = (p, a, ph) => {
      const top = H * rng.range(0.85, 1), lean = rng.range(0.05, 0.25), o = [Math.cos(a), 0, Math.sin(a)], nod = rng.range(0.1, 0.5), pts = curve([p, add(p, add(mul(o, top * lean * 0.3), [0, top * 0.5, 0])), add(p, add(mul(o, top * lean), [0, top * 0.9, 0])), add(p, add(mul(o, top * (lean + nod * 0.35)), [0, top * (1 - nod * 0.12), 0]))], ctx.k(26, 12))
      stalk(ctx, m, pts, { r0: t => H * 0.006 * (1.2 - t * 0.7), f0: 0.05, f1: 1, phase: ph, t0: 0.2, t1: 0.9, sides: 6, color: (t, T) => pal.stemAt(T) })
      const N = pts.length - 1, n = ctx.count(Math.round(80 * g.plumeSize)) + 8, from = 0.55, size = H * 0.05 * g.plumeSize
      for (let i = 0; i < n; i++) {
        const t = mix(from, 0.99, i / n), j = Math.min(N - 1, Math.round(t * N)), q = pts[j], tan = norm(sub(pts[j + 1], q)), x = perp(tan), b = i * GOLDEN * 2, out2 = norm(add(add(mul(x, Math.cos(b)), mul(cross(tan, x), Math.sin(b))), mul(tan, 1.4))), l = size * (1.3 - (t - from) / (1 - from) * 0.8) * rng.range(0.7, 1.1), e = mad(q, out2, l), fl = mix(0.05, 1, t)
        pin(m, q, tan).bind(fl, ph).flex(l * 0.6, 0, ph + i * 0.02); turned(m, q, out2, l / 40, [[0, 0], [1, 1], [0.6, 40], [0, 41]], { sides: 3, paint: v => m.flex(l * 0.6, v * 0.8, ph + i * 0.02).skin(0.6, 0.5).ink(pal.threadAt(0.2 + v * 0.6)).glow() })
        m.flex(l * 0.6, 1, ph + i * 0.02).glass(); turned(m, mad(e, out2, -l * 0.05), out2, l * 0.11, [[0, -0.05], ...PROFILES.drop], { sides: ctx.sides(6), paint: v => m.skin(0.9, 1, 0.4).ink(mix3(pal.disc, pal.rim, v)).glow(pal.glow, 0.15 * ctx.lit) })
        m.glass(false); turned(m, e, out2, l * 0.028, PROFILES.ball, { sides: 3, paint: () => m.skin(0.6, 0.9).ink(pal.tip).glow(pal.glow2, 0.6 * ctx.lit) }); m.held = false
      }
    }
    const spots = []
    if (kind === 'ring') { const R = H * rng.range(0.25, 0.45); for (let i = 0; i < ns + 2; i++) { const a = i / (ns + 2) * TAU + rng.range(-0.15, 0.15); spots.push({ p: [Math.cos(a) * R, 0, Math.sin(a) * R], a: a + rng.range(-0.6, 0.6), tilt: rng.range(0.1, 0.4), size: rng.range(0.6, 0.9) }) } }
    else if (kind === 'sheaves') { const a0 = rng.range(0, TAU), L = H * rng.range(0.5, 0.9), bow = rng.range(-0.4, 0.4); for (let i = 0; i < ns; i++) { const t = ns > 1 ? i / (ns - 1) - 0.5 : 0, d = [Math.cos(a0), 0, Math.sin(a0)], s2 = [-d[2], 0, d[0]]; spots.push({ p: add(mul(d, t * L), mul(s2, bow * L * (0.25 - t * t))), a: a0 + Math.PI / 2 + rng.range(-0.4, 0.4), tilt: rng.range(0, 0.3), size: rng.range(0.7, 1) * (1 - Math.abs(t) * 0.4) }) } }
    else for (let i = 0; i < ns; i++) { const a = i / ns * TAU + rng.range(-0.3, 0.3), q = H * 0.03 * Math.sqrt(i / ns); spots.push({ p: [Math.cos(a) * q, 0, Math.sin(a) * q], a, tilt: mix(0.2, 0.7, g.spread) * rng.range(0.7, 1.2), size: rng.range(0.8, 1) }) }
    spots.forEach((s, i) => sheaf(s.p, s.a, s.tilt, s.size, i / spots.length))
    const np = Math.round(g.plumes * (kind === 'tall' ? 1.5 : 1)); for (let i = 0; i < np; i++) { const s = spots[i % spots.length]; plume(add(s.p, [rng.range(-1, 1) * H * 0.01, 0, rng.range(-1, 1) * H * 0.01]), i * GOLDEN + rng.range(-0.4, 0.4), 0.3 + i * 0.13) }
  },
})

// ---------------------------------------------------------------------------------------------------------------------------
defineFamily({
  id: 'spinegourd', poster: 117, name: 'Spinegourds', habitat: 'dryland', echo: 'barrel cactus and puffer fish',
  about: 'A swollen, ribbed body that keeps its water and its temper. Every few seconds it throbs, and with each beat its spines rise and their lit points flare.',
  height: [0.3, 2.4], palettes: [...HOT, 'Verdigris', 'Jade smoke', 'Glacier vein', 'Toxic lime', 'Night orchid'], skins: { plain: 4, mottled: 2 }, nouns: ['gourd', 'barrel', 'puffer', 'urchin', 'bristle'],
  genes: {
    ribs: [8, 26, 15, 'Ribs', 'shape'], ribDepth: [0.05, 0.2, 0.12, 'Rib depth', 'shape'], twist: [0, 0.6, 0.15, 'Spiral', 'shape'], spines: [4, 9, 6, 'Spines per cluster', 'cover'], spineLength: [0.6, 1.8, 1, 'Spine length', 'cover'], wool: [0, 1, 0.5, 'Wool', 'cover'], crowned: [0, 1, 0.6, 'Flowers', 'tips'],
    hooks: [0, 0.35], sharpness: [0.4, 1], throb: [0.5, 1], beat: [0.6, 1], tempo: [0.25, 0.6], breath: [0, 0.2], run: [0, 0.4], spark: [0, 0.4], signal: [0.3, 0.8], restless: [0, 0], wave: [0, 0], ring: [0, 0.3], shy: [0.8, 1.6], veins: [0.4, 1],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, kind = ctx.once('kind', r => r.weighted({ barrel: 3, puffer: 2, gourd: 2, cluster: 2, column: 2 })), nr = Math.round(g.ribs), sp = Math.round(g.spines)
    const SHAPES = { barrel: v => Math.sin(Math.PI * Math.min(1, v * 0.97 + 0.03)) ** 0.32 * (1 - 0.12 * v), puffer: v => Math.sin(Math.PI * v) ** 0.85, gourd: v => Math.sin(Math.PI * v) ** 0.65 * (1 - 0.42 * smooth(0.4, 0.85, v)) }
    /** One body: base at b, radius R, height h. Ribs spiral; areoles sit on the crests, each a woolly pad with a star of spines. */
    const body = (b, R, h, shape, fl, ph, long = 1, share = 1) => {
      const f = SHAPES[shape], tw = g.twist * rng.sign(), dep = g.ribDepth, o = rng.range(0, 9)
      const pos = (u, v) => { const a = u * TAU + tw * v * TAU * 0.5, rib = Math.abs(Math.cos(a * nr / 2)) ** 0.7, r = R * f(v) * (1 + dep * (rib - 0.6)) * (1 + 0.03 * Math.sin(v * 17 + o)); return [b[0] + Math.cos(a) * r, b[1] + v * h - R * 0.04, b[2] + Math.sin(a) * r] }
      m.at()
      surface(m, ctx.k(nr * 6, 30), ctx.k(30, 12), pos, { loop: true, paint: (u, v, p) => { const a = u * TAU + tw * v * TAU * 0.5, rib = Math.abs(Math.cos(a * nr / 2)), groove = 1 - smooth(0, 0.35, rib); m.root([b[0], b[1] + v * h, b[2]], [0, 1, 0], false).bind(fl * v, ph).flex(0).skin(0.35, 0.55).ink(ctx.mark(mix3(pal.stemAt(0.2 + v * 0.6), pal.backAt(0.3 + v * 0.4), rib * 0.5).map(x => x * (0.65 + 0.35 * rib)), p, v), ctx.ground(p) * (0.6 + 0.4 * rib)).glow(pal.glow, groove * smooth(0.1, 0.5, v) * 0.45 * ctx.lit) } })
      // areoles
      const want = ctx.count(Math.round(560 * share)), rows = Math.max(3, Math.min(Math.round(h / Math.max(R * 0.18, H * 0.018)), Math.round(want / nr))), step = h / rows * 0.9, eps = 1e-3, spN = Math.max(2, Math.round(sp * Math.min(1, ctx.detail * 1.6)))
      for (let k = 0; k < nr; k++) for (let j = 1; j < rows; j++) {
        const v = j / rows + (k % 2) * 0.5 / rows; if (v < 0.08 || v > 0.84) continue
        const u = (k / nr) - tw * v * 0.5, p = pos(u, v), du = sub(pos(u + eps, v), pos(u - eps, v)), dv = sub(pos(u, v + eps), pos(u, v - eps)), N = norm(cross(dv, du)), T1 = norm(dv), T2 = cross(N, T1), wl = step * 0.13
        m.at().bind(fl * v, ph).flex(0)
        if (g.wool > 0.1) turned(m, mad(p, N, -wl * 0.4), N, wl * mix(0.6, 1.2, g.wool), [[0, -0.2], [0.35, 0], [0.86, 0.35], [1, 0.95], [0.72, 1.55], [0, 1.85]], { sides: ctx.sides(6), paint: q => m.skin(0.7, 0.2).glow().ink(mix3(pal.rim, pal.tip, q)) })
        // Radials: a short flat star fixed to the body, never reaching the next cluster. Central: one long spine lying down the body,
        // pivoting on the skin about its normal, so each beat draws it upright. All centrals lie the same way, so they never cross.
        const w = step * 0.05, Lr = step * 0.4 * Math.min(1.1, g.spineLength), Lc = step * 1.5 * g.spineLength * long, down = norm(sub(mul(T1, -1), mul(N, 0))), axisP = [b[0], b[1] + v * h, b[2]]
        for (let i = 0; i < spN; i++) { const a = i / spN * TAU + k, d = norm(add(mul(N, 0.3), add(mul(T1, Math.cos(a)), mul(T2, Math.sin(a))))), l = Lr * rng.range(0.75, 1.05), q = l / w; pin(m, axisP, [0, 1, 0]).bind(fl * v, ph).flex(0); turned(m, mad(p, N, -w), d, w, [[0, -0.5], [1, 0], [0.62, q * 0.3], [0.28, q * 0.7], [0, q]], { sides: 3, paint: z => m.skin(0.2, 0.75).ink(mix3(pal.base, pal.rim, z ** 0.7)).glow(pal.glow2, smooth(0.75, 1, z) * 0.5 * ctx.lit) }); m.held = false }
        { const d = norm(add(mul(N, 0.62), mul(down, 0.78))), q = Lc / (w * 1.3); m.at().bind(fl * v, ph); m.root(p, N, true); m.held = true; turned(m, mad(p, N, -w), d, w * 1.3, [[0, -0.5], [1, 0], [0.62, q * 0.3], [0.28, q * 0.7], [0, q]], { sides: ctx.sides(5), paint: z => m.flex(0).skin(0.2, 0.75).ink(mix3(pal.base, pal.tip, z ** 0.7)).glow(pal.glow2, smooth(0.7, 1, z) * 0.95 * ctx.lit) }); m.held = false }
      }
      // the crown: a woolly cap, and a ring of flowers or lit fruit round it
      const top = pos(0, 0.985), cap = R * 0.22
      const crownP = [b[0], top[1] - cap * 0.5, b[2]]; pin(m, crownP).bind(fl, ph).flex(0); turned(m, crownP, [0, 1, 0], cap, [[0, -0.2], [1, 0], [1.05, 0.35], [0.7, 0.75], [0, 0.95]], { sides: ctx.sides(12), section: (a, q) => 1 + 0.08 * Math.sin(a * 13), paint: q => m.skin(0.8, 0.15).ink(mix3(pal.rim, pal.tip, q)).glow(pal.glow, q * 0.25 * ctx.lit) })
      if (rng.chance(g.crowned)) { const n = rng.int(5, 11), fruit = ctx.once('fruit', r => r.chance(0.45)); for (let i = 0; i < n; i++) { const a = i / n * TAU, q = add([b[0], 0, b[2]], [Math.cos(a) * cap * 1.1, top[1] - cap * 0.1, Math.sin(a) * cap * 1.1]), d = norm([Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6]); pin(m, crownP).bind(fl, ph); if (fruit) turned(m, q, d, cap * 0.32, [[0, 0], [0.6, 0.15], [0.95, 0.6], [1, 1.1], [0.7, 1.6], [0, 1.8]], { sides: ctx.sides(9), paint: z => m.flex(0).skin(0.6, 0.9).ink(pal.discAt(0.4 + z * 0.5)).glow(pal.glow2, (0.3 + 0.5 * z) * ctx.lit) }); else { m.held = false; blossom(ctx, m, q, d, cap * 0.75, ph + i * 0.05) } m.held = false } }
      m.held = false
    }
    const R0 = H * 0.32
    if (kind === 'cluster') { // a mound of heads of every size, the big one in the middle
      const n = rng.int(4, 8), heads = [{ p: [0, 0, 0], r: R0 * 0.85, h: H * 0.95 }]
      for (let i = 1; i < n; i++) { const a = i * GOLDEN + rng.next(), r = R0 * rng.range(0.3, 0.6), d = R0 * 0.85 + r * rng.range(0.55, 0.95); heads.push({ p: [Math.cos(a) * d, 0, Math.sin(a) * d], r, h: r * rng.range(1.4, 2.4) }) }
      const tot = heads.reduce((a, q) => a + q.r * q.h, 0); heads.forEach((q, i) => body(q.p, q.r, q.h, i ? rng.pick(['barrel', 'puffer']) : 'barrel', 0.08, i * 0.13, 1, q.r * q.h / tot))
    } else if (kind === 'column') { // swollen segments stacked like beads, each narrower than the last
      const n = rng.int(2, 4); let y = 0, r = R0 * 0.8; const segs = []; for (let i = 0; i < n; i++) segs.push(r *= i ? rng.range(0.7, 0.88) : 1); const tot = segs.reduce((s, x) => s + x * 2.1, 0), k = H / tot
      const s2 = segs.reduce((a, r2) => a + r2 * r2, 0); segs.forEach((r2, i) => { const h = r2 * 2.1 * k; body([0, y, 0], r2 * k, h * 1.04, 'puffer', 0.1 + i * 0.15, i * 0.1, 1.3, r2 * r2 / s2); y += h * 0.92 })
    } else if (kind === 'puffer') { // a ball lifted off the ground on a short twisted neck
      const R = H * 0.42, neck = H * 0.14
      stalk(ctx, m, curve([[0, 0, 0], [R * 0.05, neck * 0.5, 0], [0, neck * 1.4, 0]], 6), { r0: t => R * (0.35 - t * 0.12), f0: 0, f1: 0.05, sides: 12, color: t => pal.stemAt(0.1 + t * 0.2) })
      body([0, neck, 0], R, H - neck, 'puffer', 0.1, 0.2, 1.7)
    } else body([0, 0, 0], kind === 'gourd' ? R0 * 1.1 : R0 * rng.range(0.75, 1), H, kind, 0.08, 0.2)
  },
})

// ---------------------------------------------------------------------------------------------------------------------------
defineFamily({
  id: 'caltrop', poster: 117, name: 'Caltrops', habitat: 'dryland', echo: 'puncture vine',
  about: 'A flat star of runners pressed to the ground, fine paired leaves, small flowers, and burrs with four points: however a burr falls, one point stands up, lit. The ground round an old one glitters with them.',
  height: [0.12, 0.5], palettes: [...HOT, 'Toxic lime', 'Verdigris', 'Ultraviolet', 'Night orchid', 'Dust lily'], skins: { plain: 3, mottled: 2 }, nouns: ['caltrop', 'burr', 'star', 'goathead', 'spur'],
  genes: {
    runners: [4, 10, 6, 'Runners', 'shape'], reach: [2, 4.5, 3, 'Reach', 'shape'], girth: [0.025, 0.05, 0.035, 'Runner width', 'shape'], burrs: [0.2, 1, 0.6, 'Burrs', 'tips'], burrSize: [0.7, 1.4, 1, 'Burr size', 'tips'], fallen: [0, 24, 10, 'Fallen burrs', 'tips'], leafy: [0.2, 1, 0.6, 'Leaves', 'cover'], blooms: [0, 1, 0.4, 'Flowers', 'tips'],
    sharpness: [0.5, 1], hooks: [0, 0.3], barbs: [0, 0.3], spark: [0.5, 1], run: [0.3, 0.8], signal: [0.2, 0.6], dots: [0, 0.6], train: [1.5, 4], breath: [0, 0], beat: [0, 0], throb: [0, 0.3], restless: [0, 0], wave: [0, 0], ring: [0, 0], shy: [0, 1],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, kind = ctx.once('kind', r => r.weighted({ mat: 3, star: 2, spiral: 2, mound: 2 })), shape = ctx.once('leaf', r => ({ ...leafShape(r), lobes: 0, wide: r.range(0.5, 0.8), cup: 0.1 })), lowLeaf = { ...ctx, k: (n, min) => ctx.k(n * 0.3, 3), lit: ctx.lit * 0.1 }
    const S = H * 0.21 * g.burrSize, r0 = H * g.girth, R = H * g.reach, n = Math.round(g.runners), turn = kind === 'spiral' ? rng.sign() * rng.range(0.9, 1.6) : kind === 'star' ? 0 : rng.range(-0.4, 0.4)
    /** A runner along the ground: it forks, carries paired leaves at its nodes, and burrs or flowers at some of them. */
    const runner = (p, a, L, r, level, ph, f0) => {
      const N = ctx.k(16, 8), pts = [], wob = rng.range(0, 9); let b = a
      for (let i = 0; i <= N; i++) { const t = i / N; pts.push([p[0] + 0, Math.max(r * 0.8, p[1] * (1 - t * 3)) + r * 0.25 * Math.max(0, Math.sin(t * 9 + wob)), p[2]]); b += (turn / N) * (kind === 'star' ? 0 : 1) + rng.range(-0.08, 0.08); p = [p[0] + Math.cos(b) * L / N, 0, p[2] + Math.sin(b) * L / N] }
      const fl = t => Math.min(0.3, f0 + t * 0.12)
      stalk(ctx, m, pts, { r0: t => r * (1 - t * 0.7), f0: fl, phase: ph, t0: 0.15 + level * 0.2, t1: 0.8, sides: 7, cap: 'point', dense: 3, color: (t, T) => mix3(pal.stemAt(T), pal.top, 0.3) })
      for (let i = 2; i < N; i += 2) {
        if (!rng.chance(0.8)) continue
        const q = pts[i], tan = norm(sub(pts[i + 1], q)), side = norm(cross(tan, [0, 1, 0])), t = i / N, from = m.n
        if (rng.chance(mix(0.3, 1, g.leafy))) { m.at().bind(fl(t), ph); for (const sg of [-1, 1]) { const d0 = norm(add(add(mul(side, sg), mul(tan, 0.5)), [0, 0.35, 0])), Lr = H * rng.range(0.35, 0.6) * (1 - t * 0.4), k = ctx.count(4) + 2; m.at().bind(fl(t), ph); const rach = u => mad(mad(q, d0, Lr * u), [0, -1, 0], Lr * 0.12 * u * u); tube(m, Array.from({ length: k + 2 }, (_, j) => rach(j / (k + 1))), { sides: 3, cap: 'point', radius: u => r * 0.25 * Math.min(1, u * 9) ** 0.5 * (1 - u * 0.8), paint: () => m.flex(Lr * 0.1, 0.5, ph).skin(0.3, 0.4).glow().ink(pal.stemAt(0.6)) }); for (let j = 0; j < k; j++) { const u = (j + 1) / (k + 1), c = rach(u), x2 = norm(cross(d0, [0, 1, 0])); for (const s2 of [-1, 1]) { const y = norm(add(mul(x2, s2), mul(d0, 0.45))), z = norm(add(cross(y, [0, 1, 0]).map(v => v * -s2), [0, 0.8, 0])); leaf(lowLeaf, m, { o: c, y, z, x: cross(y, z) }, Lr * 0.22 * (1.1 - u * 0.4), shape, { phase: ph + u * 0.2, tone: -0.35, stalk: 0.02 }) } } } fix(m, from, q, tan) }
        if (rng.chance(g.burrs * 0.35)) { const up = norm(add([0, 1, 0], mul(rng.dir(), 0.5))), c = add(q, [0, S * 0.9, 0]); burr(ctx, m, c, S * rng.range(0.75, 1.05), up, rng.range(0, TAU), q, { fl: fl(t), ph }) }
        else if (rng.chance(g.blooms * 0.5)) { m.at().bind(fl(t), ph); stalk(ctx, m, [q, add(q, [0, S * 0.8, 0]), add(q, [side[0] * S * 0.2, S * 1.4, side[2] * S * 0.2])], { r0: r * 0.25, f0: fl(t), f1: fl(t), phase: ph, sides: 4, color: () => pal.stemAt(0.7) }); m.at().bind(fl(t), ph); blossom(ctx, m, add(q, [side[0] * S * 0.2, S * 1.4, side[2] * S * 0.2]), [0, 1, 0], S * 0.9, ph) }
      }
      if (level < 1) for (let k = 0, nf = rng.int(1, 2); k < nf; k++) { const i = Math.round(N * rng.range(0.3, 0.7)), q = pts[i], d = norm(sub(pts[i + 1], q)), a2 = Math.atan2(d[2], d[0]) + rng.sign() * rng.range(0.5, 0.9); runner(q, a2, L * rng.range(0.45, 0.65), r * 0.75, level + 1, ph + 0.1 * (k + 1), fl(i / N)) }
      return pts
    }
    // the crown the runners leave from
    const crownR = r0 * 2.6
    if (kind === 'mound') { // a low cushion heaped with burrs
      const D = H * rng.range(0.25, 0.4), Rm = R * 0.32; m.at(); surface(m, ctx.k(40, 16), ctx.k(14, 7), (u, v) => { const a = u * TAU, q = Math.sin(v * Math.PI / 2), k = 1 + 0.08 * Math.sin(a * 5 + v * 4); return [Math.cos(a) * Rm * Math.cos(v * Math.PI / 2) * k, D * q * (0.9 + 0.1 * Math.sin(a * 3) * Math.cos(v * Math.PI / 2)) - D * 0.05, Math.sin(a) * Rm * Math.cos(v * Math.PI / 2) * k] }, { loop: true, paint: (u, v, p) => m.root([0, p[1], 0], [0, 1, 0], false).bind(0.02, 0.1).flex(0).skin(0.3, 0.4).ink(ctx.mark(pal.stemAt(0.1 + v * 0.5), p, v), ctx.ground(p)).glow() })
      for (let i = 0, k = ctx.count(14) + 4; i < k; i++) { const a = i * GOLDEN, q = Math.sqrt((i + 0.5) / k) * 0.95, h = Math.cos(q * Math.PI / 2), base = [Math.cos(a) * Rm * q, D * h, Math.sin(a) * Rm * q], nrm = norm([Math.cos(a) * q * D / Rm, 1, Math.sin(a) * q * D / Rm]); burr(ctx, m, mad(base, nrm, S * 0.7), S * rng.range(0.8, 1.1), norm(add(nrm, mul(rng.dir(), 0.3))), rng.range(0, TAU), [0, base[1], 0], { fl: 0.02, ph: 0.1 }) }
    } else { m.at(); stalk(ctx, m, [[0, -crownR * 0.3, 0], [0, crownR * 0.5, 0], [0, crownR * 0.9, 0]], { r0: t => crownR * (1 - t * 0.6), f0: 0, f1: 0.02, sides: 12, color: () => pal.stemAt(0.1) }) }
    for (let i = 0; i < n; i++) runner([0, r0 * 0.9, 0], i / n * TAU + rng.range(-0.25, 0.25), R * rng.range(0.75, 1.1) * (kind === 'mound' ? 0.8 : 1), r0, kind === 'star' ? 2 : 0, i / n, 0)
    // burrs that have fallen and lie where they landed, one point up
    for (let i = 0, k = ctx.count(Math.round(g.fallen)); i < k; i++) { const a = rng.range(0, TAU), q = R * Math.sqrt(rng.range(0.05, 1.2)), s2 = S * rng.range(0.7, 1), c = [Math.cos(a) * q, s2 * 0.6, Math.sin(a) * q]; burr(ctx, m, c, s2, [0, 1, 0], rng.range(0, TAU), c, { fl: 0, ph: 0 }) }
  },
})

// ---------------------------------------------------------------------------------------------------------------------------
defineFamily({
  id: 'needlefan', poster: 114, name: 'Needlefans', habitat: 'reef', echo: 'sea urchins and fire coral', water: true,
  about: 'Long banded needles, each with a burning point and a few barbs turned back below it, swaying slowly in the current from a test, a net or a blade. Light runs out along them to the points.',
  height: [0.4, 3], palettes: ['Ember reef', 'Coral noon', 'Blood moon', 'Deep lagoon', 'Void bloom', 'Hot spring', 'Ultraviolet', 'Cobalt fire', 'Night orchid', 'Sulphur vent'], skins: { plain: 4, spotted: 1 }, nouns: ['needle', 'urchin', 'fan', 'sting', 'pin'],
  genes: {
    needles: [40, 140, 80, 'Needles', 'shape'], needleLength: [0.7, 1.6, 1.1, 'Needle length', 'shape'], bands: [3, 14, 8, 'Bands', 'cover'], heads: [2, 5, 3, 'Heads', 'shape'], spread: [0.4, 1], barbs: [0, 0], tendrils: [0, 0],
    sharpness: [0.3, 0.8], hooks: [0, 0.15], run: [0.6, 1], dots: [0.3, 1], signal: [0.4, 1], train: [2, 5], sharp: [0.5, 1], restless: [0.3, 1], wave: [0.3, 0.8], breath: [0, 0.3], beat: [0, 0], throb: [0, 0.3], spark: [0, 0.3], shy: [0.5, 1.5],
  },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, kind = ctx.once('kind', r => r.weighted({ urchin: 3, crown: 2, fan: 2, blade: 2 })), nn = Math.round(g.needles), drift = ctx.drift
    /** An urchin's test: five lit grooves, a tubercle at every needle foot, needles straight out along the normal. */
    const urchin = (c, R, n, L, fl, ph, flat = 0.82, others = []) => {
      m.at()
      surface(m, ctx.k(40, 16), ctx.k(22, 10), (u, v) => { const a = u * TAU, b = v * Math.PI, k = R * (1 + 0.04 * Math.cos(a * 5) * Math.sin(b)); return [c[0] + Math.cos(a) * Math.sin(b) * k, c[1] - Math.cos(b) * k * flat, c[2] + Math.sin(a) * Math.sin(b) * k] }, { loop: true, paint: (u, v, p) => { const amb = Math.abs(Math.cos(u * TAU * 5 / 2)) ** 18 * Math.sin(v * Math.PI); m.root(c, [0, 1, 0], false).bind(fl, ph).flex(0).skin(0.35, 0.7, 0.15).ink(ctx.mark(mix3(pal.backAt(0.25 + v * 0.4), pal.disc, amb * 0.5), p, v), 0.5 + 0.5 * v).glow(pal.glow, amb * 0.6 * ctx.lit) } })
      sphere(n, (d0, i) => {
        if (d0[1] < -0.7) return // nothing underneath, where it sits
        const d = norm([d0[0], d0[1] * flat, d0[2]]), p = add(c, [d0[0] * R, d0[1] * R * flat, d0[2] * R]), l = L * rng.range(0.7, 1.1) * (0.75 + 0.25 * (d0[1] + 1) / 2), tb = R * 0.07
        if (others.some(o => { const t = clamp(dot(sub(o.c, p), d), 0, l * 1.2); return dist(mad(p, d, t), o.c) < o.R * 1.25 + R * 0.1 })) return // it would run into a neighbour
        pin(m, c).bind(fl, ph).flex(0); turned(m, mad(p, d, -tb * 0.4), d, tb, [[0, -0.3], [0.9, 0], [1, 0.45], [0.5, 0.85], [0, 1]], { sides: ctx.sides(6), paint: v => m.skin(0.4, 0.8).glow().ink(mix3(pal.disc, pal.rim, v)) }); m.held = false
        m.bind(fl, ph); needle(ctx, m, mad(p, d, tb * 0.6), d, l, R * 0.045, { phase: ph + Math.atan2(d[2], d[0]) / TAU, bands: Math.round(g.bands), goal: drift, bend: 0.25 })
      })
    }
    if (kind === 'urchin' || kind === 'crown') {
      const heads = kind === 'urchin' ? 1 : Math.round(g.heads), list = []
      if (heads === 1) { const R = H * 0.2, st = H * rng.range(0.08, 0.2); list.push({ c: [0, st + R * 0.8, 0], R, fl: 0.15 }); stalk(ctx, m, curve([[0, 0, 0], [R * 0.1, st * 0.5, 0], [0, st + R * 0.3, 0]], 6), { r0: t => R * (0.45 - t * 0.15), f0: 0, f1: 0.15, sides: 12, color: t => pal.stemAt(0.1 + t * 0.4) }) }
      else for (let i = 0; i < heads; i++) { const a = i / heads * TAU + rng.next(), R = H * rng.range(0.09, 0.13) * (i ? 0.85 : 1), top = H * rng.range(0.45, 0.72) - R, o = [Math.cos(a), 0, Math.sin(a)], reach = H * mix(0.12, 0.3, g.spread) * (i ? 1 : 0.3), end = add(mul(o, reach), [0, top, 0]); stalk(ctx, m, curve([[0, 0, 0], add(mul(o, reach * 0.2), [0, top * 0.5, 0]), add(mul(o, reach * 0.8), [0, top * 0.85, 0]), add(end, [0, R * 0.3, 0])], 10), { r0: t => H * 0.035 * (1 - t * 0.5), f0: 0, f1: 0.4, phase: i * 0.2, sides: 10, color: (t, T) => pal.stemAt(T) }); list.push({ c: add(end, [0, R * 0.8, 0]), R, fl: 0.4, ph: i * 0.2 }) }
      const tot = list.reduce((s2, q) => s2 + q.R * q.R, 0)
      for (const q of list) urchin(q.c, q.R, Math.max(20, ctx.count(Math.round(nn * q.R * q.R / tot * (heads > 1 ? 1.4 : 1)))), q.R * 2.6 * g.needleLength, q.fl, q.ph ?? 0.2, 0.82, list.filter(o => o !== q))
    } else if (kind === 'fan') { // a net of fused branches in one plane, needles bristling from its edges both ways
      const a0 = rng.range(0, TAU), X = [Math.cos(a0), 0, Math.sin(a0)], Z = [-X[2], 0, X[0]], W = H * mix(0.3, 0.55, g.spread), list = [], R0 = H * 0.022
      const grow = (p, d, L, r, level) => { const pts = []; let q = p, e = d; for (let i = 0; i <= 6; i++) { pts.push(q); q = mad(q, e, L / 6); e = norm(add(e, add(mul(X, rng.range(-0.15, 0.15)), [0, 0.04, 0]))) } list.push({ pts, r: t => r * (1 - t * 0.35), level }); if (level < 4) for (const sg of [-1, 1]) { const e2 = norm(add(e, mul(X, sg * rng.range(0.6, 1.1)))); grow(pts[6], norm([e2[0], Math.max(0.2, e2[1]), e2[2]]), L * rng.range(0.7, 0.85), r * 0.75, level + 1) } }
      grow([0, 0, 0], [0, 1, 0], H * 0.09, R0 * 1.2, 0)
      // fit the fan to its height and width, then fuse near branches into a net
      const lo = list.reduce((q, c) => Math.min(q, ...c.pts.map(p => dot(p, X))), 0), hi = list.reduce((q, c) => Math.max(q, ...c.pts.map(p => dot(p, X))), 0), top = list.reduce((q, c) => Math.max(q, ...c.pts.map(p => p[1])), 0), sx = Math.min(2, W * 2 / Math.max(hi - lo, 1e-6)), sy = H * 0.66 / top
      for (const c of list) c.pts = c.pts.map(p => add(mul(X, (dot(p, X) - (lo + hi) / 2) * sx), [0, p[1] * sy, 0]))
      const knots = list.filter(c => c.level >= 2).flatMap(c => [c.pts[3], c.pts[6]].map(p => ({ p, r: c.r(0.7) })))
      for (let i = 0; i < knots.length; i++) for (let j = i + 1; j < knots.length; j++) { const a = knots[i], b = knots[j], d = dist(a.p, b.p); if (d > W * 0.06 && d < W * 0.22 && rng.chance(0.35)) list.push({ pts: [a.p, add(lerp(a.p, b.p, 0.5), [0, d * 0.08, 0]), b.p], r: () => Math.min(a.r, b.r) * 0.8, level: 5 }) }
      lattice(ctx, m, list, { cell: R0 * 0.75 / (ctx.detail > 0.75 ? 1.6 : ctx.detail > 0.4 ? 1.1 : 0.75), blend: 1, sway: p => [clamp(p[1] / H * 0.5), 0.2], ink: (p, t) => [pal.stemAt(0.2 + p[1] / H * 0.6), smooth(0.4, 1, p[1] / H) * 0.2 * ctx.lit] })
      const fc = [0, H * 0.12, 0], polar = q => { const r2 = sub(q, fc); return [Math.atan2(r2[1], dot(r2, X)), Math.hypot(r2[1], dot(r2, X))] }, bins = new Float64Array(40), bin = a => Math.max(0, Math.min(39, Math.floor((a + Math.PI) / TAU * 40)))
      for (const c of list) for (const q of c.pts) { const [a, r2] = polar(q); for (const k of [-1, 0, 1]) { const b = bin(a) + k; if (b >= 0 && b < 40) bins[b] = Math.max(bins[b], r2) } } // the outline: only needles on the rim, so none shoots through the net
      const placed = [], tips = list.filter(c => c.level >= 3 && c.level < 5), per = Math.max(2, Math.round(ctx.count(nn * 1.5) / tips.length))
      for (const c of tips) for (let i = 0; i < per; i++) { const t = mix(0.25, 1, (i + 0.5) / per), j = Math.round(t * 6), p = c.pts[j], e = norm(sub(c.pts[Math.min(6, j + 1)], c.pts[Math.max(0, j - 1)])), ray = sub(p, [0, H * 0.12, 0]), d = norm(sub(ray, mul(Z, dot(ray, Z)))), ang = Math.atan2(d[1], dot(d, X)), near = placed.some(q => Math.abs(q - ang) < 0.035); if (near || d[1] < -0.2 || polar(p)[1] < bins[bin(polar(p)[0])] * 0.9) continue; placed.push(ang); const fl = clamp(p[1] / H * 0.5); m.at().bind(fl, 0.2); needle(ctx, m, mad(p, d, c.r(t) * 0.4), d, H * rng.range(0.18, 0.32) * g.needleLength, c.r(t) * 0.4, { phase: 0.2 + i * 0.03 + dot(p, X) / H, bands: Math.round(g.bands), goal: drift }) }
    } else { // fire coral: upright wavy plates with lobed crests, a comb of needles along every crest
      const np = rng.int(2, 4), a0 = rng.range(0, TAU)
      for (let k = 0; k < np; k++) {
        const a = a0 + k * Math.PI / np + rng.range(-0.3, 0.3), X = [Math.cos(a), 0, Math.sin(a)], Z = [-X[2], 0, X[0]], W = H * mix(0.25, 0.45, g.spread) * rng.range(0.7, 1.1), Hh = H * rng.range(0.45, 0.65), th = H * 0.012, lobes = rng.int(3, 6), wav = rng.range(0, 9), o = add(mul(Z, (k - (np - 1) / 2) * H * 0.12), [0, 0, 0])
        // a closed pillow: round the outline in the plate's own plane, from one face's middle to the other's
        const C = add(o, [0, Hh * 0.42, 0]), outline = q => { const c = Math.cos(q), sn = Math.sin(q), hh = sn > 0 ? Hh * 0.58 * (0.72 + 0.28 * Math.abs(Math.sin(q * lobes)) ** 0.5) : Hh * 0.44, w = W * 0.5; return 1 / ((Math.abs(c) / w) ** 4 + (Math.abs(sn) / hh) ** 4) ** 0.25 }
        const at = (q, v) => { const e = Math.sin(Math.PI * v) ** 0.22, r = outline(q) * e, x = Math.cos(q) * r, y = Math.sin(q) * r; return add(C, add(mul(X, x), add([0, y, 0], mul(Z, Math.cos(Math.PI * v) * th + Math.sin(x / W * 5 + wav + y / Hh * 2) * H * 0.04)))) }
        m.at(); surface(m, ctx.k(48, 18), ctx.k(10, 6), (u, v) => at(u * TAU, v), { loop: true, paint: (u, v, p) => { const top = clamp((p[1] - o[1]) / Hh); m.root([o[0], p[1], o[2]], [0, 1, 0], false).bind(top * 0.3, k * 0.2).flex(0).skin(0.35, 0.6).ink(ctx.mark(pal.stemAt(0.2 + top * 0.65), p, top), ctx.ground(p)).glow(pal.glow, smooth(0.75, 1, top) * 0.35 * ctx.lit) } })
        // a comb of needles along the crest
        const n2 = Math.round(ctx.count(nn) / np)
        for (let i = 0; i < n2; i++) { const q = mix(0.15, Math.PI - 0.15, (i + 0.5) / n2), p = at(q, 0.5), r2 = norm(add(mul(X, Math.cos(q)), [0, Math.sin(q), 0])), d = norm(add(add(r2, mul(Z, rng.range(-0.6, 0.6))), [0, 0.3, 0])), top = clamp((p[1] - o[1]) / Hh); m.at().bind(top * 0.3, k * 0.2); needle(ctx, m, mad(p, r2, -th * 0.3), d, H * rng.range(0.2, 0.38) * g.needleLength, th * 0.35, { phase: k * 0.2 + q / Math.PI * 0.5, bands: Math.round(g.bands), goal: drift }) }
      }
    }
  },
})
