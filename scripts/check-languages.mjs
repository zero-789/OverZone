// node scripts/check-languages.mjs: every file in messages/ has the same texts, with the same {places} and no foreign letters
import { readFileSync } from "node:fs";

const langs = ["ar", "es", "ko", "ja", "tr", "pt"];
const read = (l) => JSON.parse(readFileSync(new URL(`../messages/${l}.json`, import.meta.url), "utf8"));
const flat = (o, at = "") => Object.entries(o).flatMap(([k, v]) => (typeof v === "object" ? flat(v, `${at}${k}.`) : [[at + k, v]]));
const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
const letters = { ar: /\p{Script=Arabic}/u, ko: /\p{Script=Hangul}/u, ja: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u };
const mayBeEmpty = ["legal.agreeEnd", "legal.translated"];
const en = new Map(flat(read("en"))), bad = [];
for (const l of langs) {
  const other = new Map(flat(read(l)));
  for (const [k, v] of en) {
    const x = other.get(k);
    if (x === undefined) { bad.push(`${l}: ${k} is missing`); continue; }
    if (v && !x.trim() && !mayBeEmpty.includes(k)) bad.push(`${l}: ${k} is empty`);
    if (holes(x) !== holes(v)) bad.push(`${l}: ${k} should have ${holes(v) || "no {places}"}`);
    for (const [s, r] of Object.entries(letters)) if (s !== l && r.test(x)) bad.push(`${l}: ${k} has letters of ${s}`);
  }
  for (const k of other.keys()) if (!en.has(k)) bad.push(`${l}: ${k} is not in en.json`);
}
console.log(bad.length ? bad.join("\n") : `${en.size} texts in ${langs.length + 1} languages: all there`);
process.exitCode = bad.length ? 1 : 0;
