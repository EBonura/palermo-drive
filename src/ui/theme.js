export const THEMES = {
  rosanero: { name: 'rosanero', label: 'Rosanero' },
  midnight: { name: 'midnight', label: 'Midnight Cyan' },
  sunset: { name: 'sunset', label: 'Palermo Sunset' },
  'high-contrast': { name: 'high-contrast', label: 'High Contrast' },
};

export function applyTheme(target, themeName = 'rosanero') {
  const name = Object.prototype.hasOwnProperty.call(THEMES, themeName) ? themeName : 'rosanero';
  if (target?.dataset) target.dataset.pdTheme = name;
  return name;
}
