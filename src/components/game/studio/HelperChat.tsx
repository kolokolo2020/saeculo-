"use client";

import { useEffect, useRef, useState } from "react";
import Assist from "./Assist";
import { MOODS, rng, type AssistOpts, type Part } from "./assist";
import { chatStateFor, EXAMPLES, interpret, optsOf, type ChatAction, type ChatState } from "./chat";
import type { Project } from "./project";
import { CloseGlyph } from "@/components/site/Icons";

// The helper, when you want it: a chat on the side of the studio. Ask for a
// part ("dark chords on strings", "a bouncy 808") and it writes a take into
// the pattern you're on, for you to change; or open every option as a form.
// It's built in (music rules, see chat.ts): no AI service, nothing sent.

interface Line {
  who: "you" | "helper";
  text: string;
}

const QUICK: [string, string][] = [
  ["chords", "write some chords"],
  ["bass", "a bassline"],
  ["melody", "a melody"],
  ["drums", "drums"],
  ["whole beat", "write me a whole beat"],
  ["what fits?", "what chords fit?"],
];

export default function HelperChat({
  project,
  pattern,
  selectedName,
  onWrite,
  onBeat,
  onHumanize,
  onTempo,
  onUndo,
  onClose,
}: {
  project: Project;
  pattern: number;
  selectedName: string | null;
  onWrite: (part: Part, opts: AssistOpts, seed: number) => void;
  onBeat: (opts: AssistOpts, seed: number) => void;
  onHumanize: () => void;
  onTempo: (bpm: number) => void;
  onUndo: () => void;
  onClose: () => void;
}) {
  const [state, setState] = useState<ChatState>(() => chatStateFor(MOODS[0]));
  const [lines, setLines] = useState<Line[]>([
    {
      who: "helper",
      text: "I'm here if you want me; the studio's yours. Ask for chords, a bassline, a melody or drums, in a mood or on an instrument, and I'll write a take into this pattern for you to change. Or ask what chords fit.",
    },
  ]);
  const [text, setText] = useState("");
  const [options, setOptions] = useState(false);
  const seed = useRef(0);
  const last = useRef<ChatAction | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [lines]);
  useEffect(() => {
    seed.current = Math.floor(Math.random() * 1e9);
    input.current?.focus({ preventScroll: true });
  }, []);

  const roll = () => (seed.current = Math.floor(rng(seed.current)() * 1e9) + 1);
  const run = (a: ChatAction, s: ChatState) => {
    if (a.kind === "write") onWrite(a.part, optsOf(s), roll());
    else if (a.kind === "beat") onBeat(optsOf(s), roll());
    else if (a.kind === "tempo") onTempo(a.bpm);
    else if (a.kind === "humanize") onHumanize();
    else onUndo();
    if (a.kind === "write" || a.kind === "beat") last.current = a;
  };

  const ask = (msg: string) => {
    const m = msg.trim();
    if (!m) return;
    const reply = interpret(m, state, project, last.current);
    let answer = reply.text;
    if (reply.action?.kind === "humanize" && !selectedName) answer = "Pick a channel in the rack first (click its name), then ask again.";
    else if (reply.action) run(reply.action, reply.state);
    setState(reply.state);
    setLines((l) => [...l, { who: "you" as const, text: m }, { who: "helper" as const, text: answer }].slice(-40));
    setText("");
  };

  return (
    <aside className="deck-pop flex h-full min-h-0 flex-col overflow-hidden" aria-label="Helper" data-testid="studio-helper-panel">
      <header className="flex shrink-0 items-start gap-2 border-b border-[#283047] px-3 py-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-lcd text-[22px] leading-none text-[#e9edf6]">helper</h3>
          <p className="text-[11px] text-[#8c95b0]">optional · built in, no AI service: nothing you type leaves the page</p>
        </div>
        <button className="rounded-[6px] border border-[#343b55] px-2 py-1 text-[12px] text-[#aab3ca] hover:text-white aria-pressed:border-amber aria-pressed:text-amber" aria-pressed={options} onClick={() => setOptions(!options)} data-testid="helper-options">
          all options
        </button>
        <button className="grid h-7 w-7 place-items-center rounded-[6px] border border-[#343b55] text-[#aab3ca] hover:text-white" onClick={onClose} aria-label="Close the helper" data-testid="helper-close">
          <CloseGlyph size={10} />
        </button>
      </header>

      {options ? (
        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <Assist
            project={project}
            pattern={pattern}
            state={state}
            onState={setState}
            onWrite={(part) => run({ kind: "write", part }, state)}
            onBeat={() => run({ kind: "beat" }, state)}
            selectedName={selectedName}
            onHumanize={onHumanize}
          />
        </div>
      ) : (
        <>
          <div ref={log} className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3 text-[13px] leading-snug" role="log" aria-live="polite" aria-label="Helper chat" tabIndex={0} data-testid="helper-log">
            {lines.map((l, i) => (
              <p key={i} className={l.who === "you" ? "ml-auto w-fit max-w-[85%] rounded-[10px] rounded-br-[3px] bg-[#3a4a78] px-2.5 py-1.5 text-[#f6f8fb]" : "w-fit max-w-[92%] rounded-[10px] rounded-bl-[3px] border border-[#343b55] bg-[#1e2338] px-2.5 py-1.5 text-[#dfe4ef]"}>
                <span className="sr-only">{l.who === "you" ? "You: " : "Helper: "}</span>
                {l.text}
              </p>
            ))}
          </div>
          <div className="flex shrink-0 gap-1.5 overflow-x-auto px-3 pb-2" role="group" aria-label="Quick asks">
            {QUICK.map(([label, msg]) => (
              <button key={label} className="shrink-0 rounded-full border border-[#343b55] bg-[#1e2338] px-2.5 py-1 text-[12px] text-[#c9d0e0] hover:border-[#66708f]" onClick={() => ask(msg)} data-testid={`helper-quick-${label.replace(/\W+/g, "-")}`}>
                {label}
              </button>
            ))}
          </div>
          <form
            className="flex shrink-0 gap-1.5 border-t border-[#283047] p-2"
            onSubmit={(e) => {
              e.preventDefault();
              ask(text);
            }}
          >
            <input
              ref={input}
              className="min-w-0 flex-1 rounded-[8px] border border-[#343b55] bg-[#12152a] px-2.5 py-1.5 text-[16px] text-[#e9edf6] placeholder:text-[#66708f] md:text-[13px]"
              value={text}
              onChange={(e) => setText(e.target.value)}
              // the studio's keyboard shortcuts stay out of the way while typing here
              onKeyDown={(e) => {
                if (e.key === "Escape") onClose();
                e.stopPropagation();
              }}
              placeholder={`e.g. ${EXAMPLES[0]}`}
              aria-label="Ask the helper"
              maxLength={160}
              data-testid="helper-input"
            />
            <button className="rounded-[8px] bg-[#3a4a78] px-3 text-[13px] text-[#f6f8fb] hover:bg-[#4a5b90] disabled:opacity-40" disabled={!text.trim()} data-testid="helper-send">
              ask
            </button>
          </form>
        </>
      )}
    </aside>
  );
}
