"""The fair listening test. python studio/blind.py, then open http://127.0.0.1:8769
Half the clips have a laugh, cry, sigh, cough or whisper, and half are the same words with no tag, all mixed up.
So a yes means something: we can see how often he says yes when there is nothing there."""
import json
import random
from collections import defaultdict
from http.server import ThreadingHTTPServer
import edge
import matrix
from checks import strip_tags
from record import OUT, append, load
from relisten import SOUNDS, SecondListen

PORT = 8769
LAUGHS = ("unknown", "lower_case", "end", "twice")  # odd ways to ask for a laugh

def questions():
    tagged = [{"clip": c, "ask": SOUNDS[c["tag"]], "sound": c["tag"], "there": True, "wav": str(matrix.wav_path(c))}
              for c in matrix.latest().values() if c["tag"] in SOUNDS and c["take"] == 1]
    clips = list(edge.latest().values())
    empty = [{"clip": c, "ask": SOUNDS[sound], "sound": sound, "there": False, "wav": str(edge.wav_path(c))}
             for c in clips if c["group"] == "empty" for sound in SOUNDS if c["id"] == f"no_{sound.lower()}"]
    odd = [{"clip": c, "ask": SOUNDS["LAUGH"], "sound": f"odd {c['id']}", "there": None, "wav": str(edge.wav_path(c))}
           for c in clips if c["id"] in LAUGHS]
    long = [{"clip": c, "ask": "Is it whispered all the way to the end?", "sound": f"long {c['id']}", "there": None, "wav": str(edge.wav_path(c))}
            for c in clips if c["id"].startswith("whisper_") and c["take"] == 1]
    asked = sorted(tagged + empty + odd + long, key=lambda q: q["wav"])
    random.Random(7).shuffle(asked)  # the same order every time, so he can stop and carry on
    return asked

def name(q):
    return q["wav"].rsplit("/", 1)[-1]

def page_data():
    answers = {r["clip"]: r["answer"] for r in load(OUT / "blind.jsonl")}
    return [{"kind": "sound", "ask": q["ask"], "text": strip_tags(q["clip"]["text"]), "answer": answers.get(name(q))} for q in questions()]

def save_answer(choice):
    asked, n, answer = questions(), choice.get("n"), choice.get("answer")
    if type(n) is not int or not 0 <= n < len(asked) or answer not in ("yes", "no"):
        raise ValueError("Answer yes or no.")
    append(OUT / "blind.jsonl", {"clip": name(asked[n]), "answer": answer})

def results():
    """{sound: {"heard when there": (yes, all), "heard when not there": (yes, all)}}"""
    answers = {r["clip"]: r["answer"] == "yes" for r in load(OUT / "blind.jsonl")}
    table = defaultdict(lambda: defaultdict(list))
    for q in questions():
        if name(q) in answers:
            column = {True: "heard when there", False: "heard when not there", None: "said yes"}[q["there"]]
            table[q["sound"]][column].append(answers[name(q)])
    return {s: {c: (sum(v), len(v)) for c, v in columns.items()} for s, columns in table.items()}

class BlindListen(SecondListen):
    data, save = staticmethod(page_data), staticmethod(save_answer)

    @staticmethod
    def clip(n):
        asked = questions()
        return open(asked[n]["wav"], "rb").read() if n < len(asked) else None

if __name__ == "__main__":
    if done := results():
        print(json.dumps(done, indent=1))
    print(f"Open http://127.0.0.1:{PORT}  (press Control-C to stop)")
    ThreadingHTTPServer(("127.0.0.1", PORT), BlindListen).serve_forever()
