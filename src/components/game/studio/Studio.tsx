"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { CloseGlyph, PlayGlyph, StopGlyph } from "@/components/site/Icons";
import { TRACKS } from "@/data/tracks";
import { formatTime } from "@/lib/audio";
import HelperChat from "./HelperChat";
import { applyPart, humanize, type AssistOpts, type Part } from "./assist";
import Browser from "./Browser";
import { render, type Engine } from "./engine";
import Keys, { KEY_CODES } from "./Keys";
import Mixer from "./Mixer";
import Pads, { PAD_KEYS } from "./Pads";
import PianoRoll from "./PianoRoll";
import { PRESETS } from "./presets";
import { clone, emptyPattern, emptyProject, isMelodic, loadStore, makeChannel, MAX_CHANNELS, PATTERN_NAMES, PROJECT_SLOTS, saveStore, stepsOf, type Channel, type Master, type Note, type Project, type Store } from "./project";
import Rack from "./Rack";
import { sampleProject } from "./sample";
import { KEY_NAMES, SCALES } from "./scales";
import Song from "./Song";
import { chip } from "./ui";
import { voiceById, type Voice } from "./voices";
import { encodeWav } from "./wav";

// The studio: a transport across the top, the sound browser on the left,
// the channel rack, and a bottom panel with the piano roll, the mixer and
// the song. Everything edits one project, which autosaves in the browser.

type Tab = "pads" | "roll" | "mixer" | "song";
/** On a phone, one thing at a time. */
type View = "pads" | "rack" | "notes" | "mixer" | "song" | "sounds";
const VIEWS: [View, string][] = [
  ["rack", "steps"],
  ["notes", "notes"],
  ["pads", "pads"],
  ["mixer", "mix"],
  ["song", "song"],
  ["sounds", "sounds"],
];
const TABS: [Tab, string][] = [
  ["roll", "piano roll"],
  ["pads", "pads"],
  ["mixer", "mixer"],
  ["song", "song"],
];

// First visit: four small things, one line, each crossed off as you do it.
// Not a tutorial: it never blocks anything and it goes away for good.
const TIPS_KEY = "saeculo-studio-tips";
const TIPS: [string, string, string][] = [
  ["play", "press play (Space)", "press play"],
  ["step", "click squares to add hits", "tap squares to add hits"],
  ["keys", "play notes on A S D F… over the loop", "play the keyboard over the loop"],
  ["save", "project ▾ → save: it becomes a tape on your shelf", "project ▾ → save: it becomes a tape on your shelf"],
];
function loadTips(): { done: string[]; hidden: boolean } {
  try {
    const raw = JSON.parse(localStorage.getItem(TIPS_KEY) ?? "null");
    if (raw && Array.isArray(raw.done)) return { done: raw.done.filter((d: unknown) => typeof d === "string"), hidden: raw.hidden === true };
  } catch {
    // start over
  }
  return { done: [], hidden: false };
}

export default function Studio({
  engine,
  load,
  onLoaded,
  found,
  fresh,
  onSeen,
  onClose,
  exitLabel = "room",
  onRoom,
}: {
  engine: Engine;
  /** A project to open on arrival (from "sample this"), undoable. */
  load?: { project: Project; msg: string } | null;
  onLoaded?: () => void;
  found: string[];
  fresh: string[];
  onSeen: () => void;
  onClose: () => void;
  /** What the close button goes back to: the room, or the desk (opened from the desktop). */
  exitLabel?: "room" | "desk";
  /** Opened from the desktop: walk out into the game instead. */
  onRoom?: () => void;
}) {
  const [project, setProject] = useState<Project>(engine.project);
  const [pattern, setPatternState] = useState(engine.pattern);
  const [playing, setPlaying] = useState(engine.playing);
  const [loading, setLoading] = useState(engine.loading);
  const [pos, setPos] = useState({ step: -1, pattern: 0, slot: -1 });
  const [level, setLevel] = useState(0);
  // start on something with notes, so the keyboard plays a tune rather than a kick
  const [selected, setSelected] = useState<string | null>((engine.project.channels.find(isMelodic) ?? engine.project.channels[0])?.id ?? null);
  const [rollCh, setRollCh] = useState<string | null>(engine.project.channels.find(isMelodic)?.id ?? null);
  // you build it: the grid and the piano roll come first; the helper's a button away
  const [tab, setTab] = useState<Tab>("roll");
  const [view, setView] = useState<View>("rack");
  const [helper, setHelper] = useState(false);
  const [narrow, setNarrow] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  const [lit, setLit] = useState<string[]>([]);
  const [sounds, setSounds] = useState(false);
  const [store, setStore] = useState<Store>(loadStore);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [freshOnOpen] = useState(fresh);
  const root = useRef<HTMLDivElement>(null);
  const history = useRef<Project[]>([]);
  const lastEdit = useRef({ key: "", at: 0 });
  const saveTimer = useRef(0);
  // playing live
  const [octave, setOctave] = useState(0);
  const [rec, setRec] = useState(false);
  const [held, setHeld] = useState<number[]>([]);
  const live = useRef(new Map<number, { release: () => void; step: number; pattern: number; midi: number; at: number; channel: string }>());
  const [tips, setTips] = useState(loadTips);
  const [touch] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  const tick = useCallback((id: string) => {
    setTips((t) => {
      if (t.done.includes(id)) return t;
      const next = { ...t, done: [...t.done, id] };
      try {
        localStorage.setItem(TIPS_KEY, JSON.stringify(next));
      } catch {
        // this visit only
      }
      return next;
    });
  }, []);
  const hideTips = () => {
    const next = { ...tips, hidden: true };
    setTips(next);
    try {
      localStorage.setItem(TIPS_KEY, JSON.stringify(next));
    } catch {
      // this visit only
    }
  };

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const on = () => setNarrow(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  useEffect(() => engine.listen(() => {
    setPlaying(engine.playing);
    setLoading(engine.loading);
    if (engine.playing) tick("play");
  }), [engine, tick]);

  // let go of anything still sounding when the studio closes
  useEffect(() => {
    const held = live.current;
    return () => held.forEach((n) => n.release());
  }, []);

  useEffect(() => {
    root.current?.focus();
    if (fresh.length) onSeen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // playheads and the meter
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let lastStep = -2;
    let frame = 0;
    const loop = () => {
      const p = engine.position();
      if (p.step !== lastStep) {
        lastStep = p.step;
        setPos(p);
      }
      if (++frame % 3 === 0) setLevel(engine.level());
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, engine]);

  const persist = useCallback((p: Project, slots?: (Project | null)[]) => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      setStore((s) => {
        const next = { current: p, slots: slots ?? s.slots };
        saveStore(next);
        return next;
      });
    }, 300);
  }, []);

  /** Every edit goes through here: undo history, the engine, autosave. */
  const commit = useCallback(
    (next: Project, coalesce = "") => {
      const now = performance.now();
      const merge = coalesce && lastEdit.current.key === coalesce && now - lastEdit.current.at < 900;
      if (!merge) {
        history.current.push(project);
        if (history.current.length > 80) history.current.shift();
        setCanUndo(true);
      }
      lastEdit.current = { key: coalesce, at: now };
      setProject(next);
      engine.setProject(next);
      persist(next);
    },
    [project, engine, persist],
  );

  const edit = (fn: (p: Project) => void, coalesce = "") => {
    const next = clone(project);
    fn(next);
    commit(next, coalesce);
  };

  const undo = () => {
    const prev = history.current.pop();
    setCanUndo(history.current.length > 0);
    if (!prev) return;
    setProject(prev);
    engine.setProject(prev);
    persist(prev);
    flash("Undone.");
  };

  const flash = (msg: string, ms = 2400) => {
    setNote(msg);
    window.setTimeout(() => setNote((n) => (n === msg ? "" : n)), ms);
  };

  const setPattern = (i: number) => {
    setPatternState(i);
    engine.selectPattern(i);
  };

  const loadProject = (p: Project, msg: string, ms?: number) => {
    history.current.push(project);
    setCanUndo(true);
    const next = clone(p);
    setProject(next);
    engine.setProject(next);
    persist(next);
    setSelected((next.channels.find(isMelodic) ?? next.channels[0])?.id ?? null);
    setRollCh(next.channels.find(isMelodic)?.id ?? null);
    setPattern(0);
    flash(msg, ms);
  };

  useEffect(() => {
    if (!load) return;
    const t = window.setTimeout(() => {
      loadProject(load.project, load.msg, 7000);
      onLoaded?.();
      void engine.start();
    }, 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  // ------------------------------------------------------------ channel edits

  const onChannel = (id: string, partial: Partial<Channel>) =>
    edit((p) => {
      const c = p.channels.find((x) => x.id === id);
      if (c) Object.assign(c, partial);
    }, `ch-${id}-${Object.keys(partial).join()}`);

  const onStep = (id: string, step: number, soft: boolean) =>
    edit((p) => {
      const pat = p.patterns[pattern];
      const s = stepsOf(pat, id, p.length);
      s[step] = soft ? (s[step] === 0 ? 0.6 : s[step] < 1 ? 1 : 0.6) : s[step] > 0 ? 0 : 1;
      pat.steps[id] = s;
      const c = p.channels.find((x) => x.id === id);
      if (c && s[step] > 0 && !engine.playing) void engine.preview(c.voice, { midi: 60 + c.pitch, channel: id });
      if (s[step] > 0) tick("step");
    });

  const addChannel = (v: Voice) => {
    if (project.channels.length >= MAX_CHANNELS) return flash(`The rack holds ${MAX_CHANNELS} channels.`);
    const c = makeChannel(v.id, v.kind === "melodic" ? { rev: 0.25 } : {});
    edit((p) => {
      p.channels.push(c);
    });
    setSelected(c.id);
    if (v.kind === "melodic") {
      setRollCh(c.id);
      setTab("roll");
    }
    flash(`Added ${v.name}.`);
  };

  const swapVoice = (v: Voice) => {
    if (!selected) return;
    const old = project.channels.find((c) => c.id === selected);
    if (!old) return;
    const wasMelodic = isMelodic(old);
    edit((p) => {
      const c = p.channels.find((x) => x.id === selected)!;
      c.voice = v.id;
      // a drum row can't keep notes, a melodic row can't keep steps
      if (wasMelodic !== (v.kind === "melodic")) p.patterns.forEach((pat) => {
        delete pat.notes[c.id];
        delete pat.steps[c.id];
      });
    });
    if (v.kind === "melodic") setRollCh(selected);
    flash(`Now ${v.name}.`);
  };

  const removeChannel = (id: string) => {
    edit((p) => {
      p.channels = p.channels.filter((c) => c.id !== id);
      p.patterns.forEach((pat) => {
        delete pat.steps[id];
        delete pat.notes[id];
      });
    });
    if (selected === id) setSelected(null);
    if (rollCh === id) setRollCh(null);
  };

  const moveChannel = (id: string, dir: -1 | 1) =>
    edit((p) => {
      const i = p.channels.findIndex((c) => c.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= p.channels.length) return;
      [p.channels[i], p.channels[j]] = [p.channels[j], p.channels[i]];
    });

  const onNotes = (id: string, notes: Note[], coalesce?: string) =>
    edit((p) => {
      p.patterns[pattern].notes[id] = notes;
    }, coalesce ? `${coalesce}-${id}` : "");

  const onMaster = (partial: Partial<Master>) =>
    edit((p) => {
      Object.assign(p.master, partial);
    }, `master-${Object.keys(partial).join()}`);

  // ------------------------------------------------------------ files

  const exportWav = async (what: "pattern" | "song") => {
    setBusy(true);
    flash("Bouncing…");
    try {
      const buf = await render(project, what, pattern);
      const url = URL.createObjectURL(encodeWav(buf));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${project.name.replace(/[^\w\- ]+/g, "").trim() || "beat"}${what === "pattern" ? ` ${PATTERN_NAMES[pattern]}` : ""}.wav`;
      a.dataset.testid = "studio-download";
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      flash(`Saved ${a.download} (${Math.round(buf.duration)} s).`);
    } catch {
      flash("Couldn't bounce that one.");
    } finally {
      setBusy(false);
    }
  };

  const saveSlot = (i: number) => {
    const slots = [...store.slots];
    slots[i] = clone(project);
    const next = { current: project, slots };
    setStore(next);
    saveStore(next);
    tick("save");
    flash(`Saved to slot ${i + 1}. It's on your shelf at home.`);
  };

  // ------------------------------------------------------------ playing live

  const liveCh = project.channels.find((c) => c.id === selected) ?? project.channels.find((c) => c.id === rollCh) ?? null;
  const liveMelodic = !!liveCh && isMelodic(liveCh);
  const liveBase = liveMelodic ? (voiceById(liveCh!.voice)?.cat === "808 & bass" ? 36 : 48) + octave * 12 : 60 + octave * 12;

  const noteDown = (semi: number, time: number) => {
    if (!liveCh || live.current.has(semi)) return;
    const midi = liveBase + semi;
    const release = engine.noteOn(liveCh.voice, midi + liveCh.pitch, liveCh.id);
    const at = rec ? engine.nearestStep() : null;
    live.current.set(semi, { release, step: at?.step ?? -1, pattern: at?.pattern ?? pattern, midi, at: time, channel: liveCh.id });
    setHeld([...live.current.keys()]);
    tick("keys");
    // a drum hit is written the moment it lands
    if (at && !liveMelodic) {
      edit((p) => {
        const pat = p.patterns[at.pattern];
        const s = stepsOf(pat, liveCh.id, p.length);
        s[at.step] = 1;
        pat.steps[liveCh.id] = s;
      }, "rec");
    }
  };

  const noteUp = (semi: number, time: number) => {
    const n = live.current.get(semi);
    if (!n) return;
    live.current.delete(semi);
    setHeld([...live.current.keys()]);
    n.release();
    if (n.step < 0 || !liveMelodic || n.channel !== liveCh?.id) return;
    // a note is written when it's let go, as long as it was held (to the nearest step)
    const stepMs = (60 / project.tempo / 4) * 1000;
    const len = Math.max(1, Math.min(project.length - n.step, Math.round((time - n.at) / stepMs)));
    edit((p) => {
      const pat = p.patterns[n.pattern];
      const notes = (pat.notes[n.channel] ?? []).filter((x) => !(x.step === n.step && x.midi === n.midi));
      pat.notes[n.channel] = [...notes, { step: n.step, midi: n.midi, len, vel: 0.9 }];
    }, "rec");
  };

  const toggleRec = () => {
    const on = !rec;
    setRec(on);
    if (on && !engine.playing) void engine.start();
    flash(on ? "Recording: what you play goes into the pattern. Ctrl+Z takes it back." : "Stopped recording.");
  };

  // ------------------------------------------------------------ pads, the helper, sampling

  const hitPad = (id: string, vel: number) => {
    const c = project.channels.find((x) => x.id === id);
    if (!c) return;
    engine.noteOn(c.voice, 60 + c.pitch, c.id, vel)();
    setLit((l) => [...l, id]);
    window.setTimeout(() => setLit((l) => l.filter((x, i) => x !== id || i !== l.indexOf(id))), 140);
    const at = rec && engine.playing ? engine.nearestStep() : null;
    if (at)
      edit((p) => {
        const pat = p.patterns[at.pattern];
        const s = stepsOf(pat, id, p.length);
        s[at.step] = Math.max(s[at.step], vel >= 0.9 ? 1 : 0.6);
        pat.steps[id] = s;
      }, "rec");
  };
  // the pads hold on to this across a held repeat, so it always edits the latest project
  const hitRef = useRef(hitPad);
  useLayoutEffect(() => {
    hitRef.current = hitPad;
  });
  const hit = useCallback((id: string, vel: number) => hitRef.current(id, vel), []);

  const chop = (trackId: string) => {
    const t = TRACKS.find((x) => x.id === trackId);
    if (!t) return;
    let added = 0;
    edit((p) => {
      for (let i = 1; i <= 8; i++) {
        const v = `chop:${trackId}:${i}`;
        if (p.channels.some((c) => c.voice === v)) continue;
        if (p.channels.length >= MAX_CHANNELS) break;
        p.channels.push(makeChannel(v, { vol: 0.85, rev: 0.05 }));
        added++;
      }
    });
    flash(added ? `${added} chops of ${t.title} on the pads. Hit them, or turn on rec and play them in.` : project.channels.length >= MAX_CHANNELS ? `The rack's full (${MAX_CHANNELS} channels). Remove something first.` : `${t.title}'s chops are already on the pads.`, 4200);
  };

  const flip = (trackId: string, at: number) => {
    const t = TRACKS.find((x) => x.id === trackId);
    const p = t && sampleProject(t.id, at, t.key);
    if (!p || !t) return flash("Couldn't cut that one.");
    loadProject(p, `Cut two bars of ${t.title} from ${formatTime(at)}. Undo brings back what you had.`, 6000);
    void engine.start();
  };

  const write = (part: Part | "all", o: AssistOpts, seed: number) => {
    let msg = "";
    edit((p) => {
      msg = applyPart(p, pattern, part, o, seed);
    });
    flash(msg || "Nothing written.", 4800);
    if (!engine.playing) void engine.start();
  };

  const beat = (o: AssistOpts, seed: number) => {
    let msg = "";
    edit((p) => {
      Object.assign(p, { tempo: o.mood.tempo, swing: o.mood.swing, scale: o.mood.scale, length: 32, mode: "pattern" });
      p.patterns[pattern] = emptyPattern();
      msg = applyPart(p, pattern, "all", o, seed);
    });
    flash(`${o.mood.name}, ${o.mood.tempo} bpm. ${msg} Again for another; undo to go back.`, 6000);
    if (!engine.playing) void engine.start();
  };

  const humanizeSelected = () => {
    if (!selected) return;
    edit((p) => humanize(p, pattern, selected, Date.now()));
    flash("Loosened up: the hits and notes aren't all the same now.");
  };

  // ------------------------------------------------------------ keys

  const onKeyDown = (e: React.KeyboardEvent) => {
    const el = e.target as HTMLElement;
    const typing = !!el.closest("input, select, textarea");
    if (e.key === "Escape") {
      e.stopPropagation();
      if (helper) {
        setHelper(false);
        root.current?.focus();
      } else onClose();
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !typing) {
      e.preventDefault();
      undo();
    } else if (e.key === " " && !typing && !el.closest("button, [role=application]")) {
      e.preventDefault();
      if (engine.playing) engine.stop();
      else void engine.start();
    } else if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (e.code === "KeyZ" || e.code === "KeyX") {
        e.preventDefault();
        if (!e.repeat) setOctave((o) => Math.max(-2, Math.min(2, o + (e.code === "KeyZ" ? -1 : 1))));
      } else if (PAD_KEYS.includes(e.code)) {
        e.preventDefault();
        const pad = project.channels.filter((c) => !isMelodic(c))[PAD_KEYS.indexOf(e.code)];
        if (pad && !e.repeat) hitPad(pad.id, e.shiftKey ? 0.6 : 1);
      } else if (e.code in KEY_CODES) {
        e.preventDefault();
        if (!e.repeat) noteDown(KEY_CODES[e.code], e.timeStamp);
      }
    }
  };

  // key-ups are caught anywhere (focus may have moved on while a key was held)
  const noteUpRef = useRef(noteUp);
  useLayoutEffect(() => {
    noteUpRef.current = noteUp;
  });
  useEffect(() => {
    const up = (e: KeyboardEvent) => e.code in KEY_CODES && noteUpRef.current(KEY_CODES[e.code], e.timeStamp);
    const blur = () => [...live.current.keys()].forEach((k) => noteUpRef.current(k, performance.now()));
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  const now = playing && (project.mode === "song" ? pos.pattern === pattern : true) ? pos.step : -1;
  const shownPattern = pattern;

  const field = "rounded-[6px] border border-[#343b55] bg-[#1e2338] px-1 py-1 text-[12.5px] text-[#e9edf6]";

  const browser = (
    <Browser
      found={found}
      fresh={freshOnOpen}
      canAdd={project.channels.length < MAX_CHANNELS}
      canSwap={!!selected}
      onPreview={(v) => void engine.preview(v.id, { midi: v.kind === "melodic" ? (v.cat === "808 & bass" ? 36 : 60) : 60, dur: 0.6 })}
      onAdd={addChannel}
      onSwap={swapVoice}
    />
  );

  const rack = (
    <Rack
      project={project}
      pattern={shownPattern}
      selected={selected}
      now={now}
      onSelect={setSelected}
      onStep={onStep}
      onChannel={onChannel}
      onRemove={removeChannel}
      onMove={moveChannel}
      onOpenRoll={(id) => {
        setSelected(id);
        setRollCh(id);
        setTab("roll");
        setView("notes");
      }}
    />
  );

  const keys = (
    <Keys
      base={liveBase}
      target={liveCh ? (voiceById(liveCh.voice)?.name ?? null) : null}
      down={held}
      rec={rec}
      keyRoot={project.key}
      scale={project.scale}
      melodic={liveMelodic}
      onDown={noteDown}
      onUp={noteUp}
      onOctave={(d) => setOctave((o) => Math.max(-2, Math.min(2, o + d)))}
      onRec={toggleRec}
    />
  );

  const helperPanel = helper && (
    <HelperChat
      project={project}
      pattern={shownPattern}
      selectedName={selected ? (voiceById(project.channels.find((c) => c.id === selected)?.voice ?? "")?.name ?? null) : null}
      onWrite={write}
      onBeat={beat}
      onHumanize={humanizeSelected}
      onTempo={(bpm) => edit((p) => void (p.tempo = bpm))}
      onUndo={undo}
      onClose={() => {
        setHelper(false);
        root.current?.focus();
      }}
    />
  );

  const panel = (t: Tab) =>
    t === "pads" ? (
      <Pads project={project} tempo={project.tempo} playing={playing} rec={rec} onHit={hit} onRec={toggleRec} onChop={chop} onFlip={flip} lit={lit} />
    ) : t === "roll" ? (
      <PianoRoll
        project={project}
        pattern={shownPattern}
        channelId={rollCh}
        now={now}
        onPick={(id) => {
          setRollCh(id);
          setSelected(id);
        }}
        onNotes={onNotes}
        onAudition={(midi, dur) => {
          const c = project.channels.find((x) => x.id === rollCh);
          if (c && !engine.playing) void engine.preview(c.voice, { midi: midi + c.pitch, dur, channel: c.id });
        }}
      />
    ) : t === "mixer" ? (
      <Mixer project={project} onChannel={onChannel} onMaster={onMaster} />
    ) : (
      <Song project={project} slot={playing && project.mode === "song" ? pos.slot : -1} onSong={(song) => edit((p) => void (p.song = song))} onMode={(mode) => edit((p) => void (p.mode = mode))} />
    );

  return (
    <div ref={root} tabIndex={-1} role="dialog" aria-label="Studio" onKeyDown={onKeyDown} className="deck game-fade absolute inset-0 z-30 flex flex-col overflow-hidden outline-none" data-testid="studio" data-narrow={narrow}>
      {/* transport */}
      <div className="deck-bar relative z-30 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
        <h2 className="font-lcd text-[26px] leading-none text-[#e9edf6] max-md:hidden">studio</h2>
        <button
          className="deck-btn deck-btn-main w-[86px]"
          onClick={() => (engine.playing ? engine.stop() : void engine.start())}
          data-testid="studio-play"
          aria-label={playing ? "Stop" : "Play"}
        >
          <span className="flex items-center gap-2 font-lcd text-[19px]">
            {playing ? <StopGlyph size={13} /> : <PlayGlyph size={13} />}
            {loading ? "…" : playing ? "stop" : "play"}
          </span>
        </button>
        <div className="flex items-center gap-1" role="group" aria-label="Pattern">
          {PATTERN_NAMES.map((n, i) => (
            <button
              key={n}
              className={`h-8 w-8 rounded-[6px] border font-lcd text-[19px] ${pattern === i ? "border-amber bg-[#26304d] text-amber" : "border-[#343b55] text-[#c9d0e0]"} ${playing && pos.pattern === i ? "shadow-[inset_0_-3px_0_var(--color-amber)]" : ""}`}
              onClick={() => setPattern(i)}
              aria-pressed={pattern === i}
              aria-label={`Edit pattern ${n}`}
            >
              {n}
            </button>
          ))}
          <select
            className={`ml-1 ${field} text-[12px] max-md:hidden`}
            value=""
            aria-label="Copy or clear this pattern"
            onChange={(e) => {
              const v = e.target.value;
              if (v === "clear") edit((p) => void (p.patterns[pattern] = emptyPattern()));
              else if (v) edit((p) => void (p.patterns[Number(v)] = clone(p.patterns[pattern])));
              flash(v === "clear" ? `Cleared ${PATTERN_NAMES[pattern]}.` : `Copied ${PATTERN_NAMES[pattern]} to ${PATTERN_NAMES[Number(v)]}.`);
            }}
          >
            <option value="">copy / clear</option>
            {PATTERN_NAMES.map((n, i) => (i === pattern ? null : <option key={n} value={i}>copy to {n}</option>))}
            <option value="clear">clear {PATTERN_NAMES[pattern]}</option>
          </select>
        </div>
        <div className="flex items-center gap-x-3 gap-y-2 max-md:order-last max-md:-mx-3 max-md:w-[calc(100%+1.5rem)] max-md:overflow-x-auto max-md:px-3 max-md:pb-1 md:flex-wrap">
          <button className={`${chip} shrink-0`} aria-pressed={project.mode === "song"} onClick={() => edit((p) => void (p.mode = p.mode === "song" ? "pattern" : "song"))} data-testid="studio-mode">
            {project.mode === "song" ? "song" : "loop pattern"}
          </button>
          <div className="flex shrink-0 items-center gap-1 text-[12px] text-[#aab3ca]">
            <button className={chip} onClick={() => edit((p) => void (p.tempo = Math.max(60, p.tempo - 1)), "tempo")} aria-label="Slower">
              −
            </button>
            <label className="flex items-center gap-1">
              <input
                type="number"
                min={60}
                max={180}
                value={project.tempo}
                onChange={(e) => {
                  const v = Math.round(Number(e.target.value));
                  if (v >= 60 && v <= 180) edit((p) => void (p.tempo = v), "tempo");
                }}
                className="w-14 rounded-[6px] border border-[#343b55] bg-[#12152a] px-1 py-1 text-center font-lcd text-[18px] text-amber"
                aria-label="Tempo"
              />
              bpm
            </label>
            <button className={chip} onClick={() => edit((p) => void (p.tempo = Math.min(180, p.tempo + 1)), "tempo")} aria-label="Faster">
              +
            </button>
          </div>
          <label className="flex shrink-0 items-center gap-1 text-[12px] text-[#aab3ca]">
            swing
            <input
              type="range"
              className="deck-range w-16"
              min={0}
              max={0.45}
              step={0.05}
              value={project.swing}
              onChange={(e) => edit((p) => void (p.swing = Number(e.target.value)), "swing")}
              style={{ ["--fill" as string]: `${(project.swing / 0.45) * 100}%` }}
            />
          </label>
          <select className={`${field} shrink-0`} value={project.key} onChange={(e) => edit((p) => void (p.key = Number(e.target.value)))} aria-label="Key">
            {KEY_NAMES.map((k, i) => (
              <option key={k} value={i}>
                {k}
              </option>
            ))}
          </select>
          <select className={`${field} shrink-0`} value={project.scale} onChange={(e) => edit((p) => void (p.scale = e.target.value))} aria-label="Scale">
            {Object.entries(SCALES).map(([id, s]) => (
              <option key={id} value={id}>
                {s.name}
              </option>
            ))}
          </select>
          <button className={`${chip} shrink-0`} onClick={() => edit((p) => void (p.length = p.length === 16 ? 32 : 16))} aria-label={`${project.length / 16} bar${project.length === 32 ? "s" : ""}: pattern length, ${project.length} steps`}>
            {project.length / 16} bar{project.length === 32 ? "s" : ""}
          </button>
          <div className="h-2 w-16 shrink-0 overflow-hidden rounded-full bg-[#283047]" role="meter" aria-label="Output level" aria-valuemin={0} aria-valuemax={1} aria-valuenow={Math.round(level * 100) / 100}>
            <div className="h-full bg-gradient-to-r from-[#7fc4b8] via-amber to-[#b1a3e6]" style={{ width: `${Math.round(level * 100)}%` }} />
          </div>
        </div>
        <button className={chip} onClick={undo} disabled={!canUndo} aria-label="Undo">
          undo
        </button>
        <details className="relative">
          <summary className={`${chip} cursor-default list-none`}>project ▾</summary>
          <div className="deck-pop absolute right-0 z-40 mt-1 flex max-h-[calc(100dvh-140px)] w-72 flex-col gap-2 overflow-y-auto p-2.5">
            <label className="flex flex-col gap-1 text-[12px] text-[#aab3ca]">
              name
              <input className="rounded-[6px] border border-[#343b55] bg-[#12152a] px-2 py-1 text-[13px] text-[#e9edf6]" value={project.name} maxLength={40} onChange={(e) => edit((p) => void (p.name = e.target.value), "name")} />
            </label>
            <p className="text-[12px] text-[#aab3ca]">start from</p>
            <div className="flex flex-col gap-1">
              {PRESETS.map((pr) => (
                <button key={pr.id} className={`${chip} text-left`} onClick={() => loadProject(pr.make(), `Loaded ${pr.name}.`)}>
                  {pr.name}
                </button>
              ))}
              <button className={`${chip} text-left`} onClick={() => loadProject(emptyProject(), "New project.")}>
                empty project
              </button>
            </div>
            <p className="text-[12px] text-[#aab3ca]">saved in this browser (and on your shelf in the game)</p>
            <ul className="flex flex-col gap-1">
              {Array.from({ length: PROJECT_SLOTS }, (_, i) => {
                const s = store.slots[i];
                return (
                  <li key={i} className="flex items-center gap-1 text-[12px]">
                    <span className="min-w-0 flex-1 truncate text-[#c9d0e0]">
                      {i + 1}. {s ? `${s.name} · ${s.tempo}` : <span className="text-[#8c95b0]">empty</span>}
                    </span>
                    <button className={chip} onClick={() => saveSlot(i)}>
                      save
                    </button>
                    <button className={chip} disabled={!s} onClick={() => s && loadProject(s, `Loaded ${s.name}.`)}>
                      load
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="text-[12px] text-[#aab3ca]">bounce to WAV</p>
            <div className="flex gap-1">
              <button className={chip} disabled={busy} onClick={() => exportWav("pattern")}>
                pattern {PATTERN_NAMES[pattern]}
              </button>
              <button className={chip} disabled={busy} onClick={() => exportWav("song")} data-testid="studio-export">
                whole song
              </button>
            </div>
          </div>
        </details>
        <div className="ml-auto flex items-center gap-1.5">
          <button
            className={`${chip} flex items-center gap-1`}
            aria-pressed={helper}
            onClick={() => setHelper(!helper)}
            data-testid="studio-helper"
            title="Optional: a helper that writes chords, bass, melodies and drums when you ask"
          >
            <span aria-hidden className="text-[#b1a3e6]">✦</span> helper
          </button>
          {onRoom && (
            <button className={`${chip} max-md:hidden`} onClick={onRoom} data-testid="studio-to-game" title="Walk out of the studio into the game">
              into the game
            </button>
          )}
          <button
            className="flex items-center gap-1.5 rounded-[6px] border border-[#343b55] px-2.5 py-1.5 text-[13px] text-[#c9d0e0] hover:text-white"
            onClick={onClose}
            aria-label={`Back to the ${exitLabel} Esc`}
            title={`Back to the ${exitLabel} (Esc)`}
            data-testid="studio-close"
          >
            <CloseGlyph size={11} /> {exitLabel} <span className="text-[#8c95b0] max-md:hidden">Esc</span>
          </button>
        </div>
      </div>

      <div className="flex min-h-[1.6em] shrink-0 flex-wrap items-baseline gap-x-3 px-3 pt-1 text-[12.5px]">
        <p className="text-amber" role="status">
          {note}
        </p>
        {!tips.hidden && (
          <p className="flex flex-wrap items-baseline gap-x-2.5 text-[#aab3ca] max-md:hidden" data-testid="studio-tips">
            <span className="text-[#8c95b0]">new here?</span>
            {TIPS.map(([id, text, touchText], i) => {
              const done = tips.done.includes(id);
              return (
                <span key={id} data-done={done} className={done ? "text-[#66708f] line-through" : ""}>
                  {i + 1}. {touch ? touchText : text}
                </span>
              );
            })}
            {tips.done.length >= TIPS.length && <span className="text-[#7fc4b8]">that&apos;s it. the rest is yours.</span>}
            <button className="text-[#8c95b0] underline decoration-dotted underline-offset-2 hover:text-white" onClick={hideTips}>
              hide
            </button>
          </p>
        )}
      </div>

      {narrow ? (
        <>
          {/* a phone: one thing at a time, the bar along the bottom picks it */}
          {helper && <div className="flex min-h-0 flex-1 flex-col px-2 pb-2">{helperPanel}</div>}
          <div className={`${helper ? "hidden" : ""} min-h-0 flex-1 overflow-y-auto px-3 pb-3`} role="tabpanel" aria-label={VIEWS.find(([v]) => v === view)?.[1]} data-testid={`studio-view-${view}`}>
            {view === "pads" && panel("pads")}
            {view === "rack" && rack}
            {view === "notes" && (
              <div className="flex flex-col gap-3">
                {keys}
                {panel("roll")}
              </div>
            )}
            {view === "mixer" && panel("mixer")}
            {view === "song" && panel("song")}
            {view === "sounds" && <div className="flex h-full min-h-[60vh] flex-col">{browser}</div>}
          </div>
          <nav className="deck-nav grid shrink-0 grid-cols-6" role="tablist" aria-label="Studio" data-testid="studio-nav">
            {VIEWS.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={view === id && !helper} className="deck-nav-btn" onClick={() => {
                  setView(id);
                  setHelper(false);
                }} data-testid={`studio-nav-${id}`}>
                <span aria-hidden className="deck-nav-dot" />
                {label}
              </button>
            ))}
          </nav>
        </>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 pb-3 lg:flex-row lg:overflow-hidden">
          <button className={`${chip} self-start lg:hidden`} aria-expanded={sounds} onClick={() => setSounds(!sounds)}>
            {sounds ? "hide sounds" : "sounds ▾"}
          </button>
          <aside className={`${sounds ? "flex" : "hidden"} max-h-[50vh] min-h-0 flex-col lg:flex lg:max-h-none lg:w-[250px] lg:shrink-0`}>{browser}</aside>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
            <section className="shrink-0 lg:max-h-[46%] lg:overflow-y-auto" aria-label={`Pattern ${PATTERN_NAMES[shownPattern]}`}>
              {rack}
            </section>
            {keys}
            <section className="flex min-h-[260px] flex-1 flex-col gap-2 lg:min-h-0">
              <div className="flex gap-1" role="tablist" aria-label="Editor">
                {TABS.map(([id, label]) => (
                  <button
                    key={id}
                    role="tab"
                    aria-selected={tab === id}
                    className="rounded-t-[6px] border border-b-0 border-transparent px-3 py-1 font-lcd text-[19px] leading-none text-[#8c95b0] aria-selected:border-[#343b55] aria-selected:bg-[#1e2338] aria-selected:text-[#e9edf6]"
                    onClick={() => setTab(id)}
                    data-testid={`studio-tab-${id}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="deck-panel min-h-0 flex-1 overflow-auto p-2.5" role="tabpanel">
                {panel(tab)}
              </div>
            </section>
          </div>
          {helper && <div className="flex h-[70vh] shrink-0 flex-col lg:h-auto lg:w-[360px]">{helperPanel}</div>}
        </div>
      )}
    </div>
  );
}
