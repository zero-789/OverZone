"use client";

import { useEffect, useRef } from "react";
import { faceOf } from "@/lib/faces";
import { t } from "@/lib/i18n";
import { useMoving } from "@/lib/motion";
import { overall, show } from "@/lib/stats";
import { Flag, Portrait } from "./StatsFace";
import type { Side } from "./StatsShape";

const SPEED = 26; // px a second

// All players of the team in one row. It drifts to the end and back by itself, and rests while someone uses it.
// The mouse wheel, dragging, and A and D (HandKeys.tsx) move it too
export default function Lineup({ list, onOpen }: { list: Side[]; onOpen: (s: Side) => void }) {
  const box = useRef<HTMLUListElement>(null), rest = useRef(false), dragged = useRef(false), moving = useMoving();
  useEffect(() => {
    const el = box.current!;
    let id = 0, last = 0, way = 1, at = el.scrollLeft;
    const tick = (now: number) => {
      const far = el.scrollWidth - el.clientWidth, dt = Math.min(50, now - last);
      last = now;
      if (rest.current || far < 2 || Math.abs(el.scrollLeft - at) > 3) at = el.scrollLeft; // moved by hand or with A and D: go on from there
      else {
        at += (way * SPEED * dt) / 1000;
        if (at >= far) { at = far; way = -1; } else if (at <= 0) { at = 0; way = 1; }
        el.scrollLeft = at;
      }
      id = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([e]) => { cancelAnimationFrame(id); if (e.isIntersecting && moving) id = requestAnimationFrame(tick); });
    io.observe(el);
    // the wheel moves the row, and the page again once the row is at its end
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const far = el.scrollWidth - el.clientWidth, by = e.deltaY * (e.deltaMode ? 30 : 1);
      if (by > 0 ? el.scrollLeft >= far - 1 : el.scrollLeft <= 0) return;
      e.preventDefault();
      el.scrollLeft += by;
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => { cancelAnimationFrame(id); io.disconnect(); el.removeEventListener("wheel", wheel); };
  }, [moving]);
  const drag = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || e.button) return;
    const el = box.current!, x = e.clientX, from = el.scrollLeft;
    dragged.current = false;
    const move = (m: PointerEvent) => { if (Math.abs(m.clientX - x) > 5) dragged.current = true; el.scrollLeft = from - (m.clientX - x); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  return (
    <ul dir="ltr" ref={box} data-keys="slide" aria-label={t.stats.versus.players} onPointerDown={drag} onClickCapture={(e) => { if (dragged.current) { dragged.current = false; e.preventDefault(); e.stopPropagation(); } }}
      onPointerEnter={() => { rest.current = true; }} onPointerLeave={(e) => { if (e.pointerType === "mouse") rest.current = false; }} onFocus={() => { rest.current = true; }} onBlur={() => { rest.current = false; }}
      className="flex min-w-0 cursor-grab select-none gap-3 overflow-x-auto overscroll-x-contain px-5 pb-5 active:cursor-grabbing md:px-7 md:pb-7 xl:py-6 lg:[@media(max-height:700px)]:py-4 xl:ps-0 [mask-image:linear-gradient(90deg,transparent,#000_1.5rem,#000_calc(100%-1.5rem),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {list.map((s, i) => {
        const f = faceOf(s.id);
        return (
          <li key={s.id} className={`group/card relative isolate flex h-64 max-sm:h-48 w-44 max-sm:w-36 shrink-0 flex-col justify-end overflow-hidden rounded-xl border bg-linear-to-b from-line/70 to-panel transition-colors hover:border-accent lg:[@media(max-height:700px)]:h-52 short:h-48 lg:[@media(max-height:700px)]:w-40 ${i ? "border-line" : "border-accent/70"} ${i || list.length < 4 ? "" : "xl:ms-4"}`}>
            <div className="absolute inset-x-1 bottom-14 top-3 -z-10 origin-bottom transition-transform duration-300 group-hover/card:scale-105"><Portrait face={f} /></div>
            <div className="bg-linear-to-t from-panel from-65% to-transparent px-3 pb-3 pt-9">
              <h3 className="display flex items-center gap-2 text-2xl leading-tight group-hover/card:text-accent"><Flag land={f.land} className="w-6" /><button onClick={() => onOpen(s)} className="min-w-0 truncate">{s.name}<span className="absolute inset-0" /></button></h3>
              <p className="flex items-baseline gap-1.5 text-sm text-muted"><b className="display text-xl leading-none text-text tabular-nums">{show(overall(s.games, "rating", s.who), "rating", false, true)}</b>{t.stats.fields.rating}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
