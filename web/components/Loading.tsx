import { useEffect, useEffectEvent } from "react";
import { MAKER } from "../lib/brand";
import { doing, lit } from "../lib/loading";
import { Torches } from "./Torches";

const NOT_KEYS = ["Tab", "Escape", "Shift", "Control", "Alt", "Meta", "CapsLock"];

type Props = { share: number; entered: boolean; onEnter: () => void };

/**
 * Covers the page until the 3D world is ready, so nobody sees it being built. A bar fills, says how far it has got, and
 * the three torches light on the way. The light running along the bar never stops, even while the browser is busy, so it
 * can't look stuck. Then it waits for a tap or a key, because browsers allow no sound before one, and lifts.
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
      <div className="title">
        <p className="presents">{MAKER.name} presents</p>
        <p className="name">Maun</p>
      </div>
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
        </div>
      )}
    </div>
  );
}
