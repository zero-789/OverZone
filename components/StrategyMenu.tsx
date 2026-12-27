"use client";

import { useEffect, useRef, useState } from "react";
import type { BoardState } from "@/lib/board";
import { locale, t } from "@/lib/i18n";
import { Plan, isEmpty, listPlans, onMap, removePlan, samePlan, savePlan, shareLink, unpackPlan } from "@/lib/plans";
import { maps } from "@/lib/maps";
import { LAST, listSections, saveSection, sectionFor, withRef } from "@/lib/sections";
import BoardPreview from "./BoardPreview";
import Dialog from "./Dialog";
import Icon, { IconName } from "./Icons";
import { useKeyText } from "./Keymap";
import type { StoredMap } from "@/lib/customMaps";
import { mapArt } from "./MapPanels";

export type PlanWindow = "save" | "open" | "share" | null;
export const HANDOFF = "zxfps.openPlan"; // a shared link waits here while the visitor logs in
type MapInfo = { id: string; name: string; metres: number; url?: string };

const item = "flex w-full items-center gap-3 px-3 py-2.5 text-start text-sm font-bold hover:bg-line focus-visible:bg-line disabled:opacity-40";
const sameWork = (a: BoardState, b: BoardState) => JSON.stringify(a) === JSON.stringify(b);

// Save, open, download and share what is on this map. Top left on Maps.
export default function StrategyMenu({ board, map, allMaps, win, setWin, named, setNamed, said, setSaid, planId, onOpen, onAddMap, onDownload, busy }: {
  board: BoardState; map: MapInfo; allMaps: MapInfo[]; win: PlanWindow; setWin: (w: PlanWindow) => void;
  named: Record<string, string>; setNamed: React.Dispatch<React.SetStateAction<Record<string, string>>>; // the strategy that is open, per map
  said: string; setSaid: (text: string) => void;
  planId?: string; onOpen: (p: Plan) => void; onAddMap: (m: StoredMap) => Promise<unknown>; onDownload: () => void; busy: boolean;
}) {
  const [menu, setMenu] = useState(false);
  const [asking, setAsking] = useState<Plan | null>(null); // opening it would replace unsaved work
  const [, redraw] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const keys = { save: useKeyText("savePlan"), open: useKeyText("openPlan"), share: useKeyText("sharePlan"), image: useKeyText("save") };
  const here = onMap(board, map.id);
  const nameOf = (id: string) => allMaps.find((m) => m.id === id)?.name ?? t.saved.ownMap;

  useEffect(() => {
    if (!said) return;
    const id = setTimeout(() => setSaid(""), 4000);
    return () => clearTimeout(id);
  }, [said, setSaid]);
  useEffect(() => {
    if (!menu) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setMenu(false); };
    window.addEventListener("pointerdown", away, true);
    return () => window.removeEventListener("pointerdown", away, true);
  }, [menu]);

  const open = (p: Plan) => {
    setAsking(null);
    setWin(null);
    setNamed((o) => ({ ...o, [p.map]: p.name }));
    onOpen(p);
    setSaid(t.plans.opened.replace("{name}", () => p.name));
  };
  const ask = (p: Plan) => {
    const now = onMap(board, p.map);
    const safe = isEmpty(now) || listPlans().some((s) => s.map === p.map && sameWork(onMap(s.data, s.map), now));
    if (safe) return open(p);
    setWin(null);
    setAsking(p);
  };
  // a strategy from Saved (/maps?plan=...) or from a shared link
  const askRef = useRef(ask), addRef = useRef(onAddMap);
  useEffect(() => { askRef.current = ask; addRef.current = onAddMap; });
  useEffect(() => {
    const stored = planId && listPlans().find((p) => p.id === planId);
    const code = sessionStorage.getItem(HANDOFF);
    const id = setTimeout(() => { // after the board itself is on screen
      sessionStorage.removeItem(HANDOFF);
      if (stored) askRef.current(stored);
      else if (code) void unpackPlan(code, maps.map((m) => m.id)).then(async (p) => {
        if (!p) return setSaid(t.plans.badLink);
        const { own, ...plan } = p;
        if (own) await addRef.current(own); // the sender's own map becomes one of yours
        askRef.current(plan);
      }).catch(() => setSaid(t.map.mapSaveFailed));
    });
    return () => clearTimeout(id);
  }, [planId, setSaid]);

  const save = (name: string, from: string, to: string) => {
    const p = { name, map: map.id, data: here };
    const id = savePlan(p);
    if (!id) return false;
    // "from" is the section the window started with, "to" the one chosen: an id, a new name or ""
    const all = listSections();
    const old = all.find((s) => s.id === from);
    const next = to ? all.find((s) => s.id === to) ?? sectionFor(to, all) : undefined;
    if (old && old.id !== next?.id && old.refs.includes(`plan:${id}`)) saveSection(withRef(old, `plan:${id}`, false));
    if (next) saveSection(withRef(next, `plan:${id}`, true));
    if (next) sessionStorage.setItem(LAST, next.id); else sessionStorage.removeItem(LAST);
    setNamed((o) => ({ ...o, [map.id]: name.trim() }));
    setWin(null);
    setSaid(t.plans.saved.replace("{name}", () => name.trim()));
    return true;
  };
  const pick = (w: PlanWindow) => { setMenu(false); setWin(w); };
  const row = (icon: IconName, label: string, key: string, run: () => void, off = false) => (
    <li><button onClick={run} disabled={off} className={item}><Icon name={icon} className="size-5 text-accent" /><span className="flex-1">{label}</span><span className="text-xs font-normal text-muted max-sm:hidden">{key}</span></button></li>
  );

  return (
    <div ref={root} data-keep className="absolute left-3 top-3 z-30 flex flex-col items-start gap-2" onKeyDown={(e) => { if (e.key === "Escape" && menu) { e.stopPropagation(); setMenu(false); } }}>
      <button onClick={() => setMenu(!menu)} aria-expanded={menu} className="float glow flex h-[3.125rem] max-sm:h-10 max-sm:px-2.5 max-sm:text-sm max-w-[min(14rem,45vw)] items-center gap-2 rounded-xl px-3 font-bold">
        <Icon name="folder" className="size-5 shrink-0 text-accent" />
        <span className="truncate">{named[map.id] ?? t.plans.menu}</span>
        <Icon name="chevron" className={`size-4 shrink-0 text-muted transition-transform duration-150 ${menu ? "rotate-180" : ""}`} />
      </button>
      {menu && (
        <ul className="float w-64 overflow-hidden rounded-xl py-1.5">
          {row("bookmark", t.plans.save, keys.save, () => pick("save"))}
          {row("folder", t.plans.open, keys.open, () => pick("open"))}
          {row("download", busy ? t.map.saving : t.plans.image, keys.image, () => { setMenu(false); onDownload(); }, busy)}
          {row("link", t.plans.share, keys.share, () => pick("share"))}
        </ul>
      )}
      <p role="status" className={said ? "float max-w-[min(24rem,80vw)] rounded-lg px-3 py-2 text-sm" : "sr-only"}>{said}</p>

      {win === "save" && <SaveWindow start={named[map.id] ?? ""} map={map} empty={!map.url && isEmpty(here)} onSave={save} onClose={() => setWin(null)} />}
      {win === "share" && <ShareWindow plan={{ name: named[map.id] ?? map.name, map: map.id, data: here }} own={map.url ? { name: map.name, km: map.metres / 1000, url: map.url } : undefined} onClose={() => setWin(null)} />}
      {win === "open" && (
        <Dialog title={t.plans.open} onClose={() => setWin(null)}>
          {!listPlans().length && <p className="text-muted">{t.plans.none}</p>}
          <ul className="grid gap-2">
            {listPlans().map((p) => {
              const m = allMaps.find((x) => x.id === p.map);
              return (
                <li key={p.id} className="group relative flex items-center gap-3 rounded-lg border border-line p-2 hover:border-accent">
                  <span className="relative size-20 shrink-0 overflow-hidden rounded-md bg-[#123a4d]"><BoardPreview data={p.data} map={p.map} metres={m?.metres} art={mapArt[p.map] ?? m?.url} /></span>
                  <span className="min-w-0 flex-1">
                    <button onClick={() => ask(p)} className="block w-full truncate text-start font-bold after:absolute after:inset-0 after:rounded-lg group-hover:text-accent">{p.name}</button>
                    <span className="mt-0.5 block text-sm text-muted">{[nameOf(p.map), ...listSections().filter((s) => s.refs.includes(`plan:${p.id}`)).map((s) => s.name)].join(", ")}{p.at && `, ${new Date(p.at).toLocaleString(locale(undefined), { dateStyle: "medium", timeStyle: "short" })}`}</span>
                  </span>
                  <button aria-label={t.saved.deleteName.replace("{name}", () => p.name)} className="relative grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-red-500 hover:text-bg"
                    onClick={async () => {
                      if (!confirm(`${t.saved.confirmDelete} ${p.name}`)) return;
                      if (!(await removePlan(p.id))) setSaid(t.plans.failed);
                      redraw((n) => n + 1);
                    }}><Icon name="trash" className="size-5" /></button>
                </li>
              );
            })}
          </ul>
        </Dialog>
      )}
      {asking && (
        <Dialog title={t.plans.openOne.replace("{name}", () => asking.name)} onClose={() => setAsking(null)}>
          <p>{t.plans.replace.replace("{map}", () => nameOf(asking.map))}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button className="cta min-h-11! px-5! text-xl!" onClick={() => {
              const name = `${nameOf(asking.map)} ${new Date().toLocaleString(locale(undefined), { dateStyle: "medium", timeStyle: "short" })}`;
              if (savePlan({ name, map: asking.map, data: onMap(board, asking.map) })) open(asking);
              else setSaid(t.plans.failed);
            }}>{t.plans.keepFirst}</button>
            <button className="glow rounded-lg border border-edge px-4 py-2 font-bold" onClick={() => open(asking)}>{t.plans.replaceIt}</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

const NEW = "+"; // the "New section" choice
const field = "h-11 w-full rounded-lg border border-edge bg-bg px-3 text-text outline-none focus:border-accent";

function SaveWindow({ start, map, empty, onSave, onClose }: { start: string; map: MapInfo; empty: boolean; onSave: (name: string, from: string, to: string) => boolean; onClose: () => void }) {
  const [name, setName] = useState(start);
  const [failed, setFailed] = useState(false);
  const [sections] = useState(listSections);
  const [from] = useState(() => {
    const id = start && samePlan(start, map.id)?.id;
    const own = id ? sections.find((s) => s.refs.includes(`plan:${id}`))?.id : sessionStorage.getItem(LAST);
    return sections.some((s) => s.id === own) ? own! : "";
  });
  const [to, setTo] = useState(from);
  const [fresh, setFresh] = useState("");
  const known = !!name.trim() && !!samePlan(name, map.id);
  return (
    <Dialog title={t.plans.save} onClose={onClose}>
      {empty ? <p className="text-muted">{t.plans.empty.replace("{map}", () => map.name)}</p> : (
        <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) setFailed(!onSave(name, from, to === NEW ? fresh.trim() : to)); }}>
          <label className="block text-sm font-bold" htmlFor="plan-name">{t.plans.name}</label>
          <input id="plan-name" data-focus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder={t.plans.nameHint} className={`mt-2 ${field}`} />
          <p role="status" className="mt-2 min-h-5 text-sm text-muted">{failed ? t.plans.failed : known ? t.plans.update.replace("{map}", () => map.name) : t.plans.saveHelp.replace("{map}", () => map.name)}</p>
          <label className="mt-4 block text-sm font-bold" htmlFor="plan-section">{t.sections.one}</label>
          <select id="plan-section" value={to} onChange={(e) => setTo(e.target.value)} className={`mt-2 ${field}`}>
            <option value="">{t.sections.none}</option>
            {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            <option value={NEW}>{t.sections.new}…</option>
          </select>
          {to === NEW && <input autoFocus aria-label={t.sections.new} maxLength={60} value={fresh} onChange={(e) => setFresh(e.target.value)} placeholder={t.sections.nameHint} className={`mt-2 ${field}`} />}
          <button className="cta mt-6 min-h-11! px-6! text-xl!" disabled={!name.trim() || (to === NEW && !fresh.trim())}>{known ? t.plans.updateIt : t.plans.saveIt}</button>
        </form>
      )}
    </Dialog>
  );
}

function ShareWindow({ plan, own, onClose }: { plan: Plan; own?: { name: string; km: number; url: string }; onClose: () => void }) {
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  const [failed, setFailed] = useState(false);
  const off = failed ? t.plans.shareFailed : isEmpty(plan.data) ? t.plans.empty.replace("{map}", () => plan.name) : typeof CompressionStream === "undefined" ? t.plans.oldBrowser : "";
  useEffect(() => {
    if (!off) void shareLink(plan, own).then((s) => setLink(`${location.origin}/plan#${s}`), () => setFailed(true));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- the map cannot change while this window is in front
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); }
    catch { box.current!.select(); document.execCommand("copy"); } // no clipboard without https (your phone on Wi-Fi)
    setCopied(true);
  };
  return (
    <Dialog title={t.plans.share} onClose={onClose}>
      {off ? <p className="text-muted">{off}</p> : (
        <>
          <p>{t.plans.shareHelp}</p>
          <div className="mt-4 flex gap-2">
            <input ref={box} readOnly value={link} aria-label={t.plans.share} placeholder={t.auth.wait} onFocus={(e) => e.target.select()} className={field} />
            <button className="cta shrink-0 min-h-11! px-5! text-xl!" data-focus disabled={!link} onClick={() => void copy()}>{copied ? t.plans.copied : t.plans.copy}</button>
          </div>
          <p className="mt-3 text-sm text-muted">{link.length > 1900 ? t.plans.long.replace("{n}", () => link.length.toLocaleString(locale(undefined))) : t.plans.shareNote}</p>
        </>
      )}
    </Dialog>
  );
}
