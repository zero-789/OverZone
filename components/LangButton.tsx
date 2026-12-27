"use client";

import { useEffect, useRef, useState } from "react";
import { lang, t } from "@/lib/i18n";
import { LANGS, type Lang } from "@/lib/langs";
import Icon from "./Icons";

// Every language in its own name, so people find theirs in a page they can't read. Laptop and iPad: a list under the button. Phone: a low sheet with big buttons at the bottom, near the thumb.
// proxy.ts remembers the choice; the whole page loads again, and an unsaved drawing still gets the browser's warning first
export default function LangButton() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), list = useRef<HTMLUListElement>(null);
  const now = lang();
  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>("[aria-current]")?.focus();
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const keys = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); setOpen(false); button.current?.focus(); return; }
      const all = [...(list.current?.querySelectorAll("button") ?? [])], at = all.indexOf(document.activeElement as HTMLButtonElement);
      const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: -1 }[e.key];
      if (to === undefined) return;
      e.preventDefault(); e.stopPropagation();
      all.at(to % all.length)?.focus();
    };
    window.addEventListener("pointerdown", away, true); window.addEventListener("focusin", away); window.addEventListener("keydown", keys, true);
    return () => { window.removeEventListener("pointerdown", away, true); window.removeEventListener("focusin", away); window.removeEventListener("keydown", keys, true); };
  }, [open]);

  const pick = (to: Lang) => {
    setOpen(false);
    if (to === now) return button.current?.focus();
    const url = new URL(location.href);
    url.searchParams.set("lang", to);
    location.assign(url);
  };
  // the same language in the words of this page: "Español" with "Spanish" next to it
  const here = open ? new Intl.DisplayNames(now, { type: "language" }) : null;
  return (
    <div ref={box} className="relative">
      <button ref={button} onClick={() => setOpen(!open)} aria-expanded={open} aria-label={`${t.nav.language}: ${LANGS[now].name}`}
        className={`flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-sm transition-colors hover:text-accent ${open ? "text-accent" : "text-muted"}`}>
        <Icon name="globe" className="size-5 shrink-0" />
        <span className="max-sm:hidden">{LANGS[now].name}</span>
      </button>
      {here && <>
        <div aria-hidden onClick={() => setOpen(false)} className="lang-dim fixed inset-0 z-40 bg-bg/70 sm:hidden" />
        <div className="float lang-in fixed inset-x-0 bottom-0 z-50 max-h-[80dvh] overflow-y-auto rounded-t-2xl p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:absolute sm:inset-x-auto sm:end-0 sm:top-full sm:bottom-auto sm:mt-2 sm:max-h-[calc(100dvh-5rem)] sm:w-72 sm:rounded-xl sm:p-2 sm:short:w-120">
          <div className="mb-2 flex items-center justify-between sm:hidden">
            <p className="display ps-1 text-2xl">{t.nav.language}</p>
            <button onClick={() => { setOpen(false); button.current?.focus(); }} aria-label={t.map.close} className="grid size-12 place-items-center rounded-lg text-muted"><Icon name="close" className="size-6" /></button>
          </div>
          <ul ref={list} aria-label={t.nav.language} className="grid auto-rows-[60px] grid-cols-2 gap-2 sm:auto-rows-[48px] sm:short:auto-rows-[44px] sm:grid-cols-1 sm:gap-0.5 sm:short:grid-cols-2">
            {(Object.keys(LANGS) as Lang[]).map((id) => (
              <li key={id} className={id === now ? "max-sm:order-first max-sm:col-span-2" : ""}>
                <button onClick={() => pick(id)} aria-current={id === now || undefined}
                  className={`flex size-full items-center gap-x-3 rounded-lg px-3 text-start transition-colors ${id === now ? "bg-accent font-bold text-bg" : "hover:bg-line/60 focus-visible:bg-line/60 max-sm:flex-col max-sm:items-start max-sm:justify-center max-sm:border max-sm:border-line max-sm:bg-bg max-sm:active:bg-line"}`}>
                  <span lang={id} className="text-lg leading-tight sm:flex-1 max-sm:text-[18px]">{LANGS[id].name}</span>
                  {id === now ? <Icon name="check" className="ms-auto size-5 shrink-0" /> : <span className="text-sm text-muted max-sm:text-[14px]">{here.of(id)}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </>}
    </div>
  );
}
