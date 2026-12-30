// Talks to the speech worker, and fetches its files once.
import { decode } from './audio.js';
import { patchTake, getTake, store } from './db.js';
import { groq, transcribe, feedback } from './groq.js';
import { measure, facts, plainText, isDrill } from './analysis.js';
import { delivery } from './voice.js';
import { collectWords } from './train.js';
export const CACHE = 'speaking-coach-tools-v1';
export const FILES = { // path: bytes
  'models/whisper-base/config.json': 2197,
  'models/whisper-base/generation_config.json': 1556,
  'models/whisper-base/preprocessor_config.json': 339,
  'models/whisper-base/tokenizer.json': 2405679,
  'models/whisper-base/tokenizer_config.json': 282662,
  'models/whisper-base/onnx/encoder_model_quantized.onnx': 23159173,
  'models/whisper-base/onnx/decoder_model_merged_quantized.onnx': 53712196,
  'models/filler.onnx': 48157438,
  'vendor/engine.js': 569141,
  'vendor/ort-wasm-simd-threaded.mjs': 24738,
  'vendor/ort-wasm-simd-threaded.wasm': 14848852,
};
export const TOTAL = Object.values(FILES).reduce((a, b) => a + b, 0);
const abs = p => new URL(p, document.baseURI).href;
export const engine = { ready: false, downloading: null, error: null, jobs: {}, listeners: new Set() };
const tell = () => engine.listeners.forEach(f => f());

export async function checkTools() {
  if (!('caches' in window)) return (engine.ready = false);
  const c = await caches.open(CACHE), have = new Set((await c.keys()).map(r => r.url));
  engine.ready = Object.keys(FILES).every(p => have.has(abs(p)));
  return engine.ready;
}
export async function getTools() {
  if (engine.downloading !== null || engine.ready) return;
  engine.downloading = 0; engine.error = null; tell();
  try {
    const c = await caches.open(CACHE); let got = 0, last = 0;
    for (const [p, size] of Object.entries(FILES)) {
      if (await c.match(abs(p))) { got += size; continue; }
      const r = await fetch(p, { cache: 'no-store' });
      if (!r.ok) throw new Error('download');
      const rd = r.body.getReader(), parts = []; let n = 0;
      for (;;) {
        const { done, value } = await rd.read(); if (done) break;
        parts.push(value); n += value.length;
        engine.downloading = Math.min(1, (got + n) / TOTAL);
        if (engine.downloading - last > .01) { last = engine.downloading; tell(); }
      }
      if (n !== size) throw new Error('incomplete');
      await c.put(abs(p), new Response(new Blob(parts), { headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream' } }));
      got += size;
    }
    await checkTools(); navigator.storage?.persist?.();
  } catch (e) {
    engine.error = e?.name === 'QuotaExceededError' ? 'Your phone is short on space. Free up about 300 MB and try again.' : 'The download stopped. What you already have is kept, so tap to carry on.';
  }
  engine.downloading = null; tell();
}
export async function dropTools() { worker?.terminate(); worker = null; await caches.delete(CACHE); engine.ready = false; tell(); }

let worker, seq = 0; const waiting = new Map();
function ask(type, pcm, onProgress) {
  if (!worker) {
    worker = new Worker('vendor/engine.js', { type: 'module' });
    worker.onmessage = ({ data }) => {
      const w = waiting.get(data.id); if (!w) return;
      if ('progress' in data) return w.p?.(data.progress);
      waiting.delete(data.id); data.error ? w.no(new Error(data.error)) : w.ok(data.result);
    };
    worker.onerror = () => { const e = new Error('The phone tools stopped, most likely because the phone ran out of memory. Close other apps and try again.'); waiting.forEach(w => w.no(e)); waiting.clear(); worker?.terminate(); worker = null; };
  }
  const id = ++seq;
  return new Promise((ok, no) => { waiting.set(id, { ok, no, p: onProgress }); worker.postMessage({ id, type, pcm }); });
}
export const hear = pcm => ask('say', pcm);
export const analyseRaw = pcm => ask('analyse', pcm);

// Can this phone get a transcript at all, one way or the other?
export const canHear = () => groq.on || engine.ready;

export async function analyse(take, { pcm, words, redo } = {}) {
  if (!canHear() || engine.jobs[take.id]) return;
  const id = take.id, job = engine.jobs[id] = { p: null, step: 'words' }; tell();
  const breathe = () => new Promise(r => setTimeout(r));
  try {
    const voice = take.voice !== undefined || !take.blob ? null : (async () => delivery(pcm ?? await decode(take.blob), breathe))().catch(() => null);
    if (!take.words || redo) {
      let r = null;
      if (words) r = { words, ums: [], by: 'groq' };
      else if (groq.on) {
        try { r = { words: await transcribe(take.blob, take.regions), ums: [], by: 'groq' }; }
        catch (e) { if (!engine.ready || redo || e.kind === 'key') throw e; } // otherwise the phone's own tools step in
      }
      if (!r) { job.p = 0; tell(); r = { ...await ask('analyse', pcm ?? await decode(take.blob), p => { job.p = p; tell(); }), by: 'phone' }; }
      take = await patchTake(take.id, t => { t.words = r.words; t.ums = r.ums; t.by = r.by; if (redo) { t.states = {}; t.coach = null; } });
      if (!take) { delete engine.jobs[id]; return; } // deleted while we were listening
      job.p = null; collectWords(take).catch(() => {});
    }
    if (voice) { const v = await voice; take = await patchTake(take.id, t => { t.voice = v; }) || take; }
    if (groq.on && !take.coach && !isDrill(take.mode) && take.words.length >= 12) {
      job.step = 'coach'; tell();
      const S = { ...store.settings, ...take.aim }, prev = take.prevId ? await getTake(take.prevId) : null;
      const c = await feedback({ take, transcript: plainText(take), facts: facts(take, measure(take, S), S), before: prev?.coach?.title }).catch(e => { console.info('No comment this time:', e.message); return null; });
      if (c) await patchTake(take.id, t => { t.coach = c; });
    }
    delete engine.jobs[id];
  } catch (e) { job.error = e.message; job.kind = e.kind; }
  tell();
}
export const retry = id => { delete engine.jobs[id]; };
