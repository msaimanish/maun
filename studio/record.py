"""Records story lines with the performed voice, checks each take, and stops at the first clean one.
python record.py --scene heads headsRiddle     one or more scenes
python record.py --all                         every line that still needs a take
python record.py --only h3                     new takes of one line, even if it's approved
python record.py --english                     the English lines that still need a take
It says what it will cost and waits for a yes. Then run review.py to listen and approve."""
import argparse
import base64
import json
import pathlib
import sys
from dataclasses import dataclass

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))
from _sarvam import SarvamError, hide, need, post, transcribe  # noqa: E402
from checks import judge, needs_another, strip_tags  # noqa: E402
from sounds import MODEL, MODEL_URL, sound_scores  # noqa: E402

OUT = ROOT / "out"
STORY = ROOT / "web" / "story"

@dataclass
class Take:
    wav: bytes
    seconds: float
    warnings: list
    request_id: str

def script(folder=STORY):
    """Every line of the game. An English line is its Hindi twin with other words, and its name starts with en_."""
    story, english = (json.loads((folder / f"{name}.json").read_text("utf-8")) for name in ("story", "english"))
    return story + [{**line, "id": f"en_{line['id']}", "text": english[line["id"]]} for line in story]

def is_english(line_id):
    return line_id.startswith("en_")

def load(path):
    return [json.loads(l) for l in path.read_text("utf-8").splitlines()] if path.exists() else []

def append(path, row):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("a", encoding="utf-8") as f:
        f.write(json.dumps(row, ensure_ascii=False) + "\n")

def current_takes(line, voice, takes):
    """Takes of this exact line in this exact voice. Changing either makes the old ones useless."""
    return [t for t in takes if (t["line"], t["text"], t["voice"]) == (line["id"], line["text"], voice)]

def verdict(line, takes, reviews):
    """The last review of any of these takes, if there is one."""
    numbers = {t["take"] for t in takes}
    mine = [r for r in reviews if r["line"] == line["id"] and r["take"] in numbers]
    return mine[-1] if mine else None

def open_results(line, takes, reviews):
    """Check results since the last redo, which rejects every take that existed then."""
    last = verdict(line, takes, reviews)
    after = last.get("newest", last["take"]) if last and last["action"] == "redo" else 0
    return [t["problems"] for t in takes if t["take"] > after]

def to_record(lines, voices, takes, reviews):
    chosen = []
    for line in lines:
        mine = current_takes(line, voices[line["role"]], takes)
        last = verdict(line, mine, reviews)
        results = open_results(line, mine, reviews)
        waiting = ["not_checked"] in results  # it exists, so listen to it before paying for another
        if not (last and last["action"] == "approve") and needs_another(results) and not waiting:
            chosen.append(line)
    return chosen

def estimate_rupees(texts):
    """For one take of each: the voice at Bulbul V4 Flash's 2 rupees per 1,000 characters
    (the performed voice's price isn't published), and transcription at 0.49 rupees per minute."""
    return sum(map(len, texts)) * 2 / 1000, sum(len(strip_tags(t)) for t in texts) / 12 / 60 * 0.49

def estimate(lines, takes_each=3):
    """The most this can cost."""
    voice, checking = estimate_rupees([l["text"] for l in lines])
    return len(lines), len(lines) * takes_each * 2, (voice + checking) * takes_each

def perform(text, voice, language="hi-IN"):
    data, secs = post("/text-to-speech", {"text": text, "language_code": language, "speaker": voice,
                                          "model": need("TTS_MODEL"), "output_audio_codec": "wav"})
    return Take(base64.b64decode("".join(data["audios"])), secs, data.get("warnings") or [], data.get("request_id"))

def record_line(line, voice, takes, perform, transcribe, earlier=()):
    results, number = list(earlier), max((t["take"] for t in takes), default=0)
    while needs_another(results):
        number += 1
        take = perform(line["text"], voice, "en-IN" if is_english(line["id"]) else "hi-IN")
        wav = OUT / "takes" / f"{line['id']}_{number}.wav"
        wav.parent.mkdir(parents=True, exist_ok=True)
        wav.write_bytes(take.wav)
        try:
            heard = transcribe(take.wav)
            scores = {k: round(v, 3) for k, v in sound_scores(wav).items() if v >= 0.02}
            problems = judge(line["text"], heard, scores)
        except SarvamError as e:
            heard, scores, problems = None, {}, ["not_checked"]
            print(f"  {line['id']} couldn't be checked: {e}")
        append(OUT / "takes.jsonl", json.loads(hide(json.dumps({
            "line": line["id"], "voice": voice, "text": line["text"], "take": number, "seconds": round(take.seconds, 2),
            "heard": heard, "problems": problems, "sounds": scores, "warnings": take.warnings,
            "request_id": take.request_id}, ensure_ascii=False))))
        print(f"  {line['id']:14} take {number}  {take.seconds:4.1f}s  {', '.join(problems) or 'clean'}", flush=True)
        results.append(problems)
        if problems == ["not_checked"]:
            break

def main():
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    which = args.add_mutually_exclusive_group(required=True)
    which.add_argument("--scene", nargs="+")
    which.add_argument("--all", action="store_true")
    which.add_argument("--only")
    which.add_argument("--english", action="store_true")
    a = args.parse_args()
    if not MODEL.exists():
        raise SystemExit(f"The sound model is missing. Get it with:\ncurl -o {MODEL} {MODEL_URL}")
    story = script()
    voices = json.loads((STORY / "voices.json").read_text("utf-8"))
    takes, reviews = load(OUT / "takes.jsonl"), load(OUT / "reviews.jsonl")
    if a.only:
        lines = [l for l in story if l["id"] == a.only]
    else:
        lines = to_record([l for l in story if is_english(l["id"]) == a.english and (a.all or a.english or l["scene"] in a.scene)], voices, takes, reviews)
    if not lines:
        raise SystemExit("Nothing to record. Everything here is approved or waiting for review.")
    count, calls, rupees = estimate(lines)
    print(f"{count} lines, at most {calls} calls ({calls // 2} voice, {calls // 2} transcription), at most about {rupees:.1f} rupees.")
    if input("Record them? (yes/no) ").strip().lower() != "yes":
        raise SystemExit("Nothing recorded.")
    for line in lines:
        voice = voices[line["role"]]
        mine = current_takes(line, voice, takes)
        try:
            record_line(line, voice, [t for t in takes if t["line"] == line["id"]], perform, transcribe,
                        earlier=[] if a.only else open_results(line, mine, reviews))
        except SarvamError as e:
            if e.status in (401, 402, 403, 422, 429):
                raise SystemExit(f"Stopped at {line['id']}: {e}")
            print(f"  {line['id']} failed, moving on: {e}")
    print("\nNow listen: python studio/review.py")

if __name__ == "__main__":
    main()
