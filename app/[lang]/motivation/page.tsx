import type { Metadata } from "next";
import HypeLoader from "@/components/HypeLoader";
import { getT } from "@/lib/getT";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t.nav.hype, description: t.hype.description };
}

export default async function MotivationPage() {
  const t = await getT();
  return (
    <div className="h-full">
      <h1 className="sr-only">{t.nav.hype}</h1>
      <HypeLoader />
    </div>
  );
}
