import { $, $$, esc, uid, main, go, icon, sheet, head, confirmDelete, toast, when } from './ui.js';
import { store, getTake, patchTake, delTake } from './db.js';
import { decode, hush } from './audio.js';
import { wavBlob } from './signal.js';
import { measure, coach, clock, plural, speedMap, drillNote, heldPauses, fades, isDrill } from './analysis.js';
import { delivery, FLAT, LIVELY } from './voice.js';
import { nextUp, wireNext, correctedWord } from './train.js';
import { engine, analyse, getTools, retry, canHear } from './engine.js';
import { groq } from './groq.js';
import { toolsCard } from './connect.js';
import { start } from './practice.js';

const r1 = n => n == null ? '–' : (Math.round(n * 10) / 10).toString();
const players = new Map();
export function stopPlayers() { for (const p of players.values()) { p.a.pause(); URL.revokeObjectURL(p.a.src); } players.clear(); }
// Recorders on Android leave out the length, which breaks seeking. A plain WAV copy fixes that.
async function player(t) {
  if (!players.has(t.id)) { const a = new Audio(URL.createObjectURL(wavBlob(await decode(t.blob)))); players.set(t.id, { a }); }
  return players.get(t.id).a;
}
const pauseOthers = a => { hush(); for (const p of players.values()) if (p.a !== a) p.a.pause(); };

let cur = null; // { id, off }
export function leave() { cur?.off(); cur = null; stopPlayers(); }

export async function resultView(id) {
  leave();
  let take = await getTake(id); if (!take) return go('#/progress');
  const prev = take.prevId ? await getTake(take.prevId) : null;
  const wanted = () => !take.words && take.blob && canHear() && !engine.jobs[id];
  const on = async () => {
    const t = await getTake(id); if (cur?.id !== id || !t) return;
    const news = !!t.words !== !!take.words || (t.voice === undefined) !== (take.voice === undefined) || !!t.coach !== !!take.coach || t.by !== take.by; take = t;
    if (news) draw(true); else paintJob();
    if (wanted()) analyse(take);
  };
  const online = () => { if (engine.jobs[id]?.kind === 'offline') { retry(id); analyse(take); } };
  engine.listeners.add(on); addEventListener('online', online);
  cur = { id, off: () => { engine.listeners.delete(on); removeEventListener('online', online); } };
  const edit = async fn => { take = await patchTake(id, fn); draw(true); };
  let audio, playing = false, raf; const opened = new Set();

  const card = (cls, h, title, text) => `<div class="${cls}"><h2>${h}</h2>${title ? `<h3>${esc(title)}</h3>` : ''}<p>${esc(text)}</p></div>`;
  function comment() {
    const j = engine.jobs[id], k = take.coach;
    if (k) return `<section class="pair">${card('good', 'What worked', '', k.good)}${card('fix', 'One thing to fix', k.title, k.fix)}</section>
      ${k.better ? `<section class="card rewrite"><h2>Say it tighter</h2><p class="was">${esc(k.weak)}</p><p class="now2">${esc(k.better)}</p></section>` : ''}`;
    if (j && !j.error) return take.words && !isDrill(take.mode) ? '<section class="card tools"><h2 class="thinking">Thinking about what you said<i>.</i><i>.</i><i>.</i></h2></section>' : '';
    if (!take.words && canHear()) return '';
    const S = tuned(), m = measure(take, S), c = isDrill(take.mode) && drillNote(take, m) || coach(take, m, S, prev && measure(prev, S));
    return `<section class="pair">${c.good ? card('good', 'What worked', c.good.title, c.good.text) : ''}${c.fix ? card('fix', 'One thing to fix', c.fix.title, c.fix.text) : ''}</section>${groq.on && !isDrill(take.mode) && take.words?.length >= 12 ? '<button class="btn quiet wide" data-coach>Get a comment on what you said</button>' : ''}`;
  }
  function paintJob() {
    const el = $('#job'); if (!el) return; const j = engine.jobs[id];
    el.innerHTML = !take.blob ? '' : j?.error ? `<section class="card tools"><h2>No results yet</h2><p>${esc(j.error)}</p>${j.kind === 'key' ? '<a class="btn" href="#/connect">Connect again</a>' : '<button class="btn" data-again>Try again now</button>'}</section>`
      : take.words ? '' : j ? `<section class="card tools"><h2 class="thinking">Listening back<i>.</i><i>.</i><i>.</i></h2>${j.p != null ? `<progress max="1" value="${j.p}"></progress><p>This one is being done on your phone, so it can take a minute.</p>` : ''}</section>` : toolsCard();
    $('#say').innerHTML = comment();
    const a = $('[data-again]', el); if (a) a.onclick = () => { retry(id); analyse(take, { redo: !!take.words }); };
    const d = $('[data-tools]', el); if (d) d.onclick = getTools;
    const c = $('[data-coach]'); if (c) c.onclick = () => { retry(id); analyse(take); };
  }

  function transcript(m) {
    if (!take.words) return '';
    const inWord = new Map(); m.items.forEach(i => { if (i.from != null) for (let k = i.from; k <= i.to; k++) inWord.set(k, i); });
    const bits = [];
    take.words.forEach((w, i) => { const f = inWord.get(i); if (f && i !== f.from) return; bits.push(f ? { s: f.s, h: fil(f, take.words.slice(f.from, f.to + 1).map(x => x.t).join(' ')) } : { s: w.s, h: `<button class="w" data-w="${i}" data-s="${w.s}" data-e="${w.e}">${esc(w.t)}</button>` }); });
    m.items.filter(i => i.from == null).forEach(i => bits.push({ s: i.s, h: fil(i, i.label) }));
    m.long.forEach(p => bits.push({ s: p.s, h: `<span class="gap">${r1(p.e - p.s)}s pause</span>` }));
    if (take.parts.some(p => p.q)) take.parts.forEach(p => bits.push({ s: p.s - .01, h: `<p class="q">${esc(p.q)}</p>` }));
    return bits.sort((a, b) => a.s - b.s).map(b => b.h).join(' ') || '<p>No words were picked up.</p>';
  }
  const fil = (f, t) => `<button class="fil ${f.state}${f.src === 'transcript' ? '' : ' heard'}" data-f="${esc(f.key)}" data-s="${f.s}" data-e="${f.e}" aria-label="${esc(t)}, ${f.state === 'counted' ? 'counted as a filler' : f.state === 'possible' ? 'possible filler' : 'not a filler'}">${esc(t)}</button>`;

  function compare(m, pm) {
    if (!prev) return '';
    const row = (l, a, b) => `<tr><th scope="row">${l}</th><td>${a}</td><td>${b}</td></tr>`;
    return `<section class="card"><h2>Both takes, side by side</h2><table class="ab"><thead><tr><td></td><th scope="col">Before</th><th scope="col">Now</th></tr></thead><tbody>
      ${row('Listen', `<button class="pbtn" data-play="${prev.id}" ${prev.blob ? '' : 'disabled'} aria-label="Play the take before">${icon('play')}</button>`, `<button class="pbtn" data-play="${take.id}" aria-label="Play this take">${icon('play')}</button>`)}
      ${row('Fillers', pm.heard ? pm.fillers : '–', m.heard ? m.fillers : '–')}${row('Fillers a minute', r1(pm.fpm), r1(m.fpm))}${row('Words a minute', pm.wpm ? Math.round(pm.wpm) : '–', m.wpm ? Math.round(m.wpm) : '–')}
      ${row('Long pauses', pm.long.length, m.long.length)}${row('Time', clock(prev.dur), clock(take.dur))}</tbody></table></section>`;
  }

  function draw(keep) {
    const S = tuned(), m = measure(take, S), up = nextUp(take.setup?.plan), pm = prev && measure(prev, S), y = scrollY, pos = audio?.currentTime || 0;
    const line = [m.heard || m.fillers ? plural(m.fillers, 'filler') : null, m.wpm ? `${Math.round(m.wpm)} words a minute` : null, plural(m.long.length, 'long pause')].filter(Boolean).join(', ');
    main().innerHTML = `${head(take.title, '#/', `<button class="iconbtn" id="del" aria-label="Delete this recording">${icon('bin')}</button>`)}
      ${take.blob ? '' : '<p class="note">This one came from a backup, so it has scores but no sound.</p>'}<section class="player" ${take.blob ? '' : 'hidden'}><button class="pbtn big" id="pp" aria-label="Play">${icon('play')}</button><div class="track"><input type="range" id="seek" min="0" max="${take.dur}" step="0.05" value="${pos}" aria-label="Position in the recording">
        <div class="ticks" aria-hidden="true">${m.items.filter(i => i.state !== 'dismissed').map(i => `<i class="${i.state}" style="left:${i.s / take.dur * 100}%"></i>`).join('')}</div></div><span class="t" id="t">${clock(pos)} / ${clock(take.dur)}</span></section>
      <div id="job"></div><div id="say"></div>
      ${up}<button class="btn ${up ? 'quiet' : 'big'} wide" id="again">${icon('mic')}Try again</button>
      ${compare(m, pm)}${pausesCard()}${speedCard(S)}${voiceCard()}
      ${take.words ? `<section class="card"><h2>What you said</h2><p class="key"><span class="fil counted">filler</span> <span class="fil possible">possible</span> Tap any word to change it.</p><div class="words">${transcript(m)}</div>${take.by === 'groq' ? '' : `<p class="note">Written by the small tool on your phone, which mishears a lot.</p>${groq.on && take.blob ? '<button class="btn quiet wide" id="redo">Get a better transcript from Groq</button>' : ''}`}</section>` : ''}
      <details class="card" data-d="n"><summary>The numbers<small>${line}</small></summary>
        <dl class="stats"><div><dt>Fillers</dt><dd>${m.heard || m.fillers ? m.fillers : '–'}</dd><small>${m.possible ? `plus ${m.possible} possible` : m.heard ? 'found or marked' : 'marked by you'}</small></div>
        <div><dt>Fillers a minute</dt><dd>${r1(m.fpm)}</dd><small>${m.possible ? 'not counting possibles' : '&nbsp;'}</small></div>
        <div><dt>Words a minute</dt><dd>${m.wpm ? Math.round(m.wpm) : '–'}</dd><small>target ${S.paceMin} to ${S.paceMax}</small></div>
        <div><dt>Long pauses</dt><dd>${m.long.length}</dd><small>${S.longPause} seconds or more</small></div></dl></details>
      <details class="card marker" data-d="m" ${take.blob ? '' : 'hidden'}><summary>Heard a filler I missed?</summary><p>Play the recording and tap the word as it happens.</p><div class="tapchips">${S.fillers.map(f => `<button data-mark="${esc(f.text)}">${esc(f.text)}</button>`).join('')}</div></details>
      ${take.captions ? `<details class="card" data-d="c"><summary>What Chrome’s live captions heard</summary><p>${esc(take.captions)}</p></details>` : ''}
      <p class="note center">${when(take.at)}. The recording is kept only on this phone${take.by === 'groq' ? '. Groq was sent a copy to write this' : ''}.</p><button class="btn quiet wide" id="dl" ${take.blob ? '' : 'hidden'}>Save the audio file</button>`;
    $$('details[data-d]').forEach(d => { d.open = opened.has(d.dataset.d); d.ontoggle = () => d.open ? opened.add(d.dataset.d) : opened.delete(d.dataset.d); });
    const rd = $('#redo'); if (rd) rd.onclick = () => { retry(id); analyse(take, { redo: true }); };
    paintJob(); wire(); wireNext(main()); if (keep) scrollTo(0, y); if (playing) paintPlay();
  }
  function paintPlay() { const b = $('#pp'); if (b) { b.innerHTML = icon(playing ? 'pause' : 'play'); b.setAttribute('aria-label', playing ? 'Pause' : 'Play'); } $$(`[data-play]`).forEach(x => { const a = players.get(x.dataset.play)?.a; x.innerHTML = icon(a && !a.paused ? 'pause' : 'play'); }); }
  function follow() {
    if (cur?.id !== id || !audio) return;
    const t = audio.currentTime, sk = $('#seek'); if (sk && document.activeElement !== sk) sk.value = t; const l = $('#t'); if (l) l.textContent = `${clock(t)} / ${clock(take.dur)}`;
    $$('.words [data-s]').forEach(w => w.classList.toggle('now', playing && t >= +w.dataset.s - .03 && t < Math.max(+w.dataset.e, +w.dataset.s + .18)));
    if (playing) raf = requestAnimationFrame(follow);
  }
  async function ready() {
    if (audio) return audio;
    audio = await player(take);
    audio.onplay = () => { playing = true; paintPlay(); cancelAnimationFrame(raf); follow(); };
    audio.onpause = audio.onended = () => { playing = false; paintPlay(); follow(); };
    return audio;
  }
  const playAt = async s => { if (!take.blob) return; const a = await ready(); pauseOthers(a); a.currentTime = Math.max(0, s - .4); a.play(); };

  function wire() {
    $$('[data-from]').forEach(b => { b.onclick = () => playAt(+b.dataset.from + .4); });
    $('#pp').onclick = async () => { const a = await ready(); if (a.paused) { pauseOthers(a); a.play(); } else a.pause(); };
    $('#seek').oninput = async e => { const v = +e.target.value; (await ready()).currentTime = v; $('#t').textContent = `${clock(v)} / ${clock(take.dur)}`; };
    $('#again').onclick = () => { leave(); start(take.setup, take); };
    $('#del').onclick = async () => { if (await confirmDelete('Delete this recording?', 'The audio, transcript and score go for good.')) { leave(); await delTake(id); toast('Deleted.'); go('#/progress'); } };
    $('#dl').onclick = () => { const a = document.createElement('a'), ty = take.blob.type; a.href = URL.createObjectURL(take.blob); a.download = `${take.title.replace(/[^\w ]+/g, '').slice(0, 40).trim() || 'recording'}.${ty.includes('mp4') ? 'm4a' : ty.includes('wav') ? 'wav' : 'webm'}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
    $$('[data-play]').forEach(b => { b.onclick = async () => { if (b.dataset.play === id) return $('#pp').click(); const a = await player(prev); a.onplay = a.onpause = a.onended = paintPlay; if (a.paused) { pauseOthers(a); a.play(); } else a.pause(); }; });
    $('.tapchips').onclick = async e => {
      const label = e.target.closest('[data-mark]')?.dataset.mark; if (!label) return;
      if (!audio || (audio.paused && !audio.currentTime)) return toast('Press play first, then tap as you hear it.');
      const s = Math.max(0, audio.currentTime - (playing ? .35 : 0));
      const near = measure(take, store.settings).items.find(i => i.label.toLowerCase() === label.toLowerCase() && Math.abs(i.s - s) < .7);
      if (near?.state === 'counted') return toast('That one is already counted.');
      await edit(t => { if (near) t.states[near.key] = 'counted'; else t.marks.push({ id: uid(), label, s }); });
      toast(`Marked “${label}” at ${clock(s)}.`);
    };
    const W = $('.words'); if (W) W.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return; const s = +b.dataset.s;
      if (b.dataset.f) {
        const f = measure(take, store.settings).items.find(i => i.key === b.dataset.f); if (!f) return;
        const r = await sheet(`<h2>“${esc(f.label)}”</h2><p>${f.src === 'detector' ? 'Picked up from the sound of your voice.' : f.src === 'you' ? 'You marked this one.' : 'Found in the transcript.'}</p>${f.state !== 'counted' ? '<button class="btn wide" value="counted">Count it as a filler</button>' : ''}${f.state !== 'dismissed' ? '<button class="btn wide" value="dismissed">Not a filler</button>' : ''}<button class="btn quiet wide" value="play">Play from here</button>${f.from != null ? '<button class="btn quiet wide" value="word">Correct the words</button>' : ''}`);
        if (!r) return; if (r.v === 'play') return playAt(s); if (r.v === 'word') return fixWord(f.from, f.to);
        return edit(t => { if (f.src === 'you') t.marks = t.marks.filter(m => m.id !== f.id); else t.states[f.key] = r.v; });
      }
      fixWord(+b.dataset.w, +b.dataset.w);
    };
  }
  const tuned = () => ({ ...store.settings, ...take.aim });
  const from = (s, label) => take.blob ? `<button class="link" data-from="${s}">${label || 'Listen'}</button>` : '';
  function pausesCard() {
    if (take.mode !== 'pause' || !take.words) return ''; const p = heldPauses(take.setup.text, take.words, take.regions); if (!p.length) return '';
    return `<section class="card"><h2>Your pauses</h2><ul class="held">${p.map(x => `<li class="${x.ok ? 'yes' : x.ok === false ? 'no' : 'na'}"><span>…${esc(x.after)}</span><b>${x.ok ? r1(x.len) + 's' : x.ok === false ? 'ran on' : 'not sure'}</b></li>`).join('')}</ul></section>`;
  }
  function speedCard(S) {
    if (!take.words || take.dur < 15) return ''; const { bars, top } = speedMap(take.words, take.parts); if (bars.length < 3 || !top) return '';
    const max = take.mode === 'pace' ? take.setup.aim * 1.08 : S.paceMax, hi = Math.max(max * 1.15, ...bars.map(b => b.wpm)), fast = bars.filter(b => b.wpm > max).length;
    return `<section class="card"><h2>Where you sped up</h2><p>${top.wpm > max ? `Your fastest ten seconds hit <b>${Math.round(top.wpm)}</b> words a minute, from ${clock(top.s)}. ${from(top.s)}` : 'You stayed inside your aim the whole way.'}${take.nudges ? ` It buzzed you ${take.nudges === 1 ? 'once' : take.nudges + ' times'}.` : ''}</p>
      <div class="speed" role="img" aria-label="Speed through the recording. ${fast} of ${bars.length} stretches were faster than ${Math.round(max)} words a minute.">${bars.map(b => `<i class="${b.wpm > max ? 'hot' : ''}" data-from="${b.s}" style="height:${Math.max(4, b.wpm / hi * 100)}%" title="${Math.round(b.wpm)} words a minute"></i>`).join('')}<hr style="bottom:${max / hi * 100}%"></div>
      <p class="key"><i class="sw hot"></i>faster than ${Math.round(max)} &nbsp;<i class="sw cool"></i>inside your aim. Tap a bar to hear it.</p></section>`;
  }
  function voiceCard() {
    const v = take.voice; if (!v || take.mode === 'pace' || take.mode === 'pause') return ''; const f = fades(v), n = v.ends.length, k = v.range < FLAT ? 0 : v.range > LIVELY ? 2 : 1;
    return `<section class="card"><h2>Your voice</h2><p><b>${['Fairly flat', 'Some movement', 'Lively'][k]}.</b> ${['Your voice stayed close to one note. Pick the word that matters in each sentence and lift it.', 'It rises and falls a fair amount.', 'It rises and falls a lot, which is easy to listen to.'][k]} ${k < 2 && v.flat && take.dur > 20 ? from(v.flat.s, 'Hear the flattest part') : ''}</p>
      ${n >= 3 ? `<p><b>${f.length ? `${f.length} of ${n} endings faded.` : 'Your endings held up.'}</b> ${f.length ? 'The last words got much quieter than the rest. Keep the breath going to the full stop.' : 'You stayed loud enough to the last word.'}</p>${f.length ? `<p class="fades">${f.slice(0, 4).map(e => from(Math.max(e.s, e.e - 2.5), clock(e.e))).join('')}</p>` : ''}` : ''}
      <p class="note">Measured from pitch and loudness. Noise can throw it off, and it knows nothing about your accent.</p></section>`;
  }
  async function fixWord(a, b) {
    const old = take.words.slice(a, b + 1), text = old.map(w => w.t).join(' ');
    const r = await sheet(`<h2>Change this word</h2><label class="f">What you actually said<input name="t" value="${esc(text)}" autocomplete="off"></label><button class="btn wide" value="save" data-default>Save</button><button class="btn quiet wide" value="play">Play from here</button><button class="btn quiet wide" value="mark">Mark as a filler</button>`);
    if (!r) return; if (r.v === 'play') return playAt(old[0].s);
    if (r.v === 'mark') return edit(t => { t.marks.push({ id: uid(), label: text.replace(/[.,!?]/g, ''), s: old[0].s }); });
    if (r.f.t.trim() === text) return;
    if (a === b) correctedWord(old[0].t, r.f.t).catch(() => {});
    edit(t => { // spread the new words over the same stretch of time
      const nw = r.f.t.trim().split(/\s+/).filter(Boolean), s = old[0].s, d = (old[old.length - 1].e - s) / Math.max(1, nw.length);
      t.words.splice(a, b - a + 1, ...nw.map((w, i) => ({ t: w, s: s + i * d, e: s + (i + 1) * d })));
    });
  }
  draw(); scrollTo(0, 0);
  // Recordings from before this existed get their voice measured the first time they are opened.
  if (take.words && take.voice === undefined && take.blob && !engine.jobs[id]) decode(take.blob).then(p => delivery(p, () => new Promise(r => setTimeout(r)))).catch(() => null).then(v => patchTake(id, t => { t.voice = v; })).then(t => { if (cur?.id === id && t) { take = t; draw(true); } });
  if (wanted()) analyse(take);
}
