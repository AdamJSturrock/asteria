// Shared kit of team orders2: hand-built stems, curved paths, soft blades. Each family's own organs live in src/parts/orders2-*.js.
import { add, clamp, cross, dot, mad, mix, mul, norm, perp, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { frames, surface, tube } from '../core/shapes.js'

export const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
export const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k]
export const around = (F, a) => add(mul(F.x, Math.cos(a)), mul(F.z, Math.sin(a)))
/** A point on a surface of revolution round frame F: radius r, height y, angle a. */
export const onRing = (F, r, y, a) => add(F.o, add(mul(around(F, a), r), mul(F.y, y)))

/** A limb for limbTube from bare points: radius, sway and rhythm run from the first point to the last. */
export const limbOf = (pts, { r0, r1, f0 = 0, f1 = 1, ph = 0, taper = 1, flare = 0, depth = 1 }) => ({
  nodes: pts.map((p, i) => { const t = i / (pts.length - 1); return { p, r: mix(r0, r1, t ** taper) * (1 + flare * Math.exp(-t * 9)), flex: mix(f0, f1, t), phase: ph, t: mix(f0, f1, t) } }),
  dir: norm(sub(pts[pts.length - 1], pts[pts.length - 2])), depth,
})

/** The same path with its points spaced evenly along it. Stems take each ring's centre by its share of the points, so uneven points would
 *  set rings swelling about a centre further along the stem than the ring itself. */
export function even(pts, n = pts.length - 1) {
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(...sub(pts[i], pts[i - 1])))
  const out = []; let j = 0
  for (let i = 0; i <= n; i++) { const s = L[L.length - 1] * i / n; while (j < L.length - 2 && L[j + 1] < s) j++; const t = (s - L[j]) / (L[j + 1] - L[j] || 1); out.push(add(pts[j], mul(sub(pts[j + 1], pts[j]), clamp(t)))) }
  return out
}

/** Leave p along d and bend round axis by `turn` radians over length L. Optional pull towards goal and a slow wobble. */
export function arcPts(p, d, L, n, { axis, turn = 0, goal, pull = 0, wob = 0, q = 0 } = {}) {
  const pts = []; d = norm(d)
  for (let i = 0; i <= n; i++) {
    const t = i / n; pts.push(p); p = mad(p, d, L / n)
    if (axis && turn) d = rotate(d, axis, turn / n)
    if (goal && pull) d = steer(d, goal, pull / n)
    if (wob) d = norm(add(d, [Math.cos(q + t * 6) * wob, Math.sin(q * 1.7 + t * 5) * wob * 0.6, Math.sin(q + t * 6) * wob]))
  }
  return pts
}

/** Frames along a path whose z faces `face` as nearly as it can: x across, y along, z out of the upper side. */
export function faceFrames(pts, face) {
  const N = pts.length - 1
  return pts.map((p, i) => { const y = norm(sub(pts[Math.min(N, i + 1)], pts[Math.max(0, i - 1)])); let x = cross(y, face); x = Math.hypot(...x) < 1e-5 ? perp(y) : norm(x); return { o: p, x, y, z: cross(x, y) } })
}

/**
 * A soft blade along a midrib in world space. width(v) metres either side, face: where its upper side looks.
 * ink(v, e) colour by length and distance from the midrib. ruffle and cup in widths. flex in metres, along 0 at the stalk.
 */
export function blade(ctx, m, pts, face, width, { ruffle = 0, waves = 5, cup = 0, veins = 7, ink, glow = 0.4, flex = 0.1, phase = 0, nu = 10, soft = 0.7, along = [0, 1], lift } = {}) {
  const fr = faceFrames(pts, face), N = pts.length - 1, pal = ctx.pal
  surface(m, ctx.k(nu, 4), N, (u, v) => {
    const f = fr[Math.round(v * N)], s = (u - 0.5) * 2, e = Math.abs(s), w = width(v)
    const z = cup * e * e * w + ruffle * w * e ** 2 * Math.sin(v * waves * TAU + (s > 0 ? 0 : 1.3)) + (lift ? lift(v, s) * w : 0)
    return add(f.o, add(mul(f.x, s * w), mul(f.z, z)))
  }, {
    thin: true, paint: (u, v) => {
      const e = Math.abs(u - 0.5) * 2, rib = 1 - smooth(0, 0.07, e), vein = Math.abs(Math.sin((v * veins - e * 0.8) * Math.PI)) ** 18 * (1 - e)
      m.flex(flex, mix(along[0], along[1], v), phase).skin(soft, 0.5).ink(ink ? ink(v, e) : pal.leafAt(clamp(0.15 + v * 0.6 + e * 0.2)), 0.6 + 0.4 * v).glow(pal.glow, clamp(rib * 0.5 + vein * 0.5) * glow * ctx.lit)
    },
  })
}

/**
 * Give every vertex written since `from` its own pivot: fn([x, y, z]) -> [point, axis, part], world space; part false makes it stem.
 * A part that flares out of something it stands in pivots on the edge of the region it grows from, so its foot stays put in that body
 * while the rest of it beats; flesh that should swell with what it sits on, but not beat, becomes stem about that body's own root.
 */
export function repivot(m, from, fn) {
  for (let i = from; i < m.n; i++) { const [r, a, part = true] = fn([m.posA[i * 3], m.posA[i * 3 + 1], m.posA[i * 3 + 2]]), j = i * 7; m.rootA[j] = r[0]; m.rootA[j + 1] = r[1]; m.rootA[j + 2] = r[2]; m.rootA[j + 3] = a[0]; m.rootA[j + 4] = a[1]; m.rootA[j + 5] = a[2]; m.rootA[j + 6] = part ? 1 : 0 }
}

/**
 * Hold what grows out of a body by that body. Vertices since `from` inside the round region about F's axis (radius r, below height top)
 * become stem and swell with the body, about root(p) -> [point, axis]; the rest pivot on the nearest point of the region's skin, in
 * steps fine enough that neighbours move alike but few enough to stay cheap. Feet stay put while the free part beats.
 */
export function hold(m, from, F, r, top, root, steps = 120) {
  const snap = (v, s) => Math.round(v / s) * s
  repivot(m, from, p => {
    const d = sub(p, F.o), x = dot(d, F.x), y = dot(d, F.y), z = dot(d, F.z), e = Math.hypot(x, z)
    if (e <= r && y <= top) return [...root(p), false]
    const q = snap(Math.atan2(z, x), TAU / steps), k = snap(Math.min(e, r), r / 8), h = snap(Math.min(y, top), Math.max(top, r) / 8)
    return [add(F.o, add(mul(F.y, h), add(mul(F.x, Math.cos(q) * k), mul(F.z, Math.sin(q) * k)))), F.y]
  })
}

/** A tube that is stem: each ring swells about its own centre and never beats, so a twig or a thread does not stretch like a head. */
export function stemTube(m, path, opts = {}) {
  const fs = path[0].o ? path : frames(path), at = new Map(fs.map(f => [f.t, f])), paint = opts.paint
  m.at(); return tube(m, fs, { ...opts, keepRoot: true, paint: (t, a, p, n) => { const f = at.get(t) ?? fs[fs.length - 1]; m.root(f.o, f.y, false); paint?.(t, a, p, n) } })
}

/** Room on a plant for things that move each on their own: hits(balls, ...own) asks whether any ball [centre, radius] touches one
 *  taken by something other than its owners, take(balls, owner) claims them. */
export function room() {
  const all = []
  return { hits: (balls, ...own) => balls.some(([c, r]) => all.some(([q, k, id]) => !own.includes(id) && Math.hypot(c[0] - q[0], c[1] - q[1], c[2] - q[2]) < r + k)), take: (balls, id) => { for (const b of balls) all.push([...b, id]); return true } }
}

export { clamp, dot }
