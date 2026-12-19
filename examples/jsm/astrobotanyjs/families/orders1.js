// Families of team orders1: the older flowering plants and the monocots, grown alien. See docs/CONTRACTS.md.
import { defineFamily } from './registry.js'
import { stock } from '../grow.js'
import { add, clamp, cross, curve, dist, frame, GOLDEN, lerp, mad, mix, mul, norm, perp, smooth, steer, sub, TAU } from '../core/math.js'
import { ride } from '../parts/ride.js'
import { berries, blade, bladeFrame, foot, groundLeaf, hold, cloud, cord, gap, hood, hoodOptions, hoodPoints, leafPoints, mixc, scale, snake, stalk, tuber } from '../parts/orders1.js'
import { boat, paddle, ringed, sheaths, zigzag } from '../parts/orders1-paddle.js'
import { globe, limb, prop, spindle, tuft } from '../parts/orders1-stilt.js'
import { clasp, driftwood, knot, rosette, spike, strands } from '../parts/orders1-tank.js'
import { batflower, bellPoints, wingPoints } from '../parts/orders1-bat.js'
import { pipe, pipePoints, snag, vine } from '../parts/orders1-pipe.js'
import { bark, conebloom } from '../parts/orders1-cone.js'
import { capsule, silk, spurred, stamens } from '../parts/orders1-poppy.js'
import { beadstar, hand, straps } from '../parts/orders1-claw.js'
import { starpod, strapstar } from '../parts/orders1-star.js'
import { onStems } from '../parts/covers.js'
import { PROFILES } from '../core/shapes.js'
import { FORMS } from '../core/skeleton.js'
import { surface, tube, turned } from '../core/shapes.js'
import { fbm } from '../core/noise.js'

/** The first of several tries that scores above 0 (score(t, exact) is a clearance), else the one that comes closest. */
const best = (tries, score) => { for (const t of tries) if (score(t, false) > 0) return t; let pick = tries[0], s0 = -1e9; for (const t of tries) { const s = score(t, true); if (s > s0) { s0 = s; pick = t } } return pick }
/** The side of a plant the default camera sees, so a hero part can face it. */
const FACE = 1.07
const fd = a => [Math.cos(a), 0, Math.sin(a)]

defineFamily({
  id: 'hoodlamp', poster: 34, name: 'Hoodlamps', habitat: 'mire', echo: 'arums and cobra lilies',
  about: 'One great furled hood round a spike that warms and lights the air inside it. The hood breathes, light climbs the spike in waves, and the long-tailed kinds let their tails go looking.',
  height: [0.9, 4.5], skins: { plain: 3, mottled: 2, spotted: 1, marbled: 1 }, roots: { web: 3, none: 1 }, nouns: ['hood', 'lamp', 'cowl', 'monk', 'lantern'],
  genes: { hoodSize: [0.85, 1.15, 1, 'Hood size', 'shape'], rootReach: [0.3, 0.7], leaves: [2, 7, 4, 'Leaves', 'shape'], breath: [0.15, 0.6], beat: [0.1, 0.45], tempo: [0.1, 0.3], restless: [0.4, 1.3], shy: [0.2, 1], wave: [0, 0.3], run: [0.5, 1], dots: [0, 0.4], signal: [0.2, 0.6], train: [1.5, 4], sharp: [0.3, 0.9], veins: [0.3, 0.8] },
  build(ctx, m) {
    const { rng, g, height: H, pal } = ctx, plan = ctx.once('plan', r => r.weighted({ titan: 2, cobra: 3, lantern: 2, mire: 2 })), o = ctx.once('hood', r => hoodOptions(r, plan))
    const face = FACE + rng.range(-0.6, 0.6), corm = H * { titan: 0.075, cobra: 0.045, lantern: 0.06, mire: 0.09 }[plan], mottled = rng.chance(0.75)
    const lo = ctx.once('leaf', r => ({ shape: { titan: 'lance', cobra: r.pick(['ellipse', 'lance']), lantern: r.pick(['heart', 'arrow']), mire: 'paddle' }[plan], droop: plan === 'mire' ? r.range(-0.1, 0.1) : r.range(0.15, 0.55), cup: plan === 'mire' ? r.range(1, 1.5) : r.range(0.05, 0.35), fold: r.range(0, 0.14), wave: r.range(0, 1), veins: r.int(3, 7), tone: r.range(0, 0.15), seed: r.range(0, 30), slits: r.chance(0.25) ? r.int(3, 6) : 0 }))
    const skin = (t, p, r) => mottled ? snake(ctx, pal.stemAt(0.1 + t * 0.55), p, 1 / (r * 3), 3) : pal.stemAt(0.1 + t * 0.55)
    stock.roots(ctx, m, foot(corm)); tuber(ctx, m, corm, { seed: rng.range(0, 40) })
    // A stalk from the tuber and the hood on it. shape() is where it will stand, so leaves and neighbours can keep clear of it.
    const shape = (base, top, faceDir, S, nod, k) => {
      const pts = curve([base, add(lerp(base, top, 0.5), mul(norm(add(faceDir, [0.3, 0, -0.2])), dist(base, top) * k)), top], ctx.k(14, 6)), up = norm(sub(top, pts[pts.length - 2])), f = frame(top, nod ? norm(add(up, mul(faceDir, nod))) : up, faceDir)
      return { pts, f, S, hp: cloud(hoodPoints(o, f, S)), sp: cloud(pts.slice(3)) }
    }
    const draw = (sh, ph, sway = 0.45, tailMax = 2) => { const r1 = sh.S * 0.036, r0 = r1 * 1.3; stalk(ctx, m, sh.pts, t => mix(r0, r1, t) * (1 + 0.5 * Math.exp(-t * 18)), { to: sway, phase: ph, color: (t, a, p) => skin(t, p, r0) }); m.bind(sway, ph); hood(ctx, m, sh.f, sh.S, o, { phase: ph, tailMax }); return sh }
    const one = (base, top, faceDir, S, ph, sway, tailMax, nod = 0) => draw(shape(base, top, faceDir, S, nod, rng.range(-0.08, 0.08)), ph, sway, tailMax)
    // How close a set of points comes to the hoods, less the reach r each point needs.
    const hoods = [], room = (pts, r, exact) => { const A = pts.pts ? pts : cloud(pts); return Math.min(1e9, ...hoods.map(sh => gap(A, sh.hp, exact ? -1 : r))) - r }
    // A stalked leaf from the corm that tries turning and leaning out until its blade is clear of the hoods.
    const leaf = (base, a, sl, len, tilt, lean, opts) => {
      const at = ([da, dt, dl, dr]) => { const out = fd(a + da), b0 = add(base, mul(out, dr)), b = dr > corm * 0.4 ? [b0[0], 0, b0[2]] : b0, t = { out, b, lean: lean + dl, tilt: tilt + dt }; return { ...t, pts: leafPoints(ctx, b, out, { stalk: sl, len, o: opts.o, ...t }) } }
      const tries = [[0, 0, 0, 0], [0.35, 0, 0, 0], [-0.35, 0, 0, 0], [0, 0, 0.3, corm * 1.2], [0, 0, 0.5, corm * 2], [0.3, 0, 0.5, corm * 2], [-0.3, 0, 0.5, corm * 2], [0, -0.1, 0.7, corm * 3], [0, -0.2, 0.9, corm * 4], [0, -0.45, 1.2, corm * 3], [0, -0.75, 2, corm * 2.4]].map(at)
      const t = best(tries, (t, x) => room(t.pts, len * 0.06 + Math.max(...hoods.map(sh => sh.S)) * 0.05, x)); return groundLeaf(ctx, m, t.b, t.out, { ...opts, stalk: sl, len, tilt: t.tilt, lean: t.lean })
    }
    const ring = (n, from, to, spread, make) => { const a0 = face + Math.PI + rng.range(-0.4, 0.4); for (let i = 0; i < n; i++) make(a0 + (i - (n - 1) / 2) / Math.max(1, n - 1) * spread + rng.range(-0.25, 0.25), mix(from, to, rng.next()), i) }
    if (plan === 'titan') {
      const S = H * 0.95 / (0.06 + Math.max(0.78, o.spikeLen + 0.06)) * g.hoodSize
      hoods.push(one([0, corm * 0.3, 0], [0, corm * 0.3 + S * 0.08, 0], fd(face), S, 0, 0.12))
      // The parasol stands outside the flared rim, its arms clear of the rim and the club.
      if (rng.chance(0.7)) { const d = fd(face + Math.PI + rng.range(-1, 1)), r0 = H * rng.range(0.28, 0.42), h = H * rng.range(0.55, 0.9), reach = H * 0.32; parasol(ctx, m, mul(d, best([1, 1.15, 1.3, 1.5, 1.75, 2].map(k => r0 * k), (r, x) => { const top = add(mul(d, r), [0, h, 0]); return Math.min(room([0.3, 0.6, 0.9].map(t => add(mul(d, r), [0, h * t, 0])), H * 0.03, x), room(Array.from({ length: 12 }, (_, j) => add(top, add(mul(fd(j / 6 * Math.PI), reach * (j % 2 ? 0.95 : 0.55)), [0, reach * 0.25, 0]))), H * 0.06, x)) })), h, H, lo, skin) }
    } else if (plan === 'cobra') {
      // One to three hoods; some nod, hanging their hoods over the mud.
      const n = rng.weighted({ 1: 5, 2: 3, 3: 2 }) * 1, nod = rng.chance(0.3) ? rng.range(0.5, 1.1) : 0
      for (let i = 0; i < n; i++) {
        const a = i ? face + (i % 2 ? 1 : -1) * rng.range(0.6, 1.2) : face, S = H * (i ? rng.range(0.28, 0.36) : 0.44) * g.hoodSize, h = H * (i ? rng.range(0.25, 0.42) : rng.range(0.4, 0.52))
        hoods.push(one([0, corm * 0.4, 0], add(mul(fd(a), H * (i ? 0.1 : 0.04)), [0, h, 0]), fd(a), S, i * 0.37, 0.55, Math.max(0.3, (h + S * (nod ? 0.1 : 0.45) - H * 0.06) / S), nod))
      }
      // An umbrella stands behind and above: its stalk clear of the hoods, its drooping leaflets over the top of them.
      for (let i = 0, n = rng.int(1, 2); i < n; i++) {
        const d = fd(face + Math.PI + rng.range(-0.8, 0.8)), h = H * rng.range(0.82, 1), L = H * rng.range(0.2, 0.28), k = rng.int(3, 7), r = best([0.05, 0.09, 0.13, 0.18, 0.24].map(k => H * k), (r, x) => room([0.2, 0.35, 0.5, 0.65, 0.8].map(t => add(mul(d, r), [0, h * t, 0])), H * 0.035, x))
        const peak = Math.max(0, ...hoods.flatMap(sh => sh.hp.pts.filter(q => Math.hypot(q[0] - d[0] * r, q[2] - d[2] * r) < L * 1.15).map(q => q[1]))), top = Math.max(h, peak + L * (0.3 + lo.droop * 0.7))
        umbrella(ctx, m, mul(d, r), top, L, k, lo, skin, 0.2 + i * 0.3)
      }
    } else if (plan === 'lantern') {
      // A cluster of hoods that keep clear of each other: each tries other heights, then reaches further out.
      const n = rng.int(3, 5), spread = rng.range(2.2, 3.6)
      for (let i = 0; i < n; i++) {
        const a = face + (i / Math.max(1, n - 1) - 0.5) * spread + rng.range(-0.2, 0.2), S = H * rng.range(0.24, 0.36) * g.hoodSize, h0 = H * rng.range(0.15, 0.62), out = H * rng.range(0.05, 0.22), fa = fd(a + rng.range(-0.3, 0.3)), k = rng.range(-0.08, 0.08), base = [Math.cos(a) * corm * 0.4, corm * 0.5, Math.sin(a) * corm * 0.4]
        const tries = [[0, 0], [0.12, 0], [-0.12, 0], [0.24, 0], [-0.24, 0], [0, 0.1], [0.12, 0.1], [-0.12, 0.1], [0.06, 0.2]].map(([dh, dr]) => shape(base, add(mul(fd(a), out + H * dr), [0, clamp(h0 + H * dh, H * 0.15, H * 0.66), 0]), fa, S, 0, k))
        const sh = best(tries, (t, x) => Math.min(room(t.hp, S * 0.15, x), room(t.sp, S * 0.06, x), ...hoods.map(o2 => gap(o2.sp, t.hp, x ? -1 : S * 0.06) - S * 0.06)))
        hoods.push(draw(sh, i / n, 0.5, Math.max(0.3, (sh.f.o[1] - H * 0.1) / S)))
      }
      ring(Math.round(g.leaves), 0.25, 0.5, TAU * 0.8, (a, s, i) => { const len = H * rng.range(0.2, 0.32), tilt = rng.range(-0.25, 0.3), lean = rng.range(0.3, 0.7); leaf([Math.cos(a) * corm * 0.6, corm * 0.3, Math.sin(a) * corm * 0.6], a, H * s, len, tilt, lean, { o: lo, phase: 0.3 + i * 0.17, pattern: mottled }) })
      if (rng.chance(0.5)) { const a = face + rng.range(1.8, 2.6) * rng.sign(), h = H * rng.range(0.25, 0.45), top = add(mul(fd(a), H * 0.12), [0, h, 0]), pts = curve([[0, corm * 0.4, 0], add(mul(fd(a), H * 0.03), [0, h * 0.5, 0]), top], ctx.k(10, 5)); stalk(ctx, m, pts, t => H * 0.012 * (1.2 - 0.4 * t), { to: 0.4, phase: 0.8, color: (t, a2, p) => skin(t, p, H * 0.012) }); m.bind(0.4, 0.8); berries(ctx, m, frame(top, norm(sub(top, pts[pts.length - 2]))), H * rng.range(0.1, 0.16), { phase: 0.8 }) }
    } else {
      // The mire hood squats on the mud; its paddles lean out round its back instead of pressing into it.
      const S = H * 0.88 * g.hoodSize, base = [0, corm * 0.1, 0], top = [Math.cos(face) * corm * 0.3, corm * 0.1 + S * 0.03, Math.sin(face) * corm * 0.3]
      hoods.push(shape(base, top, fd(face), S, 0, 0))
      ring(Math.max(2, Math.round(Math.round(g.leaves) * 0.6)), 0.03, 0.1, 3, (a, s, i) => { const len = H * rng.range(0.3, 0.52), tilt = rng.range(0.9, 1.3); leaf([Math.cos(a) * corm * 0.7, corm * 0.25, Math.sin(a) * corm * 0.7], a, H * s, len, tilt, 0.4, { o: lo, phase: i * 0.13, r: H * 0.026, pattern: mottled }) })
      one(base, top, fd(face), S, 0, 0.08, 0.4)
    }
  },
})

/** A leaf like a small tree: one mottled stalk that splits into three arms of leaflets. */
function parasol(ctx, m, base, h, H, lo, skin) {
  const { rng } = ctx, top = add(base, [0, h, 0]), ph = rng.next(), reach = H * 0.32, A = H * 0.03, r = H * 0.016
  const pts = curve([base, add(base, [rng.range(-1, 1) * H * 0.02, h * 0.5, rng.range(-1, 1) * H * 0.02]), top], ctx.k(14, 6))
  ride(m, p => [A, clamp((p[1] - base[1]) / h) * 0.3, ph], () => stalk(ctx, m, pts, t => r * (1.3 - 0.5 * t) * (1 + 0.5 * Math.exp(-t * 14)), { phase: ph, color: (t, a, p) => skin(t, p, r) }))
  ride(m, p => [A, 0.3 + 0.7 * clamp(dist(p, top) / reach), ph], () => {
    const a0 = rng.range(0, TAU)
    for (let i = 0; i < 3; i++) {
      const a = a0 + i / 3 * TAU + rng.range(-0.3, 0.3), L = reach * rng.range(0.75, 1), arm = []; let p = top, d = norm(add(fd(a), [0, 0.65, 0]))
      for (let j = 0; j <= 10; j++) { arm.push(p); p = add(p, mul(d, L / 10)); d = norm(add(d, [0, -0.09, 0])) }
      stalk(ctx, m, arm, t => r * 0.55 * (1 - 0.6 * t), { phase: ph, color: (t, a2, q) => skin(0.6 + t * 0.4, q, r * 0.5) })
      for (let k = 0, n = rng.int(5, 8); k < n; k++) { const t = 0.2 + 0.8 * (k + 0.5) / n, q = arm[Math.round(t * 10)], d2 = norm(sub(arm[Math.min(10, Math.round(t * 10) + 1)], arm[Math.max(0, Math.round(t * 10) - 1)])), side = norm([-d2[2], 0, d2[0]]), s = k % 2 ? 1 : -1; blade(ctx, m, bladeFrame(q, norm(add(add(mul(side, s), mul(d2, 0.6)), [0, 0.12, 0]))), H * rng.range(0.07, 0.1) * (1.15 - t * 0.3), lo, { phase: ph }) }
    }
  })
  m.at()
}

/** A leaf held over the hood like an umbrella: a tall stalk and a flat whorl of leaflets. */
function umbrella(ctx, m, base, h, L, n, lo, skin, ph) {
  const { rng } = ctx, H = ctx.height, top = add(base, [rng.range(-1, 1) * H * 0.04, h, rng.range(-1, 1) * H * 0.04]), pts = curve([base, add(lerp(base, top, 0.5), [rng.range(-1, 1) * H * 0.03, 0, rng.range(-1, 1) * H * 0.03]), top], ctx.k(14, 6)), r = H * 0.011, A = L * 0.12
  ride(m, p => [A, clamp((p[1] - base[1]) / h) * 0.4, ph], () => stalk(ctx, m, pts, t => r * (1.25 - 0.4 * t), { phase: ph, color: (t, a, p) => skin(t, p, r) }))
  const a0 = rng.range(0, TAU), tilt = rng.range(-0.15, 0.25)
  for (let i = 0; i < n; i++) blade(ctx, m, bladeFrame(top, norm(add(fd(a0 + i / n * TAU), [0, tilt, 0]))), L * rng.range(0.8, 1.1), lo, { phase: ph, amp: 0.12, along: [0.4, 1], pivot: [top, [0, 1, 0]] })
  m.at()
}

defineFamily({
  id: 'paddlefire', poster: 13, name: 'Paddlefires', habitat: 'canopy', echo: 'bananas, heliconias and birds of paradise',
  about: 'Fans of enormous paddles that the wind tears into ribbons, and beaked boats stacked in zigzags. Each boat throws up blades of flame, and they flicker in turn.',
  height: [2.2, 9], skins: { plain: 4, mottled: 1, banded: 1 }, roots: { none: 3, sprawl: 1 }, nouns: ['paddle', 'fan', 'torch', 'flame', 'beak'],
  genes: { leaves: [5, 14, 9, 'Leaves', 'shape'], tears: [0, 9, 4, 'Tears', 'shape'], boats: [3, 9, 6, 'Boats', 'tips'], rootReach: [0.3, 0.6], tempo: [0.2, 0.5], beat: [0.1, 0.4], spark: [0.3, 0.8], signal: [0.3, 0.8], run: [0.3, 0.8], restless: [0, 0.3], shy: [0, 0.6], wave: [0.2, 0.6], sharp: [0.4, 0.9], train: [1.5, 3.5] },
  build(ctx, m) {
    const { rng, g, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ fan: 2, clump: 3, bird: 2 })), face = FACE + rng.range(-0.5, 0.5), up = [0, 1, 0], ax = [-Math.sin(face), 0, Math.cos(face)], fn = fd(face)
    const lo = ctx.once('leaf', r => ({ droop: r.range(0.3, 0.8), tears: Math.round(g.tears) * (plan === 'bird' ? 0.3 : 1), open: r.range(0.02, 0.06), slant: r.range(0.04, 0.12), fold: r.range(0, 0.5), veins: r.int(24, 50), edge: r.chance(0.4) ? r.range(0.3, 0.7) : 0, rib: r.chance(0.35) ? 1 : 0, tone: r.range(-0.1, 0.1) }))
    const bo = ctx.once('boat', r => ({ width: r.range(0.13, 0.2), depth: r.range(0.6, 1.1), beak: r.range(0.4, 1.1), flames: r.int(2, 5), flameLen: r.range(0.5, 1), tongue: r.chance(0.6), band: r.chance(0.5) ? 1 : 0 }))
    stock.roots(ctx, m, foot(H * 0.04))
    if (plan === 'fan') {
      // A woody trunk and one flat fan of leaves square to it, turned to face you.
      const top = ringed(ctx, m, [0, 0, 0], H * (rng.chance(0.25) ? 0.06 : rng.range(0.3, 0.48)), H * 0.035, H * 0.028, { lean: mul(fn, rng.range(-0.05, 0.05)) }), n = Math.round(g.leaves) + 2, spread = rng.range(1.2, 1.45)
      const order = Array.from({ length: n }, (_, i) => (i / (n - 1) - 0.5) * 2 * spread).sort((a, b) => Math.abs(b) - Math.abs(a))
      order.forEach((th, i) => { const L = H * rng.range(0.26, 0.38) * (1 - Math.abs(th) * 0.12); paddle(ctx, m, add(top, [0, H * 0.025 * (1 - Math.abs(th) / spread), 0]), norm(add(mul(up, Math.cos(th)), mul(ax, Math.sin(th)))), fn, H * rng.range(0.2, 0.3), L, L * rng.range(0.16, 0.22), { ...lo, sheath: 0.35 }, { phase: i * 0.618, bf: 0.35 }) })
      for (let i = 0, k = rng.int(2, 4); i < k; i++) { const s = i % 2 ? 1 : -1, d = norm(add(add(mul(up, 0.45), mul(ax, s * rng.range(0.2, 0.7))), mul(fn, 0.8))); zigzag(ctx, m, add(top, add(mul(ax, s * H * 0.02), mul(fn, H * 0.03))), d, norm(cross(d, fn)), Math.round(g.boats), H * rng.range(0.09, 0.12), bo, { phase: 0.3 + i * 0.2, bf: 0.35 }) }
    } else if (plan === 'clump') {
      // Stems of wrapped sheaths, each with a spiral of arching paddles and a stack of boats, upright or hanging.
      const k = rng.int(1, 4), hang = rng.chance(0.55)
      for (let j = 0; j < k; j++) {
        const a = j * GOLDEN + face, off = j ? H * rng.range(0.08, 0.18) : 0, h = H * (j ? rng.range(0.32, 0.5) : rng.range(0.45, 0.6)), base = mul(fd(a), off), top = sheaths(ctx, m, base, h, H * 0.045, H * 0.03, rng.int(5, 8), { phase: j * 0.3, lean: mul(fd(a), off ? 0.06 : 0) })
        const n = Math.max(4, Math.round(Math.round(g.leaves) * (j ? 0.45 : 0.7))), lc = { ...lo, droop: lo.droop * 1.4 + 0.2 }
        for (let i = 0; i < n; i++) { const b = a + i * GOLDEN * 1.3, el = rng.range(0.95, 1.4), dir = norm(add(mul(up, Math.cos(el)), mul(fd(b), Math.sin(el)))), L = H * rng.range(0.3, 0.44); paddle(ctx, m, add(top, [0, -H * 0.01 * i, 0]), dir, norm(add(up, mul(fd(b), -0.8))), H * rng.range(0.1, 0.18), L, L * rng.range(0.18, 0.24), lc, { phase: j * 0.3 + i * 0.13, bf: 0.5 }) }
        if (!j || rng.chance(0.5)) {
          // A stalk carries the stack clear of the leaves first.
          const b = face + rng.range(-1, 1), out = add(top, add(mul(fd(b), H * 0.12), [0, hang ? H * 0.02 : H * 0.1, 0])), pts = curve([top, add(top, add(mul(fd(b), H * 0.05), [0, H * 0.06, 0])), out], ctx.k(10, 5))
          stalk(ctx, m, pts, t => H * 0.012 * (1 - 0.3 * t), { from: 0.5, to: 0.6, phase: j * 0.3 + 0.5, color: t => ctx.pal.stemAt(0.6 + t * 0.3) })
          const d = hang ? norm(add(mul(fd(b), 0.3), [0, -1, 0])) : norm(add(up, mul(fd(b), 0.25))); zigzag(ctx, m, out, d, norm(cross(d, fd(b + Math.PI / 2))), Math.round(g.boats) + (hang ? 3 : 0), H * rng.range(0.07, 0.1), bo, { phase: j * 0.3 + 0.5, bf: 0.6, hang })
        }
      }
    } else {
      // No stem: a fan of paddles from the ground, and tall stalks each ending in a level boat, some with a second above it.
      const n = Math.round(g.leaves)
      for (let i = 0; i < n; i++) { const th = (i / Math.max(1, n - 1) - 0.5) * 1.9 + rng.range(-0.1, 0.1), L = H * rng.range(0.24, 0.34); paddle(ctx, m, [0, 0, 0], norm(add(mul(up, Math.cos(th)), mul(ax, Math.sin(th)))), fn, H * rng.range(0.32, 0.48), L, L * rng.range(0.14, 0.2), lo, { phase: i * 0.618 }) }
      for (let i = 0, k = rng.int(2, 5); i < k; i++) {
        const b = face + rng.range(-1.3, 1.3), h = H * rng.range(0.5, 0.92), top = add(mul(fd(b), H * 0.08), [0, h, 0]), pts = curve([[0, 0, 0], add(mul(fd(b), H * 0.02), [0, h * 0.5, 0]), top, add(top, mul(fd(b), H * 0.04))], ctx.k(14, 6))
        stalk(ctx, m, pts, t => H * 0.011 * (1.3 - 0.5 * t), { to: 0.55, phase: i * 0.21, color: t => ctx.pal.stemAt(0.3 + t * 0.6) })
        const y = norm(add(fd(b), [0, 0.12, 0])), z = norm(sub(up, mul(y, y[1]))), L = H * rng.range(0.18, 0.25), stack = rng.chance(0.4) ? 2 : 1
        for (let s = 0; s < stack; s++) { const ys = norm(add(y, [0, s * 0.25, 0])), zs = norm(sub(up, mul(ys, ys[1]))); m.bind(0.55, i * 0.21); boat(ctx, m, { o: add(pts[pts.length - 1], mul(z, L * 0.18 * s)), y: ys, z: zs, x: cross(ys, zs) }, L * (1 - s * 0.25), { ...bo, flameLen: bo.flameLen * 1.2, flames: bo.flames + 1 }, { phase: i * 0.21 + s * 0.1, amp: 0.06, along: 0.6 }) }
      }
    }
  },
})

defineFamily({
  id: 'stiltcrown', poster: 22, name: 'Stiltcrowns', habitat: 'canopy', echo: 'screw pines and mangroves',
  about: 'A trunk that will not touch the ground. It stands on a cage of props, or walks on a few long legs, and light runs down them into the mud. Up top, sword leaves twist out in three ranks round knobbed globes of fruit.',
  height: [2.5, 10], skins: { plain: 3, banded: 2, mottled: 1 }, roots: { none: 1 }, nouns: ['stilt', 'crown', 'walker', 'screw', 'cage'],
  genes: { props: [6, 18, 11, 'Props', 'shape'], legs: [3, 6, 4, 'Legs', 'shape'], swords: [16, 40, 26, 'Leaves per tuft', 'cover'], fruit: [0, 1, 0.6, 'Fruit', 'tips'], dots: [0.4, 1], run: [0.2, 0.7], signal: [-0.6, -0.2], train: [1, 3], sharp: [0.5, 1], breath: [0.1, 0.5], tempo: [0.1, 0.3], restless: [0.1, 0.5], shy: [0, 0.5] },
  build(ctx, m) {
    const { rng, g, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ screw: 3, mangrove: 2, walker: 2 }))
    const to = ctx.once('tuft', r => ({ n: Math.round(g.swords), W: r.range(0.04, 0.07), droop: r.range(0.4, 1), fold: r.range(0.2, 0.6), teeth: r.chance(0.6), edge: r.chance(0.5) ? 1 : 0, twist: r.range(-0.12, 0.12) }))
    const fo = ctx.once('fruit', r => ({ keys: r.int(40, 110), cushion: r.range(0.04, 0.12), knob: r.range(0.05, 0.16), ripe: r.range(0.05, 0.3), seams: r.range(0.3, 1) }))
    const lo = ctx.once('leaf', r => ({ shape: 'ellipse', droop: r.range(0.1, 0.4), cup: r.range(0, 0.25), fold: r.range(0, 0.2), wave: r.range(0, 0.6), veins: r.int(4, 7), tone: r.range(0, 0.2), seed: r.range(0, 30) }))
    const hp = H * { screw: rng.range(0.14, 0.32), mangrove: rng.range(0.2, 0.3), walker: rng.range(0.42, 0.56) }[plan], R0 = H * { screw: 0.036, mangrove: 0.028, walker: 0.04 }[plan], lean = mul(fd(rng.range(0, TAU)), rng.range(0, plan === 'screw' ? 0.22 : 0.08) * H), wide = rng.range(0.8, 1.5)
    // The trunk starts in the air, a blunt point above the props.
    const top = add([0, H * { screw: rng.range(0.5, 0.7), mangrove: rng.range(0.32, 0.42), walker: rng.range(0.62, 0.75) }[plan], 0], lean), trunk = curve([[0, hp * 0.62, 0], [0, hp, 0], add(lerp([0, hp, 0], top, 0.5), mul(lean, 0.3)), top], ctx.k(26, 10))
    limb(ctx, m, trunk, R0 * 0.75, R0 * 0.85, { b0: 0.03, b1: 0.3, t0: 0, t1: 0.6, flare: 0.8, foot: true })
    const at = y => { for (let i = 1; i < trunk.length; i++) if (trunk[i][1] >= y) return lerp(trunk[i - 1], trunk[i], (y - trunk[i - 1][1]) / Math.max(1e-6, trunk[i][1] - trunk[i - 1][1])); return trunk[trunk.length - 1] }
    if (plan === 'walker') for (let i = 0, n = Math.round(g.legs), a0 = rng.range(0, TAU); i < n; i++) { const a = a0 + i / n * TAU + rng.range(-0.25, 0.25), R = H * rng.range(0.22, 0.36); prop(ctx, m, add(at(hp * 1.02), mul(fd(a), R0 * 0.4)), [Math.cos(a) * R, 0, Math.sin(a) * R], R0 * 0.42, { bf: 0.03, phase: i / n, toes: rng.int(2, 4), knee: rng.range(0.6, 1), glow: 0.7 }) }
    else for (let i = 0, n = Math.round(g.props); i < n; i++) {
      const y = hp * rng.range(0.66, plan === 'mangrove' ? 1.6 : 1.35), a = i * GOLDEN + rng.range(-0.2, 0.2), R = hp * rng.range(0.6, plan === 'mangrove' ? 1.5 : 1.15) * wide * (y / hp) ** 0.5, q = at(y)
      prop(ctx, m, add(q, mul(fd(a), R0 * 0.35)), [Math.cos(a) * R + q[0], 0, Math.sin(a) * R + q[2]], R0 * rng.range(0.2, 0.3), { bf: 0.03 * y / hp, phase: i * 0.13, toes: plan === 'mangrove' && rng.chance(0.4) ? 2 : 0, knee: plan === 'mangrove' ? rng.range(0.4, 0.9) : rng.range(0, 0.3) })
    }
    // Forks to tufts.
    const levels = { screw: rng.int(1, 3), mangrove: rng.int(2, 3), walker: rng.int(0, 1) }[plan], tips = [], spread = plan === 'mangrove' ? rng.range(0.7, 1.1) : rng.range(0.4, 0.9)
    const fork = (p, d, len, r, level, b, ph) => {
      if (level >= levels) return tips.push({ p, d, b, ph })
      for (let i = 0, k = rng.chance(0.25) ? 3 : 2, a0 = rng.range(0, TAU); i < k; i++) {
        const a = a0 + i / k * TAU, e = norm(add(mul(d, Math.cos(spread)), mul(fd(a), Math.sin(spread)))), l = len * rng.range(0.8, 1.1), pts = []; let q = p, f = e
        for (let j = 0; j <= 8; j++) { pts.push(q); q = mad(q, f, l / 8); f = steer(f, [0, 1, 0], plan === 'mangrove' ? 0.02 : 0.06) }
        limb(ctx, m, pts, r, r * 0.72, { b0: b, b1: b + 0.25, phase: ph + i * 0.2, t0: 0.6, t1: 1 })
        if (plan === 'mangrove' && level === 0 && rng.chance(0.6)) { const s = pts[5]; prop(ctx, m, s, [s[0] + rng.range(-1, 1) * H * 0.04, 0, s[2] + rng.range(-1, 1) * H * 0.04], r * 0.35, { bf: b + 0.15, phase: ph, knee: 0, glow: 0.8 }) }
        fork(pts[8], f, len * 0.75, r * 0.7, level + 1, b + 0.25, ph + i * 0.2)
      }
    }
    fork(top, norm(sub(top, trunk[trunk.length - 2])), H * (plan === 'mangrove' ? 0.24 : 0.18), R0 * 0.75, 0, 0.3, 0)
    const L = plan === 'mangrove' ? H * 0.1 / Math.max(1, Math.sqrt(tips.length) * 0.4) : H * rng.range(0.3, 0.42) / Math.max(1, Math.sqrt(tips.length) * 0.55)
    tips.forEach((t, i) => {
      if (plan === 'mangrove') {
        // The leaves of a tip share its pivot, so their crowded bases beat together; seedlings hang from the tip on stalks.
        for (let k = 0, n = rng.int(8, 14); k < n; k++) blade(ctx, m, bladeFrame(t.p, norm(add(fd(k * GOLDEN + i), [0, rng.range(0.1, 0.6), 0]))), L * rng.range(0.8, 1.2), lo, { phase: t.ph, amp: 0.1, along: [0.6, 1], pivot: [t.p, t.d] })
        if (rng.chance(g.fruit)) for (let k = 0, n = rng.int(1, 4); k < n; k++) spindle(ctx, m, add(t.p, [rng.range(-1, 1) * L * 0.3, -L * 0.1, rng.range(-1, 1) * L * 0.3]), H * rng.range(0.06, 0.12), { phase: t.ph + k * 0.1, bf: t.b, tip: t.p })
      } else {
        tuft(ctx, m, t.p, t.d, L, to, { phase: t.ph, bf: t.b })
        if (rng.chance(g.fruit)) globe(ctx, m, t.p, H * rng.range(0.025, 0.045), fo, { phase: t.ph, bf: t.b, off: mul(fd(i * 2.1), L * 0.12) })
      }
    })
  },
})

defineFamily({
  id: 'tankstar', poster: 6, name: 'Tankstars', habitat: 'sky', echo: 'bromeliads and air plants',
  about: 'Rosettes that never touch the ground. Their leaf bases overlap into a tank that holds a lit pool, and they drift on the air, perched on a dead branch or trailing their roots like a jellyfish, a neon spike rising out of the water.',
  height: [0.8, 3.5], skins: { plain: 3, banded: 2, spotted: 1, mottled: 1 }, roots: { none: 1 }, nouns: ['tank', 'star', 'cup', 'well', 'drifter'],
  genes: { leaves: [14, 34, 22, 'Leaves', 'shape'], tank: [0.08, 0.14, 0.11, 'Pool', 'shape'], hover: [0.4, 0.9], roam: [0.05, 0.3], spin: [0, 0.12], breath: [0.2, 0.6], tempo: [0.1, 0.3], restless: [0.3, 1], ring: [0.3, 0.8], run: [0.2, 0.6], signal: [0.2, 0.5], spark: [0, 0.5], shy: [0, 0.8], wave: [0.2, 0.6] },
  build(ctx, m) {
    const { rng, g, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ perch: 3, air: 3, cluster: 2 })), kind = ctx.once('spike', r => r.weighted({ torch: 3, sword: 3, panicle: 2 }))
    const ro = ctx.once('rosette', r => ({ leaves: Math.round(g.leaves), splay: r.range(0.9, 1.5), droop: r.range(0.2, 1.1), cup: r.range(0.25, 0.6), base: r.range(0.09, 0.14), tank: g.tank, bands: r.chance(0.5) ? r.int(5, 14) : 0, blush: r.range(0.3, 1), spots: r.chance(0.25), curly: plan === 'air' ? r.range(0.3, 1) : r.chance(0.3) ? r.range(0.1, 0.4) : 0, spines: r.chance(0.35) }))
    const tilt = s => norm([rng.range(-1, 1) * s, 1, rng.range(-1, 1) * s])
    if (plan === 'perch') {
      const c = [0, H * 0.38, 0], S = H * rng.range(0.38, 0.5), r = H * 0.032, wood = driftwood(ctx, m, c, S, r); ctx.body = { c, r: S }
      for (let i = 0, k = rng.int(1, 3); i < k; i++) {
        const q = wood[Math.round(mix(0.25, 0.75, k > 1 ? i / (k - 1) : 0.5) * (wood.length - 1))], up = tilt(0.3), base = mad(q, up, r * 0.7), R = H * (i ? rng.range(0.2, 0.3) : rng.range(0.3, 0.4))
        clasp(ctx, m, base, wood, r); const pool = rosette(ctx, m, base, up, R, ro, { phase: i * 0.3 })
        if (!i || rng.chance(0.4)) spike(ctx, m, pool.p, up, H * rng.range(0.32, 0.5) * (i ? 0.7 : 1), kind, { phase: i * 0.3 })
      }
      strands(ctx, m, Array.from({ length: rng.int(10, 24) }, () => ({ p: add(wood[Math.round(rng.range(0.05, 0.95) * (wood.length - 1))], [0, -r * 0.6, 0]), d: [rng.range(-0.2, 0.2), -1, rng.range(-0.2, 0.2)] })), H * rng.range(0.18, 0.32), H * 0.0035, { beads: rng.chance(0.5) })
    } else if (plan === 'air') {
      const c = [0, H * 0.46, 0], up = tilt(0.15), R = H * rng.range(0.3, 0.4); ctx.body = { c, r: R }
      const pool = rosette(ctx, m, c, up, R, ro)
      spike(ctx, m, pool.p, up, H * rng.range(0.33, 0.48), kind)
      strands(ctx, m, Array.from({ length: rng.int(8, 18) }, (_, i) => { const a = i * GOLDEN, d = [Math.cos(a) * 0.5, -1, Math.sin(a) * 0.5]; return { p: add(c, [Math.cos(a) * R * 0.06, -R * 0.02, Math.sin(a) * R * 0.06]), d } }), H * rng.range(0.3, 0.42), H * 0.005, { wave: 1.4, beads: rng.chance(0.4) })
    } else {
      const c = [0, H * 0.5, 0], kr = H * 0.05, k = rng.int(3, 6); ctx.body = { c, r: H * 0.35 }
      knot(ctx, m, c, kr)
      // Where every pup sits is known before any is drawn, so a spike can be cut short of its neighbours' leaves.
      const pups = Array.from({ length: k }, (_, i) => { const y = 1 - (i + 0.5) / k * 1.1, rr = Math.sqrt(Math.max(0, 1 - y * y)), a = i * GOLDEN, up = norm([Math.cos(a) * rr, y + 0.35, Math.sin(a) * rr]); return { up, base: mad(c, up, kr * 0.8), R: H * 0.26 } })
      const bowl = ({ up, base, R }) => { const x = perp(up), z = cross(up, x), r = []; for (let j = 0; j < 12; j++) { const a = j / 12 * TAU, d = add(mul(x, Math.cos(a)), mul(z, Math.sin(a))); r.push(add(base, add(mul(up, R * 0.35), mul(d, R * 0.75))), add(base, add(mul(up, R * 0.45), mul(d, R * 0.4)))) } return cloud(r) }
      pups.forEach((q, i) => {
        q.R = H * rng.range(0.18, 0.26); const pool = rosette(ctx, m, q.base, q.up, q.R, ro, { phase: i * 0.21 })
        if (q.up[1] > 0.6 && rng.chance(0.7)) { const Hs = H * rng.range(0.2, 0.32), others = pups.filter(o => o !== q).map(bowl), k2 = [1, 0.8, 0.62, 0.48].find(k2 => { const axis = cloud([0.3, 0.55, 0.8, 1].map(t => mad(pool.p, q.up, Hs * k2 * t))); return others.every(o => gap(axis, o, Hs * 0.1) > Hs * 0.1) }) ?? 0.48; spike(ctx, m, pool.p, q.up, Hs * k2, kind, { phase: i * 0.21 }) }
      })
      strands(ctx, m, Array.from({ length: rng.int(6, 14) }, (_, i) => ({ p: add(c, [rng.range(-1, 1) * kr * 0.5, -kr * 0.8, rng.range(-1, 1) * kr * 0.5]), d: [rng.range(-0.4, 0.4), -1, rng.range(-0.4, 0.4)] })), H * rng.range(0.25, 0.4), H * 0.004, { wave: 1.2 })
    }
  },
})

defineFamily({
  id: 'batveil', poster: 9, name: 'Batveils', habitat: 'bloom', echo: 'bat flowers',
  about: 'Dark wings on finger ribs held out over a cluster of lit bells, and whiskers longer than the plant that drift and search the air below. Some roost upside down along an arching stem.',
  height: [0.6, 2.6], skins: { plain: 3, mottled: 2, marbled: 1 }, roots: { none: 2, web: 1 }, nouns: ['veil', 'wing', 'roost', 'moth', 'whisker'],
  genes: { flowers: [1, 4, 2, 'Flowers', 'tips'], whiskers: [8, 30, 18, 'Whiskers', 'tips'], leaves: [3, 7, 5, 'Leaves', 'shape'], rootReach: [0.3, 0.6], beat: [0.25, 0.7], tempo: [0.08, 0.2], wave: [0.4, 0.9], restless: [0.8, 1.7], ring: [0.3, 0.8], spark: [0.3, 0.7], signal: [0.15, 0.4], shy: [0.4, 1.4], veins: [0.3, 0.9], breath: [0, 0.3] },
  build(ctx, m) {
    const { rng, g, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ moth: 3, roost: 2, crown: 2 })), face = FACE + rng.range(-0.4, 0.4)
    const o = ctx.once('wing', r => ({ fingers: r.int(3, 5), lead: r.range(0.1, 0.45), trail: r.range(-1.45, -1), scallop: r.range(0.25, 0.5), sag: r.range(0.1, 0.45), cup: r.range(-0.2, 0.4), tint: r.range(0.05, 0.4), veins: g.veins, lift: r.range(0.1, 0.6), bells: r.int(6, 16), whiskers: Math.round(g.whiskers), whiskerLen: r.range(1.2, 2.6), rising: plan === 'crown' && r.chance(0.6) ? 1 : 0 }))
    const lo = ctx.once('leaf', r => ({ shape: 'ellipse', droop: r.range(0.1, 0.4), cup: r.range(0, 0.2), fold: r.range(0, 0.1), wave: r.range(0, 0.5), veins: r.int(4, 7), tone: r.range(-0.05, 0.1), seed: r.range(0, 30), pleat: r.range(0.6, 1.4) }))
    stock.roots(ctx, m, foot(H * 0.03))
    for (let i = 0, n = Math.round(g.leaves); i < n; i++) { const a = face + Math.PI + (i / Math.max(1, n - 1) - 0.5) * 4.2 + rng.range(-0.2, 0.2); groundLeaf(ctx, m, [Math.cos(a) * H * 0.02, 0, Math.sin(a) * H * 0.02], fd(a), { stalk: H * rng.range(0.1, 0.22), len: H * rng.range(0.25, 0.38), tilt: rng.range(0, 0.45), lean: rng.range(0.4, 0.8), o: lo, phase: i * 0.17, r: H * 0.008, pattern: false }) }
    const scape = (top, ph, r = H * 0.01, w = [rng.range(-1, 1), rng.range(-1, 1)]) => { const pts = curve([[0, 0, 0], add(mul(top, 0.5), [w[0] * H * 0.03, 0, w[1] * H * 0.03]), top], ctx.k(14, 6)); stalk(ctx, m, pts, t => r * (1.3 - 0.5 * t), { to: 0.6, phase: ph, color: t => scale(ctx.pal.stemAt(0.2 + t * 0.5), 0.8) }) }
    if (plan === 'moth') {
      // Each flower after the first reaches out until its wings are clear of the others' wings and bells, and its bells of their wings.
      const placed = []
      for (let i = 0, n = Math.round(g.flowers); i < n; i++) {
        const a = face + (i - (n - 1) / 2) * 0.9 + rng.range(-0.2, 0.2), off = H * rng.range(0.03, 0.14), h = H * (i ? rng.range(0.42, 0.56) : rng.range(0.56, 0.66)), w = [rng.range(-1, 1), rng.range(-1, 1)], fc = fd(face + rng.range(-0.3, 0.3)), S = H * (i ? rng.range(0.22, 0.28) : rng.range(0.28, 0.36))
        const tries = [[1, 1], [1.6, 1], [1, 0.8], [2.3, 1], [1.6, 0.8], [2.3, 0.8], [1.6, 0.65], [2.3, 0.65], [3, 0.65]].map(([k, z]) => { const top = add(mul(fd(a), off * k + H * 0.04 * (k - 1)), [0, h, 0]); return { top, S: S * z, wings: cloud(wingPoints(top, fc, S * z, o)), bells: cloud(bellPoints(top, S * z)) } })
        const t = best(tries, (t, x) => Math.min(1e9, ...placed.map(p => Math.min(gap(t.wings, p.wings, x ? -1 : S * 0.1), gap(t.wings, p.bells, x ? -1 : S * 0.1), gap(t.bells, p.wings, x ? -1 : S * 0.1)))) - S * 0.1)
        placed.push(t); scape(t.top, i * 0.3, H * 0.01, w); batflower(ctx, m, t.top, fc, t.S, o, { phase: i * 0.3, bf: 0.6 })
      }
    } else if (plan === 'roost') {
      // One stem rises and arches over; the flowers hang from it upside down, roosting.
      const a = face + Math.PI / 2 * rng.sign() + rng.range(-0.3, 0.3), s = H * rng.range(0.25, 0.4), pts = curve([[0, 0, 0], add(mul(fd(a), -s * 0.2), [0, H * 0.5, 0]), add(mul(fd(a), s * 0.4), [0, H * 0.95, 0]), add(mul(fd(a), s * 1.1), [0, H * 0.78, 0])], ctx.k(24, 10))
      stalk(ctx, m, pts, t => H * 0.014 * (1.3 - 0.7 * t), { to: 0.7, phase: 0, color: t => scale(ctx.pal.stemAt(0.2 + t * 0.5), 0.8) })
      // Flowers hang in a row; their wings shrink to fit the room between them so neighbours never interlock.
      const n = Math.round(g.flowers) + 1, ts = Array.from({ length: n }, (_, i) => mix(0.45, 0.97, (i + 0.5) / n)), qs = ts.map(t => pts[Math.round(t * (pts.length - 1))]), room = i => Math.min(1e9, ...qs.filter((_, j) => Math.abs(j - i) === 1).map(q => dist(q, qs[i])))
      for (let i = 0; i < n; i++) {
        const t = ts[i], q = qs[i], S0 = Math.min(H * rng.range(0.2, 0.27), room(i) * 0.55), fc = fd(face + rng.range(-0.5, 0.5)), wood = cloud(pts.filter(p => dist(p, q) > S0 * 0.2))
        // and smaller still where the arch falls away under a wing.
        const S = [1, 0.85, 0.72, 0.6, 0.5].map(k => S0 * k).find(S => gap(cloud(wingPoints(add(q, [0, -S * 0.25, 0]), fc, S, o, { hang: true })), wood, H * 0.015) > H * 0.015) ?? S0 * 0.5, c = add(q, [0, -S * 0.25, 0]); m.at().bind(t * 0.7, t); cord(m, [q, lerp(q, c, 0.5), c], () => H * 0.004, { cap: 'round', paint: k => m.flex(S * 0.22, k * 0.25, t).ink(ctx.pal.stemAt(0.5)).glow() }); batflower(ctx, m, c, fc, S, o, { phase: t, bf: t * 0.7, hang: true })
      }
    } else {
      const top = add(mul(fd(face), H * 0.05), [0, H * rng.range(0.55, 0.65), 0]); scape(top, 0, H * 0.013)
      batflower(ctx, m, top, fd(face), H * rng.range(0.3, 0.36), o, { phase: 0, bf: 0.6, four: true })
    }
  },
})

defineFamily({
  id: 'pipelure', poster: 22, name: 'Pipelures', habitat: 'mire', echo: 'pipevines and Dutchman’s pipes',
  about: 'Vines hung with bent pipes. Each pipe swells into a netted chamber with a lit window at the bend, then opens into a flared, patterned mouth; what crawls in follows the light down and is let go only when it is dusted.',
  height: [1.2, 5], skins: { plain: 3, mottled: 2, spotted: 1 }, roots: { none: 2, web: 1 }, nouns: ['pipe', 'lure', 'horn', 'flute', 'trumpet'],
  genes: { vines: [2, 4, 3, 'Vines', 'shape'], flowers: [3, 9, 6, 'Flowers', 'tips'], pipeSize: [0.8, 1.25, 1, 'Pipe size', 'tips'], rootReach: [0.3, 0.6], restless: [0.4, 1.2], breath: [0.1, 0.4], beat: [0.1, 0.4], tempo: [0.12, 0.3], dots: [0.3, 0.9], run: [0.3, 0.7], signal: [0.2, 0.5], spark: [0, 0.4], veins: [0.2, 0.6], shy: [0, 0.8] },
  build(ctx, m) {
    const { rng, g, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ arbor: 3, arch: 2, ground: 2 })), face = FACE + rng.range(-0.5, 0.5)
    const po = ctx.once('pipe', r => ({ utricle: r.range(0.15, 0.23), neck: r.range(0.04, 0.06), bend: r.range(0.8, 1.15), limb: r.range(0.22, 0.4), mouth: r.weighted({ heart: 3, round: 2, tail: 2 }), cup: r.range(-0.15, 0.45), ruffle: r.range(0, 0.06), net: r.range(7, 13), waves: r.int(3, 7), fringe: r.chance(0.5), window: r.range(0.6, 1), pale: r.chance(0.5) }))
    if (po.mouth === 'tail') po.tail = po.tail ?? ctx.once('tail', r => r.range(0.8, 2.2))
    const lo = ctx.once('leaf', r => ({ shape: 'heart', droop: r.range(0.2, 0.6), cup: r.range(0, 0.2), fold: r.range(0, 0.12), wave: r.range(0, 0.4), veins: r.int(3, 6), tone: r.range(0, 0.15), seed: r.range(0, 30) }))
    // A pipe hangs from the vine on a short stem, its mouth turned until it is clear of the pipes and leaves already there.
    let wood = null
    const pipes = [], leaves = [], vinePts = [], turn = (v, a) => [v[0] * Math.cos(a) - v[2] * Math.sin(a), 0, v[0] * Math.sin(a) + v[2] * Math.cos(a)]
    const greenery = () => leaves.filter(l => pipes.every(q => gap(l.c, q.all, q.L * (po.utricle + 0.04)) > q.L * (po.utricle + 0.04))).forEach(l => l.draw())
    const flower = (p, out0, L, ph, b, hang = H * 0.03) => {
      if (p[1] - hang - L * 0.58 < H * 0.01) return
      const vines = cloud(vinePts.filter(q => dist(q, p) > L * 0.35).concat([[0, -9, 0]])), t = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, Math.PI].map(a => { const out = norm(turn(out0, a)), e = add(p, add(mul(out, hang * 0.6), [0, -hang, 0])), f = { o: e, x: out, y: [0, 1, 0], z: cross(out, [0, 1, 0]) }; return { out, e, f, c: cloud(pipePoints(f, L, po)), all: cloud(pipePoints(f, L, po, 0)), L } })
        .find(t => pipes.every(q => gap(t.c, q.c, (L + q.L) * 0.2) > (L + q.L) * 0.2) && (!wood || gap(t.c, wood, wood.w + L * 0.04) > wood.w + L * 0.04) && gap(t.c, vines, L * 0.12) > L * 0.12); if (!t) return
      pipes.push(t); m.at().bind(b, ph); cord(m, [p, add(mad(p, t.out, hang * 0.5), [0, -hang * 0.2, 0]), t.e], k => L * 0.025 * (1 - k * 0.3), { cap: 'round', paint: () => m.flex(0).ink(ctx.pal.stemAt(0.5)).glow() })
      m.bind(b, ph); pipe(ctx, m, t.f, L, po, { phase: ph, amp: 0.15, along: 0.3 })
    }
    const flat = d => norm([d[0], 0, d[2]]), L0 = H * rng.range(0.17, 0.24) * g.pipeSize
    if (plan === 'arbor') {
      const h = H * rng.range(0.66, 0.85), sn = snag(ctx, m, h, H * rng.range(0.03, 0.045)), tops = []; wood = Object.assign(cloud(sn.pts), { w: sn.r * 1.3 })
      for (let k = 0, n = Math.round(g.vines); k < n; k++) {
        const a0 = rng.range(0, TAU), turns = rng.range(1.5, 3.2) * rng.sign(), N = 40, path = []
        for (let i = 0; i <= N; i++) { const t = i / N, y = t * (h + H * 0.12), q = sn.pts[Math.min(sn.pts.length - 1, Math.round(Math.min(1, y / h) * (sn.pts.length - 1)))], a = a0 + t * turns * TAU, rr = sn.r * (1.25 - 0.3 * Math.min(1, y / h)) + H * 0.012 + (y > h ? (y - h) * 0.6 : 0); path.push([q[0] + Math.cos(a) * rr, Math.max(0, y), q[2] + Math.sin(a) * rr]) }
        vinePts.push(...path); tops.push(...vine(ctx, m, path, H * 0.006, { phase: k * 0.3, b0: 0, b1: 0.35, leaf: H * rng.range(0.06, 0.09), lo, every: 0.07, leaves }))
      }
      tops.filter(() => rng.chance(Math.round(g.flowers) / Math.max(1, tops.length))).forEach((s, i) => { const r = flat(s.d), q = rng.sign() * rng.range(0.8, 1.3), c = Math.cos(q), sn = Math.sin(q); flower(s.p, norm([r[0] * c - r[2] * sn, 0, r[0] * sn + r[2] * c]), L0 * rng.range(0.8, 1.15), i * 0.17, s.b) })
      greenery()
    } else if (plan === 'arch') {
      const sites = []
      for (let k = 0, n = Math.max(2, Math.round(g.vines) - 1); k < n; k++) {
        const a = face + Math.PI / 2 + (k - (n - 1) / 2) * 0.7 + rng.range(-0.2, 0.2), s = H * rng.range(0.28, 0.45), h = H * rng.range(0.6, 0.92), A = mul(fd(a), s), B = mul(fd(a + Math.PI + rng.range(-0.3, 0.3)), s * rng.range(0.7, 1.1)), N = 36, path = []
        for (let i = 0; i <= N; i++) { const t = i / N, q = lerp(A, B, t); path.push([q[0] + Math.sin(t * 9 + k) * H * 0.01, Math.sin(Math.PI * t) ** 0.85 * h + H * 0.004, q[2] + Math.cos(t * 7 + k) * H * 0.01]) }
        vinePts.push(...path); sites.push(...vine(ctx, m, path, H * 0.007, { phase: k * 0.3, b0: 0, b1: 0.3, leaf: H * rng.range(0.06, 0.09), lo, every: 0.06, leaves }).filter(s => s.t > 0.15 && s.t < 0.85).map(s => ({ ...s, b: 0.3 * Math.sin(Math.PI * s.t) })))
      }
      sites.filter(() => rng.chance(Math.round(g.flowers) / Math.max(1, sites.length))).forEach((s, i) => flower(s.p, fd(face + rng.sign() * rng.range(0.9, 1.7)), L0 * rng.range(0.85, 1.2), i * 0.17, s.b, H * rng.range(0.03, 0.08)))
      greenery()
    } else {
      // Pipes as tall as a child rise from the mud on crooked stalks, mouths turned every way.
      const n = Math.max(3, Math.round(g.flowers * 0.4))
      for (let i = 0; i < n; i++) {
        const a = face + (i / Math.max(1, n - 1) - 0.5) * 3.6 + rng.range(-0.2, 0.2), L = H * rng.range(0.45, 0.65) * g.pipeSize * (i ? rng.range(0.6, 0.9) : 1), base = mul(fd(a), H * rng.range(0.05, 0.25)), top = add(base, [0, L * 0.66, 0]), out = fd(face + rng.sign() * rng.range(0.7, 1.6)) // high enough that a beat cannot push the bend into the mud
        const pts = curve([add(base, mul(out, -L * 0.15)), add(base, add(mul(out, -L * 0.2), [0, L * 0.4, 0])), add(top, mul(out, -L * 0.06))], ctx.k(10, 5)); stalk(ctx, m, pts, t => L * 0.03 * (1.2 - 0.3 * t), { to: 0.4, phase: i * 0.2, color: t => ctx.pal.stemAt(0.2 + t * 0.5) })
        const f = { o: add(top, mul(out, -L * 0.06)), x: out, y: [0, 1, 0], z: cross(out, [0, 1, 0]) }; pipes.push({ c: cloud(pipePoints(f, L, po)), L }); m.bind(0.4, i * 0.2); pipe(ctx, m, f, L, po, { phase: i * 0.2, amp: 0.1, along: 0.3 })
      }
      // Leaves at the foot turn until they are clear of the pipes, or are left out.
      for (let i = 0, k = rng.int(3, 6); i < k; i++) {
        const a0 = rng.range(0, TAU), o2 = { stalk: H * rng.range(0.08, 0.16), len: H * rng.range(0.14, 0.22), tilt: rng.range(-0.2, 0.3), lean: 0.7, o: lo, phase: i * 0.3, r: H * 0.006, pattern: false }
        const a = [0, 0.5, -0.5, 1, -1, 1.6, -1.6, Math.PI].map(d => a0 + d).find(a => { const c = cloud(leafPoints(ctx, mul(fd(a), H * 0.04), fd(a), o2)); return pipes.every(q => gap(c, q.c, q.L * 0.15) > q.L * 0.15) })
        if (a !== undefined) groundLeaf(ctx, m, mul(fd(a), H * 0.04), fd(a), o2)
      }
    }
  },
})

defineFamily({
  id: 'conebloom', poster: 20, name: 'Coneblooms', habitat: 'canopy', echo: 'magnolias and elephant apples',
  about: 'Grey boughs that hold up heavy waxy bowls. In each bowl a spiral cone opens one scale at a time and a seed lights up under every scale; when the bowl falls the seeds drop out on silk threads and hang there glowing.',
  height: [2, 9], skins: { plain: 4, mottled: 1 }, roots: { sprawl: 2, none: 2 }, nouns: ['cone', 'bowl', 'chalice', 'lamp', 'tulip'],
  genes: { girth: [0.025, 0.045], arms: [3, 5], tiers: [2, 3], spread: [0.4, 0.9], droop: [-0.3, 0.1], wander: [0.3, 0.7], flare: [0.3, 0.8], lean: [0, 0.4], bloomSize: [0.8, 1.25, 1, 'Flower size', 'tips'], leafy: [0, 1, 0.5, 'Leaves', 'cover'], rootReach: [0.3, 0.6], breath: [0.1, 0.4], beat: [0.1, 0.35], tempo: [0.08, 0.2], ring: [0.3, 0.8], spark: [0.2, 0.6], signal: [0.15, 0.4], run: [0.2, 0.5], restless: [0, 0.3], wave: [0.1, 0.5] },
  build(ctx, m) {
    const { rng, g, height: H } = ctx, plan = ctx.once('plan', r => r.weighted({ tree: 3, shrub: 2, giant: 2 }))
    const form = { tree: rng.weighted({ vase: 3, spire: 1, tiers: 1, umbrella: 1, weeping: 1 }), shrub: 'vase', giant: 'vase' }[plan], shape = { tree: {}, shrub: { arms: rng.int(4, 6), girth: g.girth * 0.6, tiers: 2, spread: rng.range(0.7, 1), lean: 0 }, giant: { arms: rng.int(2, 3), tiers: 1, girth: g.girth * 1.4 } }[plan]
    const sk = FORMS[form](ctx.fork('form').rng, { ...g, height: H * { tree: 0.9, shrub: 0.8, giant: 0.85 }[plan], ...shape })
    bark(ctx, m, sk); stock.roots(ctx, m, sk)
    const fo = ctx.once('flower', r => ({ tepals: { tree: r.int(3, 4), shrub: r.int(5, 8), giant: 3 }[plan], whorls: plan === 'shrub' ? r.int(2, 3) : r.int(2, 3), width: { tree: r.range(0.4, 0.55), shrub: r.range(0.16, 0.24), giant: r.range(0.45, 0.6) }[plan], cup: r.range(0.3, 0.7), flush: r.range(0.2, 0.9), inner: r.range(0.12, 0.35), outer: plan === 'shrub' ? r.range(1.1, 1.5) : r.range(0.5, 1.05), bend: r.range(0.1, 0.6), open: r.range(0.3, 0.8), star: plan === 'shrub' }))
    const lo = ctx.once('leaf', r => ({ shape: plan === 'giant' ? 'paddle' : 'ellipse', droop: r.range(0.1, 0.35), cup: r.range(0.05, 0.3), fold: r.range(0, 0.15), wave: r.range(0, 0.4), veins: r.int(5, 8), tone: r.range(-0.05, 0.1), seed: r.range(0, 30) }))
    const tips = [...sk.tips].sort((a, b) => b.p[1] - a.p[1]), R = H * { tree: 0.085, shrub: 0.065, giant: 0.12 }[plan] * g.bloomSize / Math.max(1, Math.sqrt(tips.length) * 0.3)
    tips.forEach((t, i) => {
      const stage = rng.weighted({ bud: 1, open: 3, fruit: 1 }), up = norm(add(t.dir, [0, 1.2, 0]))
      if (rng.chance(g.leafy)) for (let k = 0, n = plan === 'giant' ? rng.int(5, 8) : rng.int(3, 6); k < n; k++) { const a = k / n * TAU + i, d = norm(add(fd(a), [0, plan === 'giant' ? 0.15 : -0.1, 0])); m.at().bind(t.flex, t.phase); blade(ctx, m, bladeFrame(sub(t.p, mul(up, R * 0.1)), d), H * (plan === 'giant' ? rng.range(0.2, 0.28) : rng.range(0.06, 0.09)), lo, { phase: t.phase + k * 0.1, amp: 0.1, along: [0.6, 1], pivot: [sub(t.p, mul(up, R * 0.1)), up] }) }
      if (i < 20) { m.at().bind(t.flex, t.phase); conebloom(ctx, m, frame(t.p, up), R * rng.range(0.85, 1.12), fo, stage, { phase: t.phase }) }
    })
  },
})

defineFamily({
  id: 'silkpoppy', poster: 7, name: 'Silkpoppies', habitat: 'meadow', echo: 'poppies and columbines',
  about: 'Hairy wire stems, buds that hang their heads, petals of crumpled silk with a lit ring at the foot. When the silk falls the seed head is a pepper-pot with a glowing lid, and every gust shakes light out of it.',
  height: [0.4, 1.8], skins: { plain: 4, mottled: 1, spotted: 1 }, roots: { none: 2, web: 1 }, nouns: ['poppy', 'silk', 'bonnet', 'spur', 'lantern'],
  genes: { stems: [3, 9, 6, 'Stems', 'shape'], bloomSize: [0.8, 1.25, 1, 'Flower size', 'tips'], rootReach: [0.2, 0.5], tempo: [0.2, 0.5], restless: [0.1, 0.4], spark: [0.4, 0.9], dots: [0.2, 0.6], signal: [0.3, 0.7], shy: [0.5, 1.5], wave: [0.2, 0.6], beat: [0, 0.25], sharp: [0.4, 0.9] },
  build(ctx, m) {
    const { rng, g, height: H, pal } = ctx, plan = ctx.once('plan', r => r.weighted({ poppy: 3, columbine: 2, sail: 2 })), face = FACE + rng.range(-0.5, 0.5)
    const po = ctx.once('petal', r => ({ span: r.range(0.75, 1.05), crumple: plan === 'sail' ? r.range(0.12, 0.2) : r.range(0.08, 0.15), pleats: r.int(9, 18), cup: r.range(0.05, 0.25), blotch: r.chance(0.7) ? r.range(0.12, 0.3) : 0.02, veins: r.int(8, 16), n: r.int(4, 6), el: r.range(0.55, 1.1), bend: r.range(0.1, 0.5) }))
    const co = ctx.once('capsule', r => ({ fat: r.range(0.38, 0.55), rays: r.int(6, 14), motes: r.int(4, 12) }))
    const so = ctx.once('spur', r => ({ spur: r.range(0.8, 1.9), flare: r.range(-0.4, 0.6) }))
    const lo = ctx.once('leaf', r => ({ shape: plan === 'columbine' ? 'heart' : 'lance', droop: r.range(0.1, 0.45), cup: r.range(0, 0.2), fold: r.range(0, 0.15), wave: r.range(0.2, 0.8), veins: r.int(4, 7), tone: r.range(-0.1, 0.1), seed: r.range(0, 30), slits: plan === 'columbine' ? r.int(2, 3) : r.int(4, 7) }))
    stock.roots(ctx, m, foot(H * 0.02))
    for (let i = 0, n = rng.int(5, 10); i < n; i++) { const a = i * GOLDEN; groundLeaf(ctx, m, mul(fd(a), H * 0.01), fd(a), { stalk: H * rng.range(0.03, 0.1) * (plan === 'columbine' ? 2.5 : 1), len: H * rng.range(0.14, 0.24) * (plan === 'sail' ? 1.4 : plan === 'columbine' ? 0.6 : 1), tilt: rng.range(-0.1, 0.5), lean: 0.8, o: lo, phase: i * 0.13, r: H * 0.004, pattern: false }) }
    // A wiry stem with hairs; a bud hangs its head on a hook.
    const wire = (top, ph, hook) => {
      const base = mul(fd(rng.range(0, TAU)), H * 0.015), mid = add(lerp(base, top, 0.55), [rng.range(-1, 1) * H * 0.04, 0, rng.range(-1, 1) * H * 0.04]), ctrl = [base, mid, top]
      if (hook) { const d = fd(rng.range(0, TAU)); ctrl.push(add(top, add(mul(d, H * 0.03), [0, H * 0.015, 0])), add(top, add(mul(d, H * 0.05), [0, -H * 0.02, 0]))) }
      const pts = curve(ctrl, ctx.k(16, 7)), r = H * 0.0055
      stalk(ctx, m, pts, t => r * (1.25 - 0.4 * t), { to: 0.8, phase: ph, color: t => pal.stemAt(0.3 + t * 0.5) })
      m.at()
      for (let k = 0, n = ctx.count(24); k < n; k++) { const t = rng.range(0.1, 1), i = Math.round(t * (pts.length - 1)), q = pts[i], d = norm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)])), e = norm(cross(d, rng.dir())); m.bind(t * 0.8, ph); turned(m, mad(q, e, r * 0.9), norm(add(e, mul(d, 0.8))), r * 0.25, [[1, 0], [0.5, 6], [0, 13]], { sides: 3, paint: v => m.flex(r * 2, v, ph).skin(0.6, 0.4).ink(pal.threadAt(0.2 + v * 0.6)).glow() }) }
      const e = pts[pts.length - 1], d = norm(sub(e, pts[pts.length - 2])); return { p: e, d }
    }
    const poppy = (p, d, L, ph, stage) => {
      // A head beats as one body about the top of its wire: petals, capsule, stamens and the motes held on its silk.
      const up = norm(add(add(d, [0, 1.5, 0]), mul(fd(face), 0.6))), x0 = perp(up), z0 = cross(up, x0), amp = L * 0.15
      hold(m, p, stage === 'bud' ? d : up).bind(0.8, ph)
      if (stage === 'bud') { turned(m, p, d, L * 0.18, [[0.5, 0], [1, 0.8], [1.05, 1.8], [0.7, 2.6], [0, 3]], { sides: ctx.sides(10), section: t => 1 + 0.12 * Math.abs(Math.cos(t)), paint: v => m.flex(amp, 0.5, ph).skin(0.4, 0.5).ink(mixc(pal.leafAt(0.3 + v * 0.3), pal.disc, smooth(0.6, 1, v) * 0.4), 0.6 + 0.4 * v).glow() }); m.at(); return }
      if (stage === 'open') for (let i = 0; i < po.n; i++) { const a = i / po.n * TAU + rng.range(-0.15, 0.15), e = add(mul(x0, Math.cos(a)), mul(z0, Math.sin(a))); silk(ctx, m, mad(p, e, L * 0.04), up, e, L * (i % 2 ? 0.92 : 1), po.el + (i % 2 ? -0.12 : 0), po.bend, po, { phase: ph + i * 0.05, amp, along: 0.4 }) }
      const h = L * (stage === 'open' ? 0.36 : 0.5)
      capsule(ctx, m, p, up, h, co, { phase: ph, amp, along: 0.4, ripe: stage === 'open' ? 0.4 : 1 })
      if (stage === 'open') stamens(ctx, m, mad(p, up, h * 0.1), up, h * co.fat * 0.7, h * 0.75, ctx.count(80), { phase: ph, amp, along: 0.4 })
      m.at()
    }
    if (plan === 'columbine') {
      for (let i = 0, n = Math.max(2, Math.round(g.stems * 0.6)); i < n; i++) {
        const top = add(mul(fd(face + rng.range(-1.5, 1.5)), H * rng.range(0.05, 0.2)), [0, H * rng.range(0.55, 0.85), 0]), s = wire(top, i * 0.2, false)
        for (let k = 0, kn = rng.int(2, 4); k < kn; k++) { const d = fd(k / kn * TAU + i), l = H * rng.range(0.07, 0.13), q = add(s.p, add(mul(d, l), [0, l * 0.3, 0])), pts = curve([s.p, add(s.p, add(mul(d, l * 0.5), [0, l * 0.6, 0])), q], ctx.k(8, 4)); stalk(ctx, m, pts, () => H * 0.004, { from: 0.8, to: 0.9, phase: i * 0.2 + k * 0.1, color: t => pal.stemAt(0.6 + t * 0.3) }); m.at().bind(0.9, i * 0.2 + k * 0.1); spurred(ctx, m, q, norm(add(d, [0, -1.1, 0])), H * rng.range(0.07, 0.1) * g.bloomSize, so, { phase: i * 0.2 + k * 0.1, amp: H * 0.02, along: 0.4 }) }
      }
    } else {
      const n = plan === 'sail' ? rng.int(1, 3) : Math.round(g.stems), L0 = H * (plan === 'sail' ? rng.range(0.17, 0.23) : rng.range(0.08, 0.12)) * g.bloomSize
      for (let i = 0; i < n; i++) {
        const stage = i === 0 ? 'open' : rng.weighted({ bud: 2, open: 3, seed: 2 }), top = add(mul(fd(face + rng.range(-1.6, 1.6)), H * rng.range(0.03, 0.22)), [0, H * (i ? rng.range(0.45, 0.78) : rng.range(0.7, 0.8)) - (stage === 'open' ? L0 * 0.4 : 0), 0])
        const s = wire(top, i * 0.21, stage === 'bud'); poppy(s.p, stage === 'bud' ? [0, -1, 0] : s.d, L0 * rng.range(0.85, 1.1), i * 0.21, stage)
      }
    }
  },
})

defineFamily({
  id: 'clawbloom', poster: 12, name: 'Clawblooms', habitat: 'bloom', echo: 'kangaroo paws and spiderworts',
  about: 'Velvet tubes held up in hands and fans. Each tube splits at its end into claws that curl back to show a lit tuft, and the claws close again when something brushes past.',
  height: [0.5, 2.4], skins: { plain: 4, mottled: 1 }, roots: { none: 2, web: 1 }, nouns: ['claw', 'paw', 'hand', 'velvet', 'talon'],
  genes: { stems: [1, 5, 3, 'Stems', 'shape'], claws: [3, 8, 5, 'Claws per hand', 'tips'], rootReach: [0.2, 0.5], beat: [0.2, 0.6], tempo: [0.15, 0.4], wave: [0.3, 0.8], restless: [0.2, 0.6], shy: [0.6, 1.6], ring: [0.2, 0.6], spark: [0.1, 0.5], run: [0.2, 0.6], signal: [0.2, 0.5] },
  build(ctx, m) {
    const { rng, g, height: H, pal } = ctx, plan = ctx.once('plan', r => r.weighted({ paw: 3, fan: 2, spider: 2 })), face = FACE + rng.range(-0.4, 0.4), side = norm(cross([0, 1, 0], fd(face))), up = [0, 1, 0]
    const co = ctx.once('claw', r => ({ lobes: r.int(5, 7), curl: r.range(0.3, 0.9), hair: r.int(24, 40), swell: r.range(0.05, 0.085), claw: r.range(0.7, 1.2), size: r.range(0.5, 0.7), droop: r.range(0.2, 0.8), chains: r.int(2, 4) }))
    const so = ctx.once('straps', r => ({ spread: r.range(0.25, 0.6), arch: r.range(0.2, 0.8), keel: r.range(0.2, 0.6), round: plan === 'spider' }))
    stock.roots(ctx, m, foot(H * 0.02))
    straps(ctx, m, [0, 0, 0], fd(face), plan === 'spider' ? rng.int(14, 24) : rng.int(8, 16), H * (plan === 'spider' ? rng.range(0.4, 0.6) : rng.range(0.32, 0.5)), H * (plan === 'spider' ? rng.range(0.012, 0.02) : rng.range(0.018, 0.03)), so)
    const stem = (base, top, ph, r = H * 0.008) => { const pts = curve([base, add(lerp(base, top, 0.5), [rng.range(-1, 1) * H * 0.03, 0, rng.range(-1, 1) * H * 0.03]), top], ctx.k(14, 6)); stalk(ctx, m, pts, t => r * (1.25 - 0.4 * t), { to: 0.6, phase: ph, skin: [0.7, 0.3], color: t => mixc(pal.stemAt(0.3 + t * 0.5), pal.disc, t * 0.3) }); return norm(sub(top, pts[pts.length - 2])) }
    if (plan === 'paw') {
      for (let i = 0, n = Math.round(g.stems); i < n; i++) {
        const top = add(mul(side, (i - (n - 1) / 2) * H * 0.07 + rng.range(-1, 1) * H * 0.02), [0, H * (i ? rng.range(0.55, 0.85) : rng.range(0.8, 0.92)), 0]); stem(mul(side, (i - (n - 1) / 2) * H * 0.01), top, i * 0.2)
        for (let k = 0, kn = rng.int(2, 4); k < kn; k++) { const s = (k / Math.max(1, kn - 1) - 0.5) * 2, d = norm(add(add(mul(side, s * 0.9 + rng.range(-0.2, 0.2)), mul(up, 0.75)), mul(fd(face), rng.range(-0.2, 0.3)))); hand(ctx, m, top, d, H * rng.range(0.11, 0.17), Math.round(g.claws), co, { phase: i * 0.2 + k * 0.07, bf: 0.6 }) }
      }
    } else if (plan === 'fan') {
      // One stem, then branches spread like an open fan, each ending in a hand.
      const top = [0, H * rng.range(0.28, 0.4), 0]; stem([0, 0, 0], top, 0, H * 0.012)
      for (let k = 0, kn = rng.int(4, 8); k < kn; k++) {
        const th = (k / (kn - 1) - 0.5) * 2 * rng.range(0.9, 1.25), l = H * rng.range(0.25, 0.4) * (1 - Math.abs(th) * 0.2), d0 = norm(add(mul(up, Math.cos(th)), mul(side, Math.sin(th)))), pts = []; let q = top, d = d0
        for (let j = 0; j <= 8; j++) { pts.push(q); q = add(q, mul(d, l / 8)); d = steer(d, up, 0.05) }
        stalk(ctx, m, pts, t => H * 0.008 * (1.1 - 0.4 * t), { from: 0.3, to: 0.6, phase: k * 0.1, skin: [0.7, 0.3], color: t => mixc(pal.stemAt(0.5 + t * 0.4), pal.disc, t * 0.3) })
        hand(ctx, m, pts[8], norm(add(d, mul(fd(face), 0.15))), H * rng.range(0.1, 0.15), Math.round(g.claws), co, { phase: k * 0.1, bf: 0.6 })
      }
    } else {
      for (let i = 0, n = Math.round(g.stems) + 3; i < n; i++) {
        const top = add(mul(fd(face + rng.range(-1.8, 1.8)), H * rng.range(0.05, 0.25)), [0, H * rng.range(0.38, 0.68), 0]), d = stem([0, 0, 0], top, i * 0.17, H * 0.006)
        for (let k = 0, kn = rng.int(2, 5); k < kn; k++) { const e = norm(add(add(d, mul(fd(k * 2.4 + i), 0.7)), mul(fd(face), 0.4))), L = H * rng.range(0.05, 0.08), q = mad(top, e, H * 0.025); m.at().bind(0.6, i * 0.17); cord(m, [top, lerp(top, q, 0.5), q], () => H * 0.003, { sides: 4, cap: 'round', paint: k => m.flex(H * 0.01, 0.4 * k, i * 0.17).ink(pal.stemAt(0.7)).glow() }); hold(m, q, e).bind(0.6, i * 0.17); beadstar(ctx, m, q, e, L, co, { phase: i * 0.17, amp: H * 0.01, along: 0.4 }); m.at() }
        for (let k = 0, kn = rng.int(1, 4); k < kn; k++) { const e = norm(add(fd(k * 1.9 + i), [0, -0.8, 0])); m.at().bind(0.6, i * 0.17); turned(m, top, e, H * 0.012, PROFILES.drop, { sides: 6, paint: v => m.flex(H * 0.01, 0.4, i * 0.17).skin(0.5, 0.5).ink(mixc(pal.leafAt(0.4), pal.disc, v * 0.5)).glow() }) }
      }
    }
  },
})

defineFamily({
  id: 'starpod', poster: 24, name: 'Starpods', habitat: 'thicket', echo: 'star anise and chloranthus',
  about: 'A dark-leaved thicket hung with woody stars. Each arm of a star is a pod that splits along its back on one polished seed, and the seed lights up as it shows. Some grow their stars stacked up a single stem like the roofs of a tower.',
  height: [1, 5], skins: { plain: 4, mottled: 1 }, roots: { sprawl: 2, none: 2 }, nouns: ['star', 'anise', 'pod', 'compass', 'pagoda'],
  genes: { girth: [0.02, 0.035], arms: [3, 6], tiers: [2, 3], spread: [0.5, 1], droop: [-0.2, 0.3], wander: [0.4, 0.8], flare: [0.2, 0.6], lean: [0, 0.3], stars: [0.3, 1, 0.7, 'Stars', 'tips'], starSize: [0.8, 1.3, 1, 'Star size', 'tips'], rootReach: [0.3, 0.6], beat: [0.15, 0.45], tempo: [0.1, 0.25], throb: [0, 0.4], spark: [0.3, 0.8], signal: [0.2, 0.5], ring: [0.2, 0.6], restless: [0, 0.3] },
  build(ctx, m) {
    const { rng, g, height: H, pal } = ctx, plan = ctx.once('plan', r => r.weighted({ bush: 3, tree: 2, pagoda: 2 })), face = FACE + rng.range(-0.5, 0.5)
    const so = ctx.once('star', r => ({ k: r.int(6, 11), width: r.range(0.22, 0.32), depth: r.range(0.5, 0.9), beak: r.range(0.04, 0.14), gape: r.range(0.3, 1), wrinkle: r.range(0.4, 1) }))
    const fo = ctx.once('flower', r => ({ tepals: r.int(14, 30), strap: r.range(0.06, 0.1), droop: r.range(0.2, 0.8) }))
    const lo = ctx.once('leaf', r => ({ shape: 'ellipse', droop: r.range(0.1, 0.3), cup: r.range(0.1, 0.3), fold: r.range(0.05, 0.2), wave: r.range(0, 0.3), veins: r.int(5, 8), tone: r.range(-0.15, 0.05), seed: r.range(0, 30) }))
    const whorl = (p, d, n, L, b, ph, tilt = -0.15) => { for (let k = 0; k < n; k++) { const e = norm(add(add(fd(k / n * TAU + ph * 7), mul(d, 0.3)), [0, tilt, 0])); m.at().bind(b, ph); blade(ctx, m, bladeFrame(p, e), Array.isArray(L) ? L[k] : L * rng.range(0.85, 1.12), lo, { phase: ph + k * 0.05, amp: 0.1, along: [0.6, 1] }) } }
    if (plan === 'pagoda') {
      // One stem threaded through a tower of stars, each roof smaller, a whorl of leaves under each.
      const top = [rng.range(-1, 1) * H * 0.03, H * 0.93, rng.range(-1, 1) * H * 0.03], pts = curve([[0, 0, 0], [0, H * 0.45, 0], top], ctx.k(24, 10)), at = t => pts[Math.round(clamp(t) * (pts.length - 1))]
      stalk(ctx, m, pts, t => H * 0.016 * (1.3 - 0.8 * t) * (1 + 0.6 * smooth(0.06, 0, t)), { to: 0.5, phase: 0, skin: [0.15, 0.3], color: (t, a, p) => pal.stemAt(0.15 + t * 0.6) })
      stock.roots(ctx, m, foot(H * 0.02))
      for (let i = 0, n = rng.int(3, 6); i < n; i++) { const t = mix(0.22, 0.86, (i + rng.range(-0.25, 0.25) * (i > 0 && i < n - 1)) / (n - 1)), q = at(t), tip = norm([rng.range(-1, 1) * 0.15, 1, rng.range(-1, 1) * 0.15]), R = H * 0.22 * (1.05 - t * 0.6) * g.starSize; whorl(add(q, [0, -R * 0.34, 0]), [0, 1, 0], rng.int(4, 6), H * 0.1 * (1.2 - t * 0.6), t * 0.5, t, -0.4); hold(m, q, tip).bind(t * 0.5, t); starpod(ctx, m, q, tip, R, so, { phase: t, amp: H * 0.01, along: 0.4, through: true }); m.at() }
      hold(m, top, [0, 1, 0]).bind(0.5, 1); strapstar(ctx, m, top, [0, 1, 0], H * 0.06, fo, { phase: 1, amp: H * 0.01, along: 0.4 }); m.at()
    } else {
      const form = plan === 'tree' ? rng.pick(['umbrella', 'tiers', 'vase']) : 'vase', sk = FORMS[form](ctx.fork('form').rng, { ...g, height: H * (plan === 'tree' ? 0.88 : 0.8), ...(plan === 'bush' ? { tiers: 3, arms: rng.int(4, 6), girth: g.girth * 0.7 } : {}) })
      bark(ctx, m, sk); stock.roots(ctx, m, sk)
      // A thicket: more whorls of dark leaves all along the younger wood.
      onStems(ctx, sk, ctx.count(plan === 'bush' ? 22 : 10), s => whorl(s.p, s.n, rng.int(3, 5), H * rng.range(0.05, 0.08), s.flex, s.phase), { from: 0.45, minDepth: 1 })
      const R = H * (plan === 'tree' ? 0.075 : 0.06) * g.starSize, stars = []
      // A star hangs clear of its own leaves, of the wood and of the other stars, or the tip carries a flower instead.
      const segs = sk.limbs.flatMap(l => l.nodes.slice(1).map((b, k) => [l.nodes[k].p, b.p, Math.max(l.nodes[k].r, b.r)]))
      const gap = (q, [a, b, w]) => { const d = sub(b, a), u = clamp(((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1] + (q[2] - a[2]) * d[2]) / Math.max(1e-9, d[0] * d[0] + d[1] * d[1] + d[2] * d[2])); return dist(q, mad(a, d, u)) - w }
      const clear = (q, r) => segs.every(s => gap(q, s) > r * 1.15) && stars.every(o => dist(q, o.q) > r + o.r)
      sk.tips.forEach((t, i) => {
        const n = rng.int(5, 8), L = H * rng.range(0.08, 0.12), ls = Array.from({ length: n }, () => L * rng.range(0.85, 1.12)), star = i < 18 && rng.chance(g.stars)
        let q = null, r = 0, up
        if (star) { const h0 = H * (plan === 'tree' ? rng.range(0.06, 0.15) : rng.range(0.02, 0.05)), ox = rng.range(-1, 1) * 0.2, oz = rng.range(-1, 1) * 0.2; up = norm(add(add(mul(fd(face), 0.75), [0, 0.6, 0]), mul(rng.dir(), 0.3))); r = R * rng.range(0.8, 1.15); const h = Math.max(h0, r * 1.05); q = [1, 1.35, 0.8, 1.7].map(k => add(t.p, [ox * h * k, -h * k, oz * h * k])).find(q => clear(q, r)) ?? null }
        const flower = !star && rng.chance(0.5)
        whorl(t.p, t.dir, n, ls, t.flex, t.phase, q ? 0.1 : flower ? -0.45 : -0.15)
        if (q) {
          // The thread is a stem, so it swings but never stretches; the star beats about its own boss at the thread's end.
          const hang = t.p[1] - q[1], pts = curve([t.p, add(lerp(t.p, q, 0.5), [0, hang * 0.1, 0]), q], ctx.k(6, 4)); stars.push({ q, r })
          ride(m, p => [hang * 0.5, clamp((t.p[1] - p[1]) / hang) * 0.5, t.phase], () => stalk(ctx, m, pts, () => H * 0.003, { from: t.flex, to: t.flex, phase: t.phase, sides: 4, skin: [0.2, 0.3], color: () => pal.stemAt(0.6) }))
          hold(m, q, up).bind(t.flex, t.phase); starpod(ctx, m, q, up, r, so, { phase: t.phase, amp: hang * 0.5, along: 0.5 }); m.at()
        }
        else if (flower) { const up = norm(add(t.dir, [0, 0.8, 0])); hold(m, t.p, up).bind(t.flex, t.phase); strapstar(ctx, m, t.p, up, H * rng.range(0.04, 0.06), fo, { phase: t.phase, amp: H * 0.01, along: 0.5 }); m.at() }
      })
    }
  },
})
