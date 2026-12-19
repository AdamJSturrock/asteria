import { Rng } from './core/rng.js'
const GENUS = { a: ['Xan', 'Lum', 'Vel', 'Ori', 'Thal', 'Nyx', 'Cae', 'Mor', 'Sil', 'Pho', 'Zeph', 'Ith', 'Aur', 'Bry', 'Cor', 'Dra', 'Eid', 'Gly', 'Hes', 'Jov', 'Kry', 'Myr', 'Oph', 'Quil', 'Rho', 'Sel', 'Tym', 'Umb', 'Vor', 'Wis'], b: ['tho', 'ra', 'lo', 'mi', 'ne', 'dri', 'vo', 'sa', 'phe', 'ri', 'cto', 'the', 'ly', 'ga', 'no'], c: ['phyta', 'dendra', 'flora', 'thalla', 'nema', 'stoma', 'cladia', 'lychnis', 'spira', 'phora', 'anthe', 'podia', 'mitra', 'corallis', 'plexa', 'theca'] }
const KIND = ['lucens', 'abyssi', 'pendula', 'errans', 'vitrea', 'noctis', 'cinerea', 'tremula', 'aestuans', 'gemmata', 'serpens', 'caerulea', 'ignea', 'mollis', 'spinosa', 'reticulata', 'fluctuans', 'sidera', 'umbrosa', 'crinita', 'velata', 'ornata', 'aurea', 'pallida', 'tortilis', 'gracilis', 'ferox', 'sonora', 'dormiens', 'aliena']
const FIRST = ['Moon', 'Glass', 'Tide', 'Ghost', 'Ember', 'Star', 'Salt', 'Velvet', 'Dusk', 'Hollow', 'Widow', 'Siren', 'Frost', 'Lantern', 'Silk', 'Witch', 'Comet', 'Dream', 'Thunder', 'Honey', 'Shadow', 'Mirror', 'Storm', 'Saint', 'Fever', 'Whisper', 'Iron', 'Milk', 'Bone', 'Candle', 'Opal', 'Raven']
const LAST = { canopy: ['wood', 'crown', 'bough', 'spire', 'mast'], thicket: ['bush', 'thorn', 'bramble', 'tangle', 'knot'], meadow: ['grass', 'reed', 'moss', 'fern', 'sedge'], bloom: ['bloom', 'lily', 'cup', 'star', 'bell'], dryland: ['rib', 'rosette', 'urn', 'stone', 'spine'], reef: ['coral', 'fan', 'polyp', 'anemone', 'kelp'], mire: ['snare', 'pitcher', 'jaw', 'dew', 'lash'], sky: ['drifter', 'vine', 'float', 'kite', 'veil'], between: ['thing', 'hide', 'limb', 'husk', 'stir'], adrift: ['drifter', 'wanderer', 'float', 'stray', 'nomad'], rot: ['cap', 'veil', 'lantern', 'shelf', 'spore'] }
import { FAMILIES } from './families/registry.js'
/** { latin, common } from the genome's seed. */
export function nameSpecies(g) {
  const r = new Rng(`name:${g.family}:${g.seed}`), f = FAMILIES.get(g.family), ro = new Rng('genus:' + g.family + ':' + g.form + ':' + g.tip)
  const first = r.pick(FIRST), last = r.pick(f.nouns ?? LAST[f.habitat] ?? LAST.bloom)
  return { latin: `${ro.pick(GENUS.a)}${ro.pick(GENUS.b)}${ro.pick(GENUS.c)} ${r.pick(KIND)}`, common: last.includes(' ') || last.length > 7 ? `${first} ${last}` : first + last }
}
