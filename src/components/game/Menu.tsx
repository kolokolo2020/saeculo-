"use client";

import { useEffect, useRef, useState } from "react";
import { BODIES, DEFAULT_PROFILE, HAIR_COLORS, HAIR_STYLES, ITEMS, itemById, lookOf, SKINS, SLOTS, styleOf, type Item, type Profile, type Slot } from "./character";
import { GOALS } from "./goals";
import Journal from "./Journal";
import { jobText } from "./scripts";
import { personSprites } from "./people";
import { MAX_HP, type SaveData, type Settings } from "./save";
import { fmtFans } from "./career";
import { CONSUMABLES, howToGet, WEAPONS } from "./weapons";

// The menu (M, or the button up top): you, your wardrobe, your weapons and
// what's in your pockets, the goals, and the settings. The first time
// round it's just the mirror: who are you?

export type MenuTab = "story" | "you" | "wardrobe" | "fight" | "goals" | "settings";
const TABS: { id: MenuTab; name: string }[] = [
  { id: "story", name: "story" },
  { id: "you", name: "you" },
  { id: "wardrobe", name: "wardrobe" },
  { id: "fight", name: "fight" },
  { id: "goals", name: "goals" },
  { id: "settings", name: "settings" },
];

const btn = "rounded-[2px] border border-[#4a5373] bg-[#1e2338] px-2.5 py-1 hover:border-amber focus-visible:border-amber aria-pressed:border-amber aria-pressed:bg-[#3a2e1c] disabled:opacity-40";

/** You, drawn big: front, side, back. */
function Preview({ profile }: { profile: Profile }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext("2d");
    if (!c || !g) return;
    const sp = personSprites(lookOf(profile));
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, c.width, c.height);
    [sp.walk.down[0], sp.walk.right[0], sp.walk.up[0]].forEach((img, i) => {
      g.fillStyle = "rgba(0,0,0,0.35)";
      g.fillRect(i * 84 + 18, 15 * 5 + 1, 48, 6);
      g.drawImage(img, i * 84 + 12, 4, 12 * 5, 14 * 5);
    });
  }, [profile]);
  return <canvas ref={canvas} width={252} height={84} className="pixel h-[84px] w-[252px] max-w-full" role="img" aria-label={`${profile.name || "You"}, front, side and back`} />;
}

function Swatches({ colors, value, onPick, label }: { colors: string[]; value: number; onPick: (i: number) => void; label: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
      {colors.map((c, i) => (
        <button key={c + i} role="radio" aria-checked={value === i} aria-label={`${label} ${i + 1}`} onClick={() => onPick(i)} className="h-7 w-7 rounded-[2px] border-2 border-[#283047] aria-checked:border-amber" style={{ background: c }} />
      ))}
    </div>
  );
}

function unlockText(it: Item): string {
  const u = it.unlock;
  return u.kind === "buy" ? `$${u.price} at the thrift shop` : u.kind === "designer" ? `$${u.price} at Maison${u.fans ? `, ${fmtFans(u.fans)} followers` : ""}` : u.kind === "wins" ? `win ${u.n} fights` : u.kind === "goal" ? u.label : "";
}

function You({ profile, onChange }: { profile: Profile; onChange: (p: Profile) => void }) {
  const set = (patch: Partial<Profile>) => onChange({ ...profile, ...patch });
  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="text-[#aab3ca]">name</span>
        <input
          className="w-full max-w-[280px] rounded-[2px] border border-[#4a5373] bg-[#0a0c18] px-2 py-1 text-[22px] text-[#e9edf6] outline-none focus:border-amber"
          value={profile.name}
          maxLength={16}
          placeholder="your name"
          onChange={(e) => set({ name: e.target.value.replace(/[^\p{L}\p{N} ._\-']/gu, "") })}
          data-testid="menu-name"
          onKeyDown={(e) => e.stopPropagation()}
        />
      </label>
      <div className="flex flex-col gap-1">
        <span className="text-[#aab3ca]">skin</span>
        <Swatches colors={SKINS} value={profile.skin} onPick={(skin) => set({ skin })} label="Skin tone" />
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-[#aab3ca]">hair</span>
        <div className="flex flex-wrap gap-1.5">
          {HAIR_STYLES.map((h) => (
            <button key={h.id} className={btn} aria-pressed={profile.hair === h.id} onClick={() => set({ hair: h.id })}>
              {h.name}
            </button>
          ))}
        </div>
        <Swatches colors={HAIR_COLORS} value={profile.hairColor} onPick={(hairColor) => set({ hairColor })} label="Hair colour" />
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-[#aab3ca]">build</span>
        <div className="flex flex-wrap gap-1.5">
          {BODIES.map((b) => (
            <button key={b.id} className={btn} aria-pressed={profile.body === b.id} onClick={() => set({ body: b.id })}>
              {b.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Wardrobe({ profile, owned, onChange }: { profile: Profile; owned: string[]; onChange: (p: Profile) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[18px] text-[#aab3ca]">style {styleOf(profile)} · more clothes at the thrift shop on the avenue</p>
      {SLOTS.map(({ id: slot, name, optional }) => {
        const worn = profile[slot as Slot];
        const items = ITEMS.filter((x) => x.slot === slot);
        return (
          <div key={slot} className="flex flex-col gap-1">
            <span className="text-[#aab3ca]">{name}</span>
            <div className="flex flex-wrap gap-1.5">
              {optional && (
                <button className={btn} aria-pressed={!worn} onClick={() => onChange({ ...profile, [slot]: null })}>
                  none
                </button>
              )}
              {items.map((it) => {
                const has = owned.includes(it.id);
                return (
                  <button
                    key={it.id}
                    className={btn}
                    aria-pressed={worn?.id === it.id}
                    disabled={!has}
                    title={has ? `style ${it.styleScore}` : `locked: ${unlockText(it)}`}
                    onClick={() => onChange({ ...profile, [slot]: { id: it.id, color: 0 } })}
                  >
                    {has ? it.name : `🔒 ${it.name}`}
                  </button>
                );
              })}
            </div>
            {worn && (itemById(worn.id)?.colors.length ?? 0) > 1 && (
              <Swatches
                colors={itemById(worn.id)!.colors.map((c) => c[0])}
                value={worn.color}
                onPick={(color) => onChange({ ...profile, [slot]: { ...worn, color } })}
                label={`${itemById(worn.id)!.name} colour`}
              />
            )}
          </div>
        );
      })}
      <p className="text-[16px] text-[#8c95b0]">locked: {ITEMS.filter((x) => !owned.includes(x.id)).map((x) => `${x.name} (${unlockText(x)})`).join(" · ") || "nothing. You've got it all."}</p>
      <p className="text-[16px] text-[#8c95b0]">Designer pieces turn heads: more followers for a fit pic, and more people who’d like to take them off you.</p>
    </div>
  );
}

function Fight({ save, onEquip, onUse, touch }: { save: SaveData; onEquip: (id: string) => void; onUse: (id: string) => void; touch: boolean }) {
  const s = save.stats;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[18px] text-[#aab3ca]">
        fights won {s.wins} · lost {s.losses} · got away {s.fled}
      </p>
      <div className="flex flex-col gap-1">
        <span className="text-[#aab3ca]">weapon</span>
        <ul className="flex flex-col gap-1">
          {WEAPONS.map((w) => {
            const has = save.weapons.includes(w.id);
            const how = howToGet(w);
            return (
              <li key={w.id} className="flex flex-wrap items-center gap-2">
                <button className={btn} aria-pressed={save.weapon === w.id} disabled={!has} onClick={() => onEquip(w.id)} data-testid={`weapon-${w.id}`}>
                  {has ? w.name : `🔒 ${w.name}`}
                </button>
                <span className="text-[16px] text-[#8c95b0]">{has ? `damage ${w.dmg} · reach ${w.reach}${w.sweep ? " · hits everyone in reach" : ""}${w.stun ? " · stuns" : ""}` : how}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-[#aab3ca]">
          health {Math.round(save.hp)}/{MAX_HP} · in your pockets
        </span>
        <ul className="flex flex-col gap-1">
          {CONSUMABLES.filter((c) => (save.items[c.id] ?? 0) > 0).map((c) => (
            <li key={c.id} className="flex items-center gap-2">
              <button className={btn} disabled={save.hp >= MAX_HP} onClick={() => onUse(c.id)}>
                use
              </button>
              <span>
                {c.name} ×{save.items[c.id]} <span className="text-[16px] text-[#8c95b0]">+{c.heal} health</span>
              </span>
            </li>
          ))}
          {!CONSUMABLES.some((c) => (save.items[c.id] ?? 0) > 0) && <li className="text-[#8c95b0]">Nothing. The corner store sells noodles.</li>}
        </ul>
      </div>
      <p className="text-[16px] text-[#8c95b0]">
        {touch ? "In a fight: A to swing, B to dodge (nothing hits you mid-dash), eat to eat something." : "In a fight: E or Space to swing, Shift to dodge (nothing hits you mid-dash), Q to eat something."} Watch for the “!”: that’s a swing coming.
      </p>
    </div>
  );
}

function Goals({ save, tapes }: { save: SaveData; tapes: number }) {
  const job = jobText(save);
  return (
    <ul className="flex flex-col gap-2" data-testid="menu-goals">
      {job && (
        <li className="rounded-[2px] border border-[#343b55] px-2 py-1" data-testid="menu-job">
          <span className="text-amber">job:</span> {job}
        </li>
      )}
      {GOALS.map((g) => {
        const done = save.goals.includes(g.id);
        const pr = g.progress?.(save, { tapes });
        const reward = [g.reward.cash ? `$${g.reward.cash}` : "", g.reward.rep ? `${g.reward.rep} respect` : ""].filter(Boolean).join(", ");
        return (
          <li key={g.id} className={`flex gap-2 ${done ? "text-[#8c95b0]" : ""}`} data-done={done}>
            <span className={done ? "text-amber" : "text-[#59627f]"} aria-hidden>
              {done ? "✔" : "◇"}
            </span>
            <span>
              <span className={done ? "line-through decoration-1" : "text-[#e9edf6]"}>{g.name}</span>
              {pr && !done && <span className="ml-2 text-[16px] text-amber">{`${pr[0]}/${pr[1]}`}</span>}
              <span className="block text-[16px] leading-tight text-[#8c95b0]">
                {g.hint}
                {reward && ` (${reward})`}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function SettingsTab({ settings, onChange, onReset, touch }: { settings: Settings; onChange: (s: Settings) => void; onReset: () => void; touch: boolean }) {
  const [sure, setSure] = useState(false);
  const set = (p: Partial<Settings>) => onChange({ ...settings, ...p });
  return (
    <div className="flex flex-col gap-3">
      {(
        [
          ["sfx", "sound effects"],
          ["music", "music in the game"],
        ] as const
      ).map(([k, label]) => (
        <label key={k} className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="w-full text-[#aab3ca] sm:w-[170px]">{label}</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings[k]}
            onChange={(e) => set({ [k]: Number(e.target.value) })}
            className="deck-range min-w-0 flex-1 sm:w-40 sm:flex-none"
            style={{ ["--fill" as string]: `${settings[k] * 100}%` }}
            aria-label={label}
          />
          <span className="w-10 text-[18px]">{Math.round(settings[k] * 100)}</span>
        </label>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-full text-[#aab3ca] sm:w-[170px]">fights</span>
        {(["chill", "normal", "hard"] as const).map((d) => (
          <button key={d} className={btn} aria-pressed={settings.difficulty === d} onClick={() => set({ difficulty: d })}>
            {d}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={btn} aria-pressed={settings.shake} onClick={() => set({ shake: !settings.shake })}>
          screen shake: {settings.shake ? "on" : "off"}
        </button>
        <button className={btn} aria-pressed={settings.hints} onClick={() => set({ hints: !settings.hints })}>
          hints: {settings.hints ? "on" : "off"}
        </button>
      </div>
      <div className="text-[17px] leading-snug text-[#8c95b0]">
        {touch ? (
          <p>pad: walk · A: use, talk, swing · B: dodge · ☰: this menu</p>
        ) : (
          <p>WASD / arrows: walk · E / Space: use, talk, swing · Shift: dodge · Q: eat · M: this menu · Esc: back to the site</p>
        )}
        <p>Reduced motion (or still visuals on the site) turns off rain, flicker and shake.</p>
        <p data-testid="menu-save-note">Saving: everything saves by itself, the moment it changes (Save up top does it now, too). It’s kept in this browser, at this address: another device, a private window or a preview link starts fresh.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {sure ? (
          <>
            <span className="text-[#ff9a7a]">Start over? Your beats stay; everything else goes.</span>
            <button className={btn} onClick={onReset}>
              yes, start over
            </button>
            <button className={btn} onClick={() => setSure(false)}>
              no
            </button>
          </>
        ) : (
          <button className={btn} onClick={() => setSure(true)}>
            start over…
          </button>
        )}
      </div>
    </div>
  );
}

export default function Menu({
  save,
  tab,
  creator,
  tapes,
  touch,
  onTab,
  onProfile,
  onEquip,
  onUse,
  onSettings,
  onReset,
  onSave,
  onClose,
  onRent,
}: {
  save: SaveData;
  tab: MenuTab;
  /** First visit: just the mirror, then "start". */
  creator: boolean;
  tapes: number;
  touch: boolean;
  onTab: (t: MenuTab) => void;
  onProfile: (p: Profile) => void;
  onEquip: (id: string) => void;
  onUse: (id: string) => void;
  onSettings: (s: Settings) => void;
  onReset: () => void;
  onSave: () => void;
  onClose: () => void;
  /** The story's rent, paid from the journal. */
  onRent: () => void;
}) {
  const profile = save.profile ?? DEFAULT_PROFILE;
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    root.current?.querySelector<HTMLElement>(creator ? "input" : "[role=tab][aria-selected=true]")?.focus();
  }, [creator]);
  return (
    <div
      ref={root}
      role="dialog"
      aria-label={creator ? "Who are you?" : "Menu"}
      data-testid="game-menu"
      className="game-fade absolute inset-0 z-30 flex flex-col overflow-hidden bg-[#0a0c18]/[0.97] font-lcd text-[20px] text-[#e9edf6]"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !creator) {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b border-[#283047] px-4 py-2">
        <span className="text-amber">{creator ? "who are you?" : profile.name || "you"}</span>
        {!creator && (
          <span className="text-[18px] text-[#aab3ca]">
            ${Math.floor(save.cash)} · respect {Math.floor(save.rep)} · style {styleOf(profile)} · health {Math.round(save.hp)}
          </span>
        )}
        {!creator && (
          <button className={`${btn} ml-auto font-sans text-[13px]`} onClick={onSave} data-testid="menu-save">
            Save
          </button>
        )}
        <button className={`${btn} ${creator ? "ml-auto" : ""} font-sans text-[13px]`} onClick={onClose} data-testid="menu-close">
          {creator ? "Save and start" : <>Close<span className="hidden sm:inline"> (Esc)</span></>}
        </button>
      </div>
      {!creator && (
        <div role="tablist" aria-label="Menu" className="flex shrink-0 gap-0.5 overflow-x-auto border-b border-[#283047] px-3 pt-2">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className="rounded-t-[3px] border border-b-0 border-transparent px-2 py-1 text-[#aab3ca] sm:px-3 aria-selected:border-[#343b55] aria-selected:bg-[#171b2d] aria-selected:text-amber" onClick={() => onTab(t.id)}>
              {t.name}
            </button>
          ))}
        </div>
      )}
      {/* scrolls by keyboard too (the journal has nothing else to focus) */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3" tabIndex={0} role="region" aria-label={creator ? "Who are you" : `Menu: ${tab}`}>
        <div className="mx-auto flex max-w-[760px] flex-col gap-4 sm:flex-row">
          {(tab === "you" || tab === "wardrobe" || creator) && (
            <div className="flex shrink-0 flex-col items-center gap-2 sm:items-start">
              <Preview profile={profile} />
              {creator && <p className="max-w-[260px] text-[17px] leading-snug text-[#8c95b0]">The mirror in the thrift shop (or M, any time) changes all this later. More clothes get unlocked as you go.</p>}
            </div>
          )}
          <div className="min-w-0 flex-1">
            {!creator && tab === "story" && <Journal save={save} tapes={tapes} onRent={onRent} />}
            {(creator || tab === "you") && <You profile={profile} onChange={onProfile} />}
            {!creator && tab === "wardrobe" && <Wardrobe profile={profile} owned={save.owned} onChange={onProfile} />}
            {!creator && tab === "fight" && <Fight save={save} onEquip={onEquip} onUse={onUse} touch={touch} />}
            {!creator && tab === "goals" && <Goals save={save} tapes={tapes} />}
            {!creator && tab === "settings" && <SettingsTab settings={save.settings} onChange={onSettings} onReset={onReset} touch={touch} />}
          </div>
        </div>
      </div>
    </div>
  );
}
