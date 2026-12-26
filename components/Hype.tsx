"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import faces from "@/data/faces.json";
import { t } from "@/lib/i18n";
import { embed, type Embed } from "@/lib/embeds";
import { after, auto, lap, one, timing, topics, type ChapterId, type Quote, type Scene, type TopicId } from "@/lib/journey";
import { beatNow, pause, play, playTrack, setMood, setOpen, setVolume, skip, speedNow, useMix, type Mood, type Track } from "@/lib/mix";
import { useMoving } from "@/lib/motion";
import { loadOwn, useOwn } from "@/lib/ownSongs";
import { usePref } from "@/lib/prefs";
import Arena from "./Arena";
import FitText from "./FitText";
import HypeMusic from "./HypeMusic";
import HypeSearch from "./HypeSearch";
import Icon, { type IconName } from "./Icons";
import YouTube from "./YouTube";

const h = t.hype;
type Face = { by: string; lic: string; url: string; cap: string; r?: number };
const photo = faces as Record<string, Face>;
// the light of each topic: colour, haze, how open the music sounds (1 = everything), and the time of day (0 = deep night after a loss, 1 = the sun is up after a win)
const look: Record<ChapterId, [string, string, number, number]> = {
  loss: ["#6fa0ff", "#0d1c4a", 0.66, 0], own: ["#8fb3d9", "#16263d", 0.74, 0.1], humble: ["#5fd0d6", "#0c3346", 0.8, 0.2], work: ["#f0a37a", "#2b2c52", 0.9, 0.4], pressure: ["#ff5a4d", "#3a1026", 0.86, 0.25], team: ["#ffc46b", "#3b3350", 0.95, 0.6],
  back: ["#ff8a3c", "#4a1f33", 0.98, 0.55], win: ["#ffd27a", "#7a4a3c", 1, 1], hungry: ["#ffb14a", "#4d2b3d", 1, 0.8], trash: ["#d7f23c", "#23330f", 1, 0.35], mind: ["#9fe0c0", "#123339", 0.85, 0.3],
};
const shelf = { auto: "ti8", discipline: "getright", dedication: "kuroky", confidence: "m0nesy", trash: "doublelift", mind: "deft", own: "faze", loss: "keria", humble: "donk", pressure: "ropz-2018", team: "t1-2023", back: "huni" }; // the small picture on each section
const KEYS = "1234567890-"; // the topics, in the order of the keys. Auto = A
// The licence of the photos allows a site that earns money, but the players and teams never agreed to it. Set this to false before ads or a subscription: every quote then stands in front of the map alone
const PHOTOS = true;
const maps = ["erangel", "miramar", "rondo"] as const; // the land we fly over: another one with every topic
const REST = 6000; // ms: the wait after the visitor took over
const typing = (e: KeyboardEvent) => (e.target as Element).closest?.("input, textarea, select, dialog, #site-menu");

export default function Hype() {
  const mix = useMix(), own = useOwn(), moving = useMoving();
  const [pref, setPref] = usePref("hype", { music: true, quotes: true, mood: "game", volume: 0.8, links: [] as string[] });
  const [scenes, setScenes] = useState<Scene[]>(() => { const s = auto([]); return [...s, ...auto(s)]; }); // every visit begins with other quotes
  const [i, setI] = useState(0), [shown, setShown] = useState(0);
  const [panel, setPanel] = useState<"" | "music" | "search">("");
  const [clip, setClip] = useState(false), [player, setPlayer] = useState<Embed | null>(null); // clip = the player says this quote on YouTube. player = a playlist of the visitor plays in its own player
  const [muted, setMuted] = useState(false), sound = muted ? 0 : pref.volume; // not remembered: a page that opens silent looks broken
  const ours = pref.music && !clip && !player; // Spotify and YouTube don't allow another sound with theirs, so our music waits
  const box = useRef<HTMLDivElement>(null), track = useRef<HTMLDivElement>(null), dock = useRef<HTMLDivElement>(null);
  const live = useRef({ i: 0, beats: 0, last: 0, own: 0, hold: 0, busy: 0, quotes: true, open: false });
  const scene = scenes[i], tint = look[scene.tone];

  // the music starts with the page; what was switched off last time stays off
  useEffect(() => {
    void loadOwn();
    setMood((pref.mood in h.moods && pref.mood !== "mine" ? pref.mood : "game") as Mood);
    if (pref.music) play(true);
    return () => pause(true); // music belongs to this page only
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, with what was saved
  }, []);
  const first = useRef(true);
  useEffect(() => { if (first.current) first.current = false; else if (ours) play(); else pause(true); }, [ours]);
  useEffect(() => { setOpen(pref.quotes ? tint[2] : 1); }, [tint, pref.quotes]);
  useEffect(() => { Object.assign(live.current, { quotes: pref.quotes, open: !!panel || clip }); }, [pref.quotes, panel, clip]);

  const show = useCallback((n: number, all = false) => {
    const L = live.current;
    L.i = n; L.beats = 0; L.busy = performance.now() + 450;
    setI(n); setShown(all ? 99 : 0); setClip(false);
    setScenes((s) => (n < s.length - 5 ? s : [...s, ...after(s)])); // never ends
  }, []);
  // one scene leaves completely before the next one comes, so two texts are never on top of each other
  const go = useCallback((n: number, all = false) => { if (n >= 0) show(n, all); }, [show]);

  // one clock for everything: the beat of the music, or its own quiet count when the music is off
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
  const past = scenes.slice(0, i + 1);
  const toTopic = (id: TopicId | "auto") => jump(id === "auto" ? auto(past) : lap(id, past, true));
  const toQuote = (q: Quote) => jump([one(q)]);
  const setQuotes = (on: boolean) => { live.current.hold = 0; setPref({ ...pref, quotes: on }); };
  const setMusic = (on: boolean) => { setPref({ ...pref, music: on }); if (on) { setPlayer(null); setClip(false); play(); } else pause(); };
  const next = () => { setMusic(true); skip(); };
  const toTrack = (tr: Track) => { setPlayer(null); setClip(false); setPref({ ...pref, music: true, mood: tr.set }); playTrack(tr); };
  const toLink = (url: string, add = false) => { const e = embed(url); if (e) { setPlayer(e); setClip(false); setPanel(""); } if (e && add) setPref({ ...pref, links: [e.key, ...pref.links.filter((x) => x !== e.key)].slice(0, 20) }); return !!e; };
  useEffect(() => { setVolume(sound); }, [sound]);
  const loud = (v: number) => { setMuted(false); setPref({ ...pref, volume: v }); };
  const pickMood = (m: Mood) => { setPlayer(null); setClip(false); setPref({ ...pref, mood: m, music: true }); setMood(m); play(); };

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
      const k = e.key.toLowerCase(), press = (e.target as Element).closest?.("button, a") && (k === " " || k === "enter");
      const act = press ? null : k === " " ? () => setQuotes(!pref.quotes) : k === "m" ? () => setMuted(!muted) : k === "k" ? () => setMusic(!mix.on) : k === "n" ? next : k === "h" && scene.q?.v ? () => setClip(!clip) : k === "p" ? () => setPanel("music") : k === "/" ? () => setPanel("search")
        : k === "arrowdown" || k === "pagedown" ? () => walk(1) : k === "arrowup" || k === "pageup" ? () => walk(-1) : k === "a" ? () => toTopic("auto") : KEYS.includes(k) && k.length === 1 ? () => toTopic(topics[KEYS.indexOf(k)][0]) : null;
      if (act) { e.preventDefault(); act(); }
    };
  });
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, []);

  // the section you are in slides into view on a phone
  const topic = scene.auto ? "auto" : scene.topic;
  useEffect(() => {
    const el = dock.current!, b = el.querySelector<HTMLElement>("[aria-pressed=true]")!;
    el.scrollTo({ left: b.offsetLeft - (el.clientWidth - b.offsetWidth) / 2, behavior: moving ? "smooth" : "instant" });
  }, [topic, moving]);
  const stay = timing(scene, mix.on ? speedNow() : 120).bars * 240 / (mix.on ? speedNow() : 120); // s this scene stays

  const title = player ? h.yours.replace("{name}", h.players[player.by]) : clip ? h.musicWaits : !ours && !mix.on ? h.musicOff : mix.mixing && mix.next ? h.mixing.replace("{name}", mix.next.t) : mix.now?.t ?? h.getting;
  return (
    <div className="hype" style={{ "--c": tint[0], "--b": tint[1] } as React.CSSProperties}>
      <div className="hype-mid">
      <div ref={box} data-swipe className="hype-stage">
        <Arena pic={maps[topics.findIndex((x) => x[0] === scene.topic) % maps.length]} color={tint[0]} deep={tint[1]} day={tint[3]} still={!moving} />
        <div ref={track} className="hype-track">
          {scenes.map((s, n) => n >= i - 1 && n <= i + 1 && (
            <section key={n} inert={n !== i} className="hype-scene">
              <SceneView s={s} n={n} on={n === i} shown={n === i ? shown : 99} clip={clip && n === i} volume={sound} onClip={setClip} onEnd={() => { live.current.hold = 0; if (pref.quotes) go(i + 1); else setClip(false); }} />
            </section>
          ))}
        </div>
        {mix.blocked && <p role="status" className="hype-tap"><Icon name="volume" className="size-6" />{h.tap}</p>}
      </div>
      {player && (
        <aside className="hype-player" data-by={player.by} aria-label={h.yours.replace("{name}", h.players[player.by])}>
          <div className="flex items-center gap-2 pl-3"><b className="flex-1 truncate">{h.yours.replace("{name}", h.players[player.by])}</b><button onClick={() => setMusic(true)} className="glow min-h-11 rounded-lg px-3 font-bold text-[var(--c)]">{h.backToOurs}</button></div>
          {player.by === "youtube" ? <YouTube key={player.key} id={player.id} list={player.list} play={!clip} volume={sound} title={h.players.youtube} className="hype-frame" />
            : clip ? <p className="hype-frame grid place-items-center p-6 text-center text-muted">{h.playerWaits}</p>
            : <iframe key={player.key} src={player.src} title={h.players[player.by]} allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" className="hype-frame" />}
          <p className="px-3 py-2 text-sm text-muted max-sm:hidden">{player.by === "youtube" ? h.listNote : h.playNote}</p>
        </aside>
      )}
      </div>
      {/* the pictures of the next quotes are fetched before they are needed */}
      <div hidden>{scenes.slice(i + 2, i + 5).map((s) => PHOTOS && s.q?.pic && <Image key={s.key} src={`/faces/${s.q.pic}.webp`} alt="" width={640} height={640} unoptimized loading="eager" />)}</div>

      <div ref={dock} role="group" aria-label={h.topicsLabel} className="hype-dock">
        {(["auto", ...topics.map((x) => x[0])] as const).map((id, n) => {
          const on = id === topic, face = shelf[id];
          return (
            <button key={id} aria-pressed={on} onClick={() => toTopic(id)} title={`${h.topics[id].name} (${n ? KEYS[n - 1] : "A"})`} style={{ "--c": n ? look[topics[n - 1][1]][0] : "#e8edf7" } as React.CSSProperties}>
              {PHOTOS && <Image src={`/faces/s/${face}.webp`} alt="" width={200} height={200} unoptimized />}
              <span>{h.topics[id].name}</span>
              {on && pref.quotes && <i key={i} style={{ animationDuration: `${stay}s` }} />}
            </button>
          );
        })}
      </div>

      <div className="hype-bar">
        <section aria-label={h.music} className="flex min-w-0 items-center gap-1">
          <Round icon={mix.on ? "pause" : "play"} label={mix.on ? h.pauseMusic : h.playMusic} run={() => setMusic(!mix.on)} k="K" main />
          <Round icon={muted ? "mute" : "volume"} label={muted ? h.unmute : h.mute} run={() => setMuted(!muted)} k="M" on={muted} />
          <span className="contents max-sm:hidden"><Round icon="next" label={h.skip} run={next} k="N" /></span>
          <button onClick={() => setPanel("music")} title={`${h.choose} (P)`} className="hype-choose relative">
            <Icon name="music" className="size-5 shrink-0 text-[var(--c)]" />
            <span className="min-w-0"><b className="block truncate leading-tight">{h.choose}</b><span className="block truncate text-sm leading-tight text-muted sm:max-w-56">{title}</span></span>
            <Icon name="up" className="size-4 shrink-0 max-sm:hidden" /><kbd aria-hidden>P</kbd>
          </button>
          <div className="ml-2 hidden items-center gap-1 lg:flex">
            {(Object.keys(h.moods) as Mood[]).filter((m) => m !== "mine" || own.length).map((m) => (
              <button key={m} aria-pressed={!player && mix.mood === m} title={h.moodAbout[m]} onClick={() => pickMood(m)} className="hype-chip">{h.moods[m]}</button>
            ))}
            <input type="range" min={0} max={1} step={0.02} value={sound} aria-label={h.volume} onChange={(e) => loud(+e.target.value)} className="ml-3 w-24 accent-[var(--c)] max-xl:hidden" />
          </div>
        </section>
        <section aria-label={h.quotes} className="flex shrink-0 items-center gap-1">
          <span className="mr-1 text-sm font-bold text-muted md:text-base md:text-text">{h.quotes}</span>
          <span className="contents max-sm:hidden"><Round icon="up" label={h.up} run={() => walk(-1)} k="↑" /><Round icon="chevron" label={h.down} run={() => walk(1)} k="↓" /></span>
          <Round icon={pref.quotes ? "pause" : "play"} label={pref.quotes ? h.pauseQuotes : h.playQuotes} run={() => setQuotes(!pref.quotes)} k="Space" />
          <Round icon="search" label={h.search} run={() => setPanel("search")} k="/" />
        </section>
      </div>
      {panel === "music" && <HypeMusic mood={player ? "mine" : mix.mood} onMood={pickMood} onMusic={setMusic} onSkip={next} onTrack={toTrack} links={pref.links} onLink={toLink} onUnlink={(k) => { setPref({ ...pref, links: pref.links.filter((x) => x !== k) }); if (player?.key === k) setMusic(true); }} active={player?.key} volume={sound} onVolume={loud} color={tint[0]} onClose={() => setPanel("")} />}
      {panel === "search" && <HypeSearch onPick={toQuote} onTopic={toTopic} onClose={() => setPanel("")} />}
    </div>
  );
}

function Round({ icon, label, run, k, main, on }: { icon: IconName; label: string; run: () => void; k: string; main?: boolean; on?: boolean }) {
  return <button onClick={run} aria-label={label} title={`${label} (${k})`} className={`glow relative grid size-11 shrink-0 place-items-center rounded-full ${main ? "bg-text text-bg" : on ? "bg-red-600 text-white" : "text-text"}`}><Icon name={icon} className="size-5" /><kbd aria-hidden>{k}</kbd></button>;
}

type View = { s: Scene; n: number; on: boolean; shown: number; clip: boolean; volume: number; onClip: (on: boolean) => void; onEnd: () => void };
function SceneView({ s, n, on, shown, clip, volume, onClip, onEnd }: View) {
  const q = s.q;
  if (!q) {
    const c = h.topics[s.topic];
    return (
      <div className="hype-in hype-card" data-on={on || undefined}>
        <h2 className="display hype-name" style={{ "--w": Math.max(7, c.name.length) } as React.CSSProperties}>{c.name}</h2>
        <p className="say-line mt-2 max-w-[40ch] text-balance text-2xl font-semibold md:text-4xl short:mt-1 short:text-xl" data-wait={shown < 1 || undefined}>{c.line}</p>
      </div>
    );
  }
  const p = PHOTOS && q.pic ? photo[q.pic] : null, tallScreen = innerHeight > innerWidth;
  return (
    <figure data-flip={n % 2 === 0 || undefined} className={`hype-in ${p || clip ? "hype-pic" : "hype-big"}`} data-on={on || undefined}>
      {clip && q.v ? <div className="hype-clip"><YouTube id={q.v[0]} from={q.v[1]} to={q.v[2]} volume={volume} title={`${q.who}, YouTube`} onEnd={onEnd} onError={() => onClip(false)} /></div>
        : p && <div className="hype-shot" style={{ "--r": p.r } as React.CSSProperties}><Image src={`/faces/${q.pic}.webp`} alt={p.cap} width={640} height={640} unoptimized priority={on} loading="eager" draggable={false} /></div>}
      <div className="hype-words">
        <blockquote><FitText parts={q.l} tall={tallScreen ? (p || clip ? 0.5 : 0.8) : p || clip ? 0.42 : 0.3} room="var(--room)" at={shown - 1} hot="hype-hot" /></blockquote>
        <div className="hype-foot">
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
        {q.v && <button onClick={() => onClip(!clip)} data-wait={shown < 1 || undefined} title={`${clip ? h.stopClip : h.hearNote} (H)`} className="say-line hype-hear"><Icon name={clip ? "close" : "volume"} className="size-5" />{clip ? h.stopClip : h.hear.replace("{name}", q.who)}</button>}
        </div>
      </div>
    </figure>
  );
}
