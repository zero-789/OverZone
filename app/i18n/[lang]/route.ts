import { LANGS } from "@/lib/langs";
import { words } from "@/lib/words";

// The text of one language for the browser (lib/i18n.ts). The layout asks with ?v=, so it is kept for a year
export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => Object.keys(LANGS).filter((l) => l !== "en").map((lang) => ({ lang })); // English is in the code already

export async function GET(_: Request, { params }: { params: Promise<{ lang: string }> }) {
  const lang = (await params).lang as keyof typeof words;
  return new Response(`globalThis.ozWords=${JSON.stringify({ [lang]: words[lang] })}`, { headers: { "Content-Type": "text/javascript; charset=utf-8" } });
}
