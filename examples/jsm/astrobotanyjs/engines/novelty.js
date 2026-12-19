// Quality-diversity novelty archive: measures any grown plant on cheap geometry, colour, light and motion traits,
// keeps the most unusual valid specimen in each niche cell, and draws novel species from the archive.
import '../families/index.js'
import { FAMILIES } from '../families/registry.js'
import { Rng } from '../core/rng.js'
import { clamp, mix, smooth } from '../core/math.js'
import { lin2lab } from '../core/color.js'
import { inventPalette } from '../core/palette.js'
import { cross, evolve, genesOf, PARTS, resolve, vary } from '../genome.js'
import { grow } from '../grow.js'
import { MATTER } from '../parts/matter.js'

const ARMOUR = ['thorns', 'barbs', 'hooks', 'plating', 'sharpness']
const ANGULAR = ['square', 'facets', 'angles', 'steps']
const LIGHT = ['run', 'dots', 'ring', 'spark', 'veins']
const LIFE = ['breath', 'beat', 'throb', 'restless', 'wave']
const MOVE = ['hover', 'roam', 'roll', 'spin']
const PART_KEYS = Object.keys(PARTS)

/** Default 4 x 4 x 3 = 48-cell niche grid over silhouette aspect, structural complexity, and vitality. */
export const DEFAULT_GRID = {
  axes: [
    { name: 'aspect', edges: [0.65, 1.15, 2.0], labels: ['flat', 'wide', 'upright', 'spire'], of: d => d.aspect },
    { name: 'complexity', edges: [0.22, 0.42, 0.64], labels: ['spare', 'modest', 'lush', 'intricate'], of: d => (d.vector[1] + d.vector[2]) * 0.5 },
    { name: 'energy', edges: [0.24, 0.5], labels: ['still', 'lively', 'radiant'], of: d => (d.glow + d.motion) * 0.5 },
  ],
}

/** Measure any grown plant (or genome) on cheap traits for novelty and fitness scoring. */
export function measure(plant, { detail = 0.1 } = {}) {
  const m = plant?.position ? plant : grow(plant, { detail })
  const n = m.count
  const lo = m.min ?? [0, 0, 0], hi = m.max ?? [0, 0.01, 0]
  const height = Math.max(0.01, hi[1] - Math.min(0, lo[1]))
  const spanX = hi[0] - lo[0], spanZ = hi[2] - lo[2]
  const spread = Math.max(0.01, Math.hypot(spanX, spanZ) * 0.70710678)
  const aspect = height / spread

  const P = m.position, N = m.normal, R = m.root, B = m.bind, I = m.ink, G = m.glow
  const step = Math.max(1, Math.floor(n / 1800))
  const BINS = 24
  const azAll = new Float32Array(BINS)
  const azStem = new Uint8Array(BINS)
  const azOuter = new Uint8Array(BINS)
  const stemPhases = new Set()
  const organPivots = new Set()

  let samples = 0, stemCount = 0, partCount = 0, lowCount = 0, nanCount = 0, badNorms = 0
  let sumL = 0, sumC = 0, sumA = 0, sumB = 0, sumW = 0
  let sumGlow = 0, glowHits = 0, sumFlex = 0, sumAmp = 0

  const yFloor = -0.06 * Math.max(m.height ?? height, 0.01)
  const yStemCut = lo[1] + height * 0.22
  const rOuterCut = spread * 0.14

  for (let i = 0; i < n; i += step) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]
    if (!Number.isFinite(x + y + z)) { nanCount++; continue }
    if (N) { const nl = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); if (!(Math.abs(nl - 1) < 0.05)) badNorms++ }
    samples++
    if (y < yFloor) lowCount++

    const r = Math.hypot(x, z)
    const ang = Math.atan2(z, x)
    const bin = ((Math.floor(((ang + Math.PI) / (Math.PI * 2)) * BINS) % BINS) + BINS) % BINS
    azAll[bin] += r + 0.001 * height

    const isPart = R[i * 4 + 3] > 0
    if (isPart) {
      partCount++
      // Quantize pivot to ~1.5% of box so vertices of one organ merge while separate organs stay distinct.
      const rx = (R[i * 4] >> 9) + 64, ry = (R[i * 4 + 1] >> 9) + 64, rz = (R[i * 4 + 2] >> 9) + 64
      organPivots.add((rx << 14) | (ry << 7) | rz)
    } else {
      stemCount++
      if (y > yStemCut) {
        stemPhases.add((B[i * 4 + 1] * 24 / 65536) | 0)
        if (r > rOuterCut) azStem[bin] = 1
      }
    }
    if (y > yStemCut && r > rOuterCut) azOuter[bin] = 1

    // Colour in OKLab (ink stores sqrt of linear RGB).
    const lr = (I[i * 4] / 255) ** 2, lg = (I[i * 4 + 1] / 255) ** 2, lb = (I[i * 4 + 2] / 255) ** 2
    const [L, a, b] = lin2lab([lr, lg, lb])
    const C = Math.hypot(a, b)
    const w = C * C + 1e-4
    sumL += L; sumC += C; sumA += a * w; sumB += b * w; sumW += w

    const ga = G[i * 4 + 3] / 255
    sumGlow += ga
    if (ga > 0.1) glowHits++

    sumFlex += B[i * 4] / 65535
    sumAmp += B[i * 4 + 2] / 65535
  }

  const inv = samples ? 1 / samples : 0
  const lightness = sumL * inv
  const chroma = sumC * inv
  const hue = sumW > 0 ? ((Math.atan2(sumB, sumA) * 180 / Math.PI) + 360) % 360 : 0

  const glowMean = sumGlow * inv
  const glowShare = glowHits * inv
  const glow = clamp(glowMean * 2.3 + glowShare * 0.35)

  // Branch count from distinct stem phase bands and contiguous outer azimuthal clusters.
  const occ = stemCount >= samples * 0.08 ? azStem : azOuter
  let runs = 0
  for (let i = 0; i < BINS; i++) if (occ[i] && !occ[(i + BINS - 1) % BINS]) runs++
  if (runs === 0 && occ[0]) runs = 1
  const branches = Math.max(1, Math.max(runs, Math.min(stemPhases.size, 24)))
  const organs = organPivots.size

  // Symmetry: blend radial evenness with best bilateral mirror match across the 24 azimuth bins.
  let azSum = 0, azSq = 0
  for (let i = 0; i < BINS; i++) { azSum += azAll[i]; azSq += azAll[i] * azAll[i] }
  const azMean = azSum / BINS
  const azVar = Math.max(0, azSq / BINS - azMean * azMean)
  const radial = azMean > 1e-7 ? Math.exp(-(Math.sqrt(azVar) / azMean) * 1.25) : 1
  let bestMirror = 0
  if (azSq > 1e-12) {
    for (let k = 0; k < BINS; k++) {
      let s = 0
      for (let d = 0; d < BINS; d++) s += azAll[(k + d) % BINS] * azAll[(k - d + BINS) % BINS]
      if (s > bestMirror) bestMirror = s
    }
    bestMirror = clamp(bestMirror / azSq)
  } else bestMirror = 1
  const symmetry = clamp(radial * 0.65 + bestMirror * 0.35)

  // Motion energy: mesh sway/swing combined with genome life, light-pulse and free-movement dials.
  const g = m.genome?.genes ?? {}
  const meanFlex = sumFlex * inv, meanAmp = sumAmp * inv
  const lifeE = (g.breath ?? 0) * 0.3 + (g.beat ?? 0) * 0.35 + (g.throb ?? 0) * 0.35 + (g.restless ?? 0) * 0.25 + (g.wave ?? 0) * 0.25 +
    ((g.hover ?? 0) + (g.roam ?? 0) + (g.roll ?? 0) + (g.spin ?? 0)) * 0.45 +
    ((g.run ?? 0) + (g.dots ?? 0) + (g.ring ?? 0) + (g.spark ?? 0)) * 0.1
  const pace = 0.55 + (g.tempo ?? 0.3) * 0.7 + Math.abs(g.signal ?? 0.3) * 0.25
  const motion = clamp(1 - Math.exp(-(meanFlex * 0.45 + meanAmp * 1.5 + lifeE * pace * 0.75)))

  const totalIdx = Math.max(1, m.index?.length ?? 1)
  const thinShare = (m.thinCount ?? 0) / totalIdx
  const glassShare = (m.glassCount ?? 0) / totalIdx

  // Normalized 8-D behavioural vector in [0, 1]^8 (hue circular via cos/sin weighted by chroma).
  const aspectN = clamp((Math.log2(clamp(aspect, 0.125, 8)) + 3) / 6)
  const branchN = clamp(Math.log2(branches) / 4.5)
  const organN = clamp(Math.log2(organs + 1) / 7)
  const sat = clamp(chroma / 0.16)
  const rad = hue * Math.PI / 180
  const vector = [
    +aspectN.toFixed(4), +branchN.toFixed(4), +organN.toFixed(4),
    +(0.5 + 0.5 * sat * Math.cos(rad)).toFixed(4), +(0.5 + 0.5 * sat * Math.sin(rad)).toFixed(4),
    +glow.toFixed(4), +motion.toFixed(4), +symmetry.toFixed(4),
  ]

  return {
    height: +height.toFixed(3), spread: +spread.toFixed(3), aspect: +aspect.toFixed(3),
    branches, organs, hue: +hue.toFixed(1), chroma: +chroma.toFixed(4), lightness: +lightness.toFixed(4),
    glow: +glow.toFixed(4), glowShare: +glowShare.toFixed(4), motion: +motion.toFixed(4), symmetry: +symmetry.toFixed(4),
    thinShare: +thinShare.toFixed(4), glassShare: +glassShare.toFixed(4), partShare: +(partCount * inv).toFixed(4),
    triangles: m.triangles ?? 0, badPoints: nanCount, badNormals: +(badNorms * inv).toFixed(4), belowShare: +(lowCount * inv).toFixed(4),
    vector,
  }
}

/** Euclidean behavioural distance between two measured descriptors (or vectors). */
export function distance(a, b) {
  const va = a.vector ?? a, vb = b.vector ?? b
  let s = 0
  for (let i = 0; i < va.length; i++) { const d = va[i] - vb[i]; s += d * d }
  return Math.sqrt(s)
}

/** Quality score 0..1 for quality-diversity selection. Returns 0 for broken or degenerate meshes. */
export function quality(mesh, desc = null) {
  if (!mesh || !mesh.count || !mesh.triangles) return 0
  if (!desc) desc = measure(mesh)
  if (desc.badPoints > 0 || desc.badNormals > 0.002 || !Number.isFinite(desc.height + desc.spread)) return 0
  if (mesh.triangles > 320000) return 0
  if (desc.height < 0.02 || desc.spread < 0.005) return 0
  if (desc.belowShare > 0.045 && !(mesh.genome?.genes?.deep > 0)) return 0

  const silhouette = smooth(0.05, 0.25, desc.aspect) * (1 - smooth(8, 16, desc.aspect))
  const tone = 1 - clamp(Math.abs(desc.lightness - 0.5) * 1.4, 0, 0.65)
  const colour = 0.4 + 0.6 * smooth(0.012, 0.085, desc.chroma)
  const lightBalance = desc.glowShare > 0.65 ? 1 - smooth(0.65, 1, desc.glowShare) * 0.45 : 0.7 + 0.3 * smooth(0.01, 0.18, desc.glow)
  const substance = 0.35 + 0.65 * smooth(1, 8, desc.branches + desc.organs)
  return +clamp(silhouette * (0.28 * tone + 0.24 * colour + 0.22 * lightBalance + 0.26 * substance)).toFixed(4)
}

/** Map a measured descriptor to its niche cell in `grid`. */
export function nicheOf(desc, grid = DEFAULT_GRID) {
  const coords = [], parts = []
  for (const ax of grid.axes) {
    const v = ax.of(desc)
    let i = 0
    while (i < ax.edges.length && v >= ax.edges[i]) i++
    coords.push(i)
    parts.push(ax.labels[i])
  }
  return { key: coords.join(':'), coords, label: parts.join(' · ') }
}

/** Keep mutated/crossed genomes valid: rooted families stay grounded and pinned genes stay inside their family bounds. */
export function sanitizeGenome(genome) {
  const f = FAMILIES.get(genome.family)
  if (!f) return genome
  const G = genesOf(f), genes = { ...genome.genes }
  const isFree = f.habitat === 'adrift' || MOVE.some(k => f.genes[k]?.[1] > 0)
  for (const k of MOVE) if (!isFree && !f.genes[k]) genes[k] = 0
  if (!f.genes.deep) genes.deep = 0
  for (const k in G) {
    if (!(k in genes)) continue
    const lo = G[k].set ? G[k].min : G[k].low, hi = G[k].set ? G[k].max : G[k].high
    genes[k] = clamp(genes[k], lo, hi)
  }
  const height = +clamp(genome.height, Math.max(0.15, f.height[0] * 0.4), Math.min(24, f.height[1] * 2.2)).toFixed(2)
  return resolve({ ...genome, name: undefined, height, genes })
}

/** Mutate or cross archive parents to explore new niches without breaking anatomy. */
export function mutateGenome(parentA, parentB, rng) {
  const ids = [...FAMILIES.keys()]
  const seed = rng.int(1, 9999999)
  const roll = rng.next()
  let child

  if (!parentA || roll < 0.16) {
    child = resolve({ seed, family: rng.pick(ids) })
  } else if (parentB && roll < 0.5) {
    child = cross(parentA, parentB, seed)
    if (rng.chance(0.55)) child = vary(child, seed + 1, rng.range(0.15, 0.45))
  } else if (roll < 0.7) {
    const keep = PART_KEYS.filter(() => rng.chance(0.45))
    child = evolve(parentA, seed, keep)
  } else {
    child = vary(parentA, seed, rng.range(0.25, 0.7))
  }

  // Push a few cross-cutting dials (matter, armour, angular, light, life, height, palette) to reach far corners of the grid.
  const f = FAMILIES.get(child.family), G = genesOf(f), genes = { ...child.genes }
  let height = child.height, palette = child.palette
  const tweaks = rng.int(1, 3)
  for (let t = 0; t < tweaks; t++) {
    const band = rng.weighted({ matter: 2, armour: 1.4, angular: 1.2, light: 2, life: 2, shape: 2.2, palette: 1.4 })
    if (band === 'matter') {
      const k = rng.pick(MATTER)
      genes[k] = rng.chance(0.25) ? 0 : +rng.range(0.2, 1).toFixed(3)
    } else if (band === 'armour') {
      const k = rng.pick(ARMOUR)
      genes[k] = rng.chance(0.3) ? 0 : +rng.range(0.2, 0.95).toFixed(3)
    } else if (band === 'angular') {
      const k = rng.pick(ANGULAR)
      genes[k] = rng.chance(0.35) ? 0 : +rng.range(0.25, 1).toFixed(3)
    } else if (band === 'light') {
      const k = rng.pick(LIGHT)
      if (!G[k]?.set) genes[k] = rng.chance(0.25) ? 0 : +rng.range(0.2, 1).toFixed(3)
    } else if (band === 'life') {
      const k = rng.pick(LIFE)
      if (!G[k]?.set) genes[k] = rng.chance(0.25) ? 0 : +rng.range(0.15, 1).toFixed(3)
    } else if (band === 'shape') {
      height = +(child.height * rng.range(0.55, 1.75)).toFixed(2)
      for (const k of ['spread', 'girth', 'arms', 'droop', 'tipSize']) {
        if (G[k]?.set && rng.chance(0.45)) genes[k] = rng.range(G[k].min, G[k].max)
      }
    } else if (band === 'palette') {
      palette = inventPalette(rng.fork('pal:' + t))
    }
  }
  return sanitizeGenome({ ...child, height, palette, genes })
}

/** Quality-diversity grid holding the most unusual valid species per niche. */
export class NoveltyArchive {
  constructor({ grid = DEFAULT_GRID, k = 10, historyLimit = 256 } = {}) {
    this.grid = grid
    this.k = k
    this.historyLimit = historyLimit
    this.cells = new Map()
    this.history = []
    this.evaluated = 0
    this.rejected = 0
  }

  get totalCells() { return this.grid.axes.reduce((p, a) => p * a.labels.length, 1) }

  coverage() {
    const filled = this.cells.size, total = this.totalCells
    return { filled, total, ratio: +(filled / total).toFixed(4) }
  }

  /** Mean distance to the k nearest archived behaviours (0..1+). */
  noveltyOf(desc, excludeKey = null) {
    const vec = desc.vector ?? desc
    const dists = []
    for (const [key, e] of this.cells) if (key !== excludeKey) dists.push(distance(vec, e.measures.vector))
    for (const v of this.history) dists.push(distance(vec, v))
    if (!dists.length) return 1
    dists.sort((a, b) => a - b)
    const take = Math.min(this.k, dists.length)
    let sum = 0
    for (let i = 0; i < take; i++) sum += dists[i]
    return +(sum / take).toFixed(4)
  }

  /** Score one candidate (genome or grown mesh) and keep it if it wins its niche cell. */
  consider(genome, { mesh = null, detail = 0.1 } = {}) {
    this.evaluated++
    const m = mesh ?? grow(genome, { detail })
    const g = m.genome ?? resolve(genome)
    const desc = measure(m)
    const q = quality(m, desc)
    if (q <= 0) { this.rejected++; return { added: false, quality: 0, measures: desc } }

    const niche = nicheOf(desc, this.grid)
    const nov = this.noveltyOf(desc, niche.key)
    const score = +(nov * 0.72 + q * 0.28).toFixed(4)
    const prev = this.cells.get(niche.key)
    const added = !prev || score > prev.score

    if (added) {
      const entry = { genome: g, measures: desc, niche, quality: q, novelty: nov, score, picks: 0 }
      this.cells.set(niche.key, entry)
      if (this.history.length >= this.historyLimit) this.history.shift()
      this.history.push(desc.vector)
      return { added: true, replaced: !!prev, entry }
    }
    return { added: false, replaced: false, entry: prev, quality: q, novelty: nov, score }
  }

  /** Recompute novelty and combined scores against the final archive state. */
  refresh() {
    for (const [key, e] of this.cells) {
      e.novelty = this.noveltyOf(e.measures, key)
      e.score = +(e.novelty * 0.72 + e.quality * 0.28).toFixed(4)
    }
    return this
  }

  /** All niche elites ordered by niche coordinates. */
  entries() {
    return [...this.cells.values()].sort((a, b) => {
      for (let i = 0; i < a.niche.coords.length; i++) if (a.niche.coords[i] !== b.niche.coords[i]) return a.niche.coords[i] - b.niche.coords[i]
      return 0
    })
  }

  /** Pick an elite, preferring under-explored cells during search. */
  pickParent(rng) {
    const list = [...this.cells.values()]
    if (!list.length) return null
    let best = list[rng.int(0, list.length - 1)]
    for (let i = 0; i < 2; i++) {
      const cand = list[rng.int(0, list.length - 1)]
      const a = cand.score / (1 + cand.picks * 0.2), b = best.score / (1 + best.picks * 0.2)
      if (a > b) best = cand
    }
    best.picks++
    return best.genome
  }

  /** Run a headless quality-diversity search for `steps` candidates. */
  search({ steps = 200, seed = 1, detail = 0.08, seedCount = null, onProgress = null } = {}) {
    const rng = new Rng('novelty:' + seed)
    const ids = [...FAMILIES.keys()]
    const init = seedCount ?? Math.min(steps, Math.max(16, Math.round(steps * 0.25)))

    for (let i = 0; i < steps; i++) {
      let genome
      if (i < init || !this.cells.size) {
        const fam = ids[(i * 7 + rng.int(0, ids.length - 1)) % ids.length]
        genome = resolve({ seed: rng.int(1, 9999999), family: fam })
        if (rng.chance(0.45)) genome = mutateGenome(genome, null, rng.fork('init:' + i))
      } else {
        const a = this.pickParent(rng)
        const b = this.cells.size > 1 && rng.chance(0.45) ? this.pickParent(rng) : null
        genome = mutateGenome(a, b, rng.fork('step:' + i))
      }
      try { this.consider(genome, { detail }) } catch { this.rejected++ }
      if (onProgress && ((i + 1) % 100 === 0 || i === steps - 1)) onProgress(i + 1, steps, this)
    }
    return this.refresh()
  }

  /** Plain JSON snapshot, ready for out/novelty.json. */
  toJSON() {
    return {
      version: 1,
      evaluated: this.evaluated,
      rejected: this.rejected,
      coverage: this.coverage(),
      axes: this.grid.axes.map(({ name, edges, labels }) => ({ name, edges, labels })),
      entries: this.entries().map(({ genome, measures, niche, quality: q, novelty, score }) => ({
        niche: { key: niche.key, coords: niche.coords, label: niche.label },
        quality: q, novelty, score, measures, genome,
      })),
    }
  }

  /** Rehydrate an archive from JSON written by toJSON() / tools/novelty.mjs. */
  static fromJSON(data, grid = DEFAULT_GRID) {
    const a = new NoveltyArchive({ grid })
    a.evaluated = data.evaluated ?? data.entries?.length ?? 0
    a.rejected = data.rejected ?? 0
    for (const e of data.entries ?? []) {
      const key = e.niche?.key ?? nicheOf(e.measures, grid).key
      const niche = e.niche ?? nicheOf(e.measures, grid)
      a.cells.set(key, {
        genome: resolve(e.genome),
        measures: e.measures,
        niche,
        quality: e.quality ?? 0.5,
        novelty: e.novelty ?? 0.5,
        score: e.score ?? 0.5,
        picks: 0,
      })
    }
    return a
  }
}

export const createArchive = opts => new NoveltyArchive(opts)

let activeArchive = null
let lazyDefault = null

/** Register a loaded archive (e.g. from out/novelty.json) as the default source for novelSpecies(). */
export function setArchive(archiveOrJson) {
  if (!archiveOrJson) { activeArchive = null; return null }
  activeArchive = archiveOrJson instanceof NoveltyArchive ? archiveOrJson : NoveltyArchive.fromJSON(archiveOrJson)
  return activeArchive
}

/** Return the active archive, building a compact deterministic starter archive lazily if none was loaded. */
export function getArchive() {
  if (activeArchive) return activeArchive
  if (!lazyDefault) lazyDefault = new NoveltyArchive().search({ steps: 48, seed: 'default-archive', detail: 0.08 })
  return lazyDefault
}

/** Deterministic permutation order so sequential integer seeds visit every niche before repeating. */
function orderedEntries(archive) {
  const list = archive.entries()
  const r = new Rng('novel-order:' + list.length)
  for (let i = list.length - 1; i > 0; i--) {
    const j = r.int(0, i)
    const tmp = list[i]; list[i] = list[j]; list[j] = tmp
  }
  return list
}

/** Draw a species genome from the novelty archive, deterministic for `seed`. */
export function novelSpecies(seed = 1, { archive = null, niche = null, vary: amount = 0 } = {}) {
  const src = archive ? (archive instanceof NoveltyArchive ? archive : NoveltyArchive.fromJSON(archive)) : getArchive()
  let list = orderedEntries(src)
  if (!list.length) return resolve({ seed })

  if (niche) {
    const match = typeof niche === 'string'
      ? list.filter(e => e.niche.key === niche || e.niche.label.includes(niche))
      : list.filter(e => Object.entries(niche).every(([k, v]) => {
          const idx = src.grid.axes.findIndex(ax => ax.name === k)
          if (idx < 0) return true
          return typeof v === 'number' ? e.niche.coords[idx] === v : src.grid.axes[idx].labels[e.niche.coords[idx]] === v
        }))
    if (match.length) list = match
  }

  let picked
  if (typeof seed === 'number' && Number.isInteger(seed) && seed >= 0) {
    picked = list[seed % list.length]
  } else {
    const r = new Rng('novel:' + seed)
    picked = list[r.int(0, list.length - 1)]
  }
  const base = resolve(picked.genome)
  return amount > 0 ? sanitizeGenome(vary(base, seed, amount)) : base
}
