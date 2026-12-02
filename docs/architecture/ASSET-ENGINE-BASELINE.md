# Asset engine baseline

The functional baseline is `f36414b` on `feature/gameplay-e-diagnostica`. Eight street furniture models were already expressed as JavaScript recipes. The migration keeps their mesh writer, the shared standard material, the existing placement queries and collision engine, and the per-cell instancing and tile lifecycle.

Local changes to four performance tools and three untracked performance files were backed up under the ignored `data/local/asset-engine/` directory and excluded from the asset commits. That directory also holds the baseline production distribution and reports.

The Windows workstation has an Intel Core i5-1145G7 and Intel Iris Xe Graphics. Chrome 158 ran with ANGLE/D3D11, a 1,280 × 720 viewport, DPR 1 and no CPU or network throttling. The local benchmark used a fresh browser process and the same gzip server, spot route and `debug&fixres` query for each build. It reported the checked-out Git revision separately from the contents of the served directory. The baseline run served the preserved `f36414b` build, whose entry was `app.8be6f5a523.js`.

The baseline Python suite passed 88 tests. The JavaScript suite and Chrome smoke tests passed, including walking, bridges, city signage and kerb parking. The production build emitted 1,379 files. The app bundle was 4,754,540 bytes raw and 1,752,497 bytes with gzip level 6. The packaged world had 1,123 files and the core data digest was `8eb33aa227`.

On the baseline run, the loading screen was removed at 11.98 s and the first WebGL draw command in play state occurred at 11.99 s. The initial visible tiles were complete at 11.68 s and the visible queue was stable for two seconds at 15.24 s. The harness observed no page errors or missing resources. These times record one run on the test workstation. Display presentation and input responsiveness require separate probes.
