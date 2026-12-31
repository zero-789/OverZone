import type Konva from "konva";
import { RefObject, useEffect, useRef } from "react";

const scrolls = (el: Element) => {
  const tall = el.scrollHeight > el.clientHeight, wide = el.scrollWidth > el.clientWidth;
  if (!tall && !wide) return false;
  const s = getComputedStyle(el);
  return (tall && /auto|scroll/.test(s.overflowY)) || (wide && /auto|scroll/.test(s.overflowX));
};
const LOCKED = "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover";

// Maps and Map Feed are tools: fingers move the map, never the browser window, and a pinch zooms the map, never the page.
// Lists and the tool bar still scroll. The other pages keep the normal browser zoom.
// wake = the page is in front again: a phone can drop the frame we waited for and empty the canvas while it is away.
export function useToolPage(stage: RefObject<Konva.Stage | null>, wake: () => void) {
  const run = useRef(wake);
  useEffect(() => { run.current = wake; });
  useEffect(() => {
    const html = document.documentElement, meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]'), before = meta?.content ?? "";
    html.dataset.tool = "";
    if (meta) meta.content = LOCKED; // also brings back a page that was zoomed in
    const touch = (e: TouchEvent) => {
      if (!e.cancelable) return;
      if (e.touches.length > 1) return e.preventDefault();
      if ((e.target as Element).closest?.("input, select, textarea")) return;
      for (let el = e.target as Element | null; el && el !== document.body; el = el.parentElement) if (scrolls(el)) return;
      e.preventDefault();
    };
    const no = (e: Event) => e.preventDefault(); // iPhone and iPad ignore the meta tag above, this one they follow
    const back = () => {
      if (document.hidden) return;
      run.current();
      stage.current?.getLayers().forEach((l) => {
        (l as unknown as { _waitingForDraw: boolean })._waitingForDraw = false; // Konva waits for that same dropped frame
        l.draw();
      });
    };
    document.addEventListener("touchmove", touch, { passive: false });
    document.addEventListener("gesturestart", no);
    document.addEventListener("gesturechange", no);
    document.addEventListener("visibilitychange", back);
    window.addEventListener("pageshow", back);
    return () => {
      delete html.dataset.tool;
      if (meta) meta.content = before;
      document.removeEventListener("touchmove", touch);
      document.removeEventListener("gesturestart", no);
      document.removeEventListener("gesturechange", no);
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("pageshow", back);
    };
  }, [stage]);
}
