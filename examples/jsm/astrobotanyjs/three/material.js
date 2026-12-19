// Plant materials. Three for the whole world (solid, thin, glass); what differs between plants lives in attributes and in mesh.userData.plant.
import * as THREE from 'three/webgpu'
import { vec2, attribute, buffer, If, instanceIndex, instancedBufferAttribute, instancedDynamicBufferAttribute, Loop, mat4, positionWorld, uniformArray, normalLocal, atan, cameraViewMatrix, cos, cross, dFdx, dFdy, dot, float, Fn, mix, modelScale, modelWorldMatrixInverse, normalGeometry, normalView, positionGeometry, positionLocal, positionView, positionViewDirection, pow, reflect, sin, smoothstep, texture, transformNormal, uniform, varying, varyingProperty, vec3, vec4 } from 'three/tsl'
import { detailTexture, SPECK } from './detail.js'
import { CALM, recall, remember, ROLE, season, seasonProfile } from '../motion.js'

/** Time for every plant. rate 0 holds it still, 2 runs it double; step by adding to t. */
export const clock = { t: 0, rate: 1, last: 0 }
const clockNode = uniform(0).onRenderUpdate(frame => { const d = Math.min(0.1, Math.max(0, frame.time - clock.last)); clock.last = frame.time; clock.t += d * clock.rate; return clock.t })
/** Ways of looking at a plant. */
export const VIEWS = { Full: 0, Clay: 1, Light: 2, Outline: 3 }
/** Footsteps: where something touched the ground, and when. Ground plants light up there and fade. Call step(x, z). */
const STEPS = 24, steps = uniformArray(Array.from({ length: STEPS }, () => new THREE.Vector4(0, 0, -99, 0)), 'vec4'); let stepAt = 0
export function step(x, z, strength = 1) { steps.array[stepAt].set(x, z, clock.t, strength); stepAt = (stepAt + 1) % STEPS }
/** Shared knobs. Set .value on any of them at any time. */
export const world = {
  /** 0 air, 1 water; -1 lets each plant use its own element. */ medium: uniform(-1), strength: uniform(1), direction: uniform(0.4), 
  /** Brightness of bioluminescence. */ glow: uniform(1), /** How much the light travels, 0 steady. */ pulse: uniform(1), /** Fine surface detail. */ detail: uniform(1), time: clockNode,
  /** One of VIEWS. */ view: uniform(0), /** 0 keeps wandering plants on the spot. */ free: uniform(1),
  /** Something near: a hand, a player. xyz in world space, w its strength 0..1. Set it yourself, or use touch() and release(). */ touch: uniform(new THREE.Vector4(0, -999, 0, 0)), /** How far a touch is felt, metres. */ feel: uniform(1),
  /** When the touch began and ended, on clock.t; an end still to come (1e9) while the hand is there. The default plays no flinch: plants follow world.touch as it moves. */ touchTime: uniform(new THREE.Vector2(-1e4, 1e9)),
  /** Footsteps: how wide each glows, metres, and how long it takes to fade, seconds. */ stepSize: uniform(0.45), stepFade: uniform(4),
  /** Age of everything, 0 sprout to 1 grown; multiplies each plant's own. */ age: uniform(1),
  /** The season, set by setSeason(0..4). seasonA = (flush, bloom, spore, dormant), seasonB = (foliage, fruit, ripe, puff). */
  season: uniform(1), open: uniform(1), vigour: uniform(1), light: uniform(1),
  seasonA: uniform(new THREE.Vector4(0, 1, 0, 0)), seasonB: uniform(new THREE.Vector4(1, 1, 0.18, 1)), seasonFall: uniform(0.25),
  /** Where the main light comes from, world space: frost glints towards it. */ sun: uniform(new THREE.Vector3(-0.62, 1.15, 0.75).normalize()),
}
/** A field's copies may each carry an instanced attribute 'vary' (vec2): x 0..1 how far along its rhythms it is, times seconds,
 *  so copies do not breathe, beat and glow in step; y -1..1 how far its colour turns round the wheel, times hue radians. */
export const VARY = { seconds: 40, hue: 0.5 }

// How surfaces of other matter look. shade below runs the same laws on numbers, so tests can check them: change both together.
// FILM: a thin film (soap, oil, a beetle's shell) reflects from both its faces and the two interfere, so its colour follows its
//       thickness and the angle it is seen at. waves: red, green and blue in micrometres; n its index; d thickness, from..to per species.
// LAVA: molten light crawls down its seams in slow bands and flickers. crawl: how much the detail bends the bands, bands per height,
//       and their speed (per second); flicker: two rates and how hard, in patches a fifth of the plant across; low and span: the
//       darkest share and how far the bands brighten above it.
// GLINT: a frost grain is a small mirror turned its own way: tilt, the least and the extra lean of its mirror (radians, as a
//        share of the normal); sharp, how narrow its glint is; slant, how much of it shows only when the surface is seen edge on.
const FILM = { waves: [0.65, 0.54, 0.45], n: 1.33, from: 0.2, to: 0.6 }, LAVA = { crawl: [0.8, 2.5, 0.1], flicker: [9.1, 3.3, 0.22], low: 0.6, span: 0.8 }, GLINT = { tilt: [0.25, 0.35], sharp: 40, slant: 0.65 }
export const shade = {
  /** Light reflected by a film d micrometres thick seen at facing (the cosine of the angle): [r, g, b] 0..1. 0 thick is black. */
  film(facing, d) { const c = Math.sqrt(1 - (1 - facing * facing) / FILM.n ** 2), o = 2 * FILM.n * d * c; return FILM.waves.map(l => 0.5 - 0.5 * Math.cos(6.283 * o / l)) },
  /** The slow bands of molten light at time t, 0..1: cloud from the detail texture, up 0..1 up the plant. They move down. */
  crawl(t, cloud, up) { const [a, b, s] = LAVA.crawl; return 0.5 + 0.5 * Math.sin(6.283 * (cloud * a + up * b + t * s)) },
  /** How bright molten light is at time t at [x, y, z] (in plant heights): the bands, flickering in patches. 1 on average. */
  lava(t, cloud, [x, y, z]) { const [f, g, k] = LAVA.flicker; return (LAVA.low + LAVA.span * shade.crawl(t, cloud, y)) * (1 + k * Math.sin(t * f + x * 4.1 + y * 6.3) * Math.sin(t * g + z * 5.2 - y * 3.7)) },
  /** Glint of a frost grain: lined up 1 (its mirror sends the light into the eye) .. 0, facing as for film. */
  glint(lined, facing) { return Math.max(0, lined) ** GLINT.sharp * (1 - GLINT.slant + GLINT.slant * (1 - facing)) },
}
const filmNode = (facing, d) => { const c = float(1).sub(float(1).sub(facing.mul(facing)).div(FILM.n ** 2)).max(0).sqrt(), o = d.mul(c).mul(2 * FILM.n * 6.283); return vec3(...FILM.waves.map(l => o.div(l))).cos().mul(-0.5).add(0.5) }
/** 0 Flush, 1 Bloom, 2 Spore, 3 Dormant, 4 Flush again. Fractions fall between. */
export function setSeason(s) {
  const y = season(s)
  world.season.value = y.season; world.open.value = y.open; world.vigour.value = y.life; world.light.value = y.light
  world.seasonA.value.set(y.flush, y.bloom, y.spore, y.dormant)
  world.seasonB.value.set(y.foliage, y.fruit, y.ripe, y.puff)
  world.seasonFall.value = y.fall
}
const plant = (key, fallback) => uniform(fallback).onObjectUpdate(({ object }) => object.userData.plant?.[key] ?? fallback)
/** How much of some matter a plant carries: its own fact if set, else its gene, else 0. */
const matter = key => uniform(0).onObjectUpdate(({ object }) => object.userData.plant?.[key] ?? object.userData.plant?.genome?.genes?.[key] ?? 0)
const dial = (key, fallback = 0) => uniform(fallback).onObjectUpdate(({ object }) => { const q = object.userData.plant; return q?.[key] ?? q?.genome?.genes?.[key] ?? fallback })
const seasonFact = object => { const q = object.userData.plant; if (!q) return { turn: 0, frost: 0.4, night: 0, rust: [0.4, 0.16, 0.08] }; return q._season ??= seasonProfile(q.genome) }
const seasonProfNode = () => uniform(new THREE.Vector4(0, 0.4, 0, 0)).onObjectUpdate(({ object }, self) => { const p = seasonFact(object); self.value.set(p.turn, p.frost, p.night, 0) })
const seasonRustNode = () => uniform(new THREE.Vector3(0.4, 0.16, 0.08)).onObjectUpdate(({ object }, self) => { self.value.fromArray(seasonFact(object).rust) })

/** How much the footsteps light a point, 0..1.5. For your own ground material too. */
export const stepGlow = Fn(([at]) => { const sum = float(0).toVar(); Loop(STEPS, ({ i }) => { const s = steps.element(i), age = world.time.sub(s.z), d = at.xz.sub(s.xy).length(); sum.addAssign(s.w.mul(smoothstep(world.stepSize, 0, d).max(1e-4).pow(1.5)).mul(smoothstep(world.stepFade, 0, age)).mul(age.greaterThanEqual(0).select(1, 0))) }); return sum.min(1.5) })
const plantVector = key => uniform(new THREE.Vector3()).onObjectUpdate(({ object }, self) => self.value.fromArray(object.userData.plant?.[key] ?? [0, 0, 0]))

// Touches that have let go but still play where they were, so a hand passing over leaves a trail that recovers behind it.
// Two vec4 each: x, y, z, strength and began, ended. See touching() in src/motion.js.
const ECHOES = 3, echoes = uniformArray(Array.from({ length: ECHOES * 2 }, () => new THREE.Vector4(0, -999, 0, 0)), 'vec4'), busy = new Array(ECHOES).fill(-1); let holding = false, lasts = 26
const echo = (any = false) => {
  let i = busy.findIndex(t => t <= clock.t); if (i < 0 && !any) return false; if (i < 0) i = busy.indexOf(Math.min(...busy))
  echoes.array[i * 2].copy(world.touch.value); echoes.array[i * 2 + 1].set(world.touchTime.value.x, Math.min(world.touchTime.value.y, clock.t), 0, 0); busy[i] = clock.t + lasts; return true
}
/**
 * A hand, a player, anything near the plants at x, y, z (world space). Call it as it moves; call release() when it has gone.
 * A touch begins where it arrives and plays every plant's flinch from there; gone further than half the reach, it starts again
 * at the new spot and the old one recovers behind it. plant: the mesh it is near, so it can get used to you (memory).
 */
export function touch(x, y, z, strength = 1, plant = null) {
  const v = world.touch.value, q = plant?.userData.plant, moved = holding && Math.hypot(x - v.x, y - v.y, z - v.z) > world.feel.value * 0.5
  if (q) lasts = (q.recover ?? 20) + (q.ripple ?? 1) * 3.2 + 3.2
  if (holding && !moved) { v.w = strength; return }
  if (holding && !echo()) { v.set(x, y, z, strength); return } // nowhere to leave the old spot: the touch slides along instead
  if (!holding) { if (v.w > 0 && clock.t < world.touchTime.value.y + lasts) echo(true); if (q) remember(q, clock.t) }
  holding = true; world.touchTime.value.set(clock.t, 1e9); v.set(x, y, z, strength)
}
/** The hand has gone: every plant recovers where it was last touched. */
export function release() { if (holding) { holding = false; world.touchTime.value.y = clock.t } }
/** Forget every touch at once, as when a new plant takes the stage. */
export function clearTouches() { holding = false; world.touch.value.w = 0; world.touchTime.value.set(-1e4, 1e9); for (const v of echoes.array) v.w = 0; busy.fill(-1) }

/**
 * The matrix of the copy being drawn, when an InstancedMesh draws it; null for a lone plant. Decided per object as the shader is
 * built, the way three.js reads instance matrices, so a plant is posed in its own frame and only then turned, sized and placed.
 */
const instanceMatrixOf = builder => {
  const o = builder.object, M = o?.isInstancedMesh && o.instanceMatrix?.isInstancedBufferAttribute ? o.instanceMatrix : null; if (!M) return null
  builder.objectSpecific = true; const n = Math.max(M.count, 1)
  if (M.usage !== THREE.DynamicDrawUsage && n * 64 <= builder.getUniformBufferLimit()) return buffer(M.array, 'mat4', n).element(instanceIndex)
  // Columns that view the same buffer three.js binds for the instances, so the copy takes no extra vertex buffer.
  const f = M.usage === THREE.DynamicDrawUsage ? instancedDynamicBufferAttribute : instancedBufferAttribute
  return mat4(...[0, 4, 8, 12].map(o => f(new THREE.InterleavedBufferAttribute(M, 4, o))))
}
/** A point in a copy's own frame: the inverse of an affine matrix, from its columns. */
const intoCopy = (M, p) => { const a = M.element(0).xyz, b = M.element(1).xyz, c = M.element(2).xyz, r0 = cross(b, c), r1 = cross(c, a), r2 = cross(a, b), q = p.sub(M.element(3).xyz), det = a.dot(r0); return vec3(r0.dot(q), r1.dot(q), r2.dot(q)).div(det.abs().max(1e-12).mul(det.lessThan(0).select(-1, 1))) }

/** The motion law of src/motion.js in TSL. Keep the two the same. W: this copy's own time (see VARY). Gusts keep the world's
 *  time, so they still travel through a field; a copy's own flutter and search run on its own. */
const swayNode = Fn(([p, bind, along, height, reach, water, restless, W]) => {
  const dx = cos(world.direction), dz = sin(world.direction), w = water, air = float(1).sub(w), T = world.time, travel = p.x.mul(dx).add(p.z.mul(dz)).mul(0.35)
  const surge = (t, ph) => w.mul(sin(t.mul(1.15).sub(travel).add(ph)).mul(0.75).add(sin(t.mul(0.47).sub(travel.mul(0.6)).add(ph.mul(2))).mul(0.35))).add(air.mul(sin(t.mul(1.5).sub(travel.mul(2)).add(ph)).mul(0.34).add(0.42).add(sin(t.mul(3.7).sub(travel.mul(3)).add(ph.mul(3))).mul(0.16))))
  const stem = bind.x.mul(bind.x).mul(height).mul(w.mul(0.055).add(air.mul(0.022))).mul(world.strength), s0 = surge(T, bind.y.mul(2)).mul(stem), side0 = sin(W.mul(0.9).add(bind.y.mul(6.283))).mul(stem).mul(0.35)
  const a = bind.z.mul(reach).mul(pow(along.max(1e-4), 1.35)).mul(world.strength).mul(w.add(air.mul(0.5))), ph = bind.w.mul(6.283), rate = w.mul(1.5).add(air.mul(2.6))
  const s1 = surge(T.sub(along.mul(w.mul(0.9).add(0.25))), bind.w.mul(1.2)).mul(0.6), whip = sin(W.mul(rate).sub(along.mul(4.6)).add(ph)).mul(0.34), lift = cos(W.mul(rate).mul(0.73).sub(along.mul(3.8)).add(ph.mul(1.7))).mul(0.26)
  const c = bind.z.mul(reach).mul(pow(along.max(1e-4), 1.2)).mul(restless).mul(0.55), R = W, su = R.mul(0.83).add(ph.mul(3)), sv = along.mul(3.1)
  const search = vec3(sin(su.sub(sv)).mul(cos(R.mul(0.31).add(ph))), sin(su.mul(0.77).sub(sv.mul(1.3)).add(ph.mul(2))).mul(0.7), cos(su.mul(1.13).sub(sv)).mul(cos(R.mul(0.27).add(ph.mul(1.6))))).mul(c)
  return search.add(vec3(dx.mul(s0).sub(dz.mul(side0)).add(a.mul(dx.mul(s1).sub(dz.mul(whip)))), a.mul(lift), dz.mul(s0).add(dx.mul(side0)).add(a.mul(dz.mul(s1).add(dx.mul(whip))))))
})

const ss = (a, b, x) => { const t = x.sub(a).div(float(b).sub(a)).saturate(); return t.mul(t).mul(float(3).sub(t.mul(2))) }
const peak = (x, k) => pow(sin(x.mul(6.283)).mul(0.5).add(0.5).max(1e-4), k)
/** knock() of src/motion.js. */
const knockNode = x => { const f = x.fract(), k = (a, w) => ss(a, a + w * 0.3, f).mul(float(1).sub(ss(a + w * 0.3, a + w, f))); return k(0, 0.28).max(k(0.24, 0.42).mul(0.7)) }
/** life() of src/motion.js. Separates birth from sway flex and applies per-role age and seasonal curves (root, tuber, leaf, flower, fruit, spore). */
const leafScaleNode = r => {
  const lh = sin(r.x.mul(12.9898).add(r.y.mul(78.233)).add(r.z.mul(37.719)).add(1.23)).mul(43758.5453).fract()
  return world.seasonA.x.mul(lh.mul(0.38).add(0.62)).add(world.seasonA.y).add(world.seasonA.z.mul(ss(0.32, 0.72, lh)).mul(lh.mul(0.45).add(0.45)))
}
const lifeNode = ({ p, r, a, part, still, flex, birth, phase0, along, isRoot, isLeaf, isFruit, isTuber, isSpore, breath, beat, tempo, age, open, draw, side: across, tall: up, throb, rate, train, alive, t }) => {
  const q = p.sub(r).toVar(), h = q.dot(a).toVar()
  const born = ss(birth.mul(0.82), birth.mul(0.82).add(0.18), age.mul(1.0001))
  const openRole = mix(mix(mix(open, leafScaleNode(r).mul(draw), isLeaf), world.seasonB.y.mul(draw), isFruit), world.seasonB.w.mul(draw), isSpore)
  const stemGirth = mix(born.mul(age.mul(0.65).add(0.35)), born.mul(ss(0.32, 0.96, age).mul(0.78).add(0.22)), isTuber)
  const girth = mix(stemGirth, born.mul(openRole), part).toVar()
  const calm = float(1).sub(still), gulp = alive.mul(float(1).sub(part).mul(calm).mul(breath).mul(0.17).mul(peak(flex.mul(train).sub(t.mul(rate)), 4)).add(throb.mul(mix(calm.mul(0.15), 0.09, part)).mul(knockNode(t.mul(tempo).sub(flex.mul(0.12)))))).toVar()
  const x = t.mul(tempo).add(phase0).sub(along.mul(0.22)).sub(flex.mul(0.15)).fract(), b = alive.mul(part).mul(calm).mul(beat).mul(ss(0, 0.18, x)).mul(float(1).sub(ss(0.18, 0.85, x))).toVar()
  const side = girth.mul(gulp.add(1).sub(b.mul(0.26))).mul(mix(1, across, part)), tall = mix(girth.mul(gulp.add(1)), girth.mul(up).mul(b.mul(0.16).add(1).add(gulp)), part)
  const normalPos = r.add(q.sub(a.mul(h)).mul(side)).add(a.mul(h).mul(tall))
  // Roots grow outward from their foot (or trunk join for stilts) with age, never swaying or breathing.
  const rStart = birth.min(0.88), rBorn = ss(rStart.mul(0.82), rStart.mul(0.82).add(0.18), age.mul(1.0001))
  const rLenF = ss(rStart, 0.95, age).mul(0.88).add(0.12), rStemF = age.mul(0.65).add(0.35), rTrunkY = ss(0, 0.68, age), rAl = ss(0.1, 0.42, along)
  const rSxz = rBorn.mul(mix(rStemF, rLenF, rAl)), rSy = rBorn.mul(mix(rTrunkY, rLenF, rAl))
  const rootPos = r.add(vec3(q.x.mul(rSxz), q.y.mul(rSy), q.z.mul(rSxz)))
  return mix(normalPos, rootPos, isRoot)
}
/** under() of src/motion.js: how much the body a piece sits on has grown, across (x) and along (y). quiet: that body does not beat;
 *  grows: a stem on a part follows only its growth, throb and touch; sheds: parent part sheds in Spore/Dormant. */
const underNode = ({ stem, quiet, grows, sheds, flex, birth, beat, breath, pulse, tempo, age, open, draw, side, tall, throb, rate, train, alive, t }) => {
  const born = ss(birth.mul(0.82), birth.mul(0.82).add(0.18), age.mul(1.0001)), knocked = knockNode(t.mul(tempo).sub(flex.mul(0.12)))
  const g = born.mul(age.mul(0.65).add(0.35)).mul(alive.mul(breath.mul(0.17).mul(peak(flex.mul(train).sub(t.mul(rate)), 4)).add(throb.mul(0.15).mul(knocked))).add(1)).sub(1)
  const x = t.mul(tempo).add(beat).fract(), b = alive.mul(pulse).mul(float(1).sub(quiet)).mul(ss(0, 0.18, x)).mul(float(1).sub(ss(0.18, 0.85, x)))
  const pOpen = mix(mix(open, world.seasonB.x.mul(draw), sheds), draw, grows), girth = born.mul(pOpen), gulp = alive.mul(throb).mul(0.09).mul(knocked).add(1)
  return mix(vec2(girth.mul(gulp.sub(b.mul(0.26))).mul(side).sub(1), girth.mul(gulp.add(b.mul(0.16))).mul(tall).sub(1)), vec2(g, g), stem)
}
const turnNode = (v, k, a) => { const c = cos(a), s = sin(a); return v.mul(c).add(cross(k, v).mul(s)).add(k.mul(k.dot(v)).mul(float(1).sub(c))) }
/** turn4() of src/motion.js: how far a four-dimensional vertex has moved at rest. hyper: its packed attribute; c its pivot.
 *  Mode 1 perspective, 2 slices, 3 flat (rigid, no perspective). */
const turn4Node = (hyper, c, box, eye, rate, own, t) => {
  const code = hyper.w.mul(32767).round(), q = code.div(4).floor(), mode = code.sub(q.mul(4)), w = q.div(8191).mul(box), o = hyper.xyz.mul(box), A = positionGeometry.add(o).sub(c)
  const E = eye.max(1e-4), see = v => mode.equal(1).select(E.div(E.sub(v).max(E.mul(0.2))), float(1)), d = A.div(see(w)).toVar()
  const f = own.add(t.mul(0.07)), u = vec3(cos(f), 0, sin(f)), v = vec3(sin(f).negate(), 0, cos(f)), th = t.mul(rate).mul(0.55), be = th.mul(0.3)
  const du = d.x.mul(u.x).add(d.z.mul(u.z)), dv = d.x.mul(v.x).add(d.z.mul(v.z)), w2 = du.mul(sin(th)).add(w.mul(cos(th))).toVar(), u2 = du.mul(cos(th)).sub(w.mul(sin(th))), v2 = dv.mul(cos(be)).sub(d.y.mul(sin(be))), y2 = dv.mul(sin(be)).add(d.y.mul(cos(be)))
  const l2 = o.dot(o), k = l2.add(w.mul(w)).sub(w2.mul(w2)).max(0).div(l2.max(1e-12)).sqrt().sub(1)
  const out = vec3(u.x.mul(u2).add(v.x.mul(v2)), y2, u.z.mul(u2).add(v.z.mul(v2))).mul(see(w2)).sub(A).sub(o.mul(k).mul(mode.equal(2).select(1, 0)))
  return out.mul(mode.greaterThan(0.5).select(1, 0))
}
/** wander() and carry() of src/motion.js: returns the moved point, and turns the normal with it. */
const carryNode = (p, along, hover, roam, roll, spin, c, r0, s, t) => {
  const r = r0.max(1e-6), rolls = roll.greaterThan(0), late = t.sub(along.mul(rolls.select(0.16, 1.1))).toVar()
  const Q = r.mul(roam.mul(6).add(3)), d = roll.mul(r).mul(0.9).mul(late.add(sin(late.mul(0.8).add(s)).mul(0.6))), f = d.div(Q).add(s), a = late.mul(0.11).add(s), S = (k, j = 1) => sin(late.mul(k).add(s.mul(j)))
  const o = rolls.select(vec3(Q.mul(sin(f).sub(sin(s))), r.mul(0.16).mul(sin(d.div(r).mul(0.9)).abs()), Q.mul(cos(f).sub(cos(s)))), vec3(roam.mul(r).mul(S(0.19).mul(0.9).add(S(0.43, 2).mul(0.4))), hover.mul(r).mul(S(0.55).mul(0.2).add(S(1.3, 2).mul(0.07))), roam.mul(r).mul(S(0.16, 1.3).mul(0.9).add(S(0.37).mul(0.35)))))
  const axis = rolls.select(vec3(sin(f).negate(), 0, cos(f).negate()), vec3(cos(a), 0, sin(a))).toVar(), angle = rolls.select(d.div(r), hover.mul(0.2).mul(S(0.47))).toVar(), yaw = spin.mul(2.4).mul(t.sub(along.mul(0.35))).toVar(), both = v => turnNode(turnNode(v, vec3(0, 1, 0), yaw), axis, angle)
  normalLocal.assign(both(normalLocal))
  return c.add(both(p.sub(c))).add(o.mul(vec3(world.free, 1, world.free)))
}
const crestNode = (phase, rate, t) => pow(sin(phase.sub(t.mul(rate).mul(0.8)).mul(6.283)).mul(0.5).add(0.5).max(1e-4), 4)
/** signal() of src/motion.js. */
const signalNode = ({ flex, along, phase, run, dots, ring, spark, rate, train, sharp, throb, tempo, t }) => {
  const sum = run.add(ring).add(spark).add(dots).max(1), a = run.div(sum), b = ring.div(sum), c = spark.div(sum), d = dots.div(sum), path = flex.add(along.mul(0.45)).mul(train).toVar()
  const flow = peak(path.sub(t.mul(rate)), sharp.mul(sharp).mul(40).add(2)).mul(sharp.mul(1.6).add(1.6)), dart = peak(path.mul(1.7).sub(t.mul(rate).mul(phase.mul(7.3).fract().mul(0.9).add(0.7))).add(phase.mul(5)), 60).mul(4)
  const wink = peak(t.mul(rate).mul(phase.mul(2).add(0.6)).add(phase.mul(17)), 14).mul(3).add(0.1)
  return float(1).sub(a).sub(b).sub(c).sub(d).add(a.mul(flow.add(0.12))).add(d.mul(dart.add(0.08))).add(b.mul(crestNode(phase, rate, t).mul(2.2).add(0.12))).add(c.mul(wink)).mul(float(1).sub(throb.mul(0.6)).add(throb.mul(1.6).mul(knockNode(t.mul(tempo).sub(flex.mul(0.12))))))
}
/** The packed pivot axis. */
const unfold = Fn(([w]) => { const code = w.abs().mul(32767).add(0.5).floor(), hi = code.div(256).floor(), u = hi.div(127).mul(2).sub(1), v = code.sub(hi.mul(256)).div(255).mul(2).sub(1), y = float(1).sub(u.abs()).sub(v.abs()), low = y.lessThan(0); return vec3(low.select(float(1).sub(v.abs()).mul(u.lessThan(0).select(-1, 1)), u), y, low.select(float(1).sub(u.abs()).mul(v.lessThan(0).select(-1, 1)), v)).normalize() })

/** use(vary) for a geometry that carries the instanced attribute 'vary', else none: a geometry without it builds as it always did. */
const varied = (use, none) => Fn(builder => builder.geometry?.hasAttribute('vary') ? use(attribute('vary', 'vec2')) : none)()

/** Bend the shading normal by a height, from screen derivatives. */
const bump = Fn(([height, n]) => { const px = dFdx(positionView), py = dFdy(positionView), r1 = cross(py, n), r2 = cross(n, px), det = dot(px, r1), g = det.sign().mul(dFdx(height).mul(r1).add(dFdy(height).mul(r2))); return det.abs().add(1e-12).mul(n).sub(g).normalize() })

/**
 * plantMaterial(kind, growing, copy) -> node material for one of a plant's three lists (solid, thin, glass).
 * copy: for plants drawn as copies by something else (a field): { matrix, phase, age, touch } as nodes. matrix turns, sizes and
 * places the posed plant; phase (seconds) and age (0..1, times the plant's own) differ per copy, so neighbours do not move in
 * step; touch false leaves out the hand and the footsteps. Without it, a lone Mesh is posed as it stands and an InstancedMesh's
 * copies are posed in the plant's own frame, then turned, sized and placed by their matrices.
 */
export function plantMaterial(kind = 'solid', growing = false, copy = null) {
  const glass = kind === 'glass', m = new THREE.MeshSSSNodeMaterial({ side: kind === 'solid' ? THREE.FrontSide : THREE.DoubleSide, transparent: glass, depthWrite: !glass })
  const ink = attribute('ink', 'vec4'), glow = attribute('glow', 'vec4'), skin = attribute('skin', 'vec4'), bind = attribute('bind', 'vec4')
  const height = plant('height', 1), reach = plant('reach', 0.5), own = plant('water', 0), water = mix(world.medium, own, world.medium.lessThan(0).select(1, 0))
  const root = attribute('root', 'vec4'), part = root.w.greaterThan(0).select(1, 0), box = plant('box', 1), pivot = root.xyz.mul(box), restless = plant('restless', 0), grown = world.age.mul(plant('age', 1)).mul(copy?.age ?? 1), rate = plant('signal', 0.3), tempo = plant('tempo', 0.3), train = plant('train', 2.2), throb = plant('throb', 0), hover = plant('hover', 0), roam = plant('roam', 0), roll = plant('roll', 0), spin = plant('spin', 0), moving = hover.add(roam).add(roll).add(spin)
  const ride = attribute('ride', 'vec4'), rise = attribute('rise', 'vec4'), sits = ride.w.abs().greaterThan(0).select(1, 0)
  // rise.w packs still:1, quiet:1, role:3, birth:7, extra:4 (0..61439 folded into signed Int16; see riseFlags() in src/motion.js).
  const rRaw = rise.w.mul(32767).round(), rCode = rRaw.lessThan(0).select(rRaw.add(65535), rRaw)
  const rExtra = rCode.div(4096).floor(), rRem1 = rCode.sub(rExtra.mul(4096)), birth7 = rRem1.div(32).floor(), birth = birth7.div(127)
  const rRem2 = rRem1.sub(birth7.mul(32)), role = rRem2.div(4).floor(), bits = rRem2.sub(role.mul(4)), quiet = bits.div(2).floor(), still = bits.sub(quiet.mul(2)), grows = still.mul(float(1).sub(part))
  // ride.w packs stem (+) or part (-) over ridden flex & birth (and beat low bits for parts; see rideOf()).
  const rStem = ride.w.greaterThan(0).select(1, 0), rMag = ride.w.abs().mul(32767).round().sub(1).max(0)
  const sBirthQ = rMag.div(256).floor(), sBirth = sBirthQ.div(127), sFlex = rMag.sub(sBirthQ.mul(256)).div(254)
  const pFlex3 = rMag.div(4096).floor(), pRem = rMag.sub(pFlex3.mul(4096)), pBirth6 = pRem.div(64).floor(), pBeatLo = pRem.sub(pBirth6.mul(64))
  const pSheds = rExtra.greaterThanEqual(7).select(1, 0), pBeatHi = rExtra.sub(pSheds.mul(7)).min(6), pBeat = pBeatHi.mul(64).add(pBeatLo).div(447)
  const rFlex = mix(pFlex3.div(6), sFlex, rStem), rBirth = mix(pBirth6.div(63), sBirth, rStem)
  const isRole = k => role.sub(k).abs().lessThan(0.5).select(float(1), float(0))
  const isRoot = isRole(ROLE.ROOT), isLeaf = isRole(ROLE.LEAF), isFlower = isRole(ROLE.FLOWER), isFruit = isRole(ROLE.FRUIT), isTuber = isRole(ROLE.TUBER), isSpore = isRole(ROLE.SPORE), isFall = isRole(ROLE.FALL)
  const stageVal = dial('stage', 0.4), fallenVal = dial('fallen', 0), deadAmt = ss(0.72, 0.86, stageVal).max(ss(0.3, 0.9, fallenVal)), aliveAmt = float(1).sub(deadAmt)
  const effAge = grown.mul(ss(0, 0.35, stageVal).mul(0.76).add(0.24)), fallAmt = dial('fall', 0).mul(deadAmt.lessThan(0.5).select(1, 0))
  const seasonProf = seasonProfNode(), seasonRust = seasonRustNode()
  const hyper = attribute('hyper', 'vec4'), spin4 = plant('hyper', 0), eye = plant('eye', 1)
  // Each copy keeps its own time: in the vertex stage directly, in the pixel stage handed down. Touch and footsteps keep the world's.
  const ownNow = copy ? world.time.add(copy.phase) : varied(v => world.time.add(v.x.mul(VARY.seconds)), world.time)
  const nowLit = copy ? world.time.add(varying(copy.phase)) : ownNow, now = nowLit, touchy = !copy || copy.touch === true

  // Touch: touching(), recoil(), flick(), bristle() and cower() of src/motion.js. All in the plant's own space: the hand is taken
  // into each copy's frame, so each plant of a field feels it where it stands.
  const C = k => plant(k, CALM[k]), shy = C('shy'), shyC = shy.clamp(0, 1), whole = C('whole'), shrink = C('shrink'), coil = C('coil'), shut = C('shut'), duck = C('duck'), sink = C('sink'), bristle = C('bristle'), flash = C('flash'), recover = C('recover'), ripple = C('ripple'), sense = C('sense'), memory = C('memory')
  const touches = uniform(0).onObjectUpdate(({ object }) => recall(object.userData.plant, clock.t)), lo = plantVector('lo'), hi = plantVector('hi')
  const R = world.feel.mul(pow(float(9), sense.sub(0.5))).div(modelScale.x.abs().max(1e-6)).max(1e-6), zone = R.add(ripple.mul(height).mul(2)), wave = ripple.mul(1.6), snapT = pow(float(0.02), C('snap')).mul(3)
  const flinchNode = (tau, held) => ss(0, snapT, tau).mul(float(1).sub(ss(0, recover.max(0.05), tau.sub(held.max(snapT)))))
  const rb = pivot.sub(ride.xyz.add(rise.xyz).mul(box))
  const vTouchFall = varyingProperty('vec3', 'vTouchFall'), vFallU = vTouchFall.x, vLeafFade = vTouchFall.y, lit = vTouchFall.z, safe = v => v.div(v.length().max(1e-6))
  const recoilNode = k => { const draw = float(1).sub(k.mul(shrink).mul(0.62)); return { draw, open: world.open.mul(draw), side: float(1).sub(k.mul(shut).mul(0.5)), tall: k.mul(shut.mul(0.15).add(bristle.mul(0.3))).add(1) } }

  m.positionNode = Fn((_, builder) => {
    const now = ownNow, M = copy?.matrix ?? instanceMatrixOf(builder), local = v => { const q = modelWorldMatrixInverse.mul(vec4(v, 1)).xyz; return M ? intoCopy(M, q) : q }
    // One hand: its level where the vertex rests, at its pivot, at the pivot of the body it rides, and for the whole plant at its height.
    const hand = (Tw, w, began, ended) => {
      const h = local(Tw), at = (d, delay) => ss(zone, zone.mul(0.25), d).mul(flinchNode(world.time.sub(began).sub(delay), ended.sub(began))), far = q => h.sub(q).length()
      const dr = far(positionGeometry), dp = far(pivot), db = far(rb), out = lo.sub(h).max(h.sub(hi)).max(0).length(), up = h.y.clamp(0, height).div(height)
      return vec4(at(dr, dr.mul(wave).div(height)), at(dp, dp.mul(wave).div(height)), at(db, db.mul(wave).div(height)), at(out, wave.mul(bind.x.sub(up).abs()))).mul(w)
    }
    // Footsteps are felt through the foot, by plants that sense far.
    const gain = ss(0.5, 0.75, sense), feet = Fn(() => { const sum = float(0).toVar(); If(gain.greaterThan(0), () => { Loop(STEPS, ({ i }) => { const s = steps.element(i), S = local(vec3(s.x, 0, s.y)); sum.assign(sum.max(s.w.mul(ss(R.mul(1.6), R.mul(0.4), S.xz.length())).mul(flinchNode(world.time.sub(s.z).sub(wave.mul(bind.x)), float(0))))) }) }); return sum.mul(gain) })
    const feltNode = Fn(() => { const l = hand(world.touch.xyz, world.touch.w, world.touchTime.x, world.touchTime.y).toVar(); Loop(ECHOES, ({ i }) => { const a = echoes.element(i.mul(2)), b = echoes.element(i.mul(2).add(1)); l.assign(l.max(hand(a.xyz, a.w, b.x, b.y))) }); return l.max(feet()).div(memory.mul(touches).mul(0.8).add(1)) })
    const p = positionLocal.toVar()
    vTouchFall.assign(vec3(0, 1, 0)) // fall progress, leaf fade and touch share one output (WebGPU allows 16)
    // Animated falling leaves: detach from canopy pivot, spiral/tumble/flutter down to litter, settle and fade, then loop.
    If(isFall.greaterThan(0.5), () => {
      const launch = pivot, land = rise.xyz.mul(box), loc = positionGeometry.sub(land)
      const seasonW = world.seasonA.x.mul(0.25).add(world.seasonA.y.mul(0.55)).add(world.seasonA.z).add(world.seasonA.w.mul(0.35))
      const active = fallAmt.mul(seasonW).saturate(), slot = rExtra.div(14), on = active.add(1e-4).greaterThanEqual(slot).select(float(1), float(0))
      const fBorn = ss(birth.mul(0.82), birth.mul(0.82).add(0.18), effAge.mul(1.0001))
      const rateF = bind.z.mul(0.07).add(0.09), u = now.mul(rateF).add(bind.y).fract().toVar()
      vFallU.assign(u)
      const f = mix(float(1), u.div(0.44).saturate(), on), arc = sin(f.mul(Math.PI)), drop = f.mul(0.78).add(f.mul(f).mul(0.22))
      const sc = ss(0, 0.05, u).mul(float(1).sub(ss(0.58, 0.74, u))).mul(fBorn).mul(on)
      const dx = cos(world.direction), dz = sin(world.direction), drift = world.strength.mul(height).mul(0.14).mul(arc)
      const sd = bind.w, swirlR = height.mul(sd.mul(0.045).add(0.05)).mul(arc)
      const cx = mix(launch.x, land.x, f).add(dx.mul(drift)).add(cos(f.mul(8.2).add(sd.mul(6.283))).mul(swirlR))
      const cy = mix(launch.y, land.y, drop).add(sin(f.mul(14).add(sd.mul(11))).mul(0.024).mul(height).mul(arc)).max(land.y)
      const cz = mix(launch.z, land.z, f).add(dz.mul(drift)).add(sin(f.mul(6.7).add(sd.mul(8.1))).mul(swirlR))
      const angY = f.mul(sd.mul(6.5).add(6.2)).mul(sd.greaterThanEqual(0.5).select(float(1), float(-1)))
      const angT = sin(f.mul(12.5).add(sd.mul(9))).mul(1.15).mul(arc).add(float(1).sub(f).mul(float(1).sub(f)).mul(0.45))
      const tiltAx = vec3(cos(sd.mul(6.283)), 0, sin(sd.mul(6.283)))
      const rotV = turnNode(turnNode(loc, tiltAx, angT), vec3(0, 1, 0), angY)
      normalLocal.assign(turnNode(turnNode(normalLocal, tiltAx, angT), vec3(0, 1, 0), angY))
      p.assign(vec3(cx, cy, cz).add(rotV.mul(sc)))
    })
    If(isFall.lessThan(0.5), () => {
      const felt = touchy ? feltNode().toVar() : vec4(0), k = felt.y.mul(shyC).toVar(), me = recoilNode(k), body = recoilNode(felt.z.mul(shyC)); if (touchy) lit.assign(felt.x)
      const leafSc = leafScaleNode(pivot).toVar()
      vLeafFade.assign(mix(float(1), leafSc, isLeaf))
      const ampScale = mix(float(1), mix(mix(float(1), leafSc, isLeaf), world.seasonB.y, isFruit), part).toVar()
      // A four-dimensional part turns first: the turned shape is what then lives, beats and is touched.
      const turned = positionGeometry.add(turn4Node(hyper, pivot, box, eye, spin4, plant('own', 0), now).mul(spin4.greaterThan(0).select(1, 0)))
      const axis = unfold(root.w).toVar()
      p.assign(lifeNode({ p: turned, r: pivot, a: axis, part, still, flex: bind.x, birth, phase0: bind.y, along: skin.w, isRoot, isLeaf, isFruit, isTuber, isSpore, breath: plant('breath', 0), beat: plant('beat', 0), tempo, age: effAge, open: me.open, draw: me.draw, side: me.side, tall: me.tall, throb, rate, train, alive: aliveAmt, t: now }))
      const g = underNode({ stem: rStem, quiet, grows, sheds: pSheds, flex: rFlex, birth: rBirth, beat: pBeat, breath: plant('breath', 0), pulse: plant('beat', 0), tempo, age: effAge, open: body.open, draw: body.draw, side: body.side, tall: body.tall, throb, rate, train, alive: aliveAmt, t: now })
      // A head on a stalk on a stem rides the stem in the data: it follows the stalk as the touch draws it in or stretches it (lift()).
      const l = rise.xyz.length(), on = rStem.mul(ss(0.2, 0.6, l.div(l.add(ride.xyz.length()).add(1e-9))))
      const shedZero = part.mul(rStem).mul(isLeaf.add(isFruit).min(1)).mul(ampScale.lessThanEqual(0).select(1, 0))
      const lift = ride.xyz.mul(g.x.add(on.mul(body.draw.mul(body.side).sub(1)))).add(rise.xyz.mul(g.y.add(on.mul(body.draw.mul(body.tall).sub(1))))).mul(box).mul(sits).mul(float(1).sub(shedZero)).toVar()
      p.addAssign(lift)
      // Spines: stiff parts set straight on a stem turn out from it.
      if (touchy) If(bristle.mul(shyC).greaterThan(0), () => {
        const rp = pivot.add(lift), o = safe(ride.xyz), c = cross(axis, o), cl = c.length(), d = axis.dot(o), r = ride.xyz.mul(box).length(), spine = part.mul(rStem).mul(l.lessThan(1e-6).select(1, 0)).mul(float(1).sub(ss(0, 0.02, bind.z)))
        p.assign(rp.add(turnNode(p.sub(rp), c.div(cl.max(1e-6)), bristle.mul(k).mul(spine).mul(atan(cl, d.add(cl.lessThan(1e-6).select(1, 0)))).mul(0.5).mul(ss(0, 0.05, cl)).mul(ss(-0.1, 0.3, d)).mul(ss(0, height.mul(0.004), r)).mul(ss(height.mul(0.15), height.mul(0.06), r)))))
      })
      p.addAssign(swayNode(p, bind, skin.w, height, reach.mul(effAge).mul(ampScale), water, restless.mul(aliveAmt).add(felt.x.mul(shy.abs()).mul(0.8)), now))
      p.addAssign(axis.mul(bind.z.mul(reach).mul(effAge).mul(ampScale)).mul(pow(skin.w.max(1e-4), 1.2)).mul(plant('wave', 0)).mul(aliveAmt).mul(crestNode(bind.w, rate, now)).mul(0.6))
      if (touchy) {
        // Tips lean away (towards the hand when bold), curl in and stand out, in their own swing, so a head goes with its stalk.
        const T = local(world.touch.xyz), rest = positionGeometry, hr = rest.xz.length(), swing = bind.z.mul(reach).mul(felt.x), high = hr.mul(0.6).add(height.mul(0.02)), al = skin.w.max(1e-4)
        p.addAssign(safe(rest.sub(T)).mul(swing.mul(skin.w).mul(shy).mul(duck).mul(0.7)).add(safe(vec3(rest.x.negate(), high, rest.z.negate())).mul(swing.mul(pow(al, 1.5)).mul(shyC).mul(coil).mul(2.5))).add(safe(vec3(rest.x, high, rest.z)).mul(swing.mul(pow(al, 1.2)).mul(shyC).mul(bristle).mul(1.5))))
        // The whole plant: ducks away, shrinks, folds its crown in, stands up, sinks into the ground. Smooth in where a point is.
        const b = felt.w, kb = b.mul(whole), away = safe(vec3(T.x.negate(), 0, T.z.negate())), d = kb.mul(duck).mul(shy.clamp(-1, 1)).mul(bind.x.mul(bind.x)).mul(height).mul(0.35), sb = float(1).sub(kb.mul(shyC).mul(shrink).mul(0.3)), fb = float(1).sub(kb.mul(shyC).mul(coil).mul(bind.x).mul(0.45))
        const q = p.toVar(); q.assign(vec3(q.x.add(away.x.mul(d)).mul(sb).mul(fb), q.y.sub(d.mul(d).div(height).mul(0.5)).mul(sb).mul(kb.mul(shyC).mul(bristle).mul(0.12).add(1)), q.z.add(away.z.mul(d)).mul(sb).mul(fb)))
        p.assign(mix(q, q.mul(vec3(0.3, 0.04, 0.3)), b.mul(smoothstep(1, 2, shy).max(sink.mul(shyC)))))
      }
    })
    If(moving.greaterThan(0), () => { p.assign(carryNode(p, skin.w, hover, roam, roll, spin, plantVector('centre'), plant('radius', 1), plant('own', 0), now)) })
    if (!M) return p
    // Only now the copy's turn, size and place. An InstancedMesh's normals three.js has already turned; a field's are turned here.
    if (copy) normalLocal.assign(transformNormal(normalLocal, M))
    return M.mul(vec4(p, 1)).xyz
  })()

  // While a plant grows, what is not born yet is cut away using birth (independent of sway flex). Only then, because cutting costs early depth.
  // WebGPU allows 16 vertex outputs, so the leaf-fall flag, its seed and the growth cut share one.
  const vPack = varying(vec3(isFall, bind.w, growing ? effAge.sub(birth.mul(0.82)) : float(0)))
  if (growing) m.maskNode = vPack.z.greaterThan(0.004)

  // Organ role weights carried to fragment stage for per-plant seasonal colour turn, spots, fruit ripening, frost/ash and leaf fade.
  const vRole = varying(vec4(isLeaf, isFlower, isFruit, isSpore)), vIsFall = vPack.x, vFallSeed = vPack.y
  const vIsLeaf = vRole.x.add(vIsFall).min(1), vIsFlower = vRole.y, vIsFruit = vRole.z, vIsSpore = vRole.w

  // Fine detail, laid on in the plant's own space so it does not swim when the plant moves.
  const q = positionGeometry.div(height), nrm = normalGeometry.abs().max(1e-4).pow(4), wsum = nrm.x.add(nrm.y).add(nrm.z), W = nrm.div(wsum), map = detailTexture(), tri = k => texture(map, q.zy.mul(k)).mul(W.x).add(texture(map, q.xz.mul(k)).mul(W.y)).add(texture(map, q.xy.mul(k)).mul(W.z))
  const d = tri(6).toVar(), soft = skin.x, gloss = skin.y, pearl = skin.z, inked = ink.xyz.mul(ink.xyz), k = world.detail
  // A field's copies may turn their colour a little round the wheel (see VARY); seasons turn each palette its own way.
  const raw = varied(v => turnNode(inked, vec3(0.57735), v.y.mul(VARY.hue)), inked), lum = raw.dot(vec3(0.3, 0.55, 0.15))
  // Flush: fresh & pale. Bloom: saturated. Spore: palette-driven hue turn, rusting & spots. Dormant: ashen or frosted.
  const flushCol = vec3(lum.mul(0.68).add(0.14), lum.mul(0.86).add(0.18), lum.mul(0.58).add(0.12))
  const afterFlush = mix(raw, flushCol, world.seasonA.x.mul(vIsLeaf.add(vIsFlower).mul(0.24).add(0.24)))
  const turnedCol = turnNode(afterFlush, vec3(0.57735), seasonProf.x.mul(world.seasonA.z).mul(vIsLeaf.add(vIsFlower).mul(0.55).add(0.45))).max(0)
  const spots = ss(0.6, 0.78, d.y).mul(world.seasonA.z).mul(vIsLeaf.mul(0.45).add(0.45))
  const rustMix = mix(turnedCol, seasonRust.mul(lum.mul(0.9).add(0.4)), world.seasonA.z.mul(vIsLeaf.mul(0.35).add(0.25)))
  const afterSpore = mix(rustMix, seasonRust.mul(0.35), spots.mul(0.55))
  // Unripe fruit shifts greenish in Bloom, then deepens vivid as it ripens in Spore.
  const unripe = float(0.5).sub(world.seasonB.z).max(0).mul(2).mul(vIsFruit)
  const afterFruit = vec3(afterSpore.x.mul(float(1).sub(unripe.mul(0.35))), afterSpore.y.mul(unripe.mul(0.18).add(1)).add(unripe.mul(0.06)).min(1), afterSpore.z.mul(float(1).sub(unripe.mul(0.28))))
  // Leaves fade dry as they shrink toward their pivots in Spore/Dormant.
  const fadeDry = ss(0.45, 0.05, vLeafFade).mul(vIsLeaf).mul(world.seasonA.z.add(world.seasonA.w).saturate())
  const afterFade = mix(afterFruit, vec3(0.38, 0.28, 0.18).mul(lum.add(0.2)), fadeDry.mul(0.75))
  const dormAsh = vec3(0.88, 0.84, 0.78).mul(lum.mul(0.72)), dormIce = vec3(0.8, 0.89, 0.98).mul(lum.mul(0.55).add(0.35))
  const dormCol = mix(dormAsh, dormIce, seasonProf.y.mul(normalGeometry.y.saturate().mul(0.45).add(0.55)))
  const base = mix(afterFade, dormCol, world.seasonA.w.mul(0.78).mul(aliveAmt))
  // edge: rim kept off 0 for the powers below, whose base must not reach 0 on the graphics card.
  const facing = normalView.dot(positionViewDirection).saturate(), rim = float(1).sub(facing), edge = rim.max(1e-4)
  const tone = d.x.sub(0.5).mul(0.55).add(d.y.sub(0.5).mul(0.22)).add(d.z.mul(0.14)).mul(k).add(1)
  // Pearl shifts hue with the angle, like the inside of a shell. From 0.4 up it turns into a thin film (FILM): where the skin is
  // soft it swirls and flows like soap or oil, where it is hard it is even like a beetle's shell. Each species has its own thickness.
  const shell = vec3(sin(facing.mul(9)), sin(facing.mul(9).add(2.1)), sin(facing.mul(9).add(4.2))).mul(0.3).add(0.85)
  const thick = plant('own', 0).mul(0.618).fract().mul(FILM.to - FILM.from).add(FILM.from).add(d.x.sub(0.5).mul(soft.mul(0.5).add(0.1))).add(sin(now.mul(0.25).add(d.x.mul(8))).mul(soft).mul(0.05)).add(varied(v => v.y.mul(0.06), float(0)))
  const paint = mix(base.mul(tone).mul(mix(vec3(1), shell, pearl)), filmNode(facing, thick).mul(1.1).add(0.06).mul(tone), ss(0.4, 0.95, pearl).mul(0.75))
  // Frost (its gene, plus seasonal frost in Dormant for cool/pale palettes): pale grains glint as small mirrors.
  const sFrost = world.seasonA.w.mul(seasonProf.y).mul(normalGeometry.y.saturate().mul(0.7).add(0.3)).mul(aliveAmt)
  const grain = matter('frost').mul(ss(0.55, 0.85, ink.xyz.dot(vec3(0.2, 0.3, 0.5)))).add(sFrost.mul(0.55)).saturate().mul(ss(0.12, 0.3, d.w)).toVar(), seed = d.w.sub(SPECK).div(1 - SPECK).saturate()
  let body = mix(paint, vec3(0.92, 0.96, 1), grain.mul(0.6))
  // Bubbles and crystal: a bright rim where the surface turns away, and just inside it the light split into faint colours.
  if (glass) body = mix(mix(body, body.mul(0.6).add(filmNode(facing, soft.mul(0.4).add(0.9)).mul(0.55)), rim.mul(gloss).mul(0.3)), vec3(1), pow(edge, 3).mul(gloss).mul(0.55))
  body = body.toVar()
  const is = v => float(1).sub(world.view.sub(v).abs().min(1)), clay = is(1), outline = is(3) // views as weights, not branches, so the detail is read once
  m.colorNode = vec4(mix(mix(body, body.mul(0.75).add(0.25), pow(edge, 3).mul(soft).mul(0.45)).mul(float(1).sub(is(2)).sub(outline)), vec3(0.42), clay), 1)
  const rough = mix(0.82, glass ? 0.05 : 0.16, gloss).add(d.x.sub(0.5).mul(0.25).mul(k)).clamp(0.06, 1)
  m.aoNode = ink.w; m.roughnessNode = mix(rough, 0.4, grain) // broad frost sparkle: mirror-sharp grains flashed on and off as plants swayed; m.metalnessNode = pearl.mul(0.55).max(grain.mul(0.5))
  // A grain tilts its mirror. The two directions across the normal are not normalised, so nothing breaks where it lines up with them.
  const bumped = bump(d.x.mul(0.5).add(d.y.mul(0.35)).sub(d.z.mul(0.3)).mul(height).mul(0.0035).mul(k).mul(float(1).sub(pearl)), normalView).toVar(), across = cross(bumped, vec3(0.31, 0.95, 0.07)), turn = seed.mul(43.98)
  m.normalNode = bumped.add(across.mul(cos(turn)).add(cross(bumped, across).mul(sin(turn))).mul(seed.mul(7.3).fract().mul(GLINT.tilt[1]).add(GLINT.tilt[0])).mul(grain)).normalize()
  m.thicknessColorNode = body.mul(soft).mul(1.25).mul(is(0)); m.thicknessDistortionNode = float(0.35); m.thicknessAmbientNode = soft.mul(0.07); m.thicknessAttenuationNode = float(1); m.thicknessPowerNode = float(2.4); m.thicknessScaleNode = float(1.3)
  // Light is a signal that travels: see signal(). Veins carry it under any skin.
  const beat = signalNode({ flex: bind.x, along: skin.w, phase: bind.w, run: plant('run', 0), dots: plant('dots', 0), ring: plant('ring', 0), spark: plant('spark', 0), rate, train, sharp: plant('sharp', 0.4), throb, tempo, t: nowLit }), along = bind.x.add(skin.w.mul(0.45))
  const vein = pow(d.z.max(1e-4), 5).mul(plant('veins', 0)).mul(float(1).sub(part.mul(0.75))).mul(smoothstep(0.35, 1, sin(along.mul(train).sub(nowLit.mul(rate)).mul(6.283)).mul(0.5).add(0.5)).mul(1.5).add(0.25))
  // Molten (its gene): the light of hot seams crawls down them in slow bands and flickers (LAVA), burning yellower where it is brightest.
  const [ca, cb, cs] = LAVA.crawl, [fa, fb, fk] = LAVA.flicker, heat = matter('molten').mul(ss(0.3, 0.7, glow.x.sub(glow.z))).mul(world.pulse).saturate()
  const crawl = sin(d.x.mul(ca).add(q.y.mul(cb)).add(nowLit.mul(cs)).mul(6.283)).mul(0.5).add(0.5), lava = crawl.mul(LAVA.span).add(LAVA.low).mul(sin(nowLit.mul(fa).add(q.x.mul(4.1)).add(q.y.mul(6.3))).mul(sin(nowLit.mul(fb).add(q.z.mul(5.2)).sub(q.y.mul(3.7)))).mul(fk).add(1))
  const hot = glow.xyz.mul(glow.xyz).add(vec3(0, 0.3, 0.08).mul(crawl.mul(heat).mul(glow.x)))
  // Falling flame-leaves flicker in flight, gutter dim on landing, then relight as embers on the litter before fading out.
  const fl1 = sin(now.mul(2.2).add(vFallSeed.mul(31))), fl2 = sin(now.mul(2.9).add(vFallSeed.mul(43))) // slow: under 1 flash a second (photosensitive safety)
  const fallEmber = mix(mix(fl1.mul(fl1).mul(0.55).add(0.85), float(0.25), ss(0.40, 0.47, vFallU)), fl2.mul(fl2).mul(1.35).add(0.65), ss(0.47, 0.53, vFallU)).mul(float(1).sub(ss(0.58, 0.72, vFallU)))
  const fallGlowMul = mix(float(1), fallEmber, vIsFall)
  // Night-bloomers keep their glow in Dormant; ripe fruit and puffing spores blaze in Spore; dead plants extinguish glow.
  const seasonLight = mix(world.light, float(0.95), seasonProf.z.mul(world.seasonA.w))
  const fruitGlow = vIsFruit.mul(ss(0.35, 0.95, world.seasonB.z)).mul(glow.w.mul(0.4).add(0.5)).mul(inked.add(vec3(0.28, 0.14, 0.04)))
  const sporeBoost = float(1).add(vIsSpore.mul(world.seasonA.z).mul(0.95))
  // Footsteps light what grows low, for a while (measured above each plant's own root so hills glow too).
  const trail = touchy ? stepGlow(positionWorld).mul(smoothstep(world.stepSize.mul(4), 0, positionGeometry.y.max(0))) : float(0)
  // A touch brightens the light a little; flash makes it flare, or go dark below 0.
  const light = plantVector('vein').mul(trail).mul(1.1).add(hot.mul(glow.w).mul(mix(1, beat, world.pulse)).mul(mix(1, lava, heat)).mul(sporeBoost).mul(fallGlowMul)).add(fruitGlow).add(plantVector('vein').mul(vein)).mul(world.glow).mul(seasonLight).mul(aliveAmt).mul(touchy ? lit.mul(flash).mul(flash.greaterThan(0).select(6.25, 1)).add(1).max(0) : 1).toVar()
  // A frost grain lined up between the main light and the eye flashes (GLINT): bright enough to bloom, as a hard highlight would.
  const sun = world.sun.div(world.sun.length().max(1e-6)), glint = pow(reflect(positionViewDirection.negate(), normalView).dot(cameraViewMatrix.mul(vec4(sun, 0)).xyz).max(1e-4), GLINT.sharp).mul(rim.mul(GLINT.slant).add(1 - GLINT.slant)).mul(grain).mul(1.2)
  m.emissiveNode = light.add(glint).mul(float(1).sub(clay).sub(outline))
  // Glass is clearest face on and closes up at its edges and where it glows.
  if (glass) m.opacityNode = mix(0.75, 0.1, soft).add(pow(edge, 2.2).mul(0.7)).add(glow.w.mul(0.5)).saturate()
  // X-ray skin: 0 opaque -> wax -> smoked glass -> 1 ghost skin with glowing veins and inner organs showing.
  // Every pow base and divisor is clamped above zero so WebGPU never produces a NaN fragment.
  const xray = uniform(0).onObjectUpdate(({ object }) => {
    const p = object.userData.plant, v = p?.xray ?? p?.genome?.genes?.xray ?? 0
    return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0
  })
  const xWax = smoothstep(0.0, 0.38, xray), xSmoke = smoothstep(0.32, 0.72, xray), xGhost = smoothstep(0.62, 1.0, xray)
  const xRim = rim.clamp(0, 1).max(1e-4), xFace = facing.clamp(0, 1).max(1e-4), xVeinCol = plantVector('vein')
  const xDZ = d.z.clamp(0, 1).max(1e-4), xDY = d.y.clamp(0, 1).max(1e-4), xDW = d.w.clamp(0, 1).max(1e-4)
  const xFineZ = tri(13).z.clamp(0, 1).max(1e-4)
  const xNet = pow(xDZ, 4.0).add(pow(xFineZ, 6.0).mul(0.65))
  const xBeat = smoothstep(0.2, 1.0, sin(along.mul(train).sub(nowLit.mul(rate)).mul(6.283)).mul(0.5).add(0.5)).mul(1.3).add(0.35).mul(knockNode(nowLit.mul(tempo).sub(bind.x.mul(0.12))).mul(0.5).add(0.85))
  const xCore = pow(xFace, 2.2).mul(mix(pow(xDY, 1.5).mul(0.55).add(0.45), pow(xDW, 1.8).mul(0.75).add(float(1).sub(smoothstep(0.0, 0.7, skin.w)).mul(0.45)), part))
  const xFresnel = pow(xRim, mix(3.0, 1.85, xGhost))
  const xOrgan = glass ? float(0) : smoothstep(0.25, 0.55, glow.w)
  const xShell = float(1).sub(xOrgan)
  const xSoft = mix(soft, soft.max(0.78), xWax.mul(xShell))
  const xWaxCol = mix(body, body.mul(0.92).add(xVeinCol.mul(0.08)), xWax.mul(0.5))
  const xSmokeCol = mix(xWaxCol, body.mul(0.32).add(xVeinCol.mul(0.22)), xSmoke.mul(xShell))
  const xGhostCol = mix(xSmokeCol, xVeinCol.mul(0.45).add(body.mul(0.25)).mul(xFresnel.mul(1.25).add(0.2)), xGhost.mul(xShell))
  const xCol = mix(m.colorNode.xyz, xGhostCol.add(xVeinCol.mul(xFresnel).mul(xSmoke.mul(0.35).add(xGhost.mul(0.55))).mul(xShell)), xray)
  m.colorNode = vec4(mix(m.colorNode.xyz, xCol, is(0)), 1)
  m.roughnessNode = mix(m.roughnessNode, mix(0.38, 0.09, xSmoke), xWax.mul(xShell)).clamp(0.06, 1)
  const xThick = body.mul(xSoft).mul(mix(1.25, 2.4, xWax)).add(xVeinCol.mul(xSmoke.mul(0.65).add(xGhost.mul(0.45))).mul(xShell))
  m.thicknessColorNode = mix(m.thicknessColorNode, xThick, xray).mul(is(0))
  m.thicknessAmbientNode = mix(m.thicknessAmbientNode, xSoft.mul(0.32), xWax)
  m.thicknessScaleNode = mix(m.thicknessScaleNode, float(2.5), xWax)
  const xGlowVein = xVeinCol.mul(xNet).mul(xBeat).mul(xWax.mul(0.16).add(xSmoke.mul(0.65)).add(xGhost.mul(1.25))).mul(xShell)
  const xGlowRim = xVeinCol.mul(xFresnel).mul(xSmoke.mul(0.18).add(xGhost.mul(0.85))).mul(xShell)
  const xGlowCore = xVeinCol.mul(xCore).mul(xBeat).mul(xSmoke.mul(0.14).add(xGhost.mul(0.55))).mul(xShell)
  const xGlowOrgan = glow.xyz.mul(glow.xyz).mul(glow.w).mul(xOrgan).mul(xSmoke.mul(0.45).add(xGhost.mul(0.55)))
  const xLight = xGlowVein.add(xGlowRim).add(xGlowCore).add(xGlowOrgan).mul(world.glow).mul(world.light)
  m.emissiveNode = light.add(glint).add(xLight).mul(float(1).sub(clay).sub(outline))
  if (glass) {
    const xOrigAlpha = mix(0.75, 0.1, soft).add(pow(xRim, 2.2).mul(0.7)).add(glow.w.mul(0.5)).saturate()
    const xBaseAlpha = mix(0.72, 0.44, xSmoke)
    const xAlpha = mix(xBaseAlpha, 0.08, xGhost).add(pow(xRim, mix(2.2, 1.7, xGhost)).mul(mix(0.68, 0.88, xGhost))).add(xNet.mul(xSmoke.mul(0.35).add(xGhost.mul(0.45)))).add(glow.w.mul(0.6)).saturate()
    m.opacityNode = mix(xOrigAlpha, xAlpha, xray).saturate()
  }
  return m
}
/**
 * farMaterial(copy) -> one plain opaque material for plants far away: their colour, their own light and the wind, nothing else.
 * No glass, touch, footsteps, fine detail or growing cut-out, and both sides drawn, so a ladder's far levels take one draw each.
 * copy as for plantMaterial.
 */
export function farMaterial(copy = null) {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }), ink = attribute('ink', 'vec4'), glow = attribute('glow', 'vec4'), skin = attribute('skin', 'vec4'), bind = attribute('bind', 'vec4')
  const height = plant('height', 1), reach = plant('reach', 0.5), own = plant('water', 0), water = mix(world.medium, own, world.medium.lessThan(0).select(1, 0)), grown = world.age.mul(plant('age', 1)).mul(copy?.age ?? 1)
  const now = copy ? world.time.add(copy.phase) : world.time
  m.positionNode = Fn((_, builder) => {
    const M = copy?.matrix ?? instanceMatrixOf(builder), p = positionGeometry.add(swayNode(positionGeometry, bind, skin.w, height, reach.mul(grown), water, float(0), now))
    if (!M) return p
    if (copy) normalLocal.assign(transformNormal(normalLocal, M))
    return M.mul(vec4(p, 1)).xyz
  })()
  const raw = ink.xyz.mul(ink.xyz), ash = raw.dot(vec3(0.3, 0.55, 0.15)).mul(0.8), base = mix(vec3(1.1, 1, 0.84).mul(ash), raw, world.vigour), is = v => world.view.equal(v)
  m.colorNode = vec4(is(1).select(vec3(0.42), is(2).or(is(3)).select(vec3(0), base)), 1)
  m.aoNode = ink.w; m.roughnessNode = mix(0.82, 0.16, skin.y); m.metalnessNode = skin.z.mul(0.55)
  // Near plants' light travels and flashes, so it is lit only a part of the time: far off it glows steadily at about that share.
  // It also fades with the haze rather than blooming into points of light on the horizon.
  m.emissiveNode = is(1).or(is(3)).select(vec3(0), glow.xyz.mul(glow.xyz).mul(glow.w).mul(mix(1, 0.4, world.pulse)).mul(world.glow).mul(world.light).div(positionView.length().mul(0.0004).add(1)))
  return m
}
const sets = []
export const plantMaterials = (growing = false) => sets[+growing] ??= ['solid', 'thin', 'glass'].map(k => plantMaterial(k, growing))
