"use client";

/* eslint-disable react-hooks/refs -- the refs handed on here are only read in handlers, effects and message events */

import { useRef, useState } from "react";
import type { Space } from "@/lib/board";
import { t } from "@/lib/i18n";
import { useKept } from "@/lib/store";
import type { UnitKind } from "@/lib/units";
import ClipPlayer, { PlayerControls } from "./ClipPlayer";
import Icon from "./Icons";
import { chip } from "./MapUi";
import VideoBoard, { Bars, Frame } from "./VideoBoard";

// Drawings live in a 16:9 space that is stretched over the video exactly like the video itself
const space: Space = { w: 1600, h: 900 };
const whole = { x: 0, y: 0, ...space };
// the 16:9 picture fills the box, the long side is cropped, never letterboxed
const frame = ({ size }: Bars): Frame => ({ area: { x: 0, y: 0, w: size.width, h: size.height }, part: whole, cover: true });

// A tournament video from YouTube with the Maps tools on top. A click on nothing plays / pauses.
export default function StreamBoard({ src, frameKey, title, board, videoOn, onVideo, empty, onPanel, onBusy, onPlay, overlay, clip, onPrev, onNext }: {
  src: string | null; frameKey: string; title: string; board: string;
  videoOn: boolean; onVideo: () => void; onPanel: () => void;
  onBusy: (busy: boolean) => void; onPlay: () => void; // a tool is in hand on a phone; the video was started
  empty: React.ReactNode; // shown in the middle while the game has no video
  overlay?: (roster: (kind: UnitKind) => React.ReactNode) => React.ReactNode;
  clip: { start: number; end: number }; onPrev?: () => void; onNext?: () => void;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const video = useRef<PlayerControls | null>(null);
  const [perKm] = useKept(`${board}:scale`, 0); // from the old "Set scale" button: keeps rings drawn with it the same size
  const v = (id: keyof PlayerControls) => () => video.current?.[id]();
  // A hidden video stays loaded, so it keeps its place. A game picked while it is hidden loads when it is shown.
  const [seen, setSeen] = useState(videoOn ? frameKey : "");
  if (videoOn && seen !== frameKey) setSeen(frameKey);
  const loaded = !!src && (videoOn || seen === frameKey);

  return (
    <VideoBoard page="feed" board={board} space={space} metres={perKm ? (space.w * 1000) / perKm : 8000} frame={frame}
      onPanel={onPanel} onBusy={onBusy} overlay={overlay} playing={videoOn && !!src} onTap={v("toggle")}
      own={{
        video: onVideo, play: v("toggle"), back10: v("back10"), fwd10: v("fwd10"), mute: v("mute"), louder: v("louder"), quieter: v("quieter"),
        prevGame: () => onPrev?.(), nextGame: () => onNext?.(),
      }}
      picture={({ view, zoom }) => loaded && (
        <iframe ref={frameRef} key={frameKey} title={title} src={src!}
          style={{ width: (view.scale / zoom) * space.w, height: (view.scale / zoom) * space.h, transform: `translate3d(${view.x}px,${view.y}px,0) scale(${zoom})`, transformOrigin: "0 0" }}
          className={`absolute left-0 top-0 max-w-none border-0 ${videoOn ? "" : "invisible"}`} referrerPolicy="strict-origin-when-cross-origin"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
      )}
      covers={() => videoOn && !src && <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center p-6">{empty}</div>}
      player={({ zoom, zoomBy, resetZoom }) => loaded && (
        <ClipPlayer key={frameKey} frameRef={frameRef} controlsRef={video} hidden={!videoOn} start={clip.start} end={clip.end} onPrev={onPrev} onNext={onNext} onPlay={onPlay}
          zoom={zoom} onZoom={zoomBy} onZoomReset={resetZoom} />
      )}
      lead={(b) => (
        <>
          <button onClick={() => b.run("last")} aria-pressed={!b.busy} data-tip={t.feed.watchTip} className={`${chip(!b.busy)} flex h-9 shrink-0 pointer-coarse:hidden items-center gap-1.5`}>
            <Icon name="scout" className="size-4" /> {t.feed.watch}
          </button>
          <span className="mx-1 h-6 w-px shrink-0 bg-line pointer-coarse:hidden" />
        </>
      )} />
  );
}
