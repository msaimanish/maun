"""The voice test: four voices perform 11 tags in Hindi and English, three takes each. 264 clips, each checked.
python matrix.py --calls 20     stop after 20 calls to Sarvam
python matrix.py                everything that's left
It says what it will cost and waits for a yes. Stop it whenever you like: it carries on where it left off."""
import argparse
import json
from record import OUT, STORY, SarvamError, append, estimate_rupees, hide, load, perform, transcribe
from checks import judge
from sounds import MODEL, MODEL_URL, sound_scores

CODES = {"hi": "hi-IN", "en": "en-IN"}
NOT_CHECKED = ["not_checked"]
HOPELESS = (401, 402, 403, 422, 429)  # trying the next clip won't help

def plan(data, takes=3):
    """Every clip to make. The order mixes voices, languages and tags, so stopping early still leaves a fair sample."""
    pairs = [(voice, lang) for voice in data["voices"] for lang in CODES]
    clips = []
    for take in range(1, takes + 1):
        for shift in range(len(pairs)):
            for i, line in enumerate(data["lines"]):
                voice, lang = pairs[(i + shift) % len(pairs)]
                clips.append({"tag": line["tag"], "lang": lang, "voice": voice, "take": take, "text": line[lang]})
    return clips

def key(clip):
    return tuple(clip[k] for k in ("tag", "lang", "voice", "take", "text"))

def wav_path(clip):
    return OUT / "matrix" / f"{clip['tag'].lower()}_{clip['lang']}_{clip['voice']}_{clip['take']}.wav"

def latest():
    """The newest result for each clip. A clip is saved once when it's made, and again when it's checked."""
    return {key(row): row for row in load(OUT / "matrix.jsonl")}

def save(row):
    append(OUT / "matrix.jsonl", json.loads(hide(json.dumps(row, ensure_ascii=False))))

def left_to_do(clips):
    done = latest()
    return [(c, done.get(key(c))) for c in clips if done.get(key(c), {}).get("problems", NOT_CHECKED) == NOT_CHECKED]

def estimate(clips):
    """Clips, calls, then rupees for the voice (at Bulbul V4 Flash's price) and for checking."""
    return len(clips), len(clips) * 2, *estimate_rupees([c["text"] for c in clips])

def run(clips, perform, transcribe, calls=None):
    """Makes and checks clips one at a time, so the waiting times are honest. Returns the calls it made."""
    made = failures = 0
    for clip, row in left_to_do(clips):
        name = wav_path(clip).stem
        try:
            if row is None:
                if made == calls:
                    break
                made += 1
                take = perform(clip["text"], clip["voice"], CODES[clip["lang"]])
                wav_path(clip).parent.mkdir(parents=True, exist_ok=True)
                wav_path(clip).write_bytes(take.wav)
                row = {**clip, "seconds": round(take.seconds, 2), "heard": None, "problems": NOT_CHECKED, "sounds": {},
                       "warnings": take.warnings, "request_id": take.request_id}
                save(row)  # before checking, so that a crash can't make us pay for it twice
            if made == calls:
                break
            made += 1
            heard = transcribe(wav_path(clip).read_bytes())
        except SarvamError as e:
            failures += 1
            print(f"  {name} failed: {e}", flush=True)
            if e.status in HOPELESS or failures == 3:
                raise SystemExit(f"Stopped after {made} calls. Run it again to carry on.")
            continue
        failures = 0
        scores = {k: round(v, 3) for k, v in sound_scores(wav_path(clip)).items() if v >= 0.02}
        row = {**row, "heard": heard, "sounds": scores, "problems": judge(clip["text"], heard, scores)}
        save(row)
        print(f"  {name:42} {row['seconds']:4.1f}s  {', '.join(row['problems']) or 'clean'}", flush=True)
    return made

def main():
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--calls", type=int, help="stop after this many calls to Sarvam")
    limit = args.parse_args().calls
    if not MODEL.exists():
        raise SystemExit(f"The sound model is missing. Get it with:\ncurl -o {MODEL} {MODEL_URL}")
    clips = plan(json.loads((STORY / "matrix.json").read_text("utf-8")))
    todo = left_to_do(clips)
    if not todo:
        raise SystemExit("All 264 clips are made and checked.")
    unmade = [c for c, row in todo if row is None]
    calls = len(todo) + len(unmade)
    _, _, voice, checks = estimate(unmade)
    print(f"{len(todo)} clips left, {calls} calls. The voice would cost about {voice:.1f} rupees at the fast voice's price "
          f"(the performed voice's price isn't published), and checking about {checks:.1f}.")
    if limit is not None:
        print(f"This run stops after {limit} calls.")
    if input("Go ahead? (yes/no) ").strip().lower() != "yes":
        raise SystemExit("Nothing was made.")
    print(f"\nMade {run(clips, perform, transcribe, limit)} calls. {len(left_to_do(clips))} clips left.")

if __name__ == "__main__":
    main()
