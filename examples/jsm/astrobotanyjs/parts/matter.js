// Matter: what a plant is made of, beyond its shape. Lava under a cracked crust, rime and icicles, crystal, an oil-film sheen,
// bubbles, a wet skin with hanging drops. Six dials any family takes, 0 unless a genome asks; planets turn them up (src/planet.js).
// The pass runs on the built plant: it repaints the skin that is there, then adds small parts (src/parts/matter-parts.js), each
// copying the pivot, sway and ride of the vertex it grows from, so it moves, grows and beats with that spot and never comes loose.
import { GENES } from '../families/registry.js'
import * as genome from '../genome.js'
import { clamp, cross, dot, mix, norm, smooth } from '../core/math.js'
import { hex, tune } from '../core/color.js'
import { noise } from '../core/noise.js'
import { addParts } from './matter-parts.js'

Object.assign(GENES, {
  molten: [0, 1, 0, 'Molten', 'matter'], frost: [0, 1, 0, 'Frost', 'matter'], crystal: [0, 1, 0, 'Crystal', 'matter'],
  iridescence: [0, 1, 0, 'Iridescence', 'matter'], bubbly: [0, 1, 0, 'Bubbles', 'matter'], wet: [0, 1, 0, 'Wet', 'matter'],
})
export const MATTER = ['molten', 'frost', 'crystal', 'iridescence', 'bubbly', 'wet']
/** Random species: most are plain living tissue, a few are made of something else, nearly always mildly (about one in five
 *  takes any, and one in five of those strongly). */
const some = chance => r => r.chance(chance) ? r.chance(0.2) ? r.range(0.4, 0.9) : r.range(0.1, 0.4) : 0
export const DRAWS = { molten: some(0.02), frost: some(0.03), crystal: some(0.03), iridescence: some(0.06), bubbly: some(0.03), wet: some(0.06) }
// Drawn like temperament and touch when a family does not pin them. A planet sets its own (src/planet.js).
Object.assign(genome.TEMPER, DRAWS)

/** The dials of a genome, 0..1 each, or null when it is plain. */
export function dials(g) { const d = {}; let any = false; for (const k of MATTER) { d[k] = clamp(+g[k] || 0); any ||= d[k] > 0 } return any ? d : null }

const RIME = [0.94, 0.97, 1], ICE = [0.58, 0.78, 0.95], LAVA = [1, 0.3, 0.035]
/** Colours this plant's matter takes: the world's when a planet grew it, else drawn from its own palette. */
export function stuffOf(ctx) {
  const w = ctx.genome.world?.matter ?? {}, pal = ctx.pal, r = ctx.fork('matter:look').rng
  return {
    lava: w.lava ? hex(w.lava) : LAVA, crust: pal.base.map(c => 0.018 + c * 0.12), gem: w.gem ? hex(w.gem) : tune(r.chance(0.5) ? pal.glow : pal.rim, -0.1, 1.15),
    habit: w.habit ?? r.weighted({ prism: 5, blade: 2, needle: 1.5 }), foam: w.foam ?? r.weighted({ foam: 3, spawn: 2, soap: 2 }), film: tune(pal.thread, 0, 0.6),
    o: [r.range(0, 99), r.range(0, 99), r.range(0, 99)], axes: (() => { const x = norm(r.dir()), y = norm(cross(x, r.dir())); return [x, y, cross(x, y)] })(),
  }
}

/** Which index list each vertex is drawn from: 0 solid, 1 thin, 2 glass. */
function kinds(m) { const k = new Uint8Array(m.n); for (const i of m.veil) k[i] = 1; for (const i of m.clear) k[i] = 2; return k }

/** The matter pass. Runs once the plant and its weather are done; does nothing to a plain plant. */
export function matter(ctx, m) {
  const d = dials(ctx.g); if (!d) return
  for (const k of MATTER) d[k] **= 0.55 // a third of the way is already plain to see; all the way is a plant made of it
  const s = stuffOf(ctx), kind = kinds(m)
  repaint(ctx, m, d, s, kind)
  addParts(ctx, m, d, s)
  m.at().thin(false).flex(0).glow()
}

/** The skin itself: crust and glowing seams, rime and glassy ice, facets, an oil film, a wet shine. Costs no triangles. */
function repaint(ctx, m, d, s, kind) {
  const P = m.posA, N = m.norA, I = m.inkA, G = m.glowA, S = m.skinA, B = m.bindA, R = m.rootA, H = ctx.height, n = m.n, o = s.o
  const wl = Math.hypot(ctx.drift[0], ctx.drift[2]), wx = ctx.drift[0] / wl, wz = ctx.drift[2] / wl, plate = 1 / (H * 0.05), grain = 34 / H
  for (let i = 0; i < n; i++) {
    const j = i * 4, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], ny = N[i * 3 + 1], part = R[i * 7 + 6], along = S[j + 3], thin = kind[i] === 1, glass = kind[i] === 2
    let r = I[j], g = I[j + 1], b = I[j + 2], soft = S[j], gloss = S[j + 1], pearl = S[j + 2]
    if (d.molten) {
      // Heat climbs from the ground: a little molten cracks the foot, a lot cracks the whole plant.
      const heat = d.molten * 2.6 - y / H * 0.9 + 0.3 * noise(x * grain * 0.15 + o[0], y * grain * 0.15, z * grain * 0.15), cover = smooth(0.02, 0.32, heat)
      if (cover > 0) {
        // Seams are where a noise field crosses zero: closed lines that cut the skin into plates, cheap enough for every vertex.
        const cut = Math.abs(noise(x * plate + o[1], y * plate, z * plate + o[2])), seam = smooth(0.07, 0.015, cut) * cover, crust = cover * 0.92 * (1 - seam), id = smooth(0.05, 0.5, cut), tone = 0.6 + 0.7 * id // plates cool paler away from the seams
        r = mix(r, s.crust[0] * tone, crust); g = mix(g, s.crust[1] * tone, crust); b = mix(b, s.crust[2] * tone, crust)
        r = mix(r, s.lava[0], seam); g = mix(g, s.lava[1], seam); b = mix(b, s.lava[2], seam)
        G[j + 3] *= 1 - crust * 0.85 // the crust closes over any light the skin had; it shows again only through the seams
        const hot = seam * (0.55 + 0.4 * d.molten); if (hot > G[j + 3]) { G[j] = s.lava[0]; G[j + 1] = Math.min(1, s.lava[1] * 1.3 + 0.08); G[j + 2] = s.lava[2] * 1.5; G[j + 3] = hot }
        soft *= 1 - cover * 0.9; gloss = mix(gloss, mix(0.12 + id * 0.18, 0.7, seam), cover); pearl *= 1 - cover
      }
    }
    if (d.frost) {
      // Rime grows into the wind and on what faces up; thin parts freeze into a glassy shell.
      const into = smooth(-0.15, 0.8, -(N[i * 3] * wx + N[i * 3 + 2] * wz)), up = smooth(0.15, 0.9, thin ? Math.abs(ny) : ny), edge = thin ? 0.6 : part ? along * along : 0
      const shell = d.frost * (thin ? 1 : part ? smooth(0.5, 1, along) * 0.6 : 0), rime = d.frost * 0.9 * smooth(0.25, 0.9, into * 0.55 + up * 0.45 + edge * 0.35 + 0.3 * noise(x * grain + o[2], y * grain, z * grain))
      r = mix(r, ICE[0], shell * 0.5); g = mix(g, ICE[1], shell * 0.5); b = mix(b, ICE[2], shell * 0.5)
      r = mix(r, RIME[0], rime * 0.85); g = mix(g, RIME[1], rime * 0.85); b = mix(b, RIME[2], rime * 0.85)
      gloss = mix(Math.max(gloss, 0.95 * shell), 0.12, rime * 0.7); soft = clamp(soft + shell * 0.35 + rime * 0.15); pearl = clamp(pearl + shell * 0.12)
    }
    if (d.crystal) {
      // Parts turn to crystal from their tips; normals snap to a few facets so smooth flesh reads as cut stone.
      const tip = part ? smooth(0.3, 1, along) : smooth(0.6, 1, B[j]) * 0.45, c = clamp(d.crystal * (0.12 + 1.2 * tip + (glass ? 0.4 : 0)), 0, 0.95)
      if (c > 0.02) {
        // The nearest of 98 facet directions: the normal rounded on a lattice turned once per plant.
        const n3 = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], [X, Y, Z] = s.axes, a = Math.round(dot(n3, X) * 1.6), b2 = Math.round(dot(n3, Y) * 1.6), e = Math.round(dot(n3, Z) * 1.6), f = (a + 2) * 25 + (b2 + 2) * 5 + e + 2
        const q = norm([X[0] * a + Y[0] * b2 + Z[0] * e, X[1] * a + Y[1] * b2 + Z[1] * e, X[2] * a + Y[2] * b2 + Z[2] * e]), nn = norm([mix(n3[0], q[0], c * 0.8), mix(n3[1], q[1], c * 0.8), mix(n3[2], q[2], c * 0.8)]), shade = 0.72 + 0.5 * ((f * 0.618) % 1)
        N[i * 3] = nn[0]; N[i * 3 + 1] = nn[1]; N[i * 3 + 2] = nn[2]
        r = mix(r, s.gem[0] * shade, c * 0.75); g = mix(g, s.gem[1] * shade, c * 0.75); b = mix(b, s.gem[2] * shade, c * 0.75)
        gloss = mix(gloss, 1, c); soft = mix(soft, 0.72, c * 0.8); pearl = Math.max(pearl, c * 0.22)
      }
    }
    if (d.iridescence) {
      // An oil film: strongest on petals, veils and clear skins, then on the edges of parts, faint on stems. Darker under it.
      const q = d.iridescence * (thin ? 1 : glass ? 0.9 : part ? 0.4 + 0.6 * along : 0.22)
      pearl = clamp(pearl + q * 1.1); gloss = Math.max(gloss, 0.35 + 0.6 * q); r *= 1 - q * 0.3; g *= 1 - q * 0.3; b *= 1 - q * 0.3
    }
    if (d.wet) { const k = d.wet * (thin ? 0.55 : 1); gloss = mix(gloss, 1, d.wet * 0.85); soft = clamp(soft + d.wet * 0.08); r *= 1 - k * 0.2; g *= 1 - k * 0.2; b *= 1 - k * 0.2 }
    if (d.bubbly && glass) pearl = clamp(pearl + d.bubbly * 0.3)
    I[j] = r; I[j + 1] = g; I[j + 2] = b; S[j] = soft; S[j + 1] = clamp(gloss); S[j + 2] = pearl
  }
}
