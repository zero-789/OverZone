"use client";

import Link from "@/components/Link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { t } from "@/lib/i18n";
import { slowNet } from "@/lib/net";

const links = [
  { href: "/maps", label: t.nav.maps },
  { href: "/feed", label: t.nav.feed },
  { href: "/stats", label: t.nav.stats },
  { href: "/saved", label: t.nav.saved },
];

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

  return (
    <nav className="order-last flex w-full sm:order-none sm:w-auto sm:self-stretch">
      {links.map((link) => {
        const on = pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link key={link.href} href={link.href} aria-current={on ? "page" : undefined}
            className={`display relative flex-1 whitespace-nowrap px-2 py-2 sm:px-4 text-center text-xl transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-1 after:origin-left after:bg-accent after:transition-transform after:duration-200 sm:grid sm:flex-none sm:place-items-center sm:py-0 ${
              on ? "text-accent" : "text-text after:scale-x-0 hover:after:scale-x-100"
            }`}>
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}