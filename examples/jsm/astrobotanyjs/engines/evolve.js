// Evolving planets: each world seeds founder families and runs fast headless generations under its own physical pressures
// (gravity, star light, wind, heat, cold, moisture, minerals) with niche-preserving selection so an ecosystem emerges.
import '../families/index.js'
import { FAMILIES } from '../families/registry.js'
import { Rng } from '../core/rng.js'
import { clamp, mix, smooth } from '../core/math.js'
import { cross, genesOf, resolve, vary } from '../genome.js'
import { grow } from '../grow.js'
import { MATTER } from '../parts/matter.js'
import { PLANETS, speciesOf, worldOf } from '../planet.js'
import { measure, quality } from './novelty.js'

const ARMOUR = ['thorns', 'barbs', 'hooks', 'plating', 'sharpness']
const ANGULAR = ['square', 'facets', 'angles', 'steps']
const LIGHT = ['run', 'dots', 'ring', 'spark', 'veins']
const LIFE = ['breath', 'beat', 'tempo', 'restless', 'throb', 'wave']
const MOVE = ['hover', 'roam', 'roll', 'spin']
const FORM_LOW = { clump: 0.95, thicket: 0.85, umbrella: 0.8, fan: 0.65, weeping: 0.6, vase: 0.5, single: 0.45, tiers: 0.35, spire: 0.15 }
const WIND_BASE = { gas: 0.9, neptune: 0.92, cloud: 0.8, desert: 0.58, ice: 0.5, ocean: 0.55, lava: 0.45, earth: 0.35, jungle: 0.25, rock: 0.12 }
const MOIST_BASE = { ocean: 1, jungle: 0.85, earth: 0.55, cloud: 0.55, ice: 0.28, desert: 0.05, rock: 0.06, lava: 0.02, gas: 0.25, neptune: 0.35 }

/** Accept a preset planet name, a plain planet object, or a world from worldOf(). */
function resolveWorld(planet) {
  if (typeof planet === 'string') {
    const p = PLANETS[planet]
    if (!p) throw new Error(`Unknown planet "${planet}". Known: ${Object.keys(PLANETS).join(', ')}`)
    return worldOf(p)
  }
  return planet?.palettes && planet?.families ? planet : worldOf(planet)
}

/** Normalized physical selection pressures (0..1) derived from a planet's numbers. */
export function pressuresOf(planet) {
  const w = resolveWorld(planet), p = w.planet, surface = w.surface
  const rawGravity = clamp(p.gravity ?? 1, 0.05, 4)
  const gravity = clamp((rawGravity - 0.15) / 2.25)
  const light = clamp(Math.log(clamp(p.starTemperature ?? 5772, 2400, 14000) / 2500) / Math.log(12000 / 2500))
  const dim = clamp(1 - light)
  const T = p.temperature ?? 288
  const heat = clamp(smooth(305, 500, T) + (surface === 'lava' ? 0.35 : 0))
  const cold = clamp(smooth(272, 185, T) + (surface === 'ice' ? 0.25 : 0))
  const air = p.air?.pressure ?? (surface === 'rock' ? 0.02 : surface === 'ice' ? 0.3 : surface === 'gas' || surface === 'neptune' ? 3 : 1)
  const wind = p.wind != null ? clamp(p.wind) : clamp((WIND_BASE[surface] ?? 0.35) * mix(0.28, 1.08, smooth(0.01, 1.2, air)))
  const moisture = clamp((MOIST_BASE[surface] ?? 0.4) + (p.layers?.water ?? 0) * 0.4 - heat * 0.4)
  const mineral = clamp((p.carbide ?? 0) * 0.85 + (surface === 'rock' || surface === 'lava' ? 0.35 : surface === 'desert' ? 0.25 : 0.05) + Math.min(0.45, (w.matter?.crystal ?? 0) * 0.7 + (w.matter?.molten ?? 0) * 0.4))
  const floating = surface === 'gas' || surface === 'neptune' ? 1 : surface === 'cloud' ? 0.75 : surface === 'ocean' ? 0.28 : 0
  const hostility = clamp(Math.max(heat, cold, wind * 0.85, (1 - moisture) * 0.55, gravity * 0.75))
  return {
    gravity: +gravity.toFixed(3), rawGravity: +rawGravity.toFixed(3), light: +light.toFixed(3), dim: +dim.toFixed(3),
    heat: +heat.toFixed(3), cold: +cold.toFixed(3), wind: +wind.toFixed(3), moisture: +moisture.toFixed(3),
    mineral: +mineral.toFixed(3), floating: +floating.toFixed(3), hostility: +hostility.toFixed(3),
  }
}

/** Score how well a genome (and optional grown mesh) fits a planet's pressures. Returns { score, breakdown }. */
export function fitnessOf(genome, planet, mesh = null) {
  const w = resolveWorld(planet), pr = pressuresOf(w), f = FAMILIES.get(genome.family), g = genome.genes ?? {}
  if (!f || !w.families.has(f.id)) return { score: 0.01, breakdown: { habitat: 0 } }

  let maxW = 0
  for (const v of w.families.values()) if (v > maxW) maxW = v
  const habitat = 0.45 + 0.55 * (w.families.get(f.id) / (maxW || 1))
  const rollBanned = pr.floating > 0.7 && (g.roll ?? 0) > 0.01

  // Gravity: high gravity favours squat, thick, wide and anchored; low gravity favours tall and slender.
  const targetH = clamp(3.4 * (pr.rawGravity ** -0.95), 0.6, 11)
  const hFit = Math.exp(-((Math.log(Math.max(0.15, genome.height ?? 2) / targetH)) ** 2) * 0.85)
  const girthN = clamp(((g.girth ?? 0.04) - 0.01) / 0.12)
  const spreadN = clamp(g.spread ?? 0.5)
  const droopN = clamp(((g.droop ?? 0) + 0.5) / 1.5)
  const flareN = clamp(g.flare ?? 0.5)
  const wideBody = 0.35 * girthN + 0.35 * spreadN + 0.15 * droopN + 0.15 * flareN
  const rootAnchor = genome.roots === 'buttress' || genome.roots === 'sprawl' || genome.roots === 'stilts' ? 1 : genome.roots === 'web' || genome.roots === 'loops' ? 0.65 : 0.25
  const formLow = FORM_LOW[genome.form] ?? 0.5
  const gravity = pr.floating > 0.7
    ? (rollBanned ? 0.05 : clamp(0.45 + 0.55 * clamp((g.hover ?? 0) * 0.8 + (g.roam ?? 0) * 0.35)))
    : clamp(0.48 * hFit + 0.32 * (pr.gravity >= 0.45 ? wideBody : 1 - wideBody * 0.7) + 0.2 * (pr.gravity >= 0.45 ? 0.5 * formLow + 0.5 * rootAnchor : 1 - formLow * 0.6))

  // Star light: dim stars favour broad glowing heads; bright stars favour reflective/shaded moderate crowns.
  const noTipPenalty = genome.tip === 'none' && !f.build ? 0.45 : 1
  const headBroad = clamp((clamp(((g.tipSize ?? 1) - 0.4) / 1.4) * 0.42 + clamp(g.tipCount ?? 0.8) * 0.2 + spreadN * 0.18 + clamp((f.headSize ?? 0.12) / 0.28) * 0.2) * noTipPenalty)
  const glowDrive = clamp(((g.veins ?? 0) * 1.1 + (g.run ?? 0) * 0.6 + (g.ring ?? 0) * 0.6 + (g.spark ?? 0) * 0.5 + (g.dots ?? 0) * 0.5) / 2.2)
  const dimFit = 0.52 * headBroad + 0.48 * glowDrive
  const brightFit = 0.42 * clamp(0.35 + (g.iridescence ?? 0) * 0.5 + (g.crystal ?? 0) * 0.4) + 0.36 * (1 - Math.abs(headBroad - 0.45)) + 0.22 * (1 - glowDrive * 0.55)
  const light = clamp(mix(brightFit, dimFit, pr.dim))

  // Wind: high wind on solid worlds favours low, flexible, anchored plants; on gas worlds favours buoyant floaters.
  const lowH = 1 - smooth(0.55, 5.5, genome.height ?? 2)
  const flex = clamp((g.wave ?? 0) * 0.32 + (g.restless ?? 0) * 0.24 + clamp((g.droop ?? 0) * 0.5 + 0.5) * 0.22 + clamp((g.tendrilLength ?? 1) / 2.6) * 0.18 + clamp(g.lean ?? 0.2) * 0.18 + (genome.form === 'weeping' || genome.form === 'clump' || genome.form === 'thicket' || genome.form === 'fan' ? 0.22 : 0))
  const windAnchor = genome.roots === 'sprawl' || genome.roots === 'web' || genome.roots === 'buttress' || genome.roots === 'loops' ? 1 : 0.35
  const solidWind = 0.44 * lowH + 0.38 * flex + 0.18 * windAnchor
  const gasWind = rollBanned ? 0.05 : clamp((g.hover ?? 0) * 0.5 + (g.roam ?? 0) * 0.25 + (g.spin ?? 0) * 0.15 + (g.bubbly ?? 0) * 0.2 + flex * 0.2)
  const calmWind = 0.65 + 0.35 * smooth(0.8, 4.5, genome.height ?? 2)
  const wind = clamp(mix(calmWind, mix(solidWind, gasWind, smooth(0.55, 0.85, pr.floating)), pr.wind))

  // Heat: favours molten crust, crystal, plating, thorns; penalizes frost and wet.
  const crust = clamp((g.molten ?? 0) * 0.75 + (g.crystal ?? 0) * 0.65 + (g.plating ?? 0) * 0.5 + (g.thorns ?? 0) * 0.35 + (g.facets ?? 0) * 0.25)
  const heat = clamp(0.15 + 0.85 * crust - clamp((g.wet ?? 0) * 0.55 + (g.frost ?? 0) * 0.8) * 0.55)

  // Cold: favours frost, crystal, slow tempo; penalizes molten and wet.
  const iceArm = clamp((g.frost ?? 0) * 0.82 + (g.crystal ?? 0) * 0.52 + (g.iridescence ?? 0) * 0.22)
  const slow = 1 - smooth(0.2, 0.95, g.tempo ?? 0.3)
  const cold = clamp(0.15 + 0.58 * iceArm + 0.27 * slow - clamp((g.molten ?? 0) * 0.85 + (g.wet ?? 0) * 0.4) * 0.55)

  // Moisture: lush wet/bubbly foliage vs dry armoured succulents.
  const wetFit = clamp((g.wet ?? 0) * 0.45 + (g.bubbly ?? 0) * 0.35 + (g.iridescence ?? 0) * 0.2 + clamp((g.coverDensity ?? 1) / 1.8) * 0.25 + (f.water ? 0.25 : 0) + (genome.growth !== 'none' ? 0.15 : 0))
  const dryFit = clamp((g.thorns ?? 0) * 0.4 + (g.plating ?? 0) * 0.4 + (g.sharpness ?? 0) * 0.25 + (g.crystal ?? 0) * 0.35 + girthN * 0.3 - (g.wet ?? 0) * 0.5 + 0.2)
  const moisture = clamp(mix(dryFit, wetFit, pr.moisture))

  // Mineral / carbon: crystal, iridescence, armour plates, cut faces.
  const mineral = clamp(0.15 + (g.crystal ?? 0) * 0.65 + (g.iridescence ?? 0) * 0.45 + (g.plating ?? 0) * 0.35 + (g.facets ?? 0) * 0.3 + (g.square ?? 0) * 0.2 + (g.angles ?? 0) * 0.15)

  // Salience-weighted combination so a planet's defining extremes actually sculpt its flora.
  const terms = [
    [1.1, habitat],
    [0.7 + Math.abs(pr.gravity - 0.4) * 2.4, gravity],
    [0.5 + Math.abs(pr.light - 0.55) * 2.4, light],
    [0.4 + pr.wind * 2.2, wind],
    [pr.heat * 3.0, heat],
    [pr.cold * 2.6, cold],
    [0.4 + Math.abs(pr.moisture - 0.45) * 1.8, moisture],
    [pr.mineral * 1.6, mineral],
  ]
  let num = 0, den = 0
  for (const [wt, val] of terms) { num += wt * val; den += wt }
  let score = den > 0 ? num / den : 0.5
  if (rollBanned) score *= 0.15

  const breakdown = {
    habitat: +habitat.toFixed(3), gravity: +gravity.toFixed(3), light: +light.toFixed(3),
    wind: +wind.toFixed(3), heat: +heat.toFixed(3), cold: +cold.toFixed(3),
    moisture: +moisture.toFixed(3), mineral: +mineral.toFixed(3),
  }

  // Optional phenotype check when a grown mesh is provided.
  if (mesh) {
    const desc = measure(mesh), q = quality(mesh, desc)
    if (q <= 0) return { score: 0, breakdown: { ...breakdown, mesh: 0 } }
    const targetAspect = mix(2.4, 0.55, clamp(pr.gravity * 0.65 + pr.wind * 0.45 * (1 - pr.floating)))
    const aspectFit = Math.exp(-((Math.log(Math.max(0.1, desc.aspect) / targetAspect)) ** 2) * 0.9)
    const glowFit = mix(1 - desc.glow * 0.25, desc.glow, pr.dim)
    const motionFit = mix(1 - desc.motion * 0.45, desc.motion, clamp(pr.wind * 0.75 + (1 - pr.cold) * 0.25))
    const meshScore = clamp(0.45 * aspectFit + 0.25 * glowFit + 0.15 * motionFit + 0.15 * q)
    breakdown.mesh = +meshScore.toFixed(3)
    score = mix(score, meshScore, 0.3)
  }

  return { score: +clamp(score).toFixed(4), breakdown }
}

/** Normalized 0..1 distance between two genomes for niche sharing and species deduplication. */
export function genomeDistance(a, b) {
  let d = a.family === b.family ? 0 : 0.45
  let parts = 0
  for (const k of ['form', 'stem', 'cover', 'tip', 'growth', 'roots']) if (a[k] !== b[k]) parts++
  d += (parts / 6) * 0.2
  d += clamp(Math.abs(Math.log(Math.max(0.1, a.height) / Math.max(0.1, b.height))) / 2.2) * 0.15
  const keys = ['girth', 'spread', 'droop', 'tipSize', 'molten', 'frost', 'crystal', 'wet', 'bubbly', 'iridescence', 'thorns', 'plating', 'veins', 'run', 'hover']
  let gSum = 0
  for (const k of keys) gSum += Math.min(1, Math.abs((a.genes?.[k] ?? 0) - (b.genes?.[k] ?? 0)))
  d += (gSum / keys.length) * 0.2
  return +clamp(d).toFixed(4)
}

/** Keep an evolved genome faithful to its family contract and its planet's physical rules. */
function planetClean(genome, w, pr) {
  const f = FAMILIES.get(genome.family), G = genesOf(f), genes = { ...genome.genes }
  const isFree = f.habitat === 'adrift' || MOVE.some(k => f.genes[k]?.[1] > 0)
  for (const k of MOVE) if (!isFree && !f.genes[k]) genes[k] = 0
  if (pr.floating > 0.7) { genes.roll = 0; if (isFree) genes.hover = Math.max(genes.hover ?? 0, 0.55) }
  if (!f.genes.deep) genes.deep = 0
  for (const k in G) {
    if (!(k in genes)) continue
    const lo = G[k].set ? G[k].min : G[k].low, hi = G[k].set ? G[k].max : G[k].high
    genes[k] = clamp(genes[k], lo, hi)
  }
  const height = +clamp(genome.height, Math.max(0.15, f.height[0] * 0.35), Math.min(24, f.height[1] * 2.4)).toFixed(2)
  const world = { finish: w.finish, lit: w.lit, seed: w.planet.seed, ...(w.stuff ? { matter: w.stuff } : {}) }
  return resolve({ ...genome, name: undefined, height, genes, world })
}

/** Mutate a parent genome in a planet's gene pool: explores height, shape, matter, armour, light, life and parts. */
function mutateForPlanet(parent, rng, w, pr, rate = 0.38) {
  const seed = rng.int(1, 9999999)
  const base = vary(parent, seed, rate * rng.range(0.6, 1.15))
  const f = FAMILIES.get(base.family), G = genesOf(f), genes = { ...base.genes }
  let height = base.height * Math.exp(rng.gauss() * rate * 0.42)
  const patch = { height, palette: rng.chance(0.18) ? w.palettes[rng.int(0, w.palettes.length - 1)] : base.palette, hue: Math.round(clamp((base.hue ?? 0) + rng.gauss() * 10 * rate, -18, 18)) }

  // Occasionally explore another part the family itself allows.
  if (rng.chance(0.22)) {
    const slot = rng.pick(['form', 'stem', 'cover', 'tip', 'growth', 'roots'])
    const table = f[slot]
    if (table && typeof table === 'object' && Object.keys(table).length > 1) patch[slot] = rng.weighted(table)
  }

  // Mutate adaptive cross-cutting dials (matter, armour, angular, light, life) and stock shape dials.
  const adaptive = [...MATTER, ...ARMOUR, ...ANGULAR, ...LIGHT, ...LIFE]
  if (!f.build) adaptive.push('girth', 'spread', 'droop', 'flare', 'lean', 'tipSize', 'tipCount', 'coverDensity', 'tendrilLength')
  const count = rng.int(2, 5)
  for (let i = 0; i < count; i++) {
    const k = rng.pick(adaptive)
    if (!G[k]) continue
    const lo = G[k].set ? G[k].min : G[k].low, hi = G[k].set ? G[k].max : G[k].high
    const span = hi - lo
    if (span <= 0) continue
    const cur = genes[k] ?? G[k].default
    genes[k] = rng.chance(0.15) ? lo : clamp(cur + rng.gauss() * span * rate * 0.8, lo, hi)
  }
  return planetClean({ ...base, ...patch, genes }, w, pr)
}

/** Seed `count` founder species drawn across distinct families allowed on `w`. */
function seedFounders(w, pr, rng, seedBase, count) {
  const pool = new Map(w.families)
  const founders = []
  for (let i = 0; i < count; i++) {
    const table = pool.size ? Object.fromEntries(pool) : Object.fromEntries(w.families)
    const family = rng.weighted(table)
    pool.delete(family)
    const g = speciesOf(w, seedBase * 97 + i + 1, { family })
    founders.push(planetClean(g, w, pr))
  }
  return founders
}

/**
 * Evolve a planet's flora over several headless generations under its own physical pressures.
 * Returns { world, pressures, species, scores, generations }.
 */
export function evolvePlanet(planet, seed, { founders = 20, generations = 6, species = 12, measure: useMesh = false, detail = 0.08, mutationRate = 0.38 } = {}) {
  const w = resolveWorld(planet), pr = pressuresOf(w)
  const s = seed ?? w.planet.seed ?? 1
  const rng = new Rng(`evolve:${w.planet.seed ?? 0}:${s}`)
  const evalOne = g => {
    let mesh = null
    if (useMesh) { try { mesh = grow(g, { detail }) } catch { return { genome: g, fitness: 0, breakdown: {} } } }
    const { score, breakdown } = fitnessOf(g, w, mesh)
    return { genome: g, fitness: score, breakdown }
  }

  let pop = seedFounders(w, pr, rng.fork('founders'), s, founders).map(evalOne)
  const bestByFamily = new Map()
  const remember = list => {
    for (const ind of list) {
      const prev = bestByFamily.get(ind.genome.family)
      if (!prev || ind.fitness > prev.fitness) bestByFamily.set(ind.genome.family, ind)
    }
  }
  remember(pop)

  const record = (gen, list) => {
    let sum = 0, best = 0
    const fams = new Set()
    for (const x of list) { sum += x.fitness; if (x.fitness > best) best = x.fitness; fams.add(x.genome.family) }
    return { gen, mean: +(sum / Math.max(1, list.length)).toFixed(4), best: +best.toFixed(4), families: fams.size }
  }
  const history = [record(0, pop)]

  // Niche-preserving fitness sharing prevents one family from wiping out the rest of the ecosystem.
  const share = list => {
    const famCount = new Map()
    for (const x of list) famCount.set(x.genome.family, (famCount.get(x.genome.family) ?? 0) + 1)
    return list.map(x => {
      const c = famCount.get(x.genome.family) ?? 1
      return { ...x, shared: x.fitness / (1 + Math.max(0, c - 1) * 0.32) }
    })
  }

  const pickParent = (scored, r) => {
    let best = scored[r.int(0, scored.length - 1)]
    for (let t = 0; t < 2; t++) {
      const cand = scored[r.int(0, scored.length - 1)]
      if (cand.shared > best.shared) best = cand
    }
    return best.genome
  }

  for (let gen = 1; gen <= generations; gen++) {
    const r = rng.fork('gen:' + gen)
    const scored = share(pop).sort((a, b) => b.shared - a.shared)
    const rawBest = pop.reduce((a, b) => b.fitness > a.fitness ? b : a, pop[0])
    const keepN = Math.max(2, Math.round(founders * 0.4))
    const next = [{ genome: rawBest.genome, fitness: rawBest.fitness, breakdown: rawBest.breakdown }]
    for (const s0 of scored) {
      if (next.length >= keepN) break
      if (s0.genome === rawBest.genome) continue
      next.push({ genome: s0.genome, fitness: s0.fitness, breakdown: s0.breakdown })
    }

    const trials = useMesh ? 1 : 2
    while (next.length < founders) {
      const roll = r.next()
      let bestInd = null
      for (let t = 0; t < trials; t++) {
        let child
        if (roll < 0.65) {
          child = mutateForPlanet(pickParent(scored, r), r, w, pr, mutationRate)
        } else if (roll < 0.92) {
          const a = pickParent(scored, r), b = pickParent(scored, r)
          child = planetClean(cross(a, b, r.int(1, 9999999)), w, pr)
          if (r.chance(0.5)) child = mutateForPlanet(child, r, w, pr, mutationRate * 0.6)
        } else {
          const family = r.weighted(Object.fromEntries(w.families))
          child = planetClean(speciesOf(w, r.int(1, 9999999), { family }), w, pr)
        }
        const ind = evalOne(child)
        if (!bestInd || ind.fitness > bestInd.fitness) bestInd = ind
      }
      next.push(bestInd)
    }

    pop = next
    remember(pop)
    history.push(record(gen, pop))
  }

  // Final species selection: blend top evolved candidates with per-family elites, keeping distinct species & ecological spread.
  const pool = [...pop, ...bestByFamily.values()].sort((a, b) => b.fitness - a.fitness)
  const chosen = []
  const usedFamilies = new Set()
  const target = Math.max(1, species)

  while (chosen.length < target && pool.length) {
    let bestIdx = 0, bestVal = -1
    for (let i = 0; i < pool.length; i++) {
      const c = pool[i]
      let minDist = 1
      for (const q of chosen) { const d = genomeDistance(c.genome, q.genome); if (d < minDist) minDist = d }
      if (chosen.length && minDist < 0.08) continue
      const famBonus = usedFamilies.has(c.genome.family) ? 0.82 : 1.08
      const val = c.fitness * famBonus * (0.78 + 0.22 * minDist)
      if (val > bestVal) { bestVal = val; bestIdx = i }
    }
    if (bestVal < 0) break
    const [picked] = pool.splice(bestIdx, 1)
    chosen.push(picked)
    usedFamilies.add(picked.genome.family)
  }

  chosen.sort((a, b) => b.fitness - a.fitness)
  return {
    world: w,
    pressures: pr,
    species: chosen.map(x => x.genome),
    scores: chosen.map(x => ({ fitness: x.fitness, breakdown: x.breakdown })),
    generations: history,
  }
}

const FLORA_CACHE = new Map()
const CACHE_LIMIT = 64

function cacheKey(planet, seed, opts) {
  const p = typeof planet === 'string' ? planet : JSON.stringify(planet?.planet ?? planet)
  return `${p}|${seed ?? ''}|${JSON.stringify(opts)}`
}

/** Evolved species list for a planet, deterministic per planet seed and fast enough to run when opening a planet. */
export function worldFlora(planet, seed, opts = {}) {
  const key = cacheKey(planet, seed, opts)
  let list = FLORA_CACHE.get(key)
  if (!list) {
    list = evolvePlanet(planet, seed, opts).species
    if (FLORA_CACHE.size >= CACHE_LIMIT) FLORA_CACHE.delete(FLORA_CACHE.keys().next().value)
    FLORA_CACHE.set(key, list)
  }
  return list.map(g => ({ ...g, genes: { ...g.genes }, ...(g.world ? { world: { ...g.world } } : {}) }))
}
