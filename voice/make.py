"""Records the coach's clips. See README.md in this folder.

usage: python make.py MODEL_FOLDER [--voice af_heart] [--jobs 4] [--fresh]
Reads lines.json and names.txt, writes lines as NAME.mp3, names as names/NAME.mp3, and list.json. Clips that already
exist are kept; --fresh records everything again (do that after changing the voice)."""
import argparse, json, re, unicodedata
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import lameenc
import numpy as np
import onnxruntime as ort
from kokoro_onnx import Kokoro

HERE = Path(__file__).parent
RATE, SPEED = 24000, 0.95
kokoro = voice = None


def line_key(text):  # the same as clipKey in index.html
    return re.sub(r"[^a-z0-9]+", "-", re.sub(r"['’]", "", text.lower())).strip("-")


def name_key(name):  # the same as nameKey in index.html, for a plain first name
    return re.sub(r"[^a-z]", "", unicodedata.normalize("NFD", name).lower())


def start(models, v):
    global kokoro, voice
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    session = ort.InferenceSession(str(Path(models) / "kokoro-v1.0.onnx"), opts, providers=["CPUExecutionProvider"])
    kokoro, voice = Kokoro.from_session(session, str(Path(models) / "voices-v1.0.bin")), v


def level(a, step=240):  # loudness of every 10 ms
    n = len(a) // step
    return np.sqrt((a[: n * step].reshape(n, step) ** 2).mean(1))


def trim(a, tail):  # leave a natural little silence after the words and almost none before
    on = np.flatnonzero(level(a) > 0.008)
    a = a[max(0, on[0] * 240 - 480) : (on[-1] + 1) * 240]
    return np.concatenate([a, np.zeros(int(tail * RATE), a.dtype)])


def first_word(a):  # cut "Raj! You held that beautifully!" in the pause after the name, which is the longest one near the start
    quiet = level(a) < 0.015
    on = int(np.flatnonzero(~quiet)[0])
    best, i = (0, 0), on + 15
    while i < min(on + 80, len(quiet)):
        n = i
        while n < len(quiet) and quiet[n]:
            n += 1
        best, i = max(best, (n - i, n)), n + 1
    if best[0] < 6:
        raise ValueError("no pause after the name")
    return a[: (best[1] - 2) * 240]  # up to just before "You", so a last "k" or "t" is kept


def save(a, path):
    loud = level(a)
    a = a * (0.13 / np.sqrt((loud[loud > 0.02] ** 2).mean()))
    a = np.tanh(a * 1.05) if np.abs(a).max() > 0.9 else a  # soften the rare peak
    fade = min(len(a), 240)
    a[-fade:] *= np.linspace(1, 0, fade)
    enc = lameenc.Encoder()
    enc.set_bit_rate(40), enc.set_in_sample_rate(RATE), enc.set_channels(1), enc.set_quality(2), enc.silence()
    path.write_bytes(bytes(enc.encode((np.clip(a, -1, 1) * 32767).astype(np.int16).tobytes()) + enc.flush()))


def record(job):
    kind, text, path = job
    say = lambda t: kokoro.create(t, voice=voice, speed=SPEED, lang="en-us")[0]
    try:
        if kind == "name":
            try:
                a = first_word(say(f"{text}! You held that beautifully!"))
            except ValueError:
                a = say(f"{text}!")
            save(trim(a, 0.16), path)
        else:
            save(trim(say(text if text[-1] in ".!?" else text + "."), 0.2), path)
    except ValueError as e:
        return f"skipped {text}: {e}"


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("models"), p.add_argument("--voice", default="af_heart")
    p.add_argument("--jobs", type=int, default=4), p.add_argument("--fresh", action="store_true")
    o = p.parse_args()
    lines = {line_key(t): t for t in json.loads((HERE / "lines.json").read_text("utf8"))}
    names = {name_key(n): n for n in (HERE / "names.txt").read_text("utf8").split()}
    (HERE / "names").mkdir(exist_ok=True)
    want = {HERE / f"{k}.mp3": ("line", t) for k, t in lines.items()} | {HERE / "names" / f"{k}.mp3": ("name", n) for k, n in names.items()}
    for old in [*HERE.glob("*.mp3"), *HERE.glob("names/*.mp3")]:
        if o.fresh or old not in want:
            old.unlink()
    todo = [(*v, path) for path, v in want.items() if not path.exists()]
    with ProcessPoolExecutor(o.jobs, initializer=start, initargs=(o.models, o.voice)) as pool:
        for n, problem in enumerate(pool.map(record, todo, chunksize=4), 1):
            if problem or n % 100 == 0:
                print(problem or f"{n} of {len(todo)}", flush=True)
    have = lambda folder: sorted(f.stem for f in folder.glob("*.mp3"))
    (HERE / "list.json").write_text(json.dumps({"voice": o.voice, "lines": have(HERE), "names": have(HERE / "names")}) + "\n")
