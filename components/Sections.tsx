"use client";

import Link from "@/components/Link";
import { useState } from "react";
import { t } from "@/lib/i18n";
import { maps } from "@/lib/maps";
import type { SavedPlan } from "@/lib/plans";
import { Section, withRef } from "@/lib/sections";
import type { Saved } from "./BoardPreview";
import Dialog from "./Dialog";
import Icon from "./Icons";
import { CardButton, PlanCard, countsOf, useMapInfo } from "./SavedCards";

const field = "h-11 w-full min-w-0 rounded-lg border border-edge bg-bg px-3 text-text outline-none focus:border-accent";
const plain = "glow inline-flex min-h-11 items-center gap-2 rounded-lg border border-edge px-4 font-bold";
const tick = "size-5 shrink-0 accent-accent";
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

export function NameWindow({ title, start = "", hint = t.sections.nameHint, action, onSave, onClose }: { title: string; start?: string; hint?: string; action: string; onSave: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState(start);
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) onSave(name.trim()); }}>
        <label className="block text-sm font-bold" htmlFor="section-name">{t.plans.name}</label>
        <input id="section-name" data-focus maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder={hint} className={`mt-2 ${field}`} />
        <button className="cta mt-5 min-h-11! px-6! text-xl!" disabled={!name.trim()}>{action}</button>
      </form>
    </Dialog>
  );
}

// Which sections one saved thing is in. A map itself keeps changing, so there a copy goes in (copy = its name).
export function PickSections({ what, sections, has, copy, onPick, onNew, onClose }: {
  what: string; sections: Section[]; has: (s: Section) => boolean; copy?: boolean;
  onPick: (s: Section, on: boolean) => void; onNew: (name: string) => void; onClose: () => void;
}) {
  const [name, setName] = useState("");
  return (
    <Dialog title={fill(t.sections.addTo, { name: what })} onClose={onClose}>
      {copy && <p className="mb-4 text-sm text-muted">{fill(t.sections.copyNote, { map: what })}</p>}
      <ul className="grid gap-2">
        {sections.map((s) => (
          <li key={s.id}>
            {copy
              ? <button onClick={() => onPick(s, true)} className="flex min-h-11 w-full items-center gap-3 rounded-lg border border-line px-3 text-start font-bold hover:border-accent"><Icon name="plus" className="size-5 shrink-0 text-accent" /><span className="min-w-0 break-words">{s.name}</span></button>
              : <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-line px-3 font-bold hover:border-accent"><input type="checkbox" className={tick} checked={has(s)} onChange={(e) => onPick(s, e.target.checked)} /><span className="min-w-0 break-words">{s.name}</span></label>}
          </li>
        ))}
      </ul>
      <form className={`flex gap-2 ${sections.length ? "mt-4" : ""}`} onSubmit={(e) => { e.preventDefault(); if (name.trim()) { onNew(name.trim()); setName(""); } }}>
        <input {...(sections.length ? {} : { "data-focus": true })} aria-label={t.sections.new} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder={t.sections.nameHint} className={field} />
        <button className="cta shrink-0 min-h-11! px-5! text-xl!" disabled={!name.trim()}>{t.sections.create}</button>
      </form>
    </Dialog>
  );
}

// One section: every map side by side with its strategies
export function SectionView({ section: s, plans, board, onChange, onDelete, onCopy, removePlan }: {
  section: Section; plans: SavedPlan[]; board: Saved;
  onChange: (s: Section) => void; onDelete: () => void; onCopy: (map: string, name: string) => void;
  removePlan: (p: SavedPlan) => void;
}) {
  const [win, setWin] = useState<"name" | "add" | null>(null);
  const info = useMapInfo();
  const mine = plans.filter((p) => s.refs.includes(`plan:${p.id}`));
  const ids = [...new Set([...maps.map((m) => m.id), ...mine.map((p) => p.map)])];
  const out = (ref: string, name: string) => <CardButton icon="close" label={fill(t.sections.takeOut, { name })} onClick={() => onChange(withRef(s, ref, false))} />;
  const line = (ref: string, name: string, sub: string) => (
    <li key={ref}>
      <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border border-line px-3 py-2 hover:border-accent">
        <input type="checkbox" className={tick} checked={s.refs.includes(ref)} onChange={(e) => onChange(withRef(s, ref, e.target.checked))} />
        <span className="min-w-0"><span className="block break-words font-bold">{name}</span><span className="block text-sm text-muted">{sub}</span></span>
      </label>
    </li>
  );

  return (
    <section aria-labelledby="own-section" className="pt-8 md:pt-10">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
        <h2 id="own-section" className="display min-w-0 break-words text-4xl leading-none md:text-5xl">{s.name}</h2>
        <div className="flex flex-wrap gap-2">
          <button className={plain} onClick={() => setWin("add")}><Icon name="plus" className="size-5 text-accent" />{t.sections.add}</button>
          <button className={plain} onClick={() => setWin("name")}><Icon name="edit" className="size-5 text-muted" />{t.sections.rename}</button>
          <button className={plain} onClick={onDelete}><Icon name="trash" className="size-5 text-muted" />{t.sections.delete}</button>
        </div>
      </div>

      <div className="mt-8 max-sm:mt-6 grid gap-x-5 gap-y-8 lg:grid-cols-3">
        {ids.map((id) => {
          const m = info(id);
          const here = mine.filter((p) => p.map === id);
          return (
            <section key={id} aria-labelledby={`map-${id}`}>
              <h3 id={`map-${id}`} className="flex items-baseline justify-between gap-3 border-b border-line pb-3">
                <span className="display text-3xl leading-none">{m.name}</span>
                {here.length > 0 && <span className="text-sm font-bold text-muted">{here.length}</span>}
              </h3>
              <ul className="mt-5 grid gap-3 max-md:grid-cols-2 md:gap-5 md:max-lg:grid-cols-3">
                {here.map((p) => (
                  <PlanCard key={p.id} plan={p} wide>
                    {out(`plan:${p.id}`, p.name)}
                    <CardButton icon="trash" danger label={t.saved.deleteName.replace("{name}", () => p.name)} onClick={() => removePlan(p)} />
                  </PlanCard>
                ))}
              </ul>
              <div className={`${here.length ? "mt-3" : ""} grid gap-1 rounded-xl border border-dashed border-edge p-2`}>
                {countsOf(board, id).length > 0 && (
                  <button onClick={() => onCopy(id, m.name)} className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-start font-bold hover:bg-line">
                    <Icon name="plus" className="size-5 shrink-0 text-accent" />{fill(t.sections.addNow, { map: m.name })}
                  </button>
                )}
                <Link href={`/maps?map=${encodeURIComponent(id)}`} className="flex min-h-11 items-center gap-3 rounded-lg px-3 font-bold hover:bg-line">
                  <Icon name="pen" className="size-5 shrink-0 text-accent" />{fill(t.sections.draw, { map: m.name })}
                </Link>
              </div>
            </section>
          );
        })}
      </div>

      {win === "name" && <NameWindow title={t.sections.rename} start={s.name} action={t.plans.saveIt} onClose={() => setWin(null)} onSave={(name) => { onChange({ ...s, name }); setWin(null); }} />}
      {win === "add" && (
        <Dialog title={fill(t.sections.addHere, { name: s.name })} onClose={() => setWin(null)}>
          {!plans.length && <p className="text-muted">{t.sections.nothing}</p>}
          <ul className="grid gap-2">{plans.map((p) => line(`plan:${p.id}`, p.name, info(p.map).name))}</ul>
          <button className="cta mt-5 min-h-11! px-6! text-xl!" onClick={() => setWin(null)}>{t.sections.done}</button>
        </Dialog>
      )}
    </section>
  );
}
