"""Small helpers shared by the test scripts and the studio. Reads keys from .env.local."""
import base64, json, os, pathlib, re, time
import httpx

ROOT = pathlib.Path(__file__).resolve().parent.parent
for line in (ROOT / ".env.local").read_text().splitlines() if (ROOT / ".env.local").exists() else []:
    if "=" in line and not line.startswith("#"):
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"'))

BASE = os.environ.get("SARVAM_BASE", "https://api.sarvam.ai")

def need(name):
    if not os.environ.get(name):
        raise SystemExit(f"{name} is missing. Copy .env.example to .env.local and fill it in.")
    return os.environ[name]

def hide(text):
    """The model ID is secret, and Sarvam's messages may repeat it."""
    secret = os.environ.get("TTS_MODEL")
    return re.sub(re.escape(secret), "[the performed voice]", text, flags=re.I) if secret else text

class SarvamError(Exception):
    def __init__(self, status, body):
        self.status = status
        super().__init__(f"Sarvam returned {status}: {hide(body)[:300]}")

def post(path, body=None, **form):
    start = time.perf_counter()
    try:
        r = httpx.post(BASE + path, json=body, timeout=90, **form,
                       headers={"api-subscription-key": need("SARVAM_API_KEY")})
    except httpx.HTTPError as e:
        raise SarvamError(0, f"no answer ({type(e).__name__})") from e
    if r.status_code >= 400:
        raise SarvamError(r.status_code, r.text)
    return r.json(), time.perf_counter() - start

def speak(text, speaker, model, language="hi-IN"):
    data, secs = post("/text-to-speech", {"text": text, "language_code": language,
                      "speaker": speaker, "model": model, "output_audio_codec": "wav"})
    return base64.b64decode("".join(data["audios"])), secs, data.get("warnings") or []

def transcribe(wav, mode="transcribe", language="unknown"):
    data, _ = post("/speech-to-text", files={"file": ("take.wav", wav, "audio/wav")},
                   data={"model": "saaras:v4", "mode": mode, "language_code": language})
    return data["transcript"] or ""

def ask_json(system, user, schema, effort="low"):
    data, secs = post("/v1/chat/completions", {
        "model": "sarvam-105b", "temperature": 0.3, "reasoning_effort": effort, "max_tokens": 2000,
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
        "response_format": {"type": "json_schema",
                            "json_schema": {"name": "reply", "schema": schema, "strict": True}}})
    return json.loads(data["choices"][0]["message"]["content"]), secs

def yes(state, question):
    data, secs = post("/v2/systemone", {"model": "sarvam-prism", "state": state,
                      "questions": {"q": {"type": "noul", "instructions": question}}})
    return data["answers"]["q"]["noul"], secs
