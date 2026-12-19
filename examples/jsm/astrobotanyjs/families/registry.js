// Families. A family is a way of life with a range of shapes, not one plant.
export const FAMILIES = new Map()
export const HABITATS = {
  canopy: 'Canopy', thicket: 'Thicket', meadow: 'Meadow', bloom: 'Bloom', dryland: 'Dryland', reef: 'Reef', mire: 'Mire', sky: 'Sky', rot: 'Underglow', adrift: 'Adrift', between: 'Half alive',
}
/** Genes every plant may have: [min, max, default, label, group]. A family narrows them with genes: { name: [min, max] }. */
export const GENES = {
  girth: [0.01, 0.2, 0.05, 'Stem width', 'shape'], arms: [1, 14, 4, 'Branches', 'shape'], tiers: [1, 4, 2, 'Forks', 'shape'], spread: [0, 1, 0.5, 'Spread', 'shape'], droop: [-1, 1, 0, 'Droop', 'shape'], wander: [0, 1, 0.4, 'Wander', 'shape'], flare: [0, 1, 0.5, 'Foot', 'shape'], lean: [0, 1, 0.2, 'Lean', 'shape'], holes: [0, 1, 0.5, 'Holes', 'shape'],
  tipSize: [0.4, 2, 1, 'Head size', 'tips'], tipCount: [0.2, 1, 1, 'Heads', 'tips'], tendrils: [0, 40, 14, 'Tendrils per head', 'tips'], tendrilLength: [0.2, 3, 1.4, 'Tendril length', 'tips'], curl: [0, 1.5, 0.6, 'Curl', 'tips'],
  coverDensity: [0, 2, 1, 'Cover density', 'cover'], coverLength: [0.3, 2.5, 1, 'Cover length', 'cover'], hang: [-1, 1, 0, 'Hang', 'cover'],
  reach: [0.4, 2, 1, 'Reach', 'growth'], sweep: [0, 1, 0.6, 'Sweep', 'growth'], leaders: [3, 18, 9, 'Leaders', 'growth'],
  breath: [0, 1, 0, 'Breathing', 'life'], beat: [0, 1, 0, 'Heartbeat', 'life'], tempo: [0.05, 1.5, 0.3, 'Tempo', 'life'], restless: [0, 2, 0.2, 'Restless', 'life'], throb: [0, 1, 0, 'Throb', 'life'], wave: [0, 1, 0, 'Rim wave', 'life'],
  shy: [-1, 2, 0.5, 'Shyness', 'touch'], whole: [0, 1, 0, 'Who flinches', 'touch'], shrink: [0, 1, 1, 'Shrink', 'touch'], coil: [0, 1, 0, 'Curl up', 'touch'], shut: [0, 1, 0, 'Close', 'touch'], duck: [0, 1, 1, 'Duck', 'touch'], sink: [0, 1, 0, 'Sink', 'touch'], bristle: [0, 1, 0, 'Bristle', 'touch'],
  flash: [-1, 1, 0.4, 'Flash', 'touch'], snap: [0, 1, 0.6, 'Snap', 'touch'], recover: [0.5, 20, 1, 'Recovery', 'touch'], ripple: [0, 1, 0, 'Spread', 'touch'], sense: [0, 1, 0.5, 'Sense', 'touch'], memory: [0, 1, 0, 'Memory', 'touch'],
  run: [0, 1, 0.6, 'Running waves', 'light'], dots: [0, 1, 0, 'Running dots', 'light'], ring: [0, 1, 0, 'Round the rim', 'light'], spark: [0, 1, 0, 'Winking', 'light'], signal: [-1.5, 1.5, 0.3, 'Speed and direction', 'light'], train: [0.5, 8, 2.2, 'Pulses at once', 'light'], sharp: [0, 1, 0.4, 'Pulse tightness', 'light'], veins: [0, 1, 0.2, 'Lit veins', 'light'],
  hover: [0, 1, 0, 'Float', 'move'], roam: [0, 1, 0, 'Wander about', 'move'], roll: [0, 1, 0, 'Tumble', 'move'], spin: [0, 1, 0, 'Spin', 'move'],
  rootReach: [0.2, 2.5, 1, 'Root reach', 'roots'], rootCount: [2, 12, 6, 'Roots', 'roots'], deep: [0, 1.5, 0, 'Depth below ground', 'roots'],
}
/**
 * defineFamily({
 *   id, name, habitat, echo: 'what it answers to on Earth', about,
 *   water: true when it lives in a current, height: [min, max] metres,
 *   form / stem / cover / tip / growth / roots: { option: weight } choices,   skins: { ... } optional,   palettes: [names] optional,
 *   genes: { name: [min, max] }, extra genes: { name: [min, max, default, label, group] },
 *   headSize: radius of a head as a fraction of plant height, headGap: least distance between heads in head radii (0.95),
 *   crown: pinned crown options,
 *   Temperament is genes too: breath, beat, tempo, restless, wave, and how light travels: run, ring, spark, signal, veins (see src/motion.js). Left out, it is drawn at random, mostly calm.
 *   So is touch: shy, who flinches (whole), how (shrink, coil, shut, duck, sink, bristle, flash), snap, recover, ripple, sense, memory.
 *   A family that bristles when touched pins bristle; one that snaps shut like a trap pins shut and snap.
 *   Rootless plants pin hover, roam, roll or spin, and may set ctx.body = { c: middle, r: radius } in build().
 *   build(ctx, mesh): optional. Replaces the stock build (skeleton, stem, cover, heads, second growth).
 * })
 */
export function defineFamily(f) { FAMILIES.set(f.id, { form: { vase: 1 }, stem: { smooth: 1 }, cover: { bare: 1 }, tip: { crown: 1 }, growth: { none: 1 }, roots: { none: 1 }, genes: {}, headSize: 0.12, height: [2, 6], ...f }); return f }
