import { RATE } from './signal.js';

// ---- Recording ----
const MIMES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];
export class Mic {
  async open() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('This browser cannot record. Try Chrome.');
    try {
      // Echo cancelling is off on purpose: on Android it can switch the phone into call-quality sound.
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    } catch (e) {
      throw new Error(e.name === 'NotAllowedError' ? 'The microphone is blocked. Tap the icon beside the web address, allow the microphone, then try again.'
        : e.name === 'NotFoundError' ? 'No microphone was found.' : 'The microphone could not start. Another app may be using it.');
    }
    this.ctx = new AudioContext(); this.ctx.resume?.();
    this.an = this.ctx.createAnalyser(); this.an.fftSize = 1024;
    this.ctx.createMediaStreamSource(this.stream).connect(this.an);
    this.buf = new Float32Array(1024);
    this.wide = this.ctx.createAnalyser(); this.wide.fftSize = 16384; this.big = new Float32Array(16384); this.an.connect(this.wide);
    this.stream.getAudioTracks()[0].addEventListener('ended', () => this.onlost?.());
    return this;
  }
  level() { // 0 to 1
    this.an.getFloatTimeDomainData(this.buf);
    let s = 0; for (const v of this.buf) s += v * v;
    return Math.max(0, Math.min(1, (20 * Math.log10(Math.sqrt(s / 1024) + 1e-6) + 60) / 50));
  }
  fresh() { // the sound since the last time this was called
    const now = this.ctx.currentTime, n = Math.min(16384, Math.round((now - (this.seen ?? now)) * this.ctx.sampleRate)); this.seen = now;
    if (n <= 0) return this.big.subarray(0, 0); this.wide.getFloatTimeDomainData(this.big); return this.big.subarray(16384 - n);
  }
  start() {
    const mimeType = MIMES.find(m => MediaRecorder.isTypeSupported(m));
    this.chunks = [];
    this.rec = new MediaRecorder(this.stream, { ...(mimeType && { mimeType }), audioBitsPerSecond: 32000 });
    this.rec.ondataavailable = e => e.data.size && this.chunks.push(e.data);
    this.rec.start(1000);
  }
  stop() {
    return new Promise(ok => {
      const done = () => ok(new Blob(this.chunks, { type: this.rec.mimeType || 'audio/webm' }));
      if (this.rec.state === 'inactive') return done();
      this.rec.onstop = done; this.rec.stop();
    });
  }
  close() { this.stream?.getTracks().forEach(t => t.stop()); this.ctx?.close().catch(() => {}); }
}

export async function decode(blob) {
  const buf = await blob.arrayBuffer();
  if (!buf.byteLength) return new Float32Array(0);
  const a = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(buf);
  if (a.numberOfChannels === 1) return a.getChannelData(0);
  const L = a.getChannelData(0), R = a.getChannelData(1);
  return L.map((v, i) => (v + R[i]) / 2);
}

// ---- Model voice: ready-made British clips first, the phone's own voice for anything you add ----
let clips, player, token = 0;
export const loadClips = async () => { clips = await fetch('audio/clips.json').then(r => r.json()).catch(() => ({})); };
export function hush() { token++; player?.pause(); window.speechSynthesis?.cancel(); }
export const voiceFor = () => {
  const v = window.speechSynthesis?.getVoices() || [], gb = v.filter(x => /^en[-_]GB/i.test(x.lang));
  return gb.find(x => x.localService) || gb[0] || null;
};
window.speechSynthesis?.getVoices();

export async function speak(text, rate = 1) {
  hush(); const mine = token;
  if (clips?.[text]) {
    try {
      const url = URL.createObjectURL(await (await fetch('audio/' + clips[text])).blob());
      if (mine !== token) return;
      const a = player = new Audio(url); a.playbackRate = rate; a.preservesPitch = true;
      await new Promise((ok, no) => { a.onended = a.onpause = ok; a.onerror = no; a.play().catch(no); });
      URL.revokeObjectURL(url); return 'clip';
    } catch { /* fall through to the phone's voice */ }
  }
  if (!window.speechSynthesis || mine !== token) return;
  const u = new SpeechSynthesisUtterance(text), v = voiceFor();
  u.lang = 'en-GB'; if (v) u.voice = v; u.rate = rate * .95;
  await new Promise(ok => {
    const t = setTimeout(ok, 4000 + text.length * 120 / rate); // some phones never say they finished
    u.onend = u.onerror = () => { clearTimeout(t); ok(); };
    speechSynthesis.speak(u);
  });
  return 'phone';
}

// ---- Keep the screen on while recording ----
let lock;
export const awake = async on => { try { if (on) lock = await navigator.wakeLock?.request('screen'); else { await lock?.release(); lock = null; } } catch { /* optional */ } };

// ---- Chrome's live captions (off by default, may send audio to Google) ----
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
export const captionsPossible = !!SR;
export function captions(onText) {
  if (!SR) return null;
  const r = new SR(); let done = '', live = true, error = null;
  r.continuous = true; r.interimResults = true; r.lang = 'en-NG';
  r.onresult = e => {
    let now = '';
    for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) done += t.trim() + ' '; else now += t; }
    onText?.((done + now).trim());
  };
  r.onerror = e => { if (e.error !== 'no-speech') error = e.error; if (['not-allowed', 'service-not-allowed', 'network', 'audio-capture', 'language-not-supported'].includes(e.error)) live = false; };
  r.onend = () => { if (live) try { r.start(); } catch { live = false; } };
  try { r.start(); } catch (e) { error = String(e); }
  return { stop() { live = false; try { r.stop(); } catch { /* already stopped */ } return { text: done.trim(), error }; } };
}
