import type { Metadata } from "next";
import Start from "@/components/Start";
import { getT } from "@/lib/getT";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t.nav.start };
}

export default function StartPage() {
  return <Start />;
}
