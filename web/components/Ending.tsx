import { meaningOf, wordOf, type Language } from "../lib/story";
import type { Choice } from "../lib/tale";
import type { Keepsake } from "../lib/keepsake";
import { Card } from "./Card";
import { GRIEF_PLACES } from "./Grief";
import { Signature } from "./Signature";

const FEELINGS: Record<string, string> = { happy: "glad", angry: "angry" };

function result({ test, shown, target, picked }: Choice, language: Language): string {
  const right = picked === target;
  if (test === "whisper") {
    const name = (id: string) => (language === "en" ? `"${wordOf(id, "en").toLowerCase()}"` : `${wordOf(id, language)} (${meaningOf(id, language)})`);
    return right ? `He whispered ${name(target)}, and you heard it.` : `He whispered ${name(target)}. You touched ${name(picked)}.`;
  }
  const place = (id: string) => GRIEF_PLACES[shown.indexOf(id)].toLowerCase();
  if (right) return `The real grief was ${place(target)}, and you found it.`;
  return `The real grief was ${place(target)}. The man you touched, ${place(picked)}, was ${FEELINGS[picked.split("_")[2]]}.`;
}

type Props = { title: string; /** How many torches it cost, or nothing. */ went?: string; choices: Choice[]; language: Language; keep: Keepsake | null; onSecondNight?: () => void; onHome: () => void };

/** How the first or second night ended. A player who wins the first can carry him again. */
export function Ending({ title, went, choices, language, keep, onSecondNight, onHome }: Props) {
  return (
    <div className="ending">
      <h1>{title}</h1>
      {went && <p className="premise">{went}</p>}
      {choices.length > 0 && (
        <>
          <h2>What your ears told you</h2>
          <ul>{choices.map(c => <li key={c.test}>{result(c, language)}</li>)}</ul>
        </>
      )}
      {keep && <Card keep={keep} />}
      {onSecondNight && (
        <>
          <p className="premise">He has one more tale, a harder whisper, and a long memory.</p>
          <button type="button" className="done" onClick={onSecondNight}>Carry him a second night</button>
        </>
      )}
      <p className="home"><button type="button" className="again" onClick={onHome}>Back to the first screen</button></p>
      <Signature />
    </div>
  );
}
