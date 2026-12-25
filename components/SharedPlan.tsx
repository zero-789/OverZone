"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import Link from "@/components/Link";
import { client } from "@/lib/cloud";
import nameData from "@/data/names.json";
import { fitNames } from "@/lib/fitNames";
import { t } from "@/lib/i18n";
import { maps } from "@/lib/maps";
import { type SharedPlan as Shared, openShort, unpackPlan } from "@/lib/plans";
import BoardPreview from "./BoardPreview";
import Icon from "./Icons";
import Loading from "./Loading";
import { mapArt } from "./MapPanels";
import { HANDOFF } from "./StrategyMenu";

type Open = { plan: Shared; code: string; art?: string };
type MapInfo = { id: string; name: string; metres: number; look?: string };

// Somebody opened a shared link: look first, no account needed
export default function SharedPlan() {
  const [open, setOpen] = useState<Open | null | undefined>(undefined);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    const read = async () => {
      setOpen(undefined);
      const code = await openShort(location.hash.slice(1)), plan = code && await unpackPlan(code, maps.map((m) => m.id));
      setOpen(plan ? { plan, code, art: plan.own && URL.createObjectURL(plan.own.blob) } : null);
    };
    const start = () => void read();
    start();
    void client().then((sb) => sb.auth.getSession()).then(({ data }) => setSignedIn(!!data.session), () => {});
    window.addEventListener("hashchange", start); // another link in the same tab
    return () => window.removeEventListener("hashchange", start);
  }, []);
  if (open === undefined) return <Loading text={t.plans.opening} />;
  if (!open) {
    return (
      <div className="flex min-h-full flex-col items-start justify-center px-4 py-16 md:px-10">
        <h1 className="display text-6xl leading-[0.95] md:text-8xl">{t.plans.badLink}</h1>
        <p className="mt-6 max-w-md text-lg">{t.plans.badLinkHelp}</p>
        <Link href="/" className="cta mt-8">{t.lost.home}</Link>
      </div>
    );
  }
  const { plan, code, art } = open, map: MapInfo = plan.own ? { ...plan.own, metres: plan.own.km * 1000 } : maps.find((m) => m.id === plan.map)!, d = plan.data;
  const inside = ([[t.plans.drawings, d.items.length], [t.plans.players, d.units.length], [t.plans.circles, d.circles.length], [t.plans.markers, d.pins.length]] as const).filter(([, n]) => n);
  return (
    <div className="flex min-h-full flex-col lg:h-full lg:flex-row">
      <MapStage key={code} plan={plan} map={map} art={art} />
      <div className="flex shrink-0 flex-col bg-panel px-4 pb-10 pt-6 md:px-10 lg:w-96 lg:justify-center lg:overflow-y-auto lg:px-8 lg:py-8">
        <p className="text-lg text-muted">{t.plans.sharedTitle}{map.name !== plan.name && `, ${map.name}`}</p>
        <h1 className="display mt-2 break-words text-5xl leading-[0.95]">{plan.name}</h1>
        <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-4">
          {inside.map(([label, n]) => <div key={label} className="flex flex-col-reverse"><dt className="text-sm text-muted">{label}</dt><dd className="display text-3xl leading-none tabular-nums">{n}</dd></div>)}
        </dl>
        <Link href="/maps" className="cta mt-8 self-start" onClick={() => sessionStorage.setItem(HANDOFF, code)}>{t.plans.openHere}</Link>
        <p className="mt-4 text-muted">{signedIn ? t.plans.sharedMine : t.plans.sharedHelp}</p>
      </div>
    </div>
  );
}

const placeNames = nameData as unknown as Record<string, [string, number, number, number][]>;
type Spot = { side: number; x: number; y: number }; // the square map: its side and its top left corner, in pixels of the stage

// The part of the map (0..1) with something on it
function busyPart({ data: d }: Shared, metres: number) {
  const xs: number[] = [], ys: number[] = [], add = (x: number, y: number, r = 0) => { xs.push(x - r, x + r); ys.push(y - r, y + r); };
  for (const i of d.items) {
    const p = i.points, r = i.type === "circle" ? Math.hypot(p[2] - p[0], p[3] - p[1]) / 1000 : 0;
    for (let k = 0; k + 1 < p.length; k += 2) add(p[k] / 1000, p[k + 1] / 1000, k ? 0 : r);
  }
  d.units.forEach((u) => u.path.forEach((q) => add(q.x, q.y)));
  d.pins.forEach((q) => add(q.x, q.y));
  d.circles.forEach((c) => add(c.x, c.y, c.d / 2 / metres));
  if (!xs.length) return { x: 0, y: 0, w: 1, h: 1 };
  const lo = (v: number[]) => Math.max(0, Math.min(...v) - 0.06), hi = (v: number[]) => Math.min(1, Math.max(...v) + 0.06);
  return { x: lo(xs), y: lo(ys), w: hi(xs) - lo(xs), h: hi(ys) - lo(ys) };
}

// The map with the strategy on it. It opens on the part that is drawn on; wheel, drag, pinch and the buttons move it
function MapStage({ plan, map, art }: { plan: Shared; map: MapInfo; art?: string }) {
  const box = useRef<HTMLDivElement>(null), fingers = useRef(new Map<number, { x: number; y: number }>());
  const [at, setAt] = useState<Spot | null>(null);
  const places = [...(placeNames[map.id] ?? [])].sort((a, b) => b[3] - a[3]);
  const room = fitNames(at ? places.map(([name, x, y]) => ({ x: x * at.side, y: y * at.side, w: name.length * 7, h: 14 })) : []); // 7 = a wide letter of .town
  const hold = (s: Spot): Spot => {
    const { clientWidth: w, clientHeight: h } = box.current!, side = Math.min(Math.max(s.side, Math.min(w, h)), Math.max(w, h) * 6), k = side / s.side;
    const keep = (v: number, room: number) => (side <= room ? (room - side) / 2 : Math.min(0, Math.max(room - side, v)));
    return { side, x: keep(k === 1 ? s.x : w / 2 - (w / 2 - s.x) * k, w), y: keep(k === 1 ? s.y : h / 2 - (h / 2 - s.y) * k, h) };
  };
  const fit = () => {
    const { clientWidth: w, clientHeight: h } = box.current!, p = busyPart(plan, map.metres), side = Math.min(w / p.w, h / p.h, Math.max(w, h) * 2.5);
    setAt(hold({ side, x: w / 2 - (p.x + p.w / 2) * side, y: h / 2 - (p.y + p.h / 2) * side }));
  };
  const zoom = (k: number, cx?: number, cy?: number) => setAt((s) => {
    if (!s) return s;
    const { clientWidth: w, clientHeight: h } = box.current!, x = cx ?? w / 2, y = cy ?? h / 2;
    const side = Math.min(Math.max(s.side * k, Math.min(w, h)), Math.max(w, h) * 6), f = side / s.side;
    return hold({ side, x: x - (x - s.x) * f, y: y - (y - s.y) * f });
  });
  const pan = (dx: number, dy: number) => setAt((s) => s && hold({ ...s, x: s.x + dx, y: s.y + dy }));
  const now = useRef({ fit, zoom });
  useEffect(() => { now.current = { fit, zoom }; });
  useEffect(() => {
    const el = box.current!;
    const wheel = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect(); now.current.zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)), e.clientX - r.left, e.clientY - r.top); };
    const size = new ResizeObserver(() => now.current.fit());
    size.observe(el);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => { size.disconnect(); el.removeEventListener("wheel", wheel); };
  }, []);
  const move = (e: React.PointerEvent) => {
    const all = fingers.current, old = all.get(e.pointerId);
    if (!old) return;
    const p = { x: e.clientX, y: e.clientY }, other = [...all].find(([id]) => id !== e.pointerId)?.[1];
    all.set(e.pointerId, p);
    if (!other) return pan(p.x - old.x, p.y - old.y);
    const r = box.current!.getBoundingClientRect(), far = (a: typeof p) => Math.hypot(a.x - other.x, a.y - other.y);
    zoom(far(p) / Math.max(1, far(old)), (p.x + other.x) / 2 - r.left, (p.y + other.y) / 2 - r.top);
  };
  const keys: Record<string, () => void> = { ArrowLeft: () => pan(60, 0), ArrowRight: () => pan(-60, 0), ArrowUp: () => pan(0, 60), ArrowDown: () => pan(0, -60), "+": () => zoom(1.25), "=": () => zoom(1.25), "-": () => zoom(0.8), "0": fit };
  const drop = (e: React.PointerEvent) => void fingers.current.delete(e.pointerId);
  return (
    <div className="flex h-[62dvh] min-w-0 flex-col bg-bg lg:h-full lg:flex-1">
      <div className="relative min-h-0 flex-1 overflow-hidden">
      <div ref={box} role="group" tabIndex={0} aria-label={`${t.plans.sharedTitle}: ${plan.name}. ${t.plans.moveHint}`}
        onKeyDown={(e) => { if (keys[e.key] && !e.ctrlKey && !e.metaKey) { e.preventDefault(); keys[e.key](); } }}
        onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }}
        onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}
        className="absolute inset-0 cursor-grab touch-none select-none active:cursor-grabbing">
        {at && (
          <div className="absolute left-0 top-0" style={{ width: at.side, height: at.side, transform: `translate(${at.x}px, ${at.y}px)` }}>
            <Image src={art ?? mapArt[map.id]} unoptimized={!!art} alt="" fill sizes="100vw" draggable={false} />
            {!art && at.side > 1100 && (
              <div className="absolute inset-0 grid grid-cols-4" style={{ filter: map.look }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- ready-made map tiles */}
                {Array.from({ length: 16 }, (_, i) => <img key={i} src={`/tiles/${map.id}/2/${i % 4}_${i >> 2}.webp`} alt="" draggable={false} className="size-full" />)}
              </div>
            )}
            {places.filter((_, i) => room[i]).map(([name, x, y]) => <span key={name} className="town absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap" style={{ left: `${x * 100}%`, top: `${y * 100}%` }}>{name}</span>)}
            <BoardPreview data={plan.data} map={map.id} metres={map.metres} scale={at.side / 1000} big />
          </div>
        )}
      </div>
      <div className="float absolute bottom-3 left-3 flex flex-col overflow-hidden rounded-xl">
        <button aria-label={t.map.zoomIn} title={t.map.zoomIn} onClick={() => zoom(1.4)} className="glow grid size-11 place-items-center hover:text-accent"><Icon name="plus" className="size-5" /></button>
        <button aria-label={t.map.zoomOut} title={t.map.zoomOut} onClick={() => zoom(1 / 1.4)} className="glow grid size-11 place-items-center hover:text-accent"><Icon name="minus" className="size-5" /></button>
        <button aria-label={t.map.reset} title={t.map.reset} onClick={fit} className="glow grid size-11 place-items-center hover:text-accent"><Icon name="home" className="size-5" /></button>
      </div>
      </div>
      {/* the same strip as under a downloaded picture: it stays in every screenshot of a shared map */}
      <div className="flex shrink-0 flex-wrap items-baseline gap-x-3 border-t-[3px] border-accent bg-panel px-4 py-2">
        <span className="display text-2xl leading-none text-accent">{t.site.name}</span>
        <span className="text-sm font-bold">{location.host}</span>
        <span className="text-xs text-muted sm:ml-auto">{art ? t.site.disclaimer : `${t.site.mapRights} ${t.site.disclaimer}`}</span>
      </div>
    </div>
  );
}
