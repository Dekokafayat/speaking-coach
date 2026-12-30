// Recordings, scores and settings live in this browser only (IndexedDB).
import { SETTINGS, TOPICS, PERSONAS, SOUNDS, DEFAULT_SCRIPT } from './defaults.js';
import { NEW_PLAN } from './plan.js';
import { PACE, PAUSE } from './passages.js';
let dbp;
const open = () => (dbp ??= new Promise((ok, no) => {
  const r = indexedDB.open('speaking-coach', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('takes', { keyPath: 'id' }); r.result.createObjectStore('kv'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; no(r.error); };
}));
async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction(store, mode), q = fn(t.objectStore(store));
    t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error);
  });
}
const clone = v => JSON.parse(JSON.stringify(v));
export const DEFAULTS = { settings: SETTINGS, topics: TOPICS, personas: PERSONAS, sounds: SOUNDS, scripts: [DEFAULT_SCRIPT], plan: NEW_PLAN, tricky: [], drills: { pace: PACE, pause: PAUSE } };
export const store = clone(DEFAULTS); // everything editable, kept in memory and mirrored to disk
export async function loadStore() {
  for (const k of Object.keys(DEFAULTS)) {
    const v = await tx('kv', 'readonly', s => s.get(k));
    if (v !== undefined) store[k] = k === 'settings' ? { ...clone(SETTINGS), ...v } : v;
  }
}
export const save = k => tx('kv', 'readwrite', s => s.put(clone(store[k]), k));
export const reset = k => { store[k] = clone(DEFAULTS[k]); return save(k); };
export const putTake = t => tx('takes', 'readwrite', s => s.put(t));
export const getTake = id => tx('takes', 'readonly', s => s.get(id));
export const delTake = id => tx('takes', 'readwrite', s => s.delete(id));
export const clearTakes = () => tx('takes', 'readwrite', s => s.clear());
export const allTakes = async () => (await tx('takes', 'readonly', s => s.getAll())).sort((a, b) => a.at - b.at);
// Read-modify-write in one transaction, so a late transcript cannot wipe out a mark.
export async function patchTake(id, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction('takes', 'readwrite'), s = t.objectStore('takes'), g = s.get(id); let out;
    g.onsuccess = () => { if (!g.result) return; out = g.result; fn(out); s.put(out); };
    t.oncomplete = () => ok(out); t.onerror = t.onabort = () => no(t.error);
  });
}
// Kept apart from `store` so that a backup can never contain it.
export const kvGet = k => tx('kv', 'readonly', s => s.get(k));
export const kvSet = (k, v) => tx('kv', 'readwrite', s => s.put(v, k));
export const kvDel = k => tx('kv', 'readwrite', s => s.delete(k));
