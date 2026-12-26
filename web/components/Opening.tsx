import type { Chapter } from "../lib/chapters";
import type { Mode } from "../lib/game";
import { LANGUAGES, offered } from "../lib/story";
import { Chapters } from "./Chapters";
import { Pick } from "./Settings";

const SPOKEN = offered(process.env.NODE_ENV === "development");

type Props = { onBegin: (mode: Mode) => void; onChapter: (chapter: Chapter) => void; asking: boolean; onSkipMic: () => void };

/** The first screen. Nobody gets stuck on the microphone question: they can always go on without one. */
export function Opening({ onBegin, onChapter, asking, onSkipMic }: Props) {
  return (
    <div className="words opening">
      <h1>Maun</h1>
      <p className="premise">
        Maun means silence. You are King Vikram, and a ghost rides on your back. Stay silent while he tells his tales. Answer only when he asks.
      </p>
      {SPOKEN.length > 1 && <Pick name="language" label="Betaal speaks" options={SPOKEN.map(l => [l, LANGUAGES[l].label])} />}
      <div className="starts">
        <button type="button" onClick={() => onBegin("full")} disabled={asking}>
          {asking ? "Allow the microphone" : "Begin"}
          {!asking && <small>Five minutes, with your voice</small>}
        </button>
        {asking
          ? <button type="button" className="other" onClick={onSkipMic}>Play without it</button>
          : <button type="button" className="other" onClick={() => onBegin("quick")}>Quick Play<small>90 seconds, no microphone</small></button>}
      </div>
      {!asking && <Chapters onPick={onChapter} />}
      <ul>
        <li>Wear headphones. He moves around you. His voice, like all the voices here, is AI-generated.</li>
        <li>He listens through your microphone. Only clips with a voice in them leave your device. Sarvam turns them into words, and this game doesn&apos;t store them.</li>
        <li>The game saves which words and figures you touch, to measure the voices. It never saves who you are.</li>
      </ul>
    </div>
  );
}
