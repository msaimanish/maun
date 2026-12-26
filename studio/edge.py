"""The harder voice test: numbers, names, mixed languages, long lines, odd tags, punctuation, the same line ten times,
and "empty" clips, whose words suit a laugh or a cry but have no tag. The empty clips test the listener as well as the voice.
python edge.py             everything that's left. It says what it will cost and waits for a yes.
It carries on where it left off, and never pays for a clip twice."""
import argparse
import io
import json
import wave
from checks import judge, strip_tags, word_match, _plain
from matrix import CODES, HOPELESS, NOT_CHECKED
from record import OUT, STORY, SarvamError, append, estimate_rupees, hide, load, perform, transcribe
from sounds import MODEL, MODEL_URL, sound_scores

SOUNDS = ("LAUGH", "CRY", "SIGH", "COUGH", "whisper")
LONGEST = 28  # seconds. The transcriber takes 30.

def plan(edge, matrix):
    """Every clip to make, first takes first, so stopping early still leaves some of everything."""
    clips = [{"group": l["group"], "id": l["id"], "lang": l["lang"], "voice": voice, "take": take, "text": l["text"]}
             for l in edge["lines"] for voice in l["voices"] for take in range(1, l["takes"] + 1)]
    clips += [{"group": "empty", "id": f"no_{l['tag'].lower()}", "lang": lang, "voice": voice, "take": 1, "text": strip_tags(l[lang])}
              for l in matrix["lines"] if l["tag"] in SOUNDS for voice in matrix["voices"] for lang in CODES]
    return sorted(clips, key=lambda c: c["take"])

def key(clip):
    return tuple(clip[k] for k in ("id", "lang", "voice", "take", "text"))

def wav_path(clip):
    return OUT / "edge" / f"{clip['id']}_{clip['lang']}_{clip['voice']}_{clip['take']}.wav"

def latest():
    return {key(row): row for row in load(OUT / "edge.jsonl")}

def save(row):
    append(OUT / "edge.jsonl", json.loads(hide(json.dumps(row, ensure_ascii=False))))

def left_to_do(clips):
    done = latest()
    return [(c, done.get(key(c))) for c in clips if done.get(key(c), {}).get("problems", NOT_CHECKED) == NOT_CHECKED]

def missing(must, heard):
    """The facts that can't be found in what was heard. Each may be written in several ways, such as 15 or fifteen."""
    squash = lambda text: _plain(text).replace(" ", "")
    return [options[0] for options in must if not any(squash(o) in squash(heard) for o in options)]

def check(clip, heard, scores, must=()):
    if must:
        return [f"lost {fact}" for fact in missing(must, heard)]
    return judge(clip["text"], heard, scores)

def pieces(wav_bytes):
    """Cuts a long clip into parts short enough to transcribe."""
    with wave.open(io.BytesIO(wav_bytes)) as w:
        shape, size, frames = w.getparams(), int(LONGEST * w.getframerate()), w.getnframes()
        parts = [w.readframes(size) for _ in range(0, frames, size)]
    out = []
    for part in parts:
        buffer = io.BytesIO()
        with wave.open(buffer, "wb") as w:
            w.setnchannels(shape.nchannels), w.setsampwidth(shape.sampwidth), w.setframerate(shape.framerate)
            w.writeframes(part)
        out.append(buffer.getvalue())
    return out

def run(clips, musts, perform, transcribe):
    """One at a time, so the waiting times are honest. Returns the calls it made."""
    calls = failures = 0
    for clip, row in left_to_do(clips):
        name = wav_path(clip).stem
        try:
            if row is None:
                calls += 1
                take = perform(clip["text"], clip["voice"], CODES[clip["lang"]])
                wav_path(clip).parent.mkdir(parents=True, exist_ok=True)
                wav_path(clip).write_bytes(take.wav)
                row = {**clip, "seconds": round(take.seconds, 2), "heard": None, "problems": NOT_CHECKED, "sounds": {},
                       "warnings": take.warnings, "request_id": take.request_id}
                save(row)  # before checking, so that a crash can't make us pay for it twice
            heard = []
            for part in pieces(wav_path(clip).read_bytes()):
                calls += 1
                heard.append(transcribe(part))
        except SarvamError as e:
            print(f"  {name} failed: {e}", flush=True)
            if e.status in (400, 422) and row is None:
                # A refusal is a result too: it says what the voice won't accept.
                save({**clip, "seconds": None, "heard": None, "problems": ["refused"], "sounds": {}, "warnings": [str(e)], "request_id": None})
                continue
            failures += 1
            if e.status in HOPELESS or failures == 3:
                raise SystemExit(f"Stopped after {calls} calls. Run it again to carry on.")
            continue
        failures = 0
        heard = " ".join(heard)
        scores = {k: round(v, 3) for k, v in sound_scores(wav_path(clip)).items() if v >= 0.02}
        row = {**row, "heard": heard, "sounds": scores, "match": round(word_match(clip["text"], heard), 3),
               "problems": check(clip, heard, scores, musts.get(clip["id"], ()))}
        save(row)
        print(f"  {name:44} {row['seconds']:4.1f}s  {', '.join(row['problems']) or 'clean'}", flush=True)
    return calls

def main():
    argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter).parse_args()
    if not MODEL.exists():
        raise SystemExit(f"The sound model is missing. Get it with:\ncurl -o {MODEL} {MODEL_URL}")
    edge, matrix = (json.loads((STORY / f"{name}.json").read_text("utf-8")) for name in ("edge", "matrix"))
    clips = plan(edge, matrix)
    todo = left_to_do(clips)
    if not todo:
        raise SystemExit(f"All {len(clips)} clips are made and checked.")
    unmade = [c for c, row in todo if row is None]
    voice, checks = estimate_rupees([c["text"] for c in unmade])
    print(f"{len(todo)} clips left, about {len(todo) + len(unmade)} calls. The voice would cost about {voice:.1f} rupees at the fast "
          f"voice's price (the performed voice's price isn't published), and checking about {checks:.1f}.")
    if input("Go ahead? (yes/no) ").strip().lower() != "yes":
        raise SystemExit("Nothing was made.")
    print(f"\nMade {run(clips, {l['id']: l.get('must', ()) for l in edge['lines']}, perform, transcribe)} calls. {len(left_to_do(clips))} clips left.")

if __name__ == "__main__":
    main()
