"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import AudioEngine from "@/components/player/AudioEngine";
import { readPosition, usePlayerStore } from "@/components/player/playerStore";
import BeatsWindow from "@/components/beats/BeatsWindow";
import SongsWindow from "@/components/songs/SongsWindow";
import { useSongsStore } from "@/components/songs/songsStore";
import { TRACKS } from "@/data/tracks";
import { statPlay, visitSource } from "@/lib/stats";
import { trackIndexFromHash } from "@/lib/trackLink";
import ContactWindow from "./ContactWindow";
import { BeatsIcon, ContactIcon, GameIcon, SocialsIcon, SongsIcon, StudioIcon } from "./Icons";
import ShortcutsCard from "./ShortcutsCard";
import { applyTheme, readCalm, readFront, readTheme, restoreSitePrefs, useSiteStore, type WindowId } from "./siteStore";
import SocialsWindow from "./SocialsWindow";
import Taskbar from "./Taskbar";
import { useShortcuts } from "./useShortcuts";
import Window from "./Window";

// The intro and the game are only downloaded when they're needed: returning
// visitors never fetch the intro, and nobody fetches the game until they
// open it.
const BlockIntro = dynamic(() => import("@/components/intro/BlockIntro"), { ssr: false });
const Game = dynamic(() => import("@/components/game/Game"), { ssr: false, loading: () => <GameLoading /> });

const SEEN_KEY = "saeculo-intro-seen";
const noop = () => () => {};

function GameLoading() {
  return (
    <div className="fixed inset-0 z-[2000] grid place-items-center bg-black font-lcd text-[22px] text-[#cfc6b3]" role="status">
      closing the laptop…
    </div>
  );
}

// The desk: warm stone with a fine dot screen (globals.css).
function Wallpaper() {
  return <div className="wallpaper pointer-events-none" aria-hidden />;
}

type Place = WindowId | "game" | "studio";
const ICONS: { id: Place; label: string; Icon: typeof BeatsIcon }[] = [
  { id: "songs", label: "Songs", Icon: SongsIcon },
  { id: "beats", label: "Beats", Icon: BeatsIcon },
  { id: "socials", label: "Socials", Icon: SocialsIcon },
  { id: "contact", label: "Contact", Icon: ContactIcon },
  { id: "game", label: "Game", Icon: GameIcon },
  { id: "studio", label: "Studio", Icon: StudioIcon },
];

/** The desktop. On a beat's own page (/beat/<id>) that beat is ready in Beats. */
export default function Site({ initialTrackId }: { initialTrackId?: string } = {}) {
  useShortcuts();
  const windows = useSiteStore((s) => s.windows);
  const gameOpen = useSiteStore((s) => s.gameOpen);
  const studioDirect = useSiteStore((s) => s.studioDirect);
  const introOpen = useSiteStore((s) => s.introOpen);
  // false while rendering on the server and hydrating, true after
  /** The player the visit opens on. */
  const first = useRef<"songs" | "beats">("songs");
  const ready = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );

  // where this visit came from (?ref=…), and each beat's first play
  useEffect(() => {
    visitSource();
    return usePlayerStore.subscribe((s, prev) => {
      if (s.playing && !(prev.playing && prev.trackIndex === s.trackIndex)) {
        const t = TRACKS[s.trackIndex];
        if (t) statPlay(t.id);
      }
    });
  }, []);

  // first paint: intro for first-time visitors, straight in for everyone else
  useEffect(() => {
    useSiteStore.setState({
      calm: readCalm() || window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    });
    restoreSitePrefs();
    // a #track= link wins over the page's own beat; with neither, the beat
    // and the moment the visitor left off at last time
    const fromHash = trackIndexFromHash(window.location.hash);
    const fromPage = initialTrackId ? TRACKS.findIndex((t) => t.id === initialTrackId) : -1;
    const fromLink = fromHash >= 0 ? fromHash : fromPage;
    const player = usePlayerStore.getState();
    if (fromLink >= 0) player.selectTrack(fromLink, false);
    else {
      const left = readPosition();
      if (left) {
        if (left.index !== player.trackIndex) player.selectTrack(left.index, false);
        player.resumeAt(left.t);
      }
    }
    // the visit opens on the songs, unless it's for a beat (a link to one),
    // or the visitor was in Beats last time
    first.current = fromLink >= 0 ? "beats" : readFront();
    if (first.current === "songs") useSongsStore.setState({ active: true });
    const site = useSiteStore.getState();
    if (document.documentElement.dataset.intro === "skip") site.openWindow(first.current);
    else site.setIntroOpen(true);
  }, [initialTrackId]);

  // day or night: the visitor's choice, else the system's, following it live
  useEffect(() => {
    const dark = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const night = readTheme() ?? dark.matches;
      applyTheme(night);
      useSiteStore.setState({ night });
    };
    apply();
    const onChange = () => readTheme() === null && apply();
    dark.addEventListener("change", onChange);
    return () => dark.removeEventListener("change", onChange);
  }, []);

  // a share link followed while the site is already open
  useEffect(() => {
    const onHash = () => {
      const i = trackIndexFromHash(window.location.hash);
      if (i < 0) return;
      usePlayerStore.getState().selectTrack(i, false);
      useSiteStore.getState().openWindow("beats");
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const endIntro = useCallback(() => {
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      // not remembered: they'll see it again next time
    }
    document.documentElement.dataset.intro = "skip";
    const site = useSiteStore.getState();
    site.setIntroOpen(false);
    site.openWindow(first.current);
  }, []);

  // the intro's last shot goes into the laptop's screen: the desktop is
  // there, Songs open (or Beats), by the time it opens up
  const revealDesktop = useCallback(() => useSiteStore.getState().openWindow(first.current), []);

  // the game takes the speakers: the song stops
  useEffect(() => useSiteStore.subscribe((s, prev) => s.gameOpen && !prev.gameOpen && useSongsStore.getState().pause()), []);

  const open = (id: Place) => {
    const site = useSiteStore.getState();
    if (id === "game") site.setGameOpen(true);
    else if (id === "studio") site.openStudio();
    else site.openWindow(id);
  };

  return (
    <main className="fixed inset-0 overflow-clip select-none" data-ready={ready}>
      <AudioEngine />
      <div className="desktop absolute inset-0" inert={gameOpen || introOpen}>
        <Wallpaper />
        <h1 className="sr-only">saeculo: songs, instrumentals &amp; beats</h1>

        <nav
          aria-label="Desktop"
          className="desk-nav absolute top-[42%] left-1/2 grid -translate-x-1/2 -translate-y-1/2 grid-cols-2 gap-x-8 gap-y-6 sm:top-4 sm:left-3 sm:translate-x-0 sm:translate-y-0 sm:grid-cols-1 sm:gap-3"
        >
          {ICONS.map(({ id, label, Icon }) => [
            // the game and its studio are apart from the music: a line, then the two of them
            id === "game" && <span key="sep" className="desk-sep" aria-hidden />,
            <button
              key={id}
              className="desk-icon"
              data-testid={`icon-${id}`}
              aria-pressed={id === "game" ? gameOpen && !studioDirect : id === "studio" ? gameOpen && studioDirect : windows[id].open && !windows[id].minimized}
              onClick={() => open(id)}
            >
              <Icon size={48} />
              <span>{label}</span>
            </button>,
          ])}
        </nav>

        <Window id="songs" width={760} height={900} icon={<SongsIcon size={16} />}>
          <SongsWindow />
        </Window>
        {/* tall enough for the whole tracklist on a big screen; the window keeps to the screen */}
        <Window id="beats" width={780} height={980} icon={<BeatsIcon size={16} />}>
          <BeatsWindow />
        </Window>
        <Window id="socials" width={400} height={480} icon={<SocialsIcon size={16} />}>
          <SocialsWindow />
        </Window>
        <Window id="contact" width={440} height={430} icon={<ContactIcon size={16} />}>
          <ContactWindow />
        </Window>

        <Taskbar onReplayIntro={() => useSiteStore.getState().setIntroOpen(true)} />
        <ShortcutsCard />
      </div>

      {/* film grain for the intro and the game; the desktop stays clean paper */}
      {(gameOpen || introOpen) && <div className="grain" aria-hidden />}
      {!ready && <div className="intro-cover" aria-hidden />}
      {introOpen && <BlockIntro onDone={endIntro} onReveal={revealDesktop} />}
      {gameOpen && <Game onExit={() => useSiteStore.getState().setGameOpen(false)} />}
    </main>
  );
}
