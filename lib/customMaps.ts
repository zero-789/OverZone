"use client";

import { useEffect, useRef, useState } from "react";

// Maps the user uploads: the image lives in IndexedDB (too big for localStorage), on this device only.
type Stored = { id: string; name: string; km: number; blob: Blob };
export type CustomMap = { id: string; name: string; km: number; url: string };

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

const readAll = () => run<Stored[]>("readonly", (s) => s.getAll());

export function useCustomMaps() {
  const [list, setList] = useState<CustomMap[]>([]);
  const urls = useRef<string[]>([]);

  const show = (all: Stored[]) => {
    urls.current.forEach((u) => URL.revokeObjectURL(u));
    const next = all.map(({ blob, ...m }) => ({ ...m, url: URL.createObjectURL(blob) }));
    urls.current = next.map((m) => m.url);
    setList(next);
  };

  useEffect(() => {
    let gone = false;
    readAll().then((all) => { if (!gone) show(all); }, () => {}); // storage blocked: no custom maps
    return () => {
      gone = true;
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  return {
    list,
    async add(file: Blob, name: string, km: number) {
      const id = `custom-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      await run("readwrite", (s) => s.put({ id, name, km, blob: file } satisfies Stored));
      show(await readAll());
      return id;
    },
    async remove(id: string) {
      await run("readwrite", (s) => s.delete(id));
      show(await readAll());
    },
  };
}
