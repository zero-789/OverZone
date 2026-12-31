import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePref } from "@/lib/prefs";
import type { Deck } from "@/lib/tape";
import { follow, inTape, spanOf } from "@/lib/vod";

const TICK = 100; // ms
const PATIENCE = 6000; // ms: a slow video no longer holds up the others
export const speeds = [0.25, 0.5, 1, 1.5, 2];

type Slot = { off: number; on: boolean }; // on = its picture is on the screen (a phone plays only the big one)

// One clock for up to four videos. The one you hear leads, the others follow it without sound.
// A player can also be paused alone (held): the picture stands while the others go on. Playing it again brings it back to the others.
// After a jump all of them wait until every picture is there, then they start together.
const nobody = [false, false, false, false];

// oneSpeed: one of them can only play at normal speed
export function useVods(slots: Slot[], who: number, oneSpeed: boolean) {
  const els = useRef<(Deck | null)[]>([]);
  const asked = useRef<number[]>([]); // the time each video was last sent to: a browser may round what it reports
  const jumped = useRef<number[]>([]);
  const clock = useRef({ t: 0, readers: new Set<() => void>() });
  const primed = useRef<Deck[]>([]);
  const goal = useRef<{ since: number } | null>(null); // a jump: everybody goes to the clock first
  const [durs, setDurs] = useState<number[]>([0, 0, 0, 0]);
  const [playing, setPlaying] = useState(false);
  const [held, setHeld] = useState(nobody);
  const [wish, setSpeed] = usePref("vodSpeed", 1);
  const speed = oneSpeed ? 1 : wish;
  const [volume, setVolume] = usePref("volume", 100);
  const [muted, setMuted] = usePref("muted", false);
  const span = useMemo(() => spanOf(slots.map((s, i) => ({ off: s.off, dur: durs[i] }))), [slots, durs]);
  const silent = muted || !volume;
  const now = useRef({ slots, who, durs, playing, held, speed, volume, silent, span });
  useEffect(() => { now.current = { slots, who, durs, playing, held, speed, volume, silent, span }; });

  const setT = (t: number) => {
    const c = clock.current;
    if (Math.abs(c.t - t) < 0.001) return;
    c.t = t;
    c.readers.forEach((fn) => fn());
  };
  useEffect(() => {
    let last = performance.now();
    const send = (i: number, el: Deck, at: number) => { asked.current[i] = at; jumped.current[i] = performance.now(); el.currentTime = at; };
    const id = window.setInterval(() => {
      const n = now.current, time = performance.now(), step = (time - last) / 1000;
      last = time;
      const all = els.current.map((el, i) => ({ el, i, off: n.slots[i]?.off ?? 0, dur: n.durs[i], on: !!n.slots[i]?.on, held: n.held[i] })).filter((v): v is typeof v & { el: Deck } => !!v.el && v.dur > 0);
      if (!all.length) return;
      const c = clock.current;
      const at = (v: (typeof all)[number]) => c.t + v.off;
      const here = () => all.filter((v) => v.on && !v.held && inTape(at(v), v.dur));
      if (goal.current && (here().every((v) => !v.el.seeking && v.el.readyState >= 2 && Math.abs((asked.current[v.i] ?? -1) - at(v)) < 0.02) || time - goal.current.since > PATIENCE)) goal.current = null;
      const run = n.playing && !goal.current;
      let lead = -1;
      if (run) {
        const able = here(), first = [...able].sort((a, b) => +(b.i === n.who) - +(a.i === n.who)).find((v) => !v.el.paused && !v.el.seeking && v.el.readyState >= 2);
        if (first) { lead = first.i; setT(first.el.currentTime - first.off); }
        else if (!able.length) setT(c.t + step * n.speed); // a gap between two recordings
        if (c.t >= n.span.hi - 0.06) { setT(n.span.hi); setPlaying(false); }
      }
      for (const v of all) {
        const { el, i } = v, target = at(v), inside = inTape(target, v.dur);
        el.muted = n.silent || i !== n.who;
        if (el.volume !== n.volume / 100) el.volume = n.volume / 100;
        if (!v.on || v.held) { if (!el.paused) el.pause(); continue; }
        if (!run || !inside) {
          if (!el.paused) el.pause();
          const to = Math.max(0, Math.min(v.dur - 0.05, target)); // before and after it the first or last picture stands
          if (asked.current[i] === -1 && Math.abs(el.currentTime - to) < (el.loose ? 0.15 : 0.02)) asked.current[i] = to;
          if (!el.seeking && Math.abs((asked.current[i] ?? -1) - to) > 0.01) send(i, el, to);
          continue;
        }
        if (el.paused) {
          const early = el.currentTime - target;
          if (el.fixed && early > 0.05 && early < 1.5) continue; // it waits for the others
          if (!el.seeking && Math.abs(el.currentTime - target) > 0.15) send(i, el, target);
          el.playbackRate = n.speed;
          el.play().catch((e: Error) => { if (e.name === "NotAllowedError") setPlaying(false); });
        } else if (i === lead) { if (el.playbackRate !== n.speed) el.playbackRate = n.speed; }
        else if (!el.seeking && el.readyState >= 2) {
          const f = follow(target - el.currentTime, n.speed, el.loose ? { now: el.playbackRate, fixed: el.fixed } : undefined);
          if (!f.jump) { if (f.wait) el.pause(); else if (Math.abs(el.playbackRate - f.rate) > 0.01) el.playbackRate = f.rate; }
          else if (time - (jumped.current[i] ?? 0) > (el.loose ? 4000 : 1500)) send(i, el, target + (el.fixed ? 0.3 : 0)); // it loses some time on the way
        }
        asked.current[i] = -1; // it moved on by itself
      }
    }, TICK);
    return () => window.clearInterval(id);
  }, []);

  const seek = useCallback((t: number) => {
    const { lo, hi } = now.current.span;
    setT(Math.max(lo, Math.min(hi, t)));
    goal.current = { since: performance.now() };
    setHeld(nobody); // a jump is for everybody
  }, []);
  const start = () => {
    if (clock.current.t >= span.hi - 0.1) seek(span.lo); else seek(clock.current.t);
    // an iPhone lets a video start by itself only after a tap started it once
    els.current.forEach((el, i) => { if (el && el !== primed.current[i]) { primed.current[i] = el; void el.play().catch(() => {}); } });
    setPlaying(true);
  };
  const toggle = () => { if (playing) setPlaying(false); else start(); };
  const runs = (i: number) => playing && !held[i];
  const toggleOne = (i: number) => {
    if (!playing) { start(); setHeld(held.map((_, n) => n !== i)); }
    else {
      setHeld(held.map((h, n) => (n === i ? !h : h)));
      if (!held[i] && !slots.some((x, n) => n !== i && x.on && !held[n])) setPlaying(false); // it was the last one
    }
  };
  const setSound = (level: number) => { const v = Math.max(0, Math.min(100, level)); setVolume(v); setMuted(false); };
  return {
    clock, durs, span, playing, seek, toggle, runs, toggleOne, release: () => setHeld(nobody),
    timeOf: (i: number) => (held[i] && els.current[i] ? els.current[i].currentTime - slots[i].off : clock.current.t), // what its picture shows
    pause: () => setPlaying(false),
    speed, oneSpeed, setSpeed, faster: (d: 1 | -1) => setSpeed(speeds[Math.max(0, Math.min(speeds.length - 1, speeds.indexOf(speed) + d))]),
    volume, silent, setSound, louder: (d: number) => setSound((muted ? 0 : volume) + d), mute: () => (silent ? setSound(volume || 50) : setMuted(true)),
    // one video came, went or got its length
    hold: useCallback((i: number, el: Deck | null) => { els.current[i] = el; asked.current[i] = -1; }, []),
    known: (i: number, dur: number) => setDurs((l) => (l[i] === dur ? l : l.map((v, n) => (n === i ? dur : v)))),
  };
}
export type Vods = ReturnType<typeof useVods>;
