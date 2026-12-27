"use client";

import { useEffect, useMemo, useState } from "react";
import type { Voice } from "@/lib/voices";

// Big words that fill the width they get: the text is split into even lines, and each line gets its own size (cqw = share of the box).
// Every line is measured by its real ink, so a g or p never hangs into the line below, in any font.
// tall = how high the block may be, as a part of its width. room = its greatest height as a CSS length: then the block gets narrower.
let pen: CanvasRenderingContext2D | null = null;
const css = (v: Voice) => `${v.italic ? "italic " : ""}${v.weight} 100px ${`${v.font}, var(--font-arabic, sans-serif)`.replace(/var\((--[\w-]+)[^)]*\)/g, (_, x) => getComputedStyle(document.documentElement).getPropertyValue(x) || "sans-serif")}`;
function measure(s: string, v: Voice) { pen ??= document.createElement("canvas").getContext("2d")!; pen.font = css(v); return pen.measureText(s); }

// the split with the smallest widest line
function split(text: string, tall: number, v: Voice) {
  const words = text.split(" "), w = words.map((x) => measure(x, v).width), gap = measure(" ", v).width, n = words.length;
  const total = w.reduce((a, b) => a + b + gap, 0);
  const k = Math.max(1, Math.min(n, Math.round(Math.sqrt((tall * total) / 95))));
  const len = (i: number, j: number) => { let s = -gap; for (let x = i; x < j; x++) s += w[x] + gap; return s; };
  const best: { cost: number; cut: number }[][] = [Array.from({ length: n + 1 }, (_, j) => ({ cost: j ? len(0, j) : Infinity, cut: 0 }))];
  for (let r = 1; r < k; r++) best.push(Array.from({ length: n + 1 }, (_, j) => {
    let b = { cost: Infinity, cut: 0 };
    for (let i = r; i < j; i++) { const c = Math.max(best[r - 1][i].cost, len(i, j)); if (c < b.cost) b = { cost: c, cut: i }; }
    return b;
  }));
  const lines: { text: string; from: number; w: number; top: number; low: number }[] = [];
  for (let r = k - 1, j = n; r >= 0; r--) {
    const i = r ? best[r][j].cut : 0, s = words.slice(i, j).join(" "), m = measure(s, v), base = 0.5 + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 200;
    lines.unshift({ text: s, from: i, w: len(i, j), top: base - m.actualBoundingBoxAscent / 100, low: 1 - base - m.actualBoundingBoxDescent / 100 }); // top, low = the empty part of the line box above and below the ink, in em
    j = i;
  }
  if (v.even) { const top = Math.min(...lines.map((l) => l.top)), low = Math.min(...lines.map((l) => l.low)); for (const l of lines) Object.assign(l, { top, low }); } // lines of one size stand at the same distance
  return lines;
}

export default function FitText({ parts, tall, room, voice, at = Infinity, hot = "text-accent", letters }: {
  parts: string[]; tall: number; room?: string; voice: Voice; at?: number; hot?: string; letters?: boolean; // letters = every letter moves by itself. parts up to at are shown, the rest waits. The last part is the hot one
}) {
  const [ready, setReady] = useState(0);
  useEffect(() => { const again = () => setReady((n) => n + 1); document.fonts.addEventListener("loadingdone", again); document.fonts.load(css(voice)).then(again, () => {}); return () => document.fonts.removeEventListener("loadingdone", again); }, [voice]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- ready: measured again when the font is there
  const lines = useMemo(() => split(parts.join(" "), tall, voice), [parts, tall, voice, ready]);
  const ends = useMemo(() => parts.map((_, i) => parts.slice(0, i + 1).join(" ").split(" ").length), [parts]);
  const widest = Math.max(...lines.map((l) => l.w));
  const size = (l: { w: number }) => 9800 / (voice.even ? widest : Math.max(l.w, widest * 0.62));
  const high = lines.reduce((n, l) => n + size(l) * 0.01 * (1 - l.top - l.low + voice.gap), 0); // height for a width of 1
  const text = parts.join(" "), chars = useMemo(() => text.split(" ").map((_, k, l) => l.slice(0, k).join("").length), [text]); // the number of the first letter of each word
  const luck = (n: number) => { const x = Math.sin(n * 12.9898) * 43758.5453; return (x - Math.floor(x)).toFixed(2); }; // the same for the same letter
  return (<>
    {letters && <span className="sr-only">{text}</span>}
    <span aria-hidden={letters} className="flex flex-col" style={{ containerType: "inline-size", maxWidth: room && `calc(${room} / ${high.toFixed(3)})`, fontFamily: `${voice.font}, var(--font-arabic, sans-serif)`, fontWeight: voice.weight, fontStyle: voice.italic ? "italic" : "normal" }}>
      {lines.map((l, row) => (
        <span key={l.from} className="block whitespace-nowrap leading-none" style={{ fontSize: `min(${voice.max}, ${size(l).toFixed(2)}cqw)`, marginTop: `${(voice.gap / 2 - l.top).toFixed(3)}em`, marginBottom: `${(voice.gap / 2 - l.low).toFixed(3)}em`, "--top": `${l.top.toFixed(3)}em`, "--low": `${l.low.toFixed(3)}em` } as React.CSSProperties}>
          {l.text.split(" ").map((x, i, all) => {
            const n = l.from + i, part = ends.findIndex((e) => n < e), start = part ? ends[part - 1] : 0, rows = row - lines.findIndex((r, k) => start < (lines[k + 1]?.from ?? Infinity));
            return <span key={i} className={`say-line ${part === parts.length - 1 && parts.length > 1 ? hot : ""}`} data-wait={part > at || undefined} style={{ "--n": n - start, "--i": n, "--side": n % 2 ? 1 : -1, "--row": rows, "--rows": row, "--way": row % 2 ? 1 : -1 } as React.CSSProperties}>{letters ? [...x].map((ch, j) => { const at = chars[n] + j; return <span key={j} className="say-ch" style={{ "--n": at - chars[start], "--i": at, "--r": luck(at + 1), "--q": luck(at + 77), "--mid": (((i + (j + 0.5) / x.length) / all.length) * 2 - 1).toFixed(2) } as React.CSSProperties}>{ch}</span>; }) : x}{i < all.length - 1 ? "\u00a0" : " "}</span>;
          })}
        </span>
      ))}
    </span>
  </>);
}
