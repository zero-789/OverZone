"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import faces from "@/data/faces.json";
import { t } from "@/lib/i18n";
import { after, chapter, chapters, lap, timing, topics, type Quote, type Scene, type TopicId } from "@/lib/journey";
import { beatNow, pause, play, setMood, setOpen, setVolume, skip, speedNow, useMix, type Mood } from "@/lib/mix";
import { useMoving } from "@/lib/motion";
import { loadOwn, useOwn } from "@/lib/ownSongs";
import { usePref } from "@/lib/prefs";
import Arena from "./Arena";
import FitText from "./FitText";
import HypeMusic from "./HypeMusic";
import HypeSearch from "./HypeSearch";
import Icon, { type IconName } from "./Icons";

const h = t.hype;
type Face = { by: string; lic: string; url: string; cap: string; r?: number };
const photo = faces as Record<string, Face>;
// from cold to hot: the colour of the lights, the deep colour of the hall, how open the music sounds (1 = everything), and how wild the crowd is
const look = [["#5b93ff", "#0b2a86", 0.66, 0.05], ["#9a8cff", "#3a1d8f", 0.74, 0.15], ["#38cfe0", "#045a78", 0.8, 0.25], ["#3ddc84", "#04633f", 0.9, 0.5], ["#ff5a4d", "#8a0f22", 0.86, 0.45], ["#a5e34b", "#2f6a08", 0.95, 0.65], ["#ff7a2e", "#b32006", 0.98, 0.9], ["#ffb020", "#c24a00", 1, 1], ["#ffd23f", "#c23f0c", 1, 0.85]] as const;
const shelf = { story: "ti8", discipline: "getright", dedication: "kuroky", confidence: "m0nesy", own: "faze", loss: "keria", humble: "donk", pressure: "ropz-2018", team: "t1-2023", back: "huni" }; // the small picture on each section
// The licence of the photos allows a site that earns money, but the players and teams never agreed to it. Set this to false before ads or a subscription: every quote then stands on the arena alone
const PHOTOS = true;
const walls = ["lck", "erangel", "ti", "miramar", "rondo"]; // what the big screen shows when there is no photo of the player
const GLIDE = 650, REST = 6000; // ms: moving to the next one, and the wait after the visitor took over
const typing = (e: KeyboardEvent) => (e.target as Element).closest?.("input, textarea, select, dialog, #site-menu");

export default function Hype() {
  const mix = useMix(), own = useOwn(), moving = useMoving();
  const [pref, setPref] = usePref("hype", { music: true, quotes: true, mood: "game", volume: 0.8, visit: 0 });
  const [scenes, setScenes] = useState<Scene[]>(() => [...chapter(0, pref.visit), ...chapter(1, pref.visit)]); // every visit begins with other quotes
  const [i, setI] = useState(0), [shown, setShown] = useState(0);
  const [panel, setPanel] = useState<"" | "music" | "search">("");
  const box = useRef<HTMLDivElement>(null), track = useRef<HTMLDivElement>(null), push = useRef<HTMLDivElement>(null), dock = useRef<HTMLDivElement>(null);
  const live = useRef({ i: 0, beats: 0, last: 0, own: 0, hold: 0, busy: 0, quotes: true, open: false });
  const scene = scenes[i], tint = look[scene.c];

  // the music starts with the page; what was switched off last time stays off
  useEffect(() => {
    void loadOwn();
    setMood((pref.mood in h.moods && pref.mood !== "mine" ? pref.mood : "game") as Mood); setVolume(pref.volume);
    if (pref.music) play();
    setPref({ ...pref, visit: (pref.visit + 1) % 40 });
    return () => pause(true); // music belongs to this page only
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, with what was saved
  }, []);
  useEffect(() => { setOpen(pref.quotes ? tint[2] : 1); }, [tint, pref.quotes]);
  useEffect(() => { Object.assign(live.current, { quotes: pref.quotes, open: !!panel }); }, [pref.quotes, panel]);

  const show = useCallback((n: number, all = false) => {
    const L = live.current;
    L.i = n; L.beats = 0;
    setI(n); setShown(all ? 99 : 0);
    setScenes((s) => (n < s.length - 5 ? s : [...s, ...after(s[s.length - 1])])); // never ends
  }, []);
  // the scenes hang below each other on one long strip, and only the strip moves: the graphics chip does that alone, so it never stutters
  const go = useCallback((n: number, all = false) => {
    if (n < 0) return;
    live.current.busy = performance.now() + GLIDE;
    show(n, all);
  }, [show]);

  // one clock for everything: the beat of the music, or its own quiet count when the music is off
  const beat = useCallback(() => beatNow() ?? live.current.own, []);
  const state = useRef({ scenes, go });
  useEffect(() => { state.current = { scenes, go }; });
  useEffect(() => {
    let raf = 0, was = performance.now();
    const run = (ts: number) => {
      raf = requestAnimationFrame(run);
      const L = live.current, dt = Math.min(0.25, (ts - was) / 1000); was = ts;
      const heard = beatNow();
      L.own = heard ?? L.own + dt * 2;
      const b = Math.floor(L.own);
      if (b === L.last) return;
      L.last = b;
      const s = state.current.scenes[L.i], plan = timing(s, heard === null ? 120 : speedNow());
      L.beats++;
      setShown((n) => Math.max(n, plan.lines.filter((x) => x <= L.beats).length));
      if (L.quotes && !L.open && ts > L.busy && ts > L.hold && L.beats >= plan.bars * 4 && b % 4 === 0) state.current.go(L.i + 1);
    };
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, []);

  const walk = (by: number) => { live.current.hold = performance.now() + REST; go(live.current.i + by, true); };
  // wheel and finger: one push is one quote. The page waits a little and then goes on by itself
  const walking = useRef(walk);
  useEffect(() => { walking.current = walk; });
  useEffect(() => {
    const el = box.current!, tr = track.current!;
    let was = 0, size = 0, from: { x: number; y: number; id: number } | null = null, by = 0;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const ts = performance.now(), a = Math.abs(e.deltaY), fresh = ts - was > 150 || a > size * 1.5 + 6; // a touchpad keeps sending while it runs out: that is still the same push
      was = ts; size = a;
      if (a > 3 && fresh && ts > live.current.busy) walking.current(Math.sign(e.deltaY));
    };
    const down = (e: PointerEvent) => { if (e.pointerType !== "mouse") { from = { x: e.clientX, y: e.clientY, id: e.pointerId }; by = 0; } };
    const move = (e: PointerEvent) => { if (from?.id !== e.pointerId) return; by = e.clientY - from.y; live.current.hold = performance.now() + REST; tr.style.setProperty("--pull", `${live.current.i ? by : Math.min(0, by)}px`); tr.dataset.held = ""; };
    const up = () => { if (!from) return; from = null; delete tr.dataset.held; tr.style.setProperty("--pull", "0px"); if (Math.abs(by) > 45) walking.current(by < 0 ? 1 : -1); };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    return () => { el.removeEventListener("wheel", wheel); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
  }, []);

  const jump = (next: Scene[]) => { setPanel(""); setScenes([...scenes.slice(0, i + 1), ...next]); state.current.scenes = [...scenes.slice(0, i + 1), ...next]; live.current.hold = 0; go(i + 1); };
  const toTopic = (id: TopicId | "story") => jump(id === "story" ? chapter(0, scene.round + 1) : lap(id, pref.visit, true));
  const toQuote = (q: Quote) => jump([{ key: `pick-${i}-${q.id}`, c: chapters.indexOf(q.c), round: scene.round, topic: scene.topic, q }]);
  const setQuotes = (on: boolean) => { live.current.hold = 0; setPref({ ...pref, quotes: on }); };
  const setMusic = (on: boolean) => { setPref({ ...pref, music: on }); if (on) play(); else pause(); };
  const loud = (v: number) => { setVolume(v); setPref({ ...pref, volume: v }); };
  const pickMood = (m: Mood) => { setPref({ ...pref, mood: m, music: true }); setMood(m); play(); };

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
      const k = e.key.toLowerCase(), press = (e.target as Element).closest?.("button, a") && (k === " " || k === "enter");
      const act = press ? null : k === " " ? () => setQuotes(!pref.quotes) : k === "m" ? () => setMusic(!mix.on) : k === "n" ? skip : k === "/" ? () => setPanel("search")
        : k === "arrowdown" || k === "pagedown" ? () => walk(1) : k === "arrowup" || k === "pageup" ? () => walk(-1) : k >= "1" && k <= "9" ? () => toTopic(topics[+k - 1][0]) : k === "0" ? () => toTopic("story") : null;
      if (act) { e.preventDefault(); act(); }
    };
  });
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, []);

  // the section you are in slides into view on a phone
  const topic = scene.topic ?? "story";
  useEffect(() => {
    const el = dock.current!, b = el.querySelector<HTMLElement>("[aria-pressed=true]")!;
    el.scrollTo({ left: b.offsetLeft - (el.clientWidth - b.offsetWidth) / 2, behavior: moving ? "smooth" : "instant" });
  }, [topic, moving]);
  const stay = timing(scene, mix.on ? speedNow() : 120).bars * 240 / (mix.on ? speedNow() : 120); // s this scene stays

  const title = mix.mixing && mix.next ? h.mixing.replace("{name}", mix.next.t) : mix.now?.t ?? h.getting;
  return (
    <div className="hype" style={{ "--c": tint[0], "--b": tint[1] } as React.CSSProperties}>
      <div ref={box} data-swipe className="hype-stage">
        <Arena pic={walls[(i >> 2) % walls.length]} color={tint[0]} deep={tint[1]} heat={tint[3]} beat={beat} still={!moving} push={push} />
        <div ref={push} className="hype-push"><div ref={track} className="hype-track" style={{ "--i": i } as React.CSSProperties}>
          {scenes.map((s, n) => n >= i - 1 && n <= i + 1 && (
            <section key={n} inert={n !== i} className="hype-scene" style={{ top: `${n * 100}%` }}>
              <SceneView s={s} n={n} on={n === i} shown={n < i ? 99 : n === i ? shown : 0} />
            </section>
          ))}
        </div></div>
        {mix.blocked && <p role="status" className="hype-tap"><Icon name="volume" className="size-6" />{h.tap}</p>}
      </div>
      {/* the pictures of the next quotes are fetched before they are needed */}
      <div hidden>{scenes.slice(i + 2, i + 5).map((s) => PHOTOS && s.q?.pic && <Image key={s.key} src={`/faces/${s.q.pic}.webp`} alt="" width={640} height={640} unoptimized loading="eager" />)}</div>

      <div ref={dock} role="group" aria-label={h.topicsLabel} className="hype-dock">
        {(["story", ...topics.map((x) => x[0])] as const).map((id, n) => {
          const on = id === topic, face = shelf[id];
          return (
            <button key={id} aria-pressed={on} onClick={() => toTopic(id)} title={`${h.topics[id].name} (${n})`} style={{ "--c": id === "story" ? "#e8edf7" : look[topics[n - 1][1]][0] } as React.CSSProperties}>
              {PHOTOS && <Image src={`/faces/s/${face}.webp`} alt="" width={200} height={200} unoptimized />}
              <span>{h.topics[id].name}</span>
              {on && pref.quotes && <i key={i} style={{ animationDuration: `${stay}s` }} />}
            </button>
          );
        })}
      </div>

      <div className="hype-bar">
        <section aria-label={h.music} className="flex min-w-0 items-center gap-1">
          <Round icon={mix.on ? "pause" : "play"} label={mix.on ? h.pauseMusic : h.playMusic} run={() => setMusic(!mix.on)} k="M" main />
          <button onClick={() => setPanel("music")} title={h.songs} className="glow flex min-h-11 min-w-0 items-center gap-3 rounded-lg px-2 text-left">
            <Icon name="music" className="size-5 shrink-0 text-[var(--c)] max-sm:hidden" />
            <span className="min-w-0"><b className="block truncate leading-tight">{title}</b><span className="block truncate text-sm leading-tight text-muted">{mix.now?.a ?? h.moods[mix.mood]}</span></span>
          </button>
          <Round icon="next" label={h.skip} run={skip} k="N" />
          <div className="ml-2 hidden items-center gap-1 lg:flex">
            {(Object.keys(h.moods) as Mood[]).filter((m) => m !== "mine" || own.length).map((m) => (
              <button key={m} aria-pressed={mix.mood === m} title={h.moodAbout[m]} onClick={() => pickMood(m)} className="hype-chip">{h.moods[m]}</button>
            ))}
            <input type="range" min={0} max={1} step={0.02} value={pref.volume} aria-label={h.volume} onChange={(e) => loud(+e.target.value)} className="ml-3 w-24 accent-[var(--c)] max-xl:hidden" />
          </div>
        </section>
        <section aria-label={h.quotes} className="flex shrink-0 items-center gap-1">
          <span className="mr-1 text-sm font-bold text-muted md:text-base md:text-text">{h.quotes}</span>
          <span className="contents max-sm:hidden"><Round icon="up" label={h.up} run={() => walk(-1)} k="↑" /><Round icon="chevron" label={h.down} run={() => walk(1)} k="↓" /></span>
          <Round icon={pref.quotes ? "pause" : "play"} label={pref.quotes ? h.pauseQuotes : h.playQuotes} run={() => setQuotes(!pref.quotes)} k="Space" />
          <Round icon="search" label={h.search} run={() => setPanel("search")} k="/" />
        </section>
      </div>
      {panel === "music" && <HypeMusic mood={mix.mood} onMood={pickMood} onMusic={setMusic} volume={pref.volume} onVolume={loud} color={tint[0]} onClose={() => setPanel("")} />}
      {panel === "search" && <HypeSearch onPick={toQuote} onTopic={toTopic} onClose={() => setPanel("")} />}
    </div>
  );
}

function Round({ icon, label, run, k, main }: { icon: IconName; label: string; run: () => void; k: string; main?: boolean }) {
  return <button onClick={run} aria-label={label} title={`${label} (${k})`} className={`glow grid size-11 shrink-0 place-items-center rounded-full ${main ? "bg-text text-bg" : "text-text"}`}><Icon name={icon} className="size-5" /></button>;
}

function SceneView({ s, n, on, shown }: { s: Scene; n: number; on: boolean; shown: number }) {
  const q = s.q;
  if (!q) {
    const c = s.topic ? h.topics[s.topic] : h.chapters[chapters[s.c]];
    return (
      <div className="hype-in hype-card" data-on={on || undefined}>
        <h2 className="display hype-name" style={{ "--w": Math.max(7, c.name.length) } as React.CSSProperties}>{c.name}</h2>
        <p className="say-line mt-4 max-w-[30ch] text-balance text-2xl font-semibold md:text-4xl short:mt-1 short:text-xl" data-wait={shown < 1 || undefined}>{c.line}</p>
      </div>
    );
  }
  const p = PHOTOS && q.pic ? photo[q.pic] : null, tallScreen = innerHeight > innerWidth;
  return (
    <figure data-flip={n % 2 === 0 || undefined} className={`hype-in ${p ? "hype-pic" : "hype-big"}`} data-on={on || undefined}>
      {p && <div className="hype-shot" style={{ "--r": p.r } as React.CSSProperties}><Image src={`/faces/${q.pic}.webp`} alt={p.cap} width={640} height={640} unoptimized priority={on} loading="eager" draggable={false} /></div>}
      <div className="hype-words">
        <blockquote><FitText parts={q.l} tall={tallScreen ? (p ? 0.5 : 0.8) : p ? 0.42 : 0.3} room="var(--room)" at={shown - 1} hot="hype-hot" /></blockquote>
        <figcaption className="say-line hype-who" data-wait={shown < 1 || undefined}>
          <p className="display hype-tag">{q.who}</p>
          <div className="hype-info">
            <p className="font-semibold md:text-lg short:text-sm">{[...new Set([q.team, q.g && h.games[q.g]])].filter(Boolean).join(", ")}{q.n && <span className="text-[var(--c)]"> {q.n}</span>}</p>
            <p className="flex flex-wrap gap-x-4 text-sm">
              <a href={q.u} target="_blank" rel="noopener noreferrer" className="underline decoration-white/30 underline-offset-4 hover:text-text">{q.fan ? `${h.fan}: ${q.s}` : h.source.replace("{s}", q.s)}</a>
              {p && <a href={p.url} target="_blank" rel="noopener noreferrer" className="underline decoration-white/30 underline-offset-4 hover:text-text">{h.photo.replace("{by}", p.by)}</a>}
            </p>
          </div>
        </figcaption>
      </div>
    </figure>
  );
}
