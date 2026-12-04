import * as THREE from 'three';
import { setText } from '../src/ui/components.js';

export function createCompositionPreview(scene, panel, materialFor) {
  const select = panel.querySelector('select');
  const details = panel.querySelector('pre');
  const group = new THREE.Group();
  const guides = new THREE.Group();
  const marker = new THREE.SphereGeometry(0.035, 8, 6);
  const pivotMaterial = new THREE.MeshBasicMaterial({ color: '#ffc16b' });
  const anchorMaterial = new THREE.MeshBasicMaterial({ color: '#82efca' });
  scene.add(group, guides);
  let nodes = [], render;

  function show() {
    const selected = select.value === '' ? null : nodes[Number(select.value)];
    for (const { mesh, path, node } of nodes) {
      if (mesh) {
        const within = selected?.path.every((part, depth) => path[depth] === part);
        const ancestor = node.object && selected && path.every((part, depth) => selected.path[depth] === part);
        mesh.visible = node.visible !== false && (!selected || within || ancestor);
      }
    }
    for (const child of [...guides.children]) {
      guides.remove(child);
      if (child instanceof THREE.Box3Helper) child.dispose();
    }
    if (selected) {
      const { node } = selected;
      if (node.worldBounds) {
        const { min, max } = node.worldBounds;
        guides.add(new THREE.Box3Helper(new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max)), '#9ccaff'));
      }
      const addMarker = (position, material) => {
        const mesh = new THREE.Mesh(marker, material);
        mesh.position.copy(position);
        guides.add(mesh);
      };
      if (node.worldPivot) addMarker(new THREE.Vector3(...node.worldPivot), pivotMaterial);
      for (const point of Object.values(node.worldAnchors ?? {})) {
        addMarker(new THREE.Vector3(...point), anchorMaterial);
      }
    }
    const describe = ({ node, path }) => ({
      name: path.join(' / '),
      asset: node.asset,
      variant: node.variant,
      material: node.material,
      localMatrix: node.localMatrix,
      worldMatrix: node.worldMatrix,
      pivot: node.pivot,
      worldPivot: node.worldPivot,
      anchors: node.anchors,
      worldAnchors: node.worldAnchors,
      worldBounds: node.worldBounds,
      vertices: node.geometry?.attributes.position.count,
      triangles: node.geometry && (node.geometry.index?.count ?? node.geometry.attributes.position.count) / 3,
    });
    setText(details, JSON.stringify(selected ? describe(selected) : nodes.map(describe), null, 2));
    render?.(Boolean(selected), selected?.node);
  }

  select.addEventListener('change', show);
  return {
    set(tree, onIsolate) {
      for (const geometry of new Set(nodes.map(({ mesh, node }) => !node.object && mesh?.geometry).filter(Boolean))) {
        geometry.dispose();
      }
      group.clear();
      nodes = [];
      render = onIsolate;
      panel.hidden = !tree;
      select.replaceChildren(new Option('All components', ''));
      function visit(node, path, depth) {
        const mesh = node.object ?? (node.geometry ? new THREE.Mesh(node.geometry, materialFor(node.material)) : null);
        select.add(new Option('\u00a0\u00a0'.repeat(depth) + node.name, String(nodes.length)));
        nodes.push({ node, mesh, path });
        if (mesh && !node.object) group.add(mesh);
        node.children?.forEach((child, index) => visit(child, [...path, index + ' ' + child.name], depth + 1));
      }
      if (tree) {
        const roots = Array.isArray(tree) ? tree : [tree];
        roots.forEach((root, index) => visit(root, [index + ' ' + root.name], 0));
      }
      show();
    },
    set visible(value) { group.visible = value; },
  };
}
