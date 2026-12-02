import { paintDawPixels } from "./daw";

// The room behind the lit window, in its own pixels, seen from the back of
// the room: the bedroom from the game at night, a bed, a rug, the tapes,
// the album cover on the wall, the lamp on, the empty desk chair pulled up
// to the desk, headphones by the laptop, and the laptop open, its screen
// lit with the music software (daw.ts). Painted once; the camera goes
// through it to the screen, where the software is drawn sharp, live.

/** Everything below is drawn this far down the canvas, so a tall phone screen has wall above it. */
const OY = 70;
export const RW = 290;
export const RH = 180 + OY + 50;
const FLOOR_AT = 136;
/** The floor line, for filling past the edges. */
export const FLOOR_Y = FLOOR_AT + OY;
export const WALL = "#26252f";
export const FLOOR = "#2f241c";
/** The laptop's screen (as drawn, and on the canvas). */
const SCR = { x: 150, y: 78, w: 28, h: 18 };
export const SCREEN = { ...SCR, y: SCR.y + OY };

/** The part of the room seen through the glass from outside (canvas px, the window's shape). */
export const PEEK = { x: 82, y: 22 + OY, w: 120, h: 160 };

type G = CanvasRenderingContext2D;
const r = (g: G, x: number, y: number, w: number, h: number, c: string) => {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
};
function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/** A thick pixel line (a limb, a joint). */
function limb(g: G, a: [number, number], b: [number, number], w: number, c: string) {
  g.fillStyle = c;
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
  for (let i = 0; i <= n; i++) {
    const x = Math.round(a[0] + ((b[0] - a[0]) * i) / n - w / 2);
    const y = Math.round(a[1] + ((b[1] - a[1]) * i) / n - w / 2);
    g.fillRect(x, y, w, w);
  }
}

// ------------------------------------------------------------ the still parts

function paintBack(cover: HTMLImageElement | null) {
  const c = canvas(RW, RH);
  const g = c.getContext("2d")!;
  // the wall: the bedroom's faded stripes, a skirting board, the boards
  r(g, 0, 0, RW, FLOOR_Y, WALL);
  for (let x = 3; x < RW; x += 9) r(g, x, 0, 1, FLOOR_Y, "#2c2b37");
  r(g, 0, FLOOR_Y - 3, RW, 3, "#1c1b26");
  r(g, 0, FLOOR_Y, RW, RH - FLOOR_Y, FLOOR);
  for (let y = FLOOR_Y + 6; y < RH; y += 7) r(g, 0, y, RW, 1, "#271d16");
  for (let y = FLOOR_Y; y < RH; y += 7) for (let x = (((y - FLOOR_Y) / 7) % 2) * 23; x < RW; x += 46) r(g, x, y, 1, 6, "#271d16");
  g.translate(0, OY);

  // the bed, along the left wall
  r(g, 6, 110, 74, 4, "#3a281d");
  r(g, 8, 114, 3, 22, "#2f2017");
  r(g, 75, 114, 3, 22, "#2f2017");
  r(g, 6, 92, 5, 22, "#3a281d");
  r(g, 11, 101, 66, 9, "#c9c4ba");
  r(g, 13, 98, 16, 6, "#e3ded4");
  r(g, 26, 99, 52, 11, "#3e4a3c");
  r(g, 26, 99, 52, 1, "#4d5c4a");
  for (let x = 30; x < 76; x += 7) r(g, x, 103, 3, 1, "#35402f");
  // the tapes on a shelf over it
  r(g, 20, 60, 44, 2, "#4d3526");
  ["#a3321f", "#3d5a8a", "#e4b95a", "#cfc8b9", "#2f6b3a", "#6b6357", "#8e3a2b", "#3d5a8a", "#cfc8b9"].forEach((col, i) => r(g, 22 + i * 4, 52, 3, 8, col));
  // a rug under the chair
  r(g, 84, 140, 74, 6, "#4a2a2c");
  r(g, 86, 141, 70, 1, "#5a3436");
  r(g, 86, 144, 70, 1, "#3a2022");

  // the poster: the album cover
  r(g, 156, 30, 28, 28, "#16151c");
  if (cover) {
    g.imageSmoothingEnabled = true;
    g.drawImage(cover, 158, 32, 24, 24);
  } else r(g, 158, 32, 24, 24, "#3a3550");

  // the desk, against the far wall
  r(g, 124, 100, 112, 4, "#4d3526");
  r(g, 124, 104, 112, 5, "#2f2017");
  r(g, 126, 109, 3, FLOOR_AT - 109, "#2f2017");
  r(g, 206, 109, 28, FLOOR_AT - 109, "#3a281d");
  r(g, 206, 109, 28, 1, "#2b1e17");
  r(g, 208, 120, 24, 1, "#2b1e17");
  r(g, 218, 114, 4, 1, "#7a5a3a");
  r(g, 218, 126, 4, 1, "#7a5a3a");
  // the laptop, turned to the room: lid, keyboard, the space bar
  r(g, SCR.x - 2, SCR.y - 2, SCR.w + 4, SCR.h + 4, "#16171b");
  r(g, SCR.x - 4, 96, SCR.w + 8, 1, "#2a2c31");
  r(g, SCR.x - 5, 97, SCR.w + 10, 3, "#22242a");
  for (let x = SCR.x - 3; x < SCR.x + SCR.w + 3; x += 3) r(g, x, 97, 2, 1, "#3a3d45");
  r(g, 157, 99, 14, 1, "#4a4d56");
  // its screen, lit: the music software, in a few pixels
  paintDawPixels(g, SCR.x, SCR.y, SCR.w, SCR.h);
  // headphones put down beside it
  r(g, 135, 96, 7, 1, "#1c1c22");
  r(g, 134, 97, 2, 3, "#1c1c22");
  r(g, 141, 97, 2, 3, "#1c1c22");
  r(g, 134, 98, 2, 2, "#33333c");
  // the desk chair, empty, pulled up to the desk
  limb(g, [104, 118], [100, 86], 4, "#18171c");
  r(g, 98, 84, 5, 6, "#1e1d22");
  r(g, 96, 117, 28, 4, "#1e1d22");
  r(g, 108, 121, 3, 16, "#141317");
  r(g, 96, 137, 28, 2, "#141317");
  for (const x of [96, 108, 121]) r(g, x, 139, 3, 2, "#0d0c10");
  r(g, 104, 108, 12, 2, "#1e1d22");
  r(g, 112, 110, 2, 7, "#1e1d22");
  // a mug, a speaker, the lamp
  r(g, 190, 94, 5, 6, "#8e3a2b");
  r(g, 195, 96, 1, 2, "#8e3a2b");
  r(g, 198, 86, 8, 14, "#141417");
  r(g, 200, 91, 4, 4, "#26262b");
  r(g, 216, 97, 10, 3, "#1c1a1e");
  r(g, 220, 80, 1, 17, "#1c1a1e");
  r(g, 212, 80, 9, 1, "#1c1a1e");
  r(g, 208, 76, 10, 5, "#c9a96a");
  r(g, 209, 81, 8, 1, "#fff2c9");
  return c;
}

/** The lamp's warmth, and the dark gathering in the corners. */
function paintLight() {
  const c = canvas(RW, RH);
  const g = c.getContext("2d")!;
  g.translate(0, OY);
  const warm = g.createRadialGradient(212, 84, 2, 212, 84, 150);
  warm.addColorStop(0, "rgba(255, 210, 140, 0.30)");
  warm.addColorStop(0.4, "rgba(255, 190, 110, 0.10)");
  warm.addColorStop(1, "rgba(255, 190, 110, 0)");
  g.fillStyle = warm;
  g.fillRect(0, -OY, RW, RH);
  // the screen's cool light on the desk and the wall
  const cool = g.createRadialGradient(SCR.x + SCR.w / 2, SCR.y + SCR.h / 2, 4, SCR.x + SCR.w / 2, SCR.y + SCR.h / 2, 44);
  cool.addColorStop(0, "rgba(150, 170, 230, 0.16)");
  cool.addColorStop(1, "rgba(150, 170, 230, 0)");
  g.fillStyle = cool;
  g.fillRect(0, -OY, RW, RH);
  const dark = g.createRadialGradient(150, 96, 50, 150, 96, 200);
  dark.addColorStop(0, "rgba(8, 8, 14, 0)");
  dark.addColorStop(1, "rgba(8, 8, 14, 0.6)");
  g.fillStyle = dark;
  g.fillRect(0, -OY, RW, RH);
  return c;
}

export interface Room {
  canvas: HTMLCanvasElement;
  setCover: (img: HTMLImageElement) => void;
}

export function createRoom(): Room {
  const out = canvas(RW, RH);
  const g = out.getContext("2d")!;
  const light = paintLight();
  const paint = (cover: HTMLImageElement | null) => {
    g.clearRect(0, 0, RW, RH);
    g.drawImage(paintBack(cover), 0, 0);
    g.drawImage(light, 0, 0);
  };
  paint(null);
  return { canvas: out, setCover: paint };
}
