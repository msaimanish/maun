"""Test 2: can Betaal catch a real contradiction, and how fast does his attack arrive?
Run: python scripts/contradiction_test.py            (about 32 calls)
Or:  python scripts/contradiction_test.py 5 8 10     (only attacks, for those conflict pairs: 4 calls each)"""
import json
import sys
import time
from _sarvam import ROOT, SarvamError, need, speak, yes
from attack_writer import write_attack

CONFLICT = ("Do these two beliefs pull against each other, so that a clever opponent "
            "could fairly accuse the speaker of contradicting himself?")

def main():
    pairs = json.loads((ROOT / "scripts" / "pairs.json").read_text("utf-8"))
    chosen = [int(n) for n in sys.argv[1:]]
    if not chosen:
        score_pairs(pairs)
    attack([p for p in pairs if p["conflict"]], chosen or [1, 2, 3])

def with_words(p, i):
    """The game shows Prism the short belief and what the player said (withWords in web/lib/attack.ts)."""
    return f"{p[f'belief_{i}']} (He said: {p[f'answer_{i}']})"

def score_pairs(pairs):
    scored = []
    for p in pairs:
        score, _ = yes({"belief_1": with_words(p, 1), "belief_2": with_words(p, 2)}, CONFLICT)
        scored.append((score, p))
        print(f"{score:.2f}  {'conflict' if p['conflict'] else 'fits    '}  {p['answer_2'][:70]}")
    print("\nlimit  caught  false accusations")
    for limit in (0.3, 0.4, 0.5, 0.6, 0.7):
        caught = sum(s >= limit and p["conflict"] for s, p in scored)
        false = sum(s >= limit and not p["conflict"] for s, p in scored)
        print(f"{limit:.1f}    {caught:2}/{sum(p['conflict'] for p in pairs)}   {false:2}/{sum(not p['conflict'] for p in pairs)}")

def attack(conflicts, numbers):
    print("\nFull attacks, timed from the second belief to finished audio:")
    out = ROOT / "out" / "attacks"
    out.mkdir(parents=True, exist_ok=True)
    for n in numbers:
        p = conflicts[n - 1]
        start = time.perf_counter()
        try:
            yes({"belief_1": p["a"], "belief_2": p["b"]}, CONFLICT)
            best, _, _, wrote, judged = write_attack(p["a"], p["b"])
            if best is None:
                print(f"  {n}. no line was good enough, so a saved line would play")
                continue
            line, score = best
            audio, voice, _ = speak(f"<{line['emotion']}>{line['hi']}", "mukul_hi_suspense", need("TTS_MODEL"))
        except (SarvamError, KeyError, ValueError) as e:
            print(f"  {n}. failed: {e}")
            continue
        (out / f"attack_{n}.wav").write_bytes(audio)
        print(f"  {n}. {time.perf_counter()-start:.1f}s (writing {wrote:.1f}s, checking {judged:.1f}s, voice {voice:.1f}s), "
              f"weakest check {score:.2f}\n     {line['hi']}\n     {line['en']}")
    print(f"\nListen in {out}")

if __name__ == "__main__":
    try:
        main()
    except SarvamError as e:
        raise SystemExit(str(e))
