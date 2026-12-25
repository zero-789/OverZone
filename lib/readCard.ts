import shapes from "@/data/digits.json";

// Reads the end-of-game result card of PUBG Mobile from its pixels, in the browser: nothing is uploaded.
// The game always draws its numbers in the same typeface, so each glyph is compared with known ones (data/digits.json).
// Works for every game language. Names are read by lib/readNames.ts. The picture of a name is remembered too, so a name you corrected stays right.

export type Pixels = { data: Uint8ClampedArray | Uint8Array; width: number; height: number }; // RGBA
export type Glyph = { x0: number; y0: number; x1: number; y1: number; peak: number; n: number };
export type Box = { x: number; y: number; w: number; h: number }; // parts of the picture, 0..1
export const FIELDS = ["elims", "assists", "damage", "survived", "health", "rescue", "recall", "rating"] as const;
export type Field = (typeof FIELDS)[number];
export type Letter = { x0: number; x1: number; flat: boolean | null }; // where in the name box, and if its left side is flat like a D (null = not clear)
export type ReadRow = { stats: Partial<Record<Field, number>>; unsure: Field[]; name: Box; line: Box; numbers: Box; print: string; letters: Letter[] };
export type ReadCard = { place: number | null; teams: number | null; mode: Box | null; size: number; rows: ReadRow[] }; // mode = the small line with the map, under the place. size = height of the numbers, as a part of the picture

export const W = 10, H = 14; // size of a glyph sample

// light text: how much brighter a pixel is than what is around it
export function contrast({ data, width: w, height: h }: Pixels) {
  const sum = new Float64Array((w + 1) * (h + 1));
  const v = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let line = 0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      v[y * w + x] = (data[i] + data[i + 1]) / 2; // white and the gold of the MVP row are both bright here
      line += v[y * w + x];
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + line;
    }
  }
  const R = 22, out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const a = Math.max(0, y - R), b = Math.min(h, y + R + 1);
    for (let x = 0; x < w; x++) {
      const l = Math.max(0, x - R), r = Math.min(w, x + R + 1);
      const mean = (sum[b * (w + 1) + r] - sum[a * (w + 1) + r] - sum[b * (w + 1) + l] + sum[a * (w + 1) + l]) / ((b - a) * (r - l));
      out[y * w + x] = Math.max(0, v[y * w + x] - mean);
    }
  }
  return out;
}

// connected bright spots
export function blobs(c: Float32Array, w: number, h: number, min: number): Glyph[] {
  const seen = new Uint8Array(w * h), out: Glyph[] = [], stack: number[] = [];
  for (let s = 0; s < c.length; s++) {
    if (seen[s] || c[s] < min) continue;
    const g = { x0: w, y0: h, x1: 0, y1: 0, peak: 0, n: 0 };
    stack.push(s); seen[s] = 1;
    while (stack.length) {
      const p = stack.pop()!, x = p % w, y = (p - x) / w;
      g.n++; g.peak = Math.max(g.peak, c[p]);
      g.x0 = Math.min(g.x0, x); g.x1 = Math.max(g.x1, x); g.y0 = Math.min(g.y0, y); g.y1 = Math.max(g.y1, y);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy, q = ny * w + nx;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[q] || c[q] < min) continue;
        seen[q] = 1; stack.push(q);
      }
    }
    out.push(g);
  }
  return out;
}

// a glyph as W x H grey values, stretched to its own box, plus how wide it is for its height
export function sample(c: Float32Array, w: number, g: Glyph) {
  const gw = g.x1 - g.x0 + 1, gh = g.y1 - g.y0 + 1, out: number[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ax = g.x0 + (x * gw) / W, bx = g.x0 + ((x + 1) * gw) / W, ay = g.y0 + (y * gh) / H, by = g.y0 + ((y + 1) * gh) / H;
    let s = 0, n = 0;
    for (let py = Math.floor(ay); py < by; py++) for (let px = Math.floor(ax); px < bx; px++) {
      const k = (Math.min(px + 1, bx) - Math.max(px, ax)) * (Math.min(py + 1, by) - Math.max(py, ay));
      s += Math.min(1, c[py * w + px] / (g.peak * 0.8)) * k; n += k;
    }
    out.push(s / n);
  }
  return { px: out, wide: gw / gh };
}

type Shape = { d: string; w: number; p: string };
const known = (shapes as Shape[]).map((s) => ({ d: s.d, wide: s.w, px: [...s.p].map((ch) => parseInt(ch, 36) / 35) }));

// the closest digit. margin = how much better it is than the next other digit
export function classify(c: Float32Array, w: number, g: Glyph, from = known) {
  const s = sample(c, w, g), best = new Map<string, number>();
  for (const k of from) {
    let e = 0;
    for (let i = 0; i < s.px.length; i++) e += (s.px[i] - k.px[i]) ** 2;
    e = e / s.px.length + (s.wide - k.wide) ** 2 * 1.5;
    if (e < (best.get(k.d) ?? Infinity)) best.set(k.d, e);
  }
  const [a, b] = [...best].sort((x, y) => x[1] - y[1]);
  return a ? { d: a[0], err: a[1], margin: (b?.[1] ?? 1) - a[1] } : { d: "?", err: 1, margin: 0 };
}

type Digit = { d: string; err: number; margin: number; g: Glyph };
const tall = (g: Glyph) => g.y1 - g.y0 + 1;
const mid = (g: Glyph) => (g.y0 + g.y1) / 2;
const LIMIT = 0.075; // a worse match is not a digit

// numbers that touch ("22", "75") are one spot: cut it where the pieces look most like digits
function digits(c: Float32Array, w: number, g: Glyph): Digit[] {
  const h = tall(g), gw = g.x1 - g.x0 + 1;
  const one = classify(c, w, g);
  if (gw < h * 0.62 && one.err < LIMIT) return [{ ...one, g }];
  const tried = new Map<string, Digit | null>();
  const piece = (a: number, b: number): Digit | null => {
    const key = `${a}:${b}`;
    if (!tried.has(key)) {
      const p = { x0: b, x1: a, y0: g.y1, y1: g.y0, peak: g.peak, n: 0 };
      for (let y = g.y0; y <= g.y1; y++) for (let x = a; x <= b; x++) if (c[y * w + x] > g.peak * 0.35) {
        p.n++; p.x0 = Math.min(p.x0, x); p.x1 = Math.max(p.x1, x); p.y0 = Math.min(p.y0, y); p.y1 = Math.max(p.y1, y);
      }
      tried.set(key, p.n && tall(p) > h * 0.85 ? { ...classify(c, w, p), g: p } : null);
    }
    return tried.get(key)!;
  };
  const low = Math.max(3, Math.round(h * 0.16)), high = Math.round(h * 0.6);
  let best: Digit[] = one.err < LIMIT ? [{ ...one, g }] : [], score = best.length ? one.err + 0.01 : LIMIT;
  const walk = (from: number, done: Digit[], sum: number) => {
    if (done.length > 3) return;
    for (let to = from + low - 1; to <= Math.min(g.x1, from + high); to++) {
      const left = g.x1 - to;
      if (left > 0 && left < low) continue;
      const p = piece(from, to);
      if (!p || p.err > LIMIT) continue;
      const all = [...done, p];
      if (left <= 0) {
        if ((sum + p.err) / all.length < score) { score = (sum + p.err) / all.length; best = all; }
      } else walk(to + 1, all, sum + p.err);
    }
  };
  if (gw < h * 2.4) walk(g.x0, [], 0);
  return best;
}

type Token = { x0: number; x1: number; text: string; dot: boolean; unit: boolean; sure: boolean };

// where the columns of the shared card stand, elims = 0 and rating = 1. The same on every card
const LAYOUT = [0, 0.157, 0.299, 0.438, 0.577, 0.718, 0.858, 1];
// Too much is unclear to know the columns by what is in them: lay the known card over the numbers that were found
function fit(found: { x: number; n: number }[], size: number) {
  let best = { score: 0, hits: 0, at: [] as number[] };
  for (const a of found) for (const b of found) for (let i = 0; i < 7; i++) for (let j = i + 1; j < 8; j++) {
    const wide = (b.x - a.x) / (LAYOUT[j] - LAYOUT[i]);
    if (wide < size * 15 || wide > size * 40) continue;
    const at = LAYOUT.map((v) => a.x + (v - LAYOUT[i]) * wide);
    const near = at.map((v) => found.filter((k) => Math.abs(k.x - v) < size * 0.6).reduce((n, k) => Math.max(n, k.n), 0));
    const score = near.reduce((n, k) => n + k, 0), hits = near.filter(Boolean).length;
    if (score > best.score) best = { score, hits, at };
  }
  return best.hits >= 6 ? best.at : null;
}

export function readCard(p: Pixels): ReadCard | null {
  const { width: w, height: h } = p;
  const c = contrast(p);
  const all = blobs(c, w, h, 45).filter((g) => g.n > 5 && tall(g) < h * 0.12);
  const found = all.filter((g) => tall(g) >= 11 && tall(g) <= 70 && g.x1 - g.x0 < tall(g) * 2.4).flatMap((g) => digits(c, w, g));

  // lines of digits of one height
  const lines: { m: number; h: number; list: Digit[] }[] = [];
  for (const d of [...found].sort((a, b) => mid(a.g) - mid(b.g))) {
    const l = lines.find((x) => Math.abs(x.m - mid(d.g)) < x.h * 0.22 && tall(d.g) / x.h > 0.84 && tall(d.g) / x.h < 1.19);
    if (l) l.list.push(d); else lines.push({ m: mid(d.g), h: tall(d.g), list: [d] });
  }
  const tokens = (l: { m: number; h: number; list: Digit[] }) => {
    const out: (Token & { list: Digit[] })[] = [];
    for (const d of l.list.sort((a, b) => a.g.x0 - b.g.x0)) {
      const last = out.at(-1);
      if (last && d.g.x0 - last.x1 < l.h * 0.55) { last.list.push(d); last.x1 = d.g.x1; }
      else out.push({ x0: d.g.x0, x1: d.g.x1, text: "", dot: false, unit: false, sure: true, list: [d] });
    }
    // letters and spots of the same height on this line that are no digit: a number next to one may be cut short
    const odd = all.filter((g) => Math.abs(mid(g) - l.m) < l.h * 0.22 && tall(g) > l.h * 0.88 && !l.list.some((d) => d.g.x0 <= g.x1 && d.g.x1 >= g.x0));
    for (const k of out) {
      k.text = k.list.map((d) => d.d).join("");
      k.sure = k.list.every((d) => d.err < 0.045 && d.margin > 0.006) && !odd.some((g) => g.x1 > k.x0 - l.h * 0.55 && g.x0 < k.x1 + l.h * 0.55);
      const end = k.list.at(-1)!.g, before = k.list.at(-2)?.g;
      const bright = (x0: number, x1: number, y0: number, y1: number) => {
        let n = 0;
        for (let y = Math.max(0, Math.round(y0)); y <= Math.min(h - 1, y1); y++) for (let x = Math.max(0, Math.round(x0)); x <= Math.min(w - 1, x1); x++) if (c[y * w + x] > end.peak * 0.3) n++;
        return n;
      };
      // the dot stands low between the last two digits, with nothing above it
      if (before) k.dot = bright(before.x1 + 1, end.x0 - 1, end.y1 - l.h * 0.22, end.y1) >= 2 && end.x0 - before.x1 > l.h * 0.2;
      k.unit = bright(end.x1 + 2, end.x1 + l.h * 0.7, end.y0 + l.h * 0.4, end.y1) > l.h * 0.5;
    }
    return out;
  };
  const read = lines.map((l) => ({ ...l, t: tokens(l) }));

  // the table = the lines whose numbers stand under each other
  const x = (t: Token) => (t.x0 + t.x1) / 2;
  let rows: typeof read = [];
  for (const a of read.filter((l) => l.t.length >= 5)) {
    const same = read.filter((l) => Math.abs(l.h - a.h) < a.h * 0.3 && l.t.filter((t) => a.t.some((k) => Math.abs(x(k) - x(t)) < a.h * 0.9)).length >= 5);
    if ((same.length > 1 || a.t.length > 6) && same.length > rows.length) rows = same;
  }
  if (!rows.length) return null;
  const size = rows.map((r) => r.h).sort((a, b) => a - b)[rows.length >> 1];
  type Column = { x: number; list: Token[] };
  const columns = (list: Token[], few = rows.length / 2) => {
    const cols: Column[] = [];
    for (const t of list) {
      const col = cols.find((k) => Math.abs(k.x - x(t)) < size * 1.4);
      if (col) { col.list.push(t); col.x += (x(t) - col.x) / col.list.length; } else cols.push({ x: x(t), list: [t] });
    }
    return cols.filter((k) => k.list.length > few).sort((a, b) => a.x - b.x);
  };
  const table = columns(rows.flatMap((r) => r.t));
  const most = (k: Column, what: "dot" | "unit") => k.list.filter((t) => t[what]).length * 2 > k.list.length;
  // survived is the one with a unit after it; elims, assists and damage always stand before it
  const s = table.findIndex((k, i) => i > 2 && most(k, "unit") && k.list.filter((t) => t.text.length > 1).length * 2 > k.list.length); // one short or half-read time must not lose the whole card
  const laid = s < 0 ? fit(columns(rows.flatMap((r) => r.t), 0).map((k) => ({ x: k.x, n: k.list.length })), size) : null;
  if (s < 0 && !laid) return null;
  const after = table.slice(s + 1), at = after.findIndex((k, i) => i > 1 && (most(k, "dot") || i === 3));
  const plain = (at < 0 ? after : after.slice(0, at)).slice(0, 3);
  const field = new Map<Field, number>(laid ? FIELDS.map((f, i) => [f, laid[i]]) : [["elims", table[s - 3].x], ["assists", table[s - 2].x], ["damage", table[s - 1].x], ["survived", table[s].x]]);
  if (!laid) (plain.length === 3 ? (["health", "rescue", "recall"] as const) : (["rescue", "recall"] as const)).forEach((f, i) => plain[i] && field.set(f, plain[i].x));
  // on the screen inside the game the rating stands before the elims, often a bit smaller
  const beside = (m: number) => read.filter((l) => Math.abs(l.m - m) < size * 1.2).flatMap((l) => l.t);
  const rating = laid ? { x: laid[7] } : after[at] ?? columns(rows.flatMap((r) => beside(r.m)).filter((t) => t.text.length > 1 && x(t) < table[s - 3].x - size * 2 && x(t) > table[s - 3].x - size * 12)).at(-1);
  if (rating) field.set("rating", rating.x);

  const first = laid ? laid[0] : at >= 0 || !rating ? table[s - 3].x : rating.x; // names stand left of this
  const list = rows.sort((a, b) => a.m - b.m).slice(0, 4).map((r): ReadRow => {
    const stats: ReadRow["stats"] = {}, unsure: Field[] = [];
    for (const [f, at] of field) {
      const near = (t: Token) => Math.abs(x(t) - at) < size * 1.6;
      let t = r.t.find(near);
      // the best player's rating is a little lower and smaller, under the letters MVP
      if (!t && f === "rating") t = beside(r.m).find((k) => near(k) && k.text.length > 1);
      const tenth = f === "survived" || f === "rating";
      if (t) stats[f] = tenth ? Number(t.text) / 10 : Number(t.text);
      if (laid || !t || !t.sure || (tenth && t.text.length < 2) || (f === "survived" && stats[f]! > 40) || (f === "rating" && stats[f]! > 100)) unsure.push(f);
    }
    const named = nameOf(c, all, p, r.m, size, first), end = Math.min(1, (Math.max(...field.values()) + size * 2.5) / w), from = (Math.min(...field.values()) - size * 1.5) / w;
    return { stats, unsure, ...named, line: { ...named.name, w: end - named.name.x }, numbers: { ...named.name, x: from, w: end - from } };
  });
  return { ...placeOf(c, w, h, rows[0].m, size, all), size: size / h, rows: list };
}

// The picture of the name: letters on this line, left of the badge and the numbers
function nameOf(c: Float32Array, all: Glyph[], { width: w, height: h }: Pixels, m: number, size: number, first: number) {
  const on = all.filter((g) => Math.abs(mid(g) - m) < size && g.x1 < first - size * 1.5 && g.x0 > first - size * 24).sort((a, b) => a.x0 - b.x0);
  const parts: Glyph[] = [];
  for (const g of on) {
    if (tall(g) > size * 1.7 || g.x1 - g.x0 > size * 3.4) { if (parts.length) break; continue; } // the badge
    if (tall(g) < size * 0.15) continue;
    if (parts.length && g.x0 - parts.at(-1)!.x1 > size * 1.6) break;
    parts.push(g);
  }
  if (!parts.length) return { name: { x: Math.max(0, first - size * 23) / w, y: (m - size) / h, w: (size * 9) / w, h: (size * 2) / h }, print: "", letters: [] };
  const g = { x0: Math.min(...parts.map((k) => k.x0)), x1: Math.max(...parts.map((k) => k.x1)), y0: Math.min(...parts.map((k) => k.y0)), y1: Math.max(...parts.map((k) => k.y1)), peak: Math.max(...parts.map((k) => k.peak)), n: 0 };
  const from = g.x0 - size * 0.4, wide = g.x1 - g.x0 + size * 0.8;
  const base = parts.map((k) => k.y1).sort((a, b) => a - b)[parts.length >> 1]; // letters that touch hang below the others
  const letters = parts.filter((k) => tall(k) > size * 0.7 && Math.abs(k.y1 - base) < size * 0.1 && k.x1 - k.x0 < tall(k)).map((k) => ({ x0: (k.x0 - from) / wide, x1: (k.x1 - from) / wide, flat: flat(c, w, k) }));
  return { name: { x: from / w, y: (m - size) / h, w: wide / w, h: (size * 2) / h }, print: printOf(c, w, g, size), letters };
}

// a D has full corners on the left and cut ones on the right, an O has the same on both sides
function flat(c: Float32Array, w: number, g: Glyph) {
  const a = Math.max(2, Math.round((g.x1 - g.x0 + 1) * 0.25)), b = Math.max(2, Math.round(tall(g) * 0.14));
  let left = 0, right = 0;
  for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) for (const row of [g.y0 + y, g.y1 - y]) {
    left += Math.min(1, c[row * w + g.x0 + x] / g.peak); right += Math.min(1, c[row * w + g.x1 - x] / g.peak);
  }
  const more = (left - right) / (a * b * 2);
  return more > 0.25 ? true : more < 0.15 ? false : null;
}

const PW = 40, PH = 8;
// a small fingerprint of the name: its width, then PW x PH grey steps
function printOf(c: Float32Array, w: number, g: Glyph, size: number) {
  let out = `${Math.round(((g.x1 - g.x0) / size) * 10)}:`;
  const gw = g.x1 - g.x0 + 1, gh = g.y1 - g.y0 + 1;
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
    let s = 0, n = 0;
    const ax = Math.floor(g.x0 + (x * gw) / PW), bx = Math.max(ax + 1, Math.floor(g.x0 + ((x + 1) * gw) / PW)), ay = Math.floor(g.y0 + (y * gh) / PH), by = Math.max(ay + 1, Math.floor(g.y0 + ((y + 1) * gh) / PH));
    for (let py = ay; py < by; py++) for (let px = ax; px < bx; px++) { s += Math.min(1, c[py * w + px] / (g.peak * 0.8)); n++; }
    out += Math.round((s / n) * 9);
  }
  return out;
}
// 0 = the same picture, 1 = nothing alike
export function printGap(a: string, b: string) {
  const [wa, pa] = a.split(":"), [wb, pb] = b.split(":");
  if (!pa || !pb || pa.length !== pb.length) return 1;
  let e = 0;
  for (let i = 0; i < pa.length; i++) e += Math.abs(Number(pa[i]) - Number(pb[i])) / 9;
  return Math.min(1, e / pa.length + Math.abs(Number(wa) - Number(wb)) / Math.max(Number(wa), Number(wb), 1));
}

// "#1 /25" above the table: # and the place are big, "/25" is smaller and level with the top
function placeOf(c: Float32Array, w: number, h: number, top: number, size: number, all: Glyph[]) {
  const up = all.filter((g) => mid(g) < top - size * 3 && tall(g) > size).sort((a, b) => a.x0 - b.x0);
  for (const hash of up) {
    const th = tall(hash), wide = (hash.x1 - hash.x0 + 1) / th;
    if (wide < 0.5 || wide > 0.85 || th < size * 1.7) continue;
    const run = (from: Glyph, tallness: number) => {
      const out: Glyph[] = [];
      for (const g of up) {
        const last = out.at(-1) ?? from;
        if (g.x0 > last.x1 - 3 && g.x0 - last.x1 < th * 0.5 && Math.abs(tall(g) - tallness) < tallness * 0.12 && Math.abs(g.y0 - hash.y0) < th * 0.12) out.push(g);
      }
      return out;
    };
    const big = run(hash, th).slice(0, 2);
    if (!big.length) continue;
    const place = Number(big.map((g) => classify(c, w, g).d).join(""));
    const small = run(big.at(-1)!, th * 0.56), total = Number(small.slice(1, 3).map((g) => classify(c, w, g).d).join("")); // the first is the slash
    const teams = total >= 2 && total <= 32 ? total : null;
    // "Ranked Classic Mode (TPP) - Squad - Erangel"
    const from = big.at(-1)!.x1;
    if (place >= 1 && place <= (teams ?? 32)) return { place, teams, mode: { x: from / w, y: (hash.y0 + th * 0.66) / h, w: Math.min(w - from, th * 11) / w, h: (th * 0.66) / h } };
  }
  return { place: null, teams: null, mode: null };
}
