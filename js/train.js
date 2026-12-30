// The 12-week plan, the drills, tricky words, and before and after.
import { $, $$, esc, main, go, icon, pick, head, toast, sheet, confirmDelete, when } from './ui.js';
import { store, save, allTakes, putTake } from './db.js';
import { DAYS, CHECKS, PHASES, NEW_PLAN, aimAt, phase, tasksFor, rollOver, tick, noteWord, heardWord } from './plan.js';
import { split, CHECK, PACE, PAUSE } from './passages.js';
import { measure, clock, matched, misheard, norm, hesitation } from './analysis.js';
import { start } from './practice.js';
import { sayLine, wireSay } from './sounds.js';
import { groq } from './groq.js';
import { engine, getTools } from './engine.js';
import { toolsCard } from './connect.js';
import { decode } from './audio.js';
import { wavBlob } from './signal.js';

const P = () => store.plan;
const words = () => store.tricky.filter(x => x.state === 'keep' || x.state === 'new');
export const tasks = (day = P().day) => tasksFor(day, { hasWords: words().length > 0 });
export const aim = () => P().on ? aimAt(P()) : store.settings.paceMax;
// While the plan is running, "too fast" means faster than this fortnight's aim, not the final one.
export const aims = () => { const S = store.settings; return { paceMin: S.paceMin, paceMax: Math.max(S.paceMax, P().on ? aimAt(P()) : 0) }; };

// ---------- Doing today's tasks ----------
let ctx = null; // the sound or word task you are in the middle of
const SOUND_ORDER = ['end-td', 'th-think', 'end-s', 'ship-sheep', 'clusters', 'th-this', 'ing', 'stress-long', 'v', 'bird', 'sh-ch', 'stress-pairs', 'cat-cut', 'schwa', 'pot-port', 'full-fool'];
const rota = (list, n) => list[n % list.length];
function run(i) {
  const d = P().day, t = tasks()[i], plan = { d, i }; ctx = null; if (!t) return;
  if (t.kind === 'sound') { const order = [...SOUND_ORDER.map(id => store.sounds.find(s => s.id === id)).filter(Boolean), ...store.sounds.filter(s => !SOUND_ORDER.includes(s.id))]; ctx = plan; return go('#/sound/' + rota(order, Math.floor(d / 2)).id); }
  if (t.kind === 'words') { ctx = plan; return go('#/words'); }
  if (t.kind === 'pace') return startPace(rota(split(store.drills.pace), d), aim(), plan);
  if (t.kind === 'pause') return startPause(rota(split(store.drills.pause), d), plan);
  if (t.kind === 'check') return startCheck(plan);
  if (t.kind === 'speak') return start({ mode: 'speak', title: pick(store.topics) || 'Anything you like', limit: 60, plan });
  if (t.kind === 'present') { const s = store.scripts.find(x => x.text.trim()); if (!s) { toast('Add a script first.'); return go('#/present'); } return start({ mode: 'present', title: s.title, text: s.text, view: s.view, limit: Math.round(s.minutes * 60), plan }); }
  const who = Object.keys(store.personas), k = rota(who, Math.floor(d / 2)); start({ mode: 'spar', persona: k, about: groq.on ? store.settings.sparAbout.trim() : '', title: 'Sparring: ' + store.personas[k].name, plan });
}
export async function markDone(plan) {
  const p = P(); if (!plan || !p.on || p.day !== plan.d) return;
  tick(p, plan.i, tasks().length); await save('plan');
}
const nextIndex = () => tasks().findIndex((_, i) => !P().done.includes(i));
// What to offer after a task: a button for the next one, or a full stop for the day.
export function nextUp(plan) {
  const p = P(); if (!plan || !p.on || p.day !== plan.d) return '';
  const i = nextIndex(); if (p.finished || i < 0) return `<section class="card done"><h2>That’s day ${p.day + 1} done</h2><p>${p.day + 1 >= DAYS ? 'And that’s the whole plan. Go and hear the difference.' : 'See you next time.'}</p><a class="btn" href="${p.day + 1 >= DAYS || (p.day && CHECKS.includes(p.day)) ? '#/before' : '#/'}">${p.day + 1 >= DAYS || (p.day && CHECKS.includes(p.day)) ? 'Hear before and after' : 'Finish'}</a></section>`;
  const t = tasks()[i]; return `<button class="btn big wide" data-next="${i}">Next: ${esc(t.name.toLowerCase())}${icon('next')}</button>`;
}
export const wireNext = root => { const b = $('[data-next]', root); if (b) b.onclick = () => run(+b.dataset.next); };
// Sounds and words have no recording to finish, so they get a "done" button.
export function doneBar() {
  if (!ctx || P().day !== ctx.d) return; const c = ctx, b = document.createElement('button'); b.className = 'btn big wide'; b.textContent = 'Done with this one';
  b.onclick = async () => { ctx = null; await markDone(c); const i = nextIndex(); if (P().finished || i < 0) { toast(`Day ${P().day + 1} done.`); go('#/'); } else run(i); };
  main().append(b);
}
export const dropCtx = k => { if (!['sound', 'words', 'sound-edit'].includes(k)) ctx = null; };

// ---------- Home card and plan page ----------
export function todayCard() {
  const p = P(); if (rollOver(p)) save('plan');
  if (!p.on) return `<section class="hero"><p>Ten minutes a day</p><h1>Slower, clearer, calmer in 12 weeks</h1><div class="row"><a class="btn big" href="#/plan">Start the plan</a></div></section>`;
  if (p.day >= DAYS) return `<section class="hero"><p>All 12 weeks done</p><h1>Hear how far you’ve come</h1><div class="row"><a class="btn big" href="#/before">Before and after</a><a class="btn ghost" href="#/plan">Go again</a></div></section>`;
  const t = tasks(), i = nextIndex(), mins = t.reduce((a, x) => a + x.mins, 0);
  return `<section class="hero plan"><p>Day ${p.day + 1} of ${DAYS}, about ${mins} minutes</p><h1>${p.finished ? 'Done for today' : esc(PHASES[phase(p.day)].name)}</h1>
    <ol class="today">${t.map((x, k) => `<li class="${p.done.includes(k) ? 'ok' : ''}"><button data-task="${k}"><b>${esc(x.name)}</b><span>${p.done.includes(k) ? 'done' : `${x.mins} min`}</span></button></li>`).join('')}</ol>
    <div class="row">${p.finished ? '<button class="btn ghost" id="ahead">Do the next day now</button>' : `<button class="btn big" id="gonext">${icon('mic')}${p.done.length ? 'Carry on' : 'Start'}</button>`}<a class="btn ghost" href="#/plan">The plan</a></div></section>`;
}
export function wireToday(redraw) {
  $$('[data-task]').forEach(b => { b.onclick = () => run(+b.dataset.task); });
  const g = $('#gonext'); if (g) g.onclick = () => run(nextIndex());
  const a = $('#ahead'); if (a) a.onclick = async () => { rollOver(P(), 'next'); await save('plan'); redraw(); };
}
export async function planView() {
  const p = P(), n = (id, l, v, min, max) => `<label class="f short">${l}<input type="number" inputmode="numeric" id="${id}" min="${min}" max="${max}" value="${v}"></label>`;
  if (!p.on) { const w = (await allTakes()).filter(t => ['speak', 'present', 'spar'].includes(t.mode)).map(t => measure(t, store.settings).wpm).filter(Boolean).slice(-5).sort((a, b) => a - b); if (w.length) p.start = Math.round(w[w.length >> 1] / 5) * 5; }
  const steps = () => [0, 14, 28, 42, 56, 70].map(d => aimAt(p, d));
  main().innerHTML = `${head('Your 12-week plan')}
    <p class="intro">About ten minutes a day. If you miss a day, nothing is lost. You pick up where you stopped.</p>
    <section class="card"><h2>Your speed</h2><div class="grid2">${n('ps', 'How fast you talk now', p.start, 100, 350)}${n('pg', 'Where you want to be', p.goal, 90, 250)}</div><p id="steps"></p></section>
    ${p.on ? '' : '<button class="btn big wide" id="begin">Start day 1</button>'}
    <ul class="phases">${PHASES.map((x, i) => `<li class="card ${p.on && phase(p.day) === i ? 'cur' : ''}"><small>Weeks ${i * 4 + 1} to ${i * 4 + 4}</small><h2>${x.name}</h2><p>${x.text}</p></li>`).join('')}</ul>
    <section class="card"><h2>Before and after</h2><p>On days 1, 30, 60 and 84 you read the same page. Play them back to back and hear the change.</p><a class="btn quiet" href="#/before">Open</a></section>
    ${p.on ? `<section class="card"><h2>Move around</h2>${n('pd', `Day you’re on, 1 to ${DAYS}`, Math.min(p.day + 1, DAYS), 1, DAYS)}<button class="btn quiet wide" id="stop">Stop the plan</button></section>` : ''}`;
  const show = () => { const s = steps(); $('#steps').textContent = p.start > p.goal ? `Your aim drops every two weeks: ${s.slice(0, 4).join(', ')}, then ${s[4]} words a minute. Most listeners are comfortable around 130 to 160.` : `You’ll practise at ${p.goal} words a minute throughout.`; };
  const num = (id, k) => { $(id).onchange = e => { const i = e.target, v = Math.round(Math.max(+i.min, Math.min(+i.max, +i.value || p[k]))); p[k] = v; i.value = v; save('plan'); show(); }; };
  num('#ps', 'start'); num('#pg', 'goal'); show();
  const b = $('#begin'); if (b) b.onclick = async () => { Object.assign(p, { on: true, day: 0, done: [], finished: null }); await save('plan'); go('#/'); };
  const d = $('#pd'); if (d) d.onchange = async () => { const v = Math.max(1, Math.min(DAYS, Math.round(+d.value) || 1)); d.value = v; if (v - 1 !== p.day) { Object.assign(p, { day: v - 1, done: [], finished: null }); await save('plan'); toast(`You’re on day ${v}.`); planView(); } };
  const s = $('#stop'); if (s) s.onclick = async () => { if (await confirmDelete('Stop the plan?', 'Your recordings stay. Starting again begins at day 1.', 'Stop')) { store.plan = { ...NEW_PLAN, start: p.start, goal: p.goal, done: [] }; await save('plan'); planView(); } };
}

// ---------- Paced reading and pause practice ----------
const firstWords = t => t.replace(/ \/ /g, ' ').split(' ').slice(0, 5).join(' ').replace(/[.,;:!?]$/, '') + '…';
const startPace = (text, wpm, plan) => start({ mode: 'pace', title: 'Paced reading', text, aim: wpm, ...(plan && { plan }) });
const startPause = (text, plan) => start({ mode: 'pause', title: 'Pause practice', text, ...(plan && { plan }) });
const startCheck = plan => start({ mode: 'check', title: P().on ? `Before and after, day ${P().day + 1}` : 'Before and after', text: CHECK, ...(plan && { plan }) });
const pos = { pace: 0, pause: 0 }; let own = null;
export const paceView = () => drill('pace', 'Paced reading', 'A highlight moves through the page at the speed you choose. Your job is to stay with it.');
export const pauseView = () => drill('pause', 'Pause practice', 'Stop completely at every gold mark, for about a second. It will feel too long. It isn’t.');
export const showMarks = t => esc(t).replace(/ \/(?= |$)/g, ' <i class="pm" aria-label="pause">/</i>');
function drill(kind, title, intro) {
  const list = split(store.drills[kind]), k = pos[kind] %= Math.max(1, list.length), text = list[k]; own ??= aim();
  main().innerHTML = `${head(title, '#/', `<a class="iconbtn" href="#/passages/${kind}" aria-label="Edit the passages">${icon('edit')}</a>`)}<p class="intro">${intro}</p>
    ${text ? `<section class="card passage"><p>${kind === 'pause' ? showMarks(text) : esc(text)}</p>${list.length > 1 ? `<button class="btn quiet" id="other">${icon('shuffle')}Another</button>` : ''}</section>` : '<p class="card">There is nothing to read yet. Add a passage with the pencil above.</p>'}
    ${kind === 'pace' ? `<div class="stepper" role="group" aria-label="Speed"><button class="iconbtn" data-v="-5" aria-label="Slower">−</button><output><b>${own}</b> words a minute</output><button class="iconbtn" data-v="5" aria-label="Faster">+</button></div>${P().on ? `<p class="note center">Your aim this fortnight is ${aim()}.</p>` : ''}` : ''}
    ${text ? `<button class="btn big wide" id="go">${icon('mic')}Start</button>` : ''}`;
  const o = $('#other'); if (o) o.onclick = () => { pos[kind]++; drill(kind, title, intro); };
  $$('[data-v]').forEach(b => { b.onclick = () => { own = Math.max(80, Math.min(300, own + +b.dataset.v)); $('.stepper b').textContent = own; }; });
  const g = $('#go'); if (g) g.onclick = () => kind === 'pace' ? startPace(text, own) : startPause(text);
}
export function passagesView(kind) {
  if (!['pace', 'pause'].includes(kind)) return go('#/');
  main().innerHTML = `${head('Edit passages', '#/' + kind)}<label class="f">One passage per paragraph, with an empty line between them<textarea id="t" rows="18">${esc(store.drills[kind])}</textarea></label>
    ${kind === 'pause' ? '<p class="note">Put a / with a space on each side wherever you want a pause.</p>' : ''}<a class="btn wide" href="#/${kind}">Done</a><button class="btn quiet wide" id="rs">Put back the originals</button>`;
  $('#t').oninput = e => { store.drills[kind] = e.target.value; clearTimeout(passagesView.t); passagesView.t = setTimeout(() => save('drills'), 300); };
  $('#rs').onclick = async () => { if (await confirmDelete('Put back the originals?', 'Your changes to these passages will be replaced.', 'Replace')) { store.drills[kind] = kind === 'pace' ? PACE : PAUSE; await save('drills'); passagesView(kind); } };
}

// ---------- Tricky words ----------
export async function collectWords(take) { // from anything read off a page
  const text = take.setup?.text; if (!text || take.by !== 'groq' || (take.mode === 'present' && take.setup.view === 'bullets')) return;
  const m = misheard(text, take.words).slice(0, 5); if (!m.length) return;
  m.forEach(x => noteWord(store.tricky, x.w)); await save('tricky');
}
export async function correctedWord(old, now) { // you fixed one word in a transcript
  const w = norm(now); if (!w || w.includes(' ') || w.length < 3 || w === norm(old) || hesitation(w) || /\d/.test(w)) return;
  noteWord(store.tricky, w, 'mine'); await save('tricky'); toast(`“${w}” added to your tricky words.`);
}
export async function missedSay(text, r) {
  const bad = r.words.filter(x => !x.ok).map(x => norm(x.t)).filter(w => w.length > 2 && !/\d/.test(w)); if (!bad.length || bad.length > Math.max(1, r.total * .4)) return;
  bad.forEach(w => noteWord(store.tricky, w)); await save('tricky');
}
let offWords = null;
export const leaveTrain = () => { offWords?.(); offWords = null; bab?.pause(); bab = null; };
export function wordsView() {
  offWords?.();
  const by = s => store.tricky.filter(x => x.state === s).sort((a, b) => b.n - a.n), fresh = by('new'), keep = by('keep'), done = by('done');
  main().innerHTML = `${head('Your tricky words', '#/', `<button class="iconbtn" id="add" aria-label="Add a word">${icon('plus')}</button>`)}
    <p class="intro">Words that came out as something else when you were reading, plus any you fix in a transcript.</p><div id="tools"></div>
    ${fresh.length ? `<section class="card"><h2>Is it you or the tool?</h2><p>The listener got these wrong. Keep the ones you want to work on.</p><ul class="sift">${fresh.map(x => `<li><b>${esc(x.w)}</b><button class="btn" data-keep="${esc(x.w)}">Keep</button><button class="btn quiet" data-no="${esc(x.w)}">Not me</button></li>`).join('')}</ul></section>` : ''}
    ${keep.length ? `<div class="bar"><h2>Practise these</h2><label class="switch"><input type="checkbox" id="slow"><span>Slow</span></label></div><div class="says mine">${keep.map(x => sayLine(x.w)).join('')}</div><p class="note">Understood three times running takes a word off the list. It isn’t a pronunciation score. New words use your phone’s own voice.</p>` : fresh.length ? '' : '<section class="card empty"><h2>' + (done.length ? 'All clear' : 'Nothing here yet') + '</h2><p>Do some paced reading or pause practice, or add a word that people ask you to repeat.</p></section>'}
    ${done.length ? `<h2>Sorted</h2><p class="card">${done.map(x => esc(x.w)).join(', ')}</p>` : ''}`;
  const set = async (w, s) => { const x = store.tricky.find(t => t.w === w); if (x) x.state = s; await save('tricky'); wordsView(); };
  $$('[data-keep]').forEach(b => { b.onclick = () => set(b.dataset.keep, 'keep'); }); $$('[data-no]').forEach(b => { b.onclick = () => set(b.dataset.no, 'no'); });
  $('#add').onclick = async () => { const r = await sheet('<h2>Add a word</h2><label class="f">A word people ask you to repeat<input name="w" maxlength="30" autocapitalize="off" autofocus></label><button class="btn wide" value="ok" data-default>Add it</button>'); const w = norm(r?.f.w || ''); if (w) { const x = noteWord(store.tricky, w, 'mine'); x.state = 'keep'; await save('tricky'); wordsView(); } };
  wireSay(main());
  $$('.say').forEach(row => {
    const w = row.dataset.say, del = document.createElement('button'); del.className = 'link off'; del.textContent = 'Take off the list'; del.onclick = () => set(w, 'no'); row.append(del);
    row.addEventListener('heard', async e => { const x = store.tricky.find(t => t.w === w); if (!x) return; const out = heardWord(x, e.detail.ok); await save('tricky'); if (out) toast(`“${w}” is sorted. Three in a row.`); });
  });
  const paint = () => { const el = $('#tools'); if (!el) return; el.innerHTML = toolsCard(); const b = $('[data-tools]', el); if (b) b.onclick = getTools; };
  paint(); engine.listeners.add(paint); offWords = () => engine.listeners.delete(paint); doneBar();
}

// ---------- Before and after ----------
let bab = null;
export async function beforeView() {
  leaveTrain(); const S = store.settings, all = (await allTakes()).filter(t => t.mode === 'check'), a = all[0], b = all.length > 1 ? all.at(-1) : null;
  const M = t => { const m = measure(t, S); return { wpm: m.wpm ? Math.round(m.wpm) : '–', fil: m.heard ? m.fillers : '–', got: t.words ? Math.round(matched(t.setup.text, t.words) * 100) + '%' : '–', dur: clock(m.span) }; };
  const row = (l, k, x, y) => `<tr><th scope="row">${l}</th><td>${x[k]}</td><td>${y[k]}</td></tr>`;
  main().innerHTML = `${head('Before and after')}<p class="intro">The same page, read the way you’d really say it. Four times over the plan, or whenever you like.</p>
    ${b ? `<section class="card"><h2>First and latest</h2><table class="ab"><thead><tr><td></td><th scope="col">${when(a.at).split(',')[0]}</th><th scope="col">${when(b.at).split(',')[0]}</th></tr></thead><tbody>
      ${(x => row('Words a minute', 'wpm', x[0], x[1]) + row('Fillers', 'fil', x[0], x[1]) + row('Words understood', 'got', x[0], x[1]) + row('Time', 'dur', x[0], x[1]))([M(a), M(b)])}</tbody></table>
      ${a.blob && b.blob ? `<button class="btn big wide" id="both">${icon('play')}Play them back to back</button><p class="note center" id="bs" role="status"></p>` : ''}<p class="note">“Words understood” is how much of the page the listener wrote down correctly. Small changes mean nothing.</p></section>` : ''}
    <button class="btn ${b ? '' : 'big '}wide" id="rec">${icon('mic')}${a ? 'Record it again' : 'Record the first one'}</button>
    ${all.length ? `<h2>All of them</h2><ul class="list">${all.slice().reverse().map(t => `<li><a href="#/take/${t.id}"><b>${esc(t.title)}</b><small>${when(t.at)}</small></a>${icon('next')}</li>`).join('')}</ul>` : ''}
    <details class="card"><summary>See the page</summary>${CHECK.split('\n\n').map(p => `<p>${esc(p)}</p>`).join('')}</details>`;
  $('#rec').onclick = () => startCheck();
  const B = $('#both'); if (B) B.onclick = async () => {
    if (bab) { bab.pause(); bab = null; $('#bs').textContent = ''; B.innerHTML = icon('play') + 'Play them back to back'; return; }
    const me = bab = new Audio(); B.innerHTML = icon('stop') + 'Stop';
    for (const [t, l] of [[a, 'First'], [b, 'Latest']]) {
      const u = URL.createObjectURL(wavBlob(await decode(t.blob))); if (bab !== me) return; $('#bs').textContent = `${l}: ${when(t.at)}`;
      me.src = u; await new Promise(ok => { me.onended = me.onerror = ok; me.onpause = () => { if (!me.ended) ok(); }; me.play().catch(ok); }); URL.revokeObjectURL(u); if (bab !== me) return;
    }
    bab = null; $('#bs').textContent = ''; B.innerHTML = icon('play') + 'Play them back to back';
  };
}
