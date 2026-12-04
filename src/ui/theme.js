export const THEMES = {
  rosanero: { name: 'rosanero', label: 'Rosanero' },
  midnight: { name: 'midnight', label: 'Midnight Cyan' },
  sunset: { name: 'sunset', label: 'Palermo Sunset' },
  'high-contrast': { name: 'high-contrast', label: 'High Contrast' },
};

export const PRESETS = Object.freeze([
  'flat', 'glass', 'solid', 'outline', 'elevated', 'retro', 'arcade', 'metallic', 'minimal',
]);

const TOKEN_MAP = {
  accent: '--pd-ui-accent',
  accentText: '--pd-ui-accent-text',
  text: '--pd-ui-text',
  surface: '--pd-ui-surface',
  surfaceAlt: '--pd-ui-surface-alt',
  border: '--pd-ui-border',
  muted: '--pd-ui-muted',
  success: '--pd-ui-success',
  warning: '--pd-ui-warning',
  danger: '--pd-ui-danger',
  radius: '--pd-ui-radius',
  shadow: '--pd-ui-shadow',
  font: '--pd-ui-font',
  transition: '--pd-ui-transition',
};

export function applyTheme(target, themeName = 'rosanero', tokens = null) {
  const name = Object.prototype.hasOwnProperty.call(THEMES, themeName) ? themeName : 'rosanero';
  if (target?.dataset) target.dataset.pdTheme = name;
  if (tokens && target?.style) applyTokens(target, tokens);
  return name;
}

export function applyPreset(target, preset = 'solid') {
  const name = PRESETS.includes(preset) ? preset : 'solid';
  if (target?.dataset) target.dataset.pdPreset = name;
  return name;
}

export function applyTokens(target, tokens = {}) {
  if (!target?.style || !tokens || typeof tokens !== 'object') return;
  for (const [key, value] of Object.entries(tokens)) {
    if (value === undefined || value === null || value === '') continue;
    const cssVar = key.startsWith('--') ? key : TOKEN_MAP[key];
    if (cssVar) target.style.setProperty(cssVar, String(value));
  }
}

export function applyThemeConfig(target, config = {}) {
  if (!config || typeof config !== 'object') return;
  if (config.theme) applyTheme(target, config.theme);
  if (config.preset) applyPreset(target, config.preset);
  if (config.tokens) applyTokens(target, config.tokens);
}
