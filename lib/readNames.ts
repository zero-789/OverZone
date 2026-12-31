import type { Box, ReadCard, ReadRow } from "./readCard";

// Reads the player names of a result card with Tesseract (Apache 2.0, files in public/ocr), in the browser: nothing is uploaded.
// About 7 MB, fetched when the first screenshot is added and kept by the browser after that.
type Symbol = { text: string; bbox: { x0: number; x1: number } };
type Page = { text: string; confidence: number; blocks: { paragraphs: { lines: { words: { symbols: Symbol[] }[] }[] }[] }[] | null };
type Worker = { setParameters(p: Record<string, string>): Promise<unknown>; recognize(c: HTMLCanvasElement, o: object, out: object): Promise<{ data: Page }>; terminate(): Promise<unknown> };
export type ReadName = { text: string; sure: boolean };

const H = 60, WIDE = 1.35, EDGE = 14; // the game's letters are narrow: a bit wider reads better
let worker: Promise<Worker> | undefined;
const start = () => (worker ??= (async () => {
  const at = `${location.origin}/ocr`, file = `${at}/tesseract.esm.min.js`;
  const lib = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ file)).default as { createWorker(l: string, mode: number, o: object): Promise<Worker> };
  const w = await lib.createWorker("eng", 1, { workerPath: `${at}/worker.min.js`, corePath: `${at}/tesseract-core-simd-lstm.wasm.js`, langPath: at, workerBlobURL: false, errorHandler: () => {} });
  await w.setParameters({ tessedit_pageseg_mode: "7", user_defined_dpi: "150" }); // 7 = one line of text
  return w;
})().catch((e) => { worker = undefined; throw e; }));

const within = <T>(ms: number, p: Promise<T>) => new Promise<T>((done, no) => { const id = setTimeout(() => no(new Error("too slow")), ms); p.then(done, no).finally(() => clearTimeout(id)); });
let queue: Promise<unknown> = Promise.resolve(), down = 0;
// One picture at a time. A reader that crashes or hangs (it happens on phones that are short of memory) never answers again, and then
// every later screenshot stayed without names and map. So it gets a time limit, and the next try starts a new one
function read(c: HTMLCanvasElement, blocks: boolean): Promise<Page> {
  const once = async (again: boolean): Promise<Page> => {
    if (Date.now() - down < 5000) throw new Error("no reader"); // it could not start a moment ago: don't let every name wait for it
    const mine = start();
    let w: Worker;
    try { w = await within(60000, mine); } catch (e) { down = Date.now(); if (worker === mine) worker = undefined; void mine.then((x) => x.terminate(), () => {}); throw e; }
    try { return (await within(12000, w.recognize(c, {}, { text: true, blocks }))).data; } catch (e) {
      if (worker === mine) worker = undefined;
      void w.terminate().catch(() => {});
      if (again) return once(false);
      throw e;
    }
  };
  const got = queue.then(() => once(true));
  queue = got.catch(() => {});
  return got;
}

// dark letters on white, as Tesseract likes them
export type Source = ImageBitmap | HTMLCanvasElement;
function picture(img: Source, { x, y, w, h }: Box) {
  const c = document.createElement("canvas"), iw = Math.max(1, Math.round(((w * img.width) / (h * img.height)) * H * WIDE));
  c.width = iw + EDGE * 2; c.height = H + EDGE * 2;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.imageSmoothingQuality = "high";
  g.drawImage(img, x * img.width, y * img.height, w * img.width, h * img.height, EDGE, EDGE, iw, H);
  const d = g.getImageData(EDGE, EDGE, iw, H), grey = new Float32Array(iw * H);
  let low = 255, high = 0;
  for (let i = 0; i < grey.length; i++) { grey[i] = d.data[i * 4] * 0.3 + d.data[i * 4 + 1] * 0.59 + d.data[i * 4 + 2] * 0.11; low = Math.min(low, grey[i]); high = Math.max(high, grey[i]); }
  for (let i = 0; i < grey.length; i++) d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 255 - ((grey[i] - low) / Math.max(1, high - low)) * 255;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.putImageData(d, EDGE, EDGE);
  return { c, iw };
}

// O and D are almost the same in the game's typeface: the shape of the letter decides, not Tesseract
export function tidy(text: string, symbols: { text: string; at: number }[], letters: ReadRow["letters"]) {
  let k = 0;
  const out = [...text.trim()].map((ch) => {
    const n = symbols.findIndex((s, i) => i >= k && s.text === ch);
    if (n < 0) return ch;
    k = n + 1;
    const l = /[DO]/.test(ch) && letters.find((x) => symbols[n].at >= x.x0 && symbols[n].at <= x.x1);
    return l && l.flat !== null ? (l.flat ? "D" : "O") : ch;
  }).join("").replace(/^[|\s'"`.,_-]+(?=\S)|[|\s'"`.,]+$/g, "").slice(0, 30);
  return /[1-9]/.test(out) ? out : out.replace(/0/g, "O");
}

// The closest map name in a text, a letter or two may be wrong
export function mapIn(text: string, names: string[]) {
  const far = (a: string, b: string) => {
    let row = [...b].map((_, i) => i + 1);
    row.unshift(0);
    for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = next; }
    return row[b.length];
  };
  const words = text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((x) => x.length > 3);
  const best = names.flatMap((n) => words.map((x) => ({ n, gap: far(x, n) / n.length }))).sort((a, b) => a.gap - b.gap)[0];
  return best && best.gap <= 0.3 ? best.n : "";
}
// The parts with text, cut out of the picture at once, so the big picture doesn't have to stay in memory
type Cut = { c: HTMLCanvasElement; iw: number };
export type Cuts = { map: Cut | null; names: ({ letters: ReadRow["letters"] } & Cut | null)[] };
export const cuts = (img: Source, card: ReadCard): Cuts => ({ map: card.mode && picture(img, card.mode), names: card.rows.map((r) => (r.print ? { ...picture(img, r.name), letters: r.letters } : null)) });

export const readMap = async (cut: Cuts["map"], names: string[]) => (cut ? mapIn((await read(cut.c, false)).text, names) : "");
// names in other scripts, or painted over, come out as a few odd letters: better nothing than nonsense
export async function readName(cut: Cuts["names"][number]): Promise<ReadName> {
  if (!cut) return { text: "", sure: false };
  const data = await read(cut.c, true);
  const symbols = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words.flatMap((x) => x.symbols))));
  const text = tidy(data.text, symbols.map((s) => ({ text: s.text, at: ((s.bbox.x0 + s.bbox.x1) / 2 - EDGE) / cut.iw })), cut.letters);
  return data.confidence < 15 || text.replace(/[^\p{L}\p{N}]/gu, "").length < 2 ? { text: "", sure: false } : { text, sure: data.confidence >= 60 };
}
