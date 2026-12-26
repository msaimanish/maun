"""Finds lines where a character stops sounding like himself, and records calmer versions of them.
python steady.py                    list each line's distance from his usual pitch
python steady.py --record r2 h7     new takes of these lines, with and without a gentler tag
The words never change. It says what it will cost and waits for a yes."""
import argparse
import json
import numpy as np
from record import OUT, STORY, append, estimate_rupees, hide, load, perform, transcribe
from checks import judge
from sounds import _loud_frames, read_wav, sound_scores

FAR = 4  # semitones. His ordinary lines all stay closer than this.

def pitch(samples, rate):
    """The middle pitch of the voiced parts in hertz, or None for a whisper."""
    found, low, high = [], rate // 400, rate // 65
    for f in _loud_frames(samples, rate):
        f = (f - f.mean()) * np.hanning(len(f))
        repeat = np.correlate(f, f, "full")[len(f) - 1:]
        at = low + repeat[low:high].argmax()
        if repeat[at] > 0.45 * repeat[0]:
            found.append(rate / at)
    return float(np.median(found)) if len(found) > 5 else None

def apart(hertz, usual):
    """The distance between two pitches in semitones. An octave is 12."""
    return 12 * np.log2(hertz / usual)

def variants(text):
    """The same words, spoken angrily and spoken plainly."""
    words = text.replace("<shout>", "").replace("<angry>", "")
    return [f"<angry>{words}", words]

def approved():
    """The approved take of every line, with its pitch."""
    last = {r["line"]: r for r in load(OUT / "reviews.jsonl")}
    rows = []
    for line in json.loads((STORY / "story.json").read_text("utf-8")):
        review = last.get(line["id"])
        if review and review["action"] == "approve":
            hertz = pitch(*read_wav(OUT / "takes" / f"{line['id']}_{review['take']}.wav"))
            rows.append({**line, "take": review["take"], "hertz": hertz})
    return rows

def usual(rows, role="betaal"):
    return float(np.median([r["hertz"] for r in rows if r["role"] == role and r["hertz"] and "<whisper>" not in r["text"]]))

def record(line, voice, base, each):
    number = max((t["take"] for t in load(OUT / "takes.jsonl") if t["line"] == line["id"]), default=0)
    for text in variants(line["text"]):
        for _ in range(each):
            number += 1
            take = perform(text, voice)
            wav = OUT / "takes" / f"{line['id']}_{number}.wav"
            wav.write_bytes(take.wav)
            heard, scores = transcribe(take.wav), {k: round(v, 3) for k, v in sound_scores(wav).items() if v >= 0.02}
            problems, hertz = judge(text, heard, scores), pitch(*read_wav(wav))
            append(OUT / "takes.jsonl", json.loads(hide(json.dumps({
                "line": line["id"], "voice": voice, "text": text, "take": number, "seconds": round(take.seconds, 2),
                "heard": heard, "problems": problems, "sounds": scores, "warnings": take.warnings,
                "request_id": take.request_id}, ensure_ascii=False))))
            off = "whispered" if hertz is None else f"{apart(hertz, base):+.1f}"
            print(f"  {line['id']:6} take {number}  {'angry' if text.startswith('<angry>') else 'plain':6} {off:>6}  {', '.join(problems) or 'clean'}", flush=True)

def main():
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--record", nargs="+", default=[])
    args.add_argument("--each", type=int, default=2)
    a = args.parse_args()
    rows = approved()
    base = usual(rows)
    print(f"His usual pitch is {base:.0f} hertz.")
    if not a.record:
        for r in rows:
            if r["role"] == "betaal" and r["hertz"] and "<whisper>" not in r["text"] and abs(apart(r["hertz"], base)) > FAR:
                print(f"  {r['id']:8} {apart(r['hertz'], base):+5.1f} semitones  {r['text']}")
        return
    lines = [r for r in rows if r["id"] in a.record]
    texts = [t for l in lines for t in variants(l["text"])] * a.each
    print(f"{len(texts)} takes, {len(texts) * 2} calls, about {sum(estimate_rupees(texts)):.1f} rupees.")
    if input("Record them? (yes/no) ").strip().lower() != "yes":
        raise SystemExit("Nothing recorded.")
    voices = json.loads((STORY / "voices.json").read_text("utf-8"))
    for line in lines:
        record(line, voices[line["role"]], base, a.each)

if __name__ == "__main__":
    main()
