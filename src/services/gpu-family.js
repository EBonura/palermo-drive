export function gpuFamily(renderer, field) {   // the maker only (the name WebGL gives the GPU is in the join report: deviceFacts below)
  try {
    const g = renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'), s = x ? String(g.getParameter(x.UNMASKED_RENDERER_WEBGL)).toLowerCase() : '';
    if (field) {
      // Whitelist GPU series only, never send the renderer string.
      const a = /adreno(?:\s*\(tm\))?[ -]*(\d{3,4})/.exec(s);
      const m = /mali[ -]*([gt]?)(\d{2,5})/.exec(s);
      if (/swiftshader|llvmpipe|basic render driver/.test(s)) field.chip = 'software';
      else if (a) field.chip = 'adreno' + a[1];
      else if (m) field.chip = 'mali' + m[1].toUpperCase() + m[2];
    }
    return /apple/.test(s) ? 'apple' : /nvidia|geforce/.test(s) ? 'nvidia' : /amd|radeon/.test(s) ? 'amd' : /intel/.test(s) ? 'intel' : /adreno|qualcomm/.test(s) ? 'adreno' : /mali/.test(s) ? 'mali' : 'other';
  } catch (e) { return 'other'; }
}
