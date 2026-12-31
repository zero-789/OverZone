import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { getT } from "@/lib/getT";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// Reached only through ADMIN_PATH (see proxy.ts). The role is checked here, on the server, every time:
// knowing the path is not enough.
export default async function AdminPage() {
  const t = await getT();
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) notFound();
  const { data: profile } = await sb.from("profiles").select("role").eq("id", user.id).single();
  if (profile?.role !== "admin") notFound();

  return (
    <section className="mx-auto max-w-2xl p-6">
      <h1 className="text-2xl font-bold">{t.admin.title}</h1>
      <p className="mt-2 text-muted">{t.admin.signedInAs} {user.email}</p>
      {/* placeholder: admin tools go here once you decide what they do */}
      <p className="mt-6 rounded-lg border border-line bg-panel p-4 text-sm text-muted">{t.admin.empty}</p>
    </section>
  );
}
