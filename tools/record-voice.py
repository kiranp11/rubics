"""Records every sentence the page can say, in the voice of tools/voice.wav.

Needs an Apple silicon Mac, Node, and: pip install mlx-audio soundfile
(the first run downloads about 6 GB of models)

    python tools/record-voice.py

To change the voice, describe a new one. This only makes a new tools/voice.wav:

    python tools/record-voice.py --design "An elderly British lady reading a story"

Each recording is transcribed and compared with its sentence. One that doesn't
match is recorded again, up to six times.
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

args = argparse.ArgumentParser()
args.add_argument("--design")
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


plain = lambda text: re.sub(r"[^a-z ]", "", text.lower().replace("-", " ").replace("colour", "color")).split()
alike = lambda a, b: difflib.SequenceMatcher(None, "".join(plain(a)), "".join(plain(b))).ratio()

script = f"import('{ROOT.as_uri()}/js/words.js').then(w => console.log(JSON.stringify(w.allSentences())))"
sentences = json.loads(subprocess.check_output(["node", "-e", script]))
speaker = load_model(MODELS + "Base-bf16")
listener = load_listener("mlx-community/whisper-large-v3-turbo-asr-fp16")
args.out.mkdir(parents=True, exist_ok=True)
for old in args.out.glob("*.m4a"):
    old.unlink()

names, total = {}, 0
with tempfile.TemporaryDirectory() as tmp:
    wav = pathlib.Path(tmp) / "a.wav"
    for text in sentences:
        best = None
        for seed in range(6):
            sound = tidy(make(speaker, seed, text=text.replace("’", "'"), ref_audio=str(args.voice), ref_text=SAMPLE))
            soundfile.write(wav, sound, RATE)
            heard = listener.generate(str(wav), language="en", verbose=None).text.strip()
            length = len(sound) / RATE
            # Very slow or very fast speech is a bad take even when the words are right.
            pace = len(text) / length
            score = alike(text, heard) - (0.2 if not 5 < pace < 22 else 0)
            if best is None or score > best[0]:
                best = (score, sound, heard, length, seed)
            if score > 0.95:
                break
        score, sound, heard, length, seed = best
        # A new name for every new recording, so browsers don't keep an old one.
        name = hashlib.sha1(text.encode() + sound.tobytes()).hexdigest()[:10] + ".m4a"
        soundfile.write(wav, sound, RATE)
        subprocess.run(["afconvert", "-f", "m4af", "-d", "aac", "-b", "56000", wav, args.out / name], check=True)
        names[text] = name
        total += length
        print(f"{'  ' if score > 0.95 else '? '}{length:4.1f}s take {seed + 1}  {text}" + ("" if score > 0.95 else f"  | heard: {heard}"), flush=True)
(args.out / "list.json").write_text(json.dumps(names, ensure_ascii=False, indent=1) + "\n")
print(len(names), "sentences,", round(total), "seconds")
