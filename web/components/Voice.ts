import { place } from "../lib/place";
import { lineById, plain } from "../lib/story";
import type { Player } from "../lib/tale";

/** Plays Betaal's voice around the player's head. Create it inside a tap, because phones require one. */
export class Voice implements Player {
  private context = new AudioContext();
  private clips = new Map<string, Promise<AudioBuffer | null>>();
  private spoken: { text: string; ended: number }[] = []; // ended is Infinity while it plays
  private end = () => {};

  constructor() {
    void this.context.resume();
  }

  prepare(lineId: string) {
    if (!this.clips.has(lineId)) this.clips.set(lineId, this.load(`/audio/${lineId}.mp3`));
  }

  async play(lineId: string, pos?: string): Promise<void> {
    const line = lineById(lineId);
    this.prepare(lineId);
    await this.start(this.clips.get(lineId)!, pos ?? line.pos, plain(line.text));
  }

  async playData(base64Mp3: string, pos: string, text = ""): Promise<void> {
    const bytes = Uint8Array.from(atob(base64Mp3), c => c.charCodeAt(0));
    await this.start(this.context.decodeAudioData(bytes.buffer).catch(() => null), pos, text);
  }

  stop() {
    this.end();
  }

  close() {
    this.stop();
    void this.context.close();
  }

  /** What he said lately, so his own voice in the microphone isn't mistaken for the player's. */
  recentLines(seconds: number): string[] {
    const since = performance.now() - seconds * 1000;
    return this.spoken.filter(s => s.ended >= since).map(s => s.text);
  }

  private async load(url: string): Promise<AudioBuffer | null> {
    try {
      const reply = await fetch(url);
      return reply.ok ? await this.context.decodeAudioData(await reply.arrayBuffer()) : null;
    } catch {
      return null;
    }
  }

  private start(clip: Promise<AudioBuffer | null>, pos: string, text: string): Promise<void> {
    this.stop();
    return new Promise(resolve => {
      const entry = { text, ended: Infinity };
      let source: AudioBufferSourceNode | undefined;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let over = false;
      const end = (this.end = () => {
        if (over) return;
        over = true;
        clearTimeout(timer);
        source?.stop();
        entry.ended = performance.now();
        resolve();
      });

      void clip.then(buffer => {
        if (over) return;
        if (!buffer) {
          // A missing clip must never stop the story, so leave the words up long enough to read.
          timer = setTimeout(end, 1500 + text.length * 60);
          return;
        }
        this.spoken = [...this.spoken.slice(-9), entry];
        const [x, y, z] = place(pos);
        const panner = new PannerNode(this.context, { panningModel: "HRTF", positionX: x, positionY: y, positionZ: z });
        source = new AudioBufferSourceNode(this.context, { buffer });
        source.connect(panner).connect(this.context.destination);
        source.onended = end;
        source.start();
      });
    });
  }
}
