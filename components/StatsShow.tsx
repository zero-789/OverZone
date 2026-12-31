"use client";

import Image from "next/image";
import Link from "@/components/Link";
import { t } from "@/lib/i18n";
import { useGlide, useTurns } from "@/lib/motion";
import { FIELDS } from "@/lib/readCard";
import { type Game, show } from "@/lib/stats";
import card from "@/public/stats-example.webp";
import Shape, { tone, topOf, valuesOf } from "./StatsShape";

// The numbers of public/stats-example.webp, as the Stats page reads them. The names are made up
export const names = ["OVZ KITE", "ovzMOSS", "ovzJUNO", "ovzPIKE"];
const read = [[8, 2, 921, 31, 580, 3, 0, 100], [0, 2, 276, 27.1, 320, 2, 0, 65.4], [4, 4, 590, 27.3, 318, 1, 0, 92.6], [1, 4, 426, 30.3, 228, 0, 0, 75.3]];
const game: Game = { id: "", date: "", place: 1, teams: 25, map: "erangel", rows: read.map((r, i) => ({ p: String(i), ...Object.fromEntries(FIELDS.map((f, k) => [f, r[k]])) })) };
const values = names.map((name, i) => valuesOf({ id: String(i), name, games: [game], who: String(i) })), top = topOf(values);
const SLOW = 600; // ms, calmer than on the Stats page: here it is the show
const ROW = 9.2, FIRST = 47.4; // where the rows are on the picture, in percent

// bare = only the card and the numbers, without the text and the list (login page).
// A result card and what Stats makes of it. The players take turns, and wait while the visitor points at one, like the maps above
export default function StatsShow({ bare = false }: { bare?: boolean }) {
  const { at: who, setAt: setWho, going, box, hold } = useTurns<HTMLDivElement>(names.length);
  const [rating, elims, damage, survived] = useGlide([read[who][7], read[who][0], read[who][2], read[who][3]], SLOW);

  const result = (
    <div ref={box} className={`grid gap-5 ${bare ? "w-full lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-stretch" : "md:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] md:items-stretch"}`}>
      <figure className="self-start">
        <div className="relative overflow-hidden rounded-xl bg-panel">
          <Image src={card} alt={t.stats.exampleAlt} sizes="(min-width: 768px) 50vw, 95vw" className="h-auto w-full" />
          <span aria-hidden className="absolute inset-x-[1.5%] overflow-hidden border-2 border-accent transition-transform duration-500 ease-out" style={{ top: `${FIRST}%`, height: `${ROW}%`, transform: `translateY(${who * 100}%)` }}><span key={who} className="read-light absolute inset-0" /></span>
        </div>
        <figcaption className="mt-3 max-sm:mt-2 text-sm text-muted">{t.stats.exampleNote}</figcaption>
      </figure>
      <div className={`flex-col rounded-xl border border-line bg-panel p-4 ${bare ? "hidden md:flex" : "flex"}`}>
        <div className="flex items-start justify-between gap-3">
          <h3 key={who} className={`view-in display truncate text-3xl leading-tight ${bare ? "lg:max-xl:text-xl" : ""}`}>{names[who]}</h3>
          <p className={`display text-3xl leading-none text-accent tabular-nums ${bare ? "lg:max-xl:text-xl" : ""}`}>{show(rating, "rating")}</p>
        </div>
        {/* phones: the shape and its numbers side by side, so the section stays on one screen */}
        <div className="flex flex-1 flex-col max-md:flex-row max-md:mt-2 max-md:items-center max-md:gap-3">
        <Shape ms={SLOW} shapes={[{ values: values[who], color: tone.a }]} top={top} label={`${names[who]}: ${t.stats.shape}`} className="mx-auto my-auto w-full min-w-0 max-w-[26rem] py-2 max-md:flex-1" />
        {/* beside the login form the card is narrow from lg to xl: one number per row there */}
        <dl className={`grid grid-cols-3 gap-x-2 border-t border-line pt-3 text-center ${bare ? "lg:max-xl:grid-cols-1" : ""} max-md:shrink-0 max-md:grid-cols-1 max-md:gap-2 max-md:border-s max-md:border-t-0 max-md:ps-4 max-md:pt-0`}>
          {([["elims", Math.round(elims)], ["damage", Math.round(damage)], ["survived", survived]] as const).map(([f, v]) => <div key={f} className={`flex flex-col-reverse ${bare ? "lg:max-xl:flex-row-reverse lg:max-xl:items-baseline lg:max-xl:justify-between" : ""}`}><dt className="text-sm text-muted">{t.stats.fields[f]}</dt><dd className="display text-2xl leading-tight tabular-nums">{show(v, f)}</dd></div>)}
        </dl>
        </div>
      </div>
    </div>
  );
  return bare ? result : (
    <section className="side-by-side scroll-mt-8">
      <div className="flex flex-col items-start">
        <h2 className="display text-5xl leading-[0.95] max-sm:text-4xl short:text-3xl">{t.home.statsTitle}</h2>
        <p className="mt-4 max-sm:mt-2 text-pretty short:hidden">{t.home.statsText}</p>
        <div {...hold} role="group" aria-label={t.stats.player} className="mt-5 max-sm:mt-3 grid w-full grid-cols-2 gap-x-4 lg:grid-cols-1 sm:short:mt-3 sm:short:grid-cols-1">
          {names.map((n, i) => (
            <button key={n} aria-pressed={who === i} onClick={() => setWho(i)} onPointerEnter={(e) => { if (e.pointerType === "mouse") setWho(i); }}
              className={`pick-row display flex h-12 items-center gap-3 whitespace-nowrap px-2 text-start text-2xl max-sm:text-xl leading-none lg:[@media(max-height:700px)]:h-10 max-sm:h-11 short:h-10 short:text-xl transition-colors duration-200 hover:bg-panel justify-between ${going ? "turn" : ""} ${who === i ? "bg-panel text-accent" : "text-text"}`}>
              {n}<span className="tabular-nums">{show(read[i][7], "rating")}</span>
            </button>
          ))}
        </div>
        <Link href="/stats" className="display mt-4 max-sm:mt-1 short:mt-1 py-2 text-2xl text-link hover:text-text lg:mt-auto">{t.home.statsOpen}</Link>
      </div>
      {result}
    </section>
  );
}
