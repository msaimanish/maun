import json
import pytest
import matrix
from matrix import estimate, latest, plan, run
from record import SarvamError, Take

DATA = json.loads((matrix.STORY / "matrix.json").read_text("utf-8"))
CLIPS = plan(DATA)

class Fake:
    """Performs and hears every line perfectly, unless told to fail at some calls."""
    def __init__(self, voice_fails=(), check_fails=()):
        self.performed, self.checked = [], 0
        self.voice_fails, self.check_fails = dict(voice_fails), dict(check_fails)
    def perform(self, text, voice, language):
        self.performed.append((text, voice, language))
        if len(self.performed) in self.voice_fails:
            raise SarvamError(self.voice_fails[len(self.performed)], "secret-id is down")
        return Take(b"RIFF", 1.5, ["model secret-id is new"], "req-1")
    def transcribe(self, wav):
        self.checked += 1
        if self.checked in self.check_fails:
            raise SarvamError(self.check_fails[self.checked], "down")
        return "कुछ"

@pytest.fixture
def out(tmp_path, monkeypatch):
    monkeypatch.setattr(matrix, "OUT", tmp_path)
    monkeypatch.setenv("TTS_MODEL", "secret-id")
    monkeypatch.setattr(matrix, "sound_scores", lambda _: {"Laughter": 0.5})
    return tmp_path

def go(fake, calls=None):
    return run(CLIPS, fake.perform, fake.transcribe, calls)

def test_every_tag_voice_and_language_gets_three_takes():
    assert len(CLIPS) == 264
    assert len({(c["tag"], c["lang"], c["voice"], c["take"]) for c in CLIPS}) == 264

def test_the_first_ten_clips_cover_every_voice_in_both_languages():
    assert len({(c["voice"], c["lang"]) for c in CLIPS[:10]}) == 8
    assert len({c["tag"] for c in CLIPS[:10]}) == 10
    assert {c["take"] for c in CLIPS[:88]} == {1}  # a run that stops early still has one of everything

def test_twenty_calls_make_ten_checked_clips_and_no_more(out):
    fake = Fake()
    assert go(fake, calls=20) == 20
    assert (len(fake.performed), fake.checked) == (10, 10)
    assert len(latest()) == 10

def test_it_carries_on_where_it_stopped(out):
    go(Fake(), calls=20)
    again = Fake()
    go(again)
    assert len(again.performed) == 254
    assert go(Fake()) == 0

def test_a_clip_that_missed_its_check_is_checked_later_but_never_paid_for_twice(out):
    go(Fake(check_fails={1: 500}), calls=20)
    assert [r["problems"] for r in latest().values()].count(["not_checked"]) == 1
    again = Fake()
    assert go(again, calls=1) == 1
    assert (len(again.performed), again.checked) == (0, 1)
    assert ["not_checked"] not in [r["problems"] for r in latest().values()]

def test_a_crash_during_the_check_keeps_the_clip(out):
    class Crash(Fake):
        def transcribe(self, wav):
            raise KeyboardInterrupt
    with pytest.raises(KeyboardInterrupt):
        go(Crash())
    assert [r["problems"] for r in latest().values()] == [["not_checked"]]

def test_one_failure_moves_on_but_a_bad_key_or_three_in_a_row_stops(out):
    go(Fake(voice_fails={1: 500}), calls=19)
    assert len(latest()) == 9
    for fails, tried in ({1: 403}, 1), ({1: 500, 2: 500, 3: 500}, 3):
        fake = Fake(voice_fails=fails)
        with pytest.raises(SystemExit):
            go(fake)
        assert len(fake.performed) == tried

def test_each_language_is_asked_for_by_name(out):
    fake = Fake()
    go(fake, calls=20)
    for text, _, language in fake.performed:
        assert language == ("hi-IN" if any("\u0900" <= c <= "\u097f" for c in text) else "en-IN")

def test_the_model_id_is_never_written(out):
    go(Fake(), calls=20)
    assert "secret-id" not in (out / "matrix.jsonl").read_text("utf-8")

def test_the_estimate_matches_the_plan():
    clips, calls, voice, checks = estimate(CLIPS)
    assert (clips, calls) == (264, 528)
    assert 15 < voice < 25 and 1 < checks < 10
