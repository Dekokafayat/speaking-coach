// The on-phone speech engine. Runs in a worker. Never sends audio anywhere.
//   Whisper base.en  -> words with timings
//   Filler detector  -> um / uh, which Whisper drops
import { AutomaticSpeechRecognitionPipeline, AutoTokenizer, AutoProcessor, WhisperForConditionalGeneration, env } from '@huggingface/transformers';
import * as ort from 'onnxruntime-web/wasm';
import { umEvents, splitSpeech, dropLoops } from '../js/signal.js';

const base = new URL('../', self.location.href).href;
const threads = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) : 1;
for (const w of [env.backends.onnx.wasm, ort.env.wasm]) {
  if (!w) continue;
  w.wasmPaths = base + 'vendor/';
  w.numThreads = threads;
  w.proxy = false;
}
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = new URL(base).pathname + 'models/' /* a path, not a full address: the library treats addresses as remote */;
env.useBrowserCache = false; // the service worker keeps the files
env.useWasmCache = false;

let whisper;
const getWhisper = () => (whisper ??= (async () => {
  const id = 'whisper-base';
  const [tokenizer, processor, model] = await Promise.all([AutoTokenizer.from_pretrained(id), AutoProcessor.from_pretrained(id),
    WhisperForConditionalGeneration.from_pretrained(id, { dtype: 'q8', device: 'wasm' })]);
  return new AutomaticSpeechRecognitionPipeline({ task: 'automatic-speech-recognition', tokenizer, processor, model });
})().catch(e => { whisper = null; throw e; }));

async function findUms(pcm, tick) {
  const buf = await (await fetch(base + 'models/filler.onnx')).arrayBuffer();
  const s = await ort.InferenceSession.create(buf, { executionProviders: ['wasm'] });
  const out = [], win = 16000 * 20, step = 16000 * 19;
  try {
    for (let at = 0; at < pcm.length; at += step) {
      const part = pcm.slice(at, at + win);
      if (part.length < 8000) break;
      const r = await s.run({ audio: new ort.Tensor('float32', part, [1, part.length]) });
      for (const e of umEvents(r.probs.data, r.probs.dims[1])) {
        const t = at / 16000, ev = { s: e.s + t, e: e.e + t, label: e.label };
        if (!out.some(o => ev.s < o.e + 0.1 && ev.e > o.s - 0.1)) out.push(ev);
      }
      tick(Math.min(1, (at + win) / pcm.length));
    }
  } finally { await s.release(); }
  return out;
}

async function words(pcm, tick) {
  const run = await getWhisper(), out = [];
  const segs = splitSpeech(pcm);
  for (const [i, g] of segs.entries()) {
    const o = await run(pcm.slice(g.s, g.e), { return_timestamps: 'word', max_new_tokens: 224 });
    const off = g.s / 16000, end = g.e / 16000;
    for (const c of o.chunks || []) {
      const t = c.text.trim();
      if (!t || /^[\[(*♪].*[\])*♪]$/.test(t)) continue; // "[BLANK_AUDIO]" and friends
      const s = Math.min(end, off + (c.timestamp[0] ?? 0));
      out.push({ t, s, e: Math.min(end, Math.max(s, off + (c.timestamp[1] ?? c.timestamp[0] ?? 0))) });
    }
    tick((i + 1) / segs.length);
  }
  return dropLoops(out);
}

let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(async () => {
    const { id, type, pcm } = data;
    const prog = p => self.postMessage({ id, progress: p });
    try {
      let result;
      const t0 = performance.now();
      if (type === 'analyse') {
        const ums = await findUms(pcm, p => prog(p * .25));
        const w = await words(pcm, p => prog(.25 + p * .75));
        result = { ums, words: w };
      } else if (type === 'say') {
        // Whisper is steadier when a short word has some quiet around it.
        const pad = new Float32Array(pcm.length + 16000); pad.set(pcm, 8000);
        const o = await (await getWhisper())(pad, { max_new_tokens: 60 });
        result = { text: o.text.trim() };
      }
      result.took = (performance.now() - t0) / 1000; result.threads = threads;
      self.postMessage({ id, result });
    } catch (e) { self.postMessage({ id, error: String(e?.message || e) }); }
  });
};
