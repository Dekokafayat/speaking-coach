import test from 'node:test'; import assert from 'node:assert/strict';
import { tidy } from '../js/groq.js';
import { alignWords, facts, plainText, measure, fillerItems } from '../js/analysis.js';
import { SETTINGS } from '../js/defaults.js';
const W = (t, at = 0) => t.split(' ').map((word, i) => ({ word, start: at + i * .4, end: at + i * .4 + .3 }));
test('punctuation from the full text lands on the timed words', () => {
  const w = alignWords('Um, good morning. It costs ₦250,000, really.', W('Um good morning It costs ₦250,000 really').map(x => ({ t: x.word, s: x.start, e: x.end })));
  assert.deepEqual(w.map(x => x.t), ['Um,', 'good', 'morning.', 'It', 'costs', '₦250,000,', 'really.']); assert.equal(w[1].s, .4);
});
test('a missing word does not shift the rest', () => assert.equal(alignWords('one, two, three.', [{ t: 'one', s: 0, e: 1 }, { t: 'three', s: 2, e: 3 }])[1].t, 'three.'));
test('a recited prompt, silence and invented endings are dropped', () => {
  assert.deepEqual(tidy({ text: "Um, so, uh, I was, like, thinking, you know... um, basically, I mean, uh, it's fine sha.", words: [] }, [{ s: 0, e: 3 }]), []);
  const r = tidy({ text: 'Hello there. Thank you.', words: [...W('Hello there'), ...W('Thank you', 20)] }, [{ s: 0, e: 1 }]);
  assert.deepEqual(r.map(x => x.t), ['Hello', 'there.']);
});
test('ums from the transcript are counted, and the coach is told the truth', () => {
  const words = tidy({ text: 'Um, we write, uh, emails that sell.', words: W('Um we write uh emails that sell') }, [{ s: 0, e: 12 }]);
  const take = { words, ums: [], parts: [{ s: 0, e: 12 }], regions: [{ s: 0, e: 12 }], dur: 12, limit: 60, states: {}, marks: [] };
  assert.equal(fillerItems(take, SETTINGS.fillers).filter(i => i.state === 'counted').length, 2);
  assert.match(facts(take, measure(take, SETTINGS), SETTINGS), /12 seconds of 60 available.*2 filler words, 10 a minute.*no long pauses/);
  assert.match(plainText({ ...take, parts: [{ s: 0, e: 12, q: 'Why you?' }] }), /^Q: Why you\?\nA: Um, we/);
});
