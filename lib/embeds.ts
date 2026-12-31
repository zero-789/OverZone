// A playlist the visitor pastes: only Spotify, Apple Music and YouTube, and only in their own players. The address of the player is built here from the checked parts, never taken as it was pasted.
export type Embed = { by: "spotify" | "apple" | "youtube"; key: string; src?: string; id?: string; list?: string };
const SPOTIFY = /^(?:\/intl-[a-z-]+)?(?:\/user\/[^/]+)?\/(playlist|album|track|artist|show|episode)\/([A-Za-z0-9]{22})\/?$/;
const APPLE = /^\/([a-z]{2})\/(playlist|album|song)\/(?:[^/]+\/)?(pl\.[A-Za-z0-9.-]+|\d+)\/?$/;

export function embed(text: string): Embed | null {
  const s = text.trim().replace(/^spotify:(\w+):(\w+)$/, "https://open.spotify.com/$1/$2");
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
  const host = u.hostname.replace(/^(www|m)\./, "");
  if (host === "open.spotify.com") {
    const m = SPOTIFY.exec(u.pathname);
    return m && { by: "spotify", key: `https://open.spotify.com/${m[1]}/${m[2]}`, src: `https://open.spotify.com/embed/${m[1]}/${m[2]}?theme=0` };
  }
  if (host === "music.apple.com") {
    const m = APPLE.exec(u.pathname), song = /^\d+$/.exec(u.searchParams.get("i") ?? "")?.[0], at = m && `${m[1]}/${m[2]}/${m[3]}${song ? `?i=${song}` : ""}`;
    return m && { by: "apple", key: `https://music.apple.com/${at}`, src: `https://embed.music.apple.com/${at}${song ? "&" : "?"}theme=dark` };
  }
  if (host === "youtube.com" || host === "music.youtube.com" || host === "youtu.be") {
    const id = /^[\w-]{11}$/.exec(u.searchParams.get("v") ?? (host === "youtu.be" ? u.pathname.slice(1) : ""))?.[0];
    const list = /^(?!WL|LL|LM|RD)[\w-]{12,64}$/.exec(u.searchParams.get("list") ?? "")?.[0]; // the lists only the owner can open, and YouTube's endless mixes, don't play on other sites
    return id || list ? { by: "youtube", key: `https://www.youtube.com/${list ? `playlist?list=${list}` : `watch?v=${id}`}`, id: list ? undefined : id, list } : null;
  }
  return null;
}
