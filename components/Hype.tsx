"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import faces from "@/data/faces.json";
import { t } from "@/lib/i18n";
import { embed, type Embed } from "@/lib/embeds";
import { after, auto, byId, lap, one, timing, topics, type ChapterId, type Quote, type Scene, type TopicId } from "@/lib/journey";
import { beatNow, duck, pause, play, playTrack, setMood, setNet, setOpen, setVolume, speedNow, step, tracks, useMix, type Mood, type Track } from "@/lib/mix";
import { useMoving } from "@/lib/motion";
import { loadOwn } from "@/lib/ownSongs";
import { usePref } from "@/lib/prefs";
import { typing } from "@/lib/useKeys";
import Arena from "./Arena";
import FitText from "./FitText";
import { ofStyle, styles, type Style } from "@/lib/audius";
import HypeMusic from "./HypeMusic";
import HypeSearch from "./HypeSearch";
import HypeTopics, { KEYS } from "./HypeTopics";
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
// The licence of the photos allows a site that earns money, but the players and teams never agreed to it. Set this to false before ads or a subscription: every quote then stands in front of the sea alone
const PHOTOS = true;
const REST = 6000; // ms: the wait after the visitor took over
const PICTURE = 2400, ALONE = 1200, LATE = 7000; // ms: the words and the picture come first, then the player speaks (sooner when there is no picture). A clip that is not ready after LATE is left out
const colors = Object.fromEntries(topics.map(([id, tone]) => [id, look[tone][0]])) as Record<TopicId, string>;

export default function Hype() {
  const mix = useMix(), moving = useMoving();
  const [pref, setPref] = usePref("hype", { clips: false, mood: "game", style: "", volume: 0.8, links: [] as string[], saved: [] as string[] });
  const [scenes, setScenes] = useState<Scene[]>(() => { const s = auto([]); return [...s, ...auto(s)]; }); // every visit begins with other quotes
  const [i, setI] = useState(0), [shown, setShown] = useState(0), [hand, setHand] = useState(false); // hand = the visitor turned the page: no slow fade
  const [panel, setPanel] = useState<"" | "music" | "search">("");
  const [run, setRun] = useState(true), [held, setHeld] = useState(false); // run = the one play and pause button. held = this quote stays while the music goes on
  const [clip, setClip] = useState(false), [player, setPlayer] = useState<Embed | null>(null); // clip = the player says this quote on YouTube. player = a playlist of the visitor plays in its own player
  const [muted, setMuted] = useState(false), sound = muted ? 0 : pref.volume; // not remembered: a page that opens silent looks broken
  const [said, setSaid] = useState(false); // the clip of a quote that stays has been heard
  const [refused, setRefused] = useState(false); // the browser (iPhone) or the line did not let a clip start by itself: then a button offers it
  const tiny = innerHeight < 600 && innerHeight > innerWidth; // no room there for the 200 px YouTube asks for and the words
  const voices = pref.clips && !tiny && !refused && !muted && !mix.blocked && !player, ours = run && !player; // Spotify and YouTube don't allow another sound with theirs
  const box = useRef<HTMLDivElement>(null), track = useRef<HTMLDivElement>(null);
  const live = useRef({ i: 0, beats: 0, last: 0, own: 0, seen: 0, hold: 0, busy: 0, since: 0, ready: "", stop: false, held: false, voices: true });
  const scene = scenes[i], tint = look[scene.tone];

  const chosen = useRef(false); // the visitor picked music in this visit
  // the music starts with the page
  useEffect(() => {
    void loadOwn();
    setMood((pref.mood in h.moods && pref.mood !== "mine" ? pref.mood : "game") as Mood);
    duck(1); play(true);
    const c = new AbortController(), style = pref.style as Style; // the style of the last visit takes over after the first song, so nobody waits for it
    if (style in styles) ofStyle(style, 0, c.signal).then((r) => { if (!chosen.current) setNet([...tracks.filter((x) => x.st?.includes(style)), ...r.songs], true); }, () => {});
    return () => { c.abort(); pause(true); }; // music belongs to this page only
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, with what was saved
  }, []);
  const first = useRef(true);
  useEffect(() => { if (first.current) first.current = false; else if (ours) play(); else pause(!!player); }, [ours, player]);
  useEffect(() => { if (!clip) duck(1); }, [clip]); // the music gives way only when the clip really sounds (onPlay), not while it loads
  useEffect(() => { setOpen(tint[2]); }, [tint]);
  useEffect(() => { setVolume(sound); }, [sound]);
  useEffect(() => { Object.assign(live.current, { stop: !run || !!panel || clip, held, voices: voices && !said }); }, [run, held, panel, clip, voices, said]);

  const go = useCallback((n: number, byHand = false) => {
    const L = live.current, ts = performance.now();
    L.i = n; L.beats = 0; L.seen = byHand ? 99 : 0; L.busy = ts + 250; L.since = ts;
    setI(n); setShown(byHand ? 99 : 0); setHand(byHand); setClip(false); setSaid(false);
    setScenes((s) => (n < s.length - 5 ? s : [...s, ...after(s)])); // never ends
  }, []);

  // one clock for everything: the beat of the music, or its own quiet count when the music is off
  const state = useRef({ scenes, go });
  useEffect(() => { state.current = { scenes, go }; });
  useEffect(() => {
    let raf = 0, was = performance.now();
    live.current.since = was;
    const tick = (ts: number) => {
      raf = requestAnimationFrame(tick);
      const L = live.current, dt = Math.min(0.25, (ts - was) / 1000); was = ts;
      const heard = beatNow(), s = state.current.scenes[L.i], speaks = L.voices && !!s.q?.v, wait = PHOTOS && s.q?.pic ? PICTURE : ALONE;
      if (speaks && !L.stop && ts > L.hold - REST + wait && ts - L.since > wait && L.ready === s.key) { L.stop = true; setShown(99); setClip(true); return; }
      L.own = heard ?? L.own + dt * 2;
      const plan = timing(s, heard === null ? 120 : speedNow()), n = plan.lines.filter((x) => x <= Math.max(L.beats, (ts - L.since) / 500)).length; // the words never wait for the music
      if (n > L.seen) { L.seen = n; setShown((was) => Math.max(was, n)); }
      const b = Math.floor(L.own);
      if (b === L.last) return;
      L.last = b;
      L.beats++;
      if (!L.stop && !L.held && ts > L.hold && L.beats >= plan.bars * 4 && b % 4 === 0 && (!speaks || ts - L.since > LATE)) state.current.go(L.i + 1);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  // by hand from quote to quote, past the cards between them. Going back holds the quote: you came back to read it
  const walk = (by: number) => {
    const L = live.current, l = state.current.scenes;
    let n = L.i + by;
    while (l[n] && !l[n].q) n += by;
    if (!l[n]) return;
    L.hold = performance.now() + REST;
    setHeld(by < 0); go(n, true);
  };
  const canBack = scenes.slice(0, i).some((s) => s.q);
  // wheel and finger: one push is one quote, up and down or left and right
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
    const down = (e: PointerEvent) => { if (e.pointerType !== "mouse" && e.isPrimary) { from = { x: e.clientX, y: e.clientY, id: e.pointerId }; by = 0; } };
    const move = (e: PointerEvent) => {
      if (from?.id !== e.pointerId) return;
      const x = e.clientX - from.x, y = e.clientY - from.y, side = Math.abs(x) > Math.abs(y); by = side ? x : y;
      live.current.hold = performance.now() + REST;
      tr.style.transform = `translate3d(${side ? x * 0.5 : 0}px, ${side ? 0 : y * 0.5}px, 0)`; tr.dataset.held = "";
    };
    const up = () => { if (!from) return; from = null; delete tr.dataset.held; tr.style.transform = ""; if (Math.abs(by) > 40) walking.current(by < 0 ? 1 : -1); };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    return () => { el.removeEventListener("wheel", wheel); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
  }, []);

  // after a window closes Space is play and pause again, not the button that opened it
  useEffect(() => { if (panel) return; const id = window.setTimeout(() => (document.activeElement as HTMLElement | null)?.blur(), 50); return () => window.clearTimeout(id); }, [panel]);

  const past = scenes.slice(0, i + 1);
  const jump = (next: Scene[], stay = false) => { setPanel(""); const l = [...past, ...next]; setScenes(l); state.current.scenes = l; live.current.hold = 0; setHeld(stay); setRun(true); go(i + 1, true); };
  const toTopic = (id: TopicId | "auto") => jump(id === "auto" ? auto(past) : lap(id, past, true));
  const toQuote = (q: Quote) => jump([one(q)], true); // you picked it: it stays until you go on
  const setMusic = (on: boolean) => { setRun(on); if (on) { setPlayer(null); setClip(false); } };
  const song = (by: 1 | -1) => { setMusic(true); step(by); };
  const toTrack = (tr: Track, from?: Track[], style?: Style) => { chosen.current = true; setMusic(true); setPref({ ...pref, style: style ?? "", ...(!from && { mood: tr.set }) }); playTrack(tr, from); };
  const pickMood = (m: Mood) => { chosen.current = true; setMusic(true); setPref({ ...pref, mood: m, style: "" }); setMood(m); play(); };
  const toLink = (url: string, add = false) => { const e = embed(url); if (e) { setPlayer(e); setClip(false); setRun(true); setPanel(""); } if (e && add) setPref({ ...pref, links: [e.key, ...pref.links.filter((x) => x !== e.key)].slice(0, 20) }); return !!e; };
  const silent = muted || mix.blocked, mute = () => setMuted(!silent); // blocked = the browser wants a first click or key; until then the speaker shows no sound
  const loud = (v: number) => { setMuted(false); setPref({ ...pref, volume: Math.round(Math.min(1, Math.max(0, v)) * 100) / 100 }); };
  const setVoices = () => { setRefused(false); if (pref.clips) setClip(false); setPref({ ...pref, clips: !pref.clips }); };
  const q = scene.q, isSaved = !!q && pref.saved.includes(q.id);
  const save = (id: string) => setPref({ ...pref, saved: pref.saved.includes(id) ? pref.saved.filter((x) => x !== id) : [id, ...pref.saved].slice(0, 300) });
  const seen = panel === "search" ? [...new Set(past.flatMap((s) => s.q ?? []).reverse())].slice(0, 25) : [];

  // the keys people know from YouTube and Spotify
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keys.current = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e) || (e.target as Element).closest?.("dialog, #site-menu")) return;
      const k = e.key.toLowerCase(), slider = (e.target as Element).matches?.("input") && k.startsWith("arrow");
      if (slider || ((e.target as Element).closest?.("button, a") && (k === " " || k === "enter"))) return; // chosen with Tab: the key belongs to that button
      const once: Record<string, () => void> = { " ": () => setRun(!run), k: () => setRun(!run), m: mute, n: () => song(1), b: () => song(-1), v: setVoices, s: () => { if (q) save(q.id); }, l: () => setHeld(!held), h: () => { if (q?.v) { setRun(true); setClip(!clip); setSaid(clip); } }, p: () => setPanel("music"), "/": () => setPanel("search"), a: () => toTopic("auto") };
      const more: Record<string, () => void> = { arrowright: () => walk(1), arrowleft: () => walk(-1), pagedown: () => walk(1), pageup: () => walk(-1), arrowup: () => loud(sound + 0.05), arrowdown: () => loud(sound - 0.05) };
      const act = more[k] ?? once[k] ?? (k.length === 1 && KEYS.includes(k) ? () => toTopic(topics[KEYS.indexOf(k)][0]) : null);
      if (!act) return;
      e.preventDefault();
      if (more[k] || !e.repeat) act();
    };
  });
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, []);
  // a button that was clicked lets go of the keyboard, so Space is play and pause and not that button again
  const letGo = (e: React.MouseEvent) => { if (e.detail && (e.target as Element).closest("button") && !(e.target as Element).closest("dialog")) (document.activeElement as HTMLElement | null)?.blur(); };

  const speed = mix.on ? speedNow() : 120, goes = run && !held && !panel && !clip && !(voices && q?.v);
  const title = player ? h.yours.replace("{name}", h.players[player.by]) : !run ? h.paused : clip ? h.musicWaits : mix.into ? h.mixing.replace("{name}", mix.into.t) : (mix.now ?? mix.next)?.t ?? h.getting;
  return (
    <div className="hype" onClick={letGo} style={{ "--c": tint[0], "--b": tint[1] } as React.CSSProperties}>
      <div className="hype-mid">
      <div ref={box} data-swipe className="hype-stage">
        <Arena color={tint[0]} deep={tint[1]} day={tint[3]} still={!moving} />
        <div ref={track} className="hype-track" data-hand={hand || undefined}>
          {scenes.map((s, n) => n >= i - 1 && n <= i + 1 && (
            <section key={s.key} inert={n !== i} className="hype-scene">
              <SceneView s={s} n={n} on={n === i} shown={n === i ? shown : 99} voice={!!s.q?.v && (voices && !said ? n >= i : clip && n === i)} clip={clip && n === i} run={run} volume={sound}
                hear={!clip && !tiny && (said || !voices)} onHear={() => { setRun(true); setClip(true); }} onReady={() => { live.current.ready = s.key; }} onPlay={() => duck(0)} onPause={() => setRun(false)} onEnd={() => { live.current.hold = 0; if (held) { setClip(false); setSaid(true); } else go(i + 1); }} onFail={() => { live.current.ready = ""; setClip(false); setRefused(true); }} />
            </section>
          ))}
        </div>
        <div className="hype-ctl" role="group" aria-label={h.quotes}>
          <Step icon="chevron" turn="rotate-90" label={h.prevQuote} text={h.prevShort} k="←" run={() => walk(-1)} off={!canBack} />
          <Step icon="heart" label={isSaved ? h.unsave : h.save} text={isSaved ? h.saved : h.saveShort} k="S" run={() => { if (q) save(q.id); }} on={isSaved} off={!q} small />
          <Step icon={held ? "lock" : "unlock"} label={h.stay} text={held ? h.stays : h.stayShort} k="L" run={() => setHeld(!held)} on={held} small />
          <Step icon="chevron" turn="-rotate-90" label={h.nextQuote} text={h.nextShort} k="→" run={() => walk(1)} last />
        </div>
      </div>
      {player && (
        <aside className="hype-player" data-by={player.by} aria-label={h.yours.replace("{name}", h.players[player.by])}>
          <div className="flex items-center gap-2 pl-3"><b className="flex-1 truncate">{h.yours.replace("{name}", h.players[player.by])}</b><button onClick={() => setMusic(true)} className="glow min-h-11 rounded-lg px-3 font-bold text-[var(--c)]">{h.backToOurs}</button></div>
          {player.by === "youtube" ? <YouTube key={player.key} id={player.id} list={player.list} play={run && !clip} volume={sound} title={h.players.youtube} className="hype-frame" />
            : clip ? <p className="hype-frame grid place-items-center p-6 text-center text-muted">{h.playerWaits}</p>
            : <iframe key={player.key} src={player.src} title={h.players[player.by]} allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" className="hype-frame" />}
          <p className="px-3 py-2 text-sm text-muted max-sm:hidden">{player.by === "youtube" ? h.listNote : h.playNote}</p>
        </aside>
      )}
      </div>
      {/* the pictures of the next quotes are fetched before they are needed */}
      <div hidden>{scenes.slice(i + 2, i + 5).map((s) => PHOTOS && s.q?.pic && <Image key={s.key} src={`/faces/${s.q.pic}.webp`} alt="" width={640} height={640} unoptimized loading="eager" />)}</div>

      <HypeTopics topic={scene.auto ? "auto" : scene.topic} colors={colors} photos={PHOTOS} run={goes ? `${(timing(scene, speed).bars * 240) / speed}s` : null} round={i} onPick={toTopic} />

      <div className="hype-bar">
        <span className="contents max-sm:hidden"><Round icon="prev" label={h.before} run={() => song(-1)} k="B" /></span>
        <Round icon={run ? "pause" : "play"} label={run ? h.pause : h.play} run={() => setRun(!run)} k="Space" main />
        <span className="contents max-sm:hidden"><Round icon="next" label={h.skip} run={() => song(1)} k="N" /></span>
        <Round icon={silent ? "mute" : "volume"} label={silent ? h.unmute : h.mute} run={mute} k="M" on={silent} />
        <input type="range" min={0} max={1} step={0.05} value={sound} aria-label={h.volume} onChange={(e) => loud(+e.target.value)} className="mr-2 w-24 accent-[var(--c)] max-lg:hidden" />
        <button onClick={() => setPanel("music")} title={`${h.choose} (P)`} className="hype-choose relative">
          <Icon name="music" className="size-5 shrink-0 text-[var(--c)]" />
          <span className="min-w-0 flex-1"><b className="block truncate leading-tight">{h.choose}</b><span className="block truncate text-sm leading-tight text-muted">{title}</span></span>
          <Icon name="up" className="size-4 shrink-0 max-sm:hidden" /><kbd aria-hidden>P</kbd>
        </button>
        <span className="ml-auto max-sm:hidden" />
        <button role="switch" aria-checked={pref.clips} aria-label={h.voices} title={`${pref.clips ? h.voicesOn : h.voicesOff} (V)`} onClick={setVoices} className="hype-switch relative"><Icon name="voice" className="size-5 shrink-0" /><span className="max-md:hidden">{h.voices}</span><i aria-hidden /><kbd aria-hidden>V</kbd></button>
        <button onClick={() => setPanel("search")} aria-label={h.find} title={`${h.find} (/)`} className="glow relative flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-lg font-bold lg:px-3"><Icon name="search" className="size-5" /><span className="max-lg:hidden">{h.find}</span><kbd aria-hidden>/</kbd></button>
      </div>
      {panel === "music" && <HypeMusic mood={player ? "mine" : mix.mood} onMood={pickMood} onMusic={setMusic} onSkip={() => song(1)} onTrack={toTrack} style={pref.style in styles ? (pref.style as Style) : null} links={pref.links} onLink={toLink} onUnlink={(k) => { setPref({ ...pref, links: pref.links.filter((x) => x !== k) }); if (player?.key === k) setMusic(true); }} active={player?.key} volume={sound} onVolume={loud} color={tint[0]} onClose={() => setPanel("")} />}
      {panel === "search" && <HypeSearch saved={pref.saved.flatMap((x) => byId.get(x) ?? [])} seen={seen} onSave={save} onPick={toQuote} onTopic={toTopic} onClose={() => setPanel("")} />}
    </div>
  );
}

function Step({ icon, turn = "", label, text, k, run, on, off, small, last }: { icon: IconName; turn?: string; label: string; text: string; k: string; run: () => void; on?: boolean; off?: boolean; small?: boolean; last?: boolean }) {
  return <button onClick={run} disabled={off} aria-label={label} aria-pressed={small ? !!on : undefined} data-small={small || undefined} className={`hype-step ${last ? "flex-row-reverse" : ""}`}><Icon name={icon} className={`size-5 shrink-0 ${turn} ${icon === "heart" && on ? "fill-current" : ""}`} /><span>{text}</span><kbd aria-hidden>{k}</kbd></button>;
}

function Round({ icon, label, run, k, main, on }: { icon: IconName; label: string; run: () => void; k: string; main?: boolean; on?: boolean }) {
  return <button onClick={run} aria-label={label} title={`${label} (${k})`} aria-keyshortcuts={k} className={`glow relative grid size-11 shrink-0 place-items-center rounded-full ${main ? "bg-text text-bg" : on ? "bg-red-600 text-white" : "text-text"}`}><Icon name={icon} className="size-5" /><kbd aria-hidden>{k}</kbd></button>;
}

type View = { s: Scene; n: number; on: boolean; shown: number; voice: boolean; clip: boolean; run: boolean; volume: number; hear: boolean; onHear: () => void; onReady: () => void; onPlay: () => void; onPause: () => void; onEnd: () => void; onFail: () => void };
// voice = the clip is there, ready and silent, behind the scenes. clip = the picture has given way to it
function SceneView({ s, n, on, shown, voice, clip, run, volume, hear, onHear, onReady, onPlay, onPause, onEnd, onFail }: View) {
  const q = s.q, go = clip && run, [ran, setRan] = useState(false), plays = go && ran; // the picture stays until the clip really plays
  if (ran && !clip) setRan(false);
  if (!q) {
    const c = h.topics[s.topic];
    return (
      <div className="hype-in hype-card" data-on={on || undefined}>
        <h2 className="display hype-name" style={{ "--w": Math.max(7, c.name.length) } as React.CSSProperties}>{c.name}</h2>
        <p className="say-line mt-2 max-w-[40ch] text-balance text-2xl font-semibold md:text-4xl short:mt-1 short:text-xl" data-wait={shown < 1 || undefined}>{c.line}</p>
      </div>
    );
  }
  const p = PHOTOS && q.pic ? photo[q.pic] : null, side = !!p || voice, tallScreen = innerHeight > innerWidth;
  const role = (q.r ? h.coach : h.player).replace("{team}", q.team || h.games[q.g || "fgc"]).trim();
  return (
    <figure data-flip={n % 2 === 0 || undefined} data-voice={voice || undefined} className={`hype-in ${side ? "hype-pic" : "hype-big"}`} data-on={on || undefined}>
      {p && <div className="hype-shot" data-gone={plays || undefined} style={{ "--r": p.r } as React.CSSProperties}><Image src={`/faces/${q.pic}.webp`} alt={p.cap} width={640} height={640} unoptimized priority={on} loading="eager" draggable={false} /></div>}
      {voice && q.v && <div className="hype-clip" data-on={plays || undefined} data-load={(go && !plays) || undefined}><YouTube clip id={q.v[0]} from={q.v[1]} to={q.v[2]} play={go} volume={volume} title={`${q.who}, YouTube`} onReady={onReady} onPlay={() => { setRan(true); onPlay(); }} onPause={onPause} onEnd={onEnd} onError={onFail} /></div>}
      <div className="hype-words">
        <blockquote><FitText parts={q.l} tall={tallScreen ? (side ? 0.5 : 1) : side ? 0.42 : 0.3} room="var(--room)" at={shown - 1} hot="hype-hot" /></blockquote>
        <div className="hype-foot">
          <figcaption className="hype-who">
            <p className="display hype-tag">{q.who}</p>
            <div className="hype-info">
              <p className="font-semibold leading-tight max-sm:text-sm max-sm:leading-tight md:text-lg md:leading-tight short:text-sm">{[...new Set([role, q.team && q.g && h.games[q.g]])].filter(Boolean).join(", ")}</p>
              {q.n && <p className="font-semibold leading-tight text-[var(--c)] max-sm:text-sm max-sm:leading-tight short:text-sm">{q.n}</p>}
              <p className="flex flex-wrap gap-x-4 text-sm text-text/75">
                <a href={q.u} target="_blank" rel="noopener noreferrer" className="underline decoration-white/30 underline-offset-4 hover:text-text">{q.fan ? `${h.fan}: ${q.s}` : h.source.replace("{s}", q.s)}</a>
                {p && <a href={p.url} target="_blank" rel="noopener noreferrer" className="underline decoration-white/30 underline-offset-4 hover:text-text">{h.photo.replace("{by}", p.by)}</a>}
              </p>
            </div>
          </figcaption>
          {q.v && go && !plays && <p role="status" className="hype-hear">{h.clipLoads}</p>}
          {q.v && hear && <button onClick={onHear} title={`${h.hearNote} (H)`} className="hype-hear"><Icon name="voice" className="size-5" />{h.hear.replace("{name}", q.who)}</button>}
        </div>
      </div>
    </figure>
  );
}
