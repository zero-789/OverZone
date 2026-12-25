"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { type Meet, type Played, fill, mapName, overall, playedOf, show } from "@/lib/stats";
import { Form, OnMaps } from "./StatsCharts";
import Shape, { tone, topOf, valuesOf } from "./StatsShape";
import { names } from "./StatsShow";

// Twelve made-up games: a usual game of each player (as on the example card), up and down a little and slowly better
const usual = [[4, 1.5, 560, 25, 300, 1], [2, 3, 380, 24, 460, 2.4], [3.2, 2.4, 510, 26, 260, 1], [2.4, 2, 430, 22, 330, 0.6]];
const FACTS = ["elims", "assists", "damage", "survived", "health", "rescue"] as const;
const meet: Meet = {
  id: "example", name: t.stats.exampleName, kind: "scrim",
  games: Array.from({ length: 12 }, (_, g) => ({
    id: String(g), date: `2026-01-${String(3 + (g >> 1) * 4).padStart(2, "0")}`, place: [7, 12, 3, 9, 5, 1, 14, 4, 2, 6, 1, 3][g], teams: 16, map: ["erangel", "miramar", "rondo"][(g * 2) % 3],
    rows: usual.map((u, p) => ({ p: String(p), ...Object.fromEntries(FACTS.map((f, k) => [f, Math.round(u[k] * (0.75 + g * 0.03 + 0.22 * Math.sin(g * 2.3 + p * 1.7 + k)) * (f === "survived" ? 10 : 1)) / (f === "survived" ? 10 : 1)])) })),
  })),
};
const all = playedOf([meet]);
const box = "min-w-0 rounded-xl border border-line bg-panel p-5 max-sm:p-4";

// The first Stats page, before there are any games: the real charts with made-up games. A game or a map you click goes into the head to head
export default function StatsExpect() {
  const [who, setWho] = useState(0);
  const [picked, setPicked] = useState<{ name: string; list: Played[] } | null>(null);
  const other = (who + 1) % names.length, list = (picked?.list ?? all).map((p) => p.game);
  const [a, b] = [who, other].map((i) => valuesOf({ id: String(i), name: names[i], who: String(i), games: list }));
  return (
    <section id="expect" aria-labelledby="expect-title" className="scroll-mt-6 px-4 pb-16 pt-6 md:px-10">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h2 id="expect-title" className="display text-5xl leading-none max-sm:text-4xl">{t.stats.expect}</h2>
          <p className="mt-2 text-muted">{t.stats.expectNote}</p>
        </div>
        <div role="group" data-keys="row" aria-label={t.stats.player} className="flex flex-wrap gap-1.5 max-sm:grid max-sm:w-full max-sm:grid-cols-2">
          {names.map((n, i) => <button key={n} aria-pressed={i === who} onClick={() => setWho(i)} className={`min-h-11 rounded-lg border px-4 font-bold transition-colors ${i === who ? "border-accent bg-line text-accent" : "border-edge hover:border-accent"}`}>{n}</button>)}
        </div>
      </div>
      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <div className={box}><Form list={all} field="damage" who={String(who)} onGame={(p) => setPicked({ name: `${fill(t.stats.gameN, { n: Number(p.game.id) + 1 })}, ${mapName(p.game.map)}`, list: [p] })} /></div>
        <section aria-labelledby="h2h" className={`${box} flex flex-col`}>
          <h3 id="h2h" className="display text-2xl leading-none">{t.stats.h2h}</h3>
          <div className="flex min-h-11 items-center justify-between gap-3 text-sm text-muted">
            <span className="truncate">{picked?.name ?? fill(t.stats.wholeSet, { n: all.length })}</span>
            {picked && <button onClick={() => setPicked(null)} className="min-h-11 shrink-0 font-bold text-link hover:text-accent">{t.stats.allGames}</button>}
          </div>
          <p className="display flex justify-between gap-3 text-2xl leading-none"><span className="truncate text-accent">{names[who]}</span><span className="truncate text-link">{names[other]}</span></p>
          <Shape shapes={[{ values: a, color: tone.a }, { values: b, color: tone.b }]} top={topOf([a, b])} label={`${names[who]}, ${names[other]}: ${t.stats.shape}`} className="mx-auto my-auto h-36 w-full" />
          <dl>
            {(["elims", "damage", "health"] as const).map((f) => {
              const [x, y] = [who, other].map((i) => overall(list, f, String(i)) ?? 0);
              return (
                <div key={f} className="flex min-h-8 items-center justify-between border-t border-line">
                  <dd className={`display w-20 text-xl leading-none tabular-nums ${x >= y ? "" : "text-muted"}`}>{show(x, f, false, true)}</dd>
                  <dt className="text-sm text-muted">{t.stats.fields[f]}</dt>
                  <dd className={`display w-20 text-right text-xl leading-none tabular-nums ${y >= x ? "" : "text-muted"}`}>{show(y, f, false, true)}</dd>
                </div>
              );
            })}
          </dl>
        </section>
        <div className={`${box} flex flex-col`}><OnMaps list={all} field="damage" who={String(who)} onMap={(id) => setPicked({ name: mapName(id), list: all.filter((p) => p.game.map === id) })} /><p className="mt-auto pt-4 text-sm text-muted">{t.stats.expectMore}</p></div>
      </div>
    </section>
  );
}
