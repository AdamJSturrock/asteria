// Shared kit for the asterid families: stalks, hairs, little orbs and walking along a finished skeleton.
import { add, clamp, cross, dist, dot, len, lerp, mad, mix, mul, norm, perp, steer, sub, TAU } from '../core/math.js'
import { frames, surface, tube, turned } from '../core/shapes.js'
import { leaf } from './leaves.js'
import { stock } from '../grow.js'

export const out = (a, tilt) => [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]
/** Bend axis that makes a limb heading out at azimuth a arch outwards and down (positive angle). */
export const droop = a => [Math.sin(a), 0, -Math.cos(a)]
export const UP = [0, 1, 0], DOWN = [0, -1, 0]

/** A point of a finished skeleton limb (after done()), with flex, phase and t. */
export function nodeAt(limb, t) {
  const N = limb.nodes, f = clamp(t) * (N.length - 1), i = Math.min(N.length - 2, Math.floor(f)), u = f - i, a = N[i], b = N[i + 1], o = { dir: norm(sub(b.p, a.p)), p: lerp(a.p, b.p, u) }
  for (const k of ['r', 'flex', 'phase', 't']) o[k] = mix(a[k] ?? 0, b[k] ?? 0, u)
  return o
}
/** A side direction round a stem: angle a about dir. */
export const around = (dir, a) => { const x = perp(dir), z = cross(dir, x); return norm(add(mul(x, Math.cos(a)), mul(z, Math.sin(a)))) }

/** The path of a stalk that leaves p along d and turns towards goal: { pts, end, dir }. */
export function stalkPath(p, d, goal, L, turn = 2.6, steps = 9) {
  const pts = []; let q = p, e = norm(d)
  for (let i = 0; i <= steps; i++) { pts.push(q); q = mad(q, e, L / steps); e = steer(e, goal, turn / steps * (0.45 + i / steps)) }
  return { pts, end: pts[steps], dir: norm(sub(pts[steps], pts[steps - 1])) }
}
/**
 * A stalk that leaves p along d and turns towards goal, the way a fruit or flower stalk does. World space, on the current bind.
 * Returns { pts, end, dir }. along runs 0..to over it, so whatever hangs from it carries on from `to`. It is built as a stem, so it
 * never stretches and what hangs from its end stays on it.
 */
export function stalk(ctx, m, p, d, goal, L, w, { turn = 2.6, color, sway = 0, phase = 0, to = 0.25, steps = 9 } = {}) {
  const s = stalkPath(p, d, goal, L, turn, steps)
  m.at(); stemTube(m, s.pts, { sides: ctx.sides(6), cap: 'none', radius: t => w * (1.2 - t * 0.4) * (1 + 0.7 * Math.exp(-t * 14)), paint: t => m.flex(sway, t * to, phase).skin(0.3, 0.45).ink(color ? color(t) : ctx.pal.stemAt(0.55 + t * 0.4), 0.7 + 0.3 * t).glow() })
  return s
}

/** Fine hairs along a path (world points), standing off it, swaying with along. */
export function hairs(ctx, m, pts, n, L, w, { from = 0, to = 1, along = t => t, sway = 0.3, phase = 0, color, lean = 0.3, glow = 0, bind } = {}) {
  const N = pts.length - 1, rng = ctx.rng
  for (let i = 0; i < n; i++) {
    const t = mix(from, to, (i + rng.next()) / n), j = Math.min(N - 1, Math.floor(t * N)), d = norm(sub(pts[j + 1], pts[j])), s = around(d, i * 2.39996 + rng.range(-0.4, 0.4)), l = L * rng.range(0.6, 1.2)
    if (bind) m.bind(...bind(t)) // on a stem, each hair takes the stem's sway where it stands
    turned(m, pts[j], norm(add(s, mul(d, lean))), w, [[1, 0], [0.6, l / w * 0.5], [0, l / w]], { sides: 3, paint: v => m.flex(sway * l, along(t), phase).ink(color ? color(v) : ctx.pal.threadAt(0.2 + v * 0.8), 0.6 + 0.4 * v).glow(ctx.pal.glow, v * glow * ctx.lit) })
  }
}

/** A closed round body in the current local frame: c centre, r radius, s squash [x, y, z]. paint(u, v, p, n). */
export function orb(ctx, m, c, r, paint, { s = [1, 1, 1], nu = 16, nv = 9, glass = false, bump } = {}) {
  return surface(m, ctx.k(nu, 7), ctx.k(nv, 5), (u, v) => { const a = u * TAU, b = v * Math.PI, k = r * (bump ? bump(a, b) : 1); return [c[0] + Math.cos(a) * Math.sin(b) * k * s[0], c[1] - Math.cos(b) * k * s[1], c[2] + Math.sin(a) * Math.sin(b) * k * s[2]] }, { loop: true, glass, paint })
}

/** Leaf frame at a stem point: grows along y, faces up. */
export const leafFrame = (o, y) => { y = norm(y); let z = sub(UP, mul(y, y[1])); z = Math.hypot(...z) < 1e-4 ? perp(y) : norm(z); return { o, y, z, x: cross(y, z) } }

/** Evenly spaced positions along a limb, t from a to b, gap in metres. */
export function along(limb, a, b, gap, fn) {
  const L = limb.nodes.at(-1).len - limb.nodes[0].len || 1, n = Math.max(1, Math.floor(L * (b - a) / gap))
  for (let i = 0; i < n; i++) fn(nodeAt(limb, a + (b - a) * (i + 0.5) / n), i, n)
}

/** A sheet with a colour on each face, th apart: the outside faces along the grid's normal, the inside is flipped. */
export function twoFaced(m, nu, nv, pos, th, outPaint, inPaint, { loop = true } = {}) {
  const e = 1e-3, nrm = (u, v) => { const n = cross(sub(pos(u, Math.min(1, v + e)), pos(u, Math.max(0, v - e))), sub(pos(u + e, v), pos(u - e, v))), l = len(n); return l > 1e-12 ? mul(n, 1 / l) : [0, 0, 0] }
  surface(m, nu, nv, (u, v) => mad(pos(u, v), nrm(u, v), th * 0.5), { loop, paint: outPaint })
  surface(m, nu, nv, (u, v) => mad(pos(u, v), nrm(u, v), -th * 0.5), { loop, flip: true, paint: inPaint })
}

/** Run fn, then turn down the glow of everything it drew (leaves light up less than the organs that should). */
export function quiet(m, k, fn) { const from = m.n; fn(); for (let i = from; i < m.n; i++) m.glowA[i * 4 + 3] *= k }

/**
 * A leaf on its stalk. leaf() starts the blade `stalk` along its frame, so on its own it hangs in the air off the stem: the petiole
 * runs from just inside the stem to the blade, on the leaf's own pivot, so stalk and blade bend, beat and sway as one.
 */
export function stalked(ctx, m, f, size, shape, opts = {}) {
  const st = opts.stalk ?? 0.15, phase = opts.phase ?? 0
  leaf(ctx, m, f, size, shape, opts)
  if (st > 0) tube(m, [[0, -0.05, 0], [0, st * 0.5, 0.004], [0, st + 0.06, 0.01]], { sides: ctx.sides(5), cap: 'none', radius: t => 0.02 * (1.3 - t * 0.5), paint: t => m.flex(0.14, 0, phase).ink(ctx.pal.leafAt(0.15 + t * 0.1), 0.7).glow() })
  m.at()
}

const wid = (w, v) => { const f = clamp(v) * (w.length + 1), i = Math.floor(f), a = i === 0 ? 0 : w[i - 1] ?? 0, b = w[i] ?? 0, t = f - i; return mix(a, b, t * t * (3 - 2 * t)) }
/** Points over a leaf blade drawn by leaf() on frame f, each with the room it takes up. */
export function leafCloud(f, size, o, stalk = 0.15) {
  const out = []
  for (let j = 1; j <= 6; j++) for (const x of [-1, -0.5, 0, 0.5, 1]) {
    const v = j / 6, w = wid(x < 0 ? o.left : o.right, v) * o.wide * 0.5 + 0.012, k = x * w * size, y = (stalk + v) * size, z = (Math.abs(x) ** 1.6 * w * o.cup * 2 + o.curl * v * v * 0.4) * size
    out.push({ p: add(add(add(f.o, mul(f.x, k)), mul(f.y, y)), mul(f.z, z)), r: size * 0.07, far: v > 0.3 })
  }
  return out
}
/**
 * Room on a plant, so parts that move by themselves are placed where they touch nothing else: a leaf that lies through
 * another leaf or a head slides through it as soon as either beats or sways. Parts are clouds of points, stems capsules,
 * heads slabs round their axis. fits(cloud) is true when the cloud keeps `gap` clear of all of them.
 */
export function room(gap) {
  const groups = [], caps = [], slabs = []
  const capsule = (p, [a, b, ra, rb]) => { const ab = sub(b, a), t = clamp(dot(sub(p, a), ab) / (dot(ab, ab) || 1)); return dist(p, mad(a, ab, t)) - mix(ra, rb, t) }
  const ball = cloud => { let c = [0, 0, 0]; for (const q of cloud) c = add(c, q.p); c = mul(c, 1 / (cloud.length || 1)); let r = 0; for (const q of cloud) r = Math.max(r, dist(q.p, c) + q.r); return { c, r } }
  return {
    stems(limbs) { for (const l of limbs) for (let i = 1; i < l.nodes.length; i++) caps.push([l.nodes[i - 1].p, l.nodes[i].p, l.nodes[i - 1].r, l.nodes[i].r, l]); return this },
    slab(c, n, rho, lo, hi) { slabs.push({ c, n, rho, lo, hi }); return this },
    /** but: a limb to leave out, the one the part grows from. */
    fits(cloud, but) {
      const b = ball(cloud), near = groups.filter(g => dist(g.c, b.c) < g.r + b.r + gap)
      for (const { p, r, far } of cloud) {
        for (const g of near) for (const q of g.pts) if (dist(p, q.p) < r + q.r + gap) return false
        for (const s of slabs) { const d = sub(p, s.c), h = dot(d, s.n); if (h > s.lo - gap - r && h < s.hi + gap + r && len(sub(d, mul(s.n, h))) < s.rho + gap + r) return false }
        if (far) for (const c of caps) if (c[4] !== but && capsule(p, c) < r + gap) return false
      }
      return true
    },
    add(cloud) { if (cloud.length) groups.push({ ...ball(cloud), pts: cloud }); return this },
  }
}

/**
 * A tube built as a stem, not a part: every ring pivots on the centre line, so it swells with the plant and never stretches. A head
 * on its end then sits on a ring that stays put; on a stalk built as a part it slides off the end whenever the plant breathes or beats.
 * World space: call m.at() first.
 */
export function stemTube(m, pts, opts = {}) {
  const fs = frames(pts), ring = t => { let i = 0; while (i < fs.length - 1 && fs[i + 1].t <= t + 1e-9) i++; return fs[i] }
  return tube(m, fs, { ...opts, keepRoot: true, paint: (t, a, p, n) => { const f = ring(t); m.root(f.o, f.y, false); opts.paint?.(t, a, p, n) } })
}

/**
 * Roots, with the sprawling kind made of stems. The core draws each sprawl root as a part pivoted at its first point, so its forks
 * pull apart when the plant beats. Its tubes are written ring by ring, so each ring is pivoted on its own centre instead, and the
 * roots swell with the plant and never stretch. Left as drawn if the rings do not check out.
 */
export function roots(ctx, m, sk) {
  const from = m.n; stock.roots(ctx, m, sk)
  if (ctx.genome.roots !== 'sprawl') return
  const n = ctx.sides(10), P = m.posA, R = m.rootA; if ((m.n - from) % n) return
  const centre = i => { const c = [0, 0, 0]; for (let k = 0; k < n; k++) for (let j = 0; j < 3; j++) c[j] += P[(i + k) * 3 + j] / n; return c }
  const rings = []
  for (let i = from; i < m.n; i += n) { const c = centre(i), d = Array.from({ length: n }, (_, k) => Math.hypot(P[(i + k) * 3] - c[0], P[(i + k) * 3 + 1] - c[1], P[(i + k) * 3 + 2] - c[2])); if (Math.max(...d) > Math.min(...d) * 1.6 + 1e-6) return; rings.push(c) }
  rings.forEach((c, r) => { const a = norm(sub(rings[Math.min(rings.length - 1, r + 1)], rings[Math.max(0, r - 1)])); for (let k = 0; k < n; k++) { const j = (from + r * n + k) * 7; R[j] = c[0]; R[j + 1] = c[1]; R[j + 2] = c[2]; R[j + 3] = a[0] || 0; R[j + 4] = a[1] || 1; R[j + 5] = a[2] || 0; R[j + 6] = 0 } })
}

/** Whether another limb of the skeleton grows out of limb l: it starts on l's centre line, above l's own foot. */
export const hasChild = (limbs, l) => limbs.some(c => { if (c === l) return false; const p = c.nodes[0].p; if (p[1] <= l.nodes[0].p[1] + l.nodes[0].r) return false; for (let i = 1; i < l.nodes.length; i++) { const a = l.nodes[i - 1], b = l.nodes[i], ab = sub(b.p, a.p), t = clamp(dot(sub(p, a.p), ab) / (dot(ab, ab) || 1)); if (dist(p, mad(a.p, ab, t)) < mix(a.r, b.r, t) * 0.6 + 1e-6) return true } return false })
