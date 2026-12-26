import data from "@/data/quotes.json";
import { t } from "./i18n";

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
// nobody speaks twice in a row
function mixed(l: Quote[], last?: Quote) {
  const rest = shuffle([...l]), out: Quote[] = [];
  while (rest.length) out.push(...rest.splice(Math.max(0, rest.findIndex((q) => q.who !== (out[out.length - 1] ?? last)?.who)), 1));
  return out;
}
let made = 0;
const scenes = (topic: TopicId, l: Quote[], card: boolean, auto?: true): Scene[] => {
  const tone = topics.find((x) => x[0] === topic)![1];
  return [...(card ? [undefined] : []), ...l].map((q) => ({ key: `${++made}`, tone, topic, auto, q }));
};
const said = (past: Scene[]) => past.flatMap((s) => s.q ?? []);
// Auto: a topic by chance, 3 of its quotes, then the next topic. The next one is a topic the last quote belongs to as well, so one leads to the other
export function auto(past: Scene[]): Scene[] {
  const old = said(past), last = old[old.length - 1], used = new Set(old.slice(-70)), seen = [...new Set(past.map((s) => s.topic).reverse())].slice(0, 5);
  const free = topics.map((x) => x[0]).filter((x) => !seen.includes(x)), near = free.filter((x) => last && has(last, x)), topic = any(near.length ? near : free);
  const all = quotes.filter((q) => has(q, topic)), fresh = all.filter((q) => !used.has(q));
  const l = mixed(fresh.length >= EACH ? fresh : all, last), voice = l.findIndex((q) => q.v && q.who !== last?.who); // one of the three can be heard
  if (voice >= EACH) l.unshift(...l.splice(voice, 1));
  return scenes(topic, l.slice(0, EACH), true, true);
}
// All quotes of one topic, in another order every time
export function lap(topic: TopicId, past: Scene[], card = false) { return scenes(topic, mixed(quotes.filter((q) => has(q, topic)), said(past).pop()), card); }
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
const flat = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]/g, "");
const book = quotes.map((q) => ({ q, who: flat(`${q.who} ${q.team}`), text: flat(`${q.who} ${q.team} ${q.g && `${t.hype.games[q.g]} ${t.hype.gamesAlso[q.g]}`} ${t.hype.chapters[q.c].name} ${t.hype.chapters[q.c].also} ${(q.k ?? []).map((k) => `${t.hype.topics[k].name} ${"also" in t.hype.topics[k] ? t.hype.topics[k].also : ""}`).join(" ")} ${q.l.join(" ")}`).split(" ") }));
export function find(text: string) {
  const w = flat(text).split(" ").filter(Boolean);
  return w.length ? book.filter((b) => w.every((x) => b.text.some((y) => y.startsWith(x)))).sort((a, b) => +b.who.includes(w[0]) - +a.who.includes(w[0])).map((b) => b.q) : [];
}
