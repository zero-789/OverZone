"use client";

import Image from "next/image";
import Link from "@/components/Link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import feed from "@/data/feed.json";
import { client, cloudFlush, cloudGet, cloudKeys, cloudUser, loadCloud } from "@/lib/cloud";
import { t } from "@/lib/i18n";
import { maps } from "@/lib/maps";
import { useTurns } from "@/lib/motion";
import { listPlans } from "@/lib/plans";
import { type Kind, hrefOf, listMeets, numberOf, overall, playedOf, show } from "@/lib/stats";
import { FeedEvent, youtubeId } from "@/lib/tournaments";
import { useKeys } from "@/lib/useKeys";
import card from "@/public/stats-example.webp";
import { mapArt } from "./MapPanels";
import { Cover, when } from "./SavedCards";
import { VodShot, credit } from "./VodScene";

type Last = { name: string; href: string; at: string };
const latest = (feed.events as unknown as FeedEvent[]).filter((e) => e.days.length).sort((a, b) => b.date.localeCompare(a.date))[0];
const video = youtubeId(latest?.days[0].video ?? "");
const doors = ["/maps", "/feed", "/motivation", "/stats", "/saved"];

// what a saved row is and where it opens
function lastOf(key: string, at: string): Last | null {
  const v = (cloudGet(key) as { v?: { name?: string; kind?: Kind } } | undefined)?.v;
  if (key === "maps:history") return { name: t.start.yourMaps, href: "/maps", at };
  if (key.startsWith("plan:") && v?.name) return { name: v.name, href: `/maps?plan=${encodeURIComponent(key.slice(5))}`, at };
  if (key.startsWith("scrim:") && v?.name) return { name: v.name, href: hrefOf({ id: key.slice(6), kind: v.kind ?? "scrim" }), at };
  return null;
}

const fill = (s: string, v: { elims: string; damage: string }) => s.replace("{elims}", () => v.elims).replace("{damage}", () => v.damage);
const door = "group relative isolate flex flex-col justify-end overflow-hidden rounded-xl border border-line bg-panel p-5 max-sm:p-4 transition-colors hover:border-accent md:p-6 lg:[@media(max-height:700px)]:p-4";
const quick = "relative z-10 inline-flex min-h-11 items-center rounded-lg border border-edge bg-bg/85 px-4 max-sm:px-3 font-bold transition-colors hover:border-accent hover:text-accent";
const shade = "absolute inset-0 -z-10 bg-linear-to-t from-bg via-bg/55 to-transparent";

function Name({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <h2 className="display text-4xl leading-none group-hover:text-accent xl:text-5xl max-sm:[html:not([lang=en])_&]:text-[1.65rem]">
      <Link href={doors[n]} aria-keyshortcuts={String(n + 1)}>{children}<span className="absolute inset-0 rounded-xl" /></Link>
      <kbd aria-hidden className="absolute end-4 top-4 hidden size-8 place-items-center rounded-lg border border-edge bg-bg/85 text-lg text-text pointer-fine:grid">{n + 1}</kbd>
    </h2>
  );
}

// The page after login: go on with the last thing, or straight into a tool
export default function Start() {
  const router = useRouter();
  const { at, setAt, box, hold } = useTurns<HTMLElement>(maps.length); // the maps take turns on the first card
  const [last, setLast] = useState<Last | null | undefined>(undefined);
  const [mine, setMine] = useState<{ plans: { id: string; name: string }[]; meet: { id: string; name: string; elims: string; damage: string; bars: number[] } | null; any: boolean }>({ plans: [], meet: null, any: false });

  useEffect(() => {
    let gone = false;
    // loads the account's work too, so the tool you pick opens at once
    void (async () => {
      try {
        await loadCloud();
        await cloudFlush();
        const { data } = await (await client()).from("boards").select("key, updated_at").eq("user_id", cloudUser()!).order("updated_at", { ascending: false });
        if (gone) return;
        const all = playedOf(listMeets()), my = all.filter((p) => !p.game.team), played = my.length ? my : all, newest = played.at(-1)?.meet, of = played.filter((p) => p.meet === newest).map((p) => p.game);
        setMine({
          plans: listPlans().slice(0, 3), any: cloudKeys("maps:history").length > 0,
          meet: newest ? { id: newest.id, name: newest.name, elims: show(overall(of, "elims", ""), "elims", false, of.length > 1), damage: show(overall(of, "damage", ""), "damage"), bars: played.slice(-10).map((p) => numberOf(p.game, "damage", "") ?? 0) } : null,
        });
        setLast((data ?? []).map((r) => lastOf(r.key as string, r.updated_at as string)).find((x) => x) ?? null);
      } catch {
        if (!gone) setLast(null); // the tools say what is wrong; from here they still open
      }
    })();
    return () => { gone = true; };
  }, []);

  useKeys(true, (k) => {
    const to = k === "Enter" && document.activeElement === document.body ? last?.href : doors[Number(k) - 1];
    if (to) router.push(to);
    return !!to;
  });

  return (
    <div className="flex min-h-full flex-col gap-5 px-4 pb-8 pt-6 md:px-10 lg:h-full lg:min-h-[30rem]">
      <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <h1 className="display text-5xl leading-none max-sm:text-4xl short:text-4xl">{t.start.title}</h1>
        {last !== undefined && (
          <div className="page-in flex min-w-0 items-center gap-x-5 max-sm:w-full">
            <p className="min-w-0 flex-1 text-muted">
              {last ? <><b className="block truncate text-lg text-text">{last.name}</b><span className="text-sm">{when(last.at)}</span></> : t.start.first}
            </p>
            <Link href={last?.href ?? "/maps?map=erangel"} className="cta shrink-0 max-sm:min-h-12! max-sm:px-6!">{last ? t.start.continue : t.start.open}</Link>
          </div>
        )}
      </div>

      <div className="grid flex-1 grid-cols-2 gap-3 md:gap-4 lg:min-h-0 lg:grid-cols-[1.25fr_1fr_1fr] lg:grid-rows-2">
        <section ref={box} className={`${door} min-h-80 max-md:min-h-52 max-lg:col-span-2 short:min-h-52 lg:row-span-2`}>
          {maps.map((m, i) => (
            <Image key={m.id} src={mapArt[m.id]} alt="" fill sizes="(min-width: 1024px) 40vw, 100vw" loading={i ? "lazy" : "eager"}
              className={`-z-20 object-cover transition-[opacity,scale] duration-300 group-hover:scale-105 ${i === at ? "" : "opacity-0"}`} />
          ))}
          <div className={shade} />
          <Name n={0}>{t.nav.maps}</Name>
          <p className="mt-2">{t.start.maps}</p>
          <div {...hold} className="mt-4 flex w-fit flex-wrap gap-2">
            {maps.map((m, i) => <Link key={m.id} href={`/maps?map=${m.id}`} onPointerEnter={(e) => { if (e.pointerType === "mouse") setAt(i); }} onFocus={() => setAt(i)} className={`${quick} ${i === at ? "border-accent! text-accent" : ""}`}>{m.name}</Link>)}
          </div>
        </section>

        <section className={`${door} min-h-60 max-md:min-h-60 max-lg:col-span-2 short:min-h-52 lg:min-h-0`}>
          <div className="absolute inset-0 -z-20 grid grid-cols-2 gap-px transition-transform duration-300 group-hover:scale-105">
            <div className="relative overflow-hidden">{video && <Cover id={video} />}</div>
            <div className="relative overflow-hidden"><VodShot i={0} sizes="(min-width: 1024px) 30vw, 100vw" /></div>
          </div>
          <div className={`${shade} via-bg/75!`} />
          <Name n={1}>{t.nav.feed}</Name>
          <p className="mt-2">{t.nav.about.feed}</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link href="/feed" className={`${quick} justify-center text-center leading-tight`}>{t.start.mapFeed}</Link>
            <Link href="/feed/vod" className={`${quick} justify-center text-center leading-tight`}>{t.start.vod}</Link>
          </div>
          <p className="mt-2 text-end text-xs text-muted">{credit(0)}</p>
        </section>

        <section className={`${door} min-h-60 max-md:min-h-44 max-lg:col-span-2 short:min-h-44 lg:min-h-0`}>
          <div className="absolute inset-0 -z-20 transition-transform duration-300 group-hover:scale-105"><Image src="/hype/pressure.webp" alt="" fill unoptimized className="object-cover" /></div>
          <div className={`${shade} via-bg/20!`} />
          <Name n={2}>{t.nav.hype}</Name>
          <p className="mt-2">{t.nav.about.hype}</p>
        </section>

        <section className={`${door} min-h-60 max-md:min-h-48 lg:min-h-0 short:min-h-48`}>
          {mine.meet ? (
            // the damage of your last games
            <div aria-hidden className="absolute bottom-0 start-[55%] [html:not([lang=en])_&]:md:start-[66%] end-5 top-16 max-md:start-4 max-md:end-4 max-md:opacity-25 -z-20 flex items-end gap-1 md:end-6 md:gap-1.5">
              {mine.meet.bars.map((v, i) => <span key={i} className="bar-up min-w-0 flex-1 bg-link/80" style={{ height: `${(v / Math.max(1, ...mine.meet!.bars)) * 100}%` }} />)}
            </div>
          ) : <Image src={card} alt="" fill sizes="(min-width: 1024px) 30vw, 100vw" className="-z-20 object-cover object-[50%_30%] transition-transform duration-300 group-hover:scale-105" />}
          {!mine.meet && <div className={shade} />}
          <Name n={3}>{t.nav.stats}</Name>
          <p className={`mt-2 ${mine.meet ? "leading-snug md:max-w-1/2" : ""}`}>{mine.meet ? fill(t.start.lately, mine.meet) : t.start.stats}</p>
          <div className="mt-4"><Link href="/stats?add=1" className={quick}>{t.start.add}</Link></div>
        </section>

        <section className={`${door} min-h-60 max-md:min-h-48 lg:min-h-0 short:min-h-48`}>
          <Image src={mapArt.miramar} alt="" fill sizes="(min-width: 1024px) 30vw, 100vw" className="-z-20 object-cover transition-transform duration-300 group-hover:scale-105" />
          <div className={shade} />
          <ul className="mb-auto grid grid-cols-1 justify-items-start gap-1 pb-3 md:pe-10 max-md:[&>:nth-child(3)]:hidden short:[&>:nth-child(3)]:hidden">
            {mine.plans.map((p) => <li key={p.id} className="max-w-full"><Link href={`/maps?plan=${encodeURIComponent(p.id)}`} className="relative z-10 block rounded-lg leading-snug [overflow-wrap:anywhere] border border-edge bg-bg/85 px-3 py-1 font-bold transition-colors hover:border-accent hover:text-accent">{p.name}</Link></li>)}
          </ul>
          <Name n={4}>{t.nav.saved}</Name>
          <p className="mt-2">{last === undefined || mine.any || mine.plans.length ? t.start.saved : t.start.none}</p>
        </section>
      </div>
    </div>
  );
}
