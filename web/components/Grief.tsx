import type { Cards } from "../lib/tale";

export const GRIEF_PLACES = ["On your left", "In front of you", "On your right"];

type Props = { cards: Cards; speaking: string | null; ready: boolean; onPoint: (place: number | null) => void; onTouch: (id: string) => void };

/** Three buttons, over the three men. They all look the same, so only the voices can tell them apart. */
export function Grief({ cards, speaking, ready, onPoint, onTouch }: Props) {
  return (
    <div className="figures">
      {cards.shown.map((id, i) => (
        <button
          key={id} type="button" disabled={!ready} data-speaking={speaking === id} onClick={() => onTouch(id)}
          onPointerEnter={() => onPoint(i)} onPointerLeave={() => onPoint(null)} onFocus={() => onPoint(i)} onBlur={() => onPoint(null)}
        >
          <svg viewBox="0 0 100 130" aria-hidden="true">
            <path d="M50 8 C66 8 74 22 73 38 C72 48 70 52 76 60 C90 72 97 98 98 128 H2 C3 98 10 72 24 60 C30 52 28 48 27 38 C26 22 34 8 50 8Z" />
            <path className="face" d="M50 20 C60 20 64 30 63 40 C62 52 56 58 50 58 C44 58 38 52 37 40 C36 30 40 20 50 20Z" />
          </svg>
          {GRIEF_PLACES[i]}
        </button>
      ))}
    </div>
  );
}
