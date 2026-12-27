"use client";

import { useState } from "react";
import type { BoardState, Kind } from "@/lib/board";
import { zid } from "@/lib/board";
import { fmtClock } from "@/lib/clock";
import { t } from "@/lib/i18n";
import { markerTypes } from "@/lib/markers";
import { Group, ReplayShow, Thing, Timeline, groups, thingsOf } from "@/lib/replay";
import { Player, usePlayhead } from "@/lib/units";
import Icon, { IconName } from "./Icons";
import { useTip } from "./Keymap";
import { IconBtn, SwitchRow, chip } from "./MapUi";
import { toolLabel } from "./ToolDock";

const rates = [0.5, 1, 2, 4];
const words = t.replay as unknown as Record<string, string>;
const icons: Record<Group, IconName> = { flight: "flight", drawings: "pen", markers: "pin", circles: "circle", crew: "user", teams: "users" };

// Play, back to start and the seek bar. In the panel, and on the map while a replay runs.
// slim = one line on a phone, where the map needs the room
export function Transport({ player, tl, onPlay, slim = false }: { player: Player; tl: Timeline; onPlay: () => void; slim?: boolean }) {
  const s = usePlayhead(player);
  const tip = useTip();
  const now = s.t ?? 0;
  const at = s.t === null ? undefined : tl.parts.find((x) => now < x.to) ?? tl.parts[tl.parts.length - 1];
  const time = <bdi dir="ltr">{fmtClock(now * 1000)} / {fmtClock(Math.ceil(tl.end) * 1000)}</bdi>, low = slim ? "max-sm:hidden short:hidden" : "";
  return (
    <div dir="ltr" className="flex items-center gap-2">
      <button onClick={s.playing ? player.pause : onPlay} disabled={tl.end <= 0} aria-label={s.playing ? t.replay.pause : t.replay.play}
        data-tip={tip(s.playing ? t.replay.pause : t.replay.play, "replay")}
        className="glow grid size-11 shrink-0 place-items-center rounded-full bg-accent text-bg disabled:opacity-40">
        <Icon name={s.playing ? "pause" : "play"} className="size-4" />
      </button>
      <div className="min-w-0 flex-1">
        <input type="range" min={0} max={Math.max(1, tl.end)} step={0.05} value={now} disabled={tl.end <= 0} aria-label={t.replay.title}
          onChange={(e) => player.seek(Number(e.target.value))} className="block h-5 w-full cursor-pointer accent-[#ffb020]" />
        {/* the parts of the replay under the bar, and the name of the one that is playing */}
        <div aria-hidden className={`flex gap-0.5 ${low}`}>
          {tl.parts.map((x) => <span key={x.from} style={{ width: `${((x.to - x.from) / tl.end) * 100}%` }} className={`h-0.5 ${x === at ? "bg-accent" : "bg-line"}`} />)}
        </div>
        <p className={`mt-1.5 flex justify-between text-xs leading-none text-muted ${low}`}>
          <span>{at && words[at.id]}</span>
          <span className="tabular-nums">{time}</span>
        </p>
      </div>
      {slim && <span className="hidden shrink-0 text-xs tabular-nums text-muted max-sm:block short:block">{time}</span>}
    </div>
  );
}

// "Line 2", "Danger 1", "Circle 3", "Player 1": what one thing is called in the list, and its colour
function useNames(board: BoardState, list: Thing[]) {
  const seen: Record<string, number> = {};
  const nth = (word: string) => `${word} ${(seen[word] = (seen[word] ?? 0) + 1)}`;
  return new Map(list.map((v): [string, { name: string; color: string }] => {
    const key = v.kind + v.id;
    if (v.kind === "units") { const u = board.units.find((x) => x.id === v.id)!; return [key, { name: u.name, color: u.color }]; }
    if (v.kind === "circles") { const c = board.circles.find((x) => zid(x) === v.id)!; return [key, { name: c.z ? `${t.map.zone} ${c.z}` : t.map.zone, color: "#ffffff" }]; }
    if (v.kind === "pins") { const p = board.pins.find((x) => x.id === v.id)!; return [key, { name: nth(t.markers[p.type]), color: markerTypes.find((m) => m.id === p.type)!.color }]; }
    const i = board.items.find((x) => x.id === v.id)!;
    return [key, { name: (i.type === "text" && i.text) || nth(toolLabel(i.type)), color: i.color }];
  }));
}

export default function ReplayPanel({ player, tl, show, setShow, board, map, onHide, onPick, onPlay }: {
  player: Player; tl: Timeline; show: ReplayShow; setShow: (s: ReplayShow) => void; board: BoardState; map: string;
  onHide: (kind: Kind, id: string, hidden: boolean) => void; onPick: (kind: Kind, id: string) => void; onPlay: () => void;
}) {
  const s = usePlayhead(player);
  const [open, setOpen] = useState<Group | null>(null);
  const things = thingsOf(board, map);
  const names = useNames(board, things);
  const flip = (id: Group | "routes" | "oneByOne") => setShow({ ...show, [id]: !show[id] });
  const speed = (id: "draw" | "move") => (
    <div role="group" aria-label={words[`${id}Speed`]} className="flex items-center gap-1">
      <span className="flex-1 text-sm font-bold">{words[`${id}Speed`]}</span>
      {rates.map((v) => <button key={v} aria-pressed={show[id] === v} onClick={() => setShow({ ...show, [id]: v })} className={chip(show[id] === v)}>{v}×</button>)}
    </div>
  );
  return (
    <div className="px-1">
      {!things.length ? <p className="pb-2 text-sm leading-relaxed">{t.replay.empty}</p> : <Transport player={player} tl={tl} onPlay={onPlay} />}
      <div className="mt-3 grid gap-1.5">{speed("draw")}{speed("move")}</div>
      <div className="mt-4 flex items-center justify-between">
        <p className="text-xs font-bold text-muted">{t.replay.show}</p>
        <button onClick={player.stop} disabled={s.t === null} className="glow flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-bold text-muted hover:text-text disabled:opacity-40">
          <Icon name="rotl" className="size-3.5" /> {t.replay.reset}
        </button>
      </div>
      {groups.map((id) => {
        const list = things.filter((v) => v.group === id);
        const hidden = list.filter((v) => v.hidden).length;
        if (!list.length) return null;
        return (
          <div key={id}>
            <div className="flex items-center">
              <button onClick={() => setOpen(open === id ? null : id)} aria-expanded={open === id} aria-label={`${words[id]}: ${t.replay.each}`} data-tip={t.replay.each}
                className="glow flex min-h-9 shrink-0 items-center gap-1 rounded-md px-1 text-muted hover:text-text">
                <Icon name="chevron" className={`size-4 transition-transform duration-150 ${open === id ? "" : "-rotate-90"}`} />
                <Icon name={icons[id]} className="size-4" />
              </button>
              <SwitchRow label={`${words[id]} · ${hidden ? t.replay.some.replace("{n}", String(list.length - hidden)).replace("{all}", String(list.length)) : list.length}`} on={show[id]} toggle={() => flip(id)} />
            </div>
            {open === id && (
              <ul className={`mb-1 ms-3 border-s border-line ps-2 ${show[id] ? "" : "opacity-50"}`}>
                {list.map((v) => {
                  const { name, color } = names.get(v.kind + v.id)!;
                  return (
                    <li key={v.id} className="flex items-center">
                      <button onClick={() => onPick(v.kind, v.id)} data-tip={t.replay.find} className={`glow flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 text-start text-sm ${v.hidden ? "text-muted line-through" : ""}`}>
                        <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: color }} /><span className="truncate">{name}</span>
                      </button>
                      <IconBtn icon={v.hidden ? "eyeOff" : "eye"} active={v.hidden} label={(v.hidden ? t.replay.unhide : t.replay.hide).replace("{name}", () => name)} onClick={() => onHide(v.kind, v.id, !v.hidden)} />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
      <div className="mt-2 border-t border-line pt-2">
        <SwitchRow label={t.replay.routes} on={show.routes} toggle={() => flip("routes")} />
        <SwitchRow label={t.replay.steps} on={show.oneByOne} toggle={() => flip("oneByOne")} />
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted">{t.replay.note}</p>
    </div>
  );
}
