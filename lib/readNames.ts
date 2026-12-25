import type { Box, ReadCard, ReadRow } from "./readCard";

// Reads the player names of a result card with Tesseract (Apache 2.0, files in public/ocr), in the browser: nothing is uploaded.
// About 7 MB, fetched when the first screenshot is added and kept by the browser after that.
type Symbol = { text: string; bbox: { x0: number; x1: number } };
type Page = { text: string; confidence: number; blocks: { paragraphs: { lines: { words: { symbols: Symbol[] }[] }[] }[] }[] | null };
type Worker = { setParameters(p: Record<string, string>): Promise<unknown>; recognize(c: HTMLCanvasElement, o: object, out: object): Promise<{ data: Page }> };
export type ReadName = { text: string; sure: boolean };

const H = 60, WIDE = 1.35, EDGE = 14; // the game's letters are narrow: a bit wider reads better
let worker: Promise<Worker> | undefined;
const start = () => (worker ??= (async () => {
  const at = `${location.origin}/ocr`, file = `${at}/tesseract.esm.min.js`;
  const lib = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ file)).default as { createWorker(l: string, mode: number, o: object): Promise<Worker> };
  const w = await lib.createWorker("eng", 1, { workerPath: `${at}/worker.min.js`, corePath: `${at}/tesseract-core-simd-lstm.wasm.js`, langPath: at, workerBlobURL: false });
  await w.setParameters({ tessedit_pageseg_mode: "7", user_defined_dpi: "150" }); // 7 = one line of text
  return w;
})().catch((e) => { worker = undefined; throw e; }));

// dark letters on white, as Tesseract likes them
function picture(img: ImageBitmap, { x, y, w, h }: Box) {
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
export async function readMap(img: ImageBitmap, card: ReadCard, names: string[]) {
  if (!card.mode) return "";
  const { data } = await (await start()).recognize(picture(img, card.mode).c, {}, { text: true });
  return mapIn(data.text, names);
}

export async function readNames(img: ImageBitmap, rows: ReadRow[]): Promise<ReadName[]> {
  const w = await start(), out: ReadName[] = [];
  for (const r of rows) {
    if (!r.print) { out.push({ text: "", sure: false }); continue; }
    const { c, iw } = picture(img, r.name);
    const { data } = await w.recognize(c, {}, { text: true, blocks: true });
    const symbols = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words.flatMap((x) => x.symbols))));
    const text = tidy(data.text, symbols.map((s) => ({ text: s.text, at: ((s.bbox.x0 + s.bbox.x1) / 2 - EDGE) / iw })), r.letters);
    // names in other scripts, or painted over, come out as a few odd letters: better nothing than nonsense
    out.push(data.confidence < 15 || text.replace(/[^\p{L}\p{N}]/gu, "").length < 2 ? { text: "", sure: false } : { text, sure: data.confidence >= 60 });
  }
  return out;
}
