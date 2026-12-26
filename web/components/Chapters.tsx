"use client";

import { useRef, useSyncExternalStore } from "react";
import { CHAPTERS, progress, type Chapter } from "../lib/chapters";

const NONE: readonly never[] = [];

/** Lets a returning player start from any chapter they've reached. New players don't see it. */
export function Chapters({ onPick }: { onPick: (chapter: Chapter) => void }) {
  const reached = useSyncExternalStore(progress.subscribe, progress.get, () => NONE);
  const box = useRef<HTMLDialogElement>(null);
  if (!reached.length) return null;
  return (
    <>
      <button type="button" className="again" onClick={() => box.current?.showModal()}>Choose a chapter</button>
      <dialog ref={box} className="settings" aria-labelledby="chapters-title" onClick={e => e.target === box.current && box.current.close()}>
        <div>
          <h2 id="chapters-title">Chapters</h2>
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
        </div>
      </dialog>
    </>
  );
}
