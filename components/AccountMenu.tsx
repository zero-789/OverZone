"use client";

import Link from "@/components/Link";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { client, cloudDrop, cloudFlush, loadCloud, onNews } from "@/lib/cloud";
import { type Me, meOf } from "@/lib/me";
import { forgetLocal } from "@/lib/store";
import { useSwipe } from "@/lib/swipe";
import { t } from "@/lib/i18n";
import AccountPanel, { Face } from "./AccountPanel"; // in the header itself: fetched on the tap, the menu stood empty on a slow phone
import Icon from "./Icons";

// opened now and then, so fetched after the page
const DeleteAccount = dynamic(() => import("./DeleteAccount"), { ssr: false });
const EditProfile = dynamic(() => import("./EditProfile"), { ssr: false });

// Header: "Log in" when signed out, your picture with a menu when signed in
export default function AccountMenu() {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false); // "Delete my account" is open. It stays when the login ends, to say that it worked
  const [user, setUser] = useState<Me>({}), [editing, setEditing] = useState<string | null>(null); // the name "Edit profile" starts with
  useEffect(() => onNews((key) => { if (key === "me") setUser(meOf()); }), []); // changed in another tab or on another device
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
        if (data.user) loadCloud().then(() => { setUser(meOf()); return import("@/lib/folder"); }).then((f) => f.folderStart()).catch(() => {}); // ahead of time, so the tools open at once
      });
      const { data } = sb.auth.onAuthStateChange((_e, session) => setEmail(session?.user.email ?? null));
      off = () => data.subscription.unsubscribe();
    }, () => setEmail(null));
    return () => { gone = true; off?.(); };
  }, []);

  /* eslint-disable react-hooks/refs, react-hooks/purity -- all of this runs in handlers, never while rendering */
  // A mouse opens it by pointing, a finger by a tap or a swipe to the left (lib/swipe.ts). The panel needs the account's data, so it opens after that
  const want = useRef(false), wait = useRef(0), since = useRef(0);
  const show = (on: boolean) => {
    clearTimeout(wait.current);
    want.current = on;
    if (!on) return setOpen(false);
    const go = () => { if (want.current) setOpen(true); };
    void loadCloud().then(go, go);
  };
  useEffect(() => () => clearTimeout(wait.current), []);
  const mouse = (on: boolean) => (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    clearTimeout(wait.current);
    if (on !== open || !on) wait.current = window.setTimeout(() => { since.current = performance.now(); show(on); }, on ? 90 : 260);
  };
  // pointing just opened it: the click that follows must not close it again
  const press = () => { if (!(open && performance.now() - since.current < 500)) show(!open); };
  useSwipe((dir, was) => { if (!email) return; if (dir > 0) show(false); else if (was !== "site") show(true); });
  /* eslint-enable react-hooks/refs, react-hooks/purity */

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
  const edit = editing !== null && <EditProfile name={editing} email={email} onClose={() => { setEditing(null); setUser(meOf()); setTimeout(() => button.current?.focus()); }} />;
  return (
    <>{bye}{edit}<div ref={box} data-side={open ? "account" : undefined} onPointerEnter={mouse(true)} onPointerLeave={mouse(false)} className="relative">
      <button ref={button} onClick={press} aria-expanded={open} aria-label={t.account.title} className="-mr-2 flex min-h-11 items-center gap-2 rounded-lg px-2 transition-colors hover:text-accent">
        <Face name={user.name ?? email} img={user.img} className="size-9 text-xl" />
        <Icon name="chevron" className={`size-5 text-muted max-sm:hidden transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="float drop-in account-in absolute right-0 top-full z-50 mt-2 max-h-[calc(100dvh-6rem)] w-[min(19rem,calc(100vw-2rem))] overflow-y-auto rounded-xl p-2"><AccountPanel email={email} user={user} onClose={() => setOpen(false)} onEdit={(name) => { setOpen(false); setEditing(name); }} onLogOut={() => void logOut()} onDelete={() => { setOpen(false); setLeaving(true); }} /></div>}
    </div></>
  );
}
