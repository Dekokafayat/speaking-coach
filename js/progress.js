import { $, $$, esc, main, icon, when, toast, confirmDelete } from './ui.js';
import { store, allTakes, delTake } from './db.js';
import { aims } from './train.js';
import { measure, clock, isDrill } from './analysis.js';

const W = 340, H = 168, L = 34, R = 12, T = 12, B = 24;
const nice = max => { const s = [1, 2, 5, 10, 20, 25, 50, 100].find(x => max / x <= 4) || 200; return { step: s, top: Math.ceil(max / s) * s || s }; };
function chart(pts, { band, unit, min = 0 }) {
  const hi = Math.max(...pts.map(p => p.v), band ? band[1] : 0), { step, top } = nice((hi - min) * 1.05 || 1), max = min + top;
  const x = i => pts.length === 1 ? (L + W - R) / 2 : L + 6 + i * (W - L - R - 12) / (pts.length - 1), y = v => T + (H - T - B) * (1 - (v - min) / (max - min));
  const day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  let g = ''; for (let v = min; v <= max + .01; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${L - 7}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  return `<div class="chart" tabindex="0" data-pts='${esc(JSON.stringify(pts.map((p, i) => [x(i), y(p.v), Math.round(p.v * 10) / 10, when(p.at), p.title])))}' data-unit="${unit}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${unit}, ${pts.length} recordings, latest ${Math.round(pts.at(-1).v * 10) / 10}">
    ${band ? `<rect class="band" x="${L}" width="${W - L - R}" y="${y(band[1])}" height="${y(band[0]) - y(band[1])}" rx="3"/>` : ''}${g}
    <polyline class="ln" points="${pts.map((p, i) => `${x(i)},${y(p.v)}`).join(' ')}"/>${pts.length <= 20 ? pts.map((p, i) => `<circle class="pt" cx="${x(i)}" cy="${y(p.v)}" r="4"/>`).join('') : ''}
    <text x="${L}" y="${H - 5}">${day(pts[0].at)}</text>${pts.length > 1 && day(pts[0].at) !== day(pts.at(-1).at) ? `<text x="${W - R}" y="${H - 5}" text-anchor="end">${day(pts.at(-1).at)}</text>` : ''}
    <g class="cur" hidden><line y1="${T}" y2="${H - B}"/><circle r="6"/></g></svg><output class="tip"></output></div>`;
}
let mode = 'all';
export async function progressView() {
  const all = await allTakes(), S = { ...store.settings, ...aims() }, rows = all.filter(t => mode === 'all' || (mode === 'drill' ? isDrill(t.mode) : t.mode === mode)).map(t => ({ t, m: measure(t, S) }));
  const good = rows.filter(r => r.m.heard && r.m.fpm != null && (mode === 'drill' || !isDrill(r.t.mode))).slice(-40);
  const F = good.map(r => ({ v: r.m.fpm, at: r.t.at, title: r.t.title })), P = good.filter(r => r.m.wpm).map(r => ({ v: Math.round(r.m.wpm), at: r.t.at, title: r.t.title }));
  const pMin = P.length ? Math.max(0, Math.floor((Math.min(S.paceMin, ...P.map(p => p.v)) - 15) / 50) * 50) : 0;
  main().innerHTML = `<header class="top plain"><h1>Progress</h1></header>
    ${all.length ? `<div class="chips tabs" role="group" aria-label="Show">${[['all', 'All'], ['speak', 'Speak'], ['present', 'Present'], ['spar', 'Spar'], ['drill', 'Drills']].map(([k, l]) => `<button data-m="${k}" aria-pressed="${k === mode}">${l}</button>`).join('')}</div>` : ''}
    ${F.length ? `<section class="card"><h2>Fillers a minute</h2>${chart(F, { unit: 'fillers a minute' })}</section>` : ''}
    ${P.length ? `<section class="card"><h2>Words a minute</h2><p class="key"><i class="sw"></i>Your target, ${S.paceMin} to ${S.paceMax}</p>${chart(P, { band: [S.paceMin, S.paceMax], unit: 'words a minute', min: pMin })}</section>` : ''}
    ${all.some(t => t.mode === 'check') ? '<nav class="modes"><a href="#/before"><b>Before and after</b><span>Hear your first and latest, back to back</span>' + icon('next') + '</a></nav>' : ''}
    ${!F.length ? `<section class="card empty"><h2>${rows.length ? 'Charts appear once a recording has a transcript' : 'Your recordings will show up here'}</h2><p>${rows.length ? 'Open one below to get it.' : 'Do one 60-second round and you will have a starting point.'}</p>${rows.length ? '' : '<a class="btn" href="#/speak">Do one now</a>'}</section>` : ''}
    ${rows.length ? `<h2>Recordings</h2><ul class="list takes">${rows.slice().reverse().map(({ t, m }) => `<li><a href="#/take/${t.id}"><b>${esc(t.title)}</b><small>${when(t.at)}, ${clock(t.dur)}${m.heard ? `<br>${m.fpm == null ? '' : `${Math.round(m.fpm * 10) / 10} fillers a minute, `}${m.wpm ? Math.round(m.wpm) + ' words a minute' : ''}` : '<br>No transcript yet'}</small></a><button class="iconbtn" data-del="${t.id}" aria-label="Delete ${esc(t.title)}">${icon('bin')}</button></li>`).join('')}</ul>` : ''}`;
  $$('[data-m]').forEach(b => { b.onclick = () => { mode = b.dataset.m; progressView(); }; });
  $$('[data-del]').forEach(b => { b.onclick = async () => { if (await confirmDelete('Delete this recording?', 'The audio, transcript and score go for good.')) { await delTake(b.dataset.del); toast('Deleted.'); progressView(); } }; });
  $$('.chart').forEach(c => {
    const pts = JSON.parse(c.dataset.pts), cur = $('.cur', c), tip = $('.tip', c); let k = pts.length - 1;
    const show = i => { k = Math.max(0, Math.min(pts.length - 1, i)); const [x, y, v, at, title] = pts[k]; cur.removeAttribute('hidden'); const l = $('line', cur), o = $('circle', cur); l.setAttribute('x1', x); l.setAttribute('x2', x); o.setAttribute('cx', x); o.setAttribute('cy', y); tip.textContent = `${v} ${c.dataset.unit}. ${title}, ${at}`; };
    const at = e => { const r = $('svg', c).getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W; show(pts.reduce((b, p, i) => Math.abs(p[0] - px) < Math.abs(pts[b][0] - px) ? i : b, 0)); };
    c.onpointermove = c.onpointerdown = at; c.onkeydown = e => { if (e.key === 'ArrowLeft') show(k - 1); if (e.key === 'ArrowRight') show(k + 1); };
    tip.textContent = `Latest: ${pts.at(-1)[2]} ${c.dataset.unit}`;
  });
}
