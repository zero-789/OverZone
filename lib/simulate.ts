import land from "@/data/land.json";
import type { Zone } from "./board";
import type { ZonePhase } from "./zones";

// data/land.json: 128 x 128 squares per map, one bit each, 1 = land you can play on
const N = 128;
const isLand = (map: string, x: number, y: number) => {
  if (x < 0 || y < 0 || x >= 1 || y >= 1) return false;
  const at = Math.floor(y * N) * N + Math.floor(x * N);
  return ((parseInt((land as Record<string, string>)[map][at >> 2], 16) >> (3 - (at & 3))) & 1) === 1;
};

// how much of a circle is land, 0..1 (r = radius as a share of the map)
export function landShare(map: string, x: number, y: number, r: number) {
  const points = 120;
  let n = 0;
  for (let i = 0; i < points; i++) {
    const d = r * Math.sqrt(i / (points - 1)); // evenly spread, the last ones on the edge
    if (isLand(map, x + Math.cos(i * 2.4) * d, y + Math.sin(i * 2.4) * d)) n++;
  }
  return n / points;
}

// A random set of circles: each one fits inside the one before it, and the last one has no water in it.
// shortcut: the land share needed (half for the first circle, all of the last) is our own rule, because no
// official numbers are published; replace it when real circles from tournament games are collected.
export function simulateCircles(map: string, phases: ZonePhase[], metres: number): Zone[] {
  for (;;) {
    const list: Zone[] = [];
    for (const [i, { z, d }] of phases.entries()) {
      const r = d / 2 / metres;
      const need = 0.5 + 0.5 * (i / (phases.length - 1));
      const prev = list[i - 1];
      for (let tries = 0; tries < 60 && list.length === i; tries++) {
        const a = Math.random() * Math.PI * 2;
        const far = prev ? Math.sqrt(Math.random()) * ((prev.d - d) / 2 / metres) : 0;
        const x = prev ? prev.x + Math.cos(a) * far : r + Math.random() * (1 - 2 * r);
        const y = prev ? prev.y + Math.sin(a) * far : r + Math.random() * (1 - 2 * r);
        if (landShare(map, x, y, r) >= need) list.push({ map, x, y, d, z });
      }
      if (list.length === i) break; // only water left around here: start over
    }
    if (list.length === phases.length) return list;
  }
}
