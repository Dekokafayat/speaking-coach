import test from 'node:test'; import assert from 'node:assert/strict';
import { heldPauses, misheard, speedMap, schedule, matched, drillNote, measure } from '../js/analysis.js';
import { tasksFor, aimAt, rollOver, tick, noteWord, heardWord, NEW_PLAN, DAYS, CHECKS } from '../js/plan.js';
import { PaceMeter, delivery } from '../js/voice.js';
import { PACE, PAUSE, CHECK, split } from '../js/passages.js';
import { SETTINGS } from '../js/defaults.js';
const W = (t, s0 = 0, d = .4) => t.split(' ').map((t, i) => ({ t, s: s0 + i * d, e: s0 + i * d + d * .9 }));
test('pauses are only counted when there is a silence in the right place', () => {
  const words = [...W('We tested two versions.'), ...W('The clear one won.', 2.4), ...W('We kept it.', 4)];
  const r = heldPauses('We tested two versions. / The clear one won. / We kept it.', words, [{ s: 0, e: 1.6 }, { s: 2.4, e: 5.2 }]);
  assert.deepEqual(r.map(x => x.ok), [true, false]); assert.ok(Math.abs(r[0].len - .8) < .01);
});
test('a pause next to a line that was skipped is not judged', () => assert.equal(heldPauses('One two three. / Four five six.', W('One two three.'), [{ s: 0, e: 1.2 }])[0].ok, null));
test('only real swaps become tricky words', () => {
  const page = 'She asked the client about the texts and helped with every product today';
  assert.deepEqual(misheard(page, W('She asked the client about the tests and helped with every product today')), [{ w: 'texts', as: 'tests' }]);
  assert.deepEqual(misheard(page, W('She asked the client about the and helped with every product today')), []);
  assert.deepEqual(misheard(page, W('Something else entirely was said on this day by another person here')), []);
});
test('the speed map finds the rush', () => {
  const slow = W(Array(40).fill('word').join(' '), 0, .4), fast = W(Array(60).fill('word').join(' '), 16, .22), m = speedMap([...slow, ...fast], [{ s: 0, e: 30 }]);
  assert.ok(m.top.s >= 15.5 && m.top.wpm > 250, JSON.stringify(m.top)); assert.ok(m.bars[0].wpm < 160 && m.bars.at(-1).wpm > 250);
});
test('paced reading lasts exactly as long as the aim says', () => { const s = schedule(split(PACE)[0], 200); assert.ok(Math.abs(s.at(-1).e - s.length / 200 * 60) < .01); assert.ok(s.every((x, i) => !i || x.s >= s[i - 1].s)); });
test('passages are a sensible size and every pause script has marks', () => {
  for (const p of split(PACE)) { const n = p.split(' ').length; assert.ok(n > 75 && n < 110, `${n}: ${p.slice(0, 30)}`); }
  for (const p of split(PAUSE)) assert.ok((p.match(/ \/ /g) || []).length >= 3); assert.ok(CHECK.split(/\s+/).length > 130);
});
test('drill notes', () => {
  const t = { setup: { mode: 'pace', aim: 180, text: '' }, mode: 'pace', words: W(Array(60).fill('word').join(' '), 0, .25), ums: [], regions: [{ s: 0, e: 15 }], parts: [{ s: 0, e: 15 }], states: {}, marks: [], dur: 15 };
  assert.match(drillNote(t, measure(t, SETTINGS)).fix.text, /240 words a minute and the aim was 180/); t.setup.aim = 240; assert.equal(drillNote(t, measure(t, SETTINGS)).good.title, 'Right on pace');
});
test('the plan: 84 days, gentle steps, checkpoints, no penalty for missing days', () => {
  const p = { ...NEW_PLAN, on: true, start: 240, goal: 155, done: [] };
  assert.deepEqual([0, 14, 28, 42, 56, 83].map(d => aimAt(p, d)), [205, 195, 180, 170, 155, 155]);
  for (let d = 0; d < DAYS; d++) { const t = tasksFor(d), m = t.reduce((a, x) => a + x.mins, 0); assert.ok(m >= 5 && m <= 11, `day ${d}: ${m}`); assert.equal(t[0].kind === 'check', CHECKS.includes(d)); assert.ok(!tasksFor(d, { hasWords: false }).some(x => x.kind === 'words')); }
  assert.equal(rollOver(p, '2027-1-9'), false); tick(p, 0, 3, '2027-1-1'); tick(p, 0, 3, '2027-1-1'); assert.equal(p.finished, null); tick(p, 1, 3, '2027-1-1'); assert.ok(tick(p, 2, 3, '2027-1-1'));
  assert.equal(rollOver(p, '2027-1-1'), false); assert.ok(rollOver(p, '2027-1-20')); assert.equal(p.day, 1);
});
test('tricky words: dismissed stays dismissed, three in a row clears it', () => {
  const l = []; noteWord(l, 'texts'); noteWord(l, 'texts'); assert.equal(l[0].n, 2); assert.equal(l[0].state, 'new');
  heardWord(l[0], true); heardWord(l[0], true); assert.ok(heardWord(l[0], true)); noteWord(l, 'texts'); assert.equal(l[0].state, 'keep'); l[0].state = 'no'; noteWord(l, 'texts'); assert.equal(l[0].state, 'no');
});
const R = 16000, tone = (hz, amp, secs) => { const x = new Float32Array(R * secs); let ph = 0; for (let i = 0; i < x.length; i++) { const t = i / R; ph += 2 * Math.PI * hz(t) / R; for (let h = 1; h < 6; h++) x[i] += Math.sin(h * ph) / h * .15 * amp(t); } return x; };
test('melody and fading endings', async () => {
  const on = t => t % 3 < 2.5 ? 1 : 0, wave = t => 200 * 2 ** (Math.sin(t * 2) * 5 / 12);
  assert.ok((await delivery(tone(() => 200, on, 12))).range < 1); const w = await delivery(tone(wave, on, 12)); assert.ok(Math.abs(w.range - 9) < 1.2); assert.ok(w.ends.every(e => e.drop < 3));
  assert.ok((await delivery(tone(wave, t => on(t) * (t % 3 > 2 ? .12 : 1), 12))).ends.every(e => e.drop > 12)); assert.equal(await delivery(new Float32Array(R * 5)), null);
});
test('the live meter counts pulses and stays quiet in silence', () => {
  const m = new PaceMeter(R); m.push(tone(() => 200, t => .1 + Math.abs(Math.sin(Math.PI * 2.5 * t)), 10)); const v = m.wpm(); assert.ok(Math.abs(v - 5 * 60 / 1.25 / 2) < 25 || Math.abs(v - 5 * 60 / 1.25) < 25, String(v));
  const q = new PaceMeter(R); q.push(new Float32Array(R * 10)); assert.equal(q.wpm(), null);
});
