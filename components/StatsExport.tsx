"use client";

import { useState } from "react";
import { type Sheet, excel, zip } from "@/lib/excel";
import { csvOf, download } from "@/lib/folder";
import { t } from "@/lib/i18n";
import { usePref } from "@/lib/prefs";
import type { Field } from "@/lib/readCard";
import { type Played, type Player, fill } from "@/lib/stats";
import { type Parts, chartSheets, compareSheet, gameRows, playerSheets } from "@/lib/statsSheets";
import Dialog from "./Dialog";
import Icon from "./Icons";
import { type CompareProps, useCompare } from "./StatsCompare";
import { colsOf, onlyMe } from "./StatsGames";

// list = the games on the page now, who = the player its charts show ("" = the team), me = "Just me" is on
export type ExportProps = { name: string; list: Played[]; players: Player[]; who: string; me: string; field: Field; compare?: CompareProps };

// What to take along, as one Excel file with charts or as plain CSV
export default function StatsExport({ onClose, ...p }: ExportProps & { onClose: () => void }) {
  return p.compare ? <WithCompare {...p} compare={p.compare} onClose={onClose} /> : <Window {...p} onClose={onClose} />;
}
function WithCompare(p: ExportProps & { compare: CompareProps; onClose: () => void }) {
  const { a, b } = useCompare(p.compare);
  return <Window {...p} pair={a && b ? [a, b] : undefined} />;
}
function Window({ name, list, players, who, me, field, pair, onClose }: ExportProps & { pair?: [Parameters<typeof compareSheet>[0], Parameters<typeof compareSheet>[0]]; onClose: () => void }) {
  const [off, setOff] = usePref<Parts[]>("stats.exportOff", []), [csv, setCsv] = usePref("stats.exportCsv", false), [whoField] = usePref<Field>("stats.whoField", "elims");
  const [err, setErr] = useState("");
  const parts: { id: Parts; name: string; text: string }[] = [
    { id: "games", name: t.stats.partGames, text: t.stats.partGamesText },
    ...(pair ? [{ id: "compare" as const, name: t.stats.views.compare, text: fill(t.stats.partCompareText, { a: pair[0].name, b: pair[1].name }) }] : []),
    { id: "charts", name: t.stats.views.charts, text: t.stats.partChartsText },
    ...(me ? [] : [{ id: "players" as const, name: t.stats.views.players, text: t.stats.partPlayersText }]),
  ];
  const picked = parts.filter((x) => !off.includes(x.id));
  const save = () => {
    const sheets = picked.flatMap(({ id }): Sheet[] => {
      if (id === "games") return [{ name: t.stats.games, rows: gameRows(onlyMe(list, me), new Map(players.map((x) => [x.id, x.name]))) }];
      if (id === "compare") return [compareSheet(...pair!)];
      if (id === "charts") return chartSheets(list, field, who);
      return playerSheets(list, players, field, colsOf(list, "meet"), whoField);
    });
    if (!sheets.length) return setErr(t.stats.needGame);
    if (!csv) download(new Blob([excel(sheets)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), name, "xlsx");
    else if (sheets.length === 1) download(new Blob([csvOf(sheets[0].rows)], { type: "text/csv" }), name, "csv");
    else download(new Blob([zip(sheets.map((x) => [`${x.name}.csv`, csvOf(x.rows)]))], { type: "application/zip" }), name, "zip");
    onClose();
  };
  const box = "flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition-colors hover:border-accent";
  return (
    <Dialog title={t.stats.export} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save(); }}>
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="mb-2 font-bold">{t.stats.exportAs}</legend>
          {[false, true].map((c) => (
            <label key={String(c)} className={`${box} ${csv === c ? "border-accent bg-line" : "border-edge"}`}>
              <input type="radio" name="as" checked={csv === c} onChange={() => setCsv(c)} className="mt-1 size-4 accent-accent" />
              <span><b className="block">{c ? t.stats.asCsv : t.stats.asExcel}</b><span className="text-sm text-muted">{c ? t.stats.asCsvText : t.stats.asExcelText}</span></span>
            </label>
          ))}
        </fieldset>
        <fieldset className="mt-4 grid gap-2">
          <legend className="mb-2 font-bold">{t.stats.exportWhat}</legend>
          {parts.map((x) => (
            <label key={x.id} className={`${box} ${off.includes(x.id) ? "border-line" : "border-edge"}`}>
              <input type="checkbox" checked={!off.includes(x.id)} onChange={(e) => { setErr(""); setOff(e.target.checked ? off.filter((o) => o !== x.id) : [...off, x.id]); }} className="mt-0.5 size-5 shrink-0 accent-accent" />
              <span className="min-w-0"><b>{x.name}</b> <span className="text-sm text-muted">{x.text}</span></span>
            </label>
          ))}
        </fieldset>
        {err && <p role="alert" className="mt-3 text-red-400">{err}</p>}
        <button data-focus disabled={!picked.length} className="cta mt-4 min-h-11! gap-2 px-6! text-xl! disabled:opacity-50"><Icon name="download" className="size-5" />{t.stats.download}</button>
      </form>
    </Dialog>
  );
}
