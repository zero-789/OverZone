"use client";

import { useSyncExternalStore } from "react";
import { cloudFlush, saveFailed, watchSaves } from "@/lib/cloud";
import { t } from "@/lib/i18n";

// Shown while a change could not be saved to the account; goes away once it is saved
export default function SaveNotice() {
  const show = useSyncExternalStore(watchSaves, saveFailed, () => false);
  if (!show) return null;
  return (
    <p role="alert" className="shrink-0 border-b border-line bg-panel px-4 py-2 text-center text-xs text-text">
      {t.auth.boardNotSaved}{" "}
      <button className="font-bold text-link underline" onClick={() => void cloudFlush()}>{t.auth.retry}</button>
    </p>
  );
}
