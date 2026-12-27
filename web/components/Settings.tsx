"use client";

import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import { BRIGHTEST, DARKEST, DEFAULTS, QUIETEST, settings, type Settings as All } from "../lib/settings";
import { KNOCKS } from "../lib/knock";
import { LANGUAGES } from "../lib/story";
import { Panel } from "./Panel";

export const useSettings = () => useSyncExternalStore(settings.subscribe, settings.get, () => DEFAULTS);

type SliderProps = { name: "voices" | "forest" | "music" | "brightness"; label: string; min: number; max: number };
function Slider({ name, label, min, max }: SliderProps) {
  const value = useSettings()[name];
  return (
    <label className="slider">
      {label}
      <input
        type="range" min={min} max={max} step={0.05} value={value} aria-valuetext={`${Math.round(value * 100)}%`}
        style={{ "--filled": `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties}
        onChange={e => settings.set({ [name]: Number(e.target.value) })}
      />
      <output>{Math.round(value * 100)}%</output>
    </label>
  );
}

type PickProps<K extends keyof All> = { name: K; label: string; options: [value: All[K], label: string][]; hint?: string };
export function Pick<K extends keyof All>({ name, label, options, hint }: PickProps<K>) {
  const value = useSettings()[name];
  return (
    <fieldset>
      <legend>{label}</legend>
      <div className="picks">
        {options.map(([option, text]) => (
          <label key={text}>
            <input type="radio" name={name} checked={value === option} onChange={() => settings.set({ [name]: option } as Partial<All>)} />
            <span>{text}</span>
          </label>
        ))}
      </div>
      {hint && <p>{hint}</p>}
    </fieldset>
  );
}

type Props = { box: RefObject<HTMLDialogElement | null>; onOpen: () => void; onClose: () => void; flat: boolean; /** The home screen has its own way in. */ gear: boolean; /** Plays the headphone check, where that is possible. */ onKnock?: () => void };

const never = () => () => {};
function onFullScreen(tell: () => void) {
  document.addEventListener("fullscreenchange", tell);
  return () => document.removeEventListener("fullscreenchange", tell);
}
/** iPhones can't show a page in full screen, so there the choice is left out. */
function FullScreen() {
  const can = useSyncExternalStore(never, () => document.fullscreenEnabled === true, () => false);
  const on = useSyncExternalStore(onFullScreen, () => document.fullscreenElement !== null, () => false);
  if (!can) return null;
  return (
    <button type="button" className="again" onClick={() => void (on ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}>
      {on ? "Leave full screen" : "Full screen"}
    </button>
  );
}

/** Says which ear each knock should be in, while it plays. */
function Headphones({ onKnock }: { onKnock: () => void }) {
  const [step, setStep] = useState<number | null>(null);
  useEffect(() => {
    if (step === null) return;
    const timer = setTimeout(() => setStep(step + 1), step < KNOCKS.length - 1 ? (KNOCKS[step + 1].at - KNOCKS[step].at) * 1000 : 1000);
    return () => clearTimeout(timer);
  }, [step]);
  const playing = step !== null && step < KNOCKS.length;
  return (
    <div className="headphones">
      <button type="button" className="again" disabled={playing} onClick={() => { onKnock(); setStep(0); }}>Check your headphones</button>
      <p role="status">{playing ? (KNOCKS[step].side < 0 ? "Left ear" : "Right ear") : step === null ? "" : "If they were the wrong way round, swap them."}</p>
    </div>
  );
}

/** The tale waits while this is open, and nothing the player says counts. */
export function Settings({ box, onOpen, onClose, flat, gear, onKnock }: Props) {
  const { language } = useSettings();
  return (
    <>
      {gear && (
        <button type="button" className="gear" onClick={onOpen}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9m5 0h2M4 17h2m5 0h9M15.5 4.5v5M8.5 14.5v5" /></svg>
          Settings
        </button>
      )}
      <Panel id="settings" title="Settings" box={box} onClose={onClose}>
        <Slider name="voices" label="Betaal's voice" min={QUIETEST} max={1} />
        <Slider name="forest" label="Wind and footsteps" min={0} max={1} />
        <Slider name="music" label="Music" min={0} max={1} />
        {onKnock && <Headphones onKnock={onKnock} />}
        {language !== "en" && <Pick name="words" label="Words on screen" options={[["both", `${LANGUAGES[language].label} and English`], ["english", "English only"]]} />}
        <Pick name="large" label="Size of the words" options={[[false, "Normal"], [true, "Large"]]} />
        {!flat && (
          <>
            <Slider name="brightness" label="Brightness" min={DARKEST} max={BRIGHTEST} />
            <Pick
              name="graphics" label="Graphics" options={[["auto", "Automatic"], ["best", "Best looking"], ["fast", "Smoothest"]]}
              hint="Automatic lowers the detail if the picture isn't smooth. Best looking needs a fast computer."
            />
            <Pick name="camera" label="Camera" options={[["auto", "Automatic"], ["moving", "Moving"], ["still", "Still"]]} hint="Automatic follows your device's motion setting." />
          </>
        )}
        <div className="ends">
          <FullScreen />
          <button type="button" className="again" onClick={() => settings.set({ ...DEFAULTS, language: settings.get().language })}>Reset</button>
          <button type="button" className="done" onClick={() => box.current?.close()}>Done</button>
        </div>
      </Panel>
    </>
  );
}
