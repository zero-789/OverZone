export const markerTypes = [
  { id: "enemy", color: "#ef4444" },
  { id: "ally", color: "#3b82f6" },
  { id: "danger", color: "#f87171" },
  { id: "hold", color: "#14b8a6" },
  { id: "scout", color: "#22d3ee" },
  { id: "smoke", color: "#e5e7eb" },
  { id: "airdrop", color: "#f97316" },
  { id: "vehicle", color: "#eab308" },
  { id: "boat", color: "#06b6d4" },
  { id: "loot", color: "#a855f7" },
  { id: "objective", color: "#22c55e" },
  { id: "death", color: "#9ca3af" },
] as const;

export type MarkerType = (typeof markerTypes)[number]["id"];

// x and y go from 0 to 1 across the map
export type Marker = { id: string; map: string; type: MarkerType; x: number; y: number; o?: number; g?: string; h?: boolean }; // o, g, h: see lib/board.ts
