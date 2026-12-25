// Builds public/tiles/<map>/<z>/<x>_<y>.webp (512px tiles, zoom 0-4) from the official PUBG map art
// with no printed place names, so the Location names toggle is the only source of labels.
// Run: node scripts/make-tiles.mjs   (needs internet; about 100 MB output)
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

const BASE = "https://media.githubusercontent.com/media/pubg/api-assets/master/Assets/Maps";
const maps = { erangel: "Erangel", miramar: "Miramar", rondo: "Rondo" };
const TILE = 512;
const MAX_Z = 4;

sharp.cache(false);
for (const [id, name] of Object.entries(maps)) {
  console.log(`Downloading ${id}...`);
  const res = await fetch(`${BASE}/${name}_Main_No_Text_High_Res.png`);
  if (!res.ok) throw new Error(`${id} failed: ${res.status}`);
  const src = Buffer.from(await res.arrayBuffer());
  for (let z = 0; z <= MAX_Z; z++) {
    const n = 2 ** z;
    const side = TILE * n;
    const level = await sharp(src, { limitInputPixels: false }).resize(side, side, { kernel: "lanczos3" }).raw().toBuffer({ resolveWithObject: true });
    const dir = `public/tiles/${id}/${z}`;
    await mkdir(dir, { recursive: true });
    for (let x = 0; x < n; x++)
      for (let y = 0; y < n; y++)
        await sharp(level.data, { raw: level.info })
          .extract({ left: x * TILE, top: y * TILE, width: TILE, height: TILE })
          .webp({ quality: 92 })
          .toFile(`${dir}/${x}_${y}.webp`);
  }
  console.log(`Done ${id}`);
}
