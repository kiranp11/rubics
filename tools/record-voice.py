"""Records every sentence the page can say, with the Kokoro voice "Emma" (British).

Needs macOS, Node, and: pip install kokoro-onnx soundfile
plus kokoro-v1.0.onnx and voices-v1.0.bin from
https://github.com/thewh1teagle/kokoro-onnx/releases

    python tools/record-voice.py kokoro-v1.0.onnx voices-v1.0.bin
"""
import hashlib
import json
import pathlib
import subprocess
import sys
import tempfile

import soundfile
from kokoro_onnx import Kokoro

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "voice"
VOICE, SPEED = "bf_emma", 0.88

script = f"import('{ROOT.as_uri()}/js/words.js').then(w => console.log(JSON.stringify(w.allSentences())))"
sentences = json.loads(subprocess.check_output(["node", "-e", script]))
kokoro = Kokoro(sys.argv[1], sys.argv[2])
OUT.mkdir(exist_ok=True)
for old in OUT.glob("*.m4a"):
    old.unlink()

names = {}
with tempfile.TemporaryDirectory() as tmp:
    for text in sentences:
        spoken = text.replace("’", "'")
        sound = kokoro.tokenizer.phonemize(spoken, "en-gb")
        if "Sharada" in spoken:
            wrong = kokoro.tokenizer.phonemize("Sharada", "en-gb").strip()
            print(text, "|", sound, "| name:", wrong)
            sound = sound.replace(wrong, "ʃˈɑːɹədɑː")  # SHAH-ruh-dah
        samples, rate = kokoro.create(sound, voice=VOICE, speed=SPEED, is_phonemes=True)
        name = hashlib.sha1(text.encode()).hexdigest()[:10] + ".m4a"
        wav = pathlib.Path(tmp) / "a.wav"
        soundfile.write(wav, samples, rate)
        subprocess.run(["afconvert", "-f", "m4af", "-d", "aac", "-b", "48000", wav, OUT / name], check=True)
        names[text] = name
        print(f"{len(samples) / rate:4.1f}s  {text}")
(OUT / "list.json").write_text(json.dumps(names, ensure_ascii=False, indent=1) + "\n")
print(len(names), "sentences")
