"use client";

import { useSyncExternalStore } from "react";
import { setOwn, type Track } from "./mix";
import { dropSong, putSong, readSongs } from "./songs";

// The user's own music files, kept in this browser. The mixer (lib/mix.ts) plays them.
let songs: Track[] = [];
const none = songs, subs = new Set<() => void>();
const watch = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useOwn = () => useSyncExternalStore(watch, () => songs, () => none);
function set(next: Track[]) { songs = next; setOwn(next); subs.forEach((f) => f()); }

let asked = false;
export async function loadOwn() {
  if (asked) return;
  asked = true;
  const kept = await readSongs().catch(() => []); // storage blocked: none
  if (kept.length) set([...kept.map((s): Track => ({ id: s.id, set: "mine", t: s.name, file: s.blob })), ...songs]);
}
// Gives the new ones, and how many could not be kept (then they last until the page is closed)
export async function addOwn(files: File[]) {
  const made = files.filter((f) => f.type.startsWith("audio/") || /\.(mp3|m4a|aac|ogg|opus|wav|flac)$/i.test(f.name))
    .map((f): Track => ({ id: `song-${crypto.randomUUID()}`, set: "mine", t: f.name.replace(/\.[^.]+$/, ""), file: f }));
  if (!made.length) return { made, unsaved: 0 };
  set([...songs, ...made]);
  const kept = await Promise.allSettled(made.map((s) => putSong({ id: s.id, name: s.t, blob: s.file! })));
  return { made, unsaved: kept.filter((k) => k.status === "rejected").length };
}
export async function removeOwn(id: string) {
  set(songs.filter((x) => x.id !== id));
  await dropSong(id).catch(() => {});
}
