import { locale } from "./i18n";

// Short names and badge colours. Full names live in messages/en.json.
export const tournaments = [
  { id: "pmgc", label: "PMGC", color: "#f5c542" },
  { id: "pmwc", label: "PMWC", color: "#f0647a" },
  { id: "pmgo", label: "PMGO", color: "#4cc2ff" },
  { id: "pmpl", label: "PMPL", color: "#7ee08a" },
  { id: "pmnc", label: "PMNC", color: "#b58cff" },
] as const;

export type TournamentId = (typeof tournaments)[number]["id"];

export type Match = {
  n: number; // game number inside the day, 1-6
  map: string; // erangel | miramar | rondo
  start: string; // where this game starts in the day's video: "1:23:45", "23:45" or seconds
  end?: string; // optional: where this game ends in the same video, same format as start
  video?: string; // only if this game has its own video; otherwise the day's video is used
};
export type Day = { day: number; date: string; video: string; matches: Match[] };
export type EventInfo = {
  venue?: string;
  format?: string[];
  teams?: { name: string; via?: string }[];
  standings?: { team: string; pts: number; elims?: number }[];
  note?: string;
  sources?: string[];
};
export type FeedEvent = {
  id: string; // used in the page address: /feed/<id>
  placeholder?: boolean;
  timesPending?: boolean; // game maps and start times are not filled in yet
  season?: number; // PMGO / PMPL season, used by the feed filter
  info?: EventInfo;
  tournament: TournamentId;
  name: string;
  region: string;
  stage: string;
  date: string; // YYYY-MM-DD, first day
  days: Day[]; // 3 for most finals, sometimes 2 or 4
};

// "1:02:03" | "02:03" | "123" -> seconds
export function toSeconds(v: string) {
  return v.split(":").reduce((a, p) => a * 60 + (Number(p) || 0), 0);
}

// YouTube video id from a watch, share or embed link
export function youtubeId(url: string) {
  const m = url.match(/(?:youtu\.be\/|[?&]v=|embed\/|live\/|shorts\/)([\w-]{11})/);
  return m ? m[1] : null;
}

// An empty event for "use your own link": every game's link, start and map are set in the viewer
export const customEvent: FeedEvent = {
  id: "custom",
  tournament: "pmgc",
  name: "My own video",
  region: "Any",
  stage: "Custom",
  date: "",
  days: [{ day: 1, date: "", video: "", matches: [1, 2, 3, 4, 5, 6].map((n) => ({ n, map: "erangel", start: "0:00:00" })) }],
};

// "1:23:45" style times only
export const validTime = (v: string) => /^(\d{1,2}:)?\d{1,2}:\d{2}$|^\d+$/.test(v.trim());

// Digits only, formatted as you type: "930" -> "9:30", "14552" -> "1:45:52"
export function digitsToTime(v: string) {
  const d = v.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 6);
  if (!d) return "";
  if (d.length <= 2) return `0:${d.padStart(2, "0")}`;
  if (d.length <= 4) return `${Number(d.slice(0, -2))}:${d.slice(-2)}`;
  return `${Number(d.slice(0, -4))}:${d.slice(-4, -2)}:${d.slice(-2)}`;
}

// Countries that sit inside a wider region, so picking the region also shows them
export const regionParent: Record<string, string> = {
  Indonesia: "Southeast Asia", Malaysia: "Southeast Asia", Thailand: "Southeast Asia", Vietnam: "Southeast Asia",
  Philippines: "Southeast Asia", Singapore: "Southeast Asia", Myanmar: "Southeast Asia", Cambodia: "Southeast Asia",
  Laos: "Southeast Asia",
  India: "South Asia", Pakistan: "South Asia", Bangladesh: "South Asia", Nepal: "South Asia", "Sri Lanka": "South Asia",
};
export const inRegion = (eventRegion: string, picked: string) =>
  picked === "all" || eventRegion === picked || regionParent[eventRegion] === picked;
export const eventDate = (d: string) =>
  !d ? "" : new Date(`${d}T00:00:00`).toLocaleDateString(locale("en-US"), { year: "numeric", month: "short", day: "numeric" });
