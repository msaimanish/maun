import numpy as np
from sounds import level, to_mp3, voiced_share

RATE = 22050
T = np.arange(RATE) / RATE
HUM = (0.3 * np.sin(2 * np.pi * 120 * T)).astype(np.float32)
HISS = (0.1 * np.random.default_rng(1).standard_normal(RATE)).astype(np.float32)

def test_a_hum_is_voiced_and_a_hiss_is_not():
    assert voiced_share(HUM, RATE) > 0.9
    assert voiced_share(HISS, RATE) < 0.1
    assert voiced_share(np.zeros(RATE, np.float32), RATE) == 0

def test_quiet_and_loud_clips_end_up_equally_loud():
    rms = lambda x: np.sqrt((x ** 2).mean())
    assert abs(rms(level(HUM * 0.1, RATE)) / rms(level(HUM * 3, RATE)) - 1) < 0.01

def test_pauses_do_not_make_a_clip_louder():
    padded = np.concatenate([HUM, np.zeros(RATE * 3, np.float32)])
    assert abs(np.abs(level(padded, RATE)).max() / np.abs(level(HUM, RATE)).max() - 1) < 0.05

def test_nothing_clips():
    spiky = HISS * 0.01
    spiky[100] = 0.9
    assert np.abs(level(spiky, RATE)).max() <= 0.9

def test_mp3_is_made():
    assert len(to_mp3(HUM, RATE)) > 1000
