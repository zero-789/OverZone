"use client";

/* eslint-disable react-hooks/refs -- the refs handed on here are only read in handlers, effects and message events */

import type Konva from "konva";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Layer, Stage } from "react-konva";
import type { Rect } from "@/lib/vod";
import type { Space } from "@/lib/board";
import type { Page } from "@/lib/keymap";
import { t } from "@/lib/i18n";
import { usePref } from "@/lib/prefs";
import { UnitKind } from "@/lib/units";
import { BoardOverlay, BoardShapes, FxLayer, LayersWindow } from "./BoardParts";
import { KeysWindow, useTip } from "./Keymap";
import { IconBtn, SwitchRow, TipBox, canFull, useTips } from "./MapUi";
import { RosterPanel } from "./Squad";
import { HandHint, StylePanel, ToolDock } from "./ToolDock";
import { Board, Point, View, clamp, useBoard } from "./useBoard";
import { useLightMove } from "./useLightMove";
import { useToolPage } from "./useToolPage";

type Size = { width: number; height: number };
type Zoom = { z: number; px: number; py: number };
export type Bars = { size: Size; pinned: boolean };
// Where the picture stands before any zoom: the part of the window it belongs to, and the part of the drawing space it shows
export type Frame = { area: Rect; part: Rect; cover?: boolean; under?: boolean }; // cover: fills the area and crops the long side, else all of it shows. under: the tools lie on it, so they step aside while it plays and the mouse rests
export type Zooming = { zoom: number; zoomBy: (f: number) => void; resetZoom: () => void };
export type Place = Bars & { view: View; zoom: number }; // the picture right now. view / zoom = without the zoom

const baseOf = ({ area, part, cover }: Frame) => (cover ? Math.max : Math.min)(area.w / part.w, area.h / part.h);
// the zoomed picture stays over its area: pan is limited to the part that sticks out
const clampPan = (p: number, len: number, full: number) => { const most = Math.max(0, (full - len) / 2); return clamp(p, -most, most); };
// Zoom steps are kept as offsets from the middle, so a resized window keeps what you were looking at.
function viewOf(f: Frame, v: Zoom): View {
  const scale = baseOf(f) * v.z, w = f.part.w * scale, h = f.part.h * scale;
  return {
    x: f.area.x + (f.area.w - w) / 2 + clampPan(v.px, f.area.w, w) - f.part.x * scale,
    y: f.area.y + (f.area.h - h) / 2 + clampPan(v.py, f.area.h, h) - f.part.y * scale, scale,
  };
}

// Video under the Maps tools (useBoard): tournament games (StreamBoard) and your own recordings (VodReview).
// They bring the picture, where it stands and the player bar; zoom, keys, tool bar and windows are here.
// Watch = no tool: wheel zooms, drag pans when zoomed, a click on nothing does onTap.
// No distances or angles here: a video has no true scale.
export default function VideoBoard({ page, board, mapId = board, space, metres, within, frame, frameKey = "", picture, covers, onTap, own, playing, moving, lead, player, onPanel, onBusy, overlay, onBoard, rootProps }: {
  page: Page; board: string; mapId?: string; space: Space; metres: number; within?: Rect;
  frame: (b: Bars) => Frame; frameKey?: string; // another key = another picture: the zoom starts over
  picture: (p: Place) => React.ReactNode; // under the drawings, takes no clicks
  covers?: (p: Place) => React.ReactNode; // over them
  onTap: (p: Point) => void; own: Record<string, () => unknown>; // the page's own actions, see lib/keymap.ts
  playing: boolean; // there is a player bar, so the tools stand above it
  moving?: boolean; // the video runs now
  lead: (b: Board) => React.ReactNode; player: (z: Zooming) => React.ReactNode;
  onPanel: () => void; onBusy: (busy: boolean) => void; // a tool is in hand on a phone
  overlay?: (roster: (kind: UnitKind) => React.ReactNode, p: Place) => React.ReactNode;
  onBoard?: (b: Board) => void; // after every render: for a page that changes the board itself
  rootProps?: React.HTMLAttributes<HTMLDivElement>;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const { ui, tips } = useTips(rootRef);
  const boxRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const actions = useRef<Record<string, () => unknown>>({}); // this page's own actions, see lib/keymap.ts
  const viewRef = useRef<View>({ x: 0, y: 0, scale: 1 });
  const zoomRef = useRef<Zoom>({ z: 1, px: 0, py: 0 });
  const tip = useTip();
  const [zoom, setZoomState] = useState<Zoom>(zoomRef.current);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [full, setFull] = useState(false);
  const [pinned, setPinned] = usePref("feedDockPinned", true);
  const [layersOpen, setLayersOpen] = useState(false);
  const frameNow = frame({ size, pinned });
  const view = viewOf(frameNow, zoom);
  useLayoutEffect(() => { viewRef.current = view; });
  useLightMove(stageRef, view);

  const setZoom = (z: Zoom) => {
    zoomRef.current = z;
    viewRef.current = viewOf(frameNow, z); // more pointer events can come before the next render
    setZoomState(z);
  };
  // drag, pinch and wheel: the point that was at `from` goes to `to`
  const moveView = (from: Point, to: Point, factor: number) => {
    const v = viewRef.current;
    const z = clamp(zoomRef.current.z * factor, 1, 4);
    const scale = (v.scale / zoomRef.current.z) * z;
    const { area, part } = frameNow, w = scale * part.w, h = scale * part.h;
    setZoom({
      z, px: clampPan(to.x - ((from.x - v.x) / v.scale - part.x) * scale - area.x - (area.w - w) / 2, area.w, w),
      py: clampPan(to.y - ((from.y - v.y) / v.scale - part.y) * scale - area.y - (area.h - h) / 2, area.h, h),
    });
  };
  const centre = { x: frameNow.area.x + frameNow.area.w / 2, y: frameNow.area.y + frameNow.area.h / 2 };
  const zoomBy = (f: number) => moveView(centre, centre, f);
  const resetZoom = () => setZoom({ z: 1, px: 0, py: 0 });
  useLayoutEffect(() => { const { z, px, py } = zoomRef.current; if (z !== 1 || px || py) resetZoom(); }, [frameKey]); // eslint-disable-line react-hooks/exhaustive-deps -- before it is painted

  const b = useBoard({
    page, board, mapId, space, metres, within,
    view: viewRef, boxRef, actions, onMove: moveView,
    onTap: (p) => { if ((!b.busy || b.draw.tool === "select") && !b.hasSel) onTap(p); },
  });
  useEffect(() => onBoard?.(b));

  useToolPage(stageRef, b.wake);
  const covered = b.using && size.width < 640;
  useEffect(() => { onBusy(covered); }, [covered]); // eslint-disable-line react-hooks/exhaustive-deps -- only when it changes

  useEffect(() => {
    const box = boxRef.current!;
    const ro = new ResizeObserver(() => setSize({ width: box.clientWidth, height: box.clientHeight }));
    ro.observe(box);
    const onFull = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFull);
    return () => { ro.disconnect(); document.removeEventListener("fullscreenchange", onFull); };
  }, []);
  const wheelRef = useRef((e: WheelEvent) => { void e; });
  useEffect(() => {
    wheelRef.current = (e) => {
      const r = boxRef.current!.getBoundingClientRect();
      const at = { x: e.clientX - r.left, y: e.clientY - r.top };
      moveView(at, at, Math.exp(-clamp(e.deltaY, -120, 120) * (e.ctrlKey ? 0.01 : 0.002)));
    };
  });
  useEffect(() => {
    const box = boxRef.current!;
    const on = (e: WheelEvent) => { e.preventDefault(); wheelRef.current(e); };
    box.addEventListener("wheel", on, { passive: false });
    return () => box.removeEventListener("wheel", on);
  }, []);

  const [idle, setIdle] = useState(false), under = !!frameNow.under;
  useEffect(() => {
    if (!under) return;
    const root = rootRef.current!;
    let timer = 0;
    const rest = () => { if (root.querySelector("[data-bars]:hover, [data-bars] :focus-visible, [role=dialog]")) wake(); else setIdle(true); };
    const wake = () => { window.clearTimeout(timer); setIdle(false); if (moving) timer = window.setTimeout(rest, 2500); };
    const move = (e: PointerEvent) => { if (e.buttons && boxRef.current!.contains(e.target as Node)) { window.clearTimeout(timer); setIdle(true); } else wake(); }; // a line can go on below the tools
    wake();
    root.addEventListener("pointermove", move);
    root.addEventListener("pointerup", wake);
    window.addEventListener("keydown", wake);
    return () => { window.clearTimeout(timer); root.removeEventListener("pointermove", move); root.removeEventListener("pointerup", wake); window.removeEventListener("keydown", wake); };
  }, [under, moving]);

  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else rootRef.current!.requestFullscreen?.();
  };
  useEffect(() => {
    actions.current = {
      esc: () => (layersOpen ? (setLayersOpen(false), true) : false),
      panel: onPanel, dock: () => setPinned(!pinned), layers: () => setLayersOpen(!layersOpen),
      zoomIn: () => zoomBy(1.25), zoomOut: () => zoomBy(1 / 1.25), fit: resetZoom, full: toggleFull,
      ...own,
    };
  });
  const place = { view, zoom: zoom.z, size, pinned };

  return (
    <div ref={rootRef} tabIndex={-1} data-idle={under ? idle : undefined} className="relative h-full min-h-0 select-none overflow-hidden bg-black outline-none"
      onContextMenu={(e) => e.preventDefault()}
      {...tips} {...rootProps}>
      <div className="absolute inset-0 overflow-hidden">
        {size.width > 0 && picture(place)}
        {/* the pad takes every click (a video never gets focus), so wheel zoom and the keys always work */}
        <div ref={boxRef} {...b.padProps}
          className={`absolute inset-0 z-10 touch-none ${b.cursorClass(zoom.z > 1 ? "cursor-grab active:cursor-grabbing" : "cursor-default")}`}>
          {size.width > 0 && (
            <Stage ref={stageRef} width={size.width} height={size.height}>
              <Layer listening={false} x={view.x} y={view.y} scaleX={view.scale} scaleY={view.scale}>
                <BoardShapes b={b} view={view} />
              </Layer>
              <FxLayer b={b} view={view} />
            </Stage>
          )}
        </div>
      </div>

      {size.width > 0 && covers?.(place)}
      <BoardOverlay b={b} view={view} size={size} />
      {overlay?.((kind) => <RosterPanel kind={kind} b={b} />, place)}

      {player({ zoom: zoom.z, zoomBy, resetZoom })}

      {/* Bottom dock, same as Maps: hint, style panel, tools. Above the player bar. */}
      <div className={`pointer-events-none absolute inset-x-0 ${playing ? "bottom-[4.75rem] max-[799px]:bottom-[8rem] max-[799px]:pointer-fine:bottom-[7rem] thumb:bottom-[7.5rem]" : "bottom-3"} z-20 has-[[role=dialog]]:z-40 flex flex-col items-center gap-2 px-3 pb-[env(safe-area-inset-bottom)]`}>
        <div data-bars className="flex max-w-full flex-col items-center gap-2 empty:hidden">
        <HandHint b={b} />
        <StylePanel b={b} />
        </div>
        <ToolDock b={b} pinned={pinned} setPinned={setPinned}
          lead={lead(b)}
          tail={
            <>
              <IconBtn icon="layers" active={layersOpen} label={tip(t.map.layers, "layers")} onClick={() => setLayersOpen(!layersOpen)} />
              {canFull() && <IconBtn icon="full" active={full} label={tip(full ? t.map.exitFull : t.map.full, "full")} onClick={toggleFull} />}
            </>
          } />
      </div>

      {layersOpen && <LayersWindow b={b} circles={false} onClose={() => setLayersOpen(false)} className="bottom-[9rem] right-3 max-h-[calc(100%-13rem)] pointer-coarse:bottom-[9.5rem] max-[799px]:bottom-[12rem] max-[799px]:max-h-[calc(100%-16rem)] thumb:bottom-[12rem]" />}
      <KeysWindow page={page}>
        <SwitchRow label={t.keys.oneUse} note={b.oneUse ? t.keys.oneUseOn : t.keys.oneUseOff} on={b.oneUse} toggle={() => b.setOneUse(!b.oneUse)} />
      </KeysWindow>
      {ui && <TipBox ui={ui} />}
    </div>
  );
}
