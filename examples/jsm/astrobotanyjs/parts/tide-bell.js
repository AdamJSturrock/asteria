// Veil bells: a glassy bell on a soft stalk, frilled oral veils pouring out of it, long marginal threads.
// Hung from an arched stalk it is a lantern; held up, a goblet whose rim carries tufts of knobbed tentacles.
import { add, clamp, cross, dirToLocal, frame, mad, mix, mul, norm, perp, rotate, smooth, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { fbm, noise } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { limbTube, STEMS } from './stems.js'
import { ORGANS } from './organs.js'
import { DRIFT, floorOf, headScale, mixc, out, pathLimb, ribbon, shade, streamPath, UP } from './tide-kit.js'

export const BELL_PLANS = { lantern: 3, goblet: 2.4, chandelier: 1.8, cluster: 1.8 }
export const bellOptions = (rng, g = {}, plan = rng.weighted(BELL_PLANS)) => ({
  plan, depth: rng.range(0.55, 1.05), lappets: rng.pick([8, 8, 12, 16, 16, 24]), lapDepth: rng.range(0.04, 0.14), veils: rng.int(4, 7), veilLength: (g.tendrilLength ?? 1.5) * rng.range(1.6, 3), veilWidth: rng.range(0.2, 0.34),
  frill: rng.range(0.7, 1.2), folds: rng.range(4, 8), threads: Math.round((g.tendrils ?? 24) * rng.range(0.8, 1.4)), threadLength: (g.tendrilLength ?? 1.5) * rng.range(1.8, 3.4), canals: rng.pick([4, 8, 8, 16]), gonads: rng.chance(0.7), tufts: rng.int(6, 10),
  knob: rng.range(0.035, 0.06),
})

/** Stalks after their plan; each tip carries R, the bell radius, and points the way the bell opens. */
FORMS.veil = (rng, g) => {
  const H = g.height, o = g.bell ?? bellOptions(rng.fork('bell'), g), G = new Grower(rng), k = g.k ?? (n => n), r0 = H * (g.girth ?? 0.014)
  const stalk = (foot, d, L, r, R, goal, pull, ease, from) => {
    const pts = streamPath(foot, d, L, { steps: k(20, 10), goal, pull, ease, wob: 0.12 * (g.wander ?? 0.4), freq: 3, q: rng.range(0, 9) })
    const l = pathLimb(G, pts, u => r * (from ? mix(1, 0.7, u) : (1 + 0.8 * Math.exp(-u * 25)) * mix(1, 0.65, u)), { from, depth: from ? 1 : 0 }); G.tips[G.tips.length - 1].R = R; return l
  }
  const hang = norm(add(mul(DRIFT, 0.5), [0, -1, 0]))
  if (o.plan === 'lantern') {
    const n = rng.chance(0.35) ? 2 : 1
    for (let i = 0; i < n; i++) { const a = rng.range(0, TAU), s = i ? rng.range(0.6, 0.8) : 1; stalk([Math.cos(a) * H * 0.04 * i, 0, Math.sin(a) * H * 0.04 * i], out(a + Math.PI, 0.2), H * 1.05 * s, r0, H * 0.12 * s, hang, 7, -0.3) }
  } else if (o.plan === 'chandelier') {
    const main = stalk([0, 0, 0], UP, H * 0.75, r0 * 1.3, 0, UP, 0.5, 0), n = rng.int(3, 6)
    G.tips.pop()
    for (let i = 0; i < n; i++) { const q = G.at(main, mix(0.55, 1, (i + 0.5) / n)), a = i * 2.39996 + rng.range(-0.3, 0.3); stalk(q.p, out(a, 1.1), H * rng.range(0.25, 0.4), q.r * 0.6, H * rng.range(0.06, 0.08), hang, 3, 0, q) }
  } else {
    const n = o.plan === 'cluster' ? rng.int(3, 6) : rng.int(1, 2)
    for (let i = 0; i < n; i++) { const a = i * 2.39996 + rng.range(-0.3, 0.3), dd = i ? H * rng.range(0.05, 0.14) : 0, s = i ? rng.range(0.45, 0.85) : 1; stalk([Math.cos(a) * dd, 0, Math.sin(a) * dd], out(a, i ? rng.range(0.15, 0.45) : 0.05), H * 0.6 * s, r0, H * 0.13 * mix(0.7, 1, s), norm(add(UP, mul(DRIFT, 0.3))), 0.8, 0) }
  }
  const sk = G.done(); return Object.assign(sk, { plan: o.plan })
}

/** A soft stalk, ringed and glassy, with a faint glowing core. */
STEMS.jelly = (ctx, m, sk) => {
  const { pal, rng } = ctx, rings = rng.range(30, 70)
  m.skin(0.85, 0.85, 0.15)
  for (const l of sk.limbs) limbTube(ctx, m, l, { sides: 12, dense: 3, swell: (t, T) => 1 + 0.06 * Math.sin(T * rings) ** 2, color: (t, T) => mixc(pal.stemAt(T), pal.thread, 0.25 + 0.25 * T), glow: (t, T) => [pal.glow, 0.12 * ctx.lit * Math.sin(T * rings) ** 8] })
}

/** The bell and all that pours from it. f grows along the way the bell opens; R is its radius. */
export function veilBell(ctx, m, f, R, tip, o) {
  const { rng, pal } = ctx, lit = ctx.lit, up = dirToLocal(f, UP), drift = dirToLocal(f, DRIFT), cup = o.plan === 'goblet' || o.plan === 'cluster', c = clamp((tip?.r ?? R * 0.1) / R, 0.05, 0.4), D = o.depth, k = o.lappets, ph = rng.range(0, 1)
  // Outer face from the stalk to the margin, then back up the inner face to the manubrium.
  const outer = s => cup ? [c + (1 - c) * s ** 1.5, D * 1.2 * s ** 0.8 - 0.05] : [Math.sin(s * Math.PI / 2) ** 0.75 * (1 - c) + c * (1 - s), D * (1 - Math.cos(s * Math.PI / 2) ** 1.3) - 0.05]
  const lap = (a, s) => smooth(0.8, 1, s) * (1 - Math.abs(Math.cos(a * k / 2))) ** 1.5
  const at = (a, s, inner) => { let [r, h] = outer(s); if (inner) { r = r * 0.9 - 0.02; h += 0.06 + 0.08 * (1 - s) } r *= 1 + 0.03 * Math.cos(a * k); h += o.lapDepth * lap(a, s); return [Math.cos(a) * r, h, Math.sin(a) * r] }
  const hs = headScale(ctx, R, o.own), floor = floorOf(f, R), P = ctx.k(16 * Math.sqrt(hs), 5), rows = []
  for (let i = 0; i <= P; i++) rows.push({ s: i / P, inner: false })
  for (let i = 0; i <= 3; i++) { const b = i / 3 * Math.PI; rows.push({ s: 1, lip: b }) }
  for (let i = P; i >= 0; i--) rows.push({ s: Math.max(0.12, i / P), inner: true })
  m.at(f, R).flex(0)
  surface(m, ctx.k(64, 24), rows.length - 1, (u, v) => {
    const q = rows[Math.round(v * (rows.length - 1))], a = u * TAU
    if (q.lip !== undefined) { const p0 = at(a, 1, false), p1 = at(a, 1, true), t = (1 - Math.cos(q.lip)) / 2, bulge = Math.sin(q.lip) * 0.035; return [mix(p0[0], p1[0], t) * (1 + bulge), mix(p0[1], p1[1], t) + bulge, mix(p0[2], p1[2], t) * (1 + bulge)] }
    return at(a, q.s, q.inner)
  }, { loop: true, paint: (u, v, p) => {
    const q = rows[Math.round(v * (rows.length - 1))], a = u * TAU, canal = Math.abs(Math.cos(a * o.canals / 2)) ** 30, s = q.s, gon = o.gonads ? smooth(0.35, 0.9, Math.cos(a * 2 + ph * TAU)) * Math.exp(-(((s - 0.42) / 0.1) ** 2)) : 0
    const glass = mixc(mixc(pal.discAt(0.35 + s * 0.5), pal.stemAt(0.8), 0.25 * (1 - s)), pal.rim, smooth(0.75, 1, s) * 0.5)
    m.skin(0.92, 0.95, 0.35).ink(shade(mixc(glass, pal.throat, gon * 0.7), 0.85 + 0.15 * canal), q.inner ? 0.65 : 0.9).glow(pal.glow, (canal * 0.35 + gon * 0.6 + (q.lip !== undefined ? 0.35 : 0)) * lit)
  } })
  // The manubrium: a fluted stalk hanging in the bell, from which the veils pour.
  const mouth = [0, D * 0.55, 0], down = [0, 1, 0]
  m.skin(0.8, 0.7)
  surface(m, ctx.sides(12), ctx.k(5, 3), (u, v) => { const a = u * TAU, r = 0.14 * (1 - v * 0.4) * (1 + 0.12 * Math.cos(a * 4)); return [Math.cos(a) * r, 0.05 + v * D * 0.5, Math.sin(a) * r] }, { loop: true, paint: (u, v) => m.ink(mixc(pal.throat, pal.disc, v), 0.6 + 0.3 * v).glow(pal.glow, v * 0.3 * lit) })
  const away = cup ? norm(add(mul(up, -0.9), mul(drift, 0.8))) : norm(add(add(down, mul(drift, 0.9)), mul(up, -0.3)))
  for (let i = 0, nv = Math.max(3, Math.round(o.veils * Math.sqrt(hs))); i < nv; i++) {
    const a = (i + 0.5) / o.veils * TAU + ph * TAU, rad = [Math.cos(a), 0, Math.sin(a)], L = o.veilLength * rng.range(0.7, 1.15) * (cup ? 0.55 : 1), W = o.veilWidth * rng.range(0.8, 1.2), q = rng.range(0, 9), freq = o.folds * L / 2
    const d0 = norm(add(down, mul(rad, cup ? 0.35 : 0.2))), pts = streamPath(add(mouth, mul(rad, 0.08)), d0, L, { steps: ctx.k(Math.round(Math.min(90, freq * 3)), 14), goal: away, pull: cup ? 5 : 1.8, ease: cup ? 0.15 : 0.2, wob: 0.15, freq: 3, q, floor }), amp = L * 0.45, vph = ph + i / o.veils * 0.5
    m.skin(0.88, 0.6, 0.15)
    ribbon(m, pts, { side: norm(cross(rad, down)), nu: ctx.k(8, 4), width: t => W * (0.4 + 0.6 * Math.sin(Math.PI * Math.min(1, t * 1.6 + 0.1)) ** 0.5) * (1 - 0.3 * t ** 2), twist: t => 1.5 * t * (i % 2 ? 1 : -1),
      shape: (s, t, w) => { const e = Math.abs(s); return [s * w * (1 - 0.15 * e * Math.sin(t * freq * TAU)), w * (0.35 * e * e + o.frill * 0.45 * e ** 1.6 * Math.sin(t * freq * TAU + q + s * 2))] },
      paint: (t, s) => m.flex(amp, t, vph).ink(mixc(pal.discAt(0.5 + 0.3 * t), pal.rim, smooth(0.6, 1, Math.abs(s)) * 0.7), 0.7 + 0.3 * Math.abs(s)).glow(pal.glow2, smooth(0.85, 1, Math.abs(s)) * (0.25 + 0.3 * t) * lit) })
  }
  // Margin: long threads streaming off a lantern; on a goblet, tufts of knobbed tentacles on short arms.
  if (cup) {
    for (let i = 0; i < o.tufts; i++) {
      const a = i / o.tufts * TAU + ph * TAU, base = at(a, 1, false), rad = [Math.cos(a), 0, Math.sin(a)], arm = streamPath(base, norm(add(rad, [0, 0.8, 0])), 0.28, { steps: 4, goal: norm(add(rad, [0, 0.4, 0])), pull: 1 }), e = arm[arm.length - 1], ap = ph + i / o.tufts
      tube(m, arm, { sides: ctx.sides(6), cap: 'none', radius: t => 0.05 * (1 - 0.3 * t), paint: t => m.flex(0.25, t * 0.3, ap).skin(0.85, 0.8).ink(mixc(pal.rim, pal.disc, t)).glow() })
      const n = ctx.count(rng.int(8, 14))
      for (let j = 0; j < n; j++) {
        const dd = norm(add(add(rad, mul(rng.dir(), 0.9)), [0, 0.6, 0])), L = rng.range(0.18, 0.32), pts = streamPath(e, dd, L, { steps: 4, goal: norm(add(up, mul(drift, 0.5))), pull: 1 }), end = pts[pts.length - 1]
        tube(m, pts, { sides: ctx.sides(4), cap: 'none', radius: t => 0.014 * (1 - 0.3 * t), paint: t => m.flex(0.25 + L * 0.5, 0.3 + 0.7 * t, ap).ink(pal.threadAt(0.5 + t * 0.5)).glow() })
        turned(m, end, norm(sub(end, pts[pts.length - 2])), o.knob, PROFILES.ball, { sides: ctx.sides(6), paint: v => m.ink(pal.tip).glow(pal.glow2, 0.8 * lit) })
      }
    }
  }
  const n = ctx.count((cup ? Math.round(o.threads * 0.4) : o.threads) * hs)
  for (let i = 0; i < n; i++) {
    const a = (i + rng.range(-0.3, 0.3)) / n * TAU, base = at(a, 1, false), rad = [Math.cos(a), 0, Math.sin(a)], L = o.threadLength * rng.range(0.55, 1.15) * (cup ? 0.5 : 1)
    const pts = streamPath(base, norm(add(rad, [0, 0.6, 0])), L, { steps: ctx.k(18, 7), goal: cup ? norm(add(mul(drift, 1), mul(up, 0.2))) : norm(add(away, mul(rad, 0.25))), pull: 2.2, wob: 0.2, freq: 5, q: rng.range(0, 9), floor })
    tube(m, pts, { sides: ctx.sides(4), cap: 'point', radius: t => 0.012 * (1.3 - t), paint: t => m.flex(L * 0.45, t, ph + a / TAU * 0.4).skin(0.7, 0.5).ink(pal.threadAt(t)).glow(pal.glow2, (t > 0.9 ? 0.6 : 0.05) * lit) })
  }
  m.at()
}

/** A hanging bell swings on its joint to face the floor, whatever angle its stalk ends at. */
ORGANS.veilbell = (ctx, m, f, R, tip) => {
  const o = ctx.once('bell', rng => bellOptions(rng, ctx.g)), cup = o.plan === 'goblet' || o.plan === 'cluster' || f.o[1] < R * 4
  veilBell(ctx, m, cup ? f : frame(f.o, norm(add(mul(f.y, 0.35), norm(add(mul(DRIFT, 0.35), [0, -1, 0]))))), R, tip, cup === (o.plan === 'goblet' || o.plan === 'cluster') ? o : { ...o, plan: 'goblet' })
}
