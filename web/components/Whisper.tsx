import { lineById, plain } from "../lib/story";
import type { Cards } from "../lib/tale";

/** He repeats each word in his clip. The button needs it once. */
export const wordOf = (id: string) => plain(lineById(id).text).split(/[.\s…]+/)[0];

export function Whisper({ cards, onTouch, onRepeat }: { cards: Cards; onTouch: (id: string) => void; onRepeat: () => void }) {
  return (
    <div className="whisper">
      <div className="choices">
        {cards.shown.map(id => (
          <button key={id} type="button" onClick={() => onTouch(id)}>
            <span lang="hi">{wordOf(id)}</span>
            <small>{lineById(id).en}</small>
          </button>
        ))}
      </div>
      <button type="button" className="again" onClick={onRepeat} disabled={cards.repeated}>
        {cards.repeated ? "He won't whisper it again" : "Hear it once more"}
      </button>
    </div>
  );
}
