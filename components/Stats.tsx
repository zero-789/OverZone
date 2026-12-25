"use client";

import Link from "@/components/Link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cloudFlush } from "@/lib/cloud";
import { faceOf, profilesOf, teamFace, teamsOf } from "@/lib/faces";
import { t } from "@/lib/i18n";
import { maps } from "@/lib/maps";
import { usePref } from "@/lib/prefs";
import { FIELDS, type Field } from "@/lib/readCard";
import { type Game, type Kind, type Meet, type Played, type Player, dayName, fill, hrefOf, listMeets, listPlayers, mapName, monthName, overall, playedOf, saveMeet, savePlayers, show } from "@/lib/stats";
import { useKeys } from "@/lib/useKeys";
import { Key } from "./HandKeys";
import Icon from "./Icons";
import StatsCompare, { type CompareProps, StatsPlayers, setsOf } from "./StatsCompare";
import { TeamLogo, TeamPick } from "./StatsFace";
import StatsExport from "./StatsExport";
import { EveryGame, Form, OnMaps, Places } from "./StatsCharts";
import { Fields, GameCards, WhoGotWhat, colsOf, tint } from "./StatsGames";
import type { Side } from "./StatsShape";
import StatsAdd, { FileButton, useFiles } from "./StatsAdd";

type Scope = { month: string; date?: string; meet?: string; game?: string }; // month "" = all time
type View = "overview" | "games" | "charts" | "players" | "compare";
type Adding = { files: File[]; into?: Meet };

const games = (n: number) => (n === 1 ? t.stats.oneGame : fill(t.stats.manyGames, { n }));
const seg = (on: boolean) => `min-h-11 rounded-lg border px-3 font-bold transition-colors ${on ? "border-accent bg-line text-accent" : "border-edge hover:border-accent"}`;
const pick = "h-11 rounded-lg border border-edge bg-bg px-3 font-bold outline-none hover:border-accent focus:border-accent";
const placeText = (g: Game) => (g.place ? `#${g.place}${g.teams ? `/${g.teams}` : ""}` : "–");

// All scrims, or all tournaments. What you look at (month, day, scrim, game) is in the address, so Back and a refresh keep it
export default function Stats({ kind }: { kind: Kind }) {
  const router = useRouter(), q = useSearchParams();
  const [meets, setMeets] = useState(listMeets);
  const [players, setPlayers] = useState(listPlayers);
  const [mapPref, setMap] = usePref("stats.map", "");
  const [who, setWho] = usePref("stats.who", "");
  const [field, setField] = usePref<Field>("stats.field", "damage");
  const [viewPref, setView] = usePref<View>("stats.view", "overview");
  const [team, setTeam] = usePref("stats.team", "");
  const [as, setAs] = usePref<"team" | "me">("stats.as", "team");
  const [mePref] = usePref("stats.me", "");
  const [, setLeft] = usePref("stats.left.players", "");
  const [, setCompare] = usePref("stats.compare", "players");
  const [total, setTotal] = usePref("stats.total", false);
  const [adding, setAdding] = useState<Adding | null>(null);
  const [all, setAll] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [err, setErr] = useState("");

  const shown = meets.filter((m) => m.kind === kind), base = playedOf(shown);
  // "Just me": only the games you played in, and only your numbers
  const myId = profilesOf(players, mePref).me, me = as === "me" ? myId : "";
  const VIEWS: View[] = me ? ["overview", "games", "charts", "compare"] : ["overview", "games", "charts", "players", "compare"], view = VIEWS.includes(viewPref) ? viewPref : "overview";
  const isMine = (p: Played) => (me ? p.game.rows.some((r) => r.p === me) : (p.game.team ?? "") === mine);
  const teamLists = teamsOf(base.map((p) => p.game.team ?? "")), teamNames = [...teamLists.own, ...teamLists.others], mine = teamLists.pick(team);
  // no address: the newest month
  const asked = { meet: shown.find((m) => m.id === q.get("meet"))?.id, game: q.get("game") ?? undefined }, day = q.get("date") ?? undefined;
  const own = base.filter(isMine), newest = (asked.meet && [...own].reverse().find((p) => p.meet.id === asked.meet) || own.at(-1))?.game.date.slice(0, 7) ?? "";
  const month = q.get("month") ?? newest;
  const scope: Scope = { month: month === "all" ? "" : month, date: day, ...asked };
  const go = (s: Scope) => {
    setAll(false);
    const to = new URLSearchParams();
    if (s.month !== newest || !s.meet) to.set("month", s.month || "all");
    if (s.date) to.set("date", s.date);
    if (s.meet) to.set("meet", s.meet);
    if (s.game) to.set("game", s.game);
    if (`?${to}` !== location.search) history.pushState(null, "", `?${to}`);
  };
  const add = (a: Adding) => { setErr(""); setAdding(a); };
  const close = () => setAdding(null);

  const within = (p: Played) => (scope.meet ? p.meet.id === scope.meet : scope.date ? p.game.date === scope.date : p.game.date.startsWith(scope.month));
  // the map you picked stays picked, but where nobody played on it (or the opened game is on another one) all maps count: never an empty page
  const asking = own.find((p) => p.game.id === scope.game && within(p));
  const map = mapPref && (asking ? asking.game.map === mapPref : own.some((p) => within(p) && p.game.map === mapPref)) ? mapPref : "";
  const pickMap = (id: string) => { if (id && asking && asking.game.map !== id) go({ ...scope, game: undefined }); setMap(id); };
  // a picked game narrows the page to that one; its neighbours stay one step away
  const pool = base.filter((p) => !map || p.game.map === map);
  const every = pool.filter(isMine);
  const months = [...new Set(every.map((p) => p.game.date.slice(0, 7)))];
  const inMonth = every.filter((p) => p.game.date.startsWith(scope.month));
  const near = every.filter(within), at = near.findIndex((p) => p.game.id === scope.game), game = near[at] as Played | undefined;
  const step = (by: number) => {
    const to = at < 0 ? near.at(by > 0 ? 0 : -1) : near[at + by];
    if (to) go({ ...scope, game: to.game.id });
    return !!to;
  };
  const dropping = useFiles((f) => { if (!adding) add({ files: f, into: meets.find((m) => m.id === scope.meet) }); });
  useKeys(!adding, (k) => {
    if (k === "n") add({ files: [], into: meets.find((m) => m.id === scope.meet) });
    else if (k === "ArrowLeft" || k === "ArrowRight") return step(k === "ArrowRight" ? 1 : -1);
    else if (k === "Escape" && game) go({ ...scope, game: undefined });
    else if (VIEWS[Number(k) - 1]) setView(VIEWS[Number(k) - 1]);
    else return false;
    return true;
  });
  // the picked game stays in sight in the row of games. Only that row moves, never the page
  const strip = useRef<HTMLDivElement>(null), picked = game?.game.id;
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>("[aria-pressed=true]"), box = strip.current;
    if (el && box) box.scrollTo({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2 });
  }, [picked, adding, map]);

  const gameText = (p: Played) => `${p.meet.name}, ${fill(t.stats.gameN, { n: p.n })}`;
  if (adding)
    return (
      <StatsAdd {...adding} meets={meets} players={players} onClose={close} onSave={(m, people) => {
        if (people !== players) { setPlayers(people); savePlayers(people); }
        setMeets((x) => [...x.filter((y) => y.id !== m.id), m]); saveMeet(m); void cloudFlush();
        setAdding(null);
        setTeam(teamsOf(m.games.map((g) => g.team ?? "")).pick(team));
        setMap(""); setWho(""); setView("overview"); // new games always open on the overview
        if (kind === m.kind) go({ month: m.games.at(-1)!.date.slice(0, 7), meet: m.id }); else router.push(hrefOf(m, m.games.length > 1 ? "" : m.games.at(-1)!.id));
      }} />
    );

  const noMap = (game ? [game] : own.filter(within)).filter((p) => !p.game.map); // saved before the map was asked for
  const list = game ? [game] : near;
  // Compare looks at everything you have, also outside this month and in tournaments
  const anyOwn = playedOf(meets).filter(isMine), squad = players.filter((p) => anyOwn.some((x) => x.game.rows.some((r) => r.p === p.id))), anyWho = me || (squad.some((p) => p.id === who) ? who : "");
  const byMeet = new Set(near.map((p) => p.meet.id)).size > 1, cols = colsOf(near, byMeet ? "meet" : "game");
  // all teams, for Compare. One game: the same game of the other teams
  const inScope = pool.filter((p) => (game ? p.meet === game.meet && p.game.date === game.game.date && p.n === game.n : within(p))).map((p) => p.game);
  const days = [...new Set(inMonth.map((p) => p.game.date))].reverse();
  const meet = meets.find((m) => m.id === scope.meet);
  const older = months.filter((m) => m < scope.month).at(-1), newer = months.find((m) => m > scope.month);
  const here = players.filter((p) => (!me || p.id === me) && list.some((x) => x.game.rows.some((r) => r.p === p.id))); // always in the same order, so a row never jumps away under a click
  const one = me || (here.some((p) => p.id === who) ? who : ""); // someone who didn't play here: the whole team
  const whoName = here.find((p) => p.id === one)?.name ?? t.stats.team;
  const all_ = list.map((x) => x.game);
  const placed = all_.filter((g) => g.place), wins = placed.filter((g) => g.place === 1).length;
  const dates = [...new Set(near.map((p) => p.game.date))];
  const head = game ? `${game.meet.name}, ${fill(t.stats.gameN, { n: game.n })}` : meet ? meet.name : scope.date ? dayName(scope.date, { weekday: "long", day: "numeric", month: "long" }) : scope.month ? monthName(scope.month) : t.stats.allTime;
  const short = { day: "numeric", month: "short" } as const;
  const facts = (game ? [t.stats.kind[game.meet.kind], dayName(game.game.date), mapName(game.game.map), game.game.place && `${t.stats.place} ${placeText(game.game)}`]
    : [meet && t.stats.kind[meet.kind], meet && dates.length && (dates.length > 1 ? `${dayName(dates[0], short)} – ${dayName(dates.at(-1)!, short)}` : dayName(dates[0])), games(near.length)]).concat(mine).filter(Boolean).join(", ");
  const sideOf = (p: Player, of: Game[]): Side => ({ id: p.id, name: p.name, who: p.id, games: of.filter((g) => g.rows.some((r) => r.p === p.id)) });
  const ranked = here.map((p) => sideOf(p, all_)).sort((a, b) => (overall(b.games, "rating", b.who) ?? -1) - (overall(a.games, "rating", a.who) ?? -1));
  const everyone = players.map((p) => sideOf(p, inScope)).filter((s) => s.games.length);
  const teams = teamNames.map((n): Side => ({ id: n || "mine", name: n || t.stats.myTeam, who: "", games: inScope.filter((g) => (g.team ?? "") === n) })).filter((s) => s.games.length);
  const sums = game ? [[t.stats.place, placeText(game.game)], [t.stats.map, mapName(game.game.map) || "–"], ...(ranked.length > 1 ? [[t.stats.bestPlayer, ranked[0].name]] : [])] : [[t.stats.games, String(list.length)], ...(placed.length ? [[t.stats.winsShort, String(wins)], [t.stats.avgPlaceShort, `#${(placed.reduce((a, g) => a + g.place!, 0) / placed.length).toLocaleString("en-US", { maximumFractionDigits: 1 })}`]] : []),
    ...(ranked.length > 1 ? [[t.stats.bestPlayer, ranked[0].name]] : [])];
  const best = (f: Field) => Math.max(...here.map((p) => overall(all_, f, p.id, total) ?? -1));

  const compare: CompareProps = {
    solo: !!me, players: everyone, teams, more: teamNames.length > 1, mapped: !!map, whos: squad, onWho: setWho, game: picked,
    sets: setsOf(anyOwn.filter((p) => !map || p.game.map === map), anyOwn, kind, anyWho),
    onGame: (id) => go({ ...scope, game: near.some((p) => p.game.id === id) ? id : undefined }),
  };
  const line = (id: string, name: string) => {
    const on = one === id;
    return (
      <tr key={id} className={on ? "bg-accent text-bg" : "border-t border-line hover:bg-panel"}>
        <th scope="row" className={`sticky left-0 z-10 p-0 text-left font-normal ${on ? "bg-accent" : "bg-bg"}`}>
          <button onClick={() => setWho(id)} aria-pressed={on} className="display block min-h-11 lg:[@media(max-height:700px)]:min-h-9 w-full max-w-44 truncate px-3 text-left text-2xl md:max-w-64">{name}</button>
        </th>
        {FIELDS.map((f) => {
          const n = overall(all_, f, id, total), top = !!id && here.length > 1 && n !== null && n > 0 && n === best(f);
          return (
            <td key={f} onClick={() => { setWho(id); setField(f); }}
              className={`cursor-pointer px-2 text-right tabular-nums ${f === field ? "display text-3xl leading-none" : "text-lg leading-none"} ${on ? "" : top ? "font-bold text-accent" : f === field ? "" : "text-muted"}`}>{show(n, f, total, all_.length > 1)}</td>
          );
        })}
      </tr>
    );
  };

  return (
    <>
    {dropping}
    <div className="grid gap-x-10 gap-y-8 px-4 pb-24 pt-6 lg:[@media(max-height:700px)]:pt-4 md:px-10 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside className="max-lg:grid max-lg:grid-cols-6 max-lg:items-center max-lg:gap-2 lg:sticky lg:top-6 lg:[@media(max-height:700px)]:top-4 lg:flex lg:max-h-[calc(100dvh-7rem)] lg:flex-col lg:self-start">
        <Link href="/stats" className="-ml-1.5 -mt-2 inline-flex min-h-9 shrink-0 items-center gap-1 self-start pr-2 max-lg:col-span-6 font-bold text-link hover:text-accent"><Icon name="chevron" className="size-5 rotate-90" />{t.stats.title}</Link>
        <h1 className="max-lg:col-span-3 display text-5xl leading-none max-sm:text-4xl short:text-4xl">{t.stats.pages[kind]}</h1>
        <div role="group" aria-label={t.stats.track} className="max-lg:col-span-3 flex shrink-0 rounded-lg border lg:mt-4 border-edge p-0.5">
          {(["team", "me"] as const).map((x) => <button key={x} aria-pressed={(x === "me") === !!me} onClick={() => { setAs(x); setWho(""); if (x === "me" && !myId) setTimeout(() => router.push("/stats")); }} className={`min-h-10 flex-1 rounded-md font-bold transition-colors ${(x === "me") === !!me ? "bg-accent text-bg" : "text-muted hover:text-accent"}`}>{x === "me" ? t.stats.trackMe : t.stats.trackTeam}</button>)}
        </div>
        <FileButton onFiles={(files) => add({ files, into: meet })} className="cta w-full shrink-0 px-4! max-sm:col-span-6 sm:max-lg:col-span-3 max-lg:min-h-12! lg:mt-3">{t.stats.add}</FileButton>
        <nav aria-label={t.stats.type} className="flex gap-1.5 max-sm:col-span-6 sm:max-lg:col-span-3 lg:mt-4">
          {(["scrim", "tournament"] as const).map((k) => <Link key={k} href={`/stats/${k}s`} aria-current={kind === k ? "page" : undefined} className={`${seg(kind === k)} inline-flex flex-1 items-center justify-center px-2!`}>{t.stats.pages[k]}</Link>)}
        </nav>
        <div className="max-lg:col-span-4 flex items-stretch rounded-lg lg:mt-3 border border-edge">
          <button disabled={!older} onClick={() => go({ month: older! })} aria-label={t.stats.prevMonth} title={t.stats.prevMonth} className="grid min-h-11 w-11 shrink-0 place-items-center hover:text-accent disabled:opacity-30"><Icon name="chevron" className="size-5 rotate-90" /></button>
          <button onClick={() => go({ month: scope.month || months.at(-1) || "" })} aria-pressed={!!scope.month && !scope.date && !scope.meet} className="min-w-0 flex-1 truncate font-bold hover:text-accent aria-pressed:text-accent">{scope.month ? monthName(scope.month) : t.stats.month}</button>
          <button disabled={!newer || !scope.month} onClick={() => go({ month: newer! })} aria-label={t.stats.nextMonth} title={t.stats.nextMonth} className="grid min-h-11 w-11 shrink-0 place-items-center hover:text-accent disabled:opacity-30"><Icon name="chevron" className="size-5 -rotate-90" /></button>
        </div>
        <button onClick={() => go({ month: "" })} aria-pressed={!scope.month && !scope.date && !scope.meet} className={`${seg(!scope.month && !scope.date && !scope.meet)} max-lg:col-span-2 w-full shrink-0 lg:mt-3`}>{t.stats.allTime}</button>
        <ul className="max-lg:col-span-6 max-lg:mt-1 grid content-start gap-3 max-lg:gap-1 max-lg:max-h-48 sm:max-lg:grid-cols-2 lg:mt-4 overflow-y-auto overscroll-contain lg:min-h-0">
          {days.map((d) => {
            const on = scope.date === d && !scope.meet, of = inMonth.filter((p) => p.game.date === d);
            return (
              <li key={d}>
                <button onClick={() => go({ month: scope.month, date: d })} aria-pressed={on} className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-3 font-bold transition-colors ${on ? "bg-line text-accent" : "hover:bg-line"}`}>{dayName(d)}<span className={`text-sm font-normal text-muted`}>{games(of.length)}</span></button>
                <ul>
                  {[...new Map(of.map((p) => [p.meet.id, p.meet])).values()].map((m) => (
                    <li key={m.id}><button onClick={() => go({ month: scope.month, date: d, meet: m.id })} aria-pressed={scope.meet === m.id} className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left transition-colors ${scope.meet === m.id ? "bg-line font-bold text-accent" : "hover:bg-line"}`}>
                      <span aria-hidden className={`h-5 w-1.5 shrink-0 ${tint[m.kind]}`} /><span className="min-w-0 truncate">{m.name}<span className="sr-only">, {t.stats.kind[m.kind]}</span></span>
                    </button></li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      </aside>

      <div className="min-w-0">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="min-w-0 max-sm:w-full">
            <div className="flex min-h-11 items-center gap-2 md:min-h-12">
              <h2 title={head} className="display tabular-nums -mb-2 min-w-0 truncate pb-2 text-4xl leading-tight md:text-5xl md:leading-none">{head}</h2>
            </div>
            <p className="mt-1 min-h-6 text-muted">{facts}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {teamNames.length > 1 && !me && <><TeamLogo face={faceOf(teamFace(mine))} className="size-11" /><TeamPick teams={teamLists} value={mine} onPick={setTeam} className={`${pick} ${view === "compare" ? "invisible" : ""}`} /></>}
            <button disabled={!list.length} title={t.stats.csvHelp} onClick={() => setExporting(true)} className={`${seg(false)} inline-flex items-center gap-2 disabled:opacity-40`}><Icon name="download" className="size-5 text-muted" />{t.stats.export}</button>
            <Link href={`/stats/edit${meet || game ? `?meet=${encodeURIComponent((meet ?? game!.meet).id)}` : ""}`} className={`${seg(false)} inline-flex items-center gap-2`}><Icon name="edit" className="size-5 text-muted" />{t.stats.edit}</Link>
          </div>
        </div>
        {exporting && <StatsExport name={`${me ? whoName : mine} ${head} ${map && mapName(map)}`.trim()} list={list} players={players} who={one} me={me} field={field} compare={compare} onClose={() => setExporting(false)} />}
        {err && <p role="alert" className="mt-4 font-bold text-red-400">{err}</p>}

        <div role="group" data-keys="tabs" aria-label={t.stats.view} className="mt-4 flex items-center gap-6 overflow-x-auto overflow-y-hidden border-b border-line [scrollbar-width:none] lg:[@media(max-height:700px)]:mt-2">
          <Key k="Q" />
          {VIEWS.map((v, i) => <button key={v} aria-pressed={view === v} aria-keyshortcuts={String(i + 1)} title={`${t.stats.views[v]} (${i + 1})`} onClick={() => setView(v)} className={`display relative min-h-11 -outline-offset-2 text-xl transition-colors after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-accent after:transition-transform after:duration-200 md:text-2xl ${view === v ? "text-accent" : "text-muted after:scale-x-0 hover:text-text"}`}>{t.stats.views[v]}</button>)}
          <Key k="E" />
        </div>
        {/* map, then game. The same row in every view */}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 lg:[@media(max-height:700px)]:mt-2">
          <div role="group" aria-label={t.stats.map} className="flex gap-1.5 max-sm:w-full">
            {["", ...maps.map((m) => m.id), ...(own.some((p) => p.game.map === "other") ? ["other"] : [])].map((id) => (
              <button key={id} aria-pressed={map === id} disabled={!!id && map !== id && !own.some((p) => within(p) && p.game.map === id)} onClick={() => pickMap(id)} className={`${seg(map === id)} disabled:opacity-40 max-sm:flex-1 max-sm:px-1!`}>{id ? mapName(id) : t.stats.allMaps}</button>
            ))}
          </div>
          <div role="group" data-keys="games" aria-label={t.stats.pickGame} className="flex min-w-0 flex-1 basis-72 items-center gap-1.5">
            <button disabled={!near.length || at === 0} onClick={() => step(-1)} aria-label={t.stats.prevGame} aria-keyshortcuts="ArrowLeft" title={`${t.stats.prevGame} (←)`} className={`${seg(false)} grid w-11 shrink-0 place-items-center px-0! disabled:opacity-40`}><Icon name="chevron" className="size-5 rotate-90" /></button>
            <div ref={strip} data-scroll className="relative flex min-w-0 flex-1 gap-1.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button aria-pressed={!game} onClick={() => go({ ...scope, game: undefined })} className={`${seg(!game)} shrink-0`}>{near.length === 1 ? t.stats.oneGame : fill(t.stats.wholeSet, { n: near.length })}</button>
              {near.map((p) => (
                <button key={p.game.id} aria-pressed={p === game} onClick={() => go({ ...scope, game: p.game.id })} title={gameText(p)} className={`${seg(p === game)} flex shrink-0 items-center gap-2 whitespace-nowrap`}>
                  <span aria-hidden className={`h-4 w-1 ${tint[p.meet.kind]}`} />{fill(t.stats.gameN, { n: p.n })}<span className="text-sm font-normal text-muted">{[!scope.meet && !scope.date && dayName(p.game.date, short), !map && mapName(p.game.map), p.game.place && `#${p.game.place}`].filter(Boolean).join(", ")}</span>
                </button>
              ))}
            </div>
            <button disabled={!near.length || at === near.length - 1} onClick={() => step(1)} aria-label={t.stats.nextGame} aria-keyshortcuts="ArrowRight" title={`${t.stats.nextGame} (→)`} className={`${seg(false)} grid w-11 shrink-0 place-items-center px-0! disabled:opacity-40`}><Icon name="chevron" className="size-5 -rotate-90" /></button>
          </div>
        </div>
        {noMap.length > 0 && <p className="mt-3 flex flex-wrap items-center gap-x-3 text-sm text-muted">{noMap.length === 1 ? t.stats.noMapGame : fill(t.stats.noMapGames, { n: noMap.length })}<Link href={`/stats/edit?meet=${encodeURIComponent(noMap[0].meet.id)}&game=${encodeURIComponent(noMap[0].game.id)}`} className="inline-flex min-h-11 items-center font-bold text-link hover:text-accent">{t.stats.setMap}</Link></p>}
        {view === "compare" && anyOwn.length ? <div key="compare" className="view-in"><StatsCompare {...compare} /></div> : !list.length ? <p className="mt-10 text-lg text-muted">{own.length ? t.stats.none : t.stats.emptyKind[kind]}</p> : view === "games" ? (
          <div key="games" className="view-in pt-1">
            <GameCards list={[...near].reverse().slice(0, all ? undefined : 20)} pool={base} players={players} who={me} solo={!!me} picked={picked} />
            {!all && near.length > 20 && <button className={`${seg(false)} mt-4`} onClick={() => setAll(true)}>{fill(t.stats.more, { n: near.length })}</button>}
          </div>
        ) : view === "charts" ? (
          <div key="charts" className="view-in pt-4">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
              {here.length > 1 && <select aria-label={t.stats.player} value={one} onChange={(e) => setWho(e.target.value)} className={pick}><option value="">{t.stats.team}</option>{here.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>}
              <Fields field={field} onPick={setField} />
            </div>
            <div className="mt-6 grid gap-x-12 gap-y-12 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
              <Form list={near} field={field} who={one} onGame={(p) => go({ ...scope, game: p.game.id })} />
              <OnMaps list={near} field={field} who={one} onMap={(id) => pickMap(map === id ? "" : id)} />
              <EveryGame list={near} field={field} who={one} on={picked} onGame={(p) => go({ ...scope, game: p === game ? undefined : p.game.id })} />
              <Places list={near} />
            </div>
          </div>
        ) : view === "players" ? <div key="players" className="view-in pt-5"><WhoGotWhat cols={cols} players={players} on={picked} onPick={(c, id, f) => { setWho(id); setField(f); setView("overview"); go(byMeet ? { ...scope, meet: c.id, game: undefined } : { ...scope, game: c.id }); }} /><StatsPlayers sides={ranked} onPick={(id) => { setCompare("players"); setLeft(id); setView("compare"); }} /></div> : (
          <div key="overview" className="view-in">
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 lg:[@media(max-height:700px)]:mt-3">
              <dl className="flex flex-wrap gap-x-10 gap-y-3">
                {sums.map(([k, v]) => <div key={k} className="flex flex-col-reverse"><dt className="text-sm text-muted">{k}</dt><dd className="display text-4xl leading-none lg:[@media(max-height:700px)]:text-3xl">{v}</dd></div>)}
              </dl>
              <div role="group" aria-label={t.stats.show} className="flex gap-1.5">
                <button aria-pressed={!total} onClick={() => setTotal(false)} className={seg(!total)}>{t.stats.average}</button>
                <button aria-pressed={total} onClick={() => setTotal(true)} className={seg(total)}>{t.stats.total}</button>
              </div>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[52rem] table-fixed border-collapse">
                <thead>
                  <tr data-keys="row">
                    <th scope="col" className="sticky left-0 z-10 w-44 bg-bg px-3 text-left text-sm md:w-56 font-normal text-muted"><span className="flex items-center gap-1.5"><span className="mr-auto">{t.stats.player}</span><Key k="A" /><Key k="D" /></span></th>
                    {FIELDS.map((f) => <th key={f} scope="col" className="p-0 text-right"><button aria-pressed={f === field} onClick={() => setField(f)} className={`min-h-11 lg:[@media(max-height:700px)]:min-h-8 w-full px-2 text-right text-sm transition-colors hover:text-accent ${f === field ? "font-bold text-text underline decoration-accent decoration-2 underline-offset-4" : "font-normal text-muted"}`}>{t.stats.fields[f]}{f === "survived" && ` (${t.stats.min})`}</button></th>)}
                  </tr>
                </thead>
                <tbody>{!me && line("", t.stats.team)}{here.map((p) => line(p.id, p.name))}</tbody>
              </table>
            </div>
            <Chart key={`${field}${one}${scope.month}${scope.date}${scope.meet}${map}`} list={near} on={picked} field={field} who={one} name={whoName} onGame={(p) => go({ ...scope, game: p === game ? undefined : p.game.id })} onDay={(d) => go({ month: d.slice(0, 7), date: d })} onMonth={(m) => go({ month: m })} />
          </div>
        )}
      </div>
    </div>
    </>
  );
}

// One number over time: a bar for each game, or for each day or month when there are many
function Chart({ list, on, field, who, name, onGame, onDay, onMonth }: {
  list: Played[]; on?: string; field: Field; who: string; name: string; onGame: (p: Played) => void; onDay: (d: string) => void; onMonth: (m: string) => void;
}) {
  const by = list.length <= 20 ? "game" : new Set(list.map((p) => p.game.date)).size <= 31 ? "day" : "month";
  const keyOf = (p: Played) => (by === "game" ? p.game.id : p.game.date.slice(0, by === "day" ? 10 : 7));
  const bars = [...Map.groupBy(list, keyOf)].map(([key, of]) => {
    const p = of[0], v = overall(of.map((x) => x.game), field, who);
    const under = by === "game" ? placeText(p.game).split("/")[0] : by === "day" ? dayName(key, { day: "numeric", month: "short" }) : dayName(`${key}-01`, { month: "short", year: "2-digit" });
    const label = by === "game" ? `${p.meet.name}, ${fill(t.stats.gameN, { n: p.n })}, ${[dayName(p.game.date), mapName(p.game.map), p.game.place && `${t.stats.place} ${placeText(p.game)}`].filter(Boolean).join(", ")}` : `${by === "day" ? dayName(key) : monthName(key)}, ${games(of.length)}`;
    const kinds = new Set(of.map((x) => x.meet.kind));
    return { key, v, under, label, on: of.some((x) => x.game.id === on), color: kinds.size > 1 ? "bg-text" : tint[p.meet.kind], open: () => (by === "game" ? onGame(p) : by === "day" ? onDay(key) : onMonth(key)) };
  });
  const got = bars.map((b) => b.v).filter((v): v is number => v !== null);
  const max = Math.max(1, ...got), avg = overall(list.map((x) => x.game), field, who);
  return (
    <section aria-labelledby="chart" className="mt-5 lg:[@media(max-height:700px)]:mt-2">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <h2 id="chart" className="display text-3xl leading-none">{fill(t.stats.chart, { field: t.stats.fields[field], who: name })}</h2>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {got.length > 1 && <p className="text-muted"><b className="text-text">{fill(t.stats.best, { n: show(Math.max(...got), field, false, by !== "game") })}</b>, {fill(t.stats.avg, { n: show(avg, field, false, true) })}</p>}
        </div>
      </div>
      <div className="mt-2 overflow-x-auto pb-1">
        <ul className="relative flex h-48 lg:[@media(max-height:700px)]:h-36 min-w-fit items-stretch gap-1.5 md:gap-2.5">
          {avg !== null && got.length > 1 && <li aria-hidden className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-text/60" style={{ bottom: `calc(1.75rem + (100% - 3.75rem) * ${avg / max})` }} />}
          {bars.map((b) => (
            <li key={b.key} className="min-w-12 max-w-36 flex-1">
              <button onClick={b.open} aria-current={b.on || undefined} title={b.label} className="group flex size-full flex-col">
                <span className="flex min-h-0 w-full flex-1 flex-col justify-end">
                  <span className="display h-8 shrink-0 text-xl leading-8 tabular-nums group-hover:text-accent"><span className="relative z-20 bg-bg px-1">{show(b.v, field, false, by !== "game")}</span></span>
                  <span className={`bar-up block w-full shrink-0 transition-opacity group-hover:opacity-100 ${!on || b.on ? "opacity-90" : "opacity-35"}`} style={{ height: `calc((100% - 2rem) * ${(b.v ?? 0) / max})` }}><span className={`block size-full min-h-0.5 ${b.color}`} /></span>
                </span>
                <span className={`h-7 w-full shrink-0 truncate border-t text-sm leading-7 ${b.on ? "border-accent font-bold text-accent" : "border-edge text-muted"}`}>{b.under}</span>
                <span className="sr-only">{t.stats.fields[field]}, {b.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <p className="mt-2 flex flex-wrap gap-x-5 text-sm text-muted">
        <span className="flex items-center gap-2"><span aria-hidden className={`h-3 w-3 ${tint.scrim}`} />{t.stats.kinds.scrim}</span>
        <span className="flex items-center gap-2"><span aria-hidden className={`h-3 w-3 ${tint.tournament}`} />{t.stats.kinds.tournament}</span>
        <span>{by === "game" ? t.stats.byGame : by === "day" ? t.stats.byDay : t.stats.byMonth}</span>
        {!who && (field === "survived" || field === "rating") && <span>{t.stats.teamNote}</span>}
      </p>
    </section>
  );
}
