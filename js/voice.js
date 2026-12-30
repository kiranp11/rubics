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
  if (!loaded.has(file)) loaded.set(file, fetch(`voice/${file}`).then((r) => r.arrayBuffer()).then((b) => audio.decodeAudioData(b)));
  return loaded.get(file);
}

/** Call from a tap: browsers only allow sound after one. */
export async function wakeVoice() {
  audio ||= new (window.AudioContext || window.webkitAudioContext)();
  audio.resume();
  for (const file of Object.values(await files)) await load(file).catch(() => {});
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
    for (const clip of clips) {
      const buffer = await load(clip);
      if (mine !== turn) return;
      const source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(audio.destination);
      const ended = new Promise((r) => { source.onended = r; });
      source.start();
      playing = source;
      await ended;
      await new Promise((r) => setTimeout(r, 180));
      if (mine !== turn) return;
    }
  } catch (e) {
    if (mine !== turn || !synth) return;
    log('no recording', { text, why: e.message });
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
