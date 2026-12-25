"use client";

// a big library: fetched after the page itself, so first screens open sooner
export const client = () => import("@/lib/supabase/client").then((m) => m.supabase());

// Account copy of the user's boards (drawings, pins, crew, rivals, logos inside them, scale, library).
// Loaded once per visit before the tools open; every change is saved 1.5 s after the last edit.
const rows = new Map<string, unknown>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();
const waiting = new Map<string, unknown>();
let userId: string | null = null;
let loading: Promise<void> | null = null;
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
  })().catch((e) => { loading = null; throw e; })); // the next page tries again
}

export const cloudUser = () => userId;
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
  }
  watchers.forEach((fn) => fn());
}

export function cloudSave(key: string, data: unknown) {
  if (!userId) return;
  rows.set(key, data);
  waiting.set(key, data);
  schedule(key, 1500);
}

export const cloudKeys = (prefix: string) => [...rows.keys()].filter((k) => k.startsWith(prefix));
// Take one entry out of the account. False = it could not be removed.
export async function cloudRemove(key: string) {
  clearTimeout(timers.get(key));
  timers.delete(key);
  waiting.delete(key);
  if (!userId) return false;
  const error = await client().then((sb) => sb.from("boards").delete().eq("user_id", userId).eq("key", key)).then((r) => r.error, (e: Error) => e);
  if (!error) rows.delete(key);
  return !error;
}

// Save anything still waiting now. False = something could not be saved.
export async function cloudFlush() {
  await Promise.all([...waiting.keys()].map(push));
  return !cloudPending();
}

// Give up on unsaved changes (the user chose to log out anyway)
export function cloudDrop() {
  timers.forEach((id) => clearTimeout(id));
  timers.clear();
  waiting.clear();
}
