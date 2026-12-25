"use client";

import { useId, useState } from "react";
import { fill } from "@/lib/stats";
import { t } from "@/lib/i18n";
import Icon from "./Icons";

// A small "i" that explains something in plain words. Hover shows it, a tap or Enter keeps it open, Escape closes it.
// The text opens under the nearest `relative` box, so it never runs off a phone
export default function Info({ about, text, right }: { about: string; text: string; right?: boolean }) {
  const id = useId(), [over, setOver] = useState(false), [kept, setKept] = useState(false), open = over || kept;
  return (
    <span className="inline-flex" onPointerEnter={(e) => { if (e.pointerType === "mouse") setOver(true); }} onPointerLeave={() => setOver(false)}
      onKeyDown={(e) => { if (e.key === "Escape" && open) { e.stopPropagation(); setOver(false); setKept(false); } }}>
      <button type="button" aria-label={fill(t.stats.explain, { name: about })} aria-expanded={open} aria-describedby={open ? id : undefined} onClick={() => setKept(!kept)} onBlur={() => setKept(false)}
        className={`relative grid size-6 place-items-center rounded-full transition-colors before:absolute before:-inset-2.5 hover:text-accent ${open ? "text-accent" : "text-muted"}`}><Icon name="info" className="size-5" /></button>
      {open && <span className={`absolute top-full z-30 w-[min(21rem,calc(100vw-2.5rem))] pt-2 ${right ? "right-0" : "left-0"}`}><span id={id} role="tooltip" className="view-in block whitespace-pre-line rounded-lg border border-edge bg-panel p-4 text-left text-base font-normal leading-snug tracking-normal text-text shadow-xl shadow-black/50">{text}</span></span>}
    </span>
  );
}
