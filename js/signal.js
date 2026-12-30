// Pure sound maths: loudness, speech and silence, pauses. No DOM, so it can be tested.
export const RATE = 16000;
const HOP = 320; // 20 ms

export function loudness(pcm) {
  const n = Math.floor(pcm.length / HOP), db = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = i * HOP; j < (i + 1) * HOP; j++) s += pcm[j] * pcm[j];
    db[i] = 10 * Math.log10(s / HOP + 1e-9);
  }
  return db;
}

// Speech regions in seconds, or [] when the recording is too quiet to judge.
export function speech(pcm, { join = 0.25, min = 0.1 } = {}) {
  const db = loudness(pcm);
  if (!db.length) return [];
  const sorted = Float32Array.from(db).sort();
  const at = q => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
  const loud = at(.95), floor = at(.05);
  if (loud < -55) return [];
  // Continuous speech has no true floor, so never let the line climb within 12 dB of the loud part.
  const line = Math.max(loud - 35, Math.min(floor + Math.max(6, (loud - floor) * .3), loud - 12));
  const out = [];
  for (let i = 0; i < db.length; i++) {
    if (db[i] < line) continue;
    const s = i * .02, e = s + .02, last = out[out.length - 1];
    if (last && s - last.e <= join) last.e = e; else out.push({ s, e });
  }
  return out.filter(r => r.e - r.s >= min);
}

export function pauses(regions, minLen) {
  const out = [];
  for (let i = 1; i < regions.length; i++) {
    const s = regions[i - 1].e, e = regions[i].s;
    if (e - s >= minLen) out.push({ s, e });
  }
  return out;
}

// Cut long audio at quiet moments so each piece is under 28 s. Returns sample ranges.
export function splitSpeech(pcm, max = 28) {
  const regs = speech(pcm, { join: .2 });
  if (!regs.length) return [];
  const pad = .25, out = [];
  let cur = null;
  const push = () => { if (cur) out.push(cur); cur = null; };
  for (const r of regs) {
    let s = r.s;
    while (r.e - s > max - 1) { // someone who never breathes: hard cut
      push(); out.push({ s, e: s + max - 1 }); s += max - 1;
    }
    if (cur && (r.e - cur.s > max - 1 || (s - cur.e > 1.2 && cur.e - cur.s > 8))) push();
    if (cur) cur.e = r.e; else cur = { s, e: r.e };
  }
  push();
  const end = pcm.length / RATE;
  return out.map((g, i) => ({
    s: Math.round(Math.max(i ? (out[i - 1].e + g.s) / 2 : 0, g.s - pad) * RATE),
    e: Math.round(Math.min(i < out.length - 1 ? (g.e + out[i + 1].s) / 2 : end, g.e + pad) * RATE),
  }));
}

// Turn the detector's 20 ms scores [none, uh, um] into events.
export function umEvents(p, n, th = .35, minFrames = 4, gap = 4) {
  const spans = [];
  for (let i = 0; i < n; i++) {
    if (p[i * 3 + 1] + p[i * 3 + 2] < th) continue;
    const l = spans[spans.length - 1];
    if (l && i - l[1] <= gap) l[1] = i; else spans.push([i, i]);
  }
  return spans.filter(([a, b]) => b - a + 1 >= minFrames).map(([a, b]) => {
    let uh = 0, um = 0;
    for (let i = a; i <= b; i++) { uh += p[i * 3 + 1]; um += p[i * 3 + 2]; }
    return { s: a * .02, e: (b + 1) * .02, label: um > uh ? 'um' : 'uh' };
  });
}

export function wavBlob(pcm, rate = RATE) {
  const b = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const str = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); b.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVEfmt ');
  b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true);
  str(36, 'data'); b.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) { const v = Math.max(-1, Math.min(1, pcm[i])); b.setInt16(44 + i * 2, v * 32767, true); }
  return new Blob([b.buffer], { type: 'audio/wav' });
}

// Whisper sometimes gets stuck and repeats itself. Real speech rarely says the same
// one to three words more than four times running, so keep one copy of anything that does.
export function dropLoops(words) {
  const n = words.map(w => w.t.toLowerCase().replace(/[^a-z0-9']/g, '')), out = [];
  for (let i = 0; i < words.length;) {
    let skip = 0;
    for (let k = 1; k <= 3 && !skip; k++) {
      let r = 1;
      while (i + (r + 1) * k <= n.length && n.slice(i, i + k).every((w, j) => w === n[i + r * k + j])) r++;
      if (r > 4) { out.push(...words.slice(i, i + k)); skip = r * k; }
    }
    if (!skip) { out.push(words[i]); skip = 1; }
    i += skip;
  }
  return out;
}
