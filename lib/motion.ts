"use client";

import { type FocusEvent, type PointerEvent, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { MOTION_KEY } from "./motionScript";

// Motion follows the computer's "show animations" setting; the play button on Home switches it on for this site.
// Two marks on <html>, kept on the device: data-motion="on" (moves although the computer says still) and
// data-paused (the big map on Home stands still; everything else keeps moving).
const EVENT = "oz-motion";
const root = () => document.documentElement;
const query = () => window.matchMedia("(prefers-reduced-motion: reduce)");
const forced = () => root().dataset.motion === "on";
const paused = () => root().hasAttribute("data-paused");

function save() {
  try {
    const v = paused() ? "paused" : forced() ? "on" : "";
    if (v) localStorage.setItem(MOTION_KEY, v);
    else localStorage.removeItem(MOTION_KEY);
  } catch { /* storage blocked: the choice lasts for this visit */ }
  window.dispatchEvent(new Event(EVENT));
}
export function play() {
  root().removeAttribute("data-paused");
  if (query().matches) root().dataset.motion = "on";
  save();
}
export function pause() {
  root().setAttribute("data-paused", "");
  save();
}

function watch(fn: () => void) {
  const q = query();
  q.addEventListener("change", fn);
  window.addEventListener(EVENT, fn);
  return () => { q.removeEventListener("change", fn); window.removeEventListener(EVENT, fn); };
}
// "still" = keep everything still; "forced" = the computer says still, the visitor said move
const mode = () => (!query().matches ? "on" : forced() ? "forced" : "still");
export const useMotion = () => useSyncExternalStore(watch, mode, () => "on");
export const usePaused = () => useSyncExternalStore(watch, paused, () => false);
// may things move by themselves?
export const useMoving = () => useMotion() !== "still";
// for code that runs once, before the hooks have settled
export const startsStill = (canPause: boolean) => mode() === "still" || (canPause && paused());

// Numbers that glide to their new value (300 ms), for shapes and counters. At once when things keep still
export function useGlide(to: number[], ms = 300) {
  const moving = useMoving(), key = to.join();
  const [now, setNow] = useState(to);
  const at = useRef(to);
  useEffect(() => {
    const end = key.split(",").map(Number), from = at.current;
    if (!moving || from.length !== end.length || from.join() === key) { at.current = end; return; }
    let id = 0, t0 = 0;
    const tick = (t: number) => {
      t0 ||= t;
      const k = Math.min(1, (t - t0) / ms), e = 1 - (1 - k) ** 3;
      at.current = k === 1 ? end : end.map((v, i) => from[i] + (v - from[i]) * e);
      setNow(at.current);
      if (k < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [key, moving, ms]);
  return moving && now.length === to.length ? now : to;
}

const TURN = 3800, REST = 1500; // ms: how long each one shows, and the wait after the visitor lets go
// A list on Home whose items take turns while `box` is on screen. It waits while the visitor points at it or is in it with
// the keys, and goes on by itself soon after. Put `hold` on everything that should make it wait
export function useTurns<T extends HTMLElement>(count: number) {
  const [at, setAt] = useState(0), [held, setHeld] = useState(false), [seen, setSeen] = useState(false);
  const box = useRef<T>(null), rest = useRef(0);
  const going = useMoving() && seen && !held;
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.25 });
    io.observe(box.current!);
    return () => { io.disconnect(); clearTimeout(rest.current); };
  }, []);
  useEffect(() => {
    if (!going) return;
    const id = setTimeout(() => setAt((at + 1) % count), TURN);
    return () => clearTimeout(id);
  }, [going, at, count]);
  const stop = () => { clearTimeout(rest.current); setHeld(true); };
  const free = () => { clearTimeout(rest.current); rest.current = window.setTimeout(() => setHeld(false), REST); };
  const hold = {
    onPointerEnter: stop,
    onPointerLeave: (e: PointerEvent<HTMLElement>) => { if (!e.currentTarget.querySelector(":focus-visible")) free(); },
    onFocus: (e: FocusEvent<HTMLElement>) => { if (e.target.matches(":focus-visible")) stop(); },
    onBlur: (e: FocusEvent<HTMLElement>) => { if (!e.currentTarget.contains(e.relatedTarget) && !e.currentTarget.matches(":hover")) free(); },
  };
  return { at, setAt, going, box, hold };
}
