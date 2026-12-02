"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { setMuffle, usePlayerStore } from "@/components/player/playerStore";
import { useSiteStore } from "@/components/site/siteStore";
import { createScene, T, type Shot } from "./block";
import { hush } from "./city";
import s from "./block.module.css";

// The way in, once. It plays by itself, one straight push: the block at
// night, in the game's pixels, the camera across the street; it goes
// straight in to the one lit window, through the glass, across the room to
// the laptop open on the desk, where the music software is open on a
// finished beat (the instruments, the bass and the drums laid out, the
// playhead running), and into the screen, which gives way to the desktop
// with Beats open. Nothing to press. Sound needs a gesture: a click or a
// key on the way starts the beat (from the laptop, muffled, opening up as
// the camera gets to the screen) and hurries it along; if the page has
// already had one (a replay from the clock menu), the beat starts by
// itself as the camera gets into the room. Skip or Esc skips it;
// returning visitors don't see it (Site.tsx), and the clock menu replays
// it. With reduced motion or still visuals: one still picture of the
// screen, close up, for a moment, then a quick fade.

type Phase = Shot | "out";

/** Hurrying along: how much faster the clock runs. */
const HURRY = 2.2;
/** The still version: how long the picture stays, and the fade. */
const STILL_MS = 2200;
const STILL_OUT_MS = 380;

/** Whether this page has had a click or a key yet (what lets sound start). */
const activated = () => (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? false;

export default function BlockIntro({ onDone, onReveal }: { onDone: () => void; onReveal?: () => void }) {
  const [reduced] = useState(() => useSiteStore.getState().calm || document.documentElement.dataset.calm === "true" || window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [phase, setPhase] = useState<Phase>(() => (reduced ? "screen" : "outside"));

  const canvasRef = useRef<HTMLCanvasElement>(null);
  // the intro's own clock: ms, running at `rate` (faster while hurrying)
  const clock = useRef({ now: 0, rate: 1 });
  const done = useRef(false);
  const phaseRef = useRef<Phase>(phase);
  const onDoneRef = useRef(onDone);
  const onRevealRef = useRef(onReveal);
  useEffect(() => {
    onDoneRef.current = onDone;
    onRevealRef.current = onReveal;
  }, [onDone, onReveal]);

  /** The beat, from the laptop: muffled until the camera's at the screen. */
  const startMusic = useCallback((muffled: boolean) => {
    const p = usePlayerStore.getState();
    if (p.playing) return;
    if (muffled) setMuffle(0.6, 0);
    p.play();
    if (muffled) setMuffle(0, Math.max(0.3, (T.open - clock.current.now) / 1000));
  }, []);

  const finish = useCallback((fast = false) => {
    if (done.current) return;
    done.current = true;
    hush(fast ? 0.1 : 0.4);
    setMuffle(0, fast ? 0.2 : 0.6);
    onDoneRef.current();
  }, []);

  // music already playing (a replay): it goes quiet, behind the walls, and opens up on the way in
  useEffect(() => {
    if (usePlayerStore.getState().playing) {
      setMuffle(1, 0.6);
      if (!reduced) setMuffle(0, (T.open - 300) / 1000);
    }
    return () => hush(0.1);
  }, [reduced]);

  const enterPhase = useCallback((next: Phase) => {
    if (phaseRef.current === next) return;
    phaseRef.current = next;
    setPhase(next);
  }, []);

  // ---------------------------------------------------------- the picture

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    if (reduced) {
      let alive = true;
      const draw = () => {
        if (!alive) return;
        scene.resize();
        scene.still();
      };
      const scene = createScene(el, draw);
      draw();
      // and again once the fonts are in, for the screen's text
      void document.fonts?.ready.then(draw);
      window.addEventListener("resize", draw);
      onRevealRef.current?.();
      return () => {
        alive = false;
        window.removeEventListener("resize", draw);
        scene.destroy();
      };
    }
    const scene = createScene(el);
    const onResize = () => scene.resize();
    window.addEventListener("resize", onResize);

    let raf = 0;
    let last = performance.now();
    const loop = (real: number) => {
      raf = requestAnimationFrame(loop);
      const c = clock.current;
      c.now += Math.min(100, real - last) * c.rate;
      last = real;
      const shot = scene.frame(c.now);
      if (done.current) return;
      if (shot === "room" && phaseRef.current === "outside" && activated()) startMusic(true);
      if (shot === "screen" && phaseRef.current !== "screen") {
        if (activated()) startMusic(false);
        onRevealRef.current?.();
      }
      enterPhase(shot);
      if (c.now >= T.end) finish();
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      scene.destroy();
    };
  }, [reduced, enterPhase, finish, startMusic]);

  // ---------------------------------------------------------- the still version

  useEffect(() => {
    if (!reduced) return;
    const id = phase === "out" ? setTimeout(() => finish(), STILL_OUT_MS) : setTimeout(() => enterPhase("out"), STILL_MS);
    return () => clearTimeout(id);
  }, [reduced, phase, enterPhase, finish]);

  // ---------------------------------------------------------- input

  /** A click or a key: the beat on (it's a gesture), and on in, faster. */
  const act = () => {
    if (done.current) return;
    const ph = phaseRef.current;
    startMusic(!reduced && ph !== "screen");
    if (reduced) {
      if (ph !== "out") enterPhase("out");
      return;
    }
    clock.current.rate = HURRY;
  };

  const skip = () => {
    startMusic(false);
    finish(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") skip();
      // a focused button (Skip) answers its own Enter and Space
      else if ((e.key === "Enter" || e.key === " ") && e.target instanceof Element && e.target.closest("button")) return;
      else if (e.key.length === 1 || e.key === "Enter") {
        // any key: letters, numbers, space, Enter (not Tab, arrows or modifiers)
        e.preventDefault();
        act();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className={`${s.root} ${reduced ? s.still : ""}`} role="dialog" aria-label="Intro" data-phase={phase} onClick={act}>
      <canvas ref={canvasRef} className={s.layer} aria-hidden />
      <div className={`${s.layer} ${s.vignette}`} aria-hidden />
      <p className="sr-only">Into the room, to the laptop: a beat open in the music software.</p>

      <button
        className={s.skip}
        onClick={(e) => {
          e.stopPropagation();
          skip();
        }}
      >
        Skip · Esc
      </button>
    </div>
  );
}
