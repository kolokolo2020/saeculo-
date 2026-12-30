"use client";

import { fmtFans, MOBS, VENUES } from "./career";
import { GOALS } from "./goals";
import type { SaveData } from "./save";
import { jobText } from "./scripts";
import { careerLine, CHAPTERS, isOpen, RENT, rewardText } from "./story";
import { PLACE_NAMES } from "./tuning";

// The journal (the menu's first tab, M): the story so far and what's next,
// everything else on the go (jobs, bookings, offers), and where your career
// is at. One place to see it all.

const card = "rounded-[10px] border border-[#343b55] bg-[#171b2d]/80 p-3";
const h = "font-lcd text-[22px] leading-none text-[#e9edf6]";
const small = "font-sans text-[13px] leading-snug";

export default function Journal({ save, tapes, onRent }: { save: SaveData; tapes: number; onRent: () => void }) {
  const story = save.story;
  const ch = CHAPTERS[story.ch] ?? null;
  const ctx = { tapes };
  const career = careerLine(save.fans);

  // everything else that's waiting on you
  const onTheGo: string[] = [];
  const job = jobText(save);
  if (job) onTheGo.push(`Dre's job: ${job}`);
  if (save.show) onTheGo.push(`Your show at ${VENUES[save.show].name}: go there and play it`);
  if (save.turf) onTheGo.push(`Clear the corner for the Kings: ${PLACE_NAMES[save.turf]}`);
  for (const m of save.inbox.filter((x) => x.act && !x.done).slice(0, 4)) onTheGo.push(`@${m.from} is waiting for an answer (phone, P)`);
  for (const id of ["kings", "syndicate"] as const) if (save.mob[id].stage === "paying") onTheGo.push(`Paying ${MOBS[id].name} ${Math.round(MOBS[id].cut * 100)}% (stop on your phone)`);
  const goals = GOALS.filter((g) => !save.goals.includes(g.id)).slice(0, 3);

  return (
    <div className="flex flex-col gap-3" data-testid="journal">
      {/* the chapters, as a row of dots */}
      <ol className="flex flex-wrap items-center gap-1.5" aria-label="Chapters">
        {CHAPTERS.map((c, i) => (
          <li key={c.id} className={`h-2 w-7 rounded-full ${i < story.ch ? "bg-amber" : i === story.ch ? "bg-[#6c5fa6]" : "bg-[#283047]"}`} title={`${i + 1}. ${c.title}${i < story.ch ? " (done)" : ""}`}>
            <span className="sr-only">
              Chapter {i + 1}, {c.title}: {i < story.ch ? "done" : i === story.ch ? "now" : "to come"}
            </span>
          </li>
        ))}
      </ol>

      {ch ? (
        <section className={card} aria-labelledby="journal-chapter" data-testid="journal-chapter">
          <p className="text-[15px] tracking-[0.12em] text-[#8c95b0] uppercase">
            chapter {story.ch + 1} of {CHAPTERS.length}
          </p>
          <h3 id="journal-chapter" className={`${h} mt-1 text-[26px]`}>
            {ch.title}
          </h3>
          <div className={`${small} mt-2 flex flex-col gap-1 border-l-2 border-[#6c5fa6] pl-3 text-[#aab3ca] italic`}>
            {ch.intro.map((l) => (
              <p key={l}>{l}</p>
            ))}
          </div>
          <ul className="mt-3 flex flex-col gap-2">
            {ch.steps.map((st) => {
              const done = story.steps.includes(st.id);
              const open = isOpen(save, st);
              const pr = !done && st.progress?.(save, ctx);
              return (
                <li key={st.id} className={`flex gap-2 ${done ? "text-[#8c95b0]" : open ? "" : "opacity-60"}`} data-done={done} data-testid={`step-${st.id}`}>
                  <span className={done ? "text-amber" : open ? "text-[#b1a3e6]" : "text-[#59627f]"} aria-hidden>
                    {done ? "✔" : open ? "◆" : "◇"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={done ? "line-through decoration-1" : "text-[#e9edf6]"}>{st.text}</span>
                    {pr && <span className="ml-2 text-[16px] text-amber">{`${fmtFans(pr[0])}/${fmtFans(pr[1])}`}</span>}
                    {!done && <span className={`${small} block text-[#8c95b0]`}>{open ? st.where : "after the step above"}</span>}
                    {pr && (
                      <span className="mt-1 block h-1.5 max-w-[260px] overflow-hidden rounded-full bg-[#283047]" aria-hidden>
                        <span className="block h-full rounded-full bg-amber" style={{ width: `${Math.round((pr[0] / pr[1]) * 100)}%` }} />
                      </span>
                    )}
                    {st.act === "rent" && open && (
                      <button
                        className="mt-1.5 rounded-[8px] border border-[#4a5373] bg-[#26304d] px-3 py-1 font-sans text-[13px] text-[#e9edf6] hover:border-amber disabled:opacity-40"
                        disabled={save.cash < RENT}
                        onClick={onRent}
                        data-testid="journal-rent"
                      >
                        Pay the rent: ${RENT}
                        {save.cash < RENT && ` (you have $${Math.floor(save.cash)})`}
                      </button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          {rewardText(ch.reward) && <p className={`${small} mt-3 text-[#8c95b0]`}>Chapter reward: {rewardText(ch.reward)}</p>}
        </section>
      ) : (
        <section className={card} data-testid="journal-chapter">
          <h3 className={h}>The end, for now</h3>
          <p className={`${small} mt-2 text-[#aab3ca]`}>Every chapter&apos;s done. The block carries on: keep making things.</p>
        </section>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <section className={card} aria-labelledby="journal-career" data-testid="journal-career">
          <h3 id="journal-career" className={h}>
            your career
          </h3>
          <p className="mt-2 text-[18px]">
            <span className="text-amber">{career.name}</span> · {fmtFans(save.fans)} followers
          </p>
          {career.next && (
            <>
              <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-[#283047]" aria-hidden>
                <span className="block h-full rounded-full bg-gradient-to-r from-[#3d5a8a] to-[#b1a3e6]" style={{ width: `${Math.round(career.next.pct * 100)}%` }} />
              </span>
              <p className={`${small} mt-1 text-[#8c95b0]`}>
                {career.next.name} at {fmtFans(career.next.at)}
              </p>
            </>
          )}
          <dl className={`${small} mt-2 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[#aab3ca]`}>
            <dt>cash</dt>
            <dd className="text-[#e9edf6]">${Math.floor(save.cash).toLocaleString("en")}</dd>
            <dt>beats made</dt>
            <dd className="text-[#e9edf6]">{tapes}</dd>
            <dt>beats sold</dt>
            <dd className="text-[#e9edf6]">{save.stats.beatsSold + save.stats.leases}</dd>
            <dt>songs out</dt>
            <dd className="text-[#e9edf6]">{save.stats.songs}</dd>
            <dt>shows</dt>
            <dd className="text-[#e9edf6]">{save.stats.shows}</dd>
            <dt>best on the chart</dt>
            <dd className="text-[#e9edf6]">{save.chart.yours ? `#${save.chart.yours.pos}` : "—"}</dd>
          </dl>
        </section>

        <section className={card} aria-labelledby="journal-onthego" data-testid="journal-onthego">
          <h3 id="journal-onthego" className={h}>
            on the go
          </h3>
          {onTheGo.length ? (
            <ul className={`${small} mt-2 flex flex-col gap-1 text-[#e9edf6]`}>
              {onTheGo.map((t) => (
                <li key={t} className="flex gap-2">
                  <span className="text-[#7fc4b8]" aria-hidden>
                    •
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          ) : (
            <p className={`${small} mt-2 text-[#8c95b0]`}>Nothing waiting. The story&apos;s above; the goals tab has more.</p>
          )}
          {goals.length > 0 && (
            <>
              <p className="mt-3 text-[15px] tracking-[0.12em] text-[#8c95b0] uppercase">goals next</p>
              <ul className={`${small} mt-1 flex flex-col gap-1 text-[#aab3ca]`}>
                {goals.map((g) => {
                  const pr = g.progress?.(save, ctx);
                  return (
                    <li key={g.id}>
                      <span className="text-[#e9edf6]">{g.name}</span>
                      {pr && <span className="ml-1.5 text-amber">{`${fmtFans(pr[0])}/${fmtFans(pr[1])}`}</span>}: {g.hint}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      </div>

      {story.ch > 0 && (
        <details className={card}>
          <summary className={`${h} cursor-pointer text-[20px]`}>the story so far</summary>
          <ol className={`${small} mt-2 flex flex-col gap-2 text-[#aab3ca]`}>
            {CHAPTERS.slice(0, story.ch).map((c, i) => (
              <li key={c.id}>
                <span className="text-[#e9edf6]">
                  {i + 1}. {c.title}.
                </span>{" "}
                Ray: <span className="italic">“{c.outro}”</span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
