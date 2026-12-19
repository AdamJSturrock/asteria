// Small alien things that grow where a tree would hold a cluster of leaves, cheap enough to have hundreds on one tree:
// lantern, beads, sac, tendril, crystal, frill, anemone, and the Earthly blossom and fruit they answer to.
//   FOLIAGE[kind](ctx, mesh, frame, size, o)   grows along +y of the frame, `size` its length in metres.
// o: { pivot, axis } the point every vertex grows from (share it with the twig it sits on), sway metres the far end may drift,
// phase, along0 where it starts on a longer swinging part, tone 0..1 colour shift, colour rgb to tint it.
import { clamp, mix, TAU } from '../core/math.js'
import { surface, turned } from '../core/shapes.js'

const PIP = [[0, 0], [0.9, 0.45], [0.9, 1.35], [0, 1.8]], PRISM = [[0, 0], [0.7, 0.05], [0.8, 1.6], [0.78, 2.2], [0, 3.2]]
const begin = (m, f, size, o) => { m.at(f, size); if (o.pivot) m.anchor(o.pivot, o.axis ?? f.y) }
const sway = (m, o, size, along) => m.flex((o.sway ?? size * 0.3) / size, (o.along0 ?? 0) + (1 - (o.along0 ?? 0)) * clamp(along), o.phase ?? 0)
/** A turned body about +y in the part's own units: profile [[radius, height], ...]. */
function lathe(m, profile, nu, opts, paint) {
  const n = profile.length - 1
  surface(m, nu, n, (u, v) => { const [r, y] = profile[Math.round(v * n)], a = u * TAU; return [Math.cos(a) * r, y, Math.sin(a) * r] }, { loop: true, ...opts, paint: (u, v, p) => paint(v, u, p) })
}
/** A thin thread from a to b in local units, bowed by `bow`. */
function thread(m, a, b, w, bow, paint) {
  surface(m, 1, 3, (u, v) => { const x = mix(a[0], b[0], v) + (u - 0.5) * w, y = mix(a[1], b[1], v), z = mix(a[2], b[2], v) + Math.sin(Math.PI * v) * bow; return [x, y, z] }, { thin: true, paint: (u, v) => paint(v) })
}

export const FOLIAGE = {
  /** A clear bulb on a short stem with a lit seed inside it. */
  lantern(ctx, m, f, size, o = {}) {
    const pal = ctx.pal, k = ctx.k(8, 6); begin(m, f, size, o)
    thread(m, [0, 0, 0], [0, 0.3, 0], 0.05, 0.03, v => sway(m, o, size, v * 0.3).skin(0.5, 0.5).ink(pal.threadAt(v)).glow())
    lathe(m, [[0.03, 0.28], [0.2, 0.36], [0.34, 0.55], [0.33, 0.78], [0.18, 0.96], [0, 1.02]], k, { glass: true }, v => sway(m, o, size, 0.3 + v * 0.7).skin(0.92, 1, 0.3).ink(pal.discAt(0.4 + v * 0.5)).glow(pal.glow, 0.04 * ctx.lit))
    thread(m, [0, 0.28, 0], [0, 0.6, 0], 0.025, 0, v => sway(m, o, size, 0.3 + v * 0.4).skin(0.6, 0.5).ink(pal.threadAt(v)).glow(pal.glow, v * 0.5 * ctx.lit)) // the seed hangs on a filament
    turned(m, [0, 0.58, 0], [0, 1, 0], 0.11, PIP, { sides: 4, paint: v => sway(m, o, size, 0.7).skin(0.7, 0.8).ink(pal.tip).glow(pal.glow2, 0.8 * ctx.lit) })
    m.at()
  },
  /** A short string of beads, smaller towards the end, the last one lit. */
  beads(ctx, m, f, size, o = {}) {
    const pal = ctx.pal, n = 3 + (ctx.detail > 0.5 ? 1 : 0); begin(m, f, size, o); let y = 0
    for (let i = 0; i < n; i++) { const s = 0.17 * (1 - i * 0.14), x = Math.sin(i * 1.3) * 0.08; turned(m, [x, y, 0], [x * 0.5, 1, 0], s, PIP, { sides: 5, paint: v => sway(m, o, size, (y + v * s * 1.8) / 1.1).skin(0.6, 0.75).ink(pal.nubAt(0.35 + 0.6 * i / n)).glow(pal.glow2, (i === n - 1 ? 0.9 : 0.15) * ctx.lit) }); y += s * 1.75 }
    m.at()
  },
  /** A soft bag, like a seed pod made of jelly, its veins lit. */
  sac(ctx, m, f, size, o = {}) {
    const pal = ctx.pal, k = ctx.k(8, 6), veins = 5; begin(m, f, size, o)
    surface(m, k, 5, (u, v) => { const a = u * TAU, r = [0.05, 0.22, 0.34, 0.32, 0.2, 0][Math.round(v * 5)] * (1 + 0.08 * Math.cos(a * veins)), y = [0, 0.18, 0.45, 0.72, 0.92, 1][Math.round(v * 5)]; return [Math.cos(a) * r, y, Math.sin(a) * r] },
      { loop: true, glass: true, paint: (u, v) => { const rib = Math.abs(Math.cos(u * TAU * veins / 2)) ** 12; sway(m, o, size, v).skin(0.9 - rib * 0.3, 0.9, 0.2).ink(pal.discAt(0.3 + v * 0.6)).glow(pal.glow, (0.15 + rib * 0.6) * Math.sin(Math.PI * v) * ctx.lit) } })
    m.at()
  },
  /** Three threads that curl as they grow, each ending in a spark. */
  tendril(ctx, m, f, size, o = {}) {
    const pal = ctx.pal, n = ctx.k(6, 4); begin(m, f, size, o)
    for (let i = 0; i < 3; i++) {
      const a0 = i / 3 * TAU + (o.tone ?? 0) * 3, s = 0.7 + 0.15 * i
      surface(m, 1, n, (u, v) => { const t = v, ang = a0 + t * 5, r = 0.08 + 0.18 * t, w = 0.035 * (1 - t * 0.8) * (u - 0.5); return [Math.cos(ang) * r + w, t * s, Math.sin(ang) * r - w] }, { thin: true, paint: (u, v) => sway(m, o, size, v).skin(0.7, 0.5).ink(pal.threadAt(v)).glow(pal.glow, (0.1 + v ** 3 * 0.9) * ctx.lit) })
    }
    m.at()
  },
  /** A cluster of glassy prisms. */
  crystal(ctx, m, f, size, o = {}) {
    const pal = ctx.pal; begin(m, f, size, o)
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + (o.tone ?? 0) * 5, d = [Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45]; turned(m, [0, 0, 0], i ? d : [0, 1, 0], (i ? 0.1 : 0.14), PRISM, { sides: 5, paint: v => sway(m, o, size, v).skin(0.85, 1, 0.6).ink(pal.nubAt(0.3 + v * 0.7)).glow(pal.glow, (0.15 + 0.7 * v ** 2) * ctx.lit) }) }
    m.at()
  },
  /** Two ruffled membranes, like a ruff of gills held to the light. */
  frill(ctx, m, f, size, o = {}) {
    const pal = ctx.pal, nu = ctx.k(8, 5); begin(m, f, size, o)
    for (const s of [-1, 1]) surface(m, nu, 3, (u, v) => { const a = (u - 0.5) * 2.2, r = v * 0.85, wave = Math.sin(u * 19 + s) * 0.09 * v * v; return [Math.sin(a) * r * 0.9, Math.cos(a) * r * 0.85, s * (wave + v * 0.14)] },
      { thin: true, paint: (u, v) => sway(m, o, size, v).skin(0.85, 0.5).ink(pal.discAt(0.25 + v * 0.7)).glow(pal.glow2, smooth01(v) ** 2 * 0.35 * ctx.lit) })
    m.at()
  },
  /** A little cup with a ring of short arms round its mouth. */
  anemone(ctx, m, f, size, o = {}) {
    const pal = ctx.pal, n = ctx.k(7, 5), k = ctx.k(4, 3); begin(m, f, size, o)
    lathe(m, [[0, 0], [0.12, 0.15], [0.2, 0.32], [0.22, 0.38], [0.1, 0.37], [0, 0.36]], n * 2, {}, v => sway(m, o, size, v * 0.35).skin(0.6, 0.6).ink(pal.discAt(0.2 + v * 0.6)).glow(pal.glow, v * 0.3 * ctx.lit))
    for (let i = 0; i < n; i++) { const a = i / n * TAU; surface(m, 1, k, (u, v) => { const r = 0.2 + v * 0.35, y = 0.38 + Math.sin(v * 2.2) * 0.35, w = 0.04 * (1 - v * 0.7) * (u - 0.5); return [Math.cos(a) * r - Math.sin(a) * w, y, Math.sin(a) * r + Math.cos(a) * w] }, { thin: true, paint: (u, v) => sway(m, o, size, 0.35 + v * 0.65).skin(0.7, 0.5).ink(pal.threadAt(v)).glow(pal.glow2, v ** 2 * 0.9 * ctx.lit) }) }
    m.at()
  },
  /** Five petals round a lit heart: the flowers of a flowering tree. colour sets the petals. */
  blossom(ctx, m, f, size, o = {}) {
    const pal = ctx.pal, c = o.colour ?? pal.disc, n = 5; begin(m, f, size, o)
    for (let i = 0; i < n; i++) { const a = i / n * TAU; surface(m, 1, 2, (u, v) => { const w = 0.22 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) * (u - 0.5) * 2, r = v * 0.5; return [Math.cos(a) * r - Math.sin(a) * w, 0.1 + v * v * 0.18, Math.sin(a) * r + Math.cos(a) * w] }, { thin: true, paint: (u, v) => sway(m, o, size, 0.5 + v * 0.5).skin(0.85, 0.4).ink(c.map((x, j) => mix(x, pal.rim[j], v * 0.3)), 0.8 + 0.2 * v).glow(pal.glow2, (1 - v) * 0.35 * ctx.lit) }) }
    turned(m, [0, 0.08, 0], [0, 1, 0], 0.07, PIP, { sides: 4, paint: () => sway(m, o, size, 0.5).skin(0.6, 0.7).ink(pal.throat).glow(pal.glow2, 0.8 * ctx.lit) })
    m.at()
  },
  /** A round fruit on a short stalk, lit from inside the further it has gone. colour sets the skin. */
  fruit(ctx, m, f, size, o = {}) {
    const pal = ctx.pal, c = o.colour ?? pal.tip, k = ctx.k(7, 5); begin(m, f, size, o)
    thread(m, [0, 0, 0], [0, 0.25, 0], 0.06, 0.02, v => sway(m, o, size, v * 0.25).skin(0.2, 0.3).ink(pal.stemAt(0.6)).glow())
    lathe(m, [[0, 0.22], [0.3, 0.3], [0.48, 0.55], [0.46, 0.85], [0.26, 1.02], [0, 1.0]], k, {}, v => sway(m, o, size, 0.25 + v * 0.75).skin(0.45, 0.85, 0.05).ink(c, 0.7 + 0.3 * v).glow(pal.glow2, (o.light ?? 0.2) * ctx.lit))
    m.at()
  },
}
const smooth01 = v => v * v * (3 - 2 * v)
/** What the alien dial can turn a tree's leaves into, in the order of the gene kinLeaves. */
export const FOLIAGE_KINDS = ['leaves', 'lantern', 'beads', 'sac', 'tendril', 'crystal', 'frill', 'anemone']
