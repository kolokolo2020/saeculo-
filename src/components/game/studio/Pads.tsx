"use client";

import { useEffect, useRef, useState } from "react";
import { TRACKS } from "@/data/tracks";
import { formatTime } from "@/lib/audio";
import { isMelodic, type Project } from "./project";
import { CAT_COLORS, chip } from "./ui";
import { trackTiming, voiceById } from "./voices";

// Pads: every drum sound in the rack on a square you can hit, with a finger
// or the number keys (1–8). With rec on, hits land in the pattern; "repeat"
// keeps a held pad going in eighths or sixteenths (hat rolls). Under them,
// your beats: chop one onto the pads, or flip two bars of it into a new
// project.

export const PAD_KEYS = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8"];

export default function Pads({
  project,
  tempo,
  playing,
  rec,
  onHit,
  onRec,
  onChop,
  onFlip,
  lit,
}: {
  project: Project;
  tempo: number;
  playing: boolean;
  rec: boolean;
  /** Hit a channel's sound (and write it, with rec on). */
  onHit: (channelId: string, vel: number) => void;
  onRec: () => void;
  /** Put a beat's eight chops on the pads. */
  onChop: (trackId: string) => void;
  /** Two bars of a beat from this moment, as a new project. */
  onFlip: (trackId: string, at: number) => void;
  /** Channels hit just now (from the keys), to light their pads. */
  lit: string[];
}) {
  const pads = project.channels.filter((c) => !isMelodic(c)).slice(0, 16);
  const [repeat, setRepeat] = useState<0 | 2 | 1>(0);
  const [down, setDown] = useState<string[]>([]);
  const timers = useRef(new Map<string, number>());
  const [track, setTrack] = useState(TRACKS[0]?.id ?? "");
  const timing = trackTiming(track);
  const dur = timing?.duration ?? 180;
  const [at, setAt] = useState(48);

  useEffect(() => {
    const t = timers.current;
    return () => t.forEach((id) => window.clearInterval(id));
  }, []);

  const press = (id: string, vel: number) => {
    onHit(id, vel);
    setDown((d) => [...d, id]);
    if (repeat) {
      const ms = ((60 / tempo / 4) * repeat) * 1000;
      timers.current.set(id, window.setInterval(() => onHit(id, vel * 0.85), ms));
    }
  };
  const lift = (id: string) => {
    window.clearInterval(timers.current.get(id));
    timers.current.delete(id);
    setDown((d) => d.filter((x) => x !== id));
  };

  return (
    <div className="flex flex-col gap-3" data-testid="studio-pads">
      <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[#aab3ca]">
        <button className={`${chip} flex items-center gap-1 aria-pressed:border-[#ec8a72] aria-pressed:text-[#ffb3a1]`} aria-pressed={rec} onClick={onRec} title="Record what you hit into the pattern">
          <span className={`h-2 w-2 rounded-full ${rec ? "bg-[#e0553c]" : "bg-[#59627f]"}`} />
          rec
        </button>
        <span className="ml-1">repeat</span>
        {(
          [
            [0, "off"],
            [2, "1/8"],
            [1, "1/16"],
          ] as const
        ).map(([v, l]) => (
          <button key={l} className={chip} aria-pressed={repeat === v} onClick={() => setRepeat(v)}>
            {l}
          </button>
        ))}
        <span className="ml-auto hidden text-[11.5px] text-[#8c95b0] sm:inline">keys 1–8 hit the first eight</span>
      </div>

      {pads.length ? (
        <div className="pad-grid" role="group" aria-label="Pads">
          {pads.map((c, i) => {
            const v = voiceById(c.voice);
            const color = v ? CAT_COLORS[v.cat] : "#aab3ca";
            const on = down.includes(c.id) || lit.includes(c.id);
            return (
              <button
                key={c.id}
                className="pad"
                data-on={on}
                data-testid={`pad-${i}`}
                style={{ ["--pad" as string]: color }}
                aria-label={`${v?.name ?? c.voice}${i < 8 ? ` (${i + 1})` : ""}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
                  // harder towards the top of the pad
                  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                  const y = r.height ? (e.clientY - r.top) / r.height : 0.3;
                  press(c.id, e.pointerType === "mouse" || !e.clientY ? 1 : Math.max(0.55, Math.min(1, 1.15 - y * 0.6)));
                }}
                onPointerUp={() => lift(c.id)}
                onPointerLeave={() => down.includes(c.id) && lift(c.id)}
                onPointerCancel={() => lift(c.id)}
                onKeyDown={(e) => {
                  if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
                    e.preventDefault();
                    e.stopPropagation();
                    press(c.id, 1);
                  }
                }}
                onKeyUp={(e) => (e.key === "Enter" || e.key === " ") && lift(c.id)}
                onContextMenu={(e) => e.preventDefault()}
              >
                <span className="pad-name">{v?.name ?? c.voice}</span>
                {i < 8 && <span className="pad-key">{i + 1}</span>}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="text-[12.5px] text-[#aab3ca]">No drum sounds in the rack yet. Add some from the sounds, or chop a beat below.</p>
      )}

      <section className="assist-card" aria-label="Sample a beat">
        <header>
          <h3>sample a beat</h3>
        </header>
        <div className="flex flex-wrap items-center gap-1.5">
          <select className="rounded-[6px] border border-[#343b55] bg-[#12152a] px-1.5 py-1 text-[12.5px] text-[#e9edf6]" value={track} onChange={(e) => setTrack(e.target.value)} aria-label="Beat to sample" data-testid="pads-track">
            {TRACKS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
          <button className={chip} onClick={() => onChop(track)} data-testid="pads-chop">
            chop onto pads
          </button>
        </div>
        <label className="flex items-center gap-2 text-[12px] text-[#aab3ca]">
          from
          <input
            type="range"
            className="deck-range min-w-0 flex-1"
            min={0}
            max={Math.max(8, Math.floor(dur - 8))}
            step={1}
            value={Math.min(at, Math.floor(dur - 8))}
            onChange={(e) => setAt(Number(e.target.value))}
            style={{ ["--fill" as string]: `${(Math.min(at, dur) / Math.max(8, dur - 8)) * 100}%` }}
            aria-valuetext={formatTime(at)}
            aria-label="Where to cut from"
          />
          <span className="w-10 font-mono text-[11px] tabular-nums">{formatTime(at)}</span>
          <button className={chip} onClick={() => onFlip(track, at)} data-testid="pads-flip">
            flip two bars
          </button>
        </label>
        <p className="text-[11.5px] text-[#8c95b0]">
          {playing ? "Chops play through the loop as soon as they're in a pattern." : "Chops load the first time you hit them."} A flip opens as a new project; undo brings yours back.
        </p>
      </section>
    </div>
  );
}
