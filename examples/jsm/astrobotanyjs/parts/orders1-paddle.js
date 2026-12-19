// Paddlefires: great torn paddle leaves, stems of wrapped sheaths, and beaked boats stacked in zigzags that throw up blades of flame.
import { add, clamp, cross, GOLDEN, lerp, mad, mix, mul, norm, smooth, steer, sub, TAU } from '../core/math.js'
import { fbm } from '../core/noise.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { mixc, pathAt, scale, slab } from './orders1.js'

/** Side and face axes of a blade whose midrib runs along t and that shows `face`. */
const axes = (t, face) => { let s = cross(t, face); if (Math.hypot(...s) < 1e-4) s = cross(t, [0, 1, 0]); s = norm(s); return { s, n: cross(s, t) } }

/**
 * A great paddle leaf: stalk and midrib in one arching curve, the blade torn between its veins into strips that hang on their own.
 * base, dir: where and which way the stalk leaves. face: the side the blade shows. P stalk, L blade length, W half-width (metres).
 * o: { droop, tears, open, slant, fold, veins, edge, rib, tone }. bf: how far the stem it stands on sways.
 */
export function paddle(ctx, m, base, dir, face, P, L, W, o, { phase = 0, bf = 0 } = {}) {
  const { pal, rng } = ctx, total = P + L, N = ctx.k(34, 12), pts = [], sP = P / total, amp = total * 0.07; let p = base, d = norm(dir)
  for (let i = 0; i <= N; i++) { const s = i / N; pts.push(p); p = mad(p, d, total / N); d = steer(d, [0, -1, 0], o.droop * 2.4 / N * smooth(sP * 0.6, 1, s)); if (p[1] < ctx.height * 0.03) { p = [p[0], ctx.height * 0.03, p[2]]; d = norm([d[0], Math.max(0, d[1]), d[2]]) } }
  const at = s => { const x = clamp(s) * N, i = Math.min(N - 1, Math.floor(x)); return lerp(pts[i], pts[i + 1], x - i) }, tan = s => norm(sub(at(Math.min(1, s + 0.02)), at(Math.max(0, s - 0.02))))
  const rp = W * 0.07, rib = s => s < sP ? rp * (1 + 0.9 * smooth(0.12, 0, s / sP)) : rp * (1 - (s - sP) / (1 - sP)) ** 0.75 + rp * 0.08
  // The whole leaf is a stem: every ring and strip swells about its own spot on the midrib, so a beat never stretches it.
  const on = s => m.root(at(s), tan(s), false)
  m.at().bind(bf, phase)
  tube(m, pts, { keepRoot: true, sides: ctx.sides(9), radius: rib, flat: 0.8, cap: 'point', paint: (s, a, q) => on(s).flex(amp, s, phase).skin(0.35, 0.5).glow(pal.glow, s > sP ? o.rib * 0.5 * ctx.lit : 0).ink(s < sP ? pal.stemAt(0.35 + s * 0.6) : mixc(pal.leafAt(0.25), o.rib ? pal.disc : pal.rim, 0.55), 0.6 + 0.4 * s) })
  // Fan kinds clasp the trunk with broad sheaths that overlap into one flat head.
  if (o.sheath) {
    const sl = sP * o.sheath, ws = W * 0.32
    surface(m, ctx.k(6, 3), ctx.k(10, 5), (u, v) => { const s = v * sl, c = at(s), { s: sx, n } = axes(tan(s), face), w = ws * (1 - v) ** 0.8 * (u - 0.5) * 2; return add(c, add(mul(sx, w), mul(n, -Math.abs(w) * 0.15))) }, { thin: true, paint: (u, v, q) => { const e = Math.abs(u - 0.5) * 2; on(v * sl).flex(amp, v * sl, phase).skin(0.3, 0.45).glow().ink(mixc(pal.stemAt(0.45 + v * 0.3), scale(pal.base, 1.2), smooth(0.75, 1, e) * 0.7), 0.55 + 0.45 * v) } })
  }
  const Wv = v => W * Math.sin(Math.PI * clamp(v * 0.94 + 0.04)) ** 0.38
  for (const side of [-1, 1]) {
    // Tears fall between veins: sorted cuts, each strip from one cut to the next.
    const cuts = [0, ...Array.from({ length: Math.round(o.tears * rng.range(0.5, 1.5)) }, () => rng.range(0.1, 0.94)).sort((a, b) => a - b), 1]
    for (let k = 0; k < cuts.length - 1; k++) {
      const va = cuts[k], vb = cuts[k + 1]; if (vb - va < 0.025) continue
      const torn = (k > 0) + (k < cuts.length - 2), hang = rng.range(0.7, 1.3) * (torn ? 1.5 : 1), nu = Math.max(2, Math.round((vb - va) * ctx.k(30, 10)))
      const pos = (a, w) => {
        const gap = o.open * w ** 1.5, v0 = va + (k > 0 ? gap : 0), v1 = vb - (k < cuts.length - 2 ? gap : 0), vv = clamp(mix(v0, v1, a) + o.slant * w), s = sP + vv * (1 - sP), c = at(s), { s: sx, n } = axes(tan(s), face), wd = Wv(vv) * w
        const drop = W * (w * w * o.fold * -0.4 + w ** 2.2 * 0.35 * hang * o.droop) - W * 0.03 * w * w * Math.sin(vv * 37 + w * 4 + k)
        return [c[0] + sx[0] * side * wd - n[0] * drop, Math.max(ctx.height * 0.004, c[1] + sx[1] * side * wd - n[1] * drop), c[2] + sx[2] * side * wd - n[2] * drop]
      }
      surface(m, nu, ctx.k(7, 4), (a, w) => pos(a, w * 0.97 + 0.03), {
        thin: true, paint: (a, w, q) => {
          const vv = mix(va, vb, a), vein = Math.abs(Math.sin((vv - o.slant * w) * o.veins * Math.PI)) ** 18 * smooth(0.05, 0.2, w), edge = smooth(0.9, 1, w), cloud = fbm(q[0] * 3, q[1] * 3, q[2] * 3, 2)
          const c = mixc(pal.leafAt(clamp(o.tone + 0.2 + w * 0.45 + cloud * 0.2)), pal.rim, edge * 0.5 + vein * 0.12)
          on(sP + vv * (1 - sP)).flex(amp, sP + vv * (1 - sP) + w * 0.08, phase).skin(0.6, 0.5).ink(ctx.mark(c, q, 0.6), 0.6 + 0.4 * w).glow(pal.glow, (edge * o.edge + vein * 0.12) * ctx.lit)
        },
      })
    }
  }
  m.at()
}

/**
 * A stem of leaf sheaths wrapped round each other, each ending in a ragged collar near the top. Returns the top point.
 */
export function sheaths(ctx, m, base, h, r0, r1, n, { phase = 0, lean = [0, 0, 0] } = {}) {
  const { pal, rng } = ctx, axis = y => add(add(base, [0, y, 0]), mul(lean, (y / h) ** 2 * h)), rad = y => mix(r0, r1, (y / h) ** 0.8) * (1 + 0.35 * smooth(h * 0.08, 0, y))
  m.at()
  // The foot starts in a point just under the ground, so the stem is closed when seen from below.
  tube(m, [axis(-r0 * 0.15), ...Array.from({ length: 9 }, (_, i) => axis(i / 8 * h))], { keepRoot: true, sides: ctx.sides(10), radius: t => t ? rad(t * h) * 0.9 : 0, paint: (t, a, p) => m.root(axis(Math.max(0, t * h)), [0, 1, 0], false).bind(t * 0.5, phase).flex(0).skin(0.3, 0.4).glow().ink(pal.stemAt(t * 0.6), ctx.ground(p)) })
  for (let i = 0; i < n; i++) {
    const a0 = i * 2.4 + rng.range(-0.3, 0.3), span = TAU * rng.range(0.72, 0.9), top = h * mix(0.55, 1, (i + 1) / n) * rng.range(0.92, 1.02), out = (n - i) * r1 * 0.05, seed = rng.range(0, 30)
    surface(m, ctx.k(20, 8), ctx.k(14, 6), (u, v) => {
      const a = a0 + (u - 0.5) * span, e = Math.abs(u - 0.5) * 2, yt = top * (1 - 0.18 * e ** 1.5) - (1 - Math.cos((u - 0.5) * span)) * r1 * 0.6, y = v * yt, r = rad(y) + out + smooth(yt - h * 0.07, yt, y) * r1 * 0.3 * (0.6 + e), c = axis(y)
      return [c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r]
    }, {
      thin: true, paint: (u, v, p) => {
        const e = Math.abs(u - 0.5) * 2, y = p[1] - base[1], streak = fbm(u * 26 + seed, v * 2, seed, 2), dry = smooth(0.82, 1, v) * 0.6 + smooth(0.85, 1, e) * 0.5
        m.root(axis(y), [0, 1, 0], false).bind(clamp(y / h) * 0.5, phase).flex(0).skin(0.35, 0.45).glow().ink(ctx.mark(mixc(scale(pal.stemAt(clamp(0.15 + y / h * 0.7 + streak * 0.3)), 0.8 + 0.4 * streak), scale(pal.base, 0.9), dry), p, y / h), ctx.ground(p) * (0.55 + 0.45 * v))
      },
    })
  }
  return axis(h)
}

/** A woody trunk ringed by old leaf scars. Returns the top. */
export function ringed(ctx, m, base, h, r0, r1, { phase = 0, lean = [0, 0, 0] } = {}) {
  const { pal, rng } = ctx, rings = rng.range(18, 34), axis = y => add(add(base, [0, y, 0]), mul(lean, (Math.max(0, y) / h) ** 2 * h)), nk = ctx.k(30, 12), pts = [axis(-r0 * 0.15), ...Array.from({ length: nk + 1 }, (_, i) => axis(i / nk * h))]
  m.at()
  tube(m, pts, { keepRoot: true, sides: ctx.sides(16), radius: t => t ? mix(r0, r1, t) * (1 + 0.5 * smooth(0.1, 0, t)) * (1 + 0.06 * smooth(0.5, 1, Math.sin(t * rings * TAU))) : 0, paint: (t, a, p) => { const k = smooth(0.6, 1, Math.sin(t * rings * TAU)); m.root(axis(t * h), [0, 1, 0], false).bind(t * 0.35, phase).flex(0).skin(0.15, 0.35).glow(pal.glow, k * 0.25 * ctx.veins * ctx.lit).ink(ctx.mark(mixc(pal.stemAt(t * 0.7), pal.rim, k * 0.18), p, t), ctx.ground(p) * (0.75 + 0.25 * (1 - k))) } })
  return axis(h)
}

/**
 * One beaked boat with its flames. f: { o, y along the beak, z the open side }. L its length.
 * o: { width, depth, beak, flames, flameLen, tongue, band }. Flames rise from inside it; a tongue points out along the beak.
 */
export function boat(ctx, m, f, L, o, { phase = 0, amp = 0.05, along = 0.5, reach = Infinity } = {}) {
  const { pal, rng } = ctx, lit = ctx.lit, K = 24, sp = []; let q = [0, 0, 0]
  for (let k = 0; k <= K; k++) { const v = k / K, a = o.beak * v * v; sp.push(q); q = add(q, [0, Math.cos(a) / K, Math.sin(a) / K]) }
  const spine = v => { const x = clamp(v) * K, i = Math.min(K - 1, Math.floor(x)); return lerp(sp[i], sp[i + 1], x - i) }
  const wv = v => o.width * Math.sin(Math.PI * clamp(v) ** 0.55) ** 0.9
  m.at(f, L)
  slab(ctx, m, (x, v) => { const c = spine(v), w = wv(v), X = -x; return [c[0] + X * w, c[1] - Math.abs(X) * w * 0.15, c[2] + (X * X - 1) * w * o.depth] }, {
    nx: 12, nv: 20, lip: 3, thick: (x, v) => 0.035 * (1 - 0.5 * Math.abs(x)) * (1 - 0.6 * v) + 0.008,
    paint: (zone, x, v, p) => {
      const ax = Math.abs(x), cloud = fbm(p[0] * 5 + phase * 9, p[1] * 5, p[2] * 5, 2)
      m.flex(amp, along + v * 0.2, phase)
      if (zone === 0) m.skin(0.4, 0.75, 0.1).ink(mixc(mixc(pal.discAt(clamp(0.45 + v * 0.3 + cloud * 0.15)), pal.rim, smooth(0.72, 1, v) * 0.85), pal.leafAt(0.45), smooth(0.86, 1, ax) * o.band), 0.6 + 0.4 * v).glow(pal.glow2, smooth(0.85, 1, v) * 0.3 * lit)
      else if (zone === 1) m.skin(0.55, 0.8, 0.1).ink(pal.discAt(clamp(0.1 + v * 0.5 + ax * 0.3 + cloud * 0.1)), 0.45 + 0.4 * v).glow(pal.glow, (1 - smooth(0.1, 0.6, v)) * 0.6 * lit)
      else m.skin(0.5, 0.7).ink(o.band ? pal.leafAt(0.5) : pal.rim, 0.85).glow()
    },
  })
  // Blades of flame rise from inside, fanned; the youngest is still short.
  for (let i = 0; i < o.flames; i++) {
    const t = (i + 0.5) / o.flames - 0.5, base = add(spine(0.3 + 0.12 * i / o.flames), [t * o.width * 0.6, 0, -o.width * o.depth * 0.5]), d = norm([t * 0.9, 0.35 + rng.range(-0.1, 0.15), 1]), l = Math.min(reach, o.flameLen * rng.range(0.75, 1.15) * (1 - Math.abs(t) * 0.5))
    flame(ctx, m, base, d, l, l * 0.11, { phase, amp, along: along + 0.15, twist: rng.range(-1.2, 1.2), tone: 0 })
  }
  if (o.tongue) flame(ctx, m, add(spine(0.35), [0, 0, -o.width * o.depth * 0.4]), norm([0, 0.9, 0.55]), Math.min(reach, o.flameLen * 0.9), o.flameLen * 0.06, { phase, amp, along: along + 0.15, twist: 0.4, tone: 1 })
  m.at()
}
/** A narrow, cupped, twisting blade, dark at its foot and lit at its point. Local units of the current frame. tone 1: the tongue, in the plant's own light. */
function flame(ctx, m, p, d, L, w, { phase, amp, along, twist, tone }) {
  const { pal } = ctx, N = 10, pts = [], side0 = norm(cross(d, [1, 0, 0])); let q = p, e = d
  for (let i = 0; i <= N; i++) { pts.push(q); q = mad(q, e, L / N); e = norm(add(e, mul(side0, Math.sin(i * 0.6 + twist) * 0.05))) }
  surface(m, ctx.k(5, 3), ctx.k(N, 6), (u, v) => {
    const k = Math.round(v * N), c = pts[k], t = norm(sub(pts[Math.min(N, k + 1)], pts[Math.max(0, k - 1)])), a = twist * v, sx = norm(cross(t, side0)), s = add(mul(sx, Math.cos(a)), mul(side0, Math.sin(a))), n = cross(s, t), x = (u - 0.5) * 2
    const wd = w * Math.sin(Math.PI * Math.min(1, v * 1.15 + 0.04)) ** 0.6 * (1 - v) ** 0.35 * (tone ? 0.7 + 0.6 * Math.exp(-(((v - 0.82) / 0.08) ** 2)) : 1)
    return add(c, add(mul(s, x * wd), mul(n, x * x * wd * 0.35)))
  }, { thin: true, paint: (u, v) => { const c = tone ? mixc(pal.glow, pal.tip, v * 0.5) : v < 0.5 ? mixc(pal.discAt(0.55), pal.rim, v * 2) : mixc(pal.rim, pal.tip, (v - 0.5) * 2); m.flex(amp, along + v * (1 - along) * 0.6, phase).skin(0.8, 0.6).ink(c, 0.7 + 0.3 * v).glow(tone ? pal.glow : pal.glow2, smooth(0.25, 1, v) * (tone ? 0.9 : 0.7) * ctx.lit) } })
}

/**
 * Boats stacked in a zigzag on a rachis that rises (hang = false) or hangs (hang = true). base, dir: where the stack starts.
 * Returns nothing; every boat opens to the sky whichever way the rachis runs.
 */
export function zigzag(ctx, m, base, dir, side, n, L, o, { phase = 0, bf = 0, hang = false, step = 0.9 } = {}) {
  const { pal, rng } = ctx, nodes = []; let p = base, d = norm(dir)
  const seg = L * step * (hang ? 0.85 : 0.6)
  for (let i = 0; i <= n; i++) { nodes.push(p); const s = i % 2 ? 1 : -1; p = add(mad(p, d, seg * (1 - i / n * 0.35)), mul(side, s * seg * 0.35)); if (hang) d = steer(d, [0, -1, 0], 0.08); if (p[1] < L * 0.9) { n = i + 1; nodes.push(p); break } }
  if (n < 1) return
  const pts = []; for (let i = 0; i < nodes.length - 1; i++) for (let k = 0; k < 4; k++) pts.push(lerp(nodes[i], nodes[i + 1], k / 4)); pts.push(nodes[nodes.length - 1])
  const amp = L * 0.25, len = pts.length - 1
  // The rachis is a stem, so the boats ride it rather than the trunk, and a beat never stretches it.
  m.at().bind(bf, phase); const at = pathAt(pts)
  tube(m, pts, { keepRoot: true, sides: ctx.sides(7), radius: t => L * 0.05 * (1 - 0.55 * t), paint: t => m.root(at(t), [0, 1, 0], false).flex(amp, t * 0.6, phase).skin(0.35, 0.6).ink(mixc(pal.stemAt(0.7), pal.disc, t * 0.6), 0.75).glow(pal.glow, 0.25 * ctx.lit) })
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? -1 : 1, k = 1 - i / n * 0.45, along = (i + 0.5) / n * 0.6, out = norm(add(mul(side, s), mul(d, hang ? 0.15 : 0.55))), up = norm(sub([0, 1, 0], mul(out, out[1]))), y = norm(add(out, [0, hang ? 0.25 : 0.35, 0])), z = norm(sub(up, mul(y, up[0] * y[0] + up[1] * y[1] + up[2] * y[2])))
    // Flames stop short of the boats stacked above, or every beat would push them through.
    const room = Math.min(Infinity, ...nodes.slice(i + 1, Math.min(n, i + 3)).map(q => Math.hypot(q[0] - nodes[i][0], q[1] - nodes[i][1], q[2] - nodes[i][2]))) * 0.75 / (L * k)
    m.bind(bf, phase); boat(ctx, m, { o: nodes[i], y, z, x: cross(y, z) }, L * k, o, { phase: phase + i * 0.07, amp: amp / (L * k), along, reach: room })
  }
  void len
}
