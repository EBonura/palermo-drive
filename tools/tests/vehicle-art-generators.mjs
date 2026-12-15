// tools/release/withbrowser.sh node tools/tests/vehicle-art-generators.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CHROME } from '../build/browser.mjs';

const req = createRequire(new URL('../build/package.json', import.meta.url));
const modules = ['garage/garage', 'vehicles/led-board', 'vehicles/traffic-geometry', 'vehicles/two-wheel-builder',
  'vehicles/appearance-engine', 'vehicles/plate-generator'];
const { outputFiles } = req('esbuild').buildSync({
  stdin: {
    contents: modules.map(name => `export * from "./${name}.js";`).join('\n'),
    resolveDir: fileURLToPath(new URL('../../src/', import.meta.url)),
  },
  nodePaths: [fileURLToPath(new URL('../build/node_modules/', import.meta.url))],
  bundle: true, write: false, define: { "import.meta.url": '"https://localhost/src/core/asset-url.js"' }, globalName: 'art',
});
const browser = await req('puppeteer-core').launch({ executablePath: CHROME, headless: true, args: ['--disable-gpu'] });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: outputFiles[0].text });
  const result = await page.evaluate(() => {
    function expect(ok, message) { if (!ok) throw new Error(message); }
    const lines = art.PARTS.find(p => p.id === 'line').opts;
    const { ROWS, COLS, CELL } = art.LED;
    let hash = 2166136261, boardBytes = 0;
    for (const { ref, to } of lines) {
      const m = art.ledBoard(ref, to), dots = art.ledDots(ref, to);
      expect(m === art.ledBoard(ref, to) && !m.toneMapped && m.userData.noShadow, ref);
      expect(!m.map.flipY && m.map.generateMipmaps, ref);
      const { data, width, height } = m.map.image;
      expect(width === COLS * CELL && height === ROWS * CELL, ref);
      for (let w = width, h = height; ; w = Math.max(1, w >> 1), h = Math.max(1, h >> 1)) {
        boardBytes += w * h * 4;
        if (w === 1 && h === 1) break;
      }
      // Sample every diode in UV order, including the cropped tail number.
      dots.forEach((lit, i) => {
        hash = Math.imul(hash ^ lit, 16777619) >>> 0;
        const x = (i % COLS) * CELL + 1, y = height - Math.floor(i / COLS) * CELL - 2;
        expect((data[(y * width + x) * 4] > 200) === !!lit, ref + ' dot ' + i);
      });
    }

    const models = art.listTwoWheelModels();
    for (const model of models) art.buildTwoWheelTrafficGeometry(model.id).dispose();
    expect(art.getPlateTextureCacheSize() === 0, 'discarded traffic plates still allocated');
    const bike = art.buildTwoWheeler(models[0].id, { plateText: 'AMUNÌ' });
    expect(bike.plates.userData.plateText === 'AMUNÌ', 'standalone plates missing');
    expect(bike.plates.children[0].material === bike.plates.children[1].material, 'pair sharing');
    bike.dispose();

    const player = art.createPlayerPlate('800A'), map = player.material.map, version = map.version;
    const original = map.image.toDataURL();
    player.setText('800A');
    expect(map.version === version, 'redundant upload');
    player.setText(art.PLAYER_PLATE_TEXTS[0]);
    expect(player.material.map === map && map.version === version + 1 && map.image.toDataURL() !== original, 'repaint');
    player.setText('800A');
    expect(map.image.toDataURL() === original, 'stale label');
    player.dispose();

    const atlas = art.createTrafficLicensePlateMaterial(), ctx = atlas.map.image.getContext('2d');
    art.LICENSE_PLATE_WORDS.forEach((word, row) => {
      expect(art.getLicensePlateIndex(word) === row, word);
      const pixels = ctx.getImageData(25, row * 64 + 4, 206, 56).data;
      expect(pixels.some((v, i) => i % 4 === 0 && v < 70), word + ' empty');
    });
    atlas.userData.disposePlateAtlas();

    let decalBytes = 0;
    const images = new Set(), ids = Object.keys(art.APPEARANCE_DATA.decals);
    for (const id of ids) {
      const texture = art.acquireDecalTexture(id), canvas = texture.image;
      expect(texture === art.renderDecalTexture(id) && art.getDecalRefCount(id) === 1, id);
      images.add(canvas.toDataURL());
      decalBytes += canvas.width * canvas.height * 4;
    }
    expect(images.size === ids.length, 'repeated decal artwork');
    art.disposeDecalCache();
    expect(art.getDecalCacheSize() === ids.length, 'active decals freed');
    ids.forEach(id => art.releaseDecalTexture(id));
    expect(art.getDecalCacheSize() === 0, 'unreleased decals');
    const sized = art.renderDecalTexture(ids[0], { width: 96, height: 48, bypassCache: true });
    expect(sized.image.width === 96 && sized.image.height === 48 && !art.getDecalCacheSize(), 'custom canvas');
    sized.dispose();
    return { lines: lines.length, hash, boardBytes, bikes: models.length, decals: ids.length, decalBytes };
  });
  assert.equal(result.hash, 421868822); // Original route masks in garage order.
  assert.ok(result.boardBytes <= 117504 * result.lines);
  assert.ok(result.decalBytes < 256 * 1024 * result.decals);
  console.log('Vehicle art checks passed', result);
} finally {
  await browser.close();
}
