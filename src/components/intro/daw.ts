// The laptop's screen in the intro: music software open on a finished beat,
// the arrangement view. A bar along the top (the beat's name, tempo and key,
// the transport, the time), the bar ruler, and nine tracks, the instruments
// at the top, then the bass, then the drums, each with its clips across 32
// bars: notes in the instrument and bass clips, the 808's waveform, the
// drum hits. The playhead runs along at the beat's tempo. Drawn straight
// onto the intro's canvas in device pixels, at whatever size the camera
// shows the screen, so it's sharp all the way in; when it's small, only
// the blocks of colour.

import { TRACKS } from "@/data/tracks";

type G = CanvasRenderingContext2D;

const BEAT = TRACKS[0];
const BPM = BEAT?.bpm ?? 140;
/** The bars shown, and the bar the playhead starts on. */
const BARS = 32;
const START_BAR = 9;

type Kind = "notes" | "wave" | "kick" | "snare" | "hats" | "perc";
interface Lane {
  name: string;
  group: "inst" | "bass" | "drums";
  color: string;
  kind: Kind;
  /** [from bar, to bar) */
  clips: [number, number][];
  /** Notes: how high up the clip they sit (0 low – 1 high), how busy. */
  pitch?: number;
  busy?: number;
}

const LANES: Lane[] = [
  { name: "Keys", group: "inst", color: "#c9a35f", kind: "notes", clips: [[1, 9], [9, 17], [17, 25], [25, 33]], pitch: 0.55, busy: 0.5 },
  { name: "Strings", group: "inst", color: "#c07a5c", kind: "notes", clips: [[9, 17], [17, 25], [29, 33]], pitch: 0.7, busy: 0.2 },
  { name: "Lead", group: "inst", color: "#d6b98a", kind: "notes", clips: [[17, 21], [21, 25], [29, 33]], pitch: 0.8, busy: 0.7 },
  { name: "Bass", group: "bass", color: "#8a78c2", kind: "notes", clips: [[9, 17], [17, 25], [25, 33]], pitch: 0.25, busy: 0.35 },
  { name: "808", group: "bass", color: "#6b67b0", kind: "wave", clips: [[9, 17], [17, 25], [29, 33]] },
  { name: "Kick", group: "drums", color: "#4f8f72", kind: "kick", clips: [[5, 9], [9, 17], [17, 25], [29, 33]] },
  { name: "Snare", group: "drums", color: "#5d9c80", kind: "snare", clips: [[9, 17], [17, 25], [29, 33]] },
  { name: "Hi-hat", group: "drums", color: "#72ab8f", kind: "hats", clips: [[5, 9], [9, 17], [17, 25], [25, 33]] },
  { name: "Perc", group: "drums", color: "#4b8079", kind: "perc", clips: [[17, 25]] },
];

const GROUP_NAME = { inst: "INSTRUMENTS", bass: "BASS", drums: "DRUMS" } as const;

const BG = "#15151b";
const PANEL = "#1d1d25";
const LINE = "#2a2a35";
const TEXT = "#d9d3c9";
const DIM = "#8a8597";

function hash(a: number, b: number) {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A colour a shade lighter or darker (k > 0 lighter). */
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k));
  return `rgb(${f(n >> 16)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
}

/** Where the playhead is (in bars from 1) at intro time `t` ms. */
export function playheadAt(t: number) {
  return START_BAR + ((t / 1000) * BPM) / 240;
}

/** The hits in one bar of a drum lane: [16th step, velocity]. */
function hits(kind: Kind, bar: number): [number, number][] {
  const out: [number, number][] = [];
  if (kind === "kick") {
    for (const s of [0, 6, 10]) out.push([s, 1]);
    if (bar % 2 === 0) out.push([13, 0.7]);
  } else if (kind === "snare") {
    out.push([4, 1], [12, 1]);
    if (bar % 4 === 0) out.push([15, 0.55]);
  } else if (kind === "hats") {
    for (let s = 0; s < 16; s += 2) out.push([s, s % 4 === 0 ? 0.9 : 0.55]);
    if (bar % 2) out.push([7, 0.4], [15, 0.45]);
  } else if (kind === "perc") {
    for (let s = 0; s < 16; s++) if (hash(s, bar * 7) > 0.72) out.push([s, 0.4 + hash(s, bar) * 0.5]);
  }
  return out;
}

/** Draw the screen into the device-px rect (x, y, w, h) at intro time `t` ms. */
export function drawDaw(g: G, x: number, y: number, w: number, h: number, t: number, face: string) {
  if (w < 2 || h < 2) return;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.fillStyle = BG;
  g.fillRect(x, y, w, h);

  const detail = w >= 140; // text and the small things
  const fine = w >= 420; // notes, hits, waveforms
  const u = w / 100; // one hundredth of the screen's width

  // the layout
  const topH = Math.max(1, h * 0.085);
  const rulerH = Math.max(1, h * 0.05);
  const footH = Math.max(1, h * 0.045);
  const listW = w * 0.19;
  const ax = x + listW;
  const aw = w - listW;
  const ay = y + topH + rulerH;
  const ah = h - topH - rulerH - footH;
  const rowH = ah / LANES.length;
  const barW = aw / BARS;
  const bx = (bar: number) => ax + (bar - 1) * barW;
  const head = playheadAt(t);
  const font = (px: number, weight = 400) => `${weight} ${px.toFixed(1)}px ${face}`;

  // ---- the top bar
  g.fillStyle = PANEL;
  g.fillRect(x, y, w, topH);
  g.fillStyle = LINE;
  g.fillRect(x, y + topH - Math.max(1, u * 0.12), w, Math.max(1, u * 0.12));
  if (detail) {
    const mid = y + topH / 2;
    g.textBaseline = "middle";
    g.textAlign = "left";
    g.fillStyle = TEXT;
    g.font = font(topH * 0.42, 500);
    g.fillText(BEAT?.title ?? "saeculo", x + u * 1.6, mid);
    // the transport: stop, play (on), record
    const tx = x + w * 0.4;
    const s = topH * 0.32;
    g.fillStyle = DIM;
    g.fillRect(tx - s * 3, mid - s / 2, s, s);
    g.fillStyle = "#9fd4b4";
    g.beginPath();
    g.moveTo(tx - s * 0.4, mid - s * 0.6);
    g.lineTo(tx + s * 0.7, mid);
    g.lineTo(tx - s * 0.4, mid + s * 0.6);
    g.closePath();
    g.fill();
    g.fillStyle = "#8e4a42";
    g.beginPath();
    g.arc(tx + s * 2.6, mid, s * 0.5, 0, Math.PI * 2);
    g.fill();
    // the time: bar . beat . sixteenth, in an LCD
    const beat = (head - 1) * 4;
    const time = `${String(Math.floor(head)).padStart(3, "0")}.${Math.floor(beat % 4) + 1}.${Math.floor((beat * 4) % 4) + 1}`;
    const lx = x + w * 0.5;
    const lw = w * 0.13;
    g.fillStyle = "#0f1012";
    g.fillRect(lx, y + topH * 0.2, lw, topH * 0.6);
    g.fillStyle = "#b9d7a8";
    g.font = font(topH * 0.38, 500);
    g.textAlign = "center";
    g.fillText(time, lx + lw / 2, mid);
    // tempo and key
    g.textAlign = "right";
    g.fillStyle = DIM;
    g.font = font(topH * 0.34);
    g.fillText(`${BPM} BPM   ${BEAT?.key ?? ""}   4/4`, x + w - u * 1.6, mid);
  }

  // ---- the ruler: bar numbers, every fourth
  g.fillStyle = "#191920";
  g.fillRect(x, y + topH, w, rulerH);
  if (detail) {
    g.fillStyle = DIM;
    g.font = font(rulerH * 0.55);
    g.textAlign = "left";
    g.textBaseline = "middle";
    for (let b = 1; b <= BARS; b += 4) g.fillText(String(b), bx(b) + u * 0.3, y + topH + rulerH / 2);
  }
  // the loop brace over the hook
  g.fillStyle = "rgba(201, 163, 95, 0.35)";
  g.fillRect(bx(17), y + topH + rulerH * 0.72, barW * 8, rulerH * 0.28);

  // ---- the grid behind the clips
  for (let b = 1; b <= BARS; b++) {
    g.fillStyle = b % 4 === 1 ? "#24242e" : "#1c1c23";
    g.fillRect(bx(b), ay, Math.max(1, u * 0.08), ah);
  }

  // ---- the lanes
  for (let i = 0; i < LANES.length; i++) {
    const lane = LANES[i];
    const ry = ay + i * rowH;
    const first = i === 0 || LANES[i - 1].group !== lane.group;
    // the row line, heavier between groups
    g.fillStyle = first ? "#34343f" : LINE;
    g.fillRect(x, ry, w, Math.max(1, first ? u * 0.18 : u * 0.08));

    // the name, its colour, mute and solo, a level meter
    g.fillStyle = i % 2 ? "#1b1b22" : "#1e1e26";
    g.fillRect(x, ry + Math.max(1, u * 0.08), listW - Math.max(1, u * 0.1), rowH - Math.max(1, u * 0.08));
    g.fillStyle = lane.color;
    g.fillRect(x, ry + rowH * 0.12, Math.max(1, u * 0.7), rowH * 0.76);
    const playing = lane.clips.some(([a, b]) => head >= a && head < b);
    if (detail) {
      g.textBaseline = "middle";
      g.textAlign = "left";
      if (first && fine) {
        g.fillStyle = DIM;
        g.font = font(rowH * 0.2, 600);
        g.fillText(GROUP_NAME[lane.group], x + u * 1.8, ry + rowH * 0.24);
      }
      g.fillStyle = TEXT;
      g.font = font(rowH * 0.32, 500);
      g.fillText(lane.name, x + u * 1.8, ry + rowH * (first && fine ? 0.6 : 0.5));
      // mute, solo
      const bs = rowH * 0.3;
      for (const [k, label] of ["M", "S"].entries()) {
        const sx = x + listW - u * 6.2 + k * (bs + u * 0.5);
        g.fillStyle = "#2a2a34";
        g.fillRect(sx, ry + rowH / 2 - bs / 2, bs, bs);
        if (fine) {
          g.fillStyle = DIM;
          g.font = font(bs * 0.7, 600);
          g.textAlign = "center";
          g.fillText(label, sx + bs / 2, ry + rowH / 2 + bs * 0.04);
          g.textAlign = "left";
        }
      }
      // the meter: moves with the beat while the lane's playing
      const mx = x + listW - u * 1.7;
      const mh = rowH * 0.7;
      g.fillStyle = "#121216";
      g.fillRect(mx, ry + rowH * 0.15, u * 0.7, mh);
      if (playing) {
        const step = Math.floor((head - 1) * 8);
        const lv = 0.45 + 0.5 * hash(i, step) * (lane.group === "drums" && step % 2 ? 0.5 : 1);
        g.fillStyle = lv > 0.85 ? "#d6b45f" : "#7fbf8f";
        g.fillRect(mx, ry + rowH * 0.15 + mh * (1 - lv), u * 0.7, mh * lv);
      }
    }

    // the clips
    for (const [a, b] of lane.clips) {
      const cx = bx(a) + Math.max(0.5, u * 0.1);
      const cw = (b - a) * barW - Math.max(1, u * 0.2);
      const cy = ry + rowH * 0.08;
      const ch = rowH * 0.84;
      g.fillStyle = shade(lane.color, -0.45);
      g.fillRect(cx, cy, cw, ch);
      // the clip's header strip, in its colour
      const hh = fine ? ch * 0.22 : ch * 0.3;
      g.fillStyle = lane.color;
      g.fillRect(cx, cy, cw, hh);
      if (fine) {
        g.fillStyle = shade(lane.color, -0.75);
        g.font = font(hh * 0.78, 600);
        g.textBaseline = "middle";
        g.textAlign = "left";
        g.fillText(lane.name, cx + u * 0.4, cy + hh / 2 + hh * 0.04);
      }
      const iy = cy + hh;
      const ih = ch - hh;
      g.fillStyle = shade(lane.color, 0.35);
      if (!fine) {
        // from far off: a band of the clip's content
        g.globalAlpha = 0.45;
        g.fillRect(cx, iy + ih * 0.35, cw, ih * 0.3);
        g.globalAlpha = 1;
        continue;
      }
      for (let bar = a; bar < b; bar++) {
        const x0 = bx(bar);
        if (lane.kind === "notes") {
          // a phrase that repeats every two bars, with a few changes
          const steps = 8;
          for (let s = 0; s < steps; s++) {
            const key = (bar % 2) * 31 + s + i * 101;
            if (hash(key, 3) > (lane.busy ?? 0.5) && s % 4 !== 0) continue;
            const len = 1 + Math.floor(hash(key, 5) * (lane.busy! < 0.3 ? 6 : 2));
            const p = Math.min(0.92, Math.max(0.04, (lane.pitch ?? 0.5) + (hash(key, 7) - 0.5) * 0.5));
            const ny = iy + ih * (1 - p) - ih * 0.05;
            g.fillRect(x0 + (s / steps) * barW + u * 0.04, ny, Math.max(1, (len / steps) * barW - u * 0.08), Math.max(1, ih * 0.09));
          }
        } else if (lane.kind === "wave") {
          // an 808: a hit on the kick's steps, each decaying
          const mid = iy + ih / 2;
          for (const [s] of hits("kick", bar)) {
            const hx = x0 + (s / 16) * barW;
            const span = barW * 0.32;
            g.beginPath();
            g.moveTo(hx, mid);
            const n = 24;
            for (let k = 0; k <= n; k++) {
              const f = k / n;
              const amp = (ih * 0.42) * Math.exp(-f * 2.6);
              g.lineTo(hx + f * span, mid - amp * Math.sin(f * 22));
            }
            for (let k = n; k >= 0; k--) {
              const f = k / n;
              const amp = (ih * 0.42) * Math.exp(-f * 2.6);
              g.lineTo(hx + f * span, mid + amp * Math.abs(Math.sin(f * 22)) * 0.9);
            }
            g.closePath();
            g.fill();
          }
        } else {
          // drum hits: a tick for each, as tall as it's hit
          for (const [s, v] of hits(lane.kind, bar)) {
            const hx = x0 + (s / 16) * barW + u * 0.05;
            const th = ih * 0.8 * v;
            g.fillRect(hx, iy + ih * 0.9 - th, Math.max(1, barW / 16 - u * 0.12), th);
          }
        }
      }
    }
  }

  // ---- the foot: a status line
  g.fillStyle = PANEL;
  g.fillRect(x, y + h - footH, w, footH);
  if (detail && fine) {
    g.fillStyle = DIM;
    g.font = font(footH * 0.5);
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.fillText("Arrangement", x + u * 1.6, y + h - footH / 2);
    g.textAlign = "right";
    g.fillText("44.1 kHz · 24-bit", x + w - u * 1.6, y + h - footH / 2);
  }

  // ---- the playhead
  const px = bx(head);
  g.fillStyle = "#ece6dc";
  g.fillRect(px, y + topH, Math.max(1, u * 0.14), h - topH - footH);
  if (detail) {
    const s = rulerH * 0.5;
    g.beginPath();
    g.moveTo(px - s * 0.6, y + topH);
    g.lineTo(px + s * 0.7, y + topH);
    g.lineTo(px + u * 0.07, y + topH + s);
    g.closePath();
    g.fill();
  }

  // the screen's own sheen
  const sheen = g.createLinearGradient(x, y, x + w, y + h);
  sheen.addColorStop(0, "rgba(255, 255, 255, 0.04)");
  sheen.addColorStop(0.5, "rgba(255, 255, 255, 0)");
  g.fillStyle = sheen;
  g.fillRect(x, y, w, h);
  g.restore();
}

/** The screen as the room's own few pixels (seen from outside, through the glass): rows of clips. */
export function paintDawPixels(g: G, x: number, y: number, w: number, h: number) {
  g.fillStyle = BG;
  g.fillRect(x, y, w, h);
  g.fillStyle = PANEL;
  g.fillRect(x, y, w, 2);
  const list = Math.round(w * 0.19);
  const rows = Math.min(LANES.length, Math.floor((h - 2) / 2));
  for (let i = 0; i < rows; i++) {
    const lane = LANES[i];
    const ry = y + 2 + i * 2;
    g.fillStyle = "#24242e";
    g.fillRect(x, ry, list - 1, 1);
    g.fillStyle = lane.color;
    for (const [a, b] of lane.clips) {
      const cx = x + list + Math.floor(((a - 1) / BARS) * (w - list));
      const cw = Math.max(1, Math.round(((b - a) / BARS) * (w - list)) - 1);
      g.fillRect(cx, ry, cw, 1);
    }
  }
}
