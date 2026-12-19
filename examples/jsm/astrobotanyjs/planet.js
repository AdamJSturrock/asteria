// Planets. A world decides its own flora: its star sets the colour of everything that photosynthesises, the elements in its ground
// add the pigments, gravity sets how tall things dare to grow, and the world type sets who lives there at all.
// One planet gives one colour scheme, so every species on it belongs together.
//
// A planet is plain numbers. Planets from Asteria fit as they are:
//   { seed, surface, temperature (K), gravity (Earth = 1), starTemperature (K), makeup: { Fe: 0.32, O: 0.3, ... } by mass,
//     air: { pressure (bar), mix: [{ name, share }] }, carbide 0..1, layers: { water } }
// Everything is optional except surface.
import { Rng } from './core/rng.js'
import { clamp, mix, smooth } from './core/math.js'
import { oklch, toHex } from './core/color.js'
import { FAMILIES } from './families/registry.js'
import { resolve } from './genome.js'
import { MATTER } from './parts/matter.js'

const SUN = 5772
// Bulk Earth by mass, to tell what a planet has more of than we do.
const EARTH = { Fe: 0.32, O: 0.3, Si: 0.15, Mg: 0.14, S: 0.0064, Ca: 0.017, Al: 0.016, Ni: 0.018, Cr: 0.0047, Mn: 0.0017, Co: 0.0009, Cu: 6e-5, V: 1e-4, Ti: 8e-4, Na: 0.0018, P: 0.0011, Cl: 7.6e-5, C: 7e-4, Zn: 4e-5 }
/** Elements that colour living things: hue in degrees, how strongly, and what they do to a skin. */
export const PIGMENTS = {
  Cu: { hue: 175, c: 0.13, name: 'copper greens' }, Co: { hue: 258, c: 0.16, name: 'cobalt blues' }, Cr: { hue: 150, c: 0.15, name: 'chromium emeralds' },
  Mn: { hue: 352, c: 0.13, name: 'manganese roses' }, Fe: { hue: 45, c: 0.12, name: 'iron rusts' }, S: { hue: 98, c: 0.16, name: 'sulphur yellows' },
  Ni: { hue: 128, c: 0.09, name: 'nickel greens' }, V: { hue: 292, c: 0.15, name: 'vanadium violets' }, Ti: { hue: 230, c: 0.02, name: 'titanium whites' },
  Ca: { hue: 80, c: 0.03, name: 'calcium bones' }, Na: { hue: 18, c: 0.06, name: 'salt pinks' }, P: { hue: 112, c: 0.17, name: 'phosphorus glows' },
  Zn: { hue: 205, c: 0.06, name: 'zinc greys' }, C: { hue: 270, c: 0.01, name: 'carbon blacks' },
}
/** Which ways of life a world holds, before its own numbers adjust them. */
const LIVES = {
  earth: { canopy: 3, thicket: 2, meadow: 3, bloom: 3, mire: 1, rot: 2, between: 1, sky: 1, dryland: 0.5, adrift: 0.5, reef: 0.5 },
  jungle: { canopy: 4, bloom: 3, mire: 2, between: 2, sky: 2, rot: 2, thicket: 1, meadow: 0.5, adrift: 0.5 },
  ocean: { reef: 6, adrift: 3, between: 1, mire: 0.5 },
  desert: { dryland: 5, thicket: 2, meadow: 1, rot: 1, adrift: 1.5, between: 0.5 },
  ice: { meadow: 1.5, rot: 2.5, dryland: 1.5, between: 1, reef: 1.5, adrift: 0.5 },
  lava: { dryland: 3, rot: 3, between: 2.5, thicket: 0.5 },
  rock: { dryland: 2, rot: 3, meadow: 0.7, between: 0.5 },
  gas: { adrift: 5, sky: 1 }, neptune: { adrift: 5, sky: 1 }, cloud: { adrift: 4, sky: 2, between: 0.5 },
}
const WATERY = new Set(['ocean'])

/** Some worlds to start from. */
export const PLANETS = {
  'Second Earth': { seed: 11, surface: 'earth', temperature: 288, gravity: 1, starTemperature: 5772 },
  'Red dwarf jungle': { seed: 12, surface: 'jungle', temperature: 299, gravity: 1.3, starTemperature: 3100, makeup: { Mn: 0.004, V: 4e-4 } },
  'Blue star meadow': { seed: 13, surface: 'earth', temperature: 279, gravity: 0.75, starTemperature: 9800, makeup: { Co: 0.003, Ti: 0.002 } },
  'Copper desert': { seed: 14, surface: 'desert', temperature: 318, gravity: 0.9, starTemperature: 4800, makeup: { Cu: 0.002, Fe: 0.38 } },
  'Ice moon': { seed: 15, surface: 'ice', temperature: 214, gravity: 0.35, starTemperature: 5200, layers: { water: 0.4 } },
  'Lava world': { seed: 16, surface: 'lava', temperature: 520, gravity: 1.6, starTemperature: 6100, makeup: { S: 0.03, Fe: 0.36 } },
  'Ocean world': { seed: 17, surface: 'ocean', temperature: 292, gravity: 1.1, starTemperature: 6400, layers: { water: 0.5 }, makeup: { Cr: 0.009 } },
  'Carbon world': { seed: 18, surface: 'rock', temperature: 305, gravity: 1.4, starTemperature: 5600, carbide: 0.85 },
  'Sulphur vents': { seed: 19, surface: 'lava', temperature: 380, gravity: 0.8, starTemperature: 4300, makeup: { S: 0.05, P: 0.004 } },
  'Gas giant skies': { seed: 20, surface: 'gas', temperature: 150, gravity: 2.4, starTemperature: 6800 },
  'Low-gravity moss moon': { seed: 21, surface: 'rock', temperature: 262, gravity: 0.18, starTemperature: 4100, makeup: { Ni: 0.04 } },
}

/** A planet from nothing but a seed: any type, any star. */
export function randomPlanet(seed) {
  const r = new Rng('planet:' + seed), surface = r.weighted({ earth: 3, jungle: 2, ocean: 2, desert: 2, ice: 2, lava: 1.5, rock: 1.5, gas: 1, cloud: 0.6 })
  const temperature = { earth: r.range(268, 300), jungle: r.range(290, 315), ocean: r.range(275, 305), desert: r.range(300, 360), ice: r.range(170, 255), lava: r.range(400, 900), rock: r.range(160, 340), gas: r.range(90, 400), cloud: r.range(250, 330) }[surface]
  const makeup = {}; for (const k of Object.keys(PIGMENTS)) if (r.chance(0.3)) makeup[k] = (EARTH[k] ?? 1e-4) * r.range(2, 40)
  return { seed, surface, temperature, gravity: r.range(0.2, 2.2) ** (r.chance(0.5) ? 1 : 0.7), starTemperature: 2800 * (12 / 2.8) ** r.next() ** 1.3, makeup, carbide: r.chance(0.12) ? r.range(0.5, 1) : 0 }
}

/** The light a plant gets: hue it does not want, so the hue it shows. 2,500 K red dwarf to 12,000 K blue star. */
function starHue(T) {
  const t = clamp(Math.log(T / 2500) / Math.log(12000 / 2500))
  const stops = [[0, 335, 0.2, 0.07], [0.17, 10, 0.3, 0.1], [0.34, 40, 0.4, 0.12], [0.52, 128, 0.46, 0.13], [0.66, 175, 0.52, 0.11], [0.82, 235, 0.6, 0.08], [1, 270, 0.68, 0.05]]
  let i = 1; while (i < stops.length - 1 && stops[i][0] < t) i++
  const a = stops[i - 1], b = stops[i], u = (t - a[0]) / (b[0] - a[0]), h = a[1] + (((b[1] - a[1] + 540) % 360) - 180) * u
  return { hue: (h + 360) % 360, L: mix(a[2], b[2], u), C: mix(a[3], b[3], u) }
}
/** Up to three pigments this world's ground is rich in, strongest first. */
export function pigmentsOf(planet) {
  const m = planet.makeup ?? {}, r = new Rng('pigments:' + (planet.seed ?? 0)), out = []
  for (const [k, p] of Object.entries(PIGMENTS)) { const rich = (m[k] ?? 0) / (EARTH[k] ?? 1e-3); if (rich > 1.15) out.push({ el: k, ...p, rich: Math.log2(rich) }) }
  if ((planet.carbide ?? 0) > 0.4) out.push({ el: 'C', ...PIGMENTS.C, rich: 4 * planet.carbide })
  out.sort((a, b) => b.rich * (b.c + 0.05) - a.rich * (a.c + 0.05))
  // A world we know nothing about still has a ground: Earth-like rock, rust and a little of something.
  if (!out.length) { const k = r.pick(['Fe', 'Fe', 'Mn', 'Cu', 'Ca']); out.push({ el: k, ...PIGMENTS[k], rich: 0.4 }) }
  return out.slice(0, 3)
}

/** Everything the plants of one world share. */
export function worldOf(planet) {
  const p = { temperature: 288, gravity: 1, starTemperature: SUN, ...planet }, r = new Rng('world:' + (p.seed ?? 0)), surface = LIVES[p.surface] ? p.surface : 'earth'
  const T = p.temperature, cold = smooth(270, 190, T), hot = smooth(310, 420, T), molten = smooth(450, 700, T) + (surface === 'lava' ? 0.6 : 0), dim = smooth(4200, 2900, p.starTemperature), carbon = clamp(p.carbide ?? 0)
  const star = starHue(p.starTemperature), pig = pigmentsOf(p), o = (L, C, h) => toHex(oklch(clamp(L, 0.04, 0.98), Math.max(0, C), (h + 360) % 360))
  // Colour scheme: the star gives the leaves, the ground gives the accents, the cold pales it, the heat burns it, carbon darkens it.
  const base = star.hue, L0 = mix(star.L, 0.78, cold * 0.5) - carbon * 0.12 - molten * 0.08, C0 = star.C * (1 - cold * 0.45) * (1 - carbon * 0.6) * (1 + hot * 0.15)
  const acc = pig.map(q => ({ hue: q.hue + r.range(-10, 10), c: Math.max(q.c, 0.03) })), a1 = acc[0], a2 = acc[1] ?? { hue: base + 150, c: 0.1 }
  const glowHue = molten > 0.5 ? 38 : pig.some(q => q.el === 'P') ? 112 : cold > 0.5 ? 195 : (base + 170 + r.range(-25, 25)) % 360, glowHue2 = (glowHue + r.pick([40, -40, 150])) % 360
  // Four of six palettes keep the star's own leaf colour in their tissue; the ground's pigments go to rims, throats and tips.
  const palettes = Array.from({ length: 6 }, (_, i) => {
    const accent = i % 3 === 2 ? a2 : a1, leafy = i < 4, h = base + r.range(-16, 16), pale = i >= 3
    const disc = leafy ? o(L0 + 0.24 + (i % 2) * 0.1, C0 * 1.15, h + 18) : o(0.78 + cold * 0.1, accent.c * 0.9, accent.hue)
    return { base: o(L0 * 0.4, C0 * 0.7, h), stem: o(L0 * 0.75, C0 * 1.1, h + 6), top: o(L0 * 0.95, C0 * 1.1, h + 14), disc, throat: o(i % 2 ? 0.3 : 0.82, accent.c, accent.hue + 20), rim: o(pale ? 0.92 : 0.82, pale ? 0.05 : accent.c * 0.85, accent.hue - 10), tip: o(0.88, 0.05 + accent.c * 0.6, (i % 2 ? a2 : a1).hue), thread: o(0.95, 0.03, h + 40), glow: o(0.86, 0.17, glowHue), glow2: o(0.84, 0.15, glowHue2) }
  })
  // Sky from the star and the air: blue scattered light under a sun, salmon under a red dwarf, black with no air, smoke over lava, dust over deserts.
  const air = p.air?.pressure ?? (surface === 'rock' ? 0.02 : surface === 'ice' ? 0.3 : 1), thin = smooth(0.15, 0.005, air), skyHue = mix(18, 232, smooth(3100, 5400, p.starTemperature)) + smooth(7000, 11000, p.starTemperature) * 25
  let sky = { L: 0.66 + cold * 0.12 - dim * 0.22, C: 0.09 - cold * 0.03, h: skyHue }
  if (surface === 'desert') sky = { L: 0.64, C: 0.07, h: 55 }
  if (molten > 0.5) sky = { L: 0.3, C: 0.06, h: 28 }
  if (surface === 'gas' || surface === 'neptune') sky = { L: 0.62, C: 0.07, h: surface === 'neptune' ? 225 : 70 }
  sky.L = mix(sky.L, 0.08, thin); sky.C *= 1 - thin
  const asteria = p.sky?.zenith != null ? '#' + p.sky.zenith.toString(16).padStart(6, '0') : null
  const lives = { ...LIVES[surface] }, water = WATERY.has(surface) || (p.layers?.water ?? 0) > 0.1
  if (!water) delete lives.reef
  const g = clamp(p.gravity, 0.05, 4), weights = new Map()
  for (const f of FAMILIES.values()) { let w = lives[f.habitat] ?? 0; if (f.water && !water) w *= f.habitat === 'adrift' ? 0 : 0.05; if (surface === 'gas' || surface === 'neptune' || surface === 'cloud') w *= (f.habitat === 'adrift' && !f.water && !(f.genes.roll?.[0] > 0)) ? 1 : f.habitat === 'sky' ? 0.5 : surface === 'cloud' ? 0.3 : 0; if (w > 0) weights.set(f.id, w) }
  const mt = matterOf(p, surface, water, pig, carbon), groundL = carbon ? 0.18 : molten > 0.5 ? 0.16 : cold > 0.5 ? 0.86 : 0.42 + hot * 0.15
  return {
    planet: p, surface, water, palettes, pigments: pig.map(q => q.name), families: weights,
    sky: asteria ?? o(sky.L, sky.C, sky.h), low: o(sky.L * 0.45, sky.C * 0.8, sky.h + 10), ground: o(groundL, 0.02 + (pig[0]?.c ?? 0.05) * 0.35, pig[0]?.hue ?? 60),
    height: clamp(g ** -0.55, 0.45, 2.4), girth: clamp(g ** 0.35, 0.6, 1.8), droop: clamp((g - 1) * 0.25, -0.4, 0.5), speed: mix(1, 0.6, cold) * (1 + hot * 0.15), lit: 1 + dim * 0.6 + cold * 0.15,
    /** What its plants are made of: how far each matter dial goes, 0..1, and the colours it takes. */ matter: mt.level, stuff: mt.look,
    /** Weather on the skin, 0..1 each. */ finish: { frost: cold * 0.8, dust: surface === 'desert' ? 0.55 : hot * 0.25, soot: molten > 0.4 ? 0.6 : 0, ember: clamp(molten), gloss: water || surface === 'jungle' ? 0.25 : carbon ? 0.4 : 0, pearl: carbon * 0.5 + (pig.some(q => q.el === 'Ti' || q.el === 'Cr') ? 0.2 : 0), salt: pig.some(q => q.el === 'Na') ? 0.4 : 0 },
  }
}

/** What a world's plants are made of. level: how far each matter dial of src/parts/matter.js goes there; look: the colours of its
 *  lava and crystal, the crystal's habit and the kind of foam. Heat melts, cold freezes, carbon, sulphur and salt crystallise. */
function matterOf(p, surface, water, pig, carbon) {
  const T = p.temperature, r = new Rng('matter:' + (p.seed ?? 0)), has = el => pig.some(q => q.el === el), rich = el => pig.find(q => q.el === el)?.rich ?? 0, gas = surface === 'gas' || surface === 'neptune' || surface === 'cloud', lava = surface === 'lava'
  const molten = clamp(smooth(400, 750, T) * 0.8 + (lava ? 0.4 : 0)), sulphur = Math.min(0.55, rich('S') * 0.1 * (lava ? 1.5 : 0.6)) * (1 - molten * 0.8), salt = Math.min(0.5, rich('Na') * 0.12), coal = carbon * 0.85, cold = smooth(268, 195, T)
  const level = {
    molten, frost: clamp(cold * (gas ? 0.35 : 1) + (surface === 'ice' ? 0.15 : 0)),
    crystal: clamp(coal + sulphur + salt + (surface === 'desert' || surface === 'rock' ? 0.12 : surface === 'ice' ? 0.15 : 0)),
    iridescence: clamp(carbon * 0.65 + (has('Ti') || has('Cr') ? 0.26 : 0) + (gas ? 0.35 : 0) + (surface === 'ocean' ? 0.15 : 0)),
    bubbly: clamp((surface === 'ocean' ? 0.6 : 0) + (gas ? 0.6 : 0) + (surface === 'jungle' ? 0.12 : 0) + (lava && has('S') ? 0.3 : 0) + (p.layers?.water ?? 0) * 0.3),
    wet: clamp(((water ? 0.55 : 0) + (surface === 'jungle' ? 0.65 : surface === 'earth' ? 0.2 : surface === 'cloud' ? 0.35 : 0)) * smooth(250, 275, T) * smooth(345, 310, T)),
  }
  // Crystal takes the colour of whatever grows it: black diamond, salt cubes, sulphur needles, ice blades, else the ground's pigment.
  const top = Math.max(coal, sulphur, salt), pg = pig[0]
  const gem = coal > 0.3 && coal >= top ? ['#2c2f40', 'prism'] : salt && salt >= top ? ['#ffd8de', 'cube'] : sulphur && sulphur >= top ? ['#f2cf30', 'needle'] : cold > 0.5 ? ['#d6f2ff', 'blade'] : [toHex(oklch(0.72, Math.max(pg.c, 0.08) * 1.15, pg.hue)), r.pick(['prism', 'prism', 'blade'])]
  // Lava glows hotter as the world does; sulphur burns blue.
  const lavaHex = pg.el === 'S' && T < 500 ? '#3d7dff' : T > 750 ? '#ffc24a' : '#ff5a14'
  return { level, look: { gem: gem[0], habit: gem[1], lava: lavaHex, foam: gas ? 'soap' : surface === 'ocean' ? r.pick(['spawn', 'foam']) : r.pick(['foam', 'spawn', 'soap']) } }
}

/** One species of this world, from a seed. Returns a genome (give it to grow or createPlant). */
export function speciesOf(planet, seed, partial = {}) {
  const w = planet.palettes ? planet : worldOf(planet), r = new Rng(`species:${w.planet.seed}:${seed}`)
  const family = partial.family ?? (w.families.size ? r.weighted(Object.fromEntries(w.families)) : undefined), base = resolve({ seed, family })
  const f = FAMILIES.get(base.family), genes = { ...base.genes }
  for (const k of MATTER) if (!f.genes[k]) genes[k] = 0 // the world decides what its plants are made of, not the seed's draw
  if (f.genes.droop || !f.build) genes.droop = clamp((genes.droop ?? 0) + w.droop, -1, 1)
  if ('girth' in genes) genes.girth = genes.girth * w.girth
  if ('signal' in genes) genes.signal = genes.signal * w.speed
  if ('tempo' in genes) genes.tempo = genes.tempo * w.speed
  if (w.lit > 1.2) { genes.veins = Math.max(genes.veins ?? 0, 0.3 * (w.lit - 1)); genes.run = Math.max(genes.run ?? 0, 0.4) }
  if (w.surface === 'gas' || w.surface === 'neptune') { genes.hover = Math.max(genes.hover ?? 0, 0.6); genes.roam = Math.max(genes.roam ?? 0, 0.4) }
  // Each species takes about its world's share of every matter, some more, some less, and a few none at all.
  const mr = new Rng(`matter:${w.planet.seed}:${seed}`)
  for (const k of MATTER) { const lv = (w.matter?.[k] ?? 0) * (f.water ? { wet: 0, bubbly: 1.25 }[k] ?? 1 : k === 'crystal' && f.habitat === 'dryland' ? 1.25 : 1); if (lv > 0.02 && !mr.chance(0.15)) genes[k] = +clamp(Math.max(genes[k] ?? 0, lv * mr.range(0.45, 1.15))).toFixed(3) }
  return resolve({ ...base, name: undefined, palette: w.palettes[r.int(0, w.palettes.length - 1)], hue: Math.round(r.range(-8, 8)), height: +(base.height * w.height).toFixed(2), genes, world: { finish: w.finish, lit: w.lit, seed: w.planet.seed, ...(w.stuff ? { matter: w.stuff } : {}) }, ...partial })
}

export { evolvePlanet, fitnessOf, pressuresOf, worldFlora } from './engines/evolve.js'
