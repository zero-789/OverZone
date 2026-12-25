"use client";

import { memo } from "react";
import { Shape } from "react-konva";
import { fitNames } from "@/lib/fitNames";
import { layerColors, layerGlyph } from "@/lib/layers";
import { paths } from "./Icons";

// The grid, the place names and the spawns on Maps. memo: they are painted again when the map moves,
// not for every point of the line under your finger.

const MAP = 1000;
export type Place = [string, number, number, number]; // name, x, y, big
export type Spot = (number | null)[];
export type Spawn = {
  layers: {
    id: string; chance: number | null; count: number;
    groups: { name: string | null; chance?: number; count?: string; spots?: number; vehicles?: string[] }[];
  }[];
  spots: Spot[];
};
export const typed = ["vehicles", "boats"]; // spawn layers with vehicle types and chances
const badgeFixed = "#e8dcc0";
const badgeDark = "#26261f";
const glyphCache = new Map<string, Path2D>();
const glyphPath = (name: string) => {
  let g = glyphCache.get(name);
  if (!g) glyphCache.set(name, (g = new Path2D(paths[name].join(" "))));
  return g;
};
const lines = (step: number) => Array.from({ length: Math.round(MAP / step) + 1 }, (_, i) => i * step);

// Is this point (with some room around it, in screen pixels) on the canvas? What is off screen is not painted: that is what kept a phone busy
const onScreen = (c: CanvasRenderingContext2D, k: number, room: number) => {
  const m = c.getTransform(), pad = room * k;
  const x0 = -m.e / m.a - pad, y0 = -m.f / m.d - pad, x1 = (c.canvas.width - m.e) / m.a + pad, y1 = (c.canvas.height - m.f) / m.d + pad;
  return (x: number, y: number) => x > x0 && x < x1 && y > y0 && y < y1;
};
// the names in drawing order with their width per pixel of letter size, measured once
type Name = { rows: string[]; x: number; y: number; big: number; w: number };
const measured = new WeakMap<Place[], { list: Name[]; family: string }>();
function namesOf(c: CanvasRenderingContext2D, places: Place[]) {
  const kept = measured.get(places);
  if (kept) return kept;
  const family = getComputedStyle(document.body).fontFamily;
  c.font = `600 100px ${family}`;
  const list = places.map(([name, x, y, big]) => { const rows = name.split("\n"); return { rows, x, y, big, w: Math.max(...rows.map((r) => c.measureText(r).width)) / 100 }; }).sort((a, b) => b.big - a.big);
  const all = { list, family };
  if (document.fonts.status === "loaded") measured.set(places, all); // before that the letters have another width
  return all;
}

export function spotShown(spawn: Spawn, spot: Spot, kinds: string[], hidden: string[], fixedOnly: boolean) {
  const layer = spawn.layers[spot[2] as number];
  if (!kinds.includes(layer.id)) return false;
  if (!typed.includes(layer.id)) return true;
  const g = layer.groups[spot[4] ?? 0] ?? layer.groups[0];
  if (fixedOnly && g.chance !== 100) return false;
  return (g.vehicles ?? []).some((v) => !hidden.includes(v));
}

export const MapGrid = memo(function MapGrid({ scale, step }: { scale: number; step: number }) {
  const small = step / 10;
  return (
    <Shape sceneFunc={(ctx) => {
      const c = (ctx as unknown as { _context: CanvasRenderingContext2D })._context;
      const fine = small * scale >= 20;
      c.lineWidth = 1 / scale;
      if (fine) {
        c.strokeStyle = "rgba(255,255,255,0.2)";
        c.beginPath();
        for (const p of lines(small)) {
          if (Math.abs(p / step - Math.round(p / step)) < 0.001) continue;
          c.moveTo(p, 0); c.lineTo(p, MAP); c.moveTo(0, p); c.lineTo(MAP, p);
        }
        c.stroke();
      }
      c.strokeStyle = "rgba(255,255,255,0.5)";
      c.beginPath();
      for (const p of lines(step)) { c.moveTo(p, 0); c.lineTo(p, MAP); c.moveTo(0, p); c.lineTo(MAP, p); }
      c.stroke();
    }} />
  );
});

export const MapNames = memo(function MapNames({ places, scale }: { places: Place[]; scale: number }) {
  return (
    <Shape sceneFunc={(ctx) => {
      const c = (ctx as unknown as { _context: CanvasRenderingContext2D })._context;
      const k = 1 / scale;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.lineJoin = "round";
      c.lineWidth = 3.5 * k;
      c.strokeStyle = "rgba(8,10,16,0.85)";
      c.fillStyle = "#ffffff";
      const f = Math.min(1, Math.max(0.78, scale / 1.4)); // the whole map on screen: smaller, so every name has room
      const { list, family } = namesOf(c, places), shown = onScreen(c, k, 90);
      const px = (big: number) => (big ? 15 : 13) * f;
      const room = fitNames(list.map(({ rows, x, y, big, w }) => ({ x: x * MAP * scale, y: y * MAP * scale, w: w * px(big), h: rows.length * 14 * f })));
      list.forEach(({ rows, x, y, big }, n) => {
        if (!room[n] || !shown(x * MAP, y * MAP)) return; // zoomed far out: it would lie on another name
        c.font = `600 ${px(big) * k}px ${family}`;
        rows.forEach((line, i) => { // a long one takes two lines, like on the game's own map
          const at = y * MAP + (i - (rows.length - 1) / 2) * 14 * f * k;
          c.strokeText(line, x * MAP, at);
          c.fillText(line, x * MAP, at);
        });
      });
    }} />
  );
});

export const MapSpawns = memo(function MapSpawns({ spawn, scale, kinds, hidden, fixedOnly }: {
  spawn: Spawn; scale: number; kinds: string[]; hidden: string[]; fixedOnly: boolean;
}) {
  return (
    <Shape sceneFunc={(ctx) => {
      const c = (ctx as unknown as { _context: CanvasRenderingContext2D })._context;
      const k = 1 / scale;
      const r = 10 * k;
      c.font = `700 ${11 * k}px sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.lineWidth = 1.5 * k;
      const shown = onScreen(c, k, 12);
      for (const spot of spawn.spots) {
        const [x, y, g] = spot as number[];
        const chance = spot[3] as number | null;
        if (!shown(x * MAP, y * MAP)) continue;
        const id = spawn.layers[g].id;
        if (!spotShown(spawn, spot, kinds, hidden, fixedOnly)) continue;
        const fixed = chance === 100;
        c.beginPath();
        c.arc(x * MAP, y * MAP, r, 0, Math.PI * 2);
        c.fillStyle = id === "boats" || id === "gliders" || chance == null ? layerColors[id] : fixed ? badgeFixed : badgeDark;
        c.fill();
        c.strokeStyle = fixed || chance == null ? "#ffffff" : badgeFixed;
        c.stroke();
        if (chance == null) {
          c.save();
          c.translate(x * MAP - 7 * k, y * MAP - 7 * k);
          c.scale((14 / 24) * k, (14 / 24) * k);
          c.strokeStyle = "#ffffff";
          c.lineWidth = 2.2;
          c.lineCap = "round";
          c.lineJoin = "round";
          c.stroke(glyphPath(layerGlyph[id]));
          c.restore();
        } else {
          c.fillStyle = fixed && id !== "boats" && id !== "gliders" ? "#1a1a1a" : "#ffffff";
          c.fillText(String(chance), x * MAP, y * MAP + 0.5 * k);
        }
      }
    }} />
  );
});
