"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "@/components/Link";
import { useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import pochinki from "@/public/live/pochinki.webp";

const HomeBoard = dynamic(() => import("./HomeBoard").catch(() => ({ default: () => null })), { ssr: false }) /* if the network drops, the page stays and only the tools are missing */;

// The drawing tools of the Maps page on a piece of Pochinki. They load when the visitor comes near.
export default function ToolShow() {
  const [near, setNear] = useState(false);
  const [side, setSide] = useState<HTMLElement | null>(null);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); io.disconnect(); } }, { rootMargin: "800px" });
    io.observe(box.current!);
    return () => io.disconnect();
  }, []);
  return (
    <section ref={box} className="side-by-side scroll-mt-8">
      <div className="flex flex-col items-start">
        <h2 className="display text-5xl leading-[0.95] max-sm:text-4xl short:text-3xl">{t.home.toolsTitle}</h2>
        <p className="mt-4 max-sm:mt-2 text-pretty">{t.home.subtitle}</p>
        {/* HomeBoard puts the tools and their keys here; phones have no keys and use the bar on the map */}
        <div ref={setSide} className="mt-5 min-h-[23.2rem] [@media(max-height:700px)]:min-h-[20.7rem] w-full max-lg:hidden" />
        <Link href="/maps" className="display mt-4 max-sm:mt-1 py-2 text-2xl text-link hover:text-text lg:mt-auto">{t.home.toolsAll}</Link>
      </div>
      <figure className="relative aspect-square w-full overflow-hidden rounded-xl bg-panel md:aspect-[2040/1000] md:max-h-[calc(100dvh-8rem)]">
        <Image src={pochinki} alt={t.home.toolsAlt} fill placeholder="blur" sizes="(min-width: 768px) 85vw, 110vw" className="object-cover" />
        {near && <HomeBoard side={side} />}
      </figure>
    </section>
  );
}
