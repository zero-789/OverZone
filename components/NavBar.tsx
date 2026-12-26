"use client";

import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Link from "@/components/Link";
import { t } from "@/lib/i18n";
import { maps } from "@/lib/maps";
import { slowNet } from "@/lib/net";
import Icon, { type IconName } from "./Icons";

const links = [
  { href: "/maps", label: t.nav.maps, icon: "pin", about: t.nav.about.maps, pic: "" },
  { href: "/feed", label: t.nav.feed, icon: "video", about: t.nav.about.feed, pic: "feed" },
  { href: "/stats", label: t.nav.stats, icon: "chart", about: t.nav.about.stats, pic: "stats" },
  { href: "/saved", label: t.nav.saved, icon: "bookmark", about: t.nav.about.saved, pic: "saved" },
] satisfies { href: string; label: string; icon: IconName; about: string; pic: string }[];

// The menu lives under the site's name: the arrow opens it, a mouse by pointing. On a phone and a standing tablet it slides in from the left,
// also with a swipe to the right (not where that finger moves a map, a slider or a row). The keys 1 to 4 pick a page while it is open.
// A new page goes in `links`, with its picture in public/menu (520 x 320)
const taken = (el: Element | null) => { // does something under this finger use a sideways swipe itself?
  for (; el && el !== document.body; el = el.parentElement) {
    if (el.matches("[data-swipe]")) return false;
    if (el.matches("input, select, textarea, dialog, canvas") || el.scrollLeft > 0 || /none|pan-y/.test(getComputedStyle(el).touchAction)) return true;
  }
  return false;
};
export default function NavBar() {
  const pathname = usePathname(), router = useRouter();
  // Somebody with an account is on one of these pages: fetch the others and their tools while nothing else happens,
  // so the next click opens at once. Not for visitors: they would only get the login, and Home stays light
  const inside = links.some((l) => pathname.startsWith(l.href)) || pathname === "/start";
  useEffect(() => {
    if (!inside || slowNet()) return;
    const id = setTimeout(() => {
      links.forEach((l) => router.prefetch(l.href));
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
      const l = e.ctrlKey || e.metaKey || e.altKey ? undefined : links[+e.key - 1];
      if (e.key === "Escape") { setOpen(false); button.current?.focus(); } else if (l) box.current?.querySelector<HTMLElement>(`[data-go="${l.href}"]`)?.click(); else return;
      e.preventDefault(); e.stopPropagation();
    };
    window.addEventListener("pointerdown", away, true); window.addEventListener("keydown", key, true);
    return () => { window.removeEventListener("pointerdown", away, true); window.removeEventListener("keydown", key, true); };
  }, [open]);
  useEffect(() => {
    let x = 0, y = 0, t0 = 0;
    const down = (e: TouchEvent) => { const p = e.touches[0]; t0 = e.touches.length === 1 && p.clientX > 20 && !taken(e.target as Element) ? e.timeStamp : 0; x = p.clientX; y = p.clientY; }; // the first 20 px belong to the phone's own "back"
    const up = (e: TouchEvent) => {
      const p = e.changedTouches[0], dx = p.clientX - x, dy = Math.abs(p.clientY - y);
      if (t0 && e.timeStamp - t0 < 700 && Math.abs(dx) > 60 && dy < Math.abs(dx) * 0.6) setOpen(dx > 0);
      t0 = 0;
    };
    window.addEventListener("touchstart", down, { passive: true }); window.addEventListener("touchend", up, { passive: true });
    return () => { window.removeEventListener("touchstart", down); window.removeEventListener("touchend", up); };
  }, []);
  const mouse = (on: boolean) => (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(wait.current);
    if (on !== open) wait.current = window.setTimeout(() => { since.current = performance.now(); setOpen(on); }, on ? 90 : 260);
  };
  // pointing just opened it: the click that follows must not close it again
  const press = () => { clearTimeout(wait.current); if (!(open && performance.now() - since.current < 500)) setOpen(!open); };
  const close = () => { setOpen(false); button.current?.blur(); }; // the keys belong to the new page now
  return (
    <div ref={box} data-menu onPointerLeave={mouse(false)} onPointerEnter={mouse(true)} className="flex items-center self-stretch">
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
        </nav>
      )}
    </div>
  );
}
