# JavaScript module inventory

After the consolidation based on `a24f078`, the same AST audit scanned 515
modules with no unresolved imports or eager or potential cycles. Production
JavaScript went from 318 to 308 files, 82,369 to 82,133 physical lines and
7,065,692 to 6,733,467 bytes with LF line endings. This scope includes browser
source modules and excludes diagnostic modules, the compiled catalog, root
baked globals, tools and tests. The byte reduction includes the extraction of
transport and gameplay data into JSON. [Migration register](DATA-DRIVEN-MIGRATIONS.md)

The audit scanned 440 JavaScript files and five inline JavaScript blocks in
an earlier working-tree snapshot on 1 December 2026. The TypeScript parser reported zero
syntax diagnostics. Tarjan's algorithm found zero cyclic components in the
resolved eager graph and zero after adding literal dynamic imports.

## Reproduce the inventory

Run from the repository root. The pinned parser and the detailed inventory
go under the Git-ignored `data/` directory.

```text
npm install --prefix data/module-audit --ignore-scripts --no-audit --no-fund --save-exact typescript@5.9.3
node tools/module-audit.mjs data/module-audit/inventory.json
```

The [audit script](../../tools/module-audit.mjs) discovers tracked and
unignored sources through Git. It records each import, re-export, dynamic
import, literal `require`, `importScripts` call and worker entry with its
source line and resolution. A `PD_AUDIT_PARSER` environment variable can
point at an existing local TypeScript package directory. The inventory also
records external classic and module scripts, import-map blocks and inline
JavaScript in tracked and unignored HTML files.

The eager graph includes static imports, re-exports, literal `require` and
`importScripts`. The potential graph adds resolved dynamic imports. The
reachability analysis additionally follows literal worker entries. Computed
specifiers remain listed as expressions for review. The analysis covers source
dependencies, so classic global reads, messages between runtime subsystems,
resource fetches, deployment-specific paths and build-time tree shaking can
introduce relationships beyond the graphs.

## Inventory by source area

| Area | Files | Lines | Code | Comment | Blank | Classes | Functions | Exported functions | ESM exports | Eager edges |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Game (`src/`) | 275 | 80,693 | 69,009 | 9,392 | 2,292 | 18 | 11,032 | 461 | 904 | 653 |
| Asset JavaScript | 23 | 4,144 | 3,589 | 432 | 123 | 2 | 492 | 92 | 189 | 19 |
| Generated data globals | 3 | 3 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Build and runtime loader | 28 | 3,561 | 3,252 | 205 | 104 | 1 | 797 | 9 | 11 | 27 |
| JavaScript tests | 8 | 542 | 520 | 6 | 16 | 2 | 108 | 0 | 0 | 10 |
| Other tools | 94 | 8,659 | 7,474 | 910 | 275 | 3 | 2,788 | 33 | 45 | 78 |
| Relay and relay worker | 9 | 1,656 | 1,436 | 110 | 110 | 3 | 330 | 32 | 44 | 5 |
| **Total** | **440** | **99,258** | **85,283** | **11,055** | **2,920** | **29** | **15,547** | **627** | **1,193** | **792** |

Each physical line is classified once. Whitespace-only lines are blank.
The audit removes TypeScript's lexical comment ranges, collected at token
boundaries, to distinguish comment-only lines from lines with code. A line
containing both counts as code. Comment-like text inside strings, templates
and regular expressions stays code. A shebang counts as a comment. Generated
globals contain only one code line each and are excluded from AST counts.
They occupy 8,534,185 source bytes together.

Classes include declarations and expressions. Functions include declarations,
arrows, methods, constructors and callbacks with bodies. An `export *`
statement contributes one ESM export syntax entry. The exported-function
count covers functions whose definitions are recognizable in the same file,
including ESM default exports and aliases, recognizable CommonJS assignments,
and methods in directly assigned `module.exports` object literals. Re-exports
from another file and values obtained by executing expressions remain outside
that count. The JSON identifies each function export by syntax and line.

The five inline JS blocks belong to `assets/ui/cover.html`,
`tools/district-view.html`, `tools/film/titles.html`,
`tools/map-icons-sheet.html` and `tools/signage_map.html`. Their metrics and
dependencies are available under `scripts` in the JSON.

## Browser and worker boundaries

The index has four external JavaScript entry points. `src/main.js` is the
application ES module. `src/loading-tips.js`, `palermo-data.js` and
`props-data.js` are classic scripts in the development page. The production
build packs the data globals into binary assets by default. The `three`
package and its addons resolve through the development import map and
through esbuild in production.

```mermaid
flowchart LR
    index[index.html] --> main[src/main.js]
    index --> globals[Classic scripts and data globals]
    main --> world[src/world.js]
    main --> props[src/props.js]
    main -. dynamic import .-> online[src/online/online.js]
    world -. dynamic import .-> landmarks[src/landmarks-city.js]
    world --> pool[src/work-pool.js]
    pool -. worker entry .-> worker[src/worker.js]
```

| Reachability from `index.html` | Game | Asset code | Data globals | Total |
| --- | ---: | ---: | ---: | ---: |
| Eager | 184 | 15 | 2 | 201 |
| Additional through literal dynamic imports or worker entry | 89 | 2 | 0 | 91 |
| Outside the resolved closure | 2 | 6 | 1 | 9 |

- `src/work-pool.js` creates `src/worker.js` through a literal development
  URL and the `__PD_WORKER__` URL injected by the build. Its worker edge
  describes another execution realm.
- In the production binary-data build, `tools/build/build.mjs` inserts
  `tools/build/runtime/loader.js` ahead of `src/main.js`. The browser source
  closure also excludes the separately deployed relay and its test clients.
- Lazy game branches include city landmarks, multiplayer, job handlers,
  the driver composer and diagnostics. `src/landmarks-city.js` pulls 51
  direct imports, which accounts for much of the conditional closure.
- This snapshot includes `src/context-select.js`. The current checkout uses
  streamed tiles and baked skyline geometry. Historical builds that still
  load `PALERMO_CONTEXT` resolve the selector from their own checkout.
- The old Zisa builder in `src/lmc-b.js` is outside the browser closure.
  [Landmark notes](../faithfulness/landmarks.md)

## Size, linkage and decision counts

Inbound counts are unique modules with any resolved source edge to the file.
Outbound counts are unique eager dependencies within the repository. Decision
nodes count `if`, conditional expressions, loops, non-default `case`, `catch`
and short-circuit operators in the AST. They describe the full file, including
callbacks and nested scopes.

| Module | Lines | ESM exports | Functions | Decision nodes | Inbound | Outbound |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [`src/props.js`](../../src/props.js) | 3,544 | 2 | 310 | 2,133 | 2 | 20 |
| [`src/landmarks.js`](../../src/landmarks.js) | 2,670 | 2 | 359 | 690 | 3 | 1 |
| [`src/world.js`](../../src/world.js) | 1,876 | 1 | 244 | 1,189 | 1 | 22 |
| [`src/pedestrians.js`](../../src/pedestrians.js) | 1,614 | 1 | 174 | 1,030 | 1 | 12 |
| [`src/traffic.js`](../../src/traffic.js) | 1,491 | 1 | 128 | 1,062 | 1 | 17 |
| [`src/ui.js`](../../src/ui.js) | 1,479 | 2 | 281 | 741 | 1 | 11 |
| [`src/main.js`](../../src/main.js) | 1,112 | 0 | 126 | 541 | 0 | 60 |
| [`src/buildings.js`](../../src/buildings.js) | 1,069 | 3 | 111 | 821 | 2 | 10 |
| [`src/lmc-kit.js`](../../src/lmc-kit.js) | 437 | 49 | 80 | 175 | 65 | 1 |
| [`src/core.js`](../../src/core.js) | 219 | 34 | 49 | 86 | 36 | 1 |
| [`src/landmarks-city.js`](../../src/landmarks-city.js) | 83 | 1 | 0 | 0 | 2 | 51 |

`src/main.js` and `src/landmarks-city.js` have the highest eager fan-out.
`src/lmc-kit.js` and `src/core.js` have the highest fan-in. `src/props.js`
combines the largest source body and highest decision count with only two
direct consumers. This identifies distinct forms of coupling for review.

## Function rankings

Span includes every physical line between the function's first and last
token. The code-line column applies the same lexical classification within
that span. Both measures include nested declarations. Complexity starts at
one and counts each decision node only in its nearest enclosing function,
so decisions inside nested callbacks contribute to the nested callback.
This syntax-based cyclomatic estimate excludes path-feasibility analysis.
The JSON retains every function and the first 20 entries of each ranking.

| Longest function | Span | Code | Complexity |
| --- | ---: | ---: | ---: |
| [`props.js:1472` `generate`](../../src/props.js#L1472) | 1,851 | 1,673 | 1,128 |
| [`world.js:285` `createWorld`](../../src/world.js#L285) | 1,592 | 1,422 | 2 |
| [`pedestrians.js:51` `createPedestrians`](../../src/pedestrians.js#L51) | 1,564 | 1,375 | 37 |
| [`traffic.js:92` `createTraffic`](../../src/traffic.js#L92) | 1,400 | 1,297 | 10 |
| [`ui.js:319` `setupUI`](../../src/ui.js#L319) | 1,161 | 1,045 | 63 |
| [`vehicle.js:91` `createVehicle`](../../src/vehicles/vehicle.js#L91) | 985 | 860 | 10 |

| Highest function complexity | Complexity | Span |
| --- | ---: | ---: |
| [`props.js:1472` `generate`](../../src/props.js#L1472) | 1,128 | 1,851 |
| [`buildings.js:548` `edge`](../../src/buildings.js#L548) | 253 | 276 |
| [`streets.js:440` `roadMarksIter`](../../src/streets.js#L440) | 194 | 288 |
| [`traffic.js:662` `control`](../../src/traffic.js#L662) | 188 | 192 |
| [`pedestrians.js:961` `update`](../../src/pedestrians.js#L961) | 166 | 179 |
| [`buildings.js:892` `run`](../../src/buildings.js#L892) | 164 | 110 |
| [`vehicle.js:272` `physics`](../../src/vehicles/vehicle.js#L272) | 164 | 220 |

## Duplicate code verified at call sites

| Duplicate | Verified usage and boundaries |
| --- | --- |
| Point in a polygon of coordinate pairs | [`core.js:172`](../../src/core.js#L172) and [`lmc-batchG.js:27`](../../src/lmc-batchG.js#L27) use the same odd/even ray-crossing test with `[x, z]` pairs. Props calls the shared implementation for outer and hole rings during mask lookup. The landmark batch calls its local copy three times per depth sample to find a strip that fits inside the footprint. The flat-array variant in `world.js` has a different input representation. [Props call](../../src/props.js#L1419) [Landmark call](../../src/lmc-batchG.js#L31) [Flat-array variant](../../src/world.js#L45) |
| Angle wrapping to `[-π, π]` | Identical two-loop bodies appear in [`traffic.js:90`](../../src/traffic.js#L90), [`police.js:22`](../../src/police.js#L22) and [`props.js:815`](../../src/props.js#L815). Traffic and police call them on the signed steering error. In the parked-prop animation the same helper wraps roll, pitch and recovered yaw. The two-loop rule retains both exact endpoints. [Traffic call](../../src/traffic.js#L875) [Police call](../../src/police.js#L211) [Parked-prop calls](../../src/props.js#L1032) |

These are reviewed implementations with observed callers. The audit does
not estimate project-wide clone coverage.

## References needing context

- Two runtime smoke tests use explicit paths into `tools/build/node_modules`.
  Both paths exist after installation of the pinned Puppeteer package.
- `tools/perf/pubfront.mjs` serves `/old-pub-fronts.js` from a Git revision
  for its comparison page. The browser import is resolved by that local
  server rather than by a source file in the current checkout.
- `tools/spritesheet.mjs` imports `assets/peds/figure.js`, which is absent
  from the checkout. The current pedestrian asset code lives in other files.
