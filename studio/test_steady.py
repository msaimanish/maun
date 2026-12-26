import numpy as np
from steady import apart, pitch, variants

RATE = 22050
T = np.arange(RATE) / RATE

def hum(hertz):
    return (0.3 * np.sin(2 * np.pi * hertz * T)).astype(np.float32)

def test_pitch_is_measured_in_hertz():
    assert abs(pitch(hum(120), RATE) - 120) < 2
    assert abs(pitch(hum(240), RATE) - 240) < 4

def test_a_whisper_has_no_pitch():
    hiss = (0.1 * np.random.default_rng(1).standard_normal(RATE)).astype(np.float32)
    assert pitch(hiss, RATE) is None

def test_an_octave_is_twelve_semitones():
    assert round(apart(240, 120), 3) == 12
    assert round(apart(60, 120), 3) == -12

def test_calmer_versions_change_the_feeling_and_never_the_words():
    from checks import strip_tags
    line = "<shout>राजा! सो गए क्या?"
    made = variants(line)
    assert made == ["<angry>राजा! सो गए क्या?", "राजा! सो गए क्या?"]
    assert {strip_tags(m) for m in made} == {strip_tags(line)}
    assert variants("<angry>राजा!") == ["<angry>राजा!", "राजा!"]
