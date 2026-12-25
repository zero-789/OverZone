"use client";

import { useEffect, useRef, useState } from "react";
import { readLocal, writeLocal } from "./store";

// Settings of the map tools (grid, layers, colours, filters...). They follow the account, see SYNCED in store.ts.
const KEY = "zxfps.prefs.v1";
const all = () => readLocal<Record<string, unknown>>(KEY, {}) ?? {};
const plain = (v: unknown): v is object => !!v && typeof v === "object" && !Array.isArray(v);

function read<T>(name: string, init: T): T {
  const v = all()[name];
  // a value of another shape (an older version of the site) is ignored; new switches get their default
  if (v === undefined || typeof v !== typeof init || Array.isArray(v) !== Array.isArray(init)) return init;
  return plain(init) && plain(v) ? ({ ...init, ...v } as T) : (v as T);
}

// useState that remembers. keep = false: a plain useState (Home, where nothing is saved)
export function usePref<T>(name: string, init: T, keep = true) {
  const [value, set] = useState<T>(() => (keep ? read(name, init) : init));
  const saved = useRef(value);
  useEffect(() => {
    if (!keep || saved.current === value) return;
    saved.current = value;
    writeLocal(KEY, { ...all(), [name]: value });
  }, [keep, name, value]);
  return [value, set] as const;
}
