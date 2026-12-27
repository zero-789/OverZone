"use client";

import { memo, useEffect, useState } from "react";
import { Arrow, Circle, Group, Line, Rect, Text } from "react-konva";
import { t } from "@/lib/i18n";
import { fmtTime } from "@/lib/speeds";
import { Preset, Unit, UnitKind, Units, checkpointOf, legMetres, pathMetres, readPhoto, speedOf, unitAt, useLibrary, usePlayhead } from "@/lib/units";
import { Pill } from "./BoardShapes";
import Icon from "./Icons";
import type { Board } from "./useBoard";

const MAP = 1000;

function useImage(src?: string) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) return;
    const i = new window.Image();
    i.onload = () => setImg(i);
    i.src = src;
    return () => {
      i.onload = null;
    };
  }, [src]);
  return src ? img : null;
}

const initials = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const s = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2);
  return s.toUpperCase();
};

// players are numbered 1.. in the order they were added
export const labelFor = (list: Unit[], unit: Unit) =>
  unit.kind === "team"
    ? initials(unit.name)
    : String(list.filter((u) => u.kind === "player").indexOf(unit) + 1);

function UnitDot({ unit, x, y, label, scale, selected }: {
  unit: Unit; x: number; y: number; label: string; scale: number; selected: boolean;
}) {
  const img = useImage(unit.photo);
  const k = 1 / scale;
  const r = 17 * k;
  const inner = r - 2 * k;
  const fill = img
    ? {
        fillPatternImage: img,
        fillPatternScale: { x: (2 * inner) / img.width, y: (2 * inner) / img.height },
        fillPatternOffset: { x: img.width / 2, y: img.height / 2 },
        fillPatternRepeat: "no-repeat",
      }
    : { fill: "#0b0f16" };
  return (
    <Group x={x * MAP} y={y * MAP}>
      {selected && (
        <Circle radius={r + 7 * k} stroke="#ffffff" strokeWidth={1.5} strokeScaleEnabled={false}
          dash={[5 * k, 4 * k]} shadowColor={unit.color} shadowBlur={18} shadowOpacity={0.9} />
      )}
      {unit.kind === "team" ? (
        <Rect x={-r} y={-r} width={2 * r} height={2 * r} cornerRadius={6 * k}
          stroke={unit.color} strokeWidth={3} strokeScaleEnabled={false} {...fill}
          fillPatternX={r} fillPatternY={r} />
      ) : (
        <Circle radius={r} stroke={unit.color} strokeWidth={3} strokeScaleEnabled={false} {...fill} />
      )}
      {!img && (
        <Text x={-r} y={-6.5 * k} scaleX={k} scaleY={k} width={34} align="center" fontSize={13} fontStyle="bold"
          fill={unit.color} text={label} />
      )}
      <Text x={-70 * k} y={r + 4 * k} scaleX={k} scaleY={k} width={140} align="center" fontSize={12}
        fontStyle="bold" fill="#ffffff" stroke="#080b11" strokeWidth={3} fillAfterStrokeEnabled text={unit.name} />
    </Group>
  );
}

// list = who to draw, bottom first. routes = false hides the lines (a replay option).
// Routes and checkpoints are drawn here too; the replay moves the dots along them.
export const UnitShapes = memo(function UnitShapes({ units, list, scale, selected, info, routes = true }: {
  units: Units; list: Unit[]; scale: number; selected: string[]; info: boolean; routes?: boolean;
}) {
  const { t: head } = usePlayhead(units.player);
  const k = 1 / scale;
  return (
    <>
      {list.map((u) => {
        if (!routes || u.path.length < 2 || !units.routeUp(u, head)) return null;
        const flat = u.path.flatMap((p) => [p.x * MAP, p.y * MAP]);
        const sel = selected.includes(u.id);
        return (
          <Group key={`r${u.id}`} opacity={sel ? 1 : 0.8}>
            <Line points={flat} stroke="#080b11" strokeWidth={sel ? 7 : 5.5} strokeScaleEnabled={false} lineCap="round" lineJoin="round" />
            <Line points={flat} stroke={u.color} strokeWidth={sel ? 4 : 3} strokeScaleEnabled={false} lineCap="round" lineJoin="round"
              dash={[10 * k, 7 * k]} />
            {u.path.slice(1).map((p, i) => {
              const a = u.path[i];
              const m = legMetres(a, p, units.metres);
              const mx = ((a.x + p.x) / 2) * MAP;
              const my = ((a.y + p.y) / 2) * MAP;
              const dx = (p.x - a.x) * MAP;
              const dy = (p.y - a.y) * MAP;
              const label = `${Math.round(m)} m · ${fmtTime(m / speedOf(u))}`;
              return (
                <Group key={i}>
                  <Arrow points={[mx - (dx / (Math.hypot(dx, dy) || 1)) * 5 * k, my - (dy / (Math.hypot(dx, dy) || 1)) * 5 * k, mx + (dx / (Math.hypot(dx, dy) || 1)) * 5 * k, my + (dy / (Math.hypot(dx, dy) || 1)) * 5 * k]}
                    fill={u.color} stroke={u.color} strokeWidth={2} strokeScaleEnabled={false} pointerLength={9 * k} pointerWidth={9 * k} />
                  {info && (
                    <Pill x={mx} y={my - 18 * k} scale={scale} color={u.color} text={label} />
                  )}
                </Group>
              );
            })}
            {u.path.slice(1).map((p, i) => (
              <Group key={`c${i}`} x={p.x * MAP} y={p.y * MAP}>
                <Circle radius={9 * k} fill="#080b11" stroke={u.color} strokeWidth={2.5} strokeScaleEnabled={false} />
                <Text x={-9 * k} y={-5.5 * k} scaleX={k} scaleY={k} width={18} align="center" fontSize={10.5} fontStyle="bold"
                  fill={u.color} text={String(checkpointOf(u, i + 1))} />
              </Group>
            ))}
          </Group>
        );
      })}
      {list.map((u) => {
        const p = unitAt(u, units.timeOf(u, head), units.metres);
        return p ? (
          <UnitDot key={u.id} unit={u} x={p.x} y={p.y} scale={scale} label={labelFor(units.mapUnits, u)}
            selected={selected.includes(u.id)} />
        ) : null;
      })}
    </>
  );
});

const routeLine = (u: Unit, metres: number, metric: boolean) => {
  const m = pathMetres(u.path, metres);
  const n = Math.max(0, u.path.length - 1);
  if (!n) return t.crew.noRoute;
  const stops = (n === 1 ? t.crew.stop : t.crew.stops).replace("{n}", String(n));
  if (!metric) return stops;
  return `${stops} · \u2068${m >= 1000 ? (m / 1000).toFixed(2) + " km" : Math.round(m) + " m"}\u2069 · ${fmtTime(m / speedOf(u))}`; // the two signs keep "5 km" together in Arabic
};

function Row({ units, unit, label, active, routing, selected, onPlace, onRoute, onPick, onSave, lib, metric }: {
  metric: boolean; units: Units; unit: Unit; label: string; active: boolean; routing: boolean; selected: boolean;
  onPlace: (id: string) => void; onRoute: (id: string) => void; onPick: (id: string) => void;
  onSave: (u: Unit) => void; lib: Preset[];
}) {
  const placed = unit.path.length > 0;
  const saved = lib.some((p) => p.kind === unit.kind && p.name === unit.name && p.photo === unit.photo && p.color === unit.color);
  return (
    <div onClick={() => onPick(unit.id)}
      className={`glow rounded-xl border p-2 ${selected ? "border-accent bg-line/60" : "border-line bg-bg"}`}>
      <div className="flex items-center gap-2">
        <label data-tip={t.squad.photo} onClick={(e) => e.stopPropagation()}
          className={`relative grid size-10 shrink-0 cursor-pointer place-items-center overflow-hidden border-2 bg-panel text-sm font-bold ${
            unit.kind === "team" ? "rounded-lg" : "rounded-full"
          }`}
          style={{ borderColor: unit.color, color: unit.color }}>
          {unit.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={unit.photo} alt="" className="size-full object-cover" />
          ) : (
            label
          )}
          <input type="file" accept="image/*" className="sr-only"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              try {
                units.update(unit.id, { photo: await readPhoto(file) });
              } catch {
                /* not an image: ignore */
              }
            }} />
        </label>
        <input value={unit.name} aria-label={t.squad.name} maxLength={24} onClick={(e) => e.stopPropagation()}
          onChange={(e) => units.update(unit.id, { name: e.target.value })}
          className="min-w-0 flex-1 rounded bg-transparent px-1 py-1 text-sm font-bold outline-none focus:bg-line" />
        <input type="color" value={unit.color} aria-label={t.squad.colour} data-tip={t.squad.colour}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => units.update(unit.id, { color: e.target.value })}
          className="size-6 shrink-0 cursor-pointer rounded border border-line bg-transparent p-0" />
        <button aria-label={t.squad.remove} data-tip={t.squad.remove}
          onClick={(e) => { e.stopPropagation(); units.remove(unit.id); }}
          className="grid size-7 shrink-0 place-items-center rounded text-muted hover:bg-line hover:text-text">
          <Icon name="close" className="size-4" />
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
        <button onClick={() => onPlace(unit.id)}
          className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold ${
            active ? "bg-accent text-bg" : "border border-line hover:bg-line"
          }`}>
          <Icon name="pin" className="size-3.5" />
          {active ? t.squad.tap : placed ? t.squad.move : t.squad.place}
        </button>
        <button onClick={() => onRoute(unit.id)} disabled={!placed}
          className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold disabled:opacity-35 ${
            routing ? "bg-accent text-bg" : "border border-line hover:bg-line"
          }`}>
          <Icon name={routing ? "check" : "route"} className="size-3.5" />
          {routing ? t.crew.done : t.crew.route}
        </button>
        <div className="flex overflow-hidden rounded-md border border-line text-xs font-bold" role="group" aria-label={t.crew.travel}>
          {(["foot", "vehicle"] as const).map((m) => (
            <button key={m} aria-pressed={unit.mode === m} onClick={() => units.update(unit.id, { mode: m })}
              className={`px-2 py-1 ${unit.mode === m ? "bg-line text-text" : "text-muted hover:bg-line/60"}`}>
              {t.crew[m]}
            </button>
          ))}
        </div>
        <button onClick={() => onSave(unit)} disabled={saved} data-tip={saved ? t.crew.saved : t.crew.save}
          aria-label={t.crew.save}
          className={`ms-auto grid size-7 place-items-center rounded-md border ${saved ? "border-accent text-accent" : "border-line text-muted hover:bg-line hover:text-text"}`}>
          <Icon name="bookmark" className="size-3.5" />
        </button>
      </div>
      <p className="mt-1.5 px-0.5 text-xs text-muted">{routeLine(unit, units.metres, metric)}</p>
    </div>
  );
}

// One panel for crew, one for teams: same component, different list
export function RosterPanel({ kind, b }: { kind: UnitKind; b: Board }) {
  const { units, addUnit: onAdd } = b;
  const adding = b.adding?.kind === kind && !b.adding.preset; // every tap on the map places the next one
  const lib = useLibrary();
  const mine = units.mapUnits.filter((u) => u.kind === kind);
  const saved = lib.list.filter((p) => p.kind === kind);
  const word = kind === "player" ? t.crew : t.rivals;
  return (
    <div className="space-y-2">
      <p className="text-xs font-bold text-muted">{word.title} · {mine.length}</p>
      {mine.map((u) => (
        <Row metric={b.metric} key={u.id} units={units} unit={u} lib={lib.list} label={labelFor(units.mapUnits, u)}
          active={b.placing === u.id} routing={b.routing === u.id} selected={b.sel.units.includes(u.id)}
          onPlace={b.startPlace} onRoute={b.startRoute} onPick={b.pickUnit} onSave={lib.save} />
      ))}
      <button onClick={() => onAdd(kind)} aria-pressed={adding}
        className={`glow flex w-full items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-bold ${
          adding ? "border-accent bg-accent text-bg" : "border-dashed border-line text-muted hover:text-text"}`}>
        <Icon name={adding ? "check" : "plus"} className="size-4" /> {adding ? t.crew.addDone : word.add}
      </button>

      <p className="pt-2 text-xs font-bold text-muted">{t.crew.library}</p>
      {saved.length === 0 ? (
        <p className="text-xs leading-relaxed text-muted">{t.crew.libraryEmpty}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {saved.map((p) => (
            <span key={p.id} className="glow flex items-center overflow-hidden rounded-full border border-line bg-bg text-xs font-bold">
              <button onClick={() => onAdd(kind, p)} className="flex items-center gap-1.5 py-1 ps-1 pe-2" data-tip={t.crew.addSaved}>
                <span className={`grid size-5 place-items-center overflow-hidden border text-[9px] ${kind === "team" ? "rounded" : "rounded-full"}`}
                  style={{ borderColor: p.color, color: p.color }}>
                  {p.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.photo} alt="" className="size-full object-cover" />
                  ) : initials(p.name)}
                </span>
                {p.name}
              </button>
              <button aria-label={t.crew.forget} onClick={() => lib.remove(p.id)} className="px-1.5 py-1 text-muted hover:text-text">
                <Icon name="close" className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <p className="pt-1 text-xs leading-relaxed text-muted">{word.help}</p>
    </div>
  );
}
