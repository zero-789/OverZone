"use client";

import { useEffect, useRef, useState } from "react";
import { cloudGet, cloudOn, cloudPending, cloudSave, onNews } from "@/lib/cloud";

// Boards live in memory for the whole visit, so switching Maps <-> Map Feed keeps your work.
// Signed in, each board is also saved to the account (lib/cloud.ts) and comes back on any device.
const kept = new Map<string, unknown>();

// Undo history stays on this device; the account keeps only the current state (much smaller).
type Hist = { past: unknown[]; now: unknown; next: unknown[] };
const isHist = (v: unknown): v is Hist => !!v && typeof v === "object" && "now" in v && "past" in v && "next" in v;
const pack = (v: unknown) => (isHist(v) ? { h: v.now } : { v });
function unpack(c: unknown) {
  if (!c || typeof c !== "object") return undefined;
  if ("h" in c) return { past: [], now: (c as { h: unknown }).h, next: [] };
  return (c as { v: unknown }).v;
}

// changed in another tab or on another device. What was here before stays one Undo away
const merged = (was: unknown, data: unknown) => {
  const now = unpack(data);
  return isHist(was) && isHist(now) ? { past: [...was.past, was.now].slice(-120), now: now.now, next: [] } : now;
};
onNews((key, data) => { if (kept.has(key)) { if (data === undefined) kept.delete(key); else kept.set(key, merged(kept.get(key), data)); } });

// onOutside: the board was changed somewhere else (called with the new value before it is shown)
export function useKept<T>(key: string, init: T, onOutside?: (v: T) => void) {
  const [value, set] = useState<T>(() => {
    if (kept.has(key)) return kept.get(key) as T;
    const fromCloud = unpack(cloudGet(key));
    return fromCloud === undefined ? init : (fromCloud as T);
  });
  const loaded = useRef<{ key: string; value: unknown } | null>(null);
  const tell = useRef(onOutside);
  useEffect(() => { tell.current = onOutside; });
  useEffect(() => onNews((k, data) => {
    if (k !== key || data === undefined) return;
    const next = kept.get(key) as T; // brought up to date by the listener above
    loaded.current = { key, value: next }; // it is saved already
    tell.current?.(next);
    set(next);
  }), [key]);
  useEffect(() => {
    kept.set(key, value);
    // save only real changes, not the value the board just opened with
    if (loaded.current?.key !== key) loaded.current = { key, value };
    else if (loaded.current.value !== value) cloudSave(key, pack(value));
  }, [key, value]);
  return [value, set] as const;
}

// True when leaving would lose something: unsaved account changes, or any work when signed out
export function hasWork() {
  if (cloudOn()) return cloudPending();
  const filled = (v: unknown) => Array.isArray(v) && v.length > 0;
  for (const v of kept.values()) {
    const now = isHist(v) ? v.now : v;
    if (filled(now)) return true;
    // Maps and Feed boards are objects of lists: { items, pins, ... }
    if (isHist(v) && now && typeof now === "object" && Object.values(now).some(filled)) return true;
  }
  return false;
}

// Small helper for data the user chose to keep on this device (crew library, video links)
// these follow the account; window positions and other device settings stay on the device
const SYNCED = ["zxfps.library.v1", "zxfps.overrides.v1", "zxfps.prefs.v1"];

export function readLocal<T>(key: string, fallback: T): T {
  if (SYNCED.includes(key)) {
    const c = unpack(cloudGet(`local:${key}`));
    if (c !== undefined) return c as T;
  }
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
// Logging out on a shared computer: the next person must not get your settings and crew names.
// Only what the account has too is taken away, so nothing is lost
export function forgetLocal() {
  for (const key of SYNCED) if (cloudGet(`local:${key}`) !== undefined) try { window.localStorage.removeItem(key); } catch { /* blocked: nothing was kept */ }
}
export function writeLocal(key: string, value: unknown) {
  if (SYNCED.includes(key)) cloudSave(`local:${key}`, { v: value });
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked: ignore */
  }
}
