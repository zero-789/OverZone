import type { Metadata } from "next";
import { getT } from "@/lib/getT";

// the page itself runs in the browser and can't set its title
export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t.auth.logInTitle };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
