export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const pick = a => a[Math.floor(Math.random() * a.length)];
export const main = () => $('#main');
export const go = h => { location.hash = h; };
export const when = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const I = {
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>', pause: '<path d="M8.5 6v12M15.5 6v12" stroke-width="3"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>', stop: '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/>',
  back: '<path d="M14.5 5.5 8 12l6.5 6.5"/>', shuffle: '<path d="M4 7h3.5l9 10H20M4 17h3.5l2.6-2.9M13.6 9.9 16.5 7H20M18 5l2 2-2 2M18 15l2 2-2 2"/>',
  next: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>', sound: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  chart: '<path d="M4 18.5 9.5 12l4 3.5L20 7"/>', gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  bin: '<path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7"/>', close: '<path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/>', plus: '<path d="M12 5v14M5 12h14"/>', edit: '<path d="M5 19l.8-3.6L16 5.2l2.8 2.8L8.6 18.2z"/>',
};
export const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${I[n]}</svg>`;

export const BUZZ = [250, 100, 250];
export const buzz = () => { try { return !!navigator.vibrate?.(BUZZ); } catch { return false; } };
let tt;
export function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }

// A bottom sheet. Resolves with the pressed button's value, or null.
export function sheet(html, onOpen) {
  return new Promise(ok => {
    const d = document.createElement('dialog'); d.className = 'sheet'; d.innerHTML = `<form method="dialog">${html}</form>`;
    document.body.append(d);
    d.addEventListener('click', e => { if (e.target === d) d.close(''); const b = e.target.closest('button[value]'); if (b) { e.preventDefault(); d.close(b.value); } });
    d.addEventListener('submit', e => { e.preventDefault(); d.close(d.querySelector('button[data-default]')?.value || ''); });
    d.addEventListener('close', () => { const v = d.returnValue, f = Object.fromEntries(new FormData(d.firstChild)); d.remove(); ok(v ? { v, f } : null); });
    d.showModal(); onOpen?.(d);
  });
}
export const confirmDelete = async (title, text, label = 'Delete') => !!(await sheet(`<h2>${esc(title)}</h2><p>${esc(text)}</p><button class="btn danger wide" value="yes">${esc(label)}</button><button class="btn quiet wide" value="">Keep</button>`));
export const head = (title, back = '#/', extra = '') => `<header class="top"><a class="iconbtn" href="${back}" aria-label="Back">${icon('back')}</a><h1>${esc(title)}</h1>${extra}</header>`;
