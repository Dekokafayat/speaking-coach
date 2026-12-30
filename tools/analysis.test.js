import test from 'node:test'; import assert from 'node:assert/strict';
import { fillerItems, measure, coach, compareSay, parseBank, bulletCues, hesitation } from '../js/analysis.js';
import { speech, pauses, splitSpeech, umEvents, dropLoops } from '../js/signal.js';
import { SETTINGS, SOUNDS, PERSONAS } from '../js/defaults.js';
const S = SETTINGS;
const say = (t, dt = .4) => t.split(' ').map((w, i) => ({ t: w, s: i * dt, e: i * dt + dt * .8 }));
const take = (words, dur, x = {}) => ({ mode: 'speak', limit: 60, dur, words, ums: [], marks: [], regions: [{ s: 0, e: dur }], ...x });

test('listed fillers count; like and so are only possible', () => {
  const it = fillerItems(take(say('So I mean, you know, I like it sha. Basically'), 5), S.fillers);
  assert.deepEqual(it.map(i => [i.label, i.state]), [['so', 'possible'], ['I mean', 'counted'], ['you know', 'counted'], ['like', 'possible'], ['sha', 'counted'], ['basically', 'counted']]);
});
test('dismiss and confirm change the count', () => {
  const t = take(say('so like that'), 60), k = fillerItems(t, S.fillers).map(i => i.key);
  t.states = { [k[0]]: 'counted', [k[1]]: 'dismissed' };
  const m = measure(t, S); assert.equal(m.fillers, 1); assert.equal(m.possible, 0);
});
test('an um seen by both tools counts once', () => {
  const t = take([{ t: 'Um,', s: 1, e: 1.3 }, { t: 'hello', s: 1.5, e: 2 }], 30, { ums: [{ s: 1.05, e: 1.4, label: 'um' }, { s: 9, e: 9.3, label: 'uh' }] });
  assert.equal(measure(t, S).fillers, 2);
});
test('removing um from the list stops it being counted', () => {
  const t = take(say('um yes'), 30, { ums: [{ s: 9, e: 9.3, label: 'um' }] });
  assert.equal(measure(t, { ...S, fillers: [] }).fillers, 0);
});
test('ordinary words are not hesitations', () => { for (const w of ['am', 'her', 'a', 'eh?', 'mum', 'hum']) if (w !== 'eh?') assert.equal(hesitation(w), null, w); assert.equal(hesitation('Umm...'), 'um'); assert.equal(hesitation('erm'), 'um'); });
test('pace ignores lead-in silence, ums, and gaps between spar answers', () => {
  const w = Array.from({ length: 100 }, (_, i) => ({ t: 'word', s: i, e: i + .5 }));
  const t = take([...w, { t: 'um', s: 3, e: 3 }], 80, { regions: [{ s: 10, e: 30 }, { s: 50, e: 70 }], parts: [{ s: 0, e: 40 }, { s: 40, e: 80 }] });
  const m = measure(t, S); assert.equal(m.span, 40); assert.equal(Math.round(m.wpm), 150); assert.equal(m.long.length, 0);
});
test('coach never praises the thing it asks you to fix', () => {
  for (let n = 0; n < 400; n++) {
    const words = Array.from({ length: 5 + n }, (_, i) => ({ t: i % (2 + n % 9) ? 'word' : 'basically', s: i * .1, e: i * .1 + .05 }));
    const t = take(words, 20 + n % 60), m = measure(t, S), c = coach(t, m, S, null);
    assert.ok(c.fix); if (c.good) assert.ok(!(c.fix.title.startsWith('Catch') && /filler/.test(c.good.title)));
  }
});
test('no words means no filler rate or pace, not zero', () => { const m = measure(take(null, 60), S); assert.equal(m.fpm, null); assert.equal(m.wpm, null); });
test('silence is reported, not scored', () => { const t = take([], 60, { regions: [] }); const m = measure(t, S); assert.ok(m.quiet); assert.equal(coach(t, m, S).good, null); });
test('understood / not understood', () => {
  assert.ok(compareSay('three', '3.').ok); assert.ok(compareSay('right', 'Write.').ok); assert.ok(!compareSay('ship', 'Sheep.').ok);
  assert.ok(compareSay('thank you', 'Thank you.').ok); assert.ok(!compareSay('think', '').ok);
  assert.ok(compareSay('Thirty-three thoughtful thinkers thought a thousand thoughts on Thursday.', '33 thoughtful thinkers thought 1,000 thoughts on Thursday.').ok);
});
test('signal: finds pauses and splits long audio under 28 s without losing speech', () => {
  const pcm = new Float32Array(16000 * 70); for (let i = 0; i < pcm.length; i++) { const t = i / 16000; const on = !(t > 10 && t < 13) && t % 6 > .6; pcm[i] = (on ? .2 : .0005) * Math.sin(i * .3); }
  const r = speech(pcm); assert.equal(pauses(r, 2).length, 1);
  const g = splitSpeech(pcm); assert.ok(g.every(x => x.e - x.s <= 28.6 * 16000)); for (let i = 1; i < g.length; i++) assert.ok(g[i].s >= g[i - 1].e - 1);
  assert.deepEqual(speech(new Float32Array(16000)), []);
  const solid = new Float32Array(16000 * 60).map((_, i) => .2 * Math.sin(i * .3)); assert.ok(splitSpeech(solid).every(x => x.e - x.s <= 28.6 * 16000));
});
test('um events', () => { const p = new Float32Array(300); for (let i = 20; i < 30; i++) p[i * 3 + 2] = .9; assert.deepEqual(umEvents(p, 100).map(e => e.label), ['um']); });
test('bank and cues', () => { assert.deepEqual(parseBank('A?\n> b?\n\nC?'), [{ q: 'A?', follow: ['b?'] }, { q: 'C?', follow: [] }]); assert.equal(bulletCues('- One\n- Two').length, 2); for (const p of Object.values(PERSONAS)) assert.ok(parseBank(p.bank).every(q => q.follow.length)); });
test('stress lists line up with words', () => { for (const s of SOUNDS) { assert.equal(s.words.length, 8, s.id); if (s.stress) assert.equal(s.stress.length, 8); } });
test('stuck repeats are dropped, real repeats kept', () => { const g = t => dropLoops(say(t)).map(w => w.t).join(' '); assert.equal(g('so moving, moving, moving, moving, moving, moving, on'), 'so moving, on'); assert.equal(g('no no no yes'), 'no no no yes'); assert.equal(g('I am I am I am I am I am I am here'), 'I am here'); });
