"use client";

import { useEffect, useEffectEvent, useRef, useState, type FocusEvent } from "react";
import { entries, stepTo, type Entry, type HomeView, type Item } from "../lib/home";
import { LANGUAGES, offered } from "../lib/story";
import { useReached } from "./Chapters";
import { Pick } from "./Settings";
import { Signature } from "./Signature";

const SPOKEN = offered(process.env.NODE_ENV === "development");
const MOVES: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

type Props = {
  /** A night has been chosen, so the menu fades and can't be used. */
  gone: boolean;
  onChoose: (item: Item) => void;
  /** What the player is pointing at, so the world can answer. */
  onLook: (view: HomeView) => void;
  /** The flame has moved to another choice. */
  onMove: () => void;
};

/** The menu. The flame stays on the last choice, and the world answers only while the player points at one. */
export function Opening({ gone, onChoose, onLook, onMove }: Props) {
  const list = entries(useReached());
  const [marked, mark] = useState<Item>("begin");
  const menu = useRef<HTMLElement>(null);
  const at = Math.max(0, list.findIndex(e => e.item === marked));

  function point({ item, view }: Entry) {
    if (item !== marked) {
      mark(item);
      onMove();
    }
    onLook(view);
  }
  function choose(entry: Entry) {
    point(entry);
    if (!entry.closed) onChoose(entry.item);
  }
  /** A mouse leaves the focus where it was, so only a keyboard's focus counts as pointing. */
  const byKeyboard = () => menu.current?.querySelector(".entries :focus-visible") !== null;

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (gone || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
    const { target } = e;
    if (e.key === "Enter" && !e.repeat && target === document.body) return choose(list[at]);
    const by = MOVES[e.key];
    const across = e.key === "ArrowLeft" || e.key === "ArrowRight";
    if (!by || (across && target instanceof HTMLInputElement)) return; // the languages use these two
    e.preventDefault();
    const next = stepTo(list.length, at, by);
    menu.current?.querySelectorAll<HTMLButtonElement>(".entries button")[next].focus();
    point(list[next]);
  });
  useEffect(() => {
    const press = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);

  function hover(entry: Entry, e: React.PointerEvent<HTMLButtonElement>) {
    if (e.pointerType === "touch") return; // a finger chooses straight away
    if (byKeyboard()) e.currentTarget.focus({ preventScroll: true }); // so there's never one choice lit and another outlined
    point(entry);
  }
  function blur(e: FocusEvent<HTMLElement>) {
    if (!e.currentTarget.contains(e.relatedTarget)) onLook("menu");
  }

  return (
    <section ref={menu} className="menu" data-gone={gone} inert={gone} aria-label="Home">
      <header>
        <h1>Maun</h1>
        <p>Maun means silence, and you may speak only when the ghost asks.</p>
      </header>
      <nav aria-label="Menu" onBlur={blur} onPointerLeave={() => { if (!byKeyboard()) onLook("menu"); }}>
        <ul className="entries">
          {list.map((entry, i) => (
            <li key={entry.item} data-item={entry.item} data-marked={i === at} style={{ "--n": i } as React.CSSProperties}>
              <button
                type="button" aria-disabled={entry.closed} aria-describedby={`about-${entry.item}`}
                onClick={() => choose(entry)} onPointerEnter={e => hover(entry, e)}
                onFocus={e => { if (e.currentTarget.matches(":focus-visible")) point(entry); }}
              >
                <Flame />
                <span>{entry.name}</span>
                <small id={`about-${entry.item}`}>{entry.about}</small>
              </button>
            </li>
          ))}
        </ul>
      </nav>
      {SPOKEN.length > 1 && <Pick name="language" label="Betaal speaks" options={SPOKEN.map(l => [l, LANGUAGES[l].label])} />}
      <p className="fine">Every voice is AI-generated. The game saves which words and figures you touch, never who you are.</p>
      <Signature />
    </section>
  );
}

/** Lights beside the choice that Enter would take. */
function Flame() {
  return (
    <svg className="mark" viewBox="8 2 44 76" aria-hidden="true">
      <g className="flame">
        <path fill="var(--ember)" d="M30 4 C35 22 50 32 50 52 C50 66 41 75 30 75 C19 75 10 66 10 52 C10 40 18 36 20 24 C25 28 28 20 30 4Z" />
        <path fill="var(--flame)" d="M31 26 C34 38 43 44 43 57 C43 67 37 73 30 73 C23 73 17 67 17 57 C17 48 24 46 25 38 C28 40 30 35 31 26Z" />
        <path fill="var(--core)" d="M30 48 C32 54 36 57 36 63 C36 69 33 72 30 72 C27 72 24 69 24 63 C24 58 29 55 30 48Z" />
      </g>
    </svg>
  );
}
