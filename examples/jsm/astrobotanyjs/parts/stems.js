// How stems are built. Each takes (ctx, mesh, skeleton).
import { add, clamp, cross, curve, dist, mad, mix, mul, norm, perp, smooth, sub, TAU } from '../core/math.js'
import { frames, PROFILES, surface, tube, turned } from '../core/shapes.js'
import { implicit, limbField, PointGrid, smax } from '../core/implicit.js'
import { fbm, noise } from '../core/noise.js'

/** Tube along a limb with sway, radius and colour carried from its nodes. opts as tube(), plus swell(u, t) radius multiplier. */
export function limbTube(ctx, m, limb, { sides = 10, dense = 2, swell, color, glow, ...opts } = {}) {
  const pts = curve(limb.nodes.map(n => [...n.p, n.r, n.flex, n.phase, n.t]), Math.max(4, Math.round((limb.nodes.length - 1) * dense * ctx.fine))), at = (t, k) => { const f = clamp(t) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)); return mix(pts[i][k], pts[i + 1][k], f - i) }
  m.at(); const up = limb.dir ?? [0, 1, 0]
  tube(m, pts.map(p => p.slice(0, 3)), {
    sides: ctx.sides(sides), cap: 'round', keepRoot: true, ...opts,
    radius: t => at(t, 3) * (swell ? swell(t, at(t, 6)) : 1),
    paint: (t, a, p, n) => { const T = at(t, 6); m.root([at(t, 0), at(t, 1), at(t, 2)], up, false).bind(at(t, 4), at(t, 5)).flex(0); const g = glow?.(t, T, a, p); g ? m.glow(g[0], g[1]) : m.glow(); m.ink(ctx.mark(color ? color(t, T, a, p) : ctx.pal.stemAt(T), p, T), ctx.ground(p)); },
  })
}

export const STEMS = {
  smooth(ctx, m, sk) { m.skin(0.25, 0.45); for (const l of sk.limbs) limbTube(ctx, m, l, { sides: l.depth ? 9 : 16 }) },

  /** Deep flutes running the length of the stem, like a twisted column. */
  ribbed(ctx, m, sk) {
    const n = ctx.rng.int(9, 18), tw = ctx.rng.range(-2.4, 2.4); m.skin(0.2, 0.35)
    for (const l of sk.limbs) { const k = l.depth ? Math.max(5, Math.round(n * 0.5)) : n; limbTube(ctx, m, l, { sides: k * 4, twist: tw, section: a => 1 - 0.16 * Math.abs(Math.cos(a * k / 2)) ** 1.5, color: (t, T, a) => { const c = ctx.pal.stemAt(T), d = Math.abs(Math.cos(a * k / 2)) ** 3; return c.map(x => x * (1 - d * 0.55)) } }) }
  },

  /** Nodes and internodes: bamboo, horsetail. */
  jointed(ctx, m, sk) {
    const step = ctx.rng.range(0.07, 0.13); m.skin(0.25, 0.55)
    for (const l of sk.limbs) limbTube(ctx, m, l, { sides: 12, dense: 5, swell: (t, T) => { const u = T / step % 1; return 0.82 + 0.3 * Math.exp(-((u - 0.5) ** 2) * 70) + 0.12 * Math.sin(u * Math.PI) }, color: (t, T) => { const u = T / step % 1, c = ctx.pal.stemAt(T), b = Math.exp(-((u - 0.5) ** 2) * 90); return c.map((x, i) => mix(x, ctx.pal.rim[i], b * 0.8)) } })
  },

  /** Separate cords that twist together and splay at the foot. */
  strands(ctx, m, sk) {
    const n = ctx.rng.int(7, 13), tw = ctx.rng.range(0.6, 2.6) * ctx.rng.sign(); m.skin(0.15, 0.5)
    for (const l of sk.limbs) {
      if (l.depth) { limbTube(ctx, m, l, { sides: 8 }); continue }
      limbTube(ctx, m, l, { sides: 8, swell: () => 0.5, color: () => ctx.pal.base })
      const raw = curve(l.nodes.map(q => [...q.p, q.r, q.flex, q.phase, q.t]), Math.round(26 * ctx.fine)), fs = frames(raw.map(p => p.slice(0, 3)))
      for (let i = 0; i < n; i++) {
        const path = fs.map((f, j) => { const a = i / n * TAU + tw * f.t * 2, splay = 1 + 0.9 * Math.exp(-f.t * 7), r = raw[j][3] * 0.86 * splay; return add(f.o, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))) })
        const w = TAU / n * 0.62
        tube(m, path, { keepRoot: true, sides: ctx.sides(8), flat: 0.62, radius: t => raw[Math.round(t * (raw.length - 1))][3] * w * (1 + 0.5 * Math.exp(-t * 8)) * mix(1, 0.75, t), cap: 'round', paint: (t, a, p) => { const q = raw[Math.round(t * (raw.length - 1))]; m.root(q, [0, 1, 0], false).bind(q[4], q[5]).glow().ink(ctx.mark(ctx.pal.stemAt(q[6]), p, q[6]), ctx.ground(p) * (0.72 + 0.28 * clamp(Math.sin(a) + 0.5))) } })
      }
    }
  },

  /** A hollow trunk eaten into a net, holes sized to the limb they sit on. */
  lattice(ctx, m, sk, { open = 1 } = {}) {
    const rng = ctx.rng, field = limbField(sk, { blend: 0.9, cut: false }), thick = sk.limbs.reduce((a, l) => Math.max(a, l.nodes[l.nodes.length >> 1].r), 0), cell = thick / (ctx.detail > 0.75 ? 11 : ctx.detail > 0.4 ? 7.5 : 5), holes = ctx.g.holes ?? 0.5
    const seeds = new PointGrid(thick * 1.2), k = mix(0.8, 1.3, holes), tall = rng.range(1.1, 1.8)
    for (const l of sk.limbs) {
      const fs = frames(l.nodes.map(n => n.p)), L = fs.length_; let s = 0, row = 0
      while (s < L) {
        const f = s / L * (fs.length - 1), i = Math.min(fs.length - 2, Math.floor(f)), u = f - i, r = mix(l.nodes[i].r, l.nodes[i + 1].r, u), o = add(fs[i].o, mul(sub(fs[i + 1].o, fs[i].o), u)), gap = Math.max(r * k, cell * 2.2), n = Math.max(3, Math.round(TAU * r / gap))
        for (let q = 0; q < n; q++) { const a = (q + row * 0.5 + rng.range(-0.24, 0.24)) / n * TAU, p = add(mad(o, fs[i].y, rng.range(-0.22, 0.22) * gap * tall), add(mul(fs[i].x, Math.cos(a) * r), mul(fs[i].z, Math.sin(a) * r))); if (!seeds.near(p[0], p[1], p[2], gap * 0.5).length) seeds.add(p, { gap, y: fs[i].y }) }
        s += gap * tall * 0.86; row++
      }
    }
    const web = mix(0.15, 0.085, holes), P = [], N = [], Q = []
    const sink = { n: 0, v(x, y, z, nx, ny, nz) { P.push(x, y, z); N.push(nx, ny, nz); return this.n++ }, quad(a, b, c, d) { Q.push(a, b, c, d) } }
    const { cell: usedCell } = implicit(sink, {
      min: field.min, max: field.max, cell,
      near(x, y, z, R) {
        const body = field.near(x, y, z, R); if (!body) return null
        const list = seeds.near(x, y, z, R + thick * 1.5)
        return (X, Y, Z) => {
          const d = body(X, Y, Z); if (d > cell * 3) return Math.max(d, -Y)
          let f1 = 1e9, f2 = 1e9, g = thick
          for (const e of list) { const dx = X - e.p[0], dy = Y - e.p[1], dz = Z - e.p[2], ax = dx * e.data.y[0] + dy * e.data.y[1] + dz * e.data.y[2], v = Math.sqrt(dx * dx + dy * dy + dz * dz - ax * ax * 0.55); if (v < f1) { f2 = f1; f1 = v; g = e.data.gap } else if (v < f2) f2 = v }
          const wall = Math.max(g * 0.11, cell * 0.85), shell = Math.abs(d + wall) - wall
          return Math.max(smax(shell, (f2 - f1) * 0.5 - Math.max(g * web * open, cell * 0.7), g * 0.16), -Y)
        }
      },
    })
    // Drop disconnected voxel specks cut off at thin tips so lattice stems never float pieces.
    const vn = sink.n, up = new Int32Array(vn).map((_, i) => i), find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
    for (let i = 0; i < Q.length; i += 4) for (let j = 1; j < 4; j++) { const a = find(Q[i]), b = find(Q[i + j]); if (a !== b) up[a] = b }
    const low = new Map(), cnt = new Map()
    for (let i = 0; i < vn; i++) { const r = find(i); low.set(r, Math.min(low.get(r) ?? 1e9, P[i * 3 + 1])); cnt.set(r, (cnt.get(r) ?? 0) + 1) }
    const floorY = Math.max(usedCell * 2.5, ctx.height * 0.015)
    let hasGrounded = false, biggest = -1, biggestN = 0
    for (const [r, ly] of low) { if (ly < floorY) hasGrounded = true; const c0 = cnt.get(r) ?? 0; if (c0 > biggestN) { biggestN = c0; biggest = r } }
    const at = new Int32Array(vn).fill(-1)
    m.at()
    for (let i = 0; i < vn; i++) {
      const r = find(i)
      if (hasGrounded ? low.get(r) >= floorY : r !== biggest) continue
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], w = field.where(x, y, z), p = [x, y, z], deep = smooth(0.02, 0.55, -w.d / w.r), c = ctx.pal.stemAt(w.t)
      m.skin(0.3, 0.45).root(w.axis, [0, 1, 0], false).bind(w.flex, w.phase).flex(0).ink(ctx.mark(c.map((v, q) => mix(v, ctx.pal.base[q], deep * 0.7)), p, w.t), ctx.ground(p) * (1 - deep * 0.45))
      ctx.veins ? m.glow(ctx.pal.glow, deep * ctx.veins) : m.glow()
      at[i] = m.v(x, y, z, N[i * 3], N[i * 3 + 1], N[i * 3 + 2])
    }
    for (let i = 0; i < Q.length; i += 4) if (at[Q[i]] >= 0) m.quad(at[Q[i]], at[Q[i + 1]], at[Q[i + 2]], at[Q[i + 3]])
  },

  /** One continuous fleshy body, forks melted together, lightly folded. */
  flesh(ctx, m, sk) {
    const thick = sk.limbs.reduce((a, l) => Math.max(a, l.nodes[0].r), 0), o = ctx.rng.range(0, 90), fold = ctx.rng.range(0.05, 0.16) * thick, field = limbField(sk, { blend: 1.1, shape: (d, x, y, z) => d + fold * fbm(x / thick * 1.6 + o, y / thick * 0.45, z / thick * 1.6, 2) })
    implicit(m.at(), { min: field.min, max: field.max, cell: thick / (ctx.detail > 0.75 ? 8 : 5), near: field.near, write(x, y, z) { const w = field.where(x, y, z), p = [x, y, z]; m.skin(0.4, 0.55).root(w.axis, [0, 1, 0], false).bind(w.flex, w.phase).flex(0).glow().ink(ctx.mark(ctx.pal.stemAt(w.t), p, w.t), ctx.ground(p)) } })
  },

  /** Clear tubes. Lit vessels wind up the inside, and you watch the pulses climb. */
  glass(ctx, m, sk) {
    const n = ctx.rng.int(2, 4), tw = ctx.rng.range(1, 4) * ctx.rng.sign()
    for (const l of sk.limbs) {
      const raw = curve(l.nodes.map(q => [...q.p, q.r, q.flex, q.phase, q.t]), Math.round(30 * ctx.fine)), fs = frames(raw.map(q => q.slice(0, 3))), row = t => raw[Math.round(t * (raw.length - 1))], k = l.depth ? 1 : n
      for (let i = 0; i < k; i++) tube(m, fs.map((f, j) => { const a = i / k * TAU + tw * f.t * 2, r = k > 1 ? raw[j][3] * 0.46 : 0; return add(f.o, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))) }), { keepRoot: true, sides: ctx.sides(6), radius: t => row(t)[3] * (k > 1 ? 0.15 : 0.3) * (1 + 0.35 * Math.sin(t * 60 + i)), paint: (t, a, p) => { const q = row(t); m.skin(0.5, 0.7).root(q, [0, 1, 0], false).bind(q[4], q[5]).flex(0).ink(ctx.pal.discAt(0.3 + 0.6 * q[6])).glow(i % 2 ? ctx.pal.glow2 : ctx.pal.glow, 0.85 * ctx.lit) } })
      const sides = ctx.sides(l.depth ? 10 : 20)
      surface(m.at(), sides, raw.length - 1, (u, v) => { const j = Math.round(v * (raw.length - 1)), f = fs[j], a = u * TAU, r = raw[j][3] * (1 + 0.04 * Math.sin(a * 5 + v * 9)); return add(f.o, add(mul(f.x, Math.cos(a) * r), mul(f.z, Math.sin(a) * r))) }, { loop: true, glass: true, paint: (u, v, p) => { const q = raw[Math.round(v * (raw.length - 1))]; m.skin(0.85, 0.95, 0.15).root(q, [0, 1, 0], false).bind(q[4], q[5]).flex(0).glow().ink(ctx.pal.stemAt(0.3 + 0.7 * q[6]), ctx.ground(p)) } })
    }
  },

  /** Overlapping plates. */
  scaled(ctx, m, sk) {
    m.skin(0.15, 0.4)
    for (const l of sk.limbs) {
      limbTube(ctx, m, l, { sides: 12, swell: () => 0.9 })
      if (l.depth > 1) continue
      const fs = frames(l.nodes.map(n => n.p)), L = fs.length_; let s = L * 0.01, row = 0
      while (s < L * 0.96) {
        const f = s / L * (fs.length - 1), i = Math.min(fs.length - 2, Math.floor(f)), q = l.nodes[i], r = mix(q.r, l.nodes[i + 1].r, f - i), n = Math.max(5, Math.round(ctx.k(11))), w = r * Math.PI / n * 1.25, o = add(fs[i].o, mul(sub(fs[i + 1].o, fs[i].o), f - i))
        const sr = ctx.g?.facets > 0 ? 0.66 : ctx.g?.square > 0 ? 0.76 : 0.84
        for (let j = 0; j < n; j++) { const a = (j + row % 2 * 0.5) / n * TAU, side = add(mul(fs[i].x, Math.cos(a)), mul(fs[i].z, Math.sin(a))), p = mad(o, side, r * sr); m.bind(q.flex, q.phase); turned(m, p, norm(add(fs[i].y, mul(side, 0.38))), w, [[0.95, 0], [1, 0.9], [0.6, 2], [0, 2.7]], { sides: 4, section: t => (Math.abs(Math.cos(t)) * 0.75 + 0.35), paint: v => m.glow().ink(ctx.mark(ctx.pal.stemAt(clamp(q.t + v * 0.25)), p, q.t), 0.55 + v * 0.45) }) }
        s += w * 1.35; row++
      }
    }
  },
}
