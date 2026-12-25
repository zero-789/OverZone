import type { BoardState, Kind } from "./board";
import { madeAt, zid } from "./board";
import type { Unit } from "./units";
import { pathMetres, speedOf } from "./units";

// The replay as one timeline in seconds: everything comes in the order you made it. Pure, so it can be checked
// without a browser. A player appears where you placed it and walks its route at the point where you drew the route.
// Routes and circles made one after another (nothing drawn in between) play together: everyone moves while it closes.
export type Group = "flight" | "drawings" | "markers" | "circles" | "crew" | "teams";
export const groups: Group[] = ["flight", "drawings", "markers", "circles", "crew", "teams"];
// draw and move = speed of the two halves: things being drawn, and players and circles moving
// oneByOne was called "steps" before: with the new name everyone starts with it on
export type ReplayShow = Record<Group | "routes" | "oneByOne", boolean> & { draw: number; move: number };
export const replayAll: ReplayShow = { flight: true, drawings: true, markers: true, circles: true, crew: true, teams: true, routes: true, oneByOne: true, draw: 1, move: 1 };
export type Part = { id: string; from: number; to: number };
export type Move = { from: number; to: number; units: string[]; routeEnd: number };
export type Timeline = { steps: Part[]; circles: Part[]; moves: Move[]; parts: Part[]; end: number };

export type Thing = { group: Group; kind: Kind; id: string; at: number; hidden: boolean };
// Everything on the map that the replay can show, in the order it was made
export function thingsOf(s: BoardState, map: string): Thing[] {
  const here = <T extends { map: string }>(l: T[]) => l.filter((v) => v.map === map);
  return [
    ...here(s.items).map((v): Thing => ({ group: v.type === "flight" ? "flight" : "drawings", kind: "items", id: v.id, at: madeAt(v.id), hidden: !!v.h })),
    ...here(s.pins).map((v): Thing => ({ group: "markers", kind: "pins", id: v.id, at: madeAt(v.id), hidden: !!v.h })),
    ...here(s.units).filter((u) => u.path.length).map((v): Thing => ({ group: v.kind === "player" ? "crew" : "teams", kind: "units", id: v.id, at: madeAt(v.id), hidden: !!v.h })),
    // circles from before they had a time come last
    ...here(s.circles).sort((a, b) => (a.z ?? 0) - (b.z ?? 0)).map((v): Thing => ({ group: "circles", kind: "circles", id: zid(v), at: v.m ?? 1e15, hidden: !!v.h })),
  ].sort((a, b) => a.at - b.at);
}

const FLIGHT = 3, STEP = 0.7, MOST = 12, PLACE = 0.3, LEG = 1.2, CIRCLE = 1, SHORTEST = 2.5, LONGEST = 8;

export function timeline(s: BoardState, map: string, metres: number, show: ReplayShow): Timeline {
  const list = thingsOf(s, map).filter((v) => show[v.group] && !v.hidden);
  const units = new Map(s.units.map((u) => [u.id, u]));
  type Event = { at: number; id: string; type: "flight" | "draw" | "place" | "circle" | "route" };
  const events = list.flatMap((v): Event[] => {
    if (v.kind === "circles") return [{ at: v.at, id: v.id, type: "circle" }];
    if (v.kind !== "units") return [{ at: v.at, id: v.id, type: v.group === "flight" ? "flight" : "draw" }];
    const u = units.get(v.id)!;
    const place: Event = { at: v.at, id: v.id, type: "place" };
    return u.path.length > 1 ? [place, { at: Math.max(v.at, u.m ?? 0), id: v.id, type: "route" }] : [place];
  }).sort((a, b) => a.at - b.at);
  const moving = (e: Event) => e.type === "route" || e.type === "circle";
  if (!show.oneByOne) events.sort((a, b) => Number(moving(a)) - Number(moving(b)));

  const n = events.filter((e) => e.type === "draw").length;
  const lasts = { flight: FLIGHT, draw: show.oneByOne ? Math.min(STEP, MOST / Math.max(1, n)) : 0, place: show.oneByOne ? PLACE : 0 };
  const tl: Timeline = { steps: [], circles: [], moves: [], parts: [], end: 0 };
  const part = (id: string, to: number) => { // the same kind of thing again makes that part longer
    const last = tl.parts[tl.parts.length - 1];
    if (last?.id === id) last.to = to;
    else if (to > tl.end) tl.parts.push({ id, from: tl.end, to });
    tl.end = to;
  };
  let routes: Unit[] = [];
  let zones: string[] = [];
  const moveNow = () => {
    if (!routes.length && !zones.length) return;
    const legs = Math.max(0, ...routes.map((u) => u.path.length - 1));
    const time = Math.min(LONGEST, Math.max(legs ? Math.max(SHORTEST, legs * LEG) : 0, zones.length * CIRCLE)) / show.move;
    const from = tl.end;
    zones.forEach((id, i) => tl.circles.push({ id, from: from + (i * time) / zones.length, to: from + ((i + 1) * time) / zones.length }));
    // everyone uses one clock, so who is faster in the game arrives first here too
    tl.moves.push({ from, to: from + time, units: routes.map((u) => u.id), routeEnd: Math.max(0, ...routes.map((u) => pathMetres(u.path, metres) / speedOf(u))) });
    part("partMove", from + time);
    routes = [];
    zones = [];
  };
  for (const e of events) {
    if (e.type === "route") routes.push(units.get(e.id)!);
    else if (e.type === "circle") zones.push(e.id);
    else {
      if (e.type !== "place") moveNow(); // placing the next player does not break up the move
      const to = tl.end + lasts[e.type] / show.draw;
      tl.steps.push({ id: e.id, from: tl.end, to });
      part(e.type === "flight" ? "partFlight" : "partPlan", to);
    }
  }
  moveNow();
  if (!tl.end && list.length) tl.end = 2; // nothing takes time: hold it for a moment so Play still does something
  return tl;
}

// Where a player is along its route at second t: 0 before its move, all of it after
const moveOf = (tl: Timeline, id: string) => tl.moves.find((m) => m.units.includes(id));
export function routeTime(tl: Timeline, id: string, t: number) {
  const m = moveOf(tl, id);
  return m ? Math.max(0, Math.min(1, (t - m.from) / (m.to - m.from))) * m.routeEnd : 0;
}
// The route line shows once its move starts
export const routeUp = (tl: Timeline, id: string, t: number) => { const m = moveOf(tl, id); return !m || t >= m.from; };

// The same moment of the replay after a change of speed
export function sameMoment(was: Timeline, now: Timeline, t: number) {
  const all = (x: Timeline) => [...x.steps, ...x.moves].sort((a, b) => a.from - b.from || a.to - b.to);
  const [a, b] = [all(was), all(now)];
  const i = a.findIndex((p) => t < p.to);
  if (a.length !== b.length || i < 0) return t >= was.end ? now.end : Math.min(t, now.end);
  return b[i].from + ((t - a[i].from) / (a[i].to - a[i].from)) * (b[i].to - b[i].from);
}
