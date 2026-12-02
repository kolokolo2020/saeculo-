// The intro's picture: the block at night, in the game's pixels, and one
// straight push in. One tall strip (the sky, the skyline, your building and
// the street) is painted once at its own small size, and so is the room
// behind the lit window (room.ts). The camera starts across the street,
// the building in view, and goes straight in: to the lit window, through
// the glass, across the room to the laptop on the desk, and into its
// screen, where the music software is open on a finished beat (daw.ts),
// drawn sharp, live. Then the screen gives way to the desktop underneath.
// One camera, in the room's pixels: the strip is drawn through the same
// camera, scaled to where the window shows the room. Times are in ms from
// when the intro opens.

import { ALBUM } from "@/data/tracks";
import { drawDaw } from "./daw";
import { createRoom, FLOOR, FLOOR_Y, PEEK, RH, RW, SCREEN, WALL } from "./room";

export const T = {
  /** The camera starts in. */
  push: 450,
  /** The screen fills the view, and starts giving way to the desktop. */
  open: 6000,
  /** The desktop. */
  end: 6900,
} as const;

/** The strip, in its own pixels. */
const SW = 560;
const SH = 430;
/** Your building and the lit window (strip px). */
const BX = 220;
const BW = 120;
const ROOF = 168;
const STOREY = 44;
const WIN = { x: 271, y: 222, w: 18, h: 24 };
const STREET = 360;
const ROAD = 372;
/** Where the camera starts (strip px): the window a little above the middle. */
const START_Y = 262;
/** Room px per strip px, through the window. */
const S = PEEK.w / WIN.w;
/** A strip point, in the room's px. */
const toRoom = (x: number, y: number): [number, number] => [PEEK.x + (x - WIN.x) * S, PEEK.y + (y - WIN.y) * S];

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};


function hash(a: number, b: number) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

type G = CanvasRenderingContext2D;
const r = (g: G, x: number, y: number, w: number, h: number, c: string) => {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
};

// ------------------------------------------------------------ the strip

/** Windows across the way that can go on and off: [x, y, w, h, colour]. */
type Spot = [number, number, number, number];

function paintBrick(g: G, x: number, y: number, w: number, h: number, base: string, line: string, seed: number) {
  r(g, x, y, w, h, base);
  for (let yy = y + 3; yy < y + h; yy += 4) r(g, x, yy, w, 1, line);
  for (let yy = y; yy < y + h; yy += 4) {
    const off = ((yy - y) / 4) % 2 ? 4 : 0;
    for (let xx = x + off; xx < x + w; xx += 8) if (hash(xx + seed, yy) > 0.35) r(g, xx, yy, 1, 3, line);
  }
}

function paintStrip(spots: Spot[]) {
  const c = canvas(SW, SH);
  const g = c.getContext("2d")!;

  // sky (the roof's colours, from the game)
  const sky = g.createLinearGradient(0, 0, 0, 230);
  sky.addColorStop(0, "#070b1c");
  sky.addColorStop(1, "#1c2442");
  g.fillStyle = sky;
  g.fillRect(0, 0, SW, SH);
  for (let i = 0; i < 70; i++) r(g, Math.floor(hash(i, 3) * SW), Math.floor(hash(i, 7) * 150), 1, 1, hash(i, 9) > 0.65 ? "#c9d2ef" : "#4d5884");
  // the moon
  r(g, 372, 34, 9, 9, "#dfe5f5");
  r(g, 371, 36, 11, 5, "#dfe5f5");
  r(g, 374, 33, 5, 11, "#dfe5f5");
  r(g, 376, 37, 2, 2, "#c3cbe2");

  // the skyline, far off
  let x = 0;
  let i = 0;
  while (x < SW) {
    const bw = 12 + Math.floor(hash(i, 1) * 26);
    const top = 120 + Math.floor(hash(i, 2) * 60);
    r(g, x, top, bw, SH - top, i % 2 ? "#0e1226" : "#11162c");
    for (let wy = top + 4; wy < 230; wy += 6)
      for (let wx = x + 3; wx < x + bw - 3; wx += 5) {
        const h = hash(wx, wy);
        if (h > 0.86) r(g, wx, wy, 2, 2, "#c9a35f");
        else if (h > 0.8) spots.push([wx, wy, 2, 2]);
      }
    x += bw + 1;
    i++;
  }

  // the neighbours: taller on the left, lower on the right
  const neighbour = (x0: number, w: number, top: number, base: string, line: string, seed: number) => {
    paintBrick(g, x0, top, w, STREET - top, base, line, seed);
    r(g, x0, top - 3, w, 3, "#1b1620");
    for (let fy = top + 12; fy < STREET - 40; fy += STOREY)
      for (let wx = x0 + 9; wx < x0 + w - 16; wx += 26) {
        r(g, wx - 1, fy - 1, 16, 22, "#1a1419");
        r(g, wx, fy, 14, 20, "#0c0f19");
        r(g, wx, fy, 14, 1, "#151b2c");
        const h = hash(wx + seed, fy);
        if (h > 0.84) {
          r(g, wx, fy, 14, 20, "#6b5232");
          r(g, wx + 1, fy + 1, 12, 18, "#8a6a3c");
        } else if (h > 0.62) spots.push([wx, fy, 14, 20]);
        r(g, wx - 2, fy + 20, 18, 2, "#3a3140");
      }
  };
  neighbour(96, BX - 96 - 1, 132, "#2c2129", "#251b23", 11);
  neighbour(BX + BW + 1, 120, 196, "#26242e", "#201e27", 29);
  neighbour(0, 95, 176, "#231d27", "#1d1820", 47);
  neighbour(BX + BW + 122, SW - (BX + BW + 122), 150, "#2a2129", "#231b22", 63);

  // your building
  paintBrick(g, BX, ROOF, BW, STREET - ROOF, "#3d2a2b", "#332325", 5);
  // cornice and a water tank on the roof
  r(g, BX - 3, ROOF - 5, BW + 6, 5, "#4a3a3e");
  r(g, BX - 3, ROOF - 1, BW + 6, 1, "#2a1f22");
  r(g, BX + 82, ROOF - 27, 20, 20, "#2a2224");
  r(g, BX + 80, ROOF - 30, 24, 4, "#3a3033");
  r(g, BX + 84, ROOF - 8, 2, 4, "#1d1719");
  r(g, BX + 98, ROOF - 8, 2, 4, "#1d1719");
  for (let k = 0; k < 4; k++) r(g, BX + 82, ROOF - 23 + k * 5, 20, 1, "#221b1d");

  // three floors of windows (the middle one, in the middle, is lit)
  const cols = [236, 271, 306];
  for (let f = 0; f < 3; f++) {
    const wy = ROOF + 10 + f * STOREY;
    for (const wx of cols) {
      r(g, wx - 2, wy - 3, 22, 3, "#4a3a3e"); // lintel
      r(g, wx - 1, wy - 1, 20, 26, "#1e1518");
      if (wx === WIN.x && wy === WIN.y) continue; // the lit one is drawn live
      r(g, wx, wy, 18, 24, "#0c0f1a");
      r(g, wx, wy, 18, 9, "#101528");
      r(g, wx + 2, wy + 2, 1, 5, "#1e2640");
      r(g, wx, wy + 9, 18, 1, "#2a2026");
      if (hash(wx, wy) > 0.55) spots.push([wx, wy + 10, 18, 14]);
      r(g, wx - 2, wy + 24, 22, 2, "#4a4150"); // sill
    }
  }
  r(g, WIN.x - 2, WIN.y + 24, 22, 2, "#4a4150");

  // the fire escape, in front of the right-hand windows
  const fx = 300;
  for (let f = 0; f < 3; f++) {
    const py = ROOF + 36 + f * STOREY;
    r(g, fx, py, 32, 2, "#17141a");
    r(g, fx, py - 9, 32, 1, "#17141a");
    for (let k = 0; k <= 32; k += 4) r(g, fx + k, py - 9, 1, 9, "#17141a");
    if (f < 2) for (let k = 0; k < 34; k++) r(g, fx + 4 + Math.floor((k * 22) / 34), py + 2 + k, 2, 1, "#17141a");
  }
  // up to the roof
  r(g, fx + 28, ROOF - 6, 1, 42, "#17141a");
  r(g, fx + 32, ROOF - 6, 1, 42, "#17141a");
  for (let k = ROOF - 4; k < ROOF + 36; k += 4) r(g, fx + 28, k, 5, 1, "#17141a");

  // the ground floor: the door, a light over it, shutters
  const gy = ROOF + 3 * STOREY + 8;
  r(g, BX, gy - 4, BW, 3, "#4a3a3e");
  r(g, 270, gy + 10, 20, STREET - gy - 10, "#1d140f");
  r(g, 272, gy + 12, 16, STREET - gy - 12, "#4a3325");
  r(g, 273, gy + 13, 6, 10, "#2c1f17");
  r(g, 281, gy + 13, 6, 10, "#2c1f17");
  r(g, 285, gy + 28, 2, 2, "#c9a96a");
  r(g, 277, gy + 4, 6, 3, "#c9a96a");
  for (const sx of [230, 300]) {
    r(g, sx, gy + 12, 30, 34, "#2a2a30");
    for (let k = gy + 14; k < gy + 46; k += 3) r(g, sx, k, 30, 1, "#222228");
  }
  r(g, BX + 2, STREET - 6, BW - 4, 6, "#2a2124");

  // pavement, kerb, road
  r(g, 0, STREET, SW, ROAD - STREET, "#2a2b33");
  for (let k = 8; k < SW; k += 24) r(g, k, STREET, 1, ROAD - STREET, "#23242b");
  r(g, 0, ROAD - 2, SW, 2, "#3a3b45");
  r(g, 0, ROAD, SW, SH - ROAD, "#16171f");
  for (let k = 10; k < SW; k += 40) r(g, k, ROAD + 22, 18, 2, "#4a4a3e");
  // puddles
  for (const [px, pw] of [[140, 26], [330, 18], [452, 30]]) {
    r(g, px, ROAD + 9, pw, 3, "#202538");
    r(g, px + 4, ROAD + 9, pw / 2, 1, "#2e3654");
  }

  // the streetlamp, on the pavement to the left
  const lx = 204;
  r(g, lx, 288, 2, STREET - 288 + 4, "#121216");
  r(g, lx - 2, STREET - 4, 6, 4, "#121216");
  r(g, lx, 288, 14, 2, "#121216");
  r(g, lx + 10, 290, 8, 3, "#121216");
  r(g, lx + 11, 293, 6, 1, "#f2d79a");
  // its pool of light on the pavement and the wall
  const pool = g.createRadialGradient(lx + 14, 296, 1, lx + 14, 330, 60);
  pool.addColorStop(0, "rgba(242, 200, 130, 0.28)");
  pool.addColorStop(1, "rgba(242, 200, 130, 0)");
  g.fillStyle = pool;
  g.fillRect(lx - 60, 290, 150, ROAD - 290 + 10);

  return c;
}

// ------------------------------------------------------------ the camera

/** A cubic from (t0, a) to (t1, b) leaving at speed v0 and arriving at v1 (per ms). */
function hermite(t: number, t0: number, t1: number, a: number, b: number, v0: number, v1: number) {
  const d = t1 - t0;
  const k = clamp((t - t0) / d);
  const k2 = k * k;
  const k3 = k2 * k;
  return (2 * k3 - 3 * k2 + 1) * a + (k3 - 2 * k2 + k) * d * v0 + (-2 * k3 + 3 * k2) * b + (k3 - k2) * d * v1;
}

export type Shot = "outside" | "room" | "screen";

export interface Scene {
  /** Draw intro time `t` (ms); says where the camera is. */
  frame: (t: number) => Shot;
  /** The still picture (reduced motion): the screen, close up. */
  still: () => void;
  resize: () => void;
  destroy: () => void;
}

/** When the camera's through the glass (ms). */
const AT_WINDOW = 3000;

/** `onChange`: something drawn once has changed (the cover came in), for a still picture to redraw. */
export function createScene(el: HTMLCanvasElement, onChange?: () => void): Scene {
  const g = el.getContext("2d")!;
  const spots: Spot[] = [];
  const strip = paintStrip(spots);
  const room = createRoom();
  let alive = true;
  const cover = new Image();
  cover.decoding = "async";
  cover.onload = () => {
    if (!alive) return;
    room.setCover(cover);
    onChange?.();
  };
  // it hangs on the wall 24 room pixels square: a small copy from the image
  // optimiser (under 1 KB), not the 1200px original
  cover.src = `/_next/image?url=${encodeURIComponent(ALBUM.cover)}&w=64&q=90`;
  const face = getComputedStyle(document.documentElement).getPropertyValue("--nf-ui").trim() || "sans-serif";

  let Wd = 1;
  let Hd = 1;
  // the camera's stops, in device px per room px (as logs) and room px
  let L0 = 0;
  let Lw = 0;
  let Ls = 0;
  let Le = 0;
  let C0: [number, number] = [0, 0];
  const Cw = toRoom(WIN.x + WIN.w / 2, WIN.y + WIN.h / 2);
  const Cs: [number, number] = [SCREEN.x + SCREEN.w / 2, SCREEN.y + SCREEN.h / 2];

  const resize = () => {
    const box = el.getBoundingClientRect();
    const W = Math.max(1, box.width || window.innerWidth);
    const H = Math.max(1, box.height || window.innerHeight);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    el.width = Wd = Math.round(W * dpr);
    el.height = Hd = Math.round(H * dpr);
    // from across the street: the sky to the street on a phone, a floor or two less on a wide screen
    const z0 = Math.max(2, Math.round(Math.min(H / 190, W / 136)));
    const vh = H / z0;
    C0 = toRoom(SW / 2, clamp(START_Y, vh / 2, SH - vh / 2));
    L0 = Math.log((z0 * dpr) / S);
    // the window's frame just gone past the edges
    Lw = Math.log(Math.max(Wd / PEEK.w, Hd / PEEK.h) * 1.12);
    // the whole screen in view, then on in while it opens
    Ls = Math.max(Lw + 0.3, Math.log(Math.min(Wd / SCREEN.w, Hd / SCREEN.h) * 0.98));
    Le = Ls + Math.log(1.3);
  };
  resize();

  /** The camera at time t: log zoom (device px per room px). */
  function zoomAt(t: number) {
    if (t <= T.push) return L0;
    const vw = ((Ls - Lw) / (T.open - AT_WINDOW)) * 1.3;
    const vo = ((Le - Ls) / (T.end - T.open)) * 0.9;
    if (t < AT_WINDOW) return hermite(t, T.push, AT_WINDOW, L0, Lw, 0, vw);
    if (t < T.open) return hermite(t, AT_WINDOW, T.open, Lw, Ls, vw, vo);
    return hermite(t, T.open, T.end, Ls, Le, vo, vo * 0.6);
  }

  /** Where it looks (room px), at log zoom L: straight on at the window, then straight on at the screen. */
  function centreAt(L: number): [number, number] {
    const z = Math.exp(L);
    const along = (a: number, b: number) => clamp((1 / Math.exp(a) - 1 / z) / (1 / Math.exp(a) - 1 / Math.exp(b)));
    if (L <= Lw) {
      const w = along(L0, Lw);
      return [C0[0] + (Cw[0] - C0[0]) * w, C0[1] + (Cw[1] - C0[1]) * w];
    }
    const w = along(Lw, Ls);
    return [Cw[0] + (Cs[0] - Cw[0]) * w, Cw[1] + (Cs[1] - Cw[1]) * w];
  }

  function drawOutside(t: number, z: number, c: [number, number]) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.imageSmoothingEnabled = false;
    r(g, 0, 0, Wd, Hd, "#070b1c");
    const k = S * z;
    // whole device pixels while it rests, so the pixels stay even
    const snap = t <= T.push ? Math.round : (v: number) => v;
    g.setTransform(k, 0, 0, k, snap((PEEK.x - WIN.x * S - c[0]) * z + Wd / 2), snap((PEEK.y - WIN.y * S - c[1]) * z + Hd / 2));
    g.drawImage(strip, 0, 0);

    // windows across the way, going on and off now and then
    for (let i = 0; i < spots.length; i++) {
      const [x, y, w, h] = spots[i];
      const period = 5000 + hash(i, 5) * 9000;
      const phase = (t + hash(i, 6) * period) % period;
      if (phase < period * 0.22) {
        r(g, x, y, w, h, w > 4 ? "#6b5232" : "#c9a35f");
        if (w > 4) r(g, x + 1, y + 1, w - 2, h - 2, "#8a6a3c");
      }
    }

    // the lit window: the room through it (drawn sharp over this, in drawRoom)
    g.drawImage(room.canvas, PEEK.x, PEEK.y, PEEK.w, PEEK.h, WIN.x, WIN.y, WIN.w, WIN.h);

    // the glow the window throws out onto the bricks
    const glow = g.createRadialGradient(WIN.x + WIN.w / 2, WIN.y + WIN.h / 2, 4, WIN.x + WIN.w / 2, WIN.y + WIN.h / 2, 34);
    glow.addColorStop(0, "rgba(255, 196, 120, 0.16)");
    glow.addColorStop(1, "rgba(255, 196, 120, 0)");
    g.fillStyle = glow;
    g.fillRect(WIN.x - 34, WIN.y - 34, WIN.w + 68, WIN.h + 68);

    drawCar(t);
  }

  /** The glass and the sash, over the room, going as the camera gets to them. */
  function drawGlass(z: number, c: [number, number], alpha: number) {
    const k = S * z;
    g.setTransform(k, 0, 0, k, (PEEK.x - WIN.x * S - c[0]) * z + Wd / 2, (PEEK.y - WIN.y * S - c[1]) * z + Hd / 2);
    g.globalAlpha = alpha;
    const sg = g.createLinearGradient(WIN.x, WIN.y, WIN.x + WIN.w, WIN.y + WIN.h);
    sg.addColorStop(0, "rgba(255, 236, 200, 0.07)");
    sg.addColorStop(1, "rgba(255, 236, 200, 0)");
    g.fillStyle = sg;
    g.fillRect(WIN.x, WIN.y, WIN.w, WIN.h);
    r(g, WIN.x, WIN.y, WIN.w, 1.5, "#d9c49a"); // the blind, pulled up
    r(g, WIN.x, WIN.y + 12, WIN.w, 0.6, "#2a2026"); // the sash
    g.globalAlpha = 1;
  }

  /** Inside: the room, then the screen, sharp. */
  function drawRoom(t: number, z: number, c: [number, number], inWindow: boolean) {
    const ox = Wd / 2 - c[0] * z;
    const oy = Hd / 2 - c[1] * z;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.save();
    if (inWindow) {
      // still outside: only what the window shows
      g.beginPath();
      g.rect(ox + PEEK.x * z, oy + PEEK.y * z, PEEK.w * z, PEEK.h * z);
      g.clip();
    }
    // past the room's edges: more wall, more floor, in the dark
    const floor = Math.max(0, Math.min(Hd, oy + FLOOR_Y * z));
    r(g, 0, 0, Wd, floor, WALL);
    r(g, 0, floor, Wd, Hd - floor, FLOOR);
    g.imageSmoothingEnabled = false;
    g.drawImage(room.canvas, ox, oy, RW * z, RH * z);
    drawDaw(g, ox + SCREEN.x * z, oy + SCREEN.y * z, SCREEN.w * z, SCREEN.h * z, t, face);
    g.restore();
  }

  /** One car, left to right, its headlights across the ground floor. */
  function drawCar(t: number) {
    const k = (t - 300) / 2000;
    if (k < 0 || k > 1) return;
    const x = -60 + k * (SW + 120);
    const y = ROAD + 8;
    // the beam on the road, and its light swinging across the wall
    const beam = g.createLinearGradient(x + 36, 0, x + 110, 0);
    beam.addColorStop(0, "rgba(255, 244, 214, 0.32)");
    beam.addColorStop(1, "rgba(255, 244, 214, 0)");
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(x + 36, y + 4);
    g.lineTo(x + 110, y - 4);
    g.lineTo(x + 110, y + 16);
    g.closePath();
    g.fill();
    const wall = g.createRadialGradient(x + 80, STREET - 24, 2, x + 80, STREET - 24, 40);
    wall.addColorStop(0, "rgba(255, 244, 214, 0.14)");
    wall.addColorStop(1, "rgba(255, 244, 214, 0)");
    g.fillStyle = wall;
    g.fillRect(x + 40, STREET - 64, 80, 64);
    // the car
    r(g, x, y, 38, 8, "#1b2030");
    r(g, x + 8, y - 5, 20, 5, "#1b2030");
    r(g, x + 10, y - 4, 7, 4, "#3a4566");
    r(g, x + 19, y - 4, 7, 4, "#3a4566");
    r(g, x + 36, y + 2, 2, 2, "#fff4d6");
    r(g, x, y + 2, 1, 2, "#b3261e");
    r(g, x + 5, y + 7, 6, 3, "#0a0a0d");
    r(g, x + 27, y + 7, 6, 3, "#0a0a0d");
  }

  function frame(t: number): Shot {
    const L = zoomAt(t);
    const z = Math.exp(L);
    const c = centreAt(L);
    // through the glass: the room, sharp, in the window; then only the room, once its frame's gone past the edges
    const outside = L < Lw - Math.log(1.12);
    if (outside) drawOutside(t, z, c);
    drawRoom(t, z, c, outside);
    const glass = 1 - smooth(Lw - 0.7, Lw - 0.15, L);
    if (glass > 0) drawGlass(z, c, glass);

    // the dark at the edges, going as the screen fills the view
    g.setTransform(1, 0, 0, 1, 0, 0);
    const edges = 1 - smooth(Lw, Ls, L);
    if (edges > 0) {
      const edge = g.createRadialGradient(Wd / 2, Hd / 2, Math.min(Wd, Hd) * 0.35, Wd / 2, Hd / 2, Math.max(Wd, Hd) * 0.75);
      edge.addColorStop(0, "rgba(8, 8, 14, 0)");
      edge.addColorStop(1, `rgba(8, 8, 14, ${(0.6 * edges).toFixed(3)})`);
      g.fillStyle = edge;
      g.fillRect(0, 0, Wd, Hd);
    }

    // and the screen gives way to the desktop underneath
    const open = smooth(T.open, T.end - 80, t);
    if (open > 0) {
      g.globalCompositeOperation = "destination-out";
      g.globalAlpha = open;
      g.fillRect(0, 0, Wd, Hd);
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 1;
    }
    return t >= T.open ? "screen" : L >= Lw - 0.25 ? "room" : "outside";
  }

  return {
    frame,
    still: () => {
      frame(T.open - 1);
    },
    resize,
    destroy: () => {
      alive = false;
      cover.onload = null;
    },
  };
}
