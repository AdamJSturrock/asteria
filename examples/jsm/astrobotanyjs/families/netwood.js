import { defineFamily } from './registry.js'
defineFamily({
  id: 'netwood', poster: 22, name: 'Netwoods', habitat: 'canopy', echo: 'strangler figs and sea fans', water: true,
  about: 'Hollow trunks worn into a net, opening into a few arms that each carry one wide, feeding crown.',
  height: [3, 9], form: { vase: 5, thicket: 1 }, stem: { lattice: 1 }, cover: { beads: 3, baubles: 2, spines: 2, bare: 1 }, tip: { crown: 1 }, growth: { none: 6, streamers: 1 }, roots: { web: 3, sprawl: 1, none: 2 },
  genes: { girth: [0.07, 0.12], arms: [3, 5], tiers: [1, 2], spread: [0.4, 0.85], droop: [-0.2, 0.2], wander: [0.2, 0.6], flare: [0.5, 1], lean: [0, 0.5], holes: [0.25, 0.9], tipSize: [0.8, 1.3], tendrils: [6, 24], tendrilLength: [0.8, 2.4], curl: [0.2, 1], coverDensity: [0.5, 1.3], coverLength: [0.6, 1.6] },
  headSize: 0.25, nouns: ['net', 'tree', 'crown', 'mast', 'coral'],
})
