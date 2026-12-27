"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { t } from "@/lib/i18n";
import { Action, Changes, Page, Slot, actions, bound, comboOf, keyText, mouseNames, rebind } from "@/lib/keymap";
import { usePref } from "@/lib/prefs";
import { IconBtn } from "./MapUi";
import { toolLabel } from "./ToolDock";

type Keys = { changes: Changes; setChanges: (c: Changes) => void; open: boolean; setOpen: (b: boolean) => void };
const Ctx = createContext<Keys>({ changes: {}, setChanges: () => {}, open: false, setOpen: () => {} });
export const useKeymap = () => useContext(Ctx);

// One set of keys for everything on the page. Outside of it (Home) the default keys count.
export function KeymapProvider({ children }: { children: React.ReactNode }) {
  const [changes, setChanges] = usePref<Changes>("keys", {});
  const [open, setOpen] = useState(false);
  const value = useMemo(() => ({ changes, setChanges, open, setOpen }), [changes, setChanges, open]);
  return <Ctx value={value}>{children}</Ctx>;
}

// tip("Undo", "undo") = "Undo (Ctrl+Z)", with the key the user chose
export function useTip() {
  const { changes } = useKeymap();
  return (text: string, id: string) => {
    const a = actions.find((x) => x.id === id);
    const by = a ? keyText(bound(changes, a, "key") || bound(changes, a, "mouse")) : "";
    return by ? `${text} (${by})` : text;
  };
}
export function useKeyText(id: string) {
  const { changes } = useKeymap();
  return keyText(bound(changes, actions.find((x) => x.id === id)!, "key"));
}

const nameOf = (id: string) => (t.keys.names as Record<string, string>)[id] ?? toolLabel(id);
const groups = ["tools", "place", "edit", "view", "plan", "video"] as const;

// The Controls window: every action with its key and its mouse button. Click one, then press the new one.
export function KeysWindow({ page, children }: { page: Page; children?: React.ReactNode }) {
  const { changes, setChanges, open, setOpen } = useKeymap();
  const [ask, setAsk] = useState<{ id: string; slot: Slot } | null>(null);
  const [note, setNote] = useState("");
  const [moved, setMoved] = useState<string[]>([]); // the actions whose key just changed because of yours

  const put = (id: string, slot: Slot, value: string) => {
    const r = rebind(changes, id, slot, value);
    setChanges(r.next);
    setNote(r.lost.map((o) => (o.now ? t.keys.swapped : t.keys.taken)
      .replace("{key}", () => keyText(value)).replace("{name}", () => nameOf(o.id)).replace("{now}", () => keyText(o.now))).join(" "));
    setMoved(r.lost.map((o) => `${o.id}:${slot}`));
    setAsk(null);
  };
  useEffect(() => {
    if (!open || !ask) return;
    const stop = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };
    const key = (e: KeyboardEvent) => {
      stop(e);
      if (["Control", "Shift", "Alt", "Meta", "AltGraph", "CapsLock"].includes(e.key)) return; // wait for the real key
      if (e.key === "Escape") return setAsk(null);
      if (e.key === "Enter" || e.key === "Tab") return setNote(t.keys.reserved);
      if (ask.slot === "key") put(ask.id, "key", comboOf(e));
    };
    const mouse = (e: PointerEvent) => {
      if (e.button === 0) return ask.slot === "mouse" ? setAsk(null) : undefined; // a left click calls it off
      stop(e);
      if (ask.slot === "mouse" && mouseNames[e.button]) put(ask.id, "mouse", mouseNames[e.button]);
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("pointerdown", mouse, true);
    window.addEventListener("mouseup", stop, true); // Mouse 4 must not go back a page
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("pointerdown", mouse, true);
      window.removeEventListener("mouseup", stop, true);
    };
  });

  if (!open) return null;
  const close = () => { setAsk(null); setNote(""); setMoved([]); setOpen(false); };
  const cell = (a: Action, slot: Slot) => {
    const v = bound(changes, a, slot);
    const mine = ask?.id === a.id && ask.slot === slot;
    const hit = moved.includes(`${a.id}:${slot}`);
    return (
      <span className="flex items-center justify-end">
        {v && !mine && (
          <button onClick={() => put(a.id, slot, "")} aria-label={`${t.keys.remove}: ${nameOf(a.id)} ${keyText(v)}`}
            className="grid size-6 place-items-center rounded text-muted opacity-0 hover:text-text focus-visible:opacity-100 group-hover/row:opacity-100 max-sm:opacity-100">×</button>
        )}
        <button onClick={() => { setNote(""); setMoved([]); setAsk(mine ? null : { id: a.id, slot }); }} aria-label={`${nameOf(a.id)}: ${slot === "key" ? t.keys.key : t.keys.mouse} ${keyText(v) || t.keys.none}`}
          className={`glow min-h-8 min-w-16 whitespace-nowrap rounded border px-2 text-xs font-bold ${mine ? "border-accent bg-accent text-bg" : hit ? "border-accent bg-accent/15 text-accent" : v ? "border-edge bg-bg text-text" : "border-dashed border-line text-muted"}`}>
          {mine ? (slot === "key" ? t.keys.press : t.keys.click) : keyText(v) || (hit ? t.keys.choose : "–")}
        </button>
      </span>
    );
  };
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-black/60 p-3" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div role="dialog" aria-modal="true" aria-label={t.keys.title} className="float flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-xl">
        <div className="float-head flex shrink-0 items-center gap-2 py-1 ps-4 pe-1">
          <h2 className="display flex-1 text-2xl leading-none">{t.keys.title}</h2>
          <button onClick={() => { setChanges({}); setNote(""); setMoved([]); }} disabled={!Object.keys(changes).length}
            className="glow rounded-md px-3 py-2 text-xs font-bold text-muted hover:text-text disabled:opacity-40">{t.keys.reset}</button>
          <IconBtn icon="close" label={`${t.map.close} (Esc)`} onClick={close} />
        </div>
        <div className="border-b border-line px-4 py-2 text-sm">
          <p role="status" className={note ? "font-bold text-accent" : "text-muted"}>{note || t.keys.help}</p>
          {children}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 md:columns-2 md:gap-8">
          {groups.map((g) => {
            const list = actions.filter((a) => a.group === g && (!a.only || a.only === page));
            return list.length > 0 && (
              <section key={g} className="pt-3">
                <h3 className="display flex items-end text-lg leading-none">
                  <span className="flex-1">{t.keys.groups[g]}</span>
                  <span className="w-28 text-end font-sans text-xs font-normal text-muted">{t.keys.key}</span>
                  <span className="w-28 text-end font-sans text-xs font-normal text-muted">{t.keys.mouse}</span>
                </h3>
                {list.map((a) => (
                  <div key={a.id} className="group/row flex break-inside-avoid items-center border-b border-line/70 py-1 text-sm">
                    <span className="min-w-0 flex-1 leading-tight">{nameOf(a.id)}</span>
                    <span className="w-28">{cell(a, "key")}</span>
                    <span className="w-28">{cell(a, "mouse")}</span>
                  </div>
                ))}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
