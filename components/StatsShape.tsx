import { t } from "@/lib/i18n";
import { useGlide } from "@/lib/motion";
import type { Field } from "@/lib/readCard";
import { type Game, overall } from "@/lib/stats";

export const AXES = ["elims", "damage", "assists", "rescue", "survived"] as const satisfies readonly Field[];
export type Side = { id: string; name: string; games: Game[]; who: string }; // who "" = the whole team

export const valuesOf = (s: Side) => AXES.map((f) => overall(s.games, f, s.who) ?? 0);
// the edge of the shape = the best number among everyone it is compared with
export const topOf = (all: number[][]) => AXES.map((_, i) => Math.max(...all.map((v) => v[i]), 0));

const at = (i: number, r: number) => { const a = (i / AXES.length) * 2 * Math.PI - Math.PI / 2; return [Math.cos(a) * r, Math.sin(a) * r]; };
const ring = (r: (i: number) => number) => AXES.map((_, i) => at(i, r(i)).map((n) => n.toFixed(1)).join(",")).join(" ");
const R = 70;

// What a player is good at, at a glance. The first shape lies on top
export default function Shape({ shapes, top, label, ms, className = "" }: { shapes: { values: number[]; color: string }[]; top: number[]; label: string; ms?: number; className?: string }) {
  return (
    <svg viewBox="-134 -92 268 176" role="img" aria-label={label} className={className}>
      {[1, 2 / 3, 1 / 3].map((k) => <polygon key={k} points={ring(() => R * k)} fill="none" className="stroke-line" />)}
      {AXES.map((f, i) => {
        const [x, y] = at(i, R), [lx, ly] = at(i, R + 11);
        return (
          <g key={f}>
            <line x2={x} y2={y} className="stroke-line" />
            <text x={lx} y={ly + 4} textAnchor={Math.abs(lx) < 5 ? "middle" : lx > 0 ? "start" : "end"} className="fill-muted text-[12px]">{t.stats.fields[f]}</text>
          </g>
        );
      })}
      {[...shapes].reverse().map((s, n) => (
        <Area key={shapes.length - n} far={AXES.map((_, i) => (top[i] ? Math.max(0.03, s.values[i] / top[i]) : 0.03) * R)} color={s.color} ms={ms} />
      ))}
    </svg>
  );
}
// flows into the next player instead of jumping
function Area({ far, color, ms }: { far: number[]; color: string; ms?: number }) {
  const now = useGlide(far, ms);
  return <polygon points={ring((i) => now[i])} className={`shape-in ${color}`} strokeWidth={2} strokeLinejoin="round" fillOpacity={0.22} />;
}
export const tone = { a: "fill-accent stroke-accent", b: "fill-link stroke-link" };
