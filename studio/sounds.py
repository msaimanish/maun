"""Listens to clips on this Mac: YAMNet for laughs, cries, sighs and coughs, plain maths for whispers.
Also matches loudness and makes the MP3s."""
import pathlib
import subprocess
import tempfile
import wave
import lameenc
import numpy as np

MODEL = pathlib.Path(__file__).resolve().parent / "yamnet.tflite"
MODEL_URL = "https://storage.googleapis.com/mediapipe-models/audio_classifier/yamnet/float32/1/yamnet.tflite"
_classifier = None

def read_wav(path):
    """Mono samples from -1 to 1, and the sample rate."""
    with wave.open(str(path)) as w:
        data = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
        return data.reshape(-1, w.getnchannels()).mean(axis=1), w.getframerate()

def _loud_frames(samples, rate, seconds=0.04):
    """Short overlapping pieces of the clip, leaving out the pauses."""
    n = int(seconds * rate)
    frames = np.array([samples[i:i + n] for i in range(0, len(samples) - n, n // 2)])
    if not len(frames):
        return frames
    loudness = np.sqrt((frames ** 2).mean(axis=1))
    return frames[(loudness > 0.15 * loudness.max()) & (loudness > 0)]

def voiced_share(samples, rate):
    """How much of the speech uses the vocal cords. A true whisper uses them hardly at all."""
    frames = _loud_frames(samples, rate)
    if not len(frames):
        return 0.0
    voiced = 0
    for f in frames:
        f = f - f.mean()
        repeat = np.correlate(f, f, "full")[len(f) - 1:]
        voiced += repeat[rate // 400:rate // 65].max() > 0.45 * repeat[0]
    return float(voiced / len(frames))

def level(samples, rate, target=0.1, peak=0.9):
    """The same loudness for every clip, ignoring pauses and never clipping."""
    frames = _loud_frames(samples, rate)
    if not len(frames):
        return samples
    gain = target / np.sqrt((frames ** 2).mean())
    return samples * min(gain, peak / np.abs(samples).max())

def to_mp3(samples, rate):
    encoder = lameenc.Encoder()
    encoder.set_bit_rate(96)
    encoder.set_in_sample_rate(rate)
    encoder.set_channels(1)
    encoder.set_quality(2)
    encoder.silence()
    return bytes(encoder.encode((samples * 32767).astype(np.int16).tobytes()) + encoder.flush())

def sound_scores(wav_path):
    """The highest score each sound reaches anywhere in the clip."""
    global _classifier
    from mediapipe.tasks.python import BaseOptions, audio
    from mediapipe.tasks.python.components.containers import AudioData
    if _classifier is None:
        _classifier = audio.AudioClassifier.create_from_options(audio.AudioClassifierOptions(
            base_options=BaseOptions(model_asset_path=str(MODEL)), max_results=-1))
    with tempfile.TemporaryDirectory() as tmp:
        clip = pathlib.Path(tmp) / "16k.wav"
        subprocess.run(["afconvert", "-f", "WAVE", "-d", "LEI16@16000", "-c", "1", str(wav_path), str(clip)], check=True)
        samples, rate = read_wav(clip)
    best = {"No voicing": 1 - voiced_share(*read_wav(wav_path))}
    for window in _classifier.classify(AudioData.create_from_array(samples, rate)):
        for c in window.classifications[0].categories:
            best[c.category_name] = max(best.get(c.category_name, 0.0), float(c.score))
    return best
