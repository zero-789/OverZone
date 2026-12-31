import { say, t } from "./i18n";

export type SpawnGroup = { name: string | null; chance?: number | null; count?: string; spots?: number; vehicles?: string[] };

// What to say about a spot: the same words on the Maps page and on Home
export function spotInfo(layer: string, g: SpawnGroup) {
  const info = g.chance == null
    ? (t.map.info as Record<string, string>)[layer]
    : g.chance === 100
      ? t.map.info.fixed.replace("{spots}", String(g.spots))
      : t.map.info.chance.replace("{chance}", String(g.chance)).replace("{count}", String(g.count)).replace("{spots}", String(g.spots));
  return { title: g.name ? say(g.name) : (t.map.layerNames as Record<string, string>)[layer], info, extra: g.vehicles?.join(", ") };
}
