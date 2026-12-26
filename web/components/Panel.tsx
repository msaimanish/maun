import type { ReactNode, RefObject } from "react";

type Props = { id: string; title: string; box: RefObject<HTMLDialogElement | null>; onClose?: () => void; children: ReactNode };

/** The browser moves to the first button, which may be at the bottom, so go back to the top. */
export function openPanel(box: HTMLDialogElement | null) {
  box?.showModal();
  box?.scrollTo(0, 0);
}

/** A panel over the scene. Escape, a tap outside it or its own button closes it. */
export function Panel({ id, title, box, onClose, children }: Props) {
  return (
    <dialog ref={box} className="settings" aria-labelledby={`${id}-title`} onClose={onClose} onClick={e => e.target === e.currentTarget && e.currentTarget.close()}>
      <div>
        <h2 id={`${id}-title`}>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
