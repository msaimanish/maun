"""Tests for picking Betaal's best line. They never call Sarvam."""
import json
import pytest
import attack_writer
from attack_writer import CHECKS, best_line, questions, usable, write_attack

GOOD = {"emotion": "angry", "hi": "पहले तुमने कहा शरीर कुछ नहीं। अब राख से प्रेम?", "en": "First the body was nothing. Now you love ashes?"}

def scores(*per_line):
    return {f"{check}_{i}": s for i, s in enumerate(per_line, 1) for check in CHECKS}

def test_only_lines_the_voice_can_perform_are_usable():
    assert usable(GOOD)
    for bad in ({"emotion": "lust"}, {"hi": "pehle tumne kaha"}, {"hi": "[LAUGH] " + GOOD["hi"]},
                {"hi": "राजा " * 60}, {"hi": "क्या?"}, {"en": ""}):
        assert not usable({**GOOD, **bad})

def test_every_line_gets_every_check():
    assert len(questions(4)) == 4 * len(CHECKS)

def test_the_best_line_wins():
    other = {**GOOD, "en": "second"}
    assert best_line([GOOD, other], scores(0.6, 0.9)) == (other, 0.9)

def test_one_failed_check_sinks_a_line():
    s = scores(0.9, 0.7)
    s[f"{list(CHECKS)[0]}_1"] = 0.1
    other = {**GOOD, "en": "second"}
    assert best_line([GOOD, other], s) == (other, 0.7)

def test_no_line_is_better_than_an_unfair_one():
    assert best_line([GOOD], scores(0.49)) is None
    assert best_line([{**GOOD, "emotion": "lust"}], scores(0.9)) is None
    assert best_line([], {}) is None

def test_the_king_is_not_addressed_as_a_woman():
    assert not usable({**GOOD, "hi": "तुम पहले कह रहे थे कि शादी शारीरिक है, अब ढूंढती हो आत्मा।"})
    assert not usable({**GOOD, "hi": "अब तुम राख से प्रेम कर रही हो?"})
    assert usable({**GOOD, "hi": "अब तुम राख से प्रेम कर रहे हो? वह तो रोती होगी।"})

def fake_sarvam(monkeypatch, replies):
    calls = iter(replies)
    def ask(*_, **__):
        reply = next(calls)
        if isinstance(reply, Exception):
            raise reply
        return reply, 0.1
    monkeypatch.setattr(attack_writer, "ask_json", ask)
    monkeypatch.setattr(attack_writer, "judge", lambda e, n, lines: (scores(*[0.9] * len(lines)), 0.1))

CUT_OFF = json.JSONDecodeError("Unterminated string", "", 0)

def test_a_cut_off_reply_is_tried_once_more(monkeypatch):
    fake_sarvam(monkeypatch, [CUT_OFF, {"clash": "x", "lines": [GOOD]}])
    assert write_attack("a", "b")[0] == (GOOD, 0.9)

def test_two_cut_off_replies_give_up(monkeypatch):
    fake_sarvam(monkeypatch, [CUT_OFF, CUT_OFF])
    with pytest.raises(json.JSONDecodeError):
        write_attack("a", "b")
