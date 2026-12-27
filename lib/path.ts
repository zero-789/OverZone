"use client";

import { usePathname } from "next/navigation";
import { isLang } from "./langs";

// The address as the visitor sees it: while the server draws, it still starts with the language (/ar/maps)
export function usePath() {
  const path = usePathname(), [, first] = path.split("/");
  return isLang(first) ? path.slice(first.length + 1) || "/" : path;
}
