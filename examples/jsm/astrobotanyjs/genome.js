// A genome is small JSON: { family, seed, height, form, stem, cover, tip, growth, skin, palette, hue, genes, world? }.
// world, when a planet grew it: { finish, lit, seed } (see src/planet.js).
// resolve() fills in whatever is missing from the seed, so { seed: 7 } is a whole species.
import { Rng } from './core/rng.js'
import { clamp, mix } from './core/math.js'
import { inventPalette, PALETTES } from './core/palette.js'
import { FAMILIES, GENES } from './families/registry.js'
import { nameSpecies } from './names.js'

export const SKINS = { plain: 3, mottled: 3, banded: 2, spotted: 2, marbled: 2 }
export const PARTS = { structure: ['form', 'stem', 'height'], crowns: ['tip'], cover: ['cover'], pigment: ['palette', 'hue'], skin: ['skin'], growth: ['growth', 'roots'], temper: [] }
/** Additive hooks registered by src/engines/ for chimeras, grammar plants and named species. */
export const HOOKS = {}
// Which part of a species each group of genes belongs to; a group not named here travels with the temperament.
const GROUP = { shape: 'structure', tips: 'crowns', cover: 'cover', growth: 'growth', roots: 'growth', life: 'temper', light: 'temper', move: 'temper', touch: 'temper' }

/** The genes a family uses: { name: { min, max, default, label, group } }. */
export function genesOf(family) {
  const out = {}
  for (const [k, g] of Object.entries(GENES)) { const n = family.genes[k]; out[k] = { min: n?.[0] ?? g[0], max: n?.[1] ?? g[1], low: g[0], high: g[1], default: n ? (n[0] + n[1]) / 2 : g[2], set: !!n, label: g[3], group: g[4] } }
  for (const [k, g] of Object.entries(family.genes)) if (!GENES[k]) out[k] = { min: g[0], max: g[1], low: g[4 + 1] ?? g[0], high: g[6] ?? g[1], default: g[2] ?? (g[0] + g[1]) / 2, set: true, label: g[3] ?? k, group: g[4] ?? 'shape' }
  return out
}
// Temperament a family does not pin: most plants are still, some breathe, a few are worrying. Other modules add their own
// dials' draws here (src/parts/matter.js), so random species take them up the way they take touch.
export const TEMPER = { breath: r => r.chance(0.35) ? r.range(0.2, 0.9) : 0, beat: r => r.chance(0.35) ? r.range(0.25, 0.9) : 0, tempo: r => r.range(0.12, 0.55), restless: r => r.chance(0.6) ? r.range(0.1, 0.9) : 0, shy: r => r.range(-0.6, 1), wave: r => r.chance(0.4) ? r.range(0.3, 1) : 0,
  // Most plants flinch as they always did; some learn new ways, mostly gently.
  whole: r => r.chance(0.3) ? r.range(0.15, 0.7) : 0, shrink: r => r.chance(0.75) ? 1 : r.range(0.2, 0.9), coil: r => r.chance(0.3) ? r.range(0.15, 0.7) : 0, shut: r => r.chance(0.25) ? r.range(0.2, 0.8) : 0,
  duck: r => r.chance(0.8) ? 1 : r.range(0.3, 1), sink: r => r.chance(0.06) ? r.range(0.3, 1) : 0, bristle: r => r.chance(0.15) ? r.range(0.2, 0.7) : 0, flash: r => r.chance(0.7) ? 0.4 : r.range(-1, 1),
  snap: r => r.range(0.35, 0.9), recover: r => r.chance(0.75) ? r.range(0.6, 3) : r.range(3, 12), ripple: r => r.chance(0.25) ? r.range(0.2, 0.8) : 0, sense: r => r.chance(0.2) ? r.range(0.6, 0.9) : r.range(0.35, 0.6), memory: r => r.chance(0.35) ? r.range(0.2, 0.8) : 0,
  run: r => r.chance(0.65) ? r.range(0.4, 1) : 0, ring: r => r.chance(0.4) ? r.range(0.4, 1) : 0, spark: r => r.chance(0.25) ? r.range(0.3, 1) : 0, dots: r => r.chance(0.3) ? r.range(0.4, 1) : 0, signal: r => r.range(0.12, 0.7) * (r.chance(0.2) ? -1 : 1), train: r => r.range(1, 5), sharp: r => r.range(0, 1), throb: r => r.chance(0.2) ? r.range(0.3, 0.9) : 0, veins: r => r.chance(0.45) ? r.range(0.25, 1) : 0 }
const WHOLE = new Set(['arms', 'tiers', 'tendrils', 'leaders', 'rootCount'])

export function resolve(partial = {}) {
  const seed = partial.seed ?? 1, rng = new Rng('species:' + seed), ids = [...FAMILIES.keys()]
  const family = FAMILIES.get(partial.family ?? rng.fork('family').pick(ids)); if (!family) throw new Error(`Unknown family "${partial.family}". Known: ${ids.join(', ')}`)
  const r = rng.fork(family.id), pick = (k, from) => partial[k] ?? r.fork(k).weighted(from), g = {}, G = genesOf(family)
  for (const k in G) { const { min, max, set, default: d } = G[k]; let v = partial.genes?.[k] ?? (set ? r.fork('g:' + k).range(min, max) : TEMPER[k] ? TEMPER[k](r.fork('g:' + k)) : d); g[k] = (WHOLE.has(k) ? Math.round(v) : +v.toFixed(3)) || 0 }
  if (family.openGenes && partial.genes) for (const k in partial.genes) if (!(k in g) && typeof partial.genes[k] === 'number') g[k] = +partial.genes[k].toFixed(3) || 0
  const names = family.palettes ?? Object.keys(PALETTES), pr = r.fork('palette')
  const out = {
    family: family.id, seed, height: partial.height ?? +mix(...family.height, r.fork('height').next() ** 1.3).toFixed(2),
    form: pick('form', family.form), stem: pick('stem', family.stem), cover: pick('cover', family.cover), tip: pick('tip', family.tip), growth: pick('growth', family.growth), roots: pick('roots', family.roots), skin: pick('skin', family.skins ?? SKINS),
    palette: partial.palette ?? (pr.chance(0.35) ? inventPalette(pr) : pr.pick(names)), hue: (partial.hue ?? Math.round(r.fork('hue').range(-14, 14))) || 0, genes: g, ...(partial.world ? { world: partial.world } : {}),
    ...(partial.hybrid ? { hybrid: partial.hybrid } : {}), ...(partial.grammar ? { grammar: partial.grammar } : {}), ...(partial.formula ? { formula: partial.formula } : {}),
  }
  HOOKS.resolve?.(out, partial)
  out.name = partial.name ?? HOOKS.name?.(out) ?? nameSpecies(out); return out
}
/** A new species that keeps some parts of an old one. keep: ['structure', 'crowns', 'cover', 'pigment', 'skin', 'growth', 'temper']. */
export function evolve(genome, seed, keep = []) {
  const custom = HOOKS.evolve?.(genome, seed, keep); if (custom) return custom
  const p = { seed, family: genome.family, genes: {}, world: genome.world }, G = genesOf(FAMILIES.get(genome.family))
  for (const k of keep) for (const f of PARTS[k]) p[f] = genome[f]
  for (const k in G) if (keep.includes(GROUP[G[k].group] ?? 'temper')) p.genes[k] = genome.genes[k]
  return resolve(p)
}
/** Nudge the numbers of a species. amount 0..1. */
export function vary(genome, seed, amount = 0.35) {
  const custom = HOOKS.vary?.(genome, seed, amount); if (custom) return custom
  const r = new Rng('vary:' + seed), G = genesOf(FAMILIES.get(genome.family)), genes = {}
  for (const k in G) genes[k] = G[k].set ? clamp(genome.genes[k] + r.gauss() * (G[k].max - G[k].min) * amount, G[k].low, G[k].high) : genome.genes[k]
  return resolve({ ...genome, name: undefined, seed, genes, hue: genome.hue + r.gauss() * 40 * amount })
}
/** Cross two species: each part comes from one parent, numbers blend. */
export function cross(a, b, seed) {
  const r = new Rng('cross:' + seed), p = { seed, family: r.chance(0.5) ? a.family : b.family, genes: {}, world: a.world ?? b.world }
  // A family with its own anatomy reads its parts its own way: it only takes a part it lists itself.
  const child = FAMILIES.get(p.family), fits = (k, v) => !child.build || k === 'skin' || Object.keys(child[k] ?? {}).includes(v)
  for (const k of ['form', 'stem', 'cover', 'tip', 'growth', 'roots', 'skin']) { const v = r.chance(0.5) ? a[k] : b[k]; if (v !== undefined && fits(k, v)) p[k] = v }
  const q = r.chance(0.5) ? a : b; p.palette = q.palette; p.hue = q.hue; p.height = mix(a.height, b.height, r.range(0.2, 0.8))
  // Numbers blend, then stay inside what the child's family can grow: the same dial can mean a different thing to another family.
  const G = genesOf(FAMILIES.get(p.family))
  for (const k in a.genes) if (k in b.genes && k in G) p.genes[k] = G[k].set ? clamp(mix(a.genes[k], b.genes[k], r.next()), G[k].min, G[k].max) : mix(a.genes[k], b.genes[k], r.next())
  return resolve(p)
}
