// node scripts/check-motivation.mjs : the quotes, pictures, songs and the arithmetic of the mixer
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { matchRate, posAt, timeAt } from "../lib/mixPlan.ts";

const read = (f) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url)));
const has = (f) => existsSync(new URL(`../public/${f}`, import.meta.url));
const quotes = read("quotes"), faces = read("faces"), music = read("music"), h = JSON.parse(readFileSync(new URL("../messages/en.json", import.meta.url))).hype;

assert.equal(new Set(quotes.map((q) => q.id)).size, quotes.length, "two quotes with one id");
for (const q of quotes) {
  assert(q.who && q.l.length && q.s && q.u.startsWith("https://"), `${q.id}: no name, words or source`);
  assert(h.chapters[q.c] && (h.games[q.g] || q.g === ""), `${q.id}: unknown chapter or game`);
  assert(!q.pic || faces[q.pic], `${q.id}: no picture ${q.pic}`);
}
for (const c of Object.keys(h.chapters)) assert(quotes.filter((q) => q.c === c).length >= 9, `${c}: too few quotes for 3 rounds`);
for (const k of Object.keys(h.topics)) if (k !== "story") assert(quotes.filter((q) => q.c === k || q.k?.includes(k)).length >= 15, `${k}: too few quotes`);
for (const q of quotes) for (const k of q.k ?? []) assert(h.topics[k], `${q.id}: unknown topic ${k}`);
for (const [id, f] of Object.entries(faces)) assert((id === "lck" ? has("wall/lck.webp") : has(`faces/${id}.webp`) && has(`faces/s/${id}.webp`) && f.r) && f.by && /^[234]\.0$/.test(f.lic) && f.url.startsWith("https://commons.wikimedia.org/"), `picture ${id}`);
for (const m of music) assert(has(`music/v1/${m.id}.mp3`) && m.a && m.bpm > 60 && m.bars % 4 === 0 && /^[34]\.0$/.test(m.by) && m.p, `song ${m.id}`);

// a deck that starts 5% fast and comes back to its own speed: position and time must undo each other
const run = { t0: 10, off: 0, r0: 1.05, r1: 1, a: 25, b: 40 };
for (const t of [10, 18, 25, 31, 40, 90]) assert(Math.abs(timeAt(run, posAt(run, t)) - t) < 1e-6, `time ${t}`);
assert(Math.abs(posAt(run, 40) - (15 * 1.05 + 15 * 1.025)) < 1e-9);
assert.equal(matchRate(128, 128), 1); assert.equal(matchRate(150, 75), 1); assert.equal(matchRate(100, 128), null);
console.log(`ok: ${quotes.length} quotes, ${new Set(quotes.map((q) => q.who)).size} names, ${Object.keys(faces).length} pictures, ${music.length} songs`);
