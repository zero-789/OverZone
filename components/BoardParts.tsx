"use client";

import Konva from "konva";
import { useEffect } from "react";
import { Circle, Group, Layer, Rect, Shape } from "react-konva";
import { Zone, zid } from "@/lib/board";
import { t } from "@/lib/i18n";
import { Marker, markerTypes } from "@/lib/markers";
import { fmtTime, speeds } from "@/lib/speeds";
import { Unit } from "@/lib/units";
import { CircleShapes, MeasureShapes, PinShapes, ReplayNow } from "./BoardShapes";
import { DrawingShapes, Item } from "./Drawing";
import Icon from "./Icons";
import { useKeyText, useTip } from "./Keymap";
import { IconBtn, Kbd, SwitchRow, chip, textBoxClass } from "./MapUi";
import { UnitShapes } from "./Squad";
import { toolLabel } from "./ToolDock";
import { Board, FRAME, LASER_MS, View, clamp } from "./useBoard";

// The pieces of the board that Maps and Map Feed put on screen, all fed by useBoard()

const none: string[] = [];
type Size = { width: number; height: number };

// Everything you add, bottom to top. Map Feed (b.metric = false) shows no distances or angles
export function BoardShapes({ b, view, routes = true }: {
  b: Board; view: View; routes?: boolean;
}) {
  const { sel, draw, unit } = b;
  const s = view.scale;
  const f = b.space.w / 1000; // markers and players are drawn in a 1000 wide space
  const tall = (1000 * b.space.h) / b.space.w;
  const labels = b.metric && b.numbers;
  const hot = (kind: string) => (draw.tool === "erase" && b.eraseHot?.kind === kind ? b.eraseHot.id : null);
  const frame = b.selCount > 1 ? b.selBox(s) : null;
  const link = b.linkAt?.id ? b.shownUnits.find((u) => u.id === b.linkAt!.id) : undefined;
  const spot = link && b.units.at(link);
  return (
    <>
      {b.runs.map((run, i) =>
        run.kind === "items" ? <DrawingShapes key={i} items={run.list as Item[]} unit={unit} scale={s} selected={sel.items} hot={draw.tool === "erase" ? draw.hot : null} frames={b.selCount === 1} labels={labels} />
          : run.kind === "circles" ? <CircleShapes key={i} list={run.list as Zone[]} metres={b.metres} scale={s} selected={sel.circles} hot={hot("circles")} />
            : (
              <Group key={i} scaleX={f} scaleY={f}>
                {run.kind === "pins" ? <PinShapes list={run.list as Marker[]} scale={s * f} tall={tall} selected={sel.pins} hot={hot("pins")} />
                  : <UnitShapes units={b.units} list={run.list as Unit[]} scale={s * f} selected={sel.units} info={labels} routes={routes} />}
              </Group>
            ))}
      <DrawingShapes items={draw.draftItems} unit={unit} scale={s} selected={none} hot={null} labels={labels} />
      {b.replaying && b.tl && <ReplayNow units={b.units} tl={b.tl} items={draw.items} circles={b.zonesAll} metres={b.metres} scale={s} />}
      {spot && link && (
        <Circle x={spot.x * b.space.w} y={spot.y * b.space.w} radius={25 / s} stroke="#ffb020" strokeWidth={3} strokeScaleEnabled={false}
          shadowColor="#ffb020" shadowBlur={14} />
      )}
      {b.linkAt && !b.linkAt.id && (
        <Circle x={b.linkAt.x} y={b.linkAt.y} radius={13 / s} stroke="#ffb020" strokeWidth={3} strokeScaleEnabled={false}
          shadowColor="#ffb020" shadowBlur={14} />
      )}
      {b.mode === "ruler" && b.points.length > 0 && (
        <MeasureShapes points={b.points} legs={b.legs} scale={s} total={b.points.length > 2 ? `${Math.round(b.total)} m` : undefined} />
      )}
      {frame && (
        <Rect x={frame.x - FRAME / s} y={frame.y - FRAME / s} width={frame.w + (2 * FRAME) / s} height={frame.h + (2 * FRAME) / s}
          cornerRadius={6 / s} stroke="#ffb020" strokeWidth={2} strokeScaleEnabled={false} dash={b.grouped ? undefined : [8 / s, 5 / s]}
          fill="rgba(255,176,32,0.05)" />
      )}
      {b.cursor && draw.tool === "erase" && (
        <Circle x={b.cursor.x} y={b.cursor.y} radius={draw.eraseSize / s} stroke="#ff4d4d"
          strokeWidth={1.5} strokeScaleEnabled={false} fill="rgba(255,77,77,0.08)" />
      )}
    </>
  );
}

// Laser, danger pulses and the ring when something is placed. This layer redraws every frame on its own.
export function FxLayer({ b, view }: { b: Board; view: View }) {
  const { w, h } = b.space;
  const kick = b.kickFx;
  // eslint-disable-next-line react-hooks/refs -- runs after the render
  useEffect(() => kick(), [kick]); // hides itself at once when there is nothing to show
  return (
    // eslint-disable-next-line react-hooks/refs -- only hands the ref over
    <Layer ref={b.fxRef} listening={false} x={view.x} y={view.y} scaleX={view.scale} scaleY={view.scale}>
      <Shape sceneFunc={(kctx: Konva.Context) => {
        const c = (kctx as unknown as { _context: CanvasRenderingContext2D })._context;
        const k = 1 / view.scale;
        const now = performance.now();
        const ring = (x: number, y: number, r: number, color: string, alpha: number, width: number) => {
          c.globalAlpha = alpha;
          c.strokeStyle = color;
          c.lineWidth = width * k;
          c.beginPath();
          c.arc(x, y, r * k, 0, Math.PI * 2);
          c.stroke();
        };
        const popOf = (id: string) => { const at = b.born.current.get(id); return at === undefined ? null : Math.min(1, (now - at) / 800); };
        for (const u of b.shownUnits) {
          const f = popOf(u.id);
          if (f !== null && u.path[0]) ring(u.path[0].x * w, u.path[0].y * w, 17 + f * 40, u.color, 1 - f, 3);
        }
        for (const m of b.pins) {
          const x = m.x * w;
          const y = m.y * h;
          if (m.type === "danger") {
            for (const off of [0, 0.5]) { const f = (now / 1500 + off) % 1; ring(x, y, 14 + f * 34, "#f87171", (1 - f) * 0.7, 2); }
            c.globalAlpha = 0.18 + 0.12 * Math.sin(now / 260);
            c.fillStyle = "#ef4444";
            c.beginPath();
            c.arc(x, y, 22 * k, 0, Math.PI * 2);
            c.fill();
          }
          const f = popOf(m.id);
          if (f !== null) ring(x, y, 10 + f * 46, markerTypes.find((o) => o.id === m.type)!.color, 1 - f, 3);
        }
        const pts = b.laser.current;
        c.lineCap = "round";
        c.lineJoin = "round";
        for (let i = 1; i < pts.length; i++) {
          const age = (now - pts[i].t) / LASER_MS;
          c.globalAlpha = Math.max(0, 1 - age);
          c.strokeStyle = pts[i].c;
          c.lineWidth = 5 * k * (1 - age * 0.6);
          c.beginPath();
          c.moveTo(pts[i - 1].x, pts[i - 1].y);
          c.lineTo(pts[i].x, pts[i].y);
          c.stroke();
        }
        const head = pts[pts.length - 1];
        if (head) {
          c.globalAlpha = Math.max(0, 1 - (now - head.t) / LASER_MS);
          c.fillStyle = c.shadowColor = head.c;
          c.shadowBlur = 16;
          c.beginPath();
          c.arc(head.x, head.y, 7 * k, 0, Math.PI * 2);
          c.fill();
          c.shadowBlur = 0;
          c.fillStyle = "#ffffff";
          c.beginPath();
          c.arc(head.x, head.y, 2.5 * k, 0, Math.PI * 2);
          c.fill();
        }
        c.globalAlpha = 1;
      }} />
    </Layer>
  );
}

// What floats over the board: the selection box, the text box, and the buttons for what is selected
export function BoardOverlay({ b, view, size, bottom = 140 }: { b: Board; view: View; size: Size; bottom?: number }) {
  const tip = useTip();
  const { marquee: m, editor, draw, sel, selItem, selUnit } = b;
  const frame = b.hasSel && !m && !b.carrying && !b.replaying ? b.selBox(view.scale) : null;
  let bar: { x: number; y: number; label: string } | null = null;
  if (frame) {
    const half = Math.min(230, size.width / 2 - 8);
    const label = b.selCount > 1 ? `${b.selCount} ${t.map.selected}` : selItem ? toolLabel(selItem.type) : selUnit ? selUnit.name
      : sel.circles.length ? t.draw.circle : t.markers[b.pins.find((p) => p.id === sel.pins[0])?.type ?? "enemy"];
    bar = {
      x: clamp(view.x + (frame.x + frame.w / 2) * view.scale, half, size.width - half),
      y: clamp(view.y + frame.y * view.scale - 78, 8, size.height - bottom), label,
    };
  }
  const rotatable = b.items.some((i) => sel.items.includes(i.id) && i.type !== "circle" && i.type !== "rings");
  const { items, pins, circles, units } = b.hist.now;
  const hidden = [...items, ...pins, ...units].some((v) => v.h && (sel.items.includes(v.id) || sel.pins.includes(v.id) || sel.units.includes(v.id))) || circles.some((c) => c.h && sel.circles.includes(zid(c)));
  const edItem = editor?.id ? draw.items.find((i) => i.id === editor.id) : null;
  return (
    <>
      {m && (
        <div className="pointer-events-none absolute z-10 rounded-sm border border-accent bg-accent/10"
          style={{ left: Math.min(m.x0, m.x1), top: Math.min(m.y0, m.y1), width: Math.abs(m.x1 - m.x0), height: Math.abs(m.y1 - m.y0) }} />
      )}
      {editor && (
        <input autoFocus key={`${editor.id}${editor.p.x}`} defaultValue={editor.text} maxLength={editor.cp ? 3 : 80} inputMode={editor.cp ? "numeric" : undefined}
          aria-label={editor.cp ? t.crew.number : t.draw.prompt} placeholder={editor.cp ? t.crew.number : t.draw.prompt}
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter") b.commitEditor(e.currentTarget.value);
            if (e.key === "Escape") b.commitEditor(null);
          }}
          onBlur={(e) => b.commitEditor(e.currentTarget.value)}
          className={textBoxClass}
          style={{
            left: clamp(view.x + editor.p.x * view.scale - 10, 4, size.width - 180),
            top: clamp(view.y + editor.p.y * view.scale - 6, 4, size.height - 60),
            fontSize: clamp((edItem?.size ?? draw.size) * view.scale, 16, 40), color: edItem?.color ?? draw.color,
          }} />
      )}
      {bar && (
        <div className="float absolute z-20 flex w-max max-w-[calc(100%-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-0.5 rounded-xl p-1"
          style={{ left: bar.x, top: bar.y }}>
          <span className="thumb:hidden max-w-28 truncate px-2 text-xs font-bold text-muted">{bar.label}</span>
          {selUnit && <IconBtn icon="route" label={tip(t.crew.route, "route")} onClick={() => b.startRoute(selUnit.id)} active={b.routing === selUnit.id} />}
          {selItem?.type === "text" && (
            <IconBtn icon="edit" label={t.map.edit} onClick={() => b.openEditor(selItem.id, { x: selItem.points[0], y: selItem.points[1] }, selItem.text ?? "")} />
          )}
          {b.selCount > sel.circles.length && <IconBtn icon="copy" label={tip(t.map.duplicate, "copy")} onClick={b.duplicateSel} />}
          {rotatable && (
            <>
              <IconBtn icon="rotl" label={tip(t.map.rotateLeft, "rotl")} onClick={() => draw.rotate(-15)} />
              <IconBtn icon="rotr" label={tip(t.map.rotateRight, "rotr")} onClick={() => draw.rotate(15)} />
            </>
          )}
          <IconBtn icon="front" label={tip(t.map.toFront, "front")} onClick={() => b.stackSel("front")} />
          <IconBtn icon="back" label={tip(t.map.toBack, "back")} onClick={() => b.stackSel("back")} />
          {b.grouped ? (
            <button onClick={b.ungroupSel} data-tip={tip(t.map.ungroup, "ungroup")} className={`${chip(false)} h-9`}>{t.map.ungroup}</button>
          ) : b.selCount > 1 ? (
            <button onClick={b.groupSel} data-tip={tip(t.map.group, "group")} className={`${chip(false)} h-9`}>{t.map.group}</button>
          ) : null}
          {b.tl && <IconBtn icon={hidden ? "eyeOff" : "eye"} active={hidden} label={hidden ? t.replay.showSel : t.replay.hideSel} onClick={() => b.hideSel(sel, !hidden)} />}
          <IconBtn icon="trash" label={tip(t.map.delete, "del")} onClick={() => b.deleteSel()} />
        </div>
      )}
      {b.mode === "ruler" && b.points.length > 1 && (
        <p className="pointer-events-none absolute inset-x-4 top-3 z-10 mx-auto w-fit max-w-full rounded-lg border border-edge bg-black/85 px-4 py-1.5 text-sm font-bold text-text shadow-xl">
          <bdi>{Math.round(b.total)} m</bdi> · ~{fmtTime(b.total / speeds.foot)} {t.map.onFoot} · ~{fmtTime(b.total / speeds.vehicle)} {t.map.byVehicle} ({t.map.approx})
        </p>
      )}
      {(b.routing || b.mode === "place") && (
        <button onClick={b.routing ? b.finishRoute : b.putAway}
          className="glow absolute left-1/2 top-3 z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-lg bg-accent px-5 py-2.5 text-sm font-bold text-bg shadow-2xl max-md:top-16">
          <Icon name="check" className="size-4" /> {b.routing ? t.crew.finish : t.crew.addDone} <Kbd quiet>Enter</Kbd>
        </button>
      )}
    </>
  );
}

// What to show on the board. circles = false on Map Feed, which has none
export function LayersWindow({ b, onClose, circles = true, className }: { b: Board; onClose: () => void; circles?: boolean; className: string }) {
  const key = useKeyText("numbers");
  const { show, setShow } = b;
  const row = (id: keyof typeof show, label: string) => <SwitchRow label={label} on={show[id]} toggle={() => setShow({ ...show, [id]: !show[id] })} />;
  return (
    <>
      <div className="absolute inset-0 z-20" onClick={onClose} aria-hidden="true" />
      <div role="dialog" aria-label={t.map.layers} className={`float absolute z-30 w-64 overflow-y-auto rounded-xl p-3 ${className}`}>
        <div className="mb-1 flex items-center justify-between">
          <p className="text-xs font-bold text-muted">{t.map.layers}</p>
          <IconBtn icon="close" size="size-7" label={`${t.map.close} (Esc)`} onClick={onClose} />
        </div>
        {b.metric && <SwitchRow label={t.keys.names.numbers} on={b.numbers} toggle={() => b.setNumbers(!b.numbers)} kbd={key} />}
        {row("crew", t.crew.title)}
        {b.has("addRival") && row("teams", t.rivals.title)}
        {row("pins", t.map.markerLayer)}
        {row("drawings", t.map.showDrawings)}
        {circles && row("circles", t.map.showCircles)}
      </div>
    </>
  );
}
