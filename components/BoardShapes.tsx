"use client";

import { memo } from "react";
import { Circle, Group, Line, Path, Rect, Text } from "react-konva";
import { Zone, zid } from "@/lib/board";
import { Marker, markerTypes } from "@/lib/markers";
import { Timeline } from "@/lib/replay";
import { Units, usePlayhead } from "@/lib/units";
import { DrawingShapes, Item, partOf } from "./Drawing";
import { paths } from "./Icons";

const MAP = 1000;

// Dark pill with white text: every distance on the map looks like this.
// The letters keep one size and the scale makes them right: a new size per frame made a pinch measure every word again
export function Pill({ x, y, text, scale, color = "#ffffff", size = 12 }: {
  x: number; y: number; text: string; scale: number; color?: string; size?: number;
}) {
  const k = 1 / scale;
  const w = (text.length * size * 0.6 + 16) * k;
  const h = (size + 9) * k;
  return (
    <Group x={x} y={y}>
      <Rect x={-w / 2} y={-h / 2} width={w} height={h} cornerRadius={h / 2} fill="rgba(8,11,17,0.94)" stroke={color} strokeWidth={1.5} strokeScaleEnabled={false} />
      <Text x={-w / 2} y={-h / 2} scaleX={k} scaleY={k} width={w * scale} height={size + 9} align="center" verticalAlign="middle" fontSize={size} fontStyle="bold" fill="#ffffff" text={text} />
    </Group>
  );
}

// Measure: legs = metres of each leg. A leg too short for its label shows none.
export function MeasureShapes({ points, legs, scale, total }: {
  points: { x: number; y: number }[]; legs: number[]; scale: number; total?: string;
}) {
  const k = 1 / scale;
  const flat = points.flatMap((p) => [p.x, p.y]);
  const last = points[points.length - 1];
  return (
    <>
      <Line points={flat} stroke="#080b11" strokeWidth={7} strokeScaleEnabled={false} lineJoin="round" lineCap="round" opacity={0.85} />
      <Line points={flat} stroke="#ffb020" strokeWidth={3} strokeScaleEnabled={false} lineJoin="round" lineCap="round" />
      {points.map((p, i) => (
        <Circle key={i} x={p.x} y={p.y} radius={5.5 * k} fill={i ? "#ffffff" : "#ffb020"} stroke="#080b11" strokeWidth={2} strokeScaleEnabled={false} />
      ))}
      {legs.map((m, i) => {
        const a = points[i];
        const b = points[i + 1];
        return b && Math.hypot(b.x - a.x, b.y - a.y) * scale > 64 ? (
          <Pill key={`l${i}`} x={(a.x + b.x) / 2} y={(a.y + b.y) / 2} scale={scale} color="#ffb020" size={13} text={`${Math.round(m)} m`} />
        ) : null;
      })}
      {total && last && <Pill x={last.x} y={last.y - 24 * k} scale={scale} color="#ffb020" size={14} text={total} />}
    </>
  );
}

export const CircleShapes = memo(function CircleShapes({ list, metres, scale, selected, hot }: {
  list: Zone[]; metres: number; scale: number; selected: string[]; hot: string | null;
}) {
  const k = 1 / scale;
  return list.map((c) => {
    const id = zid(c);
    const red = hot === id;
    const sel = selected.includes(id);
    return (
      <Group key={id} x={c.x * MAP} y={c.y * MAP}>
        <Circle radius={(c.d * MAP) / (2 * metres)} stroke={red ? "#ff4d4d" : "#ffffff"} strokeWidth={red || sel ? 4 : 2} strokeScaleEnabled={false} />
        <Circle radius={7 * k} fill="#ffffff" stroke="#000000" strokeWidth={1.5} strokeScaleEnabled={false} />
        {sel && <Circle radius={14 * k} stroke="#ffffff" strokeWidth={1.5} strokeScaleEnabled={false} dash={[5 * k, 4 * k]} />}
        {c.z ? <Text x={-20 * k} y={-24 * k} scaleX={k} scaleY={k} width={40} align="center" fontSize={13} fontStyle="bold" fill="#ffffff"
          stroke="#080b11" strokeWidth={3} fillAfterStrokeEnabled text={`C${c.z}`} /> : null}
      </Group>
    );
  });
});

export const PinShapes = memo(function PinShapes({ list, scale, selected, hot, tall = MAP }: {
  list: Marker[]; scale: number; selected: string[]; hot: string | null; tall?: number; // tall = height of the space when it is 1000 wide
}) {
  const k = 1 / scale;
  return list.map((m) => {
    const type = markerTypes.find((x) => x.id === m.type)!;
    const sel = selected.includes(m.id);
    const red = hot === m.id;
    return (
      <Group key={m.id} x={m.x * MAP} y={m.y * tall}>
        <Circle radius={13 * k} fill="#0b0f16" stroke={red ? "#ff4d4d" : type.color} strokeWidth={red ? 5 : 2.5} strokeScaleEnabled={false}
          shadowColor={type.color} shadowBlur={sel ? 16 : 0} shadowOpacity={0.9} />
        <Path data={paths[m.type].join(" ")} stroke={type.color} strokeWidth={2} lineCap="round" lineJoin="round"
          x={-8 * k} y={-8 * k} scaleX={(16 / 24) * k} scaleY={(16 / 24) * k} />
        {sel && <Circle radius={20 * k} stroke="#ffffff" strokeWidth={1.5} strokeScaleEnabled={false} dash={[5 * k, 4 * k]} />}
      </Group>
    );
  });
});

const none: string[] = [];
// The part of the replay that changes every frame: the plane, the drawing being drawn, the closing circle.
// Everything already done is drawn by the board itself, so the big list is not redrawn 60 times a second.
export function ReplayNow({ units, tl, items, circles, metres, scale }: {
  units: Units; tl: Timeline; items: Item[]; circles: Zone[]; metres: number; scale: number;
}) {
  const { t } = usePlayhead(units.player);
  if (t === null) return null;
  const unit = MAP / metres;
  const step = tl.steps.find((s) => t > s.from && t < s.to);
  const drawn = step && items.find((i) => i.id === step.id);
  const part = step ? (t - step.from) / (step.to - step.from) : 0;
  const now: Item[] = !drawn ? [] : [drawn.type === "flight" ? { ...drawn, at: part } : partOf(drawn, part)];
  // the blue circle closes from the last one onto the next, like in the game
  const n = tl.circles.findIndex((c) => t >= c.from && t < c.to);
  const to = n > 0 ? circles.find((c) => zid(c) === tl.circles[n].id) : undefined;
  const from = n > 0 ? circles.find((c) => zid(c) === tl.circles[n - 1].id) : undefined;
  const f = n > 0 ? Math.max(0, (t - tl.circles[n].from) / (tl.circles[n].to - tl.circles[n].from) - 0.25) / 0.75 : 0;
  const mix = (a: number, b: number) => a + (b - a) * f;
  return (
    <>
      {now.length > 0 && <DrawingShapes items={now} unit={unit} scale={scale} selected={none} hot={null} />}
      {from && to && (
        <Circle x={mix(from.x, to.x) * MAP} y={mix(from.y, to.y) * MAP} radius={(mix(from.d, to.d) * unit) / 2}
          stroke="#3b9dff" strokeWidth={4} strokeScaleEnabled={false} shadowColor="#3b9dff" shadowBlur={12} />
      )}
    </>
  );
}
