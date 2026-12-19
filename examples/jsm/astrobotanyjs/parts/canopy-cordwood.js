// Cordwoods: a trunk of loose cords that twist together, splay into a skirt of roots and peel off into a spire of fine arms.
// Each arm ends in a great trumpet that streams filaments. Registers FORMS.cordspire, STEMS.cords, ORGANS.trumpet, COVERS.buds.
import { add, clamp, dirToLocal, frame, GOLDEN, lerp, mad, mix, mul, norm, rotate, smooth, steer, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { fbm } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS, limbTube } from './stems.js'
import { COVERS, onStems } from './covers.js'
import { ORGANS } from './organs.js'
import { arc, capTips, DOWN, closeRing, hold, letGo, limbPoints, lod, out, rail, shade, stalk as stalkTube, UP } from './canopy.js'

/** Trunk to a fork, a leader on to the top, arms by the golden angle that shorten upwards, fine twigs on the arms. */
FORMS.cordspire = (rng, g) => {
  const G = new Grower(rng), H = g.height, r = H * Math.min(g.girth, 0.06), a0 = rng.range(0, TAU), split = rng.range(0.26, 0.46)
  const trunk = G.limb([0, 0, 0], out(a0, g.lean * 0.45), H * split, { r0: r, r1: r * 0.8, steps: 12, wander: g.wander * 0.3, tip: false })
  const top = trunk.nodes[trunk.nodes.length - 1]
  const lead = G.limb(top.p, steer(trunk.dir, UP, 0.7), H * (1 - split) * rng.range(0.8, 0.98), { r0: r * 0.55, r1: H * 0.004, steps: 12, wander: g.wander * 0.5, rise: 0.4, depth: 1, from: top })
  lead.parent = trunk; lead.on = 1
  const n = Math.max(3, Math.round(g.arms)), atTop = Math.min(n, rng.int(2, 4)), props = g.props ?? 0
  for (let i = 0; i < n; i++) {
    const hi = i < atTop ? 0 : mix(0.12, 0.72, (i - atTop + rng.range(0.2, 0.8)) / Math.max(1, n - atTop)), parent = hi ? lead : trunk, q = hi ? G.at(lead, hi) : { p: top.p, r: top.r, len: top.len, phase: top.phase }
    const rise = hi * (1 - split) + split, tilt = mix(0.35, 1.25, g.spread) * mix(1.05, 0.55, hi) * rng.range(0.85, 1.15), L = H * mix(0.28, 0.56, g.spread) * mix(1.05, 0.45, hi) * rng.range(0.8, 1.15)
    const arm = G.limb(q.p, out(a0 + i * GOLDEN * (1 + rng.range(-0.05, 0.05)), tilt), L, { r0: q.r * (hi ? 0.62 : 0.5), r1: H * 0.003, steps: 10, wander: g.wander * 0.7, rise: 0.45 - g.droop * 1.1, depth: 1, from: q })
    arm.parent = parent; arm.on = hi || 1
    // Wide low arms drop cords to the ground, the way a banyan walks.
    if (props > 0.5 && tilt > 0.75 && rise < 0.75) arm.props = Array.from({ length: Math.round((props - 0.4) * 5 * rng.range(0.5, 1.2)) }, () => rng.range(0.3, 0.85))
    for (let k = 0, m = Math.round(g.tiers) + rng.int(1, 3); k < m; k++) {
      const f = G.at(arm, rng.range(0.3, 0.88)), d = norm(add(f.dir, add(mul(rng.dir(), 0.75), [0, 0.35 - g.droop * 0.4, 0])))
      const tw = G.limb(f.p, d, L * rng.range(0.22, 0.42), { r0: f.r * 0.6, r1: H * 0.0016, steps: 6, wander: g.wander, rise: 0.3, depth: 2, from: f, tip: rng.chance(0.3) })
      tw.parent = arm
    }
  }
  capTips(G, rng)
  const sk = G.done(); sk.cordspire = true; return sk
}

const idx = (fs, t) => { let lo = 0, hi = fs.length - 1; while (hi - lo > 1) { const k = (lo + hi) >> 1; if (fs[k].t <= t) lo = k; else hi = k } return t - fs[lo].t < fs[hi].t - t ? lo : hi }

/** One cord as a tube with its own radius per point. Q holds the limb sample each point belongs to (sway and colour).
 *  A cord lives as a stem round its own line: it thickens in place, so a root in the skirt never slides over the ground. */
function cord(ctx, m, P, W, Q, paint, i, cap = 'round') {
  const fs = frames(P)
  stalkTube(m.at(), fs, { sides: ctx.sides(7), cap, radius: t => W[idx(fs, t)], paint: (t, a, p) => { const q = Q[idx(fs, t)]; m.bind(q.flex, q.phase).flex(0); paint(q, a, p, i) } })
}

/**
 * Loose cords. On a trunk from the ground they splay into a skirt and run off over the ground as roots;
 * where an arm leaves, the cords nearest it peel away and become the arm. Any skeleton works; forks are best on cordspire.
 */
STEMS.cords = (ctx, m, sk) => {
  const rng = ctx.rng, pal = ctx.pal, n = Math.round(ctx.g.cords ?? rng.int(7, 12)), sign = rng.sign(), turns = rng.range(0.4, 1.6), thick = sk.limbs[0].nodes[0].r
  const made = new Map(), tone = rng.range(0.6, 0.95)
  const paint = (q, a, p, i) => { const c = pal.stemAt(q.t * 0.9 + 0.04), k = 0.78 + 0.3 * ((i * 0.618) % 1); m.glow().ink(ctx.mark(shade(c, k), p, q.t), ctx.ground(p) * (0.72 + 0.28 * smooth(-0.6, 0.8, Math.sin(a)))) }
  m.skin(0.2, 0.6)
  for (const l of sk.limbs) {
    const pts = limbPoints(ctx, l, 3), r0 = pts[0].r, L = rail(pts.map(q => q.p)), len = L.length, parent = l.parent && made.get(l.parent)
    // The dark core fills the gaps between cords and carries on alone where the limb is too fine for a rope.
    const core = m.n; limbTube(ctx, m, l, { sides: l.depth > 1 ? 6 : 10, swell: () => (r0 < thick * 0.2 ? 1 : 0.6), color: (t, T) => shade(pal.stemAt(T), r0 < thick * 0.2 ? 1 : tone * 0.6) })
    if (!l.depth && pts[0].p[1] < thick) closeRing(m.at(), core, ctx.sides(10), pts[0].p, norm(sub(pts[1].p, pts[0].p))) // no hole in the skirt from below
    if (r0 < thick * 0.2) { made.set(l, null); continue }
    let cords
    const pitch = len / (turns * (l.depth ? 0.6 : 1)) * sign
    if (parent) {
      const j = Math.round(clamp(l.on ?? 0) * (parent.P[0].length - 1)), toward = pts[Math.min(pts.length - 1, 3)].p
      const k = clamp(Math.round(n * (r0 / thick) ** 2 * 1.6), 2, Math.max(2, parent.P.length - 1))
      const pick = parent.P.map((P, i) => ({ p: P[Math.min(j, P.length - 1)], i })).sort((a, b) => Math.hypot(...sub(a.p, toward)) - Math.hypot(...sub(b.p, toward))).slice(0, k)
      cords = pick.map((c, i) => ({ a0: i / k * TAU + rng.range(-0.2, 0.2), k: rng.range(0.85, 1.1), start: c.p }))
    } else cords = Array.from({ length: l.depth === 0 && pts[0].p[1] < thick ? n : Math.max(3, Math.round(n * 0.5)) }, (_, i) => ({ a0: (i + rng.range(-0.2, 0.2)) / n * TAU, k: rng.range(0.8, 1.15), spread: r0 * rng.range(0.5, 2.4), tail: rng.chance(0.6) ? r0 * rng.range(1.5, 5) : 0 }))
    const foot = !parent && pts[0].p[1] < thick, footH = r0 * rng.range(2.2, 4.5), gap = Math.sin(Math.PI / Math.max(3, cords.length)), P = []
    cords.forEach((c, i) => {
      const path = [], W = [], Q = []
      for (let j = 0; j < pts.length; j++) {
        const f = L.fs[j], q = pts[j], s = f.t * len, a = c.a0 + TAU * s / pitch, R = q.r * (1 - 0.45 * gap), cs = Math.cos(a), sn = Math.sin(a), side = add(mul(f.x, cs), mul(f.z, sn))
        let p = mad(f.o, side, R), w = q.r * gap * 1.12 * c.k
        if (foot && s < footH) { const e = (1 - s / footH) ** 2.2; p = mad(p, norm([side[0], 0, side[2]]), c.spread * e); p[1] = mix(p[1], w * 0.25, e); w *= 1 + 0.5 * e }
        if (c.start) p = lerp(c.start, p, smooth(0, 0.3, f.t))
        path.push(p); W.push(w); Q.push(q)
      }
      // A root runs on over the ground before the cord climbs.
      if (foot && c.tail) { const o = path[0], w0 = W[0], N = 6; let d = norm([o[0], 0, o[2]]), p = o; const bend = rng.range(-0.5, 0.5); for (let j = 1; j <= N; j++) { d = norm(rotate(d, UP, bend / N)); p = [p[0] + d[0] * c.tail / N, -w0 * 0.35 * (j / N) ** 1.5, p[2] + d[2] * c.tail / N]; path.unshift(p); W.unshift(w0 * mix(1, 0.25, j / N)); Q.unshift(pts[0]) } }
      P.push(path.slice(foot && c.tail ? 6 : 0)); cord(ctx, m, path, W, Q, paint, i)
    })
    made.set(l, { P })
    // Prop roots: cords dropped from a wide arm that thicken where they reach the ground.
    if (l.props) for (const t of l.props) {
      const j = Math.round(t * (pts.length - 1)), q = pts[j], top = q.p, H = top[1], N = ctx.k(14, 6), wob = rng.range(0, 6), w0 = Math.max(q.r * 0.7, thick * 0.16), lean = rng.dir(), pair = []
      for (let c = 0; c < 2; c++) {
        const path = [], W = [], Q = []
        for (let s = 0; s <= N; s++) {
          const v = s / N, sway = Math.sin(wob + v * 4.5) * H * 0.025 * Math.sin(Math.PI * v), a = wob + c * Math.PI + v * 7, k = w0 * 0.55 * mix(1, 1.6, v ** 2)
          path.push([top[0] + lean[0] * H * 0.06 * v + sway + Math.cos(a) * k, H * (1 - v) - w0 * 0.3 * v, top[2] + lean[2] * H * 0.06 * v + Math.cos(wob + v * 3) * H * 0.02 * Math.sin(Math.PI * v) + Math.sin(a) * k])
          W.push(w0 * 0.62 * mix(0.55, 1.4, v ** 2)); Q.push({ ...q, flex: q.flex * (1 - v) ** 2 })
        }
        cord(ctx, m, path, W, Q, paint, j + c, 'none'); pair.push(path[N])
      }
      for (const e of pair) for (let k = 0, kk = rng.int(1, 3); k < kk; k++) {
        const a = rng.range(0, TAU), R2 = [], W2 = [], Q2 = []; let d = [Math.cos(a), 0, Math.sin(a)], p = e
        for (let s = 0; s <= 5; s++) { R2.push([p[0], H * 0.05 * (1 - s / 5) ** 2 - w0 * 0.2 * s / 5, p[2]]); W2.push(w0 * 0.9 * (1 - s / 6)); Q2.push({ ...q, flex: 0 }); d = norm(rotate(d, UP, rng.range(-0.4, 0.4))); p = mad(p, d, w0 * 1.2) }
        cord(ctx, m, R2, W2, Q2, paint, k, 'point')
      }
    }
  }
}

/** Closed buds of the trumpet on curling stalks: what the flowers were. */
COVERS.buds = (ctx, m, sk) => {
  const rng = ctx.rng, pal = ctx.pal, n = ctx.count(9 * (ctx.g.coverDensity ?? 1) * Math.sqrt(sk.limbs.length + 2) * 2), H = ctx.height
  m.at().skin(0.55, 0.6)
  const prof = [[0.22, 0], [0.55, 0.5], [0.92, 1.5], [0.9, 2.5], [0.55, 3.6], [0.12, 4.5], [0, 4.7]]
  onStems(ctx, sk, n, s => {
    const k0 = H * 0.0065 * rng.range(0.7, 1.3) * (ctx.g.coverLength ?? 1), stalk = k0 * rng.range(2.5, 5), hang = rng.chance(0.45), d0 = norm(add(s.n, mul(s.dir, 0.4))), ax = norm([-d0[2], 0, d0[0]])
    const pts = arc(s.p, d0, ax, stalk, hang ? 1.5 : -0.7, 5), e = pts[pts.length - 1], d = norm(sub(e, pts[pts.length - 2])), ph = s.phase + s.a / TAU
    // The stalk and its umbel are one piece, pivoting where it leaves the twig.
    m.bind(s.flex, s.phase); hold(m, s.p, d0)
    tube(m, pts, { sides: 4, radius: t => k0 * mix(0.3, 0.22, t), cap: 'none', paint: t => m.flex(stalk * 0.3, t * 0.4, ph).glow().ink(pal.stemAt(0.85 + 0.15 * t), 0.7 + 0.3 * t) })
    // An umbel: two to five buds of different ages on short pedicels from one point.
    for (let b = 0, nb = rng.int(2, 5); b < nb; b++) {
      const db = norm(add(d, mul(rng.dir(), 0.7))), k = k0 * (b ? rng.range(0.45, 0.85) : 1), pe = mad(e, db, k0 * (b ? 1.2 : 0.3))
      if (b) tube(m, [e, lerp(e, pe, 0.5), pe], { sides: 3, radius: () => k0 * 0.16, cap: 'none', paint: t => m.flex(stalk * 0.3, 0.4 + t * 0.1, ph).ink(pal.stemAt(0.95), 0.8) })
      turned(m, mad(pe, db, -k * 0.1), db, k, prof, { sides: ctx.sides(7), section: (a, v) => 1 + 0.14 * Math.cos(a * 5 + v * 5), paint: v => m.flex(stalk * 0.3, 0.5 + v * 0.5, ph).ink(pal.backAt(0.25 + v * 0.75), 0.55 + 0.45 * v).glow(pal.glow2, smooth(0.7, 1, v) * 0.7 * ctx.lit) })
    }
    letGo(m)
  }, { from: 0.4, minDepth: 1 })
}

/** Trumpet options, drawn once per plant. */
const trumpetOptions = (rng, g) => {
  const star = rng.chance(0.12)
  return {
    lobes: rng.int(5, 8), tubeLen: rng.range(1, 1.9), tubeR: rng.range(0.08, 0.14), flareLen: rng.range(0.8, 1.4), bell: star ? rng.range(2.4, 3.6) : rng.range(1.5, 2.5), lobeLen: star ? rng.range(0.4, 0.7) : rng.range(0.1, 0.26), notch: star ? rng.range(0.1, 0.25) : rng.range(0.01, 0.1),
    recurve: star ? rng.range(0.6, 1.5) : rng.range(0, 0.55), ruffle: rng.chance(0.65) ? rng.range(0.025, 0.09) : 0, point: star ? rng.range(0.8, 1.6) : rng.range(0.25, 0.8), pleat: rng.range(0.04, 0.24), twist: rng.range(-0.5, 0.5),
    tails: rng.chance(star ? 0.6 : 0.2) ? rng.range(0.8, 1.8) : 0, fil: Math.round(rng.range(14, 30) * (0.6 + (g.tendrils ?? 14) / 30)), filLen: rng.range(2.4, 4.2) * (g.tendrilLength ?? 1.4) / 1.4, stream: rng.range(0.45, 1), curl: g.curl ?? 0.6,
    guides: rng.chance(0.6) ? rng.range(0.5, 1) : 0, style: rng.chance(0.65), nod: rng.range(-0.3, 1.1), sepals: rng.int(3, 6), sepalLen: rng.range(0.3, 0.7), anther: rng.pick(['club', 'drop', 'ball', 'bead']),
  }
}

/** A long trumpet: calyx, narrow pleated tube, a bell that splits into recurved, ruffled lobes, a glowing throat and filaments that stream out. */
ORGANS.trumpet = (ctx, m, f, R, tip) => {
  const rng = ctx.rng, pal = ctx.pal, o = ctx.once('trumpet', r => trumpetOptions(r, ctx.g)), lit = ctx.lit, ph = rng.next(), seed = rng.range(0, 99)
  // Stalk: the flower nods away from the branch, some species hang, some face up.
  // Aim against the horizon: 0 looks straight out from the tree, 1 hangs, below 0 lifts.
  const nod = clamp(o.nod + rng.range(-0.3, 0.3), -0.45, 1.15), h0 = [f.y[0], 0, f.y[2]], hz = Math.hypot(h0[0], h0[2]) > 0.08 ? norm(h0) : norm([...rng.dir()].map((x, i) => i === 1 ? 0 : x))
  const goal = norm(rotate(hz, norm([-hz[2], 0, hz[0]]), -nod * Math.PI / 2)), axr = norm([f.y[1] * goal[2] - f.y[2] * goal[1], f.y[2] * goal[0] - f.y[0] * goal[2], f.y[0] * goal[1] - f.y[1] * goal[0]]), ax = Math.hypot(...axr) > 0 ? axr : [1, 0, 0]
  // A hanging flower is never longer than the drop beneath it (other families give it bigger heads).
  if (goal[1] < 0) R = Math.min(R, f.o[1] * 0.85 / (-goal[1] * (1 + o.tubeLen + o.flareLen + o.lobeLen) + 1e-3))
  const ang = Math.acos(clamp(f.y[0] * goal[0] + f.y[1] * goal[1] + f.y[2] * goal[2], -1, 1)), sl = R * (0.45 + 0.5 * ang / Math.PI), stalk = arc(f.o, f.y, ax, sl, ang, 8), sd = norm(sub(stalk[8], stalk[7]))
  // The stalk lives as a stem, so the flower rides its end instead of being left behind when the stalk beats.
  stalkTube(m.at(), stalk, { sides: ctx.sides(6), radius: t => R * mix(0.075, 0.05, t), cap: 'none', paint: t => m.flex(0).glow().ink(pal.stemAt(0.92 + t * 0.08), 0.8) })
  const F = frame(stalk[8], sd, rng.dir()), up = dirToLocal(F, UP), drift = dirToLocal(F, ctx.drift)
  // Profile of the corolla by arc length: (r, h, inward normal).
  const prof = [], N = 90, mouthH = o.tubeLen + o.flareLen
  let s = 0, last = null, sMouth = 0
  for (let i = 0; i <= N; i++) {
    const h = i / N * mouthH, k = clamp((h - o.tubeLen) / o.flareLen), r = mix(o.tubeR * 0.75, o.tubeR, Math.min(1, h / o.tubeLen)) + (1 - o.tubeR) * k ** o.bell
    const p = [r, h]; if (last) s += Math.hypot(p[0] - last[0], p[1] - last[1]); prof.push({ p, s }); last = p
  }
  sMouth = s
  { // the lobes carry on from the mouth and roll back
    const a = prof[N].p, b = prof[N - 1].p; let d = Math.atan2(a[0] - b[0], a[1] - b[1]), p = a; const M = 40, step = o.lobeLen / M
    for (let i = 1; i <= M; i++) { d += o.recurve / M * (0.4 + 1.6 * i / M); p = [p[0] + Math.sin(d) * step, p[1] + Math.cos(d) * step]; s += step; prof.push({ p, s }) }
  }
  const S = s
  for (let i = 0; i < prof.length; i++) { const a = prof[Math.max(0, i - 1)].p, b = prof[Math.min(prof.length - 1, i + 1)].p, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; prof[i].n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] }
  const look = x => { let lo = 0, hi = prof.length - 1; while (hi - lo > 1) { const k = (lo + hi) >> 1; if (prof[k].s <= x) lo = k; else hi = k } const A = prof[lo], B = prof[hi], u = B.s > A.s ? (x - A.s) / (B.s - A.s) : 0; return { r: mix(A.p[0], B.p[0], u), h: mix(A.p[1], B.p[1], u), n: [mix(A.n[0], B.n[0], u), mix(A.n[1], B.n[1], u)] } }
  const L = o.lobes, lobe = a => Math.abs(Math.cos(a * L / 2)) ** o.point, reach = a => sMouth * (1 - o.notch * (1 - lobe(a))) + (S - sMouth) * lobe(a) + (o.tails ? 0 : 0)
  const at = (u, v, inner) => {
    const a = u * TAU, e = lobe(a), x = v * reach(a), q = look(x), open = smooth(o.tubeLen * 0.6, sMouth, x)
    const pleat = 1 - o.pleat * (1 - e) * open * (1 - smooth(sMouth, S, x)) + 0.03 * Math.exp(-(((1 - e) * 14) ** 2)) * open, rr = q.r * pleat * (1 + 0.1 * e * smooth(sMouth, S, x))
    const fr = o.ruffle * smooth(sMouth * 0.85, S, x) * (Math.sin(a * L * 3 + ph * 6) + 0.5 * Math.sin(a * L * 7 + ph * 9)), th = inner ? 0.014 : 0, aa = a + o.twist * smooth(sMouth * 0.7, S, x) * (1 - e) * 0.4
    const r2 = rr + q.n[0] * (th + fr), h2 = q.h + q.n[1] * (th + fr)
    return [Math.cos(aa) * r2, h2, Math.sin(aa) * r2]
  }
  const q = lod({ ...ctx, organ: 'trumpet' }, R, o.lobes * 10 * 28 * 4 + o.fil * 280 + 1500), nu = L * Math.max(3, Math.round(ctx.k(10, 4) * q ** 0.25)), nv = Math.max(8, Math.round(ctx.k(28, 10) * q ** 0.25))
  m.at(F, R).flex(0)
  // Far away one thin sheet does for both faces.
  const far = ctx.detail < 0.3 || q < 0.25
  for (const inner of far ? [true] : [false, true]) {
    m.skin(inner ? 0.8 : 0.7, inner ? 0.55 : 0.4)
    surface(m, nu, nv, (u, v) => at(u, v, inner), {
      loop: true, flip: inner, thin: far, paint: (u, v, p) => {
        const a = u * TAU, e = lobe(a), x = v * reach(a), w = x / S, vein = Math.abs(Math.cos(a * L * 2.5)) ** 24 * smooth(0.15, 0.6, w), mid = Math.exp(-(((1 - e) * 9) ** 2)), cloud = fbm(p[0] * 3 + seed, p[1] * 3, p[2] * 3, 2)
        if (inner) {
          let c = pal.discAt(clamp(w * 1.1 + cloud * 0.18)); c = c.map((y, i) => mix(y, pal.rim[i], mid * 0.45 * smooth(0.4, 0.9, w)) * (0.82 + 0.3 * vein))
          // Nectar guides: speckles running up the lobe midlines into the throat.
          const sp = o.guides * mid ** 0.5 * smooth(0.12, 0.3, w) * smooth(0.62, 0.4, w) * smooth(0.55, 0.8, fbm(p[0] * 40 + seed, p[1] * 40, p[2] * 40, 1) * 0.5 + 0.5 + mid * 0.25)
          c = c.map((y, i) => mix(y, pal.tip[i] * 0.35 + pal.throat[i] * 0.5, sp))
          m.ink(c, 0.45 + 0.55 * smooth(0, 0.55, w)).glow(pal.glow, (smooth(0.35, 0, w) * 0.9 + vein * 0.35 * smooth(0.25, 0.7, w)) * lit)
        } else {
          let c = pal.backAt(clamp(w * 0.95 + cloud * 0.15)); c = c.map(y => y * (0.8 + 0.3 * mid))
          m.ink(c, 0.6 + 0.4 * w).glow(pal.glow, (mid * 0.3 + vein * 0.25) * smooth(0.3, 0.75, w) * smooth(1, 0.8, w) * lit)
        }
      },
    })
  }
  // Long thread tails from the lobe tips.
  if (o.tails) for (let i = 0; i < L; i++) {
    const a = i / L * TAU, p0 = at(a / TAU, 1, false), q = look(S), pts = [p0]; let d = norm([Math.cos(a) * Math.sin(Math.atan2(q.n[1], -q.n[0]) || 1), -0.3, Math.sin(a) * 0.5]), p = p0
    d = norm(sub(p0, at(a / TAU, 0.96, false)))
    const goalT = norm(add(add(mul(up, 0.4), mul(drift, 0.6)), mul(d, 0.3))), M = ctx.k(14, 6), len = o.tails * rng.range(0.7, 1.2)
    for (let j = 1; j <= M; j++) { d = steer(d, goalT, 2.2 / M); p = mad(p, d, len / M); pts.push(p) }
    tube(m, pts, { sides: ctx.sides(5), cap: 'point', radius: t => 0.022 * (1 - t * 0.7), paint: t => m.flex(len * 0.45, t, ph + i * 0.07).skin(0.7, 0.4).ink(pal.threadAt(0.3 + t * 0.7), 0.8).glow(pal.glow2, t ** 3 * 0.6 * lit) })
  }
  // Calyx: sepals that grip the foot of the tube.
  m.skin(0.4, 0.5)
  for (let i = 0; i < o.sepals; i++) {
    const a = (i + 0.5) / o.sepals * TAU + ph, d = [Math.cos(a), 0, Math.sin(a)], base = [d[0] * o.tubeR * 0.6, -0.05, d[2] * o.tubeR * 0.6], ax2 = [-d[2], 0, d[0]], pts = arc(base, norm(add([0, 1, 0], mul(d, 0.25))), ax2, o.sepalLen, -0.5, 6)
    surface(m, 4, 6, (u, v) => { const p = pts[Math.round(v * 6)], w = 0.09 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) * (1 - v * 0.6), s2 = (u - 0.5) * 2; return [p[0] + ax2[0] * s2 * w + d[0] * (0.012 + Math.abs(s2) * 0.02), p[1] + v * 0.0, p[2] + ax2[2] * s2 * w + d[2] * (0.012 + Math.abs(s2) * 0.02)] }, { thin: true, paint: (u, v) => m.ink(pal.stemAt(0.8 + v * 0.2), 0.6 + 0.4 * v).glow() })
  }
  // Filaments from deep in the throat, streaming out and away.
  const fil = Math.max(3, Math.round(o.fil * (ctx.detail < 0.3 ? 0.6 : 1) * Math.sqrt(q)))
  for (let i = 0; i < fil; i++) {
    const b = i * GOLDEN + rng.range(-0.2, 0.2), r0 = rng.range(0.02, 0.07), len = o.filLen * rng.range(0.55, 1.15), M = Math.max(6, Math.round(ctx.k(22, 8) * q ** 0.25)), pts = [], pr = ph + rng.range(-0.08, 0.08), wq = rng.range(0, 6), ws = rng.range(0.6, 1.6)
    let p = [Math.cos(b) * r0, o.tubeLen * 0.45, Math.sin(b) * r0], d = norm([Math.cos(b) * 0.06, 1, Math.sin(b) * 0.06])
    const out2 = norm([Math.cos(b), 0, Math.sin(b)]), goal2 = norm(add(add(mul(up, o.stream), mul(drift, 0.45)), add(mul([0, 1, 0], 1 - o.stream * 0.5), mul(out2, 0.35))))
    for (let j = 0; j <= M; j++) {
      const t = j / M; pts.push(p); p = mad(p, d, len / M)
      if (p[1] > mouthH * 0.8) { const wob = Math.sin(t * 5 * ws + wq) * 0.22 * t; d = norm(add(steer(d, goal2, 5.5 / M * (0.25 + t) * (0.5 + o.curl * 0.6)), [Math.cos(wq + t * 2) * wob, 0, Math.sin(wq + t * 2) * wob])) }
    }
    const fl = len * 0.45, wd = rng.range(0.02, 0.032)
    tube(m, pts, { sides: ctx.sides(5), cap: 'none', radius: t => wd * (1 - t * 0.55), paint: t => m.flex(fl, t, pr).skin(0.65, 0.5).ink(pal.threadAt(t * 0.9), 0.55 + 0.45 * smooth(0.2, 0.6, t)).glow(pal.glow2, t ** 4 * 0.5 * lit) })
    const e = pts[M], de = norm(sub(pts[M], pts[M - 1]))
    m.flex(fl, 1, pr); turned(m, mad(e, de, -wd * 0.5), de, wd * 1.6, PROFILES[o.anther], { sides: ctx.sides(6), paint: v => m.ink(pal.tip, 0.7 + 0.3 * v).glow(pal.glow2, 0.85 * lit) })
  }
  if (o.style) { // one stiff style with a lobed, lit stigma
    const h = mouthH * rng.range(1.05, 1.35), pts = [[0, o.tubeLen * 0.3, 0], [0.02, mouthH * 0.7, 0.01], [0.05, h, 0.03]], k = rng.int(3, 5)
    tube(m, pts, { sides: ctx.sides(6), radius: t => mix(0.035, 0.025, t), cap: 'none', paint: t => m.flex(0.15, t, ph).skin(0.5, 0.6).ink(pal.discAt(0.2 + t * 0.6), 0.7 + 0.3 * t).glow(pal.glow, t * 0.3 * lit) })
    for (let i = 0; i < k; i++) { const a = i / k * TAU; m.flex(0.15, 1, ph); turned(m, pts[2], norm([Math.cos(a), 1.2, Math.sin(a)]), 0.045, PROFILES.ball, { sides: ctx.sides(6), paint: v => m.ink(pal.tip, 0.8).glow(pal.glow, 0.9 * lit) }) }
  }
  m.at()
}
