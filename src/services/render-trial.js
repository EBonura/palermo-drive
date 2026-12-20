// The four hex digits come from the existing random per-page nonce. Keep this
// assignment in sync with tools/perf/render-{trial,matched}.sql. No new events.
// Opted-out clients never call assignRenderTrial and keep the control renderer.
export const renderTrial = {depth:false, uniforms:false};

export function assignRenderTrial({gpu,d,vid}) {
  const eligible = gpu === 'mali' && d === 'phone' && typeof vid === 'string' && /^[0-9a-f]{16}$/.test(vid);
  const arm = eligible ? parseInt(vid.slice(0,4),16) % 3 : 0;
  renderTrial.depth = arm === 1;
  renderTrial.uniforms = arm === 2;
}
