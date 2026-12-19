export { createPlant, createField, setAge, toGeometry } from './plant.js'
export { farMaterial, plantMaterial, plantMaterials, setSeason, step, stepGlow, clock, VIEWS, world } from './material.js'
export { createLOD, PlantLOD, LEVELS } from './lod.js'
export { plantWorld, layoutWorld, layerOf } from './forest.js'
export { plantField } from './field.js'
// Downloads (exportGLB, exportGLTF, exportUSDZ, bakeLoop) live in ./export.js, so three's exporters load only when asked for.
export * from '../index.js'
