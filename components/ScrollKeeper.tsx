"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

// Back and forward return to where you were on that page. Browsers only do this for the window, and here <main> scrolls.
export default function ScrollKeeper() {
  const path = usePathname();
  const tops = useRef(new Map<string, number>());
  const back = useRef(false), now = useRef(path);
  useEffect(() => {
    const main = document.querySelector("main")!;
    const keep = () => tops.current.set(location.pathname, main.scrollTop);
    const pop = () => { back.current = location.pathname !== now.current; }; // going back inside one page (Stats) is no page change
    main.addEventListener("scroll", keep, { passive: true });
    window.addEventListener("popstate", pop);
    return () => { main.removeEventListener("scroll", keep); window.removeEventListener("popstate", pop); };
  }, []);
  const first = useRef(true);
  useLayoutEffect(() => {
    const start = first.current;
    first.current = false; now.current = path;
    if (start || (!back.current && location.hash)) return;
    // at once: gliding is for moving inside a page, not for opening the next one
    const top = back.current ? tops.current.get(path) ?? 0 : 0, go = () => document.querySelector("main")!.scrollTo({ top, behavior: "instant" });
    back.current = false;
    go();
    const id = requestAnimationFrame(go);
    return () => cancelAnimationFrame(id);
  }, [path]);
  return null;
}
