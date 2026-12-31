"use client";

import Image from "next/image";
import Link from "@/components/Link";
import { useRouter } from "next/navigation";
import { type MouseEvent, useEffect, useState } from "react";
import { cloudFlush } from "@/lib/cloud";
import { faceOf, profilesOf, teamFace, teamsOf } from "@/lib/faces";
import { locale, t } from "@/lib/i18n";
import { usePref } from "@/lib/prefs";
import type { Field } from "@/lib/readCard";
import { type Kind, type Played, fill, hrefOf, listMeets, listPlayers, numberOf, overall, playedOf, saveMeet, savePlayers, show } from "@/lib/stats";
import { useKeys } from "@/lib/useKeys";
import card from "@/public/stats-example.webp";
import Icon from "./Icons";
import Info from "./Info";
import { mapArt } from "./MapPanels";
import StatsExpect from "./StatsExpect";
import StatsExport from "./StatsExport";
import { FaceWindow, Flag, Portrait, TeamLogo, TeamPhoto, TeamPick } from "./StatsFace";
import Lineup from "./StatsLineup";
import Shape, { type Side, tone, topOf, valuesOf } from "./StatsShape";
import StatsMenu, { menuItem } from "./StatsMenu";
import StatsAdd, { FileButton, PasteButton, useFiles } from "./StatsAdd";

const doors = ["/stats/scrims", "/stats/tournaments"];

// a click that opens the page here, not in a new tab
const plainClick = (e: MouseEvent) => !(e.ctrlKey || e.metaKey || e.shiftKey || e.button);

// who = one player, "" = the team
function sumsOf(list: Played[], who: string) {
  const all = list.map((p) => p.game), placed = all.filter((g) => g.place), many = all.length > 1;
  return [
    [t.stats.games, String(all.length)],
    [t.stats.winsShort, String(placed.filter((g) => g.place === 1).length)],
    [t.stats.avgPlaceShort, placed.length ? `#${(placed.reduce((a, g) => a + g.place!, 0) / placed.length).toLocaleString(locale("en-US"), { maximumFractionDigits: 1 })}` : "–"],
    [t.stats.elimsGame, show(overall(all, "elims", who), "elims", false, many)],
    [t.stats.damageGame, show(overall(all, "damage", who), "damage")],
  ];
}

// One way into the stats: what it holds, and the damage of its last games
function Door({ n, kind, list, who, enter }: { n: number; kind: Kind; list: Played[]; who: string; enter: (href: string, who: string) => void }) {
  const last = list.slice(-12).map((p) => numberOf(p.game, "damage", who) ?? 0), max = Math.max(1, ...last);
  const to = (href: string) => ({ href, onClick: (e: MouseEvent) => { if (plainClick(e)) { e.preventDefault(); enter(href, who); } } });
  return (
    <section className="group relative isolate flex min-h-44 max-sm:min-h-32 flex-col lg:[@media(max-height:700px)]:min-h-40 justify-end overflow-hidden rounded-xl border border-line bg-panel p-5 transition-colors hover:border-accent md:p-6">
      <div className="absolute inset-0 -z-20 transition-transform duration-300 group-hover:scale-105">
        <Image src={kind === "scrim" ? mapArt.rondo : mapArt.miramar} alt="" fill sizes="(min-width: 1024px) 50vw, 100vw" loading="eager" className="object-cover" />
      </div>
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-bg via-bg/80 to-bg/30" />
      {last.length > 1 && (
        <div aria-hidden className="absolute bottom-0 start-[60%] end-6 top-20 -z-10 flex items-end gap-1.5 max-sm:hidden">
          {last.map((v, i) => <span key={i} className={`bar-up min-w-0 flex-1 ${kind === "scrim" ? "bg-link/80" : "bg-accent/80"}`} style={{ height: `${(v / max) * 100}%` }} />)}
        </div>
      )}
      <h2 className="display text-5xl max-sm:text-4xl leading-none group-hover:text-accent">
        <Link {...to(doors[n])} aria-keyshortcuts={String(n + 1)}>{t.stats.pages[kind]}<span className="absolute inset-0 rounded-xl" /></Link>
        <span className="ms-4 inline-flex h-9 items-center gap-1 rounded-lg bg-text ps-3.5 pe-2 align-middle font-sans text-base font-bold normal-case tracking-normal text-bg transition-colors group-hover:bg-accent">{t.stats.open}<Icon name="chevron" className="size-4 -rotate-90 transition-transform duration-200 group-hover:translate-x-0.5" /></span>
        <kbd aria-hidden className="absolute end-4 top-4 hidden size-8 place-items-center rounded-lg border border-edge bg-bg/85 text-lg text-text pointer-fine:grid">{n + 1}</kbd>
      </h2>
      {list.length ? (
        <dl className="mt-3 flex gap-x-7 sm:max-w-[55%]">
          {sumsOf(list, who).filter((_, i) => i !== 1 && i !== 3).map(([k, v]) => <div key={k} className="flex flex-col-reverse justify-end"><dt className="text-sm">{k}</dt><dd className="display text-3xl leading-none tabular-nums">{v}</dd></div>)}
        </dl>
      ) : <p className="mt-2">{t.stats.emptyKind[kind]}</p>}
    </section>
  );
}

// The front page of Stats: who you follow, then scrims or tournaments. The details are on those two pages
export default function StatsHub() {
  const router = useRouter();
  const [meets, setMeets] = useState(listMeets);
  const [players, setPlayers] = useState(listPlayers);
  const [team, setTeam] = usePref("stats.team", "");
  const [field] = usePref<Field>("stats.field", "damage");
  const [, setWho] = usePref("stats.who", "");
  const [, setView] = usePref("stats.view", "overview");
  const [, setMap] = usePref("stats.map", "");
  const [as, setAs] = usePref<"team" | "me">("stats.as", "team");
  const [meId, setMe] = usePref("stats.me", "");
  const [making, setMaking] = useState<"team" | "me" | null>(null); // the window for one more team or profile
  const profiles = profilesOf(players, meId), mePlayer = as === "me" ? players.find((p) => p.id === profiles.me) : undefined, me = mePlayer?.id ?? "";
  const [adding, setAdding] = useState<{ files: File[]; example?: boolean } | null>(() => (new URLSearchParams(location.search).has("add") ? { files: [] } : null));
  const [exporting, setExporting] = useState(false);
  const [err, setErr] = useState("");
  const add = (files: File[], example = false) => { setErr(""); setAdding({ files, example }); };
  // into a page with this player picked ("" = the team). The choice is kept first
  const enter = (href: string, who: string) => { setWho(who); setView("overview"); setTimeout(() => router.push(href)); };
  const dropping = useFiles((f) => { if (!adding) add(f); });
  useKeys(!adding, (k) => {
    if (k === "n") add([]);
    else if (meets.length && (k === "t" || k === "m")) setAs(k === "t" ? "team" : "me");
    else if (meets.length && doors[Number(k) - 1]) enter(doors[Number(k) - 1], me);
    else return false;
    return true;
  });
  // links from before there were pages for scrims and tournaments
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("meet"), m = id && listMeets().find((x) => x.id === id);
    if (m) router.replace(hrefOf(m));
  }, [router]);

  if (adding)
    return (
      <StatsAdd {...adding} meets={meets} players={players} onClose={() => { setAdding(null); history.replaceState(null, "", "/stats"); }} onSave={(m, people) => {
        if (people !== players) { setPlayers(people); savePlayers(people); }
        saveMeet(m); void cloudFlush();
        setMeets(listMeets()); setTeam(teamsOf(m.games.map((g) => g.team ?? "")).pick(team));
        setMap(""); // a map picked earlier could hide the new games
        enter(hrefOf(m), "");
      }} />
    );

  if (!meets.length)
    return (
      <>
      <div className="grid items-center gap-10 px-4 pb-16 pt-8 md:px-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-16">
        {dropping}
        <div>
          <h1 className="display max-w-[12ch] text-[clamp(3rem,5.5vw,6rem)] leading-[0.93] lg:[@media(max-height:700px)]:text-6xl">{t.stats.emptyTitle}</h1>
          <p className="mt-6 max-w-[46ch] text-lg text-muted lg:[@media(max-height:700px)]:mt-4">{t.stats.empty}</p>
          <FileButton onFiles={add} className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4 rounded-xl border-2 border-dashed border-edge p-5 transition-colors hover:border-accent">
            <span className="cta max-sm:w-full">{t.stats.choose}</span><span className="min-w-0 flex-1 basis-48 text-muted">{t.stats.drop}</span>
          </FileButton>
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2"><PasteButton onFiles={add} onError={setErr} /><a href="#expect" className="inline-flex min-h-11 items-center gap-1 font-bold text-link hover:text-accent">{t.stats.expectLink}<Icon name="chevron" className="size-5" /></a></div>
          {err && <p role="alert" className="mt-4 text-red-400">{err}</p>}
        </div>
        <figure>
          <Image src={card} alt={t.stats.exampleAlt} priority sizes="(min-width: 1024px) 50vw, 95vw" className="h-auto w-full rounded-xl border border-line" />
          <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm text-muted">
            {t.stats.exampleNote}
            <button className="min-h-11 text-base font-bold text-link hover:text-accent" onClick={() => {
              void fetch(card.src).then((r) => r.blob()).then((b) => add([new File([b], "example.webp", { type: "image/webp" })], true), () => setErr(t.stats.notRead));
            }}>{t.stats.try}</button>
          </figcaption>
        </figure>
      </div>
      <StatsExpect />
      </>
    );

  const every = playedOf(meets), withMe = every.filter((p) => p.game.rows.some((r) => r.p === me));
  const teams = teamsOf(every.map((p) => p.game.team ?? "")), mine = teams.pick(team);
  const played = me ? withMe : every.filter((p) => (p.game.team ?? "") === mine), asking = as === "me" && !me;
  const iAm = (id: string) => { setMe(id); setTeam([...every].reverse().find((p) => p.game.rows.some((r) => r.p === id))?.game.team ?? ""); };
  const share = (of: Played[]) => { const d = (who: string) => of.reduce((a, p) => a + (numberOf(p.game, "damage", who) ?? 0), 0), all = d(""); return all ? `${Math.round((d(me) / all) * 100)}%` : "–"; };
  const sideOf = (id: string): Side => { const p = players.find((x) => x.id === id)!; return { id, name: p.name, who: id, games: played.map((x) => x.game).filter((g) => g.rows.some((r) => r.p === id)) }; };
  const squad = [...new Set(played.flatMap((p) => p.game.rows.map((r) => r.p)))].filter((id) => players.some((p) => p.id === id)).map(sideOf);
  const ranked = squad.sort((a, b) => (overall(b.games, "rating", b.who) ?? -1) - (overall(a.games, "rating", a.who) ?? -1)); // best first
  const teamPic = faceOf(teamFace((mePlayer ? played.at(-1)?.game.team : mine) ?? "")), title = mePlayer?.name ?? (mine || t.stats.myTeam);
  const select = "h-11 max-w-44 max-sm:h-12 max-sm:min-w-28 max-sm:max-w-none max-sm:flex-1 rounded-lg border border-edge bg-bg px-3 font-bold outline-none hover:border-accent focus:border-accent";
  return (
    <div className="px-4 pb-10 pt-6 md:px-10 lg:[@media(max-height:700px)]:pb-4 lg:[@media(max-height:700px)]:pt-4">
      {dropping}
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 max-lg:gap-x-4 max-sm:gap-2">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 max-lg:gap-x-4 max-sm:contents">
          <h1 className="display text-5xl leading-none max-sm:text-4xl short:text-4xl">{t.stats.title}</h1>
          <div role="group" aria-label={t.stats.track} className="flex rounded-lg border border-edge p-0.5">
            {(["team", "me"] as const).map((x) => <button key={x} aria-pressed={as === x} aria-keyshortcuts={x[0]} title={`${x === "me" ? t.stats.trackMe : t.stats.trackTeam} (${x[0].toUpperCase()})`} onClick={() => setAs(x)} className={`min-h-11 rounded-md px-5 max-lg:px-4 font-bold transition-colors ${as === x ? "bg-accent text-bg" : "text-muted hover:text-accent"}`}>{x === "me" ? t.stats.trackMe : t.stats.trackTeam}</button>)}
          </div>
          {as === "me" ? me && <select aria-label={t.stats.you} title={t.stats.you} value={me} onChange={(e) => { if (e.target.value === "new") setMaking("me"); else iAm(e.target.value); }} className={select}>{profiles.own.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}<option value="new">{t.stats.newProfile}</option></select>
            : <TeamPick teams={teams} value={mine} onPick={setTeam} onNew={() => setMaking("team")} className={select} />}
        </div>
        <div className="flex flex-row-reverse items-center gap-2 max-sm:grow">
          <StatsMenu>
          <button className={menuItem} disabled={asking} title={t.stats.csvHelp} onClick={() => setExporting(true)}><Icon name="download" className="size-5 text-muted" />{t.stats.export}</button>
          {!asking && <Link href="/stats/edit" className={menuItem}><Icon name="edit" className="size-5 text-muted" />{t.stats.edit}</Link>}
          <PasteButton className={menuItem} onFiles={add} onError={setErr} />
          </StatsMenu>
          <FileButton onFiles={add} className="cta max-lg:px-5! max-sm:min-h-12! max-sm:flex-1 max-sm:px-4!">{t.stats.add}</FileButton>
        </div>
      </div>
      {exporting && <StatsExport name={title} list={played} players={players} who={me} me={me} field={field} onClose={() => setExporting(false)} />}
      {making && <FaceWindow fresh team={making === "team"} id={making === "team" ? teamFace("") : ""} name="" onClose={() => setMaking(null)} onDone={(id) => {
        setPlayers(listPlayers()); setMeets(listMeets()); setMaking(null);
        if (making === "team") setTeam(id.slice(5)); else iAm(id);
      }} />}
      {err && <p role="alert" className="mt-4 font-bold text-red-400">{err}</p>}

      {asking ? (
        <section aria-labelledby="which" className="view-in mt-10">
          <h2 id="which" className="display text-4xl leading-none">{t.stats.whoAreYou}</h2>
          <p className="mt-2 text-muted">{t.stats.whoAreYouHelp}</p>
          <button onClick={() => setMaking("me")} className="cta mt-6 gap-2"><Icon name="plus" className="size-5" />{t.stats.newProfile}</button>
        </section>
      ) : (
      <div key={as} className="view-in">
        <section aria-labelledby="who" className="relative isolate mt-5 overflow-hidden rounded-xl border border-line bg-panel lg:[@media(max-height:700px)]:mt-4">
          <div aria-hidden className="absolute inset-0 -z-10">
            {teamPic.img ? <TeamPhoto face={teamPic} className="opacity-60" /> : <Image src={mapArt.erangel} alt="" fill sizes="100vw" loading="eager" className="object-cover opacity-45" />}
            <div className="absolute inset-0 bg-linear-to-r from-bg via-bg/75 to-bg/30" /><div className="absolute inset-0 bg-linear-to-t from-bg/90 to-transparent" />
          </div>
          <div className={`grid gap-x-8 ${mePlayer ? "md:grid-cols-[auto_minmax(0,1fr)] xl:grid-cols-[auto_minmax(0,1fr)_minmax(0,24rem)]" : "xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]"}`}>
            {mePlayer && <div className="relative h-72 max-sm:h-56 w-full overflow-hidden md:h-full md:min-h-80 md:w-70 lg:[@media(max-height:700px)]:min-h-60 lg:[@media(max-height:700px)]:w-56"><Portrait face={faceOf(me)} className="mt-3" /></div>}
            <div className="flex min-w-0 flex-col justify-end p-5 md:p-7">
              <p className="flex min-h-6 items-center gap-3 text-muted"><Flag land={(mePlayer ? faceOf(me) : teamPic).land} />{mePlayer && <TeamLogo face={teamPic} className="size-7" />}{mePlayer ? (played.length ? played.at(-1)!.game.team || t.stats.myTeam : t.stats.emptyProfile) : !played.length ? t.stats.emptyHere : fill(t.stats.squad, { n: squad.length })}</p>
              <div className="mt-1 flex min-w-0 items-center gap-4">{!mePlayer && <TeamLogo face={teamPic} className="size-[clamp(3rem,5.5vw,5.5rem)]" />}<h2 id="who" className="display -mb-1 min-w-0 truncate pb-1 text-[clamp(3rem,5.5vw,5.5rem)] leading-none">{title}</h2></div>
              <dl className="mt-5 flex flex-wrap gap-x-6 gap-y-4 max-sm:mt-4 max-sm:grid max-sm:grid-cols-3 max-sm:gap-3">
                {[...sumsOf(played, me), [t.stats.fields.rating, show(overall(played.map((p) => p.game), "rating", me), "rating", false, true)], ...(me ? [[t.stats.ofTeam, share(played)]] : [])].map(([k, v]) => <div key={k} className="flex flex-col-reverse justify-end"><dt className="text-sm">{k}</dt><dd className="display text-4xl max-sm:text-3xl leading-none tabular-nums">{v}</dd></div>)}
              </dl>
            </div>
            {mePlayer ? played.length > 0 && <div className="relative flex items-center max-xl:hidden"><Shape shapes={[{ values: valuesOf(sideOf(me)), color: tone.a }]} top={topOf([...new Set(played.flatMap((p) => p.game.rows.map((r) => r.p)))].filter((id) => players.some((p) => p.id === id)).map((id) => valuesOf(sideOf(id))))} label={`${title}: ${t.stats.shape}`} className="mx-auto w-full max-w-96 p-4" /><div className="absolute end-4 top-4"><Info right about={t.stats.shapeName} text={t.stats.shapeInfo} /></div></div> : (
              <Lineup key={mine} list={ranked} onOpen={(x) => enter(doors[[...played].reverse().find((p) => p.game.rows.some((r) => r.p === x.id))!.meet.kind === "scrim" ? 0 : 1], x.id)} />
            )}
          </div>
        </section>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {(["scrim", "tournament"] as const).map((k, i) => <Door key={k} n={i} kind={k} who={me} enter={enter} list={played.filter((p) => p.meet.kind === k)} />)}
        </div>
      </div>
      )}
    </div>
  );
}
