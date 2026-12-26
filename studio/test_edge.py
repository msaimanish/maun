import io
import json
import wave
import pytest
import edge
from record import SarvamError, Take

EDGE, MATRIX = (json.loads((edge.STORY / f"{n}.json").read_text("utf-8")) for n in ("edge", "matrix"))
CLIPS = edge.plan(EDGE, MATRIX)

def sound(seconds=1.0, rate=8000):
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(rate)
        w.writeframes(b"\0\0" * int(seconds * rate))
    return buffer.getvalue()

@pytest.fixture
def out(tmp_path, monkeypatch):
    monkeypatch.setattr(edge, "OUT", tmp_path)
    monkeypatch.setenv("TTS_MODEL", "secret-id")
    monkeypatch.setattr(edge, "sound_scores", lambda _: {})
    return tmp_path

def test_every_clip_is_different_and_fits_in_one_request():
    assert len(CLIPS) == 152
    assert len({edge.wav_path(c) for c in CLIPS}) == 152
    assert max(len(c["text"]) for c in CLIPS) <= 500

def test_empty_clips_use_the_same_words_with_no_tag():
    empty = [c for c in CLIPS if c["group"] == "empty"]
    assert len(empty) == 40
    assert not any("[" in c["text"] or "<" in c["text"] for c in empty)
    assert "Oh! That is wonderful!" in {c["text"] for c in empty}

def test_a_number_may_be_written_in_digits_or_words():
    must = [["15", "fifteen"], ["1249.50", "one thousand two hundred forty nine"]]
    assert edge.missing(must, "Fifteen for ₹1,249.50.") == []
    assert edge.missing(must, "It was 15 for 1,294.") == ["1249.50"]

def test_long_clips_are_cut_before_transcribing():
    assert [len(edge.pieces(sound(s))) for s in (1, 28, 40)] == [1, 1, 2]

def test_it_makes_each_clip_once_and_carries_on(out):
    made = []
    perform = lambda text, voice, language: made.append(text) or Take(sound(), 1.0, ["secret-id is new"], "r")
    assert edge.run(CLIPS[:5], {}, perform, lambda _: "कुछ") == 10
    assert edge.run(CLIPS[:6], {}, perform, lambda _: "कुछ") == 2
    assert len(made) == 6
    assert "secret-id" not in (out / "edge.jsonl").read_text("utf-8")

def test_a_refused_line_is_a_result_and_is_not_tried_again(out):
    def refuse(*_):
        raise SarvamError(400, "bad tag")
    edge.run(CLIPS[:1], {}, refuse, None)
    assert [r["problems"] for r in edge.latest().values()] == [["refused"]]
    assert edge.left_to_do(CLIPS[:1]) == []

def test_a_clip_that_was_not_checked_is_never_paid_for_twice(out):
    made = []
    perform = lambda text, voice, language: made.append(text) or Take(sound(), 1.0, [], "r")
    def deaf(_):
        raise SarvamError(500, "down")
    edge.run(CLIPS[:1], {}, perform, deaf)
    edge.run(CLIPS[:1], {}, perform, lambda _: "कुछ")
    assert len(made) == 1 and edge.left_to_do(CLIPS[:1]) == []
