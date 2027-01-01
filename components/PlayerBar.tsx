"use client";

import { t } from "@/lib/i18n";
import { useTip } from "./Keymap";
import { IconBtn } from "./MapUi";

// an iPhone or iPad keeps the loudness on its own buttons: what a page sets there is ignored
let settable: boolean | undefined;
export const canSetVolume = () => (settable ??= (() => { const v = document.createElement("video"); v.volume = 0.5; return v.volume === 0.5; })());

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const fmtTime = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

type Side = { label: string; go?: () => void };
export type Sound = { volume: number; silent: boolean; set: (level: number) => void; mute: () => void };

// The bar under a video, the same for a tournament game (ClipPlayer) and your own recordings (VodPlayer).
// Under 800 px it is always two rows: VideoBoard knows it too, so the tool bar above never covers it.
export default function PlayerBar({ time, lo, hi, known, step, playing, onToggle, onBack, onForward, onSlide, onSlideEnd, prev, next, sound, zoom, onZoom, onZoomReset, marks, extra }: {
  time: number; lo: number; hi: number; known: boolean; step: number;
  playing: boolean; onToggle: () => void; onBack: () => void; onForward: () => void;
  onSlide: (v: number) => void; onSlideEnd: () => void;
  prev: Side; next: Side; sound: Sound;
  zoom: number; onZoom: (factor: number) => void; onZoomReset: () => void;
  marks?: { id: string; t: number; on: boolean }[]; extra?: React.ReactNode; // extra: more buttons. A phone then has no room for prev and next
}) {
  const tip = useTip();
  const side = extra ? "max-sm:hidden" : "contents", zooms = extra ? "max-sm:hidden pointer-coarse:short:hidden" : "max-sm:hidden", steps = extra ? `${zooms} pointer-coarse:max-[1023px]:hidden` : zooms;
  return (
    <div data-bars dir="ltr" className="absolute inset-x-3 bottom-3 z-20 mx-auto flex max-w-4xl flex-wrap items-center gap-1 max-[399px]:gap-0 rounded-2xl max-[799px]:justify-between float p-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
      <span className={side}><IconBtn icon="prev" label={prev.label} disabled={!prev.go} onClick={() => prev.go?.()} /></span>
      <IconBtn icon="rotl" label={tip(t.feed.back10, "back10")} onClick={onBack} />
      <IconBtn icon={playing ? "pause" : "play"} active label={tip(playing ? t.replay.pause : t.replay.play, "play")} onClick={onToggle} />
      <IconBtn icon="rotr" label={tip(t.feed.fwd10, "fwd10")} onClick={onForward} />
      <span className={side}><IconBtn icon="next" label={next.label} disabled={!next.go} onClick={() => next.go?.()} /></span>
      {extra}
      <div className="order-last flex w-full items-center gap-2 px-1 min-[800px]:order-none min-[800px]:w-auto min-[800px]:flex-1">
        <span className="w-10 text-end text-xs tabular-nums">{fmtTime(time - lo)}</span>
        <span className="relative flex min-w-0 flex-1">
          <input type="range" aria-label={t.feed.seek} min={lo} max={hi} step={step} value={clamp(time, lo, hi)} disabled={!known}
            onChange={(e) => onSlide(Number(e.target.value))}
            onPointerUp={(e) => { onSlideEnd(); e.currentTarget.blur(); }} onKeyUp={onSlideEnd} onBlur={onSlideEnd}
            className="h-6 min-w-0 flex-1 cursor-pointer accent-[#ffb020] disabled:opacity-40" />
          {/* the middle of the slider's knob runs from 8 px to 8 px before the end */}
          {marks?.map((m) => <span key={m.id} aria-hidden className={`pointer-events-none absolute -top-0.5 h-2 w-1 -translate-x-1/2 rounded-full ${m.on ? "bg-white" : "bg-link"}`} style={{ left: `calc(8px + (100% - 16px) * ${clamp((m.t - lo) / Math.max(0.01, hi - lo), 0, 1)})` }} />)}
        </span>
        <span className="w-10 text-xs tabular-nums text-muted">{known ? fmtTime(hi - lo) : "–:––"}</span>
      </div>
      <IconBtn icon={sound.silent ? "mute" : "volume"} label={tip(sound.silent ? t.feed.unmute : t.feed.mute, "mute")} onClick={sound.mute} />
      {/* phones set the loudness with their own buttons */}
      {canSetVolume() && <input type="range" aria-label={t.feed.volume} data-tip={`${t.feed.volume} ${sound.silent ? 0 : sound.volume}%`} min={0} max={100} step={5} value={sound.silent ? 0 : sound.volume}
        onChange={(e) => sound.set(Number(e.target.value))} className={`h-6 w-20 cursor-pointer accent-[#ffb020] ${zooms}`} />}
      <span className="mx-1 h-6 w-px shrink-0 bg-line max-sm:hidden" />
      {/* phones pinch */}
      <span className={steps}><IconBtn icon="minus" label={tip(t.map.zoomOut, "zoomOut")} disabled={zoom <= 1} onClick={() => onZoom(1 / 1.25)} /></span>
      <span className={steps}><IconBtn icon="plus" label={tip(t.map.zoomIn, "zoomIn")} disabled={zoom >= 4} onClick={() => onZoom(1.25)} /></span>
      <span className={extra ? steps : "max-[399px]:hidden"}><IconBtn icon="home" label={tip(t.map.reset, "fit")} disabled={zoom === 1} onClick={onZoomReset} /></span>
    </div>
  );
}
