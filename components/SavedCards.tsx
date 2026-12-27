"use client";

import Image from "next/image";
import Link from "@/components/Link";
import { useState } from "react";
import { useCustomMaps } from "@/lib/customMaps";
import { locale, t } from "@/lib/i18n";
import { maps } from "@/lib/maps";
import type { SavedPlan } from "@/lib/plans";
import BoardPreview, { Saved } from "./BoardPreview";
import Icon, { IconName } from "./Icons";
import { mapArt } from "./MapPanels";

const day = (d: string) => new Date(d).toLocaleString(locale(undefined), { dateStyle: "medium", timeStyle: "short" });
export const when = (d: string) => `${t.saved.updated} ${day(d)}`;
export const card = "group relative overflow-hidden rounded-xl border border-line bg-panel transition-colors hover:border-accent";
export const cover = "absolute inset-0 z-0 rounded-xl -outline-offset-4"; // makes the whole card the link

// what is on a board (on one map of it), without the empty kinds
export function countsOf(data: Saved, map?: string) {
  const here = <T extends { map?: string }>(v: T[] | undefined) => (v ?? []).filter((x) => !map || x.map === map);
  const units = here(data.units).filter((u) => u.path?.length);
  const n = { items: here(data.items).length, player: units.filter((u) => u.kind !== "team").length, team: units.filter((u) => u.kind === "team").length, pins: here(data.pins).length, circles: here(data.circles).length };
  return (Object.keys(n) as (keyof typeof n)[]).filter((k) => n[k]).map((k) => ({ label: t.saved.counts[k], n: n[k] }));
}

// name, size and picture of a map: the site's or your own (one that is not on this device has no picture)
export function useMapInfo() {
  const { list, ready } = useCustomMaps();
  return (id: string) => {
    const m = maps.find((x) => x.id === id);
    const own = list.find((x) => x.id === id);
    return { id, name: m?.name ?? own?.name ?? t.saved.ownMap, metres: m?.metres ?? (own?.km ?? 8) * 1000, art: mapArt[id] ?? own?.url, lost: ready && !m && !own };
  };
}

// your own map without its picture: say why it is empty and what opening it does (MapViewer asks for the picture)
export const LostPicture = () => <p className="absolute inset-x-0 bottom-0 bg-bg/85 px-3 py-2 text-sm font-bold max-md:px-2 max-md:text-xs">{t.saved.lost}</p>;

export function CardButton({ icon, label, onClick, danger }: { icon: IconName; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} aria-label={label} title={label}
      className={`relative grid size-11 shrink-0 place-items-center rounded-lg text-muted transition-colors ${danger ? "hover:bg-red-500 hover:text-bg" : "hover:bg-line hover:text-accent"}`}>
      <Icon name={icon} className="size-5" />
    </button>
  );
}

// the video's cover. Not every video has the big one, so it falls back to the small one
export function Cover({ id }: { id: string }) {
  const [file, setFile] = useState("maxresdefault");
  return <Image src={`https://i.ytimg.com/vi/${id}/${file}.jpg`} alt="" fill sizes="(min-width: 1024px) 33vw, 90vw" onError={() => setFile("hqdefault")} className="object-cover brightness-75" />;
}

export function PlanCard({ plan: p, wide, children }: { plan: SavedPlan; wide?: boolean; children: React.ReactNode }) {
  const m = useMapInfo()(p.map);
  return (
    <li className={`${card} flex flex-col`}>
      <div className={`relative overflow-hidden bg-[#123a4d] ${wide ? "aspect-[4/3]" : "aspect-square short:aspect-[4/3]"}`}>
        <BoardPreview data={p.data} map={p.map} metres={m.metres} art={m.art} />
        {m.lost && <LostPicture />}
      </div>
      <div className="flex flex-1 flex-col p-4 max-md:p-3 max-md:pb-1.5">
        <h3 className="display break-words text-2xl leading-none group-hover:text-accent max-md:text-xl">
          <Link href={`/maps?plan=${encodeURIComponent(p.id)}`} aria-label={t.saved.openName.replace("{name}", () => p.name)}>{p.name}<span className={cover} /></Link>
        </h3>
        {/* narrow cards: the buttons go on a line of their own */}
        <div className="mt-auto flex flex-wrap items-end justify-end pt-2">
          <div className="me-auto text-sm">
            {!wide && <p className="font-bold">{m.name}</p>}
            <p className="text-muted">{day(p.at!)}</p>
          </div>
          <div className="-me-2 flex">{children}</div>
        </div>
      </div>
    </li>
  );
}
