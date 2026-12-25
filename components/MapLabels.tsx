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
      c.lineWidth = 3.5;
      c.strokeStyle = "rgba(8,10,16,0.85)";
      c.fillStyle = "#ffffff";
      const f = Math.min(1, Math.max(0.78, scale / 1.4)); // the whole map on screen: smaller, so every name has room
      const { list, family } = namesOf(c, places), shown = onScreen(c, k, 90);
      const px = (big: number) => (big ? 15 : 13) * f;
      const room = fitNames(list.map(({ rows, x, y, big, w }) => ({ x: x * MAP * scale, y: y * MAP * scale, w: w * px(big), h: rows.length * 14 * f })));
      c.save();
      c.scale(k, k); // from here on in screen pixels, so the letters keep their size and the browser its measured font
      let last = "";
      list.forEach(({ rows, x, y, big }, n) => {
        if (!room[n] || !shown(x * MAP, y * MAP)) return; // zoomed far out: it would lie on another name
        const font = `600 ${px(big)}px ${family}`;
        if (font !== last) c.font = last = font; // setting it is slow in Safari
        rows.forEach((line, i) => { // a long one takes two lines, like on the game's own map
          const at = y * MAP * scale + (i - (rows.length - 1) / 2) * 14 * f;
          c.strokeText(line, x * MAP * scale, at);
          c.fillText(line, x * MAP * scale, at);
        });
      });
      c.restore();
    }} />
  );
});

// One spawn badge around 0,0 in screen pixels
function paintBadge(c: CanvasRenderingContext2D, id: string, chance: number | null) {
  const fixed = chance === 100;
  c.font = "700 11px sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineWidth = 1.5;
  c.beginPath();
  c.arc(0, 0, 10, 0, Math.PI * 2);
  c.fillStyle = id === "boats" || id === "gliders" || chance == null ? layerColors[id] : fixed ? badgeFixed : badgeDark;
  c.fill();
  c.strokeStyle = fixed || chance == null ? "#ffffff" : badgeFixed;
  c.stroke();
  if (chance == null) {
    c.translate(-7, -7);
    c.scale(14 / 24, 14 / 24);
    c.strokeStyle = "#ffffff";
    c.lineWidth = 2.2;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.stroke(new Path2D(paths[layerGlyph[id]].join(" ")));
  } else {
    c.fillStyle = fixed && id !== "boats" && id !== "gliders" ? "#1a1a1a" : "#ffffff";
    c.fillText(String(chance), 0, 0.5);
  }
}
// Hundreds of spawns share a few badges: each one is painted once and then stamped
const SIDE = 24, SHARP = 2;
const stamps = new Map<string, HTMLCanvasElement>();
const stamp = (id: string, chance: number | null) => {
  const key = `${id} ${chance}`;
  let s = stamps.get(key);
  if (!s) {
    s = document.createElement("canvas");
    s.width = s.height = SIDE * SHARP;
    const c = s.getContext("2d")!;
    c.scale(SHARP, SHARP);
    c.translate(SIDE / 2, SIDE / 2);
    paintBadge(c, id, chance);
    stamps.set(key, s);
  }
  return s;
};

export const MapSpawns = memo(function MapSpawns({ spawn, scale, kinds, hidden, fixedOnly }: {
  spawn: Spawn; scale: number; kinds: string[]; hidden: string[]; fixedOnly: boolean;
}) {
  return (
    <Shape sceneFunc={(ctx) => {
      const c = (ctx as unknown as { _context: CanvasRenderingContext2D })._context;
      const k = 1 / scale, side = SIDE * k;
      const shown = onScreen(c, k, 12), print = c.getTransform().a * k > SHARP + 0.1; // a saved picture has more pixels: painted, not stamped
      for (const spot of spawn.spots) {
        const x = (spot[0] as number) * MAP, y = (spot[1] as number) * MAP;
        if (!shown(x, y) || !spotShown(spawn, spot, kinds, hidden, fixedOnly)) continue;
        const id = spawn.layers[spot[2] as number].id;
        if (!print) { c.drawImage(stamp(id, spot[3]), x - side / 2, y - side / 2, side, side); continue; }
        c.save();
        c.translate(x, y);
        c.scale(k, k);
        paintBadge(c, id, spot[3]);
        c.restore();
      }
    }} />
  );
});
