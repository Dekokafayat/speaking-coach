import { $, $$, esc, main, icon, pick } from './ui.js';
import { loadStore, store } from './db.js';
import { loadClips, hush } from './audio.js';
import { checkTools, getTools, engine } from './engine.js';
import { speakView, presentView, scriptView, sparView, bankView, start, abort, busy } from './practice.js';
import { resultView, leave } from './result.js';
import { connectView, cameFrom, toolsCard } from './connect.js';
import { loadKey } from './groq.js';
import { todayCard, wireToday, planView, paceView, pauseView, passagesView, wordsView, beforeView, leaveTrain, dropCtx } from './train.js';
import { soundsView, soundView, soundEditView, today, leaveSounds } from './sounds.js';
import { progressView } from './progress.js';
import { settingsView, leaveSettings } from './settings.js';
import { micView, leaveMic } from './miccheck.js';

let quick, offHome;
const link = (h, b, t) => `<a href="${h}"><b>${b}</b><span>${t}</span>${icon('next')}</a>`;
function home() {
  quick ??= pick(store.topics) || 'Anything you like'; const s = today(), lim = store.settings.timeLimits[0] || 60, nw = store.tricky.filter(x => x.state === 'new' || x.state === 'keep').length;
  main().innerHTML = `<header class="brand"><img src="icons/icon.svg" alt="" width="34" height="34"><b>Podium</b></header>
    ${todayCard()}<div id="tools"></div>
    <section class="card quick"><small>Or ${lim} seconds on</small><h2>${esc(quick)}</h2><div class="row"><button class="btn" id="q">${icon('mic')}Speak</button><button class="btn quiet" id="n">${icon('shuffle')}Another</button></div></section>
    <h2>Drills</h2><nav class="modes" aria-label="Drills">
      ${link('#/pace', 'Paced reading', 'Read along at a calmer speed')}${link('#/pause', 'Pause practice', 'Get comfortable with silence')}${link(`#/sound/${esc(s.id)}`, 'Sounds', `Today: ${esc(s.name)}`)}${link('#/words', 'Your tricky words', nw ? `${nw} to work on` : 'Collected as you practise')}</nav>
    <h2>Real talk</h2><nav class="modes" aria-label="Real talk">
      ${link('#/speak', 'Speak', 'Pick a topic and a time')}${link('#/present', 'Present', 'Your script, with a teleprompter or bullets')}${link('#/spar', 'Spar', 'Answer a client, an interviewer or a tough crowd')}</nav>`;
  wireToday(() => { offHome?.(); home(); });
  $('#q').onclick = () => start({ mode: 'speak', title: quick, limit: lim });
  $('#n').onclick = () => { const o = store.topics.filter(t => t !== quick); if (o.length) quick = pick(o); $('.quick h2').textContent = quick; };
  const paint = () => { const el = $('#tools'); if (!el) return; el.innerHTML = toolsCard(); const b = $('[data-tools]', el); if (b) b.onclick = getTools; };
  paint(); engine.listeners.add(paint); offHome = () => engine.listeners.delete(paint);
}
const routes = { '': home, speak: speakView, present: a => a ? scriptView(a) : presentView(), spar: sparView, bank: bankView, sounds: soundsView, sound: soundView, 'sound-edit': soundEditView, take: resultView, progress: progressView, settings: settingsView, mic: micView, connect: connectView, plan: planView, pace: paceView, pause: pauseView, passages: passagesView, words: wordsView, before: beforeView };
let last = '';
async function route() {
  if (last) cameFrom(last); last = location.hash || '#/';
  abort(); leave(); leaveSounds(); leaveSettings(); leaveMic(); leaveTrain(); hush(); offHome?.(); offHome = null; $$('dialog').forEach(d => d.close());
  const [k, a] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent), _ = dropCtx(k), tab = k === 'progress' || k === 'take' ? 'progress' : ['settings', 'mic', 'connect'].includes(k) ? 'settings' : 'home';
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
