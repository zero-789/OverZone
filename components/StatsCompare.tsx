"use client";

import { locale, t } from "@/lib/i18n";
import { usePref } from "@/lib/prefs";
import { FIELDS } from "@/lib/readCard";
import { EACH, type Kind, type Played, dayName, fill, mapName, monthName, numberOf, overall, show, today } from "@/lib/stats";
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
              <p className="shrink-0 text-end"><b className={`display block text-4xl leading-none tabular-nums ${i ? "" : "text-accent"}`}>{show(rating(s), "rating", false, true)}</b><span className="text-sm text-muted">{t.stats.fields.rating}</span></p>
            </div>
            <Shape shapes={[{ values: valuesOf(s), color: tone.a }]} top={top} label={`${s.name}: ${t.stats.shape}`} className="mx-auto mt-3 w-full max-w-64 max-sm:hidden" />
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
    return all.map((s) => (all.some((o) => o !== s && o.name === s.name) ? { ...s, name: `${s.name}, ${t.stats.pages[s.kind].toLocaleLowerCase(locale("en"))}` } : s)).sort((a, b) => Number(b.kind === first) - Number(a.kind === first));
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
const setNames = () => ({ games: t.stats.versus.games, days: t.stats.versus.days, months: t.stats.versus.months, maps: t.stats.versus.maps, scrim: t.stats.pages.scrim, tournament: t.stats.pages.tournament });
type What = "players" | "teams" | "mixed" | (typeof SETS)[number];

export type CompareProps = {
  solo?: boolean; players: Side[]; teams: Side[]; sets: Sets; game?: string; more: boolean; mapped: boolean; whos: { id: string; name: string }[]; onWho: (id: string) => void; onGame: (id?: string) => void;
};
// Which two stand next to each other now. The export uses the same two
export function useCompare({ solo, players, teams, sets, game, onGame }: CompareProps) {
  const [kept, setWhat] = usePref<What>("stats.compare", "players"), what: What = solo && (kept === "players" || kept === "teams") ? "mixed" : kept; // "Just me" shows no other player
  const mixed = what === "mixed", people = mixed || what === "players" || what === "teams";
  const [oneLeft, keepOne] = usePref(`stats.left.${people ? what : "players"}`, ""), [oneRight, setOne] = usePref(`stats.right.${people ? what : "players"}`, "");
  const [anyLeft, keepAny] = usePref("stats.left.any", ""), [anyRight, setAny] = usePref("stats.right.any", "");
  const [keptLeft, keepLeft, right, setRight] = people ? [oneLeft, keepOne, oneRight, setOne] : [anyLeft, keepAny, anyRight, setAny];
  // the game that is open on the page is always the first of the two
  const left = what === "games" && game ? `game:${game}` : keptLeft, setLeft = (id: string) => { if (!people) onGame(id.startsWith("game:") ? id.slice(5) : undefined); keepLeft(id); };
  // a player next to a team: the team per player is the fair one, so it comes first
  const against = teams.flatMap((s) => [{ ...s, id: `each:${s.id}`, name: fill(t.stats.perPlayer, { name: s.name }), who: EACH }, s]);
  const own = mixed || what === "players" ? players : what === "teams" ? teams : sets[what], all = people ? own : SETS.flatMap((k) => sets[k]), others = mixed ? against : all;
  const a = all.find((s) => s.id === left) ?? own.find((s) => s.id !== right) ?? own[0];
  const b = mixed ? against.find((s) => s.id === right) ?? against.find((s) => a && s.games.some((g) => a.games.includes(g))) ?? against[0]
    : all.find((s) => s.id === right && s !== a) ?? own.find((s) => s !== a) ?? (people || !a ? undefined : all.find((s) => s !== a)); // only one day so far: next to a game
  // games and days: two days, or two games while there is only one day. The lists hold the rest
  const turn = (k: "players" | "teams" | "mixed" | "any") => {
    if (k !== "any") return setWhat(k);
    if (!people) return;
    const from = game || sets.days.length < 2 ? "games" : "days";
    if (from === "days") onGame(undefined);
    keepAny(sets[from][0]?.id ?? ""); setAny(sets[from][1]?.id ?? "");
    setWhat(from);
  };
  const many = mixed || [a, b].some((s) => s && s.games.length > 1);
  const pick = (id: string, mine: Side, other: Side, set: (v: string) => void, setOther: (v: string) => void) => { if (id === other.id) setOther(mine.id); set(id); }; // the same one twice: they swap
  return { a, b, all, others, own, people, mixed, what, many, setLeft, setRight, turn, pick };
}

// Any two things, number by number: players, teams, games, days, scrims, tournaments, months or maps.
// "Games and days" is one button: its lists hold everything, so a day can also stand next to a whole tournament
export default function StatsCompare(props: CompareProps) {
  const { solo, sets, more, mapped, whos, onWho } = props, { a, b, all, others, own, people, mixed, what, many, setLeft, setRight, turn, pick } = useCompare(props);
  // how much of the team's damage is from this player, in the games they played for it
  const together = mixed && a && b ? b.games.filter((g) => g.rows.some((r) => r.p === a.who)) : [], damage = (who: string) => together.reduce((n, g) => n + (numberOf(g, "damage", who) ?? 0), 0);
  const names = (side: "a" | "b") => {
    const mine = side === "a" ? a : b!, other = side === "a" ? b! : a;
    return (
      <label className={`block min-w-0 ${side === "b" ? "text-end" : ""}`}>
        <span className="sr-only">{side === "a" ? t.stats.first : t.stats.second}</span>
        <span className={`flex items-center gap-3 ${side === "b" ? "flex-row-reverse" : ""}`}>
        {people && <Badge id={what === "teams" || (mixed && side === "b") ? teamFace(mine.id.replace(/^each:/, "").replace(/^mine$/, "")) : mine.id} className="h-14 w-12 max-sm:hidden" />}
        <select value={mine.id} onChange={(e) => (side === "a" ? pick(e.target.value, mine, other, setLeft, setRight) : pick(e.target.value, mine, other, setRight, setLeft))}
          className={`display h-14 lg:[@media(max-height:700px)]:h-11 w-full min-w-0 truncate rounded-lg border-2 bg-bg px-3 text-2xl outline-none max-sm:h-12 max-sm:px-2 max-sm:text-xl md:text-3xl ${side === "a" ? "border-accent text-accent" : "border-link text-link"}`}>
          {people ? (side === "a" ? all : others).map((s) => <option key={s.id} value={s.id} className="text-text">{s.name}</option>)
            : SETS.filter((k) => sets[k].length).map((k) => <optgroup key={k} label={setNames()[k]} className="font-sans text-base text-text">{sets[k].map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>)}
        </select>
        </span>
        <span className="mt-1.5 lg:[@media(max-height:700px)]:mt-0.5 block text-sm text-muted">{s1(mine.games.length)}</span>
      </label>
    );
  };
  return (
    <div className="relative mt-4 lg:[@media(max-height:700px)]:mt-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex min-w-0 max-w-full items-center gap-2 max-sm:w-full">
          <Key k="A" />
          <div role="group" data-keys="row" aria-label={t.stats.views.compare} className="grid min-w-0 flex-1 grid-cols-2 gap-1.5 sm:flex">
            {([...(solo ? [] : ["players"] as const), "mixed", ...(solo ? [] : ["teams"] as const), "any"] as const).map((k) => { const on = k === "any" ? !people : k === what; return <button key={k} aria-pressed={on} onClick={() => turn(k)} className={`${seg(on)} px-3!`}>{k === "mixed" && solo ? t.stats.versus.meMixed : t.stats.versus[k]}</button>; })}
          </div>
          <Key k="D" />
        </div>
        {!solo && <select aria-label={t.stats.player} value={people ? "" : whos.some((p) => p.id === a?.who) ? a!.who : ""} onChange={(e) => onWho(e.target.value)} className={`h-11 rounded-lg border border-edge bg-bg px-3 font-bold outline-none hover:border-accent focus:border-accent ${people ? "invisible max-sm:hidden" : ""}`}><option value="">{t.stats.team}</option>{whos.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
      </div>
      {!a || !b ? <p className="max-w-[56ch] pt-8 text-lg text-muted">{!people ? (mapped ? t.stats.noneMap : t.stats.noneYet) : what === "teams" ? (more ? t.stats.oneTeamHere : t.stats.needTeams) : mixed ? t.stats.none : t.stats.needPlayers}</p> : (
        <div className="mt-4 grid items-center gap-x-10 gap-y-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <div className="min-w-0">
            <div className="grid grid-cols-2 gap-3 md:gap-6">{names("a")}{names("b")}</div>
            <ul className="mt-4 lg:[@media(max-height:700px)]:mt-1">
              {FIELDS.map((f) => {
                const x = overall(a.games, f, a.who), y = overall(b.games, f, b.who), max = Math.max(x ?? 0, y ?? 0) || 1;
                const bar = (v: number | null, side: "a" | "b") => <span aria-hidden className="block h-2.5 overflow-hidden bg-line"><span className={`block size-full transition-transform duration-300 ease-out ${side === "a" ? "origin-right bg-accent" : "origin-left bg-link"}`} style={{ transform: `scaleX(${(v ?? 0) / max})` }} /></span>;
                const num = (v: number | null, o: number | null, side: "a" | "b") => <span className={`display text-2xl leading-none tabular-nums md:text-3xl ${side === "b" ? "text-end" : ""} ${v !== null && v > (o ?? -1) ? "" : "text-muted"}`}>{show(v, f, false, many)}</span>;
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
            <div className="absolute end-0 top-0"><Info right about={t.stats.shapeName} text={t.stats.shapeInfoTwo} /></div>
          </div>
        </div>
      )}
      {a && b && <p className="mt-4 text-sm text-muted">{mixed && damage("") > 0 && <b className="text-text">{fill(t.stats.shareNote, { name: a.name, n: Math.round((damage(a.who) / damage("")) * 100) })} </b>}{people ? t.stats.compareNote : own.length < 2 ? (mapped ? t.stats.needTwoMap : t.stats.needTwo) : many ? t.stats.compareAny : t.stats.compareGames}</p>}
    </div>
  );
}
const s1 = (n: number) => (n === 1 ? t.stats.oneGame : t.stats.manyGames.replace("{n}", String(n)));
