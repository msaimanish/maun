import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";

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
function points(pen: Pen, y: number, height: number, count: number, colour: string) {
  pen.fillStyle = colour;
  const step = pen.canvas.width / count;
  for (let i = 0; i < count; i++) {
    pen.beginPath();
    pen.moveTo(i * step, y);
    pen.lineTo((i + 0.5) * step, y - height);
    pen.lineTo((i + 1) * step, y);
    pen.fill();
  }
}

function dots(pen: Pen, y: number, radius: number, count: number, colour: string, shift = 0) {
  pen.fillStyle = colour;
  for (let i = 0; i < count; i++) {
    pen.beginPath();
    pen.arc(((i + shift) * pen.canvas.width) / count, y, radius, 0, 7);
    pen.fill();
  }
}

/** Painted all the way round. The middle of the picture is the doll's front, and the bottom is the ground. */
export const clothTexture = (c: Cloth) => paint(1024, 1024, pen => {
  const W = 1024, band = (from: number, to: number, colour: string) => {
    pen.fillStyle = colour;
    pen.fillRect(0, 1024 - to, W, to - from);
  };
  band(0, 1024, c.skin);
  if (!c.bare) band(610, 860, c.top);
  band(70, 600, c.skirt);
  band(0, 70, "#1c0d06"); // the stand

  // The skirt: a deep border, then rows of small flowers.
  band(74, 150, c.trim);
  dots(pen, 1024 - 112, 13, 32, c.mark);
  dots(pen, 1024 - 112, 5, 32, c.trim);
  points(pen, 1024 - 150, 44, 32, c.trim);
  band(152, 158, c.mark);
  for (let row = 0; row < 5; row++) dots(pen, 1024 - (245 + row * 62), 9, 20, c.trim, row % 2 ? 0.5 : 0);
  for (let row = 0; row < 5; row++) dots(pen, 1024 - (245 + row * 62), 4, 20, c.mark, row % 2 ? 0.5 : 0);

  // Pleats down the front.
  pen.strokeStyle = "rgb(0 0 0 / 0.22)";
  pen.lineWidth = 5;
  for (let i = -3; i <= 3; i++) {
    pen.beginPath();
    pen.moveTo(W / 2 + i * 15, 1024 - 590);
    pen.quadraticCurveTo(W / 2 + i * 20, 1024 - 380, W / 2 + i * 27, 1024 - 160);
    pen.stroke();
  }
  band(560, 612, c.trim);
  dots(pen, 1024 - 586, 9, 36, c.mark);

  if (c.drape) {
    // The end of the sari crosses the chest and falls behind one shoulder.
    for (const [colour, wide] of [[c.trim, 150], [c.drape, 118]] as const) {
      pen.strokeStyle = colour;
      pen.lineWidth = wide;
      pen.beginPath();
      pen.moveTo(W * 0.3, 1024 - 590);
      pen.quadraticCurveTo(W * 0.5, 1024 - 700, W * 0.68, 1024 - 900);
      pen.stroke();
    }
    pen.fillStyle = c.drape;
    pen.fillRect(W * 0.72, 1024 - 880, W * 0.2, 300);
  }
  if (c.thread) {
    pen.strokeStyle = "#fff6dc";
    pen.lineWidth = 8;
    pen.beginPath();
    pen.moveTo(W * 0.63, 1024 - 880);
    pen.quadraticCurveTo(W * 0.52, 1024 - 740, W * 0.38, 1024 - 612);
    pen.stroke();
  }
  if (c.necklace) {
    for (const [y, r] of [[850, 11], [822, 8]] as const) {
      pen.fillStyle = "#f2b632";
      for (let i = -9; i <= 9; i++) {
        pen.beginPath();
        pen.arc(W / 2 + i * 21, 1024 - y + 44 - (i * i) / 2.2, r, 0, 7);
        pen.fill();
      }
    }
  }
});

export type Face = {
  skin: string; brows?: string; tilak?: "dot" | "line" | "ash"; lips?: string;
  moustache?: "thin" | "thick"; beard?: string; mask?: string; ring?: boolean; wide?: boolean;
};

/** Big painted eyes, as on temple dolls. The face sits at a quarter of the width, which is the front of a sphere. */
export const faceTexture = (f: Face, shut = false) => paint(1024, 512, pen => {
  const X = 256, Y = 262, ink = "#140a05";
  pen.fillStyle = f.skin;
  pen.fillRect(0, 0, 1024, 512);
  if (f.mask) {
    pen.fillStyle = f.mask;
    pen.fillRect(0, Y + 34, 1024, 260);
  }
  pen.lineCap = "round";
  for (const side of [-1, 1]) {
    const x = X + side * 58, tall = f.wide ? 32 : 25;
    pen.save();
    pen.translate(x, Y);
    pen.scale(side, 1);
    pen.strokeStyle = ink;
    if (shut) {
      pen.lineWidth = 9;
      pen.beginPath();
      pen.moveTo(-36, 2);
      pen.quadraticCurveTo(0, 24, 44, -4);
      pen.stroke();
    } else {
      pen.beginPath();
      pen.moveTo(-38, 4);
      pen.quadraticCurveTo(-2, -tall - 8, 50, -8);
      pen.quadraticCurveTo(4, tall + 8, -38, 4);
      pen.fillStyle = "#fffaf0";
      pen.fill();
      pen.lineWidth = 9;
      pen.stroke();
      pen.fillStyle = ink;
      pen.beginPath();
      pen.arc(2, -1, 16, 0, 7);
      pen.fill();
      pen.fillStyle = "#fff";
      pen.beginPath();
      pen.arc(7, -7, 5, 0, 7);
      pen.fill();
    }
    pen.strokeStyle = f.brows ?? ink;
    pen.lineWidth = 11;
    pen.beginPath();
    pen.moveTo(-34, -40);
    pen.quadraticCurveTo(6, -66, 50, -42);
    pen.stroke();
    pen.restore();
  }
  pen.strokeStyle = "rgb(60 20 5 / 0.55)";
  pen.lineWidth = 6;
  pen.beginPath();
  pen.moveTo(X - 14, Y + 52);
  pen.quadraticCurveTo(X, Y + 62, X + 14, Y + 52);
  pen.stroke();

  if (f.beard) {
    pen.fillStyle = f.beard;
    pen.beginPath();
    pen.moveTo(X - 128, Y + 10);
    pen.quadraticCurveTo(X - 80, Y + 66, X, Y + 70);
    pen.quadraticCurveTo(X + 80, Y + 66, X + 128, Y + 10);
    pen.lineTo(X + 150, 512);
    pen.lineTo(X - 150, 512);
    pen.fill();
  }
  if (!f.mask) {
    pen.fillStyle = f.lips ?? "#a3281c";
    pen.beginPath();
    pen.moveTo(X - 26, Y + 88);
    pen.quadraticCurveTo(X, Y + 78, X + 26, Y + 88);
    pen.quadraticCurveTo(X, Y + 110, X - 26, Y + 88);
    pen.fill();
  }
  if (f.moustache) {
    pen.strokeStyle = f.beard ?? ink;
    pen.lineWidth = f.moustache === "thick" ? 20 : 8;
    pen.beginPath();
    pen.moveTo(X - 62, Y + 58);
    pen.quadraticCurveTo(X - 30, Y + 84, X, Y + 70);
    pen.quadraticCurveTo(X + 30, Y + 84, X + 62, Y + 58);
    pen.stroke();
  }
  if (f.tilak === "dot") {
    pen.fillStyle = "#c81e12";
    pen.beginPath();
    pen.arc(X, Y - 52, 13, 0, 7);
    pen.fill();
  } else if (f.tilak) {
    pen.strokeStyle = f.tilak === "ash" ? "#f4ecd8" : "#d5281a";
    pen.lineWidth = 9;
    pen.beginPath();
    if (f.tilak === "line") {
      pen.moveTo(X, Y - 100);
      pen.lineTo(X, Y - 46);
    } else for (const y of [92, 76, 60]) {
      pen.moveTo(X - 38, Y - y);
      pen.lineTo(X + 38, Y - y);
    }
    pen.stroke();
  }
  if (f.ring) {
    pen.strokeStyle = "#ffc93c";
    pen.lineWidth = 5;
    pen.beginPath();
    pen.arc(X + 24, Y + 58, 13, 0, 7);
    pen.stroke();
  }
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
