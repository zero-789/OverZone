"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import faces from "@/data/faces.json";
import { t } from "@/lib/i18n";
import { ofMood, ofStyle, search, styles, type Style } from "@/lib/audius";
import { embed } from "@/lib/embeds";
import { hear, setNet, tracks, useMix, type Mood, type Pages, type Track } from "@/lib/mix";
import { addOwn, removeOwn, useOwn } from "@/lib/ownSongs";
import Dialog from "./Dialog";
import Icon from "./Icons";

const h = t.hype, CC = "https://creativecommons.org/licenses/by/";
const link = "underline decoration-line underline-offset-4 hover:text-text";

// the song that plays now, moving with its own sound
function Live() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bin = new Uint8Array(256), bar = [...ref.current!.children] as HTMLElement[];
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const on = hear(bin);
      bar.forEach((b, i) => { b.style.transform = `scaleY(${on ? Math.max(0.04, (bin[1 + Math.floor((i / bar.length) ** 1.6 * 110)] / 255) ** 1.8).toFixed(3) : 0.04})`; });
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <div ref={ref} aria-hidden className="song-live">{Array.from({ length: 36 }, (_, i) => <i key={i} />)}</div>;
}

const names = (x: Track) => `${x.t} ${x.a ?? ""} ${(x.st ?? []).map((k) => h.styles[k as Style]).join(" ")}`.toLowerCase();
const ours = (q: string) => { const w = q.toLowerCase().split(/\s+/).filter(Boolean); return tracks.filter((x) => w.every((k) => names(x).includes(k))); };

// What a mood, a style or the search finds: our own songs first (they blend on the beat), then Audius, page by page
function useFound(style: Style | null, q: string, mood: string) {
  const [got, setGot] = useState<{ key: string; songs: Track[]; more: boolean; state: "wait" | "ok" | "fail" }>({ key: "", songs: [], more: false, state: "wait" });
  const key = q || style || mood, page = useRef(0), stop = useRef<AbortController | null>(null);
  const load = useCallback((n: number) => {
    stop.current?.abort(); const c = stop.current = new AbortController();
    const mine = q ? ours(q) : tracks.filter((x) => (style ? x.st?.includes(style) : x.set === mood));
    page.current = n;
    setGot((g) => ({ key, songs: n ? g.songs : mine, more: false, state: "wait" }));
    (q ? search(q, n, c.signal) : style ? ofStyle(style, n, c.signal) : ofMood(mood, n, c.signal)).then((r) => {
      if (!c.signal.aborted) setGot((g) => ({ key, songs: [...g.songs, ...r.songs.filter((x) => !g.songs.some((y) => y.id === x.id))], more: r.more, state: "ok" }));
    }, () => { if (!c.signal.aborted) setGot((g) => ({ ...g, more: true, state: "fail" })); });
  }, [key, q, style, mood]);
  useEffect(() => {
    if (!key) return;
    const id = window.setTimeout(() => load(0), q ? 350 : 0); // not for every letter
    return () => { window.clearTimeout(id); stop.current?.abort(); };
  }, [key, q, load]);
  return { ...(got.key === key ? got : { songs: [], more: false, state: "wait" as const }), next: () => load(got.state === "fail" ? page.current : page.current + 1) };
}

type Props = { mood: Mood; onMood: (m: Mood) => void; onMusic: (on: boolean) => void; onSkip: () => void; onTrack: (tr: Track, from?: Track[], style?: Style, more?: Pages) => void; style: Style | null; links: string[]; onLink: (url: string, add?: boolean) => boolean; onUnlink: (key: string) => void; active?: string; volume: number; onVolume: (v: number) => void; color: string; onClose: () => void };
export default function HypeMusic({ mood, onMood, onMusic, onSkip, onTrack, style, links, onLink, onUnlink, active, volume, onVolume, color, onClose }: Props) {
  const own = useOwn(), mix = useMix(), file = useRef<HTMLInputElement>(null), now = mix.now;
  const [tab, setTab] = useState<Mood>(mood), [pick, setPick] = useState(style), [text, setText] = useState(""), [say, setSay] = useState(""), [asked, setAsked] = useState(""), [url, setUrl] = useState("");
  const waits = !!mix.next?.url && mix.next.id !== now?.id && asked === mix.next.id; // picked, and still on its way
  const q = text.trim(), net = !!q || tab === "net", web = net || tab !== "mine", found = useFound(net && !q ? pick : null, q, net || !web ? "" : tab), box = useRef<HTMLInputElement>(null);
  const songs: Track[] = web ? found.songs : own, end = useRef<HTMLButtonElement>(null);
  const sung = useRef(""), listId = q || (net && pick) || tab; // the list the music plays from
  useEffect(() => { if (web && sung.current === listId) setNet(songs); }, [web, songs, listId]); // "More songs" also goes into the music
  const choose = (s: Track) => { setAsked(s.id); if (net || s.url) { sung.current = listId; onTrack(s, songs, net && !q ? pick! : undefined, q ? (n, c) => search(q, n, c) : net ? (n, c) => ofStyle(pick!, n, c) : (n, c) => ofMood(tab, n, c)); } else { sung.current = ""; onTrack(s); } };
  // the end of the list comes near: the next songs are on their way
  const more = web && found.more && found.state === "ok", next = useRef(found.next);
  useEffect(() => { next.current = found.next; });
  useEffect(() => {
    if (!more) return;
    const w = new IntersectionObserver((e) => { if (e[0].isIntersecting) next.current(); }, { root: end.current!.closest("dialog"), rootMargin: "600px" });
    w.observe(end.current!);
    return () => w.disconnect();
  }, [more, songs]);
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    const { made, unsaved } = await addOwn([...files]);
    setSay(!made.length ? h.notAudio : unsaved ? h.unsaved : "");
    if (made.length) onTrack(made[0]);
  };
  return (
    <Dialog title={h.songs} onClose={onClose} sheet wide>
      <div style={{ "--c": color } as React.CSSProperties} className="lg:grid lg:grid-cols-[26rem_minmax(0,1fr)] lg:gap-6">
      <div className="self-start lg:sticky lg:top-0">
      <div className="song-now">
        <Live />
        <div className="relative min-w-0 flex-1">
          <p className="display truncate text-2xl leading-tight sm:text-4xl">{now?.t ?? h.getting}</p>
          <p className="truncate font-semibold opacity-90">{mix.into ? h.mixing.replace("{name}", () => mix.into!.t) : waits ? h.loadingSong.replace("{name}", () => mix.next!.t) : now?.a ?? h.moods[mix.mood as keyof typeof h.moods]}</p>
        </div>
        <button onClick={() => onMusic(!mix.on)} aria-label={mix.on ? h.pause : h.play} title={mix.on ? h.pause : h.play} className="glow relative grid size-14 shrink-0 place-items-center rounded-full bg-text text-bg"><Icon name={mix.on ? "pause" : "play"} className="size-6" /></button>
        <button onClick={onSkip} aria-label={h.skip} title={h.skip} className="glow relative grid size-11 shrink-0 place-items-center rounded-full"><Icon name="next" className="size-6" /></button>
      </div>
      <label className="mt-3 flex min-h-11 pointer-coarse:hidden items-center gap-3"><Icon name="volume" className="size-5 shrink-0 text-muted" /><span className="sr-only">{h.volume}</span><input type="range" min={0} max={1} step={0.02} value={volume} onChange={(e) => onVolume(+e.target.value)} className="min-w-0 flex-1 accent-[var(--c)]" /></label>
      <form role="search" className="relative mb-3 mt-1 pointer-coarse:mt-3" onSubmit={(e) => { e.preventDefault(); box.current?.blur(); }}>
        <Icon name="search" className="pointer-events-none absolute start-3.5 top-3.5 size-5 text-muted" />
        <input ref={box} type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder={h.musicHint} aria-label={h.musicSearch} enterKeyHint="search" autoComplete="off" maxLength={80} className="min-h-12 w-full rounded-lg border border-edge bg-bg ps-11 pe-12 text-lg" />
        {text && <button type="button" onClick={() => { setText(""); box.current?.focus(); }} aria-label={h.clear} title={h.clear} className="glow absolute end-0.5 top-0.5 grid size-11 place-items-center rounded-lg text-muted hover:text-text"><Icon name="close" className="size-5" /></button>}
      </form>
      <div hidden={!!q}>
        <div className="song-tabs">
          {(Object.keys(h.moods) as (keyof typeof h.moods)[]).map((m) => (
            <button key={m} data-focus={m === tab || undefined} aria-pressed={m === tab} onClick={() => { setTab(m); if (m !== "mine") onMood(m); }}>{h.moods[m]}</button>
          ))}
        </div>
        <h3 className="display mb-1.5 mt-4 text-xl max-sm:sr-only">{h.stylesTitle}</h3>
        <div className="song-styles max-sm:mt-2">
          {(Object.keys(styles) as Style[]).map((s) => <button key={s} aria-pressed={tab === "net" && s === pick} onClick={() => { setPick(s); setTab("net"); }}>{h.styles[s]}</button>)}
        </div>
      </div>
      </div>
      <div className="min-w-0">
      <p role="status" className="mb-2 mt-3 text-muted lg:mt-0">{!net ? h.moodAbout[tab as keyof typeof h.moodAbout] : found.state === "fail" ? h.netFail : found.state === "wait" && !songs.length ? h.netWait : !songs.length ? h.netNone.replace("{q}", () => q || h.styles[pick!]) : q ? h.netAbout : h.styleAbout.replace("{name}", () => h.styles[pick!])}</p>
      {!net && tab === "mine" && (
        <>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setSay(onLink(url, true) ? "" : h.badLink); }}>
            <input type="text" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder={h.linkHint} aria-label={h.linkLabel} autoComplete="off" className="min-h-12 min-w-0 flex-1 rounded-lg border border-edge bg-bg px-3" />
            <button disabled={!url.trim()} className="glow min-h-12 rounded-lg bg-[var(--c)] px-4 font-bold text-bg disabled:opacity-50">{h.linkAdd}</button>
          </form>
          <p role="status" className="mt-1 text-sm text-accent empty:hidden">{say}</p>
          <p className="mb-3 mt-2 text-sm text-muted">{h.linkNote}</p>
          <ul>
            {links.map((k, n) => { const e = embed(k); return e && (
              <li key={k} className="flex items-center">
                <button aria-pressed={k === active} onClick={() => onLink(k)} className="song"><span className="song-mark"><Icon name={k === active ? "volume" : "play"} className="size-5" /></span><span className="min-w-0"><b className="block text-lg leading-tight">{h.linkName.replace("{by}", () => h.players[e.by]).replace("{n}", String(links.length - n))}</b><span className="block truncate text-sm leading-tight text-muted">{k.replace("https://", "")}</span></span></button>
                <button onClick={() => onUnlink(k)} aria-label={h.remove.replace("{name}", () => k)} className="glow grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:text-text"><Icon name="trash" className="size-5" /></button>
              </li>); })}
          </ul>
          <h3 className="display mb-1 mt-4 text-xl">{h.files}</h3>
        </>
      )}
      <ul>
        {songs.map((s) => (
          <li key={s.id} className="long-row flex items-center">
            <button aria-pressed={s.id === now?.id} onClick={() => choose(s)} className="song">
              <span className="song-mark">{s.id === now?.id && mix.on ? <span className="song-eq" aria-hidden><i /><i /><i /></span> : <Icon name="play" className="size-5" />}</span>
              <span className="min-w-0"><b className="block truncate text-lg leading-tight">{s.t}</b>{s.a && <span className="block truncate text-sm leading-tight text-muted">{s.a}{s.bad && `, ${h.rude}`}{net && !s.url && `, ${h.blends}`}</span>}</span>
            </button>
            {s.link && <a href={s.link} target="_blank" rel="noopener noreferrer" aria-label={h.onAudius.replace("{name}", () => s.t)} title={h.onAudius.replace("{name}", () => s.t)} className="glow grid min-h-11 shrink-0 place-items-center rounded-lg px-2 text-sm text-muted underline decoration-line underline-offset-4 hover:text-text">Audius</a>}
            {s.file && <button onClick={() => void removeOwn(s.id)} aria-label={h.remove.replace("{name}", () => s.t)} className="glow grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:text-text"><Icon name="trash" className="size-5" /></button>}
          </li>
        ))}
        {web && found.state === "wait" && Array.from({ length: songs.length ? 2 : 6 }, (_, n) => <li key={`w${n}`} aria-hidden className="song-wait"><i /><i /></li>)}
      </ul>
      {web && found.more && <button ref={end} onClick={found.next} className="glow mt-2 min-h-11 w-full rounded-lg border border-edge px-3 font-bold">{found.state === "fail" ? h.again : h.moreSongs}</button>}
      {web && <p className="mt-3 text-sm text-muted">{h.netNote} <a href="https://audius.co/legal/privacy-policy" target="_blank" rel="noopener noreferrer" className={link}>{h.netPrivacy}</a>, <a href="https://audius.co/legal/api-terms" target="_blank" rel="noopener noreferrer" className={link}>{h.netTerms}</a>, <a href="https://audius.org/open-music-license.pdf" target="_blank" rel="noopener noreferrer" className={link}>{h.netLicence}</a></p>}
      {!net && tab === "mine" && (
        <>
          <input ref={file} type="file" accept="audio/*" multiple hidden onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
          <button onClick={() => file.current!.click()} className="glow mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-edge px-3 font-bold"><Icon name="plus" className="size-5" />{h.add}</button>
          <p className="mt-2 text-sm text-muted">{h.addNote}</p>
        </>
      )}
      <details className="mt-6 border-t border-line pt-2 text-sm text-muted">
        <summary className="flex min-h-11 cursor-pointer items-center font-bold text-text">{h.credits}</summary>
        <p className="mb-2">{h.creditMusic} <a href="https://www.free-stock-music.com" target="_blank" rel="noopener noreferrer" className={link}>free-stock-music.com</a></p>
        <p className="mb-2">{h.creditClips}</p>
        <ul className="mb-4 leading-relaxed">
          {tracks.map((x) => <li key={x.id}><a href={`https://www.free-stock-music.com/${x.p}`} target="_blank" rel="noopener noreferrer" className={link}>{x.t}</a>, {x.a}, <a href={`${CC}${x.by}/`} target="_blank" rel="noopener noreferrer" className={link}>{h.lic.replace("{v}", () => x.by!)}</a></li>)}
        </ul>
        <p className="mb-2">{h.creditPhotos}</p>
        <ul className="mb-4 leading-relaxed">
          {Object.entries(faces).map(([id, f]) => <li key={id}><a href={f.url} target="_blank" rel="noopener noreferrer" className={link}>{f.cap}</a>, {f.by}, <a href={`${CC}${f.lic}/`} target="_blank" rel="noopener noreferrer" className={link}>{h.lic.replace("{v}", () => f.lic)}</a></li>)}
        </ul>
        <p>{h.creditQuotes}</p>
      </details>
      </div>
      </div>
    </Dialog>
  );
}
