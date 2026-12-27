"use client";

import dynamic from "next/dynamic";
import type Konva from "konva";
import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Arrow, Circle, Group, Line, Rect, Text } from "react-konva";
import { t } from "@/lib/i18n";
import { fmtTime } from "@/lib/speeds";
import { Preset, Unit, UnitKind, Units, checkpointOf, isNamed, keepUnit, legMetres, pathMetres, presetOf, removePreset, speedOf, unitAt, useLibrary, usePlayhead } from "@/lib/units";
import { Pill } from "./BoardShapes";
import Icon from "./Icons";
import type { Board } from "./useBoard";

const PhotoWindow = dynamic(() => import("./PhotoWindow"), { ssr: false });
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
  // Drawn once at its size on the screen and kept as a picture: moving and zooming a map with 20 logos and names stays light
  const once = useRef<Konva.Group>(null);
  useLayoutEffect(() => {
    once.current!.clearCache();
    once.current!.cache({ pixelRatio: Math.max(2, window.devicePixelRatio) }); // 2 = also sharp in a downloaded image
  }, [img, unit.name, unit.color, unit.kind, label, selected]);
  const r = 17, inner = r - 2;
  const fill = img
    ? {
        fillPatternImage: img,
        fillPatternScale: { x: (2 * inner) / img.width, y: (2 * inner) / img.height },
        fillPatternOffset: { x: img.width / 2, y: img.height / 2 },
        fillPatternRepeat: "no-repeat",
      }
    : { fill: "#0b0f16" };
  return (
    <Group x={x * MAP} y={y * MAP} scaleX={1 / scale} scaleY={1 / scale}>
      <Group ref={once}>
        {selected && (
          <Circle radius={r + 7} stroke="#ffffff" strokeWidth={1.5} dash={[5, 4]} shadowColor={unit.color} shadowBlur={18} shadowOpacity={0.9} />
        )}
        {unit.kind === "team" ? (
          // a square starts at its corner, so its picture has to be moved to the middle
          <Rect x={-r} y={-r} width={2 * r} height={2 * r} cornerRadius={6} stroke={unit.color} strokeWidth={3} {...fill} fillPatternX={r} fillPatternY={r} />
        ) : (
          <Circle radius={r} stroke={unit.color} strokeWidth={3} {...fill} />
        )}
        {!img && (
          <Text x={-r} y={-6.5} width={34} align="center" fontSize={13} fontStyle="bold" fill={unit.color} text={label} />
        )}
        <Text x={-70} y={r + 4} width={140} align="center" fontSize={12}
          fontStyle="bold" fill="#ffffff" stroke="#080b11" strokeWidth={3} fillAfterStrokeEnabled text={unit.name} />
      </Group>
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

function Badge({ of, text, className }: { of: { kind: UnitKind; color: string; photo?: string }; text: string; className: string }) {
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden border-2 bg-panel font-bold ${of.kind === "team" ? "rounded-lg" : "rounded-full"} ${className}`}
      style={{ borderColor: of.color, color: of.color }}>
      {of.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={of.photo} alt="" decoding="async" className="size-full object-cover" />
      ) : text}
    </span>
  );
}

function Row({ units, unit, label, active, routing, selected, onPlace, onRoute, onPick, onPhoto, lib, metric }: {
  metric: boolean; units: Units; unit: Unit; label: string; active: boolean; routing: boolean; selected: boolean;
  onPlace: (id: string) => void; onRoute: (id: string) => void; onPick: (id: string) => void;
  onPhoto: (id: string) => void; lib: Preset[];
}) {
  const placed = unit.path.length > 0;
  const saved = presetOf(lib, unit);
  const before = useRef<Preset | undefined>(undefined); // the saved one, from before the name was changed
  const later = useRef<ReturnType<typeof setTimeout>>(undefined);
  // the same change goes to the saved one. Only what is different is written, so Undo gets no empty steps
  const keep = (u: Unit, was?: Preset) => {
    const take = keepUnit(u, was), now = Object.entries(take).filter(([k, v]) => u[k as keyof Unit] !== v);
    if (now.length) units.update(u.id, Object.fromEntries(now));
  };
  return (
    <div onClick={() => onPick(unit.id)}
      className={`glow rounded-xl border p-2 ${selected ? "border-accent bg-line/60" : "border-line bg-bg"}`}>
      <div className="flex items-center gap-2">
        <button data-tip={t.squad.photo} aria-label={t.squad.photo} onClick={(e) => { e.stopPropagation(); onPhoto(unit.id); }} className="shrink-0">
          <Badge of={unit} text={label} className="size-10 text-sm pointer-coarse:size-11" />
        </button>
        <input value={unit.name} aria-label={t.squad.name} maxLength={24} onClick={(e) => e.stopPropagation()} enterKeyHint="done"
          onFocus={() => { before.current = saved; }}
          onChange={(e) => units.update(unit.id, { name: e.target.value })}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur(); }}
          onBlur={() => { if (saved?.name !== unit.name || saved.id !== before.current?.id) keep(unit, before.current); }}
          className="min-w-0 flex-1 rounded bg-transparent px-1 py-1 text-sm font-bold outline-none focus:bg-line" />
        <input type="color" value={unit.color} aria-label={t.squad.colour} data-tip={t.squad.colour}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            const color = e.target.value;
            units.update(unit.id, { color });
            clearTimeout(later.current); // not for every step while the colour is dragged
            if (saved) later.current = setTimeout(() => keepUnit({ ...unit, color }, saved), 500);
          }}
          className="size-6 shrink-0 cursor-pointer rounded border border-line bg-transparent p-0 pointer-coarse:size-9" />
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
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 px-0.5 text-xs text-muted">
        <p>{routeLine(unit, units.metres, metric)}</p>
        {saved ? <p className="ms-auto flex items-center gap-1"><Icon name="check" className="size-3.5 text-accent" />{t.crew.saved}</p>
          : (unit.photo || isNamed(unit)) && (
            <button onClick={(e) => { e.stopPropagation(); keep(unit); }} className="ms-auto flex items-center gap-1 font-bold text-link hover:text-accent">
              <Icon name="bookmark" className="size-3.5" />{t.crew.save}
            </button>
          )}
      </div>
    </div>
  );
}

const FEW = 8; // so many saved ones show at once

// One panel for crew, one for teams: same component, different list
export function RosterPanel({ kind, b }: { kind: UnitKind; b: Board }) {
  const { units, addUnit: onAdd } = b;
  const adding = b.adding?.kind === kind && !b.adding.preset; // every tap on the map places the next one
  const lib = useLibrary();
  const [editing, setEditing] = useState(false), [all, setAll] = useState(false), [photo, setPhoto] = useState<string | null>(null);
  const mine = units.mapUnits.filter((u) => u.kind === kind);
  const saved = lib.filter((p) => p.kind === kind).reverse(); // newest first
  const word = kind === "player" ? t.crew : t.rivals;
  const shot = mine.find((u) => u.id === photo);
  return (
    <div className="space-y-2">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <p className="text-xs font-bold text-muted">{word.mine}{saved.length > 0 && ` · ${saved.length}`}</p>
        {saved.length > 0 && <button aria-pressed={editing} onClick={() => setEditing(!editing)} className="px-2 py-1 text-xs font-bold text-link hover:text-accent">{editing ? t.crew.done : t.crew.edit}</button>}
      </div>
      {saved.length === 0 ? <p className="text-xs leading-relaxed text-muted">{word.mineEmpty}</p> : (
        <ul className="grid grid-cols-2 gap-1.5">
          {(all ? saved : saved.slice(0, FEW)).map((p) => {
            const on = mine.find((u) => presetOf(lib, u)?.id === p.id), held = b.adding?.preset?.id === p.id;
            const name = (text: string) => text.replace("{name}", () => p.name);
            return (
              <li key={p.id}>
                <button aria-label={name(editing ? t.crew.forget : on ? t.crew.onMap : t.crew.addSaved)} data-tip={name(editing ? t.crew.forget : on ? t.crew.onMap : t.crew.addSaved)}
                  onClick={() => { if (!editing) return on ? b.pickUnit(on.id) : onAdd(kind, p); removePreset(p.id); if (saved.length === 1) setEditing(false); }}
                  className={`glow flex w-full items-center gap-2 rounded-xl border p-1.5 text-start text-sm font-bold pointer-coarse:min-h-15 ${held ? "border-accent bg-accent text-bg" : "border-line bg-bg"}`}>
                  <Badge of={p} text={initials(p.name)} className="size-9 text-xs pointer-coarse:size-11" />
                  <span className="min-w-0 flex-1 truncate">{p.name}</span>
                  {editing ? <Icon name="trash" className="size-4 shrink-0 text-red-400" /> : on && <Icon name="check" className="size-4 shrink-0 text-accent" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {!all && saved.length > FEW && <button onClick={() => setAll(true)} className="w-full py-1 text-xs font-bold text-link hover:text-accent">{t.crew.showAll.replace("{n}", String(saved.length))}</button>}

      <p className="pt-2 text-xs font-bold text-muted">{word.title} · {mine.length}</p>
      {mine.map((u) => (
        <Row metric={b.metric} key={u.id} units={units} unit={u} lib={lib} label={labelFor(units.mapUnits, u)}
          active={b.placing === u.id} routing={b.routing === u.id} selected={b.sel.units.includes(u.id)}
          onPlace={b.startPlace} onRoute={b.startRoute} onPick={b.pickUnit} onPhoto={setPhoto} />
      ))}
      <button onClick={() => onAdd(kind)} aria-pressed={adding}
        className={`glow flex w-full items-center justify-center gap-2 rounded-xl border py-2.5 text-sm font-bold ${
          adding ? "border-accent bg-accent text-bg" : "border-dashed border-line text-muted hover:text-text"}`}>
        <Icon name={adding ? "check" : "plus"} className="size-4" /> {adding ? t.crew.addDone : word.add}
      </button>
      <p className="pt-1 text-xs leading-relaxed text-muted">{word.help}</p>
      {shot && (
        <PhotoWindow unit={shot} onClose={() => setPhoto(null)} onSave={(pic) => {
          const next = { ...shot, photo: pic };
          units.update(shot.id, { photo: pic, ...keepUnit(next, presetOf(lib, shot)) });
          setPhoto(null);
        }} />
      )}
    </div>
  );
}
