import { lineById } from "../lib/story";
import type { Choice } from "../lib/tale";
import { GRIEF_PLACES } from "./Grief";
import { wordOf } from "./Whisper";

const FEELINGS: Record<string, string> = { happy: "glad", angry: "angry" };

function result({ test, shown, target, picked }: Choice): string {
  const right = picked === target;
  if (test === "whisper") {
    const name = (id: string) => `${wordOf(id)} (${lineById(id).en})`;
    return right ? `He whispered ${name(target)}, and you heard it.` : `He whispered ${name(target)}. You touched ${name(picked)}.`;
  }
  const place = (id: string) => GRIEF_PLACES[shown.indexOf(id)].toLowerCase();
  if (right) return `The real grief was ${place(target)}, and you found it.`;
  return `The real grief was ${place(target)}. The man you touched, ${place(picked)}, was ${FEELINGS[picked.split("_")[2]]}.`;
}

/** How the first or second night ended. A player who wins the first can carry him again. */
export function Ending({ title, choices, onSecondNight }: { title: string; choices: Choice[]; onSecondNight?: () => void }) {
  return (
    <div className="ending">
      <h1>{title}</h1>
      {choices.length > 0 && (
        <>
          <h2>What your ears told you</h2>
          <ul>{choices.map(c => <li key={c.test}>{result(c)}</li>)}</ul>
        </>
      )}
      {onSecondNight && (
        <>
          <p className="premise">He has one more tale, a harder whisper, and a long memory.</p>
          <button type="button" className="done" onClick={onSecondNight}>Carry him a second night</button>
        </>
      )}
    </div>
  );
}
