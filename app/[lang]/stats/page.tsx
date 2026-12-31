import type { Metadata } from "next";
import StatsHub from "@/components/StatsHub";
import { getT } from "@/lib/getT";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t.stats.title };
}

export default function StatsPage() {
  return <StatsHub />;
}
