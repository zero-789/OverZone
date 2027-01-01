// A video from someone's own Google Drive, for VOD review. Google shows them their files, and we may open only the ones they pick
// (scope drive.file). A <video> can't send the permission along, so public/drive-sw.js stands between it and Google and asks this page for it.
// The permission lasts an hour and is never kept: after a reload one click brings it back.

// Made by mohammed in Google Cloud, in the project of the Google login. Both are public by design: they only work on our own addresses
export const DRIVE_KEY = process.env.NEXT_PUBLIC_DRIVE_KEY ?? "AIzaSyCQf2a-STyMrp8ApuPgYf2TmrPQe0dRJRc";
const CLIENT = process.env.NEXT_PUBLIC_GOOGLE_CLIENT ?? "640991195891-10uhpe42uf8dmrtqvd6dpi7pbon4cp3n.apps.googleusercontent.com";
export const mineOn = !!DRIVE_KEY && !!CLIENT;

const SCOPE = "https://www.googleapis.com/auth/drive.file", API = "https://www.googleapis.com/drive/v3/files/";
type Answer = { access_token?: string; expires_in?: string | number; error?: string };
type Google = {
  accounts: { oauth2: { initTokenClient(o: object): { requestAccessToken(): void }; hasGrantedAllScopes(a: Answer, scope: string): boolean } };
};
const win = () => window as unknown as { google: Google };

const scripts = new Map<string, Promise<void>>();
const script = (src: string) => {
  const one = scripts.get(src) ?? new Promise<void>((ok, no) => {
    const el = document.createElement("script");
    el.src = src; el.async = true; el.onload = () => ok();
    el.onerror = () => { scripts.delete(src); el.remove(); no(new Error("google")); };
    document.head.append(el);
  });
  scripts.set(src, one);
  return one;
};
// before the click: a browser opens Google's window only right after it
export const warm = () => script("https://accounts.google.com/gsi/client");

// ---------- the permission
let token = "", until = 0;
const readers = new Set<() => void>();
const set = (value: string, sec = 0) => { token = value; until = Date.now() + sec * 1000; readers.forEach((fn) => fn()); };
export const watchDrive = (fn: () => void) => { readers.add(fn); return () => { readers.delete(fn); }; };
export const driveReady = () => !!token;

// email: the account they use here, so Google does not ask which one
export async function connect(email?: string) {
  await warm();
  const got = await new Promise<Answer>((ok, no) => win().google.accounts.oauth2.initTokenClient({
    client_id: CLIENT, scope: SCOPE, login_hint: email, prompt: "", callback: ok, error_callback: (e: { type?: string }) => no(new Error(e.type ?? "google")),
  }).requestAccessToken());
  if (!got.access_token || !win().google.accounts.oauth2.hasGrantedAllScopes(got, SCOPE)) throw new Error(got.error ?? "denied");
  await helper();
  set(got.access_token, Number(got.expires_in ?? 3600) - 60);
}

// Their Drive in Google's own window, up to four videos. Not in a frame on our page: many browsers hide the Google login from a frame,
// and then it only says "Sign in" and can't be closed. Google ends on public/drive-pick.html, which sends the answer here.
// Nobody tells us when the window is just closed, so this may never answer: don't make anything wait for it
let waiting: BroadcastChannel | undefined;
export async function choose(email?: string): Promise<string[]> {
  const state = crypto.randomUUID(), w = Math.min(1000, screen.availWidth), h = Math.min(760, screen.availHeight);
  const ask = new URLSearchParams({
    client_id: CLIENT, scope: SCOPE, redirect_uri: `${location.origin}/drive-pick.html`, response_type: "token", prompt: "consent", state, login_hint: email ?? "",
    trigger_onepick: "true", allow_multiple: "true", mimetypes: "video/mp4,video/webm,video/quicktime,video/x-matroska,video/x-m4v",
  });
  if (!window.open(`https://accounts.google.com/o/oauth2/v2/auth?${ask}`, "drive-pick", `popup,width=${w},height=${h},left=${(screen.availWidth - w) / 2},top=${(screen.availHeight - h) / 2}`)) throw new Error("blocked");
  waiting?.close();
  const here = (waiting = new BroadcastChannel("drive-pick"));
  const got = await new Promise<URLSearchParams>((ok) => { here.onmessage = (e) => { const p = new URLSearchParams(String(e.data)); if (p.get("state") === state) ok(p); }; });
  here.close();
  if (got.get("error")) throw new Error(got.get("error")!);
  const ids = (got.get("picked_file_ids") ?? "").split(",").filter((id) => /^[\w-]{10,}$/.test(id));
  const pass = got.get("access_token") ?? got.get("code"); // Google's guide: "code" holds the access token when that was asked for
  if (ids.length && pass) { await helper(); set(pass, Number(got.get("expires_in") ?? 3600) - 60); }
  return ids;
}

// ---------- the helper between <video> and Google
const sizes = new Map<string, number>();
async function sizeOf(id: string) {
  const r = await fetch(`${API}${encodeURIComponent(id)}?fields=size&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${token}` } });
  if (r.status === 401) set(""); // taken back: the page offers to connect again
  if (!r.ok) throw new Error(String(r.status));
  const size = Number(((await r.json()) as { size?: string }).size);
  if (size) sizes.set(id, size);
  return size;
}
let listening = false;
async function helper() {
  const sw = navigator.serviceWorker;
  if (!listening) {
    listening = true;
    sw.addEventListener("message", (e: MessageEvent<{ drive?: string; gone?: boolean }>) => {
      if (e.data?.gone) return set("");
      const id = e.data?.drive, port = e.ports[0];
      if (!id || !port) return;
      if (!token || Date.now() > until) { set(""); return port.postMessage(null); }
      void (async () => port.postMessage({ token, size: sizes.get(id) ?? (await sizeOf(id)) }))().catch(() => port.postMessage(null));
    });
    sw.startMessages();
  }
  await sw.register("/drive-sw.js");
  const reg = await sw.ready;
  if (sw.controller) return;
  // a page that was open before the helper came, or a hard reload
  await new Promise<void>((ok) => { sw.addEventListener("controllerchange", () => ok(), { once: true }); reg.active?.postMessage("claim"); setTimeout(ok, 3000); });
}
