import type { Metadata } from "next";
import StatsEdit from "@/components/StatsEdit";
import { getT } from "@/lib/getT";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t.stats.edit };
}

export default function StatsEditPage() {
  return <StatsEdit />;
}
