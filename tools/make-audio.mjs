// Makes the Spar question audio in advance, using Kokoro (Apache-2.0). Sounds use make-words.py.
// Usage: node make-audio.mjs <folder with node_modules and models> <shard> <shards>
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
const [,, base, shard = 0, shards = 1] = process.argv;
const req = createRequire(path.resolve(base, 'x.js'));
const { KokoroTTS } = await import(pathToFileURL(req.resolve('kokoro-js')).href.replace('kokoro.cjs', 'kokoro.js'));
const D = await import('../js/defaults.js');
const root = path.resolve(import.meta.dirname, '..');
const items = [];
const add = (t, voice, speed) => { if (!items.some(i => i.t === t)) items.push({ t, voice, speed }); };
const V = { client: 'bm_george', interviewer: 'bf_emma', tough: 'bm_fable' };
for (const [k, p] of Object.entries(D.PERSONAS)) [...p.short, ...p.long, ...p.bank.split('\n').map(l => l.replace(/^>\s*/, ''))].forEach(t => add(t, V[k], 1));
const id = t => crypto.createHash('md5').update(t).digest('hex').slice(0, 10);
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' });
for (const [n, i] of items.entries()) {
  if (n % shards != shard) continue;
  const out = `${base}/wav/${id(i.t)}.wav`; if (fs.existsSync(out)) continue;
  const text = /[.?!]$/.test(i.t) ? i.t : i.t + '.';
  await (await tts.generate(text, { voice: i.voice, speed: i.speed })).save(out);
}
console.log('shard', shard, 'done of', items.length);
