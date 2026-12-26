"""Record the guided tour with the Kokoro speech model.

Run it again after changing a "text" in src/tour/steps.json:
    pip install kokoro-onnx soundfile
    python scripts/record_voice.py <folder with the Kokoro model files> [step ids]
FFmpeg must be installed.
"""

import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import soundfile
from kokoro_onnx import Kokoro

WEB = Path(__file__).resolve().parent.parent
OUTPUT = WEB / "src" / "assets" / "tour"
VOICE = "af_heart"
# The tour moves on when a recording ends, so each one closes with a short pause.
PAUSE_SECONDS = 0.9


def record(speech: Kokoro, text: str, output: Path) -> float:
    """Speak one text into an MP3 file and return its length in seconds."""
    samples, rate = speech.create(text, voice=VOICE, speed=1.0, lang="en-us")
    samples = np.concatenate([samples, np.zeros(int(rate * PAUSE_SECONDS), samples.dtype)])
    with tempfile.TemporaryDirectory() as folder:
        wave = Path(folder) / "speech.wav"
        soundfile.write(wave, samples, rate)
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", str(wave), "-af", "loudnorm=I=-17:TP=-2",
             "-ar", "24000", "-ac", "1", "-b:a", "56k", str(output)],
            check=True,
        )
    return len(samples) / rate


def main() -> None:
    """Record the named steps, or all of them."""
    models = Path(sys.argv[1])
    chosen = sys.argv[2:]
    speech = Kokoro(str(models / "kokoro-v1.0.int8.onnx"), str(models / "voices-v1.0.bin"))
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for step in json.loads((WEB / "src" / "tour" / "steps.json").read_text(encoding="utf8")):
        if chosen and step["id"] not in chosen:
            continue
        seconds = record(speech, step["text"], OUTPUT / f"{step['id']}.mp3")
        print(f"{step['id']}: {seconds:.1f} s", flush=True)


if __name__ == "__main__":
    main()
