"use client";

import Konva from "konva";
import NextImage from "next/image";
import { flushSync } from "react-dom";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image as KImage, Layer, Rect, Shape, Stage, Text } from "react-konva";
import nameData from "@/data/names.json";
import spawnData from "@/data/spawns.json";
import { noSel } from "@/lib/board";
import { type StoredMap, useCustomMaps } from "@/lib/customMaps";
import { exportView } from "@/lib/exportImage";
import { t } from "@/lib/i18n";
import { layerColors, layerGlyph } from "@/lib/layers";
import { maps } from "@/lib/maps";
import { usePref } from "@/lib/prefs";
import { simulateCircles } from "@/lib/simulate";
import type { Plan } from "@/lib/plans";
import { ReplayShow, replayAll } from "@/lib/replay";
import { spotInfo } from "@/lib/spawns";
import { useKept } from "@/lib/store";
import { zones } from "@/lib/zones";
import MapForm from "./MapForm";
import { BoardOverlay, BoardShapes, FxLayer, LayersWindow } from "./BoardParts";
import Icon, { IconName, paths } from "./Icons";
import { KeysWindow, useKeyText, useTip } from "./Keymap";
import MapTiles, { warmTiles } from "./MapTiles";
import { FloatWin, IconBtn, Kbd, Section, SwitchRow, TipBox, UiTip, chip } from "./MapUi";
import ReplayPanel, { Transport } from "./Replay";
import { RosterPanel } from "./Squad";
import StrategyMenu, { PlanWindow } from "./StrategyMenu";
import { StylePanel, ToolDock } from "./ToolDock";
import { Point, View, clamp, useBoard } from "./useBoard";

const nowMs = () => performance.now();
const MAP = 1000;
const MAX_PX = 16384; // deepest zoom: map shown 16384 css px wide (2x the 8192 px source)

type MapInfo = { id: string; name: string; km: number; metres: number; cell: number; url?: string; look?: string };
type Size = { width: number; height: number };
type Tab = "map" | "circles" | "crew" | "rivals" | "replay";
type Spawns = Record<string, {
  layers: {
    id: string; chance: number | null; count: number;
    groups: { name: string | null; chance?: number; count?: string; spots?: number; vehicles?: string[] }[];
  }[];
  spots: (number | null)[][];
}>;
type Tip = { x: number; y: number; title: string; info?: string; extra?: string };
const spawns = spawnData as unknown as Spawns;
const placeNames = nameData as unknown as Record<string, [string, number, number, number][]>;
const glyphCache = new Map<string, Path2D>();
const glyphPath = (name: string) => {
  let g = glyphCache.get(name);
  if (!g) glyphCache.set(name, (g = new Path2D(paths[name].join(" "))));
  return g;
};
const badgeFixed = "#e8dcc0";
const badgeDark = "#26261f";
const typed = ["vehicles", "boats"]; // spawn layers with vehicle types and chances
// The map opens filling the screen (the long side is cropped).
const coverScale = (size: Size) => Math.max(size.width, size.height) / MAP;
// You can zoom out until the whole map is a little under half the screen.
function limitScale(scale: number, size: Size) {
  const out = (Math.min(size.width, size.height) / MAP) * 0.45;
  return Math.min(Math.max(scale, out), Math.max(coverScale(size), MAX_PX / MAP));
}
function limitView(view: View, size: Size): View {
  const scale = limitScale(view.scale, size);
  // you can always drag in both directions, as long as the middle of the screen stays on the map
  const axis = (position: number, length: number) => clamp(position, length / 2 - MAP * scale, length / 2);
  return { scale, x: axis(view.x, size.width), y: axis(view.y, size.height) };
}
function centredView(size: Size): View {
  const scale = limitScale(coverScale(size), size);
  return limitView({ scale, x: (size.width - MAP * scale) / 2, y: (size.height - MAP * scale) / 2 }, size);
}
function moveView(view: View, size: Size, from: Point, to: Point, factor: number) {
  const scale = limitScale(view.scale * factor, size);
  const x = to.x - ((from.x - view.x) / view.scale) * scale;
  const y = to.y - ((from.y - view.y) / view.scale) * scale;
  return limitView({ x, y, scale }, size);
}

// A map the user uploaded: one image that fills the square (ponytail: no tiles, so very large images cost memory)
function CustomMapImage({ url }: { url: string }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    const el = new window.Image();
    el.onload = () => setImg(el);
    el.src = url;
    return () => { el.onload = null; };
  }, [url]);
  if (!img) return null;
  const s = Math.min(img.width, img.height); // maps added before MapForm.tsx made them square are cut here
  return <KImage image={img} width={MAP} height={MAP} crop={{ x: (img.width - s) / 2, y: (img.height - s) / 2, width: s, height: s }} />;
}

const lines = (step: number) => Array.from({ length: Math.round(MAP / step) + 1 }, (_, i) => i * step);

// openMap: a link to one map (/maps?map=rondo)
export default function MapViewer({ openMap, openPlan }: { openMap?: string; openPlan?: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const coordsRef = useRef<HTMLParagraphElement>(null);
  const baseRef = useRef<Konva.Layer>(null);
  const first = useRef(true);
  const sizeRef = useRef<Size>({ width: 0, height: 0 });
  const viewRef = useRef<View>({ x: 0, y: 0, scale: 1 });
  const viewRaf = useRef(0);
  const anim = useRef(0);
  const actions = useRef<Record<string, () => unknown>>({}); // this page's own actions, see lib/keymap.ts
  const tip = useTip();
  const panelKey = useKeyText("panel");
  const prevKey = useKeyText("prevMap");
  const nextKey = useKeyText("nextMap");

  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const [view, setViewState] = useState<View>({ x: 0, y: 0, scale: 1 });
  const [mapPick, setMapId] = useKept("maps:map", maps[0].id);
  const custom = useCustomMaps();
  const [mapForm, setMapForm] = useState<string | null>(null); // "" = a new map, an id = change that one
  const [mapStep, setMapStep] = useState<{ text: string; undo: () => Promise<unknown>; at: unknown } | null>(null); // the last change to your own maps, for undo
  // your own maps: 1 km grid squares, size from the upload form
  const allMaps: MapInfo[] = [...maps, ...custom.list.map((c) => ({ id: c.id, name: c.name, km: c.km, metres: c.km * 1000, cell: 1000, url: c.url }))];
  // a map of your own that is not on this device opens as the first map
  const map = allMaps.find((m) => m.id === mapPick) ?? allMaps[0];
  const mapId = map.id;

  // openMap comes from a link (/maps?map=rondo): use it once, then drop it from the address so a refresh keeps your own pick
  useEffect(() => {
    if (openMap) setMapId(openMap);
    if (openMap || openPlan) window.history.replaceState(null, "", "/maps");
  }, [openMap, openPlan, setMapId]);
  const [plans, setPlans] = useState<PlanWindow>(null); // the open window of the strategy menu
  const [named, setNamed] = useState<Record<string, string>>({});
  const [said, setSaid] = useState("");
  const [planId] = useState(openPlan); // the address is cleaned above

  const [replay, setReplay] = usePref<ReplayShow>("replay", replayAll);
  const [spawnKinds, setSpawnKinds] = usePref("spawnKinds", ["vehicles", "boats", "gliders"]);
  const [hiddenVeh, setHiddenVeh] = usePref<string[]>("hiddenVeh", []);
  const [fixedOnly, setFixedOnly] = usePref("fixedOnly", false);
  const [dockPinned, setDockPinned] = usePref("dockPinned", true);
  const [showGrid, setShowGrid] = usePref("grid", true);
  const [showNames, setShowNames] = usePref("names", true);
  const [spotTip, setSpotTip] = useState<Tip | null>(null);
  const [ui, setUi] = useState<UiTip | null>(null);
  const [diameter, setDiameter] = useState(1000);
  const [zone, setZone] = useState<number | undefined>();
  const [spawnsOn, setSpawnsOn] = usePref("spawns", false);
  const [vehOpen, setVehOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [tab, setTab] = usePref<Tab>("tab", "map");
  const [layersOpen, setLayersOpen] = useState(false);
  const [locked, setLocked] = useState(false); // not remembered: a map that will not move looks broken on the next visit
  const [cell, setCell] = useState<{ c: number; r: number } | null>(null);
  // phones and big screens each remember their own, and phones start with the panel folded
  const [wide] = useState(() => window.innerWidth >= 768 && window.innerHeight > 560);
  const [panelOpen, setPanelOpen] = usePref(wide ? "panel" : "panelPhone", wide);
  const [panelReady, setPanelReady] = useState(false);
  const [busy, setBusy] = useState(false);

  const setView = useCallback((v: View | ((o: View) => View)) => {
    viewRef.current = typeof v === "function" ? v(viewRef.current) : v;
    if (viewRaf.current) return;
    // one render per screen frame however many pointer events arrive
    viewRaf.current = requestAnimationFrame(() => {
      viewRaf.current = 0;
      setViewState(viewRef.current);
    });
  }, []);

  useEffect(() => {
    // only the map picture is graded, never the drawings on top; the browser does it on the GPU
    if (size.width > 0 && baseRef.current) baseRef.current.getNativeCanvasElement().style.filter = map.look ?? "";
  }, [map.look, size.width]);
  useEffect(() => {
    const id = setTimeout(() => setPanelReady(true), 500);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    if (!cell) return;
    const id = setTimeout(() => setCell(null), 2200);
    return () => clearTimeout(id);
  }, [cell]);

  const bigStep = (MAP * map.cell) / map.metres;
  const smallStep = bigStep / 10;
  const spawn = spawns[mapId];
  const places = placeNames[mapId]; // your own maps have none
  const mapZones = zones[mapId] ?? []; // your own maps have no verified circles
  const vehList = spawn
    ? [...new Set(spawn.layers.filter((l) => typed.includes(l.id) && spawnKinds.includes(l.id)).flatMap((l) => l.groups.flatMap((g) => g.vehicles ?? [])))]
    : [];
  const spotOn = (spot: (number | null)[]) => {
    if (!spawn || !spawnsOn) return false;
    const layer = spawn.layers[spot[2] as number];
    if (!spawnKinds.includes(layer.id)) return false;
    if (!typed.includes(layer.id)) return true;
    const g = layer.groups[(spot[4] as number | null) ?? 0] ?? layer.groups[0];
    if (fixedOnly && g.chance !== 100) return false;
    return (g.vehicles ?? []).some((v) => !hiddenVeh.includes(v));
  };
  // ---------- view: size, wheel, animation
  useEffect(() => {
    const box = boxRef.current!;
    const observer = new ResizeObserver(() => {
      const s = { width: box.clientWidth, height: box.clientHeight };
      if (!s.width || !s.height) return;
      sizeRef.current = s;
      setSize(s);
      if (first.current) setView(centredView(s));
      else setView((v) => limitView(v, s));
      first.current = false;
    });
    observer.observe(box);
    const onFull = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      observer.disconnect();
      document.removeEventListener("fullscreenchange", onFull);
    };
  }, [setView]);

  const lockedRef = useRef(false);
  useEffect(() => {
    lockedRef.current = locked;
  }, [locked]);
  useEffect(() => {
    const box = boxRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (lockedRef.current) return;
      cancelAnimationFrame(anim.current);
      const rect = box.getBoundingClientRect();
      const point = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      const factor = Math.exp(-clamp(e.deltaY, -120, 120) * (e.ctrlKey ? 0.01 : 0.0018));
      setView((v) => moveView(v, sizeRef.current, point, point, factor));
    };
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => box.removeEventListener("wheel", onWheel);
  }, [setView]);

  const animateTo = (target: View, ms = 360) => {
    cancelAnimationFrame(anim.current);
    const from = viewRef.current;
    const t0 = nowMs();
    const step = (now: number) => {
      const f = Math.min(1, (now - t0) / ms);
      const e = 1 - Math.pow(1 - f, 3);
      setView(limitView({
        x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e,
        scale: from.scale + (target.scale - from.scale) * e,
      }, sizeRef.current));
      if (f < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  };
  const zoom = (factor: number) => {
    const s = sizeRef.current;
    const centre = { x: s.width / 2, y: s.height / 2 };
    animateTo(moveView(viewRef.current, s, centre, centre, factor), 220);
  };
  const resetView = () => animateTo(centredView(sizeRef.current), 420);
  const zoomToCell = (c: number, r: number) => {
    const s = sizeRef.current;
    const scale = limitScale((Math.min(s.width, s.height) * 0.8) / bigStep, s);
    const cx = (c + 0.5) * bigStep;
    const cy = (r + 0.5) * bigStep;
    animateTo(limitView({ scale, x: s.width / 2 - cx * scale, y: s.height / 2 - cy * scale }, s));
  };
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else rootRef.current!.requestFullscreen?.();
  };

  // High quality: fresh sharp tiles for this zoom plus your drawings at the same density
  const download = async () => {
    if (busy || !stageRef.current || !baseRef.current || !b.fxRef.current) return;
    const now = new Date(), clean = (v: string) => v.replace(/[^\p{L}\p{N}]+/gu, " ").trim(); // each picture its own file: "OverZone Erangel 2026-12-25 16.35.09.jpg"
    const name = ["OverZone", clean(map.name), clean(named[mapId] ?? ""), now.toLocaleString("sv").replace(/:/g, ".")].filter(Boolean).join(" ") + ".jpg";
    setBusy(true);
    try {
      const inFolder = await exportView({
        stage: stageRef.current, hide: [baseRef.current, b.fxRef.current], mapId, picture: map.url,
        view: viewRef.current, size: sizeRef.current, name, title: named[mapId] ? `${map.name}, ${named[mapId]}` : map.name,
      });
      setSaid((inFolder ? t.folder.image : t.plans.downloaded).replace("{name}", name));
    } catch {
      setSaid(t.plans.noImage);
    } finally {
      setBusy(false);
    }
  };

  // ---------- the board itself, the same as on Map Feed
  const b = useBoard({
    page: "maps", board: "maps", mapId, metres: map.metres, view: viewRef, boxRef, actions, replay,
    onMove: (from, to, factor) => { if (!lockedRef.current) setView((v) => moveView(v, sizeRef.current, from, to, factor)); },
    onHover: (at) => (at ? hoverAt(at) : spotTip && setSpotTip(null)),
    onTap: (p, dbl) => {
      if (b.mode === "circle") return putCircle(p);
      if (b.busy && b.draw.tool !== "select") return;
      // empty map: highlight the grid square, a double tap zooms to it
      const cells = Math.round(MAP / bigStep) - 1;
      const at = { c: clamp(Math.floor(p.x / bigStep), 0, cells), r: clamp(Math.floor(p.y / bigStep), 0, cells) };
      if (dbl || (!b.hasSel && showGrid)) setCell(at);
      if (dbl) zoomToCell(at.c, at.r);
    },
  });
  const { player, tl, replaying, mode } = b;

  const putCircle = (p: Point) => {
    if (zone === undefined || diameter <= 0) return;
    let { x, y } = p;
    const prev = zone > 1 ? b.zones.find((c) => c.z === zone - 1) : undefined;
    if (prev) {
      const px = prev.x * MAP;
      const py = prev.y * MAP;
      const room = Math.max(0, ((prev.d - diameter) * MAP) / (2 * map.metres));
      const dist = Math.hypot(x - px, y - py);
      if (dist > room) {
        x = px + ((x - px) * room) / dist;
        y = py + ((y - py) * room) / dist;
      }
    }
    b.applyCircles((l) => [...l.filter((c) => !(c.map === mapId && c.z === zone)), { map: mapId, x: x / MAP, y: y / MAP, d: diameter, z: zone, m: Date.now() }]);
  };

  const hoverAt = (screen: Point) => {
    const v = viewRef.current;
    const p = { x: (screen.x - v.x) / v.scale, y: (screen.y - v.y) / v.scale };
    const reach = 13 / v.scale;
    let best: Tip | null = null;
    let bestD = reach;
    if (spawn) {
      for (const spot of spawn.spots) {
        const layer = spawn.layers[spot[2] as number];
        if (!spotOn(spot)) continue;
        const d = Math.hypot((spot[0] as number) * MAP - p.x, (spot[1] as number) * MAP - p.y);
        if (d >= bestD) continue;
        bestD = d;
        const g = layer.groups[spot[4] as number] ?? layer.groups[0];
        best = { x: screen.x, y: screen.y, ...spotInfo(layer.id, g) };
      }
    }
    {
      for (const m of b.pins) {
        const d = Math.hypot(m.x * MAP - p.x, m.y * MAP - p.y);
        if (d < bestD) {
          bestD = d;
          best = { x: screen.x, y: screen.y, title: t.markers[m.type] };
        }
      }
    }
    if (best || spotTip) setSpotTip(best);
  };

  // Where the mouse is on the map. Written straight to the page: a render for every mouse move would be slow.
  const showCoords = (e: React.PointerEvent) => {
    const el = coordsRef.current;
    if (!el || e.pointerType !== "mouse") return;
    const r = boxRef.current!.getBoundingClientRect();
    const v = viewRef.current;
    const x = (e.clientX - r.left - v.x) / v.scale / MAP;
    const y = (e.clientY - r.top - v.y) / v.scale / MAP;
    el.hidden = x < 0 || y < 0 || x >= 1 || y >= 1 || !boxRef.current!.contains(e.target as Node);
    if (el.hidden) return;
    const square = (n: number) => Math.floor((n * map.metres) / map.cell);
    const cells = [`${String.fromCharCode(65 + square(x))}${square(y) + 1}`, ...[x, y].map((n) => `${Math.round(n * map.metres)} m`)];
    el.querySelectorAll("b").forEach((c, i) => { c.textContent = cells[i]; });
  };

  const playReplay = () => {
    const at = player.get().t;
    if (at === null) { b.putAway(); b.clearSel(); }
    player.play();
  };

  // one map fades into the next, where the browser can do that
  const switchMap = (id: string) => {
    const change = () => {
      b.dropAll();
      setMapId(id);
      setZone(undefined);
      setView(centredView(sizeRef.current));
    };
    if (id === mapId || !document.startViewTransition) return change();
    document.startViewTransition(() => flushSync(change));
  };

  // your own maps. Every change can be undone, with the button in the note or with Undo itself
  const putMap = async (m: StoredMap) => {
    const from = mapId, before = await custom.put(m);
    if (!before) switchMap(m.id);
    setMapStep({
      text: (before ? t.map.mapChanged : t.map.mapAdded).replace("{name}", m.name), at: b.hist.now,
      undo: async () => { if (before) return custom.put(before); switchMap(from); await custom.remove(m.id); },
    });
  };
  const removeMap = async (id: string, name: string) => {
    const from = mapId;
    if (id === mapId) switchMap(maps[0].id);
    const before = await custom.remove(id);
    if (before) setMapStep({ text: t.map.mapRemoved.replace("{name}", name), at: b.hist.now, undo: async () => { await custom.put(before); switchMap(from); } });
  };
  const undoMap = mapStep && mapStep.at === b.hist.now ? () => { setMapStep(null); void mapStep.undo(); } : null; // after a drawing, Undo is about the drawing again
  const dock = undoMap ? { ...b, draw: { ...b.draw, canUndo: true, undo: undoMap } } : b;
  useEffect(() => {
    if (!mapStep) return;
    const id = setTimeout(() => setMapStep((s) => (s === mapStep ? { ...s, text: "" } : s)), 9000); // the note goes, Undo keeps working
    return () => clearTimeout(id);
  }, [mapStep]);

  const showPlan = (p: Plan) => {
    if (p.map !== mapId) switchMap(p.map);
    else b.dropAll();
    b.replaceMap(p.map, p.data);
    for (const k of ["drawings", "pins", "circles"] as const) b.reveal(k);
  };

  const simulate = () => {
    if (!mapZones.length) return;
    player.stop();
    b.reveal("circles");
    b.applyCircles((l) => [...l.filter((c) => c.map !== mapId), ...simulateCircles(mapId, mapZones, map.metres).map((c) => ({ ...c, m: Date.now() }))]);
  };
  const pickZone = (p: { z: number; d: number }) => {
    b.putAway();
    b.reveal("circles");
    b.setMode("circle");
    if (zone === p.z) setZone(undefined);
    else {
      setDiameter(p.d);
      setZone(p.z);
    }
  };

  // ---------- this page's own actions (the shared ones are in useBoard)
  const nextMap = (step: number) => switchMap(allMaps[(allMaps.findIndex((m) => m.id === mapId) + step + allMaps.length) % allMaps.length].id);
  useEffect(() => {
    actions.current = {
      ...(undoMap ? { undo: undoMap } : {}),
      stopView: () => cancelAnimationFrame(anim.current),
      esc: () => (layersOpen ? (setLayersOpen(false), true) : false),
      panel: () => setPanelOpen(!panelOpen), dock: () => setDockPinned(!dockPinned), layers: () => setLayersOpen(!layersOpen),
      grid: () => setShowGrid(!showGrid), names: () => setShowNames(!showNames), spawns: () => setSpawnsOn(!spawnsOn), lock: () => setLocked(!locked),
      circles: () => { b.changeMode("circle"); setTab("circles"); }, save: () => void download(), savePlan: () => setPlans("save"), openPlan: () => setPlans("open"), sharePlan: () => setPlans("share"), full: toggleFull,
      zoomIn: () => zoom(1.5), zoomOut: () => zoom(1 / 1.5), fit: resetView, prevMap: () => nextMap(-1), nextMap: () => nextMap(1),
      replay: () => (player.get().playing ? player.pause() : playReplay()),
    };
  });

  // ---------- derived UI
  const tabs: { id: Tab; label: string }[] = [
    { id: "map", label: t.map.tabMap },
    { id: "circles", label: t.map.tabZones },
    { id: "crew", label: t.crew.tab },
    { id: "rivals", label: t.rivals.tab },
    { id: "replay", label: t.map.tabReplay },
  ];
  const circleBtn = "size-9 sm:size-10";

  return (
    <div ref={rootRef} className="relative h-full min-h-0 select-none overflow-hidden bg-[#050d18]"
      onContextMenu={(e) => e.preventDefault()}
      onMouseOver={(e) => {
        const el = window.matchMedia("(hover: hover)").matches && (e.target as HTMLElement).closest<HTMLElement>("[data-tip]"); // no tips stuck after a tap
        if (!el) return setUi(null);
        const r = el.getBoundingClientRect();
        const root = rootRef.current!.getBoundingClientRect();
        setUi({ text: el.dataset.tip!, x: r.left - root.left, y: r.top - root.top, w: r.width, h: r.height, rw: root.width, rh: root.height });
      }}
      onPointerMove={showCoords}
      onMouseLeave={() => { setUi(null); if (coordsRef.current) coordsRef.current.hidden = true; }}>
      <div
        ref={boxRef}
        {...b.padProps}
        className={`absolute inset-0 touch-none overflow-hidden ${b.cursorClass(locked ? "cursor-default" : "cursor-grab active:cursor-grabbing")}`}
      >
        <Stage ref={stageRef} width={size.width} height={size.height}>
          {/* 1: the map itself */}
          <Layer ref={baseRef} listening={false} x={view.x} y={view.y} scaleX={view.scale} scaleY={view.scale}>
            <Rect width={MAP} height={MAP} fill="#1f3a2e" />
            {map.url ? <CustomMapImage url={map.url} /> : <MapTiles mapId={map.id} view={view} size={size} />}
          </Layer>

          {/* 2: grid and place names, both under everything you add */}
          <Layer listening={false} x={view.x} y={view.y} scaleX={view.scale} scaleY={view.scale}>
            {showGrid && (
              <Shape sceneFunc={(ctx) => {
                const c = (ctx as unknown as { _context: CanvasRenderingContext2D })._context;
                const fine = smallStep * view.scale >= 20;
                c.lineWidth = 1 / view.scale;
                if (fine) {
                  c.strokeStyle = "rgba(255,255,255,0.2)";
                  c.beginPath();
                  for (const p of lines(smallStep)) {
                    if (Math.abs(p / bigStep - Math.round(p / bigStep)) < 0.001) continue;
                    c.moveTo(p, 0); c.lineTo(p, MAP); c.moveTo(0, p); c.lineTo(MAP, p);
                  }
                  c.stroke();
                }
                c.strokeStyle = "rgba(255,255,255,0.5)";
                c.beginPath();
                for (const p of lines(bigStep)) { c.moveTo(p, 0); c.lineTo(p, MAP); c.moveTo(0, p); c.lineTo(MAP, p); }
                c.stroke();
              }} />
            )}
            {places && showNames && (
              <Shape sceneFunc={(ctx) => {
                const c = (ctx as unknown as { _context: CanvasRenderingContext2D })._context;
                const k = 1 / view.scale;
                c.textAlign = "center";
                c.textBaseline = "middle";
                c.lineJoin = "round";
                c.lineWidth = 3.5 * k;
                c.strokeStyle = "rgba(8,10,16,0.85)";
                c.fillStyle = "#ffffff";
                const f = Math.min(1, Math.max(0.78, view.scale / 1.4)); // the whole map on screen: smaller, so every name has room
                for (const [name, x, y, big] of places) {
                  if (!big && view.scale < 0.5) continue; // smaller than the whole map on a laptop: they would lie on top of each other
                  c.font = `600 ${(big ? 15 : 13) * f * k}px ${getComputedStyle(document.body).fontFamily}`;
                  name.split("\n").forEach((line, i, all) => { // a long one takes two lines, like on the game's own map
                    const at = y * MAP + (i - (all.length - 1) / 2) * 14 * f * k;
                    c.strokeText(line, x * MAP, at);
                    c.fillText(line, x * MAP, at);
                  });
                }
              }} />
            )}
          </Layer>

          {/* 3: everything you add */}
          <Layer listening={false} x={view.x} y={view.y} scaleX={view.scale} scaleY={view.scale}>
            {cell && showGrid && (
              <>
                <Rect x={cell.c * bigStep} y={cell.r * bigStep} width={bigStep} height={bigStep}
                  fill="rgba(255,176,32,0.14)" stroke="#ffb020" strokeWidth={2} strokeScaleEnabled={false}
                  shadowColor="#ffb020" shadowBlur={22} shadowOpacity={0.8} />
                <Text x={cell.c * bigStep + 8 / view.scale} y={cell.r * bigStep + 8 / view.scale} fontSize={16 / view.scale}
                  fontStyle="bold" fill="#ffb020" shadowColor="#000" shadowBlur={4}
                  text={`${String.fromCharCode(65 + cell.c)}${cell.r + 1}`} />
              </>
            )}

            {spawn && spawnsOn && (
              <Shape
                sceneFunc={(kctx) => {
                  const c = (kctx as unknown as { _context: CanvasRenderingContext2D })._context;
                  const k = 1 / view.scale;
                  const r = 10 * k;
                  c.font = `700 ${11 * k}px sans-serif`;
                  c.textAlign = "center";
                  c.textBaseline = "middle";
                  c.lineWidth = 1.5 * k;
                  for (const spot of spawn.spots) {
                    const [x, y, g] = spot as number[];
                    const chance = spot[3] as number | null;
                    const id = spawn.layers[g].id;
                    if (!spotOn(spot)) continue;
                    const fixed = chance === 100;
                    c.beginPath();
                    c.arc(x * MAP, y * MAP, r, 0, Math.PI * 2);
                    c.fillStyle = id === "boats" || id === "gliders" || chance == null ? layerColors[id] : fixed ? badgeFixed : badgeDark;
                    c.fill();
                    c.strokeStyle = fixed || chance == null ? "#ffffff" : badgeFixed;
                    c.stroke();
                    if (chance == null) {
                      c.save();
                      c.translate(x * MAP - 7 * k, y * MAP - 7 * k);
                      c.scale((14 / 24) * k, (14 / 24) * k);
                      c.strokeStyle = "#ffffff";
                      c.lineWidth = 2.2;
                      c.lineCap = "round";
                      c.lineJoin = "round";
                      c.stroke(glyphPath(layerGlyph[id]));
                      c.restore();
                    } else {
                      c.fillStyle = fixed && id !== "boats" && id !== "gliders" ? "#1a1a1a" : "#ffffff";
                      c.fillText(String(chance), x * MAP, y * MAP + 0.5 * k);
                    }
                  }
                }}
              />
            )}

            <BoardShapes b={b} view={view} routes={!replaying || replay.routes} routeInfo={replaying ? replay.routes : b.show.routeInfo} />
          </Layer>

          <FxLayer b={b} view={view} />
        </Stage>
      </div>

      <BoardOverlay b={b} view={view} size={size} />

      {mapForm !== null && <MapForm now={custom.list.find((m) => m.id === mapForm)} onSave={putMap} onClose={() => setMapForm(null)} />}
      {mapStep?.text && undoMap && (
        <p role="status" className="float drop-in absolute left-1/2 top-3 z-30 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-xl py-1 pl-4 pr-1 max-sm:top-[4.25rem]">
          <span className="truncate">{mapStep.text}</span>
          <button onClick={undoMap} className="glow min-h-11 rounded-lg px-3 font-bold text-accent">{t.draw.undo}</button>
        </p>
      )}
      <StrategyMenu board={b.hist.now} map={map} allMaps={allMaps} win={plans} setWin={setPlans} named={named} setNamed={setNamed} said={said} setSaid={setSaid} planId={planId} onOpen={showPlan} onAddMap={custom.put} onDownload={() => void download()} busy={busy} />

      {/* one strip at the top: the replay while it runs, or why the map does not move */}
      {replaying && tl && !(panelOpen && tab === "replay") && (
        <div className="absolute left-1/2 top-3 z-20 max-lg:top-[4.75rem] float flex w-[min(30rem,calc(100%-1.5rem))] -translate-x-1/2 items-center gap-1 rounded-2xl p-2">
          <div className="min-w-0 flex-1"><Transport player={player} tl={tl} onPlay={playReplay} /></div>
          <IconBtn icon="close" label={`${t.replay.close} (Esc)`} onClick={player.stop} />
        </div>
      )}
      {locked && !replaying && !b.routing && mode !== "place" && (
        <div className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-2 rounded-lg float py-1 pl-3 pr-1 text-sm max-md:top-16">
          <Icon name="lock" className="size-4 text-accent" /> {t.map.lockedNote}
          <button onClick={() => setLocked(false)} className="glow rounded-md bg-accent px-3 py-1 font-bold text-bg">{t.map.unlock}</button>
        </div>
      )}

      {/* Bottom dock: every tool. Pin it open, or leave it folded and hover to bring it out. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-col items-center gap-2 px-3 pb-[env(safe-area-inset-bottom)]">
        {b.hint && (
          <p className="max-w-full truncate rounded-lg border border-edge bg-black/85 px-3 py-1 text-xs text-muted">
            {b.hint}
          </p>
        )}

        <StylePanel b={b} />

        <ToolDock b={dock} pinned={dockPinned} setPinned={setDockPinned} />
      </div>

      {/* mouse only: a finger covers the spot it points at. Above the dock where that fills the row */}
      <p ref={coordsRef} hidden aria-hidden className="float pointer-events-none absolute bottom-3 left-3 z-10 flex gap-3 rounded-lg px-3 py-1.5 text-sm tabular-nums text-muted max-xl:bottom-[4.75rem] [&[hidden]]:hidden">
        <b className="min-w-6 text-accent" />
        <span>X <b className="inline-block min-w-14 text-text" /></span>
        <span>Y <b className="inline-block min-w-14 text-text" /></span>
      </p>

      {layersOpen && <LayersWindow b={b} onClose={() => setLayersOpen(false)} className="bottom-[8.5rem] right-3 max-sm:bottom-[9rem] min-[1440px]:bottom-[4.5rem]" />}

      {/* Map controls, outside the panel */}
      <div className="absolute bottom-[4.75rem] right-3 z-20 flex flex-col items-end gap-2 max-sm:bottom-[6.75rem] min-[1440px]:bottom-3">
        {/* on a wide screen it moves to the left, so the side window never covers it */}
        <div className="float flex flex-col overflow-hidden rounded-xl min-[1440px]:fixed min-[1440px]:bottom-16 min-[1440px]:left-3">
          <IconBtn icon="plus" label={tip(t.map.zoomIn, "zoomIn")} onClick={() => zoom(1.5)} />
          <IconBtn icon="minus" label={tip(t.map.zoomOut, "zoomOut")} onClick={() => zoom(1 / 1.5)} />
          <IconBtn icon="home" label={tip(t.map.reset, "fit")} onClick={resetView} />
          <IconBtn icon="full" label={tip(full ? t.map.exitFull : t.map.full, "full")} active={full} onClick={toggleFull} />
          {places && <IconBtn icon="tag" label={tip(t.map.names, "names")} active={showNames} onClick={() => setShowNames(!showNames)} />}
        </div>

        <div className="flex max-w-[calc(100vw-1.5rem)] flex-wrap justify-end gap-0.5 rounded-xl float p-1">
          <div className="relative">
            {spawn && spawnsOn && vehOpen && (
              <div className="absolute bottom-full right-0 mb-2 max-h-[min(26rem,55dvh)] w-72 max-sm:fixed max-sm:inset-x-3 max-sm:bottom-[10.5rem] max-sm:mb-0 max-sm:w-auto overflow-y-auto rounded-xl float p-3">
                <div className="mb-1 flex items-center justify-between">
                  <p className="text-xs font-bold text-muted">{t.map.spawns}</p>
                  <button onClick={() => setVehOpen(false)} aria-label={t.map.close}
                    className="glow grid size-7 place-items-center rounded-md text-muted hover:text-text">
                    <Icon name="close" className="size-4" />
                  </button>
                </div>
                {spawn.layers.map((l, n) => {
                  const on = spawnKinds.includes(l.id);
                  return (
                    <div key={l.id} className="flex items-center gap-1">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full text-white" style={{ background: layerColors[l.id] }}>
                        <Icon name={layerGlyph[l.id] as IconName} className="size-3.5" />
                      </span>
                      <SwitchRow label={`${(t.map.layerNames as Record<string, string>)[l.id]} · ${spawn.spots.filter((x) => x[2] === n).length}`} on={on}
                        toggle={() => setSpawnKinds(on ? spawnKinds.filter((x) => x !== l.id) : [...spawnKinds, l.id])} />
                      <button onClick={() => setSpawnKinds([l.id])} aria-label={`${t.map.only}: ${(t.map.layerNames as Record<string, string>)[l.id]}`}
                        className={chip(on && spawnKinds.filter((x) => spawn.layers.some((o) => o.id === x)).length === 1)}>{t.map.only}</button>
                    </div>
                  );
                })}
                {vehList.length > 0 && <>
                <p className="mt-3 border-t border-line pt-3 text-xs font-bold text-muted">{t.map.types}</p>
                <SwitchRow label={t.map.fixedOnly} on={fixedOnly} toggle={() => setFixedOnly(!fixedOnly)} />
                <div className="mt-2 flex flex-wrap gap-1">
                  {vehList.map((v) => {
                    const on = !hiddenVeh.includes(v);
                    return (
                      <button key={v} aria-pressed={on}
                        onClick={() => setHiddenVeh(on ? [...hiddenVeh, v] : hiddenVeh.filter((x) => x !== v))}
                        className={`glow rounded-lg border px-2.5 py-1 text-xs font-bold ${
                          on ? "border-accent bg-accent/15 text-text" : "border-line text-muted line-through"
                        }`}>
                        {v}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 flex gap-3 text-xs font-bold">
                  <button onClick={() => setHiddenVeh([])} className="text-link hover:underline">{t.map.all}</button>
                  <button onClick={() => setHiddenVeh(vehList)} className="text-link hover:underline">{t.map.none}</button>
                </div>
                <p className="mt-2 text-xs leading-snug text-muted">{t.map.spawnHelp}</p>
                </>}
              </div>
            )}
            <IconBtn icon="vehicle" size={circleBtn} active={spawnsOn} label={tip(t.map.spawns, "spawns")}
              onClick={() => { setSpawnsOn(!spawnsOn || !vehOpen); setVehOpen(!spawnsOn || !vehOpen); }} />
          </div>
          <IconBtn icon={locked ? "lock" : "unlock"} size={circleBtn} active={locked}
            label={tip(locked ? t.map.unlockMap : t.map.lockMap, "lock")} onClick={() => setLocked(!locked)} />
          <IconBtn icon="grab" size={circleBtn} active={b.carryOn} label={tip(t.map.carry, "carry")} onClick={() => b.setCarryOn(!b.carryOn)} />
          <IconBtn icon="grid" size={circleBtn} active={showGrid} label={tip(t.map.grid, "grid")} onClick={() => setShowGrid(!showGrid)} />
          <IconBtn icon="layers" size={circleBtn} active={layersOpen} label={tip(t.map.layers, "layers")} onClick={() => setLayersOpen(!layersOpen)} />
          <IconBtn icon="download" size={circleBtn} disabled={busy}
            label={busy ? t.map.saving : tip(t.map.download, "save")} onClick={() => void download()} />
        </div>
      </div>

      {/* Compact floating window: drag by the title, F folds it */}
      <FloatWin saveKey="zxfps.mapWin" side="right" open={panelOpen} onToggle={() => setPanelOpen(!panelOpen)}
        foldKey={panelKey} foldLabel={t.map.fold} openLabel={t.map.panel} tabs={tabs} tab={tab} onTab={(id) => setTab(id as Tab)}
        title={<span className="display truncate pl-2 text-2xl leading-none">{map.name}</span>}
        className={`transition-opacity duration-500 ${panelReady ? "opacity-100" : "pointer-events-none opacity-0"}`}>
                {tab === "map" && (
                  <Section title={t.map.tabMap}>
                    <div className="grid grid-cols-3 gap-1.5">
                      {allMaps.map((m) => (
                        <div key={m.id} className="relative">
                          <button onClick={() => switchMap(m.id)} onPointerEnter={() => { if (!m.url) warmTiles(m.id, centredView(size), size); }} aria-pressed={m.id === mapId}
                            className={`glow relative block h-20 w-full overflow-hidden rounded-lg text-left ${
                              m.id === mapId ? "outline-2 -outline-offset-2 outline-accent" : ""
                            }`}>
                            <NextImage src={m.url ?? `/tiles/${m.id}/0/0_0.webp`} unoptimized alt="" fill sizes="96px" className="object-cover" style={{ filter: m.look }} />
                            <span className="absolute inset-0 bg-linear-to-t from-bg/90 to-transparent" />
                            <span className="absolute inset-x-1.5 bottom-1">
                              <span className={`display block truncate text-lg leading-none ${m.id === mapId ? "text-accent" : "text-text"}`}>{m.name}</span>
                              <span className="block text-xs text-text">{m.km}×{m.km} km</span>
                            </span>
                          </button>
                          {m.url && (
                            <span className="absolute right-0.5 top-0.5 flex gap-0.5">
                              <button aria-label={`${t.map.changeMap}: ${m.name}`} data-tip={t.map.changeMap} onClick={() => setMapForm(m.id)}
                                  className="glow grid size-7 place-items-center rounded-md bg-bg/85 text-text hover:text-accent pointer-coarse:size-9">
                                  <Icon name="edit" className="size-4" />
                                </button>
                              <button aria-label={`${t.map.removeMap}: ${m.name}`} data-tip={t.map.removeMap} onClick={() => void removeMap(m.id, m.name)}
                                  className="glow grid size-7 place-items-center rounded-md bg-bg/85 text-text hover:text-accent pointer-coarse:size-9">
                                  <Icon name="trash" className="size-4" />
                                </button>
                            </span>
                          )}
                        </div>
                      ))}
                      <button onClick={() => setMapForm("")}
                        className="glow flex h-20 items-center justify-center gap-1 rounded-lg border border-dashed border-line px-2 py-1.5 text-xs font-bold text-muted hover:text-text">
                        <Icon name="plus" className="size-3.5" /> {t.map.addMap}
                      </button>
                    </div>
                    <p className="mt-1.5 text-xs text-muted">{prevKey && <Kbd>{prevKey}</Kbd>} {nextKey && <Kbd>{nextKey}</Kbd>} {t.map.switchMap}</p>
                  </Section>
                )}

                {tab === "circles" && (
                  <Section title={t.map.tabZones}>
                    {mapZones.length > 0 ? (
                      <div className="text-sm tabular-nums">
                        <div className="grid grid-cols-[2.25rem_minmax(0,1fr)_2.75rem_5rem_1.25rem] items-end gap-x-1 pb-2 text-xs font-bold text-muted">
                          <span className="pl-1">{t.map.zone}</span>
                          <span>{t.map.diameter}</span>
                          <span>{t.map.shown}</span>
                          <span>{t.map.closes}</span>
                          <span />
                        </div>
                        {mapZones.map((p) => (
                          <div key={p.z} onClick={() => pickZone(p)}
                            className={`grid cursor-pointer grid-cols-[2.25rem_minmax(0,1fr)_2.75rem_5rem_1.25rem] h-10 items-center gap-x-1 border-t border-line transition-colors ${
                              mode === "circle" && zone === p.z ? "bg-accent font-bold text-bg" : "hover:bg-line"
                            }`}>
                            <span className="pl-1">C{p.z}</span>
                            <span className="whitespace-nowrap">{p.d.toLocaleString("en-US")} m</span>
                            <span>{p.shown}</span>
                            <span className="whitespace-nowrap text-xs">{p.closes}</span>
                            <span className="text-right">
                              {b.zones.some((c) => c.z === p.z) && (
                                <button aria-label={`${t.map.removeCircle} C${p.z}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    b.applyCircles((l) => l.filter((c) => !(c.map === mapId && c.z === p.z)));
                                  }}
                                  className="rounded px-1 py-0.5 text-base leading-none hover:bg-black/20">
                                  ×
                                </button>
                              )}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-muted">{t.map.noZones}</p>
                    )}
                    <div className="mt-3 flex gap-2">
                      <IconBtn icon="undo" size="size-11" label={t.map.zoneUndo} disabled={!b.zSteps.undo} onClick={() => b.zoneStep(true)} />
                      <IconBtn icon="redo" size="size-11" label={t.map.zoneRedo} disabled={!b.zSteps.redo} onClick={() => b.zoneStep(false)} />
                      <button onClick={simulate} aria-label={t.map.simulate} disabled={!mapZones.length} data-tip={mapZones.length ? t.map.simulate : t.map.noSim}
                        className="glow flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-accent px-3 text-sm font-bold text-bg disabled:opacity-40">
                        <Icon name="shuffle" className="size-4" /> {t.map.simulateBtn}
                      </button>
                      <button onClick={() => b.applyCircles((l) => l.filter((c) => c.map !== mapId))}
                        data-tip={t.map.clear} aria-label={t.map.clear}
                        className="glow grid size-11 shrink-0 place-items-center rounded-lg border border-line">
                        <Icon name="trash" className="size-4" />
                      </button>
                    </div>
                  </Section>
                )}

                {tab === "crew" && (
                  <RosterPanel kind="player" b={b} />
                )}
                {tab === "rivals" && (
                  <RosterPanel kind="team" b={b} />
                )}
                {tab === "replay" && tl && (
                  <ReplayPanel player={player} tl={tl} show={replay} setShow={setReplay} board={b.hist.now} map={mapId} onPlay={playReplay}
                    onHide={(kind, id, h) => b.hideSel({ ...noSel, [kind]: [id] }, h)} onPick={(kind, id) => { b.putAway(); player.stop(); b.reveal(kind === "items" ? "drawings" : kind === "units" ? (b.hist.now.units.find((u) => u.id === id)!.kind === "player" ? "crew" : "teams") : kind); b.setSel({ ...noSel, [kind]: [id] }); }} />
                )}
      </FloatWin>

      {spotTip && !b.keysOpen && (
        <div className="pointer-events-none absolute z-30 max-w-xs rounded-lg border border-line bg-black/90 px-3 py-2 text-sm font-bold leading-snug text-text shadow-xl"
          style={{
            left: Math.min(spotTip.x + 14, Math.max(0, size.width - 320)),
            top: spotTip.y + 18 > size.height - 90 ? spotTip.y - 84 : spotTip.y + 18,
          }}>
          <div>{spotTip.title}</div>
          {spotTip.info && <div>{spotTip.info}</div>}
          {spotTip.extra && <div>{spotTip.extra}</div>}
        </div>
      )}
      <KeysWindow page="maps">
        <SwitchRow label={t.keys.oneUse} note={b.oneUse ? t.keys.oneUseOn : t.keys.oneUseOff} on={b.oneUse} toggle={() => b.setOneUse(!b.oneUse)} />
      </KeysWindow>
      {ui && <TipBox ui={ui} />}
    </div>
  );
}