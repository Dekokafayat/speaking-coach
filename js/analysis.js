// Turns words + timings into counts, pace and one-win-one-fix feedback. No DOM.
import { pauses } from './signal.js';

export const norm = t => t.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
const UM = /^(u+m+|e+r?m+|h+m+|a+h?m+)$/, UH = /^(u+h+|e+r+|a+h+|e+h+)$/;
export const hesitation = w => { const n = norm(w); return n === 'am' ? null : UM.test(n) ? 'um' : UH.test(n) ? 'uh' : null; };

// Every filler in a take, with state: counted | possible | dismissed.
export function fillerItems(take, list) {
  const words = take.words || [], items = [], used = new Set();
  const kind = Object.fromEntries(list.map(f => [norm(f.text), f.kind]));
  const phrases = list.map(f => ({ label: f.text, p: norm(f.text).split(' ') })).filter(f => f.p[0])
    .sort((a, b) => b.p.length - a.p.length);
  const toks = words.map(w => norm(w.t));
  const add = (label, s, e, src, from, to) => {
    const key = `${norm(label)}@${s.toFixed(2)}`;
    const def = kind[norm(label)] === 'maybe' ? 'possible' : 'counted';
    items.push({ key, label, s, e, src, from, to, state: take.states?.[key] || def });
  };
  for (let i = 0; i < words.length; i++) {
    const h = hesitation(words[i].t);
    if (h && kind[h]) { used.add(i); add(h, words[i].s, words[i].e, 'transcript', i, i); continue; }
    if (used.has(i)) continue;
    const hit = phrases.find(f => f.p.every((x, k) => toks[i + k] === x && !used.has(i + k)));
    if (!hit) continue;
    const j = i + hit.p.length - 1;
    for (let k = i; k <= j; k++) used.add(k);
    add(hit.label, words[i].s, words[j].e, 'transcript', i, j);
  }
  for (const u of take.ums || []) {
    if (!kind[u.label]) continue;
    if (items.some(x => hesitation(x.label) && u.s < x.e + .3 && u.e > x.s - .3)) continue;
    add(u.label, u.s, u.e, 'detector');
  }
  for (const m of take.marks || []) items.push({ key: 'm' + m.id, id: m.id, label: m.label, s: m.s, e: m.s + .3, src: 'you', state: 'counted' });
  return items.sort((a, b) => a.s - b.s);
}

export function measure(take, S) {
  const parts = take.parts?.length ? take.parts : [{ s: 0, e: take.dur }];
  const regs = take.regions || [];
  let span = 0; const long = [];
  for (const p of parts) {
    const r = regs.filter(x => x.s >= p.s - .05 && x.e <= p.e + .05);
    if (!r.length) continue;
    span += r[r.length - 1].e - r[0].s;
    long.push(...pauses(r, S.longPause));
  }
  const heard = !!take.words;
  const items = fillerItems(take, S.fillers);
  const by = s => items.filter(i => i.state === s);
  const mins = span / 60, enough = span >= 5;
  const count = heard ? take.words.filter(w => norm(w.t) && !hesitation(w.t)).length : null;
  return {
    span, items, long, heard, wordCount: count,
    fillers: by('counted').length, possible: by('possible').length,
    // Without a transcript only hand-marked fillers exist, so a rate would look better than it is.
    fpm: enough && (heard || take.marks?.length) ? by('counted').length / mins : null,
    wpm: enough && count ? count / mins : null,
    quiet: !regs.length,
  };
}

const f1 = n => (Math.round(n * 10) / 10).toString();
export const clock = s => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function topFiller(items) {
  const c = {};
  for (const i of items) if (i.state === 'counted') c[i.label] = (c[i.label] || 0) + 1;
  return Object.entries(c).sort((a, b) => b[1] - a[1])[0];
}

export function longestClean(m, parts) {
  let best = { len: 0, s: 0 };
  for (const p of parts) {
    const stops = [p.s, ...m.items.filter(i => i.state === 'counted' && i.s >= p.s && i.s <= p.e).map(i => i.s), p.e];
    for (let i = 1; i < stops.length; i++) if (stops[i] - stops[i - 1] > best.len) best = { len: stops[i] - stops[i - 1], s: stops[i - 1] };
  }
  return best;
}

// One thing done well, ONE thing to fix.
export function coach(take, m, S, prev) {
  if (m.quiet) return { good: null, fix: { title: 'I could not hear enough to judge this one', text: 'The recording is very quiet. Bring the phone closer, or check nothing is covering the microphone.' } };
  if (m.span < 5) return { good: null, fix: { title: 'Too short to measure', text: 'Speak for at least five seconds and there will be something useful to say.' } };
  const fixes = [], goods = [], parts = take.parts?.length ? take.parts : [{ s: 0, e: take.dur }];
  const lpm = m.long.length / (m.span / 60), used = take.limit ? take.dur / take.limit : 1;
  if (m.heard && m.fpm > 2) {
    const [w, n] = topFiller(m.items);
    fixes.push([m.fpm / 4, 'fillers', n === 1 && m.fillers > 1 ? { title: 'Swap one filler for a pause', text: `You used ${m.fillers} different ones, so no single habit stands out. When you feel any of them coming, close your mouth and let the gap be silent.` } : { title: `Catch the “${w}”`, text: `${m.fillers === n ? `It came up ${n === 1 ? 'once' : n + ' times'}` : `It was your most common filler, ${n} of ${m.fillers}`}. When you feel one coming, close your mouth and let the gap be silent. Nobody minds a short pause.` }]);
  }
  if (m.wpm > S.paceMax) fixes.push([(m.wpm - S.paceMax) / 25, 'pace', { title: 'Slow down a little', text: `You were at ${Math.round(m.wpm)} words a minute, and your target tops out at ${S.paceMax}. Take a full breath at the end of each sentence and the pace will drop by itself.` }]);
  if (m.wpm && m.wpm < S.paceMin) fixes.push([(S.paceMin - m.wpm) / 25, 'pace', { title: 'Pick up the pace a little', text: `You were at ${Math.round(m.wpm)} words a minute, and your target starts at ${S.paceMin}. Try running each sentence through to its last word without stopping.` }]);
  if (m.long.length >= 2 && lpm > 1.5) fixes.push([lpm / 4, 'pauses', { title: 'Shorten the long gaps', text: `There were ${m.long.length} pauses of ${S.longPause} seconds or more. Decide your next point before you finish the current one.` }]);
  if (take.mode === 'speak' && used < .6) fixes.push([(1 - used) * 1.4, 'time', { title: 'Use more of your time', text: `You stopped at ${clock(take.dur)} of ${clock(take.limit)}. When you run dry, give an example: “For instance…”` }]);
  if (take.mode === 'present' && take.limit && used > 1.05) fixes.push([(used - 1) * 4, 'time', { title: 'Trim it to fit', text: `You ran ${clock(take.dur - take.limit)} over. Cut one point completely rather than rushing all of them.` }]);
  fixes.sort((a, b) => b[0] - a[0]);
  const fix = fixes[0]?.[0] > .2 ? fixes[0] : null, bad = fix?.[1];

  if (prev && m.heard && prev.heard && prev.fpm != null && m.fpm != null && prev.fpm - m.fpm >= .5)
    goods.push([3, 'fillers', { title: 'Fewer fillers than last time', text: `Down from ${f1(prev.fpm)} to ${f1(m.fpm)} a minute.` }]);
  if (prev?.wpm && m.wpm >= S.paceMin && m.wpm <= S.paceMax && (prev.wpm < S.paceMin || prev.wpm > S.paceMax))
    goods.push([2.8, 'pace', { title: 'Your pace landed in range', text: `${Math.round(m.wpm)} words a minute, from ${Math.round(prev.wpm)} last time.` }]);
  if (m.heard && m.fpm <= 2 && m.span >= 20) goods.push([2, 'fillers', { title: 'Very few fillers', text: m.fillers ? `Only ${m.fillers} in ${clock(m.span)} of speaking.` : `None found in ${clock(m.span)} of speaking.` }]);
  if (m.wpm >= S.paceMin && m.wpm <= S.paceMax) goods.push([1.8, 'pace', { title: 'A pace people can follow', text: `${Math.round(m.wpm)} words a minute, inside your target.` }]);
  if (!m.long.length && m.span >= 20) goods.push([1.2, 'pauses', { title: 'You kept it moving', text: `No pause reached ${S.longPause} seconds.` }]);
  if (take.mode === 'speak' && used > .95) goods.push([1, 'time', { title: 'You filled the time', text: `You spoke right up to ${clock(take.limit)}.` }]);
  const clean = longestClean(m, parts);
  if (m.heard && clean.len >= 8) goods.push([.8, 'clean', { title: 'A clean stretch', text: `From ${clock(clean.s)} you went ${Math.round(clean.len)} seconds without a filler. Listen to that part again.` }]);
  goods.sort((a, b) => b[0] - a[0]);
  const good = goods.find(g => g[1] !== bad) || null;
  return {
    good: good?.[2] || null,
    fix: fix?.[2] || (m.heard
      ? { title: 'Nothing stood out to fix', text: 'Try the same thing again with one deliberate pause before your main point.' }
      : { title: 'Connect Groq for more', text: 'Until then I can only measure pauses and time, not your words.' }),
  };
}

// ---- Sounds: was it understood? ----
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = ',,twenty,thirty,forty,fifty,sixty,seventy,eighty,ninety'.split(',');
const num = n => n < 20 ? ONES[n] : n < 100 ? TENS[n / 10 | 0] + (n % 10 ? ' ' + ONES[n % 10] : '') : n < 1000 ? ONES[n / 100 | 0] + ' hundred' + (n % 100 ? ' ' + num(n % 100) : '') : n < 1e6 ? (n < 2000 ? 'a' : num(n / 1000 | 0)) + ' thousand' + (n % 1000 ? ' ' + num(n % 1000) : '') : String(n);
const ORD = { '1st': 'first', '2nd': 'second', '3rd': 'third' };
const SAME = [['right', 'write'], ['sales', 'sails'], ['sea', 'see'], ['their', 'there', "they're"], ['not', 'knot'], ['cash', 'cache'], ['by', 'buy', 'bye'], ['to', 'too', 'two'], ['for', 'four'], ['one', 'won'], ['read', 'red'], ['threw', 'through'], ['would', 'wood'], ['seas', 'sees', 'seize'], ['week', 'weak'], ['hear', 'here'], ['no', 'know'], ['ok', 'okay'], ['whole', 'hole']];
const canon = Object.fromEntries(SAME.flatMap(g => g.map(w => [w, g[0]])));
const plain = t => norm(t.replace(/(\d),(\d)/g, '$1$2').replace(/-/g, ' ')).split(' ').flatMap(w => (ORD[w] || (/^\d+$/.test(w) ? num(+w) : w)).split(' ')).filter(Boolean);
const soft = w => canon[w] || w;

export function compareSay(target, heard) {
  const a = plain(target), b = plain(heard);
  const A = a.map(soft), B = b.map(soft);
  const L = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--)
    L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const words = []; let i = 0, j = 0;
  while (i < a.length) {
    if (j < b.length && A[i] === B[j]) { words.push({ t: a[i], ok: true }); i++; j++; }
    else if (j < b.length && L[i][j + 1] >= L[i + 1][j]) j++;
    else words.push({ t: a[i++], ok: false });
  }
  const got = words.filter(w => w.ok).length;
  // One or two words must match fully. A sentence may lose one word in six.
  return { words, got, total: a.length, heard: heard.trim(), ok: !!a.length && got >= (a.length <= 3 ? a.length : Math.ceil(a.length * .83)) };
}

// ---- Spar question bank: "> " lines are follow-ups to the question above ----
export function parseBank(text) {
  const out = [];
  for (const raw of text.split('\n')) {
    const l = raw.trim(); if (!l) continue;
    if (l.startsWith('>')) { const f = l.slice(1).trim(); if (f && out.length) out[out.length - 1].follow.push(f); }
    else out.push({ q: l, follow: [] });
  }
  return out;
}

export function bulletCues(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const cues = [];
  for (const l of lines) {
    const clean = l.replace(/^[-*•\d.)\s]+/, '') || l;
    if (clean.split(' ').length <= 9) { cues.push(clean); continue; }
    for (const s of clean.match(/[^.!?]+[.!?]*/g) || [clean]) {
      const w = s.trim().split(/\s+/); if (!w[0]) continue;
      cues.push(w.length <= 7 ? s.trim() : w.slice(0, 6).join(' ').replace(/[,;:]$/, '') + '…');
    }
  }
  return cues;
}

// ---- Groq's timed words have no punctuation, but its full text does. Put the two together. ----
export function alignWords(text, words) {
  const toks = text.split(/\s+/).filter(Boolean), out = []; let j = 0;
  for (const w of words) {
    const n = norm(w.t); let hit = -1;
    if (n) for (let k = j; k < Math.min(toks.length, j + 6); k++) if (norm(toks[k]) === n) { hit = k; break; }
    if (hit >= 0) { out.push({ ...w, t: toks[hit] }); j = hit + 1; } else out.push(w);
  }
  return out;
}
export const plainText = take => { // transcript as the coach reads it
  const ps = take.parts?.some(p => p.q) ? take.parts : null, w = take.words || [];
  return ps ? ps.map(p => `Q: ${p.q}\nA: ${w.filter(x => x.s >= p.s - .3 && x.s < p.e + .3).map(x => x.t).join(' ')}`).join('\n') : w.map(x => x.t).join(' ');
};
export function facts(take, m, S) {
  const top = topFiller(m.items), out = [`spoke for ${Math.round(m.span)} seconds${take.limit ? ` of ${take.limit} available` : ''}`];
  if (m.wpm) out.push(`${Math.round(m.wpm)} words a minute (their target is ${S.paceMin} to ${S.paceMax})`);
  out.push(m.fillers ? `${m.fillers} filler words, ${f1(m.fpm || 0)} a minute, mostly "${top[0]}" (more than about 5 a minute is distracting)` : 'no filler words found');
  out.push(m.long.length ? `${plural(m.long.length, 'pause')} of ${S.longPause} seconds or more` : 'no long pauses');
  return out.join('; ') + '.';
}
