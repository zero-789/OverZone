"use client";

import Image from "next/image";
import { t } from "@/lib/i18n";
import { useTurns } from "@/lib/motion";
import Drawn, { type Line } from "./Drawn";

// the four players of VOD review, here and in the tool
export const colors = ["#ffb020", "#7db4ff", "#4ade80", "#f472b6"];

// Real games: still pictures YouTube itself makes of public videos (maxres1 to 3), never a copy of ours, always with the channel's name.
// The drawings are our example, on 1280 x 720
const ring = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0`;
const shots: { id: string; n: number; by: string; lines: Line[] }[] = [
  { id: "qi9CMjsGtWg", n: 2, by: "PUBG MOBILE Esports", lines: [
    { color: "#ffb020", d: ring(800, 348, 66), ring: true },
    { color: "#7db4ff", d: "M455 360C500 270 590 235 715 300" },
    { color: "#4ade80", d: "M250 430C420 520 640 500 760 430" },
  ] },
  { id: "iSg7JK67DgM", n: 1, by: "JONATHAN GAMING", lines: [
    { color: "#ffb020", d: ring(642, 338, 58), ring: true },
    { color: "#7db4ff", d: "M712 346C760 352 800 362 845 382" },
  ] },
  { id: "oBy7T4D7Ngw", n: 2, by: "JONATHAN GAMING", lines: [
    { color: "#4ade80", d: "M770 320C830 180 780 90 690 168" },
    { color: "#ffb020", d: ring(660, 215, 46), ring: true },
  ] },
  { id: "1H9dU3gNW5o", n: 1, by: "JONATHAN GAMING", lines: [
    { color: "#f472b6", d: "M770 470C680 620 480 640 330 500" },
    { color: "#ffb020", d: ring(225, 430, 88), ring: true },
  ] },
];
export const credit = (...of: number[]) => t.vod.footage.replace("{name}", () => of.map((i) => shots[i].by).join(", "));

// One picture with its drawing. It fills its parent; a little larger, because some have a black edge
export function VodShot({ i, sizes, wide = 9 }: { i: number; sizes: string; wide?: number }) {
  const s = shots[i];
  return (
    <span aria-hidden dir="ltr" className="absolute inset-0 overflow-hidden">
      <span className="absolute inset-0 scale-[1.07]">
        <Image src={`https://i.ytimg.com/vi/${s.id}/maxres${s.n}.jpg`} alt="" fill sizes={sizes} className="object-cover" />
        <Drawn size="0 0 1280 720" lines={s.lines} wide={wide} />
      </span>
    </span>
  );
}

// One big picture and three small ones, as in the tool. They take turns; a click makes one big. stacked: the small ones stand under it, as on phones
export default function VodScene({ stacked }: { stacked?: boolean }) {
  const { at, setAt, box, hold } = useTurns<HTMLDivElement>(shots.length);
  const small = shots.map((_, i) => i).filter((i) => i !== at);
  return (
    <figure className={`w-full min-w-0 ${stacked ? "vod-fit" : ""}`}>
      <div ref={box} {...hold} dir="ltr" className={`vod-scene ${stacked ? "" : "vod-wide"}`}>
        {shots.map((s, i) => (
          <button key={s.id} type="button" onClick={() => setAt(i)} aria-pressed={i === at} aria-label={`${i + 1}: ${credit(i)}`} style={{ "--n": small.indexOf(i) } as React.CSSProperties}
            className={`vod-tile ${i === at ? "" : "vod-small"}`}>
            <VodShot i={i} sizes="(min-width: 1024px) 60vw, 100vw" />
            <b className="vod-num display" style={{ background: colors[i] }}>{i + 1}</b>
          </button>
        ))}
      </div>
      <figcaption className="px-3 pt-1 text-xs text-muted lg:px-0"><a href={`https://www.youtube.com/watch?v=${shots[at].id}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center hover:text-text">{credit(at)}</a></figcaption>
    </figure>
  );
}
