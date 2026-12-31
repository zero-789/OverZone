import type { Item } from "@/components/Drawing";
import { BoardState, madeAt } from "./board";
import { client, cloudGet, cloudKeys, cloudOn, cloudRemove, cloudSave } from "./cloud";
import type { StoredMap } from "./customMaps";
import { Marker, markerTypes } from "./markers";

// A strategy: everything on one map, under a name. Saved in the account ("plan:<id>") or packed into a link.
export type Plan = { name: string; map: string; data: BoardState; at?: string };
export type SavedPlan = Plan & { id: string };
export type SharedPlan = Plan & { own?: StoredMap }; // own = the sender's own map, it travels with the strategy
export const none: BoardState = { items: [], pins: [], circles: [], units: [] };
const kinds = ["items", "pins", "circles", "units"] as const;

export const onMap = (s: BoardState, map: string) =>
  Object.fromEntries(kinds.map((k) => [k, (s[k] as { map: string }[]).filter((x) => x.map === map)])) as unknown as BoardState;
export const isEmpty = (s: BoardState) => kinds.every((k) => !s[k].length);

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const listPlans = (): SavedPlan[] =>
  cloudKeys("plan:").map((k) => ({ ...(cloudGet(k) as { v: Plan }).v, id: k.slice(5) })).sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
// The same name on the same map is the same strategy: it is updated. savePlan gives its id, "" = not saved
export const samePlan = (name: string, map: string) => listPlans().find((p) => p.map === map && p.name.toLowerCase() === name.trim().toLowerCase());
export function savePlan(p: Plan) {
  if (!cloudOn()) return "";
  const id = samePlan(p.name, p.map)?.id ?? uid();
  cloudSave(`plan:${id}`, { v: { ...p, name: p.name.trim(), at: new Date().toISOString() } });
  return id;
}
export const removePlan = (id: string) => cloudRemove(`plan:${id}`);

// ---------- the link: the strategy, packed small. It waits in the database under 10 characters (share_plan() in
// docs/database.sql). When that can't be reached, the whole strategy goes in the link itself: long, but it works
export async function shortCode(code: string) {
  const { data } = await client().then((sb) => sb.rpc("share_plan", { code }));
  return typeof data === "string" ? data : code;
}
export async function openShort(id: string) {
  if (id.length !== 10) return id;
  const { data } = await client().then((sb) => sb.rpc("open_shared", { id }));
  return typeof data === "string" ? data : "";
}

// Drop the points of a stroke that nobody would miss (Ramer-Douglas-Peucker, 0.7 of 1000 = about 6 m)
export function thin(p: number[], eps = 0.7): number[] {
  const last = p.length / 2 - 1;
  if (last < 2) return p;
  const keep = new Set([0, last]);
  const todo = [[0, last]];
  while (todo.length) {
    const [a, b] = todo.pop()!;
    const [ax, ay, dx, dy] = [p[a * 2], p[a * 2 + 1], p[b * 2] - p[a * 2], p[b * 2 + 1] - p[a * 2 + 1]];
    const len = Math.hypot(dx, dy);
    let far = -1;
    let most = eps;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = [p[i * 2] - ax, p[i * 2 + 1] - ay];
      const d = len ? Math.abs(x * dy - y * dx) / len : Math.hypot(x, y);
      if (d > most) { most = d; far = i; }
    }
    if (far > 0) { keep.add(far); todo.push([a, far], [far, b]); }
  }
  return [...keep].sort((a, b) => a - b).flatMap((i) => [p[i * 2], p[i * 2 + 1]]);
}

export const pipe = async (data: Uint8Array<ArrayBuffer>, by: CompressionStream | DecompressionStream, max: number) => {
  const reader = new Blob([data]).stream().pipeThrough(by).getReader();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) throw new Error("too big"); // a small link can unpack to gigabytes
    parts.push(value as Uint8Array<ArrayBuffer>);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
};
const MAX = 2_000_000;

// Your own map goes along as a smaller picture after a dot: "<strategy>.<picture>". Too big for the link itself, so it needs the database
const PIC = 500_000; // characters, see share_plan()
const text64 = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const bytes64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
async function smallPicture(url: string) {
  const img = new window.Image(), c = document.createElement("canvas"), s = c.width = c.height = 1280;
  img.src = url;
  await img.decode();
  c.getContext("2d")!.drawImage(img, 0, 0, s, s); // own maps are always square
  for (const q of [0.8, 0.65, 0.5, 0.35, 0.2]) {
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", q)), text = blob && text64(new Uint8Array(await blob.arrayBuffer()));
    if (text && text.length < PIC) return text;
  }
  throw new Error("picture");
}
export async function shareLink(p: Plan, own?: { name: string; km: number; url: string }) {
  const code = await packPlan(p, own);
  if (!own) return shortCode(code).catch(() => code);
  const short = await shortCode(`${code}.${await smallPicture(own.url)}`);
  if (short.length !== 10) throw new Error("share");
  return short;
}

export async function packPlan(p: Plan, own?: { name: string; km: number }) {
  const r = (n: number, by: number) => Math.round(n * by) / by;
  const ids = new Map<string, string>(); // short ids; lines keep holding on to their players
  const id = (v: string) => ids.get(v) ?? (ids.set(v, ids.size.toString(36)), ids.get(v)!);
  // short ids in the order things were made, so the replay keeps its order; "made" = the place in that order
  const order = [...p.data.items, ...p.data.pins, ...p.data.units].map((v) => ({ id: v.id, at: madeAt(v.id) })).sort((a, b) => a.at - b.at);
  order.forEach((v) => id(v.id));
  const made = (m?: number) => (m === undefined ? undefined : order.filter((v) => v.at <= m).length - 0.5);
  const small = {
    name: p.name, map: p.map, own: own && { name: own.name, km: own.km },
    data: {
      items: p.data.items.map((i) => ({
        ...i, map: undefined, area: undefined, id: id(i.id), g: i.g && id(i.g), ends: i.ends?.map((e) => e && id(e)),
        points: (i.type === "pen" || i.type === "highlight" ? thin(i.points) : i.points).map((n) => r(n, 10)),
      })),
      pins: p.data.pins.map((m) => ({ ...m, map: undefined, id: id(m.id), g: m.g && id(m.g), x: r(m.x, 1e4), y: r(m.y, 1e4) })),
      circles: p.data.circles.map((c) => ({ ...c, map: undefined, m: made(c.m), g: c.g && id(c.g), x: r(c.x, 1e4), y: r(c.y, 1e4), d: Math.round(c.d) })),
      // pictures would make the link far too long
      units: p.data.units.map((u) => ({ ...u, map: undefined, photo: undefined, lib: undefined, m: made(u.m), id: id(u.id), g: u.g && id(u.g), path: u.path.map((q) => ({ x: r(q.x, 1e4), y: r(q.y, 1e4) })) })),
    },
  };
  const z = await pipe(new TextEncoder().encode(JSON.stringify(small)), new CompressionStream("deflate-raw"), MAX);
  return text64(z);
}

// A link can come from anyone: every value is checked, and anything odd is left out
export async function unpackPlan(all: string, maps: string[]): Promise<SharedPlan | null> {
  try {
    const [code, pic] = all.split(".");
    const raw = JSON.parse(new TextDecoder().decode(await pipe(bytes64(code), new DecompressionStream("deflate-raw"), MAX)));
    if (!pic) return cleanPlan(raw, maps);
    const jpeg = bytes64(pic), sum = new Uint8Array(await crypto.subtle.digest("SHA-256", jpeg));
    if (jpeg[0] !== 0xff || jpeg[1] !== 0xd8) return null;
    const id = `custom-${[...sum.slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("")}`; // the same map opened twice is one map
    const plan = cleanPlan({ ...raw, map: id }, [id]), km = Number(raw.own?.km);
    return plan && { ...plan, own: { id, name: String(raw.own?.name ?? "").slice(0, 24) || plan.name, km: km >= 1 && km <= 16 ? km : 8, blob: new Blob([jpeg], { type: "image/jpeg" }) } };
  } catch {
    return null;
  }
}

const itemTypes = ["pen", "highlight", "line", "arrow", "rect", "circle", "text", "rings", "cone", "flight"];
type Loose = Record<string, unknown>;
// a small picture inside a file: only a real picture, never an address
export const cleanPhoto = (v: unknown) => (typeof v === "string" && v.length < 80_000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) ? v : undefined);
export const cleanColour = (v: unknown) => (typeof v === "string" && /^#[0-9a-f]{3,8}$/i.test(v) ? v : "#ffb020");
export function cleanPlan(raw: unknown, maps: string[]): Plan | null {
  const o = raw as { name?: unknown; map?: unknown; data?: Loose } | null;
  if (!o || typeof o !== "object" || !maps.includes(o.map as string) || !o.data) return null;
  const map = o.map as string;
  const salt = uid();
  const list = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max).filter((x): x is Loose => !!x && typeof x === "object") : []);
  const num = (v: unknown, lo: number, hi: number, or: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : or);
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
  const colour = cleanColour;
  const id = (v: unknown) => `${str(v, 12) || uid()}-${salt}`; // new ids: opening it twice can't clash
  const extra = (x: Loose) => ({ ...(typeof x.o === "number" && Number.isFinite(x.o) ? { o: x.o } : {}), ...(typeof x.g === "string" ? { g: id(x.g) } : {}), ...(x.h === true ? { h: true } : {}), ...(typeof x.m === "number" ? { m: num(x.m, 0, 1e15, 0) } : {}) });
  const units = list(o.data.units, 100).map((u) => {
    const path = list(u.path, 200).map((q) => ({ x: num(q.x, 0, 1, 0.5), y: num(q.y, 0, 1, 0.5) }));
    const photo = cleanPhoto(u.photo);
    return {
      ...(photo ? { photo } : {}), id: id(u.id), map, kind: u.kind === "team" ? "team" as const : "player" as const, name: str(u.name, 40), color: colour(u.color),
      mode: u.mode === "vehicle" ? "vehicle" as const : "foot" as const, path,
      ...(Array.isArray(u.cp) ? { cp: path.map((_, i) => Math.round(num((u.cp as unknown[])[i], 0, 999, i))) } : {}), ...extra(u),
    };
  });
  const items = list(o.data.items, 1000).flatMap((i) => {
    const points = (Array.isArray(i.points) ? i.points.slice(0, 4000) : []).map((n) => num(n, -2000, 3000, 0));
    const least = i.type === "text" || i.type === "rings" ? 2 : 4;
    if (!itemTypes.includes(i.type as string) || points.length < least || points.length % 2) return [];
    const ends = Array.isArray(i.ends) ? [0, 1].map((k) => (typeof (i.ends as unknown[])[k] === "string" ? id((i.ends as string[])[k]) : null)) : undefined;
    return [{
      id: id(i.id), map, type: i.type as Item["type"], color: colour(i.color), points, width: num(i.width, 1, 60, 4), size: num(i.size, 4, 400, 24),
      step_m: num(i.step_m, 5, 5000, 100), angle: num(i.angle, 1, 360, 60), fill: i.fill === true, fillAlpha: num(i.fillAlpha, 0, 1, 0.25),
      fillColor: i.fillColor ? colour(i.fillColor) : "", rot: num(i.rot, -360, 360, 0), ...(typeof i.text === "string" ? { text: str(i.text, 300) } : {}),
      ...(ends?.some(Boolean) ? { ends: ends.map((e) => (units.some((u) => u.id === e) ? e : null)) } : {}), ...extra(i),
    } satisfies Item];
  });
  return {
    name: str(o.name, 60) || "OverZone", map,
    data: {
      items, units,
      pins: list(o.data.pins, 500).filter((m) => markerTypes.some((x) => x.id === m.type))
        .map((m) => ({ id: id(m.id), map, type: m.type as Marker["type"], x: num(m.x, 0, 1, 0.5), y: num(m.y, 0, 1, 0.5), ...extra(m) })),
      circles: list(o.data.circles, 30).map((c) => ({ map, x: num(c.x, 0, 1, 0.5), y: num(c.y, 0, 1, 0.5), d: num(c.d, 1, 20000, 1000), ...(typeof c.z === "number" ? { z: Math.round(num(c.z, 0, 20, 1)) } : {}), ...extra(c) })),
    },
  };
}
