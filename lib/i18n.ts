import { use } from "react";
import en from "@/messages/en.json";
import LangContext from "./langContext";
import { type Lang, LANGS } from "./langs";

// All text of the site. `t` is the same everywhere in client components; server components use getT() from lib/getT.ts.
// Browser: one language for each visit to a page (changing it loads the page again), put there by the script /i18n/<lang> before anything else runs.
// Server: many visitors at once, so the language comes from the page that is being drawn. That only works while drawing:
// never keep a text of `t` in a const outside a component or function in a file the server draws too.
type Words = typeof en;
const all = () => (globalThis as { ozWords?: Partial<Record<Lang, Words>> }).ozWords;
const inBrowser = typeof window !== "undefined";
const here = inBrowser ? (document.documentElement.lang as Lang) : null;
const mine = inBrowser && all()?.[here!];

// eslint-disable-next-line react-hooks/rules-of-hooks -- called only while drawing, see above; `use` may stand behind a condition
export const lang = (): Lang => here ?? use(LangContext);
export const t: Words = inBrowser ? mine || en : new Proxy(en, { get: (_, key) => (all()?.[lang()] ?? en)[key as keyof Words] });
// names that come from data/ (regions, spawn groups): "data" in the text files. One that is not there yet stays English
export const say = (text: string): string => (t.data as Record<string, string>)[text] ?? text;
// for dates and numbers. English = what this place used before other languages came ([] = the language of the browser)
export const locale = <T extends string | undefined>(english: T) => (lang() === "en" ? english : (LANGS[lang()] ?? LANGS.en).locale);
