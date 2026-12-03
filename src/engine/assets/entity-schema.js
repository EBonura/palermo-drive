import { localMatrix } from '../../geometry/model-transform.js';
import { getPhysicalSurface, resolveSurfaceMaterial } from '../../texture-engine.js';

export const COLLISION_ROLES = Object.freeze([
  'static-solid',
  'dynamic-solid',
  'pass-through',
  'decorative',
  'trigger',
  'walkable-surface',
  'interactive',
  'accessible-structure',
  'partial-obstacle',
  'compound',
]);

export function classifyAssetRole(definition, colliderSpec = null) {
  if (definition?.physicalRole && COLLISION_ROLES.includes(definition.physicalRole)) {
    return definition.physicalRole;
  }
  const col = colliderSpec ?? definition?.collider;
  const mode = definition?.collision?.mode;
  if (mode === 'accessible' || definition?.accessible) return 'accessible-structure';
  if (mode === 'sensor' || definition?.trigger) return 'trigger';
  if (col === null || mode === 'none') {
    if (definition?.category === 'road' || definition?.walkable) return 'walkable-surface';
    return 'decorative';
  }
  const kind = col?.kind ?? col?.type;
  if (kind === 'soft' || kind === 'bags' || kind === 'bits' || kind === 'board') return 'pass-through';
  if (kind === 'hedge') return 'partial-obstacle';
  if (kind === 'bin' || kind === 'bend' || kind === 'object' || kind === 'park' || kind === 'scooter' || kind === 'veh' || definition?.physics?.dynamic) {
    return 'dynamic-solid';
  }
  if (kind === 'compound' || (Array.isArray(col?.c) && col.c.length > 1) || (Array.isArray(col?.shapes) && col.shapes.length > 1)) {
    return 'compound';
  }
  if (definition?.interaction) return 'interactive';
  return 'static-solid';
}

export const ENTITY_COMPONENT_KEYS = Object.freeze([
  'geometry',
  'material',
  'surface',
  'collision',
  'physics',
  'transform',
  'attachment',
  'interaction',
  'animation',
  'lod',
  'persistence',
]);

function isFiniteVec(vec, len) {
  return Array.isArray(vec) && vec.length === len && vec.every(Number.isFinite);
}

function deepFreeze(value) {
  if (!value || typeof value !== 'object') return value;
  for (const key of Object.keys(value)) {
    deepFreeze(value[key]);
  }
  return Object.freeze(value);
}

function cloneVec(vec, fallback) {
  return isFiniteVec(vec, fallback.length) ? [...vec] : [...fallback];
}

export function validateEntityDefinition(definition) {
  const errors = [];
  const warnings = [];
  if (!definition || typeof definition !== 'object' || Array.isArray(definition)) {
    return { ok: false, errors: ['Entity definition must be an object'], warnings };
  }
  if (typeof definition.id !== 'string' || !definition.id.trim()) {
    errors.push('Entity requires a non-empty string id');
  }
  if (typeof definition.kind !== 'string' || !definition.kind.trim()) {
    errors.push('Entity requires a non-empty string kind');
  }
  if (definition.surface !== undefined) {
    const family = typeof definition.surface === 'string'
      ? definition.surface
      : definition.surface?.family;
    if (family && !getPhysicalSurface(family)) {
      errors.push(`Unknown physical surface family: ${family}`);
    }
  }
  if (definition.transform !== undefined) {
    const t = definition.transform;
    if (t.position !== undefined && !isFiniteVec(t.position, 3)) errors.push('transform.position must be [x,y,z]');
    if (t.rotation !== undefined && !isFiniteVec(t.rotation, 3)) errors.push('transform.rotation must be [rx,ry,rz]');
    if (t.scale !== undefined && !isFiniteVec(t.scale, 3)) errors.push('transform.scale must be [sx,sy,sz]');
  }
  if (definition.collision !== undefined && definition.collision !== null) {
    const c = definition.collision;
    const validModes = ['solid', 'accessible', 'sensor', 'none'];
    if (c.mode !== undefined && !validModes.includes(c.mode)) {
      errors.push(`Invalid collision.mode: ${c.mode}`);
    }
    if (c.shapes !== undefined && !Array.isArray(c.shapes)) {
      errors.push('collision.shapes must be an array');
    }
  }
  if (definition.physics?.dynamic && definition.collision?.mode === 'none') {
    warnings.push('Dynamic entity has collision.mode="none"');
  }
  if (definition.geometry && !definition.collision && definition.kind !== 'fx' && definition.kind !== 'decal') {
    warnings.push('Visual entity has no explicit collision component');
  }
  return { ok: errors.length === 0, errors, warnings };
}

export function compileEntityDefinition(definition, options = {}) {
  const validation = validateEntityDefinition(definition);
  if (!validation.ok) {
    throw new Error(`Invalid entity definition "${definition?.id || '?'}": ${validation.errors.join('; ')}`);
  }

  const surfaceInput = definition.surface ?? definition.material?.surface ?? 'concrete';
  const { descriptor: surfaceDescriptor } = resolveSurfaceMaterial(surfaceInput, options);

  const transform = {
    position: cloneVec(definition.transform?.position, [0, 0, 0]),
    rotation: cloneVec(definition.transform?.rotation, [0, 0, 0]),
    scale: cloneVec(definition.transform?.scale, [1, 1, 1]),
  };

  const compiled = {
    id: definition.id.trim(),
    kind: definition.kind.trim(),
    family: definition.family || definition.kind.trim(),
    variant: definition.variant || 'default',
    tags: Object.freeze([...(definition.tags || [])]),
    components: Object.freeze({
      geometry: definition.geometry ? deepFreeze(structuredCloneSafe(definition.geometry)) : null,
      material: definition.material ? deepFreeze(structuredCloneSafe(definition.material)) : null,
      surface: surfaceDescriptor,
      collision: definition.collision ? deepFreeze(structuredCloneSafe(definition.collision)) : null,
      physics: definition.physics
        ? deepFreeze({
            dynamic: Boolean(definition.physics.dynamic),
            massKg: Number.isFinite(definition.physics.massKg) ? definition.physics.massKg : 0,
            linearDamping: definition.physics.linearDamping ?? 0.05,
            angularDamping: definition.physics.angularDamping ?? 0.08,
          })
        : null,
      transform: deepFreeze({
        ...transform,
        matrix: localMatrix({ translation: transform.position, rotation: transform.rotation, scale: transform.scale }),
      }),
      attachment: definition.attachment ? deepFreeze(structuredCloneSafe(definition.attachment)) : null,
      interaction: definition.interaction ? deepFreeze(structuredCloneSafe(definition.interaction)) : null,
      animation: definition.animation ? deepFreeze(structuredCloneSafe(definition.animation)) : null,
      lod: definition.lod ? deepFreeze(structuredCloneSafe(definition.lod)) : null,
      persistence: definition.persistence ? deepFreeze(structuredCloneSafe(definition.persistence)) : null,
    }),
  };

  return Object.freeze(compiled);
}

function structuredCloneSafe(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(structuredCloneSafe);
  const out = {};
  for (const key of Object.keys(value)) {
    const v = value[key];
    // Preserve BufferGeometry / Float32Array / runtime object references intact.
    if (v && (ArrayBuffer.isView(v) || v.isBufferGeometry || v.isObject3D || v.isMaterial)) {
      out[key] = v;
    } else {
      out[key] = structuredCloneSafe(v);
    }
  }
  return out;
}

export function createEntityInstance(compiledOrDef, overrides = {}) {
  const archetype = compiledOrDef?.components ? compiledOrDef : compileEntityDefinition(compiledOrDef);
  const baseT = archetype.components.transform;
  const position = cloneVec(overrides.position, baseT.position);
  const rotation = cloneVec(overrides.rotation, baseT.rotation);
  const scale = cloneVec(overrides.scale, baseT.scale);
  const matrix = localMatrix({ translation: position, rotation, scale });

  return {
    instanceId: overrides.instanceId || `${archetype.id}#${overrides.seed ?? 0}`,
    archetypeId: archetype.id,
    kind: archetype.kind,
    family: archetype.family,
    variant: overrides.variant || archetype.variant,
    transform: { position, rotation, scale, matrix },
    color: overrides.color ?? archetype.components.material?.color ?? archetype.components.surface.color,
    tileKey: overrides.tileKey ?? archetype.components.persistence?.tileKey ?? null,
    state: overrides.state ? { ...overrides.state } : {},
    components: archetype.components,
  };
}

export function updateEntityTransform(instance, patch = {}) {
  if (!instance?.transform) throw new Error('Expected entity instance with transform');
  if (isFiniteVec(patch.position, 3)) instance.transform.position = [...patch.position];
  if (isFiniteVec(patch.rotation, 3)) instance.transform.rotation = [...patch.rotation];
  if (isFiniteVec(patch.scale, 3)) instance.transform.scale = [...patch.scale];
  instance.transform.matrix = localMatrix({
    translation: instance.transform.position,
    rotation: instance.transform.rotation,
    scale: instance.transform.scale,
  });
  return instance.transform.matrix;
}

export function toInstanceRecord(instance) {
  const c = instance.components || {};
  const t = instance.transform;
  return {
    id: instance.instanceId,
    archetypeId: instance.archetypeId,
    kind: instance.kind,
    matrix: Float32Array.from(t.matrix),
    color: instance.color,
    surface: c.surface?.family || 'concrete',
    tileKey: instance.tileKey,
    layer: c.collision?.layer ?? 'world',
    flags: ((c.collision && c.collision.mode !== 'none') ? 1 : 0)
      | (c.physics?.dynamic ? 2 : 0)
      | (c.interaction ? 4 : 0),
  };
}
