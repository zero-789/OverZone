"use client";

import Konva from "konva";
import NextImage from "next/image";
import { flushSync } from "react-dom";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Group, Image as KImage, Layer, Rect, Stage, Text } from "react-konva";
import nameData from "@/data/names.json";
import spawnData from "@/data/spawns.json";
import { noSel } from "@/lib/board";
import { type StoredMap, picked, useCustomMaps } from "@/lib/customMaps";
import { exportView } from "@/lib/exportImage";
import { locale, t } from "@/lib/i18n";
import { layerColors, layerGlyph } from "@/lib/layers";
import { maps, tileUrl } from "@/lib/maps";
import { usePref } from "@/lib/prefs";
import { simulateCircles } from "@/lib/simulate";
import { type Plan, isEmpty, onMap } from "@/lib/plans";
import { ReplayShow, replayAll } from "@/lib/replay";
import { spotInfo } from "@/lib/spawns";
import { useKept } from "@/lib/store";
import { zones } from "@/lib/zones";
import MapForm from "./MapForm";
import { BoardOverlay, BoardShapes, FxLayer, LayersWindow } from "./BoardParts";
import Icon, { IconName } from "./Icons";
import { KeysWindow, useKeyText, useTip } from "./Keymap";
import MapTiles, { warmTiles } from "./MapTiles";
import { MapGrid, MapNames, MapSpawns, Place, Spawn, Spot, spotShown, typed } from "./MapLabels";
import { FloatBar, FloatWin, IconBtn, Kbd, Section, SwitchRow, TipBox, canFull, chip, useAside, useTips } from "./MapUi";
import Scroller from "./Scroller";
import ReplayPanel, { Transport } from "./Replay";
import { RosterPanel } from "./Squad";
import StrategyMenu, { PlanWindow } from "./StrategyMenu";
import { HandHint, StylePanel, ToolDock } from "./ToolDock";
import { Point, View, clamp, useBoard } from "./useBoard";
import { useLightMove } from "./useLightMove";
import { useToolPage } from "./useToolPage";

const nowMs = () => performance.now();
const MAP = 1000;
const MAX_PX = 16384; // deepest zoom: map shown 16384 css px wide (2x the 8192 px source)

type MapInfo = { id: string; name: string; km: number; metres: number; cell: number; url?: string };
type Size = { width: number; height: number };
type Tab = "map" | "circles" | "crew" | "rivals" | "replay";
type Tip = { x: number; y: number; title: string; info?: string; extra?: string };
const spawns = spawnData as unknown as Record<string, Spawn>;
const placeNames = nameData as unknown as Record<string, Place[]>;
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


// openMap: a link to one map (/maps?map=rondo)
export default function MapViewer({ openMap, openPlan }: { openMap?: string; openPlan?: string }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const { ui, tips } = useTips(rootRef);
  const boxRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const styleRef = useRef<HTMLDivElement>(null);
  const coordsRef = useRef<HTMLParagraphElement>(null);
  const baseRef = useRef<Konva.Group>(null); // the map picture alone, left out of a saved image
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
  const [mapForm, setMapForm] = useState<string | null>(picked.file ? "" : null); // "" = a new map, an id = change that one
  const [mapStep, setMapStep] = useState<{ text: string; undo: () => Promise<unknown>; at: unknown } | null>(null); // the last change to your own maps, for undo
  // your own maps: 1 km grid squares, size from the upload form
  const allMaps: MapInfo[] = [...maps, ...custom.list.map((c) => ({ id: c.id, name: c.name, km: c.km, metres: c.km * 1000, cell: 1000, url: c.url }))];
  // a map of your own that is not on this device opens as the first map
  const map = allMaps.find((m) => m.id === mapPick) ?? allMaps[0];
  const mapId = map.id;
  // opened from Saved, but its picture is not on this device: ask for it instead of showing the drawings' map as Erangel
  const [wanted, setWanted] = useState(openMap);
  const lost = custom.ready && wanted?.startsWith("custom-") && !allMaps.some((m) => m.id === wanted) ? wanted : undefined;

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
  const [dockPinned, setDockPinned] = usePref("dockPinned", true);
  const [showGrid, setShowGrid] = usePref("grid", true);
  const [showNames, setShowNames] = usePref("names", true);
  const [spotTip, setSpotTip] = useState<Tip | null>(null);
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
    const id = setTimeout(() => setPanelReady(true), 500);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => {
    if (!cell) return;
    const id = setTimeout(() => setCell(null), 2200);
    return () => clearTimeout(id);
  }, [cell]);

  const bigStep = (MAP * map.cell) / map.metres;
  const spawn = spawns[mapId];
  const places = placeNames[mapId]; // your own maps have none
  const mapZones = zones[mapId] ?? []; // your own maps have no verified circles
  const vehList = spawn
    ? [...new Set(spawn.layers.filter((l) => typed.includes(l.id) && spawnKinds.includes(l.id)).flatMap((l) => l.groups.flatMap((g) => g.vehicles ?? [])))]
    : [];
  const spotOn = (spot: Spot) => !!spawn && spawnsOn && spotShown(spawn, spot, spawnKinds, hiddenVeh);
  const everything = !!spawn && !hiddenVeh.length && spawn.layers.every((l) => spawnKinds.includes(l.id));
  useLightMove(stageRef, view);
  // on a narrow screen the colours fill the row: the map buttons go above them (--lift)
  useEffect(() => {
    const el = styleRef.current!;
    const ro = new ResizeObserver(() => rootRef.current?.style.setProperty("--lift", `${el.offsetHeight && el.offsetHeight + 8}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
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
    const clean = (v: string) => v.replace(/[^\p{L}\p{N}]+/gu, " ").trim(); // "OverZone Erangel 2026-12-25.jpg"; a second one that day gets a number
    const name = ["OverZone", clean(map.name), clean(named[mapId] ?? ""), new Date().toLocaleDateString("en-CA")].filter(Boolean).join(" ") + ".jpg";
    setBusy(true);
    try {
      const inFolder = await exportView({
        stage: stageRef.current, hide: [baseRef.current, b.fxRef.current], mapId, picture: map.url,
        view: viewRef.current, size: sizeRef.current, name, title: named[mapId] ? `${map.name}, ${named[mapId]}` : map.name,
      });
      setSaid((inFolder ? t.folder.image : t.plans.downloaded).replace("{name}", () => inFolder || name));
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
  const playing = useSyncExternalStore(player.subscribe, () => player.get().playing);
  const phone = size.width < 640; // room for one window at a time
  const aside = useAside(panelOpen, setPanelOpen, replaying || (phone && b.using)), panelShown = aside.shown;
  useToolPage(stageRef, () => {
    b.wake();
    cancelAnimationFrame(viewRaf.current);
    viewRaf.current = 0; // else setView waits for a frame that never comes, and the map stands still
    setViewState({ ...viewRef.current });
  });
  useEffect(() => () => { cancelAnimationFrame(viewRaf.current); viewRaf.current = 0; cancelAnimationFrame(anim.current); }, []);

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
    aside.again(); // you want to see it: the windows go out of the way
    setVehOpen(false);
    setLayersOpen(false);
    player.play();
  };

  // one map fades into the next, where the browser can do that
  const switchMap = (id: string) => {
    setWanted(undefined);
    const change = () => {
      b.dropAll();
      b.rest();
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
      text: (before ? t.map.mapChanged : t.map.mapAdded).replace("{name}", () => m.name), at: b.hist.now,
      undo: async () => { if (before) return custom.put(before); switchMap(from); await custom.remove(m.id); },
    });
  };
  const removeMap = async (id: string, name: string) => {
    const from = mapId;
    if (id === mapId) switchMap(maps[0].id);
    const before = await custom.remove(id);
    if (before) setMapStep({ text: (isEmpty(onMap(b.hist.now, id)) ? t.map.mapRemoved : t.map.mapRemovedKept).replace("{name}", () => name), at: b.hist.now, undo: async () => { await custom.put(before); switchMap(from); } });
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
    setWanted(p.map);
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
      panel: aside.flip, dock: () => setDockPinned(!dockPinned), layers: () => setLayersOpen(!layersOpen),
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
  const zoomPair = (
    <>
      <IconBtn icon="plus" label={tip(t.map.zoomIn, "zoomIn")} onClick={() => zoom(1.5)} />
      <IconBtn icon="minus" label={tip(t.map.zoomOut, "zoomOut")} onClick={() => zoom(1 / 1.5)} />
    </>
  );
  const homeBtn = <IconBtn icon="home" label={tip(t.map.reset, "fit")} onClick={resetView} />;
  const fullBtn = canFull() && <IconBtn icon="full" label={tip(full ? t.map.exitFull : t.map.full, "full")} active={full} onClick={toggleFull} />;
  const namesBtn = places && <IconBtn icon="tag" label={tip(t.map.names, "names")} active={showNames} onClick={() => setShowNames(!showNames)} />;

  return (
    <div ref={rootRef} data-watch={(playing && !panelShown) || undefined} className="relative h-full min-h-0 select-none overflow-hidden bg-[#050d18]"
      onContextMenu={(e) => e.preventDefault()}
      {...tips}
      onPointerMove={showCoords}
      onMouseLeave={() => { tips.onMouseLeave(); if (coordsRef.current) coordsRef.current.hidden = true; }}>
      <div
        ref={boxRef}
        {...b.padProps}
        className={`absolute inset-0 touch-none overflow-hidden ${b.cursorClass(locked ? "cursor-default" : "cursor-grab active:cursor-grabbing")}`}
      >
        <Stage ref={stageRef} width={size.width} height={size.height}>
          {/* 1: the map itself, and on it the grid, place names and spawns, all under everything you add. One layer: each one is a whole screen of pixels for a phone */}
          <Layer listening={false} x={view.x} y={view.y} scaleX={view.scale} scaleY={view.scale}>
            <Group ref={baseRef}>
              <Rect width={MAP} height={MAP} fill="#1f3a2e" />
              {map.url ? <CustomMapImage url={map.url} /> : <MapTiles mapId={map.id} view={view} size={size} />}
            </Group>
            {showGrid && <MapGrid scale={view.scale} step={bigStep} />}
            {places && showNames && <MapNames places={places} scale={view.scale} />}
            {spawn && spawnsOn && <MapSpawns spawn={spawn} scale={view.scale} kinds={spawnKinds} hidden={hiddenVeh} />}
          </Layer>

          {/* 2: everything you add */}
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

            <BoardShapes b={b} view={view} routes={!replaying || replay.routes} />
          </Layer>

          <FxLayer b={b} view={view} />
        </Stage>
      </div>

      <BoardOverlay b={b} view={view} size={size} />

      {(mapForm !== null || lost) && <MapForm now={custom.list.find((m) => m.id === mapForm)} lost={lost} onSave={putMap} onClose={() => { picked.file = undefined; setMapForm(null); setWanted(undefined); }} />}
      {mapStep?.text && undoMap && (
        <p role="status" className="float drop-in absolute left-1/2 top-3 z-30 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-xl py-1 ps-4 pe-1 max-sm:top-[4.25rem]">
          <span className="min-w-0 break-words">{mapStep.text}</span>
          <button onClick={undoMap} className="glow min-h-11 rounded-lg px-3 font-bold text-accent">{t.draw.undo}</button>
        </p>
      )}
      <StrategyMenu board={b.hist.now} map={map} allMaps={allMaps} win={plans} setWin={setPlans} named={named} setNamed={setNamed} said={said} setSaid={setSaid} planId={planId} onOpen={showPlan} onAddMap={custom.put} onDownload={() => void download()} busy={busy} />

      {/* one strip at the top: the replay while it runs, or why the map does not move */}
      {replaying && tl && !(panelShown && tab === "replay") && (
        <FloatBar saveKey="zxfps.replayBar" className="absolute left-1/2 top-3 z-30 max-lg:top-[4.75rem] float flex w-[min(31rem,calc(100%-1.5rem))] -translate-x-1/2 items-center gap-1 rounded-2xl p-2 ps-0.5 max-sm:py-0.5 max-sm:pe-0.5 short:py-0.5">
          <div className="min-w-0 flex-1"><Transport slim player={player} tl={tl} onPlay={playReplay} /></div>
          <IconBtn icon="close" label={`${t.replay.close} (Esc)`} onClick={player.stop} />
        </FloatBar>
      )}
      {locked && !replaying && !b.routing && mode !== "place" && (
        <div className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-2 rounded-lg float py-1 ps-3 pe-1 text-sm max-md:top-16">
          <Icon name="lock" className="size-4 text-accent" /> {t.map.lockedNote}
          <button onClick={() => setLocked(false)} className="glow rounded-md bg-accent px-3 py-1 font-bold text-bg">{t.map.unlock}</button>
        </div>
      )}

      {/* Bottom dock: every tool. Pin it open, or leave it folded and hover to bring it out. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 has-[[role=dialog]]:z-40 flex flex-col items-center gap-2 px-3 pb-[env(safe-area-inset-bottom)]">
        <div ref={styleRef} data-bars className="flex max-w-full flex-col items-center gap-2 empty:hidden">
          <HandHint b={b} />
          <StylePanel b={b} />
        </div>
        <ToolDock b={dock} pinned={dockPinned} setPinned={setDockPinned} />
      </div>

      {/* mouse only: a finger covers the spot it points at. Above the dock where that fills the row */}
      <p ref={coordsRef} hidden aria-hidden className="float pointer-events-none absolute bottom-3 left-3 z-10 flex gap-3 rounded-lg px-3 py-1.5 text-sm tabular-nums text-muted max-xl:bottom-[4.75rem] [&[hidden]]:hidden">
        <b className="min-w-6 text-accent" />
        <span>X <b className="inline-block min-w-14 text-text" /></span>
        <span>Y <b className="inline-block min-w-14 text-text" /></span>
      </p>

      {layersOpen && <LayersWindow b={b} onClose={() => setLayersOpen(false)} className="bottom-[calc(8.25rem+var(--lift,0px)+env(safe-area-inset-bottom))] pointer-coarse:bottom-[calc(9.25rem+var(--lift,0px)+env(safe-area-inset-bottom))] right-3 sm:portrait:right-16 min-[1440px]:right-3! max-h-[min(26rem,calc(100dvh-16rem-var(--lift,0px)))] min-[1440px]:bottom-[4.5rem]" />}

      {/* Map controls, outside the panel */}
      <div className={`absolute bottom-[calc(4.5rem+var(--lift,0px)+env(safe-area-inset-bottom))] pointer-coarse:bottom-[calc(5.125rem+var(--lift,0px)+env(safe-area-inset-bottom))] right-3 flex flex-col items-end gap-2 min-[1440px]:bottom-3 ${vehOpen ? "z-30" : "z-20"}`}>
        {/* on a wide screen or a phone on its side it moves to the left, so the side window never covers it */}
        <div data-map-tools className="float flex flex-col overflow-hidden rounded-xl max-sm:hidden min-[1440px]:fixed min-[1440px]:bottom-16 min-[1440px]:left-3 max-[1439px]:landscape:fixed max-[1439px]:landscape:bottom-[7.5rem] max-[1439px]:landscape:left-[calc(0.75rem+env(safe-area-inset-left))] max-[1439px]:landscape:short:bottom-[4.75rem] max-[1439px]:landscape:pointer-coarse:bottom-[calc(5.125rem+var(--lift,0px)+env(safe-area-inset-bottom))]!">
          <span className="contents short:pointer-coarse:hidden">{zoomPair}</span>{homeBtn}{fullBtn}{namesBtn}
        </div>

            {spawn && spawnsOn && vehOpen && (
          <div className={`absolute bottom-[3.5rem] pointer-coarse:bottom-[4rem] right-0 max-h-[min(26rem,calc(100dvh-16rem-var(--lift,0px)))] w-72 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-xl float p-3 ${panelShown ? "sm:right-[19.25rem]" : "sm:portrait:right-12 min-[1440px]:right-0"}`}>
            <div className="mb-1 flex items-center justify-between">
              <p className="text-xs font-bold text-muted">{t.map.spawns}</p>
              <button onClick={() => setVehOpen(false)} aria-label={t.map.close}
                className="glow grid size-7 place-items-center rounded-md text-muted hover:text-text">
                <Icon name="close" className="size-4" />
              </button>
            </div>
            <button aria-pressed={everything} onClick={() => { setSpawnKinds(everything ? [] : Object.keys(t.map.layerNames)); setHiddenVeh([]); }}
              className={`glow mb-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border px-3 text-sm font-bold ${everything ? "border-accent bg-accent text-bg" : "border-accent text-text"}`}>
              <Icon name={everything ? "eyeOff" : "eye"} className="size-5" /> {everything ? t.map.hideAll : t.map.showAll}
            </button>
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
        <div data-bars className="max-w-[calc(100vw-1.5rem)] rounded-xl float p-1">
          <Scroller>
          <span className="flex gap-0.5 border-e border-line pe-0.5 sm:hidden">{homeBtn}{namesBtn}</span>
            <IconBtn icon="vehicle" size={circleBtn} active={spawnsOn} label={tip(t.map.spawns, "spawns")}
              onClick={() => { const open = !spawnsOn || !vehOpen; setSpawnsOn(open); setVehOpen(open); if (open && phone) setPanelOpen(false); }} />
          <IconBtn icon={locked ? "lock" : "unlock"} size={circleBtn} active={locked}
            label={tip(locked ? t.map.unlockMap : t.map.lockMap, "lock")} onClick={() => setLocked(!locked)} />
          <IconBtn icon="grab" size={circleBtn} active={b.carryOn} label={tip(t.map.carry, "carry")} onClick={() => b.setCarryOn(!b.carryOn)} />
          <IconBtn icon="grid" size={circleBtn} active={showGrid} label={tip(t.map.grid, "grid")} onClick={() => setShowGrid(!showGrid)} />
          <IconBtn icon="layers" size={circleBtn} active={layersOpen} label={tip(t.map.layers, "layers")} onClick={() => { setLayersOpen(!layersOpen); setVehOpen(false); }} />
          {/* phones pinch, so the zoom buttons come last there */}
          <span className="flex gap-0.5 border-s border-line ps-0.5 sm:hidden">{fullBtn}{zoomPair}</span>
          </Scroller>
        </div>
      </div>

      {/* Compact floating window: drag by the title, F folds it */}
      <FloatWin saveKey="zxfps.mapWin" side="right" open={panelShown} onToggle={() => { aside.flip(); if (phone) setVehOpen(false); }}
        foldKey={panelKey} foldLabel={t.map.fold} openLabel={t.map.panel} tabs={tabs} tab={tab} onTab={(id) => setTab(id as Tab)}
        title={<span className="display truncate ps-2 text-2xl leading-normal max-sm:text-xl">{map.name}</span>}
        className={`transition-opacity duration-500 ${panelReady ? "opacity-100" : "pointer-events-none opacity-0"}`}>
                {tab === "map" && (
                  <Section title={t.map.tabMap}>
                    <div className="grid grid-cols-3 gap-1.5">
                      {allMaps.map((m) => (
                        <div key={m.id} className="relative">
                          <button onClick={() => switchMap(m.id)} onPointerEnter={() => { if (!m.url) warmTiles(m.id, centredView(size), size); }} aria-pressed={m.id === mapId}
                            className={`glow relative block h-20 w-full overflow-hidden rounded-lg text-start ${
                              m.id === mapId ? "outline-2 -outline-offset-2 outline-accent" : ""
                            }`}>
                            <NextImage src={m.url ?? tileUrl(m.id, 0, 0, 0)} unoptimized alt="" fill sizes="96px" className="object-cover" />
                            <span className="absolute inset-0 bg-linear-to-t from-bg/90 to-transparent" />
                            <span className="absolute inset-x-1.5 bottom-1">
                              <span className={`display block truncate text-lg leading-tight ${m.id === mapId ? "text-accent" : "text-text"}`}>{m.name}</span>
                              <span className="block text-xs text-text"><bdi>{m.km}×{m.km} km</bdi></span>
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
                    <p className="mt-1.5 text-xs text-muted pointer-coarse:hidden">{prevKey && <Kbd>{prevKey}</Kbd>} {nextKey && <Kbd>{nextKey}</Kbd>} {t.map.switchMap}</p>
                  </Section>
                )}

                {tab === "circles" && (
                  <Section title={t.map.tabZones}>
                    {mapZones.length > 0 ? (
                      <div className="text-sm tabular-nums">
                        <div className="grid grid-cols-[2.25rem_minmax(0,1fr)_2.75rem_5rem_1.25rem] items-end gap-x-1 pb-2 text-xs font-bold text-muted">
                          <span className="ps-1">{t.map.zone}</span>
                          <span>{t.map.diameter}</span>
                          <span>{t.map.shown}</span>
                          <span>{t.map.closes}</span>
                          <span />
                        </div>
                        {mapZones.map((p) => (
                          <div key={p.z} onClick={() => pickZone(p)}
                            className={`grid cursor-pointer grid-cols-[2.25rem_minmax(0,1fr)_2.75rem_5rem_1.25rem] h-10 pointer-coarse:h-11 items-center gap-x-1 border-t border-line transition-colors ${
                              mode === "circle" && zone === p.z ? "bg-accent font-bold text-bg" : "hover:bg-line"
                            }`}>
                            <span className="ps-1">C{p.z}</span>
                            <span className="whitespace-nowrap"><bdi>{p.d.toLocaleString(locale("en-US"))} m</bdi></span>
                            <span>{p.shown}</span>
                            <span className="whitespace-nowrap text-xs">{p.closes}</span>
                            <span className="text-end">
                              {b.zones.some((c) => c.z === p.z) && (
                                <button aria-label={t.map.removeCircle.replace("{n}", String(p.z))}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    b.applyCircles((l) => l.filter((c) => !(c.map === mapId && c.z === p.z)));
                                  }}
                                  className="rounded px-1 py-0.5 text-base leading-none hover:bg-black/20 pointer-coarse:-ms-6 pointer-coarse:text-end">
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