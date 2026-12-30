// The 12-week plan: what today holds, and how fast to aim. No DOM here.
export const DAYS = 84, CHECKS = [0, 29, 59, 83];
export const NEW_PLAN = { on: false, start: 200, goal: 155, day: 0, done: [], finished: null };
const STEPS = [.4, .55, .7, .85, 1, 1];
const five = n => Math.round(n / 5) * 5;
export const aimAt = (p, day = p.day) => five(p.start > p.goal ? p.start + (p.goal - p.start) * STEPS[Math.min(5, Math.floor(day / 14))] : p.goal);
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
export const PHASES = [
  { name: 'Pace and pauses', text: 'Slow the average down and get comfortable with silence.' },
  { name: 'Clear endings and sounds', text: 'Finish your words, at the new speed.' },
  { name: 'Real pitches', text: 'Keep it all together when someone is pushing back.' }];
export const phase = day => Math.min(2, Math.floor(day / 28));

const KIND = { check: ['Before and after', 2], pace: ['Paced reading', 2], pause: ['Pause practice', 2], speak: ['Talk for a minute', 3], sound: ['One sound', 3], words: ['Your tricky words', 2], present: ['Present your pitch', 4], spar: ['Spar', 5] };
const WEEK = [ // day of the week alternates a and b; the seventh is lighter
  { a: ['pace', 'pause', 'speak'], b: ['pace', 'sound', 'speak'], end: ['pause', 'words', 'speak'] },
  { a: ['sound', 'pace', 'speak'], b: ['words', 'pause', 'speak'], end: ['sound', 'words', 'present'] },
  { a: ['pace', 'words', 'present'], b: ['pause', 'sound', 'spar'], end: ['words', 'speak'] }];
export function tasksFor(day, { hasWords = true } = {}) {
  const w = WEEK[phase(day)], k = day % 7; let t = k === 6 ? w.end : k % 2 ? w.b : w.a;
  if (CHECKS.includes(day)) t = ['check', ...t.slice(0, 2)];
  if (!hasWords) t = t.map(x => x === 'words' ? (t.includes('sound') ? 'pace' : 'sound') : x);
  return t.map(kind => ({ kind, name: KIND[kind][0], mins: KIND[kind][1] }));
}
// Days move on only when you finish one, so a missed day costs nothing.
export function rollOver(p, today = dayKey()) {
  if (p.on && p.finished && p.finished !== today) { p.day++; p.done = []; p.finished = null; return true; }
  return false;
}
export function tick(p, i, total, today = dayKey()) {
  if (!p.done.includes(i)) p.done.push(i);
  if (p.done.length >= total && !p.finished) p.finished = today;
  return !!p.finished;
}

// ---- Words the listener keeps getting wrong ----
export function noteWord(list, w, how) {
  let x = list.find(t => t.w === w);
  if (x?.state === 'no') return x;
  if (!x) list.push(x = { w, n: 0, ok: 0, state: how === 'mine' ? 'keep' : 'new' });
  x.n++; x.ok = 0; if (x.state === 'done') x.state = 'keep';
  if (list.length > 80) { const i = list.findIndex(t => t.state === 'new' || t.state === 'done'); if (i >= 0) list.splice(i, 1); }
  return x;
}
export function heardWord(x, ok) { x.ok = ok ? x.ok + 1 : 0; if (x.ok >= 3) x.state = 'done'; return x.state === 'done'; }
