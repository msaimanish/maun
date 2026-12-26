import type { MicVAD } from "@ricky0123/vad-web";
import type { Answer, Riddle } from "../lib/beliefs";
import { EarlyClips } from "../lib/early";
import type { Language } from "../lib/story";
import { toWav } from "../lib/wav";

const LONGEST = 28 * 16000; // Saaras takes at most 30 seconds
/** How long to wait for our own server, in milliseconds. Most replies take a few seconds. */
const HEARING = 12_000, WEIGHING = 25_000;

/** Clips are samples from -1 to 1, at 16,000 a second. */
type Listener = {
  /** Something that may be a voice has started. */
  onStart(): void;
  /** What they've said so far, while they're still talking. */
  onEarly?(samples: Float32Array): void;
  /** They've stopped. The clip is null if it was too short to be speech. */
  onEnd(samples: Float32Array | null): void;
};

/** Finds clips with a voice in them, inside the browser. Nothing else ever leaves the player's computer. */
export class Mic {
  private detector: MicVAD | null = null;
  private closed = false;

  private constructor(private stream: MediaStream) {}

  /** Asks for the microphone. Returns null if the player says no or there isn't one. */
  static async open(): Promise<Mic | null> {
    try {
      return new Mic(await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      }));
    } catch {
      return null;
    }
  }

  /** Tells you if the microphone is unplugged or switched off during the game. */
  onLost(lost: () => void) {
    this.stream.getAudioTracks().forEach(t => t.addEventListener("ended", lost));
  }

  /** Loads the detector and starts listening. Throws if it can't load. */
  async listen({ onStart, onEarly, onEnd }: Listener) {
    const { MicVAD } = await import("@ricky0123/vad-web");
    const early = new EarlyClips();
    const detector = await MicVAD.new({
      model: "v5",
      minSpeechMs: 250,
      redemptionMs: 600,
      baseAssetPath: "/vad/",
      onnxWASMBasePath: "/vad/",
      getStream: async () => this.stream,
      // Pausing hands over an unfinished clip. By default it also turns the microphone off, so keep that on.
      submitUserSpeechOnPause: true,
      pauseStream: async () => {},
      resumeStream: async () => this.stream,
      onFrameProcessed: (_, frame) => {
        const clip = early.add(frame);
        if (clip) onEarly?.(clip);
      },
      onSpeechStart: () => {
        early.start();
        onStart();
      },
      onSpeechRealStart: () => early.confirm(),
      onSpeechEnd: samples => {
        early.stop();
        if (!this.closed) onEnd(samples.slice(0, LONGEST));
      },
      onVADMisfire: () => {
        early.stop();
        onEnd(null);
      },
    });
    if (this.closed) await detector.destroy();
    else this.detector = detector;
  }

  /** Hands over what the player has said so far, without waiting for them to stop. */
  async cut() {
    await this.detector?.pause();
    if (!this.closed) await this.detector?.start();
  }

  close() {
    this.closed = true;
    void this.detector?.destroy();
    this.stream.getTracks().forEach(t => t.stop());
  }
}

/** Asks whether a clip has the player's words in it. Any trouble counts as silence, and says it failed. */
export async function listenFor(
  samples: Float32Array, recentLines: string[], playId: string, language: Language = "hi",
): Promise<{ spoke: boolean; text: string; echo?: boolean; failed?: boolean }> {
  const form = new FormData();
  form.set("audio", toWav(samples), "speech.wav");
  form.set("playId", playId);
  form.set("recent", JSON.stringify(recentLines));
  form.set("language", language);
  try {
    const reply = await fetch("/api/listen", { method: "POST", body: form, signal: AbortSignal.timeout(HEARING) });
    if (reply.ok) return await reply.json();
  } catch {}
  return { spoke: false, text: "", failed: true };
}

/** Asks what the player's answer means. Any trouble counts as a good answer, because it isn't their fault. */
export async function readAnswer(said: Float32Array | string, riddle: Riddle, playId: string, accusation = ""): Promise<Answer> {
  const form = new FormData();
  if (typeof said === "string") form.set("text", said);
  else form.set("audio", toWav(said), "speech.wav");
  form.set("riddle", riddle);
  form.set("accusation", accusation);
  form.set("playId", playId);
  try {
    const reply = await fetch("/api/answer", { method: "POST", body: form, signal: AbortSignal.timeout(WEIGHING) });
    if (reply.ok) return await reply.json();
  } catch {}
  return { ok: true, belief: null, english: "" };
}
