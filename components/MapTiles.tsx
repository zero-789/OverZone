"use client";

import { ReactElement, useState } from "react";
import { Image as KonvaImage } from "react-konva";
import { slowNet } from "@/lib/net";

const MAP = 1000; // drawing space, same as MapViewer
const TILE = 512; // pixels per tile
const MAX_Z = 4; // level 4 = 8192 px across the whole map
const CACHE_LIMIT = 220; // tiles kept in memory (protects phones)

type Size = { width: number; height: number };
type View = { x: number; y: number; scale: number };

const cache = new Map<string, HTMLImageElement>();

// Returns the tile if it has loaded. Otherwise starts loading it and returns null.
function getTile(url: string, onLoad: () => void) {
  let img = cache.get(url);
  if (img) {
    cache.delete(url); // move to the end = most recently used
  } else {
    const fresh = (img = new window.Image());
    img.onload = onLoad;
    // the network dropped: forget the tile and ask again, so no hole stays in the map
    img.onerror = () => setTimeout(() => {
      if (cache.get(url) !== fresh) return;
      cache.delete(url);
      onLoad();
    }, 4000);
    img.src = url;
  }
  cache.set(url, img);
  while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value as string);
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export default function MapTiles({
  mapId,
  view,
  size,
}: {
  mapId: string;
  view: View;
  size: Size;
}) {
  const [, setTick] = useState(0);

  // Redraw once per frame, however many tiles finished loading.
  const [refresh] = useState(() => {
    let pending = false;
    return () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        setTick((n) => n + 1);
      });
    };
  });

  if (size.width === 0 || view.scale <= 0) return null;

  const dpr = Math.min(window.devicePixelRatio || 1, 2); // the canvas itself stops at 2
  const wanted = Math.ceil(Math.log2((MAP * view.scale * dpr) / TILE) - 0.25) - (slowNet() ? 1 : 0);
  const top = Math.min(MAX_Z, Math.max(0, wanted));
  // Draw the sharp level on top of the whole map (zoomed in also one softer level), so there are no holes.
  const levels = [...new Set([0, top > 2 ? top - 1 : 0, top])];

  const x0 = Math.max(0, -view.x / view.scale);
  const x1 = Math.min(MAP, (size.width - view.x) / view.scale);
  const y0 = Math.max(0, -view.y / view.scale);
  const y1 = Math.min(MAP, (size.height - view.y) / view.scale);
  const pad = 0.5 / view.scale; // hides hairline gaps between tiles

  const out: ReactElement[] = [];
  for (const z of levels) {
    const n = 2 ** z;
    const step = MAP / n;
    const xa = Math.floor(x0 / step);
    const xb = Math.min(n - 1, Math.ceil(x1 / step) - 1);
    const ya = Math.floor(y0 / step);
    const yb = Math.min(n - 1, Math.ceil(y1 / step) - 1);
    for (let x = xa; x <= xb; x++) {
      for (let y = ya; y <= yb; y++) {
        const img = getTile(`/tiles/${mapId}/${z}/${x}_${y}.webp`, refresh);
        if (!img) continue;
        out.push(
          <KonvaImage key={`${mapId}-${z}-${x}-${y}`} image={img}
            x={x * step} y={y * step} width={step + pad} height={step + pad}
            listening={false} perfectDrawEnabled={false} />
        );
      }
    }
  }
  return <>{out}</>;
}
