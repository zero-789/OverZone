"use client";

import Link from "@/components/Link";
import { usePathname, useRouter } from "next/navigation";
import { cloudFlush, cloudGet } from "@/lib/cloud";
import { profilesOf } from "@/lib/faces";
import { t } from "@/lib/i18n";
import { usePref } from "@/lib/prefs";
import { listPlans } from "@/lib/plans";
import { listMeets, listPlayers } from "@/lib/stats";
import Icon from "./Icons";

const row = "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left font-bold transition-colors hover:bg-line hover:text-accent";

// Stats reads its start choices when it opens, so on Stats itself the page is loaded again
const reopen = (url: string) => location.assign(url);

// What opens under your picture in the header. Only what is not in the header itself
export default function AccountPanel({ email, onClose, onLogOut, onDelete }: { email: string; onClose: () => void; onLogOut: () => void; onDelete: () => void }) {
  const [mine] = usePref("stats.me", ""), [, setAs] = usePref("stats.as", "team");
  const router = useRouter(), path = usePathname();
  const players = listPlayers(), me = profilesOf(players, mine).me, name = players.find((p) => p.id === me)?.name ?? "";
  const drawn = (cloudGet("maps:history") as { h?: object } | undefined)?.h;
  const steps = [
    { done: listPlans().length > 0 || Object.values(drawn ?? {}).some((v) => Array.isArray(v) && v.length > 0), text: t.account.firstPlan, go: () => { router.push("/maps"); onClose(); } },
    { done: listMeets().length > 0, text: t.account.firstResult, go: () => { if (path === "/stats") reopen("/stats?add"); else router.push("/stats?add"); onClose(); } },
    { done: !!me, text: t.stats.whoAreYou, go: () => { setAs("me"); setTimeout(() => { if (path === "/stats") void cloudFlush().then(() => reopen("/stats")); else router.push("/stats"); onClose(); }); } },
  ];
  const done = steps.filter((s) => s.done).length, next = steps.find((s) => !s.done);
  return (
    <>
      <div className="flex items-center gap-3 px-3 pb-3 pt-2">
        <Face name={name || email} className="size-11 text-2xl" />
        <div className="min-w-0 flex-1">
          <p className="display truncate text-2xl leading-tight">{name || t.account.player}</p>
          <p className="truncate text-sm text-muted" title={email}>{email}</p>
        </div>
      </div>
      {next && (
        <button onClick={next.go} className="mb-2 w-full rounded-lg bg-line px-3 py-2.5 text-left transition-colors hover:text-accent">
          <span className="flex justify-between gap-3 font-bold"><span>{next.text}</span><span className="text-accent">{done}/{steps.length}</span></span>
          <span aria-hidden className="mt-2 flex gap-1">{steps.map((s, i) => <span key={i} className={`h-1 flex-1 ${i < done ? "bg-accent" : "bg-edge"}`} />)}</span>
        </button>
      )}
      <div className="border-t border-line py-1.5">
        <Link href="/start" onClick={onClose} className={row}><Icon name="home" className="size-5 shrink-0 text-muted" />{t.nav.start}</Link>
      </div>
      <div className="border-t border-line pt-1.5">
        <button onClick={onLogOut} className={row}><Icon name="logout" className="size-5 shrink-0 text-muted" />{t.auth.logOut}</button>
        <button onClick={onDelete} className="flex min-h-11 w-full items-center rounded-lg px-3 text-left text-sm text-muted transition-colors hover:bg-line hover:text-red-400">{t.account.delete}</button>
      </div>
    </>
  );
}

export const Face = ({ name, className }: { name: string; className: string }) => (
  <span aria-hidden className={`display grid shrink-0 place-items-center rounded-full bg-accent leading-none text-bg ${className}`}>{([...name.trim()][0] ?? "?").toUpperCase()}</span>
);
