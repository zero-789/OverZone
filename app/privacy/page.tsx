import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t.legal.privacy.title };

export default function Page() {
  return <LegalPage of="privacy" />;
}
