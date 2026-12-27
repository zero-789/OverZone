import type { Track } from "./mix";

// The big catalogue: Audius (open licence, its own servers). Nothing is loaded from there before the visitor opens the songs window, comes back to a style, or has the music on with few new songs left (refill in lib/mix.ts).
// Their terms: name the artist, link the song, keep nothing longer than the visit, show their privacy policy and terms (the songs window does).
// The key is public by design (it only names the app, 500,000 calls a month), so it can stand in the code.
// shortcut: one free key for all visitors, take a bigger plan at https://api.audius.co/plans when the calls run out
const API = "https://api.audius.co/v1/tracks/", who = "api_key=0xfcb00547d3852cefe8e6851239a16dd75a29fbd8";

// how Audius finds each style. sure = only artists Audius has verified: used where there are enough of them
export const styles = {
  phonk: { query: "phonk" }, trap: { genre: "Trap", sure: true }, hiphop: { genre: "Hip-Hop/Rap", sure: true }, drill: { query: "drill" }, funk: { query: "funk brasil" },
  house: { genre: "House", sure: true }, techno: { genre: "Techno", sure: true }, dnb: { genre: "Drum & Bass", sure: true }, dubstep: { genre: "Dubstep", sure: true }, hardstyle: { genre: "Hardstyle" },
  bass: { genre: "Future Bass", sure: true }, synthwave: { query: "synthwave" }, rock: { genre: "Rock", sure: true }, metal: { genre: "Metal" }, pop: { genre: "Pop", sure: true }, latin: { genre: "Latin", sure: true },
  epic: { query: "epic cinematic" }, lofi: { genre: "Lo-Fi", sure: true }, ambient: { genre: "Ambient", sure: true },
} satisfies Record<string, { query?: string; genre?: string; sure?: boolean }>;
export type Style = keyof typeof styles;

// what fits each mood: these fill its list after our own songs
export const moodStyles: Record<string, Style[]> = { game: ["phonk", "trap", "dnb", "hardstyle", "drill", "dubstep", "metal"], road: ["house", "synthwave", "hiphop", "pop", "funk", "bass", "rock", "latin"], rest: ["lofi", "ambient"] };

export type Raw = {
  id: string; title: string; duration: number | null; permalink: string; license?: string | null; parental_warning_type?: string | null;
  is_streamable: boolean; is_stream_gated: boolean; is_unlisted: boolean; is_ai_generated?: boolean; is_ai_labeled?: boolean;
  allowed_api_keys?: string[] | null; remix_of?: { tracks?: unknown[] } | null; cover_original_song_title?: string | null; user: { name: string; is_verified: boolean };
};
// Songs that are made from somebody else's song, or named after another artist, are left out: the uploader may not own them
const TAKEN = /\b(remix|rmx|re(work|cut|make|construct\w*|imagin\w+)|bootleg|edit|flip|mash ?up|cover|refix|mixtape|dj set|podcast|episode|snippet|preview|wip|leak(ed)?|type beat|sped up|slowed|nightcore)\b/i;
export function fine(r: Raw) {
  return r.is_streamable && !r.is_stream_gated && !r.is_unlisted && !r.is_ai_generated && !r.is_ai_labeled && !r.allowed_api_keys?.length
    && !r.remix_of?.tracks?.length && !r.cover_original_song_title && !/NonCommercial/i.test(r.license ?? "")
    && (r.duration ?? 0) >= 60 && r.duration! <= 300 // longer ones take too much memory on a phone
    && !TAKEN.test(r.title.replace(/_/g, " ")) && !/\w\.(net|com|org|me|ru)\b/i.test(r.title) && (r.user.is_verified || !/\s[-–]|[-–]\s|\d{5}/.test(r.title));
}
const track = (r: Raw): Track => ({ id: `au-${r.id}`, set: "net", t: r.title.trim(), a: r.user.name.trim(), url: `${API}${r.id}/stream?${who}`, link: `https://audius.co${r.permalink}`, sure: r.user.is_verified, bad: r.parental_warning_type === "explicit" });

const PAGE = 100, kept = new Map<string, { songs: Track[]; more: boolean }>(); // for this visit only
async function ask(params: Record<string, string>, page: number, signal: AbortSignal) {
  const url = `${API}search?${new URLSearchParams({ ...params, limit: String(PAGE), offset: String(page * PAGE) })}&${who}`, had = kept.get(url);
  if (had) return had;
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(String(r.status));
  const raw = ((await r.json()) as { data?: Raw[] }).data ?? [], seen = new Set<string>();
  const songs = raw.filter(fine).map(track).filter((x) => { const k = `${x.t}|${x.a}`.toLowerCase(); return !seen.has(k) && !!seen.add(k); });
  if (params.sort_method) songs.sort((a, b) => +!!b.sure - +!!a.sure); // verified artists first, the order stays otherwise
  const got = { songs, more: raw.length >= PAGE };
  kept.set(url, got);
  return got;
}
export const search = (query: string, page: number, signal: AbortSignal) => ask({ query }, page, signal);
export function ofStyle(id: Style, page: number, signal: AbortSignal) {
  const { query, genre, sure } = styles[id] as { query?: string; genre?: string; sure?: boolean };
  return ask({ sort_method: "popular", ...(query && { query }), ...(genre && { genre }), ...(sure && { is_verified: "true" }) }, page, signal);
}
// a mood goes through its styles in turn: page 0 is the first style, page 1 the second...
export async function ofMood(mood: string, page: number, signal: AbortSignal) {
  const l = moodStyles[mood], turn = Math.floor(page / l.length);
  const got = await ofStyle(l[page % l.length], turn, signal);
  return { songs: got.songs, more: turn < 5 };
}
