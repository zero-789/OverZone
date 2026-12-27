"use client";

import { lang, t } from "@/lib/i18n";
import { LANGS } from "@/lib/langs";
import Icon from "./Icons";

// Every language in its own name, so people find theirs in a page they can't read. The browser's own list works with keys, fingers and screen readers.
// proxy.ts remembers the choice; the whole page loads again, and an unsaved drawing still gets the browser's warning first
export default function LangButton() {
  const pick = (to: string) => {
    const url = new URL(location.href);
    url.searchParams.set("lang", to);
    location.assign(url);
  };
  return (
    <label className="relative flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-sm text-muted hover:text-accent has-focus-visible:outline-2 has-focus-visible:outline-accent">
      <Icon name="globe" className="size-5 shrink-0" />
      <span aria-hidden className="max-sm:hidden">{LANGS[lang()].name}</span>
      <select aria-label={t.nav.language} title={t.nav.language} value={lang()} onChange={(e) => pick(e.target.value)} className="absolute inset-0 size-full cursor-pointer appearance-none bg-panel text-base text-text opacity-0">
        {Object.entries(LANGS).map(([id, l]) => <option key={id} value={id} lang={id}>{l.name}</option>)}
      </select>
    </label>
  );
}
