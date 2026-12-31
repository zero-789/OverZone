"use client";

import { useEffect, useRef } from "react";

const YT = "https://www.youtube-nocookie.com";
type Props = { id?: string; list?: string; play?: boolean; volume: number; title: string; className?: string };

// The YouTube playlist a visitor adds, in YouTube's own player, driven by its embed messages, so no YouTube script is loaded.
// YouTube's rules: nothing over it and the mouse not blocked, at least 200 x 200, in sight when it starts, and no other sound of ours with it.
export default function YouTube({ id, list, play = true, volume, title, className }: Props) {
  const frame = useRef<HTMLIFrameElement>(null), now = useRef({ play, volume });
  const send = (func: string, args: unknown[] = []) => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), YT);
  useEffect(() => { now.current = { play, volume }; });
  useEffect(() => { send(play ? "playVideo" : "pauseVideo"); }, [play]);
  useEffect(() => { send("setVolume", [volume * 100]); }, [volume]);
  useEffect(() => {
    let ready = false;
    const hello = window.setInterval(() => { if (!ready) frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), YT); }, 300);
    const on = (e: MessageEvent) => {
      if (ready || e.origin !== YT || e.source !== frame.current?.contentWindow) return;
      ready = true; send("unMute"); send("setVolume", [now.current.volume * 100]); send(now.current.play ? "playVideo" : "pauseVideo");
    };
    window.addEventListener("message", on);
    return () => { window.clearInterval(hello); window.removeEventListener("message", on); };
  }, []);
  const q = new URLSearchParams({ autoplay: "1", playsinline: "1", rel: "0", enablejsapi: "1", ...(list ? { list } : {}) });
  return <iframe ref={frame} src={`${YT}/embed/${id ?? "videoseries"}?${q}`} title={title} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className={className} />;
}
