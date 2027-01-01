"use client";

import Image from "next/image";
import { t } from "@/lib/i18n";
import { useTurns } from "@/lib/motion";
import Drawn, { type Line } from "./Drawn";

// the four players of VOD review, here and in the tool
export const colors = ["#ffb020", "#7db4ff", "#4ade80", "#f472b6"];

// Real games: still pictures YouTube itself makes of public videos (maxres1 to 3), never a copy of ours, always from the player's own channel and with the player's name.
// The drawings are our example, on 1280 x 720
const ring = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0`;
const shots: { id: string; n: number; by: string; lines: Line[] }[] = [
  { id: "1-1Bbg7wZxU", n: 1, by: "NS Hyunbin", lines: [
    { color: "#ffb020", d: ring(690, 172, 72), ring: true },
    { color: "#4ade80", d: "M470 430C400 330 440 220 592 186" },
    { color: "#7db4ff", d: "M1010 300C950 330 850 300 778 222" },
  ] },
  { id: "SPm5T0jyN9Q", n: 1, by: "DK Nolbu", lines: [
    { color: "#ffb020", d: ring(872, 335, 118), ring: true },
    { color: "#7db4ff", d: "M720 560C850 630 1040 600 1010 430" },
  ] },
  { id: "b7Gl8WrR8qY", n: 1, by: "4T Huzaifa", lines: [
    { color: "#ffb020", d: ring(630, 366, 88), ring: true },
    { color: "#4ade80", d: "M300 560C280 430 390 340 524 356" },
  ] },
  { id: "SPm5T0jyN9Q", n: 3, by: "DK Nolbu", lines: [
    { color: "#ffb020", d: ring(905, 290, 80), ring: true },
    { color: "#f472b6", d: "M700 420C800 540 1010 530 950 392" },
  ] },
];
export const credit = (...of: number[]) => t.vod.footage.replace("{name}", () => of.map((i) => shots[i].by).join(", "));

// One picture with its drawing. It fills its parent; larger, because these videos are wider than 16:9 and have a black edge
export function VodShot({ i, sizes, wide = 9 }: { i: number; sizes: string; wide?: number }) {
  const s = shots[i];
  return (
    <span aria-hidden dir="ltr" className="absolute inset-0 overflow-hidden">
      <span className="absolute inset-0 scale-[1.25]">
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
          <button key={s.id + s.n} type="button" onClick={() => setAt(i)} aria-pressed={i === at} aria-label={`${i + 1}: ${credit(i)}`} style={{ "--n": small.indexOf(i) } as React.CSSProperties}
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
