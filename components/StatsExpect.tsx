"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import type { Field } from "@/lib/readCard";
import { type Meet, type Played, dayName, fill, mapName, overall, playedOf, show } from "@/lib/stats";
import { Form, OnMaps } from "./StatsCharts";
import Shape, { tone, topOf, valuesOf } from "./StatsShape";
import { names } from "./StatsShow";

// Twelve made-up games: a usual game of each player (as on the example card), up and down a little and slowly better
const usual = [[4, 1.5, 560, 25, 300, 1.6], [2, 3, 380, 24, 460, 2.8], [3.2, 2.4, 510, 26, 260, 1.9], [2.4, 2, 430, 22, 330, 1.2]];
const FACTS = ["elims", "assists", "damage", "survived", "health", "rescue"] as const satisfies readonly Field[];
const meet: Meet = {
  id: "example", get name() { return t.stats.exampleName; }, kind: "scrim",
  games: Array.from({ length: 12 }, (_, g) => ({
    id: String(g), date: `2026-01-${String(3 + (g >> 1) * 4).padStart(2, "0")}`, place: [7, 12, 3, 9, 5, 1, 14, 4, 2, 6, 1, 3][g], teams: 16, map: ["erangel", "miramar", "rondo"][(g * 2) % 3],
    rows: usual.map((u, p) => ({ p: String(p), ...Object.fromEntries(FACTS.map((f, k) => [f, Math.round(u[k] * (0.75 + g * 0.03 + 0.22 * Math.sin(g * 2.3 + p * 1.7 + k)) * (f === "survived" ? 10 : 1)) / (f === "survived" ? 10 : 1)])) })),
  })),
};
const all = playedOf([meet]);
const box = "min-w-0 rounded-xl border border-line bg-panel p-5 max-sm:p-4";

const played = (list: Played[]) => names.map((name, i) => ({ id: String(i), name, who: String(i), games: list.map((p) => p.game) }));
const look = { a: { on: "border-accent bg-line text-accent", text: "text-accent" }, b: { on: "border-link bg-line text-link", text: "text-link" } };

// The first Stats page, before there are any games: the real charts with made-up games, to play with.
// Any player on either side, any number, any game or map: everything follows. The amber player is the one in the two charts
export default function StatsExpect() {
  const [two, setTwo] = useState<[number, number]>([0, 1]);
  const [field, setField] = useState<(typeof FACTS)[number]>("damage");
  const [picked, setPicked] = useState<{ id: string; name: string; list: Played[] } | null>(null);
  const pick = (side: 0 | 1, i: number) => setTwo(([a, b]) => (side ? (i === a ? [b, a] : [a, i]) : i === b ? [b, a] : [i, b])); // the same one twice: they swap
  const open = (id: string, name: string, list: Played[]) => setPicked(picked?.id === id ? null : { id, name, list }); // once more: back to all games
  const sides = played(picked?.list ?? all), [a, b] = two.map((i) => sides[i]), num = (i: number, f: Field) => overall(sides[i].games, f, String(i)) ?? 0, who = String(two[0]);
  const list = (side: 0 | 1) => {
    const c = side ? look.b : look.a;
    return (
      <div role="group" data-keys={side ? undefined : "row"} aria-label={side ? t.stats.second : t.stats.first} className="flex min-w-0 flex-col gap-1.5">
        {names.map((n, i) => (
          <button key={n} aria-pressed={two[side] === i} onClick={() => pick(side, i)} className={`flex min-h-11 items-center justify-between gap-2 rounded-lg border px-3 text-start transition-colors ${two[side] === i ? c.on : "border-edge hover:border-accent"}`}>
            <b className="truncate">{n}</b><span aria-hidden className={`text-sm tabular-nums ${two[side] === i ? "" : "text-muted"}`}>{show(num(i, field), field, false, true)}</span>
          </button>
        ))}
      </div>
    );
  };
  const owner = <p className="mb-3 truncate text-sm font-bold"><span className="text-accent">{a.name}</span>, {t.stats.fields[field]}</p>;
  return (
    <section id="expect" aria-labelledby="expect-title" className="scroll-mt-6 px-4 pb-16 pt-6 md:px-10">
      <h2 id="expect-title" className="display text-5xl leading-none max-sm:text-4xl">{t.stats.expect}</h2>
      <p className="mt-2 text-pretty text-muted">{t.stats.expectNote}</p>
      <div className="mt-5 grid gap-4 md:grid-cols-2 min-[85rem]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-labelledby="h2h" className={`${box} md:max-[85rem]:col-span-2`}>
          <div className="-mt-2 flex min-h-11 items-center justify-between gap-3">
            <h3 id="h2h" className="display shrink-0 text-2xl leading-none">{t.stats.h2h}</h3>
            <p aria-live="polite" className="min-w-0 flex-1 text-end leading-tight text-sm text-muted">{picked?.name ?? fill(t.stats.wholeSet, { n: all.length })}</p>
            {picked && <button onClick={() => setPicked(null)} className="min-h-11 shrink-0 text-sm font-bold text-link hover:text-accent">{t.stats.allGames}</button>}
          </div>
          <div className="mt-1 grid grid-cols-2 items-center gap-3 sm:grid-cols-[9rem_minmax(0,1fr)_9rem]">
            {list(0)}
            <Shape shapes={[{ values: valuesOf(a), color: tone.a }, { values: valuesOf(b), color: tone.b }]} top={topOf(sides.map(valuesOf))} label={`${a.name}, ${b.name}: ${t.stats.shape}`} className="mx-auto h-48 w-full max-sm:order-last max-sm:col-span-2 max-sm:h-44" />
            {list(1)}
          </div>
          <div role="group" data-keys="tabs" aria-label={t.stats.number} className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {FACTS.map((f) => {
              const [x, y] = [num(two[0], f), num(two[1], f)];
              return (
                <button key={f} aria-pressed={f === field} onClick={() => setField(f)} className={`grid min-h-11 grid-cols-[1fr_auto_1fr] items-center gap-1 rounded-lg border px-3 transition-colors ${f === field ? "border-accent bg-line" : "border-line hover:border-accent"}`}>
                  <span className={`display text-start text-lg leading-none tabular-nums ${x >= y ? look.a.text : "text-muted"}`}>{show(x, f, false, true)}</span>
                  <span className={`text-sm ${f === field ? "font-bold" : "text-muted"}`}>{t.stats.fields[f]}</span>
                  <span className={`display text-end text-lg leading-none tabular-nums ${y >= x ? look.b.text : "text-muted"}`}>{show(y, f, false, true)}</span>
                </button>
              );
            })}
          </div>
        </section>
        <div className={box}>{owner}<Form list={all} field={field} who={who} on={picked?.id} onOpen={(p) => open(p.game.id, `${dayName(p.game.date, { day: "numeric", month: "short" })}, ${fill(t.stats.gameN, { n: p.n })}, ${mapName(p.game.map)}`, [p])} /></div>
        <div className={`${box} flex flex-col`}>{owner}<OnMaps list={all} field={field} who={who} on={picked?.id ?? ""} onMap={(id) => open(id, mapName(id), all.filter((p) => p.game.map === id))} /><p className="mt-auto pt-4 text-sm text-muted">{t.stats.expectMore}</p></div>
      </div>
    </section>
  );
}
