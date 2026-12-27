"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { t } from "./i18n";
import { onNews } from "./cloud";
import { readLocal, writeLocal } from "./store";
import { speeds } from "./speeds";

export type Point = { x: number; y: number };
export type UnitKind = "player" | "team";
export type Mode = "foot" | "vehicle";
export type Unit = {
  id: string;
  map: string;
  kind: UnitKind;
  name: string;
  color: string;
  photo?: string;
  lib?: string; // the saved team or player it is (Preset)
  mode: Mode; // how it travels in the replay
  path: Point[]; // [0] = where it starts, the rest are checkpoints. x,y are 0..1 across the map
  o?: number; g?: string; h?: boolean; // see lib/board.ts
  m?: number; // when its route was started
  cp?: number[]; // checkpoint number per path index (cp[0] is unused); omitted = 1, 2, 3...
};
export type Preset = { id: string; kind: UnitKind; name: string; color: string; photo?: string };

export const unitColors = [
  "#ffd60a", "#ff7a1a", "#3b82f6", "#22c55e", "#a855f7", "#ef4444", "#06b6d4", "#ec4899",
];

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// metres of one leg, speeds in metres per second
export const legMetres = (a: Point, b: Point, metres: number) => Math.hypot(a.x - b.x, a.y - b.y) * metres;
export const pathMetres = (path: Point[], metres: number) =>
  path.slice(1).reduce((s, p, i) => s + legMetres(path[i], p, metres), 0);
export const speedOf = (u: Unit) => (u.mode === "vehicle" ? speeds.vehicle : speeds.foot);

// Checkpoint number of path point i (0 = the start, 1.. = numbered checkpoints).
export const checkpointOf = (u: Unit, i: number) => (i <= 0 ? 0 : (u.cp?.[i] ?? i));
// How many numbered checkpoints a route has. Shift-added bends reuse the previous number.

// Where a unit is after t game-seconds. t = null means "not playing": it sits at its start.
export function unitAt(u: Unit, t: number | null, metres: number): Point | null {
  if (!u.path.length) return null;
  if (t === null || u.path.length === 1) return u.path[0];
  let left = t * speedOf(u);
  for (let i = 1; i < u.path.length; i++) {
    const len = legMetres(u.path[i - 1], u.path[i], metres);
    if (left <= len || i === u.path.length - 1) {
      const f = len > 0 ? Math.min(1, left / len) : 1;
      return {
        x: u.path[i - 1].x + (u.path[i].x - u.path[i - 1].x) * f,
        y: u.path[i - 1].y + (u.path[i].y - u.path[i - 1].y) * f,
      };
    }
    left -= len;
  }
  return u.path[u.path.length - 1];
}

// The replay clock lives outside React state, so a playing replay redraws only the
// squad layer and the replay panel, never the whole map tool.
function createPlayer() {
  let t = null as number | null;
  let end = 0;
  let playing = false;
  let raf = 0;
  let snap = { t, playing, end };
  const subs = new Set<() => void>();
  const emit = () => {
    snap = { t, playing, end };
    subs.forEach((f) => f());
  };
  const loop = (last: number) => (now: number) => {
    t = Math.min(end, (t ?? 0) + (now - last) / 1000);
    if (t >= end) {
      playing = false;
      emit();
      return;
    }
    emit();
    raf = requestAnimationFrame(loop(now));
  };
  return {
    subscribe: (f: () => void) => (subs.add(f), () => void subs.delete(f)),
    get: () => snap,
    setEnd(v: number) {
      if (v !== end) {
        end = v;
        if (t !== null && t > end) t = end;
        emit();
      }
    },
    play() {
      if (end <= 0) return;
      if (t === null || t >= end) t = 0;
      playing = true;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop(performance.now()));
      emit();
    },
    pause() {
      playing = false;
      cancelAnimationFrame(raf);
      emit();
    },
    seek(v: number) {
      playing = false;
      cancelAnimationFrame(raf);
      t = Math.max(0, Math.min(end, v));
      emit();
    },
    stop() {
      playing = false;
      cancelAnimationFrame(raf);
      t = null;
      emit();
    },
    // to another second, still playing
    shift(v: number) {
      t = v;
      emit();
    },
    now: () => t,
  };
}
export type Player = ReturnType<typeof createPlayer>;

export const usePlayhead = (p: Player) => useSyncExternalStore(p.subscribe, p.get, p.get);

export function useUnits(mapId: string, metres: number, units: Unit[], setUnits: (fn: (list: Unit[]) => Unit[]) => void,
  // the replay: how long it is, and where on their routes everyone is at second t. Map Feed has no replay.
  replay?: { end: number; routeTime: (id: string, t: number) => number; routeUp: (id: string, t: number) => boolean }) {
  const [player] = useState(createPlayer);
  const mapUnits = units.filter((u) => u.map === mapId);
  const end = replay?.end ?? 0;
  const timeOf = (u: Unit, t: number | null) => (t === null || !replay ? null : replay.routeTime(u.id, t));
  useEffect(() => {
    player.setEnd(end);
  }, [player, end]);
  // leaving the board or switching map ends playback
  useEffect(() => () => player.stop(), [player, mapId]);

  const patch = (id: string, fn: (u: Unit) => Unit) =>
    setUnits((list) => list.map((u) => (u.id === id ? fn(u) : u)));

  const nextName = (kind: UnitKind) => {
    const taken = new Set(mapUnits.filter((u) => u.kind === kind).map((u) => u.name));
    for (let n = 1; ; n++) {
      const name = t.units[kind].replace("{n}", String(n));
      if (!taken.has(name)) return name;
    }
  };

  return {
    units, mapUnits, player, end, metres, nextName,
    timeOf,
    routeUp: (u: Unit, t: number | null) => t === null || !replay || replay.routeUp(u.id, t),
    at: (u: Unit) => unitAt(u, timeOf(u, player.now()), metres),
    // at = put it on the map right away (one undo step)
    add(kind: UnitKind, preset?: Preset, at?: Point) {
      const mine = units.filter((u) => u.map === mapId && u.kind === kind);
      const unit: Unit = {
        id: uid(), map: mapId, kind, mode: "foot", path: at ? [at] : [],
        name: preset?.name ?? nextName(kind),
        color: preset?.color ?? unitColors[mine.length % unitColors.length],
        photo: preset?.photo, lib: preset?.id,
      };
      setUnits((list) => [...list, unit]);
      return unit.id;
    },
    update: (id: string, p: Partial<Unit>) => patch(id, (u) => ({ ...u, ...p })),
    remove: (id: string) => setUnits((list) => list.filter((u) => u.id !== id)),
    // Placing sets the start. Checkpoints stay.
    setStart(id: string, p: Point) {
      const q = { x: Math.min(1, Math.max(0, p.x)), y: Math.min(1, Math.max(0, p.y)) };
      player.stop();
      patch(id, (u) => ({ ...u, path: [q, ...u.path.slice(1)] }));
    },
    addPoint(id: string, p: Point, sameCheckpoint = false) {
      const q = { x: Math.min(1, Math.max(0, p.x)), y: Math.min(1, Math.max(0, p.y)) };
      patch(id, (u) => {
        const labels = u.path.map((_, i) => checkpointOf(u, i));
        const last = labels[labels.length - 1] ?? 0;
        const next = sameCheckpoint && last ? last : Math.max(0, ...labels) + 1;
        return { ...u, path: [...u.path, q], cp: [...labels, next], m: u.path.length > 1 ? u.m : Date.now() };
      });
    },
    movePoint(id: string, i: number, p: Point) {
      const q = { x: Math.min(1, Math.max(0, p.x)), y: Math.min(1, Math.max(0, p.y)) };
      patch(id, (u) => ({ ...u, path: u.path.map((o, k) => (k === i ? q : o)) }));
    },
    // give checkpoint i its own number (two dots may share one)
    setCheckpoint(id: string, i: number, n: number) {
      patch(id, (u) => ({ ...u, cp: u.path.map((_, k) => (k === i ? Math.max(1, Math.round(n)) : checkpointOf(u, k))) }));
    },
    removePoint: (id: string, i: number) =>
      patch(id, (u) => ({ ...u, path: u.path.filter((_, k) => k !== i), cp: u.cp?.filter((_, k) => k !== i) })),
    clearRoute: (id: string) => patch(id, (u) => ({ ...u, path: u.path.slice(0, 1), cp: undefined, m: undefined })),
  };
}
export type Units = ReturnType<typeof useUnits>;

// Teams and players of your own (name, colour, logo). They follow the account
const LIB = "zxfps.library.v1";
export const listPresets = () => readLocal<Preset[]>(LIB, []).filter((p) => p && typeof p.name === "string");
const readers = new Set<() => void>();
// shortcut: one row with all of them, about 5 KB each; give each its own row if people keep hundreds
export function putPresets(list: Preset[]) {
  writeLocal(LIB, list);
  readers.forEach((f) => f());
}
export function useLibrary() {
  // client-only component tree (the map tool is loaded without server rendering), so storage is readable here
  const [list, setList] = useState(listPresets);
  useEffect(() => {
    const read = () => setList(listPresets());
    readers.add(read);
    const off = onNews((key) => { if (key === `local:${LIB}`) read(); }); // changed in another tab or on another device
    return () => { readers.delete(read); off(); };
  }, []);
  return list;
}
export const removePreset = (id: string) => putPresets(listPresets().filter((p) => p.id !== id));

// "Team 1" is only a number, not a name: two of them are not the same team
export const isNamed = ({ kind, name }: { kind: UnitKind; name: string }) =>
  !!name.trim() && ![t.units[kind], kind === "team" ? "Team {n}" : "Player {n}"].some((x) => { const [a, b] = x.split("{n}"); return name.startsWith(a) && name.endsWith(b) && /^\d+$/.test(name.slice(a.length, name.length - b.length)); });
const alike = (a: { kind: UnitKind; name: string }, b: { kind: UnitKind; name: string }) => a.kind === b.kind && a.name.trim().toLowerCase() === b.name.trim().toLowerCase();
export const presetOf = (list: Preset[], u: Unit) => list.find((p) => p.id === u.lib) ?? (isNamed(u) ? list.find((p) => alike(p, u)) : undefined);

// A team or player on the map was changed: keep it in the account too. `was` = the saved one it had before the change.
// Gives what the one on the map has to take over
export function keepUnit(u: Unit, was?: Preset): Partial<Unit> {
  const list = listPresets(), mine = was && list.find((p) => p.id === was.id);
  const same = isNamed(u) ? list.find((p) => p.id !== mine?.id && alike(p, u)) : undefined;
  // the name of another saved one: from now on it is that one, with its logo
  if (same && (mine || !u.photo)) return { lib: same.id, name: same.name, color: same.color, photo: same.photo };
  const old = same ?? mine;
  if (!old && !u.photo && !isNamed(u)) return {};
  const next: Preset = { id: old?.id ?? uid(), kind: u.kind, name: u.name.trim() || old?.name || u.name, color: u.color, photo: u.photo };
  if (!old || JSON.stringify({ ...old }) !== JSON.stringify(next)) putPresets(old ? list.map((p) => (p.id === old.id ? next : p)) : [...list, next]);
  return { lib: next.id };
}
