// Families of team geometric: plants built from exact shapes. See docs/CONTRACTS.md.
import { defineFamily } from './registry.js'
import '../parts/angular.js'
import { cubebloom, prismreed } from '../parts/geometric-crystal.js'
import { coilspire, toruswort } from '../parts/geometric-ring.js'
import { geodome, orbfield } from '../parts/geometric-solid.js'
import { polybloom, tetrabush } from '../parts/geometric-poly.js'
import { combtree, gridwood, stairtree } from '../parts/geometric-grid.js'
import { spongecube } from '../parts/geometric-sponge.js'
import { foldfern } from '../parts/geometric-fold.js'

defineFamily({
  id: 'cubebloom', poster: 43, name: 'Cubeblooms', habitat: 'dryland', echo: 'bismuth and pyrite',
  about: 'Hopper cubes grown on hopper cubes at right angles, every face a stepped pit with a light at the bottom. From the highest pits, arms of cubelets curl out and taste the air.',
  height: [0.4, 3.2], skins: { plain: 1 }, roots: { none: 3, web: 1 }, nouns: ['cube', 'hopper', 'stair', 'block', 'crystal'],
  genes: { cubes: [0, 1, 0.6, 'Cubes', 'shape'], pits: [0.7, 1.2, 1, 'Pit depth', 'shape'], twin: [0, 0.8, 0.3, 'Twinned cubes', 'shape'], burrs: [0, 1.5, 0.7, 'Burrs on the edges', 'shape'], crowns: [1.5, 4.5, 3, 'Arm crowns', 'tips'], tendrils: [4, 9], tendrilLength: [0.6, 1.4], curl: [0.4, 1.3],
    breath: [0, 0.3], beat: [0, 0.3], tempo: [0.15, 0.4], restless: [0.3, 1.2], run: [0.5, 1], signal: [0.2, 0.6], spark: [0.2, 0.7], sharp: [0.4, 0.9], ring: [0, 0], dots: [0, 0.4], veins: [0, 0] },
  build: cubebloom,
})

defineFamily({
  id: 'toruswort', poster: 21, name: 'Toruses', habitat: 'bloom', echo: 'smoke rings and the mouths of sea anemones',
  about: 'Ringed stalks out of a rosette of crescent leaves, each crowned by a ring that rolls its light round itself, from the outside over into the lit hole, as a smoke ring turns.',
  height: [0.5, 2.6], skins: { plain: 3, banded: 1, mottled: 1 }, roots: { none: 3, web: 1 }, nouns: ['ring', 'halo', 'hoop', 'torus', 'wheel'],
  genes: { arms: [1, 5, 3, 'Stalks', 'shape'], leaves: [3, 8, 5, 'Crescent leaves', 'shape'], girth: [0.008, 0.016], spread: [0.2, 1], tipSize: [0.8, 1.3],
    beat: [0.3, 0.8], tempo: [0.12, 0.3], breath: [0.1, 0.5], run: [0.6, 1], train: [2.2, 2.25], signal: [0.12, 0.35], sharp: [0.3, 0.8], restless: [0.4, 1.2], ring: [0, 0.4], spark: [0, 0], dots: [0, 0] },
  build: toruswort,
})

defineFamily({
  id: 'coilspire', poster: 18, name: 'Coilspires', habitat: 'canopy', echo: 'tendrils, springs and the double helix',
  about: 'A trunk of perfect coils, two strands with rungs, a braid of three, one great corkscrew or a cone, and beads of light that run up them into a crown of springs.',
  height: [2, 9], skins: { plain: 3, banded: 2 }, roots: { web: 3, none: 1 }, nouns: ['coil', 'spire', 'spring', 'helix', 'screw'],
  genes: { turns: [3, 7, 4.5, 'Turns', 'shape'], girth: [0.035, 0.06], thick: [0.008, 0.014, 0.011, 'Strand width', 'shape'], beads: [8, 30, 16, 'Beads', 'shape'], arms: [6, 14, 9, 'Springs', 'tips'], reach: [0.8, 1.25],
    dots: [0.6, 1], run: [0.2, 0.6], train: [2, 5], signal: [0.3, 0.8], sharp: [0.5, 1], breath: [0.2, 0.7], restless: [0.2, 0.8], beat: [0, 0.2], spark: [0, 0.3], ring: [0, 0] },
  build: coilspire,
})

defineFamily({
  id: 'orbfield', poster: 27, name: 'Primals', habitat: 'meadow', echo: 'beads, stones and seed heads',
  about: 'The first shapes, grown as a plant: perfect spheres, cubes, cones and cylinders threaded on stalks, balanced in cairns on their points and corners, hung in slow mobiles, held up in umbels. The light runs along their seams.',
  height: [0.3, 1.8], skins: { plain: 3, banded: 1 }, roots: { none: 3, web: 1 }, nouns: ['orb', 'bead', 'cairn', 'mobile', 'abacus'],
  genes: { arms: [3, 9, 6, 'Stalks', 'shape'], girth: [0.006, 0.012], size: [0.035, 0.06, 0.045, 'Solid size', 'shape'], spread: [0.2, 1], depth: [2, 3, 2.5, 'Mobile depth', 'shape'],
    breath: [0, 0.3], beat: [0, 0.3], tempo: [0.15, 0.45], restless: [0.3, 1], run: [0.3, 0.8], spark: [0.3, 0.8], signal: [0.2, 0.5], sharp: [0.3, 0.8], ring: [0, 0] },
  build: orbfield,
})

defineFamily({
  id: 'polybloom', poster: 16, name: 'Polyblooms', habitat: 'bloom', echo: 'tulips, and seed boxes that split',
  about: 'Flowers whose buds are regular solids, from tetrahedra to icosahedra. Each face swings out on its lowest edge like a petal, and a lit gem of the same solid sits in the middle.',
  height: [0.3, 1.6], skins: { plain: 3, mottled: 1 }, roots: { none: 3, web: 1 }, nouns: ['bloom', 'star', 'cup', 'gem', 'facet'],
  genes: { arms: [1, 5, 3, 'Flowers', 'shape'], open: [0.25, 1, 0.7, 'Open', 'tips'], tipSize: [0.8, 1.3], girth: [0.008, 0.014], leafSize: [0.08, 0.16, 0.12, 'Leaf size', 'cover'], spread: [0.2, 1],
    beat: [0.2, 0.6], breath: [0, 0.4], shy: [0.3, 1.2], tempo: [0.15, 0.4], run: [0.3, 0.8], ring: [0.3, 0.8], wave: [0.3, 0.8], signal: [0.15, 0.4], spark: [0, 0.3] },
  build: polybloom,
})

defineFamily({
  id: 'tetrabush', poster: 41, name: 'Tetrabushes', habitat: 'thicket', echo: 'quartz clusters and tumbleweed thorns',
  about: 'Tetrahedra grown on tetrahedra: a bush of tinted glass cells, a column that twists into a helix as its cells stack face to face, or a crown that splits itself in four, again and again. A light sits in every large cell.',
  height: [0.5, 3], skins: { plain: 1 }, roots: { none: 2, web: 2 }, nouns: ['thorn', 'shard', 'prism', 'tangle', 'glassbush'],
  genes: { levels: [3, 4.4, 3.6, 'Generations', 'shape'],
    run: [0.5, 1], signal: [0.2, 0.6], train: [1.5, 4], sharp: [0.4, 0.9], spark: [0.2, 0.6], breath: [0, 0.3], beat: [0, 0.3], tempo: [0.15, 0.4], restless: [0, 0], ring: [0, 0] },
  build: tetrabush,
})

defineFamily({
  id: 'gridwood', poster: 15, name: 'Gridwoods', habitat: 'canopy', echo: 'espaliered pears and the branching of cacti',
  about: 'A tree whose square limbs turn only at right angles: out, up, out again. Its leaves are square panels veined in a lit grid, all held flat to the light, and pulses run the grid.',
  height: [2.5, 9], skins: { plain: 3, banded: 1, mottled: 1 }, roots: { web: 2, sprawl: 1, none: 1 }, nouns: ['grid', 'frame', 'lattice', 'wood', 'trellis'],
  genes: { girth: [0.022, 0.034], arms: [3, 6, 4, 'Arms', 'shape'], tiers: [2, 3, 2.4, 'Forks', 'shape'], spread: [0.3, 1], leafSize: [0.03, 0.05, 0.04, 'Leaf size', 'cover'],
    run: [0.7, 1], train: [2, 5], signal: [0.3, 0.7], sharp: [0.5, 1], restless: [0, 0.3], breath: [0, 0.3], wave: [0.2, 0.7], spark: [0, 0.3], ring: [0, 0] },
  build: gridwood,
})

defineFamily({
  id: 'stairtree', poster: 17, name: 'Stairtrees', habitat: 'canopy', echo: 'spiral aloes and the leaf stairs of pines',
  about: 'Square plates wind up a single column like the treads of a spiral stair, each plate a leaf, wide below and narrow above. A ripple climbs the stair, and a bud of curled plates waits at the top.',
  height: [2, 8], skins: { plain: 3, banded: 1, mottled: 1 }, roots: { web: 2, sprawl: 1, none: 1 }, nouns: ['stair', 'spiral', 'tread', 'tower', 'flight'],
  genes: { plates: [20, 50, 34, 'Plates', 'shape'], tight: [0, 1, 0.5, 'Tight turn', 'shape'], girth: [0.018, 0.03], spread: [0.22, 0.4],
    wave: [0.5, 1], ring: [0.4, 1], signal: [0.15, 0.4], run: [0.3, 0.8], breath: [0.1, 0.5], restless: [0, 0.3], sharp: [0.3, 0.8], spark: [0, 0.2] },
  build: stairtree,
})

defineFamily({
  id: 'prismreed', poster: 17, name: 'Prismreeds', habitat: 'meadow', echo: 'basalt columns and horsetails',
  about: 'Hexagonal columns of many heights, packed tight as basalt or standing apart like horsetails. Each is a telescope of segments that slide on one another, and every top is lit.',
  height: [0.3, 2.4], skins: { plain: 3, banded: 2, mottled: 1 }, roots: { web: 2, none: 2 }, nouns: ['prism', 'reed', 'column', 'pipe', 'horsetail'],
  genes: { cluster: [1.5, 3.4, 2.4, 'Rings of columns', 'shape'], girth: [0.035, 0.06],
    beat: [0.3, 0.8], tempo: [0.15, 0.45], breath: [0, 0.3], run: [0.4, 0.9], signal: [0.2, 0.5], sharp: [0.4, 0.9], spark: [0.2, 0.6], restless: [0.2, 0.8], ring: [0, 0] },
  build: prismreed,
})

defineFamily({
  id: 'combtree', poster: 14, name: 'Combtrees', habitat: 'canopy', echo: 'beehives and lotus seed heads',
  about: 'A trunk that opens into a parasol, a cup or a hanging nest of hexagonal wax cells. Each open cell holds a drop of light; some are sealed; lit drips hang from beneath.',
  height: [1.5, 7], skins: { plain: 3, banded: 1, mottled: 1 }, roots: { web: 2, sprawl: 1, none: 1 }, nouns: ['comb', 'hive', 'cell', 'nest', 'parasol'],
  genes: { girth: [0.028, 0.045], cell: [0.06, 0.1, 0.08, 'Cell size', 'shape'],
    breath: [0.2, 0.6], beat: [0, 0.3], tempo: [0.2, 0.5], spark: [0.4, 1], run: [0.3, 0.7], signal: [0.2, 0.5], ring: [0.2, 0.7], restless: [0.2, 0.6], sharp: [0.3, 0.7] },
  build: combtree,
})

defineFamily({
  id: 'spongecube', poster: 17, name: 'Spongecubes', habitat: 'reef', echo: 'glass sponges and the reef that lives in them', water: true,
  about: 'Cubes carved into a fractal of square holes, stacked, clustered or balanced on an edge. The tunnels glow from within, an anemone lives in every great hole, and lit tufts in the small ones.',
  height: [0.5, 3], skins: { plain: 1 }, roots: { none: 3, web: 1 }, nouns: ['sponge', 'block', 'reef', 'warren', 'cube'],
  genes: { tendrils: [8, 16], tendrilLength: [1.6, 2.8], curl: [0.3, 1], tipSize: [0.8, 1.2],
    breath: [0.1, 0.5], wave: [0.3, 0.9], restless: [0.4, 1.2], ring: [0.2, 0.7], run: [0.3, 0.7], signal: [0.15, 0.4], spark: [0, 0.4], sharp: [0.3, 0.7] },
  build: spongecube,
})

defineFamily({
  id: 'geodome', poster: 16, name: 'Geodomes', habitat: 'thicket', echo: 'diatoms, and the shells some seeds grow round themselves',
  about: 'Plants that grow geodesic shells of struts and lit glass panels round something growing inside: a great dome budding younger ones, shells held up on stalks, or a froth of them. A few panels stand open like hatches.',
  height: [0.6, 3.5], skins: { plain: 3, mottled: 1 }, roots: { web: 3, none: 1 }, nouns: ['dome', 'shell', 'cage', 'pod', 'bubble'],
  genes: { breath: [0.1, 0.5], beat: [0.1, 0.4], tempo: [0.15, 0.4], run: [0.4, 0.9], dots: [0, 0.5], signal: [0.2, 0.5], spark: [0.2, 0.6], restless: [0.3, 1], sharp: [0.4, 0.9], ring: [0, 0.4] },
  build: geodome,
})

defineFamily({
  id: 'foldfern', poster: 21, name: 'Foldferns', habitat: 'meadow', echo: 'fan palms, hornbeam buds and the ferns that unroll',
  about: 'Fronds of crisp pleats on square stalks: fans, accordion fronds still rolled at the tip, pleated stars on the ground. With each slow beat they fold shut and open again like paper, and light lies in the valleys of the folds.',
  height: [0.3, 1.6], skins: { plain: 3, banded: 1 }, roots: { none: 3, web: 1 }, nouns: ['fold', 'pleat', 'fan', 'fern', 'paper'],
  genes: { arms: [3, 9, 6, 'Fronds', 'shape'], spread: [0.4, 1],
    beat: [0.6, 1], tempo: [0.08, 0.2], breath: [0, 0.3], run: [0.3, 0.7], signal: [0.15, 0.4], restless: [0.2, 0.6], wave: [0.2, 0.6], ring: [0, 0.4], sharp: [0.3, 0.7], spark: [0, 0.2] },
  build: foldfern,
})
