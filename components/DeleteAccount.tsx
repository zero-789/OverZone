"use client";

import { useState } from "react";
import Link from "@/components/Link";
import { client, cloudDrop } from "@/lib/cloud";
import { clearMaps } from "@/lib/customMaps";
import { clearSongs } from "@/lib/songs";
import { folderStop } from "@/lib/folder";
import { lang, t } from "@/lib/i18n";
import Dialog from "./Dialog";

const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "";

// "Delete my account" in the account menu. The database does it (delete_me in docs/database.sql); this device is cleaned after that
export default function DeleteAccount({ onClose }: { onClose: () => void }) {
  const [word, setWord] = useState(""), [busy, setBusy] = useState(false), [done, setDone] = useState(false), [err, setErr] = useState("");
  const sure = word.trim().toLocaleLowerCase(lang()) === t.account.word;
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload clears every board from memory
  const home = () => location.assign("/");
  const close = () => { if (done) home(); else if (!busy) onClose(); };
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sure || busy) return;
    setBusy(true); setErr("");
    const error = await client().then((sb) => sb.rpc("delete_me")).then((r) => r.error, (x: Error) => x);
    if (error) {
      setErr(error.message.includes("admin stays") ? t.account.deleteAdmin : t.account.deleteFailed.replace("{email}", () => contact));
      return setBusy(false);
    }
    // the account is gone: nothing below may stop the good news
    cloudDrop();
    try { Object.keys(localStorage).filter((k) => k.startsWith("zxfps.")).forEach((k) => localStorage.removeItem(k)); } catch { /* blocked: nothing was kept */ }
    await Promise.allSettled([clearMaps(), clearSongs(), folderStop(), client().then((sb) => sb.auth.signOut({ scope: "local" }))]);
    setDone(true);
  };
  if (done) return (
    <Dialog key="done" title={t.account.deleted} onClose={close}>
      <p role="status">{t.account.bye}</p>
      <button data-focus onClick={home} className="cta mt-6">{t.lost.home}</button>
    </Dialog>
  );
  return (
    <Dialog key="ask" title={t.account.delete} onClose={close}>
      <form onSubmit={(e) => void go(e)}>
        <p className="text-pretty">{t.account.gone} <b>{t.account.noUndo}</b></p>
        <p className="mt-2"><Link href="/saved" onClick={close} className="inline-block py-2 text-link hover:text-accent">{t.account.copy}</Link></p>
        <label className="mt-3 block font-bold">{t.account.type.replace("{word}", () => t.account.word)}
          <input data-focus value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={busy}
            className="mt-2 h-11 w-full rounded-lg border border-edge bg-bg px-3 font-normal outline-none hover:border-accent focus:border-accent" />
        </label>
        {err && <p role="alert" className="mt-3 text-red-400">{err}</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="submit" disabled={!sure || busy} className="min-h-11 rounded-lg bg-red-400 px-5 font-bold text-bg transition-opacity disabled:opacity-40">{busy ? t.account.deleting : t.account.delete}</button>
          <button type="button" disabled={busy} onClick={close} className="min-h-11 rounded-lg px-4 font-bold hover:bg-line hover:text-accent">{t.account.keep}</button>
        </div>
      </form>
    </Dialog>
  );
}
