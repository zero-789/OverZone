"use client";

import Image from "next/image";
import { useCallback, useState } from "react";
import { t } from "@/lib/i18n";
import { usePref } from "@/lib/prefs";
import { FIELDS, type Field } from "@/lib/readCard";
import { type Kind, type Played, type Player, dayName, fill, mapName, numberOf, overall, show } from "@/lib/stats";
import { Key } from "./HandKeys";
import Icon from "./Icons";
import Info from "./Info";
import { mapArt } from "./MapPanels";

export const tint = { scrim: "bg-link", tournament: "bg-accent" };
const BIG = ["elims", "damage", "survived", "rating"] as const;
const nameOf = (players: Player[], id: string) => players.find((p) => p.id === id)?.name ?? "";
const unit = (f: Field) => t.stats.fields[f] + (f === "survived" ? ` (${t.stats.min})` : "");

// Games as cards that open in place: the players, then the other teams of that game.
// who = the player whose numbers are on the card ("" = the team). pool = the games of all teams. solo = "Just me": nobody else is shown
export function GameCards({ list, pool, players, who, solo, picked }: { list: Played[]; pool: Played[]; players: Player[]; who: string; solo?: boolean; picked?: string }) {
  const [open, setOpen] = useState(picked ?? ""), [was, setWas] = useState(picked);
  if (was !== picked) { setWas(picked); if (picked) setOpen(picked); } // the address follows a moment later
  // the page above may have been scrolled down to the charts
  const reveal = useCallback((el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest" }), []);
  return (
    <ul className="mt-4 grid gap-2">
      {list.map((p) => {
        const g = p.game, on = open === g.id;
        return (
          <li key={g.id} className={`overflow-hidden rounded-xl border bg-panel transition-colors ${on || g.id === picked ? "border-accent/60" : "border-line hover:border-edge"}`}>
            <div ref={g.id === picked ? reveal : undefined} className="group relative flex scroll-my-24 items-center gap-x-4 pe-2 md:gap-x-6">
              <span aria-hidden className={`w-1.5 self-stretch ${tint[p.meet.kind]}`} />
              <p className="w-20 shrink-0 whitespace-nowrap py-3"><b className={`display text-4xl leading-none ${g.place === 1 ? "text-accent" : ""}`}>{g.place ? `#${g.place}` : "–"}</b>{g.place && g.teams ? <span className="text-sm text-muted">/{g.teams}</span> : null}</p>
              <span className="relative size-14 shrink-0 overflow-hidden rounded-lg bg-line max-sm:hidden">{mapArt[g.map] && <Image src={mapArt[g.map]} alt="" fill sizes="56px" className="object-cover" />}</span>
              <div className="min-w-0 flex-1 py-3">
                <h3 className="text-lg font-bold leading-snug sm:truncate group-hover:text-accent"><button aria-expanded={on} className="max-w-full text-start sm:truncate" onClick={() => setOpen(on ? "" : g.id)}>{p.meet.name}, {fill(t.stats.gameN, { n: p.n })}<span className="absolute inset-0" /></button></h3>
                <p className="text-sm text-muted sm:truncate">{[dayName(g.date), mapName(g.map)].filter(Boolean).join(", ")}</p>
                <p className="text-sm sm:hidden">{BIG.slice(0, 2).map((f) => <span key={f} dir="ltr" className="me-4 inline-block"><b className="tabular-nums">{show(numberOf(g, f, who), f, true)}</b> <span className="text-muted">{t.stats.fields[f]}</span></span>)}</p>
              </div>
              <dl className="flex shrink-0 max-sm:hidden">
                {BIG.map((f, i) => <div key={f} className={`flex w-20 flex-col-reverse text-end ${i > 1 ? "max-xl:hidden" : ""}`}><dt className="text-sm text-muted">{t.stats.fields[f]}</dt><dd className="text-xl font-bold leading-tight tabular-nums">{show(numberOf(g, f, who), f)}</dd></div>)}
              </dl>
              {!solo && <ul aria-label={t.stats.versus.players} className="grid w-64 shrink-0 grid-cols-2 gap-x-3 text-sm text-muted max-2xl:hidden">
                {g.rows.slice(0, 6).map((r) => <li key={r.p} className={`truncate ${r.p === who ? "font-bold text-text" : ""}`}>{nameOf(players, r.p)}</li>)}
              </ul>}
              <Icon name="chevron" className={`size-5 shrink-0 text-muted transition-transform duration-200 max-sm:me-2 ${on ? "rotate-180" : ""}`} />
            </div>
            {on && <Inside p={p} pool={pool} players={players} who={who} solo={solo} />}
          </li>
        );
      })}
    </ul>
  );
}

function Inside({ p, pool, players, who, solo }: { p: Played; pool: Played[]; players: Player[]; who: string; solo?: boolean }) {
  const g = p.game, most = Math.max(1, ...g.rows.map((r) => r.damage ?? 0));
  const rows = g.rows.filter((r) => !solo || r.p === who).sort((a, b) => (b.damage ?? 0) - (a.damage ?? 0));
  const teams = pool.filter((x) => x.meet.id === p.meet.id && x.game.date === g.date && x.n === p.n).sort((a, b) => (a.game.place ?? 99) - (b.game.place ?? 99));
  const cell = "px-2 py-2 text-end tabular-nums", head = "px-2 py-2 text-end text-sm font-normal text-muted";
  return (
    <div className="view-in border-t border-line bg-bg/40 px-3 pb-4 pt-2 md:px-6">
      {/* a phone is too narrow for eight columns: each player gets a small block */}
      <ul className="md:hidden">
        {[...rows.map((r) => ({ id: r.p, name: nameOf(players, r.p) })), ...(solo ? [] : [{ id: "", name: t.stats.team }])].map((x) => (
          <li key={x.id} className={`px-1 py-3 ${x.id === rows[0]?.p ? "" : "border-t border-line"}`}>
            <p className={`display truncate text-xl leading-tight ${x.id && x.id === who ? "text-accent" : ""}`}>{x.name}</p>
            <dl className="mt-1.5 grid grid-cols-4 gap-x-2 gap-y-2">
              {FIELDS.map((f) => <div key={f} className="flex flex-col-reverse"><dt className="truncate text-sm text-muted">{t.stats.fields[f]}</dt><dd className="text-lg font-bold leading-tight tabular-nums">{show(numberOf(g, f, x.id), f)}</dd></div>)}
            </dl>
          </li>
        ))}
      </ul>
      <div className="overflow-x-auto max-md:hidden">
        <table className="w-full min-w-[44rem] table-fixed">
          <thead><tr><th scope="col" className="w-44 px-2 text-start text-sm font-normal text-muted">{t.stats.player}</th>{FIELDS.map((f) => <th key={f} scope="col" className={head}>{unit(f)}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.p} className={`border-t border-line ${r.p === who ? "bg-line" : ""}`}>
                <th scope="row" className="truncate px-2 py-2 text-start font-bold">{nameOf(players, r.p)}</th>
                {FIELDS.map((f) => <td key={f} className={cell}>{show(r[f] ?? null, f)}{f === "damage" && <span aria-hidden className="mt-1 flex h-1 justify-end bg-line"><span className="bg-accent" style={{ width: `${((r.damage ?? 0) / most) * 100}%` }} /></span>}</td>)}
              </tr>
            ))}
            {!solo && <tr className="border-t border-edge">
              <th scope="row" className="px-2 py-2 text-start font-bold">{t.stats.team}</th>
              {FIELDS.map((f) => <td key={f} className={`${cell} font-bold`}>{show(numberOf(g, f, ""), f)}</td>)}
            </tr>}
          </tbody>
        </table>
      </div>
      {!solo && teams.length > 1 && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full table-fixed md:min-w-[36rem]">
            <caption className="display pb-1 text-start text-2xl">{t.stats.teamsHere}</caption>
            <thead><tr><th scope="col" className="w-14 px-2 text-start text-sm md:w-20 font-normal text-muted">{t.stats.place}</th><th scope="col" className="px-2 text-start text-sm font-normal text-muted">{t.stats.teamName}</th>{BIG.map((f, i) => <th key={f} scope="col" className={`${head} w-18 md:w-28 ${i > 1 ? "max-md:hidden" : ""}`}>{unit(f)}</th>)}</tr></thead>
            <tbody>
              {teams.map((x) => (
                <tr key={x.game.id} className={`border-t border-line ${x.game.id === g.id ? "bg-line" : ""}`}>
                  <td className="display px-2 text-2xl">{x.game.place ? `#${x.game.place}` : "–"}</td>
                  <th scope="row" className="px-2 py-2 text-start"><span className="block font-bold">{x.game.team || t.stats.myTeam}</span><span className="block truncate text-sm font-normal text-muted">{x.game.rows.map((r) => nameOf(players, r.p)).join(", ")}</span></th>
                  {BIG.map((f, i) => <td key={f} className={`${cell} ${i > 1 ? "max-md:hidden" : ""}`}>{show(numberOf(x.game, f, ""), f)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export const onlyMe = (list: Played[], me: string) => (me ? list.map((p) => ({ ...p, game: { ...p.game, rows: p.game.rows.filter((r) => r.p === me) } })) : list);

// Which number to look at, with an explanation of the words
export const Fields = ({ field, onPick }: { field: Field; onPick: (f: Field) => void }) => (
  <div className="relative flex min-w-0 max-w-full items-center gap-3">
    <Key k="A" />
    <div role="group" data-keys="row" aria-label={t.stats.show} className="flex min-w-0 gap-1 overflow-x-auto [scrollbar-width:none]">
      {FIELDS.map((f) => <button key={f} aria-pressed={f === field} onClick={() => onPick(f)} className={`min-h-11 shrink-0 px-1.5 -outline-offset-2 underline-offset-8 transition-colors hover:text-accent ${f === field ? "text-accent underline decoration-2" : "text-muted"}`}>{t.stats.fields[f]}</button>)}
    </div>
    <Key k="D" />
    <Info right about={t.stats.show} text={t.stats.fieldsInfo} />
  </div>
);

// Which player got what in which scrim, tournament or game. The colour is stronger where the number is higher
export type Col = { id: string; name: string; sub: string; kind: Kind; games: Played[] };
export const colsOf = (list: Played[], by: "meet" | "game"): Col[] =>
  [...Map.groupBy(list, (p) => (by === "meet" ? p.meet.id : p.game.id))].map(([id, of]) => ({
    id, games: of, kind: of[0].meet.kind,
    name: by === "meet" ? of[0].meet.name : fill(t.stats.gameN, { n: of[0].n }),
    sub: [dayName(of.at(-1)!.game.date, { day: "numeric", month: "short" }), by === "game" ? mapName(of[0].game.map) : of.length === 1 ? t.stats.oneGame : fill(t.stats.manyGames, { n: of.length })].filter(Boolean).join(", "),
  })).reverse();

export function WhoGotWhat({ cols, players, on, onPick }: { cols: Col[]; players: Player[]; on?: string; onPick: (col: Col, who: string, field: Field) => void }) {
  const [field, setField] = usePref<Field>("stats.whoField", "elims");
  const sum = field !== "survived" && field !== "rating";
  const value = (c: Col[], who: string) => overall(c.flatMap((x) => x.games.map((p) => p.game)), field, who, sum);
  const here = players.filter((p) => cols.some((c) => c.games.some((x) => x.game.rows.some((r) => r.p === p.id)))).map((p) => ({ ...p, all: value(cols, p.id) })).sort((a, b) => (b.all ?? -1) - (a.all ?? -1));
  const text = (n: number | null) => show(n, field, sum, !sum);
  const most = Math.max(1, ...cols.flatMap((c) => here.map((p) => value([c], p.id) ?? 0)));
  const side = "sticky start-0 z-10 border-e border-line bg-bg px-3 text-start max-md:w-28 max-md:px-1 md:w-56";
  return (
    <section aria-labelledby="who-what">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-1">
        <h2 id="who-what" className="display text-3xl leading-none">{t.stats.whoWhat}</h2>
        <Fields field={field} onPick={setField} />
      </div>
      <div className="mt-2 overflow-x-auto overscroll-x-contain">
        <table className="w-full min-w-[calc(11rem+var(--n)*6rem)] table-fixed border-collapse md:min-w-[calc(20rem+var(--n)*9.5rem)] md:max-w-[calc(20rem+var(--n)*16rem)]" style={{ "--n": cols.length } as React.CSSProperties}>
          <thead>
            <tr>
              <th scope="col" className={`${side} text-sm font-normal text-muted`}>{t.stats.player}</th>
              <th scope="col" className="w-16 px-2 text-end text-sm font-normal text-muted md:w-24 md:px-3">{sum ? t.stats.total : t.stats.average}</th>
              {cols.map((c) => (
                <th key={c.id} scope="col" className={`p-0 text-start font-normal ${c.id === on ? "bg-line" : ""}`}>
                  <button onClick={() => onPick(c, "", field)} title={c.name} className="group/col flex min-h-14 w-full items-center gap-2 px-2 text-start hover:text-accent">
                    <span aria-hidden className={`h-8 w-1 shrink-0 ${tint[c.kind]}`} /><span className="min-w-0"><b className="block leading-tight sm:truncate">{c.name}</b><span className="block text-sm leading-tight sm:truncate text-muted">{c.sub}</span></span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {here.map((p) => (
              <tr key={p.id} className="border-t border-line">
                <th scope="row" className={`${side} display truncate text-lg md:text-2xl`}>{p.name}</th>
                <td className="display px-2 text-end text-2xl tabular-nums md:px-3">{text(p.all)}</td>
                {cols.map((c) => {
                  const n = value([c], p.id), top = here.length > 1 && !!n && here.every((x) => (value([c], x.id) ?? 0) <= n);
                  return (
                    <td key={c.id} className="p-0.5">
                      {n === null ? <span className="grid h-11 place-items-center text-muted">–</span> : (
                        <button onClick={() => onPick(c, p.id, field)} aria-label={`${p.name}, ${c.name}: ${text(n)} ${t.stats.fields[field]}`} style={{ backgroundColor: `rgb(255 176 32 / ${(0.03 + (n / most) * 0.27).toFixed(2)})` }}
                          className={`h-11 w-full rounded-md text-lg tabular-nums outline-offset-0 transition-shadow hover:ring-2 hover:ring-accent ${top ? "font-bold text-accent" : ""}`}>{text(n)}</button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
            <tr className="border-t border-edge">
              <th scope="row" className={`${side} h-12 font-bold`}>{t.stats.team}</th>
              <td className="px-3 text-end font-bold tabular-nums">{text(value(cols, ""))}</td>
              {cols.map((c) => <td key={c.id} className="text-center font-bold tabular-nums">{text(value([c], ""))}</td>)}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-muted">{sum ? t.stats.whoSum : t.stats.whoAvg}</p>
    </section>
  );
}
