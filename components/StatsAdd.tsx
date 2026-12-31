"use client";

import { useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import { statMaps } from "@/lib/maps";
import { uid } from "@/lib/plans";
import { FIELDS, readCard, type Box, type Field, type ReadCard } from "@/lib/readCard";
import { cuts, readMap, readName, type Cuts, type ReadName, type Source } from "@/lib/readNames";
import { teamsOf } from "@/lib/faces";
import { usePref } from "@/lib/prefs";
import { type Game, type Kind, type Meet, type Player, findMeet, guessNames, sign, today, withPlayers, squadOf, teamFor, type Squad } from "@/lib/stats";
import Icon from "./Icons";

type Row = { key: string; name?: string; read?: ReadName; print: string; at?: { line: Box; name: Box; numbers: Box }; v: Record<Field, string>; unsure: Field[] };
type Draft = { id: string; url?: string; naming?: boolean; small?: boolean; keep?: boolean; ratio: number; state: "reading" | "read" | "failed" | "hand"; place: string; teams: string; map: string; team?: string; rows: Row[] }; // team = typed by you, otherwise found from the players
export type Editing = { meet: Meet; game: Game };

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));
const box = "h-11 w-full min-w-0 rounded-lg border bg-bg px-3 text-text outline-none transition-colors hover:border-muted focus:border-accent";
const plain = "glow inline-flex min-h-11 items-center gap-2 rounded-lg border border-edge px-4 font-bold";
const blank = Object.fromEntries(FIELDS.map((f) => [f, ""])) as Record<Field, string>;
const newRow = (): Row => ({ key: uid(), print: "", v: blank, unsure: [] });
const pictures = (l: FileList | null | undefined) => [...(l ?? [])].filter((f) => f.type.startsWith("image/") || (!f.type && /\.(png|jpe?g|webp|avif|heic|heif)$/i.test(f.name))); // Files and Drive on a phone can leave the type out

// Pictures dropped or pasted anywhere on the page
export function useFiles(take: (files: File[]) => void) {
  const run = useRef(take);
  const [over, setOver] = useState(false);
  useEffect(() => { run.current = take; });
  useEffect(() => {
    const over = (e: DragEvent) => { if (e.dataTransfer?.types.includes("Files")) { e.preventDefault(); setOver(true); } };
    const out = (e: DragEvent) => { if (!e.relatedTarget) setOver(false); }; // left the window
    const drop = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes("Files")) return;
      e.preventDefault(); // else the browser opens the picture and leaves the page
      setOver(false);
      const f = pictures(e.dataTransfer.files);
      if (f.length) run.current(f);
    };
    const paste = (e: ClipboardEvent) => { const f = pictures(e.clipboardData?.files); if (f.length) run.current(f); };
    window.addEventListener("dragover", over); window.addEventListener("dragleave", out); window.addEventListener("drop", drop); window.addEventListener("paste", paste);
    return () => { window.removeEventListener("dragover", over); window.removeEventListener("dragleave", out); window.removeEventListener("drop", drop); window.removeEventListener("paste", paste); };
  }, []);
  return over && (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-bg/80 p-6">
      <p className="display rounded-xl border-2 border-dashed border-accent bg-panel px-10 py-8 text-4xl text-accent">{t.stats.dropNow}</p>
    </div>
  );
}

// For a copied picture, without the keyboard. Ctrl+V works everywhere on the page too
export function PasteButton({ className = plain, onFiles, onError }: { className?: string; onFiles: (f: File[]) => void; onError: (text: string) => void }) {
  const paste = async () => {
    try {
      const files: File[] = [];
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((x) => x.startsWith("image/"));
        if (type) files.push(new File([await item.getType(type)], `${t.stats.pasted}.png`, { type }));
      }
      if (files.length) onFiles(files); else onError(t.stats.noPaste);
    } catch { onError(t.stats.pasteBlocked); }
  };
  return <button type="button" className={className} onClick={() => void paste()}><Icon name="copy" className="size-5 text-accent" />{t.stats.paste}</button>;
}

export function FileButton({ className, onFiles, children }: { className: string; onFiles: (f: File[]) => void; children: React.ReactNode }) {
  return (
    <label className={`${className} cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent`}>
      <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { const f = pictures(e.target.files); e.target.value = ""; if (f.length) onFiles(f); }} />
      {children}
    </label>
  );
}

const count = (c: ReadCard | null) => (c ? c.rows.reduce((n, r) => n + Object.keys(r.stats).length - r.unsure.length, 0) : 0);
const clear = (c: ReadCard | null) => !!c && c.rows.length === 4 && c.rows.every((r) => r.unsure.length < 2);
// shortcut: runs on the page itself, about 0.1 to 0.5 s a picture; move to a worker if people add dozens at once
function readImage(img: Source, heights = [1000, 620, 1500]) {
  let best: ReadCard | null = null;
  // a cut-out table has much bigger numbers than a full screen, so other sizes are tried when the first one is not clear
  for (const h of heights) {
    const c = document.createElement("canvas");
    c.height = h;
    c.width = Math.min(4000, Math.max(1, Math.round((img.width * h) / img.height)));
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.imageSmoothingQuality = "high";
    g.drawImage(img, 0, 0, c.width, c.height);
    const got = readCard(g.getImageData(0, 0, c.width, c.height));
    c.width = c.height = 0; // iPhone and iPad only give a page so much memory for canvases, and free it late
    if (count(got) > count(best)) best = got;
    if (clear(best)) break;
  }
  // under 10 pixels an 8 and a 0 look the same: every number must be checked
  const small = !!best && best.size * img.height < 10;
  return best && { ...best, small, rows: small ? best.rows.map((r) => ({ ...r, unsure: [...FIELDS] })) : best.rows };
}
// a part of the picture from top to bottom, turned a little
function part(img: ImageBitmap, y: number, h: number, turn = 0) {
  const c = document.createElement("canvas"), g = c.getContext("2d")!;
  c.width = img.width; c.height = Math.round(h);
  g.translate(c.width / 2, c.height / 2); g.rotate((turn * Math.PI) / 180);
  g.drawImage(img, -c.width / 2, -c.height / 2 - y);
  return c;
}
// The card in a picture. Not found as it is: a phone held upright shows it as a thin strip, and a photo of a screen is never quite straight
async function findCard(img: ImageBitmap) {
  let src: Source = img, card = readImage(img);
  const w = img.width, h = img.height, points = (c: ReadCard | null) => count(c) + (c?.mode ? 4 : 0);
  const tries = clear(card) ? [] : [
    ...(h > w ? Array.from({ length: Math.ceil((h - w * 0.8) / (w * 0.3)) + 1 }, (_, i) => ({ y: Math.min(i * w * 0.3, h - w * 0.8), h: w * 0.8, turn: 0, at: [1500, 1000] })) : []),
    ...(h <= w ? [1, -1, 2, -2, 3, -3] : []).map((turn) => ({ y: 0, h, turn, at: [1000] })),
  ];
  for (const x of tries) {
    if (x.turn && count(card) > 16) break; // straight enough
    await new Promise((r) => setTimeout(r));
    const c = part(img, x.y, x.h, x.turn), got = readImage(c, x.at);
    if (points(got) > points(card)) { if (src instanceof HTMLCanvasElement) src.width = 0; src = c; card = got; } else c.width = 0;
  }
  return { src, card };
}

const fromGame = (g: Game, players: Player[]): Draft => ({
  id: g.id, keep: true, ratio: 1, state: "hand", place: g.place?.toString() ?? "", teams: g.teams?.toString() ?? "", map: g.map, team: g.team ?? "",
  rows: g.rows.map((r) => ({ key: uid(), print: "", name: players.find((p) => p.id === r.p)?.name ?? "", unsure: [], v: Object.fromEntries(FIELDS.map((f) => [f, r[f]?.toString() ?? ""])) as Record<Field, string> })),
});

// One part of the screenshot, as wide as its place
function Part({ url, ratio, at, label }: { url: string; ratio: number; at: Box; label?: string }) {
  return (
    <div role={label ? "img" : undefined} aria-label={label} aria-hidden={!label} className="relative w-full overflow-hidden rounded-lg bg-black" style={{ aspectRatio: (at.w * ratio) / at.h }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a picture that only exists in this tab */}
      <img src={url} alt="" className="absolute max-w-none" style={{ width: `${100 / at.w}%`, left: `${(-at.x / at.w) * 100}%`, top: `${(-at.y / at.h) * 100}%` }} />
    </div>
  );
}

// Screenshots -> numbers you check -> saved games. Also changes a game that is already saved.
export default function StatsAdd({ files, editing, into, example, meets, players, onSave, onClose }: {
  files: File[]; editing?: Editing; into?: Meet; example?: boolean; meets: Meet[]; players: Player[];
  onSave: (meet: Meet, players: Player[], from?: Meet) => void; onClose: () => void;
}) {
  const start = editing?.meet ?? into;
  const [kind, setKind] = useState<Kind>(start?.kind ?? "scrim");
  const [name, setName] = useState(start?.name ?? (example ? t.stats.exampleName : ""));
  const [date, setDate] = useState(editing?.game.date ?? today()); // today on this computer, unless they pick another day
  const [drafts, setDrafts] = useState<Draft[]>(() => (editing ? [fromGame(editing.game, players)] : []));
  const [open, setOpen] = useState(editing?.game.id ?? "");
  const [picked] = usePref("stats.team", "");
  const [err, setErr] = useState("");
  const [bad, setBad] = useState("");
  const top = useRef<HTMLHeadingElement>(null);
  const urls = useRef<string[]>([]);
  const change = (id: string, to: (d: Draft) => Draft) => { setErr(""); setDrafts((all) => all.map((d) => (d.id === id ? to(d) : d))); };
  const setRow = (d: Draft, key: string, to: (r: Row) => Row) => change(d.id, (x) => ({ ...x, rows: x.rows.map((r) => (r.key === key ? to(r) : r)) }));

  const add = async (list: File[]) => {
    setErr("");
    const made = [...list].sort((a, b) => a.lastModified - b.lastModified || a.name.localeCompare(b.name, undefined, { numeric: true }))
      .map((file) => { const url = URL.createObjectURL(file); urls.current.push(url); return { file, d: { id: uid(), url, ratio: 16 / 9, state: "reading", place: "", teams: "", map: "", rows: [] } as Draft }; });
    setDrafts((all) => [...all, ...made.map((m) => m.d)]);
    setOpen((o) => o || made[0].d.id);
    const text: { id: string; keys: string[]; cut: Cuts }[] = [];
    for (const { file, d } of made) {
      await new Promise((r) => setTimeout(r)); // let the page draw in between
      let img: ImageBitmap;
      try { img = await createImageBitmap(file); } catch {
        setDrafts((all) => all.filter((x) => x.id !== d.id));
        setOpen((o) => (o === d.id ? made.find((m) => m.d.id !== d.id)?.d.id ?? "" : o));
        setErr(fill(t.stats.notImage, { name: file.name }));
        continue;
      }
      try {
        const { src, card } = await findCard(img), ratio = src.width / src.height, keys = card?.rows.map(() => uid()) ?? [];
        if (card) text.push({ id: d.id, keys, cut: cuts(src, card) });
        let url = d.url; // a part of the picture, or a straightened one, is also what you see
        if (src instanceof HTMLCanvasElement) {
          const blob = await new Promise<Blob | null>((r) => src.toBlob(r, "image/jpeg", 0.9));
          if (blob) urls.current.push((url = URL.createObjectURL(blob)));
          src.width = 0;
        }
        change(d.id, (x) => ({
          ...x, url, ratio, naming: !!card, small: card?.small, state: card ? "read" : "failed", place: card?.place?.toString() ?? "", teams: card?.teams?.toString() ?? "",
          rows: card ? card.rows.map((r, i) => ({ key: keys[i], print: r.print, at: { line: r.line, name: r.name, numbers: r.numbers }, unsure: r.unsure, v: Object.fromEntries(FIELDS.map((f) => [f, r.stats[f]?.toString() ?? ""])) as Record<Field, string> })) : [1, 2, 3, 4].map(newRow),
        }));
      } catch { change(d.id, (x) => ({ ...x, state: "failed", rows: [1, 2, 3, 4].map(newRow) })); } // one bad picture never stops the others
      img.close();
    }
    // the names and maps come a moment later, card by card; the numbers can be checked already. What can't be read, you type
    for (const { id, keys, cut } of text) {
      const map = await readMap(cut.map, statMaps.map((m) => m.id)).catch(() => "");
      setDrafts((all) => all.map((x) => (x.id === id ? { ...x, map: x.map || map } : x)));
      const names: ReadName[] = [];
      for (const n of cut.names) names.push(await readName(n).catch(() => ({ text: "", sure: false })));
      setDrafts((all) => all.map((x) => (x.id === id ? { ...x, naming: false, rows: x.rows.map((r) => ({ ...r, read: names[keys.indexOf(r.key)] })) } : x)));
    }
  };
  const began = useRef(false);
  useEffect(() => {
    if (began.current) return; // only once: a second focus would pull you back to the top
    began.current = true;
    top.current?.focus();
    if (files.length) queueMicrotask(() => void add(files));
  });
  // development closes and opens every part once, so the pictures are only freed when this one stays closed
  const here = useRef(false);
  useEffect(() => { const u = urls.current; here.current = true; return () => { here.current = false; setTimeout(() => { if (!here.current) u.forEach((x) => URL.revokeObjectURL(x)); }, 1000); }; }, []);
  const dropping = useFiles((f) => { if (!editing) void add(f); });
  const dirty = drafts.length > 0 && !editing;
  useEffect(() => {
    if (!dirty) return;
    const on = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", on);
    return () => window.removeEventListener("beforeunload", on);
  }, [dirty]);

  // names you typed on one card fill in the other cards at once
  const typed = drafts.flatMap((d) => d.rows.flatMap((r) => (r.name?.trim() && r.print ? [{ name: r.name.trim(), print: r.print }] : [])));
  const known = [...typed, ...players.flatMap((p) => p.prints.map((print) => ({ name: p.name, print })))];
  const simple = (s: string) => s.toLowerCase().replace(/[\s_.-]/g, "").replace(/[0dq]/g, "o").replace(/[1|i]/g, "l"); // letters that are easily mixed up
  const named = drafts.map((d) => {
    const taken = d.rows.map((r) => r.name?.trim().toLowerCase()).filter(Boolean);
    const guess = guessNames(d.rows.map((r) => (r.name === undefined ? r.print : "")), known.filter((k) => !taken.includes(k.name.toLowerCase())));
    // 1 what you typed, 2 a name whose picture is known, 3 a known name that reads almost the same, 4 what was read
    const names = d.rows.map((r, i) => r.name ?? (guess[i] || (r.read?.text && known.find((k) => simple(k.name) === simple(r.read!.text))?.name) || r.read?.text || ""));
    d.rows.forEach((r, i) => { if (names[i].trim() && r.print) known.push({ name: names[i].trim(), print: r.print }); }); // the next cards use the same spelling
    return names;
  });
  // which team each card belongs to. Typed ones count first
  const teamText = (v: string) => (v.trim().toLowerCase() === t.stats.myTeam.toLowerCase() ? "" : v.trim());
  const squads: Squad[] = example ? [] : meets.flatMap((m) => m.games.filter((g) => g.id !== editing?.game.id).map((g) => squadOf(g, players)));
  drafts.forEach((d, i) => { if (d.team !== undefined) squads.push({ team: teamText(d.team), names: named[i] }); });
  const own = teamsOf([]).own, isNew = (n: string) => !squads.some((s) => s.team === n);
  const teamOf = drafts.map((d, i) => {
    if (d.team !== undefined) return teamText(d.team);
    const found = teamFor(named[i], squads);
    const team = isNew(found) && own.includes(picked) && isNew(picked) && !example ? picked : found; // the first players of a team you just made
    if (named[i].some((n) => n.trim())) squads.push({ team, names: named[i] });
    return team;
  });
  const teamCount = new Set(teamOf).size;
  const nOf = (i: number) => teamOf.slice(0, i + 1).filter((x) => x === teamOf[i]).length; // each team has its own game 1
  const statsOf = (d: Draft) => d.rows.map((r) => Object.fromEntries(FIELDS.flatMap((f) => (r.v[f].trim() === "" || isNaN(Number(r.v[f])) ? [] : [[f, Number(r.v[f])]]))) as Partial<Record<Field, number>>);
  const full = (d: Draft) => statsOf(d).filter((r) => Object.keys(r).length);
  const saved = new Set(meets.flatMap((m) => m.games.filter((g) => g.id !== editing?.game.id).map((g) => sign(g.rows))));
  const same = (d: Draft, i: number) => drafts.slice(0, i).findIndex((x) => sign(full(x)) === sign(full(d)));
  const twin = drafts.map((d, i) => !d.keep && d.state !== "reading" && full(d).length > 0 && (saved.has(sign(full(d))) || same(d, i) >= 0));

  // a picture that could not be read and that you left empty is left out, so it never holds up the others
  const unread = drafts.map((d, i) => d.state === "failed" && !full(d).length && !named[i].some((n) => n.trim()));
  const save = () => {
    const stop = (id: string, text: string, key = "") => { setOpen(id); setErr(text); setBad(key); if (key) setTimeout(() => document.getElementById(key.startsWith("map-") ? key : `name-${key}`)?.focus()); };
    let people = players;
    const games: Game[] = [];
    for (const [i, d] of drafts.entries()) {
      if (twin[i] || unread[i]) continue;
      const nums = statsOf(d), rows = d.rows.map((r, k) => ({ r, name: named[i][k].trim(), nums: nums[k] })).filter((x) => x.name || Object.keys(x.nums).length);
      if (!rows.some((x) => Object.keys(x.nums).length)) return stop(d.id, t.stats.needGame);
      const empty = rows.find((x) => !x.name);
      if (empty) return stop(d.id, t.stats.needName, empty.r.key);
      if (!d.map) return stop(d.id, t.stats.needMap, `map-${d.id}`);
      const twice = rows.find((x, k) => rows.slice(0, k).some((y) => y.name.toLowerCase() === x.name.toLowerCase()));
      if (twice) return stop(d.id, t.stats.twice, twice.r.key);
      const { players: next, ids } = withPlayers(people, rows.map((x) => ({ name: x.name, print: x.r.print })));
      people = next;
      games.push({ id: d.id, date, place: Number(d.place) || null, teams: Number(d.teams) || null, map: d.map, ...(teamOf[i] ? { team: teamOf[i] } : {}), sorted: true, rows: rows.map((x, k) => ({ p: ids[k], ...x.nums })) });
    }
    if (!games.length) return setErr(drafts.length ? t.stats.dup : t.stats.needGame);
    const label = name.trim() || t.stats.kind[kind];
    // "add to this scrim" and an edit keep their own one, as long as you leave its name and day alone
    const kept = start && start.kind === kind && start.name === label && (kind === "tournament" || start.games.some((g) => g.date === date)) ? start : undefined;
    const meet = kept ?? findMeet(meets, kind, label, date) ?? { id: uid(), name: label, kind, games: [] };
    const old = editing && meet.id === editing.meet.id;
    onSave({ ...meet, games: old ? meet.games.map((g) => (g.id === editing.game.id ? games[0] : g)) : [...meet.games, ...games] }, people, editing && !old ? editing.meet : undefined);
  };
  const leave = () => { if (!dirty || example || confirm(t.stats.leave)) onClose(); };
  const remove = (id: string) => {
    const rest = drafts.filter((d) => d.id !== id);
    setDrafts(rest); setErr("");
    if (open === id) setOpen(rest[0]?.id ?? "");
  };

  const now = drafts.findIndex((d) => d.id === open), d = drafts[now];
  // known names are there at once, the map comes a moment later: saving before that lost it
  const reading = drafts.some((x, i) => x.state === "reading" || (x.naming && (!x.map || named[i].some((n) => !n.trim()))));
  const left = twin.filter(Boolean).length;
  const copyOf = (x: Draft, i: number) => { const n = same(x, i); return n < 0 ? t.stats.savedBefore : fill(t.stats.sameAs, { n: nOf(n) }); };
  const ready = drafts.filter((_, i) => !twin[i] && !unread[i]).length, lost = unread.filter(Boolean).length;
  const marks = d ? d.rows.reduce((n, r) => n + r.unsure.length, 0) : 0;
  const says = !d ? "" : d.state === "reading" ? t.stats.wait : twin[now] ? `${copyOf(d, now)}. ${t.stats.dup}` : d.naming ? t.stats.naming : d.state === "failed" ? t.stats.notRead : d.state === "read" ? (marks && d.small ? t.stats.small : marks > 1 ? fill(t.stats.unsure, { n: marks }) : marks ? t.stats.unsureOne : t.stats.read) : "";
  const num = (v: string, dot: boolean) => v.replace(",", ".").replace(dot ? /[^\d.]/g : /\D/g, "").slice(0, dot ? 5 : 4);

  return (
    <div className="px-4 pb-24 pt-6 md:px-10">
      {!editing && dropping}
      <button onClick={leave} className="-ms-2 inline-flex min-h-11 items-center gap-1 px-2 font-bold text-link hover:text-accent"><Icon name="chevron" className="size-5 rotate-90" />{t.stats.back}</button>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <h1 ref={top} tabIndex={-1} className="display text-5xl leading-none outline-none! max-sm:text-4xl short:text-4xl">{editing ? t.stats.editGame : t.stats.add}</h1>
        {drafts.length > 0 && <div className="flex flex-wrap items-center justify-end gap-x-5 gap-y-2 max-sm:w-full">
          {lost > 0 && ready > 0 && !reading && <p className="text-sm text-muted">{lost > 1 ? fill(t.stats.lost, { n: lost }) : t.stats.lostOne}</p>}
          {left > 0 && !reading && <p className="text-sm text-muted">{left > 1 ? fill(t.stats.leftOut, { n: left }) : t.stats.leftOutOne}</p>}
          <button className="cta disabled:opacity-50 max-sm:w-full" disabled={reading || !ready} onClick={save}>{reading ? t.stats.reading : editing ? t.stats.save : ready > 1 ? fill(t.stats.saveMany, { n: ready }) : t.stats.saveOne}</button></div>}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-4 max-sm:mt-4 sm:justify-start sm:gap-4 lg:grid-cols-[auto_minmax(0,26rem)_auto] sm:items-end">
        <fieldset className="max-sm:col-span-2">
          <legend className="mb-1.5 text-sm text-muted">{t.stats.type}</legend>
          <div className="flex gap-2">
            {(["scrim", "tournament"] as const).map((k) => (
              <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)} className={`min-h-11 rounded-lg border px-4 font-bold transition-colors max-sm:flex-1 ${kind === k ? "border-accent bg-line text-accent" : "border-edge hover:border-accent"}`}>{t.stats.kind[k]}</button>
            ))}
          </div>
        </fieldset>
        <label className="block"><span className="mb-1.5 block text-sm text-muted">{t.stats.name}</span>
          <input list="meet-names" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder={t.stats.nameHint} className={`${box} border-edge`} />
          <datalist id="meet-names">{[...new Set(meets.filter((m) => m.kind === kind).map((m) => m.name))].map((n) => <option key={n} value={n} />)}</datalist>
        </label>
        <label className="block"><span className="mb-1.5 block text-sm text-muted">{t.stats.date}</span>
          <input type="date" required value={date} onChange={(e) => { if (e.target.value) setDate(e.target.value); }} className={`${box} border-edge`} />
        </label>
      </div>
      <p className="mt-2 text-sm text-muted">{t.stats.sameHelp}{teamCount > 1 && <b className="text-text"> {fill(t.stats.teamsFound, { n: teamCount })}</b>}</p>

      {!editing && (
        <div data-keys="row" className={`mt-6 flex flex-wrap items-stretch gap-2 ${drafts.length ? "bg-bg py-2 md:sticky md:top-0 md:z-10" : ""}`}>
          {drafts.map((x, i) => (
            <button key={x.id} aria-pressed={x.id === open} onClick={() => setOpen(x.id)}
              className={`flex min-h-14 items-center gap-3 rounded-lg border py-1.5 ps-1.5 pe-4 font-bold transition-colors ${x.id === open ? "border-accent text-accent" : "border-edge hover:border-accent"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a picture that only exists in this tab */}
              {x.url ? <img src={x.url} alt="" className="h-10 w-16 rounded-lg object-cover" /> : <span className="w-2" />}
              <span className="text-start">{fill(t.stats.gameN, { n: nOf(i) })}{teamCount > 1 && <span className="block text-sm font-normal text-muted">{teamOf[i] || t.stats.myTeam}</span>}{twin[i] && <span className="block text-sm font-normal text-muted">{copyOf(x, i)}</span>}</span>
              {twin[i] ? <Icon name="copy" className="size-5 text-muted" /> : x.state === "reading" ? <span className="text-sm text-muted">{t.stats.reading}</span>
                : x.state === "failed" || x.rows.some((r) => r.unsure.length) || x.naming || !x.map || named[i].some((n) => !n.trim()) ? <span aria-hidden className="size-2.5 rounded-full bg-accent" /> : <Icon name="check" className="size-5 text-link" />}
            </button>
          ))}
          <FileButton onFiles={(f) => void add(f)} className={drafts.length ? `${plain} border-dashed min-h-14!` : "flex min-h-72 w-full flex-col items-center justify-center gap-5 rounded-xl border-2 border-dashed border-edge p-6 text-center transition-colors hover:border-accent"}>
            {drafts.length ? <><Icon name="plus" className="size-5 text-accent" />{t.stats.moreShots}</> : <><Icon name="download" className="size-12 rotate-180 text-accent" /><span className="display text-3xl leading-none">{t.stats.drop}</span></>}
          </FileButton>
          <PasteButton className={`${plain} ${drafts.length ? "min-h-14! border-dashed" : ""}`} onFiles={(f) => void add(f)} onError={setErr} />
          {!drafts.length && <button className={plain} onClick={() => { const n: Draft = { id: uid(), ratio: 1, state: "hand", place: "", teams: "", map: "", rows: [1, 2, 3, 4].map(newRow) }; setDrafts([n]); setOpen(n.id); }}><Icon name="edit" className="size-5 text-muted" />{t.stats.hand}</button>}
        </div>
      )}
      {err && <p role="alert" className="mt-4 font-bold text-red-400">{err}</p>}

      {d && (
        <div className={`mt-6 grid gap-6 ${d.url ? "xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]" : ""}`}>
          {d.url && (
            <div className="max-xl:order-last">
              {/* eslint-disable-next-line @next/next/no-img-element -- a picture that only exists in this tab */}
              <img src={d.url} alt={t.stats.shot} className="w-full rounded-lg border border-line" />
              <button onClick={() => remove(d.id)} className={`${plain} mt-3`}><Icon name="trash" className="size-5 text-muted" />{t.stats.remove}</button>
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
              <div>
                <span id="place-label" className="mb-1.5 block text-sm text-muted">{t.stats.place}</span>
                <span className="flex items-center gap-2">
                  <input aria-labelledby="place-label" inputMode="numeric" value={d.place} onChange={(e) => change(d.id, (x) => ({ ...x, place: num(e.target.value, false).slice(0, 2) }))} className={`${box} w-16! text-center font-bold ${d.place || d.state !== "read" ? "border-edge" : "border-accent"}`} />
                  <span className="text-muted">{t.stats.placeOf}</span>
                  <input aria-label={t.feed.teams} inputMode="numeric" value={d.teams} onChange={(e) => change(d.id, (x) => ({ ...x, teams: num(e.target.value, false).slice(0, 2) }))} className={`${box} w-16! border-edge text-center`} />
                </span>
              </div>
              <label className="block w-44"><span className="mb-1.5 block text-sm text-muted">{t.stats.teamName}</span>
                <input list="team-names" maxLength={30} value={d.team ?? (teamOf[now] || t.stats.myTeam)} onFocus={(e) => e.target.select()} onChange={(e) => change(d.id, (x) => ({ ...x, team: e.target.value }))} placeholder={t.stats.myTeam} className={`${box} border-edge`} />
                <datalist id="team-names">{[...new Set([t.stats.myTeam, ...own, ...squads.flatMap((s) => s.team || [])])].map((n) => <option key={n} value={n} />)}</datalist>
              </label>
              <label className="block"><span className="mb-1.5 block text-sm text-muted">{t.stats.map}</span>
                <select id={`map-${d.id}`} value={d.map} aria-invalid={bad === `map-${d.id}` && !!err} onChange={(e) => change(d.id, (x) => ({ ...x, map: e.target.value }))} className={`${box} ${d.map || d.naming ? "border-edge" : "border-accent"}`}>
                  <option value="" disabled>{t.stats.noMap}</option>
                  {statMaps.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  <option value="other">{t.stats.otherMap}</option>
                </select>
              </label>
              <p role="status" className={`min-h-6 flex-1 basis-64 text-sm ${marks || d.state === "failed" ? "font-bold text-accent" : "text-muted"}`}>{says}</p>
              {twin[now] && <button className={plain} onClick={() => change(d.id, (x) => ({ ...x, keep: true }))}><Icon name="plus" className="size-5 text-accent" />{t.stats.keep}</button>}
            </div>
            {d.state === "reading" ? <div className="load-pulse mt-5 h-72 rounded-xl bg-panel" /> : (
              <ul className="mt-5 grid gap-4">
                {d.rows.map((r, k) => (
                  <li key={r.key} className="rounded-xl border border-line bg-panel p-3">
                    {/* the row as it is on the screenshot, above its boxes. A phone is too narrow for all of it: name first, then the numbers */}
                    {d.url && r.at && (
                      <div className="mb-3">
                        <div className="max-md:hidden"><Part url={d.url} ratio={d.ratio} at={r.at.line} label={t.stats.shot} /></div>
                        <div className="grid gap-2 md:hidden"><div className="w-2/5"><Part url={d.url} ratio={d.ratio} at={r.at.name} /></div><Part url={d.url} ratio={d.ratio} at={r.at.numbers} label={t.stats.shot} /></div>
                      </div>
                    )}
                    <div className="grid grid-cols-4 gap-2 md:grid-cols-[minmax(10rem,2fr)_repeat(8,minmax(0,1fr))_2.75rem] md:items-end">
                      <label className="col-span-3 block md:col-span-1"><span className="mb-1 block text-sm text-muted">{t.stats.player} {k + 1}</span>
                        <input id={`name-${r.key}`} list="player-names" maxLength={30} autoComplete="off" value={named[now][k]} placeholder={d.naming ? t.stats.reading : t.stats.playerName} aria-invalid={bad === r.key && !!err}
                          onChange={(e) => setRow(d, r.key, (x) => ({ ...x, name: e.target.value }))}
                          className={`${box} font-bold ${named[now][k].trim() && (r.name !== undefined || r.read?.sure !== false || named[now][k] !== r.read.text) ? "border-edge" : "border-accent"}`} />
                      </label>
                      {FIELDS.map((f) => {
                        const odd = r.unsure.includes(f), sure = () => { if (odd) setRow(d, r.key, (x) => ({ ...x, unsure: x.unsure.filter((u) => u !== f) })); };
                        return (
                          <label key={f} className="block min-w-0"><span className={`mb-1 block truncate text-sm ${odd ? "text-accent" : "text-muted"}`}>{t.stats.fields[f]}</span>
                            <input inputMode="decimal" value={r.v[f]} onBlur={sure} onFocus={(e) => e.target.select()}
                              onChange={(e) => setRow(d, r.key, (x) => ({ ...x, v: { ...x.v, [f]: num(e.target.value, f === "survived" || f === "rating") } }))}
                              className={`${box} px-1! text-center tabular-nums ${odd ? "border-accent bg-accent/15" : "border-edge"}`} />
                          </label>
                        );
                      })}
                      <button aria-label={`${t.stats.removeRow}: ${named[now][k] || k + 1}`} title={t.stats.removeRow} onClick={() => change(d.id, (x) => ({ ...x, rows: x.rows.filter((q) => q.key !== r.key) }))}
                        className="grid size-11 place-items-center self-end rounded-lg text-muted transition-colors hover:bg-line hover:text-accent max-md:col-start-4 max-md:row-start-1 max-md:justify-self-end"><Icon name="close" className="size-5" /></button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <datalist id="player-names">{[...new Set([...players.map((p) => p.name), ...typed.map((x) => x.name)])].map((n) => <option key={n} value={n} />)}</datalist>
            {d.state !== "reading" && (
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
                {d.rows.length < 4 && <button className={plain} onClick={() => change(d.id, (x) => ({ ...x, rows: [...x.rows, newRow()] }))}><Icon name="plus" className="size-5 text-accent" />{t.stats.addRow}</button>}
                {!editing && <p className="text-sm text-muted">{t.stats.nameHelp}</p>}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
