import type { Item } from "@/components/Drawing";
import type { Marker } from "./markers";
import type { Unit } from "./units";

// Everything you can put on a map, as one stack of objects: pure functions, no React.
// Shared extras on each object: o = its place in the stack (none = 0), g = the group it belongs to,
// h = hidden in the replay.
type Extra = { o?: number; g?: string; h?: boolean };
export type Zone = Extra & { map: string; x: number; y: number; d: number; z?: number; m?: number }; // z = circle number, m = when it was made
export type BoardState = { items: Item[]; pins: Marker[]; circles: Zone[]; units: Unit[] };
export type Sel = { items: string[]; pins: string[]; circles: string[]; units: string[] };
export type Kind = keyof Sel;
export type Obj = { kind: Kind; id: string; g?: string };

// The drawing space: w and h in drawing units. Markers and circles are 0..1 of both sides,
// players 0..1 of the width (y too), so on a wide video a route keeps its shape.
export type Space = { w: number; h: number };
export const square: Space = { w: 1000, h: 1000 }; // a map; the video on Map Feed is 1600 x 900
const kinds: Kind[] = ["circles", "pins", "items", "units"]; // bottom to top while nobody changed the order
type Thing = Extra & { map: string; id?: string; z?: number };
// a map has each circle once, so its number is its name (older saves have no ids)
export const zid = (c: Thing) => `${c.map}:${c.z ?? "x"}`;
const idOf = (kind: Kind, v: Thing) => (kind === "circles" ? zid(v) : v.id!);

export const madeAt = (id: string) => parseInt(id.slice(0, 8), 36) || 0; // ids start with the time they were made, in base 36

export const noSel: Sel = { items: [], pins: [], circles: [], units: [] };
export const countSel = (s: Sel) => kinds.reduce((n, k) => n + s[k].length, 0);
export const inSel = (s: Sel, o: Obj) => s[o.kind].includes(o.id);
export const toSel = (list: Obj[]): Sel =>
  Object.fromEntries(kinds.map((k) => [k, list.filter((o) => o.kind === k).map((o) => o.id)])) as Sel;

// All objects of one map, bottom first
export function objectsOf(s: BoardState, map: string): Obj[] {
  return kinds
    .flatMap((kind) => (s[kind] as Thing[]).filter((v) => v.map === map).map((v) => ({ kind, id: idOf(kind, v), g: v.g, o: v.o ?? 0 })))
    .sort((a, b) => a.o - b.o)
    .map(({ kind, id, g }) => ({ kind, id, g }));
}

// Change the selected objects. Lists without a change stay the same list, so nothing redraws for free.
function patch(s: BoardState, map: string, sel: Sel, fn: (v: Thing, kind: Kind) => Thing): BoardState {
  const next = { ...s } as Record<Kind, Thing[]>;
  for (const k of kinds) {
    if (sel[k].length) next[k] = next[k].map((v) => (v.map === map && sel[k].includes(idOf(k, v)) ? fn(v, k) : v));
  }
  return next as unknown as BoardState;
}

// Picking one member of a group picks all of it
export function withGroups(objs: Obj[], picked: Obj[]): Obj[] {
  const gs = new Set(picked.map((o) => o.g).filter(Boolean));
  return objs.filter((o) => (o.g && gs.has(o.g)) || picked.some((p) => p.kind === o.kind && p.id === o.id));
}
export const addSel = (objs: Obj[], sel: Sel, more: Obj[]) => toSel(objs.filter((o) => inSel(sel, o) || more.includes(o)));
export const dropSel = (objs: Obj[], sel: Sel, less: Obj[]) => toSel(objs.filter((o) => inSel(sel, o) && !less.includes(o)));
// shortcut: groups do not nest; grouping again makes one new group
export const setGroup = (s: BoardState, map: string, sel: Sel, g?: string) => patch(s, map, sel, (v) => ({ ...v, g }));

export const setHidden = (s: BoardState, map: string, sel: Sel, h: boolean) => patch(s, map, sel, (v) => ({ ...v, h: h || undefined }));

export function removeSel(s: BoardState, map: string, sel: Sel): BoardState {
  const next = { ...s } as Record<Kind, Thing[]>;
  for (const k of kinds) if (sel[k].length) next[k] = next[k].filter((v) => v.map !== map || !sel[k].includes(idOf(k, v)));
  return next as unknown as BoardState;
}

// Front, back, or one step. After this every old object sits below 0, so something new still lands on top.
export function reorder(s: BoardState, map: string, sel: Sel, dir: "front" | "back" | "up" | "down"): BoardState {
  const was = objectsOf(s, map);
  let now = [...was];
  const mine = was.filter((o) => inSel(sel, o));
  const rest = was.filter((o) => !inSel(sel, o));
  if (dir === "front") now = [...rest, ...mine];
  else if (dir === "back") now = [...mine, ...rest];
  else {
    const step = dir === "up" ? 1 : -1;
    const at = was.map((o, i) => (inSel(sel, o) ? i : -1)).filter((i) => i >= 0);
    if (step > 0) at.reverse();
    for (const i of at) {
      const j = i + step;
      if (j >= 0 && j < now.length && !inSel(sel, now[j])) [now[i], now[j]] = [now[j], now[i]];
    }
  }
  if (now.every((o, i) => o === was[i])) return s;
  const place = new Map(now.map((o, i) => [`${o.kind}:${o.id}`, i - now.length]));
  return patch(s, map, toSel(was), (v, k) => ({ ...v, o: place.get(`${k}:${idOf(k, v)}`) }));
}

type Spot = { x: number; y: number };
export const sameSpot = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y) < 0.15; // a share link rounds to 0.1
const isLine = (i: Item) => i.type === "line" || i.type === "arrow";
const tip = (i: Item, at: number) => ({ x: i.points.at(at)!, y: i.points.at(at + 1)! });
// Where another line can join a drawing: its ends, or the middle of range rings and the point of a cone
export const tipsOf = (i: Item): Spot[] =>
  isLine(i) || i.type === "pen" || i.type === "highlight" ? [tip(i, 0), tip(i, -2)] : i.type === "cone" || i.type === "rings" ? [tip(i, 0)] : [];
export function nearest(spots: Spot[], p: Spot, reach: number): Spot | null {
  let best: Spot | null = null, far = reach;
  for (const q of spots) {
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d <= far) { far = d; best = { x: q.x, y: q.y }; }
  }
  return best;
}
// Line ends that lie on this spot and hold no player: they move together
export const endsAt = (items: Item[], q: Spot) =>
  items.filter(isLine).flatMap((i) => ([0, 1] as const).filter((n) => !i.ends?.[n] && sameSpot(tip(i, 2 * n), q)).map((n) => ({ id: i.id, n })));

// Move the selection by dx, dy (map units) as one stiff block: when one object reaches the edge, all of them stop.
// Always called with the board as it was when the drag began, so nothing drifts.
export function moveSel(s: BoardState, map: string, metres: number, sel: Sel, dx: number, dy: number, { w, h }: Space = square): BoardState {
  const xs: number[] = [];
  const ys: number[] = [];
  const see = (p: { x: number; y: number }, tall = h) => { xs.push(p.x * w); ys.push(p.y * tall); };
  s.pins.forEach((m) => sel.pins.includes(m.id) && see(m));
  s.units.forEach((u) => sel.units.includes(u.id) && u.path.forEach((p) => see(p, w)));
  const zones = s.circles.filter((c) => c.map === map);
  const picked = zones.filter((c) => sel.circles.includes(zid(c)));
  picked.forEach((c) => see(c));
  if (xs.length) {
    dx = Math.max(Math.min(0, -Math.min(...xs)), Math.min(Math.max(0, w - Math.max(...xs)), dx));
    dy = Math.max(Math.min(0, -Math.min(...ys)), Math.min(Math.max(0, h - Math.max(...ys)), dy));
  }
  // game rule: a circle stays inside the one before it, and takes the later ones along
  let circles = sel.circles;
  const first = picked.sort((a, b) => (a.z ?? 0) - (b.z ?? 0))[0];
  if (first?.z) {
    const outer = zones.find((c) => c.z === first.z! - 1);
    if (outer) {
      const room = Math.max(0, ((outer.d - first.d) * w) / (2 * metres));
      const x = (first.x - outer.x) * w + dx;
      const y = (first.y - outer.y) * h + dy;
      const far = Math.hypot(x, y);
      if (far > room) {
        dx += x * (room / far - 1);
        dy += y * (room / far - 1);
      }
    }
    circles = zones.filter((c) => circles.includes(zid(c)) || (c.z ?? 0) > first.z!).map(zid);
  }
  if (!dx && !dy) return s;
  const at = <T extends { x: number; y: number }>(p: T, tall = h) => ({ ...p, x: p.x + dx / w, y: p.y + dy / tall });
  const next = patch(s, map, { ...sel, circles }, (v, k) => {
    if (k === "units") return { ...v, path: (v as Unit).path.map((p) => at(p, w)) } as Unit;
    if (k !== "items") return at(v as Marker) as Thing;
    const i = v as Item;
    // a line stays tied to a player that moves along with it, and lets go of one that stays
    const ends = i.ends?.map((id) => (id && sel.units.includes(id) ? id : null));
    return { ...i, ends: ends?.some(Boolean) ? ends : undefined, points: i.points.map((n, j) => n + (j % 2 ? dy : dx)) };
  });
  // lines that end on a marker follow it
  const still = s.items.filter((i) => i.map === map && !sel.items.includes(i.id));
  const pulled = s.pins.filter((m) => m.map === map && sel.pins.includes(m.id)).flatMap((m) => endsAt(still, { x: m.x * w, y: m.y * h }));
  if (!pulled.length) return next;
  return { ...next, items: next.items.map((i) => {
    const mine = pulled.filter((e) => e.id === i.id);
    return mine.length ? { ...i, points: i.points.map((v, j) => (mine.some((e) => e.n === j >> 1) ? v + (j % 2 ? dy : dx) : v)) } : i;
  }) };
}

// Copies next to the originals. Circles are left out: a map has each one once.
export function copySel(s: BoardState, map: string, sel: Sel, off: number, uid: () => string, { w, h }: Space = square): { state: BoardState; sel: Sel } {
  const ids = new Map<string, string>();
  const fresh = (id: string) => ids.get(id) ?? ids.set(id, uid()).get(id)!;
  const own = <T extends Extra>(v: T): T => ({ ...v, o: undefined, g: v.g && fresh(v.g) });
  const at = <T extends { x: number; y: number }>(p: T, tall = h) => ({ ...p, x: Math.min(1, p.x + off / w), y: Math.min(h / tall, p.y + off / tall) });
  const units = s.units.filter((u) => u.map === map && sel.units.includes(u.id)).map((u) => own({ ...u, id: fresh(u.id), path: u.path.map((p) => at(p, w)) }));
  const pins = s.pins.filter((m) => m.map === map && sel.pins.includes(m.id)).map((m) => own({ ...at(m), id: fresh(m.id) }));
  const items = s.items.filter((i) => i.map === map && sel.items.includes(i.id)).map((i) => {
    const ends = i.ends?.map((id) => (id && sel.units.includes(id) ? fresh(id) : null));
    return own({ ...i, id: fresh(i.id), ends: ends?.some(Boolean) ? ends : undefined, points: i.points.map((n) => n + off) });
  });
  const id = (v: { id: string }) => v.id;
  return {
    state: { ...s, items: [...s.items, ...items], pins: [...s.pins, ...pins], units: [...s.units, ...units] },
    sel: { items: items.map(id), pins: pins.map(id), circles: [], units: units.map(id) },
  };
}
