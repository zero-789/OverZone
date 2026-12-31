"use client";

import Image from "next/image";
import Link from "@/components/Link";
import { useRouter } from "next/navigation";
import { usePath } from "@/lib/path";
import { cloudFlush, cloudGet } from "@/lib/cloud";
import { profilesOf } from "@/lib/faces";
import { t } from "@/lib/i18n";
import type { Me } from "@/lib/me";
import { usePref } from "@/lib/prefs";
import { listPlans } from "@/lib/plans";
import { listMeets, listPlayers } from "@/lib/stats";
import Icon from "./Icons";

const row = "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-start font-bold transition-colors hover:bg-line hover:text-accent";

// Stats reads its start choices when it opens, so on Stats itself the page is loaded again
const reopen = (url: string) => location.assign(url);

// What opens under your picture in the header. Only what is not in the header itself
export default function AccountPanel({ email, user, onClose, onEdit, onLogOut, onDelete }: { email: string; user: Me; onClose: () => void; onEdit: (name: string) => void; onLogOut: () => void; onDelete: () => void }) {
  const [mine] = usePref("stats.me", ""), [, setAs] = usePref("stats.as", "team");
  const router = useRouter(), path = usePath();
  const players = listPlayers(), me = profilesOf(players, mine).me, name = user.name ?? players.find((p) => p.id === me)?.name ?? "";
  const drawn = (cloudGet("maps:history") as { h?: object } | undefined)?.h;
  const steps = [
    { done: listPlans().length > 0 || Object.values(drawn ?? {}).some((v) => Array.isArray(v) && v.length > 0), text: t.account.firstPlan, go: () => { router.push("/maps"); onClose(); } },
    { done: listMeets().length > 0, text: t.account.firstResult, go: () => { if (path === "/stats") reopen("/stats?add"); else router.push("/stats?add"); onClose(); } },
    { done: !!me, text: t.stats.whoAreYou, go: () => { setAs("me"); setTimeout(() => { if (path === "/stats") void cloudFlush().then(() => reopen("/stats")); else router.push("/stats"); onClose(); }); } },
  ];
  const done = steps.filter((s) => s.done).length, next = steps.find((s) => !s.done);
  return (
    <>
      <button onClick={() => onEdit(name)} className="group mb-2 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-start transition-colors hover:bg-line">
        <Face name={name || email} img={user.img} className="size-14 text-3xl" />
        <span className="min-w-0 flex-1">
          <span className="display block truncate text-2xl leading-tight">{name || t.account.player}</span>
          <span className="block truncate text-sm text-muted" title={email}>{email}</span>
          <span className="mt-1 flex items-center gap-1.5 text-sm font-bold text-link group-hover:text-accent"><Icon name="edit" className="size-4" />{t.account.edit}</span>
        </span>
      </button>
      {next && (
        <button onClick={next.go} className="mb-2 w-full rounded-lg bg-line px-3 py-2.5 text-start transition-colors hover:text-accent">
          <span className="flex justify-between gap-3 font-bold"><span>{next.text}</span><span className="text-accent">{done}/{steps.length}</span></span>
          <span aria-hidden className="mt-2 flex gap-1">{steps.map((s, i) => <span key={i} className={`h-1 flex-1 ${i < done ? "bg-accent" : "bg-edge"}`} />)}</span>
        </button>
      )}
      <div className="border-t border-line py-1.5">
        <Link href="/start" onClick={onClose} className={row}><Icon name="home" className="size-5 shrink-0 text-muted" />{t.nav.start}</Link>
      </div>
      <div className="border-t border-line pt-1.5">
        <button onClick={onLogOut} className={row}><Icon name="logout" className="size-5 shrink-0 text-muted" />{t.auth.logOut}</button>
        <button onClick={onDelete} className="flex min-h-11 w-full items-center rounded-lg px-3 text-start text-sm text-muted transition-colors hover:bg-line hover:text-red-400">{t.account.delete}</button>
      </div>
    </>
  );
}

// your picture, or the first letter of your name when there is none
export const Face = ({ name, img, className }: { name: string; img?: string; className: string }) => img ? (
  <span aria-hidden className={`relative block shrink-0 overflow-hidden rounded-full ${className}`}><Image src={img} alt="" fill unoptimized draggable={false} className="object-cover" /></span>
) : (
  <span aria-hidden className={`display grid shrink-0 place-items-center rounded-full bg-accent leading-none text-bg ${className}`}>{([...name.trim()][0] ?? "?").toUpperCase()}</span>
);
