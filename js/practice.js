import { $, $$, esc, uid, pick, main, go, icon, toast, sheet, head, confirmDelete, buzz } from './ui.js';
import { store, save, putTake } from './db.js';
import { Mic, decode, speak, hush, awake, captions, captionsPossible } from './audio.js';
import { RATE, speech, wavBlob } from './signal.js';
import { clock, parseBank, bulletCues, schedule } from './analysis.js';
import { PaceMeter } from './voice.js';
import { aims, markDone, showMarks } from './train.js';
import { canHear, analyse } from './engine.js';
import { groq, transcribe, nextQuestion } from './groq.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
let live = null; // the running session, so leaving the page always frees the microphone
export const busy = () => !!live;
export function abort() { live?.cancel(); }

// ---------- The stage: full screen, one job ----------
function openStage() {
  const el = $('#stage'); let cancelled = false, onCancel = [];
  const s = {
    el, mic: null, cap: null,
    get cancelled() { return cancelled; },
    whenCancelled: f => onCancel.push(f),
    cancel() { if (cancelled) return; cancelled = true; onCancel.forEach(f => f()); s.close(); },
    close() { hush(); s.cap?.stop(); s.mic?.close(); awake(false); el.hidden = true; el.innerHTML = ''; el.classList.remove('flash'); document.body.classList.remove('on-stage'); if (live === s) live = null; },
  };
  live?.cancel(); live = s;
  el.hidden = false; document.body.classList.add('on-stage'); awake(true);
  return s;
}
const bar = right => `<div class="stagebar"><button class="iconbtn" data-x aria-label="Cancel">${icon('close')}</button><span class="grow"></span>${right || ''}</div>`;
const wireX = s => { $('[data-x]', s.el).onclick = () => s.cancel(); };

async function countdown(s, secs, eyebrow, title) {
  if (!secs) return;
  s.el.innerHTML = `${bar()}<div class="prep"><p class="lead">${esc(eyebrow)}</p><h1>${esc(title)}</h1><div class="count" role="timer">${secs}</div><button class="btn sky" data-go>Start now</button></div>`;
  wireX(s);
  await new Promise(ok => {
    let n = secs; const c = $('.count', s.el);
    const t = setInterval(() => { if (--n <= 0) end(); else c.textContent = n; }, 1000);
    const end = () => { clearInterval(t); ok(); };
    $('[data-go]', s.el).onclick = end; s.whenCancelled(end);
  });
}

// Records until time, a tap, or cancel. `body` is the middle of the screen.
async function record(s, { body, limit, hard, label = 'Stop', wire, nudge }) {
  s.el.innerHTML = `${bar(`<span class="clock" role="timer">${limit ? clock(limit) : '0:00'}</span>`)}<div class="stagebody">${body}</div>
    <p class="livecap" hidden></p><p class="hint" role="status" hidden></p><p class="slow" role="status"></p>
    <div class="stagefoot"><div class="meter" aria-hidden="true">${'<i></i>'.repeat(21)}</div><button class="stop">${icon('stop')}<span>${label}</span></button></div>`;
  wireX(s);
  if (store.settings.liveCaptions && captionsPossible) {
    const c = $('.livecap', s.el); c.hidden = false; c.textContent = 'Listening…';
    s.cap = captions(t => { c.textContent = t.slice(-160); });
  }
  s.mic.start();
  const t0 = performance.now(), bars = $$('.meter i', s.el), clk = $('.clock', s.el), hint = $('.hint', s.el);
  const undo = wire?.(s.el);
  let peak = 0, nudges = 0, over = 0, checked = 0, quietTill = 0;
  const max = nudge && store.settings.paceNudge ? aims().paceMax * 1.05 : 0, pace = max ? new PaceMeter(s.mic.ctx.sampleRate) : null, slow = $('.slow', s.el);
  const watch = t => { // a buzz only after three fast seconds in a row, then leave them alone for a while
    pace.push(s.mic.fresh()); if (t - checked < 1) return; checked = t; if (t > quietTill - 7) slow.textContent = '';
    const v = pace.wpm(); over = v && v > max ? over + 1 : 0;
    if (over >= 3 && t > quietTill) { nudges++; over = 0; quietTill = t + 10; slow.textContent = 'Slow down. Take a breath.'; buzz(); s.el.classList.remove('flash'); void s.el.offsetWidth; s.el.classList.add('flash'); }
  };
  await new Promise(ok => {
    let on = true; const end = () => { if (on) { on = false; clearInterval(iv); ok(); } };
    const tick = () => {
      const t = (performance.now() - t0) / 1000, lv = s.mic.level(); peak = Math.max(peak, t > .4 ? lv : 0);
      bars.forEach((b, i) => { const d = 1 - Math.abs(i - 10) / 11; b.style.transform = `scaleY(${Math.max(.08, lv * d * (.75 + .25 * Math.sin(t * 9 + i)))})`; });
      if (limit) { const left = limit - t; clk.textContent = left >= 0 ? clock(Math.ceil(left)) : '+' + clock(-left); clk.classList.toggle('over', left < 0); clk.classList.toggle('near', left <= 10); }
      else clk.textContent = clock(t);
      const mute = t > 5 && peak < .12; hint.hidden = !mute; if (mute && !hint.textContent) hint.textContent = 'I can’t hear you. Is something covering the microphone?';
      if (pace) watch(t);
      if (hard && t >= hard) end();
    };
    const iv = setInterval(tick, 66);
    $('.stop', s.el).onclick = end; s.whenCancelled(end); s.mic.onlost = () => { toast('The microphone was taken by another app. Saved what you had.'); end(); };
  });
  undo?.();
  const blob = await s.mic.stop(), cap = s.cap?.stop(); s.cap = null;
  return { blob, cap: cap?.text || '', nudges };
}

const saving = (s, t = 'Saving on your phone…') => { s.el.innerHTML = `<div class="prep"><p class="lead">${t}</p></div>`; };

async function finish(s, setup, prev, { blob, pcm, parts, asked, cap, words, nudges }) {
  saving(s);
  pcm ??= await decode(blob);
  if (pcm.length < RATE * .7) { s.close(); toast('That was too short to keep.'); return; }
  const id = uid(), dur = pcm.length / RATE;
  const take = { id, at: Date.now(), mode: setup.mode, title: setup.title, setup: { ...setup, ...(asked && { asked }) }, limit: setup.limit || null, blob, dur,
    parts: parts || [{ s: 0, e: dur }], regions: speech(pcm), words: null, ums: null, aim: aims(), nudges: nudges || 0, marks: [], states: {}, captions: cap || '',
    group: prev?.group || id, prevId: prev?.id || null };
  try { await putTake(take); } catch { s.close(); toast('Could not save. Your phone may be out of space.'); return; }
  await markDone(setup.plan).catch(() => {}); s.close(); go('#/take/' + id);
  if (canHear()) analyse(take, { pcm, words });
}

export async function start(setup, prev) {
  const s = openStage();
  try {
    s.el.innerHTML = '<div class="prep"><p class="lead">Opening the microphone…</p></div>';
    const mic = await new Mic().open();
    if (s.cancelled) return mic.close();
    s.mic = mic;
    await ({ speak: runSpeak, present: runPresent, spar: runSpar, pace: runPace, pause: runPage, check: runPage }[setup.mode])(s, setup, prev);
  } catch (e) {
    if (s.cancelled) return;
    s.close(); console.error(e);
    sheet(`<h2>That didn’t work</h2><p>${esc(e.message)}</p><button class="btn wide" value="">OK</button>`);
  }
}

// ---------- Speak ----------
async function runSpeak(s, setup, prev) {
  await countdown(s, store.settings.prep, 'Get your first line ready', setup.title); if (s.cancelled) return;
  const r = await record(s, { nudge: true, limit: setup.limit, hard: setup.limit, body: `<h1 class="topic">${esc(setup.title)}</h1>` });
  if (!s.cancelled) await finish(s, setup, prev, r);
}
let topic = null, limit = null;
export function speakView() {
  const S = store.settings; topic ??= pick(store.topics) || 'Anything you like'; if (!S.timeLimits.includes(limit)) limit = S.timeLimits[0] || 60;
  main().innerHTML = `${head('Speak')}
    <section class="card topiccard"><p class="lead">Your topic</p><h2 id="topic">${esc(topic)}</h2>
      <div class="row"><button class="btn quiet" id="shuf">${icon('shuffle')}Another</button><button class="btn quiet" id="own">${icon('edit')}My own</button></div></section>
    <fieldset class="chips"><legend>How long?</legend>${S.timeLimits.map(t => `<label><input type="radio" name="lim" value="${t}" ${t === limit ? 'checked' : ''}><span>${t} seconds</span></label>`).join('')}</fieldset>
    <button class="btn big wide" id="go">${icon('mic')}Start</button><p class="note center">${S.prep ? `You get ${S.prep} seconds to think first.` : 'Recording starts straight away.'}</p>`;
  $('#shuf').onclick = () => { const o = store.topics.filter(t => t !== topic); if (o.length) topic = pick(o); $('#topic').textContent = topic; };
  $('#own').onclick = async () => { const r = await sheet('<h2>Your topic</h2><label class="f">What will you talk about?<input name="t" maxlength="140" autofocus></label><button class="btn wide" value="ok" data-default>Use it</button>'); if (r?.f.t.trim()) { topic = r.f.t.trim(); $('#topic').textContent = topic; } };
  $$('[name=lim]').forEach(i => { i.onchange = () => { limit = +i.value; }; });
  $('#go').onclick = () => start({ mode: 'speak', title: topic, limit });
}

// ---------- Present ----------
async function runPresent(s, setup, prev) {
  await countdown(s, Math.min(5, store.settings.prep), 'Stand up if you can', setup.title); if (s.cancelled) return;
  const lines = setup.text.split('\n').map(l => l.trim());
  const body = setup.view === 'bullets'
    ? `<ul class="cues">${bulletCues(setup.text).map(c => `<li>${esc(c)}</li>`).join('')}</ul>`
    : `<div class="prompter" tabindex="0"><div class="pad"></div>${lines.map(l => l ? `<p>${esc(l)}</p>` : '').join('')}<div class="pad low"></div></div>
       <div class="pctl"><button data-s="-">Slower</button><button data-s="p">Pause</button><button data-s="+">Faster</button><button data-z="-" aria-label="Smaller text">A−</button><button data-z="+" aria-label="Bigger text">A+</button></div>`;
  const r = await record(s, { nudge: true, limit: setup.limit, hard: setup.limit * 1.5, body, label: 'Finish', wire: el => {
    const p = $('.prompter', el); if (!p) { const ul = $('.cues', el); ul.onclick = e => e.target.closest('li')?.classList.toggle('done'); return; }
    let rate = 1, run = true, y = 0, last = performance.now(), size = store.settings.prompterSize || 30, raf, held = 0;
    p.style.fontSize = size + 'px';
    const step = t => {
      const dt = Math.min(.1, (t - last) / 1000); last = t;
      if (Math.abs(p.scrollTop - y) > 3) { y = p.scrollTop; held = t; } // moved by finger: follow it
      if (run && t - held > 500) { y += (p.scrollHeight - p.clientHeight) / setup.limit * rate * dt; p.scrollTop = y; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    $('.pctl', el).onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.s === 'p') { run = !run; b.textContent = run ? 'Pause' : 'Go on'; }
      else if (b.dataset.s) rate = Math.max(.3, Math.min(3, rate + (b.dataset.s === '+' ? .15 : -.15)));
      else { size = Math.max(20, Math.min(52, size + (b.dataset.z === '+' ? 3 : -3))); p.style.fontSize = size + 'px'; store.settings.prompterSize = size; save('settings'); }
    };
    return () => cancelAnimationFrame(raf);
  } });
  if (!s.cancelled) await finish(s, setup, prev, r);
}
const count = t => (t.match(/\S+/g) || []).length;
export function presentView() {
  main().innerHTML = `${head('Present')}<p class="intro">Practise a real pitch, with a teleprompter or just your cues.</p>
    <ul class="list">${store.scripts.map(s => `<li><a href="#/present/${esc(s.id)}"><b>${esc(s.title)}</b><small>${count(s.text)} words, ${s.minutes} min</small></a>${icon('next')}</li>`).join('')}</ul>
    <button class="btn quiet wide" id="new">${icon('plus')}Add a script or talking points</button>`;
  $('#new').onclick = async () => { const n = { id: uid(), title: 'New pitch', minutes: 2, view: 'prompter', text: '' }; store.scripts.unshift(n); await save('scripts'); go('#/present/' + n.id); };
}
export function scriptView(id) {
  const s = store.scripts.find(x => x.id === id); if (!s) return go('#/present');
  main().innerHTML = `${head('Present', '#/present', `<button class="iconbtn" id="del" aria-label="Delete this script">${icon('bin')}</button>`)}
    <label class="f">Title<input id="title" value="${esc(s.title)}" maxlength="80"></label>
    <label class="f">Script or talking points<textarea id="text" rows="11" placeholder="Paste it here. Put each point on its own line if you want bullets.">${esc(s.text)}</textarea></label>
    <p class="note" id="fit"></p>
    <label class="f short">Time limit, in minutes<input id="min" type="number" inputmode="decimal" min="0.5" max="20" step="0.5" value="${s.minutes}"></label>
    <fieldset class="chips"><legend>What do you want to see?</legend>${[['prompter', 'Teleprompter'], ['bullets', 'Bullets only']].map(([v, l]) => `<label><input type="radio" name="view" value="${v}" ${s.view === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</fieldset>
    <button class="btn big wide" id="go">${icon('mic')}Start</button>`;
  const fit = () => { const n = count(s.text), w = n / s.minutes, S = store.settings; $('#fit').textContent = !n ? '' : `${n} words in ${s.minutes} min means about ${Math.round(w)} words a minute.` + (w > S.paceMax ? ' That’s a rush. Trim it or allow more time.' : w < S.paceMin * .6 ? ' You’ll have room to breathe or expand.' : ''); };
  const ch = () => { s.title = $('#title').value.trim() || 'Untitled'; s.text = $('#text').value; s.minutes = Math.max(.5, Math.min(20, +$('#min').value || 2)); s.view = $('[name=view]:checked').value; fit(); clearTimeout(ch.t); ch.t = setTimeout(() => save('scripts'), 300); };
  $$('input,textarea', main()).forEach(i => { i.oninput = ch; }); fit();
  $('#del').onclick = async () => { if (await confirmDelete('Delete this script?', 'Recordings you made with it stay.')) { store.scripts = store.scripts.filter(x => x !== s); await save('scripts'); go('#/present'); } };
  $('#go').onclick = () => { ch(); if (!s.text.trim()) { toast('Paste your script or points first.'); return $('#text').focus(); } start({ mode: 'present', title: s.title, text: s.text, view: s.view, limit: Math.round(s.minutes * 60) }); };
}

// ---------- Reading drills ----------
const sizes = '<div class="pctl"><button data-z="-" aria-label="Smaller text">A−</button><button data-z="+" aria-label="Bigger text">A+</button></div>';
function sizing(el, p) { let size = store.settings.prompterSize || 30; p.style.fontSize = size + 'px'; $('.pctl', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; size = Math.max(20, Math.min(52, size + (b.dataset.z === '+' ? 3 : -3))); p.style.fontSize = size + 'px'; store.settings.prompterSize = size; save('settings'); }; }
async function runPace(s, setup, prev) { // the highlight sets the speed
  await countdown(s, 3, `${setup.aim} words a minute`, 'Stay with the highlight'); if (s.cancelled) return;
  const plan = schedule(setup.text, setup.aim), end = plan.at(-1).e;
  const r = await record(s, { hard: end * 1.8 + 15, label: 'Finish', body: `<div class="prompter paced"><p>${plan.map(w => `<span>${esc(w.t)}</span>`).join(' ')}</p><div class="pad low"></div></div>${sizes}`, wire: el => {
    const p = $('.prompter', el), sp = $$('span', p), t0 = performance.now() + 400; let at = -1, raf; sizing(el, p);
    const step = now => {
      const t = (now - t0) / 1000; let i = at; while (i + 1 < plan.length && plan[i + 1].s <= t) i++; if (t > end + .3) i = plan.length;
      if (i !== at) { sp.forEach((x, k) => { x.className = k < i ? 'past' : k === i ? 'on' : ''; }); const x = sp[Math.min(i, sp.length - 1)]; if (x) { const y = x.offsetTop - p.clientHeight * .32; if (Math.abs(p.scrollTop - y) > 8) p.scrollTo({ top: y, behavior: 'smooth' }); } at = i; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  } });
  if (!s.cancelled) await finish(s, setup, prev, r);
}
async function runPage(s, setup, prev) { // a still page, read at your own speed
  const pause = setup.mode === 'pause'; await countdown(s, 3, pause ? 'Hold every gold mark' : 'Read it the way you’d really say it', setup.title); if (s.cancelled) return;
  const r = await record(s, { hard: 240, label: 'Finish', body: `<div class="prompter still">${setup.text.split(/\n\s*\n/).map(p => `<p>${showMarks(p)}</p>`).join('')}</div>${sizes}`, wire: el => sizing(el, $('.prompter', el)) });
  if (!s.cancelled) await finish(s, setup, prev, r);
}

// ---------- Spar ----------
export function chooseNext(p, bank, used, last) {
  // The rule: every opening question gets one follow-up, picked by how long you spoke.
  if (last?.opener) {
    if (last.spoke < 8 && p.short.length) return { q: pick(p.short) };
    if (last.spoke > 60 && p.long.length) return { q: pick(p.long) };
    if (last.opener.follow.length) return { q: pick(last.opener.follow) };
  }
  const left = bank.filter(b => !used.has(b.q)), opener = pick(left.length ? left : bank);
  return { q: opener.q, opener };
}
async function runSpar(s, setup, prev) {
  const p = store.personas[setup.persona], bank = parseBank(p.bank), N = setup.asked?.length || store.settings.sparQuestions;
  if (!bank.length) throw new Error('This question bank is empty. Add some questions first.');
  const used = new Set(), history = [], pieces = [], about = (setup.about || '').trim(); let last = null;
  // Their next question depends on what you just said. If Groq is slow or unreachable, the question bank steps in.
  const reply = async (p, n, N) => {
    try {
      for (const x of history) x.answer = (await x.heard)?.map(w => w.t).join(' ') || '';
      if (history.length && !history[history.length - 1].answer) return null;
      return { q: await nextQuestion({ persona: setup.persona, name: p.name, line: p.line, about, history, left: N - n }) };
    } catch { return null; }
  };
  for (let n = 0; n < N; n++) {
    let next = setup.asked?.[n] ? { q: setup.asked[n] } : null;
    if (!next && groq.on && (n || about)) {
      s.el.innerHTML = `${bar(`<span class="clock">${n + 1} of ${N}</span>`)}<div class="prep"><p class="lead">${esc(p.name)}</p><h1 class="thinking">Thinking<i>.</i><i>.</i><i>.</i></h1></div>`; wireX(s);
      next = await Promise.race([reply(p, n, N), wait(14000), new Promise(ok => s.whenCancelled(ok))]);
      if (s.cancelled) return;
    }
    next ??= chooseNext(p, bank, used, last); used.add(next.q);
    s.el.innerHTML = `${bar(`<span class="clock">${n + 1} of ${N}</span>`)}<div class="prep"><p class="lead">${esc(p.name)}</p><h1>${esc(next.q)}</h1><p class="lead talking">Speaking…</p><button class="btn sky" data-skip>Answer now</button></div>`;
    wireX(s);
    await Promise.race([speak(next.q), new Promise(ok => { $('[data-skip]', s.el).onclick = ok; s.whenCancelled(ok); })]);
    hush(); if (s.cancelled) return; await wait(150);
    const r = await record(s, { nudge: true, hard: 180, label: n + 1 < N ? 'Done answering' : 'Finish', body: `<p class="lead">${esc(p.name)}</p><h1 class="topic">${esc(next.q)}</h1>` });
    if (s.cancelled) return;
    const pcm = await decode(r.blob), regs = speech(pcm), spoke = regs.length ? regs[regs.length - 1].e - regs[0].s : 0;
    const heard = groq.on ? transcribe(r.blob, regs).catch(() => null) : null;
    pieces.push({ q: next.q, pcm, cap: r.cap, heard, nudges: r.nudges }); history.push({ question: next.q, seconds: spoke, heard }); last = { ...next, spoke };
  }
  const gap = RATE * .5, all = new Float32Array(pieces.reduce((a, x) => a + x.pcm.length + gap, 0)), parts = []; let at = 0;
  for (const x of pieces) { all.set(x.pcm, at); parts.push({ s: at / RATE, e: (at + x.pcm.length) / RATE, q: x.q }); at += x.pcm.length + gap; }
  saving(s, 'Finishing up…');
  const got = groq.on ? await Promise.race([Promise.all(pieces.map(x => x.heard)), wait(12000)]) : null; if (s.cancelled) return;
  const words = got?.every(Boolean) ? got.flatMap((w, i) => w.map(x => ({ ...x, s: Math.min(x.s + parts[i].s, parts[i].e - .02), e: Math.min(x.e + parts[i].s, parts[i].e) }))) : undefined;
  await finish(s, setup, prev, { words, nudges: pieces.reduce((a, x) => a + x.nudges, 0), blob: wavBlob(all), pcm: all, parts, asked: pieces.map(x => x.q), cap: pieces.map(x => x.cap).filter(Boolean).join(' ') });
}
export function sparView() {
  main().innerHTML = `${head('Spar')}<p class="intro">They ask out loud, you answer, they come back at you. ${store.settings.sparQuestions} questions a round.</p>
    ${groq.on ? `<label class="f">What are you pitching? (optional)<textarea id="about" rows="2" maxlength="600" placeholder="A three-email welcome series for a skincare shop in Lekki, ₦250,000">${esc(store.settings.sparAbout)}</textarea></label>` : ''}
    <div class="people">${Object.entries(store.personas).map(([k, p]) => `<article class="card"><h2>${esc(p.name)}</h2><p>${esc(p.line)}</p><div class="row"><button class="btn" data-k="${k}">${icon('mic')}Start</button><a class="btn quiet" href="#/bank/${k}">${icon('edit')}Questions</a></div></article>`).join('')}</div>
    <p class="note">${groq.on ? 'They listen to your answers and reply to what you said, in your phone’s own voice. If Groq can’t be reached, questions come from your question bank.' : 'Follow-ups come from your question bank and depend on how long you spoke. <a href="#/connect">Connect Groq</a> and they’ll reply to what you actually said.'}</p>`;
  const ab = $('#about'); if (ab) ab.oninput = () => { store.settings.sparAbout = ab.value; clearTimeout(ab.t); ab.t = setTimeout(() => save('settings'), 300); };
  $$('[data-k]').forEach(b => { b.onclick = () => start({ mode: 'spar', persona: b.dataset.k, about: groq.on ? store.settings.sparAbout.trim() : '', title: 'Sparring: ' + store.personas[b.dataset.k].name }); });
}
export function bankView(k) {
  const p = store.personas[k]; if (!p) return go('#/spar');
  main().innerHTML = `${head(p.name + ' questions', '#/spar')}
    <label class="f">Questions<textarea id="bank" rows="16">${esc(p.bank)}</textarea></label><p class="note">One question per line. Start a line with &gt; to make it a follow-up to the question above.</p>
    <label class="f">When your answer is very short<textarea id="short" rows="3">${esc(p.short.join('\n'))}</textarea></label>
    <label class="f">When your answer runs past a minute<textarea id="long" rows="3">${esc(p.long.join('\n'))}</textarea></label>
    <p class="note">The built-in questions have a recorded British voice. Ones you write use your phone’s own voice.</p>
    <button class="btn quiet wide" id="rs">Put back the original questions</button>`;
  const L = v => v.split('\n').map(x => x.trim()).filter(Boolean);
  const ch = () => { p.bank = $('#bank').value; p.short = L($('#short').value); p.long = L($('#long').value); clearTimeout(ch.t); ch.t = setTimeout(() => save('personas'), 300); };
  $$('textarea', main()).forEach(t => { t.oninput = ch; });
  $('#rs').onclick = async () => { if (await confirmDelete('Put back the originals?', `Your changes to the ${p.name} questions will be replaced.`, 'Replace')) { const { PERSONAS } = await import('./defaults.js'); store.personas[k] = JSON.parse(JSON.stringify(PERSONAS[k])); await save('personas'); bankView(k); } };
}
