"use client";

import { useMemo } from "react";

// Big words that fill the width they get: the text is split into even lines, and each line gets its own size (cqw = share of the box).
// tall = how high the block may be, as a part of its width. room = its greatest height as a CSS length: then the block gets narrower.
let pen: CanvasRenderingContext2D | null = null;
function width(s: string) {
  if (!pen) { pen = document.createElement("canvas").getContext("2d")!; pen.font = `700 100px ${getComputedStyle(document.documentElement).getPropertyValue("--font-condensed")}, sans-serif`; }
  return pen.measureText(s).width;
}
// the split with the smallest widest line
function split(text: string, tall: number) {
  const words = text.split(" "), w = words.map(width), gap = width(" "), n = words.length;
  const total = w.reduce((a, b) => a + b + gap, 0);
  const k = Math.max(1, Math.min(n, Math.round(Math.sqrt((tall * total) / 95))));
  const len = (i: number, j: number) => { let s = -gap; for (let x = i; x < j; x++) s += w[x] + gap; return s; };
  const best: { cost: number; cut: number }[][] = [Array.from({ length: n + 1 }, (_, j) => ({ cost: j ? len(0, j) : Infinity, cut: 0 }))];
  for (let r = 1; r < k; r++) best.push(Array.from({ length: n + 1 }, (_, j) => {
    let b = { cost: Infinity, cut: 0 };
    for (let i = r; i < j; i++) { const c = Math.max(best[r - 1][i].cost, len(i, j)); if (c < b.cost) b = { cost: c, cut: i }; }
    return b;
  }));
  const lines: { text: string; from: number; w: number }[] = [];
  for (let r = k - 1, j = n; r >= 0; r--) { const i = r ? best[r][j].cut : 0; lines.unshift({ text: words.slice(i, j).join(" "), from: i, w: len(i, j) }); j = i; }
  return lines;
}

export default function FitText({ parts, tall, room, max = "12rem", at = Infinity, hot = "text-accent", className = "" }: {
  parts: string[]; tall: number; room?: string; max?: string; at?: number; hot?: string; className?: string; // at = the part that is being said, later ones wait. hot = the colour of the last part
}) {
  const lines = useMemo(() => split(parts.join(" "), tall), [parts, tall]);
  const ends = useMemo(() => parts.map((_, i) => parts.slice(0, i + 1).join(" ").split(" ").length), [parts]);
  const widest = Math.max(...lines.map((l) => l.w));
  const size = (l: { w: number }) => 9900 / Math.max(l.w, widest * 0.62);
  const high = lines.reduce((n, l) => n + size(l) * 0.0095, 0); // height for a width of 1
  return (
    <span className={`block ${className}`} style={{ containerType: "inline-size", maxWidth: room && `calc(${room} / ${high.toFixed(3)})` }}>
      {lines.map((l) => (
        <span key={l.from} className="display block whitespace-nowrap leading-[0.95]" style={{ fontSize: `min(${max}, ${size(l).toFixed(2)}cqw)` }}>
          {l.text.split(" ").map((x, i) => {
            const part = ends.findIndex((e) => l.from + i < e);
            return <span key={i} className={`say-line inline-block ${part === parts.length - 1 && parts.length > 1 ? hot : ""}`} data-wait={part > at || undefined} style={{ "--d": `${(l.from + i - (part ? ends[part - 1] : 0)) * 45}ms` } as React.CSSProperties}>{x}{i < l.text.split(" ").length - 1 ? "\u00a0" : " "}</span>;
          })}
        </span>
      ))}
    </span>
  );
}
