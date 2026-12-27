"use client";

import { useEffect, useState } from "react";
import { CARD_LINE, SITE } from "../lib/brand";
import { wrap, type Keepsake } from "../lib/keepsake";

const WIDE = 1200, HIGH = 675, LEFT = 64, COLUMN = 640;

async function picture(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** Draws the card in the browser, so what the player believes never leaves their device unless they share it. */
async function draw({ title, beliefs, reply }: Keepsake): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = WIDE;
  canvas.height = HIGH;
  const pen = canvas.getContext("2d")!;
  const font = getComputedStyle(document.body).fontFamily, painted = getComputedStyle(document.querySelector("h1") ?? document.body).fontFamily;
  await Promise.all([font, painted].map(name => document.fonts.load(`40px ${name}`))).catch(() => {});
  pen.fillStyle = "#03060b";
  pen.fillRect(0, 0, WIDE, HIGH);
  await picture("/card.jpg").then(back => pen.drawImage(back, 0, 0, WIDE, HIGH), () => {});
  const shade = pen.createLinearGradient(0, 0, WIDE * 0.72, 0);
  shade.addColorStop(0, "rgb(3 6 9 / 0.92)");
  shade.addColorStop(0.62, "rgb(3 6 9 / 0.78)");
  shade.addColorStop(1, "rgb(3 6 9 / 0)");
  pen.fillStyle = shade;
  pen.fillRect(0, 0, WIDE, HIGH);

  pen.textBaseline = "top";
  let y = 52;
  const write = (text: string, size: number, colour: string, after: number, most = 3, name = font) => {
    pen.font = `${size}px ${name}`;
    pen.fillStyle = colour;
    const all = wrap(text, COLUMN, t => pen.measureText(t).width), lines = all.slice(0, most);
    if (all.length > most) lines[most - 1] += "…";
    for (const line of lines) {
      pen.fillText(line, LEFT, y);
      y += size * 1.3;
    }
    y += after;
  };
  write(title, 54, "#fff", 26, 2, painted);
  write("Betaal learned what I believe:", 28, "#ffb238", 10);
  const size = beliefs.length > 2 ? 34 : 40;
  for (const belief of beliefs) write(belief, size, "#fff", 12, 2);
  // His reply only goes in when there's room for all of it.
  if (reply) {
    pen.font = `30px ${font}`;
    if (y + 68 + wrap(reply, COLUMN, t => pen.measureText(t).width).length * 39 < HIGH - 90) {
      y += 14;
      write("Then he said:", 28, "#ffb238", 8);
      write(reply, 30, "#fff", 0, 5);
    }
  }
  y = HIGH - 72;
  write(CARD_LINE, 23, "#d8cdb8", 0, 1);
  return new Promise(done => canvas.toBlob(done, "image/jpeg", 0.92));
}

type Made = { file: File; url: string; words: string };

/** A picture of what Betaal learned about the player, to save or share. */
export function Card({ keep }: { keep: Keepsake }) {
  const [made, setMade] = useState<Made | null>(null);
  const { title, reply } = keep, beliefs = keep.beliefs.join("\n");
  useEffect(() => {
    let gone = false, url = "";
    void draw({ title, reply, beliefs: beliefs.split("\n") }).then(blob => {
      if (gone || !blob) return;
      url = URL.createObjectURL(blob);
      setMade({ file: new File([blob], "maun.jpg", { type: "image/jpeg" }), url, words: `${title}. Betaal learned: ${beliefs.replaceAll("\n", " ")}` });
    });
    return () => {
      gone = true;
      URL.revokeObjectURL(url);
    };
  }, [title, reply, beliefs]);
  if (!made) return null;
  const { file, url, words } = made;
  const canShare = typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
  return (
    <figure className="card">
      {/* eslint-disable-next-line @next/next/no-img-element -- it was made in this browser a moment ago */}
      <img src={url} alt={words} width={WIDE} height={HIGH} />
      <figcaption>
        {canShare && <button type="button" className="again" onClick={() => void navigator.share({ files: [file], url: `https://${SITE}` }).catch(() => {})}>Share this</button>}
        <a className="again" href={url} download="maun.jpg">Save the picture</a>
      </figcaption>
    </figure>
  );
}
