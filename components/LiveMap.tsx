"use client";

import { useEffect, useRef, useState } from "react";
import { fitNames } from "@/lib/fitNames";
import { lang, locale, t } from "@/lib/i18n";
import { circles, LiveMap as Live, phaseAt, phaseStart, startLiveMap, towns } from "@/lib/liveMap";
import { pause, play, startsStill, useMotion, usePaused } from "@/lib/motion";
import { useKeys } from "@/lib/useKeys";
import { zones } from "@/lib/zones";
import Icon from "./Icons";

// The moving Erangel (lib/liveMap.ts). controls = the circle buttons and readout on Home.
// Without WebGL2 or before the map has loaded, the still picture in public/live/still.webp shows.
export default function LiveMap({ controls = false, className = "" }: { controls?: boolean; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const knobs = useRef<(HTMLSpanElement | null)[]>([]);
  const live = useRef<Live | null>(null);
  const [ready, setReady] = useState(false);
  const [phase, setPhase] = useState(-1);
  const [seen, setSeen] = useState(true);
  const still = useMotion() === "still";
  const paused = usePaused();
  // the pause button is on Home only, so login and signup don't follow it
  const moving = !still && !(controls && paused);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.3 });
    io.observe(canvas.current!);
    return () => io.disconnect();
  }, []);
  // :focus-visible can't tell: the browser switches it on at the first key press, also after a click
  const tabbed = useRef(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Tab") tabbed.current = true; };
    const point = () => { tabbed.current = false; };
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", point);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("pointerdown", point); };
  }, []);
  // Space plays and pauses, 1-5 jump to a circle, like the buttons
  const jump = (i: number) => live.current?.seek(phaseStart(i) + 0.05);
  // the bars together are one slider: hold and slide with the mouse or a finger. The map waits under it and goes on after
  const slid = useRef(false), from = useRef<{ x: number; y: number } | null>(null); // from = where a finger came down, until it slides sideways
  const slide = (e: React.PointerEvent) => {
    const at = bars.current.map((b) => b!.parentElement!.getBoundingClientRect());
    const i = Math.max(0, at.filter((r) => r.left <= e.clientX).length - 1); // the gap and the number before a bar are the end of the last one
    const k = Math.min(0.99, Math.max(0, (e.clientX - at[i].left) / at[i].width));
    live.current?.seek(phaseStart(i) + 5 * k);
  };
  const hold = {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button) return;
      slid.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      live.current?.pause(true);
      from.current = e.pointerType === "touch" ? { x: e.clientX, y: e.clientY } : null; // a finger may only want to scroll the page
      if (!from.current) slide(e);
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      const f = from.current, far = f ? Math.abs(e.clientX - f.x) : 0;
      if (f && (far < 6 || far < Math.abs(e.clientY - f.y))) return;
      from.current = null;
      slide(e);
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) slide(e); },
    onLostPointerCapture: () => live.current?.pause(!moving),
  };
  useKeys(controls && seen, (k) => {
    if (k === " ") {
      const el = document.activeElement as HTMLElement | null;
      if (tabbed.current && el?.matches("a, button")) return false; // reached with Tab: Space presses that one
      el?.blur(); // clicked with the mouse before: it must not be pressed again
      if (moving) pause(); else play();
      return true;
    }
    const i = Number(k) - 1;
    if (!circles[i]) return false;
    jump(i);
    return true;
  });

  useEffect(() => {
    const el = canvas.current!, way = lang() === "ar" ? -1 : 1; // right to left: the headline stands on the other side
    const names = [...labels.current!.children] as HTMLElement[];
    // reading a width makes the browser lay the page out again: once per name is enough, after the letters are there
    const wide: number[] = [], widthOf = (i: number) => wide[i] || (document.fonts.status === "loaded" ? (wide[i] = names[i].offsetWidth) : names[i].offsetWidth);
    live.current = startLiveMap(el, {
      still: startsStill(controls),
      shift: (wide) => (wide ? [way * (controls ? 0.34 : 0.3), controls ? 0.02 : 0] : [0, controls ? 0.34 : 0]),
      onReady: () => setReady(true),
      onFrame: (time, project) => {
        const w = el.clientWidth, h = el.clientHeight;
        const left = w >= 768 ? 0.46 : 0; // the headline sits there
        const spots = towns.map((town, i) => {
          const p = project(town[1], town[2]);
          const on = (controls || w >= 768) && p && (way > 0 ? p[0] > left && p[0] < 0.97 : p[0] > 0.03 && p[0] < 1 - left) && p[1] > 0.06 && p[1] < (controls && w < 768 ? (h < 560 ? 0.12 : 0.4) : 0.84) && p[2] < 1.7;
          return on ? { x: p[0] * w, y: p[1] * h, w: widthOf(i), h: 14, on: names[i].style.opacity === "1" } : null;
        });
        const room = fitNames(spots);
        names.forEach((n, i) => {
          const s = spots[i];
          n.style.opacity = room[i] ? "1" : "0";
          if (s) n.style.transform = `translate3d(${s.x}px,${s.y}px,0) translate(-50%,-50%)`;
        });
        setPhase(phaseAt(time)); // React skips the render while it stays the same
        // every bar gets its own fill each frame: past circles full, later ones empty
        bars.current.forEach((b, i) => { if (b) b.style.transform = `scaleX(${Math.min(1, Math.max(0, (time - phaseStart(i)) / 5))})`; });
        const now = Math.max(0, phaseAt(time)), part = Math.min(1, Math.max(0, (time - phaseStart(now)) / 5));
        knobs.current.forEach((k, i) => { if (k) { k.style.opacity = i === now ? "1" : "0"; k.style.transform = `translateX(${part * 100}%)`; } });
      },
    });
    return () => live.current?.stop();
  }, [controls]);
  useEffect(() => live.current?.pause(!moving), [moving]);

  const zone = zones.erangel[Math.max(0, phase)];
  return (
    <div className={`overflow-hidden bg-[#0a1b29] ${className}`}>
      <div className="live-still absolute inset-0" />
      <canvas ref={canvas} role="img" aria-label={t.home.mapAlt} className={`absolute inset-0 size-full ${ready ? "" : "invisible"}`} />
      <div ref={labels} aria-hidden className="pointer-events-none absolute inset-0">
        {towns.map(([name]) => (
          <span key={name} className="town absolute left-0 top-0 whitespace-nowrap opacity-0 transition-opacity duration-300">{name}</span>
        ))}
      </div>
      {controls && <div className="absolute inset-0 bg-linear-to-t from-bg/90 via-bg/40 via-45% to-transparent to-70% md:bg-linear-to-r rtl:md:bg-linear-to-l md:from-bg/75 md:via-bg/25 md:via-35% md:to-55%" />}
      {controls && (
        // not fully solid: some Chromium builds cut the canvas at the wrong end under a solid full-width bar
        <div className="absolute inset-x-0 bottom-0 z-10 flex items-stretch bg-bg/99 text-text lg:start-auto lg:w-[36rem]">
          <button onClick={moving ? pause : play} aria-keyshortcuts="Space"
            className="flex w-14 shrink-0 flex-col items-center justify-center gap-1 bg-accent text-bg hover:bg-white">
            <span className="sr-only">{moving ? t.home.pause : t.home.play}</span><Icon name={moving ? "pause" : "play"} className="size-5" />
            <kbd aria-hidden className="text-xs font-bold leading-none max-md:hidden">{t.home.space}</kbd>
          </button>
          <div className="min-w-0 flex-1 px-4 pt-2.5">
            <p className="flex items-baseline justify-between gap-3 text-sm text-muted">
              <span className="shrink-0"><b className="display text-xl text-text">{phase < 0 ? t.home.drop : `${t.map.zone} ${zone.z}`}</b>
                {phase >= 0 && <span className="ms-2 tabular-nums"><bdi>{zone.d.toLocaleString(locale("en-US"))} m</bdi></span>}</span>
              <span className="truncate tabular-nums">{phase < 0 ? t.home.example : `${t.home.closes} ${zone.closes}`}</span>
            </p>
            <div dir="ltr" {...hold} className="mt-1 flex cursor-pointer touch-pan-y select-none gap-1 pb-2">
              {circles.map((c, i) => (
                <button key={c.r} onClick={(e) => { if (!e.detail || !slid.current) jump(i); }} aria-label={`${t.home.jump} ${i + 1}`}
                  aria-pressed={phase === i} className="group flex h-7 flex-1 pointer-coarse:h-10 items-center gap-1.5">
                  <kbd className={`text-sm font-bold ${phase === i ? "text-accent" : "text-muted"} max-md:hidden`}>{i + 1}</kbd>
                  <span className="relative block h-1.5 w-full bg-line group-hover:bg-muted">
                    <span ref={(b) => { bars.current[i] = b; }} className="absolute inset-0 origin-left bg-accent" style={{ transform: "scaleX(0)" }} />
                    <span ref={(b) => { knobs.current[i] = b; }} className="pointer-events-none absolute inset-y-0 left-0 right-4" style={{ opacity: 0 }}><span className="absolute left-0 -top-[0.3125rem] size-4 rounded-full border-2 border-bg bg-white" /></span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
