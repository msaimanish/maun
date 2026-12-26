import { CanvasTexture, NoColorSpace, RepeatWrapping, SRGBColorSpace } from "three";
import { dice } from "./shape";

type Pen = CanvasRenderingContext2D;

export function paint(width: number, height: number, draw: (pen: Pen) => void): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

export type Cloth = { skin: string; skirt: string; top: string; trim: string; mark: string; drape?: string; thread?: boolean; bare?: boolean; necklace?: boolean };

/** A row of painted temple points, the border on most Andhra saris. */
function points(pen: Pen, y: number, height: number, count: number, colour: string, width: number) {
  pen.fillStyle = colour;
  const step = width / count;
  for (let i = 0; i < count; i++) {
    pen.beginPath();
    pen.moveTo(i * step, y);
    pen.lineTo((i + 0.5) * step, y - height);
    pen.lineTo((i + 1) * step, y);
    pen.fill();
  }
}

function dots(pen: Pen, y: number, radius: number, count: number, colour: string, shift: number, width: number) {
  pen.fillStyle = colour;
  for (let i = 0; i < count; i++) {
    pen.beginPath();
    pen.arc(((i + shift) * width) / count, y, radius, 0, 7);
    pen.fill();
  }
}

/** How tall the painted cloth is, in metres. The bottom of the picture is the ground. */
export const CLOTH_HEIGHT = 1.42;

/** Dyed and printed all the way round. The middle of the picture is the front. */
function clothPicture(c: Cloth, size: number, colours: boolean) {
  return paint(size, size, pen => {
    pen.scale(size / 1024, size / 1024);
    const W = 1024, up = (metres: number) => 1024 * (1 - metres / CLOTH_HEIGHT);
    const band = (from: number, to: number, colour: string) => {
      pen.fillStyle = colour;
      pen.fillRect(0, up(to), W, up(from) - up(to));
    };
    band(0, CLOTH_HEIGHT, c.skin);
    if (!c.bare) band(0.84, 1.24, c.top);
    band(0, 0.87, c.skirt);

    // A woven border at the hem, then small printed flowers.
    band(0, 0.19, c.trim);
    for (const y of [0.09, 0.165]) band(y, y + 0.006, c.mark);
    dots(pen, up(0.13), 11, 40, c.mark, 0, W);
    dots(pen, up(0.13), 5, 40, c.trim, 0, W);
    points(pen, up(0.19), 26, 48, c.trim, W);
    for (let row = 0; row < 8; row++) {
      for (let petal = 0; petal < 5; petal++) {
        const a = (petal / 5) * 6.283, y = up(0.27 + row * 0.07) + Math.sin(a) * 5;
        dots(pen, y, 3.4, 26, c.trim, (row % 2 ? 0.5 : 0) + (Math.cos(a) * 5 * 26) / W, W);
      }
      dots(pen, up(0.27 + row * 0.07), 2.6, 26, c.mark, row % 2 ? 0.5 : 0, W);
    }

    if (c.drape) {
      // The end of the sari crosses the chest and falls behind one shoulder.
      for (const [colour, wide] of [[c.trim, 176], [c.drape, 146]] as const) {
        pen.strokeStyle = colour;
        pen.lineWidth = wide;
        pen.beginPath();
        pen.moveTo(W * 0.3, up(0.84));
        pen.quadraticCurveTo(W * 0.5, up(0.97), W * 0.68, up(1.25));
        pen.stroke();
      }
      pen.fillStyle = c.drape;
      pen.fillRect(W * 0.7, up(1.25), W * 0.24, up(0.84) - up(1.25));
    }
    band(0.83, 0.89, c.trim);
    dots(pen, up(0.86), 6, 44, c.mark, 0, W);
    if (c.thread) {
      pen.strokeStyle = "#fff6dc";
      pen.lineWidth = 5;
      pen.beginPath();
      pen.moveTo(W * 0.63, up(1.24));
      pen.quadraticCurveTo(W * 0.52, up(1.04), W * 0.38, up(0.88));
      pen.stroke();
    }
    if (!colours) return;

    // Years of wear: dust at the hem, soft stains, and threads that took the dye unevenly.
    const roll = dice(c.skirt.length + parseInt(c.skirt.slice(1), 16)), dust = pen.createLinearGradient(0, up(0), 0, up(0.42));
    dust.addColorStop(0, "rgb(88 58 34 / 0.75)");
    dust.addColorStop(0.45, "rgb(88 58 34 / 0.25)");
    dust.addColorStop(1, "rgb(88 58 34 / 0)");
    pen.fillStyle = dust;
    pen.fillRect(0, up(0.42), W, 1024);
    for (let i = 0; i < 900; i++) {
      pen.fillStyle = i % 2 ? "rgb(0 0 0 / 0.05)" : "rgb(255 240 210 / 0.05)";
      if (i % 3) pen.fillRect(roll() * W, roll() * 1024, 1 + roll() * 2, 60 + roll() * 200);
      else {
        pen.beginPath();
        pen.ellipse(roll() * W, roll() * 1024, 10 + roll() * 40, 8 + roll() * 30, roll() * 3, 0, 7);
        pen.fill();
      }
    }
  });
}
export const clothTexture = (c: Cloth) => clothPicture(c, 1024, true);

/** The same picture, but green says how rough and blue says how metal. The gold thread shines and the cotton doesn't. */
export function sheenTexture(c: Cloth): CanvasTexture {
  const cotton = "rgb(0 222 0)", skin = "rgb(0 140 0)", gold = "rgb(0 104 120)";
  const texture = clothPicture({ ...c, skin, skirt: cotton, top: c.bare ? skin : cotton, drape: c.drape && cotton, trim: cotton, mark: gold }, 512, false);
  texture.colorSpace = NoColorSpace;
  return texture;
}

/** One eyeball. The iris is in the middle of the front. */
export const eyeTexture = (iris: string) => paint(512, 256, pen => {
  const roll = dice(3), X = 128, Y = 128;
  pen.fillStyle = "#d8ccbc";
  pen.fillRect(0, 0, 512, 256);
  pen.strokeStyle = "rgb(170 40 30 / 0.3)";
  pen.lineWidth = 0.7;
  for (let i = 0; i < 40; i++) {
    const a = roll() * 6.28, r = 46 + roll() * 20;
    pen.beginPath();
    pen.moveTo(X + Math.cos(a) * 80, Y + Math.sin(a) * 80);
    pen.lineTo(X + Math.cos(a + 0.2) * r, Y + Math.sin(a + 0.2) * r);
    pen.stroke();
  }
  pen.fillStyle = "#120804";
  pen.beginPath();
  pen.arc(X, Y, 45, 0, 7);
  pen.fill();
  pen.strokeStyle = iris;
  pen.lineWidth = 1.6;
  for (let i = 0; i < 130; i++) {
    const a = (i / 130) * 6.283, out = 35 + roll() * 6;
    pen.globalAlpha = 0.35 + roll() * 0.6;
    pen.beginPath();
    pen.moveTo(X + Math.cos(a) * 13, Y + Math.sin(a) * 13);
    pen.lineTo(X + Math.cos(a) * out, Y + Math.sin(a) * out);
    pen.stroke();
  }
  pen.globalAlpha = 1;
  pen.fillStyle = "#050202";
  pen.beginPath();
  pen.arc(X, Y, 19, 0, 7);
  pen.fill();
});

/** The floor pattern drawn in rice flour outside homes across the south: muggu, or kolam. */
export const mugguTexture = () => paint(1024, 1024, pen => {
  pen.translate(512, 512);
  pen.strokeStyle = pen.fillStyle = "#fff";
  pen.lineCap = "round";
  const ring = (r: number, w: number) => {
    pen.lineWidth = w;
    pen.beginPath();
    pen.arc(0, 0, r, 0, 7);
    pen.stroke();
  };
  const petals = (count: number, from: number, to: number, wide: number, w: number, turn = 0) => {
    pen.lineWidth = w;
    for (let i = 0; i < count; i++) {
      pen.save();
      pen.rotate(((i + turn) / count) * Math.PI * 2);
      pen.beginPath();
      pen.moveTo(0, -from);
      pen.bezierCurveTo(wide, -(from + (to - from) * 0.35), wide * 0.7, -(from + (to - from) * 0.75), 0, -to);
      pen.bezierCurveTo(-wide * 0.7, -(from + (to - from) * 0.75), -wide, -(from + (to - from) * 0.35), 0, -from);
      pen.stroke();
      pen.restore();
    }
  };
  const beads = (count: number, r: number, size: number, turn = 0) => {
    for (let i = 0; i < count; i++) {
      const a = ((i + turn) / count) * Math.PI * 2;
      pen.beginPath();
      pen.arc(Math.sin(a) * r, Math.cos(a) * r, size, 0, 7);
      pen.fill();
    }
  };
  petals(8, 20, 150, 52, 5);
  petals(8, 60, 190, 40, 4, 0.5);
  ring(205, 5);
  beads(48, 222, 5);
  ring(239, 3);
  petals(16, 245, 345, 40, 5);
  petals(16, 268, 318, 18, 3);
  beads(16, 340, 8, 0.5);
  ring(368, 5);
  petals(32, 372, 430, 26, 4);
  ring(440, 3);
  beads(64, 456, 5);
  ring(474, 6);
  petals(48, 476, 506, 14, 3);
});

/** A soft round smudge, for dust, mist and halos. */
export const softTexture = () => paint(128, 128, pen => {
  const g = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgb(255 255 255 / 1)");
  g.addColorStop(0.4, "rgb(255 255 255 / 0.4)");
  g.addColorStop(1, "rgb(255 255 255 / 0)");
  pen.fillStyle = g;
  pen.fillRect(0, 0, 128, 128);
});

function leaf(pen: Pen, x: number, y: number, long: number, turn: number, light: string, dark: string) {
  pen.save();
  pen.translate(x, y);
  pen.rotate(turn);
  const g = pen.createLinearGradient(-long * 0.3, 0, long * 0.3, 0);
  g.addColorStop(0, dark);
  g.addColorStop(0.49, light);
  g.addColorStop(0.51, dark);
  g.addColorStop(1, light);
  pen.fillStyle = g;
  pen.beginPath();
  pen.moveTo(0, 0);
  pen.bezierCurveTo(long * 0.42, -long * 0.2, long * 0.34, -long * 0.75, 0, -long);
  pen.bezierCurveTo(-long * 0.34, -long * 0.75, -long * 0.42, -long * 0.2, 0, 0);
  pen.fill();
  pen.strokeStyle = "rgb(214 214 150 / 0.4)";
  pen.lineWidth = Math.max(1, long * 0.018);
  pen.beginPath();
  pen.moveTo(0, 0);
  pen.lineTo(0, -long * 0.94);
  for (let i = 1; i < 6; i++) for (const side of [-1, 1]) {
    pen.moveTo(0, -long * i * 0.15);
    pen.lineTo(side * long * 0.2, -long * (i * 0.15 + 0.11));
  }
  pen.stroke();
  pen.restore();
}

/** A twig of banyan leaves on a clear background. */
export const leafTexture = () => paint(512, 512, pen => {
  const roll = dice(5);
  pen.lineCap = "round";
  pen.strokeStyle = "#33271b";
  for (const [x, y] of [[256, 40], [110, 130], [400, 120], [70, 300], [440, 290]]) {
    pen.lineWidth = 7;
    pen.beginPath();
    pen.moveTo(256, 500);
    pen.quadraticCurveTo(256 + (x - 256) * 0.2, y + 130, x, y);
    pen.stroke();
    for (let i = 0; i < 9; i++) {
      const t = 0.28 + (i / 8) * 0.72, s = 1 - t, px = s * s * 256 + 2 * s * t * (256 + (x - 256) * 0.2) + t * t * x, py = s * s * 500 + 2 * s * t * (y + 130) + t * t * y;
      const g = 62 + roll() * 50, way = Math.atan2(x - 256, 500 - y) + (i % 2 ? 1 : -1) * (0.5 + roll() * 0.7) * (i === 8 ? 0 : 1);
      leaf(pen, px, py, 62 + roll() * 34, way, `rgb(${g * 0.72} ${g} ${g * 0.42})`, `rgb(${g * 0.45} ${g * 0.72} ${g * 0.32})`);
    }
  }
});

/** One fallen leaf. Each copy gets its own brown. */
export const deadLeafTexture = () => paint(128, 192, pen => leaf(pen, 64, 186, 178, 0, "#d9b083", "#a97c50"));
