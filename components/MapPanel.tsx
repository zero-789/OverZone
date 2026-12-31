"use client";

import Image, { StaticImageData } from "next/image";
import Link from "@/components/Link";
import { useRef, useState } from "react";
import { t } from "@/lib/i18n";
import { layerColors, layerGlyph } from "@/lib/layers";
import { useTurns } from "@/lib/motion";
import { spotInfo, type SpawnGroup } from "@/lib/spawns";
import Icon from "./Icons";

type Spot = [x: number, y: number, chance: number | null, group: number];
export type PanelLayer = { groups: SpawnGroup[]; spots: Spot[] };
export type PanelMap = { id: string; name: string; art: StaticImageData; layers: Record<string, PanelLayer> };
const label = (k: string) => t.map.layerNames[k as keyof typeof t.map.layerNames];
const Glyph = ({ kind, className }: { kind: string; className: string }) =>
  <Icon name={layerGlyph[kind] as React.ComponentProps<typeof Icon>["name"]} className={className} />;
const ZOOM = 2; // the same number as in globals.css (.map-zoom)

// One map with the badges of the Maps page. Pointing at it magnifies the place under the mouse and explains the spot there.
function OneMap({ map: m, kind }: { map: PanelMap; kind: string }) {
  const layer = m.layers[kind];
  const zoom = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<{ i: number; x: number; y: number } | null>(null);
  const tip = at && layer?.spots[at.i] ? { ...at, ...spotInfo(kind, layer.groups[layer.spots[at.i][3]] ?? layer.groups[0]) } : null;

  const point = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height;
    // it magnifies around the mouse, so the place under the mouse stays where it is
    zoom.current!.style.transformOrigin = `${x * 100}% ${y * 100}%`;
    let i = -1, best = 16 / (box.width * ZOOM);
    layer?.spots.forEach((s, n) => { const d = Math.hypot(s[0] - x, s[1] - y); if (d < best) { best = d; i = n; } });
    setAt(i < 0 ? null : { i, x, y });
  };
  return (
    <li className="max-md:w-[min(74vw,20rem)] max-md:shrink-0 max-md:snap-start">
      <Link href={`/maps?map=${m.id}`} className="group/map block">
        <span className="mb-3 flex h-9 items-center justify-between gap-3">
          <h3 className="display text-4xl max-md:text-3xl short:text-2xl leading-none transition-colors duration-200 group-hover/map:text-accent">{m.name}</h3>
          {layer && (
            <span className="display relative flex items-center gap-2 text-3xl max-md:text-2xl short:text-2xl leading-none tabular-nums">
              {layer.spots.length} <span className="sr-only">{label(kind)}</span>
              <span className="grid size-7 place-items-center rounded-full text-white" style={{ background: layerColors[kind] }}><Glyph kind={kind} className="size-4" /></span>
            </span>
          )}
        </span>
        <span className="relative block" onPointerMove={point} onPointerLeave={() => setAt(null)}>
          <span className="map-zoom block aspect-square overflow-hidden rounded-xl bg-panel">
            <span ref={zoom} className="relative block size-full">
              <Image src={m.art} alt="" fill sizes="(min-width: 768px) 30vw, 74vw" placeholder="blur"
                className={`object-cover transition-opacity duration-300 ${layer ? "" : "opacity-35"}`} />
              <span key={kind} aria-hidden>
                {layer?.spots.map(([x, y, chance], i) => (
                  <span key={i} className="spot" style={{ left: `${x * 100}%`, top: `${y * 100}%`, background: layerColors[kind], borderColor: chance == null || chance === 100 ? "#fff" : "#e8dcc0", "--d": `${Math.round(x * 300)}ms` } as React.CSSProperties}>
                    {chance == null ? <Glyph kind={kind} className="size-3" /> : chance}
                  </span>
                ))}
              </span>
            </span>
          </span>
          {tip && (
            <span className="pointer-events-none absolute z-10 w-60 rounded-lg border border-line bg-black/90 px-3 py-2 text-sm font-bold leading-snug"
              style={{ left: `${tip.x * 100}%`, top: `${tip.y * 100}%`, transform: `translate(${-tip.x * 100}%, ${tip.y > 0.6 ? "calc(-100% - 18px)" : "22px"})` }}>
              <span className="block">{tip.title}</span>
              <span className="block font-normal">{tip.info}</span>
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

// The heading and one set of buttons stand beside the three maps, so everything is on one screen.
// The kinds take turns, and wait while the visitor points at them or at a map.
export default function MapPanel({ maps, kinds }: { maps: PanelMap[]; kinds: string[] }) {
  const { at, setAt, going, box, hold } = useTurns<HTMLUListElement>(kinds.length), kind = kinds[at];

  return (
    <section id="maps" className="side-by-side scroll-mt-8">
      <div className="flex flex-col">
        <h2 className="display text-5xl leading-[0.95] max-sm:text-4xl short:text-3xl">{t.home.mapsTitle}</h2>
        <div {...hold} role="group" aria-label={t.home.spots} className="mt-6 max-sm:mt-4 grid grid-cols-2 gap-x-4 md:grid-cols-4 lg:grid-cols-1 sm:short:mt-3 sm:short:grid-cols-1">
          {kinds.map((k, i) => (
            <button key={k} aria-pressed={kind === k} onClick={() => setAt(i)} onPointerEnter={(e) => { if (e.pointerType === "mouse") setAt(i); }}
              style={{ "--c": layerColors[k] } as React.CSSProperties}
              className={`pick-row display flex h-12 items-center gap-3 whitespace-nowrap px-2 text-start text-2xl max-sm:text-xl leading-none lg:[@media(max-height:700px)]:h-10 short:h-10 short:text-xl transition-colors duration-200 hover:bg-panel ${going ? "turn" : ""} ${kind === k ? "bg-panel text-accent" : "text-text"}`}>
              <span className="grid size-7 shrink-0 place-items-center rounded-full text-white" style={{ background: layerColors[k] }}><Glyph kind={k} className="size-4" /></span>
              {label(k)}
            </button>
          ))}
        </div>
        <p className="mt-4 max-md:mt-3 lg:[@media(max-height:700px)]:mt-3 min-h-16 max-md:min-h-10 px-2 text-sm text-muted">{t.map.info[kind as keyof typeof t.map.info]}{maps.some((m) => m.layers[kind]?.spots.some((s) => s[2] != null)) && ` ${t.home.chance}`}</p>
      </div>
      <ul ref={box} {...hold}
        /* phones: one row to swipe, the next map looks in from the side */
        className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto overscroll-x-contain px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mx-0 md:grid md:overflow-visible md:px-0 md:max-w-[calc(3*(100dvh-12rem))] md:grid-cols-3 md:gap-5">
        {maps.map((m) => <OneMap key={m.id} map={m} kind={kind} />)}
      </ul>
    </section>
  );
}
