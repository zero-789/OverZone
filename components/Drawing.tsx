"use client";

import { memo, useMemo, useState } from "react";
import { Arc, Arrow, Circle, Line, Path, Rect, Text, Wedge } from "react-konva";
import { usePref } from "@/lib/prefs";

const MAP = 1000;
type Point = { x: number; y: number };
export type Tool =
  | "move" | "select" | "pen" | "highlight" | "line" | "arrow" | "rect" | "circle"
  | "text" | "rings" | "cone" | "flight" | "laser" | "erase";
type Kind = Exclude<Tool, "move" | "select" | "erase" | "laser">;
export type Item = {
  id: string;
  map: string;
  ends?: (string | null)[]; // line/arrow ends that follow a player or team
  type: Kind;
  color: string;
  points: number[];
  width: number;
  size: number; // text size
  step_m: number; // ring spacing in metres
  angle: number; // sight cone angle in degrees
  text?: string;
  fill: boolean; // rect, circle, cone, rings: tint the inside
  fillAlpha: number; // 0..1
  fillColor: string; // "" = same as the outline
  rot: number; // degrees, rectangles and text
  area?: number[]; // [w, h] of the drawing space when it is not the 1000 map (the video); flight lines stop at its edges
  o?: number; g?: string; h?: boolean; // place in the stack, group, hidden in the replay: see lib/board.ts
  at?: number; // replay only, never saved: how far the plane has flown, 0..1
};
export type Rect4 = { x: number; y: number; w: number; h: number };

export const drawColors = [
  "#e3e418", "#ef4444", "#f97316", "#22c55e", "#14b8a6", "#3b82f6",
  "#a855f7", "#ec4899", "#ffffff", "#9ca3af", "#111111",
];
// Tools that are dragged out from a start point to an end point
const dragged: Tool[] = ["pen", "highlight", "line", "arrow", "rect", "circle", "cone", "flight"];
// ...and can also be made with two taps (tap the start, move, tap the end)
const twoTap: Tool[] = ["line", "arrow", "rect", "circle", "cone", "flight"];
export const ringSteps = [25, 50, 100, 200];
export const coneAngles = [30, 60, 90, 120];
export const fillAlphas = [0.12, 0.25, 0.5, 0.85];
const twoPoint: Kind[] = ["line", "arrow", "flight"]; // resized by dragging their two ends
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

export const bearingOf = (dx: number, dy: number) =>
  Math.round((((Math.atan2(dx, -dy) * 180) / Math.PI) + 360) % 360) % 360;
export const dirOf = (bearing: number) => dirs[Math.round(bearing / 45) % 8];

function rotP(p: Point, c: Point, deg: number): Point {
  const a = (-deg * Math.PI) / 180;
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * Math.cos(a) - dy * Math.sin(a), y: c.y + dx * Math.sin(a) + dy * Math.cos(a) };
}

function toSegment(p: Point, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const along = ((p.x - ax) * dx + (p.y - ay) * dy) / (dx * dx + dy * dy || 1);
  const k = Math.max(0, Math.min(1, along));
  return Math.hypot(p.x - ax - k * dx, p.y - ay - k * dy);
}

// The flight line, stretched from edge to edge of the map (or of area)
export function flightEnds(q: number[], area?: number[]) {
  const [W, H] = area ?? [MAP, MAP];
  const [x0, y0, x1, y1] = q;
  const dx = x1 - x0;
  const dy = y1 - y0;
  if (!dx && !dy) return [x0, y0, x1, y1];
  const ts: number[] = [];
  if (dx) ts.push((0 - x0) / dx, (W - x0) / dx);
  if (dy) ts.push((0 - y0) / dy, (H - y0) / dy);
  const ok = ts.filter((t) => {
    const x = x0 + dx * t;
    const y = y0 + dy * t;
    return x >= -0.01 && x <= W + 0.01 && y >= -0.01 && y <= H + 0.01;
  });
  const a = Math.min(...ok);
  const b = Math.max(...ok);
  return [x0 + dx * a, y0 + dy * a, x0 + dx * b, y0 + dy * b];
}

// Real width of a label (Konva draws in bold Arial); measured once per text, at 100 px
const widths = new Map<string, number>();
let pen: CanvasRenderingContext2D | null = null;
function textWidth(text: string) {
  let w = widths.get(text);
  if (w === undefined) {
    pen ??= document.createElement("canvas").getContext("2d")!;
    pen.font = "bold 100px Arial";
    widths.set(text, (w = pen.measureText(text).width / 100));
  }
  return w;
}
const textBox = (item: Item) => ({
  x: item.points[0], y: item.points[1],
  w: textWidth(item.text || " ") * item.size, h: item.size * 1.2,
});

// Box around a drawing before rotation (map units): selection frame and handles
export function boxOf(item: Item, unit: number): Rect4 {
  const [x0, y0, x1 = x0, y1 = y0] = item.points;
  const r = Math.hypot(x1 - x0, y1 - y0);
  switch (item.type) {
    case "text":
      return textBox(item);
    case "rings": {
      const R = 4 * item.step_m * unit;
      return { x: x0 - R, y: y0 - R, w: 2 * R, h: 2 * R };
    }
    case "circle":
    case "cone":
      return { x: x0 - r, y: y0 - r, w: 2 * r, h: 2 * r };
    default: {
      const pts = item.type === "flight" ? flightEnds(item.points, item.area) : item.points;
      const xs = pts.filter((_, k) => k % 2 === 0);
      const ys = pts.filter((_, k) => k % 2 === 1);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }
  }
}
const centreOf = (b: Rect4): Point => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

// Bounds on screen axes, rotation included (marquee selection, action bar)
export function aabbOf(item: Item, unit: number): Rect4 {
  const b = boxOf(item, unit);
  if (!item.rot || (item.type !== "rect" && item.type !== "text")) return b;
  const c = centreOf(b);
  const cs = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].map(([x, y]) =>
    rotP({ x, y }, c, -item.rot)
  );
  const x = Math.min(...cs.map((p) => p.x));
  const y = Math.min(...cs.map((p) => p.y));
  return { x, y, w: Math.max(...cs.map((p) => p.x)) - x, h: Math.max(...cs.map((p) => p.y)) - y };
}

// fillHit = also count the inside of shapes; edge = never count it, not even when filled
function touches(item: Item, p0: Point, reach: number, unit: number, fillHit = false, edge = false) {
  const q = item.points;
  const r = Math.hypot(q[2] - q[0], q[3] - q[1]);
  const fill = !edge && (fillHit || (item.fill && item.type !== "rings"));
  let p = p0;
  if (item.rot && (item.type === "rect" || item.type === "text")) p = rotP(p0, centreOf(boxOf(item, unit)), item.rot);
  const d = Math.hypot(p.x - q[0], p.y - q[1]);
  switch (item.type) {
    case "text": {
      const b = textBox(item);
      return p.x >= b.x - reach && p.x <= b.x + b.w + reach && p.y >= b.y - reach && p.y <= b.y + b.h + reach;
    }
    case "rings": {
      if (d < reach * 2) return true;
      if (fillHit) return d < 4 * item.step_m * unit + reach;
      return [1, 2, 3, 4].some((n) => Math.abs(d - n * item.step_m * unit) < reach);
    }
    case "circle":
      return fill ? d < r + reach : Math.abs(d - r) < reach;
    case "cone": {
      const a = Math.atan2(p.y - q[1], p.x - q[0]) - Math.atan2(q[3] - q[1], q[2] - q[0]);
      const diff = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      const inside = diff <= (item.angle / 2) * (Math.PI / 180) + 0.05;
      if (d < reach * 2) return true;
      if (fill) return inside && d < r + reach;
      return toSegment(p, q[0], q[1], q[2], q[3]) < reach || (inside && Math.abs(d - r) < reach);
    }
    case "rect": {
      const [a, b, c, e] = q;
      if (fill) {
        return p.x > Math.min(a, c) - reach && p.x < Math.max(a, c) + reach &&
          p.y > Math.min(b, e) - reach && p.y < Math.max(b, e) + reach;
      }
      return (
        toSegment(p, a, b, c, b) < reach || toSegment(p, c, b, c, e) < reach ||
        toSegment(p, c, e, a, e) < reach || toSegment(p, a, e, a, b) < reach
      );
    }
    case "flight": {
      const f = flightEnds(q, item.area);
      return toSegment(p, f[0], f[1], f[2], f[3]) < reach;
    }
    default:
      for (let i = 0; i + 3 < q.length; i += 2) {
        if (toSegment(p, q[i], q[i + 1], q[i + 2], q[i + 3]) < reach) return true;
      }
      return false;
  }
}

// Does a selection box catch this drawing? Lines count where they really run (a flight path crosses the
// whole map), and a box drawn inside a big shape does not catch that shape.
export function caught(item: Item, unit: number, b: Rect4) {
  if (["pen", "highlight", "line", "arrow", "flight"].includes(item.type)) {
    const q = item.type === "flight" ? flightEnds(item.points, item.area) : item.points;
    for (let i = 0; i + 3 < q.length; i += 2) {
      // the part of the segment inside the box, side by side
      let from = 0, to = 1;
      const dx = q[i + 2] - q[i], dy = q[i + 3] - q[i + 1];
      for (const [d, lo, hi] of [[dx, b.x - q[i], b.x + b.w - q[i]], [dy, b.y - q[i + 1], b.y + b.h - q[i + 1]]]) {
        if (!d) { if (lo > 0 || hi < 0) to = -1; continue; }
        from = Math.max(from, Math.min(lo / d, hi / d));
        to = Math.min(to, Math.max(lo / d, hi / d));
      }
      if (from <= to) return true;
    }
    return false;
  }
  const a = aabbOf(item, unit);
  const inside = b.x > a.x && b.y > a.y && b.x + b.w < a.x + a.w && b.y + b.h < a.y + a.h;
  return boxesTouch(a, b) && !inside;
}

// Item f (0..1) of the way through being drawn
export function partOf(i: Item, f: number): Item {
  if (f >= 1) return i;
  const [a, b, c, d] = i.points;
  if (i.type === "pen" || i.type === "highlight") return { ...i, points: i.points.slice(0, Math.max(4, Math.ceil((i.points.length / 2) * f) * 2)) };
  if (i.type === "rings") return { ...i, step_m: Math.max(5, Math.round(i.step_m * f)) };
  if (i.type === "text") return { ...i, text: i.text?.slice(0, Math.ceil(i.text.length * f)) };
  return { ...i, points: [a, b, a + (c - a) * f, b + (d - b) * f] };
}

export const boxesTouch = (a: Rect4, b: Rect4) =>
  a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;

// anchor() gives the map position of a player or team, so linked lines follow them
// area = [w, h] when the space is not the 1000 map (the video)
export function useDrawing({ map, area, anchor, anchorKey, items: stored, apply, undo, redo, canUndo, canRedo, startTool = "move", remember = false }: {
  map: string; area?: number[]; anchor: (id: string) => Point | null; anchorKey: unknown; items: Item[];
  apply: (fn: (items: Item[]) => Item[]) => void;
  undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean; startTool?: Tool;
  remember?: boolean; // keep the style (colour, width, fill...) for the next visit
}) {
  const [tool, setToolRaw] = useState<Tool>(startTool);
  const [color, setColor] = usePref("color", drawColors[0], remember);
  const [width, setWidth] = usePref("width", 4, remember);
  const [size, setSize] = usePref("textSize", 22, remember);
  const [ring, setRing] = usePref("ring", 100, remember);
  const [angle, setAngle] = usePref("angle", 60, remember);
  const [fill, setFill] = usePref("fill", true, remember);
  const [fillAlpha, setFillAlpha] = usePref("fillAlpha", 0.25, remember);
  const [fillColor, setFillColor] = usePref("fillColor", "", remember);
  const [eraseSize, setEraseSize] = usePref("eraseSize", 16, remember);
  const [erasePart, setErasePart] = usePref("erasePart", false, remember);
  const [draft, setDraft] = useState<Item | null>(null);
  // on its own layer, so a stroke in progress only redraws itself; stable while nothing is being drawn
  const draftItems = useMemo(() => (draft ? [draft] : []), [draft]);
  const [armed, setArmed] = useState(false); // first tap of a two-tap shape is down
  const [selected, setSelected] = useState<string[]>([]);
  const [hot, setHot] = useState<string | null>(null);

  const base = (type: Kind, points: number[]): Item => ({
    id: uid(), map, type, color, points, width, size, step_m: ring, angle, fill, fillAlpha, fillColor, rot: 0,
    ...(area ? { area } : {}),
  });
  // The item as it is right now: linked ends sit on their player or team
  const live = (i: Item): Item => {
    if (!i.ends) return i;
    const a = i.ends[0] ? anchor(i.ends[0]) : null;
    const b = i.ends[1] ? anchor(i.ends[1]) : null;
    if (!a && !b) return i;
    const q = [...i.points];
    if (a) { q[0] = a.x; q[1] = a.y; }
    if (b) { q[2] = b.x; q[3] = b.y; }
    return { ...i, points: q };
  };
  /* eslint-disable react-hooks/exhaustive-deps -- live() only depends on anchorKey (the squad) */
  const items = useMemo(
    () => [...stored, ...(draft ? [draft] : [])].map(live).filter((i) => i.map === map),
    [stored, draft, map, anchorKey]
  );
  /* eslint-enable react-hooks/exhaustive-deps */
  const hitId = (p: Point, reach: number, unit: number, fillHit: boolean) =>
    [...items].reverse().find((i) => i !== draft && touches(i, p, reach, unit, fillHit))?.id ?? null;
  const edit = (ids: string[], fn: (i: Item) => Item) =>
    apply((list) => list.map((i) => (ids.includes(i.id) ? fn(live(i)) : i)));
  // Style changes also restyle whatever is selected (one undo step)
  const restyle = (patch: Partial<Item>) => {
    if (selected.length) apply((list) => list.map((i) => (selected.includes(i.id) ? { ...i, ...patch } : i)));
  };

  return {
    tool, color, width, size, ring, angle, fill, fillAlpha, fillColor, eraseSize, erasePart,
    setColor: (c: string) => { setColor(c); restyle({ color: c }); },
    setWidth: (w: number) => { setWidth(w); restyle({ width: w }); },
    setSize: (n: number) => { setSize(n); restyle({ size: n }); },
    setRing: (n: number) => { setRing(n); restyle({ step_m: n }); },
    setAngle: (n: number) => { setAngle(n); restyle({ angle: n }); },
    setFill: (b: boolean) => { setFill(b); restyle({ fill: b }); },
    setFillAlpha: (n: number) => { setFillAlpha(n); restyle({ fillAlpha: n, fill: true }); },
    setFillColor: (c: string) => { setFillColor(c); restyle({ fillColor: c, fill: true }); },
    setEraseSize, setErasePart,
    selected, setSelected, hot, items, draft, draftItems, armed,
    list: stored,
    setTool(next: Tool) {
      setToolRaw(next);
      if (next !== "select" && next !== "move") setSelected([]);
      setDraft(null);
      setArmed(false);
      setHot(null);
    },
    drawing: draft !== null,
    canUndo, canRedo,
    twoTap: twoTap.includes(tool),
    hitId,
    // one drawing: its line ("edge"), or anywhere inside it
    touches(id: string, p: Point, reach: number, unit: number, part: "edge" | "inside") {
      const i = items.find((x) => x.id === id);
      return !!i && touches(i, p, reach, unit, part === "inside", part === "edge");
    },
    start(p: Point, link?: string) {
      if (!dragged.includes(tool)) return;
      const item = base(tool as Kind, [p.x, p.y]);
      setDraft(twoPoint.includes(item.type) && item.type !== "flight" ? { ...item, ends: [link ?? null, null] } : item);
      setArmed(false);
    },
    move(p: Point, link?: string) {
      setDraft((d) => {
        if (!d) return d;
        // Shapes keep only their start and end; the pen keeps every point
        const free = d.type === "pen" || d.type === "highlight";
        const kept = free ? d.points : d.points.slice(0, 2);
        return { ...d, points: [...kept, p.x, p.y], ends: d.ends ? [d.ends[0], link ?? null] : d.ends };
      });
    },
    // Pointer released. A bare tap on a two-tap shape arms it: the next tap sets the end.
    // tap = the pointer hardly moved, so a shaky tap is a tap and not a tiny line
    finish(tap = false) {
      if (!draft || armed) return;
      if (tap && twoTap.includes(tool)) { setDraft({ ...draft, points: draft.points.slice(0, 2) }); setArmed(true); return; }
      if (draft.points.length >= 4) {
        apply((list) => [...list, draft]);
        setDraft(null);
        setArmed(false);
      } else if (twoTap.includes(tool)) setArmed(true);
      else setDraft(null);
    },
    // back to the first tap only: the fingers are moving the map
    rest: () => setDraft((d) => d && { ...d, points: d.points.slice(0, 2) }),
    // A line or arrow goes on from its end to the next tap: true = still drawing. go = also when it ends on no player.
    // A tap on the same player ends it.
    commitArmed(p: Point, link?: string, go = false) {
      if (!draft) { setArmed(false); return false; }
      if (link && link === draft.ends?.[0]) { setDraft(null); setArmed(false); return false; }
      apply((list) => [...list, { ...draft, points: [draft.points[0], draft.points[1], p.x, p.y], ends: draft.ends ? [draft.ends[0], link ?? null] : undefined }]);
      const more = (go || !!link) && !!draft.ends;
      setDraft(more ? { ...base(draft.type, [p.x, p.y]), ends: [link ?? null, null] } : null);
      setArmed(more);
      return more;
    },
    cancel() {
      setDraft(null);
      setArmed(false);
    },
    addText(p: Point, text: string) {
      const id = uid();
      apply((list) => [...list, { ...base("text", [p.x, p.y]), id, text }]);
      setSelected([id]);
    },
    setText: (id: string, text: string) =>
      apply((list) => list.map((i) => (i.id === id ? { ...i, text } : i))),
    addRings: (p: Point) => apply((list) => [...list, base("rings", [p.x, p.y])]),
    // Eraser hover: mark the one drawing under the pointer (the top one), or none.
    probe(p: Point, reach: number, unit: number) {
      const id = hitId(p, reach, unit, false);
      setHot(id);
      return id;
    },
    unhover: () => setHot(null),
    // Remove exactly the one drawing under the pointer (callers open one undo step per rub)
    erase(p: Point, reach: number, unit: number) {
      const id = hitId(p, reach, unit, false);
      if (id) apply((list) => list.filter((i) => i.id !== id));
      setHot(null);
      return !!id;
    },
    // Rub out part of a pen or highlighter stroke (callers open one undo step per rub)
    cut(p: Point, reach: number) {
      apply((list) => {
        let changed = false;
        const out: Item[] = [];
        for (const i of list) {
          if (i.map !== map || (i.type !== "pen" && i.type !== "highlight")) { out.push(i); continue; }
          const q = i.points;
          const runs: number[][] = [];
          let cur = [q[0], q[1]];
          let hit = false;
          for (let k = 0; k + 3 < q.length; k += 2) {
            if (toSegment(p, q[k], q[k + 1], q[k + 2], q[k + 3]) < reach) {
              if (cur.length >= 4) runs.push(cur);
              cur = [q[k + 2], q[k + 3]];
              hit = true;
            } else cur.push(q[k + 2], q[k + 3]);
          }
          if (cur.length >= 4) runs.push(cur);
          if (!hit) { out.push(i); continue; }
          changed = true;
          runs.forEach((points, n) => out.push({ ...i, id: n ? uid() : i.id, points }));
        }
        return changed ? out : list;
      });
    },
    resize: (id: string, handle: string, p: Point, unit: number, link?: string) =>
      edit([id], (i) => resized(i, handle, p, unit, link)),
    rotate(deg: number) {
      apply((list) => list.map((i) => {
        if (!selected.includes(i.id)) return i;
        const l = live(i);
        if (l.type === "rect" || l.type === "text") return { ...l, rot: (((l.rot + deg) % 360) + 360) % 360 };
        if (l.type === "circle" || l.type === "rings") return i;
        const c = centreOf(boxOf(l, 1));
        const pts = [...l.points];
        for (let k = 0; k + 1 < pts.length; k += 2) {
          const r = rotP({ x: pts[k], y: pts[k + 1] }, c, -deg);
          pts[k] = r.x;
          pts[k + 1] = r.y;
        }
        return { ...l, ends: undefined, points: pts };
      }));
    },
    clear: () => apply((list) => list.filter((i) => i.map !== map)),
    undo: () => { setDraft(null); setArmed(false); undo(); }, // the next line must not start where the undone one ended
    redo,
  };
}
export type Drawing = ReturnType<typeof useDrawing>;

// New version of an item after one of its handles is dragged to p
function resized(i: Item, h: string, p: Point, unit: number, link?: string): Item {
  const q = i.points;
  if (h === "p0" || h === "p1") {
    const pts = h === "p0" ? [p.x, p.y, q[2], q[3]] : [q[0], q[1], p.x, p.y];
    if (i.type === "flight" || !twoPoint.includes(i.type)) return { ...i, points: pts };
    const ends = [...(i.ends ?? [null, null])];
    ends[h === "p0" ? 0 : 1] = link ?? null;
    return { ...i, points: pts, ends: ends.some(Boolean) ? ends : undefined };
  }
  if (h === "ring") {
    const m = Math.hypot(p.x - q[0], p.y - q[1]) / (4 * unit);
    return { ...i, step_m: Math.min(1000, Math.max(5, Math.round(m / 5) * 5)) };
  }
  if (h === "txt") {
    const b = textBox(i);
    const l = i.rot ? rotP(p, centreOf(b), i.rot) : p;
    return { ...i, size: Math.min(160, Math.max(10, Math.round((l.y - b.y) / 1.2))) };
  }
  const b = boxOf(i, unit);
  const right = h[1] === "1";
  const low = h[2] === "1";
  if (i.type === "rect") {
    // keep the opposite corner where it is on screen, even when rotated
    const c = centreOf(b);
    const opp = rotP({ x: right ? b.x : b.x + b.w, y: low ? b.y : b.y + b.h }, c, -i.rot);
    const nc = { x: (opp.x + p.x) / 2, y: (opp.y + p.y) / 2 };
    const l = rotP(p, nc, i.rot);
    return { ...i, points: [nc.x - (l.x - nc.x), nc.y - (l.y - nc.y), l.x, l.y] };
  }
  const ox = right ? b.x : b.x + b.w;
  const oy = low ? b.y : b.y + b.h;
  const cx = right ? b.x + b.w : b.x;
  const cy = low ? b.y + b.h : b.y;
  const sx = Math.abs(cx - ox) > 1e-6 ? (p.x - ox) / (cx - ox) : 1;
  const sy = Math.abs(cy - oy) > 1e-6 ? (p.y - oy) / (cy - oy) : 1;
  return { ...i, points: q.map((v, k) => (k % 2 ? oy + (v - oy) * sy : ox + (v - ox) * sx)) };
}

// Where the resize handles of a drawing sit (map units)
export function handlesOf(item: Item, unit: number) {
  const q = item.points;
  const b = boxOf(item, unit);
  switch (item.type) {
    case "line": case "arrow": case "flight":
      return [{ id: "p0", x: q[0], y: q[1] }, { id: "p1", x: q[2], y: q[3] }];
    case "circle": case "cone":
      return [{ id: "p1", x: q[2], y: q[3] }];
    case "rings":
      return [{ id: "ring", x: q[0] + 4 * item.step_m * unit, y: q[1] }];
    case "text": {
      const c = centreOf(b);
      const h = rotP({ x: b.x + b.w, y: b.y + b.h }, c, -item.rot);
      return [{ id: "txt", x: h.x, y: h.y }];
    }
    case "rect": {
      const c = centreOf(b);
      const at = (x: number, y: number) => rotP({ x, y }, c, -item.rot);
      return [
        { id: "c00", ...at(b.x, b.y) }, { id: "c10", ...at(b.x + b.w, b.y) },
        { id: "c01", ...at(b.x, b.y + b.h) }, { id: "c11", ...at(b.x + b.w, b.y + b.h) },
      ];
    }
    default:
      return [
        { id: "c00", x: b.x, y: b.y }, { id: "c10", x: b.x + b.w, y: b.y },
        { id: "c01", x: b.x, y: b.y + b.h }, { id: "c11", x: b.x + b.w, y: b.y + b.h },
      ];
  }
}

const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
const planePath =
  "M0 -10 L2.6 -3 L10 1.6 L10 3.6 L2.6 1.4 L2 7 L5 9 L5 10.4 L0 9.4 L-5 10.4 L-5 9 L-2 7 L-2.6 1.4 L-10 3.6 L-10 1.6 L-2.6 -3 Z";

// unit = map units (of 1000) per metre. selected = ids chosen, hot = drawing under the eraser
export const DrawingShapes = memo(function DrawingShapes({ items, unit, scale, selected, hot, labels = true, frames = true }: {
  items: Item[]; unit: number; scale: number; selected: string[]; hot: string | null; labels?: boolean;
  frames?: boolean; // false: no dashed box and dots per drawing, the page draws one box around everything
}) {
  const k = 1 / scale;
  const out = items.flatMap((item) => {
    const [x0, y0, x1 = x0, y1 = y0] = item.points;
    const r = Math.hypot(x1 - x0, y1 - y0);
    const style = { stroke: item.color, strokeWidth: item.width, strokeScaleEnabled: false };
    const tint = item.fill ? rgba(item.fillColor || item.color, item.fillAlpha) : undefined;
    // Small dark pill with a coloured edge, used for every distance and bearing label
    const pill = (x: number, y: number, text: string, n = 0) => {
      if (!labels) return [];
      const w = (text.length * 6.6 + 14) * k;
      const h = 18 * k;
      return [
        <Rect key={`${item.id}-pb${n}`} x={x - w / 2} y={y - h / 2} width={w} height={h} cornerRadius={h / 2}
          fill="rgba(8,11,17,0.88)" stroke={item.color} strokeWidth={1} strokeScaleEnabled={false} />,
        <Text key={`${item.id}-pt${n}`} x={x - w / 2} y={y - h / 2} scaleX={k} scaleY={k} width={w * scale} height={18} align="center"
          verticalAlign="middle" fontSize={11} fontStyle="bold" fill="#ffffff" text={text} />,
      ];
    };
    switch (item.type) {
      case "text": {
        const b = textBox(item);
        return [
          <Text key={item.id} x={b.x + b.w / 2} y={b.y + b.h / 2} offsetX={b.w / 2} offsetY={b.h / 2}
            rotation={item.rot} text={item.text} wrap="none" fill={item.color} fontSize={item.size}
            fontStyle="bold" stroke="#080b11" strokeWidth={item.size * 0.16} lineJoin="round" fillAfterStrokeEnabled />,
        ];
      }
      case "line": {
        const len = Math.round(Math.hypot(x1 - x0, y1 - y0) / unit);
        const dot = (x: number, y: number, n: number, linked: boolean) => (
          <Circle key={`${item.id}-d${n}`} x={x} y={y} radius={(linked ? 6 : 5) * k} fill={linked ? item.color : "#080b11"}
            stroke={linked ? "#ffffff" : item.color} strokeWidth={2} strokeScaleEnabled={false} />
        );
        return [
          <Line key={item.id} points={item.points} lineCap="round" {...style} />,
          dot(x0, y0, 0, !!item.ends?.[0]), dot(x1, y1, 1, !!item.ends?.[1]),
          ...(len ? pill((x0 + x1) / 2, (y0 + y1) / 2 - 16 * k, `${len} m`) : []),
        ];
      }
      case "arrow":
        return [
          <Arrow key={item.id} points={item.points} fill={item.color} pointerLength={14 * k}
            pointerWidth={14 * k} {...style} />,
        ];
      case "highlight":
        return [
          <Line key={item.id} points={item.points} lineCap="round" lineJoin="round" opacity={0.4}
            {...style} strokeWidth={item.width * 4} />,
        ];
      case "rect": {
        const w = Math.abs(x1 - x0);
        const h = Math.abs(y1 - y0);
        return [
          <Rect key={item.id} x={Math.min(x0, x1) + w / 2} y={Math.min(y0, y1) + h / 2} offsetX={w / 2} offsetY={h / 2}
            width={w} height={h} rotation={item.rot} fill={tint} {...style} />,
        ];
      }
      case "circle":
        return [<Circle key={item.id} x={x0} y={y0} radius={r} fill={tint} {...style} />];
      case "flight": {
        // Plane route: a solid line to both map edges on a dark band, so it reads on any map colour
        const [ax, ay, bx, by] = flightEnds(item.points, item.area);
        const ang = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
        const len = Math.hypot(bx - ax, by - ay);
        const n = Math.max(2, Math.min(12, Math.floor((len * scale) / 110)));
        const at = item.at ?? 0;
        const chev = Array.from({ length: n }, (_, i) => {
          const f = (i + 0.5) / n;
          return (
            <Path key={`${item.id}-v${i}`} data="M-7 -8 L5 0 L-7 8 L-3 0 Z" x={ax + (bx - ax) * f} y={ay + (by - ay) * f}
              rotation={ang} scaleX={k} scaleY={k} fill="#ffffff" stroke="#080b11" strokeWidth={3} lineJoin="round" fillAfterStrokeEnabled />
          );
        });
        return [
          <Line key={`${item.id}-bk`} points={[ax, ay, bx, by]} stroke="#080b11" strokeWidth={item.width + 6} strokeScaleEnabled={false} opacity={0.8} />,
          <Line key={item.id} points={[ax, ay, bx, by]} {...style} strokeWidth={Math.max(3, item.width)} />,
          ...chev,
          item.at === undefined ? <Circle key={`${item.id}-e`} x={x1} y={y1} radius={6 * k} fill="#ffffff" stroke="#080b11"
            strokeWidth={2.5} strokeScaleEnabled={false} /> : null,
          <Path key={`${item.id}-pl`} data={planePath} x={item.at === undefined ? x0 : ax + (bx - ax) * at} y={item.at === undefined ? y0 : ay + (by - ay) * at}
            rotation={ang + 90} scaleX={2.1 * k} scaleY={2.1 * k} fill="#ffffff" stroke="#080b11" strokeWidth={2.5}
            lineJoin="round" fillAfterStrokeEnabled />,
          ...pill((x0 + x1) / 2, (y0 + y1) / 2 - 24 * k, `${Math.round(len / unit)} m · ${bearingOf(x1 - x0, y1 - y0)}°`),
        ];
      }
      case "cone": {
        // Sight cone: a beam that fades with distance, two crisp edges and a dashed far arc
        const deg = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
        const bearing = bearingOf(x1 - x0, y1 - y0);
        const half = (item.angle / 2) * (Math.PI / 180);
        const mid = Math.atan2(y1 - y0, x1 - x0);
        const edge = (a: number) => [x0, y0, x0 + Math.cos(a) * r, y0 + Math.sin(a) * r];
        const edgeStyle = { stroke: item.color, strokeWidth: Math.max(1.5, item.width / 2), strokeScaleEnabled: false, lineCap: "round" as const };
        const a = item.fillAlpha;
        return [
          <Wedge key={item.id} x={x0} y={y0} radius={r} angle={item.angle} rotation={deg - item.angle / 2}
            fillRadialGradientStartPoint={{ x: 0, y: 0 }} fillRadialGradientStartRadius={0}
            fillRadialGradientEndPoint={{ x: 0, y: 0 }} fillRadialGradientEndRadius={r}
            fillRadialGradientColorStops={
              item.fill
                ? [0, rgba(item.fillColor || item.color, Math.min(1, a * 2.4)), 0.65, rgba(item.fillColor || item.color, a * 0.9), 1, rgba(item.fillColor || item.color, a * 0.15)]
                : [0, "rgba(0,0,0,0.001)", 1, "rgba(0,0,0,0.001)"]
            } />,
          <Line key={`${item.id}-e1`} points={edge(mid - half)} {...edgeStyle} />,
          <Line key={`${item.id}-e2`} points={edge(mid + half)} {...edgeStyle} />,
          <Arc key={`${item.id}-arc`} x={x0} y={y0} innerRadius={r} outerRadius={r} angle={item.angle}
            rotation={deg - item.angle / 2} stroke={item.color} strokeWidth={2} strokeScaleEnabled={false}
            dash={[3 * k, 7 * k]} lineCap="round" />,
          <Line key={`${item.id}-mid`} points={[x0, y0, x1, y1]} stroke="#ffffff" strokeWidth={1}
            strokeScaleEnabled={false} dash={[2 * k, 6 * k]} lineCap="round" opacity={0.7} />,
          <Circle key={`${item.id}-eye`} x={x0} y={y0} radius={6 * k} fill="#080b11" stroke={item.color}
            strokeWidth={2} strokeScaleEnabled={false} />,
          <Circle key={`${item.id}-dot`} x={x0} y={y0} radius={2 * k} fill={item.color} />,
          ...pill(x1, y1, `${Math.round(r / unit)} m · ${bearing}° ${dirOf(bearing)}`),
        ];
      }
      case "rings": {
        // Range rings: a soft disc, solid and dotted rings in turn, compass ticks, labels on the NE diagonal
        const R = 4 * item.step_m * unit;
        const diag = -Math.PI / 4;
        const fc = item.fillColor || item.color;
        return [
          <Circle key={`${item.id}-bg`} x={x0} y={y0} radius={R}
            fillRadialGradientStartPoint={{ x: 0, y: 0 }} fillRadialGradientStartRadius={0}
            fillRadialGradientEndPoint={{ x: 0, y: 0 }} fillRadialGradientEndRadius={R}
            fillRadialGradientColorStops={item.fill ? [0, rgba(fc, 0), 1, rgba(fc, Math.min(1, item.fillAlpha * 0.9))] : [0, "rgba(0,0,0,0.001)", 1, "rgba(0,0,0,0.001)"]} />,
          ...[1, 2, 3, 4].map((n) => (
            <Circle key={`${item.id}-r${n}`} x={x0} y={y0} radius={n * item.step_m * unit}
              stroke={item.color} strokeScaleEnabled={false} lineCap="round"
              strokeWidth={n % 2 ? 1.5 : Math.max(1.5, item.width / 2)}
              dash={n % 2 ? [2 * k, 7 * k] : undefined} opacity={n % 2 ? 0.9 : 0.75} />
          )),
          ...[0, 1, 2, 3].map((q) => {
            const a = (q * Math.PI) / 2;
            return (
              <Line key={`${item.id}-t${q}`} strokeScaleEnabled={false} stroke={item.color} strokeWidth={2}
                lineCap="round"
                points={[x0 + Math.cos(a) * (R - 9 * k), y0 + Math.sin(a) * (R - 9 * k), x0 + Math.cos(a) * (R + 9 * k), y0 + Math.sin(a) * (R + 9 * k)]} />
            );
          }),
          ...[1, 2, 3, 4].flatMap((n) => {
            const d = n * item.step_m * unit;
            return pill(x0 + Math.cos(diag) * d, y0 + Math.sin(diag) * d, `${n * item.step_m} m`, n);
          }),
          <Circle key={`${item.id}-c`} x={x0} y={y0} radius={3.5 * k} fill={item.color} stroke="#080b11"
            strokeWidth={1.5} strokeScaleEnabled={false} />,
        ];
      }
      default:
        return [<Line key={item.id} points={item.points} lineCap="round" lineJoin="round" {...style} />];
    }
  });

  // Selection (white, dashed box + halo) and eraser hover (red) highlights sit on top
  const marks = items.flatMap((item) => {
    const isSel = selected.includes(item.id);
    const isHot = item.id === hot;
    if (!isSel && !isHot) return [];
    const c = isHot ? "#ff4d4d" : "#ffffff";
    const b = boxOf(item, unit);
    const pad = 9 * k;
    const lineLike = ["pen", "arrow", "line", "flight"].includes(item.type);
    const pts = item.type === "flight" ? flightEnds(item.points, item.area) : item.points;
    const rotates = item.type === "rect" || item.type === "text";
    return [
      lineLike || item.type === "highlight" ? (
        <Line key={`${item.id}-halo`} points={pts} lineCap="round" lineJoin="round" stroke={c}
          strokeWidth={item.width * (item.type === "highlight" ? 4 : 1) + 8} strokeScaleEnabled={false}
          opacity={0.35} />
      ) : null,
      twoPoint.includes(item.type) || !(frames || isHot || (!lineLike && item.type !== "highlight")) ? null : (
        <Rect key={`${item.id}-box`} x={b.x + b.w / 2} y={b.y + b.h / 2} offsetX={b.w / 2 + pad} offsetY={b.h / 2 + pad}
          rotation={rotates ? item.rot : 0} width={b.w + 2 * pad} height={b.h + 2 * pad}
          stroke={c} strokeWidth={1.5} strokeScaleEnabled={false} dash={[6 * k, 4 * k]}
          shadowColor={c} shadowBlur={isSel ? 12 : 0} shadowOpacity={0.6}
          fill={isHot ? "rgba(255,77,77,0.12)" : undefined} />
      ),
      ...(isSel && frames && selected.length === 1 ? handlesOf(item, unit) : []).map((h) => (
        <Circle key={`${item.id}-h${h.id}`} x={h.x} y={h.y} radius={6.5 * k} fill="#ffffff" stroke="#080b11"
          strokeWidth={2} strokeScaleEnabled={false} />
      )),
    ];
  });
  return <>{out}{marks}</>;
});