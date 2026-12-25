import type { MicVAD } from "@ricky0123/vad-web";
import { toWav } from "../lib/wav";

const LONGEST = 28 * 16000; // Saaras takes at most 30 seconds

type Listener = {
  onStart(): void;
  /** Samples from -1 to 1, at 16,000 a second. */
  onEnd(samples: Float32Array): void;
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

  /** Loads the detector and starts listening. Throws if it can't load. */
  async listen({ onStart, onEnd }: Listener) {
    const { MicVAD } = await import("@ricky0123/vad-web");
    const detector = await MicVAD.new({
      model: "v5",
      minSpeechMs: 250,
      redemptionMs: 600,
      baseAssetPath: "/vad/",
      onnxWASMBasePath: "/vad/",
      getStream: async () => this.stream,
      onSpeechStart: onStart,
      onSpeechEnd: samples => onEnd(samples.slice(0, LONGEST)),
    });
    if (this.closed) await detector.destroy();
    else this.detector = detector;
  }

  close() {
    this.closed = true;
    void this.detector?.destroy();
    this.stream.getTracks().forEach(t => t.stop());
  }
}

/** Asks whether a clip has the player's words in it. Any trouble counts as silence. */
export async function listenFor(samples: Float32Array, recentLines: string[]): Promise<{ spoke: boolean; text: string }> {
  const form = new FormData();
  form.set("audio", toWav(samples), "speech.wav");
  form.set("playId", ""); // real play IDs come with the limits
  form.set("recent", JSON.stringify(recentLines));
  try {
    const reply = await fetch("/api/listen", { method: "POST", body: form });
    if (reply.ok) return await reply.json();
  } catch {}
  return { spoke: false, text: "" };
}
