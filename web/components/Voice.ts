import { place } from "../lib/place";
import { gainFor } from "../lib/loudness";
import { lineById, plain } from "../lib/story";
import type { Player } from "../lib/tale";
import { walkSound } from "../lib/walkSound";

/** Plays Betaal's voice around the player's head. Create it inside a tap, because phones require one. */
export class Voice implements Player {
  private context = new AudioContext();
  private voices = new GainNode(this.context);
  private forest = new GainNode(this.context);
  private clips = new Map<string, Promise<AudioBuffer | null>>();
  private spoken: { text: string; ended: number }[] = []; // ended is Infinity while it plays
  private end = () => {};
  private steps: GainNode | null = null; // wind and footsteps, always running but usually silent

  constructor() {
    this.voices.connect(this.context.destination);
    this.forest.connect(this.context.destination);
    void this.context.resume();
  }

  prepare(lineId: string) {
    if (this.clips.has(lineId)) return;
    const clip = this.load(`/audio/${lineId}.mp3`);
    this.clips.set(lineId, clip);
    void clip.then(sound => sound || this.clips.delete(lineId)); // so it can be tried again
  }

  async play(lineId: string, pos?: string): Promise<void> {
    const line = lineById(lineId);
    this.prepare(lineId);
    await this.start(this.clips.get(lineId)!, pos ?? line.pos, plain(line.text));
  }

  async playData(base64Mp3: string, pos: string, text = ""): Promise<void> {
    const bytes = Uint8Array.from(atob(base64Mp3), c => c.charCodeAt(0));
    // The recorded lines were already matched in the studio.
    await this.start(this.context.decodeAudioData(bytes.buffer).catch(() => null), pos, text, true);
  }

  /** How loud he and the forest are, from 0 to 1. */
  setVolume(voices: number, forest: number) {
    this.voices.gain.value = voices;
    this.forest.gain.value = forest;
  }

  walk(on: boolean) {
    if (!on && !this.steps) return;
    this.steps ??= this.walking();
    this.steps.gain.setTargetAtTime(on ? 1 : 0, this.context.currentTime, 0.4);
  }

  stop() {
    this.end();
  }

  pause() {
    void this.context.suspend();
  }

  resume() {
    void this.context.resume();
  }

  close() {
    this.walk(false);
    this.stop();
    void this.context.close();
  }

  /** What he said lately, so his own voice in the microphone isn't mistaken for the player's. */
  recentLines(seconds: number): string[] {
    const since = performance.now() - seconds * 1000;
    return this.spoken.filter(s => s.ended >= since).map(s => s.text);
  }

  private walking(): GainNode {
    const samples = walkSound(this.context.sampleRate);
    const buffer = this.context.createBuffer(1, samples.length, this.context.sampleRate);
    buffer.copyToChannel(samples, 0);
    const source = new AudioBufferSourceNode(this.context, { buffer, loop: true });
    const gain = new GainNode(this.context, { gain: 0 });
    source.connect(gain).connect(this.forest);
    source.start();
    return gain;
  }

  private async load(url: string): Promise<AudioBuffer | null> {
    try {
      const reply = await fetch(url);
      return reply.ok ? await this.context.decodeAudioData(await reply.arrayBuffer()) : null;
    } catch {
      if (navigator.onLine) return null;
      await new Promise(r => window.addEventListener("online", r, { once: true }));
      return this.load(url);
    }
  }

  private start(clip: Promise<AudioBuffer | null>, pos: string, text: string, level = false): Promise<void> {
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
        const gain = new GainNode(this.context, { gain: level ? gainFor(buffer.getChannelData(0), buffer.sampleRate) : 1 });
        source.connect(gain).connect(panner).connect(this.voices);
        source.onended = end;
        source.start();
      });
    });
  }
}
