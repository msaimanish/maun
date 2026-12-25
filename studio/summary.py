"""Turns the voice test and the game's recordings into numbers. python studio/summary.py
Only counts. It never says a feeling was right unless Manish said so."""
from collections import Counter, defaultdict
from statistics import median
import re
import matrix
from record import OUT, load

LIKED = 4  # a rating of 4 or 5 out of 5 means the feeling was right

def usable(rows):
    """Leaves out clips that were never checked. The six whispered words were said correctly, but with a single word
    to go on, transcription guessed the wrong language, so a words failure there isn't the voice's fault."""
    kept = []
    for row in rows:
        if row["problems"] == matrix.NOT_CHECKED:
            continue
        if re.fullmatch(r"word_\d", row.get("line", "")):
            row = {**row, "problems": [p for p in row["problems"] if p != "words"]}
        kept.append(row)
    return kept

def passes(rows, *by):
    """{value: (clean, all)} for each tag, voice, language, or mix of them."""
    groups = defaultdict(list)
    for row in rows:
        groups[row[by[0]] if len(by) == 1 else tuple(row[b] for b in by)].append(not row["problems"])
    return {k: (sum(v), len(v)) for k, v in groups.items()}

def first_takes(rows):
    first = [not r["problems"] for r in rows if r["take"] == 1]
    return sum(first), len(first)

def waits(rows):
    seconds = [r["seconds"] for r in rows]
    return median(seconds), max(seconds)

def problem_counts(rows):
    return dict(Counter(p for r in rows for p in r["problems"]).most_common())

def agreement(pairs):
    return {"agreed": sum(clean == liked for clean, liked in pairs), "total": len(pairs),
            "passed but he disliked it": sum(clean and not liked for clean, liked in pairs),
            "failed but he liked it": sum(liked and not clean for clean, liked in pairs)}

def _table(title, groups):
    lines = [f"\n{title}"]
    for name, (good, total) in sorted(groups.items(), key=lambda g: g[1][0] / g[1][1]):
        name = " / ".join(name) if isinstance(name, tuple) else name
        lines.append(f"  {name:36} {good:3} of {total:3}  {good / total:4.0%}")
    return lines

def _agreement(title, pairs):
    if not pairs:
        return [f"\n{title}\n  No ratings yet"]
    a = agreement(pairs)
    return [f"\n{title}\n  Agreed on {a['agreed']} of {a['total']}"] + [f"  {k}: {a[k]}" for k in list(a)[2:]]

def report(clips, ratings, takes, reviews):
    clips, takes, lines = usable(clips), usable(takes), []
    if clips:
        good, total = first_takes(clips)
        typical, slowest = waits(clips)
        lines += [f"Voice test: {len(clips)} clips, {sum(not c['problems'] for c in clips)} of {len(clips)} passed the automatic checks",
                  f"  First take clean: {good} of {total}", f"  Wait for a clip: {typical:.1f} s typical, {slowest:.1f} s slowest",
                  f"  Problems: {problem_counts(clips)}"]
        for title, by in ("By tag (for happy, sad, angry, fear, confused and shout, only the words were checked)", ["tag"]), ("By voice", ["voice"]), ("By voice and language", ["voice", "lang"]):
            lines += _table(title, passes(clips, *by))
        weak = {k: v for k, v in passes(clips, "tag", "lang", "voice").items() if v[0] == 0 and v[1] >= 3}
        lines += _table("Failed all three takes", weak) if weak else []
    clean = {matrix.key(c): not c["problems"] for c in clips}
    rated = {matrix.key(r): r["feeling"] for r in ratings if matrix.key(r) in clean}
    lines += _agreement(f"Automatic checks against his ears (he liked it = {LIKED} or 5), voice test",
                        [(clean[k], feeling >= LIKED) for k, feeling in rated.items()])
    if takes:
        good, total = first_takes(takes)
        lines += [f"\nThe game's recordings: {len(takes)} takes", f"  First take clean: {good} of {total}"]
        ok = {(t["line"], t["take"]): not t["problems"] for t in takes}
        last = {(r["line"], r["take"]): r["action"] == "approve" for r in reviews if (r["line"], r["take"]) in ok}
        lines += _agreement("Automatic checks against his choices, the game's recordings", [(ok[k], liked) for k, liked in last.items()])
    return "\n".join(lines)

if __name__ == "__main__":
    print(report(list(matrix.latest().values()), load(OUT / "ratings.jsonl"), load(OUT / "takes.jsonl"), load(OUT / "reviews.jsonl")))
