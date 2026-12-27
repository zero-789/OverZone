import Image from "next/image";
import { t } from "@/lib/i18n";
import erangel from "@/public/live/erangel.webp";
import miramar from "@/public/live/miramar.webp";
import pochinki from "@/public/live/pochinki.webp";
import rondo from "@/public/live/rondo.webp";
import LiveMap from "./LiveMap";
import StatsShow from "./StatsShow";

const pages = ["maps", "feed", "stats", "saved"] as const;
// the page someone wants to open after the login
export const pageOf = (next: string) => pages.find((p) => next === `/${p}` || next.startsWith(`/${p}/`) || next.startsWith(`/${p}?`));

type Line = { d: string; color: string };
// example drawings only: arrows on Pochinki (1500 x 735), and one plan for each map (1000 x 1000)
const attack: Line[] = [
  { color: "#ffb020", d: "M500 60C520 180 560 260 668 330" },
  { color: "#7db4ff", d: "M1040 90C1000 200 930 280 836 344" },
  { color: "#c98bff", d: "M1060 640C1010 570 930 520 838 490" },
  { color: "#5fe07a", d: "M480 660C540 600 590 550 664 500" },
];
const plans: { art: typeof erangel; name: string; zone: [number, number, number]; line: Line }[] = [
  { art: erangel, name: "Erangel", zone: [520, 400, 150], line: { color: "#ffb020", d: "M320 640C360 560 400 540 440 500S480 450 510 410" } },
  { art: miramar, name: "Miramar", zone: [480, 560, 150], line: { color: "#5fe07a", d: "M680 250C640 330 650 400 590 450S520 510 490 550" } },
  { art: rondo, name: "Rondo", zone: [530, 440, 150], line: { color: "#c98bff", d: "M340 720C420 690 400 610 460 570S520 500 528 455" } },
];

// each line draws itself, one after the other, again and again (.self-draw in globals.css)
function Drawn({ size, lines, wide, children }: { size: string; lines: Line[]; wide: number; children?: React.ReactNode }) {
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
            <path d={l.d} className="self-tip" stroke="transparent" markerEnd={`url(#${id})`} style={delay} />
          </g>
        );
      })}
    </svg>
  );
}

// The picture beside the login form: what waits behind it, so every page has its own
export default function AuthShow({ next }: { next: string }) {
  const page = pageOf(next), place = "absolute inset-x-0 top-0 h-[36dvh] overflow-hidden md:start-[28rem] md:h-full";
  if (page === "feed") return (
    <div key={page} role="img" aria-label={t.auth.feedAlt} className={`page-in ${place}`}>
      <Image src={pochinki} alt="" fill sizes="(min-width: 768px) 75vw, 100vw" loading="eager" className="object-cover" />
      <Drawn size="0 0 1500 735" lines={attack} wide={8} />
    </div>
  );
  if (page === "stats") return (
    <div key={page} className={`page-in flex items-center bg-linear-to-br from-line/60 to-bg px-4 md:px-8 xl:px-12 ${place}`}><StatsShow bare /></div>
  );
  if (page === "saved") return (
    <div key={page} role="img" aria-label={t.auth.savedAlt} className={`page-in grid grid-cols-3 gap-1 bg-bg md:max-lg:grid-cols-1 ${place}`}>
      {plans.map((p) => (
        <div key={p.name} className="relative overflow-hidden">
          <Image src={p.art} alt="" fill sizes="(min-width: 768px) 60vw, 80vw" loading="eager" className="object-cover" />
          <Drawn size="0 0 1000 1000" lines={[p.line]} wide={9}><circle cx={p.zone[0]} cy={p.zone[1]} r={p.zone[2]} stroke="#fff" strokeWidth={5} /></Drawn>
          <p aria-hidden className="display absolute inset-x-0 bottom-0 bg-linear-to-t from-bg to-transparent px-4 pb-10 pt-16 text-2xl leading-none md:px-6 md:pb-6 md:text-4xl">{p.name}</p>
        </div>
      ))}
    </div>
  );
  return <LiveMap key="maps" className="absolute inset-x-0 top-0 h-[36dvh] md:h-full" />;
}
