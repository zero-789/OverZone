"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { typing } from "@/lib/useKeys";

// Pages for the left hand, so nobody has to click all the time. Maps, a game of Map Feed and Home have their own keys.
//   W S  scroll while held      A D  the choice to the left or right in a row      Q E  the tab before or after
// A row says so itself: data-keys="row" (first choice), "games" (used when there is no row), "slide" (moves while held), "tabs"
const PAGES = /^\/(start|saved|feed|stats(\/.*)?)$/;
const SPEED = 1300; // px a second

const inSight = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 60 && r.top < innerHeight; };
const find = (kind: string) => [...document.querySelectorAll<HTMLElement>(`main [data-keys=${kind}]`)].find(inSight);

function step(row: HTMLElement, by: number) {
  const all = [...row.querySelectorAll<HTMLButtonElement>("button[aria-pressed]:enabled")], next = all[all.findIndex((b) => b.ariaPressed === "true") + by];
  if (!next) return;
  next.click();
  // only the row moves to show it, never the page
  const box = next.closest<HTMLElement>("[data-scroll]") ?? row, a = next.getBoundingClientRect(), b = box.getBoundingClientRect();
  if (box.scrollWidth > box.clientWidth && (a.left < b.left + 40 || a.right > b.right - 40)) box.scrollBy({ left: a.left + a.width / 2 - b.left - b.width / 2 });
}

export default function HandKeys() {
  const path = usePathname(), on = PAGES.test(path);
  useEffect(() => {
    if (!on) return;
    const main = document.querySelector("main")!, held = new Set<string>();
    let raf = 0, last = 0, slide: HTMLElement | undefined;
    const move = (now: number) => {
      const way = (a: string, b: string) => (held.has(b) ? 1 : 0) - (held.has(a) ? 1 : 0), far = (SPEED * Math.min(50, now - last)) / 1000;
      last = now;
      main.scrollBy({ top: way("KeyW", "KeyS") * far, behavior: "instant" });
      slide?.scrollBy({ left: (way("KeyA", "KeyD") * far) / 2, behavior: "instant" });
      raf = held.size ? requestAnimationFrame(move) : 0;
    };
    const hold = (code: string) => { held.add(code); if (!raf) { last = performance.now(); raf = requestAnimationFrame(move); } };
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat || e.defaultPrevented || typing(e) || document.querySelector("dialog[open], [role=dialog]")) return;
      if (e.code === "KeyW" || e.code === "KeyS") return hold(e.code);
      const by = e.code === "KeyA" || e.code === "KeyQ" ? -1 : 1;
      if (e.code === "KeyQ" || e.code === "KeyE") { const tabs = find("tabs"); if (tabs) step(tabs, by); }
      if (e.code === "KeyA" || e.code === "KeyD") {
        const row = find("row") ?? find("games");
        slide = row ? undefined : find("slide");
        if (row) step(row, by); else if (slide) hold(e.code);
      }
    };
    const up = (e: KeyboardEvent) => held.delete(e.code), stop = () => held.clear();
    window.addEventListener("keydown", down); window.addEventListener("keyup", up); window.addEventListener("blur", stop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", stop); };
  }, [on]);
  // Arrow up and down (also on a TV remote) scroll the page, because the page scrolls inside <main> and not in the window
  const arrows = on || path === "/";
  useEffect(() => {
    if (!arrows) return;
    const down = (e: KeyboardEvent) => {
      if (e.target !== document.body || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.defaultPrevented || !/^Arrow(Up|Down)$/.test(e.key) || document.querySelector("dialog[open], [role=dialog]")) return;
      e.preventDefault();
      document.querySelector("main")!.scrollBy({ top: (e.key === "ArrowUp" ? -1 : 1) * innerHeight * 0.15, behavior: "instant" });
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [arrows]);
  return null;
}

// A small sign next to a row that a key can move. Hidden on touch screens
export const Key = ({ k }: { k: string }) => <kbd aria-hidden className="hidden size-6 shrink-0 place-items-center rounded border border-edge text-sm leading-none text-muted pointer-fine:grid">{k}</kbd>;
