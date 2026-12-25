"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { markerTypes } from "@/lib/markers";
import { Drawing, coneAngles, drawColors, fillAlphas, ringSteps } from "./Drawing";
import Icon, { IconName } from "./Icons";
import { useTip } from "./Keymap";
import { IconBtn, NumBox, chip } from "./MapUi";
import Scroller from "./Scroller";
import type { Board } from "./useBoard";

// The same tools, keys, style panel and dock on Maps and Map Feed.
const coneNames = t.map.coneNames as Record<number, string>; // Map Feed shows no angles
export const toolList: { id: string; icon: IconName }[] = [
  { id: "select", icon: "select" }, { id: "pen", icon: "pen" }, { id: "highlight", icon: "highlight" },
  { id: "line", icon: "line" }, { id: "arrow", icon: "arrow" }, { id: "rect", icon: "rect" }, { id: "circle", icon: "circle" },
  { id: "text", icon: "text" }, { id: "rings", icon: "rings" }, { id: "cone", icon: "cone" }, { id: "flight", icon: "flight" },
  { id: "laser", icon: "laser" }, { id: "erase", icon: "eraser" },
  { id: "pin", icon: "pin" }, { id: "ruler", icon: "ruler" },
];
export const toolLabel = (id: string) =>
  id === "ruler" ? t.map.measure : id === "pin" ? t.map.pins : (t.draw as unknown as Record<string, string>)[id];

const styled = ["pen", "highlight", "line", "arrow", "rect", "circle", "text", "rings", "cone", "flight", "laser", "erase"];
const widths = [["S", 2], ["M", 4], ["L", 7]] as const;

// Colours, sizes, fill, ring and cone options for the tool in use or the one selected drawing.
// While markers are placed it is the marker picker.
export function StylePanel({ b }: { b: Board }) {
  const { newType, setNewType, selItem } = b;
  const draw: Drawing = b.draw;
  const pin = b.mode === "pin";
  const kind = styled.includes(draw.tool) ? draw.tool : selItem?.type;
  if (!kind && !pin) return null;
  const fillable = kind === "rect" || kind === "circle" || kind === "cone" || kind === "rings";
  const shownFill = selItem ?? { fill: draw.fill, fillAlpha: draw.fillAlpha, fillColor: draw.fillColor, width: draw.width, size: draw.size, step_m: draw.ring, angle: draw.angle };
  return (
      <div className="pointer-events-auto max-w-full rounded-2xl float px-3 py-1.5">
      <Scroller key={kind ?? "pin"} gap="gap-3">
        {pin ? (
          <div className="flex flex-wrap justify-center gap-1">
            {markerTypes.map((type) => (
              <button key={type.id} data-tip={t.markers[type.id]} aria-label={t.markers[type.id]}
                onClick={() => setNewType(type.id)}
                className={`glow grid size-9 place-items-center rounded-full border-2 bg-[#0b0f16] ${
                  newType === type.id ? "scale-110 ring-2 ring-white/70" : "opacity-80 hover:opacity-100"
                }`}
                style={{ borderColor: type.color, color: type.color }}>
                <Icon name={type.id} className="size-4" />
              </button>
            ))}
          </div>
        ) : kind === "erase" ? (
          <>
            <div className="flex items-center gap-0.5" role="group" aria-label={t.map.eraseMode}>
              <button onClick={() => draw.setErasePart(false)} className={chip(!draw.erasePart)}>{t.map.eraseObject}</button>
              <button onClick={() => draw.setErasePart(true)} className={chip(draw.erasePart)}>{t.map.erasePart}</button>
            </div>
            <label className="flex items-center gap-2 border-l border-line pl-3 text-xs text-muted">
              {t.map.eraserSize}
              <input type="range" min={6} max={60} value={draw.eraseSize} onChange={(e) => draw.setEraseSize(Number(e.target.value))}
                className="w-24 accent-[#ffb020]" />
            </label>
          </>
        ) : kind ? (
          <>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {drawColors.map((c) => (
                <button key={c} aria-label={c} onClick={() => draw.setColor(c)}
                  className={`glow size-6 rounded-full border-2 ${draw.color === c ? "border-white" : "border-transparent"}`}
                  style={{ background: c }} />
              ))}
              <label data-tip={t.map.customColour}
                className="glow relative grid size-6 cursor-pointer place-items-center overflow-hidden rounded-full border-2 border-dashed border-muted text-muted">
                <Icon name="plus" className="size-3" />
                <input type="color" value={draw.color} onChange={(e) => draw.setColor(e.target.value)}
                  className="absolute inset-0 cursor-pointer opacity-0" aria-label={t.map.customColour} />
              </label>
            </div>
            {kind !== "laser" && kind !== "text" && (
              <div className="flex items-center gap-0.5 border-l border-line pl-3">
                {widths.map(([label, w]) => (
                  <button key={label} onClick={() => draw.setWidth(w)} className={chip(shownFill.width === w)}>{label}</button>
                ))}
                <NumBox value={shownFill.width} min={1} max={30} label={t.map.customSize} onChange={draw.setWidth} />
              </div>
            )}
            {kind === "text" && (
              <label className="flex items-center gap-2 border-l border-line pl-3 text-xs text-muted">
                {t.map.textSize}
                <input type="range" min={10} max={80} value={shownFill.size}
                  onChange={(e) => draw.setSize(Number(e.target.value))} className="w-20 accent-[#ffb020]" />
                <NumBox value={shownFill.size} min={8} max={160} label={t.map.customSize} onChange={draw.setSize} />
              </label>
            )}
            {fillable && (
              <div className="flex items-center gap-0.5 border-l border-line pl-3">
                <button aria-pressed={shownFill.fill} onClick={() => draw.setFill(!shownFill.fill)} data-tip={t.map.fill}
                  className={`${chip(shownFill.fill)} flex items-center gap-1`}>
                  <Icon name="fill" className="size-3.5" /> {t.map.fill}
                </button>
                {shownFill.fill && (
                  <>
                    {fillAlphas.map((a) => (
                      <button key={a} onClick={() => draw.setFillAlpha(a)} className={chip(Math.abs(shownFill.fillAlpha - a) < 0.02)}>
                        {Math.round(a * 100)}%
                      </button>
                    ))}
                    <label data-tip={t.map.fillColour}
                      className="glow relative ml-1 grid size-6 cursor-pointer place-items-center overflow-hidden rounded-full border-2 border-white/60"
                      style={{ background: shownFill.fillColor || draw.color }}>
                      <input type="color" value={shownFill.fillColor || draw.color} onChange={(e) => draw.setFillColor(e.target.value)}
                        className="absolute inset-0 cursor-pointer opacity-0" aria-label={t.map.fillColour} />
                    </label>
                    {shownFill.fillColor && (
                      <button onClick={() => draw.setFillColor("")} className={chip(false)}>{t.map.sameColour}</button>
                    )}
                  </>
                )}
              </div>
            )}
            {kind === "rings" && b.metric && (
              <div className="flex items-center gap-0.5 border-l border-line pl-3">
                {ringSteps.map((v) => (
                  <button key={v} onClick={() => draw.setRing(v)} className={chip(shownFill.step_m === v)}>{v} m</button>
                ))}
                <NumBox value={shownFill.step_m} min={5} max={1000} label={t.map.customSize} onChange={draw.setRing} />
              </div>
            )}
            {kind === "cone" && (
              <div className="flex items-center gap-0.5 border-l border-line pl-3">
                {coneAngles.map((v) => (
                  <button key={v} onClick={() => draw.setAngle(v)} className={chip(shownFill.angle === v)}>{b.metric ? `${v}°` : coneNames[v]}</button>
                ))}
                {b.metric && <NumBox value={shownFill.angle} min={5} max={350} label={t.map.customSize} onChange={draw.setAngle} />}
              </div>
            )}
          </>
        ) : null}
      </Scroller>
      </div>
  );
}

// The tool bar: pin it open, or fold it and hover the pill to bring it out.
// lead / tail = page-specific buttons before the tools and after undo / redo.
export function ToolDock({ b, pinned, setPinned, lead, tail }: {
  b: Board; pinned: boolean; setPinned: (b: boolean) => void; lead?: React.ReactNode; tail?: React.ReactNode;
}) {
  const [peek, setPeek] = useState(false);
  const tip = useTip();
  const { draw } = b;
  return (
    <div data-bars className="pointer-events-auto max-w-full" onMouseEnter={() => setPeek(true)} onMouseLeave={() => setPeek(false)}>
      {pinned || peek ? (
        <div className="flex max-w-full items-center gap-0.5 rounded-2xl float p-1.5">
          <Scroller>
          {lead}
          {toolList.filter((x) => b.metric || x.id !== "ruler").map(({ id, icon }) => (
            <IconBtn key={id} icon={icon} active={b.toolOn(id)} onClick={() => b.run(id)} label={tip(toolLabel(id), id)} />
          ))}
          <span className="mx-1 h-6 w-px shrink-0 bg-line" />
          <span className="pointer-coarse:hidden"><IconBtn icon="undo" label={tip(t.draw.undo, "undo")} disabled={!draw.canUndo} onClick={draw.undo} /></span>
          <IconBtn icon="redo" label={tip(t.draw.redo, "redo")} disabled={!draw.canRedo} onClick={draw.redo} />
          <IconBtn icon="trash" label={tip(t.keys.names.clear, "clear")} onClick={b.clearBoard} />
          <span className="mx-1 h-6 w-px shrink-0 bg-line" />
          {tail}
          {b.metric && <IconBtn icon="hash" active={b.numbers} label={tip(t.keys.names.numbers, "numbers")} onClick={() => b.setNumbers(!b.numbers)} />}
          <span className="max-sm:hidden"><IconBtn icon="keyboard" label={tip(t.keys.title, "keys")} onClick={() => b.run("keys")} /></span>
          <span className="mx-1 h-6 w-px shrink-0 bg-line" />
          <IconBtn icon={pinned ? "chevron" : "up"} active={!pinned}
            label={tip(pinned ? t.map.foldTools : t.map.pinTools, "dock")} onClick={() => { setPinned(!pinned); setPeek(false); }} />
          </Scroller>
          {/* fingers have no Ctrl+Z: undo never scrolls away */}
          <span className="hidden shrink-0 border-l border-line pl-0.5 pointer-coarse:block"><IconBtn icon="undo" label={t.draw.undo} disabled={!draw.canUndo} onClick={draw.undo} /></span>
        </div>
      ) : (
        <button onClick={() => setPinned(true)}
          className="glow float flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold">
          <Icon name={toolList.find((x) => b.toolOn(x.id))?.icon ?? "move"} className="size-4 text-accent" />
          {t.map.tools}
          <Icon name="up" className="size-4 text-muted" />
        </button>
      )}
    </div>
  );
}