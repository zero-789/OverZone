// node scripts/check-motivation.mjs : the quotes, pictures, songs and the arithmetic of the mixer
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { embed } from "../lib/embeds.ts";
import { matchRate, posAt, timeAt } from "../lib/mixPlan.ts";

const read = (f) => JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url)));
const has = (f) => existsSync(new URL(`../public/${f}`, import.meta.url));
const quotes = read("quotes"), faces = read("faces"), music = read("music"), h = JSON.parse(readFileSync(new URL("../messages/en.json", import.meta.url))).hype;

assert.equal(new Set(quotes.map((q) => q.id)).size, quotes.length, "two quotes with one id");
for (const q of quotes) {
  assert(q.who && q.l.length && q.s && q.u.startsWith("https://"), `${q.id}: no name, words or source`);
  assert(h.chapters[q.c] && (h.games[q.g] || q.g === ""), `${q.id}: unknown chapter or game`);
  assert(!q.v || (/^[\w-]{11}$/.test(q.v[0]) && q.u.includes(q.v[0]) && q.v[2] - q.v[1] > 3 && q.v[2] - q.v[1] < 40), `${q.id}: clip`);
  assert(!q.r || q.r === "coach", `${q.id}: only players and coaches`);
  assert(!q.pic || faces[q.pic], `${q.id}: no picture ${q.pic}`);
}
for (const k of Object.keys(h.topics)) if (k !== "auto") assert(quotes.filter((q) => q.c === k || q.k?.includes(k)).length >= 15, `${k}: too few quotes`);
for (const q of quotes) {
  for (const k of q.k ?? []) assert(h.topics[k] && k !== q.c, `${q.id}: unknown or double topic ${k}`);
  assert(h.topics[q.c] || q.k?.length, `${q.id}: in no section, so it never plays`);
}
for (const [id, f] of Object.entries(faces)) assert(has(`faces/${id}.webp`) && has(`faces/s/${id}.webp`) && f.r && f.by && /^[234]\.0$/.test(f.lic) && f.url.startsWith("https://commons.wikimedia.org/"), `picture ${id}`);
for (const m of music) assert(has(`music/v1/${m.id}.mp3`) && m.a && m.bpm > 60 && m.bars % 4 === 0 && /^[34]\.0$/.test(m.by) && m.p && Array.isArray(m.st), `song ${m.id}`);

// the section on Home and its pictures
const show = readFileSync(new URL("../components/HypeShow.tsx", import.meta.url), "utf8").matchAll(/\["(\w+)", "([\w-]+-\d+)"\]/g);
let n = 0; for (const [, topic, id] of show) { n++; assert(quotes.find((q) => q.id === id)?.pic && has(`hype/${topic}.webp`), `Home: ${id}`); }
assert.equal(n, 5);

// a deck that starts 5% fast and comes back to its own speed: position and time must undo each other
const run = { t0: 10, off: 0, r0: 1.05, r1: 1, a: 25, b: 40 };
for (const t of [10, 18, 25, 31, 40, 90]) assert(Math.abs(timeAt(run, posAt(run, t)) - t) < 1e-6, `time ${t}`);
assert(Math.abs(posAt(run, 40) - (15 * 1.05 + 15 * 1.025)) < 1e-9);
assert.equal(matchRate(128, 128), 1); assert.equal(matchRate(150, 75), 1); assert.equal(matchRate(100, 128), null);
// playlist links: only the three services, and only addresses we built ourselves
const id = "37i9dQZF1DXcBWIGoYBM5M", src = (x) => embed(x)?.src;
assert.equal(src(`https://open.spotify.com/intl-de/playlist/${id}?si=x`), `https://open.spotify.com/embed/playlist/${id}?theme=0`);
assert.equal(src(`spotify:album:${id}`), `https://open.spotify.com/embed/album/${id}?theme=0`);
assert.equal(src("music.apple.com/us/album/some-name/1440857781?i=1440857786"), "https://embed.music.apple.com/us/album/1440857781?i=1440857786&theme=dark");
assert.equal(src("https://music.apple.com/bd/playlist/x/pl.f4d106fed2bd41149aaacabb233eb5eb"), "https://embed.music.apple.com/bd/playlist/pl.f4d106fed2bd41149aaacabb233eb5eb?theme=dark");
assert.deepEqual([embed("https://youtu.be/dQw4w9WgXcQ?t=3").id, embed("https://music.youtube.com/playlist?list=PLabcdefghijkl").list, embed("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=RDabcdefghijkl").id], ["dQw4w9WgXcQ", "PLabcdefghijkl", "dQw4w9WgXcQ"]);
for (const bad of ["", "hello", "javascript:alert(1)", "https://evil.com/open.spotify.com/playlist/" + id, "https://open.spotify.com.evil.com/playlist/" + id, "https://open.spotify.com/playlist/short", "https://soundcloud.com/a/b", "https://www.youtube.com/playlist?list=WL"]) assert.equal(embed(bad), null, bad);
console.log(`ok: ${quotes.length} quotes, ${new Set(quotes.map((q) => q.who)).size} names, ${Object.keys(faces).length} pictures, ${music.length} songs`);
