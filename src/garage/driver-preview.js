// Picciuattu shares the game's renderer and the pedestrian rig. Fitting an
// outfit here never mutates the driver in the street or the multiplayer look.
import { Color, OrthographicCamera, Scene, Vector2 } from 'three';
import { vp } from '../core/viewport.js';
import { createCharacter3D } from '../player/character3d.js';
import { TALL_SCALE } from '../player/character/rig.js';
import { poseFight } from '../sciarra/fight-pose.js';

// Vertical centre and height in metres. Keep headwear inside the frame.
const full = [.965, 2.13], detail = [1.47, .66], head = [1.51, .94], upper = [1.10, .91], legs = [.43, .98], feet = [.19, .48];
function framing(key, tile) {
  if (key === 'earring' || key === 'scar') return detail;
  if (/^(hair|beard|glasses|hat|eye|faceInk|neckInk|old)/.test(key)) return head;
  if (/^(shoes|shoeCol)/.test(key)) return feet;
  if (/^(bottom|botCol|leftLeg|rightLeg)/.test(key)) return legs;
  if (/Arm$/.test(key) || (tile && /^(top|braces|leather|chain|scarf|tattoo)/.test(key))) return tile ? upper : [1.12, 1.56];
  return full;
}
function fit(key, tile, spec) {
  const frame = framing(key, tile);
  if (!spec.tall || frame === feet || frame === full) return frame;
  if (frame === head || frame === detail) return [frame[0] + 1.29 * (TALL_SCALE - 1), frame[1]];
  return [frame[0] * TALL_SCALE, frame[1] * TALL_SCALE];
}
const angle = key => key === 'earring' ? -.48 : key === 'scar' ? .34 : key.startsWith('left') ? -.88 : key.startsWith('right') ? .88 : key === 'shoes' ? -.48 : -.15;
const poseFor = { kick:'kick', bonk:'punch', slap:'slap', headbutt:'headbutt', backhand:'backhand' };

export function driverPreview(renderer) {
  const scene = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, .01, 12);
  scene.background = new Color('#311c2b');
  const tiles = new Scene(), lens = camera.clone(), size = new Vector2();
  tiles.background = new Color('#392634');
  const queue = [], cache = new Map();
  let offset;
  let actor, outfit, box, rect, focus, height, centre, targetYaw, move, clock, fight;
  const observer = new ResizeObserver(() => { rect = null; });
  function show(spec, container, rail, yaw, combat, attack) {
    if (box !== container) {
      observer.disconnect();
      box = container;
      observer.observe(box);
    }
    rect = null;
    if (outfit !== spec) {
      if (!actor) {
        actor = createCharacter3D(spec);
        scene.add(actor.root);
      } else actor.setLook(spec);
      outfit = spec;
    }
    focus = fit(rail, false, spec);
    fight = combat;
    offset = fight ? .75 : angle(rail);
    targetYaw = yaw + offset;
    if (move !== attack || clock == null) { clock = 0; move = attack; }
    if (!height) {
      [centre, height] = focus;
      actor.root.rotation.y = targetYaw;
    }
  }
  function tile({ spec, field, canvas, key }) {
    const model = createCharacter3D(spec);
    const [y, span] = fit(field, true, spec);
    model.root.rotation.y = angle(field);
    tiles.add(model.root);
    lens.position.set(0, y, 4);
    lens.zoom = 2 / span;
    lens.updateProjectionMatrix();
    renderer.getSize(size);
    const px = Math.min(canvas.width, renderer.domElement.width, renderer.domElement.height);
    const w = px / renderer.getPixelRatio();
    try {
      renderer.setScissorTest(true);
      renderer.setViewport(0, 0, w, w);
      renderer.setScissor(0, 0, w, w);
      renderer.render(tiles, lens);
      const image = renderer.domElement;
      canvas.getContext('2d').drawImage(image, 0, image.height - px, px, px, 0, 0, canvas.width, canvas.height);
      if (cache.size >= 64) cache.delete(cache.keys().next().value);
      // Cache a detached bitmap so an old tile cannot retain the entire menu.
      const imageCopy = canvas.cloneNode();
      imageCopy.getContext('2d').drawImage(canvas, 0, 0);
      cache.set(key, imageCopy);
    } finally {
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, size.x, size.y);
      model.dispose();
    }
  }
  function frame(dt) {
    if (queue.length) tile(queue.shift());
    rect ||= box.parentElement.getBoundingClientRect();
    const t = 1 - Math.exp(-17 * dt);
    height += (focus[1] - height) * t;
    centre += (focus[0] - centre) * t;
    actor.root.rotation.y += (targetYaw - actor.root.rotation.y) * t;
    clock = (clock + dt) % 2.6;
    if (fight) {
      const strike = poseFor[move] && clock < .72;
      const bones = actor.beginPose().children[0].skeleton.bones;
      poseFight(bones, strike ? poseFor[move] : 'guard', strike ? clock / .72 : clock);
    } else actor.foot(dt, 0);
    const scale = Math.max(1, Math.min(rect.height / height, rect.width / 1.22));
    const x = rect.left + rect.width * .55, y = rect.top + rect.height * .5;
    camera.position.set(0, centre, 4);
    camera.left = -x / scale;
    camera.right = (vp.w - x) / scale;
    camera.top = y / scale;
    camera.bottom = (y - vp.h) / scale;
    camera.updateProjectionMatrix();
  }
  function close() {
    observer.disconnect();
    cache.clear();
    actor?.dispose();
    actor = outfit = box = rect = move = null;
    height = clock = queue.length = 0;
  }
  return {scene, camera, frame, show, queue, cache, close, rotate(yaw) { targetYaw = yaw + offset; }, get active() { return !!actor; }};
}
