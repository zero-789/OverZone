"use client";

import { useEffect, useRef, useState } from "react";
import { type CustomMap, type StoredMap, newMapId, picked } from "@/lib/customMaps";
import { t } from "@/lib/i18n";
import Dialog from "./Dialog";
import Icon from "./Icons";

const field = "mt-1.5 h-11 w-full rounded-lg border border-edge bg-bg px-3 outline-none hover:border-accent focus:border-accent";
const MAX_BYTES = 25 * 1024 * 1024;
const SIDE = 4096; // the most pixels a map keeps per side (iOS stops near 16.7 million)
// "OverZone Erangel 2026-12-25 16.35.09.jpg" -> "Erangel"; "Screenshot_123.png" -> "Screenshot"
const nameFrom = (file: string) => file.replace(/\.[^.]+$/, "").replace(/overzone/gi, " ").replace(/\d[\d\s._:-]*\d/g, " ").replace(/[\s_.()-]+/g, " ").trim().slice(0, 24).replace(/^./, (c) => c.toUpperCase());
// A picture downloaded from here has our strip under the map (lib/exportImage.ts): gives the height without it.
// The right edge of the strip is empty, so going up there it is all panel colour and then the yellow line
function mapHeight(img: HTMLImageElement) {
  const h = img.naturalHeight, c = document.createElement("canvas"), g = c.getContext("2d")!;
  c.width = 1; c.height = h;
  g.drawImage(img, img.naturalWidth - 4, 0, 1, h, 0, 0, 1, h);
  const px = g.getImageData(0, 0, 1, h).data, like = (y: number, r: number, gr: number, b: number) => Math.abs(px[y * 4] - r) + Math.abs(px[y * 4 + 1] - gr) + Math.abs(px[y * 4 + 2] - b) < 60;
  let y = h - 1;
  while (y > h / 2 && like(y, 16, 20, 30)) y--;
  for (let k = 0; k < 4 && h - y > 20 && y > h / 2; k++) if (like(y - k, 255, 176, 32)) { y -= k; while (like(y, 255, 176, 32)) y--; return y - 2; }
  return h;
}
type Pic = { img: HTMLImageElement };
type Spot = { z: number; x: number; y: number }; // z = zoom, 1 = just fills the square; x, y = the middle, 0..1 of the picture

// How much of the picture (0..1) the square shows, and a middle that keeps the square full
const seen = ({ img }: Pic, z: number) => { const s = Math.min(img.naturalWidth, img.naturalHeight) / z; return { w: s / img.naturalWidth, h: s / img.naturalHeight, s }; };
const inside = (p: Pic, { z, x, y }: Spot): Spot => {
  const k = Math.min(10, Math.max(1, z)), { w, h } = seen(p, k);
  return { z: k, x: Math.min(1 - w / 2, Math.max(w / 2, x)), y: Math.min(1 - h / 2, Math.max(h / 2, y)) };
};

// Your own map: every map is a square like Erangel, so drawing, saving and downloading work the same on it. now = the map being changed, lost = the id of a map whose picture is not on this device
export default function MapForm({ now, lost, onSave, onClose }: { now?: CustomMap; lost?: string; onSave: (m: StoredMap) => Promise<void>; onClose: () => void }) {
  const [pic, setPic] = useState<Pic | null>(null);
  const [spot, setSpot] = useState<Spot>({ z: 1, x: 0.5, y: 0.5 });
  const [name, setName] = useState(now?.name ?? "");
  const [km, setKm] = useState(String(now?.km ?? 8));
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = (url: string, fresh: boolean) => {
    const img = new window.Image();
    img.onload = () => {
      const h = fresh ? mapHeight(img) : img.naturalHeight;
      if (h < img.naturalHeight) {
        const c = document.createElement("canvas");
        c.width = img.naturalWidth; c.height = h;
        c.getContext("2d")!.drawImage(img, 0, 0);
        return c.toBlob((b) => (b ? load(URL.createObjectURL(b), false) : setErr(t.map.mapNotImage)), "image/png");
      }
      setPic({ img }); setSpot({ z: 1, x: 0.5, y: 0.5 });
    };
    img.onerror = () => setErr(t.map.mapNotImage);
    img.src = url;
  };
  const start = useRef(now?.url);
    const pick = (file?: File) => {
    setErr("");
    if (!file) return;
    if (file.size > MAX_BYTES) return setErr(t.map.mapTooBig);
    load(URL.createObjectURL(file), true);
    if (!name.trim()) setName(nameFrom(file.name));
  };

  useEffect(() => { if (start.current) load(start.current, false); else pick(picked.file); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, with the map as it is now or the picture chosen on Saved

  const move = (dx: number, dy: number, dz = 1) => setSpot((s) => {
    if (!pic) return s;
    const { w, h } = seen(pic, s.z);
    return inside(pic, { z: s.z * dz, x: s.x - dx * w, y: s.y - dy * h });
  });
  // one finger moves the picture, two also zoom it (counted here: Safari gives no movementX for a finger)
  const fingers = useRef(new Map<number, [number, number]>());
  const drag = (e: React.PointerEvent) => {
    const f = fingers.current;
    if (!f.has(e.pointerId)) return;
    const mid = () => { const [a, b = a] = [...f.values()]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])]; };
    const [x, y, d] = mid();
    f.set(e.pointerId, [e.clientX, e.clientY]);
    const [nx, ny, nd] = mid(), box = e.currentTarget;
    move((nx - x) / box.clientWidth, (ny - y) / box.clientHeight, d && nd ? nd / d : 1);
  };
  const run = useRef(move);
  useEffect(() => { run.current = move; });
  useEffect(() => {
    const el = box.current!, wheel = (e: WheelEvent) => { e.preventDefault(); run.current(0, 0, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015))); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  const keys: Record<string, [number, number, number]> = { ArrowLeft: [0.03, 0, 1], ArrowRight: [-0.03, 0, 1], ArrowUp: [0, 0.03, 1], ArrowDown: [0, -0.03, 1], "+": [0, 0, 1.1], "=": [0, 0, 1.1], "-": [0, 0, 1 / 1.1] };

  const save = async () => {
    if (!pic) return setErr(t.map.mapNeedsImage);
    setBusy(true);
    try {
      const { w, h, s } = seen(pic, spot.z), side = Math.round(Math.min(SIDE, Math.max(1024, s)));
      const c = document.createElement("canvas"), g = c.getContext("2d")!;
      c.width = c.height = side;
      g.imageSmoothingQuality = "high";
      g.drawImage(pic.img, (spot.x - w / 2) * pic.img.naturalWidth, (spot.y - h / 2) * pic.img.naturalHeight, s, s, 0, 0, side, side);
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", 0.9)); // Safari has no webp and gives a png
      if (!blob) throw new Error("map");
      await onSave({ id: now?.id ?? lost ?? newMapId(), name: name.trim() || t.saved.ownMap, km: Math.min(16, Math.max(1, Math.round(Number(km)) || 8)), blob });
      onClose();
    } catch {
      setErr(t.map.mapSaveFailed);
      setBusy(false);
    }
  };

  const part = pic && seen(pic, spot.z);
  return (
    <Dialog title={now ? t.map.changeMap : lost ? t.map.lostMap : t.map.addMap} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="grid gap-5 sm:grid-cols-[15rem_1fr]">
        <div>
          <div ref={box} role="group" tabIndex={pic ? 0 : -1} aria-label={t.map.placeMap}
            onKeyDown={(e) => { const k = keys[e.key]; if (k && pic) { e.preventDefault(); move(...k); } }}
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); }}
            onPointerDown={(e) => { if (!pic || e.button) return; e.currentTarget.setPointerCapture(e.pointerId); if (e.isPrimary) fingers.current.clear(); fingers.current.set(e.pointerId, [e.clientX, e.clientY]); }}
            onPointerMove={drag} onPointerUp={(e) => fingers.current.delete(e.pointerId)} onPointerCancel={(e) => fingers.current.delete(e.pointerId)}
            className={`relative mx-auto aspect-square w-full max-w-60 touch-none select-none overflow-hidden rounded-xl border border-edge bg-bg ${pic ? "cursor-move" : ""}`}>
            {pic && part ? (
              // eslint-disable-next-line @next/next/no-img-element -- a picture from this device, placed by hand
              <img src={pic.img.src} alt="" draggable={false} className="absolute max-w-none"
                style={{ width: `${100 / part.w}%`, height: `${100 / part.h}%`, left: `${(-(spot.x - part.w / 2) / part.w) * 100}%`, top: `${(-(spot.y - part.h / 2) / part.h) * 100}%` }} />
            ) : (
              <label className="grid size-full cursor-pointer place-items-center content-center gap-3 px-6 text-center font-bold hover:text-accent">
                <Icon name="image" className="size-9 text-accent" /><span>{t.map.mapPick}<span className="mt-1 block text-sm font-normal text-muted">{t.map.mapFrom}</span></span>
                <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
              </label>
            )}
          </div>
          {pic && <input type="range" aria-label={t.map.zoomMap} min={1} max={10} step={0.02} value={spot.z} onChange={(e) => setSpot(inside(pic, { ...spot, z: +e.target.value }))} className="mt-3 block w-full accent-accent" />}
        </div>
        <div className="grid content-start gap-4">
          <p className="text-sm text-muted">{pic ? t.map.placeMap : lost ? t.map.lostHint : t.map.customHint}</p>
          {pic && (
            <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-edge px-3 font-bold transition-colors focus-within:border-accent hover:border-accent">
              <Icon name="image" className="size-5 text-accent" />{t.map.mapOther}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
            </label>
          )}
          <label className="block text-sm font-bold">{t.map.mapName}
            <input className={field} value={name} maxLength={24} placeholder={t.saved.ownMap} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="block text-sm font-bold">{t.map.mapSize}
            <input className={field} type="number" inputMode="numeric" min={1} max={16} value={km} onChange={(e) => setKm(e.target.value)} />
          </label>
          {err && <p role="alert" className="text-sm font-bold text-red-400">{err}</p>}
          <button disabled={busy} className="cta min-h-11! px-6! text-xl! disabled:opacity-50">{busy ? t.auth.wait : now ? t.stats.save : t.map.addMap}</button>
        </div>
      </form>
    </Dialog>
  );
}
