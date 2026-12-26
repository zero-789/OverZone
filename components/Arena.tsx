"use client";

import { useEffect, useRef } from "react";
import { hear } from "@/lib/mix";
import { BARS, BEAMS, wall, type Light } from "@/lib/wall";

// The place behind Motivation: an arena during a final. lib/wall.ts draws the wall of lights, this file listens to the music for it
// and lets a crowd jump in front, with ready-made figures on one narrow canvas. push = the words, which the bass moves a little too.
type Fan = { x: number; row: number; s: number; look: number; late: number; keen: number; up: number };

// one person from behind, u = shoulder width: 0 and 1 watch, 2 and 3 raise a fist, 4 and 5 both arms, 6 films with a phone
function figure(look: number, u: number, body: string, rim: string) {
  const cv = document.createElement("canvas"), g = cv.getContext("2d")!, w = u * 1.9, h = u * 3.4;
  cv.width = Math.ceil(w); cv.height = Math.ceil(h);
  const m = w / 2, neck = u * 1.55;
  const shape = (color: string, lift: number) => {
    g.save(); g.translate(0, -lift); g.fillStyle = g.strokeStyle = color; g.lineCap = g.lineJoin = "round";
    g.beginPath(); g.ellipse(m, neck - u * 0.3, u * 0.2, u * 0.25, 0, 0, 7); g.fill();
    if (look % 2) { g.beginPath(); g.ellipse(m, neck - u * 0.4, u * 0.235, u * 0.2, 0, 0, 7); g.fill(); } // more hair
    if (look === 0 || look === 5) { g.lineWidth = u * 0.07; g.beginPath(); g.arc(m, neck - u * 0.33, u * 0.25, Math.PI, 0); g.stroke(); } // headset
    g.fillRect(m - u * 0.09, neck - u * 0.12, u * 0.18, u * 0.25);
    g.beginPath(); g.moveTo(m - u * 0.5, h + lift); g.lineTo(m - u * 0.5, neck + u * 0.32); g.quadraticCurveTo(m - u * 0.46, neck + u * 0.08, m - u * 0.12, neck + u * 0.03);
    g.lineTo(m + u * 0.12, neck + u * 0.03); g.quadraticCurveTo(m + u * 0.46, neck + u * 0.08, m + u * 0.5, neck + u * 0.32); g.lineTo(m + u * 0.5, h + lift); g.fill();
    const arm = (side: number, reach: number, out: number) => {
      const hx = m + side * u * (0.42 + out), hy = neck - u * reach;
      g.lineWidth = u * 0.19; g.beginPath(); g.moveTo(m + side * u * 0.42, neck + u * 0.24); g.lineTo(m + side * u * (0.52 + out * 0.6), neck - u * reach * 0.42); g.lineTo(hx, hy); g.stroke();
      g.beginPath(); g.arc(hx, hy - u * 0.05, u * 0.13, 0, 7); g.fill();
      return [hx, hy];
    };
    if (look === 2) arm(1, 1.15, 0.05);
    if (look === 3) arm(-1, 1.25, 0.12);
    if (look === 4) { arm(1, 1.1, 0.16); arm(-1, 1.2, 0.1); }
    if (look === 5) { arm(1, 0.95, 0.26); arm(-1, 0.95, 0.26); }
    if (look === 6) { const [x, y] = arm(1, 0.85, -0.12); g.fillRect(x - u * 0.13, y - u * 0.42, u * 0.26, u * 0.4); if (color === body) { g.fillStyle = rim; g.fillRect(x - u * 0.09, y - u * 0.38, u * 0.18, u * 0.32); } }
    g.restore();
  };
  shape(rim, 0); shape(body, -Math.max(1.5, u * 0.035)); // the light of the stage on their edges
  return cv;
}

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
type Props = { pic: string; color: string; deep: string; heat: number; beat: () => number; still: boolean; push: React.RefObject<HTMLDivElement | null> }; // heat: 0 = a quiet hall, 1 = everybody jumps
export default function Arena({ pic, color, deep, heat, beat, still, push }: Props) {
  const lights = useRef<HTMLCanvasElement>(null), crowd = useRef<HTMLCanvasElement>(null);
  const now = useRef({ color, deep, heat, dirty: true }), touch = useRef({ x: -1, at: -9999 }), screen = useRef<ReturnType<typeof wall>>(null);
  useEffect(() => { Object.assign(now.current, { color, deep, heat, dirty: true }); }, [color, deep, heat]);
  useEffect(() => {
    const cv = crowd.current!, g = cv.getContext("2d")!, words = push.current!, bin = new Uint8Array(256), W = screen.current = wall(lights.current!);
    const l: Light = { c: rgb(now.current.color).map((v) => v / 255), b: rgb(now.current.deep).map((v) => v / 255), bars: new Float32Array(BARS), angles: Array(BEAMS).fill(0), shine: Array(BEAMS).fill(0.4), kick: 0, ring: 1, time: 0 };
    let raf = 0, w = 0, h = 0, k = 1, fans: Fan[] = [], art: HTMLCanvasElement[][] = [], floor = 0.4, all = 0, last = 0, turn = -1, skip = 0, slow = 0, since = 9, wake = 0;
    const size = () => {
      W?.size();
      w = cv.clientWidth; h = cv.clientHeight; k = Math.min(devicePixelRatio, 1.5); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
      const u = h * 0.36; fans = [];
      for (let row = 0; row < 3; row++) {
        const s = u * [0.62, 0.78, 1][row], n = Math.ceil(w / (s * 0.98)) + 1;
        for (let i = 0; i < n; i++) { const r = Math.random; fans.push({ x: (i + (row % 2 ? 0.5 : 0) + (r() - 0.5) * 0.35) * s * 0.98, row, s, look: Math.floor(r() * 2), late: r() * 0.16, keen: r(), up: 0 }); }
      }
      now.current.dirty = true;
    };
    const watch = new ResizeObserver(size); watch.observe(cv); size();
    const paint = () => {
      const c = rgb(now.current.color), mix = (a: number) => `rgb(${c.map((v) => Math.round(v * a + 8 * (1 - a))).join()})`, u = h * 0.36 * k;
      art = [0.62, 0.78, 1].map((s, row) => Array.from({ length: 7 }, (_, l) => figure(l, u * s, mix([0.2, 0.1, 0.02][row]), mix([0.45, 0.6, 0.85][row]))));
      now.current.dirty = false;
    };
    const people = (b: number, power: number, ts: number) => {
      const bar4 = Math.floor(b / 4), T = touch.current, age = (ts - T.at) / 1000;
      if (bar4 !== turn) { turn = bar4; for (const f of fans) { const r = Math.random(); f.look = r < power * 0.75 * (0.4 + f.keen) ? 2 + Math.floor(Math.random() * 4) : r > 0.93 ? 6 : Math.floor(Math.random() * 2); } }
      g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h);
      for (const f of fans) {
        const away = age * 900 - Math.abs(f.x - T.x), near = age < 3 && away > 0 && away < 800; // a cheer runs outwards from where you tapped
        const jump = Math.sin(Math.PI * ((b - f.late + 1) % 1)) * (near ? 0.5 : power * (0.1 + f.keen * 0.28)) * f.s;
        f.up += (jump - f.up) * 0.5;
        g.drawImage(art[f.row][near ? 4 + (Math.floor(f.keen * 9) % 2) : f.look], f.x - f.s * 0.95 + Math.sin((b / 4) * Math.PI + f.row) * f.s * 0.05, h - f.s * [2.62, 2.16, 1.72][f.row] - f.up, f.s * 1.9, f.s * 3.4);
      }
    };
    const draw = (ts: number) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min(0.05, (ts - last) / 1000); last = ts;
      if (still) { if (ts - wake > 500 || now.current.dirty) { wake = ts; l.c = rgb(now.current.color).map((v) => v / 255); l.b = rgb(now.current.deep).map((v) => v / 255); if (now.current.dirty) paint(); W?.draw(l, 1); people(0, 0, 0); } return; }
      const b = beat(), on = hear(bin), hot = now.current.heat, e = 1 - Math.exp(-dt * 4), c = rgb(now.current.color), d = rgb(now.current.deep);
      l.time = ts / 1000;
      l.c = l.c.map((v, i) => v + (c[i] / 255 - v) * e); l.b = l.b.map((v, i) => v + (d[i] / 255 - v) * e);
      // the bass drum: the lowest tones, measured against how loud they have been lately, so a quiet song hits too
      const low = on ? (bin[1] + bin[2] + bin[3]) / 765 : 0, hit = Math.min(1, Math.max(0, low - floor) * 4.5);
      floor += (low - floor) * dt * 1.5; since += dt;
      if (hit > 0.35 && hit > l.kick + 0.2 && since > 0.34) { l.ring = 0; since = 0; } // at most 3 waves a second: calm enough for everyone's eyes
      l.kick = Math.max(l.kick * Math.exp(-dt * 7), hit); l.ring = Math.min(1, l.ring + dt * 1.5);
      let sum = 0;
      for (let i = 0; i < BARS; i++) {
        const m = i / BARS, a = 1 + Math.floor(m ** 1.7 * 120), v = on ? Math.max(bin[a], bin[a + 1], bin[a + 2]) / 255 : 0.3 + 0.12 * Math.sin(ts / 600 + i * 0.5), to = Math.min(1, v ** 2.2 * (1 + m * 0.8));
        l.bars[i] += (to - l.bars[i]) * (to > l.bars[i] ? 0.6 : 0.13); sum += l.bars[i];
      }
      all += (sum / BARS - all) * 0.1;
      const t = b / 8, way = Math.floor(b / 16) % 3; // the beams dance another figure every four bars
      for (let i = 0; i < BEAMS; i++) {
        const s = i - (BEAMS - 1) / 2, a = way === 0 ? s * 7 + 20 * Math.sin(t * Math.PI + i * 0.5) : way === 1 ? -s * 9 + 14 * Math.sin(t * Math.PI * 2) : 26 * Math.sin(t * Math.PI + i * 0.9);
        l.angles[i] += ((a * Math.PI) / 180 - l.angles[i]) * Math.min(1, dt * 9);
        l.shine[i] += (Math.min(1.1, 0.3 + all * 1.3 + l.kick * 0.4) * (Math.floor(b) % 2 === i % 2 ? 0.5 : 1) - l.shine[i]) * Math.min(1, dt * 14);
      }
      W?.draw(l, dt);
      words.style.transform = `scale(${(1 + l.kick * 0.018).toFixed(4)})`;
      slow = Math.max(0, slow + (dt > 0.024 ? 2 : -1)); if (slow > 60) { slow = 0; W?.softer(); skip ||= 1; } // a weak device gets a softer wall and a crowd at half speed instead of a stutter
      if (now.current.dirty) paint(); else if (skip && (skip = 3 - skip) === 2) return;
      people(b, on ? Math.min(1, 0.25 + hot * 0.5 + all * 0.9) : 0.12, ts);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); watch.disconnect(); W?.end(); screen.current = null; };
  }, [beat, still, push]);
  useEffect(() => {
    let gone = false;
    void fetch(`/wall/${pic}.webp`).then((r) => r.blob()).then((b) => createImageBitmap(b)).then((img) => { if (gone || !screen.current) img.close(); else screen.current.show(img); }).catch(() => {}); // no picture: the lights alone
    return () => { gone = true; };
  }, [pic, still]);
  useEffect(() => { // tap anywhere on the stage and the crowd answers
    const el = crowd.current!.closest(".hype-stage") as HTMLElement;
    const f = (e: PointerEvent) => { if (!(e.target as Element).closest("button, a")) touch.current = { x: e.clientX, at: performance.now() }; };
    el.addEventListener("pointerup", f);
    return () => el.removeEventListener("pointerup", f);
  }, []);
  return <div aria-hidden className="arena"><canvas ref={lights} className="size-full" /><canvas ref={crowd} className="arena-crowd" /></div>;
}
