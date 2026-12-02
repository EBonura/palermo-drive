function paintPanel(g, w, h, style, appearance) {
  g.clearRect(0, 0, w, h);
  if (style.painter === 'slats') {
    const { start, step, top, width, heightInset, colors } = style.slats;
    if (colors.length === 1) g.fillStyle = colors[0];
    for (let x = start; x < w; x += step) {
      if (colors.length > 1) g.fillStyle = colors[(x / step | 0) % colors.length];
      g.fillRect(x, top, width, h - heightInset);
    }
  } else if (style.painter === 'lattice') {
    const { step, lineWidth, color } = style.lattice;
    g.strokeStyle = color;
    g.lineWidth = lineWidth;
    for (let x = -h; x < w + h; x += step) {
      g.beginPath(); g.moveTo(x, h); g.lineTo(x + h, 0); g.stroke();
      g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h, h); g.stroke();
    }
  } else {
    const { beamBands, rust } = appearance;
    for (const [bottom, top] of style.rows) {
      const y0 = h * bottom, y1 = h * top, height = y1 - y0;
      let previous;
      for (const [offset, size, color, fromTop] of beamBands) {
        if (previous !== color) g.fillStyle = color;
        g.fillRect(0, fromTop ? y1 - height * offset : y0 + height * offset, w, height * size);
        previous = color;
      }
      g.fillStyle = rust.color;
      for (let x = 0; x < w; x += rust.step + ((x * rust.stepFactor) % rust.stepRemainder)) {
        g.fillRect(x, y0 + height * rust.start, rust.width + x % rust.widthRemainder, height * rust.height);
      }
    }
  }
  let previous = style.slats?.colors.length === 1 ? style.slats.colors[0] : undefined;
  for (const [offset, ratio, height, color] of style.bands ?? []) {
    if (previous !== color) g.fillStyle = color;
    g.fillRect(0, h * ratio + offset, w, height);
    previous = color;
  }
  g.fillStyle = appearance.postColor;
  g.fillRect(0, 0, appearance.postWidth, h);
}

function panelGeometry(THREE, { panelLength, post, railPost }, { surfaceUv, postUv }, rail) {
  const pos = [], uv = [], indices = [];
  const quad = (a, b, c, d, texture) => {
    const i = pos.length / 3;
    pos.push(...a, ...b, ...c, ...d);
    uv.push(...texture);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  const h = panelLength / 2, postTexture = [...postUv, ...postUv, ...postUv, ...postUv];
  quad([-h, 0, 0], [h, 0, 0], [h, 1, 0], [-h, 1, 0], surfaceUv);
  const postQuads = (x, radius, z, zMin, zMax, height) => {
    quad([x - radius, 0, z], [x + radius, 0, z], [x + radius, height, z], [x - radius, height, z], postTexture);
    quad([x, 0, zMin], [x, 0, zMax], [x, height, zMax], [x, height, zMin], postTexture);
  };
  if (rail) {
    const { inset, halfWidth, z, zMin, zMax, height } = railPost;
    postQuads(-h + inset, halfWidth, z, zMin, zMax, height);
  } else {
    const { inset, radius, height } = post;
    for (const x of [-h + inset, h - inset]) postQuads(x, radius, 0, -radius, radius, height);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function buildFencePanels(THREE, { panelStyles, dimensions, panelAppearance }) {
  const [width, height] = panelAppearance.size;
  const geometries = new Map();
  return panelStyles.map(style => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    paintPanel(canvas.getContext('2d'), width, height, style, panelAppearance);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    // Keep the panel's draw order relative to the wall cap it intersects.
    const material = new THREE.MeshStandardMaterial({
      map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85, userData: { keepOrder: true },
    });
    const rail = !!style.beams;
    if (!geometries.has(rail)) geometries.set(rail, panelGeometry(THREE, dimensions, panelAppearance, rail));
    return { name: style.name, geometry: geometries.get(rail), material };
  });
}
