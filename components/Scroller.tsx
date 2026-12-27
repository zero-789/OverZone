"use client";

import { useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import Icon from "./Icons";

// A row of buttons that can be wider than the screen. An arrow at the edge shows that there is more, and takes you there
export default function Scroller({ children, gap = "gap-0.5" }: { children: React.ReactNode; gap?: string }) {
  const box = useRef<HTMLDivElement>(null), row = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  const check = () => {
    const e = box.current;
    if (!e) return; // a last message after it closed
    const left = e.scrollLeft > 8, right = e.scrollLeft + e.clientWidth < e.scrollWidth - 8;
    setMore((o) => (o.left === left && o.right === right ? o : { left, right }));
  };
  useEffect(() => {
    const ro = new ResizeObserver(check);
    ro.observe(box.current!); ro.observe(row.current!);
    return () => ro.disconnect();
  }, []);
  const go = (d: number) => box.current!.scrollBy({ left: d * box.current!.clientWidth * 0.7, behavior: "smooth" });
  const edge = "absolute inset-y-0 z-10 grid w-11 place-items-center text-accent from-panel from-60% to-transparent";
  return (
    <div dir="ltr" className="relative min-w-0">
      <div ref={box} onScroll={check} className="overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div ref={row} className={`flex w-max items-center py-0.5 ${gap}`}>{children}</div>
      </div>
      {more.left && <button onClick={() => go(-1)} aria-label={t.map.lessTools} className={`${edge} start-0 justify-items-start bg-linear-to-r`}><Icon name="chevron" className="size-5 rotate-90" /></button>}
      {more.right && <button onClick={() => go(1)} aria-label={t.map.moreTools} className={`${edge} end-0 justify-items-end bg-linear-to-l`}><Icon name="chevron" className="size-5 -rotate-90" /></button>}
    </div>
  );
}
