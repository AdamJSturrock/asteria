// Families of team carnivore: plants that hunt. See docs/CONTRACTS.md.
// Each one either snaps shut when you touch it (positive shyness, shut) or comes at you (negative shyness leans it in).
import { defineFamily } from './registry.js'
import { STRIKE, TRAP } from '../parts/carnivore.js'
import { snaptrap } from '../parts/carnivore-trap.js'
import { lunger } from '../parts/carnivore-lunge.js'
import { lasher } from '../parts/carnivore-lash.js'
import { groundmaw } from '../parts/carnivore-maw.js'
import { swarmmouth } from '../parts/carnivore-swarm.js'
import { jawtree } from '../parts/carnivore-jaw.js'
import { gulpbladder } from '../parts/carnivore-gulp.js'
import { netvine } from '../parts/carnivore-net.js'

const SKINS = { plain: 4, mottled: 3, spotted: 1, marbled: 2 }
const DARK = ['Void bloom', 'Night orchid', 'Blood moon', 'Royal rot', 'Ultraviolet', 'Bruised plum', 'Deep lagoon', 'Toxic lime', 'Ink and milk', 'Cobalt fire', 'Ember reef', 'Copper dusk']
const BOG = ['Blood moon', 'Toxic lime', 'Verdigris', 'Kelp forge', 'Royal rot', 'Bruised plum', 'Night orchid', 'Ember reef', 'Copper dusk', 'Mango shade', 'Jade smoke', 'Sulphur vent']

defineFamily({
  id: 'flytrap', name: 'Snaptraps', habitat: 'mire', echo: 'Venus flytraps',
  about: 'Rosettes of hinged jaw-leaves on winged stalks, teeth of light along every rim and a lure pulsing in every mouth. Touch one and it slams shut, then takes its time to open again.',
  height: [0.3, 1.3], palettes: BOG, skins: SKINS, nouns: ['trap', 'snap', 'jaw', 'clasp', 'gin'],
  genes: { arms: [7, 13, 10, 'Jaw-leaves', 'shape'], tipSize: [0.85, 1.2], spread: [0.3, 1], lean: [0, 0.5], ...TRAP, spark: [0.4, 0.9], throb: [0, 0.3], tempo: [0.3, 0.7], run: [0, 0.4], ring: [0, 0], breath: [0, 0.2], beat: [0, 0], wave: [0, 0], restless: [0.1, 0.4] },
  build: snaptrap,
})

defineFamily({
  id: 'lunger', name: 'Lungers', habitat: 'rot', echo: 'cobra lilies and moray eels',
  about: 'Ringed necks lie coiled on a knot of root. Come close and the heads rear and come at you: a crown of hooked spines round a lit gullet, sometimes a veined collar flared behind.',
  height: [0.8, 3.2], palettes: DARK, skins: { plain: 3, mottled: 3, marbled: 2 }, nouns: ['lunger', 'striker', 'adder', 'gullet', 'reacher'],
  genes: { arms: [1, 7, 3, 'Necks', 'shape'], girth: [0.018, 0.028, 0.022, 'Neck width', 'shape'], tipSize: [0.85, 1.3], ...STRIKE, restless: [0.7, 1.4], breath: [0.2, 0.6], run: [0.4, 1], signal: [0.3, 0.8], train: [1, 3], sharp: [0.3, 0.8], throb: [0, 0.3], beat: [0, 0.15], tempo: [0.2, 0.5], spark: [0, 0.3], wave: [0, 0] },
  build: lunger,
})

defineFamily({
  id: 'lasher', name: 'Lashers', habitat: 'thicket', echo: 'sundew tentacles and whip coral',
  about: 'Whips furred with stalked drops of lit glue rise from a woody holdfast, their tips still rolled like fiddleheads. They feel the air for you, and whatever touches one, they all curl in on it.',
  height: [0.7, 3], palettes: ['Blood moon', 'Ember reef', 'Mango shade', 'Toxic lime', 'Bruised plum', 'Copper dusk', 'Kelp forge', 'Royal rot', 'Night orchid', 'Hot spring', 'Salt rose', 'Coral noon', 'Sulphur vent'], skins: { plain: 4, mottled: 2, marbled: 1 }, nouns: ['lash', 'whip', 'snare', 'tress', 'glue'],
  genes: { arms: [8, 20, 13, 'Whips', 'shape'], girth: [0.014, 0.022, 0.018, 'Whip width', 'shape'], spread: [0.4, 1], shy: [0.85, 1], whole: [0.15, 0.4], coil: [0.6, 0.8], shut: [0, 0], duck: [0, 0.05], shrink: [0, 0.15], sink: [0, 0], bristle: [0, 0], snap: [0.45, 0.7], recover: [4, 10], ripple: [0.65, 0.8], sense: [0.6, 0.8], memory: [0, 0.3], flash: [0.6, 1], restless: [0.4, 1], dots: [0.4, 1], run: [0, 0.5], signal: [0.2, 0.6], train: [2, 5], breath: [0, 0.2], beat: [0, 0], throb: [0, 0], wave: [0, 0.4] },
  build: lasher,
})

defineFamily({
  id: 'groundmaw', name: 'Groundmaws', habitat: 'dryland', echo: 'trapdoor spiders and antlion pits',
  about: 'A ring of hooked teeth flush with the dust round a lit pit, whiskers laid out over the ground and a lure held up on a wavering stalk. Step near and the ring puckers shut and the lure drops into the hole.',
  height: [0.4, 1.8], palettes: ['Dust lily', 'Sulphur vent', 'Copper dusk', 'Mango shade', 'Salt rose', 'Blood moon', 'Kelp forge', 'Hot spring', 'Ember reef', 'Royal rot', 'Pearl moth', 'Coral noon'], skins: { plain: 4, mottled: 3, marbled: 1 }, nouns: ['maw', 'pit', 'trapdoor', 'gape', 'well'],
  genes: { tipSize: [0.85, 1.2], ...TRAP, sink: [0.25, 0.4], whole: [0.2, 0.4], shrink: [0, 0.1], recover: [6, 14], sense: [0.75, 0.95], spark: [0.3, 0.8], throb: [0.2, 0.5], tempo: [0.3, 0.7], restless: [0.2, 0.5], breath: [0, 0], beat: [0, 0], wave: [0, 0], run: [0, 0.3], ring: [0.2, 0.7] },
  build: groundmaw,
})

defineFamily({
  id: 'swarmmouth', name: 'Swarmmouths', habitat: 'meadow', echo: 'sea anemone beds and sundew lawns',
  about: 'A cushion carpeted with small lipped mouths on short necks, lit inside. They open and close in waves that roll out from the middle, and when you walk near, a wave of shutting runs away from your feet.',
  height: [0.15, 0.7], palettes: ['Coral noon', 'Salt rose', 'Toxic lime', 'Mango shade', 'Night orchid', 'Ember reef', 'Verdigris', 'Sea glass', 'Hot spring', 'Bruised plum', 'Ultraviolet', 'Copper dusk', 'Blood moon'], skins: { plain: 6, mottled: 1 }, nouns: ['mouths', 'swarm', 'chorus', 'mob', 'lawn'],
  genes: { arms: [80, 200, 140, 'Mouths', 'shape'], spread: [0.3, 1], tipSize: [0.8, 1.25], ...TRAP, shut: [0.72, 0.8], snap: [0.6, 0.85], recover: [2, 5], ripple: [0.65, 0.8], sense: [0.85, 1], whole: [0, 0.1], shrink: [0.15, 0.35], beat: [0.55, 1], tempo: [0.25, 0.6], ring: [0.3, 0.8], run: [0, 0.4], spark: [0, 0.3], signal: [0.3, 0.7], breath: [0, 0.2], throb: [0, 0], restless: [0, 0], wave: [0, 0] },
  build: swarmmouth,
})

defineFamily({
  id: 'jawtree', name: 'Jawtrees', habitat: 'canopy', echo: 'nothing: a tree of nestlings, all mouth',
  about: 'Every branch ends in a pod split into toothed valves, lit inside, a lure hung beneath it on a beaded thread. Walk under one and the whole crown leans down towards you.',
  height: [2, 8], form: { vase: 3, weeping: 2, umbrella: 2, tiers: 1, spire: 1 }, palettes: ['Blood moon', 'Night orchid', 'Royal rot', 'Ember reef', 'Bruised plum', 'Copper dusk', 'Cobalt fire', 'Toxic lime', 'Void bloom', 'Ultraviolet', 'Deep lagoon', 'Kelp forge'], skins: { plain: 3, mottled: 2, marbled: 2 }, nouns: ['jawtree', 'gaper', 'brood', 'beak', 'hunger'],
  genes: { girth: [0.04, 0.07], arms: [3, 6], tiers: [1, 2], spread: [0.4, 0.9], droop: [-0.2, 0.5], wander: [0.2, 0.6], flare: [0.4, 1], lean: [0, 0.4], tipSize: [0.8, 1.2], rootCount: [5, 9], ...STRIKE, whole: [0.7, 0.8], sense: [0.8, 1], restless: [0.2, 0.5], breath: [0, 0.3], run: [0.3, 0.8], dots: [0, 0.6], signal: [0.2, 0.6], throb: [0, 0.2], beat: [0, 0], spark: [0.2, 0.6], wave: [0, 0] },
  build: jawtree,
})

defineFamily({
  id: 'vacuole', name: 'Gulpbladders', habitat: 'reef', water: true, echo: 'bladderworts',
  about: 'Feathery stolons stream in the current, hung with clear bladders, each with a trapdoor mouth, branched trigger antennae and a lit core. They gulp on a slow heartbeat, and anything that brushes them sets them firing, flashing as they go.',
  height: [0.5, 2.5], palettes: ['Deep lagoon', 'Sea glass', 'Hot spring', 'Glacier vein', 'Coral noon', 'Night orchid', 'Jade smoke', 'Verdigris', 'Ultraviolet', 'Void bloom', 'Salt rose', 'Cobalt fire'], skins: { plain: 5, mottled: 1 }, nouns: ['bladder', 'gulp', 'sac', 'bubble', 'gullet'],
  genes: { arms: [3, 6, 4, 'Stems', 'shape'], girth: [0.012, 0.02, 0.016, 'Stem width', 'shape'], spread: [0.3, 1], tipSize: [0.85, 1.2], ...TRAP, shut: [0.5, 0.75], shrink: [0.5, 0.7], snap: [0.95, 1], recover: [1.5, 3], ripple: [0.4, 0.7], flash: [1, 1], beat: [0.5, 0.9], tempo: [0.3, 0.7], spark: [0.5, 1], ring: [0, 0.3], run: [0.2, 0.6], signal: [0.2, 0.6], breath: [0, 0.3], restless: [0.2, 0.6], throb: [0, 0], wave: [0, 0] },
  build: gulpbladder,
})

defineFamily({
  id: 'netvine', name: 'Netvines', habitat: 'canopy', echo: 'sundews and orb-weaving spiders',
  about: 'Lianas that hang sticky nets of beaded light between their branches: hammocks, orb webs in the forks, curtains of glue threads. Brush one and the whole net curls in round you, glittering.',
  height: [1.5, 6], palettes: ['Night orchid', 'Deep lagoon', 'Void bloom', 'Ultraviolet', 'Glacier vein', 'Sea glass', 'Royal rot', 'Cobalt fire', 'Jade smoke', 'Pearl moth', 'Blood moon', 'Kelp forge'], skins: { plain: 4, mottled: 2, marbled: 1 }, nouns: ['net', 'snare', 'web', 'veil', 'trawl'],
  genes: { girth: [0.014, 0.024, 0.018, 'Vine width', 'shape'], spread: [0.3, 1], shy: [0.7, 1], whole: [0, 0.2], coil: [0.4, 0.7], shut: [0, 0], duck: [0, 0.1], shrink: [0, 0.1], sink: [0, 0], bristle: [0, 0], snap: [0.5, 0.8], recover: [3, 8], ripple: [0.6, 0.8], sense: [0.6, 0.85], memory: [0, 0.3], flash: [0.8, 1], spark: [0.5, 1], dots: [0.3, 0.8], run: [0, 0.4], signal: [0.2, 0.6], train: [2, 5], breath: [0, 0.3], throb: [0, 0.3], beat: [0, 0], restless: [0, 0.2], wave: [0, 0] },
  build: netvine,
})
