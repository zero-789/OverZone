"use client";

import { useEffect, useState } from "react";
import { client } from "@/lib/cloud";
import { t } from "@/lib/i18n";

// Every open page says "still here" under a random number that is never stored on the device (here() in docs/database.sql).
// Only an admin gets the count back, and sees it beside the account menu.
export default function Online() {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    const tab = crypto.randomUUID();
    let id = 0, gone = false, asking = false;
    const ping = async () => {
      clearTimeout(id);
      if (asking || gone || document.hidden) return; // a page nobody looks at doesn't count
      asking = true;
      const answer = await client().then((sb) => sb.rpc("here", { tab })).catch(() => null);
      asking = false;
      if (gone || !answer || answer.error?.code === "PGRST202") return; // the database part is not there: ask again on the next load
      setCount(typeof answer.data === "number" ? answer.data : null);
      id = window.setTimeout(ping, typeof answer.data === "number" ? 10_000 : 45_000);
    };
    void ping();
    document.addEventListener("visibilitychange", ping);
    return () => { gone = true; clearTimeout(id); document.removeEventListener("visibilitychange", ping); };
  }, []);
  if (count === null) return null;
  return (
    <p title={t.admin.onlineHint} className="flex items-center gap-2 whitespace-nowrap text-sm font-bold tabular-nums">
      <span aria-hidden className="load-pulse size-2.5 rounded-full bg-[#5fe07a]" />{count} {t.admin.online}
    </p>
  );
}
