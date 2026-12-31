"use client";

import Image from "next/image";
import { useCallback, useState } from "react";
import { t } from "@/lib/i18n";
import { maps, statMaps } from "@/lib/maps";
import { type Field } from "@/lib/readCard";
import { type Played, dayName, fill, mapName, numberOf, overall, show } from "@/lib/stats";
import { LAST, PLACES, averages } from "@/lib/statsSheets";
import Icon from "./Icons";
import Info from "./Info";
import { mapArt } from "./MapPanels";
import { tint } from "./StatsGames";

type Dot = { p: Played; v: number };
const dotsOf = (list: Played[], field: Field, who: string): Dot[] => list.flatMap((p) => { const v = numberOf(p.game, field, who); return v === null ? [] : [{ p, v }]; });
const say = ({ p, v }: Dot, field: Field) => `${[dayName(p.game.date, { day: "numeric", month: "short" }), mapName(p.game.map), p.game.place && `#${p.game.place}`].filter(Boolean).join(", ")}: ${show(v, field)} ${t.stats.fields[field]}`;
const Head = ({ id, name, info }: { id: string; name: string; info: string }) => <div className="relative flex items-center gap-2"><h3 id={id} className="display text-2xl leading-none">{name}</h3><Info about={name} text={info} /></div>;
const ENOUGH = 10; // games before "a usual game" means something

const Readout = ({ children }: { children: React.ReactNode }) => <p className="min-h-6 text-sm text-muted">{children}</p>;

// The game you are on or have tapped, and the way to it. As high as the note it replaces, so nothing moves
const GameLine = ({ dot, text, note, onOpen }: { dot?: Dot; text: string; note: string; onOpen: (p: Played) => void }) => (
  <div className="mt-1 flex min-h-12 items-center">
    {dot ? (
      <button onClick={() => onOpen(dot.p)} className="group flex min-h-12 max-w-full items-center gap-2 text-start leading-tight">
        <span aria-hidden className={`w-1 self-stretch rounded-full ${tint[dot.p.meet.kind]}`} />
        <span className="min-w-0"><b className="block text-link [overflow-wrap:anywhere] group-hover:text-accent">{dot.p.meet.name}, {fill(t.stats.gameN, { n: dot.p.n })}</b><span className="text-sm text-muted">{text}</span></span>
        <Icon name="chevron" className="size-5 shrink-0 -rotate-90 text-link group-hover:text-accent" />
      </button>
    ) : <p className="text-sm text-muted">{note}</p>}
  </div>
);

// The average of the last games, after every game: are they getting better?
// on = the game that is picked now, or the map (OnMaps). A click or a finger keeps a game, its name above the chart opens it
export function Form({ list, field, who, on: open, onOpen }: { list: Played[]; field: Field; who: string; on?: string; onOpen: (p: Played) => void }) {
  const [over, setOver] = useState<number | null>(null), [kept, setKept] = useState(open);
  const dots = dotsOf(list, field, who), line = averages(dots.map((d) => d.v));
  const lo = Math.min(...line), hi = Math.max(...line), gap = (hi - lo || hi || 1) * 0.12, min = Math.max(0, lo - gap), max = hi + gap;
  const x = (i: number) => (i / Math.max(1, dots.length - 1)) * 100, y = (v: number) => 100 - ((v - min) / (max - min)) * 100;
  const last = line.length - 1, found = dots.findIndex((o) => o.p.game.id === (kept ?? open)), on = over ?? (found < 0 ? null : found), d = on === null ? undefined : dots[on], at = on ?? last;
  const under = (e: React.PointerEvent | React.MouseEvent) => { const b = e.currentTarget.getBoundingClientRect(); return Math.max(0, Math.min(last, Math.round(((e.clientX - b.left) / b.width) * last))); };
  return (
    <section aria-labelledby="form" className="min-w-0">
      <Head id="form" name={t.stats.form} info={fill(t.stats.formInfo, { n: LAST - 1 })} />
      {dots.length < 3 ? <p className="mt-3 text-muted">{t.stats.needMore}</p> : (
        <>
          <GameLine dot={d} text={d ? `${say(d, field)}. ${fill(t.stats.formAt, { n: show(line[on!], field, false, true) })}` : ""} note={fill(t.stats.formNote, { n: LAST })} onOpen={onOpen} />
          <div dir="ltr" className="mt-3 flex h-52 gap-3">
            <div aria-hidden className="flex w-10 flex-col justify-between text-end text-sm text-muted tabular-nums">{[max, (max + min) / 2, min].map((v, i) => <span key={i} className="leading-none">{show(v, field)}</span>)}</div>
            <div className="relative min-w-0 flex-1 touch-pan-y cursor-pointer" onPointerLeave={() => setOver(null)}
              onPointerMove={(e) => { if (e.pointerType === "mouse") setOver(under(e)); else setKept(dots[under(e)].p.game.id); }}
              onClick={(e) => setKept(dots[under(e)].p.game.id)}>
              {[0, 50, 100].map((v) => <span key={v} aria-hidden className="absolute inset-x-0 border-t border-line" style={{ top: `${v}%` }} />)}
              <svg role="img" aria-label={`${t.stats.form}, ${t.stats.fields[field]}: ${show(line[0], field, false, true)} – ${show(line[last], field, false, true)}`} viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
                <polygon points={`0,100 ${line.map((v, i) => `${x(i)},${y(v)}`).join(" ")} 100,100`} className="fill-accent/10" />
                <polyline points={line.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" className="stroke-accent" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </svg>
              {d && <span aria-hidden className="absolute inset-y-0 border-s border-text/50" style={{ left: `${x(at)}%` }} />}
              <span aria-hidden className="absolute size-3 -translate-1/2 rounded-full bg-accent ring-2 ring-bg" style={{ left: `${x(at)}%`, top: `${y(line[at])}%` }} />
            </div>
          </div>
          <div dir="ltr" aria-hidden className="mt-2 flex justify-between ps-13 text-sm text-muted">{[dots[0], dots[last]].map((o, i) => <span key={i}>{dayName(o.p.game.date, { day: "numeric", month: "short" })}</span>)}</div>
        </>
      )}
    </section>
  );
}

// Every game is one dot, piled up where the numbers are the same. The band is the middle half of the games
export function EveryGame({ list, field, who, on, onOpen }: { list: Played[]; field: Field; who: string; on?: string; onOpen: (p: Played) => void }) {
  const [wide, setWide] = useState(0), [over, setOver] = useState<string>(), [kept, setKept] = useState(on);
  // on the box itself: it comes and goes with the number that is picked
  const box = useCallback((el: HTMLDivElement) => {
    const ro = new ResizeObserver(([e]) => setWide(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const dots = dotsOf(list, field, who), all = dots.map((d) => d.v).sort((a, b) => a - b), min = all[0] ?? 0, span = (all.at(-1) ?? 0) - min || 1, high = 176;
  // few whole numbers (elims): every number gets its own column, some dots wide
  const steps = span <= 14 && all.every(Number.isInteger) ? span : 0, slot = wide / (steps + 1);
  let size = 22, bins = new Map<number, Dot[]>(), n = 1, row = 1;
  for (; wide && size >= 6; size -= 2) { // the biggest dots that still fit
    n = steps || Math.max(2, Math.floor((wide - size) / size));
    row = steps ? Math.max(1, Math.floor((slot * 0.75) / size)) : 1;
    bins = Map.groupBy(dots, (d) => Math.round(((d.v - min) / span) * n));
    if (Math.ceil(Math.max(...[...bins.values()].map((b) => b.length)) / row) * size <= high) break;
  }
  const x = (v: number) => (steps ? slot / 2 + (v - min) * slot : size / 2 + ((v - min) / span) * (wide - size)), avg = overall(list.map((p) => p.game), field, who) ?? 0, usual = dots.length >= ENOUGH, last = all.length - 1, a = all[Math.round(last * 0.25)], b = all[Math.round(last * 0.75)], edge = steps ? slot / 2 : size / 2;
  const spots = wide ? [...bins].flatMap(([i, of]) => of.map((d, k) => { const up = Math.floor(k / row), here = Math.min(row, of.length - up * row); return { d, x: x(min + (i / n) * span) + ((k % row) - (here - 1) / 2) * size, y: 28 + 6 + high / 2 + (up % 2 ? 1 : -1) * Math.ceil(up / 2) * size }; })) : [];
  const now = over ?? kept ?? on, dot = dots.find((d) => d.p.game.id === now);
  // the closest dot: small ones are hard to hit with a finger
  const near = (e: React.PointerEvent | React.MouseEvent, reach: number) => {
    const b = e.currentTarget.getBoundingClientRect(), far = (s: { x: number; y: number }) => Math.hypot(s.x - e.clientX + b.left, s.y - e.clientY + b.top);
    const best = spots.length ? spots.reduce((p, s) => (far(s) < far(p) ? s : p)) : undefined;
    return best && far(best) <= reach ? best.d.p.game.id : undefined;
  };
  return (
    <section aria-labelledby="every" className="min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-x-6">
        <Head id="every" name={t.stats.everyGame} info={`${t.stats.everyInfo}${usual ? `\n\n${t.stats.everyUsual}` : ""}`} />
        <p className="flex flex-wrap gap-x-5 text-sm text-muted">
          {(["scrim", "tournament"] as const).map((k) => <span key={k} className="flex items-center gap-2"><span aria-hidden className={`size-3 rounded-full ${tint[k]}`} />{t.stats.kind[k]}</span>)}
          <span className="flex items-center gap-2"><span aria-hidden className="size-3 rounded-full bg-bg ring-2 ring-text ring-inset" />{t.stats.won}</span>
        </p>
      </div>
      {dots.length < 3 ? <p className="mt-3 text-muted">{t.stats.needMore}</p> : (
        <>
          <GameLine dot={dot} text={dot ? say(dot, field) : ""} note={t.stats.everyNote} onOpen={onOpen} />
          <div dir="ltr" ref={box} className={`relative mt-3 h-[13.5rem] ${over ? "cursor-pointer" : ""}`} onPointerLeave={() => setOver(undefined)}
            onPointerMove={(e) => { if (e.pointerType === "mouse") setOver(near(e, size * 0.7)); }} onClick={(e) => setKept(near(e, 28) ?? kept)}>
            {wide > 0 && (
              <>
                {usual && <span aria-hidden className="absolute top-7 bg-panel" style={{ left: x(a) - edge, width: x(b) - x(a) + edge * 2, height: high + 12 }} />}
                <span aria-hidden className="absolute top-7 border-s border-dashed border-text/60" style={{ left: x(avg), height: high + 12 }} />
                <span className="absolute top-0 -translate-x-1/2 whitespace-nowrap text-sm" style={{ left: Math.min(wide - 50, Math.max(50, x(avg))) }}>{fill(t.stats.avg, { n: show(avg, field, false, true) })}</span>
                {spots.map(({ d, x, y }) => (
                  <span key={d.p.game.id} aria-hidden style={{ width: size - 2, height: size - 2, left: x, top: y }}
                    className={`absolute -translate-1/2 rounded-full transition-transform ${tint[d.p.meet.kind]} ${d.p.game.place === 1 ? "ring-2 ring-text ring-inset" : ""} ${d.p.game.id === now ? "z-10 scale-125 outline-2 outline-text" : ""}`} />
                ))}
              </>
            )}
          </div>
          <div dir="ltr" aria-hidden className="relative h-6 text-sm text-muted tabular-nums">
            {steps ? wide > 0 && Array.from({ length: steps + 1 }, (_, i) => <span key={i} className="absolute -translate-x-1/2" style={{ left: x(min + i) }}>{show(min + i, field)}</span>) : <><span className="absolute start-0">{show(min, field)}</span><span className="absolute end-0">{show(min + span, field)}</span></>}
          </div>
          {usual && <p className="text-center text-sm text-muted">{a === b ? fill(t.stats.usualOne, { a: show(a, field) }) : fill(t.stats.usual, { a: show(a, field), b: show(b, field) })}</p>}
        </>
      )}
    </section>
  );
}

// One number on each map. The line in the middle is the average of all games; a small gap is drawn small
export function OnMaps({ list, field, who, on, onMap }: { list: Played[]; field: Field; who: string; on?: string; onMap: (id: string) => void }) {
  const avg = overall(list.map((p) => p.game), field, who);
  const rows = statMaps.map((m) => { const of = list.filter((p) => p.game.map === m.id); return { id: m.id, name: m.name, of, open: () => onMap(m.id), v: overall(of.map((p) => p.game), field, who) }; }).filter((r) => r.of.length || maps.some((m) => m.id === r.id)); // Sanhok and Vikendi only where you played them
  const got = rows.map((r) => r.v).filter((v): v is number => v !== null), most = Math.max(1, ...rows.map((r) => r.of.length));
  const far = Math.max((avg ?? 0) * 0.15, ...got.map((v) => Math.abs(v - (avg ?? 0)))) || 1, x = (v: number) => 48 + ((v - (avg ?? 0)) / far) * 38;
  return (
    <section aria-labelledby="on-maps" className="min-w-0">
      <Head id="on-maps" name={t.stats.onMaps} info={t.stats.onMapsInfo} />
      <Readout>{avg === null ? "" : fill(t.stats.onMapsNote, { n: show(avg, field, false, true) })}</Readout>
      <ul className="mt-2">
        {rows.map((r) => (
          <li key={r.id} className="border-t border-line">
            <button disabled={!r.of.length} aria-pressed={on === undefined ? undefined : on === r.id} onClick={r.open} className="group flex min-h-13 w-full items-center gap-3 text-start transition-colors enabled:hover:bg-panel disabled:opacity-50 aria-pressed:bg-line!">
              <span className="relative size-9 shrink-0 overflow-hidden rounded-md"><Image src={mapArt[r.id]} alt="" fill sizes="36px" className="object-cover" /></span>
              <span className="w-26 shrink-0 leading-tight"><b className="block truncate group-enabled:group-hover:text-accent group-aria-pressed:text-accent">{r.name}</b><span className="text-sm text-muted">{r.of.length === 1 ? t.stats.oneGame : fill(t.stats.manyGames, { n: r.of.length })}</span></span>
              <span dir="ltr" className="relative h-10 min-w-0 flex-1">
                {avg !== null && <span aria-hidden className="absolute inset-y-0 border-s border-dashed border-text/50" style={{ left: `${x(avg)}%` }} />}
                {r.v !== null && <>
                  <span aria-hidden className={`absolute top-1/2 -translate-1/2 rounded-full ring-2 ring-bg transition-[left] duration-300 ${r.v >= (avg ?? 0) ? "bg-accent" : "bg-muted"}`} style={{ left: `${x(r.v)}%`, width: 10 + (r.of.length / most) * 12, height: 10 + (r.of.length / most) * 12 }} />
                  <b className={`absolute top-1/2 -translate-y-1/2 tabular-nums ${x(r.v) > 48 ? "-translate-x-full pe-4.5" : "ps-4.5"}`} style={{ left: `${x(r.v)}%` }}><span className="bg-bg/80 px-0.5">{show(r.v, field, false, true)}</span></b>
                </>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Where the games ended: won, top 5, top 10 or lower
export function Places({ list }: { list: Played[] }) {
  const at = list.flatMap((p) => p.game.place ?? []), rows = PLACES();
  if (!at.length) return null;
  const n = rows.map(([, a, b]) => at.filter((x) => x >= a && x <= b).length), most = Math.max(...n);
  return (
    <section aria-labelledby="places" className="min-w-0">
      <Head id="places" name={t.stats.places} info={t.stats.placesInfo} />
      <dl className="mt-4 grid gap-2">
        {rows.map(([name], i) => (
          <div key={name} className="flex h-9 items-center gap-3">
            <dt className="w-20 shrink-0 text-muted">{name}</dt>
            <dd className="flex min-w-0 flex-1 items-center gap-3"><span aria-hidden className={`h-5 shrink-0 rounded-e ${i ? "bg-edge" : "bg-accent"}`} style={{ width: `${(n[i] / most) * 70}%` }} /><span className="whitespace-nowrap"><b className="tabular-nums">{n[i]}</b> <span className="text-sm text-muted">{Math.round((n[i] / at.length) * 100)}%</span></span></dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
