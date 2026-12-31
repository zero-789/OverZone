import spawnData from "@/data/spawns.json";
import { maps } from "@/lib/maps";
import type { SpawnGroup } from "@/lib/spawns";
import erangel from "@/public/live/erangel.webp";
import miramar from "@/public/live/miramar.webp";
import rondo from "@/public/live/rondo.webp";
import sanhok from "@/public/live/sanhok.webp";
import vikendi from "@/public/live/vikendi.webp";
import MapPanel, { type PanelMap } from "./MapPanel";

export const mapArt: Record<string, typeof erangel> = { erangel, miramar, rondo, sanhok, vikendi }; // the last two only in Stats
// a spot is [x, y, layer number, chance, group number], the same data as the layers on the Maps page
const spawns = spawnData as unknown as Record<string, { layers: { id: string; groups: SpawnGroup[] }[]; spots: [number, number, number, number | null, number][] }>;
const kinds = ["gliders", "garages", "recall", "gas"];

const panels: PanelMap[] = maps.map((m) => ({
  id: m.id, name: m.name, art: mapArt[m.id],
  layers: Object.fromEntries(spawns[m.id].layers.flatMap((l, n) => !kinds.includes(l.id) ? [] : [[l.id, {
    groups: l.groups, spots: spawns[m.id].spots.filter((s) => s[2] === n).map(([x, y, , chance, g]) => [x, y, chance, g] as PanelMap["layers"][string]["spots"][number]),
  }]])),
}));

export default function MapPanels() {
  return <MapPanel maps={panels} kinds={kinds} />;
}
