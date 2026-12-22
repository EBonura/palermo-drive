// Every object of the scene is born with the fields the game and three.js add to some of them later. A browser reads a field fast
// only from objects laid out alike, and the renderer reads dozens from each one in every frame: 1,217 meshes had 68 layouts,
// depending on what had happened to them and in which order. Undefined is what a missing field reads as, and a method kept on the
// object is the one its class gave it, so nothing else changes. A new field set on meshes after they are made goes in this list.
const FIELDS = ['boundingSphere', '_listeners', '_cellLevel', '_leanSlot', '_leanDraw', '_leanDepth', '_pdReleased'];
const METHODS = ['onBeforeRender', 'intersectsFrustum', 'onBeforeShadow', 'onAfterShadow'];

export function oneObjectLayout(source) {
  const start = source.indexOf('class Object3D extends EventDispatcher {'), last = '\t\tthis.pivot = null;\n';
  const at = source.indexOf(last, start);
  if (start < 0 || at < 0 || source.indexOf(last, at + 1) >= 0) throw new Error('three.js changed: the end of Object3D\'s constructor was not found (tools/build/object-layout.mjs)');
  const end = at + last.length;
  return source.slice(0, end) + FIELDS.map(f => `\t\tthis.${f} = undefined;\n`).join('') + METHODS.map(m => `\t\tthis.${m} = this.${m};\n`).join('') + source.slice(end);
}
