import { create } from "zustand";
import { usePlayerStore } from "@/components/player/playerStore";
import { SONGS } from "@/data/songs";

// The Songs player: Apple's 30-second previews of saeculo's songs, one
// after the other. Its own <audio> element, apart from the beats player,
// and only one of the two plays at a time: starting a song pauses the
// beat, and a beat starting pauses the song.

interface SongsState {
  index: number;
  playing: boolean;
  loading: boolean;
  error: boolean;
  currentTime: number;
  duration: number;
  /** A song has been played this visit (the taskbar shows it, not the beat). */
  active: boolean;
  play: (index?: number) => void;
  pause: () => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (t: number) => void;
  /** 0–1, for the intro (sound from the laptop, getting louder on the way in). */
  setLevel: (v: number) => void;
}

let audio: HTMLAudioElement | null = null;

function element() {
  if (audio || typeof window === "undefined") return audio;
  audio = new Audio();
  audio.preload = "none";
  const set = useSongsStore.setState;
  audio.addEventListener("playing", () => set({ playing: true, loading: false, error: false }));
  audio.addEventListener("pause", () => set({ playing: false }));
  audio.addEventListener("waiting", () => set({ loading: true }));
  audio.addEventListener("timeupdate", () => set({ currentTime: audio!.currentTime }));
  audio.addEventListener("durationchange", () => set({ duration: Number.isFinite(audio!.duration) ? audio!.duration : 30 }));
  audio.addEventListener("error", () => set({ playing: false, loading: false, error: true }));
  // one preview ends: on to the next song, and stop after the last
  audio.addEventListener("ended", () => {
    const { index } = useSongsStore.getState();
    if (index < SONGS.length - 1) useSongsStore.getState().play(index + 1);
    else set({ playing: false, currentTime: 0 });
  });
  return audio;
}

export const useSongsStore = create<SongsState>((set, get) => ({
  index: 0,
  playing: false,
  loading: false,
  error: false,
  currentTime: 0,
  duration: 30,
  active: false,

  play: (index) => {
    const a = element();
    const song = SONGS[index ?? get().index];
    if (!a || !song) return;
    if (index !== undefined && index !== get().index) {
      a.src = song.preview;
      set({ index, currentTime: 0, duration: 30, error: false });
    } else if (!a.src) a.src = song.preview;
    // the beat stops for the song
    if (usePlayerStore.getState().playing) usePlayerStore.getState().pause();
    set({ active: true, loading: a.readyState < 3 });
    a.play().catch(() => set({ loading: false }));
  },
  pause: () => audio?.pause(),
  toggle: () => (get().playing ? get().pause() : get().play()),
  next: () => get().play((get().index + 1) % SONGS.length),
  prev: () => {
    // back to the start of this one, unless it's only just started
    if (audio && audio.currentTime > 3) return get().seek(0);
    get().play((get().index - 1 + SONGS.length) % SONGS.length);
  },
  seek: (t) => {
    if (!audio) return;
    audio.currentTime = Math.max(0, Math.min(t, audio.duration || 30));
    set({ currentTime: audio.currentTime });
  },
  setLevel: (v) => {
    if (audio) audio.volume = Math.max(0, Math.min(1, v));
  },
}));

// a beat starting stops the song
if (typeof window !== "undefined")
  usePlayerStore.subscribe((s, prev) => {
    if (s.playing && !prev.playing && useSongsStore.getState().playing) {
      useSongsStore.getState().pause();
      useSongsStore.setState({ active: false });
    }
  });

export const useCurrentSong = () => useSongsStore((s) => SONGS[s.index]);

// the browser checks (scripts/verify.mjs) read the preview player here, in development
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production")
  (window as unknown as { __songs: unknown }).__songs = { paused: () => audio?.paused ?? true, src: () => audio?.src ?? "", level: () => audio?.volume ?? 1 };
