// Families of team starred: transport nets, nested rolling glass spheres, tensegrity towers,
// pendulum-wave sky-vines, and twin-channel minimal-surface reef sponges.
import { defineFamily } from './registry.js'
import { pathmold } from '../parts/starred-pathmold.js'
import { volvox } from '../parts/starred-volvox.js'
import { floatstrut } from '../parts/starred-floatstrut.js'
import { phasearch } from '../parts/starred-phasearch.js'
import { gyroidsponge } from '../parts/starred-gyroidsponge.js'

defineFamily({
  id: 'pathmold', poster: 201, name: 'Pathmolds', habitat: 'rot',
  echo: 'plasmodial slime moulds',
  about: 'A glossy slime-mould net that spreads over stones, finds the food pebbles around it, then shrinks back to only the shortest pulsing tubes between them. Seeds span foraging fan-webs, pruning nets and solved fruiting highways.',
  height: [0.35, 1.4], skins: { plain: 3, mottled: 2, marbled: 1 },
  palettes: ['Sulphur vent', 'Kelp forge', 'Toxic lime', 'Mango shade', 'Royal rot', 'Copper dusk', 'Hot spring', 'Ember reef', 'Verdigris', 'Night orchid', 'Pearl moth', 'Blood moon'],
  nouns: ['net', 'mold', 'vein', 'mesh', 'web', 'path'],
  genes: {
    stage: [0, 1, 0.5, 'Network stage', 'shape'],
    pebbles: [5, 10, 7, 'Food pebbles', 'shape'],
    girth: [0.014, 0.032], spread: [0.25, 0.95],
    breath: [0.35, 0.85], beat: [0, 0], throb: [0.1, 0.45], tempo: [0.18, 0.42],
    run: [0.75, 1], dots: [0.45, 0.95], signal: [0.3, 0.85], train: [2.2, 5.2], sharp: [0.4, 0.85],
    ring: [0, 0.2], spark: [0, 0.3], veins: [0, 0.2], restless: [0.1, 0.4],
  },
  build: pathmold,
})

defineFamily({
  id: 'volvox', poster: 202, name: 'Volvoxes', habitat: 'adrift', water: true,
  echo: 'colonial globe algae',
  about: 'Hollow glass spheres laced with somatic cells and beating cilia that roll slowly through the water. Smaller glass daughter spheres sit tethered inside, and luminous granddaughter spheres glow inside those; older globes split open as daughters roll free.',
  height: [0.4, 2.8], skins: { plain: 4, spotted: 2, marbled: 1 },
  palettes: ['Verdigris', 'Sea glass', 'Jade smoke', 'Deep lagoon', 'Toxic lime', 'Hot spring', 'Glacier vein', 'Night orchid', 'Royal rot', 'Pearl moth', 'Void bloom', 'Coral noon'],
  nouns: ['globe', 'sphere', 'orb', 'colony', 'pearl', 'bubble'],
  genes: {
    daughters: [3, 7, 5, 'Daughters', 'shape'],
    cilia: [0.2, 1, 0.55, 'Cilia length', 'cover'],
    roll: [0.25, 0.8], roam: [0.15, 0.5], hover: [0, 0.2], spin: [0.05, 0.25],
    wave: [0.45, 0.95], ring: [0.45, 0.95], spark: [0.25, 0.7], run: [0.2, 0.6], signal: [0.2, 0.55],
    breath: [0.05, 0.25], beat: [0, 0], throb: [0, 0.25], restless: [0.2, 0.55], veins: [0, 0],
  },
  build: volvox,
})

defineFamily({
  id: 'floatstrut', poster: 203, name: 'Floatstruts', habitat: 'canopy',
  echo: 'nothing: a skeleton held aloft purely by tension',
  about: 'Rigid bone-pale fluted rods hovering apart inside a cat’s cradle of taut glowing silk tendons, never touching one another. As tension waves climb the tower, the whole skeletal frame expands and relaxes together.',
  height: [2.8, 10], skins: { plain: 4, banded: 2, mottled: 1 }, roots: { web: 2, sprawl: 1, none: 1 },
  nouns: ['strut', 'cradle', 'mast', 'tower', 'loom', 'frame'],
  genes: {
    bays: [3, 5, 4, 'Tiers', 'shape'],
    girth: [0.009, 0.016], spread: [0.35, 0.95], rootReach: [0.32, 0.68],
    breath: [0.4, 0.85], throb: [0.15, 0.5], tempo: [0.14, 0.35], beat: [0, 0],
    run: [0.65, 1], dots: [0.45, 0.9], signal: [0.25, 0.7], train: [2, 5], sharp: [0.45, 0.85],
    spark: [0.2, 0.55], ring: [0, 0.2], restless: [0.15, 0.5], veins: [0, 0],
    shy: [0.25, 0.9], whole: [0.45, 0.9], shrink: [0.5, 1], duck: [0.3, 0.8],
  },
  build: floatstrut,
})

defineFamily({
  id: 'phasearch', poster: 204, name: 'Phasearches', habitat: 'sky',
  echo: 'hanging vines and seed plummets',
  about: 'An overarching sky-vine hung with weighted seed-bobs on taut silk threads of harmonically graded lengths. Swinging at stepped rhythms, the bobs drift between travelling sine waves and alternating braids.',
  height: [1.6, 6.5], skins: { plain: 4, banded: 2, mottled: 1 }, roots: { web: 2, sprawl: 1, none: 1 },
  nouns: ['arch', 'pendulum', 'chime', 'wave', 'plummet', 'bough'],
  genes: {
    bobs: [9, 16, 13, 'Hanging bobs', 'tips'],
    girth: [0.016, 0.03], spread: [0.35, 0.95], tipSize: [0.85, 1.25], rootReach: [0.35, 0.75],
    waveSwing: [0.18, 0.36, 0.26, 'Wave swing', 'tips'],
    wave: [0.65, 1], ring: [0.55, 1], restless: [0.45, 1.15], signal: [0.22, 0.58],
    run: [0.35, 0.8], dots: [0.2, 0.6], spark: [0.15, 0.5], train: [1.5, 4],
    breath: [0, 0.15], beat: [0, 0], throb: [0, 0], veins: [0, 0.2],
  },
  build: phasearch,
})

defineFamily({
  id: 'gyroidsponge', poster: 205, name: 'Labyrinth sponges', habitat: 'reef', water: true,
  echo: 'glass sponges and porous reef stereom',
  about: 'A minimal-surface limestone spire pierced throughout by two intertwined, oppositely coloured tunnel systems that corkscrew past each other without ever meeting, lined with glowing filter-tufts.',
  height: [0.5, 2.8], skins: { plain: 4, mottled: 2, marbled: 1 },
  palettes: ['Deep lagoon', 'Ember reef', 'Hot spring', 'Copper dusk', 'Cobalt fire', 'Night orchid', 'Coral noon', 'Verdigris', 'Mango shade', 'Bruised plum', 'Glacier vein', 'Ultraviolet', 'Sea glass', 'Toxic lime'],
  nouns: ['labyrinth', 'sponge', 'spire', 'warren', 'chalice', 'maze'],
  genes: {
    period: [0.25, 0.4, 0.32, 'Tunnel scale', 'shape'],
    wall: [0.25, 0.85, 0.5, 'Wall thickness', 'shape'],
    spread: [0.25, 0.95],
    breath: [0.08, 0.3], beat: [0, 0], throb: [0, 0.2], restless: [0.2, 0.55],
    run: [0.5, 0.95], ring: [0.35, 0.85], signal: [0.18, 0.45], train: [1.8, 4.2], sharp: [0.3, 0.7], veins: [0, 0],
    shy: [0.45, 1.1], shrink: [0.7, 1], snap: [0.6, 0.95],
  },
  build: gyroidsponge,
})
