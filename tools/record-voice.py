"""Records every sentence the page can say, in the voice of tools/voice.wav.

Needs an Apple silicon Mac, Node, and: pip install mlx-audio soundfile
(the first run downloads about 6 GB of models)

    python tools/record-voice.py

To change the voice, describe a new one. This only makes a new tools/voice.wav:

    python tools/record-voice.py --design "An elderly British lady reading a story"

Each recording is transcribed and compared with its sentence, and its pitch is
measured. One with wrong words or a shrill tone is recorded again, up to twelve
times. To redo only the shrill ones and keep the rest:

    python tools/record-voice.py --fix
"""
import argparse
import difflib
import hashlib
import json
import pathlib
import re
import subprocess
import tempfile

import mlx.core as mx
import numpy as np
import soundfile
from mlx_audio.stt.utils import load_model as load_listener
from mlx_audio.tts.utils import load_model

ROOT = pathlib.Path(__file__).resolve().parent.parent
MODELS = "mlx-community/Qwen3-TTS-12Hz-1.7B-"
SAMPLE = ("Hello, Sharada! Shall we solve your cube together? Slide the top row to the butterfly. "
          "Lovely! Now pull the ladybug side down. Take your time, my dear.")
RATE = 24000
MIDDLE, HIGH = 250, 325  # Hz: the highest usual pitch, and the highest high notes, that still sound warm

args = argparse.ArgumentParser()
args.add_argument("--design")
args.add_argument("--fix", action="store_true")
args.add_argument("--voice", type=pathlib.Path, default=ROOT / "tools/voice.wav")
args.add_argument("--out", type=pathlib.Path, default=ROOT / "voice")
args = args.parse_args()


def make(model, seed, **options):
    mx.random.seed(seed)
    parts = model.generate(lang_code="english", verbose=False, **options)
    return np.concatenate([np.array(p.audio) for p in parts])


if args.design:
    model = load_model(MODELS + "VoiceDesign-bf16")
    soundfile.write(args.voice, make(model, 7, text=SAMPLE, instruct=args.design), RATE)
    raise SystemExit(f"Made {args.voice}. Listen to it, then run this again without --design.")


def tidy(sound):
    """Trim the silence at both ends and even out the loudness."""
    step = RATE // 100
    level = np.array([np.sqrt(np.mean(sound[i:i + step] ** 2)) for i in range(0, len(sound) - step, step)])
    loud = np.flatnonzero(level > level.max() * 0.03)
    sound = sound[max(0, loud[0] - 4) * step:(loud[-1] + 13) * step].copy()
    speech = level[level > level.max() * 0.1]
    sound *= min(0.09 / np.sqrt(np.mean(speech ** 2)), 0.95 / np.abs(sound).max())
    fade = np.linspace(0, 1, step)
    sound[:step] *= fade
    sound[-step:] *= fade[::-1]
    return sound


def pitch(sound):
    """The usual pitch and the high notes, in Hz."""
    size, found = RATE // 25, []
    for i in range(0, len(sound) - size, size // 4):
        part = sound[i:i + size] * np.hanning(size)
        if np.sqrt(np.mean(part ** 2)) < 0.02:
            continue
        match = np.fft.irfft(np.abs(np.fft.rfft(part, 4096)) ** 2)[:size]
        low, high = RATE // 600, RATE // 90
        at = low + np.argmax(match[low:high])
        if match[at] > 0.5 * match[0]:
            found.append(RATE / at)
    return (np.median(found), np.percentile(found, 90)) if len(found) > 4 else (0, 0)


def shrill(sound):
    """0 for a warm tone, more the further it goes over the limits."""
    middle, high = pitch(sound)
    return max(0, middle / MIDDLE - 1) + max(0, high / HIGH - 1)


plain = lambda text: re.sub(r"[^a-z ]", "", text.lower().replace("-", " ").replace("colour", "color")).split()
alike = lambda a, b: difflib.SequenceMatcher(None, "".join(plain(a)), "".join(plain(b))).ratio()

script = f"import('{ROOT.as_uri()}/js/words.js').then(w => console.log(JSON.stringify(w.allSentences())))"
sentences = json.loads(subprocess.check_output(["node", "-e", script]))
speaker = load_model(MODELS + "Base-bf16")
listener = load_listener("mlx-community/whisper-large-v3-turbo-asr-fp16")
args.out.mkdir(parents=True, exist_ok=True)
listing = args.out / "list.json"
kept = json.loads(listing.read_text()) if args.fix else {}

names, total = {}, 0
with tempfile.TemporaryDirectory() as tmp:
    wav = pathlib.Path(tmp) / "a.wav"
    for text in sentences:
        if text in kept:
            subprocess.run(["afconvert", "-f", "WAVE", "-d", "LEI16", args.out / kept[text], wav], check=True)
            sound = soundfile.read(wav)[0]
            if not shrill(sound):
                names[text] = kept[text]
                total += len(sound) / RATE
                continue
        best = None
        for seed in range(12):
            # Later takes drop the exclamation mark, which calms the voice down.
            spoken = text.replace("’", "'").replace("!", "." if seed % 2 or seed > 5 else "!")
            sound = tidy(make(speaker, seed, text=spoken, ref_audio=str(args.voice), ref_text=SAMPLE))
            soundfile.write(wav, sound, RATE)
            heard = listener.generate(str(wav), language="en", verbose=None).text.strip()
            length = len(sound) / RATE
            # Very slow or very fast speech is a bad take even when the words are right.
            words = alike(text, heard) > 0.95 and 5 < len(text) / length < 22
            score = (words, -shrill(sound), alike(text, heard))
            if best is None or score > best[0]:
                best = (score, sound, heard, length, seed)
            if words and not shrill(sound):
                break
        (words, tone, _), sound, heard, length, seed = best
        # A new name for every new recording, so browsers don't keep an old one.
        name = hashlib.sha1(text.encode() + sound.tobytes()).hexdigest()[:10] + ".m4a"
        soundfile.write(wav, sound, RATE)
        subprocess.run(["afconvert", "-f", "m4af", "-d", "aac", "-b", "56000", wav, args.out / name], check=True)
        names[text] = name
        total += length
        middle, high = pitch(sound)
        note = ("" if words else f"  | heard: {heard}") + ("" if not tone else "  | still high")
        print(f"{'? ' if note else '  '}{length:4.1f}s take {seed + 1}, {middle:.0f}-{high:.0f} Hz  {text}{note}", flush=True)
listing.write_text(json.dumps(names, ensure_ascii=False, indent=1) + "\n")
for old in args.out.glob("*.m4a"):
    if old.name not in names.values():
        old.unlink()
print(len(names), "sentences,", round(total), "seconds")
