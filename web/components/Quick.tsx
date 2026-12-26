import type { Keepsake } from "../lib/keepsake";
import type { Language } from "../lib/story";
import { Card } from "./Card";
import { Signature } from "./Signature";

type Props = { words: { said: string; en: string } | null; own: boolean; language: Language; keep: Keepsake | null; onFull: () => void };

/** The end of Quick Play: his last words to them, and a way into the full tale. */
export function QuickEnding({ words, own, language, keep, onFull }: Props) {
  return (
    <div className="ending">
      <h1>{own ? "He used your own answer" : "He wants more from you"}</h1>
      {words && (
        <blockquote>
          {words.said && <p className="said" lang={language}>{words.said}</p>}
          <p className="english" data-spoken={!words.said}>{words.en}</p>
        </blockquote>
      )}
      <p className="premise">In the full tale you can answer him back, and he&apos;ll do his best to break your silence.</p>
      <button type="button" className="done" onClick={onFull}>Play the full tale</button>
      {keep && <Card keep={keep} />}
      <Signature />
    </div>
  );
}
