import type { Metadata } from "next";
import { t } from "@/lib/i18n";

// the page itself runs in the browser and can't set its title
export const metadata: Metadata = { title: t.auth.signUpTitle };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
