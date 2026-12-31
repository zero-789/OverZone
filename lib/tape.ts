import { youtubeId } from "./tournaments";

// What the shared clock (components/useVods.ts) needs from a video. A <video> has all of it; YouTube gets it from YtDeck
export type Deck = Pick<HTMLVideoElement, "currentTime" | "paused" | "seeking" | "readyState" | "muted" | "volume" | "playbackRate" | "pause"> & { play(): Promise<void>; loose?: boolean }; // loose: it only knows its time roughly

export const YT = "https://www.youtube-nocookie.com";
// shortcut: Google plays Drive files on other sites only with a (free) key, limited to our address in Google Cloud. Without it Drive links say so
const driveKey = process.env.NEXT_PUBLIC_DRIVE_KEY ?? "";
export const driveOn = !!driveKey;

// A pasted link as it is kept: "yt:<id>" or "drive:<id>"
export function linkOf(text: string) {
  if (/(^|\/\/|\.)drive(\.usercontent)?\.google\.com\//.test(text)) {
    const id = /\/file\/(?:u\/\d+\/)?d\/([\w-]{20,})|[?&]id=([\w-]{20,})/.exec(text);
    return id ? `drive:${id[1] ?? id[2]}` : null;
  }
  const yt = /youtu\.?be/.test(text) ? youtubeId(text) : null;
  return yt && `yt:${yt}`;
}
export const srcOf = (link: string) => (link.startsWith("yt:") ? link : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(link.slice(6))}?alt=media&key=${driveKey}`);

// A YouTube player through its embed messages, like ClipPlayer, but it says what a <video> would say
export class YtDeck implements Deck {
  loose = true;
  private state = -1; private at = 0; private when = 0; private heard = false; private wants = false; private goal: { to: number; since: number } | null = null;
  private quiet = true; private loud = 1; private rate = 1; private timer: number; private nudged = 0;
  constructor(private frame: HTMLIFrameElement, private onLength: (sec: number) => void, private onError: () => void) {
    window.addEventListener("message", this.read);
    this.timer = window.setInterval(this.check, 400);
  }
  close() { window.removeEventListener("message", this.read); window.clearInterval(this.timer); }
  private post(m: object) { this.frame.contentWindow?.postMessage(JSON.stringify(m), YT); }
  private send(func: string, args: unknown[] = []) { this.post({ event: "command", func, args }); }
  private check = () => {
    if (!this.heard) return this.post({ event: "listening", id: 1, channel: "widget" });
    const now = performance.now();
    if (this.goal && now - this.goal.since > 5000) this.goal = null;
    // it sometimes stands still until it is told again
    if (this.wants && !this.goal && this.state !== 1 && this.state !== 0 && now - this.nudged > 2000) { this.nudged = now; this.send("playVideo"); }
  };
  private read = (e: MessageEvent) => {
    if (e.origin !== YT || e.source !== this.frame.contentWindow) return;
    let m: { event?: string; info?: { currentTime?: number; duration?: number; playerState?: number } } | null;
    try { m = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
    if (m?.event === "onError") return this.onError();
    const i = m?.info;
    if (!i || typeof i !== "object") return;
    if (!this.heard) { this.heard = true; this.send("setVolume", [this.loud * 100]); this.send(this.quiet ? "mute" : "unMute"); this.send("setPlaybackRate", [this.rate]); }
    if (typeof i.playerState === "number") { this.at = this.now(); this.when = performance.now(); this.state = i.playerState; }
    if (typeof i.currentTime === "number") {
      this.at = i.currentTime; this.when = performance.now();
      if (this.goal && Math.abs(i.currentTime - this.goal.to) < 1 && (this.state === 1 || this.state === 2)) this.goal = null; // the picture is there
    }
    if (typeof i.duration === "number" && i.duration > 0) this.onLength(i.duration);
    if (this.state === 1 && !this.wants && !this.goal) this.send("pauseVideo"); // it only had to show the picture there
  };
  private now() { return this.state === 1 ? this.at + ((performance.now() - this.when) / 1000) * this.rate : this.at; }
  get currentTime() { return this.goal ? this.goal.to : this.now(); }
  set currentTime(to: number) { this.goal = { to, since: performance.now() }; this.send("seekTo", [to, true]); }
  get seeking() { return !!this.goal; }
  get paused() { return !this.wants; }
  get readyState() { return !this.heard ? 0 : this.wants && this.state !== 1 ? 1 : 4; }
  play() { this.wants = true; this.nudged = performance.now(); this.send("playVideo"); return Promise.resolve(); }
  pause() { this.wants = false; this.send("pauseVideo"); }
  get muted() { return this.quiet; }
  set muted(v: boolean) { if (v === this.quiet) return; this.quiet = v; this.send(v ? "mute" : "unMute"); }
  get volume() { return this.loud; }
  set volume(v: number) { this.loud = v; this.send("setVolume", [v * 100]); }
  get playbackRate() { return this.rate; }
  set playbackRate(v: number) { this.at = this.now(); this.when = performance.now(); this.rate = v; this.send("setPlaybackRate", [v]); }
}
