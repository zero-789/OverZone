"use client";

import Link from "@/components/Link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { cloudFlush } from "@/lib/cloud";
import { faceOf, profilesOf, teamFace, teamsOf } from "@/lib/faces";
import { t } from "@/lib/i18n";
import { statMaps } from "@/lib/maps";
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
import StatsMenu, { menuItem } from "./StatsMenu";
import StatsAdd, { FileButton, PasteButton, useFiles } from "./StatsAdd";

type Scope = { month: string; date?: string; meet?: string; game?: string }; // month "" = all time
type View = "overview" | "charts" | "games" | "players" | "compare";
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
  const [other, setOther] = useState(false); // on a phone: the other four numbers of the table
  const [exporting, setExporting] = useState(false);
  const [err, setErr] = useState("");

  const shown = meets.filter((m) => m.kind === kind), base = playedOf(shown);
  // "Just me": only the games you played in, and only your numbers
  const myId = profilesOf(players, mePref).me, me = as === "me" ? myId : "";
  const VIEWS: View[] = me ? ["overview", "charts", "games", "compare"] : ["overview", "charts", "games", "players", "compare"], view = VIEWS.includes(viewPref) ? viewPref : "overview";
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
  // from a dot to its game: the scrim or tournament it was in, with that game open
  const openGame = (p: Played) => { go({ month: p.game.date.slice(0, 7), meet: p.meet.id, game: p.game.id }); setView("games"); };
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
  const picked = game?.game.id;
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
  const meet = meets.find((m) => m.id === scope.meet);
  const here = players.filter((p) => (!me || p.id === me) && list.some((x) => x.game.rows.some((r) => r.p === p.id))); // always in the same order, so a row never jumps away under a click
  const one = me || (here.some((p) => p.id === who) ? who : ""); // someone who didn't play here: the whole team
  const whoName = here.find((p) => p.id === one)?.name ?? t.stats.team;
  const all_ = list.map((x) => x.game);
  const placed = all_.filter((g) => g.place), wins = placed.filter((g) => g.place === 1).length;
  const several = teamNames.length > 1 && !me;
  const short = { day: "numeric", month: "short" } as const;
  const head = game ? `${game.meet.name}, ${fill(t.stats.gameN, { n: game.n })}` : meet ? meet.name : scope.date ? dayName(scope.date, { weekday: "long", day: "numeric", month: "long" }) : scope.month ? monthName(scope.month) : t.stats.allTime;
  // one list for month, day and scrim. A day only stands there when it has more than one scrim
  const whens = [...Map.groupBy([...own].reverse(), (p) => p.game.date.slice(0, 7))].map(([m, of]) => {
    const seen = new Set<string>();
    return { m, list: [...Map.groupBy(of, (p) => p.game.date)].flatMap(([d, on]) => {
      const here = [...Map.groupBy(on, (p) => p.meet.id)].filter(([id]) => !seen.has(id));
      here.forEach(([id]) => seen.add(id));
      return [...(new Set(on.map((p) => p.meet.id)).size > 1 ? [{ v: `d:${d}`, name: `${dayName(d)}, ${games(on.length)}` }] : []), ...here.map(([id, g]) => ({ v: `s:${m}:${id}`, name: `${g[0].meet.name}, ${dayName(d, short)}` }))];
    }) };
  });
  const when = scope.meet ? whens.flatMap((w) => w.list).find((x) => x.v.startsWith("s:") && x.v.slice(10) === scope.meet)?.v ?? "" : scope.date ? `d:${scope.date}` : scope.month ? `m:${scope.month}` : "all";
  const pickWhen = (v: string) => go(v.startsWith("s:") ? { month: v.slice(2, 9), meet: v.slice(10) } : v.startsWith("d:") ? { month: v.slice(2, 9), date: v.slice(2) } : { month: v === "all" ? "" : v.slice(2) });
  const sideOf = (p: Player, of: Game[]): Side => ({ id: p.id, name: p.name, who: p.id, games: of.filter((g) => g.rows.some((r) => r.p === p.id)) });
  const ranked = here.map((p) => sideOf(p, all_)).sort((a, b) => (overall(b.games, "rating", b.who) ?? -1) - (overall(a.games, "rating", a.who) ?? -1));
  const everyone = players.map((p) => sideOf(p, inScope)).filter((s) => s.games.length);
  const teams = teamNames.map((n): Side => ({ id: n || "mine", name: n || t.stats.myTeam, who: "", games: inScope.filter((g) => (g.team ?? "") === n && (!me || g.rows.some((r) => r.p === me))) })).filter((s) => s.games.length);
  const sums = game ? [[t.stats.place, placeText(game.game)], [t.stats.map, mapName(game.game.map) || "–"], ...(ranked.length > 1 ? [[t.stats.bestPlayer, ranked[0].name]] : [])] : [[t.stats.games, String(list.length)], ...(placed.length ? [[t.stats.winsShort, String(wins)], [t.stats.avgPlaceShort, `#${(placed.reduce((a, g) => a + g.place!, 0) / placed.length).toLocaleString("en-US", { maximumFractionDigits: 1 })}`]] : []),
    ...(ranked.length > 1 ? [[t.stats.bestPlayer, ranked[0].name]] : [])];
  const best = (f: Field) => Math.max(...here.map((p) => overall(all_, f, p.id, total) ?? -1));

  const compare: CompareProps = {
    solo: !!me, players: me ? everyone.filter((s) => s.id === me) : everyone, teams, more: teamNames.length > 1, mapped: !!map, whos: squad, onWho: setWho, game: picked,
    sets: setsOf(anyOwn.filter((p) => !map || p.game.map === map), anyOwn, kind, anyWho),
    onGame: (id) => go({ ...scope, game: near.some((p) => p.game.id === id) ? id : undefined }),
  };
  const perGame = (
    <div role="group" aria-label={t.stats.show} className="flex gap-1.5">
      <button aria-pressed={!total} onClick={() => setTotal(false)} className={seg(!total)}>{t.stats.average}</button>
      <button aria-pressed={total} onClick={() => setTotal(true)} className={seg(total)}>{t.stats.total}</button>
    </div>
  );
  const narrow = (f: Field) => ((["elims", "damage", "survived", "rating"].includes(f)) === other ? "max-md:hidden" : ""); // a phone shows four numbers at a time
  const line = (id: string, name: string) => {
    const on = one === id;
    return (
      <tr key={id} className={on ? "bg-accent text-bg" : "border-t border-line hover:bg-panel"}>
        <th scope="row" className={`sticky start-0 z-10 p-0 text-start font-normal ${on ? "bg-accent" : "bg-bg"}`}>
          <button onClick={() => setWho(id)} aria-pressed={on} className="display block min-h-11 lg:[@media(max-height:700px)]:min-h-9 w-full truncate px-2 text-start text-xl md:px-3 md:text-2xl">{name}</button>
        </th>
        {FIELDS.map((f) => {
          const n = overall(all_, f, id, total), top = !!id && here.length > 1 && n !== null && n > 0 && n === best(f);
          return (
            <td key={f} onClick={() => { setWho(id); setField(f); }}
              className={`${narrow(f)} cursor-pointer px-2 text-end tabular-nums max-md:px-1 ${f === field ? "display text-2xl leading-none md:text-3xl" : "text-lg leading-none"} ${on ? "" : top ? "font-bold text-accent" : f === field ? "" : "text-muted"}`}>{show(n, f, total, all_.length > 1)}</td>
          );
        })}
      </tr>
    );
  };

  return (
    <>
    {dropping}
    <div className="px-4 pb-24 pt-4 md:px-10">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="max-sm:w-full">
          <nav aria-label={t.stats.type} className="flex items-center gap-5 md:gap-6">
            <Link href="/stats" aria-label={t.stats.back} title={t.stats.back} className="-ms-3 -me-4 grid size-11 place-items-center text-link hover:text-accent"><Icon name="chevron" className="size-7 rotate-90" /></Link>
            {(["scrim", "tournament"] as const).map((k) => { const Tag = kind === k ? "h1" : "span"; return <Tag key={k} className="display text-4xl leading-none max-[359px]:text-3xl lg:text-5xl"><Link href={`/stats/${k}s`} aria-current={kind === k ? "page" : undefined} className={`inline-flex min-h-11 items-center transition-colors ${kind === k ? "" : "text-muted hover:text-accent"}`}>{t.stats.pages[k]}</Link></Tag>; })}
          </nav>
        </div>
        <div className="flex items-center gap-2 max-sm:w-full">
          <div role="group" aria-label={t.stats.track} className="flex shrink-0 rounded-lg border border-edge p-0.5">
            {(["team", "me"] as const).map((x) => <button key={x} aria-pressed={(x === "me") === !!me} onClick={() => { setAs(x); setWho(""); if (x === "me" && !myId) setTimeout(() => router.push("/stats")); }} className={`min-h-10 rounded-md px-3 font-bold transition-colors md:px-5 ${(x === "me") === !!me ? "bg-line text-accent" : "text-muted hover:text-accent"}`}>{x === "me" ? t.stats.trackMe : t.stats.trackTeam}</button>)}
          </div>
          <FileButton onFiles={(files) => add({ files, into: meet })} className="cta min-h-11! px-5! text-xl! max-sm:flex-1"><span className="sm:hidden">{t.stats.addShort}</span><span className="max-sm:hidden">{t.stats.add}</span></FileButton>
          <StatsMenu>
            <button disabled={!list.length} title={t.stats.csvHelp} onClick={() => setExporting(true)} className={menuItem}><Icon name="download" className="size-5 text-muted" />{t.stats.export}</button>
            <Link href={`/stats/edit${meet || game ? `?meet=${encodeURIComponent((meet ?? game!.meet).id)}` : ""}`} className={menuItem}><Icon name="edit" className="size-5 text-muted" />{t.stats.edit}</Link>
            <PasteButton className={menuItem} onFiles={(files) => add({ files, into: meet })} onError={setErr} />
          </StatsMenu>
        </div>
      </div>
      <h2 className="sr-only">{head}</h2>
      {exporting && <StatsExport name={`${me ? whoName : mine} ${head} ${map && mapName(map)}`.trim()} list={list} players={players} who={one} me={me} field={field} compare={compare} onClose={() => setExporting(false)} />}
      {err && <p role="alert" className="mt-4 font-bold text-red-400">{err}</p>}

      {/* what you look at: when, map, game. The same row in every view */}
      <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center lg:[@media(max-height:700px)]:mt-3">
        <select aria-label={t.stats.when} value={when} onChange={(e) => pickWhen(e.target.value)} className={`${pick} min-w-0 truncate sm:w-48 lg:w-60`}>
          <option value="all">{t.stats.allTime}</option>
          {scope.month && !whens.some((w) => w.m === scope.month) && <option value={`m:${scope.month}`}>{monthName(scope.month)}</option>}
          {whens.map((w) => <optgroup key={w.m} label={monthName(w.m)}><option value={`m:${w.m}`}>{monthName(w.m)}</option>{w.list.map((x) => <option key={x.v} value={x.v}>{x.name}</option>)}{scope.date && !scope.meet && scope.date.startsWith(w.m) && !w.list.some((x) => x.v === when) && <option value={when}>{dayName(scope.date)}</option>}</optgroup>)}
        </select>
        <select aria-label={t.stats.map} value={map} onChange={(e) => pickMap(e.target.value)} className={`${pick} min-w-0 truncate sm:w-34 lg:w-40`}>
          <option value="">{t.stats.allMaps}</option>
          {[...statMaps.map((m) => m.id), "other"].filter((id) => id === map || own.some((p) => within(p) && p.game.map === id)).map((id) => <option key={id} value={id}>{mapName(id)}</option>)}
        </select>
        <div role="group" aria-label={t.stats.pickGame} className={`${several ? "max-sm:order-1" : "max-sm:col-span-2"} flex min-w-0 items-center gap-1.5 sm:max-w-80 sm:flex-1`}>
          <button disabled={!near.length || at === 0} onClick={() => step(-1)} aria-label={t.stats.prevGame} aria-keyshortcuts="ArrowLeft" title={`${t.stats.prevGame} (←)`} className={`${seg(false)} ${several ? "max-sm:hidden" : ""} grid w-11 shrink-0 place-items-center px-0! disabled:opacity-40`}><Icon name="chevron" className="size-5 rotate-90" /></button>
          <select aria-label={t.stats.pickGame} value={picked ?? ""} onChange={(e) => go({ ...scope, game: e.target.value || undefined })} className={`${pick} min-w-0 flex-1 truncate`}>
            <option value="">{near.length === 1 ? t.stats.oneGame : fill(t.stats.wholeSet, { n: near.length })}</option>
            {near.map((p) => <option key={p.game.id} value={p.game.id}>{[fill(t.stats.gameN, { n: p.n }), p.game.place && `#${p.game.place}`, !map && mapName(p.game.map), !scope.meet && dayName(p.game.date, short), !scope.meet && p.meet.name].filter(Boolean).join(", ")}</option>)}
          </select>
          <button disabled={!near.length || at === near.length - 1} onClick={() => step(1)} aria-label={t.stats.nextGame} aria-keyshortcuts="ArrowRight" title={`${t.stats.nextGame} (→)`} className={`${seg(false)} ${several ? "max-sm:hidden" : ""} grid w-11 shrink-0 place-items-center px-0! disabled:opacity-40`}><Icon name="chevron" className="size-5 -rotate-90" /></button>
        </div>
        {several && <div className={`flex min-w-0 items-center gap-2 ${view === "compare" ? "invisible" : ""}`}><TeamLogo face={faceOf(teamFace(mine))} className="size-11 max-sm:hidden" /><TeamPick teams={teamLists} value={mine} onPick={setTeam} className={`${pick} max-sm:min-w-0 max-sm:flex-1`} /></div>}
      </div>

      <div role="group" data-keys="tabs" aria-label={t.stats.view} className="mt-3 flex items-center gap-6 border-b border-line max-sm:justify-between max-sm:gap-2 max-[359px]:gap-1 lg:[@media(max-height:700px)]:mt-2">
        <Key k="Q" />
        {VIEWS.map((v, i) => <button key={v} aria-pressed={view === v} aria-keyshortcuts={String(i + 1)} title={`${t.stats.views[v]} (${i + 1})`} onClick={() => setView(v)} className={`display relative min-h-11 whitespace-nowrap -outline-offset-2 text-xl max-[359px]:text-lg max-sm:[html:not([lang=en])_&]:text-[1.05rem] transition-colors after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-accent after:transition-transform after:duration-200 md:text-2xl ${view === v ? "text-accent" : "text-muted after:scale-x-0 hover:text-text"}`}>{t.stats.views[v]}</button>)}
        <Key k="E" />
      </div>
      <div className="min-w-0">
        {noMap.length > 0 && view !== "compare" && <p className="mt-2 flex flex-wrap items-center gap-x-3 text-sm text-muted">{noMap.length === 1 ? t.stats.noMapGame : fill(t.stats.noMapGames, { n: noMap.length })}<Link href={`/stats/edit?meet=${encodeURIComponent(noMap[0].meet.id)}&game=${encodeURIComponent(noMap[0].game.id)}`} className="inline-flex min-h-11 items-center font-bold text-link hover:text-accent">{t.stats.setMap}</Link></p>}
        {view === "compare" && anyOwn.length ? <div key="compare" className="view-in"><StatsCompare {...compare} /></div> : !list.length ? <p className="mt-10 text-lg text-muted">{own.length ? t.stats.none : t.stats.emptyKind[kind]}</p> : view === "games" ? (
          <div key="games" className="view-in pt-1">
            <GameCards list={[...near].reverse().slice(0, all || near.length - at > 20 && at >= 0 ? undefined : 20)} pool={base} players={players} who={me} solo={!!me} picked={picked} />
            {!all && near.length > 20 && !(at >= 0 && near.length - at > 20) && <button className={`${seg(false)} mt-4`} onClick={() => setAll(true)}>{fill(t.stats.more, { n: near.length })}</button>}
          </div>
        ) : view === "charts" ? (
          <div key="charts" className="view-in pt-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              {!me && <select aria-label={t.stats.player} value={one} onChange={(e) => setWho(e.target.value)} className={`${pick} min-w-0 truncate max-sm:w-full sm:w-48`}>
                <option value="">{t.stats.team}</option>
                {here.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>}
              <Fields field={field} onPick={setField} />
            </div>
            <Chart key={`${field}${one}${scope.month}${scope.date}${scope.meet}${map}`} list={near} on={picked} field={field} who={one} name={whoName} onGame={(p) => go({ ...scope, game: p === game ? undefined : p.game.id })} onDay={(d) => go({ month: d.slice(0, 7), date: d })} onMonth={(m) => go({ month: m })} />
            <div className="mt-12 grid gap-x-12 gap-y-12 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
              <Form list={near} field={field} who={one} on={picked} onOpen={openGame} />
              <OnMaps list={near} field={field} who={one} onMap={(id) => pickMap(map === id ? "" : id)} />
              <EveryGame list={near} field={field} who={one} on={picked} onOpen={openGame} />
              <Places list={near} />
            </div>
          </div>
        ) : view === "players" ? <div key="players" className="view-in pt-5"><WhoGotWhat cols={cols} players={players} on={picked} onPick={(c, id, f) => { setWho(id); setField(f); setView("overview"); go(byMeet ? { ...scope, meet: c.id, game: undefined } : { ...scope, game: c.id }); }} /><StatsPlayers sides={ranked} onPick={(id) => { setCompare("players"); setLeft(id); setView("compare"); }} /></div> : (
          <div key="overview" className="view-in">
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 lg:[@media(max-height:700px)]:mt-3">
              <dl className="flex flex-wrap gap-x-10 gap-y-3 max-sm:gap-x-6">
                {sums.map(([k, v]) => <div key={k} className="flex flex-col-reverse justify-end"><dt className="text-sm text-muted">{k}</dt><dd className="display text-4xl leading-none max-sm:text-3xl lg:[@media(max-height:700px)]:text-3xl">{v}</dd></div>)}
              </dl>
              <div className="max-md:hidden">{perGame}</div>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full table-fixed md:min-w-[44rem] border-collapse">
                <thead>
                  <tr data-keys="row">
                    <th scope="col" className="sticky start-0 z-10 w-[34%] bg-bg px-2 text-start text-sm md:w-40 md:px-3 lg:w-56 font-normal text-muted"><span className="flex items-center gap-1.5"><span className="me-auto">{t.stats.player}</span><Key k="A" /><Key k="D" /></span></th>
                    {FIELDS.map((f) => <th key={f} scope="col" className={`${narrow(f)} p-0 text-end`}><button aria-pressed={f === field} onClick={() => setField(f)} className={`min-h-11 lg:[@media(max-height:700px)]:min-h-8 w-full px-2 text-end text-sm transition-colors max-md:px-1 max-[359px]:text-xs hover:text-accent ${f === field ? "font-bold text-text underline decoration-accent decoration-2 underline-offset-4" : "font-normal text-muted"}`}>{t.stats.fields[f]}{f === "survived" && <span className="max-md:hidden"> ({t.stats.min})</span>}</button></th>)}
                  </tr>
                </thead>
                <tbody>{!me && line("", t.stats.team)}{here.map((p) => line(p.id, p.name))}</tbody>
              </table>
            </div>
            <div className="mt-3 flex items-center justify-between gap-3 md:hidden"><button onClick={() => setOther(!other)} className="min-h-11 font-bold text-link">{other ? t.stats.mainNumbers : t.stats.otherNumbers}</button>{perGame}</div>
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
            <li key={b.key} className="min-w-10 max-w-36 flex-1 md:min-w-12">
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
