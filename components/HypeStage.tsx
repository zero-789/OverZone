"use client";

import Image from "next/image";
import type { CSSProperties } from "react";
import Link from "@/components/Link";
import { t } from "@/lib/i18n";
import { useTurns } from "@/lib/motion";

export type Said = { topic: string; name: string; color: string; lines: string[]; who: string; role: string; source: [string, string]; font: CSSProperties; photo: { pic: string; alt: string; by: string; url: string } | null };

// One quote after the other over the sea of Motivation. They take turns, and wait while the visitor points at one, like the maps above
export default function HypeStage({ said }: { said: Said[] }) {
  const { at, setAt, going, box, hold } = useTurns<HTMLDivElement>(said.length);
  return (
    <section className="side-by-side scroll-mt-8">
      <div className="flex flex-col items-start">
        <h2 className="display text-5xl leading-[0.95] max-sm:text-4xl short:text-3xl">{t.home.hypeTitle}</h2>
        <p className="mt-4 max-sm:mt-2 text-pretty short:hidden">{t.home.hypeText}</p>
        <div {...hold} role="group" aria-label={t.home.hypePick} className="mt-5 max-sm:mt-3 grid w-full grid-cols-2 gap-x-4 lg:flex lg:flex-1 lg:flex-col short:mt-2 sm:short:grid-cols-1">
          {said.map((q, i) => (
            <button key={q.topic} aria-pressed={at === i} onClick={() => setAt(i)} onPointerEnter={(e) => { if (e.pointerType === "mouse") setAt(i); }} style={{ "--c": q.color } as CSSProperties}
              className={`pick-row display flex h-12 shrink-0 items-center whitespace-nowrap px-2 text-start text-2xl max-sm:h-11 max-sm:text-xl leading-none lg:[@media(max-height:700px)]:h-10 short:h-9 short:text-lg transition-colors duration-200 hover:bg-panel ${going ? "turn" : ""} ${at === i ? "bg-panel text-[var(--c)]" : "text-text"}`}>{q.name}</button>
          ))}
          <Link href="/motivation" className="display flex min-h-11 items-center px-2 text-2xl max-sm:text-xl short:min-h-9 short:text-xl leading-none text-link hover:text-text lg:mt-auto lg:px-0">{t.home.hypeOpen}</Link>
        </div>
      </div>
      <div ref={box} {...hold} className="hype-show">
        {said.map((q, i) => (
          <figure key={q.topic} data-on={at === i || undefined} inert={at !== i} style={{ "--c": q.color } as CSSProperties}>
            <Image src={`/hype/${q.topic}.webp`} alt="" width={1200} height={646} unoptimized className="hype-show-sea" />
            {q.photo && <Image src={`/faces/${q.photo.pic}.webp`} alt={q.photo.alt} width={640} height={640} unoptimized className="hype-show-face" />}
            <Link href="/motivation" aria-label={t.home.hypeOpen} tabIndex={-1} className="absolute inset-0" />
            <div className="hype-show-words">
              <blockquote dir="ltr" lang="en" style={q.font}>{q.lines.map((x, n) => <span key={n} className={n === q.lines.length - 1 ? "text-[color-mix(in_oklab,var(--c)_62%,white)]" : ""}>{x} </span>)}</blockquote>
              <figcaption>
                <b className="display text-2xl leading-none text-[var(--c)] md:text-3xl">{q.who}</b>
                <span className="mt-1 block font-semibold leading-tight">{q.role}</span>
                <span className="mt-1 flex flex-wrap gap-x-4 text-sm text-text/75">
                  {[q.source, ...(q.photo ? [[q.photo.by, q.photo.url]] : [])].map(([text, url]) => <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="underline decoration-white/30 underline-offset-4 hover:text-text">{text}</a>)}
                </span>
              </figcaption>
            </div>
          </figure>
        ))}
      </div>
    </section>
  );
}
