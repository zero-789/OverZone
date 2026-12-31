"use client";

import { useEffect, useMemo, useState } from "react";
import { t } from "@/lib/i18n";

const SIDE = 256, ZOOM = 5, DARK = "#10141e";
type Spot = { x: number; y: number; z: number }; // the middle of the frame in the photo (0 to 1), and the zoom

// What stands behind a logo that doesn't fill its square: its own background goes on, and a dark see-through logo gets a light one
function behind(photo: HTMLCanvasElement) {
  const c = document.createElement("canvas"), n = (c.width = c.height = 32), g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(photo, 0, 0, n, n);
  const d = g.getImageData(0, 0, n, n).data;
  if (d[3] > 250) return `rgb(${d[0]},${d[1]},${d[2]})`;
  let light = 0, all = 0;
  for (let i = 0; i < d.length; i += 4) { light += (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) * d[i + 3]; all += d[i + 3]; }
  return all && light / all < 70 ? "#ffffff" : DARK;
}

// Drag and zoom a picture in its frame. What the canvas shows is what gets saved.
// logo: a square that starts with the whole picture in it. Else a circle that the photo always fills. Give it a new key for a new photo
export default function PhotoCrop({ photo, box, logo, className }: { photo: HTMLCanvasElement; box: React.RefObject<HTMLCanvasElement | null>; logo?: boolean; className: string }) {
  const short = Math.min(photo.width, photo.height), least = logo ? short / Math.max(photo.width, photo.height) : 1;
  const [spot, setSpot] = useState<Spot>(() => fit({ x: 0.5, y: !logo && photo.height > photo.width ? 0.4 : 0.5, z: least })); // a face is mostly in the upper part
  const back = useMemo(() => (logo ? behind(photo) : DARK), [logo, photo]);
  function fit({ x, y, z }: Spot): Spot {
    const zoom = Math.max(least, Math.min(ZOOM, z)), half = short / zoom / 2;
    const hold = (v: number, all: number) => (half * 2 >= all ? 0.5 : Math.max(half / all, Math.min(1 - half / all, v)));
    return { x: hold(x, photo.width), y: hold(y, photo.height), z: zoom };
  }
  // dx, dy = moved by this part of the frame
  const move = (dx: number, dy: number, dz = 1) => setSpot((s) => {
    const side = short / s.z;
    return fit({ x: s.x - (dx * side) / photo.width, y: s.y - (dy * side) / photo.height, z: s.z * dz });
  });
  useEffect(() => {
    const g = box.current?.getContext("2d");
    if (!g) return;
    const side = short / spot.z;
    g.fillStyle = back; g.fillRect(0, 0, SIDE, SIDE); // behind a see-through picture
    g.imageSmoothingQuality = "high";
    g.drawImage(photo, spot.x * photo.width - side / 2, spot.y * photo.height - side / 2, side, side, 0, 0, SIDE, SIDE);
  }, [photo, spot, back, box, short]);
  const keys: Record<string, [number, number, number]> = { ArrowLeft: [-0.04, 0, 1], ArrowRight: [0.04, 0, 1], ArrowUp: [0, -0.04, 1], ArrowDown: [0, 0.04, 1], "+": [0, 0, 1.1], "=": [0, 0, 1.1], "-": [0, 0, 1 / 1.1] };
  return (
    <>
      <canvas ref={box} width={SIDE} height={SIDE} tabIndex={0} role="img" aria-label={t.stats.placeHelp}
        onKeyDown={(e) => { const k = keys[e.key]; if (k) { e.preventDefault(); move(...k); } }}
        onWheel={(e) => move(0, 0, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)))}
        onPointerDown={(e) => { if (!e.button) e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e.movementX / e.currentTarget.clientWidth, e.movementY / e.currentTarget.clientHeight); }}
        className={`block cursor-move touch-none ${logo ? "rounded-xl" : "rounded-full"} ${className}`} />
      <input type="range" aria-label={t.stats.zoom} title={t.stats.zoom} min={least} max={ZOOM} step={0.01} value={spot.z} onChange={(e) => move(0, 0, +e.target.value / spot.z)} className="mt-2 h-11 w-full accent-accent" />
    </>
  );
}
