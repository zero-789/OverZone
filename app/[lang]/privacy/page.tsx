import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { getT } from "@/lib/getT";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t.legal.privacy.title };
}

export default function Page() {
  return <LegalPage of="privacy" />;
}
