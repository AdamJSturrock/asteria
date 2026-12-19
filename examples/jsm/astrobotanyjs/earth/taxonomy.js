// Plain-English map of what grows on Earth, as people know it, two or three levels deep,
// followed by the six alien-only ideas that have no direct cousin on Earth.
// Every subtype carries an id, name, one-line description and well-known examples.

const sub = (id, name, description, examples, extra = {}) => ({
  id, name, description, examples, ...extra,
})

/** Earth groups: every everyday kind of plant, fungus, seaweed, coral and crop people ask for by name. */
export const EARTH_GROUPS = [
  {
    id: 'trees', name: 'Trees', short: 'Trees', kind: 'earth', gapBucket: 'gaps-flora', thumb: 'oak',
    description: 'Tall woody giants holding crowns aloft, from northern conifers and woodland oaks to palms, baobabs and mangroves.',
    keywords: ['tree', 'trees', 'wood', 'forest', 'canopy', 'timber', 'woodland', 'trunk'],
    subtypes: [
      sub('conifers', 'Conifers', 'Cone-bearing trees with needles or scale leaves, mostly evergreen.', ['Scots pine', 'Blue spruce', 'Coast redwood', 'Monkey puzzle'], {
        keywords: ['conifer', 'evergreen', 'pine', 'spruce', 'fir', 'cedar', 'cypress', 'redwood', 'larch', 'yew'],
        children: [
          sub('pines-spruces-firs', 'Pines, spruces and firs', 'Needle-leaved conifers with woody cones, from tapered mountain spires to gnarled alpine pines.', ['Scots pine', 'Blue spruce', 'Douglas fir', 'Bristlecone pine'], { keywords: ['pine', 'spruce', 'fir', 'needle', 'taiga'] }),
          sub('cedars', 'Cedars', 'Wide-tiered conifers with tufted needles and upright barrel-shaped cones.', ['Atlas cedar', 'Deodar cedar', 'Cedar of Lebanon'], { keywords: ['cedar', 'deodar'] }),
          sub('cypresses-redwoods', 'Cypresses and redwoods', 'Scale-leaved spires, wind-sculpted coastal cypresses, swamp cypresses and giant redwoods.', ['Italian cypress', 'Coast redwood', 'Monterey cypress', 'Bald cypress'], { keywords: ['cypress', 'redwood', 'sequoia', 'swamp cypress'] }),
          sub('araucarias-kauris', 'Monkey puzzles and kauris', 'Ancient southern conifers with armoured scale leaves, symmetrical whorls or massive resinous columns.', ['Monkey puzzle', 'Norfolk Island pine', 'Kauri', 'Paraná pine'], { keywords: ['monkey puzzle', 'araucaria', 'kauri', 'norfolk'] }),
          sub('larches', 'Larches', 'Deciduous conifers whose soft needle tufts turn gold and shed each autumn.', ['European larch', 'Tamarack', 'Japanese larch'], { keywords: ['larch', 'tamarack'] }),
          sub('yews-junipers', 'Yews and junipers', 'Dark, slow-growing conifers bearing fleshy berry-like cones instead of dry woody scales.', ['English yew', 'Common juniper', 'Rimu', 'Plum pine'], { keywords: ['yew', 'juniper', 'podocarp', 'aril'] }),
        ],
      }),
      sub('broadleaves', 'Broadleaves', 'Leafy hardwood trees with wide crowns, from temperate oaks and birches to tropical giants.', ['English oak', 'Silver birch', 'Japanese maple', 'Weeping willow'], {
        keywords: ['broadleaf', 'deciduous', 'hardwood', 'oak', 'birch', 'maple', 'willow', 'beech', 'eucalyptus', 'acacia', 'banyan', 'fig'],
        children: [
          sub('oaks-beeches', 'Oaks, beeches and chestnuts', 'Sturdy woodland trees with lobed or pleated leaves, acorns, beechnuts and woody husks.', ['English oak', 'Cork oak', 'European beech', 'Northern red oak'], { keywords: ['oak', 'beech', 'acorn', 'chestnut', 'ironwood'] }),
          sub('birches-alders-poplars', 'Birches, alders and aspens', 'Slender northern trees with papery or fluted bark, dangling catkins and trembling leaves.', ['Silver birch', 'Quaking aspen', 'Lombardy poplar', 'Black alder', 'Hornbeam'], { keywords: ['birch', 'alder', 'aspen', 'poplar', 'hornbeam', 'hazel', 'catkin'] }),
          sub('maples-sycamores-ashes', 'Maples, sycamores and ashes', 'Broad deciduous trees known for autumn foliage, peeling bark and helicopter winged seeds.', ['Japanese maple', 'Sugar maple', 'American sycamore', 'Golden ash', 'Sweetgum'], { keywords: ['maple', 'sycamore', 'plane', 'ash', 'sweetgum', 'samara'] }),
          sub('willows-weepers', 'Willows and weeping trees', 'Graceful trees draping long curtains of slender shoots nearly to the ground or water.', ['Weeping willow', 'Crack willow', 'Ghaf tree'], { keywords: ['willow', 'weeping', 'weeper'] }),
          sub('eucalypts-gums', 'Eucalypts and gum trees', 'Aromatic evergreen trees with peeling ribbon bark and brush-like clusters of stamens.', ['Snow gum', 'Rainbow eucalyptus', 'River red gum', 'Pōhutukawa'], { keywords: ['eucalyptus', 'eucalypt', 'gum', 'pohutukawa'] }),
          sub('acacias-savanna-trees', 'Acacias and savanna trees', 'Flat-topped, often thorny trees with feathery foliage casting wide shade across dry plains.', ['Umbrella thorn acacia', 'Fever tree', 'Golden wattle', 'Desert ironwood', 'Guanacaste'], { keywords: ['acacia', 'savanna', 'wattle', 'thorn tree', 'palo verde', 'marula', 'argan'] }),
          sub('banyans-figs', 'Banyans and strangler figs', 'Spreading tropical figs that drop aerial roots from their limbs to grow into halls of pillars.', ['Indian banyan', 'Moreton Bay fig', 'Strangler fig'], { keywords: ['banyan', 'strangler fig', 'fig tree', 'aerial root'] }),
          sub('rainforest-emergents', 'Rainforest giants and buttress trees', 'Towering tropical canopy trees anchored by giant plank buttresses and high flat crowns.', ['Kapok', 'Tualang', 'Brazil nut tree', 'Dipterocarp'], { keywords: ['kapok', 'tualang', 'rainforest', 'buttress', 'emergent'] }),
          sub('flowering-trees', 'Flowering and blossom trees', 'Trees that erupt in clouds of blossom, hanging bells, chalices or fiery plumes.', ['Cherry blossom', 'Southern magnolia', 'Jacaranda', 'Royal poinciana', 'Persian silk tree'], { keywords: ['cherry', 'magnolia', 'jacaranda', 'redbud', 'tulip tree', 'poinciana', 'blossom tree', 'silk tree'] }),
          sub('fruit-nut-trees', 'Orchard, fruit and nut trees', 'Trees cultivated and wild-harvested for apples, citrus, olives, cacao, nuts and pods.', ['Apple tree', 'Sweet orange', 'Mediterranean olive', 'Cacao', 'Jackfruit'], { keywords: ['orchard', 'apple', 'orange', 'citrus', 'olive', 'cacao', 'jackfruit', 'sea grape'] }),
          sub('alpine-krummholz', 'Wind-twisted mountain trees', 'Low, gnarled treeline trees with peeling papery bark and sculpted limbs shaped by snow and gales.', ['Andean polylepis', 'Mountain birch', 'Lenga beech', 'Bristlecone pine'], { keywords: ['alpine', 'krummholz', 'polylepis', 'treeline', 'gnarled'] }),
        ],
      }),
      sub('palms', 'Palms', 'Ringed, usually unbranched trunks topped by fountains of feather or pleated fan fronds.', ['Coconut palm', 'Date palm', 'Bismarck palm', 'Açaí palm'], {
        keywords: ['palm', 'palms', 'frond', 'coconut', 'date', 'palmetto'],
        children: [
          sub('feather-palms', 'Feather palms', 'Palms crowned with long arching pinnate fronds arranged like giant feathers.', ['Coconut palm', 'Date palm', 'Cuban royal palm', 'Açaí palm', 'Chilean wine palm'], { keywords: ['coconut', 'date', 'royal palm', 'acai', 'wine palm'] }),
          sub('fan-palms', 'Fan palms and traveller’s palms', 'Palms and palm-like trees carrying pleated circular fans or flat two-ranked paddle crowns.', ['Bismarck palm', 'Windmill palm', 'California fan palm', 'Doum palm', 'Traveller’s tree'], { keywords: ['fan palm', 'bismarck', 'windmill palm', 'doum', 'traveller', 'palmetto'] }),
        ],
      }),
      sub('tree-ferns', 'Tree ferns', 'Fibrous trunked ferns crowned with shuttlecocks of lacy fronds and coiled fiddleheads.', ['Tasmanian tree fern', 'Silver tree fern', 'Cyathea'], { keywords: ['tree fern', 'cyathea', 'koru', 'dicksonia'] }),
      sub('cycads', 'Cycads', 'Ancient palm-like plants with stout armoured trunks, stiff pinnate crowns and giant central cones.', ['Sago palm', 'Queen sago', 'Zamia', 'Encephalartos'], { keywords: ['cycad', 'sago palm'] }),
      sub('baobabs-bottle-trees', 'Baobabs and bottle trees', 'Swollen, water-storing trunks tapering to short twisted crowns on dry plains.', ['African baobab', 'Grandidier’s baobab', 'Queensland bottle tree', 'Silk floss tree'], { keywords: ['baobab', 'bottle tree', 'silk floss'] }),
      sub('mangroves', 'Mangroves and stilt trees', 'Coastal and swamp trees perched above mud and tide on arching networks of stilt roots.', ['Red mangrove', 'Loop-root mangrove', 'Screw pine'], { keywords: ['mangrove', 'stilt', 'screw pine', 'pandanus'] }),
      sub('desert-rosette-trees', 'Dragon, Joshua and quiver trees', 'Forking arid-land trees carrying spiky rosettes of swords or succulent blades at every arm tip.', ['Dragon’s blood tree', 'Joshua tree', 'Quiver tree', 'Cabbage tree'], { keywords: ['dragon tree', 'joshua', 'quiver', 'cabbage tree', 'yucca tree'] }),
      sub('ginkgos-ancient-trees', 'Ginkgos and living-fossil trees', 'Ancient tree lineages with fan leaves or coal-age scale trunks predating modern flowers.', ['Ginkgo', 'Giant clubmoss (Lepidodendron)', 'Wheel tree'], { keywords: ['ginkgo', 'maidenhair tree', 'living fossil', 'wheel tree'] }),
    ],
  },
  {
    id: 'shrubs', name: 'Shrubs', short: 'Shrubs', kind: 'earth', gapBucket: 'gaps-flora', thumb: 'emberbush',
    description: 'Multi-stemmed woody bushes, thorny thickets, clipped hedges and wind-beaten alpine cushions.',
    keywords: ['shrub', 'shrubs', 'bush', 'bushes', 'thicket', 'scrub', 'hedge', 'bramble'],
    subtypes: [
      sub('berry-heath-shrubs', 'Heathers and berry shrubs', 'Low woody bushes crowded with tiny blossoms and clusters of glossy berries.', ['Heather', 'Bilberry', 'Holly', 'Winter’s bark'], { keywords: ['heather', 'heath', 'berry bush', 'holly'] }),
      sub('flowering-shrubs', 'Flowering shrubs', 'Woody bushes carrying showy globes, plumes, brushes or cascades of blossom.', ['Hydrangea', 'Broom', 'Rhododendron', 'Smoke bush', 'Bottlebrush', 'Mimosa'], { keywords: ['hydrangea', 'rhododendron', 'broom', 'mimosa', 'smoke bush', 'bottlebrush'] }),
      sub('thorny-brambles', 'Brambles and thorny bushes', 'Tangled woody thickets armed with curved prickles, hooks and stout spines.', ['Blackberry bramble', 'Blackthorn', 'Acacia scrub', 'Crown of thorns'], { keywords: ['bramble', 'thorn', 'blackthorn', 'briar', 'prickly'] }),
      sub('rose-bushes', 'Wild rose bushes', 'Prickly arching bushes covered in cupped layered flowers and bright orange-red rosehips.', ['Dog rose', 'Rugosa rose', 'Sweetbriar', 'Wild rambler'], { keywords: ['rose bush', 'rosehip', 'wild rose', 'briar rose'] }),
      sub('camellias-gardenias', 'Camellias and waxy woodland shrubs', 'Glossy evergreen bushes with dense, symmetrically layered wax-like blossoms.', ['Camellia', 'Gardenia', 'Daphne', 'Osmanthus'], { keywords: ['camellia', 'gardenia', 'azalea', 'daphne'] }),
      sub('hedges-topiary', 'Hedges and clipped bushes', 'Dense, small-leaved evergreen shrubs that knit together into solid living walls.', ['Boxwood', 'Privet', 'Yew hedge', 'Laurel hedge'], { keywords: ['hedge', 'topiary', 'boxwood', 'privet', 'box'] }),
      sub('cushion-scrub', 'Cushion plants and alpine scrub', 'Tight, rock-hugging woody domes built to shrug off fierce mountain winds.', ['Yareta', 'Vegetable sheep', 'Azorella', 'Alpine cushion'], { keywords: ['cushion', 'yareta', 'alpine scrub'] }),
      sub('architectural-shrubs', 'Staghorn, ribbon and stick bushes', 'Distinctive shrubs with velvet-forked branches, flat ribbon stems or leafless green sticks.', ['Staghorn sumac', 'Pencil tree', 'Winged spindle', 'Tapeworm plant', 'Sensitive plant'], { keywords: ['sumac', 'pencil bush', 'spindle', 'sensitive plant'] }),
      sub('broadleaf-foliage-bushes', 'Giant-leaf and shade foliage', 'Clumping understorey plants grown for colossal umbrella leaves or bold painted blades.', ['Gunnera (giant rhubarb)', 'Hosta', 'Caladium', 'Elephant ear'], { keywords: ['gunnera', 'hosta', 'caladium', 'elephant ear', 'giant leaf'] }),
    ],
  },
  {
    id: 'flowers', name: 'Flowers', short: 'Flowers', kind: 'earth', gapBucket: 'gaps-flora', thumb: 'starbloom',
    description: 'Blooms sorted by the shapes people recognise on sight: daisies, roses, lilies, orchids, bells, trumpets, spikes and pompoms.',
    keywords: ['flower', 'flowers', 'bloom', 'blooms', 'blossom', 'petal', 'wildflower', 'floral'],
    subtypes: [
      sub('daisies', 'Daisies and sunflowers', 'Radiating ray petals surrounding a tight spiralled disc of tiny central florets.', ['Oxeye daisy', 'Sunflower', 'Aster', 'Marigold', 'Thistle'], { keywords: ['daisy', 'daisies', 'sunflower', 'aster', 'marigold', 'thistle', 'chrysanthemum'] }),
      sub('roses', 'Roses and peonies', 'Cupped, multi-layered blooms built from concentric spirals of overlapping soft petals.', ['Garden rose', 'Wild rose', 'Peony', 'Ranunculus'], { keywords: ['rose', 'roses', 'peony', 'ranunculus', 'carnation'] }),
      sub('lilies', 'Lilies and star flowers', 'Open star-shaped or reflexed blooms with prominent projecting stamens and bold patterns.', ['Tiger lily', 'Passion flower', 'Clematis', 'Periwinkle', 'Gentian'], { keywords: ['lily', 'lilies', 'passion flower', 'clematis', 'star flower', 'gentian', 'periwinkle'] }),
      sub('orchids', 'Orchids', 'Bilateral, mask-like flowers with a sculpted landing lip and insect-mimicking shapes.', ['Moth orchid', 'Lady’s slipper', 'Spider orchid', 'Ghost orchid'], { keywords: ['orchid', 'orchids'] }),
      sub('tulips', 'Tulips and cup blooms', 'Clean, upright chalices of bold cupped petals held on smooth stalks.', ['Garden tulip', 'Crocus', 'Magnolia cup', 'Tulip tree bloom'], { keywords: ['tulip', 'tulips', 'crocus', 'chalice'] }),
      sub('poppies', 'Poppies, columbines and cranesbills', 'Delicate silken bowls and five-petal wildflower saucers around a central seed pod.', ['Field poppy', 'Opium poppy', 'Columbine', 'Meadow cranesbill'], { keywords: ['poppy', 'poppies', 'columbine', 'cranesbill', 'geranium', 'buttercup'] }),
      sub('peas', 'Pea and butterfly flowers', 'Asymmetric keel-and-wing blossoms typical of sweet peas, lupins, redbuds and golden chains.', ['Sweet pea', 'Lupin', 'Golden chain', 'Redbud', 'Clover'], { keywords: ['pea flower', 'sweet pea', 'lupin', 'wisteria', 'laburnum', 'legume'] }),
      sub('irises', 'Irises and sword blooms', 'Three upright standards and three drooping falls rising from flat fans of sword leaves.', ['Bearded iris', 'Yellow flag iris', 'Gladiolus', 'Freesia'], { keywords: ['iris', 'irises', 'gladiolus', 'freesia'] }),
      sub('bell-flowers', 'Bell flowers and hanging blooms', 'Nodding lanterns, bells and pendant blooms strung along arching stems.', ['Fuchsia', 'Bluebell', 'Harebell', 'Bleeding heart', 'Jacaranda bell'], { keywords: ['bell', 'bellflower', 'fuchsia', 'bluebell', 'campanula', 'bleeding heart'] }),
      sub('trumpets', 'Trumpets and funnels', 'Long flared tubes and hanging horns shaped for moths and hummingbirds.', ['Angel’s trumpet', 'Datura', 'Golden trumpet', 'Dutchman’s pipe', 'Honeysuckle'], { keywords: ['trumpet', 'funnel', 'datura', 'brugmansia', 'morning glory', 'honeysuckle'] }),
      sub('umbels', 'Umbels and lace plates', 'Umbrella-like spokes of tiny florets opening in broad flat filigree heads.', ['Queen Anne’s lace', 'Giant hogweed', 'Cow parsley', 'Yarrow'], { keywords: ['umbel', 'hogweed', 'queen anne', 'yarrow', 'lace flower'] }),
      sub('spikes', 'Flower spikes and towers', 'Tall vertical spires stacked with tiered buds and blooms opening from bottom to top.', ['Foxglove', 'Delphinium', 'Lupin', 'Teasel', 'Forget-me-not'], { keywords: ['spike', 'foxglove', 'delphinium', 'snapdragon', 'teasel', 'borage', 'forget-me-not'] }),
      sub('pompoms', 'Pompoms and globe heads', 'Spherical heads of tightly packed florets, starbursts or fluffy seed clocks.', ['Allium', 'Dandelion clock', 'Sea holly', 'Hydrangea ball', 'Globe thistle'], { keywords: ['pompom', 'allium', 'dandelion', 'sea holly', 'globe flower'] }),
      sub('proteas-bromeliads', 'Proteas, torches and birds of paradise', 'Sculptural crowns of colourful bracts, bird-like crests and upright fiery torches.', ['King protea', 'Bird of paradise', 'Heliconia', 'Bromeliad', 'Kangaroo paw'], { keywords: ['protea', 'bird of paradise', 'heliconia', 'bromeliad', 'kangaroo paw', 'banksia'] }),
      sub('arums-spaths', 'Arums and hooded flowers', 'A single sculpted hood curling round a central finger-like flower spike.', ['Calla lily', 'Jack-in-the-pulpit', 'Peace lily', 'Titan arum'], { keywords: ['arum', 'calla', 'peace lily', 'spathe', 'anthurium'] }),
      sub('carrion-flowers', 'Carrion and corpse flowers', 'Fleshy, mottled stars and giant bowls that mimic carrion to draw flies.', ['Rafflesia', 'Stapelia starfish flower', 'Corpse flower', 'Bat flower'], { keywords: ['carrion', 'rafflesia', 'corpse flower', 'stapelia', 'bat flower'] }),
      sub('lantern-pod-flowers', 'Paper-lantern flowers', 'Blooms whose calyx inflates into a papery glowing cage around the ripening seed.', ['Chinese lantern', 'Bladder campion', 'Love-in-a-mist', 'Physalis'], { keywords: ['lantern flower', 'chinese lantern', 'campion', 'milkweed'] }),
      sub('violets-pansies', 'Violets and pansies', 'Flat, velvet-faced five-petal flowers with overlapping lower cheeks and dark nectar guides.', ['Sweet violet', 'Garden pansy', 'Viola', 'Johnny-jump-up'], { keywords: ['violet', 'pansy', 'viola'] }),
      sub('hibiscus-mallows', 'Hibiscus and mallows', 'Wide silky funnels with a single long pollen-dusted central column.', ['Tropical hibiscus', 'Hollyhock', 'Rose mallow', 'Tree mallow'], { keywords: ['hibiscus', 'mallow', 'hollyhock'] }),
      sub('daffodils-snowdrops', 'Daffodils and snowdrops', 'Spring bulb flowers carrying nodding white drops or trumpet-crowned cups.', ['Daffodil', 'Narcissus', 'Snowdrop', 'Amaryllis'], { keywords: ['daffodil', 'narcissus', 'snowdrop', 'amaryllis', 'bulb flower'] }),
    ],
  },
  {
    id: 'grasses', name: 'Grasses and reeds', short: 'Grasses', kind: 'earth', gapBucket: 'gaps-flora', thumb: 'glassgrass',
    description: 'Swaying blades, plume grasses, wetland reeds, segmented horsetails and towering bamboo canes.',
    keywords: ['grass', 'grasses', 'reed', 'reeds', 'sedge', 'rush', 'bamboo', 'horsetail', 'turf', 'meadow', 'lawn'],
    subtypes: [
      sub('meadow-grasses', 'Meadow and ornamental grasses', 'Tufted narrow blades crowned with waving plumes, comb spikes and quaking tassels.', ['Quaking grass', 'Grama grass', 'Fescue', 'Ryegrass', 'Ribbon grass'], { keywords: ['meadow grass', 'quaking grass', 'fescue', 'grama'] }),
      sub('plume-saw-grasses', 'Pampas and sawgrass', 'Tall arching fountains of silky plumes or finely serrated cutting blades.', ['Pampas grass', 'Sawgrass', 'Porcupine grass'], { keywords: ['pampas', 'sawgrass', 'porcupine grass', 'plume grass'] }),
      sub('reeds-rushes-sedges', 'Reeds, rushes and cattails', 'Wetland stems topped with velvet cigar heads, umbrella papyrus plumes or corkscrew spirals.', ['Cattail (bulrush)', 'Papyrus', 'Corkscrew rush', 'Sedge'], { keywords: ['reed', 'rush', 'sedge', 'cattail', 'bulrush', 'papyrus'] }),
      sub('bamboos', 'Bamboos', 'Tall, hollow, jointed woody canes rising in rustling groves.', ['Moso bamboo', 'Giant timber bamboo', 'Black bamboo'], { keywords: ['bamboo', 'cane'] }),
      sub('horsetails', 'Horsetails', 'Ancient segmented hollow stems ringed with whorls of fine green bristles.', ['Field horsetail', 'Giant horsetail', 'Scouring rush'], { keywords: ['horsetail', 'equisetum', 'scouring rush'] }),
      sub('turf-lawns', 'Turf and lawn carpets', 'Dense low mats of springy blades carpeting downs and meadows.', ['Bluegrass turf', 'Fescue sward', 'Short meadow mat'], { keywords: ['turf', 'lawn', 'sward'] }),
      sub('cotton-grasses', 'Cottongrass and bog sedges', 'Tufted peatland sedges crowned with bright white wool-like puffs that bob in the wind.', ['Common cottongrass', 'Hare’s-tail cottongrass', 'Bog sedge'], { keywords: ['cottongrass', 'cotton grass', 'bog sedge'] }),
    ],
  },
  {
    id: 'ferns', name: 'Ferns', short: 'Ferns', kind: 'earth', gapBucket: 'gaps-flora', thumb: 'coilfern',
    description: 'Spore-bearing fronds that uncurl from tight fiddleheads, from woodland bracken to staghorns and clubmosses.',
    keywords: ['fern', 'ferns', 'frond', 'fronds', 'fiddlehead', 'bracken', 'clubmoss', 'crozier'],
    subtypes: [
      sub('woodland-ferns', 'Woodland and fiddlehead ferns', 'Radiating fountains of divided lacy fronds uncurling from spiral croziers.', ['Bracken', 'Maidenhair fern', 'Ostrich fern', 'Lady fern'], { keywords: ['bracken', 'maidenhair', 'ostrich fern', 'fiddlehead', 'woodland fern'] }),
      sub('tongue-ribbon-ferns', 'Hart’s-tongue and strap ferns', 'Undivided, glossy strap-like or wavy ribbon fronds rather than feathery pinnae.', ['Hart’s-tongue fern', 'Bird’s-nest fern', 'Ribbon fern'], { keywords: ['hart’s-tongue', 'harts tongue', 'strap fern', 'bird’s-nest fern'] }),
      sub('staghorn-epiphyte-ferns', 'Staghorn and perching ferns', 'Shield-based ferns clinging high on tree trunks and forking into antler-like fronds.', ['Staghorn fern', 'Elkhorn fern', 'Polypody'], { keywords: ['staghorn', 'elkhorn', 'epiphyte fern'] }),
      sub('floating-water-ferns', 'Floating ferns', 'Tiny velvet-leaved ferns drifting in carpets across quiet ponds and backwaters.', ['Azolla (fairy moss)', 'Salvinia', 'Water spangles'], { keywords: ['azolla', 'salvinia', 'floating fern', 'water fern'] }),
      sub('clubmosses', 'Clubmosses and resurrection plants', 'Scale-leaved ancient fern allies, from forest-floor runners to desert curl-balls and coal-age giants.', ['Stag’s-horn clubmoss', 'Rose of Jericho', 'Giant clubmoss', 'Spikemoss'], { keywords: ['clubmoss', 'selaginella', 'resurrection plant', 'lycopod'] }),
      sub('filmy-climbing-ferns', 'Filmy and climbing ferns', 'Paper-thin translucent waterfall ferns and twining vine-like ferns with lacy pinnae.', ['Killarney filmy fern', 'Japanese climbing fern', 'Old World climbing fern'], { keywords: ['filmy fern', 'climbing fern', 'lygodium'] }),
      sub('whisk-adders-tongue-ferns', 'Whisk and adder’s-tongue ferns', 'Rootless forked green broomstick stems and single-leaf ferns holding spore spikes.', ['Whisk fern (Psilotum)', 'Adder’s-tongue fern', 'Moonwort'], { keywords: ['whisk fern', 'adder’s-tongue', 'moonwort', 'psilotum'] }),
    ],
  },
  {
    id: 'mosses', name: 'Mosses and liverworts', short: 'Mosses', kind: 'earth', gapBucket: 'gaps-flora', thumb: 'cushionmoss',
    description: 'Velvety cushions, hanging mist-drapes, wet-rock liverworts and water-holding bog carpets.',
    keywords: ['moss', 'mosses', 'liverwort', 'liverworts', 'hornwort', 'bryophyte', 'peat', 'sphagnum', 'spanish moss'],
    subtypes: [
      sub('cushion-carpet-mosses', 'Cushion and carpet mosses', 'Velvety green pillows and sprawling forest carpets topped with tiny stalked spore capsules.', ['Pincushion moss', 'Haircap moss', 'Feather moss', 'Knight’s plume'], { keywords: ['cushion moss', 'haircap', 'feather moss', 'carpet moss'] }),
      sub('hanging-mosses', 'Hanging mosses and mist drapes', 'Curtains of pale curling strands draped from boughs to comb moisture from the air.', ['Spanish moss', 'Old man’s beard', 'Cloud-forest hanging moss'], { keywords: ['spanish moss', 'hanging moss', 'old man’s beard', 'beard moss'] }),
      sub('liverworts', 'Liverworts', 'Flat, lobed green ribbons hugging damp stone and raising tiny umbrella spore heads.', ['Umbrella liverwort', 'Crescent-cup liverwort', 'Leafy liverwort'], { keywords: ['liverwort', 'marchantia', 'umbrella liverwort'] }),
      sub('peat-sphagnum-mosses', 'Peat and sphagnum mosses', 'Spongy, star-tipped bog mosses that hold twenty times their weight in water and build peatlands.', ['Sphagnum moss', 'Red bog moss', 'Peat moss'], { keywords: ['sphagnum', 'peat moss', 'bog moss'] }),
      sub('land-hornworts', 'Land hornworts', 'Flat dark-green rosettes bristling with slender upright spore horns on damp earth.', ['Field hornwort', 'Anthoceros', 'Smooth hornwort'], { keywords: ['hornwort', 'anthoceros'] }),
    ],
  },
  {
    id: 'fungi', name: 'Mushrooms and fungi', short: 'Mushrooms', kind: 'earth', gapBucket: 'gaps-fungi', thumb: 'gillcap',
    description: 'Every kind of mushroom and fungus on Earth: gilled caps, boletes, chanterelles, morels, puffballs, brackets, jellies, lichens and slime moulds.',
    keywords: ['mushroom', 'mushrooms', 'fungus', 'fungi', 'toadstool', 'toadstools', 'shroom', 'spore', 'mycelium', 'lichen', 'slime mould', 'slime mold'],
    subtypes: [
      sub('gilled-mushrooms', 'Gilled mushrooms', 'Classic capped toadstools carrying radiating gills underneath the umbrella.', ['Fly agaric', 'Button mushroom', 'Honey fungus', 'Mycena', 'Fairy ring'], { keywords: ['gilled', 'toadstool', 'agaric', 'honey fungus', 'button mushroom', 'shiitake'] }),
      sub('boletes', 'Boletes', 'Plump capped mushrooms with a spongy cushion of tiny pores underneath instead of gills.', ['Porcini (penny bun)', 'King bolete', 'Birch bolete', 'Slippery Jack'], { keywords: ['bolete', 'porcini', 'cep', 'penny bun', 'sponge cap'] }),
      sub('chanterelles', 'Chanterelles and trumpets', 'Flared golden funnels and dark horns lined with blunt branching ridges running down the stem.', ['Golden chanterelle', 'Black trumpet', 'Horn of plenty', 'Winter chanterelle'], { keywords: ['chanterelle', 'black trumpet', 'horn of plenty', 'funnel'] }),
      sub('parasol-mushrooms', 'Parasol mushrooms', 'Tall, slender-stemmed mushrooms holding wide scaly or translucent umbrellas high above the floor.', ['Parasol mushroom', 'Shaggy parasol', 'Veiled parasol'], { keywords: ['parasol', 'lepiota', 'macrolepiota'] }),
      sub('ink-caps', 'Ink caps', 'Bullet-shaped caps whose gills melt into dripping black ink as they shed spores.', ['Shaggy ink cap (lawyer’s wig)', 'Common ink cap', 'Fairy inkcap'], { keywords: ['ink cap', 'inkcap', 'coprinus', 'shaggy mane'] }),
      sub('oyster-mushrooms', 'Oyster mushrooms', 'Tiered, shell-shaped clusters of soft gilled fans growing sideways out of dead timber.', ['Pearl oyster', 'King oyster', 'Blue oyster', 'Pink oyster'], { keywords: ['oyster', 'oyster mushroom', 'pleurotus'] }),
      sub('puffballs', 'Puffballs', 'Round spore-filled globes that puff clouds of dust from a burst pore when rain strikes.', ['Giant puffball', 'Common puffball', 'Gem-studded puffball'], { keywords: ['puffball', 'lycoperdon', 'calvatia'] }),
      sub('earthstars', 'Earthstars', 'Spore sacs sitting inside an outer skin that splits and curls back into a pointed star.', ['Collared earthstar', 'Barometer earthstar', 'Arched earthstar'], { keywords: ['earthstar', 'geastrum'] }),
      sub('stinkhorns', 'Stinkhorns and cage fungi', 'Latticed cages, red octopus fingers and veiled towers hatching from eggs to lure flies.', ['Common stinkhorn', 'Red cage fungus', 'Devil’s fingers', 'Veiled lady'], { keywords: ['stinkhorn', 'cage fungus', 'devil’s fingers', 'clathrus', 'phallus'] }),
      sub('morels', 'Morels', 'Spring mushrooms crowned with deeply pitted, honeycomb-like conical caps on hollow stems.', ['Yellow morel', 'Black morel', 'Half-free morel'], { keywords: ['morel', 'morchella', 'honeycomb mushroom'] }),
      sub('truffles', 'Truffles', 'Warty, aromatic underground fruiting tubers nestled among tree roots.', ['Black Périgord truffle', 'White Alba truffle', 'Summer truffle'], { keywords: ['truffle', 'tuber'] }),
      sub('cup-fungi', 'Cup fungi', 'Bright bowls, goblets and saucers that fling spores upward from their smooth inner lining.', ['Scarlet elf cup', 'Orange peel fungus', 'Green elfcup'], { keywords: ['cup fungus', 'elf cup', 'peziza', 'disc fungus'] }),
      sub('birds-nest-fungi', 'Bird’s nest fungi', 'Miniature splash cups cradling tiny lens-like spore eggs launched out by falling raindrops.', ['Fluted bird’s nest', 'Common bird’s nest', 'Splash cup'], { keywords: ['bird’s nest', 'birds nest', 'nidularia', 'cyathus'] }),
      sub('jelly-fungi', 'Jelly fungi', 'Wobbly, translucent lobes, ears and brain-like folds that swell up after rain.', ['Wood ear', 'Witch’s butter', 'Snow fungus', 'Amber jelly roll'], { keywords: ['jelly', 'wood ear', 'jelly ear', 'witch’s butter', 'tremella'] }),
      sub('coral-fungi', 'Coral fungi', 'Upright antlers, candlesticks and miniature reefs of fleshy branching tips.', ['Crown-tipped coral', 'Golden coral fungus', 'Violet coral', 'Spindle fungus'], { keywords: ['coral fungus', 'ramaria', 'clavaria', 'club fungus'] }),
      sub('tooth-fungi', 'Tooth fungi', 'Shaggy cascades of hanging icicle spines or caps studded beneath with teeth instead of gills.', ['Lion’s mane', 'Bleeding tooth fungus', 'Hedgehog mushroom', 'Bear’s head tooth'], { keywords: ['tooth fungus', 'lion’s mane', 'lions mane', 'bleeding tooth', 'hedgehog', 'hydnum'] }),
      sub('brackets', 'Bracket and shelf fungi', 'Tough, woody shelves, hooves and ruffled fans stepping out from trunks and fallen logs.', ['Turkey tail', 'Artist’s conk', 'Chicken of the woods', 'Tinder fungus', 'Reishi'], { keywords: ['bracket', 'shelf', 'polypore', 'conk', 'turkey tail', 'reishi', 'chicken of the woods'] }),
      sub('crust-fungi', 'Crust fungi', 'Thin painted sheets, velvet patches and spreading rinds hugging the underside of dead bark.', ['Bleeding broadleaf crust', 'Cobalt crust', 'False turkey tail', 'Oak curtain crust'], { keywords: ['crust fungus', 'parchment fungus', 'stereum', 'corticium'] }),
      sub('cordyceps-clubs', 'Cordyceps and dead man’s fingers', 'Eerie clubs, fruiting horns and blackened fingers erupting from dead wood, soil or buried pods.', ['Cordyceps', 'Dead man’s fingers', 'Earth tongue', 'Candlesnuff fungus'], { keywords: ['cordyceps', 'dead man’s fingers', 'earth tongue', 'xylaria', 'candlesnuff'] }),
      sub('mycelium-fairy-rings', 'Mycelium webs and fairy rings', 'Glowing thread networks weaving through leaf litter and fruiting rings marching across meadows.', ['Fairy ring champignon', 'Glowing forest mycelium', 'Rhizomorph web'], { keywords: ['mycelium', 'fairy ring', 'hyphae', 'rhizomorph'] }),
      sub('lichens', 'Lichens', 'Symbiotic partnerships of fungus and alga forming leafy scales, tiny cups, crusts and hanging beards.', ['Reindeer lichen', 'Pixie cup lichen', 'Old man’s beard', 'Sunburst lichen', 'Map lichen'], { keywords: ['lichen', 'lichens', 'reindeer moss', 'pixie cup'] }),
      sub('slime-moulds', 'Slime moulds', 'Crawling nets of living protoplasm that gather into swarms of stalked jewel-like spore beads.', ['Dog vomit slime mould', 'Wolf’s milk', 'Chocolate tube slime', 'Physarum'], { keywords: ['slime mould', 'slime mold', 'myxomycete', 'physarum'] }),
      sub('pin-moulds', 'Pin moulds and spore cannons', 'Fuzzy miniature forests of hair-thin translucent stalks tipped with dew-like spore spheres.', ['Pin mould (Phycomyces)', 'Dung cannon (Pilobolus)', 'Bonnet mould'], { keywords: ['pin mould', 'pin mold', 'mould', 'mold', 'pilobolus', 'mucor'] }),
      sub('rusts-smuts', 'Rusts and smut fungi', 'Blistering orange spore horns, swollen corn smuts and cedar-apple gelatinous stars.', ['Cedar-apple rust', 'Corn smut (huitlacoche)', 'Witches’ broom rust'], { keywords: ['rust fungus', 'smut', 'corn smut', 'huitlacoche', 'cedar-apple'] }),
      sub('milkcaps', 'Milkcaps and bleeding gills', 'Stout funnel-capped mushrooms that weep bright latex milk whenever their gills are bruised.', ['Saffron milkcap', 'Indigo milkcap', 'Woolly milkcap'], { keywords: ['milkcap', 'milk cap', 'lactarius', 'russula'] }),
      sub('elfin-saddles', 'Elfin saddles and false morels', 'Fluted saddle-shaped caps and wrinkled brain-lobes perched on deeply ribbed hollow stalks.', ['White elfin saddle', 'Black elfin saddle', 'False morel (Gyromitra)'], { keywords: ['elfin saddle', 'helvella', 'false morel', 'gyromitra'] }),
    ],
  },
  {
    id: 'succulents', name: 'Cacti and succulents', short: 'Cacti and succulents', kind: 'earth', gapBucket: 'gaps-flora', thumb: 'ribcolumn',
    description: 'Water-hoarding desert survivors: ribbed cacti, spiky rosettes, camouflaged living stones and beaded trails.',
    keywords: ['cactus', 'cacti', 'succulent', 'succulents', 'desert', 'agave', 'aloe', 'lithops', 'echeveria', 'prickly pear'],
    subtypes: [
      sub('columnar-cacti', 'Columnar cacti', 'Tall, ribbed desert pillars and candelabra armed with neat rows of spines.', ['Saguaro', 'Organ pipe cactus', 'San Pedro', 'Cardón'], { keywords: ['saguaro', 'columnar', 'organ pipe cactus', 'cactus'] }),
      sub('barrel-globe-cacti', 'Barrel and globe cacti', 'Squat, pleated spheres and armoured domes ringed with heavy spines.', ['Golden barrel cactus', 'Pincushion cactus', 'Star cactus', 'Peyote'], { keywords: ['barrel cactus', 'globe cactus', 'pincushion'] }),
      sub('night-climbing-cacti', 'Night-blooming cacti', 'Coiling, sprawling and tree-clinging cacti that open huge fleeting flowers after dark.', ['Queen of the night', 'Dragon fruit cactus', 'Orchid cactus'], { keywords: ['night-blooming', 'cereus', 'dragon fruit', 'epiphyllum'] }),
      sub('prickly-pears', 'Prickly pears and paddle cacti', 'Stacked, jointed flat green pads studded with barbed spine clusters and bright fruit.', ['Prickly pear (Opuntia)', 'Bunny ears cactus', 'Cholla'], { keywords: ['prickly pear', 'opuntia', 'paddle cactus', 'cholla', 'nopal'] }),
      sub('rosette-succulents', 'Agaves, aloes and rosette succulents', 'Spiralling rosettes of thick water-storing blades, from tiny stonecrops to giant century plants.', ['Agave', 'Aloe vera', 'Echeveria', 'Haworthia', 'Stonecrop', 'Sempervivum'], { keywords: ['agave', 'aloe', 'echeveria', 'haworthia', 'stonecrop', 'sedum', 'rosette'] }),
      sub('living-stones', 'Living stones and pebble plants', 'Camouflaged fleshy twin-leaves split down the middle like cracked desert pebbles.', ['Lithops', 'Split rock', 'Baby toes', 'Conophytum'], { keywords: ['lithops', 'living stone', 'pebble plant', 'mesemb'] }),
      sub('trailing-bead-succulents', 'String-of-pearls and trailing succulents', 'Cascading stems threaded with plump spherical or teardrop water-storing leaves.', ['String of pearls', 'Burro’s tail', 'String of bananas', 'String of hearts'], { keywords: ['string of pearls', 'burro’s tail', 'trailing succulent', 'bead'] }),
      sub('jade-caudex-succulents', 'Jade plants and caudex succulents', 'Miniature tree succulents with thick rubbery limbs or bulbous desert water-trunks.', ['Jade plant (Crassula)', 'Desert rose (Adenium)', 'Elephant’s foot', 'Pachypodium'], { keywords: ['jade plant', 'crassula', 'caudex', 'desert rose', 'adenium'] }),
      sub('welwitschia-desert-straps', 'Welwitschia and desert straps', 'Ancient desert survivors growing just two endlessly lengthening, wind-shredded ribbon leaves.', ['Welwitschia mirabilis'], { keywords: ['welwitschia', 'desert strap'] }),
    ],
  },
  {
    id: 'carnivores', name: 'Carnivorous plants', short: 'Carnivores', kind: 'earth', gapBucket: 'gaps-flora', thumb: 'pitcher',
    description: 'Meat-eating plants that trap, glue, snap or vacuum prey in nutrient-poor bogs and reefs.',
    keywords: ['carnivore', 'carnivores', 'carnivorous', 'pitcher', 'flytrap', 'sundew', 'bladderwort', 'butterwort', 'trap', 'insectivorous'],
    subtypes: [
      sub('pitcher-plants', 'Pitcher plants', 'Slippery fluid-filled jugs and hooded cobra tubes that drown and digest prey.', ['Tropical pitcher (Nepenthes)', 'Trumpet pitcher (Sarracenia)', 'Cobra lily', 'Australian pitcher'], { keywords: ['pitcher', 'nepenthes', 'sarracenia', 'cobra lily'] }),
      sub('snap-traps', 'Venus flytraps and snap traps', 'Hinged, tooth-fringed jaw leaves that slam shut in a fraction of a second.', ['Venus flytrap', 'Waterwheel plant'], { keywords: ['flytrap', 'venus flytrap', 'snap trap', 'dionaea'] }),
      sub('sundews', 'Sundews and sticky traps', 'Tentacled leaves glistening with dewdrops of glue that curl slowly round insects.', ['Round-leaved sundew', 'Cape sundew', 'King sundew', 'Dewy pine'], { keywords: ['sundew', 'drosera', 'sticky trap'] }),
      sub('bladderworts', 'Bladderworts', 'Underwater and bog traps that suck in tiny prey with lightning-fast vacuum bladders.', ['Greater bladderwort', 'Floating bladderwort', 'Utricularia'], { keywords: ['bladderwort', 'utricularia', 'suction trap'] }),
      sub('butterworts', 'Butterworts', 'Flat, greasy rosettes of pale flypaper leaves topped with delicate violet flowers.', ['Common butterwort', 'Mexican butterwort', 'Pinguicula'], { keywords: ['butterwort', 'pinguicula'] }),
      sub('corkscrew-plants', 'Corkscrew plants', 'Rootless bog rosettes hiding spiral Y-shaped lobster-pot traps beneath wet moss.', ['Genlisea (corkscrew plant)'], { keywords: ['corkscrew plant', 'genlisea', 'lobster pot'] }),
    ],
  },
  {
    id: 'climbers', name: 'Climbers and vines', short: 'Climbers', kind: 'earth', gapBucket: 'gaps-flora', thumb: 'wallvine',
    description: 'Ivies, jungle lianas, parasitic thread-vines, ground creepers and tree-perching air plants.',
    keywords: ['climber', 'climbers', 'vine', 'vines', 'liana', 'lianas', 'ivy', 'creeper', 'epiphyte', 'air plant', 'mistletoe', 'dodder'],
    subtypes: [
      sub('ivies-wall-creepers', 'Ivies and wall creepers', 'Clinging evergreen vines that glue themselves to bark and stone with rows of rootlets.', ['English ivy', 'Boston ivy', 'Creeping fig', 'Virginia creeper'], { keywords: ['ivy', 'creeping fig', 'wall vine', 'creeper'] }),
      sub('lianas-jungle-vines', 'Lianas and coiling vines', 'Woody ropes, twining stems and tendril climbers looping through forest canopies.', ['Jungle liana', 'Passion vine', 'Pipevine', 'Clematis', 'Grapevine'], { keywords: ['liana', 'jungle vine', 'tendril', 'pipevine', 'clematis'] }),
      sub('stranglers-parasitic-vines', 'Dodder, mistletoe and stranglers', 'Leafless thread-vines and bush-parasites that tap straight into the sap of a host tree.', ['Dodder', 'Mistletoe', 'Strangler vine'], { keywords: ['dodder', 'mistletoe', 'parasite', 'strangler'] }),
      sub('air-plants-epiphytes', 'Air plants and tree-perchers', 'Soil-free rosettes and mist-combing curtains perched high in tree forks.', ['Tillandsia air plant', 'Tank bromeliad', 'Spanish moss', 'Staghorn fern'], { keywords: ['air plant', 'tillandsia', 'epiphyte', 'bromeliad'] }),
      sub('ground-creepers', 'Ground creepers and runners', 'Prostrate trailing vines, burred runners and rolling desert weeds hugging the earth.', ['Puncture vine', 'Tumbleweed', 'Squash runner', 'Beach morning glory'], { keywords: ['ground creeper', 'puncture vine', 'tumbleweed', 'runner'] }),
      sub('fenestrated-climbers', 'Monstera and split-leaf climbers', 'Bold tropical rainforest vines with glossy split and hole-punched leaves gripping trunks.', ['Monstera deliciosa', 'Swiss cheese vine', 'Pothos', 'Philodendron'], { keywords: ['monstera', 'philodendron', 'pothos', 'swiss cheese', 'split leaf'] }),
    ],
  },
  {
    id: 'water', name: 'Water plants', short: 'Water plants', kind: 'earth', gapBucket: 'gaps-other', thumb: 'mirelotus',
    description: 'Lily pads, underwater pondweeds, swaying marine seagrasses, marsh reeds and drifting plankton blooms.',
    keywords: ['water', 'water plant', 'aquatic', 'pond', 'lake', 'marsh', 'lily pad', 'lotus', 'seagrass', 'duckweed', 'plankton'],
    subtypes: [
      sub('water-lilies-lotuses', 'Water lilies and lotuses', 'Floating round pads and regal layered blooms anchored to pond mud by long flexible stalks.', ['White water lily', 'Sacred lotus', 'Blue lotus'], { keywords: ['water lily', 'lotus', 'lily pad', 'nymphaea'] }),
      sub('underwater-pondweeds', 'Underwater pondweeds and hornworts', 'Submerged feathery stems and whorled foliage swaying gently beneath still freshwater.', ['Hornwort (Ceratophyllum)', 'Water milfoil', 'Elodea', 'Bladderwort'], { keywords: ['pondweed', 'milfoil', 'elodea', 'submerged', 'aquatic hornwort'] }),
      sub('seagrasses', 'Seagrasses and eelgrass', 'Flowering marine grasses forming swaying underwater meadows on sandy seabeds.', ['Eelgrass', 'Tape grass', 'Neptune grass', 'Turtle grass'], { keywords: ['seagrass', 'eelgrass', 'tape grass', 'zostera'] }),
      sub('floating-pond-plants', 'Floating pond ferns and duckweeds', 'Free-drifting velvet mats and tiny surface rosettes on quiet backwaters.', ['Duckweed', 'Azolla floating fern', 'Salvinia'], { keywords: ['duckweed', 'floating plant', 'pond fern'] }),
      sub('marginal-marsh-plants', 'Marsh reeds and waterside plants', 'Emergent wetland plants standing with their feet in shallow water and heads in the air.', ['Cattail', 'Papyrus', 'Yellow flag iris', 'Sweet flag'], { keywords: ['marsh', 'wetland', 'emergent', 'swamp plant'] }),
      sub('plankton-blooms', 'Plankton and glassy blooms', 'Drifting constellations of microscopic diatoms, radiolarians and glowing surface blooms.', ['Diatoms', 'Radiolarians', 'Dinoflagellates', 'Bioluminescent plankton'], { keywords: ['plankton', 'diatom', 'radiolarian', 'algae bloom'] }),
      sub('water-hyacinths', 'Water hyacinths and floating bulbs', 'Drifting water rosettes buoyed by swollen air-filled stalks and crowned with violet spikes.', ['Water hyacinth', 'Water lettuce', 'Frogbit'], { keywords: ['water hyacinth', 'water lettuce', 'frogbit'] }),
      sub('giant-water-platters', 'Giant Victoria lily platters', 'Colossal rimmed floating trays ribbed beneath like cathedral vaults, big enough to hold a child.', ['Victoria amazonica', 'Victoria boliviana', 'Santa Cruz water platter'], { keywords: ['victoria', 'giant water lily', 'lily platter'] }),
    ],
  },
  {
    id: 'seaweeds', name: 'Seaweeds and kelps', short: 'Seaweeds', kind: 'earth', gapBucket: 'gaps-other', thumb: 'kelp',
    description: 'Underwater forests of giant kelp, drifting sargassum rafts, crimson sea laces and tidal rockweeds.',
    keywords: ['seaweed', 'seaweeds', 'kelp', 'kelps', 'algae', 'wrack', 'sargassum', 'nori', 'dulse', 'sea lettuce'],
    subtypes: [
      sub('giant-kelps', 'Giant kelps and oarweeds', 'Towering underwater forests of rubbery stipes, gas-buoyed bulbs and undulating brown ribbons.', ['Giant kelp', 'Bull kelp', 'Sea palm', 'Oarweed', 'Kombu'], { keywords: ['kelp', 'bull kelp', 'oarweed', 'kombu', 'sea palm'] }),
      sub('sargassum-drifters', 'Sargassum and floating seaweeds', 'Free-drifting golden rafts of toothed blades kept afloat by berry-like gas bladders.', ['Sargassum', 'Gulfweed'], { keywords: ['sargassum', 'gulfweed', 'floating seaweed'] }),
      sub('red-seaweeds', 'Red seaweeds and sea laces', 'Delicate crimson laces, feathery fans and translucent ruffled sheets of deeper reefs.', ['Dulse', 'Irish moss', 'Nori (laver)', 'Red sea lace'], { keywords: ['red seaweed', 'dulse', 'nori', 'irish moss', 'laver'] }),
      sub('green-seaweeds', 'Sea lettuce and green seaweeds', 'Translucent emerald sheets, velvet horns and parasol wineglass algae of sunlit tide pools.', ['Sea lettuce (Ulva)', 'Mermaid’s wineglass', 'Velvet horn', 'Gutweed'], { keywords: ['sea lettuce', 'ulva', 'green seaweed', 'acetabularia'] }),
      sub('wracks-rockweeds', 'Bladderwracks and rockweeds', 'Tough, forked leathery ribbons studded with paired air-blisters clinging to intertidal stone.', ['Bladderwrack', 'Knotted wrack', 'Serrated wrack'], { keywords: ['wrack', 'bladderwrack', 'rockweed', 'fucus'] }),
      sub('coralline-algae', 'Coralline and chalky seaweeds', 'Stony pink crusts and jointed calcified tufts that cement tropical reefs together.', ['Coralline crust', 'Coral weed', 'Maerl', 'Halimeda'], { keywords: ['coralline', 'calcified algae', 'halimeda'] }),
    ],
  },
  {
    id: 'corals', name: 'Corals and anemones', short: 'Corals', kind: 'earth', gapBucket: 'gaps-other', thumb: 'staghorn',
    description: 'Animals that grow like gardens: stony reefs, sea fans, anemones, sponges, sea pens and light-farming clams.',
    keywords: ['coral', 'corals', 'anemone', 'anemones', 'reef', 'sponge', 'sea fan', 'sea pen', 'crinoid', 'jellyfish', 'urchin', 'clam'],
    subtypes: [
      sub('branching-corals', 'Staghorn and branching corals', 'Stony antler-like thickets, table canopies and stinging fire-coral colonies.', ['Staghorn coral', 'Elkhorn coral', 'Table coral', 'Fire coral'], { keywords: ['staghorn', 'elkhorn', 'table coral', 'fire coral'] }),
      sub('brain-boulder-corals', 'Brain, dome and bubble corals', 'Rounded stony domes carved with winding valleys or puffed with glowing vesicles.', ['Brain coral', 'Star coral', 'Bubble coral', 'Boulder coral'], { keywords: ['brain coral', 'bubble coral', 'star coral', 'boulder coral'] }),
      sub('plate-lettuce-corals', 'Plate and lettuce corals', 'Tiered whorls, ruffled scrolls and overlapping stone saucers fanning out to catch light.', ['Lettuce coral', 'Chalice coral', 'Plate coral', 'Montipora'], { keywords: ['plate coral', 'lettuce coral', 'chalice coral'] }),
      sub('sea-fans-whips', 'Sea fans, whips and soft corals', 'Flexible lace fans, trailing whips, carnation trees and pulsing underwater bouquets.', ['Gorgonian sea fan', 'Whip coral', 'Carnation coral', 'Pulsing xenia'], { keywords: ['sea fan', 'gorgonian', 'sea whip', 'soft coral', 'xenia'] }),
      sub('organ-pipe-tube-worms', 'Organ-pipe corals and tube worms', 'Clusters of vertical calcified pipes and feathered crowns snapping back into tubes.', ['Organ-pipe coral', 'Christmas tree worm', 'Feather duster worm'], { keywords: ['organ pipe', 'tube worm', 'feather duster'] }),
      sub('sea-anemones', 'Sea anemones', 'Fleshy marine columns crowned with swaying rings of stinging tentacles.', ['Beadlet anemone', 'Giant green anemone', 'Tube anemone'], { keywords: ['anemone', 'sea anemone'] }),
      sub('sponges', 'Sea sponges', 'Porous living chimneys, barrels, vases and intricate glass-lace skeletons filtering currents.', ['Barrel sponge', 'Tube sponge', 'Venus’ flower basket', 'Vase sponge'], { keywords: ['sponge', 'barrel sponge', 'tube sponge', 'glass sponge'] }),
      sub('sea-pens-sea-lilies', 'Sea pens and sea lilies', 'Quill-shaped deep-sea colonies and stalked feathery crinoids rooted in seabed mud.', ['Phosphorescent sea pen', 'Stalked crinoid', 'Feather star'], { keywords: ['sea pen', 'sea lily', 'crinoid', 'feather star'] }),
      sub('stalked-jellies-siphonophores', 'Stalked jellyfish and sea chains', 'Goblet-shaped attached jellyfish and trailing colonial chains of the open sea.', ['Stalked jellyfish', 'Siphonophore', 'Man o’ war'], { keywords: ['jellyfish', 'stalked jellyfish', 'siphonophore'] }),
      sub('reef-shell-crawlers', 'Giant clams, urchins and solar slugs', 'Reef creatures that farm sunlight in ruffled mantles or radiate in spiny star gardens.', ['Giant clam', 'Solar sea slug', 'Sea urchin', 'Sea star', 'Brittle star'], { keywords: ['giant clam', 'sea slug', 'sea urchin', 'starfish', 'sea star', 'brittle star'] }),
      sub('black-corals', 'Black and wire corals', 'Deep-water corkscrew spirals and jet-black thorny plumes clinging to twilight reef walls.', ['Spiral wire coral', 'Black tree coral', 'Whip antipatharian'], { keywords: ['black coral', 'wire coral'] }),
      sub('mushroom-corals-zoanthids', 'Mushroom corals and zoanthids', 'Single free-living ridged stone discs and dense carpets of glowing button polyps.', ['Plate mushroom coral (Fungia)', 'Button polyps (Zoanthus)', 'Disc anemone'], { keywords: ['mushroom coral', 'fungia', 'zoanthid', 'button polyp'] }),
    ],
  },
  {
    id: 'fruit', name: 'Fruit', short: 'Fruit', kind: 'earth', gapBucket: 'gaps-other', thumb: 'orchardball',
    description: 'Orchard apples and oranges, clustered grapes, ground melons, tropical bananas, figs and wild berries.',
    keywords: ['fruit', 'fruits', 'orchard', 'apple', 'orange', 'citrus', 'berry', 'berries', 'grape', 'melon', 'banana', 'fig', 'strawberry', 'pineapple'],
    subtypes: [
      sub('apples-citrus-orchard', 'Apples, pears and citrus', 'Orchard tree fruits: crisp pomes, segmented oranges and beaded finger limes.', ['Apple', 'Pear', 'Sweet orange', 'Lemon', 'Finger lime'], { keywords: ['apple', 'pear', 'orange', 'citrus', 'lemon', 'lime'] }),
      sub('grapes-vine-fruit', 'Grapes, kiwi and vine fruit', 'Hanging bunches and sprawling trellis vines loaded with juicy clustered fruit.', ['Wine grape', 'Sea grape', 'Kiwifruit', 'Passion fruit'], { keywords: ['grape', 'grapes', 'kiwi', 'vine fruit'] }),
      sub('melons-gourds', 'Melons and sweet gourds', 'Heavy ground-sprawling fruits with ribbed rinds, sweet flesh and winding tendrils.', ['Watermelon', 'Cantaloupe', 'Honeydew', 'Pumpkin'], { keywords: ['melon', 'watermelon', 'cantaloupe', 'gourd'] }),
      sub('tropical-tree-fruit', 'Bananas, jackfruit, dates and tropicals', 'Warm-climate fruits hanging in hands, giant trunk-borne pods or palm bunches.', ['Banana', 'Jackfruit', 'Cacao', 'Coconut', 'Date', 'Açaí', 'Marula'], { keywords: ['banana', 'jackfruit', 'cacao', 'coconut', 'date', 'acai', 'marula', 'tropical fruit'] }),
      sub('figs', 'Figs', 'Inverted flower-fruits ripening straight along spreading boughs and pillar-rooted trunks.', ['Common fig', 'Moreton Bay fig', 'Banyan fig'], { keywords: ['fig', 'figs'] }),
      sub('lantern-berries', 'Lantern fruit and wild berries', 'Glossy wild bush berries and papery-husked fruits like Cape gooseberry.', ['Cape gooseberry', 'Bilberry', 'Blackberry', 'Sloe'], { keywords: ['wild berry', 'blackberry', 'gooseberry', 'physalis', 'bilberry'] }),
      sub('strawberries', 'Strawberries and runner berries', 'Low tufted runners carrying red seed-studded domes beneath notched three-part leaves.', ['Wild strawberry', 'Garden strawberry', 'Cloudberry'], { keywords: ['strawberry', 'strawberries', 'cloudberry'] }),
      sub('pineapples', 'Pineapples', 'Spiky ground rosettes hoisting a single fused scaly fruit topped with its own leafy crown.', ['Pineapple', 'Red pineapple'], { keywords: ['pineapple', 'ananas'] }),
      sub('pomegranates', 'Pomegranates and jewel fruits', 'Leathery crowned globes splitting open to reveal chambers packed with jewel-like seeds.', ['Pomegranate', 'Dragon fruit', 'Starfruit'], { keywords: ['pomegranate', 'starfruit', 'jewel fruit'] }),
      sub('berries-currants', 'Blueberries, raspberries and currants', 'Compact fruiting canes and bushes hanging with translucent currant strings or clustered drupelets.', ['Blueberry', 'Raspberry', 'Redcurrant', 'Blackcurrant'], { keywords: ['blueberry', 'raspberry', 'currant', 'redcurrant', 'berry'] }),
    ],
  },
  {
    id: 'vegetables', name: 'Vegetables and tubers', short: 'Vegetables', kind: 'earth', gapBucket: 'gaps-other', thumb: 'rootcrop',
    description: 'Edible roots, fractal brassicas, squashes, rattling bean pods, artichokes, tubers and leafy greens.',
    keywords: ['vegetable', 'vegetables', 'veggie', 'tuber', 'tubers', 'root', 'carrot', 'potato', 'onion', 'cabbage', 'cauliflower', 'pumpkin', 'bean', 'tomato', 'lettuce'],
    subtypes: [
      sub('root-vegetables-bulbs', 'Carrots, beets, radishes and onions', 'Swollen taproots and layered underground bulbs topped with feathery or tubular leaves.', ['Carrot', 'Beetroot', 'Radish', 'Onion', 'Turnip', 'Garlic'], { keywords: ['carrot', 'beet', 'beetroot', 'radish', 'onion', 'turnip', 'garlic', 'root vegetable'] }),
      sub('brassicas-heads', 'Cauliflower, romanesco and cabbages', 'Tight edible heads, spiralling romanesco curds and layered leafy rosettes.', ['Romanesco', 'Cauliflower', 'Broccoli', 'Cabbage', 'Brussels sprouts'], { keywords: ['romanesco', 'cauliflower', 'broccoli', 'cabbage', 'brassica'] }),
      sub('squashes-gourds-veg', 'Pumpkins, squashes and marrows', 'Trailing vines swelling into ribbed winter pumpkins, courgettes and fibrous luffas.', ['Pumpkin', 'Courgette (zucchini)', 'Butternut squash', 'Calabash'], { keywords: ['pumpkin', 'squash', 'zucchini', 'courgette', 'marrow', 'luffa'] }),
      sub('beans-pods-legumes', 'Beans, peas and pods', 'Climbing and bushy legumes dangling rattling pods packed with edible seeds.', ['Runner bean', 'Broad bean', 'Snow pea', 'Chickpea', 'Lentil'], { keywords: ['bean', 'beans', 'pea', 'peas', 'pod', 'legume'] }),
      sub('artichokes-stem-veg', 'Artichokes and giant stalks', 'Edible scaly flower buds and colossal ribbed rhubarb-like leaf stalks.', ['Globe artichoke', 'Cardoon', 'Rhubarb', 'Celery'], { keywords: ['artichoke', 'rhubarb', 'celery', 'cardoon'] }),
      sub('nightshades-peppers', 'Tomatoes and husked nightshades', 'Husked tomatillos, lantern fruits and glossy berries of the nightshade family.', ['Tomato', 'Tomatillo', 'Aubergine (eggplant)', 'Ground cherry'], { keywords: ['tomato', 'tomatillo', 'aubergine', 'eggplant', 'nightshade'] }),
      sub('potatoes-yams', 'Potatoes, yams and tubers', 'Leafy stems hiding clusters of starchy underground tubers along buried runners.', ['Potato', 'Sweet potato', 'Yam', 'Cassava', 'Taro'], { keywords: ['potato', 'potatoes', 'yam', 'sweet potato', 'tuber', 'cassava', 'taro'] }),
      sub('leafy-greens', 'Lettuces, kale and leafy greens', 'Crisp ruffled rosettes and tall curling stalks grown for tender edible leaves.', ['Cos lettuce', 'Curly kale', 'Swiss chard', 'Spinach', 'Bok choy'], { keywords: ['lettuce', 'kale', 'spinach', 'chard', 'salad', 'leafy green'] }),
      sub('asparagus-shoots', 'Asparagus and edible shoots', 'Clusters of scaly spears thrusting straight out of soil before feathering into ferny plumes.', ['Green asparagus', 'White asparagus', 'Fiddlehead shoot'], { keywords: ['asparagus', 'spear', 'shoot'] }),
      sub('chillies-peppers', 'Chillies and sweet peppers', 'Bushy stems loaded with glossy, tapered, fiery pods hanging beneath starry blossoms.', ['Jalapeño', 'Habanero', 'Bell pepper', 'Cayenne'], { keywords: ['chilli', 'chili', 'pepper', 'capsicum', 'jalapeno'] }),
    ],
  },
  {
    id: 'herbs', name: 'Herbs', short: 'Herbs', kind: 'earth', gapBucket: 'gaps-other', thumb: 'herbpot',
    description: 'Fragrant kitchen bushes, feathery seed-umbels, star-pod spices, coastal samphires and aromatic rhizomes.',
    keywords: ['herb', 'herbs', 'spice', 'spices', 'mint', 'basil', 'lavender', 'rosemary', 'thyme', 'sage', 'dill', 'ginger', 'aromatic'],
    subtypes: [
      sub('mint-basil-culinary', 'Mint, basil, rosemary and lavender', 'Aromatic bushy pots and woody twigs packed with fragrant leaves and flower spikes.', ['Mint', 'Sweet basil', 'Rosemary', 'Lavender', 'Sage', 'Thyme'], { keywords: ['mint', 'basil', 'rosemary', 'lavender', 'sage', 'thyme', 'oregano'] }),
      sub('umbel-herbs', 'Dill, fennel, parsley and coriander', 'Feathery aromatic foliage crowned with delicate lacy umbrella sprays of fragrant seeds.', ['Dill', 'Fennel', 'Coriander (cilantro)', 'Parsley', 'Caraway'], { keywords: ['dill', 'fennel', 'parsley', 'coriander', 'cilantro', 'chervil'] }),
      sub('spice-pods-stars', 'Star anise and spice pods', 'Woody shrubs producing star-shaped pods, fragrant bark and pungent seeds.', ['Star anise', 'Cardamom', 'Clove', 'Sichuan pepper'], { keywords: ['star anise', 'anise', 'spice', 'cardamom', 'clove'] }),
      sub('samphire-marsh-herbs', 'Samphire and coastal herbs', 'Crisp, jointed salty stems of tidal marshes and sea cliffs.', ['Marsh samphire', 'Rock samphire', 'Sea purslane'], { keywords: ['samphire', 'salicornia', 'sea herb'] }),
      sub('gingers-turmeric', 'Ginger, turmeric and aromatic rhizomes', 'Knobby golden underground rhizomes sending up reed-like leafy stems and waxy torches.', ['Ginger', 'Turmeric', 'Galangal', 'Lemongrass'], { keywords: ['ginger', 'turmeric', 'lemongrass', 'galangal'] }),
      sub('chamomile-tea-herbs', 'Chamomile and herbal-tea plants', 'Feathery apple-scented daisies and fragrant shrubs harvested for soothing infusions.', ['Chamomile', 'Lemon balm', 'Lemon verbena', 'Rooibos'], { keywords: ['chamomile', 'lemon balm', 'verbena', 'rooibos', 'herbal tea'] }),
    ],
  },
  {
    id: 'crops', name: 'Crops', short: 'Crops', kind: 'earth', gapBucket: 'gaps-other', thumb: 'grainfield',
    description: 'Field grains, vineyard rows, fibre and oil plantations, cotton bolls, sugarcane and stimulant bushes.',
    keywords: ['crop', 'crops', 'grain', 'cereal', 'wheat', 'rice', 'maize', 'corn', 'farm', 'harvest', 'cotton', 'coffee', 'tea', 'sugarcane', 'hops'],
    subtypes: [
      sub('grains-cereals', 'Wheat, rice, maize and cereals', 'Wind-pollinated field grasses laden with golden ears, tassels and nodding grain panicles.', ['Wheat', 'Rice', 'Maize (corn)', 'Sorghum', 'Barley', 'Oats'], { keywords: ['wheat', 'rice', 'maize', 'corn', 'sorghum', 'barley', 'oats', 'grain', 'cereal'] }),
      sub('vineyard-trellis-crops', 'Grapes, hops and trellis crops', 'Trained rows of climbing vines grown for wine, aromatic hop cones and fruit.', ['Wine grapes', 'Hops', 'Kiwifruit'], { keywords: ['vineyard', 'hops', 'wine', 'trellis'] }),
      sub('fibre-crops', 'Flax, kapok and fibre crops', 'Plants harvested for strong sword fibres, silky pod floss or building canes.', ['New Zealand flax', 'Kapok floss', 'Silk floss', 'Timber bamboo'], { keywords: ['flax', 'fibre', 'fiber', 'hemp', 'jute', 'kapok'] }),
      sub('oil-nut-orchard-crops', 'Olives, cacao and plantation trees', 'Tree groves harvested for oil, chocolate pods, dates, cork bark and nuts.', ['Olive', 'Cacao', 'Date palm', 'Argan', 'Cork oak', 'Brazil nut'], { keywords: ['olive oil', 'cacao', 'chocolate', 'cork', 'plantation', 'nut crop'] }),
      sub('field-gourds-roots', 'Field pumpkins, beets and legumes', 'Broad farm rows of winter squash, sugar beet, root vegetables and field beans.', ['Field pumpkin', 'Sugar beet', 'Field carrot', 'Dry bean'], { keywords: ['sugar beet', 'field crop', 'harvest'] }),
      sub('cotton-bolls', 'Cotton', 'Bushy field plants whose seed pods split open into clouds of bright white spinnable fleece.', ['Upland cotton', 'Egyptian cotton', 'Sea Island cotton'], { keywords: ['cotton', 'boll'] }),
      sub('coffee-tea-crops', 'Coffee and tea', 'Glossy tropical understorey shrubs lined with crimson coffee cherries or plucked young tea leaves.', ['Arabica coffee', 'Robusta coffee', 'Assam tea', 'Yerba mate'], { keywords: ['coffee', 'tea', 'camellia sinensis', 'mate'] }),
      sub('sugarcane', 'Sugarcane', 'Towering solid sweet-filled jointed stalks waving silvery plumes across warm fields.', ['Sugarcane', 'Sweet sorghum cane'], { keywords: ['sugarcane', 'sugar cane', 'cane'] }),
    ],
  },
]

/** Alien-only ideas: plants grown from physics, pure geometry, crystal, animal anatomy, free drift or active predation. */
export const ALIEN_GROUPS = [
  {
    id: 'black-holes', name: 'Black holes', short: 'Black holes', kind: 'alien', gapBucket: null, thumb: 'blackhole',
    description: 'Plants built around dark light-swallowing singularities, blazing accretion discs and orbiting moons.',
    keywords: ['black hole', 'black holes', 'singularity', 'event horizon', 'void', 'accretion', 'eclipse', 'gravity'],
    subtypes: [
      sub('event-horizons', 'Event-horizon blooms', 'Flowers and split stone pods whose perfectly black hearts swallow light inside glowing accretion rims.', ['Holeblooms', 'Void-cored geodepods'], { keywords: ['event horizon', 'singularity', 'void', 'accretion'] }),
      sub('gravity-lures', 'Void lamps and light rings', 'Suspended spheres of light and rolling rings held over empty space.', ['Orbweavers', 'Holeblooms', 'Toruses'], { keywords: ['gravity', 'orbit', 'suspended light', 'ring'] }),
    ],
  },
  {
    id: 'geometric', name: 'Geometric', short: 'Geometric', kind: 'alien', gapBucket: null, thumb: 'polybloom',
    description: 'Living mathematics: regular solids, Möbius strips, Klein bottles, right-angle grids and Penrose tilings.',
    keywords: ['geometric', 'geometry', 'math', 'fractal', 'polyhedron', 'cube', 'mobius', 'klein', 'penrose', 'torus', 'helix', 'grid', 'spirograph'],
    subtypes: [
      sub('polyhedra-solids', 'Polyhedra, cubes and domes', 'Platonic solids, stepped hopper cubes, geodesic shells and balanced geometric cairns.', ['Polyblooms', 'Cubeblooms', 'Tetrabushes', 'Geodomes', 'Primals', 'Spongecubes'], { keywords: ['cube', 'polyhedron', 'tetrahedron', 'geodesic', 'sphere', 'solid'] }),
      sub('impossible-surfaces', 'Möbius, Klein and hyperbolic forms', 'One-sided ribbons, self-passing flasks, ruffled hyperbolic sheets and endless torus knots.', ['Möbius strips', 'Klein flasks', 'Crochetleaves', 'Knotvines', 'Toroids', 'Toruses'], { keywords: ['mobius', 'klein', 'hyperbolic', 'torus', 'knot', 'topology'] }),
      sub('spirals-grids-tessellations', 'Helices, grids, combs and tilings', 'Right-angle branch lattices, spiral stair-plates, hexagonal combs, double helices and Penrose mosaics.', ['Gridwoods', 'Stairtrees', 'Combtrees', 'Coilspires', 'Helixwoods', 'Penrose tiles', 'Spirographs'], { keywords: ['grid', 'spiral', 'helix', 'comb', 'hexagon', 'penrose', 'spirograph', 'fractal', 'origami'] }),
    ],
  },
  {
    id: 'crystal', name: 'Crystal and stone', short: 'Crystal and stone', kind: 'alien', gapBucket: null, thumb: 'shardplant',
    description: 'Half-mineral flora of faceted crystal shards, agate geodes, volcanic magma spires, rime ice and soap films.',
    keywords: ['crystal', 'crystals', 'stone', 'mineral', 'geode', 'quartz', 'bismuth', 'lava', 'basalt', 'ice', 'frost', 'glass', 'opal'],
    subtypes: [
      sub('mineral-crystals', 'Crystal shards, geodes and bismuth', 'Faceted crystal clusters, hollow agate geodes and iridescent stepped hopper cubes.', ['Shardplants', 'Geodepods', 'Cubeblooms', 'Tetrabushes'], { keywords: ['shard', 'geode', 'quartz', 'bismuth', 'pyrite', 'prism'] }),
      sub('stone-basalt-lava', 'Basalt, lava and living stone', 'Volcanic columns weeping molten light, hexagonal basalt pipes, pumice foam and pebble mimics.', ['Emberspines', 'Prismreeds', 'Foambushes', 'Living stones'], { keywords: ['lava', 'magma', 'volcanic', 'basalt', 'pumice', 'stone'] }),
      sub('ice-glass-iridescence', 'Ice trees, glass and rainbow films', 'Faceted hoarfrost trees, shimmering soap-film petals, opalescent fronds and spun-glass thorns.', ['Rimewoods', 'Soapblooms', 'Opalferns', 'Glassbriars', 'Glassdomes'], { keywords: ['ice', 'frost', 'rime', 'glass', 'opal', 'soap', 'iridescent'] }),
    ],
  },
  {
    id: 'half-alive', name: 'Half alive', short: 'Half alive', kind: 'alien', gapBucket: null, thumb: 'lungtree',
    description: 'Borderland growths halfway to animals: planted lungs and hearts, rib cages, empty moults and solar sea slugs.',
    keywords: ['half alive', 'between', 'organ', 'flesh', 'lung', 'heart', 'bone', 'rib', 'moult', 'chrysalis', 'animal', 'shell', 'listening'],
    subtypes: [
      sub('organs-flesh', 'Planted organs and pulsing bodies', 'Lungs, pumping bulbs, frogspawn curtains, egg clutches, listening fields and bare colossal roots.', ['Lungtrees', 'Heartbulbs', 'Eggbeds', 'Saclings', 'Murmurs', 'Wyrmroots'], { keywords: ['lung', 'heart', 'egg', 'spawn', 'flesh', 'listening', 'root'] }),
      sub('bones-shells-moults', 'Ribs, spines, moults and carapaces', 'Skeletal arches, snake-spine trunks, cast insect skins, beetle-shell leaves and silk purses.', ['Ribvaults', 'Backbones', 'Moults', 'Chrysalises', 'Pockbacks', 'Shellbushes', 'Flocktrees'], { keywords: ['rib', 'bone', 'spine', 'moult', 'chrysalis', 'beetle', 'shell', 'quills', 'pelt'] }),
      sub('solar-animals', 'Light-farming sea creatures', 'Clams, chloroplast-stealing slugs and brittle-star hybrids straddling plant and beast.', ['Clamworts', 'Frillbacks', 'Starcreepers', 'Beckoners', 'Lureworts'], { keywords: ['clam', 'slug', 'brittle star', 'angler', 'symbiont'] }),
    ],
  },
  {
    id: 'drifting', name: 'Floating and drifting', short: 'Floating and drifting', kind: 'alien', gapBucket: null, thumb: 'skybell',
    description: 'Rootless travellers of sky and open sea: air jellies, floating meadows, gliding seeds and self-rowing rafts.',
    keywords: ['floating', 'drifting', 'adrift', 'flying', 'air', 'sky', 'gliding', 'rootless', 'balloon', 'hover', 'tumbleweed'],
    subtypes: [
      sub('sky-drifters', 'Air jellies, sky kelp and floating islands', 'Rootless bell-jellies, hovering meadows, buoyant air-kelp bladders and trailing drift chains.', ['Skybells', 'Skerries', 'Driftbladders', 'Chainlings', 'Allways', 'Orbweavers'], { keywords: ['air jelly', 'floating island', 'sky kelp', 'siphonophore', 'hover'] }),
      sub('gliding-rolling-seeds', 'Kites, parachutes and tumblers', 'Rootless voyagers riding the wind on glider wings, dandelion silk, spinning keys or rolling cages.', ['Kites', 'Paraseeds', 'Whirligigs', 'Tumblers'], { keywords: ['kite', 'glider', 'parachute', 'whirligig', 'tumbler', 'seed'] }),
      sub('sea-drifters', 'Ocean rafts and plankton blooms', 'Self-rowing seaweed floes, drifting fern mats and constellations of sunlit plankton.', ['Raftweeds', 'Planktides', 'Raftferns'], { keywords: ['raft', 'floe', 'plankton', 'ocean drift'] }),
    ],
  },
  {
    id: 'hunters', name: 'Hunters', short: 'Hunters', kind: 'alien', gapBucket: null, thumb: 'jawtree',
    description: 'Predatory flora that lean in, lunge, snap shut, bait ambush pits or weave glowing sticky nets.',
    keywords: ['hunter', 'hunters', 'predator', 'jaws', 'teeth', 'lunge', 'ambush', 'snare', 'web', 'maw', 'bite', 'trap'],
    subtypes: [
      sub('lungers-jaws', 'Lungers, jaw-trees and snap traps', 'Predatory crowns, coiled necks and hinged toothed jaws that strike or slam shut.', ['Jawtrees', 'Lungers', 'Snaptraps', 'Snapjaws', 'Swarmmouths'], { keywords: ['jaw', 'lunge', 'bite', 'mouth', 'snap'] }),
      sub('pits-lures', 'Ambush pits and glowing lures', 'Flush desert trapdoors, fused claw cages and dangling angler baits over waiting gullets.', ['Groundmaws', 'Lureworts', 'Pitchers', 'Hookcages', 'Gulpbladders'], { keywords: ['pit', 'trapdoor', 'lure', 'cage', 'ambush', 'gulp'] }),
      sub('webs-whips', 'Glue whips and canopy webs', 'Searching sticky lashes and glowing orb-webs strung between branches that curl round prey.', ['Netvines', 'Lashers', 'Dewlashes', 'Beckoners'], { keywords: ['web', 'net', 'whip', 'lash', 'glue', 'snare'] }),
    ],
  },
]

export const ALL_GROUPS = [...EARTH_GROUPS, ...ALIEN_GROUPS]

/** Walk every subtype node (depth 2 and 3) with its parent group and optional parent subtype. */
export function walkSubtypes(groups = ALL_GROUPS) {
  const out = []
  for (const group of groups) {
    const visit = (node, parent = null, depth = 1) => {
      const leaf = !node.children?.length
      out.push({ node, group, parent, depth, leaf })
      if (node.children) for (const child of node.children) visit(child, node, depth + 1)
    }
    for (const s of group.subtypes) visit(s, null, 1)
  }
  return out
}

/** Lookup maps built once from the taxonomy tree. */
export const GROUPS = new Map(ALL_GROUPS.map(g => [g.id, g]))
export const SUBTYPES = new Map()
export const LEAF_SUBTYPES = new Map()
for (const entry of walkSubtypes(ALL_GROUPS)) {
  const { node, group, parent, depth, leaf } = entry
  const meta = { ...node, groupId: group.id, group, parentId: parent?.id ?? null, parent, depth, leaf, kind: group.kind, gapBucket: group.gapBucket }
  SUBTYPES.set(node.id, meta)
  if (leaf) LEAF_SUBTYPES.set(node.id, meta)
}
