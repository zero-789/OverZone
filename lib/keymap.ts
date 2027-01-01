import { t } from "./i18n";
import { keyOf } from "./useKeys";

// Every action of the board pages (Maps, Map Feed, VOD review), with its default key and mouse button. The Controls window changes them;
// only the changes are saved (setting "keys"), so new defaults reach everyone who kept them.
export type Page = "maps" | "feed" | "vod";
export type Action = { id: string; group: "tools" | "edit" | "place" | "view" | "plan" | "video"; key?: string; mouse?: string; only?: Page[] };
export type Slot = "key" | "mouse";
export type Changes = Record<string, string>; // "pen" = its key, "pen:mouse" = its mouse button, "" = none

export const actions: Action[] = [
  { id: "away", group: "tools", mouse: "right" }, { id: "last", group: "tools", mouse: "middle" },
  ...Object.entries({
    select: "s", pen: "p", highlight: "h", line: "w", arrow: "a", rect: "r", circle: "o", text: "t", rings: "i",
    cone: "n", laser: "l", erase: "e", pin: "d",
  }).map(([id, key]): Action => ({ id, group: "tools", key })),
  { id: "flight", group: "tools", key: "k", only: ["maps", "feed"] }, // a recording shows its own plane
  { id: "ruler", group: "tools", key: "m", only: ["maps"] },
  { id: "undo", group: "edit", key: "ctrl+z" }, { id: "redo", group: "edit", key: "ctrl+y" },
  { id: "copy", group: "edit", key: "ctrl+d" }, { id: "del", group: "edit", key: "Delete" }, { id: "all", group: "edit", key: "ctrl+a" },
  { id: "group", group: "edit", key: "ctrl+g" }, { id: "ungroup", group: "edit", key: "ctrl+shift+g" },
  { id: "front", group: "edit", key: "ctrl+shift+]" }, { id: "back", group: "edit", key: "ctrl+shift+[" },
  { id: "up", group: "edit", key: "ctrl+]" }, { id: "down", group: "edit", key: "ctrl+[" },
  { id: "rotl", group: "edit", key: "shift+ArrowLeft" }, { id: "rotr", group: "edit", key: "shift+ArrowRight" },
  { id: "clear", group: "edit" },
  { id: "crew1", group: "place", key: "1" }, { id: "crew2", group: "place", key: "2" }, { id: "crew3", group: "place", key: "3" }, { id: "crew4", group: "place", key: "4" },
  { id: "addCrew", group: "place", key: "5" }, { id: "addRival", group: "place", key: "6", only: ["maps", "feed"] }, { id: "route", group: "place", key: "7" },
  { id: "circles", group: "place", key: "z", only: ["maps"] },
  { id: "keys", group: "view", key: "c" }, { id: "numbers", group: "view", key: "x", only: ["maps"] }, { id: "layers", group: "view", key: "y" },
  { id: "panel", group: "view", key: "f" }, { id: "dock", group: "view", key: "u" },
  { id: "zoomIn", group: "view", key: "+" }, { id: "zoomOut", group: "view", key: "-" }, { id: "fit", group: "view", key: "0" }, { id: "full", group: "view", key: "9" },
  { id: "grid", group: "view", key: "g", only: ["maps"] }, { id: "names", group: "view", key: "8", only: ["maps"] }, { id: "spawns", group: "view", key: "v", only: ["maps"] },
  { id: "lock", group: "view", key: "q", only: ["maps"] }, { id: "carry", group: "view", key: "b", only: ["maps"] },
  { id: "savePlan", group: "plan", key: "ctrl+s", only: ["maps"] }, { id: "openPlan", group: "plan", key: "ctrl+o", only: ["maps"] },
  { id: "sharePlan", group: "plan", key: "ctrl+e", only: ["maps"] }, { id: "save", group: "plan", key: "j", only: ["maps"] },
  { id: "prevMap", group: "view", key: "[", only: ["maps"] }, { id: "nextMap", group: "view", key: "]", only: ["maps"] },
  { id: "replay", group: "view", key: " ", only: ["maps"] },
  { id: "play", group: "video", key: " ", only: ["feed", "vod"] }, { id: "back10", group: "video", key: "ArrowLeft", only: ["feed", "vod"] }, { id: "fwd10", group: "video", key: "ArrowRight", only: ["feed", "vod"] },
  { id: "mute", group: "video", key: "v", only: ["feed", "vod"] }, { id: "louder", group: "video", key: "ArrowUp", only: ["feed", "vod"] }, { id: "quieter", group: "video", key: "ArrowDown", only: ["feed", "vod"] },
  { id: "prevGame", group: "video", key: ",", only: ["feed"] }, { id: "nextGame", group: "video", key: ".", only: ["feed"] }, { id: "video", group: "video", key: "b", only: ["feed"] },
  { id: "playOne", group: "video", key: "k", only: ["vod"] },
  { id: "allFour", group: "video", key: "q", only: ["vod"] },
  ...[1, 2, 3, 4].map((n): Action => ({ id: `view${n}`, group: "video", key: `alt+${n}`, only: ["vod"] })),
  { id: "mark", group: "video", key: "m", only: ["vod"] }, { id: "prevMark", group: "video", key: ",", only: ["vod"] }, { id: "nextMark", group: "video", key: ".", only: ["vod"] },
  { id: "slower", group: "video", key: "z", only: ["vod"] }, { id: "faster", group: "video", key: "x", only: ["vod"] },
];
const spare: Record<string, string> = { Backspace: "del", "ctrl+shift+z": "redo", "=": "zoomIn" }; // second keys, while nobody took them
export const on = (a: Action, page: Page) => !a.only || a.only.includes(page);
export const has = (page: Page, id: string) => actions.some((a) => a.id === id && on(a, page));

export const bound = (c: Changes, a: Action, slot: Slot) => c[slot === "key" ? a.id : `${a.id}:mouse`] ?? a[slot] ?? "";

// The pressed keys as text: "p", "ctrl+shift+g", "shift+ArrowLeft"
export function comboOf(e: KeyboardEvent) {
  const ctrl = e.ctrlKey || e.metaKey;
  let k = keyOf(e);
  if (ctrl) k = ({ "{": "[", "}": "]" } as Record<string, string>)[k] ?? k; // Shift turns the brackets into { and }
  // a sign that needs Shift ("+", "?") is that sign, not Shift and something
  const shift = e.shiftKey && (ctrl || k.length > 1 || /[a-z ]/.test(k));
  return `${ctrl ? "ctrl+" : ""}${e.altKey ? "alt+" : ""}${shift ? "shift+" : ""}${k}`;
}
export function findKey(c: Changes, page: Page, combo: string) {
  const get = (k: string) => actions.find((a) => on(a, page) && bound(c, a, "key") === k)?.id;
  // Shift held by accident (or for Shift + click) still finds a plain letter
  return get(combo) ?? get(combo.replace(/^shift\+(?=[a-z]$)/, "")) ?? spare[combo];
}
export const mouseNames = ["left", "middle", "right", "mouse4", "mouse5"]; // by event.button
export const findMouse = (c: Changes, page: Page, button: number) =>
  actions.find((a) => on(a, page) && bound(c, a, "mouse") === mouseNames[button])?.id;

// Give an action another key. Whoever had it gets the old key of this action, so nothing is left without one.
// lost = who had it, with the key it has now ("" = none: there was no old key, or it is in use on that page)
export function rebind(c: Changes, id: string, slot: Slot, value: string): { next: Changes; lost: { id: string; now: string }[] } {
  const me = actions.find((a) => a.id === id)!;
  const old = bound(c, me, slot);
  const name = (x: string) => (slot === "key" ? x : `${x}:mouse`);
  const meet = (a: Action, b: Action) => a.id !== b.id && (!a.only || !b.only || a.only.some((p) => b.only!.includes(p))); // both on one page
  // a key can belong to two actions: one on Maps, one on Map Feed, one on VOD review
  const others = value && value !== old ? actions.filter((a) => meet(a, me) && bound(c, a, slot) === value) : [];
  const next = { ...c, [name(id)]: value };
  const lost = others.map((o) => {
    const now = old && !actions.some((a) => a.id !== id && meet(a, o) && bound(c, a, slot) === old) ? old : "";
    next[name(o.id)] = now;
    return { id: o.id, now };
  });
  for (const a of actions) if (next[name(a.id)] === (a[slot] ?? "")) delete next[name(a.id)]; // back to the default
  return { next, lost };
}

const words: Record<string, string> = {
  ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Delete: "Del", ctrl: "Ctrl", alt: "Alt", shift: "Shift",
};
// "ctrl+shift+g" -> "Ctrl+Shift+G"
export function keyText(combo: string) {
  if (!combo) return "";
  const parts = combo.split(/\+(?=.)/);
  return parts.map((p) => words[p] ?? (t.keys.words as Record<string, string>)[p === " " ? "space" : p] ?? (p.length === 1 ? p.toUpperCase() : p)).join("+");
}
