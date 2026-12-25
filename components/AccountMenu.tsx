"use client";

import Link from "@/components/Link";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { client, cloudDrop, cloudFlush, loadCloud } from "@/lib/cloud";
import { forgetLocal } from "@/lib/store";
import { t } from "@/lib/i18n";
import Icon from "./Icons";

// opened now and then: fetched when the account is there, so the header stays light
const AccountPanel = dynamic(() => import("./AccountPanel"), { ssr: false });
const DeleteAccount = dynamic(() => import("./DeleteAccount"), { ssr: false });

// Header: "Log in" when signed out, your picture with a menu when signed in
export default function AccountMenu() {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false); // "Delete my account" is open. It stays when the login ends, to say that it worked
  const box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  const path = usePathname();
  const [at, setAt] = useState(path);
  if (at !== path) { setAt(path); setOpen(false); } // another page: the menu closes
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) { e.stopPropagation(); setOpen(false); button.current?.focus(); } };
    window.addEventListener("pointerdown", away, true); window.addEventListener("keydown", esc, true);
    return () => { window.removeEventListener("pointerdown", away, true); window.removeEventListener("keydown", esc, true); };
  }, [open]);
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let off: (() => void) | null = null, gone = false;
    client().then((sb) => {
      if (gone) return;
      sb.auth.getUser().then(({ data }) => {
        setEmail(data.user?.email ?? null);
        if (data.user) loadCloud().then(() => import("@/lib/folder")).then((f) => f.folderStart()).catch(() => {}); // ahead of time, so the tools open at once
      });
      const { data } = sb.auth.onAuthStateChange((_e, session) => setEmail(session?.user.email ?? null));
      off = () => data.subscription.unsubscribe();
    }, () => setEmail(null));
    return () => { gone = true; off?.(); };
  }, []);

  const logOut = async () => {
    if (!(await cloudFlush())) {
      if (!confirm(t.auth.logOutUnsaved)) return;
      cloudDrop();
    }
    await (await client()).auth.signOut();
    forgetLocal();
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload clears every board from memory
    location.assign("/login");
  };

  if (email === undefined) return null;
  // in the same place with and without a login, so it keeps its state when the account is gone
  const bye = leaving && <DeleteAccount onClose={() => { setLeaving(false); setTimeout(() => button.current?.focus()); }} />;
  if (!email) return <>{bye}<Link href="/login" className="-mr-3 flex min-h-11 items-center whitespace-nowrap px-3 text-sm font-bold text-accent">{t.auth.logIn}</Link></>;
  const show = () => { if (open) return setOpen(false); loadCloud().then(() => setOpen(true), () => setOpen(true)); };
  return (
    <>{bye}<div ref={box} className="relative">
      <button ref={button} onClick={show} aria-expanded={open} aria-label={t.account.title} title={email} className="-mr-2 flex min-h-11 items-center gap-2 rounded-lg px-2 transition-colors hover:text-accent">
        <span aria-hidden className="display grid size-9 place-items-center rounded-full bg-accent text-xl leading-none text-bg">{email[0].toUpperCase()}</span>
        <Icon name="chevron" className={`size-5 text-muted max-sm:hidden transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="float drop-in absolute right-0 top-full z-50 mt-2 max-h-[calc(100dvh-6rem)] w-[min(19rem,calc(100vw-2rem))] overflow-y-auto rounded-xl p-2"><AccountPanel email={email} onClose={() => setOpen(false)} onLogOut={() => void logOut()} onDelete={() => { setOpen(false); setLeaving(true); }} /></div>}
    </div></>
  );
}
