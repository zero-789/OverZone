"use client";

import { useEffect, useRef } from "react";

const YT = "https://www.youtube-nocookie.com";
type Props = { clip?: boolean; id?: string; list?: string; from?: number; to?: number; play?: boolean; volume: number; title: string; onReady?: () => void; onPlay?: () => void; onPause?: () => void; onEnd?: () => void; onError?: () => void; className?: string };

// YouTube's own player, driven by its embed messages, so no YouTube script is loaded.
// clip = one moment of a video: it waits, ready and silent, until play, and YouTube's own settings leave the bar and the keys away.
// YouTube's rules: nothing over it and the mouse not blocked, at least 200 x 200, in sight when it starts, and no other sound of ours with it.
export default function YouTube({ clip, id, list, from = 0, to, play = true, volume, title, onReady, onPlay, onPause, onEnd, onError, className }: Props) {
  const frame = useRef<HTMLIFrameElement>(null), now = useRef({ play, volume, to, onReady, onPlay, onPause, onEnd, onError }), done = useRef(false), ran = useRef(false);
  const send = (func: string, args: unknown[] = []) => frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), YT);
  useEffect(() => { now.current = { play, volume, to, onReady, onPlay, onPause, onEnd, onError }; });
  useEffect(() => {
    if (!clip || !play) { send(play ? "playVideo" : "pauseVideo"); return; }
    const go = window.setTimeout(() => send("playVideo"), 250); // it has faded in by then
    const late = window.setTimeout(() => { if (!ran.current) now.current.onError?.(); }, 7000); // the browser or the line says no: the page goes on
    return () => { window.clearTimeout(go); window.clearTimeout(late); };
  }, [clip, play]);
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
      if (!ready) { ready = true; send("unMute"); send("setVolume", [now.current.volume * 100]); send(now.current.play ? "playVideo" : "pauseVideo"); now.current.onReady?.(); }
      if (i.playerState === 1) { ran.current = true; now.current.onPlay?.(); }
      if (i.playerState === 2 && ran.current && now.current.play && !done.current) now.current.onPause?.(); // paused by a click on the video
      if (i.playerState === 0 || (now.current.to && i.currentTime && i.currentTime >= now.current.to)) end();
    };
    window.addEventListener("message", on);
    return () => { window.clearInterval(hello); window.removeEventListener("message", on); };
  }, []);
  const q = new URLSearchParams({ ...(clip ? { controls: "0", disablekb: "1", fs: "0", iv_load_policy: "3" } : { autoplay: "1" }), playsinline: "1", rel: "0", enablejsapi: "1", ...(from ? { start: String(Math.floor(from)) } : {}), ...(clip && to ? { end: String(Math.ceil(to) + 1) } : {}), ...(list ? { list } : {}) });
  return <iframe ref={frame} src={`${YT}/embed/${id ?? "videoseries"}?${q}`} title={title} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className={className} />;
}
