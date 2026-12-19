// Families of team between: half plant, half creature. A plant's job done with an animal's body.
import { defineFamily } from './registry.js'
import { stock } from '../grow.js'
import { add, clamp, cross, curve, dist, dot, frame, lerp, mad, mix, mul, norm, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { cells, fbm, noise } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { implicit } from '../core/implicit.js'
import { bough, ride } from '../parts/ride.js'
import { arm } from '../parts/arms.js'
import { ball, blob, embryo } from '../parts/swell.js'
import { crown, crownOptions } from '../parts/crown.js'
import { leaf, leafShape } from '../parts/leaves.js'
import { anchored, at, centre, dots, hold, sac, sided, together, veil } from '../parts/between.js'
import { clamwort, frillback, starcreep } from '../parts/between-sea.js'
import { flocktree, lurewort } from '../parts/between-air.js'

const foot = (p, r) => ({ limbs: [{ nodes: [{ p, r, t: 0, flex: 0, phase: 0 }, { p: add(p, [0, r, 0]), r, t: 0.1, flex: 0.1, phase: 0 }], depth: 0 }], tips: [] })
const UP = [0, 1, 0]
// Small turned parts with a closed foot sunk into what they stand on, so no open ring shows where the surface curves away.
const SUNK = Object.fromEntries(Object.entries(PROFILES).map(([k, p]) => [k, [[0, -0.45], [p[0][0], -0.35], ...p]]))

defineFamily({
  id: 'ribvault', poster: 11, name: 'Ribvaults', habitat: 'between', echo: 'whale falls and the ribs of a boat', about: 'A rib cage grown from a seed. It lies on its keel, breathes through every rib at once, and keeps something alive in a clear sac hung from its roof.',
  height: [1.2, 6], skins: { plain: 4, mottled: 2, marbled: 2 }, roots: { web: 3, sprawl: 1, none: 1 }, nouns: ['vault', 'cage', 'keel', 'hull', 'chapel', 'cradle'],
  genes: { arms: [5, 10, 7, 'Rib pairs', 'shape'], long: [0.7, 1.4, 1, 'Keel length', 'shape'], meet: [0, 1, 0.6, 'Closed roof', 'shape'], veil: [0, 1, 0.5, 'Membrane', 'shape'], girth: [0.024, 0.04, 0.032, 'Rib width', 'shape'], breath: [0.45, 0.9], beat: [0, 0], throb: [0, 0], wave: [0, 0], ring: [0, 0], run: [0.4, 1], signal: [0.12, 0.3], train: [1, 3], restless: [0, 0.3] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, n = Math.round(g.arms), kind = ctx.once('kind', r => r.pick(['vault', 'tunnel', 'basket', 'interlace', 'vault']))
    const P = { vault: { K: 0.4, top: 0.94, fall: 0.5, wide: 0.27, low: 0.34, lean: 0.25, arch: 0.5 }, tunnel: { K: 0.6, top: 0.78, fall: 0.16, wide: 0.3, low: 0.48, lean: 0.06, arch: 0.3 }, basket: { K: 0.2, top: 0.9, fall: 0.2, wide: 0.36, low: 0.42, lean: 0.9, arch: 0 }, interlace: { K: 0.4, top: 0.92, fall: 0.4, wide: 0.25, low: 0.3, lean: 0.18, arch: 0.2 } }[kind]
    const K = H * P.K * g.long, kr = H * g.girth * 1.3, ky = kr * 0.72, bend = rng.range(-0.3, 0.3), a0 = rng.range(0, TAU), ca = Math.cos(a0), sa = Math.sin(a0), wide = rng.range(0.85, 1.15), seed = rng.range(0, 99), lop = rng.range(-0.14, 0.14), arch = P.arch * rng.next(), clearVeil = rng.chance(0.5)
    const rot = p => [p[0] * ca - p[2] * sa, p[1], p[0] * sa + p[2] * ca]
    const keel = x => rot([x * K, ky + arch * K * 0.22 * Math.max(0, 1 - x * x) + Math.max(0, x - 1) ** 1.6 * K * 0.8 - Math.max(0, -1 - x) * kr * 5, bend * K * (x * x - 0.33)])
    const mid = keel(0), T = norm(rot([1, 0, 0])), span = 0.76, dx = span * 2 / Math.max(1, n - 1), wR = Math.min(H * g.girth, dx * K * 0.55), NA = ctx.k(32, 12), NC = ctx.k(12, 5)
    const tt = (kind === 'interlace' ? 0.6 : mix(0.38, 0.48, g.meet)) * Math.PI
    anchored(m, () => stock.roots(ctx, m, foot([mid[0], 0, mid[2]], K * 0.45)), H * 0.003)
    // It breathes through every rib at once, but its frame stays where it lies: keel and ribs swell ring by ring, the swell climbing each
    // rib, the skin between two ribs billows out between them, and the sac swells about its middle. Nothing slides over the ground.
    {
      m.at()
      // The keel: a knuckled spine on the ground, one end diving into the soil, the other flicked up.
      const NK = ctx.k(70, 26), kp = Array.from({ length: NK + 1 }, (_, j) => keel(mix(-1.16, 1.3, j / NK))), kc = centre(kp), knob = x => (0.5 + 0.5 * Math.cos((x + span) / dx * TAU)) ** 6
      tube(m, kp, { keepRoot: true, sides: ctx.sides(14), flat: 0.8, cap: 'point', radius: t => { const x = mix(-1.16, 1.3, t); return kr * (x < -1 ? 1 - (-1 - x) / 0.16 * 0.8 : x > 1 ? 1 - (x - 1) / 0.3 * 0.75 : 1) * (1 + 0.3 * knob(x)) }, paint: (t, a, p) => { const x = mix(-1.16, 1.3, t), k = knob(x); m.root(kc(t), T, false).bind(0, 0.3).flex(0).skin(0.3, 0.55).ink(ctx.mark(pal.stemAt(0.06 + 0.22 * k + 0.1 * t), p, t), ctx.ground(p)).glow(pal.glow, (1 - smooth(0, 0.25, k)) * smooth(-0.95, -0.7, x) * (1 - smooth(0.7, 0.95, x)) * 0.55 * ctx.lit) } })
      const ribs = []
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
        const x = -span + i * dx + (kind === 'interlace' && s > 0 ? dx * 0.5 : 0), q = x / span, o = keel(x), Tx = norm(sub(keel(x + 0.01), keel(x - 0.01))), S = mul(norm(cross(Tx, UP)), s), U = norm(add(UP, mul(Tx, q * P.lean)))
        const top = (H * P.top - arch * K * 0.22) * (1 - P.fall * q * q) * (1 + lop * s) * rng.range(0.95, 1.04), Wd = H * P.wide * wide * (1 - 0.25 * q * q), c = kr * 0.8, Hb = (top - ky) * P.low, Ht = top - ky - Hb, Lc = Wd * rng.range(0.28, 0.5), gap = kind === 'interlace' ? 0 : Lc * 0.42 + H * 0.012, p2 = []
        for (let j = 0; j <= NA; j++) { const th = -Math.PI / 2 + (tt + Math.PI / 2) * j / NA; p2.push([c + Wd * Math.cos(th) + gap * smooth(-0.3, Math.PI / 2, th), Hb + (th < 0 ? Hb : Ht) * Math.sin(th)]) }
        // The tip rolls down into the cage, tighter and tighter.
        let [px, py] = p2[NA], d = [p2[NA][0] - p2[NA - 1][0], p2[NA][1] - p2[NA - 1][1]], turn = rng.range(1.8, 3.4); const l = Math.hypot(...d); d = [d[0] / l, d[1] / l]
        for (let j = 1; j <= NC; j++) { const f = j / NC, a = turn / NC * (0.4 + 1.2 * f), e = [d[0] * Math.cos(a) - d[1] * Math.sin(a), d[0] * Math.sin(a) + d[1] * Math.cos(a)]; d = e; px += d[0] * Lc / NC * (1.25 - f * 0.6); py += d[1] * Lc / NC * (1.25 - f * 0.6); p2.push([px, py]) }
        const pts = p2.map(([u, v]) => add(o, add(mul(S, u), mul(U, v)))), inw = p2.map((_, j) => { const a = p2[Math.max(0, j - 1)], b = p2[Math.min(p2.length - 1, j + 1)], tx = b[0] - a[0], ty = b[1] - a[1], k = Math.hypot(tx, ty) || 1; return norm(add(mul(S, -ty / k), mul(U, tx / k))) })
        const rib = { pts, inw, s, i, x, U }, mid = centre(pts); ribs.push(rib)
        const N = pts.length - 1
        // The rib starts closed inside the keel and flares out of it.
        tube(m, sided(pts, Tx), { keepRoot: true, sides: ctx.sides(12), flat: 0.42, cap: 'round', section: a => 1 + 0.4 * Math.abs(Math.sin(a)) ** 14, radius: t => wR * (1.15 - 0.72 * t) * (1 + 0.9 * Math.exp(-t * 14) + 0.25 * Math.exp(-((t - 0.07) ** 2) * 2500)) * (1 + 0.05 * Math.sin(t * 55 + i)) * smooth(0, 0.04, t) ** 0.4, paint: (t, a, p, nn) => { const inner = dot(nn, inw[Math.round(t * N)]); m.root(mid(t), U, false).bind(t * 0.3, 0.3).flex(H * 0.02, t, 0.3).skin(0.3, 0.6).ink(ctx.mark(pal.stemAt(0.14 + t * 0.84), p, t), ctx.ground(p) * (0.75 + 0.25 * inner)).glow(pal.glow, smooth(0.35, 0.85, inner) * dots(t, 7, 6) * smooth(0.05, 0.2, t) * 0.9 * ctx.lit) } })
        const e = pts[N], ed = norm(sub(e, pts[N - 1]))
        m.flex(H * 0.02, 1, 0.3); turned(m, mad(e, ed, -wR * 0.3), ed, wR * 0.42, PROFILES.ball, { sides: ctx.sides(8), paint: v => m.skin(0.7, 0.9).ink(pal.nubAt(0.5 + v * 0.5)).glow(pal.glow2, 0.9 * ctx.lit) })
        // Studs along the back of each rib, thinning out towards the tip.
        for (let j = 3; j < NA; j += 3) { if (!rng.chance(0.75 - j / NA * 0.5)) continue; const out = mul(inw[j], -1), k = wR * rng.range(0.28, 0.45) * (1.1 - j / NA * 0.5); m.flex(H * 0.02, j / N, 0.3); turned(m, mad(pts[j], out, wR * 0.12), norm(add(out, mul(U, 0.3))), k, SUNK.nub, { sides: 5, paint: v => m.skin(0.4, 0.6).ink(pal.nubAt(v * 0.8), 0.6 + 0.4 * v).glow(pal.glow2, v ** 3 * 0.3 * ctx.lit) }) }
        // A spine on the keel at each rib root.
        if (s > 0 || kind === 'interlace') { m.flex(0); turned(m, add(o, [0, kr * 0.6, 0]), norm(add(UP, mul(Tx, -0.35))), kr * 0.42, [[0, -0.5], [0.9, -0.4], [0.9, 0.3], [0.7, 1.1], [0.45, 2.1], [0.25, 2.9], [0, 3.5]], { sides: 6, paint: v => m.skin(0.3, 0.5).ink(pal.stemAt(0.2 + v * 0.5), 0.7 + 0.3 * v).glow() }) }
      }
      // Skin stretched part of the way up between neighbouring ribs.
      for (const s of [-1, 1]) {
        const side = ribs.filter(r => r.s === s)
        for (let i = 0; i + 1 < side.length; i++) {
          if (!rng.chance(0.3 + g.veil * 0.65)) continue
          const A = side[i], B = side[i + 1], to = Math.min(NA - 1, NA * mix(0.3, 0.92, g.veil) * rng.range(0.75, 1.15)), vs = rng.range(2.5, 4.5), sd = seed + i * 3 + s
          veil(m, A.pts, B.pts, { glass: clearVeil, from: 1.2, to, sag: NA * 0.12, nu: ctx.k(9, 5), nv: ctx.k(16, 7), seed: sd, bulge: (u, v, f) => mul(lerp(at(A.inw, f), at(B.inw, f), u), H * 0.014 * Math.sin(Math.PI * u)), paint: (u, v, f, p) => { const vein = Math.abs(Math.sin((u * vs + 0.3 * fbm(u * 3 + sd, v * 4, 0, 2)) * Math.PI)) ** 26, edge = smooth(0.82, 1, v), c = pal.discAt(clamp(0.25 + v * 0.55 + vein * 0.2)); m.root(add(p, mul(lerp(at(A.inw, f), at(B.inw, f), u), H * 0.07 * Math.sin(Math.PI * u))), UP, false).bind(f / (NA + NC) * 0.3, 0.3).flex(H * 0.02, f / (NA + NC), 0.3).skin(0.93 - vein * 0.4, 0.55, 0.15).ink(ctx.mark(c, p, 0.5), 0.6 + 0.4 * v).glow(pal.glow, clamp(vein * 0.4 + edge * 0.55) * ctx.lit) } })
        }
      }
      // The sac: hung on cords from the middle of the roof, swinging as one thing with what lives inside.
      const midR = ribs.filter(r => Math.abs(r.x) <= dx * 0.8 + 1e-6), att = midR.map(r => at(r.pts, NA - 2.5 - rng.range(0, 3)))
      if (!att.length) return
      const R = att.reduce((s, p) => add(s, mul(p, 1 / att.length)), [0, 0, 0]), roof = R[1] - ky, rs = Math.min(H * P.wide * wide * 0.5, roof * 0.22) * rng.range(0.85, 1.1), cy = ky + kr * 1.2 + rs * 1.4 + Math.max(0, roof - kr * 1.2 - rs * 3) * rng.range(0.15, 0.45), C = [R[0], cy, R[2]]
      ride(m, p => { const d = clamp((R[1] - p[1]) / Math.max(1e-6, R[1] - cy + rs)); return [H * 0.035 * d, d, 0.55] }, () => {
        let neck
        hold(m, C, UP, () => { embryo(ctx, m, C, rs * 0.78, rng.range(0.35, 1), rng.next()); m.at(); neck = sac(ctx, m, C, rs, norm(add(UP, mul(rng.dir(), 0.12))), { seed, tall: rng.range(1.05, 1.4) }) }, 0)
        // Each cord stretches from a point on its rib to the swelling sac.
        att.forEach(A => { const B = add(neck, mul(norm(sub(A, neck)), rs * 0.08)), sagD = dist(A, B) * 0.08; tube(m, Array.from({ length: 10 }, (_, j) => add(lerp(A, B, j / 9), [0, -sagD * Math.sin(Math.PI * j / 9), 0])), { keepRoot: true, sides: ctx.sides(5), cap: 'none', radius: t => Math.max(H * 0.0025, kr * 0.09) * (1 + 0.6 * smooth(0.8, 1, t)), paint: t => m.root(lerp(A, C, t), UP, false).bind(0, 0.3).skin(0.6, 0.6).ink(pal.threadAt(0.2 + t * 0.6)).glow(pal.glow, 0.25 * ctx.lit) }) })
        hold(m, C, UP, () => { for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + seed, p0 = add(C, [Math.cos(a) * rs * 0.3, -rs * 0.94, Math.sin(a) * rs * 0.3]), L = Math.min(cy - rs - H * 0.02, rs * rng.range(0.6, 1.2)); if (L < rs * 0.2) continue; const pts = Array.from({ length: 8 }, (_, j) => add(p0, [Math.cos(a) * L * 0.15 * j / 7, -L * j / 7, Math.sin(a) * L * 0.15 * j / 7])); tube(m, pts, { keepRoot: true, sides: 5, radius: t => rs * 0.025 * (1.2 - t * 0.6), paint: t => m.skin(0.7, 0.6).ink(pal.threadAt(t)).glow(pal.glow, t * 0.3 * ctx.lit) }); turned(m, pts[7], [0, -1, 0], rs * 0.06, PROFILES.drop, { sides: 7, paint: () => m.skin(0.8, 1).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) }) } }, 0)
      })
    }
    m.at()
  },
})

defineFamily({
  id: 'backbone', poster: 25, name: 'Backbones', habitat: 'between', echo: 'tree ferns and the spine of a snake', about: 'A column of vertebrae that rises, arches over and coils its tail. Each bone is a fluted drum with three spurs and a pair of fronds for ribs; the discs between them glow, and a swallow runs down it like a wave.',
  height: [1, 5], skins: { plain: 4, mottled: 2, marbled: 2 }, roots: { web: 3, none: 1 }, nouns: ['spine', 'column', 'serpent', 'chord', 'ladder', 'vertebra'],
  genes: { girth: [0.035, 0.06, 0.045, 'Bone width', 'shape'], arms: [1, 1.7, 1, 'Columns', 'shape'], curl: [0.6, 1.4, 1, 'Tail coil', 'shape'], coverLength: [0.7, 1.4], spur: [0.6, 1.5, 1, 'Spurs', 'shape'], breath: [0.4, 0.9], beat: [0.2, 0.5], tempo: [0.2, 0.5], throb: [0, 0], restless: [0.4, 1.2], run: [0.5, 1], signal: [0.2, 0.6], train: [1.5, 4], wave: [0, 0], ring: [0, 0] },
  build(ctx, m) {
    const { rng, g, height: H } = ctx, kind = ctx.once('kind', r => r.pick(['arch', 'swan', 'hook', 'arch', 'lean'])), frond = ctx.once('frond', r => r.pick(['comb', 'strap', 'comb', 'fan'])), a0 = rng.range(0, TAU), X = [Math.cos(a0), 0, Math.sin(a0)]
    anchored(m, () => stock.roots(ctx, m, foot([0, 0, 0], H * g.girth * 1.6)), H * 0.003)
    column(ctx.fork('col0'), m, [0, 0, 0], a0, H, kind, frond)
    if (Math.round(g.arms) > 1) { const s = rng.range(0.62, 0.8); column(ctx.fork('col1'), m, mul(X, H * rng.range(0.8, 1)), a0 + Math.PI + rng.range(-0.5, 0.5), H * s, kind === 'lean' ? 'arch' : kind, frond) }
    m.at()
  },
})
const SPINES = { arch: [[0, 0.02], [0.01, 0.3], [0.08, 0.62], [0.3, 0.9], [0.6, 0.88], [0.8, 0.62], [0.86, 0.38]], swan: [[0, 0.02], [0.1, 0.22], [0.2, 0.42], [0.1, 0.64], [-0.04, 0.82], [0.06, 1], [0.26, 1.02], [0.36, 0.86]], hook: [[0, 0.02], [0.02, 0.4], [0.1, 0.78], [0.28, 0.98], [0.48, 0.96], [0.6, 0.76], [0.62, 0.52]], lean: [[0, 0.02], [0.06, 0.25], [0.2, 0.5], [0.38, 0.7], [0.6, 0.8], [0.82, 0.78], [0.98, 0.66]] }
/** One column of vertebrae standing at `base`, arching towards angle a. */
function column(ctx, m, base, a, H, kind, frondKind) {
  const { rng, g, pal } = ctx, X = [Math.cos(a), 0, Math.sin(a)], Z = [-Math.sin(a), 0, Math.cos(a)], r0 = H * g.girth, wob = rng.range(0, 9), fl = rng.int(9, 16), gapK = rng.range(1.5, 1.95)
  const main = curve(SPINES[kind].map(([x, y], i) => i ? [x + rng.range(-0.04, 0.04), y * rng.range(0.92, 1.05)] : [x, y]), ctx.k(110, 44)).map(([x, y]) => [x * H, Math.max(r0 * 0.5, y * H)])
  // The tail rolls up into a coil, turning faster as it thins; it rolls the other way if it would touch the ground.
  const coil = sign => { const n = ctx.k(56, 22), Lc = H * 0.34 * g.curl, turn = mix(2.2, 4.4, rng.next()) * g.curl, out = []; let [x, y] = main[main.length - 1], [px, py] = main[main.length - 2], d = [x - px, y - py]; const l = Math.hypot(...d); d = [d[0] / l, d[1] / l]; for (let j = 1; j <= n; j++) { const f = j / n, e = turn / n * (0.3 + 1.6 * f) * sign; d = [d[0] * Math.cos(e) - d[1] * Math.sin(e), d[0] * Math.sin(e) + d[1] * Math.cos(e)]; x += d[0] * Lc / n * (1.35 - f * 0.9); y += d[1] * Lc / n * (1.35 - f * 0.9); out.push([x, y]) } return out }
  let tail = coil(rng.sign()); if (Math.min(...tail.map(p => p[1])) < r0 * 0.6) tail = coil(-Math.sign(tail[tail.length - 1][0] - main[main.length - 1][0]) || 1); if (Math.min(...tail.map(p => p[1])) < r0 * 0.6) { const lo = Math.min(...tail.map(p => p[1])); tail = tail.map(([x, y]) => [x, y + (r0 * 0.6 - lo) * smooth(0, 0.3, (y - lo) / H + 0.01)]) }
  const pts = [...main, ...tail].map(([x, y]) => add(base, add(mul(X, x), add([0, y, 0], mul(Z, H * 0.05 * Math.sin(x / H * 4 + wob) * smooth(0, H * 0.3, y)))))), cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i], pts[i - 1]))
  const Lt = cum[cum.length - 1], R = s => r0 * (1 - 0.84 * clamp(s / Lt) ** 1.1)
  let j = 0; const atS = s => { while (j < pts.length - 2 && cum[j + 1] < s) j++; const u = clamp((s - cum[j]) / (cum[j + 1] - cum[j] || 1)); return { p: lerp(pts[j], pts[j + 1], u), T: norm(sub(pts[Math.min(pts.length - 1, j + 2)], pts[Math.max(0, j - 1)])) } }
  const V = []; for (let s = r0 * 0.4; s < Lt - R(s) * 0.5;) { const r = R(s), sp = r * gapK * 0.92, q = atS(s + sp * 0.5), t = (s + sp * 0.5) / Lt, S = norm(sub(Z, mul(q.T, dot(q.T, Z)))); V.push({ c: q.p, T: q.T, S, D: cross(S, q.T), r, Ld: sp * 0.64, t, f: t * 0.95, ph: t * 0.6, A: H * 0.07 * t }); s += sp }
  const set = (v, along = v.t, extra = 0) => m.bind(v.f, v.ph).flex(v.A + extra, Math.min(1, along), v.ph)
  m.at()
  // Feet: knuckled toes that grip the ground round the first bone.
  const v0 = V[0]
  for (let i = 0, n = rng.int(4, 6); i < n; i++) { const b = i / n * TAU + rng.range(-0.3, 0.3), o = add(mul(X, Math.cos(b)), mul(Z, Math.sin(b))), l = r0 * rng.range(2.2, 3.2), q = curve([add(base, add(mul(o, r0 * 0.5), [0, r0 * 0.9, 0])), add(base, add(mul(o, l * 0.55), [0, r0 * 0.75, 0])), add(base, add(mul(o, l), [0, 0, 0]))], ctx.k(14, 7)); const qc = centre(q); tube(m, q, { keepRoot: true, sides: ctx.sides(9), cap: 'point', radius: t => r0 * 0.36 * (1 - t * 0.7) * knuckleAt(t, 3), paint: (t, a2, p) => m.root(qc(t), UP, false).bind(0, 0).flex(0).skin(0.3, 0.5).ink(ctx.mark(pal.stemAt(0.05 + t * 0.15), p, 0.05), ctx.ground(p)).glow(pal.glow, smooth(0.8, 1, t) * 0.5 * ctx.lit) }) }
  V.forEach((v, k) => {
    const { c, T, S, D, r, Ld, t } = v, prof = s => 0.82 + 0.2 * smooth(0, 0.16, s) * smooth(1, 0.84, s) + 0.05 * Math.sin(Math.PI * s) + 0.09 * (Math.exp(-((s - 0.13) ** 2) * 500) + Math.exp(-((s - 0.87) ** 2) * 500)), axis = s => add(c, mul(T, (s - 0.5) * Ld))
    // The drum: fluted, lipped at both ends, and closed by a flat end at each, so no gap shows round the disc between two drums.
    const end = v => { const s = mix(-0.12, 1.12, v); return [clamp(s), clamp((0.12 - Math.max(0, -s, s - 1)) / 0.12)] }
    surface(m, ctx.k(Math.max(24, fl * 3), 10), ctx.k(9, 5) + 4, (u, v) => { const [s, k] = end(v), b = u * TAU, rr = r * prof(s) * (1 - 0.08 * Math.abs(Math.cos(b * fl / 2)) ** 2) * Math.sqrt(k); return add(axis(s), add(mul(S, Math.cos(b) * rr), mul(D, Math.sin(b) * rr))) }, { loop: true, paint: (u, v, p) => { const [s] = end(v); const b = u * TAU, fz = Math.abs(Math.cos(b * fl / 2)) ** 2, lip = Math.exp(-((s - 0.13) ** 2) * 500) + Math.exp(-((s - 0.87) ** 2) * 500), back = Math.max(0, Math.sin(b)); const bone = pal.stemAt(clamp(0.3 + 0.6 * t)).map((q, i) => mix(q, pal.rim[i], 0.18 + lip * 0.45 + back * 0.12)); set(v); m.root(axis(s), T, false).skin(0.3, 0.6).ink(ctx.mark(bone.map(q => q * (1 - fz * 0.3)), p, t), ctx.ground(p) * (0.72 + 0.28 * back)).glow(pal.glow, back ** 6 * (1 - fz) * 0.25 * ctx.lit) } })
    // The disc to the next bone: a soft lit cushion, closed at both ends inside the drums.
    const w = V[k + 1]
    if (w) { const e1 = mad(c, T, Ld * 0.43), e2 = mad(w.c, w.T, -w.Ld * 0.43); tube(m, [e1, lerp(e1, e2, 0.5), e2], { keepRoot: true, sides: ctx.sides(14), cap: 'none', radius: s => mix(r, w.r, s) * 0.8 * (1 + 0.14 * Math.sin(Math.PI * s)) * clamp(Math.min(s, 1 - s) / 0.08) ** 0.5, paint: (s, b, p) => { m.bind(mix(v.f, w.f, s), mix(v.ph, w.ph, s)).flex(mix(v.A, w.A, s), mix(v.t, w.t, s), mix(v.ph, w.ph, s)).root(lerp(e1, e2, s), T, false).skin(0.85, 0.8, 0.25).ink(pal.discAt(0.05 + 0.35 * Math.sin(Math.PI * s))).glow(pal.glow, (0.45 + 0.5 * Math.sin(Math.PI * s)) * ctx.lit) } }) }
    // Three spurs: one up the back, two out to the sides, each with a lit knob. Each starts closed inside the drum.
    const spur = (o, dir, l, w0, flat) => { const q = curve([o, mad(o, dir, l * 0.55), add(mad(o, dir, l), mul(T, l * 0.22))], ctx.k(7, 4)); tube(m, sided(q, T), { keepRoot: true, sides: ctx.sides(8), flat, cap: 'round', radius: s => w0 * (1 - s * 0.7) * smooth(0, 0.12, s) ** 0.4, paint: (s, b, p) => { set(v); m.root(c, T, false).skin(0.3, 0.55).ink(ctx.mark(pal.stemAt(clamp(0.25 + 0.6 * t + s * 0.2)), p, t), 0.7 + 0.3 * s).glow() } }); const e = q[q.length - 1]; set(v); if (ctx.detail >= 0.5) turned(m, e, norm(sub(e, q[q.length - 2])), w0 * 0.5, PROFILES.ball, { sides: ctx.sides(7), paint: () => m.root(c, T, false).skin(0.7, 0.9).ink(pal.nubAt(0.7)).glow(pal.glow2, 0.85 * ctx.lit) }); return { e, d: norm(sub(e, q[q.length - 2])) } }
    spur(mad(c, D, r * 0.75), norm(add(D, mul(T, 0.4))), r * 1.5 * g.spur, r * 0.34, 0.35)
    const env = smooth(0.04, 0.16, t) * (1 - smooth(0.55, 0.75, t)), Lf = (k % 2 ? 0 : 1) * r * rng.range(4.2, 6.4) * g.coverLength * env
    for (const sg of [-1, 1]) {
      const sp = spur(mad(c, S, sg * r * 0.78), norm(add(mul(S, sg), add(mul(D, 0.3), mul(T, 0.15)))), r * 1.2 * g.spur, r * 0.27, 0.42)
      if (Lf > r * 1.3) fern(ctx, m, sp.e, norm(add(mul(S, sg), add(mul(D, 0.35), mul(T, 0.12)))), T, D, Lf, r * mix(1, 1.5, rng.next()), frondKind, v, sg, set)
    }
  })
  // A lit bud at the very end of the coil.
  const e = pts[pts.length - 1], last = V[V.length - 1] ?? { f: 1, ph: 0.6, A: H * 0.07, t: 1 }; set(last, 1); turned(m, e, norm(sub(e, pts[pts.length - 2])), R(Lt) * 1.4, PROFILES.drop, { sides: ctx.sides(9), paint: () => m.root(e, UP, false).skin(0.7, 0.9).ink(pal.tip).glow(pal.glow2, 0.95 * ctx.lit) })
}
const knuckleAt = (t, n) => 1 + 0.22 * Math.exp(-(((t * n) % 1 - 0.5) ** 2) * 50)
/** A frond for a rib: a rachis that arches out and wraps towards the belly, set with paired leaflets that sweep to its tip. */
function fern(ctx, m, p0, d0, T, D, L, W, kind, v, sg, set) {
  const { pal, rng } = ctx, N = ctx.k(16, 7), pts = [], goal = norm(add(mul(D, -1), [0, -0.35, 0])), n = ctx.count(kind === 'fan' ? 8 : 11) + 3; let p = p0, d = d0
  for (let i = 0; i <= N; i++) { pts.push(p); p = mad(p, d, L / N); d = steer(d, goal, 2.4 / N * (0.25 + 1.1 * i / N)) }
  const tan = f => { const i = Math.round(clamp(f) * N); return norm(sub(pts[Math.min(N, i + 1)], pts[Math.max(0, i - 1)])) }, along = s => v.t + 0.3 * s
  m.root(p0, d0, true); m.held = true
  tube(m, pts, { keepRoot: true, sides: ctx.sides(5), cap: 'point', radius: s => W * 0.07 * (1.2 - s), paint: s => { set(v, along(s), L * 0.25 * s); m.skin(0.5, 0.5).ink(pal.leafAt(0.15 + s * 0.4)).glow(pal.glow, 0.3 * ctx.lit) } })
  for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
    const f = mix(0.12, 0.97, i / (n - 1)), q = at(pts, f * N), tq = tan(f), w = norm(sub(T, mul(tq, dot(T, tq)))), nn = cross(tq, w), dir = norm(add(mul(w, side), add(mul(tq, kind === 'strap' ? 1.4 : 0.65), mul(nn, 0.12)))), y = cross(dir, nn)
    const len = L * (kind === 'fan' ? 0.42 : kind === 'strap' ? 0.3 : 0.26) * Math.sin(Math.PI * Math.min(1, 0.18 + f * 0.9)) ** 0.7, wid = len * (kind === 'fan' ? 0.42 : 0.2)
    surface(m, ctx.k(4, 2), ctx.k(6, 3), (u, s) => { const x = (u - 0.5) * 2, bw = wid * Math.sin(Math.PI * Math.min(1, 0.08 + s * 0.95)) ** (kind === 'fan' ? 0.4 : 0.8); return add(q, add(mul(dir, s * len), add(mul(y, x * bw * 0.5), mul(nn, -s * s * len * 0.18 + Math.abs(x) * bw * 0.12)))) }, {
      thin: true, paint: (u, s, pp) => { const x = Math.abs(u - 0.5) * 2; set(v, along(f) + 0.06 * s, L * 0.25 * f + len * 0.3 * s); m.skin(0.78, 0.5).ink(ctx.mark(pal.leafAt(clamp(0.25 + f * 0.45 + s * 0.25)), pp, v.t), 0.6 + 0.4 * s).glow(pal.glow, clamp((1 - smooth(0, 0.18, x)) * 0.45 + smooth(0.9, 1, s) * 0.5) * ctx.lit) },
    })
  }
  m.held = false
}

defineFamily({
  id: 'moult', poster: 23, name: 'Moults', habitat: 'between', echo: 'cicadas and their empty skins', about: 'It grows by shedding. Its old skins stand about it, clear, split down the back and rolled at the edges, each bigger than the last, while the newest, soft and lit, pulls itself out of the one it has just outgrown.',
  height: [0.5, 2.4], skins: { plain: 3, mottled: 2, spotted: 2 }, roots: { web: 2, none: 2 }, nouns: ['moult', 'slough', 'ghost', 'shell', 'cast', 'shed'],
  genes: { arms: [2, 5, 3, 'Old skins', 'shape'], spread: [0.4, 1, 0.7, 'Spread', 'shape'], split: [0.7, 1.4, 1, 'Split', 'shape'], curl: [0.6, 1.4], breath: [0.4, 0.9], beat: [0, 0], throb: [0, 0], wave: [0, 0], ring: [0, 0], run: [0.3, 0.8], signal: [0.15, 0.4], restless: [0.2, 0.7], veins: [0.4, 1] },
  build(ctx, m) {
    const { rng, g, height: H } = ctx, kind = ctx.once('kind', r => r.pick(['trail', 'ring', 'heap', 'stalk', 'trail', 'ring', 'heap'])), n = Math.round(g.arms), rings = rng.int(4, 8), fat = rng.range(0.22, 0.3), waist = rng.range(0, 0.25)
    const prof = v => fat * (Math.sin(Math.PI * (0.04 + 0.92 * v)) ** 0.6 * (1.15 - 0.55 * v) * (1 - waist * Math.exp(-((v - 0.35) ** 2) * 30)) + 0.04) * (1 - 0.1 * (1 - Math.abs(Math.sin(v * rings * Math.PI))) ** 5)
    const B = H * (kind === 'stalk' ? 0.34 : 0.52), a0 = rng.range(0, TAU), opt = { prof, curl: g.curl, split: 2.3 * g.split }
    let o = [0, 0, 0], Y = UP
    if (kind === 'stalk') { // a dead reed the skins climb, each a little higher and a little bigger, its foot gripping the reed
      const hs = H * 0.52, sr = H * 0.018, lean = rng.range(-0.1, 0.1), sp = Array.from({ length: 13 }, (_, i) => [Math.sin(i * 0.7 + a0) * H * 0.02 + lean * H * (i / 12) ** 2, hs * i / 12, Math.cos(i * 0.9 + a0) * H * 0.02])
      tube(m.at(), sp, { sides: ctx.sides(9), cap: 'round', radius: t => sr * (1.3 - t * 0.5) * knuckleAt(t, 5), paint: (t, a, p) => m.root(p, UP, false).bind(0, 0).flex(0).skin(0.05, 0.25).ink(ctx.mark(ctx.pal.stemAt(0.3 + t * 0.3).map(q => mix(q, 0.32, 0.55)), p, 0.1), ctx.ground(p)).glow() })
      for (let i = 0; i < n; i++) { const t = mix(0.06, 0.62, i / Math.max(1, n - 1)), s = mix(0.5, 0.85, i / Math.max(1, n - 1)), b = a0 + i * 2.4, out = [Math.cos(b), 0, Math.sin(b)], q = at(sp, t * 12), Yi = norm(add(UP, mul(out, 0.35))); husk(ctx, m, add(q, mul(out, sr * 0.5 + B * s * fat * 0.6)), Yi, mul(out, -1), B * s, { ...opt, seed: i, feet: 'cling' }) }
      o = add(sp[12], [0, -B * 0.1, 0]); Y = norm(add(UP, mul([Math.cos(a0 + 1), 0, Math.sin(a0 + 1)], 0.15)))
    } else {
      anchored(m, () => stock.roots(ctx, m, foot([0, 0, 0], B * fat * 0.8)), H * 0.003)
      const R0 = B * fat
      for (let i = 0; i < n; i++) {
        const s = mix(0.4, 0.84, n > 1 ? i / (n - 1) : 1), r = B * s * fat, rel = n - 1 - i; let p, b
        if (kind === 'trail') { const d = R0 * 1.7 + (rel + 0.6) * R0 * 2 * mix(1.1, 1.7, g.spread) * mix(1, 0.7, rel / n); b = a0 + rel * 0.45 * rng.range(0.6, 1.2); p = [Math.cos(b) * d, 0, Math.sin(b) * d] }
        else if (kind === 'ring') { b = a0 + i / n * TAU + rng.range(-0.2, 0.2); const d = R0 * mix(2.2, 3.2, g.spread); p = [Math.cos(b) * d, 0, Math.sin(b) * d] }
        else { b = a0 + i * 2.1 + rng.range(-0.4, 0.4); const d = R0 * rng.range(1.6, 2.6) * g.spread; p = [Math.cos(b) * d, 0, Math.sin(b) * d] }
        const out = [Math.cos(b), 0, Math.sin(b)], fall = kind === 'heap' ? rng.chance(0.55) : rng.chance(0.2), tilt = fall ? rng.range(1.1, 1.45) : rng.range(0, 0.3), side = [-out[2], 0, out[0]], lay = norm(add(mul(out, rng.range(-0.3, 1)), mul(side, rng.range(-1, 1))))
        husk(ctx, m, p, norm(add(mul(UP, Math.cos(tilt)), mul(lay, Math.sin(tilt)))), norm(add(mul(out, kind === 'ring' ? 1 : rng.range(-1, 1)), mul(side, rng.range(-1, 1)))), B * s, { ...opt, seed: i * 3.7, feet: !fall })
      }
    }
    // The newest: half out of the skin it has just split, leaning out through the split.
    const toward = [Math.cos(a0 + 2.3), 0, Math.sin(a0 + 2.3)], lastY = norm(add(Y, mul(toward, -0.12)))
    husk(ctx, m, o, lastY, toward, B * 0.86, { ...opt, split: opt.split * 1.25, seed: 9, feet: kind !== 'stalk', last: true })
    newest(ctx, m, add(o, mul(lastY, B * 0.16)), norm(add(Y, mul(toward, rng.range(0.25, 0.5)))), B, prof)
    m.at()
  },
})
/** An empty skin: clear, split from the top down to vs, the edges rolled outward into scrolls, a ragged hole where the head came out. */
function husk(ctx, m, o, Y, toward, B, { prof, split, curl, seed = 0, feet = true, last = false }) {
  const { pal, rng } = ctx, Z = norm(cross(toward, Y)), X = cross(Y, Z), E = 0.9, vs = rng.range(0.12, 0.32), top = rng.range(0.84, 0.92)
  const P = (u, v0, base) => {
    const v = v0 * (top - 0.07 * Math.abs(noise(u * 9 + seed, seed, 0.5))), sp = split * smooth(vs, Math.min(1, vs + 0.3), v), a0 = sp / 2, a1 = TAU - sp / 2, a = mix(a0, a1, u), e = Math.min(a - a0, a1 - a), R = B * prof(v) * (1 + 0.22 * smooth(top - 0.1, top, v)), k = smooth(0, 0.35, sp)
    let x = Math.cos(a) * R, z = Math.sin(a) * R
    if (e < E && k > 0) { const sd = a - a0 < a1 - a ? -1 : 1, ac = sd < 0 ? a0 + E : a1 - E, L = (E - e) * R, K = k * curl * 4 / (E * R), t0 = sd < 0 ? [Math.sin(ac), -Math.cos(ac)] : [-Math.sin(ac), Math.cos(ac)], s1 = Math.sin(K * L) / K, c1 = (1 - Math.cos(K * L)) / K; x = Math.cos(ac) * R + t0[0] * s1 + Math.cos(ac) * c1; z = Math.sin(ac) * R + t0[1] * s1 + Math.sin(ac) * c1 }
    return add(base, add(mul(Y, v * B), add(mul(X, x), mul(Z, z))))
  }
  // A fallen skin rests on the ground, not in it.
  let lo = 1e9; for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) lo = Math.min(lo, P(i / 10, j / 10, [o[0], 0, o[2]])[1])
  const base = [o[0], o[1] > 0 ? o[1] : Math.max(0, -lo) + B * 0.004, o[2]]
  m.at()
  surface(m, ctx.k(40, 16), ctx.k(26, 10), (u, v) => P(u, v, base), { glass: true, paint: (u, v, p) => { const fold = 1 - Math.abs(Math.sin(v * top * 7 * Math.PI)), edge = Math.min(u, 1 - u) < 0.12 && v > 0.4 ? 1 : 0; const tint = pal.stemAt(clamp(0.55 + 0.4 * v)).map((q, i) => mix(q, pal.disc[i], 0.35)); m.root(p, Y, false).bind(0, 0).flex(0).skin(0.9 - fold * 0.12, 1, 0.45).ink(tint.map(q => Math.min(1, q * 1.25)), 1).glow(pal.glow, (edge * 0.12 + (last ? 0.08 : 0)) * ctx.lit) } })
  // White threads hang inside, as in a real cast skin.
  for (let i = 0; i < 2; i++) { const a = P(rng.range(0.3, 0.7), rng.range(0.55, 0.75), base), b = P(rng.range(0.2, 0.8), rng.range(0.1, 0.25), base), c = lerp(add(base, mul(Y, B * 0.6)), add(base, mul(Y, B * 0.2)), 0.5), pts = Array.from({ length: 8 }, (_, j) => { const t = j / 7; return lerp(lerp(a, c, t), lerp(c, b, t), t) }); tube(m, pts, { keepRoot: true, sides: 4, cap: 'none', radius: () => B * 0.0035, paint: (t, q, p) => m.root(p, Y, false).skin(0.5, 0.4).ink(pal.thread, 0.9).glow() }) }
  if (feet) for (let i = 0, k = rng.int(4, 6); i < k; i++) { const u = mix(0.12, 0.88, (i + 0.5) / k), p0 = P(u, 0.14, base), out = norm(sub(p0, add(base, mul(Y, B * 0.14)))), l = B * (feet === 'cling' ? 0.12 : 0.22), drop = feet === 'cling' ? l * 0.6 : Math.max(0, p0[1]), pts = curve([p0, add(mad(p0, out, l * 0.5), [0, l * 0.1, 0]), add(mad(p0, out, l * 0.9), [0, -drop * 0.6, 0]), add(mad(p0, out, l), [0, -drop * 0.95, 0])], 10); tube(m, pts, { keepRoot: true, sides: 5, cap: 'point', radius: t => B * 0.012 * (1 - t * 0.75) * knuckleAt(t, 3) * smooth(0, 0.1, t) ** 0.4, paint: (t, q, p) => m.root(p, Y, false).skin(0.85, 1, 0.4).ink(pal.discAt(0.6)).glow() }) }
}
/** The newest one: soft ringed flesh, lit in its folds, with wet crumpled leaves still unfolding at the top. */
function newest(ctx, m, o, Y, B, prof) {
  const { pal, rng } = ctx, X = norm(cross(Y, [0.3, 0, 1])), Z = cross(X, Y), bend = rng.range(-0.12, 0.12), seed = rng.range(0, 99), c = v => add(o, add(mul(Y, v * B), mul(X, bend * B * v * v)))
  m.at()
  // Closed at both ends: nothing gapes at the top among the leaves, or at the foot through the clear skin round it.
  const end = w => { const v = mix(-0.06, 1.06, w); return [clamp(v), Math.sqrt(clamp((0.06 - Math.max(0, -v, v - 1)) / 0.06))] }
  surface(m, ctx.k(36, 14), ctx.k(30, 12) + 4, (u, w) => { const [v, k] = end(w), a = u * TAU, R = B * prof(v) * 1.02 * (1 + 0.03 * Math.sin(a * 5 + v * 9)) * k; return add(c(v), add(mul(X, Math.cos(a) * R), mul(Z, Math.sin(a) * R))) }, { loop: true, paint: (u, w, p) => { const [v] = end(w); const fold = (1 - Math.abs(Math.sin(v * 7 * Math.PI))) ** 8, n = fbm(p[0] * 9 / B + seed, p[1] * 9 / B, p[2] * 9 / B, 3), vein = Math.abs(Math.cos(u * TAU * 4.5 + Math.sin(v * 6 + seed) * 0.4)) ** 40 * smooth(0.05, 0.3, v); m.root(c(v), Y, false).bind(0.04 + v * 0.25, 0.2).flex(0).skin(0.8, 0.85, 0.15).ink(ctx.mark(pal.stemAt(clamp(0.55 + v * 0.45 + n * 0.25)).map((q, i) => mix(mix(q, pal.disc[i], smooth(0.3, 1, v) * 0.7), pal.glow[i], vein * 0.5)), p, v), 0.6 + 0.4 * v).glow(pal.glow, clamp(fold * 0.45 + vein * 0.55 + 0.03) * ctx.lit) } })
  const top = c(0.97), nl = rng.int(3, 5), base0 = rng.range(0, TAU)
  for (let k = 0; k < nl; k++) {
    const a = base0 + k / nl * TAU + rng.range(-0.3, 0.3), rad = add(mul(X, Math.cos(a)), mul(Z, Math.sin(a))), dir = norm(add(Y, mul(rad, rng.range(1, 1.6)))), side = norm(cross(dir, rad)), nn = cross(side, dir), L = B * rng.range(0.45, 0.68) * (k ? 1 : 1.15), W = L * rng.range(0.6, 0.85), open = rng.range(0.5, 1), ph = k / nl
    m.root(top, Y, true); m.held = true
    surface(m, ctx.k(14, 6), ctx.k(20, 8), (u, v) => { const x = (u - 0.5) * 2, w = W * Math.sin(Math.PI * Math.min(1, 0.06 + v * 0.9)) ** 0.7 * mix(open, 1, v) * 0.5, cr = fbm(x * 2.2 + seed + k, v * 5, k, 3) * W * 0.22 * (0.4 + v), fold = Math.abs(x) * w * (1 - open) * 1.6; return add(top, add(mul(dir, v * L), add(mul(side, x * w), mul(nn, fold + cr - v * v * L * 0.15 * open)))) }, { thin: true, paint: (u, v) => { const x = Math.abs(u - 0.5) * 2, vein = Math.abs(Math.sin((v * 6 - x * 1.4) * Math.PI)) ** 16 * (1 - x * 0.5); m.bind(0.3, 0.2).flex(L * 0.25, v, ph).skin(0.88, 0.9, 0.3).ink(pal.discAt(clamp(0.35 + v * 0.55 + x * 0.1))).glow(pal.glow, clamp(vein * 0.55 + (1 - smooth(0, 0.1, x)) * 0.3 + smooth(0.85, 1, x) * 0.3) * ctx.lit) } })
    m.held = false
  }
  // A fringe of fine lit filaments round the opening bud, on the leaves' pivot so where they cross the two move as one.
  hold(m, top, Y, () => { for (let k = 0, nf = rng.int(7, 12); k < nf; k++) { const a = k / nf * TAU, rad = add(mul(X, Math.cos(a)), mul(Z, Math.sin(a))), pts = []; let p = mad(top, rad, B * prof(0.97) * 0.8), d = norm(add(Y, mul(rad, 1.2))); for (let i = 0; i <= 10; i++) { pts.push(p); p = mad(p, d, B * 0.022); d = norm(add(d, add(mul(rad, 0.05), [0, -0.09, 0]))) } m.bind(0.3, 0.2); tube(m, pts, { sides: 4, cap: 'point', radius: t => B * 0.006 * (1.3 - t) * smooth(0, 0.1, t) ** 0.4, paint: t => m.flex(B * 0.05, t, a / TAU).skin(0.7, 0.8).ink(pal.threadAt(t)).glow(pal.glow2, t ** 3 * 0.8 * ctx.lit) }); turned(m, pts[10], d, B * 0.012, PROFILES.ball, { sides: 5, paint: () => m.ink(pal.tip).glow(pal.glow2, 0.9 * ctx.lit) }) } })
}

defineFamily({
  id: 'pockback', poster: 22, name: 'Pockbacks', habitat: 'between', echo: 'the Surinam toad, which raises its young in pits on its back', about: 'A low leathery dome on stubby roots, its back pitted like a honeycomb. Every pit holds one of its young, each at a different age: a lit seed, a hooked sprout, a pair of seed leaves, a bud, a first small flower.',
  height: [0.4, 1.8], skins: { plain: 4, spotted: 2, mottled: 1 }, nouns: ['nursery', 'brood', 'cradle', 'hump', 'warren', 'mother'],
  genes: { arms: [12, 30, 20, 'Pits', 'shape'], spread: [0.8, 1.25, 1, 'Width', 'shape'], tipSize: [0.8, 1.3], beat: [0.1, 0.35], tempo: [0.2, 0.5], breath: [0, 0], throb: [0, 0], wave: [0.4, 0.9], ring: [0.2, 0.7], spark: [0.3, 0.9], run: [0, 0.3], signal: [0.15, 0.35], restless: [0.3, 0.9] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, kind = ctx.once('kind', r => r.pick(['dome', 'loaf', 'twin', 'crater', 'terrace', 'mound'])), Rd = H * (kind === 'mound' ? 0.46 : 0.6) * g.spread, hd = H * ({ loaf: 0.3, mound: 0.66, dome: 0.44, twin: 0.4 }[kind] ?? 0.36), lift = H * 0.045, seed = rng.range(0, 99), a0 = rng.range(0, TAU), ca = Math.cos(a0), sa = Math.sin(a0)
    const sx = kind === 'loaf' ? 1.45 : 1, sz = kind === 'loaf' ? 0.78 : 1, steps = rng.int(2, 4)
    const xz = (q, a) => { const x = Math.cos(a) * q * Rd * sx, z = Math.sin(a) * q * Rd * sz; return [x * ca - z * sa, x * sa + z * ca] }
    const h0 = (q, a) => { const b = (1 - q * q) ** 0.6; let y = hd * b; if (kind === 'twin') { const x = Math.cos(a) * q, z = Math.sin(a) * q; y = hd * (Math.exp(-((x - 0.42) ** 2 + z * z) * 4.5) + 0.8 * Math.exp(-((x + 0.45) ** 2 + z * z) * 5)) * (1 - q ** 6) } if (kind === 'mound') y = hd * (1 - q * q) ** 0.5 * (1 - q) ** 0.55 * (1 + 0.06 * Math.sin(a * 5 + q * 9)); if (kind === 'terrace') { const f = b * steps, k = Math.floor(f); y = hd * (k + smooth(0.55, 1, f - k)) / steps } if (kind === 'crater') y -= hd * 0.55 * Math.exp(-((q / 0.28) ** 2)); return y }
    // Pits by the golden angle, none overlapping; a crater keeps its middle for the eldest.
    const pits = []; if (kind === 'crater') pits.push({ q: 0, a: 0, r: Rd * 0.2, d: Rd * 0.06 })
    const n = Math.round(g.arms); for (let i = 0; i < n * 3 && pits.length < n + (kind === 'crater'); i++) { const q = 0.12 + 0.72 * Math.sqrt((i + 0.5) / (n * 1.6)), a = i * 2.39996 + rng.range(-0.2, 0.2), r = Rd * rng.range(0.085, 0.15) * (1.15 - q * 0.4); if (q > 0.86) continue; const [x, z] = xz(q, a); if (pits.some(p => { const [X, Z] = xz(p.q, p.a); return Math.hypot(x - X, z - Z) < (r + p.r) * 1.25 })) continue; pits.push({ q, a, r, d: r * rng.range(0.6, 0.9) }) }
    for (const p of pits) { [p.x, p.z] = xz(p.q, p.a); p.y = lift + h0(p.q, p.a) }
    const memo = new Map(), field = (q, a) => { const k = Math.round(q * 4000) * 100000 + Math.round(((a % TAU) + TAU) % TAU * 1000); let o = memo.get(k); if (o) return o; const [x, z] = xz(q, a); let y = lift + h0(q, a), pit = 0, rim = 0; for (const p of pits) { const d = Math.hypot(x - p.x, z - p.z) / p.r; if (d < 1) { const b = 1 - d * d; y -= p.d * b; pit = Math.max(pit, b) } const e = Math.exp(-(((d - 1.05) / 0.4) ** 2)); y += p.r * 0.38 * e; rim = Math.max(rim, e) } const [c1, c2] = cells(x / Rd * 9 + seed, z / Rd * 9, 0.5), crack = smooth(0.1, 0, c2 - c1) * (1 - rim) * (1 - pit); const wart = smooth(0.32, 0.1, c1) * (1 - rim) * (1 - pit); y += Rd * (0.035 * fbm(x / Rd * 2.5 + seed, z / Rd * 2.5, 1.7, 3) + 0.022 * wart - 0.01 * crack + 0.006 * fbm(x / Rd * 16, z / Rd * 16, seed, 2)) * smooth(1, 0.8, q); o = { p: [x, y, z], pit, rim, crack, wart }; memo.set(k, o); return o }
    m.at()
    // The back, with a floor on the ground under it from the middle out to the rim, so from below it is closed.
    const floor = H * 0.002, back = (u, w) => { if (w >= 0.1) return field(1 - (w - 0.1) / 0.9, u * TAU).p; const e = field(1, u * TAU).p, k = w / 0.1; return [e[0] * k, mix(floor, e[1], k ** 4), e[2] * k] }
    surface(m, ctx.k(160, 48), ctx.k(60, 20) + 3, back, { loop: true, paint: (u, w, p) => { const v = Math.max(0, (w - 0.1) / 0.9), o = field(1 - v, u * TAU), n = fbm(p[0] / Rd * 3 + seed, p[2] / Rd * 3, 0, 3), skin = pal.stemAt(clamp(0.18 + 0.4 * v + n * 0.35)).map((c, i) => mix(mix(c, pal.rim[i], o.rim * 0.55), pal.tip[i], o.wart * 0.35)), deep = o.pit ** 1.5; m.root(p, UP, false).bind(0, 0).flex(0).skin(0.3, 0.45 + o.pit * 0.4).ink(ctx.mark(skin.map((c, i) => mix(c, pal.throat[i], deep * 0.8) * (1 - o.crack * 0.4)), p, 0.3), (0.55 + 0.45 * smooth(0, lift * 3, p[1])) * (1 - deep * 0.5)).glow(pal.glow, clamp(smooth(0.6, 1, o.pit) * 0.7 + o.rim * 0.08) * ctx.lit) } })
    // The skirt: a ruffled lip from the rim to the ground that ripples round as the wave passes.
    const sk = Rd * 0.22, waves = rng.int(7, 12)
    surface(m, ctx.k(120, 40), ctx.k(8, 4), (u, v) => { const a = u * TAU, e = field(1, a).p, out = norm([e[0], 0, e[2]]), r = sk * v; return [e[0] + out[0] * r, Math.max(H * 0.004, e[1] * (1 - v) ** 1.4 + sk * 0.4 * (0.6 + 0.4 * Math.sin(a * waves + seed)) * Math.sin(a * waves * 2 + seed) ** 2 * v ** 1.3 * (1 - v * 0.4)), e[2] + out[2] * r] }, { thin: true, paint: (u, v, p) => { const a = u * TAU, e = field(1, a).p; m.root(e, norm([e[0], sk * 2, e[2]]), true).bind(0, 0).flex(sk * 0.7, v, a / TAU).skin(0.6, 0.55).ink(ctx.mark(pal.stemAt(clamp(0.15 + v * 0.4)).map((c, i) => mix(c, pal.rim[i], smooth(0.8, 1, v) * 0.6)), p, 0.2), 0.5 + 0.5 * v).glow(pal.glow2, smooth(0.88, 1, v) * 0.5 * ctx.lit) } })
    for (let i = 0, k = rng.int(6, 10); i < k; i++) { const a = i / k * TAU + rng.range(-0.2, 0.2), e = field(0.97, a).p, out = norm([e[0], 0, e[2]]), l = sk * rng.range(1.2, 1.9), pts = curve([[e[0] * 0.92, lift * 0.6, e[2] * 0.92], add([e[0], lift * 0.5, e[2]], mul(out, l * 0.5)), add([e[0], 0, e[2]], mul(out, l))], 10); tube(m, pts, { keepRoot: true, sides: ctx.sides(8), cap: 'point', radius: t => H * 0.022 * (1 - t * 0.7) * knuckleAt(t, 3), paint: (t, b, p) => m.root(p, UP, false).bind(0, 0).flex(0).skin(0.3, 0.5).ink(ctx.mark(pal.stemAt(0.1 + t * 0.2), p, 0.1), ctx.ground(p)).glow(pal.glow, smooth(0.75, 1, t) * 0.4 * ctx.lit) }) }
    // One young in every pit, older towards the top.
    const shape = ctx.once('leaf', leafShape), flower = ctx.once('flower', r => crownOptions(r, g, { tendrils: 6, tendrilLength: 1.3, rimSize: 0.05, inner: 0, clear: false, ribs: 18, depth: r.range(0.35, 0.8), centre: r.pick(['pistil', 'dome', 'pearl']) }))
    pits.forEach((p, i) => { const st = clamp((kind === 'crater' && i === 0 ? 1 : (1 - p.q) * 1.15 - 0.04 + rng.range(-0.22, 0.22))), base = [p.x, p.y - p.d * 0.85, p.z], ph = Math.atan2(p.z, p.x) / TAU, dir = norm(add(UP, mul(norm([p.x, 0, p.z]), p.q * 0.35))); young(ctx.fork('y' + i), m, base, dir, p.r * (kind === 'crater' && i === 0 ? 1.3 : 1) * g.tipSize, st, ph, shape, flower) })
    m.at()
  },
})
/** A seedling at stage st (0 seed .. 1 flower) standing in a pit of radius r. It bends as one thing, its leaves growing from its stem;
 *  the youngest is a lit seed resting at the bottom of a clear bubble. */
function young(ctx, m, o, d, r, st, ph, shape, flower) {
  const { pal, rng } = ctx, h = r * mix(1, 8.5, st ** 1.1), x = norm(cross(d, [0.2, 0, 1])), z = cross(x, d), lean = mul(x, rng.range(-0.25, 0.25))
  m.at().bind(0.12, ph)
  // One pivot at the pit for all of it, so the bud or flower rides its own stem and not the breathing back under it.
  hold(m, o, d, () => ride(m, p => { const k = clamp(dot(sub(p, o), d) / h); return [h * 0.3, k, ph] }, () => {
    if (st < 0.2) { const c = mad(o, d, r * 0.5), stage = rng.next(); embryo(ctx, m, mad(c, d, -r * 0.44), r * 0.4, stage, ph); m.at(); ball(ctx, m, c, r * 0.55, d, { clear: true, tone: 0.5, glow: 0.4, seed: ph * 9, dent: 0.05 }); m.at(); return }
    const top = mad(add(o, mul(lean, h)), d, h), pts = st < 0.4 ? turtleHook(o, d, x, h) : curve([o, add(mad(o, d, h * 0.5), mul(lean, h * 0.3)), top], ctx.k(10, 5))
    tube(m, [mad(o, d, -r * 0.3), ...pts], { sides: ctx.sides(7), cap: 'round', radius: t => r * mix(0.17, 0.09, t) * (1 + 0.5 * Math.exp(-t * 12)), paint: t => m.skin(0.55, 0.6).ink(pal.leafAt(0.1 + t * 0.4), 0.6 + 0.4 * t).glow(pal.glow, t * 0.2 * ctx.lit) })
    const e = pts[pts.length - 1], ed = norm(sub(e, pts[pts.length - 2]))
    if (st < 0.4) { turned(m, mad(e, ed, -r * 0.12), ed, r * 0.3, PROFILES.drop, { sides: ctx.sides(8), paint: v => m.skin(0.6, 0.8).ink(pal.nubAt(0.4 + v * 0.5)).glow(pal.glow2, 0.8 * ctx.lit) }); return }
    const leaves = st < 0.6 ? 2 : rng.int(3, 5)
    for (let k = 0; k < leaves; k++) { const a = k / leaves * TAU + rng.range(-0.3, 0.3), t = st < 0.6 ? 0.98 : mix(0.3, 0.8, k / leaves), q = at(pts, t * (pts.length - 1)), side = add(mul(x, Math.cos(a)), mul(z, Math.sin(a))), up = norm(add(side, mul(d, st < 0.6 ? 1.1 : 0.8))), fz = norm(sub(d, mul(up, dot(d, up)))); leaf(ctx, m, { o: q, y: up, z: fz, x: cross(up, fz) }, h * (st < 0.6 ? 0.55 : 0.62) * rng.range(0.8, 1.1), { ...shape, wide: Math.max(shape.wide, 0.62), curl: Math.min(shape.curl, 0.3) }, { phase: ph + k * 0.1, tone: st < 0.6 ? 0.15 : 0, stalk: 0 }); m.at() }
    if (st < 0.6) return
    if (st < 0.8) { turned(m, mad(e, ed, -r * 0.05), ed, r * 0.22, PROFILES.drop, { sides: ctx.sides(9), section: (t, v) => 1 + 0.12 * Math.cos(t * 5) * v, paint: v => m.skin(0.6, 0.7).ink(pal.backAt(0.3 + v * 0.6)).glow(pal.glow2, v ** 3 * 0.8 * ctx.lit) }); return }
    crown(ctx, m, frame(e, ed), h * 0.24, flower); m.at()
  }))
}
const turtleHook = (o, d, x, h) => { const pts = []; let p = o, e = d; for (let i = 0; i <= 12; i++) { pts.push(p); p = mad(p, e, h * 0.95 / 12); if (i > 4) e = norm(rotate(e, x, 0.5)) } return pts }

defineFamily({
  id: 'chrysalis', poster: 24, name: 'Cradlehangs', habitat: 'between', echo: 'bagworms and the silk purses of moths', about: 'A dead bough hung with silk purses on threads. Each turns on its thread with something curled and lit inside; one has already opened and trails what came out of it, still wet.',
  height: [1.2, 5], skins: { plain: 3, mottled: 2, marbled: 1 }, nouns: ['cradle', 'purse', 'mobile', 'gallows', 'hammock', 'swing'],
  genes: { arms: [4, 11, 7, 'Cocoons', 'shape'], hatched: [1, 2.3, 1.4, 'Hatched', 'shape'], coverLength: [0.6, 1.4], tipSize: [0.8, 1.3], beat: [0.15, 0.4], tempo: [0.2, 0.5], restless: [0.3, 0.9], spark: [0.3, 0.8], run: [0, 0.4], breath: [0, 0], throb: [0, 0], wave: [0, 0], ring: [0, 0], veins: [0, 0.4] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, kind = ctx.once('kind', r => r.pick(['bough', 'crook', 'fork', 'arch', 'bough'])), look = ctx.once('pod', r => ({ shape: r.pick(['spindle', 'pod', 'lantern', 'twist']), wind: r.int(5, 10), tw: r.range(4, 10), long: r.range(1.5, 2.4) })), a0 = rng.range(0, TAU), ca = Math.cos(a0), sa = Math.sin(a0), hangs = []
    const rot = p => [p[0] * ca - p[2] * sa, p[1], p[0] * sa + p[2] * ca]
    // Dead wood: grooved, pale where it is worn. Things can hang wherever it runs level enough.
    // A flat sole under a trunk's foot, so the open end of the wood does not show from below.
    const sole = (p, r) => { m.at(); surface(m, ctx.sides(14), 2, (u, v) => [p[0] + Math.cos(u * TAU) * r * v, p[1], p[2] + Math.sin(u * TAU) * r * v], { loop: true, paint: (u, v, q) => m.root(q, UP, false).bind(0, 0).flex(0).skin(0.12, 0.3).ink(pal.stemAt(0.08).map(c => mix(c, 0.3, 0.2)), 0.5).glow() }) }
    const timber = [], wood = (pts, r0, r1, f0, f1, root = false) => { timber.push(...pts); if (root) sole(pts[0], r0 * 2.02); m.at(); tube(m, pts, { keepRoot: true, sides: ctx.sides(12), cap: 'round', radius: t => mix(r0, r1, t) * (1 + 0.1 * Math.sin(t * 37)) * (root ? 1 + 0.8 * Math.exp(-t * 18) : 1), section: (a, t) => 1 + 0.12 * Math.sin(a * 5 + t * 14), paint: (t, a, p) => m.root(at(pts, t * (pts.length - 1)), UP, false).bind(mix(f0, f1, t), 0.1).flex(0).skin(0.12, 0.3).ink(ctx.mark(pal.stemAt(0.08 + t * 0.45).map((c, i) => mix(c, 0.3, 0.2)), p, t), 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(a))).glow() }); for (let i = 1; i < 60; i++) { const t = i / 60, p = at(pts, t * (pts.length - 1)), d = norm(sub(at(pts, t * (pts.length - 1) + 0.5), at(pts, t * (pts.length - 1) - 0.5))); if (Math.abs(d[1]) < 0.75 && p[1] > H * 0.3) hangs.push({ p: add(p, [0, -mix(r0, r1, t) * 0.85, 0]), f: mix(f0, f1, t) }) } }
    if (kind === 'bough') { const span = rng.range(0.42, 0.58), girth = rng.range(0.028, 0.04), b = bough(ctx, m, { span, girth }); timber.push(...b.pts); sole(b.pts[0], H * girth * 2.77); for (let i = 22; i < 59; i++) { const t = i / 60, p = b.at(t); hangs.push({ p: add(p, [0, -H * 0.03 * (1.3 - t * 1.15), 0]), f: t * 0.35 }) } }
    else if (kind === 'crook') { const pts = []; let p = [0, 0, 0], d = norm([0.08, 1, 0]); const L = H * 1.2, N = 60, K = rng.range(7.5, 9.5); for (let i = 0; i <= N; i++) { pts.push(rot(p)); const s = i / N; if (s > 0.52) d = norm(rotate(d, [0, 0, 1], -K / N * (0.6 + (s - 0.52) * 1.5))); p = mad(p, d, L / N) } wood(pts, H * 0.04, H * 0.014, 0, 0.5, true) }
    else if (kind === 'fork') { const top = rot([H * 0.04, H * 0.52, 0]); wood(curve([[0, 0, 0], rot([H * 0.01, H * 0.26, 0]), top], 16), H * 0.05, H * 0.034, 0, 0.12, true); for (let i = 0, n = rng.int(2, 3); i < n; i++) { const b = a0 + i / n * TAU + rng.range(-0.4, 0.4), o = [Math.cos(b), 0, Math.sin(b)], l = H * rng.range(0.42, 0.6); wood(curve([top, add(top, add(mul(o, l * 0.45), [0, H * rng.range(0.1, 0.22), 0])), add(top, add(mul(o, l), [0, H * rng.range(0.02, 0.18), 0]))], 22), H * 0.03, H * 0.008, 0.12, 0.5) } }
    else { const s = H * rng.range(0.42, 0.55), k = rng.range(-0.15, 0.15) * H; wood(curve([[-s, 0, 0], [-s * 0.86, H * 0.52, k], [0, H * 0.9, 0], [s * 0.8, H * 0.56, -k], [s, 0, 0]].map(rot), 50), H * 0.028, H * 0.028, 0, 0, true) }
    if (!hangs.length) return
    // Broken twigs: short dead stubs, each with a knot where it leaves the wood.
    for (let i = 0, k = rng.int(3, 7); i < k; i++) { const h = rng.pick(hangs), d = norm(add(rng.dir(), [0, 0.6, 0])), l = H * rng.range(0.04, 0.11); m.at().bind(h.f, 0.1); tube(m, [add(h.p, [0, H * 0.02, 0]), add(h.p, add([0, H * 0.02, 0], mul(d, l * 0.5))), add(h.p, add([0, H * 0.02, 0], add(mul(d, l), [0, l * 0.15, 0])))], { sides: ctx.sides(6), cap: 'point', radius: t => H * 0.009 * (1.3 - t) * (1 + 0.6 * Math.exp(-t * 10)), paint: (t, a, p) => m.flex(0).skin(0.1, 0.3).ink(ctx.mark(pal.stemAt(0.3 + t * 0.3).map(c => mix(c, 0.3, 0.2)), p, t), 0.7).glow() }) }
    // Silk drapes between the branches, beaded with lit dew.
    for (let i = 0, nd = rng.int(0, 2); i < nd; i++) { const A = rng.pick(hangs), B = rng.pick(hangs), d = dist(A.p, B.p); if (d < H * 0.12 || d > H * 0.5) continue; const pts = Array.from({ length: 14 }, (_, j) => { const t = j / 13; return add(lerp(A.p, B.p, t), [0, -d * 0.18 * Math.sin(Math.PI * t), 0]) }); timber.push(...pts); m.at(); tube(m, pts, { keepRoot: true, sides: 3, cap: 'none', radius: () => H * 0.0018, paint: (t, a, p) => m.root(p, UP, false).bind(mix(A.f, B.f, t), 0.1).flex(0).skin(0.7, 0.6).ink(pal.thread).glow(pal.glow, 0.15 * ctx.lit) }); for (let j = 2; j < 12; j += 3) { m.bind(mix(A.f, B.f, j / 13), 0.1); turned(m, add(pts[j], [0, -H * 0.005, 0]), [0, -1, 0], H * 0.0045, PROFILES.ball, { sides: 5, paint: () => m.skin(0.9, 1).ink(pal.tip).glow(pal.glow2, 0.8 * ctx.lit) }) } }
    // Cocoons, spaced so that none hangs through another, the longest threads where there is room.
    const n = Math.round(g.arms), done = [], pool = [...hangs].sort(() => rng.next() - 0.5)
    for (const h of pool) {
      if (done.length >= n) break
      const Rc = H * 0.054 * g.tipSize * rng.range(0.75, 1.2), Lc = Rc * look.long * 2, room = h.p[1] - H * 0.06 - Lc, Lt = Math.min(room, H * rng.range(0.04, 0.26) * g.coverLength)
      if (Lt < H * 0.015) continue
      const top = add(h.p, [0, -Lt, 0]); if (done.some(o => Math.hypot(o.top[0] - top[0], o.top[2] - top[2]) < (o.Rc + Rc) * 1.25 && top[1] - Lc < o.top[1] && o.top[1] - o.Lc < top[1])) continue
      // Nor against the wood or a drape: a sloping branch, the curl of a crook, the other arm of a fork.
      if (timber.some(q => q[1] < top[1] + Rc * 0.2 && q[1] > top[1] - Lc * 1.1 && Math.hypot(q[0] - top[0], q[2] - top[2]) < Rc * 1.3 + H * 0.04)) continue
      done.push({ h, top, Rc, Lc, Lt })
    }
    // The highest have hatched, unless the flaps they peel back, twice their width, or what pours down out of them would reach another.
    const nh = Math.min(done.length, Math.floor(g.hatched)), opened = new Set()
    for (const o of [...done].sort((a, b) => b.top[1] - a.top[1])) { if (opened.size >= nh) break; if (!done.some(q => q !== o && Math.hypot(q.top[0] - o.top[0], q.top[2] - o.top[2]) < o.Rc * 2.3 + q.Rc * 1.2 && q.top[1] - q.Lc < o.top[1] - o.Lc * 0.5)) opened.add(o) }
    done.forEach((o, i) => { const ph = i / done.length + rng.range(0, 0.1), free = o.top[1] - o.Lc - H * 0.03, reach = o.Lt + o.Lc + (opened.has(o) ? free : 0); m.at().bind(o.h.f, 0.1); ride(m, p => { const d = clamp((o.h.p[1] - p[1]) / reach); return [reach * 0.32 * d + H * 0.01, d, ph, o.h.p] }, () => cocoon(ctx.fork('c' + i), m, o, look, opened.has(o) ? free : 0, ph)) })
    m.at()
  },
})
/** A silk purse on its thread with something curled and lit inside, or, if `free` is set, one that has opened and trails wet ribbons that far.
 *  It gathers to a point at the top, where the thread runs in. */
function cocoon(ctx, m, { h, top, Rc, Lc }, look, free, ph) {
  const { pal, rng } = ctx, lean = mul(rng.dir(), 0.08), Y = norm(add([0, -1, 0], [lean[0], 0, lean[2]])), X = norm(cross(Y, [0, 0, 1])), Z = cross(X, Y), seed = rng.range(0, 99), vh = free ? rng.range(0.55, 0.7) : 1
  const R = (a, v) => { const b = look.shape === 'pod' ? Math.sin(Math.PI * Math.min(1, 0.04 + v * 0.92)) ** 0.55 : Math.sin(Math.PI * (0.03 + 0.94 * v)) ** 0.85 * (1.05 - 0.15 * v), rib = look.shape === 'lantern' ? 1 + 0.12 * Math.abs(Math.cos(a * look.wind / 2)) : look.shape === 'twist' ? 1 + 0.1 * Math.abs(Math.cos(a * 3 + v * 9)) : 1; return Rc * b * rib * Math.min(1, v / 0.05) ** 0.5 }
  const wind = (a, v) => { const n = noise(Math.cos(a) * 2 + seed, v * 4, Math.sin(a) * 2) * 2.2; return Math.max(Math.abs(Math.sin(a * look.wind / 2 + v * look.tw + n)), Math.abs(Math.sin(a * look.wind / 2 - v * look.tw * 0.8 - n))) ** 10 }
  const P = (a, v, k = 1) => add(top, add(mul(Y, v * Lc), mul(add(mul(X, Math.cos(a)), mul(Z, Math.sin(a))), R(a, v) * k * (1 + 0.05 * wind(a, v)))))
  // The silk pad and the thread, which runs on down inside a closed purse to what hangs curled in it.
  m.at(); turned(m, add(h.p, [0, ctx.height * 0.004, 0]), [0, -1, 0], Rc * 0.28, [[0, -0.3], [1, 0], [1.1, 0.4], [0.6, 1], [0.2, 1.6], [0.08, 2.6], [0, 3]], { sides: ctx.sides(7), paint: v => m.skin(0.5, 0.3).ink(pal.thread, 0.8).glow() })
  tube(m, curve([h.p, add(lerp(h.p, top, 0.5), mul(lean, Rc * 0.5)), add(top, mul(Y, Lc * (free ? 0.04 : 0.5)))], 8), { keepRoot: true, sides: 4, cap: 'none', radius: () => Rc * 0.05, paint: () => m.skin(0.7, 0.5).ink(pal.thread).glow(pal.glow, 0.1 * ctx.lit) })
  if (!free) { embryo(ctx, m, P(0, 0.52, 0), Rc * 1.05, rng.range(0.4, 1), seed); m.at() }
  surface(m, ctx.k(34, 14), ctx.k(26, 10), (u, v) => P(u * TAU, v * vh), { loop: true, glass: true, paint: (u, v) => { const w = wind(u * TAU, v * vh); m.skin(0.98 - w * 0.45, 0.9, 0.3).ink(pal.backAt(clamp(0.35 + 0.35 * w + v * 0.15)).map(q => q * (0.22 + 0.45 * w))).glow(pal.glow, (free ? 0.08 : w * 0.1 + 0.04) * ctx.lit) } })
  if (!free) { for (let k = 0; k < 2; k++) { const pts = Array.from({ length: 30 }, (_, j) => { const v = 0.08 + j / 29 * 0.84; return P(j * (0.6 + k * 0.35) + k * 3 + seed, v, 1.06 + 0.06 * Math.sin(j * 0.7 + k)) }); tube(m, pts, { keepRoot: true, sides: 3, cap: 'none', radius: () => Rc * 0.02, paint: () => m.skin(0.6, 0.4).ink(pal.thread).glow() }) } return }
  // Opened: the bottom peels back into flaps, and wet ribbons pour out over the rim.
  const nf = rng.int(4, 6), Lf = (1 - vh) * Lc * 1.15, K = rng.range(1.6, 2.6), r0 = R(0, vh)
  for (let f = 0; f < nf; f++) { const ac = f / nf * TAU + seed, hw = TAU / nf * 0.42; surface(m, ctx.k(8, 4), ctx.k(10, 5), (u, s) => { const a = ac + (u - 0.5) * 2 * hw * (1 - 0.55 * s), r = r0 + Lf * (1 - Math.cos(K * s)) / K, y = vh * Lc + Lf * Math.sin(K * s) / K; return add(top, add(mul(Y, y), mul(add(mul(X, Math.cos(a)), mul(Z, Math.sin(a))), r))) }, { thin: true, paint: (u, s) => m.skin(0.85, 0.85, 0.3).ink(pal.backAt(clamp(0.4 + s * 0.4))).glow(pal.glow, smooth(0.7, 1, s) * 0.3 * ctx.lit) }) }
  const mouth = add(top, mul(Y, vh * Lc)), kinds = ['ribbon', 'thread', 'ribbon', 'bead', 'ribbon']
  for (let i = 0, k = rng.int(3, 5); i < k; i++) { const a = i / k * TAU + seed, o = add(mul(X, Math.cos(a)), mul(Z, Math.sin(a))); arm(ctx, m, mad(mouth, o, r0 * 0.92), norm(add([0, -1, 0], mul(o, 0.3))), free * rng.range(0.55, 0.95), Rc * 0.06, { kind: kinds[i], phase: ph + i * 0.1, goal: [0, -1, 0], pull: 2.2, wob: 0.22 }) }
}

defineFamily({
  id: 'beckoner', poster: 12, name: 'Beckoners', habitat: 'between', echo: 'sundews and the arms of a brittle star', about: 'Jointed digits rise from a knuckled mound, each tipped with a lit pad. A wave goes round the rim and they curl in after it one by one, as if calling you closer.',
  height: [0.6, 2.6], skins: { plain: 4, mottled: 2, spotted: 1 }, roots: { loops: 2, web: 2, sprawl: 1 }, nouns: ['beckoner', 'caller', 'fist', 'knuckle', 'summoner', 'lure'],
  genes: { arms: [5, 14, 9, 'Digits', 'shape'], girth: [0.022, 0.038, 0.03, 'Digit width', 'shape'], tiers: [3, 5, 4, 'Joints', 'shape'], curl: [0.5, 1.3], spread: [0.3, 1], wave: [0.7, 1], ring: [0.5, 1], signal: [0.15, 0.4], restless: [0.2, 0.6], beat: [0, 0], throb: [0, 0], breath: [0.1, 0.3], run: [0, 0.4], spark: [0, 0], dots: [0, 0.5], rootCount: [5, 9] },
  build(ctx, m) {
    const { rng, g, pal, height: H } = ctx, kind = ctx.once('kind', r => r.pick(['ring', 'fan', 'spiral', 'tiers', 'ring'])), n = Math.round(g.arms), Rm = H * 0.2, a0 = rng.range(0, TAU), seed = rng.range(0, 99), r0 = H * g.girth
    const digits = [] // { a, q, len, tilt }
    for (let i = 0; i < n; i++) {
      if (kind === 'ring') digits.push({ a: a0 + i / n * TAU + rng.range(-0.15, 0.15), q: 0.78, len: rng.range(0.8, 1.1), tilt: mix(0.3, 0.6, g.spread) })
      else if (kind === 'fan') { const f = n > 1 ? i / (n - 1) - 0.5 : 0; digits.push({ a: a0 + f * 2.6, q: 0.8, len: (1 - Math.abs(f) * 0.6) * rng.range(0.9, 1.1), tilt: mix(0.15, 0.45, g.spread) }) }
      else if (kind === 'spiral') { const q = Math.sqrt((i + 0.5) / n); digits.push({ a: a0 + i * 2.39996, q: q * 0.9, len: (0.5 + 0.55 * q) * rng.range(0.9, 1.1), tilt: 0.1 + 0.6 * q * g.spread }) }
      else { const outer = i < Math.ceil(n * 0.6), k = outer ? i : i - Math.ceil(n * 0.6), m2 = outer ? Math.ceil(n * 0.6) : n - Math.ceil(n * 0.6); digits.push({ a: a0 + (k + (outer ? 0 : 0.5)) / m2 * TAU, q: outer ? 0.82 : 0.35, len: outer ? rng.range(0.9, 1.1) : rng.range(0.5, 0.65), tilt: outer ? mix(0.35, 0.65, g.spread) : 0.12 }) }
    }
    const sx = kind === 'fan' ? 1.35 : 1, top = q => Rm * (0.95 - 0.35 * q * q)
    for (const d of digits) { const out = [Math.cos(d.a), 0, Math.sin(d.a)]; d.out = out; d.base = [out[0] * Rm * d.q * sx, top(d.q), out[2] * Rm * d.q]; d.r = r0 * (0.75 + 0.35 * d.len) }
    anchored(m, () => stock.roots(ctx, m, foot([0, 0, 0], Rm * 0.8)), H * 0.003)
    // The mound: a melted knot of knuckles, one under every digit. It swells about a point under its own skin, evenly, so its foot
    // does not slide over the ground and the digits on it rise with it.
    const balls = [{ p: [0, Rm * 0.45, 0], r: Rm, s: [sx, 0.7, 1] }, ...digits.map(d => ({ p: add(d.base, [0, -d.r * 0.9, 0]), r: d.r * 1.75 }))]
    for (let i = 0; i < 5; i++) { const b = rng.range(0, TAU), q = rng.range(0.6, 1); balls.push({ p: [Math.cos(b) * Rm * q * sx, Rm * 0.25, Math.sin(b) * Rm * q], r: Rm * rng.range(0.28, 0.45) }) }
    const body = blob(balls, 0.6, (d, x, y, z) => d + Rm * 0.04 * fbm(x / Rm * 3 + seed, y / Rm * 3, z / Rm * 3, 3))
    implicit(m.at(), { ...body, cell: Rm / (ctx.detail > 0.6 ? 16 : 9), write(x, y, z, nx, ny, nz) { const k = fbm(x / Rm * 3 + seed, y / Rm * 3, z / Rm * 3, 3), t = clamp(y / (Rm * 1.6)); m.root([x - nx * Rm * 0.3, y - ny * Rm * 0.3, z - nz * Rm * 0.3], UP, false).bind(0, 0).flex(0).skin(0.35, 0.5).ink(ctx.mark(pal.stemAt(clamp(0.08 + t * 0.45 + k * 0.4)), [x, y, z], t), (0.5 + 0.5 * smooth(-0.6, 0.6, ny)) * ctx.ground([x, y, z])).glow(pal.glow, smooth(0.1, 0.3, -k) * 0.3 * ctx.lit) } })
    digits.forEach((d, i) => digit(ctx.fork('d' + i), m, d, H, g, kind))
    m.at()
  },
})
/** One jointed digit: bones with swollen knuckles, a fat tip with a lit pad on its inner face, suckers between. It starts closed in its knuckle. */
function digit(ctx, m, d, H, g, kind) {
  const { pal, rng } = ctx, J = Math.round(g.tiers), side = norm(cross(d.out, UP)), L = H * 0.82 * d.len, w = Array.from({ length: J }, (_, j) => 0.75 ** j), ws = w.reduce((a, b) => a + b, 0), ph = ((d.a % TAU) + TAU) % TAU / TAU
  const joints = [d.base]; let p = d.base, dir = norm(add(mul(UP, Math.cos(d.tilt)), mul(d.out, Math.sin(d.tilt)))), bend = rng.range(0.42, 0.66) * g.curl
  for (let j = 0; j < J; j++) { p = mad(p, dir, L * w[j] / ws); joints.push(p); dir = norm(rotate(dir, side, bend * (0.45 + 1.1 * (j + 1) / J))) }
  const N = ctx.k(12 * J, 5 * J), pts = curve(joints, N), cum = [0]; for (let i = 1; i < joints.length; i++) cum.push(cum[i - 1] + dist(joints[i], joints[i - 1])); const tj = cum.slice(1, -1).map(c => c / cum[J])
  const knob = t => tj.reduce((s, x) => s + Math.exp(-(((t - x) / 0.028) ** 2)), 0), crease = t => tj.reduce((s, x) => s + Math.exp(-(((Math.abs(t - x) - 0.045) / 0.012) ** 2)), 0), inward = norm(add(mul(d.out, -1), [0, -0.35, 0])), r = d.r
  // It pivots where it leaves its knuckle, about the inward axis the wave curls it along.
  m.at().root(add(d.base, [0, d.r * 0.85, 0]), inward, true); m.held = true; m.bind(0.1, ph)
  const set = t => m.flex(L * 0.4, t, ph)
  const rad = t => r * (1 - 0.6 * t) * (1 + 0.26 * knob(t) + 0.35 * Math.exp(-t * 25)), mid = centre(pts)
  tube(m, sided(pts, side), { keepRoot: true, sides: ctx.sides(12), flat: 0.82, cap: 'round', radius: t => rad(t) * smooth(0, 0.03, t) ** 0.4, paint: (t, a, q) => { const k = knob(t), c = crease(t); set(t); m.skin(0.4, 0.55).ink(ctx.mark(pal.stemAt(clamp(0.3 + 0.6 * t)).map((x, i) => mix(x, pal.rim[i], k * 0.4) * (1 - c * 0.35)), q, t), 0.65 + 0.35 * t).glow(pal.glow, clamp(c * 0.8) * ctx.lit) } })
  // Fine hairs ring every knuckle, rooted in the flattened skin.
  for (const x of tj) { const q = mid(x), td = norm(sub(mid(x + 0.01), mid(x - 0.01))), rr = rad(x) * 0.9; for (let k = 0; k < 6; k++) { const b = k / 6 * TAU, o = norm(add(mul(side, Math.cos(b)), mul(cross(td, side), Math.sin(b)))), on = add(mul(side, Math.cos(b) * rr), mul(cross(td, side), Math.sin(b) * rr * 0.82)); set(x); turned(m, add(q, on), norm(add(o, mul(td, 0.7))), r * 0.06, [[0, -1], [1, 0], [0.5, 6], [0, 12]], { sides: 3, paint: v => m.skin(0.5, 0.4).ink(pal.threadAt(v)).glow(pal.glow2, v * 0.4 * ctx.lit) }) } }
  // Suckers down the inner face, lit, standing on its skin.
  for (let j = 0; j < J; j++) { const x = mix(j ? tj[j - 1] : 0.06, j < J - 1 ? tj[j] : 0.93, 0.5), q = mid(x), td = norm(sub(mid(x + 0.01), mid(x - 0.01))), palm = norm(cross(side, td)), rr = rad(x) * 0.88; for (const s of [-0.35, 0.35]) { set(x); turned(m, mad(mad(q, palm, rr * 0.82 * 0.94), side, s * rr), palm, r * 0.16, SUNK.bead, { sides: ctx.sides(6), paint: v => m.skin(0.7, 0.9).ink(pal.nubAt(0.5 + v * 0.5)).glow(pal.glow2, v * 0.8 * ctx.lit) }) } }
  // The tip: a fat pad, lit in ridges on its inner face.
  const e = pts[N], ed = norm(sub(pts[N], pts[N - 1])), palm = norm(cross(side, ed)), rt = r * 0.72, c = add(mad(e, ed, rt * 0.5), mul(palm, rt * 0.15))
  surface(m, ctx.k(20, 9), ctx.k(14, 7), (u, v) => { const a = u * TAU, b = v * Math.PI, s = Math.sin(b); return add(c, add(mul(ed, -Math.cos(b) * rt * 1.35), add(mul(side, Math.cos(a) * s * rt * 1.4), mul(palm, Math.sin(a) * s * rt * (Math.sin(a) > 0 ? 0.95 : 0.6))))) }, { loop: true, paint: (u, v, q) => { const f = smooth(0.1, 0.7, Math.sin(u * TAU)) * Math.sin(Math.PI * v), ridge = (0.5 + 0.5 * Math.sin(dot(sub(q, c), ed) / rt * 9 + Math.sin(u * TAU * 2) * 0.6)) ** 6; set(1); m.skin(0.75, 0.85, 0.2).ink(pal.discAt(clamp(0.2 + f * 0.6 + ridge * 0.2))).glow(pal.glow2, clamp(f * (0.35 + 0.65 * ridge)) * ctx.lit) } })
  m.held = false
}

defineFamily({
  id: 'clamwort', poster: 23, name: 'Clamworts', habitat: 'between', water: true, echo: 'giant clams, which farm sunlight in their mantles', about: 'Two fluted valves that interlock, opened to the light and lined with a ruffled, spotted mantle that shimmers as it turns. Pearls lie in its folds and a siphon breathes from the middle. Every so often it shuts, quickly, and opens again slowly.',
  height: [0.5, 2.2], skins: { banded: 2, plain: 2, mottled: 1 }, nouns: ['clam', 'valve', 'locket', 'pearler', 'purse', 'shell'],
  genes: { beat: [0.6, 1], tempo: [0.05, 0.12], breath: [0, 0], throb: [0, 0], wave: [0.3, 0.7], ring: [0.2, 0.6], spark: [0, 0.4], run: [0, 0.3], restless: [0, 0.3], signal: [0.2, 0.5] },
  build: clamwort,
})

defineFamily({
  id: 'frillback', poster: 21, name: 'Frillbacks', habitat: 'between', water: true, echo: 'sea slugs that keep the chloroplasts of the weed they eat', about: 'A slug that learned to photosynthesise. It creeps over the floor under a rippling skirt, its back a garden of lit clubs and a rosette of feathers at the rear.',
  height: [0.25, 1.2], skins: { spotted: 3, plain: 2, mottled: 2, banded: 1 }, nouns: ['slug', 'frill', 'grazer', 'skirt', 'velvet', 'wanderer'],
  genes: { arms: [24, 70, 44, 'Clubs', 'shape'], long: [0.8, 1.3, 1, 'Length', 'shape'], hover: [0, 0], roam: [0.15, 0.45], roll: [0, 0], spin: [0, 0], wave: [0.6, 1], ring: [0.2, 0.6], signal: [0.3, 0.6], restless: [0.2, 0.6], breath: [0.1, 0.4], beat: [0, 0.2], throb: [0, 0], dots: [0.2, 0.8], spark: [0, 0.5], run: [0, 0.3], veins: [0.4, 1] },
  build: frillback,
})

defineFamily({
  id: 'starcreep', poster: 12, name: 'Starcreeps', habitat: 'between', water: true, echo: 'sea stars and brittle stars', about: 'Five to eleven thick arms over the ground, studded above and fringed with lit tube feet. It walks on them slowly, lifting one tip after another, and carries a small garden on its back.',
  height: [0.4, 1.6], skins: { spotted: 3, plain: 2, mottled: 2, banded: 1 }, nouns: ['star', 'creeper', 'walker', 'wheel', 'crawler', 'sun'],
  genes: { girth: [0.8, 1.25, 1, 'Arm width', 'shape'], long: [0.8, 1.2, 1, 'Arm length', 'shape'], curl: [0.6, 1.4], tipSize: [0.8, 1.3], hover: [0, 0], roam: [0.15, 0.4], roll: [0, 0], spin: [0, 0], wave: [0.6, 1], ring: [0.3, 0.8], signal: [0.2, 0.5], restless: [0.2, 0.6], breath: [0.1, 0.4], beat: [0, 0.2], throb: [0, 0], dots: [0.2, 0.8], run: [0, 0.3] },
  build: starcreep,
})

defineFamily({
  id: 'flocktree', poster: 17, name: 'Flocktrees', habitat: 'between', echo: 'a winter tree full of roosting birds, and the moths that look like dead leaves', about: 'Bare branches whose leaves are perched things. Each has a pair of veined wings and beats them on its own count, and a few have already lifted off and hang about the crown.',
  height: [2, 7], form: { thicket: 3, vase: 2, spire: 1, umbrella: 1, weeping: 1 }, stem: { smooth: 2, ribbed: 2, jointed: 1 }, roots: { sprawl: 2, web: 1, buttress: 1, none: 1 }, skins: { plain: 3, mottled: 2, banded: 1 }, nouns: ['flock', 'roost', 'swarm', 'perch', 'murmur', 'flutter'],
  genes: { girth: [0.016, 0.032], arms: [3, 6], tiers: [2, 3], spread: [0.5, 1], droop: [-0.3, 0.3], wander: [0.3, 0.8], flare: [0.3, 0.8], lean: [0, 0.3], flock: [45, 110, 75, 'Perched', 'tips'], lift: [0.06, 0.3, 0.15, 'Lifted off', 'tips'], tipSize: [0.8, 1.3], wave: [0.75, 1], signal: [0.6, 1.3], ring: [0.2, 0.6], restless: [0.4, 1.2], breath: [0, 0], beat: [0, 0], throb: [0, 0], run: [0, 0.4], spark: [0, 0.4], dots: [0, 0] },
  build: flocktree,
})

defineFamily({
  id: 'lurewort', poster: 21, name: 'Lureworts', habitat: 'between', echo: 'pitcher plants, and the lamp an anglerfish dangles', about: 'A dark, low rosette of toothed basins that glow deep in the throat. Long rods arch out over it and dangle lamps that bob in the dark, and whatever comes to the light falls in.',
  height: [0.5, 2], skins: { plain: 3, mottled: 2, marbled: 1 }, nouns: ['lure', 'angler', 'lamp', 'snare', 'gullet', 'beacon'],
  genes: { arms: [1, 6, 3, 'Rods', 'shape'], spread: [0.8, 1.2, 1, 'Width', 'shape'], restless: [0.5, 1.2], spark: [0.2, 0.6], dots: [0.3, 0.8], run: [0, 0.4], signal: [0.3, 0.8], train: [1, 3], wave: [0, 0], ring: [0, 0], beat: [0, 0.2], breath: [0, 0], throb: [0, 0] },
  build: lurewort,
})
