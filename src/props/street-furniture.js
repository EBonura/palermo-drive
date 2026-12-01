import { AssetFactory, AssetRegistry } from '../engine/assets/registry.js';
import { assetValidators } from '../engine/assets/validators.js';
import { PrimitiveModelBuilder } from '../geometry/primitive-model.js';
import { CompositionModelBuilder } from '../geometry/composition-model.js';
import { wasteRecipe } from './seeded-waste.js';
import { vegetationGeometry } from './vegetation-geometry.js';
import { decoratedAppearance, decoratedGeometry } from './decorated-props.js';

const variantKey = (id, variant) => variant === undefined ? id : id + ':' + variant;

export function createFurnitureMaterial(THREE, doubleSided) {
  return new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: doubleSided ? 0.9 : 0.85, metalness: 0,
    side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
  });
}

export function createFurnitureCatalog(definitions) {
  const registry = new AssetRegistry(definitions, assetValidators);
  const props = new Map(), models = new Map(), sources = new Map();
  for (const { definition, source } of definitions) sources.set(definition.id, source);
  for (const { definition } of definitions) {
    if (definition.category !== 'prop') continue;
    const add = variant => {
      const asset = registry.get(definition.id, variant);
      const key = variantKey(asset.id, variant);
      if (registry.get(asset.material).category !== 'material') {
        throw new TypeError(sources.get(asset.id) + ': asset ' + key + ', material: expected a material definition');
      }
      const companion = asset.placement?.companion;
      if (companion && registry.get(companion.asset).category !== 'prop') {
        throw new TypeError(sources.get(asset.id) + ': asset ' + key + ', placement.companion.asset: expected a prop definition');
      }
      models.set(key, { asset, variant });
      return asset;
    };
    const asset = add();
    const kind = asset.placement?.kind;
    if (kind) {
      if (props.has(kind)) throw new TypeError(sources.get(asset.id) + ': duplicate placement.kind ' + kind);
      props.set(kind, asset);
    }
    for (const variant of Object.keys(definition.variants ?? {})) {
      if (add(variant).placement?.kind !== kind) {
        throw new TypeError(sources.get(asset.id) + ': asset ' + asset.id + ', variants.' + variant + '.placement.kind: must match base');
      }
    }
  }
  return {
    registry,
    colliders: Object.fromEntries([...models]
      .filter(([, { asset }]) => asset.collider !== null)
      .map(([key, { asset }]) => [key, asset.collider])),
    register(MeshBuilder, color, register) {
      const primitives = new PrimitiveModelBuilder(MeshBuilder, color);
      const composer = new CompositionModelBuilder(MeshBuilder, color, registry);
      const geometries = new Map();
      const staticGeometry = asset => {
        const { batches, movable } = composer.build(asset);
        if (movable.length || batches.length !== 1 || batches[0].material !== asset.material) {
          throw new TypeError('Prop ' + asset.id + ' requires one static batch with its declared material');
        }
        return batches[0].geometry;
      };
      const factory = new AssetFactory(registry, {
        primitive(asset) {
          if (asset.parameters !== undefined) return staticGeometry(asset);
          const key = JSON.stringify(asset.geometry);
          if (!geometries.has(key)) geometries.set(key, primitives.build(asset.id, asset.geometry).geo());
          return geometries.get(key);
        },
        composition: staticGeometry,
        'seeded-waste': asset => primitives.build(asset.id, wasteRecipe(asset.geometry)).geo(),
        vegetation: asset => vegetationGeometry(MeshBuilder.three, asset.geometry),
        'decorated-prop': asset => decoratedGeometry(asset, MeshBuilder.three, primitives, color),
      });
      for (const [key, { asset, variant }] of models) {
        const material = registry.get(asset.material);
        const appearance = { dbl: material.doubleSided, tint: material.tint };
        if (asset.generator === 'vegetation') appearance.detailShading = asset.geometry.detailShading;
        if (asset.generator === 'decorated-prop') appearance.surface = decoratedAppearance(asset.geometry);
        register(key, factory.create(asset.id, variant), appearance);
      }
    },
    place(item, ctx) {
      const base = props.get(item.k);
      if (!base) return false;
      const key = variantKey(base.id, item.assetVariant);
      const selected = models.get(key);
      if (!selected) throw new RangeError('Unknown prop placement variant ' + key);
      const rule = selected.asset.placement;
      const pos = anchor(item, rule, ctx);
      if (pos) {
        const [x, z] = pos;
        if (!rule.clearance || !ctx.occHit(x, z, rule.clearance)) {
          const y = ctx.gy(x, z), yaw = heading(item, rule, ctx, x, z);
          ctx.put(key, x, y, z, yaw);
          if (rule.companion) {
            const { asset, distance } = rule.companion;
            ctx.put(asset, x + Math.cos(yaw) * distance, y, z - Math.sin(yaw) * distance, ctx.randomYaw());
          }
          if (rule.occupancy) ctx.occAdd(x, z, rule.occupancy);
        }
      }
      return true;
    },
  };
}

function anchor(item, rule, ctx) {
  const { x, z } = item;
  if (rule.anchor === 'outside-building') return ctx.inB(x, z) ? null : [x, z];
  if (rule.anchor === 'meter' && item.placementBasis === 'baked-kerb') {
    return ctx.raisedMask(x, z) && !ctx.road(x, z) && ctx.wallClear(x, z, 0.28) && ctx.inBounds(x, z) ? [x, z] : null;
  }
  const pos = ctx.snapOff(x, z);
  return rule.anchor === 'meter' && pos && !ctx.inBounds(...pos) ? null : pos;
}

function heading(item, rule, ctx, x, z) {
  if (rule.yaw === 'road') {
    const near = ctx.nearRoad(x, z, 20);
    const dir = typeof item.dir === 'number' ? item.dir
      : typeof item.dir === 'string' && /^\s*\d+(?:\.\d+)?\s*$/.test(item.dir) ? Number(item.dir) : NaN;
    if (Number.isFinite(dir) && dir >= 0 && dir <= 360) return Math.PI - dir * Math.PI / 180;
    return near ? Math.atan2(near.px - x, near.pz - z) : 0;
  }
  if (rule.yaw.startsWith('wall-')) {
    const wall = ctx.nearWall(x, z, 3);
    if (wall) return Math.atan2(wall.nx, wall.nz);
  }
  if (rule.yaw === 'wall-heading' && item.dir) return +item.dir * Math.PI / 180;
  if (rule.yaw === 'fixed' || rule.yaw === 'wall-fixed') return 0;
  return ctx.randomYaw();
}
