// Families of team kin1: Earth trees grown again by the kin engine, each with an alien twin of its own anatomy. See docs/KIN.md.
// kin1(species, words, twin) takes the species' numbers from src/kin/species.js and its alien anatomy from src/parts/kin1*.js.
import { kin1 } from '../parts/kin1.js'
import { acorns, aerialRoot, beadPod, cistern, coins, figs, fins, hand, kapokHang, kapokShoot, plums, polyp, rain, ribbons, rosette, samaras, scrolls, sinew, sponge, strangler, tassels, windfall } from '../parts/kin1-woods.js'
import { bells, fireTubes, flames, lampCup, puff, scabbard, seedCone, sparks, truss } from '../parts/kin1-blooms.js'
import { anemoneCup, brush, cloudPad, clubTop, curtain, emberCone, jelly, larvaCone, parasol, rime, urchins } from '../parts/kin1-cones.js'
import { acaiCrown, beadWhip, bootScales, clearLeaflet, combFrond, coquitos, fingerFan, lampshaft, pelt, sunShield, threadFan } from '../parts/kin1-palms.js'

kin1('Japanese Maple', {
  name: 'Handmaples', nouns: ['hand', 'palm', 'grasp', 'tier', 'ember'],
  about: 'Low, layered tiers of red palmate leaves on a crooked, fine-boned frame, as a maple grows in a temple garden. Further gone, every leaf becomes a hand: the web between its lobes draws back, the fingers lengthen and curl at lit tips, and they feel the air by themselves.',
  genes: { restless: [0.7, 1.6], shy: [0.4, 1.5], breath: [0, 0.4], run: [0, 0.7], signal: [0.2, 0.6] },
}, { organ: hand, swap: [0.1, 0.65] })

kin1('Andean Polylepis', {
  name: 'Scrollwoods', nouns: ['scroll', 'parchment', 'flake', 'rosette', 'tinder'],
  about: 'A gnarled, many-stemmed little tree of the high Andes, its red bark peeling in layer on layer of paper, small leaflets crowded at the twig ends. Further gone, the layers lift off as translucent scrolls lit along their edges, and the leaflets close into fleshy rosettes with lit hearts.',
  genes: { breath: [0.1, 0.5], run: [0.3, 0.9], signal: [0.1, 0.4], restless: [0, 0.4] },
}, { organ: rosette, extra: scrolls, bend: 0.55 })

kin1('Black Alder', {
  name: 'Tasselalders', nouns: ['tassel', 'catkin', 'alder', 'fringe', 'lantern'],
  about: 'A dark, conical tree of riverbanks with round leaves, hanging catkins and little woody cones. Further gone, the catkins lengthen into tassels of scales lit in their seams that swing at the slightest air, and the cones turn to glass with their seeds alight.',
  genes: { restless: [0.2, 0.8], dots: [0.4, 1], signal: [0.3, 0.9] },
}, { organ: tassels })

kin1('Cork Oak', {
  name: 'Spongeoaks', nouns: ['sponge', 'pore', 'cork', 'pearl', 'honeycomb'],
  about: 'A gnarled, low evergreen oak whose trunk wears a thick coat of cork, stripped red at the foot where the harvest was taken. Further gone, the cork becomes a living sponge with every pore lit from within, and the shaggy acorn cups hold pearls ringed with lit nubs.',
  genes: { breath: [0.3, 0.9], throb: [0, 0.4], tempo: [0.1, 0.3] },
}, { organ: acorns, wood: sponge, swap: [0.15, 0.8], sprays: 200 })

kin1('European Hornbeam', {
  name: 'Sinewbeams', nouns: ['sinew', 'cord', 'muscle', 'wing', 'chain'],
  about: 'A dense, upright tree whose grey trunk is fluted like flexed muscle, hung with clusters of three-lobed winged bracts. Further gone, the trunk is what it always looked like, cords of sinew twisting round a lit core, and the bracts hang in long chains of glassy wings.',
  genes: { breath: [0.4, 1], throb: [0, 0.5], tempo: [0.1, 0.35], run: [0, 0.6] },
}, { organ: samaras, wood: sinew })

kin1('Ghaf Tree', {
  name: 'Rainveils', nouns: ['veil', 'rain', 'thread', 'weeper', 'drop'],
  about: 'A tough desert tree with a weeping crown of feathery leaves and long thin pods. Further gone, its weeping shoots run down as threads like rain, each ending in a lit drop that never falls, and the pods hang as strings of glowing seeds.',
  genes: { restless: [0.4, 1.1], dots: [0.4, 1], signal: [0.2, 0.7] },
}, { organ: rain, hang: beadPod })

kin1('Grandidier’s Baobab', {
  name: 'Pillarwells', nouns: ['pillar', 'well', 'cistern', 'column', 'font'],
  about: 'A smooth, colossal column of a trunk with a flat crown of short limbs on top, like a tree planted upside down. Further gone, the column becomes a cistern, a netted wall round a column of lit water, and every twig ends in a small cup ringed with arms that open to the sky.',
  genes: { run: [0.5, 1], signal: [0.2, 0.6], breath: [0.2, 0.6] },
}, { organ: polyp, wood: cistern, sprays: 180 })

kin1('Kapok', {
  name: 'Finwalls', nouns: ['fin', 'sail', 'floss', 'wall', 'giant'],
  about: 'A rainforest giant: a straight, thorny trunk rising out of plank buttresses to a flat crown in tiers, hung with pods that burst into floss. Further gone, the buttresses rise into fins of living membrane veined with light, the thorns glow at their tips, and the pods pour floss that streams in the air.',
  genes: { run: [0.2, 0.8], wave: [0, 0.5], restless: [0, 0.5] },
}, { organ: kapokShoot, wood: fins, hang: kapokHang, swap: [0.15, 0.8] })

kin1('Marula', {
  name: 'Brewplums', nouns: ['plum', 'brew', 'sac', 'lantern', 'cask'],
  about: 'A broad savanna tree with grey plated bark and compound leaves, its yellow plums dropping in their thousands. Further gone, the plums swell into sacs with their stones alight, and the windfall lies glowing in the grass round the trunk as it ferments.',
  genes: { breath: [0.2, 0.6], throb: [0.1, 0.6], tempo: [0.15, 0.4], spark: [0, 0.6] },
}, { organ: plums, extra: windfall, swap: [0.1, 0.7] })

kin1('Moreton Bay Fig', {
  name: 'Tanglefigs', nouns: ['tangle', 'strangler', 'net', 'fig', 'root'],
  about: 'A vast, spreading fig on buttressed roots, its trunk wrapped in the roots of its own past. Further gone, the roots fuse into a net lit in its seams, aerial roots drop from every limb to stand as props or hang with lit tips, and the figs turn clear with their seeds alight.',
  genes: { run: [0.3, 0.9], signal: [-0.6, -0.15], restless: [0, 0.4] },
}, { organ: figs, wood: strangler, hang: aerialRoot, swap: [0.12, 0.75], sprays: 220 })

kin1('Mountain Birch', {
  name: 'Ribbonbirches', nouns: ['ribbon', 'birch', 'coin', 'streamer', 'paper'],
  about: 'A crooked, many-stemmed birch of the tree line, white-barked and bent by snow, its small round leaves shivering. Further gone, the paper bark peels in long ribbons lit along their edges, and the leaves turn to clear coins on hair-thin stalks that tremble and wink.',
  genes: { spark: [0.4, 1], restless: [0.3, 0.9], signal: [0.3, 0.9] },
}, { organ: coins, extra: ribbons })

kin1('Cherry Bloom', {
  name: 'Bellcherries', nouns: ['bell', 'blossom', 'chime', 'jelly', 'petal'],
  about: 'A spreading, vase-shaped tree that covers itself in pink blossom before its leaves come. Further gone, the petals of each blossom fuse into a translucent bell that hangs from its stalk, trails lit filaments and beats like a jellyfish.',
  genes: { beat: [0.4, 0.9], tempo: [0.2, 0.5], spark: [0, 0.5] },
}, { organ: bells, base: 0.6, swap: [0.1, 0.7], sprays: 220 })

kin1('Chilean Firebush', {
  name: 'Flamewicks', nouns: ['wick', 'flame', 'tube', 'torch', 'brand'],
  about: 'A slender evergreen of the southern cloud forests that bursts into clusters of scarlet tubular flowers, each splitting into curled lobes. Further gone, the tubes stretch and curve like tube worms, their lobes spread into lit collars, and a lit style stands out of every mouth.',
  genes: { restless: [0.3, 0.9], run: [0.4, 1], signal: [0.3, 0.8] },
}, { organ: fireTubes, base: 0.4, sprays: 220 })

kin1('Himalayan Rhododendron', {
  name: 'Trusshearts', nouns: ['truss', 'heart', 'bell', 'lamp', 'cluster'],
  about: 'A gnarled mountain tree with leathery leaves in whorls and dense trusses of blood-red bells at every branch end. Further gone, the trusses swell into balls of clear trumpets lit in their throats, which open and close together with each beat.',
  genes: { throb: [0.3, 0.8], tempo: [0.2, 0.5], beat: [0.2, 0.6] },
}, { organ: truss, base: 0.4, sprays: 150 })

kin1('Southern Magnolia', {
  name: 'Lampcups', nouns: ['lamp', 'cup', 'chalice', 'wax', 'glow'],
  about: 'A dense, glossy evergreen with great creamy cup flowers and seed cones that dangle red seeds on threads. Further gone, each flower is a lamp, its petals clear and lit from the base round a glowing cone, and the seeds hang like drops of light.',
  genes: { breath: [0.2, 0.6], ring: [0.3, 0.9], signal: [0.1, 0.4] },
}, { organ: lampCup, base: 0.15, share: 0.4, hang: seedCone })

kin1('Royal Poinciana', {
  name: 'Flametops', nouns: ['flame', 'canopy', 'torch', 'scabbard', 'blaze'],
  about: 'A wide, flat umbrella of feathery leaves set ablaze with scarlet flowers, one petal of each streaked gold, and long dark pods hanging below. Further gone, the petals ruffle and clear, the stamens curl like arms, and the pods hang like scabbards with seams of light.',
  genes: { wave: [0.3, 0.9], ring: [0.2, 0.7], restless: [0.2, 0.7] },
}, { organ: flames, base: 0.35, hang: scabbard, sprays: 200 })

kin1('Blue Palo Verde', {
  name: 'Sparkbarks', nouns: ['spark', 'glimmer', 'wire', 'flare', 'needle'],
  about: 'A desert tree whose green bark does the work of its few tiny leaves, smothered in spring in small yellow flowers. Further gone, the bark turns clear over lit vessels, the leaves fall away, and every flower becomes a burst of lit pins that wink on and off.',
  genes: { spark: [0.5, 1], run: [0.5, 1], signal: [0.3, 0.9] },
}, { organ: sparks, base: 0.5, sprays: 220, bark: (ctx, K) => K.A > 0.3 ? 3 : 0 }) // 3: the engine's glass bark

kin1('Persian Silk Tree', {
  name: 'Puffsilks', nouns: ['puff', 'silk', 'plume', 'whisk', 'tassel'],
  about: 'A low, flat-topped tree of fern-fine leaves that fold at night, crowned in summer with pink powder puffs. Further gone, the puffs lengthen into heads of arching filaments lit at the tips, which sway like an anemone\'s arms and flinch from a touch.',
  genes: { restless: [0.6, 1.4], shy: [0.6, 1.6], wave: [0.2, 0.8] },
}, { organ: puff, base: 0.35, sprays: 220 })

kin1('Black Spruce', {
  name: 'Clubspires', nouns: ['club', 'spire', 'mace', 'rime', 'knob'],
  about: 'A narrow, ragged spire of the northern bogs, with drooping lower limbs and a dense club of branches at the very top. Further gone, the club swells into a melted knob that bristles with lit spines, and beads of rime that never melt string the drooping shoots.',
  genes: { spark: [0.3, 0.9], ring: [0, 0.6], signal: [0.2, 0.6] },
}, { organ: rime, extra: clubTop, share: 0.8 })

kin1('Norway Spruce', {
  name: 'Curtainspires', nouns: ['curtain', 'spire', 'larva', 'veil', 'cone'],
  about: 'A tall cone of a tree whose upturned limbs hang curtains of branchlets, long cones dangling from the top. Further gone, the curtains become threads with sparks running down them, and the cones become segmented bodies that wriggle where they hang, lit between their rings.',
  genes: { dots: [0.4, 1], restless: [0.3, 0.9], signal: [0.2, 0.7] },
}, { organ: curtain, hang: larvaCone, sprays: 240 })

kin1('European Larch', {
  name: 'Urchinlarches', nouns: ['urchin', 'larch', 'tuft', 'rose', 'gold'],
  about: 'A light, conical tree of the mountains that turns gold and drops its needles, which grow in soft tufts on short spurs among small upright cones. Further gone, every tuft becomes an urchin of lit spines and the cones open like roses with lit hearts.',
  genes: { spark: [0.4, 1], breath: [0.1, 0.4], signal: [0.2, 0.6] },
}, { organ: urchins, base: 0.5, swap: [0.1, 0.65], sprays: 200 })

kin1('Italian Stone Pine', {
  name: 'Bellpines', nouns: ['bell', 'parasol', 'jelly', 'canopy', 'dome'],
  about: 'A tall, bare trunk carrying a flat umbrella of a crown, as the pines stand along an old road by the sea. Further gone, the umbrella becomes one living bell ribbed with light that beats over the tree, its rim streaming tentacles, and little jellies hang among the needles.',
  genes: { beat: [0.4, 0.9], tempo: [0.15, 0.4], ring: [0.3, 0.9], wave: [0.2, 0.7] },
}, { organ: jelly, extra: parasol, share: 0.3 })

kin1('Japanese Black Pine', {
  name: 'Candlepads', nouns: ['candle', 'pad', 'cloud', 'cushion', 'taper'],
  about: 'A dark, twisted pine of the coast, leaning from the wind, its needles held in flat clouds and white candles of new growth standing up in spring. Further gone, the clouds become cushions of nubs and the candles stand lit out of them.',
  genes: { breath: [0.2, 0.6], spark: [0.2, 0.7], sharp: [0.4, 1] },
}, { organ: cloudPad, share: 0.85, swap: [0.1, 0.7], sprays: 220 })

kin1('Scots Pine', {
  name: 'Emberbrushes', nouns: ['ember', 'brush', 'plume', 'smoulder', 'cinder'],
  about: 'A tall pine with a bare trunk, orange and flaking near the top, under a high, flat, uneven crown of paired blue-green needles. Further gone, the needles open into bottle brushes lit at every bristle, and the orange limbs smoulder with veins of light.',
  genes: { run: [0.4, 1], signal: [-0.6, -0.2], throb: [0, 0.4] },
}, { organ: brush, hang: emberCone, share: 0.6, sprays: 240, bark: (ctx, K) => K.A > 0.4 ? 5 : 0 }) // 5: the engine's veins of light

kin1('Paraná Pine', {
  name: 'Candelanemones', nouns: ['candelabrum', 'anemone', 'cup', 'arm', 'chalice'],
  about: 'A long, bare column with its limbs bent up into a shallow bowl, tufts of hard leaves at their ends like the candles of a candelabrum. Further gone, every tuft opens into a cup ringed with arms that reach for the sky and rise as a ring of light passes.',
  genes: { wave: [0.4, 1], ring: [0.4, 1], restless: [0.3, 0.9] },
}, { organ: anemoneCup, share: 0.75, sprays: 200 })

kin1('Açaí Palm', {
  name: 'Rosarywhips', nouns: ['rosary', 'whip', 'bead', 'string', 'plume'],
  about: 'Slender, clustered stems, each ending in a smooth crownshaft under drooping feather fronds, with bunches of dark berries below. Further gone, the leaflets become strings of glossy beads that stream like water weed, the crownshafts swell clear with seeds alight, and the berries turn to lit beads.',
  genes: { restless: [0.3, 0.9], run: [0.4, 1], signal: [0.2, 0.6] },
}, { blade: beadWhip, extra: acaiCrown, blades: 900 })

kin1('Bismarck Palm', {
  name: 'Sunshields', nouns: ['shield', 'disc', 'sun', 'halo', 'wheel'],
  about: 'A massive palm of the Madagascan savanna with a stout trunk and a round crown of huge, stiff, silver-blue fans. Further gone, every fan becomes a sun shield, a ribbed disc round a pearl with a rim crowded with lit nubs, and the leaf bases on the trunk lie as scales lit in their seams.',
  genes: { ring: [0.4, 1], wave: [0.3, 0.8], signal: [0.2, 0.6] },
}, { blade: sunShield, extra: bootScales })

kin1('California Fan Palm', {
  name: 'Threadskirts', nouns: ['skirt', 'thread', 'petticoat', 'tress', 'fan'],
  about: 'A tall desert palm under a dense head of fans fringed with white threads, wearing a petticoat of its own dead fans. Further gone, every segment of every fan runs on as a long thread that streams like hair in water, a lit drop at its end, and the petticoat hangs as veils lit along their hems.',
  genes: { restless: [0.4, 1.1], dots: [0.3, 0.9], signal: [0.3, 0.8] },
}, { blade: threadFan })

kin1('Chilean Wine Palm', {
  name: 'Combjars', nouns: ['comb', 'jar', 'cask', 'spine', 'urn'],
  about: 'The stoutest of palms: a smooth grey trunk like a great jar under a dense crown of feather fronds, small nuts hanging in bunches. Further gone, the trunk becomes a net of crossing strands round a lit core, and the leaflets stiffen into combs of spines that shimmer as a light runs down them.',
  genes: { run: [0.6, 1], dots: [0.3, 0.8], signal: [0.3, 0.8], sharp: [0.4, 1] },
}, { blade: combFrond, extra: coquitos, blades: 1000, bark: (ctx, K) => K.A > 0.45 ? 1 : 0 }) // 1: the engine's lattice bark

kin1('Cuban Royal Palm', {
  name: 'Lampshafts', nouns: ['lamp', 'shaft', 'column', 'chandelier', 'crown'],
  about: 'A tall, smooth column swelling a little in the middle, topped by a bright green crownshaft and arching fronds. Further gone, the crownshaft swells into a clear lamp with lit seeds inside, the leaflets go clear with lit veins, and chandeliers of lit drops hang below.',
  genes: { throb: [0.3, 0.8], tempo: [0.15, 0.4], breath: [0.2, 0.6] },
}, { blade: clearLeaflet, extra: lampshaft })

kin1('Windmill Palm', {
  name: 'Peltpalms', nouns: ['pelt', 'hand', 'fur', 'grasp', 'mane'],
  about: 'A small, hardy fan palm whose thin trunk is wrapped in coarse brown fibre, dead fans hanging below a neat head of pleated fans. Further gone, the fibre grows into a pelt of long soft hairs lit at their ends, and the fans part into hands of long fingers that curl at the tips and feel the air.',
  genes: { restless: [0.8, 1.6], shy: [0.5, 1.5], breath: [0.2, 0.6] },
}, { blade: fingerFan, extra: pelt })
