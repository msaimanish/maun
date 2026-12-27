import { useEffect, useEffectEvent, type CSSProperties } from "react";
import { MAKER } from "../lib/brand";
import { doing, lit } from "../lib/loading";
import { Torches } from "./Torches";

const NOT_KEYS = ["Tab", "Escape", "Shift", "Control", "Alt", "Meta", "CapsLock"];
const HOW = ["Stay silent while he tells his tales.", "When he asks, answer aloud and say why.", "Listen closely. He whispers in one ear."];
const LETTERS = 66; // the letters fill this much of their line, from the top
/** Where each spark rises from, across the word, and how fast. */
const SPARKS = Array.from({ length: 14 }, (_, i) => ({ "--x": `${(i * 37 + 9) % 100}%`, "--slow": `${2.6 + ((i * 7) % 5) * 0.55}s`, "--wait": `${-((i * 13) % 17) * 0.31}s`, "--drift": `${((i * 29) % 7) - 3}rem` }) as CSSProperties);

type Props = { share: number; entered: boolean; onEnter: () => void };

/**
 * Covers the page until the 3D world is ready. Fire climbs the word as far as the loading has really got, and the bar says
 * the same in numbers. Everything here moves by position alone, which the browser can do while the page is busy, so it
 * never stands still. Then it waits for a tap or a key, because browsers allow no sound before one, and lifts.
 */
export function Loading({ share, entered, onEnter }: Props) {
  const ready = share >= 1, percent = Math.floor(share * 100);
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (!e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !NOT_KEYS.includes(e.key)) onEnter();
  });
  useEffect(() => {
    if (!ready || entered) return;
    const press = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [ready, entered]);

  return (
    <div className="loading" data-ready={ready} data-done={entered} inert={entered} onClick={ready ? onEnter : undefined}>
      <p className="presents">{MAKER.name} presents</p>
      <div className="burning" style={{ "--rest": `${(1 - share) * LETTERS}%` } as CSSProperties}>
        <div className="heat" />
        <p lang="hi">मौन</p>
        <div className="risen" aria-hidden="true"><p lang="hi">मौन</p></div>
        <div className="sparks" aria-hidden="true">{SPARKS.map((spark, i) => <i key={i} style={spark} />)}</div>
      </div>
      <p className="name">Maun</p>
      <Torches lit={lit(share)} />
      {ready ? (
        <div className="invite" role="status">
          <button type="button">Enter the forest</button>
          <p>Put on headphones, then touch anywhere or press any key</p>
        </div>
      ) : (
        <div className="progress">
          <p><span>{doing(share)}</span> <output>{percent}%</output></p>
          <div className="bar" role="progressbar" aria-label="Loading the game" aria-valuenow={percent}>
            <i style={{ transform: `scaleX(${share})` }} />
            <b />
          </div>
          <ul className="how">{HOW.map(line => <li key={line}>{line}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
