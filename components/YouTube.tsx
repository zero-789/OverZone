"use client";

import { useEffect, useRef } from "react";

const YT = "https://www.youtube-nocookie.com";
type Props = { id?: string; list?: string; from?: number; to?: number; play?: boolean; volume: number; title: string; onEnd?: () => void; onError?: () => void; className?: string };

// YouTube's own player, driven by its embed messages, so no YouTube script is loaded. It appears only after a tap.
// YouTube's rules: nothing over it, at least 200 x 200, in sight while it plays, and no other sound of ours with it.
export default function YouTube({ id, list, from = 0, to, play = true, volume, title, onEnd, onError, className }: Props) {
  const frame = useRef<HTMLIFrameElement>(null), now = useRef({ play, volume, to, onEnd, onError }), done = useRef(false);
  const send = (func: string, args: unknown[] = []) => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), YT);
  useEffect(() => { now.current = { play, volume, to, onEnd, onError }; });
  useEffect(() => { send(play ? "playVideo" : "pauseVideo"); }, [play]);
  useEffect(() => { send("setVolume", [volume * 100]); }, [volume]);
  useEffect(() => {
    let ready = false;
    const hello = window.setInterval(() => { if (!ready) frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), YT); }, 300);
    const end = () => { if (done.current || !now.current.onEnd) return; done.current = true; send("pauseVideo"); now.current.onEnd(); };
    const on = (e: MessageEvent) => {
      if (e.origin !== YT || e.source !== frame.current?.contentWindow) return;
      let d: { event?: string; info?: { currentTime?: number; playerState?: number } } | null;
      try { d = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
      if (d?.event === "onError") return now.current.onError?.();
      const i = d?.info;
      if (!i || typeof i !== "object") return;
      if (!ready) { ready = true; send("unMute"); send("setVolume", [now.current.volume * 100]); if (!now.current.play) send("pauseVideo"); }
      if (i.playerState === 0 || (now.current.to && i.currentTime && i.currentTime >= now.current.to)) end();
    };
    window.addEventListener("message", on);
    return () => { window.clearInterval(hello); window.removeEventListener("message", on); };
  }, []);
  const q = new URLSearchParams({ autoplay: "1", playsinline: "1", rel: "0", enablejsapi: "1", ...(from ? { start: String(Math.floor(from)) } : {}), ...(list ? { list } : {}) });
  return <iframe ref={frame} src={`${YT}/embed/${id ?? "videoseries"}?${q}`} title={title} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className={className} />;
}
