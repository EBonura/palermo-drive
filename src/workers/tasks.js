import { buildingMeshTask } from '../buildings/building-mesh.js';
import { buildingPlanTask } from '../buildings/building-plan.js';
// The tasks the work pool (src/workers/work-pool.js) can run, by name. A task takes its payload and returns { value, transfer }: the result and the buffers inside it to hand over without a copy.
// The worker (src/workers/worker.js) and the main-thread fallback of the pool run the same functions from here. A task may use only what a worker has: no DOM but document.createElement('canvas'), no THREE, no game data.
import { lowWallsTask } from '../buildings/low-walls.js';
import { atlasChunk, probeTask } from '../buildings/atlas-task.js';
import { surfaceTask, surfaceProbe } from '../city/surface-task.js';
import { terrainTask } from '../city/terrain-task.js';
import { wallsTask } from '../walls/wall-task.js';
import { walkMaskTask } from './walk-mask.js';
import { packCrowd } from './crowd-atlas.js';

export const TASKS = { buildingMesh: buildingMeshTask, buildingPlan: buildingPlanTask, lowWalls: lowWallsTask, walkMask: walkMaskTask, crowd: packCrowd, atlas: atlasChunk, probe: probeTask, surfaceProbe, surfaces: surfaceTask, terrain: terrainTask, walls: wallsTask };
