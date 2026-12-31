import { NextResponse, type NextRequest } from "next/server";
import { LOGIN_CHANNEL, NEXT_COOKIE, POPUP_COOKIE, safeNext } from "@/lib/safeNext";
import { supabaseServer } from "@/lib/supabase/server";

// The login had its own small window: tell the page behind it and close. A window that can't close goes on by itself
const close = (ok: boolean, to: string) => new NextResponse(
  `<!doctype html><html lang="en"><meta name="color-scheme" content="dark"><title>OverZone</title><body style="background:#080a10"><script>new BroadcastChannel("${LOGIN_CHANNEL}").postMessage("${ok ? "ok" : "failed"}");setTimeout(()=>{close();setTimeout(()=>location.replace(${JSON.stringify(to).replace(/</g, "\\u003c")}),400)},50)</script>`,
  { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "Set-Cookie": `${POPUP_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax` } });

// Google sends the user back here with a one-time code, swapped for a session cookie
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const next = safeNext(req.cookies.get(NEXT_COOKIE)?.value);
  const popup = req.cookies.get(POPUP_COOKIE)?.value === "1";
  if (code) {
    const sb = await supabaseServer();
    const { error } = await sb.auth.exchangeCodeForSession(code);
    if (!error) return popup ? close(true, next) : NextResponse.redirect(new URL(next, req.url));
  }
  return popup ? close(false, "/login?error=google") : NextResponse.redirect(new URL("/login?error=google", req.url));
}
