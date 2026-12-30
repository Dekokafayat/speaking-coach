import { $, $$, esc, uid, main, go, icon, sheet, head, confirmDelete, toast, when } from './ui.js';
import { store, getTake, patchTake, delTake } from './db.js';
import { decode, hush } from './audio.js';
import { wavBlob } from './signal.js';
import { measure, coach, clock, plural } from './analysis.js';
import { engine, analyse, getTools, retry, TOTAL } from './engine.js';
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

export function toolsCard() {
  if (engine.ready) return '';
  if (engine.downloading !== null) return `<section class="card tools"><h2>Getting the speech tools</h2><progress max="1" value="${engine.downloading}"></progress><p>${Math.round(engine.downloading * 100)}%. Keep this page open.</p></section>`;
  return `<section class="card tools"><h2>Get the speech tools</h2><p>${engine.error ? esc(engine.error) : `A one-time download of about ${Math.round(TOTAL / 1e6)} MB, best on Wi-Fi. They run on your phone, so your voice never leaves it.`}</p><button class="btn" data-tools>${engine.error ? 'Carry on' : 'Download'}</button></section>`;
}

let cur = null; // { id, off }
export function leave() { cur?.off(); cur = null; stopPlayers(); }

export async function resultView(id) {
  leave();
  let take = await getTake(id); if (!take) return go('#/progress');
  const prev = take.prevId ? await getTake(take.prevId) : null;
  const refresh = async () => { const t = await getTake(id); if (cur?.id !== id || !t) return; const had = take.words; take = t; if (had || t.words) draw(true); else paintJob(); if (!had && t.words) toast('Your transcript is ready.'); };
  const on = () => {
    paintJob();
    if (take.words || engine.jobs[id]) return;
    refresh().then(() => { if (cur?.id === id && !take.words && take.blob && engine.ready && !engine.jobs[id]) analyse(take); });
  };
  engine.listeners.add(on);
  cur = { id, off: () => engine.listeners.delete(on) };
  const edit = async fn => { take = await patchTake(id, fn); draw(true); };
  let audio, playing = false, raf;

  function paintJob() {
    const el = $('#job'); if (!el) return; const j = engine.jobs[id];
    if (take.words || !take.blob) { el.innerHTML = ''; return; }
    const html = j?.error ? `<section class="card tools"><h2>The transcript didn’t finish</h2><p>${esc(j.error)}</p><button class="btn" data-again>Try the transcript again</button></section>`
      : j ? `<section class="card tools"><h2>Listening back</h2><progress max="1" value="${j.p}"></progress><p>This happens on your phone, so it can take a minute. You can play your recording while you wait.</p></section>` : toolsCard();
    el.innerHTML = html;
    const a = $('[data-again]', el); if (a) a.onclick = () => { retry(id); analyse(take); };
    const d = $('[data-tools]', el); if (d) d.onclick = getTools;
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
    const S = store.settings, m = measure(take, S), pm = prev && measure(prev, S), c = coach(take, m, S, pm);
    const y = scrollY, pos = audio?.currentTime || 0, ready = !!take.words || (!engine.jobs[id] && !engine.ready);
    main().innerHTML = `${head(take.title, '#/', `<button class="iconbtn" id="del" aria-label="Delete this recording">${icon('bin')}</button>`)}
      ${take.blob ? '' : '<p class="note">This one came from a backup, so it has scores but no sound.</p>'}<section class="player" ${take.blob ? '' : 'hidden'}><button class="pbtn big" id="pp" aria-label="Play">${icon('play')}</button><div class="track"><input type="range" id="seek" min="0" max="${take.dur}" step="0.05" value="${pos}" aria-label="Position in the recording">
        <div class="ticks" aria-hidden="true">${m.items.filter(i => i.state !== 'dismissed').map(i => `<i class="${i.state}" style="left:${i.s / take.dur * 100}%"></i>`).join('')}</div></div><span class="t" id="t">${clock(pos)} / ${clock(take.dur)}</span></section>
      <div id="job"></div>
      ${ready ? `<section class="pair">${c.good ? `<div class="good"><h2>You did this well</h2><h3>${esc(c.good.title)}</h3><p>${esc(c.good.text)}</p></div>` : ''}<div class="fix"><h2>One thing to work on</h2><h3>${esc(c.fix.title)}</h3><p>${esc(c.fix.text)}</p></div></section>` : ''}
      <dl class="stats"><div><dt>Fillers</dt><dd>${m.heard || m.fillers ? m.fillers : '–'}</dd><small>${m.possible ? `plus ${m.possible} possible` : m.heard ? 'found or marked' : 'marked by you'}</small></div>
        <div><dt>Fillers a minute</dt><dd>${r1(m.fpm)}</dd><small>${m.possible ? 'not counting possibles' : '&nbsp;'}</small></div>
        <div><dt>Words a minute</dt><dd>${m.wpm ? Math.round(m.wpm) : '–'}</dd><small>target ${S.paceMin} to ${S.paceMax}</small></div>
        <div><dt>Long pauses</dt><dd>${m.long.length}</dd><small>${S.longPause} seconds or more</small></div></dl>
      <button class="btn big wide" id="again">${icon('mic')}Try again</button>
      ${compare(m, pm)}
      <section class="card marker" ${take.blob ? '' : 'hidden'}><h2>Heard one I missed?</h2><p>Play the recording and tap the word as it happens.</p><div class="tapchips">${S.fillers.map(f => `<button data-mark="${esc(f.text)}">${esc(f.text)}</button>`).join('')}</div></section>
      ${take.words ? `<section class="card"><h2>Transcript</h2><p class="key"><span class="fil counted">counted</span> <span class="fil possible">possible</span> Tap any word to change it.</p><div class="words">${transcript(m)}</div><p class="note">Written by a small tool on your phone. It mishears some words, and Nigerian accents more than American ones. That is its limit, not yours.</p></section>` : ''}
      ${take.captions ? `<details class="card"><summary>What Chrome’s live captions heard</summary><p>${esc(take.captions)}</p></details>` : ''}
      <p class="note center">${when(take.at)}. This recording is stored only on this phone.</p><button class="btn quiet wide" id="dl" ${take.blob ? '' : 'hidden'}>Save the audio file</button>`;
    paintJob(); wire(); if (keep) scrollTo(0, y); if (playing) paintPlay();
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
  async function fixWord(a, b) {
    const old = take.words.slice(a, b + 1), text = old.map(w => w.t).join(' ');
    const r = await sheet(`<h2>Change this word</h2><label class="f">What you actually said<input name="t" value="${esc(text)}" autocomplete="off"></label><button class="btn wide" value="save" data-default>Save</button><button class="btn quiet wide" value="play">Play from here</button><button class="btn quiet wide" value="mark">Mark as a filler</button>`);
    if (!r) return; if (r.v === 'play') return playAt(old[0].s);
    if (r.v === 'mark') return edit(t => { t.marks.push({ id: uid(), label: text.replace(/[.,!?]/g, ''), s: old[0].s }); });
    if (r.f.t.trim() === text) return;
    edit(t => { // spread the new words over the same stretch of time
      const nw = r.f.t.trim().split(/\s+/).filter(Boolean), s = old[0].s, d = (old[old.length - 1].e - s) / Math.max(1, nw.length);
      t.words.splice(a, b - a + 1, ...nw.map((w, i) => ({ t: w, s: s + i * d, e: s + (i + 1) * d })));
    });
  }
  draw(); scrollTo(0, 0);
  if (!take.words && take.blob && engine.ready && !engine.jobs[id]) analyse(take);
}
