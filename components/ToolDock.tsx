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
const coneName = (v: number) => (t.map.coneNames as Record<number, string>)[v]; // Map Feed shows no angles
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
  const [palette, setPalette] = useState(false); // phone: one colour button, so the sizes and the fill are in sight too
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
            <label className="flex items-center gap-2 border-s border-line ps-3 text-xs text-muted">
              {t.map.eraserSize}
              <input type="range" min={6} max={60} value={draw.eraseSize} onChange={(e) => draw.setEraseSize(Number(e.target.value))}
                className="w-24 accent-[#ffb020]" />
            </label>
          </>
        ) : kind ? (
          <>
            <button onClick={() => setPalette(true)} aria-label={t.map.colours} className={`glow hidden place-items-center rounded-lg ${palette ? "" : "thumb:grid"}`}>
              <span className="size-7 rounded-full border-2 border-white" style={{ background: draw.color }} />
            </button>
            <div className={`flex flex-wrap items-center justify-center gap-1.5 pointer-coarse:gap-0 ${palette ? "" : "thumb:hidden"}`}>
              {drawColors.map((c) => (
                <button key={c} aria-label={c} aria-pressed={draw.color === c} onClick={() => { draw.setColor(c); setPalette(false); }}
                  className="glow grid place-items-center rounded-full pointer-coarse:min-w-9! thumb:min-w-10!">
                  <span className={`size-6 rounded-full border-2 pointer-coarse:size-7 ${draw.color === c ? "border-white" : "border-transparent"}`} style={{ background: c }} />
                </button>
              ))}
              <label data-tip={t.map.customColour}
                className="glow relative grid size-6 cursor-pointer place-items-center overflow-hidden rounded-full border-2 border-dashed border-muted text-muted">
                <Icon name="plus" className="size-3" />
                <input type="color" value={draw.color} onChange={(e) => draw.setColor(e.target.value)}
                  className="absolute inset-0 cursor-pointer opacity-0" aria-label={t.map.customColour} />
              </label>
            </div>
            <div className={palette ? "contents thumb:hidden" : "contents"}>
            {kind !== "laser" && kind !== "text" && (
              <div className="flex items-center gap-0.5 border-s border-line ps-3">
                {widths.map(([label, w]) => (
                  <button key={label} onClick={() => draw.setWidth(w)} className={chip(shownFill.width === w)}>{label}</button>
                ))}
                <NumBox value={shownFill.width} min={1} max={30} label={t.map.customSize} onChange={draw.setWidth} />
              </div>
            )}
            {kind === "text" && (
              <label className="flex items-center gap-2 border-s border-line ps-3 text-xs text-muted">
                {t.map.textSize}
                <input type="range" min={10} max={80} value={shownFill.size}
                  onChange={(e) => draw.setSize(Number(e.target.value))} className="w-20 accent-[#ffb020]" />
                <NumBox value={shownFill.size} min={8} max={160} label={t.map.customSize} onChange={draw.setSize} />
              </label>
            )}
            {fillable && (
              <div className="flex items-center gap-0.5 border-s border-line ps-3">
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
                      className="glow relative ms-1 grid size-6 cursor-pointer place-items-center overflow-hidden rounded-full border-2 border-white/60"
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
              <div className="flex items-center gap-0.5 border-s border-line ps-3">
                {ringSteps.map((v) => (
                  <button key={v} onClick={() => draw.setRing(v)} className={chip(shownFill.step_m === v)}><bdi>{v} m</bdi></button>
                ))}
                <NumBox value={shownFill.step_m} min={5} max={1000} label={t.map.customSize} onChange={draw.setRing} />
              </div>
            )}
            {kind === "cone" && (
              <div className="flex items-center gap-0.5 border-s border-line ps-3">
                {coneAngles.map((v) => (
                  <button key={v} onClick={() => draw.setAngle(v)} className={chip(shownFill.angle === v)}>{b.metric ? `${v}°` : coneName(v)}</button>
                ))}
                {b.metric && <NumBox value={shownFill.angle} min={5} max={350} label={t.map.customSize} onChange={draw.setAngle} />}
              </div>
            )}
            </div>
          </>
        ) : null}
      </Scroller>
      </div>
  );
}

// What the tool in hand does. With fingers there is no Esc: Select, first in the bar, puts it down
export function HandHint({ b }: { b: Board }) {
  if (!b.hint) return null;
  return (
    <p className="max-w-full truncate rounded-lg border border-edge bg-black/85 px-3 py-1 text-xs text-text pointer-coarse:max-w-md pointer-coarse:whitespace-normal pointer-coarse:text-center pointer-coarse:text-sm pointer-coarse:leading-snug">
      {b.hint} <span className="hidden text-accent pointer-coarse:inline">{t.map.touchHint}</span>
    </p>
  );
}

// Touch: the tools you use most stay in the bar of a phone and come first on an iPad (these four until you used some).
// All of them, with their names, are one tap away
const start = ["pen", "line", "arrow", "erase"];
const favourites = (used: Record<string, number>, ids: string[]) =>
  ids.filter((id) => id !== "select").sort((a, b) => (used[b] ?? 0) - (used[a] ?? 0) || +start.includes(b) - +start.includes(a)).slice(0, start.length);

// The tool bar: pin it open, or fold it and hover the pill to bring it out.
// lead / tail = page-specific buttons before the tools and after undo / redo.
export function ToolDock({ b, pinned, setPinned, lead, tail }: {
  b: Board; pinned: boolean; setPinned: (b: boolean) => void; lead?: React.ReactNode; tail?: React.ReactNode;
}) {
  const [peek, setPeek] = useState(false);
  const [sheet, setSheet] = useState(false);
  const tip = useTip();
  const { draw } = b;
  const tools = toolList.filter((x) => b.metric || x.id !== "ruler");
  const [touch] = useState(() => matchMedia("(pointer: coarse)").matches);
  const [quick] = useState(() => favourites(b.toolUse, tools.map((x) => x.id))); // picked once: no button changes place while you work
  const rank = (id: string) => (quick.includes(id) ? 0 : 1);
  const inHand = tools.find((x) => b.toolOn(x.id) && !quick.includes(x.id));
  const clear = <IconBtn icon="trash" label={tip(t.keys.names.clear, "clear")} disabled={touch && !b.selectable} onClick={b.clearBoard} />;
  const undo = <IconBtn icon="undo" label={tip(t.draw.undo, "undo")} disabled={!draw.canUndo} onClick={draw.undo} />;
  const redo = <IconBtn icon="redo" label={tip(t.draw.redo, "redo")} disabled={!draw.canRedo} onClick={draw.redo} />;
  // Fingers: Select is what you start with and go back to. One finger moves the map, a tap picks, a drag moves what is picked.
  // Select box (the mouse's Select tool) is a tool of its own there
  const select = <IconBtn icon="select" active={!b.busy} onClick={b.putAway} label={toolLabel("select")} />;
  const fold = () => { setPinned(!pinned); setPeek(false); setSheet(false); };
  const big = (icon: IconName, name: string, on: boolean, act: () => void) => (
    <button key={name} aria-pressed={on} onClick={() => { act(); setSheet(false); }}
      className={`glow flex min-h-14! flex-col items-center justify-center gap-1 rounded-lg px-0.5 text-center text-xs font-bold leading-tight ${on ? "bg-accent text-bg" : "text-text"}`}>
      <Icon name={icon} className="size-6" />{name}
    </button>
  );
  return (
    <div data-bars className="pointer-events-auto relative max-w-full thumb:w-full" onPointerEnter={(e) => { if (e.pointerType === "mouse") setPeek(true); }} onPointerLeave={() => setPeek(false)}>
      {pinned || peek ? (
        <>
        {sheet && (
          <div className="hidden thumb:block">
            <div className="fixed inset-0" onClick={() => setSheet(false)} aria-hidden="true" />
            <div role="dialog" aria-label={t.map.allTools} className="float drop-in absolute inset-x-0 bottom-[calc(100%+0.5rem)] z-30 grid max-h-[60dvh] grid-cols-4 gap-1 overflow-y-auto rounded-2xl p-2">
              {tools.map(({ id, icon }) => id === "select" ? big("box", t.map.boxSelect, b.toolOn(id), () => b.run(id)) : big(icon, toolLabel(id), b.toolOn(id), () => b.run(id)))}
              {big("chevron", t.map.hideTools, false, fold)}
              <div onClick={() => setSheet(false)} className={`col-span-full flex justify-center gap-2 border-t border-line pt-1 ${tail ? "" : "min-[430px]:hidden"}`}>{tail}<span className="min-[430px]:hidden">{redo}</span></div>
            </div>
          </div>
        )}
        <div className="hidden items-center justify-between rounded-2xl float p-1.5 thumb:flex">
          <span className="me-0.5 border-e border-line pe-0.5">{clear}</span>
          {select}
          {tools.filter((x) => quick.includes(x.id)).map(({ id, icon }) => (
            <span key={id} className={id === quick.at(-1) ? "max-[389px]:hidden" : id === quick.at(-2) ? "max-[349px]:hidden" : ""}><IconBtn icon={icon} active={b.toolOn(id)} onClick={() => b.run(id)} label={toolLabel(id)} /></span>
          ))}
          <IconBtn icon={inHand?.icon ?? "more"} active={!!inHand || sheet} label={t.map.allTools} onClick={() => setSheet(!sheet)} />
          <span className="flex border-s border-line ps-0.5">{undo}<span className="max-[429px]:hidden">{redo}</span></span>
        </div>
        <div className="flex max-w-full items-center gap-0.5 rounded-2xl float p-1.5 thumb:hidden">
          <Scroller>
          {lead}
          {touch && <>{clear}<span className="mx-1 h-6 w-px shrink-0 bg-line" />{select}<IconBtn icon="box" active={b.toolOn("select")} onClick={() => b.run("select")} label={t.map.boxSelect} /></>}
          {(touch ? tools.filter((x) => x.id !== "select").sort((x, y) => rank(x.id) - rank(y.id)) : tools).map(({ id, icon }) => (
            <IconBtn key={id} icon={icon} active={b.toolOn(id)} onClick={() => b.run(id)} label={tip(toolLabel(id), id)} />
          ))}
          <span className="mx-1 h-6 w-px shrink-0 bg-line" />
          <span className="flex gap-0.5 pointer-coarse:hidden">{undo}{redo}</span>
          {!touch && clear}
          <span className="mx-1 h-6 w-px shrink-0 bg-line" />
          {tail}
          <span className="max-sm:hidden"><IconBtn icon="keyboard" label={tip(t.keys.title, "keys")} onClick={() => b.run("keys")} /></span>
          <span className="mx-1 h-6 w-px shrink-0 bg-line" />
          <IconBtn icon={pinned ? "chevron" : "up"} active={!pinned}
            label={tip(pinned ? t.map.foldTools : t.map.pinTools, "dock")} onClick={fold} />
          </Scroller>
          {/* fingers have no Ctrl+Z: undo and redo never scroll away */}
          <span className="hidden shrink-0 border-s border-line ps-0.5 pointer-coarse:flex">{undo}{redo}</span>
        </div>
        </>
      ) : (
        <button onClick={() => setPinned(true)}
          className="glow float mx-auto flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold pointer-coarse:min-h-11">
          <Icon name={toolList.find((x) => b.toolOn(x.id))?.icon ?? "move"} className="size-4 text-accent" />
          {t.map.tools}
          <Icon name="up" className="size-4 text-muted" />
        </button>
      )}
    </div>
  );
}
