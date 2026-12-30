import { $, esc, main, icon, head } from './ui.js';
import { store, save } from './db.js';
import { Mic, decode, captions, captionsPossible, awake } from './audio.js';
import { speech } from './signal.js';
import { hesitation } from './analysis.js';
import { engine, analyseRaw } from './engine.js';
import { groq, transcribe } from './groq.js';
let mic = null, cap = null;
export function leaveMic() { mic?.close(); mic = null; cap?.stop(); cap = null; awake(false); }
export function micView() {
  main().innerHTML = `${head('Mic check', '#/settings')}<p class="intro">Fifteen seconds, to see what your phone can really do.</p>
    <section class="card"><h2>Read this out, ums included</h2><p class="read">Um, my name is not important. Uh, what matters is, um, that you can hear me clearly, and that every, uh, word gets written down.</p></section>
    ${captionsPossible ? '<label class="switch"><input type="checkbox" id="wc"><span>Also test Chrome’s live captions. This may send these 15 seconds to Google.</span></label>' : ''}
    <button class="btn big wide" id="go">${icon('mic')}Start</button><div id="out" aria-live="polite"></div>`;
  $('#go').onclick = run;
}
async function run() {
  const out = $('#out'), b = $('#go'), withCap = $('#wc')?.checked; b.disabled = true; let capText = '', r = null;
  try {
    const m = mic = await new Mic().open(); awake(true);
    if (withCap) cap = captions(t => { capText = t; });
    m.start(); for (let i = 15; i > 0; i--) { out.innerHTML = `<p class="count dark">${i}</p>`; await new Promise(ok => setTimeout(ok, 1000)); if (mic !== m) return; }
    const c = cap?.stop(); cap = null; const blob = await m.stop(), pcm = await decode(blob); m.close(); mic = null; awake(false);
    const regs = speech(pcm), secs = regs.reduce((a, x) => a + x.e - x.s, 0), recOK = secs > 3;
    const li = (ok, t) => `<li class="${ok === null ? 'na' : ok ? 'yes' : 'no'}">${t}</li>`; const items = [];
    items.push(li(recOK, recOK ? `Recording works. I heard ${Math.round(secs)} seconds of speech.` : 'The recording came out silent or nearly silent.'));
    if (withCap) {
      const t = (c.text || capText).trim(), capOK = t.split(/\s+/).filter(Boolean).length > 5, ums = t.split(/\s+/).filter(hesitation).length;
      items.push(li(capOK, capOK ? `Live captions work. They kept ${ums} of your 4 ums and uhs.` : `Live captions got ${t ? 'only a few words' : 'nothing'}${c.error ? ` (${esc(c.error)})` : ''}.`));
      items.push(li(capOK && recOK, capOK && recOK ? 'They work together on this phone.' : 'They do not work together on this phone, so live captions stay off. Everything else still works.'));
      if (!(capOK && recOK)) { store.settings.liveCaptions = false; save('settings'); }
    }
    const show = x => { out.innerHTML = `<section class="card"><h2>What I found</h2><ul class="checks">${items.join('')}${x || ''}</ul></section>`; };
    if (!groq.on && !engine.ready) show(li(null, '<a href="#/connect">Connect Groq</a> to test transcripts and ums.'));
    else if (recOK) {
      show(li(null, 'Checking the transcript…'));
      const t0 = performance.now();
      if (groq.on) { const words = await transcribe(blob, regs); r = { words, ums: words.filter(w => hesitation(w.t)), took: (performance.now() - t0) / 1000 }; } else r = await analyseRaw(pcm);
      const w = r.words.map(x => x.t).join(' '), n = r.ums.length;
      items.push(li(n > 1, `It caught ${n} of your 4 ums and uhs.`), li(r.words.length > 10, `The transcript reads: “${esc(w)}”`), li(r.took < 15, `It took ${r.took < 10 ? r.took.toFixed(1) : Math.round(r.took)} seconds${groq.on ? ', using Groq' : ', on your phone'}.`));
      show();
    } else show();
  } catch (e) { leaveMic(); out.innerHTML = `<section class="card"><p>${esc(e.message)}</p></section>`; }
  b.disabled = false; b.innerHTML = icon('mic') + 'Run it again';
}
