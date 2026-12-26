import numpy as np
from measure import ending, false_sounds, parts, pitch_by_part, spread, whisper_by_part

RATE = 16000
def tone(hertz, seconds=1.0):
    t = np.arange(int(seconds * RATE)) / RATE
    return sum(0.3 / n * np.sin(2 * np.pi * hertz * n * t) for n in (1, 2, 3))

def test_a_whisper_that_fades_into_speech_shows_up():
    hiss = np.random.default_rng(1).normal(0, 0.2, 2 * RATE)
    first, second, third, last = whisper_by_part(np.concatenate([hiss, tone(120, 2)]), RATE)
    assert min(first, second) > 0.8 and max(third, last) < 0.1

def test_pitch_is_measured_against_the_usual_one():
    low, high = pitch_by_part(np.concatenate([tone(120), tone(240)]), RATE, 120, 2)
    assert abs(low) < 0.5 and abs(high - 12) < 0.5

def test_a_question_rises_and_a_statement_falls():
    assert ending(np.concatenate([tone(120), tone(160, 0.3)]), RATE) > 3
    assert ending(np.concatenate([tone(120), tone(90, 0.3)]), RATE) < -3

def test_silence_at_the_ends_is_not_counted():
    quiet = np.zeros(RATE)
    assert abs(len(parts(np.concatenate([quiet, tone(120), quiet]), 1)[0]) - RATE) < 200

def test_spread_and_false_sounds():
    assert spread([1, 2, 4]) == {"typical": 2, "lowest": 1, "highest": 4}
    rows = [{"id": "no_laugh", "sounds": {"Giggle": 0.3}}, {"id": "no_laugh", "sounds": {}}, {"id": "no_whisper", "sounds": {"No voicing": 0.4}}]
    assert false_sounds(rows) == {"LAUGH": (1, 2), "whisper": (0, 1)}
