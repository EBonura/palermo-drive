export const THEMES = {
  rosanero: {
    name: 'rosanero',
    label: 'Rosanero',
    tokens: {
      '--pd-pink': '#e8559a',
      '--pd-hot': '#f06fae',
      '--pd-orange': '#f08ab8',
      '--pd-amber': '#f5a9c9',
      '--pd-cream': '#ffffff',
      '--pd-violet': '#8a3a62',
      '--pd-purple': '#0b0709',
      '--pd-deep': '#0b0709',
      '--pd-ink': '#120a0e',
      '--pd-ui-surface': 'rgba(18, 10, 14, 0.88)',
      '--pd-ui-surface-alt': 'rgba(34, 16, 26, 0.92)',
      '--pd-ui-border': 'rgba(232, 85, 154, 0.36)',
      '--pd-ui-text': '#ffffff',
      '--pd-ui-muted': 'rgba(255, 255, 255, 0.68)',
      '--pd-ui-accent': '#e8559a',
      '--pd-ui-accent-text': '#120a0e',
      '--pd-ui-success': '#4ade80',
      '--pd-ui-warning': '#fbbf24',
      '--pd-ui-danger': '#f87171',
    },
  },
  midnight: {
    name: 'midnight',
    label: 'Midnight Cyan',
    tokens: {
      '--pd-pink': '#38bdf8',
      '--pd-hot': '#7dd3fc',
      '--pd-orange': '#0ea5e9',
      '--pd-amber': '#bae6fd',
      '--pd-cream': '#f8fafc',
      '--pd-violet': '#1e3a5f',
      '--pd-purple': '#070b14',
      '--pd-deep': '#070b14',
      '--pd-ink': '#0f172a',
      '--pd-ui-surface': 'rgba(15, 23, 42, 0.9)',
      '--pd-ui-surface-alt': 'rgba(30, 41, 59, 0.94)',
      '--pd-ui-border': 'rgba(56, 189, 248, 0.36)',
      '--pd-ui-text': '#f8fafc',
      '--pd-ui-muted': 'rgba(248, 250, 252, 0.68)',
      '--pd-ui-accent': '#38bdf8',
      '--pd-ui-accent-text': '#0f172a',
      '--pd-ui-success': '#34d399',
      '--pd-ui-warning': '#fbbf24',
      '--pd-ui-danger': '#fb7185',
    },
  },
  sunset: {
    name: 'sunset',
    label: 'Palermo Sunset',
    tokens: {
      '--pd-pink': '#fb923c',
      '--pd-hot': '#fdba74',
      '--pd-orange': '#f97316',
      '--pd-amber': '#fde047',
      '--pd-cream': '#fffbeb',
      '--pd-violet': '#7c2d12',
      '--pd-purple': '#140905',
      '--pd-deep': '#140905',
      '--pd-ink': '#1c0d08',
      '--pd-ui-surface': 'rgba(28, 13, 8, 0.9)',
      '--pd-ui-surface-alt': 'rgba(48, 22, 12, 0.94)',
      '--pd-ui-border': 'rgba(251, 146, 60, 0.4)',
      '--pd-ui-text': '#fffbeb',
      '--pd-ui-muted': 'rgba(255, 251, 235, 0.7)',
      '--pd-ui-accent': '#fb923c',
      '--pd-ui-accent-text': '#1c0d08',
      '--pd-ui-success': '#4ade80',
      '--pd-ui-warning': '#fde047',
      '--pd-ui-danger': '#f87171',
    },
  },
  'high-contrast': {
    name: 'high-contrast',
    label: 'High Contrast',
    tokens: {
      '--pd-pink': '#ffea00',
      '--pd-hot': '#ffffff',
      '--pd-orange': '#ffea00',
      '--pd-amber': '#ffea00',
      '--pd-cream': '#ffffff',
      '--pd-violet': '#333333',
      '--pd-purple': '#000000',
      '--pd-deep': '#000000',
      '--pd-ink': '#000000',
      '--pd-ui-surface': '#000000',
      '--pd-ui-surface-alt': '#111111',
      '--pd-ui-border': '#ffffff',
      '--pd-ui-text': '#ffffff',
      '--pd-ui-muted': '#e5e5e5',
      '--pd-ui-accent': '#ffea00',
      '--pd-ui-accent-text': '#000000',
      '--pd-ui-success': '#00ff66',
      '--pd-ui-warning': '#ffea00',
      '--pd-ui-danger': '#ff3333',
    },
  },
};

export function getThemeTokens(themeName = 'rosanero') {
  return (THEMES[themeName] || THEMES.rosanero).tokens;
}

export function applyTheme(target, themeName = 'rosanero') {
  const theme = THEMES[themeName] || THEMES.rosanero;
  if (!target) return theme.name;
  if (target.dataset) target.dataset.pdTheme = theme.name;
  if (target.style && typeof target.style.setProperty === 'function') {
    for (const [key, value] of Object.entries(theme.tokens)) {
      target.style.setProperty(key, value);
    }
  }
  return theme.name;
}
