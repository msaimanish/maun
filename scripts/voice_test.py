"""Test 1: does Betaal sound good, and how long does a line take?
Run: python scripts/voice_test.py   Then open out/voice_test/listen.html"""
import html
from _sarvam import ROOT, SarvamError, need, speak

OUT = ROOT / "out" / "voice_test"
BETAAL = ["mukul_hi_suspense", "shubh_hi_stories_mixed", "ratan_hi_latenight"]
LINES = {
    "whisper": "<whisper>राजा... तुम्हारे पीछे कौन है?",
    "laugh": "<happy>तुम बोल पड़े! [LAUGH]",
    "shout": "<shout>जवाब दो, विक्रम!",
    "attack": "<angry>पहले तुमने कहा कि शरीर कुछ नहीं होता। अब तुम राख से प्रेम को इनाम दे रहे हो?",
}

def main():
    model = need("TTS_MODEL")
    OUT.mkdir(parents=True, exist_ok=True)
    rows, times = [], []
    for voice in BETAAL:
        for name, text in LINES.items():
            try:
                audio, secs, warnings = speak(text, voice, model)
            except SarvamError as e:
                print(f"{voice} {name}: {e}")
                if e.status == 422:
                    raise SystemExit("The new voice model isn't enabled for your account. Ask Sarvam on Discord.")
                if e.status in (401, 403):
                    raise SystemExit("Sarvam didn't accept your API key. Check SARVAM_API_KEY in .env.local.")
                continue
            file = f"{voice}_{name}.wav"
            (OUT / file).write_bytes(audio)
            times.append(secs)
            print(f"{voice:26} {name:8} {secs:5.1f}s {' '.join(map(str, warnings))}")
            rows.append(f"<tr><td>{voice}<td>{name}<td>{secs:.1f}s<td><audio controls src='{file}'></audio>"
                        f"<td>{html.escape(text)}</tr>")
    (OUT / "listen.html").write_text("<meta charset=utf-8><table cellpadding=8>" + "".join(rows) + "</table>", "utf-8")
    if times:
        times.sort()
        print(f"\nTypical wait {times[len(times)//2]:.1f}s, slowest {times[-1]:.1f}s, from {len(times)} lines")
        print(f"Now listen: {OUT / 'listen.html'}")

if __name__ == "__main__":
    main()
