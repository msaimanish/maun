import json
import pytest
import blind

def row(tag, there):
    return {"tag": tag, "text": f"[{tag}] Oh! That is wonderful!" if there else "Oh! That is wonderful!", "take": 1, "lang": "en"}

@pytest.fixture
def quiz(tmp_path, monkeypatch):
    monkeypatch.setattr(blind, "OUT", tmp_path)
    tagged = [{**row("LAUGH", True), "voice": v} for v in "abcd"] + [{**row("happy", True), "voice": "a"}]
    empty = [{**row("x", False), "group": "empty", "id": "no_laugh", "voice": v} for v in "abcd"]
    monkeypatch.setattr(blind.matrix, "latest", lambda: {i: c for i, c in enumerate(tagged)})
    monkeypatch.setattr(blind.edge, "latest", lambda: {i: c for i, c in enumerate(empty)})
    return blind

def test_the_page_never_says_which_clips_are_empty(quiz):
    page = quiz.page_data()
    assert len(page) == 8
    assert {json.dumps(q) for q in page} == {json.dumps(page[0])}  # they all look the same

def test_the_order_is_mixed_but_never_changes(quiz):
    there = [q["there"] for q in quiz.questions()]
    assert there == [q["there"] for q in quiz.questions()] and there != sorted(there) and there != sorted(there, reverse=True)

def test_hits_and_false_alarms_are_counted_apart(quiz):
    for n, q in enumerate(quiz.questions()):
        quiz.save_answer({"n": n, "answer": "yes" if q["there"] or q["clip"]["voice"] == "a" else "no"})
    assert quiz.results() == {"LAUGH": {"heard when there": (4, 4), "heard when not there": (1, 4)}}

def test_odd_answers_are_refused(quiz):
    for bad in ({"n": 99, "answer": "yes"}, {"n": 0, "answer": "maybe"}, {"answer": "yes"}):
        with pytest.raises(ValueError):
            quiz.save_answer(bad)
