"use client";

import type Konva from "konva";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Layer, Stage } from "react-konva";
import type { Space } from "@/lib/board";
import { t } from "@/lib/i18n";
import { usePref } from "@/lib/prefs";
import { useKept } from "@/lib/store";
import { UnitKind } from "@/lib/units";
import { BoardOverlay, BoardShapes, FxLayer, LayersWindow } from "./BoardParts";
import ClipPlayer, { PlayerControls } from "./ClipPlayer";
import Icon from "./Icons";
import { KeysWindow, useTip } from "./Keymap";
import { IconBtn, SwitchRow, TipBox, UiTip, canFull, chip } from "./MapUi";
import { RosterPanel } from "./Squad";
import { StylePanel, ToolDock } from "./ToolDock";
import { Point, View, clamp, useBoard } from "./useBoard";
import { useLightMove } from "./useLightMove";
import { useToolPage } from "./useToolPage";

// Drawings live in a 16:9 space that is stretched over the video exactly like the video itself
const space: Space = { w: 1600, h: 900 };
type Zoom = { z: number; px: number; py: number };
// zoomed frame stays over the whole box: pan is limited to the part that sticks out
const clampPan = (p: number, len: number, full: number) => clamp(p, -(full - len) / 2, (full - len) / 2);

// Zoom steps are kept as offsets from the middle, so a resized window keeps what you were looking at.
// cover: the 16:9 frame is scaled until it fills the box, the long side is cropped. Zoom scales it further.
function viewOf(size: { width: number; height: number }, v: Zoom): View {
  const w = Math.max(size.width, (size.height * space.w) / space.h) * v.z;
  const h = (w * space.h) / space.w;
  return { x: (size.width - w) / 2 + clampPan(v.px, size.width, w), y: (size.height - h) / 2 + clampPan(v.py, size.height, h), scale: w / space.w };
}

// The tournament video fills the screen (cropped, never letterboxed) with the Maps tools on top (useBoard).
// Watch = no tool: wheel zooms, drag pans when zoomed, a click on nothing plays / pauses.
// No distances or angles here: the broadcast map changes size, so they would not be true.
export default function StreamBoard({ src, frameKey, title, board, videoOn, onVideo, empty, onPanel, overlay, clip, onPrev, onNext }: {
  src: string | null; frameKey: string; title: string; board: string;
  videoOn: boolean; onVideo: () => void; onPanel: () => void;
  empty: React.ReactNode; // shown in the middle while the game has no video
  overlay?: (roster: (kind: UnitKind) => React.ReactNode) => React.ReactNode;
  clip: { start: number; end: number }; onPrev?: () => void; onNext?: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const video = useRef<PlayerControls | null>(null);
  const actions = useRef<Record<string, () => unknown>>({}); // this page's own actions, see lib/keymap.ts
  const viewRef = useRef<View>({ x: 0, y: 0, scale: 1 });
  const zoomRef = useRef<Zoom>({ z: 1, px: 0, py: 0 });
  const tip = useTip();
  const [zoom, setZoomState] = useState<Zoom>(zoomRef.current); // eslint-disable-line react-hooks/refs -- only its first value
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [full, setFull] = useState(false);
  const [ui, setUi] = useState<UiTip | null>(null);
  const [pinned, setPinned] = usePref("feedDockPinned", true);
  const [layersOpen, setLayersOpen] = useState(false);
  const [perKm] = useKept(`${board}:scale`, 0); // from the old "Set scale" button: keeps rings drawn with it the same size
  const view = viewOf(size, zoom);
  useLayoutEffect(() => { viewRef.current = view; });
  useLightMove(stageRef, view);

  const setZoom = (z: Zoom) => {
    zoomRef.current = z;
    viewRef.current = viewOf(size, z); // more pointer events can come before the next render
    setZoomState(z);
  };
  // drag, pinch and wheel: the point that was at `from` goes to `to`
  const moveView = (from: Point, to: Point, factor: number) => {
    const v = viewRef.current;
    const z = clamp(zoomRef.current.z * factor, 1, 4);
    const scale = (v.scale / zoomRef.current.z) * z;
    const w = scale * space.w;
    const h = scale * space.h;
    setZoom({
      z, px: clampPan(to.x - ((from.x - v.x) / v.scale) * scale - (size.width - w) / 2, size.width, w),
      py: clampPan(to.y - ((from.y - v.y) / v.scale) * scale - (size.height - h) / 2, size.height, h),
    });
  };
  const centre = { x: size.width / 2, y: size.height / 2 };
  const zoomBy = (f: number) => moveView(centre, centre, f);
  const resetZoom = () => setZoom({ z: 1, px: 0, py: 0 });

  const b = useBoard({
    page: "feed", board, mapId: board, space, metres: perKm ? (space.w * 1000) / perKm : 8000,
    view: viewRef, boxRef, actions, onMove: moveView,
    onTap: () => { if (!b.busy && !b.hasSel) video.current?.toggle(); },
  });

  useToolPage(stageRef, b.wake);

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

  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else rootRef.current!.requestFullscreen?.();
  };
  useEffect(() => {
    const v = (id: keyof PlayerControls) => () => video.current?.[id]();
    actions.current = {
      esc: () => (layersOpen ? (setLayersOpen(false), true) : false),
      panel: onPanel, video: onVideo, dock: () => setPinned(!pinned), layers: () => setLayersOpen(!layersOpen),
      zoomIn: () => zoomBy(1.25), zoomOut: () => zoomBy(1 / 1.25), fit: resetZoom, full: toggleFull,
      play: v("toggle"), back10: v("back10"), fwd10: v("fwd10"), mute: v("mute"), louder: v("louder"), quieter: v("quieter"),
      prevGame: () => onPrev?.(), nextGame: () => onNext?.(),
    };
  });

  const playing = videoOn && !!src;
  // A hidden video stays loaded, so it keeps its place. A game picked while it is hidden loads when it is shown.
  const [seen, setSeen] = useState(videoOn ? frameKey : "");
  if (videoOn && seen !== frameKey) setSeen(frameKey);
  const loaded = !!src && (videoOn || seen === frameKey);

  return (
    <div ref={rootRef} tabIndex={-1} className="relative h-full min-h-0 select-none overflow-hidden bg-black outline-none"
      onContextMenu={(e) => e.preventDefault()}
      onMouseOver={(e) => {
        const el = window.matchMedia("(hover: hover)").matches && (e.target as HTMLElement).closest<HTMLElement>("[data-tip]"); // no tips stuck after a tap
        if (!el) return setUi(null);
        const r = el.getBoundingClientRect();
        const root = rootRef.current!.getBoundingClientRect();
        setUi({ text: el.dataset.tip!, x: r.left - root.left, y: r.top - root.top, w: r.width, h: r.height, rw: root.width, rh: root.height });
      }}
      onMouseLeave={() => setUi(null)}>
      <div className="absolute inset-0 overflow-hidden">
        {loaded && size.width > 0 && (
          <iframe ref={frameRef} key={frameKey} title={title} src={src!}
            style={{ width: (view.scale / zoom.z) * space.w, height: (view.scale / zoom.z) * space.h, transform: `translate3d(${view.x}px,${view.y}px,0) scale(${zoom.z})`, transformOrigin: "0 0" }}
            className={`absolute left-0 top-0 max-w-none border-0 ${videoOn ? "" : "invisible"}`} referrerPolicy="strict-origin-when-cross-origin"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        )}
        {/* the pad takes every click (YouTube never gets focus), so wheel zoom and the keys always work */}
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

      {videoOn && !src && <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center p-6">{empty}</div>}
      <BoardOverlay b={b} view={view} size={size} />
      {overlay?.((kind) => <RosterPanel kind={kind} b={b} />)}

      {loaded && (
        <ClipPlayer key={frameKey} frameRef={frameRef} controlsRef={video} hidden={!videoOn} start={clip.start} end={clip.end} onPrev={onPrev} onNext={onNext}
          zoom={zoom.z} onZoom={zoomBy} onZoomReset={resetZoom} />
      )}

      {/* Bottom dock, same as Maps: hint, style panel, tools. Above the game player. */}
      <div className={`pointer-events-none absolute inset-x-0 ${playing ? "bottom-[4.75rem] max-sm:bottom-[6.75rem] thumb:bottom-[7.5rem]" : "bottom-3"} z-20 has-[[role=dialog]]:z-40 flex flex-col items-center gap-2 px-3 pb-[env(safe-area-inset-bottom)]`}>
        <div data-bars className="flex max-w-full flex-col items-center gap-2 empty:hidden">
        {b.hint && <p className="max-w-full truncate rounded-lg border border-edge bg-black/85 px-3 py-1 text-xs text-text">{b.hint}</p>}
        <StylePanel b={b} />
        </div>
        <ToolDock b={b} pinned={pinned} setPinned={setPinned}
          lead={
            <>
              <button onClick={() => b.run("last")} aria-pressed={!b.busy} data-tip={t.feed.watchTip} className={`${chip(!b.busy)} flex h-9 shrink-0 items-center gap-1.5`}>
                <Icon name="scout" className="size-4" /> {t.feed.watch}
              </button>
              <span className="mx-1 h-6 w-px shrink-0 bg-line" />
            </>
          }
          tail={
            <>
              <IconBtn icon="layers" active={layersOpen} label={tip(t.map.layers, "layers")} onClick={() => setLayersOpen(!layersOpen)} />
              {canFull() && <IconBtn icon="full" active={full} label={tip(full ? t.map.exitFull : t.map.full, "full")} onClick={toggleFull} />}
            </>
          } />
      </div>

      {layersOpen && <LayersWindow b={b} circles={false} onClose={() => setLayersOpen(false)} className="bottom-[9rem] right-3 max-h-[calc(100%-13rem)] pointer-coarse:bottom-[9.5rem] max-sm:bottom-[11rem] max-sm:max-h-[calc(100%-15rem)] thumb:bottom-[12rem]" />}
      <KeysWindow page="feed">
        <SwitchRow label={t.keys.oneUse} note={b.oneUse ? t.keys.oneUseOn : t.keys.oneUseOff} on={b.oneUse} toggle={() => b.setOneUse(!b.oneUse)} />
      </KeysWindow>
      {ui && <TipBox ui={ui} />}
    </div>
  );
}
