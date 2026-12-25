import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import Link from "@/components/Link";
import AccountMenu from "@/components/AccountMenu";
import CloudGate from "@/components/CloudGate";
import HandKeys from "@/components/HandKeys";
import LeaveGuard from "@/components/LeaveGuard";
import NavBar from "@/components/NavBar";
import Online from "@/components/Online";
import SaveBlock from "@/components/SaveBlock";
import SaveNotice from "@/components/SaveNotice";
import ScrollKeeper from "@/components/ScrollKeeper";
import SmoothWheel from "@/components/SmoothWheel";
import Visits from "@/components/Visits";
import { t } from "@/lib/i18n";
import { motionScript } from "@/lib/motionScript";
import "./globals.css";

// subsets = what is fetched up front; accents outside it still load when a page needs them
const barlow = Barlow({ subsets: ["latin"], weight: ["400", "600"], variable: "--font-barlow" });
const condensed = Barlow_Condensed({ subsets: ["latin"], weight: ["700"], variable: "--font-condensed" });

// the picture of a shared link needs the full address: your own domain, else the one Vercel gives
const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const site = process.env.NEXT_PUBLIC_SITE_URL ?? (vercel ? `https://${vercel}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: t.site.name, template: `%s | ${t.site.name}` },
  description: t.site.description,
  openGraph: {
    title: t.site.name,
    description: t.site.description,
    images: [{ url: "/og.png", width: 1200, height: 630 }],
    type: "website",
  },
  twitter: { card: "summary_large_image", title: t.site.name, description: t.site.description },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#080a10",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${barlow.variable} ${condensed.variable}`}>
      <head><script dangerouslySetInnerHTML={{ __html: motionScript }} /></head>
      <body className="flex h-dvh flex-col">
        <header className="z-40 flex h-12 shrink-0 items-center border-b border-line bg-panel px-3 sm:h-16 sm:px-4 sm:short:h-12 md:px-10">
          <Link href="/" aria-label={t.nav.homeLink}
            className="display flex min-h-11 items-center text-xl leading-none text-accent hover:text-text max-[339px]:hidden min-[400px]:text-2xl sm:mr-8 sm:text-3xl">
            {t.site.name}
          </Link>
          <NavBar />
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-4"><Online /><AccountMenu /></div>
        </header>
        <LeaveGuard />
        <SmoothWheel />
        <ScrollKeeper />
        <HandKeys />
        <SaveBlock />
        <SaveNotice />
        <Visits />
        <main className="relative min-h-0 flex-1 overflow-y-auto"><CloudGate>{children}</CloudGate></main>
      </body>
    </html>
  );
}
