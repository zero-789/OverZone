"use client";

import Link from "@/components/Link";
import { useEffect, useState } from "react";
import BoardPreview, { Saved } from "@/components/BoardPreview";
import FolderBox, { OpenLocal } from "@/components/FolderBox";
import Loading from "@/components/Loading";
import Icon from "@/components/Icons";
import MapPanels from "@/components/MapPanels";
import { CardButton, LostPicture, PlanCard, card, countsOf, cover, useMapInfo, when } from "@/components/SavedCards";
import { NameWindow, PickSections, SectionView } from "@/components/Sections";
import { cloudFlush, cloudGet, cloudKeys, cloudOn, cloudRemove, cloudSave, cloudUser, loadCloud } from "@/lib/cloud";
import type { BoardState } from "@/lib/board";
import { supabase } from "@/lib/supabase/client";
import { locale, t } from "@/lib/i18n";
import { maps } from "@/lib/maps";
import { Plan, SavedPlan, listPlans, onMap, savePlan } from "@/lib/plans";
import { LAST, Section, byAge, saveSection, sectionFor, toSection, withRef } from "@/lib/sections";

type Row = { key: string; updated_at: string; data: unknown }; // data = { h: board } or { v: value }, see lib/store.ts
// what this visit already knows, so Saved opens filled in; the account is asked again right after
const times = new Map<string, string>();
const known = (): Row[] => (cloudOn() ? cloudKeys("").map((key) => ({ key, data: cloudGet(key), updated_at: times.get(key) ?? new Date().toISOString() })) : []).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
const sort = (rows: Row[]) => {
  const drawn = rows.find((r) => r.key === "maps:history"), board = (drawn?.data as { h?: Saved } | null)?.h ?? {};
  return {
    plans: rows.filter((r) => r.key.startsWith("plan:")).map((r): SavedPlan => ({ ...(r.data as { v: Plan }).v, id: r.key.slice(5), at: r.updated_at })),
    sections: rows.filter((r) => r.key.startsWith("section:")).map((r) => toSection(r.key, r.data)).sort(byAge),
    board: drawn && countsOf(board).length ? { updated: drawn.updated_at, data: board } : null,
  };
};
const asked = (mine: Section[]) => { const at = new URLSearchParams(location.search).get("section"); return mine.some((s) => s.id === at) ? at! : ""; };

type Picking = { ref: string; name: string } | { map: string; name: string };

export default function SavedPage() {
  const [first] = useState(() => sort(known()));
  const [ready, setReady] = useState(cloudOn);
  const [mapBoard, setMapBoard] = useState<{ data: Saved; updated: string } | null>(first.board);
  const [plans, setPlans] = useState<SavedPlan[]>(first.plans);
  const [err, setErr] = useState("");
  const [sections, setSections] = useState<Section[]>(first.sections);
  const [shown, setShown] = useState(() => (cloudOn() ? asked(first.sections) : "")); // the open section, "" = everything
  const [adding, setAdding] = useState(false);
  const [picking, setPicking] = useState<Picking | null>(null);
  const info = useMapInfo();

  useEffect(() => {
    // the last strokes may still be on their way to the account
    void loadCloud().catch(() => {}).then(cloudFlush).catch(() => {}).then(() => supabase().from("boards").select("key, updated_at, data").eq("user_id", cloudUser() ?? "").order("updated_at", { ascending: false })).then(({ data, error }) => {
      if (error) return setErr(t.saved.failed);
      const rows = (data ?? []) as Row[], now = sort(rows);
      rows.forEach((r) => times.set(r.key, r.updated_at));
      setPlans(now.plans);
      setSections(now.sections);
      setShown(asked(now.sections));
      setMapBoard(now.board);
      setReady(true);
    });
  }, []);

  const finish = (ok: boolean) => {
    if (!ok) return setErr(t.plans.failed);
    location.reload(); // also clears the copy kept in memory for this visit
  };
  const sure = (what: string) => confirm(`${t.saved.confirmDelete} ${what}`);
  // all maps share one board: take only this map's things out of it
  const removeMap = async (id: string, name: string) => {
    if (!sure(name)) return;
    const h = Object.fromEntries(Object.entries(mapBoard!.data).map(([k, v]) => [k, Array.isArray(v) ? v.filter((x: { map?: string }) => x.map !== id) : v]));
    cloudSave("maps:history", { h });
    finish(await cloudFlush());
  };

  const removeSaved = async (p: SavedPlan) => {
    if (sure(p.name)) finish(await cloudRemove(`plan:${p.id}`));
  };

  const show = (id: string) => {
    setShown(id);
    history.replaceState(null, "", id ? `/saved?section=${encodeURIComponent(id)}` : "/saved"); // a refresh stays here
    if (id) sessionStorage.setItem(LAST, id); else sessionStorage.removeItem(LAST);
  };
  // write to the account right away, and say so when that fails
  const store = async (write: () => void) => {
    try {
      await loadCloud();
      write();
      setErr((await cloudFlush()) ? "" : t.plans.failed);
    } catch {
      setErr(t.plans.failed);
    }
  };
  const put = (s: Section) => {
    setSections((all) => [...all.filter((x) => x.id !== s.id), s].sort(byAge));
    void store(() => saveSection(s));
  };
  // the map as it is now becomes a strategy in the section
  const copyMap = (map: string, name: string, s: Section) => store(() => {
    const at = new Date();
    const p = { name: `${name} ${at.toLocaleString(locale(undefined), { dateStyle: "medium", timeStyle: "medium" })}`, map, data: onMap({ items: [], pins: [], circles: [], units: [], ...mapBoard!.data } as BoardState, map), at: at.toISOString() };
    const id = savePlan(p);
    if (!id) throw new Error();
    setPlans((all) => [{ ...p, id }, ...all]);
    put(withRef(s, `plan:${id}`, true));
    show(s.id);
  });
  const removeSection = async (s: Section) => {
    if (!confirm(t.sections.sure.replace("{name}", () => s.name))) return;
    sessionStorage.removeItem(LAST);
    finish(await cloudRemove(`section:${s.id}`));
  };

  if (!ready && !err) return <Loading text={t.saved.loading} icon="bookmark" />;

  // the site's maps first, then your own
  const ids = Object.values(mapBoard?.data ?? {}).flatMap((v) => (Array.isArray(v) ? v.map((x: { map?: string }) => x.map) : [])).filter((x): x is string => !!x);
  const mapCards = [...new Set([...maps.map((m) => m.id), ...ids])].map((id) => ({ ...info(id), counts: countsOf(mapBoard?.data ?? {}, id) })).filter((m) => m.counts.length);
  const section = sections.find((s) => s.id === shown);
  const bin = (what: string, run: () => void) => <CardButton icon="trash" danger label={t.saved.deleteName.replace("{name}", () => what)} onClick={run} />;
  const into = (p: Picking) => <CardButton icon="folder" label={t.sections.addTo.replace("{name}", () => p.name)} onClick={() => setPicking(p)} />;
  const none = (text: string, href: string, link: string) => (
    <p className="mt-5 text-lg text-muted">{text} <Link href={href} className="font-bold text-link hover:underline">{link}</Link></p>
  );
  const nothing = ready && !mapCards.length && !plans.length;

  return (
    <div className="px-4 pb-24 pt-6 md:px-10">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <h1 className="display text-5xl leading-none max-sm:text-4xl short:text-4xl">{t.saved.title}</h1>
        {ready && <OpenLocal text={t.folder.open} onOpened={() => setPlans(listPlans())} onSay={setErr} />}
      </div>
      {err && <p role="alert" className="mt-4 text-red-400">{err}</p>}
      {ready && (
        <div role="group" data-keys="row" aria-label={t.sections.title} className="mt-6 flex flex-wrap gap-2">
          {[{ id: "", name: t.sections.all }, ...sections].map((s) => (
            <button key={s.id} onClick={() => show(s.id)} aria-pressed={s.id === shown}
              className={`min-h-11 max-w-full truncate rounded-lg border px-4 font-bold transition-colors ${s.id === shown ? "border-accent bg-accent text-bg" : "border-edge hover:border-accent"}`}>{s.name}</button>
          ))}
          <button onClick={() => setAdding(true)} className="flex min-h-11 items-center gap-2 rounded-lg border border-dashed border-edge px-4 font-bold transition-colors hover:border-accent">
            <Icon name="plus" className="size-5 text-accent" />{t.sections.new}
          </button>
        </div>
      )}
      {ready && !sections.length && <p className="mt-3 max-w-xl text-sm text-muted">{t.sections.help}</p>}
      {ready && section && (
        <SectionView key={section.id} section={section} plans={plans} board={mapBoard?.data ?? {}} onChange={put}
          onDelete={() => void removeSection(section)} onCopy={(map, name) => void copyMap(map, name, section)} removePlan={removeSaved} />
      )}
      {adding && (
        <NameWindow title={t.sections.new} action={t.sections.create} onClose={() => setAdding(false)} onSave={(name) => {
          const s = sectionFor(name, sections);
          if (!sections.includes(s)) put(s);
          setAdding(false);
          show(s.id);
        }} />
      )}
      {picking && (
        <PickSections what={picking.name} sections={sections} copy={"map" in picking} has={(s) => "ref" in picking && s.refs.includes(picking.ref)} onClose={() => setPicking(null)}
          onPick={(s, on) => {
            if ("ref" in picking) return put(withRef(s, picking.ref, on));
            void copyMap(picking.map, picking.name, s);
            setPicking(null);
          }}
          onNew={(name) => {
            const s = sectionFor(name, sections);
            if ("ref" in picking) return put(withRef(s, picking.ref, true));
            void copyMap(picking.map, picking.name, s);
            setPicking(null);
          }} />
      )}
      {nothing && !section && (
        <>
          <p className="mt-4 text-lg text-muted">
            {t.saved.empty} <Link href="/maps" className="font-bold text-link hover:underline">{t.nav.maps}</Link>
          </p>
          <div className="-mx-4 pt-12 md:-mx-10"><MapPanels /></div>
        </>
      )}
      {ready && !nothing && !section && (
        <>
          <section aria-labelledby="saved-maps" className="pt-8 md:pt-10">
            <div className="flex flex-wrap items-baseline gap-x-4">
              <h2 id="saved-maps" className="display text-4xl leading-none">{t.nav.maps}</h2>
              {mapCards.length > 0 && <p className="text-sm text-muted">{when(mapBoard!.updated)}</p>}
            </div>
            {!mapCards.length && none(t.saved.noMaps, "/maps", t.saved.openMaps)}
            <ul className="mt-5 grid gap-3 md:grid-cols-3 md:gap-5">
              {mapCards.map((m) => (
                <li key={m.id} className={`${card} flex md:max-lg:flex-col`}>
                  <div className="relative aspect-square w-36 shrink-0 overflow-hidden bg-[#123a4d] sm:w-44 md:aspect-[4/3] md:w-full lg:aspect-square lg:w-1/2 xl:w-[62%]">
                    <BoardPreview data={mapBoard!.data} map={m.id} metres={m.metres} art={m.art} />
                    {m.lost && <LostPicture />}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col p-4 max-lg:pb-2">
                    <h3 className="display break-words text-3xl leading-none group-hover:text-accent">
                      <Link href={`/maps?map=${encodeURIComponent(m.id)}`} aria-label={t.saved.openName.replace("{name}", () => m.name)}>{m.name}<span className={cover} /></Link>
                    </h3>
                    <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm lg:mt-4 lg:grid lg:gap-1.5">
                      {m.counts.map((c) => (
                        <div key={c.label} className="flex flex-row-reverse gap-1.5 lg:flex-row lg:justify-between lg:gap-3 lg:border-b lg:border-line/70 lg:pb-1.5"><dt className="text-muted">{c.label}</dt><dd className="font-bold">{c.n}</dd></div>
                      ))}
                    </dl>
                    <div className="mt-auto flex justify-end pt-3">{into({ map: m.id, name: m.name })}{bin(m.name, () => removeMap(m.id, m.name))}</div>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {plans.length > 0 && (
            <section aria-labelledby="saved-plans" className="pt-10 md:pt-20 short:pt-10">
              <h2 id="saved-plans" className="display text-4xl leading-none">{t.plans.title}</h2>
              <ul className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4 2xl:grid-cols-5">
                {plans.map((p) => <PlanCard key={p.id} plan={p}>{into({ ref: `plan:${p.id}`, name: p.name })}{bin(p.name, () => removeSaved(p))}</PlanCard>)}
              </ul>
            </section>
          )}
        </>
      )}
      {ready && !section && <FolderBox onOpened={() => setPlans(listPlans())} />}
    </div>
  );
}
