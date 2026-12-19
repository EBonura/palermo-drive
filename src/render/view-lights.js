// Three supplies one light state per view, but uploads it again after each
// program switch. Keep the first upload per program and view. Never cache
// samplers: texture units are assigned anew for each material.
const shared = ['ambientLightColor', 'lightProbe', 'directionalLights',
  'directionalLightShadows', 'directionalShadowMatrix', 'hemisphereLights',
  'pointLights', 'spotLights'];

export function viewLights(info) {
  const installed = new WeakSet();
  let view = 0, active = false;
  function wrap(uniform) {
    const upload = uniform.setValue;
    let last = -1, frame = -1, source;
    uniform.setValue = function (gl, value, textures) {
      if (active && last === view && source === value && frame === info.render.frame) return;
      upload.call(this, gl, value, textures);
      last = active ? view : -1;
      source = value;
      frame = info.render.frame;
    };
  }
  return {
    reset(enabled) { active = enabled; view++; },
    install(program) {
      if (!active || !program || installed.has(program)) return;
      installed.add(program);
      const map = program.getUniforms().map;
      for (const key of shared) if (map[key]) wrap(map[key]);
    },
  };
}
