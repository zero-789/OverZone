"use client";

import { useEffect } from "react";

// No saving pictures or pages by right-click, long press, dragging out, Ctrl+S or Ctrl+P. Text fields keep their menu, for paste.
// shortcut: this stops casual saving only. Whatever a browser shows can still be taken with a screenshot or developer tools.
export default function SaveBlock() {
  useEffect(() => {
    const field = (e: Event) => e.target instanceof Element && e.target.closest("input, textarea");
    const stop = (e: Event) => { if (!field(e)) e.preventDefault(); };
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && /^[sp]$/i.test(e.key)) e.preventDefault(); };
    window.addEventListener("contextmenu", stop);
    window.addEventListener("dragstart", stop);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("contextmenu", stop);
      window.removeEventListener("dragstart", stop);
      window.removeEventListener("keydown", key);
    };
  }, []);
  return null;
}
