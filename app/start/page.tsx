import type { Metadata } from "next";
import Start from "@/components/Start";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t.nav.start };

export default function StartPage() {
  return <Start />;
}
