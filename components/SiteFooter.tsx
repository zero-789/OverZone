import Link from "@/components/Link";
import { getT } from "@/lib/getT";
import { maps } from "@/lib/maps";
import Icon from "./Icons";

// the person who made it: the only place with these links
const maker = [["Instagram", "https://www.instagram.com/zeroxfps/"], ["TikTok", "https://www.tiktok.com/@zerox_fps"], ["YouTube", "https://www.youtube.com/@zerox02"]];

// Bottom of Home. The plane draws its flight path along the top edge.
export default async function SiteFooter() {
  const t = await getT();
  const groups = [
    { title: t.footer.tools, links: [["/maps", t.nav.maps], ["/feed", t.nav.feed], ["/stats", t.nav.stats], ["/saved", t.nav.saved], ["/motivation", t.nav.hype]] },
    { title: t.footer.maps, links: maps.map((m) => [`/maps?map=${m.id}`, m.name]) },
  ];
  return (
    <footer className="relative mt-12 bg-panel px-4 pb-8 pt-10 md:mt-24 md:px-10 md:pt-20 short:mt-12 short:pt-10">
      <div dir="ltr" aria-hidden className="pointer-events-none absolute inset-x-0 -top-4 h-8 overflow-hidden text-link">
        <div className="flight-line absolute -inset-x-10 inset-y-0 flex items-center">
          <span className="flex-1 border-t-2 border-dashed" />
          <Icon name="flight" className="size-8 rotate-45" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-8 md:grid-cols-[1fr_auto_auto] md:gap-x-24">
        <div className="col-span-2 md:col-span-1">
          <p className="display text-5xl leading-none text-accent">{t.site.name}</p>
          <p className="mt-4 max-w-[34ch] text-lg text-pretty">{t.footer.about}</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 text-sm">
            <p id="maker" className="text-muted">{t.footer.madeBy}</p>
            <ul aria-labelledby="maker" className="flex gap-x-5">
              {maker.map(([name, href]) => <li key={name}><a href={href} target="_blank" rel="noopener" className="flex min-h-11 items-center font-bold hover:text-accent">{name}</a></li>)}
            </ul>
          </div>
        </div>
        {groups.map((g) => (
          <nav key={g.title} aria-label={g.title}>
            <h2 className="text-sm text-muted">{g.title}</h2>
            <ul className="display mt-2 text-2xl">
              {g.links.map(([href, label]) => (
                <li key={href}><Link href={href} className="footer-link inline-block py-1.5">{label}</Link></li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="mt-8 flex md:mt-14 short:mt-8 flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t border-line pt-6 text-sm text-muted">
        <p className="max-w-[70ch] text-pretty">{t.site.disclaimer} {t.site.mapRights}</p>
        <nav aria-label={t.legal.nav} className="flex gap-6">
          <Link href="/privacy" className="py-2 hover:text-accent">{t.legal.privacy.title}</Link>
          <Link href="/terms" className="py-2 hover:text-accent">{t.legal.terms.title}</Link>
        </nav>
        <a href="#top" className="flex items-center gap-1.5 py-2 text-text hover:text-accent">{t.footer.top} <Icon name="chevron" className="size-4 rotate-180" /></a>
      </div>
    </footer>
  );
}
