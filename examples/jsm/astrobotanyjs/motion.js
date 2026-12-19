// How plants live, in one place. src/three/material.js repeats this in TSL: change both together.
// Everything is a function of time and a handful of numbers per plant, so a whole field costs nothing on the CPU.
//
// life(): the body itself. Age draws the plant up out of the ground, the season opens and closes its parts, trunks gulp,
//         heads beat like a jellyfish. Every vertex knows its pivot (root, axis) and whether it is stem or part.
// sway(): what the air or the water does to it. In water everything leans and returns on one slow surge that travels through
//         the colony, and tendrils follow late, tip last, the way an anemone's arms do. In air the push is one-sided, quicker, smaller.
import { PALETTES, paint } from './core/palette.js'

const { sin, cos, pow, max, min, PI } = Math, ss = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }, fract = x => x - Math.floor(x)
export const AIR = { water: 0, strength: 1, dir: 0.4, speed: 1 }
export const WATER = { water: 1, strength: 1, dir: 0.4, speed: 1 }
/** Vertex organ role packed into rise.w (3 bits): decides how age, seasons and leaf fall act on each piece. */
export const ROLE = { STEM: 0, ROOT: 1, LEAF: 2, FLOWER: 3, FRUIT: 4, TUBER: 5, SPORE: 6, FALL: 7 }

/**
 * Temperament, part of the genome (genes of the group "life"):
 * breath 0..1 a swelling that climbs the stem, beat 0..1 how hard heads contract, tempo beats per second,
 * restless 0..2 how much arms search by themselves.
 * throb 0..1 the whole body beats, two knocks and a rest, and its light flashes with it.
 * Light is a signal: run 0..1 waves that travel along every stem, root and arm, and the body swells where they pass (breath);
 * dots 0..1 separate sparks darting along each arm at its own speed; ring 0..1 a wave that goes round each rim; spark 0..1 each part
 * winks by itself. signal how fast, negative to flow inwards; train how many waves are on the plant at once; sharp 0 soft .. 1 tight.
 * wave 0..1 makes the arms rise as the ring passes.
 * Plants without roots: hover 0..1 floats and tilts, roam 0..1 wanders, roll 0..1 tumbles over the ground, spin 0..1 turns like a rotor.
 * hyper 0..1 how fast its four-dimensional parts turn through the fourth dimension (see turn4()). Only families with such parts carry it.
 *
 * Touch (genes of the group "touch"). Each part feels a touch where it is rooted and plays one flinch: it snaps in, holds while
 * the hand stays, and comes back after the hand has gone. See touching().
 * shy -1..2 how strongly: below 0 it reaches for you instead, above 1 the whole plant also pulls down into the ground.
 * whole 0..1 who flinches: 0 the tips only (tendrils, leaves, heads), 1 the whole body, where the trunk ducks away too.
 * How, blended: shrink parts draw in, coil arms curl in like a fist (tips most), shut heads fold shut like a clam,
 * duck bend away from the hand (tips, and the trunk as whole rises), sink pull down into the ground, bristle parts stand up
 * and lengthen, spines out; each 0..1. flash -1..1 its light goes dark (-1) or flashes (1); 0.4 brightens it a little.
 * snap 0..1 how fast it flinches, 0 a slow wilt over seconds, 1 a twitch. recover seconds to come back, 0.5..20.
 * ripple 0..1 0 only what was touched, 1 a wave that runs through the whole plant so far parts react later.
 * sense 0..1 how far it feels: 0.5 the world's reach, 0 a third of it, 1 three times; above 0.5 it feels footsteps too.
 * memory 0..1 touched again and again it learns you are harmless and flinches less, then forgets over a minute or so.
 */
export const CALM = { breath: 0, beat: 0, tempo: 0.3, restless: 0, shy: 0, throb: 0, run: 0, dots: 0, ring: 0, spark: 0, signal: 0.3, train: 2.2, sharp: 0.4, wave: 0, hover: 0, roam: 0, roll: 0, spin: 0, hyper: 0,
  whole: 0, shrink: 1, coil: 0, shut: 0, duck: 1, sink: 0, bristle: 0, flash: 0.4, snap: 0.6, recover: 1, ripple: 0, sense: 0.5, memory: 0 }
export const TEMPERAMENT = Object.keys(CALM)
const bump = (x, k) => pow(0.5 + 0.5 * sin(x * 6.283), k)
/** Height of the ring wave at a part, 0..1. */
export const crest = (phase, t, who) => bump(phase - t * who.signal * 0.8, 4)
/** Brightness of the light at a vertex. path: distance from the foot, 0..1 up the stem, running on along each part. 1 is steady. */
export function signal(flex, along, phase, t, who) {
  const path = flex + along * 0.45, sum = max(1, who.run + who.ring + who.spark + who.dots), run = who.run / sum, ring = who.ring / sum, spark = who.spark / sum, dots = who.dots / sum
  const flow = bump(path * who.train - t * who.signal, 2 + who.sharp * who.sharp * 40) * (1.6 + who.sharp * 1.6), dart = bump(path * who.train * 1.7 - t * who.signal * (0.7 + (phase * 7.3 % 1) * 0.9) + phase * 5, 60) * 4
  return ((1 - run - ring - spark - dots) + run * (0.12 + flow) + dots * (0.08 + dart) + ring * (0.12 + 2.2 * crest(phase, t, who)) + spark * (0.1 + 3 * bump(t * who.signal * (0.6 + phase * 2) + phase * 17, 14))) * (1 - who.throb * 0.6 + who.throb * 1.6 * knock(t * who.tempo - flex * 0.12))
}

/** Alien seasons, 0..4 and round again. open: flower/part opening, life: colour saturation, light: glow,
 *  flush/bloom/spore/dormant: smooth phase weights, foliage: leaf scale, fruit/ripe: fruiting cycle, puff: spore swell, fall: leaf fall rate. */
export const SEASONS = ['Flush', 'Bloom', 'Spore', 'Dormant']
const YEAR = {
  open:    [0.68, 1.00, 0.64, 0.34],
  life:    [0.92, 1.00, 0.76, 0.28],
  light:   [0.72, 1.00, 1.48, 0.28],
  flush:   [1.00, 0.00, 0.00, 0.00],
  bloom:   [0.00, 1.00, 0.00, 0.00],
  spore:   [0.00, 0.00, 1.00, 0.00],
  dormant: [0.00, 0.00, 0.00, 1.00],
  foliage: [0.82, 1.00, 0.45, 0.00],
  fruit:   [0.00, 1.00, 1.18, 0.00],
  ripe:    [0.00, 0.18, 1.00, 0.00],
  puff:    [0.65, 1.00, 1.38, 0.32],
  fall:    [0.12, 0.25, 1.00, 0.18],
}
export const season = s => {
  const q = ((s % 4) + 4) % 4, i = Math.floor(q) % 4, t = ss(0.35, 1, q - i), o = { season: q }
  for (const k in YEAR) o[k] = YEAR[k][i] + (YEAR[k][(i + 1) % 4] - YEAR[k][i]) * t
  return o
}

const NIGHT_RE = /night|moon|dusk|dark|void|abyss|cave|lantern|shadow|ghost|star|eye|spore|glow|deep|bath|murk|lum|noct|moth|prism|bell|jelly/i
/** Per-plant seasonal character from its genome and palette (computed once per plant, never per frame).
 *  turn: Spore hue rotation (rad), frost: 0 ashen .. 1 frosted in Dormant, night: 1 keeps glow lit in Dormant, rust: Spore spot tint. */
export function seasonProfile(genome) {
  const src = typeof genome?.palette === 'string' ? PALETTES[genome.palette] ?? PALETTES['Deep lagoon'] : (genome?.palette ?? PALETTES['Deep lagoon'])
  const pal = paint(src, genome?.hue ?? 0), d = pal.disc, st = pal.stem, rm = pal.rim
  const lum = d[0] * 0.3 + d[1] * 0.55 + d[2] * 0.15, rLum = rm[0] * 0.3 + rm[1] * 0.55 + rm[2] * 0.15
  let turn
  if (d[1] >= d[0] && d[1] >= d[2]) turn = -0.95 - 0.35 * rLum // greens and teals turn warm gold and rust
  else if (d[2] > d[0] && d[2] > d[1]) turn = 0.95 + 0.35 * lum // blues turn violet and copper
  else turn = d[1] > d[2] ? -0.6 - 0.3 * lum : 0.65 + 0.35 * rLum // reds and pinks turn plum or burnt amber
  const cool = (d[2] + st[2] - d[0] - st[0]) * 0.65 + lum * 0.35
  const frost = min(1, max(0, 0.35 + cool * 0.85))
  const night = (NIGHT_RE.test(genome?.family ?? '') || genome?.tip === 'lantern' || genome?.palette === 'Void bloom' || genome?.palette === 'Night orchid' || genome?.palette === 'Ultraviolet') ? 1 : 0
  const rust = [min(1, max(0.08, 0.38 + st[0] * 0.45 - frost * 0.14)), min(1, max(0.05, 0.14 + st[1] * 0.25 + frost * 0.04)), min(1, max(0.04, 0.06 + st[2] * 0.35 + frost * 0.14))]
  return { turn, frost, night, rust }
}
const rotHue = (rgb, a) => {
  const c = cos(a), s = sin(a), k = 0.57735027, dotK = (rgb[0] + rgb[1] + rgb[2]) * k * (1 - c) * k
  return [max(0, rgb[0] * c + (k * rgb[2] - k * rgb[1]) * s + dotK), max(0, rgb[1] * c + (k * rgb[0] - k * rgb[2]) * s + dotK), max(0, rgb[2] * c + (k * rgb[1] - k * rgb[0]) * s + dotK)]
}
/** CPU counterpart of the shader's seasonal colour shift (for tests and checks). */
export function seasonColor(rgb, role, yr, prof, spot = 0) {
  const isLeaf = role === ROLE.LEAF || role === ROLE.FALL ? 1 : 0, isFlower = role === ROLE.FLOWER ? 1 : 0, isFruit = role === ROLE.FRUIT ? 1 : 0
  const lum = rgb[0] * 0.3 + rgb[1] * 0.55 + rgb[2] * 0.15
  let c = rgb.slice()
  // Flush: fresh and pale.
  if (yr.flush > 0) { const w = yr.flush * (0.24 + 0.24 * (isLeaf + isFlower)), f = [0.68 * lum + 0.14, 0.86 * lum + 0.18, 0.58 * lum + 0.12]; c = [0, 1, 2].map(i => c[i] + (f[i] - c[i]) * w) }
  // Spore: palette-driven hue turn, rusting and spots; fruit ripens vivid.
  if (yr.spore > 0) {
    const turned = rotHue(c, prof.turn * yr.spore * (0.45 + 0.55 * (isLeaf + isFlower)))
    const rw = yr.spore * (0.25 + 0.35 * isLeaf), sw = spot * yr.spore * (0.45 + 0.45 * isLeaf)
    c = [0, 1, 2].map(i => (turned[i] + (prof.rust[i] * (0.4 + 0.9 * lum) - turned[i]) * rw) * (1 - sw * 0.55) + prof.rust[i] * 0.35 * sw)
  }
  if (isFruit && yr.ripe < 0.5) { const un = (0.5 - yr.ripe) * 2; c = [c[0] * (1 - un * 0.35), min(1, c[1] * (1 + un * 0.18) + un * 0.06), c[2] * (1 - un * 0.28)] }
  // Dormant: ashen or frosted per family palette.
  if (yr.dormant > 0) {
    const ash = [0.88 * lum * 0.72, 0.84 * lum * 0.72, 0.78 * lum * 0.72]
    const ice = [0.8 * (0.35 + 0.55 * lum), 0.89 * (0.35 + 0.55 * lum), 0.98 * (0.35 + 0.55 * lum)]
    const target = [0, 1, 2].map(i => ash[i] + (ice[i] - ash[i]) * prof.frost)
    c = [0, 1, 2].map(i => c[i] + (target[i] - c[i]) * yr.dormant * 0.78)
  }
  return c
}
/** Stable 0..1 hash per pivot so every vertex of one leaf shares the same seasonal shed threshold. */
const leafHash = r => fract(sin(r[0] * 12.9898 + r[1] * 78.233 + r[2] * 37.719 + 1.23) * 43758.5453)
const leafSeasonScale = (yr, r) => {
  const h = leafHash(r)
  return yr.flush * (0.62 + 0.38 * h) + yr.bloom + yr.spore * ss(0.32, 0.72, h) * (0.45 + 0.45 * h)
}

/** One heartbeat: a quick squeeze, a slow release. x in beats. */
const squeeze = x => { const f = x - Math.floor(x); return ss(0, 0.18, f) * (1 - ss(0.18, 0.85, f)) }

/** Two knocks and a rest, like a heart. x in beats. */
export const knock = x => { const f = x - Math.floor(x), k = (a, w) => ss(a, a + w * 0.3, f) * (1 - ss(a + w * 0.3, a + w, f)); return max(k(0, 0.28), k(0.24, 0.42) * 0.7) }

/** p rest position, r pivot, a pivot axis, part 0 stem or 1 part, flex/phase0 from bind(), along 0..1. Returns the living position.
 *  birth (0..1) separates when a vertex is born from flex (how much it sways). role (ROLE.*) selects root/tuber/leaf/flower/fruit/spore laws.
 *  side and tall squeeze or stretch a part about its pivot (a touch); body is { open, side, tall, draw } of the body it rides.
 *  still: a part that does not beat (a stalk rooted in the ground); a stem that does not breathe or throb by itself. ride: what it sits on (rideOf()). */
export function life(p, r, a, part, flex, phase0, along, t, who = CALM, { age = 1, open = 1, draw = 1, side: across = 1, tall: up = 1, body = null, still = 0, birth = flex, role = 0, extra = 0, yr = null, alive = 1 } = {}, ride = null) {
  const q = [p[0] - r[0], p[1] - r[1], p[2] - r[2]], h = q[0] * a[0] + q[1] * a[1] + q[2] * a[2], moves = part && !still ? 1 : 0
  const o = ride ? lift(ride, t, who, age, open, body, yr, alive, draw) : [0, 0, 0]
  // Roots grow outward from their foot (or stilt join on the trunk) as the plant ages, thin at first, never swaying or breathing.
  if (role === ROLE.ROOT) {
    const start = min(0.88, birth), rb = ss(start * 0.82, start * 0.82 + 0.18, age * (1 + 1e-4))
    const lenF = 0.12 + 0.88 * ss(start, 0.95, age), stemF = 0.35 + 0.65 * age, trunkY = ss(0, 0.68, age), tAl = ss(0.10, 0.42, along)
    const sXZ = rb * (stemF + (lenF - stemF) * tAl), sY = rb * (trunkY + (lenF - trunkY) * tAl)
    return [r[0] + q[0] * sXZ + o[0], r[1] + q[1] * sY + o[1], r[2] + q[2] * sXZ + o[2]]
  }
  const born = ss(birth * 0.82, birth * 0.82 + 0.18, age * (1 + 1e-4))
  // Seasonal scale per organ role; at Bloom (yr.bloom === 1) every role equals 1 so rest pose is exact.
  let openRole = open
  if (yr) {
    if (role === ROLE.LEAF) openRole = leafSeasonScale(yr, r) * draw
    else if (role === ROLE.FRUIT) openRole = yr.fruit * draw
    else if (role === ROLE.SPORE) openRole = yr.puff * draw
    else openRole = yr.open * draw
  }
  const stemGirth = role === ROLE.TUBER ? born * (0.22 + 0.78 * ss(0.32, 0.96, age)) : born * (0.35 + 0.65 * age)
  const girth = part ? born * openRole : stemGirth
  const gulp = alive * ((part || still ? 0 : who.breath * 0.17 * bump(flex * who.train - t * who.signal, 4)) + who.throb * (part ? 0.09 : still ? 0 : 0.15) * knock(t * who.tempo - flex * 0.12))
  const b = alive * moves * who.beat * squeeze(t * who.tempo + phase0 - along * 0.22 - flex * 0.15)
  const side = girth * (1 + gulp - b * 0.26) * (part ? across : 1), tall = (part ? girth * up : 1) * (1 + b * 0.16 + (part ? gulp : 0))
  if (!part) return [r[0] + q[0] * side + o[0], r[1] + q[1] * side + o[1], r[2] + q[2] * side + o[2]]
  const oMul = ride?.stem && (role === ROLE.LEAF || role === ROLE.FRUIT) && openRole <= 0 ? 0 : 1
  return [0, 1, 2].map(i => r[i] + (q[i] - a[i] * h) * side + a[i] * h * tall + o[i] * oMul)
}
/** How far the pivot of a piece that rides another has moved with it. A part on a stalk on a stem rides the stem in the data
 *  (ride.tall is then the stalk's share); it also follows the stalk as a touch draws it in or stretches it. */
export function lift(ride, t, who, age, open, body, yr = null, alive = 1, draw = 1) {
  const [gs, gt] = under(ride, t, who, age, body ? body.open : open, body?.side, body?.tall, body ? body.draw : draw, yr, alive), l = Math.hypot(...ride.tall), on = ride.stem && body ? ss(0.2, 0.6, l / (l + Math.hypot(...ride.side) + 1e-9)) : 0
  const cs = on && on * (body.draw * body.side - 1), ct = on && on * (body.draw * body.tall - 1)
  return [0, 1, 2].map(i => ride.side[i] * (gs + cs) + ride.tall[i] * (gt + ct))
}

/** How much the body a piece sits on has grown about its own pivot, across and along (0 at rest): the piece's pivot moves by
 *  ride.side and ride.tall times these. side, tall and draw: how a touch squeezes that body, as in life(). quiet: that body does
 *  not beat (see life()). grows: a stem on a part follows the part's growth, throb and touch, not its closing for the season. */
export function under({ stem, flex, beat, quiet, grows, birth = flex, sheds = 0 }, t, who = CALM, age = 1, open = 1, side = 1, tall = 1, draw = 1, yr = null, alive = 1) {
  const born = ss(birth * 0.82, birth * 0.82 + 0.18, age * (1 + 1e-4)), knocked = knock(t * who.tempo - flex * 0.12)
  if (stem) { const g = born * (0.35 + 0.65 * age) * (1 + alive * (who.breath * 0.17 * bump(flex * who.train - t * who.signal, 4) + who.throb * 0.15 * knocked)) - 1; return [g, g] }
  const pOpen = grows ? draw : (sheds && yr ? yr.foliage * draw : open)
  const girth = born * pOpen, gulp = alive * who.throb * 0.09 * knocked, b = quiet ? 0 : alive * who.beat * squeeze(t * who.tempo + beat)
  return [girth * (1 + gulp - b * 0.26) * side - 1, girth * (1 + gulp + b * 0.16) * tall - 1]
}

/** p position, flex/phase0 from bind(), amp/along/phase from flex(), height of the plant, stir: restlessness a touch adds. Returns the offset. */
export function sway(p, flex, phase0, amp, along, phase, t, height, env = AIR, who = CALM, axis = [0, 1, 0], stir = 0) {
  const dx = cos(env.dir), dz = sin(env.dir), w = env.water, T = t * env.speed
  const travel = (p[0] * dx + p[2] * dz) * 0.35
  const surge = (time, ph) => w * (sin(time * 1.15 - travel + ph) * 0.75 + sin(time * 0.47 - travel * 0.6 + ph * 2) * 0.35) + (1 - w) * (0.42 + 0.34 * sin(time * 1.5 - travel * 2 + ph) + 0.16 * sin(time * 3.7 - travel * 3 + ph * 3))
  const stem = flex * flex * height * (w * 0.055 + (1 - w) * 0.022) * env.strength
  const s0 = surge(T, phase0 * 2)
  const out = [dx * s0 * stem, 0, dz * s0 * stem]
  const side0 = sin(T * 0.9 + phase0 * 6.283) * stem * 0.35
  out[0] -= dz * side0; out[2] += dx * side0
  if (amp > 0) {
    const a = amp * pow(along, 1.35) * env.strength * (w * 1 + (1 - w) * 0.5), ph = phase * 6.283, rate = w * 1.5 + (1 - w) * 2.6
    const s1 = surge(T - along * (w * 0.9 + 0.25), phase * 1.2) * 0.6, whip = sin(T * rate - along * 4.6 + ph) * 0.34, lift = cos(T * rate * 0.73 - along * 3.8 + ph * 1.7) * 0.26
    out[0] += a * (dx * s1 - dz * whip); out[1] += a * lift; out[2] += a * (dz * s1 + dx * whip)
    // Arms that search: each on its own slow, never quite repeating loop, whatever the weather.
    const c = amp * pow(along, 1.2) * (who.restless + stir) * 0.55, u = t * 0.83 + ph * 3, v = along * 3.1, k = amp * pow(along, 1.2) * who.wave * crest(phase, t, who) * 0.6
    out[0] += c * sin(u - v) * cos(t * 0.31 + ph); out[1] += c * 0.7 * sin(u * 0.77 - v * 1.3 + ph * 2); out[2] += c * cos(u * 1.13 - v) * cos(t * 0.27 + ph * 1.6)
    for (let i = 0; i < 3; i++) out[i] += axis[i] * k
  }
  return out
}

const turn = (v, k, a) => { const c = cos(a), s = sin(a), d = (k[0] * v[0] + k[1] * v[1] + k[2] * v[2]) * (1 - c); return [v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * d, v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * d, v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * d] }
/**
 * Where a rootless plant has got to at time t: { o offset of its middle, axis, angle }. r is its radius, s its own number 0..6.28.
 * No state: ask for any moment. Games can use it to find the plant, the camera to follow it.
 */
export function wander(t, who, r0, s) {
  const r = max(r0, 1e-6)
  if (who.roll > 0) { // round a wide loop in gusts, turning as far as it travels
    const Q = r * (3 + who.roam * 6), d = who.roll * r * 0.9 * (t + 0.6 * sin(t * 0.8 + s)), f = d / Q + s
    return { o: [Q * (sin(f) - sin(s)), r * 0.16 * Math.abs(sin(d / r * 0.9)), Q * (cos(f) - cos(s))], axis: [-sin(f), 0, -cos(f)], angle: d / r }
  }
  const a = t * 0.11 + s
  return { o: [who.roam * r * (0.9 * sin(t * 0.19 + s) + 0.4 * sin(t * 0.43 + s * 2)), who.hover * r * (0.2 * sin(t * 0.55 + s) + 0.07 * sin(t * 1.3 + s * 2)), who.roam * r * (0.9 * sin(t * 0.16 + s * 1.3) + 0.35 * sin(t * 0.37 + s))], axis: [cos(a), 0, sin(a)], angle: who.hover * 0.2 * sin(t * 0.47 + s) }
}
/** Carry a point of a rootless plant along. Arms ask for an earlier moment the further out they are, so they trail. */
export function carry(p, along, t, who, c, r, s, follow = false) {
  const late = t - along * (who.roll > 0 ? 0.16 : 1.1), w = wander(late, who, r, s); let v = [p[0] - c[0], p[1] - c[1], p[2] - c[2]]
  if (who.spin) v = turn(v, [0, 1, 0], who.spin * 2.4 * (t - along * 0.35))
  v = turn(v, w.axis, w.angle); const b = follow ? wander(t, who, r, s).o : [0, 0, 0]
  return [c[0] + v[0] + w.o[0] - b[0], c[1] + v[1] + w.o[1], c[2] + v[2] + w.o[2] - b[2]]
}
export const rootless = who => who.hover > 0 || who.roam > 0 || who.roll > 0 || who.spin > 0

// ---- Touch. src/three/material.js repeats this too.
// How far a part draws in, how far tips lean and curl (in swings), seconds a ripple takes to cross the plant's height, seconds to forget.
const SHRINK = 0.62, LEAN = 0.7, CURL = 2.5, WAVE = 1.6, FORGET = 45
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]); return l > 1e-9 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 0, 0] }
/** Seconds a flinch takes: snap 1 is a twitch (0.06 s), 0 a slow wilt (3 s). */
export const snapTime = snap => 3 * 0.02 ** snap
/** One flinch, tau seconds after it reached a spot, from a touch held `held` seconds: it snaps in, stays while the hand stays,
 *  always finishing its snap, then comes back over who.recover seconds. 0..1. */
export function flinch(tau, held, who) { const s = snapTime(who.snap); return ss(0, s, tau) * (1 - ss(0, max(who.recover, 0.05), tau - max(held, s))) }
/** How many touches a plant still remembers at time t. q: mesh.userData.plant, or anything that keeps { touches, touchedAt }. */
export const recall = (q, t) => q?.touches ? q.touches * Math.exp(-max(0, t - q.touchedAt) / FORGET) : 0
/** Count one more touch on a plant at time t (a new contact, not every move). */
export function remember(q, t) { q.touches = recall(q, t) + 1; q.touchedAt = t }
/** How far a plant feels, as a factor on the world's reach. */
export const senses = who => 9 ** (who.sense - 0.5)

/**
 * A touch on mesh m at time t, worked out once. touch: { at: [x, y, z] in the plant's own space, w strength 0..1, began, ended
 * (seconds, on the same clock as t; leave ended out while the hand is still there), echoes: older touches still playing, of the
 * same shape, feel: reach in metres (0.3 of the height), steps: footsteps [[x, z, time, strength]], touches: how many it remembers }.
 * Returns levels 0..1, habit included: near(p, flex) at a point of the plant, body(flex) for the whole plant at that height.
 */
export function touching(m, who, touch, t) {
  const H = m.height, R = max(1e-6, (touch.feel ?? H * 0.3) * senses(who)), zone = R + who.ripple * 2 * H, wave = who.ripple * WAVE, lo = m.min ?? [0, 0, 0], hi = m.max ?? [0, H, 0]
  const habit = 1 / (1 + who.memory * (touch.touches ?? 0) * 0.8), gain = ss(0.5, 0.75, who.sense)
  // Each hand: where it is, how far it is from the plant's box, and the height it touched at.
  const hands = [touch, ...(touch.echoes ?? [])].filter(h => h.at && (h.w ?? 1) > 0).map(({ at: T, w = 1, began = -1e4, ended = Infinity }) => ({ T, w, began, held: ended - began, box: Math.hypot(...[0, 1, 2].map(k => max(0, lo[k] - T[k], T[k] - hi[k]))), up: min(H, max(0, T[1])) / H }))
  const at = (h, d, delay) => h.w * ss(zone, zone * 0.25, d) * flinch(t - h.began - delay, h.held, who)
  // Footsteps are felt through the foot: the whole plant at once, or a wave climbing from the ground.
  const feet = gain > 0 ? (touch.steps ?? []).map(([x, z, s, w]) => [s, w * gain * ss(R * 1.6, R * 0.4, Math.hypot(x, z))]).filter(f => f[1] > 0) : []
  const steps = flex => { let v = 0; for (const [s, a] of feet) v = max(v, a * flinch(t - s - wave * flex, 0, who)); return v }
  return {
    near(p, flex) { let v = steps(flex); for (const h of hands) { const d = Math.hypot(p[0] - h.T[0], p[1] - h.T[1], p[2] - h.T[2]); v = max(v, at(h, d, wave * d / H)) } return v * habit },
    body(flex) { let v = steps(flex); for (const h of hands) v = max(v, at(h, h.box, wave * Math.abs(flex - h.up))); return v * habit },
    /** The latest hand: tips lean and the trunk ducks away from it. */ T: touch.at ?? [0, -1e4, 0],
  }
}
/** How a touch squeezes a part about its pivot: open, side, tall for life() and under(); draw is the share of open left. k: the level times shyness. */
export const recoil = (k, who, open) => { const draw = 1 - k * who.shrink * SHRINK; return { open: open * draw, draw, side: 1 - k * who.shut * 0.5, tall: 1 + k * (who.shut * 0.15 + who.bristle * 0.3) } }
/** Where tips go when touched: they lean away from the hand (towards it when bold), curl in like a fist and stand out. Measured in
 *  the part's own swing, like sway(), so a head given its stalk's swing goes with it. rest: where the vertex rests, swing: its
 *  swing in metres times the level. */
export function flick(rest, T, swing, along, who, H) {
  if (!swing) return [0, 0, 0]
  const hr = Math.hypot(rest[0], rest[2]), c = min(1, max(0, who.shy)), away = norm([rest[0] - T[0], rest[1] - T[1], rest[2] - T[2]]), inward = norm([-rest[0], hr * 0.6 + H * 0.02, -rest[2]]), out = norm([rest[0], hr * 0.6 + H * 0.02, rest[2]])
  const l = swing * along * who.shy * who.duck * LEAN, k = swing * pow(along, 1.5) * c * who.coil * CURL, b = swing * pow(along, 1.2) * c * who.bristle * 1.5
  return [0, 1, 2].map(i => away[i] * l + inward[i] * k + out[i] * b)
}
/** A spine bristles: it turns half way to square out from the stem it is set on. q: the vertex from its pivot, a: its axis,
 *  side: ride.side, from the stem's middle to the pivot. k: the level times shyness. Only a part close to the stem and already
 *  pointing out of it turns, so nothing swings through the stem. */
export function bristle(q, a, side, k, who, H) {
  const o = norm(side), c = [a[1] * o[2] - a[2] * o[1], a[2] * o[0] - a[0] * o[2], a[0] * o[1] - a[1] * o[0]], l = Math.hypot(...c), d = a[0] * o[0] + a[1] * o[1] + a[2] * o[2], r = Math.hypot(...side)
  const th = who.bristle * k * Math.atan2(l, d) * 0.5 * ss(0, 0.05, l) * ss(-0.1, 0.3, d) * ss(0, H * 0.004, r) * ss(H * 0.15, H * 0.06, r)
  return th ? turn(q, c.map(v => v / l), th) : q
}
/** The whole plant flinching at a point p of height flex: it ducks away from the hand at T, shrinks, folds its crown in, stands up,
 *  and sinks. b: the body level. Everything here is a smooth function of where a point is, so nothing comes apart. */
export function cower(p, flex, b, T, who, H) {
  const shy = who.shy, k = b * who.whole, c = min(1, max(0, shy)); if (!(b > 0)) return p
  if (k > 0) {
    const away = norm([-T[0], 0, -T[2]]), d = k * who.duck * min(1, max(-1, shy)) * flex * flex * H * 0.35, s = 1 - k * c * who.shrink * 0.3, f = 1 - k * c * who.coil * flex * 0.45
    p = [(p[0] + away[0] * d) * s * f, (p[1] - d * d / H * 0.5) * s * (1 + k * c * who.bristle * 0.12), (p[2] + away[2] * d) * s * f]
  }
  const hide = b * max(ss(1, 2, shy), who.sink * c); return hide > 0 ? [p[0] * (1 - 0.7 * hide), p[1] * (1 - 0.96 * hide), p[2] * (1 - 0.7 * hide)] : p
}

/** Unpack rise.w (signed Int16 encoding 0..61439 -> still:1, quiet:1, role:3, birth:7, extra:4). */
export function riseFlags(raw = 0) {
  const c = raw < 0 ? raw + 65535 : raw
  return { still: c & 1, quiet: (c >> 1) & 1, role: (c >> 2) & 7, birth: ((c >> 5) & 127) / 127, extra: (c >> 12) & 15 }
}
/** Read the packed pivot of vertex i: { r, a, part, still, role, birth, extra }. */
export function pivot(m, i) {
  const k = m.box / 32767, j = i * 4, code = Math.abs(m.root[j + 3]), u = Math.floor(code / 256) / 127 * 2 - 1, v = code % 256 / 255 * 2 - 1; let x = u, z = v; const y = 1 - Math.abs(u) - Math.abs(v)
  if (y < 0) { x = (1 - Math.abs(v)) * (u < 0 ? -1 : 1); z = (1 - Math.abs(u)) * (v < 0 ? -1 : 1) }
  const l = Math.hypot(x, y, z) || 1, f = riseFlags(m.rise?.[j + 3] ?? 0)
  return { r: [m.root[j] * k, m.root[j + 1] * k, m.root[j + 2] * k], a: [x / l, y / l, z / l], part: m.root[j + 3] > 0 ? 1 : 0, ...f }
}
/** Read what vertex i sits on: { side, tall, stem, flex, beat, quiet, grows, birth, sheds }, or null. */
export function rideOf(m, i) {
  const w = m.ride?.[i * 4 + 3]; if (!w) return null
  const k = m.box / 32767, j = i * 4, f = riseFlags(m.rise?.[j + 3] ?? 0), mag = Math.abs(w) - 1, stem = w > 0
  let flex, birth, beat = 0, sheds = 0
  if (stem) { flex = (mag % 256) / 254; birth = Math.floor(mag / 256) / 127 }
  else {
    const beatLo = mag % 64; birth = (Math.floor(mag / 64) % 64) / 63; flex = Math.floor(mag / 4096) / 6
    sheds = f.extra >= 7 ? 1 : 0; beat = (min(6, f.extra - sheds * 7) * 64 + beatLo) / 447
  }
  return { side: [m.ride[j] * k, m.ride[j + 1] * k, m.ride[j + 2] * k], tall: [m.rise[j] * k, m.rise[j + 1] * k, m.rise[j + 2] * k], stem, flex, beat, quiet: f.quiet, grows: m.root[j + 3] < 0 ? f.still : 0, birth, sheds }
}
/** Read vertex i's place in four dimensions: { o, w, mode }, or null. o: from the vertex to the four-dimensional point it hangs
 *  from (its anchor), w: that point's fourth coordinate, mode 1 seen in perspective, 2 sliced, 3 flat. hyper.w packs w over the mode. */
export function hyperOf(m, i) {
  const c = m.hyper?.[i * 4 + 3], mode = c & 3; if (!mode) return null
  const k = m.box / 32767, j = i * 4; return { o: [m.hyper[j] * k, m.hyper[j + 1] * k, m.hyper[j + 2] * k], w: (c >> 2) * m.box / 8191, mode }
}

/** Animated falling leaf position (matches fallNode in src/three/material.js). Detaches from launch, spirals & tumbles down to
 *  land in litter, rests and fades out before looping. Never parks still in mid-air. */
export function fallPose(p, launch, land, phase, speed, seed, slot, t, age, birth, fall, yr, H, env = AIR) {
  const born = ss(birth * 0.82, birth * 0.82 + 0.18, age * (1 + 1e-4))
  const local = [p[0] - land[0], p[1] - land[1], p[2] - land[2]]
  if (t === 0) return [land[0] + local[0] * born, land[1] + local[1] * born, land[2] + local[2] * born]
  const seasonW = yr ? (yr.flush * 0.25 + yr.bloom * 0.55 + yr.spore * 1.0 + yr.dormant * 0.35) : 0.55
  const active = min(1, max(0, fall * seasonW))
  const on = slot <= active + 1e-4 ? 1 : 0
  const rate = 0.09 + speed * 0.07, u = fract(t * rate + phase)
  const f = on ? min(1, max(0, u / 0.44)) : 1, arc = sin(f * PI), drop = f * 0.78 + f * f * 0.22
  const sc = ss(0, 0.05, u) * (1 - ss(0.58, 0.74, u)) * born * on
  const dx = cos(env.dir), dz = sin(env.dir), drift = env.strength * H * 0.14 * arc
  const swirlR = H * (0.05 + 0.045 * seed) * arc
  const cx = launch[0] + (land[0] - launch[0]) * f + dx * drift + cos(f * 8.2 + seed * 6.283) * swirlR
  const cy = max(land[1], launch[1] + (land[1] - launch[1]) * drop + sin(f * 14 + seed * 11) * 0.024 * H * arc)
  const cz = launch[2] + (land[2] - launch[2]) * f + dz * drift + sin(f * 6.7 + seed * 8.1) * swirlR
  const angY = f * (6.2 + seed * 6.5) * (seed >= 0.5 ? 1 : -1)
  const angT = sin(f * 12.5 + seed * 9) * 1.15 * arc + (1 - f) * (1 - f) * 0.45
  const tiltAx = [cos(seed * 6.283), 0, sin(seed * 6.283)]
  const v = turn(turn(local, tiltAx, angT), [0, 1, 0], angY)
  return [cx + v[0] * sc, cy + v[1] * sc, cz + v[2] * sc]
}

// ---- The fourth dimension. src/three/material.js repeats this too.
/**
 * How far a vertex of a four-dimensional part has moved, at time t, as the part turns through four dimensions about its pivot c.
 * Two turns at once: one tips the part into the fourth dimension through a level direction that drifts round (rate who.hyper),
 * the other rolls it slowly in our own space. What we see is a projection:
 *   mode 1, perspective from an eye `eye` metres out along the fourth axis: nearer is larger, so a tesseract's far cube is the
 *           small inner one, and turning swaps them. Each vertex hangs rigidly from its anchor, so struts and beads stay round.
 *   mode 2, slices: what lies off our space is cut away, so a four-dimensional ball whose middle turns out of our space shrinks
 *           to a point and swells again. The vertex's distance from its anchor is that slice's radius.
 *   mode 3, flat: rigid like mode 1 but seen straight on, so it keeps to the middles of sliced things (a neck holding a ball).
 * p rest position, h from hyperOf(), own the plant's own number (0..6.28). Returns the offset to add to p before life().
 */
export function turn4(p, c, h, t, who, eye, own = 0) {
  const A = [0, 1, 2].map(i => p[i] + h.o[i] - c[i]), see = w => h.mode === 1 ? eye / Math.max(eye - w, eye * 0.2) : 1, s0 = see(h.w), d = A.map(v => v / s0)
  const f = own + t * 0.07, u = [cos(f), 0, sin(f)], v = [-sin(f), 0, cos(f)], th = t * who.hyper * 0.55, be = th * 0.3
  const du = d[0] * u[0] + d[2] * u[2], dv = d[0] * v[0] + d[2] * v[2], w2 = du * sin(th) + h.w * cos(th), u2 = du * cos(th) - h.w * sin(th), v2 = dv * cos(be) - d[1] * sin(be), y2 = dv * sin(be) + d[1] * cos(be)
  const s1 = see(w2), out = [(u[0] * u2 + v[0] * v2) * s1 - A[0], y2 * s1 - A[1], (u[2] * u2 + v[2] * v2) * s1 - A[2]]
  if (h.mode === 2) { const l2 = h.o[0] ** 2 + h.o[1] ** 2 + h.o[2] ** 2, k = Math.sqrt(max(0, l2 + h.w * h.w - w2 * w2) / max(l2, 1e-12)) - 1; for (let i = 0; i < 3; i++) out[i] -= h.o[i] * k }
  return out
}

/** Pose a whole mesh on the CPU (offline pictures, GLB export). state: { time, age, season, env, follow, touch }: follow keeps a wandering
 *  plant in the middle; touch (see touching()) makes it flinch. */
export function pose(m, { time = 0, age = 1, season: s = 1, env = m.water ? WATER : AIR, follow = true, touch = null } = {}) {
  const P = new Float32Array(m.position.length), b = m.bind, q = 1 / 65535, g = m.genome.genes, who = { ...CALM, ...g }, yr = season(s), { open } = yr, free = rootless(who), B = m.body
  const stage = g?.stage ?? 0.4, fallenV = g?.fallen ?? 0, dead = max(ss(0.72, 0.86, stage), ss(0.3, 0.9, fallenV)), alive = 1 - dead, effAge = age * (0.24 + 0.76 * ss(0, 0.35, stage)), fallAmt = dead > 0.5 ? 0 : (g?.fall ?? 0)
  const felt = touch && touching(m, who, touch, time), turns = who.hyper && m.hyper, hasFall = fallAmt > 0 && time !== 0
  const still = !felt && !turns && !hasFall && effAge === 1 && yr.bloom === 1 && !who.breath && !who.beat && !who.wave && !who.throb, shy = min(1, max(0, who.shy)), H = m.height
  const liveWho = alive < 1 ? { ...who, restless: who.restless * alive, wave: who.wave * alive } : who
  const boxK = m.box / 32767
  for (let i = 0; i < m.count; i++) {
    const rest = [m.position[i * 3], m.position[i * 3 + 1], m.position[i * 3 + 2]], f = b[i * 4] * q, h0 = b[i * 4 + 1] * q, al = m.skin[i * 4 + 3] / 255, amp = b[i * 4 + 2] * q; let p = rest, axis, own = 0, ampScale = 1
    const fl = m.rise ? riseFlags(m.rise[i * 4 + 3]) : { still: 0, quiet: 0, role: 0, birth: f, extra: 0 }
    if (fl.role === ROLE.FALL) {
      const j = i * 4, launch = [m.root[j] * boxK, m.root[j + 1] * boxK, m.root[j + 2] * boxK], land = [m.rise[j] * boxK, m.rise[j + 1] * boxK, m.rise[j + 2] * boxK]
      p = fallPose(rest, launch, land, h0, amp, b[j + 3] * q, fl.extra / 14, time, effAge, fl.birth, fallAmt, yr, H, env)
      if (free) p = carry(p, al, time, liveWho, B.c, B.r, B.s, follow)
      P.set(p, i * 3); continue
    }
    if (!still) {
      const { r, a, part, still: calm, role, birth, extra } = pivot(m, i), ride = rideOf(m, i), hy = turns && hyperOf(m, i); axis = a
      if (part) {
        if (role === ROLE.LEAF) ampScale = leafSeasonScale(yr, r)
        else if (role === ROLE.FRUIT) ampScale = yr.fruit
      }
      // A four-dimensional part turns first: the turned shape is what then lives, beats and is touched.
      if (hy) { const d = turn4(rest, r, hy, time, who, m.eye, B.s); p = [p[0] + d[0], p[1] + d[1], p[2] + d[2]] }
      if (!felt) p = life(p, r, a, part, f, h0, al, time, who, { age: effAge, open, draw: 1, still: calm, birth, role, extra, yr, alive }, ride)
      else {
        // A part draws in as a whole, as it feels the touch at its pivot; one that rides another follows that body as it feels it
        // at the body's own pivot. Tips feel it where they rest, so a head and the stalk tip it sits on agree.
        own = felt.near(rest, f); const k = felt.near(r, f), o = recoil(k * shy, who, open); if (ride) o.body = recoil(felt.near([0, 1, 2].map(c => r[c] - ride.side[c] - ride.tall[c]), f) * shy, who, open)
        p = life(p, r, a, part, f, h0, al, time, who, { age: effAge, ...o, still: calm, birth, role, extra, yr, alive }, ride)
        // Spines: stiff parts set straight on a stem turn out from it.
        if (part && who.bristle && k * shy > 0 && amp < 0.02 && ride?.stem && !ride.tall.some(v => v)) {
          const rp = lift(ride, time, who, effAge, open, o.body, yr, alive, o.draw).map((x, c) => x + r[c]), d = bristle([p[0] - rp[0], p[1] - rp[1], p[2] - rp[2]], a, ride.side, k * shy * (1 - ss(0, 0.02, amp)), who, H)
          p = [rp[0] + d[0], rp[1] + d[1], rp[2] + d[2]]
        }
      }
    }
    const d = sway(p, f, h0, amp * m.reach * effAge * ampScale, al, b[i * 4 + 3] * q, time, H, env, liveWho, axis, own * Math.abs(who.shy) * 0.8); p = [p[0] + d[0], p[1] + d[1], p[2] + d[2]]
    if (felt) { const k = flick(rest, felt.T, amp * m.reach * own, al, who, H); p = cower([p[0] + k[0], p[1] + k[1], p[2] + k[2]], f, felt.body(f), felt.T, who, H) }
    if (free) p = carry(p, al, time, liveWho, B.c, B.r, B.s, follow); P.set(p, i * 3)
  }
  return P
}
