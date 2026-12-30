import { $, esc, main, go, head, toast, confirmDelete } from './ui.js';
import { groq, connect, dropKey } from './groq.js';
import { engine, getTools, TOTAL } from './engine.js';

let from = '#/'; // where to return to once connected
export const cameFrom = h => { if (h && !h.startsWith('#/connect')) from = h; };

export function connectView() {
  main().innerHTML = `${head('Connect Groq', '#/')}
    <p class="intro">Groq writes down what you said and helps coach you. It’s free, with no card needed, and you set it up once.</p>
    <section class="card"><ol class="steps">
      <li><b>Sign up.</b> Open <a href="https://console.groq.com/keys" target="_blank" rel="noopener noreferrer">console.groq.com/keys</a> and sign in with Google or your email. It’s Groq with a “q”.</li>
      <li><b>Create a key.</b> Tap Create API Key, name it Podium, then copy it. It starts with gsk_.</li>
      <li><b>Paste it here.</b></li></ol>
      <form id="kf"><label class="f">Your Groq key<input id="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="gsk_…"></label><p class="err" id="ke" role="alert" hidden></p><button class="btn big wide" id="kb">Connect</button></form></section>
    <section class="card"><h2>What gets sent</h2><p>Your recordings, transcripts and what you type about your pitch go to Groq when you ask for results. The recordings themselves are still kept only on this phone.</p>
      <p>Groq says it doesn’t keep them by default, but may log some for up to 30 days to fix faults or stop abuse. You can turn that off in <a href="https://console.groq.com/settings/data-controls" target="_blank" rel="noopener noreferrer">Groq’s data controls</a>.</p>
      <p>Your key is saved in this browser and goes only to Groq. It’s never in a backup or in the app’s public code.</p></section>
    ${engine.ready || engine.downloading !== null ? '' : `<p class="note">Rather keep your voice on your phone? You can <button class="link" id="local">download the phone tools</button> instead (${Math.round(TOTAL / 1e6)} MB). They’re slower and make about twice as many mistakes.</p>`}`;
  $('#kf').onsubmit = async e => {
    e.preventDefault(); const b = $('#kb'), er = $('#ke'); er.hidden = true;
    if (!$('#key').value.trim()) { er.textContent = 'Paste your key first.'; er.hidden = false; return; }
    b.disabled = true; b.textContent = 'Checking…';
    try { await connect($('#key').value); toast('Connected. Try a round.'); go(from); }
    catch (x) { if (!$('#ke')) return; er.textContent = x.message; er.hidden = false; b.disabled = false; b.textContent = 'Connect'; }
  };
  const l = $('#local'); if (l) l.onclick = () => { getTools(); go('#/'); };
}
export async function disconnect() {
  if (!(await confirmDelete('Disconnect Groq?', 'Your key is removed from this phone. Your recordings stay. You can also delete the key on Groq’s website.', 'Disconnect'))) return false;
  await dropKey(); return true;
}
// Shown wherever a transcript is needed and there is no good way to get one yet.
export function toolsCard() {
  if (groq.on) return '';
  if (engine.downloading !== null) return `<section class="card tools"><h2>Getting the phone tools</h2><progress max="1" value="${engine.downloading}"></progress><p>${Math.round(engine.downloading * 100)}%. Keep this page open.</p></section>`;
  if (engine.error && !engine.ready) return `<section class="card tools"><h2>The download stopped</h2><p>${esc(engine.error)}</p><button class="btn" data-tools>Carry on</button></section>`;
  return `<section class="card tools"><h2>${engine.ready ? 'Get faster, better results' : 'Connect Groq to get your results'}</h2><p>${engine.ready ? 'Connect Groq for quicker, more accurate transcripts and comments on what you actually said.' : 'It writes down what you said and tells you the one thing to fix.'} It’s free and takes about two minutes.</p><a class="btn" href="#/connect">Connect Groq</a></section>`;
}
