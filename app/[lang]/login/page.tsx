"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AuthCard, GoogleButton, Msg, Rules, emailLogin } from "@/components/AuthCard";
import { pageOf } from "@/components/AuthShow";
import EmailLogin from "@/components/EmailLogin";
import { safeNext } from "@/lib/safeNext";
import { t } from "@/lib/i18n";

function LoginForm() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const page = pageOf(next), title = page ? t.auth.logInFor.replace("{page}", () => t.nav[page]) : t.auth.logInTitle;
  const [code, setCode] = useState(false); // the email is sent: only the code is asked now
  return (
    <AuthCard title={title} next={next}>
      {!code && (
        <>
          <p className="mb-6 text-lg text-pretty">{emailLogin ? t.auth.noPassword : t.auth.googleOnly}</p>
          {params.get("error") && <div className="mb-3"><Msg text={t.auth.googleFailed} /></div>}
          <GoogleButton next={next} />
          {emailLogin && <div className="my-4 text-center text-sm text-muted">{t.auth.or}</div>}
        </>
      )}
      {emailLogin && <EmailLogin next={next} onStep={setCode} />}
      <Rules />
    </AuthCard>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
