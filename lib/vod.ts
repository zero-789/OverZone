// VOD review: up to four recordings of the same match, side by side. Pure rules only (scripts/check-board.mjs tests them);
// the videos themselves run in components/useVods.ts
export const MAX = 4;
export type Rect = { x: number; y: number; w: number; h: number };
// off: file time = shared time + off. file and size only recognise the same recording next time; the video itself is never kept. link: see lib/tape.ts
export type VodPlayer = { name: string; off: number; file?: string; size?: number; link?: string };
// a bookmark with its own drawings (their `map` is its id) and the picture it was made in: a player, or -1 = all of them
export type Moment = { id: string; t: number; text: string; who: number };
export type Review = { name: string; at: number; players: VodPlayer[]; moments: Moment[] };

export const fresh = (): Review => ({ name: "", at: Date.now(), players: Array.from({ length: MAX }, () => ({ name: "", off: 0 })), moments: [] });
export const reviewKey = (id: string) => `vod:${id}`;
export const isReview = (key: string) => /^vod:[^:]+$/.test(key); // not its drawings, "vod:<id>:board:history"

// All pictures share one board of 2 x 2 frames, so a drawing stays on its player in the big picture and in all four
export const FRAME_W = 1600, FRAME_H = 900;
export const frameOf = (i: number): Rect => ({ x: (i % 2) * FRAME_W, y: Math.floor(i / 2) * FRAME_H, w: FRAME_W, h: FRAME_H });
export const frameAt = (p: { x: number; y: number }) => (p.x < FRAME_W ? 0 : 1) + (p.y < FRAME_H ? 0 : 2);

// The shared time runs from the first picture of any recording to the last one
export function spanOf(tapes: { off: number; dur: number }[]) {
  const known = tapes.filter((v) => v.dur > 0);
  if (!known.length) return { lo: 0, hi: 0 };
  return { lo: Math.min(...known.map((v) => -v.off)), hi: Math.max(...known.map((v) => v.dur - v.off)) };
}
export const inTape = (at: number, dur: number) => at >= 0 && at < dur - 0.05;

// A video that runs beside the leading one: a small gap is closed by playing a little faster or slower (it has no sound), a big one by a jump
// fixed (TikTok) = it has one speed: too early it waits, too late it jumps
// loose (YouTube) = it has steps of 0.25 only and tells its time roughly: `now` is its speed at this moment, so it stays on its way until the gap is closed
export function follow(gap: number, speed: number, loose?: { now: number; fixed?: boolean }): { jump: true } | { jump: false; rate: number; wait?: boolean } {
  if (Math.abs(gap) > 1.5) return { jump: true };
  if (loose?.fixed) return gap > 0.6 ? { jump: true } : { jump: false, rate: speed, wait: gap < -0.3 };
  if (loose) {
    if (Math.abs(gap) < (loose.now === speed ? 0.2 : 0.06)) return { jump: false, rate: speed };
    if (gap > 0 && speed >= 2) return Math.abs(gap) > 0.5 ? { jump: true } : { jump: false, rate: speed }; // it can't go faster
    return { jump: false, rate: Math.max(0.25, speed + (gap > 0 ? 0.25 : -0.25)) };
  }
  return { jump: false, rate: Math.abs(gap) < 0.03 ? speed : speed * Math.max(0.6, Math.min(1.6, 1 + gap * 1.5)) };
}

// Which place each picked file gets: its own from last time, else the first free one. `into` = the place it was picked for
export function seats(players: VodPlayer[], open: boolean[], files: { name: string; size: number }[], into?: number) {
  const taken = [...open], out: (number | null)[] = files.map(() => null);
  const give = (f: number, i: number) => { if (i < 0) return; out[f] = i; taken[i] = true; };
  if (into !== undefined && files.length === 1) { out[0] = into; return out; }
  files.forEach((f, n) => give(n, players.findIndex((p, i) => !taken[i] && p.file === f.name && p.size === f.size)));
  files.forEach((f, n) => { if (out[n] === null) give(n, players.findIndex((p, i) => !taken[i] && !p.file && !p.link)); });
  files.forEach((f, n) => { if (out[n] === null) give(n, taken.indexOf(false)); });
  return out;
}

// clear: room a window takes at the left. The pictures stand in the middle, and step aside for it as far as there is space
// Where the big picture and the small ones stand. Beside it or under it, whichever leaves the big one larger
export function layout({ x, y, w, h }: Rect, small: number, { gap, bar, clear = 0 }: { gap: number; bar?: number; clear?: number }): { area: Rect; strip: Rect[] } {
  const ratio = FRAME_W / FRAME_H;
  const put = (all: number) => x + Math.max((w - all) / 2, Math.min(clear, w - all));
  const fitted = (fh0: number) => {
    const fw = Math.max(1, Math.min(w, fh0 * ratio)), fh = fw / ratio;
    return { area: { x: put(fw), y: w < fh0 ? y : y + (fh0 - fh) / 2, w: fw, h: fh }, strip: [] as Rect[] };
  };
  if (!small || (bar && w > h)) return fitted(h); // a phone on its side: the tool bar has a button for each player
  if (bar) { // names only
    const { area } = fitted(h - bar - gap), one = (w - gap * (small - 1)) / small;
    return { area, strip: Array.from({ length: small }, (_, i) => ({ x: x + i * (one + gap), y: area.y + area.h + gap, w: one, h: bar })) };
  }
  // three small ones are together as high (or as wide) as the big one
  const beside = Math.min((w - gap) * 0.75, h * ratio), under = Math.min(w, (h - gap) * 0.75 * ratio);
  if (beside >= under) {
    const bh = beside / ratio, sh = (bh - 2 * gap) / 3, sw = sh * ratio, left = put(beside + sw + gap), top = y + (h - bh) / 2;
    return { area: { x: left, y: top, w: beside, h: bh }, strip: Array.from({ length: small }, (_, i) => ({ x: left + beside + gap, y: top + i * (sh + gap), w: sw, h: sh })) };
  }
  const bh = under / ratio, sw = (under - 2 * gap) / 3, sh = sw / ratio, left = put(under);
  return { area: { x: left, y, w: under, h: bh }, strip: Array.from({ length: small }, (_, i) => ({ x: left + i * (sw + gap), y: y + bh + gap, w: sw, h: sh })) };
}
