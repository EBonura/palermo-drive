import { setPressed } from './components.js';

// The screen supplies labels and optional specialised controls; it owns the values.
export function settingRowMarkup(option, { control, className = '', label = true } = {}) {
  const heading = label ? `<div class="pd-lab"><span data-k="${option.label}" data-two></span>${option.type === 'slider' ? '<span class="pd-val"></span>' : ''}</div>` : '';
  const body = control ?? (option.type === 'seg'
    ? `<div class="pd-seg" role="group">${option.vals.map(v => `<button class="pd-segb" data-nav type="button" data-v="${v[0]}" aria-pressed="false"><span ${v[1] ? `data-k="${v[1]}"` : ''}>${v[2] || ''}</span></button>`).join('')}</div>`
    : `<div class="pd-slider" data-nav role="slider" tabindex="0" aria-valuemin="${option.min}" aria-valuemax="${option.max}"><div class="pd-track"><div class="pd-fill"></div></div><div class="pd-thumb"></div></div>`);
  return `<div class="pd-row${className ? ` ${className}` : ''}" data-opt="${option.key}">${heading}${body}</div>`;
}

// Cache nodes once; updates touch only controls bound to the existing settings owner.
export function bindSettingRows(root, options, getValue) {
  const rows = options.map(option => ({ option, elements: [...root.querySelectorAll(`[data-opt="${option.key}"]`)].map(row => option.type === 'seg'
    ? { buttons: [...row.querySelectorAll('.pd-segb')] }
    : { fill: row.querySelector('.pd-fill'), thumb: row.querySelector('.pd-thumb'), value: row.querySelector('.pd-val'), slider: row.querySelector('.pd-slider') }) }));
  return () => {
    for (const { option: o, elements } of rows) {
      const value = getValue(o);
      for (const el of elements) {
        if (el.buttons) for (const button of el.buttons) setPressed(button, String(button.dataset.v) === String(value));
        else {
          const fraction = (value - o.min) / (o.max - o.min), text = o.fmt(value);
          el.fill.style.width = fraction * 100 + '%';
          el.thumb.style.left = `calc(8px + (100% - 16px) * ${fraction})`;
          el.value.textContent = text;
          el.slider.setAttribute('aria-valuenow', value);
          el.slider.setAttribute('aria-valuetext', text);
        }
      }
    }
  };
}
