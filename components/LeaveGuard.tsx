"use client";

import { useEffect } from "react";
import { hasWork } from "@/lib/store";

// Warns only on refresh / closing the tab, and only if there is something drawn or placed.
// Switching Maps <-> Map Feed is a client-side move and never triggers it.
export default function LeaveGuard() {
  useEffect(() => {
    const on = (e: BeforeUnloadEvent) => {
      if (!hasWork()) return;
      e.preventDefault();
      e.returnValue = ""; // browsers show their own generic warning text
    };
    window.addEventListener("beforeunload", on);
    return () => window.removeEventListener("beforeunload", on);
  }, []);
  return null;
}
