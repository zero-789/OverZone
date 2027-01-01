"use client";

import { useEffect, useRef, useState } from "react";
import { t } from "@/lib/i18n";
import { usePref } from "@/lib/prefs";
import { useTip } from "./Keymap";
import PlayerBar from "./PlayerBar";

const YT = "https://www.youtube-nocookie.com";
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// Our own controls for the one game: the bar runs from the game's start to its end.
// Talks to YouTube through its embed messages (enablejsapi=1), so no YouTube script is loaded.
// Remount it (key) whenever the video restarts. controlsRef: what the board can ask it to do.
export type PlayerControls = Record<"toggle" | "mute" | "back10" | "fwd10" | "louder" | "quieter", () => void>;
export default function ClipPlayer({ frameRef, controlsRef, hidden, start, end, onPrev, onNext, onPlay, zoom, onZoom, onZoomReset }: {
  frameRef: React.RefObject<HTMLIFrameElement | null>;
  controlsRef: React.RefObject<PlayerControls | null>;
  hidden: boolean; // the video is out of sight: it waits, and goes on from there when it is back
  start: number; end: number; // end 0 = until the video ends
  onPrev?: () => void; onNext?: () => void; onPlay: () => void;
  zoom: number; onZoom: (factor: number) => void; onZoomReset: () => void;
}) {
  const [time, setTime] = useState(start);
  const [dur, setDur] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [ready, setReady] = useState(false);
  const [volume, setVolume] = usePref("volume", 100);
  const [muted, setMuted] = usePref("muted", false);
  const tip = useTip();
  const silent = muted || !volume;
  const dragging = useRef(false);
  // where the user just jumped to. Until YouTube is there the bar waits at that place (it still reports the old one)
  const jump = useRef<{ to: number; at: number; play: boolean; tries: number; near?: boolean } | null>(null);
  const lastSent = useRef(0);
  const hi = end > start ? end : Math.max(start + 1, dur);
  const known = end > start || dur > 0;

  const send = (func: string, args: unknown[] = []) =>
    frameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), YT);

  // handshake: keep saying "listening" until YouTube starts sending the player state
  useEffect(() => {
    let got = false;
    const hello = () =>
      frameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), YT);
    const iv = window.setInterval(() => (got ? window.clearInterval(iv) : hello()), 400);
    const on = (e: MessageEvent) => {
      if (e.origin !== YT || e.source !== frameRef.current?.contentWindow) return;
      let data: { info?: { currentTime?: number; duration?: number; playerState?: number } } | null = null;
      try { data = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch { return; }
      const info = data?.info;
      if (!info) return;
      got = true;
      setReady(true);
      if (typeof info.currentTime === "number" && !dragging.current) {
        const j = jump.current;
        if (j) j.near = Math.abs(info.currentTime - j.to) < 3;
        if (j?.near && (!j.play || info.currentTime > j.to)) jump.current = null; // it is there, and moving if it should
        if (!j || j.near) setTime(info.currentTime);
      }
      if (typeof info.duration === "number" && info.duration > 0) setDur(info.duration);
      if (info.playerState === 1 && jump.current && !jump.current.play) send("pauseVideo"); // it only had to show the picture there
      if (typeof info.playerState === "number") setPlaying(jump.current ? jump.current.play : info.playerState === 1 || info.playerState === 3);
    };
    window.addEventListener("message", on);
    return () => { window.clearInterval(iv); window.removeEventListener("message", on); };
  }, [frameRef]); // eslint-disable-line react-hooks/exhaustive-deps -- send only reads refs

  const seek = (s: number, play = playing) => {
    const v = clamp(s, start, hi);
    setTime(v);
    jump.current = { to: v, at: Date.now(), play, tries: 0 };
    send("seekTo", [v, true]);
    if (play) send("playVideo");
  };
  // YouTube sometimes stays where it was, or stands still while it says it loads, until somebody presses pause and play.
  // This does it for you: up to three times, 2 s apart
  useEffect(() => {
    const id = window.setInterval(() => {
      const j = jump.current;
      if (!j || dragging.current || Date.now() - j.at < 2000 * (j.tries + 1)) return;
      if (++j.tries > 3) { jump.current = null; return; }
      if (j.play) send("pauseVideo");
      if (!j.near) send("seekTo", [j.to, true]); // not again when it is there and only loads: that would start the loading over
      send("playVideo");
    }, 300);
    return () => window.clearInterval(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- send only reads refs
  const toggle = () => {
    if (jump.current) jump.current.play = !playing;
    setPlaying(!playing); // at once, not when YouTube answers
    if (playing) return send("pauseVideo");
    onPlay();
    if (time >= hi - 0.5) return seek(start, true);
    send("playVideo");
  };

  // YouTube keeps no sound setting for us, so the remembered one is sent once the player answers
  const loudness = (level: number, off: boolean) => {
    send("setVolume", [level]);
    send(off || !level ? "mute" : "unMute");
  };
  const setSound = (level: number, off: boolean) => {
    setVolume(level);
    setMuted(off);
    loudness(level, off);
  };
  useEffect(() => { if (ready) loudness(volume, muted); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps -- once, when the player is there
  const mute = () => (muted || !volume ? setSound(volume || 50, false) : setSound(volume, true));
  const step = (d: number) => setSound(clamp((muted ? 0 : volume) + d, 0, 100), false);

  // the board runs these from the keyboard, the mouse buttons and a click on the video
  useEffect(() => {
    controlsRef.current = hidden ? null : { toggle, mute, back10: () => seek(time - 10), fwd10: () => seek(time + 10), louder: () => step(10), quieter: () => step(-10) };
  });
  useEffect(() => () => { controlsRef.current = null; }, [controlsRef]);

  // `ready` and `playing` are here too: a video hidden while it still loads starts by itself later
  const resume = useRef(false);
  useEffect(() => { if (hidden) resume.current = playing; else if (resume.current) { resume.current = false; send("playVideo"); } }, [hidden]); // eslint-disable-line react-hooks/exhaustive-deps -- only when it is hidden or shown
  useEffect(() => { if (hidden && playing) send("pauseVideo"); }, [hidden, playing, ready]); // eslint-disable-line react-hooks/exhaustive-deps -- send is new every render

  const commit = () => {
    if (!dragging.current) return;
    dragging.current = false;
    seek(time);
  };

  if (hidden) return null;
  const slide = (v: number) => {
    const now = Date.now();
    dragging.current = true;
    setTime(v);
    if (now - lastSent.current > 200) { lastSent.current = now; send("seekTo", [v, false]); }
  };
  return (
    <PlayerBar time={time} lo={start} hi={hi} known={known} step={1} playing={playing} onToggle={toggle}
      onBack={() => seek(time - 10)} onForward={() => seek(time + 10)} onSlide={slide} onSlideEnd={commit}
      prev={{ label: tip(t.feed.prevGame, "prevGame"), go: onPrev }} next={{ label: tip(t.feed.nextGame, "nextGame"), go: onNext }}
      sound={{ volume, silent, set: (v) => setSound(v, false), mute }} zoom={zoom} onZoom={onZoom} onZoomReset={onZoomReset} />
  );
}
