import data from "@/data/quotes.json";
import { t } from "./i18n";
import { readLocal, writeLocal } from "./store";

// The quotes of Motivation. c = what it is about first, k = the topics it also belongs to, l = the lines as they appear, s and u = where it comes from, n = what happened, r = coach (else a player: nobody else is quoted here),
// fan = nobody confirmed it, pic = data/faces.json, v = the moment on YouTube where they say it: video, from, to (s)
export type Quote = { id: string; c: ChapterId; who: string; team: string; g: keyof typeof t.hype.games | ""; r?: "coach"; l: string[]; s: string; u: string; n?: string; fan?: true; pic?: string; k?: TopicId[]; v?: [string, number, number] };
export type ChapterId = keyof typeof t.hype.chapters;
// the sections at the bottom: pick one and only its quotes play. tone = the chapter whose colours it takes
export const topics = [["confidence", "win"], ["discipline", "work"], ["dedication", "hungry"], ["trash", "trash"], ["mind", "mind"], ["pressure", "pressure"], ["team", "team"], ["back", "back"], ["loss", "loss"], ["own", "own"], ["humble", "humble"]] as const;
export type TopicId = (typeof topics)[number][0];
export type Scene = { key: string; tone: ChapterId; topic: TopicId; auto?: true; q?: Quote }; // no quote = the card that opens a topic
export const quotes = data as Quote[];
const EACH = 3;
const has = (q: Quote, id: TopicId) => q.c === id || !!q.k?.includes(id);
const any = <T,>(l: readonly T[]) => l[Math.floor(Math.random() * l.length)];
function shuffle<T>(l: T[]) { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }
// The quotes and title cards this device has shown, also on earlier visits, the latest at the end: a new visit brings the quotes you haven't seen, then the ones from longest ago
const SHOWN = "zxfps.shown.v1";
let list: string[] | null = null; // read when it is needed: Home uses the quotes on the server
const shown = () => (list ??= readLocal<string[]>(SHOWN, []));
export function remember(s: Scene) { const id = s.q?.id ?? s.topic; list = [...shown().filter((x) => x !== id), id]; writeLocal(SHOWN, list); }
// new ones first, and nobody speaks twice in a row
function mixed(l: Quote[], past: Scene[]) {
  const old = said(past), last = old[old.length - 1], trail = [...shown(), ...old.map((q) => q.id)], age = new Map(trail.map((id, i) => [id, i]));
  const rest = shuffle([...l]).sort((a, b) => (age.get(a.id) ?? -1) - (age.get(b.id) ?? -1)), out: Quote[] = [];
  while (rest.length) out.push(...rest.splice(Math.max(0, rest.findIndex((q) => q.who !== (out[out.length - 1] ?? last)?.who)), 1));
  return out;
}
// the light of each topic: colour, haze, how open the music sounds (1 = everything), and the time of day (0 = deep night after a loss, 1 = the sun is up after a win)
export const look: Record<ChapterId, [string, string, number, number]> = {
  loss: ["#6fa0ff", "#0d1c4a", 0.66, 0], own: ["#8fb3d9", "#16263d", 0.74, 0.1], humble: ["#5fd0d6", "#0c3346", 0.8, 0.2], work: ["#f0a37a", "#2b2c52", 0.9, 0.4], pressure: ["#ff5a4d", "#3a1026", 0.86, 0.25], team: ["#ffc46b", "#3b3350", 0.95, 0.6],
  back: ["#ff8a3c", "#4a1f33", 0.98, 0.55], win: ["#ffd27a", "#7a4a3c", 1, 1], hungry: ["#ffb14a", "#4d2b3d", 1, 0.8], trash: ["#d7f23c", "#23330f", 1, 0.35], mind: ["#9fe0c0", "#123339", 0.85, 0.3],
};
// The licence of the photos allows a site that earns money, but the players and teams never agreed to it. Set this to false before ads or a subscription: every quote then stands in front of the sea alone
export const PHOTOS = true;
let made = 0;
const scenes = (topic: TopicId, l: Quote[], card: boolean, auto?: true): Scene[] => {
  const tone = topics.find((x) => x[0] === topic)![1];
  return [...(card ? [undefined] : []), ...l].map((q) => ({ key: `${++made}`, tone, topic, auto, q }));
};
const said = (past: Scene[]) => past.flatMap((s) => s.q ?? []);
// Auto: a topic by chance, 3 of its quotes, then the next topic. The next one is a topic the last quote belongs to as well, so one leads to the other
export function auto(past: Scene[]): Scene[] {
  const last = said(past).pop(), before = topics.map((x) => x[0]).filter((x) => shown().includes(x)).sort((a, b) => shown().indexOf(a) - shown().indexOf(b)); // so a visit doesn't begin with the topics of the last one
  const seen = [...new Set([...before, ...past.map((s) => s.topic)].reverse())].slice(0, 5);
  const free = topics.map((x) => x[0]).filter((x) => !seen.includes(x)), near = free.filter((x) => last && has(last, x)), topic = any(near.length ? near : free);
  const l = mixed(quotes.filter((q) => has(q, topic)), past), voice = l.findIndex((q) => q.v && q.who !== last?.who && !shown().includes(q.id) && !past.some((s) => s.q === q)); // one of the three can be heard
  if (voice >= EACH) l.unshift(...l.splice(voice, 1));
  return scenes(topic, l.slice(0, EACH), true, true);
}
// All quotes of one topic, in another order every time
export function lap(topic: TopicId, past: Scene[], card = false) { return scenes(topic, mixed(quotes.filter((q) => has(q, topic)), past), card); }
export const after = (past: Scene[]) => { const s = past[past.length - 1]; return s.auto ? auto(past) : lap(s.topic, past); };
export const one = (q: Quote): Scene => ({ ...scenes(topics.find((x) => has(q, x[0]))?.[0] ?? "confidence", [q], false, true)[0], tone: q.c }); // a quote the visitor searched for, then Auto goes on

// Beats at which each line comes in (the whole quote is there quickly), and how many bars the scene stays: long enough to read it twice
export function timing(s: Scene, bpm: number) {
  const beat = 60 / bpm;
  if (!s.q) return { lines: [1], bars: beat < 0.36 ? 3 : 2 };
  let at = 1;
  const lines = s.q.l.map((x) => { const here = at; at += Math.max(1, Math.round((x.split(" ").length * 0.1) / beat)); return here; });
  return { lines, bars: Math.max(2, Math.ceil((3.4 + s.q.l.join(" ").split(" ").length * 0.3) / beat / 4)) };
}

export const byId = new Map(quotes.map((q) => [q.id, q]));
const flat = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N} ]/gu, "");
let book: { q: Quote; who: string; text: string[] }[] | undefined; // made with the first search
const makeBook = () => quotes.map((q) => ({ q, who: flat(`${q.who} ${q.team}`), text: flat(`${q.who} ${q.team} ${q.g && `${t.hype.games[q.g]} ${t.hype.gamesAlso[q.g]}`} ${t.hype.chapters[q.c].name} ${t.hype.chapters[q.c].also} ${(q.k ?? []).map((k) => `${t.hype.topics[k].name} ${"also" in t.hype.topics[k] ? t.hype.topics[k].also : ""}`).join(" ")} ${q.l.join(" ")}`).split(" ") }));
export function find(text: string) {
  book ??= makeBook();
  const w = flat(text).split(" ").filter(Boolean);
  return w.length ? book.filter((b) => w.every((x) => b.text.some((y) => y.startsWith(x)))).sort((a, b) => +b.who.includes(w[0]) - +a.who.includes(w[0])).map((b) => b.q) : [];
}
