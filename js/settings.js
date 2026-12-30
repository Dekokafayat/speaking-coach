import { $, $$, esc, main, icon, toast, confirmDelete, buzz } from './ui.js';
import { store, save, reset, DEFAULTS, clearTakes, allTakes, putTake } from './db.js';
import { engine, getTools, dropTools, TOTAL } from './engine.js';
import { captionsPossible } from './audio.js';
import { groq } from './groq.js';
import { disconnect } from './connect.js';
let off;
export const leaveSettings = () => { off?.(); off = null; };
export function settingsView() {
  leaveSettings(); const S = store.settings;
  const num = (id, l, min, max, step = 1) => `<label class="f short">${l}<input type="number" inputmode="decimal" id="${id}" min="${min}" max="${max}" step="${step}" value="${S[id]}"></label>`;
  main().innerHTML = `<header class="top plain"><h1>Settings</h1></header>
  <section class="card"><h2>Groq</h2>${groq.on ? '<p>Connected. It writes your transcripts, comments on what you said and plays your sparring partner.</p><div class="row"><a class="btn quiet" href="#/connect">Change key</a><button class="btn quiet" id="off">Disconnect</button></div>' : '<p>Free transcripts, comments on what you said, and a sparring partner who listens.</p><a class="btn" href="#/connect">Connect Groq</a>'}<a class="btn quiet wide" href="#/mic">Run the mic check</a></section>
  <section class="card"><h2>Fillers to listen for</h2><p>Tap “counts” or “possible” to switch. Possible ones wait for you to confirm or dismiss them.</p><ul class="fillers">${S.fillers.map((f, i) => `<li><b>${esc(f.text)}</b><button class="kind ${f.kind}" data-k="${i}">${f.kind === 'maybe' ? 'possible' : 'counts'}</button><button class="iconbtn" data-rm="${i}" aria-label="Remove ${esc(f.text)}">${icon('close')}</button></li>`).join('')}</ul>
    <form id="addf" class="row"><label class="f grow">Add a word or phrase<input id="nf" maxlength="30" autocapitalize="off"></label><button class="btn">Add</button></form></section>
  <section class="card"><h2>Timing and pace</h2><div class="grid2">${num('paceMin', 'Slowest pace, words a minute', 60, 250, 5)}${num('paceMax', 'Fastest pace, words a minute', 60, 250, 5)}${num('prep', 'Seconds to prepare', 0, 60)}${num('longPause', 'A long pause is, in seconds', .5, 10, .5)}${num('sparQuestions', 'Questions in a sparring round', 1, 10)}</div>
    <label class="switch"><input type="checkbox" id="nudge" ${S.paceNudge ? 'checked' : ''}><span>Buzz when I start rushing</span></label><button class="btn quiet" id="tb">Test the buzz</button><p class="note">It guesses your speed from the rhythm of your voice, so it can be wrong. While your plan is running, it follows the plan’s aim.</p>
    <label class="f">Speak time limits, in seconds<input id="limits" value="${S.timeLimits.join(', ')}" inputmode="text"></label></section>
  <section class="card"><h2>Speak topics</h2><label class="f">One per line<textarea id="topics" rows="8">${esc(store.topics.join('\n'))}</textarea></label></section>
  <section class="card"><h2>Also yours to edit</h2><ul class="list flat"><li><a href="#/present"><b>Scripts</b></a>${icon('next')}</li>${Object.entries(store.personas).map(([k, p]) => `<li><a href="#/bank/${k}"><b>${esc(p.name)} questions</b></a>${icon('next')}</li>`).join('')}<li><a href="#/sounds"><b>Sounds</b></a>${icon('next')}</li><li><a href="#/passages/pace"><b>Paced reading passages</b></a>${icon('next')}</li><li><a href="#/passages/pause"><b>Pause practice scripts</b></a>${icon('next')}</li><li><a href="#/plan"><b>Your 12-week plan</b></a>${icon('next')}</li></ul></section>
  <section class="card" id="tools"></section>
  <section class="card"><h2>Live captions</h2><p>${captionsPossible ? 'Shows words on screen as you speak, using Chrome. <strong>Chrome may send your voice to Google for this.</strong> On some phones it also stops the recording from working, so run the mic check first.' : 'This browser does not offer live captions.'}</p>${captionsPossible ? `<label class="switch"><input type="checkbox" id="cap" ${S.liveCaptions ? 'checked' : ''}><span>Use live captions</span></label>` : ''}</section>
  <section class="card"><h2>Where your voice goes</h2>${groq.on ? '<p>Your recordings are kept only on this phone. A copy goes to Groq to be written down, along with the transcript for your comment. Groq says it doesn’t keep them by default, but may log some for up to 30 days unless you <a href="https://console.groq.com/settings/data-controls" target="_blank" rel="noopener noreferrer">turn that off</a>.</p>' : '<p>Nowhere. Recordings, transcripts and scores stay in this browser on this phone.</p>'}<p>Live captions are separate, and may use Google if you switch them on.</p><p>Clearing Chrome’s site data deletes everything, so keep a backup of your scores and settings.</p>
    <div class="row"><button class="btn quiet" id="exp">Save a backup</button><label class="btn quiet">Restore<input type="file" id="imp" accept=".json,application/json" hidden></label></div><p class="note">Backups hold scores, transcripts and settings, not audio or your Groq key. Save audio you care about from its own page.</p>
    <button class="btn danger wide" id="wipe">Delete all recordings</button><button class="btn quiet wide" id="rs">Reset all settings and content</button></section>`;
  const set = () => save('settings');
  $$('[data-k]').forEach(b => { b.onclick = async () => { const f = S.fillers[b.dataset.k]; f.kind = f.kind === 'maybe' ? 'sure' : 'maybe'; await set(); b.className = 'kind ' + f.kind; b.textContent = f.kind === 'maybe' ? 'possible' : 'counts'; }; });
  $$('[data-rm]').forEach(b => { b.onclick = async () => { S.fillers.splice(+b.dataset.rm, 1); await set(); redraw(); }; });
  $('#addf').onsubmit = async e => { e.preventDefault(); const t = $('#nf').value.trim(); if (!t) return; if (S.fillers.some(f => f.text.toLowerCase() === t.toLowerCase())) return toast('That one is already on the list.'); S.fillers.push({ text: t, kind: 'sure' }); await set(); redraw(); };
  for (const id of ['paceMin', 'paceMax', 'prep', 'longPause', 'sparQuestions']) $('#' + id).onchange = e => {
    const i = e.target; let v = Math.max(+i.min, Math.min(+i.max, +i.value)); if (i.value === '' || isNaN(v)) v = S[id];
    if (id === 'sparQuestions' || id === 'prep') v = Math.round(v); S[id] = v;
    if (S.paceMin > S.paceMax) { if (id === 'paceMin') S.paceMax = v; else S.paceMin = v; $('#paceMin').value = S.paceMin; $('#paceMax').value = S.paceMax; } i.value = v; set(); };
  $('#limits').onchange = e => { const v = [...new Set((e.target.value.match(/\d+/g) || []).map(Number).filter(n => n >= 10 && n <= 1200))].sort((a, b) => a - b); if (v.length) S.timeLimits = v; else toast('Use numbers from 10 to 1200.'); e.target.value = S.timeLimits.join(', '); set(); };
  $('#topics').oninput = e => { const v = e.target.value.split('\n').map(x => x.trim()).filter(Boolean); if (v.length) { store.topics = v; save('topics'); } };
  $('#tb').onclick = () => toast(buzz() ? 'It should have vibrated twice. If not, check that vibration is on in your phone’s settings.' : 'This browser can’t vibrate, but the screen will still flash gold.');
  $('#nudge').onchange = e => { S.paceNudge = e.target.checked; set(); };
  const cap = $('#cap'); if (cap) cap.onchange = () => { S.liveCaptions = cap.checked; set(); };
  const tools = () => { const el = $('#tools'); if (!el) return; const mb = Math.round(TOTAL / 1e6);
    el.innerHTML = `<h2>Phone tools</h2>${engine.downloading !== null ? `<progress max="1" value="${engine.downloading}"></progress><p>${Math.round(engine.downloading * 100)}% of ${mb} MB</p>` : engine.ready ? `<p>Installed. They use about ${mb} MB${groq.on ? '. They only step in when Groq can’t be reached, so you can remove them to free up space' : ' and work offline'}.</p><button class="btn quiet" id="rmt">Remove them</button>` : `<p>${engine.error ? esc(engine.error) : `${groq.on ? 'Optional. Rougher results when you have no internet.' : 'For keeping your voice on your phone. Slower, with about twice as many mistakes.'} About ${mb} MB, once.`}</p><button class="btn quiet" id="gt">Download</button>`}`;
    const g = $('#gt'), r = $('#rmt'); if (g) g.onclick = getTools; if (r) r.onclick = async () => { if (await confirmDelete('Remove the phone tools?', groq.on ? 'You won’t get transcripts without internet.' : 'New recordings will have no transcript until you connect Groq or download them again.', 'Remove')) dropTools(); }; };
  const o = $('#off'); if (o) o.onclick = async () => { if (await disconnect()) redraw(); };
  tools(); engine.listeners.add(tools); off = () => engine.listeners.delete(tools);
  $('#exp').onclick = async () => { const takes = (await allTakes()).map(({ blob, ...t }) => t), b = new Blob([JSON.stringify({ app: 'speaking-coach', v: 1, at: Date.now(), store, takes })], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `podium-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  $('#imp').onchange = async e => {
    try {
      const d = JSON.parse(await e.target.files[0].text()); if (d.app !== 'speaking-coach' || !d.store || !Array.isArray(d.takes)) throw 0;
      if (!(await confirmDelete('Restore this backup?', 'Your current settings, scripts and questions will be replaced. Recordings on this phone stay.', 'Restore'))) return;
      for (const k of Object.keys(DEFAULTS)) if (d.store[k] && typeof d.store[k] === 'object') { store[k] = k === 'settings' ? { ...DEFAULTS.settings, ...d.store[k] } : d.store[k]; await save(k); }
      const have = new Set((await allTakes()).map(t => t.id)); for (const t of d.takes) if (t?.id && !have.has(t.id)) await putTake({ ...t, blob: null });
      toast('Restored.'); settingsView();
    } catch { toast('That is not a backup from this app.'); }
  };
  $('#wipe').onclick = async () => { const n = (await allTakes()).length; if (!n) return toast('There is nothing to delete.'); if (await confirmDelete('Delete all recordings?', `All ${n}, with their transcripts and scores. This cannot be undone.`)) { await clearTakes(); toast('All recordings deleted.'); } };
  $('#rs').onclick = async () => { if (await confirmDelete('Reset everything?', 'Your plan, tricky words, fillers, topics, scripts, questions and sounds go back to how they started. Recordings stay.', 'Reset')) { for (const k of Object.keys(DEFAULTS)) await reset(k); settingsView(); } };
}
const redraw = () => { const y = scrollY; settingsView(); scrollTo(0, y); };
