import type { Metadata } from "next";
import StatsHub from "@/components/StatsHub";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t.stats.title };

export default function StatsPage() {
  return <StatsHub />;
}
