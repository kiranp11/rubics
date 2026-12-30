// Speaks using recordings in voice/. If a sentence has no recording (say the
// name was changed), the browser's own voice reads the whole thing instead.

import { log } from './log.js';
import { sentences } from './words.js';

let on = true;
let turn = 0;
let audio = null;
let playing = null;
const synth = window.speechSynthesis;
const files = fetch('voice/list.json').then((r) => r.json()).catch(() => ({}));
const loaded = new Map();

function load(file) {
  if (!loaded.has(file)) loaded.set(file, fetch(`voice/${file}`).then((r) => r.arrayBuffer()).then((b) => audio.decodeAudioData(b)).catch((e) => { loaded.delete(file); throw e; }));
  return loaded.get(file);
}

/** Call from a tap: browsers only allow sound after one. */
export async function wakeVoice() {
  // Without this, an iPhone on silent mutes the recordings.
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* not supported */ }
  audio ||= new (window.AudioContext || window.webkitAudioContext)();
  audio.resume().catch(() => {});
  for (const file of Object.values(await files)) await load(file).catch(() => {});
}

// Phones pause sound when the camera opens, a call comes in or the page is hidden.
const rewake = () => { if (audio && audio.state !== 'running') audio.resume().catch(() => {}); };
document.addEventListener('pointerup', rewake);
document.addEventListener('visibilitychange', () => { if (!document.hidden) rewake(); });

/** True once sound can play, or false if it still can't after a moment. */
async function awake() {
  for (let i = 0; i < 10 && audio.state !== 'running'; i++) {
    rewake();
    await new Promise((r) => setTimeout(r, 100));
  }
  return audio.state === 'running';
}

function hush() {
  turn++;
  try { playing?.stop(); } catch { /* already finished */ }
  playing = null;
  synth?.cancel();
}

export async function say(...parts) {
  const text = parts.filter(Boolean).join(' ');
  hush();
  if (!text) return;
  log('said', { text });
  if (!on) return;
  const mine = turn;
  const list = await files;
  const clips = sentences(text).map((s) => list[s]);
  try {
    if (!audio || !clips.length || clips.includes(undefined)) throw new Error('no recording');
    if (!await awake()) throw new Error(`sound is ${audio.state}`);
    if (mine !== turn) return;
    for (const clip of clips) {
      const buffer = await load(clip);
      if (mine !== turn) return;
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(audio.destination);
      // If the phone pauses the sound halfway, don't wait for ever.
      const ended = new Promise((r) => { source.onended = r; setTimeout(r, buffer.duration * 1000 + 1500); });
      source.start();
      playing = source;
      await ended;
      await new Promise((r) => setTimeout(r, 180));
      if (mine !== turn) return;
    }
  } catch (e) {
    if (mine !== turn || !synth) return;
    log('browser voice', { text, why: e.message });
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-GB';
    u.rate = 0.85;
    synth.speak(u);
  }
}

export function setVoice(value) {
  on = value;
  if (!on) hush();
}
