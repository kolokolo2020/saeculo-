"use client";

import { INSTRUMENTS, moodById, MOODS, progName, type BassStyle, type ChordRhythm, type Part } from "./assist";
import { chatStateFor, type ChatState } from "./chat";
import { PATTERN_NAMES, type Project } from "./project";
import { KEY_NAMES, SCALES } from "./scales";
import { chip } from "./ui";
import { voiceById } from "./voices";

// The helper's panel: pick a mood, and the computer writes chords, a
// bassline, a melody or drums (or a whole beat) into the pattern you're on,
// on the studio's own instruments. "Again" rolls new dice; undo takes it back.

const RHYTHMS: [ChordRhythm, string][] = [
  ["hold", "held"],
  ["halves", "halves"],
  ["stabs", "stabs"],
  ["arp", "arpeggio"],
];
const BASS_STYLES: [BassStyle, string][] = [
  ["roots", "roots"],
  ["bounce", "808 bounce"],
  ["walk", "walking"],
];
const DENSITY: [number, string][] = [
  [0.15, "sparse"],
  [0.5, "some"],
  [0.85, "busy"],
];

const name = (id: string) => voiceById(id)?.name ?? id;
const sel = "rounded-[6px] border border-[#343b55] bg-[#12152a] px-1.5 py-1 text-[12.5px] text-[#e9edf6]";

export default function Assist({
  project,
  pattern,
  state,
  onState,
  onWrite,
  onBeat,
  selectedName,
  onHumanize,
}: {
  project: Project;
  pattern: number;
  /** The helper's choices, shared with its chat. */
  state: ChatState;
  onState: (s: ChatState) => void;
  /** Write one part with the choices as they are. */
  onWrite: (part: Part) => void;
  /** A whole beat in this mood: tempo, swing and scale too. */
  onBeat: () => void;
  /** The channel picked in the rack, by name, for "loosen up". */
  selectedName: string | null;
  onHumanize: () => void;
}) {
  const { mood, progI, chordVoice, rhythm, size, bassVoice, bassStyle, leadVoice, density } = state;
  const moodId = mood.id;
  const set = (p: Partial<ChatState>) => onState({ ...state, ...p });
  const chooseMood = (id: string) => onState({ ...chatStateFor(moodById(id)), density });
  const setProgI = (i: number) => set({ progI: i });
  const setChordVoice = (v: string) => set({ chordVoice: v });
  const setRhythm = (v: ChordRhythm) => set({ rhythm: v });
  const setSize = (v: 3 | 4 | 5) => set({ size: v });
  const setBassVoice = (v: string) => set({ bassVoice: v });
  const setBassStyle = (v: BassStyle) => set({ bassStyle: v });
  const setLeadVoice = (v: string) => set({ leadVoice: v });
  const setDensity = (v: number) => set({ density: v });
  const write = (part: Part) => onWrite(part);

  return (
    <div className="flex flex-col gap-3 text-[12.5px] text-[#aab3ca]" data-testid="studio-assist">
      <p className="text-[12px] leading-snug">
        Every option the helper has. It writes in <span className="text-[#e9edf6]">{KEY_NAMES[project.key]} {SCALES[project.scale]?.name}</span>, into pattern{" "}
        <span className="text-[#e9edf6]">{PATTERN_NAMES[pattern]}</span>. Press again for another take; undo brings back what was there.
      </p>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1 text-[11px] tracking-[0.14em] text-[#8c95b0] uppercase">mood</legend>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {MOODS.map((m) => (
            <button key={m.id} className={`${chip} flex flex-col items-start gap-0.5 py-1.5 text-left`} aria-pressed={moodId === m.id} onClick={() => chooseMood(m.id)} data-testid={`assist-mood-${m.id}`}>
              <span className="text-[13px] text-[#e9edf6]">{m.name}</span>
              <span className="text-[11px] text-[#8c95b0]">
                {m.about} · {m.tempo}
              </span>
            </button>
          ))}
        </div>
      </fieldset>

      <button className="assist-go" onClick={onBeat} data-testid="assist-beat">
        <span className="font-lcd text-[22px] leading-none">write me a beat</span>
        <span className="text-[11.5px] opacity-80">
          {mood.name}: drums, chords, bass and a melody, at {mood.tempo} bpm
        </span>
      </button>

      <div className="grid gap-2.5 md:grid-cols-2">
        <section className="assist-card" aria-label="Chords">
          <header>
            <h3>chords</h3>
            <button className={chip} onClick={() => write("chords")} data-testid="assist-chords">
              write
            </button>
          </header>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Progression">
            {mood.progs.map((pr, i) => (
              <button key={i} className={`${chip} font-mono text-[11.5px]`} aria-pressed={progI === i} onClick={() => setProgI(i)}>
                {progName(pr, project.scale)}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <select className={sel} value={chordVoice} onChange={(e) => setChordVoice(e.target.value)} aria-label="Chord instrument">
              {INSTRUMENTS.chords.map((v) => (
                <option key={v} value={v}>
                  {name(v)}
                </option>
              ))}
            </select>
            <select className={sel} value={rhythm} onChange={(e) => setRhythm(e.target.value as ChordRhythm)} aria-label="Chord rhythm">
              {RHYTHMS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <select className={sel} value={size} onChange={(e) => setSize(Number(e.target.value) as 3 | 4 | 5)} aria-label="Chord size">
              <option value={3}>triads</option>
              <option value={4}>sevenths</option>
              <option value={5}>ninths</option>
            </select>
          </div>
        </section>

        <section className="assist-card" aria-label="Bass">
          <header>
            <h3>bass</h3>
            <button className={chip} onClick={() => write("bass")} data-testid="assist-bass">
              write
            </button>
          </header>
          <p className="text-[11.5px]">follows the chords&apos; roots</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <select className={sel} value={bassVoice} onChange={(e) => setBassVoice(e.target.value)} aria-label="Bass instrument">
              {INSTRUMENTS.bass.map((v) => (
                <option key={v} value={v}>
                  {name(v)}
                </option>
              ))}
            </select>
            <select className={sel} value={bassStyle} onChange={(e) => setBassStyle(e.target.value as BassStyle)} aria-label="Bass style">
              {BASS_STYLES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </section>

        <section className="assist-card" aria-label="Melody">
          <header>
            <h3>melody</h3>
            <button className={chip} onClick={() => write("melody")} data-testid="assist-melody">
              write
            </button>
          </header>
          <p className="text-[11.5px]">chord notes on the beat, the scale in between</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <select className={sel} value={leadVoice} onChange={(e) => setLeadVoice(e.target.value)} aria-label="Melody instrument">
              {INSTRUMENTS.lead.map((v) => (
                <option key={v} value={v}>
                  {name(v)}
                </option>
              ))}
            </select>
            <div className="flex gap-1" role="group" aria-label="How busy">
              {DENSITY.map(([v, l]) => (
                <button key={l} className={chip} aria-pressed={density === v} onClick={() => setDensity(v)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="assist-card" aria-label="Drums">
          <header>
            <h3>drums</h3>
            <button className={chip} onClick={() => write("drums")} data-testid="assist-drums">
              write
            </button>
          </header>
          <p className="text-[11.5px]">
            a {mood.groove === "boombap" ? "boom bap" : mood.groove} groove on the kick, snare and hats you have (or the mood&apos;s kit)
          </p>
        </section>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[12px]">
        <button className={chip} disabled={!selectedName} onClick={onHumanize} data-testid="assist-humanize">
          loosen up {selectedName ?? "a channel"}
        </button>
        <span className="text-[11.5px] text-[#8c95b0]">softens some hits and notes, so it sounds played, not typed</span>
      </div>
    </div>
  );
}
