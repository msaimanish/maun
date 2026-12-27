import { ember } from "../lib/ember";
import { knock, KNOCKS } from "../lib/knock";
import { afterPause } from "../lib/laugh";
import { music, MUSIC_RATE } from "../lib/music";
import { place } from "../lib/place";
import { CLOSED, isTestClip, lips, type Mouth } from "../lib/lips";
import { gainFor } from "../lib/loudness";
import { clipFor, lineById, saidIn, type Language } from "../lib/story";
import type { Player } from "../lib/tale";
import { forestEcho, toneFix } from "../lib/tone";
import { walkSound } from "../lib/walkSound";

/** How loud the echo is beside his voice. */
const ECHO = 0.16;

/** The music takes a moment to make, so the home screen and every tale share it. */
let made: ReturnType<typeof music> | null = null;
const theMusic = () => (made ??= music(() => new Promise(r => setTimeout(r))));

/** Plays Betaal's voice around the player's head. Create it inside a tap, because phones require one. */
export class Voice implements Player {
  private context = new AudioContext();
  private voices = new GainNode(this.context);
  private forest = new GainNode(this.context);
  private band = new GainNode(this.context);
  private tune: Promise<GainNode> | null = null;
  private tuneOn = false;
  /** Every story line shares one echo, so they all sound like the same place. */
  private echo = new ConvolverNode(this.context, { disableNormalization: true });
  private ear = new AnalyserNode(this.context, { fftSize: 2048, smoothingTimeConstant: 0.3 });
  private heard = new Float32Array(this.ear.frequencyBinCount);
  private moving = false; // his lips follow what is playing now
  private clips = new Map<string, Promise<AudioBuffer | null>>();
  private spoken: { text: string; ended: number }[] = []; // ended is Infinity while it plays
  private end = () => {};
  private steps: GainNode | null = null; // wind and footsteps, always running but usually silent
  private wind: GainNode | null = null; // wind alone, for the home screen
  private snap: AudioBuffer | null = null;

  constructor(private language: Language = "hi") {
    this.voices.connect(this.context.destination);
    this.forest.connect(this.context.destination);
    this.band.connect(this.context.destination);
    const sides = forestEcho(this.context.sampleRate), echo = this.context.createBuffer(2, sides[0].length, this.context.sampleRate);
    sides.forEach((side, i) => echo.copyToChannel(side, i));
    this.echo.buffer = echo;
    this.echo.connect(new GainNode(this.context, { gain: ECHO })).connect(this.voices);
    void this.context.resume();
  }

  /** The player chose another language on the home screen. */
  speakIn(language: Language) {
    if (language === this.language) return;
    this.language = language;
    this.clips.clear();
  }

  prepare(lineId: string) {
    if (this.clips.has(lineId)) return;
    const clip = this.load(clipFor(lineId, this.language));
    this.clips.set(lineId, clip);
    void clip.then(sound => sound || this.clips.get(lineId) !== clip || this.clips.delete(lineId)); // so it can be tried again
  }

  async play(lineId: string, pos?: string): Promise<boolean> {
    const line = lineById(lineId);
    this.prepare(lineId);
    await this.start(this.clips.get(lineId)!, pos ?? line.pos, saidIn(lineId, this.language), { test: isTestClip(lineId) });
    return (await Promise.race([this.clips.get(lineId), null])) instanceof AudioBuffer; // a clip still on its way was never heard
  }

  /** The laugh at the end of a line, without the words before it. */
  async laugh(lineId: string): Promise<void> {
    this.prepare(lineId);
    await this.start(this.clips.get(lineId)!, lineById(lineId).pos, "", { laugh: true });
  }

  async playData(base64Mp3: string, pos: string, text = ""): Promise<void> {
    const bytes = Uint8Array.from(atob(base64Mp3), c => c.charCodeAt(0));
    // The recorded lines were already matched in the studio.
    await this.start(this.context.decodeAudioData(bytes.buffer).catch(() => null), pos, text, { level: true });
  }

  /** How loud he, the forest and the music are, from 0 to 1. */
  setVolume(voices: number, forest: number, tune: number) {
    this.voices.gain.value = voices;
    this.forest.gain.value = forest;
    this.band.gain.value = tune;
  }

  /** The music rises slowly and leaves quickly, so it is gone before a test or an answer. */
  playMusic(on: boolean) {
    if (!on && !this.tune) return;
    this.tuneOn = on;
    this.tune ??= theMusic().then(sides => this.loop(sides, MUSIC_RATE, this.band));
    void this.tune.then(({ gain }) => {
      if (this.context.state === "closed") return;
      gain.cancelScheduledValues(this.context.currentTime);
      gain.setTargetAtTime(this.tuneOn ? 1 : 0, this.context.currentTime, this.tuneOn ? 2.5 : 0.35);
    });
  }

  /** The shape of his mouth right now, from the sound itself. Closed during the listening tests. */
  mouth(): Mouth {
    if (!this.moving || this.context.state !== "running") return CLOSED;
    this.ear.getFloatFrequencyData(this.heard);
    return lips(this.heard, this.context.sampleRate);
  }

  walk(on: boolean) {
    if (!on && !this.steps) return;
    this.steps ??= this.walking();
    this.steps.gain.setTargetAtTime(on ? 1 : 0, this.context.currentTime, 0.4);
  }

  /** Wind with no footsteps, for the home screen. */
  breeze(on: boolean) {
    if (!on && !this.wind) return;
    this.wind ??= this.loop([walkSound(this.context.sampleRate, Math.random, false)], this.context.sampleRate, this.forest);
    this.wind.gain.setTargetAtTime(on ? 1 : 0, this.context.currentTime, on ? 1.2 : 0.4);
  }

  /** A soft snap as the flame moves to another choice. */
  tick() {
    const { sampleRate } = this.context;
    if (!this.snap) {
      const sound = ember(sampleRate);
      this.snap = this.context.createBuffer(1, sound.length, sampleRate);
      this.snap.copyToChannel(sound, 0);
    }
    const source = new AudioBufferSourceNode(this.context, { buffer: this.snap, playbackRate: 0.9 + Math.random() * 0.25 });
    source.connect(this.forest);
    source.start();
  }

  stop() {
    this.end();
  }

  /** Knocks by the left ear and then the right one. It ignores the volume of the forest, or a quiet forest would fail the check. */
  knock() {
    const { sampleRate, currentTime } = this.context, sound = knock(sampleRate), buffer = this.context.createBuffer(1, sound.length, sampleRate);
    buffer.copyToChannel(sound, 0);
    for (const { at, side } of KNOCKS) {
      const source = new AudioBufferSourceNode(this.context, { buffer });
      source.connect(new StereoPannerNode(this.context, { pan: side })).connect(this.context.destination);
      source.start(currentTime + at);
    }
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
    return this.loop([walkSound(this.context.sampleRate)], this.context.sampleRate, this.forest);
  }

  /** Plays a sound round and round, silent until its volume is raised. */
  private loop(sides: Float32Array<ArrayBuffer>[], rate: number, into: GainNode): GainNode {
    const buffer = this.context.createBuffer(sides.length, sides[0].length, rate);
    sides.forEach((side, i) => buffer.copyToChannel(side, i));
    const source = new AudioBufferSourceNode(this.context, { buffer, loop: true });
    const gain = new GainNode(this.context, { gain: 0 });
    source.connect(gain).connect(into);
    source.start();
    return gain;
  }

  private async load(url: string): Promise<AudioBuffer | null> {
    try {
      const reply = await fetch(url, { signal: AbortSignal.timeout(15_000) }); // after that he goes on without it
      return reply.ok ? await this.context.decodeAudioData(await reply.arrayBuffer()) : null;
    } catch {
      if (navigator.onLine) return null;
      await new Promise(r => window.addEventListener("online", r, { once: true }));
      return this.load(url);
    }
  }

  private start(clip: Promise<AudioBuffer | null>, pos: string, text: string, { level = false, test = false, laugh = false } = {}): Promise<void> {
    this.stop();
    return new Promise(resolve => {
      const entry = { text, ended: Infinity };
      let source: AudioBufferSourceNode | undefined;
      let over = false;
      const end = (this.end = () => {
        if (over) return;
        over = true;
        source?.stop();
        this.moving = false;
        entry.ended = performance.now();
        resolve();
      });

      void clip.then(buffer => {
        if (over) return;
        if (!buffer) {
          // A missing clip must never stop the story, so leave the words up long enough to read.
          // Silence plays instead of a timer running, so this waits too when the player pauses him.
          const { sampleRate } = this.context;
          source = new AudioBufferSourceNode(this.context, {
            buffer: new AudioBuffer({ length: Math.ceil((1.5 + text.length * 0.06) * sampleRate), sampleRate }),
          });
          source.connect(this.voices);
          source.onended = end;
          source.start();
          return;
        }
        if (text) this.spoken = [...this.spoken.slice(-9), entry];
        const [x, y, z] = place(pos);
        const panner = new PannerNode(this.context, { panningModel: "HRTF", positionX: x, positionY: y, positionZ: z });
        source = new AudioBufferSourceNode(this.context, { buffer });
        const samples = buffer.getChannelData(0);
        const gain = new GainNode(this.context, { gain: level ? gainFor(samples, buffer.sampleRate) : 1 });
        panner.connect(this.voices);
        source.connect(gain);
        if (test) gain.connect(panner); // exactly as it was made, so the results stay fair
        else {
          const { low, high } = toneFix(samples, buffer.sampleRate);
          const bass = new BiquadFilterNode(this.context, { type: "lowshelf", frequency: 250, gain: low });
          const treble = new BiquadFilterNode(this.context, { type: "highshelf", frequency: 3000, gain: high });
          gain.connect(bass).connect(treble).connect(panner);
          treble.connect(this.echo);
          gain.connect(this.ear);
          this.moving = true;
        }
        source.onended = end;
        source.start(0, laugh ? afterPause(samples, buffer.sampleRate) : 0);
      });
    });
  }
}
