"use client";

import Link from "@/components/Link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AuthCard, GoogleButton, Msg, Rules, emailLogin, field, primary } from "@/components/AuthCard";
import { pageOf } from "@/components/AuthShow";
import { safeNext } from "@/lib/safeNext";
import { supabase } from "@/lib/supabase/client";
import { t } from "@/lib/i18n";

function LoginForm() {
  const params = useSearchParams();
  const router = useRouter();
  const next = safeNext(params.get("next"));
  const page = pageOf(next), title = page ? t.auth.logInFor.replace("{page}", t.nav[page]) : t.auth.logInTitle;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(params.get("error") ? t.auth.googleFailed : "");

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setErr("");
    const { error } = await supabase().auth.signInWithPassword({
      email: String(f.get("email")).trim(),
      password: String(f.get("password")),
    });
    setBusy(false);
    if (error) return setErr(t.auth.wrongLogin); // same text for any failure: never says which part was wrong
    router.replace(next);
    router.refresh();
  };

  if (!emailLogin) return (
    <AuthCard title={title} next={next}>
      <p className="mb-6 text-lg text-pretty">{t.auth.googleOnly}</p>
      {err && <div className="mb-3"><Msg text={err} /></div>}
      <GoogleButton next={next} />
      <Rules />
    </AuthCard>
  );
  return (
    <AuthCard title={title} next={next}>
      <form onSubmit={submit} className="space-y-3">
        <input name="email" type="email" required autoComplete="email" aria-label={t.auth.email} placeholder={t.auth.email} className={field} />
        <input name="password" type="password" required autoComplete="current-password" aria-label={t.auth.password} placeholder={t.auth.password} className={field} />
        <Msg text={err} />
        <button disabled={busy} className={primary}>{busy ? t.auth.wait : t.auth.logIn}</button>
      </form>
      <div className="my-4 text-center text-xs text-muted">{t.auth.or}</div>
      <GoogleButton next={next} />
      <p className="mt-4 text-center text-sm text-muted">
        {t.auth.noAccount}{" "}
        <Link href={`/signup?next=${encodeURIComponent(next)}`} className="inline-block py-2 font-bold text-link">{t.auth.signUp}</Link>
        {" · "}
        <Link href={`/signup?next=${encodeURIComponent(next)}&reset=1`} className="inline-block py-2 font-bold text-link">{t.auth.forgot}</Link>
      </p>
    </AuthCard>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
