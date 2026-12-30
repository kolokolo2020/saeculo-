import { create } from "zustand";

// The site has five places. Four are windows on the desktop (Songs, the
// released songs; Beats; Socials; Contact); the fifth, the game, takes
// over the whole screen.
export type WindowId = "songs" | "beats" | "socials" | "contact";
export const WINDOW_IDS: WindowId[] = ["songs", "beats", "socials", "contact"];

export const WINDOW_TITLES: Record<WindowId, string> = {
  songs: "Songs",
  beats: "Beats",
  socials: "Socials",
  contact: "Contact",
};

interface WinState {
  open: boolean;
  minimized: boolean;
  maximized: boolean;
  x: number;
  y: number;
}

interface SiteState {
  windows: Record<WindowId, WinState>;
  /** Back-to-front stacking order of open windows. */
  order: WindowId[];
  gameOpen: boolean;
  /** The game opened straight into its studio (the desktop's Studio icon, "sample this"): closing it comes back here. */
  studioDirect: boolean;
  introOpen: boolean;
  /** "Still visuals": no animation anywhere (also on with reduced motion). */
  calm: boolean;
  /** The night theme: chosen in the clock menu, else the system's dark mode. */
  night: boolean;
  shortcutsOpen: boolean;
  /** "Sample this": a track and a moment, waiting for the studio to pick it up. */
  sample: { trackId: string; at: number } | null;

  openWindow: (id: WindowId) => void;
  closeWindow: (id: WindowId) => void;
  minimize: (id: WindowId) => void;
  focus: (id: WindowId) => void;
  moveWindow: (id: WindowId, x: number, y: number) => void;
  setGameOpen: (open: boolean) => void;
  /** Open the game's studio straight from the desktop. */
  openStudio: () => void;
  setIntroOpen: (open: boolean) => void;
  setCalm: (calm: boolean) => void;
  /** Choose day or night (remembered: the system setting stops applying). */
  setNight: (night: boolean) => void;
  toggleMaximize: (id: WindowId) => void;
  /** Remember where the windows sit, for the next visit. */
  rememberPositions: () => void;
  setShortcutsOpen: (open: boolean) => void;
  /** Take the playing beat into the game's studio, cut from this moment. */
  sampleInStudio: (trackId: string, at: number) => void;
  /** The beat Contact is about ("lease this" in Beats), by title, or null. */
  contactBeat: string | null;
  /** Open Contact about a beat (null: a plain message). */
  askAbout: (beat: string | null) => void;
}

const CALM_KEY = "saeculo-calm";
/** The old visualizer's look; no longer used, cleared on the next visit. */
const OLD_VIS_KEY = "saeculo-vis";
const POS_KEY = "saeculo-windows";
/** "night" or "day" once chosen; absent: follow the system. */
export const THEME_KEY = "saeculo-theme";
/** Which of the two players was on top last time ("songs" or "beats"): the one a visit opens on. */
const FRONT_KEY = "saeculo-front";
/** The browser bar's colour per theme: the title bars' paper. */
const THEME_COLORS = { day: "#e9edf4", night: "#1e2338" };

const initialWindows: Record<WindowId, WinState> = {
  songs: { open: false, minimized: false, maximized: false, x: -1, y: -1 },
  beats: { open: false, minimized: false, maximized: false, x: -1, y: -1 },
  socials: { open: false, minimized: false, maximized: false, x: -1, y: -1 },
  contact: { open: false, minimized: false, maximized: false, x: -1, y: -1 },
};

export const useSiteStore = create<SiteState>((set, get) => ({
  windows: initialWindows,
  order: [],
  gameOpen: false,
  studioDirect: false,
  introOpen: false,
  calm: false,
  night: false,
  shortcutsOpen: false,
  sample: null,
  contactBeat: null,

  openWindow: (id) => {
    rememberFront(id);
    set((s) => ({
      windows: { ...s.windows, [id]: { ...s.windows[id], open: true, minimized: false } },
      order: [...s.order.filter((w) => w !== id), id],
    }));
  },
  closeWindow: (id) =>
    set((s) => ({
      windows: { ...s.windows, [id]: { ...s.windows[id], open: false, minimized: false } },
      order: s.order.filter((w) => w !== id),
    })),
  minimize: (id) =>
    set((s) => ({
      windows: { ...s.windows, [id]: { ...s.windows[id], minimized: true } },
      // a minimized window drops to the back so the next one up is active
      order: [id, ...s.order.filter((w) => w !== id)],
    })),
  focus: (id) => {
    rememberFront(id);
    const { order, windows } = get();
    if (order[order.length - 1] === id && !windows[id].minimized) return;
    set({
      windows: { ...windows, [id]: { ...windows[id], minimized: false } },
      order: [...order.filter((w) => w !== id), id],
    });
  },
  moveWindow: (id, x, y) => set((s) => ({ windows: { ...s.windows, [id]: { ...s.windows[id], x, y } } })),
  setGameOpen: (gameOpen) => set(gameOpen ? { gameOpen } : { gameOpen, studioDirect: false }),
  openStudio: () => set({ gameOpen: true, studioDirect: true }),
  setIntroOpen: (introOpen) => set({ introOpen }),
  setCalm: (calm) => {
    try {
      localStorage.setItem(CALM_KEY, calm ? "1" : "0");
    } catch {
      // not remembered
    }
    document.documentElement.dataset.calm = String(calm);
    set({ calm });
  },
  setNight: (night) => {
    try {
      localStorage.setItem(THEME_KEY, night ? "night" : "day");
    } catch {
      // not remembered
    }
    applyTheme(night);
    set({ night });
  },
  toggleMaximize: (id) => set((s) => ({ windows: { ...s.windows, [id]: { ...s.windows[id], maximized: !s.windows[id].maximized, minimized: false } } })),
  rememberPositions: () => {
    try {
      const w = get().windows;
      const pos = Object.fromEntries(WINDOW_IDS.map((id) => [id, { x: w[id].x, y: w[id].y }]));
      localStorage.setItem(POS_KEY, JSON.stringify(pos));
    } catch {
      // not remembered
    }
  },
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
  sampleInStudio: (trackId, at) => set({ sample: { trackId, at }, gameOpen: true, studioDirect: true }),
  askAbout: (beat) => {
    set({ contactBeat: beat });
    if (beat) get().openWindow("contact");
  },
}));

function rememberFront(id: WindowId) {
  if (id !== "songs" && id !== "beats") return;
  try {
    localStorage.setItem(FRONT_KEY, id);
  } catch {
    // not remembered
  }
}

/** The player a visit opens on: Songs, unless the visitor was last in Beats. */
export function readFront(): "songs" | "beats" {
  try {
    return localStorage.getItem(FRONT_KEY) === "beats" ? "beats" : "songs";
  } catch {
    return "songs";
  }
}

/** Saved window positions, applied after the first render. */
export function restoreSitePrefs() {
  const patch: Partial<SiteState> = {};
  try {
    localStorage.removeItem(OLD_VIS_KEY);
    const pos = JSON.parse(localStorage.getItem(POS_KEY) ?? "null");
    if (pos && typeof pos === "object") {
      const windows = { ...useSiteStore.getState().windows };
      for (const id of WINDOW_IDS) {
        const p = pos[id];
        if (p && typeof p.x === "number" && typeof p.y === "number" && p.x >= 0 && p.y >= 0) windows[id] = { ...windows[id], x: p.x, y: p.y };
      }
      patch.windows = windows;
    }
  } catch {
    // defaults
  }
  useSiteStore.setState(patch);
}

/** The window on top that isn't minimized, if any. */
export function activeWindow(s: Pick<SiteState, "order" | "windows">): WindowId | null {
  for (let i = s.order.length - 1; i >= 0; i--) {
    const id = s.order[i];
    if (s.windows[id].open && !s.windows[id].minimized) return id;
  }
  return null;
}

export function readCalm(): boolean {
  try {
    return localStorage.getItem(CALM_KEY) === "1";
  } catch {
    return false;
  }
}

/** The saved theme choice, or null when the visitor hasn't picked one. */
export function readTheme(): boolean | null {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "night" ? true : v === "day" ? false : null;
  } catch {
    return null;
  }
}

/** Put the theme on the page (the boot script in layout.tsx does this before first paint). */
export function applyTheme(night: boolean) {
  document.documentElement.dataset.theme = night ? "night" : "day";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", night ? THEME_COLORS.night : THEME_COLORS.day);
}
