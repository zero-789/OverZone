"use client";

import { useState } from "react";
import { t } from "@/lib/i18n";
import { supabase } from "@/lib/supabase/client";
import { Msg, field, primary, second } from "./AuthCard";

// Login without a password: email, then the code from that email. A new email gets an account.
// onStep: the login page hides Google while the code is asked
export default function EmailLogin({ next, onStep }: { next: string; onStep: (code: boolean) => void }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: "", ok: false });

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
    if (error) return { text: error.status === 429 ? t.auth.tooMany : t.auth.sendFailed, ok: false };
    setSent(true);
    onStep(true);
    return { text: t.auth.codeSent, ok: true };
  });

  const check = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const token = String(new FormData(e.currentTarget).get("code")).replace(/\D/g, "");
    void run(async () => {
      if (!token) return { text: t.auth.badCode, ok: false };
      const { error } = await supabase().auth.verifyOtp({ email, token, type: "email" });
      const s = error?.status ?? 0; // 4xx: Supabase said no to the code. 0 or 5xx: it could not answer
      if (error) return { text: s === 429 ? t.auth.tooMany : s >= 400 && s < 500 ? t.auth.badCode : t.auth.noConnection, ok: false };
      location.assign(next); // a full load, like after Google: pages fetched while logged out are dropped
      return null;
    });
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
    <form onSubmit={check} className="space-y-3">
      <p className="text-muted">{t.auth.codeTo} <b className="break-all text-text">{email}</b></p>
      <input name="code" inputMode="numeric" autoComplete="one-time-code" required autoFocus maxLength={10}
        aria-label={t.auth.code} placeholder="123456" className={`${field} text-center text-2xl tracking-[0.4em]`} />
      <Msg text={msg.text} ok={msg.ok} />
      <button disabled={busy} className={primary}>{busy ? t.auth.wait : t.auth.logIn}</button>
      <div className="flex justify-between text-sm text-link">
        <button type="button" disabled={busy} onClick={() => void send()} className="min-h-11">{t.auth.newCode}</button>
        <button type="button" disabled={busy} onClick={() => { setSent(false); onStep(false); setMsg({ text: "", ok: false }); }} className="min-h-11">{t.auth.changeEmail}</button>
      </div>
    </form>
  );
}
