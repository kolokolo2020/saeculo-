"use client";

import Image from "next/image";
import { useSiteStore } from "@/components/site/siteStore";
import {
  NextGlyph,
  PauseGlyph,
  PlayGlyph,
  PrevGlyph,
} from "@/components/site/Icons";
import { PROFILE } from "@/data/profile";
import { SONGS } from "@/data/songs";
import { formatTime } from "@/lib/audio";
import { stat } from "@/lib/stats";
import { useCurrentSong, useSongsStore } from "./songsStore";

// The Songs window: saeculo's released songs (from Apple Music). Its own
// look, apart from Beats' paper: dark glass over the playing song's cover,
// blurred. The release's cover large, what's playing, a seek
// bar over the 30-second preview, the transport, the links out to the
// whole song, and the list, newest first. The previews play one after
// the other.

const SPOTIFY = PROFILE.socials.find((s) => s.label === "Spotify")?.url;
const year = (d: string) => d.slice(0, 4);

function NowPlaying() {
  const song = useCurrentSong();
  const index = useSongsStore((s) => s.index);
  const playing = useSongsStore((s) => s.playing);
  const loading = useSongsStore((s) => s.loading);
  const error = useSongsStore((s) => s.error);
  const currentTime = useSongsStore((s) => s.currentTime);
  const state = error
    ? "PREVIEW UNAVAILABLE"
    : playing && loading
      ? "LOADING…"
      : playing
        ? "PREVIEW PLAYING"
        : currentTime > 0
          ? "PAUSED"
          : "30-SECOND PREVIEWS";
  const tone = error ? "text-rust" : playing ? "text-dusk" : "text-ink-2";
  return (
    <div className="flex min-w-0 flex-col gap-1" data-testid="songs-lcd">
      <p className="flex items-center justify-between gap-3 text-[11px] font-medium tracking-[0.16em] text-ink-2 uppercase">
        <span className="truncate">
          songs · {String(index + 1).padStart(2, "0")}/
          {String(SONGS.length).padStart(2, "0")}
        </span>
        <span
          aria-live="polite"
          className={`flex shrink-0 items-center gap-1.5 ${tone}`}
        >
          {playing && !error && (
            <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
          )}
          {state}
        </span>
      </p>
      <p
        className="mp-title truncate text-[30px] leading-[1.15] font-light tracking-[-0.01em] sm:text-[34px]"
        title={song?.title}
      >
        {song?.title ?? "—"}
      </p>
      <p className="truncate text-[14px] text-ink-2">
        {song
          ? `${song.release === song.title ? song.kind : song.release} · ${year(song.released)}`
          : " "}
      </p>
    </div>
  );
}

function Seek() {
  const currentTime = useSongsStore((s) => s.currentTime);
  const duration = useSongsStore((s) => s.duration);
  const seek = useSongsStore((s) => s.seek);
  const pct = duration ? (currentTime / duration) * 100 : 0;
  return (
    <div className="flex flex-col gap-1.5">
      <input
        type="range"
        className="mp-range w-full"
        aria-label="Seek in the preview"
        min={0}
        max={duration || 30}
        step={0.1}
        value={currentTime}
        onChange={(e) => seek(Number(e.target.value))}
        style={{ ["--fill" as string]: `${pct}%` }}
        data-testid="songs-seek"
      />
      <div className="flex items-center justify-between gap-3">
        <span className="mp-time tabular-nums" aria-hidden>
          {formatTime(currentTime)}
        </span>
        <span className="text-[12px] text-ink-2">preview from Apple Music</span>
        <span className="mp-time text-ink-2 tabular-nums" aria-hidden>
          {formatTime(duration || 30)}
        </span>
      </div>
    </div>
  );
}

function Transport() {
  const song = useCurrentSong();
  const playing = useSongsStore((s) => s.playing);
  const { toggle, prev, next } = useSongsStore.getState();
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="flex items-center gap-2">
        <button className="mp-skip" aria-label="Previous song" onClick={prev}>
          <PrevGlyph size={16} />
        </button>
        <button
          className="mp-play"
          aria-label={playing ? "Pause" : "Play"}
          onClick={toggle}
          data-testid="songs-play"
        >
          {playing ? (
            <PauseGlyph size={20} />
          ) : (
            <PlayGlyph size={20} className="translate-x-[1px]" />
          )}
        </button>
        <button className="mp-skip" aria-label="Next song" onClick={next}>
          <NextGlyph size={16} />
        </button>
      </div>
      {song && (
        <p className="flex items-center gap-4 text-[13px]">
          <span className="text-ink-2">whole song:</span>
          <a
            className="mp-link"
            href={song.apple}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => stat("social", { link: "Apple Music" })}
          >
            Apple Music <span aria-hidden>↗</span>
          </a>
          {SPOTIFY && (
            <a
              className="mp-link"
              href={SPOTIFY}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => stat("social", { link: "Spotify" })}
            >
              Spotify <span aria-hidden>↗</span>
            </a>
          )}
        </p>
      )}
    </div>
  );
}

function List() {
  const index = useSongsStore((s) => s.index);
  const playing = useSongsStore((s) => s.playing);
  const { play, toggle } = useSongsStore.getState();
  return (
    <ol className="min-h-0 flex-1 overflow-y-auto" aria-label="Songs">
      {SONGS.map((s, i) => {
        const current = i === index;
        return (
          <li key={s.id}>
            <button
              className="mp-row"
              aria-current={current}
              data-testid={`song-${s.id}`}
              onClick={() => (current ? toggle() : play(i))}
            >
              <span className="text-right font-mono text-[12px] text-ink-2 tabular-nums">
                {current && playing ? (
                  <span className="eq-bars text-dusk" aria-hidden>
                    <i />
                    <i />
                    <i />
                  </span>
                ) : (
                  i + 1
                )}
              </span>
              <span className="flex min-w-0 items-center gap-2.5">
                <Image
                  src={s.cover}
                  alt=""
                  width={28}
                  height={28}
                  quality={85}
                  className="h-[28px] w-[28px] shrink-0 rounded-[4px] border border-rule object-cover"
                />
                <span
                  className={`truncate text-[14.5px] ${current ? "font-medium" : ""}`}
                >
                  {s.title}
                </span>
                {current && (
                  <span className="sr-only">
                    {playing ? ", playing" : ", selected"}
                  </span>
                )}
              </span>
              <span className="hidden truncate text-[12.5px] text-ink-2 sm:block">
                {s.release === s.title ? s.kind : s.release}
              </span>
              <span className="text-right font-mono text-[12px] text-ink-2 tabular-nums">
                {year(s.released)}
              </span>
              <span className="text-right font-mono text-[12px] tabular-nums">
                {formatTime(s.seconds)}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/** Behind it all: the playing song's cover, blurred right out (a new song fades in over the last). */
function Backdrop() {
  const song = useCurrentSong();
  if (!song) return null;
  return (
    <div
      className="sp-bg"
      aria-hidden
      data-testid="songs-backdrop"
      data-cover={song.cover}
    >
      <Image
        key={song.cover}
        src={song.cover}
        alt=""
        fill
        sizes="96px"
        quality={60}
        className="sp-bg-img"
      />
    </div>
  );
}

export default function SongsWindow() {
  const song = useCurrentSong();
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <Backdrop />
      <div className="mp sp relative flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="mp-hero flex shrink-0 flex-col items-center gap-4 px-4 pt-5 pb-4 sm:flex-row sm:items-stretch sm:gap-6 sm:p-5">
          <div className="mp-cover">
            {song && (
              <Image
                src={song.cover}
                alt={`${song.release}: the cover`}
                width={248}
                height={248}
                sizes="(max-height: 560px) and (min-width: 640px) 120px, (max-height: 560px) 150px, 248px"
                quality={90}
                loading="eager"
                className="block h-full w-full object-cover"
                data-testid="songs-cover"
              />
            )}
          </div>
          <div className="flex w-full min-w-0 flex-1 flex-col justify-between gap-4 sm:py-0.5">
            <NowPlaying />
            <div className="flex flex-col gap-2">
              <Seek />
              <Transport />
            </div>
          </div>
        </div>

        <div className="mp-list flex min-h-[176px] flex-1 flex-col">
          <div className="mp-row mp-head" aria-hidden>
            <span className="text-right">#</span>
            <span>title</span>
            <span className="hidden sm:block">release</span>
            <span className="text-right">year</span>
            <span className="text-right">time</span>
          </div>
          <List />
        </div>
        <div className="mp-foot sticky bottom-0 flex shrink-0 items-center justify-between gap-2 px-4 py-2 text-[12.5px]">
          <span>{SONGS.length} songs · 30-second previews</span>
          <button
            className="mp-link"
            onClick={() => useSiteStore.getState().openWindow("beats")}
            data-testid="songs-to-beats"
          >
            the beats are in Beats
          </button>
        </div>
      </div>
    </div>
  );
}
