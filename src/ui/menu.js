// Render static menu descriptors; the screen owns action dispatch and focus.
// Labels and attributes come from trusted application configuration.
export function menuMarkup(entries, { label, chevron = '', compact = false } = {}) {
  return entries.filter(entry => entry.visible !== false).map(entry => {
    if (entry.entries) return `<div class="${entry.className}">${menuMarkup(entry.entries, { label, chevron, compact })}</div>`;
    const classes = ['pd-btn', compact && 'sm', entry.className].filter(Boolean).join(' ');
    const attrs = [entry.attributes, entry.hidden && 'hidden', entry.disabled && 'disabled', entry.selected != null && `aria-pressed="${!!entry.selected}"`].filter(Boolean).join(' ');
    return `<button class="${classes}" data-nav data-do="${entry.action}" ${attrs} type="button">${label(entry.label)}${entry.chevron === false ? '' : chevron}</button>`;
  }).join('');
}
