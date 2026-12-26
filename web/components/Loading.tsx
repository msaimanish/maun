import { useEffect, useEffectEvent } from "react";
import { MAKER } from "../lib/brand";
import { lit } from "../lib/loading";
import { Torches } from "./Torches";

const NOT_KEYS = ["Tab", "Escape", "Shift", "Control", "Alt", "Meta", "CapsLock"];

type Props = { share: number; entered: boolean; onEnter: () => void };

/**
 * Covers the page until the 3D world is ready, so nobody sees it being built. The three torches light as it loads.
 * Then it waits for a tap or a key, because browsers allow no sound before one, and lifts.
 */
export function Loading({ share, entered, onEnter }: Props) {
  const ready = share >= 1;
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
      <div role="progressbar" aria-label="Loading the forest" aria-valuenow={Math.round(share * 100)}>
        <Torches lit={lit(share)} />
      </div>
      <div className="invite" role="status">
        {ready ? <button type="button">Enter the forest</button> : <p>Lighting the torches</p>}
        {ready && <p>Put on headphones, then touch anywhere or press any key</p>}
      </div>
    </div>
  );
}
