"use client";

import { useEffect, useRef } from "react";
import type { Mouth } from "../lib/lips";
import { FILES, shareOf } from "../lib/loading";
import { useSettings } from "./Settings";
import type { Moment, World } from "./world/World";

type Props = {
  moment: Moment;
  /** The shape of the speaker's mouth right now. */
  mouth: () => Mouth;
  /** This browser can't draw the 3D world, so the plain screen has to do. */
  onFail: () => void;
  /** How much of the world is ready, from 0 to 1. */
  onShare?: (share: number) => void;
};

/** The 3D story behind the words. It loads by itself, so the page opens before it does. */
export function Theatre({ moment, mouth, onFail, onShare }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<World | null>(null);
  const latest = useRef(moment);
  const { graphics, brightness, camera } = useSettings();
  const picture = useRef({ graphics, brightness, calm: false });
  const fail = useRef(onFail);
  const speaker = useRef(mouth);
  const share = useRef(onShare);
  useEffect(() => { speaker.current = mouth; }, [mouth]);

  useEffect(() => {
    const here = canvas.current!;
    let gone = false;
    const lost = () => fail.current();
    here.addEventListener("webglcontextlost", lost);
    let files = 0;
    const step = () => { if (!gone) share.current?.(shareOf(++files, 0)); };
    const code = import("./world/World").then(world => (step(), world));
    Promise.all([code, import("./world/people").then(p => p.loadPeople(step))]).then(async ([{ World }, people]) => {
      if (gone) return;
      const made = await World.open(here, {
        people,
        mouth: () => speaker.current(),
        picture: picture.current,
        onPeople: made => share.current?.(shareOf(FILES, made)),
        // The grief buttons sit over the three men, wherever the camera puts them.
        onMen: places => places.forEach((x, i) => here.parentElement?.style.setProperty(`--man-${i}`, x.toFixed(4))),
      }, () => gone);
      if (gone) return made?.dispose();
      world.current = made;
      made?.adjust(picture.current); // in case the settings changed meanwhile
      made?.show(latest.current);
    }).catch(e => {
      console.warn("The 3D world didn't start:", e);
      if (!gone) lost();
    });
    return () => {
      gone = true;
      here.removeEventListener("webglcontextlost", lost);
      world.current?.dispose();
      world.current = null;
    };
  }, []);

  useEffect(() => {
    const calm = camera === "still" || (camera === "auto" && matchMedia("(prefers-reduced-motion: reduce)").matches);
    picture.current = { graphics, brightness, calm };
    world.current?.adjust(picture.current);
  }, [graphics, brightness, camera]);

  const { line, torches, stirred, speaking, lit, home } = moment;
  useEffect(() => {
    latest.current = { line, torches, stirred, speaking, lit, home };
    world.current?.show(latest.current);
  }, [line, torches, stirred, speaking, lit, home]);

  return <canvas ref={canvas} className="theatre" aria-hidden="true" />;
}
