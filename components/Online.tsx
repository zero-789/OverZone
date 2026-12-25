"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { client } from "@/lib/cloud";
import { t } from "@/lib/i18n";

const AdminPeople = dynamic(() => import("./AdminPeople"), { ssr: false }); // only an admin ever loads it

// Every open page says "still here" under a random number that is never stored on the device (here() in docs/database.sql).
// Only an admin gets the count back, and sees it beside the account menu. A click shows who it is.
export default function Online() {
  const [count, setCount] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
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
    <>
      <button title={t.admin.onlineHint} onClick={() => setOpen(true)} className="flex min-h-11 items-center gap-2 whitespace-nowrap text-sm font-bold tabular-nums hover:text-accent">
        <span aria-hidden className="load-pulse size-2.5 rounded-full bg-[#5fe07a]" />{count} <span className="max-sm:sr-only">{t.admin.online}</span>
      </button>
      {open && <AdminPeople count={count} onClose={() => setOpen(false)} />}
    </>
  );
}
