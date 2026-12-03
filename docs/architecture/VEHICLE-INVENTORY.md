# Palermo Drive — Vehicle Inventory & Migration Status (Phase 4)

This inventory records the runtime vehicle families, preserved legacy rigs, historical traffic presets, and precision construction migration status after World Construction Foundation Phase 4.

## 1. Generalized Parametric Car Families (`VEHICLE_FAMILIES` — 6 Families)

All 6 civilian/commercial parametric car families share `defineChassisReference` ([vehicle-construction.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/vehicle-construction.js)), chamfered U-profile wrap bumpers (`buildWrapBumperGeometry`), aerodynamic chamfered wing mirrors (`buildAerodynamicMirrorGeometry`), precision aperture-derived glazing and closed manifold rubber gaskets, mitered A/B/C pillars, continuous painted roof side rails, upper structural door frames, recessed interior cabin tub (`cabinInterior`), wheelhouse splash liners (`wheelWellLiners`), circular steering wheel ring + binnacle + shifter, recessed lamp bezels, twin windshield wipers, compound collision bounds, and `LOD1` export (`buildParametricTrafficLodGeometry`).

| Family ID | Doors | Dimensions (W × H × L m) | Phase 4 (Verts / Tris / PDG1) | Duplicate Coplanar Faces | Aperture / Door / Pillar Gap (mm) | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `modern-hatch` (Pilot) | 5 | 1.76 × 1.48 × 4.08 | 23,173 / 12,224 / 2,200,496 B | 0 | 0 / 0 / 0 | **VERIFIED IN GAME** |
| `city-micro` | 2 | 1.58 × 1.46 × 3.35 | 21,273 / 11,484 / 2,067,296 B | 0 | 0 / 0 / 0 | **VERIFIED IN STUDIO & GALLERY** |
| `compact-suv` | 5 | 1.86 × 1.68 × 4.38 | 23,901 / 12,820 / 2,307,776 B | 0 | 0 / 0 / 0 | **VERIFIED IN STUDIO & OFFLINE** |
| `station-wagon` | 5 | 1.82 × 1.50 × 4.68 | 23,221 / 12,248 / 2,204,816 B | 0 | 0 / 0 / 0 | **VERIFIED OFFLINE** |
| `urban-coupe` | 2 | 1.84 × 1.32 × 4.32 | 23,481 / 13,036 / 2,346,656 B | 0 | 0 / 0 / 0 | **VERIFIED IN STUDIO & OFFLINE** |
| `delivery-minivan` | 4 | 1.86 × 1.96 × 4.56 | 23,747 / 12,536 / 2,256,656 B | 0 | 0 / 0 / 0 | **VERIFIED IN STUDIO & OFFLINE** |

- Parametric totals across all 6 families: `138,796` vertices / `74,348` triangles for car bodies, plus `15,916` vertices / `17,076` triangles across the `11` wheel rim profiles.
- Every generalized family passes instanced traffic baking (`buildParametricTrafficGeometry` with `position`, `normal`, `color`, `tint`, `panelSlot`, `wheelPivot`), PDG1 binary serialization round-trips, and `11` injected negative fault checks (including perimeter edge sampling and `door-hinge-sweep-collision`) via [vehicle-construction-validation.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/vehicle-construction-validation.mjs).
- Cockpit eye anchors (`streetCockpitEyes` in [vehicle.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/vehicle.js)) are populated directly from `defineChassisReference(family).cockpit.driverEye` and checked against roof/windshield clearance (`fitsInsideCabin === true`).

## 2. Preserved Legacy & Specialized Vehicle Systems

| Category | Count / Models | Backing Source / Test | Phase 3/4 Action | Status |
| :--- | :---: | :--- | :--- | :--- |
| Player Vehicle Rigs | `8` chassis × `490` rig configs (`sulky`, `calessino`, `cassone`, `lapa50`, `vespa`, `scooterone`, `motorino`, `tascia`) | [player-rigs.json](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/assets/definitions/vehicles/player-rigs.json), [player-vehicle-rigs.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/player-vehicle-rigs.mjs) | Unmodified (bit-for-bit SHA-256 preserved); plate getter regression fixed in [parked-two-wheelers.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/parked-two-wheelers.js) | **NOT MIGRATED** (preserved intact) |
| Historical Traffic Presets | `21` presets (`panda`, `punto`, `smart`, `taxi`, `van`, `bus`, `vespa`, `apePick`, `apeCrate`, `apeFrutta`, `apeSfincione`, `apeFood`, `carrozza`, `carretto`, `vespaB`, `polizia`, `carab`, `apePol`, `monopattino`, `teamBus`, `arrotino`) | [preset-schema.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/assets/traffic/preset-schema.js), [traffic-presets.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/traffic-presets.mjs) | Preserved intact (hash verified); co-scheduled seamlessly with generalized parametric cars | **NOT MIGRATED** (preserved intact) |
| Wheel Rim Profiles | `11` parametric rim profiles (`steel-standard`, `alloy-5-spoke`, `alloy-multi-spoke`, `classic-hubcap`, `sport-mesh`, `commercial-heavy`, `suv`, etc.) | [vehicle-families.json](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/assets/vehicles/vehicle-families.json), [parametric-vehicles.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/parametric-vehicles.mjs) | Kept exact `RIM_PROFILES` & tire profiles (`15,916` verts / `17,076` tris total) | **VERIFIED OFFLINE / IN GALLERY** |
| Two-Wheeler Traffic Models | `11` procedural two-wheeler families | [two-wheel-builder.js](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/src/vehicles/two-wheel-builder.js), [two-wheel-traffic.mjs](file:///c:/Users/Marco/Desktop/progetti%20git/palermo-drive/tools/tests/two-wheel-traffic.mjs) | Preserved intact; documented compatibility only | **NOT MIGRATED** |
