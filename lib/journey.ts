import data from "@/data/quotes.json";
import { t } from "./i18n";

// Motivation is one long story that goes round: you lose, you own it, you work, you win, you want more.
// c = chapter, k = the topics it also belongs to, l = the lines as they appear, s and u = where it comes from, n = what happened, fan = nobody confirmed it, pic = data/faces.json
export type Quote = { id: string; c: ChapterId; who: string; team: string; g: keyof typeof t.hype.games | ""; l: string[]; s: string; u: string; n?: string; fan?: true; pic?: string; k?: TopicId[] };
export const chapters = ["loss", "own", "humble", "work", "pressure", "team", "back", "win", "hungry"] as const;
export type ChapterId = (typeof chapters)[number];
// the sections at the bottom: pick one and only its quotes play. Six of them are chapters of the story too. tone = the chapter whose colour it takes
export const topics = [["discipline", 3], ["dedication", 8], ["confidence", 7], ["own", 1], ["loss", 0], ["humble", 2], ["pressure", 4], ["team", 5], ["back", 6]] as const;
export type TopicId = (typeof topics)[number][0];
export type Scene = { key: string; c: number; round: number; topic?: TopicId; q?: Quote }; // no quote = the card that opens a chapter or a topic. c = its place in the story, or the tone of the topic
export const quotes = data as Quote[];
const EACH = 3;

// One round is the whole story once, with 3 quotes in each chapter and no name twice. The next round brings other quotes
const rounds = new Map<number, Quote[][]>();
export function round(n: number) {
  let r = rounds.get(n);
  if (r) return r;
  const used = new Set<string>();
  r = chapters.map((c) => {
    const all = quotes.filter((q) => q.c === c), step = Math.floor(all.length / EACH), out: Quote[] = [];
    for (let k = 0; k < EACH; k++) {
      // the list of a chapter goes from heavy to hopeful: pick early, middle and late ones, so every round keeps that order
      const part = all.slice(k * step, k === EACH - 1 ? all.length : (k + 1) * step), from = n % part.length;
      const q = [...part.slice(from), ...part.slice(0, from)].find((x) => !used.has(x.who)) ?? part[from];
      used.add(q.who); out.push(q);
    }
    return out;
  });
  rounds.set(n, r);
  return r;
}
export function chapter(c: number, n: number): Scene[] {
  return [{ key: `${n}-${c}`, c, round: n }, ...round(n)[c].map((q) => ({ key: `${n}-${c}-${q.id}`, c, round: n, q }))];
}
// All quotes of one topic. Every lap starts further on, and nobody speaks twice in a row
export function lap(topic: TopicId, n: number, card = false): Scene[] {
  const c = topics.find((x) => x[0] === topic)![1], all = quotes.filter((q) => q.c === topic || q.k?.includes(topic)), from = (n * 5) % all.length, rest = [...all.slice(from), ...all.slice(0, from)], out: Quote[] = [];
  while (rest.length) out.push(...rest.splice(Math.max(0, rest.findIndex((q) => q.who !== out[out.length - 1]?.who)), 1));
  return [...(card ? [{ key: `${topic}-${n}`, c, round: n, topic }] : []), ...out.map((q) => ({ key: `${topic}-${n}-${q.id}`, c, round: n, topic, q }))];
}
export const after = (s: Scene) => (s.topic ? lap(s.topic, s.round + 1) : s.c === chapters.length - 1 ? chapter(0, s.round + 1) : chapter(s.c + 1, s.round));

// Beats at which each line comes in, and how many bars the scene stays: long enough to read it at an easy pace
export function timing(s: Scene, bpm: number) {
  const beat = 60 / bpm;
  if (!s.q) return { lines: [1], bars: beat < 0.36 ? 3 : 2 };
  let at = 1;
  const lines = s.q.l.map((x) => { const here = at; at += Math.max(2, Math.ceil((x.split(" ").length * 0.27) / beat)); return here; });
  return { lines, bars: Math.max(2, Math.ceil((at + 1.9 / beat) / 4)) };
}

const flat = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9 ]/g, "");
const book = quotes.map((q) => ({ q, who: flat(`${q.who} ${q.team}`), text: flat(`${q.who} ${q.team} ${q.g && `${t.hype.games[q.g]} ${t.hype.gamesAlso[q.g]}`} ${t.hype.chapters[q.c].name} ${t.hype.chapters[q.c].also} ${(q.k ?? []).map((k) => `${t.hype.topics[k].name} ${"also" in t.hype.topics[k] ? t.hype.topics[k].also : ""}`).join(" ")} ${q.l.join(" ")}`).split(" ") }));
export function find(text: string) {
  const w = flat(text).split(" ").filter(Boolean);
  return w.length ? book.filter((b) => w.every((x) => b.text.some((y) => y.startsWith(x)))).sort((a, b) => +b.who.includes(w[0]) - +a.who.includes(w[0])).map((b) => b.q) : [];
}
