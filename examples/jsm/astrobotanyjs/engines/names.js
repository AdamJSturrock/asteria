// Name algebra: every morpheme carries concrete dial, part and palette rules, so names build the species they describe
// and generated names match what the plant is actually made of.
import { Rng } from '../core/rng.js'
import { clamp, mix } from '../core/math.js'
import { PALETTES } from '../core/palette.js'
import { FAMILIES } from '../families/registry.js'
import { resolve } from '../genome.js'

const hashStr = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return ((h ^ h >>> 13) >>> 0) % 999983 + 1 }
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : ''

/**
 * First-half morphemes (52 entries): each maps a word to part overrides, dial changes, fitting palettes and a score(genome)
 * function so describeName() only names traits the plant genuinely carries.
 */
export const PREFIXES = {
  glass: { about: 'clear glass stems and crystalline sheen', parts: { stem: 'glass' }, genes: { crystal: 0.35, wet: 0.2 }, palettes: ['Sea glass', 'Glacier vein', 'Pearl moth'], score: g => (g.stem === 'glass' ? 0.9 : 0) + (g.genes.crystal ?? 0) * 0.35 },
  frost: { about: 'rime-frosted skin and icy edges', genes: { frost: 0.78, crystal: 0.25 }, palettes: ['Glacier vein', 'Pearl moth', 'Sea glass'], score: g => (g.genes.frost ?? 0) * 1.25 },
  rime: { about: 'heavy hoarfrost crust and pale spines', genes: { frost: 0.88, thorns: 0.25 }, palettes: ['Glacier vein', 'Ink and milk', 'Pearl moth'], score: g => (g.genes.frost ?? 0) * 1.15 + (g.genes.thorns ?? 0) * 0.2 },
  ember: { about: 'cracked volcanic crust glowing with magma seams', genes: { molten: 0.78, throb: 0.45, run: 0.7 }, palettes: ['Ember reef', 'Blood moon', 'Mango shade'], score: g => (g.genes.molten ?? 0) * 1.3 },
  cinder: { about: 'charred dark plates split over glowing coals', parts: { skin: 'marbled' }, genes: { molten: 0.65, plating: 0.45 }, palettes: ['Blood moon', 'Sulphur vent', 'Ember reef'], score: g => (g.genes.molten ?? 0) * 0.9 + (g.genes.plating ?? 0) * 0.4 },
  lamp: { about: 'luminous bladder lanterns and bright pulses', parts: { tip: 'lantern' }, genes: { run: 0.8, spark: 0.6, tipSize: 1.25 }, palettes: ['Sulphur vent', 'Hot spring', 'Ember reef'], score: g => (g.tip === 'lantern' ? 0.95 : 0) + (g.genes.spark ?? 0) * 0.25 },
  lantern: { about: 'glowing lanterns and stalked light baubles', parts: { tip: 'lantern', cover: 'baubles' }, genes: { run: 0.75, spark: 0.65 }, palettes: ['Hot spring', 'Ember reef', 'Night orchid'], score: g => (g.tip === 'lantern' ? 0.6 : 0) + (g.cover === 'baubles' ? 0.5 : 0) },
  net: { about: 'hollow perforated lattice trunks and rungs', parts: { stem: 'lattice', cover: 'rungs' }, genes: { holes: 0.62, girth: 0.075 }, palettes: ['Deep lagoon', 'Verdigris', 'Sea glass'], score: g => (g.stem === 'lattice' ? 0.95 : 0) + (g.cover === 'rungs' ? 0.35 : 0) },
  hollow: { about: 'eaten-out netted limbs that breathe deeply', parts: { stem: 'lattice' }, genes: { holes: 0.65, breath: 0.65, girth: 0.08 }, palettes: ['Jade smoke', 'Dust lily', 'Void bloom'], score: g => (g.stem === 'lattice' ? 0.7 : 0) + (g.genes.breath ?? 0) * 0.45 },
  thorn: { about: 'stiff defensive thorns and sharp tips', parts: { cover: 'spines' }, genes: { thorns: 0.78, sharpness: 0.55 }, palettes: ['Blood moon', 'Kelp forge', 'Copper dusk'], score: g => (g.genes.thorns ?? 0) * 1.15 + (g.cover === 'spines' ? 0.35 : 0) },
  briar: { about: 'hooked, barbed thicket armour', parts: { form: 'thicket', cover: 'spines' }, genes: { thorns: 0.65, hooks: 0.65, barbs: 0.55 }, palettes: ['Blood moon', 'Bruised plum', 'Kelp forge'], score: g => (g.genes.hooks ?? 0) * 0.7 + (g.genes.thorns ?? 0) * 0.6 },
  hook: { about: 'clawed hooks and curled tips', genes: { hooks: 0.85, barbs: 0.65, curl: 1.15 }, palettes: ['Copper dusk', 'Blood moon', 'Royal rot'], score: g => (g.genes.hooks ?? 0) * 1.2 + (g.genes.barbs ?? 0) * 0.3 },
  iron: { about: 'overlapping armour plates and dark metallic sheen', parts: { stem: 'scaled' }, genes: { plating: 0.82, sharpness: 0.5 }, palettes: ['Ink and milk', 'Copper dusk', 'Dust lily'], score: g => (g.genes.plating ?? 0) * 1.15 + (g.stem === 'scaled' ? 0.35 : 0) },
  scale: { about: 'shingled plate stems and armoured scale-blades', parts: { stem: 'scaled', cover: 'scaleblades' }, genes: { plating: 0.55 }, palettes: ['Kelp forge', 'Verdigris', 'Copper dusk'], score: g => (g.stem === 'scaled' ? 0.65 : 0) + (g.cover === 'scaleblades' ? 0.55 : 0) },
  star: { about: 'layered radial starblooms and twinkling light', parts: { tip: 'starbloom' }, genes: { spark: 0.8, ring: 0.7 }, palettes: ['Ultraviolet', 'Void bloom', 'Night orchid'], score: g => (g.tip === 'starbloom' ? 0.9 : 0) + (g.genes.spark ?? 0) * 0.3 },
  moon: { about: 'pale orb heads with slow breathing rings', parts: { tip: 'sporeglobe' }, genes: { ring: 0.75, breath: 0.5 }, palettes: ['Pearl moth', 'Ink and milk', 'Glacier vein'], score: g => (g.tip === 'sporeglobe' ? 0.85 : 0) + (g.genes.ring ?? 0) * 0.3 },
  silk: { about: 'long streaming filaments and hanging curtains', parts: { cover: 'curtain', growth: 'streamers' }, genes: { tendrils: 22, tendrilLength: 2.0 }, palettes: ['Pearl moth', 'Salt rose', 'Sea glass'], score: g => (g.growth === 'streamers' ? 0.65 : 0) + (g.cover === 'curtain' ? 0.55 : 0) },
  velvet: { about: 'soft cilia fur and mottled dusky skin', parts: { cover: 'cilia', skin: 'mottled' }, genes: { coverDensity: 1.25 }, palettes: ['Bruised plum', 'Night orchid', 'Salt rose'], score: g => (g.cover === 'cilia' ? 0.8 : 0) + (g.skin === 'mottled' ? 0.3 : 0) },
  opal: { about: 'iridescent oil-film sheen across marbled tissue', parts: { skin: 'marbled' }, genes: { iridescence: 0.85, wet: 0.25 }, palettes: ['Pearl moth', 'Sea glass', 'Salt rose'], score: g => (g.genes.iridescence ?? 0) * 1.25 },
  mirror: { about: 'faceted glossy skin with strong iridescence', genes: { iridescence: 0.75, wet: 0.6, facets: 0.55 }, palettes: ['Ink and milk', 'Glacier vein', 'Sea glass'], score: g => (g.genes.iridescence ?? 0) * 0.7 + (g.genes.wet ?? 0) * 0.5 + (g.genes.facets ?? 0) * 0.4 },
  bubble: { about: 'translucent frothy bubbles and stalked baubles', parts: { cover: 'baubles' }, genes: { bubbly: 0.82 }, palettes: ['Sea glass', 'Hot spring', 'Deep lagoon'], score: g => (g.genes.bubbly ?? 0) * 1.25 },
  froth: { about: 'dense bubbly foam over fleshy melted stems', parts: { stem: 'flesh', cover: 'beads' }, genes: { bubbly: 0.88, girth: 0.065 }, palettes: ['Salt rose', 'Pearl moth', 'Sea glass'], score: g => (g.genes.bubbly ?? 0) * 0.95 + (g.stem === 'flesh' ? 0.35 : 0) },
  dew: { about: 'wet dripping skin hung with beaded droplets', parts: { cover: 'beads' }, genes: { wet: 0.85 }, palettes: ['Deep lagoon', 'Sea glass', 'Verdigris'], score: g => (g.genes.wet ?? 0) * 1.2 + (g.cover === 'beads' ? 0.25 : 0) },
  crystal: { about: 'cut mineral facets and crystal shard heads', parts: { tip: 'shard' }, genes: { crystal: 0.85, facets: 0.65 }, palettes: ['Glacier vein', 'Ultraviolet', 'Cobalt fire'], score: g => (g.genes.crystal ?? 0) * 1.15 + (g.tip === 'shard' ? 0.35 : 0) },
  prism: { about: 'sharply faceted iridescent crystal prisms', parts: { tip: 'shard' }, genes: { facets: 0.85, crystal: 0.7, iridescence: 0.6 }, palettes: ['Ultraviolet', 'Cobalt fire', 'Glacier vein'], score: g => (g.genes.facets ?? 0) * 0.85 + (g.genes.crystal ?? 0) * 0.6 },
  coil: { about: 'twined helical stems and corkscrew tips', parts: { form: 'helix', tip: 'corkscrew' }, genes: { curl: 1.25 }, palettes: ['Night orchid', 'Verdigris', 'Copper dusk'], score: g => (g.form === 'helix' ? 0.7 : 0) + (g.tip === 'corkscrew' ? 0.55 : 0) },
  braid: { about: 'twisted cord strands and looping roots', parts: { stem: 'strands', roots: 'loops' }, genes: { wander: 0.55 }, palettes: ['Kelp forge', 'Copper dusk', 'Dust lily'], score: g => (g.stem === 'strands' || g.stem === 'cords' || g.stem === 'twine' ? 0.85 : 0) + (g.roots === 'loops' ? 0.25 : 0) },
  ribbon: { about: 'whip-like flattened stems and streaming waves', parts: { stem: 'whip', growth: 'streamers' }, genes: { wave: 0.8, restless: 0.65 }, palettes: ['Coral noon', 'Deep lagoon', 'Salt rose'], score: g => (g.stem === 'whip' ? 0.75 : 0) + (g.genes.wave ?? 0) * 0.4 },
  ghost: { about: 'pale glassy limbs drifting weightlessly', parts: { stem: 'glass', roots: 'none' }, genes: { hover: 0.45, iridescence: 0.35 }, palettes: ['Ink and milk', 'Pearl moth', 'Glacier vein'], score: g => (g.stem === 'glass' ? 0.45 : 0) + (g.genes.hover ?? 0) * 0.7 },
  shadow: { about: 'dark marbled tissue with deep glowing veins', parts: { skin: 'marbled' }, genes: { veins: 0.75, run: 0.65 }, palettes: ['Void bloom', 'Blood moon', 'Ink and milk'], score: g => (g.skin === 'marbled' ? 0.45 : 0) + (g.genes.veins ?? 0) * 0.65 },
  blood: { about: 'crimson pulsing veins flowing inward', genes: { veins: 0.85, run: 0.85, signal: -0.65 }, palettes: ['Blood moon', 'Ember reef', 'Bruised plum'], score: g => (g.genes.veins ?? 0) * 0.8 + ((g.genes.signal ?? 0) < -0.2 ? 0.45 : 0) },
  salt: { about: 'pale crystalline crust with dry rime', genes: { crystal: 0.52, frost: 0.38 }, palettes: ['Salt rose', 'Pearl moth', 'Dust lily'], score: g => (g.genes.crystal ?? 0) * 0.65 + (g.genes.frost ?? 0) * 0.55 },
  honey: { about: 'glossy amber sap and warm wet drops', genes: { wet: 0.68, bubbly: 0.4 }, palettes: ['Mango shade', 'Sulphur vent', 'Copper dusk'], score: g => (g.genes.wet ?? 0) * 0.7 + (g.genes.bubbly ?? 0) * 0.5 },
  sulphur: { about: 'volcanic yellow vents and hot mineral crystals', genes: { molten: 0.42, crystal: 0.48 }, palettes: ['Sulphur vent', 'Toxic lime', 'Kelp forge'], score: g => (g.genes.molten ?? 0) * 0.6 + (g.genes.crystal ?? 0) * 0.55 },
  copper: { about: 'verdigris plates with warm iridescent sheen', genes: { iridescence: 0.55, plating: 0.45 }, palettes: ['Copper dusk', 'Verdigris', 'Jade smoke'], score: g => (g.genes.iridescence ?? 0) * 0.6 + (g.genes.plating ?? 0) * 0.55 },
  bone: { about: 'pale deeply ribbed skeletal columns', parts: { stem: 'ribbed' }, genes: { facets: 0.42 }, palettes: ['Dust lily', 'Pearl moth', 'Ink and milk'], score: g => (g.stem === 'ribbed' ? 0.8 : 0) + (g.genes.facets ?? 0) * 0.35 },
  flute: { about: 'fluted columnar necks and ringing light', parts: { stem: 'fluted' }, genes: { ring: 0.7 }, palettes: ['Jade smoke', 'Copper dusk', 'Pearl moth'], score: g => (g.stem === 'fluted' ? 0.85 : 0) + (g.genes.ring ?? 0) * 0.25 },
  pulse: { about: 'strong rhythmic heartbeat and running light waves', genes: { beat: 0.85, throb: 0.78, run: 0.85, tempo: 0.45 }, palettes: ['Cobalt fire', 'Ember reef', 'Night orchid'], score: g => (g.genes.beat ?? 0) * 0.75 + (g.genes.throb ?? 0) * 0.65 },
  weep: { about: 'arching weeping boughs draped in curtains', parts: { form: 'weeper', cover: 'curtain' }, genes: { droop: 0.65 }, palettes: ['Jade smoke', 'Deep lagoon', 'Night orchid'], score: g => (g.form === 'weeping' || g.form === 'weeper' ? 0.8 : 0) + (g.genes.droop ?? 0) * 0.4 },
  tide: { about: 'sea-fan silhouette streaming with tendrils', parts: { form: 'fan', cover: 'tendrils' }, genes: { wave: 0.85 }, palettes: ['Deep lagoon', 'Sea glass', 'Verdigris'], score: g => (g.form === 'fan' ? 0.65 : 0) + (g.cover === 'tendrils' ? 0.45 : 0) },
  storm: { about: 'restless jagged limbs flashing with sparks', genes: { restless: 1.35, spark: 0.85, angles: 0.5 }, palettes: ['Cobalt fire', 'Void bloom', 'Ultraviolet'], score: g => (g.genes.restless ?? 0) * 0.55 + (g.genes.spark ?? 0) * 0.5 },
  dusk: { about: 'ring-lit rims and darting twilight sparks', genes: { ring: 0.78, dots: 0.7 }, palettes: ['Copper dusk', 'Bruised plum', 'Night orchid'], score: g => (g.genes.ring ?? 0) * 0.65 + (g.genes.dots ?? 0) * 0.5 },
  candle: { about: 'tall spire with glowing lantern tips', parts: { form: 'spire', tip: 'lantern' }, genes: { run: 0.72 }, palettes: ['Mango shade', 'Ember reef', 'Sulphur vent'], score: g => (g.form === 'spire' ? 0.55 : 0) + (g.tip === 'lantern' ? 0.55 : 0) },
  stair: { about: 'stepped right-angle limbs rising in tiers', parts: { form: 'tiers' }, genes: { steps: 0.85, angles: 0.55, square: 0.7 }, palettes: ['Cobalt fire', 'Jade smoke', 'Copper dusk'], score: g => (g.genes.steps ?? 0) * 1.25 },
  grid: { about: 'square limbs turning at crisp right angles', parts: { cover: 'rungs' }, genes: { angles: 0.88, square: 0.85 }, palettes: ['Cobalt fire', 'Glacier vein', 'Ink and milk'], score: g => (g.genes.angles ?? 0) * 1.05 + (g.genes.square ?? 0) * 0.5 },
  shy: { about: 'sensitive touch-reactive crown that snaps shut', genes: { shy: 1.45, shut: 0.85, shrink: 0.85, snap: 0.85, ripple: 0.7 }, palettes: ['Salt rose', 'Bruised plum', 'Sea glass'], score: g => clamp((g.genes.shy ?? 0) / 1.5) * 0.85 + (g.genes.shut ?? 0) * 0.35 },
  snap: { about: 'barbed trap-like crown that bristles and snaps', genes: { shy: 1.25, shut: 0.9, snap: 0.95, bristle: 0.75, barbs: 0.55 }, palettes: ['Blood moon', 'Toxic lime', 'Royal rot'], score: g => (g.genes.shut ?? 0) * 0.65 + (g.genes.bristle ?? 0) * 0.55 },
  drift: { about: 'rootless floating plant with trailing streamers', parts: { roots: 'none', growth: 'streamers' }, genes: { hover: 0.65, roam: 0.45 }, palettes: ['Deep lagoon', 'Void bloom', 'Sea glass'], score: g => (g.genes.hover ?? 0) * 1.15 + (g.genes.roam ?? 0) * 0.4 },
  spin: { about: 'whirling umbrella canopy turning on its axis', parts: { form: 'umbrella', roots: 'none' }, genes: { spin: 0.7, hover: 0.4, ring: 0.75 }, palettes: ['Hot spring', 'Ultraviolet', 'Coral noon'], score: g => (g.genes.spin ?? 0) * 1.3 },
  siren: { about: 'flared trumpet blooms with streaming plumes', parts: { tip: 'trumpet', growth: 'plumes' }, genes: { wave: 0.75 }, palettes: ['Coral noon', 'Bruised plum', 'Ultraviolet'], score: g => (g.tip === 'trumpet' ? 0.8 : 0) + (g.growth === 'plumes' ? 0.35 : 0) },
  comet: { about: 'streaming bright tails and racing light dots', parts: { growth: 'streamers' }, genes: { dots: 0.88, signal: 0.9 }, palettes: ['Cobalt fire', 'Ultraviolet', 'Hot spring'], score: g => (g.growth === 'streamers' ? 0.55 : 0) + (g.genes.dots ?? 0) * 0.6 },
  jade: { about: 'wet marbled green stone-like tissue', parts: { skin: 'marbled' }, genes: { wet: 0.5, iridescence: 0.3 }, palettes: ['Jade smoke', 'Verdigris', 'Sea glass'], score: g => (g.skin === 'marbled' ? 0.4 : 0) + (g.genes.wet ?? 0) * 0.45 },
  acid: { about: 'bubbling luminous veins in toxic hues', genes: { bubbly: 0.58, veins: 0.85, run: 0.75 }, palettes: ['Toxic lime', 'Royal rot', 'Kelp forge'], score: g => (g.genes.bubbly ?? 0) * 0.6 + (g.genes.veins ?? 0) * 0.6 },
}

/**
 * Second-half body-plan morphemes (42 entries): each supplies a complete, safe structural archetype.
 */
export const SUFFIXES = {
  lamp: { about: 'glowing lantern heads on curved stems', parts: { form: 'vase', tip: 'lantern', roots: 'web' }, height: [1.2, 4.2], score: g => g.tip === 'lantern' ? 1 : 0 },
  cup: { about: 'open feeding cups on spreading arms', parts: { form: 'vase', tip: 'crown', roots: 'web' }, height: [1.4, 5], score: g => g.tip === 'crown' ? 0.95 : 0 },
  crown: { about: 'wide anemone crowns over a sturdy trunk', parts: { form: 'vase', tip: 'crown', roots: 'sprawl' }, height: [2.2, 7], score: g => (g.tip === 'crown' ? 0.75 : 0) + (g.form === 'vase' ? 0.3 : 0) },
  spire: { about: 'tall tapering leader with side whorls', parts: { form: 'spire', tip: 'cone', roots: 'sprawl' }, height: [3.5, 11], score: g => (g.form === 'spire' || g.form === 'mast' ? 0.85 : 0) + (g.tip === 'cone' ? 0.25 : 0) },
  mast: { about: 'ringed upright mast clad in blade whorls', parts: { form: 'mast', stem: 'mast', cover: 'whorls', tip: 'cone', roots: 'buttress' }, height: [4, 12], score: g => (g.form === 'mast' ? 0.85 : 0) + (g.cover === 'whorls' ? 0.35 : 0) },
  briar: { about: 'tangled thorny thicket', parts: { form: 'thicket', cover: 'spines', tip: 'beadknot', roots: 'sprawl' }, genes: { thorns: 0.6 }, height: [1.0, 3.2], score: g => (g.form === 'thicket' ? 0.7 : 0) + (g.genes.thorns ?? 0) * 0.45 },
  brush: { about: 'tufted clump throwing arching plumes', parts: { form: 'clump', growth: 'plumes', tip: 'beadknot', roots: 'web' }, height: [0.8, 2.8], score: g => (g.growth === 'plumes' ? 0.85 : 0) + (g.form === 'clump' ? 0.25 : 0) },
  bloom: { about: 'tall floral stem ending in a layered starbloom', parts: { form: 'single', tip: 'starbloom', roots: 'web' }, height: [0.7, 2.4], score: g => g.tip === 'starbloom' ? 1 : 0 },
  bell: { about: 'weeping stems hung with glowing bells', parts: { form: 'weeping', tip: 'lantern', roots: 'web' }, height: [1.4, 4.5], score: g => (g.form === 'weeping' ? 0.6 : 0) + (g.tip === 'lantern' ? 0.5 : 0) },
  veil: { about: 'arching limbs pouring shimmering curtains', parts: { form: 'weeper', cover: 'curtain', tip: 'lantern', roots: 'sprawl' }, height: [2.5, 8], score: g => (g.cover === 'curtain' ? 0.9 : 0) + (g.growth === 'streamers' ? 0.3 : 0) },
  parasol: { about: 'bent fluted neck under a colossal tilted disc', parts: { form: 'parasol', stem: 'fluted', tip: 'parasol', roots: 'sprawl' }, height: [3, 9], score: g => g.tip === 'parasol' ? 1.05 : 0 },
  shade: { about: 'wide umbrella canopy sheltering the ground', parts: { form: 'umbrella', tip: 'parasol', roots: 'buttress' }, height: [2.8, 8], score: g => (g.form === 'umbrella' ? 0.75 : 0) + (g.tip === 'parasol' ? 0.35 : 0) },
  palm: { about: 'plated trunk crowned with great arching fronds', parts: { form: 'palm', stem: 'plated', tip: 'plume', roots: 'sprawl' }, height: [3.2, 10], score: g => g.tip === 'plume' ? 1.05 : 0 },
  plume: { about: 'arching plumes and feathered crown fronds', parts: { form: 'clump', tip: 'plume', growth: 'plumes', roots: 'web' }, height: [1.5, 5], score: g => (g.tip === 'plume' ? 0.75 : 0) + (g.growth === 'plumes' ? 0.45 : 0) },
  fern: { about: 'flat planar fan of fronds', parts: { form: 'fan', tip: 'plume', roots: 'web' }, height: [0.8, 3.0], score: g => g.form === 'fan' ? 0.85 : 0 },
  coral: { about: 'branching porous reef fan', parts: { form: 'fan', stem: 'lattice', tip: 'crown', roots: 'web' }, genes: { holes: 0.55, girth: 0.055 }, height: [1.2, 4.0], score: g => (g.form === 'fan' ? 0.5 : 0) + (g.stem === 'lattice' ? 0.5 : 0) },
  fan: { about: 'single-plane branching fan', parts: { form: 'fan', stem: 'ribbed', tip: 'beadknot', roots: 'web' }, height: [1.0, 3.6], score: g => g.form === 'fan' ? 0.9 : 0 },
  orb: { about: 'stalks holding spherical floret globes', parts: { form: 'clump', tip: 'sporeglobe', roots: 'web' }, height: [0.8, 2.8], score: g => g.tip === 'sporeglobe' ? 1 : 0 },
  globe: { about: 'tall single sphere on a slender stalk', parts: { form: 'single', tip: 'sporeglobe', roots: 'web' }, height: [0.9, 3.0], score: g => g.tip === 'sporeglobe' ? 0.95 : 0 },
  ring: { about: 'nested armillary rings round a floating seed', parts: { form: 'tiers', tip: 'armillary', roots: 'web' }, height: [1.4, 4.5], score: g => g.tip === 'armillary' ? 1.05 : 0 },
  halo: { about: 'orbiting rings of petals round a lit core', parts: { form: 'vase', tip: 'orbit', roots: 'web' }, height: [1.2, 4.0], score: g => g.tip === 'orbit' ? 1.05 : 0 },
  shard: { about: 'clustered crystal spires rising from living roots', parts: { form: 'clump', stem: 'roots', tip: 'shard', roots: 'web' }, height: [0.9, 3.2], score: g => g.tip === 'shard' ? 1.05 : 0 },
  pitcher: { about: 'hanging ribbed vessels with glowing pools', parts: { form: 'vase', tip: 'pitcher', roots: 'web' }, height: [1.2, 3.5], score: g => g.tip === 'pitcher' ? 1.05 : 0 },
  urn: { about: 'stout vessels standing on flared stalks', parts: { form: 'clump', tip: 'pitcher', roots: 'sprawl' }, height: [1.0, 3.2], score: g => g.tip === 'pitcher' ? 0.95 : 0 },
  sac: { about: 'weeping canes hung with taut veined sacs', parts: { form: 'weeping', tip: 'sac', roots: 'sprawl' }, height: [1.4, 4.5], score: g => g.tip === 'sac' ? 1.05 : 0 },
  trumpet: { about: 'corded boughs ending in flared streaming trumpets', parts: { form: 'cordspire', stem: 'cords', tip: 'trumpet', roots: 'sprawl' }, height: [3.2, 9], score: g => g.tip === 'trumpet' ? 1.05 : 0 },
  horn: { about: 'flaring horn blooms on tiered limbs', parts: { form: 'tiers', tip: 'trumpet', roots: 'sprawl' }, height: [2.2, 6.5], score: g => g.tip === 'trumpet' ? 0.95 : 0 },
  vine: { about: 'twined helical stems tipped with corkscrews', parts: { form: 'helix', stem: 'twine', cover: 'rungs', tip: 'corkscrew', roots: 'loops' }, height: [2.4, 7], score: g => (g.form === 'helix' ? 0.85 : 0) + (g.tip === 'corkscrew' ? 0.3 : 0) },
  coil: { about: 'braided corkscrew coils climbing upward', parts: { form: 'helix', stem: 'strands', tip: 'corkscrew', roots: 'loops' }, height: [1.8, 5.5], score: g => g.tip === 'corkscrew' ? 0.95 : 0 },
  tree: { about: 'tall spreading canopy tree with sprawling roots', parts: { form: 'vase', stem: 'ribbed', tip: 'crown', roots: 'sprawl' }, height: [4, 11], score: g => (g.height >= 4 ? 0.55 : 0) + (g.form === 'vase' || g.form === 'cordspire' ? 0.35 : 0) },
  wood: { about: 'stout trunked tree with buttressed roots', parts: { form: 'tiers', stem: 'sinew', tip: 'crown', roots: 'buttress' }, height: [4, 11], score: g => (g.height >= 4 ? 0.5 : 0) + (g.roots === 'buttress' ? 0.45 : 0) },
  reed: { about: 'jointed clump of slender reeds', parts: { form: 'clump', stem: 'jointed', tip: 'cone', roots: 'web' }, height: [0.9, 2.8], score: g => (g.stem === 'jointed' ? 0.75 : 0) + (g.form === 'clump' ? 0.3 : 0) },
  bush: { about: 'dense branching shrub crowned with clusters', parts: { form: 'thicket', tip: 'beadknot', roots: 'sprawl' }, height: [1.0, 3.0], score: g => g.form === 'thicket' ? 0.8 : 0 },
  stilt: { about: 'mangrove-like canopy raised on stilt roots', parts: { form: 'umbrella', roots: 'stilts', tip: 'crown' }, height: [2.5, 7], score: g => g.roots === 'stilts' ? 1.05 : 0 },
  curtain: { about: 'weeping boughs hung with swaying bead curtains', parts: { form: 'weeper', stem: 'sinew', cover: 'curtain', tip: 'lantern', roots: 'sprawl' }, height: [3, 9], score: g => g.cover === 'curtain' ? 1 : 0 },
  cage: { about: 'perforated lattice trunk with glowing core', parts: { form: 'vase', stem: 'lattice', tip: 'armillary', roots: 'web' }, genes: { holes: 0.62, girth: 0.08 }, height: [2.0, 6], score: g => (g.stem === 'lattice' ? 0.75 : 0) + (g.tip === 'armillary' ? 0.4 : 0) },
  lily: { about: 'bilateral orchid-like blossoms on upright stalks', parts: { form: 'clump', tip: 'maskflower', roots: 'web' }, height: [0.7, 2.2], score: g => g.tip === 'maskflower' ? 1.05 : 0 },
  torch: { about: 'bract-armoured furnace cones on stout stems', parts: { form: 'clump', tip: 'crownfire', roots: 'sprawl' }, height: [0.9, 2.8], score: g => g.tip === 'crownfire' ? 1.05 : 0 },
  bead: { about: 'beaded clusters crowding every branch tip', parts: { form: 'thicket', cover: 'beads', tip: 'beadknot', roots: 'web' }, height: [1.0, 3.4], score: g => (g.tip === 'beadknot' ? 0.75 : 0) + (g.cover === 'beads' ? 0.35 : 0) },
  whip: { about: 'branching tally whips of flattened ringed tissue', parts: { form: 'tally', stem: 'whip', tip: 'beadknot', roots: 'web' }, height: [1.2, 4.0], score: g => (g.form === 'tally' ? 0.85 : 0) + (g.stem === 'whip' ? 0.4 : 0) },
  cone: { about: 'scaled spire topped with eye-like spore cones', parts: { form: 'puzzle', stem: 'mast', cover: 'scaleblades', tip: 'cone', roots: 'sprawl' }, height: [3.5, 10], score: g => g.tip === 'cone' ? 0.95 : 0 },
  frill: { about: 'tall mast wrapped in helical ruffled frills', parts: { form: 'mast', stem: 'mast', cover: 'frill', tip: 'cone', roots: 'sprawl' }, height: [3.5, 10], score: g => g.cover === 'frill' ? 1.05 : 0 },
  drifter: { about: 'floating rootless canopy trailing streamers', parts: { form: 'umbrella', growth: 'streamers', tip: 'lantern', roots: 'none' }, genes: { hover: 0.65, roam: 0.45 }, height: [1.8, 5.5], score: g => (g.genes.hover ?? 0) * 1.15 },
}

export const MORPHEMES = { ...PREFIXES, ...SUFFIXES }

// Plural / stem normalisation so "Glassbriars", "Emberbrushes", "Lampcups", "Frostlamps" all parse cleanly.
const ALIAS_SUFFIX = {
  lamps: 'lamp', cups: 'cup', crowns: 'crown', spires: 'spire', masts: 'mast', briars: 'briar',
  brushes: 'brush', blooms: 'bloom', bells: 'bell', veils: 'veil', parasols: 'parasol', shades: 'shade',
  palms: 'palm', plumes: 'plume', ferns: 'fern', corals: 'coral', fans: 'fan', orbs: 'orb',
  globes: 'globe', rings: 'ring', halos: 'halo', shards: 'shard', pitchers: 'pitcher', urns: 'urn',
  sacs: 'sac', trumpets: 'trumpet', horns: 'horn', vines: 'vine', coils: 'coil', trees: 'tree',
  woods: 'wood', reeds: 'reed', bushes: 'bush', stilts: 'stilt', curtains: 'curtain', cages: 'cage',
  lilies: 'lily', orchids: 'lily', orchid: 'lily', torches: 'torch', fire: 'torch', beads: 'bead',
  whips: 'whip', cones: 'cone', frills: 'frill', drifters: 'drifter', kite: 'drifter', kites: 'drifter',
  net: 'cage', nets: 'cage', tower: 'mast', towers: 'mast', knot: 'bush', knots: 'bush',
  grass: 'reed', grasses: 'reed', moss: 'brush', snare: 'pitcher', maw: 'pitcher', bladder: 'sac',
  bladders: 'sac', weeper: 'curtain', weepers: 'curtain', star: 'bloom', stars: 'bloom',
}
const ALIAS_PREFIX = {
  glassy: 'glass', frosted: 'frost', icy: 'frost', ice: 'frost', frozen: 'frost',
  embering: 'ember', lava: 'ember', magma: 'ember', fiery: 'ember', flame: 'ember',
  netted: 'net', web: 'net', webbed: 'net', thorny: 'thorn', spiked: 'thorn', spine: 'thorn',
  hooked: 'hook', barbed: 'hook', clawed: 'hook', armoured: 'iron', armored: 'iron', steel: 'iron',
  scaled: 'scale', starry: 'star', lunar: 'moon', silky: 'silk', velvety: 'velvet',
  opaline: 'opal', pearl: 'opal', iridescent: 'opal', bubbly: 'bubble', foam: 'froth', foamy: 'froth',
  dewy: 'dew', wet: 'dew', crystalline: 'crystal', prismatic: 'prism', coiled: 'coil', spiral: 'coil',
  braided: 'braid', rope: 'braid', cord: 'braid', ghostly: 'ghost', pale: 'ghost',
  dark: 'shadow', void: 'shadow', crimson: 'blood', salty: 'salt', amber: 'honey',
  golden: 'honey', sulfur: 'sulphur', bronze: 'copper', bony: 'bone', fluted: 'flute',
  pulsing: 'pulse', beating: 'pulse', weeping: 'weep', tidal: 'tide', sea: 'tide',
  stormy: 'storm', thunder: 'storm', twilight: 'dusk', mirrored: 'mirror', stepped: 'stair',
  square: 'grid', angular: 'grid', sensitive: 'shy', snapping: 'snap', drifting: 'drift',
  floating: 'drift', spinning: 'spin', whirling: 'spin', singing: 'siren', toxic: 'acid',
}

const PREFIX_KEYS = [...Object.keys(PREFIXES), ...Object.keys(ALIAS_PREFIX)].sort((a, b) => b.length - a.length)
const SUFFIX_KEYS = [...Object.keys(SUFFIXES), ...Object.keys(ALIAS_SUFFIX)].sort((a, b) => b.length - a.length)
const canonPrefix = k => PREFIXES[k] ? k : ALIAS_PREFIX[k] ?? null
const canonSuffix = k => SUFFIXES[k] ? k : ALIAS_SUFFIX[k] ?? null

/** Parse a common name (compound or multi-word, e.g. 'Frostlamp', 'Glassbriars', 'Ember Veil Crown') into morphemes. */
export function parseName(input = '') {
  const clean = String(input).trim().replace(/\s+/g, ' ')
  const tokens = clean.toLowerCase().replace(/[^a-z\s-]/g, '').split(/[\s-]+/).filter(Boolean)
  const prefixes = [], unknown = []
  let suffix = null

  const scanWord = (word, isLast) => {
    // Direct whole-word check first.
    if (isLast && !suffix) { const s = canonSuffix(word); if (s) { suffix = s; return } }
    const directP = canonPrefix(word)
    if (directP) { if (!prefixes.includes(directP)) prefixes.push(directP); return }
    const directS = canonSuffix(word)
    if (directS && !suffix) { suffix = directS; return }

    // Compound splitting: greedily match suffix from the tail, then prefixes from the front.
    let rest = word
    if (isLast && !suffix) {
      for (const sk of SUFFIX_KEYS) {
        if (rest.length > sk.length && rest.endsWith(sk)) {
          suffix = canonSuffix(sk)
          rest = rest.slice(0, rest.length - sk.length)
          break
        }
      }
    }
    let guard = 0
    while (rest.length > 0 && guard++ < 4) {
      let matched = false
      for (const pk of PREFIX_KEYS) {
        if (rest.startsWith(pk)) {
          const cp = canonPrefix(pk)
          if (cp && !prefixes.includes(cp)) prefixes.push(cp)
          rest = rest.slice(pk.length)
          matched = true
          break
        }
      }
      if (!matched) break
    }
    if (rest.length > 0 && !suffix) {
      for (const sk of SUFFIX_KEYS) {
        if (rest.endsWith(sk)) {
          suffix = canonSuffix(sk)
          rest = rest.slice(0, rest.length - sk.length)
          break
        }
      }
    }
    if (rest.length > 0) unknown.push(rest)
  }

  tokens.forEach((w, i) => scanWord(w, i === tokens.length - 1))
  return { input: clean, prefixes, suffix, unknown }
}

const GENUS_A = ['Vitri', 'Glaci', 'Igni', 'Lychno', 'Reti', 'Spini', 'Ferra', 'Astro', 'Selen', 'Seri', 'Opal', 'Bulla', 'Cryst', 'Heli', 'Umbra', 'Sal', 'Puls', 'Fluct', 'Grad', 'Chimer']
const GENUS_B = ['phyta', 'dendra', 'flora', 'calyx', 'corallis', 'spira', 'thalla', 'cladia', 'theca', 'lychnis', 'phora', 'anthe', 'mitra', 'plexa']

/** Pick a truthful Latin epithet from the genome's strongest active trait. */
function epithetOf(g, rng) {
  const j = g.genes ?? {}
  if ((j.molten ?? 0) > 0.35) return 'ignea'
  if ((j.frost ?? 0) > 0.35) return 'glacialis'
  if ((j.crystal ?? 0) > 0.35 || g.stem === 'glass') return 'vitrea'
  if ((j.iridescence ?? 0) > 0.45) return 'iridens'
  if ((j.bubbly ?? 0) > 0.4) return 'bullata'
  if ((j.thorns ?? 0) > 0.35 || (j.hooks ?? 0) > 0.35) return 'spinosa'
  if ((j.plating ?? 0) > 0.4) return 'loricata'
  if ((j.angles ?? 0) > 0.4 || (j.steps ?? 0) > 0.4) return 'quadrata'
  if ((j.hover ?? 0) > 0.25 || (j.spin ?? 0) > 0.25) return 'errans'
  if (g.stem === 'lattice') return 'reticulata'
  if (g.form === 'weeping' || g.form === 'weeper') return 'pendula'
  if (g.form === 'helix') return 'tortilis'
  if (g.tip === 'lantern') return 'lucens'
  if ((j.beat ?? 0) > 0.5) return 'pulsans'
  return rng.pick(['hybrida', 'mutabilis', 'mirabilis', 'stellata', 'velata', 'noctis', 'ornata'])
}

/** Synthesize a truthful { common, latin, prefix, suffix } directly from what a genome actually has. */
export function describeName(genome) {
  const rng = new Rng(`desc:${genome.family}:${genome.seed}:${genome.form}:${genome.stem}:${genome.tip}`)
  let bestP = null, bestPS = 0.08
  for (const [k, def] of Object.entries(PREFIXES)) {
    const s = (def.score?.(genome) ?? 0) + rng.range(0, 0.06)
    if (s > bestPS) { bestPS = s; bestP = k }
  }
  if (!bestP) bestP = rng.pick(Object.keys(PREFIXES))

  let bestS = null, bestSS = 0.05
  for (const [k, def] of Object.entries(SUFFIXES)) {
    const s = (def.score?.(genome) ?? 0) + rng.range(0, 0.06)
    if (s > bestSS) { bestSS = s; bestS = k }
  }
  if (!bestS) bestS = rng.pick(Object.keys(SUFFIXES))

  // Avoid tautologies like Lamp+lamp or Veil+veil.
  if (bestP === bestS) {
    const alt = Object.entries(PREFIXES).filter(([k]) => k !== bestS).sort((a, b) => (b[1].score?.(genome) ?? 0) - (a[1].score?.(genome) ?? 0))
    bestP = alt[0]?.[0] ?? 'star'
  }
  const first = cap(bestP), last = bestS
  const common = last.length > 6 ? `${first} ${last}` : first + last
  const gA = GENUS_A[hashStr(bestP) % GENUS_A.length], gB = GENUS_B[hashStr(bestS) % GENUS_B.length]
  return { common, latin: `${gA}${gB} ${epithetOf(genome, rng)}`, prefix: bestP, suffix: bestS }
}

/** Name a hybrid from both parents AND its active morphemes, so the name carries both lineages and tells the truth. */
export function hybridName(genome, famA, famB) {
  const a = typeof famA === 'string' ? FAMILIES.get(famA) : famA
  const b = typeof famB === 'string' ? FAMILIES.get(famB) : famB
  const rng = new Rng(`hybname:${a?.id}:${b?.id}:${genome.seed}:${genome.form}:${genome.tip}`)
  const desc = describeName(genome)
  const nounFrom = f => {
    const list = f?.nouns?.length ? f.nouns : [f?.name?.toLowerCase().replace(/s$/, '') || 'plant']
    return rng.pick(list)
  }
  const stemWord = f => {
    const raw = (f?.name ?? 'wild').replace(/\s+/g, '').replace(/(s|es)$/i, '')
    // Grab a recognisable short root from parent A (e.g. Net, Glass, Frost, Star, Pine, Oak, Coral).
    const lower = raw.toLowerCase()
    for (const pk of PREFIX_KEYS) if (lower.startsWith(pk)) return cap(canonPrefix(pk))
    return raw.length <= 6 ? cap(raw) : cap(raw.slice(0, Math.min(5, raw.length)))
  }
  // Prefer a strong truthful morpheme prefix when the child carries a standout trait, paired with a parent noun;
  // otherwise blend parent A's stem with parent B's noun (and vice versa).
  const strongTrait = (PREFIXES[desc.prefix]?.score?.(genome) ?? 0) >= 0.72
  const first = strongTrait ? cap(desc.prefix) : stemWord(a)
  let second = nounFrom(b)
  if (second.toLowerCase() === first.toLowerCase()) second = desc.suffix
  const common = second.includes(' ') || second.length > 6 ? `${first} ${second}` : first + second
  const gA = (a?.name ?? 'Chimer').replace(/[^a-zA-Z]/g, '').slice(0, 4) || 'Chim'
  const gB = (b?.name ?? 'flora').replace(/[^a-zA-Z]/g, '').toLowerCase().slice(0, 5) || 'flora'
  const latin = `${cap(gA)}${gB.endsWith('a') ? gB : gB + 'a'} × ${epithetOf(genome, rng)}`
  return { common, latin, prefix: desc.prefix, suffix: second }
}

/** Compute the deterministic { common, latin } name for a genome created by speciesFromName. */
export function formulaName(genome) {
  const f = genome?.formula
  if (!f?.input) return describeName(genome)
  const p0 = f.prefixes?.[0] ?? 'star', s0 = f.suffix ?? 'crown'
  const rng = new Rng(`formula-lat:${f.input.toLowerCase()}:${genome.seed}`)
  const gA = GENUS_A[hashStr(p0) % GENUS_A.length], gB = GENUS_B[hashStr(s0) % GENUS_B.length]
  return { common: cap(f.input), latin: `${gA}${gB} ${epithetOf(genome, rng)}` }
}

/** Build a playable genome directly from a name such as 'Frostlamp', 'Glassbriars', 'Emberbrushes', 'Opal Sail Crown'. */
export function speciesFromName(name, seed) {
  const parsed = parseName(name)
  const label = parsed.input || 'Frostlamp'
  const s = seed ?? hashStr(label.toLowerCase())
  const rng = new Rng(`formula:${label.toLowerCase()}:${s}`)

  const suffixKey = parsed.suffix ?? rng.pick(Object.keys(SUFFIXES))
  const suf = SUFFIXES[suffixKey]
  const prefKeys = parsed.prefixes.length ? parsed.prefixes : [rng.pick(Object.keys(PREFIXES))]

  const parts = { form: 'vase', stem: 'smooth', cover: 'bare', tip: 'crown', growth: 'none', roots: 'web', skin: 'plain', ...(suf.parts ?? {}) }
  const genes = { ...(suf.genes ?? {}) }
  let palettes = null
  const heightRange = suf.height ?? [1.2, 4.5]

  for (const pk of prefKeys) {
    const p = PREFIXES[pk]
    if (!p) continue
    if (p.parts) Object.assign(parts, p.parts)
    if (p.genes) for (const [k, v] of Object.entries(p.genes)) genes[k] = k in genes ? mix(genes[k], v, 0.65) : v
    if (p.palettes && !palettes) palettes = p.palettes
  }

  // Keep lattice/flesh stems thick enough to carve cleanly without holes detaching pieces.
  if (parts.stem === 'lattice' || parts.stem === 'flesh') {
    genes.girth = Math.max(genes.girth ?? 0.065, 0.055)
    genes.holes = clamp(genes.holes ?? 0.55, 0.25, 0.65)
  }
  // If rootless drift/spin was requested, remove ground roots and keep a single connected stem; if rooted, zero hover/spin.
  if ((genes.hover ?? 0) > 0.1 || (genes.spin ?? 0) > 0.1) {
    parts.roots = 'none'
    if (parts.form === 'clump' || parts.form === 'palmclump' || parts.form === 'helix') parts.form = 'vase'
  } else { genes.hover = 0; genes.roam = 0; genes.roll = 0; genes.spin = 0 }

  const palName = palettes ? rng.pick(palettes) : rng.pick(Object.keys(PALETTES))
  const height = +mix(heightRange[0], heightRange[1], rng.next() ** 1.1).toFixed(2)
  const aboutBits = [...prefKeys.map(k => PREFIXES[k].about), suf.about].filter(Boolean)
  const about = `${cap(label)}: ${aboutBits.join('; ')}.`

  const partial = {
    family: FAMILIES.get('chimera') ? 'chimera' : 'netwood',
    seed: s,
    height,
    ...parts,
    palette: palName,
    hue: Math.round(rng.range(-10, 10)) || 0,
    genes,
    formula: { input: label, prefixes: prefKeys, suffix: suffixKey, about },
  }
  const out = resolve(partial)
  out.name = formulaName(out)
  return out
}
