"use client";

import { useEffect, useRef } from "react";
import { hear } from "@/lib/mix";
import { BARS, flight, type Light } from "@/lib/flight";

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
type Props = { pic: string; color: string; deep: string; day: number; still: boolean }; // day: 0 = deep night, 1 = the sun is up
// Listens to the music and flies: the picture itself is drawn in lib/flight.ts
export default function Arena({ pic, color, deep, day, still }: Props) {
  const ref = useRef<HTMLCanvasElement>(null), now = useRef({ color, deep, day }), view = useRef<ReturnType<typeof flight>>(null), tap = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => { now.current = { color, deep, day }; }, [color, deep, day]);
  useEffect(() => {
    const cv = ref.current!, V = view.current = flight(cv), bin = new Uint8Array(256);
    if (!V) return;
    const l: Light = { c: rgb(now.current.color), b: rgb(now.current.deep), day: now.current.day, bars: new Float32Array(BARS), kick: 0, ring: 1, all: 0, time: 20, tap: [0, 2], tapAge: 9 };
    let raf = 0, last = 0, floor = 0.4, slow = 0, since = 9, wake = 0;
    const watch = new ResizeObserver(() => V.size()); watch.observe(cv); V.size();
    const draw = (ts: number) => {
      raf = requestAnimationFrame(draw);
      if (still && ts - wake < 500) return;
      wake = ts;
      const dt = Math.min(0.05, (ts - last) / 1000), on = !still && hear(bin), e = still ? 1 : 1 - Math.exp(-dt * 2.2), c = rgb(now.current.color), d = rgb(now.current.deep); last = ts;
      l.c = l.c.map((v, i) => v + (c[i] - v) * e); l.b = l.b.map((v, i) => v + (d[i] - v) * e); l.day += (now.current.day - l.day) * e * 0.6;
      if (still) { l.bars.fill(0.35); return V.draw(l, 1); }
      l.time += dt; l.tapAge += dt; since += dt;
      if (tap.current) { const r = cv.getBoundingClientRect(); l.tap = V.ground(((tap.current.x - r.left) / r.width) * 2 - 1, 1 - ((tap.current.y - r.top) / r.height) * 2); l.tapAge = 0; tap.current = null; }
      // the bass drum: the lowest tones, measured against how loud they have been lately, so a quiet song hits too
      const low = on ? (bin[1] + bin[2] + bin[3]) / 765 : 0, hit = Math.min(1, Math.max(0, low - floor) * 4.5);
      floor += (low - floor) * dt * 1.5;
      if (hit > 0.35 && hit > l.kick + 0.2 && since > 0.34) { l.ring = 0; since = 0; } // at most 3 waves a second: calm enough for everyone's eyes
      l.kick = Math.max(l.kick * Math.exp(-dt * 6), Math.min(hit, l.kick + dt * 14)); l.ring = Math.min(1, l.ring + dt * 0.95);
      let sum = 0;
      for (let i = 0; i < BARS; i++) {
        const m = i / BARS, a = 1 + Math.floor(m ** 1.7 * 120), v = on ? Math.max(bin[a], bin[a + 1], bin[a + 2]) / 255 : 0.5 + 0.2 * Math.sin(ts / 900 + i * 0.5), to = Math.min(1, v ** 2.2 * (1 + m * 0.8));
        l.bars[i] += (to - l.bars[i]) * (1 - Math.exp(-dt * (to > l.bars[i] ? 22 : 4))); sum += l.bars[i];
      }
      l.all += (sum / BARS - l.all) * (1 - Math.exp(-dt * 5));
      V.draw(l, dt);
      slow = Math.max(0, slow + (dt > 0.024 ? 2 : -1)); if (slow > 60) { slow = 0; V.softer(); } // a weak device gets a softer picture instead of a stutter
    };
    raf = requestAnimationFrame(draw);
    const box = cv.closest(".hype-stage") as HTMLElement, touch = (e: PointerEvent) => { if (!(e.target as Element).closest("button, a, iframe")) tap.current = { x: e.clientX, y: e.clientY }; };
    box.addEventListener("pointerup", touch);
    return () => { cancelAnimationFrame(raf); watch.disconnect(); box.removeEventListener("pointerup", touch); V.end(); view.current = null; };
  }, [still]);
  useEffect(() => {
    let gone = false;
    void fetch(`/wall/${pic}-land.webp`).then((r) => r.blob()).then((b) => createImageBitmap(b)).then((img) => { if (gone || !view.current) img.close(); else view.current.show(img); }).catch(() => {}); // no picture: the sky alone
    return () => { gone = true; };
  }, [pic, still]);
  return <canvas ref={ref} aria-hidden className="arena" />;
}
