"use client";

import { type ReactNode, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import Icon from "./Icons";

export const menuItem = "flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left font-bold transition-colors hover:bg-line hover:text-accent disabled:opacity-40";

// The things you need now and then, behind one button. A click anywhere closes it
export default function StatsMenu({ children, className = "" }: { children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false), button = useRef<HTMLButtonElement>(null);
  return (
    <div className={`relative ${className}`} onKeyDown={(e) => { if (open && e.key === "Escape") { e.stopPropagation(); setOpen(false); button.current?.focus(); } }}>
      <button ref={button} aria-expanded={open} aria-label={t.stats.moreMenu} title={t.stats.moreMenu} onClick={() => setOpen(!open)} className={`grid size-11 place-items-center rounded-lg border transition-colors hover:border-accent ${open ? "border-accent text-accent" : "border-edge"}`}><Icon name="dots" className="size-6" /></button>
      {open && <>
        <div aria-hidden className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
        <div className="view-in absolute right-0 top-full z-40 mt-2 w-56 rounded-xl border border-edge bg-panel p-1.5 shadow-2xl shadow-black/60" onClick={() => setOpen(false)}>{children}</div>
      </>}
    </div>
  );
}
