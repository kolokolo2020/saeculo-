import { makeChannel, MAX_CHANNELS, stepsOf, type Channel, type Note, type Project } from "./project";
import { degree, SCALES } from "./scales";
import { voiceById } from "./voices";

// The helper: the computer writes a part for you (chords, a bassline, a
// melody, drums, or all of it) in the project's key, on the studio's own
// instruments. No network and nothing learned: music theory and dice. Every
// result goes through the studio's undo, so "again" is free to try.

// ------------------------------------------------------------ dice

export type Rand = () => number;

/** A small seeded random (mulberry32): the same seed writes the same part. */
export function rng(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(r: Rand, xs: readonly T[]): T => xs[Math.floor(r() * xs.length) % xs.length];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// ------------------------------------------------------------ moods

export type Groove = "boombap" | "lofi" | "trap" | "drill";
export type ChordRhythm = "hold" | "halves" | "stabs" | "arp";
export type BassStyle = "roots" | "bounce" | "walk";

export interface Mood {
  id: string;
  name: string;
  /** What it's like, in a few words. */
  about: string;
  scale: string;
  /** Chord roots as scale degrees (0 = the key's own chord), one bar or half a bar each. */
  progs: number[][];
  tempo: number;
  swing: number;
  groove: Groove;
  chords: string;
  rhythm: ChordRhythm;
  size: 3 | 4 | 5;
  bass: string;
  bassStyle: BassStyle;
  lead: string;
}

export const MOODS: Mood[] = [
  { id: "late", name: "late night", about: "boom bap, dusty keys", scale: "minor", progs: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6], [0, 2, 3, 4]], tempo: 88, swing: 0.2, groove: "boombap", chords: "rhodes", rhythm: "stabs", size: 4, bass: "synth-bass", bassStyle: "roots", lead: "flute" },
  { id: "rain", name: "rainy lofi", about: "soft, sevenths, swung", scale: "major", progs: [[1, 4, 0, 5], [3, 2, 1, 4], [5, 3, 0, 4], [0, 5, 3, 4]], tempo: 78, swing: 0.3, groove: "lofi", chords: "piano", rhythm: "hold", size: 4, bass: "sub", bassStyle: "walk", lead: "music-box" },
  { id: "cold", name: "cold trap", about: "dark bells, gliding 808", scale: "harmonic", progs: [[0, 5, 3, 4], [0, 0, 5, 4], [0, 3, 0, 4], [0, 5, 0, 6]], tempo: 140, swing: 0, groove: "trap", chords: "pad", rhythm: "hold", size: 3, bass: "808-glide", bassStyle: "bounce", lead: "bell" },
  { id: "drill", name: "night drill", about: "strings, sliding 808, tense", scale: "minor", progs: [[0, 5, 3, 4], [0, 3, 5, 4], [0, 6, 5, 4], [0, 1, 0, 6]], tempo: 142, swing: 0, groove: "drill", chords: "strings", rhythm: "halves", size: 3, bass: "808-dirty", bassStyle: "bounce", lead: "piano" },
  { id: "soul", name: "sunday soul", about: "organ, warm, hopeful", scale: "major", progs: [[0, 3, 4, 0], [0, 5, 1, 4], [3, 4, 2, 5], [0, 2, 3, 4]], tempo: 92, swing: 0.15, groove: "boombap", chords: "organ", rhythm: "halves", size: 4, bass: "synth-bass", bassStyle: "walk", lead: "lead" },
  { id: "dream", name: "dreamy", about: "pads and plucks, floating", scale: "dorian", progs: [[0, 3, 6, 4], [0, 4, 3, 4], [0, 6, 3, 0], [0, 2, 3, 6]], tempo: 84, swing: 0.1, groove: "lofi", chords: "pad", rhythm: "arp", size: 5, bass: "sub", bassStyle: "roots", lead: "pluck" },
];

export const moodById = (id: string) => MOODS.find((m) => m.id === id) ?? MOODS[0];

/** The prebuilt instruments the helper writes for, by part. */
export const INSTRUMENTS = {
  chords: ["rhodes", "piano", "organ", "pad", "strings", "choir", "bell", "music-box"],
  bass: ["808-clean", "808-dirty", "808-glide", "sub", "synth-bass"],
  lead: ["lead", "pluck", "flute", "bell", "music-box", "piano", "rhodes", "choir"],
} as const;

const ROMAN_MAJOR = ["I", "ii", "iii", "IV", "V", "vi", "vii°"];
const ROMAN_MINOR = ["i", "ii°", "III", "iv", "v", "VI", "VII"];
/** "i – VI – III – VII", for showing what the helper picked. */
export function progName(prog: number[], scale: string): string {
  const names = scale === "major" ? ROMAN_MAJOR : ROMAN_MINOR;
  return prog.map((d) => names[((d % 7) + 7) % 7]).join(" – ");
}

// chords stack in thirds; a pentatonic scale has no thirds to stack, so its chords come from the minor
const chordScale = (scale: string) => (scale === "pentatonic" ? "minor" : SCALES[scale] ? scale : "minor");
const scaleLen = (scale: string) => SCALES[chordScale(scale)].steps.length;

/** Steps per chord: four chords over the pattern. */
const segOf = (p: Project, prog: number[]) => Math.max(2, Math.floor(p.length / prog.length));

// ------------------------------------------------------------ chords

/** Voice a chord close to `center`, trying each inversion (smooth from one chord to the next). */
function voice(notes: number[], center: number): number[] {
  let best = notes;
  let bestD = Infinity;
  for (let shift = -1; shift <= 1; shift++) {
    let v = notes.map((n) => n + shift * 12);
    for (let inv = 0; inv < notes.length; inv++) {
      const mean = v.reduce((a, b) => a + b, 0) / v.length;
      const d = Math.abs(mean - center);
      if (d < bestD) {
        bestD = d;
        best = [...v];
      }
      v = [...v.slice(1), v[0] + 12].sort((a, b) => a - b);
    }
  }
  return best;
}

export function writeChords(p: Project, prog: number[], opts: { size: 3 | 4 | 5; rhythm: ChordRhythm; center?: number }, r: Rand): Note[] {
  const seg = segOf(p, prog);
  const sc = chordScale(p.scale);
  let center = opts.center ?? 62;
  const out: Note[] = [];
  prog.forEach((deg, i) => {
    const raw = Array.from({ length: opts.size }, (_, k) => degree(p.key, sc, deg + k * 2, 48));
    const v = voice(raw, center);
    center = v.reduce((a, b) => a + b, 0) / v.length;
    const at = i * seg;
    const vel = () => 0.72 + r() * 0.18;
    if (opts.rhythm === "hold") {
      v.forEach((midi) => out.push({ step: at, midi, len: seg, vel: vel() }));
    } else if (opts.rhythm === "halves") {
      const h = Math.max(1, seg / 2);
      for (let s = 0; s < seg; s += h) v.forEach((midi) => out.push({ step: at + s, midi, len: h, vel: vel() }));
    } else if (opts.rhythm === "stabs") {
      const hits = seg >= 8 ? pick(r, [[0, 3, 6], [0, 6], [0, 2, 5], [0, 3]]) : pick(r, [[0, 2], [0, 3], [0]]);
      hits.forEach((s, n) => {
        const next = hits[n + 1] ?? seg;
        v.forEach((midi) => out.push({ step: at + s, midi, len: Math.max(1, Math.min(2, next - s)), vel: vel() }));
      });
    } else {
      // arpeggio: up through the chord, an eighth each
      const up = [...v, v[1] + 12];
      for (let s = 0, k = 0; s < seg; s += 2, k++) out.push({ step: at + s, midi: up[k % up.length], len: 2, vel: vel() });
    }
  });
  return out.filter((n) => n.step < p.length).map((n) => ({ ...n, len: Math.min(n.len, p.length - n.step) }));
}

// ------------------------------------------------------------ bass

/** The chord's root down in the bass, between E1 and D#2 or so. */
function bassRoot(p: Project, deg: number) {
  let m = degree(p.key, chordScale(p.scale), deg, 36);
  while (m > 46) m -= 12;
  while (m < 34) m += 12;
  return m;
}

export function writeBass(p: Project, prog: number[], style: BassStyle, r: Rand): Note[] {
  const seg = segOf(p, prog);
  const sc = chordScale(p.scale);
  const out: Note[] = [];
  prog.forEach((deg, i) => {
    const at = i * seg;
    const root = bassRoot(p, deg);
    if (style === "roots") {
      out.push({ step: at, midi: root, len: seg - (seg >= 8 && r() < 0.5 ? 2 : 0), vel: 0.9 });
      if (seg >= 8 && r() < 0.5) out.push({ step: at + seg - 2, midi: r() < 0.5 ? root : root + 12, len: 2, vel: 0.75 });
    } else if (style === "bounce") {
      // 808: a long one on the one, then a pickup or two, sometimes up an octave
      const hits = seg >= 8 ? pick(r, [[0, 3, 6], [0, 6, 7], [0, 3], [0, 5, 7], [0, 2, 6]]) : pick(r, [[0, 3], [0], [0, 2]]);
      hits.forEach((s, n) => {
        const next = hits[n + 1] ?? seg;
        const up = n > 0 && r() < 0.3 ? 12 : 0;
        out.push({ step: at + s, midi: root + up, len: Math.max(1, next - s), vel: n === 0 ? 0.95 : 0.8 });
      });
    } else {
      // walking: the root, then scale steps heading for the next chord
      const nextRoot = bassRoot(p, prog[(i + 1) % prog.length]);
      const beats = Math.max(1, Math.floor(seg / 4));
      let m = root;
      for (let b = 0; b < beats; b++) {
        out.push({ step: at + b * 4, midi: m, len: 4, vel: b === 0 ? 0.92 : 0.78 });
        const dir = nextRoot > m ? 1 : -1;
        const idx = Array.from({ length: 30 }, (_, k) => degree(p.key, sc, k - 10, 36)).filter((x) => (dir > 0 ? x > m : x < m));
        m = idx.length ? (dir > 0 ? Math.min(...idx) : Math.max(...idx)) : m;
      }
      if (seg < 4) out.push({ step: at, midi: root, len: seg, vel: 0.9 });
    }
  });
  return out.filter((n) => n.step < p.length).map((n) => ({ ...n, len: Math.min(n.len, p.length - n.step) }));
}

// ------------------------------------------------------------ melody

/**
 * A melody over the chords: a one-bar rhythm repeated with a twist, chord
 * tones on the strong beats, steps of the scale between, ending at rest.
 */
export function writeMelody(p: Project, prog: number[], opts: { density: number; high?: boolean }, r: Rand): Note[] {
  const seg = segOf(p, prog);
  const sc = chordScale(p.scale);
  const n = scaleLen(p.scale);
  const base = opts.high ? 72 : 60;
  // a one-bar rhythm: strong beats likelier, the density deciding how busy
  const weight = (s: number) => (s % 8 === 0 ? 0.95 : s % 4 === 0 ? 0.7 : s % 2 === 0 ? 0.42 : 0.18);
  const motif = Array.from({ length: 16 }, (_, s) => r() < weight(s) * (0.35 + opts.density * 0.9));
  motif[0] = true;
  const onsets: number[] = [];
  for (let s = 0; s < p.length; s++) {
    const bar = Math.floor(s / 16);
    let on = motif[s % 16];
    // the second bar answers the first: its last beat changes
    if (bar % 2 === 1 && s % 16 >= 12) on = r() < weight(s % 16) * (0.3 + opts.density * 0.7);
    if (on) onsets.push(s);
  }
  let d = Math.round(n * 0.7 + r() * 3); // start in the middle of the range
  const lo = 0;
  const hi = Math.round(n * 1.9);
  const out: Note[] = [];
  onsets.forEach((s, k) => {
    const chordDeg = prog[Math.min(prog.length - 1, Math.floor(s / seg))];
    const tones = [0, 2, 4].map((t) => chordDeg + t);
    const last = k === onsets.length - 1;
    if (s % 4 === 0 || last) {
      // nearest chord tone, any octave
      let best = d;
      let bestD = Infinity;
      for (let o = -2; o <= 3; o++)
        for (const t of tones) {
          const c = t + o * n;
          const dist = Math.abs(c - d) + (c < lo || c > hi ? 99 : 0);
          if (dist < bestD) {
            bestD = dist;
            best = c;
          }
        }
      d = last ? chordDeg + Math.round((d - chordDeg) / n) * n : best;
    } else {
      d += pick(r, [-1, -1, 1, 1, -2, 2, 0, 1, -1, 3, -3]);
    }
    d = clamp(d, lo, hi);
    const next = onsets[k + 1] ?? p.length;
    const room = next - s;
    const len = last ? Math.min(room, 4) : Math.max(1, Math.min(room, room > 2 && r() < 0.5 ? room - 1 : room, 4));
    out.push({ step: s, midi: degree(p.key, sc, d, base), len, vel: (s % 4 === 0 ? 0.9 : 0.74) + r() * 0.1 });
  });
  return out;
}

// ------------------------------------------------------------ drums

export type DrumRole = "kick" | "snare" | "hat" | "ohat" | "perc";

const KITS: Record<Groove, Record<DrumRole, string>> = {
  boombap: { kick: "kick-dusty", snare: "snare-classic", hat: "hat-dusty", ohat: "ohat", perc: "rim" },
  lofi: { kick: "kick-soft", snare: "snare-lofi", hat: "hat-dusty", ohat: "ohat", perc: "shaker" },
  trap: { kick: "kick-trap", snare: "clap-big", hat: "hat-808", ohat: "ohat-808", perc: "rim" },
  drill: { kick: "kick-punch", snare: "snare-crack", hat: "hat-tight", ohat: "ohat-808", perc: "rim" },
};

// one bar each, 16 steps: x = hit, o = soft
const GROOVES: Record<Groove, Record<DrumRole, string[]>> = {
  boombap: {
    kick: ["x.........x.....", "x.....x...x.....", "x.........x..x..", "x......x..x....."],
    snare: ["....x.......x...", "....x.......x..o", "....x....o..x..."],
    hat: ["x.x.x.x.x.x.x.x.", "x.o.x.o.x.o.x.o.", "x.xox.x.x.xox.x."],
    ohat: ["..............x.", "................", "......x........."],
    perc: ["................", "...o.......o....", "................"],
  },
  lofi: {
    kick: ["x......x..x.....", "x.........x.x...", "x.....x.........", "x......x...x...."],
    snare: ["....x.......x...", "....x.......x.o."],
    hat: ["x.o.x.o.x.o.x.o.", "x.oox.o.x.o.xoo.", "x...x...x...x..."],
    ohat: ["................", "..............o."],
    perc: ["..o...o...o...o.", "................", "o..o..o..o..o..o"],
  },
  trap: {
    kick: ["x......x..x.....", "x.......x.x.....", "x..x......x...x.", "x......x.x......"],
    snare: ["........x.......", "........x......o"],
    hat: ["xxxxxxxxxxxxxxxx", "x.x.x.x.x.xxx.x.", "x.x.xxx.x.x.xxxx", "xx.xx.x.xx.xx.x."],
    ohat: ["................", "......x.........", "..............x."],
    perc: ["................", "...o............"],
  },
  drill: {
    kick: ["x.....x...x.....", "x......x..x...x.", "x.....x..x......", "x..x......x....."],
    snare: ["....x.......x...", "....x.......x..o", "....x..o....x..."],
    hat: ["x..x..x.x..x..x.", "x.x..x.x.x..x.x.", "x..xx..x..x.x..x"],
    ohat: ["................", "...........x...."],
    perc: ["................", "..o.......o....."],
  },
};

const hit = (c: string) => (c === "x" ? 1 : c === "o" ? 0.6 : 0);

/** Drum parts for the pattern: a groove picked from the style's, the second bar varied. */
export function writeDrums(length: number, groove: Groove, r: Rand, roles: DrumRole[] = ["kick", "snare", "hat", "ohat", "perc"]): Partial<Record<DrumRole, number[]>> {
  const out: Partial<Record<DrumRole, number[]>> = {};
  for (const role of roles) {
    const a = pick(r, GROOVES[groove][role]);
    const b = r() < 0.55 ? a : pick(r, GROOVES[groove][role]);
    const steps = Array.from({ length }, (_, s) => hit((s < 16 ? a : b)[s % 16]));
    // hats breathe: a few softer hits
    if (role === "hat") steps.forEach((v, s) => v > 0 && s % 2 === 1 && r() < 0.35 && (steps[s] = 0.6));
    // a fill at the very end, now and then
    if (role === "snare" && length === 32 && r() < 0.4) [29, 31].forEach((s) => (steps[s] = steps[s] || 0.6));
    out[role] = steps;
  }
  return out;
}

/** Which role a drum sound plays, by its category and name. */
export function roleOf(voiceId: string): DrumRole | null {
  const v = voiceById(voiceId);
  if (!v || v.kind !== "drum") return null;
  if (v.cat === "Kicks") return "kick";
  if (v.cat === "Snares & claps") return "snare";
  if (v.cat === "Hats") return v.id.startsWith("ohat") ? "ohat" : "hat";
  if (v.cat === "Percussion") return "perc";
  return null;
}

// ------------------------------------------------------------ putting it in the project

/** The channel playing this sound, or a new one if there's room (null: the rack is full). */
export function channelFor(p: Project, voiceId: string, over: Partial<Channel> = {}): Channel | null {
  const have = p.channels.find((c) => c.voice === voiceId);
  if (have) return have;
  if (p.channels.length >= MAX_CHANNELS) return null;
  const c = makeChannel(voiceId, over);
  p.channels.push(c);
  return c;
}

/** The channel for a drum role: whatever's already doing that job, else the kit's sound. */
export function drumChannel(p: Project, role: DrumRole, groove: Groove): Channel | null {
  const have = p.channels.find((c) => roleOf(c.voice) === role);
  if (have) return have;
  return channelFor(p, KITS[groove][role], { vol: role === "hat" ? 0.55 : role === "ohat" ? 0.45 : role === "perc" ? 0.5 : 0.8 });
}

export type Part = "chords" | "bass" | "melody" | "drums";

export interface AssistOpts {
  mood: Mood;
  prog: number[];
  chordVoice: string;
  rhythm: ChordRhythm;
  size: 3 | 4 | 5;
  bassVoice: string;
  bassStyle: BassStyle;
  leadVoice: string;
  density: number;
  groove: Groove;
}

/** Write one part (or every part) into a pattern. Returns what it did, for the status line. */
export function applyPart(p: Project, pattern: number, part: Part | "all", o: AssistOpts, seed: number): string {
  const r = rng(seed);
  const pat = p.patterns[pattern];
  const done: string[] = [];
  const full: string[] = [];
  const parts: Part[] = part === "all" ? ["drums", "chords", "bass", "melody"] : [part];
  for (const what of parts) {
    if (what === "drums") {
      const roles: DrumRole[] = ["kick", "snare", "hat", "ohat", "perc"];
      const parts = writeDrums(p.length, o.groove, r, roles);
      let any = false;
      for (const role of roles) {
        const steps = parts[role];
        if (!steps) continue;
        const empty = steps.every((v) => v === 0);
        const c = empty ? p.channels.find((x) => roleOf(x.voice) === role) : drumChannel(p, role, o.groove);
        if (!c) {
          if (!empty) full.push(role);
          continue;
        }
        pat.steps[c.id] = steps;
        any = true;
      }
      if (any) done.push(`${o.groove === "boombap" ? "boom bap" : o.groove} drums`);
    } else {
      const voiceId = what === "chords" ? o.chordVoice : what === "bass" ? o.bassVoice : o.leadVoice;
      const c = channelFor(p, voiceId, { rev: what === "bass" ? 0.02 : what === "melody" ? 0.3 : 0.25, dly: what === "melody" ? 0.2 : 0, vol: what === "melody" ? 0.7 : 0.75 });
      if (!c) {
        full.push(what);
        continue;
      }
      const notes =
        what === "chords"
          ? writeChords(p, o.prog, { size: o.size, rhythm: o.rhythm }, r)
          : what === "bass"
            ? writeBass(p, o.prog, o.bassStyle, r)
            : writeMelody(p, o.prog, { density: o.density, high: voiceById(voiceId)?.cat !== "Keys" || voiceId === "music-box" || voiceId === "bell" }, r);
      pat.notes[c.id] = notes;
      delete pat.steps[c.id];
      done.push(`${what === "melody" ? "a melody" : what === "bass" ? "a bassline" : progName(o.prog, chordScale(p.scale))} on ${voiceById(voiceId)?.name ?? voiceId}`);
    }
  }
  const msg = done.length ? `Wrote ${done.join(", ")}.` : "";
  return full.length ? `${msg} The rack's full (${MAX_CHANNELS} channels): no room for ${full.join(", ")}.`.trim() : msg;
}

/** Soften and shuffle the velocities of a channel's hits and notes a little, so it sounds played. */
export function humanize(p: Project, pattern: number, id: string, seed: number) {
  const r = rng(seed);
  const pat = p.patterns[pattern];
  if (pat.steps[id]) pat.steps[id] = stepsOf(pat, id, p.length).map((v) => (v > 0 ? clamp(v * (0.78 + r() * 0.3), 0.45, 1) : 0));
  if (pat.notes[id]) pat.notes[id] = pat.notes[id].map((n) => ({ ...n, vel: clamp(n.vel * (0.8 + r() * 0.28), 0.4, 1) }));
}
