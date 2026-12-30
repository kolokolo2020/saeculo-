import { fmtFans, TIERS, tierOf } from "./career";
import type { GoalContext } from "./goals";
import type { SaveData } from "./save";

// The story: why the studio at the end of the street is yours. Your uncle
// Ray made beats in there in his day and never got anywhere with them; he's
// moved south and left you the key and his old sampler. Nine chapters, each a few things
// to do, built on what the block already has (the studio, Dre, the cypher,
// Vee, the artists, the club, the charts, the roof). A step counts the
// first time it's true and stays done; when a chapter's steps are all done
// it pays out, Ray sends a message, and the next chapter opens.
//
// All of this is the player's story, not the site owner's: invented for the
// game like everyone else on the block.

export interface StoryStep {
  id: string;
  /** What to do. */
  text: string;
  /** Where, or how. */
  where: string;
  done: (s: SaveData, c: GoalContext) => boolean;
  progress?: (s: SaveData, c: GoalContext) => [number, number];
  /** Steps that have to be done first. */
  needs?: string[];
  /** Done from the journal itself (a button there). */
  act?: "rent";
}

export interface Chapter {
  id: string;
  title: string;
  /** Read on the chapter's card when it opens. */
  intro: string[];
  steps: StoryStep[];
  reward: { cash?: number; rep?: number; fans?: number };
  /** Ray's message when it's done. */
  outro: string;
}

export const RENT = 150;
const fansStep = (id: string, n: number, where: string): StoryStep => ({
  id,
  text: `Reach ${fmtFans(n)} followers`,
  where,
  done: (s) => s.fans >= n,
  progress: (s) => [Math.min(n, Math.floor(s.fans)), n],
});

export const CHAPTERS: Chapter[] = [
  {
    id: "basement",
    title: "Ray's studio",
    intro: [
      "Uncle Ray moved down south last month.",
      "He left you two things: the key to his little studio at the end of the street, and his old sampler.",
      "There's a note taped to it. “Make something. Play it for somebody. Then call me. R.”",
    ],
    steps: [
      { id: "mirror", text: "Look in the mirror", where: "the menu (M), or the mirror in the thrift shop", done: (s) => !!s.profile?.name },
      { id: "beat", text: "Make a beat and save it", where: "the sampler in the studio, at the end of the street: project ▾ → save (it ends up on your shelf)", done: (_, c) => c.tapes > 0 },
      { id: "sound", text: "Find a sound out on the block", where: "use things and talk to people: the payphone, the store's counter, the park", done: (s) => s.found.length > 0 },
      { id: "played", text: "Play your beat for somebody", where: "the crew's boombox outside, the couch in the studio, the girl on the roof", done: (s) => Object.keys(s.heard).length > 0 },
      { id: "ray", text: "Call Ray from the payphone", where: "the payphone on your street", needs: ["beat", "played"], done: (s) => s.seen.includes("story-ray") },
    ],
    reward: { cash: 25, rep: 5 },
    outro: "that's my sampler talking. proud of you. bad news though: mrs okafor wants rent on the studio or she lets it to somebody else. $150. make it pay for itself.",
  },
  {
    id: "rent",
    title: "Rent",
    intro: ["A note under your door from Mrs. Okafor, who owns the studio.", "“Ray's rent is $150. Pay it, or the room goes to somebody else. O.”", "Ray's sampler isn't going anywhere."],
    steps: [
      { id: "sold", text: "Sell a beat", where: "Dre under the bridge buys beats; so does the record shop on the avenue", done: (s) => s.stats.beatsSold > 0 },
      { id: "job", text: "Do a job for Dre", where: "Dre, under the bridge, once you've sold him something", done: (s) => s.stats.jobs > 0 },
      { id: "cash", text: `Get $${RENT} together`, where: "beats, jobs, dice in the alley, deliveries for the corner store", done: (s) => s.cash >= RENT, progress: (s) => [Math.min(RENT, Math.floor(s.cash)), RENT] },
      { id: "rent", text: "Pay Mrs. Okafor", where: "here: the button below", needs: ["cash"], act: "rent", done: (s) => s.seen.includes("story-rent") },
    ],
    reward: { rep: 10, fans: 20 },
    outro: "she called me. said you paid in cash and on time. never happened once in my day. now get people listening. nobody walks into a studio by accident.",
  },
  {
    id: "heard",
    title: "Get heard",
    intro: ["The studio's yours. Nobody knows it's there.", "Ray, on the phone: “Take it outside. The cypher, your page, anybody with ears.”"],
    steps: [
      fansStep("fans-100", 100, "post beats and fits from your phone (P), sell beats"),
      { id: "cypher", text: "Keep the cypher going (70%)", where: "under the bridge", done: (s) => s.stats.cypherBest >= 70, progress: (s) => [Math.min(70, s.stats.cypherBest), 70] },
      { id: "vee", text: "Beat Vee in a beat battle", where: "Vee turns up at the underpass once you've sold a beat or played the cypher", done: (s) => s.stats.battleWins > 0 },
    ],
    reward: { cash: 60, rep: 10 },
    outro: "vee came up the same way you are. respect her, then beat her again. next: a real artist on your beat.",
  },
  {
    id: "link",
    title: "Linking up",
    intro: ["Artists are starting to hear your name.", "Lil Brick hangs outside the corner store. Kaya's in the park. They want beats, and to hear they're worth it."],
    steps: [
      { id: "lease", text: "Sell a beat to an artist", where: "Lil Brick outside the corner store, Kaya in the park", done: (s) => s.stats.leases > 0 },
      { id: "song", text: "Make a song with an artist", where: "swap numbers, then talk to them again: a recording session", done: (s) => s.stats.songs > 0 },
      fansStep("fans-500", 500, "every song brings their fans to you"),
    ],
    reward: { cash: 120, fans: 50 },
    outro: "heard the song out of a car going past. your drums, i'd know them anywhere. the club's next. dress for it.",
  },
  {
    id: "club",
    title: "The club",
    intro: ["The club on the avenue has a queue, and a bouncer who doesn't know you.", "Get in. Play. Then get booked."],
    steps: [
      { id: "door", text: "Get into the club", where: "the bouncer wants 30 respect, 6 style or 2,000 followers", done: (s) => s.places.includes("club") },
      { id: "dj", text: "Play a set and keep the floor (70%)", where: "the decks in the club", done: (s) => s.stats.djBest >= 70, progress: (s) => [Math.min(70, s.stats.djBest), 70] },
      fansStep("fans-1k", 1000, "the club books you once you're at 1,000"),
      { id: "show", text: "Play your first show", where: "say yes to a booking on your phone, then go there", needs: ["fans-1k"], done: (s) => s.stats.shows > 0 },
    ],
    reward: { cash: 200, rep: 15 },
    outro: "a show. an actual show. i'm telling everybody down here. careful now: money on the block brings people who want some of it.",
  },
  {
    id: "pressure",
    title: "Pressure",
    intro: ["People know your face now. Some of them want a cut.", "The Block Kings run your corner. Vee's on the radio talking about you."],
    steps: [
      fansStep("fans-2k", 2000, "songs, shows, posts"),
      { id: "kings", text: "Deal with the Block Kings", where: "they come for a cut at 1,500 followers: pay them, or see off their crews", done: (s) => s.mob.kings.stage === "done" || s.mob.kings.stage === "paying" },
      { id: "freestyle", text: "Win a freestyle battle", where: "the cypher, under the bridge", done: (s) => s.stats.freestyleWins > 0 },
    ],
    reward: { cash: 300, rep: 20 },
    outro: "you handled it. i never did. now make something that lasts: a tape. five songs, all yours.",
  },
  {
    id: "tape",
    title: "The tape",
    intro: ["Singles come and go. A tape says who you are.", "Five songs out together, and one of them at the top."],
    steps: [
      { id: "songs-5", text: "Have five songs out", where: "make songs with the artists you know", done: (s) => s.stats.songs >= 5, progress: (s) => [Math.min(5, s.stats.songs), 5] },
      { id: "mixtape", text: "Drop a mixtape", where: "phone → money, once five songs aren't on a tape", done: (s) => s.mixtapes.length > 0 },
      { id: "number-one", text: "Get a song to number one", where: "phone → charts: the better the session and the beat, the higher", done: (s) => s.stats.number1s > 0 },
    ],
    reward: { cash: 1000, fans: 500 },
    outro: "number one. i'm coming up for the roof show. don't tell anybody.",
  },
  {
    id: "roof",
    title: "The roof",
    intro: ["Twenty thousand people know your name.", "Your own roof, your own show. Ray's on a bus coming up."],
    steps: [
      fansStep("fans-20k", 20000, "the roof books you at 20,000"),
      { id: "roof-show", text: "Play the show on your roof", where: "say yes to your roof's booking on your phone, then go up", needs: ["fans-20k"], done: (s) => s.seen.includes("show-rooftop") },
    ],
    reward: { cash: 2500, rep: 30 },
    outro: "i was at the back, by the water tank. didn't want you looking at me. this was all you. the sampler's yours. it always was.",
  },
  {
    id: "star",
    title: "A star",
    intro: ["The studio still smells like Ray's coffee.", "Everybody wants something from you now. Keep making things."],
    steps: [fansStep("fans-250k", 250000, "everything you've been doing, bigger")],
    reward: { cash: 10000 },
    outro: "look at you. go make the next one.",
  },
];

export interface StoryState {
  /** The chapter you're on (CHAPTERS.length: the end). */
  ch: number;
  /** Steps done, by id. */
  steps: string[];
  /** The last chapter whose card has been shown. */
  told: number;
}

export const freshStory = (): StoryState => ({ ch: 0, steps: [], told: -1 });

export function tidyStory(raw: unknown): StoryState {
  const o = (raw ?? {}) as Partial<StoryState>;
  const ch = typeof o.ch === "number" && o.ch >= 0 ? Math.min(CHAPTERS.length, Math.floor(o.ch)) : 0;
  return {
    ch,
    steps: Array.isArray(o.steps) ? o.steps.filter((x): x is string => typeof x === "string").slice(0, 200) : [],
    told: typeof o.told === "number" ? Math.max(-1, Math.min(CHAPTERS.length - 1, Math.floor(o.told))) : -1,
  };
}

export const chapterOf = (s: SaveData): Chapter | null => CHAPTERS[s.story.ch] ?? null;

/** A step's open (its needs are done, it isn't). */
export const isOpen = (s: SaveData, step: StoryStep) => !s.story.steps.includes(step.id) && (step.needs ?? []).every((n) => s.story.steps.includes(n));

/** What to do next: the first open step of this chapter. */
export function nextStep(s: SaveData): StoryStep | null {
  const ch = chapterOf(s);
  return ch?.steps.find((st) => isOpen(s, st)) ?? null;
}

/** Is this step the one in front of you right now (or open at all)? */
export const stepOpen = (s: SaveData, id: string) => {
  const st = chapterOf(s)?.steps.find((x) => x.id === id);
  return !!st && isOpen(s, st);
};

export interface StoryNews {
  steps: StoryStep[];
  /** Chapters finished by this change (usually none, at most a couple). */
  finished: Chapter[];
}

/**
 * Bring the story up to date with the save: steps that have come true are
 * ticked (in order, as their needs allow), and a finished chapter pays out
 * and opens the next one.
 */
export function advanceStory(s: SaveData, c: GoalContext): { next: SaveData; news: StoryNews } {
  let next = s;
  const news: StoryNews = { steps: [], finished: [] };
  for (let guard = 0; guard < CHAPTERS.length + 1; guard++) {
    const ch = CHAPTERS[next.story.ch];
    if (!ch) break;
    let moved = true;
    while (moved) {
      moved = false;
      for (const st of ch.steps) {
        if (isOpen(next, st) && st.done(next, c)) {
          next = { ...next, story: { ...next.story, steps: [...next.story.steps, st.id] } };
          news.steps.push(st);
          moved = true;
        }
      }
    }
    if (!ch.steps.every((st) => next.story.steps.includes(st.id))) break;
    news.finished.push(ch);
    next = {
      ...next,
      cash: next.cash + (ch.reward.cash ?? 0),
      rep: next.rep + (ch.reward.rep ?? 0),
      fans: next.fans + (ch.reward.fans ?? 0),
      story: { ...next.story, ch: next.story.ch + 1 },
    };
  }
  return { next, news };
}

export const rewardText = (r: Chapter["reward"]) => [r.cash ? `$${r.cash.toLocaleString("en")}` : "", r.rep ? `${r.rep} respect` : "", r.fans ? `${fmtFans(r.fans)} followers` : ""].filter(Boolean).join(", ");

/** Where your career's at: the level you're on and the way to the next. */
export function careerLine(fans: number) {
  const t = tierOf(fans);
  const now = TIERS[t];
  const next = TIERS[t + 1];
  return { name: now.name, next: next ? { name: next.name, at: next.fans, pct: Math.min(1, (fans - now.fans) / Math.max(1, next.fans - now.fans)) } : null };
}
