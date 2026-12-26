"use client";

import { useSyncExternalStore, type RefObject } from "react";
import { CHAPTERS, progress, type Chapter } from "../lib/chapters";
import { Panel } from "./Panel";

const NONE: readonly never[] = [];
export const useReached = () => useSyncExternalStore(progress.subscribe, progress.get, () => NONE);

type Props = { box: RefObject<HTMLDialogElement | null>; onClose: () => void; onPick: (chapter: Chapter) => void };

/** Lets a returning player start from any chapter they've reached. */
export function Chapters({ box, onClose, onPick }: Props) {
  const reached = useReached();
  return (
    <Panel id="chapters" title="Chapters" box={box} onClose={onClose}>
      <ol className="chapters">
        {CHAPTERS.map(chapter => {
          const open = reached.includes(chapter.from);
          return (
            <li key={chapter.from}>
              <button type="button" disabled={!open} onClick={() => { box.current?.close(); onPick(chapter); }}>
                {chapter.title}
                <small>{open ? chapter.about : "You haven't reached this yet"}</small>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="ends"><button type="button" className="done" onClick={() => box.current?.close()}>Close</button></div>
    </Panel>
  );
}
