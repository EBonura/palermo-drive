// Use the existing random per-page nonce so every report, including short
// visits and context losses, can be grouped by tools/perf/render-trial.sql.
// Opted-out clients have no field object and keep the control renderer.
export const renderTrial = {depth:false, uniforms:false};

export function assignRenderTrial({gpu,d,vid}) {
  const enabled = gpu === 'mali' && d === 'phone' && /^[89a-f][0-9a-f]{15}$/.test(vid);
  renderTrial.depth = renderTrial.uniforms = enabled;
}
