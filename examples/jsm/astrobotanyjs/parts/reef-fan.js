// Sea fans: a horny net grown by space colonisation in one sheet, where every branch end that comes near another branch fuses with it.
import { add, clamp, cross, dist, dot, len, mad, mix, mul, norm, smooth, steer, sub, TAU } from '../core/math.js'
import { tube, turned } from '../core/shapes.js'
import { PointGrid } from '../core/implicit.js'
import { blend } from '../core/color.js'
import { FORMS } from '../core/skeleton.js'
import { STEMS, limbTube } from './stems.js'
import { COVERS } from './covers.js'
import { ORGANS } from './organs.js'
import { GROWTHS } from './growths.js'
import { evenLimb, onSkin, segField, skeletonSegs, treeSkeleton } from './reef-kit.js'

/** A flat hash grid for 2D points. */
class Grid2 {
  constructor(s) { this.s = s; this.m = new Map() }
  key(x, y) { return Math.floor(x / this.s) * 92821 + Math.floor(y / this.s) }
  add(x, y, i) { const k = this.key(x, y), l = this.m.get(k); l ? l.push(i) : this.m.set(k, [i]) }
  each(x, y, r, fn) { const s = this.s; for (let i = Math.floor((x - r) / s); i <= Math.floor((x + r) / s); i++) for (let j = Math.floor((y - r) / s); j <= Math.floor((y + r) / s); j++) { const l = this.m.get(i * 92821 + j); if (l) for (const n of l) fn(n) } }
}

/**
 * Space colonisation in a plane: attractors scattered inside a shape pull the nearest node towards them and die when reached.
 * Then each branch end that ends near a node of another branch fuses with it, which closes the net. Returns { nodes, links }.
 */
function colonise(rng, { inside, box, spacing, root, start, maxNodes = 6000, tie = 0.2 }) {
  const A = [], di = spacing * 4.5, dk = spacing * 1.1, step = spacing * 0.55
  for (let n = 0, tries = 0; tries < 40000 && n < 3000; tries++) { const x = mix(box[0], box[2], rng.next()), y = mix(box[1], box[3], rng.next()); if (inside(x, y)) { A.push([x, y]); n++ } }
  const nodes = [{ x: root[0], y: root[1], up: -1, kids: 0 }], grid = new Grid2(di), alive = A.map(() => true)
  grid.add(root[0], root[1], 0)
  // A short trunk first, so the fan has a stem to rise from.
  for (let y = root[1] + step; y < start; y += step) { nodes.push({ x: root[0] + rng.range(-0.1, 0.1) * step, y, up: nodes.length - 1, kids: 0 }); nodes[nodes.length - 2].kids++; grid.add(nodes.at(-1).x, y, nodes.length - 1) }
  for (let it = 0; it < 300 && nodes.length < maxNodes; it++) {
    const pull = new Map()
    A.forEach((a, i) => {
      if (!alive[i]) return
      let best = -1, bd = di; grid.each(a[0], a[1], di, n => { const d = Math.hypot(nodes[n].x - a[0], nodes[n].y - a[1]); if (d < bd) { bd = d; best = n } })
      if (best < 0) return
      if (bd < dk) { alive[i] = false; return }
      const v = pull.get(best) ?? [0, 0, 0]; v[0] += (a[0] - nodes[best].x) / bd; v[1] += (a[1] - nodes[best].y) / bd; v[2]++; pull.set(best, v)
    })
    if (!pull.size) break
    for (const [n, v] of pull) {
      const l = Math.hypot(v[0], v[1]); if (l < 0.25 * v[2] || nodes[n].kids > 2) continue
      const q = nodes[n], x = q.x + v[0] / l * step + rng.range(-0.08, 0.08) * step, y = q.y + v[1] / l * step + rng.range(-0.08, 0.08) * step
      nodes.push({ x, y, up: n, kids: 0 }); q.kids++; grid.add(x, y, nodes.length - 1)
      if (nodes.length >= maxNodes) break
    }
  }
  // Fuse: a branch end joins the nearest node it is not closely related to.
  const depthOf = nodes.map(() => 0); let len = nodes.map(() => 0)
  for (let i = 1; i < nodes.length; i++) { const u = nodes[i].up; depthOf[i] = depthOf[u] + 1; len[i] = len[u] + Math.hypot(nodes[i].x - nodes[u].x, nodes[i].y - nodes[u].y) }
  const path = (a, b) => { let p = a, q = b; while (p !== q) { if (depthOf[p] >= depthOf[q]) p = nodes[p].up; else q = nodes[q].up; if (p < 0 || q < 0) return 1e9 } return len[a] + len[b] - 2 * len[p] }
  const links = [], reach = spacing * 2.4
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].kids) continue
    let best = -1, bd = reach; grid.each(nodes[i].x, nodes[i].y, reach, n => { if (n === i) return; const d = Math.hypot(nodes[n].x - nodes[i].x, nodes[n].y - nodes[i].y); if (d < bd && path(i, n) > d * 3 + spacing * 3) { bd = d; best = n } })
    if (best >= 0) { links.push([i, best]); nodes[i].fused = true; nodes[i].ties = 1; nodes[best].ties = (nodes[best].ties ?? 0) + 1 }
  }
  // Neighbouring ribs grow into each other sideways as well, which turns a fan of ribs into a mesh.
  for (let i = 1; i < nodes.length; i++) {
    const q = nodes[i], u = nodes[q.up]; if ((q.ties ?? 0) || !rng.chance(tie)) continue
    const dx = q.x - u.x, dy = q.y - u.y, dl = Math.hypot(dx, dy) || 1; let best = -1, bd = spacing * 1.9
    grid.each(q.x, q.y, bd, n => { const o = nodes[n]; if (n === i || (o.ties ?? 0) > 1) return; const ex = o.x - q.x, ey = o.y - q.y, d = Math.hypot(ex, ey); if (d < spacing * 0.5 || d >= bd || Math.abs(ex * dx + ey * dy) / (d * dl) > 0.45) return; if (path(i, n) > d * 3 + spacing * 4) { bd = d; best = n } })
    if (best >= 0) { links.push([i, best]); q.ties = 1; nodes[best].ties = (nodes[best].ties ?? 0) + 1 }
  }
  return { nodes, links }
}

/**
 * The sheet a fan grows in: x across, y up, mapped onto a cupped, optionally twisted surface that faces the current.
 * Returns (x, y) -> [x, y, z] world.
 */
const sheet = ({ face, cup, twist, bow, tilt, W, H, o = [0, 0, 0], ripple, ph }) => (x, y) => {
  const s = y / H, a = face + twist * s, ax = [Math.cos(a), 0, Math.sin(a)], nz = [-Math.sin(a), 0, Math.cos(a)]
  const z = cup * x * x / W + bow * H * (s - 0.5) ** 2 + ripple * W * Math.sin(x / W * 5 + ph) * Math.sin(s * 4 + ph) + tilt * y
  return add(o, add(add(mul(ax, x), [0, y, 0]), mul(nz, z)))
}

/** Grow one fan into a list of 3D nodes and fused links. */
function fan(rng, g, H, W, opts) {
  const y0 = H * rng.range(0.08, 0.18), Hr = (H - y0) / 2, yc = y0 + Hr, wob = rng.range(0, 6), lobes = rng.int(2, 5), notch = rng.range(0, 0.18)
  const inside = (x, y) => { const s = (y - y0) / (H - y0), e = 1 + notch * Math.sin(Math.atan2(y - yc, x) * lobes + wob); return y > y0 * 1.2 && (x / (W * e)) ** 2 + ((y - yc) / (Hr * e)) ** 2 < 1 && Math.abs(x) < W * (0.15 + 1.6 * s) }
  const spacing = H * mix(0.042, 0.023, g.holes), { nodes, links } = colonise(rng, { inside, box: [-W, y0, W, H], spacing, root: [0, 0], start: y0, tie: mix(0.12, 0.3, g.holes) })
  const map = sheet({ W, H, ...opts })
  return { nodes: nodes.map(q => ({ p: map(q.x, q.y), up: q.up, fused: q.fused })), links, spacing }
}

/** Nodes of several fans as one tree; each fan's root hangs from a shared foot. */
function fanSkeleton(rng, g, plan) {
  const H = g.height, face = 0.4 + Math.PI / 2 + rng.range(-0.35, 0.35), all = [], links = []
  const one = (Hf, W, opts) => {
    const f = fan(rng, g, Hf, W, { face, cup: 0, twist: 0, bow: 0, tilt: 0, ripple: rng.range(0, 0.04), ph: rng.range(0, 6), ...opts }), off = all.length
    for (const q of f.nodes) all.push({ ...q, up: q.up < 0 ? (off ? 0 : -1) : q.up + off })
    for (const [a, b] of f.links) links.push([a + off, b + off])
    return f
  }
  if (plan === 'bouquet') {
    const n = rng.int(2, 4); for (let i = 0; i < n; i++) { const k = rng.range(0.6, 1); one(H * k, H * k * mix(0.3, 0.5, g.spread), { face: face + (i - (n - 1) / 2) * rng.range(0.6, 0.9), tilt: (i - (n - 1) / 2) * 0.35, cup: rng.range(0, 0.3) }) }
  } else if (plan === 'bowl') one(H, H * mix(0.5, 0.75, g.spread), { cup: rng.range(1.1, 1.7), bow: rng.range(0.1, 0.3) })
  else if (plan === 'twist') one(H, H * mix(0.32, 0.5, g.spread), { twist: rng.sign() * rng.range(1.2, 2.6), cup: rng.range(0, 0.2) })
  else one(H, H * mix(0.3, 1.0, g.spread ** 1.3), { cup: rng.range(0.05, 0.35), bow: rng.range(-0.1, 0.12), tilt: rng.range(-0.1, 0.1) })
  const rTip = H * g.girth, sk = treeSkeleton(rng, all, { rTip, exp: 2.4, stiff: 0.75, flare: 0.6, rMax: rTip * 7 })
  // Fused ends are not tips; bridges are short soft limbs between the two nodes they join.
  const at = new Map(); for (const l of sk.limbs) for (const q of l.nodes) if (!at.has(q.id) || at.get(q.id).r > q.r) at.set(q.id, q)
  sk.tips = sk.tips.filter(t => !all[t.node.id]?.fused)
  for (const [a, b] of links) {
    const A = at.get(a), B = at.get(b); if (!A || !B) continue
    const r = Math.min(A.r, B.r, rTip * 1.1), mid = (k, s = 0.5) => mix(A[k], B[k], s), sag = mul([0, -1, 0], dist(A.p, B.p) * rng.range(0.04, 0.16)), side = rng.sign()
    sk.limbs.push({ depth: 9, link: true, nodes: [0, 0.25, 0.5, 0.75, 1].map(s => ({ p: add(mad(A.p, sub(B.p, A.p), s), mul(sag, Math.sin(Math.PI * s) * side)), r: r * (1 + 0.35 * Math.abs(s - 0.5)), t: mid('t', s), flex: mid('flex', s), phase: mid('phase', s), len: mid('len', s), tip: 0 })) })
  }
  return sk
}

FORMS.seaFan = (rng, g) => fanSkeleton(rng, g, 'flat')
FORMS.fanBowl = (rng, g) => fanSkeleton(rng, g, 'bowl')
FORMS.fanTwist = (rng, g) => fanSkeleton(rng, g, 'twist')
FORMS.fanBouquet = (rng, g) => fanSkeleton(rng, g, 'bouquet')

/** A horny axis: dark and glossy at the midribs, paler and soft towards the fine net. Rooted in a flared crust. */
STEMS.gorgonin = (ctx, m, sk) => {
  const { pal } = ctx, H = ctx.height, r0 = sk.limbs[0]?.nodes[0].r ?? H * 0.02
  m.skin(0.45, 0.55)
  for (const l of sk.limbs) {
    const thin = l.nodes.reduce((a, q) => Math.max(a, q.r), 0) < r0 * 0.3
    const fine = thin || l.link ? { square: 0, facets: 0 } : {}
    limbTube(ctx, m, evenLimb(l), { sides: l.depth === 0 ? 10 : thin ? 5 : 7, dense: l.link ? 1.5 : 1.4, cap: l.link ? 'none' : 'round', ...fine, color: (t, T) => { const k = clamp(1 - (l.nodes[0].r / r0) * 1.4); return blend(pal.stemAt(clamp(T * 0.7 + 0.15)), pal.top, k * 0.5) } })
  }
  // Holdfast: a low lobed crust that grips the rock, closed underneath. Flesh of the trunk, so it swells with it rather than
  // beating like a head.
  m.at().root([0, 0, 0], [0, 1, 0], false).bind(0, 0).flex(0).glow().skin(0.3, 0.3); m.held = true
  const lob = ctx.rng.int(4, 7), ph = ctx.rng.range(0, 6)
  turned(m, [0, -r0 * 0.2, 0], [0, 1, 0], r0, [[0, 0], [1.9, 0], [1.75, 0.25], [1.35, 0.55], [1.1, 1], [1.0, 1.6]], { sides: ctx.sides(16), section: (t, v) => 1 + 0.35 * (1 - v) * Math.sin(t * lob + ph), paint: v => m.ink(pal.stemAt(0.02 + v * 0.12), 0.45 + 0.55 * v) })
  m.at()
}

/** Polyps all over the net: a short calyx and a cupped star of arms that opens or closes per colony and sways on its own. */
COVERS.fanPolyps = (ctx, m, sk) => {
  const { pal, rng } = ctx, H = ctx.height, size = H * 0.005 * (ctx.g.coverLength ?? 1), n = ctx.count(Math.round(1450 * (ctx.g.coverDensity ?? 1))), sides = ctx.detail > 0.4 ? 10 : 4, lobes = sides / 2
  const open = ctx.once('polyps', q => q.range(0.35, 1)), crown = k => [[0, -0.3], [0.42, 0], [0.46, 0.9], [0.56, 1.3], [mix(0.6, 1.15, k), mix(1.5, 1.95, k)], [mix(0.62, 1.3, k), mix(1.6, 2.2, k)], [mix(0.4, 0.85, k), mix(1.55, 2.05, k)], [0, 1.6]]
  const net = segField(skeletonSegs(sk), { floor: false })
  m.at().skin(0.75, 0.4)
  onSkin(ctx, sk, n, s => {
    const q = size * rng.range(0.75, 1.25), ph = rng.next(), k = clamp(open * rng.range(0.6, 1.15)), tone = rng.next()
    if (s.p[1] + s.n[1] * q * 2.2 < q) return
    // Arms that would rest on a strand passing by (not one joined here at the base) would slide on it as the two sway.
    const w = net.where(...mad(s.p, s.n, q * 2)), g = w.seg, v = sub(s.p, g.a), u = clamp(dot(v, g.d) / g.l2)
    if (g.limb !== s.limb && w.d < q * 1.8 && len(mad(v, g.d, -u)) - mix(g.ra, g.rb, u) > q * 0.3) return
    m.bind(s.at('flex'), s.at('phase'))
    turned(m, s.p, norm(add(s.n, mul(rng.dir(), 0.3))), q, crown(k), {
      sides, section: (t, v) => v > 0.45 && sides > 4 ? 0.35 + 0.65 * Math.abs(Math.cos(t * lobes / 2)) : 1,
      paint: v => m.flex(q * 1.4, v, ph).ink(v > 0.45 ? blend(pal.discAt(0.55 + tone * 0.4), pal.tip, (v - 0.45) * 1.3) : blend(pal.stemAt(0.8), pal.rim, 0.3), 0.5 + 0.5 * v).glow(pal.glow2, v > 0.6 ? 0.35 * ctx.lit : 0),
    })
  }, { from: 0.1, inset: 0.85 })
}

/** A free branch end: a swollen bud, paler and lit. */
ORGANS.fanBud = (ctx, m, f, R, tip) => {
  const { pal } = ctx, r = tip ? Math.min(R, tip.r) : R * 0.2
  m.skin(0.6, 0.6).flex(0)
  turned(m, mad(f.o, f.y, -r * 0.5), f.y, r, [[1, 0], [1.25, 1], [1.4, 2], [1.0, 3], [0, 3.4]], { sides: ctx.sides(7), paint: v => m.flex(r * 2, v, 0).ink(blend(pal.rim, pal.tip, v), 0.7 + 0.3 * v).glow(pal.glow, smooth(0.4, 1, v) * 0.8 * ctx.lit) })
  m.flex(0)
}

/** Threads let out along the top rim, all rising and then streaming the same way, like hair in a current. */
GROWTHS.rimThreads = (ctx, m, sk) => {
  const { pal, rng } = ctx, H = ctx.height, pool = []
  // The rim: high nodes with no net above them, so a thread rises straight out into open water.
  const all = sk.limbs.flatMap(l => l.nodes), gap = H * mix(0.042, 0.023, ctx.g.holes ?? 0.5) * 1.6
  for (const l of sk.limbs) if (!l.link) for (const q of l.nodes) if (q.p[1] > sk.height * 0.6 && !all.some(o => o.p[1] > q.p[1] + gap * 0.3 && Math.hypot(o.p[0] - q.p[0], o.p[2] - q.p[2]) < gap)) pool.push(q)
  const n = Math.min(pool.length, ctx.count(Math.round(rng.range(28, 56)))), L0 = H * rng.range(0.35, 0.7), lean = rng.range(0.4, 0.9), w0 = H * rng.range(0.003, 0.005)
  // A thread ends before it would lie across the net or its polyps, and combs past the threads before it: resting on each
  // other, two would slide apart as they stream. The hair keeps one rhythm; each thread leaves from its own rim node.
  const net = segField(skeletonSegs(sk), { floor: false }), keep = H * 0.03, comb = H * 0.03, beat = rng.next(), free = [...pool], laid = new PointGrid(comb)
  m.at()
  for (let i = 0; i < n && free.length; i++) {
    const t = free.splice(Math.floor(rng.next() * free.length), 1)[0], L = L0 * rng.range(0.6, 1.25), N = ctx.k(18, 7), pts = [], q = rng.range(0, 6)
    let p = t.p, d = norm([rng.range(-0.3, 0.3), 1, rng.range(-0.3, 0.3)])
    const blocked = p => p[1] < keep || (dist(p, t.p) > keep * 1.5 && net.where(...p).d < keep) || laid.near(p[0], p[1], p[2], H * 0.014).length > 0
    for (let j = 0; j <= N; j++) {
      if (j > 1 && blocked(p)) break; pts.push(p)
      const push = laid.near(p[0], p[1], p[2], comb).reduce((v, e) => { const o = sub(p, e.p), l = len(o) || 1e-9; return mad(v, o, 1 / (l * l)) }, [0, 0, 0])
      p = mad(p, d, L / N); d = norm(add(steer(d, norm(add(mul(ctx.drift, lean), [0, 0.3, 0])), 2.6 / N * (0.3 + j / N)), mul([Math.cos(q + j * 0.7), 0.3 * Math.sin(q + j), Math.sin(q + j * 0.9)], 0.05)))
      if (len(push) > 1e-9) d = steer(d, norm(push), 0.35)
    }
    if (pts.length < 5) continue
    for (const p of pts.slice(1)) laid.add(p, i)
    const Lr = L * (pts.length - 1) / N
    m.bind(t.flex, t.phase)
    tube(m, pts, { sides: ctx.sides(5), radius: s => w0 * (1.3 - 0.85 * s + 0.6 * Math.exp(-((s - 0.96) ** 2) * 500)), cap: 'point', paint: s => m.flex(Lr * 0.45, s, beat).skin(0.7, 0.5).ink(pal.threadAt(s), 0.6 + 0.4 * s).glow(pal.glow2, s > 0.9 ? 0.9 * ctx.lit : s * 0.12 * ctx.lit) })
  }
}
