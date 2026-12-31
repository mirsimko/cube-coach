# /// script
# requires-python = ">=3.10"
# dependencies = ["kokoro-onnx", "faster-whisper", "soundfile", "numpy"]
# ///
"""Record every spoken line with Kokoro-82M, on this computer, and listen back to each one.

    uv run tools/record.py MODELS [--voice af_heart] [--out audio]

MODELS is a folder with kokoro-v1.0.onnx and voices-v1.0.bin, from the "model-files-v1.0"
release of github.com/thewh1teagle/kokoro-onnx. Needs node and ffmpeg.
"""
import argparse, json, re, subprocess, sys, tempfile
from pathlib import Path

import numpy as np
import soundfile as sf
from faster_whisper import WhisperModel
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent.parent
SPEEDS = [0.9, 0.85, 0.95, 1.0]
# The voice garbles one or two words on their own. They are said after a pause and cut out.
CARRIERS = ["Now listen to this. ... {}", "Can you say this one? ... {}"]


def spans(s, sr, gap):
    """Start and end of each stretch of sound that is followed by `gap` seconds of quiet."""
    hop = sr // 200
    loud = np.array([np.sqrt(np.mean(s[i:i + 4 * hop] ** 2)) for i in range(0, len(s) - 4 * hop, hop)])
    on = np.where(loud > loud.max() * 0.03)[0]
    cuts = np.where(np.diff(on) * hop > gap * sr)[0]
    return [(on[a] * hop, on[b] * hop + 4 * hop) for a, b in zip([0, *(cuts + 1)], [*cuts, len(on) - 1])]


def cut(s, sr, a, b):
    s = s[max(0, a - sr // 33):b + sr // 10].astype(float)
    fade = sr // 125
    s[:fade] *= np.linspace(0, 1, fade)
    s[-fade:] *= np.linspace(1, 0, fade)
    s *= 0.1 / np.sqrt(np.mean(s ** 2))
    return s * min(1, 0.89 / np.abs(s).max())


# "Petal" and "pedal" sound the same in American English.
words = lambda t: re.findall(r"[a-z]+", t.lower().replace("pedal", "petal"))


def main():
    p = argparse.ArgumentParser()
    p.add_argument("models", type=Path)
    p.add_argument("--voice", default="af_heart")
    p.add_argument("--out", type=Path, default=ROOT / "audio")
    o = p.parse_args()
    lines = json.loads(subprocess.check_output(["node", ROOT / "tools/lines.mjs"]))
    tts = Kokoro(str(o.models / "kokoro-v1.0.onnx"), str(o.models / "voices-v1.0.bin"))
    ear = WhisperModel("small", device="cpu", compute_type="int8")
    o.out.mkdir(exist_ok=True)
    wrong = 0
    with tempfile.TemporaryDirectory() as tmp:
        wav = f"{tmp}/line.wav"
        for line in lines:
            text = line["text"]
            short = len(words(text)) < 3
            for speed, carrier in [(v, c) for v in SPEEDS for c in (CARRIERS if short else ["{}"])]:
                s, sr = tts.create(carrier.format(text), voice=o.voice, speed=speed, lang="en-us")
                parts = spans(s, sr, 0.15)
                clip = cut(s, sr, parts[-1][0] if short else parts[0][0], parts[-1][1])
                sf.write(wav, clip, sr)
                heard = " ".join(x.text for x in ear.transcribe(wav, language="en")[0]).strip()
                ok = words(heard) == words(text) and not (short and len(parts) < 2)
                if ok:
                    break
            wrong += not ok
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", wav, "-ar", "44100", "-b:a", "64k", o.out / line["file"]], check=True)
            print(f"{'ok   ' if ok else 'CHECK'} {len(clip) / sr:.2f}s x{speed} {text} => {heard}", flush=True)
    print(f"{len(lines)} lines, {wrong} heard differently")
    sys.exit(bool(wrong))


main()
