import type Konva from "konva";
import { folderImage, saveFile } from "./folder";
import { t } from "./i18n";
import { maps } from "./maps";

const MAP = 1000;
const TILE = 512;
const MAX_Z = 4;
const MAX_PIXELS = 16_000_000; // keeps phones (iOS caps canvases near 16.7 MP) from failing

type View = { x: number; y: number; scale: number };
type Size = { width: number; height: number };

const load = (url: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const img = new window.Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });

// Saves what is on screen at up to 16 megapixels: the sharpest map tiles for that zoom are
// fetched fresh and your drawings are rendered at the same density (not a screenshot).
export async function exportView(opts: {
  stage: Konva.Stage;
  hide: Konva.Layer[]; // layers drawn separately (the map) or left out (laser, effects)
  mapId: string;
  view: View;
  size: Size;
  name: string;
  title: string;
}) {
  const { stage, hide, mapId, view, size, name, title } = opts;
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

  const z = Math.min(MAX_Z, Math.max(0, Math.ceil(Math.log2((MAP * view.scale * ratio) / TILE))));
  const n = 2 ** z;
  const step = MAP / n;
  const x0 = Math.max(0, -view.x / view.scale);
  const x1 = Math.min(MAP, (size.width - view.x) / view.scale);
  const y0 = Math.max(0, -view.y / view.scale);
  const y1 = Math.min(MAP, (size.height - view.y) / view.scale);
  ctx.fillStyle = "#1f3a2e";
  ctx.fillRect(view.x * ratio, view.y * ratio, MAP * view.scale * ratio, MAP * view.scale * ratio);

  ctx.filter = maps.find((m) => m.id === mapId)?.look ?? "none"; // older Safari ignores this and saves the plain art
  const jobs: Promise<void>[] = [];
  for (let x = Math.floor(x0 / step); x <= Math.min(n - 1, Math.ceil(x1 / step) - 1); x++) {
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
    overlay = stage.toCanvas({ pixelRatio: ratio }) as HTMLCanvasElement;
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
  [t.site.mapRights, t.site.disclaimer].forEach((line, i) => ctx.fillText(line, narrow ? 16 : size.width - 16, (narrow ? 68 : 30) + i * (narrow ? 17 : 18)));

  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
  if (!blob) throw new Error("export");
  if (await folderImage(mapId, name, blob)) return true; // in the folder the user picked
  saveFile(name, blob);
  return false;
}
