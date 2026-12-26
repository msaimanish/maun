"use client";

import { useRef, useSyncExternalStore } from "react";
import { BRIGHTEST, DARKEST, DEFAULTS, QUIETEST, settings, type Settings as All } from "../lib/settings";
import { LANGUAGES } from "../lib/story";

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

/** The tale waits while this is open, and nothing the player says counts. */
export function Settings({ onOpen, onClose, flat }: { onOpen: () => void; onClose: () => void; flat: boolean }) {
  const box = useRef<HTMLDialogElement>(null);
  const { language } = useSettings();
  const open = () => {
    onOpen();
    box.current?.showModal();
  };
  return (
    <>
      <button type="button" className="gear" onClick={open}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9m5 0h2M4 17h2m5 0h9M15.5 4.5v5M8.5 14.5v5" /></svg>
        Settings
      </button>
      <dialog ref={box} className="settings" aria-labelledby="settings-title" onClose={onClose} onClick={e => e.target === box.current && box.current.close()}>
        <div>
          <h2 id="settings-title">Settings</h2>
          <Slider name="voices" label="Betaal's voice" min={QUIETEST} max={1} />
          <Slider name="forest" label="Wind and footsteps" min={0} max={1} />
          <Slider name="music" label="Music" min={0} max={1} />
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
            <button type="button" className="again" onClick={() => settings.set({ ...DEFAULTS, language: settings.get().language })}>Reset</button>
            <button type="button" className="done" onClick={() => box.current?.close()}>Done</button>
          </div>
        </div>
      </dialog>
    </>
  );
}
