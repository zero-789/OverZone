"use client";

import { useEffect } from "react";
import { useMotion } from "@/lib/motion";

// Browsers glide the page on each mouse wheel step, except when the computer has animations off: then it jumps.
// For visitors who switched motion on here, this brings the glide back. Everyone else keeps the browser's own scrolling.
export default function SmoothWheel() {
  const on = useMotion() === "forced";
  useEffect(() => {
    if (!on) return;
    const main = document.querySelector("main")!;
    let to = 0, raf = 0, last = 0;
    const step = (now: number) => {
      const at = main.scrollTop, left = to - at;
      const dt = Math.min(now - last, 50);
      last = now;
      if (Math.abs(left) < 1) { main.scrollTo({ top: to, behavior: "instant" }); raf = 0; return; }
      const move = left * (1 - Math.exp(-dt / 70));
      main.scrollTo({ top: at + (Math.abs(move) < 1 ? Math.sign(left) : move), behavior: "instant" });
      raf = requestAnimationFrame(step);
    };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const wheel = (e: WheelEvent) => {
      // a mouse wheel moves in steps of 120; touchpads send small steps and are smooth already
      const notch = (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY ?? 0;
      if (e.defaultPrevented || e.ctrlKey || e.shiftKey || !notch || notch % 120) return;
      for (let el = e.target as Element | null; el && el !== main; el = el.parentElement)
        if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) return;
      const max = main.scrollHeight - main.clientHeight;
      if (max <= 0) return;
      e.preventDefault();
      const by = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * main.clientHeight : e.deltaY;
      to = Math.min(max, Math.max(0, (raf ? to : main.scrollTop) + by));
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
    };
    main.addEventListener("wheel", wheel, { passive: false });
    // the scroll bar, a key or a link takes over at once
    window.addEventListener("pointerdown", stop);
    window.addEventListener("keydown", stop);
    return () => {
      stop();
      main.removeEventListener("wheel", wheel);
      window.removeEventListener("pointerdown", stop);
      window.removeEventListener("keydown", stop);
    };
  }, [on]);
  return null;
}
