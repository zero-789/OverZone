import { useSyncExternalStore } from "react";
import data from "@/data/music.json";
import { ofMood } from "./audius";
import { matchRate, posAt, rateAt, timeAt, type Run } from "./mixPlan";
import { arm, deskOf } from "./sound";
import { readLocal, writeLocal } from "./store";

// The music of Motivation: a DJ mixer with two decks that never leaves a gap. It lives outside React. It is silent until the visitor turns it on (play: it starts softly and grows), and stops when they leave (pause(true)).
// Songs of nearly the same tempo are blended over 8 bars with both on the same beat, and the basses swap in the middle.
// Songs that don't fit (another style or tempo) get a break: the old one thins out into an echo, the new one lands on the beat.
export type Mood = "game" | "road" | "rest" | "mine" | "net"; // net = a list the visitor made with the search or a style; in music.json: a song that stands only in its styles
export type Track = { id: string; set: Mood; t: string; a?: string; bpm?: number; bars?: number; by?: string; p?: string; st?: string[]; file?: Blob; url?: string; link?: string; bad?: boolean; sure?: boolean }; // url, link, bad, sure = a song of Audius: its sound, its page, rude words, an artist they verified
type Deck = Run & { tr: Track; up: number; len: number; due: number; src: AudioBufferSourceNode; low: BiquadFilterNode; high: BiquadFilterNode; send: GainNode; gain: GainNode };
type State = { on: boolean; blocked: boolean; mood: Mood; now: Track | null; next: Track | null; into: Track | null };

export const tracks = data as Track[];
let state: State = { on: false, blocked: false, mood: "game", now: null, next: null, into: null };
const first = state, subs = new Set<() => void>();
const watch = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useMix = () => useSyncExternalStore(watch, () => state, () => first);
function set(p: Partial<State>) {
  state = { ...state, ...p };
  subs.forEach((f) => f());
}

let ctx: AudioContext | null = null, bus: GainNode, tone: BiquadFilterNode, hush: BiquadFilterNode, up: GainNode, vol: GainNode, echo: DelayNode, ear: AnalyserNode;
let cur: Deck | null = null, ready: { tr: Track; buf: AudioBuffer } | null = null;
let own: Track[] = [], net: Track[] = [], at = -1, exact = false, asked = 0, hurry = false, loading = false, swapAt = 0, coming: Deck | null = null, timer = 0, volume = 1, open = 1;
let rising = true, riseAt = 0; // the music comes in slowly, nobody gets a fright: still to do, and when it began (time of the mixer)
const RISE = 10; // s until the music is whole
// the songs of earlier visits on this device, the last one at the end: a new visit goes on after them
const HEARD = "zxfps.heard.v1", heard = readLocal<string[]>(HEARD, []);
function hearing(id: string) { heard.splice(0, heard.length, ...heard.filter((x) => x !== id).slice(-300), id); writeLocal(HEARD, heard); }
const lastIn = (l: Track[]) => { const id = heard.findLast((x) => l.some((y) => y.id === x)); return l.findIndex((x) => x.id === id); }; // -1 = none of them

const list = (m: Mood) => (m === "mine" ? own : m === "net" ? net : [...tracks.filter((x) => x.set === m), ...(extra[m] ?? [])]);
// The list never ends: when few new songs are left in it, the next page of Audius comes in behind them, also with the songs window closed
export type Pages = (page: number, signal: AbortSignal) => Promise<{ songs: Track[]; more: boolean }>;
const extra: Partial<Record<Mood, Track[]>> = {}, turned: Partial<Record<Mood, number>> = {}; // songs of Audius behind our own, and the next page of each list
let pages: Pages | null = null, filling: AbortController | null = null; // pages = where the list "net" gets more
const FEW = 5;
// the song after place i: the first one this device hasn't heard, else simply the next
function follow(l: Track[], i: number) {
  for (let n = 1; n < l.length; n++) { const k = (i + n) % l.length; if (!heard.includes(l[k].id)) return k; }
  return (i + 1) % l.length;
}
async function refill() {
  const m = state.mood, from: Pages | null = m === "net" ? pages : m === "mine" ? null : (n, s) => ofMood(m, n, s);
  const fresh = () => list(m).filter((x) => !heard.includes(x.id)).length;
  if (!from || filling || fresh() > FEW) return;
  const c = filling = new AbortController();
  try {
    for (let n = 0; n < 8 && fresh() <= FEW; n++) { // a page can hold only songs we have already
      const page = turned[m] ?? 0, got = await from(page, c.signal);
      if (c.signal.aborted) return;
      const l = list(m), more = got.songs.filter((x) => !l.some((y) => y.id === x.id));
      if (m === "net") net = [...net, ...more]; else extra[m] = [...(extra[m] ?? []), ...more];
      turned[m] = got.more ? page + 1 : 0;
      if (!got.more) break;
    }
  } catch { /* no line: it asks again with the next song */ } finally { if (filling === c) filling = null; }
  if (c.signal.aborted || state.mood !== m || hurry || !cur || !state.next || !heard.includes(state.next.id) || !fresh()) return;
  at = list(m).findIndex((x) => x.id === (coming ?? cur)!.tr.id); // an old song was up next: a new one takes its place
  void prepare();
}
function stopFill() { filling?.abort(); filling = null; }
const bar = (d: Deck) => 240 / d.tr.bpm!; // seconds of the song
const hz = (x: number) => 300 * (20000 / 300) ** x;

function build() {
  if (ctx) return ctx;
  const c = ctx = deskOf(), g = (v = 1) => { const n = c.createGain(); n.gain.value = v; return n; };
  bus = g(); up = g(); vol = g(0);
  hush = c.createBiquadFilter(); hush.type = "lowpass"; hush.Q.value = 0.4; hush.frequency.value = 20000;
  tone = c.createBiquadFilter(); tone.type = "lowpass"; tone.Q.value = 0.4; tone.frequency.value = hz(open);
  ear = c.createAnalyser(); ear.fftSize = 512; ear.smoothingTimeConstant = 0.72;
  echo = c.createDelay(1.5); const back = g(0.5);
  echo.connect(back).connect(echo); echo.connect(bus);
  const limit = c.createDynamicsCompressor(); limit.threshold.value = -4; limit.ratio.value = 12; limit.attack.value = 0.003; limit.release.value = 0.15;
  bus.connect(tone).connect(hush).connect(up).connect(vol).connect(limit).connect(c.destination);
  bus.connect(ear);
  return c;
}
// Songs from elsewhere come in every loudness: bring them to the level of ours
function level(buf: AudioBuffer) {
  let sum = 0, n = 0;
  for (let c = 0; c < Math.min(2, buf.numberOfChannels); c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i += 97) { sum += d[i] * d[i]; if (!c) n++; } }
  return Math.min(1.8, 10 ** ((-11 - 10 * Math.log10((sum * (buf.numberOfChannels > 1 ? 1 : 2)) / n + 1e-9)) / 20));
}
let fetching: AbortController | null = null; // a song nobody waits for any more stops loading
async function sound(tr: Track) {
  fetching?.abort(); const { signal } = fetching = new AbortController();
  const bytes = tr.file ? await tr.file.arrayBuffer() : await fetch(tr.url ?? `/music/v1/${tr.id}.mp3`, { signal }).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); });
  return build().decodeAudioData(bytes);
}
function deck(tr: Track, buf: AudioBuffer, t0: number, r0 = 1, a = t0, b = t0): Deck {
  const c = ctx!, src = c.createBufferSource(), low = c.createBiquadFilter(), high = c.createBiquadFilter(), gain = c.createGain(), send = c.createGain();
  low.type = "lowshelf"; low.frequency.value = 180; high.type = "highpass"; high.frequency.value = 10; high.Q.value = 0.6; send.gain.value = 0;
  // whole bars, so it can go round without a bump when the next song is late
  const len = tr.bpm ? tr.bars! * (240 / tr.bpm) : buf.duration;
  src.buffer = buf; src.loop = true; src.loopEnd = Math.min(len, buf.duration);
  src.playbackRate.setValueAtTime(r0, t0);
  if (b > a) { src.playbackRate.setValueAtTime(r0, a); src.playbackRate.linearRampToValueAtTime(1, b); }
  const trim = c.createGain(); trim.gain.value = tr.bpm ? 1 : level(buf);
  src.connect(trim).connect(low).connect(high).connect(gain).connect(bus); high.connect(send).connect(echo);
  src.start(t0);
  src.onended = () => { gain.disconnect(); send.disconnect(); };
  return { tr, up: 0, len, due: len, src, low, high, gain, send, t0, off: 0, r0, r1: 1, a, b };
}

// the next song: the one after this in the list. A new mood starts with a song whose tempo fits what is playing
function choose() {
  const l = list(state.mood), playing = cur?.tr;
  if (!l.length) return null;
  if (exact) { exact = false; at = (at + 1) % l.length; } else if (at < 0) {
    const last = lastIn(l), old = heard.slice(-l.length / 2), fits = playing?.bpm ? l.map((x, i) => ({ i, fit: !old.includes(x.id) && x.bpm ? matchRate(playing.bpm!, x.bpm) : null })).filter((x) => x.fit) : [];
    at = fits.length ? fits[Math.floor(Math.random() * fits.length)].i : last < 0 ? Math.floor(Math.random() * l.length) : follow(l, last);
  } else at = follow(l, at);
  return l[at];
}
async function prepare(tries = 0) {
  const mine = ++asked, tr = choose();
  ready = null; loading = !!tr;
  set({ next: tr });
  if (!tr) return;
  if (state.on) void refill();
  const buf = await sound(tr).catch(() => null);
  if (mine !== asked) return;
  if (!buf) { setTimeout(() => { if (mine === asked) void prepare(tries + 1); }, Math.min(20, 1.5 * (tries + 1)) * 1000); return; } // no line: this song goes round until the next one is there
  ready = { tr, buf }; loading = false;
  if (cur) tick(); else if (state.on) begin(); // still silent: it waits for the visitor
}
function begin() {
  cur = deck(ready!.tr, ready!.buf, ctx!.currentTime + 0.05);
  lift();
  hearing(cur.tr.id);
  set({ now: cur.tr });
  void prepare();
}

// Far away and quiet at first, then it opens up and comes closer: never full sound at once
function lift() {
  if (!rising || !cur || ctx!.state !== "running") return;
  const T = riseAt = Math.max(ctx!.currentTime + 0.05, cur.t0), f = hush.frequency, v = up.gain;
  rising = false;
  f.cancelScheduledValues(0); f.setValueAtTime(500, T); f.exponentialRampToValueAtTime(20000, T + RISE);
  v.cancelScheduledValues(0); v.setValueAtTime(0, 0); v.setValueAtTime(0.06, T); v.exponentialRampToValueAtTime(0.45, T + RISE * 0.5); v.linearRampToValueAtTime(1, T + RISE);
}
const quiet = (d: Deck) => d.tr.set === "rest" || !d.tr.bpm;
function tick() {
  if (!ctx || !cur || !state.on) return;
  const t = ctx.currentTime;
  if (coming) {
    if (t < swapAt) return;
    cur = coming; coming = null;
    hearing(cur.tr.id);
    set({ now: cur.tr, into: null });
    if (!ready && !loading) void prepare(); // else the visitor picked a song during the blend: that one is next
    return;
  }
  if (!ready) return;
  const a = cur, b = ready.tr, whole = a.due, speed = a.tr.bpm ? a.tr.bpm * a.r1 : 0;
  const rate = speed && b.bpm ? matchRate(speed, b.bpm) : null, L = a.tr.bpm ? bar(a) : 0;
  if (hurry) { // somebody asked for it: from the very next beat, in one bar
    const T = L ? timeAt(a, Math.ceil(posAt(a, t + 0.06) / (L / 4)) * (L / 4)) : t + 0.06;
    if (rate) blend(a, T, 1); else fade(a, T, L ? L / rateAt(a, t) : 1.2);
    swapAt = Math.min(swapAt, T + 0.6);
  } else if (L && b.bpm) {
    const soft = quiet(a) || b.set === "rest", T = timeAt(a, whole - (rate ? 8 * L : 0)); // so that it is over at the end of the song
    if (T < t + (rate ? 0.05 : 2 * L)) { a.due += 8 * L; return; } // the next one came too late: go round for 8 more bars
    if (T > t + 9) return;
    if (rate) blend(a, T, 8); else if (soft) fade(a, T, 2 * L); else cut(a, T, 2 * L);
  } else {
    const T = timeAt(a, Math.max(0, whole - 6));
    if (T < t + 0.05) { a.due += a.len; return; }
    if (T > t + 9) return;
    fade(a, T, 5);
  }
  hurry = false; ready = null;
  set({ into: b });
  void prepare(); // the one after it, so that a second press has a song ready too
}
const curve = (up: boolean) => Float32Array.from({ length: 32 }, (_, i) => (up ? Math.sin : Math.cos)((i / 31) * (Math.PI / 2)));
function steady(d: Deck, T: number) { // no more tempo changes from T on
  if (d.b <= T) return;
  const r = rateAt(d, T), p = d.src.playbackRate, from = Math.max(ctx!.currentTime, d.a);
  const speed = rateAt(d, from);
  p.cancelScheduledValues(ctx!.currentTime);
  p.setValueAtTime(speed, from);
  if (T > from) p.linearRampToValueAtTime(r, T);
  if (T <= d.a) d.a = T;
  d.b = T;
  d.r1 = r;
}
function leave(a: Deck, T: number, D: number) { // fade out. A song that is still coming in (quick presses) goes down from where it is: two curves at once are an error
  const g = a.gain.gain;
  if (T >= a.up) return g.setValueCurveAtTime(curve(false), T, D);
  if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(T); else g.cancelScheduledValues(T); // Firefox lacks the first
  g.setTargetAtTime(0, T, D / 4);
}
function blend(a: Deck, T: number, bars: number) {
  steady(a, T);
  const bpm = a.tr.bpm! * a.r1, beat = 60 / bpm, D = bars * 4 * beat, mid = T + D / 2, r = matchRate(bpm, ready!.tr.bpm!) ?? 1;
  const b = coming = deck(ready!.tr, ready!.buf, T, r, T + D, T + D + 32 * beat);
  b.gain.gain.setValueCurveAtTime(curve(true), T, D / 2); b.up = mid;
  b.low.gain.setValueAtTime(-28, T); b.low.gain.setValueAtTime(-28, mid - beat); b.low.gain.linearRampToValueAtTime(0, mid);
  a.low.gain.setValueAtTime(0, mid - beat); a.low.gain.linearRampToValueAtTime(-28, mid);
  a.high.frequency.setValueAtTime(10, mid); a.high.frequency.exponentialRampToValueAtTime(500, T + D);
  leave(a, mid, D / 2);
  a.src.stop(T + D + 0.1);
  swapAt = mid;
}
function fade(a: Deck, T: number, D: number) {
  steady(a, T);
  const b = coming = deck(ready!.tr, ready!.buf, T);
  b.gain.gain.setValueCurveAtTime(curve(true), T, D); b.up = T + D;
  leave(a, T, D);
  a.src.stop(T + D + 0.1);
  swapAt = T + D / 2;
}
function cut(a: Deck, T: number, D: number) {
  const c = ctx!, from = Math.max(c.currentTime, T - D), beat = 60 / (a.tr.bpm! * rateAt(a, from));
  steady(a, from);
  echo.delayTime.setValueAtTime(Math.min(1.4, beat * 0.75), from);
  a.high.frequency.setValueAtTime(10, from); a.high.frequency.exponentialRampToValueAtTime(1800, T);
  a.send.gain.setValueAtTime(0, from); a.send.gain.linearRampToValueAtTime(0.75, T);
  a.gain.gain.setValueAtTime(1, T - 0.02); a.gain.gain.linearRampToValueAtTime(0, T);
  a.src.stop(T + 0.02);
  // wind that rises into the new song, and a soft hit where it lands
  const n = c.createBufferSource(), nb = c.createBuffer(1, Math.ceil((T - from) * c.sampleRate), c.sampleRate), ch = nb.getChannelData(0);
  for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
  const f = c.createBiquadFilter(), ng = c.createGain(); f.type = "bandpass"; f.Q.value = 1.2;
  f.frequency.setValueAtTime(400, from); f.frequency.exponentialRampToValueAtTime(7000, T);
  ng.gain.setValueAtTime(0.0001, from); ng.gain.exponentialRampToValueAtTime(0.16, T);
  n.buffer = nb; n.connect(f).connect(ng).connect(bus); n.start(from);
  const o = c.createOscillator(), og = c.createGain();
  o.frequency.setValueAtTime(75, T); o.frequency.exponentialRampToValueAtTime(34, T + 0.5);
  og.gain.setValueAtTime(0.5, T); og.gain.exponentialRampToValueAtTime(0.001, T + 0.8);
  o.connect(og).connect(bus); o.start(T); o.stop(T + 0.85);
  coming = deck(ready!.tr, ready!.buf, T);
  swapAt = T;
}

const GESTURE = ["pointerup", "keydown", "touchend"] as const;
function wake() { if (state.blocked) play(); }
// gets the first song ready without a sound, so that it is there at once when the visitor turns it on
export function warm() {
  const c = build();
  void c.suspend();
  if (!cur && !ready && !state.next) void prepare();
}
export function play() {
  const c = build();
  if (rising) { up.gain.cancelScheduledValues(0); up.gain.setValueAtTime(0, c.currentTime); }
  if (state.mood === "mine" && !own.length) return;
  if (!cur && !ready && !state.next) void prepare(); // gets the first song ready even while the browser still wants a tap
  arm();
  const go = () => {
    GESTURE.forEach((e) => window.removeEventListener(e, wake, true));
    vol.gain.cancelScheduledValues(0); vol.gain.setTargetAtTime(volume, c.currentTime, 0.3);
    clearInterval(timer); timer = window.setInterval(tick, 200);
    set({ on: true, blocked: false });
    if (!cur && ready) begin(); else lift();
  };
  if (c.state === "running") return go();
  GESTURE.forEach((e) => window.addEventListener(e, wake, true));
  setTimeout(() => { if (c.state === "running") go(); else set({ blocked: true }); }, 250);
  c.resume().then(() => { if (!state.on) go(); }, () => {});
}
let sleep = 0;
export function pause(away = false) { // away = you leave the page: a short fade, not a cut
  if (!ctx) return;
  clearInterval(timer); clearTimeout(sleep);
  GESTURE.forEach((e) => window.removeEventListener(e, wake, true));
  vol.gain.cancelScheduledValues(0); vol.gain.setTargetAtTime(0, ctx.currentTime, away ? 0.18 : 0.05);
  if (away) rising = true;
  set({ on: false, blocked: false });
  sleep = window.setTimeout(() => { if (!state.on) void ctx!.suspend(); }, away ? 900 : 250); // everything stands still and goes on from the same beat
}
// ends or takes back the change that is under way, so that the next wish can start now
function free() {
  if (!ctx || !cur || !coming) return;
  const t = ctx.currentTime, early = t < coming.t0, [stay, off] = early ? [cur, coming] : [coming, cur];
  for (const [p, v] of [[stay.gain.gain, 1], [stay.low.gain, 0], [stay.high.frequency, 10], [stay.send.gain, 0], [off.gain.gain, 0]] as const) { const now = p.value; p.cancelScheduledValues(0); p.setValueAtTime(now, t); p.setTargetAtTime(v, t, 0.06); }
  off.src.stop(t + 0.4);
  if (early) stay.src.onended = null;
  stay.up = 0; cur = stay; coming = null;
  if (!early) hearing(cur.tr.id);
  set({ now: cur.tr, into: null });
}
// the next song (1) or the one before (-1). Quick presses all count: each one goes on from the last wish
export function step(by: 1 | -1) {
  if (!state.on) play();
  const l = list(state.mood), from = hurry ? state.next : (coming ?? cur)?.tr;
  if (!cur || !from || !l.length) return;
  const i = l.findIndex((x) => x.id === from.id), n = by > 0 ? follow(l, i) : (Math.max(i, 0) - 1 + l.length) % l.length, there = state.next?.id === l[n].id;
  free(); hurry = true;
  if (there && ready) return tick();
  if (there && loading) return;
  at = (n - 1 + l.length) % l.length; exact = true;
  void prepare();
}
export function setMood(m: Mood) {
  if (m === state.mood && cur) return;
  at = -1; exact = false; ready = null; free(); stopFill();
  set({ mood: m });
  if (ctx && (cur || state.next)) { hurry = !!cur; void prepare(); }
}
export function playTrack(tr: Track, from?: Track[], more?: Pages) { // one song the visitor picked, and the list it stands in: that goes on after it
  const mood = from ? "net" : tr.set;
  stopFill();
  if (from) { net = from; pages = more ?? null; turned.net = 0; }
  at = list(mood).findIndex((x) => x.id === tr.id) - 1;
  if (at < 0) at = list(mood).length - 1;
  exact = true;
  ready = null; free(); hurry = !!cur;
  set({ mood }); build(); void prepare(); play();
}
// more of the same list came in, or the style of the last visit: nothing stops, it goes on from there after this song
export function setNet(l: Track[], start?: Pages) {
  if (!start) { net = [...l, ...net.filter((x) => !l.some((y) => y.id === x.id))]; return; } // what came in by itself stays
  if (l.length && state.mood !== "net") {
    stopFill(); net = l; pages = start; turned.net = 0; exact = false; at = (lastIn(l) + l.length) % l.length; set({ mood: "net" }); if (cur) { ready = null; void prepare(); }
  }
}
export function setOwn(l: Track[]) { own = l; at = state.mood === "mine" ? -1 : at; if (!l.length && state.mood === "mine") setMood("game"); }
export function setVolume(v: number) { volume = v; if (ctx && state.on) { vol.gain.cancelScheduledValues(0); vol.gain.setTargetAtTime(v, ctx.currentTime, 0.015); } } // at once: it is also the mute button
// 0 = far away behind a wall, 1 = full sound. The journey opens it from the loss to the win
export function setOpen(x: number) { open = x; if (ctx) tone.frequency.setTargetAtTime(hz(x), ctx.currentTime, 0.7); }

// for the picture: which beat it is (counts up, whole number = on the beat, every 4th starts a bar), and how loud each tone is
export function beatNow() {
  if (!ctx || !cur?.tr.bpm || !state.on || ctx.state !== "running" || rising || ctx.currentTime < Math.max(cur.t0, riseAt)) return null;
  return (posAt(cur, ctx.currentTime - (ctx.outputLatency || 0)) * cur.tr.bpm) / 60;
}
export const speedNow = () => (cur?.tr.bpm ? cur.tr.bpm : 120);
export function hear(into: Uint8Array<ArrayBuffer>) {
  if (!ctx || !state.on || rising || ctx.currentTime < riseAt) return false;
  ear.getByteFrequencyData(into);
  const near = 0.45 + 0.55 * Math.min(1, (ctx.currentTime - riseAt) / RISE); // the picture grows with the music
  if (near < 1) for (let i = 0; i < into.length; i++) into[i] *= near;
  return true;
}

if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => { if (!document.hidden && state.on && ctx && ctx.state !== "running") arm(); }); // after a phone call
