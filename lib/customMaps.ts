"use client";

import { useEffect, useRef, useState } from "react";

// Maps the user uploads: the image lives in IndexedDB (too big for localStorage), on this device only.
export type StoredMap = { id: string; name: string; km: number; blob: Blob };
export type CustomMap = { id: string; name: string; km: number; url: string };

// a picture chosen on another page, on its way to the "own map" window on Maps
export const picked: { file?: File } = {};

const DB = "zxfps.maps";
const STORE = "maps";

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const q = fn(db.transaction(STORE, mode).objectStore(STORE));
    q.onsuccess = () => res(q.result);
    q.onerror = () => rej(q.error);
  });
}

const readAll = () => run<StoredMap[]>("readonly", (s) => s.getAll());
export const clearMaps = () => run("readwrite", (s) => s.clear()); // the account is being deleted
export const newMapId = () => `custom-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function useCustomMaps() {
  const [list, setList] = useState<CustomMap[]>([]);
  const [ready, setReady] = useState(false); // true once this device was asked, so "no picture" is only said when it is so
  const urls = useRef<string[]>([]);

  const show = (all: StoredMap[]) => {
    urls.current.forEach((u) => URL.revokeObjectURL(u));
    const next = all.map(({ blob, ...m }) => ({ ...m, url: URL.createObjectURL(blob) }));
    urls.current = next.map((m) => m.url);
    setList(next);
  };

  useEffect(() => {
    let gone = false;
    readAll().then((all) => { if (!gone) show(all); }, () => {}) // storage blocked: no custom maps
      .then(() => { if (!gone) setReady(true); });
    return () => {
      gone = true;
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  return {
    list, ready,
    // put = a new map, or another picture, name or size for one that is there. Gives what was there before, for undo
    async put(m: StoredMap) {
      const before = await run<StoredMap | undefined>("readonly", (s) => s.get(m.id));
      await run("readwrite", (s) => s.put(m));
      show(await readAll());
      return before;
    },
    async remove(id: string) {
      const before = await run<StoredMap | undefined>("readonly", (s) => s.get(id));
      await run("readwrite", (s) => s.delete(id));
      show(await readAll());
      return before;
    },
  };
}
