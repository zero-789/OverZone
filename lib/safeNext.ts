// Only same-site paths, so ?next= can't send people to another website
export function safeNext(next: string | null | undefined, fallback = "/start") {
  // read it the way a browser does: it drops tabs and line breaks, so "/<tab>/other.site" would leave this site
  const url = next?.startsWith("/") && URL.canParse(next, "http://x") ? new URL(next, "http://x") : null;
  return url?.host === "x" && !url.pathname.startsWith("//") ? url.pathname + url.search + url.hash : fallback;
}
// where to go after a Google login. In a cookie, because Supabase refuses a callback address with extra text on it
export const NEXT_COOKIE = "oz-next";
export const POPUP_COOKIE = "oz-popup"; // the login runs in its own small window
export const LOGIN_CHANNEL = "oz-login"; // how that window tells the page behind it
