"use client";

import { useEffect, useRef, useState } from "react";
import faces from "@/data/faces.json";
import { t } from "@/lib/i18n";
import { embed } from "@/lib/embeds";
import { hear, tracks, useMix, type Mood, type Track } from "@/lib/mix";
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

type Props = { mood: Mood; onMood: (m: Mood) => void; onMusic: (on: boolean) => void; onSkip: () => void; onTrack: (tr: Track) => void; links: string[]; onLink: (url: string, add?: boolean) => boolean; onUnlink: (key: string) => void; active?: string; volume: number; onVolume: (v: number) => void; color: string; onClose: () => void };
export default function HypeMusic({ mood, onMood, onMusic, onSkip, onTrack, links, onLink, onUnlink, active, volume, onVolume, color, onClose }: Props) {
  const own = useOwn(), mix = useMix(), file = useRef<HTMLInputElement>(null), now = mix.now;
  const [tab, setTab] = useState(mood), [say, setSay] = useState(""), [url, setUrl] = useState("");
  const songs: Track[] = tab === "mine" ? own : tracks.filter((x) => x.set === tab);
  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    const { made, unsaved } = await addOwn([...files]);
    setSay(!made.length ? h.notAudio : unsaved ? h.unsaved : "");
    if (made.length) onTrack(made[0]);
  };
  return (
    <Dialog title={h.songs} onClose={onClose} sheet>
      <div style={{ "--c": color } as React.CSSProperties}>
      <div className="song-now">
        <Live />
        <div className="relative min-w-0 flex-1">
          <p className="display truncate text-3xl leading-tight sm:text-4xl">{now?.t ?? h.getting}</p>
          <p className="truncate font-semibold opacity-90">{mix.mixing && mix.next ? h.mixing.replace("{name}", mix.next.t) : now?.a ?? h.moods[mix.mood]}</p>
        </div>
        <button onClick={() => onMusic(!mix.on)} aria-label={mix.on ? h.pauseMusic : h.playMusic} title={mix.on ? h.pauseMusic : h.playMusic} className="glow relative grid size-14 shrink-0 place-items-center rounded-full bg-text text-bg"><Icon name={mix.on ? "pause" : "play"} className="size-6" /></button>
        <button onClick={onSkip} aria-label={h.skip} title={h.skip} className="glow relative grid size-11 shrink-0 place-items-center rounded-full"><Icon name="next" className="size-6" /></button>
      </div>
      <label className="mt-3 flex min-h-11 items-center gap-3"><Icon name="volume" className="size-5 shrink-0 text-muted" /><span className="sr-only">{h.volume}</span><input type="range" min={0} max={1} step={0.02} value={volume} onChange={(e) => onVolume(+e.target.value)} className="min-w-0 flex-1 accent-[var(--c)]" /></label>
      <div className="song-tabs">
        {(Object.keys(h.moods) as Mood[]).map((m) => (
          <button key={m} data-focus={m === tab || undefined} aria-pressed={m === tab} onClick={() => { setTab(m); if (m !== "mine") onMood(m); }}>{h.moods[m]}</button>
        ))}
      </div>
      <p className="mb-2 mt-3 text-muted">{h.moodAbout[tab]}</p>
      {tab === "mine" && (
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
                <button aria-pressed={k === active} onClick={() => onLink(k)} className="song"><span className="song-mark"><Icon name={k === active ? "volume" : "play"} className="size-5" /></span><span className="min-w-0"><b className="block text-lg leading-tight">{h.linkName.replace("{by}", h.players[e.by]).replace("{n}", String(links.length - n))}</b><span className="block truncate text-sm leading-tight text-muted">{k.replace("https://", "")}</span></span></button>
                <button onClick={() => onUnlink(k)} aria-label={h.remove.replace("{name}", k)} className="glow grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:text-text"><Icon name="trash" className="size-5" /></button>
              </li>); })}
          </ul>
          <h3 className="display mb-1 mt-4 text-xl">{h.files}</h3>
        </>
      )}
      <ul>
        {songs.map((s) => (
          <li key={s.id} className="flex items-center">
            <button aria-pressed={s.id === now?.id} onClick={() => onTrack(s)} className="song">
              <span className="song-mark">{s.id === now?.id && mix.on ? <span className="song-eq" aria-hidden><i /><i /><i /></span> : <Icon name="play" className="size-5" />}</span>
              <span className="min-w-0"><b className="block truncate text-lg leading-tight">{s.t}</b>{s.a && <span className="block truncate text-sm leading-tight text-muted">{s.a}</span>}</span>
            </button>
            {s.file && <button onClick={() => void removeOwn(s.id)} aria-label={h.remove.replace("{name}", s.t)} className="glow grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:text-text"><Icon name="trash" className="size-5" /></button>}
          </li>
        ))}
      </ul>
      {tab === "mine" && (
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
          {tracks.map((x) => <li key={x.id}><a href={`https://www.free-stock-music.com/${x.p}`} target="_blank" rel="noopener noreferrer" className={link}>{x.t}</a>, {x.a}, <a href={`${CC}${x.by}/`} target="_blank" rel="noopener noreferrer" className={link}>{h.lic.replace("{v}", x.by!)}</a></li>)}
        </ul>
        <p className="mb-2">{h.creditPhotos}</p>
        <ul className="mb-4 leading-relaxed">
          {Object.entries(faces).map(([id, f]) => <li key={id}><a href={f.url} target="_blank" rel="noopener noreferrer" className={link}>{f.cap}</a>, {f.by}, <a href={`${CC}${f.lic}/`} target="_blank" rel="noopener noreferrer" className={link}>{h.lic.replace("{v}", f.lic)}</a></li>)}
        </ul>
        <p>{h.creditQuotes}</p>
      </details>
      </div>
    </Dialog>
  );
}
