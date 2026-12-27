import type { Cell, Sheet } from "./excel";
import { locale, t } from "./i18n";
import { statMaps } from "./maps";
import { FIELDS, type Field } from "./readCard";
import { type Game, type Played, type Player, fill, mapName, numberOf, overall } from "./stats";

// The tables behind the Stats page, for Excel and CSV. The same numbers as on the page
type Side = { name: string; games: Game[]; who: string };
export type Parts = "games" | "compare" | "players" | "charts";
export const LAST = 5; // games in one point of the form line
export const PLACES = () => [[t.stats.won, 1, 1], ["#2 – #5", 2, 5], ["#6 – #10", 6, 10], ["#11 +", 11, 999]] as const;
export const averages = (v: number[]) => v.map((_, i) => { const of = v.slice(Math.max(0, i - LAST + 1), i + 1); return of.reduce((a, b) => a + b, 0) / of.length; });

// `t` only inside functions: the server reads this file too
const neat = (n: number | null) => (n === null ? null : Math.round(n * 100) / 100), names = () => FIELDS.map((f) => t.stats.fields[f]);
const low = (x: string) => x.toLocaleLowerCase(locale("en")); // İ and I are two letters in Turkish
const averagesOf = (games: Game[], who: string) => FIELDS.map((f) => neat(overall(games, f, who)));

export function gameRows(list: Played[], people: Map<string, string>): Cell[][] {
  return [[t.stats.date, t.stats.name, t.stats.type, t.stats.game, t.stats.teamName, t.stats.map, t.stats.place, t.stats.teamsIn, t.stats.player, ...names()],
    ...list.flatMap(({ meet, game: g, n }) => g.rows.map((r): Cell[] => [{ date: g.date }, meet.name, t.stats.kind[meet.kind], n, g.team ?? t.stats.myTeam, mapName(g.map), g.place, g.teams, people.get(r.p) ?? "", ...FIELDS.map((f) => r[f])]))];
}
export function compareSheet(a: Side, b: Side): Sheet {
  // the five of the shape come first, so its chart can use them
  const order: Field[] = ["elims", "damage", "assists", "rescue", "survived", "health", "recall", "rating"];
  const twins = a.name === b.name ? [`${a.name} (1)`, `${b.name} (2)`] : [a.name, b.name];
  const rows = order.map((f): Cell[] => { const x = overall(a.games, f, a.who), y = overall(b.games, f, b.who), top = Math.max(x ?? 0, y ?? 0); return [t.stats.fields[f], neat(x), neat(y), { share: x === null ? null : top && x / top }, { share: y === null ? null : top && y / top }]; });
  const series = [{ col: 3, head: 1 }, { col: 4, head: 2 }];
  return {
    name: t.stats.views.compare, rows: [[t.stats.average, ...twins, ...twins.map((n) => fill(t.stats.sheetShare, { name: n }))], ...rows, [t.stats.games, a.games.length, b.games.length]],
    charts: [{ type: "bar", title: `${twins[0]} / ${twins[1]}`, cats: 0, from: 1, to: 8, series, share: true }, { type: "radar", title: t.stats.sheetShape, cats: 0, from: 1, to: 5, series, share: true }],
  };
}
export function playerSheets(list: Played[], players: Player[], field: Field, cols: { name: string; sub: string; games: Played[] }[], whoField: Field): Sheet[] {
  const all = list.map((p) => p.game), here = players.filter((p) => all.some((g) => g.rows.some((r) => r.p === p.id)));
  if (!here.length) return [];
  const sum = whoField !== "survived" && whoField !== "rating", events = [...cols].reverse();
  const table = events.map((c): Cell[] => [`${c.name}, ${c.sub}`, ...here.map((p) => neat(overall(c.games.map((x) => x.game), whoField, p.id, sum)))]);
  return [
    { name: t.stats.views.players, rows: [[t.stats.player, t.stats.games, ...names()], ...here.map((p): Cell[] => { const g = all.filter((x) => x.rows.some((r) => r.p === p.id)); return [p.name, g.length, ...averagesOf(g, p.id)]; })],
      charts: [{ type: "column", title: `${t.stats.fields[field]}, ${low(t.stats.average)}`, cats: 0, from: 1, to: here.length, series: [{ col: 2 + FIELDS.indexOf(field) }] }] },
    { name: t.stats.whoWhat, rows: [[t.stats.name, ...here.map((p) => p.name)], ...table],
      charts: [{ type: "column", title: `${t.stats.whoWhat}: ${t.stats.fields[whoField]}`, cats: 0, from: Math.max(1, table.length - 11), to: table.length, series: here.map((_, i) => ({ col: i + 1 })) }] }, // the newest twelve
  ];
}
export function chartSheets(list: Played[], field: Field, who: string): Sheet[] {
  const dots = list.filter((p) => numberOf(p.game, field, who) !== null), v = dots.map((p) => numberOf(p.game, field, who)!), form = averages(v), label = t.stats.fields[field];
  const onMap = statMaps.map((m) => ({ m, g: list.filter((p) => p.game.map === m.id).map((p) => p.game) })).filter((x) => x.g.length), at = list.flatMap((p) => p.game.place ?? []);
  const out: Sheet[] = [];
  if (dots.length) out.push({ name: t.stats.form, rows: [[t.stats.game, t.stats.date, t.stats.name, t.stats.map, t.stats.place, label, fill(t.stats.sheetForm, { n: LAST })], ...dots.map((p, i): Cell[] => [i + 1, { date: p.game.date }, p.meet.name, mapName(p.game.map), p.game.place, neat(v[i]), neat(form[i])])],
    charts: [{ type: "line", title: `${t.stats.form}, ${label}`, cats: 0, from: 1, to: dots.length, series: [{ col: 5, color: "B8C0CC" }, { col: 6 }] }] });
  if (onMap.length) out.push({ name: t.stats.versus.maps, rows: [[t.stats.map, t.stats.games, ...names()], ...onMap.map(({ m, g }): Cell[] => [m.name, g.length, ...averagesOf(g, who)])],
    charts: [{ type: "column", title: `${label}, ${low(t.stats.onMaps)}`, cats: 0, from: 1, to: onMap.length, series: [{ col: 2 + FIELDS.indexOf(field) }] }] });
  if (at.length) out.push({ name: t.stats.sheetPlaces, rows: [[t.stats.place, t.stats.games], ...PLACES().map(([name, a, b]): Cell[] => [name, at.filter((x) => x >= a && x <= b).length])], charts: [{ type: "column", title: t.stats.places, cats: 0, from: 1, to: PLACES().length, series: [{ col: 1 }] }] });
  return out;
}
