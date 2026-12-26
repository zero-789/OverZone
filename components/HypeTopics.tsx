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
// The sections. Auto stands still, the others drift past like the players in Stats: they rest under the mouse, a finger or the keyboard, and can be dragged.
// The chosen one sticks to the edge, so it never leaves. Whole pixels are scrolled, the rest is a transform: slow and still smooth
export default function HypeTopics({ topic, colors, photos, run, round, onPick }: Props) {
  const box = useRef<HTMLDivElement>(null), row = useRef<HTMLDivElement>(null), rest = useRef(false), until = useRef(0), dragged = useRef(false), moving = useMoving();
  useEffect(() => {
    const el = box.current!, inner = row.current!;
    let id = 0, last = 0, way = 1, at = el.scrollLeft, put = Math.round(at);
    const tick = (now: number) => {
      id = requestAnimationFrame(tick);
      const far = el.scrollWidth - el.clientWidth, dt = Math.min(50, now - last), here = el.scrollLeft;
      last = now;
      if (Math.abs(here - put) > 2) { until.current = Math.max(until.current, now + REST); at = put = here; } // moved by hand
      if (rest.current || now < until.current || far < 2) return;
      at += (way * SPEED * dt) / 1000;
      if (at >= far) { at = far; way = -1; } else if (at <= 0) { at = 0; way = 1; }
      const whole = Math.floor(at);
      if (whole !== put) { el.scrollLeft = whole; put = whole; }
      inner.style.transform = `translate3d(${(whole - at).toFixed(2)}px, 0, 0)`;
    };
    if (moving) id = requestAnimationFrame(tick);
    const wheel = (e: WheelEvent) => { if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; e.preventDefault(); el.scrollLeft += e.deltaY * (e.deltaMode ? 30 : 1); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => { cancelAnimationFrame(id); el.removeEventListener("wheel", wheel); };
  }, [moving]);
  // the chosen section comes to the middle and the row waits a little
  useEffect(() => {
    if (topic === "auto") return;
    const el = box.current!, b = el.querySelector<HTMLElement>(`[data-id=${topic}]`)!;
    until.current = performance.now() + REST * 2;
    b.style.position = "static"; const x = b.offsetLeft; b.style.position = ""; // where it really is, not where it sticks
    el.scrollTo({ left: x - (el.clientWidth - b.offsetWidth) / 2, behavior: moving ? "smooth" : "instant" });
  }, [topic, moving]);
  const drag = (e: React.PointerEvent) => {
    until.current = performance.now() + REST;
    if (e.pointerType !== "mouse" || e.button) return;
    const el = box.current!, x = e.clientX, from = el.scrollLeft;
    let was = x, speed = 0;
    dragged.current = false;
    const move = (m: PointerEvent) => { if (Math.abs(m.clientX - x) > 5) dragged.current = true; speed = speed * 0.6 + (was - m.clientX) * 0.4; was = m.clientX; el.scrollLeft = from - (m.clientX - x); };
    const slide = () => { speed *= 0.94; el.scrollLeft += speed; if (Math.abs(speed) > 1) requestAnimationFrame(slide); }; // it runs out softly, like under a finger
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); if (dragged.current) { slide(); setTimeout(() => { dragged.current = false; }, 0); } };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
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
      <div ref={box} data-swipe className="hype-belt" onPointerDown={drag} onDragStart={(e) => e.preventDefault()} onClickCapture={(e) => { if (dragged.current) { e.preventDefault(); e.stopPropagation(); } }}
        onPointerEnter={(e) => { if (e.pointerType === "mouse") rest.current = true; }} onPointerLeave={() => { rest.current = false; }} onFocus={(e) => { if (e.target.matches(":focus-visible")) rest.current = true; }} onBlur={() => { rest.current = false; }}>
        <div ref={row} className="hype-belt-row">{topics.map(([id], n) => chip(id, KEYS[n]))}</div>
      </div>
    </div>
  );
}
