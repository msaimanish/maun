import { meaningOf, wordOf, type Language } from "../lib/story";
import type { Cards } from "../lib/tale";

type Props = { cards: Cards; language: Language; onTouch: (id: string) => void; onRepeat: () => void };

export function Whisper({ cards, language, onTouch, onRepeat }: Props) {
  return (
    <div className="whisper">
      <div className="choices">
        {cards.shown.map(id => (
          <button key={id} type="button" onClick={() => onTouch(id)}>
            <span lang={language}>{wordOf(id, language)}</span>
            {language !== "en" && <small>{meaningOf(id, language)}</small>}
          </button>
        ))}
      </div>
      <button type="button" className="again" onClick={onRepeat} disabled={cards.repeated}>
        {cards.repeated ? "He won't whisper it again" : "Hear it once more"}
      </button>
    </div>
  );
}
