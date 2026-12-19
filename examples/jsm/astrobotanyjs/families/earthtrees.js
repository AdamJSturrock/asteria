// Families of team earthtrees: the trees everyone knows, at a distance. Up close, nothing about them is.
import { defineFamily } from './registry.js'
import { bonepine, chimespire, pillargiant, scaletail, stackcypress, tierpine } from '../parts/earthtrees-conifer.js'
import { broodoak, peelbirch, ribbongum } from '../parts/earthtrees-broad.js'
import { banyan, fireleaf, jellyblossom, silkpuff } from '../parts/earthtrees-broad2.js'
import { bleedcrown, quivertree, shaggyarm } from '../parts/earthtrees-dry.js'

defineFamily({
  id: 'spruce', poster: 3, name: 'Chimespires', habitat: 'canopy', echo: 'spruce and fir',
  about: 'A cone of tiers, each a ring of glass needles that touch and ring in the wind. Light climbs the tiers from the foot to the crystal on top.',
  height: [4, 13], skins: { plain: 3, banded: 2, mottled: 1 }, roots: { sprawl: 3, none: 1 }, nouns: ['spire', 'chime', 'steeple', 'fir', 'carillon'],
  genes: { girth: [0.016, 0.03], lean: [0, 0.6], spread: [0.45, 0.85], droop: [0, 0.85], rings: [6, 13, 9, 'Tiers', 'shape'], space: [0.7, 1.15, 0.9, 'Tier spacing', 'shape'], flag: [0, 0.45, 0.1, 'Wind-flagged', 'shape'], whorl: [5, 8, 6, 'Branches per tier', 'shape'], skirt0: [0.1, 0.32, 0.2, 'Bare trunk', 'shape'], shape: [0.65, 1.4, 1, 'Cone shape', 'shape'], spireSize: [0.6, 1.2, 0.9, 'Spire', 'tips'],
    run: [0.65, 1], signal: [0.2, 0.45], train: [1.4, 3], sharp: [0.4, 0.9], ring: [0, 0.25], spark: [0, 0.3], breath: [0, 0.15], beat: [0, 0], restless: [0, 0.15], rootCount: [4, 8] },
  build: chimespire,
})

defineFamily({
  id: 'birch', poster: 3, name: 'Peelbirches', habitat: 'canopy', echo: 'silver birch',
  about: 'White trunks in a clump. The bark lets go in ribbons that stay on by one end and swim like anemone arms, pale outside, coloured within, and the dark chevrons under each bough glow.',
  height: [5, 14], skins: { plain: 1 }, nouns: ['birch', 'peel', 'ghost', 'scroll', 'ribbon'],
  genes: { girth: [0.012, 0.022], boughs: [5, 10, 7, 'Boughs', 'shape'], clear: [0.3, 0.55, 0.42, 'Bare trunk', 'shape'], reach: [0.2, 0.36, 0.28, 'Bough length', 'shape'], weep: [0.2, 1, 0.6, 'Weeping', 'shape'], peel: [14, 34, 22, 'Peeling ribbons', 'cover'], peelLength: [0.14, 0.28, 0.2, 'Ribbon length', 'cover'], twigs: [3, 6, 4, 'Twigs', 'tips'], twigLength: [0.8, 1.3, 1, 'Twig length', 'tips'],
    restless: [0.8, 1.6], wave: [0.2, 0.6], spark: [0.2, 0.6], run: [0, 0.4], beat: [0, 0.25], breath: [0, 0.2], tempo: [0.2, 0.5], signal: [0.15, 0.4], rootCount: [4, 8] },
  build: peelbirch,
})

defineFamily({
  id: 'oak', poster: 3, name: 'Broodoaks', habitat: 'canopy', echo: 'oak',
  about: 'A gnarled, spreading oak whose dome is not leaves but clear egg sacs, bunched at every twig. Most hold a lit yolk; in some, something curled is turning over.',
  height: [5, 13], skins: { plain: 2, mottled: 3, marbled: 1 }, roots: { sprawl: 4, none: 1 }, nouns: ['oak', 'brood', 'clutch', 'nursery', 'hatchery'],
  genes: { girth: [0.045, 0.07], bole: [0.26, 0.4, 0.32, 'Bole', 'shape'], limbs: [3, 5, 4, 'Limbs', 'shape'], gnarl: [0.4, 1, 0.7, 'Gnarl', 'shape'], brood: [250, 390, 320, 'Sacs', 'tips'], sacSize: [0.03, 0.05, 0.04, 'Sac size', 'tips'], alive: [0.15, 0.6, 0.35, 'Occupied', 'tips'],
    beat: [0.25, 0.7], tempo: [0.15, 0.4], restless: [0.2, 0.7], breath: [0, 0.25], spark: [0.1, 0.5], run: [0, 0.4], ring: [0, 0], rootCount: [5, 9], rootReach: [0.8, 1.4] },
  build: broodoak,
})

defineFamily({
  id: 'banyan', poster: 3, name: 'Lowering banyans', habitat: 'canopy', echo: 'banyan',
  about: 'A flat roof of veined pads on long level limbs, and roots coming down from all of them. The ones that reached the ground are trunks now; the rest are still lowering, a lit bulb at each tip feeling for the soil.',
  height: [4, 11], skins: { plain: 2, mottled: 2, banded: 1 }, roots: { sprawl: 3, buttress: 1 }, nouns: ['banyan', 'grove', 'curtain', 'colonnade', 'lowerer'],
  genes: { girth: [0.05, 0.08], limbHeight: [0.5, 0.68, 0.6, 'Limb height', 'shape'], limbs: [3, 6, 4, 'Limbs', 'shape'], spread: [0.5, 0.85, 0.68, 'Reach', 'shape'], dome: [0.2, 0.38, 0.28, 'Crown depth', 'shape'], roots: [36, 70, 50, 'Hanging roots', 'cover'], landed: [0.15, 0.4, 0.25, 'Roots landed', 'cover'], pads: [170, 280, 220, 'Pads', 'tips'], padSize: [0.06, 0.1, 0.08, 'Pad size', 'tips'],
    restless: [0.6, 1.4], run: [0.5, 1], signal: [0.2, 0.5], train: [1.5, 3], sharp: [0.4, 0.9], dots: [0, 0.5], breath: [0, 0.3], beat: [0, 0], spark: [0, 0.3], rootCount: [5, 9] },
  build: banyan,
})

defineFamily({
  id: 'cherry', poster: 3, name: 'Jellyblossoms', habitat: 'canopy', echo: 'cherry',
  about: 'Glossy black wood in zigzags, banded like cherry bark, and a cloud of blossom that is all small clear bells. Every bell beats, slowly, like a jellyfish going nowhere.',
  height: [3.5, 9], skins: { plain: 1 }, nouns: ['blossom', 'bell', 'jelly', 'sakura', 'pulse'],
  genes: { girth: [0.035, 0.055], reach: [0.24, 0.36, 0.3, 'Limb length', 'shape'], bells: [420, 600, 500, 'Bells', 'tips'], bellSize: [0.02, 0.03, 0.025, 'Bell size', 'tips'],
    beat: [0.55, 1], tempo: [0.3, 0.65], ring: [0.2, 0.7], signal: [0.2, 0.5], spark: [0, 0.3], run: [0, 0.3], restless: [0.1, 0.5], breath: [0, 0.2] },
  build: jellyblossom,
})

defineFamily({
  id: 'monkeypuzzle', poster: 3, name: 'Scaletails', habitat: 'canopy', echo: 'monkey puzzle',
  about: 'A ringed column with its arms in whorls. Each arm is shingled from root to tip with overlapping scales, runs out level, and rolls up at its end into a spiral, like a tail, and it never quite holds still.',
  height: [5, 14], skins: { plain: 3, mottled: 2 }, roots: { sprawl: 3, none: 1 }, nouns: ['tail', 'puzzle', 'scale', 'coil', 'saurian'],
  genes: { girth: [0.022, 0.034], rings: [5, 8, 6, 'Whorls', 'shape'], whorl: [5, 7, 6, 'Arms per whorl', 'shape'], spread: [0.45, 0.68, 0.56, 'Arm length', 'shape'], curl: [0.55, 1.25, 0.9, 'Curl', 'shape'], scaleLift: [0.1, 0.5, 0.3, 'Scales lifted', 'cover'],
    restless: [0.5, 1.2], wave: [0.3, 0.8], ring: [0.3, 0.8], breath: [0.2, 0.6], tempo: [0.15, 0.35], signal: [0.15, 0.4], run: [0.2, 0.6], beat: [0, 0], spark: [0, 0.2], rootCount: [4, 8] },
  build: scaletail,
})

defineFamily({
  id: 'dragonblood', poster: 3, name: 'Bleedcrowns', habitat: 'dryland', echo: 'dragon’s blood tree',
  about: 'One thick bole, then fork after even fork until the tips make a flat umbrella of stiff sword rosettes. Red light runs down the veins in the bark, and resin beads hang under the forks.',
  height: [3, 10], skins: { plain: 3, banded: 1 }, roots: { sprawl: 3, none: 1 }, nouns: ['bleeder', 'crown', 'umbrella', 'dragon', 'gore'],
  genes: { girth: [0.05, 0.08], bole: [0.24, 0.38, 0.3, 'Bole', 'shape'], forks: [5, 6.4, 5.6, 'Forkings', 'shape'], splay: [0.32, 0.5, 0.4, 'Fork angle', 'shape'], forkShrink: [0.72, 0.84, 0.78, 'Fork shortening', 'shape'], reach: [0.12, 0.19, 0.15, 'First limb', 'shape'], leaf: [0.07, 0.12, 0.09, 'Leaf length', 'tips'], rosette: [14, 26, 20, 'Leaves per tip', 'tips'], berries: [0, 0.45, 0.2, 'Berries', 'tips'],
    run: [0.6, 1], signal: [-0.5, -0.2], train: [1.5, 3.5], sharp: [0.5, 1], veins: [0.6, 1], breath: [0.2, 0.6], throb: [0, 0.4], tempo: [0.15, 0.4], restless: [0, 0.2], beat: [0, 0], rootCount: [5, 9] },
  build: bleedcrown,
})

defineFamily({
  id: 'quiver', poster: 3, name: 'Quivertrees', habitat: 'dryland', echo: 'quiver tree',
  about: 'A stout trunk and a few even forks of fat, smooth tubes, each ending in a rosette of thick recurved leaves. The skin has dried and cracked into plates, and light comes out of every crack.',
  height: [2.5, 8], skins: { plain: 1 }, nouns: ['quiver', 'plate', 'kokerboom', 'lamp', 'quill'],
  genes: { girth: [0.06, 0.085], bole: [0.22, 0.34, 0.28, 'Bole', 'shape'], forks: [3.6, 5, 4.3, 'Forkings', 'shape'], splay: [0.45, 0.65, 0.55, 'Fork angle', 'shape'], forkShrink: [0.82, 0.92, 0.87, 'Fork shortening', 'shape'], reach: [0.14, 0.19, 0.16, 'First limb', 'shape'], plates: [1.2, 2.2, 1.6, 'Plate size', 'shape'], leaf: [0.06, 0.09, 0.075, 'Leaf length', 'tips'], rosette: [14, 24, 18, 'Leaves per tip', 'tips'], candles: [0, 0.5, 0.25, 'Flower candles', 'tips'],
    throb: [0.2, 0.6], tempo: [0.2, 0.45], run: [0.3, 0.7], signal: [0.15, 0.4], spark: [0.2, 0.5], breath: [0.2, 0.5], restless: [0, 0.15], beat: [0, 0] },
  build: quivertree,
})

defineFamily({
  id: 'joshua', poster: 3, name: 'Shaggyarms', habitat: 'dryland', echo: 'Joshua tree',
  about: 'Arms that grow, stop and fork off at odd angles, each one hung with a coat of dead spikes. At every end a ball of daggers, and over most of them a lit cluster of waxy bulbs.',
  height: [3, 10], skins: { plain: 3, mottled: 1 }, nouns: ['shag', 'arm', 'yucca', 'wanderer', 'prophet'],
  genes: { girth: [0.03, 0.05], bole: [0.25, 0.45, 0.35, 'Trunk', 'shape'], forks: [2, 4, 3, 'Forkings', 'shape'], shag: [0.0012, 0.0024, 0.0018, 'Shag spacing', 'cover'], shagLength: [0.015, 0.03, 0.022, 'Shag length', 'cover'], leaf: [0.08, 0.12, 0.1, 'Dagger length', 'tips'], rosette: [26, 44, 34, 'Daggers per tip', 'tips'], bloom: [0.4, 1, 0.7, 'Lit clusters', 'tips'],
    spark: [0.3, 0.8], tempo: [0.2, 0.5], run: [0, 0.3], restless: [0, 0.2], breath: [0, 0.2], beat: [0.1, 0.4], ring: [0, 0], signal: [0.2, 0.5] },
  build: shaggyarm,
})

defineFamily({
  id: 'bristlecone', poster: 3, name: 'Bonepines', habitat: 'canopy', echo: 'bristlecone pine',
  about: 'Twisted, fluted wood, dead and polished white by wind, with broken limbs thrown out. One strip of living bark still winds up it, lit, and feeds a few limbs of glowing foxtail brushes.',
  height: [2.5, 7], skins: { plain: 2, mottled: 1 }, nouns: ['bone', 'pine', 'relic', 'elder', 'methuselah'],
  genes: { girth: [0.07, 0.11], twist: [1.5, 4, 2.6, 'Twist', 'shape'], strip: [0.35, 0.7, 0.5, 'Living strip', 'shape'], snags: [3, 7, 5, 'Dead limbs', 'shape'], living: [1.5, 3.4, 2.4, 'Living limbs', 'tips'], foxtail: [0.1, 0.18, 0.14, 'Foxtail length', 'tips'],
    run: [0.7, 1], signal: [0.2, 0.4], train: [1, 2.5], sharp: [0.6, 1], restless: [0.1, 0.4], breath: [0.1, 0.3], beat: [0, 0], spark: [0, 0.2], ring: [0, 0] },
  build: bonepine,
})

defineFamily({
  id: 'cypress', poster: 3, name: 'Stackcypresses', habitat: 'canopy', echo: 'Italian cypress',
  about: 'A dark flame of a tree, made of discs threaded on a lit spindle. Every other disc turns the other way, so the column seems to wind and unwind, and light runs round each rim.',
  height: [5, 15], skins: { plain: 3, mottled: 1 }, nouns: ['stack', 'flame', 'spindle', 'cypress', 'column'],
  genes: { width: [0.08, 0.14, 0.11, 'Width', 'shape'], gap: [0.012, 0.022, 0.016, 'Disc spacing', 'shape'], skirt: [0.04, 0.16, 0.08, 'Bare spindle', 'shape'],
    ring: [0.6, 1], wave: [0.5, 1], signal: [0.2, 0.5], restless: [0, 0.3], run: [0, 0.4], spark: [0, 0.2], breath: [0, 0.3], beat: [0, 0] },
  build: stackcypress,
})

defineFamily({
  id: 'maple', poster: 3, name: 'Fireleaf maples', habitat: 'canopy', echo: 'maple',
  about: 'A round crown of hand-shaped leaves, and every leaf is a flame: pointed tongues that lick upwards, white at the tips. They gutter and catch again, and the litter underneath never quite goes out.',
  height: [4, 11], skins: { plain: 3, mottled: 1 }, nouns: ['maple', 'pyre', 'blaze', 'ember', 'torch'],
  genes: { girth: [0.04, 0.06], reach: [0.22, 0.32, 0.27, 'Limb length', 'shape'], leaves: [420, 580, 500, 'Leaves', 'tips'], leafSize: [0.05, 0.075, 0.06, 'Leaf size', 'tips'], falling: [4, 14, 8, 'Fallen leaves', 'tips'], fall: [0.55, 0.95],
    restless: [0.8, 1.6], spark: [0.5, 1], tempo: [0.4, 0.9], signal: [0.4, 0.9], run: [0, 0.3], breath: [0, 0.2], beat: [0, 0.2], wave: [0, 0.4] },
  build: fireleaf,
})

defineFamily({
  id: 'snowgum', poster: 3, name: 'Ribbongums', habitat: 'canopy', echo: 'snow gum',
  about: 'Crooked stems from one knobbed foot, the bark streaked in spiralling bands of colour. It sheds in long strips that hang in loose spirals, fresh side out and lit along the edges, and the leaves hang edge-on in sickles.',
  height: [4, 11], skins: { plain: 1 }, nouns: ['gum', 'ribbon', 'scribble', 'streamer', 'mallee'],
  genes: { stems: [1, 4.4, 2.6, 'Stems', 'shape'], girth: [0.028, 0.045], twist: [0.6, 2, 1.2, 'Streak twist', 'shape'], reach: [0.18, 0.3, 0.24, 'Bough length', 'shape'], shed: [0.4, 1, 0.7, 'Shedding', 'cover'], ribbon: [0.25, 0.5, 0.36, 'Strip length', 'cover'], leaves: [500, 800, 640, 'Leaves', 'tips'], leafSize: [0.06, 0.09, 0.075, 'Leaf length', 'tips'],
    restless: [0.3, 0.8], run: [0.3, 0.8], signal: [0.15, 0.4], dots: [0.2, 0.7], train: [2, 5], breath: [0, 0.2], beat: [0, 0], spark: [0, 0.2] },
  build: ribbongum,
})

defineFamily({
  id: 'kauri', poster: 3, name: 'Pillar giants', habitat: 'canopy', echo: 'kauri and redwood',
  about: 'A colossal smooth column with a small crown far above it. The column is hollow in places, rooms that open through its sides, lit from within, with threads hanging from their ceilings and glowing knobs on their floors.',
  height: [14, 34], skins: { plain: 3, mottled: 2 }, nouns: ['pillar', 'giant', 'column', 'tower', 'hall'],
  genes: { girth: [0.055, 0.08], bole: [0.72, 0.85, 0.78, 'Clear bole', 'shape'], hollows: [2, 4, 3, 'Rooms', 'shape'], crown: [0.22, 0.34, 0.27, 'Crown width', 'tips'],
    spark: [0.3, 0.7], tempo: [0.15, 0.35], run: [0.2, 0.5], signal: [0.1, 0.3], breath: [0.05, 0.25], throb: [0, 0.3], restless: [0, 0.3], beat: [0, 0] },
  build: pillargiant,
})

defineFamily({
  id: 'norfolk', poster: 3, name: 'Tierpines', habitat: 'canopy', echo: 'Norfolk Island pine',
  about: 'A dead-straight leader and perfectly level tiers of flat, saw-toothed combs, each tier set on a gear-toothed collar. Every other tier turns the other way, like a slow mechanism, and light runs round the collars.',
  height: [6, 18], skins: { plain: 3, banded: 1 }, roots: { sprawl: 2, none: 1 }, nouns: ['tier', 'gear', 'pine', 'clockwork', 'pagoda'],
  genes: { girth: [0.016, 0.026], rings: [6, 11, 8, 'Tiers', 'shape'], whorl: [5, 7, 6, 'Arms per tier', 'shape'], spread: [0.3, 0.48, 0.38, 'Arm length', 'shape'], skirt0: [0.15, 0.3, 0.22, 'Bare trunk', 'shape'], shape: [0.7, 1.3, 1, 'Taper', 'shape'],
    ring: [0.6, 1], wave: [0.3, 0.8], signal: [0.15, 0.35], run: [0, 0.3], restless: [0, 0.1], breath: [0, 0.15], beat: [0, 0], spark: [0, 0.2], rootCount: [4, 7] },
  build: tierpine,
})

defineFamily({
  id: 'silktree', poster: 3, name: 'Silkpuffs', habitat: 'canopy', echo: 'Persian silk tree',
  about: 'A low vase of spreading limbs holding a flat roof of feathery fronds, layer over layer. On top stand pompoms of fine threads, each thread lit at its end, and lights run out along them all evening.',
  height: [3, 8], skins: { plain: 3, mottled: 1 }, roots: { sprawl: 3, none: 1 }, nouns: ['silk', 'puff', 'mimosa', 'feather', 'tassel'],
  genes: { girth: [0.035, 0.055], bole: [0.2, 0.32, 0.26, 'Trunk', 'shape'], reach: [0.3, 0.42, 0.36, 'Limb length', 'shape'], fronds: [170, 280, 220, 'Fronds', 'cover'], frond: [0.12, 0.18, 0.15, 'Frond length', 'cover'], puff: [0.045, 0.07, 0.055, 'Pompom size', 'tips'], bloom: [0.5, 1, 0.75, 'Pompoms', 'tips'],
    dots: [0.5, 1], run: [0.2, 0.6], signal: [0.3, 0.7], train: [2, 5], restless: [0.4, 1], wave: [0.2, 0.6], shy: [0.5, 1.2], breath: [0, 0.2], beat: [0, 0.2], rootCount: [4, 8] },
  build: silkpuff,
})
