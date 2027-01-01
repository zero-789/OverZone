"use client";

/* eslint-disable react-hooks/immutability -- imperative canvas code: refs are only written in handlers and effects; the compiler is off */
import Konva from "konva";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  BoardState, Obj, Sel, Space, Zone, addSel, copySel, countSel, dropSel, endsAt, inSel, moveSel, nearest, noSel, objectsOf, removeSel, reorder, setGroup, sameSpot, setHidden, square, tipsOf, toSel, withGroups, zid,
} from "@/lib/board";
import { t } from "@/lib/i18n";
import { Page, comboOf, findKey, findMouse, has } from "@/lib/keymap";
import { Marker, MarkerType } from "@/lib/markers";
import { usePref } from "@/lib/prefs";
import { ReplayShow, routeTime, routeUp, sameMoment, timeline } from "@/lib/replay";
import { useKept } from "@/lib/store";
import { typing } from "@/lib/useKeys";
import { Preset, Unit, UnitKind, checkpointOf, useUnits } from "@/lib/units";
import { Item, Tool, aabbOf, caught, handlesOf, uid, useDrawing } from "./Drawing";
import { useKeymap } from "./Keymap";

if (typeof window !== "undefined") Konva.pixelRatio = Math.min(window.devicePixelRatio || 1, 2); // sharp, but cheap on 3x phones

export type Point = { x: number; y: number };
export type View = { x: number; y: number; scale: number }; // on screen = x + point * scale
// circle: Maps only, put down a circle.
export type Mode = "move" | "ruler" | "pin" | "circle" | "place" | "route";
type Drag =
  | { kind: "unit"; id: string; dx: number; dy: number }
  | { kind: "cp"; id: string; i: number; dx: number; dy: number }
  // the whole selection. loose = pressed on empty ground inside its frame, so a tap there still picks or clears
  | { kind: "group"; from: Point; moved: boolean; loose: boolean }
  | { kind: "handle"; id: string; h: string; with: { id: string; n: number }[] } // with = the line ends joined to this one
  | { kind: "marquee"; from: Point; how: "new" | "add" | "drop" }
  | { kind: "erase" };
export type LaserDot = Point & { t: number; c: string };
type History = { past: BoardState[]; now: BoardState; next: BoardState[] };
type Box = { x: number; y: number; w: number; h: number };
type Box4 = { x0: number; y0: number; x1: number; y1: number };

const emptyBoard: BoardState = { items: [], pins: [], circles: [], units: [] };
const HANDLE = 18; // px: grab area of a circle centre or a unit
const LINK = 30; // px: a line end this close to a player or team sticks to it
const tipPx = (type: string) => (type === "mouse" ? 14 : 26); // px: ...and this close to another line's end or a marker
export const LASER_MS = 1400;
export const FRAME = 12; // px between the selection and its frame
const nowMs = () => performance.now();
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const linkable = (type?: string) => type === "line" || type === "arrow";
const centred = (type?: string) => type === "circle" || type === "cone" || type === "rings"; // their middle sticks too, but follows nobody

// boards saved before circles or players existed miss those lists
const whole = (h: History): History => (h.now.circles && h.now.units ? h : { ...h, now: { ...emptyBoard, ...h.now } });

// Everything Maps and Map Feed share: the saved board, tools, selecting, dragging, groups, undo and the keyboard.
// The page brings the picture under it: how it moves (view, onMove) and what a tap on nothing does (onTap).
export function useBoard({ page, board, mapId, space = square, metres, view, onMove, onTap, onHover, replay, actions, boxRef, within }: {
  page: Page;
  board: string; mapId: string; // the name of the saved board, and the map on it
  space?: Space; metres: number; // drawing space, and its real width
  view: React.RefObject<View>; // always the newest view, also between two renders
  onMove: (from: Point, to: Point, factor: number) => void; // drag, pinch
  onTap: (p: Point, dbl: boolean) => void; // a tap in the page's own modes, or on nothing
  onHover?: (screen: Point | null) => void;
  replay?: ReplayShow;
  actions: React.RefObject<Record<string, () => unknown>>; // the page's own actions by name (lib/keymap.ts). "esc" returns true when it used the key
  boxRef: React.RefObject<HTMLDivElement | null>;
  within?: Box; // only this part of the board is on screen (one player of a VOD review): the rest is not shown, picked or cleared. Keep the same object
}) {
  const { w: W, h: H } = space;
  const unit = W / metres; // drawing units per metre
  const pointers = useRef(new Map<number, Point>());
  const tap = useRef<Point | null>(null);
  const tapShift = useRef(false);
  const lastTap = useRef<{ t: number; p: Point } | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const erasing = useRef(false);
  const panOnly = useRef<{ at: Point; button: number } | null>(null); // a press that can only move the picture
  const fxRef = useRef<Konva.Layer>(null);
  const laser = useRef<LaserDot[]>([]);
  const laserPos = useRef<Point | null>(null);
  const colorRef = useRef("");
  const fxAnim = useRef<Konva.Animation | null>(null);
  const born = useRef(new Map<string, number>()); // when a marker or player was placed (for its pop animation)
  const carry = useRef<Point | null>(null); // where the carried selection was picked up
  const moving = useRef(false); // true only while moveTo changes the board
  const dragBase = useRef<{ board: BoardState; sel: Sel } | null>(null); // the board when a move began
  const pressed = useRef<Obj | null>(null); // the shape whose inside was pressed: a tap picks it, a drag moves the map
  const held = useRef({ down: false, used: false }); // Space
  const lastCp = useRef<{ id: string; i: number; t: number } | null>(null); // double tap a checkpoint = edit its number
  const lastTool = useRef("pen");
  const edDone = useRef(false);

  // ---------- one history for the whole board: drawings, markers, circles, crew and rivals.
  // useKept lives in memory, so it survives page switches but not a refresh.
  const [saved, setHist] = useKept<History>(`${board}:history`, { past: [], now: emptyBoard, next: [] }, (h) => { endTx(); histRef.current = whole(h); });
  const hist = useMemo(() => whole(saved), [saved]);
  const histRef = useRef(hist);
  const tx = useRef<{ before: BoardState; pushed: boolean } | null>(null);
  const beginTx = () => { if (!tx.current) tx.current = { before: histRef.current.now, pushed: false }; };
  const endTx = () => { tx.current = null; dragBase.current = null; };
  // histRef is the source of truth, so a drag made of many pointer events adds just one past entry.
  const putHist = (h: History) => { histRef.current = h; setHist(h); };
  // a drag that was called off (second finger, Esc): as if it never happened
  const cancelTx = () => {
    const x = tx.current;
    endTx();
    if (!x?.pushed) return;
    if (zHist.current.tx === x) { zHist.current.past = zHist.current.past.slice(0, -1); syncZSteps(); }
    putHist({ past: histRef.current.past.slice(0, -1), now: x.before, next: [] });
  };
  const apply = (fn: (s: BoardState) => BoardState) => {
    const h = histRef.current;
    const now = fn(h.now);
    if (now === h.now) return;
    // another change while something is being moved or carried: the move ends here, or its next step would undo the change
    if (dragBase.current && !moving.current) {
      endTx();
      if (carry.current) { carry.current = null; setCarrying(false); }
    }
    const x = tx.current;
    if (now.circles !== h.now.circles) stepZones(h.now.circles);
    if (x?.pushed) return putHist({ ...h, now, next: [] });
    if (x) x.pushed = true;
    putHist({ past: [...h.past, x ? x.before : h.now].slice(-120), now, next: [] });
  };
  const applyItems = (fn: (l: Item[]) => Item[]) => apply((s) => ({ ...s, items: fn(s.items) }));
  const applyPins = (fn: (l: Marker[]) => Marker[]) => apply((s) => ({ ...s, pins: fn(s.pins) }));
  const applyUnits = (fn: (l: Unit[]) => Unit[]) => apply((s) => ({ ...s, units: fn(s.units) }));
  const applyCircles = (fn: (l: Zone[]) => Zone[]) => apply((s) => ({ ...s, circles: fn(s.circles) }));
  const timeTravel = (back: boolean) => {
    if (carry.current) return cancelCarry();
    endTx();
    const { past, now, next } = histRef.current;
    if (back ? !past.length : !next.length) return;
    putHist(back ? { past: past.slice(0, -1), now: past[past.length - 1], next: [now, ...next].slice(0, 120) }
      : { past: [...past, now].slice(-120), now: next[0], next: next.slice(1) });
    clearSel();
  };

  // Circles also keep their own undo / redo, so you can step circles back without touching drawings.
  // A drag (one transaction) is one step.
  const zHist = useRef<{ past: Zone[][]; next: Zone[][]; tx: unknown; skip: boolean }>({ past: [], next: [], tx: null, skip: false });
  const [zSteps, setZSteps] = useState({ undo: false, redo: false }); // which circle buttons are on
  const syncZSteps = () => setZSteps({ undo: zHist.current.past.length > 0, redo: zHist.current.next.length > 0 });
  const stepZones = (before: Zone[]) => {
    const z = zHist.current;
    if (z.skip || (tx.current && z.tx === tx.current)) return;
    z.past = [...z.past, before].slice(-60);
    z.next = [];
    z.tx = tx.current;
    syncZSteps();
  };
  const zoneStep = (back: boolean) => {
    const z = zHist.current;
    const to = back ? z.past[z.past.length - 1] : z.next[0];
    if (!to) return;
    endTx();
    const now = histRef.current.now.circles;
    if (back) { z.past = z.past.slice(0, -1); z.next = [now, ...z.next].slice(0, 60); }
    else { z.next = z.next.slice(1); z.past = [...z.past, now].slice(-60); }
    syncZSteps();
    z.skip = true;
    applyCircles(() => to);
    z.skip = false;
  };

  // ---------- players, replay, drawings
  const tl = useMemo(() => (replay ? timeline(hist.now, mapId, metres, replay) : null), [hist.now, mapId, metres, replay]);
  const units = useUnits(mapId, metres, hist.now.units, applyUnits, tl ? { end: tl.end, routeTime: (id, s) => routeTime(tl, id, s), routeUp: (id, s) => routeUp(tl, id, s) } : undefined);
  const player = units.player;
  // another speed: go on from the same moment (before the screen is drawn, so nothing jumps)
  const lastTl = useRef(tl);
  useLayoutEffect(() => {
    const now = player.get().t;
    if (tl && lastTl.current && lastTl.current !== tl && now !== null) player.shift(sameMoment(lastTl.current, tl, now));
    if (tl) player.setEnd(tl.end);
    lastTl.current = tl;
  }, [tl, player]);
  // The replay as the board sees it: how many drawings and circles are up. It changes a few times, not every frame.
  const stage = useSyncExternalStore(player.subscribe, () => {
    const now = player.get().t;
    if (now === null || !tl) return null;
    return [tl.steps.filter((x) => x.to <= now).length, tl.circles.filter((c) => c.from <= now).length].join();
  }, () => null);
  const replaying = stage !== null;
  // Linked line ends sit where the unit is drawn (its spot on the replay), the same spot snapping uses.
  // The playhead is only watched while some line is linked, so plain maps don't re-render every frame.
  const linked = hist.now.items.some((i) => i.ends?.some(Boolean));
  const head = useSyncExternalStore(player.subscribe, () => (linked ? player.get().t : null), () => null);
  const spotOf = (u?: Unit) => {
    const q = u ? units.at(u) : null;
    return q ? { x: q.x * W, y: q.y * W } : null;
  };
  const anchor = (id: string) => spotOf(units.units.find((x) => x.id === id));
  const anchorKey = useMemo(() => ({}), [units.units, head]); // eslint-disable-line react-hooks/exhaustive-deps
  // Select is on when a page opens. For a finger that is no tool at all, so it can still move the map (ToolDock)
  const [restTool] = useState<Tool>(() => (matchMedia("(pointer: coarse)").matches ? "move" : "select"));
  const draw = useDrawing({
    startTool: restTool,
    map: mapId, area: H === W ? undefined : [W, H], anchor, anchorKey, items: hist.now.items, apply: applyItems, remember: true,
    undo: () => timeTravel(true), redo: () => timeTravel(false), canUndo: hist.past.length > 0, canRedo: hist.next.length > 0,
  });

  // ---------- state
  const [selPins, setSelPins] = useState<string[]>([]);
  const [selUnits, setSelUnits] = useState<string[]>([]);
  const [selCircles, setSelCircles] = useState<string[]>([]);
  const [show, setShow] = usePref("layers", { crew: true, teams: true, pins: true, drawings: true, circles: true });
  const [numbers, setNumbers] = usePref("numbers", true); // distances, angles and times on the board
  const [toolUse, setToolUse] = usePref<Record<string, number>>("toolUse", {}); // how much each tool is used, lately counts more
  const [oneUse, setOneUse] = usePref("oneUse", false); // put the tool away after one use
  const [newType, setNewType] = usePref<MarkerType>("marker", "enemy");
  const [carryOn, setCarryOn] = usePref("carry", false);
  const [mode, setMode] = useState<Mode>("move");
  const [points, setPoints] = useState<Point[]>([]); // measure
  const [cursor, setCursor] = useState<Point | null>(null);
  const [eraseHot, setEraseHot] = useState<Obj | null>(null); // a marker, circle or player under the eraser
  const [carrying, setCarrying] = useState(false);
  const [routing, setRouting] = useState<string | null>(null);
  const [placing, setPlacing] = useState<string | null>(null); // one player or team that is being put down
  const [adding, setAdding] = useState<{ kind: UnitKind; preset?: Preset } | null>(null); // every tap adds one
  const [marquee, setMarquee] = useState<Box4 | null>(null);
  const [editor, setEditor] = useState<{ id?: string; cp?: { id: string; i: number }; p: Point; text: string } | null>(null);
  const [linkAt, setLinkAtRaw] = useState<Point & { id?: string } | null>(null); // the player, marker or line end a new end would stick to
  const [holding, setHolding] = useState(false); // Space is down

  // Everything on this map in stack order, bottom first, without what is switched off.
  // While a replay runs, its own switches decide, and things appear when their turn comes.
  const inside = useCallback((o: Obj) => {
    if (!within) return true;
    const now = hist.now, i = o.kind === "items" ? now.items.find((x) => x.id === o.id) : undefined;
    const q = o.kind === "units" ? now.units.find((x) => x.id === o.id)?.path[0] : o.kind === "pins" ? now.pins.find((x) => x.id === o.id) : undefined;
    const box = i ? aabbOf(i, unit) : q ? { x: q.x * W, y: q.y * (o.kind === "pins" ? H : W), w: 0, h: 0 } : null;
    return !box || (box.x < within.x + within.w && box.x + box.w > within.x && box.y < within.y + within.h && box.y + box.h > within.y);
  }, [within, hist.now, unit, W, H]);
  const objs = useMemo(() => {
    const now = hist.now;
    const kind = new Map(now.units.map((u) => [u.id, u.kind]));
    if (stage === null || !tl || !replay) {
      return objectsOf(now, mapId).filter((o) => inside(o) &&
        (o.kind === "units" ? (kind.get(o.id) === "player" ? show.crew : show.teams) : o.kind === "items" ? show.drawings : o.kind === "pins" ? show.pins : show.circles));
    }
    const [steps, zonesUp] = stage.split(",").map(Number);
    const up = new Set([...tl.steps.slice(0, steps), ...tl.circles.slice(0, zonesUp)].map((x) => x.id));
    return objectsOf(now, mapId).filter((o) => up.has(o.id));
  }, [hist.now, mapId, show, stage, replay, tl, inside]);
  const on = useMemo(() => new Set(objs.map((o) => o.kind + o.id)), [objs]);
  const items = useMemo(() => draw.items.filter((i) => on.has("items" + i.id)), [draw.items, on]);
  const pins = useMemo(() => hist.now.pins.filter((m) => on.has("pins" + m.id)), [hist.now.pins, on]);
  const zonesAll = useMemo(() => hist.now.circles.filter((c) => c.map === mapId), [hist.now.circles, mapId]);
  const zones = zonesAll.filter((c) => on.has("circles" + zid(c)));
  const shownUnits = units.mapUnits.filter((u) => on.has("units" + u.id));
  // The stack as runs of one kind, so each run is drawn by one component
  const runs = useMemo(() => {
    const things = {
      items: new Map(draw.items.map((i) => [i.id, i])), pins: new Map(hist.now.pins.map((m) => [m.id, m])),
      circles: new Map(zonesAll.map((c) => [zid(c), c])), units: new Map(hist.now.units.map((u) => [u.id, u])),
    };
    const out: { kind: Obj["kind"]; list: unknown[] }[] = [];
    for (const o of objs) {
      let v: unknown = things[o.kind].get(o.id);
      if (!v) continue;
      if (stage !== null && (v as Item).type === "flight") v = { ...(v as Item), at: 1 }; // the plane has flown past
      if (out[out.length - 1]?.kind !== o.kind) out.push({ kind: o.kind, list: [] });
      out[out.length - 1].list.push(v);
    }
    return out;
  }, [objs, draw.items, hist.now, zonesAll, stage]);
  // Selected things that are on screen: what is switched off can't be moved or deleted by accident
  const sel = useMemo(
    () => toSel(objs.filter((o) => inSel({ items: draw.selected, pins: selPins, circles: selCircles, units: selUnits }, o))),
    [objs, draw.selected, selPins, selCircles, selUnits]
  );
  const setSel = (next: Sel) => {
    draw.setSelected(next.items);
    setSelPins(next.pins);
    setSelCircles(next.circles);
    setSelUnits(next.units);
  };
  const clearSel = () => setSel(noSel);
  const selCount = countSel(sel);
  const hasSel = selCount > 0;
  const grouped = objs.some((o) => o.g && inSel(sel, o));
  const selItem = selCount === 1 && sel.items.length ? items.find((i) => i.id === sel.items[0]) ?? null : null;
  const selUnit = selCount === 1 && sel.units.length ? units.units.find((u) => u.id === sel.units[0]) : undefined;

  // Measure: every tapped point adds a leg
  const legs = mode === "ruler" ? points.slice(1).map((p, i) => distance(points[i], p) / unit) : [];
  const total = legs.reduce((a, b) => a + b, 0);

  // ---------- effects layer: laser, danger pulses, pops. Only this layer redraws each frame, and only while there is something.
  const danger = useRef(false);
  const kickFx = useCallback(() => {
    const layer = fxRef.current;
    if (!layer || fxAnim.current) return;
    let pulsed = 0;
    const a = new Konva.Animation(() => {
      if (!laserPos.current && !laser.current.length && !danger.current && !born.current.size) {
        a.stop();
        fxAnim.current = null;
        layer.visible(false); // an empty layer still costs time on a phone
        return false;
      }
      const now = nowMs();
      // only the slow danger pulse is left: 25 times a second is enough, so a phone can rest
      if (!laserPos.current && !laser.current.length && !born.current.size) {
        if (now - pulsed < 38) return false;
        pulsed = now;
      }
      if (dragRef.current === null && laserPos.current) laser.current.push({ ...laserPos.current, t: now, c: colorRef.current });
      laser.current = laser.current.filter((p) => now - p.t < LASER_MS);
      for (const [id, at] of born.current) if (now - at > 900) born.current.delete(id);
      return true;
    }, layer);
    fxAnim.current = a;
    layer.visible(true);
    a.start();
  }, []);
  const hasDanger = pins.some((m) => m.type === "danger");
  useEffect(() => {
    danger.current = hasDanger;
    if (hasDanger) kickFx();
  }, [hasDanger, kickFx]);
  useEffect(() => { colorRef.current = draw.color; }, [draw.color]); // the laser follows the colour picked in Style
  useEffect(() => () => { fxAnim.current?.stop(); fxAnim.current = null; }, []);
  const pop = (id: string) => { born.current.set(id, nowMs()); kickFx(); };

  // ---------- helpers on the board
  const toMap = (s: Point): Point => ({ x: (s.x - view.current.x) / view.current.scale, y: (s.y - view.current.y) / view.current.scale });
  const reachPx = (px: number) => px / view.current.scale;
  const dot = (q: Point) => ({ x: q.x * W, y: q.y * H }); // a marker or circle in drawing units
  const near = (q: Point | null | undefined, p: Point, px: number) => !!q && distance(q, p) * view.current.scale <= px;

  // What is under p. Edges, lines, markers and players first, from the top of the stack down;
  // the inside of a shape only counts when nothing else is there (inside: true).
  const hitAt = (p: Point, reach: number): (Obj & { inside: boolean }) | null => {
    const top = [...objs].reverse();
    const hard = top.find((o) => {
      if (o.kind === "items") return draw.touches(o.id, p, reachPx(reach), unit, "edge");
      if (o.kind === "pins") { const m = pins.find((x) => x.id === o.id); return near(m && dot(m), p, 17); }
      if (o.kind === "circles") { const c = zones.find((x) => zid(x) === o.id); return near(c && dot(c), p, HANDLE); }
      return near(spotOf(shownUnits.find((x) => x.id === o.id)), p, HANDLE);
    });
    if (hard) return { ...hard, inside: false };
    const soft = top.find((o) => o.kind === "items" && draw.touches(o.id, p, reachPx(reach), unit, "inside"));
    return soft ? { ...soft, inside: true } : null;
  };

  // The box around the selection, in drawing units
  const selBox = (scale = view.current.scale) => {
    const boxes = items.filter((i) => sel.items.includes(i.id)).map((i) => aabbOf(i, unit));
    const badge = 18 / scale;
    const add = (q: Point | null) => { if (q) boxes.push({ x: q.x - badge, y: q.y - badge, w: 2 * badge, h: 2 * badge }); };
    pins.forEach((m) => sel.pins.includes(m.id) && add(dot(m)));
    zones.forEach((c) => sel.circles.includes(zid(c)) && add(dot(c)));
    shownUnits.forEach((u) => sel.units.includes(u.id) && add(spotOf(u)));
    if (!boxes.length) return null;
    const x = Math.min(...boxes.map((b) => b.x));
    const y = Math.min(...boxes.map((b) => b.y));
    return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
  };

  // The eraser also takes markers and circles: one at a time, the top one first
  const eraseOther = (p: Point): Obj | null => {
    const hit = hitAt(p, 14);
    if (hit?.kind === "pins" || hit?.kind === "circles") return hit;
    const ring = zones.find((o) => Math.abs(distance(dot(o), p) - (o.d * unit) / 2) < reachPx(14));
    return ring ? { kind: "circles", id: zid(ring) } : null;
  };

  // Nearest player or team under p
  const unitDot = (p: Point, px = HANDLE) => {
    let best: { id: string; x: number; y: number } | null = null;
    let bd = px;
    for (const u of shownUnits) {
      const a = spotOf(u);
      const d = a ? distance(a, p) * view.current.scale : Infinity;
      if (a && d <= bd) { bd = d; best = { id: u.id, ...a }; }
    }
    return best;
  };
  const setLinkAt = (to: Point & { id?: string } | null) => setLinkAtRaw((o) => (o && to && o.id === to.id && sameSpot(o, to) ? o : to)); // the same spot: no new render
  // Where the end of a line or arrow goes: on the player it touches (and then it follows that player), on the end of another
  // line or a marker, else where you point. from = its own other end, not = drawings that don't count.
  // first = where a drawing starts: a circle, cone or range rings can start there too
  const snap = (p: Point, type: string | undefined, pointer: string, { from, not, first }: { from?: Point; not?: string[]; first?: boolean } = {}): [Point, string | undefined] => {
    if (!linkable(type) && !(first && centred(type))) { setLinkAt(null); return [p, undefined]; }
    const spots = [...pins.map(dot), ...items.filter((i) => i !== draw.draft && !not?.includes(i.id)).flatMap(tipsOf)].filter((q) => !from || !sameSpot(q, from));
    const q = nearest(spots, p, reachPx(tipPx(pointer)));
    const l = unitDot(p, LINK);
    if (l && (!q || distance(l, p) <= distance(q, p))) { setLinkAt(l); return [{ x: l.x, y: l.y }, l.id]; }
    setLinkAt(q);
    return [q ?? p, undefined];
  };
  const draftFrom = () => (draw.draft ? { x: draw.draft.points[0], y: draw.draft.points[1] } : undefined);
  const aim = useRef<Point | null>(null); // pressed while a two-tap drawing waits for its end
  const chain = useRef(false); // that drawing goes on from the line before it
  const pinched = useRef(false); // two fingers moved the map meanwhile
  // the next tap of a two-tap drawing. A line goes on from there until its last point is tapped again
  const nextPoint = (p: Point, pointer: string) => {
    const from = draftFrom();
    const stop = linkable(draw.tool) && near(from, p, tipPx(pointer));
    if (stop) draw.cancel();
    const more = !stop && draw.commitArmed(...snap(p, draw.tool, pointer, { from }), !oneUse);
    if (!more) setLinkAt(null);
    const made = !stop || chain.current;
    chain.current = more;
    if (!more && made) usedOnce();
  };
  const checkpointAt = (p: Point) => {
    for (const u of shownUnits) {
      for (let i = u.path.length - 1; i >= 1; i--) {
        const q = { x: u.path[i].x * W, y: u.path[i].y * W };
        if (near(q, p, 13)) return { id: u.id, i, ...q };
      }
    }
    return null;
  };

  // ---------- the selection: move, group, stack, copy, delete. All kinds of objects go through lib/board.ts.
  const beginMove = (what: Sel) => {
    const live = new Map(draw.items.map((i) => [i.id, i])); // line ends where they are drawn right now
    const now = histRef.current.now;
    dragBase.current = { board: { ...now, items: now.items.map((i) => (what.items.includes(i.id) ? live.get(i.id) ?? i : i)) }, sel: what };
    beginTx();
  };
  const moveTo = (dx: number, dy: number) => {
    const b = dragBase.current;
    if (!b || !tx.current) return;
    const next = moveSel(b.board, mapId, metres, b.sel, dx, dy, space);
    if (next === b.board && !tx.current.pushed) return; // nothing moved: no empty undo step
    moving.current = true;
    apply(() => next);
    moving.current = false;
  };
  const deleteSel = () => {
    if (!hasSel) return false;
    apply((s) => removeSel(s, mapId, sel));
    clearSel();
    return true;
  };
  const duplicateSel = () => {
    if (!hasSel || selCount === sel.circles.length) return;
    const c = copySel(histRef.current.now, mapId, sel, reachPx(28), uid, space);
    apply(() => c.state);
    setSel(c.sel);
  };
  const stackSel = (dir: "front" | "back" | "up" | "down") => { if (hasSel) apply((s) => reorder(s, mapId, sel, dir)); };
  const groupSel = () => { if (selCount > 1) apply((s) => setGroup(s, mapId, sel, uid())); };
  const ungroupSel = () => { if (grouped) apply((s) => setGroup(s, mapId, sel)); };
  const selectAll = () => { if (!replaying) { putAway(); setSel(toSel(objs)); } };
  const pickObj = (o: Obj, toggle: boolean) => {
    const all = withGroups(objs, [o]);
    setSel(!toggle ? toSel(all) : inSel(sel, o) ? dropSel(objs, sel, all) : addSel(objs, sel, all));
  };
  // a line that was dragged onto a player, a marker or another line's end sticks to it with that end
  const relink = (id: string, pointer: string) => {
    const i = histRef.current.now.items.find((x) => x.id === id);
    if (!i || !linkable(i.type)) return;
    for (const n of [0, 1] as const) {
      if (i.ends?.[n]) continue;
      const end = (k: number) => ({ x: i.points[2 * k], y: i.points[2 * k + 1] });
      const [q, l] = snap(end(n), i.type, pointer, { from: end(1 - n), not: [id] });
      if (!sameSpot(q, end(n))) draw.resize(id, `p${n}`, q, unit, l);
    }
  };

  // ---------- carrying (a switch, off by default): tap an object to pick it up, tap again to put it down
  const startCarry = (p: Point) => {
    beginMove(sel);
    carry.current = p;
    setCarrying(true);
  };
  const dropCarry = (p: Point, mouse: boolean) => {
    if (carry.current && !mouse) moveTo(p.x - carry.current.x, p.y - carry.current.y); // touch: it jumps to where you tap
    carry.current = null;
    endTx();
    setCarrying(false);
  };
  const cancelCarry = () => {
    if (!carry.current) return;
    carry.current = null;
    cancelTx();
    setCarrying(false);
  };

  const eraseAt = (p: Point) => {
    const begin = () => {
      if (!erasing.current) { beginTx(); erasing.current = true; }
    };
    if (draw.erasePart) {
      begin();
      draw.cut(p, reachPx(draw.eraseSize));
    }
    const id = show.drawings ? draw.hitId(p, reachPx(draw.eraseSize), unit, false) : null;
    const type = draw.items.find((i) => i.id === id)?.type;
    if (id && !(draw.erasePart && (type === "pen" || type === "highlight"))) {
      begin();
      draw.erase(p, reachPx(draw.eraseSize), unit);
      return;
    }
    const other = eraseOther(p);
    if (other) {
      begin();
      apply((s) => removeSel(s, mapId, toSel([other])));
    }
    setEraseHot(null);
  };

  // ---------- tools and modes
  const resetModes = () => {
    setMode("move");
    setPoints([]);
    setRouting(null);
    setPlacing(null);
    setAdding(null);
    setLinkAt(null);
    cancelCarry();
    player.stop(); // using a tool ends the replay
  };
  const reveal = (layer: keyof typeof show) => setShow((o) => (o[layer] ? o : { ...o, [layer]: true })); // never draw on a hidden layer
  const putAway = () => {
    resetModes();
    draw.setTool("move");
  };
  const usedOnce = () => { if (oneUse) putAway(); };
  const changeMode = (next: Mode) => {
    putAway();
    if (next === "pin") reveal("pins");
    if (next === "ruler") reveal("drawings");
    if (next === "circle") reveal("circles");
    setMode(mode === next ? "move" : next);
  };
  const toolOn = (id: string) => (id === "ruler" || id === "pin" ? mode === id : draw.tool === id);
  const pickTool = (id: string) => {
    if (!toolOn(id)) {
      lastTool.current = id;
      setToolUse((o) => ({ ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 97) / 100])), [id]: (o[id] ?? 0) + 1 }));
    }
    if (id === "ruler" || id === "pin") return changeMode(id);
    resetModes();
    if (id !== "select" && id !== "erase" && id !== "laser") reveal("drawings");
    draw.setTool(draw.tool === id ? "move" : (id as Tool));
  };
  const busy = draw.tool !== "move" || mode !== "move"; // some tool is in hand
  const using = mode === "place" || mode === "route" || (busy && draw.tool !== restTool); // one that you took yourself
  const rest = () => { resetModes(); draw.setTool(restTool); };
  const finishRoute = () => {
    setRouting(null);
    setMode((m) => (m === "route" ? "move" : m));
  };
  const startPlace = (id: string) => {
    putAway();
    if (placing === id) return;
    setMode("place");
    setPlacing(id);
  };
  const startRoute = (id: string) => {
    if (routing === id) return finishRoute();
    putAway();
    setRouting(id);
    setMode("route");
    setSel({ ...noSel, units: [id] });
  };
  const addUnit = (kind: UnitKind, preset?: Preset) => {
    const again = adding?.kind === kind && !preset;
    putAway();
    if (again) return;
    clearSel();
    reveal(kind === "player" ? "crew" : "teams");
    setMode("place");
    setAdding({ kind, preset });
  };
  const placePlayer = (n: number) => {
    const one = units.mapUnits.filter((u) => u.kind === "player")[n - 1];
    if (one) startPlace(one.id);
    else if (adding?.kind !== "player") addUnit("player");
  };
  const pickUnit = (id: string) => setSel({ ...noSel, units: [id] });
  // a strategy was opened: it takes the place of everything on that map (one undo brings it back)
  const replaceMap = (map: string, data: BoardState) => {
    const put = <T extends { map: string }>(old: T[], add: T[]) => [...old.filter((x) => x.map !== map), ...add];
    apply((s) => ({ items: put(s.items, data.items), pins: put(s.pins, data.pins), circles: put(s.circles, data.circles), units: put(s.units, data.units) }));
  };
  // everything drawn on one map goes to another (a new bookmark takes the drawings that are on the screen)
  const moveMap = (from: string, to: string) => {
    const put = <T extends { map: string }>(l: T[]) => l.map((x) => (x.map === from ? { ...x, map: to } : x));
    apply((s) => ([s.items, s.pins, s.units].some((l) => l.some((x) => x.map === from)) ? { ...s, items: put(s.items), pins: put(s.pins), units: put(s.units) } : s));
  };
  // everything on this map: drawings, markers, circles, crew and rivals. One undo brings it all back.
  const clearBoard = () => {
    dropAll(); // also ends the replay
    const now = histRef.current.now;
    if (within) { const all = objectsOf(now, mapId).filter(inside); if (all.length) apply((s) => removeSel(s, mapId, toSel(all))); return; }
    if ([now.items, now.pins, now.circles, now.units].some((l) => l.some((x) => x.map === mapId))) replaceMap(mapId, { items: [], pins: [], circles: [], units: [] });
  };
  // one step back: Esc, and a right click
  const stepBack = () => {
    if (actions.current.esc?.()) return;
    if (replaying) player.stop();
    else if (carry.current) cancelCarry();
    else if (draw.armed) draw.cancel();
    else if (routing) finishRoute();
    else { putAway(); clearSel(); }
  };

  // ---------- typing on the board: a label, or the number of a checkpoint
  const openEditor = (id: string | undefined, p: Point, text: string) => {
    edDone.current = false;
    setEditor({ id, p, text });
  };
  const commitEditor = (value: string | null) => {
    if (edDone.current) return;
    edDone.current = true;
    const e = editor;
    setEditor(null);
    const text = value?.trim();
    if (!e || !text) return;
    if (e.cp) {
      const n = parseInt(text, 10);
      if (n > 0) units.setCheckpoint(e.cp.id, e.cp.i, n);
    } else if (e.id) draw.setText(e.id, text);
    else { draw.addText(e.p, text); usedOnce(); }
  };

  const tapAt = (screen: Point, pointer: string, sameCheckpoint = false) => {
    const p = toMap(screen);
    if (p.x < 0 || p.y < 0 || p.x > W || p.y > H) return;
    const now = nowMs();
    const dbl = !!lastTap.current && now - lastTap.current.t < 330 && distance(lastTap.current.p, screen) < 26;
    lastTap.current = dbl ? null : { t: now, p: screen };
    const at = { x: p.x / W, y: p.y / W };

    if (mode === "place") {
      if (adding) {
        // every tap places the next one, until Enter, Esc or the button
        pop(units.add(adding.kind, adding.preset, at));
        if (adding.preset) putAway(); // a saved name is one person
        return;
      }
      if (!placing) return;
      units.setStart(placing, at);
      pop(placing);
      // older boards can hold players that were never placed: go on with the next one
      const me = units.units.find((u) => u.id === placing);
      const next = me && !me.path.length ? units.mapUnits.find((u) => u.id !== me.id && u.kind === me.kind && !u.path.length) : undefined;
      if (next) setPlacing(next.id);
      else putAway();
      return;
    }
    if (mode === "route" && routing) {
      const u = units.units.find((o) => o.id === routing);
      if (!u) return finishRoute();
      if (!u.path.length) return units.setStart(routing, at);
      const last = u.path[u.path.length - 1];
      if (u.path.length > 1 && near({ x: last.x * W, y: last.y * W }, p, 16)) return finishRoute();
      return units.addPoint(routing, at, sameCheckpoint);
    }
    if (draw.tool === "text") return openEditor(undefined, p, "");
    if (draw.tool === "rings") { draw.addRings(snap(p, "rings", pointer, { first: true })[0]); setLinkAt(null); return usedOnce(); }
    if (draw.tool === "erase" || draw.tool === "laser") return;
    if (mode === "ruler") return setPoints((old) => [...old, p]);
    if (mode === "pin") {
      const hit = pins.find((m) => near(dot(m), p, 14));
      if (hit) return applyPins((l) => l.filter((m) => m.id !== hit.id));
      const m: Marker = { id: uid(), map: mapId, type: newType, x: p.x / W, y: p.y / H };
      applyPins((l) => [...l, m]);
      pop(m.id);
      return usedOnce();
    }
    onTap(p, dbl);
  };

  // ---------- pointer
  const getPoint = (e: { clientX: number; clientY: number }): Point => {
    const r = boxRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    actions.current.stopView?.();
    const screen = getPoint(e);
    const mouse = e.pointerType === "mouse";
    if (e.isPrimary && pointers.current.size) onPointerCancel(); // the last press never got its release: forget it
    if (mouse && e.button > 2) return run(findMouse(changes, page, e.button)); // the side buttons
    tapShift.current = e.shiftKey;
    pressed.current = null;
    panOnly.current = null;
    tap.current = pointers.current.size === 0 ? screen : null;
    pointers.current.set(e.pointerId, screen);
    // A second finger cancels whatever the first one started, so you can pinch
    if (pointers.current.size !== 1) {
      // a drawing that waits for its next tap keeps waiting while you move the map
      if (draw.armed) { draw.rest(); pinched.current = true; } else draw.cancel();
      aim.current = null;
      dragRef.current = null;
      if (!carry.current) cancelTx(); // pinching while you carry something keeps it in your hand
      laserPos.current = null;
      setMarquee(null);
      return;
    }
    pinched.current = false;
    if (held.current.down) held.current.used = true;
    // middle / right button, or Space held: a drag always moves the picture, and a click is that button's own action
    if ((mouse && e.button !== 0) || held.current.down) {
      panOnly.current = { at: screen, button: e.button };
      tap.current = null;
      return;
    }
    const p = toMap(screen);
    const tool = draw.tool;

    if (carry.current) {
      if (mouse) { dropCarry(p, true); tap.current = null; }
      return; // touch puts it down when the tap ends, so you can still pinch
    }
    if (draw.armed) { aim.current = p; return; } // it counts when you let go, so two fingers can still move the map
    if (tool === "erase") {
      erasing.current = false;
      dragRef.current = { kind: "erase" };
      if (!mouse) return; // a finger rubs out when it moves or lets go: it may be the first of two that zoom
      tap.current = null;
      return eraseAt(p);
    }
    if ((tool === "move" || tool === "select") && (mode === "move" || mode === "circle") && !replaying) {
      const add = e.shiftKey || e.ctrlKey || e.metaKey;
      // a checkpoint of a route
      const cp = add ? null : checkpointAt(p);
      // a finger with no tool moves the map, also when it lands on a drawing: a tap picks that one, and then a finger can drag it
      const swipe = e.pointerType === "touch" && tool === "move" && !carryOn;
      if (cp && swipe && !sel.units.includes(cp.id)) {
        pressed.current = { kind: "units", id: cp.id };
        return;
      }
      if (cp) {
        const now = nowMs();
        const l = lastCp.current;
        tap.current = null;
        if (l && l.id === cp.id && l.i === cp.i && now - l.t < 400) {
          lastCp.current = null;
          const u = units.units.find((o) => o.id === cp.id);
          edDone.current = false;
          const text = u ? String(checkpointOf(u, cp.i)) : "";
          // after this pointer press ends, so its default focus change does not close the box
          setTimeout(() => setEditor({ cp: { id: cp.id, i: cp.i }, p: { x: cp.x, y: cp.y }, text }));
          return;
        }
        lastCp.current = { id: cp.id, i: cp.i, t: now };
        setSel({ ...noSel, units: [cp.id] });
        dragRef.current = { kind: "cp", id: cp.id, i: cp.i, dx: cp.x - p.x, dy: cp.y - p.y };
        return beginTx();
      }
      const hit = hitAt(p, mouse ? 12 : 20);
      const grab = (loose: boolean, what: Sel) => {
        beginMove(what);
        dragRef.current = { kind: "group", from: p, moved: false, loose };
      };
      // a handle of the selected drawing resizes it (a player on top of it comes first)
      if (selItem && !add && hit?.kind !== "units") {
        const h = handlesOf(selItem, unit).find((o) => near(o, p, HANDLE * 0.9));
        if (h) {
          beginTx();
          const n = Number(h.id[1]);
          const joined = linkable(selItem.type) && !selItem.ends?.[n] ? endsAt(items, h).filter((e) => e.id !== selItem.id) : [];
          dragRef.current = { kind: "handle", id: selItem.id, h: h.id, with: joined };
          tap.current = null;
          return;
        }
      }
      if (hit && swipe && !inSel(sel, hit)) {
        pressed.current = hit;
        return;
      }
      if (hit && !hit.inside) {
        tap.current = null;
        if (add) return pickObj(hit, true); // Shift or Ctrl: in or out of the selection
        const what = inSel(sel, hit) ? sel : toSel(withGroups(objs, [hit]));
        if (what !== sel) setSel(what);
        // a player on its own moves its start; its route stays
        const one = hit.kind === "units" && countSel(what) === 1 ? unitDot(p) : null;
        if (one) {
          beginTx();
          dragRef.current = { kind: "unit", id: one.id, dx: one.x - p.x, dy: one.y - p.y };
        } else grab(false, what);
        return;
      }
      pressed.current = hit;
      // inside the frame of the selection: move all of it
      const box = hasSel && !add ? selBox() : null;
      const pad = reachPx(FRAME);
      const framed = box && p.x > box.x - pad && p.x < box.x + box.w + pad && p.y > box.y - pad && p.y < box.y + box.h + pad;
      if (selCount > 1 ? framed : hit && inSel(sel, hit)) return grab(true, sel);
      // empty ground: Select draws a box, no tool moves the picture (Shift + drag draws a box there too)
      if (tool === "select" || e.shiftKey) dragRef.current = { kind: "marquee", from: screen, how: e.altKey ? "drop" : add ? "add" : "new" };
      return;
    }
    if (tool === "laser") {
      laserPos.current = p;
      tap.current = null;
      return kickFx();
    }
    chain.current = false;
    draw.start(...snap(p, tool, e.pointerType, { first: true }));
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const screen = getPoint(e);
    // the button was let go where we could not see it (another window, a menu): end the press here
    if (e.pointerType === "mouse" && !e.buttons && pointers.current.has(e.pointerId)) onPointerUp(e);
    if (!pointers.current.has(e.pointerId)) {
      if (e.pointerType !== "mouse") return;
      const p = toMap(screen);
      if (carry.current) return moveTo(p.x - carry.current.x, p.y - carry.current.y);
      if (draw.armed) draw.move(...snap(p, draw.tool, "mouse", { from: draftFrom() }));
      else if (linkable(draw.tool) || centred(draw.tool)) snap(p, draw.tool, "mouse", { first: true }); // shows what the line would start on
      onHover?.(screen);
      if (draw.tool === "erase") {
        setCursor(p);
        // One thing at a time: a drawing first, otherwise a marker or circle
        setEraseHot(draw.probe(p, reachPx(draw.eraseSize), unit) ? null : eraseOther(p));
      } else if (cursor) setCursor(null);
      return;
    }
    onHover?.(null);
    const before = [...pointers.current.values()];
    pointers.current.set(e.pointerId, screen);
    const after = [...pointers.current.values()];
    if (tap.current && distance(tap.current, screen) > 8) tap.current = null;
    if (after.length > 1) {
      const old = distance(before[0], before[1]);
      return onMove(middle(before[0], before[1]), middle(after[0], after[1]), old ? distance(after[0], after[1]) / old : 1);
    }
    const p = toMap(screen);
    const drag = dragRef.current;
    if (panOnly.current) {
      if (panOnly.current.button >= 0 && distance(panOnly.current.at, screen) > 6) panOnly.current.button = -1; // a drag, not a click
      onMove(before[0], screen, 1);
    } else if (drag?.kind === "unit") units.setStart(drag.id, { x: (p.x + drag.dx) / W, y: (p.y + drag.dy) / W });
    else if (drag?.kind === "cp") units.movePoint(drag.id, drag.i, { x: (p.x + drag.dx) / W, y: (p.y + drag.dy) / W });
    else if (drag?.kind === "handle") {
      const ends = [{ id: drag.id, h: drag.h }, ...drag.with.map((o) => ({ id: o.id, h: `p${o.n}` }))];
      const k = drag.h === "p0" ? 2 : 0; // its other end
      const [q, id] = snap(p, selItem?.type, e.pointerType, { from: selItem ? { x: selItem.points[k], y: selItem.points[k + 1] } : undefined, not: ends.map((o) => o.id) });
      ends.forEach((o) => draw.resize(o.id, o.h, q, unit, id));
    } else if (drag?.kind === "group") {
      if (!drag.moved && distance(drag.from, p) * view.current.scale < 4) return;
      drag.moved = true;
      moveTo(p.x - drag.from.x, p.y - drag.from.y);
    } else if (drag?.kind === "marquee") setMarquee({ x0: drag.from.x, y0: drag.from.y, x1: screen.x, y1: screen.y });
    else if (drag?.kind === "erase") {
      if (tap.current) return;
      setCursor(p);
      eraseAt(p);
    } else if (laserPos.current) laserPos.current = p;
    else if (aim.current && tap.current) return; // still a tap
    else if (aim.current && chain.current) { // a drag is a line of its own, not the next one of the route
      const [q, id] = snap(aim.current, draw.tool, e.pointerType, { first: true });
      aim.current = null;
      chain.current = false;
      draw.start(q, id);
      draw.move(...snap(p, draw.tool, e.pointerType, { from: q }));
    } else if (draw.drawing && !pinched.current) draw.move(...snap(p, draw.tool, e.pointerType, { from: draftFrom() }));
    else onMove(before[0], screen, 1);
  };

  const finishMarquee = (m: Box4, how: "new" | "add" | "drop") => {
    const a = toMap({ x: Math.min(m.x0, m.x1), y: Math.min(m.y0, m.y1) });
    const b = toMap({ x: Math.max(m.x0, m.x1), y: Math.max(m.y0, m.y1) });
    const box = { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
    const inBox = (q: Point | null | undefined) => !!q && q.x >= a.x && q.x <= b.x && q.y >= a.y && q.y <= b.y;
    const found = withGroups(objs, objs.filter((o) => {
      if (o.kind === "items") { const i = items.find((x) => x.id === o.id); return !!i && caught(i, unit, box); }
      if (o.kind === "units") return inBox(spotOf(shownUnits.find((x) => x.id === o.id)));
      const m = o.kind === "pins" ? pins.find((x) => x.id === o.id) : zones.find((x) => zid(x) === o.id); // circles by their centre
      return inBox(m && dot(m));
    }));
    setSel(how === "new" ? toSel(found) : how === "add" ? addSel(objs, sel, found) : dropSel(objs, sel, found));
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const click = panOnly.current;
    panOnly.current = null;
    if (click) {
      if (click.button > 0) run(findMouse(changes, page, click.button));
      return;
    }
    const drag = dragRef.current;
    const wasTap = tap.current;
    tap.current = null;
    if (aim.current) {
      const p = wasTap ? aim.current : toMap(getPoint(e));
      aim.current = null;
      return nextPoint(p, e.pointerType);
    }
    dragRef.current = null;
    laserPos.current = null;
    if (drag?.kind === "erase" && wasTap) eraseAt(toMap(wasTap));
    erasing.current = false;
    if (drag?.kind === "marquee" && !wasTap && marquee) finishMarquee(marquee, drag.how);
    setMarquee(null);
    const made = !draw.armed && !(wasTap && draw.twoTap) && (draw.draft?.points.length ?? 0) >= 4;
    draw.finish(!!wasTap);
    if (drag?.kind === "group" && drag.moved && selItem) relink(selItem.id, e.pointerType);
    if (!carry.current) endTx();
    if (!draw.armed) setLinkAt(null);
    if (draw.tool === "erase") setCursor(null);
    if (made) return usedOnce();
    const at = getPoint(e);
    if (carry.current) {
      if (wasTap) dropCarry(toMap(at), false);
    } else if (drag?.kind === "group" && !drag.moved && !drag.loose) {
      // a tap on something: two quick ones on a text edit it
      const l = lastTap.current;
      const dbl = l && nowMs() - l.t < 380 && distance(l.p, at) < 26;
      lastTap.current = dbl ? null : { t: nowMs(), p: at };
      if (dbl && selItem?.type === "text") openEditor(selItem.id, { x: selItem.points[0], y: selItem.points[1] }, selItem.text ?? "");
      else if (carryOn) startCarry(drag.from);
    } else if (wasTap && (!drag || drag.kind === "marquee" || drag.kind === "group")) {
      const add = e.shiftKey || e.ctrlKey || e.metaKey;
      const plain = mode === "move" && (draw.tool === "move" || draw.tool === "select") && !replaying;
      if (plain && pressed.current) { // the inside of a shape, or anything under a finger
        pickObj(pressed.current, add);
        lastTap.current = { t: nowMs(), p: at }; // a second tap on a text edits it
      }
      else {
        if (plain && !add) clearSel();
        tapAt(wasTap, e.pointerType, tapShift.current);
      }
    }
  };

  const onPointerCancel = () => {
    aim.current = null;
    dragRef.current = null;
    laserPos.current = null;
    panOnly.current = null;
    erasing.current = false;
    setMarquee(null);
    setLinkAt(null);
    draw.cancel();
    if (!carry.current) endTx();
    pointers.current.clear();
    tap.current = null;
  };
  // the page is in front again: no finger is down any more
  const wake = () => { if (pointers.current.size) onPointerCancel(); };
  // the map is about to change: end whatever is being dragged or drawn, or it would land on the other one
  const dropAll = () => {
    cancelCarry();
    cancelTx();
    onPointerCancel();
    resetModes();
    setMode(mode === "pin" || mode === "ruler" ? mode : "move");
    clearSel();
  };
  const padProps = {
    onPointerDown, onPointerMove, onPointerUp, onPointerCancel,
    // the browser took the pointer away without a release
    onLostPointerCapture: (e: React.PointerEvent) => { if (pointers.current.has(e.pointerId)) onPointerCancel(); },
    // a side button with an action of its own must not also go back a page
    onMouseUp: (e: React.MouseEvent) => { if (e.button > 2 && findMouse(changes, page, e.button)) e.preventDefault(); },
    onPointerLeave: () => { draw.unhover(); setEraseHot(null); setCursor(null); onHover?.(null); },
  };

  // ---------- keyboard and mouse buttons: every action has a name, lib/keymap.ts says which key runs it
  const { changes, open: keysOpen, setOpen: setKeysOpen } = useKeymap();
  const acts: Record<string, () => unknown> = {
    away: stepBack, last: () => (busy ? putAway() : pickTool(lastTool.current)),
    undo: draw.undo, redo: draw.redo, copy: duplicateSel, all: selectAll, group: groupSel, ungroup: ungroupSel, clear: clearBoard,
    del: () => { if (!deleteSel() && points.length) setPoints((l) => l.slice(0, -1)); },
    front: () => stackSel("front"), back: () => stackSel("back"), up: () => stackSel("up"), down: () => stackSel("down"),
    rotl: () => draw.rotate(-15), rotr: () => draw.rotate(15),
    crew1: () => placePlayer(1), crew2: () => placePlayer(2), crew3: () => placePlayer(3), crew4: () => placePlayer(4),
    addCrew: () => addUnit("player"), addRival: () => addUnit("team"),
    route: () => { const one = routing ?? sel.units[0] ?? units.mapUnits[units.mapUnits.length - 1]?.id; if (one) startRoute(one); }, // no pick: the last one placed
    keys: () => setKeysOpen(!keysOpen), numbers: () => setNumbers(!numbers), carry: () => setCarryOn(!carryOn),
  };
  const run = (id?: string) => {
    if (!id) return;
    (actions.current[id] ?? acts[id] ?? (() => pickTool(id)))();
  };
  const keyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
    keyRef.current = (e) => {
      if (e.defaultPrevented) return;
      if (typing(e)) {
        if (e.key === "Escape" || e.key === "Enter") (e.target as HTMLElement).blur(); // done typing: the keys work again
        return;
      }
      if (keysOpen && e.key === "Escape") { e.preventDefault(); return setKeysOpen(false); }
      if (keysOpen && findKey(changes, page, comboOf(e)) !== "keys") return; // the window is in front
      if (e.key === "Escape") { e.preventDefault(); return stepBack(); }
      if (e.key === "Enter" && draw.armed && linkable(draw.tool)) { e.preventDefault(); return draw.cancel(); }
      if (e.key === "Enter" && (routing || mode === "place")) { e.preventDefault(); return routing ? finishRoute() : putAway(); }
      const combo = comboOf(e);
      if (combo === " ") {
        // held: drag moves the picture with any tool. Tapped: runs its own action (on key up)
        e.preventDefault();
        if (!e.repeat) { held.current = { down: true, used: pointers.current.size > 0 }; setHolding(true); }
        return;
      }
      if (combo.startsWith("Arrow") && (e.target as HTMLElement).closest("input")) return; // a slider in focus uses the arrows itself
      const id = findKey(changes, page, combo);
      if (!id) return;
      e.preventDefault();
      run(id);
    };
  });
  useEffect(() => {
    const down = (e: KeyboardEvent) => keyRef.current(e);
    const up = (e: KeyboardEvent | FocusEvent) => {
      if ("key" in e && e.key !== " ") return;
      const tapped = held.current.down && !held.current.used && "key" in e;
      held.current = { down: false, used: false };
      setHolding(false);
      if (tapped) runRef.current(findKey(changes, page, " "));
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", up);
    };
  }, [changes, page]);

  // ---------- what the page shows
  const name = adding ? adding.preset?.name ?? units.nextName(adding.kind) : units.units.find((u) => u.id === placing)?.name ?? "";
  const hint = carrying ? t.map.carryHint
    : draw.armed ? (linkable(draw.tool) && !oneUse ? t.map.chainHint : t.map.armedHint)
      : draw.tool !== "move" && draw.tool !== restTool ? (t.draw.hints as Record<string, string>)[draw.tool]
        : mode === "place" ? (adding ? t.squad.addHint : t.squad.placeHint).replace("{name}", () => name)
          : mode === "route" ? t.crew.routeHint
            : mode === "pin" ? t.map.pinHint
              : mode === "circle" ? t.map.circleHint
                : mode === "ruler" ? t.map.rulerHint
                  : null;
  // idle = the cursor while no tool is in hand
  const cursorClass = (idle: string) => (carrying ? "cursor-grabbing"
    : holding ? "cursor-grab active:cursor-grabbing"
      : draw.tool === "select" ? "cursor-default" : busy ? "cursor-crosshair" : idle);

  return {
    metric: page === "maps", // a video has no true scale: no distances, angles or times there
    has: (id: string) => has(page, id), // is this action on this page?
    space, unit, metres, draw, units, player, tl, replaying, hist, runs, items, pins, zones, zonesAll, shownUnits,
    hideSel: (what: Sel, h: boolean) => apply((s) => setHidden(s, mapId, what, h)), // in the replay
    sel, setSel, clearSel, selCount, hasSel, grouped, selItem, selUnit, selBox, deleteSel, duplicateSel, stackSel, groupSel, ungroupSel,
    toolUse, selectable: objs.length > 0,
    show, setShow, reveal, numbers, setNumbers, oneUse, setOneUse, newType, setNewType, carryOn, setCarryOn, carrying,
    mode, setMode, changeMode, points, setPoints, legs, total, resetModes, putAway, busy, using, rest, pickTool, toolOn, run,
    routing, placing, adding, startPlace, startRoute, finishRoute, addUnit, pickUnit, clearBoard, replaceMap, moveMap, dropAll,
    applyCircles, zoneStep, zSteps, cursor, eraseHot, marquee, editor, openEditor, commitEditor, linkAt,
    padProps, wake, cursorClass, hint, fxRef, kickFx, laser, born, keysOpen,
  };
}
export type Board = ReturnType<typeof useBoard>;
