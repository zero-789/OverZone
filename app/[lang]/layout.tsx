import { createHash } from "node:crypto";
import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { Barlow, Barlow_Condensed, Cairo } from "next/font/google";
import AccountMenu from "@/components/AccountMenu";
import CloudGate from "@/components/CloudGate";
import HandKeys from "@/components/HandKeys";
import LangButton from "@/components/LangButton";
import LeaveGuard from "@/components/LeaveGuard";
import NavBar from "@/components/NavBar";
import Online from "@/components/Online";
import SaveBlock from "@/components/SaveBlock";
import SaveNotice from "@/components/SaveNotice";
import ScrollKeeper from "@/components/ScrollKeeper";
import SmoothWheel from "@/components/SmoothWheel";
import Visits from "@/components/Visits";
import { getT } from "@/lib/getT";
import { LangProvider } from "@/lib/langContext";
import { isLang, LANGS } from "@/lib/langs";
import { motionScript } from "@/lib/motionScript";
import { words } from "@/lib/words";
import "../globals.css";

// subsets = what is fetched up front; accents outside it still load when a page needs them
const barlow = Barlow({ subsets: ["latin"], weight: ["400", "600"], variable: "--font-barlow" });
const condensed = Barlow_Condensed({ subsets: ["latin"], weight: ["700"], variable: "--font-condensed" });

// Barlow has no Arabic letters. Korean and Japanese use the letters of the device
const cairo = Cairo({ subsets: ["arabic"], variable: "--font-arabic", preload: false });

// the picture of a shared link needs the full address: your own domain, else the one Vercel gives
const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const site = process.env.NEXT_PUBLIC_SITE_URL ?? (vercel ? `https://${vercel}` : "http://localhost:3000");

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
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
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#080a10",
};

// the pages of every language are made in advance
export const generateStaticParams = () => Object.keys(LANGS).map((lang) => ({ lang }));

// a new address for every new text, so nobody keeps an old one
const versions = Object.fromEntries(Object.entries(words).map(([l, w]) => [l, createHash("sha1").update(JSON.stringify(w)).digest("hex").slice(0, 10)]));

export default async function RootLayout({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return (
    <html lang={lang} dir={"rtl" in LANGS[lang] ? "rtl" : "ltr"} suppressHydrationWarning className={`${barlow.variable} ${condensed.variable} ${lang === "ar" ? cairo.variable : ""}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: motionScript }} />
        {/* not async: the text has to be there before the page starts (lib/i18n.ts) */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        {lang !== "en" && <script src={`/i18n/${lang}?v=${versions[lang]}`} />}
      </head>
      <body className="flex h-dvh flex-col"><LangProvider value={lang}>
        <header className="relative z-40 flex h-12 shrink-0 items-center border-b border-line bg-panel px-3 sm:h-16 sm:px-4 sm:short:h-12 md:px-10">
          <NavBar />
          <div className="ms-auto flex shrink-0 items-center gap-2 sm:gap-4"><Online /><LangButton /><AccountMenu /></div>
        </header>
        <LeaveGuard />
        <SmoothWheel />
        <ScrollKeeper />
        <HandKeys />
        <SaveBlock />
        <SaveNotice />
        <Visits />
        <main className="relative min-h-0 flex-1 overflow-y-auto"><CloudGate>{children}</CloudGate></main>
      </LangProvider></body>
    </html>
  );
}
