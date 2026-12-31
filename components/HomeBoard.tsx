"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Layer, Stage } from "react-konva";
import { nearest, sameSpot, tipsOf } from "@/lib/board";
import { t } from "@/lib/i18n";
import { actions, findKey, keyText } from "@/lib/keymap";
import { useMoving } from "@/lib/motion";
import { useKeys } from "@/lib/useKeys";
import { DrawingShapes, Item, Tool, partOf, useDrawing } from "./Drawing";
import { IconBtn, Kbd } from "./MapUi";
import { toolLabel, toolList } from "./ToolDock";

// The real tools of the Maps page (same shapes, keys and dock) on the Pochinki picture. Nothing is saved.
// The drawing space is the picture in metres, so every distance is true.
const keyFor = (id: string) => keyText(actions.find((a) => a.id === id)?.key ?? "");
const W = 2040, H = 1000;
const tools = ["pen", "highlight", "line", "arrow", "rect", "circle", "rings", "cone", "flight", "erase"];
const none = () => null;
// each tool draws in its own colour here. The small sample in the list shows what it makes (56 x 20)
const looks: Record<string, { color: string; d: string; width?: number; dash?: string; fill?: number }> = {
  pen: { color: "#e3e418", d: "M2 15C9 2 14 3 18 10s9 8 14 0 12-8 22-3" },
  highlight: { color: "#f472b6", d: "M5 11C20 7 36 13 51 9", width: 9 },
  line: { color: "#ef4444", d: "M3 16 53 4" },
  arrow: { color: "#fb923c", d: "M3 15 52 5M43 2l9 3-6 7" },
  rect: { color: "#22d3ee", d: "M8 3h40v14H8Z", fill: 0.25 },
  circle: { color: "#c084fc", d: "M28 2a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z", fill: 0.25 },
  rings: { color: "#ffffff", d: "M28 1a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM28 5.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z" },
  cone: { color: "#22c55e", d: "M4 10 50 2v16Z", fill: 0.3 },
  flight: { color: "#3b82f6", d: "M2 13 54 7", dash: "7 4" },
  erase: { color: "#94a0b6", d: "M3 10h15M38 10h15" },
};

// the example plan in the order of the list, traced at 1500 px wide
const at = (s: string) => s.split(/[ ,]/).map((v) => Math.round(Number(v) * 1.36));
const item = (id: string, type: Item["type"], color: string, points: number[]): Item =>
  ({ id, map: "home", type, color, points, width: 4, size: 22, step_m: 100, angle: 60, fill: true, fillAlpha: 0.25, fillColor: "", rot: 0, area: [W, H] });
const plan = [
  item("p1", "pen", "#e3e418", at("0,600 30,585 55,535 72,500 68,465 62,440 48,400 45,370 55,335 70,310 88,295 105,290 150,293 190,300 225,310 255,322 280,315 300,300 314,276 325,255 340,240 360,232 400,227 440,225 465,226 480,232 498,250 510,268 520,290 522,310 519,325 520,335 535,355 560,372 590,384 620,392 670,415")),
  item("p4", "line", "#ef4444", at("1240,690 1010,440")),
  item("p2", "rings", "#ffffff", at("740,420")),
  item("p3", "cone", "#22c55e", at("1270,265 985,345")),
  item("p5", "flight", "#3b82f6", at("360,75 1080,135")),
];

// side = where the list of tools with their keys goes, beside the map
export default function HomeBoard({ side }: { side: HTMLElement | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [seen, setSeen] = useState(false);
  const [shown, setShown] = useState(0); // the plan draws itself: 2.5 = two items and half of the third
  const [touched, setTouched] = useState(false);
  const [cleared, setCleared] = useState(false); // the visitor deleted everything and has not started again
  const [hist, setHist] = useState<{ past: Item[][]; now: Item[]; next: Item[][] }>({ past: [], now: plan, next: [] });
  const moving = useMoving();
  const draw = useDrawing({
    map: "home", area: [W, H], anchor: none, anchorKey: 0, items: hist.now, startTool: "pen",
    apply: (fn) => setHist((h) => ({ past: [...h.past, h.now], now: fn(h.now), next: [] })),
    undo: () => setHist((h) => (h.past.length ? { past: h.past.slice(0, -1), now: h.past.at(-1)!, next: [h.now, ...h.next] } : h)),
    redo: () => setHist((h) => (h.next.length ? { past: [...h.past, h.now], now: h.next[0], next: h.next.slice(1) } : h)),
    canUndo: hist.past.length > 0, canRedo: hist.next.length > 0,
  });
  const playing = !touched && moving && shown < plan.length;

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.4 });
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    io.observe(box.current!);
    ro.observe(box.current!);
    return () => { io.disconnect(); ro.disconnect(); };
  }, []);
  useEffect(() => {
    if (!playing || !seen) return;
    let last = 0;
    let raf = requestAnimationFrame(function step(now) {
      const dt = last ? Math.min(now - last, 60) : 0;
      last = now;
      setShown((s) => Math.min(plan.length, s + dt / (s < 1 ? 1500 : 800)));
      raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [playing, seen]);
  // the finished example rests, then draws itself again until the visitor takes over
  const done = shown >= plan.length;
  useEffect(() => {
    if (!done || touched || !moving || !seen) return;
    const id = setTimeout(() => setShown(0), 5000);
    return () => clearTimeout(id);
  }, [done, touched, moving, seen]);
  // after delete the example comes back by itself, unless a new drawing starts first
  useEffect(() => {
    if (!cleared || !moving || !seen) return;
    const id = setTimeout(() => {
      setCleared(false);
      setTouched(false);
      setShown(0);
      setHist({ past: [], now: plan, next: [] });
    }, 4000);
    return () => clearTimeout(id);
  }, [cleared, moving, seen]);

  // the example goes away as soon as the visitor picks a tool or draws, so they start on a blank map
  const begin = () => {
    setCleared(false);
    if (touched) return;
    setTouched(true);
    setHist({ past: [], now: [], next: [] });
  };
  const pick = (id: string) => { begin(); draw.setTool(id as Tool); draw.setColor(looks[id].color); };
  const active = playing && shown ? plan[Math.ceil(shown) - 1].type : draw.tool;
  // the line under a tool fills while the example uses it, and stays for the tool in hand
  const filled = (id: string) => {
    const n = plan.findIndex((i) => i.type === id);
    if (touched || n < 0) return active === id ? 1 : 0;
    return playing ? Math.min(1, Math.max(0, shown - n)) : 1;
  };
  useKeys(seen, (k) => {
    if (!tools.includes(findKey({}, "maps", k) ?? "")) return false;
    pick(findKey({}, "maps", k)!);
    return true;
  });

  // the picture covers the frame, the drawing does the same
  const scale = Math.max(size.w / W, size.h / H) || 1;
  const x = (size.w - W * scale) / 2, y = (size.h - H * scale) / 2;
  const point = (e: React.PointerEvent) => {
    const b = box.current!.getBoundingClientRect();
    return { x: (e.clientX - b.left - x) / scale, y: (e.clientY - b.top - y) / scale };
  };
  const reach = 10 / scale;
  // line ends stick to each other, as on Maps
  const join = (p: { x: number; y: number }, pointer: string) => {
    if (draw.tool !== "line" && draw.tool !== "arrow") return p;
    const from = draw.draft && { x: draw.draft.points[0], y: draw.draft.points[1] };
    const spots = hist.now.flatMap(tipsOf).filter((q) => !from || !sameSpot(q, from));
    return nearest(spots, p, (pointer === "mouse" ? 14 : 26) / scale) ?? p;
  };
  const down = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button) return;
    begin();
    const p = point(e);
    if (draw.tool === "erase") return draw.erase(p, reach, 1);
    if (draw.tool === "rings") return draw.addRings(p);
    if (draw.armed) return void draw.commitArmed(join(p, e.pointerType));
    e.currentTarget.setPointerCapture(e.pointerId);
    draw.start(join(p, e.pointerType));
  };
  const move = (e: React.PointerEvent) => {
    if (draw.drawing) draw.move(join(point(e), e.pointerType));
    else if (draw.tool === "erase" && e.pointerType === "mouse") draw.probe(point(e), reach, 1);
  };

  const items = useMemo(() => {
    if (!playing) return draw.items;
    const full = Math.floor(shown);
    return [...plan.slice(0, full), ...(shown > full ? [partOf(plan[full], shown - full)] : [])];
  }, [playing, shown, draw.items]);

  return (
    <>
      {side && createPortal(
        <ul>
          {toolList.filter((x) => tools.includes(x.id)).map(({ id }) => (
            <li key={id} className="relative border-b border-line">
              <button aria-pressed={active === id} onClick={() => pick(id)}
                className={`tool-row display flex h-9 [@media(max-height:700px)]:h-8 w-full items-center gap-3 text-start text-2xl leading-none transition-colors duration-150 hover:bg-panel ${active === id ? "bg-panel text-accent" : "text-text"}`}>
                <span className="w-7 shrink-0 text-center font-sans text-base"><Kbd>{keyFor(id)}</Kbd></span> {toolLabel(id)}
                <svg viewBox="0 0 56 20" aria-hidden className="tool-stroke ms-auto me-1 h-5 w-14 shrink-0" fill={looks[id].color} fillOpacity={looks[id].fill ?? 0}
                  stroke={looks[id].color} strokeWidth={looks[id].width ?? 2} strokeOpacity={looks[id].width ? 0.6 : 1} strokeDasharray={looks[id].dash} strokeLinecap="round" strokeLinejoin="round">
                  <path d={looks[id].d} />
                </svg>
              </button>
              <span className="pointer-events-none absolute inset-x-0 -bottom-px h-0.5 origin-left" style={{ background: looks[id].color, transform: `scaleX(${filled(id)})`, transition: playing ? undefined : "transform 0.25s ease-out" }} />
            </li>
          ))}
        </ul>, side)}
      <div ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={() => { if (!draw.armed) draw.finish(); }} onPointerCancel={draw.cancel} onPointerLeave={draw.unhover}
        className="absolute inset-0 cursor-crosshair touch-pan-y select-none [&_canvas]:touch-pan-y!">
        {size.w > 0 && (
          <Stage width={size.w} height={size.h} x={x} y={y} scaleX={scale} scaleY={scale} listening={false} aria-hidden>
            <Layer><DrawingShapes items={items} unit={1} scale={scale} selected={draw.selected} hot={draw.tool === "erase" ? draw.hot : null} /></Layer>
          </Stage>
        )}
      </div>
      <div className="pointer-events-none absolute inset-x-2 bottom-3 flex flex-col items-center gap-2">
        <p className="float rounded-lg px-3 py-1.5 text-sm">{(t.home.hints as Record<string, string>)[draw.tool] ?? (t.draw.hints as Record<string, string>)[draw.tool]}</p>
        <div role="toolbar" aria-label={t.home.toolsTitle} className="pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto float rounded-2xl p-1.5 [scrollbar-width:none]">
          {toolList.filter((x) => tools.includes(x.id)).map(({ id, icon }) => (
            <IconBtn key={id} icon={icon} active={active === id} onClick={() => pick(id)} label={`${toolLabel(id)} (${keyFor(id)})`} />
          ))}
          <span className="mx-1 h-6 w-px shrink-0 bg-line" />
          <IconBtn icon="undo" label={t.draw.undo} disabled={!draw.canUndo} onClick={() => { setCleared(false); draw.undo(); }} />
          <IconBtn icon="redo" label={t.draw.redo} disabled={!draw.canRedo} onClick={draw.redo} />
          <IconBtn icon="trash" label={t.draw.clear} disabled={!hist.now.length} onClick={() => { if (touched) draw.clear(); else begin(); setCleared(true); }} />
        </div>
      </div>
    </>
  );
}
