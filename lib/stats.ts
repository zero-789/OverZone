import { cloudGet, cloudKeys, cloudSave } from "./cloud";
import { locale, t } from "./i18n";
import { statMaps } from "./maps";
import { uid } from "./plans";
import { FIELDS, printGap, type Field } from "./readCard";

// Results of scrims and tournaments. One account row each, "scrim:<id>", and one row "players" with the names.
export type Kind = "scrim" | "tournament";
export type Line = { p: string } & Partial<Record<Field, number>>; // p = player id
export type Game = { id: string; date: string; place: number | null; teams: number | null; map: string; team?: string; sorted?: true; rows: Line[] }; // date = YYYY-MM-DD, no team = your own, sorted = the team was checked against its players
export type Meet = { id: string; name: string; kind: Kind; games: Game[] };
export type Player = { id: string; name: string; prints: string[] }; // prints = pictures of the name, see readCard.ts
export type Played = { meet: Meet; game: Game; n: number }; // n = number of the game on its day

const value = (key: string) => (cloudGet(key) as { v?: unknown } | undefined)?.v;
export const listPlayers = () => (value("players") as Player[] | undefined) ?? [];
export const listMeets = () => withTeams(cloudKeys("scrim:").map((k) => ({ ...(value(k) as Omit<Meet, "id">), id: k.slice(6) })), listPlayers());
export const saveMeet = ({ id, ...v }: Meet) => cloudSave(`scrim:${id}`, { v });
export const savePlayers = (v: Player[]) => cloudSave("players", { v });

// the page of a scrim or tournament, or of one game in it
export const hrefOf = (m: { id: string; kind: Kind }, game = "") => `/stats/${m.kind}s?meet=${encodeURIComponent(m.id)}${game && `&game=${encodeURIComponent(game)}`}`;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const findPlayer = (all: Player[], name: string) => all.find((p) => same(p.name, name));
// The same scrim = same name on the same day. A tournament keeps its name over several days.
export const findMeet = (all: Meet[], kind: Kind, name: string, date: string) =>
  all.find((m) => m.kind === kind && same(m.name, name) && (kind === "tournament" || m.games.some((g) => g.date === date)));

// Two teams never share a player, so the players tell which team a card belongs to
export type Squad = { team: string; names: string[] };
const tagOf = (names: string[]) => {
  const all = names.map((n) => n.trim().toUpperCase());
  for (let n = 6; n > 1; n--) {
    const tag = all.map((x) => x.slice(0, n)).find((x) => /^[A-Z0-9]+$/.test(x) && all.filter((y) => y.startsWith(x)).length >= Math.max(2, Math.min(3, all.length)));
    if (tag) return tag;
  }
  return "";
};
// label = the team it was saved under. It only loses it when none of its players ever played in that team
export function teamFor(names: string[], squads: Squad[], label?: string): string {
  const mine = names.map((n) => n.trim().toLowerCase()).filter(Boolean);
  const shared = (s: Squad) => s.names.filter((n) => mine.includes(n.trim().toLowerCase())).length;
  const used = (name: string) => squads.some((s) => same(s.team, name));
  if (label !== undefined && (!mine.length || !used(label) || squads.some((s) => same(s.team, label) && shared(s)))) return label;
  const best = squads.reduce<Squad | null>((a, s) => (shared(s) && shared(s) >= (a ? shared(a) : 0) ? s : a), null);
  if (best) return best.team;
  if (!mine.length || !used("")) return "";
  const tag = tagOf(names);
  return tag && !used(tag) ? tag : t.stats.teamOf.replace("{name}", () => names.find((n) => n.trim())!.trim());
}
export const squadOf = (g: Game, players: Player[]): Squad => ({ team: g.team ?? "", names: g.rows.map((r) => players.find((p) => p.id === r.p)?.name ?? "") });
// games saved before teams were told apart get their team here; nothing is written until that scrim is saved again
export function withTeams(meets: Meet[], players: Player[]): Meet[] {
  const squads = meets.flatMap((m) => m.games.filter((g) => g.sorted).map((g) => squadOf(g, players))), found = new Map<Game, string>();
  for (const { game } of playedOf(meets)) if (!game.sorted) {
    const s = squadOf(game, players), team = teamFor(s.names, squads, s.team);
    found.set(game, team); squads.push({ ...s, team });
  }
  return meets.map((m) => ({ ...m, games: m.games.map((g) => (g.sorted ? g : { ...g, team: found.get(g) || undefined, sorted: true as const })) }));
}

// every game, oldest first, numbered per day and team
export const playedOf = (meets: Meet[]): Played[] =>
  meets.flatMap((meet) => {
    const count: Record<string, number> = {};
    return meet.games.map((game) => ({ meet, game, n: (count[game.date + (game.team ?? "")] = (count[game.date + (game.team ?? "")] ?? 0) + 1) }));
  }).sort((a, b) => a.game.date.localeCompare(b.game.date) || a.meet.id.localeCompare(b.meet.id) || a.n - b.n);

export const EACH = "*"; // the team per player: its numbers divided by the players on the card
// one number of one game: a player's own, or the team's ("" = whole team)
export function numberOf(game: Game, field: Field, who: string): number | null {
  const v = game.rows.filter((r) => !who || who === EACH || r.p === who).map((r) => r[field]).filter((x): x is number => x !== undefined);
  if (!v.length) return null;
  if (field === "survived" && who !== EACH) return Math.max(...v); // the team lives as long as its last player
  const sum = v.reduce((a, b) => a + b, 0);
  return field === "rating" || who === EACH ? sum / v.length : sum;
}
// over many games. A game without that number (a card that doesn't show it) doesn't count
export function overall(list: Game[], field: Field, who: string, total = false): number | null {
  const v = list.map((g) => numberOf(g, field, who)).filter((x): x is number => x !== null);
  if (!v.length) return null;
  const sum = v.reduce((a, b) => a + b, 0);
  return total && field !== "rating" ? sum : sum / v.length;
}
// many = an average of more than one game: always with one decimal, so a column reads evenly
export const show = (n: number | null, field: Field, total = false, many = false) => {
  if (n === null) return "–";
  const whole = total ? field !== "rating" && field !== "survived" : field === "damage" || field === "health";
  return n.toLocaleString(locale("en-US"), { maximumFractionDigits: whole ? 0 : 1, minimumFractionDigits: !whole && (many || field === "survived" || field === "rating") ? 1 : 0 });
};

// two uploads of one screenshot have the same numbers
export const sign = (rows: Partial<Record<Field, number>>[]) => JSON.stringify(rows.map((r) => FIELDS.map((f) => r[f] ?? null)).sort());

// Names for the rows of one card: the closest known picture of a name, each name once
export function guessNames(prints: string[], known: { name: string; print: string }[]) {
  const pairs = prints.flatMap((p, row) => known.map((k) => ({ row, name: k.name, gap: printGap(p, k.print) }))).filter((x) => x.gap < 0.2).sort((a, b) => a.gap - b.gap);
  const out = prints.map(() => "");
  for (const x of pairs) if (!out[x.row] && !out.includes(x.name)) out[x.row] = x.name;
  return out;
}

// names -> player ids. New names become players, and each picture of a name is kept for next time
export function withPlayers(all: Player[], rows: { name: string; print: string }[]) {
  const players = [...all];
  const ids = rows.map(({ name, print }) => {
    let i = players.findIndex((p) => same(p.name, name));
    if (i < 0) i = players.push({ id: uid(), name: name.trim(), prints: [] }) - 1;
    const p = players[i];
    if (print && !p.prints.some((x) => printGap(x, print) < 0.06)) players[i] = { ...p, prints: [print, ...p.prints].slice(0, 4) };
    return p.id;
  });
  return { players, ids };
}

export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const dayName = (d: string, o: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) => new Date(`${d}T00:00:00`).toLocaleDateString(locale("en-GB"), o);
export const monthName = (m: string) => dayName(`${m}-01`, { month: "long", year: "numeric" });
export const mapName = (id: string) => statMaps.find((m) => m.id === id)?.name ?? (id ? t.stats.otherMap : "");
export const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));
