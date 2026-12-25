import type { Metadata } from "next";
import Link from "@/components/Link";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t.lost.title };

export default function NotFound() {
  return (
    <div className="flex min-h-full flex-col items-start justify-center px-4 py-16 md:px-10">
      <h1 className="display text-6xl leading-[0.95] md:text-8xl">{t.lost.title}</h1>
      <p className="mt-6 max-w-md text-lg">{t.lost.text}</p>
      <Link href="/" className="cta mt-8">{t.lost.home}</Link>
    </div>
  );
}
