"use client";

import { useState } from "react";
import { readLocal, writeLocal } from "./store";

// Links, start times and maps the user typed in for a game. Kept on this device only.
export type Override = { video?: string; start?: string; end?: string; map?: string };
const KEY = "zxfps.overrides.v1";

export function useOverrides() {
  // used only by client-only pages (the match review is loaded without server rendering)
  const [all, setAll] = useState<Record<string, Override>>(() => readLocal(KEY, {}));
  const commit = (next: Record<string, Override>) => {
    setAll(next);
    writeLocal(KEY, next);
  };
  return {
    get: (id: string): Override => all[id] ?? {},
    set: (id: string, o: Override) => commit({ ...all, [id]: o }),
    clear: (id: string) => {
      const rest = { ...all };
      delete rest[id];
      commit(rest);
    },
  };
}
