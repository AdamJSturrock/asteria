// A forest field: a planet's plants by the thousand or the million, with nothing stored per plant. A plant is a number: the
// shaders turn the number into its place, species, size, turn, age and the moment of its own rhythm, so the count costs no
// memory. Each species brings a ladder (src/ladder.js): two grown levels, a coarse far copy and two hulls.
//
// Each frame, on the GPU:
//   1. reset   clears the counters.
//   2. blocks  tests each 16 x 16 block of plants against the view. A block in view picks how far to merge its plants and
//              files its work.
//   3. plants  runs only the filed blocks (an indirect dispatch), works out each plant, culls it and files its number by
//              ladder and level.
//   4. finish  writes the counts into the indirect draws.
// "Every plant" replaces 2 and 3 with one pass over the whole field. Both must file exactly the same plants: check() compares.
//
// Far away, 4, 16, 64 or 256 plants merge into one wider hull once a plant falls under about 2.6 pixels, standing anywhere in
// the square it stands for. Plants stray across their whole cell, and stands thin into clearings by smooth noise on whole cell
// numbers, so no grid shows from above. Positions are whole cells from the camera's own cell, so a field many kilometres
// wide is as steady at its edge as in its middle. Plants that wander from their roots get room to roam and never merge.
import * as THREE from 'three/webgpu'
import {
  Fn, If, Loop, uniform, uniformArray, storage, instancedArray, instanceIndex, workgroupId, localId, atomicAdd, atomicStore, atomicLoad,
  uint, float, vec2, vec3, vec4, uvec2, ivec2, mat4, hash, select, mix, max, min, ceil, clamp, log2, cos, sin, dot, distance, smoothstep,
} from 'three/tsl'
import { BLOCK, LEVELS, STRAY, OPEN, STANDS, LUMP_X, LUMP_Z, hashCpu, lumpyCpu, standCpu, fieldLayout } from '../ladder.js'
import { facts, toGeometry } from './plant.js'
import { farMaterial, plantMaterial } from './material.js'

export { BLOCK, LEVELS, hashCpu, lumpyCpu, standCpu }
/** Projected plant height, in pixels, at which each finer level takes over. */
export const LEVEL_PX = [360, 140, 24, 8] // later than before: at 40 px a hull read as a blob
/** Room for each level's plant numbers across all ladders, in units of 1024, before it is shared out by how common each is. */
const ROOM = [8, 32, 160, 768, 3072]
const WORK_ROOM = 640 * 1024
/** Past this many places, checking every plant would hold the GPU for too long. */
export const EVERY_PLANT_LIMIT = 1 << 25

/** `lumpyCpu` on the GPU. */
const lumpy = (cell, size, seed) => {
  const g = cell.div(uint(size)).toVar(), f = vec2(cell.mod(uint(size))).add(0.5).div(size), e = f.mul(f).mul(f.mul(-2).add(3)).toVar()
  const at = (dx, dz) => hash(g.x.add(uint(dx)).mul(uint(LUMP_X)).bitXor(g.y.add(uint(dz)).mul(uint(LUMP_Z))).add(uint(seed)))
  return mix(mix(at(0, 0), at(1, 0), e.x), mix(at(0, 1), at(1, 1), e.x), e.y)
}
/** The default stand: clearings by smooth noise on whole cells. */
export const stand = cell => smoothstep(OPEN[0], OPEN[1], lumpy(cell, 64, 11).mul(0.65).add(lumpy(cell, 16, 23).mul(0.35)))

/**
 * plantField(renderer, options) -> field. Add field.group to the scene and call field.update(camera) once a frame, before
 * rendering. Every option the host owns comes in here:
 *   species   [{ ladders: [ladder()...], share }]: each species' variants and how common it is.
 *   cells     [w, d] places along each side, multiples of 16 (4096 x 4096 is 16.7 million). spacing: metres between places.
 *   centre    [x, z] where the middle of the field stands in the scene.
 *   ground    (xz) => TSL height of the ground at a scene point. Default flat at 0.
 *   cover     (cell) => TSL 0..1, how thickly plants stand in a cell (uvec2). Default `stand`, clearings by smooth noise.
 *             coverCpu (cx, cz) => the same on the CPU, for plantAt(); `standCpu` goes with `stand`.
 *   reach     { near, far } metres from the eye: plants nearer or further are not drawn. merge: false draws every plant.
 *   seed      a different seed lays out a different field.
 */
export function plantField(renderer, { species, cells = [4096, 4096], spacing = 6, centre = [0, 0], ground = null, cover = stand, coverCpu = standCpu, reach = {}, merge = true, seed = 1, levelPx = LEVEL_PX } = {}) {
  const { W, D, ladders, shareOf, total, salt, upper, corner, plantAt, cellAt } = fieldLayout({ species, cells, spacing, centre, coverCpu, seed })
  const LISTS = ladders.length * LEVELS, COUNTERS = { inView: LISTS, work: LISTS + 1, blocks: LISTS + 2, count: LISTS + 3 }
  // Sizes, for culling and for how far blocks merge: a plant grows 0.8 to 1.2 times its ladder's size.
  const tallest = Math.max(...ladders.map(l => Math.max(l.height, l.width) * 1.2)), wanders = Math.max(0, ...ladders.map(l => l.strays))
  const typical = ladders.reduce((s, l, i) => s + l.height * shareOf[i], 0) / total

  const u = {
    cells: uniform(new THREE.Vector2(W, D), 'uvec2'), camCell: uniform(new THREE.Vector2(), 'ivec2'), origin: uniform(new THREE.Vector2()),
    eye: uniform(new THREE.Vector3()), planes: uniformArray(Array.from({ length: 6 }, () => new THREE.Vector4()), 'vec4'),
    focal: uniform(900), minPx: uniform(merge ? 2.6 : 0), near: uniform(reach.near ?? 0), far: uniform(reach.far ?? 1e9),
  }

  const ladderData = uniformArray(ladders.map((l, i) => new THREE.Vector4(l.height, Math.max(l.height, l.width) * 0.5 * 1.1, l.strays, upper[i])), 'vec4')

  // ------------------------------------------------------------ the formulas

  const groundAt = ground ? p => ground(p.add(u.origin)) : () => float(0)
  const cellOf = id => uvec2(id.mod(u.cells.x), id.div(u.cells.x))
  const fromCamera = cell => vec2(ivec2(cell).sub(u.camCell)).mul(spacing)

  /** Everything about one plant, from its number and cell. A merged plant stands for a square of `side` plants a side and may
   *  stand anywhere in it; a wandering one never merges. */
  const plantOf = (id, cell, side = null) => {
    const key = id.add(uint(salt)), r = k => hash(key.mul(uint(6)).add(uint(k)))
    const growth = cover(cell).toVar(), grows = hash(key.bitXor(uint(0x9e3779b9))).lessThan(growth)
    // Which ladder: the first whose share the pick falls under.
    const pick = lumpy(cell, STANDS, seed + 71).mul(0.75).add(hash(key.bitXor(uint(0x5bd1e995))).mul(0.25)).toVar()
    let ladder = uint(0)
    for (let i = 0; i + 1 < ladders.length; i++) ladder = ladder.add(select(pick.greaterThan(ladderData.element(i).w), uint(1), uint(0)))
    ladder = ladder.toVar()
    const data = ladderData.element(ladder).toVar(), roams = data.z.greaterThan(0)
    const s = side ? select(roams, float(1), side) : float(1)
    const middle = s.sub(1).mul(spacing * 0.5), stray = vec2(r(0), r(1)).sub(0.5).mul(spacing * STRAY).mul(s)
    const at = fromCamera(cell).add(middle).add(stray).toVar()
    // Plants at a clearing's edge are younger and smaller.
    const old = lumpy(cell, 32, 37), scale = mix(float(0.8), float(1.2), r(3)).mul(mix(float(0.62), float(1), growth)).mul(mix(float(0.88), float(1.1), old)).toVar()
    return {
      at, ground: groundAt(at).toVar(), ladder, scale, tall: data.x.mul(scale), bound: data.y.mul(scale), strays: data.z, roams, side: s, grows,
      turn: r(2).mul(Math.PI * 2), phase: r(4).mul(60), age: mix(float(0.9), float(1), max(growth, r(5))),
    }
  }

  /** How far a block merges: 2^level plants a side become one. */
  const levelOf = block => {
    const c = fromCamera(block.mul(uint(BLOCK)).add(uint(BLOCK / 2))).toVar(), d = distance(vec3(c.x, groundAt(c).add(typical * 0.5), c.y), u.eye)
    return uint(clamp(ceil(log2(max(u.minPx.mul(d).div(u.focal.mul(typical)), 1e-4))), 0, 4))
  }
  const inside = (centre, radius) => {
    let ok = null
    for (let i = 0; i < 6; i++) { const plane = u.planes.element(i), here = dot(plane.xyz, centre).add(plane.w).greaterThan(radius.negate()); ok = ok ? ok.and(here) : here }
    return ok
  }

  // ----------------------------------------------------- what the GPU writes

  const counters = instancedArray(COUNTERS.count, 'uint').toAtomic()
  // Each level's room shared out by how common each ladder is; plants that wander never reach the merged level.
  const room = [], bases = []; let rooms = 0
  ladders.forEach((l, i) => ROOM.forEach((r, level) => { const n = l.strays > 0 && level === 4 ? 1 : Math.max(1, Math.ceil(r * shareOf[i] / total * 1.5)); room.push(n); bases.push(rooms); rooms += n }))
  const ids = instancedArray(rooms * 1024, 'uint'), idsRead = storage(ids.value, 'uint', rooms * 1024).toReadOnly(), work = instancedArray(WORK_ROOM, 'uint')
  const lists = uniformArray(room.map((r, i) => new THREE.Vector4(bases[i], r, 0, 0)), 'vec4')
  const dispatch = new THREE.IndirectStorageBufferAttribute(new Uint32Array([256, 0, 1]), 1), dispatchNode = storage(dispatch, 'uint', 3)

  /** Cull one plant and file its number. */
  const file = (id, cell, level) => {
    const side = float(uint(1).shiftLeft(level)).toVar(), p = plantOf(id, cell, side)
    const half = p.tall.mul(0.5).toVar(), centre = vec3(p.at.x, p.ground.add(half), p.at.y).toVar(), far = distance(centre, u.eye).toVar()
    If(p.grows.and(far.greaterThanEqual(u.near)).and(far.lessThanEqual(u.far)).and(inside(centre, p.bound.mul(max(p.side, 1.15)).add(p.strays))), () => {
      const px = p.tall.mul(u.focal).div(far).toVar()
      const fine = select(px.greaterThan(levelPx[0]), uint(0), select(px.greaterThan(levelPx[1]), uint(1), select(px.greaterThan(levelPx[2]), uint(2), select(px.greaterThan(levelPx[3]), uint(3), uint(4)))))
      const detail = select(p.roams, min(fine, uint(3)), fine)
      const list = p.ladder.mul(uint(LEVELS)).add(detail).toVar(), slot = atomicAdd(counters.element(list), uint(1)).toVar(), span = lists.element(list).toVar()
      If(slot.lessThan(uint(span.y).mul(uint(1024))), () => { ids.element(uint(span.x).mul(uint(1024)).add(slot)).assign(id) })
      atomicAdd(counters.element(uint(COUNTERS.inView)), uint(1).shiftLeft(level.mul(uint(2))))
    })
  }
  const numberOf = cell => cell.y.mul(u.cells.x).add(cell.x)

  const reset = Fn(() => { for (let i = 0; i < COUNTERS.count; i++) atomicStore(counters.element(uint(i)), uint(0)) })().compute(1)
  const blockCount = (W / BLOCK) * (D / BLOCK)
  const blocksPass = Fn(() => {
    const i = instanceIndex
    If(i.lessThan(uint(blockCount)), () => {
      const wide = u.cells.x.div(uint(BLOCK)), block = uvec2(i.mod(wide), i.div(wide)).toVar(), c = fromCamera(block.mul(uint(BLOCK)).add(uint(BLOCK / 2))).toVar()
      const level = levelOf(block).toVar()
      // The radius covers the block and the ground under it, the crowns of merged plants, which spread 2^level times wider than
      // one plant's, and the room wanderers roam in.
      const lift = groundAt(c).add(tallest * 0.3), spread = float(uint(1).shiftLeft(level)).sub(1).mul(tallest * 0.5)
      const nearest = distance(vec3(c.x, lift, c.y), u.eye).sub(BLOCK * spacing * 0.75 + tallest + wanders)
      If(inside(vec3(c.x, lift, c.y), spread.add(BLOCK * spacing * 0.95 + wanders)).and(nearest.lessThanEqual(u.far)), () => {
        atomicAdd(counters.element(uint(COUNTERS.blocks)), uint(1))
        If(level.equal(uint(0)), () => {
          const at = atomicAdd(counters.element(uint(COUNTERS.work)), uint(4)).toVar()
          If(at.add(uint(4)).lessThanEqual(uint(WORK_ROOM)), () => { for (let k = 0; k < 4; k++) work.element(at.add(uint(k))).assign(i.mul(uint(8)).add(uint(k))) })
        }).ElseIf(level.equal(uint(1)), () => {
          const at = atomicAdd(counters.element(uint(COUNTERS.work)), uint(1)).toVar()
          If(at.lessThan(uint(WORK_ROOM)), () => { work.element(at).assign(i.mul(uint(8)).add(uint(4))) })
        }).Else(() => {
          // Sixteen plants or fewer: not worth a second pass.
          const side = uint(BLOCK).shiftRight(level).toVar()
          Loop({ start: uint(0), end: side.mul(side), type: 'uint', condition: '<' }, ({ i: k }) => {
            const cell = block.mul(uint(BLOCK)).add(uvec2(k.mod(side), k.div(side)).shiftLeft(uvec2(level))).toVar()
            file(numberOf(cell).toVar(), cell, level)
          })
        })
      })
    })
  })().compute(blockCount, [64])

  const aim = Fn(() => {
    const n = min(atomicLoad(counters.element(uint(COUNTERS.work))), uint(WORK_ROOM))
    dispatchNode.element(uint(0)).assign(uint(256)); dispatchNode.element(uint(1)).assign(n.add(uint(255)).div(uint(256))); dispatchNode.element(uint(2)).assign(uint(1))
  })().compute(1)

  const plantsPass = Fn(() => {
    const at = workgroupId.y.mul(uint(256)).add(workgroupId.x).toVar()
    If(at.lessThan(atomicLoad(counters.element(uint(COUNTERS.work)))), () => {
      const item = work.element(at).toVar(), i = item.div(uint(8)).toVar(), part = item.mod(uint(8)).toVar(), wide = u.cells.x.div(uint(BLOCK))
      const corner = uvec2(i.mod(wide), i.div(wide)).mul(uint(BLOCK)).toVar(), level = select(part.equal(uint(4)), uint(1), uint(0)).toVar()
      const start = select(part.equal(uint(4)), uvec2(0, 0), uvec2(part.mod(uint(2)), part.div(uint(2))).mul(uint(8)))
      const cell = corner.add(start).add(localId.xy.shiftLeft(uvec2(level))).toVar()
      file(numberOf(cell).toVar(), cell, level)
    })
  })().computeKernel([8, 8, 1])

  let everyPass = null
  const makeEvery = () => Fn(() => {
    const id = instanceIndex
    If(id.lessThan(uint(W * D)), () => {
      const cell = cellOf(id).toVar(), level = levelOf(cell.div(uint(BLOCK))).toVar(), rest = uint(1).shiftLeft(level).sub(uint(1))
      If(cell.x.bitAnd(rest).bitOr(cell.y.bitAnd(rest)).equal(uint(0)), () => { file(id, cell, level) })
    })
  })().compute(W * D, [64])

  // ------------------------------------------------------------ the pictures

  // One draw per list and material list. Each draw keeps its own indirect record; finish copies the list's count into all of them.
  const records = [], group = new THREE.Group(); group.name = 'field'
  const base = uniform(0, 'uint').onObjectUpdate(({ object }) => object.userData.base ?? 0)
  /** The copy being drawn, from its number. merged: the hulls that stand for several plants. */
  const copyOf = (merged, touch = false) => {
    const id = idsRead.element(base.mul(uint(1024)).add(instanceIndex)), cell = cellOf(id)
    const p = plantOf(id, cell, merged ? float(uint(1).shiftLeft(levelOf(cell.div(uint(BLOCK))))) : null)
    const c = cos(p.turn), s = sin(p.turn), wide = p.scale.mul(p.side)
    // Turn about the up axis, size (a merged hull spreads wider, not taller), then stand on the ground.
    const matrix = mat4(vec4(c.mul(wide), 0, s.negate().mul(wide), 0), vec4(0, p.scale, 0, 0), vec4(s.mul(wide), 0, c.mul(wide), 0), vec4(p.at.x, p.ground, p.at.y, 1))
    return { matrix, phase: p.phase, age: p.age, touch }
  }
  const materials = { near: ['solid', 'thin', 'glass'].map(k => plantMaterial(k, false, copyOf(false))), far: farMaterial(copyOf(false)), merged: farMaterial(copyOf(true)) }
  const geometries = []
  ladders.forEach((l, i) => l.levels.forEach((d, level) => {
    const list = i * LEVELS + level, g = toGeometry(d); geometries.push(g)
    const draws = level < 2 ? g.groups.map(q => ({ start: q.start, count: q.count, material: materials.near[q.materialIndex] })) : [{ start: 0, count: g.index.count, material: level === 4 ? materials.merged : materials.far }]
    for (const draw of draws) {
      const part = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) part.setAttribute(k, a)
      part.setIndex(g.index); part.boundingSphere = g.boundingSphere; part.boundingBox = g.boundingBox
      const at = records.length; records.push({ list, start: draw.start, count: draw.count, triangles: draw.count / 3 }); part.setIndirect(null, at * 20); part.userData.record = at
      const mesh = new THREE.Mesh(part, draw.material); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false
      mesh.userData.plant = facts(d); mesh.userData.base = bases[list]; mesh.name = `${d.genome.name.common} ${level}`; group.add(mesh)
    }
  }))
  const args = new THREE.IndirectStorageBufferAttribute(new Uint32Array(records.length * 5), 1), argsNode = storage(args, 'uint', records.length * 5)
  records.forEach((r, i) => { args.array[i * 5] = r.count; args.array[i * 5 + 2] = r.start })
  for (const mesh of group.children) mesh.geometry.setIndirect(args, mesh.geometry.userData.record * 20)
  const trianglesOf = Array.from({ length: LISTS }, (_, list) => records.filter(r => r.list === list).reduce((s, r) => s + r.triangles, 0))
  const finish = Fn(() => {
    const count = Array.from({ length: LISTS }, (_, i) => min(atomicLoad(counters.element(uint(i))), uint(room[i] * 1024)).toVar())
    records.forEach((r, i) => argsNode.element(uint(i * 5 + 1)).assign(count[r.list]))
  })().compute(1)

  // -------------------------------------------------------------- each frame

  const settings = { cull: 'blocks' }, local = new THREE.Vector3(), frustum = new THREE.Frustum(), view = new THREE.Matrix4(), size = new THREE.Vector2()
  const timing = { compute: [], frames: [] }, push = (list, v, n = 40) => { if (v > 0) { list.push(v); if (list.length > n) list.shift() } }, middle = list => list.length ? [...list].sort((a, b) => a - b)[list.length >> 1] : 0
  let frame = 0, last = 0, counts = null, reading = false, timingRun = 0, resolving = false

  /** Follow the camera: the field's origin moves a whole cell at a time, so positions stay small and exact. */
  function aimAt(camera) {
    camera.updateMatrixWorld(); local.setFromMatrixPosition(camera.matrixWorld)
    const x = local.x - corner[0], z = local.z - corner[1], cx = Math.floor(x / spacing), cz = Math.floor(z / spacing)
    u.camCell.value.set(cx, cz); group.position.set(corner[0] + cx * spacing, 0, corner[1] + cz * spacing); group.updateMatrixWorld(true)
    u.origin.value.set(group.position.x, group.position.z); u.eye.value.set(x - cx * spacing, local.y, z - cz * spacing)
    renderer.getDrawingBufferSize(size)
    u.focal.value = camera.isPerspectiveCamera ? size.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV() / 2))) : size.y
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(group.matrixWorld), renderer.coordinateSystem, camera.reversedDepth)
    frustum.planes.forEach((p, i) => u.planes.array[i].set(p.normal.x, p.normal.y, p.normal.z, p.constant))
  }
  const steps = () => {
    const list = [() => renderer.compute(reset)]
    if (settings.cull === 'every') list.push(() => renderer.compute(everyPass ??= makeEvery()))
    else list.push(() => renderer.compute(blocksPass), () => renderer.compute(aim), () => renderer.compute(plantsPass, dispatch))
    list.push(() => renderer.compute(finish)); return list
  }
  async function readCounts() {
    const raw = new Uint32Array(await renderer.getArrayBufferAsync(counters.value)), drawn = room.map((r, i) => Math.min(raw[i], r * 1024))
    return {
      drawn: drawn.reduce((a, b) => a + b, 0), lists: Array.from(raw.slice(0, LISTS)), triangles: drawn.reduce((a, n, i) => a + n * trianglesOf[i], 0),
      levels: Array.from({ length: LEVELS }, (_, l) => drawn.filter((_, i) => i % LEVELS === l).reduce((a, b) => a + b, 0)),
      full: room.some((r, i) => raw[i] > r * 1024), inView: raw[COUNTERS.inView], blocks: raw[COUNTERS.blocks], work: raw[COUNTERS.work],
    }
  }
  // Clearings take a share of the field; count it from a sample of cells.
  let grown = null
  const plants = () => grown ??= Math.round(W * D * Array.from({ length: 1 << 15 }, (_, i) => standCpu(Math.floor(hashCpu(i * 2 + 7) * W), Math.floor(hashCpu(i * 2 + 8) * D))).reduce((a, b) => a + b, 0) / (1 << 15))

  const field = {
    group, settings, materials,
    /** Run the search for this camera. Call once a frame, before rendering. */
    update(camera) {
      const now = performance.now(); if (last) push(timing.frames, now - last, 60); last = now
      aimAt(camera); for (const s of steps()) s(); frame++
      // The GPU's own time for the search: each pass is timed on its own and the times summed, so waiting between them does
      // not count. Drawing is not timed: Apple GPUs overlap one frame's drawing with the next, so its timestamps overstate it.
      if (renderer.backend.trackTimestamp && !resolving && frame % 2 === 0) { const run = timingRun; resolving = true; renderer.resolveTimestampsAsync('compute').then(t => { if (run === timingRun) push(timing.compute, t) }).catch(() => {}).finally(() => { resolving = false }) }
      if (frame % 15 === 0 && !reading) { reading = true; readCounts().then(c => { counts = c }).catch(() => {}).finally(() => { reading = false }) }
    },
    /** How many places, how many grow, how many were found and drawn, and what it cost. */
    stats() {
      const frameMs = middle(timing.frames)
      return { places: W * D, plants: plants(), blocks: blockCount, ...counts, fps: frameMs ? 1000 / frameMs : 0, frameMs, computeMs: middle(timing.compute), cull: settings.cull }
    },
    /** { cull: 'blocks' or 'every', merge: true or false, near, far }: near and far change the reach, in metres from the eye. */
    set(next) {
      Object.assign(settings, next); if (settings.cull === 'every' && W * D > EVERY_PLANT_LIMIT) settings.cull = 'blocks'
      if ('merge' in next) u.minPx.value = next.merge ? 2.6 : 0; if ('near' in next) u.near.value = next.near; if ('far' in next) u.far.value = next.far
      if ('cull' in next || 'merge' in next) field.clearTimes()
    },
    /** Where the plant of a cell stands, on the CPU, as the shaders place it: { x, z, ladder, height, grows } in scene metres. */
    plantAt,
    /** The cell a scene point falls in. */
    cellAt,
    spacing, cells: [W, D], ladders,
    clearTimes() { timingRun++; timing.compute.length = timing.frames.length = 0 },
    /** Wait for `n` more frames of update(). */
    frames: n => new Promise(done => { const until = frame + n, look = () => frame >= until ? done() : setTimeout(look, 4); look() }),
    /** Medians over `n` fresh frames, once the GPU has reported its times (a few frames late). */
    async measure(n = 60) {
      await field.frames(12); field.clearTimes(); await field.frames(n)
      for (let tries = 0; tries < 180 && timing.compute.length < 8 && renderer.backend.trackTimestamp; tries++) await field.frames(1)
      counts = await readCounts(); return field.stats()
    },
    /** Both ways of searching must file the same plants. Hold the camera still while it runs. */
    async check() {
      const was = settings.cull, read = async cull => { field.set({ cull }); await field.frames(4); return readCounts() }
      const blocks = await read('blocks'), every = await read('every'); field.set({ cull: was })
      return { same: blocks.lists.every((n, i) => n === every.lists[i]) && blocks.inView === every.inView, blocks, every }
    },
    dispose() {
      group.removeFromParent(); for (const m of group.children) m.geometry.dispose(); for (const g of geometries) g.dispose()
      for (const m of [...materials.near, materials.far, materials.merged]) m.dispose()
      for (const n of [reset, blocksPass, aim, plantsPass, finish, everyPass]) n?.dispose?.()
    },
  }
  return field
}
