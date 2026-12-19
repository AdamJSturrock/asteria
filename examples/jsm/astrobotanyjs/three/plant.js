import * as THREE from 'three/webgpu'
import { grow } from '../grow.js'
import { rootless, TEMPERAMENT } from '../motion.js'
import { plantMaterials } from './material.js'
import { attachLenses } from './lens.js'

/** Mesh data from grow() (or a worker) -> BufferGeometry with up to three groups: solid, thin, glass. */
export function toGeometry(d) {
  // WebGPU gives a mesh eight vertex buffers and an instanced field takes one, so fields of one type share a buffer:
  // colour, glow and skin in one; pivot, ride, rise and the fourth dimension in another.
  const g = new THREE.BufferGeometry(), n = d.count, a = (name, array, size, norm) => g.setAttribute(name, new THREE.BufferAttribute(array, size, norm))
  const pack = (Type, names, lists) => { const o = new Type(n * 4 * lists.length), w = lists.length * 4; for (let i = 0; i < n; i++) for (let k = 0; k < lists.length; k++) for (let c = 0; c < 4; c++) o[i * w + k * 4 + c] = lists[k][i * 4 + c]; const b = new THREE.InterleavedBuffer(o, w); names.forEach((name, k) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(b, 4, k * 4, true))) }
  a('position', d.position, 3); a('normal', d.normal, 3); a('bind', d.bind, 4, true)
  pack(Uint8Array, ['ink', 'glow', 'skin'], [d.ink, d.glow, d.skin])
  pack(Int16Array, ['root', 'ride', 'rise', 'hyper'], [d.root, d.ride ?? new Int16Array(n * 4), d.rise ?? new Int16Array(n * 4), d.hyper ?? new Int16Array(n * 4)])
  g.setIndex(new THREE.BufferAttribute(d.index, 1))
  if (d.solidCount) g.addGroup(0, d.solidCount, 0)
  if (d.thinCount) g.addGroup(d.solidCount, d.thinCount, 1)
  if (d.glassCount) g.addGroup(d.solidCount + d.thinCount, d.glassCount, 2)
  // A part turning through four dimensions can swell past its resting box: allow for it.
  const c = [0, 1, 2].map(i => (d.min[i] + d.max[i]) / 2), r = Math.hypot(...[0, 1, 2].map(i => d.max[i] - d.min[i])) / 2 * (d.eye ? 1.5 : 1)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...c), r * 1.15); g.boundingBox = new THREE.Box3(new THREE.Vector3(...d.min), new THREE.Vector3(...d.max))
  return g
}
/** What the plant materials read from mesh.userData.plant, from mesh data. */
export const facts = d => ({ genome: d.genome, height: d.height, reach: d.reach, water: d.water ? 1 : 0, triangles: d.triangles, box: d.box, eye: d.eye || 1, age: 1, vein: d.vein, lamp: d.lamp, centre: d.body.c, radius: d.body.r, own: d.body.s, lo: d.min, hi: d.max, ...Object.fromEntries([...TEMPERAMENT, 'veins'].map(k => [k, d.genome.genes[k]])) })

/** createPlant({ seed: 7 }) -> Mesh. Also takes finished mesh data. It moves by itself: nothing to update. */
export function createPlant(genome, options) {
  const d = genome.position ? genome : grow(genome, options), m = new THREE.Mesh(toGeometry(d), plantMaterials())
  m.castShadow = m.receiveShadow = true; m.userData.plant = facts(d); m.name = d.genome.name.common
  if (rootless(m.userData.plant)) m.frustumCulled = false // it wanders in the shader, out of any box we could give it
  if (d.lenses?.length) attachLenses(m, d.lenses)
  return m
}
/** 0 a sprout, 1 grown. Cheap enough to change every frame. */
export function setAge(mesh, age) { mesh.userData.plant.age = age; mesh.material = plantMaterials(age < 1) }
/** Many of one species in one draw call. matrices: array of THREE.Matrix4. */
export function createField(genome, matrices, options = { detail: 0.2 }) {
  const d = genome.position ? genome : grow(genome, options), m = new THREE.InstancedMesh(toGeometry(d), plantMaterials(), matrices.length)
  matrices.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = m.receiveShadow = true; m.userData.plant = facts(d); m.computeBoundingSphere()
  if (d.lenses?.length && matrices.length) attachLenses(m, d.lenses, matrices)
  return m
}
