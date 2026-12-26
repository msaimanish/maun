"""Measures the harder voice test. It makes no calls. python studio/measure.py
Does a whisper last? Does a shout? How much do ten readings of one line differ? Does a question rise at the end?"""
from statistics import mean, median
import numpy as np
import edge
from checks import MIN_WHISPER, SOUND_CLASSES
from sounds import _loud_frames, read_wav, voiced_share
from steady import apart, pitch

def parts(samples, count):
    """Cuts a clip into equal pieces, ignoring silence at either end."""
    loud = np.flatnonzero(np.abs(samples) > 0.1 * np.abs(samples).max())
    return np.array_split(samples[loud[0]:loud[-1] + 1], count)

def loudness(samples, rate):
    """In decibels, leaving out the pauses."""
    return float(20 * np.log10(np.sqrt((_loud_frames(samples, rate) ** 2).mean())))

def whisper_by_part(samples, rate, count=4):
    """How little each part uses the vocal cords. A real whisper scores over MIN_WHISPER."""
    return [round(1 - voiced_share(p, rate), 2) for p in parts(samples, count)]

def pitch_by_part(samples, rate, usual, count=4):
    """Each part's distance from the voice's usual pitch, in semitones."""
    heights = [pitch(p, rate) for p in parts(samples, count)]
    return [None if h is None else round(float(apart(h, usual)), 1) for h in heights]

def ending(samples, rate):
    """How far the pitch moves from the middle of the line to its last sound, in semitones."""
    spoken = parts(samples, 1)[0]
    last, before = spoken[-int(0.3 * rate):], spoken[-int(0.9 * rate):-int(0.3 * rate)]
    end, start = pitch(last, rate), pitch(before, rate)
    return None if end is None or start is None else round(float(apart(end, start)), 1)

def spread(values):
    """The typical value, and how far apart the lowest and highest are."""
    return {"typical": round(median(values), 2), "lowest": round(min(values), 2), "highest": round(max(values), 2)}

def false_sounds(rows, enough=0.10):
    """Clips with no tag where the checker thinks it hears the sound anyway."""
    names = {f"no_{s.lower()}": s for s in edge.SOUNDS}
    found = {}
    for r in rows:
        sound = names[r["id"]]
        limit = MIN_WHISPER if sound == "whisper" else enough
        hits, total = found.get(sound, (0, 0))
        found[sound] = (hits + (max(r["sounds"].get(c, 0) for c in SOUND_CLASSES[sound]) >= limit), total + 1)
    return found

def main():
    rows = list(edge.latest().values())
    of = lambda *ids: [(r, *read_wav(edge.wav_path(r))) for r in rows if r["id"] in ids]
    usual = {r["voice"]: pitch(s, rate) for r, s, rate in of("full_length") if r["take"] == 1}
    print("Usual pitch:", {v: round(h) for v, h in usual.items()})
    print(f"\nWhisper, in quarters of the clip (a real whisper is over {MIN_WHISPER})")
    for r, s, rate in of("whisper_once", "whisper_each"):
        print(f"  {r['id']:14} {r['voice'][:6]} {r['take']}  {whisper_by_part(s, rate)}")
    print("\nShout, in quarters: semitones above the usual pitch")
    for r, s, rate in of("shout_once", "shout_each"):
        print(f"  {r['id']:14} {r['voice'][:6]} {r['take']}  {pitch_by_part(s, rate, usual[r['voice']])}")
    print("\nTen readings of one line")
    for name in ("same_hi", "same_en"):
        clips = [(s, rate) for _, s, rate in of(name)]
        print(f"  {name}: seconds {spread([len(parts(s, 1)[0]) / rate for s, rate in clips])}")
        print(f"           hertz   {spread([pitch(s, rate) for s, rate in clips])}")
        print(f"           decibels {spread([loudness(s, rate) for s, rate in clips])}")
        print(f"           different sound files: {len({s.tobytes() for s, _ in clips})}")
    print("\nThe end of the line, in semitones above the middle")
    for r, s, rate in of("question", "statement"):
        print(f"  {r['id']:10} {r['voice'][:6]}  {ending(s, rate)}")
    print("\nSounds the checker heard in clips that have none:", false_sounds([r for r in rows if r["group"] == "empty"]))
    print("Longest clips, in seconds of speech:", {r["voice"][:6]: round(len(s) / rate, 1) for r, s, rate in of("full_length")})
    waits = [r["seconds"] for r in rows if r["seconds"]]
    print(f"Waits: {median(waits):.1f} s typical, {max(waits):.1f} s longest, {mean(waits):.1f} s on average")

if __name__ == "__main__":
    main()
