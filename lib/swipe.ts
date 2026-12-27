"use client";

import { useEffect, useRef } from "react";

// Does something under this finger use a sideways swipe itself? dir 1 = to the right, -1 = to the left
function taken(el: Element | null, dir: 1 | -1) {
  if (el?.closest("[data-swipe]")) return false; // Motivation: it uses only up and down
  for (; el && el !== document.body; el = el.parentElement) {
    if (el.matches("input, select, textarea, dialog, canvas")) return true;
    const css = getComputedStyle(el), far = el.scrollWidth - el.clientWidth, at = el.scrollLeft + (css.direction === "rtl" ? far : 0), more = dir > 0 ? at : far - at;
    if (/none|pan-y/.test(css.touchAction) || (more > 1 && /auto|scroll/.test(css.overflowX))) return true;
  }
  return false;
}

// A quick sideways swipe on the page. The site menu lives on the left (swipe right), the account on the right (swipe left). In Arabic the page is the other way round, and so is dir.
// was = the menu that was open when the finger came down (data-side on its box): that swipe only closes it
export function useSwipe(run: (dir: 1 | -1, was?: string) => void) {
  const now = useRef(run);
  useEffect(() => { now.current = run; });
  useEffect(() => {
    let x = 0, y = 0, t0 = 0, was: string | undefined, no: boolean[] = [];
    // before the menus hear the same press and close themselves
    const look = () => { was = document.querySelector<HTMLElement>("[data-side]")?.dataset.side; };
    const down = (e: TouchEvent) => {
      const p = e.touches[0], el = e.target as Element;
      t0 = e.touches.length === 1 && p.clientX > 20 && p.clientX < innerWidth - 20 ? e.timeStamp : 0; // the edges belong to the phone's own "back" and "forward"
      x = p.clientX; y = p.clientY;
      if (t0) no = [taken(el, -1), taken(el, 1)];
    };
    const up = (e: TouchEvent) => {
      const p = e.changedTouches[0], dx = p.clientX - x, dy = Math.abs(p.clientY - y), dir = dx > 0 ? 1 : -1;
      if (t0 && e.timeStamp - t0 < 700 && Math.abs(dx) > 60 && dy < Math.abs(dx) * 0.6 && !no[dir > 0 ? 1 : 0]) now.current(document.dir === "rtl" ? (-dir as 1 | -1) : dir, was);
      t0 = 0;
    };
    window.addEventListener("pointerdown", look, true);
    window.addEventListener("touchstart", down, { passive: true }); window.addEventListener("touchend", up, { passive: true });
    return () => { window.removeEventListener("pointerdown", look, true); window.removeEventListener("touchstart", down); window.removeEventListener("touchend", up); };
  }, []);
}
