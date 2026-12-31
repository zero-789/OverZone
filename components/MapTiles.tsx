"use client";

import { useEffect, useState } from "react";
import { Image as KonvaImage } from "react-konva";
import { tileUrl } from "@/lib/maps";
import { slowNet } from "@/lib/net";

const MAP = 1000; // drawing space, same as MapViewer
const TILE = 512; // pixels per tile
const MAX_Z = 4; // level 4 = 8192 px across the whole map
const CACHE_LIMIT = 220; // tiles kept in memory (protects phones)

type Size = { width: number; height: number };
type View = { x: number; y: number; scale: number };

const cache = new Map<string, HTMLImageElement>();

// Every map on screen hears about every tile. A tile can be asked for by one map and shown by the next: with one
// listener per tile the new map stayed empty until you moved it.
const waiting = new Set<() => void>();
const onLoad = () => waiting.forEach((fn) => fn());
const ready = new WeakSet<HTMLImageElement>(); // unpacked by the browser beside the page, so showing it never stops your finger

// Returns the tile if it has loaded. Otherwise starts loading it and returns null.
function getTile(url: string) {
  let img = cache.get(url);
  if (img) {
    cache.delete(url); // move to the end = most recently used
  } else {
    const fresh = (img = new window.Image());
    img.onload = () => fresh.decode().catch(() => {}).then(() => { ready.add(fresh); onLoad(); });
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
  return ready.has(img) ? img : null;
}

// Ask for the tiles of a map before it opens (pointing at its button)
export const warmTiles = (mapId: string, view: View, size: Size) => tilesFor(mapId, view, size).forEach((p) => getTile(p.url));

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

  useEffect(() => { waiting.add(refresh); return () => { waiting.delete(refresh); }; }, [refresh]);

  const tiles = tilesFor(mapId, view, size).map((p) => ({ ...p, img: getTile(p.url) }));
  // every sharp piece is there: the softer ones under it would only be painted for nothing
  const top = tiles.at(-1)?.z;
  const full = tiles.every((p) => p.z !== top || p.img);
  return (
    <>
      {tiles.map(({ url, x, y, side, z, img }) => {
        return img && (!full || z === top) && <KonvaImage key={url} image={img} x={x} y={y} width={side} height={side} listening={false} perfectDrawEnabled={false} />;
      })}
    </>
  );
}

function tilesFor(mapId: string, view: View, size: Size) {
  if (size.width === 0 || view.scale <= 0) return [];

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

  const out: { url: string; z: number; x: number; y: number; side: number }[] = [];
  for (const z of levels) {
    const n = 2 ** z;
    const step = MAP / n;
    const xa = Math.floor(x0 / step);
    const xb = Math.min(n - 1, Math.ceil(x1 / step) - 1);
    const ya = Math.floor(y0 / step);
    const yb = Math.min(n - 1, Math.ceil(y1 / step) - 1);
    for (let x = xa; x <= xb; x++) {
      for (let y = ya; y <= yb; y++) {
        out.push({ url: tileUrl(mapId, z, x, y), z, x: x * step, y: y * step, side: step + pad });
      }
    }
  }
  return out;
}
