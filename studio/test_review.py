import json
import wave
import numpy as np
import pytest
import review
from record import load, to_record

LINE = {"id": "h8", "scene": "heads", "role": "betaal", "text": "<happy>हँस लो [LAUGH]", "en": "Laugh"}

@pytest.fixture
def studio(tmp_path, monkeypatch):
    for name in ("OUT", "AUDIO", "STORY"):
        folder = tmp_path / name
        folder.mkdir()
        monkeypatch.setattr(review, name, folder)
    (review.STORY / "story.json").write_text(json.dumps([LINE]), "utf-8")
    (review.STORY / "english.json").write_text(json.dumps({"h8": "<happy>Go on [LAUGH]"}), "utf-8")
    (review.STORY / "voices.json").write_text('{"betaal": "mukul"}')
    (review.OUT / "takes").mkdir()
    with wave.open(str(review.OUT / "takes" / "h8_1.wav"), "wb") as w:
        w.setparams((1, 2, 22050, 0, "NONE", ""))
        w.writeframes((3000 * np.sin(np.arange(22050) / 30)).astype(np.int16).tobytes())
    take = {"line": "h8", "voice": "mukul", "text": LINE["text"], "take": 1, "problems": ["missing_LAUGH"], "heard": "हँस लो"}
    (review.OUT / "takes.jsonl").write_text(json.dumps(take) + "\n", "utf-8")
    return review

def test_approving_makes_the_game_clip_and_records_the_choice(studio):
    studio.decide({"line": "h8", "take": 1, "action": "approve", "feeling": 4})
    assert (studio.AUDIO / "h8.mp3").stat().st_size > 1000
    row = json.loads((studio.OUT / "reviews.jsonl").read_text())
    assert (row["action"], row["feeling"], row["problems"]) == ("approve", 4, ["missing_LAUGH"])

def test_redo_takes_the_clip_out_of_the_game(studio):
    studio.decide({"line": "h8", "take": 1, "action": "approve", "feeling": 4})
    studio.decide({"line": "h8", "take": 1, "action": "redo", "feeling": 1})
    assert not (studio.AUDIO / "h8.mp3").exists()

def test_automatic_checks_stay_hidden_until_he_decides(studio):
    assert "problems" not in studio.page_data()[0]["takes"][0]
    studio.decide({"line": "h8", "take": 1, "action": "approve", "feeling": 4})
    assert studio.page_data()[0]["takes"][0]["problems"] == ["missing_LAUGH"]

@pytest.mark.parametrize("bad", [{"take": 2}, {"line": "../x"}, {"action": "delete"}, {"feeling": 9}, {"feeling": None}])
def test_odd_requests_are_refused(studio, bad):
    with pytest.raises(ValueError):
        studio.decide({"line": "h8", "take": 1, "action": "approve", "feeling": 4, **bad})
    assert not list(studio.AUDIO.iterdir())

def test_redo_on_any_take_rejects_them_all(studio):
    takes = studio.OUT / "takes.jsonl"
    first = json.loads(takes.read_text("utf-8"))
    takes.write_text("".join(json.dumps({**first, "take": n, "problems": []}) + "\n" for n in (1, 2, 3)), "utf-8")
    studio.decide({"line": "h8", "take": 1, "action": "redo", "feeling": 1})
    lines = to_record([LINE], {"betaal": "mukul"}, load(takes), load(studio.OUT / "reviews.jsonl"))
    assert lines == [LINE]

def test_telugu_lines_are_their_own_group_with_the_english_beneath(studio):
    telugu, takes = "<happy>నవ్వు [LAUGH]", studio.OUT / "takes.jsonl"
    (studio.STORY / "telugu.json").write_text(json.dumps({"h8": telugu}), "utf-8")
    row = {**json.loads(takes.read_text("utf-8")), "line": "te_h8", "text": telugu, "heard": "నవ్వు"}
    with takes.open("a", encoding="utf-8") as f:
        f.write(json.dumps(row) + "\n")
    (studio.OUT / "takes" / "te_h8_1.wav").write_bytes((studio.OUT / "takes" / "h8_1.wav").read_bytes())
    assert [(r["id"], r["language"]) for r in studio.page_data()] == [("h8", "Hindi"), ("te_h8", "Telugu")]
    assert (studio.page_data()[1]["text"], studio.page_data()[1]["en"]) == (telugu, "Laugh")
    studio.decide({"line": "te_h8", "take": 1, "action": "approve", "feeling": 5})
    assert (studio.AUDIO / "te_h8.mp3").exists() and not (studio.AUDIO / "h8.mp3").exists()
    assert studio.page_data()[0]["last"] is None
