"use client";

import Image from "next/image";
import { memo, startTransition, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import faces from "@/data/faces.json";
import { lang, t } from "@/lib/i18n";
import { embed, type Embed } from "@/lib/embeds";
import { after, auto, byId, lap, look, one, PHOTOS, remember, timing, topics, type Quote, type Scene, type TopicId } from "@/lib/journey";
import { beatNow, pause, play, playTrack, setMood, setNet, setOpen, setVolume, speedNow, step, tracks, useMix, warm, type Mood, type Pages, type Track } from "@/lib/mix";
import { useMoving } from "@/lib/motion";
import { slowNet } from "@/lib/net";
import { loadOwn } from "@/lib/ownSongs";
import { usePref } from "@/lib/prefs";
import { arm } from "@/lib/sound";
import { typing } from "@/lib/useKeys";
import { byLetter, moves, voices } from "@/lib/voices";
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
const REST = 6000; // ms: the wait after the visitor took over
const colors = Object.fromEntries(topics.map(([id, tone]) => [id, look[tone][0]])) as Record<TopicId, string>;

export default function Hype() {
  const mix = useMix(), moving = useMoving();
  const [pref, setPref] = usePref("hype", { mood: "game", style: "", volume: 1, links: [] as string[], saved: [] as string[] });
  const [scenes, setScenes] = useState<Scene[]>(() => { const s = auto([]); return [...s, ...auto(s)]; }); // every visit begins with other quotes
  const [i, setI] = useState(0), [shown, setShown] = useState(0), [hand, setHand] = useState(false); // hand = the visitor turned the page: no slow fade
  const [panel, setPanel] = useState<"" | "music" | "search">("");
  const [run, setRun] = useState(true), [held, setHeld] = useState(false); // run = the one play and pause button. held = this quote stays while the music goes on
  const [player, setPlayer] = useState<Embed | null>(null); // player = a playlist of the visitor plays in its own player
  const [music, setOn] = useState(false), [asked, setAsked] = useState(false); // every visit begins silent (mohammed's rule), the visitor turns the music on. asked = they did
  const [touch] = useState(() => matchMedia("(pointer: coarse)").matches), sound = !music ? 0 : touch ? 1 : pref.volume;
  const ours = run && music && !player; // Spotify and YouTube don't allow another sound with theirs
  const box = useRef<HTMLDivElement>(null), track = useRef<HTMLDivElement>(null);
  const live = useRef({ i: 0, beats: 0, last: 0, own: 0, seen: 0, hold: 0, busy: 0, since: 0, stop: false, held: false });
  const [turn, setTurn] = useState(0); // counts the picks, so the same section plays its moment again
  const scene = scenes[i], tint = look[scene.tone];

  const [hint, setHint] = useState(touch); // a page cannot read how loud the phone is, so it says it once
  useEffect(() => { if (!hint || !mix.on || !mix.now) return; const id = window.setTimeout(() => setHint(false), 6000); return () => window.clearTimeout(id); }, [hint, mix.on, mix.now]);

  const chosen = useRef(false); // the visitor picked music in this visit
  // gets the music ready, without a sound
  useEffect(() => {
    void loadOwn();
    setMood((pref.mood in h.moods && pref.mood !== "mine" ? pref.mood : "game") as Mood);
    if (!slowNet()) warm();
    const c = new AbortController(), style = pref.style as Style; // the style of the last visit takes over after the first song, so nobody waits for it
    if (style in styles) ofStyle(style, 0, c.signal).then((r) => { if (!chosen.current) setNet([...tracks.filter((x) => x.st?.includes(style)), ...r.songs], (n, s) => ofStyle(style, n, s)); }, () => {});
    return () => { c.abort(); pause(true); }; // music belongs to this page only
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, with what was saved
  }, []);
  const first = useRef(true);
  useEffect(() => { if (first.current) first.current = false; else if (ours) play(); else pause(!!player); }, [ours, player]);
  useEffect(() => { setOpen(tint[2]); }, [tint]);
  useEffect(() => { setVolume(sound); }, [sound]);
  useEffect(() => { Object.assign(live.current, { stop: !run || !!panel, held }); }, [run, held, panel]);

  const go = useCallback((n: number, byHand = false) => {
    const L = live.current, ts = performance.now();
    L.i = n; L.beats = 0; L.seen = byHand ? 99 : 0; L.busy = ts + 250; L.since = ts;
    setI(n); setShown(byHand ? 99 : 0); setHand(byHand);
    setScenes((s) => (n < s.length - 5 ? s : [...s, ...after(s)])); // never ends
  }, []);

  useEffect(() => { remember(scene); }, [scene]); // the next visit brings others
  // one clock for everything: the beat of the music, or its own quiet count when the music is off
  const state = useRef({ scenes, go });
  useEffect(() => { state.current = { scenes, go }; });
  useEffect(() => {
    let raf = 0, was = performance.now();
    live.current.since = was;
    const tick = (ts: number) => {
      raf = requestAnimationFrame(tick);
      const L = live.current, dt = Math.min(0.25, (ts - was) / 1000); was = ts;
      const heard = beatNow(), s = state.current.scenes[L.i];
      L.own = heard ?? L.own + dt * 2;
      const plan = timing(s, heard === null ? 120 : speedNow()), n = plan.lines.filter((x) => x <= Math.max(L.beats, (ts - L.since) / 500)).length; // the words never wait for the music
      if (n > L.seen) { L.seen = n; setShown((was) => Math.max(was, n)); }
      const b = Math.floor(L.own);
      if (b === L.last) return;
      L.last = b;
      L.beats++;
      if (!L.stop && !L.held && ts > L.hold && L.beats >= plan.bars * 4 && b % 4 === 0) state.current.go(L.i + 1);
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
  // the next quote is built after this one has come in, so turning the page has nothing else to do
  const [built, setBuilt] = useState(1);
  useEffect(() => { const id = window.setTimeout(() => startTransition(() => setBuilt(i + 1)), 1300); return () => window.clearTimeout(id); }, [i]);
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
  const toTopic = (id: TopicId | "auto") => { setTurn(turn + 1); jump(id === "auto" ? auto(past) : lap(id, past, true)); };
  const toQuote = (q: Quote) => jump([one(q)], true); // you picked it: it stays until you go on
  const wish = (on: boolean) => { setOn(on); if (!on) return; arm(); setAsked(true); if (!touch && pref.volume < 0.05) setPref({ ...pref, volume: 0.5 }); }; // arm: iPhones want the sound started inside the tap
  const setMusic = (on: boolean) => { setRun(on); if (on) { setPlayer(null); wish(true); } };
  const song = (by: 1 | -1) => { setMusic(true); step(by); };
  const toTrack = (tr: Track, from?: Track[], style?: Style, more?: Pages) => { chosen.current = true; setMusic(true); setPref({ ...pref, style: style ?? "", ...(!from && { mood: tr.set }) }); playTrack(tr, from, more); };
  const pickMood = (m: Mood) => { chosen.current = true; setMusic(true); setPref({ ...pref, mood: m, style: "" }); setMood(m); play(); };
  const toLink = (url: string, add = false) => { const e = embed(url); if (e) { setPlayer(e); setRun(true); setOn(true); setPanel(""); } if (e && add) setPref({ ...pref, links: [e.key, ...pref.links.filter((x) => x !== e.key)].slice(0, 20) }); return !!e; };
  const silent = !music || mix.blocked, mute = () => { if (silent && !player) setRun(true); wish(silent); }; // blocked = the browser wants a click or key first
  const loud = (v: number) => { if (v < 0.03) return setOn(false); arm(); setOn(true); setAsked(true); setPref({ ...pref, volume: Math.round(Math.min(1, Math.max(0, v)) * 100) / 100 }); };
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
      const once: Record<string, () => void> = { " ": () => setRun(!run), k: () => setRun(!run), m: mute, n: () => song(1), b: () => song(-1), s: () => { if (q) save(q.id); }, l: () => setHeld(!held), h: () => { if (q?.v) window.open(moment(q.v), "_blank", "noopener"); }, p: () => setPanel("music"), "/": () => setPanel("search"), a: () => toTopic("auto") };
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

  const speed = mix.on ? speedNow() : 120, goes = run && !held && !panel;
  const title = player ? h.yours.replace("{name}", () => h.players[player.by]) : !run ? h.paused : !music ? h.off : mix.into ? h.mixing.replace("{name}", () => mix.into!.t) : (mix.now ?? mix.next)?.t ?? h.getting;
  return (
    <div className="hype" onClick={letGo} style={{ "--c": tint[0], "--b": tint[1] } as React.CSSProperties}>
      <div className="hype-mid">
      <div ref={box} data-swipe className="hype-stage">
        <Arena color={tint[0]} deep={tint[1]} day={tint[3]} still={!moving} topic={scene.topic} turn={turn} />
        <div ref={track} className="hype-track" data-hand={hand || undefined}>
          {scenes.map((s, n) => n >= i - 1 && n <= Math.max(i, Math.min(built, i + 1)) && (
            <section key={s.key} inert={n !== i} className="hype-scene">
              <SceneView s={s} n={n} on={n === i} shown={n === i ? shown : 99} />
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
        <aside className="hype-player" data-by={player.by} aria-label={h.yours.replace("{name}", () => h.players[player.by])}>
          <div className="flex items-center gap-2 ps-3"><b className="flex-1 truncate">{h.yours.replace("{name}", () => h.players[player.by])}</b><button onClick={() => setMusic(true)} className="glow min-h-11 rounded-lg px-3 font-bold text-[var(--c)]">{h.backToOurs}</button></div>
          {player.by === "youtube" ? <YouTube key={player.key} id={player.id} list={player.list} play={run} volume={sound} title={h.players.youtube} className="hype-frame" />
            : <iframe key={player.key} src={player.src} title={h.players[player.by]} allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" className="hype-frame" />}
          <p className="px-3 py-2 text-sm text-muted max-sm:hidden">{player.by === "youtube" ? h.listNote : h.playNote}</p>
        </aside>
      )}
      </div>
      {/* the pictures of the next quotes are fetched before they are needed */}
      <div hidden>{scenes.slice(i + 2, i + 5).map((s) => PHOTOS && s.q?.pic && <Image key={s.key} src={`/faces/${s.q.pic}.webp`} alt="" width={640} height={640} unoptimized loading="eager" />)}</div>

      <HypeTopics topic={scene.auto ? "auto" : scene.topic} colors={colors} photos={PHOTOS} run={goes ? `${(timing(scene, speed).bars * 240) / speed}s` : null} round={i} onPick={toTopic} />

      <div className="hype-bar">
        <span dir="ltr" className="flex items-center gap-[inherit]">
          <span className="contents max-sm:hidden"><Round icon="prev" label={h.before} run={() => song(-1)} k="B" /></span>
          <Round icon={run ? "pause" : "play"} label={run ? h.pause : h.play} run={() => setRun(!run)} k="Space" main />
          <span className="contents max-sm:hidden"><Round icon="next" label={h.skip} run={() => song(1)} k="N" /></span>
        </span>
        <Round icon={silent ? "mute" : "volume"} label={silent ? h.unmute : h.mute} run={mute} k="M" on={silent && asked} />
        <input type="range" min={0} max={1} step={0.05} value={sound} aria-label={h.volume} onChange={(e) => loud(+e.target.value)} className="me-2 w-24 accent-[var(--c)] max-lg:hidden" />
        <button onClick={() => setPanel("music")} title={`${h.choose} (P)`} className="hype-choose relative">
          <Icon name="music" className="size-5 shrink-0 text-[var(--c)]" />
          <span className="min-w-0 flex-1"><b className="block truncate leading-tight">{h.choose}</b><span className="block truncate text-sm leading-tight text-muted">{title}</span></span>
          <Icon name="up" className="size-4 shrink-0 max-sm:hidden" /><kbd aria-hidden>P</kbd>
        </button>
        <span className="ms-auto max-sm:hidden" />
        <button onClick={() => setPanel("search")} aria-label={h.find} title={`${h.find} (/)`} className="glow relative flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-lg font-bold lg:px-3"><Icon name="search" className="size-5" /><span className="max-lg:hidden">{h.find}</span><kbd aria-hidden>/</kbd></button>
      </div>
      {/* in the empty middle of the top bar, so it covers nothing */}
      {!player && run && !panel && (silent ? !asked || mix.blocked : hint && mix.now) && createPortal(<button onClick={silent ? mute : () => setHint(false)} style={{ "--c": tint[0] } as React.CSSProperties} className="hype-note"><Icon name={silent ? "mute" : "volume"} className="size-4" />{mix.blocked ? h.silent : silent ? h.turnOn : h.turnUp}</button>, document.body)}
      {panel === "music" && <HypeMusic mood={player ? "mine" : mix.mood} onMood={pickMood} onMusic={setMusic} onSkip={() => song(1)} onTrack={toTrack} style={pref.style in styles ? (pref.style as Style) : null} links={pref.links} onLink={toLink} onUnlink={(k) => { setPref({ ...pref, links: pref.links.filter((x) => x !== k) }); if (player?.key === k) setMusic(true); }} active={player?.key} volume={sound} onVolume={loud} color={tint[0]} onClose={() => setPanel("")} />}
      {panel === "search" && <HypeSearch saved={pref.saved.flatMap((x) => byId.get(x) ?? [])} seen={seen} onSave={save} onPick={toQuote} onTopic={toTopic} onClose={() => setPanel("")} />}
    </div>
  );
}

function Step({ icon, turn = "", label, text, k, run, on, off, small, last }: { icon: IconName; turn?: string; label: string; text: string; k: string; run: () => void; on?: boolean; off?: boolean; small?: boolean; last?: boolean }) {
  return <button onClick={run} disabled={off} aria-label={label} aria-pressed={small ? !!on : undefined} data-small={small || undefined} className={`hype-step ${last ? "flex-row-reverse" : ""}`}><Icon name={icon} className={`size-5 shrink-0 ${turn} ${icon === "heart" && on ? "fill-current" : ""}`} /><span>{text}</span><kbd aria-hidden>{k}</kbd></button>;
}

function Round({ icon, label, run, k, main, on }: { icon: IconName; label: string; run: () => void; k: string; main?: boolean; on?: boolean }) {
  const seen = k === "Space" ? t.keys.words.space : k;
  return <button onClick={run} aria-label={label} title={`${label} (${seen})`} aria-keyshortcuts={k} className={`glow relative grid size-11 shrink-0 place-items-center rounded-full ${main ? "bg-text text-bg" : on ? "bg-red-600 text-white" : "text-text"}`}><Icon name={icon} className="size-5" /><kbd aria-hidden>{seen}</kbd></button>;
}

const moment = ([id, from]: NonNullable<Quote["v"]>) => `https://www.youtube.com/watch?v=${id}&t=${Math.floor(from)}s`; // where the player says it. No YouTube player on this page: it showed other videos, and nothing may cover that
const names = Object.fromEntries(topics.map(([id]) => [id, [h.topics[id].name]])) as Record<TopicId, string[]>;
const poster = Object.fromEntries(topics.map(([id]) => [id, { ...voices[id], max: "18rem" }])) as typeof voices; // the name of a section stands as large as it can
const SceneView = memo(function SceneView({ s, n, on, shown }: { s: Scene; n: number; on: boolean; shown: number }) {
  const q = s.q, list = moves[s.topic], move = q ? list[n % list.length] : list[0], letters = byLetter.has(move) && (!!q || lang() !== "ar"); // Arabic letters hold on to each other: words move whole
  if (!q) {
    const c = h.topics[s.topic];
    return (
      <div className="hype-in hype-card" data-v={s.topic} data-m={move} data-on={on || undefined}>
        <h2 className="hype-name"><FitText parts={names[s.topic]} tall={0.3} room="48cqh" voice={poster[s.topic]} letters={letters} /></h2>
        <p className="hype-sub mt-4 max-w-[40ch] text-balance text-2xl font-semibold md:text-4xl short:mt-1 short:text-xl" data-wait={shown < 1 || undefined}>{c.line}</p>
      </div>
    );
  }
  const p = PHOTOS && q.pic ? photo[q.pic] : null, side = !!p, tallScreen = innerHeight > innerWidth;
  const role = (q.r ? h.coach : h.player).replace("{team}", () => q.team || h.games[q.g || "fgc"]).trim();
  return (
    <figure data-flip={n % 2 === 0 || undefined} data-v={s.topic} data-m={move} className={`hype-in ${side ? "hype-pic" : "hype-big"}`} data-on={on || undefined}>
      {p && <div className="hype-shot" style={{ "--r": p.r } as React.CSSProperties}><Image src={`/faces/${q.pic}.webp`} alt={p.cap} width={640} height={640} unoptimized priority={on} loading="eager" draggable={false} /></div>}
      <div className="hype-words">
        <blockquote dir="ltr" lang="en"><FitText parts={q.l} tall={tallScreen ? (side ? 0.5 : 1) : side ? 0.42 : 0.3} room="var(--room)" voice={voices[s.topic]} letters={letters} at={shown - 1} hot="hype-hot" /></blockquote>
        <div className="hype-foot">
          <figcaption className="hype-who">
            <p className="display hype-tag">{q.who}</p>
            <div className="hype-info">
              <p className="font-semibold leading-tight max-sm:text-sm max-sm:leading-tight md:text-lg md:leading-tight short:text-sm">{[...new Set([role, q.team && q.g && h.games[q.g]])].filter(Boolean).join(", ")}</p>
              {q.n && <p className="font-semibold leading-tight text-[var(--c)] max-sm:text-sm max-sm:leading-tight short:text-sm">{q.n}</p>}
              <p className="flex flex-wrap gap-x-4 text-sm text-text/75">
                <a href={q.u} target="_blank" rel="noopener noreferrer" className="underline decoration-white/30 underline-offset-4 hover:text-text">{q.fan ? `${h.fan}: ${q.s}` : h.source.replace("{s}", () => q.s)}</a>
                {p && <a href={p.url} target="_blank" rel="noopener noreferrer" className="underline decoration-white/30 underline-offset-4 hover:text-text">{h.photo.replace("{by}", () => p.by)}</a>}
              </p>
            </div>
          </figcaption>
          {q.v && <a href={moment(q.v)} target="_blank" rel="noopener noreferrer" title={`${h.hearNote} (H)`} className="hype-hear"><Icon name="voice" className="size-5" />{h.hear.replace("{name}", () => q.who)}</a>}
        </div>
      </div>
    </figure>
  );
});
