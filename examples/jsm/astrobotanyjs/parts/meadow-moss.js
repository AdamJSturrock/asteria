// Cushion mosses: living mounds cobbled with tiny shoots, carpets of forking liverwort straps, lichen towers and shrublets,
// all lifting a forest of stalked capsules, cups, star umbrellas and lit knobs.
import { add, clamp, cross, GOLDEN, lerp, mad, mix, mul, norm, smooth, sub, TAU } from '../core/math.js'
import { PROFILES, surface, tube, turned } from '../core/shapes.js'
import { implicit, smin } from '../core/implicit.js'
import { cells, fbm } from '../core/noise.js'
import { FORMS, Grower } from '../core/skeleton.js'
import { STEMS, limbTube } from './stems.js'
import { ORGANS } from './organs.js'
import { across, blade, few, hold, lamina, out, shade, spine, UP, walk } from './meadow.js'

// The mound: domed lobes melted together, cut at the ground. Distances are approximate, which is all a smooth union needs.
const lobeField = lobes => (x, y, z) => { let d = 1e9; for (const L of lobes) { const dx = (x - L.c[0]) / L.r, dy = (y - L.c[1]) / L.h, dz = (z - L.c[2]) / L.r; d = smin(d, (Math.hypot(dx, dy, dz) - 1) * Math.min(L.r, L.h), L.r * 0.45) } return d }
/** Height of the mound's top at (x, z), by bisection; 0 where there is none. */
const topAt = (f, x, z, hi) => { if (f(x, 0.0005, z) > 0) return 0; let a = 0, b = hi; for (let i = 0; i < 18; i++) { const c = (a + b) / 2; f(x, c, z) < 0 ? a = c : b = c } return a }

// Setae and podetia: thin limbs rising from the body. Bases are placed by the form.
const seta = (G, rng, g, p, d, L, o = {}) => G.limb(p, d, L, { r0: g.height * g.girth, r1: g.height * g.girth * 0.6, steps: 6, wander: g.wander * 0.4, rise: 0.25 - g.droop * 0.4, ...o })
const moss = (G, info) => Object.assign(G.done(), { moss: info })

Object.assign(FORMS, {
  /** One to five domed cushions; capsules rise in patches, leaving quiet ground between. */
  cushion(rng, g) {
    const G = new Grower(rng), H = g.height, n = rng.int(1, 5), Rm = H * mix(0.35, 0.6, g.spread), lobes = []
    for (let i = 0; i < n; i++) { const a = i * GOLDEN + rng.range(0, 1), q = n > 1 ? Math.sqrt(i / n) * Rm * 0.75 : 0, r = Rm * rng.range(0.45, 0.8) * (i ? 0.8 : 1); lobes.push({ c: [Math.cos(a) * q, -r * 0.12, Math.sin(a) * q], r, h: r * mix(0.45, 0.85, rng.next()) * (g.dome ?? 0.7) }) }
    const f = lobeField(lobes), top = Math.max(...lobes.map(L => L.h)) * 1.2, k = Math.max(4, Math.round(g.arms * 4)), o = rng.range(0, 99)
    for (let i = 0, tries = 0; i < k && tries < k * 8; tries++) {
      const a = rng.range(0, TAU), q = Math.sqrt(rng.next()) * Rm * 1.05, x = Math.cos(a) * q, z = Math.sin(a) * q, y = topAt(f, x, z, top)
      if (y <= H * 0.01 || fbm(x / Rm * 2.2 + o, 0, z / Rm * 2.2, 2) < -0.08) continue // capsules come in colonies
      // the seta starts below the cobbles, which can dip under the smooth top
      const nn = norm([x, y * 3, z]); seta(G, rng, g, [x, y - H * 0.03, z], norm(add(UP, mul(nn, 0.35 + g.spread * 0.4))), H * rng.range(0.28, 0.6) * (1 - y / H * 0.5)); i++
    }
    return moss(G, { kind: 'cushion', lobes, top, Rm })
  },
  /** A carpet of liverwort straps forking flat over the ground, stalked umbrellas standing from it. */
  carpet(rng, g) {
    const G = new Grower(rng), H = g.height, straps = [], R = H * mix(0.8, 1.3, g.spread), roots = rng.int(4, 7), w0 = R * rng.range(0.13, 0.19), N = 14
    const grow = (p, a, L, w, level) => {
      const bend = rng.range(-0.6, 0.6), lift = H * 0.006 * (1 + level * 1.2), pts = walk([p[0], lift, p[2]], [Math.cos(a), 0.04, Math.sin(a)], L, N, (t, d) => { const s = across(Math.atan2(d[2], d[0])); return add(d, add(mul(s, bend * 0.08), [0, t > 0.8 ? 0.12 : -0.02, 0])) }, lift)
      straps.push({ pts, w, level }); const e = pts[N], h = Math.atan2(pts[N][2] - pts[N - 1][2], pts[N][0] - pts[N - 1][0])
      if (level < 2) { const s = rng.range(0.3, 0.55); grow(pts[N - 2], h - s, L * 0.8, w * 0.85, level + 1); grow(pts[N - 2], h + s, L * 0.8, w * 0.85, level + 1) }
    }
    for (let i = 0; i < roots; i++) grow([0, 0, 0], i / roots * TAU + rng.range(-0.25, 0.25), R * 0.36, w0, 0)
    for (let i = 0, k = Math.max(4, Math.round(g.arms * 1.5)); i < k; i++) { const st = straps[rng.int(0, straps.length - 1)], p = st.pts[rng.int(5, 12)]; seta(G, rng, g, [p[0], p[1], p[2]], norm(add(UP, mul(rng.dir(), 0.12))), H * rng.range(0.5, 1), { r0: H * g.girth * 1.6, r1: H * g.girth * 1.1, wander: 0.1, rise: 0.4 }) }
    return moss(G, { kind: 'carpet', straps })
  },
  /** Lichen towers: trumpets on stalks rising from a scatter of leafy flakes. */
  tower(rng, g) {
    const G = new Grower(rng), H = g.height, k = Math.max(4, Math.round(g.arms * 2.5)), R = H * mix(0.2, 0.45, g.spread)
    for (let i = 0; i < k; i++) { const q = Math.sqrt((i + 0.5) / k) * R, a = i * GOLDEN + rng.range(-0.3, 0.3); seta(G, rng, g, [Math.cos(a) * q, 0, Math.sin(a) * q], out(a, q / R * 0.45 + rng.range(0, 0.15)), H * rng.range(0.3, 0.65), { r0: H * g.girth * 2, r1: H * g.girth * 3.6, wander: g.wander * 0.3, rise: 0.4, steps: 5 }) }
    return moss(G, { kind: 'tower', R: R * 1.5 })
  },
  /** A shrublet of hollow threads forking again and again into a rounded tuft. */
  shrublet(rng, g) {
    const G = new Grower(rng), H = g.height, roots = rng.int(6, 9), lv = 4, heads = g.tipCount * 18 / (roots * 2.25 ** lv) // about a score of heads per tuft
    // each fork leans outward from the tuft's centre, so the tips together make a dome
    const fork = (from, p, d, L, r, level) => { const last = level >= lv, l = G.limb(p, d, L, { r0: r, r1: r * 0.8, steps: 3, wander: 0.35, rise: 0.15, depth: level, from, tip: last && rng.chance(heads) }); if (last) return; l.inner = !last; const e = l.nodes[l.nodes.length - 1], away = norm([e.p[0], H * 0.25, e.p[2]]), n = rng.chance(0.25) ? 3 : 2, s = rng.range(0, TAU); for (let k = 0; k < n; k++) fork(e, e.p, norm(add(add(l.dir, mul(away, 0.5)), mul(norm(cross(l.dir, out(s + k / n * TAU, 1))), 0.75))), L * 0.8, r * 0.75, level + 1) }
    for (let i = 0; i < roots; i++) { const a = i / roots * TAU + rng.range(-0.3, 0.3); fork(null, [Math.cos(a) * H * 0.04, 0, Math.sin(a) * H * 0.04], out(a, rng.range(0.25, 0.8)), H * 0.24, H * g.girth * 2.2, 0) }
    return moss(G, { kind: 'shrublet' })
  },
})

/** Glossy setae; a shrublet's threads are pale and dull, a tower's stalks flare into their cups. */
STEMS.seta = (ctx, m, sk) => {
  const { pal } = ctx, kind = sk.moss?.kind
  m.skin(kind === 'shrublet' ? 0.5 : 0.3, kind === 'shrublet' ? 0.2 : 0.75)
  for (const l of sk.limbs) {
    if (kind === 'shrublet' && !l.inner) { // the outermost twigs are short: a tapered spine each, through the twig's own nodes
      const a = l.nodes[0], b = l.nodes[l.nodes.length - 1]
      spine(ctx, m, l, T => ctx.mark(lerp(pal.threadAt(0.5 + clamp((T - a.t) / ((b.t - a.t) || 1)) * 0.3), pal.rim, 0.3), b.p, b.t), { sides: ctx.sides(5) })
      continue
    }
    limbTube(ctx, m, l, { sides: kind === 'shrublet' ? 5 : 6, dense: kind === 'shrublet' ? 1 : 1.5, cap: 'round', color: (t, T) => kind === 'shrublet' ? lerp(pal.threadAt(0.2 + T * 0.6), pal.rim, 0.3) : pal.stemAt(clamp(0.4 + T * 0.6)) })
  }
}

/** The body under the setae: mound, straps or flakes. */
export function mossBody(ctx, m, sk) {
  const { rng, pal, lit, height: H } = ctx, M = sk.moss ?? { kind: 'none' }
  const o = ctx.once('cushionmoss', r => ({ cobble: r.range(0.035, 0.07), sp: r.range(0, 99), patch: r.range(0.25, 0.6), speck: r.range(0.08, 0.16) }))
  if (M.kind === 'cushion') {
    const f = lobeField(M.lobes), Rx = Math.max(...M.lobes.map(L => Math.hypot(L.c[0], L.c[2]) + L.r)) * 1.08, bump = M.Rm * o.cobble, kc = 1 / (bump * 1.6), cell = M.Rm / (ctx.detail > 0.75 ? 34 : ctx.detail > 0.4 ? 22 : 11)
    // tiny domes over the surface: inverted cell noise, so each shoot tip is its own bump
    const field = (x, y, z) => { const d = f(x, y, z); if (Math.abs(d) > bump * 2.5) return Math.max(d, -y); const [a] = cells(x * kc + o.sp, y * kc, z * kc); return Math.max(d - bump * (0.45 - a) - bump * 0.4 * fbm(x * kc * 0.3 + o.sp, y * kc * 0.3, z * kc * 0.3, 2), -y) }
    implicit(m.at(), {
      min: [-Rx, 0, -Rx], max: [Rx, M.top + bump * 2, Rx], cell,
      near: (x, y, z, R) => Math.abs(x) > Rx + R || Math.abs(z) > Rx + R || y > M.top + R ? null : field,
      write(x, y, z, nx, ny) {
        const [a] = cells(x * kc + o.sp, y * kc, z * kc), tip = smooth(0.5, 0.1, a), patch = fbm(x / M.Rm * 2.5 + o.sp, y / M.Rm * 2.5, z / M.Rm * 2.5, 3), hf = clamp(y / M.top)
        let c = lerp(pal.leafAt(clamp(0.18 + hf * 0.35 + tip * 0.25)), pal.disc, smooth(o.patch - 0.2, o.patch + 0.2, patch + 0.5) * 0.55)
        c = lerp(c, pal.rim, tip * tip * 0.35 * clamp(ny))
        m.bind(0, 0).flex(0).skin(0.45, 0.3).ink(ctx.mark(c, [x, y, z], hf * 0.3), (0.35 + 0.65 * smooth(0.75, 0.15, a)) * ctx.ground([x, y, z]))
        a < o.speck && patch > 0.05 ? m.glow(pal.glow2, 0.8 * lit) : m.glow()
      },
    })
    // a skirt of loose shoots where the cushion meets the ground
    const n = ctx.count(90); m.skin(0.5, 0.35)
    for (let i = 0; i < n; i++) {
      const a = i * GOLDEN, L = M.lobes[i % M.lobes.length], p = [L.c[0] + Math.cos(a) * L.r * 0.97, 0, L.c[2] + Math.sin(a) * L.r * 0.97]
      if (f(p[0], H * 0.004, p[2]) < -bump) continue
      const d = norm([Math.cos(a), 0.8, Math.sin(a)]), s = bump * rng.range(0.5, 0.9)
      m.bind(0, 0); turned(m, p, d, s, [[0.6, 0], [0.7, 1.2], [0.35, 2], [0, 2.4]], { sides: 4, paint: v => m.flex(s * 0.6, v, a).ink(pal.leafAt(0.3 + 0.5 * v), 0.5 + 0.5 * v).glow() })
    }
  } else if (M.kind === 'carpet') {
    m.skin(0.55, 0.65)
    for (const st of M.straps) {
      const side = across(Math.atan2(st.pts[2][2] - st.pts[0][2], st.pts[2][0] - st.pts[0][0])), w = st.w, ph = rng.next()
      m.at() // out of the last gemma cup's frame
      const rows = blade(m, st.pts, {
        // the straps are the carpet's body: they swell like stems, and the setae and cups on them ride them
        width: t => w * (0.5 + 0.5 * smooth(0, 0.25, t)) * Math.sqrt(Math.max(0, 1 - smooth(0.82, 1, t) ** 2 * 0.85)) * (1 - 0.18 * smooth(0.9, 1, t)), side, cols: ctx.detail > 0.4 ? 6 : 2, cup: 0.3, thin: true, stem: true,
        wave: (x, t) => 0.1 * x * x * Math.sin(t * 9 + x * 1.5 + ph * 6), paint: (e, t, p) => {
          const [a] = cells(p[0] / w * 3 + o.sp, p[1] / w * 3, p[2] / w * 3), pore = smooth(0.18, 0.06, a)
          m.bind(0, 0).flex(w * 0.4 * smooth(0.6, 1, t), t, ph).ink(ctx.mark(lerp(lerp(shade(pal.leafAt(clamp(0.12 + e * 0.3 + st.level * 0.1)), 0.65 + 0.4 * e), pal.rim, smooth(0.85, 1, e) * 0.55), pal.rim, pore * 0.4), p, t * 0.3), (0.5 + 0.5 * e) * ctx.ground(p)).glow(pal.glow, pore * 0.45 * lit)
        },
      })
      // gemma cups: little lit cups sitting on the midrib
      if (ctx.detail > 0.3 && rng.chance(0.6)) for (let j = 0, k = rng.int(1, 2); j < k; j++) {
        const t = rng.range(0.35, 0.75), e = rows.edge(t, 0), s = w * 0.28, loc = hold(m, e.p, UP) // the cup and its gemmae are one part
        m.flex(0).skin(0.5, 0.6); turned(m, [0, 0, 0], UP, s, [[0, 0], [0.3, 0], [0.8, 0.4], [1, 0.9], [0.92, 1], [0.6, 0.7], [0, 0.6]], { sides: ctx.sides(8), paint: v => m.ink(pal.discAt(0.4 + v * 0.5), 0.6 + 0.4 * v).glow(pal.glow2, v > 0.6 ? 0.6 * lit : 0) })
        for (let b = 0; b < 3; b++) turned(m, loc(add(e.p, [Math.cos(b * 2.1) * s * 0.3, s * 0.55, Math.sin(b * 2.1) * s * 0.3])), UP, s * 0.18, PROFILES.ball, { sides: 5, paint: v => m.ink(pal.tip).glow(pal.glow2, 0.8 * lit) })
      }
    }
  } else if (M.kind === 'tower') { // squamules: crinkled flakes over the ground round the towers
    const bases = sk.limbs.filter(l => l.depth === 0).map(l => l.nodes[0].p), n = few(ctx, 28, 0.4); m.skin(0.5, 0.3)
    for (let i = 0; i < n; i++) {
      const b = bases[i % bases.length], a = i * GOLDEN * 3 + rng.range(-0.3, 0.3), q = H * rng.range(0.02, 0.06), p = [b[0] + Math.cos(a) * q, H * 0.004, b[2] + Math.sin(a) * q], s = H * rng.range(0.06, 0.1), y = norm([Math.cos(a), rng.range(0.15, 0.45), Math.sin(a)]), x = norm(cross(y, UP))
      lamina(m, { o: p, x, y, z: cross(x, y) }, s, s * 0.7, { outline: v => Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.08)) ** 0.6, nu: ctx.detail > 0.4 ? 4 : 2, nv: 3, cup: 0.5, bend: -0.6, height: (x2, v) => 0.12 * Math.sin(x2 * 7 + i) * v, paint: (x2, v, pp) => m.bind(0, 0).flex(0).ink(lerp(pal.leafAt(0.25 + v * 0.4), pal.rim, smooth(0.7, 1, Math.abs(x2)) * 0.5), 0.5 + 0.5 * v).glow() })
    }
  }
  m.at()
}

Object.assign(ORGANS, {
  /** A moss capsule: a ribbed urn that nods on its seta, beaked lid or a crown of teeth round a lit mouth. */
  urncapsule(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, o = ctx.once('urncapsule', r => ({ nod: r.range(0, 1.4), open: r.chance(0.5), fat: r.range(0.32, 0.5), len: r.range(1.6, 2.4), ribs: r.int(6, 10), teeth: r.int(12, 20) }))
    const ph = rng.next(), nod = o.nod * rng.range(0.7, 1.2), y = [Math.sin(nod) * 0.9, Math.cos(nod), 0], x = norm(cross(y, [0, 0, 1])), cf = { o: [0, 0.15, 0], x, y: norm(y), z: cross(x, norm(y)) }, W = o.fat, L = o.len
    m.at(f, R).skin(0.45, 0.6)
    // the neck closes round the seta below and domes over the urn's foot above
    tube(m, [[0, -0.26, 0], [0, -0.2, 0], [0, 0.05, 0], add(cf.o, mul(cf.y, 0.15))], { sides: ctx.sides(6), radius: t => t > 0 ? mix(0.07, 0.12, t) : 0, cap: 'round', paint: t => m.flex(0.4, t * 0.2, ph).ink(pal.stemAt(0.9), 0.8).glow() })
    const at = (p, s) => add(cf.o, add(add(mul(cf.x, p[0] * s), mul(cf.y, p[1] * s)), mul(cf.z, p[2] * s)))
    // an open urn's wall turns in over a lip and runs down to its lit floor, so it is seen from inside too
    const prof = [[0.1, 0], [0.28, 0.16], [0.8, 0.36], [1, 0.62], [0.95, 0.85], [0.82, 1], ...(o.open ? [[0.76, 1], [0.74, 1 - 0.05 / L]] : [])].map(([r, h]) => [r * W, h * L]), ribs = a => 1 + 0.06 * Math.cos(a * o.ribs)
    turned(m, at([0, 0, 0], 1), cf.y, 1, prof, { sides: ctx.sides(10), section: ribs, paint: v => m.flex(0.4, 0.2 + v * 0.3, ph).ink(lerp(pal.discAt(0.3 + v * 0.5), pal.backAt(v), 0.4), 0.6 + 0.4 * v).glow(pal.glow, smooth(0.55, 1, v) * (o.open ? 0.6 : 0.35) * lit) })
    const mouth = at([0, L, 0], 1), r0 = W * 0.82
    if (o.open) { // peristome: teeth leaning out round the mouth, a lit hollow inside
      const n = few(ctx, o.teeth, 0.5); m.skin(0.4, 0.4)
      for (let i = 0; i < n; i++) { const a = i / n * TAU, side = add(mul(cf.x, Math.cos(a)), mul(cf.z, Math.sin(a))); turned(m, mad(mouth, side, r0 * 0.95), norm(add(cf.y, mul(side, 0.5))), 0.05, [[0, -0.6], [1, 0], [0.6, 2], [0, 4]], { sides: 3, section: t => 0.4 + 0.6 * Math.abs(Math.cos(t)), paint: v => m.flex(0.4, 0.5, ph).ink(pal.nubAt(0.4 + 0.6 * v)).glow(pal.glow2, v * 0.5 * lit) }) }
      const rf = W * 0.74 // the floor meets the foot of the inner wall, ribs and all
      m.skin(0.8, 0.3); turned(m, mad(mouth, cf.y, -0.05), cf.y, 1, [[rf, 0], [rf * 0.55, 0.02], [0, 0.03]], { sides: ctx.sides(10), section: ribs, paint: () => m.ink(pal.throat, 0.5).glow(pal.glow, 0.9 * lit) })
    } else { // operculum: a domed lid with a beak
      m.skin(0.4, 0.7); turned(m, mouth, cf.y, 1, [[r0, 0], [r0 * 0.98, 0.08], [r0 * 0.7, 0.25], [0.12, 0.4], [0.05, 0.6], [0, 0.7]], { sides: ctx.sides(10), section: ribs, paint: v => m.flex(0.4, 0.5, ph).ink(pal.nubAt(0.2 + v * 0.8), 0.7 + 0.3 * v).glow(pal.glow2, v > 0.7 ? 0.6 * lit : 0) })
    }
    m.at()
  },
  /** A pixie cup: a stalk flaring into a goblet whose rim carries lit knobs, and sometimes smaller cups growing from it. */
  pixiecup(ctx, m, f, R, tip) {
    const { rng, pal, lit } = ctx, o = ctx.once('pixiecup', r => ({ depth: r.range(0.5, 1), flare: r.range(0.7, 1.1), knobs: r.int(5, 12), bud: r.chance(0.5) }))
    const ph = rng.next()
    const cup = (base, dir, s, along, level) => {
      const fr = { o: base, y: norm(dir) }; fr.x = norm(cross(fr.y, Math.abs(fr.y[1]) < 0.9 ? UP : [1, 0, 0])); fr.z = cross(fr.x, fr.y)
      const W = o.flare * s, D = o.depth * s, nu = ctx.k(18, 8), at = (r, h, a) => add(base, add(mul(fr.y, h), add(mul(fr.x, Math.cos(a) * r), mul(fr.z, Math.sin(a) * r))))
      // the foot narrows round the stalk that enters it (k counts rings from the original foot, so the colours stay put)
      const prof = [[0, -0.12], [0.12, 0], [0.16, 0.5], [0.35, 0.9], [0.8, 1.15], [1, 1.25], [0.94, 1.3], [0.7, 1.2], [0.2, 1.25 - 0.6 * o.depth], [0, 1.25 - 0.62 * o.depth]]
      m.skin(0.55, 0.45)
      surface(m, nu, prof.length - 1, (u, v) => { const [r, h] = prof[Math.round(v * (prof.length - 1))]; return at(r * W, h * s, u * TAU) }, { loop: true, paint: (u, v) => { const k = Math.round(v * (prof.length - 1)) - 1, inner = k >= 6; m.flex(0.3, clamp(along + v * 0.2), ph).ink(inner ? pal.discAt(0.2 + 0.6 * (8 - k) / 3) : lerp(pal.leafAt(0.3 + v * 0.5), pal.rim, k === 5 ? 0.6 : 0), inner ? 0.5 : 0.65 + 0.35 * v).glow(pal.glow, inner && k === 8 ? 0.5 * lit : 0) } })
      const n = Math.max(3, ctx.count(o.knobs)); m.skin(0.5, 0.7, 0.2)
      for (let i = 0; i < n; i++) { const a = i / n * TAU + rng.range(-0.2, 0.2), p = at(W * 0.97, s * 1.28, a), d = norm(add(fr.y, mul(sub(p, at(0, s * 1.28, 0)), 1 / W))); turned(m, p, d, s * 0.11, PROFILES.ball, { sides: ctx.sides(6), paint: v => m.flex(0.3, clamp(along + 0.2), ph).ink(pal.nubAt(0.5 + 0.5 * v)).glow(pal.glow2, v * 0.85 * lit) }) }
      if (o.bud && level === 0 && ctx.detail > 0.35) for (let i = 0, k = rng.int(1, 3); i < k; i++) { const a = rng.range(0, TAU), p = at(W * 0.85, s * 1.26, a), d = norm(add(fr.y, mul(sub(p, at(0, s * 1.26, 0)), 0.6 / W))); tube(m, [p, mad(p, d, s * 0.3)], { sides: 4, radius: () => s * 0.06, cap: 'none', paint: () => m.flex(0.3, clamp(along + 0.2), ph).ink(pal.leafAt(0.5)).glow() }); cup(mad(p, d, s * 0.28), d, s * 0.45, clamp(along + 0.2), 1) }
    }
    // a cup is as wide as the stalk that feeds it lets it be
    m.at(f, R); cup([0, -0.05, 0], UP, clamp((tip?.r ?? 0) / R / 0.13, 1, 2), 0, 0); m.at()
  },
  /** A star umbrella: a domed hub with drooping fingers, lit cases hanging beneath. */
  starumbrella(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, o = ctx.once('starumbrella', r => ({ rays: r.int(5, 9), droop: r.range(0.3, 1.1), len: r.range(0.9, 1.4), hang: r.chance(0.7) }))
    const ph = rng.next(), n = o.rays
    m.at(f, R).skin(0.5, 0.6)
    turned(m, [0, -0.05, 0], UP, 1, [[0, -0.06], [0.1, 0], [0.32, 0.12], [0.42, 0.28], [0.3, 0.45], [0, 0.52]], { sides: ctx.sides(12), section: a => 1 + 0.12 * Math.cos(a * n), paint: v => m.flex(0.3, v * 0.3, ph).ink(pal.discAt(0.3 + v * 0.6), 0.6 + 0.4 * v).glow() })
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU, l = o.len * rng.range(0.9, 1.1), pts = walk([Math.cos(a) * 0.3, 0.25, Math.sin(a) * 0.3], [Math.cos(a), 0.3, Math.sin(a)], l, ctx.k(6, 3), (t, d) => add(d, [0, -o.droop * 0.35, 0]))
      tube(m, pts, { sides: ctx.sides(6), radius: t => 0.11 * (1 - 0.4 * t) * (1 + 0.5 * smooth(0.75, 1, t)), cap: 'round', paint: t => m.flex(0.3 + l * 0.3, 0.3 + t * 0.6, ph).ink(pal.discAt(0.5 + t * 0.45), 0.6 + 0.4 * t).glow(pal.glow2, smooth(0.8, 1, t) * 0.6 * lit) })
      if (o.hang && ctx.detail > 0.3) { const p = pts[Math.round(pts.length * 0.35)]; tube(m, [p, add(p, [0, -0.18, 0]), add(p, [0, -0.3, 0])], { sides: 3, radius: () => 0.025, cap: 'none', paint: () => m.flex(0.3 + l * 0.3, 0.5, ph).ink(pal.threadAt(0.3)).glow() }); turned(m, add(p, [0, -0.3, 0]), [0, -1, 0], 0.08, PROFILES.drop, { sides: 6, paint: v => m.flex(0.3 + l * 0.3, 0.5, ph).ink(pal.nubAt(0.5 + 0.5 * v)).glow(pal.glow2, 0.8 * lit) }) }
    }
    m.at()
  },
  /** A clustered knob of spore tissue: a lumpy column budding smaller lobes, lit where it is ripest. */
  knobcapsule(ctx, m, f, R) {
    const { rng, pal, lit } = ctx, o = ctx.once('knobcapsule', r => ({ lumps: r.int(4, 7), fat: r.range(0.38, 0.55), buds: r.int(3, 6), tall: r.range(1.3, 1.9) })), ph = rng.next(), k = o.lumps, s = rng.range(0, TAU)
    const prof = []; for (let i = 0, n = ctx.k(12, 6); i <= n; i++) { const v = i / n, r = o.fat * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.95)) ** 0.7) * (1 + 0.12 * Math.sin(v * 9 + s)); prof.push([v === 1 ? 0 : r, -0.1 + v * o.tall]) }
    m.at(f, R).skin(0.6, 0.55, 0.15)
    const ink = v => m.flex(0.3, v * 0.4, ph).ink(lerp(pal.nubAt(0.2 + v * 0.8), pal.tip, smooth(0.6, 1, v) * 0.5), 0.55 + 0.45 * v).glow(pal.glow2, smooth(0.5, 1, v) * 0.7 * lit)
    turned(m, [0, 0, 0], UP, 1, [[0, -0.16], ...prof], { sides: ctx.sides(14), section: (a, v) => 1 + 0.22 * Math.sin(a * k + s + v * 3) * Math.sin(Math.PI * v), paint: ink }) // closed round the seta
    for (let i = 0, n = ctx.detail > 0.3 ? o.buds : 2; i < n; i++) { const a = i / n * TAU + s, y = o.tall * rng.range(0.45, 0.85), d = norm([Math.cos(a), rng.range(0.3, 0.9), Math.sin(a)]), r = o.fat * rng.range(0.4, 0.6); turned(m, [Math.cos(a) * o.fat * 0.55, y, Math.sin(a) * o.fat * 0.55], d, r, PROFILES.ball, { sides: ctx.sides(9), paint: v => ink(0.55 + v * 0.45) }) }
    m.at()
  },
})
