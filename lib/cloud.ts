"use client";

// a big library: fetched after the page itself, so first screens open sooner
export const client = () => import("@/lib/supabase/client").then((m) => m.supabase());

// Account copy of the user's boards (drawings, pins, crew, rivals, logos inside them, scale, library).
// Loaded once per visit before the tools open; every change is saved 1.5 s after the last edit.
const rows = new Map<string, unknown>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const waiting = new Map<string, unknown>();
let userId: string | null = null;
let who: { google: boolean; email?: string } = { google: false };
let loading: Promise<void> | null = null;

// The site open in two browser tabs, or on two devices: a change made in the other one arrives here too,
// so no tab goes on with an old board and saves it over the new one.
const tabs = typeof window === "undefined" || typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("overzone-boards");
type News = (key: string, data: unknown) => void;
const readers = new Set<News>();
export function onNews(fn: News) {
  readers.add(fn);
  return () => { readers.delete(fn); };
}
function news(key: string, data: unknown) {
  if (JSON.stringify(rows.get(key)) === JSON.stringify(data)) return;
  if (data === undefined) rows.delete(key); else rows.set(key, data);
  readers.forEach((fn) => fn(key, data));
}
tabs?.addEventListener("message", ({ data: m }: MessageEvent<{ user: string; key: string; data: unknown }>) => {
  if (!userId || m.user !== userId) return;
  clearTimeout(timers.get(m.key)); // the other tab has the newest and saves it
  timers.delete(m.key);
  waiting.delete(m.key);
  remember();
  news(m.key, m.data);
});
// back on this tab after a while: ask the account what another device changed
const AWAY_MS = 20_000;
let away = 0;
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => {
  if (document.hidden) { away = Date.now(); return void cloudFlush(); }
  if (!userId || !away || Date.now() - away < AWAY_MS) return;
  const since = new Date(away - 300_000).toISOString(); // clocks of two devices differ a little
  void client().then((sb) => sb.from("boards").select("key, data").eq("user_id", userId).gt("updated_at", since))
    .then(({ data }) => data?.forEach((r) => { if (!waiting.has(r.key as string)) news(r.key as string, r.data); }), () => {});
});

// What the account does not have yet also waits in this tab's own storage, so a refresh right after drawing loses nothing
const WAIT = "zxfps.waiting.v1";
function remember() {
  try {
    if (waiting.size) sessionStorage.setItem(WAIT, JSON.stringify({ user: userId, at: Date.now(), rows: [...waiting] }));
    else sessionStorage.removeItem(WAIT);
  } catch { try { sessionStorage.removeItem(WAIT); } catch { /* blocked */ } } // full: the browser still asks before leaving
}
// not for every step of a drag: once the hand rests
const fresh = new Set<string>();
let telling: ReturnType<typeof setTimeout> | undefined;
function tell() {
  clearTimeout(telling);
  remember();
  fresh.forEach((key) => { if (waiting.has(key)) tabs?.postMessage({ user: userId, key, data: waiting.get(key) }); });
  fresh.clear();
}
if (typeof window !== "undefined") window.addEventListener("pagehide", () => { if (fresh.size) tell(); });
function recall() {
  try {
    const was = JSON.parse(sessionStorage.getItem(WAIT) ?? "null") as { user: string; at: number; rows: [string, unknown][] } | null;
    // older than that, another device may have gone on
    if (was?.user === userId && Date.now() - was.at < 120_000) was.rows.forEach(([key, data]) => cloudSave(key, data));
    else sessionStorage.removeItem(WAIT);
  } catch { /* nothing to bring back */ }
}
export let loadError = ""; // shown on screen so a setup problem is easy to report

export function loadCloud() {
  return (loading ??= (async () => {
    const sb = await client();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { loading = null; return; } // someone may log in later in this visit
    const { data, error } = await sb.from("boards").select("key, data").eq("user_id", user.id);
    if (error) {
      loadError = error.code; // the full text would show strangers how the database is built
      console.warn("couldn't load saved boards:", error.message);
      throw error;
    }
    for (const r of data ?? []) rows.set(r.key as string, r.data);
    // saving is switched on only after a good load, so a failed load can never overwrite saved work
    userId = user.id;
    who = { google: [user.app_metadata.provider, ...(user.app_metadata.providers ?? [])].includes("google"), email: user.email };
    recall();
  })().catch((e) => { loading = null; throw e; })); // the next page tries again
}

export const cloudUser = () => userId;
export const cloudWho = () => who; // google: they can log in with Google, so their own Drive is there
export const cloudOn = () => userId !== null;
export const cloudGet = (key: string) => rows.get(key);
// "waiting" keeps a change until the account has it, so a failed save is never forgotten
// (settings alone are not work: switching the grid must not bring up "leave this page?")
export const cloudPending = () => [...waiting.keys()].some((k) => k !== "local:zxfps.prefs.v1");

// Boards whose last save failed: SaveNotice shows a message while there are any
const failed = new Set<string>();
const watchers = new Set<() => void>();
export const saveFailed = () => failed.size > 0;
export function watchSaves(fn: () => void) {
  watchers.add(fn);
  return () => { watchers.delete(fn); };
}

const RETRY_MS = 10_000; // ponytail: fixed delay, add backoff if the database gets busy

function schedule(key: string, ms: number) {
  clearTimeout(timers.get(key));
  timers.set(key, setTimeout(() => void push(key), ms));
}

async function push(key: string) {
  clearTimeout(timers.get(key));
  timers.delete(key);
  const data = waiting.get(key);
  const error = await client()
    .then((sb) => sb.from("boards").upsert({ user_id: userId, key, data, updated_at: new Date().toISOString() }))
    .then((r) => r.error, (e: Error) => e);
  if (error) {
    console.warn("save failed", key, error.message);
    failed.add(key);
    // a newer edit may already have its own save planned
    if (waiting.has(key) && !timers.has(key)) schedule(key, RETRY_MS);
  } else {
    failed.delete(key);
    if (waiting.get(key) === data) waiting.delete(key); // else a newer edit is still to be saved
    remember();
  }
  watchers.forEach((fn) => fn());
}

export function cloudSave(key: string, data: unknown) {
  if (!userId) return;
  rows.set(key, data);
  waiting.set(key, data);
  fresh.add(key);
  clearTimeout(telling);
  telling = setTimeout(tell, 250);
  schedule(key, 1500);
}

export const cloudKeys = (prefix: string) => [...rows.keys()].filter((k) => k.startsWith(prefix));
// Take one entry out of the account. False = it could not be removed.
export async function cloudRemove(key: string) {
  clearTimeout(timers.get(key));
  timers.delete(key);
  waiting.delete(key);
  remember();
  if (!userId) return false;
  const error = await client().then((sb) => sb.from("boards").delete().eq("user_id", userId).eq("key", key)).then((r) => r.error, (e: Error) => e);
  if (!error) { rows.delete(key); tabs?.postMessage({ user: userId, key }); }
  return !error;
}

// Save anything still waiting now. False = something could not be saved.
export async function cloudFlush() {
  if (fresh.size) tell(); // once saved it no longer waits, and the other tabs would never hear of it
  await Promise.all([...waiting.keys()].map(push));
  return !cloudPending();
}

// Give up on unsaved changes (the user chose to log out anyway)
export function cloudDrop() {
  timers.forEach((id) => clearTimeout(id));
  timers.clear();
  waiting.clear();
  remember();
}
