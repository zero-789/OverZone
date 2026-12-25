import type { Metadata } from "next";
import StatsEdit from "@/components/StatsEdit";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t.stats.edit };

export default function StatsEditPage() {
  return <StatsEdit />;
}
