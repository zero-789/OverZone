"use client";

import { useEffect, useState } from "react";
import Link from "@/components/Link";
import { t } from "@/lib/i18n";
import { LOGIN_CHANNEL, NEXT_COOKIE, POPUP_COOKIE } from "@/lib/safeNext";
import AuthShow from "./AuthShow";

// Shared frame and inputs for the login page: the form stands beside a picture of the page it opens (next)
export function AuthCard({ title, next, children }: { title: string; next: string; children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-full flex-col md:flex-row">
      <AuthShow next={next} />
      <section className="relative bg-panel px-4 pb-8 pt-6 max-md:mt-[34dvh] max-md:grow md:flex md:w-[28rem] md:flex-col md:justify-center md:px-10">
        <h1 className="display mb-6 text-5xl leading-[0.9] lg:text-6xl">{title}</h1>
        {children}
      </section>
    </div>
  );
}

// Codes by email need a mail service in Supabase (docs/NOTES.md). Until there is one, Google is the only way in: set this to 1 to turn email on
export const emailLogin = process.env.NEXT_PUBLIC_EMAIL_LOGIN === "1";

export const field =
  "h-14 w-full rounded-lg border border-line bg-bg px-4 text-lg outline-none transition-colors placeholder:text-muted hover:border-muted focus:border-accent";
export const primary =
  "cta w-full disabled:opacity-50";
export const second = "glow h-14 w-full rounded-lg border border-line text-lg font-bold";

export function GoogleButton({ next }: { next: string }) {
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  // the small window says how it went (app/auth/callback)
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const c = new BroadcastChannel(LOGIN_CHANNEL);
    c.onmessage = (e) => { if (e.data === "ok") location.assign(next); else setFailed(true); };
    return () => c.close();
  }, [next]);
  // came back with the browser's Back button: the old page, still on "Please wait", starts fresh
  useEffect(() => {
    const back = (e: PageTransitionEvent) => { if (e.persisted) location.reload(); };
    window.addEventListener("pageshow", back);
    return () => window.removeEventListener("pageshow", back);
  }, []);
  // Google refuses to log in inside the browser of another app (a link opened from a chat)
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(/FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|Snapchat|TikTok|musical_ly|Telegram|Discord|; wv\)/i.test(navigator.userAgent)), []); // eslint-disable-line react-hooks/set-state-in-effect -- only the browser knows, the server page has to match first
  const go = async () => {
    // computers: Google opens in a small window, this page stays. Phones, and a browser that blocks it: the whole page goes there
    const w = 500, h = 640, big = window.matchMedia("(pointer: fine) and (min-width: 48rem)").matches && typeof BroadcastChannel !== "undefined";
    const win = big ? window.open("", "oz-google", `popup,width=${w},height=${h},left=${Math.round(screenX + (outerWidth - w) / 2)},top=${Math.round(screenY + Math.max(0, (outerHeight - h) / 2))}`) : null;
    setBusy(!win); setFailed(false);
    document.cookie = `${POPUP_COOKIE}=${win ? 1 : ""}; path=/; max-age=${win ? 600 : 0}; samesite=lax`;
    document.cookie = `${NEXT_COOKIE}=${encodeURIComponent(next)}; path=/; max-age=600; samesite=lax`;
    const { supabase } = await import("@/lib/supabase/client");
    const { data, error } = await supabase().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback`, skipBrowserRedirect: !!win },
    });
    if (win && data?.url) win.location.replace(data.url); else win?.close();
    if (error) { setBusy(false); setFailed(true); }
  };
  return (
    <>
      {inApp && <p role="alert" className="mb-4 rounded-lg border border-accent p-3 font-bold">{t.auth.inApp.replace("{site}", () => location.host)}</p>}
      <button type="button" onClick={() => void go().catch(() => { setBusy(false); setFailed(true); })} disabled={busy}
        className={primary}>
        {busy ? t.auth.wait : t.auth.google}
      </button>
      {failed && <div className="mt-3"><Msg text={t.auth.googleFailed} /></div>}
    </>
  );
}

export const Rules = () => (
  <p className="mt-4 text-center text-sm text-muted">
    {t.legal.agree} <Link href="/terms" className="inline-block py-1 text-link">{t.legal.terms.title}</Link> {t.legal.and} <Link href="/privacy" className="inline-block py-1 text-link">{t.legal.privacy.title}</Link>{t.legal.agreeEnd}
  </p>
);

export function Msg({ text, ok }: { text: string; ok?: boolean }) {
  if (!text) return null;
  return <p role="alert" className={`text-sm ${ok ? "text-link" : "text-red-400"}`}>{text}</p>;
}
