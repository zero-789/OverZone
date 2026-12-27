import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import es from "@/messages/es.json";
import ja from "@/messages/ja.json";
import ko from "@/messages/ko.json";
import pt from "@/messages/pt.json";
import tr from "@/messages/tr.json";
import type { Lang } from "./langs";

// Every language, on the server only: the browser gets its own one from /i18n/<lang>
export const words = { en, ar, es, ja, ko, pt, tr } as Record<Lang, typeof en>;
(globalThis as { ozWords?: typeof words }).ozWords = words; // for lib/i18n.ts, which the browser loads too
