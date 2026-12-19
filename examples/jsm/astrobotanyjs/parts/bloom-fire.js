// Crownfires: armoured cones of bracts laid by the golden angle, opening on a furnace of glowing filaments.
import { add, clamp, GOLDEN, mad, mix, mul, norm, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { PROFILES, spiral, surface, tube, turned } from '../core/shapes.js'
import { tune } from '../core/color.js'
import { ORGANS } from './organs.js'
import { around, hold, lerp3, petal, petalInk, petalShape, shade } from './bloom.js'

export function fireOptions(rng, ctx, pin = {}) {
  const pal = ctx.pal, plan = pin.plan ?? rng.weighted({ protea: 3, artichoke: 2, bromeliad: 2 })
  const bract = plan === 'bromeliad' ? { tip: rng.pick(['point', 'acute']), width: rng.range(0.3, 0.42), at: 0.4, cup: rng.range(0.8, 1.3), reflex: rng.range(-0.1, 0.3), curl: 0, swirl: 0, twist: 0, ruffle: 0, veins: 4, keel: 0.8, clawLen: 0.01, claw: 0.2 }
    : plan === 'artichoke' ? { tip: rng.pick(['point', 'notch', 'round']), notch: 0.12, width: rng.range(0.42, 0.55), at: rng.range(0.45, 0.6), cup: rng.range(0.9, 1.4), reflex: rng.range(-0.1, 0.25), curl: 0, swirl: 0, twist: 0, ruffle: 0, veins: 5, keel: 0.5, clawLen: 0.01, claw: 0.25 }
      : { tip: rng.pick(['point', 'round', 'acute']), width: rng.range(0.22, 0.36), at: rng.range(0.5, 0.7), cup: rng.range(0.6, 1.1), reflex: rng.range(0, 0.45), curl: rng.chance(0.4) ? rng.range(0.3, 1.2) : 0, swirl: rng.range(-0.15, 0.15), twist: rng.range(-0.2, 0.2), ruffle: rng.chance(0.3) ? 0.08 : 0, veins: 5, keel: 0.6, clawLen: 0.01, claw: 0.15 }
  return {
    plan, bract: petalShape(rng, bract), n: Math.round(mix(plan === 'protea' ? 36 : 50, plan === 'protea' ? 70 : 110, ctx.g.bracts ?? rng.next())),
    open: plan === 'artichoke' ? rng.range(0.45, 0.8) : rng.range(0.6, 1), tiltOut: rng.range(1.15, 1.75), tiltIn: rng.range(0.12, 0.45), depth: plan === 'bromeliad' ? (pin.nest ? rng.range(0.5, 0.8) : rng.range(1.6, 2.6)) : plan === 'artichoke' ? rng.range(0.9, 1.3) : rng.range(0.3, 0.6),
    spine: rng.chance(plan === 'artichoke' ? 0.8 : 0.4), filaments: Math.round(rng.range(90, 220)), fil: rng.range(0.55, 1.05), vortex: rng.chance(0.5) ? rng.range(0.8, 2.6) * rng.sign() : rng.range(-0.3, 0.3), converge: rng.range(0, 1), disc: rng.range(0.3, 0.5),
    embers: rng.chance(0.6) ? rng.int(3, 8) : 0, florets: plan === 'bromeliad' && rng.chance(0.7), torch: plan === 'bromeliad' && (pin.nest || rng.chance(0.5)), nest: !!pin.nest,
    look: { pattern: rng.weighted({ picotee: 3, tipped: 2, plain: 1, guides: 1 }), mark: rng.pick([pal.rim, pal.tip, tune(pal.disc, 0.15, 1.2)]), veinK: rng.range(0.2, 0.5), gloss: rng.range(0.5, 0.85), pearl: rng.chance(0.4) ? rng.range(0.3, 0.7) : 0, soft: 0.35, glowAt: 'base', glowK: rng.range(0.15, 0.35) },
    dark: rng.range(0.3, 0.7), seed: rng.range(0, 99),
  }
}

/** A crownfire of radius R on frame f: a cone of bracts, outer ones short and open, inner ones long and standing, round a furnace. */
export function fireHead(ctx, m, f, R, o) {
  // The whole head is one piece pivoting on its stalk, so bracts packed over each other beat together instead of through each other.
  const { pal, rng } = ctx, lit = ctx.lit, res = ctx.headRes ?? 1, n = ctx.count(Math.round(o.n * res)), pivot = [f.o, f.y]
  // The receptacle the bracts sit on: an egg for artichokes and bromeliad spikes, a shallow cup for proteas.
  const prof = k => o.plan === 'protea' ? [R * mix(0.28, 0.42, Math.sin(k * Math.PI * 0.6)), R * o.depth * k] : [R * 0.45 * Math.sin(Math.PI * mix(0.12, 0.92, k)) ** 0.8 * (o.plan === 'bromeliad' ? 0.6 : 1), R * o.depth * k]
  hold(m, f.o, f.y).skin(0.4, 0.5).flex(0).glow()
  surface(m, ctx.k(20, 10), ctx.k(10, 5), (u, v) => { const a = u * TAU, [r, h] = prof(v); return add(f.o, add(mul(f.y, h), add(mul(f.x, Math.cos(a) * r * 0.92), mul(f.z, Math.sin(a) * r * 0.92)))) }, { loop: true, paint: (u, v) => m.ink(lerp3(pal.stemAt(0.8), pal.throat, v), 0.4 + 0.3 * v) })
  // Closed round the stalk below, and on top where no furnace crowns it, so it is never an open tube.
  const cap = (k, dir) => surface(m, ctx.k(20, 10), 3, (u, v) => { const a = u * TAU, [r, h] = prof(k), q = Math.sin(v * Math.PI / 2) * r * 0.92, y = h + dir * R * 0.07 * Math.cos(v * Math.PI / 2); return add(f.o, add(mul(f.y, y), add(mul(f.x, Math.cos(a) * q), mul(f.z, Math.sin(a) * q)))) }, { loop: true, flip: dir > 0, paint: () => m.ink(shade(pal.stemAt(0.8), dir > 0 ? 1 : 0.7), 0.45) })
  cap(0, -1); if (o.plan === 'bromeliad' && !o.torch) cap(1, 1)
  const ink = petalInk(ctx, m, { ...o.look, ramp: (y, s) => lerp3(lerp3(shade(pal.stemAt(0.85), 0.8), pal.discAt(0.35), smooth(0, 0.5, y) * (1 - o.dark * 0.5)), pal.discAt(clamp(0.5 + y * 0.5)), smooth(0.35, 1, y)), vein: tune(pal.disc, 0.1, 1.1) })
  const nu = Math.round(9 * res), nv = Math.round(10 * res)
  // Artichokes keep their innermost bracts back, so the furnace crowns the head.
  const kmax = o.plan === 'artichoke' ? 0.8 : 1
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1) * kmax, a = i * GOLDEN, [r, h] = prof(k), tilt = mix(o.tiltOut, o.tiltIn, k ** 0.8) * mix(0.35, 1, o.open) + (1 - o.open) * 0.12
    const L = R * (o.plan === 'protea' ? mix(0.35, 0.85, k ** 0.6) : o.plan === 'bromeliad' ? mix(0.5, 0.75, k) : mix(0.5, 0.62, Math.sin(k * Math.PI))), fr = around(f, a, tilt, r, h)
    const at = petal(ctx, m, fr, L, o.bract, { paint: ink, phase: a / TAU, sway: 0.03, nu, nv, pivot })
    if (o.spine && k < 0.9) { const p = at(0.5, 1), d = norm(sub(p, at(0.5, 0.9))); hold(m, f.o, f.y).skin(0.3, 0.6); turned(m, p, d, L * 0.03, PROFILES.spine, { sides: 3, paint: v => m.flex(L * 0.03, 1, a / TAU).ink(lerp3(pal.rim, pal.tip, v), 0.8).glow() }) }
  }
  if (o.plan === 'bromeliad') { if (o.florets) spikeFlorets(ctx, m, f, R, o, prof); if (!o.torch) return }
  furnace(ctx, m, mad(f.o, f.y, R * o.depth * kmax), f, o.plan === 'bromeliad' ? R * 0.6 : R, o)
}

/** A brush of filaments over a glowing dome, converging or turning like a vortex, ember-tipped. */
function furnace(ctx, m, c, f, R, o) {
  const { pal, rng } = ctx, lit = ctx.lit, rd = R * o.disc * (o.plan === 'artichoke' ? 0.7 : 1), n = ctx.count(Math.round(o.filaments * (ctx.headRes ?? 1) ** 2))
  hold(m, f.o, f.y).skin(0.5, 0.6).flex(0)
  surface(m, ctx.k(20, 10), ctx.k(6, 4), (u, v) => { const a = u * TAU, b = v * Math.PI / 2, r = Math.cos(b) * rd; return add(c, add(mul(f.y, Math.sin(b) * rd * 0.45), add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r)))) }, { loop: true, paint: (u, v) => m.ink(lerp3(pal.throat, pal.glow, v * 0.6), 0.6).glow(pal.glow, (0.3 + 0.5 * v) * lit) })
  const L0 = R * (o.plan === 'protea' ? Math.max(o.fil, 0.95) * 1.15 : o.fil * (o.plan === 'artichoke' ? 0.8 : 1))
  spiral(n, (i, q, a) => {
    const p0 = add(c, add(mul(f.y, rd * 0.45 * Math.sqrt(1 - q * q)), add(mul(f.x, Math.cos(a) * q * rd), mul(f.z, Math.sin(a) * q * rd)))), out = add(mul(f.x, Math.cos(a)), mul(f.z, Math.sin(a)))
    const L = L0 * (1 - 0.35 * q * q) * rng.range(0.85, 1.1), pts = []; let p = p0, d = norm(add(f.y, mul(out, q * 0.6)))
    for (let j = 0; j <= 7; j++) { const t = j / 7; pts.push(p); p = mad(p, d, L / 7); d = rotate(d, f.y, o.vortex / 7 * (0.3 + t)); d = steer(d, norm(add(f.y, mul(out, -q * o.converge * 0.8))), 0.18 * t) }
    hold(m, f.o, f.y); tube(m, pts, { sides: 3, radius: t => R * 0.008 * (1 - 0.5 * t), cap: 'none', paint: t => m.flex(L * 0.12, t, a / TAU).skin(0.6, 0.5).ink(lerp3(pal.throat, lerp3(pal.thread, pal.glow2, 0.5), smooth(0.3, 1, t)), 0.5 + 0.5 * t).glow(pal.glow2, t ** 4 * 0.7 * lit) })
    m.flex(L * 0.12, 1, a / TAU); turned(m, pts[7], norm(sub(pts[7], pts[6])), R * 0.012, PROFILES.ball, { sides: 4, paint: () => m.ink(pal.glow2, 0.9).glow(pal.glow2, 0.8 * lit) })
  })
  // Embers rising off the head, each still held up on a glowing hair from the furnace, so none is loose in the air.
  for (let i = 0; i < o.embers; i++) {
    const t = (i + rng.next()) / o.embers, side = mul(add(mul(f.x, rng.range(-1, 1)), add(mul(f.z, rng.range(-1, 1)), mul(ctx.drift, t * 1.5))), R * (0.2 + t * 0.8)), p = add(c, add(mul(f.y, L0 * (1.2 + t * 2.4)), side))
    const amp = R * (0.3 + t), ph = rng.next(), b = add(c, add(mul(f.y, rd * 0.4), mul(side, rd * 0.5 / (R * 1.5)))), mid = add(lerp3(b, p, 0.55), mul(f.y, L0 * 0.4)), hair = Array.from({ length: 13 }, (_, j) => { const u = j / 12; return lerp3(lerp3(b, mid, u), lerp3(mid, p, u), u) })
    hold(m, f.o, f.y); tube(m, hair, { sides: 3, radius: u => R * 0.006 * (1 - 0.5 * u), cap: 'none', paint: u => m.flex(amp, u, ph).skin(0.6, 0.5).ink(lerp3(pal.thread, pal.glow2, u), 0.7 + 0.3 * u).glow(pal.glow2, u ** 6 * 0.6 * lit) })
    m.flex(amp, 1, ph); turned(m, mad(p, norm(sub(p, hair[11])), -R * 0.01), norm(sub(p, hair[11])), R * 0.03 * (1.2 - t * 0.6), PROFILES.ball, { sides: 5, paint: () => m.skin(0.2, 0.6).ink(pal.glow2, 1).glow(pal.glow2, lit) }); rng.dir()
  }
  m.at()
}

/** Small flowers poking out between the bracts of a bromeliad spike. */
function spikeFlorets(ctx, m, f, R, o, prof) {
  const { pal } = ctx, lit = ctx.lit, n = ctx.count(Math.round(o.n * 0.4))
  for (let i = 0; i < n; i++) {
    const k = 0.15 + 0.8 * i / n, a = i * GOLDEN * 2 + 1.3, [r, h] = prof(k), fr = around(f, a, 0.8, r * 1.05, h), L = R * 0.28
    tube(hold(m, f.o, f.y), [fr.o, mad(fr.o, fr.y, L * 0.6), mad(fr.o, fr.y, L)], { sides: 5, radius: t => R * 0.025 * (1 - 0.3 * t), cap: 'none', paint: t => m.flex(L * 0.1, t, a / TAU).skin(0.6, 0.5).ink(lerp3(pal.rim, pal.tip, t), 0.7 + 0.3 * t).glow() })
    m.flex(L * 0.1, 1, a / TAU); turned(m, mad(fr.o, fr.y, L), fr.y, R * 0.04, [[0.5, 0], [1, 0.6], [1.2, 1.2], [0.9, 1.5], [0, 1.3]], { sides: 6, section: t => 1 + 0.25 * Math.cos(t * 3), paint: v => m.ink(lerp3(pal.tip, pal.glow2, v), 0.8).glow(pal.glow2, v * 0.6 * lit) })
  }
  m.at()
}

ORGANS.crownfire = (ctx, m, f, R) => fireHead(ctx, m, f, R * 0.7, ctx.once('crownfire', rng => fireOptions(rng, ctx, { plan: rng.chance(0.6) ? 'protea' : 'artichoke' })))
