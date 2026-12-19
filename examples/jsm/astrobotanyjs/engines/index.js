// Pairing engines: chimera compiler, body-plan grammar, and name algebra.
// Registers virtual 'chimera' and 'grammar' builders on FAMILIES.get (leaving FAMILIES iteration 100% pure)
// and installs additive hooks in src/genome.js so resolve(), vary(), evolve() and share links reproduce every plant.
import { Rng } from '../core/rng.js'
import { clamp } from '../core/math.js'
import { FAMILIES, GENES } from '../families/registry.js'
import { HOOKS, PARTS, resolve } from '../genome.js'
import { blendPalette, buildChimera, listRecipes, ORGAN_SCALE, recipeOf, SAFE_PARTS, SLOT_FIELD, SLOT_LABEL, SLOTS, splice } from './chimera.js'
import { buildGrammar, crossTrees, expandGrammar, formatTree, GRAMMAR, grammarPlant, mutateTree } from './grammar.js'
import { describeName, formulaName, hybridName, MORPHEMES, parseName, PREFIXES, speciesFromName, SUFFIXES } from './names.js'
import { createArchive, DEFAULT_GRID, distance, getArchive, measure, mutateGenome, nicheOf, NoveltyArchive, novelSpecies, quality, sanitizeGenome, setArchive } from './novelty.js'
import { evolvePlanet, fitnessOf, genomeDistance, pressuresOf, worldFlora } from './evolve.js'

const VIRTUAL = {
  chimera: {
    id: 'chimera', name: 'Hybrid', habitat: 'between', water: false, openGenes: true,
    echo: 'a hybrid spliced from two families', about: 'A chimera compiled from two parent families.',
    height: [0.4, 14], headSize: 0.14, headGap: 0.95,
    form: { vase: 1 }, stem: { smooth: 1 }, cover: { bare: 1 }, tip: { crown: 1 }, growth: { none: 1 }, roots: { web: 1 },
    genes: {}, build: buildChimera,
  },
  grammar: {
    id: 'grammar', name: 'Grammar', habitat: 'between', water: false, openGenes: true,
    echo: 'a body plan grown from rewrite rules', about: 'A species grown from the weighted body-plan grammar.',
    height: [0.6, 8], headSize: 0.14, headGap: 0.95,
    form: { vase: 1 }, stem: { smooth: 1 }, cover: { bare: 1 }, tip: { crown: 1 }, growth: { none: 1 }, roots: { web: 1 },
    genes: {}, build: buildGrammar,
  },
}

if (!FAMILIES._enginesWrapped) {
  const origGet = FAMILIES.get.bind(FAMILIES)
  FAMILIES.get = id => origGet(id) ?? VIRTUAL[id]
  FAMILIES._enginesWrapped = true
}

const WHOLE = new Set(['arms', 'tiers', 'tendrils', 'leaders', 'rootCount'])
const GROUP_TO_PART = { shape: 'structure', tips: 'crowns', cover: 'cover', growth: 'growth', roots: 'growth', life: 'temper', light: 'temper', move: 'temper', touch: 'temper', matter: 'temper', armour: 'temper', angular: 'temper' }

HOOKS.resolve = (out, partial) => {
  if (out.family === 'grammar' && !out.grammar) {
    const tree = expandGrammar(out.seed)
    out.grammar = { tree, formula: formatTree(tree) }
  }
  if (out.family === 'chimera' && !out.hybrid && !out.formula && !partial.form && !partial.stem) {
    const ids = [...FAMILIES.keys()], r = new Rng('chimera:' + out.seed)
    if (ids.length >= 2) {
      const a = r.pick(ids), b = r.pick(ids.filter(k => k !== a))
      Object.assign(out, splice(a, b, out.seed))
    }
  }
}

HOOKS.name = out => {
  if (out.hybrid) return hybridName(out, out.hybrid.a, out.hybrid.b)
  if (out.formula?.input) return formulaName(out)
  if (out.family === 'grammar' || out.family === 'chimera') return describeName(out)
  return null
}

function applyKeep(base, old, keep) {
  if (!keep?.length) return base
  const next = { ...base, genes: { ...base.genes } }
  for (const k of keep) for (const f of PARTS[k] ?? []) if (old[f] !== undefined) next[f] = old[f]
  for (const k of Object.keys(GENES)) if (keep.includes(GROUP_TO_PART[GENES[k][4]] ?? 'temper') && k in old.genes) next.genes[k] = old.genes[k]
  return resolve({ ...next, name: undefined })
}

HOOKS.evolve = (genome, seed, keep = []) => {
  if (genome.hybrid) {
    const fresh = splice(genome.hybrid.a, genome.hybrid.b, seed, { slots: genome.hybrid.slots, blend: genome.hybrid.blend })
    return applyKeep(fresh, genome, keep)
  }
  if (genome.formula?.input) {
    const fresh = speciesFromName(genome.formula.input, seed)
    return applyKeep(fresh, genome, keep)
  }
  if (genome.grammar || genome.family === 'grammar') {
    const fresh = grammarPlant(seed)
    return applyKeep(fresh, genome, keep)
  }
  return null
}

HOOKS.vary = (genome, seed, amount = 0.35) => {
  if (!(genome.hybrid || genome.grammar || genome.formula || genome.family === 'chimera' || genome.family === 'grammar')) return null
  const r = new Rng('vary:' + seed), genes = { ...genome.genes }
  const NUDGE = ['girth', 'arms', 'tiers', 'spread', 'droop', 'wander', 'flare', 'lean', 'holes', 'tipSize', 'tendrils', 'tendrilLength', 'curl', 'coverDensity', 'coverLength', 'reach', 'rootReach']
  for (const k of NUDGE) {
    const def = GENES[k]; if (!def || !(k in genes)) continue
    const v = clamp(genes[k] + r.gauss() * (def[1] - def[0]) * amount * 0.45, def[0], def[1])
    genes[k] = (WHOLE.has(k) ? Math.round(v) : +v.toFixed(3)) || 0
  }
  const out = resolve({ ...genome, name: undefined, seed, genes, hue: Math.round((genome.hue ?? 0) + r.gauss() * 35 * amount) || 0 })
  return out
}

export {
  splice, recipeOf, listRecipes, blendPalette, SLOTS, SLOT_FIELD, SLOT_LABEL, SAFE_PARTS, ORGAN_SCALE, buildChimera,
  grammarPlant, expandGrammar, formatTree, crossTrees, mutateTree, GRAMMAR, buildGrammar,
  speciesFromName, parseName, describeName, hybridName, PREFIXES, SUFFIXES, MORPHEMES,
  createArchive, DEFAULT_GRID, distance, getArchive, measure, mutateGenome, nicheOf, NoveltyArchive, novelSpecies, quality, sanitizeGenome, setArchive,
  evolvePlanet, fitnessOf, genomeDistance, pressuresOf, worldFlora,
}
