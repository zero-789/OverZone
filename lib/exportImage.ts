import type Konva from "konva";
import { folderImage, saveFile } from "./folder";
import { t } from "./i18n";
import { maps } from "./maps";

const MAP = 1000;
const TILE = 512;
const MAX_Z = 4;
const MAX_PIXELS = 9_000_000; // sharp on a 4K screen, quick to make, and far from the 16.7 MP where iOS gives up

type View = { x: number; y: number; scale: number };
type Size = { width: number; height: number };

const load = (url: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });

// Saves the map part of the screen (never the empty space beside it): the sharp map tiles for that size
// and your drawings at the same density (not a screenshot). A JPEG, because a PNG of a map is ten times as big and slow.
export async function exportView(opts: {
  stage: Konva.Stage;
  hide: Konva.Layer[]; // layers drawn separately (the map) or left out (laser, effects)
  mapId: string;
  picture?: string; // your own map: one image instead of tiles
  view: View;
  size: Size;
  name: string;
  title: string;
}) {
  const { stage, hide, mapId, picture, name, title } = opts;
  // the piece of the screen that has map on it
  const left = Math.max(0, opts.view.x), top = Math.max(0, opts.view.y);
  const size = {
    width: Math.max(1, Math.min(opts.size.width, opts.view.x + MAP * opts.view.scale) - left),
    height: Math.max(1, Math.min(opts.size.height, opts.view.y + MAP * opts.view.scale) - top),
  };
  const view = { ...opts.view, x: opts.view.x - left, y: opts.view.y - top };
  const narrow = size.width < 820; // a phone: the note goes under the name
  const strip = narrow ? 104 : 64;
  const ratio = Math.min(4, Math.sqrt(MAX_PIXELS / (size.width * (size.height + strip))));
  const W = Math.round(size.width * ratio);
  const H = Math.round(size.height * ratio);

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H + Math.round(strip * ratio);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, canvas.height);
  ctx.imageSmoothingQuality = "high";

  const z = Math.min(MAX_Z, Math.max(0, Math.ceil(Math.log2((MAP * view.scale * ratio) / TILE) - 0.25)));
  const n = 2 ** z;
  const step = MAP / n;
  const x0 = Math.max(0, -view.x / view.scale);
  const x1 = Math.min(MAP, (size.width - view.x) / view.scale);
  const y0 = Math.max(0, -view.y / view.scale);
  const y1 = Math.min(MAP, (size.height - view.y) / view.scale);

  ctx.filter = maps.find((m) => m.id === mapId)?.look ?? "none"; // older Safari ignores this and saves the plain art
  const jobs: Promise<void>[] = [];
  if (picture) {
    const img = await load(picture);
    if (!img) throw new Error("export");
    const s = Math.min(img.width, img.height), side = MAP * view.scale * ratio;
    ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, view.x * ratio, view.y * ratio, side, side);
  } else for (let x = Math.floor(x0 / step); x <= Math.min(n - 1, Math.ceil(x1 / step) - 1); x++) {
    for (let y = Math.floor(y0 / step); y <= Math.min(n - 1, Math.ceil(y1 / step) - 1); y++) {
      jobs.push(
        load(`/tiles/${mapId}/${z}/${x}_${y}.webp`).then((img) => {
          if (!img) return;
          const px = (view.x + x * step * view.scale) * ratio;
          const py = (view.y + y * step * view.scale) * ratio;
          const side = step * view.scale * ratio;
          ctx.drawImage(img, px, py, side + 0.6, side + 0.6);
        })
      );
    }
  }
  await Promise.all(jobs);
  ctx.filter = "none";

  const was = hide.map((l) => l.visible());
  hide.forEach((l) => l.visible(false));
  let overlay: HTMLCanvasElement;
  try {
    overlay = stage.toCanvas({ x: left, y: top, width: size.width, height: size.height, pixelRatio: ratio }) as HTMLCanvasElement;
  } finally {
    hide.forEach((l, i) => l.visible(was[i]));
  }
  ctx.drawImage(overlay, 0, 0, W, H);

  // where the picture comes from, and whose maps these are
  const font = (el: string) => getComputedStyle(document.querySelector(el) ?? document.body).fontFamily;
  const local = /^(localhost|[\d.]+)$/.test(window.location.hostname); // no address worth printing yet
  ctx.setTransform(ratio, 0, 0, ratio, 0, H);
  ctx.fillStyle = "#10141e";
  ctx.fillRect(0, 0, size.width, strip);
  ctx.fillStyle = "#ffb020";
  ctx.fillRect(0, 0, size.width, 3);
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 30px ${font(".display")}`;
  ctx.fillText(t.site.name, 16, 43);
  const after = 16 + ctx.measureText(t.site.name).width + 14;
  ctx.fillStyle = "#eef1f8";
  ctx.font = `600 15px ${font("body")}`;
  ctx.fillText(local ? title : `${title}, ${window.location.host}`, after, 42);
  ctx.fillStyle = "#a3adc2";
  ctx.font = `${narrow ? 11 : 12.5}px ${font("body")}`;
  ctx.textAlign = narrow ? "left" : "right";
  (picture ? [t.site.disclaimer] : [t.site.mapRights, t.site.disclaimer]).forEach((line, i) => ctx.fillText(line, narrow ? 16 : size.width - 16, (narrow ? 68 : 30) + i * (narrow ? 17 : 18)));

  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.92));
  if (!blob) throw new Error("export");
  const kept = await folderImage(mapId, name, blob);
  if (kept) return kept; // in the folder the user picked
  saveFile(name, blob);
  return false;
}
