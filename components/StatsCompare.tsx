"use client";

import { t } from "@/lib/i18n";
import { usePref } from "@/lib/prefs";
import { FIELDS } from "@/lib/readCard";
import { type Kind, type Played, dayName, fill, mapName, monthName, overall, show, today } from "@/lib/stats";
import { teamFace } from "@/lib/faces";
import { Key } from "./HandKeys";
import Info from "./Info";
import { Badge } from "./StatsFace";
import Shape, { type Side, tone, topOf, valuesOf } from "./StatsShape";

const seg = (on: boolean) => `min-h-11 rounded-lg border px-4 font-bold transition-colors ${on ? "border-accent bg-line text-accent" : "border-edge hover:border-accent"}`;
const rating = (s: Side) => overall(s.games, "rating", s.who);

// Everyone who played, best average rating of the game first
export function StatsPlayers({ sides, onPick }: { sides: Side[]; onPick: (id: string) => void }) {
  const list = [...sides].sort((a, b) => (rating(b) ?? -1) - (rating(a) ?? -1)), top = topOf(list.map(valuesOf));
  return (
    <>
      <ol className="mt-6 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,15rem),1fr))]">
        {list.map((s, i) => (
          <li key={s.id} className={`group relative flex flex-col rounded-xl border bg-panel p-4 transition-colors hover:border-accent ${i ? "border-line" : "border-accent/60"}`}>
            <div className="flex items-start justify-between gap-3">
              <Badge id={s.id} className="h-16 w-13" />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted">{i ? `#${i + 1}` : t.stats.bestPlayer}</p>
                <h3 className="display truncate text-2xl leading-tight group-hover:text-accent"><button className="max-w-full truncate" onClick={() => onPick(s.id)}>{s.name}<span className="sr-only">, {t.stats.views.compare}</span><span className="absolute inset-0" /></button></h3>
              </div>
              <p className="shrink-0 text-right"><b className={`display block text-4xl leading-none tabular-nums ${i ? "" : "text-accent"}`}>{show(rating(s), "rating", false, true)}</b><span className="text-sm text-muted">{t.stats.fields.rating}</span></p>
            </div>
            <Shape shapes={[{ values: valuesOf(s), color: tone.a }]} top={top} label={`${s.name}: ${t.stats.shape}`} className="mx-auto mt-3 w-full max-w-64" />
            <dl className="mt-3 grid grid-cols-3 border-t border-line pt-3 text-center">
              {(["elims", "damage", "survived"] as const).map((f) => <div key={f} className="flex flex-col-reverse"><dt className="text-sm text-muted">{t.stats.fields[f]}</dt><dd className="font-bold tabular-nums">{show(overall(s.games, f, s.who), f, false, s.games.length > 1)}</dd></div>)}
            </dl>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm text-muted">{t.stats.shapeNote}</p>
    </>
  );
}

export const SETS = ["games", "days", "scrim", "tournament", "months", "maps"] as const;
export type Sets = Record<(typeof SETS)[number], Side[]>;

// Everything you can put next to each other. Scrims and tournaments are never added up: a day with both is there twice
export function setsOf(list: Played[], everyMap: Played[], first: Kind, who: string): Sets {
  const back = [...list].reverse(), day = (d: string) => dayName(d, { day: "numeric", month: "short", ...(d.slice(0, 4) === today().slice(0, 4) ? {} : { year: "numeric" }) });
  const by = (from: Played[], set: string, key: (p: Played) => string, name: (p: Played) => string) => {
    const all = [...Map.groupBy(from.filter(key), (p) => `${set}:${p.meet.kind}:${key(p)}`)].map(([id, of]) => ({ id, name: name(of[0]), who, kind: of[0].meet.kind, games: of.map((p) => p.game) }));
    return all.map((s) => (all.some((o) => o !== s && o.name === s.name) ? { ...s, name: `${s.name}, ${t.stats.pages[s.kind].toLowerCase()}` } : s)).sort((a, b) => Number(b.kind === first) - Number(a.kind === first));
  };
  const events = (kind: Kind) => by(back.filter((p) => p.meet.kind === kind), "event", (p) => p.meet.name.toLowerCase(), (p) => p.meet.name);
  const label = (p: Played) => [fill(t.stats.gameN, { n: p.n }), mapName(p.game.map), day(p.game.date)].filter(Boolean).join(", "), same = Map.groupBy(back, label);
  return {
    games: back.map((p) => ({ id: `game:${p.game.id}`, name: same.get(label(p))!.length > 1 ? `${label(p)}, ${p.meet.name}` : label(p), who, games: [p.game] })),
    days: by(back, "day", (p) => p.game.date, (p) => day(p.game.date)),
    scrim: events("scrim"), tournament: events("tournament"),
    months: by(back, "month", (p) => p.game.date.slice(0, 7), (p) => monthName(p.game.date.slice(0, 7))),
    maps: by(everyMap, "map", (p) => p.game.map, (p) => mapName(p.game.map)),
  };
}
const setNames = { ...t.stats.versus, scrim: t.stats.pages.scrim, tournament: t.stats.pages.tournament };
type What = keyof typeof setNames;

export type CompareProps = {
  solo?: boolean; players: Side[]; teams: Side[]; sets: Sets; game?: string; more: boolean; mapped: boolean; whos: { id: string; name: string }[]; onWho: (id: string) => void; onGame: (id?: string) => void;
};
// Which two stand next to each other now. The export uses the same two
export function useCompare({ solo, players, teams, sets, game, onGame }: CompareProps) {
  const [kept, setWhat] = usePref<What>("stats.compare", "players"), what = solo && (kept === "players" || kept === "teams") ? "games" : kept; // "Just me" shows nobody else
  const people = what === "players" || what === "teams";
  const [oneLeft, keepOne] = usePref(`stats.left.${people ? what : "players"}`, ""), [oneRight, setOne] = usePref(`stats.right.${people ? what : "players"}`, "");
  const [anyLeft, keepAny] = usePref("stats.left.any", ""), [anyRight, setAny] = usePref("stats.right.any", "");
  const [keptLeft, keepLeft, right, setRight] = people ? [oneLeft, keepOne, oneRight, setOne] : [anyLeft, keepAny, anyRight, setAny];
  // the game that is open on the page is always the first of the two
  const left = what === "games" && game ? `game:${game}` : keptLeft, setLeft = (id: string) => { if (!people) onGame(id.startsWith("game:") ? id.slice(5) : undefined); keepLeft(id); };
  const own = what === "players" ? players : what === "teams" ? teams : sets[what], all = people ? own : SETS.flatMap((k) => sets[k]);
  const a = all.find((s) => s.id === left) ?? own.find((s) => s.id !== right) ?? own[0], b = all.find((s) => s.id === right && s !== a) ?? own.find((s) => s !== a) ?? (people || !a ? undefined : all.find((s) => s !== a)); // only one day so far: next to a game
  const turn = (k: What) => {
    if (k !== "players" && k !== "teams") { if (k !== "games") onGame(undefined); keepAny(sets[k][0]?.id ?? ""); setAny(sets[k][1]?.id ?? ""); }
    setWhat(k);
  };
  const on = (k: What) => k === what && (people || !a || (own.includes(a) && (own.length < 2 || own.includes(b!))));
  const many = [a, b].some((s) => s && s.games.length > 1);
  const pick = (id: string, mine: Side, other: Side, set: (v: string) => void, setOther: (v: string) => void) => { if (id === other.id) setOther(mine.id); set(id); }; // the same one twice: they swap
  return { a, b, all, own, people, what, many, setLeft, setRight, turn, on, pick };
}

// Any two things, number by number: players, teams, games, days, scrims, tournaments, months or maps.
// The buttons put two of a kind there, the lists hold everything, so a day can also stand next to a whole tournament
export default function StatsCompare(props: CompareProps) {
  const { solo, sets, more, mapped, whos, onWho } = props, { a, b, all, own, people, what, many, setLeft, setRight, turn, on, pick } = useCompare(props);
  const names = (side: "a" | "b") => {
    const mine = side === "a" ? a : b!, other = side === "a" ? b! : a;
    return (
      <label className={`block min-w-0 ${side === "b" ? "text-right" : ""}`}>
        <span className="sr-only">{side === "a" ? t.stats.first : t.stats.second}</span>
        <span className={`flex items-center gap-3 ${side === "b" ? "flex-row-reverse" : ""}`}>
        {people && <Badge id={what === "teams" ? teamFace(mine.id === "mine" ? "" : mine.id) : mine.id} className="h-14 w-12" />}
        <select value={mine.id} onChange={(e) => (side === "a" ? pick(e.target.value, mine, other, setLeft, setRight) : pick(e.target.value, mine, other, setRight, setLeft))}
          className={`display h-14 lg:[@media(max-height:700px)]:h-11 w-full min-w-0 truncate rounded-lg border-2 bg-bg px-3 text-2xl outline-none md:text-3xl ${side === "a" ? "border-accent text-accent" : "border-link text-link"}`}>
          {people ? all.map((s) => <option key={s.id} value={s.id} className="text-text">{s.name}</option>)
            : SETS.filter((k) => sets[k].length).map((k) => <optgroup key={k} label={setNames[k]} className="font-sans text-base text-text">{sets[k].map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>)}
        </select>
        </span>
        <span className="mt-1.5 lg:[@media(max-height:700px)]:mt-0.5 block text-sm text-muted">{s1(mine.games.length)}</span>
      </label>
    );
  };
  return (
    <div className="relative mt-4 lg:[@media(max-height:700px)]:mt-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex min-w-0 max-w-full items-center gap-2">
          <Key k="A" />
          <div role="group" data-keys="row" aria-label={t.stats.views.compare} className="flex min-w-0 gap-1.5 overflow-x-auto [scrollbar-width:none]">
            {([...(solo ? [] : ["players", "teams"] as const), ...SETS]).map((k) => <button key={k} aria-pressed={on(k)} onClick={() => turn(k)} className={`${seg(on(k))} shrink-0 px-3! -outline-offset-2`}>{setNames[k]}</button>)}
          </div>
          <Key k="D" />
        </div>
        {!solo && <select aria-label={t.stats.player} value={people ? "" : whos.some((p) => p.id === a?.who) ? a!.who : ""} onChange={(e) => onWho(e.target.value)} className={`h-11 rounded-lg border border-edge bg-bg px-3 font-bold outline-none hover:border-accent focus:border-accent ${people ? "invisible max-sm:hidden" : ""}`}><option value="">{t.stats.team}</option>{whos.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
      </div>
      {!a || !b ? <p className="max-w-[56ch] pt-8 text-lg text-muted">{!people ? (mapped ? t.stats.noneMap : t.stats.noneYet) : what === "teams" ? (more ? t.stats.oneTeamHere : t.stats.needTeams) : t.stats.needPlayers}</p> : (
        <div className="mt-4 grid items-center gap-x-10 gap-y-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <div className="min-w-0">
            <div className="grid grid-cols-2 gap-3 md:gap-6">{names("a")}{names("b")}</div>
            <ul className="mt-4 lg:[@media(max-height:700px)]:mt-1">
              {FIELDS.map((f) => {
                const x = overall(a.games, f, a.who), y = overall(b.games, f, b.who), max = Math.max(x ?? 0, y ?? 0) || 1;
                const bar = (v: number | null, side: "a" | "b") => <span aria-hidden className="block h-2.5 overflow-hidden bg-line"><span className={`block size-full transition-transform duration-300 ease-out ${side === "a" ? "origin-right bg-accent" : "origin-left bg-link"}`} style={{ transform: `scaleX(${(v ?? 0) / max})` }} /></span>;
                const num = (v: number | null, o: number | null, side: "a" | "b") => <span className={`display text-2xl leading-none tabular-nums md:text-3xl ${side === "b" ? "text-right" : ""} ${v !== null && v > (o ?? -1) ? "" : "text-muted"}`}>{show(v, f, false, many)}</span>;
                return (
                  <li key={f} className="grid min-h-11 grid-cols-[4rem_minmax(0,1fr)_5rem_minmax(0,1fr)_4rem] items-center gap-2 border-t border-line lg:[@media(max-height:700px)]:min-h-8 md:grid-cols-[5.5rem_minmax(0,1fr)_6rem_minmax(0,1fr)_5.5rem] md:gap-4">
                    {num(x, y, "a")}{bar(x, "a")}<span className="text-center text-sm text-muted">{t.stats.fields[f]}</span>{bar(y, "b")}{num(y, x, "b")}
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="relative">
            <Shape shapes={[{ values: valuesOf(a), color: tone.a }, { values: valuesOf(b), color: tone.b }]} top={topOf([valuesOf(a), valuesOf(b)])} label={`${a.name}, ${b.name}: ${t.stats.shape}`} className="mx-auto w-full max-w-80" />
            <div className="absolute right-0 top-0"><Info right about={t.stats.shapeName} text={t.stats.shapeInfoTwo} /></div>
          </div>
        </div>
      )}
      {a && b && <p className="mt-4 text-sm text-muted">{people ? t.stats.compareNote : own.length < 2 ? (mapped ? t.stats.needTwoMap : t.stats.needTwo) : many ? t.stats.compareAny : t.stats.compareGames}</p>}
    </div>
  );
}
const s1 = (n: number) => (n === 1 ? t.stats.oneGame : t.stats.manyGames.replace("{n}", String(n)));
