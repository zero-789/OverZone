"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { t } from "@/lib/i18n";
import { topics, type TopicId } from "@/lib/journey";
import { useMoving } from "@/lib/motion";

const h = t.hype, SPEED = 24, REST = 3500; // px a second, and ms the row waits after somebody moved it
const shelf = { auto: "ti8", discipline: "getright", dedication: "kuroky", confidence: "m0nesy", trash: "doublelift", mind: "deft", own: "faze", loss: "keria", humble: "donk", pressure: "ropz-2018", team: "t1-2023", back: "huni" }; // the small picture on each section
export const KEYS = "1234567890-"; // the topics, in the order of the keys. Auto = A

type Props = { topic: TopicId | "auto"; colors: Record<TopicId, string>; photos: boolean; run: string | null; round: number; onPick: (id: TopicId | "auto") => void }; // run = how long this quote stays, null = it doesn't move on
// where a section really is in its row, not where it sticks
const placeOf = (b: HTMLElement) => { b.style.position = "static"; const x = b.getBoundingClientRect().left - b.parentElement!.getBoundingClientRect().left; b.style.position = ""; return x; };
// The sections. Auto stands still, the others drift past like the players in Stats: they rest under the mouse, a finger or the keyboard, and can be dragged.
// The drift is an animation the browser runs away from the page's own work, so it stays smooth on a phone. A touch turns the place it has reached into a normal scroll place, and back when it goes on.
// The chosen one sticks to the edge, so it never leaves
export default function HypeTopics({ topic, colors, photos, run, round, onPick }: Props) {
  const box = useRef<HTMLDivElement>(null), row = useRef<HTMLDivElement>(null), rest = useRef(false), dragged = useRef(false), moving = useMoving();
  const drift = useRef<{ stop: () => void; wait: (ms: number) => void }>({ stop: () => {}, wait: () => {} }); // stop = stand still right here, wait = go on after this many ms
  useEffect(() => {
    const el = box.current!, inner = row.current!;
    let runs: Animation[] = [], long = 1, back = false, until = 0, timer = 0;
    const stop = () => {
      if (!runs.length) return;
      const x = -new DOMMatrix(getComputedStyle(inner).transform).m41 + el.scrollLeft;
      back = Number(runs[0].currentTime) % (2 * long) >= long;
      runs.forEach((r) => r.cancel()); runs = [];
      el.scrollLeft = x;
    };
    const go = () => {
      const far = inner.offsetWidth - el.clientWidth;
      if (!moving || rest.current || runs.length || far < 2) return;
      const from = Math.min(far, el.scrollLeft), time = { duration: (long = (far / SPEED) * 1000), iterations: Infinity, direction: "alternate" as const };
      el.scrollLeft = 0;
      runs = [inner.animate([{ transform: "translate3d(0, 0, 0)" }, { transform: `translate3d(${-far}px, 0, 0)` }], time)];
      const b = inner.querySelector<HTMLElement>("[aria-pressed=true]");
      if (b) { // sticky only knows scrolling, so the chosen one gets its own way: with the row, but never past an edge
        const x = placeOf(b);
        const last = el.clientWidth - b.offsetWidth, edge = (v: number) => Math.min(last, Math.max(0, v));
        const at = [...new Set([0, x - last, x, far].map((v) => Math.min(far, Math.max(0, v))))].sort((m, n) => m - n);
        runs.push(b.animate(at.map((d) => ({ offset: d / far, transform: `translate3d(${edge(x - d) + d - edge(x)}px, 0, 0)` })), time));
      }
      runs.forEach((r) => { r.currentTime = ((back ? 2 * far - from : from) / far) * long; });
    };
    const wait = (ms: number) => { until = Math.max(until, performance.now() + ms); clearTimeout(timer); timer = window.setTimeout(go, until - performance.now()); };
    drift.current = { stop, wait };
    const scrolled = () => { if (runs.length && el.scrollLeft < 2) return; stop(); wait(REST); }; // moved by hand
    const wheel = (e: WheelEvent) => { if (e.ctrlKey) return; stop(); if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; e.preventDefault(); el.scrollLeft += e.deltaY * (e.deltaMode ? 30 : 1); };
    const sized = new ResizeObserver(() => { stop(); wait(0); }); sized.observe(el); sized.observe(inner);
    el.addEventListener("scroll", scrolled, { passive: true }); el.addEventListener("wheel", wheel, { passive: false });
    return () => { stop(); clearTimeout(timer); sized.disconnect(); el.removeEventListener("scroll", scrolled); el.removeEventListener("wheel", wheel); };
  }, [moving]);
  // the chosen section comes to the middle and the row waits a little
  useEffect(() => {
    drift.current.stop();
    if (topic === "auto") return drift.current.wait(0);
    const el = box.current!, b = el.querySelector<HTMLElement>(`[data-id=${topic}]`)!;
    drift.current.wait(REST * 2);
    el.scrollTo({ left: placeOf(b) - (el.clientWidth - b.offsetWidth) / 2, behavior: moving ? "smooth" : "instant" });
  }, [topic, moving]);
  const drag = (e: React.PointerEvent) => {
    drift.current.stop(); drift.current.wait(REST);
    if (e.pointerType !== "mouse" || e.button) return;
    const el = box.current!, x = e.clientX, from = el.scrollLeft;
    let was = x, speed = 0;
    dragged.current = false; rest.current = true;
    const move = (m: PointerEvent) => { if (Math.abs(m.clientX - x) > 5) dragged.current = true; speed = speed * 0.6 + (was - m.clientX) * 0.4; was = m.clientX; el.scrollLeft = from - (m.clientX - x); };
    const slide = () => { speed *= 0.94; el.scrollLeft += speed; if (Math.abs(speed) > 1) requestAnimationFrame(slide); }; // it runs out softly, like under a finger
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); rest.current = el.matches(":hover"); drift.current.wait(REST); if (dragged.current) { slide(); setTimeout(() => { dragged.current = false; }, 0); } };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  const hold = (on: boolean) => { rest.current = on; if (on) drift.current.stop(); else drift.current.wait(0); };
  const chip = (id: TopicId | "auto", k: string) => (
    <button key={id} data-id={id} aria-pressed={id === topic} aria-keyshortcuts={k} draggable={false} onClick={() => onPick(id)} className="hype-topic" style={{ "--c": id === "auto" ? "#e8edf7" : colors[id] } as React.CSSProperties}>
      {photos && <Image src={`/faces/s/${shelf[id]}.webp`} alt="" width={200} height={200} unoptimized draggable={false} />}
      <span>{h.topics[id].name}</span><kbd aria-hidden>{k}</kbd>
      {id === topic && run && <i key={round} style={{ animationDuration: run }} />}
    </button>
  );
  return (
    <div role="group" aria-label={h.topicsLabel} className="hype-dock">
      {chip("auto", "A")}
      <div dir="ltr" ref={box} data-swipe className="hype-belt" onPointerDown={drag} onDragStart={(e) => e.preventDefault()} onClickCapture={(e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); } }}
        onPointerEnter={(e) => { if (e.pointerType === "mouse") hold(true); }} onPointerLeave={(e) => { if (!e.buttons) hold(false); }} onFocus={(e) => { if (!e.target.matches(":focus-visible")) return; hold(true); e.target.scrollIntoView({ block: "nearest", inline: "nearest" }); }} onBlur={() => hold(false)}>
        <div ref={row} className="hype-belt-row">{topics.map(([id], n) => chip(id, KEYS[n]))}</div>
      </div>
    </div>
  );
}
