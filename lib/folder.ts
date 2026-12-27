import type { Plan } from "./plans";
import { useSyncExternalStore } from "react";
import type { Saved } from "@/components/BoardPreview";
import type { BoardState } from "./board";
import { cloudGet, cloudUser, watchSaves } from "./cloud";
import { maps } from "./maps";
import { cleanColour, cleanPhoto, cleanPlan, isEmpty, listPlans, none, onMap, samePlan, savePlan, uid } from "./plans";
import { type Played, listMeets, listPlayers, mapName, playedOf } from "./stats";
import { gameRows } from "./statsSheets";
import { type Cell, zip } from "./excel";
import { type Preset, isNamed, listPresets, putPresets } from "./units";
import { unzip } from "./unzip";

// A copy of the user's work in a folder they picked on their computer: OverZone/Maps/<map> and OverZone/Stats/<Scrims or Tournaments>/<name>.
// Chrome and Edge on a computer can do this (File System Access). Other browsers get a download instead.
// It only writes: nothing in the folder is ever deleted, and the account stays the real copy.
type Dir = FileSystemDirectoryHandle & { queryPermission(o: object): Promise<string>; requestPermission(o: object): Promise<string> };
type State = { status: "none" | "ask" | "on"; path: string; at: number; failed: boolean };
const NAME = "OverZone";
const off: State = { status: "none", path: "", at: 0, failed: false };
let state = off, dir: Dir | null = null;
const seen = new Set<() => void>(), written = new Map<string, string>();
const set = (s: Partial<State>) => { state = { ...state, ...s }; seen.forEach((f) => f()); };
export const useFolder = () => useSyncExternalStore((f) => { seen.add(f); return () => { seen.delete(f); }; }, () => state, () => off);
export const canFolder = () => typeof window !== "undefined" && "showDirectoryPicker" in window;

// the browser can keep a folder only in IndexedDB. One for each account on this computer
const store = <T,>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((ok, no) => {
  const open = indexedDB.open("overzone-folder", 1);
  open.onupgradeneeded = () => open.result.createObjectStore("kv");
  open.onerror = () => no(open.error);
  open.onsuccess = () => {
    const r = run(open.result.transaction("kv", mode).objectStore("kv"));
    r.onsuccess = () => { ok(r.result); open.result.close(); };
    r.onerror = () => { no(r.error); open.result.close(); };
  };
});

const safe = (s: string) => s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").replace(/\s+/g, " ").replace(/[. ]+$/, "").trim().slice(0, 80) || NAME;
// quotes for commas; a ' stops a spreadsheet from running a name that starts like a formula
const cell = (v: string | number | null | undefined) => { const s = typeof v === "string" && /^[=+\-@\t]/.test(v) ? `'${v}` : String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
// the first sign tells Excel it is UTF-8
export const csvOf = (rows: Cell[][]) => "\ufeff" + rows.map((r) => r.map((c) => cell(c && typeof c === "object" ? ("date" in c ? c.date : c.share === null ? "" : `${Math.round(c.share * 100)}%`) : c)).join(",")).join("\r\n") + "\r\n";
// one row for each player and game, so Google Sheets, Excel and Power BI can sort and add it up
export const statsCsv = (list: Played[], names: Map<string, string>) => csvOf(gameRows(list, names));
export function download(file: Blob, name: string, end: string) {
  const a = document.createElement("a"), url = URL.createObjectURL(file);
  a.href = url; a.download = `OverZone stats ${safe(name)}.${end}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const planText = (p: Plan) => JSON.stringify({ name: p.name, map: p.map, data: p.data }, null, 1);
const people = () => new Map(listPlayers().map((p) => [p.id, p.name]));
function boards(): Plan[] {
  const now = { ...none, ...(cloudGet("maps:history") as { h?: Saved } | undefined)?.h } as BoardState;
  return maps.map((m) => ({ name: m.name, map: m.id, data: onMap(now, m.id) })).filter((p) => !isEmpty(p.data));
}
const kinds = { scrim: "Scrims", tournament: "Tournaments" }; // English in every language, so a change of language makes no second folder
function files() {
  const out = new Map<string, string>();
  const put = (path: string, end: string, text: string) => { let p = `${path}.${end}`; for (let n = 2; [...out.keys()].some((k) => k.toLowerCase() === p.toLowerCase()); n++) p = `${path} (${n}).${end}`; out.set(p, text); };
  for (const p of boards()) put(`Maps/${safe(p.name)}/My drawings`, "json", planText(p));
  for (const p of listPlans()) put(`Maps/${safe(mapName(p.map))}/${safe(p.name)}`, "json", planText(p));
  const crew = listPresets();
  if (crew.length) put("Teams and players", "json", JSON.stringify({ people: crew.map(({ kind, name, color, photo }) => ({ kind, name, color, photo })) }, null, 1));
  const meets = listMeets(), names = people();
  // the same scrim on many days is one folder: a file with all games, and one for each map
  const groups = Map.groupBy(meets.filter((m) => m.games.length), (m) => `Stats/${kinds[m.kind]}/${safe(m.name)}`.toLowerCase());
  for (const of of groups.values()) {
    const at = `Stats/${kinds[of[0].kind]}/${safe(of[0].name)}`, played = playedOf(of);
    put(`${at}/All games`, "csv", statsCsv(played, names));
    for (const [map, list] of Map.groupBy(played.filter((p) => p.game.map), (p) => p.game.map)) put(`${at}/${safe(mapName(map))}`, "csv", statsCsv(list, names));
  }
  return out;
}

async function write(path: string, data: string | Blob) {
  const subs = path.split("/"), name = subs.pop()!;
  let at: FileSystemDirectoryHandle = dir!;
  for (const sub of subs) at = await at.getDirectoryHandle(sub, { create: true });
  const file = await at.getFileHandle(name, { create: true });
  const w = await file.createWritable();
  await w.write(data);
  await w.close(); // the old file stays whole until this moment
}
let busy: Promise<void> = Promise.resolve();
export const folderSync = () => (busy = busy.then(async () => {
  if (state.status !== "on") return;
  try {
    for (const [path, text] of files()) if (written.get(path) !== text) { await write(path, text); written.set(path, text); }
    set({ at: Date.now(), failed: false });
  } catch {
    // moved, deleted, or the permission was taken back: say it, and keep the account as it is
    written.clear();
    set({ failed: true, status: (await dir?.queryPermission({ mode: "readwrite" }).catch(() => "")) === "granted" ? "on" : "ask" });
  }
}));

let started = "", timer: ReturnType<typeof setTimeout>;
// after the account is loaded: open the folder from last time, and write along with every save
export async function folderStart() {
  const user = cloudUser();
  if (!canFolder() || !user || started === user) return;
  started = user;
  watchSaves(() => { clearTimeout(timer); timer = setTimeout(() => void folderSync(), 800); });
  const last = await store<{ dir: Dir; path: string } | undefined>("readonly", (s) => s.get(user)).catch(() => undefined);
  if (!last) return;
  dir = last.dir;
  set({ path: last.path, status: (await dir.queryPermission({ mode: "readwrite" })) === "granted" ? "on" : "ask" });
  void folderSync();
}
export async function folderPick() {
  const top = await (window as unknown as { showDirectoryPicker(o: object): Promise<Dir> }).showDirectoryPicker({ id: "overzone", mode: "readwrite", startIn: "documents" });
  dir = top.name === NAME ? top : ((await top.getDirectoryHandle(NAME, { create: true })) as Dir);
  const path = top.name === NAME ? NAME : `${top.name}\\${NAME}`;
  written.clear();
  await store("readwrite", (s) => s.put({ dir, path }, cloudUser()!)).catch(() => {}); // else it asks again next time
  set({ path, status: "on", failed: false });
  await folderSync();
}
export async function folderResume() {
  if ((await dir?.requestPermission({ mode: "readwrite" })) !== "granted") return;
  set({ status: "on" });
  await folderSync();
}
// Shows the folder in the file window of the computer. A website can't start Explorer itself. A strategy picked there opens on its map. null = nothing to import
const isZip = (f: File) => /\.zip$/i.test(f.name) || /zip/.test(f.type);
export async function folderOpen(): Promise<Got | null> {
  if (state.status === "ask") await folderResume();
  if (state.status !== "on") return null;
  const picked = await (window as unknown as { showOpenFilePicker(o: object): Promise<FileSystemFileHandle[]> }).showOpenFilePicker({ startIn: dir!, multiple: true });
  const files = await Promise.all(picked.map((f) => f.getFile())), plans = files.filter((f) => /\.json$/i.test(f.name) || isZip(f));
  for (const f of files) if (!plans.includes(f)) window.open(URL.createObjectURL(f), "_blank"); // a picture or a CSV
  return plans.length ? importFiles(plans) : null;
}
// Strategies, teams and players from files or from the ZIP of downloadAll. Never over one you have; what is here already is left out
export type Got = { ids: string[]; people: number; ours: boolean; zip: boolean }; // ours = something of OverZone was in it
export async function importFiles(files: File[]): Promise<Got> {
  const got: Got = { ids: [], people: 0, ours: false, zip: false }, known = maps.map((m) => m.id);
  const bare = (p: Plan) => p.map + JSON.stringify(cleanPlan(p, [p.map])?.data, (k, v) => (["id", "g", "ends"].includes(k) ? undefined : v)); // ids are new every time
  const here = new Map([...boards().map((p) => ({ ...p, id: "" })), ...listPlans()].map((p) => [bare(p), p.id]));
  const texts: string[] = [];
  for (const file of files) {
    try {
      if (!isZip(file)) { if (file.size < 5_000_000) texts.push(await file.text()); continue; }
      got.zip = true;
      texts.push(...(await unzip(file, (n) => /\.json$/i.test(n) && !/(^|\/)(__MACOSX|\._)/.test(n))).map(([, text]) => text));
    } catch { /* broken: the others still count */ }
  }
  for (const text of texts) {
    let raw: unknown;
    try { raw = JSON.parse(text); } catch { continue; }
    const team = (raw as { people?: unknown })?.people;
    if (Array.isArray(team)) { got.ours = true; got.people += importPeople(team); continue; }
    for (const one of Array.isArray((raw as { plans?: unknown })?.plans) ? (raw as { plans: unknown[] }).plans.slice(0, 200) : [raw]) {
      const plan = cleanPlan(one, known);
      if (!plan) continue;
      got.ours = true;
      const key = bare(plan), old = here.get(key);
      if (old !== undefined && (got.zip || old)) { if (!got.zip) got.ids.push(old); continue; }
      let name = plan.name;
      for (let k = 2; samePlan(name, plan.map); k++) name = `${plan.name} (${k})`;
      const kept = savePlan({ ...plan, name });
      if (kept) { got.ids.push(kept); here.set(key, kept); }
    }
  }
  return got;
}
function importPeople(raw: unknown[]) {
  const list = listPresets(), start = list.length;
  for (const p of raw.slice(0, 500) as Partial<Preset>[]) {
    if (!p || typeof p !== "object" || typeof p.name !== "string" || !p.name.trim()) continue;
    const one: Preset = { id: uid(), kind: p.kind === "team" ? "team" : "player", name: p.name.trim().slice(0, 24), color: cleanColour(p.color), photo: cleanPhoto(p.photo) };
    if (!list.some((x) => x.kind === one.kind && x.name.toLowerCase() === one.name.toLowerCase() && (isNamed(one) || x.photo === one.photo))) list.push(one);
  }
  if (list.length > start) putPresets(list);
  return list.length - start;
}
export async function folderStop() {
  await store("readwrite", (s) => s.delete(cloudUser()!)).catch(() => {});
  dir = null; written.clear();
  state = off; set({});
}
// a picture of the map. Gives the name it got: one that is there already is never written over. False = no folder, so download it
export async function folderImage(map: string, name: string, blob: Blob) {
  if (state.status !== "on") return false;
  try {
    const sub = safe(mapName(map)), at = await (await dir!.getDirectoryHandle("Maps", { create: true })).getDirectoryHandle(sub, { create: true });
    const [, base, end] = /^(.*)(\.\w+)$/.exec(safe(name))!;
    for (let n = 1; ; n++) {
      const free = n > 1 ? `${base} (${n})${end}` : base + end;
      if (await at.getFileHandle(free).then(() => false, (e: DOMException) => { if (e.name === "NotFoundError") return true; throw e; })) { await write(`Maps/${sub}/${free}`, blob); return free; }
    }
  } catch { return false; }
}

export function saveFile(name: string, data: string | Blob) {
  const url = URL.createObjectURL(typeof data === "string" ? new Blob([data]) : data), a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
// all of it as one ZIP with the same folders. One file, because browsers stop a second download that starts by itself
export function downloadAll() {
  const all = [...files()];
  if (all.length) saveFile(`OverZone ${new Date().toLocaleDateString("en-CA")}.zip`, new Blob([zip(all)], { type: "application/zip" }));
  return all.length > 0;
}
