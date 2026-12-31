import { youtubeId } from "./tournaments";

// What the shared clock (components/useVods.ts) needs from a video. A <video> has all of it; YouTube and TikTok get it from an EmbedDeck.
// loose: it only knows its time roughly. fixed: it has only one speed
export type Deck = Pick<HTMLVideoElement, "currentTime" | "paused" | "seeking" | "readyState" | "muted" | "volume" | "playbackRate" | "pause"> & { play(): Promise<void>; loose?: boolean; fixed?: boolean };

export const YT = "https://www.youtube-nocookie.com", TIKTOK = "https://www.tiktok.com";
// shortcut: Google plays Drive files on other sites only with a (free) key, limited to our address in Google Cloud. Without it Drive links say so
const driveKey = process.env.NEXT_PUBLIC_DRIVE_KEY ?? "";
export const driveOn = !!driveKey;

// A pasted link as it is kept: "yt:<id>", "tt:<id>", "drive:<id>" or "url:<address of a video file>". Else why it can't play here:
// Twitch stops its player when anything lies on it (and forbids it), so nobody could draw there. Kick has no player for past streams.
// A short TikTok link does not say which video it is
export type NoLink = "badLink" | "noTwitch" | "noKick" | "shortTok" | "noDrive";
export function readLink(text: string): { link: string } | { no: NoLink } {
  let u: URL;
  try { u = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`); } catch { return { no: "badLink" }; }
  const at = (host: string) => u.hostname === host || u.hostname.endsWith(`.${host}`);
  if (u.protocol !== "https:" && u.protocol !== "http:") return { no: "badLink" };
  if (at("twitch.tv")) return { no: "noTwitch" };
  if (at("kick.com")) return { no: "noKick" };
  if (at("tiktok.com")) {
    const id = /\/(?:video|v1|v2|v)\/(\d{8,25})/.exec(u.pathname);
    return id ? { link: `tt:${id[1]}` } : { no: /^v[mt]\./.test(u.hostname) || u.pathname.startsWith("/t/") ? "shortTok" : "badLink" };
  }
  if (at("drive.google.com") || at("drive.usercontent.google.com")) {
    const id = /\/file\/(?:u\/\d+\/)?d\/([\w-]{20,})|[?&]id=([\w-]{20,})/.exec(u.href);
    return !id ? { no: "badLink" } : driveOn ? { link: `drive:${id[1] ?? id[2]}` } : { no: "noDrive" };
  }
  const yt = at("youtube.com") || at("youtu.be") || at("youtube-nocookie.com") ? youtubeId(u.href) : null;
  if (yt) return { link: `yt:${yt}` };
  return u.protocol === "https:" && /\.(mp4|webm|mov|m4v|mkv)$/i.test(u.pathname) ? { link: `url:${u.href}` } : { no: "badLink" };
}
export const srcOf = (link: string) => (link.startsWith("drive:") ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(link.slice(6))}?alt=media&key=${driveKey}` : link.startsWith("url:") ? link.slice(4) : link);
export const isEmbed = (src: string) => /^(yt|tt):/.test(src);
export const hasOneSpeed = (src: string) => src.startsWith("tt:");

// A player of another site through its embed messages, like ClipPlayer, but it says what a <video> would say.
// Both sites count the same way: -1 not started, 0 ended, 1 playing, 2 paused, 3 loading
type News = { state?: number; time?: number; length?: number; error?: boolean } | null;
type Order = "play" | "pause" | "seek" | "mute" | "unmute" | "volume" | "rate";
abstract class EmbedDeck implements Deck {
  loose = true; fixed = false;
  protected abstract home: string; // the address its messages come from
  protected abstract send(order: Order, value?: number): void;
  protected abstract hear(data: unknown): News;
  protected greet() {}
  private long = false;
  private state = -1; private at = 0; private when = 0; private heard = false; private wants = false; private goal: { to: number; since: number } | null = null;
  private quiet = true; private loud = 1; private rate = 1; private timer: number; private nudged = 0;
  constructor(private frame: HTMLIFrameElement, private onLength: (sec: number) => void, private onError: () => void) {
    window.addEventListener("message", this.read);
    this.timer = window.setInterval(this.check, 400);
  }
  close() { window.removeEventListener("message", this.read); window.clearInterval(this.timer); }
  protected post(m: unknown) { this.frame.contentWindow?.postMessage(m, this.home); }
  private check = () => {
    if (!this.heard) return this.greet();
    const now = performance.now();
    if (this.goal && now - this.goal.since > 5000) this.goal = null;
    // it sometimes stands still until it is told again
    if (this.wants && !this.goal && this.state !== 1 && this.state !== 0 && now - this.nudged > 2000) { this.nudged = now; this.send("play"); }
  };
  private read = (e: MessageEvent) => {
    if (e.origin !== this.home || e.source !== this.frame.contentWindow) return;
    const n = this.hear(e.data);
    if (!n) return;
    if (n.error) return this.onError();
    if (!this.heard) {
      this.heard = true;
      this.send("volume", this.loud); this.send(this.quiet ? "mute" : "unmute"); this.send("rate", this.rate);
      if (!this.wants) this.send("play"); // without sound, only to get its first picture and its length
    }
    if (n.state !== undefined) { this.at = this.now(); this.when = performance.now(); this.state = n.state; }
    if (n.time !== undefined) {
      this.at = n.time; this.when = performance.now();
      if (this.goal && Math.abs(n.time - this.goal.to) < 1 && (this.state === 1 || this.state === 2)) this.goal = null; // the picture is there
    }
    if (n.length) { this.long = true; this.onLength(n.length); }
    if (this.state === 1 && !this.wants && !this.goal && this.long) this.send("pause"); // it only had to show the picture there
  };
  private now() { return this.state === 1 ? this.at + ((performance.now() - this.when) / 1000) * this.rate : this.at; }
  get currentTime() { return this.goal ? this.goal.to : this.now(); }
  set currentTime(to: number) { this.goal = { to, since: performance.now() }; this.send("seek", to); }
  get seeking() { return !!this.goal; }
  get paused() { return !this.wants; }
  get readyState() { return !this.heard ? 0 : this.wants && this.state !== 1 ? 1 : 4; }
  play() { this.wants = true; this.nudged = performance.now(); this.send("play"); return Promise.resolve(); }
  pause() { this.wants = false; this.send("pause"); }
  get muted() { return this.quiet; }
  set muted(v: boolean) { if (v === this.quiet) return; this.quiet = v; this.send(v ? "mute" : "unmute"); }
  get volume() { return this.loud; }
  set volume(v: number) { this.loud = v; this.send("volume", v); }
  get playbackRate() { return this.rate; }
  set playbackRate(v: number) { this.at = this.now(); this.when = performance.now(); this.rate = v; this.send("rate", v); }
}

class YtDeck extends EmbedDeck {
  protected home = YT;
  protected greet() { this.post(JSON.stringify({ event: "listening", id: 1, channel: "widget" })); }
  protected send(order: Order, value = 0) {
    const [func, ...args] = ({ play: ["playVideo"], pause: ["pauseVideo"], seek: ["seekTo", value, true], mute: ["mute"], unmute: ["unMute"], volume: ["setVolume", value * 100], rate: ["setPlaybackRate", value] } as Record<Order, unknown[]>)[order];
    this.post(JSON.stringify({ event: "command", func, args }));
  }
  protected hear(data: unknown): News {
    let m: { event?: string; info?: { currentTime?: number; duration?: number; playerState?: number } } | null;
    try { m = typeof data === "string" ? JSON.parse(data) : (data as typeof m); } catch { return null; }
    if (m?.event === "onError") return { error: true };
    const i = m?.info;
    return i && typeof i === "object" ? { state: num(i.playerState), time: num(i.currentTime), length: num(i.duration) } : null;
  }
}
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

// developers.tiktok.com/doc/embed-player: no speeds, and its loudness can only be on or off
class TikTokDeck extends EmbedDeck {
  fixed = true;
  protected home = TIKTOK;
  protected send(order: Order, value?: number) {
    const type = { play: "play", pause: "pause", seek: "seekTo", mute: "mute", unmute: "unMute", volume: "", rate: "" }[order];
    if (type) this.post({ type, value, "x-tiktok-player": true });
  }
  protected hear(data: unknown): News {
    const m = data as { "x-tiktok-player"?: boolean; type?: string; value?: unknown } | null;
    if (!m || typeof m !== "object" || !m["x-tiktok-player"]) return null;
    if (m.type === "onPlayerError") return (m.value as { errorCode?: number } | null)?.errorCode === 3002 ? null : { error: true }; // 3002: it did not start by itself, we ask again
    if (m.type === "onStateChange") return { state: num(m.value) };
    const v = m.value as { currentTime?: number; duration?: number } | null;
    if (m.type === "onCurrentTime") return { time: num(v?.currentTime), length: num(v?.duration) };
    return m.type === "onPlayerReady" ? {} : null;
  }
}

export const embedSrc = (src: string) => (src.startsWith("yt:")
  ? `${YT}/embed/${src.slice(3)}?autoplay=1&mute=1&rel=0&playsinline=1&controls=0&disablekb=1&iv_load_policy=3&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`
  : `${TIKTOK}/player/v1/${src.slice(3)}?controls=0&rel=0&music_info=0&description=0&native_context_menu=0`);
export const embedDeck = (src: string, ...rest: ConstructorParameters<typeof YtDeck>) => (src.startsWith("yt:") ? new YtDeck(...rest) : new TikTokDeck(...rest));
