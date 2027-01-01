"use client";

import Link from "@/components/Link";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { cloudGet, cloudKeys, cloudRemove, cloudWho } from "@/lib/cloud";
import { choose, connect, driveReady, mineOn, warm, watchDrive } from "@/lib/gdrive";
import { locale, t } from "@/lib/i18n";
import { useKept } from "@/lib/store";
import { YtDeck, embedSrc, isEmbed, readLink, srcOf, driveOn } from "@/lib/tape";
import type { UnitKind } from "@/lib/units";
import { FRAME_H, FRAME_W, Moment, Rect, Review, frameAt, frameOf, fresh, inTape, isReview, layout, reviewKey, seats } from "@/lib/vod";
import Icon from "./Icons";
import { useKeyText, useTip } from "./Keymap";
import { FloatWin, IconBtn, chip, useAside } from "./MapUi";
import PlayerBar, { canSetVolume, fmtTime } from "./PlayerBar";
import { uid } from "./Drawing";
import type { Board } from "./useBoard";
import { Vods, speeds, useVods } from "./useVods";
import VideoBoard, { Bars, Frame, Place } from "./VideoBoard";
import VodScene, { colors } from "./VodScene";

const space = { w: 2 * FRAME_W, h: 2 * FRAME_H };
const whole: Rect = { x: 0, y: 0, ...space };
const frames = [0, 1, 2, 3].map(frameOf); // made once: useBoard wants the same objects
const LOOSE = "live"; // drawings that belong to no bookmark
type Urls = (string | null)[];
// The files opened on this visit, so a look at Maps does not close them. Only addresses: the videos stay on the disk
const tapes = new Map<string, Urls>();
const none: Urls = [null, null, null, null];
const nameOf = (r: Review, i: number) => r.players[i].name || t.vod.player.replace("{n}", String(i + 1));
const dayOf = (at: number) => t.vod.untitled.replace("{date}", () => new Date(at).toLocaleDateString(locale(undefined), { dateStyle: "medium" }));
const video = "video/*,.mkv,.mov,.m4v";
const isMine = (link?: string) => !!link?.startsWith("mine:"); // from their own Google Drive: plays once Google said yes on this visit

// Your own recordings of one match, up to four at once: /feed/vod shows your reviews, ?r=<id> opens one
export default function VodReview() {
  const id = useSearchParams().get("r");
  const [first, setFirst] = useState<{ id: string; files: File[]; links: string[] } | null>(null);
  const start = (files: File[], links: string[]) => {
    const next = uid();
    setFirst({ id: next, files, links });
    window.history.pushState(null, "", `/feed/vod?r=${next}`);
  };
  return id && isReview(reviewKey(id)) ? <Room key={id} id={id} first={first?.id === id ? first : undefined} /> : <Lobby onFiles={(l) => start(l, [])} onLinks={(l) => start([], l)} />;
}

function PickFiles({ onFiles, className, multiple = true, label, children }: { onFiles: (files: File[]) => void; className: string; multiple?: boolean; label?: string; children: React.ReactNode }) {
  return (
    <label className={`${className} cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent`} data-tip={label}>
      {children}
      <input type="file" accept={video} multiple={multiple} aria-label={label} onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; if (l.length) onFiles(l); }} className="sr-only" />
    </label>
  );
}
const dropFiles = (go: (files: File[]) => void) => ({
  onDragOver: (e: React.DragEvent) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); },
  onDrop: (e: React.DragEvent) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); go([...e.dataTransfer.files]); },
});

// Paste one link or several at once: they open by themselves
function LinkBox({ onLinks, small }: { onLinks: (links: string[]) => void; small?: boolean }) {
  const [text, setText] = useState(""), [err, setErr] = useState(""), id = useId();
  const go = (raw: string) => {
    const found = raw.split(/\s+/).filter(Boolean).map(readLink), bad = found.find((x) => "no" in x);
    if (!found.length || bad) { setErr(t.vod[bad && "no" in bad ? bad.no : "badLink"]); return false; }
    onLinks(found.flatMap((x) => ("link" in x ? [x.link] : [])));
    setText(""); setErr("");
    return true;
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); go(text); }} className={small ? "w-full" : "mt-7 max-w-xl"}>
      <label htmlFor={id} className={small ? "sr-only" : "block font-semibold"}>{t.vod.link}</label>
      <div className={`flex gap-2 ${small ? "" : "mt-2"}`}>
        <input id={id} type="text" value={text} inputMode="url" autoComplete="off" spellCheck={false} dir="ltr" placeholder={small ? t.vod.link : "https://youtu.be/..."}
          onChange={(e) => { setText(e.target.value); setErr(""); }}
          onPaste={(e) => { const raw = e.clipboardData.getData("text").trim(); if (raw.split(/\s+/).every((x) => "link" in readLink(x)) && go(raw)) e.preventDefault(); }}
          className={`min-w-0 flex-1 rounded-lg border border-edge bg-bg px-3 text-text outline-none placeholder:text-muted focus:border-accent ${small ? "h-9 text-sm" : "h-11"}`} />
        <button className={`rounded-lg border border-edge px-3 font-bold hover:border-accent hover:text-accent ${small ? "h-9 text-sm" : "h-11"}`}>{t.vod.addLink}</button>
      </div>
      {!small && <p className="mt-2 text-sm text-pretty text-muted">{t.vod.linkHelp} {driveOn && !(mineOn && cloudWho().google) && t.vod.driveHelp}</p>}
      <p role="status" className={err ? "mt-2 text-sm font-bold text-red-400" : "sr-only"}>{err}</p>
    </form>
  );
}

// Who logged in with Google opens their own Drive. Everybody else pastes a link to a shared video.
// Without onLinks the videos were picked before, and only Google's yes is missing
function DriveButton({ onLinks, small }: { onLinks?: (links: string[]) => void; small?: boolean }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(false), who = cloudWho();
  const add = useRef(onLinks); // the page goes on while the file window is open
  useEffect(() => { add.current = onLinks; });
  const show = mineOn && who.google;
  useEffect(() => { if (show) warm().catch(() => {}); }, [show]);
  if (!show) return null;
  const go = async () => {
    setBusy(!onLinks); setErr(false); // the file window can be closed without a word, so the button stays usable
    try {
      if (!onLinks) await connect(who.email);
      else { const ids = await choose(who.email); if (ids.length) add.current?.(ids.map((id) => `mine:${id}`)); }
    } catch (e) { setErr(!/popup_closed|access_denied/.test((e as Error).message)); }
    setBusy(false);
  };
  return (
    <span className={small ? "pointer-events-auto block" : "contents"}>
      <button type="button" onClick={() => void go()} disabled={busy} className={`inline-flex items-center justify-center gap-2 rounded-lg border border-edge bg-panel font-bold hover:border-accent hover:text-accent disabled:opacity-60 ${small ? "min-h-11 w-full px-3 text-sm" : "min-h-14 px-5"}`}>
        <Icon name="folder" className="size-5 shrink-0" /> {onLinks ? t.vod.driveMine : t.vod.driveOpen}
      </button>
      <span role="status" className={err ? "mt-2 block w-full text-sm font-bold text-red-400" : "sr-only"}>{err ? t.vod.driveFail : ""}</span>
    </span>
  );
}

function Lobby({ onFiles, onLinks }: { onFiles: (files: File[]) => void; onLinks: (links: string[]) => void }) {
  const read = () => cloudKeys("vod:").filter(isReview).map((key) => ({ key, id: key.slice(4), ...(cloudGet(key) as { v: Review }).v })).sort((a, b) => b.at - a.at);
  const [list, setList] = useState(read), [sure, setSure] = useState("");
  const remove = async (key: string) => {
    if (sure !== key) return setSure(key);
    if (await cloudRemove(key)) { await cloudRemove(`${key}:board:history`); setList(read()); }
    setSure("");
  };
  return (
    <div className="h-full overflow-y-auto" {...dropFiles(onFiles)}>
      <div className="grid min-h-full lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] short:sm:grid-cols-2">
      <div className="flex items-center bg-panel/40 lg:order-last lg:p-8 short:sm:order-last short:sm:p-4"><VodScene stacked /></div>
      <div className="flex w-full flex-col justify-center gap-10 px-4 py-10 md:px-10 max-sm:py-6 short:gap-6 short:py-6">
        <div>
          <Link href="/feed" className="inline-flex min-h-11 items-center gap-1 text-muted hover:text-text"><Icon name="prev" className="size-4 rtl:-scale-x-100" /> {t.feed.title}</Link>
          <h1 className="display mt-2 text-5xl leading-none max-sm:text-4xl">{t.vod.title}</h1>
          <p className="mt-3 text-pretty text-muted md:text-lg">{t.vod.about}</p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <PickFiles onFiles={onFiles} className="cta">{t.vod.choose}</PickFiles>
            <DriveButton onLinks={onLinks} />
          </div>
          <p className="mt-4 text-sm text-muted">{t.vod.stays} <span className="pointer-coarse:hidden">{t.vod.drop}</span></p>
          <LinkBox onLinks={onLinks} />
        </div>
        {list.length > 0 && (
          <section>
            <h2 className="display text-2xl">{t.vod.yours}</h2>
            <ul className="mt-3 divide-y divide-line border-y border-line">
              {list.map((r) => {
                const name = r.name || dayOf(r.at);
                return (
                  <li key={r.key} className="flex items-center gap-2">
                    <Link href={`/feed/vod?r=${r.id}`} className="group flex min-h-14 min-w-0 flex-1 items-center gap-4">
                      <b className="display min-w-0 flex-1 truncate text-xl group-hover:text-accent">{name}</b>
                      <span className="flex shrink-0 items-center gap-1.5 text-sm tabular-nums text-muted"><Icon name="bookmark" className="size-4" /> {r.moments.length}</span>
                    </Link>
                    <button onClick={() => void remove(r.key)} onBlur={() => setSure("")} aria-label={t.vod.remove.replace("{name}", () => name)}
                      className={`grid min-h-11 min-w-11 place-items-center rounded-lg px-2 text-sm font-bold ${sure === r.key ? "bg-red-500 text-bg" : "text-muted hover:bg-line hover:text-text"}`}>
                      {sure === r.key ? t.vod.sure : <Icon name="trash" className="size-5" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
      </div>
    </div>
  );
}

// a phone or tablet held upright: there is room under the pictures, so the window with the players stands there
const upright = "(pointer: coarse) and (orientation: portrait)";
const useUpright = () => useSyncExternalStore((fn) => { const m = matchMedia(upright); m.addEventListener("change", fn); return () => m.removeEventListener("change", fn); }, () => matchMedia(upright).matches, () => false);

const useClock = (v: Vods) => {
  const { clock } = v;
  return useSyncExternalStore((fn) => { clock.current.readers.add(fn); return () => clock.current.readers.delete(fn); }, () => clock.current.t, () => 0);
};

type Tab = "players" | "marks" | "crew";
function Room({ id, first }: { id: string; first?: { files: File[]; links: string[] } }) {
  const key = reviewKey(id);
  const [init] = useState(fresh);
  const [review, setReview] = useKept<Review>(key, init);
  const [files, setFilesNow] = useState<Urls>(() => tapes.get(id) ?? none);
  const drive = useSyncExternalStore(watchDrive, driveReady, () => false);
  const urls = review.players.map((p, i) => (p.link ? (isMine(p.link) && !drive ? null : srcOf(p.link)) : files[i])); // where each picture comes from: a file of this visit or a link
  const [errors, setErrors] = useState<string[]>([]); // the address of a file this browser can't show, by place
  const [lite] = useState(() => matchMedia("(pointer: coarse)").matches && Math.min(window.innerWidth, window.innerHeight) < 640); // a phone plays one at a time
  const open = urls.map((u) => !!u), filled = open.flatMap((o, i) => (o ? [i] : []));
  const [who, setWho] = useState(Math.max(0, open.indexOf(true))); // the player you hear and line up
  const [big, setBig] = useState(lite || filled.length === 1); // that player fills the picture, else all four show
  const [moment, setMoment] = useState<string | null>(null); // the open bookmark: its drawings show
  const [tab, setTab] = useState<Tab>("players");
  const [note, setNote] = useState("");
  const stand = useUpright();
  const [win, setWin] = useState(() => stand || (window.innerWidth >= 768 && window.innerHeight > 560 && !matchMedia("(pointer: coarse)").matches));
  const [busy, setBusy] = useState(false);
  const aside = useAside(win, setWin, busy && !stand);
  const [slots, setSlots] = useState(() => [] as { off: number; on: boolean; vol: number }[]);
  const want = review.players.map((p, i) => ({ off: p.off, on: !!urls[i] && (!lite || !big || i === who), vol: p.vol ?? 100 }));
  if (JSON.stringify(want) !== JSON.stringify(slots)) setSlots(want); // the same list while nothing changed
  const v = useVods(slots, who);
  const board = useRef<Board | null>(null);
  const tip = useTip(), panelKey = useKeyText("panel");

  const setFiles = (l: Urls) => { files.forEach((u, i) => { if (u && u !== l[i]) URL.revokeObjectURL(u); }); tapes.set(id, l); setFilesNow(l); };
  const setPlayer = (i: number, p: Partial<Review["players"][number]>) => setReview((r) => ({ ...r, players: r.players.map((x, n) => (n === i ? { ...x, ...p } : x)) }));
  // more pictures came: show them
  const came = (now: number[]) => {
    if (!now.includes(who)) setWho(now[0] ?? 0);
    if (!filled.length) setBig(lite || now.length === 1);
    else if (now.length > filled.length && !lite) setBig(false);
  };
  const addLinks = (links: string[], into?: number) => {
    const taken = [...open], players = review.players.map((p) => ({ ...p })), next = [...files];
    let left = false;
    for (const link of links) {
      let i = into !== undefined && links.length === 1 ? into : players.findIndex((p, n) => !taken[n] && !p.file && !p.link);
      if (i < 0) i = taken.indexOf(false);
      if (i < 0) { left = true; break; }
      taken[i] = true;
      next[i] = null;
      players[i] = { name: players[i].name, vol: players[i].vol, off: 0, link };
      v.known(i, 0);
    }
    setNote(left ? t.vod.onlyFour : "");
    setReview((r) => ({ ...r, players }));
    setFiles(next);
    came(taken.flatMap((x, i) => (x ? [i] : [])));
  };
  const add = (picked: File[], into?: number) => {
    const places = seats(review.players, open, picked, into), next = [...files];
    const players = review.players.map((p) => ({ ...p }));
    picked.forEach((f, n) => {
      const i = places[n];
      if (i === null) return;
      next[i] = URL.createObjectURL(f);
      const same = players[i].file === f.name && players[i].size === f.size;
      players[i] = { ...players[i], link: undefined, file: f.name, size: f.size, off: same ? players[i].off : 0 }; // another recording has to be lined up again
      v.known(i, 0);
    });
    setNote(places.includes(null) ? t.vod.onlyFour : "");
    setReview((r) => ({ ...r, players }));
    setFiles(next);
    came(players.flatMap((p, i) => (p.link || next[i] ? [i] : [])));
  };
  const takeOut = (i: number) => {
    setFiles(files.map((u, n) => (n === i ? null : u)));
    v.known(i, 0);
    setPlayer(i, { file: undefined, size: undefined, link: undefined, off: 0 });
    if (i === who) setWho(Math.max(0, filled.find((n) => n !== i) ?? 0));
  };
  const started = useRef(false);
  useEffect(() => { if (first && !started.current) { started.current = true; if (first.links.length) addLinks(first.links); else add(first.files); } }, []); // eslint-disable-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect -- once, what this review began with

  // ---------- views. Whatever is being drawn ends first, or it would land in the other picture
  const show = (i: number) => { if (!urls[i]) return; board.current?.dropAll(); setWho(i); setBig(true); };
  const showAll = () => { board.current?.dropAll(); setBig(filled.length ? !big : false); };

  // ---------- bookmarks
  const leave = () => { if (moment) { board.current?.dropAll(); setMoment(null); } };
  const seek = (to: number) => { leave(); v.seek(to); };
  const toggle = () => { if (!filled.length) return; if (!v.playing) { leave(); if (window.innerWidth < 640 && !stand) setWin(false); } v.toggle(); };
  const oneAlone = (i: number) => {
    if (!urls[i]) return;
    if (!v.playing) leave();
    if (!v.runs(i)) setWho(i); // you hear who you start
    v.toggleOne(i);
  };
  const goTo = (m: Moment) => {
    v.pause();
    board.current?.dropAll();
    setMoment(m.id);
    v.seek(m.t);
    if (m.who >= 0 && urls[m.who]) { setWho(m.who); setBig(true); } else if (m.who < 0 && !lite) setBig(false);
  };
  const mark = () => {
    if (!filled.length) return;
    setTab("marks");
    if (moment) return;
    v.pause();
    const now = v.timeOf(who);
    v.seek(now); // a player paused alone: the bookmark is the picture you see there
    const m: Moment = { id: uid(), t: now, text: "", who: big ? who : -1 };
    board.current?.dropAll();
    board.current?.moveMap(LOOSE, m.id);
    setMoment(m.id);
    setReview((r) => ({ ...r, moments: [...r.moments, m].sort((a, b) => a.t - b.t) }));
  };
  const unmark = (m: Moment) => {
    board.current?.dropAll();
    board.current?.replaceMap(m.id, { items: [], pins: [], circles: [], units: [] });
    if (moment === m.id) setMoment(null);
    setReview((r) => ({ ...r, moments: r.moments.filter((x) => x.id !== m.id) }));
  };
  const near = (dir: 1 | -1) => { // the next bookmark from here
    const at = review.moments.findIndex((m) => m.id === moment), now = v.clock.current.t;
    if (at >= 0) return review.moments[at + dir];
    return dir > 0 ? review.moments.find((m) => m.t > now + 0.05) : [...review.moments].reverse().find((m) => m.t < now - 0.05);
  };

  // ---------- where the pictures stand
  const small = big ? filled.filter((i) => i !== who) : [];
  const [coarse] = useState(() => matchMedia("(pointer: coarse)").matches);
  const places = ({ size, pinned }: Bars) => {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), narrow = size.width < 800, low = size.height < 26 * rem;
    const m = 0.75 * rem, top = !stand && (narrow || (coarse && !low)) ? 4 * rem : m; // the folded window stands there
    const under = (narrow ? 8 : 4.75) * rem + (pinned && !low ? 3.9 * rem : 0); // room for the player and the tool bar
    const clear = aside.shown && size.width >= 1024 ? 19.25 * rem : 0;
    if (!coarse && !narrow) { // a mouse: the pictures get the whole window, and tools that lie on them step aside (VideoBoard)
      const all = layout({ x: 0, y: 0, w: size.width, h: size.height }, small.length, { gap: 0.25 * rem, clear }), parts = [all.area, ...all.strip];
      const lo = Math.min(...parts.map((r) => r.y)), high = Math.max(...parts.map((r) => r.y + r.h)) - lo, room = size.height - under;
      const up = (r: Rect) => ({ ...r, y: r.y - lo + Math.max(0, (room - high) / 2) });
      return { area: up(all.area), strip: all.strip.map(up), under: high > room };
    }
    const box = { x: m, y: top, w: Math.max(1, size.width - 2 * m), h: Math.max(1, size.height - top - under) };
    return layout(box, small.length, { gap: 0.5 * rem, bar: lite ? 2.75 * rem : undefined, clear });
  };
  const frame = (b: Bars): Frame => { const p = places(b); return { area: p.area, part: big ? frames[who] : whole, under: "under" in p && p.under && filled.length > 0 }; };

  const failed = (i: number, url: string) => setErrors((l) => { const n = [...l]; n[i] = url; return n; });
  const why = (link?: string) => (!link ? t.vod.broken : link.startsWith("yt:") ? t.vod.brokenYt : link.startsWith("url:") ? t.vod.brokenUrl : isMine(link) ? t.vod.brokenMine : t.vod.brokenDrive);
  const picture = ({ view, zoom, size, pinned }: Place) => {
    const { strip } = places({ size, pinned }), base = view.scale / zoom;
    return urls.map((url, i) => {
      if (!url) return null;
      const at = small.indexOf(i), f = frames[i], off = big && i !== who;
      const spot = strip[at];
      const look = off ? { width: "100%", height: "100%" } : { width: base * f.w, height: base * f.h, transform: `translate3d(${view.x + f.x * view.scale}px,${view.y + f.y * view.scale}px,0) scale(${zoom})`, transformOrigin: "0 0" };
      return (
        <div key={i + url} className={`pointer-events-none absolute overflow-hidden ${off ? (lite ? "invisible" : "z-[11] rounded-md bg-black") : ""}`}
          style={off && spot ? { left: spot.x, top: spot.y, width: spot.w, height: spot.h } : { inset: 0 }}>
          {isEmbed(url) ? <EmbedTape src={url} i={i} v={v} title={nameOf(review, i)} onError={() => failed(i, url)} box={look} /> : <video ref={(el) => v.hold(i, el)} src={url} playsInline preload="auto" tabIndex={-1} disablePictureInPicture disableRemotePlayback
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              if (!el.videoWidth) return failed(i, url); // only its sound can be played
              if (el.duration === Infinity) el.currentTime = 1e7; // a recording without a length: going to the end makes the browser find it
              else v.known(i, el.duration);
            }}
            onDurationChange={(e) => { if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.videoWidth) v.known(i, e.currentTarget.duration); }}
            onError={() => failed(i, url)}
            className="absolute left-0 top-0 max-w-none bg-black object-contain" style={look} />}
        </div>
      );
    });
  };

  const tag = (i: number, onPicture = true) => (
    <span className={`flex min-w-0 items-center gap-1.5 text-xs font-bold ${onPicture ? "rounded-md bg-black/80 px-2 py-1" : ""}`}>
      <span className="size-2.5 shrink-0 rounded-full" style={{ background: colors[i] }} /><span className="truncate">{nameOf(review, i)}</span>
      {!onPicture && i === who && !v.silent && <Icon name="volume" className="size-3.5 shrink-0 text-accent" />}
    </span>
  );
  // its sound: one click hears this player instead of another, the slider is its own loudness
  const heard = (i: number) => i === who && !v.silent;
  const hear = (i: number) => { if (i !== who) { setWho(i); if (v.silent) v.mute(); } else v.mute(); };
  const loudness = (i: number, className: string) => (
    <input type="range" aria-label={t.vod.volumeOf.replace("{name}", () => nameOf(review, i))} data-tip={`${t.vod.volumeOf.replace("{name}", () => nameOf(review, i))}: ${review.players[i].vol ?? 100}%`} min={0} max={100} step={5} value={review.players[i].vol ?? 100}
      onChange={(e) => { if (i !== who || v.silent) hear(i); setPlayer(i, { vol: Number(e.target.value) }); }} onPointerUp={(e) => e.currentTarget.blur()} className={`h-6 cursor-pointer accent-[#ffb020] ${className}`} />
  );
  const sound = (i: number) => {
    const label = heard(i) ? t.feed.mute : t.vod.hear.replace("{name}", () => nameOf(review, i));
    return (
      <span className="group pointer-events-auto flex items-center rounded-md bg-black/80">
        {canSetVolume() && <span className={`hidden ps-2 ${heard(i) ? "pointer-coarse:flex" : ""} group-hover:flex group-focus-within:flex`}>{loudness(i, "w-20")}</span>}
        <button onClick={() => hear(i)} aria-pressed={heard(i)} aria-label={label} data-tip={label} className={`grid size-8 shrink-0 place-items-center rounded-md hover:text-accent pointer-coarse:size-11 ${heard(i) ? "text-accent" : "text-text"}`}><Icon name={heard(i) ? "volume" : "mute"} className="size-4" /></button>
      </span>
    );
  };
  // one player alone: the picture stands, the others go on
  const one = (i: number, className: string) => {
    const runs = v.runs(i), label = (runs ? t.vod.pauseOne : t.vod.playOne).replace("{name}", () => nameOf(review, i));
    return <button onClick={() => oneAlone(i)} aria-label={label} data-tip={i === who ? tip(label, "playOne") : label} className={`glow pointer-events-auto grid size-8 shrink-0 place-items-center rounded-md bg-black/80 text-text hover:text-accent pointer-coarse:size-11 ${className}`}><Icon name={runs ? "pause" : "play"} className="size-4" /></button>;
  };
  const covers = ({ view, size, pinned }: Place) => {
    if (!filled.length) return <Again review={review} onFiles={add} onLinks={addLinks} />;
    const { strip } = places({ size, pinned });
    return (
      <>
        {frames.map((f, i) => {
          if (big && i !== who) return null;
          return (
            <div key={i} className={`pointer-events-none absolute z-[11] ${big ? "" : `border ${i === who && urls[i] ? "border-accent" : "border-line"}`}`}
              style={{ left: view.x + f.x * view.scale, top: view.y + f.y * view.scale, width: f.w * view.scale, height: f.h * view.scale }}>
              {urls[i] ? (
                <div dir="ltr" className="flex max-w-full items-center justify-end gap-1 p-1.5">
                  <Away v={v} i={i} off={review.players[i].off} />
                  {tag(i)}
                  {!lite && sound(i)}
                  {!lite && filled.length > 1 && one(i, "")}
                </div>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-2">
                  {isMine(review.players[i].link) ? <DriveButton small /> : <>
                  <PickFiles onFiles={(l) => add(l, l.length === 1 ? i : undefined)} label={t.vod.add} className="pointer-events-auto flex min-h-11 items-center gap-2 rounded-lg bg-panel px-4 text-sm font-bold text-muted hover:bg-line hover:text-text">
                    <Icon name="plus" className="size-5" /><span className="max-sm:sr-only">{t.vod.add}</span>
                  </PickFiles>
                  {review.players[i].file ? <span dir="ltr" className="max-w-full truncate px-2 text-xs text-muted">{review.players[i].file}</span>
                    : <div className="pointer-events-auto w-full max-w-xs max-md:hidden short:hidden"><LinkBox small onLinks={(l) => addLinks(l, i)} /></div>}
                  </>}
                </div>
              )}
              {urls[i] && errors[i] === urls[i] && <p role="alert" className="absolute inset-0 -z-10 grid place-items-center overflow-hidden bg-panel p-6 text-center text-sm text-pretty">{why(review.players[i].link)}</p>}
            </div>
          );
        })}
        {!lite && small.map((i, n) => strip[n] && <div key={i} className="pointer-events-none absolute z-[13]" style={{ left: strip[n].x + strip[n].w, top: strip[n].y }}>{one(i, "absolute right-1.5 top-1.5")}</div>)}
        {small.map((i, n) => strip[n] && (
          <button key={i} onClick={() => show(i)} data-tip={tip(t.vod.show.replace("{name}", () => nameOf(review, i)), `view${i + 1}`)} aria-label={t.vod.show.replace("{name}", () => nameOf(review, i))}
            className={`absolute z-[12] flex overflow-hidden rounded-md border border-edge hover:border-accent ${lite ? "items-center justify-center bg-panel px-1.5" : "items-start p-1.5"}`}
            style={{ left: strip[n].x, top: strip[n].y, width: strip[n].w, height: strip[n].h }}>
            {tag(i, !lite)}
          </button>
        ))}
      </>
    );
  };

  const btn = "glow grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:text-text";
  const overlay = (roster: (kind: UnitKind) => React.ReactNode, { size, pinned }: Place) => {
    const at = stand && filled.length && size.width ? places({ size, pinned }) : null;
    const dock = at ? { x: 12, y: Math.round(Math.max(...[at.area, ...at.strip].map((r) => r.y + r.h)) + 10) } : undefined;
    return (
    <FloatWin saveKey="zxfps.vodWin" side="left" start={{ x: 12, y: 12 }} dock={dock} className={dock && aside.shown ? "w-full!" : ""}
      open={aside.shown && (!stand || !!dock)} onToggle={aside.flip} foldKey={panelKey} foldLabel={t.vod.hideBar} openLabel={t.vod.showBar}
      tabs={[{ id: "players", label: t.vod.tabPlayers }, { id: "marks", label: t.vod.tabMarks }, { id: "crew", label: t.crew.tab }]}
      tab={tab} onTab={(x) => setTab(x as Tab)} bottom={132}
      title={
        <>
          <Link href="/feed/vod" aria-label={t.vod.all} data-tip={t.vod.all} className={btn}><Icon name="prev" className="size-4 rtl:-scale-x-100" /></Link>
          <input value={review.name} maxLength={60} aria-label={t.vod.rename} placeholder={dayOf(review.at)} onChange={(e) => setReview((r) => ({ ...r, name: e.target.value }))}
            className="w-full min-w-0 flex-1 truncate rounded-md bg-transparent px-1 py-1 text-sm font-bold text-text outline-none placeholder:text-text hover:bg-bg focus:bg-bg focus-visible:ring-2 focus-visible:ring-accent" />
        </>
      }>
      {tab === "players" && (
        <div className="space-y-3">
          <ul className="space-y-1">
            {review.players.map((p, i) => (
              <li key={i} className={`flex flex-wrap items-center gap-1 rounded-lg border p-1 ${i === who && urls[i] ? "border-accent" : "border-line"}`}>
                <button onClick={() => setWho(i)} disabled={!urls[i]} aria-pressed={i === who} aria-label={t.vod.hear.replace("{name}", () => nameOf(review, i))} data-tip={t.vod.hear.replace("{name}", () => nameOf(review, i))}
                  className="glow grid size-8 shrink-0 place-items-center rounded-md font-bold text-bg disabled:opacity-40" style={{ background: colors[i] }}>
                  {i === who && urls[i] ? <Icon name="volume" className="size-4" /> : i + 1}
                </button>
                <input value={p.name} maxLength={24} type="text" aria-label={t.vod.name.replace("{n}", String(i + 1))} placeholder={t.vod.player.replace("{n}", String(i + 1))} onChange={(e) => setPlayer(i, { name: e.target.value })}
                  className="w-0 min-w-0 flex-1 rounded-md bg-transparent px-1.5 py-1.5 text-sm font-bold text-text outline-none placeholder:text-muted focus:bg-bg focus-visible:ring-2 focus-visible:ring-accent" />
                <PickFiles multiple={false} onFiles={(l) => add(l, i)} label={urls[i] ? t.vod.swap : t.vod.add} className={`${btn} pointer-coarse:size-11`}><Icon name={urls[i] ? "folder" : "plus"} className="size-4" /></PickFiles>
                {(urls[i] || p.link) && <button onClick={() => takeOut(i)} aria-label={t.vod.takeOut} data-tip={t.vod.takeOut} className={btn}><Icon name="close" className="size-4" /></button>}
                {urls[i] && canSetVolume() && <span dir="ltr" className="flex w-full items-center gap-2 px-1"><Icon name="volume" className={`size-4 shrink-0 ${heard(i) ? "text-accent" : "text-muted"}`} />{loudness(i, "min-w-0 flex-1")}<span className="w-7 text-end text-xs tabular-nums text-muted">{p.vol ?? 100}</span></span>}
              </li>
            ))}
          </ul>
          {filled.length < 4 && <LinkBox small onLinks={(l) => addLinks(l)} />}
          {filled.length < 4 && <DriveButton small onLinks={(l) => addLinks(l)} />}
          <p role="status" className={note ? "text-xs font-bold text-accent" : "sr-only"}>{note}</p>
          {filled.length > 1 && urls[who] && <LineUp v={v} name={nameOf(review, who)} off={review.players[who].off} dur={v.durs[who]} onOff={(off) => { leave(); v.release(); setPlayer(who, { off }); }} />}
        </div>
      )}
      {tab === "marks" && (
        <div className="space-y-2">
          <button onClick={mark} disabled={!filled.length || !!moment} className="glow flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-accent px-3 text-sm font-bold text-bg disabled:opacity-40"><Icon name="bookmark" className="size-4" /> {t.vod.mark}</button>
          {!review.moments.length && <p className="text-xs leading-relaxed text-muted">{t.vod.noMarks}</p>}
          <ul className="space-y-1">
            {review.moments.map((m) => {
              const time = fmtTime(m.t - v.span.lo);
              return (
                <li key={m.id} className={`flex items-center gap-1 rounded-lg border p-1 ${m.id === moment ? "border-accent" : "border-line"}`}>
                  <button onClick={() => goTo(m)} disabled={!filled.length} aria-label={t.vod.goMark.replace("{time}", time)} className={`${chip(m.id === moment)} h-8 shrink-0 tabular-nums text-text`}><span className={m.id === moment ? "text-bg" : ""}>{time}</span></button>
                  <input value={m.text} type="text" maxLength={200} aria-label={t.vod.note} placeholder={t.vod.note} title={m.text}
                    onChange={(e) => setReview((r) => ({ ...r, moments: r.moments.map((x) => (x.id === m.id ? { ...x, text: e.target.value } : x)) }))}
                    className="w-full min-w-0 flex-1 rounded-md bg-transparent px-1.5 py-1.5 text-sm text-text outline-none placeholder:text-muted focus:bg-bg focus-visible:ring-2 focus-visible:ring-accent" />
                  <button onClick={() => unmark(m)} aria-label={t.vod.unmark.replace("{time}", time)} data-tip={t.vod.unmark.replace("{time}", time)} className={btn}><Icon name="trash" className="size-4" /></button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {tab === "crew" && roster("player")}
    </FloatWin>
    );
  };

  const step = (dir: 1 | -1) => { const m = near(dir); if (m) goTo(m); };
  return (
    <div className="h-full">
      <h1 className="sr-only">{review.name || t.vod.title}</h1>
      <VideoBoard page="vod" board={`${key}:board`} mapId={moment ?? LOOSE} space={space} metres={16000} within={big ? frames[who] : undefined}
        frame={frame} frameKey={big ? String(who) : ""} picture={picture} covers={covers} playing={filled.length > 0} moving={v.playing}
        onBoard={(b) => { board.current = b; }} onPanel={aside.flip} onBusy={setBusy} overlay={overlay} rootProps={dropFiles((l) => add(l))}
        onTap={(p) => { if (big) (lite ? toggle : () => oneAlone(who))(); else show(frameAt(p)); }}
        own={{
          play: toggle, playOne: () => (lite ? toggle() : oneAlone(who)), back10: () => seek(v.clock.current.t - 10), fwd10: () => seek(v.clock.current.t + 10), mute: v.mute, louder: () => v.louder(10), quieter: () => v.louder(-10),
          allFour: showAll, view1: () => show(0), view2: () => show(1), view3: () => show(2), view4: () => show(3),
          mark, prevMark: () => step(-1), nextMark: () => step(1), slower: () => v.faster(-1), faster: () => v.faster(1),
        }}
        lead={() => (
          <>
            <button onClick={showAll} aria-pressed={!big} data-tip={tip(t.vod.allFour, "allFour")} className={`${chip(!big)} h-9 shrink-0 whitespace-nowrap`}>{t.vod.allFour}</button>
            {filled.map((i) => (
              <button key={i} onClick={() => show(i)} aria-pressed={big && i === who} aria-label={t.vod.show.replace("{name}", () => nameOf(review, i))} data-tip={tip(t.vod.show.replace("{name}", () => nameOf(review, i)), `view${i + 1}`)}
                className={`${chip(big && i === who)} h-9 min-w-8 shrink-0`}>{i + 1}</button>
            ))}
            <span className="mx-1 h-6 w-px shrink-0 bg-line" />
          </>
        )}
        player={({ zoom, zoomBy, resetZoom }) => filled.length > 0 && (
          <Bar v={v} review={review} moment={moment} toggle={toggle} seek={seek} near={near} step={step} mark={mark}
            all={lite && filled.length > 1 ? { on: !big, go: showAll } : undefined} zoom={zoom} onZoom={zoomBy} onZoomReset={resetZoom} />
        )} />
    </div>
  );
}

// The player bar with the running time, apart from the board so the drawings are not painted again ten times a second
function Bar({ v, review, moment, toggle, seek, near, step, mark, all, zoom, onZoom, onZoomReset }: {
  v: Vods; review: Review; moment: string | null; toggle: () => void; seek: (t: number) => void; near: (dir: 1 | -1) => Moment | undefined; step: (dir: 1 | -1) => void; mark: () => void;
  all?: { on: boolean; go: () => void }; zoom: number; onZoom: (f: number) => void; onZoomReset: () => void;
}) {
  const time = useClock(v), tip = useTip();
  const go = (dir: 1 | -1) => (near(dir) ? () => step(dir) : undefined);
  return (
    <PlayerBar time={time} lo={v.span.lo} hi={v.span.hi} known={v.span.hi > v.span.lo} step={0.1} playing={v.playing} onToggle={toggle}
      onBack={() => seek(time - 10)} onForward={() => seek(time + 10)} onSlide={seek} onSlideEnd={() => {}}
      prev={{ label: tip(t.vod.prevMark, "prevMark"), go: go(-1) }} next={{ label: tip(t.vod.nextMark, "nextMark"), go: go(1) }}
      sound={{ volume: v.volume, silent: v.silent, set: v.setSound, mute: v.mute }} zoom={zoom} onZoom={onZoom} onZoomReset={onZoomReset}
      marks={review.moments.map((m) => ({ id: m.id, t: m.t, on: m.id === moment }))}
      extra={
        <>
          <IconBtn icon="bookmark" active={!!moment} label={tip(t.vod.mark, "mark")} onClick={mark} />
          {all && <button onClick={all.go} aria-pressed={all.on} className={`${chip(all.on)} whitespace-nowrap max-[399px]:px-1!`}>{t.vod.allFour}</button>}
          <select aria-label={t.vod.speed} data-tip={tip(t.vod.speed, "faster")} value={v.speed} onChange={(e) => { v.setSpeed(Number(e.target.value)); e.currentTarget.blur(); }}
            className="glow h-9 shrink-0 cursor-pointer rounded-lg bg-transparent px-1 max-sm:appearance-none max-sm:px-2 text-sm font-bold tabular-nums text-muted hover:text-text [&_option]:bg-panel">
            {speeds.map((s) => <option key={s} value={s}>{s}×</option>)}
          </select>
        </>
      } />
  );
}

// A player of YouTube. It starts without sound and is stopped at its first picture: only then it tells how long it is
function EmbedTape({ src, i, v, title, onError, box }: { src: string; i: number; v: Vods; title: string; onError: () => void; box: React.CSSProperties }) {
  const frame = useRef<HTMLIFrameElement>(null), say = useRef({ known: v.known, onError });
  useEffect(() => { say.current = { known: v.known, onError }; });
  const { hold } = v;
  useEffect(() => {
    const deck = new YtDeck(frame.current!, (sec) => say.current.known(i, sec), () => say.current.onError());
    hold(i, deck);
    return () => { deck.close(); hold(i, null); };
  }, [src, i, hold]);
  return <iframe ref={frame} title={title} tabIndex={-1} referrerPolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media" className="absolute left-0 top-0 max-w-none border-0 bg-black" style={box}
    src={embedSrc(src)} />;
}

// "Not started yet" or "Ended" on a picture that stands still while the others play
function Away({ v, i, off }: { v: Vods; i: number; off: number }) {
  const at = useClock(v) + off, dur = v.durs[i];
  if (!dur || inTape(at, dur) || v.span.hi - v.clock.current.t < 0.1) return null;
  return <span className="truncate rounded-md bg-black/80 px-2 py-1 text-xs text-muted">{at < 0 ? t.vod.notYet : t.vod.ended}</span>;
}

// Moves one recording against the shared time, until its picture shows the same moment as the others
function LineUp({ v, name, off, dur, onOff }: { v: Vods; name: string; off: number; dur: number; onOff: (off: number) => void }) {
  const now = useClock(v), at = Math.max(0, Math.min(dur, now + off));
  const go = (file: number) => onOff(Math.max(0, Math.min(Math.max(0, dur - 0.1), file)) - now);
  return (
    <section className="border-t border-line pt-3">
      <h2 className="display text-lg leading-none">{t.vod.lineUp.replace("{name}", () => name)}</h2>
      <p className="mt-1.5 text-xs leading-relaxed text-muted">{t.vod.lineHelp}</p>
      <div dir="ltr" className="mt-2">
        <div className="flex items-center gap-2">
          <input type="range" aria-label={t.vod.inFile} min={0} max={dur || 1} step={0.1} value={at} onChange={(e) => go(Number(e.target.value))} onPointerUp={(e) => e.currentTarget.blur()} className="h-6 min-w-0 flex-1 cursor-pointer accent-[#ffb020]" />
          <span className="w-16 text-end text-xs font-bold tabular-nums">{fmtTime(at + 1e-6)}.{Math.floor((at + 1e-6) * 10) % 10}</span>
        </div>
        <div className="mt-1 grid grid-cols-6 gap-1">
          {[-10, -1, -0.1, 0.1, 1, 10].map((d) => (
            <button key={d} onClick={() => go(at + d)} aria-label={(d < 0 ? t.vod.earlier : t.vod.later).replace("{n}", String(Math.abs(d)))} className="glow rounded-md bg-bg py-1.5 text-xs font-bold tabular-nums text-text pointer-coarse:min-w-0!">{d > 0 ? "+" : "−"}{Math.abs(d)}</button>
          ))}
        </div>
      </div>
    </section>
  );
}

// A saved review without its videos: a website can't keep them, so they are picked again. All at once is fine, each finds its place
function Again({ review, onFiles, onLinks }: { review: Review; onFiles: (files: File[]) => void; onLinks: (links: string[]) => void }) {
  const files = review.players.flatMap((p, i) => (p.file ? [{ i, file: p.file }] : [])), mine = review.players.some((p) => isMine(p.link));
  return (
    <div className="pointer-events-none absolute inset-0 z-[11] grid place-items-center p-4 pt-16 pb-24">
      <div className="float pointer-events-auto max-h-full w-full max-w-lg overflow-y-auto rounded-xl p-5">
        <p className="display text-3xl leading-none">{files.length || mine ? t.vod.again : t.vod.choose}</p>
        <p className="mt-3 text-sm text-pretty text-muted">{files.length || mine ? t.vod.againText : t.vod.stays}</p>
        {files.length > 0 && (
          <ul className="mt-4 space-y-1.5 text-sm">
            {files.map(({ i, file }) => <li key={i} className="flex items-center gap-2"><span className="size-2.5 shrink-0 rounded-full" style={{ background: colors[i] }} /><b className="shrink-0">{nameOf(review, i)}</b><span dir="ltr" className="truncate text-muted">{file}</span></li>)}
          </ul>
        )}
        {mine && <div className="mt-5"><DriveButton small /></div>}
        {(!mine || files.length > 0) && <PickFiles onFiles={onFiles} className="cta mt-5 min-h-11! px-6! text-xl!">{t.vod.choose}</PickFiles>}
        {!files.length && !mine && <LinkBox onLinks={onLinks} />}
      </div>
    </div>
  );
}
