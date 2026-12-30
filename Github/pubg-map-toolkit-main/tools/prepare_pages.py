# -*- coding: utf-8 -*-
"""Prepare a deployable PURE-STATIC directory at ./pages-release/.

Combines the web app (src/) + the tile pyramids (tiles/) into one self-contained
directory with no server-side code. The hosted site is read-only: point editing
happens locally via `python server.py` (saves into src/points.js), and the
hosted app falls back to that points.js data when /api/points is absent.

Deploy to any static host (Cloudflare Pages / Gitee Pages / Netlify), e.g.:
    wrangler pages deploy pages-release --project-name=pubg-map-toolkit
"""
import os
import shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "src")
TILES = os.path.join(ROOT, "tiles")
OUT = os.path.join(ROOT, "pages-release")


def copy_tree(src, dst):
    shutil.copytree(src, dst, dirs_exist_ok=True,
                    ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))


def main():
    if not os.path.isdir(SRC):
        raise SystemExit("missing src/ directory")
    if not os.path.isdir(TILES):
        raise SystemExit("missing tiles/ directory - generate tiles first (tools/tile_gen.py)")

    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)

    copy_tree(SRC, os.path.join(OUT, ""))
    copy_tree(TILES, os.path.join(OUT, "tiles"))

    count = 0
    for _, _, files in os.walk(OUT):
        count += len(files)
    print("Wrote %s (%d files)" % (OUT, count))


if __name__ == "__main__":
    main()