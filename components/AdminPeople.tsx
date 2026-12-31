"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { client } from "@/lib/cloud";
import { locale, t } from "@/lib/i18n";
import Dialog from "./Dialog";
import { chip } from "./MapUi";

type Person = { id: string; email: string; name: string; made: string; last: string | null; blocked: boolean; admin: boolean; tabs: number; ip: string | null; total: number };
const day = (d: string) => new Date(d).toLocaleDateString(locale("en-GB"), { day: "numeric", month: "short", year: "numeric" });

// Who is on the site and who has an account, with block and delete. The database checks that you are the admin (admin_ in docs/database.sql)
export default function AdminPeople({ count, onClose }: { count: number; onClose: () => void }) {
  const [list, setList] = useState<Person[] | null>(null);
  const [find, setFind] = useState("");
  const [only, setOnly] = useState(false); // only who is here now
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState("");
  const turn = useRef(0);
  const load = useCallback(async () => {
    const mine = ++turn.current, { data, error } = await client().then((sb) => sb.rpc("admin_people", { find: find.trim() }));
    if (mine !== turn.current) return; // an older answer
    if (error) setErr(t.admin.failed); else { setErr(""); setList(data as Person[]); }
  }, [find]);
  useEffect(() => {
    const go = () => void load().catch(() => setErr(t.admin.failed));
    const first = setTimeout(go, find ? 250 : 0), again = setInterval(go, 10_000);
    return () => { clearTimeout(first); clearInterval(again); };
  }, [load, find]);

  const act = async (p: Person, what: "block" | "unblock" | "delete") => {
    const name = p.name || p.email;
    if (what !== "unblock" && !confirm((what === "block" ? t.admin.askBlock : t.admin.askDelete).replace("{name}", () => name))) return;
    setBusy(p.id);
    const { error } = await client().then((sb) => (what === "delete" ? sb.rpc("admin_delete", { who: p.id }) : sb.rpc("admin_block", { who: p.id, block: what === "block" }))).catch((error) => ({ error }));
    await load().catch(() => {});
    if (error) setErr(t.admin.failed);
    setBusy("");
  };

  const button = "min-h-11 rounded-lg px-3 text-sm font-bold text-muted transition-colors disabled:opacity-40";
  const row = (p: Person) => (
    <li key={p.id} className="flex flex-wrap items-center gap-x-3 border-t border-line py-2">
      <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${p.blocked ? "bg-red-400" : p.tabs ? "bg-[#5fe07a]" : "bg-line"}`} />
      <div className="min-w-40 flex-1">
        <p className="truncate font-bold">{p.name || p.email}{p.blocked && <span className="ms-2 text-sm text-red-400">{t.admin.blocked}</span>}
          {p.name && <span className="ms-2 text-sm font-normal text-muted max-sm:block max-sm:ms-0 max-sm:truncate">{p.email}</span>}</p>
        <p className="text-sm text-muted">{p.tabs ? [t.admin.now, p.ip].filter(Boolean).join(", ") : [t.admin.joined.replace("{date}", day(p.made)), p.last && t.admin.seen.replace("{date}", day(p.last))].filter(Boolean).join(", ")}</p>
      </div>
      {p.admin ? <span className="px-3 text-sm font-bold text-accent">{t.admin.you}</span> : (
        <div className="flex">
          <button disabled={!!busy} aria-label={`${p.blocked ? t.admin.unblock : t.admin.block} ${p.name || p.email}`} onClick={() => void act(p, p.blocked ? "unblock" : "block")} className={`${button} hover:bg-line hover:text-accent`}>{p.blocked ? t.admin.unblock : t.admin.block}</button>
          <button disabled={!!busy} aria-label={t.saved.deleteName.replace("{name}", () => p.name || p.email)} onClick={() => void act(p, "delete")} className={`${button} hover:bg-red-500 hover:text-bg`}>{t.admin.delete}</button>
        </div>
      )}
    </li>
  );
  const all = list ?? [], here = all.filter((p) => p.tabs), shown = only ? here : all, total = all[0]?.total ?? 0;
  return (
    <Dialog title={`${t.admin.people}: ${count} ${t.admin.online}`} onClose={onClose}>
      {/* stays on top while the list scrolls under it */}
      <div className="sticky -top-4 z-10 -mx-4 -mt-4 bg-panel px-4 pb-3 pt-4">
        <input type="search" data-focus value={find} onChange={(e) => setFind(e.target.value)} aria-label={t.admin.find} placeholder={t.admin.find}
          className="h-11 w-full rounded-lg border border-edge bg-bg px-3 outline-none hover:border-accent focus:border-accent" />
        {list && (
          <div className="mt-2 flex gap-1">
            <button aria-pressed={!only} onClick={() => setOnly(false)} className={`${chip(!only)} min-h-11 tabular-nums`}>{t.admin.all} {total}</button>
            <button aria-pressed={only} onClick={() => setOnly(true)} className={`${chip(only)} min-h-11 tabular-nums`}>{t.admin.here} {here.length}</button>
          </div>
        )}
      </div>
      {err && <p role="alert" className="mb-3 text-sm font-bold text-red-400">{err}</p>}
      {list && (
        <>
          <ul>{shown.map(row)}</ul>
          {!shown.length && <p className="text-muted">{find.trim() ? t.admin.none : t.admin.nobody}</p>}
          {!find.trim() && <p className="border-t border-line py-3 text-muted">{t.admin.visitors}: <b className="text-text tabular-nums">{Math.max(0, count - here.length)}</b></p>}
          {!only && total > 200 && <p className="py-3 text-sm text-muted">{t.admin.more.replace("{n}", String(total))}</p>}
          <p className="mt-4 text-sm text-muted">{t.admin.ipHelp}</p>
        </>
      )}
    </Dialog>
  );
}
