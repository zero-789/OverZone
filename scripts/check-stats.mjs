// node scripts/check-stats.mjs : reads the example card and checks the sums and names of the Stats page (no browser)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crc32 } from "node:zlib";
import sharp from "sharp";
import ts from "typescript";

const root = new URL("../", import.meta.url);
const load = (file, deps = {}) => {
  const js = ts.transpileModule(readFileSync(new URL(`lib/${file}.ts`, root), "utf8"), { compilerOptions: { module: "commonjs", target: "es2022", esModuleInterop: true } }).outputText;
  const m = { exports: {} };
  new Function("module", "exports", "require", js)(m, m.exports, (n) => deps[n] ?? {});
  return m.exports;
};
const r = load("readCard", { "@/data/digits.json": { __esModule: true, default: JSON.parse(readFileSync(new URL("data/digits.json", root), "utf8")) } });
let id = 0;
const s = load("stats", { "./readCard": r, "./plans": { uid: () => `n${++id}` }, "./i18n": { t: { stats: { teamOf: "Team {name}" } }} });

const card = readFileSync(new URL("public/stats-example.webp", root));
const read = async (change) => {
  const { data, info } = await sharp(await change(sharp(card)).png().toBuffer()).resize({ height: 1000 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return r.readCard({ data, width: info.width, height: info.height });
};
const want = [[8, 2, 921, 31, 580, 3, 0, 100], [0, 2, 276, 27.1, 320, 2, 0, 65.4], [4, 4, 590, 27.3, 318, 1, 0, 92.6], [1, 4, 426, 30.3, 228, 0, 0, 75.3]];
const whole = await read((x) => x), small = await read((x) => x.resize({ height: 420 }).jpeg({ quality: 60 }));
for (const c of [whole, small]) {
  assert.deepEqual([c.place, c.teams], [1, 25]);
  assert.deepEqual(c.rows.map((x) => r.FIELDS.map((f) => x.stats[f])), want);
}
assert.equal(whole.rows.flatMap((x) => x.unsure).length, 0);
assert.equal(await read((x) => x.blur(20)), null, "nothing to read is nothing, not wrong numbers");

// names: typed once, known on the next card, also when it is smaller and in another order
const names = ["Kite", "Moss", "Juno", "Pike"];
const first = s.withPlayers([], whole.rows.map((x, i) => ({ name: names[i], print: x.print })));
const known = first.players.flatMap((p) => p.prints.map((print) => ({ name: p.name, print })));
assert.deepEqual(s.guessNames(small.rows.map((x) => x.print).reverse(), known), [...names].reverse());
assert.deepEqual(s.withPlayers(first.players, [{ name: " kite ", print: "" }]).ids, [first.ids[0]], "the same name is the same player");

const n = load("readNames", {});
const spots = [..."OVZDD"].map((text, i) => ({ text, at: i / 5 + 0.1 })), shape = (i, flat) => ({ x0: i / 5, x1: i / 5 + 0.19, flat });
assert.equal(n.tidy("| OVZDD ", spots, [shape(0, false), shape(3, true), shape(4, false)]), "OVZDO", "the shape decides between O and D");
const maps = ["erangel", "miramar", "rondo", "sanhok", "vikendi"];
assert.deepEqual(["Ranked Classic Mode (TPP) - Squad - Erange1", "Squad - Miramar", "Squad - Rondc", "Squad - Sanh0k", "Squad - Vikendl", "Squad - Livik"].map((x) => n.mapIn(x, maps)), ["erangel", "miramar", "rondo", "sanhok", "vikendi", ""]);
assert.equal(n.tidy("M0SS", [], []), "MOSS");
assert.equal(n.tidy("K1TE07", [], []), "K1TE07");

const game = (gid, date, nums) => ({ id: gid, date, place: 2, teams: 16, map: "", rows: nums.map(([damage, survived, rating], i) => ({ p: `p${i}`, damage, survived, rating })) });
const a = game("a", "2026-12-01", [[100, 10, 50], [300, 20.5, 70]]), b = game("b", "2026-12-01", [[200, 12, 60]]);
assert.equal(s.numberOf(a, "damage", ""), 400);
assert.equal(s.numberOf(a, "survived", ""), 20.5, "the team lives as long as its last player");
assert.equal(s.numberOf(a, "rating", ""), 60);
assert.deepEqual(["damage", "survived", "rating"].map((f) => s.numberOf(a, f, s.EACH)), [200, 15.25, 60], "the team per player");
assert.equal(s.numberOf(a, "health", ""), null, "a number the card doesn't show is not 0");
assert.equal(s.overall([a, b], "damage", ""), 300);
assert.equal(s.overall([a, b], "damage", "p1"), 300, "only the games they played");
assert.equal(s.overall([a, b], "damage", "", true), 600);

const scrim = { id: "1", name: "T3", kind: "scrim", games: [a, b] }, cup = { ...scrim, id: "2", name: "Cup", kind: "tournament" };
assert.equal(s.findMeet([scrim, cup], "scrim", "t3", "2026-12-01"), scrim);
assert.equal(s.findMeet([scrim, cup], "scrim", "T3", "2026-12-02"), undefined, "the same name on another day is a new scrim");
assert.equal(s.findMeet([scrim, cup], "tournament", "Cup", "2026-12-02"), cup);
assert.deepEqual(s.playedOf([scrim]).map((p) => p.n), [1, 2]);
assert.deepEqual(s.playedOf([{ ...scrim, games: [a, { ...b, team: "Falcons" }] }]).map((p) => p.n), [1, 1], "each team has its own game 1");
assert.equal(s.sign(a.rows), s.sign([...a.rows].reverse()), "the same screenshot twice is found");

// two teams in one scrim are never added up, also when they were saved as one
const who = ["OVZ KITE", "ovzMOSS", "ovzJUNO", "Ash", "fxLYNX", "FX Reed", "fxVALE", "Solo"].map((name, i) => ({ id: `q${i}`, name, prints: [] }));
const card4 = (gid, ids, team) => ({ id: gid, date: "2026-12-03", place: 1, teams: 16, map: "", ...(team ? { team } : {}), rows: ids.map((i) => ({ p: `q${i}`, damage: 100 })) });
const old = [{ id: "1", name: "T3", kind: "scrim", games: [card4("a", [0, 1, 2, 3]), card4("b", [4, 5, 6]), card4("c", [0, 7]), card4("d", [6, 5])] }];
const split = s.withTeams(old, who)[0].games;
assert.deepEqual(split.map((g) => g.team), [undefined, "FX", undefined, "FX"]);
assert.deepEqual(s.withTeams([{ ...old[0], games: split }], who)[0].games, split, "a sorted game keeps its team");
assert.equal(s.withTeams([{ ...old[0], games: [card4("a", [0, 1], "Falcons"), card4("b", [4, 5], "Falcons")] }], who)[0].games[1].team, undefined, "one label on two teams");
assert.equal(s.teamFor(["Zed", "Yan"], [{ team: "", names: ["Ash"] }]), "Team Zed");

// the Excel writer: a zip with the right sums, safe text, and no empty number written as 0
const book = Buffer.from(load("excel").excel([{ name: "A", rows: [["<b>", "n"], ["x", null], ["y", 2.5]], charts: [{ type: "bar", title: "T", cats: 0, from: 1, to: 2, series: [{ col: 1 }] }] }]));
let files = 0;
for (let at = 0; book.readUInt32LE(at) === 0x04034b50; files++) {
  const size = book.readUInt32LE(at + 18), from = at + 30 + book.readUInt16LE(at + 26);
  assert.equal(crc32(book.subarray(from, from + size)), book.readUInt32LE(at + 14));
  at = from + size;
}
assert.equal(files, book.readUInt16LE(book.length - 12));
assert.ok(book.includes("&lt;b&gt;") && book.includes('<c r="B3" s="3"><v>2.5</v></c>') && !book.includes('r="B2"'));
console.log("stats ok");
