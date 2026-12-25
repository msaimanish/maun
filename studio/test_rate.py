import json
import pytest
import matrix
import rate
from rate import ballot, page_data, save_rating

CLIPS = matrix.plan(json.loads((matrix.STORY / "matrix.json").read_text("utf-8")))

@pytest.fixture
def out(tmp_path, monkeypatch):
    monkeypatch.setattr(matrix, "OUT", tmp_path)
    monkeypatch.setattr(rate, "OUT", tmp_path)
    for clip in CLIPS:
        matrix.save({**clip, "problems": ["missing_LAUGH"], "heard": "कुछ", "request_id": "req-1"})
    return tmp_path

def test_he_rates_the_first_take_of_every_combination(out):
    clips = ballot()
    assert len(clips) == 88
    assert len({(c["tag"], c["lang"], c["voice"]) for c in clips}) == 88
    assert {c["take"] for c in clips} == {1}  # never the best of three, which would flatter the voice

def test_the_order_is_mixed_but_stays_the_same(out):
    assert ballot() == ballot()
    assert [c["tag"] for c in ballot()[:11]] != [c["tag"] for c in CLIPS[:11]]

def test_the_page_never_gives_away_the_tag_the_voice_or_the_checks(out):
    page = json.dumps(page_data(), ensure_ascii=False)
    for secret in ("<", "[LAUGH]", "missing", "mukul", "simran", "rustom", "ishita", "tag", "req-1"):
        assert secret not in page, secret

def test_a_rating_is_kept_with_the_clip_it_belongs_to(out):
    save_rating({"n": 3, "feeling": 4})
    row = json.loads((out / "ratings.jsonl").read_text("utf-8"))
    assert (row["feeling"], matrix.key(row)) == (4, matrix.key(ballot()[3]))
    assert [c["feeling"] for c in page_data()][:5] == [None, None, None, 4, None]

def test_changing_his_mind_replaces_the_rating(out):
    save_rating({"n": 3, "feeling": 4})
    save_rating({"n": 3, "feeling": 2})
    assert page_data()[3]["feeling"] == 2

def test_missing_clips_do_not_shift_the_others(out):
    whole = ballot()
    rows = [r for r in matrix.latest().values() if matrix.key(r) != matrix.key(whole[0])]
    (out / "matrix.jsonl").write_text("".join(json.dumps(r) + "\n" for r in rows), "utf-8")
    assert ballot()[0]["take"] == 2  # the next take stands in
    assert ballot()[1:] == whole[1:]

@pytest.mark.parametrize("bad", [{"n": 88}, {"n": -1}, {"n": "0"}, {"feeling": 0}, {"feeling": 6}, {"feeling": None}])
def test_odd_ratings_are_refused(out, bad):
    with pytest.raises(ValueError):
        save_rating({"n": 0, "feeling": 3, **bad})
    assert not (out / "ratings.jsonl").exists()
