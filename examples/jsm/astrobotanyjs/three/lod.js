// Simpler copies at a distance. createLOD grows one plant at a few levels of detail and shows the level that suits its size on
// screen. Every level is a plant mesh from createPlant, in the materials all plants share, so each moves, grows and glows by itself.
import * as THREE from 'three/webgpu'
import { grow } from '../index.js' // the index, so the families are registered
import { createPlant, setAge } from './plant.js'

/** Levels used when none are given: detail, and the share of the view's height (0..1) the plant must fill to get it. */
export const LEVELS = [{ detail: 0.5, screen: 0.25 }, { detail: 0.2, screen: 0.08 }, { detail: 0.06, screen: 0 }]

const eye = new THREE.Vector3(), here = new THREE.Vector3()

/** A THREE.LOD that chooses by size on screen, not by distance, so it holds for any field of view, zoom and scale. */
export class PlantLOD extends THREE.LOD {
  constructor() { super(); this.size = 1; this.hysteresis = 0.1; this.share = 1 }
  /** lod.clone() gives another copy of the plant that shares geometry and materials, each level a copy of the mesh. */
  copy(source, recursive) { super.copy(source, recursive); Object.assign(this, { size: source.size, hysteresis: source.hysteresis }); this.levels.forEach((l, i) => { l.screen = source.levels[i].screen }); return this }
  /** How much of the view's height the plant fills from this camera. */
  shareOf(camera) {
    const size = this.size * this.matrixWorld.getMaxScaleOnAxis()
    if (camera.isOrthographicCamera) return size * camera.zoom / (camera.top - camera.bottom)
    eye.setFromMatrixPosition(camera.matrixWorld); here.setFromMatrixPosition(this.matrixWorld)
    return size * (camera.zoom ?? 1) / (2 * Math.max(1e-6, eye.distanceTo(here)) * Math.tan((camera.fov ?? 50) * Math.PI / 360))
  }
  update(camera) {
    const L = this.levels; if (!L.length) return
    // A level only changes once the size is clearly past its threshold, so a plant at the edge does not flicker.
    const s = this.share = this.shareOf(camera), at = this._currentLevel, h = this.hysteresis; let i = 0
    while (i < L.length - 1 && s < L[i].screen * (i < at ? 1 + h : 1 - h)) i++
    L.forEach((l, k) => { l.object.visible = k === i }); this._currentLevel = i
    // Distances for this camera, so raycasting and getObjectForDistance agree with what is drawn.
    if (camera.isPerspectiveCamera) { const k = this.size * this.matrixWorld.getMaxScaleOnAxis() * camera.zoom / (2 * Math.tan(camera.fov * Math.PI / 360)); L.forEach((l, j) => { l.distance = j ? k / Math.max(1e-6, L[j - 1].screen) : 0 }) }
  }
  /** Age of every level, 0 sprout to 1 grown (setAge for a whole LOD). */
  setAge(age) { for (const l of this.levels) if (l.object.userData.plant) setAge(l.object, age) }
}

/**
 * createLOD(genome, options) -> PlantLOD, a THREE.LOD of one plant. Add it to the scene; the renderer switches levels by itself.
 * options: levels [{ detail, screen }] finest first (LEVELS by default; a level may bring finished mesh data as { data, screen }),
 * cull (0: below this share of the view the plant is not drawn at all), hysteresis (0.1).
 * A level that is not at least 15% lighter than the one before it is left out, since it would cost memory and save nothing.
 */
export function createLOD(genome, { levels = LEVELS, cull = 0, hysteresis = 0.1 } = {}) {
  const lod = new PlantLOD(), kept = []
  for (const l of [...levels].sort((a, b) => b.screen - a.screen)) {
    const d = l.data ?? grow(genome, { detail: l.detail }), last = kept[kept.length - 1]
    if (last && d.triangles > last.d.triangles * 0.85) { last.screen = l.screen; continue }
    kept.push({ d, screen: l.screen })
  }
  if (cull > 0) kept[kept.length - 1].screen = Math.max(kept[kept.length - 1].screen, cull)
  const top = kept[0].d, size = Math.max(top.max[1] - top.min[1], top.max[0] - top.min[0], top.max[2] - top.min[2])
  kept.forEach(({ d, screen }, i) => { const m = createPlant(d); m.name = `${d.genome.name.common} ${i}`; lod.addLevel(m, i); lod.levels[i].screen = screen })
  if (cull > 0) { const none = new THREE.Object3D(); none.name = 'hidden'; lod.addLevel(none, kept.length); lod.levels[kept.length].screen = 0 }
  Object.assign(lod, { size, hysteresis, name: top.genome.name.common }); return lod
}
