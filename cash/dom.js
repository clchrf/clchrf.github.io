import { ICONS } from './icons.js';

export const $ = (id) => document.getElementById(id);

/** 建立元素。文字一律當純文字放進去，不會被當成 HTML。 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key in el && typeof value !== 'string') el[key] = value;
    else el.setAttribute(key, value);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export function icon(name) {
  const make = (tag, attrs) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
    return el;
  };
  const svg = make('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' });
  svg.append(...ICONS[name].map(([tag, attrs]) => make(tag, attrs)));
  return svg;
}

export const field = (label, input) => h('label', { class: 'field', for: input.id }, label, input);

export const choices = (legend, name, options, selected, { type = 'radio', className = '' } = {}) =>
  h('fieldset', legend ? {} : { 'aria-label': '怎麼付' }, legend && h('legend', {}, legend),
    h('div', { class: `choices ${className}` }, options.map(([value, text]) =>
      h('label', {}, h('input', { type, name, value: String(value), checked: selected.includes(value) }), h('span', {}, text)))));

let toastTimer;
export function toast(message, undo) {
  $('toast').replaceChildren(h('span', {}, message), ...(undo ? [h('button', { type: 'button', onclick: undo }, '復原')] : []));
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, undo ? 6000 : 2500);
}

export function openDialog(title, ...body) {
  $('dialog-title').textContent = title;
  $('dialog-body').replaceChildren(...body);
  if (!$('dialog').open) $('dialog').showModal();
}
export const closeDialog = () => $('dialog').close();

/** 送出表單時鎖住按鈕，失敗就把原因寫在表單裡，內容保留。 */
export function onSubmit(form, action) {
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  form.querySelector('.primary').before(error);
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector('.primary');
    error.hidden = true;
    button.disabled = true;
    try {
      await action(new FormData(form));
    } catch (e) {
      error.textContent = e.message;
      error.hidden = false;
    } finally {
      button.disabled = false;
    }
  });
}
