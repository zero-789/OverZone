"use client";

import { useEffect, useRef } from "react";

// True while the user types text. Sliders, colour boxes and switches don't count, so shortcuts keep working after using one.
export function typing(e: KeyboardEvent) {
  const el = (e.target as HTMLElement).closest("input, textarea, select, [contenteditable=true]");
  return !!el && !(el instanceof HTMLInputElement && ["range", "color", "checkbox", "radio", "file"].includes(el.type));
}
// The key by its place on the keyboard when the layout gives another letter (Bangla, Arabic...)
const signs: Record<string, string> = { BracketLeft: "[", BracketRight: "]", Equal: "=", Minus: "-", Comma: ",", Period: "." };
export function keyOf(e: KeyboardEvent) {
  if (e.key.length !== 1) return e.key;
  if (e.key.charCodeAt(0) < 128) return e.key.toLowerCase();
  return /^(Key|Digit)(.)$/.exec(e.code)?.[2].toLowerCase() ?? signs[e.code] ?? e.key;
}

// Single keys on Home (letters, and digits from the top row or the number pad), only while `on`.
export function useKeys(on: boolean, press: (key: string) => boolean) {
  const run = useRef(press);
  useEffect(() => { run.current = press; });
  useEffect(() => {
    if (!on) return;
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (typing(e)) return;
      if (run.current(keyOf(e))) e.preventDefault();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [on]);
}
