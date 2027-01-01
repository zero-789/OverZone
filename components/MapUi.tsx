"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { readLocal, writeLocal } from "@/lib/store";
import Icon, { IconName } from "./Icons";

type Pos = { x: number; y: number };
const clampN = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// The window steps aside while `now` is true (a replay runs, or a tool is in hand on a phone) and comes back after it.
// Its button still opens it meanwhile, without changing what is remembered. again() = step aside once more
export function useAside(open: boolean, setOpen: (b: boolean) => void, now: boolean) {
  const [peek, setPeek] = useState(false);
  if (!now && peek) setPeek(false);
  const flip = () => {
    if (now && open) return setPeek(!peek);
    setOpen(!open);
    setPeek(now);
  };
  return { shown: open && (!now || peek), flip, again: () => setPeek(false) };
}

// A bar on the map that can be dragged out of the way, by its grip or any empty part. It never leaves the map
export function FloatBar({ saveKey, className, children }: { saveKey: string; className: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), pos = useRef<Pos>({ x: 0, y: 0 }), from = useRef<{ px: number; py: number } & Pos | null>(null);
  const place = (x: number, y: number) => {
    const el = ref.current, box = el?.parentElement;
    if (!el || !box) return;
    const r = el.getBoundingClientRect(), b = box.getBoundingClientRect(), left = r.left - pos.current.x, top = r.top - pos.current.y; // where it stands by itself
    pos.current = { x: Math.round(clampN(x, b.left + 8 - left, b.right - 8 - r.width - left)), y: Math.round(clampN(y, b.top + 8 - top, b.bottom - 8 - r.height - top)) };
    el.style.transform = `translate3d(${pos.current.x}px,${pos.current.y}px,0)`;
  };
  useLayoutEffect(() => {
    const want = readLocal<Pos>(saveKey, { x: 0, y: 0 });
    place(want.x, want.y);
    const ro = new ResizeObserver(() => { if (!from.current) place(pos.current.x, pos.current.y); });
    ro.observe(ref.current!.parentElement!);
    return () => ro.disconnect();
  }, [saveKey]);
  const drop = () => { if (from.current) writeLocal(saveKey, pos.current); from.current = null; };
  return (
    <div ref={ref} data-replay className={`cursor-grab touch-none active:cursor-grabbing ${className}`}
      onPointerDown={(e) => {
        if (e.button || (e.target as HTMLElement).closest("button, input")) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { px: e.clientX, py: e.clientY, ...pos.current };
      }}
      onPointerMove={(e) => { const d = from.current; if (d) place(d.x + e.clientX - d.px, d.y + e.clientY - d.py); }}
      onPointerUp={drop} onPointerCancel={drop}>
      <span data-grip aria-hidden className="grid h-11 w-6 shrink-0 place-items-center"><span className="h-6 w-1.5 rounded-full bg-edge" /></span>
      {children}
    </div>
  );
}

// One floating window for Maps and Map Feed: drag the header, foldKey folds it, position saved on this device.
// The transform is written to the DOM directly, so dragging never re-renders and a remount restores the saved spot.
// side = the edge it is pinned to (folding keeps that edge still).
export function FloatWin({ saveKey, side = "right", start, dock, title, actions, open, onToggle, foldKey, foldLabel, openLabel,
  tabs, tab, onTab, children, className = "", bottom = 12 }: {
  saveKey: string; side?: "left" | "right"; start?: Pos; dock?: Pos; // dock: it stands here instead of where it was left, and moves along
  title: React.ReactNode; actions?: React.ReactNode;
  open: boolean; onToggle: () => void; foldKey: string; foldLabel: string; openLabel: string;
  tabs: { id: string; label: string }[]; tab: string; onTab: (id: string) => void;
  children: React.ReactNode; className?: string; bottom?: number; // bottom = room kept free under it
}) {
  const ref = useRef<HTMLDivElement>(null);
  const pos = useRef<Pos>({ x: 0, y: 0 }); // where it is now
  const want = useRef<Pos>({ x: 0, y: 0 }); // where the user put it: a small screen can push it away for a while, never for good
  const from = useRef<{ px: number; py: number; x: number; y: number } | null>(null);

  const place = (x: number, y: number) => {
    const el = ref.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    const room = Math.max(0, box.clientWidth - el.offsetWidth);
    const head = el.querySelector<HTMLElement>("[data-head]")?.offsetHeight ?? 44;
    const nx = Math.round(side === "right" ? clampN(x, -room, 0) : clampN(x, 0, room));
    let ny = Math.round(clampN(y, 0, Math.max(0, box.clientHeight - head)));
    // the Strategy button stays free: a window dragged there goes under it, not behind it
    const keep = box.querySelector<HTMLElement>(":scope > [data-keep] > button");
    if (keep) {
      const [k, b] = [keep.getBoundingClientRect(), box.getBoundingClientRect()];
      const left = side === "right" ? box.clientWidth - el.offsetWidth + nx : nx;
      if (left < k.right - b.left + 8 && ny < k.bottom - b.top + 8) ny = Math.round(k.bottom - b.top + 8);
    }
    // the end of the window is always on screen, above the bars it would lie on
    const at = box.getBoundingClientRect(), x0 = at.left + (side === "right" ? box.clientWidth - el.offsetWidth + nx : nx);
    let under = bottom;
    for (const bar of box.querySelectorAll("[data-bars]")) {
      const r = bar.getBoundingClientRect();
      if (r.height && r.left < x0 + el.offsetWidth && r.right > x0) under = Math.max(under, at.bottom - r.top + 8);
    }
    el.style.maxHeight = `${Math.max(Math.min(168, box.clientHeight - ny - 12), box.clientHeight - ny - under)}px`;
    pos.current = { x: nx, y: ny };
    el.style.transform = `translate3d(${nx}px,${ny}px,0)`;
  };

  // place before paint, then keep it inside whenever the window or the screen changes size
  useLayoutEffect(() => {
    const el = ref.current!;
    const p = dock ?? readLocal<Pos | null>(saveKey, null) ?? start ?? { x: side === "right" ? -12 : 12, y: 12 };
    want.current = p;
    place(p.x, p.y);
    let raf = 0; // a frame later: the bars have moved to their new place by then
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (!from.current) place(want.current.x, want.current.y); }); });
    ro.observe(el);
    if (el.parentElement) ro.observe(el.parentElement);
    const keep = el.parentElement?.querySelector(":scope > [data-keep] > button"); // gets wider with a long name
    if (keep) ro.observe(keep);
    el.parentElement?.querySelectorAll("[data-bars]").forEach((x) => ro.observe(x));
    return () => { ro.disconnect(); cancelAnimationFrame(raf); };
  }, [saveKey, dock?.x, dock?.y]); // eslint-disable-line react-hooks/exhaustive-deps -- place only reads refs and side

  const grab = (e: React.PointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("a, button, select, input, label")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    from.current = { px: e.clientX, py: e.clientY, ...pos.current };
    ref.current!.dataset.drag = "";
  };
  const drag = (e: React.PointerEvent) => {
    const d = from.current;
    if (d) place(d.x + e.clientX - d.px, d.y + e.clientY - d.py);
  };
  const drop = () => {
    if (!from.current) return;
    const moved = pos.current.x !== from.current.x || pos.current.y !== from.current.y;
    from.current = null;
    delete ref.current!.dataset.drag;
    if (!moved) return;
    want.current = pos.current;
    if (!dock) writeLocal(saveKey, want.current);
  };

  const grip = { onPointerDown: grab, onPointerMove: drag, onPointerUp: drop, onPointerCancel: drop };

  return (
    <div ref={ref} data-win
      className={`group absolute top-0 z-20 flex max-w-[calc(100%-1.5rem)] flex-col will-change-transform ${side === "right" ? "right-0" : "left-0"} ${open ? "w-[18.5rem]" : "w-max"} ${className}`}>
      {/* picked up: the border lights up while you drag */}
      <aside className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl float transition-[border-color] duration-150 group-data-drag:border-accent">
        <div data-head {...grip}
          className="float-head flex h-12 max-sm:h-10 pointer-coarse:h-12 shrink-0 cursor-grab touch-none items-center gap-1 ps-1 pe-1 active:cursor-grabbing">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">{title}</div>
          {actions}
          <button onClick={onToggle} aria-expanded={open} aria-label={open ? foldLabel : openLabel}
            data-tip={`${open ? foldLabel : openLabel}${foldKey ? ` (${foldKey})` : ""}`}
            className="glow flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2 text-muted hover:text-text">
            {foldKey && <Kbd quiet>{foldKey}</Kbd>}
            <Icon name="panel" className="size-4" />
          </button>
        </div>
        {open && (
          <>
            <div role="tablist" className="flex shrink-0 border-y border-line">
              {tabs.map((x) => (
                <button key={x.id} role="tab" aria-selected={tab === x.id} onClick={() => onTab(x.id)}
                  className={`display flex-auto whitespace-nowrap px-1 py-2 text-base [html:is([lang=ar],[lang=ja])_&]:text-[0.8125rem] transition-colors duration-150 ${
                    tab === x.id ? "bg-accent text-bg" : "text-muted hover:bg-line hover:text-text"
                  }`}>
                  {x.label}
                </button>
              ))}
            </div>
            {/* scrolls by wheel / touch with the bar hidden, so the content gets the full width */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {children}
            </div>
            {/* the bottom edge: you can see where the window ends, and drag it here too */}
            <div {...grip} aria-hidden="true" className="grid h-4 shrink-0 cursor-grab touch-none place-items-center border-t border-edge bg-[#1f2a40] active:cursor-grabbing">
              <span className="h-1 w-10 rounded-full bg-edge" />
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

// The names of the buttons, for the root of a page: a mouse shows them by pointing, a finger for a moment after the tap
// (there without the key, and only on buttons that are a picture)
export function useTips(root: React.RefObject<HTMLElement | null>) {
  const [ui, setUi] = useState<UiTip | null>(null), timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const at = (e: React.MouseEvent, touch: boolean) => {
    clearTimeout(timer.current);
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-tip]");
    if (!el || (touch && el.innerText.trim())) return setUi(null);
    const r = el.getBoundingClientRect(), box = root.current!.getBoundingClientRect();
    setUi({ text: touch ? el.dataset.tip!.replace(/ \([^()]*\)$/, "") : el.dataset.tip!, x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height, rw: box.width, rh: box.height });
    if (touch) timer.current = window.setTimeout(() => setUi(null), 1400);
  };
  return { ui, tips: {
    onMouseOver: (e: React.MouseEvent) => { if (matchMedia("(hover: hover)").matches) at(e, false); },
    onClickCapture: (e: React.MouseEvent) => { if ((e.nativeEvent as PointerEvent).pointerType === "touch") at(e, true); },
    onMouseLeave: () => { if (matchMedia("(hover: hover)").matches) setUi(null); },
  } };
}

// The tip itself. Wraps instead of running off the edge.
export type UiTip = { text: string; x: number; y: number; w: number; h: number; rw: number; rh: number };
export function TipBox({ ui }: { ui: UiTip }) {
  const toRight = ui.x < 200;
  const below = ui.y + ui.h + 40 <= ui.rh;
  return (
    <div className="pointer-events-none absolute z-40 w-max rounded-md border border-edge bg-black/90 px-2 py-1 text-xs font-bold text-text shadow-xl"
      style={{
        left: toRight ? ui.x + ui.w + 8 : undefined,
        right: toRight ? undefined : ui.rw - ui.x + 8,
        top: below ? ui.y + ui.h + 6 : undefined,
        bottom: below ? undefined : ui.rh - ui.y + 6,
        maxWidth: Math.min(288, toRight ? ui.rw - ui.x - ui.w - 16 : ui.x - 16),
      }}>
      {ui.text}
    </div>
  );
}

// an iPhone has no full screen for a page: no dead button there
export const canFull = () => typeof document !== "undefined" && document.fullscreenEnabled;

// quiet = not on a phone or tablet, where nobody presses it
export const Kbd = ({ children, quiet }: { children: React.ReactNode; quiet?: boolean }) => (
  <kbd className={`${quiet ? "pointer-coarse:hidden " : ""}rounded border border-line bg-bg px-1.5 py-0.5 text-xs font-bold text-muted`}>{children}</kbd>
);

export function IconBtn({ icon, label, active = false, disabled = false, onClick, size = "size-9" }: {
  icon: IconName; label: string; active?: boolean; disabled?: boolean; onClick: () => void; size?: string;
}) {
  return (
    <button onClick={onClick} disabled={disabled} data-tip={label} aria-label={label} aria-pressed={active}
      className={`glow grid ${size} shrink-0 place-items-center rounded-lg disabled:opacity-30 ${
        active ? "bg-accent text-bg" : "text-muted hover:text-text"
      }`}>
      <Icon name={icon} className="size-5" />
    </button>
  );
}

// A dropdown block: click the title to fold or open it
export function Section({ title, children, start = true }: { title: string; children: React.ReactNode; start?: boolean }) {
  const [open, setOpen] = useState(start);
  return (
    <section className="border-b border-line/70 py-1 last:border-b-0">
      <button onClick={() => setOpen(!open)} aria-expanded={open}
        className="glow flex w-full items-center justify-between rounded-md display px-1 py-2 text-lg leading-none text-text">
        {title}
        <Icon name="chevron" className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="px-1 pb-3 pt-1">{children}</div>}
    </section>
  );
}

export function SwitchRow({ label, note, on, toggle, kbd }: { label: string; note?: string; on: boolean; toggle: () => void; kbd?: string }) {
  return (
    <button role="switch" aria-checked={on} onClick={toggle}
      className="glow flex w-full items-center gap-3 rounded-md px-1.5 py-1.5 pointer-coarse:py-2.5 text-start text-sm font-bold">
      <span className="flex-1">{label}{note && <span className="block text-xs font-normal text-muted">{note}</span>}</span>
      {kbd && <Kbd quiet>{kbd}</Kbd>}
      <span className={`relative h-5 w-9 rounded-full transition-colors ${on ? "bg-accent" : "bg-line"}`}>
        <span className={`absolute top-0.5 size-4 rounded-full bg-white transition-all ${on ? "start-[1.125rem]" : "start-0.5"}`} />
      </span>
    </button>
  );
}

// Typing a label on the map: the words as they will look, on a quiet dark plate
export const textBoxClass =
  "absolute z-30 min-w-40 max-w-[calc(100%-1rem)] rounded-lg bg-bg/75 px-2.5 py-1 font-[Arial] font-bold leading-tight shadow-xl caret-accent [field-sizing:content] outline-none! placeholder:font-normal placeholder:text-white/45";

export const chip = (on: boolean) =>
  `glow rounded-md px-2 py-1 text-xs font-bold ${on ? "bg-accent text-bg" : "text-muted hover:text-text"}`;

// A number box next to the S/M/L chips
export function NumBox({ value, min, max, onChange, label }: {
  value: number; min: number; max: number; onChange: (n: number) => void; label: string;
}) {
  return (
    <input type="number" inputMode="numeric" min={min} max={max} value={value} aria-label={label} data-tip={label}
      onChange={(e) => {
        const n = Number(e.target.value);
        if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, Math.round(n))));
      }}
      className="w-14 rounded-md border border-line bg-bg px-1.5 py-1 text-center text-xs font-bold text-text outline-none focus:border-accent" />
  );
}