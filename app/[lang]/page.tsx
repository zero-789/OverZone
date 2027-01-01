import Link from "@/components/Link";
import EventBlock from "@/components/EventBlock";
import HypeShow from "@/components/HypeShow";
import Icon from "@/components/Icons";
import LiveMap from "@/components/LiveMap";
import MapPanels from "@/components/MapPanels";
import SiteFooter from "@/components/SiteFooter";
import StatsShow from "@/components/StatsShow";
import ToolShow from "@/components/ToolShow";
import VodShow from "@/components/VodShow";
import feed from "@/data/feed.json";
import { getT } from "@/lib/getT";
import { FeedEvent } from "@/lib/tournaments";

// newest event that has games to open
const latest = (feed.events as FeedEvent[]).filter((e) => e.days.length).sort((a, b) => b.date.localeCompare(a.date))[0];

export default async function Home() {
  const t = await getT();
  return (
    <>
      <section id="top" className="relative flex h-[calc(100%-7.5rem)] min-h-[min(32rem,100%)] flex-col justify-end">
        <LiveMap controls className="absolute inset-0" />
        <div className="pointer-events-none relative px-4 pb-30 md:px-10 lg:pb-12 short:pb-26">
          <h1 className="hero display max-w-[9ch] text-[clamp(3.25rem,min(8vw,14.5vh),8.5rem)] max-sm:max-w-none max-sm:text-[min(11vw,3rem)] leading-[0.93] short:max-w-[18ch] short:text-[2.5rem]">{t.home.title}</h1>
          <div className="pointer-events-auto mt-8 flex w-fit short:mt-3 flex-wrap items-center gap-x-4 gap-y-2 md:gap-x-6">
            <Link href="/maps" className="cta">{t.home.openMaps}</Link>
            {/* the next section also peeks in under this screen */}
            <a href="#maps" className="display flex h-14 items-center gap-2 text-xl md:text-2xl hover:text-accent">
              {t.home.scroll} <Icon name="chevron" className="scroll-cue size-7" />
            </a>
          </div>
        </div>
      </section>
      <div className="flex flex-col gap-14 pt-14 md:gap-24 md:pt-16 short:gap-14">
        <MapPanels />
        <ToolShow />
        <VodShow />
        <StatsShow />
        <HypeShow />
        {latest && <EventBlock event={latest} />}
      </div>
      <SiteFooter />
    </>
  );
}
