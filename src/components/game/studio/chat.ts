import { INSTRUMENTS, moodById, MOODS, progName, type AssistOpts, type BassStyle, type ChordRhythm, type Mood, type Part } from "./assist";
import type { Project } from "./project";
import { chordOn, KEY_NAMES, NOTE_NAMES, SCALES } from "./scales";

const FLATS = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];
/** Keys spelled with flats: F and the flat majors, and their relative minors (C, D, F, G, B♭… minor). */
const flatKey = (key: number, scale: string) => (scale === "major" ? [5, 10, 3, 8, 1] : [0, 2, 5, 7, 10, 3, 8]).includes(key);
import { voiceById } from "./voices";

// The helper's chat: what you type, read for a few words it knows (parts,
// moods, instruments, how busy, how fast), and turned into something the
// helper can do. Rules and music theory, in the browser: no AI service, so
// it answers instantly and nothing you type leaves the page.

export interface ChatState {
  mood: Mood;
  progI: number;
  chordVoice: string;
  rhythm: ChordRhythm;
  size: 3 | 4 | 5;
  bassVoice: string;
  bassStyle: BassStyle;
  leadVoice: string;
  density: number;
}

export const chatStateFor = (mood: Mood): ChatState => ({
  mood,
  progI: 0,
  chordVoice: mood.chords,
  rhythm: mood.rhythm,
  size: mood.size,
  bassVoice: mood.bass,
  bassStyle: mood.bassStyle,
  leadVoice: mood.lead,
  density: 0.5,
});

export const optsOf = (s: ChatState): AssistOpts => ({
  mood: s.mood,
  prog: s.mood.progs[s.progI % s.mood.progs.length],
  chordVoice: s.chordVoice,
  rhythm: s.rhythm,
  size: s.size,
  bassVoice: s.bassVoice,
  bassStyle: s.bassStyle,
  leadVoice: s.leadVoice,
  density: s.density,
  groove: s.mood.groove,
});

export type ChatAction = { kind: "write"; part: Part } | { kind: "beat" } | { kind: "tempo"; bpm: number } | { kind: "humanize" } | { kind: "undo" };

export interface ChatReply {
  text: string;
  state: ChatState;
  action?: ChatAction;
}

const has = (t: string, ...words: (string | RegExp)[]) => words.some((w) => (typeof w === "string" ? t.includes(w) : w.test(t)));

const MOOD_WORDS: [string, (string | RegExp)[]][] = [
  ["drill", ["drill", "uk", "sliding"]],
  ["cold", ["trap", "dark", "cold", "evil", "creepy", "menac"]],
  ["rain", ["lofi", "lo-fi", "chill", "rain", "sad", "study", "soft", "mellow"]],
  ["soul", ["soul", "gospel", "happy", "warm", "uplift", "hopeful", "church", "sunday"]],
  ["dream", ["dream", "ambient", "float", "spacey", "space", "ethereal", "airy"]],
  ["late", ["boom bap", "boombap", "90s", "old school", "oldschool", "jazzy", "dusty", "late"]],
];

/** Instrument words → voice ids, per part. */
const VOICE_WORDS: [RegExp, string][] = [
  [/rhodes|e-?piano|electric piano/, "rhodes"],
  [/music ?box/, "music-box"],
  [/piano|keys/, "piano"],
  [/organ/, "organ"],
  [/\bpads?\b|synth pad/, "pad"],
  [/strings?|violin|orchestra/, "strings"],
  [/choir|voices|vocal/, "choir"],
  [/bells?/, "bell"],
  [/flute/, "flute"],
  [/pluck/, "pluck"],
  [/\blead\b|synth lead/, "lead"],
  [/glid|slide/, "808-glide"],
  [/dirty|distort/, "808-dirty"],
  [/\bsub\b/, "sub"],
  [/synth ?bass/, "synth-bass"],
  [/808/, "808-clean"],
];

const name = (id: string) => voiceById(id)?.name ?? id;

/** The chords that fit the key, named: "C♯m, E, F♯m…". */
export function chordsInKey(p: Project): string {
  const steps = SCALES[p.scale]?.steps ?? SCALES.minor.steps;
  if (steps.length < 7) return "";
  return steps
    .map((_, d) => {
      const [r, third, fifth] = chordOn(p.key, p.scale, d, 3, 48);
      const q = third - r === 4 ? (fifth - r === 8 ? "+" : "") : fifth - r === 6 ? "°" : "m";
      return `${(flatKey(p.key, p.scale) ? FLATS : NOTE_NAMES)[r % 12]}${q}`;
    })
    .join(", ");
}

const PARTS: [Part, (string | RegExp)[]][] = [
  ["chords", ["chord", "progression", "harmony", /\bkeys\b/]],
  ["bass", ["bass", "808", /\bsub\b/]],
  ["melody", ["melod", "lead", "hook", "top line", "topline", "tune", "riff"]],
  ["drums", ["drum", "hats", "hi-hat", "hihat", "kick", "snare", "groove", "percussion"]],
];

export const EXAMPLES = ["dark trap chords on strings", "a bouncy 808 bassline", "busier melody on flute", "drill drums", "write me a whole lofi beat", "what chords fit?", "faster", "loosen it up"];

/**
 * Read a message and answer it. `last` is the last thing done, for "again"
 * and "another one".
 */
export function interpret(raw: string, s0: ChatState, p: Project, last: ChatAction | null): ChatReply {
  const t = ` ${raw.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, " ").trim()} `;
  let s = { ...s0 };
  const changed: string[] = [];

  // questions first: they change nothing
  if (has(t, "what chord", "which chord", "chords fit", "chords in", "what key", "which key", "what scale")) {
    const list = chordsInKey(p);
    const key = `${KEY_NAMES[p.key]} ${SCALES[p.scale]?.name ?? p.scale}`;
    return {
      state: s,
      text: list
        ? `You're in ${key}. The chords that fit: ${list}. Start on the first one and come back to it; the 4th and 5th pull you home. In the piano roll, "chord" stamps any of them for you.`
        : `You're in ${key}. A pentatonic scale has no full set of chords; switch the scale to minor or major for chords, or keep it for melodies that can't go wrong.`,
    };
  }
  if (has(t, "help", "how do i", "how to", "what can you", "tips", "start")) {
    return {
      state: s,
      text: "You build it, I'm here if you're stuck. Start with drums: click squares on the kick and snare (snare on 5 and 13 is the classic backbeat). Then notes: pick a sound, open the piano roll and draw, \"in key\" keeps you safe. Ask me for any one part (chords, bass, melody, drums) in a mood, on an instrument, and I'll write a take you can change.",
    };
  }
  if (has(t, "are you ai", "are you an ai", "who are you", "what are you", "chatgpt", "claude")) {
    return {
      state: s,
      text: "A built-in helper: music theory and some dice, running in your browser. No AI service and nothing you type leaves the page. I know chords, basslines, melodies and drum grooves, moods and the studio's instruments.",
    };
  }

  if (has(t, "undo", "take it back", "go back"))
    return {
      state: s,
      action: { kind: "undo" },
      text: "Back to what you had.",
    };
  if (has(t, "humani", "loosen", "less robotic", "more human", "feel"))
    return {
      state: s,
      action: { kind: "humanize" },
      text: "Loosening the selected channel: some hits and notes a little softer, so it sounds played.",
    };

  // tempo
  const bpm = t.match(/(\d{2,3})\s?(bpm|tempo)?/);
  if (bpm && (bpm[2] || has(t, "tempo", "speed")) && !has(t, "808")) {
    const n = Math.max(60, Math.min(180, Number(bpm[1])));
    return { state: s, action: { kind: "tempo", bpm: n }, text: `${n} bpm.` };
  }
  if (has(t, " faster", "speed up", "quicker"))
    return {
      state: s,
      action: { kind: "tempo", bpm: Math.min(180, p.tempo + 8) },
      text: `Up to ${Math.min(180, p.tempo + 8)} bpm.`,
    };
  if (has(t, " slower", "slow down", "half time"))
    return {
      state: s,
      action: { kind: "tempo", bpm: Math.max(60, p.tempo - 8) },
      text: `Down to ${Math.max(60, p.tempo - 8)} bpm.`,
    };

  // the mood
  for (const [id, words] of MOOD_WORDS)
    if (has(t, ...words)) {
      if (s.mood.id !== id) {
        s = { ...chatStateFor(moodById(id)), density: s.density };
        changed.push(`${s.mood.name} mood`);
      }
      break;
    }

  // which part
  const whole = has(t, "whole", "full", "everything", "entire", "complete", /\bbeat\b(?!s)/) && !has(t, "drum");
  let part: Part | null = PARTS.find(([, w]) => has(t, ...w))?.[0] ?? null;
  // "808" alone is bass, "trap 808 drums" is drums
  if (part === "bass" && has(t, "drum", "hats", "kick", "snare")) part = "drums";

  // the instrument, for the part it was asked for (or the one it fits)
  for (const [re, id] of VOICE_WORDS) {
    if (!re.test(t)) continue;
    const forBass = (INSTRUMENTS.bass as readonly string[]).includes(id);
    if (forBass && (part === "bass" || !part)) {
      s.bassVoice = id;
      part ??= "bass";
    } else if (!forBass && part === "melody" && (INSTRUMENTS.lead as readonly string[]).includes(id)) s.leadVoice = id;
    else if (!forBass && (part === "chords" || !part) && (INSTRUMENTS.chords as readonly string[]).includes(id)) {
      s.chordVoice = id;
      part ??= "chords";
    } else if (!forBass && (INSTRUMENTS.lead as readonly string[]).includes(id)) {
      s.leadVoice = id;
      part ??= "melody";
    } else continue;
    changed.push(`on ${name(id)}`);
    break;
  }

  // how it's played
  if (has(t, "arp")) {
    s.rhythm = "arp";
    changed.push("arpeggiated");
  } else if (has(t, "stab", "choppy", "staccato", "short")) {
    s.rhythm = "stabs";
    changed.push("stabs");
  } else if (has(t, "held", "hold", "long", "sustain", "pads out")) {
    s.rhythm = "hold";
    changed.push("held");
  } else if (has(t, "half", "halves")) {
    s.rhythm = "halves";
    changed.push("halves");
  }
  if (has(t, "9th", "ninth", "lush")) {
    s.size = 5;
    changed.push("ninths");
  } else if (has(t, "7th", "seventh", "jazz", "neo")) {
    s.size = 4;
    changed.push("sevenths");
  } else if (has(t, "triad", "simple chord", "plain")) {
    s.size = 3;
    changed.push("triads");
  }
  if (has(t, "bounc", "trap bass")) {
    s.bassStyle = "bounce";
    changed.push("bouncing");
  } else if (has(t, "walk")) {
    s.bassStyle = "walk";
    changed.push("walking");
  } else if (has(t, "root", "simple bass")) {
    s.bassStyle = "roots";
    changed.push("on the roots");
  }
  if (has(t, "busy", "busier", "more notes", "fast notes", "lots")) {
    s.density = 0.85;
    changed.push("busy");
  } else if (has(t, "sparse", "fewer", "less notes", "minimal", "simple", "calm")) {
    s.density = 0.15;
    changed.push("sparse");
  }
  if (has(t, "another progression", "different chords", "other chords", "new progression")) {
    s.progI = (s.progI + 1) % s.mood.progs.length;
    part ??= "chords";
  }

  const how = changed.length ? ` (${changed.join(", ")})` : "";
  if (whole && !part) {
    const o = optsOf(s);
    return {
      state: s,
      action: { kind: "beat" },
      text: `A whole ${s.mood.name} beat at ${s.mood.tempo} bpm: ${o.groove === "boombap" ? "boom bap" : o.groove} drums, ${progName(o.prog, s.mood.scale)} on ${name(o.chordVoice)}, bass on ${name(o.bassVoice)}, a melody on ${name(o.leadVoice)}. Now make it yours: move things, mute things, write over it.`,
    };
  }
  if (part) {
    const o = optsOf(s);
    const what =
      part === "chords"
        ? `${progName(o.prog, p.scale)} on ${name(o.chordVoice)}, ${o.rhythm === "arp" ? "arpeggiated" : o.rhythm === "hold" ? "held" : o.rhythm === "halves" ? "in halves" : "in stabs"}, ${o.size === 3 ? "triads" : o.size === 4 ? "sevenths" : "ninths"}`
        : part === "bass"
          ? `a ${o.bassStyle === "bounce" ? "bouncing" : o.bassStyle === "walk" ? "walking" : "root"} bassline on ${name(o.bassVoice)}, following the chords`
          : part === "melody"
            ? `a ${o.density > 0.7 ? "busy" : o.density < 0.3 ? "sparse" : ""} melody on ${name(o.leadVoice)}`.replace("a  ", "a ")
            : `${o.groove === "boombap" ? "boom bap" : o.groove} drums`;
    return {
      state: s,
      action: { kind: "write", part },
      text: `Writing ${what}${how && part === "drums" ? how : ""}. Don't like it? Say "again", or change notes in the piano roll.`,
    };
  }
  if (has(t, "again", "another", "different", "redo", "new one", "try again") && last) {
    return { state: s, action: last, text: "Another take." };
  }
  if (changed.length)
    return {
      state: s,
      text: `Got it${how}. Which part: chords, bass, melody, drums, or the whole beat?`,
    };
  return {
    state: s,
    text: `I didn't catch that. I can write chords, a bassline, a melody or drums, in a mood (${MOODS.map((m) => m.name).join(", ")}), on an instrument. Try "${EXAMPLES[Math.floor(Math.random() * 5)]}", or ask "what chords fit?".`,
  };
}
