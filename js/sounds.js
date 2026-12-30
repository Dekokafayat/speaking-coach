import { $, $$, esc, uid, main, go, icon, head, toast, confirmDelete } from './ui.js';
import { store, save } from './db.js';
import { SOUNDS } from './defaults.js';
import { Mic, decode, speak, hush, voiceFor } from './audio.js';
import { speech, wavBlob } from './signal.js';
import { compareSay } from './analysis.js';
import { engine, hear, canHear, getTools } from './engine.js';
import { toolsCard } from './connect.js';
import { groq, hearSay } from './groq.js';
import { mouth, MOUTHS } from './mouth.js';
import { providers } from './providers.js';
import { doneBar, missedSay } from './train.js';

export const sayLine = (t, k, cls = '') => t ? `<div class="say ${cls}" data-say="${esc(t)}"><button class="pbtn" data-hear aria-label="Hear: ${esc(t)}">${icon('sound')}</button><span class="st">${esc(k || t)}</span><button class="pbtn rec" data-rec aria-label="Say: ${esc(t)}">${icon('mic')}</button><div class="verdict" role="status"></div></div>` : '';
export const wireSay = root => root.querySelectorAll('[data-say]').forEach(row => {
  const text = row.dataset.say;
  $('[data-hear]', row).onclick = () => { own?.pause(); speak(text, $('#slow')?.checked ? .7 : 1); };
  $('[data-rec]', row).onclick = () => listen(row, text);
});
export function today() { const d = new Date(), n = Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); return store.sounds[n % store.sounds.length]; }
let mic = null, own = null, off = null;
export function leaveSounds() { mic?.close(); mic = null; hush(); own?.pause(); own = null; off?.(); off = null; }

export function soundsView() {
  const t = today();
  main().innerHTML = `${head('Sounds')}<p class="intro">Clear, not posh. Your accent stays yours.</p>
    <ul class="list">${store.sounds.map(s => `<li${s === t ? ' class="hot"' : ''}><a href="#/sound/${esc(s.id)}"><b>${esc(s.name)}</b><small>${s === t ? 'Today’s sound' : esc(s.ipa || '')}</small></a>${icon('next')}</li>`).join('')}</ul>
    <button class="btn quiet wide" id="new">${icon('plus')}Add your own sound</button>`;
  $('#new').onclick = async () => { const s = { id: uid(), name: 'New sound', ipa: '', mouth: '', how: [], words: [], sentence: '', twister: '', mine: true }; store.sounds.push(s); await save('sounds'); go('#/sound-edit/' + s.id); };
}

export function soundView(id) {
  leaveSounds();
  const s = store.sounds.find(x => x.id === id); if (!s) return go('#/sounds');
  main().innerHTML = `${head(s.name, '#/sounds', `<a class="iconbtn" href="#/sound-edit/${esc(s.id)}" aria-label="Edit this sound">${icon('edit')}</a>`)}
    <section class="card howto">${mouth(s.mouth)}<ol>${s.how.map(h => `<li>${esc(h)}</li>`).join('')}</ol></section>
    <div id="tools"></div>
    <div class="bar"><h2>Practice words</h2><label class="switch"><input type="checkbox" id="slow"><span>Slow</span></label></div>
    <div class="says">${s.words.map((w, i) => sayLine(w, s.stress?.[i])).join('')}</div>
    ${s.sentence ? `<h2>In a sentence</h2>${sayLine(s.sentence, '', 'long')}` : ''}${s.twister ? `<h2>Tongue twister</h2>${sayLine(s.twister, '', 'long')}` : ''}
    <p class="note">“Understood” means ${groq.on ? 'Groq' : 'the tool on your phone'} recognised the word. It is not a pronunciation score. ${s.stress ? 'It cannot hear which part you stressed, so compare that by ear. ' : ''}Single words are hard for it${groq.on ? '' : ': in testing it missed about 3 in 10 from the model voice too'}. It also struggles with some accents. So treat “not understood” as a reason to listen again, not a mark against you. Sentences are a fairer test.</p>`;
  const paint = () => { const el = $('#tools'); if (!el) return; el.innerHTML = toolsCard(); const b = $('[data-tools]', el); if (b) b.onclick = getTools; };
  paint(); engine.listeners.add(paint); off = () => engine.listeners.delete(paint);
  wireSay(main()); doneBar();
}

// Groq first, then the phone's own tools if they are there.
async function listenTo(pcm) {
  if (groq.on) try { return await hearSay(wavBlob(pcm)); } catch (e) { if (!engine.ready) throw e; }
  return (await hear(pcm)).text;
}
let active = null;
async function listen(row, text) {
  if (active) { active.stop(); if (active.row === row) return; }
  const btn = $('[data-rec]', row), v = $('.verdict', row), max = text.split(' ').length > 3 ? 16 : 5;
  hush(); own?.pause(); let stopped = false, m;
  const me = active = { row, stop: () => { stopped = true; } };
  try {
    m = mic = await new Mic().open(); m.start(); btn.classList.add('on'); btn.innerHTML = icon('stop'); v.className = 'verdict'; v.textContent = 'Say it now…';
    await new Promise(ok => { // stops by itself shortly after you do
      const t0 = Date.now(); let floor = 1, talk = 0, quiet = 0;
      const iv = setInterval(() => {
        const l = m.level(), t = (Date.now() - t0) / 1000; floor = Math.min(floor, Math.max(.05, l)); const loud = l > Math.max(.35, floor + .2);
        if (loud) { talk += .06; quiet = 0; } else if (talk > .15) quiet += .06;
        if (stopped || t > max || quiet > (max > 5 ? 1.4 : .9) || mic !== m) { clearInterval(iv); ok(); }
      }, 60);
    });
    if (mic !== m) return;
    const pcm = await decode(await m.stop()); m.close(); mic = null; btn.classList.remove('on'); btn.innerHTML = icon('mic');
    if (active === me) active = null;
    if (!speech(pcm).length) { v.textContent = 'I didn’t hear anything. Try again, a little closer.'; return; }
    const url = URL.createObjectURL(wavBlob(pcm));
    const mineBtn = '<button class="link" data-me>Hear yourself</button>';
    const show = (cls, html) => { v.className = 'verdict ' + cls; v.innerHTML = html + ' ' + mineBtn; $('[data-me]', v).onclick = () => { hush(); own?.pause(); own = new Audio(url); own.play(); }; };
    if (!canHear()) return show('', 'Recorded. Connect Groq above to check it.');
    show('', 'Checking…');
    const r = compareSay(text, await listenTo(pcm));
    row.dispatchEvent(new CustomEvent('heard', { detail: r })); if (groq.on && !row.closest('.mine')) missedSay(text, r).catch(() => {});
    let extra = '';
    if (providers.pronunciation) { const p = await providers.pronunciation.score({ pcm, rate: 16000, text }).catch(() => null); if (p) extra = ` Pronunciation: ${Math.round(p.score)} of 100.`; }
    const long = r.total > 3, missed = r.words.filter(w => !w.ok).map(w => w.t);
    show(r.ok ? 'yes' : 'no', `<b>${r.ok ? 'Understood' : 'Not understood'}</b>${long ? `, ${r.got} of ${r.total} words.${missed.length ? ` Missed: ${esc(missed.join(', '))}.` : ''}` : r.ok ? '.' : r.heard ? `. It heard “${esc(r.heard)}”` : '. It heard nothing it knew.'}${extra}`);
  } catch (e) { m?.close(); if (mic === m) mic = null; if (active === me) active = null; btn.classList.remove('on'); btn.innerHTML = icon('mic'); v.textContent = e.message; }
}

export function soundEditView(id) {
  const s = store.sounds.find(x => x.id === id); if (!s) return go('#/sounds');
  const orig = SOUNDS.find(x => x.id === id);
  main().innerHTML = `${head('Edit sound', '#/sound/' + id)}
    <label class="f">Name<input id="name" value="${esc(s.name)}"></label>
    <label class="f">Mouth picture<select id="mouth"><option value="">None</option>${MOUTHS.map(([k, c]) => `<option value="${k}" ${k === s.mouth ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label class="f">How to make it, one tip per line<textarea id="how" rows="4">${esc(s.how.join('\n'))}</textarea></label>
    <label class="f">Practice words, one per line<textarea id="words" rows="8">${esc(s.words.join('\n'))}</textarea></label>
    <label class="f">Sentence<textarea id="sentence" rows="2">${esc(s.sentence)}</textarea></label>
    <label class="f">Tongue twister<textarea id="twister" rows="2">${esc(s.twister)}</textarea></label>
    <p class="note">Words you add are read by your phone’s own voice${voiceFor() ? ' (' + esc(voiceFor().name) + ')' : ''}. Some phone voices need the internet and send the text, never your recording, to their maker.</p>
    <a class="btn wide" href="#/sound/${esc(id)}">Done</a>
    ${orig ? '<button class="btn quiet wide" id="rs">Put back the original</button>' : ''}<button class="btn quiet wide" id="del">Delete this sound</button>`;
  const L = v => v.split('\n').map(x => x.trim()).filter(Boolean);
  const ch = () => { s.name = $('#name').value.trim() || 'Untitled'; s.mouth = $('#mouth').value; s.how = L($('#how').value); const w = L($('#words').value); if (w.join() !== s.words.join()) delete s.stress; s.words = w; s.sentence = $('#sentence').value.trim(); s.twister = $('#twister').value.trim(); save('sounds'); };
  $$('input,textarea,select', main()).forEach(i => { i.oninput = ch; });
  if (orig) $('#rs').onclick = async () => { Object.assign(s, JSON.parse(JSON.stringify(orig))); await save('sounds'); toast('Back to the original.'); soundEditView(id); };
  $('#del').onclick = async () => { if (store.sounds.length < 2) return toast('Keep at least one sound.'); if (await confirmDelete('Delete this sound?', 'You can bring the built-in ones back from Settings.')) { store.sounds = store.sounds.filter(x => x !== s); await save('sounds'); go('#/sounds'); } };
}
