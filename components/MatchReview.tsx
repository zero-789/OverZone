"use client";

import Link from "@/components/Link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import feed from "@/data/feed.json";
import { say, t } from "@/lib/i18n";
import { useOverrides } from "@/lib/overrides";
import { customEvent, FeedEvent, digitsToTime, toSeconds, tournaments, validTime, youtubeId } from "@/lib/tournaments";
import type { UnitKind } from "@/lib/units";
import Icon from "./Icons";
import { useKeyText, useTip } from "./Keymap";
import { FloatWin, useAside } from "./MapUi";
import StreamBoard from "./StreamBoard";

const field = "w-full rounded-md border border-line bg-bg px-2 py-1.5 text-sm text-text placeholder:text-muted";
const btn = "glow grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:text-text";
const events = feed.events as FeedEvent[];
const winKey = "zxfps.feedWin";
type Tab = "games" | "crew" | "rivals" | "info" | "link";
type Draft = { video: string; start: string; end: string };

// The tournament video fills the screen and you draw on top of it. Every game keeps its own drawings
// while you switch pages.
export default function MatchReview({ event }: { event: FeedEvent }) {
  const router = useRouter();
  // /feed/<id>?day=2&game=3 opens that game (links on the feed, Home and Saved)
  const asked = useSearchParams();
  const [dayNo, setDayNo] = useState(Number(asked.get("day")) || event.days[0].day);
  const [n, setN] = useState(Number(asked.get("game")) || 1);
  const panelKey = useKeyText("panel");
  const tip = useTip();
  const [videoOn, setVideoOn] = useState(true);
  const [open, setOpen] = useState(() => window.innerWidth >= 768 && window.innerHeight > 560); // folded on phones, so the video shows first
  const [busy, setBusy] = useState(false);
  const aside = useAside(open, setOpen, busy); // a tool is in hand on a phone
  const watch = () => { if (window.innerWidth < 640) setOpen(false); }; // there the window lies on the video
  const [tab, setTab] = useState<Tab>("games");
  const ov = useOverrides();
  const [jump, setJump] = useState(0); // bumps on every game click, so the open game restarts

  const day = event.days.find((d) => d.day === dayNo) ?? event.days[0];
  const match = day.matches.find((m) => m.n === n) ?? day.matches[0];
  const gameKey = `${event.id}:${day.day}:${match.n}`;
  const o = ov.get(gameKey);
  const url = o.video ?? (match.video || day.video);
  const id = url ? youtubeId(url) : null;
  const startText = o.start ?? match.start;
  const seek = toSeconds(startText);
  // a saved override replaces the feed's end, so it never cuts off your own video
  const endText = o.start !== undefined ? o.end : match.end;
  const stop = endText ? toSeconds(endText) : 0;
  const endQ = stop > seek ? `&end=${stop}` : "";
  // controls=0: our own player bar; enablejsapi + origin let it talk to the player
  const src = id
    ? `https://www.youtube-nocookie.com/embed/${id}?start=${seek}${endQ}&autoplay=1&rel=0&playsinline=1&controls=0&iv_load_policy=3&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`
    : null;
  const tn = tournaments.find((x) => x.id === event.tournament)!;
  const info = event.info, title = event.id === customEvent.id ? t.feed.custom : event.name;
  const shownTab: Tab = tab === "info" && !info ? "games" : tab;
  const tabs: { id: Tab; label: string }[] = [
    { id: "games", label: t.feed.tabGames }, { id: "crew", label: t.crew.tab }, { id: "rivals", label: t.rivals.tab },
    ...(info ? [{ id: "info" as Tab, label: t.feed.tabInfo }] : []),
    { id: "link", label: t.feed.tabLink },
  ];
  // every event, grouped by tournament; events without games show but cannot be picked
  const groups = tournaments
    .map((x) => ({ x, list: events.filter((e) => e.tournament === x.id) }))
    .filter((g) => g.list.length > 0);
  const inFeed = events.some((e) => e.id === event.id);

  // previous / next game across days
  const order = event.days.flatMap((d) => d.matches.map((m) => ({ day: d.day, n: m.n })));
  const at = order.findIndex((g) => g.day === day.day && g.n === match.n);
  const go = (g: { day: number; n: number }) => { setDayNo(g.day); setN(g.n); setJump((j) => j + 1); watch(); };
  const goPrev = at > 0 ? () => go(order[at - 1]) : undefined;
  const goNext = at >= 0 && at < order.length - 1 ? () => go(order[at + 1]) : undefined;

  const chip = (on: boolean) =>
    `glow rounded-lg px-2.5 py-1.5 text-xs font-bold ${on ? "bg-accent text-bg" : "bg-bg text-muted hover:text-text"}`;

  // returns an error message, or "" when saved
  const save = (d: Draft) => {
    const v = d.video.trim();
    const start = d.start.trim() || "0:00";
    const end = d.end.trim();
    if (v && !youtubeId(v)) return t.feed.badLink;
    if (!validTime(start) || (end && !validTime(end))) return t.feed.badTime;
    if (end && toSeconds(end) <= toSeconds(start)) return t.feed.badEnd;
    ov.set(gameKey, { video: v || undefined, start, end: end || undefined });
    setVideoOn(true);
    return "";
  };

  // same window as Maps; it is remounted with the game, and reads its saved spot back, so it never jumps
  const overlay = (roster: (kind: UnitKind) => React.ReactNode) => (
    <FloatWin saveKey={winKey} side="left" start={{ x: 12, y: window.innerWidth < 640 ? 56 : 12 }}
      open={aside.shown} onToggle={aside.flip} foldKey={panelKey} foldLabel={t.feed.hideBar} openLabel={t.feed.showBar}
      tabs={tabs} tab={shownTab} onTab={(id) => setTab(id as Tab)} bottom={132}
      title={
        <>
          <Link href="/feed" aria-label={t.feed.back} data-tip={t.feed.back} className={btn}>
            <Icon name="prev" className="size-4" />
          </Link>
          {inFeed && <span className="shrink-0 rounded px-1.5 py-0.5 text-xs font-bold text-bg" style={{ background: tn.color }}>{tn.label}</span>}
          {/* ponytail: native select, so phones get their own picker and the keyboard works for free */}
          <label className="relative flex min-w-0 flex-1 items-center">
            <select aria-label={t.feed.eventsWord} value={event.id} onChange={(e) => router.push(`/feed/${e.target.value}`)}
              className="w-full min-w-0 cursor-pointer appearance-none truncate rounded-md bg-transparent py-1 ps-1 pe-6 text-sm font-bold text-text outline-none hover:text-accent focus-visible:ring-2 focus-visible:ring-accent [&_optgroup]:bg-panel [&_option]:bg-panel">
              {!inFeed && <option value={event.id}>{title}</option>}
              {groups.map(({ x, list }) => (
                <optgroup key={x.id} label={x.label}>
                  {list.map((e) => (
                    <option key={e.id} value={e.id} disabled={e.days.length === 0}>
                      {e.days.length ? e.name : `${e.name} · ${t.feed.soon}`}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <Icon name="chevron" className="pointer-events-none absolute end-1 size-4 text-muted" />
          </label>
        </>
      }
      actions={
        <button onClick={() => setVideoOn(!videoOn)} aria-pressed={videoOn}
          aria-label={videoOn ? t.feed.videoOff : t.feed.videoOn} data-tip={tip(videoOn ? t.feed.videoOff : t.feed.videoOn, "video")}
          className={`${btn} ${videoOn ? "text-accent" : ""}`}>
          <Icon name="video" className="size-4" />
        </button>
      }>
              {shownTab === "games" && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1">
                    {event.days.map((d) => (
                      <button key={d.day} aria-pressed={d.day === day.day}
                        onClick={() => go({ day: d.day, n: d.matches[0]?.n ?? 1 })} className={`${chip(d.day === day.day)} pointer-coarse:min-h-10 pointer-coarse:px-3`}>
                        {t.feed.day} {d.day}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {day.matches.map((m) => (
                      <button key={m.n} aria-pressed={m.n === match.n}
                        onClick={() => go({ day: day.day, n: m.n })} className={`${chip(m.n === match.n)} pointer-coarse:min-h-10`}>
                        {t.feed.game} {m.n}
                      </button>
                    ))}
                  </div>
                  {event.timesPending && o.start === undefined && (
                    <p className="text-xs text-muted">{t.feed.timesPending}</p>
                  )}
                </div>
              )}

              {shownTab === "crew" && roster("player")}
              {shownTab === "rivals" && roster("team")}

              {shownTab === "link" && (
                <LinkForm key={`${gameKey}|${o.video ?? ""}|${o.start ?? ""}|${o.end ?? ""}`}
                  initial={{ video: o.video ?? "", start: digitsToTime(startText) || "0:00", end: endText ? digitsToTime(endText) : "" }}
                  onSave={save} onReset={() => ov.clear(gameKey)} />
              )}

              {shownTab === "info" && info && (
                <div className="space-y-3 text-xs">
                  {info.venue && <p className="font-bold">{say(info.venue)}</p>}
                  {info.format && (
                    <section>
                      <h2 className="mb-1 font-bold text-muted">{t.feed.format}</h2>
                      <ul className="list-disc space-y-0.5 ps-4">{info.format.map((f) => <li key={f}>{say(f)}</li>)}</ul>
                    </section>
                  )}
                  {info.standings && (
                    <section>
                      <h2 className="mb-1 font-bold text-muted">{t.feed.standings}</h2>
                      <ol className="divide-y divide-line">
                        {info.standings.map((s, i) => (
                          <li key={s.team} className="flex items-center gap-2 py-1">
                            <span className="w-4 text-muted tabular-nums">{i + 1}</span>
                            <span className="flex-1 font-semibold">{s.team}</span>
                            <span className="tabular-nums">{s.pts} {t.feed.pts}</span>
                          </li>
                        ))}
                      </ol>
                    </section>
                  )}
                  {info.teams && (
                    <section>
                      <h2 className="mb-1 font-bold text-muted">{t.feed.teams} · {info.teams.length}</h2>
                      <ul className="grid grid-cols-2 gap-x-3 gap-y-0.5">
                        {info.teams.map((x) => <li key={x.name} className="truncate" title={x.via && say(x.via)}>{x.name}</li>)}
                      </ul>
                    </section>
                  )}
                  {info.note && <p className="text-muted">{say(info.note)}</p>}
                </div>
              )}
    </FloatWin>
  );

  // key = game: every game gets its own drawings and its video restarts when you pick it
  return (
    <div className="h-full">
      <h1 className="sr-only">{title}</h1>
      <StreamBoard key={gameKey} src={src} frameKey={`${id}-${seek}-${stop}-${jump}`} board={`stream:${gameKey}`}
        title={`${title} ${t.feed.day} ${day.day} ${t.feed.game} ${match.n}`} videoOn={videoOn} onVideo={() => setVideoOn(!videoOn)} empty={<FirstLink onSave={(video) => save({ video, start: "0:00", end: "" })} />} onPanel={aside.flip} onBusy={setBusy} onPlay={watch} overlay={overlay}
        clip={{ start: seek, end: stop > seek ? stop : 0 }} onPrev={goPrev} onNext={goNext} />
    </div>
  );
}

// A game without a video asks for one right where the video will be. A pasted link starts by itself
function FirstLink({ onSave }: { onSave: (link: string) => string }) {
  const [link, setLink] = useState(""), [err, setErr] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); setErr(link.trim() ? onSave(link) : t.feed.badLink); }}
      className="float pointer-events-auto w-full max-w-lg rounded-xl p-5 text-start">
      <label htmlFor="first-link" className="display block text-3xl leading-none">{t.feed.firstLink}</label>
      <div className="mt-4 flex gap-2 max-sm:flex-col">
        <input id="first-link" autoFocus value={link} inputMode="url" autoComplete="off" spellCheck={false} dir="ltr" placeholder="https://www.youtube.com/watch?v=..."
          onChange={(e) => { setLink(e.target.value); setErr(""); }}
          onPaste={(e) => { const v = e.clipboardData.getData("text").trim(); if (youtubeId(v)) { e.preventDefault(); onSave(v); } }}
          className="h-11 min-w-0 rounded-lg border border-edge bg-bg px-3 text-text outline-none focus:border-accent sm:flex-1" />
        <button className="cta min-h-11! px-6! text-xl!">{t.feed.firstPlay}</button>
      </div>
      <p role="status" className={`mt-3 text-sm ${err ? "font-bold text-red-400" : "text-muted"}`}>{err || t.feed.firstHelp}</p>
    </form>
  );
}

// Your own link and times for one game. Times take digits only and format themselves: 14552 -> 1:45:52
function LinkForm({ initial, onSave, onReset }: { initial: Draft; onSave: (d: Draft) => string; onReset: () => void }) {
  const [d, setD] = useState(initial);
  const [err, setErr] = useState("");
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted">{t.feed.editHelp}</p>
      <label className="block text-xs font-bold">{t.feed.videoLink}
        <input className={`${field} mt-1`} value={d.video} inputMode="url" autoComplete="off" spellCheck={false}
          dir="ltr" placeholder="https://www.youtube.com/watch?v=..." onChange={(e) => setD({ ...d, video: e.target.value })} />
      </label>
      <div className="flex gap-2">
        <label className="block flex-1 text-xs font-bold">{t.feed.startAt}
          <input className={`${field} mt-1 tabular-nums`} value={d.start} inputMode="numeric" autoComplete="off" placeholder="0:00"
            onChange={(e) => setD({ ...d, start: digitsToTime(e.target.value) })} />
        </label>
        <label className="block flex-1 text-xs font-bold">{t.feed.endAt}
          <input className={`${field} mt-1 tabular-nums`} value={d.end} inputMode="numeric" autoComplete="off" placeholder="1:45:00"
            onChange={(e) => { const v = digitsToTime(e.target.value); setD({ ...d, end: /^[0:]*$/.test(v) ? "" : v }); }} />
        </label>
      </div>
      {err && <p role="alert" className="text-xs font-bold text-accent">{err}</p>}
      <div className="flex gap-2">
        <button onClick={() => setErr(onSave(d))} className="glow rounded-lg bg-accent px-3 py-1.5 text-xs font-bold text-bg">{t.feed.save}</button>
        <button onClick={onReset} className="glow rounded-lg px-3 py-1.5 text-xs font-bold text-muted hover:text-text">{t.feed.resetGame}</button>
      </div>
    </div>
  );
}