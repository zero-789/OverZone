import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/safeNext";

// Pages that need an account. Everything else (home, login, signup, motivation) is public.
const PROTECTED = ["/maps", "/feed", "/saved", "/start", "/stats"];
// The admin page's real folder. It is never reachable by this name, only through ADMIN_PATH.
const ADMIN_ROUTE = "/sys-panel";

const notFound = () => new NextResponse("Not found", { status: 404 });

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  // Supabase sends Google logins to the home page when the callback address is not on its list: finish the login anyway
  if (pathname === "/" && req.nextUrl.searchParams.has("code")) return NextResponse.redirect(new URL(`/auth/callback${search}`, req.url));
  let res = NextResponse.next({ request: req });

  const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions: { secure: req.nextUrl.protocol === "https:" },
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list, headers) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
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
    const rewrite = withCookies(NextResponse.rewrite(new URL(ADMIN_ROUTE, req.url)));
    rewrite.headers.set("X-Robots-Tag", "noindex, nofollow");
    return rewrite;
  }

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
  matcher: ["/((?!_next/static|_next/image|tiles/|music/|ocr/|cutout/|favicon.ico|.*\\.(?:png|jpg|jpeg|webp|svg|ico|json|txt)$).*)"],
};