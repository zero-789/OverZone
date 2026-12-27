"use client";

import { useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import { supabase } from "@/lib/supabase/client";
import { Msg, field, primary, second } from "./AuthCard";

const DIGITS = 6; // the same number as "Email OTP Length" in Supabase
const WAIT = 30; // seconds until a new code: the same as "Minimum interval per user" in Supabase

// Login without a password: email, then the code from that email. A new email gets an account.
// onStep: the login page hides Google while the code is asked
export default function EmailLogin({ next, onStep }: { next: string; onStep: (code: boolean) => void }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const box = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: "", ok: false });

  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (!wait) return;
    const id = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const run = async (job: () => Promise<{ text: string; ok: boolean } | null>) => {
    setBusy(true);
    setMsg({ text: "", ok: false });
    const m = await job().catch(() => ({ text: t.auth.noConnection, ok: false }));
    if (!m) return; // logged in: "Please wait" stays until the next page is there
    setMsg(m);
    setBusy(false);
  };

  const send = () => run(async () => {
    const { error } = await supabase().auth.signInWithOtp({ email });
    // asked again too early: Supabase names the seconds left, and the code it sent just before still works
    const left = Number(error?.message.match(/after (\d+) second/)?.[1] ?? 0);
    if (error && !left) return { text: error.status === 429 ? t.auth.tooMany : t.auth.sendFailed, ok: false };
    setWait(left || WAIT);
    setSent(true);
    setCode("");
    onStep(true);
    return { text: left ? t.auth.codeJustSent : t.auth.codeSent, ok: true };
  });

  const check = (token: string) => {
    if (busy) return;
    void run(async () => {
      if (!token) return { text: t.auth.badCode, ok: false };
      const { error } = await supabase().auth.verifyOtp({ email, token, type: "email" });
      const s = error?.status ?? 0; // 4xx: Supabase said no to the code. 0 or 5xx: it could not answer
      if (error) box.current?.select(); // the next code goes over the wrong one
      if (error) return { text: s === 429 ? t.auth.tooMany : s >= 400 && s < 500 ? t.auth.badCode : t.auth.noConnection, ok: false };
      location.assign(next); // a full load, like after Google: pages fetched while logged out are dropped
      return null;
    });
  };
  // typed, pasted or filled in by the phone: a whole code logs in by itself
  const take = (text: string) => {
    const digits = (text.split(/\D+/).find((x) => x.length === DIGITS) ?? text.replace(/\D/g, "")).slice(0, 10);
    setCode(digits);
    if (digits.length === DIGITS && digits !== code) check(digits);
  };
  const paste = async () => {
    const text = await navigator.clipboard.readText().catch(() => null);
    if (text === null) return setMsg({ text: t.auth.pasteBlocked, ok: false });
    if (/\d/.test(text)) take(text); else setMsg({ text: t.auth.noCode, ok: false });
  };

  if (!sent) return (
    <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="space-y-3">
      <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value.trim())}
        aria-label={t.auth.email} placeholder={t.auth.email} className={field} />
      <Msg text={msg.text} ok={msg.ok} />
      <button disabled={busy} className={`${second} disabled:opacity-50`}>{busy ? t.auth.wait : t.auth.sendCode}</button>
    </form>
  );
  return (
    <form onSubmit={(e) => { e.preventDefault(); check(code); }} className="space-y-3">
      <p className="text-muted">{t.auth.codeTo} <b className="break-all text-text">{email}</b></p>
      <div className="relative">
        <input ref={box} name="code" inputMode="numeric" autoComplete="one-time-code" required autoFocus value={code} onChange={(e) => take(e.target.value)}
          aria-label={t.auth.code} placeholder="123456" className={`${field} px-20! text-center text-2xl tracking-[0.3em]`} />
        <button type="button" disabled={busy} onClick={() => void paste()} className="absolute inset-y-1 right-1 rounded-md px-4 font-bold text-link transition-colors hover:text-accent">{t.auth.paste}</button>
      </div>
      <Msg text={msg.text} ok={msg.ok} />
      <button disabled={busy} className={primary}>{busy ? t.auth.wait : t.auth.logIn}</button>
      <div className="flex justify-between text-sm text-link">
        <button type="button" disabled={busy || wait > 0} onClick={() => void send()} className="min-h-11 tabular-nums disabled:text-muted">{wait ? t.auth.newCodeIn.replace("{n}", String(wait)) : t.auth.newCode}</button>
        <button type="button" disabled={busy} onClick={() => { setSent(false); onStep(false); setMsg({ text: "", ok: false }); }} className="min-h-11">{t.auth.changeEmail}</button>
      </div>
    </form>
  );
}
