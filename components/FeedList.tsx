"use client";

import Link from "@/components/Link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import feed from "@/data/feed.json";
import { say, t } from "@/lib/i18n";
import { FeedEvent, inRegion, regionParent, tournaments } from "@/lib/tournaments";
import EventBlock from "./EventBlock";
import Icon from "./Icons";

const events = [...(feed.events as FeedEvent[])].sort((a, b) => b.date.localeCompare(a.date));
const shots = [{ pic: "erangel", color: "#ffb020" }, { pic: "miramar", color: "#7db4ff" }, { pic: "rondo", color: "#4ade80" }, { pic: "feed", color: "#f472b6" }];
const select = "h-11 rounded border border-line bg-panel px-3 text-text hover:border-muted";

export default function FeedList() {
  const names = t.feed.tournamentNames as Record<string, string>;
  // /feed?series=pmgc opens one tournament
  const series = useSearchParams().get("series");
  const [tour, setTour] = useState<string>(tournaments.find((x) => x.id === series)?.id ?? "all");
  const [region, setRegion] = useState("all");
  const [season, setSeason] = useState("all");

  const inTour = events.filter((e) => tour === "all" || e.tournament === tour);
  // wider regions first, their countries listed under them
  const tops = [...new Set(inTour.map((e) => regionParent[e.region] ?? e.region))].sort();
  const kids = (top: string) => [...new Set(inTour.map((e) => e.region).filter((r) => regionParent[r] === top))].sort();
  const seasons = [...new Set(inTour.map((e) => e.season).filter((s): s is number => !!s))].sort((a, b) => a - b);
  const shown = inTour.filter(
    (e) => inRegion(e.region, region) && (season === "all" || String(e.season) === season)
  );
  const ready = shown.filter((e) => e.days.length > 0);
  const waiting = shown.filter((e) => !e.days.length); // listed, but nothing to open yet
  const count = (id: string) => events.filter((e) => e.tournament === id).length;
  const pick = (id: string) => {
    setTour(id);
    setRegion("all");
    setSeason("all");
  };

  // events without games yet, one line per tournament and season
  const groups = [...new Map(waiting.map((e) => [`${e.tournament}${e.season ?? ""}`, e])).values()].map((e) => ({
    tour: tournaments.find((x) => x.id === e.tournament)!, season: e.season,
    list: waiting.filter((x) => x.tournament === e.tournament && x.season === e.season),
  }));

  return (
    <article>
      <header className="px-4 pb-6 pt-6 max-sm:pb-4 md:px-10">
        <h1 className="display text-5xl leading-none max-sm:text-4xl short:text-4xl">{t.feed.title}</h1>
        <p className="mt-3 max-sm:mt-2 text-pretty text-muted md:text-lg">{t.feed.subtitle}</p>
      </header>

      {/* your own recordings, up to four at once. The one you point at grows */}
      <Link href="/feed/vod" className="group mx-4 mb-8 grid overflow-hidden rounded-xl border border-line bg-panel transition-colors duration-150 hover:border-accent max-sm:mb-5 md:mx-10 md:grid-cols-[1fr_1.2fr] short:mb-5 short:grid-cols-[1fr_1fr]">
        <span className="flex flex-col justify-center px-5 py-6 md:px-14 short:py-5">
          <span className="display text-4xl leading-none md:text-5xl short:text-3xl">{t.vod.title}</span>
          <span className="mt-3 text-pretty text-muted">{t.vod.banner}</span>
          <span className="mt-4 flex items-center gap-2 font-semibold text-accent">{t.vod.open} <Icon name="next" className="size-4 transition-transform duration-200 group-hover:translate-x-1 rtl:-scale-x-100" /></span>
        </span>
        <span aria-hidden dir="ltr" className="grid grid-cols-4 gap-1 bg-bg p-1 md:grid-cols-2">
          {shots.map(({ pic, color }, i) => (
            <span key={pic} className="relative h-20 overflow-hidden rounded md:h-28 short:h-20">
              <Image src={`/menu/${pic}.webp`} alt="" width={520} height={320} unoptimized className="absolute inset-0 size-full object-cover transition-transform duration-300 hover:scale-110" />
              <b className="absolute left-1.5 top-1.5 grid size-6 place-items-center rounded text-sm text-bg" style={{ background: color }}>{i + 1}</b>
            </span>
          ))}
        </span>
      </Link>

      <nav aria-label={t.feed.contents} className="border-b border-line bg-panel">
        <ul data-keys="row" className="flex overflow-x-auto [scrollbar-width:none] md:px-10">
          {[{ id: "all", label: t.feed.all, color: "#e8edf6" }, ...tournaments].map((x) => (
            <li key={x.id} className="shrink-0">
              <button onClick={() => pick(x.id)} aria-pressed={tour === x.id} title={names[x.id]}
                className="display flex h-16 max-sm:h-12 short:h-12 items-center gap-2 whitespace-nowrap px-4 text-2xl transition-colors duration-150 -outline-offset-4 hover:bg-line"
                style={tour === x.id ? { background: x.color, color: "#080a10" } : { color: x.color }}>
                {x.label}
                {count(x.id) > 0 && <span className="text-base tabular-nums opacity-80">{count(x.id)}</span>}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex flex-wrap items-center gap-3 px-4 py-6 max-sm:py-4 short:py-3 md:px-10">
        {names[tour] && <p className="me-4 font-semibold">{names[tour]}</p>}
        <label className="sr-only" htmlFor="f-region">{t.feed.region}</label>
        <select id="f-region" className={select} value={region} onChange={(e) => setRegion(e.target.value)}>
          <option value="all">{t.feed.allRegions}</option>
          {tops.flatMap((top) => [
            <option key={top} value={top}>{say(top)}</option>,
            ...kids(top).map((k) => <option key={k} value={k}>{`\u00a0\u00a0\u00a0${say(k)}`}</option>),
          ])}
        </select>
        {seasons.length > 0 && (
          <>
            <label className="sr-only" htmlFor="f-season">{t.feed.season}</label>
            <select id="f-season" className={select} value={season} onChange={(e) => setSeason(e.target.value)}>
              <option value="all">{t.feed.allSeasons}</option>
              {seasons.map((s) => <option key={s} value={String(s)}>{t.feed.season} {s}</option>)}
            </select>
          </>
        )}
      </div>

      {ready.length > 0 && <div className="flex flex-col gap-16 pb-10 pt-2 md:pb-16 short:pb-10">{ready.map((e) => <EventBlock key={e.id} event={e} />)}</div>}

      <Link href="/feed/custom" className="group mx-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl bg-link px-5 py-6 md:py-8 text-bg transition-colors duration-150 hover:bg-white md:mx-10 md:px-14">
        <Icon name="video" className="size-10 shrink-0 transition-transform duration-200 group-hover:scale-110" />
        <span className="display text-4xl leading-none">{t.feed.own}</span>
        <span className="font-semibold">{t.feed.ownText}</span>
      </Link>

      {groups.length > 0 && (
        <section className="px-4 py-12 md:px-10 md:py-28 short:py-12">
          <h2 className="display text-4xl">{t.feed.soon}</h2>
          <ul className="mt-8 max-sm:mt-5">
            {groups.map(({ tour: x, season: n, list }) => (
              <li key={`${x.id}${n}`} className="grid gap-x-8 gap-y-2 border-t border-line py-6 max-sm:py-4 md:grid-cols-[15rem_1fr] short:py-4">
                <h3 className="display text-2xl" style={{ color: x.color }}>{x.label}{n ? ` ${t.feed.season} ${n}` : ""}</h3>
                <ul className="flex flex-wrap gap-x-5 sm:gap-x-6 gap-y-1 sm:text-lg">
                  {list.map((e) => <li key={e.id} title={e.name}>{say(e.region)}</li>)}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}
      {shown.length === 0 && <p className="px-4 py-16 text-center text-lg text-muted">{t.feed.empty}</p>}
      {events.some((e) => e.placeholder) && <p className="px-4 pb-6 text-xs text-muted md:px-10">{t.feed.placeholderNote}</p>}
    </article>
  );
}
