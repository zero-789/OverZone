// metres = real width of the map image. cell = one big grid square.
export const maps = [
  { id: "erangel", name: "Erangel", km: 8, metres: 8160, cell: 1020 },
  { id: "miramar", name: "Miramar", km: 8, metres: 8000, cell: 1000 },
  { id: "rondo", name: "Rondo", km: 8, metres: 8000, cell: 1000 },
];
// The map pictures, colours already in them (scripts/make-tiles.mjs). No CSS filter on a map: iPhone and iPad redo the whole screen for it every frame
export const tileUrl = (map: string, z: number, x: number, y: number) => `/tiles/v2/${map}/${z}/${x}_${y}.webp`;
