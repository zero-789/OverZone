"use client";

import { t } from "@/lib/i18n";

// Shown instead of a blank page when a page breaks
export default function PageError({ retry }: { error: Error; retry: () => void }) {
  return (
    <div role="alert" className="flex min-h-full flex-col items-start justify-center px-4 py-16 md:px-10">
      <h1 className="display text-6xl leading-[0.95] md:text-8xl">{t.broken.title}</h1>
      <p className="mt-6 max-w-md text-lg">{t.broken.text}</p>
      <button onClick={() => retry()} className="cta mt-8">{t.broken.again}</button>
    </div>
  );
}
