"use client";

import { useEffect, useRef } from "react";
import { t } from "@/lib/i18n";
import Icon from "./Icons";

// A window in front of everything. The browser keeps the focus inside, closes it with Esc and gives the focus back.
// sheet: on a phone it comes up from the bottom edge, near the thumb. On touch screens a window never fills the screen: the page stays visible around it
export default function Dialog({ title, onClose, children, sheet, wide }: { title: string; onClose: () => void; children: React.ReactNode; sheet?: boolean; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!ref.current!.open) ref.current!.showModal();
    ref.current!.querySelector<HTMLElement>("[data-focus]")?.focus(); // else the browser picks the close button
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }}
      onKeyDown={(e) => e.stopPropagation()} // the board's keys stay quiet
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className={`float m-auto max-h-[var(--tall)] [--tall:calc(100dvh-1.5rem)] pointer-coarse:[--tall:min(74dvh,46rem)] pointer-coarse:short:[--tall:calc(100dvh-1.5rem)] ${wide ? "w-[min(66rem,calc(100vw-1.5rem))] pointer-coarse:max-lg:max-w-[40rem] pointer-coarse:lg:max-w-[58rem]" : "w-[min(34rem,calc(100vw-1.5rem))]"} overflow-hidden rounded-xl text-text backdrop:bg-black/60 ${sheet ? "max-sm:mb-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none" : ""}`}>
      <div className="flex max-h-[calc(var(--tall)-0.25rem)] flex-col">
        <div className="float-head flex shrink-0 items-center gap-2 py-1 ps-4 pe-1">
          <h2 className="display flex-1 text-2xl leading-none">{title}</h2>
          <button onClick={onClose} aria-label={t.map.close} className="glow grid size-11 place-items-center rounded-lg text-muted hover:text-text"><Icon name="close" className="size-5" /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">{children}</div>
      </div>
    </dialog>
  );
}
