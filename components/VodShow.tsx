import Link from "@/components/Link";
import { getT } from "@/lib/getT";
import VodScene from "./VodScene";

// VOD review on Home: the scene says what it does, the link opens it
export default async function VodShow() {
  const t = await getT();
  return (
    <section className="side-by-side">
      <div className="flex flex-col items-start">
        <h2 className="display text-5xl leading-[0.95] max-sm:text-4xl short:text-3xl">{t.home.vodTitle}</h2>
        <p className="mt-4 max-sm:mt-2 text-pretty">{t.vod.banner}</p>
        <p className="mt-3 text-pretty text-muted max-sm:mt-2">{t.home.vodFrom}</p>
        <Link href="/feed/vod" className="display mt-4 max-sm:mt-1 py-2 text-2xl text-link hover:text-text lg:mt-auto">{t.home.vodOpen}</Link>
      </div>
      <VodScene />
    </section>
  );
}
