import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isLang, LANG_COOKIE } from "@/lib/langs";
import { safeNext } from "@/lib/safeNext";

// Pages that need an account. Everything else (home, login, signup, motivation) is public.
const PROTECTED = ["/maps", "/feed", "/saved", "/start", "/stats"];
// The admin page's real folder. It is never reachable by this name, only through ADMIN_PATH.
const ADMIN_ROUTE = "/sys-panel";

// The first part of every page in app/[lang]. Anything else gets our "not found" page. A new page goes in here too
const PAGES = ["", "feed", "login", "maps", "motivation", "plan", "privacy", "saved", "start", "stats", "terms"];

const notFound = () => new NextResponse("Not found", { status: 404 });

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  // Supabase sends Google logins to the home page when the callback address is not on its list: finish the login anyway
  if (pathname === "/" && req.nextUrl.searchParams.has("code")) return NextResponse.redirect(new URL(`/auth/callback${search}`, req.url));
  // the real pages are /<language>/..., made in advance. Visitors never see that part, and it is no way around the checks below
  const [, first] = pathname.split("/"), picked = req.cookies.get(LANG_COOKIE)?.value, lang = isLang(picked) ? picked : "en";
  if (isLang(first)) return NextResponse.redirect(new URL(`/${pathname.slice(first.length + 1).replace(/^[\\/]+/, "")}${search}`, req.url));
  // the language button asks for a page with ?lang=ar: remember it and go on without it. A link can carry it too
  const wanted = req.nextUrl.searchParams.get("lang") ?? undefined;
  if (isLang(wanted)) {
    const to = req.nextUrl.clone();
    to.searchParams.delete("lang");
    const res = NextResponse.redirect(to);
    res.cookies.set(LANG_COOKIE, wanted, { path: "/", maxAge: 31536000, sameSite: "lax", secure: to.protocol === "https:" });
    return res;
  }
  const inLang = (path: string, status = 200) => NextResponse.rewrite(new URL(`/${lang}${path === "/" ? "" : path}${search}`, req.url), { request: req, status });
  const go = () => (/^\/(auth|_vercel)\//.test(pathname) ? NextResponse.next({ request: req }) : inLang(pathname, PAGES.includes(first) ? 200 : 404));
  let res = go();

  const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions: { secure: req.nextUrl.protocol === "https:" },
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = go();
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        // an answer with a login in it must never be kept by a cache and given to somebody else
        Object.entries(headers).forEach(([k, v]) => res.headers.set(k, v));
      },
    },
  });
  // checks the session with Supabase (and refreshes it), so a forged cookie is not trusted
  const { data: { user } } = await sb.auth.getUser();

  if (pathname === ADMIN_ROUTE || pathname.startsWith(`${ADMIN_ROUTE}/`)) return notFound();

  // a refreshed session must reach the browser on every kind of answer, or the user is logged out later
  const withCookies = (to: NextResponse) => { res.cookies.getAll().forEach((c) => to.cookies.set(c)); if (res.headers.has("cache-control")) to.headers.set("Cache-Control", res.headers.get("cache-control")!); return to; };
  const adminPath = process.env.ADMIN_PATH;
  if (adminPath && adminPath.length >= 16 && pathname === `/${adminPath}`) {
    // logged out visitors get the same "not found" as a wrong guess: the path is never confirmed
    if (!user) return notFound();
    const rewrite = withCookies(inLang(ADMIN_ROUTE));
    rewrite.headers.set("X-Robots-Tag", "noindex, nofollow");
    return rewrite;
  }

  // PREVIEW ONLY, drop this commit before main: the VOD page opens without login on a Vercel preview, where Google login has no address
  if (process.env.VERCEL_ENV === "preview" && pathname === "/feed/vod") return res;

  if (!user && PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname + search);
    return withCookies(NextResponse.redirect(url));
  }
  if (user && pathname === "/login") return withCookies(NextResponse.redirect(new URL(safeNext(req.nextUrl.searchParams.get("next")), req.url)));
  return res;
}

export const config = {
  // skip static files and images so the session check only runs for pages
  matcher: ["/((?!_next/static|_next/image|tiles/|music/|ocr/|i18n/|cutout/|favicon.ico|drive-sw.js|.*\\.(?:png|jpg|jpeg|webp|svg|ico|json|txt)$).*)"],
};