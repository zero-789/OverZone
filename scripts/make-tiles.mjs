// Builds public/tiles/v2/<map>/<z>/<x>_<y>.webp (512px tiles, zoom 0-4) from the official PUBG map art
// with no printed place names, so the Location names toggle is the only source of labels.
// Run: node scripts/make-tiles.mjs   (needs internet; about 100 MB output)
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const BASE = "https://media.githubusercontent.com/media/pubg/api-assets/master/Assets/Maps";
// [file, brightness, saturation]. The colours are in the files: a CSS filter over the live map made iPhone and iPad redo the
// whole screen for every frame. Files are cached for a year, so other colours need a new folder (v3, also in lib/maps.ts)
const maps = { erangel: ["Erangel", 1.45, 1.4], miramar: ["Miramar", 1.2, 1.35], rondo: ["Rondo", 1.35, 1.35] };
// the same sums as CSS brightness() saturate()
function grade(px, b, s) {
  for (let i = 0; i < px.length; i += 3) {
    const r = Math.min(255, px[i] * b), g = Math.min(255, px[i + 1] * b), l = Math.min(255, px[i + 2] * b);
    const grey = (0.213 * r + 0.715 * g + 0.072 * l) * (1 - s);
    px[i] = Math.min(255, Math.max(0, Math.round(grey + r * s)));
    px[i + 1] = Math.min(255, Math.max(0, Math.round(grey + g * s)));
    px[i + 2] = Math.min(255, Math.max(0, Math.round(grey + l * s)));
  }
}
const TILE = 512;
const MAX_Z = 4;

sharp.cache(false);
for (const [id, [name, bright, colour]] of Object.entries(maps)) {
  console.log(`Downloading ${id}...`);
  const res = await fetch(`${BASE}/${name}_Main_No_Text_High_Res.png`);
  if (!res.ok) throw new Error(`${id} failed: ${res.status}`);
  const src = Buffer.from(await res.arrayBuffer());
  for (let z = 0; z <= MAX_Z; z++) {
    const n = 2 ** z;
    const side = TILE * n;
    const level = await sharp(src, { limitInputPixels: false }).resize(side, side, { kernel: "lanczos3" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    grade(level.data, bright, colour);
    const dir = `public/tiles/v2/${id}/${z}`;
    await mkdir(dir, { recursive: true });
    for (let x = 0; x < n; x++)
      for (let y = 0; y < n; y++)
        await sharp(level.data, { raw: level.info })
          .extract({ left: x * TILE, top: y * TILE, width: TILE, height: TILE })
          .webp({ quality: 88 })
          .toFile(`${dir}/${x}_${y}.webp`);
  }
  console.log(`Done ${id}`);
}
