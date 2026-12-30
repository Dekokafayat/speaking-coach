// Measures how a voice moves: live speed, melody and how sentences end. Pure maths, no DOM.
import { RATE, speech, loudness } from './signal.js';

// ---- Live speed, guessed from the pulse of syllables while you speak ----
const PER_WORD = 1.25; // loudness bumps heard per word, measured on 95 test clips
const RISE = 1.5;
export class PaceMeter {
  constructor(rate) { this.hop = Math.round(rate / 100); this.n = 0; this.sum = 0; this.db = []; this.total = 0; this.f = [band(rate, 900, .6), band(rate, 900, .6)]; }
  push(x) {
    for (let v of x) {
      for (const f of this.f) { const y = f.b * v - f.b * f.x2 - f.a1 * f.y1 - f.a2 * f.y2; f.x2 = f.x1; f.x1 = v; f.y2 = f.y1; f.y1 = y; v = y; }
      this.sum += v * v; if (++this.n === this.hop) { this.db.push(10 * Math.log10(this.sum / this.hop + 1e-9)); this.n = 0; this.sum = 0; this.total++; }
    }
    if (this.db.length > 3000) this.db.splice(0, this.db.length - 3000);
  }
  // Words a minute over the last few seconds, pauses included. Null until there is enough speech.
  wpm(secs = 8) {
    const d = this.db.slice(-secs * 100); if (d.length < secs * 100 * .95) return null;
    const s = d.map((_, i) => { let a = 0, n = 0; for (let k = -2; k <= 2; k++) if (d[i + k] !== undefined) { a += d[i + k]; n++; } return a / n; });
    const q = [...s].sort((a, b) => a - b), loud = q[Math.floor(q.length * .95)], line = loud - 22; if (loud < -62) return null;
    let peaks = 0, up = true, ext = s[0]; // count rises of RISE dB that are followed by falls of RISE dB
    for (const v of s) {
      if (up) { if (v > ext) ext = v; else if (ext - v > RISE) { if (ext > line) peaks++; up = false; ext = v; } }
      else if (v < ext) ext = v; else if (v - ext > RISE) { up = true; ext = v; }
    }
    return peaks / PER_WORD * 60 / secs;
  }
}
function band(rate, f, q) { const w = 2 * Math.PI * f / rate, al = Math.sin(w) / (2 * q), a0 = 1 + al; return { b: al / a0, a1: -2 * Math.cos(w) / a0, a2: (1 - al) / a0, x1: 0, x2: 0, y1: 0, y2: 0 }; }

// ---- Pitch: autocorrelation on 30 ms steps, 65 to 420 Hz. 0 means no clear note. ----
export async function pitch(pcm, breathe) {
  const n8 = pcm.length >> 1, x = new Float32Array(n8); let lp = 0;
  for (let i = 0; i < n8; i++) { lp += .6 * ((pcm[2 * i] + pcm[2 * i + 1]) / 2 - lp); x[i] = lp; }
  const R = RATE / 2, hop = R * .03, win = R * .045 | 0, lo = Math.floor(R / 420), hi = Math.ceil(R / 65), N = Math.max(0, Math.floor((n8 - win - hi) / hop)), out = new Float32Array(N), c = new Float32Array(hi + 2);
  for (let f = 0; f < N; f++) {
    if (breathe && f % 400 === 399) await breathe();
    const o = f * hop; let e0 = 0; for (let i = 0; i < win; i++) e0 += x[o + i] ** 2; if (e0 / win < 1e-6) continue;
    let best = 0, e1 = 0; for (let i = 0; i < win; i++) e1 += x[o + lo - 1 + i] ** 2;
    for (let k = lo - 1; k <= hi + 1; k++) { let s = 0; for (let i = 0; i < win; i++) s += x[o + i] * x[o + k + i]; c[k] = s / Math.sqrt(e0 * e1 + 1e-12); e1 += x[o + k + win] ** 2 - x[o + k] ** 2; if (k >= lo && k <= hi && c[k] > best) best = c[k]; }
    if (best < .55) continue;
    for (let k = lo; k <= hi; k++) if (c[k] > best * .9 && c[k] >= c[k - 1] && c[k] >= c[k + 1]) { const a = c[k - 1], b = c[k], d = c[k + 1], z = a - 2 * b + d; out[f] = R / (k + (z ? .5 * (a - d) / z : 0)); break; } // first strong peak avoids octave drops
  }
  return out;
}

// ---- Delivery: how much the voice moves, and whether sentence ends fade ----
const at = (a, q) => a[Math.min(a.length - 1, Math.floor(q * a.length))], up = a => [...a].sort((x, y) => x - y);
const range = hz => { const v = up(hz.filter(Boolean)).map(h => 12 * Math.log2(h)); return v.length < 40 ? null : at(v, .9) - at(v, .1); };
export const FLAT = 5, LIVELY = 8.5, FADE = 9;
export async function delivery(pcm, breathe) {
  const p = await pitch(pcm, breathe), raw = [...p];
  const f0 = raw.map((v, i) => { const w = raw.slice(Math.max(0, i - 2), i + 3).filter(Boolean); return v && w.length > 2 ? at(up(w), .5) : 0; });
  const all = range(f0); if (all == null) return null;
  // Flattest ten seconds, so there is something to listen to.
  let flat = null; const W = 333; // frames in 10 s
  for (let i = 0; i + W <= f0.length; i += 33) { const s = f0.slice(i, i + W); if (s.filter(Boolean).length < 90) continue; const r = range(s); if (r != null && (!flat || r < flat.r)) flat = { s: i * .03, e: (i + W) * .03, r }; }
  const db = loudness(pcm), ends = [];
  for (const g of speech(pcm, { join: .35 })) {
    if (g.e - g.s < 1.5) continue;
    const d = [...db.slice(Math.round(g.s * 50), Math.round(g.e * 50))], body = at(up(d), .6), tail = up(d.slice(-20)); // last 0.4 s
    ends.push({ s: g.s, e: g.e, drop: body - at(tail, .75) });
  }
  return { range: all, flat, ends };
}
