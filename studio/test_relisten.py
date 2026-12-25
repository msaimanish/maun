import json
import pytest
import matrix
import rate
import relisten
from relisten import page_data, questions, save_answer
from summary import heard_agreement

CLIPS = matrix.plan(json.loads((matrix.STORY / "matrix.json").read_text("utf-8")))

@pytest.fixture
def out(tmp_path, monkeypatch):
    for module in (matrix, rate, relisten):
        monkeypatch.setattr(module, "OUT", tmp_path)
    for clip in CLIPS:
        matrix.save({**clip, "problems": ["missing_LAUGH"] if clip["tag"] == "LAUGH" else [], "request_id": "req-1"})
    for n, feeling in ((0, 5), (1, 3), (2, 1)):
        rate.save_rating({"n": n, "feeling": feeling})
    return tmp_path

def test_he_is_asked_about_every_sound_and_every_low_rating(out):
    asked = questions()
    assert sum(q["kind"] == "sound" for q in asked) == 40  # laugh, cry, sigh, cough and whisper, 8 of each
    assert [q["clip"]["tag"] for q in asked if q["kind"] == "note"] == [c["tag"] for c in rate.ballot()[1:3]]

def test_the_page_hides_the_voice_and_the_checks(out):
    page = json.dumps(page_data(), ensure_ascii=False)
    for secret in ("missing", "mukul", "simran", "rustom", "ishita", "req-1", "[LAUGH]", "<"):
        assert secret not in page, secret

def test_answers_are_kept_and_can_change(out):
    n = next(i for i, q in enumerate(questions()) if q["kind"] == "sound")
    save_answer({"n": n, "answer": "yes"})
    save_answer({"n": n, "answer": "no"})
    save_answer({"n": len(questions()) - 1, "answer": "  too cheerful "})
    assert (page_data()[n]["answer"], page_data()[-1]["answer"]) == ("no", "too cheerful")

@pytest.mark.parametrize("bad", [{"n": 99}, {"n": -1}, {"n": None}, {"answer": "maybe"}, {"answer": None}, {"answer": ""}])
def test_odd_answers_are_refused(out, bad):
    with pytest.raises(ValueError):
        save_answer({"n": 0, "answer": "yes", **bad})
    assert not (out / "heard.jsonl").exists()

def test_the_sound_checker_is_compared_with_what_he_heard(out):
    clips = list(matrix.latest().values())
    laugh, sigh = (next(c for c in clips if c["tag"] == t) for t in ("LAUGH", "SIGH"))
    rows = [{**laugh, "kind": "sound", "answer": "yes"}, {**sigh, "kind": "sound", "answer": "yes"},
            {**sigh, "kind": "note", "answer": "flat"}]
    assert heard_agreement(clips, rows) == {"LAUGH": {"clips": 1, "he heard it": 1, "checker heard it": 0, "agreed": 0},
                                            "SIGH": {"clips": 1, "he heard it": 1, "checker heard it": 1, "agreed": 1}}
