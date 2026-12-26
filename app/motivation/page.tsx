import type { Metadata } from "next";
import HypeLoader from "@/components/HypeLoader";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t.nav.hype, description: t.hype.description };

export default function MotivationPage() {
  return (
    <div className="h-full">
      <h1 className="sr-only">{t.nav.hype}</h1>
      <HypeLoader />
    </div>
  );
}
