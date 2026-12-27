"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { usePath } from "@/lib/path";
import { useEffect, useRef, useState } from "react";
import Link from "@/components/Link";
import { t } from "@/lib/i18n";
import { maps } from "@/lib/maps";
import { slowNet } from "@/lib/net";
import { useSwipe } from "@/lib/swipe";
import Icon, { type IconName } from "./Icons";

const pages = ["/maps", "/feed", "/stats", "/saved", "/motivation"];
const linksOf = () => [
  { href: "/maps", label: t.nav.maps, icon: "pin", about: t.nav.about.maps, pic: "" },
  { href: "/feed", label: t.nav.feed, icon: "video", about: t.nav.about.feed, pic: "feed" },
  { href: "/stats", label: t.nav.stats, icon: "chart", about: t.nav.about.stats, pic: "stats" },
  { href: "/saved", label: t.nav.saved, icon: "bookmark", about: t.nav.about.saved, pic: "saved" },
  { href: "/motivation", label: t.nav.hype, icon: "trophy", about: t.nav.about.hype, pic: "motivation" },
] satisfies { href: string; label: string; icon: IconName; about: string; pic: string }[];

// The menu lives under the site's name: the arrow opens it, a mouse by pointing. On a phone and a standing tablet it slides in from the left,
// also with a swipe to the right (not where that finger moves a map, a slider or a row). The keys 1 to 5 pick a page while it is open.
// A new page goes in `pages` and `linksOf`, with its picture in public/menu (520 x 320)
export default function NavBar() {
  const pathname = usePath(), router = useRouter(), links = linksOf();
  // Somebody with an account is on one of these pages: fetch the others and their tools while nothing else happens,
  // so the next click opens at once. Not for visitors: they would only get the login, and Home stays light
  const inside = pages.some((p) => pathname.startsWith(p) && p !== "/motivation") || pathname === "/start";
  useEffect(() => {
    if (!inside || slowNet()) return;
    const id = setTimeout(() => {
      pages.forEach((p) => router.prefetch(p));
      void import("./MapViewer").catch(() => {});
      void import("./MatchReview").catch(() => {});
    }, 1500);
    return () => clearTimeout(id);
  }, [inside, router]);

  const [open, setOpen] = useState(false), [seen, setSeen] = useState(false), [at, setAt] = useState(pathname); // seen: the pictures load with the first look, and the menu can slide away again
  if (at !== pathname) { setAt(pathname); setOpen(false); }
  if (open && !seen) setSeen(true);
  const box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null), wait = useRef(0), since = useRef(0);
  const here = links.find((l) => pathname === l.href || pathname.startsWith(`${l.href}/`));
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      const l = e.ctrlKey || e.metaKey || e.altKey ? undefined : pages[+e.key - 1];
      if (e.key === "Escape") { setOpen(false); button.current?.focus(); } else if (l) box.current?.querySelector<HTMLElement>(`[data-go="${l}"]`)?.click(); else return;
      e.preventDefault(); e.stopPropagation();
    };
    window.addEventListener("pointerdown", away, true); window.addEventListener("keydown", key, true);
    return () => { window.removeEventListener("pointerdown", away, true); window.removeEventListener("keydown", key, true); };
  }, [open]);
  useSwipe((dir, was) => { if (dir < 0) setOpen(false); else if (was !== "account") setOpen(true); });
  const mouse = (on: boolean) => (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(wait.current);
    if (on !== open) wait.current = window.setTimeout(() => { since.current = performance.now(); setOpen(on); }, on ? 90 : 260);
  };
  // pointing just opened it: the click that follows must not close it again
  const press = () => { clearTimeout(wait.current); if (!(open && performance.now() - since.current < 500)) setOpen(!open); };
  const close = () => { setOpen(false); button.current?.blur(); }; // the keys belong to the new page now
  return (
    <div ref={box} data-menu data-side={open ? "site" : undefined} onPointerLeave={mouse(false)} onPointerEnter={mouse(true)} className="flex items-center self-stretch">
      <Link href="/" aria-label={t.nav.homeLink} className="display flex min-h-11 items-center text-2xl leading-none text-accent hover:text-text sm:text-3xl">{t.site.name}</Link>
      <button ref={button} onClick={press} aria-expanded={open} aria-controls={seen ? "site-menu" : undefined} aria-label={open ? t.nav.closeMenu : t.nav.openMenu} title={open ? t.nav.closeMenu : t.nav.openMenu}
        className="menu-arrow glow" data-open={open || undefined}><Icon name="chevron" className="size-6" /></button>
      {seen && <div aria-hidden className="site-menu-dim" data-open={open || undefined} onClick={() => setOpen(false)} />}
      {seen && (
        <nav id="site-menu" aria-label={t.nav.menu} className="site-menu" data-open={open || undefined} inert={!open}>
          <ul>
            {links.map((l, n) => (
              <li key={l.href} className={l.pic ? "" : "site-menu-maps"} style={{ "--n": n } as React.CSSProperties}>
                <Link href={l.href} data-go={l.href} onClick={close} aria-current={l === here ? "page" : undefined}>
                  {l.pic && <Image src={`/menu/${l.pic}.webp`} alt="" width={520} height={320} unoptimized loading="eager" />}
                  <span className="min-w-0">
                    <b className="display"><Icon name={l.icon} className="size-6 shrink-0 text-accent" />{l.label}<kbd aria-hidden>{n + 1}</kbd></b>
                    <span className="text-sm text-muted text-pretty">{l.about}</span>
                  </span>
                </Link>
                {!l.pic && (
                  <div className="site-menu-three">
                    {maps.map((m) => (
                      <Link key={m.id} href={`/maps?map=${m.id}`} onClick={close}><Image src={`/menu/${m.id}.webp`} alt="" width={520} height={320} unoptimized loading="eager" /><b>{m.name}</b></Link>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="site-menu-legal">
            <Link href="/terms" onClick={close} aria-current={pathname === "/terms" ? "page" : undefined}>{t.legal.terms.title}</Link>
            <Link href="/privacy" onClick={close} aria-current={pathname === "/privacy" ? "page" : undefined}>{t.legal.privacy.title}</Link>
          </div>
        </nav>
      )}
    </div>
  );
}
