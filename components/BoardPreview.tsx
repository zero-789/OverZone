import Image, { type StaticImageData } from "next/image";
import type { Item } from "./Drawing";

// What a saved board looks like, small: its drawings, circles and players on the map, or on the video's cover.
// ponytail: rotation of rectangles and text is left out at this size
export type Saved = {
  items?: Item[]; pins?: { x: number; y: number; map?: string }[];
  circles?: { map: string; x: number; y: number; d: number }[];
  units?: { map: string; kind?: string; name?: string; color: string; path: { x: number; y: number }[] }[];
};
const list = <T,>(v: T[] | undefined): T[] => (Array.isArray(v) ? v : []);

// art: the map picture; on the video there is none and the caller puts the cover behind this
export default function BoardPreview({ data, map, metres = 8000, art, big = false, scale }: { data: Saved; map?: string; metres?: number; art?: StaticImageData | string; big?: boolean; scale?: number }) {
  const f = scale ? 1 / scale : 1; // scale = screen pixels for one of the 1000: signs keep their size when you zoom, like on Maps
  const [w, h] = map ? [1000, 1000] : [1600, 900];
  const here = <T extends { map?: string }>(v: T[] | undefined) => list(v).filter((x) => !map || x.map === map);
  return (
    <>
      {art && <Image src={art} alt="" fill unoptimized={typeof art === "string"} sizes={big ? "(min-width: 1024px) 60vw, 100vw" : "(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"} className="object-cover" />}
      <svg aria-hidden viewBox={`0 0 ${w} ${h}`} fill="none" strokeLinecap="round" strokeLinejoin="round" className="absolute inset-0 size-full">
        {here(data.circles).map((c, i) => <circle key={i} cx={c.x * w} cy={c.y * h} r={(c.d / 2 / metres) * w} stroke="#fff" strokeWidth={scale ? 3 * f : 5} />)}
        {here(data.items).map((it) => {
          const p = list(it.points);
          const line = { stroke: it.color, strokeWidth: big ? (it.width || 4) * f : Math.max(6, (it.width || 4) * 2) };
          if (it.type === "circle") return <circle key={it.id} cx={p[0]} cy={p[1]} r={Math.hypot(p[2] - p[0], p[3] - p[1])} {...line} />;
          if (it.type === "rect") return <path key={it.id} d={`M${p[0]} ${p[1]}H${p[2]}V${p[3]}H${p[0]}Z`} {...line} />;
          if (it.type === "text") return <text key={it.id} x={p[0]} y={p[1]} dominantBaseline="hanging" fill={it.color} stroke="#080a10" strokeWidth={6 * f} paintOrder="stroke" fontSize={big ? it.size * f : Math.max(34, it.size * 1.5)} fontWeight={700}>{it.text}</text>;
          if (it.type === "rings") return [1, 2, 3, 4].map((n) => <circle key={it.id + n} cx={p[0]} cy={p[1]} r={(n * it.step_m * 1000) / metres} {...line} strokeWidth={4 * f} />);
          if (it.type === "cone") {
            const r = Math.hypot(p[2] - p[0], p[3] - p[1]);
            const at = (side: number) => {
              const a = Math.atan2(p[3] - p[1], p[2] - p[0]) + (side * it.angle * Math.PI) / 360;
              return `${p[0] + r * Math.cos(a)} ${p[1] + r * Math.sin(a)}`;
            };
            return <path key={it.id} d={`M${p[0]} ${p[1]}L${at(-1)}A${r} ${r} 0 ${it.angle > 180 ? 1 : 0} 1 ${at(1)}Z`} {...line} strokeWidth={4 * f} fill={it.color} fillOpacity={0.3} />;
          }
          const a = it.type === "arrow" ? Math.atan2(p[p.length - 1] - p[p.length - 3], p[p.length - 2] - p[p.length - 4]) : null;
          const head = scale ? 20 * f : 34, end = [p[p.length - 2], p[p.length - 1]];
          return (
            <g key={it.id} {...line} opacity={it.type === "highlight" ? 0.5 : 1}>
              <polyline points={p.join(" ")} />
              {a !== null && <path d={`M${end[0] - head * Math.cos(a - 0.5)} ${end[1] - head * Math.sin(a - 0.5)}L${end[0]} ${end[1]}L${end[0] - head * Math.cos(a + 0.5)} ${end[1] - head * Math.sin(a + 0.5)}`} />}
            </g>
          );
        })}
        {here(data.units).filter((u) => list(u.path).length > 0).map((u, i) => (
          <g key={i}>
            <polyline points={u.path.map((q) => `${q.x * w},${q.y * w}`).join(" ")} stroke={u.color} strokeWidth={(scale ? 4 : 6) * f} />
            <circle cx={u.path[0].x * w} cy={u.path[0].y * w} r={(scale ? 13 : 18) * f} fill={u.color} stroke="#080a10" strokeWidth={(scale ? 4 : 6) * f} />
            {big && <text x={u.path[0].x * w} y={u.path[0].y * w + (scale ? 30 : 42) * f} textAnchor="middle" fill="#fff" stroke="#080a10" strokeWidth={(scale ? 4 : 5) * f} paintOrder="stroke" fontSize={(scale ? 14 : 20) * f} fontWeight={700}>{u.name}</text>}
          </g>
        ))}
        {here(data.pins).map((q, i) => <circle key={i} cx={q.x * w} cy={q.y * h} r={(scale ? 10 : 14) * f} fill="#ffb020" stroke="#080a10" strokeWidth={(scale ? 4 : 6) * f} />)}
      </svg>
    </>
  );
}
