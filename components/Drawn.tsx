export type Line = { d: string; color: string; ring?: boolean }; // ring: a circle, so it has no arrow head

// each line draws itself, one after the other, again and again (.self-draw in globals.css)
export default function Drawn({ size, lines, wide, children }: { size: string; lines: Line[]; wide: number; children?: React.ReactNode }) {
  return (
    <svg aria-hidden viewBox={size} preserveAspectRatio="xMidYMid slice" fill="none" strokeLinecap="round" strokeLinejoin="round" className="absolute inset-0 size-full">
      {children}
      {lines.map((l, i) => {
        const id = `tip-${l.color.slice(1)}`, delay = { animationDelay: `${i * 0.5}s` };
        return (
          <g key={l.d} strokeWidth={wide}>
            <marker id={id} viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.6" markerHeight="3.6" orient="auto"><path d="M0 0 10 5 0 10Z" fill={l.color} /></marker>
            <path d={l.d} pathLength={1} className="self-draw" stroke="#080a10" strokeOpacity={0.55} strokeWidth={wide * 1.8} style={delay} />
            <path d={l.d} pathLength={1} className="self-draw" stroke={l.color} style={delay} />
            {!l.ring && <path d={l.d} className="self-tip" stroke="transparent" markerEnd={`url(#${id})`} style={delay} />}
          </g>
        );
      })}
    </svg>
  );
}
