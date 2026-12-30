# -*- coding: utf-8 -*-
"""Generate 256px JPEG tile pyramids (z=0..5) for each PUBG map image.
Coordinates: source image is 8192x8192. At zoom z, the map spans 256*2^z px.
Tile (z,x,y) = crop (x*256, y*256, +256, +256) of the image scaled to (256*2^z).
y axis: top-down (matches image top-left origin).
"""
import os, sys, time
from PIL import Image

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(BASE, "map")
OUT_DIR = os.path.join(BASE, "tiles")
LOG = os.path.join(BASE, "ref-data", "tile_gen.log")

MAPS = {
    "Erangel_Main_High_Res.png": "erangel",
    "Miramar_Main_High_Res.png": "miramar",
    "Vikendi_Main_High_Res.png": "vikendi",
    "Taego_Main_High_Res.png": "taego",
    "Rondo_Main_High_Res.png": "rondo",
    "Paramo_Main_High_Res.png": "paramo",
    "Sanhok_Main_High_Res.png": "sanhok",
    "Karakin_Main_High_Res.png": "karakin",
    "Deston_Main_High_Res.png": "deston",
}
TILE = 512                          # px per tile (bigger tile -> far fewer requests)
TILE_BASE = 8192                    # source image side in px
NATIVE_ZOOM = 5                     # z where the source fills the map 1:1
LEVELS = range(0, 6)                # z=0..5
QUALITY = 85                        # WebP quality (visually lossless-ish)


def log(msg):
    line = f"[{time.strftime('%H:%M:%S')}] {msg}"
    print(line, flush=True)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(line + "\n")


def gen_for_map(filename, slug):
    src = os.path.join(SRC_DIR, filename)
    out = os.path.join(OUT_DIR, slug)
    log(f"START {slug} <- {filename}")
    im = Image.open(src).convert("RGB")
    w, h = im.size
    log(f"  size {w}x{h}")
    for z in LEVELS:
        # tiles per side so that z==NATIVE_ZOOM tiles the full 8192 source 1:1
        n = TILE_BASE // TILE // (1 << (NATIVE_ZOOM - z))
        if n < 1:
            n = 1
        target = TILE * n
        if target >= w:
            base = im  # native resolution (z where TILE*2^z == 8192)
        else:
            base = im.resize((target, target), Image.LANCZOS)
        cnt = 0
        t0 = time.time()
        for y in range(n):
            for x in range(n):
                zp = os.path.join(out, str(z), str(x))
                os.makedirs(zp, exist_ok=True)
                tp = os.path.join(zp, f"{y}.webp")
                if os.path.exists(tp):
                    cnt += 1
                    continue
                box = (x * TILE, y * TILE, x * TILE + TILE, y * TILE + TILE)
                tile = base.crop(box)
                tile.save(tp, "WEBP", quality=QUALITY)
                cnt += 1
        log(f"  z={z} tiles={n*n} done in {time.time()-t0:.1f}s")
    # free memory
    del im
    log(f"DONE {slug}")


def main():
    if os.path.exists(LOG):
        os.remove(LOG)
    only = sys.argv[1] if len(sys.argv) > 1 else None
    for fn, slug in MAPS.items():
        if only and slug != only:
            continue
        try:
            gen_for_map(fn, slug)
        except Exception as e:
            log(f"ERROR {slug}: {e}")
    log("ALL DONE")


if __name__ == "__main__":
    main()
