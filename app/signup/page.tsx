"use client";

import Link from "@/components/Link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AuthCard, GoogleButton, Msg, Rules, emailLogin, field, primary } from "@/components/AuthCard";
import { safeNext } from "@/lib/safeNext";
import { supabase } from "@/lib/supabase/client";
import { t } from "@/lib/i18n";

// 1 email -> 2 six-digit code from the email -> 3 choose a password.
// The same steps reset a forgotten password (?reset=1), since the code proves the email is yours.
function SignupForm() {
  const params = useSearchParams();
  const router = useRouter();
  const next = safeNext(params.get("next"));
  const reset = params.get("reset") === "1";
  const [step, setStep] = useState<"email" | "code" | "password">("email");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: "", ok: false });

  const run = async (fn: () => Promise<string | null>) => {
    setBusy(true);
    setMsg({ text: "", ok: false });
    const err = await fn();
    setBusy(false);
    if (err) setMsg({ text: err, ok: false });
  };

  const sendCode = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const value = String(new FormData(e.currentTarget).get("email")).trim().toLowerCase();
    return run(async () => {
      const { error } = await supabase().auth.signInWithOtp({ email: value, options: { shouldCreateUser: !reset } });
      // no account with this email: say nothing, so nobody can test which emails have one
      if (error && !(reset && error.code === "otp_disabled")) return error.status === 429 ? t.auth.tooMany : t.auth.sendFailed;
      setEmail(value);
      setStep("code");
      setMsg({ text: t.auth.codeSent, ok: true });
      return null;
    });
  };

  const checkCode = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const token = String(new FormData(e.currentTarget).get("code")).replace(/\D/g, "");
    return run(async () => {
      const { error } = await supabase().auth.verifyOtp({ email, token, type: "email" });
      if (error) return t.auth.badCode;
      setStep("password");
      return null;
    });
  };

  const setPassword = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password"));
    if (password.length < 8) return setMsg({ text: t.auth.shortPassword, ok: false });
    if (password !== String(f.get("again"))) return setMsg({ text: t.auth.mismatch, ok: false });
    return run(async () => {
      const { error } = await supabase().auth.updateUser({ password });
      if (error) return error.message.toLowerCase().includes("weak") ? t.auth.weakPassword : t.auth.saveFailed;
      router.replace(next);
      router.refresh();
      return null;
    });
  };

  if (!emailLogin) return (
    <AuthCard title={t.auth.signUpTitle} next={next}>
      <p className="mb-6 text-lg text-pretty">{t.auth.googleOnly}</p>
      <GoogleButton next={next} />
      <Rules />
    </AuthCard>
  );
  return (
    <AuthCard title={reset ? t.auth.resetTitle : t.auth.signUpTitle} next={next}>
      {step === "email" && (
        <form onSubmit={sendCode} className="space-y-3">
          <input name="email" type="email" required autoComplete="email" aria-label={t.auth.email} placeholder={t.auth.email} className={field} />
          <Msg text={msg.text} ok={msg.ok} />
          <button disabled={busy} className={primary}>{busy ? t.auth.wait : t.auth.sendCode}</button>
        </form>
      )}
      {step === "code" && (
        <form onSubmit={checkCode} className="space-y-3">
          <p className="text-sm text-muted">{t.auth.codeTo} <b className="text-text">{email}</b></p>
          <input name="code" inputMode="numeric" autoComplete="one-time-code" required maxLength={10}
            aria-label={t.auth.verify} placeholder="123456" className={`${field} text-center text-2xl tracking-[0.4em]`} />
          <Msg text={msg.text} ok={msg.ok} />
          <button disabled={busy} className={primary}>{busy ? t.auth.wait : t.auth.verify}</button>
          <button type="button" onClick={() => setStep("email")} className="w-full text-sm text-link">{t.auth.changeEmail}</button>
        </form>
      )}
      {step === "password" && (
        <form onSubmit={setPassword} className="space-y-3">
          <input name="password" type="password" required minLength={8} autoComplete="new-password" aria-label={t.auth.newPassword} placeholder={t.auth.newPassword} className={field} />
          <input name="again" type="password" required minLength={8} autoComplete="new-password" aria-label={t.auth.repeatPassword} placeholder={t.auth.repeatPassword} className={field} />
          <Msg text={msg.text} ok={msg.ok} />
          <button disabled={busy} className={primary}>{busy ? t.auth.wait : t.auth.savePassword}</button>
        </form>
      )}
      {step === "email" && !reset && (
        <>
          <div className="my-4 text-center text-xs text-muted">{t.auth.or}</div>
          <GoogleButton next={next} />
        </>
      )}
      {!reset && <Rules />}
      <p className="mt-4 text-center text-sm text-muted">
        {t.auth.haveAccount}{" "}
        <Link href={`/login?next=${encodeURIComponent(next)}`} className="inline-block py-2 font-bold text-link">{t.auth.logIn}</Link>
      </p>
    </AuthCard>
  );
}

export default function SignupPage() {
  return <Suspense><SignupForm /></Suspense>;
}
