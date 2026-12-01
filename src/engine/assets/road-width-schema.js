export const CARRIAGEWAY_WIDTHS_ID = 'carriageway-widths';

export function validateCarriagewayWidths(definition, fail) {
  const { generator, widths, fallbackWidth } = definition;
  for (const key of Object.keys(definition)) {
    if (!['id', 'schemaVersion', 'category', 'generator', 'dependencies', 'widths', 'fallbackWidth'].includes(key)) {
      fail(key, 'unknown road profile field');
    }
  }
  if (generator !== CARRIAGEWAY_WIDTHS_ID) fail('generator', 'expected carriageway-widths');
  if (!widths || typeof widths !== 'object' || Array.isArray(widths) || !Object.keys(widths).length) {
    fail('widths', 'expected named road widths');
  }
  for (const [kind, width] of Object.entries(widths)) {
    if (!/^[a-z][a-z_]*$/.test(kind) || !Number.isFinite(width) || width <= 0) {
      fail('widths.' + kind, 'expected a road kind with a positive width');
    }
  }
  if (!Number.isFinite(fallbackWidth) || fallbackWidth <= 0) fail('fallbackWidth', 'expected a positive width');
}
