import json
import re
import pytest
import record
from record import STORY, Take, estimate, language_of, record_line, script, to_record

LINE = {"id": "h8", "scene": "heads", "role": "betaal", "text": "<happy>हँस लो [LAUGH]", "en": "Laugh"}
VOICES = {"betaal": "mukul"}

def take(n, problems, **changes):
    return {"line": "h8", "voice": "mukul", "text": LINE["text"], "take": n, "problems": problems, **changes}

def review(n, action):
    return {"line": "h8", "take": n, "action": action}

def needs(takes, reviews=()):
    return bool(to_record([LINE], VOICES, takes, list(reviews)))

def test_a_line_is_recorded_until_clean_or_three_takes():
    assert needs([])
    assert needs([take(1, ["words"])])
    assert not needs([take(1, ["words"]), take(2, [])])
    assert not needs([take(n, ["words"]) for n in (1, 2, 3)])

def test_approved_lines_are_never_recorded_again():
    assert not needs([take(1, ["words"])], [review(1, "approve")])

def test_redo_asks_for_new_takes():
    takes = [take(1, [])]
    assert needs(takes, [review(1, "redo")])
    assert not needs(takes + [take(2, [])], [review(1, "redo")])

def test_a_changed_line_or_voice_is_recorded_again():
    assert needs([take(1, [], text="पुराना")], [review(1, "approve")])
    assert needs([take(1, [], voice="ratan")], [review(1, "approve")])

def test_every_line_has_an_english_twin():
    lines = script(STORY)
    hindi, english = ([l for l in lines if language_of(l["id"]) == code] for code in ("hi", "en"))
    assert [f"en_{l['id']}" for l in hindi] == [l["id"] for l in english]
    assert not any("\u0900" <= c <= "\u097f" for l in english for c in l["text"])
    assert all(l["role"] == e["role"] and l["scene"] == e["scene"] for l, e in zip(hindi, english))

@pytest.mark.skipif(not (STORY / "telugu.json").exists(), reason="the Telugu words aren't written yet")
def test_every_line_has_a_telugu_twin():
    lines = script(STORY)
    hindi, telugu = ([l for l in lines if language_of(l["id"]) == code] for code in ("hi", "te"))
    assert [f"te_{l['id']}" for l in hindi] == [l["id"] for l in telugu]
    assert json.loads((STORY / "telugu.json").read_text("utf-8")).keys() == {l["id"] for l in hindi}
    for line in telugu:
        words = record.strip_tags(line["text"])
        assert re.search("[\u0c00-\u0c7f]", words) and not re.search("[A-Za-z\u0900-\u0963]", words), line["id"]
        assert len(line["text"]) <= 500  # the most the voice accepts

def test_a_line_knows_its_language():
    assert [language_of(i) for i in ("h8", "en_h8", "te_h8", "t1", "word_0")] == ["hi", "en", "te", "hi", "hi"]

def test_estimate_counts_every_possible_take():
    lines, calls, rupees = estimate([LINE])
    assert (lines, calls) == (1, 6)
    assert 0 < rupees < 1

class Fake:
    def __init__(self, heard):
        self.heard, self.performed = list(heard), 0
    def perform(self, text, voice, language):
        self.performed += 1
        self.language = language
        return Take(b"RIFF", 1.5, ["model secret-id is new"], "req-1")
    def transcribe(self, wav, language):
        self.listened_for = language
        reply = self.heard.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply

@pytest.fixture
def out(tmp_path, monkeypatch):
    monkeypatch.setattr(record, "OUT", tmp_path)
    monkeypatch.setenv("TTS_MODEL", "secret-id")
    monkeypatch.setattr(record, "sound_scores", lambda _: {"Laughter": 0.5, "Speech": 0.9})
    return tmp_path

def saved(out):
    return [json.loads(l) for l in (out / "takes.jsonl").read_text("utf-8").splitlines()]

def test_it_stops_at_the_first_clean_take(out):
    fake = Fake(["चाँद", "हँस लो", "हँस लो"])
    record_line(LINE, "mukul", [], fake.perform, fake.transcribe)
    assert fake.performed == 2
    assert [t["problems"] for t in saved(out)] == [["words"], []]
    assert [t["take"] for t in saved(out)] == [1, 2]
    assert (out / "takes" / "h8_2.wav").read_bytes() == b"RIFF"

def test_take_numbers_carry_on_after_a_redo(out):
    fake = Fake(["हँस लो"])
    record_line(LINE, "mukul", [take(1, []), take(2, [])], fake.perform, fake.transcribe)
    assert saved(out)[0]["take"] == 3

def test_only_three_takes_are_paid_for(out):
    fake = Fake(["चाँद"] * 5)
    record_line(LINE, "mukul", [take(1, ["words"])], fake.perform, fake.transcribe, earlier=[["words"]])
    assert fake.performed == 2

def test_a_failed_check_does_not_buy_another_take(out):
    fake = Fake([record.SarvamError(500, "down")])
    record_line(LINE, "mukul", [], fake.perform, fake.transcribe)
    assert fake.performed == 1
    assert saved(out)[0]["problems"] == ["not_checked"]

def test_the_model_id_is_never_written(out):
    fake = Fake(["हँस लो"])
    record_line(LINE, "mukul", [], fake.perform, fake.transcribe)
    assert "secret-id" not in (out / "takes.jsonl").read_text("utf-8")

def test_each_line_is_performed_in_its_own_language(out):
    fake = Fake(["Go on", "हँस लो"])
    record_line({**LINE, "id": "en_h8", "text": "<happy>Go on [LAUGH]"}, "mukul", [], fake.perform, fake.transcribe)
    assert fake.language == "en-IN"
    record_line(LINE, "mukul", [], fake.perform, fake.transcribe)
    assert fake.language == "hi-IN"

def test_telugu_is_performed_and_transcribed_as_telugu(out):
    """Left to guess, the transcriber wrote single Hindi words in English letters, and each cost three takes."""
    fake = Fake(["నవ్వు", "हँस लो"])
    record_line({**LINE, "id": "te_h8", "text": "<happy>నవ్వు [LAUGH]"}, "mukul", [], fake.perform, fake.transcribe)
    assert (fake.language, fake.listened_for, fake.performed) == ("te-IN", "te-IN", 1)
    assert (out / "takes" / "te_h8_1.wav").exists()
    record_line(LINE, "mukul", [], fake.perform, fake.transcribe)
    assert (fake.language, fake.listened_for) == ("hi-IN", "unknown")

@pytest.fixture
def small_story(out, monkeypatch):
    """Two lines in three languages, and no way to make a call."""
    files = {"story": [LINE, {**LINE, "id": "h9", "text": "चलो"}], "voices": VOICES,
             "english": {"h8": "Go on", "h9": "Walk"}, "telugu": {"h8": "<happy>నవ్వు [LAUGH]", "h9": "నడువు"}}
    for name, content in files.items():
        (out / f"{name}.json").write_text(json.dumps(content), "utf-8")
    monkeypatch.setattr(record, "STORY", out)
    for name in ("perform", "transcribe", "post"):
        monkeypatch.setattr(record, name, lambda *_, **__: pytest.fail("made a call"))
    monkeypatch.setattr("builtins.input", lambda _: "no")
    return out

def run(monkeypatch, *words):
    monkeypatch.setattr("sys.argv", ["record.py", *words])
    record.main()

@pytest.mark.parametrize("words, ids", [
    (["--telugu"], ["te_h8", "te_h9"]), (["--english"], ["en_h8", "en_h9"]), (["--all"], ["h8", "h9"]),
    (["--scene", "heads"], ["h8", "h9"]), (["--only", "te_h9"], ["te_h9"])])
def test_a_dry_run_lists_only_that_language_and_makes_no_calls(small_story, monkeypatch, capsys, words, ids):
    run(monkeypatch, *words, "--dry-run")
    said = capsys.readouterr().out
    assert [w for w in said.split() if w.endswith(("h8", "h9"))] == ids
    assert f"{len(ids)} lines, at most {len(ids) * 6} calls" in said
    assert not (small_story / "takes.jsonl").exists()

def test_a_dry_run_leaves_out_approved_telugu_lines(small_story, monkeypatch, capsys):
    row = take(1, [], line="te_h8", text="<happy>నవ్వు [LAUGH]")
    (small_story / "takes.jsonl").write_text(json.dumps(row) + "\n", "utf-8")
    (small_story / "reviews.jsonl").write_text(json.dumps({**review(1, "approve"), "line": "te_h8"}) + "\n", "utf-8")
    run(monkeypatch, "--telugu", "--dry-run")
    assert "1 lines, at most 6 calls" in capsys.readouterr().out

def test_nothing_is_recorded_without_a_yes(small_story, monkeypatch):
    with pytest.raises(SystemExit, match="Nothing recorded"):
        run(monkeypatch, "--telugu")

def test_a_language_with_no_words_yet_says_so(small_story, monkeypatch):
    (small_story / "telugu.json").unlink()
    with pytest.raises(SystemExit, match="telugu.json"):
        run(monkeypatch, "--telugu", "--dry-run")
    run(monkeypatch, "--english", "--dry-run")  # the others still work
