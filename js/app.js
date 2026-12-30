import { $, $$, esc, main, icon, pick } from './ui.js';
import { loadStore, store } from './db.js';
import { loadClips, hush } from './audio.js';
import { checkTools, getTools, engine } from './engine.js';
import { speakView, presentView, scriptView, sparView, bankView, start, abort, busy } from './practice.js';
import { resultView, leave } from './result.js';
import { connectView, cameFrom, toolsCard } from './connect.js';
import { loadKey } from './groq.js';
import { soundsView, soundView, soundEditView, today, leaveSounds } from './sounds.js';
import { progressView } from './progress.js';
import { settingsView, leaveSettings } from './settings.js';
import { micView, leaveMic } from './miccheck.js';

let quick, offHome;
function home() {
  quick ??= pick(store.topics) || 'Anything you like'; const s = today(), lim = store.settings.timeLimits[0] || 60;
  main().innerHTML = `<header class="brand"><img src="icons/icon.svg" alt="" width="34" height="34"><b>Podium</b></header>
    <section class="hero"><p>${lim} seconds on</p><h1>${esc(quick)}</h1><div class="row"><button class="btn sky big" id="q">${icon('mic')}Speak</button><button class="btn ghost" id="n">${icon('shuffle')}Another</button></div></section>
    <div id="tools"></div>
    <nav class="modes" aria-label="Practice modes">
      <a href="#/speak"><b>Speak</b><span>Pick a topic and a time</span>${icon('next')}</a>
      <a href="#/present"><b>Present</b><span>Your script, with a teleprompter or bullets</span>${icon('next')}</a>
      <a href="#/spar"><b>Spar</b><span>Answer a client, an interviewer or a tough crowd</span>${icon('next')}</a>
      <a href="#/sound/${esc(s.id)}" class="day"><b>Sounds</b><span>Today: ${esc(s.name)}</span>${icon('next')}</a></nav>`;
  $('#q').onclick = () => start({ mode: 'speak', title: quick, limit: lim });
  $('#n').onclick = () => { const o = store.topics.filter(t => t !== quick); if (o.length) quick = pick(o); $('.hero h1').textContent = quick; };
  const paint = () => { const el = $('#tools'); if (!el) return; el.innerHTML = toolsCard(); const b = $('[data-tools]', el); if (b) b.onclick = getTools; };
  paint(); engine.listeners.add(paint); offHome = () => engine.listeners.delete(paint);
}
const routes = { '': home, speak: speakView, present: a => a ? scriptView(a) : presentView(), spar: sparView, bank: bankView, sounds: soundsView, sound: soundView, 'sound-edit': soundEditView, take: resultView, progress: progressView, settings: settingsView, mic: micView, connect: connectView };
let last = '';
async function route() {
  if (last) cameFrom(last); last = location.hash || '#/';
  abort(); leave(); leaveSounds(); leaveSettings(); leaveMic(); hush(); offHome?.(); offHome = null; $$('dialog').forEach(d => d.close());
  const [k, a] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent), tab = k === 'progress' || k === 'take' ? 'progress' : ['settings', 'mic', 'connect'].includes(k) ? 'settings' : 'home';
  $$('#nav a').forEach(x => { x.dataset.t === tab ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'); });
  scrollTo(0, 0); await (routes[k] || home)(a);
}
$('#nav').innerHTML = [['home', '#/', 'mic', 'Practise'], ['progress', '#/progress', 'chart', 'Progress'], ['settings', '#/settings', 'gear', 'Settings']].map(([t, h, i, l]) => `<a href="${h}" data-t="${t}">${icon(i)}<span>${l}</span></a>`).join('');

if ('serviceWorker' in navigator) {
  // A new version, or the first visit, takes over with one reload, and only from the home screen.
  const upgrade = () => { if (!busy() && engine.downloading === null && !location.hash.replace(/^#\/?/, '')) location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', upgrade, { once: true });
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
addEventListener('beforeunload', e => { if (busy()) e.preventDefault(); });
try { await loadStore(); } catch { main().innerHTML = '<p class="card">This browser is blocking storage, so nothing can be saved. Turn off private browsing and reload.</p>'; throw new Error('no storage'); }
await Promise.all([loadClips(), loadKey(), checkTools().catch(() => {})]);
addEventListener('hashchange', route); route();
